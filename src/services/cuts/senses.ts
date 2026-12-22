// The sense of a passage, as numbers. The family has one encoder, in Mopple,
// and it is asked through the Hub: nothing is loaded here and nothing leaves the
// machine. When it does not answer the drawer works by words, and it is asked
// again later and later, not again and again.

import { callFamily } from '@/services/familyBridge/client';
import { cutsWorker } from './client';
import { small } from './recall';
import { cutsDb, type VectorRow } from './store';

const BATCH = 16, WAITS = [10 * 60_000, 60 * 60_000, 6 * 60 * 60_000];
let refusals = 0, notBefore = 0, running = false;

interface Embedded { model: string; vectors: number[][] }
async function encode(texts: string[], kind: 'document' | 'query', timeoutS: number): Promise<Embedded | null> {
  if (Date.now() < notBefore) return null;
  const answer = await callFamily('mopple', 'embed_texts', { texts, kind, normalize: true }, { timeoutS });
  const data = answer.ok ? answer.result as { model?: string; vectors?: number[][]; result?: { model?: string; vectors?: number[][] } } : null, found = data?.vectors ? data : data?.result;
  if (!found?.vectors || found.vectors.length !== texts.length || !found.vectors.every(vector => Array.isArray(vector) && vector.length > 8)) {
    notBefore = Date.now() + WAITS[Math.min(refusals, WAITS.length - 1)]; refusals += 1;
    return null;
  }
  refusals = 0;
  return { model: String(found.model ?? ''), vectors: found.vectors };
}

export async function senseOf(text: string): Promise<{ model: string; vector: Int8Array } | null> {
  const got = await encode([text.slice(0, 2000)], 'query', 8).catch(() => null);
  return got ? { model: got.model, vector: small(got.vectors[0]) } : null;
}

/** Give a sense to the passages that have none, a few at a time. */
export async function learnSenses(projectId: string, most = 400): Promise<number> {
  if (running || Date.now() < notBefore) return 0;
  running = true;
  let done = 0;
  try {
    const db = cutsDb();
    const have = new Set((await db.vectors.where('projectId').equals(projectId).primaryKeys()).map(key => key[1]));
    const wanted = (await db.cuts.where('projectId').equals(projectId).filter(cut => !have.has(cut.id) && !cut.dropped).toArray()).slice(0, most);
    for (let i = 0; i < wanted.length; i += BATCH) {
      const part = wanted.slice(i, i + BATCH), got = await encode(part.map(cut => cut.paragraphs.map(paragraph => paragraph.t).join('\n').slice(0, 2000)), 'document', 60);
      if (!got) break;
      const first = await db.vectors.where('projectId').equals(projectId).first();
      // Another encoder speaks another language: what was learnt with the old one is of no use.
      if (first && first.model !== got.model) { await db.vectors.where('projectId').equals(projectId).delete(); await cutsWorker.forget(); }
      const rows: VectorRow[] = part.map((cut, index) => ({ id: cut.id, projectId, model: got.model, v: small(got.vectors[index]) }));
      await db.vectors.bulkPut(rows);
      await cutsWorker.renew(projectId, rows.map(row => row.id));
      done += rows.length;
    }
  } finally { running = false; }
  return done;
}
