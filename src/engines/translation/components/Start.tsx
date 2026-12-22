// Which language into which. The letter comes out of the manuscript at once
// and the model adds to it while it is being read.
import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { baseOf, guessLanguage, languageName, LANGUAGES, normalizeTag } from '@/services/translation/languages';
import { createTranslation, manuscriptOf } from '@/services/translation/store';
import { capital, errorText, propose, useSay } from './shared';

const OTHER = 'other';
export default function Start({ projectId, taken, onDone, onCancel }: { projectId: string; taken: readonly string[]; onDone: (id: string) => void; onCancel?: () => void }) {
  const { say, locale } = useSay();
  const chapters = useLiveQuery(() => manuscriptOf(projectId), [projectId]);
  const guess = useMemo(() => guessLanguage((chapters ?? []).slice(0, 4).map((w) => w.content.replace(/<[^>]+>/g, ' ')).join(' '), locale), [chapters, locale]);
  const [chosen, setChosen] = useState<{ source?: string; target?: string }>({}), [typed, setTyped] = useState({ source: '', target: '' }), [state, setState] = useState<'idle' | 'busy'>('idle'), [error, setError] = useState('');
  const source = chosen.source ?? guess, target = chosen.target ?? ['en-US', 'es', 'fr', 'de', 'it'].find((tag) => baseOf(tag) !== baseOf(source === OTHER ? typed.source : source) && !taken.includes(tag)) ?? OTHER;
  const names = useMemo(() => [...new Set([...LANGUAGES, guess])].map((tag) => ({ tag, name: capital(languageName(tag, locale)) })).sort((a, b) => a.name.localeCompare(b.name, locale)), [guess, locale]);
  const tagOf = (side: 'source' | 'target') => { const value = side === 'source' ? source : target; return value === OTHER ? normalizeTag(typed[side]) : value; };
  const from = tagOf('source'), to = tagOf('target'), ready = Boolean(from && to && from.toLowerCase() !== to.toLowerCase());

  const go = async () => {
    if (!from || !to || state === 'busy') return;
    setState('busy'); setError('');
    try { const made = await createTranslation(projectId, { source: from, target: to, locale }); onDone(made.id); void propose(made.id, say, locale); }
    catch (e) { setError(say('tr.start.failed', { error: errorText(e) })); setState('idle'); }
  };
  const pick = (side: 'source' | 'target') => (
    <>
      <label className="h-dato"><span>{say(`tr.start.${side}`)}</span><select className="h-sel" value={side === 'source' ? source : target} onChange={(e) => setChosen((now) => ({ ...now, [side]: e.target.value }))}>
        {names.map(({ tag, name }) => <option key={tag} value={tag} disabled={side === 'target' && taken.includes(tag)}>{name}</option>)}<option value={OTHER}>{say('tr.start.other')}</option></select></label>
      {(side === 'source' ? source : target) === OTHER && <label className="h-dato"><span>{say('tr.start.tag')}</span><input className="h-campo" autoFocus value={typed[side]} placeholder={say('tr.start.otherTag')} aria-invalid={Boolean(typed[side]) && !normalizeTag(typed[side])} onChange={(e) => setTyped((now) => ({ ...now, [side]: e.target.value }))} /></label>}
    </>
  );
  if (chapters && !chapters.length) return <div className="h-vacio"><b>{say('tr.start.empty')}</b>{onCancel && <button type="button" className="h-btn" onClick={onCancel}>{say('tr.cancel')}</button>}</div>;
  return (
    <form className="wh-tr-start" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <h2>{say('tr.start.title')}</h2>
      {pick('source')}{pick('target')}
      {error && <p className="h-error" role="alert">{error}</p>}
      <div className="h-pie">{onCancel && <button type="button" className="h-btn h-btn-0" onClick={onCancel}>{say('tr.cancel')}</button>}<button type="submit" className="h-btn h-btn-1" disabled={!ready || !chapters || state === 'busy'}>{say(state === 'busy' ? 'tr.start.going' : 'tr.start.go')}</button></div>
    </form>
  );
}
