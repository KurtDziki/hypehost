// Settings live in localStorage; your own audio files live in IndexedDB
// (on this device only — they are never uploaded anywhere).

const KEY = 'hypehost.v1';

export function loadSettings() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
}
export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage full / private mode */ }
}

let dbp;
function db() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open('hypehost', 2);
      r.onupgradeneeded = () => {
        const names = r.result.objectStoreNames;
        if (!names.contains('sounds')) r.result.createObjectStore('sounds');
        if (!names.contains('render')) r.result.createObjectStore('render');
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}
async function tx(mode, fn, store = 'sounds') {
  const d = await db();
  return new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req?.result);
    t.onerror = () => rej(t.error);
  });
}
// key = `${boardId}/${padId}`
export const putSound = (key, rec) => tx('readwrite', (s) => s.put(rec, key));
export const getSound = (key) => tx('readonly', (s) => s.get(key));
export const deleteSound = (key) => tx('readwrite', (s) => s.delete(key));
export const allSoundKeys = () => tx('readonly', (s) => s.getAllKeys());

// cache of built-in sounds already synthesized on this device (16-bit PCM)
export async function putRendered(key, buf) {
  const ch = [];
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const f = buf.getChannelData(c), i16 = new Int16Array(f.length);
    for (let i = 0; i < f.length; i++) i16[i] = Math.max(-1, Math.min(1, f[i])) * 32767;
    ch.push(i16);
  }
  return tx('readwrite', (s) => s.put({ sr: buf.sampleRate, ch }, key), 'render');
}
export async function getRendered(key) {
  const rec = await tx('readonly', (s) => s.get(key), 'render');
  if (!rec) return null;
  const buf = new AudioBuffer({ length: rec.ch[0].length, numberOfChannels: rec.ch.length, sampleRate: rec.sr });
  rec.ch.forEach((i16, c) => {
    const f = buf.getChannelData(c);
    for (let i = 0; i < i16.length; i++) f[i] = i16[i] / 32767;
  });
  return buf;
}
export async function pruneRendered(keep) {
  const keys = await tx('readonly', (s) => s.getAllKeys(), 'render');
  await Promise.all(keys.filter((k) => !keep(k)).map((k) => tx('readwrite', (s) => s.delete(k), 'render')));
}
