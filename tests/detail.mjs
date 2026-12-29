// Tries "Add detail to my words" for real: node tests/detail.mjs flow-id input.png|mp4 out-file "short request" [on|off] [extra=value ...]
import fs from 'node:fs'; import path from 'node:path';
import { Comfy, node } from '../lib/comfy.js';
const [, , id, input, out, prompt, detail = 'on', ...more] = process.argv; const flow = (await import(`../flows/${id}.js`)).default; const c = new Comfy('http://127.0.0.1:8188');
await new Promise((r) => setTimeout(r, 1500)); const missing = await c.missing(flow.needs); if (missing.length) { console.log('missing', missing); process.exit(1); }
const media = flow.fields.find((f) => f.type === 'image' || f.type === 'video'); const defaults = Object.fromEntries(flow.fields.map((f) => [f.name, f.default]));
const params = { ...defaults, prompt, detail, seed: 42, ...Object.fromEntries(more.map((m) => m.split('='))), [media.name]: await c.upload(`test_detail${path.extname(input)}`, fs.readFileSync(input)) };
const graph = flow.build(params, node); if (graph.detailed) graph.said = node('PreviewAny', { source: ['detailed', 0] });
const t = Date.now(); const secs = () => `${((Date.now() - t) / 1000).toFixed(0)}s`; let last = '';
try {
  const files = await c.execute({ graph, weights: flow.weights, timeoutMs: 20 * 60000, isCancelled: () => false, onProgress: (p) => { if (p.stage !== last) { last = p.stage; console.log(secs(), `${Math.round(p.progress * 100)}%`, last); } } });
  const words = (await (await c.call(`/history/${c.lastPid}`)).json())[c.lastPid].outputs.said?.text; if (words) console.log(`WORDS (${words[0].split(/\s+/).length}):`, words[0]);
  fs.writeFileSync(out, await c.download(files[0])); console.log(`DONE in ${secs()}`);
} catch (e) { console.log('FAILED', e.message); process.exitCode = 1; }
await c.forget(); process.exit();
