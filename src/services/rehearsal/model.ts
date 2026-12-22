// The model that plays, directs and narrates: the project's own text route.
// Every character's call goes out alone, so nothing here ever joins two of them.
import { type Ask } from '@/engines/writings/rehearsal/engine';
import { chatStream } from '@/services/aiRuntime/client';
import { BUILTIN_HUB_ID, DEFAULT_CONTEXT_TOKENS } from '@/services/aiRuntime/constants';
import type { AiErrorCode, AiRouteSelection } from '@/services/aiRuntime/types';
import { getJudgeRouteInfo } from '@/services/judge/runner';
import { useAiRuntimeStore } from '@/stores/aiRuntimeStore';

export type ModelTrouble = 'no-route' | 'remote' | 'off' | 'unavailable' | 'slow' | 'failed';
/** The gateway's word for why nobody answered, where it says more than that it failed. */
const WHY: Partial<Record<AiErrorCode, ModelTrouble>> = { 'no-model': 'off', unreachable: 'unavailable', 'model-missing': 'no-route', 'no-connection': 'no-route', 'connection-disabled': 'no-route', timeout: 'slow' };
export class RehearsalModelError extends Error {
  readonly code: ModelTrouble;
  constructor(code: ModelTrouble, message: string) { super(message); this.name = 'RehearsalModelError'; this.code = code; }
}

export interface RehearsalModel { ask: Ask; name: string; /** Ways of a turn worth trying at once: the family's own model answers several people in the time of one. */ drafts?: number }

type Source = (projectId: string) => Promise<RehearsalModel>;
let override: Source | null = null;
/** Tests and the scripted session only: replace whoever answers. */
export function setRehearsalModel(source: Source | null): void { override = source; }

const allowed = new Set<string>();
/** The author has said that this project's text may go to the server it is set to, until the window is closed. */
export const allowRemote = (projectId: string): void => { allowed.add(projectId); };

/** The route the project writes with. A server outside this household is used only when the author has said so. */
export async function rehearsalModel(projectId: string): Promise<RehearsalModel> {
  if (override) return override(projectId);
  let info: Awaited<ReturnType<typeof getJudgeRouteInfo>>;
  try { info = await getJudgeRouteInfo(projectId); } catch { throw new RehearsalModelError('no-route', 'There is no text model for this project.'); }
  if (info.locality === 'remote' && !info.remoteConsentPolicy && !allowed.has(projectId)) throw new RehearsalModelError('remote', info.connectionName);
  const model = useAiRuntimeStore.getState().modelsByConnection[info.route.connectionId]?.models.find(({ id }) => id === info.route.modelId);
  return { name: model?.label ?? info.route.modelId, ask: patient(askThrough(info.route)), ...(info.route.connectionId === BUILTIN_HUB_ID ? { drafts: 2 } : {}) };
}

/** A call that breaks halfway is asked once more; one that nobody can answer is not. */
const patient = (ask: Ask): Ask => async (messages, options) => {
  try { return await ask(messages, options); } catch (error) {
    if (options.signal?.aborted || !(error instanceof RehearsalModelError) || error.code !== 'failed') throw error;
    await new Promise((resolve) => setTimeout(resolve, 600));
    if (options.signal?.aborted) throw new DOMException('Rehearsal stopped', 'AbortError');
    return ask(messages, options);
  }
};

const askThrough = (route: AiRouteSelection): Ask => (messages, { kind, temperature, maxTokens, signal }) => new Promise<string>((resolve, reject) => {
  let text = '', settled = false;
  const finish = (end: () => void) => { if (settled) return; settled = true; signal?.removeEventListener('abort', abort); end(); };
  const stopped = () => reject(new DOMException('Rehearsal stopped', 'AbortError'));
  const handle = chatStream({
    connectionId: route.connectionId, modelId: route.modelId, messages, maxTokens: maxTokens ?? 600, temperature, contextTokens: DEFAULT_CONTEXT_TOKENS, disableThinking: true, effort: 'off', task: 'scene-rehearsal',
    // Drafts and second tries ask the same thing again and want something else.
    ...(kind === 'pick' || kind === 'director' ? {} : { fresh: true }),
    ...(kind === 'director' || kind === 'setup' ? { json: true as const } : {}),
  }, (event) => {
    if (event.type === 'delta') text += event.text;
    else if (event.type === 'done') finish(() => resolve(text));
    else if (event.type === 'cancelled') finish(stopped);
    else if (event.type === 'error') finish(() => reject(new RehearsalModelError(WHY[event.code] ?? 'failed', event.message)));
  });
  function abort(): void { handle.cancel(); finish(stopped); }
  if (signal?.aborted) abort(); else signal?.addEventListener('abort', abort, { once: true });
});
