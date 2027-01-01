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
