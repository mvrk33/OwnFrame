// What this browser knows: features, jobs and finished pictures.
import * as store from './store.js';
import { api } from './api.js';
import { toast } from './dom.js';
import { refreshTile } from './pages/gallery.js';
import { drawProgress } from './pages/item.js';
import { changed, drawBusy, itemAt, route } from './shell.js';

export const S = { flows: [], drafts: {}, jobs: new Map(), filter: 'all', online: true, maxFiles: 20, uploadMB: 60, picked: null, start: null, group: 'image', shown: 24, loaded: false, events: null };
export const isMedia = (f) => f.type === 'image' || f.type === 'video';
export const listOf = (v) => [v ?? []].flat(); // a field that takes many files holds one file or a list
export const isActive = (j) => j.status === 'queued' || j.status === 'running';
/** Features are grouped by what they start from, which their first photo or video field tells. */
export const GROUPS = { image: { name: 'Photo' }, video: { name: 'Video' }, words: { name: 'Words' } };
export const groupOf = (f) => f.fields.find(isMedia)?.type ?? 'words';
export const flowOf = (id) => S.flows.find((f) => f.id === id);

// Pictures come out of the browser's own storage as short-lived addresses.
const picUrls = new Map();
export async function pic(id, name) {
  const key = `${id}:${name}`;
  if (!picUrls.has(key)) { const b = await store.file(key); if (b && !picUrls.has(key)) picUrls.set(key, URL.createObjectURL(b)); }
  return picUrls.get(key);
}
export const forget = (id) => { for (const [k, u] of picUrls) if (!id || k.startsWith(`${id}:`)) { URL.revokeObjectURL(u); picUrls.delete(k); } };
export const fill = (el, id, name, tail = '') => { pic(id, name).then((u) => { if (u) el.src = u + tail; }, () => {}); return el; };
export const best = (j, n = 0) => (j.outputs[n]?.preview ? `small${n}` : `out${n}`);
export const secs = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`; };

export function take(job) { if (!S.jobs.get(job.id)?.mine) { job.skew = Date.now() - job.now; S.jobs.set(job.id, job); } }

/** Brings a finished job into this browser, then tells the server to delete its copy. */
const collecting = new Set();
async function collect(j) {
  if (collecting.has(j.id) || S.jobs.get(j.id)?.mine) return;
  collecting.add(j.id);
  try {
    const files = {}; let it = await store.item(j.id);
    if (!it) {
      for (const o of j.outputs) {
        for (const [name, q] of [[`out${o.n}`, ''], ...(o.preview ? [[`small${o.n}`, '?small']] : [])]) {
          const res = await fetch(`/api/jobs/${j.id}/out/${o.n}${q}`);
          if (!res.ok) throw new Error('missing');
          files[name] = await res.blob();
        }
      }
      const { now, skew, ahead, progress, stage, step, usual, ...keep } = j;
      it = { ...keep, name: flowOf(j.flow)?.name ?? 'Picture', keep: false, mine: true };
      await store.save(it, files);
    }
    S.jobs.set(it.id, it);
    await api(`jobs/${j.id}/collected`, { method: 'POST' }).catch(() => {}); // already gone, or tried again next time
    changed(it.id);
    if (route.page !== 'item' || route.id !== it.id) { if (it.status === 'done') toast(`Your ${word(it)} is ready!`, itemAt(it.id)); else if (it.status === 'failed') toast(it.error, itemAt(it.id)); }
  } catch (e) {
    const other = await store.item(j.id).catch(() => null); // another tab may have been quicker
    if (other) { S.jobs.set(j.id, other); changed(j.id); }
    else toast(e.name === 'QuotaExceededError' ? 'This browser is full. Delete some pictures, then reload.' : "I couldn't save that picture here yet. Reload to try again.");
  } finally { collecting.delete(j.id); }
}
export function status(j) {
  if (j.status === 'queued') return j.stage ?? (j.ahead ? `${j.ahead} ahead of you` : 'You are next');
  if (j.status === 'running') return j.stage + (j.step ? ` · step ${j.step[0]} of ${j.step[1]}` : '');
  return { done: 'Done', failed: 'Did not work', cancelled: 'Stopped' }[j.status];
}

export async function loadFlows() { const r = await api('flows'); Object.assign(S, { flows: r.flows, online: r.online, maxFiles: r.maxFiles, uploadMB: r.uploadMB }); }
export async function loadJobs() {
  const [mine, { jobs }] = await Promise.all([store.all().catch(() => { toast('This browser blocks storage, so pictures cannot be kept here.'); return []; }), api('jobs')]);
  S.jobs.clear(); mine.forEach((j) => S.jobs.set(j.id, j)); jobs.forEach(take); S.loaded = true; changed();
  for (const j of jobs) if (!isActive(j)) { S.jobs.get(j.id).mine = false; await collect(j); }
}
export function listen() {
  S.events?.close();
  const es = S.events = new EventSource('/api/events'); let first = true;
  es.onopen = () => { if (!first) { loadJobs().catch(() => {}); loadFlows().catch(() => {}); } first = false; };
  es.onmessage = (e) => {
    const { job, gone } = JSON.parse(e.data);
    if (gone) { // collected by this tab or another one
      if (!S.jobs.get(gone)?.mine && !collecting.has(gone)) store.item(gone).then((it) => { if (it) S.jobs.set(gone, it); else S.jobs.delete(gone); changed(gone); }, () => {});
      return;
    }
    const old = S.jobs.get(job.id); take(job);
    if (old?.mine) return;
    if (!isActive(job)) { collect(job); return; }
    if (!old || old.status !== job.status) { changed(job.id); return; }
    refreshTile(job); drawBusy(); if (route.page === 'item' && route.id === job.id) drawProgress(job);
  };
}
export const sorted = () => [...S.jobs.values()].sort((a, b) => b.created - a.created);
export const word = (j) => (j.kind === 'video' ? 'video' : 'picture');
