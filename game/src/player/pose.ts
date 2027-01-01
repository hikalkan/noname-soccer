import * as THREE from 'three';
import { DEG } from '../core/math.ts';
import type { BoneDef } from '../core/assets.ts';
import type { Carriage } from '../game/identity.ts';
import type { Fingers } from './fingers.ts';

/**
 * Poses are flat channel arrays in anatomical degrees so they can be authored, mirrored and blended cheaply.
 * f = flex/forward, s = side (towards own left), t = twist (towards own left)
 */
const CENTER = ['x', 'y', 'z', 'pitch', 'yaw', 'roll',
  'spF', 'spS', 'spT', 'chF', 'chS', 'chT', 'nkF', 'nkS', 'nkT', 'hdF', 'hdS', 'hdT', 'lift'] as const;
const SIDE = ['clU', 'clF', 'arF', 'arA', 'arT', 'foF', 'foT', 'haF', 'haS', 'thF', 'thA', 'thT', 'shF', 'ftF', 'ftR', 'toF', /** the fingers: see FIST and FLAT in fingers.ts */ 'fi'] as const;
type C = (typeof CENTER)[number];
type S = (typeof SIDE)[number];
/** 'L' / 'R' suffix = one side, no suffix = both */
export type PoseKeys = Partial<Record<C | S | `${S}L` | `${S}R`, number>>;

export const CH: Record<string, number> = {};
CENTER.forEach((c, i) => (CH[c] = i));
SIDE.forEach((c, i) => { CH[c + 'L'] = CENTER.length + i; CH[c + 'R'] = CENTER.length + SIDE.length + i; });
export const NCH = CENTER.length + SIDE.length * 2;
export type Pose = Float32Array;
export const newPose = (): Pose => new Float32Array(NCH);

export function toPose(k: PoseKeys, base?: Pose): Pose {
  const p = newPose();
  if (base) p.set(base);
  for (const n in k) {
    const v = (k as any)[n] as number;
    if (n in CH) p[CH[n]] = v;
    else { p[CH[n + 'L']] = v; p[CH[n + 'R']] = v; }
  }
  return p;
}

const NEG = new Set(['x', 'yaw', 'roll', 'spS', 'spT', 'chS', 'chT', 'nkS', 'nkT', 'hdS', 'hdT']);
export function mirrorPose(src: Pose, out: Pose = newPose()): Pose {
  const a = CENTER.length, b = SIDE.length;
  CENTER.forEach((c, i) => (out[i] = NEG.has(c) ? -src[i] : src[i]));
  for (let i = 0; i < b; i++) {
    const l = src[a + i], r = src[a + b + i];
    out[a + i] = r;
    out[a + b + i] = l;
  }
  return out;
}

export function mixPose(out: Pose, a: Pose, b: Pose, t: number) {
  for (let i = 0; i < NCH; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const AL = new THREE.Quaternion().setFromAxisAngle(Z, -45 * DEG), AR = new THREE.Quaternion().setFromAxisAngle(Z, 45 * DEG);
const ALi = AL.clone().invert(), ARi = AR.clone().invert();

function xzy(q: THREE.Quaternion, x: number, z: number, y: number) {
  q.setFromAxisAngle(X, x * DEG);
  q.multiply(_q2.setFromAxisAngle(Z, z * DEG));
  return q.multiply(_q2.setFromAxisAngle(Y, y * DEG));
}

export interface RigBones { root: THREE.Bone; list: THREE.Bone[]; by: Record<string, THREE.Bone> }

/** Points (bone, local offset, radius) that may touch the ground. */
const CONTACT: [string, number, number, number, number][] = [
  ['hips', 0, 0, -0.03, 0.115], ['hips', 0.09, -0.05, -0.06, 0.09], ['hips', -0.09, -0.05, -0.06, 0.09],
  ['chest', 0, 0.12, 0, 0.13], ['armL', 0, 0, 0, 0.075], ['armR', 0, 0, 0, 0.075], ['head', 0, 0.12, 0.0, 0.105],
  ['foreL', 0, 0, 0, 0.042], ['foreR', 0, 0, 0, 0.042], ['handL', 0.05, -0.05, 0, 0.03], ['handR', -0.05, -0.05, 0, 0.03],
  ['shinL', 0, 0, 0.0, 0.056], ['shinR', 0, 0, 0.0, 0.056],
  ['footL', 0, -0.042, -0.045, 0.042], ['footR', 0, -0.042, -0.045, 0.042],
  ['toeL', 0, 0.002, 0.0, 0.021], ['toeR', 0, 0.002, 0.0, 0.021], ['toeL', 0, 0.004, 0.065, 0.021], ['toeR', 0, 0.004, 0.065, 0.021],
];

export class Rig {
  bones: RigBones; hipH: number; list: THREE.Bone[]; idx: Record<string, number> = {}; par: number[];
  /** joint rotations and positions in character space, valid after fk() */
  wq: THREE.Quaternion[]; wp: THREE.Vector3[];
  private contact: { b: number; v: THREE.Vector3; r: number; g: number }[];
  defs: BoneDef[];
  constructor(defs: BoneDef[]) {
    this.defs = defs;
    const by: Record<string, THREE.Bone> = {}, list: THREE.Bone[] = [];
    const J: Record<string, number[]> = {};
    defs.forEach((d) => (J[d.n] = d.j));
    for (const d of defs) {
      const b = new THREE.Bone();
      b.name = d.n;
      const p = d.p ? J[d.p] : [0, 0, 0];
      b.position.set(d.j[0] - p[0], d.j[1] - p[1], d.j[2] - p[2]);
      if (d.p) by[d.p].add(b);
      by[d.n] = b;
      list.push(b);
    }
    this.hipH = J.hips[1]; this.list = list; list.forEach((b, i) => (this.idx[b.name] = i)); this.par = defs.map((d) => (d.p ? this.idx[d.p] : -1));
    this.bones = { root: by.hips, list, by };
    this.wq = list.map(() => new THREE.Quaternion()); this.wp = list.map(() => new THREE.Vector3());
    this.contact = CONTACT.map(([n, x, y, z, r]) => ({ b: this.idx[n], v: new THREE.Vector3(x, y, z), r, g: /^(fore|hand)/.test(n) ? 4 : /^(shin|foot|toe)/.test(n) ? 2 : 1 }));
  }
  static inverses(defs: BoneDef[]) { return defs.map((d) => new THREE.Matrix4().makeTranslation(-d.j[0], -d.j[1], -d.j[2])); }

  /** his own way of carrying trunk and arms on top of any pose, and how much of it is to be seen just now, 0..1 */
  carriage: Carriage | null = null; worn = 0;
  /** how far his hands are closed, left and right, and the small bones that show it: a skeleton nobody sees has none */
  curl = [0, 0]; fingers: Fingers | null = null;
  grasp(l: number, r: number) { this.curl[0] = l; this.curl[1] = r; this.fingers?.close(this.curl); }
  /** writes bone rotations, returns nothing. `ground` 0..1 keeps the lowest body point on the turf */
  apply(p: Pose, ground = 1) {
    const b = this.bones.by, own = this.carriage, w = own ? this.worn : 0, lean = own ? own.lean * w * 0.5 : 0 /* half of it in his back, half in his chest, and his neck gives it back: his eyes stay where they are */;
    const g = (n: string) => p[CH[n]], swing = own ? (own.arms - 1) * w * 0.5 * (g('arFL') - g('arFR')) : 0;
    b.hips.position.set(g('x'), this.hipH + g('y'), g('z'));
    b.hips.quaternion.setFromAxisAngle(Y, g('yaw') * DEG).multiply(_q.setFromAxisAngle(X, g('pitch') * DEG)).multiply(_q.setFromAxisAngle(Z, -g('roll') * DEG));
    xzy(b.spine.quaternion, g('spF') + lean, -g('spS'), g('spT'));
    xzy(b.chest.quaternion, g('chF') + lean, -g('chS'), g('chT'));
    xzy(b.neck.quaternion, g('nkF') - lean, -g('nkS'), g('nkT'));
    xzy(b.head.quaternion, g('hdF') - lean, -g('hdS'), g('hdT'));
    for (const s of ['L', 'R'] as const) {
      const m = s === 'L' ? 1 : -1, A = s === 'L' ? AL : AR, Ai = s === 'L' ? ALi : ARi;
      const c = b['clav' + s].quaternion, up = own ? own.up * w : 0, round = own ? own.round * w : 0, wide = own ? own.wide * w : 0, bent = own ? own.elbow * w : 0;
      c.setFromAxisAngle(Z, m * (g('clU' + s) + up) * DEG).multiply(_q.setFromAxisAngle(Y, -m * (g('clF' + s) + round) * DEG));
      xzy(b['arm' + s].quaternion, -(g('arF' + s) + m * swing), m * (g('arA' + s) + wide), m * g('arT' + s)).multiply(A);
      xzy(_q, -(g('foF' + s) + bent), 0, m * g('foT' + s));
      b['fore' + s].quaternion.copy(Ai).multiply(_q).multiply(A);
      xzy(_q, g('haS' + s), m * -g('haF' + s), 0);
      b['hand' + s].quaternion.copy(Ai).multiply(_q).multiply(A);
      xzy(b['thigh' + s].quaternion, -g('thF' + s), m * g('thA' + s), m * g('thT' + s));
      b['shin' + s].quaternion.setFromAxisAngle(X, g('shF' + s) * DEG);
      xzy(b['foot' + s].quaternion, g('ftF' + s), m * g('ftR' + s), 0);
      b['toe' + s].quaternion.setFromAxisAngle(X, -g('toF' + s) * DEG);
    }
    this.grasp(g('fiL'), g('fiR')); this.fk();
    if (ground > 0) { const up = (-this.lowest(3) + g('lift')) * ground; b.hips.position.y += up; for (const q of this.wp) q.y += up; }
  }

  /** forward kinematics in character space, from bone `from` on (children always come after their parents) */
  fk(from = 0) {
    const L = this.list, Q = this.wq, P = this.wp;
    for (let i = from; i < L.length; i++) {
      const b = L[i], p = this.par[i];
      if (p < 0) { Q[i].copy(b.quaternion); P[i].copy(b.position); } else { Q[i].multiplyQuaternions(Q[p], b.quaternion); P[i].copy(b.position).applyQuaternion(Q[p]).add(P[p]); }
    }
  }
  private static tmp = new THREE.Vector3();
  /** lowest point of the body. what: 1 trunk and head, 2 legs, 4 arms; `bone` limits it to one joint */
  lowest(what = 7, bone = -1) {
    let lo = 1e9;
    for (const c of this.contact) { if (!(c.g & what) || (bone >= 0 && c.b !== bone)) continue; const y = Rig.tmp.copy(c.v).applyQuaternion(this.wq[c.b]).y + this.wp[c.b].y - c.r; if (y < lo) lo = y; }
    return lo;
  }
  /** for a body that lies down: the angle between the turf and the line from hip to shoulder, `d` gets the horizontal direction of the spine */
  slope(d: THREE.Vector3): number {
    const H = this.idx.hips, h = this.wp[H]; d.subVectors(this.wp[this.idx.neck], h).setY(0); if (d.lengthSq() < 1e-4) return 0; d.normalize(); let hy = 1e9, hs = 0, uy = 1e9, us = 0;
    for (const c of this.contact) { if (c.g !== 1) continue; const p = Rig.tmp.copy(c.v).applyQuaternion(this.wq[c.b]).add(this.wp[c.b]), y = p.y - c.r, s = p.x * d.x + p.z * d.z; if (c.b === H) { if (y < hy) { hy = y; hs = s; } } else if (y < uy) { uy = y; us = s; } }
    return Math.atan2(uy - hy, Math.max(0.2, us - hs));
  }
  /** turn everything about the hips so that direction `d` sinks by `a` */
  sinkTowards(d: THREE.Vector3, a: number) { this.bones.by.hips.quaternion.premultiply(_r.setFromAxisAngle(_ax.set(d.z, 0, -d.x), a)); this.fk(); }
  /** turn a finished limb about the line from its root to its end until the joint in the middle is `y` high, by no more than `most` radians */
  swivel(ia: number, ib: number, ic: number, y: number, most = Infinity) {
    const A = this.wp[ia], B = this.wp[ib], C = this.wp[ic]; _d.subVectors(C, A); if (_d.lengthSq() < 1e-5) return; _d.normalize(); _u.subVectors(B, A); const s = _u.dot(_d); _u.addScaledVector(_d, -s); _v.crossVectors(_d, _u); const m = A.y + _d.y * s, R = Math.hypot(_u.y, _v.y); if (R < 1e-3) return;
    const f0 = Math.atan2(_v.y, _u.y), k = Math.max(-1, Math.min(1, (y - m) / R)), q = Math.acos(k), w = (x: number) => Math.atan2(Math.sin(x), Math.cos(x)), a = w(f0 + q), b = w(f0 - q), f = Math.abs(a) < Math.abs(b) ? a : b;
    _r.setFromAxisAngle(_d, Math.max(-most, Math.min(most, f))); this.wq[ia].premultiply(_r); this.wq[ib].premultiply(_r); B.sub(A).applyQuaternion(_r).add(A); this.local(ia); this.local(ib); this.wq[ic].multiplyQuaternions(this.wq[ib], this.list[ic].quaternion);
  }
  /** the same until that joint points to `k`, `w` = share of the way there. The end of the limb stays where it is */
  bendTo(ia: number, ib: number, ic: number, k: THREE.Vector3, w = 1) {
    const A = this.wp[ia], B = this.wp[ib]; _d.subVectors(this.wp[ic], A).normalize(); _u.subVectors(B, A); _u.addScaledVector(_d, -_u.dot(_d)); _v.subVectors(k, A); _v.addScaledVector(_d, -_v.dot(_d)); if (_u.lengthSq() < 1e-5 || _v.lengthSq() < 1e-5) return; _r.setFromAxisAngle(_d, signedAngle(_u, _v, _d) * w); this.wq[ia].premultiply(_r); this.wq[ib].premultiply(_r); B.sub(A).applyQuaternion(_r).add(A); this.local(ia); this.local(ib); this.wq[ic].multiplyQuaternions(this.wq[ib], this.list[ic].quaternion);
  }
  /** move the whole body */
  shift(x: number, y: number, z: number) { const p = this.bones.by.hips.position; p.x += x; p.y += y; p.z += z; for (const q of this.wp) { q.x += x; q.y += y; q.z += z; } }
  /**
   * Two bone reach: a -> b -> c, so that c lands on `t`. The bend changes about the joint's own hinge, then the limb swings by the smallest
   * possible turn, so knees and elbows keep pointing where the pose had them. Returns how far the target was out of reach.
   */
  reach(ia: number, ib: number, ic: number, t: THREE.Vector3, hinge: THREE.Vector3, w = 1): number {
    const P = this.wp, Q = this.wq, A = P[ia], B = P[ib], C = P[ic], T = _t.copy(t); if (w < 1) T.lerpVectors(C, t, w);
    const l1 = _u.subVectors(B, A).length(), l2 = _v.subVectors(C, B).length(), D = _d.subVectors(T, A).length(), max = (l1 + l2) * 0.997, d = Math.min(Math.max(D, Math.abs(l1 - l2) + 0.05), max);
    // bend
    _ax.copy(hinge).applyQuaternion(Q[ib]); const cur = signedAngle(_u, _v, _ax), want = Math.PI - Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2)))), s = cur < 0 ? -1 : 1;
    _r.setFromAxisAngle(_ax, want * s - cur); Q[ib].premultiply(_r); _v.applyQuaternion(_r); C.copy(B).add(_v);
    // swing
    _u.subVectors(C, A).normalize(); _d.normalize(); _r.setFromUnitVectors(_u, _d); Q[ia].premultiply(_r); Q[ib].premultiply(_r); B.sub(A).applyQuaternion(_r).add(A); C.sub(A).applyQuaternion(_r).add(A);
    this.local(ia); this.local(ib); Q[ic].multiplyQuaternions(Q[ib], this.list[ic].quaternion); return D - max;
  }
  /** world rotation of a joint back into its bone */
  local(i: number) { const p = this.par[i]; this.list[i].quaternion.copy(p < 0 ? _r.identity() : _r.copy(this.wq[p]).invert()).multiply(this.wq[i]).normalize(); }
}
/** angle from a to b about axis n */
function signedAngle(a: THREE.Vector3, b: THREE.Vector3, n: THREE.Vector3) { _c.crossVectors(a, b); return Math.atan2(_c.dot(n), a.dot(b)); }
const _t = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3(), _d = new THREE.Vector3(), _ax = new THREE.Vector3(), _c = new THREE.Vector3(), _r = new THREE.Quaternion();
