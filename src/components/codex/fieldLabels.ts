/** The names the app gives to the fields it knows. */
export const FIELD_LABEL_KEYS: Record<string, string> = {
  name: 'codex.field.name',
  age: 'codex.field.age',
  species: 'codex.field.species',
  role: 'codex.field.role',
  physicalDescription: 'codex.field.physicalDescription',
  personality: 'codex.field.personality',
  backstory: 'codex.field.backstory',
  abilities: 'codex.field.abilities',
  goals: 'codex.field.goals',
  summary: 'codex.field.summary',
  voice: 'codex.field.voice',
  flaws: 'codex.field.flaws',
  region: 'codex.field.region',
  climate: 'codex.field.climate',
  population: 'codex.field.population',
  history: 'codex.field.history',
  notableFeatures: 'codex.field.notableFeatures',
  inhabitants: 'codex.field.inhabitants',
  type: 'codex.field.type',
  origin: 'codex.field.origin',
  properties: 'codex.field.properties',
  currentOwner: 'codex.field.currentOwner',
  leader: 'codex.field.leader',
  territory: 'codex.field.territory',
  allies: 'codex.field.allies',
  enemies: 'codex.field.enemies',
  // Filled by the investigation engine's Wikidata enrichment.
  description: 'codex.field.description',
  born: 'codex.field.born',
  died: 'codex.field.died',
  placeOfBirth: 'codex.field.placeOfBirth',
  occupation: 'codex.field.occupation',
  citizenship: 'codex.field.citizenship',
  country: 'codex.field.country',
  locatedIn: 'codex.field.locatedIn',
  coordinates: 'codex.field.coordinates',
  founded: 'codex.field.founded',
  headquarters: 'codex.field.headquarters',
  website: 'codex.field.website',
  date: 'codex.field.date',
  start: 'codex.field.start',
  end: 'codex.field.end',
  location: 'codex.field.location',
};

/** What a field is called on screen: the name its template gives it, the app's own name for it, or its key set apart in words. */
export function fieldName(t: (key: string) => string, key: string, label?: string): string {
  if (label && label !== key) return label;
  return FIELD_LABEL_KEYS[key] ? t(FIELD_LABEL_KEYS[key]) : key.replace(/([A-Z])/g, ' $1');
}
