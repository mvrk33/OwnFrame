// The database and the folders for files that are still being worked on.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { settings } from './config.js';

const dir = (n) => { const d = path.join(settings.data, n); fs.mkdirSync(d, { recursive: true }); return d; };
export const UPLOADS = dir('uploads');
export const OUTPUTS = dir('outputs');

const db = new DatabaseSync(path.join(settings.data, 'pip.db'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA secure_delete=ON;
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, owner TEXT, seen INTEGER);
CREATE TABLE IF NOT EXISTS uploads(id TEXT PRIMARY KEY, owner TEXT, ext TEXT, created INTEGER);
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, owner TEXT, flow TEXT, kind TEXT, params TEXT, status TEXT, error TEXT,
  created INTEGER, started INTEGER, finished INTEGER, outputs TEXT DEFAULT '[]');
CREATE INDEX IF NOT EXISTS jobs_owner ON jobs(owner, created DESC);
CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status, created);
CREATE TABLE IF NOT EXISTS usage(at INTEGER, owner TEXT, flow TEXT, event TEXT, ms INTEGER); -- never words or pictures
UPDATE jobs SET status='queued', started=NULL WHERE status='running';`);
const cache = new Map();
export const sql = (q) => { let s = cache.get(q); if (!s) cache.set(q, s = db.prepare(q)); return s; };
export const log = (owner, flow, event, ms = null) => sql('INSERT INTO usage VALUES(?,?,?,?,?)').run(Date.now(), owner, flow, event, ms);

export const setting = (k) => sql('SELECT value FROM settings WHERE key=?').get(k)?.value;
