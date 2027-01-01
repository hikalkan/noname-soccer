// the recordings of one commentator (art/pack_commentary.py): an index and one blob of small Ogg Opus files. Fifteen hundred seconds of speech would fill a phone, so only the packed bytes stay in memory: a sentence is decoded when the commentator takes it on, a moment before he says it, and the last ones are kept. The blob is read as it comes in, the lines a match needs most are at its beginning: he starts to talk long before all of it is there
import type { Lang } from './settings.ts';
import type { Line, Shelf } from './commentator.ts';

interface Take { o: number; n: number; d: number; t: string }
type Takes = Record<string, Take[]>;
const FILES: Record<Exclude<Lang, 'off'>, string> = { tr: 'voice', en: 'voice-en' };
/** Opus is made of this rate. KEEP = seconds of speech that stay decoded, 200 KB each */
const RATE = 48000, KEEP = 45;
/** English takes that run on into the first sound of the next sentence, and where their own words are over, s. Place and length tell the take: in a pack made anew nothing is cut by mistake */
const SPILLS = [{ o: 259594, d: 1.64, end: 1.56 } /* goal 14 */, { o: 271799, d: 1.408, end: 1.305 } /* goal 15 */, { o: 5827930, d: 1.589, end: 1.46 } /* penalty_up 3 */], FALL = 0.012;
/** a short smooth fall to silence at `end`. The recording stays as long as it was, and so does the timetable of the commentator */
const hushFrom = (b: AudioBuffer, end: number) => { const a = b.getChannelData(0), z = Math.round(end * b.sampleRate), n = Math.round(FALL * b.sampleRate); for (let i = 1; i <= n; i++) a[z - n + i - 1] *= (1 + Math.cos((Math.PI * i) / n)) / 2; a.fill(0, z); };

export class Voice implements Shelf {
  readonly index: Takes; private bytes: Uint8Array<ArrayBuffer>; private got = 0; private ctx = new OfflineAudioContext(1, 1, RATE);
  /** decoded, the one that was asked for last at the end */ private kept = new Map<string, AudioBuffer>(); /** being decoded, and those that cannot be */ private busy = new Set<string>(); private lost = new Set<string>();
  private constructor(index: Takes) { this.index = index; this.bytes = new Uint8Array(Math.max(...Object.values(index).flat().map((e) => e.o + e.n))); }

  /** there as soon as he can say something; the rest comes in behind it, until the signal calls it off */
  static async load(lang: Exclude<Lang, 'off'>, signal: AbortSignal): Promise<Voice> {
    const name = FILES[lang], get = async (ext: string) => { const r = await fetch(`${import.meta.env.BASE_URL}assets/${name}.${ext}`, { signal, priority: 'low', cache: 'no-cache' /* index and blob belong together */ }); if (!r.ok || !r.body) throw new Error(`${name}.${ext}: ${r.status}`); return r; };
    const [index, blob] = await Promise.all([get('json').then((r) => r.json() as Promise<Takes>), get('bin')]), v = new Voice(index), all = blob.body!.getReader(), [kind, [first]] = Object.entries(index)[0];
    const more = async () => { const { done, value } = await all.read(); if (done ? v.got < v.bytes.length : v.got + value.length > v.bytes.length) throw new Error(`${name}.bin: dizindeki boyda değil`); if (done) return false; v.bytes.set(value, v.got); v.got += value.length; return true; };
    while (v.got < first.o + first.n) await more(); v.keep(kind + 0, await v.decode(first));      // a browser that cannot decode this has no commentator
    void (async () => { while (await more()); })().catch((e) => { if (!signal.aborted) console.warn('spiker kayıtlarının tamamı gelmedi', e); }); return v;
  }
  private async decode(e: Take) { const b = await this.ctx.decodeAudioData(this.bytes.buffer.slice(e.o, e.o + e.n)), spill = SPILLS.find((s) => s.o === e.o && s.d === e.d); if (spill) hushFrom(b, spill.end); return b; }
  private keep(id: string, b: AudioBuffer) { this.kept.delete(id); this.kept.set(id, b); let sum = 0; for (const x of this.kept.values()) sum += x.duration; for (const [k, x] of this.kept) { if (sum <= KEEP) break; sum -= x.duration; this.kept.delete(k); } }

  has({ kind, i }: Line) { const e = this.index[kind]?.[i]; return !!e && e.o + e.n <= this.got && !this.lost.has(kind + i); }
  ready({ kind, i }: Line) { return this.kept.has(kind + i); }
  /** he is going to say this */
  fetch(l: Line) {
    const id = l.kind + l.i; if (this.kept.has(id) || this.busy.has(id) || !this.has(l)) return; this.busy.add(id);
    this.decode(this.index[l.kind][l.i]).then((b) => this.keep(id, b), (e) => { this.lost.add(id); console.warn(`${id}: kayıt çözülemedi`, e); }).finally(() => this.busy.delete(id));
  }
  /** he says it now */
  take({ kind, i }: Line): AudioBuffer | null { const b = this.kept.get(kind + i); if (!b) return null; this.keep(kind + i, b); return b; }
}
