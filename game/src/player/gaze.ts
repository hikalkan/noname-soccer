import { Quaternion, Vector3 } from 'three';
import { clamp, damp, hypot, lerp, smooth, type Rng } from '../core/math.ts';

/*
 * Two eyes in a head that turns. They rest on a thing and jump to the next one, and they are there while the head is still setting off. When it comes after them they turn back in it by as much as it turns, so they
 * stay on what they have found. Everything is a tangent in the space of his head: x to his left, y up.
 */
const EYES = {
  /** as far as they turn to a side, and up or down */ SIDE: 0.42, HIGH: 0.3,
  /** something beyond that they do not strain after for long: the share of the way they go back to, and seconds until they begin to and until they are there */ EASY: 0.66, TIRED: [0.25, 0.7],
  /** as far off as they follow a thing without a jump, and how quickly, 1/s; from FAR on they jump at once, in between after WAIT s; and s between two jumps at least */ NEAR: 0.05, FAR: 0.12, FOLLOW: 16, WAIT: 0.05, REST: 0.12, /** and how fast it may go for that, tangents a second */ TOP: 1.4,
  /** how quickly a jump is over, 1/s */ JUMP: 62, /** his head has turned that far in one picture, radians: that was a cut and no movement */ CUT: 0.7,
};
const _v = new Vector3(), _q = new Quaternion();

export class Gaze {
  /** where they are */ x = 0; y = 0; /** and where they are going */ toX = 0; toY = 0;
  /** where the thing was in the last picture, and how fast it goes */ private aimX = 0; private aimY = 0; private vx = 0; private vy = 0;
  private lag = 0; private rest = 1; private strain = 0; private drift = 0; private jx = 0; private jy = 0; private was = new Quaternion(); private known = false; private r: Rng;
  constructor(r: Rng) { this.r = r; }

  /** `gx`, `gy`: where they would have to turn, `calm`: how little they wander about on it, `head`: how his head is turned in the world, `keen`: he does not let go of it, however hard it is to see. Returns how far they jump in this picture, mostly 0 */
  step(dt: number, gx: number, gy: number, calm: number, head?: Quaternion, keen = false): number {
    const { r } = this, cut = !!head && this.carry(head); if ((this.drift -= dt) < 0) { this.drift = r.range(0.35, 1.3); this.jx = r.range(-calm, calm); this.jy = r.range(-calm, calm) * 0.7; }
    const far = hypot(gx / EYES.SIDE, gy / EYES.HIGH); this.strain = clamp(this.strain + (far > 1 && !keen ? dt : -2 * dt), 0, EYES.TIRED[1]);
    const most = lerp(1, EYES.EASY, smooth(EYES.TIRED[0], EYES.TIRED[1], this.strain) * smooth(0.85, 1.3, far)), k = far > most ? most / far : 1; gx = clamp((gx + this.jx) * k, -EYES.SIDE, EYES.SIDE); gy = clamp((gy + this.jy) * k, -EYES.HIGH, EYES.HIGH);
    const mx = gx - this.aimX, my = gy - this.aimY, same = !cut && hypot(mx, my) < EYES.FAR, pace = (v: number, m: number) => (same ? damp(v, clamp(m / dt, -EYES.TOP, EYES.TOP), EYES.FOLLOW, dt) : 0); this.vx = pace(this.vx, mx); this.vy = pace(this.vy, my); this.aimX = gx; this.aimY = gy;
    if (cut) { this.x = this.toX = gx; this.y = this.toY = gy; this.lag = 0; return 0; }
    const off = hypot(gx - this.toX, gy - this.toY); let jump = 0; this.rest += dt; this.lag = off < EYES.NEAR ? 0 : this.lag + dt;
    if (far > 1 /* they wait for it at their end, and have it as soon as his head has come far enough */ || (off >= EYES.NEAR && this.rest > EYES.REST && (off > EYES.FAR || this.lag > EYES.WAIT))) { this.toX = gx; this.toY = gy; this.lag = this.rest = 0; jump = off; } else if (off < EYES.FAR) { const e = 1 - Math.exp(-dt * EYES.FOLLOW); this.toX += this.vx * dt + (gx - this.toX) * e; this.toY += this.vy * dt + (gy - this.toY) * e; }
    const e = 1 - Math.exp(-dt * EYES.JUMP); this.x += (this.toX - this.x) * e; this.y += (this.toY - this.y) * e; return jump;
  }
  /** his head has turned: what they were on is somewhere else in it now. true = he has been put somewhere else */
  private carry(head: Quaternion) {
    const turn = _q.copy(head).invert().multiply(this.was), cut = !this.known || 2 * Math.acos(Math.min(1, Math.abs(turn.w))) > EYES.CUT; this.was.copy(head); this.known = true; if (cut) return true;
    const seen = (x: number, y: number) => { _v.set(x, y, 1).applyQuaternion(turn); _v.multiplyScalar(1 / Math.max(_v.z, 0.2)); const l = Math.max(1, hypot(_v.x / EYES.SIDE, _v.y / EYES.HIGH)); return _v.multiplyScalar(1 / l); };
    seen(this.toX, this.toY); this.toX = _v.x; this.toY = _v.y; seen(this.x, this.y); this.x = _v.x; this.y = _v.y; seen(this.aimX, this.aimY); this.aimX = _v.x; this.aimY = _v.y; return false;
  }
}
