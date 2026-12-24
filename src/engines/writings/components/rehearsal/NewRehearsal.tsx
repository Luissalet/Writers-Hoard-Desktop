// Before the scene: where it goes on from, who is there and what each one is
// after. Everything that can be read from the book is already filled in.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { X } from 'lucide-react';
import type { CodexEntry } from '@/types';
import { selfOf } from '@/engines/writings/rehearsal/tree';
import type { Role, Setup } from '@/engines/writings/rehearsal/types';
import { castOf, draftSetup, readBrief, strangerOf, type BriefSource } from '@/services/rehearsal/brief';
import { ideasFor, withNotes } from '@/services/rehearsal/session';
import { createRehearsal, listRehearsals } from '@/services/rehearsal/store';
import { generateId } from '@/utils/idGenerator';
import { listed, type RehearsalCopy } from './copy';
import type { Problem } from './trouble';
import { button, card, field, heading, iconQuiet, primary, small } from '../ui';

type Pair = { wants: string; hides: string };
interface Props { projectId: string; writingId: string; eraId?: string; at?: number; copy: RehearsalCopy; locale: 'es' | 'en'; onOpen: (id: string, start: boolean) => void; onProblem: (problem: Problem) => void }

export default function NewRehearsal({ projectId, writingId, eraId, at, copy, locale, onOpen, onProblem }: Props) {
  const [source, setSource] = useState<BriefSource | null>(null), [narrator, setNarrator] = useState<{ writingId: string; id: string }>();
  const [turn, setTurn] = useState(0), problem = useRef(onProblem);
  useEffect(() => { problem.current = onProblem; });
  useEffect(() => { let alive = true; void readBrief(projectId, eraId, { narrator }).then((read) => { if (alive) setSource(read); }, (error: unknown) => { if (alive) problem.current({ error, retry: () => setTurn((n) => n + 1) }); }); return () => { alive = false; }; }, [projectId, eraId, narrator, turn]);
  const past = useLiveQuery(() => listRehearsals(projectId, writingId), [projectId, writingId]) ?? [];
  if (!source) return <p className="py-10 text-center text-sm text-text-muted" role="status"><span className="animate-pulse">{copy.loading}</span></p>;
  if (!source.writings.some(({ id }) => id === writingId)) return <p className="text-sm text-text-muted">{copy.noChapter}</p>;
  return (
    <div className="space-y-4">
      <Form key={`${writingId}:${at}`} {...{ source, writingId, at, copy, locale, onOpen, onProblem }} onNarrator={(id) => setNarrator({ writingId, id })} />
      {past.length > 0 && <aside className={card}><h2 className={`${heading} border-b border-border px-3 py-2.5`}>{copy.others}</h2><div className="p-2">{past.map((row) => <button key={row.id} type="button" className="flex w-full items-baseline justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs text-text-primary hover:bg-elevated" onClick={() => onOpen(row.id, false)}><span className="truncate">{row.title || listed(row.cast, copy.and)}</span><small className="shrink-0 text-[10px] text-text-dim">{copy.turns(row.turns)}</small></button>)}</div></aside>}
    </div>
  );
}

function Form({ source, writingId, at, copy, locale, onOpen, onProblem, onNarrator }: { source: BriefSource; onNarrator: (id: string) => void } & Omit<Props, 'projectId' | 'eraId'>) {
  const cast = useMemo(() => castOf(source), [source]);
  const first = useMemo(() => draftSetup(source, writingId, { paragraph: at, fallback: locale }), [source, writingId, at, locale]);
  const [draft, setDraft] = useState(first), [ideas, setIdeas] = useState<Record<string, Pair[]>>({}), [busy, setBusy] = useState(false);
  const { setup, opening } = draft, chosen = setup.roles.flatMap(({ characterId }) => characterId ?? []), strangers = setup.roles.filter(({ characterId }) => !characterId);
  const set = (patch: Partial<Setup>) => setDraft((now) => ({ ...now, setup: { ...now.setup, ...patch } }));
  const role = (id: string, patch: Partial<Role>) => setDraft((now) => ({ ...now, setup: { ...now.setup, roles: now.setup.roles.map((row) => row.id === id ? { ...row, ...patch } : row) } }));
  // Another paragraph or another cast is read again; what the author has written stays.
  const again = (paragraph: number, ids: string[]) => {
    const next = draftSetup(source, writingId, { paragraph, characterIds: ids, seed: setup.seed, length: setup.length, fallback: locale });
    setDraft({ ...next, setup: { ...next.setup, place: setup.place, things: setup.things, roles: next.setup.roles.map((row) => { const mine = setup.roles.find(({ id }) => id === row.id); return mine ? { ...row, wants: mine.wants, hides: mine.hides || row.hides, away: mine.away } : row; }).concat(strangers) } });
  };
  // Whoever says “I” has lived every page told that way: with another one, everybody's file is another.
  const read = useRef(source);
  useEffect(() => { if (read.current === source) return; read.current = source; again(opening.spot.paragraph, chosen); });
  const tells = (id: string) => { set({ teller: { ...setup.teller, roleId: id || undefined } }); if (id && setup.teller.person === 'first' && source.tellers[writingId] !== id) onNarrator(id); };
  // Somebody without a card is there with a name and a line about them; what they have seen is worked out once both are known.
  const ready = (): Setup => {
    const roles = setup.roles.filter(({ name }) => name.trim()), names = roles.map(({ name }) => name.trim()), self = selfOf(setup);
    return { ...setup, roles: roles.map((row) => row.characterId ? row : { ...row, name: row.name.trim(), saw: strangerOf(row, opening.text, names.filter((name) => name !== row.name.trim()), setup.lang, self).saw }) };
  };
  const newcomer = () => set({ roles: [...setup.roles, strangerOf({ id: generateId('stranger'), name: '', self: '' }, '', [], setup.lang)] });
  const suggest = async () => {
    setBusy(true);
    try { const found = await ideasFor(source.projectId, ready()); setIdeas(found.wants); setDraft((now) => ({ ...now, setup: withNotes(now.setup, found.notes) })); } catch (error) { onProblem({ error, retry: () => void suggest() }); } finally { setBusy(false); }
  };
  const start = async () => {
    const setup = ready(), title = listed(setup.roles.map(({ name }) => name), setup.lang === 'es' ? 'y' : 'and');
    onOpen((await createRehearsal({ projectId: source.projectId, writingId, eraId: source.eraId, title, setup, spot: opening.spot })).id, true);
  };
  const missing = cast.filter(({ id }) => !chosen.includes(id)), paragraphs = opening.text.split(/\n+/).filter(Boolean);
  return (
    <form className="grid items-start gap-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]" onSubmit={(event) => { event.preventDefault(); void start(); }}>
      <section className={card}>
        <h2 className={`${heading} border-b border-border px-3 py-2.5`}>{copy.opening}</h2>
        <div className="max-h-[60vh] overflow-y-auto p-4 @xl:p-6">
          {paragraphs.length ? <div className="space-y-2 font-serif text-base leading-7 text-text-primary">{paragraphs.map((row, index) => <p key={index}>{row}</p>)}</div> : <p className="text-sm text-text-muted">{copy.openingEmpty}</p>}
        </div>
        <p className="flex flex-wrap gap-1 border-t border-border px-3 py-2.5">
          <button type="button" className={small} disabled={opening.spot.paragraph <= 0} onClick={() => again(opening.spot.paragraph - 1, chosen)}>{copy.earlier}</button>
          <button type="button" className={small} disabled={!opening.after} onClick={() => again(opening.spot.paragraph + 1, chosen)}>{copy.later}</button>
        </p>
      </section>
      <section className={card}>
        <h2 className={`${heading} border-b border-border px-3 py-2.5`}>{copy.cast}</h2>
        <div className="space-y-3 p-3">
        {!cast.length && <p className="text-[11px] text-text-muted">{copy.noCards}</p>}
        <ul className="space-y-3">
          {setup.roles.map((row) => (
            <li key={row.id} data-testid="rehearsal-who" className="space-y-1.5 border-b border-border pb-3">
              <header className="flex items-center gap-2">{row.characterId ? <b className="min-w-0 flex-1 truncate text-xs text-text-primary">{row.name}</b> : <input className={field} autoFocus={!row.name} value={row.name} placeholder={copy.strangerHint} aria-label={copy.name} onChange={(event) => role(row.id, { name: event.target.value })} />}
                <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-text-muted"><input type="checkbox" checked={Boolean(row.away)} onChange={(event) => role(row.id, { away: event.target.checked })} />{copy.later2}</label>
                <button type="button" className={iconQuiet} aria-label={`${copy.remove2}: ${row.name}`} title={copy.remove2} onClick={() => row.characterId ? again(opening.spot.paragraph, chosen.filter((id) => id !== row.id)) : set({ roles: setup.roles.filter(({ id }) => id !== row.id) })}><X size={14} aria-hidden="true" /></button>
              </header>
              {!row.characterId && <label className="grid grid-cols-[72px_minmax(0,1fr)] items-start gap-2 text-[11px] text-text-dim"><span className="pt-1.5">{copy.self}</span><textarea rows={1} className={`${field} resize-none [field-sizing:content]`} value={row.self} placeholder={copy.selfHint} onChange={(event) => role(row.id, { self: oneLine(event.target.value) })} /></label>}
              <label className="grid grid-cols-[72px_minmax(0,1fr)] items-start gap-2 text-[11px] text-text-dim"><span className="pt-1.5">{copy.wants}</span><textarea rows={1} className={`${field} resize-none [field-sizing:content]`} value={row.wants} placeholder={copy.wantsHint} onChange={(event) => role(row.id, { wants: oneLine(event.target.value) })} /></label>
              <label className="grid grid-cols-[72px_minmax(0,1fr)] items-start gap-2 text-[11px] text-text-dim"><span className="pt-1.5">{copy.hides}</span><textarea rows={1} className={`${field} resize-none [field-sizing:content]`} value={row.hides} placeholder={copy.hidesHint} onChange={(event) => role(row.id, { hides: oneLine(event.target.value) })} /></label>
              {ideas[row.id]?.map((pair, index) => <button key={index} type="button" className={`block w-full rounded-md border px-2 py-1.5 text-left text-[11px] transition hover:border-accent-gold ${row.wants === pair.wants ? 'border-accent-gold/60 bg-accent-gold/10 text-text-primary' : 'border-border text-text-muted'}`} aria-pressed={row.wants === pair.wants} onClick={() => role(row.id, pair)}><span>{pair.wants}</span>{pair.hides && <small className="block text-[10px] text-text-dim">{copy.hides.toLowerCase()} {pair.hides.charAt(0).toLowerCase()}{pair.hides.slice(1)}</small>}</button>)}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Add people={missing} label={copy.add} stranger={copy.stranger} onAdd={(id) => id === STRANGER ? newcomer() : again(opening.spot.paragraph, [...chosen, id])} />
          {setup.roles.some(({ name }) => name.trim()) && <button type="button" className={button} disabled={busy} onClick={() => void suggest()}>{busy ? <span className="animate-pulse">{copy.suggesting}</span> : copy.suggest}</button>}
        </div>
        <label className="grid grid-cols-[72px_minmax(0,1fr)] items-start gap-2 text-[11px] text-text-dim"><span className="pt-1.5">{copy.place}</span><textarea rows={1} className={`${field} resize-none [field-sizing:content]`} value={setup.place} placeholder={copy.placeHint} onChange={(event) => set({ place: oneLine(event.target.value) })} /></label>
        <label className="grid grid-cols-[72px_minmax(0,1fr)] items-start gap-2 text-[11px] text-text-dim"><span className="pt-1.5">{copy.things}</span><Things key={setup.things.join('|') ? 'read' : 'none'} value={setup.things} hint={copy.thingsHint} onChange={(things) => set({ things })} /></label>
        <label className="grid grid-cols-[72px_minmax(0,1fr)] items-start gap-2 text-[11px] text-text-dim"><span className="pt-1.5">{copy.teller}</span>
          <select className={field} value={setup.teller.roleId ?? ''} onChange={(event) => tells(event.target.value)}>
            <option value="">{copy.nobody}</option>{setup.roles.filter(({ name }) => name.trim()).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <p className="pl-[80px] text-[11px] text-text-dim">{copy.person[setup.teller.person]}, {copy.tense[setup.teller.tense]}</p>
        <label className="grid grid-cols-[72px_minmax(0,1fr)] items-start gap-2 text-[11px] text-text-dim"><span className="pt-1.5">{copy.length}</span><input type="number" className={`${field} max-w-20`} min={4} max={60} value={setup.length} onChange={(event) => set({ length: Math.max(4, Math.min(60, Number(event.target.value) || 14)) })} /></label>
        <button type="submit" className={primary} disabled={!setup.roles.some(({ name }) => name.trim()) || !paragraphs.length}>{copy.start}</button>
        </div>
      </section>
    </form>
  );
}

/** These grow with what is written, but they are one line of text. */
const oneLine = (text: string): string => text.replace(/\s*\n\s*/g, ' ');

function Things({ value, hint, onChange }: { value: readonly string[]; hint: string; onChange: (value: string[]) => void }) {
  const [text, setText] = useState(value.join(', '));
  return <textarea rows={1} className={`${field} resize-none [field-sizing:content]`} value={text} placeholder={hint} onChange={(event) => { setText(event.target.value); onChange(event.target.value.split(',').map((thing) => thing.trim()).filter(Boolean)); }} />;
}
const STRANGER = '+';
function Add({ people, label, stranger, onAdd }: { people: readonly CodexEntry[]; label: string; stranger: string; onAdd: (id: string) => void }) {
  return <select className={`${field} max-w-44`} value="" aria-label={label} onChange={(event) => { if (event.target.value) onAdd(event.target.value); }}><option value="">{label}</option>{people.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}<option value={STRANGER}>{stranger}</option></select>;
}
