// Everything the browser can ask for under /api/.
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { settings } from './config.js';
import { chatGraph, cleanMessages } from './chat.js';
import { Friendly, node } from './comfy.js';
import { loadRules, refuse } from './safety.js';
import { checkPassword, fails, hashPassword, isLocal, signIn, whoIs } from './auth.js';
import { log, OUTPUTS, setting, sql } from './db.js';
import { cancelled, listeners, live, send } from './events.js';
import { flowList, flows, isMedia } from './flows.js';
import { body, json, readJson, sendFile, Stop } from './http.js';
import { cleanParams } from './params.js';
import { askHelper, getJob, improving, poke, sendUpload, tell, tellQueue, view, workers } from './queue.js';
import { addUpload, dropUpload, removeJob } from './uploads.js';
import { voiceOnline } from './voice.js';

/** Asks the helper and turns its problems into messages for people. Null when they left the page. */
async function askFor(graphOf, res) {
  let words;
  try { words = await askHelper(graphOf, () => res.destroyed); } catch (e) {
    if (e instanceof Stop) throw e;
    if (!(e instanceof Friendly)) console.error('[helper]', e.message);
    throw new Stop(502, e instanceof Friendly ? e.message : 'That did not work. Try again?');
  }
  if (words === '') throw new Stop(502, 'That did not work. Try again?');
  return words;
}

export async function api(req, res, url) {
  const route = `${req.method} ${url.pathname}`;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const o = req.headers.origin;
    if (o && URL.parse(o)?.host !== req.headers.host) throw new Stop(403, 'That request came from another site.');
  }
  const me = whoIs(req);
  if (route === 'GET /api/hello') return json(res, { state: !setting('password') ? (isLocal(req) ? 'setup' : 'not-ready') : me ? 'in' : 'locked' });
  if (route === 'POST /api/setup') {
    if (setting('password')) throw new Stop(409, 'A password is already set.');
    if (!isLocal(req)) throw new Stop(403, 'Set the password on the laptop itself.');
    const { password } = await readJson(req);
    if (typeof password !== 'string' || password.length < 8 || password.length > 200) throw new Stop(400, 'Use at least 8 characters.');
    sql('INSERT INTO settings VALUES(?,?)').run('password', hashPassword(password));
    signIn(res); return json(res, { ok: true });
  }
  if (route === 'POST /api/login') {
    if (!setting('password')) throw new Stop(409, 'Set a password on the laptop first.');
    const ip = req.socket.remoteAddress; const f = fails.get(ip);
    if (f && f.n >= 8 && f.until > Date.now()) throw new Stop(429, 'Too many tries. Wait 10 minutes.');
    const { password } = await readJson(req);
    if (typeof password !== 'string' || password.length > 200 || !checkPassword(password)) {
      fails.set(ip, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + 600000 });
      throw new Stop(401, "That's not the password.");
    }
    fails.delete(ip); signIn(res); return json(res, { ok: true });
  }
  if (!me) throw new Stop(401, 'Please sign in.');
  const owner = me.owner;

  if (route === 'POST /api/logout') { sql('DELETE FROM sessions WHERE hash=?').run(me.hash); listeners.get(owner)?.forEach((r) => r.end()); return json(res, { ok: true }); }
  if (route === 'GET /api/flows') {
    const up = workers.find((w) => w.online);
    return json(res, {
      online: !!up, maxFiles: settings.filesAtOnce, uploadMB: settings.uploadMB,
      flows: await Promise.all(flowList.map(async ({ build, needs, weights, helper, ...f }) => {
        let missing = [];
        try { if (up) missing = await up.missing(needs); } catch { /* shown as available; the job will explain */ }
        if (f.engine === 'voice' && !(await voiceOnline())) missing = [...missing, 'voice'];
        return { ...f, helper: helper && { label: helper.label ?? 'Improve my words' }, missing };
      })),
    });
  }
  if (route === 'GET /api/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    res.write('retry: 2000\n\n');
    if (!listeners.has(owner)) listeners.set(owner, new Set());
    listeners.get(owner).add(res);
    const beat = setInterval(() => res.write(': hi\n\n'), 20000);
    req.on('close', () => { clearInterval(beat); const s = listeners.get(owner); s?.delete(res); if (!s?.size) listeners.delete(owner); });
    return undefined;
  }
  if (route === 'POST /api/uploads') return json(res, { id: addUpload(owner, await body(req, settings.uploadMB * 1024 * 1024)) });
  if (route === 'POST /api/improve') {
    const { flow: id, params } = await readJson(req); const flow = flows.get(id);
    if (!flow?.helper) throw new Stop(400, 'I do not know that feature.');
    const clean = cleanParams(flow, params, owner); const media = flow.fields.filter(isMedia).map((f) => clean[f.name]).filter(Boolean);
    try {
      loadRules(settings.rules); const no = refuse(clean.prompt, media.length); if (no) throw new Stop(422, no);
      const words = await askFor(improving(flow, clean), res); if (words === null) return undefined; // they left the page
      const bad = refuse(words, media.length); if (bad) throw new Stop(422, bad); // the helper's own words are checked too
      log(owner, id, 'improved'); return json(res, { words: words.slice(0, flow.fields.find((f) => f.name === 'prompt').max) });
    } finally { media.forEach(dropUpload); }
  }
  if (route === 'POST /api/chat') {
    const { messages, image } = await readJson(req); const list = cleanMessages(messages); const photo = image && sql("SELECT id FROM uploads WHERE id=? AND owner=? AND ext!='mp4'").get(String(image), owner)?.id;
    if (image && !photo) throw new Stop(400, 'That photo is no longer here. Pick it again?');
    try {
      loadRules(settings.rules); const no = refuse(list.filter((m) => m.me).map((m) => m.text).join('\n'), photo ? 1 : 0); if (no) throw new Stop(422, no);
      const text = await askFor(async (comfy, slot) => chatGraph(list, photo && await sendUpload(comfy, slot, 'chat', photo), node), res); if (text === null) return undefined;
      const bad = refuse(text, photo ? 1 : 0); if (bad) throw new Stop(422, bad);
      log(owner, 'chat', 'done'); return json(res, { text });
    } finally { dropUpload(photo); }
  }
  if (route === 'GET /api/jobs') {
    return json(res, { jobs: sql('SELECT * FROM jobs WHERE owner=? ORDER BY created').all(owner).map(view) });
  }
  if (route === 'POST /api/jobs') {
    const { flow: id, params } = await readJson(req);
    const flow = flows.get(id);
    if (!flow) throw new Stop(400, 'I do not know that feature.');
    if (sql("SELECT count(*) c FROM jobs WHERE owner=? AND status IN ('queued','running')").get(owner).c >= settings.filesAtOnce) throw new Stop(429, `You have ${settings.filesAtOnce} on the go already. Let some finish first.`);
    const clean = cleanParams(flow, params, owner);
    // "Leave out" text is a list of things to avoid, so only the main prompts are checked.
    const words = flow.fields.filter((f) => f.type === 'text' && f.name !== 'avoid').map((f) => clean[f.name]).join(' ');
    loadRules(settings.rules);
    const no = refuse(words, flow.fields.filter((f) => isMedia(f) && clean[f.name]).length);
    if (no) { flow.fields.filter(isMedia).forEach((f) => dropUpload(clean[f.name])); log(owner, id, 'refused'); throw new Stop(422, no); }
    // Strictly increasing times keep the queue order and paging exact.
    const created = Math.max(Date.now(), (sql('SELECT max(created) m FROM jobs').get().m ?? 0) + 1);
    const job = randomUUID();
    sql("INSERT INTO jobs(id,owner,flow,kind,params,status,created) VALUES(?,?,?,?,?,'queued',?)").run(job, owner, id, flow.kind ?? 'image', JSON.stringify(clean), created);
    log(owner, id, 'queued'); poke();
    return json(res, { job: view(getJob(job)) }, 201);
  }

  const m = /^\/api\/jobs\/([\w-]{36})(?:\/(cancel|collected|out)(?:\/(\w+))?)?$/.exec(url.pathname);
  if (m) {
    const job = getJob(m[1]);
    if (!job || job.owner !== owner) throw new Stop(404, 'Not found.');
    const [, , what, arg] = m; const active = job.status === 'queued' || job.status === 'running';
    if (req.method === 'GET' && !what) return json(res, { job: view(job) });
    if (req.method === 'POST' && what === 'collected') {
      if (active) throw new Stop(409, 'It is not finished yet.');
      removeJob(job); send(owner, { gone: job.id }); return json(res, { ok: true });
    }
    if (req.method === 'POST' && what === 'cancel') {
      if (job.status === 'queued') {
        sql("UPDATE jobs SET status='cancelled', finished=? WHERE id=?").run(Date.now(), job.id);
        live.delete(job.id); log(owner, job.flow, 'cancelled'); tell(job.id); tellQueue();
      } else if (job.status === 'running') cancelled.add(job.id);
      return json(res, { ok: true });
    }
    const out = JSON.parse(job.outputs)[Number(arg)];
    if (what === 'out' && req.method !== 'POST' && out) return sendFile(req, res, path.join(OUTPUTS, url.searchParams.has('small') && out.preview ? out.preview : out.file), { cacheControl: 'no-store' });
  }
  throw new Stop(404, 'Not found.');
}
