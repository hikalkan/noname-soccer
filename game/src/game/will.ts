import { hypot } from '../core/math.ts';
import { BLIND } from './control.ts';      // for use while the match runs only, see people.ts
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/** seconds of arrows after which the way he goes is his own, and the pause between two arrow keys that does not end it */
const LED = 0.25, GAP = 0.15;
/** a pass is screened by whoever is that near to the man on the ball, for team-mates of that one no further than FAR, and no more than BACK behind him, metres; so little of the lane is left open then, 0..1 */
const SCREEN = { NEAR: 16, FAR: 30, BACK: 3, OPEN: 0.25 };

/**
 * Does the person at the buttons lead his man somewhere, or does he only wait? The arrows alone tell.
 * They count for a man from the moment he can have seen that he has him: what is still held for the man before, or for a ball his side has just lost, is no will of this one's.
 */
export class Will {
  private man: Pl | null = null; private t = 0; private idle = 0; private x = 0; private z = 0; /** he has led this man at least once since he has him, even if he stands still by now */ led = false;
  /** `counts` = his side has to defend in open play */
  step(dt: number, p: Pl, mx: number, mz: number, counts: boolean) {
    if (p !== this.man || !counts) { this.man = p; this.t = -BLIND; this.idle = 0; this.led = false; return; }
    const m = hypot(mx, mz); if (m > 0.2) { this.t += dt; this.idle = 0; this.x = mx / m; this.z = mz / m; } else if ((this.idle += dt) > GAP) this.t = Math.min(this.t, 0); if (this.leads) this.led = true;
  }
  /** he leads him right now */
  get leads() { return this.t > LED; }
  /** and that way */
  to(dx: number, dz: number) { return this.leads && this.x * dx + this.z * dz > 0.7 * hypot(dx, dz); }
}

/** he stands between the man on the ball and somebody that one could play it to */
export function screens(S: Sim, p: Pl): boolean {
  const o = S.ball.owner; if (!o || o.team === p.team || hypot(o.x - p.x, o.z - p.z) > SCREEN.NEAR) return false; const men = [p];
  return S.mates(o.team).some((q) => q !== o && q.idx > 0 && q.state !== 'down' && (q.x - o.x) * S.dir[p.team] < SCREEN.BACK && hypot(q.x - o.x, q.z - o.z) < SCREEN.FAR && S.lane(o.x, o.z, q.x, q.z, p.team, men) < SCREEN.OPEN);
}
