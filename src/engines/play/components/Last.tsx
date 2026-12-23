import type { ReactNode } from 'react';
import { useTranslation } from '@/i18n/useTranslation';
import { placeById } from '../core/state';
import { clock } from '../core/text';
import type { PlayGame, PlayPage } from '../types';

/** After the last page: what became of them, what was going on elsewhere, what was never known, and where the game left the novel. */
export default function Last({ game, page, noting }: { game: PlayGame; page: PlayPage; noting: boolean }) {
  const { t } = useTranslation();
  const a = game.adventure, s = page.state, lang = a.style.lang;
  const away = s.log.filter((row) => !row.seen && row.place), unknown = a.facts.filter((fact) => fact.secret && !(fact.id in s.known));
  const part = (title: string, content: ReactNode) => <section className="space-y-1"><h4 className="text-sm font-semibold text-text-primary">{t(title)}</h4><div className="space-y-1 text-sm text-text-muted">{content}</div></section>;
  return (
    <div className="space-y-4 border-t border-border pt-4" data-testid="play-last">
      <h3 className="font-serif text-base font-semibold text-accent-gold">{t('play.over')}</h3>
      {page.last?.after.length ? part('play.over.after', page.last.after.map((row, index) => <p key={index}><span className="text-text-primary">{row.who}.</span> {row.text}</p>)) : noting && <p className="text-sm text-text-dim">{t('play.over.after')}…</p>}
      {away.length > 0 && part('play.over.unseen', away.map((row, index) => <p key={index} className="flex gap-3"><span className="shrink-0 tabular-nums text-text-dim">{clock(row.at, lang)}</span><span>{row.text} <span className="text-text-dim">{placeById(a, s, row.place)?.name}</span></span></p>))}
      {unknown.length > 0 && part('play.over.unknown', unknown.map((fact) => <p key={fact.id}>{fact.text}</p>))}
      {page.last && page.last.apart.length > 0 && part('play.over.apart', <table className="w-full border-collapse text-left align-top"><thead><tr className="text-xs text-text-dim"><th className="w-1/2 border-b border-border py-1 pr-3 font-normal">{t('play.over.novel')}</th><th className="border-b border-border py-1 font-normal">{t('play.over.here')}</th></tr></thead><tbody>{page.last.apart.map((row, index) => <tr key={index}><td className="border-b border-border py-1.5 pr-3 align-top">{row.novel}</td><td className="border-b border-border py-1.5 align-top">{row.here}</td></tr>)}</tbody></table>)}
    </div>
  );
}
