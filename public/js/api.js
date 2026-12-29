// Talking to the server.
import { toast } from './dom.js';
import { start } from './shell.js';

export async function api(path, { method = 'GET', data, raw } = {}) {
  let res;
  try {
    res = await fetch(`/api/${path}`, { method, body: raw ?? (data ? JSON.stringify(data) : undefined), headers: data ? { 'content-type': 'application/json' } : {} });
  } catch { throw new Error("I can't reach the laptop. Is it awake?"); }
  const out = await res.json().catch(() => ({}));
  if (res.status === 401 && !['login', 'hello'].includes(path)) { start(); }
  if (!res.ok) throw new Error(out.error ?? 'Something went wrong.');
  return out;
}
export const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message); } };
