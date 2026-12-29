// Everything that can be changed without touching code comes from the config folder. Settings and models are read
// at start (docker compose restart applies them); prompts and rules are read again when they are used.
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.dirname(import.meta.dirname);
export const CONFIG = path.join(ROOT, 'config');
const env = process.env;

function readJson(name) {
  const file = path.join(CONFIG, name);
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\ufeff/, '')); } catch (e) { throw new Error(`config/${name} cannot be read: ${e.message}`); }
}
/** A whole number from an environment variable or settings.json, checked so a typing mistake is noticed at once. */
const file = readJson('settings.json');
function number(name, variable, min, max) {
  const v = Number(env[variable] || file[name]);
  if (!Number.isInteger(v) || v < min || v > max) throw new Error(`config/settings.json: "${name}" must be a whole number from ${min} to ${max}`);
  return v;
}

export const settings = {
  host: env.PIP_HOST || '127.0.0.1', // this laptop only, unless changed on purpose
  port: Number(env.PIP_PORT || 8500),
  bind: env.PIP_BIND, // the address Docker publishes, if any
  data: path.resolve(env.PIP_DATA || path.join(ROOT, 'data')),
  flowFolders: [path.join(ROOT, 'flows'), ...(env.PIP_EXTRA_FLOWS ? [path.resolve(env.PIP_EXTRA_FLOWS)] : [])],
  rules: path.resolve(env.PIP_RULES || path.join(CONFIG, 'rules.json')),
  comfy: (env.PIP_COMFY || 'http://127.0.0.1:8188').split(',').map((s) => s.trim()),
  voice: env.PIP_VOICE || 'http://127.0.0.1:8189',
  filesAtOnce: number('filesAtOnce', 'PIP_MAX_ACTIVE', 1, 200),
  uploadMB: number('uploadMB', 'PIP_UPLOAD_MB', 1, 150), // files are held in memory, and the container has 512 MB
  keepHours: number('keepHours', 'PIP_HOLD_HOURS', 1, 720),
};

// ---------- models ----------
const models = readJson('models.json');
const LOADERS = { diffusion_models: 'UNETLoader', text_encoders: 'CLIPLoader', vae: 'VAELoader', loras: 'LoraLoaderModelOnly', checkpoints: 'CheckpointLoaderSimple', frame_interpolation: 'FrameInterpolationModelLoader', model_patches: 'ModelPatchLoader', audio_encoders: 'AudioEncoderLoader' };
function entry(key) {
  const m = models[key];
  if (!m?.file || !LOADERS[m.folder]) throw new Error(`config/models.json: "${key}" needs a file and a known folder`);
  return m;
}
/** The file name of a model, by its short name in config/models.json. */
export const model = (key) => entry(key).file;
/** Whether a graph uses a model marked `unloadAfterUse`: Gemma 4 crashes ComfyUI 0.50 when it is used twice without closing it. */
export const unloadAfter = (graph) => Object.values(graph).some((n) => Object.values(models).some((m) => m.unloadAfterUse && Object.values(n.inputs).includes(m.file)));
/** What a feature lists under `needs`. */
export const need = (...keys) => keys.map((key) => ({ node: LOADERS[entry(key).folder], file: entry(key).file }));

// ---------- prompts ----------
/** One or more sections of config/prompts.md, joined. Edits apply to the next request. */
export function prompts(...names) {
  const all = new Map(fs.readFileSync(path.join(CONFIG, 'prompts.md'), 'utf8').replaceAll('\r\n', '\n').split(/^## /m).slice(1).map((part) => {
    const end = part.indexOf('\n'); return [part.slice(0, end).trim(), part.slice(end).replace(/^>.*$/gm, '').trim()];
  }));
  return names.map((name) => { if (!all.get(name)) throw new Error(`config/prompts.md has no text under "## ${name}"`); return all.get(name); }).join('\n\n');
}
