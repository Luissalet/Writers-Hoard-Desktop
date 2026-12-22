import { useState, useMemo } from 'react';
import { BookUser } from 'lucide-react';
import { useTranslation } from '@/i18n/useTranslation';
import type { EngineComponentProps } from '@/engines/_types';
import EngineSpinner from '@/engines/_shared/components/EngineSpinner';
import { useAutoSelect, useEnsureDefault, CollectionDashboard, useDeepLinkParam } from '@/engines/_shared';
import { useBiographies } from '../hooks';
import BiographyView from './BiographyView';
import { generateId } from '@/utils/idGenerator';

export default function BiographyEngine({ projectId }: EngineComponentProps) {
  const { t } = useTranslation();
  const { items: biographies, loading, addItem: addBiography, editItem: editBiography, removeItem: removeBiography } = useBiographies(projectId);
  const [activeBiographyId, setActiveBiographyId] = useState<string>('');

  // Deep link (?bio=<id>): backlinks and global search navigate here through
  // the anchor adapter. Render-adjust with an `applied` guard, same as codex.
  const deepLinkedBioId = useDeepLinkParam('bio');
  const [appliedDeepLink, setAppliedDeepLink] = useState<string | null>(null);
  if (deepLinkedBioId && deepLinkedBioId !== appliedDeepLink) {
    const target = biographies.find((b) => b.id === deepLinkedBioId);
    if (target) {
      setAppliedDeepLink(deepLinkedBioId);
      setActiveBiographyId(deepLinkedBioId);
    }
  }

  useAutoSelect(biographies, activeBiographyId, setActiveBiographyId);

  useEnsureDefault({
    items: biographies,
    loading,
    createDefault: () => ({
      id: generateId('bio'),
      projectId,
      subjectName: t('biography.defaultSubject'),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
    addItem: addBiography,
    onCreated: setActiveBiographyId,
  });

  const activeBiography = useMemo(
    () => biographies.find(b => b.id === activeBiographyId),
    [biographies, activeBiographyId],
  );

  if (loading) return <EngineSpinner />;

  const createBiography = async (subjectName: string) => {
    const bio = { id: generateId('bio'), projectId, subjectName, createdAt: Date.now(), updatedAt: Date.now() };
    await addBiography(bio);
    setActiveBiographyId(bio.id);
  };
  const deleteBiography = async (id: string) => {
    await removeBiography(id);
    const next = biographies.find(row => row.id !== id);
    if (activeBiographyId === id && next) setActiveBiographyId(next.id);
  };

  return (
    <div className="space-y-4">
      <CollectionDashboard
        icon={BookUser}
        title={t('biography.yourBiographies')}
        itemNoun={t('biography.itemNoun')}
        items={biographies.map(bio => ({ id: bio.id, title: bio.subjectName, createdAt: bio.createdAt, photo: bio.subjectPhoto }))}
        activeId={activeBiographyId}
        preview={bio => bio.photo ? { src: bio.photo, alt: '' } : null}
        onSelect={setActiveBiographyId}
        onCreate={createBiography}
        onRename={(id, subjectName) => editBiography(id, { subjectName })}
        onDelete={deleteBiography}
        deleteMessage={bio => t('biography.deleteConfirm').replace('{name}', bio.title)}
        placeholder={t('biography.subjectNamePlaceholder')}
      />

      {/* Main biography view */}
      {activeBiography && (
        <BiographyView
          key={activeBiography.id}
          biography={activeBiography}
          onUpdate={(changes) => editBiography(activeBiography.id, changes)}
        />
      )}
    </div>
  );
}
