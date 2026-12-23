import { useState } from 'react';
import { DoorOpen, Plus, Trash2 } from 'lucide-react';
import EmptyState from '@/components/common/EmptyState';
import { toast } from '@/components/common/toast';
import { ConfirmDialog } from '@/engines/_shared';
import { useTranslation } from '@/i18n/useTranslation';
import { clock } from '../core/text';
import { gamesChanged } from '../runner';
import { deleteGame, restoreGame } from '../store';
import type { PlayGame, PlayPage } from '../types';
import { showPlay } from '../view';
import { fill } from './copy';
import { button, card, label, soft } from './ui';

/** The games of the project, the last one touched first. */
export default function Shelf({ projectId, games, heads }: { projectId: string; games: PlayGame[]; heads: Record<string, PlayPage> }) {
  const { t, locale } = useTranslation();
  const [removing, setRemoving] = useState<PlayGame | null>(null);
  const begin = () => showPlay(projectId, { making: true });
  const where = (game: PlayGame): string => {
    const page = heads[game.id];
    if (!page) return t('play.status.ready');
    return page.state.over ? fill(t('play.status.over'), { title: page.state.over.title }) : fill(t('play.status.page'), { n: page.n, time: clock(page.state.at, game.adventure.style.lang) });
  };
  // The game keeps it in the language of the book.
  const momentOf = (game: PlayGame): string => {
    const title = /«(.+)»$/.exec(game.momentLabel)?.[1], text = title ? fill(t('play.new.after'), { title }) : game.moment === null ? t('play.new.before') : game.momentLabel;
    return text.charAt(0).toLocaleLowerCase(locale) + text.slice(1);
  };
  async function remove(game: PlayGame) {
    setRemoving(null);
    const kept = await deleteGame(game.id);
    gamesChanged();
    if (kept) toast.withAction('info', t('play.deleted'), { label: t('play.undo'), onAction: () => restoreGame(kept).then(gamesChanged) });
  }
  return (
    <div className="space-y-4" data-testid="play-shelf">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-serif text-base font-semibold text-text-primary"><DoorOpen size={15} className="text-accent-gold" aria-hidden="true" />{t('engines.play.name')}</h2>
        {games.length > 0 && <button type="button" className={soft} onClick={begin}><Plus size={14} aria-hidden="true" />{t('play.new')}</button>}
      </div>
      {games.length === 0 ? <EmptyState icon={<DoorOpen size={40} className="text-accent-gold" />} title={t('play.empty')} message={t('engines.play.description')} action={{ label: t('play.new'), onClick: begin }} />
        : <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">{games.map((game) => {
          const head = heads[game.id];
          return (
            <li key={game.id} data-testid="play-game" className={`${card} flex flex-col gap-3 p-4`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="font-serif text-sm font-semibold text-text-primary">{game.title}</h3>
                  <p className={label}>{fill(t('play.new.you'), { name: game.adventure.hero.name })} · {momentOf(game)}</p>
                </div>
                <button type="button" className="rounded-lg p-1.5 text-text-dim transition hover:bg-danger/10 hover:text-danger" title={t('play.delete')} aria-label={`${t('play.delete')}: ${game.title}`} onClick={() => setRemoving(game)}><Trash2 size={14} aria-hidden="true" /></button>
              </div>
              <p className="line-clamp-3 flex-1 text-sm text-text-muted">{head ? lastLines(head.text) : game.adventure.premise}</p>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={button} onClick={() => showPlay(projectId, { game: game.id })}>{t(!head ? 'play.begin' : head.state.over ? 'play.reads' : 'play.continue')}</button>
                <span className={label}>{where(game)} · {new Date(game.updatedAt).toLocaleDateString(locale === 'en' ? 'en-GB' : 'es-ES', { day: 'numeric', month: 'short' })}</span>
              </div>
            </li>
          );
        })}</ul>}
      <ConfirmDialog open={removing !== null} destructive title={t('play.delete.title')} message={fill(t('play.delete.body'), { title: removing?.title ?? '' })} onConfirm={() => remove(removing!)} onCancel={() => setRemoving(null)} />
    </div>
  );
}

function lastLines(text: string): string {
  const rows = text.split(/\n+/).filter(Boolean), out: string[] = [];
  for (let at = rows.length - 1; at >= 0 && out.join(' ').length < 200; at -= 1) out.unshift(rows[at]);
  return out.join(' ');
}
