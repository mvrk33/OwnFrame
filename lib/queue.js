// The line of waiting jobs, and one worker per ComfyUI.
import fs from 'node:fs';
import path from 'node:path';
import { settings } from './config.js';
import { Comfy, Friendly, Offline, node } from './comfy.js';
import { improveGraph } from './detail.js';
import { log, OUTPUTS, sql, UPLOADS } from './db.js';
import { cancelled, live, send } from './events.js';
import { flows, isMedia } from './flows.js';
import { Stop } from './http.js';

function usual(flow) {
  const t = sql("SELECT ms FROM usage WHERE flow=? AND event='done' ORDER BY at DESC LIMIT 9").all(flow).map((r) => r.ms).sort((a, b) => a - b);
  return t.length ? t[t.length >> 1] : null;
}
export function view(j) {
  const l = live.get(j.id);
  return {
    id: j.id, flow: j.flow, kind: j.kind, params: JSON.parse(j.params), status: j.status, error: j.error,
    created: j.created, started: j.started, finished: j.finished, now: Date.now(),
    outputs: JSON.parse(j.outputs).map((o, n) => ({ n, type: o.type, preview: !!o.preview })),
    ...(j.status === 'queued' ? { ahead: sql("SELECT count(*) c FROM jobs WHERE status='running' OR (status='queued' AND created<?)").get(j.created).c, stage: l?.stage ?? null } : {}),
    ...(j.status === 'running' ? { progress: 0, stage: 'Getting ready', ...l, usual: usual(j.flow) } : {}),
  };
}
export const getJob = (id) => sql('SELECT * FROM jobs WHERE id=?').get(id);
export const tell = (id) => { const j = getJob(id); if (j) send(j.owner, { job: view(j) }); };
export const tellQueue = () => sql("SELECT id FROM jobs WHERE status='queued'").all().forEach((j) => tell(j.id));

// ---------- workers: one per ComfyUI ----------
const EXT = { png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image', mp4: 'video', webm: 'video' };
export const workers = settings.comfy.map((u) => new Comfy(u));
let wake = [];
export const poke = () => { wake.forEach((f) => f()); wake = []; };
const rest = (ms) => new Promise((r) => { const t = setTimeout(r, ms); wake.push(() => { clearTimeout(t); r(); }); });
const setStage = (id, s) => { if (live.get(id)?.stage !== s) { live.set(id, { stage: s }); tell(id); } };

// "Improve my words" requests are answered between jobs. They are never stored.
const asks = [];
const BUSY = 'I am busy making something. Try this when it is done, or leave "Add detail to my words" on.';
/** Resolves to the better words, or null when `gone` says that nobody is waiting any more. */
export function askHelper(flow, params, gone) {
  if (!workers.some((w) => w.online)) throw new Stop(503, 'ComfyUI is not open on the laptop.');
  if (asks.length > 4 || sql("SELECT count(*) c FROM jobs WHERE status='running'").get().c >= workers.length) throw new Stop(409, BUSY);
  return new Promise((yes, no) => {
    const ask = { flow, params, gone, yes, no };
    // A long job may have started just before, or ComfyUI may have closed: do not leave anyone waiting for that.
    setTimeout(() => { const i = asks.indexOf(ask); if (i >= 0) { asks.splice(i, 1); no(new Stop(409, BUSY)); } }, 30000).unref();
    asks.push(ask); poke();
  });
}
async function improve(comfy, slot, { flow, params, gone }) {
  const given = { ...params };
  for (const { name: field, type } of flow.fields.filter((x) => isMedia(x) && given[x.name])) {
    const up = sql('SELECT * FROM uploads WHERE id=?').get(given[field]);
    if (!up) throw new Friendly('That file is no longer here. Pick it again?');
    given[field] = await comfy.upload(`${slot}_${field}.${type === 'video' ? 'mp4' : 'png'}`, fs.readFileSync(path.join(UPLOADS, `${up.id}.${up.ext}`)));
  }
  const done = await comfy.execute({ graph: improveGraph(flow.helper, given, node), timeoutMs: 3 * 60000, isCancelled: gone, onProgress: () => {} });
  return done && comfy.lastText('said');
}

async function work(comfy, slot) {
  for (;;) {
    const ask = comfy.online && asks.shift();
    if (ask) {
      try { ask.yes(ask.gone() ? null : await improve(comfy, slot, ask)); } catch (e) { ask.no(e); }
      await comfy.forget(); continue;
    }
    const next = sql("SELECT * FROM jobs WHERE status='queued' ORDER BY created LIMIT 1").get();
    if (!next) { await rest(5000); continue; }
    if (!comfy.online) { setStage(next.id, 'Waiting for ComfyUI to open'); await rest(2000); continue; }
    sql("UPDATE jobs SET status='running', started=? WHERE id=?").run(Date.now(), next.id);
    live.delete(next.id); tell(next.id); tellQueue();
    let status = 'done'; let error = null; let outputs = [];
    try { outputs = await perform(comfy, slot, next); if (!outputs) { status = 'cancelled'; outputs = []; } } catch (e) {
      if (e instanceof Offline) {
        sql("UPDATE jobs SET status='queued', started=NULL WHERE id=?").run(next.id);
        setStage(next.id, 'Waiting for ComfyUI to open'); await rest(2000); continue;
      }
      if (!(e instanceof Friendly)) console.error(`[job ${next.id}]`, e.message);
      status = 'failed'; error = e instanceof Friendly ? e.message : 'Something went wrong. Try again?';
    }
    await comfy.forget();
    live.delete(next.id); cancelled.delete(next.id);
    if (getJob(next.id)) {
      const end = Date.now();
      sql('UPDATE jobs SET status=?, error=?, outputs=?, finished=? WHERE id=?').run(status, error, JSON.stringify(outputs), end, next.id);
      log(next.owner, next.flow, status, end - getJob(next.id).started); tell(next.id);
    }
    tellQueue();
  }
}

async function perform(comfy, slot, job) {
  const flow = flows.get(job.flow);
  if (!flow) throw new Friendly('This feature is no longer available.');
  const params = JSON.parse(job.params);
  for (const f of flow.fields.filter((x) => isMedia(x) && params[x.name])) {
    const up = sql('SELECT * FROM uploads WHERE id=?').get(params[f.name]);
    if (!up) throw new Friendly('That photo is no longer here. Upload it again?');
    params[f.name] = await comfy.upload(`${slot}_${f.name}.${f.type === 'video' ? 'mp4' : 'png'}`, fs.readFileSync(path.join(UPLOADS, `${up.id}.${up.ext}`)));
  }
  let last = 0; let lastStage;
  const files = await comfy.execute({
    graph: flow.build(params, node), weights: flow.weights, timeoutMs: (flow.timeoutMin ?? 15) * 60000,
    isCancelled: () => cancelled.has(job.id),
    onProgress: (p) => {
      live.set(job.id, p);
      if (Date.now() - last > 150 || p.stage !== lastStage) { last = Date.now(); lastStage = p.stage; tell(job.id); }
    },
  });
  if (!files) return null;
  const saved = [];
  for (const f of files) {
    const ext = path.extname(f.filename).slice(1).toLowerCase(); const type = EXT[ext];
    if (!type) continue;
    const base = `${job.id}_${saved.length}`;
    fs.writeFileSync(path.join(OUTPUTS, `${base}.${ext}`), await comfy.download(f));
    let preview = null;
    if (type === 'image' && ext !== 'gif') {
      try { fs.writeFileSync(path.join(OUTPUTS, `${base}.preview.webp`), await comfy.download(f, true)); preview = `${base}.preview.webp`; } catch { /* full image is used instead */ }
    }
    saved.push({ file: `${base}.${ext}`, type, preview });
  }
  if (!saved.length) throw new Friendly('It finished but made no picture. Try again?');
  return saved;
}

export function startWorkers() { workers.forEach((w, i) => work(w, i).catch((e) => { console.error('[worker]', e); process.exit(1); })); }
