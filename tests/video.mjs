// Makes one real video with the photo-to-video feature: node tests/video.mjs photo.png out.mp4 [length] [fast|sharper|best]
import fs from 'node:fs'; import os from 'node:os';
import { Comfy, node } from '../lib/comfy.js'; import flow from '../flows/photo-to-video.js';
const [, , photo, out, length = '49', speed = 'best'] = process.argv; const c = new Comfy('http://127.0.0.1:8188');
await new Promise((r) => setTimeout(r, 1500)); const missing = await c.missing(flow.needs); if (missing.length) { console.log('missing', missing); process.exit(1); }
const image = await c.upload('test_video.png', fs.readFileSync(photo)); const t = Date.now(); let low = Infinity; let since = 0; let stop = false; let said = '';
const watch = setInterval(() => { const f = os.freemem() / 1e9; low = Math.min(low, f); if (f < 0.4) { since ||= Date.now(); if (Date.now() - since > 30000) stop = true; } else since = 0; }, 1000);
try {
  const files = await c.execute({ graph: flow.build({ image, prompt: 'Mist drifts slowly over the lake, the water ripples gently, and the camera slowly moves closer to the cabin.', length, speed, seed: 42 }, node), weights: flow.weights, timeoutMs: 40 * 60000, isCancelled: () => stop,
    onProgress: (p) => { const s = `${p.stage}${p.step ? ` ${p.step.join('/')}` : ''}`; if (s !== said) { said = s; console.log(`${((Date.now() - t) / 1000).toFixed(0)}s ${Math.round(p.progress * 100)}% ${s}`); } } });
  if (!files) console.log('STOPPED: memory ran too low'); else { console.log('files', JSON.stringify(files)); fs.writeFileSync(out, await c.download(files[0])); console.log(`DONE in ${((Date.now() - t) / 1000).toFixed(0)}s, ${(fs.statSync(out).size / 1e6).toFixed(2)} MB`); }
} catch (e) { console.log('FAILED', e.message); }
clearInterval(watch); console.log(`lowest free memory ${low.toFixed(1)} GB`); process.exit(0);
