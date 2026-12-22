import NewThreadComposer from './NewThreadComposer';
import {useWorldEraScope} from '@/services/worldEras/hooks';
import CommentThreadList from './CommentThreadList';
// ============================================
// Annotations Engine — Project-level dashboard
// ============================================
//
// Cross-cutting read-only view. Lists every annotation in the project,
// grouped by source engine, with orphan count pinned at the top so the user
// can fix drifted anchors in one place.

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { RefreshCw } from 'lucide-react';
import type { EngineComponentProps } from '@/engines/_types';
import { EngineSpinner } from '@/engines/_shared';
import { useTranslation } from '@/i18n/useTranslation';
import { useAnnotationsForProject } from '../hooks';
import ReadErrorNotice from '@/components/common/ReadErrorNotice';
import type { AnnotationWithReference } from '../types';
import { countUnread, isThreadUnread } from '../readState';
import { annotationEntity } from '../scope';

export default function AnnotationsEngine({ projectId }: EngineComponentProps) {
  const { t,locale } = useTranslation();
  const scope=useWorldEraScope(projectId);
  const { items, loading, error, refetching, refresh } = useAnnotationsForProject(projectId);
  const [query, setQuery] = useState('');
  const [onlyOrphans, setOnlyOrphans] = useState(false),[engine,setEngine]=useState(''),[composing,setComposing]=useState(false),[docKey,setDocKey]=useState(''),[onlyUnread,setOnlyUnread]=useState(false);
  // The documents that have threads, so the list can be narrowed to one of them ("only this document").
  const documents = useLiveQuery(async () => {
    const seen = new Map<string, { engineId: string; entityId: string }>();
    for (const ann of items) seen.set(JSON.stringify([ann.sourceEngineId, ann.sourceEntityId]), { engineId: ann.sourceEngineId, entityId: ann.sourceEntityId });
    return Promise.all([...seen].map(async ([key, doc]) => ({ key, engineId: doc.engineId, title: (await annotationEntity(scope, doc.engineId, doc.entityId))?.title ?? doc.entityId })));
  }, [items, scope]);
  const activeDoc = documents?.some(doc => doc.key === docKey) ? docKey : '';
  const unreadTotal = countUnread(items);
  const orphanCount = items.filter(ann => ann.isOrphaned).length;
  const search = foldText(query.trim());

  const grouped = useMemo(() => {
    const map = new Map<string, AnnotationWithReference[]>();
    for (const ann of items) {
      if(engine&&ann.sourceEngineId!==engine)continue;
      if(activeDoc&&JSON.stringify([ann.sourceEngineId,ann.sourceEntityId])!==activeDoc)continue;
      if(onlyUnread&&!isThreadUnread(ann))continue;
      if (onlyOrphans && !ann.isOrphaned) continue;
      if (search && !foldText(`${ann.noteBody ?? ''} ${ann.anchor.selectedText ?? ''} ${(ann.replies??[]).map(reply=>reply.body).join(' ')} ${(ann.mentionTitles??[]).join(' ')}`).includes(search)) continue;
      const list = map.get(ann.sourceEngineId) ?? [];
      list.push(ann);
      map.set(ann.sourceEngineId, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [items, search, onlyOrphans,engine,activeDoc,onlyUnread]);

  if (loading) return <EngineSpinner />;
  if (error) return <ReadErrorNotice onRetry={refresh} retrying={refetching} />;

  const es = locale === 'es', filtering = !!(query || onlyOrphans || engine || activeDoc || onlyUnread);
  const toolName = (id: string) => { const key = `engines.${id}.name`, name = t(key); return name === key ? id : name; };
  return (
    <div className="wh-threads-page">
      <header className="wh-threads-head">
        <h2>{t('annotations.dashboard.title')}</h2>
        <p>
          <span>{items.length}</span>
          <span data-annotations-unread-total={unreadTotal} hidden={!unreadTotal}>{unreadTotal} {es ? 'sin leer' : 'unread'}</span>
          {orphanCount > 0 && <span>{orphanCount} {es ? 'sin su texto' : 'without their text'}</span>}
          {scope.eraId && <span>{es ? 'de esta era' : 'in this era'}</span>}
        </p>
        <span className="h-crece" />
        <button type="button" onClick={() => refresh()} className="h-btn h-btn-0 h-btn-i" title={t('common.refresh')} aria-label={t('common.refresh')}><RefreshCw size={15} aria-hidden="true" /></button>
        <button type="button" className="h-btn h-btn-1" onClick={() => setComposing(value => !value)}>{composing ? t('common.cancel') : (es ? 'Nuevo comentario' : 'New comment')}</button>
      </header>
      {composing && <NewThreadComposer key={`new:${JSON.stringify(scope)}`} scope={scope} onDone={() => setComposing(false)} />}
      <CommentThreadList key={`threads:${JSON.stringify(scope)}`} items={grouped.flatMap(([, rows]) => rows)} scope={scope}
        emptyLabel={items.length > 0 && grouped.length === 0 && filtering ? t('common.filteredEmpty') : undefined}
        filters={items.length > 0 && <>
          <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label={t('annotations.searchNotes')} placeholder={t('annotations.searchNotes')} className="h-campo wh-threads-find" />
          <select className="h-sel" aria-label={es ? 'Herramienta de origen' : 'Source tool'} value={engine} onChange={event => setEngine(event.target.value)}>
            <option value="">{es ? 'De todas partes' : 'From everywhere'}</option>
            {[...new Set(items.map(row => row.sourceEngineId))].map(id => <option key={id} value={id}>{toolName(id)}</option>)}
          </select>
          <select className="h-sel" aria-label={es ? 'Solo este documento' : 'Only this document'} data-comment-document-filter value={activeDoc} onChange={event => setDocKey(event.target.value)}>
            <option value="">{es ? 'Todos los documentos' : 'All documents'}</option>
            {documents?.map(doc => <option key={doc.key} value={doc.key}>{doc.title}</option>)}
          </select>
          <label className="wh-threads-only"><input type="checkbox" data-comment-only-unread checked={onlyUnread} onChange={event => setOnlyUnread(event.target.checked)} />{es ? 'Sin leer' : 'Unread'}</label>
          {(orphanCount > 0 || onlyOrphans) && <label className="wh-threads-only"><input type="checkbox" checked={onlyOrphans} onChange={event => setOnlyOrphans(event.target.checked)} />{t('annotations.onlyOrphans')}</label>}
          {filtering && <button type="button" className="h-btn h-btn-0" onClick={() => { setQuery(''); setOnlyOrphans(false); setEngine(''); setDocKey(''); setOnlyUnread(false); }}>{t('common.resetFilters')}</button>}
        </>} />
    </div>
  );
}

function foldText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
}
