import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { runPress, type PressResult } from '@/services/press/client';
import type { PressBook } from '@/engines/writings/press/types';
import { openPages } from './pdf';

export interface PressState { pdf?: PDFDocumentProxy; result?: PressResult; busy: boolean; error?: { code: string; text: string } }

/** Sets a book each time it changes, once the hand rests. The last pages stay on screen while the next ones are made. */
export function usePress(book: PressBook | null, channel: string, delay = 450): PressState & { again: () => void } {
  const [state, setState] = useState<PressState>({ busy: true });
  const [round, setRound] = useState(0);
  const key = book ? JSON.stringify(book) : '', latest = useRef(0), shown = useRef<PDFDocumentProxy | undefined>(undefined), started = useRef(false);
  useEffect(() => {
    if (!key) return;
    const id = ++latest.current;
    const timer = setTimeout(async () => {
      started.current = true;
      setState(current => ({ ...current, busy: true }));
      const answer = await runPress({ action: 'set', book: JSON.parse(key) as PressBook, proofs: true }, channel);
      if (id !== latest.current) return;
      if (!answer.ok) { if (answer.code !== 'superseded') setState(current => ({ ...current, busy: false, error: { code: answer.code, text: answer.error } })); return; }
      const pdf = await openPages(answer.pdf);
      if (id !== latest.current) { void pdf.loadingTask.destroy(); return; }
      const old = shown.current;
      shown.current = pdf;
      setState({ pdf, result: answer, busy: false });
      if (old) setTimeout(() => void old.loadingTask.destroy(), 2000);
    }, started.current ? delay : 0);
    return () => clearTimeout(timer);
  }, [key, channel, delay, round]);
  useEffect(() => () => { latest.current += 1; void shown.current?.loadingTask.destroy(); shown.current = undefined; }, []);
  return { ...state, again: useCallback(() => setRound(value => value + 1), []) };
}
