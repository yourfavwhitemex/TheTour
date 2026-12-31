/** Small key-value layer over IndexedDB. Falls back to memory if the browser blocks storage. */
type Area = 'rows' | 'pending' | 'meta'
let dbp: Promise<IDBDatabase | null> | null = null
export let storageWorks = true
const open = () => dbp ??= new Promise(res => {
  try {
    const r = indexedDB.open('golffellas', 1)
    r.onupgradeneeded = () => { for (const a of ['rows', 'pending', 'meta']) r.result.createObjectStore(a) }
    r.onsuccess = () => res(r.result); r.onerror = r.onblocked = () => { storageWorks = false; res(null) }
  } catch { storageWorks = false; res(null) }
})
export async function loadAll<T>(area: Area): Promise<[string, T][]> {
  await (recovered ??= recover()); const db = await open(); if (!db) return []
  return new Promise(res => { const t = db.transaction(area), s = t.objectStore(area), k = s.getAllKeys(), v = s.getAll(); t.oncomplete = () => res((k.result as string[]).map((x, i) => [x, v.result[i] as T])); t.onerror = () => res([]) })
}
// IndexedDB finishes a moment after the tap. Until it does, a copy sits in localStorage, which is instant,
// so closing the app right after a score cannot lose it. Leftover copies are replayed on the next open.
const J = 'gf-journal-'; let seq = Date.now(), recovered: Promise<void> | null = null
const journal = (items: [Area, string, unknown][]): string | null => { if (items.some(i => i[1].startsWith('char:'))) return null; try { const k = J + String(seq++).padStart(16, '0'), v = JSON.stringify(items.map(i => i[2] === undefined ? [i[0], i[1]] : i)); if (v.length > 400000) return null; localStorage.setItem(k, v); return k } catch { return null } }
const settle = (k: string | null) => { try { if (k) localStorage.removeItem(k) } catch { /* storage blocked */ } }
async function recover() {
  try { for (const k of Object.keys(localStorage).filter(k => k.startsWith(J)).sort()) { await commit(JSON.parse(localStorage.getItem(k)!)); settle(k) } } catch { /* nothing to replay */ }
}
/** Writes land together or not at all. undefined deletes. */
export async function write(items: [Area, string, unknown][]): Promise<void> {
  if (!items.length) return
  const k = journal(items); await commit(items); settle(k)
}
async function commit(items: [Area, string, unknown?][]): Promise<void> {
  const db = await open(); if (!db) return
  return new Promise((res, rej) => {
    const t = db.transaction([...new Set(items.map(i => i[0]))], 'readwrite')
    for (const [a, k, v] of items) v === undefined ? t.objectStore(a).delete(k) : t.objectStore(a).put(v, k)
    t.oncomplete = () => res(); t.onerror = t.onabort = () => { storageWorks = false; rej(t.error) }
  })
}
