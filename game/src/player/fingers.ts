import * as THREE from 'three';
import { DEG, smooth } from '../core/math.ts';
import type { BoneDef } from '../core/assets.ts';

/**
 * The sculpt has one hand for everything: loosely curled, its fingers in one piece, no bones beyond the wrist. Five small ones per hand close it to a fist or lay it flat. They are not part of the
 * skeleton everything else works with: they hang on its hands, and with nothing asked of them the hand is exactly the sculpted one.
 * A place in the left hand, m from its wrist: along it, out of its palm, towards its thumb.
 */
type P3 = readonly [number, number, number];
interface Joint { /** the joint it hangs on, -1 = the hand itself */ on: number; at: P3; /** which way the skin runs on there, degrees out of the plane of the palm */ way: number; /** degrees it bends for a fist, and for a flat hand */ fist: number; flat: number }
/** knuckles, middle joints, last joints: all four fingers as one */
const FINGERS: Joint[] = [{ on: -1, at: [0.084, 0, 0.005], way: 3, fist: 80, flat: -7 }, { on: 0, at: [0.114, 0.003, 0.005], way: 15, fist: 72, flat: -17 }, { on: 1, at: [0.139, 0.014, 0.005], way: 34, fist: 2, flat: -20 }];
/** the little finger begins nearer to the wrist: so much along the hand for each m towards the thumb */
const SLANT = 0.16, /** m on either side of a joint in which the skin goes round it */ SOFT = 0.009;
/** Root and middle joint of the thumb and its tip, as it is and on a fist: beside the first finger, its end on top of it */
const THUMB: P3[] = [[0.040, 0.008, 0.048], [0.070, 0.013, 0.056], [0.0975, 0.017, 0.062]], CLOSED: P3[] = [THUMB[0], [0.066, 0.030, 0.050], [0.076, 0.054, 0.036]];
/** Its flesh does not lie around that line but this much further out, away from the fingers (T and R of the thumb in art/body.py). THICK = m from the middle of the flesh up to which skin is the thumb's own, a padded glove
 * included, and from where on it is the palm's. Measured from the joints instead, the outer side of a glove stayed with the palm and was torn off its tip on a fist; towards the first finger both ways end at the same place */
const FLESH: P3 = [0, 0.0021, 0.0033], THICK = [0.0148, 0.021];
/** the thumb of a flat hand goes out a little, as a share of its way to the fist */
const AWAY = -0.35;

/** what a pose may ask for: 100 = a fist, 0 = as sculpted, FLAT = straight fingers */
export const FLAT = -30, FIST = 100;
const SD = [1, -1], H = Math.SQRT1_2, v3 = (p: P3) => new THREE.Vector3(...p), _v = new THREE.Vector3();
/** from the hand into the resting body, whose arms hang down and outwards; m = 1 left, -1 right */
const rest = (v: THREE.Vector3, m: number) => v.set(m * H * (v.x - v.y), -H * (v.x + v.y), v.z);
/** the line of the knuckles, and the way of the fingers across it */
const LINE = v3([SLANT, 0, 1]).normalize(), ALONG = v3([1, 0, 0]).addScaledVector(LINE, -LINE.x).normalize();
const PLANES = FINGERS.map((j) => ({ at: v3(j.at), way: ALONG.clone().multiplyScalar(Math.cos(j.way * DEG)).add(v3([0, Math.sin(j.way * DEG), 0])) }));
const COUNT = FINGERS.length + 2;
/** all of them together: the bones after those (armpit.ts) are numbered on from there */
export const SMALL = 2 * COUNT;

/** 0..1: how far the skin at `p` is beyond a joint */
const beyond = (p: THREE.Vector3, at: THREE.Vector3, way: THREE.Vector3, soft: number) => smooth(-soft, soft, _v.subVectors(p, at).dot(way));
const ROOT = v3(THUMB[0]), MID = v3(THUMB[1]), OUT = v3(THUMB[2]).sub(ROOT).normalize(), CORE = v3(FLESH).projectOnPlane(OUT);
/** the share each of the five has in the skin at `p` of a left hand */
function shares(p: THREE.Vector3): number[] {
  const far = _v.subVectors(p, ROOT).dot(OUT), off = _v.addScaledVector(OUT, -far).sub(CORE).length(), own = 1 - smooth(THICK[0], THICK[1], off), thumb = own * beyond(p, ROOT, OUT, 0.014), end = beyond(p, MID, OUT, SOFT);
  const [a, b, c] = PLANES.map((q) => beyond(p, q.at, q.way, SOFT)), others = 1 - own; return [a * (1 - b) * others, a * b * (1 - c) * others, a * b * c * others, thumb * (1 - end), thumb * end];
}

/** Hands the skin of both hands over to them, once for each mesh while it loads. They are numbered on from the last bone of the skeleton, the left hand first */
export function handOver(g: THREE.BufferGeometry, bones: BoneDef[]) {
  const P = g.attributes.position.array, I = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array;
  for (const [s, m] of SD.entries()) {
    const hand = bones.findIndex((b) => b.n === (s ? 'handR' : 'handL')), J = bones[hand].j, first = bones.length + s * COUNT, p = new THREE.Vector3();
    for (let i = 0; i < P.length / 3; i++) {
      let k = -1; for (let j = 0; j < 4; j++) if (I[i * 4 + j] === hand && W[i * 4 + j] > 250) k = j; if (k < 0) continue;      // the wrist stays as it is
      const x = m * (P[i * 3] - J[0]), y = P[i * 3 + 1] - J[1]; p.set(H * (x - y), -H * (x + y), P[i * 3 + 2] - J[2]);
      const all = shares(p).map((w, n) => [first + n, Math.round(w * 255)]).filter((q) => q[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 3); if (!all.length) continue;
      const left = 255 - all.reduce((n, q) => n + q[1], 0); all.push([hand, left]); for (let j = 0; j < 4; j++) { I[i * 4 + j] = all[j]?.[0] ?? 0; W[i * 4 + j] = all[j]?.[1] ?? 0; }
    }
  }
}

/** the turn from one direction to another, as an axis and degrees */
const turn = (a: THREE.Vector3, b: THREE.Vector3): [THREE.Vector3, number] => [new THREE.Vector3().crossVectors(a, b).normalize(), a.angleTo(b) / DEG];
const way = (p: P3[], i: number) => v3(p[i + 1]).sub(v3(p[i])).normalize();
/** root and middle joint of the thumb on their way to the fist */
const ROOTS = turn(way(THUMB, 0), way(CLOSED, 0)), ENDS = turn(way(THUMB, 1).applyAxisAngle(ROOTS[0], ROOTS[1] * DEG), way(CLOSED, 1)); ENDS[0].applyAxisAngle(ROOTS[0], -ROOTS[1] * DEG);

/** the small bones of one man */
export class Fingers {
  readonly list: THREE.Bone[] = []; readonly inverses: THREE.Matrix4[] = []; private axes: THREE.Vector3[] = []; private was = [0, 0];
  constructor(hands: THREE.Bone[], bones: BoneDef[]) {
    for (const [s, m] of SD.entries()) {
      const J = v3(bones.find((b) => b.n === hands[s].name)!.j), own: THREE.Bone[] = [];
      const add = (on: number, at: P3, from: P3, axis: THREE.Vector3) => {
        const b = new THREE.Bone(), p = rest(v3(at), m); b.position.copy(p).sub(rest(v3(from), m)); b.matrixAutoUpdate = false; b.updateMatrix(); (on < 0 ? hands[s] : own[on]).add(b); own.push(b);
        this.inverses.push(new THREE.Matrix4().makeTranslation(p.add(J).negate())); this.axes.push(rest(axis.clone(), m).multiplyScalar(-m));      // in a mirror every turn goes the other way
      };
      for (const j of FINGERS) add(j.on, j.at, j.on < 0 ? [0, 0, 0] : FINGERS[j.on].at, LINE); add(-1, THUMB[0], [0, 0, 0], ROOTS[0]); add(3, THUMB[1], THUMB[0], ENDS[0]); this.list.push(...own);
    }
  }
  /** how far each hand is closed, see FIST and FLAT */
  close(curl: readonly number[]) {
    for (const s of [0, 1]) {
      const c = Math.max(FLAT, Math.min(FIST, curl[s])); if (Math.abs(c - this.was[s]) < 0.05) continue; this.was[s] = c; const k = c > 0 ? c / FIST : c / FLAT;
      for (let i = 0; i < COUNT; i++) { const j = FINGERS[i], n = s * COUNT + i, b = this.list[n], a = j ? (c > 0 ? j.fist : j.flat) : (i === 3 ? ROOTS : ENDS)[1] * (c > 0 ? 1 : AWAY); b.quaternion.setFromAxisAngle(this.axes[n], a * k * DEG); b.updateMatrix(); }
    }
  }
}
