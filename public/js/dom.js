// Making things on the page: elements, the Pip drop and short messages.
import { nav } from './shell.js';

export const $ = (s, r = document) => r.querySelector(s);
export const app = $('#app');

/** Makes an element. Text always goes in as text, never as HTML. */
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && !k.includes('-') && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}

// Pip fills up with paint as the job moves along.
let pips = 0;
export function pip(level = 1, on = false) {
  const id = `pip${++pips}`; const t = document.createElement('template');
  const shape = 'M50 6c10 0 12 10 21 16 13 8 21 20 21 35 0 21-18 35-42 35S8 78 8 57c0-15 8-27 21-35C38 16 40 6 50 6z';
  t.innerHTML = `<svg class="pip${on ? ' on' : ''}" viewBox="0 0 100 100" aria-hidden="true"><clipPath id="${id}"><path d="${shape}"/></clipPath><g class="bod"><path d="${shape}" fill="#fff"/><g clip-path="url(#${id})"><rect class="fill" x="0" y="0" width="100" height="100" fill="#ff7d8c"/></g><path d="${shape}" fill="none" stroke="#17323a" stroke-width="4"/><g class="eyes" fill="#17323a"><circle cx="36" cy="54" r="5"/><circle cx="64" cy="54" r="5"/></g><path d="M43 65q7 7 14 0" fill="none" stroke="#17323a" stroke-width="3.6" stroke-linecap="round"/></g></svg>`;
  const el = t.content.firstChild; el.level = (l) => { $('.fill', el).style.transform = `translateY(${94 - 88 * l}px)`; }; el.level(level);
  return el;
}

let toastTimer;
/** Copies text. Browsers only offer their own way on secure addresses, so the older one is used on a home network. */
export function copy(words) {
  const done = () => toast('Copied');
  if (navigator.clipboard) { navigator.clipboard.writeText(words).then(done, () => toast('I could not copy that.')); return; }
  const box = h('textarea', { value: words, readOnly: true, style: 'position:fixed;opacity:0' }); document.body.append(box); box.select();
  if (document.execCommand('copy')) done(); else toast('I could not copy that.'); box.remove();
}
export function toast(msg, go) { const t = $('#toast'); t.replaceChildren(msg, ...(go ? [h('button', { onclick: () => { t.classList.remove('on'); nav(go); } }, 'View')] : [])); t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3500); }
