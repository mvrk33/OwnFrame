// Extends a real video: node tests/extend.mjs in.mp4 out.mp4 [length] [speed]
import fs from 'node:fs'; import { Comfy, node } from '../lib/comfy.js'; import flow from '../flows/extend-video.js';
const [, , src, out, length = '49', speed = 'fast'] = process.argv; const c = new Comfy('http://127.0.0.1:8188'); await new Promise((r) => setTimeout(r, 1500)); const t = Date.now();
try {
  const video = await c.upload('test_video.mp4', fs.readFileSync(src));
  const f = await c.execute({ graph: flow.build({ video, prompt: 'The camera keeps moving closer and warm lights turn on in the cabin windows.', length, speed, seed: 7 }, node), weights: flow.weights, timeoutMs: 40 * 60000, isCancelled: () => false, onProgress: () => {} });
  fs.writeFileSync(out, await c.download(f[0])); console.log(`DONE in ${((Date.now() - t) / 1000).toFixed(0)}s`, JSON.stringify(f[0].metadata)); process.exit(0);
} catch (e) { console.log('FAILED', e.message); process.exit(1); }
