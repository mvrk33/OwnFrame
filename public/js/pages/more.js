// More: status, gallery and sign-out.
import * as store from '../store.js';
import { api, guard } from '../api.js';
import { h, toast } from '../dom.js';
import { tiles } from './gallery.js';
import { draw, start } from '../shell.js';
import { forget, loadFlows, S } from '../state.js';

export function morePage() {
  const n = [...S.jobs.values()].filter((j) => j.mine).length;
  const item = (title, text, label, fn) => h('div', { className: 'panel line' }, h('div', { className: 'grow' }, h('strong', {}, title), h('p', { className: 'small dim' }, text)), label && h('button', { className: 'plain', onclick: guard(fn) }, label));
  return h('div', { className: 'stack' },
    item('ComfyUI', S.online ? 'Open and ready on the laptop.' : 'Not open on the laptop. Jobs wait in line until it is.', 'Check again', async () => { await loadFlows(); draw(); }),
    item('Your gallery', `${n} saved in this browser only. Clearing browser data deletes them.`, n > 0 && 'Clear all', async (e) => {
      const b = e.target; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Delete everything?'; return; }
      await store.clear(); forget(); tiles.clear(); for (const j of [...S.jobs.values()]) if (j.mine) S.jobs.delete(j.id);
      draw(); toast('Your gallery is empty now');
    }),
    item('Sign out', 'Your gallery stays in this browser. On a shared device, clear it first.', 'Sign out', async () => { await api('logout', { method: 'POST' }); await start(); }));
}
