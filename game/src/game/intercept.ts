import { clamp } from '../core/math.ts';
import { F } from './field.ts';
import { hypot } from './metric.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * Who can stop this attack, and how soon? Who stands nearest to the ball says little about it: he may be running the other way, or the man with the ball is past him already and he only sees his back.
 * So the attack is played on for three seconds as if nobody did anything about it, and every man is asked when his legs get him in its way for the first time.
 */
const LOOK = {
  /** the attack is looked at every STEP seconds, so many times */ STEP: 0.2, N: 17,
  /** the man with the ball runs on as he does now for so many seconds, then straight at the goal, at least that fast, m/s */ ON: 0.6, PACE: 4.5,
  /** he is stopped from in front: that far on the goal side of him, m. Near enough is so near, and no leg gets to a ball higher than HIGH */ FRONT: 0.8, NEAR: 0.75, HIGH: 1.95,
  /** of two who are both there before a high ball has come down the one who has less of a way to go: what a second of it counts */ WAIT: 0.15,
};
/** The most that `stops` says of anybody who gets there while the attack is looked at. Whoever is above it comes too late, and how far above only tells who is less late */
export const LATE = (LOOK.N - 1) * LOOK.STEP * (1 + LOOK.WAIT);
/** where the attack can be stopped at a moment, `up` = the ball is over everybody's head */
interface Spot { x: number; z: number; up: boolean }

/** The attack on the goal of this side, moment by moment. A loose ball goes its way until the first of the others has it, and from there on he runs with it */
export function attack(S: Sim, team: number): Spot[] {
  const b = S.ball, foe = 1 - team, gx = -S.dir[team] * F.HX, o = b.owner, r = o ?? S.inter[foe], from = o ? 0 : S.interT[foe], [ax, , az] = o ? [o.x, 0, o.z] : S.predAt(Math.round(from * 10)), on = o ? LOOK.ON : 0;
  const x0 = ax + (o ? o.vx * on : 0), z0 = az + (o ? o.vz * on : 0), l = hypot(gx - x0, z0) || 1, v = Math.max(LOOK.PACE, r ? hypot(r.vx, r.vz) : 0), W: Spot[] = [];
  for (let i = 0; i < LOOK.N; i++) {
    const t = i * LOOK.STEP; if (t < from) { const [x, y, z] = S.predAt(i * 2 /* its way is known in tenths */); W.push({ x, z, up: y > LOOK.HIGH }); continue; }
    const s = t - from, k = Math.min(Math.max(0, s - on) * v, l) / l, u = Math.min(s, on), x = o && s < on ? ax + o.vx * u : x0 + (gx - x0) * k, z = o && s < on ? az + o.vz * u : z0 * (1 - k), L = hypot(gx - x, z) || 1, f = Math.min(LOOK.FRONT, L) / L;
    W.push({ x: clamp(x + (gx - x) * f, -F.HX, F.HX), z: clamp(z * (1 - f), -F.HZ, F.HZ), up: false });
  }
  return W;
}

/** Seconds until he is in its way. Whoever does not get there in time while it is looked at has the rest of his way added, so that even then the better one is known, but never before one who does get there (see LATE) */
export function stops(S: Sim, p: Pl, W: readonly Spot[]): number {
  const short = (i: number) => Math.max(S.eta(p, W[i].x, W[i].z, LOOK.NEAR) - i * LOOK.STEP, 0.01);      // by how much he misses it at that moment
  for (let i = 0; i < W.length; i++) {
    const { x, z, up } = W[i], t = i * LOOK.STEP; if (up || S.tooFar(p, x, z, t, LOOK.NEAR)) continue; const need = S.eta(p, x, z, LOOK.NEAR), over = need - t;
    if (over <= 0) return (i ? t - (LOOK.STEP * -over) / (short(i - 1) - over) : 0) + need * LOOK.WAIT;
  }
  return LATE + short(W.length - 1);
}
