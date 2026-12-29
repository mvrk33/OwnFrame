// Home.
import { api, guard } from '../api.js';
import { h, pip } from '../dom.js';
import { grid, short } from './gallery.js';
import { itemAt, link, makeAt } from '../shell.js';
import { flowOf, isActive, S, sorted, status } from '../state.js';

export function homePage() {
  const all = sorted(); const act = all.filter(isActive).reverse(); const done = all.filter((j) => j.mine && j.outputs.length).slice(0, 8);
  return h('div', { className: 'stack' },
    !S.online && h('p', { className: 'note' }, 'ComfyUI is not open on the laptop. You can still add things, and they will wait in line.'),
    act.length > 0 && h('section', {}, h('div', { className: 'split' }, h('h2', {}, 'Working on it'), act.length > 1 && h('button', { className: 'more', onclick: guard(stopAll) }, 'Stop all')), h('div', { className: 'rows' }, act.map(row))),
    h('section', {}, h('h2', {}, 'What shall we make?'), h('div', { className: 'cards' }, S.flows.filter((f) => f.listed !== false).map((f) => link(makeAt(f), { className: 'card' },
      h('span', { className: 'face', 'aria-hidden': 'true' }, f.emoji), h('strong', {}, f.name), h('span', { className: 'small dim' }, f.missing.length ? 'Not ready yet: needs a model' : f.tagline.split('. ')[0]))))),
    done.length > 0 && h('section', {}, h('div', { className: 'split' }, h('h2', {}, 'Your latest'), link('#/gallery', { className: 'more' }, 'See all')), grid(done)));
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
