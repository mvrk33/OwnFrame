// Quick check of a fresh container: node tests/docker.mjs http://127.0.0.1:8599 [after]
const [, , B, after] = process.argv; import fs from 'node:fs';
const jar = process.env.PIP_JAR; let cookie = after ? fs.readFileSync(jar, 'utf8') : ''; let bad = 0;
const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'pass ' : 'FAIL ', n, x); };
const call = async (p, d) => { const r = await fetch(B + p, { method: d ? 'POST' : 'GET', headers: { cookie }, body: d && JSON.stringify(d) }); const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; return { s: r.status, j: await r.json().catch(() => null) }; };
if (after) ok('still signed in after restart', (await call('/api/hello')).j.state === 'in');
else {
  ok('asks for first password', (await call('/api/hello')).j.state === 'setup');
  ok('password saved', (await call('/api/setup', { password: process.env.PIP_TEST_PASSWORD })).s === 200); fs.writeFileSync(jar, cookie);
  await new Promise((r) => setTimeout(r, 1500)); const f = (await call('/api/flows')).j; ok('reaches ComfyUI on Windows', f.online && f.flows.every((x) => !x.missing.length), f.flows.map((x) => x.id).join());
  const { job } = (await call('/api/jobs', { flow: 'quick-create', params: { prompt: 'A paper-craft city with little trains' } })).j; let j; const t = Date.now();
  do { await new Promise((r) => setTimeout(r, 500)); j = (await call(`/api/jobs/${job.id}`)).j.job; } while (['queued', 'running'].includes(j.status) && Date.now() - t < 80000);
  ok('picture made', j.status === 'done', `${(Date.now() - t) / 1000}s ${j.error ?? ''}`); ok('collected', (await call(`/api/jobs/${job.id}/collected`, {})).s === 200);
}
process.exit(bad ? 1 : 0);
