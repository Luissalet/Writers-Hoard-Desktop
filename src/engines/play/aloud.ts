// ============================================================================
// A page of a game, read aloud by its cast
// ============================================================================
//
// The voices are the ones the novel is read with (services/reading): each card
// keeps its own, whoever has none is given one, and it lasts the whole game.
// Who says each line is not guessed: the game knows, because it asked them.
import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '@/db';
import { markQuote, type SpeakerMark } from '@/engines/writings/voice/dialogue';
import { ReadingError } from '@/services/reading/boltagon';
import { castFor, pronunciations, readForVoices, spokenLine } from '@/services/reading/chapter';
import { CastSpeechDriver } from '@/services/reading/speechDriver';
import type { ReadingCast } from '@/services/reading/types';
import { ReadAloudController, type ReadAloudSegment } from '@/services/readAloud';
import { fold, overlap } from './core/text';
import type { PlayGame, PlayPage } from './types';

const paragraphsOf = (text: string) => text.split(/\n+/).map((row) => row.trim()).filter(Boolean);
const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The lines of dialogue of a page with the card that says each one, from what the game had them say. */
export function linesSaid(game: PlayGame, page: PlayPage): SpeakerMark[] {
  const a = game.adventure, people = [...a.people, ...page.state.added.people];
  const said = [
    ...(page.act?.reading.says ? [{ card: a.hero.card, text: page.act.reading.says }] : []),
    ...(page.act?.reactions ?? []).filter((row) => row.says).map((row) => ({ card: people.find((person) => person.id === row.who)?.card, text: row.says })),
  ];
  const seen = new Map<string, number>();
  return paragraphsOf(page.text).flatMap((text, paragraph) => {
    if (!/^[—–«"“]/.test(text)) return [];
    const quote = markQuote(text), key = fold(quote), occurrence = seen.get(key) ?? 0;
    seen.set(key, occurrence + 1);
    const best = said.map((row) => ({ row, close: Math.max(overlap(row.text, text), overlap(text, row.text)) })).sort((x, y) => y.close - x.close)[0];
    return best && best.close >= 0.5 && best.row.card ? [{ quote, occurrence, paragraph, speakerId: best.row.card, by: 'author' as const, at: page.at }] : [];
  });
}

export interface Aloud { on: boolean; waiting: boolean; /** Paragraph that sounds now, and of which page. */ at: { page: string; paragraph: number } | null; toggle: () => void }

/** Reads the page being shown, and each new one as it comes, while it is on. */
export function useAloud(game: PlayGame | null, page: PlayPage | null, onProblem: (closed: boolean, message: string) => void): Aloud {
  const [on, setOn] = useState(false), [waiting, setWaiting] = useState(false), [at, setAt] = useState<Aloud['at']>(null);
  const playing = useRef<{ controller: ReadAloudController; driver: CastSpeechDriver; off: () => void } | null>(null);
  const known = useRef<ReadingCast['byId']>({});
  const problem = useRef(onProblem);
  useEffect(() => { problem.current = onProblem; });
  const hush = useCallback(() => { const now = playing.current; playing.current = null; if (now) { now.off(); now.controller.stop(); now.driver.close(); } setAt(null); setWaiting(false); }, []);
  useEffect(() => hush, [hush]);
  useEffect(() => {
    if (!on || !game || !page) return;
    let live = true;
    const fail = (error: unknown) => { if (!live) return; hush(); setOn(false); problem.current(error instanceof ReadingError && error.closed, error instanceof Error ? error.message : String(error)); };
    void (async () => {
      setWaiting(true);
      const [project, cards] = await Promise.all([db.projects.get(game.projectId), db.codexEntries.where('projectId').equals(game.projectId).toArray()]);
      // Whoever was given a voice on an earlier page keeps it.
      const codex = cards.map((card) => (!card.readingVoice && known.current[card.id] ? { ...card, readingVoice: known.current[card.id] } : card)), settings = project?.readingCast ?? {};
      const reading = readForVoices({ id: page.id, title: '', chapter: undefined, content: paragraphsOf(page.text).map((row) => `<p>${escape(row)}</p>`).join(''), speakers: linesSaid(game, page) }, codex, settings, game.adventure.style.lang);
      const cast = await castFor(reading, codex, settings);
      if (!live) return;
      known.current = { ...known.current, ...cast.byId };
      const byId = new Map(reading.script.map((segment) => [segment.id, segment])), dictionary = pronunciations(codex);
      const segments = reading.script.map((segment, index): ReadAloudSegment => ({
        id: segment.id, segmentId: segment.id, sourceId: page.id, sourceKind: 'writing', text: segment.text, kind: segment.kind === 'narration' ? 'prose' : segment.kind === 'thought' ? 'thought' : 'dialogue',
        ...(segment.speakerId ? { characterId: segment.speakerId, characterName: reading.names[segment.speakerId] } : {}), blockIndex: segment.paragraph, segmentIndex: index, startOffset: segment.column, endOffset: segment.column + segment.text.length, pauseMs: segment.pauseMs,
      }));
      const driver = new CastSpeechDriver(`writer:play:${page.id}`, setWaiting);
      driver.setPlan({ engine: settings.engine ?? 'cpu', ...(dictionary ? { dictionary } : {}), stamp: page.id, line: (segment) => spokenLine(byId.get(segment.id)!, reading, cast) });
      const controller = new ReadAloudController({ driver, segments, locale: reading.lang === 'en-GB' ? 'en' : 'es' });
      const off = controller.subscribe(() => {
        const now = controller.getSnapshot();
        if (now.status === 'error') { fail(new Error(now.error ?? 'audio')); return; }
        setAt(now.status === 'playing' && segments[now.activeIndex] ? { page: page.id, paragraph: segments[now.activeIndex].blockIndex } : null);
      });
      playing.current = { controller, driver, off };
      controller.play(0);
    })().catch(fail);
    // The next page, or turning back, cuts it short.
    return () => { live = false; hush(); };
    // One reading per page: what follows a page (its choices) does not start it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, game?.id, page?.id, hush]);
  return { on, waiting: on && waiting, at, toggle: () => { if (on) hush(); setOn((now) => !now); } };
}
