// ============================================================================
// A project of Writer, read at one moment of its story
// ============================================================================
//
// Everything the app already knows about its world goes into the preparation of
// a game: the cards, how each character speaks in the manuscript, what they had
// seen and been told by then, the rules, the dates, the author's own prose.
import { db } from '@/db';
import { htmlToText } from '@/engines/_shared/anchoring/htmlToText';
import { traitsAt, type TraitContext } from '@/engines/codex/traits/model';
import { START, type TraitPart } from '@/engines/codex/traits/types';
import { compareManuscriptOrder } from '@/engines/writings/chapterOrder';
import { phrase } from '@/services/cardTraits/family';
import { traitContextFrom } from '@/services/cardTraits/store';
import { readAliases } from '@/services/codexReference/aliases';
import { characterKnowledge, buildKnowledgeReport, type KnowledgeReport } from '@/services/continuity/knowledgeReport';
import { stateAt } from '@/engines/writings/continuity/ledger';
import { codexGist } from '@/services/familyMaterials';
import { voiceBrief } from '@/services/prose/voice';
import { languageOf } from '@/services/reading/chapter';
import { extractDialogue } from '@/engines/writings/voice/dialogue';
import { voiceCharacters, voiceSource } from '@/services/voice/report';
import type { StoryBeliefClaim, StoryWorldRuleClaim } from '@/services/storyState/types';
import { useLocaleStore } from '@/stores/localeStore';
import type { CodexEntry, Writing } from '@/types';
import { cardGist, cardRest, readPersonCard } from './card';
import type { DigestCard, DigestPerson, WorldDigest } from './core/digest';
import { clip, fold } from './core/text';
import type { Lang, Style } from './core/types';

const RULE_CARD = /\b(regla|ley|magia|rule|law|magic|system|sistema)/;
/** Something seen or told, and not the tail of a line of dialogue. */
const isTelling = (quote: string): boolean => /^[^\p{Ll}]/u.test(quote) && quote.split(/\s+/).length > 5;

export interface PlayMoment { id: string | null; label: string; n: number }

/** The chapters a game can start after, in order. */
export async function playMoments(projectId: string, lang: Lang): Promise<PlayMoment[]> {
  const rows = await chaptersOf(projectId);
  return [{ id: null, label: lang === 'en' ? 'Before the first chapter' : 'Antes del primer capítulo', n: 0 }, ...rows.map((row, index) => ({ id: row.id, label: row.title, n: row.chapter ?? index + 1 }))];
}

async function chaptersOf(projectId: string): Promise<Writing[]> {
  return (await db.writings.where('projectId').equals(projectId).toArray()).filter((row) => row.status !== 'idea' && row.content.replace(/<[^>]+>/g, '').trim()).sort(compareManuscriptOrder);
}

/** `moment`: undefined, anywhere (the whole novel is known); null, before it starts; an id, right after that chapter. */
export async function readWorld(projectId: string, moment?: string | null): Promise<WorldDigest> {
  const [project, chapters, codex, relationships, events, claims, asides] = await Promise.all([
    db.projects.get(projectId), chaptersOf(projectId), db.codexEntries.where('projectId').equals(projectId).toArray(),
    db.relationships.where('projectId').equals(projectId).toArray(), db.timelineEvents.where('projectId').equals(projectId).toArray(), db.storyClaims.where('projectId').equals(projectId).toArray(), asidesOf(projectId),
  ]);
  if (!project) throw new Error('This project no longer exists.');
  const texts = new Map(chapters.map((row) => [row.id, htmlToText(row.content)]));
  const all = chapters.map((row) => texts.get(row.id)!).join('\n\n');
  const lang: Lang = languageOf(all || `${project.description} ${codex.slice(0, 12).map((entry) => codexGist(entry)).join(' ')}`, useLocaleStore.getState().locale === 'en' ? 'en' : 'es');
  const until = moment === undefined ? chapters.length : moment === null ? 0 : chapters.findIndex((row) => row.id === moment) + 1;
  // How they speak shows in the chapters around the moment as well as in the whole book, and is heard a good deal sooner.
  const near = chapters.slice(Math.max(0, until - 14), Math.max(until, 14));
  const spoken = extractDialogue(near.map((row) => voiceSource(row, project.readingCast?.narratorId)), voiceCharacters(codex));
  const [knowledge, story, habits] = await Promise.all([
    until ? buildKnowledgeReport(projectId).catch((): KnowledgeReport | null => null) : null,
    traitContextFrom(chapters, { projectId }).catch((): TraitContext | null => null),
    voiceBrief(projectId, '', { examples: 0, max: 1600 }).catch(() => ''),
  ]);
  // How a card is by then, where the story has changed it since the card was written.
  const at = moment === undefined ? null : { writingId: moment ?? START };
  const changedBy = (entry: CodexEntry, ...parts: TraitPart[]): string => {
    const rows = story && entry.traits ? traitsAt(entry, at, { ...story, lang }).filter((row) => parts.includes(row.part)) : [];
    return rows.some((row) => row.change) ? phrase(rows, parts) : '';
  };

  // Who matters: named often, and most of all around this moment.
  const folded = chapters.map((row) => fold(texts.get(row.id)!));
  const weightOf = (entry: CodexEntry): number => {
    const names = [entry.title, ...readAliases(entry.fields)].map(fold).filter((name) => name.length > 2);
    const first = fold(entry.title).split(' ')[0];
    if (entry.type === 'character' && first.length > 3) names.push(first);
    return folded.reduce((sum, text, index) => {
      const times = names.reduce((most, name) => Math.max(most, timesIn(text, name, 20)), 0);
      const near = Math.abs(index - (until - 1));
      return sum + times * (near <= 1 ? 3 : near <= 4 ? 1.5 : 1);
    }, 0);
  };
  const ids = new Map(codex.map((entry) => [entry.id, entry]));
  const beliefs = claims.filter((claim): claim is StoryBeliefClaim => claim.kind === 'belief' && claim.status !== 'hypothesis');
  const last = until ? chapters[until - 1] : undefined;
  const read = new Set(chapters.slice(0, until).map((row) => row.id));
  const justRead = last ? texts.get(last.id)!.slice(-1800) : '';
  /** A chapter may follow somebody else for a while: they have seen nothing of it before their name first comes up. */
  const hasCome = (entry: CodexEntry, seen: { writingId: string; quote: string }): boolean => {
    const text = texts.get(seen.writingId) ?? '', at = text.indexOf(seen.quote.slice(0, 40));
    const first = [entry.title, entry.title.split(' ')[0], ...readAliases(entry.fields)].filter((name) => name.length > 2).map((name) => text.indexOf(name)).filter((place) => place >= 0);
    return at < 0 || !first.length || Math.min(...first) <= at + seen.quote.length;
  };
  const cast = codex.filter((entry) => entry.type === 'character').map((entry) => ({ entry, weight: weightOf(entry) }));
  // What each one knows is worked out for those who may come into a game, not for everybody who has a card.
  const close = new Set([...cast].sort((x, y) => y.weight - x.weight).slice(0, 30).map((row) => row.entry.id));
  const people: DigestPerson[] = cast.map(({ entry, weight }) => {
    // Said from one to the other, as it was drawn: whose daughter, and who does not trust whom.
    const relations = relationships.filter((row) => row.entityAId === entry.id || row.entityBId === entry.id).map((row) => {
      const [from, to] = [ids.get(row.entityAId)?.title ?? row.entityAName, ids.get(row.entityBId)?.title ?? row.entityBName], notes = clip(row.notes ?? '', 90);
      return `${from} → ${to}: ${[row.label || row.kind, row.state === 'secret' ? (lang === 'en' ? 'secret' : 'en secreto') : ''].filter(Boolean).join(', ')}${notes ? ` (${notes})` : ''}`;
    });
    const state = knowledge && last?.chapter ? stateAt(knowledge.placed, entry.id, last.chapter) : null;
    const knows = knowledge && last && close.has(entry.id) ? characterKnowledge(knowledge, entry.id, { writingId: last.id }, 14).knows.filter((row) => isTelling(row.quote) && !justRead.includes(row.quote.slice(0, 60)) && (row.how !== 'witnessed' || hasCome(entry, row))).slice(-8).map((row) => clip(row.quote, 130)) : [];
    const mine = beliefs.filter((claim) => claim.actor.entityId === entry.id);
    const own = readPersonCard(entry, lang), lines = spoken.filter((line) => line.speakerId === entry.id && line.text.length > 12 && line.text.length < 200), heard = lines.filter((line) => read.has(line.writingId ?? ''));
    // A card tells the end of the story: whoever still speaks around this moment has not died yet, whatever it says.
    const later = own.gone && lines.length > 0;
    return {
      id: entry.id, name: entry.title, gist: own.gist, more: own.more || undefined,
      look: changedBy(entry, 'look', 'clothes', 'age') || own.look || undefined, temper: changedBy(entry, 'temper', 'role') || own.nature || undefined, drives: own.drives || undefined, speech: changedBy(entry, 'voice') || entry.voice?.description || own.speech || undefined,
      lines: (heard.length > 2 ? heard : lines).slice(-8).map((line) => line.text),
      relations, place: state?.location?.label, carries: state?.carries.map((item) => item.item ?? ids.get(item.itemId ?? '')?.title ?? '').filter(Boolean),
      knows: [...new Set([...(state?.knows.map((fact) => fact.fact ?? '') ?? []), ...mine.filter((claim) => claim.mode !== 'keeps-secret').map((claim) => claim.proposition), ...knows])].filter(Boolean),
      secrets: [own.secret, ...mine.filter((claim) => claim.mode === 'keeps-secret').map((claim) => claim.proposition)].filter(Boolean),
      condition: [state?.condition?.text || (later ? '' : own.state), changedBy(entry, 'mood', 'other')].filter(Boolean).join('; ') || undefined, dead: (own.gone && !later) || (state ? !state.alive : false), weight: weight + relations.length,
    };
  });
  const card = (entry: CodexEntry): DigestCard => {
    const gist = cardGist(entry, 300), rest = cardRest(entry, lang);
    return { id: entry.id, name: entry.title, kind: entry.type, gist: gist || rest, ...(gist && rest ? { more: rest } : {}), weight: weightOf(entry) };
  };
  const others = codex.filter((entry) => entry.type !== 'character');
  const lawCards = others.filter((entry) => entry.type === 'magic' || (entry.type === 'concept' && RULE_CARD.test(fold(`${entry.title} ${entry.tags.join(' ')}`))));
  const rules = [
    ...claims.filter((claim): claim is StoryWorldRuleClaim => claim.kind === 'world-rule').map((claim) => ({ id: claim.id, text: [claim.title, `${claim.condition}: ${claim.effect}`, claim.cost && `${lang === 'en' ? 'Cost' : 'Coste'}: ${claim.cost}`, claim.limit && `${lang === 'en' ? 'Limit' : 'Límite'}: ${claim.limit}`, claim.exceptions.length && `${lang === 'en' ? 'Except' : 'Salvo'}: ${claim.exceptions.join('; ')}`].filter(Boolean).join('. ') })),
    ...lawCards.map((entry) => ({ id: entry.id, text: `${entry.title}: ${card(entry).gist}` })),
  ];
  return {
    project: projectId, title: project.title, lang, genres: project.genres ?? [], about: htmlToText(project.description || '') || project.blurb || '',
    people, places: others.filter((entry) => entry.type === 'location').map(card), things: others.filter((entry) => entry.type === 'item').map(card),
    ideas: others.filter((entry) => entry.type !== 'location' && entry.type !== 'item' && !lawCards.includes(entry)).map(card), rules,
    events: [...events].sort((x, y) => x.order - y.order).map((event) => ({ id: event.id, text: `${event.date ? `${event.date}: ` : ''}${event.title}. ${clip(htmlToText(event.description || ''), 220)}`, before: happenedBefore(event.title, event.description, chapters, texts, until) })),
    chapters: chapters.map((row, index) => ({ id: row.id, n: row.chapter ?? index + 1, title: row.title, gist: row.synopsis?.trim() || excerpt(texts.get(row.id)!), before: index < until })),
    ...(moment === undefined ? {} : { moment: { id: moment, label: last ? `${lang === 'en' ? 'right after' : 'justo después de'} «${last.title}»` : lang === 'en' ? 'before the first chapter' : 'antes del primer capítulo' } }),
    recent: last ? texts.get(last.id)!.slice(-2200) : '', asides: asides(read, lang),
    style: inVoice(styleOf(all, lang, last ? texts.get(last.id)! : all), habits),
  };
}

/** What the author has set down about the story outside its chapters: loose ideas, notes, and what they have planted for later. */
async function asidesOf(projectId: string): Promise<(read: ReadonlySet<string>, lang: Lang) => string[]> {
  const [ideas, notes, seeds, payoffs] = await Promise.all([
    db.writings.where('projectId').equals(projectId).filter((row) => row.status === 'idea').toArray(), db.notes.where('projectId').equals(projectId).toArray(),
    db.seeds.where('projectId').equals(projectId).toArray(), db.payoffs.where('projectId').equals(projectId).toArray(),
  ]);
  const line = (title: string, text: string, max: number) => clip([title.trim(), text.replace(/\s*\n\s*/g, ' / ').trim()].filter(Boolean).join(': '), max);
  return (read, lang) => [
    ...ideas.sort((x, y) => y.updatedAt - x.updatedAt).slice(0, 5).map((row) => line(row.title, htmlToText(row.content), 600)),
    ...seeds.filter((row) => row.status !== 'cut' && (!row.linkedWritingId || read.has(row.linkedWritingId))).slice(0, 10).map((row) => {
      const after = payoffs.filter((one) => one.seedId === row.id && !(one.linkedWritingId && read.has(one.linkedWritingId))).map((one) => one.title).join('; ');
      return `${lang === 'en' ? 'Planted' : 'Sembrado'}: ${line(row.title, row.description, 200)}${after ? ` → ${clip(after, 120)}` : ''}`;
    }),
    ...notes.filter((row) => row.kind === 'note' || row.kind === 'idea').sort((x, y) => Number(y.pinned) - Number(x.pinned) || y.updatedAt - x.updatedAt).slice(0, 8).map((row) => line(row.title ?? '', row.text, 240)),
  ].filter((row) => row.length > 8);
}

/** The author's own voice, when they have had it worked out, says more than the measures taken here. */
const inVoice = (style: Style, habits: string): Style => {
  const rows = habits.split('\n').filter((row) => row.startsWith('- ')).map((row) => row.slice(2).trim());
  return rows.length ? { ...style, notes: rows.join(' ') } : style;
};

/** How often it is there, counting no further than `most`. */
function timesIn(text: string, word: string, most: number): number {
  let times = 0;
  for (let at = text.indexOf(word); at >= 0 && times < most; at = text.indexOf(word, at + word.length)) times += 1;
  return times;
}

/** A dated event is behind us unless a later chapter is the one that tells it. */
function happenedBefore(title: string, description: string, chapters: readonly Writing[], texts: ReadonlyMap<string, string>, until: number): boolean {
  if (until >= chapters.length) return true;
  const need = [...new Set(fold(`${title} ${description}`).split(' ').filter((word) => word.length > 4))];
  if (need.length < 2) return true;
  const score = (row: Writing) => { const has = new Set(fold(`${row.title} ${texts.get(row.id)}`).split(' ')); return need.filter((word) => has.has(word)).length / need.length; };
  const best = chapters.map((row, index) => ({ index, score: score(row) })).sort((x, y) => y.score - x.score)[0];
  return !best || best.score < 0.5 || best.index < until;
}

function excerpt(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= 520 ? flat : `${clip(flat.slice(0, 300), 300)} (…) ${flat.slice(-200).replace(/^\S*\s/, '')}`;
}

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;

/** How the author tells it: who speaks, in what tense, how long the sentences run, and a passage of theirs. */
export function styleOf(manuscript: string, lang: Lang, near = manuscript): Style {
  const paragraphs = manuscript.split(/\n+/).map((row) => row.trim()).filter(Boolean);
  const isDialogue = (row: string) => /^[—–«"“-]/.test(row);
  const prose = paragraphs.filter((row) => !isDialogue(row)).join(' ').slice(0, 60000);
  const es = lang === 'es';
  const first = es ? count(prose, /\b(?:yo|me|mi|mis|conmigo)\b/giu) : count(prose, /\b(?:I|my|me|myself)\b/gu);
  const third = es ? count(prose, /\b(?:él|ella|ellos|ellas|le|les|su|sus|se)\b/giu) : count(prose, /\b(?:he|she|they|his|her|him|their)\b/giu);
  const past = es ? count(prose, /\p{L}{2,}(?:aba|aban|ía|ían|ó|aron|ieron)\b/giu) + count(prose, /\b(?:era|eran|fue|fueron|dijo|había|hizo|tuvo|vio|quiso|puso)\b/giu) : count(prose, /\b(?:was|were|had|said|did|went)\b/giu) + count(prose, /\p{L}{3,}ed\b/giu);
  const present = es ? count(prose, /\b(?:es|son|está|están|hay|dice|tiene|hace|mira|va|sabe|quiere|puede|pone)\b/giu) * 1.5 : count(prose, /\b(?:is|are|has|says|does|goes|looks|knows)\b/giu) * 1.5;
  const sentences = prose.split(/(?<=[.!?…])\s+/).filter((row) => row.split(' ').length > 1);
  const lengths = sentences.map((row) => row.split(/\s+/).length).sort((x, y) => x - y);
  const average = lengths.length ? Math.round(lengths.reduce((sum, value) => sum + value, 0) / lengths.length) : 0;
  const talk = paragraphs.length ? Math.round((paragraphs.filter(isDialogue).length / paragraphs.length) * 100) : 0;
  const notes = !average ? '' : es
    ? `Frases de unas ${average} palabras de media, entre ${lengths[Math.floor(lengths.length * 0.1)]} y ${lengths[Math.floor(lengths.length * 0.9)]}. ${talk > 45 ? 'Mucho diálogo, con acotaciones breves.' : talk > 20 ? 'El diálogo y la narración se reparten la página.' : 'Más narración que diálogo.'}`
    : `Sentences of about ${average} words, from ${lengths[Math.floor(lengths.length * 0.1)]} to ${lengths[Math.floor(lengths.length * 0.9)]}. ${talk > 45 ? 'Plenty of dialogue, with brief tags.' : talk > 20 ? 'Dialogue and narration share the page.' : 'More narration than dialogue.'}`;
  return { lang, person: first > third * 0.8 && first > 6 ? 'first' : 'third', tense: present > past ? 'present' : 'past', notes, sample: sampleOf(near) || sampleOf(manuscript) };
}

/** Two or three paragraphs in a row with both telling and speech in them, cut whole. */
function sampleOf(text: string): string {
  const rows = text.split(/\n+/).map((row) => row.trim()).filter(Boolean);
  let best = '', score = -1;
  for (let at = 0; at < rows.length; at += 1) {
    let piece = '';
    for (let to = at; to < rows.length && piece.length < 480; to += 1) piece += `${piece ? '\n' : ''}${rows[to]}`;
    if (piece.length < 200 || piece.length > 1100) continue;
    const talk = piece.split('\n').filter((row) => /^[—–«"“-]/.test(row)).length, told = piece.split('\n').length - talk;
    const value = Math.min(told, 2) * 2 + Math.min(talk, 2) - Math.abs(650 - piece.length) / 400;
    if (value > score) { best = piece; score = value; }
  }
  return best || clip(text, 700);
}
