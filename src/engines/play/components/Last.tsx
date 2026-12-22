import { useTranslation } from '@/i18n/useTranslation';
import { placeById } from '../core/state';
import { clock } from '../core/text';
import type { PlayGame, PlayPage } from '../types';

/** After the last page: what became of them, what was going on elsewhere, what was never known, and where the game left the novel. */
export default function Last({ game, page, noting }: { game: PlayGame; page: PlayPage; noting: boolean }) {
  const { t } = useTranslation();
  const a = game.adventure, s = page.state, lang = a.style.lang;
  const away = s.log.filter((row) => !row.seen && row.place), unknown = a.facts.filter((fact) => fact.secret && !(fact.id in s.known));
  return <div className="wp-row wp-last"><div className="wp-margin" /><div className="wp-text">
    <h2>{t('play.over')}</h2>
    {page.last?.after.length ? <><h3>{t('play.over.after')}</h3>{page.last.after.map((row, index) => <p key={index}><b>{row.who}.</b> {row.text}</p>)}</> : noting && <p className="wp-waiting"><span className="h-carga">{t('play.over.after')}</span></p>}
    {away.length > 0 && <><h3>{t('play.over.unseen')}</h3><dl>{away.map((row, index) => <div key={index}><dt>{clock(row.at, lang)}</dt><dd>{row.text} <i>{placeById(a, s, row.place)?.name}</i></dd></div>)}</dl></>}
    {unknown.length > 0 && <><h3>{t('play.over.unknown')}</h3>{unknown.map((fact) => <p key={fact.id}>{fact.text}</p>)}</>}
    {page.last && page.last.apart.length > 0 && <><h3>{t('play.over.apart')}</h3><table><thead><tr><th>{t('play.over.novel')}</th><th>{t('play.over.here')}</th></tr></thead><tbody>{page.last.apart.map((row, index) => <tr key={index}><td>{row.novel}</td><td>{row.here}</td></tr>)}</tbody></table></>}
  </div></div>;
}
