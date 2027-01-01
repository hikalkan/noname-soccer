/** what the list shows of a saved moment, and its file */
export interface Kept { id: number; at: string; name: string; match: string; clock: string; note: string; data: Blob }
/** how many this browser keeps, the oldest goes first */
export const KEEP = 24;
const STORE = 'marks', PATIENCE = 8000;
const asked = <T>(q: IDBRequest<T>) => new Promise<T>((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
/** a browser that never answers must not hold up the match */
const soon = <T>(p: Promise<T>) => { let t = 0; return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error('timeout')), PATIENCE) as unknown as number; })]).finally(() => clearTimeout(t)); };

/** the saved moments in this browser's own database. Nothing leaves the computer */
export class Shelf {
  private db: Promise<IDBDatabase> | null = null;
  private open() {
    return (this.db ??= new Promise<IDBDatabase>((ok, no) => {
      const q = indexedDB.open('noname-soccer-pozisyon', 1); q.onupgradeneeded = () => q.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true }); q.onerror = () => no(q.error); q.onblocked = () => no(new Error('blocked'));
      q.onsuccess = () => { const db = q.result; db.onversionchange = () => { db.close(); this.db = null; }; db.onclose = () => { this.db = null; }; ok(db); };
    }).catch((e) => { this.db = null; throw e; }));
  }
  /** Resolves only when the browser says that it is on the disk */
  put(m: Omit<Kept, 'id'>) {
    return soon(this.open().then((db) => new Promise<void>((ok, no) => {
      const t = db.transaction(STORE, 'readwrite', { durability: 'strict' }), s = t.objectStore(STORE), all = (s.add(m), s.getAllKeys()); all.onsuccess = () => { for (const k of all.result.slice(0, -KEEP)) s.delete(k); };
      t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error ?? new Error('abort'));
    })));
  }
  /** the newest first */
  all() { return soon(this.open().then((db) => asked<Kept[]>(db.transaction(STORE).objectStore(STORE).getAll())).then((L) => L.reverse())); }
  count() { return soon(this.open().then((db) => asked(db.transaction(STORE).objectStore(STORE).count()))); }
  drop(id: number) { return soon(this.open().then((db) => new Promise<void>((ok, no) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).delete(id); t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error); }))); }
}
/** hands a file to the browser. Whether it ends up on the disk is between the browser and whoever sits there, the page is never told */
export function download(name: string, data: Blob) { const a = document.createElement('a'), url = URL.createObjectURL(data); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000); }
