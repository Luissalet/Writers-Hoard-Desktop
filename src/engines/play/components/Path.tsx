import { useTranslation } from '@/i18n/useTranslation';
import { clock } from '../core/text';
import type { PlayPage } from '../types';
import { pathLines } from './pathLines';

export default function Path({ pages, trail, busy, onReturn }: { pages: PlayPage[]; trail: PlayPage[]; busy: boolean; onReturn: (page: PlayPage) => void }) {
  const { t } = useTranslation();
  const own = new Set(trail.map((page) => page.id)), head = trail[trail.length - 1]?.id;
  return <div className="wp-path">{pathLines(pages, trail).map(({ page, depth }) => <button key={page.id} type="button" className="h-fila" aria-current={page.id === head || undefined} data-own={own.has(page.id) || undefined} disabled={busy} title={page.id === head ? undefined : t('play.path.return')}
    style={{ paddingLeft: 8 + Math.min(depth, 8) * 12 }} onClick={() => { if (page.id !== head) onReturn(page); }}>
    <span className="wp-n">{page.n}</span><span className="h-crece">{page.input ?? t('play.path.first')}</span><small>{page.state.over ? page.state.over.title : page.kept !== undefined ? t('play.kept') : clock(page.state.at)}</small>
  </button>)}</div>;
}
