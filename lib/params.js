// Checks what someone filled in against the fields of a feature.
import { randomInt } from 'node:crypto';
import { sql } from './db.js';
import { isMedia } from './flows.js';
import { Stop } from './http.js';

export function cleanParams(flow, given, owner) {
  const out = {};
  for (const f of flow.fields) {
    let v = given?.[f.name];
    if (isMedia(f)) {
      const up = v && sql('SELECT ext FROM uploads WHERE id=? AND owner=?').get(String(v), owner);
      if (v && (!up || (up.ext === 'mp4') !== (f.type === 'video'))) throw new Stop(400, `That ${f.type === 'video' ? 'video' : 'photo'} is no longer here. Pick it again?`);
      if (!v && f.required) throw new Stop(400, f.type === 'video' ? 'Pick a video first.' : 'Pick a photo first.');
      if (v) out[f.name] = String(v);
    } else if (f.type === 'text') {
      v = typeof v === 'string' ? v.trim() : f.default ?? '';
      if (!v && f.required) throw new Stop(400, 'Tell me what you want first.');
      if (v.length > (f.max ?? 1000)) throw new Stop(400, 'That text is too long.');
      out[f.name] = v;
    } else if (f.type === 'choice') {
      v = v ?? f.default;
      if (!f.options.some((o) => o.value === v)) throw new Stop(400, `Pick an option for ${f.label}.`);
      out[f.name] = v;
    } else if (f.type === 'confirm') {
      if (f.required && v !== true) throw new Stop(400, f.why);
      out[f.name] = v === true;
    } else if (f.type === 'seed') {
      out[f.name] = v === undefined || v === null || v === '' ? randomInt(2 ** 47) : Number(v);
      if (!Number.isSafeInteger(out[f.name]) || out[f.name] < 0) throw new Stop(400, 'The seed must be a whole number.');
    }
  }
  return out;
}
