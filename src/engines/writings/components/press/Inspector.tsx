import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from '@/i18n/useTranslation';
import { BOOK_DESIGNS, type ProofFinding } from '@/engines/writings/press/types';
import { PAPERS, TRIMS, type PictureFit, type PressSettings } from '@/services/press/settings';
import { button, field, fill, nameOf, primary, quiet } from './strings';

type Change = (change: Partial<PressSettings>) => void;

function Row({ label, children, stacked }: { label: string; children: (id: string) => ReactNode; stacked?: boolean }) {
  const id = useId();
  return <div className={stacked ? 'space-y-1' : 'grid grid-cols-[8.5rem_minmax(0,1fr)] items-center gap-2'}><label htmlFor={id} className="block text-xs text-text-muted">{label}</label>{children(id)}</div>;
}
/** Writes when the field is left or Enter is pressed, so a half-typed word never sets the book. */
function Words({ id, value, onCommit, lines, placeholder }: { id: string; value: string; onCommit: (value: string) => void; lines?: number; placeholder?: string }) {
  const [draft, setDraft] = useState(value), [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); setDraft(value); }
  const commit = () => { if (draft !== value) onCommit(draft); };
  return lines
    ? <textarea id={id} rows={lines} value={draft} placeholder={placeholder} onChange={event => setDraft(event.target.value)} onBlur={commit} className={field} />
    : <input id={id} value={draft} placeholder={placeholder} onChange={event => setDraft(event.target.value)} onBlur={commit} onKeyDown={event => { if (event.key === 'Enter') commit(); }} className={field} />;
}
function Figure({ id, value, placeholder, min, max, step, onCommit }: { id: string; value?: number; placeholder?: number; min: number; max: number; step: number; onCommit: (value: number | undefined) => void }) {
  const shown = value === undefined ? '' : String(value), [draft, setDraft] = useState(shown), [seen, setSeen] = useState(shown);
  if (seen !== shown) { setSeen(shown); setDraft(shown); }
  const commit = () => { const next = draft.trim() === '' ? undefined : Math.min(max, Math.max(min, Number(draft.replace(',', '.')))); if (Number.isNaN(next)) setDraft(shown); else if (next !== value) onCommit(next); };
  return <input id={id} type="number" min={min} max={max} step={step} value={draft} placeholder={placeholder === undefined ? undefined : String(placeholder)} onChange={event => setDraft(event.target.value)} onBlur={commit} onKeyDown={event => { if (event.key === 'Enter') commit(); }} className={field} />;
}
function Pick({ id, value, options, onChange }: { id: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void }) {
  return <select id={id} value={value} onChange={event => onChange(event.target.value)} className={field}>{options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select>;
}
function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="flex min-h-7 cursor-pointer items-center gap-2 text-xs text-text-primary"><input type="checkbox" className="accent-accent-gold" checked={checked} onChange={event => onChange(event.target.checked)} />{label}</label>;
}

const SIZES: Record<PressSettings['design'], { size: number; leading: number; dropCap: boolean }> = {
  aldina: { size: 11.5, leading: 14.2, dropCap: true }, meseta: { size: 10.8, leading: 14.2, dropCap: false }, bolsillo: { size: 9.1, leading: 12, dropCap: false },
  ensayo: { size: 9.8, leading: 13.6, dropCap: false }, lamina: { size: 9.6, leading: 14.4, dropCap: false },
};

export interface BookPictureRow { key: string; src: string; page?: number }
export function DesignTab({ settings, change, pictures, onShow }: { settings: PressSettings; change: Change; pictures: readonly BookPictureRow[]; onShow: (picture: BookPictureRow) => void }) {
  const { t } = useTranslation();
  const own = SIZES[settings.design], trim = settings.trim ?? TRIMS[settings.design];
  const changed = settings.trim || settings.size || settings.leading || settings.open || settings.dropCap !== undefined || settings.running !== undefined || settings.scene;
  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label={t('press.tab.design')} className="space-y-1.5">
        {BOOK_DESIGNS.map(design => (
          <button key={design} type="button" role="radio" aria-checked={settings.design === design} data-press-design={design} className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2 rounded-lg border px-3 py-2 text-left text-xs transition ${settings.design === design ? 'border-accent-gold/60 bg-accent-gold/10' : 'border-border hover:bg-elevated'}`} onClick={() => change({ design, trim: undefined, size: undefined, leading: undefined, open: undefined, dropCap: undefined, scene: undefined, running: undefined })}>
            <span className={`font-semibold ${settings.design === design ? 'text-accent-gold' : 'text-text-primary'}`}>{t(`press.design.${design}`)}</span><span className="text-[11px] tabular-nums text-text-dim">{TRIMS[design].join(' × ')}</span>
            <span className="col-span-2 text-[11px] text-text-muted">{t(`press.design.${design}.what`)}</span>
          </button>
        ))}
      </div>
      <div className="space-y-2 border-t border-border pt-3">
        <Row label={t('press.trim')}>{id => <div className="flex items-center gap-1.5 text-xs text-text-dim"><Figure id={id} value={settings.trim?.[0]} placeholder={trim[0]} min={90} max={300} step={1} onCommit={value => change({ trim: value === undefined ? undefined : [value, settings.trim?.[1] ?? trim[1]] })} /><span>×</span><Figure id={`${id}h`} value={settings.trim?.[1]} placeholder={trim[1]} min={120} max={330} step={1} onCommit={value => change({ trim: value === undefined ? undefined : [settings.trim?.[0] ?? trim[0], value] })} /></div>}</Row>
        <Row label={t('press.size')}>{id => <Figure id={id} value={settings.size} placeholder={own.size} min={7} max={18} step={0.1} onCommit={size => change({ size })} />}</Row>
        <Row label={t('press.leading')}>{id => <Figure id={id} value={settings.leading} placeholder={own.leading} min={8} max={30} step={0.1} onCommit={leading => change({ leading })} />}</Row>
        <Row label={t('press.openers')}>{id => <Pick id={id} value={settings.open ?? ''} onChange={value => change({ open: (value || undefined) as PressSettings['open'] })} options={[['', t('press.openers.own')], ['recto', t('press.openers.recto')], ['any', t('press.openers.any')]]} />}</Row>
        <Row label={t('press.scene')}>{id => <Pick id={id} value={settings.scene ?? ''} onChange={value => change({ scene: value || undefined })} options={[['', t('press.scene.own')], ['blank', t('press.scene.blank')], ['line', t('press.scene.line')], ['* * *', '* * *'], ['⁂', '⁂'], ['❦', '❦']]} />}</Row>
        <Row label={t('press.notes')}>{id => <Pick id={id} value={settings.notes ?? 'foot'} onChange={value => change({ notes: value as PressSettings['notes'] })} options={[['foot', t('press.notes.foot')], ['end', t('press.notes.end')]]} />}</Row>
        <Row label={t('press.language')}>{id => <Pick id={id} value={settings.language ?? ''} onChange={value => change({ language: (value || undefined) as PressSettings['language'] })} options={[['', t('press.language.auto')], ['es', 'Español'], ['en', 'English']]} />}</Row>
        <div className="grid grid-cols-2 gap-x-2">
          <Check label={t('press.dropCap')} checked={settings.dropCap ?? own.dropCap} onChange={dropCap => change({ dropCap })} />
          {settings.design !== 'aldina' && <Check label={t('press.running')} checked={settings.running ?? true} onChange={running => change({ running })} />}
        </div>
        <Check label={t('press.chapterImages')} checked={settings.chapterImages ?? false} onChange={chapterImages => change({ chapterImages })} />
        {pictures.length > 0 && <div className="space-y-2 border-t border-border pt-3">
          <p className="text-[10px] uppercase tracking-wider text-text-dim">{t('press.pictures')}</p>
          {pictures.map(picture => <div key={picture.key} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2" data-press-picture={picture.key}>
            <button type="button" onClick={() => onShow(picture)} title={picture.page ? fill(t('press.page'), { n: picture.page }) : undefined} aria-label={picture.page ? fill(t('press.page'), { n: picture.page }) : t('press.pictures')}><img src={picture.src} alt="" loading="lazy" className="max-h-12 max-w-full rounded" /></button>
            <Pick id={`picture-${picture.key}`} value={settings.pictures?.[picture.key] ?? ''} onChange={value => change({ pictures: { ...settings.pictures, [picture.key]: (value || undefined) as PictureFit } })} options={[['', t('press.picture.here')], ['top', t('press.picture.top')], ['page', t('press.picture.page')], ['spread', t('press.picture.spread')]]} />
          </div>)}
        </div>}
        {changed && <button type="button" className={quiet} onClick={() => change({ trim: undefined, size: undefined, leading: undefined, open: undefined, dropCap: undefined, scene: undefined, running: undefined })}>{t('press.reset')}</button>}
      </div>
    </div>
  );
}

export function MatterTab({ settings, change, maps }: { settings: PressSettings; change: Change; maps: readonly { id: string; title: string }[] }) {
  const { t } = useTranslation();
  const imprint = settings.imprint ?? {}, say = (key: keyof typeof imprint, value: unknown) => change({ imprint: { ...imprint, [key]: value || undefined } });
  const lines = [['publisher', 'press.publisher'], ['city', 'press.city'], ['year', 'press.year'], ['edition', 'press.edition'], ['copyright', 'press.copyright'], ['isbn', 'press.isbn'], ['deposit', 'press.deposit']] as const;
  return (
    <div className="space-y-2">
      <Row label={t('press.subtitle')}>{id => <Words id={id} value={settings.subtitle ?? ''} onCommit={subtitle => change({ subtitle })} />}</Row>
      <Row label={t('press.contents')}>{id => <Pick id={id} value={settings.contents ?? 'front'} onChange={value => change({ contents: value as PressSettings['contents'] })} options={[['front', t('press.contents.front')], ['back', t('press.contents.back')], ['none', t('press.contents.none')]]} />}</Row>
      <div className="grid grid-cols-2 gap-x-2">
        <Check label={t('press.halfTitle')} checked={settings.halfTitle ?? true} onChange={halfTitle => change({ halfTitle })} />
        <Check label={t('press.titlePage')} checked={settings.titlePage ?? true} onChange={titlePage => change({ titlePage })} />
      </div>
      {maps.length > 0 && <Row label={t('press.map')}>{id => <Pick id={id} value={settings.map?.id ?? ''} onChange={value => change({ map: value ? { ...settings.map, id: value } : undefined })} options={[['', t('press.map.none')], ...maps.map(map => [map.id, map.title] as const)]} />}</Row>}
      {settings.map && maps.length > 0 && <Row label={t('press.map.size')}>{id => <Pick id={id} value={settings.map?.spread ? 'spread' : 'page'} onChange={value => change({ map: { id: settings.map!.id, spread: value === 'spread' || undefined } })} options={[['page', t('press.map.page')], ['spread', t('press.map.spread')]]} />}</Row>}
      <Row stacked label={t('press.dedication')}>{id => <Words id={id} lines={2} value={settings.dedication ?? ''} onCommit={dedication => change({ dedication })} />}</Row>
      <Row stacked label={t('press.epigraph')}>{id => <Words id={id} lines={2} value={settings.epigraph?.text ?? ''} onCommit={text => change({ epigraph: { ...settings.epigraph, text } })} />}</Row>
      {settings.epigraph?.text && <Row label={t('press.epigraphSource')}>{id => <Words id={id} value={settings.epigraph?.source ?? ''} onCommit={source => change({ epigraph: { text: settings.epigraph!.text, source } })} />}</Row>}
      <div className="space-y-2 border-t border-border pt-3">
        {lines.map(([key, name]) => <Row key={key} label={t(name)}>{id => <Words id={id} value={String(imprint[key] ?? '')} onCommit={value => say(key, value)} />}</Row>)}
        <Row stacked label={t('press.credits')}>{id => <Words id={id} lines={3} value={(imprint.credits ?? []).join('\n')} onCommit={value => say('credits', value.split('\n').map(line => line.trim()).filter(Boolean))} />}</Row>
        <Row stacked label={t('press.rights')}>{id => <Words id={id} lines={3} value={imprint.rights ?? ''} onCommit={value => say('rights', value)} />}</Row>
        <Row label={t('press.colophon')}>{id => <Pick id={id} value={settings.colophon === true ? 'auto' : settings.colophon ? 'own' : ''} onChange={value => change({ colophon: value === 'auto' ? true : value === 'own' ? '…' : undefined })} options={[['', t('press.colophonNone')], ['auto', t('press.colophonAuto')], ['own', t('press.colophonOwn')]]} />}</Row>
        {typeof settings.colophon === 'string' && <Row stacked label={t('press.colophonOwn')}>{id => <Words id={id} lines={3} value={settings.colophon as string} onCommit={value => change({ colophon: value })} />}</Row>}
      </div>
    </div>
  );
}

export function CoverTab({ settings, change, hasPicture, blurb, picture }: { settings: PressSettings; change: Change; hasPicture: boolean; blurb: string; picture: ReactNode }) {
  const { t } = useTranslation();
  const cover = settings.cover ?? {}, say = (next: Partial<NonNullable<PressSettings['cover']>>) => change({ cover: { ...cover, ...next } });
  const colour = (key: 'background' | 'ink', name: string) => (
    <Row label={t(name)}>{id => <div className="flex items-center gap-2 text-xs text-text-dim"><input id={id} type="color" value={cover[key] ?? (key === 'ink' ? '#1a1a1a' : '#f2ead8')} onChange={event => say({ [key]: event.target.value })} className="h-8 w-12 shrink-0 cursor-pointer rounded-lg border border-border bg-elevated p-1" />{cover[key] ? <button type="button" className={quiet} onClick={() => say({ [key]: undefined })}>{t('press.cover.own')}</button> : <span>{t('press.cover.own')}</span>}</div>}</Row>
  );
  return (
    <div className="space-y-2">
      {picture}
      {hasPicture && <Check label={t('press.cover.picture')} checked={cover.picture ?? true} onChange={value => say({ picture: value })} />}
      {hasPicture && cover.picture !== false && <Row label={t('press.cover.layout')}>{id => <Pick id={id} value={cover.layout ?? ''} onChange={value => say({ layout: (value || undefined) as 'full' | 'band' | undefined })} options={[['', t('press.cover.own')], ['full', t('press.cover.full')], ['band', t('press.cover.band')]]} />}</Row>}
      {colour('background', 'press.cover.background')}
      {colour('ink', 'press.cover.ink')}
      <Row label={t('press.cover.paper')}>{id => <Pick id={id} value={cover.paper ?? 'ahuesado80'} onChange={paper => say({ paper })} options={PAPERS.map(paper => [paper, t(`press.paper.${paper}`)] as const)} />}</Row>
      <Row label={t('press.cover.flaps')}>{id => <Figure id={id} value={cover.flaps} placeholder={0} min={0} max={140} step={5} onCommit={flaps => say({ flaps })} />}</Row>
      <Row stacked label={t('press.cover.quote')}>{id => <Words id={id} lines={2} value={cover.quote ?? ''} onCommit={quote => say({ quote })} />}</Row>
      <Row stacked label={t('press.cover.back')}>{id => <Words id={id} lines={6} placeholder={blurb} value={cover.back ?? ''} onCommit={back => say({ back })} />}</Row>
      {(cover.flaps ?? 0) > 0 && <Row stacked label={t('press.cover.frontFlap')}>{id => <Words id={id} lines={4} value={cover['front-flap'] ?? ''} onCommit={value => say({ 'front-flap': value })} />}</Row>}
      {(cover.flaps ?? 0) > 0 && <Row stacked label={t('press.cover.backFlap')}>{id => <Words id={id} lines={4} value={cover['back-flap'] ?? ''} onCommit={value => say({ 'back-flap': value })} />}</Row>}
    </div>
  );
}

type ProofFilter = 'all' | 'page' | 'text';
interface ProofsProps {
  findings: readonly ProofFinding[]; chapterTitle: (block: string) => string; selected?: ProofFinding; composing: boolean; adjusted: boolean; pageOf: (finding: ProofFinding) => number | undefined;
  onSelect: (finding: ProofFinding) => void; onCompose: () => void; onRelease: () => void; onCorrect: (findings: readonly ProofFinding[]) => void;
}
export function ProofsTab({ findings, chapterTitle, selected, composing, adjusted, pageOf, onSelect, onCompose, onRelease, onCorrect }: ProofsProps) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<ProofFilter>('all');
  const shown = findings.filter(f => filter === 'all' || (filter === 'page') === (f.page !== undefined)), safe = shown.filter(f => f.fix);
  const [limit, setLimit] = useState(120);
  const where = (finding: ProofFinding) => { const page = pageOf(finding); return page ? fill(t('press.page'), { n: page }) : chapterTitle(finding.block ?? ''); };
  const kind = (finding: ProofFinding) => nameOf(t, finding);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={primary} onClick={onCompose} disabled={composing} title={t('press.composeHint')} data-press-compose>{t('press.compose')}</button>
        {safe.length > 1 && <button type="button" className={button} onClick={() => onCorrect(safe)} data-press-correct-all>{fill(t('press.correctAll'), { n: safe.length })}</button>}
        {adjusted && <button type="button" className={quiet} onClick={onRelease} disabled={composing}>{t('press.release')}</button>}
      </div>
      <div role="group" aria-label={t('press.tab.proofs')} className="grid grid-cols-3 gap-1 rounded-lg bg-deep p-1">
        {(['all', 'page', 'text'] as const).map(key => <button key={key} type="button" aria-pressed={filter === key} className={`rounded px-2 py-1 text-xs ${filter === key ? 'bg-elevated font-semibold text-text-primary shadow-sm' : 'text-text-muted hover:text-text-primary'}`} onClick={() => setFilter(key)}>{t(`press.filter.${key}`)}</button>)}
      </div>
      {shown.length === 0 ? <p className="text-xs text-text-dim">{t('press.noMarks')}</p> : (
        <ul data-testid="press-proofs" className="space-y-1.5">
          {shown.slice(0, limit).map((finding, index) => (
            <li key={`${finding.kind}${finding.block}${finding.page ?? ''}${finding.fix?.at ?? index}`} data-chosen={finding === selected || undefined} data-weight={finding.weight} className={`flex items-center gap-1 rounded-lg border pr-1.5 ${finding === selected ? 'border-accent-gold/60 bg-accent-gold/10' : 'border-border hover:bg-elevated'}`}>
              <button type="button" onClick={() => onSelect(finding)} className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2 px-2.5 py-1.5 text-left">
                <span className={`text-xs font-semibold ${finding.weight === 3 ? 'text-red-300' : 'text-text-primary'}`}>{kind(finding)}</span><span className="max-w-28 truncate text-[10px] text-text-dim">{where(finding)}</span>
                <span className="col-span-2 truncate font-serif text-xs text-text-muted">{finding.text}</span>
              </button>
              {finding.fix && <button type="button" className="shrink-0 rounded px-1.5 py-1 text-[11px] text-accent-gold hover:bg-accent-gold/10" onClick={() => onCorrect([finding])}>{t('press.correct')}</button>}
            </li>
          ))}
          {shown.length > limit && <li><button type="button" className={quiet} onClick={() => setLimit(value => value + 200)}>{fill(t('press.more'), { n: shown.length - limit })}</button></li>}
        </ul>
      )}
    </div>
  );
}
