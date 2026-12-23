import { useTranslation } from '@/i18n/useTranslation';
import { clock } from '../core/text';
import type { PlayPage } from '../types';
import { pathLines } from './pathLines';
import { label } from './ui';

export default function Path({ pages, trail, busy, onReturn }: { pages: PlayPage[]; trail: PlayPage[]; busy: boolean; onReturn: (page: PlayPage) => void }) {
  const { t } = useTranslation();
  const own = new Set(trail.map((page) => page.id)), head = trail[trail.length - 1]?.id;
  return <div className="space-y-0.5" data-testid="play-path">{pathLines(pages, trail).map(({ page, depth }) => (
    <button key={page.id} type="button" aria-current={page.id === head || undefined} disabled={busy} title={page.id === head ? undefined : t('play.path.return')} style={{ paddingLeft: 8 + Math.min(depth, 8) * 12 }} onClick={() => { if (page.id !== head) onReturn(page); }}
      className={`flex w-full items-start gap-2 rounded-lg py-1.5 pr-2 text-left text-sm transition hover:bg-elevated disabled:opacity-60 ${page.id === head ? 'bg-accent-gold/15 text-accent-gold' : own.has(page.id) ? 'text-text-primary' : 'text-text-dim'}`}>
      <span className="w-5 shrink-0 tabular-nums text-text-dim">{page.n}</span><span className="min-w-0 flex-1">{page.input ?? t('play.path.first')}</span><span className={`${label} shrink-0`}>{page.state.over ? page.state.over.title : page.kept !== undefined ? t('play.kept') : clock(page.state.at)}</span>
    </button>
  ))}</div>;
}
