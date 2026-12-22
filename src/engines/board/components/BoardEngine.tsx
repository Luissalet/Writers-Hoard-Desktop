import { useWorldEraScope } from '@/services/worldEras/hooks';
import { readEraRow } from '@/services/worldEras/store';
import type { BoardNode } from '../types';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Network } from 'lucide-react';
import { EngineSpinner, useAutoSelect, useEnsureDefault, CollectionDashboard } from '@/engines/_shared';
import AnnotationSurface from '@/engines/annotations/components/AnnotationSurface';
import type { AnnotationAnchor } from '@/engines/annotations/types';
import type { EngineComponentProps } from '@/engines/_types';
import { generateId } from '@/utils/idGenerator';
import { useTranslation } from '@/i18n/useTranslation';
import { useBoards } from '../hooks';
import type { Board } from '../types';
import BoardCanvas from './BoardCanvas';
import { getBoardCopy } from '../copy';
import { rememberProjectRoute } from '@/services/projectIntelligence';

export default function BoardEngine({ projectId }: EngineComponentProps) {
  const { t, locale } = useTranslation();
  const scope = useWorldEraScope(projectId);
  const copy = getBoardCopy(locale);
  const { items: boards, loading, addItem, editItem, removeItem } = useBoards(projectId);
  const [activeId, setActiveId] = useState('');
  const [commentAnchor, setCommentAnchor] = useState<AnnotationAnchor | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const targetId = searchParams.get('node') ?? searchParams.get('board');
  const makeBoard = useCallback(
    (title: string): Board => ({
      id: generateId('board'),
      projectId,
      title,
      surface: 'cork',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
    [projectId],
  );

  const createDefault = useCallback(() => makeBoard(t('board.defaultName')), [makeBoard, t]);

  useEnsureDefault({ items: boards, loading, createDefault, addItem, onCreated: setActiveId });
  useAutoSelect(boards, activeId, setActiveId);

  const active = useMemo(() => boards.find((board) => board.id === activeId), [boards, activeId]);

  useEffect(() => {
    if (!targetId || loading) return;
    let cancelled = false;
    void (async () => {
      const boardId = boards.some((item) => item.id === targetId)
        ? targetId : (await readEraRow<BoardNode>(scope, 'boardNodes', targetId))?.boardId;
      if (!cancelled && boardId && boards.some((item) => item.id === boardId)) setActiveId(boardId);
    })();
    return () => { cancelled = true; };
  }, [targetId, boards, loading,scope]);

  useEffect(() => {
    if (activeId) rememberProjectRoute(projectId, { engineId: 'board', entityId: activeId });
  }, [activeId, projectId]);

  const handleCreate = async (title: string) => {
    const board = makeBoard(title);
    await addItem(board);
    setSearchParams({});
    setActiveId(board.id);
  };

  const handleDelete = async (id: string) => {
    await removeItem(id);
    if (id === activeId) setActiveId(boards.find((board) => board.id !== id)?.id ?? '');
  };

  if (loading && boards.length === 0) return <EngineSpinner />;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <CollectionDashboard
          tourAnchor="board-list"
          icon={Network}
          title={t('engines.board.name')}
          itemNoun={t('board.itemNoun')}
          items={boards}
          activeId={activeId}
          onSelect={(id) => { setSearchParams({}); setActiveId(id); }}
          onCreate={handleCreate}
          onRename={(id, title) => editItem(id, { title })}
          onDelete={handleDelete}
          deleteMessage={() => t('board.confirmDeleteBoard')}
          placeholder={t('board.namePlaceholder')}
        />
        <span className="h-crece" />
        {active && <select aria-label={copy.surface} value={active.surface} onChange={(event) => void editItem(active.id, { surface: event.target.value as Board['surface'] })} className="h-sel w-auto">
          {(['cork', 'slate', 'grid', 'blueprint', 'white', 'lined', 'chalk'] as const).map((surface) => <option key={surface} value={surface}>{copy[surface]}</option>)}
        </select>}
      </div>

      {active ? (
        <>
          <BoardCanvas
            key={`${active.id}:era:${scope.eraId??'base'}`}
            projectId={projectId}
            board={active}
            onViewportChange={(viewport) => void editItem(active.id, { viewport })}
            onCommentAt={(at) => { setCommentAnchor({ type: 'board_point', x: at.x, y: at.y }); requestAnimationFrame(() => document.querySelector('[data-board-comments]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); }}
            onCommentNode={(node) => { setCommentAnchor({ type: 'entity', elementId: node.id, elementTitle: node.title || node.kind }); requestAnimationFrame(() => document.querySelector('[data-board-comments]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); }}
          />
          <div data-board-comments>
          <AnnotationSurface
            projectId={projectId}
            engineId="board"
            entityId={active.id}
            layout="stack"
            pendingAnchor={commentAnchor}
            onPendingAnchorConsumed={() => setCommentAnchor(null)}
          />
          </div>
        </>
      ) : null}
    </div>
  );
}
