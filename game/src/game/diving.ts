import { clamp01 } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { hypot, wrapPi } from './metric.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/**
 * The diving header. A low, quick ball from the wing crosses the way of a man on the run, a step ahead of him: if he has made up his mind early he throws himself at it. Nothing here is left to luck, the same run and the same ball
 * always give the same answer, whoever plays him. What comes to his feet he volleys, what lies beyond his push-off he misses. Metres, seconds, radians.
 */
export const DIVE = {
  /** from leaving the ground to the ball: time to throw himself, and no longer than a body hangs in the air */ SOON: 0.25, LATE: 0.34,
  /** he has made up his mind so long before that. A button pressed later finds him with both feet on the grass */ READY: 0.1,
  /** how high the ball is: lower is a matter for his boots, higher for a jump */ LOW: 0.6, HIGH: 1.25,
  /** a ball that passes so near to where his run takes him, and no higher than a leg still swings at it, is one for his boot: nobody throws himself under his own feet. `aerials` in sim.ts volleys up to exactly there, so what is left to the boot here it takes, and no button is lost in between */ STEP: 0.55, SWING: 1.18,
  /** m/s: slower than that he has no run to throw into it, slower than MOVES he stands and waits for it, and a slower ball he takes down */ RUN: 4, MOVES: 2.5, PACE: 9,
  /** share of its pace with which it comes across the pitch at least, and with which it runs the way he does at most: a ball from behind is none for his forehead */ ACROSS: 0.5, WITH: 0.5,
  /** from the middle of him to his forehead when he lies in the air, and how much higher or lower than he meant to his neck still gets it, m */ LENGTH: 0.7, NECK: 0.35,
  /** m/s that a push-off adds to his run, that he may lose in it, and faster than TOP nobody flies */ PUSH: 1.3, HOLD: 1, TOP: 9.8,
  /** m to the side of his run; his chest is round that far already; the goal lies no further to the side of his flight, and no further away */ WIDE: 0.4, CHEST: 0.5, GOAL: 1, NEAR: 16,
  /** nobody's legs that near to his head, nor to the way he slides on after the ball; somebody at his side only has to leave him his own room */ ROOM: 0.7, ON: 0.9, SIDE: 0.4,
  /** s: so far ahead he times his run for it, and what he keeps in hand for the push-off, m */ AHEAD: 1.1, SPARE: 0.1,
  /** m/s² he loses in the air and on the wet grass; seconds from the ball to the grass, and until he is up again */ AIR: 1, TURF: 14, LANDS: 0.2, UP: 1.65,
};
/** he has thrown himself at it: he flies, slides or gets up again */
export const dived = (p: Pl) => p.state === 'kick' && p.clip.startsWith('diveheader');
/** how hard he brakes, `t` seconds after the ball */
export const skid = (t: number) => (t < DIVE.LANDS ? DIVE.AIR : DIVE.TURF);
/** nobody's shot, quick enough, and from the side of the pitch */
export const crossed = ({ ball: b }: Sim) => { const v = hypot(b.vx, b.vz); return !b.owner && !b.shot && v > DIVE.PACE && Math.abs(b.vz) > DIVE.ACROSS * v; };
/** a forehead at (x, z) that comes from (fx, fz) has the goal in front of it */
function faces(S: Sim, p: Pl, x: number, z: number, fx: number, fz: number) { const gx = S.goalX(p.team) - x; return hypot(gx, z) < DIVE.NEAR && Math.abs(wrapPi(Math.atan2(gx, -z) - Math.atan2(x - fx, z - fz))) < DIVE.GOAL; }

/** Where a dive meets the ball on its way `path` ([x, y, z, seconds]), null = this one is not for a dive. `since` = seconds since he has made up his mind */
export function dives(S: Sim, p: Pl, path: number[][], since: number): number[] | null {
  const D = DIVE, b = S.ball, v = hypot(p.vx, p.vz); if (v < D.RUN || since < D.READY || !crossed(S)) return null;
  const ux = p.vx / v, uz = p.vz / v, most = Math.min(D.TOP, v + D.PUSH * (0.4 + 0.8 * p.skill)); if (b.vx * ux + b.vz * uz > D.WITH * hypot(b.vx, b.vz)) return null;
  let hit: number[] | null = null, least = 9; for (const c of path) {
    const [x, y, z, T] = c, dx = x - p.x, dz = z - p.z, w = (hypot(dx, dz) - D.LENGTH) / (T + 1 / 60), off = Math.abs(w - v); if (T < D.SOON) continue; if (y < D.SWING && hypot(dx - p.vx * T, dz - p.vz * T) < D.STEP) return null;
    if (T < D.LATE && y > D.LOW && y < D.HIGH && Math.abs(dx * uz - dz * ux) < D.WIDE && dx * ux + dz * uz > 0 && w > v - D.HOLD && w < most && off < least) { least = off; hit = c; }
  }
  if (!hit) return null; const [x, , z, T] = hit, fly = Math.atan2(x - p.x, z - p.z); return Math.abs(wrapPi(fly - p.face)) < D.CHEST && faces(S, p, x, z, p.x, p.z) && free(S, p, x, z, Math.sin(fly), Math.cos(fly), T) ? hit : null;
}
/** nobody is where he will lie in the air at that moment, and nobody right behind the ball: not into boots, not into a keeper's knees. Somebody at his shoulder does not keep him from it */
function free(S: Sim, p: Pl, x: number, z: number, ux: number, uz: number, T: number) {
  const back = 2 * DIVE.LENGTH, L = back + DIVE.ON; return S.ps.every((q) => {
    if (q === p || q.off) return true; const qx = q.x + q.vx * T - x + ux * back, qz = q.z + q.vz * T - z + uz * back, on = clamp01((qx * ux + qz * uz) / L) * L; return hypot(qx - ux * on, qz - uz * on) > (on > 1.5 * DIVE.LENGTH ? DIVE.ROOM : DIVE.SIDE);
  });
}
/** The run before it. A cross is meant for him, he is on his way and wants to strike it: he runs on to where it will be in front of him instead of turning off to fetch it. Only his legs take him there, and as fast as he runs now, more or less;
 *  whoever stands and waits, or has not made up his mind by then, gets it at his feet */
export function attack(S: Sim) {
  const D = DIVE, p = S.ball.target; if (!p || !p.idx || p.state !== 'move' || p.up /* he goes up for that one */ || S.so || hypot(p.vx, p.vz) < D.MOVES || !crossed(S)) return; const h = S.who(p); if (h ? h.air()?.kind !== 'shoot' : S['airPlan'](p, hypot(S.goalX(p.team) - p.x, p.z)) !== 'shot') return;
  const q = S.ghost(); let least = 99, x = 0, z = 0; for (let i = 1; i < D.AHEAD * 30; i++) {
    S.fly(q, 1 / 60, false); S.fly(q, 1 / 60, false); const T = i / 30; if (q.y < D.LOW && q.vy < 0) break; if (T < D.SOON || q.y < D.LOW || q.y > D.HIGH || !faces(S, p, q.x, q.z, p.x, p.z)) continue;
    const dx = q.x - p.x, dz = q.z - p.z, l = hypot(dx, dz), w = (l - D.LENGTH - D.SPARE) / T, wx = (dx / l) * w, wz = (dz / l) * w, off = hypot(wx - p.vx, wz - p.vz); if (w > D.RUN && off < least && S.eta(p, q.x, q.z, D.LENGTH + D.SPARE) < T) { least = off; x = wx; z = wz; }
  }
  if (least > 98) return; const w = hypot(x, z); p.run = w > 5.5 * p.speed; const k = 1 / Math.max(w, (p.run ? 8.6 : 6.1) * p.speed); p.wx = x * k; p.wz = z * k; p.shuffle = false;
}
