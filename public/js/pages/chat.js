// The chat. Its messages stay in this browser; photos are only kept until the page is reloaded.
import { api, guard } from '../api.js';
import { $, copy, h, pip, toast } from '../dom.js';
import { shrink, startWith } from '../media.js';
import { S } from '../state.js';

const KEY = 'pip-chat'; const photos = new Map(); let photo = null; let thinking = false;
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch { return []; } };
const keep = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(-100))); } catch { /* the chat still works, it is just not remembered */ } };
const IDEAS = ['Give me 3 reel ideas for a village kitchen', 'Naa beach photo ki manchi caption cheppu', 'Write a prompt for a cosy rainy evening photo'];
const flow = (id) => S.flows.find((f) => f.id === id && !f.missing.length);

/** Lines Pip marks as PROMPT: or SAY: get buttons that take them to a feature. */
function lineOf(line) {
  const m = /^[\s\d.)*•-]*(PROMPT|SAY)\**\s*:[\s*\"“]*(.+)$/i.exec(line); if (!m) return h('p', {}, line.replace(/\*\*(.+?)\*\*/g, '$1'));
  const words = m[2].replace(/\*\*|["”]$/g, '').trim(); const to = (id, label) => { const f = flow(id); return f && h('button', { onclick: () => startWith(f, [], words) }, `${f.emoji} ${label}`); };
  return h('div', { className: 'ready' }, h('p', {}, words), h('div', { className: 'chips' }, ...(m[1].toUpperCase() === 'SAY' ? [to('telugu-voice', 'Use as voice')] : [to('quick-create', 'Make this picture'), to('photo-to-video', 'Use for a video')]),
    h('button', { onclick: () => copy(words) }, 'Copy')));
}
/** An answer, with code in boxes of its own. Every second part between the ``` marks is code. */
const answer = (text) => text.split('```').flatMap((part, i) => {
  if (i % 2 === 0) return part.split('\n').filter((l) => l.trim()).map(lineOf);
  const code = part.replace(/^[\w+#.-]*\n/, '').trimEnd(); return [h('div', { className: 'code' }, h('pre', {}, h('code', {}, code)), h('button', { onclick: () => copy(code) }, 'Copy'))];
});
const bubble = (m) => h('div', { className: `msg ${m.me ? 'me' : 'pipsays'}` }, photos.has(m.at) && h('img', { src: photos.get(m.at), alt: 'Your photo' }), ...(m.me ? [h('p', {}, m.text)] : answer(m.text)));

export function chatPage() {
  const list = h('div', { className: 'talk', role: 'log', 'aria-live': 'polite' }); const box = h('textarea', { rows: 1, maxLength: 4000, placeholder: 'Ask Pip…', 'aria-label': 'Your message' });
  const send = h('button', { className: 'round send', type: 'submit', 'aria-label': 'Send' }, '↑'); const seen = h('div', { className: 'attached', hidden: true });
  const file = h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Add a photo', onchange: guard(async () => { if (file.files[0]) photo = await shrink(file.files[0]); file.value = ''; attached(); }) });
  const attached = () => { seen.hidden = !photo; if (photo) seen.replaceChildren(h('img', { src: URL.createObjectURL(photo), alt: 'Photo to send', onload: (e) => URL.revokeObjectURL(e.target.src) }), h('button', { type: 'button', 'aria-label': 'Remove the photo', onclick: () => { photo = null; attached(); } }, '✕')); };
  const show = () => {
    const all = load();
    list.replaceChildren(...(all.length ? all.map(bubble) : [h('div', { className: 'empty' }, pip(1), h('h2', {}, 'Ask me anything'), h('p', { className: 'dim' }, 'Ideas, captions, prompts, code or everyday questions. English, Telugu or Tinglish.'),
      h('div', { className: 'ideas' }, IDEAS.map((i) => h('button', { onclick: () => { box.value = i; form.requestSubmit(); } }, i))))]), thinking ? h('div', { className: 'msg pipsays wait' }, pip(0.6, true), h('span', { className: 'dim' }, 'Thinking…')) : '');
    clear.hidden = !all.length; send.disabled = thinking; if (all.length) requestAnimationFrame(() => { if (list.isConnected) scrollTo(0, document.body.scrollHeight); });
  };
  const clear = h('button', { className: 'more', onclick: (e) => { const b = e.target; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Clear it?'; return; } keep([]); photos.forEach((u) => URL.revokeObjectURL(u)); photos.clear(); delete b.dataset.sure; b.textContent = 'Clear chat'; show(); } }, 'Clear chat');
  const form = h('form', { className: 'composer', onsubmit: async (e) => {
    e.preventDefault(); const text = box.value.trim(); if (!text || thinking) return;
    const at = Date.now(); const before = load(); const mine = [...before, { me: true, text, at }]; const sent = photo;
    thinking = true; keep(mine); if (sent) photos.set(at, URL.createObjectURL(sent)); photo = null; box.value = ''; attached(); show();
    try {
      const image = sent ? (await api('uploads', { method: 'POST', raw: sent })).id : null;
      const { text: answer } = await api('chat', { method: 'POST', data: { messages: mine.slice(-12).map(({ me, text: t }) => ({ me, text: t })), image } });
      keep([...load(), { me: false, text: answer, at: Date.now() }]);
    } catch (x) { keep(before); photos.delete(at); photo = sent; toast(x.message); const b = $('.composer textarea'); if (b && !b.value) b.value = text; } finally { thinking = false; if (list.isConnected) { attached(); show(); } else if (ui()) ui().dispatchEvent(new Event('chat')); }
  } }, seen, h('div', { className: 'write' }, h('label', { className: 'round clip' }, h('span', { 'aria-hidden': 'true' }, '📷'), file), box, send));
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer: fine)').matches) { e.preventDefault(); form.requestSubmit(); } });
  const page = h('div', { className: 'chat' }, h('div', { className: 'split' }, h('span', { className: 'small dim' }, 'Kept only in this browser'), clear), list, form);
  page.addEventListener('chat', show); attached(); show(); return page;
}
const ui = () => $('.chat');
