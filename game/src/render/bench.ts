import * as THREE from 'three';
import { clamp, clamp01, damp, DEG, hypot, lerp, Rng, smooth, TAU, V3, wrapPi } from '../core/math.ts';
import type { Kit, Team } from '../player/kit.ts';
import { light } from '../player/wardrobe.ts';
import { SKINS } from '../player/view.ts';
import { airU, STANDS } from './daylight.ts';
import { BAY } from './stadium.ts';
import { BASE, CREST, CRESTS, NEWS, type Mood, type News } from './supporters.ts';

/*
 * The two dugouts, let into the front of the far stand between the painted sheets: the home side left of the halfway line, the visitors right of it.
 * Glass stands where the wall was, and everything behind it stays under the line at which perimeter.ts turns the ball round, so it never flies through anybody.
 * The people have a real skeleton. It is worked out here, a few numbers a man, and one draw call bends the same body for all of them. What they feel
 * comes from the mood of the crowd: the same news, only that these know each other, sit side by side and each need their own time to get up.
 */

// ------------------------------------------------------------------ the skeleton
/** pelvis, spine, chest, neck, head, then upper arm, forearm, hand and thigh, shin, foot, the left one first */
const CHEST = 2, HEAD = 4, ARM = [5, 8], LEG = [11, 14], BONES = 17;
/** metres of a man of 1.80: half the hips, height of the hip joints, thigh, shin, ankle over the ground; from pelvis to spine, chest, neck and head; half the shoulders and how high they are on the chest; upper arm, forearm; middle of the skull over its joint */
export const BODY = { hip: 0.092, stand: 0.93, thigh: 0.44, shin: 0.405, ankle: 0.085, up: [0.12, 0.17, 0.275, 0.09], wide: 0.182, high: 0.205, arm: 0.285, fore: 0.265, skull: 0.1 };
/** a seat: how far behind his feet he sits, and how high */
const SEAT = { z: -0.42, y: 0.5 };

export class Rig {
  readonly o = Array.from({ length: BONES }, () => V3()); readonly q = Array.from({ length: BONES }, () => new THREE.Quaternion());
  private e = new THREE.Euler(0, 0, 0, 'YXZ'); private m = new THREE.Matrix4(); private w = V3(); private n = V3(); private x = V3(); private y = V3(); private z = V3(); private t = new THREE.Quaternion();
  /** how a bone is turned: forward, to his left, over to one side */
  turn(i: number, pitch: number, yaw: number, roll = 0) { this.q[i].setFromEuler(this.e.set(pitch, yaw, roll)); }
  /** where a point is that belongs to a bone */
  on(i: number, x: number, y: number, z: number, out: THREE.Vector3) { return out.set(x, y, z).applyQuaternion(this.q[i]).add(this.o[i]); }
  /** spine, chest, neck and head, each on top of the one before */
  stack() { const [a, b, c, d] = BODY.up, o = this.o; this.on(0, 0, a, 0, o[1]); this.on(1, 0, b, 0, o[2]); this.on(2, 0, c, -0.01, o[3]); this.on(3, 0, d, 0.008, o[4]); }
  /** Two bones of l and m metres from where bone i begins to `to`, or as far towards it as they reach, knee or elbow on the side of `hint`. Hand or foot goes on the way the second one points */
  limb(i: number, to: THREE.Vector3, l: number, m: number, hint: THREE.Vector3) {
    const a = this.o[i], w = this.w.subVectors(to, a), D = clamp(w.length(), 0.08, (l + m) * 0.9999), x = (D * D + l * l - m * m) / (2 * D); w.normalize(); this.n.copy(hint).addScaledVector(w, -hint.dot(w)).normalize(); this.x.crossVectors(w, this.n);
    this.o[i + 1].copy(a).addScaledVector(w, x).addScaledVector(this.n, Math.sqrt(Math.max(0, l * l - x * x))); this.o[i + 2].copy(a).addScaledVector(w, D); this.lay(i); this.lay(i + 1); this.q[i + 2].copy(this.q[i + 1]);
  }
  /** both bones of a limb turn round the same axis, so neither of them ever twists */
  private lay(i: number) { this.y.subVectors(this.o[i + 1], this.o[i]).normalize(); this.z.crossVectors(this.x, this.y); this.q[i].setFromRotationMatrix(this.m.makeBasis(this.x, this.y, this.z)); }
  /** what takes the body from the way it was built to the way he stands now, for every bone a turn and a step */
  store(d: Float32Array, at: number) { for (let i = 0; i < BONES; i++, at += 8) { const t = this.t.copy(this.q[i]).multiply(BACK[i]), p = this.w.copy(BUILT.o[i]).applyQuaternion(t), o = this.o[i]; d[at] = t.x; d[at + 1] = t.y; d[at + 2] = t.z; d[at + 3] = t.w; d[at + 4] = o.x - p.x; d[at + 5] = o.y - p.y; d[at + 6] = o.z - p.z; } }
}
/** half way between hanging and stretched out: from there a shoulder bends well in every direction */
const SPREAD = Math.SQRT1_2;
/** the way the body is built: upright, arms half spread */
const BUILT = new Rig(); BUILT.o[0].set(0, BODY.stand, 0); BUILT.stack();
for (const [k, s] of [1, -1].entries()) {
  const { hip, stand, ankle, wide, high, arm, fore, thigh, shin } = BODY, S = BUILT.on(CHEST, s * wide, high, -0.008, BUILT.o[ARM[k]]); BUILT.limb(ARM[k], S.clone().add(V3(s * SPREAD, -SPREAD, 0).multiplyScalar(arm + fore)), arm, fore, V3(0, 0, -1));
  BUILT.o[LEG[k]].set(s * hip, stand, 0); BUILT.limb(LEG[k], V3(s * hip, ankle, 0), thigh, shin, V3(0, 0, 1)); BUILT.q[LEG[k] + 2].identity();
}
const BACK = BUILT.q.map((q) => q.clone().conjugate());

/** what a piece of the body is */
const TORSO = 0, SLEEVE = 1, LEGS = 2, FACE = 3, HAIR = 4, SHOE = 5, HAND = 6, PEAK = 7;
/** metres along, half its width, half its depth, how far forward; the bone it hangs on, a second one, and the share of the first */
type Ring = readonly [at: number, side: number, front: number, fwd: number, a: number, b?: number, share?: number];

/** One body for everybody, tubes of rings, in the pose of BUILT. `skin` = two bones, the share of the first, what it is. `along` = metres down the limb: where a sleeve or a sock ends is up to the shader */
export function person(): THREE.BufferGeometry {
  const P: number[] = [], K: number[] = [], A: number[] = [], I: number[] = [], side = V3(), c = V3(), v = V3(), UP = V3(0, 1, 0), DOWN = V3(0, -1, 0), FRONT = V3(0, 0, 1);
  const tube = (kind: number, seg: number, at: THREE.Vector3, dir: THREE.Vector3, front: THREE.Vector3, rings: Ring[], ends: [number | null, number | null], shape?: (p: THREE.Vector3, ring: number, k: number) => void, square = 1) => {
    side.crossVectors(dir, front); const first = A.length, put = ([t, , , , a, b = a, share = 1]: Ring) => { P.push(v.x, v.y, v.z); K.push(a, b, share, kind); A.push(t); return A.length - 1; }, e = (n: number) => Math.sign(n) * Math.abs(n) ** square;
    rings.forEach((r, i) => { c.copy(at).addScaledVector(dir, r[0]).addScaledVector(front, r[3]); for (let k = 0; k < seg; k++) { const g = (k / seg) * TAU; v.copy(c).addScaledVector(side, e(Math.cos(g)) * r[1]).addScaledVector(front, e(Math.sin(g)) * r[2]); shape?.(v, i, k); put(r); } });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < seg; k++) { const a = first + i * seg + k, b = first + i * seg + ((k + 1) % seg); I.push(a, a + seg, b, b, a + seg, b + seg); }
    ends.forEach((t, last) => { if (t === null) return; const n = last ? rings.length - 1 : 0, r = rings[n], ring = first + n * seg; v.copy(at).addScaledVector(dir, t).addScaledVector(front, r[3]); const tip = put([t, 0, 0, 0, r[4], r[5], r[6]]); for (let k = 0; k < seg; k++) { const a = ring + k, b = ring + ((k + 1) % seg); if (last) I.push(a, tip, b); else I.push(a, b, tip); } });
  };
  const ZERO = V3(), skull = BUILT.o[HEAD].clone().add(V3(0, BODY.skull, -0.006));
  tube(TORSO, 14, ZERO, UP, FRONT, [[0.86, 0.105, 0.092, 0, 0], [0.93, 0.160, 0.118, -0.006, 0], [1.0, 0.163, 0.114, -0.004, 0, 1, 0.7], [1.08, 0.150, 0.102, 0, 0, 1, 0.25], [1.17, 0.151, 0.105, 0.004, 1, 2, 0.55], [1.28, 0.172, 0.118, 0.008, 2, 1, 0.85], [1.37, 0.183, 0.116, 0.002, 2], [1.44, 0.168, 0.092, -0.008, 2], [1.485, 0.102, 0.068, -0.010, 2], [1.52, 0.060, 0.058, -0.006, 2, 3, 0.5], [1.61, 0.053, 0.056, 0.004, 3, 4, 0.5]], [0.845, null], undefined, 0.84);
  tube(FACE, 12, skull, UP, FRONT, [[-0.118, 0.030, 0.034, 0.046, 4], [-0.095, 0.050, 0.056, 0.030, 4], [-0.060, 0.065, 0.076, 0.016, 4], [-0.022, 0.073, 0.088, 0.008, 4], [0.018, 0.077, 0.094, 0.002, 4], [0.058, 0.078, 0.098, -0.003, 4], [0.093, 0.066, 0.084, -0.005, 4], [0.116, 0.042, 0.054, -0.006, 4]], [-0.122, 0.127],
    (p, i, k) => { if (k === 3 && (i === 3 || i === 4)) p.z += i === 3 ? 0.021 : 0.005; if (k % 6 === 0 && (i === 3 || i === 4)) { p.x *= 1.11; p.z -= 0.010; } });      // a nose, two ears
  tube(HAIR, 12, skull, UP, FRONT, [[-0.050, 0.082, 0.090, -0.018, 4], [0.015, 0.086, 0.104, -0.012, 4], [0.065, 0.085, 0.105, -0.006, 4], [0.108, 0.062, 0.080, -0.006, 4]], [null, 0.140], (p, i, k) => { const f = clamp01((Math.sin((k / 12) * TAU) + 0.35) / 0.9); if (i < 2) p.y += (i ? 0.045 : 0.118) * f; });
  tube(PEAK, 6, skull.clone().add(V3(0, 0.055, 0)), FRONT, UP, [[0.06, 0.080, 0.007, 0.010, 4], [0.105, 0.078, 0.006, 0.004, 4], [0.150, 0.050, 0.005, -0.010, 4]], [null, 0.160]);
  for (const [k, s] of [1, -1].entries()) {
    const [a, f, h] = [0, 1, 2].map((i) => ARM[k] + i), [t, n, o] = [0, 1, 2].map((i) => LEG[k] + i), S = BUILT.o[a], dir = V3(s * SPREAD, -SPREAD, 0), palm = V3(-s * SPREAD, -SPREAD, 0);
    tube(SLEEVE, 8, S, dir, FRONT, [[-0.05, 0.030, 0.034, 0, CHEST, a, 0.7], [-0.02, 0.050, 0.055, 0, a, CHEST, 0.7], [0.03, 0.059, 0.062, 0, a], [0.09, 0.054, 0.056, 0.002, a], [0.17, 0.048, 0.050, 0.003, a], [0.225, 0.043, 0.045, 0.002, a, f, 0.93], [0.262, 0.041, 0.043, 0, a, f, 0.72], [0.285, 0.041, 0.042, 0, a, f, 0.5], [0.31, 0.042, 0.043, 0, a, f, 0.28], [0.36, 0.042, 0.041, 0, f], [0.44, 0.035, 0.034, 0, f], [0.52, 0.027, 0.027, 0, f, h, 0.85], [0.555, 0.024, 0.027, 0, f, h, 0.5]], [null, null]);
    tube(HAND, 8, S, dir, FRONT, [[0.535, 0.017, 0.024, 0, f, h, 0.5], [0.575, 0.018, 0.034, 0.002, h], [0.62, 0.017, 0.041, 0.003, h], [0.655, 0.015, 0.040, 0.002, h], [0.695, 0.013, 0.035, 0, h], [0.728, 0.009, 0.026, -0.003, h]], [null, 0.738], (p, i) => { p.addScaledVector(palm, [0, 0, 0.003, 0.012, 0.028, 0.046][i]); });      // fingers are never quite straight
    tube(HAND, 5, S.clone().addScaledVector(dir, 0.565).add(V3(0, 0, 0.024)), dir.clone().multiplyScalar(0.8).add(V3(0, 0, 0.6)), palm, [[0, 0.013, 0.013, 0, h], [0.035, 0.012, 0.012, 0.006, h], [0.058, 0.009, 0.009, 0.012, h]], [null, 0.068]);
    tube(LEGS, 8, BUILT.o[t], DOWN, FRONT, [[-0.03, 0.072, 0.082, -0.004, 0, t, 0.6], [0.06, 0.086, 0.094, -0.002, t, 0, 0.85], [0.16, 0.081, 0.088, 0.003, t], [0.28, 0.070, 0.074, 0.005, t], [0.38, 0.059, 0.062, 0.004, t, n, 0.9], [0.42, 0.055, 0.059, 0.006, t, n, 0.7], [0.45, 0.054, 0.057, 0.006, t, n, 0.45], [0.49, 0.051, 0.054, 0, n, t, 0.85], [0.56, 0.053, 0.060, -0.012, n], [0.64, 0.048, 0.055, -0.012, n], [0.73, 0.037, 0.041, -0.006, n], [0.80, 0.032, 0.036, -0.002, n], [0.85, 0.032, 0.036, 0, o, n, 0.6]], [null, null]);
    tube(SHOE, 8, V3(s * BODY.hip, 0, 0), FRONT, UP, [[-0.07, 0.024, 0.026, 0.040, o], [-0.045, 0.036, 0.046, 0.050, o], [0, 0.039, 0.053, 0.055, o], [0.05, 0.043, 0.041, 0.045, o], [0.11, 0.048, 0.030, 0.032, o], [0.165, 0.042, 0.022, 0.024, o], [0.195, 0.026, 0.015, 0.018, o]], [-0.08, 0.205], (p) => { p.y = Math.max(0.003, p.y); });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('skin', new THREE.Float32BufferAttribute(K, 4)); g.setAttribute('along', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// ------------------------------------------------------------------ what they do
type Vec = readonly [number, number, number];
/** a wrist, measured from between the shoulders, from the knee of that side or from the middle of the head: away from the middle of his body, up, forward. Then how far it swings to and fro */
interface Hand { from: 'chest' | 'knee' | 'head'; at: Vec; swing: Vec }
interface Act { /** the back leans forward */ lean: number; /** the head drops */ nod: number; /** metres he jumps, once he is up */ hop: number; /** swings in a second */ pace: number; /** how much his eyes stay with the ball */ watch: number; /** 0 = elbows down, 1 = elbows out */ out: number; hands: readonly [Hand, Hand] }
const hand = (from: Hand['from'], x: number, y: number, z: number, ...swing: number[]): Hand => ({ from, at: [x, y, z], swing: [swing[0] ?? 0, swing[1] ?? 0, swing[2] ?? 0] });
const act = (lean: number, nod: number, hop: number, pace: number, watch: number, out: number, left: Hand, right = left): Act => ({ lean, nod, hop, pace, watch, out, hands: [left, right] });
const HANG = hand('chest', 0.235, -0.42, 0.01);
export const ACTS = {
  // in his seat
  rest: act(-0.10, 0, 0, 0.25, 1, 0.15, hand('knee', -0.01, 0.075, -0.13)),
  elbows: act(0.50, 0, 0, 0.2, 1, 0.1, hand('knee', -0.075, 0.07, 0.07)),
  sunk: act(0.58, 0.55, 0, 0.15, 0.1, 0.1, hand('knee', -0.075, 0.07, 0.07)),
  // sitting or standing
  fold: act(-0.05, 0.02, 0, 0.2, 1, 0.45, hand('chest', -0.02, -0.25, 0.20), hand('chest', -0.03, -0.20, 0.165)),
  chin: act(0.10, 0.06, 0, 0.2, 1, 0.1, hand('chest', -0.06, -0.28, 0.19), hand('head', 0.01, -0.19, 0.13)),
  clap: act(0.04, 0, 0, 2.7, 1, 0.15, hand('chest', 0.075, -0.15, 0.30, 0.045, 0.01)),
  fist: act(0, -0.06, 0.04, 1.7, 0.6, 0.35, hand('chest', 0.19, -0.28, 0.20), hand('chest', 0.21, 0.12, 0.22, 0, 0.10, 0.05)),
  head: act(0.02, 0.08, 0, 0.3, 0.5, 0.85, hand('head', 0.145, 0.03, 0)),
  face: act(0.30, 0.38, 0, 0.25, 0, 0.3, hand('head', 0.065, -0.10, 0.14)),
  open: act(-0.02, -0.04, 0, 1.1, 0.8, 0.3, hand('chest', 0.44, -0.16, 0.26, 0.03, 0.05, 0.02)),
  // on his feet
  joy: act(-0.06, -0.22, 0.11, 1.9, 0.3, 0.3, hand('chest', 0.31, 0.43, 0.08, 0.03, 0.03, 0.02)),
  pumps: act(0.06, -0.06, 0.06, 2.1, 0.5, 0.2, hand('chest', 0.17, -0.10, 0.28, 0.02, 0.11, 0.03)),
  hips: act(0.03, 0.02, 0, 0.2, 1, 0.8, HANG),
  point: act(0.06, -0.04, 0, 0.9, 0.9, 0.25, HANG, hand('chest', 0.16, -0.05, 0.49, 0.06, 0.05)),
  cup: act(0.08, -0.06, 0, 1.3, 1, 0.55, hand('head', 0.075, -0.13, 0.16)),
  walk: act(0.05, 0.04, 0, 0.74, 0.9, 0.05, hand('chest', 0.24, -0.5, 0.02, 0, 0, 0.12), hand('chest', 0.24, -0.5, 0.02, 0, 0, -0.12)),
} satisfies Record<string, Act>;
export type ActName = keyof typeof ACTS;
const NAMES = Object.keys(ACTS) as ActName[], LIST: Act[] = Object.values(ACTS), /** his hands are on his knees */ SEATED: ActName[] = ['rest', 'elbows', 'sunk'];
/** a coach never sits down: what he does instead. The way from the glass to the roof is open over him, so his arms stay below his head */
const COACH: Partial<Record<ActName, ActName>> = { rest: 'fold', elbows: 'hips', sunk: 'fold', joy: 'pumps' };
/** seconds from one thing to the next, to get up, to sit down; metres of two steps of his, metres a second */
const CHANGE = 0.36, RISE = 0.42, SIT = 0.95, STEPS = 1.15, PACE = 0.85;

/** something he is going to do, and when */
interface Beat { at: number; act: ActName; up?: boolean }
export type Role = 'coach' | 'staff' | 'sub';
/** where he belongs: his feet, metres on the ground */
interface Spot { x: number; z: number }
const eased = new Float32Array(NAMES.length), to = V3(), at = V3(), hint = V3();

export class Man {
  act: ActName; /** 0 sits, 1 stands */ up: number; private rising = false; plan: Beat[] = []; private next: number; private w = new Float32Array(NAMES.length);
  /** where he turns, where his eyes go and how far down, beside the ball now and then */ private yaw = 0; private aim = 0; private look = 0; private down = 0; private glance = 0; private tense = 0;
  /** a coach walks up and down: where he is, where he wants to be, metres walked, 0..1 how much he walks */ x: number; private goal: number; private gone = 0; private go = 0;
  readonly luck: number; readonly size: number;
  constructor(readonly side: number, readonly role: Role, readonly spot: Spot, /** how far a coach goes from there, both ways */ private room: number, R: Rng) {
    this.luck = R.next(); this.size = R.range(0.96, 1.03); this.x = this.goal = spot.x; this.up = role === 'coach' ? 1 : 0; this.act = this.does(R.pick(['rest', 'fold', 'elbows'])); this.next = R.range(1, 8); this.w[NAMES.indexOf(this.act)] = 1;
  }
  private does(a: ActName) { return this.role === 'coach' ? COACH[a] ?? a : a; }
  /** he can not be drawn every other time: something about him is quick right now */
  get busy() { return this.plan.length > 0 || this.go > 0.01 || (this.up > 0 && this.up < 1); }
  /** another match: he sits down again as if nothing had been */
  calm() { this.plan.length = 0; this.rising = false; this.aim = 0; this.goal = this.x; this.act = this.does('rest'); }

  /** News, and how big it is, 0..1. First comes the moment he needs to take it in, and nobody needs the same; then what it does to him, then he sits down again, when he feels like it */
  hear(k: News, much: number, t: number, R: Rng) {
    const l = R.next(), staff = this.role !== 'sub', S = (at: number, act: ActName, up = false): Beat => ({ at: t + at, act: this.does(act), up: up && !SEATED.includes(act) }), free = (from: number): Beat => S(from, R.pick(['rest', 'elbows', 'fold'])); let d = 0;
    switch (k) {
      case 'joy': d = 0.10 + 0.42 * l; { const long = (1.6 + 2.6 * much) * R.range(0.8, 1.3), more = d + long + R.range(1.2, 2.4 + 2 * much); this.plan = [S(d, staff && l > 0.4 ? 'pumps' : R.pick(['joy', 'joy', 'joy', 'pumps', 'fist']), true), S(d + long, R.pick(['clap', 'clap', 'pumps', 'fist']), true), S(more, 'clap', true), free(more + R.range(0.8, 2.6))]; this.aim = R.range(-0.6, 0.6); } break;
      case 'glee': if (R.next() > 0.35 + much) return; d = 0.12 + 0.55 * l; this.plan = [S(d, R.chance(0.72) ? 'clap' : 'fist', much > 0.5 && l < 0.6), free(d + 0.9 + 1.6 * much + R.next())]; break;
      case 'ache': d = 0.06 + 0.34 * l; { const drop = d + 0.8 + 0.7 * much + R.range(0, 0.9); this.plan = [S(d, R.pick(['head', 'head', 'head', 'open', 'face']), R.chance(0.35 + 0.6 * much)), S(drop, R.pick(['sunk', 'elbows', 'fold'])), free(drop + R.range(1.2, 3))]; } break;
      case 'grief': d = 0.30 + 0.75 * l; { const long = d + 1.4 + (1 + 2.4 * much) * R.range(0.6, 1.3); this.plan = [S(d, R.pick(['face', 'head', 'sunk', 'open']), R.chance(0.2)), S(long, R.pick(['sunk', 'fold', 'chin'])), free(long + R.range(2, 4.5))]; } break;
      case 'anger': if (R.next() > 0.4 + much) return; d = 0.10 + 0.45 * l; this.plan = [S(d, 'open', R.chance(0.3 + 0.6 * much)), free(d + 1.1 + 1.7 * much + R.next())]; break;
      default: return;      // a song is for the stands
    }
    this.goal = this.x; this.glance = 0; if (this.act === 'walk') this.act = 'hips';      // he stops where he is
  }

  /** nothing has happened: he watches the match, and the nearer the ball gets to a goal the less he leans back */
  private idle(t: number, R: Rng) {
    const hot = this.tense > 0.45; this.next = t + R.range(4, 11); this.aim = 0; this.rising = false; this.glance = !hot && R.chance(0.3) ? R.range(-0.8, 0.8) : R.range(-0.07, 0.07);
    if (this.role !== 'coach') this.act = R.pick<ActName>(hot ? ['elbows', 'elbows', 'elbows', 'chin', 'rest'] : ['rest', 'rest', 'fold', 'fold', 'elbows', 'chin']);
    else if (!hot && R.chance(0.45)) { this.goal = this.spot.x + R.range(-this.room, this.room); this.act = 'walk'; this.next = t + 12; }
    else this.act = R.pick<ActName>(hot ? ['point', 'point', 'cup', 'hips', 'clap'] : ['fold', 'fold', 'hips', 'chin', 'point']);
  }
  /** tense: 0..1, how near his own side is to a goal. ball: where everybody looks */
  step(dt: number, t: number, tense: number, ball: THREE.Vector3, R: Rng) {
    while (this.plan.length && t >= this.plan[0].at) { const b = this.plan.shift()!; this.act = b.act; this.rising = !!b.up; if (!this.plan.length) { this.next = t + R.range(1.5, 6); this.aim = 0; } }
    if (!this.plan.length && t > this.next) this.idle(t, R);
    // a walk ends where he wanted to go. He turns first and then goes
    const way = this.goal - this.x, walks = Math.abs(way) > 0.03, face = walks ? (Math.sign(way) * Math.PI) / 2 : this.aim; this.yaw += clamp(wrapPi(face - this.yaw) * (1 - Math.exp(-6 * dt)), -3.4 * dt, 3.4 * dt); this.go = damp(this.go, walks ? 1 : 0, 7, dt);
    if (walks) { const s = Math.min(Math.abs(way), PACE * smooth(0.9, 1.45, this.yaw * Math.sign(way)) * Math.min(1, 0.25 + Math.abs(way) * 1.6) * dt); this.x += Math.sign(way) * s; this.gone += s; } else if (this.act === 'walk') this.idle(t, R);
    const n = NAMES.indexOf(this.act); for (let i = 0; i < this.w.length; i++) this.w[i] = clamp01(this.w[i] + (i === n ? dt : -dt) / CHANGE);
    if (this.role !== 'coach') this.up = clamp01(this.up + (this.rising ? dt / RISE : -dt / SIT)); this.tense = damp(this.tense, tense, 1.5, dt);
    const dx = ball.x - this.x, dz = ball.z - this.spot.z, k = 1 - Math.exp(-(3.2 + 3.5 * this.luck) * dt); this.look += (clamp(wrapPi(Math.atan2(dx, dz) - this.yaw * this.up + this.glance), -1.25, 1.25) - this.look) * k; this.down += (Math.atan2(BAY.floor + lerp(1.2, 1.65, this.up) - ball.y, hypot(dx, dz)) - this.down) * k;
  }

  /** his bones, and what of it is written down for the shader */
  pose(r: Rig, t: number) {
    const u = smooth(0, 1, this.up), low = 1 - u, L = this.luck; let all = 0, lean = 0, nod = 0, hop = 0, watch = 0, out = 0;
    LIST.forEach((a, i) => { const e = (eased[i] = smooth(0, 1, this.w[i])); all += e; lean += a.lean * e; nod += a.nod * e; hop += a.hop * e; watch += a.watch * e; out += a.out * e; }); lean /= all; nod /= all; watch /= all; out /= all;
    const air = (hop / all) * u, beat = Math.abs(Math.sin(Math.PI * (t * 1.9 + L * 7))), h = air * beat, yaw = this.yaw * u, sy = Math.sin(yaw), cy = Math.cos(yaw), turned = (x: number, y: number, z: number, v: THREE.Vector3) => v.set(x * cy + z * sy, y, z * cy - x * sy);
    // the trunk. Whoever gets up leans forward first, whoever lands bends his knees
    const bow = lean + 0.38 * Math.sin(Math.PI * u) + 0.12 * this.tense * low + 0.012 * Math.sin(t * 1.5 + L * 20), look = this.look * watch, twist = look * 0.35, sway = 0.02 * Math.sin(t * 0.7 + L * 30), o = r.o;
    turned(0, lerp(SEAT.y, BODY.stand - 0.012, u) + h - 0.4 * air * (1 - beat) + 0.012 * this.go * Math.cos((this.gone / STEPS) * 2 * TAU), SEAT.z * low, o[0]);
    r.turn(0, bow * 0.35 - 0.06 * low, yaw); r.turn(1, bow * 0.7, yaw + twist * 0.4, sway); r.turn(2, bow, yaw + twist, sway); r.turn(3, bow * 0.5 + nod * 0.35, yaw + (twist + look) / 2); r.turn(HEAD, nod + this.down * watch, yaw + look, 0.05 * Math.sin(t * 0.4 + L * 50)); r.stack();
    for (const [k, s] of [1, -1].entries()) { // a foot stays where it is until it takes a step; a restless one taps
      const f = (this.gone / STEPS + (k ? 0.5 : 0)) % 1, swing = smooth(0, 1, f * 2 - 1), tap = k === (L > 0.5 ? 1 : 0) && L % 0.5 > 0.28 ? this.tense * low * Math.abs(Math.sin(t * 13)) : 0, stride = f < 0.5 ? 0.25 - f : lerp(-0.25, 0.25, swing), lift = f < 0.5 ? 0 : Math.sin(Math.PI * swing) * 0.09;
      const i = LEG[k]; r.on(0, s * BODY.hip, 0, 0, o[i]); turned(s * lerp(lerp(0.12 + 0.05 * L, 0.105, u), 0.085, this.go), BODY.ankle + h + 0.022 * tap + lift * this.go, lerp(s * (L - 0.5) * lerp(0.16, 0.10, u), stride * STEPS, this.go), to); r.limb(i, to, BODY.thigh, BODY.shin, turned(s * lerp(0.34, 0.1, u), 0.2 * low, 1, hint)); r.turn(i + 2, 2.2 * h + 0.2 * tap + (lift * 3 - 0.15 * Math.max(0, stride)) * this.go, yaw + s * 0.17);
    }
    for (const [k, s] of [1, -1].entries()) {
      to.set(0, 0, 0); LIST.forEach((a, i) => {
        if (eased[i] < 0.001) return; const { from, at: p, swing: w } = a.hands[k], n = Math.sin(TAU * (t * a.pace + L * 5)), x = s * (p[0] + w[0] * n), y = p[1] + w[1] * n, z = p[2] + w[2] * n;
        if (from === 'knee') turned(x, y, z, at).add(o[LEG[k] + 1]); else if (from === 'head') r.on(HEAD, x, BODY.skull + y, z, at); else r.on(CHEST, x, BODY.high + y, z, at); to.addScaledVector(at, eased[i] / all);
      });
      const i = ARM[k]; r.on(CHEST, s * BODY.wide, BODY.high, -0.008, at); r.on(CHEST, s * BODY.wide, BODY.high + 0.03 * clamp01((to.y - at.y) / 0.4), -0.008, o[i]); hint.set(s * lerp(0.35, 1, out), lerp(-1, -0.15, out), lerp(-0.35, 0.25, out)).applyQuaternion(r.q[CHEST]); r.limb(i, to, BODY.arm, BODY.fore, hint);
    }
  }
}

// ------------------------------------------------------------------ what is written down for the shader, one line of numbers for every man
/** after the bones: shirt (and what kind it is), its second colour (and a beard), shorts, socks, shoes, skin, hair, then sleeve, trousers, hairdo and the sign on the shirt, then where he is and how tall */
const LOOK = BONES * 2, PLACE = LOOK + 8, WIDTH = PLACE + 1;
const SHIRT = 0, JACKET = 1, SUIT = 2;
const HAIRS = ['#15100c', '#2a1a10', '#4a2c16', '#0e0b09', '#7d5227', '#6a6460'], /** none, short, a lot of it, a cap */ DOS = [1, 1, 1, 2, 1, 0, 1, 2];

/** paint and cloth: what is white stays well below the white of the ball */
const dye = (c: THREE.Color, hex: string, most: number) => c.set(hex).multiplyScalar(Math.min(0.85, most / (c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722)));

/** how the light of the stadium gets in under the glass: from the front and above, less and less of it down at the back, and a strip of lamps along the edge of the roof. Everything here is lit by the same */
const LIGHT = /* glsl */ `${STANDS}
uniform float uLed, uPow;
vec3 shine(vec3 p, vec3 n){
  float deep = smoothstep(${(BAY.front + 1.5).toFixed(2)}, ${BAY.back.toFixed(2)}, -p.z), open = mix(1., mix(.40, .82, smoothstep(0., 1.2, p.y)), deep);
  vec3 lamps = vec3(.92, .98, 1.10) * (.17 + .09 * n.y) + vec3(1.03, 1., .95) * (.50 * max(dot(n, vec3(.33, .62, .71)), 0.) + .30 * max(dot(n, vec3(-.48, .60, .64)), 0.)), s = vec3(p.x, ${(BAY.roof(BAY.eaves) - 0.1).toFixed(2)}, ${(-BAY.front - BAY.eaves).toFixed(2)}) - p;
  return (lamps * uFlood + daylight(p + vec3(0., 1.2, 0.), n)) * open + vec3(1., .88, .70) * .20 * uLed * max(dot(n, normalize(s)), 0.) * step(p.y, ${BAY.roof(BAY.eaves).toFixed(2)}) / (.6 + dot(s, s));
}`;
const OUT = /* glsl */ `
      #include <tonemapping_fragment>
      #include <colorspace_fragment>`;

const PEOPLE = {
  vertex: /* glsl */ `
    attribute vec4 skin; attribute float along, row; uniform highp sampler2D uMen;
    flat varying vec3 cTop, cTrim, cLegs, cSocks, cShoe, cSkin, cHair, vKind; flat varying vec4 vStyle; varying vec3 vQ, vW, vN; varying float vAlong;
    vec4 note(int i){ return texelFetch(uMen, ivec2(i, int(row + .5)), 0); }
    vec3 spin(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
    void main(){
      vec4 top = note(${LOOK}), trim = note(${LOOK + 1}), at = note(${PLACE}); vStyle = note(${LOOK + 7}); cTop = top.rgb; cTrim = trim.rgb; cLegs = note(${LOOK + 2}).rgb; cSocks = note(${LOOK + 3}).rgb; cShoe = note(${LOOK + 4}).rgb; cSkin = note(${LOOK + 5}).rgb; cHair = note(${LOOK + 6}).rgb;
      float k = skin.w, cap = step(2.5, vStyle.z); vKind = vec3(k, top.w, trim.w); vAlong = along; vQ = position;
      // cloth stands off the body, hair is more or less of it
      float puff = k < .5 ? .005 + .009 * min(top.w, 1.) : k < 1.5 ? (along < vStyle.x ? .010 : 0.) : k < 2.5 ? (vStyle.y > .5 ? .009 + .012 * smoothstep(.55, .82, along) : along < .31 ? .018 : 0.) : 0.;
      vec3 p = position + normal * puff, m = vec3(0., ${(BUILT.o[HEAD].y + BODY.skull).toFixed(3)}, 0.); if (k > 3.5 && k < 4.5) p = m + (p - m) * (vStyle.z < .5 ? .80 : cap > .5 ? 1.05 : vStyle.z > 1.5 ? 1.15 : 1.); if (k > 6.5) p = mix(m, p, cap);
      int a = int(skin.x + .5) * 2, b = int(skin.y + .5) * 2; vec4 qa = note(a), qb = note(b);
      vW = at.xyz + at.w * mix(spin(qb, p) + note(b + 1).xyz, spin(qa, p) + note(a + 1).xyz, skin.z); vN = mix(spin(qb, normal), spin(qa, normal), skin.z); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
    }`,
  fragment: /* glsl */ `${BASE}\n${CREST}\n${LIGHT}
    flat varying vec3 cTop, cTrim, cLegs, cSocks, cShoe, cSkin, cHair, vKind; flat varying vec4 vStyle; varying vec3 vQ, vW, vN; varying float vAlong;
    void main(){
      float k = vKind.x, wear = vKind.y, l = 1., ax = abs(vQ.x), front = step(0., vQ.z); vec3 c = cSkin, h = vQ - vec3(0., ${(BUILT.o[HEAD].y + BODY.skull).toFixed(3)}, 0.); bool cloth = k < 2.5;
      if (k < .5) {
        if (vQ.y > 1.508) { cloth = false; l = .78; } else if (vQ.y < .945) c = cLegs;
        else if (wear < .5) c = vQ.y > 1.482 || front * crest(vec2(vQ.x / .17, (vQ.y - 1.25) / .20), vStyle.w) > .5 ? cTrim : cTop;      // the shirt of today
        else if (wear < 1.5) { c = vQ.y > 1.395 && vQ.y < 1.48 ? cTrim : cTop; l = 1. - .45 * front * step(ax, .006); }      // a jacket with a zip
        else { float lapel = (vQ.y - 1.20) * .27; c = cTop; if (front > .5 && ax < lapel) c = ax < .016 ? cTrim : vec3(.46); else l = 1. - .4 * front * step(ax, .005); }      // a suit, the tie in the colour of the club
      } else if (k < 1.5) { if (vAlong > vStyle.x) cloth = false; else c = vAlong > vStyle.x - .024 && wear < 1.5 ? cTrim : cTop; }
      else if (k < 2.5) { if (vStyle.y > .5 || vAlong < .31) c = cLegs; else if (vAlong < .475) cloth = false; else c = vAlong > .50 && vAlong < .53 ? cTrim : cSocks; }
      else if (k < 3.5) {
        float eye = length(vec2(ax - .031, (h.y - .010) * 1.5)), lips = step(ax, .027) * (1. - smoothstep(.003, .008, abs(h.y + .064)));
        if (h.z > .03) { l = (1. - .68 * (1. - smoothstep(.008, .017, eye))) * (1. - .38 * lips); c = mix(c, cHair, .8 * step(.013, ax) * step(ax, .051) * (1. - smoothstep(.004, .009, abs(h.y - .036)))); }
        if (vKind.z > .5 && lips < .3 && h.z > -.03 && h.y < -.036 + .5 * max(0., ax - .035)) c = mix(c, cHair, .75);
      } else if (k < 4.5 || k > 6.5) c = vStyle.z > 2.5 ? cTrim : cHair; else if (k < 5.5) c = vQ.y < .016 ? vec3(.42) : cShoe;
      if (cloth) l *= .95 + .06 * sin(vQ.y * 61. + vQ.x * 37. + vAlong * 40.);      // folds
      gl_FragColor = vec4(mix(c * l * shine(vW, normalize(vN)) * uPow, uHaze, mist(vW)), 1.);${OUT}
    }`,
};

// ------------------------------------------------------------------ the cabins
/** what a surface is painted with: its own colour, one of the two of the club, or light */
const OWN = 0, FIRST = 1, SECOND = 2, LAMP = 3;
const CABIN = {
  vertex: /* glsl */ `attribute vec4 paint; varying vec3 vW, vN; varying vec4 vPaint; void main(){ vW = position; vN = normal; vPaint = paint; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
  fragment: /* glsl */ `${LIGHT}
    uniform vec3 uClub[4], uCoach; varying vec3 vW, vN; varying vec4 vPaint;
    void main(){
      vec3 n = normalize(vN), c = vPaint.rgb; int club = vW.x < 0. ? 0 : 2; if (vPaint.a > .5) c = vPaint.a < 1.5 ? uClub[club] : uClub[club + 1];
      if (vPaint.a > 2.5) c = vec3(1., .90, .74) * (.12 + .95 * uLed);
      else {
        if (n.y > .5 && vW.y < .1) { float seats = abs(vW.z + ${(BAY.front + BAY.seat - SEAT.z).toFixed(2)}), stands = length((vW.xz - vec2(club < 1 ? uCoach.x : uCoach.y, uCoach.z)) * vec2(1., 1.3)); c *= mix(.42, 1., smoothstep(.12, .62, seats)) * mix(.45, 1., smoothstep(.08, .42, stands)); }      // what stands on the floor takes its light away
        vec3 v = normalize(vW - cameraPosition); c = c * shine(vW, n) + vec3(.10) * uFlood * pow(max(dot(reflect(v, n), vec3(.33, .62, .71)), 0.), 18.);
      }
      gl_FragColor = vec4(mix(c * uPow, uHaze, mist(vW)), 1.);${OUT}
    }`,
};
/** clear, but it is there: it takes a little light away, and the flatter one looks at it the more of roof, sky and lawn it shows */
const GLASS = {
  vertex: /* glsl */ `varying vec3 vW, vN; varying vec2 vU; void main(){ vW = position; vN = normal; vU = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
  fragment: /* glsl */ `${STANDS}
    uniform float uPow; varying vec3 vW, vN; varying vec2 vU;
    void main(){
      vec3 v = normalize(vW - cameraPosition), n = normalize(vN), r = reflect(v, n); float f = .04 + .96 * pow(1. - abs(dot(v, n)), 5.), s = fract((vU.x + vU.y * .55 + r.x * 1.6) / 1.84), streak = smoothstep(.30, .36, s) * (1. - smoothstep(.52, .60, s)) + .6 * smoothstep(.66, .69, s) * (1. - smoothstep(.72, .75, s));
      vec3 c = mix(vec3(.05, .09, .045), vec3(.20, .25, .34), smoothstep(-.15, .35, r.y)) * uFlood + uAmb * mix(vec3(.35, .5, .3), vec3(1.1), smoothstep(-.15, .35, r.y)); c += streak * (vec3(.40, .44, .50) * uFlood + uAmb * .5);
      gl_FragColor = vec4(mix(c * uPow, uHaze, mist(vW)), clamp(.05 + .03 * streak + .75 * f, 0., .7));${OUT}
    }`,
};

/** seats of one cabin, metres apart; which one stays empty, home and away */
const SEATS = 9, APART = 0.78, EMPTY = [6, 4], seatX = (side: number, i: number) => (side ? 1 : -1) * (BAY.x - ((SEATS - 1) / 2 - i) * APART);
/** where the feet of those in the seats are, and the line along which a coach walks */
const FEET = -BAY.front - BAY.seat - SEAT.z, LINE = -BAY.front - 1.25;

/** both cabins in one piece: floor, walls, seats, posts, the frame of the roof, and what lies about */
export function cabins(): THREE.BufferGeometry {
  const P: number[] = [], C: number[] = [], I: number[] = [], Z = (out: number) => -BAY.front - out, roof = BAY.roof, wide = BAY.half * 2, deep = BAY.back - BAY.front;
  const put = (x: number, y: number, z: number, c: THREE.Color, tint: number) => { P.push(x, y, z); C.push(c.r, c.g, c.b, tint); return P.length / 3 - 1; }, quad = (p: number[][], c: THREE.Color, tint: number) => { const [a, b, d, e] = p.map((q) => put(q[0], q[1], q[2], c, tint)); I.push(a, b, d, a, d, e); };
  /** a bar with the ends (y, z) .. (Y, Z), w wide along the touchline, h thick */
  const bar = (x: number, y: number, z: number, Y: number, Z1: number, w: number, h: number, hex: string, tint = OWN) => {
    const c = new THREE.Color(hex), l = hypot(Y - y, Z1 - z), ny = -(Z1 - z) / l, nz = (Y - y) / l, e = (s: number, end: number, up: number) => [x + (s * w) / 2, (end ? Y : y) + (ny * up * h) / 2, (end ? Z1 : z) + (nz * up * h) / 2];
    quad([e(-1, 0, 1), e(1, 0, 1), e(1, 1, 1), e(-1, 1, 1)], c, tint); quad([e(1, 0, -1), e(-1, 0, -1), e(-1, 1, -1), e(1, 1, -1)], c, tint); for (const s of [1, -1]) quad([e(s, 0, -s), e(s, 1, -s), e(s, 1, s), e(s, 0, s)], c, tint); for (const end of [0, 1]) { const s = end ? -1 : 1; quad([e(-s, end, -1), e(s, end, -1), e(s, end, 1), e(-s, end, 1)], c, tint); }
  };
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, hex: string, tint = OWN) => bar(x, y, z + d / 2, y, z - d / 2, w, h, hex, tint);
  /** a bucket seat: the same curve five times across, higher at its edges, once for the front and once for the back. The headrest has the colour of the club */
  const CURVE = [[0.27, 0.40, 0.23], [0.25, 0.445, 0.245], [0, 0.425, 0.25], [-0.12, 0.43, 0.25], [-0.17, 0.50, 0.25], [-0.195, 0.75, 0.245], [-0.225, 0.98, 0.225], [-0.24, 1.05, 0.15], [-0.265, 1.24, 0.145], [-0.285, 1.26, 0.13]], ACROSS = [-1, -0.72, 0, 0.72, 1], leather = new THREE.Color('#20242c'), shell = new THREE.Color('#3b414c');
  const seat = (x: number) => {
    const n = ACROSS.length, sheet = (back: boolean) => CURVE.map(([z, y, w], i) => { const [z0, y0] = CURVE[Math.max(0, i - 1)], [z1, y1] = CURVE[Math.min(CURVE.length - 1, i + 1)], l = hypot(z1 - z0, y1 - y0), ny = (z0 - z1) / l, nz = (y1 - y0) / l; return ACROSS.map((u) => { const off = back ? -0.045 : Math.abs(u) === 1 ? (i > 6 ? 0.018 : 0.045) : 0; return put(x + u * w, BAY.floor + y + ny * off, -BAY.front - BAY.seat + z + nz * off, back ? shell : leather, i > 6 && !back ? FIRST : OWN); }); }), front = sheet(false), rear = sheet(true);
    const face = (a: number, b: number, c: number, d: number) => I.push(a, b, c, a, c, d); for (let i = 0; i + 1 < CURVE.length; i++) { for (let k = 0; k + 1 < n; k++) { face(front[i][k], front[i][k + 1], front[i + 1][k + 1], front[i + 1][k]); face(rear[i][k + 1], rear[i][k], rear[i + 1][k], rear[i + 1][k + 1]); } face(rear[i][0], front[i][0], front[i + 1][0], rear[i + 1][0]); face(front[i][n - 1], rear[i][n - 1], rear[i + 1][n - 1], front[i + 1][n - 1]); }
    for (let k = 0; k + 1 < n; k++) { const e = CURVE.length - 1; face(rear[0][k], rear[0][k + 1], front[0][k + 1], front[0][k]); face(front[e][k], front[e][k + 1], rear[e][k + 1], rear[e][k]); } box(x, 0.23, -BAY.front - BAY.seat + 0.02, 0.09, 0.36, 0.26, '#6d7681');
  };
  for (const side of [0, 1]) {
    const m = side ? 1 : -1, X = m * BAY.x, steel = '#8d96a1', edge = BAY.half - 0.04;
    box(X, BAY.floor / 2, Z(deep / 2), wide, BAY.floor, deep, '#3a3f47'); box(X, BAY.floor + 0.004, Z(1.25), wide - 0.3, 0.008, 0.05, '#ffffff', SECOND);
    box(X, roof(deep) / 2, Z(deep - 0.04), wide, roof(deep), 0.08, '#343a45'); box(X, 1.50, Z(deep - 0.09), wide - 0.16, 0.26, 0.02, '#ffffff', FIRST); box(X, 1.33, Z(deep - 0.09), wide - 0.16, 0.05, 0.02, '#ffffff', SECOND);
    for (const s of [-1, 1]) { // the walls on either side follow the roof down to the glass
      const c = new THREE.Color('#3d434f'), x = [X + s * BAY.half, X + s * (BAY.half - 0.08)], R = (a: number) => [[a, 0, Z(0)], [a, 0, Z(deep)], [a, roof(deep), Z(deep)], [a, roof(0), Z(0)]]; quad(s > 0 ? R(x[0]) : R(x[0]).reverse(), c, OWN); quad(s > 0 ? R(x[1]).reverse() : R(x[1]), c, OWN); bar(X + s * edge, roof(0) - 0.01, Z(0.02),roof(deep) - 0.01, Z(deep), 0.10, 0.05, '#ffffff', FIRST);
    }
    for (let i = 0; i < 5; i++) { const x = X + (i / 2 - 1) * edge; if (i % 4) bar(x, roof(BAY.eaves) - 0.03, Z(BAY.eaves), roof(deep) - 0.03, Z(deep), 0.045, 0.05, steel); box(x, roof(0) / 2, Z(0.035), 0.045, roof(0), 0.05, steel); }
    box(X, roof(0) - 0.02, Z(0.035), wide, 0.04, 0.06, steel); box(X, 0.12, Z(0.035), wide, 0.24, 0.03, '#ffffff', FIRST); box(X, roof(BAY.eaves) - 0.045, Z(BAY.eaves), wide - 0.1, 0.12, 0.06, '#ffffff', FIRST); box(X, roof(BAY.eaves) - 0.11, Z(BAY.eaves + 0.05), wide - 0.4, 0.018, 0.04, '#ffffff', LAMP); box(X, roof(deep) - 0.03, Z(deep + 0.06), wide, 0.10, 0.22, steel);
    for (let i = 0; i < SEATS; i++) seat(seatX(side, i)); box(X, 0.11, Z(BAY.seat), SEATS * APART - 0.2, 0.05, 0.09, '#6d7681');
    // away from the halfway line, out of the way of the coach: a cool box, bottles in their crate, the bag with the bibs
    const far = X + m * 2.75; box(far, 0.25, Z(0.42), 0.62, 0.38, 0.36, '#cfd6de'); box(far, 0.46, Z(0.42), 0.64, 0.05, 0.38, '#ffffff', FIRST); box(far - m * 0.72, 0.14, Z(0.40), 0.44, 0.16, 0.30, '#1d2128'); for (let i = 0; i < 8; i++) { const x = far - m * 0.72 + ((i % 4) - 1.5) * 0.1, z = Z(0.33 + 0.14 * (i >> 2)); box(x, 0.22, z, 0.06, 0.20, 0.06, '#bcd3e6'); box(x, 0.335, z, 0.03, 0.03, 0.03, '#ffffff', SECOND); } box(far - m * 1.32, 0.19, Z(0.42), 0.46, 0.26, 0.30, '#ffffff', SECOND); box(far - m * 1.32, 0.33, Z(0.42), 0.34, 0.05, 0.05, '#16191f');
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('paint', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I); g.computeVertexNormals(); return g;
}
/** the panes in front and overhead, between their posts */
function panes(): THREE.BufferGeometry {
  const P: number[] = [], U: number[] = [], I: number[] = [], w = (BAY.half - 0.04) / 4, deep = BAY.back - BAY.front, pane = (x: number, y: number, z: number, Y: number, Z: number) => { const k = P.length / 3; P.push(x - w + 0.03, y, z, x + w - 0.03, y, z, x + w - 0.03, Y, Z, x - w + 0.03, Y, Z); const h = hypot(Y - y, Z - z); U.push(x - w, 0, x + w, 0, x + w, h, x - w, h); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (const m of [-1, 1]) for (let i = 0; i < 4; i++) { const x = m * BAY.x + (i - 1.5) * 2 * w; pane(x, 0.24, -BAY.front - 0.035, BAY.roof(0) - 0.04, -BAY.front - 0.035); pane(x, BAY.roof(BAY.eaves), -BAY.front - BAY.eaves - 0.03, BAY.roof(deep), -BAY.back); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

// ------------------------------------------------------------------
/** The benches of both sides. Three draw calls, whatever happens on them */
export class Bench {
  men: Man[] = []; private R = new Rng(1923); private rig = new Rig(); private heard = [0, 0]; private stale = true; private n = 0; private t = 0; private data!: Float32Array; private notes!: THREE.DataTexture;
  people!: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private u = { ...airU, uPow: { value: 1 }, uMen: { value: null as THREE.Texture | null }, uClub: { value: new Float32Array(12) }, uCoach: { value: V3(0, 0, LINE) } };
  constructor() {
    for (const side of [0, 1]) { // from the halfway line outwards: the coach on his feet, his assistant, the physio, then those who hope to come on
      const m = side ? 1 : -1; this.men.push(new Man(side, 'coach', { x: m * (BAY.x - 1.5), z: LINE }, 1.6, this.R)); let n = 0; for (let i = 0; i < SEATS; i++) if (i !== EMPTY[side]) this.men.push(new Man(side, n++ < 2 ? 'staff' : 'sub', { x: seatX(side, i), z: FEET }, 0, this.R));
    }
    this.data = new Float32Array(WIDTH * 4 * this.men.length); this.notes = new THREE.DataTexture(this.data, WIDTH, this.men.length, THREE.RGBAFormat, THREE.FloatType); this.u.uMen.value = this.notes;
  }
  /** power = the switch of all lights in the stadium */
  build(scene: THREE.Scene, power: { value: number }) {
    this.u.uPow = power; const mat = (s: { vertex: string; fragment: string }, more = {}) => new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: s.vertex, fragmentShader: s.fragment, ...more }), body = person(), g = new THREE.InstancedBufferGeometry(); g.setIndex(body.index); for (const k in body.attributes) g.setAttribute(k, body.attributes[k]);
    g.setAttribute('row', new THREE.InstancedBufferAttribute(Float32Array.from(this.men, (_, i) => i), 1)); g.instanceCount = this.men.length; g.boundingSphere = new THREE.Sphere(V3(0, 1.2, -BAY.front - 1.7), BAY.x + BAY.half + 1.5);
    this.people = new THREE.Mesh(g, mat(PEOPLE)); /* only for somebody who looks: a bench outside the picture costs nothing but its thoughts */ this.people.onBeforeRender = () => { if (this.stale) this.write(); };
    const glass = new THREE.Mesh(panes(), mat(GLASS, { transparent: true, depthWrite: false, side: THREE.DoubleSide })), group = new THREE.Group(); group.name = 'bench'; group.add(new THREE.Mesh(cabins(), mat(CABIN)), this.people, glass); scene.add(group);
  }

  /** two clubs, in what they wear today */
  dress(home: Team, away: Team) {
    const R = new Rng(7), c = new THREE.Color(), D = this.data; [home, away].forEach((team, side) => {
      const k = team.kit, dark = light(k.shirt) ? (light(k.shirt2) ? k.shorts : k.shirt2) : k.shirt, trim = dark === k.shirt ? k.shirt2 : k.shirt; [k.shirt, k.shirt2].forEach((s, i) => dye(c, s, 0.4).toArray(this.u.uClub.value, (side * 2 + i) * 3));
      let n = 0; this.men.forEach((m, row) => {
        if (m.side !== side) return; const i = n++, wear = m.role === 'coach' ? SUIT : m.role === 'staff' || i % 3 === 0 ? JACKET : SHIRT, long = m.role !== 'sub', skin = team.skin[(i * 4 + 2) % team.skin.length], at = (row * WIDTH + LOOK) * 4, cap = m.role === 'staff' && i === 2;
        const put = (j: number, hex: string, w = 0) => { dye(c, hex, 0.6).toArray(D, at + j * 4); D[at + j * 4 + 3] = w; };
        put(0, wear === SUIT ? '#262a35' : wear ? dark : k.shirt, wear); put(1, wear === SUIT ? (light(k.shirt) ? dark : k.shirt) : wear ? trim : k.shirt2, long && R.chance(0.6) ? 1 : R.chance(0.25) ? 1 : 0); put(2, wear === SUIT ? '#20242e' : long ? '#1c2029' : k.shorts); put(3, k.socks); put(4, long ? '#14161b' : team.boots[i % team.boots.length]); put(5, SKINS[skin]); put(6, wear === SUIT ? HAIRS[5] : skin > 3 ? HAIRS[3] : R.pick(HAIRS.slice(0, 5)));
        D.set([wear === SHIRT ? 0.2 : 0.54, long ? 1 : 0, cap ? 3 : R.pick(DOS), sign(k)], at + 28); D[at + 35] = m.size;
      });
    }); this.stale = true;
  }

  /** Once a frame. mood = what the stands feel and which news has reached them (supporters.ts) */
  update(dt: number, t: number, mood: Pick<Mood, 'now' | 'home' | 'away' | 'hold'>, ball: THREE.Vector3) {
    this.t = t; for (const side of [0, 1]) { const at = mood.now[side * 4 + 2], what = mood.now[side * 4 + 3]; if (at === this.heard[side]) continue; this.heard[side] = at; for (const m of this.men) if (m.side === side) { if (what < 1) m.calm(); else m.hear(NEWS[Math.floor(what) - 1], what % 1, t, this.R); } }
    if (dt <= 0) return; const tense = [mood.home, mood.away].map((v) => Math.max(smooth(0.42, 0.8, v), mood.hold)); let busy = false; for (const m of this.men) { m.step(Math.min(dt, 0.1), t, tense[m.side], ball, this.R); busy ||= m.busy; }
    if (busy || ++this.n % 2 === 0) this.stale = true;      // breathing and looking about does not need every picture
  }
  private write() {
    this.stale = false; const D = this.data; this.men.forEach((m, i) => { const at = i * WIDTH * 4; m.pose(this.rig, this.t); this.rig.store(D, at); D[at + PLACE * 4] = m.x; D[at + PLACE * 4 + 1] = BAY.floor; D[at + PLACE * 4 + 2] = m.spot.z; if (m.role === 'coach') this.u.uCoach.value.setComponent(m.side, m.x); }); this.notes.needsUpdate = true;
  }
}
/** the sign of the club, as the crowd counts them */
const sign = (k: Kit) => Math.max(0, CRESTS.indexOf(k.pattern));
