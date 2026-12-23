// The shape of each answer. `title` names the question: servers ignore it, and
// it is how a stand-in model in the tests knows what it is being asked.
type Schema = Record<string, unknown>;
const text: Schema = { type: 'string' };
const maybe: Schema = { type: ['string', 'null'] };
const list = (items: Schema): Schema => ({ type: 'array', items });
const object = (title: string, properties: Record<string, Schema>, optional: string[] = []): Schema => ({
  ...(title ? { title } : {}), type: 'object', additionalProperties: false, properties, required: Object.keys(properties).filter((key) => !optional.includes(key)),
});
const consequence: Schema = { ...object('', { text, then: list(text) }), type: ['object', 'null'] };

export const READ = object('play_read', {
  kind: { type: 'string', enum: ['go', 'look', 'search', 'talk', 'take', 'give', 'use', 'force', 'sneak', 'wait', 'other'] },
  aim: text, seen: text, quiet: { type: 'boolean' }, to: maybe, who: list(text), on: maybe, using: maybe, says: maybe, assumes: maybe, law: maybe,
  hard: { type: 'integer', minimum: 0, maximum: 3 }, trait: maybe, against: maybe, minutes: { type: 'integer', minimum: 0, maximum: 240 }, finds: list(text),
  win: object('', { text, then: list(text) }), price: consequence, miss: consequence, ends: maybe,
});
export const MIND = object('play_mind', {
  does: text, says: text, why: text, claims: maybe, tells: maybe, lies: { type: 'boolean' }, trust: { type: 'integer', minimum: -1, maximum: 1 }, goes: maybe, takes: maybe, gives: maybe, rethink: { type: 'boolean' },
});
export const NOTE = object('play_note', {
  things: list(object('', { name: text, carried: { type: 'boolean' } })), details: list(text), gone: list(text), people: list(object('', { name: text, look: text })), choices: list(text),
});
export const PLAN = object('play_plan', {
  steps: list(object('', { at: text, where: text, does: text, secret: { type: 'boolean' }, sign: maybe, then: list(text) })),
});
export const LAST = object('play_last', {
  after: list(object('', { who: text, text })), apart: list(object('', { novel: text, here: text })),
});

export const PREMISES = object('play_premises', {
  premises: list(object('', { title: text, hero: text, moment: text, situation: text, stake: text, start: text, end: text, deadline: text, tone: text })),
});
export const CAST = object('play_cast', {
  hero: object('', { who: text, wants: text, traits: list(object('', { text, mod: { type: 'integer', minimum: -1, maximum: 2 } })) }),
  facts: list(object('', { id: text, text, secret: { type: 'boolean' }, question: text, keys: list(text), from: maybe })),
  people: list(object('', {
    id: text, name: text, look: text, who: text, voice: text, wants: text, fears: text, never: text, opens: text,
    trust: { type: 'integer', minimum: -3, maximum: 3 }, met: { type: 'boolean' }, knows: list(text), hides: list(text),
  })),
});
export const PLACES = object('play_places', {
  places: list(object('', { id: text, name: text, look: text, details: list(text), exits: list(object('', { to: text, name: text, minutes: { type: 'integer', minimum: 0, maximum: 120 }, locked: maybe, hidden: { type: 'boolean' } })) })),
  things: list(object('', { id: text, name: text, look: text, use: text, at: text, hidden: { type: 'boolean' }, fixed: { type: 'boolean' }, opens: maybe })),
  start: text,
});
export const PLANS = object('play_plans', {
  people: list(object('', { id: text, at: maybe, steps: list(object('', { at: text, where: text, does: text, secret: { type: 'boolean' }, sign: maybe, needs: list(text), then: list(text) })) })),
});
export const WEB = object('play_web', {
  clues: list(object('', { fact: text, at: text, how: text, shows: text, weight: { type: 'integer', minimum: 1, maximum: 3 } })),
  threats: list(object('', { name: text, size: { type: 'integer', minimum: 3, maximum: 6 }, every: { type: 'integer', minimum: 0, maximum: 480 }, signs: list(text), full: text, then: list(text) })),
  endings: list(object('', { title: text, kind: { type: 'string', enum: ['good', 'mixed', 'bad'] }, when: list(text), sense: text, last: maybe })),
  laws: list(text),
});
export const TAKE = object('play_take', {
  title: text,
  facts: list(object('', { kind: { type: 'string', enum: ['trait', 'relation', 'event', 'card'] }, about: maybe, other: maybe, name: maybe, type: { type: ['string', 'null'], enum: ['character', 'location', 'item', null] }, text, why: text })),
  idea: { ...object('', { title: text, text }), type: ['object', 'null'] },
});
