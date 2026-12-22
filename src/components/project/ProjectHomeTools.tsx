import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useEraNavigate } from '@/services/worldEras/navigation';
import { useWorldEraScope } from '@/services/worldEras/hooks';
import { useEnginePane } from '@/engines/_shared/EnginePaneContext';
import { getEngine } from '@/engines';
import { useProject } from '@/hooks/useProjects';
import { useTranslation } from '@/i18n/useTranslation';
import { deriveNextProjectMove, type DocumentGrowth, type ProjectCockpitData } from '@/services/projectIntelligence';
import { quickCreateEngines, quickCreateProjectDocument, type QuickCreateEngine } from '@/services/projectQuickCreate';
import { getAnchorAdapter } from '@/engines/_shared/anchoring';

export function DocumentGrowthPanel({ growth }: { growth: DocumentGrowth }) {
  const { t, locale } = useTranslation();
  const maximum = Math.max(1, ...growth.months.map(row => row.count));
  return (
    <section aria-label={t('home.growth')}>
      <h3 title={t('home.growthDetail')}>{t('home.growth')}</h3>
      {growth.months.length === 0 ? <p>{t('home.growthEmpty')}</p> : (
        <div className="max-h-52 overflow-auto">
          <table className="wh-front-growth">
            <thead className="sr-only"><tr><th>{t('home.month')}</th><th>{t('home.documents')}</th></tr></thead>
            <tbody>{growth.months.map(row => <tr key={row.month}>
              <th scope="row">{new Date(`${row.month}-01T12:00:00`).toLocaleDateString(locale, { year: 'numeric', month: 'short' })}</th>
              <td><span><i style={{ width: `${row.count / maximum * 70}%` }} aria-hidden="true" />{row.count}</span></td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
      {growth.undated > 0 && <p>{t('home.undated')}: {growth.undated}</p>}
    </section>
  );
}

/** Manual tips and a contextual next action; no background timer or new scheduler. */
export default function ProjectHomeTools({ projectId, data, started = false, onReview, onContinue }: {
  projectId: string; data: ProjectCockpitData; /** The page to go on from, and what is to be looked at, are already in sight. */ started?: boolean; onReview: () => void; onContinue: () => void;
}) {
  const { t } = useTranslation(), { project } = useProject(projectId);
  const navigate = useEraNavigate(), scope = useWorldEraScope(projectId), pane = useEnginePane();
  const context = useRef<object>({});
  useLayoutEffect(() => { context.current = {}; return () => { context.current = {}; }; }, [projectId, scope.eraId, pane?.instanceId]);
  const [tip, setTip] = useState(0), [engine, setEngine] = useState<QuickCreateEngine | null>(null), [text, setText] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(false);
  const busyRef = useRef(false);
  const engines = quickCreateEngines(project?.enabledEngines ?? [], scope.eraId);
  const move = deriveNextProjectMove(engines, data);
  const moveEngine = move === 'write' ? 'writings' : move === 'outline' ? 'outline' : move === 'notes' ? 'notes' : null;
  const choose = (id: QuickCreateEngine) => { setEngine(id); setError(false); };
  const create = async () => {
    if (!engine || !text.trim() || busyRef.current) return;
    const owner = context.current;
    busyRef.current = true; setBusy(true); setError(false);
    try {
      const created = await quickCreateProjectDocument(scope, engine, text);
      if (context.current !== owner) return;
      setText(''); setEngine(null);
      const open = (path: string) => pane?.projectId === projectId && pane.navigate ? pane.navigate(path) : navigate(path);
      const adapter = getAnchorAdapter(engine);
      if (adapter) adapter.navigateToEntity(created.id, projectId, open);
      else open(`/project/${encodeURIComponent(projectId)}/${engine}`);
    } catch { if (context.current === owner) setError(true); }
    finally { busyRef.current = false; setBusy(false); }
  };
  return <>
    {!(started && (move === 'continue' || move === 'review')) && <section>
      <h3>{t('home.nextMove')}</h3>
      <p>{t(`home.reason.${move}`)}</p>
      <button type="button" className="h-btn mt-2" onClick={() => moveEngine ? choose(moveEngine) : move === 'review' ? onReview() : onContinue()}>{t(`home.move.${move}`)}</button>
    </section>}
    {(engines.length > 0 || engine) && <section>
      <h3>{t('front.new')}</h3>
      <div className="wh-front-list" aria-label={t('home.create')}>
        {engines.map(id => { const Icon = getEngine(id)?.icon ?? Plus; return <button type="button" key={id} aria-pressed={engine === id} disabled={busy} onClick={() => choose(id)}><Icon size={15} aria-hidden="true" />{t(`engines.${id}.name`)}</button>; })}
      </div>
      {engine && <form className="wh-front-new" onSubmit={event => { event.preventDefault(); void create(); }}>
        <label htmlFor="home-quick-create">{t('home.newTitle')} · {t(`engines.${engine}.name`)}</label>
        <input autoFocus id="home-quick-create" value={text} onChange={event => setText(event.target.value)} disabled={busy} className="h-campo" />
        <div><button type="submit" disabled={busy || !text.trim()} className="h-btn h-btn-1">{t(busy ? 'home.creating' : 'home.create')}</button><button type="button" disabled={busy} className="h-btn h-btn-0" onClick={() => { setEngine(null); setError(false); }}>{t('home.cancel')}</button></div>
        {error && <p role="alert">{t('home.createError')}</p>}
      </form>}
    </section>}
    <section className="wh-front-tips">
      <div className="wh-front-tip"><h3>{t('home.tips')}</h3><button type="button" className="h-btn h-btn-0 h-btn-i" aria-label={t('home.tipPrevious')} onClick={() => setTip(value => (value + 2) % 3)}><ChevronLeft size={16} aria-hidden="true" /></button><button type="button" className="h-btn h-btn-0 h-btn-i" aria-label={t('home.tipNext')} onClick={() => setTip(value => (value + 1) % 3)}><ChevronRight size={16} aria-hidden="true" /></button></div>
      <p aria-live="polite">{t(`home.tip.${tip}`)}</p>
    </section>
  </>;
}
