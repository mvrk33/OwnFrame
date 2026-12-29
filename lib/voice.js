// Talks to the voice service in voice/, which runs Maya 2 and puts speech on videos.
import { settings } from './config.js';
import { Friendly } from './comfy.js';

const url = settings.voice;
let used = false; // Maya may still be holding the graphics card

export const voiceOnline = () => fetch(`${url}/health`, { signal: AbortSignal.timeout(1500) }).then((r) => r.ok, () => false);

const PROBLEMS = { 'out of memory': 'The graphics card ran out of memory. Close other apps and try again.', video: 'I could not put the voice on that video. Try another one?' };
/** Asks the voice service. Null when it was cancelled. */
async function ask(path, body, isCancelled) {
  const stop = new AbortController(); const watch = setInterval(() => { if (isCancelled()) stop.abort(); }, 500); used = true;
  try {
    const res = await fetch(url + path, { method: 'POST', body, signal: AbortSignal.any([stop.signal, AbortSignal.timeout(12 * 60000)]) });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const { error } = await res.json().catch(() => ({})); throw new Friendly(PROBLEMS[error] ?? 'The voice stopped before it was done. Try again?');
  } catch (e) {
    if (isCancelled()) return null;
    if (e instanceof Friendly) throw e;
    throw new Friendly('The voice did not answer. Run start-ownframe.bat again, then try once more.');
  } finally { clearInterval(watch); }
}
/** Only the speech, as a wav file of one channel, 24000 samples a second and 2 bytes each, with a second of silence at the end. */
export const speak = (spec, isCancelled) => ask('/speak', JSON.stringify(spec), isCancelled);
export const secondsOf = (wav) => (wav.length - 44) / 48000 - 1;

/** The video with `spec.text` spoken on it, or null when it was cancelled. */
export function voiceOver(spec, video, isCancelled) {
  const form = new FormData(); form.append('spec', JSON.stringify(spec)); form.append('video', new Blob([video]), 'video.mp4');
  return ask('/voiceover', form, isCancelled);
}

/** Gives the graphics card back. Pictures and Maya do not fit on it together. */
export async function releaseVoice() {
  if (!used) return;
  try { await fetch(`${url}/unload`, { method: 'POST', signal: AbortSignal.timeout(60000) }); used = false; } catch { /* it closes Maya by itself after a few minutes */ }
}
