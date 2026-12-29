// Makes a talking photo through a running dashboard: node tests/talk.mjs http://127.0.0.1:8595 photo.png out.mp4 "words" [voice] [mood]
// Use a photo of somebody who agreed, or who is not real. Password: PIP_TEST_PASSWORD, or a new one on an empty data folder.
import fs from 'node:fs';
const [, , B, src, out, prompt, voice = 'Ahana', mood = ''] = process.argv; const password = process.env.PIP_TEST_PASSWORD ?? 'test-pass-123'; let cookie = '';
const call = async (p, d, raw) => { const r = await fetch(B + p, { method: d || raw ? 'POST' : 'GET', headers: { cookie }, body: raw ?? (d && JSON.stringify(d)) }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; const b = Buffer.from(await r.arrayBuffer()); let j; try { j = JSON.parse(b); } catch { /* a file */ } return { s: r.status, j, b }; };
const { state } = (await call('/api/hello')).j; await call(state === 'setup' ? '/api/setup' : '/api/login', { password });
const upload = async () => (await call('/api/uploads', null, fs.readFileSync(src))).j.id;
const no = await call('/api/jobs', { flow: 'talking-photo', params: { image: await upload(), prompt, voice, mood } }); console.log(no.s === 400 ? 'pass' : 'FAIL', 'refused without the consent box:', no.j.error);
const made = await call('/api/jobs', { flow: 'talking-photo', params: { image: await upload(), prompt, voice, mood, agreed: true, seed: 7 } }); if (made.s !== 201) { console.log('REFUSED', made.s, made.j.error); process.exit(1); }
let j; let said = ''; const t = Date.now(); const s = () => `${((Date.now() - t) / 1000).toFixed(0)}s`; do { await new Promise((r) => { setTimeout(r, 500); }); j = (await call(`/api/jobs/${made.j.job.id}`)).j.job; if (j.stage && j.stage !== said) { said = j.stage; console.log(s(), `${Math.round((j.progress ?? 0) * 100)}%`, said); } } while (['queued', 'running'].includes(j.status) && Date.now() - t < 45 * 60000);
console.log(j.status, s(), j.error ?? '', j.params.spoken ?? ''); if (j.status === 'done') fs.writeFileSync(out, (await call(`/api/jobs/${j.id}/out/0`)).b); await call(`/api/jobs/${j.id}/collected`, {}); process.exit(j.status === 'done' ? 0 : 1);
