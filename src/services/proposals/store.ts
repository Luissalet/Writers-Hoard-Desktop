// The proposals about one thing, for the screen that shows it. One store per
// address: the marks in the text, the notes at the margin and the bar read the
// same list and take the same decisions.

import { useSyncExternalStore } from 'react';
import type { DecideAnswer, Proposal, ProposalChange, ProposalRequest } from './protocol';

export interface ProposalState { proposals: Proposal[]; loaded: boolean; error: string; busy: boolean }
const EMPTY: ProposalState = { proposals: [], loaded: false, error: '', busy: false };
/** While an agent is still adding changes nobody announces each one. */
const OPEN_POLL_MS = 2500;

type Port = { call: (request: ProposalRequest) => Promise<unknown>; onChanged: (callback: (detail: { type: string; uri?: string }) => void) => () => void };
let port: Port | null | undefined;
/** Replaced by the tests; otherwise the desktop shell. Absent on the web build: there are no proposals there. */
export function setProposalPort(next: Port | null | undefined): void { port = next; for (const store of stores.values()) store.reconnect(); }
const currentPort = (): Port | null => port !== undefined ? port : typeof window !== 'undefined' ? window.electronAPI?.proposals ?? null : null;
/** For who makes a proposal from the window itself. Null where there are none (the web build). */
export const proposalPort = currentPort;

export class ProposalStore {
  readonly uri: string;
  private state: ProposalState = EMPTY;
  private readonly listeners = new Set<() => void>();
  private off: (() => void) | null = null;
  private timer: number | null = null;
  private turn = 0;

  constructor(uri: string) { this.uri = uri; }

  snapshot = (): ProposalState => this.state;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    if (this.listeners.size === 1) this.connect();
    return () => { this.listeners.delete(listener); if (!this.listeners.size) this.disconnect(); };
  };

  private set(patch: Partial<ProposalState>) { this.state = { ...this.state, ...patch }; for (const listener of [...this.listeners]) listener(); }
  private connect() {
    this.off = currentPort()?.onChanged(detail => { if (!detail.uri || detail.uri === this.uri) void this.refresh(); }) ?? null;
    void this.refresh();
  }
  private disconnect() { this.off?.(); this.off = null; if (this.timer !== null) window.clearTimeout(this.timer); this.timer = null; }
  reconnect() { if (this.listeners.size) { this.disconnect(); this.state = EMPTY; this.connect(); } }

  /** Every change not yet decided, oldest proposal first. */
  waiting(): ProposalChange[] { return this.state.proposals.flatMap(proposal => proposal.changes.filter(change => change.status === 'pending' || change.status === 'stale')); }
  proposalOf(changeId: string): Proposal | undefined { return this.state.proposals.find(proposal => proposal.changes.some(change => change.id === changeId)); }

  async refresh(): Promise<void> {
    const api = currentPort();
    if (!api) return;
    const turn = ++this.turn;
    try {
      const answer = await api.call({ op: 'list', uri: this.uri, full: true }) as { ok: boolean; proposals?: Proposal[]; error?: string };
      if (turn !== this.turn) return;
      if (!answer.ok) { this.set({ error: answer.error ?? '' }); return; }
      const proposals = [...(answer.proposals ?? [])].reverse();
      this.set({ proposals, loaded: true, error: '' });
      if (this.timer !== null) window.clearTimeout(this.timer);
      this.timer = proposals.some(proposal => proposal.status === 'open') && this.listeners.size ? window.setTimeout(() => void this.refresh(), OPEN_POLL_MS) : null;
    } catch (error) { if (turn === this.turn) this.set({ error: error instanceof Error ? error.message : String(error) }); }
  }

  private async act(requests: ProposalRequest[]): Promise<DecideAnswer[]> {
    const api = currentPort();
    if (!api) return [];
    this.set({ busy: true });
    const answers: DecideAnswer[] = [];
    try {
      for (const request of requests) answers.push(await api.call(request) as DecideAnswer);
      const problem = answers.flatMap(answer => [answer.ok ? '' : answer.error ?? '', ...(answer.failed ?? []).map(item => item.error), ...(answer.conflicts ?? []).map(item => item.error)]).find(Boolean) ?? '';
      await this.refresh();
      this.set({ busy: false, error: problem });
    } catch (error) { this.set({ busy: false, error: error instanceof Error ? error.message : String(error) }); }
    return answers;
  }

  decide(keep: readonly string[], discard: readonly string[]): Promise<DecideAnswer[]> {
    const requests: ProposalRequest[] = this.state.proposals.flatMap(proposal => {
      const mine = (ids: readonly string[]) => proposal.changes.filter(change => ids.includes(change.id)).map(change => change.id);
      const yes = mine(keep), no = mine(discard);
      return yes.length || no.length ? [{ op: 'decide' as const, id: proposal.id, keep: yes, discard: no }] : [];
    });
    return this.act(requests);
  }
  undo(proposalId: string, changes?: string[]): Promise<DecideAnswer[]> { return this.act([{ op: 'undo', id: proposalId, changes }]); }
}

const stores = new Map<string, ProposalStore>();
export function proposalStore(uri: string): ProposalStore {
  let store = stores.get(uri);
  if (!store) { store = new ProposalStore(uri); stores.set(uri, store); }
  return store;
}
const NONE = new ProposalStore('');
export function useProposals(uri: string | undefined): { store: ProposalStore; state: ProposalState } {
  const store = uri ? proposalStore(uri) : NONE;
  return { store, state: useSyncExternalStore(uri ? store.subscribe : noSubscribe, store.snapshot) };
}
const noSubscribe = () => () => {};
