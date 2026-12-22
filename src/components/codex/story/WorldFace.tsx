// Everything there is of a card outside it: its portrait and its reading voice,
// and the figures, voices, sprites and videos other apps have made. Each says
// which moment of the story it is of, whether it still stands and why not. What
// is made again arrives beside the one there was, and the author keeps one.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AudioLines, Box, Clapperboard, ExternalLink, FileText, LoaderCircle, Undo2, UserRound } from 'lucide-react';
import { judgeMade, momentLabel, stagesOf, type Judged, type TraitContext } from '@/engines/codex/traits/model';
import { START, type OwnResult } from '@/engines/codex/traits/types';
import { useTranslation } from '@/i18n/useTranslation';
import { castRow } from '@/services/reading/chapter';
import { fetchVoices, suggestCast } from '@/services/reading/boltagon';
import { setReadingVoice } from '@/services/reading/ops';
import { settleOwnResult, setOwnMoment } from '@/services/cardTraits/ops';
import { worldPicture, type WorldMake, type WorldMoment, type WorldReason, type WorldResult } from '@/services/cardTraits/world';
import type { CodexEntry } from '@/types';
import { button, field, lower, plain, primary, say } from './copy';
import { useActs } from './useCardStory';
import { useWorldPicture, type WorldState } from './useWorld';

type Lang = 'es' | 'en';
const openThing = (uri: string) => { void window.electronAPI?.family?.open({ uri }); };

const ICONS: Record<string, typeof Box> = { voice: AudioLines, audio: AudioLines, video: Clapperboard, mesh: Box, character: UserRound };
function Picture({ uri, data, alt, type }: { uri?: string | null; data?: string; alt: string; type?: string }) {
  const shown = useWorldPicture(data ? null : uri ?? null);
  const src = data ?? shown, Icon = ICONS[(type ?? '').split('/')[0]] ?? FileText;
  if (src) return <img src={src} alt={alt} className="w-full rounded-sm object-cover" />;
  return type ? <span className="grid h-10 place-items-center rounded-sm border border-border text-text-dim"><Icon size={18} aria-hidden="true" /></span> : null;
}
/** The family's before and after. Its two addresses are attributes that share their names with DOM methods, so they are set by hand. */
const CompareTag = 'hoard-compare' as 'div';
function Compare({ before, after }: { before: string; after: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.setAttribute('before', before); ref.current?.setAttribute('after', after); }, [before, after]);
  return <CompareTag ref={ref} {...{ bare: '' }} />;
}
function Reasons({ why, lang }: { why: readonly WorldReason[]; lang: Lang }) {
  return <ul className="text-sm text-text-primary">{why.slice(0, 4).map(row => <li key={`${row.part}:${row.trait}`}>{row.text[lang]}</li>)}{why.length > 4 && <li className="text-xs text-text-dim">+{why.length - 4}</li>}</ul>;
}
/** A value inside a sentence, without the capital its field starts with. */
const flat = (value: string) => { const [first, second = ''] = value.split(' '); return second && first.slice(1) === first.slice(1).toLowerCase() && second[0] === second[0].toLowerCase() ? lower(value) : value; };
/** The same sentences the Hub writes, for what this app keeps by itself. */
function ownReasons(judged: Judged, context: TraitContext, entry: CodexEntry, lang: Lang): string[] {
  const stages = stagesOf(entry, context);
  return judged.why.map(row => {
    const stage = [...stages].reverse().find(item => (!judged.until || item.order <= judged.until.order) && row.trait in (item.set[row.part] ?? {}));
    const when = stage && stage.order > 0 ? lower(momentLabel(stage.moment, lang)) : null;
    if (row.before === null) return lang === 'es' ? `${row.trait}: ${row.now}${when ? `, desde el ${when}` : ''}` : `${row.trait}: ${row.now}${when ? `, since ${when}` : ''}`;
    if (row.now === null) return lang === 'es' ? `${row.trait}: ya no${when ? `, desde el ${when}` : ''}` : `${row.trait}: gone${when ? `, since ${when}` : ''}`;
    return lang === 'es' ? `${row.trait}: antes ${flat(row.before)}; ahora ${flat(row.now)}${when ? `, desde el ${when}` : ''}` : `${row.trait}: was ${flat(row.before)}; now ${flat(row.now)}${when ? `, since ${when}` : ''}`;
  });
}
function Moments({ value, context, stages, onPick, label }: { value: string; context: TraitContext; stages: readonly string[]; onPick: (id: string) => void; label: string }) {
  const { locale } = useTranslation(), lang = locale === 'en' ? 'en' : 'es';
  const ids = new Set([...stages, ...(value ? [value] : [])]);
  return <select aria-label={label} value={value} onChange={event => onPick(event.target.value)} className={`${field} max-w-44 py-0.5 text-xs`}>
    <option value="">{say(locale, 'latest')}</option>
    {ids.has(START) && <option value={START}>{say(locale, 'start')}</option>}
    {context.moments.filter(row => ids.has(row.writingId)).map(row => <option key={row.writingId} value={row.writingId}>{momentLabel(row, lang)}</option>)}
  </select>;
}
const Spin = () => <LoaderCircle size={13} className="animate-spin" aria-hidden="true" />;

export default function WorldFace({ entry, eraId, context, world }: { entry: CodexEntry; eraId?: string; context: TraitContext; world: WorldState }) {
  const { locale } = useTranslation(), lang: Lang = locale === 'en' ? 'en' : 'es', scope = { projectId: entry.projectId, eraId };
  const acts = useActs(entry.projectId), [voices, setVoices] = useState<Record<string, string>>({}), [proposal, setProposal] = useState<{ voice: string; name: string } | 'same' | null>(null), [asking, setAsking] = useState(false);
  const [asks, setAsks] = useState<{ make: WorldMake; values: Record<string, string> } | null>(null), [decided, setDecided] = useState<number | null>(null);
  const stages = useMemo(() => stagesOf(entry, context).map(stage => stage.at), [entry, context]);
  const { view, reload } = world;
  // What was made elsewhere meanwhile is seen on coming here.
  useEffect(reload, [reload]);
  const judged = (result: OwnResult) => entry.traits?.[result] ? judgeMade(entry, result, entry.traits[result]!, context) : null;

  const takePortrait = (row: WorldResult) => acts.run(say(locale, 'asPortrait'), async () => {
    const dataUrl = row.result.uri ? await worldPicture(row.result.uri, true) ?? await worldPicture(row.result.uri) : null;
    if (!dataUrl) throw new Error(lang === 'es' ? 'No se ha podido traer la imagen.' : 'The picture could not be fetched.');
    await (await import('@/services/familyMaterials/receive')).whReceiveImage({ projectId: entry.projectId, entryId: entry.id, dataUrl, portrait: true, name: row.result.title, ...(row.at ? { at: row.at.id } : {}) });
  });
  const proposeVoice = async () => {
    setAsking(true); setProposal(null);
    await acts.run(say(locale, 'propose'), async () => {
      const [catalogue, answer] = await Promise.all([fetchVoices(), suggestCast([castRow(entry, 1)])]);
      const all = Object.fromEntries(catalogue.voices.map(voice => [voice.id, voice.name])); setVoices(all);
      const next = answer.cast[0]?.voice;
      setProposal(!next || next === entry.readingVoice?.voice ? 'same' : { voice: next, name: all[next] ?? next });
    });
    setAsking(false);
  };
  const make = async (item: WorldMake, args?: Record<string, string>) => {
    const answer = await world.start(`make:${item.route}`, '/api/materials/convert', { uri: view!.thing.uri, route: item.route, lang, ...(args ? { args } : {}) });
    if (answer?.state === 'needs_input') setAsks({ make: { ...item, asks: (answer.asks as WorldMake['asks'] | undefined) ?? item.asks }, values: args ?? {} }); else setAsks(null);
  };

  const own = (result: OwnResult) => {
    const made = entry.traits?.[result], state = judged(result), stale = state && state.state !== 'ok';
    return (
      <li key={result} data-testid={`world-own-${result}`} data-state={state?.state ?? 'unknown'} className="grid grid-cols-[4.5rem_1fr] gap-3 border-t border-border py-3 first:border-t-0">
        <div>{result === 'portrait' && <Picture data={entry.avatar} alt={entry.title} />}</div>
        <div className="grid min-w-0 gap-1.5">
          <div className="flex flex-wrap items-center gap-2"><span className="text-sm font-semibold text-text-primary">{say(locale, result === 'portrait' ? 'portrait' : 'readingVoice')}</span>
            {result === 'reading' && <span className="text-sm text-text-muted">{voices[entry.readingVoice!.voice] ?? entry.readingVoice!.voice.replace(/^./, c => c.toUpperCase())}</span>}
            {made && <Moments label={say(locale, 'moment')} value={made.writingId ?? ''} context={context} stages={stages} onPick={id => void acts.run(say(locale, 'moment'), () => setOwnMoment(scope, entry.id, result, id || undefined))} />}</div>
          {stale && <div className="border-l-2 border-accent-gold pl-2.5 text-sm">{state.state === 'until' && <p className="font-semibold">{say(locale, 'until', { x: lower(momentLabel(state.until ?? null, lang)) })}</p>}<ul>{ownReasons(state, context, entry, lang).map(text => <li key={text}>{text}</li>)}</ul></div>}
          {result === 'reading' && proposal && <div className="flex flex-wrap items-center gap-2 text-sm">{proposal === 'same' ? say(locale, 'sameVoice') : <><span>{proposal.name}</span>
            <button type="button" data-testid="world-voice-keep" className={primary} onClick={() => void acts.run(proposal.name, async () => { await setReadingVoice(entry.projectId, entry.id, { voice: proposal.voice }, eraId); setProposal(null); })}>{say(locale, 'keepNew')}</button>
            <button type="button" className={button} onClick={() => setProposal(null)}>{say(locale, 'keepOld')}</button></>}</div>}
          <div className="flex flex-wrap gap-1">
            {result === 'reading' && <button type="button" data-testid="world-voice-propose" disabled={asking} className={stale ? button : plain} onClick={() => void proposeVoice()}>{asking && <Spin />}{say(locale, 'propose')}</button>}
            {stale && <button type="button" data-testid={`world-own-fine-${result}`} disabled={acts.busy} className={plain} onClick={() => void acts.run(say(locale, 'fine'), () => settleOwnResult(scope, entry.id, result, state.state === 'until' ? undefined : made?.writingId))}>{say(locale, 'fine')}</button>}
          </div>
        </div>
      </li>
    );
  };
  const moment = (at: WorldMoment | null) => at ? at.label[lang] : say(locale, 'latest');
  const decide = async (id: number, keep: boolean) => { if (await world.tell('/api/world/decide', { id, keep })) setDecided(id); };
  const work = (row: WorldResult) => {
    const busy = world.busy.has(`redo:${row.id}`), stale = row.state === 'old' || row.state === 'until';
    return (
      <li key={row.id} data-testid="world-result" data-id={row.id} data-state={row.state} className="grid grid-cols-[4.5rem_1fr] gap-3 border-t border-border py-3 first:border-t-0">
        <div><Picture uri={row.result.uri} alt={row.result.title} type={row.type} /></div>
        <div className="grid min-w-0 gap-1.5">
          <div className="flex flex-wrap items-baseline gap-x-2 text-sm"><span className="font-semibold text-text-primary">{row.result.app_name.replace(/['’]s? Hoard$/i, '').replace(/ Hoard$/i, '')}</span><span className="min-w-0 truncate text-text-muted">{row.result.title}</span><span className="text-xs text-text-dim">{moment(row.at)}{row.via ? `, ${say(locale, 'via')} ${row.via.title}` : ''}</span></div>
          {stale && !row.offer && <div className="border-l-2 border-accent-gold pl-2.5">{row.state === 'until' && row.until && <p className="text-sm font-semibold">{say(locale, 'until', { x: lower(row.until.label[lang]) })}</p>}<Reasons why={row.why} lang={lang} /></div>}
          {row.offer && <div className="grid gap-2" data-testid="world-offer">
            <p className="text-sm font-semibold text-text-primary">{say(locale, 'offer')}</p>
            {row.result.uri && row.offer.result.uri && customElements.get('hoard-compare') ? <Compare before={row.result.uri} after={row.offer.result.uri} /> : <div className="grid max-w-md grid-cols-2 gap-3 text-xs text-text-muted"><figure className="grid content-start gap-1"><Picture uri={row.result.uri} alt={say(locale, 'beforeShort')} type={row.type} /><figcaption>{say(locale, 'beforeShort')}</figcaption></figure><figure className="grid content-start gap-1"><Picture uri={row.offer.result.uri} alt={say(locale, 'now')} type={row.type} /><figcaption>{say(locale, 'now')}</figcaption></figure></div>}
            <div className="flex flex-wrap gap-1"><button type="button" data-testid="world-keep" className={primary} onClick={() => void decide(row.offer!.id, true)}>{say(locale, 'keepNew')}</button><button type="button" data-testid="world-discard" className={button} onClick={() => void decide(row.offer!.id, false)}>{say(locale, 'keepOld')}</button></div>
          </div>}
          <div className="flex flex-wrap gap-1">
            {stale && !row.offer && row.can_redo && <button type="button" data-testid="world-redo" disabled={busy} className={button} onClick={() => void world.start(`redo:${row.id}`, '/api/world/redo', { id: row.id, ...(row.state === 'until' && row.until ? { at: row.until.at } : {}) })}>{busy && <Spin />}{say(locale, busy ? 'working' : 'redo')}</button>}
            {stale && !row.offer && !row.via && <button type="button" data-testid="world-fine" className={plain} onClick={() => void world.tell('/api/world/accept', { id: row.id })}>{say(locale, 'fine')}</button>}
            {row.type === 'image' && !row.offer && <button type="button" data-testid="world-portrait" disabled={acts.busy} className={plain} onClick={() => void takePortrait(row)}>{say(locale, 'asPortrait')}</button>}
            {row.result.uri && <button type="button" className={plain} onClick={() => openThing(row.result.uri!)}><ExternalLink size={12} aria-hidden="true" />{say(locale, 'open')}</button>}
          </div>
        </div>
      </li>
    );
  };
  const missing = view?.can_make.filter(item => !item.have) ?? [];
  return (
    <div className="space-y-4" data-testid="card-world">
      {(world.error || acts.error) && <p role="alert" className="text-xs text-danger">{world.error || acts.error}</p>}
      {(acts.undo || decided !== null) && <p role="status" className="flex items-center justify-between gap-2 text-xs text-text-muted"><span className="truncate">{acts.undo?.label ?? say(locale, 'offer')}</span><button type="button" data-testid="world-undo" className={plain} onClick={() => { if (acts.undo) void acts.undo.run(); else { void world.tell('/api/world/undo', { id: decided }); setDecided(null); } }}><Undo2 size={12} aria-hidden="true" />{say(locale, 'undo')}</button></p>}
      <ul>{entry.avatar && own('portrait')}{entry.type === 'character' && entry.readingVoice && own('reading')}{view?.made.map(work)}</ul>
      {world.down ? <p className="flex flex-wrap items-center gap-2 text-sm text-text-muted">{say(locale, 'hubDown')}<button type="button" className={button} onClick={world.reload}>{say(locale, 'retry')}</button></p>
        : view && !view.made.length ? <p className="text-sm text-text-muted">{say(locale, 'none')}</p> : null}
      {view && view.made.filter(row => (row.state === 'old' || row.state === 'until') && row.can_redo && !row.offer).length > 1 && <button type="button" data-testid="world-redo-all" disabled={world.busy.has('all')} className={button} onClick={() => void world.start('all', '/api/world/redo', { source: view.thing.uri }).then(async answer => {
        for (const row of (answer?.started as Array<{ conversion?: string }> | undefined) ?? []) if (row.conversion) await world.start(`errand:${row.conversion}`, '/api/materials/convert/resume', { id: row.conversion });
      })}>{(world.busy.has('all') || [...world.busy].some(key => key.startsWith('errand:'))) && <Spin />}{say(locale, 'redoAll')}</button>}
      {missing.length > 0 && <div className="flex flex-wrap gap-1 border-t border-border pt-3" aria-label={say(locale, 'make')} role="group">
        {missing.map(item => <button key={item.route} type="button" data-testid="world-make" title={item.does[lang]} disabled={world.busy.has(`make:${item.route}`)} className={button} onClick={() => item.asks.some(ask => ask.required) ? setAsks({ make: item, values: {} }) : void make(item)}>{world.busy.has(`make:${item.route}`) && <Spin />}{item.app_name.replace(/['’]s? Hoard$/i, '').replace(/ Hoard$/i, '')}: {lower(item.label[lang])}</button>)}
      </div>}
      {asks && <form className="flex flex-wrap items-end gap-2 rounded border border-border bg-elevated p-3" onSubmit={event => { event.preventDefault(); void make(asks.make, asks.values); }}>
        {asks.make.asks.map(ask => <label key={ask.arg} className="grid gap-1 text-xs text-text-dim">{ask.label[lang]}<input required={ask.required} value={asks.values[ask.arg] ?? ''} onChange={event => setAsks({ ...asks, values: { ...asks.values, [ask.arg]: event.target.value } })} className={field} /></label>)}
        <button type="submit" className={primary}>{say(locale, 'make')}</button><button type="button" className={plain} onClick={() => setAsks(null)}>{say(locale, 'cancel')}</button>
      </form>}
    </div>
  );
}
