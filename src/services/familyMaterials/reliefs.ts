// Generated worlds and printed relief models, for the rest of the family. A
// relief is a recipe: which piece of a map and how to show it. What travels is
// the map of that piece (place/relief); whoever makes models makes the solid.

import { db } from '@/db';
import { base64FromBytes } from '@/services/documents/client';
import { dataUrlToPngBase64 } from '@/services/familyBridge/images';
import { allReliefs, pinsOf, reliefRevision, type FoundRelief } from '@/engines/worldgen/relief/store';
import type { ReliefPackage } from '@/engines/worldgen/relief/pack';
import type { GeneratedWorld } from '@/engines/worldgen/types';
import type { WorldMap } from '@/types';
import type { FamilyMaterial } from './material';
import { contentStamp, type Card } from './index';
import { both } from './labels';
import type { PreviewBlock } from './preview';

export const RELIEF_TYPE = 'place/relief';
const SHAPE = { rect: 'rectángulo', circle: 'círculo', hexes: 'hexágonos', island: 'isla' } as const;

export const worldRevision = (row: GeneratedWorld): string => contentStamp(row.title, row.params, row.edits ?? '', row.mapWidthKm ?? 0, row.domainRevision ?? 0);
export function worldCard(row: GeneratedWorld): Card {
  const picture = row.coverImage || row.thumbnail;
  return { kind: 'world', id: row.id, title: row.title, updated: row.updatedAt, created: row.createdAt, projectId: row.projectId, revision: worldRevision(row), summary: '', formats: [RELIEF_TYPE, ...(picture ? ['image/png'] : [])] };
}

const kept = new Map<string, { key: string; card: Card }>();
export async function reliefCard({ model, owner, row, scope }: FoundRelief): Promise<Card> {
  // Pins have no date of their own on the map, so a drawn map is read each time; a world only when it changes.
  const key = owner.kind === 'world' ? `${row.updatedAt}:${model.updatedAt}` : '', known = kept.get(model.id);
  if (key && known?.key === key) return known.card;
  const card: Card = {
    kind: 'relief', id: model.id, title: model.title, updated: Math.max(row.updatedAt, model.updatedAt), created: model.createdAt, projectId: row.projectId,
    revision: reliefRevision(model, owner, row, owner.kind === 'map' ? await pinsOf(owner.id, scope) : []),
    summary: `${row.title}, ${SHAPE[model.crop.shape]}, ${model.options.size_mm ?? 180} mm`, formats: [RELIEF_TYPE],
  };
  kept.set(model.id, { key, card });
  return card;
}
export const reliefCards = async (): Promise<Card[]> => Promise.all((await allReliefs()).map(reliefCard));

export async function reliefPreview(kind: 'world' | 'relief', id: string): Promise<{ title: string; blocks: PreviewBlock[] } | null> {
  const found = kind === 'relief' ? (await allReliefs(id))[0] : null;
  const row = kind === 'world' ? await db.generatedWorlds.get(id) : found?.row;
  if (!row) return null;
  const picture = 'params' in row ? row.coverImage || row.thumbnail : row.backgroundImage, blocks: PreviewBlock[] = [];
  if (picture?.startsWith('data:image/')) blocks.push({ as: 'image', data: picture, alt: row.title });
  if (found) blocks.push({ as: 'facts', items: [{ label: both('Mapa', 'Map'), value: row.title }, { label: both('Recorte', 'Piece'), value: SHAPE[found.model.crop.shape] }, { label: both('Lado mayor', 'Longest side'), value: `${found.model.options.size_mm ?? 180} mm` }] });
  return { title: found?.model.title ?? row.title, blocks };
}

const file = (pack: ReliefPackage): FamilyMaterial => ({ base64: base64FromBytes(new TextEncoder().encode(JSON.stringify(pack))), title: pack.title, revision: pack.source.revision });

/** The map of a saved recipe, of a whole drawn map or of a world's main land. */
export async function reliefMaterial(kind: 'world' | 'relief' | 'map', id: string, type: string): Promise<FamilyMaterial | null> {
  if (type === 'image/png' && kind === 'world') {
    const row = await db.generatedWorlds.get(id), base64 = await dataUrlToPngBase64(row?.coverImage || row?.thumbnail, 4096);
    return base64 ? { base64, title: row!.title, revision: worldRevision(row!) } : null;
  }
  if (type !== RELIEF_TYPE) return null;
  const source = await import('@/engines/worldgen/relief/source');
  if (kind === 'relief') {
    const found = (await allReliefs(id))[0];
    if (!found) return null;
    const pack = await source.patiently(() => source.packRelief(found.owner, found.scope, found.row, found.model));
    return { ...file(pack), title: found.model.title };
  }
  if (kind === 'map') {
    const map = await db.worldMaps.get(id) as WorldMap | undefined;
    if (!map?.backgroundImage) return null;
    const crop = source.wholePicture(map, await source.readMapRelief(map));
    return file(await source.packMapRelief(map, { projectId: map.projectId }, source.plainModel(id, map.title, crop), { uri: `hoard://writer/map/${encodeURIComponent(id)}`, revision: mapRevision(map) }));
  }
  const row = await db.generatedWorlds.get(id);
  if (!row) return null;
  const scope = { projectId: row.projectId };
  return file(await source.patiently(async () => {
    const opened = await source.openReliefWorld(row, scope);
    return source.packWorldRelief(row, scope, source.plainModel(id, row.title, source.firstCrop(opened)), { source: opened, uri: `hoard://writer/world/${encodeURIComponent(id)}`, revision: worldRevision(row) });
  }));
}
/** What makes a drawn map another map. */
export const mapRevision = (row: WorldMap): string => contentStamp(row.title, row.features ?? [], row.backgroundImage ? `${row.backgroundImage.length}:${row.backgroundImage.slice(-64)}` : '');
