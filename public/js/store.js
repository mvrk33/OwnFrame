// The gallery lives here, in this browser (IndexedDB). "items" has the details, "files" the pictures.
let opening;
const open = () => opening ??= new Promise((yes, no) => {
  const r = indexedDB.open('pip-studio', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('items', { keyPath: 'id' }); r.result.createObjectStore('files'); };
  r.onsuccess = () => { r.result.onclose = () => { opening = null; }; yes(r.result); };
  r.onerror = () => { opening = null; no(r.error); };
});
async function tx(mode, fn) {
  const db = await open();
  return new Promise((yes, no) => {
    const t = db.transaction(['items', 'files'], mode, { durability: 'strict' }); let out;
    t.oncomplete = () => yes(out?.result); t.onabort = () => no(t.error ?? new Error('Not saved')); t.onerror = () => {};
    out = fn(t.objectStore('items'), t.objectStore('files'));
  });
}
const range = (id) => IDBKeyRange.bound(`${id}:`, `${id};`, false, true);
export const all = () => tx('readonly', (i) => i.getAll());
export const item = (id) => tx('readonly', (i) => i.get(id));
export const file = (key) => tx('readonly', (_, f) => f.get(key));
/** Saves details and files together: either everything is stored or nothing is. */
export const save = (it, files = {}) => tx('readwrite', (i, f) => { for (const [k, b] of Object.entries(files)) f.put(b, `${it.id}:${k}`); return i.put(it); });
export const putFile = (key, blob) => tx('readwrite', (_, f) => f.put(blob, key));
export const remove = (id) => tx('readwrite', (i, f) => { f.delete(range(id)); return i.delete(id); });
export const clear = () => tx('readwrite', (i, f) => { f.clear(); return i.clear(); });
