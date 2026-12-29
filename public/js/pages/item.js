// One picture or video, finished or in progress.
import * as store from '../store.js';
import { api, guard } from '../api.js';
import { $, h, pip, toast } from '../dom.js';
import { checkVideo, shrink } from '../media.js';
import { FILTERS, removeItem } from './gallery.js';
import { saveWords } from '../prompt.js';
import { back, draw, HOME, itemAt, link, makeAt, nav, ui } from '../shell.js';
import { best, fill, flowOf, isMedia, pic, S, secs, sorted, status, word } from '../state.js';

export const missingPage = () => h('div', { className: 'empty' }, pip(0.1), h('h2', {}, S.loaded ? 'This one is gone' : 'One moment…'), S.loaded && link('#/gallery', { className: 'go' }, 'Go to the gallery'));
export function itemPage(j) {
  const { id } = j; const f = flowOf(j.flow); const said = j.params.prompt && h('p', { className: 'said' }, j.params.prompt);
  if (!j.mine) {
    return h('div', { className: 'form' }, h('div', { className: 'panel work' }, pip(j.progress ?? 0, true), h('div', { className: 'pct' }), h('div', { className: 'track', role: 'progressbar', 'aria-label': 'Progress', 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i')), h('strong', { className: 'stage' }), h('span', { className: 'time small dim' }), said),
      h('div', { className: 'dock two' }, h('button', { className: 'plain', onclick: guard(async (e) => { e.target.disabled = true; e.target.textContent = 'Stopping…'; await api(`jobs/${id}/cancel`, { method: 'POST' }); }) }, 'Stop'),
        h('button', { className: 'go', onclick: () => nav(HOME) }, 'Make another')));
  }
  const o = j.outputs[0]; const input = f?.fields.find((x) => x.type === o?.type && j.params[x.name]);
  const shot = o?.type === 'video' ? fill(h('video', { controls: true, playsInline: true, loop: true, autoplay: true, muted: true }), id, 'out0') : o && fill(h('img', { alt: j.params.prompt ?? 'Result' }), id, best(j));
  const reuse = o ? S.flows.filter((x) => x.fields.some((y) => y.type === o.type) && !x.missing.length) : [];
  const uses = reuse.map((x) => h('button', { className: 'plain', onclick: guard(() => useIn([j], x)) }, h('span', { 'aria-hidden': 'true' }, x.emoji), h('span', {}, x.reuse ?? x.name)));
  if (o?.type === 'video') shot.addEventListener('loadedmetadata', () => reuse.forEach((x, i) => { const why = x.maxSeconds && shot.duration >= x.maxSeconds - 0.5 ? 'Too long' : x.maxSide && Math.max(shot.videoWidth, shot.videoHeight) > x.maxSide ? 'Large enough' : null; if (why) { uses[i].disabled = true; uses[i].lastChild.textContent = why; } }));
  const small = (emoji, label, fn) => h('button', { className: 'tool', onclick: guard(fn) }, h('span', { 'aria-hidden': 'true' }, emoji), h('span', {}, label));
  // Newer and older neighbours, in the order and filter of the gallery.
  const near = sorted().filter((x) => x.mine && x.outputs.length && (x.id === id || FILTERS[S.filter][1](x))); const at = near.findIndex((x) => x.id === id);
  const turn = (step) => { const to = at < 0 ? null : near[at + step]; if (to) nav(itemAt(to.id), true); };
  const arrow = (step, sign, label) => at >= 0 && near[at + step] && h('button', { className: `turn ${step < 0 ? 'prev' : 'next'}`, 'aria-label': label, onclick: () => turn(step) }, sign);
  let from = null;
  const swipe = { ontouchstart: (e) => { from = e.touches.length === 1 ? e.touches[0] : null; }, ontouchend: (e) => {
    if (!from) return; const to = e.changedTouches[0]; const x = to.clientX - from.clientX; const y = to.clientY - from.clientY; from = null;
    if (Math.abs(x) > 60 && Math.abs(x) > 2 * Math.abs(y) && o?.type !== 'video') turn(x < 0 ? 1 : -1); // sliding on a video moves its playhead
  } };
  return h('div', { className: 'show' },
    h('div', { className: 'media', ...swipe }, o ? shot : pip(0.1), arrow(-1, '‹', 'Newer'), arrow(1, '›', 'Older'), input && h('button', {
      className: 'pill', 'aria-pressed': 'false',
      onclick: (e) => { const on = e.target.getAttribute('aria-pressed') !== 'true'; e.target.setAttribute('aria-pressed', on); e.target.textContent = on ? 'Show result' : 'Show original'; fill(shot, id, on ? `in-${input.name}` : best(j)); },
    }, 'Show original')),
    h('div', { className: 'panel' }, j.status !== 'done' && h('p', { className: 'error' }, j.error ?? 'You stopped this one.'), said,
      h('p', { className: 'small dim' }, `${new Date(j.created).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}${j.status === 'done' ? ` · took ${secs(j.finished - j.started)}` : ''}`),
      o && h('button', { className: 'go', onclick: guard(() => download(j)) }, 'Download'),
      reuse.length > 0 && h('div', { className: 'field' }, h('strong', {}, `Use this ${word(j)}`), h('div', { className: 'uses' }, uses)),
      h('div', { className: 'tools' },
        o && small(j.keep ? '♥' : '♡', j.keep ? 'Loved' : 'Love', async () => { j.keep = !j.keep; await store.save(j); draw(); }),
        f && small('↻', 'Again', () => again(j, f)),
        j.params.prompt && small('🔖', 'Save words', () => saveWords(j.params.prompt)),
        small('🗑', 'Delete', async (e) => {
          const b = e.currentTarget ?? e.target.closest('button');
          if (!b.dataset.sure) { b.dataset.sure = 1; b.lastChild.textContent = 'Sure?'; return; }
          await removeItem(id); back(); toast('Deleted');
        })),
      h('p', { className: 'small dim' }, `This ${word(j)} is kept only in this browser. Download it if you never want to lose it.`)));
}
export function drawProgress(j) {
  const w = $('.work', ui.view); if (!w || !j) return;
  const p = j.progress ?? 0; const n = Math.round(p * 100);
  $('.pip', w).level(p); $('.pct', w).textContent = j.status === 'running' ? `${n}%` : 'In line'; $('.track i', w).style.transform = `scaleX(${p})`;
  $('.track', w).setAttribute('aria-valuenow', n); $('.stage', w).textContent = status(j);
  $('.time', w).textContent = j.status === 'running' ? `${secs(Date.now() - j.skew - j.started)} so far${j.usual ? ` · usually about ${secs(j.usual)}` : ''}` : 'You can leave this page. It keeps going.';
}
export async function download(j) {
  const b = await store.file(`${j.id}:out0`); const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm' }[b.type] ?? 'png';
  h('a', { href: await pic(j.id, 'out0'), download: `pip-${new Date(j.created).toISOString().slice(0, 10)}-${j.id.slice(0, 6)}.${ext}` }).click();
}
export async function useIn(js, f) {
  const { type } = js[0].outputs[0]; const x = f.fields.find((y) => y.type === type); const files = [];
  if (js.length > S.maxFiles) toast(`Only the first ${S.maxFiles} were picked.`);
  for (const j of js.slice(0, x.many ? S.maxFiles : 1)) { const made = await store.file(`${j.id}:out0`); if (made) files.push(type === 'image' ? await shrink(made) : f.maxSide ? await checkVideo(made, f) : made); }
  if (!files.length) throw new Error('Those files are no longer here.');
  S.drafts[f.id] = { ...Object.fromEntries(f.fields.map((y) => [y.name, y.default ?? null])), [x.name]: files.length > 1 ? files : files[0] }; nav(makeAt(f));
}
async function again(j, f) {
  const d = Object.fromEntries(f.fields.map((x) => [x.name, j.params[x.name] ?? x.default ?? null]));
  for (const x of f.fields) { if (isMedia(x)) d[x.name] = (await store.file(`${j.id}:in-${x.name}`)) ?? null; if (x.type === 'seed') d[x.name] = null; }
  S.drafts[f.id] = d; nav(makeAt(f));
}
