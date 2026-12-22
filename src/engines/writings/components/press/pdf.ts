import type { PDFDocumentProxy } from 'pdfjs-dist';

/** The pages just set, ready to be drawn. The caller destroys it when a newer one takes its place. */
export async function openPages(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const [{ getDocument, GlobalWorkerOptions }, workerModule] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  if (typeof workerModule.default === 'string') GlobalWorkerOptions.workerSrc = workerModule.default;
  // pdf.js keeps the buffer it is given.
  return getDocument({ data: bytes.slice(), disableFontFace: false }).promise;
}

const drawing = new WeakMap<HTMLCanvasElement, { cancel: () => void }>();
/** Draw a page into a canvas at `width` CSS pixels. A newer drawing of the same canvas replaces this one; the old picture stays until the new one is whole. */
export async function drawPage(pdf: PDFDocumentProxy, number: number, canvas: HTMLCanvasElement, width: number): Promise<void> {
  drawing.get(canvas)?.cancel();
  let cancelled = false;
  const own: { task?: { cancel: () => void } } = {};
  drawing.set(canvas, { cancel: () => { cancelled = true; own.task?.cancel(); } });
  const page = await pdf.getPage(number);
  if (cancelled) return;
  const density = Math.min(3, window.devicePixelRatio || 1), base = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: width / base.width * density });
  const sheet = document.createElement('canvas');
  sheet.width = Math.round(viewport.width); sheet.height = Math.round(viewport.height);
  const render = page.render({ canvas: sheet, viewport, background: '#ffffff' });
  own.task = render;
  try { await render.promise; } catch { return; }
  if (cancelled) return;
  canvas.width = sheet.width; canvas.height = sheet.height;
  canvas.getContext('2d')?.drawImage(sheet, 0, 0);
}
