// Labels the family shows beside this app's things. Bilingual where the
// contract is, Spanish in one-line summaries, like the rest of the family.

import type { CodexEntryType } from '@/types';

export type Both = { es: string; en: string };
export const both = (es: string, en: string): Both => ({ es, en });

export const STATUS_LABEL: Record<string, string> = { idea: 'idea', draft: 'borrador', finished: 'terminado' };

const TYPES: Record<CodexEntryType, string> = {
  character: 'Personaje', location: 'Lugar', item: 'Objeto', faction: 'Facción', concept: 'Concepto', magic: 'Magia', custom: 'Ficha',
};
export const getCodexTypeLabel = (type: CodexEntryType): string => TYPES[type] ?? 'Ficha';

/** Keys the card forms write, as a reader would name them. Anything else is already the author's own label. */
const FIELDS: Record<string, Both> = {
  role: both('Papel', 'Role'), age: both('Edad', 'Age'), species: both('Especie', 'Species'), gender: both('Género', 'Gender'), occupation: both('Oficio', 'Occupation'),
  physicalDescription: both('Aspecto', 'Appearance'), personality: both('Carácter', 'Personality'), backstory: both('Pasado', 'Backstory'), abilities: both('Capacidades', 'Abilities'),
  goals: both('Quiere', 'Wants'), flaws: both('Defectos', 'Flaws'), relationships: both('Relaciones', 'Relationships'), notes: both('Notas', 'Notes'), summary: both('Resumen', 'Summary'),
  climate: both('Clima', 'Climate'), population: both('Población', 'Population'), history: both('Historia', 'History'), geography: both('Geografía', 'Geography'), culture: both('Cultura', 'Culture'),
  region: both('Región', 'Region'), description: both('Descripción', 'Description'), purpose: both('Propósito', 'Purpose'), origin: both('Origen', 'Origin'), leader: both('Líder', 'Leader'), members: both('Miembros', 'Members'),
};
export function fieldLabel(key: string): Both {
  const known = FIELDS[key];
  if (known) return known;
  const words = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim();
  const text = words.charAt(0).toUpperCase() + words.slice(1);
  return both(text, text);
}
