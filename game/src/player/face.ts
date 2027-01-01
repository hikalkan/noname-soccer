import type { Quaternion } from 'three';
import { clamp, clamp01, lerp, Rng, smooth } from '../core/math.ts';
import { Gaze } from './gaze.ts';

export type Mood = 'calm' | 'run' | 'strain' | 'strike' | 'pain' | 'joy' | 'sad' | 'shout' | 'shock' | 'angry' | 'stare';

/** everything a face can do, with its limits. The first sixteen are the four vectors of the shader (player/visage.ts), the last two bend the neck */
const LIMITS = {
  jaw: [0, 1], corner: [-1, 1], /** thin and stretched, or pursed */ wide: [-1, 1], /** upper lip: shows the teeth */ upper: [0, 1],
  inner: [-1, 1], outer: [-1, 1], /** brows pulled together */ knit: [0, 1], /** lower lip: down, or pressed */ lower: [-1, 1],
  /** the upper lid, radians downwards */ lid: [-0.2, 0.62], /** the lower one, upwards */ low: [-0.1, 0.28], /** gaze, tangents: his left, up */ gx: [-0.42, 0.42], gy: [-0.3, 0.3],
  blood: [0, 1], /** one side does more than the other */ lop: [-0.7, 0.7], /** eyes turned inwards for something near */ cross: [0, 0.05], cheek: [0, 1],
  /** chin down */ nod: [-1, 1], /** head to his left */ tilt: [-1, 1],
} as const;
export type Channel = keyof typeof LIMITS;
export type Shape = Partial<Record<Channel, number>>;
export const CHANNELS = Object.keys(LIMITS) as Channel[], AT = Object.fromEntries(CHANNELS.map((c, i) => [c, i])) as Record<Channel, number>;
const N = CHANNELS.length, LO = CHANNELS.map((c) => LIMITS[c][0]), HI = CHANNELS.map((c) => LIMITS[c][1]);
export const shape = (s: Shape): Float32Array => Float32Array.from(CHANNELS, (c) => s[c] ?? 0);

/** a replay keeps six numbers per face: three channels of eight bits share one, which a float32 holds exactly */
export const PACKED = N / 3;
export function pack(ch: ArrayLike<number>, out: Float32Array) {
  for (let i = 0; i < PACKED; i++) { let s = 0; for (let j = i * 3 + 2; j >= i * 3; j--) s = s * 256 + Math.round(clamp01((ch[j] - LO[j]) / (HI[j] - LO[j])) * 255); out[i] = s; }
}
export function unpack(v: ArrayLike<number>, o: number, ch: Float32Array) {
  for (let i = 0; i < PACKED; i++) { let s = v[o + i]; for (let j = i * 3; j < i * 3 + 3; j++) { ch[j] = lerp(LO[j], HI[j], (s % 256) / 255); s = Math.floor(s / 256); } }
}

/** one way to wear a mood. `talk`: how hard mouth and head work at words */
interface Look { v: Float32Array; talk: number; /** looks at nobody */ away: boolean; /** seconds into the mood from which and up to which it is worn: a feeling hits him, then he shows it, then it sinks in */ from: number; to: number }
const wear = (s: Shape, o: Partial<Look> = {}): Look => ({ v: shape(s), talk: 0, away: false, from: 0, to: Infinity, ...o }), away = { away: true };
/** Nobody has only one smile: every mood has several faces, and each man goes through those of the moment in his own order. The sculpt lets the corners of the mouth hang by 2 to 3 mm: `corner` about 0.3 is a mouth at rest */
export const LOOKS: Record<Mood, Look[]> = {
  calm: [
    wear({ corner: 0.28, wide: 0.06, low: 0.02 }),
    wear({ corner: 0.22, wide: 0.10, lower: -0.22, inner: -0.18, knit: 0.12, low: 0.04 }),
    wear({ jaw: 0.05, corner: 0.26, wide: 0.05, upper: 0.06, inner: 0.06, low: 0.01 }),
    wear({ corner: 0.38, inner: 0.10, outer: 0.12, cheek: 0.08, lop: 0.2 })],
  run: [
    wear({ jaw: 0.08, corner: 0.24, wide: 0.12, upper: 0.12, inner: -0.22, knit: 0.18, low: 0.05, cheek: 0.10 }),
    wear({ jaw: 0.09, corner: 0.26, wide: -0.12, upper: 0.05, inner: -0.14, knit: 0.14, low: 0.03 })],
  strain: [
    wear({ jaw: 0.08, corner: 0.02, wide: 0.68, upper: 0.42, inner: -0.70, outer: -0.25, knit: 0.75, lower: 0.48, lid: 0.09, low: 0.15, cheek: 0.60, blood: 0.35 }),
    wear({ corner: 0.04, wide: 0.24, inner: -0.60, outer: -0.10, knit: 0.60, lower: -0.62, lid: 0.06, low: 0.12, cheek: 0.40, blood: 0.30 }),
    wear({ jaw: 0.24, wide: 0.22, upper: 0.32, inner: -0.45, outer: 0.10, knit: 0.45, lower: 0.30, low: 0.09, cheek: 0.30, blood: 0.30 })],
  strike: [
    wear({ jaw: 0.05, corner: -0.12, wide: 0.78, upper: 0.55, inner: -0.95, outer: -0.20, knit: 0.95, lower: 0.55, lid: 0.12, low: 0.18, cheek: 0.65, blood: 0.40, nod: 0.25 }),
    wear({ corner: -0.28, wide: 0.12, inner: -0.92, outer: 0.10, knit: 0.90, lower: -0.95, lid: 0.10, low: 0.16, cheek: 0.45, blood: 0.35, nod: 0.30 }),
    wear({ jaw: 0.16, corner: -0.10, wide: -0.55, inner: -0.95, outer: 0.15, knit: 0.90, lower: 0.15, lid: 0.12, low: 0.16, cheek: 0.35, blood: 0.35, nod: 0.20 })],
  pain: [
    wear({ jaw: 0.14, corner: -0.28, wide: 0.82, upper: 0.75, inner: -0.45, outer: -0.45, knit: 1, lower: 0.60, lid: 0.52, low: 0.22, cheek: 1, blood: 0.45, nod: 0.25, tilt: 0.35 }, { to: 1.8 }),
    wear({ jaw: 0.46, corner: -0.35, wide: 0.35, upper: 0.50, inner: 0.60, outer: -0.45, knit: 0.85, lower: 0.35, lid: 0.50, low: 0.18, cheek: 0.80, blood: 0.55, nod: -0.55, tilt: -0.25 }, { talk: 0.2, to: 2.6 }),
    wear({ jaw: 0.03, corner: -0.20, wide: 0.70, upper: 0.62, inner: 0.35, outer: -0.30, knit: 0.90, lower: 0.65, lid: 0.24, low: 0.20, cheek: 0.75, blood: 0.40, nod: 0.30 }, { ...away, from: 1.2 })],
  joy: [
    wear({ jaw: 0.44, corner: 0.72, wide: 0.62, upper: 0.55, inner: -0.42, outer: 0.18, knit: 0.30, lower: 0.42, lid: 0.04, low: 0.17, cheek: 0.95, blood: 0.50, nod: -0.22 }, { talk: 0.2 }),       // a roar, but a happy one
    wear({ jaw: 0.31, corner: 1, wide: 0.50, upper: 0.40, inner: 0.16, outer: 0.30, lower: 0.12, lid: 0.13, low: 0.21, cheek: 1, blood: 0.35, nod: -0.15, tilt: 0.25 }, { talk: 0.3 }),                 // laughter
    wear({ jaw: 0.13, corner: 0.92, wide: 0.72, upper: 0.50, outer: 0.22, lower: 0.26, lid: 0.05, low: 0.15, cheek: 0.90, blood: 0.25, lop: 0.12, tilt: -0.2 }),                                       // beaming
    wear({ jaw: 0.28, corner: 0.76, wide: 0.20, upper: 0.34, inner: 0.70, outer: 0.90, lower: 0.12, lid: -0.09, low: 0.08, cheek: 0.55, blood: 0.30, nod: -0.05 }, { to: 1.8 }),                       // did you see that?
    wear({ jaw: 0.38, corner: 0.85, wide: 0.42, upper: 0.46, inner: 0.34, outer: 0.05, knit: 0.12, lower: 0.22, lid: 0.47, low: 0.22, cheek: 1, blood: 0.55, nod: -0.75 }, { talk: 0.15 }),             // to the sky, eyes shut
    wear({ corner: 0.88, wide: 0.42, upper: 0.10, inner: -0.22, outer: 0.26, lower: -0.12, lid: 0.10, low: 0.15, cheek: 0.80, blood: 0.20, lop: 0.36, nod: 0.10, tilt: 0.3 }, { from: 1.4 })],          // he knew it all along: lips closed, one corner first
  sad: [
    wear({ jaw: 0.17, corner: -0.34, wide: 0.10, upper: 0.12, inner: 1, outer: 0.34, knit: 0.42, lower: 0.12, lid: -0.09, nod: -0.05 }, { to: 1 }),                                                      // no... he still looks where it happened
    wear({ jaw: 0.03, corner: -0.52, wide: 0.48, upper: 0.34, inner: 0.72, outer: -0.40, knit: 0.85, lower: 0.10, lid: 0.44, low: 0.16, cheek: 0.42, gy: -0.10, nod: 0.40 }, { ...away, to: 1.3 }),     // he does not want to see it
    wear({ jaw: 0.03, corner: -0.72, wide: -0.08, inner: 0.90, outer: -0.38, knit: 0.50, lower: -0.20, lid: 0.12, low: 0.04, gy: -0.16, nod: 0.45, tilt: 0.25 }, { ...away, from: 0.8 }),
    wear({ corner: -0.78, wide: 0.15, inner: 0.78, outer: -0.42, knit: 0.72, lower: -0.90, lid: 0.23, low: 0.10, cheek: 0.12, gy: -0.20, nod: 0.65 }, { ...away, from: 0.8 }),
    wear({ jaw: 0.13, corner: -0.32, inner: 0.95, outer: 0.05, knit: 0.30, lid: -0.02, gy: 0.12, nod: -0.50, tilt: -0.2 }, { ...away, from: 1, to: 4 }),
    wear({ jaw: 0.07, corner: -0.24, wide: -0.46, inner: 0.60, outer: -0.20, knit: 0.35, lid: 0.26, low: 0.05, gy: -0.12, nod: 0.30 }, { ...away, from: 1.8 })],                                        // a long breath out: that was that
  shout: [
    wear({ jaw: 0.34, corner: -0.10, wide: 0.12, upper: 0.32, inner: -0.45, outer: 0.20, knit: 0.45, lower: 0.42, low: 0.06, cheek: 0.20, blood: 0.35, nod: -0.10 }, { talk: 0.75 }),
    wear({ jaw: 0.30, wide: -0.15, upper: 0.22, inner: 0.35, outer: 0.60, lower: 0.30, lid: -0.05, blood: 0.30, nod: -0.20 }, { talk: 0.7 })],
  shock: [
    wear({ jaw: 0.32, corner: -0.10, wide: -0.25, upper: 0.10, inner: 1, outer: 1, knit: 0.10, lower: 0.15, lid: -0.17, low: -0.05, nod: -0.25 }, { to: 1.2 }),
    wear({ jaw: 0.10, corner: -0.40, wide: 0.42, upper: 0.30, inner: 0.95, outer: 0.45, knit: 0.55, lower: 0.40, lid: -0.12, cheek: 0.20, nod: -0.10, tilt: 0.3 }, { from: 0.4 }),
    wear({ jaw: 0.20, corner: 0.02, wide: -0.12, inner: 0.70, outer: 0.72, knit: 0.38, lower: -0.10, lid: -0.05, low: 0.04, nod: 0.12, tilt: -0.2 }, { from: 1.2 })],                                   // it cannot be, and yet it is
  angry: [
    wear({ jaw: 0.14, corner: -0.35, wide: 0.35, upper: 0.52, inner: -1, outer: -0.10, knit: 1, lower: 0.42, lid: 0.05, low: 0.12, cheek: 0.30, blood: 0.55, nod: 0.20 }, { talk: 0.6, to: 3.5 }),
    wear({ corner: -0.38, wide: 0.12, inner: -0.95, outer: 0.05, knit: 0.90, lower: -0.80, lid: 0.07, low: 0.14, cheek: 0.20, blood: 0.50, nod: 0.35 }, { from: 1.5 }),                                  // he swallows the rest
    wear({ jaw: 0.24, corner: -0.20, wide: 0.10, upper: 0.40, inner: -0.60, outer: 0.65, knit: 0.60, lower: 0.35, lid: -0.05, blood: 0.45, tilt: 0.35 }, { talk: 0.7, to: 2.2 })],
  stare: [
    wear({ corner: 0.08, wide: 0.08, inner: -0.66, outer: -0.12, knit: 0.55, lower: -0.42, lid: 0.06, low: 0.08, nod: 0.25 }),
    wear({ corner: 0.32, inner: -0.42, outer: 0.12, knit: 0.30, lower: -0.15, lid: 0.10, low: 0.11, cheek: 0.18, lop: 0.62, nod: 0.12, tilt: 0.3 }),
    wear({ jaw: 0.06, corner: 0.20, wide: -0.18, upper: 0.08, inner: -0.45, outer: -0.15, knit: 0.40, lower: 0.16, lid: 0.05, low: 0.06, nod: 0.18 })],
};
/** how fast a channel arrives, per second: brows and lids lead, the mouth follows, blood is slow. Letting go takes longer */
const RATE = shape({ jaw: 20, corner: 13, wide: 15, upper: 15, inner: 17, outer: 16, knit: 15, lower: 15, lid: 24, low: 18, blood: 2, lop: 6, cross: 18, cheek: 12, nod: 7, tilt: 5 });
/** these hit a man like a blow; there is no time to blink */
const SUDDEN = new Set<Mood>(['shock', 'pain', 'strike', 'joy']), SHUT = 0.59, /** m from the middle of his face to each eye */ APART = 0.0318;
/** whoever runs now faster, now slower does not change his face with every step: s he keeps one of these at least */
const WORK = new Set<Mood>(['calm', 'run', 'strain']), SETTLE = 0.45;
/**
 * actors.glare() asks a second time within the frame, for the lens, and always with this breath. That wish wins and time passes only once:
 * otherwise his eyes end up halfway between the ball and you, looking at nothing.
 */
const LENS = 0.5;
/** a blink: 70 ms to close, more than twice as long to open */
export const lidAt = (t: number) => (t < 0 || t > 0.27 ? 0 : t < 0.07 ? smooth(0, 0.07, t) : 1 - smooth(0.095, 0.27, t));

const W = new Float32Array(N);      // what the face at hand should look like; scratch, shared by all

/** the small muscles: what the mood asks for, how this man does it, and everything a living face does on the side */
export class Face {
  /** packed channels, what a replay remembers */ v = new Float32Array(PACKED);
  /** the face as it is seen */ readonly ch = new Float32Array(N);
  private goal = new Float32Array(N); private raw = new Float32Array(N);        // two steps from wish to skin, so that nothing starts or stops with a jerk; raw knows no blinks
  private r: Rng; private t: number; private skip = false; private mood: Mood = 'calm'; private i = 0; private left = 0; private force = 1; private wind = 0.2;
  private wait: number; private blink = 1; private twice = false; private eyes: Gaze; /** seconds in this mood, by his own clock */ private since = 9;
  /** habits: how much he shows, which side leads, how heavy his lids are, which face comes first, how quickly he gets over things */
  private me: { show: number; lop: number; heavy: number; first: number; pace: number };
  constructor(seed = Math.random()) {
    const r = (this.r = new Rng(1 + seed * 4e9)); this.t = r.range(0, 40); this.wait = r.range(0.4, 4); this.eyes = new Gaze(r);
    this.me = { show: r.range(0.84, 1.12), lop: r.range(-0.28, 0.28), heavy: r.range(-0.03, 0.06), first: r.int(0, 11), pace: r.range(0.85, 1.2) }; pack(this.ch, this.v);
  }

  /** gx, gy: where the eyes would have to turn, tangents in the space of his head; `head` = how that is turned in the world, `dist` = m to what he looks at, `keen` = his eyes do not tire of it */
  update(dt: number, mood: Mood, tired: number, gx: number, gy: number, head?: Quaternion, dist = 9, keen = false) {
    const lens = tired === LENS; if (lens) this.skip = true; else if (this.skip) { this.skip = false; return; } if (dt <= 0) return;
    if (WORK.has(mood) && WORK.has(this.mood) && this.since < SETTLE) mood = this.mood;
    const { r, me, ch, goal, raw } = this, set = LOOKS[mood], t = (this.t += dt), easy = mood === 'calm' || mood === 'run', sudden = SUDDEN.has(mood), fresh = mood !== this.mood; this.since = fresh ? 0 : this.since + dt * me.pace;
    if (fresh || (this.left -= dt) < 0 || this.since >= set[this.i % set.length].to) {
      this.i = this.next(set, fresh ? me.first + r.int(0, 1) : this.i + 1); this.mood = mood; this.left = easy ? r.range(2.5, 6) : r.range(1.1, 2.6); this.force = me.show * r.range(0.9, 1.08);
      if (fresh && sudden) this.wait = Math.max(this.wait, 0.7);
    }
    if (!lens) this.wind += (tired - this.wind) * (1 - Math.exp(-dt * 0.35)); const L = set[this.i % set.length], talk = L.talk, force = this.force * (easy || mood === 'stare' ? 1 : lerp(1.05, 0.88, smooth(0.6, 3.5, this.since)) /* the first moment is the strongest */); for (let k = 0; k < N; k++) W[k] = L.v[k] * force;

    // ---- words: syllables with a pause now and then, wide and round vowels in turn
    const gate = talk && smooth(-0.35, 0.25, Math.sin(t * 1.7 + me.first) + 0.6 * Math.sin(t * 2.9)), syl = gate * (0.5 + 0.5 * Math.sin(t * 13.5 + 1.6 * Math.sin(t * 3.1))), hush = talk * (1 - syl);
    W[AT.jaw] *= 1 - 0.72 * hush; W[AT.upper] *= 1 - 0.35 * hush; W[AT.lower] *= 1 - 0.4 * hush; W[AT.wide] += talk * 0.42 * gate * Math.sin(t * 4.7 + 1); W[AT.inner] += talk * 0.16 * syl; W[AT.outer] += talk * 0.18 * syl; W[AT.nod] += talk * 0.30 * (syl - 0.4);
    // ---- breath: a tired man breathes through his mouth, and it shows in his colour
    const breath = 0.5 + 0.5 * Math.sin(t * lerp(2.2, 6.2, this.wind)), puff = easy ? smooth(0.25, 0.95, this.wind) : 0;
    W[AT.jaw] += puff * (0.05 + 0.11 * breath); W[AT.upper] += puff * 0.10 * breath; W[AT.lower] += puff * 0.10; W[AT.wide] -= puff * 0.08 * (1 - breath); W[AT.nod] += puff * 0.10 * (breath - 0.5); W[AT.blood] = Math.max(W[AT.blood], 0.55 * smooth(0.45, 1, this.wind));
    // ---- never quite still, never quite even
    W[AT.corner] += 0.05 * Math.sin(t * 0.61); W[AT.inner] += 0.07 * Math.sin(t * 0.47 + 2); W[AT.outer] += 0.06 * Math.sin(t * 0.39); W[AT.lop] = L.v[AT.lop] * (me.lop < 0 ? -1 : 1) + me.lop + 0.08 * Math.sin(t * 0.33);
    W[AT.tilt] = W[AT.tilt] * (me.first % 2 ? 1 : -1) + 0.10 * Math.sin(t * 0.52 + me.first); W[AT.cross] = lens ? 0.029 : clamp(APART / dist, 0.005, 0.029);
    this.look(dt, L, lens, gx, gy, head, keen); const high = this.eyes.toY; W[AT.lid] += me.heavy - 0.72 * high; W[AT.low] += 0.25 * high;                      // the lids go up and down with the eye

    for (let k = 0; k < N; k++) {
      if (k === AT.gx || k === AT.gy) continue; const y = clamp(W[k], LO[k], HI[k]), e = 1 - Math.exp(-dt * RATE[k] * (Math.abs(y) > Math.abs(raw[k]) ? (sudden ? 1.5 : 1) : k === AT.jaw || k === AT.lid ? 1 : 0.55));
      goal[k] += (y - goal[k]) * e; raw[k] += (goal[k] - raw[k]) * e;
    }
    // ---- blinks: with a jump of the eyes, rarely while something matters, sometimes twice
    this.blink += dt; if (this.blink > 0.28 && (this.wait -= dt) < 0) {
      this.blink = 0; this.twice = !this.twice && r.chance(0.14); this.wait = this.twice ? 0.03 : r.range(1.6, 5.2) * (mood === 'stare' || mood === 'shock' || mood === 'strike' ? 1.7 : mood === 'sad' ? 0.7 : 1);
    }
    const b = lidAt(this.blink); ch.set(raw); ch[AT.lid] = lerp(raw[AT.lid], SHUT, b); ch[AT.low] = lerp(raw[AT.low], 0.10, b); pack(ch, this.v);
  }

  /** the first of his faces from the i-th on whose moment this is */
  private next(set: Look[], i: number) { for (let k = i; k < i + set.length; k++) { const L = set[k % set.length]; if (this.since >= L.from && this.since < L.to) return k; } return i; }

  /** what his eyes are to be on: who looks at nobody only half turns to it. A long jump often takes a blink along */
  private look(dt: number, L: Look, lens: boolean, gx: number, gy: number, head?: Quaternion, keen = false) {
    const { raw, eyes } = this, own = L.v[AT.gy]; if (!lens) { if (L.away) { gx = clamp(gx, -0.5, 0.5) * 0.3 + 0.12 * Math.sin(this.t * 0.4); gy = own + clamp(gy, -0.3, 0.3) * 0.25; } else gy += own * 0.4; }
    if (eyes.step(dt, gx, gy, lens ? 0.006 : 0.016, head, keen) > 0.30 && this.wait > 0.25 && this.r.chance(0.55)) this.wait = 0; raw[AT.gx] = eyes.x; raw[AT.gy] = eyes.y;
  }
}
