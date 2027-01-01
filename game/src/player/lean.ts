import * as THREE from 'three';
import { clamp, DEG, hypot, lerp, smooth } from '../core/math.ts';
import { basis, BRACE, flat } from './brace.ts';
import type { Rig } from './pose.ts';

export const LEAN = {
  /** m from the turf to an elbow, or to a wrist, that lies on it */ LOW: 0.045,
  /** m a hand is drawn into the turf until it carries all it can: its wrist is as high as that of a flat hand then */ FIRM: 0.06,
  /** m from shoulder to wrist at least, that is an elbow bent by 137 degrees, and at most, as a share of the whole arm */ NEAR: 0.2, FAR: 0.997,
  /** as far as the palm comes round to the turf for that, radians: a wrist gives no more */ PALM: 45 * DEG,
};
const _u = new THREE.Vector3(), _f = new THREE.Vector3(), _n = new THREE.Vector3(), _u2 = new THREE.Vector3(), _f2 = new THREE.Vector3(), _n2 = new THREE.Vector3(), _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _q = new THREE.Quaternion();
/** the turn that takes a bone from `f` to `g`, and the axis its elbow bends about from `n` to `o` */
const turned = (f: THREE.Vector3, n: THREE.Vector3, g: THREE.Vector3, o: THREE.Vector3) => _q.setFromRotationMatrix(basis(_r, g, o).multiply(basis(_m, f, n).transpose()));

/**
 * The arm he lies on, `s` = 0 left, 1 right, and gets up over: wherever it is drawn into the turf it lies on it. The hand comes straight up, the elbow bends as an elbow does, in the plane in which it is drawn (`Rig.reach` bends it
 * about an axis that a turned in forearm takes along: that folds this arm straight down, and the smallest change decides to which side it comes out of the turf again). Then the elbow goes round the line from shoulder to hand until it
 * lies on the grass, always to the side of his boots. All of it follows from the pose alone, so it is the same however many pictures there are
 */
export function lean(rig: Rig, s: number) {
  const { idx: I, list: L, wq: Q, wp: P } = rig, n = s ? 'R' : 'L', m = s ? -1 : 1, a = I['arm' + n], b = I['fore' + n], c = I['hand' + n], S = P[a], E = P[b], H = P[c], deep = Math.max(0, -rig.lowest(4, c), LEAN.LOW - H.y); if (!deep && E.y >= LEAN.LOW) return;
  _u.subVectors(E, S); _f.subVectors(H, E); _n.crossVectors(_u, _f); const x = H.x - S.x, z = H.z - S.z, high = H.y - S.y, out = hypot(x, z); if (out < 1e-3 || _n.lengthSq() < 1e-10) return;
  // level with the turf: `ux, uz` = from his shoulder to his hand, `bx, bz` = square to that, to his boots. `drawn` = how far round to there the elbow is drawn, 0 = straight below that line
  const l1 = _u.length(), l2 = _f.length(), ux = x / out, uz = z / out, bx = -uz * m, bz = ux * m, firm = smooth(0, LEAN.FIRM, deep), drawn = Math.atan2(_u.x * bx + _u.z * bz, ((_u.x * ux + _u.z * uz) * high - _u.y * out) / hypot(out, high));
  // the hand, seen from his shoulder: `r` m away along the turf and `y` m up
  let y = lerp(H.y + deep, BRACE.WRIST, firm) - S.y, r = Math.max(out, Math.sqrt(Math.max(0, LEAN.NEAR * LEAN.NEAR - y * y))); const k = Math.min(1, ((l1 + l2) * LEAN.FAR) / hypot(r, y)); r *= k; y *= k;
  // the elbow: `on` m along that line and `off` m beside it, `most` = the cosine of the angle from which on it is out of the turf. A hand that carries him does not let it go over to the other side
  const d = hypot(r, y), up = y / d, level = r / d, on = (l1 * l1 - l2 * l2 + d * d) / (2 * d), off = Math.sqrt(Math.max(0, l1 * l1 - on * on)), most = (S.y + on * up - LEAN.LOW) / Math.max(1e-6, off * level);
  let turn = drawn < 0 ? drawn * (1 - firm) : drawn; if (Math.cos(turn) > most) turn = Math.acos(clamp(most, -1, 1));
  const down = off * Math.cos(turn), aside = off * Math.sin(turn), along = on * level + down * up; _u2.set(ux * along + bx * aside, on * up - down * level, uz * along + bz * aside); _f2.set(ux * r, y, uz * r).sub(_u2); _n2.crossVectors(_u2, _f2); if (_n2.lengthSq() < 1e-10) return;
  E.addVectors(S, _u2); H.addVectors(E, _f2); for (const v of [_u, _f, _n, _u2, _f2, _n2]) v.normalize();
  Q[a].premultiply(turned(_u, _n, _u2, _n2)); Q[b].premultiply(turned(_f, _n, _f2, _n2)); Q[c].multiplyQuaternions(Q[b], L[c].quaternion); if (firm) Q[c].rotateTowards(flat(_q, _f2, m), LEAN.PALM * firm); for (const i of [a, b, c]) rig.local(i);
}
