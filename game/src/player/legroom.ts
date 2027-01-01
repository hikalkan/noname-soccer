import * as THREE from 'three';
import { clamp, lerp } from '../core/math.ts';
import type { Rig } from './pose.ts';

/** How thick a thigh is at the hip and at the knee, a shin and a boot, m; that much of it counts, skin gives a little */
const THICK = { HIP: 0.13, KNEE: 0.07, SHIN: 0.06, BOOT: 0.05 }, SOFT = 0.96;
/** m a knee or a boot gives way at most, m/s it does so and comes back, and how much of its bend a knee may lose over a boot that stands */
const GIVES = { MOST: 0.36, QUICK: 12, SLOW: 3, BENT: 0.6 };
const KNEE = new THREE.Vector3(1, 0, 0), _k = new THREE.Vector3(), _f = new THREE.Vector3(), _e = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion();

/** One leg while a ball that has come off him drops in front of him. Wherever that leg is going, knee and boot stay on his side of the ball; a boot that carries him does not move at all, only its knee gives */
export class Legroom {
  /** so far they have given way, m */ knee = 0; boot = 0;
  /** `B` = the ball, `r` its size, `way` the direction from him to it, all seen from his body; without a ball what is left dies away */
  keep(rig: Rig, side: string, stands: boolean, B: THREE.Vector3 | null, way: THREE.Vector3, r: number, dt: number) {
    if (!B && this.knee + this.boot === 0) return; const I = rig.idx, a = I['thigh' + side], b = I['shin' + side], c = I['foot' + side], e = I['toe' + side], H = rig.wp[a], K = rig.wp[b], A = rig.wp[c], up = K.distanceTo(H), low = A.distanceTo(K);
    const bent = stands ? Math.max(0, _v.copy(K).sub(H).addScaledVector(_f.copy(A).sub(H), -0.5).dot(way)) * GIVES.BENT : GIVES.MOST, give = (knee: number, boot: number) => { _k.copy(K).addScaledVector(way, -Math.min(knee, bent)).sub(H).setLength(up).add(H); _f.copy(A); if (!stands) _f.addScaledVector(way, -boot).sub(_k).setLength(low).add(_k); _e.copy(rig.wp[e]).sub(A).add(_f); };
    let knee = 0, boot = 0; if (B) {
      /** how far the point `t` of the way from P to Q, `thick` as it is, has to go back until it is off the ball */
      const back = (P: THREE.Vector3, Q: THREE.Vector3, t: number, thick: number) => { const v = _v.lerpVectors(P, Q, t).sub(B), on = v.dot(way), R = (thick + r) * SOFT, h = R * R - v.lengthSq() + on * on; return h > 0 ? Math.max(0, on + Math.sqrt(h)) : 0; };
      for (let n = 0; n < 4; n++) { // a thigh swings, it does not slide: a few looks until it is clear
        give(knee, boot); let k = 0, f = 0; for (let t = 0.4; t < 1.01; t += 0.2) k = Math.max(k, back(H, _k, t, lerp(THICK.HIP, THICK.KNEE, t)) / t); for (let t = 0.2; t < 1.01; t += 0.2) f = Math.max(f, back(_k, _f, t, THICK.SHIN)); k = Math.max(k, f); f = Math.max(k, back(_f, _e, 0.5, THICK.BOOT), back(_f, _e, 1, THICK.BOOT));
        if (f < 0.004) break; knee = Math.min(GIVES.MOST, knee + k); boot = Math.min(GIVES.MOST, boot + f);
      }
    }
    this.knee = clamp(knee, this.knee - GIVES.SLOW * dt, this.knee + GIVES.QUICK * dt); this.boot = clamp(boot, this.boot - GIVES.SLOW * dt, this.boot + GIVES.QUICK * dt); if (this.knee + this.boot < 1e-4) return;
    give(this.knee, this.boot); _q.copy(rig.wq[c]); if (!stands) rig.reach(a, b, c, _f, KNEE); rig.bendTo(a, b, c, _k); rig.wq[c].copy(_q); rig.local(c); rig.fk(e);
  }
}
