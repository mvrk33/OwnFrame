// The chat page. Nothing is stored: the browser sends the recent messages along each time.
import { addDetail } from './detail.js';
import { Stop } from './http.js';

const RECENT = 12; const LONGEST = 4000;
/** The recent messages, checked: [{ me: true, text }, { me: false, text }]. The last one is the question. */
export function cleanMessages(given) {
  const list = (Array.isArray(given) ? given : []).slice(-RECENT).map((m) => ({ me: !!m?.me, text: String(m?.text ?? '').trim().slice(0, LONGEST) })).filter((m) => m.text);
  if (!list.at(-1)?.me) throw new Stop(400, 'Type something first.');
  return list;
}
export function chatGraph(messages, image, n) {
  const question = messages.at(-1).text; const before = messages.slice(0, -1).map((m) => `${m.me ? 'Person' : 'Pip'}: ${m.text}`).join('\n');
  const prompt = before ? `The conversation so far:\n${before}\n\nThe person now says:\n${question}` : question;
  const { extra } = addDetail({ prompt, detail: 'on' }, n, image ? ['seen', 0] : null, ['chat'], 'translator', 'stable_diffusion');
  return { ...(image && { seen: n('LoadImage', { image }) }), ...extra, said: n('PreviewAny', { source: ['detailed', 0] }) };
}
