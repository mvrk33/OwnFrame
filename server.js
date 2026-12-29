// Pip Studio: a small dashboard in front of ComfyUI. Needs Node 24+, no packages.
// History lives in each visitor's browser. The server holds a job's photo, words and result
// only until that browser says it has saved them (or for keepHours, if it never does).
import http from 'node:http';
import path from 'node:path';
import { ROOT, settings } from './lib/config.js';
import { loadRules } from './lib/safety.js';
import { api } from './lib/api.js';
import { json, sendFile, Stop } from './lib/http.js';
import { startWorkers } from './lib/queue.js';
import { startTidying } from './lib/uploads.js';

const PUBLIC = path.join(ROOT, 'public');
const server = http.createServer(async (req, res) => {
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'no-referrer');
  res.setHeader('content-security-policy', "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'");
  try {
    const url = URL.parse(req.url, 'http://x');
    if (!url) throw new Stop(400, 'Bad address.');
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new Stop(405, 'Not allowed.');
    const file = path.join(PUBLIC, url.pathname === '/' ? 'index.html' : path.normalize(decodeURIComponent(url.pathname)));
    if (!file.startsWith(PUBLIC + path.sep)) throw new Stop(404, 'Not found.');
    return sendFile(req, res, file);
  } catch (e) {
    if (res.headersSent) return res.destroy();
    if (!(e instanceof Stop) && !(e instanceof URIError)) console.error('[http]', e);
    // Unread upload data would otherwise be taken for the next request.
    if (!req.complete) res.setHeader('connection', 'close');
    return json(res, { error: e instanceof Stop ? e.message : 'Something went wrong.' }, e.code >= 400 && e.code < 600 ? e.code : 500);
  }
});
loadRules(settings.rules);
startTidying();
server.listen(settings.port, settings.host, () => {
  console.log(`Pip Studio is ready at http://${settings.host === '0.0.0.0' ? 'localhost' : settings.host}:${settings.port}`);
  startWorkers();
});
