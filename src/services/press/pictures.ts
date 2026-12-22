// Whether the pictures of a book have the points a printer needs at the size they are printed.
import type { BookInfo, PressBook, ProofFinding } from '@/engines/writings/press/types';
import { pictureKey } from './settings';

const sizes = new Map<string, Promise<[number, number] | null>>();
/** Points of a picture, read once. Drawings made of lines have none and print at any size. */
function sizeOf(src: string): Promise<[number, number] | null> {
  const key = pictureKey(src);
  if (!sizes.has(key)) sizes.set(key, (async () => {
    if (/^data:image\/svg/i.test(src)) return null;
    const image = new Image();
    image.src = src;
    try { await image.decode(); } catch { return null; }
    return [image.naturalWidth, image.naturalHeight];
  })());
  return sizes.get(key)!;
}

/** Fewer than 200 points to the inch show; fewer than 120 should not be printed. */
export async function pictureProofs(book: PressBook, info: BookInfo): Promise<ProofFinding[]> {
  const { width, height, measure } = info.geometry, pages = new Map(info.places.map(([id, , page]) => [id, page])), out: ProofFinding[] = [];
  for (const chapter of book.chapters) {
    const shown = [...(chapter.image ? [{ id: chapter.id, src: chapter.image.src, fit: chapter.kind === 'map' ? chapter.spread ? 'across' : 'width' : 'top', part: 1, alt: chapter.image.alt }] : []),
      ...chapter.blocks.flatMap(b => b.t === 'image' && b.src ? [{ id: b.id ?? '', src: b.src, fit: b.fit ?? 'width', part: b.width ?? 1, alt: b.alt }] : [])];
    for (const picture of shown) {
      const size = await sizeOf(picture.src);
      if (!size) continue;
      const [w, h] = size;
      // A picture that fills a page is as large as the side that has to grow most.
      const printed = picture.fit === 'top' ? width : picture.fit === 'page' ? Math.max(width, height * w / h) : picture.fit === 'spread' ? Math.max(width * 2, height * w / h) : picture.fit === 'across' ? width * 1.7 : measure * picture.part;
      const points = Math.round(w / (printed / 72));
      if (points < 200) out.push({ kind: 'picture', weight: points < 120 ? 3 : 2, block: picture.id, ...(pages.has(picture.id) ? { page: pages.get(picture.id) } : {}), text: picture.alt ?? '', count: points });
    }
  }
  return out;
}
