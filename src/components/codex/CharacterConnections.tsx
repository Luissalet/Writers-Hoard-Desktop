// ============================================
// Character web — everything connected to this character, in one place
// ============================================
//
// Shown inside the codex detail modal for `character` entries. Surfaces the
// cross-engine links that already exist in the data but were previously
// invisible from the character's side:
//   • Character arcs   (character-arc engine, characterId → codex id)
//   • Relationships    (relationships engine, entityA/BId → codex id)
//   • Scene appearances (dialog-scene cast, characterId → codex id)
//   • Manuscript appearances (the chapters her name occurs in)
//
// The last one is the question a novelist actually asks — "when was Marek last
// on the page?" — and until now the Codex answered every question but that one.
// The chapters are scanned by the caller, once per project, and handed down
// here: this component must never scan a manuscript of its own.

import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { db } from '@/db/index';
import { useTranslation } from '@/i18n/useTranslation';
import { getAnchorAdapter } from '@/engines/_shared/anchoring';
import { RELATIONSHIP_KIND_CONFIG } from '@/engines/relationships/types';
import type { RelationshipKind } from '@/engines/relationships/types';
import type { CodexAppearance } from '@/services/projectIntelligence';
import type { CodexEntry } from '@/types';
import { eventEntryIds } from '@/engines/timeline/eventDetails';

interface CharacterConnectionsProps {
  projectId: string;
  entry: CodexEntry;
  /** Chapters this character is named in, in manuscript order. */
  appearances?: CodexAppearance[];
}

interface ConnectionsData {
  arcs: { id: string; title: string; status?: string }[];
  relationships: { id: string; otherName: string; kind: string }[];
  scenes: { id: string; title: string; sceneNumber?: number }[];
  events: { id: string; title: string }[];
}

const EMPTY: ConnectionsData = { arcs: [], relationships: [], scenes: [], events: [] };

/** One line of the card: where it leads, and what is there. */
function Section({ label, onNavigate, children }: { label: string; onNavigate: () => void; children: ReactNode[] }) {
  return (
    <div>
      <dt><button type="button" className="wh-card-link" onClick={onNavigate}>{label}</button></dt>
      <dd className="wh-card-links">{children}</dd>
    </div>
  );
}

export default function CharacterConnections({
  projectId,
  entry,
  appearances = [],
}: CharacterConnectionsProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [data, setData] = useState<ConnectionsData>(EMPTY);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [arcs, relsA, relsB, casts, events] = await Promise.all([
          db.characterArcs.where('characterId').equals(entry.id).toArray(),
          db.relationships.where('entityAId').equals(entry.id).toArray(),
          db.relationships.where('entityBId').equals(entry.id).toArray(),
          db.sceneCasts.filter((c) => c.characterId === entry.id).toArray(),
          db.timelineEvents.where('projectId').equals(projectId).filter(event => eventEntryIds(event).includes(entry.id)).toArray(),
        ]);
        const sceneIds = [...new Set(casts.map((c) => c.sceneId))];
        const scenes = (await db.scenes.bulkGet(sceneIds)).filter(
          (s): s is NonNullable<typeof s> => !!s && s.projectId === projectId,
        );
        if (cancelled) return;
        setData({
          events: events.sort((a, b) => a.order - b.order).map(event => ({ id: event.id, title: event.title })),
          arcs: arcs
            .filter((a) => a.projectId === projectId)
            .map((a) => ({ id: a.id, title: a.title, status: a.status })),
          relationships: [...relsA, ...relsB]
            .filter((r) => r.projectId === projectId)
            .map((r) => ({
              id: r.id,
              otherName: r.entityAId === entry.id ? r.entityBName : r.entityAName,
              kind: r.kind,
            })),
          scenes: scenes
            .sort((a, b) => a.order - b.order)
            .map((s) => ({ id: s.id, title: s.title, sceneNumber: s.sceneNumber })),
        });
      } catch (err) {
        console.error('[character-web] failed to load connections', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [entry.id, projectId]);

  const total =
    data.arcs.length + data.relationships.length + data.scenes.length + data.events.length + appearances.length;
  if (total === 0) return null;

  // The same jump the margin notes and global search make, so a chapter opens
  // on the chapter rather than on the list of them.
  const openWriting = (writingId: string) => {
    const adapter = getAnchorAdapter('writings');
    if (adapter) adapter.navigateToEntity(writingId, projectId, navigate);
    else navigate(`/project/${projectId}/writings?writing=${encodeURIComponent(writingId)}`);
  };

  return (
    <section aria-label={t('codex.web.title')}>
      <dl className="wh-card-fields">
        {data.arcs.length > 0 && (
          <Section label={t('codex.web.arcs')} onNavigate={() => navigate(`/project/${projectId}/character-arc`)}>
            {data.arcs.map((a) => <span key={a.id}>{a.title}</span>)}
          </Section>
        )}
        {data.relationships.length > 0 && (
          <Section label={t('codex.web.relationships')} onNavigate={() => navigate(`/project/${projectId}/relationships`)}>
            {data.relationships.map((r) => {
              const kind = RELATIONSHIP_KIND_CONFIG[r.kind as RelationshipKind];
              return <span key={r.id}>{r.otherName}{kind && <small> {t(kind.labelKey).toLocaleLowerCase()}</small>}</span>;
            })}
          </Section>
        )}
        {appearances.length > 0 && (
          <Section label={t('codex.web.appearsIn')} onNavigate={() => navigate(`/project/${projectId}/writings`)}>
            {appearances.map((appearance) => (
              <button
                key={appearance.writingId}
                type="button"
                className="wh-card-link"
                data-hoard-thing={`hoard://writer/writing/${encodeURIComponent(appearance.writingId)}`} data-hoard-type="document/docx" data-hoard-title={appearance.title}
                onClick={() => openWriting(appearance.writingId)}
                title={appearance.title}
              >
                {appearance.chapter !== undefined
                  ? t('codex.web.chapterShort').replace('{n}', String(appearance.chapter))
                  : appearance.title}
              </button>
            ))}
          </Section>
        )}
        {data.scenes.length > 0 && (
          <Section label={t('codex.web.scenes')} onNavigate={() => navigate(`/project/${projectId}/dialog-scene`)}>
            {data.scenes.map((s) => <span key={s.id}>{s.sceneNumber !== undefined && `${s.sceneNumber}. `}{s.title}</span>)}
          </Section>
        )}
        {data.events.length > 0 && (
          <Section label={t('engines.timeline.name')} onNavigate={() => navigate(`/project/${encodeURIComponent(projectId)}/timeline`)}>
            {data.events.map(event => (
              <button key={event.id} type="button" className="wh-card-link" onClick={() => navigate(`/project/${encodeURIComponent(projectId)}/timeline?entity=${encodeURIComponent(event.id)}`)}>{event.title}</button>
            ))}
          </Section>
        )}
      </dl>
    </section>
  );
}
