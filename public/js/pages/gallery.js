// The gallery, and picking several items.
import * as store from '../store.js';
import { guard } from '../api.js';
import { $, h, pip, toast } from '../dom.js';
import { rows } from './home.js';
import { download, useIn } from './item.js';
import { draw, HOME, itemAt, link } from '../shell.js';
import { best, fill, flowOf, forget, isActive, S, sorted, status } from '../state.js';

export const tiles = new Map();
export const short = (j) => (j.status === 'running' ? `${Math.round((j.progress ?? 0) * 100)}%` : status(j));
function tile(j) {
  const name = flowOf(j.flow)?.name ?? j.name ?? 'Picture'; const o = j.outputs[0];
  const el = link(itemAt(j.id), { className: 'tile', 'aria-label': `${name}: ${j.params.prompt ?? ''} (${status(j)})` });
  if (o?.type === 'video' && j.mine) el.append(fill(h('video', { muted: true, playsInline: true, preload: 'metadata' }), j.id, 'out0', '#t=0.1'), h('span', { className: 'badge left' }, '▶'));
  else if (o && j.mine) el.append(fill(h('img', { alt: '', decoding: 'async' }), j.id, best(j)));
  else { const p = pip(isActive(j) ? j.progress ?? 0 : 0.1, j.status === 'running'); el.append(p, h('span', { className: 'cap' }, short(j))); el.pip = p; }
  if (j.keep) el.append(h('span', { className: 'badge' }, '♥'));
  return el;
}
function tileOf(j) {
  const key = j.status + j.keep + j.mine; let t = tiles.get(j.id);
  if (t?.key !== key) { t = tile(j); t.key = key; tiles.set(j.id, t); }
  t.classList.toggle('picked', !!S.picked?.has(j.id));
  return t;
}
export function refreshTile(j) {
  const t = tiles.get(j.id); if (t?.pip) { t.pip.level(j.progress ?? 0); $('.cap', t).textContent = short(j); }
  const r = rows.get(j.id); if (r) { r.p.level(j.progress ?? 0); r.text.textContent = status(j); r.n.textContent = j.status === 'running' ? short(j) : ''; }
}
export const FILTERS = { all: ['All', () => true], picture: ['Pictures', (j) => j.kind !== 'video'], video: ['Videos', (j) => j.kind === 'video'], keep: ['♥ Loved', (j) => j.keep] };
let seer;
export function galleryPage() {
  const list = sorted().filter(FILTERS[S.filter][1]); const end = h('div'); seer?.disconnect();
  if (list.length > S.shown) { seer = new IntersectionObserver((e) => { if (e[0].isIntersecting) { S.shown += 24; draw(); } }, { rootMargin: '400px' }); seer.observe(end); }
  const items = grid(list.slice(0, S.shown)); const bar = h('div', { className: 'pickbar', role: 'region', 'aria-label': 'Picked items' });
  if (S.picked) {
    items.classList.add('picking'); pickBar(bar);
    items.addEventListener('click', (e) => {
      const t = e.target.closest('.tile'); if (!t) return;
      e.preventDefault(); e.stopPropagation(); const j = S.jobs.get(t.getAttribute('href').split('/').pop());
      if (!j?.mine || !j.outputs.length) { toast('That one is not finished.'); return; }
      if (!S.picked.delete(j.id)) S.picked.add(j.id);
      t.classList.toggle('picked', S.picked.has(j.id)); pickBar(bar);
    }, true);
  }
  return h('div', { className: `stack tight${S.picked ? ' selecting' : ''}` },
    list.length > 0 && h('div', { className: 'split' }, h('span', { className: 'dim' }, S.picked ? 'Tap the ones you want' : `${list.length} here`), h('button', { className: 'more', onclick: () => { S.picked = S.picked ? null : new Set(); draw(); } }, S.picked ? 'Cancel' : 'Select')),
    h('div', { className: 'choices', role: 'group', 'aria-label': 'Show' }, Object.entries(FILTERS).map(([k, [label]]) => h('button', { 'aria-pressed': String(S.filter === k), onclick: () => { S.filter = k; S.shown = 24; S.picked &&= new Set(); draw(); } }, label))),
    list.length ? items : h('div', { className: 'empty' }, pip(0.15), h('h2', {}, S.filter === 'keep' ? 'No loved ones yet' : 'Nothing here yet'),
      h('p', { className: 'dim' }, S.filter === 'keep' ? 'Tap Love on a picture to find it here.' : 'Make something and it will show up here.'), link(HOME, { className: 'go' }, 'Make something')), end, S.picked && bar);
}
/** What can be done with the picked items: use them all in one feature, save them, or delete them. */
function pickBar(bar) {
  const js = [...S.picked].map((id) => S.jobs.get(id)).filter(Boolean); const n = js.length; const kinds = new Set(js.map((j) => j.outputs[0].type));
  const uses = n && kinds.size === 1 ? S.flows.filter((f) => !f.missing.length && f.fields.some((x) => x.many && kinds.has(x.type))) : [];
  const chip = (label, fn) => h('button', { className: 'plain', disabled: !n, onclick: guard(fn) }, label);
  bar.replaceChildren(h('div', { className: 'pickrow' }, h('strong', { className: 'grow', 'aria-live': 'polite' }, n ? `${n} picked` : 'Nothing picked yet'),
    chip('⬇️ Save', async () => { for (const j of js) { await download(j); await new Promise((r) => { setTimeout(r, 400); }); } }),
    chip('🗑 Delete', async (e) => {
      const b = e.target; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = `Delete ${n}?`; return; }
      for (const j of js) await removeItem(j.id); S.picked = null; draw(); toast(`${n} deleted`);
    })), ...(uses.length ? [h('div', { className: 'chips' }, uses.map((f) => chip(`${f.emoji} ${f.reuse ?? f.name}`, () => useIn(js, f))))] : []));
}
export async function removeItem(id) { await store.remove(id); S.jobs.delete(id); tiles.delete(id); forget(id); }

export const grid = (list) => h('div', { className: 'grid' }, list.map(tileOf));
