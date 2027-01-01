import { COLS, Film, type Head } from './film.ts';
import { texts, type Fault, type Lang } from './words.ts';

/*
 * The file of a marked moment: { format, version, head, sum, packing, frames }. A file is not to be trusted: whatever does not fit is refused, nothing in it is ever run or taken for markup.
 * VERSION goes up when a column changes its meaning. A column that is only added leaves it alone, but must not be asked for in NEED, so that older files can still be read.
 */
export const FORMAT = 'noname-soccer/pozisyon', VERSION = 1, NOTE = 280;
const NEED = COLS, ROWS = 60 * 60, WIDTH = 2000, TEXT = 40e6;
/** `fault` = which sentence of words.ts explains it */
export class Broken extends Error { readonly fault: Fault; constructor(fault: Fault, detail = '') { super(detail ? `${fault}: ${detail}` : fault); this.name = 'Broken'; this.fault = fault; } }
type Bytes = Uint8Array<ArrayBuffer>;

/** two sums over every byte: they find damage and changes, they are no signature */
function digest(...parts: Bytes[]) { let a = 0x811c9dc5, b = 0x9e3779b9; for (const p of parts) for (let i = 0; i < p.length; i++) { a = Math.imul(a ^ p[i], 16777619); b = Math.imul(b ^ p[i], 0x5bd1e995); b ^= b >>> 15; } return [a, b].map((x) => (x >>> 0).toString(16).padStart(8, '0')).join(''); }
const raw = (f: Film): Bytes => new Uint8Array(f.data.buffer, f.data.byteOffset, f.data.byteLength), sumOf = (f: Film) => digest(new TextEncoder().encode(JSON.stringify(f.head)), raw(f));

/** Neighbours in time side by side, all first bytes of the numbers together, then all second ones, each as the difference to the one before: the same bytes in an order that packs into a third */
function weave(src: Bytes, rows: number, cols: number, back: boolean): Bytes {
  const out = new Uint8Array(src.length); let w = 0; for (let b = 0; b < 4; b++) for (let c = 0; c < cols; c++) { let last = 0; for (let r = 0, o = c * 4 + b; r < rows; r++, o += cols * 4, w++) { if (back) last = out[o] = src[w] + last; else { const v = src[o]; out[w] = v - last; last = v; } } } return out;
}
async function through(data: Bytes, s: CompressionStream | DecompressionStream, most: number): Promise<Bytes> {
  const parts: Uint8Array[] = [], from = new Blob([data]).stream().pipeThrough(s as ReadableWritablePair<Uint8Array, BufferSource>).getReader(); let n = 0;
  for (;;) { const { done, value } = await from.read(); if (done) break; n += value.length; if (n > most) { void from.cancel(); throw new Broken('size'); } parts.push(value); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
const to64 = (b: Bytes) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); }, from64 = (s: string): Bytes => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); return b; };

export async function pack(f: Film, squeeze = typeof CompressionStream !== 'undefined'): Promise<string> {
  const woven = weave(raw(f), f.head.rows, f.head.cols.length, false); return JSON.stringify({ format: FORMAT, version: VERSION, head: f.head, sum: sumOf(f), packing: squeeze ? 'gzip' : 'none', frames: to64(squeeze ? await through(woven, new CompressionStream('gzip'), Infinity) : woven) });
}
export async function unpack(text: string): Promise<Film> {
  if (text.length > TEXT) throw new Broken('size'); let o: Record<string, unknown>; try { o = Object(JSON.parse(text)); } catch { throw new Broken('json'); }
  if (o.format !== FORMAT) throw new Broken('format'); if (o.version !== VERSION) throw new Broken('version', String(o.version).slice(0, 20)); const head = check(o.head), size = head.rows * head.cols.length * 4;
  let woven: Bytes; if (typeof o.frames !== 'string' || (o.packing !== 'gzip' && o.packing !== 'none')) throw new Broken('shape', 'frames'); try { woven = from64(o.frames); if (o.packing === 'gzip') woven = await through(woven, new DecompressionStream('gzip'), size); } catch (e) { throw e instanceof Broken ? e : new Broken('sum'); }
  if (woven.length !== size) throw new Broken('size'); const f = new Film(head, new Float32Array(weave(woven, head.rows, head.cols.length, true).buffer)); if (sumOf(f) !== o.sum) throw new Broken('sum');
  for (let r = 1; r < head.rows; r++) if (f.v(r, 'tick') !== f.v(0, 'tick') + r) throw new Broken('gap', String(r)); return f;
}

/** everything the board and the tool rely on */
function check(x: unknown): Head {
  const h = Object(x) as Head, need = (ok: boolean, what: string) => { if (!ok) throw new Broken('shape', what); }, whole = (n: unknown, a: number, b: number) => Number.isInteger(n) && (n as number) >= a && (n as number) <= b, str = (s: unknown, most: number) => typeof s === 'string' && s.length <= most, list = (a: unknown, most: number, f: (v: unknown) => boolean) => Array.isArray(a) && a.length <= most && a.every(f), hue = (s: unknown) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s), flat = (o: unknown) => !!o && typeof o === 'object' && Object.values(o).every((v) => v === null || typeof v === 'boolean' || Number.isFinite(v) || str(v, 60));
  need(str(h.build, 80) && str(h.at, 40) && !Number.isNaN(Date.parse(h.at)), 'build'); need(str(h.note, NOTE), 'note'); need(whole(h.rows, 1, ROWS) && whole(h.mark, 0, h.rows - 1) && whole(h.fps, 1, 240), 'rows'); need(str(h.scene, 20), 'scene');
  need(list(h.cols, WIDTH, (c) => str(c, 24)) && new Set(h.cols).size === h.cols.length, 'cols'); const has = new Set(h.cols); for (const c of NEED) need(has.has(c), c); need(list(h.words, 5000, (w) => str(w, 60)) && list(h.keys, 30, (k) => str(k, 20)), 'words');
  need(flat(h.match) && list(h.seats, 2, (s) => s === 0 || s === 1), 'match'); need(flat(h.pitch) && (['HX', 'HZ', 'GW', 'GH', 'GD', 'BOXX', 'BOXZ', 'SIXX', 'SIXZ', 'SPOT', 'CIRC'] as const).every((k) => h.pitch[k] > 0 && h.pitch[k] < 200), 'pitch');
  need(Array.isArray(h.clubs) && h.clubs.length === 2 && h.clubs.every((c) => !!c && str(c.name, 40) && str(c.short, 8) && [c.shirt, c.number, c.gk, c.gkNumber].every(hue) && Array.isArray(c.men) && c.men.length === 11 && c.men.every((m) => !!m && whole(m.num, 0, 99) && str(m.name, 40) && str(m.role, 8))), 'clubs');
  need(list(h.events, 60000, (e) => Array.isArray(e) && e.length === 3 && whole(e[0], 0, h.rows - 1) && str(e[1], 24) && flat(e[2])), 'events'); return h;
}

/** one line without anything invisible in it */
export const tidy = (s: string) => s.replace(/[\p{Cc}\p{Cf}\s]+/gu, ' ').trim().slice(0, NOTE);
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'takim', two = (n: number) => String(n).padStart(2, '0');
/** pozisyon_simsek-ronin_2-1_63dk_2026-12-25_21-30-05.json: the match, the score and the minute of the marked moment, and when it was marked. In English moment_simsek-ronin_2-1_63min_... */
export function fileName(f: Film, lang: Lang = 'tr') {
  const { clubs, mark, at } = f.head, d = new Date(at), c = f.clock(mark), T = texts(lang).naming; return `${T.kind}_${slug(clubs[0].name)}-${slug(clubs[1].name)}_${f.score(mark)}_${c === 'P' ? T.pens : c + T.min}_${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}_${two(d.getHours())}-${two(d.getMinutes())}-${two(d.getSeconds())}.json`;
}
/** A moment that was saved in another language, called as it is in this one. A name that is not from fileName() stays as it is */
export function renamed(name: string, lang: Lang) {
  const T = texts(lang).naming; for (const { kind, min, pens } of [texts('tr').naming, texts('en').naming]) {
    const m = new RegExp(`^${kind}_(.+_\\d+-\\d+)_(?:([\\d+]+)${min}|${pens})_([\\d_-]+\\.json)$`).exec(name); if (m) return `${T.kind}_${m[1]}_${m[2] ? m[2] + T.min : T.pens}_${m[3]}`;
  }
  return name;
}
