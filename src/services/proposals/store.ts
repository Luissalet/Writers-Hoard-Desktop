// The proposals about one thing, for the screen that shows it. One store per
// address: the marks in the text, the notes at the margin and the bar read the
// same list and take the same decisions.

import { useMemo, useSyncExternalStore } from 'react';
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

/** The proposals about several things shown together: the chapters of the whole book. */
class ProposalGroup {
  private readonly parts: ProposalStore[];
  private read: ProposalState[] = [];
  private state: ProposalState = EMPTY;
  /** Whose each proposal is: one that is decided leaves the list and can still be taken back. */
  private readonly owners = new Map<string, ProposalStore>();
  constructor(parts: ProposalStore[]) { this.parts = parts; }

  snapshot = (): ProposalState => {
    const now = this.parts.map(part => part.snapshot());
    if (now.length === this.read.length && now.every((state, index) => state === this.read[index])) return this.state;
    this.read = now;
    this.parts.forEach((part, index) => { for (const proposal of now[index].proposals) this.owners.set(proposal.id, part); });
    this.state = { proposals: now.flatMap(state => state.proposals), loaded: now.every(state => state.loaded), error: now.find(state => state.error)?.error ?? '', busy: now.some(state => state.busy) };
    return this.state;
  };
  subscribe = (listener: () => void): (() => void) => { const off = this.parts.map(part => part.subscribe(listener)); return () => { for (const stop of off) stop(); }; };
  waiting(): ProposalChange[] { return this.parts.flatMap(part => part.waiting()); }
  async decide(keep: readonly string[], discard: readonly string[]): Promise<DecideAnswer[]> {
    const all = [...keep, ...discard], answers: DecideAnswer[] = [];
    for (const part of this.parts) if (all.some(id => part.proposalOf(id))) answers.push(...await part.decide(keep, discard));
    return answers;
  }
  undo(proposalId: string, changes?: string[]): Promise<DecideAnswer[]> { return (this.owners.get(proposalId) ?? this.parts[0]).undo(proposalId, changes); }
}

const stores = new Map<string, ProposalStore>();
export function proposalStore(uri: string): ProposalStore {
  let store = stores.get(uri);
  if (!store) { store = new ProposalStore(uri); stores.set(uri, store); }
  return store;
}
const NONE = new ProposalStore('');
export type ProposalSource = Pick<ProposalStore, 'snapshot' | 'subscribe' | 'waiting' | 'decide' | 'undo'>;
/** The proposals about one address, or about several shown together. */
export function useProposals(uri: string | readonly string[] | undefined): { store: ProposalSource; state: ProposalState } {
  const key = typeof uri === 'string' ? uri : uri?.join('\n') ?? '';
  const store = useMemo((): ProposalSource => { const all = key.split('\n').filter(Boolean); return !all.length ? NONE : all.length === 1 ? proposalStore(all[0]) : new ProposalGroup(all.map(proposalStore)); }, [key]);
  return { store, state: useSyncExternalStore(key ? store.subscribe : noSubscribe, store.snapshot) };
}
const noSubscribe = () => () => {};
