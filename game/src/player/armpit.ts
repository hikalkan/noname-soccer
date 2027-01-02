import * as THREE from 'three';
import { clamp01, DEG, lerp, smooth, TAU } from '../core/math.ts';
import type { BoneDef } from '../core/assets.ts';
import { SMALL } from './fingers.ts';

/**
 * The sculpt hangs its arms, and only a hand's breadth of cloth leads from the trunk to the arm. An arm that goes up in front of him does two things at once: it swings up, and it turns about its own length, half a circle by the
 * time it is over his head. Skin between two bones lies in the middle of where both would put it, and in the middle of half a circle is the axis: the shoulder was pressed flat there, a square corner beside his neck, a cut under
 * the sleeve and a dark hole below that.
 * So a few small bones stand in between, like those of the fingers. The turn about its length comes little by little along the upper arm, as it does in flesh. The cloth under the arm does not turn at all, the arm pulls it up: the
 * whole flank of the shirt goes with it, less and less down to the waist, and what was the armpit is a straight way from there to the sleeve. And over the shoulder lies a cap that goes half the way round with the arm: the middle
 * of a circle is flat, half of the way round it is not.
 * They hang on the skeleton and read it whenever its matrices are made, in the match, in a replay and in a menu. Nothing else knows them, and as long as an arm hangs or runs they lie where the skin was before.
 */
type P3 = readonly [number, number, number];
/** shares of the turn that the three bones in the sleeve have, and m along the arm from where to where one takes over from the other: from the last one on it is the arm itself, before the elbow begins to bend it */
const TURNS = [0.15, 0.45, 0.75], ALONG = [0.07, 0.24] as const;
/** The middle of the left armpit in the resting body, and how high an arm points while its cloth goes over from hanging on it to being pulled up by it: 0 = level, 1 = straight up */
const PIT: P3 = [0.205, 1.33, -0.005], UP = [0.1, 0.85] as const;
/** What is under the arm: m below its axis, m from the axis from where on it is no sleeve any more, and m along the arm where that ends */
const BELOW = [0.02, 0.055] as const, SLEEVE = [0.068, 0.088] as const, ENDS = [0.2, 0.14] as const;
/** The flank that is pulled up: m from the axis of the arm (none of it at the waist, all of it at the armpit), m to the front and to the back, m from the middle of his body */
const FLANK = [0.34, 0.1] as const, DEEP = [0.125, 0.02] as const, WIDE = [0.04, 0.12] as const;
/** No arm turns further than that about its length, radians, outwards. Inwards it has what is left of the circle: far more than any pose asks for on either side (tools/raisedarm.ts looks at all of them) */
const MOST = 240 * DEG;
/** How high an arm points while the cap over its shoulder becomes round: below that it is the plain middle between collar bone and sleeve, the skin of the sculpt. No arm that hangs or runs gets up there */
const ROUND = [-0.3, 0.3] as const;
/** The muscle under that cap draws together while it holds an arm up, and swells: by this share of its size, once the arm is all the way up */
const SWELL = 0.06;
/** An arm that goes up across his breast does not take its armpit along into the ribs: no further inwards than this, m */
const RIBS = 0.03;
/** Only a little slack across the ribs when an arm spreads out sideways.
 * Overhead the seam is free to rise again, as when showing a card. */
const SLACK = 0.008;
/** the bones of one side: those in the sleeve, the web between arm and trunk, the flank on his chest, what of it hangs on his back, and the cap over the shoulder */
const COUNT = TURNS.length + 4, SHIRT = 1;

const SD = [1, -1], SIDE = ['L', 'R'], H = Math.SQRT1_2, ONE = new THREE.Vector3(1, 1, 1), /** the way the arms rest */ AXIS = SD.map((m) => new THREE.Vector3(m * H, -H, 0));
const NONE = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _t = new THREE.Quaternion(), _s = new THREE.Quaternion(), _m = new THREE.Matrix4();

/** Hands the shoulders of a mesh over to them, once while it loads and after the hands (handOver). They are numbered on from the last finger, the left side first */
export function hangOver(g: THREE.BufferGeometry, bones: BoneDef[]) {
  const P = g.attributes.position.array, I = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array, { region } = g.attributes, joint = (n: string) => bones.findIndex((b) => b.n === n), trunk = [joint('chest'), joint('spine')];
  const share = new Map<number, number>(), give = (b: number, w: number) => { if (w > 0) share.set(b, (share.get(b) ?? 0) + w); };
  for (const [s, m] of SD.entries()) {
    const arm = joint('arm' + SIDE[s]), clav = joint('clav' + SIDE[s]), J = bones[arm].j, first = bones.length + SMALL + s * COUNT, chain = [...TURNS.map((_, i) => first + i), arm];
    for (let i = 0; i < P.length / 3; i++) {
      // seen from the shoulder: u along the arm, v above it, z in front of it
      const x = m * (P[i * 3] - J[0]), y = P[i * 3 + 1] - J[1], z = P[i * 3 + 2] - J[2], u = (x - y) * H, v = (x + y) * H, off = Math.hypot(v, z), below = smooth(...BELOW, -v);
      const pulled = region.getX(i) === SHIRT ? below * smooth(...FLANK, off) * smooth(...DEEP, Math.abs(P[i * 3 + 2])) * smooth(...WIDE, m * P[i * 3]) : 0;
      let a = 0; share.clear(); for (let j = i * 4; j < i * 4 + 4; j++) if (I[j] === arm) a += W[j]; else give(I[j], W[j]);
      if (!a && !(pulled && trunk.some((b) => share.has(b)))) continue;
      const web = a * below * smooth(...SLEEVE, off) * smooth(...ENDS, u), k = TURNS.length * clamp01((u - ALONG[0]) / (ALONG[1] - ALONG[0])), n = Math.min(TURNS.length - 1, Math.floor(k));
      give(chain[n], (a - web) * (1 + n - k)); give(chain[n + 1], (a - web) * (k - n)); give(first + TURNS.length, web);
      trunk.forEach((b, j) => { const w = share.get(b) ?? 0; if (!w || !pulled) return; share.set(b, w * (1 - pulled)); give(first + TURNS.length + 1 + j, w * pulled); });
      // over the shoulder the chest leaves its share to the collar bone, which lies on it as long as the arm hangs. Held back down there it drew the middle of a raised shoulder in, and a far shirt has few other corners
      const held = share.get(trunk[0]) ?? 0, lent = Math.min(held, a / 2) * (1 - below); if (lent > 0) { share.set(trunk[0], held - lent); give(clav, lent); }
      // what the collar bone and the first one in the sleeve have in common here belongs to the cap between them
      const both = Math.min(share.get(clav) ?? 0, share.get(first) ?? 0); if (both > 0) { for (const b of [clav, first]) share.set(b, share.get(b)! - both); give(first + COUNT - 1, 2 * both); }
      const best = [...share].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = best.reduce((n, q) => n + q[1], 0), w = best.map((q) => Math.round((q[1] / sum) * 255)); w[0] += 255 - w.reduce((n, x) => n + x, 0);
      for (let j = 0; j < 4; j++) { I[i * 4 + j] = w[j] ? best[j][0] : 0; W[i * 4 + j] = w[j] ?? 0; }
    }
  }
}

/** the bones between the arms and the trunk of one man */
export class Armpits {
  readonly list: THREE.Bone[] = []; readonly inverses: THREE.Matrix4[] = [];
  /** 0..1: how far his left and his right arm have pulled up their cloth. The shader wants to know it too */ readonly up = new THREE.Vector2();
  constructor(by: Record<string, THREE.Bone>, bones: BoneDef[]) {
    const at = (n: string) => new THREE.Vector3(...bones.find((b) => b.n === n)!.j);
    for (const [s, m] of SD.entries()) {
      const arm = by['arm' + SIDE[s]], clav = by['clav' + SIDE[s]], J = at(arm.name);
      const hang = (on: THREE.Bone) => { const b = new THREE.Bone(); b.position.copy(J).sub(at(on.name)); b.matrixAutoUpdate = false; b.updateMatrix(); on.add(b); this.list.push(b); this.inverses.push(new THREE.Matrix4().makeTranslation(-J.x, -J.y, -J.z)); return b; };
      const sleeve = TURNS.map(() => hang(clav)), web = hang(by.chest), flank = hang(by.chest), waist = hang(by.spine), cap = hang(clav), pit = new THREE.Vector3(m * PIT[0], PIT[1], PIT[2]).sub(J);
      // the first one is asked for its matrix after the collar bone and before all the others: it answers for all of them
      sleeve[0].matrixAutoUpdate = true; sleeve[0].updateMatrix = () => {
        const q = arm.quaternion, axis = AXIS[s]; let turn = -m * 2 * Math.atan2(q.x * axis.x + q.y * axis.y, q.w); turn -= TAU * Math.ceil((turn - MOST) / TAU);      // about its own length. What is left of the arm without it is the shortest way up there
        _s.copy(q).multiply(_t.setFromAxisAngle(axis, m * turn)); sleeve.forEach((b, i) => { b.quaternion.copy(_s).multiply(_t.setFromAxisAngle(axis, -m * turn * TURNS[i])); b.matrix.compose(b.position, b.quaternion, ONE); });
        const high = _v.copy(axis).applyQuaternion(q).applyQuaternion(clav.quaternion).y, spread = smooth(0.58, 0.98, m * _v.x), up = smooth(...UP, high), round = smooth(...ROUND, high); this.up.setComponent(s, up);
        cap.quaternion.identity().slerp(_s, 0.5).multiply(_t.setFromAxisAngle(axis, -m * turn * TURNS[0] * 0.5)); cap.matrix.compose(cap.position, cap.quaternion, _w.setScalar(1 + SWELL * up));
        const A = sleeve[0].matrix.elements, C = cap.matrix.elements; for (let i = 0; i < 12; i++) C[i] = lerp(((i % 5 ? 0 : 1) + A[i]) / 2, C[i], round);
        // _m: where the arm takes the cloth, seen from his chest; _v: how far the armpit has come with it
        _m.compose(clav.position, clav.quaternion, ONE).multiply(sleeve[0].matrix); _v.copy(pit).applyMatrix4(_m).sub(pit).sub(web.position); _v.x = lerp(_v.x, m * Math.max(m * _v.x, -RIBS), up);
        _v.x -= m * Math.max(0, m * _v.x - SLACK) * spread;
        // about that armpit the web turns back, from the way the arm has it to the way it hung. All the way it keeps its size: half-way between two matrices it would shrink to half of it
        web.quaternion.copy(clav.quaternion).multiply(sleeve[0].quaternion).slerp(NONE, Math.max(up, spread)); web.matrix.compose(_w.copy(pit).applyQuaternion(web.quaternion).negate().add(pit).add(web.position).add(_v), web.quaternion, ONE);
        flank.matrix.makeTranslation(_w.copy(flank.position).addScaledVector(_v, up)); waist.matrix.makeTranslation(_w.copy(waist.position).addScaledVector(_v.applyQuaternion(by.chest.quaternion), up));
        for (const b of [...sleeve, web, flank, waist, cap]) b.matrixWorldNeedsUpdate = true;
      };
    }
  }
}
