import { Vector3 } from 'three';
import { clamp, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import { F } from '../game/field.ts';
import { G } from '../game/sim.ts';
import { calm } from './body.ts';

/*
 * A keeper picks a ball up off the turf. The simulation has it in his hands from the step in which he decides to, and takes it round him to his chest at once. A man has to get down to it first: in the picture it
 * stays where it lies until his gloves are on it. What his back and his arms do not reach he turns to on his feet, and he stands so that it lies in front of his boots. Then he comes up with it, and round to where the
 * simulation has him by then. Nothing of this gets back into the match.
 */
const PICK = {
  /** seconds until his gloves are on it, and so many more for each radian he has to turn for it */ DOWN: 0.24, ROUND: 0.06, /** and from there until he has it at his chest */ RISE: 0.42,
  /** radians to either side of him he gets to without his feet */ SIDE: 0.3,/** m from the middle of him to the ball he takes: any nearer and it is between his boots */ NEAR: 0.5, FAR: 0.62,
  /** how soon he is back where the simulation has him, and faces that way, 1/s */ BACK: 5.5, TURN: 7,/** he throws it at once: no more than so many times as quick down to it and up, and so many times on the way back */ HURRY: 2, HASTE: 1.7,
};

export class Gather {
  /** he is at it, or still holds what he has picked up */ on = false; /** seconds until his gloves are on it, below 0 = since then */ left = 0; /** he has it up as far as there was time for: now he may throw it */ free = false; /** where it lies until then, the middle of it */ readonly ball = new Vector3();
  /** how far he is from where the simulation has him, m, how much faster, m/s, and how far he has turned beyond it, radians */ x = 0; z = 0; vx = 0; vz = 0; turn = 0; private turnV = 0;
  /** on his own way to it: where he is, how fast and which way he faces, where that ends, and how long it takes */ private own = { x: 0, z: 0, vx: 0, vz: 0, f: 0 }; private to = { x: 0, z: 0, f: 0 }; private all = 1; private face = 0; private fall = 0; /** 0..1: how far down he has to go for it */ private deep = 1;

  clear() { this.on = false; this.x = this.z = this.vx = this.vz = this.turn = this.turnV = 0; }
  /** he has had it for a while: nobody has seen how he got it */
  has() { this.clear(); this.on = this.free = true; this.left = -9; }
  /** it lies at `ball`, and he stands or runs at (x, z) and faces `f` */
  begin(ball: Vector3, x: number, z: number, f: number, vx: number, vz: number) {
    this.clear(); this.on = true; this.free = false; this.ball.copy(ball); this.fall = 0; const dx = ball.x - x, dz = ball.z - z, gap = hypot(dx, dz), at = gap > 0.05 ? wrapPi(Math.atan2(dx, dz) - f) : 0, turn = at - clamp(at, -PICK.SIDE, PICK.SIDE), d = clamp(gap, PICK.NEAR, PICK.FAR);
    this.deep = smooth(1.1, 0.3, ball.y - (G / 2) * (PICK.DOWN / 2) ** 2); this.left = this.all = PICK.DOWN * lerp(0.5, 1, this.deep) + PICK.ROUND * Math.abs(turn); this.face = f; Object.assign(this.own, { x, z, vx, vz, f }); this.to.f = turn; this.to.x = ball.x - Math.sin(f + at) * d; this.to.z = ball.z - Math.cos(f + at) * d;
  }
  /** once per picture. (x, z), `f` and (vx, vz) = what the simulation makes of him in it, `due` = seconds until his arms and legs begin to throw it, Infinity = he takes his time */
  step(dt: number, x: number, z: number, f: number, vx: number, vz: number, due: number) {
    const q = this.own, T = this.left; this.left -= dt * (T > -PICK.RISE ? clamp((T + PICK.RISE) / Math.max(0.01, due), 1, PICK.HURRY) : 1); this.free = this.left <= 0 && (due <= 0 || !this.busy);
    if (T > 0) {
      const b = this.ball; this.fall += G * dt; b.y = Math.max(F.BALL, b.y - this.fall * dt); this.go(dt, T, Math.max(0, this.left)); q.f = this.face + this.to.f * smooth(this.all, 0, this.left);
      this.turnV = dt > 0 ? (wrapPi(q.f - f) - this.turn) / dt : 0; this.x = q.x - x; this.z = q.z - z; this.vx = q.vx - vx; this.vz = q.vz - vz; this.turn = wrapPi(q.f - f); return;
    }
    const om = due < Infinity ? PICK.HASTE : 1; [this.x, this.vx] = calm(this.x, this.vx, PICK.BACK * om, dt); [this.z, this.vz] = calm(this.z, this.vz, PICK.BACK * om, dt); [this.turn, this.turnV] = calm(this.turn, this.turnV, PICK.TURN * om, dt);
  }
  /** on from where he is and as he runs, so that he stands in his place when his hands are there: `T` seconds before it in the last picture, `left` in this one */
  private go(dt: number, T: number, left: number) {
    const q = this.own, u = 1 - left / T, h = (u * T) / Math.max(dt, 1e-6) /* he hurries: all of it goes that much quicker */, a = 1 + u * u * (2 * u - 3), b = u * (1 - u) * (1 - u) * T, c = (6 * u * (1 - u)) / T, d = (1 - u) * (1 - 3 * u), ex = q.x - this.to.x, ez = q.z - this.to.z, vx = q.vx / h || 0, vz = q.vz / h || 0; if (dt <= 0) return;
    q.x = this.to.x + ex * a + vx * b; q.z = this.to.z + ez * a + vz * b; q.vx = (vx * d - ex * c) * h; q.vz = (vz * d - ez * c) * h;
  }
  /** he is still busy with it: his boots take short steps under him */
  get busy() { return this.on && this.left > -PICK.RISE; }
  /** he has only just begun with this one: it is not another one he goes down for */
  get begun() { return this.on && this.left > -PICK.RISE / 2; }
  /** the match and the picture have him in the same place again */
  get home() { return this.left <= 0 && hypot(this.x, this.z) + Math.abs(this.turn) + 0.1 * (hypot(this.vx, this.vz) + Math.abs(this.turnV)) < 0.01; }
  /** 0..1: how far his gloves are on their way to it, how far he is bent, and how far it has come up from there to his chest */
  get reach() { return smooth(this.all, 0.02, this.left); }
  get bend() { return this.deep * (this.left > 0 ? smooth(this.all, 0, this.left) : 1 - this.lift); }
  get lift() { return smooth(0, PICK.RISE, -this.left); }
}
