// The form of a feature, built from its fields.
import * as store from '../store.js';
import { api } from '../api.js';
import { h, toast } from '../dom.js';
import { pickField, videoField } from '../media.js';
import { grid } from './gallery.js';
import { promptTools } from '../prompt.js';
import { itemAt, nav } from '../shell.js';
import { isMedia, listOf, S, sorted, take } from '../state.js';

export function makePage(f) {
  const d = S.drafts[f.id] ??= Object.fromEntries(f.fields.map((x) => [x.name, x.default ?? null])); d.versions ??= 1;
  const err = h('p', { className: 'error', role: 'alert', hidden: true });
  const many = f.fields.find((x) => x.many); const btn = h('button', { className: 'go' });
  // Anything that needs time holds the button, so two things ending in any order cannot leave it stuck.
  let held = f.missing.length ? 1 : 0; btn.hold = (on) => { held += on ? 1 : -1; btn.disabled = held > 0; }; btn.disabled = held > 0;
  let sum; const several = f.fields.some((x) => x.type === 'seed'); // features with chance in them can make several versions
  btn.label = () => { const n = Math.max(1, many ? listOf(d[many.name]).length : 1) * (d.versions ?? 1); btn.textContent = n > 1 ? `${f.action} (${n})` : f.action; sum?.(); };
  // The form shows what every request needs. The rest waits under Options, which says what is chosen now.
  const main = f.fields.filter((x) => !x.advanced && (x.type !== 'choice' || x.menu || x.main)); const extras = f.fields.filter((x) => !x.advanced && !main.includes(x)); const now = h('span', { className: 'small dim' });
  sum = () => { now.textContent = [...extras.map((x) => { const o = x.options.find((y) => y.value === d[x.name]); return x.brief ? `${x.brief} ${o?.label.toLowerCase()}` : o?.label; }), several && d.versions > 1 && `${d.versions} versions`].filter(Boolean).join(' · '); };
  const form = h('form', {
    className: 'form', noValidate: true,
    onsubmit: async (e) => {
      e.preventDefault(); if (btn.disabled) return;
      btn.hold(true); btn.textContent = 'Sending…'; err.hidden = true;
      // Several files make one job each, all with the same words and choices.
      const list = many ? listOf(d[many.name]) : []; const made = []; const times = d.versions ?? 1; const total = Math.max(1, list.length) * times;
      try {
        if (total > S.maxFiles) throw new Error(`That makes ${total}. The most at once is ${S.maxFiles}.`);
        for (const one of (list.length ? list : [null]).flatMap((x) => Array(times).fill(x))) {
          if (total > 1) btn.textContent = `Sending ${made.length + 1} of ${total}…`;
          const { versions, ...mine } = many ? { ...d, [many.name]: one } : d;
          if (mine.seed && times > 1) mine.seed = String(Number(mine.seed) + (made.length % times)); // a fixed seed would make them all the same
          const params = { ...mine }; const files = f.fields.filter((x) => isMedia(x) && mine[x.name]);
          for (const x of files) params[x.name] = (await api('uploads', { method: 'POST', raw: mine[x.name] })).id;
          const { job } = await api('jobs', { method: 'POST', data: { flow: f.id, params } }); made.push(job);
          for (const x of files) await store.putFile(`${job.id}:in-${x.name}`, mine[x.name]).catch(() => {});
          take(job);
        }
        if (made.length > 1) { S.filter = 'all'; nav('#/gallery'); toast(`${made.length} added. They run one after another.`); } else nav(itemAt(made[0].id));
      } catch (x) {
        if (made.length && many) d[many.name] = list.slice(Math.ceil(made.length / times)); // only the ones not sent stay picked
        form.redo?.(); err.textContent = made.length ? `${made.length} of ${total} were added. ${list.length > 1 ? 'The rest are still picked. ' : ''}${x.message}` : x.message; err.hidden = false;
      } finally { btn.hold(false); btn.label(); }
    },
  }, h('div', { className: 'panel' }, h('p', { className: 'dim' }, f.tagline),
    !S.online && h('p', { className: 'note' }, 'ComfyUI is not open on the laptop. This will wait in line until it is.'),
    f.missing.length > 0 && h('p', { className: 'note' }, f.missing.includes('voice') ? 'The voice is not running. On the laptop, double-click get-voice.bat in the OwnFrame folder once, then start-ownframe.bat.' : `This needs ${f.missing.length} model file${f.missing.length > 1 ? 's' : ''} that ${f.missing.length > 1 ? 'are' : 'is'} not installed yet. On the laptop, double-click get-models.bat in the OwnFrame folder.`),
    main.map((x) => field(x, d, btn, f)),
    (extras.length > 0 || several) && h('details', { className: 'options' }, h('summary', {}, h('span', { className: 'grow' }, 'Options'), now), extras.map((x) => field(x, d, btn, f)), several && field({ name: 'versions', type: 'choice', label: 'How many versions?', options: [1, 2, 4].map((v) => ({ value: v, label: String(v) })) }, d, btn), f.fields.filter((x) => x.advanced).map((x) => field(x, d, btn)))),
  h('div', { className: 'dock' }, err, btn));
  btn.label(); form.redo = () => form.querySelectorAll('.drop').forEach((x) => x.redo?.());
  return h('div', { className: 'duo' }, form, latest(f));
}
export function latest(f) {
  const mine = sorted().filter((j) => j.flow === f.id).slice(0, 12);
  return h('aside', { className: 'latest' }, h('h2', {}, 'Made with this'), mine.length ? grid(mine) : h('p', { className: 'dim' }, 'Nothing yet. Your results will show up here.'));
}

/** The lines of a dropdown, under headings when the options have a `group`. */
function menu(options, picked) {
  const line = (o) => h('option', { value: o.value, selected: picked === o.value }, o.label); const groups = [...new Set(options.map((o) => o.group))];
  return groups.flatMap((g) => { const lines = options.filter((o) => o.group === g).map(line); return g ? h('optgroup', { label: g }, lines) : lines; });
}
function field(x, d, btn, f) {
  const id = `f-${x.name}`;
  if (x.type === 'choice' && x.menu) {
    return h('div', { className: 'field' }, h('label', { htmlFor: id }, x.label), h('select', { id, onchange: (e) => { d[x.name] = e.target.value; } }, menu(x.options, d[x.name])));
  }
  if (x.type === 'choice') {
    return h('fieldset', { className: 'field' }, h('legend', {}, x.label), h('div', { className: 'choices' }, x.options.map((o) => h('label', {},
      h('input', { type: 'radio', name: id, checked: d[x.name] === o.value, onchange: () => { d[x.name] = o.value; btn.label(); } }), h('span', {}, o.label)))));
  }
  if (x.type === 'confirm') {
    return h('label', { className: 'confirm' }, h('input', { type: 'checkbox', id, checked: d[x.name] === true, onchange: (e) => { d[x.name] = e.target.checked; } }), h('span', {}, x.label));
  }
  if (x.type === 'seed') {
    return h('div', { className: 'field' }, h('label', { htmlFor: id }, x.label), h('input', { type: 'text', id, inputMode: 'numeric', placeholder: 'Random', value: d[x.name] ?? '', oninput: (e) => { d[x.name] = e.target.value.trim(); } }),
      h('span', { className: 'small dim' }, 'The same number and words give the same picture.'));
  }
  if (x.type === 'image' || x.pick) return pickField(x, d, id, btn, f);
  if (x.type === 'video') return videoField(x, d);
  const box = h('textarea', { id, rows: x.advanced ? 2 : 3, maxLength: x.max ?? 1000, placeholder: x.placeholder ?? '', value: d[x.name] ?? '', oninput: (e) => { d[x.name] = e.target.value; } });
  return h('div', { className: 'field' }, h('label', { htmlFor: id }, x.label), box, f && x.name === 'prompt' && promptTools(f, d, box),
    x.ideas && h('div', { className: 'ideas' }, x.ideas.map((i) => h('button', { type: 'button', onclick: () => { box.value = d[x.name] = i; box.focus(); } }, i))));
}
