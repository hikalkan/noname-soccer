import { clamp, damp, lerp, smooth } from '../core/math.ts';

/**
 * The weight of a running man above his hips. His legs push and his hips go with them at once; back, chest and arms are carried along. When he brakes they go on for a moment, then they
 * are thrown back, and once he stands they swing in and settle. And his arms know what his legs are about to do: off the mark they work before he is fast, and when he brakes they stop
 * working and hold his balance. Shares and seconds, no bones.
 */
export const SWAY = {
  /** how soon his trunk is where his hips have it, rad/s, and how much of the swing is lost on the way: 1 = he never goes too far */ SPRING: 13, LOSS: 0.42,
  /** nobody is dragged along by his belt: a trunk that would be left behind by his own first step is there with that share of its delay only */ LED: 0.3,
  /** m/s² along his way from which it is work, and from which it is all he has */ FROM: 3, ALL: 10,
  /** m/s from which his arms swing as they do at a sprint anyway, and at which they do */ FAST: 5.5, TOP: 8,
  /** the share by which his steps get shorter while he does one or the other */ SHORT: 0.28,
  /** his legs have stopped, his weight has not: how far his trunk comes over them before he stands up straight */ OVER: 1.5,
  /** how soon his hips have caught up with a turn, 1/s, and degrees they are behind it at most */ ROUND: 13, MOST: 22,
};

export class Sway {
  /** what his trunk makes of the lean of his hips: to his own left, forwards */ x = 0; z = 0; private vx = 0; private vz = 0;
  /** 0..1: he gets away, he pulls up */ drive = 0; brake = 0; private over = 0;
  /** degrees his hips are ahead of the way he faces, mostly behind it */ yaw = 0; private yawV = 0; private rate = 0;

  /** `along` = how hard he pushes along his way, m/s²; `v` = how fast he is; `on` = false: neither of it is to be seen on him */
  work(dt: number, along: number, v: number, on: boolean, fresh: boolean) {
    const d = on ? smooth(SWAY.FROM, SWAY.ALL, along) * smooth(SWAY.TOP, SWAY.FAST, v) : 0, b = on ? smooth(SWAY.FROM, SWAY.ALL, -along) * smooth(0.6, 2, v) : 0;
    this.drive = fresh ? 0 : damp(this.drive, d, d > this.drive ? 16 : 5, dt); this.brake = fresh ? 0 : damp(this.brake, b, b > this.brake ? 18 : lerp(3.5, 9, this.drive) /* he sinks out of it slowly, but not while he is on his way again */, dt); this.over = SWAY.OVER * this.brake * smooth(2.2, 0.6, v);
  }
  /** The simulation turns him from one step to the next at any speed; a body does not begin or end a turn like that. `turned` = degrees since the last picture. `on` = false: he is where he is told to be */
  round(dt: number, turned: number, on: boolean, fresh: boolean) {
    if (fresh) { this.yaw = this.yawV = this.rate = 0; return; } if (dt < 1e-4) return; const rate = turned / dt; if (on) this.yawV -= rate - this.rate; this.rate = rate;
    const om = on ? SWAY.ROUND : 2 * SWAY.ROUND, c = this.yawV + om * this.yaw, e = Math.exp(-om * dt); this.yaw = clamp((this.yaw + c * dt) * e, -SWAY.MOST, SWAY.MOST); this.yawV = (this.yawV - om * c * dt) * e;
  }
  /** his hips lean by (x, z) now. `rigid` = he does something for which his trunk belongs to his hips */
  follow(dt: number, x: number, z: number, rigid: boolean) {
    if (rigid) { this.x = x; this.z = z; this.vx = this.vz = 0; return; } z += this.over;
    for (let t = Math.min(dt, 0.1); t > 1e-5; t -= 1 / 120) { const h = Math.min(t, 1 / 120), k = SWAY.SPRING * SWAY.SPRING, c = 2 * SWAY.LOSS * SWAY.SPRING; this.vx += ((x - this.x) * k - this.vx * c) * h; this.vz += ((z - this.z) * k - this.vz * c) * h; this.x += this.vx * h; this.z += this.vz * h; }
  }
  /** how far his trunk is ahead of hips that lean by `z` */
  ahead(z: number) { const d = this.z - z; return d > 0 ? d : d * SWAY.LED; }
  /** he faces another way all of a sudden: `turn` shows him what he carries along from there */
  about(turn: (x: number, z: number) => [number, number]) { [this.x, this.z] = turn(this.x, this.z); [this.vx, this.vz] = turn(this.vx, this.vz); }
}
