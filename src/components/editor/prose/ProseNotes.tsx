// What the prose reading says at the margin: one note per paragraph, so a page
// full of marks still reads in order. The one in hand carries its buttons.

import { PROSE_COPY } from './copy';
import './prose.css';
import type { ProseGroup } from './groups';
import type { ProseMark, ProseReview } from './useProse';
import '../marks.css';

type Locale = 'es' | 'en';

function ProseActions({ mark, prose, locale }: { mark: ProseMark; prose: ProseReview; locale: Locale }) {
  const copy = PROSE_COPY[locale];
  return <div className="wh-note-actions">
    {mark.fix ? <button type="button" className="h-btn h-btn-s" onClick={() => prose.keep(mark.id)}>{copy.keep}<kbd className="h-tecl">A</kbd></button>
      : prose.canRewrite && <button type="button" className="h-btn h-btn-s" onClick={() => prose.rewrite(mark.id)}>{copy.rewrite}<kbd className="h-tecl">R</kbd></button>}
    <button type="button" className="h-btn h-btn-s h-btn-0" onClick={() => prose.discard(mark.id)}>{copy.discard}<kbd className="h-tecl">X</kbd></button>
  </div>;
}

export function ProseNote({ group, prose, locale }: { group: ProseGroup; prose: ProseReview; locale: Locale }) {
  const { mark, more, active } = group, copy = PROSE_COPY[locale];
  return <>
    <button type="button" className="wh-note-text" aria-current={active || undefined} onClick={() => prose.select(mark.id)}>
      <span>{mark.why}{active && mark.hint ? ` ${mark.hint}` : ''}</span>
      {more > 0 && <small className="wh-prose-more">{copy.more(more)}</small>}
    </button>
    {active && <>
      <ProseActions mark={mark} prose={prose} locale={locale} />
      <button type="button" className="wh-prose-quiet" onClick={() => prose.silence(mark.kind)}>{copy.quiet}</button>
    </>}
  </>;
}

export function ProseBar({ prose, locale }: { prose: ProseReview; locale: Locale }) {
  const copy = PROSE_COPY[locale], says = prose.voice ? copy.voice[prose.voice.verdict] : '', traits = prose.voice && prose.voice.verdict !== 'near' ? prose.voice.traits.slice(0, 2).map(trait => trait.why).join(' ') : '';
  return <div className="wh-proposal-bar wh-prose-bar" role="region" aria-label={copy.name}>
    <span className="wh-proposal-what" aria-live="polite">
      <b>{prose.reading ? copy.reading : prose.marks.length ? copy.marks(prose.marks.length) : copy.nothing}</b>
      {says && <span className="wh-proposal-asked" title={traits || undefined}>{says}{traits ? `: ${traits}` : ''}</span>}
      {prose.quiet > 0 && <button type="button" className="wh-prose-quiet" title={copy.back} onClick={prose.listen}>{copy.quieted(prose.quiet)}</button>}
    </span>
    {prose.marks.length > 0 && <span className="wh-proposal-steps">
      <button type="button" className="h-btn h-btn-0 h-btn-i" title={`${copy.previous} (K)`} aria-label={copy.previous} onClick={() => prose.step(-1)}><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="m3 9 4-4 4 4" /></svg></button>
      <button type="button" className="h-btn h-btn-0 h-btn-i" title={`${copy.next} (J)`} aria-label={copy.next} onClick={() => prose.step(1)}><svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="m3 5 4 4 4-4" /></svg></button>
    </span>}
    {prose.canUndo && <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={prose.undo}>{copy.undo}<kbd className="h-tecl">Z</kbd></button>}
    {prose.fixes > 1 && <button type="button" className="h-btn h-btn-s" onClick={prose.keepAll}>{copy.keepAll(prose.fixes)}</button>}
    <button type="button" className="h-btn h-btn-0 h-btn-s" onClick={prose.toggle}>{copy.close}</button>
  </div>;
}

/** On a narrow screen there is no margin: the mark in hand comes up from the bottom edge. */
export function ProseSheet({ prose, locale }: { prose: ProseReview; locale: Locale }) {
  const mark = prose.active;
  if (!mark) return null;
  return <div className="wh-proposal-sheet h-suelto" role="region" aria-label={PROSE_COPY[locale].name}>
    <p>{mark.why} {mark.hint}</p>
    <ProseActions mark={mark} prose={prose} locale={locale} />
  </div>;
}
