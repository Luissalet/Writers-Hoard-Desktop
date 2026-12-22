// The letter: how the book is told in the other language. Every line can be
// rewritten, and what the author wrote is never replaced by a proposal.
import { toast } from '@/components/common/toast';
import type { Book } from '@/services/translation/book';
import { CHARTER_TEXTS, DIALOGUE_STYLES, type Address, type Charter, type DialogueStyle } from '@/services/translation/types';
import { undoTranslation, updateTranslation } from '@/services/translation/store';
import { refreshCharter } from '@/services/translation/propose';
import { Field } from './bits';
import { errorText, propose, useProposing, useSay } from './shared';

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
  const stages = ({ stages: list }: Address) => list.map((s, i) => <span key={`${s.writingId}:${s.paragraph}`}>{i > 0 && ', '}<button type="button" className="wh-tr-link" title={s.quote} onClick={() => onGo(s.writingId, `${placeOf(book, s.writingId, s.paragraph)}:0`)}>{say(`tr.form.${s.form}`)}</button>{i > 0 && ` ${say('tr.letter.since', { chapter: titles.get(s.writingId) ?? '' })}`}</span>);

  return (
    <div className="wh-tr-letter">
      <div className="wh-tr-letter-head">
        <span className="h-crece" role="status">{proposing ? say('tr.letter.proposing') : ''}</span>
        <button type="button" className="h-btn h-btn-0" onClick={() => void reread()} disabled={proposing}>{say('tr.letter.reread')}</button>
        <button type="button" className="h-btn" onClick={() => void propose(translation.id, say, locale)} disabled={proposing}>{say('tr.letter.propose')}</button>
      </div>
      <div className="wh-tr-line"><span>{say('tr.letter.title')}</span><Field value={translation.title} label={say('tr.letter.title')} lang={target} placeholder={book.project.title} className="wh-tr-title" onSave={(title) => update(() => ({ title }))} /></div>
      {CHARTER_TEXTS.map((key) => <div className="wh-tr-line" key={key}><span>{say(`tr.letter.${key}`)}</span><Field value={charter[key]} label={say(`tr.letter.${key}`)} lines={2} onSave={(text) => letter((now) => ({ [key]: text, own: own(now, key, Boolean(text)) }))} /></div>)}
      <div className="wh-tr-line"><span>{say('tr.letter.dialogue')}</span><select className="h-sel" aria-label={say('tr.letter.dialogue')} value={charter.dialogue} onChange={(e) => { const dialogue = e.target.value as DialogueStyle; letter((now) => ({ dialogue, own: own(now, 'dialogue', true) })); }}>{DIALOGUE_STYLES.map((style) => <option key={style} value={style}>{say(`tr.dialogue.${style}`)}</option>)}</select></div>

      <h3>{say('tr.letter.address')}</h3>
      {charter.address.length === 0 && <p className="h-sub">{say('tr.letter.address.none')}</p>}
      {charter.address.map((pair) => (
        <div className="wh-tr-line" key={pair.id}><span><b>{toWhom(pair)}</b><small>{stages(pair)}</small></span>
          <Field value={pair.target} label={toWhom(pair)} lines={2} onSave={(text) => letter((now) => ({ address: now.address.map((a) => a.id === pair.id ? { ...a, target: text, by: 'author' } : a) }))} /></div>
      ))}

      <h3>{say('tr.letter.voices')}</h3>
      {charter.voices.length === 0 && <p className="h-sub">{say('tr.letter.voices.none')}</p>}
      {charter.voices.map((voice) => (
        <div className="wh-tr-line" key={voice.characterId}><span><b>{names[voice.characterId] ?? voice.characterId}</b><small data-look="content">{voice.source}</small></span>
          <Field value={voice.target} label={names[voice.characterId] ?? ''} lines={2} onSave={(text) => letter((now) => ({ voices: now.voices.map((v) => v.characterId === voice.characterId ? { ...v, target: text, by: 'author' } : v) }))} /></div>
      ))}

      <h3>{say('tr.letter.back')}</h3>
      <div className="wh-tr-line"><span>{say('tr.letter.backText')}</span><Field value={translation.blurb ?? ''} label={say('tr.letter.back')} lang={target} lines={3} onSave={(blurb) => update(() => ({ blurb }))} /></div>
    </div>
  );
}

/** Paragraphs are counted over the text of the chapter; its title comes before them. */
function placeOf(book: Book, writingId: string, paragraph: number): number {
  const blocks = book.chapters.find((c) => c.writing.id === writingId)?.blocks.filter((b) => b.role === 'text') ?? [];
  return blocks[paragraph]?.index ?? blocks[0]?.index ?? 0;
}
