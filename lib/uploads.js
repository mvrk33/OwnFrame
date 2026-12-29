// Uploaded files, and clearing away what is no longer needed.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { settings } from './config.js';
import { OUTPUTS, sql, UPLOADS } from './db.js';
import { flows, isMedia } from './flows.js';
import { Stop } from './http.js';

const HOUR = 3600000;
/** Once at the start, then every hour. */
export function startTidying() { tidy(); setInterval(tidy, HOUR).unref(); }
const rm = (d, f) => fs.rmSync(path.join(d, f), { force: true });
export function dropUpload(id) {
  const u = id && sql('SELECT * FROM uploads WHERE id=?').get(id);
  if (u) { rm(UPLOADS, `${u.id}.${u.ext}`); sql('DELETE FROM uploads WHERE id=?').run(u.id); }
}
export function removeJob(j) {
  JSON.parse(j.outputs).forEach((o) => { rm(OUTPUTS, o.file); if (o.preview) rm(OUTPUTS, o.preview); });
  (flows.get(j.flow)?.fields ?? []).filter(isMedia).forEach((f) => dropUpload(JSON.parse(j.params)[f.name]));
  sql('DELETE FROM jobs WHERE id=?').run(j.id);
}
function tidy() {
  const now = Date.now();
  sql('SELECT * FROM jobs WHERE finished IS NOT NULL AND finished<?').all(now - settings.keepHours * HOUR).forEach(removeJob);
  const used = new Set(sql('SELECT params FROM jobs').all().flatMap((r) => Object.values(JSON.parse(r.params))));
  sql('SELECT * FROM uploads WHERE created<?').all(now - HOUR).filter((u) => !used.has(u.id)).forEach((u) => dropUpload(u.id));
  sql('DELETE FROM sessions WHERE seen<?').run(now - 60 * 24 * HOUR);
  sql('DELETE FROM usage WHERE at<?').run(now - 90 * 24 * HOUR);
}

const sniff = (b) => (b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ? 'png' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'jpg'
  : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : b.toString('latin1', 4, 8) === 'ftyp' && !/^(hei|hev|mif|msf|avi)/.test(b.toString('latin1', 8, 12)) ? 'mp4' : null); // iPhone HEIC and AVIF photos look like videos at first
export function addUpload(owner, bytes) {
  const ext = sniff(bytes);
  if (!ext) throw new Stop(415, 'Please choose a JPG, PNG or WebP photo, or an MP4 video.');
  const id = randomUUID();
  fs.writeFileSync(path.join(UPLOADS, `${id}.${ext}`), bytes);
  sql('INSERT INTO uploads VALUES(?,?,?,?)').run(id, owner, ext, Date.now());
  return id;
}
