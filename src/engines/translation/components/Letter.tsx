// The letter: how the book is told in the other language. Every line can be
// rewritten, and what the author wrote is never replaced by a proposal.
import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from '@/components/common/toast';
import type { Book } from '@/services/translation/book';
import { CHARTER_TEXTS, DIALOGUE_STYLES, type Address, type Charter, type DialogueStyle } from '@/services/translation/types';
import { undoTranslation, updateTranslation } from '@/services/translation/store';
import { refreshCharter } from '@/services/translation/propose';
import { Field } from './bits';
import { errorText, propose, useProposing, useSay } from './shared';
import { button, card, field, label as labelClass, link } from './ui';

export default function Letter({ book, onGo }: { book: Book; onGo: (writingId: string, key?: string) => void }) {
  const { say, locale } = useSay();
  const { translation, names } = book, { charter, target } = translation, proposing = useProposing(translation.id);
  const titles = new Map(book.chapters.map((c) => [c.writing.id, c.writing.title]));
  const update = (change: Parameters<typeof updateTranslation>[1]) => void updateTranslation(translation.id, change).catch((e: unknown) => toast.error(errorText(e)));
  const letter = (change: (now: Charter) => Partial<Charter>) => update((row) => ({ charter: { ...row.charter, ...change(row.charter) } }));
  const own = (now: Charter, key: string, keep: boolean) => { const rest = (now.own ?? []).filter((k) => k !== key); return keep ? [...rest, key] : rest; };
  const reread = async () => {
    try { const receipt = await refreshCharter(translation.id, locale, { model: false }); toast.withAction('success', say('tr.letter.reread.done'), { label: say('tr.undo'), onAction: () => undoTranslation(receipt) }); }
    catch (e) { toast.error(errorText(e)); }
  };
  const toWhom = (pair: Address) => { const text = say('tr.letter.toWhom', { from: names[pair.from] ?? pair.from, to: names[pair.to] ?? pair.to }); return locale === 'es' ? text.replace(/ a el /i, ' al ') : text; };
  /** «usted, tú desde …» */
  const stages = ({ stages: list }: Address) => list.map((s, i) => <span key={`${s.writingId}:${s.paragraph}`}>{i > 0 && ', '}<button type="button" className={link} title={s.quote} onClick={() => onGo(s.writingId, `${placeOf(book, s.writingId, s.paragraph)}:0`)}>{say(`tr.form.${s.form}`)}</button>{i > 0 && ` ${say('tr.letter.since', { chapter: titles.get(s.writingId) ?? '' })}`}</span>);

  return (
    <div className="space-y-4" data-testid="tr-letter">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={button} onClick={() => void propose(translation.id, say, locale)} disabled={proposing}>{proposing && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}{say(proposing ? 'tr.letter.proposing' : 'tr.letter.propose')}</button>
        <button type="button" className={button} onClick={() => void reread()} disabled={proposing}>{say('tr.letter.reread')}</button>
      </div>
      <Part>
        <Line name={say('tr.letter.title')}><Field value={translation.title} label={say('tr.letter.title')} lang={target} placeholder={book.project.title} onSave={(title) => update(() => ({ title }))} /></Line>
        {CHARTER_TEXTS.map((key) => <Line key={key} name={say(`tr.letter.${key}`)}><Field value={charter[key]} label={say(`tr.letter.${key}`)} lines={2} onSave={(text) => letter((now) => ({ [key]: text, own: own(now, key, Boolean(text)) }))} /></Line>)}
        <Line name={say('tr.letter.dialogue')}><select className={`${field} max-w-full`} aria-label={say('tr.letter.dialogue')} value={charter.dialogue} onChange={(e) => { const dialogue = e.target.value as DialogueStyle; letter((now) => ({ dialogue, own: own(now, 'dialogue', true) })); }}>{DIALOGUE_STYLES.map((style) => <option key={style} value={style}>{say(`tr.dialogue.${style}`)}</option>)}</select></Line>
      </Part>
      <Part title={say('tr.letter.address')} none={charter.address.length === 0 && say('tr.letter.address.none')}>
        {charter.address.map((pair) => (
          <Line key={pair.id} name={toWhom(pair)} note={stages(pair)}>
            <Field value={pair.target} label={toWhom(pair)} lines={2} onSave={(text) => letter((now) => ({ address: now.address.map((a) => a.id === pair.id ? { ...a, target: text, by: 'author' } : a) }))} /></Line>
        ))}
      </Part>
      <Part title={say('tr.letter.voices')} none={charter.voices.length === 0 && say('tr.letter.voices.none')}>
        {charter.voices.map((voice) => (
          <Line key={voice.characterId} name={names[voice.characterId] ?? voice.characterId} note={voice.source}>
            <Field value={voice.target} label={names[voice.characterId] ?? ''} lines={2} onSave={(text) => letter((now) => ({ voices: now.voices.map((v) => v.characterId === voice.characterId ? { ...v, target: text, by: 'author' } : v) }))} /></Line>
        ))}
      </Part>
      <Part title={say('tr.letter.back')}>
        <Line name={say('tr.letter.backText')}><Field value={translation.blurb ?? ''} label={say('tr.letter.back')} lang={target} lines={3} onSave={(blurb) => update(() => ({ blurb }))} /></Line>
      </Part>
    </div>
  );
}

function Part({ title, none, children }: { title?: string; none?: string | false; children: ReactNode }) {
  return <section className={`${card} space-y-3 p-4`}>{title && <h3 className="text-sm font-semibold text-text-primary">{title}</h3>}{none ? <p className="text-sm text-text-dim">{none}</p> : children}</section>;
}
function Line({ name, note, children }: { name: string; note?: ReactNode; children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-1 @3xl:grid-cols-[14rem_minmax(0,1fr)] @3xl:gap-4"><div className="@3xl:pt-1.5"><p className="text-sm text-text-primary">{name}</p>{note && <p className={labelClass}>{note}</p>}</div><div className="min-w-0">{children}</div></div>;
}

/** Paragraphs are counted over the text of the chapter; its title comes before them. */
function placeOf(book: Book, writingId: string, paragraph: number): number {
  const blocks = book.chapters.find((c) => c.writing.id === writingId)?.blocks.filter((b) => b.role === 'text') ?? [];
  return blocks[paragraph]?.index ?? blocks[0]?.index ?? 0;
}
