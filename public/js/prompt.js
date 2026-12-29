// The buttons under the words box: improve, save and saved words.
import { api, guard } from './api.js';
import { h, toast } from './dom.js';
import { isMedia, listOf } from './state.js';

/** Rewrites a short request in the box itself, so it can be read, changed or undone before anything is made. */
function improver(f, d, box) {
  let before = null;
  const put = (words) => { box.value = d.prompt = words; };
  // The words are already detailed, so the automatic step is switched off, and back on again with Undo.
  const auto = (v) => { const x = f.fields.find((y) => y.name === 'detail'); if (!x) return; d.detail = v; const i = x.options.findIndex((o) => o.value === v); const r = document.getElementsByName('f-detail')[i]; if (r) r.checked = true; };
  const undo = h('button', { type: 'button', hidden: true, onclick: () => { put(before.words); auto(before.detail); undo.hidden = true; } }, '↩ Undo');
  const go = h('button', {
    className: 'magic', type: 'button', disabled: f.missing.length > 0, onclick: guard(async () => {
      if (!box.value.trim()) { toast('Type a few words first.'); box.focus(); return; }
      go.disabled = box.readOnly = true; go.textContent = '✨ Thinking…'; const was = { words: box.value, detail: d.detail };
      try {
        const params = { ...d }; const files = f.fields.filter((x) => isMedia(x)); let several = false;
        for (const x of files) { const all = listOf(d[x.name]); several ||= all.length > 1; params[x.name] = all[0] ? (await api('uploads', { method: 'POST', raw: all[0] })).id : null; }
        const { words } = await api('improve', { method: 'POST', data: { flow: f.id, params } });
        before = was; put(words); auto('off'); undo.hidden = false;
        if (several) toast('Written from your first file. Check that it fits the others too.');
      } finally { go.disabled = box.readOnly = false; go.textContent = `✨ ${f.helper.label}`; }
    }),
  }, `✨ ${f.helper.label}`);
  return [go, undo];
}
/** Saved words stay in this browser only; they are never sent anywhere until you use them. */
const WORDS = 'pip-saved-words';
const savedWords = () => { try { const v = JSON.parse(localStorage.getItem(WORDS)); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []; } catch { return []; } };
function keepWords(list) { try { localStorage.setItem(WORDS, JSON.stringify(list.slice(0, 100))); return true; } catch { toast('This browser blocks storage, so words cannot be saved here.'); return false; } }
export function saveWords(words) {
  const w = words.trim(); if (!w) { toast('Type a few words first.'); return; }
  const list = savedWords(); if (keepWords([w, ...list.filter((x) => x !== w)])) toast(list.includes(w) ? 'Already saved' : 'Saved in this browser');
}
export function promptTools(f, d, box) {
  const list = h('div', { className: 'saved', hidden: true });
  const open = h('button', { type: 'button', 'aria-expanded': 'false', onclick: () => { list.hidden = !list.hidden; open.setAttribute('aria-expanded', String(!list.hidden)); } });
  const show = () => {
    const all = savedWords(); open.hidden = !all.length; open.textContent = `📂 Saved (${all.length})`; if (!all.length) list.hidden = true;
    list.replaceChildren(...all.map((w) => h('div', { className: 'savedrow' },
      h('button', { type: 'button', className: 'words', onclick: () => { box.value = d.prompt = w.slice(0, box.maxLength); list.hidden = true; open.setAttribute('aria-expanded', 'false'); box.focus(); } }, w),
      h('button', { type: 'button', className: 'gone', 'aria-label': 'Remove these saved words', onclick: () => { keepWords(savedWords().filter((x) => x !== w)); show(); } }, '✕'))));
  };
  show();
  return [h('div', { className: 'ideas' }, f.helper ? improver(f, d, box) : [], h('button', { type: 'button', onclick: () => { saveWords(box.value); show(); } }, '🔖 Save'), open), list];
}
