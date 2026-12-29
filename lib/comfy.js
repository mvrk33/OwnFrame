// Talks to one ComfyUI. Add more ComfyUI addresses in the config to run jobs in parallel.
import { randomUUID } from 'node:crypto';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const node = (class_type, inputs) => ({ class_type, inputs });
export class Friendly extends Error {}
export class Offline extends Error {}

const STAGES = [
  [/Loader/i, 'Waking up the model'],
  [/LoadVideo|Video Slice|GetVideoComponents|Bernini/i, 'Looking at your video'],
  [/FrameInterpolate|RelayVSR/i, 'Smoothing and sharpening'],
  [/LoadImage|ImageScale|SeedVR2|GetImageSize|VAEEncode/i, 'Looking at your photo'],
  [/TextGenerate/i, 'Adding detail to your words'],
  [/TextEncode|Conditioning|Reference/i, 'Reading your words'],
  [/Sampler(?!Select)/i, 'Painting'],
  [/VAEDecode|VSRDecode/i, 'Adding the finishing touches'],
  [/Save|Preview|CreateVideo|Concatenate/i, 'Wrapping it up'],
];
const weightOf = (cls) => (/Sampler(?!Select)/.test(cls) ? 40 : /UNETLoader|CheckpointLoader|CLIPLoader|TextEncode|TextGenerate|VAEDecode/.test(cls) ? 5 : 1);

export class Comfy {
  constructor(url) {
    this.url = url.replace(/\/$/, '');
    this.clientId = randomUUID();
    this.online = false;
    this.run = null;
    this.catalog = new Map();
    this.listen();
  }

  listen() {
    let ws;
    const again = () => { this.online = false; setTimeout(() => this.listen(), 3000).unref(); };
    try { ws = new WebSocket(`${this.url.replace(/^http/, 'ws')}/ws?clientId=${this.clientId}`); } catch { return again(); }
    ws.onopen = () => { this.online = true; this.catalog.clear(); };
    ws.onclose = again;
    ws.onerror = () => {};
    ws.onmessage = (e) => {
      if (typeof e.data !== 'string') return;
      try { this.hear(JSON.parse(e.data)); } catch { /* not for us */ }
    };
  }

  hear({ type, data }) {
    const r = this.run;
    if (!r || !data || data.prompt_id !== r.pid) return;
    if (type === 'execution_cached') data.nodes.forEach((id) => r.done.add(id));
    else if (type === 'executing') {
      if (r.current) r.done.add(r.current);
      r.current = data.node; r.fraction = 0; r.step = null;
      if (!data.node) r.ended = true;
    } else if (type === 'progress') {
      if (data.node && data.node !== r.current) { if (r.current) r.done.add(r.current); r.current = data.node; }
      r.fraction = data.max ? data.value / data.max : 0;
      r.step = data.max > 1 ? [data.value, data.max] : null;
    } else if (type === 'execution_success' || type === 'execution_error' || type === 'execution_interrupted') r.ended = true;
    this.report();
  }

  report() {
    const r = this.run;
    if (!r) return;
    let total = 0; let have = 0;
    for (const [id, n] of Object.entries(r.graph)) {
      const w = r.weights?.[n.class_type] ?? weightOf(n.class_type);
      total += w;
      if (r.done.has(id)) have += w; else if (id === r.current) have += w * r.fraction;
    }
    const cls = r.graph[r.current]?.class_type ?? '';
    const painting = /Sampler(?!Select)/.test(cls);
    r.best = Math.max(r.best, Math.min(0.99, have / total));
    r.onProgress({ progress: r.best, stage: STAGES.find(([re]) => re.test(cls))?.[1] ?? 'Getting ready', step: painting ? r.step : null });
  }

  async call(path, body, type = 'application/json') {
    let res;
    try {
      res = await fetch(this.url + path, body === undefined
        ? { signal: AbortSignal.timeout(20000) }
        : { method: 'POST', body: type === 'application/json' ? JSON.stringify(body) : body, headers: type ? { 'content-type': type } : {}, signal: AbortSignal.timeout(60000) });
    } catch (e) { throw new Offline(e.message); }
    if (!res.ok) throw new Error(`ComfyUI ${path.split('?')[0]} said ${res.status}: ${(await res.text()).slice(0, 1500)}`);
    return res;
  }

  /** Names of the model files in `needs` that this ComfyUI does not have. */
  async missing(needs = []) {
    const out = [];
    for (const { node: cls, file } of needs) {
      let hit = this.catalog.get(cls);
      if (!hit || Date.now() - hit.at > 30000) {
        hit = { at: Date.now(), text: await (await this.call(`/object_info/${cls}`)).text() };
        this.catalog.set(cls, hit);
      }
      if (!hit.text.includes(JSON.stringify(file))) out.push(file);
    }
    return out;
  }

  /** Reuses one name per kind of input, so photos do not pile up in ComfyUI's input folder. */
  async upload(name, bytes) {
    const form = new FormData();
    form.append('image', new Blob([bytes]), `pip_${name}`);
    form.append('overwrite', 'true');
    const r = await (await this.call('/upload/image', form, null)).json();
    return r.subfolder ? `${r.subfolder}/${r.name}` : r.name;
  }

  async execute({ graph, weights, timeoutMs, onProgress, isCancelled }) {
    const { prompt_id: pid } = await (await this.call('/prompt', { prompt: graph, client_id: this.clientId })).json();
    const r = this.run = { pid, graph, weights, onProgress, done: new Set(), current: null, fraction: 0, step: null, best: 0, ended: false };
    this.lastPid = pid;
    const start = Date.now();
    let fails = 0; let lost = 0; let entry;
    try {
      for (let tick = 0; ; tick++) {
        if (isCancelled()) { await this.stop(pid); return null; }
        if (Date.now() - start > timeoutMs) { await this.stop(pid); throw new Friendly('This took too long, so I stopped it. Try again?'); }
        if (r.ended || tick % 8 === 7) {
          try {
            entry = (await (await this.call(`/history/${pid}`)).json())[pid];
            fails = 0;
            if (entry) break;
            const q = await (await this.call('/queue')).json();
            const there = [...q.queue_running, ...q.queue_pending].some((j) => j[1] === pid);
            lost = there ? 0 : lost + 1;
            if (lost > 5) throw new Friendly('ComfyUI lost this job, probably because it restarted. Try again?');
          } catch (e) {
            if (!(e instanceof Offline)) throw e;
            if (++fails > 10) throw new Friendly('ComfyUI closed while working on this. Open it and try again.');
          }
        }
        await sleep(250);
      }
      if (isCancelled()) return null;
      if (entry.status?.status_str !== 'success') {
        const detail = JSON.stringify(entry.status?.messages?.find((m) => m[0] === 'execution_error')?.[1] ?? {}).slice(0, 2000);
        console.error('[comfy] job failed:', detail);
        throw new Friendly(/out of memory|OutOfMemory/i.test(detail) ? 'The graphics card ran out of memory. Close other apps and try again.' : 'Something went wrong while painting. Try again?');
      }
      return Object.values(entry.outputs).flatMap((o) => Object.values(o).filter(Array.isArray).flat()).filter((f) => f?.filename && f.type !== 'input'); // ComfyUI also lists loaded inputs here
    } finally { this.run = null; }
  }

  /** Closes the models, so another program can use the graphics card. */
  async freeMemory() { await this.call('/free', { unload_models: true, free_memory: true }); await sleep(3000); }

  /** What a PreviewAny node in our last job showed. */
  async lastText(id) {
    return (await (await this.call(`/history/${this.lastPid}`)).json())[this.lastPid]?.outputs[id]?.text?.[0]?.trim() ?? '';
  }

  /** Takes our last job out of ComfyUI's own history list, so its words and pictures do not stay there. */
  async forget() {
    if (!this.lastPid) return;
    try { await this.call('/history', { delete: [this.lastPid] }); this.lastPid = null; } catch (e) { console.error('[comfy] could not clear history:', e.message); }
  }

  async stop(pid) {
    try {
      await this.call('/queue', { delete: [pid] });
      const q = await (await this.call('/queue')).json();
      // Only interrupt our own job, never something started inside ComfyUI itself.
      if (q.queue_running.some((j) => j[1] === pid)) await this.call('/interrupt', { prompt_id: pid });
    } catch (e) { console.error('[comfy] could not stop job:', e.message); }
  }

  async download(f, preview) {
    const q = new URLSearchParams({ filename: f.filename, subfolder: f.subfolder ?? '', type: f.type ?? 'output' });
    if (preview) q.set('preview', 'webp;82');
    return Buffer.from(await (await this.call(`/view?${q}`)).arrayBuffer());
  }
}
