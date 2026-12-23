// @ts-nocheck
import { tgFile } from './env.js';
const sniff = (b, m) => (b[0] === 0x25 && b[1] === 0x50 ? 'application/pdf' : b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0x52 && b[8] === 0x57 ? 'image/webp' : b[0] === 0x47 && b[1] === 0x49 ? 'image/gif' : m || 'application/octet-stream');
const CACHE = new Map();
export async function loadFile(f) {
  if (!f) return null; if (CACHE.has(f.file_id)) return CACHE.get(f.file_id);
  const bytes = await tgFile(f), mime = sniff(bytes, f.mime), o = { bytes, mime, name: f.name || (/pdf/.test(mime) ? 'document.pdf' : 'photo.' + (mime.split('/')[1] || 'jpg').replace('jpeg', 'jpg')) };
  CACHE.set(f.file_id, o); if (CACHE.size > 12) CACHE.delete(CACHE.keys().next().value); return o;
}
/* the file of a message: a document or the photo in the best size that the reader takes */
export function fileOf(m) {
  if (m.document) return { file_id: m.document.file_id, name: m.document.file_name || '', mime: m.document.mime_type || '', size: m.document.file_size || 0, ...(m.document._b64 ? { _b64: m.document._b64 } : {}) };
  if (m.photo?.length) { const p = [...m.photo].sort((a, b) => (b.file_size || b.width * b.height) - (a.file_size || a.width * a.height)).find((x) => (x.file_size || 0) < 4.5e6) || m.photo[0]; return { file_id: p.file_id, photo: true, name: '', mime: 'image/jpeg', size: p.file_size || 0, ...(p._b64 ? { _b64: p._b64 } : {}) }; }
  return null;
}
