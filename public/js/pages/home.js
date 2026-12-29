// Home: start from what you have, then see only what can be done with it.
import { api, guard } from '../api.js';
import { h, pip, toast } from '../dom.js';
import { checkVideo, shrink, startWith } from '../media.js';
import { grid, short } from './gallery.js';
import { draw, itemAt, link, makeAt } from '../shell.js';
import { flowOf, GROUPS, groupOf, isActive, S, sorted, status } from '../state.js';

const reason = (f) => (f.missing.includes('voice') ? 'Not ready yet: the voice is off' : 'Not ready yet: needs a model');
const inside = (f) => [h('span', { className: 'face', 'aria-hidden': 'true' }, f.emoji), h('span', { className: 'grow' }, h('strong', {}, f.name), h('span', { className: 'small dim' }, f.missing.length ? reason(f) : f.tagline.split('. ')[0])), h('span', { className: 'go-on', 'aria-hidden': 'true' }, '›')];

export function homePage() {
  const all = sorted(); const act = all.filter(isActive).reverse(); const done = all.filter((j) => j.mine && j.outputs.length).slice(0, 8);
  return h('div', { className: 'stack' },
    !S.online && h('p', { className: 'note' }, 'ComfyUI is not open on the laptop. You can still add things, and they will wait in line.'),
    act.length > 0 && h('section', {}, h('div', { className: 'split' }, h('h2', {}, 'Working on it'), act.length > 1 && h('button', { className: 'more', onclick: guard(stopAll) }, 'Stop all')), h('div', { className: 'rows' }, act.map(row))),
    S.start ? chosen() : starter(),
    !S.start && h('section', {}, h('div', { className: 'choices', role: 'group', 'aria-label': 'Start with' }, Object.entries(GROUPS).map(([k, g]) => h('button', { 'aria-pressed': String(S.group === k), onclick: () => { S.group = k; draw(); } }, g.name))),
      h('div', { className: 'list' }, S.flows.filter((f) => f.listed !== false && groupOf(f) === S.group).map((f) => link(makeAt(f), { className: 'act' }, inside(f))))),
    done.length > 0 && h('section', {}, h('div', { className: 'split' }, h('h2', {}, 'Your latest'), link('#/gallery', { className: 'more' }, 'See all')), grid(done)));
}
function starter() {
  const input = h('input', { type: 'file', accept: 'image/*,video/mp4,video/quicktime', multiple: true, 'aria-label': 'Add photos or a video', onchange: guard(() => take([...input.files], area)) });
  const area = h('div', { className: 'hero' }, pip(1), h('div', { className: 'grow' }, h('strong', {}, 'Add a photo or video'), h('span', { className: 'small' }, 'Then pick what to do with it')), h('span', { className: 'plus', 'aria-hidden': 'true' }, '+'), input);
  area.addEventListener('dragover', (e) => e.preventDefault()); area.addEventListener('drop', guard((e) => { e.preventDefault(); return take([...e.dataTransfer.files], area); }));
  return area;
}
async function take(files, area) {
  if (!files.length) return;
  const type = files[0].type.startsWith('video') ? 'video' : 'image'; const same = files.filter((f) => f.type.startsWith('video') === (type === 'video')).slice(0, S.maxFiles); const good = [];
  area.querySelector('strong').textContent = 'Getting it ready…'; for (const f of same) try { good.push(await (type === 'video' ? checkVideo(f) : shrink(f))); } catch (e) { toast(e.message); }
  if (!good.length) { draw(); return; }
  S.start = { type, files: good }; draw(); if (same.length < files.length) toast(`Only the ${type === 'video' ? 'videos' : 'photos'} were picked.`);
}
function chosen() {
  const { type, files } = S.start; const noun = type === 'video' ? 'video' : 'photo'; const url = URL.createObjectURL(files[0]); const gone = () => setTimeout(() => URL.revokeObjectURL(url), 1000);
  const shot = type === 'video' ? h('video', { src: url, muted: true, autoplay: true, loop: true, playsInline: true }) : h('img', { src: url, alt: `The ${noun} you picked`, onload: gone });
  const fits = S.flows.filter((f) => f.listed !== false && groupOf(f) === type);
  return h('section', { className: 'chosen' }, h('div', { className: 'preview' }, shot, files.length > 1 && h('span', { className: 'swap' }, `${files.length} ${noun}s`), h('button', { className: 'round', 'aria-label': `Remove the ${noun}`, onclick: () => { S.start = null; draw(); } }, '✕')),
    h('h2', {}, `What shall we do with ${files.length > 1 ? 'them' : 'it'}?`), h('div', { className: 'list' }, fits.map((f) => h('button', { className: 'act', disabled: f.missing.length > 0, onclick: guard(async () => { for (const x of type === 'video' ? files : []) await checkVideo(x, f); S.start = null; startWith(f, files); }) }, inside(f)))));
}
/** Waiting jobs go first, so none of them starts while the others are being stopped. */
async function stopAll(e) {
  const b = e.target; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Stop everything?'; return; }
  b.disabled = true;
  for (const j of sorted().filter(isActive).sort((x, y) => (x.status === 'running') - (y.status === 'running'))) await api(`jobs/${j.id}/cancel`, { method: 'POST' });
}
export const rows = new Map();
function row(j) {
  const p = pip(j.progress ?? 0, j.status === 'running'); const text = h('span', { className: 'small dim' }, status(j)); const n = h('strong', {}, j.status === 'running' ? short(j) : '');
  rows.set(j.id, { p, text, n });
  return link(itemAt(j.id), { className: 'row' }, p, h('span', { className: 'grow' }, h('strong', {}, j.params.prompt || flowOf(j.flow)?.name), text), n);
}
