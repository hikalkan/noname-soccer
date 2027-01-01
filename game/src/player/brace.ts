import * as THREE from 'three';
import { smooth } from '../core/math.ts';

/** press windows: [hand (0 left, 1 right), from, to] in seconds of the clip - the palm lies on the turf and carries weight */
export type Press = [number, number, number];
export const BRACE = {
  /** s: how long before `from` the hand is already on its way down, and how long after `to` it takes to come off */ DOWN: 0.09, OFF: 0.12,
  /** m from the turf to the wrist of a flat hand */ WRIST: 0.07,
  /** m/s: faster than SLIDE the palm is dragged along with him, slower than HOLD it stays where it is and he comes up over it */ SLIDE: 1.6, HOLD: 0.4,
  /** m/s: that much faster than himself a palm he drags along may be, however his shoulders roll above it */ OWN: 0.5,
  /** m a palm that has been left behind by a slow arm comes back to its spot in one picture */ GIVE: 0.03,
};
/** 0..1: how much of his weight hand `s` takes at time `t` of the clip */
export function pressing(P: Press[] | undefined, s: number, t: number): number {
  let w = 0; if (P) for (const [h, from, to] of P) if (h === s) w = Math.max(w, smooth(from - BRACE.DOWN, from, t) * smooth(to + BRACE.OFF, to, t)); return w;
}

const DOWN = new THREE.Vector3(0, -1, 0), _f = new THREE.Vector3(), _n = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _r = new THREE.Matrix4();
/** a bone that points along `f`, and `n` square to it: both 1 m long */
export const basis =(o: THREE.Matrix4, f: THREE.Vector3, n: THREE.Vector3) => o.makeBasis(f, n, _s.crossVectors(f, n));
/** How a hand lies flat on the turf while its forearm points along `arm`: palm down, fingers on in the same direction. The skeleton is built with its fingers down and outwards, the palm looks at the thigh. `m` = 1 left, -1 right */
export function flat(o: THREE.Quaternion, arm: THREE.Vector3, m: number): THREE.Quaternion {
  _f.set(arm.x, 0, arm.z); if (_f.lengthSq() < 1e-4) _f.set(m * 0.3, 0, 1); basis(_m, _f.normalize(), DOWN); basis(_r, _f.set(m * Math.SQRT1_2, -Math.SQRT1_2, 0), _n.set(-m * Math.SQRT1_2, -Math.SQRT1_2, 0)); return o.setFromRotationMatrix(_m.multiply(_r.transpose()));
}
