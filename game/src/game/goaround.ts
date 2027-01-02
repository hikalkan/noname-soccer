import { lerp } from '../core/math.ts';
import { hypot } from './metric.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/** A man at a sprint and one of his own in his way: he sees it coming and runs past him in a small bow instead of into him. Metres, seconds */
const AROUND = {
  /** m/s: slower than this he is no danger to anybody, and so slowly two of them may come together, see Sim.collide */ RUNS: 3, HARD: 2,
  /** so early he sets out for it, and so far from middle to middle he goes past: they touch at 0.95 */ SOON: 0.75, CLEAR: 1.4,
  /** the most he leaves his way for it, sideways for every metre ahead */ MOST: 0.6,
  /** the side he is drifting to already counts for so long: with somebody right in front of him he does not change his mind at every step */ KEEP: 0.15,
};
/** The man with the ball in his hands at the touchline gives way to nobody, see Sim.pullUp: whoever has his place beyond him walks round him. Metres */
const THROWER = {
  /** from so far away he sees him in his way, and so far from middle to middle he goes past: they touch at 0.95 */ SEES: 3.5, CLEAR: 1.05,
  /** he would meet him so squarely that neither shoulder is the nearer one: then he takes the one on the side of the pitch */ EVEN: 0.02,
  /** a person's man: only when the two would touch, only with the arrow pushed at least so far (0..1), which with the sprint is faster than anybody jogs, and not while he still runs away from him, m/s */ TOUCH: 0.95, FIRM: 0.7, LEAVES: 2,
};
/** m/s his legs give him, see Sim.move */
const top = (p: Pl) => (p.run ? 8.6 : 6.1) * p.speed;

/** Bends the way he has chosen (`wx`, `wz`) past the first team-mate he would run into before he is at `to`. With a clear way nothing is changed, and it is his legs that take him round. Whoever is after the ball runs straight */
export function goAround(S: Sim, p: Pl, to: { x: number; z: number }) {
  const m = hypot(p.wx, p.wz); if (m < 0.1 || S.inter[p.team] === p || hypot(p.vx, p.vz) < AROUND.RUNS) return;
  const ux = p.wx / m, uz = p.wz / m, v = lerp(Math.max(0, p.vx * ux + p.vz * uz), top(p) * m, 0.5) /* he is still getting faster: half way between what he runs and what he wants to */; let first = Math.min(AROUND.SOON, hypot(to.x - p.x, to.z - p.z) / v), x = 0, z = 0;
  for (const q of S.ps) {
    if (q.team !== p.team || q === p || q.off || q.leap > 0 || q.state === 'down' || q.state === 'slide') continue;
    // the way as the other one sees it, who may be running himself: when they are nearest, and how far to that side (nx, nz) of it he is then
    const w = q.state === 'move' ? 0.5 : 0, rx = ux * v - lerp(q.vx, q.wx * top(q), w), rz = uz * v - lerp(q.vz, q.wz * top(q), w), c = hypot(rx, rz); if (c < AROUND.HARD) continue; const dx = q.x - p.x, dz = q.z - p.z, t = (dx * rx + dz * rz) / (c * c); if (t <= 0 || t >= first) continue;
    const nx = rz / c, nz = -rx / c, off = dx * nx + dz * nz, side = off - AROUND.KEEP * ((p.vx - ux * v) * nx + (p.vz - uz * v) * nz) < 0 ? 1 : -1, need = AROUND.CLEAR + side * off; if (need <= 0) continue;
    const k = side * Math.min(AROUND.MOST, need / (t * v)); first = t; x = nx * k; z = nz * k;
  }
  if (!x && !z) return; const l = hypot(ux + x, uz + z); p.wx = ((ux + x) / l) * m; p.wz = ((uz + z) / l) * m;
}
/** The way he has chosen (`wx`, `wz`) leads through `t`, nearer than `near` from middle to middle and before he is `far` metres on: he takes the straight line past the nearer shoulder instead, as fast as he was going, and his legs take him round. With a clear way nothing is changed */
function pastShoulder(S: Sim, p: Pl, t: Pl, near: number, far: number) {
  const m = hypot(p.wx, p.wz), dx = t.x - p.x, dz = t.z - p.z, d = hypot(dx, dz); if (m < 0.1 || d > THROWER.SEES || d < 1e-4) return;
  const ux = p.wx / m, uz = p.wz / m, on = dx * ux + dz * uz, off = dx * uz - dz * ux; if (on <= 0 || Math.abs(off) >= near || on >= far) return;      // behind his back, beside his way, or beyond the place he is going to
  const even = off - AROUND.KEEP * (p.vx * uz - p.vz * ux), side = Math.abs(even) > THROWER.EVEN ? -Math.sign(even) : Math.sign(ux * Math.sign(t.z) + uz * S.dir[p.team] * 0.01) || 1;      // straight into the pitch or out of it: the shoulder on the way he attacks
  const sin = Math.min(1, THROWER.CLEAR / d), cos = Math.sqrt(1 - sin * sin), ex = dx / d, ez = dz / d; p.wx = (ex * cos + ez * side * sin) * m; p.wz = (ez * cos - ex * side * sin) * m;
}
/** A throw-in is awaited and `t` has the ball in his hands. Every man of the computer, of either side, whose way leads through him walks round him. For a person's man see `sprintPast` */
export function roundThrower(S: Sim, t: Pl) {
  for (const p of S.ps) { if (p === t || p.off || p.state !== 'move' || S.who(p)) continue; const to = S.plan[p.id]; pastShoulder(S, p, t, THROWER.CLEAR, hypot(to.x - p.x, to.z - p.z)); }
}
/** The same for the man of the other person on the thrower's side, but only while that one holds the sprint and an arrow that leads through him: his legs would run on the spot at his chest until the ball is gone. It is asked afresh in every step, after the arrows have been read: whoever lets go of the sprint, turns the arrow or is past him runs exactly where he points, and so does everybody once the ball has been thrown.
 *  Only the way of his legs is bent, the arrows themselves (Control.mx, mz) stay what they are. Without the sprint he may well want to stand there, and a rival has to keep his distance anyway (Control.respect) */
export function sprintPast(S: Sim, t: Pl) {
  for (const c of S.people.of(t.team)) {
    const p = c.man, x = p.x - t.x, z = p.z - t.z; if (p === t || p.off || p.state !== 'move' || !c.sprint || hypot(c.mx, c.mz) < THROWER.FIRM || p.vx * x + p.vz * z > THROWER.LEAVES * hypot(x, z)) continue;
    pastShoulder(S, p, t, THROWER.TOUCH, Infinity);
  }
}
