// ============================================================================
// Play — the adventure, the state of its world, and one page of a game
// ============================================================================
//
// Pure data. An `Adventure` is a slice of a Writer world made playable: who is
// where, what each one wants and will do about it, what is hidden and how it
// can be found, what cannot happen here, and how it may end. It never changes
// while it is played. A `State` is everything that has changed since the first
// page; it is plain JSON, so every page keeps its own and going back is only
// reading an older one. Nothing in this folder touches the DOM, the database
// or a model server: `Llm` is handed in.

export type Lang = 'es' | 'en';

/** Minutes since midnight of the first day; 26 * 60 is two in the morning of the next. */
export type Minutes = number;

export interface Trait {
  id: string;
  /** In the author's terms: "conoce el río de memoria", "miente mal". */
  text: string;
  /** -1 a weakness, 1 or 2 a strength. */
  mod: number;
}

export interface Hero {
  name: string;
  /** Codex card, when they come from one. */
  card?: string;
  who: string;
  wants: string;
  traits: Trait[];
  place: string;
}

export interface Exit {
  to: string;
  /** How it is named from here: "la escalera del campanario". */
  name: string;
  minutes: number;
  /** Not seen until somebody finds it. */
  hidden?: boolean;
  /** Closed: `key` opens it, `how` says what else would. */
  locked?: { key?: string; how?: string };
}

export interface Place {
  id: string;
  name: string;
  card?: string;
  /** What anybody perceives on arriving. */
  look: string;
  /** Things to look at that are not objects one takes away. */
  details: string[];
  exits: Exit[];
}

/** One step of what somebody means to do today, whether or not anyone is watching. */
export interface Step {
  id: string;
  at: Minutes;
  where: string;
  /** What they do, as a witness would tell it. */
  does: string;
  /** They would rather not be seen doing it: with the hero in front, they wait. */
  secret?: boolean;
  /** What stops it. */
  needs?: Condition[];
  then: Effect[];
  /** What is noticed from anywhere (a bell, a light, a shot), without knowing why. */
  sign?: string;
}

export interface Person {
  id: string;
  name: string;
  card?: string;
  /** What is seen at first sight. */
  look: string;
  /** Who they are, for whoever plays them. */
  who: string;
  /** How they speak. */
  voice: string;
  /** Lines of theirs from the manuscript. */
  lines: string[];
  place: string | null;
  wants: string;
  fears: string;
  /** What they would not do under any circumstance. */
  never: string;
  /** What gets them to talk or give in. */
  opens: string;
  /** -3 enemy … 3 would risk their life for the hero. */
  trust: number;
  knows: string[];
  hides: string[];
  /** The hero knows their name from the start. */
  met: boolean;
  dead?: boolean;
  plan: Step[];
}

export interface Thing {
  id: string;
  name: string;
  card?: string;
  look: string;
  /** What it is good for. */
  use: string;
  at: Where;
  hidden?: boolean;
  /** Cannot be carried. */
  fixed?: boolean;
}

export type Where = { place: string } | { person: string } | { hero: true } | { gone: true };

export interface Fact {
  id: string;
  /** The truth, in one sentence. */
  text: string;
  /** Not known to the hero at the start: it has to be found out. */
  secret: boolean;
  /** Words that give it away if the narration uses them too soon. */
  keys: string[];
  /** How the notebook names what is still a question: "Quién enterró a Damián". */
  question: string;
  /** Where the author wrote it. */
  source?: { kind: 'card' | 'chapter' | 'event' | 'rule' | 'belief'; id: string; title: string };
}

export interface Clue {
  id: string;
  fact: string;
  at: { place: string } | { person: string } | { thing: string };
  /** What has to be done to notice it. */
  how: string;
  /** What is perceived: evidence, never the conclusion. */
  shows: string;
  /** 1 suggests, 2 points, 3 proves. */
  weight: number;
}

/** What cannot happen in this world, or what it costs. */
export interface Law { id: string; text: string; source?: Fact['source'] }

export interface Threat {
  id: string;
  name: string;
  size: number;
  /** It advances by itself every so many minutes (0: only when something makes it). */
  every: number;
  /** What is noticed at each segment. */
  signs: string[];
  /** What happens when it fills up. */
  full: { text: string; then: Effect[] };
}

export type Condition = { not?: boolean } & (
  | { is: 'at'; who: string; place: string }
  | { is: 'has'; who: string; thing: string }
  | { is: 'knows'; who: string; fact: string }
  | { is: 'alive'; who: string }
  | { is: 'together'; who: string }
  | { is: 'trust'; who: string; min: number }
  | { is: 'full'; threat: string }
  | { is: 'flag'; flag: string }
  | { is: 'time'; from: Minutes }
);

export type Effect =
  | { do: 'move'; who: string; to: string }
  | { do: 'give'; thing: string; to: string }
  | { do: 'drop'; thing: string; place?: string }
  | { do: 'break'; thing: string }
  | { do: 'learn'; who: string; fact: string }
  | { do: 'clue'; clue: string }
  | { do: 'trust'; who: string; by: number }
  | { do: 'harm'; who: string; what: string }
  | { do: 'heal'; who: string; what?: string }
  | { do: 'die'; who: string }
  | { do: 'open'; place: string; to: string }
  | { do: 'close'; place: string; to: string }
  | { do: 'show'; thing: string }
  /** An ordinary object that was bound to be there: a rope in a shed. */
  | { do: 'new'; name: string; to: 'hero' | 'here' }
  | { do: 'tick'; threat: string; by: number }
  | { do: 'flag'; flag: string; off?: boolean };

export interface Ending {
  id: string;
  title: string;
  kind: 'good' | 'mixed' | 'bad';
  when: Condition[];
  /** What it means, for the last page. */
  sense: string;
  /** What the lead does to end it so. With this, the world only makes it possible: whoever plays decides. */
  last?: string;
}

/** Something the novel tells that happens after this point: playing may part from it. */
export interface CanonNote { text: string; source?: Fact['source'] }

export interface Style {
  lang: Lang;
  person: 'first' | 'second' | 'third';
  tense: 'past' | 'present';
  /** Register, rhythm, humour, in a couple of sentences. */
  notes: string;
  /** A passage of the author's own prose. */
  sample: string;
}

export interface Adventure {
  v: 1;
  title: string;
  /** What is read before starting. No secrets. */
  premise: string;
  /** What is at stake, for whoever directs. */
  question: string;
  style: Style;
  start: Minutes;
  end: Minutes;
  /** What happens at `end`: "se cierran las compuertas". */
  deadline: string;
  /** Pages the game is meant to last. */
  pages: number;
  hero: Hero;
  places: Place[];
  people: Person[];
  things: Thing[];
  facts: Fact[];
  clues: Clue[];
  laws: Law[];
  threats: Threat[];
  endings: Ending[];
  canon: CanonNote[];
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

export interface PersonState {
  place: string | null;
  alive: boolean;
  trust: number;
  /** "herido en la mano", "borracho". */
  marks: string[];
  knows: string[];
  /** Of those, what the hero has heard from them. */
  told?: string[];
  met: boolean;
  /** What they have seen or been told since the start, newest last. */
  seen: Array<{ at: Minutes; text: string }>;
  /** Steps still ahead. Replaced when they change their mind. */
  plan: Step[];
}

export interface Happening {
  at: Minutes;
  place: string | null;
  who: string[];
  text: string;
  /** The hero saw it. */
  seen: boolean;
  /** Done so that nobody would notice. */
  secret?: boolean;
  /** Page in which it happened. */
  page: number;
  kind: 'plan' | 'threat' | 'hero' | 'mind';
}

export interface State {
  at: Minutes;
  page: number;
  /** Seed of the next roll. */
  dice: number;
  place: string;
  /** Wounds and states of the hero. */
  marks: string[];
  /** Learnt from the last failure: +1 to the next roll. */
  grit: number;
  people: Record<string, PersonState>;
  things: Record<string, { at: Where; hidden: boolean }>;
  /** `from>to` → changed from what the adventure says. */
  exits: Record<string, { locked: boolean; hidden: boolean }>;
  visited: string[];
  /** Facts the hero has settled, with how. */
  known: Record<string, { at: Minutes; how: 'found' | 'told' | 'start' }>;
  clues: Record<string, { at: Minutes; page: number }>;
  /** What people have told the hero, true or not. */
  said: Array<{ at: Minutes; page: number; who: string; text: string; lie?: boolean }>;
  threats: Record<string, number>;
  flags: string[];
  /** What was tried and failed: the same thing the same way is not rolled again. */
  tried: string[];
  /** What the narration has added: it exists from then on. */
  added: { places: Place[]; people: Person[]; things: Thing[]; details: Record<string, string[]>; /** Details that are no longer so: the picture taken down, the candle put out. */ gone?: Record<string, string[]> };
  log: Happening[];
  /** Pages in a row without anything new. */
  still: number;
  over?: { ending: string; title: string; kind: Ending['kind']; at: Minutes };
}

// ---------------------------------------------------------------------------
// A page
// ---------------------------------------------------------------------------

export type ActKind = 'go' | 'look' | 'search' | 'talk' | 'take' | 'give' | 'use' | 'force' | 'sneak' | 'wait' | 'other';
export type Outcome = 'done' | 'win' | 'price' | 'miss' | 'refused';

/** What the player's words mean here, as read before anything is rolled. */
export interface Reading {
  kind: ActKind;
  /** What they are after: nobody in the scene is told. */
  aim: string;
  /** What anybody there would see. */
  seen: string;
  quiet: boolean;
  to?: string;
  who: string[];
  on?: string;
  using?: string;
  says?: string;
  /** What they take for granted and is not so. */
  assumes?: string;
  law?: string;
  /** 0 nothing to roll · 1 easy · 2 uncertain · 3 against the odds. */
  hard: 0 | 1 | 2 | 3;
  trait?: string;
  against?: string;
  minutes: number;
  finds: string[];
  win: Consequence;
  price: Consequence;
  miss: Consequence;
  /** The ending this attempt is the last step of. */
  ends?: string;
}
export interface Consequence { text: string; then: Effect[] }

export interface Roll {
  dice: [number, number];
  mod: number;
  total: number;
  /** What added or took away, in words. */
  parts: Array<{ text: string; mod: number }>;
  odds: { win: number; price: number; miss: number };
}

/** What somebody in the scene decides, from what they alone know. */
export interface Reaction {
  who: string;
  does: string;
  says: string;
  /** Why, for the author's eyes only. */
  why: string;
  /** A fact they know and let out. */
  tells?: string;
  /** What they give to understand, true or not: it goes to the notebook. */
  claims?: string;
  lies?: boolean;
  goes?: string;
  /** A thing in sight they pick up, or one of theirs they hand to the lead. */
  takes?: string;
  gives?: string;
  trust?: number;
  /** What they have just seen makes their plan useless. */
  rethink?: boolean;
}

export interface Act {
  reading: Reading;
  outcome: Outcome;
  why?: string;
  roll?: Roll;
  minutes: number;
  /** Certain facts of this page, in order: what the narration is written from. */
  events: string[];
  reactions: Reaction[];
  found: string[];
  learnt: string[];
}

export interface Page {
  id: string;
  parent: string | null;
  n: number;
  input: string | null;
  act: Act | null;
  text: string;
  choices: string[];
  state: State;
  /** Only on the last page: what became of each one, and where the game parted from the novel. */
  last?: { after: Array<{ who: string; text: string }>; apart: Array<{ novel: string; here: string }> };
  at: number;
  ms?: number;
}

// ---------------------------------------------------------------------------
// The model, as this folder sees it
// ---------------------------------------------------------------------------

export interface JsonCall {
  name: string;
  system: string;
  user: string;
  schema: Record<string, unknown>;
  maxTokens: number;
  temperature?: number;
  effort?: 'off' | 'low' | 'medium' | 'high';
}
export interface ProseCall {
  name: string;
  system: string;
  user: string;
  maxTokens: number;
  temperature?: number;
}
export interface Llm {
  json(call: JsonCall, signal?: AbortSignal): Promise<unknown>;
  prose(call: ProseCall, onText: (piece: string) => void, signal?: AbortSignal): Promise<string>;
}
