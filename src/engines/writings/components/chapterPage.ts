// What the chapter screen remembers and measures: the panel beside the page,
// the tone of the paper, how the page behaves in focus mode.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import type { Editor } from '@tiptap/react';
import type { WritingStatus } from '@/types';
import { createFocusLines, focusLinesKey } from '@/components/editor/focusLines';

export type InspectorTab = 'chapter' | 'review' | 'notes' | 'book' | 'lookup';
export type PaperTone = 'light' | 'night';
export interface FocusPrefs { dim: 'none' | 'paragraph' | 'sentence'; typewriter: boolean }

const NAMES: Record<WritingStatus, { es: string; en: string }> = { idea: { es: 'Idea', en: 'Idea' }, draft: { es: 'Borrador', en: 'Draft' }, finished: { es: 'Terminado', en: 'Finished' } };
export const statusName = (status: WritingStatus, es: boolean): string => NAMES[status][es ? 'es' : 'en'];

/** A small preference kept per browser; a blocked store only forgets it. */
function useStored<T>(key: string, initial: T, valid: (value: unknown) => value is T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => { try { const read: unknown = JSON.parse(window.localStorage.getItem(key) ?? 'null'); return valid(read) ? read : initial; } catch { return initial; } });
  const store = useCallback((next: T) => { setValue(next); try { window.localStorage.setItem(key, JSON.stringify(next)); } catch { /* kept in memory */ } }, [key]);
  return [value, store];
}
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object';
const isInspector = (value: unknown): value is { open: boolean; tab: InspectorTab } => isObject(value) && typeof value.open === 'boolean' && ['chapter', 'review', 'notes', 'book', 'lookup'].includes(String(value.tab));
const isPaper = (value: unknown): value is PaperTone => value === 'light' || value === 'night';
const isFocus = (value: unknown): value is FocusPrefs => isObject(value) && typeof value.typewriter === 'boolean' && ['none', 'paragraph', 'sentence'].includes(String(value.dim));

/** On a narrow window the panel covers the page, so there it always starts folded. */
export function useInspector(room?: number) {
  const [saved, save] = useStored<{ open: boolean; tab: InspectorTab }>('writers-hoard:chapter:inspector', { open: typeof window === 'undefined' || window.innerWidth >= 1200, tab: 'chapter' }, isInspector);
  const width = useViewportWidth(), narrow = width < 1024 || (room !== undefined && room < INSPECTOR_ROOM);
  const [over, setOver] = useState(false);
  const set = useCallback((next: { open: boolean; tab: InspectorTab }) => { if (narrow) { setOver(next.open); save({ open: saved.open, tab: next.tab }); } else { setOver(false); save(next); } }, [narrow, save, saved.open]);
  return [narrow ? { open: over, tab: saved.tab } : saved, set] as const;
}
/** Under this the card of the chapter goes over the page instead of taking its place. */
export const INSPECTOR_ROOM = 800;
export const usePaperTone = () => useStored<PaperTone>('writers-hoard:chapter:paper', 'light', isPaper);
export const useFocusPrefs = () => useStored<FocusPrefs>('writers-hoard:chapter:focus', { dim: 'none', typewriter: false }, isFocus);

const onResize = (changed: () => void) => { window.addEventListener('resize', changed); return () => window.removeEventListener('resize', changed); };
export const useViewportWidth = (): number => useSyncExternalStore(onResize, () => window.innerWidth, () => 1440);

/** Whether there is room for the reasons beside the page. */
export function useMarginFits(root: RefObject<HTMLElement | null>, main: RefObject<HTMLElement | null>, writingId: string | undefined, sheets: boolean): boolean {
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const element = main.current;
    if (!element) return;
    const measure = () => {
      setFits(element.clientWidth >= (sheets ? 1040 : 820));
      // Room for the sheet in the middle and the notes beside it: then nothing moves when they come.
      element.toggleAttribute('data-roomy', !sheets && element.clientWidth >= 1224);
      // The panel beside the page fills what is left under the window's own bars.
      const scroller = root.current?.closest<HTMLElement>('.wh-pane-scroll');
      if (!scroller || !root.current) return;
      // A narrow pane keeps the bar in one line without its words; what sticks under it goes by its real height.
      root.current.toggleAttribute('data-tight', root.current.clientWidth < 900);
      const bar = bars?.offsetHeight || 45, box = scroller.getBoundingClientRect();
      root.current.style.setProperty('--wh-bar', `${bar}px`);
      root.current.style.setProperty('--wh-above', `${Math.round(box.top + window.innerHeight - box.bottom) + bar}px`);
    };
    const bars = root.current?.querySelector<HTMLElement>('.wh-chapter-top');
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    if (bars) watch.observe(bars);
    watch.observe(document.body);
    return () => watch.disconnect();
  }, [root, main, writingId, sheets]);
  return fits;
}

const TYPING_LINE = 0.44;

/**
 * Focus mode on the page that is already there: which paragraph is lit, the
 * line that holds still while the text moves, and what this sitting has added.
 */
export function useFocusPage({ active, editor, root, prefs, words }: { active: boolean; editor: Editor | null; root: RefObject<HTMLElement | null>; prefs: FocusPrefs; words: number }): (current: number, es: boolean) => string {
  const [start, setStart] = useState<{ words: number; at: number } | null>(null);
  const [now, setNow] = useState(0);
  const wordsRef = useRef(words);
  useEffect(() => { wordsRef.current = words; });

  const centre = useCallback((smooth: boolean, always = false) => {
    const frame = root.current;
    if (!frame || !editor || editor.isDestroyed) return;
    let caret: { top: number; bottom: number };
    try { caret = editor.view.coordsAtPos(editor.state.selection.head); } catch { return; }
    const scroller = frame.scrollHeight > frame.clientHeight + 1 && getComputedStyle(frame).overflowY !== 'visible' ? frame : frame.closest<HTMLElement>('.overflow-y-auto') ?? document.scrollingElement as HTMLElement;
    const box = scroller.getBoundingClientRect(), by = caret.top - (box.top + box.height * TYPING_LINE);
    if (always || Math.abs(by) > 2) scroller.scrollBy({ top: by, behavior: smooth ? 'smooth' : 'auto' });
  }, [editor, root]);

  useEffect(() => {
    if (!active) return;
    const id = requestAnimationFrame(() => { const at = Date.now(); setStart({ words: wordsRef.current, at }); setNow(at); });
    return () => { cancelAnimationFrame(id); setStart(null); };
  }, [active]);
  // Focus mode has a page of its own: it opens with the caret's line in view, ready to go on.
  useEffect(() => {
    if (!active || !editor || editor.isDestroyed || editor.state.selection.from <= 2) return;
    const id = requestAnimationFrame(() => {
      if (editor.isDestroyed) return;
      editor.commands.focus(undefined, { scrollIntoView: false });
      centre(false, true);
    });
    return () => cancelAnimationFrame(id);
  }, [active, centre, editor]);

  useEffect(() => {
    if (!active || !editor || editor.isDestroyed) return;
    editor.registerPlugin(createFocusLines());
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(focusLinesKey); };
  }, [active, editor]);

  useEffect(() => {
    if (!active || !prefs.typewriter || !editor) return;
    let pointer = false;
    const down = () => { pointer = true; }, up = () => { pointer = false; };
    const moved = ({ transaction }: { transaction: { docChanged: boolean; selectionSet: boolean } }) => { if ((transaction.docChanged || transaction.selectionSet) && !pointer && editor.isFocused && editor.state.selection.empty) requestAnimationFrame(() => centre(!transaction.docChanged)); };
    editor.on('transaction', moved);
    editor.view.dom.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    return () => { editor.off('transaction', moved); if (!editor.isDestroyed) editor.view.dom.removeEventListener('pointerdown', down); window.removeEventListener('pointerup', up); };
  }, [active, centre, editor, prefs.typewriter]);

  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 20_000);
    return () => window.clearInterval(id);
  }, [active]);

  return useCallback((current: number, es: boolean): string => {
    if (!start) return '';
    const added = current - start.words, minutes = Math.max(0, Math.floor((now - start.at) / 60_000));
    return es ? `${added >= 0 ? '+' : '−'}${Math.abs(added).toLocaleString('es-ES')} en ${minutes} min` : `${added >= 0 ? '+' : '−'}${Math.abs(added).toLocaleString('en')} in ${minutes} min`;
  }, [now, start]);
}
