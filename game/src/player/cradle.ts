import * as THREE from 'three';
import { DEG, smooth } from '../core/math.ts';
import type { Rig } from './pose.ts';

/** the middle of a ball between his palms, seen from the left hand; the right hand mirrors it */
export const PALM = new THREE.Vector3(-0.030, -0.164, 0.012);
/** the same for a ball a keeper hugs, seen from his left glove: it sits deeper in his arms */
export const CATCH = new THREE.Vector3(0.03, -0.09, 0.03);

/** how his left glove lies on the ball: the way the palm looks and the way the fingers point, and to which side of the arm the elbow hangs */
interface Grip { palm: THREE.Vector3; fingers: THREE.Vector3; elbow: THREE.Vector3 }
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), quat = () => new THREE.Quaternion();
/** in front of his face and over it both gloves are behind the ball, fingers up; at his chest they hold it from the sides and from below, fingers ahead */
const HIGH: Grip = { palm: v3(-0.86, 0.1, 0.5), fingers: v3(-0.25, 1, 0.1), elbow: v3(0.45, -1, 0.1) }, CHEST: Grip = { palm: v3(-0.85, 0.5, 0.15), fingers: v3(-0.2, 0.3, 1), elbow: v3(0.5, -0.8, -0.4) };
/** m the ball is over his shoulders: up to LOW he holds it as at his chest, from TOP on as over his head */
const LOW = -0.2, TOP = 0.2;
/** radians a wrist bends and a forearm turns at most. With a ball in his hands an arm that reaches across has its elbow in front of his chest, by so much */
const BEND = 48 * DEG, TURN = 80 * DEG, ACROSS = 2;

const SIDE = ['L', 'R'], SD = [1, -1], BOTH = [0, 1], FINGERS = SD.map((m) => v3(m * Math.SQRT1_2, -Math.SQRT1_2, 0));
const _f = v3(), _n = v3(), _c = v3(), _w = v3(), _e = v3(), _d = v3(), _m = new THREE.Matrix4(), ideal = quat(), arm = quat(), fore = quat(), hand = quat(), _q = quat();
const basis = (f: THREE.Vector3, n: THREE.Vector3, o: THREE.Matrix4) => o.makeBasis(f, n, _c.crossVectors(f, n));
/** the skeleton is built with arms and fingers down and outwards and the palms looking at the thighs */
const BUILT = SD.map((m, s) => basis(FINGERS[s], v3(-m * Math.SQRT1_2, -Math.SQRT1_2, 0), new THREE.Matrix4()).transpose());
/** the turn that lays a bone of arm `s` along `f`, its inner side towards `n` */
const along = (o: THREE.Quaternion, f: THREE.Vector3, n: THREE.Vector3, s: number) => o.setFromRotationMatrix(basis(f, n, _m).multiply(BUILT[s]));

/** Both gloves on a high ball at `B`, seen from his body, `w` = 0..1 of the way there from the pose he is in, `own` = 0..1: he has it already. Each has its own side of the ball: the wrists follow from that, and the elbows hang under them */
export function cradle(rig: Rig, B: THREE.Vector3, w: number, own = 0, arms = BOTH) {
  const I = rig.idx, L = rig.list, k = smooth(LOW, TOP, B.y - (rig.wp[I.armL].y + rig.wp[I.armR].y) / 2);
  for (const s of arms) {
    const m = SD[s], a = I['arm' + SIDE[s]], b = I['fore' + SIDE[s]], c = I['hand' + SIDE[s]], S = rig.wp[a], l1 = S.distanceTo(rig.wp[b]), l2 = rig.wp[b].distanceTo(rig.wp[c]);
    _n.lerpVectors(CHEST.palm, HIGH.palm, k).normalize(); _f.lerpVectors(CHEST.fingers, HIGH.fingers, k); _n.x *= m; _f.x *= m; along(ideal, _f.addScaledVector(_n, -_f.dot(_n)).normalize(), _n, s); hand.copy(ideal);
    for (let i = 0; i < 4; i++) { // where the wrist is depends on how the hand is held, and how far it bends on where the elbow is. The last word has the ball
      _w.copy(B).sub(_d.set(m * PALM.x, PALM.y, PALM.z).applyQuaternion(hand)).sub(S); const d = Math.min(Math.max(_w.length(), Math.abs(l1 - l2) + 0.12), (l1 + l2) * 0.99), x = (l1 * l1 - l2 * l2 + d * d) / (2 * d); _w.normalize();
      _e.lerpVectors(CHEST.elbow, HIGH.elbow, k); _e.x *= m; _e.z += ACROSS * own * Math.max(0, -m * _w.x); _e.addScaledVector(_w, -_e.dot(_w)).normalize().multiplyScalar(Math.sqrt(Math.max(0, l1 * l1 - x * x))).addScaledVector(_w, x);
      _f.copy(_w).multiplyScalar(d).sub(_e).normalize(); _e.normalize(); _n.crossVectors(_e, _f).normalize().multiplyScalar(m); along(arm, _e, _n, s); along(fore, _f, _n, s);
      _q.copy(fore).invert().multiply(ideal); const t = 2 * Math.atan2(_d.set(_q.x, _q.y, _q.z).dot(FINGERS[s]), _q.w), turn = Math.atan2(Math.sin(t), Math.cos(t)); fore.multiply(_q.setFromAxisAngle(FINGERS[s], Math.min(TURN, Math.max(-TURN, turn))));
      if (i < 3) { const bend = fore.angleTo(ideal); hand.copy(fore).slerp(ideal, bend > BEND ? BEND / bend : 1); }
    }
    L[a].quaternion.slerp(_q.copy(rig.wq[rig.par[a]]).invert().multiply(arm), w); L[b].quaternion.slerp(_q.copy(arm).invert().multiply(fore), w); L[c].quaternion.slerp(_q.copy(fore).invert().multiply(hand), w); rig.fk(a);
  }
}
