// A card trait by trait, at the moment of the story the author picks, and what
// the manuscript says of them that the card does not.
import { useId, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Undo2 } from 'lucide-react';
import { traitNames } from '@/engines/codex/traits/detect';
import { partOfField, traitWordIn } from '@/engines/codex/traits/lexicon';
import { cardLanguage, momentLabel, stagesOf, traitsAt, type TraitContext, type TraitRow } from '@/engines/codex/traits/model';
import { START, TRAIT_PARTS, type TraitPart } from '@/engines/codex/traits/types';
import type { TraitFinding } from '@/engines/codex/traits/detect';
import { useTranslation } from '@/i18n/useTranslation';
import { discardFinding, keepFinding } from '@/services/cardTraits/findings';
import { removeTraitChange, setBaseTrait, setTraitChange } from '@/services/cardTraits/ops';
import type { CodexEntry } from '@/types';
import { fieldName } from '../fieldLabels';
import { fieldLabel } from '@/services/familyMaterials/labels';
import { button, field, lower, PART_NAMES, plain, primary, say } from './copy';
import Findings from './Findings';
import { useActs } from './useCardStory';

const LATEST = '';
/** A trait called as its field is, in whichever language the card is written, is named in the language of the screen. */
const ownName = (key: string, trait: string, lang: 'es' | 'en'): string => { const label = fieldLabel(key); return [label.es, label.en].some(name => name.toLowerCase() === trait.toLowerCase()) ? label[lang] : trait; };
interface Editing { row?: TraitRow; trait: string; value: string; at: string; part: TraitPart | '' }

export default function TraitsFace({ entry, eraId, context, findings }: { entry: CodexEntry; eraId?: string; context: TraitContext; findings: TraitFinding[] | null }) {
  const { t, locale } = useTranslation(), lang = locale === 'en' ? 'en' : 'es';
  const navigate = useNavigate(), names = useId(), scope = { projectId: entry.projectId, eraId };
  const [at, setAt] = useState(LATEST), [editing, setEditing] = useState<Editing | null>(null);
  const acts = useActs(entry.projectId);
  const stages = useMemo(() => stagesOf(entry, context), [entry, context]);
  // A trait that counts for two parts (their sex, for the look and for the voice) is shown once.
  const rows = useMemo(() => traitsAt(entry, at ? { writingId: at } : null, context).filter((row, index, all) => all.findIndex(other => other.trait === row.trait && other.value === row.value) === index), [entry, context, at]);
  const nameOf = (id: string) => id === START ? say(locale, 'start') : momentLabel(context.moments.find(row => row.writingId === id) ?? null, lang);
  const parts = TRAIT_PARTS.filter(part => rows.some(row => row.part === part));
  const cardLang = cardLanguage(entry);
  const open = (finding: TraitFinding) => {
    const search = new URLSearchParams({ writing: finding.writingId, quote: finding.quote, ...(eraId ? { era: eraId } : {}) });
    navigate(`/project/${encodeURIComponent(entry.projectId)}/writings?${search}`);
  };
  const start = (row?: TraitRow) => setEditing({ row, trait: row?.trait ?? '', value: row?.value ?? '', at: at || row?.change?.writingId || START, part: row?.part ?? '' });
  const save = async () => {
    if (!editing?.trait.trim()) return;
    const { row, trait, value, at: from } = editing, part = editing.part || traitWordIn(trait)?.word.part || partOfField(trait, entry.type);
    await acts.run(`${trait}: ${value || say(locale, 'gone')}`, () => from === START
      ? setBaseTrait(scope, entry.id, trait, value, row?.field && row.trait === trait && Object.keys(entry.fields).some(key => key === row.field && key.toLowerCase() === trait.toLowerCase()) ? row.field : undefined)
      : setTraitChange(scope, entry.id, { part, trait, value, writingId: from }));
    setEditing(null);
  };
  const form = editing && (
    <form className="grid gap-2 rounded-lg border border-border bg-surface p-3 text-sm" data-testid="trait-form" onSubmit={event => { event.preventDefault(); void save(); }}>
      <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
        <label className="grid gap-1 text-xs text-text-dim">{say(locale, 'trait')}<input autoFocus={!editing.row} list={names} required maxLength={80} value={editing.trait} readOnly={!!editing.row} onChange={event => setEditing({ ...editing, trait: event.target.value })} className={field} /></label>
        <label className="grid gap-1 text-xs text-text-dim">{say(locale, 'value')}<input autoFocus={!!editing.row} maxLength={400} value={editing.value} placeholder={say(locale, 'valueGone')} onChange={event => setEditing({ ...editing, value: event.target.value })} className={field} /></label>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs text-text-dim">{say(locale, 'from')}
          <select data-testid="trait-from" value={editing.at} onChange={event => setEditing({ ...editing, at: event.target.value })} className={field}>
            <option value={START}>{say(locale, 'start')}</option>
            {context.moments.map(row => <option key={row.writingId} value={row.writingId}>{momentLabel(row, lang)}{row.chapter !== null && row.title ? `, ${row.title}` : ''}</option>)}
          </select>
        </label>
        {!editing.row && editing.at !== START && <label className="grid gap-1 text-xs text-text-dim">{say(locale, 'part')}
          <select value={editing.part || traitWordIn(editing.trait)?.word.part || partOfField(editing.trait, entry.type)} onChange={event => setEditing({ ...editing, part: event.target.value as TraitPart })} className={field}>{TRAIT_PARTS.map(part => <option key={part} value={part}>{PART_NAMES[part][lang]}</option>)}</select>
        </label>}
        <span className="ml-auto flex gap-1"><button type="button" className={plain} onClick={() => setEditing(null)}>{say(locale, 'cancel')}</button><button type="submit" disabled={acts.busy} data-testid="trait-save" className={primary}>{say(locale, 'save')}</button></span>
      </div>
      <datalist id={names}>{(['look', 'clothes', 'voice'] as const).flatMap(part => traitNames(part, cardLang)).map(name => <option key={name} value={name} />)}</datalist>
    </form>
  );
  return (
    <div className="space-y-4" data-testid="card-traits">
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label={say(locale, 'moment')}>
        {(stages.length > 1 ? [...stages.map(stage => stage.at), LATEST] : []).map(id => (
          <button key={id || 'latest'} type="button" aria-pressed={at === id} data-testid={`trait-stage-${id || 'latest'}`} onClick={() => setAt(id)}
            className={`rounded px-2 py-1 text-xs ${at === id ? 'bg-elevated font-semibold text-text-primary shadow-sm' : 'text-text-muted hover:text-text-primary'}`}>{id ? nameOf(id) : say(locale, 'latest')}</button>
        ))}
        <button type="button" data-testid="trait-add" className={`${button} ml-auto`} onClick={() => start()}>{say(locale, 'add')}</button>
      </div>
      {editing && !editing.row && form}
      {(acts.undo || acts.error) && <p role={acts.error ? 'alert' : 'status'} className={`flex items-center justify-between gap-2 text-xs ${acts.error ? 'text-danger' : 'text-text-muted'}`}><span className="truncate">{acts.error ?? acts.undo?.label}</span>
        {!acts.error && <button type="button" data-testid="trait-undo" className={plain} onClick={() => void acts.undo?.run()}><Undo2 size={12} aria-hidden="true" />{say(locale, 'undo')}</button>}</p>}
      {!rows.length && <p className="text-sm text-text-muted">{say(locale, 'noTraits')}</p>}
      <dl className="grid gap-x-4 text-sm">
        {parts.map(part => (
          <div key={part} className="grid border-t border-border py-2 first:border-t-0 sm:grid-cols-[8rem_1fr]">
            <dt className="pt-2 text-xs text-text-dim sm:pt-2.5">{PART_NAMES[part][lang]}</dt>
            <dd className="min-w-0">
              {rows.filter(row => row.part === part).map(row => (
                <div key={row.trait} data-testid="trait-row" data-trait={row.trait} className="group">
                  {editing?.row && editing.row.part === row.part && editing.row.trait === row.trait ? <div className="py-1">{form}</div> : (
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1">
                      <span className="w-28 shrink-0 text-text-muted">{row.field?.toLowerCase() === row.trait.toLowerCase() ? fieldName(t, row.field) : row.field ? ownName(row.field, row.trait, lang) : row.trait}</span>
                      <span className={`min-w-0 flex-1 basis-28 sm:basis-48 ${row.change && row.change.writingId === at ? 'text-accent-gold' : 'text-text-primary'}`} title={row.change?.quote}>{row.value}</span>
                      {row.change && <span className="text-xs text-text-dim">{say(locale, 'since')} {lower(nameOf(row.change.writingId))}</span>}
                      <span className="flex gap-1 opacity-60 focus-within:opacity-100 group-hover:opacity-100">
                        <button type="button" data-testid="trait-change" className={plain} onClick={() => start(row)}>{say(locale, 'change')}</button>
                        {row.change && <button type="button" data-testid="trait-remove" disabled={acts.busy} className={plain} onClick={() => void acts.run(row.trait, () => removeTraitChange(scope, entry.id, row.change!.id))}>{say(locale, 'remove')}</button>}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </dd>
          </div>
        ))}
      </dl>
      <section className="space-y-1 border-t border-border pt-3">
        <h3 className="flex items-baseline gap-2 text-sm font-semibold text-text-primary">{say(locale, 'findings')}{findings?.length ? <span className="text-xs font-normal tabular-nums text-text-dim">{findings.length}</span> : null}</h3>
        {findings === null ? <p className="text-xs text-text-dim">{say(locale, 'reading')}</p> : !findings.length ? <p className="text-xs text-text-dim">{say(locale, 'noFindings')}</p>
          : <Findings findings={findings} chapterOf={nameOf} busy={acts.busy} onOpen={open} onKeep={(finding, value) => void acts.run(`${finding.trait}: ${value || say(locale, 'gone')}`, () => keepFinding(scope, finding, value))} onDiscard={finding => void acts.run(finding.trait, () => discardFinding(scope, finding))} />}
      </section>
    </div>
  );
}
