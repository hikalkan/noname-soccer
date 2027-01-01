import type { Piece } from './webm.ts';

/** more than this is never kept, whatever the encoder does with the rate it was asked for */
export const CAP = 40 * 1048576;
/** seconds of sound that may lie around without a picture */
const SLACK = 4;
/** a packet of sound, in seconds */
const PACKET = 0.02;

/** The last seconds of the match, already encoded. It is always cut in front of a key picture: whatever is still there can be shown from its first frame on */
export class Reel {
  private v: Piece[] = []; private a: Piece[] = []; /** what it holds in memory */ bytes = 0;
  get length() { return this.v.length; }
  clear() { this.v = []; this.a = []; this.bytes = 0; }
  video(p: Piece) { this.v.push(p); this.bytes += p.data.length; }
  audio(p: Piece) { this.a.push(p); this.bytes += p.data.length; }
  private drop(L: Piece[], n: number) { for (const p of L.splice(0, n)) this.bytes -= p.data.length; }

  /** lets go of what nobody needs who begins at `from` or later. Returns what it still goes back to */
  trim(from: number) {
    const { v, a } = this; let n = 0, gone = 0; for (let i = 1; i < v.length; i++) { gone += v[i - 1].data.length; if (v[i].key && (v[i].t <= from || this.bytes - gone > CAP)) n = i; }
    this.drop(v, n); const old = Math.max(v[0]?.t ?? -Infinity, from - SLACK), k = a.findIndex((p) => p.t >= old); this.drop(a, k < 0 ? a.length : k); return old;
  }
  /** where a film can begin that should begin at `from`: on a key picture, never before `since`. null = nowhere */
  start(from: number, since: number): number | null { let at: number | null = null; for (const p of this.v) if (p.key && p.t >= since - 1e-3) { if (at !== null && p.t > from) break; at = p.t; } return at; }
  /** the encoders have delivered everything up to here */
  past(t: number) { return (this.v.at(-1)?.t ?? -Infinity) >= t && (this.a.at(-1)?.t ?? -Infinity) >= t - PACKET; }
  /** the pieces from one moment to another, on a clock that begins at 0. The data itself is shared, not copied */
  cut(from: number, to: number) {
    const own = (L: Piece[], long: number) => L.filter((p) => p.t >= from - 1e-3 && p.t + long < to + 1e-3).map((p) => ({ ...p, t: Math.max(0, p.t - from) })); return { video: own(this.v, 2e-3), audio: own(this.a, PACKET) };
  }
}
