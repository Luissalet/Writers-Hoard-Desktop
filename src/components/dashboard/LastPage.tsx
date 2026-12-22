// The page where the writing stopped, open at its last lines: the first thing
// on Home is the sentence to go on from.

import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { useTranslation } from '@/i18n/useTranslation';
import { lastLines } from './lastLines';
import './lastPage.css';

export default function LastPage({ writingId, projectTitle, when, onOpen }: { writingId: string; projectTitle: string; when: string | null; onOpen: () => void }) {
  const { t, locale } = useTranslation();
  const row = useLiveQuery(() => db.writings.get(writingId), [writingId]);
  if (!row) return null;
  const lines = lastLines(row.content);
  if (!lines.length) return null;
  return <div className="wh-last" data-testid="last-page" data-hoard-thing={`hoard://writer/writing/${encodeURIComponent(row.id)}`} data-hoard-type="document/docx" data-hoard-title={row.title} onClick={onOpen}>
    <div className="wh-last-page">{lines.map((line, index) => <p key={index}>{line}</p>)}</div>
    <div className="wh-last-side">
      <strong>{row.title}</strong>
      {projectTitle && <span>{projectTitle}</span>}
      <span>{[t('projectCard.words').replace('{n}', row.wordCount.toLocaleString(locale)), when?.toLocaleLowerCase(locale)].filter(Boolean).join(', ')}</span>
      <button type="button" className="h-btn h-btn-1" onClick={event => { event.stopPropagation(); onOpen(); }}>{t('dashboard.goOn')}</button>
    </div>
  </div>;
}
