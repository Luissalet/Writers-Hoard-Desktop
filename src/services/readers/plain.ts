// Whether a reader's line reads as written by a machine, by the family's own
// signs. The lists it needs are heavy: they load when somebody reads.
import { loadProse } from '@/services/prose/shared';

/** A lone inflated word is how people talk too: only what gives a machine away counts. Nobody stops reading because the lists do not load. */
export async function plainCheck(): Promise<(text: string) => boolean> {
  const loaded = await Promise.race([loadProse().catch(() => null), new Promise<null>((done) => { setTimeout(() => done(null), 8_000); })]);
  return loaded ? (text) => loaded.check(text, { genre: 'general' }).findings.some(({ grade }) => grade !== 'note') : () => false;
}
