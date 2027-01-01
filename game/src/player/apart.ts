import * as THREE from 'three';
import { clamp, lerp } from '../core/math.ts';
import { nearest } from './footing.ts';
import type { Rig } from './pose.ts';

/**
 * Two legs pass beside each other, not through each other. Where the boots go is planned (tread.ts), but his joints are slower than that when he goes to one side and at once back to the other, and then shin or boot of one leg
 * would be drawn inside the other one. This looks at the finished legs: whichever does not carry him goes round, a boot that stands never moves for it.
 */
export const ROOM = {
  /** m between the bones of one leg and those of the other, from knee to toes: so much there is of shin and boot. And a boot on its way to the ball may brush past */ GAP: 0.125, BALL: 0.11,
  /** m a leg is across the other one from which on it goes on to that side: no way leads back through it */ ACROSS: 0.05,
  /** m it goes round at most, m/s it does so and comes back, and the share of it that is seen at the knee */ MOST: 0.29, QUICK: 5, SLOW: 1.5, KNEE: 0.5, /** right after a cut his hips swing round quicker than that: so much more of both, share; and m a boot may have got across the one he stands on and still comes down on its own side then */ HASTE: 0.8, BACK: 0.11,
  /** how often a picture looks again, how long a leg gets, share of its bones, and m his toes are ahead of their joint */ LOOKS: 4, LONG: 0.995, TOES: 0.05,
};
const SIDE = ['L', 'R'], SD = [1, -1], HINGE = new THREE.Vector3(1, 0, 0), points = () => [0, 1, 2].map(() => new THREE.Vector3()), LEGS = [points(), points()], BAR = { a: LEGS[1][0], b: LEGS[1][1], r: 0 };
/** to his own left along the turf, the shortest way from the right leg to the left one, and the one that is looked at */
const _x = new THREE.Vector3(), _n = new THREE.Vector3(), _w = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion();
const left = (rig: Rig) => _x.set(1, 0, 0).applyQuaternion(rig.wq[rig.idx.hips]).setY(0).normalize();

export class Apart {
  /** m each leg is further out than his pose has it, less than 0 = to the other side */ out = [0, 0];

  /** The finished legs in `rig`: `stands` = that boot carries him, `goes` = that one is on its way to the ball. With both of them in the air it is the other one that gives way. `cut` = 0..1: how sharply he has just gone the other way */
  keep(rig: Rig, stands: boolean[], goes: boolean[], dt: number, cut = 0) {
    left(rig); const out = this.out, to = [0, 0], gap = goes[0] || goes[1] ? ROOM.BALL : ROOM.GAP, gives = [0, 1].map((s) => !stands[s] && !(goes[s] && !goes[1 - s] && !stands[1 - s])), free = gives.filter(Boolean).length; let across = false;
    if (free) for (let n = 0; n < ROOM.LOOKS; n++) { // the nearest spot is another one as soon as the leg has moved
      const [L, R] = LEGS, at = [1, 1]; let near = Infinity; for (const s of [0, 1]) this.laid(rig, s, to[s]);
      for (const i of [0, 1]) for (const j of [0, 1]) {
        BAR.a = R[j]; BAR.b = R[j + 1]; const u = nearest(L[i], L[i + 1], BAR, _w), l = _w.length(); if (l >= near) continue; near = l; _n.copy(_w);
        const t = _p.lerpVectors(L[i], L[i + 1], u).sub(_w).distanceTo(R[j]) / (R[j].distanceTo(R[j + 1]) || 1); at[0] = i ? 1 : lerp(ROOM.KNEE, 1, u); at[1] = j ? 1 : lerp(ROOM.KNEE, 1, t);      // a shin goes round with the boot below it, its upper end only half as far
      }
      if (near > gap - 0.002) break; const p = _n.dot(_x); if (!n) { const now = out[0] + out[1]; across = p < (now > 0.01 ? -2 * ROOM.ACROSS : now < -0.01 ? 0 : -ROOM.ACROSS); }      // he makes up his mind for one side and stays with it
      const go = Math.sqrt(Math.max(0, gap * gap - near * near + p * p)), more = across ? -go - p : go - p; for (const s of [0, 1]) if (gives[s]) to[s] = clamp(to[s] + more / (free * at[s]), -ROOM.MOST, ROOM.MOST);
    }
    for (const s of [0, 1]) if (!stands[s]) { const o = out[s], m = (Math.abs(to[s]) > Math.abs(o) || to[s] * o < 0 ? ROOM.QUICK : ROOM.SLOW) * (1 + ROOM.HASTE * cut) * dt; out[s] = o + clamp(to[s] - o, -m, m); if (out[s]) this.lay(rig, s); }
  }
  /** that boot is down, or he does something else with it: it is where it has got to, and nothing is left to come back from. Returns m his leg, too short for that spot, has pulled it up */
  rests(rig: Rig, s: number) { const A = rig.wp[rig.idx['foot' + SIDE[s]]], y = A.y; left(rig); this.lay(rig, s); this.out[s] = 0; return A.y - y; }

  /** knee, ankle and toes of leg `s` when it is `m` further out: its bones get no longer */
  private laid(rig: Rig, s: number, m: number) {
    const I = rig.idx, P = rig.wp, n = SIDE[s], H = P[I['thigh' + n]], K = P[I['shin' + n]], A = P[I['foot' + n]], e = I['toe' + n], [k, a, t] = LEGS[s], up = K.distanceTo(H), low = A.distanceTo(K);
    k.copy(K).addScaledVector(_x, m * SD[s] * ROOM.KNEE).sub(H).setLength(up).add(H); a.copy(A).addScaledVector(_x, m * SD[s]).sub(H).clampLength(0, (up + low) * ROOM.LONG).add(H); t.set(0, 0, ROOM.TOES).applyQuaternion(rig.wq[e]).add(P[e]).add(a).sub(A);
  }
  /** the boot keeps the way it points */
  private lay(rig: Rig, s: number) {
    this.laid(rig, s, this.out[s]); const I = rig.idx, n = SIDE[s], h = I['thigh' + n], b = I['shin' + n], c = I['foot' + n]; _q.copy(rig.wq[c]); rig.reach(h, b, c, LEGS[s][1], HINGE); rig.bendTo(h, b, c, LEGS[s][0]); rig.wq[c].copy(_q); rig.local(c); rig.fk(I['toe' + n]);
  }
}
