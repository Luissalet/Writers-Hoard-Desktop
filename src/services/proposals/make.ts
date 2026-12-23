// A proposal made in the window itself: something of the app has written it and
// the author decides, in the same way and in the same places as with an agent.
import { chapterPlainText } from '@/engines/writings/proposals/chapterText';
import type { CodexEntry } from '@/types';
import { applyProposalChange, loadProposalDocument } from './documents';
import type { Proposal, ProposalAnchor, ProposalItem } from './protocol';

export interface NewProposal { uri: string; request: string; summary?: string; title?: string; agent?: string; items: ProposalItem[] }

const port = () => (typeof window !== 'undefined' ? window.electronAPI?.proposals ?? null : null);
export const canPropose = (): boolean => port() !== null;

/** Leave it waiting for the author. Null where there are no proposals (the web build). */
export async function makeProposal(made: NewProposal): Promise<Proposal | null> {
  const api = port();
  if (!api) return null;
  const answer = await api.call({ op: 'make', ...made }) as Proposal & { ok?: boolean; error?: string };
  if (answer.ok === false) throw new Error(answer.error || 'The proposal could not be made.');
  return answer;
}

/** The same things done at once, for where nothing can wait. */
export async function applyItems(items: readonly ProposalItem[]): Promise<void> {
  const { TOOL_HANDLERS } = await import('@/services/aiBridge/tools');
  for (const item of items) {
    if ('tool' in item) { await TOOL_HANDLERS[item.tool]({ ...item.arguments }); continue; }
    const [kind, id] = item.uri.replace('hoard://writer/', '').split('/').map(decodeURIComponent), doc = await loadProposalDocument(kind, id);
    const now = String(doc?.[item.path] ?? '');
    await applyProposalChange(kind, id, item.path.split('/'), item.anchor ? `${now.slice(0, item.anchor.start)}${item.after}${now.slice(item.anchor.start + item.anchor.quote.length)}` : item.after, false);
  }
}

/** Where something goes when it is added after everything there is in a text. */
export function atTheEnd(text: string): { anchor?: ProposalAnchor; lead: string } {
  return text.trim() ? { anchor: { quote: '', prefix: text.slice(-40), suffix: '', start: text.length }, lead: '\n\n' } : { lead: '' };
}

/** The address and the text of a card, to add something to it. */
export function cardText(entry: Pick<CodexEntry, 'id' | 'type' | 'content'>): { uri: string; text: string } {
  const kind = entry.type === 'character' ? 'character' : entry.type === 'location' ? 'place' : 'codex';
  return { uri: `hoard://writer/${kind}/${encodeURIComponent(entry.id)}`, text: chapterPlainText(entry.content) };
}
