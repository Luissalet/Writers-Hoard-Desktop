import { useState } from 'react';
import { toast } from '@/components/common/toast';
import { useTranslation } from '@/i18n/useTranslation';
import { clock } from '../core/text';
import { gamesChanged } from '../runner';
import { deleteGame, restoreGame } from '../store';
import type { PlayGame, PlayPage } from '../types';
import { showPlay } from '../view';
import { fill } from './copy';

export default function Shelf({ projectId, games, heads }: { projectId: string; games: PlayGame[]; heads: Record<string, PlayPage> }) {
  const { t, locale } = useTranslation();
  const [picked, setPicked] = useState(games[0].id);
  const game = games.find((row) => row.id === picked) ?? games[0], head = heads[game.id];
  const open = (id: string) => showPlay(projectId, { game: id });
  const where = (row: PlayGame): string => {
    const page = heads[row.id];
    if (!page) return t('play.status.ready');
    return page.state.over ? fill(t('play.status.over'), { title: page.state.over.title }) : fill(t('play.status.page'), { n: page.n, time: clock(page.state.at, row.adventure.style.lang) });
  };
  async function remove() {
    const kept = await deleteGame(game.id);
    gamesChanged();
    if (kept) toast.withAction('info', t('play.deleted'), { label: t('play.undo'), onAction: () => { void restoreGame(kept).then(gamesChanged); } }, 8000);
  }
  return <div className="wp wp-shelf">
    <div className="wp-list">
      <div className="h-herr"><b className="h-crece">{t('play.games')}</b><button type="button" className="h-btn h-btn-1" onClick={() => showPlay(projectId, { making: true })}>{t('play.new')}</button></div>
      <div className="h-rueda"><table className="h-tabla">
        <thead><tr><th>{t('play.col.title')}</th><th>{t('play.col.hero')}</th><th className="wp-wide">{t('play.col.when')}</th><th>{t('play.col.at')}</th><th className="wp-wide h-num">{t('play.col.last')}</th></tr></thead>
        <tbody>{games.map((row) => <tr key={row.id} tabIndex={0} aria-selected={row.id === game.id} data-hoard-thing={`hoard://writer/play/${encodeURIComponent(row.id)}`} data-hoard-type="game" data-hoard-title={row.title}
          onClick={() => setPicked(row.id)} onDoubleClick={() => open(row.id)} onFocus={() => setPicked(row.id)}
          onKeyDown={(event) => { if (event.key === 'Enter') open(row.id); if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); (event.key === 'ArrowDown' ? event.currentTarget.nextElementSibling : event.currentTarget.previousElementSibling as Element | null)?.scrollIntoView({ block: 'nearest' }); ((event.key === 'ArrowDown' ? event.currentTarget.nextElementSibling : event.currentTarget.previousElementSibling) as HTMLElement | null)?.focus(); } }}>
          <td>{row.title}</td><td>{row.adventure.hero.name}</td><td className="wp-wide">{row.momentLabel}</td><td>{where(row)}</td><td className="wp-wide h-num">{new Date(row.updatedAt).toLocaleDateString(locale === 'en' ? 'en-GB' : 'es-ES', { day: 'numeric', month: 'short' })}</td>
        </tr>)}</tbody>
      </table></div>
    </div>
    <aside className="wp-detail">
      <div className="h-panel-cab">{game.title}</div>
      <div className="h-rueda wp-pad">
        {head
          ? <><p className="wp-label">{t('play.lastLines')}</p><div className="wp-excerpt" data-look="content">{lastLines(head.text).map((line, index) => <p key={index}>{line}</p>)}</div></>
          : <div className="wp-excerpt" data-look="content"><p>{game.adventure.premise}</p></div>}
      </div>
      <div className="wp-foot">
        <button type="button" className="h-btn h-btn-1" onClick={() => open(game.id)}>{t(!head ? 'play.begin' : head.state.over ? 'play.reads' : 'play.continue')}</button>
        <span className="h-crece" />
        <button type="button" className="h-btn h-btn-0 h-btn-x" onClick={() => void remove()}>{t('play.delete')}</button>
      </div>
    </aside>
  </div>;
}

function lastLines(text: string): string[] {
  const rows = text.split(/\n+/).filter(Boolean), out: string[] = [];
  for (let at = rows.length - 1; at >= 0 && out.join(' ').length < 380; at -= 1) out.unshift(rows[at]);
  return out;
}
