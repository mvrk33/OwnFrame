// The password and sign-in. Each browser gets its own private owner ID; network addresses never identify anyone.
import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { settings } from './config.js';
import { setting, sql } from './db.js';

const hashToken = (t) => createHash('sha256').update(t).digest('hex');
export const hashPassword = (pw, salt = randomBytes(16)) => `${salt.toString('hex')}:${scryptSync(pw, salt, 64).toString('hex')}`;
export const checkPassword = (pw) => { const [s, h] = setting('password').split(':'); return timingSafeEqual(scryptSync(pw, Buffer.from(s, 'hex'), 64), Buffer.from(h, 'hex')); };
export const fails = new Map(); // ip -> { n, until }
// Inside Docker every visitor seems to come from Docker itself, so trust the published address instead.
const loopback = /^(::1|127\.|::ffff:127\.)/;
export const isLocal = (req) => loopback.test(settings.bind ?? req.socket.remoteAddress) && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '');

export function whoIs(req) {
  const token = /(?:^|;\s*)pip=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1];
  if (!token) return null;
  const s = sql('SELECT * FROM sessions WHERE hash=?').get(hashToken(token));
  if (!s) return null;
  if (Date.now() - s.seen > 3600000) sql('UPDATE sessions SET seen=? WHERE hash=?').run(Date.now(), s.hash);
  return s;
}
export function signIn(res) {
  const token = randomBytes(32).toString('base64url');
  sql('INSERT INTO sessions VALUES(?,?,?)').run(hashToken(token), randomUUID(), Date.now());
  res.setHeader('set-cookie', `pip=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${60 * 86400}`);
}
