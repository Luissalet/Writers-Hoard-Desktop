import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { useTranslation } from '@/i18n/useTranslation';
import { pathTo, stageAt, takeOf, turnsOf, type Stage } from '@/engines/writings/rehearsal/tree';
import type { Beat, Rehearsal, Take } from '@/engines/writings/rehearsal/types';
import { startBoltagon, ReadingError } from '@/services/reading/boltagon';
import { sessionFor, type LiveRehearsal, type RehearsalSession } from '@/services/rehearsal/session';
import { beatsOf } from '@/services/rehearsal/store';
import { lineOf, speakerFor, voicesFor, type SceneSpeaker, type VoicesByRole } from '@/services/rehearsal/voices';
import type { CodexEntry } from '@/types';
import { REHEARSAL_COPY, type RehearsalCopy } from './copy';

export interface OpenRehearsal {
  rehearsal: Rehearsal;
  beats: Beat[];
  take: Take;
  path: Beat[];
  stage: Stage;
  names: Record<string, string>;
  /** Number of each turn along the take, from 1. */
  order: Map<string, number>;
  live: LiveRehearsal;
  session: RehearsalSession;
}

export function useCopy(): { copy: RehearsalCopy; locale: 'es' | 'en' } {
  const { locale } = useTranslation(), lang = locale === 'en' ? 'en' : 'es';
  return { copy: REHEARSAL_COPY[lang], locale: lang };
}

/** The rehearsal as it is kept and as it goes. Undefined while it opens, null when it is not there any more. */
export function useRehearsal(id: string): OpenRehearsal | null | undefined {
  const data = useLiveQuery(async () => { const rehearsal = await db.rehearsals.get(id); return rehearsal ? { rehearsal, beats: await beatsOf(id) } : null; }, [id]);
  const session = useMemo(() => sessionFor(id), [id]), live = useSyncExternalStore(session.subscribe, session.get);
  return useMemo(() => {
    if (!data) return data;
    const { rehearsal, beats } = data, take = takeOf(rehearsal), path = pathTo(beats, take.head);
    return {
      rehearsal, beats, take, path, stage: stageAt(rehearsal.setup, path), session, live, names: Object.fromEntries(rehearsal.setup.roles.map((role) => [role.id, role.name])),
      order: new Map(turnsOf(path).map((beat, index) => [beat.id, index + 1])),
    };
  }, [data, session, live]);
}

/** The screen fills what the window leaves: its columns scroll, it does not. */
export function useRoom(root: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const element = root.current, scroller = element?.closest<HTMLElement>('.wh-pane-scroll');
    if (!element || !scroller) return;
    const measure = () => { const box = scroller.getBoundingClientRect(); element.style.setProperty('--wh-reh-above', `${Math.round(box.top + window.innerHeight - box.bottom)}px`); };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(scroller);
    watch.observe(document.body);
    return () => watch.disconnect();
  }, [root]);
}

export interface SceneVoices {
  on: boolean;
  /** Beat being heard. */
  saying: string | null;
  problem: { closed: boolean; message: string } | null;
  opening: boolean;
  toggle: () => void;
  open: () => Promise<void>;
  hear: (beat: Beat) => void;
  quiet: () => void;
}

/** The scene out loud. While it is on, no line comes up before the one before it has been heard. */
export function useSceneVoices(open: OpenRehearsal | null | undefined, codex: readonly CodexEntry[]): SceneVoices {
  const [on, setOn] = useState(false), [saying, setSaying] = useState<string | null>(null), [problem, setProblem] = useState<SceneVoices['problem']>(null), [opening, setOpening] = useState(false);
  const speaker = useRef<{ key: string; made: Promise<{ speaker: SceneSpeaker; voices: VoicesByRole }> } | null>(null);
  const setup = open?.rehearsal.setup, tension = open?.stage.tension ?? 3, session = open?.session;
  const key = setup ? JSON.stringify(setup.roles.map((role) => [role.id, codex.find(({ id }) => id === role.characterId)?.readingVoice])) : '';
  const ready = useCallback(() => {
    if (!setup) return Promise.reject(new Error('closed'));
    if (speaker.current?.key !== key) {
      void speaker.current?.made.then(({ speaker: old }) => old.close(), () => undefined);
      const made = (async () => ({ speaker: await speakerFor(codex), voices: await voicesFor(setup, codex) }))();
      speaker.current = { key, made };
      made.catch(() => { if (speaker.current?.made === made) speaker.current = null; });
    }
    return speaker.current!.made;
  }, [codex, key, setup]);
  const fail = useCallback((error: unknown) => { setSaying(null); setOn(false); setProblem({ closed: error instanceof ReadingError && error.closed, message: error instanceof Error ? error.message : String(error) }); }, []);
  const say = useCallback(async (beat: Beat): Promise<void> => {
    if (!setup || !beat.says) return;
    try {
      const { speaker: voice, voices } = await ready(), line = lineOf(beat, setup, voices, beat.tension ?? tension);
      if (!line) return;
      setSaying(beat.id);
      await voice.say(line);
      setSaying((now) => now === beat.id ? null : now);
    } catch (error) { fail(error); }
  }, [fail, ready, setup, tension]);
  const quiet = useCallback(() => { setSaying(null); void speaker.current?.made.then(({ speaker: voice }) => voice.quiet(), () => undefined); }, []);
  useEffect(() => {
    if (!session) return;
    session.setPace(on ? async (beats) => { for (const beat of beats) await say(beat); } : null);
    return () => session.setPace(null);
  }, [on, say, session]);
  useEffect(() => () => { void speaker.current?.made.then(({ speaker: voice }) => voice.close(), () => undefined); speaker.current = null; }, []);
  return {
    on, saying, problem, opening, quiet,
    toggle: () => { setProblem(null); if (on) { quiet(); setOn(false); } else { setOn(true); void ready().catch(fail); } },
    open: async () => { setOpening(true); const answer = await startBoltagon(); setOpening(false); if (answer.ok) { setProblem(null); setOn(true); void ready().catch(fail); } else setProblem({ closed: false, message: answer.error }); },
    hear: (beat) => { if (saying === beat.id) quiet(); else void say(beat); },
  };
}
