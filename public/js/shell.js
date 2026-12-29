// The frame around every page: sign-in, moving around and drawing.
import { api } from './api.js';
import { $, app, h, pip } from './dom.js';
import { chatPage } from './pages/chat.js';
import { galleryPage, short } from './pages/gallery.js';
import { homePage } from './pages/home.js';
import { drawProgress, itemPage, missingPage } from './pages/item.js';
import { latest, makePage } from './pages/make.js';
import { morePage } from './pages/more.js';
import { flowOf, groupOf, GROUPS, isActive, listen, loadFlows, loadJobs, S, sorted } from './state.js';

export async function start() {
  S.events?.close(); S.events = null; clearInterval(ui?.tick); ui = null;
  let state;
  try { ({ state } = await api('hello')); } catch (e) {
    app.replaceChildren(h('div', { className: 'door' }, h('form', { onsubmit: (ev) => { ev.preventDefault(); start(); } }, pip(0.2), h('h1', {}, 'Pip is asleep'), h('p', {}, e.message), h('button', { className: 'go' }, 'Try again'))));
    return;
  }
  if (state === 'in') { await studio(); return; }
  const setup = state === 'setup';
  if (state === 'not-ready') {
    app.replaceChildren(h('div', { className: 'door' }, h('form', {}, pip(0.4), h('h1', {}, 'Almost ready'), h('p', {}, 'Open this page on the laptop itself and choose a password first.'))));
    return;
  }
  const msg = h('p', { className: 'error', role: 'alert', hidden: true });
  const pw = h('input', { type: 'password', autocomplete: setup ? 'new-password' : 'current-password', required: true, minLength: setup ? 8 : 1, maxLength: 200 });
  const btn = h('button', { className: 'go' }, setup ? 'Save and open' : 'Let me in');
  app.replaceChildren(h('div', { className: 'door' }, h('form', {
    onsubmit: async (e) => {
      e.preventDefault(); btn.disabled = true; msg.hidden = true;
      try { await api(setup ? 'setup' : 'login', { method: 'POST', data: { password: pw.value } }); await start(); } catch (err) { msg.textContent = err.message; msg.hidden = false; btn.disabled = false; pw.select(); }
    },
  }, pip(), h('h1', {}, setup ? 'Choose a password' : 'OwnFrame'),
  h('p', { className: 'dim' }, setup ? 'Everyone who uses OwnFrame will type this. Use one you do not use anywhere else, with at least 8 characters.' : 'Type the studio password to start making things.'),
  h('label', {}, 'Password', pw), msg, btn)));
}

// ---------- moving around ----------
// Every screen has its own address, so the phone's Back button works.
export let ui;
export let route = { page: 'home' };
let depth = history.state?.depth ?? 0;
const scrolls = new Map();
export const HOME = '#/';
export const makeAt = (f) => `#/make/${f.id}`;
export const itemAt = (id) => `#/item/${id}`;
const read = () => { const [page, id] = location.hash.replace(/^#\/?/, '').split('/'); return { page: ['make', 'gallery', 'item', 'more', 'chat'].includes(page) ? page : 'home', id }; };
export function nav(hash, replace = false) {
  if (hash === location.hash) { draw(); return; }
  scrolls.set(location.hash, scrollY);
  if (!replace) depth += 1;
  history[replace ? 'replaceState' : 'pushState']({ depth }, '', hash); draw(); scrollTo(0, 0);
}
export const back = () => (depth > 0 ? history.back() : nav(HOME, true));
history.scrollRestoration = 'manual';
addEventListener('popstate', (e) => { depth = e.state?.depth ?? 0; if (ui) { draw(); scrollTo(0, scrolls.get(location.hash) ?? 0); } });
export const link = (hash, props, ...kids) => h('a', { ...props, href: hash, onclick: (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); nav(hash); } }, ...kids);

async function studio() {
  await loadFlows();
  const side = (hash, emoji, label) => link(hash, { 'data-at': hash }, h('span', { 'aria-hidden': 'true' }, emoji), label);
  ui = {
    view: h('main', { className: 'view' }), title: h('h1'), back: h('button', { className: 'round', 'aria-label': 'Back', onclick: back }, '←'), logo: pip(),
    home: link(HOME, { className: 'round home', 'aria-label': 'Home' }, h('span', { 'aria-hidden': 'true' }, '🏠')),
    busy: h('button', { className: 'busy', hidden: true }), tick: null,
  };
  app.replaceChildren(h('div', { className: 'shell' },
    h('nav', { className: 'side', 'aria-label': 'Main menu' }, h('div', { className: 'brand' }, pip(), 'OwnFrame'), side(HOME, '🏠', 'Home'), side('#/chat', '💬', 'Chat'), side('#/gallery', '🖼️', 'Gallery'), side('#/more', '⚙️', 'More'),
      Object.entries(GROUPS).map(([k, g]) => [h('p', { className: 'small dim' }, g.name), S.flows.filter((f) => f.listed !== false && groupOf(f) === k).map((f) => side(makeAt(f), f.emoji, f.name))]).flat(2)),
    h('div', { className: 'page' }, h('header', { className: 'bar' }, ui.back, ui.logo, ui.title, ui.home), ui.busy, ui.view),
    h('nav', { className: 'tabs', 'aria-label': 'Main' }, side(HOME, '🏠', 'Home'), side('#/chat', '💬', 'Chat'), side('#/gallery', '🖼️', 'Gallery'), side('#/more', '⚙️', 'More'))));
  draw(); listen(); await loadJobs();
}
export function draw() {
  route = read(); clearInterval(ui.tick); if (route.page !== 'gallery') S.picked = null;
  let title; let body;
  if (route.page === 'make') { const f = flowOf(route.id); if (!f) { nav(HOME, true); return; } title = f.name; body = makePage(f); }
  else if (route.page === 'item') { const j = S.jobs.get(route.id); title = j ? flowOf(j.flow)?.name ?? j.name : 'Picture'; body = j ? itemPage(j) : missingPage(); }
  else if (route.page === 'gallery') { title = 'Gallery'; body = galleryPage(); }
  else if (route.page === 'chat') { title = 'Chat'; body = chatPage(); }
  else if (route.page === 'more') { title = 'More'; body = morePage(); }
  else { title = 'OwnFrame'; body = homePage(); }
  const inner = ['make', 'item'].includes(route.page);
  document.body.dataset.page = route.page; ui.back.hidden = ui.home.hidden = !inner; ui.logo.style.display = inner ? 'none' : '';
  ui.title.textContent = title; document.title = route.page === 'home' ? title : `${title} · OwnFrame`;
  ui.view.replaceChildren(body);
  const here = location.hash || HOME;
  document.querySelectorAll('[data-at]').forEach((a) => (a.dataset.at === here ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (route.page === 'item') { const j = S.jobs.get(route.id); if (j && !j.mine) { drawProgress(j); ui.tick = setInterval(() => drawProgress(S.jobs.get(route.id)), 1000); } }
  drawBusy();
}
/** Something about this job changed: refresh only the screens that show it. Never redraws a form someone is typing in. */
export function changed(id) {
  if (!ui) return;
  if (route.page === 'home' || route.page === 'gallery' || (route.page === 'item' && (!id || route.id === id))) draw();
  else { const g = $('.latest', ui.view); if (g) g.replaceWith(latest(flowOf(route.id))); drawBusy(); }
}

/** A slim strip on pages that do not already show the work in progress. */
export function drawBusy() {
  const act = sorted().filter(isActive).reverse(); const j = act.find((x) => x.status === 'running') ?? act[0];
  ui.busy.hidden = !j || route.page === 'home' || (route.page === 'item' && !S.jobs.get(route.id)?.mine); if (!j) { ui.busy.job = null; return; }
  if (ui.busy.job !== j.id) { ui.busy.job = j.id; ui.busy.pip = pip(0, true); ui.busy.replaceChildren(ui.busy.pip, h('span'), h('b', {}, 'View')); ui.busy.onclick = () => nav(itemAt(ui.busy.job)); }
  ui.busy.pip.level(j.progress ?? 0);
  $('span', ui.busy).textContent = `${j.status === 'running' ? `Working · ${short(j)}` : 'Waiting in line'}${act.length > 1 ? ` · ${act.length - 1} more` : ''}`;
}
