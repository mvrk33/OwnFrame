// The line of waiting jobs, and one worker per ComfyUI.
import fs from 'node:fs';
import path from 'node:path';
import { settings, unloadAfter } from './config.js';
import { Comfy, Friendly, Offline, node } from './comfy.js';
import { improveGraph } from './detail.js';
import { log, OUTPUTS, sql, UPLOADS } from './db.js';
import { cancelled, live, send } from './events.js';
import { flows, isMedia } from './flows.js';
import { Stop } from './http.js';
import { refuse } from './safety.js';
import { releaseVoice, secondsOf, speak, voiceOver } from './voice.js';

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

// "Improve my words" and chat are answered between jobs. They are never stored.
const asks = [];
const BUSY = 'I am busy making something. Try this again when it is done.';
/** `graphOf(comfy, slot)` returns a graph that ends in `said`. Resolves to its words, or null when `gone` says that nobody is waiting any more. */
export function askHelper(graphOf, gone) {
  if (!workers.some((w) => w.online)) throw new Stop(503, 'ComfyUI is not open on the laptop.');
  if (asks.length > 4 || sql("SELECT count(*) c FROM jobs WHERE status='running'").get().c >= workers.length) throw new Stop(409, BUSY);
  return new Promise((yes, no) => {
    const ask = { graphOf, gone, yes, no };
    // A long job may have started just before, or ComfyUI may have closed: do not leave anyone waiting for that.
    setTimeout(() => { const i = asks.indexOf(ask); if (i >= 0) { asks.splice(i, 1); no(new Stop(409, BUSY)); } }, 30000).unref();
    asks.push(ask); poke();
  });
}
async function answer(comfy, slot, { graphOf, gone }) {
  await releaseVoice();
  const graph = await graphOf(comfy, slot); let close = unloadAfter(graph);
  try {
    const done = await comfy.execute({ graph, timeoutMs: 3 * 60000, isCancelled: gone, onProgress: () => {} });
    return { words: done && await comfy.lastText('said'), close };
  } catch (e) { if (close) await comfy.freeMemory().catch(() => {}); close = false; throw e; }
}
/** Copies an uploaded file to ComfyUI and returns its name there. */
export async function sendUpload(comfy, slot, name, id, video = false) {
  const up = sql('SELECT * FROM uploads WHERE id=?').get(id);
  if (!up) throw new Friendly('That file is no longer here. Pick it again?');
  return comfy.upload(`${slot}_${name}.${video ? 'mp4' : 'png'}`, fs.readFileSync(path.join(UPLOADS, `${up.id}.${up.ext}`)));
}
/** The graph behind "Improve my words". */
export const improving = (flow, params) => async (comfy, slot) => {
  const given = { ...params };
  for (const f of flow.fields.filter((x) => isMedia(x) && given[x.name])) given[f.name] = await sendUpload(comfy, slot, f.name, given[f.name], f.type === 'video');
  return improveGraph(flow.helper, given, node);
};

async function work(comfy, slot) {
  for (;;) {
    const ask = comfy.online && asks.shift();
    if (ask) {
      try {
        const { words, close } = ask.gone() ? { words: null } : await answer(comfy, slot, ask);
        ask.yes(words); if (close) await comfy.freeMemory(); // the person already has the answer
      } catch (e) { ask.no(e); }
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
  if (flow.engine === 'voice') return performVoice(comfy, slot, flow, params, job);
  await releaseVoice();
  for (const f of flow.fields.filter((x) => isMedia(x) && params[x.name])) params[f.name] = await sendUpload(comfy, slot, f.name, params[f.name], f.type === 'video');
  return paint(comfy, flow, flow.build(params, node), job);
}

/** Runs a graph for a job and saves what it made. `from` is how much of the progress bar was already used. */
async function paint(comfy, flow, graph, job, from = 0) {
  let last = 0; let lastStage;
  const files = await comfy.execute({
    graph, weights: flow.weights, timeoutMs: (flow.timeoutMin ?? 15) * 60000,
    isCancelled: () => cancelled.has(job.id),
    onProgress: (now) => {
      const p = { ...now, progress: from + now.progress * (1 - from) }; live.set(job.id, p);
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

const LATIN = /[a-z]{2,}/i;
/** Words into Telugu with ComfyUI if they are not yet, then the voice. A voice-over is finished by the voice service; a feature with
 *  its own `build` (a talking photo) gets the speech and goes on in ComfyUI. */
async function performVoice(comfy, slot, flow, params, job) {
  const isCancelled = () => cancelled.has(job.id);
  const stage = (progress, text) => { live.set(job.id, { progress, stage: text, step: null }); tell(job.id); };
  const media = flow.fields.find(isMedia); const up = sql('SELECT * FROM uploads WHERE id=?').get(params[media.name]);
  if (!up) throw new Friendly('That file is no longer here. Upload it again?');
  let text = params.prompt;
  if (LATIN.test(text)) {
    stage(0.05, 'Turning your words into Telugu'); await releaseVoice();
    try {
      if (!await comfy.execute({ graph: improveGraph(flow.helper, params, node), timeoutMs: 5 * 60000, isCancelled, onProgress: () => {} })) return null;
      text = await comfy.lastText('said');
    } finally { await comfy.freeMemory().catch(() => {}); } // also when it was stopped or failed
    if (!/[\u0c00-\u0c7f]/.test(text)) throw new Friendly('I could not turn that into Telugu. Try other words?');
    const no = refuse(text, 1); if (no) throw new Friendly(no); // what a model wrote is checked like what a person wrote
    sql('UPDATE jobs SET params=? WHERE id=?').run(JSON.stringify({ ...params, spoken: text }), job.id);
  }
  stage(0.35, 'Waking up the voice'); if (text === params.prompt) await comfy.freeMemory();
  if (isCancelled()) return null;
  const spec = { text, voice: params.voice, mood: params.mood, seed: params.seed, keepSound: params.sound === 'quiet' };
  if (flow.build) {
    const wav = await speak(spec, isCancelled); if (!wav) return null;
    const seconds = secondsOf(wav); if (seconds > flow.maxSpeech) throw new Friendly(`That takes ${Math.round(seconds)} seconds to say. The most is ${flow.maxSpeech}. Use fewer words.`);
    await releaseVoice(); if (isCancelled()) return null;
    const files = { [media.name]: await sendUpload(comfy, slot, media.name, up.id), speech: await comfy.upload(`${slot}_speech.wav`, wav), label: await comfy.upload('ai_label.png', fs.readFileSync(path.join(import.meta.dirname, 'ai-label.png'))) };
    return paint(comfy, flow, flow.build({ ...params, ...files, seconds: seconds + 0.4 }, node), job, 0.4);
  }
  const made = await voiceOver(spec, fs.readFileSync(path.join(UPLOADS, `${up.id}.${up.ext}`)), isCancelled);
  if (!made) return null;
  const file = `${job.id}_0.mp4`; fs.writeFileSync(path.join(OUTPUTS, file), made);
  return [{ file, type: 'video', preview: null }];
}

export function startWorkers() { workers.forEach((w, i) => work(w, i).catch((e) => { console.error('[worker]', e); process.exit(1); })); }
