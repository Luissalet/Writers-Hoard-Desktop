// How a reader's eyes go over a page. Whoever has little patience slides over a
// long stretch without a voice in it, and what they slid over does not reach
// them: the model is given only the words their eyes landed on.
import { countStoryWords, type StoryParagraph } from '@/services/upTo';
import type { Pull, ReaderTraits, Skipped } from './types';

export interface SeenParagraph { index: number; text: string; /** Read slantwise: only its first and last words. */ skimmed?: true }

const SPOKEN = /^\s*(?:[—―–]|-(?=\s*[\p{L}¿¡])|[“"«»])/u;
/** Words of unbroken narration they bear, by patience. */
const BEARS = [0, 130, 230, 420, 950, Infinity] as const;
const MOOD: Record<Pull, number> = { stop: -1, drags: -0.6, goes: 0, wants: 0.4, hooked: 0.7 };

const landed = (text: string): string => {
  const words = text.trim().split(/\s+/);
  return words.length <= 26 ? text : `${words.slice(0, 14).join(' ')} […] ${words.slice(-8).join(' ')}`;
};

export function look(reader: Pick<ReaderTraits, 'patience'>, paragraphs: readonly StoryParagraph[], recent: readonly Pull[] = [], isKnown: (text: string) => boolean = () => false): { seen: SeenParagraph[]; skipped: Skipped[] } {
  const mood = recent.length ? recent.reduce((sum, pull) => sum + MOOD[pull], 0) / recent.length : 0;
  const bears = BEARS[reader.patience] * (1 + 0.4 * mood);
  const skipped: Skipped[] = [];
  let carried = 0;
  const seen = paragraphs.map(({ index, text }, at): SeenParagraph => {
    const words = countStoryWords(text);
    if (SPOKEN.test(text)) { carried = 0; return { index, text }; }
    carried = words < 25 ? carried * 0.5 : carried + words * (words < 60 ? 0.6 : 1) * (isKnown(text) ? 0.7 : 1);
    // Everybody reads how a scene starts and how it ends.
    if (carried <= bears || words < 45 || at === 0 || at === paragraphs.length - 1) return { index, text };
    carried *= 0.5;
    const last = skipped.at(-1);
    if (last && last.to === paragraphs[at - 1].index) last.to = index; else skipped.push({ from: index, to: index, text: '', by: 'eye' });
    return { index, text: landed(text), skimmed: true };
  });
  return { seen, skipped };
}
