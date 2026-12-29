// Choosing photos and videos, and checking them before they are sent.
import { h, pip, toast } from './dom.js';
import { link, makeAt, nav } from './shell.js';
import { isMedia, listOf, S } from './state.js';

/** Picks a photo or a video, or several of them when the field allows it. */
export function pickField(x, d, id, btn, f) {
  const video = x.type === 'video'; const noun = video ? 'video' : 'photo'; let urls = [];
  const drop = h('div', { className: `drop${x.small ? ' compact' : ''}` }); const picks = h('div', { className: 'picks' });
  const input = h('input', { type: 'file', id, accept: video ? 'video/mp4,video/quicktime' : 'image/*', multiple: !!x.many, onchange: () => load([...input.files]) });
  const show = (url, props) => (video ? h('video', { src: url, muted: true, playsInline: true, preload: 'metadata', ...props }) : h('img', { src: url, alt: `The ${noun} you picked` }));
  const idle = () => {
    urls.forEach((u) => URL.revokeObjectURL(u)); const files = listOf(d[x.name]); urls = files.map((b) => URL.createObjectURL(b));
    const one = files.length === 1; drop.classList.toggle('full', one);
    drop.replaceChildren(...(one ? [show(urls[0], { autoplay: true, loop: true }), h('span', { className: 'swap' }, x.many ? 'Change or pick several' : `Change ${noun}`)]
      : files.length ? [pip(1), h('strong', {}, `${files.length} ${noun}s picked`), h('span', { className: 'small dim' }, 'Each one gets the same words. Tap to choose again.')]
        : [pip(0.35), h('strong', {}, x.many ? `Add one or more ${noun}s` : `Add a ${noun}`), h('span', { className: 'small dim' }, x.hint ?? (video ? `MP4, up to ${S.uploadMB} MB each` : 'Take one or choose from your gallery'))]), input);
    picks.hidden = files.length < 2;
    picks.replaceChildren(...(files.length < 2 ? [] : files.map((b, i) => h('div', { className: 'pick' }, show(urls[i]), h('button', {
      type: 'button', 'aria-label': `Remove ${noun} ${i + 1}`, onclick: () => { d[x.name] = files.filter((y) => y !== b); idle(); },
    }, '✕')))));
    btn.label();
  };
  const load = async (files) => {
    if (!files.length) return;
    const most = x.many ? S.maxFiles : 1; const good = []; const bad = [];
    btn.hold(true); drop.classList.remove('full'); drop.replaceChildren(pip(0.6, true), h('strong', {}, `Getting your ${noun}${files.length > 1 ? 's' : ''} ready…`));
    for (const file of files.slice(0, most)) try { good.push(await (video ? checkVideo(file, f) : shrink(file))); } catch (e) { bad.push(e.message); }
    if (good.length) d[x.name] = x.many ? good : good[0];
    if (bad.length) toast(good.length ? `${bad.length} left out: ${bad[0]}` : bad[0]); else if (files.length > most) toast(`Only the first ${most} were picked.`);
    btn.hold(false); input.value = ''; idle();
  };
  drop.redo = idle;
  drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); load([...e.dataTransfer.files]); });
  idle();
  return h('div', { className: 'field' }, h('label', { htmlFor: id }, x.label), drop, picks);
}
/** Refuses videos the laptop could not handle, before spending time sending them. */
export async function checkVideo(file, { maxSide = 2000, maxSeconds } = {}) {
  if (file.size > S.uploadMB * 1024 * 1024) throw new Error(`That video is over ${S.uploadMB} MB. Trim it first.`);
  if ((await file.slice(4, 8).text()) !== 'ftyp') throw new Error("I can't use that file. Choose an MP4 video.");
  const url = URL.createObjectURL(file);
  try {
    const v = h('video', { preload: 'metadata', muted: true });
    const seen = await new Promise((r) => { v.onloadedmetadata = () => r(true); v.onerror = () => r(false); setTimeout(() => r(false), 8000); v.src = url; });
    if (seen && Math.max(v.videoWidth, v.videoHeight) > maxSide) throw new Error(maxSide < 2000 ? 'That video is already large enough.' : 'That video is larger than 1080p. Make a smaller copy first.');
    if (seen && maxSeconds && v.duration > maxSeconds) throw new Error(`That video is too long. The most is ${maxSeconds - 1} seconds.`);
    return file; // some phone formats do not play in the browser but still work in ComfyUI
  } finally { URL.revokeObjectURL(url); }
}
let previewed;
/** An address for showing a file. The one before it is given back, so they do not pile up in memory. */
function preview(file) { if (previewed) URL.revokeObjectURL(previewed); previewed = URL.createObjectURL(file); return previewed; }
/** The video comes from the gallery's Extend button; it is shown here so you can see where it stops. */
export function videoField(x, d) {
  if (!d[x.name]) return h('div', { className: 'field' }, h('strong', {}, x.label), h('p', { className: 'note' }, 'Open a video in your gallery and tap Extend it.'), link('#/gallery', { className: 'go' }, 'Go to the gallery'));
  return h('div', { className: 'field' }, h('strong', {}, x.label), h('div', { className: 'drop full' }, h('video', { src: preview(d[x.name]), controls: true, muted: true, playsInline: true, preload: 'metadata' })));
}
/** Shrinks big phone photos before sending, fixes rotation, and drops location data. */
export async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    try { await img.decode(); } catch { throw new Error("I can't open that file. Try a JPG or PNG."); }
    const k = Math.min(1, 2048 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = h('canvas', { width: Math.max(1, Math.round(img.naturalWidth * k)), height: Math.max(1, Math.round(img.naturalHeight * k)) });
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => { c.toBlob(r, 'image/jpeg', 0.93); });
    if (!blob) throw new Error('That photo is too big for this phone to prepare.');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
/** Opens a feature with these files and words already filled in. */
export function startWith(f, files = [], words = null) {
  const x = files.length && f.fields.find((y) => isMedia(y)); const d = Object.fromEntries(f.fields.map((y) => [y.name, y.default ?? null]));
  if (x) d[x.name] = files.length > 1 && x.many ? files : files[0];
  if (words && 'prompt' in d) d.prompt = words.slice(0, f.fields.find((y) => y.name === 'prompt').max ?? 1000);
  S.drafts[f.id] = d; nav(makeAt(f));
}
