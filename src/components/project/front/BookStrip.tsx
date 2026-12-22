// The book laid flat: one piece per chapter, as wide as the chapter is long, so
// a short chapter or a stretch still in ideas is seen without counting words.

import { useRef } from 'react';
import { manuscriptMetadata, writingManuscriptId } from '@/engines/writings/manuscripts';
import { compareManuscriptOrder } from '@/engines/writings/chapterOrder';
import { useTranslation } from '@/i18n/useTranslation';
import type { Project, Writing, WritingStatus } from '@/types';
import { counted } from './words';

const STATES: readonly WritingStatus[] = ['finished', 'draft', 'idea'];

export default function BookStrip({ project, writings, here, onOpen }: { project: Project; writings: readonly Writing[]; here?: string; onOpen: (id: string) => void }) {
  const books = new Map<string, Writing[]>();
  for (const row of writings) {
    const id = writingManuscriptId(row);
    books.set(id, [...books.get(id) ?? [], row]);
  }
  return <>{[...books].map(([id, rows]) => <Strip key={id} title={books.size > 1 ? manuscriptMetadata(project, id).title : undefined} rows={rows.sort(compareManuscriptOrder)} here={here} onOpen={onOpen} />)}</>;
}

function Strip({ title, rows, here, onOpen }: { title?: string; rows: readonly Writing[]; here?: string; onOpen: (id: string) => void }) {
  const { t, locale } = useTranslation(), strip = useRef<HTMLOListElement>(null);
  const total = rows.reduce((sum, row) => sum + row.wordCount, 0);
  // Nothing written yet still takes a sliver: a chapter is there before its words.
  const least = Math.max(1, total * .012), stop = rows.some(row => row.id === here) ? here : rows[0].id;
  const step = (event: React.KeyboardEvent) => {
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : event.key === 'Home' ? -Infinity : event.key === 'End' ? Infinity : 0;
    if (!by) return;
    const keys = [...strip.current!.querySelectorAll('button')], at = keys.indexOf(document.activeElement as HTMLButtonElement);
    event.preventDefault();
    keys[Math.min(keys.length - 1, Math.max(0, at + by))]?.focus();
  };
  return <section aria-label={title ?? t('front.book')} data-testid="book-strip">
    <div className="wh-spine-head">
      <h3>{title ?? t('front.book')}</h3>
      {STATES.map(state => { const n = rows.filter(row => row.status === state).length; return n > 0 && <span key={state} data-state={state}>{counted(t, locale, `front.state.${state}`, n)}</span>; })}
    </div>
    <ol className="wh-spine" ref={strip} onKeyDown={step}>
      {rows.map(row => {
        const name = [row.chapter === undefined ? '' : `${row.chapter}.`, row.title].filter(Boolean).join(' ');
        return <li key={row.id} style={{ flexGrow: Math.max(row.wordCount, least) }}>
          <button type="button" data-state={row.status} aria-current={row.id === here ? 'true' : undefined} tabIndex={row.id === stop ? 0 : -1} onClick={() => onOpen(row.id)}
            title={`${name}\n${counted(t, locale, 'front.words', row.wordCount)}`} aria-label={`${name}, ${counted(t, locale, 'front.words', row.wordCount)}`}
            data-hoard-thing={`hoard://writer/writing/${encodeURIComponent(row.id)}`} data-hoard-type="document/docx" data-hoard-title={row.title}>
            <i /><span>{name}</span>
          </button>
        </li>;
      })}
    </ol>
  </section>;
}
