import { epubFiles } from '@/engines/writings/press/epub';
import { buildBook, type PressManuscript } from './book';

/** The manuscript, with its book settings, as an EPUB 3 file. */
export async function buildEpub(manuscript: PressManuscript, modified = new Date()): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip(), project = manuscript.project;
  for (const file of epubFiles(buildBook(manuscript), { identifier: `urn:writers-hoard:${encodeURIComponent(project.id)}`, modified, description: project.blurb?.trim() || undefined })) zip.file(file.path, file.data, { compression: file.store ? 'STORE' : 'DEFLATE' });
  return zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
}
