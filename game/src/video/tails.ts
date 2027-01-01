// How the sound of a film begins and ends. A sentence of the commentator is in it from its first word to its last or not at all: the film waits a little for one that is nearly over, and leaves out
// what does not fit, down to the stands stepping back for him. Everything on the clock of the film. Pure, tools/tails.ts takes it through both commentators and whole celebrations
import { clamp, smooth } from '../core/math.ts';

/** a sentence, seconds. torn = somebody has cut him off, cry = one long GOOOL, that may fade away anywhere */
export interface Said { from: number; to: number; torn: boolean; cry: boolean }
/** Sound as it came in: n samples that are heard from sample `at` of the film on, and begin at i in each part of pcm. The parts, all of one length: left, right, and the same two without the commentator, unless there is no difference */
export interface Take { at: number; n: number; i: number; pcm: Float32Array<ArrayBuffer> }

/** seconds: of the stands after his last word, twice as much if the film has waited for him anyway, but he has not taken his next breath by then; and how much longer the film may get for his sake */
export const TAIL = 0.15, GRACE = 2;
/** fades at both ends of a film, the last one gets shorter if he has only just finished, but never shorter than LEAST. A cry that long is worth keeping although it fades away */
const IN = 0.1, OUT = 0.6, LEAST = 0.04, CRY = 1;
/** a sentence is left out from this long before it until HOLD after it, when the last of a cut one has died away. Then it takes BACK, and he can go on */
const INTO = 0.02, HOLD = 0.08, BACK = 0.16;
/** samples between two points of a fade */
const STEP = 240;

/** Where a film ends that wants to end at `want`. The scene goes on up to `last` so far, `over` = and no further. null = that is not known yet */
export function ending(said: readonly Said[], want: number, last: number, over: boolean): number | null {
  const q = said.find((q) => !q.torn && q.from < want && q.to + TAIL > want), end = q ? q.to + clamp(q.to - want, TAIL, TAIL * 2) : want; if (end > want + GRACE) return want; return last >= end ? end : over ? want : null;
}

/** the sentences that are not whole in a film from one moment to another */
export const broken = (said: readonly Said[], from: number, to: number) => said.filter((q) => q.to > from && q.from < to && (q.torn || q.from < from || (q.to > to - LEAST && !(q.cry && to - q.from > CRY))));

/** how loud the film is at t, and how much of the commentator is in it: both 0..1 */
export interface Shape { level: (t: number) => number; voice: (t: number) => number }
export function shape(said: readonly Said[], from: number, to: number): Shape {
  const out = broken(said, from, to), last = said.reduce((m, q) => (q.to <= to && !out.includes(q) ? Math.max(m, q.to) : m), from), fade = clamp(to - last, LEAST, OUT);
  return { level: (t) => smooth(from, from + IN, t) * (1 - smooth(to - fade, to, t)), voice: (t) => out.reduce((v, q) => v * (1 - smooth(q.from - INTO, q.from, t) * (1 - smooth(q.to + HOLD, q.to + HOLD + BACK, t))), 1) };
}
/** is there any film in which this moment is heard without him? */
export const spoken = (said: readonly Said[], from: number, to: number) => said.some((q) => q.from - INTO < to && q.to + HOLD + BACK > from);

/** n samples of the film from sample `from` on: all of the left side, then the right one. `part` = the length of a part of pcm */
export function weave(tape: readonly Take[], part: number, rate: number, from: number, n: number, { level, voice }: Shape): Float32Array<ArrayBuffer> {
  const out = new Float32Array(n * 2);
  for (const { at, n: long, i, pcm } of tape) {
    const bare = pcm.length > part * 2 ? part * 2 : 0; let a = Math.max(at, from), g = level(a / rate), v = voice(a / rate);
    for (const z = Math.min(at + long, from + n); a < z; ) {
      const b = Math.min(z, a + STEP), len = b - a, g1 = level(b / rate), v1 = voice(b / rate), dg = (g1 - g) / len, dv = (v1 - v) / len, plain = g === 1 && g1 === 1 && v === v1 && (v === 1 || v === 0);
      for (let side = 0; side < 2; side++) {
        const o = a - from + side * n, p = i + a - at + side * part, q = p + bare; if (plain) { const s = v ? p : q; out.set(pcm.subarray(s, s + len), o); continue; }
        for (let k = 0; k < len; k++) { const w = v + dv * k; out[o + k] = (g + dg * k) * (pcm[p + k] * w + pcm[q + k] * (1 - w)); }
      }
      a = b; g = g1; v = v1;
    }
  }
  return out;
}
