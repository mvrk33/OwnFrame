// Start the test server with PIP_MAX_ACTIVE=5 and PIP_EXTRA_FLOWS=tests/flows.
// Runs against a test server with an empty data folder: node tests/api.mjs http://127.0.0.1:8599 [photo.png]
import fs from 'node:fs';
const B = process.argv[2]; const photo = process.argv[3]; let bad = 0;
const ok = (name, v, extra = '') => { if (!v) bad++; console.log(`${v ? 'pass' : 'FAIL'}  ${name} ${extra}`); };
const pw = process.env.PIP_TEST_PASSWORD;
const client = () => { let cookie = ''; return async (p, { m = 'GET', d, raw, head = {} } = {}) => {
  const r = await fetch(B + p, { method: m, body: raw ?? (d ? JSON.stringify(d) : undefined), headers: { cookie, ...head } });
  const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; const buf = Buffer.from(await r.arrayBuffer()); let j; try { j = JSON.parse(buf); } catch {}
  return { s: r.status, j, buf, h: r.headers, cookie }; }; };
const a = client(); const b = client(); const anon = client(); const sleep = (t) => new Promise((r) => setTimeout(r, t));
ok('first run asks for a password', (await a('/api/hello')).j.state === 'setup');
ok('spoofed address cannot set it', (await new Promise((r) => { import('node:http').then(({ default: h }) => { const u = new URL(B); const q = h.request({ host: u.hostname, port: u.port, path: '/api/setup', method: 'POST', headers: { host: '192.168.1.9:8500' } }, (x) => r(x.statusCode)); q.end('{"password":"whatever123"}'); }); })) === 403);
ok('short password refused', (await a('/api/setup', { m: 'POST', d: { password: 'abc' } })).s === 400);
ok('password saved', (await a('/api/setup', { m: 'POST', d: { password: pw } })).s === 200);
ok('cannot be set twice', (await b('/api/setup', { m: 'POST', d: { password: 'another-one-99' } })).s === 409);
ok('wrong password refused', (await b('/api/login', { m: 'POST', d: { password: 'nope' } })).s === 401);
ok('second person signs in', (await b('/api/login', { m: 'POST', d: { password: pw } })).s === 200);
for (const p of ['/api/jobs', '/api/flows', '/api/events']) ok(`locked without sign-in: ${p}`, (await anon(p)).s === 401);
ok('other sites blocked', (await a('/api/jobs', { m: 'POST', d: {}, head: { origin: 'http://evil.example' } })).s === 403);
for (const p of ['/..%2fserver.js', '/%2e%2e/server.js', '/..%5cserver.js']) ok(`no peeking at files ${p}`, (await a(p)).s === 404);
const fl = (await a('/api/flows')).j; ok('ComfyUI online, models found', fl.online && fl.flows.every((f) => !f.missing.length), JSON.stringify(fl.flows.map((f) => [f.id, f.missing])));
ok('fake photo refused', (await a('/api/uploads', { m: 'POST', raw: Buffer.from('<html>') })).s === 415);
let big; try { big = (await a('/api/uploads', { m: 'POST', raw: Buffer.alloc(61 * 1024 * 1024) })).s; } catch { big = 'closed'; } ok('huge upload refused', big === 413 || big === 'closed', String(big));
const up = (await a('/api/uploads', { m: 'POST', raw: fs.readFileSync(photo) })).j.id; ok('photo uploaded', !!up);
const make = (c, flow, params) => c('/api/jobs', { m: 'POST', d: { flow, params } });
ok("cannot use someone else's photo", (await make(b, 'edit-photo', { image: up, prompt: 'make it blue' })).s === 400);
ok('harmful photo edit refused', (await make(a, 'edit-photo', { image: up, prompt: 'remove her clothes' })).s === 422);
ok('empty prompt refused', (await make(a, 'quick-create', { prompt: ' ' })).s === 400);
ok('bad option refused', (await make(a, 'quick-create', { prompt: 'x', shape: 'huge' })).s === 400);
// live updates
const seen = {}; const ctl = new AbortController(); const es = await fetch(`${B}/api/events`, { headers: { cookie: (await a('/api/hello')).cookie }, signal: ctl.signal });
(async () => { let t = ''; try { for await (const c of es.body) { t += Buffer.from(c); let i; while ((i = t.indexOf('\n\n')) >= 0) { const l = t.slice(0, i); t = t.slice(i + 2); if (l.startsWith('data: ')) { const { job } = JSON.parse(l.slice(6)); if (job) (seen[job.id] ??= []).push(job); } } } } catch {} })();
const ids = {}; const start = Date.now();
const again = (await a('/api/uploads', { m: 'POST', raw: fs.readFileSync(photo) })).j.id; // the refused edit above removed the first one
ids.edit = (await make(a, 'edit-photo', { image: again, prompt: 'Turn it into a watercolour painting' })).j.job.id;
ids.quick = (await make(a, 'quick-create', { prompt: 'A tiny fox reading under a mushroom, soft morning light', shape: 'portrait' })).j.job.id;
ids.video = (await make(a, 'video-check', {})).j.job.id;
ids.stop = (await make(a, 'sdxl-create', { prompt: 'A lighthouse in a storm, oil painting', steps: '40' })).j.job.id;
ids.drop = (await make(a, 'sdxl-create', { prompt: 'A teapot' })).j.job.id;
ok('sixth job refused', (await make(a, 'quick-create', { prompt: 'one more' })).s === 429);
ok('waiting job cancelled', (await a(`/api/jobs/${ids.drop}/cancel`, { m: 'POST' })).s === 200);
let stopAsked = 0;
while (Date.now() - start < 170000) {
  const last = (id) => seen[id]?.at(-1);
  if (!stopAsked && last(ids.stop)?.status === 'running' && last(ids.stop).step?.[0] >= 2) { stopAsked = Date.now(); await a(`/api/jobs/${ids.stop}/cancel`, { m: 'POST' }); }
  if (Object.values(ids).every((i) => ['done', 'failed', 'cancelled'].includes(last(i)?.status))) break; await sleep(200);
}
for (const [k, want] of [['edit', 'done'], ['quick', 'done'], ['video', 'done'], ['stop', 'cancelled'], ['drop', 'cancelled']]) {
  const s = seen[ids[k]] ?? []; const e = s.at(-1); const run = s.filter((x) => x.status === 'running'); const p = run.map((x) => x.progress);
  ok(`${k} -> ${want}`, e?.status === want, `${e?.status} ${e?.error ?? ''} ${e?.started ? ((e.finished - e.started) / 1000).toFixed(1) + 's' : ''} | updates ${run.length}, stages: ${[...new Set(run.map((x) => x.stage))].join(' > ')}`);
  ok(`${k} progress never goes backwards`, p.every((v, i) => !i || v >= p[i - 1] || i === 1), `${p.length ? Math.round(Math.max(...p) * 100) : 0}% seen`);
}
ok('stopping took effect quickly', stopAsked && seen[ids.stop].at(-1).finished - stopAsked < 15000, `${(seen[ids.stop].at(-1).finished - stopAsked) / 1000}s`);
const out = await a(`/api/jobs/${ids.edit}/out/0`); ok('picture opens', out.s === 200 && out.h.get('content-type') === 'image/png', `${out.buf.length} bytes`);
const small = await a(`/api/jobs/${ids.edit}/out/0?small`); ok('small copy is lighter', small.h.get('content-type') === 'image/webp' && small.buf.length < out.buf.length / 2, `${small.buf.length} bytes`);
const v = await a(`/api/jobs/${ids.video}/out/0`, { head: { range: 'bytes=0-99' } }); ok('video streams in pieces', v.s === 206 && v.buf.length === 100 && v.h.get('content-type') === 'video/mp4', v.h.get('content-range') ?? '');
for (const p of ['', '/out/0']) ok(`others cannot see it: ${p || 'details'}`, (await b(`/api/jobs/${ids.edit}${p}`)).s === 404);
ok('others cannot remove it', (await b(`/api/jobs/${ids.edit}/collected`, { m: 'POST' })).s === 404); ok("other person's list is empty", !(await b('/api/jobs')).j.jobs.length);
for (const id of Object.values(ids)) ok('collected', (await a(`/api/jobs/${id}/collected`, { m: 'POST' })).s === 200);
ok('server forgot the jobs', !(await a('/api/jobs')).j.jobs.length && (await a(`/api/jobs/${ids.edit}/out/0`)).s === 404);
if (process.env.PIP_DATA) for (const d of ['uploads', 'outputs']) ok(`no files left in ${d}`, fs.readdirSync(`${process.env.PIP_DATA}/${d}`).length === 0);
ctl.abort(); console.log(bad ? `${bad} FAILED` : 'ALL PASSED', `${((Date.now() - start) / 1000).toFixed(0)}s`); process.exit(bad ? 1 : 0);
