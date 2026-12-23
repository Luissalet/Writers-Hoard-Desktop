import { useCallback, useEffect, useRef, useState } from 'react';
import { prepareLines, readingBytes, type SpokenLine } from '@/services/reading/boltagon';
import type { ReadingEngine } from '@/services/reading/types';

/** Says one sentence in a voice. A second press stops it. */
export function useVoiceSample(): { playing: string | null; failure: string | null; play: (id: string, line: SpokenLine, engine: ReadingEngine) => void } {
  const audio = useRef<HTMLAudioElement | null>(null);
  const turn = useRef(0);
  const [playing, setPlaying] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const stop = useCallback(() => {
    turn.current++;
    audio.current?.pause();
    if (audio.current?.src) URL.revokeObjectURL(audio.current.src);
    audio.current = null;
  }, []);
  useEffect(() => stop, [stop]);
  const play = useCallback((id: string, line: SpokenLine, engine: ReadingEngine) => {
    const again = playing === id;
    stop();
    setFailure(null);
    if (again) { setPlaying(null); return; }
    setPlaying(id);
    const mine = turn.current;
    void (async () => {
      try {
        const { lines: [row] } = await prepareLines([line], { engine, session: 'writer-sample', waitMs: 50_000 });
        if (!row?.clip) throw new Error(document.documentElement.lang.startsWith('en') ? row?.error?.message : row?.error?.message_es ?? row?.error?.message);
        const { bytes, type } = await readingBytes({ clip: row.clip, waitMs: 50_000 });
        if (mine !== turn.current) return;
        const element = new Audio(URL.createObjectURL(new Blob([bytes], { type })));
        audio.current = element;
        element.onended = () => { if (mine === turn.current) setPlaying(null); };
        await element.play();
      } catch (error) {
        if (mine === turn.current) { setPlaying(null); setFailure(error instanceof Error ? error.message : String(error)); }
      }
    })();
  }, [playing, stop]);
  return { playing, failure, play };
}
