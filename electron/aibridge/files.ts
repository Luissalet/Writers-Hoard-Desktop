// Files other apps hand over by path. The renderer cannot read the disk, so the
// bytes are read here and take the place of `path` in the call.

import { promises as fs } from 'node:fs';
import path from 'node:path';

const MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif' };
const MAX_IMAGE = 40 * 1024 * 1024, MAX_DOCUMENT = 64 * 1024 * 1024;
type Shape = 'image' | 'document' | 'portrait';
const TOOLS: Record<string, Shape> = { wh_receive_image: 'image', wh_receive_card: 'portrait', wh_receive_document: 'document' };

export async function withFileBytes(tool: string, args: Record<string, unknown>): Promise<{ args: Record<string, unknown> } | { error: string }> {
  const shape = TOOLS[tool];
  if (!shape || args.path === undefined || args.path === '') return { args };
  if (typeof args.path !== 'string' || !path.isAbsolute(args.path)) return { error: '"path" must be an absolute path.' };
  const full = path.normalize(args.path), extension = path.extname(full).toLowerCase();
  const { path: _path, ...rest } = args;
  void _path;
  try {
    const info = await fs.stat(full);
    if (!info.isFile()) return { error: `"${full}" is not a file.` };
    if (info.size > (shape === 'document' ? MAX_DOCUMENT : MAX_IMAGE)) return { error: `"${path.basename(full)}" is too large.` };
    if (shape === 'document') return { args: { ...rest, name: typeof rest.name === 'string' && rest.name.trim() ? rest.name : path.basename(full), dataBase64: (await fs.readFile(full)).toString('base64') } };
    const mime = MIME[extension];
    if (!mime) return { error: 'Pictures are read as PNG, JPEG, WebP, GIF or AVIF.' };
    return { args: { ...rest, ...(shape === 'image' && !rest.name ? { name: path.basename(full, extension) } : {}), dataUrl: `data:${mime};base64,${(await fs.readFile(full)).toString('base64')}` } };
  } catch { return { error: `"${full}" could not be read.` }; }
}
