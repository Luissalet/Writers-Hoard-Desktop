// Which language into which. The letter comes out of the manuscript at once
// and the model adds to it while it is being read.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Languages } from 'lucide-react';
import EmptyState from '@/components/common/EmptyState';
import { EngineSpinner } from '@/engines/_shared';
import { baseOf, guessLanguage, languageName, LANGUAGES, normalizeTag } from '@/services/translation/languages';
import { createTranslation, manuscriptOf } from '@/services/translation/store';
import { capital, errorText, propose, useSay } from './shared';
import { card, field, iconButton, label, primary } from './ui';

const OTHER = 'other';
export default function Start({ projectId, taken, onDone, onCancel }: { projectId: string; taken: readonly string[]; onDone: (id: string) => void; onCancel?: () => void }) {
  const { say, locale } = useSay(), navigate = useNavigate();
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
    <div className="space-y-2">
      <label className="block space-y-1"><span className={label}>{say(`tr.start.${side}`)}</span><select className={`${field} w-full`} value={side === 'source' ? source : target} onChange={(e) => setChosen((now) => ({ ...now, [side]: e.target.value }))}>
        {names.map(({ tag, name }) => <option key={tag} value={tag} disabled={side === 'target' && taken.includes(tag)}>{name}</option>)}<option value={OTHER}>{say('tr.start.other')}</option></select></label>
      {(side === 'source' ? source : target) === OTHER && <label className="block space-y-1"><span className={label}>{say('tr.start.tag')}</span><input className={`${field} w-full`} autoFocus value={typed[side]} placeholder={say('tr.start.otherTag')} aria-invalid={Boolean(typed[side]) && !normalizeTag(typed[side])} onChange={(e) => setTyped((now) => ({ ...now, [side]: e.target.value }))} /></label>}
    </div>
  );
  const head = (
    <div className="flex items-center gap-2">
      {onCancel && <button type="button" className={iconButton} title={say('tr.back')} aria-label={say('tr.back')} onClick={onCancel}><ArrowLeft size={16} aria-hidden="true" /></button>}
      <h2 className="flex items-center gap-2 font-serif text-base font-semibold text-text-primary"><Languages size={15} className="text-accent-gold" aria-hidden="true" />{say('tr.start.title')}</h2>
    </div>
  );
  if (!chapters) return <EngineSpinner />;
  if (!chapters.length) return <div className="space-y-4">{head}<EmptyState icon={<Languages size={40} className="text-accent-gold" />} title={say('tr.start.empty')} message="" action={{ label: say('tr.start.write'), onClick: () => navigate(`/project/${encodeURIComponent(projectId)}/writings`) }} /></div>;
  return (
    <div className="space-y-4" data-testid="tr-start">
      {head}
      <form className={`${card} max-w-2xl space-y-3 p-4`} onSubmit={(e) => { e.preventDefault(); void go(); }}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">{pick('source')}{pick('target')}</div>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button type="submit" className={primary} disabled={!ready || state === 'busy'}>{say(state === 'busy' ? 'tr.start.going' : 'tr.start.go')}</button>
      </form>
    </div>
  );
}
