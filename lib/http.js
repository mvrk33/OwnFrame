// Small helpers for answering web requests.
import fs from 'node:fs';
import path from 'node:path';

export class Stop extends Error { constructor(code, msg) { super(msg); this.code = code; } }
export const json = (res, data, code = 200) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(data)); };
export async function body(req, limit) {
  if (Number(req.headers['content-length']) > limit) throw new Stop(413, 'That file is too big.');
  const parts = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > limit) throw new Stop(413, 'That file is too big.'); parts.push(c); }
  return Buffer.concat(parts);
}
export async function readJson(req) {
  try { const v = JSON.parse(await body(req, 100000)); if (v && typeof v === 'object') return v; } catch (e) { if (e instanceof Stop) throw e; }
  throw new Stop(400, 'That request made no sense.');
}
const MIME = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8', svg: 'image/svg+xml', webmanifest: 'application/manifest+json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm' };

export function sendFile(req, res, file, { cacheControl } = {}) {
  let st;
  try { st = fs.statSync(file); } catch { throw new Stop(404, 'Not found.'); }
  const ext = path.extname(file).slice(1);
  const etag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`;
  const head = { 'content-type': MIME[ext] ?? 'application/octet-stream', 'cache-control': cacheControl ?? 'no-cache', etag, 'accept-ranges': 'bytes' };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, head); return res.end(); }
  let start = 0; let end = st.size - 1; let code = 200;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (m && (m[1] || m[2])) { // phones ask for videos in pieces
    if (m[1]) { start = Number(m[1]); if (m[2]) end = Math.min(end, Number(m[2])); } else start = Math.max(0, st.size - Number(m[2]));
    if (start > end) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); }
    code = 206; head['content-range'] = `bytes ${start}-${end}/${st.size}`;
  }
  head['content-length'] = end - start + 1;
  res.writeHead(code, head);
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
}
