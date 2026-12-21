// Whether two short texts are about the same thing, by the words that carry them.
import { stemWord } from '@/engines/writings/continuity/knowledge';
import { foldName } from './names';

const EMPTY = new Set((
  'algo alguien alguna alguno ahora antes aqui asi aunque cada casi como cosa creo cuando cual dice dijo desde despues donde entre era eran esa ese eso esta este esto estan fue ha habia hace hacer han hasta hay igual luego mas mismo misma mientras mucho muy nada ni nadie otra otro para parece pero poco por porque pues puede que quien quiere sabe saber se sea segun seguro ser si sido siempre sin sobre solo son su sus tambien tan tanto tener tiene toda todo tras una uno unos vez voy ya ' +
  'about after again all also and any anybody are because been before but can could did does going gone has have her him his how into its just know like maybe more much not nothing now one only other over really said same she should some somebody something still that the their them then there these they thing think this those through too very was were what when where which who why will with would yet you your'
).split(' '));

export function topicOf(text: string): Set<string> {
  const out = new Set<string>();
  for (const word of foldName(text).match(/\p{L}{4,}|\p{N}{3,}/gu) ?? []) if (!EMPTY.has(word)) out.add(stemWord(word));
  return out;
}

/** 0..1, shared words over the shorter of the two. */
export function overlap(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  const least = Math.min(a.size, b.size);
  if (!least) return 0;
  let shared = 0;
  for (const word of a) if (b.has(word)) shared++;
  return shared / least;
}
export function sharedWords(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let shared = 0;
  for (const word of a) if (b.has(word)) shared++;
  return shared;
}
