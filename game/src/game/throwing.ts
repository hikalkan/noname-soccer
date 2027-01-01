import { clamp01, hypot, lerp } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/**
 * What a keeper sees before he gives the ball away: its whole way, from the moment it really leaves him, against everybody who could be there
 * by then. Bowled along the turf any foot cuts it out. Thrown flat it passes the forwards at the height of their foreheads. Thrown high it comes
 * over the top, out of the raised hand, and punted it clears them once it has climbed, so only the men right in front of him count. Metres, seconds.
 */
export type Way = 'roll' | 'flat' | 'high';
export const THROW = {
  /** in hand on every rival: nothing to think about */ SAFE: 0.2,
  /** less than this and he keeps the ball away from there */ LEAST: 0,
  /** nobody bowls it further */ ROLL: 18,
  /** from the button to the release, arm and boot, as in Sim.HIT */ ARM: 0.32, BOOT: 0.42,
  /** a rival sees him wind up and is off this much later */ REACT: 0.2,
  /** the ball leaves the hands at this height, a high one the raised arm, where the picture has it */ HAND: 1.12, OVER: 1.9,
  /** how much longer a high one is in the air; the arm has done the first part of the climb */ HANG: 0.3,
};
export interface Look { way: Way; /** seconds in hand over the quickest rival, on the way and where it comes down */ m: number; /** and over the first one to close down the man who gets it */ calm: number; /** where that is */ x: number; z: number }

/** a thrown ball: how high it is when he lets go of it, and the seconds it is in the air */
export const hang = (D: number, high: boolean): [number, number] => [high ? THROW.OVER : THROW.HAND, 0.62 + D * 0.024 + (high ? THROW.HANG : 0)];

/** seconds in hand before a rival gets a foot, the chest or his forehead to a ball that leaves in `wind` seconds; `at` = where it is T seconds later */
function hand(S: Sim, foe: number, wind: number, t: number, n: number, x0: number, z0: number, x1: number, z1: number, at: (T: number) => [number, number]): number {
  const X = (x0 + x1) / 2, Z = (z0 + z1) / 2, R = hypot(x1 - x0, z1 - z0) / 2 + 12; let m = 2;
  for (const f of S.ps) {
    if (f.team !== foe || f.off || f.state === 'down' || hypot(f.x - X, f.z - Z) > R) continue;
    const me = !!S.who(f), late = me ? 0.04 : THROW.REACT * clamp01((hypot(f.x - x0, f.z - z0) - 0.6) / 1.6), more = me ? 0.12 : 0;      // whoever is at his chest already goes with every move he makes, and so does the man at the keyboard, who is forgiven a little more
    for (let i = 0; i <= n; i++) {
      const T = (t * i) / n, [u, y] = at(T); if (y > 2.4) continue;      // over everybody
      const near = (y > 1.45 ? (T < 0.16 ? 0.7 : 1.1) : T >= 0.18 ? 0.7 : y > 0.3 ? 0.34 : 0.45) + more;      // up for a header he covers more ground, at a ball that is suddenly there he only gets what hits him
      m = Math.min(m, S.eta(f, lerp(x0, x1, u), lerp(z0, z1, u), near) + late - wind - T);
    }
  }
  return m;
}
/** where he stands when it leaves him: he stops for it */
const from = (p: Pl): [number, number] => { const s = hypot(p.vx, p.vz) / 28; return [p.x + p.vx * s, p.z + p.vz * s]; };

/** one way of getting it from keeper `p` to `q`, begun now */
export function look(S: Sim, p: Pl, q: Pl, way: Way): Look {
  const foe = 1 - p.team, roll = way === 'roll', lead = THROW.ARM + (roll ? 0.5 : 0.6), x = q.x + q.vx * lead, z = q.z + q.vz * lead, [px, pz] = from(p), L = hypot(x - px, z - pz) || 1, k = (roll ? 0.75 : 0.34) / L;
  const x0 = lerp(px, x, k), z0 = lerp(pz, z, k), D = hypot(x - x0, z - z0) || 1, g = S.ground(x0, z0, x, z, 9), a = S.fric() / 2, [h, t] = roll ? [0.2, g.t] : hang(D, way === 'high'), vy = (0.3 - h) / t + 5.75 * t, by = THROW.ARM + t;
  const m = hand(S, foe, THROW.ARM, t, Math.max(6, Math.ceil(D / (way === 'high' ? 0.3 : 1.1))) /* a high one is within reach only for a moment: a closer look */, x0, z0, x, z, roll ? (T) => [Math.min(1, (g.v * T - a * T * T) / D), 0.15] : (T) => [T / t, h + vy * T - 5.75 * T * T]);
  let calm = 3; for (const f of S.ps) if (f.team === foe && !f.off) calm = Math.min(calm, S.eta(f, x, z, 0.7) - by);
  return { way, m: m - Math.max(0, S.eta(q, x, z, 0.7) - by), calm, x, z };
}
/** the best way to him: along the turf if it is free, flat if that is, otherwise over their heads */
export function best(S: Sim, p: Pl, q: Pl): Look {
  let b: Look | null = null;
  for (const way of ['roll', 'flat', 'high'] as const) {
    if (way === 'roll' && hypot(q.x - p.x, q.z - p.z) >= THROW.ROLL) continue;
    const l = look(S, p, q, way); if (l.m >= THROW.SAFE) return l; if (!b || l.m > b.m) b = l;
  }
  return b!;
}
/** a punt `side` = -1 .. 1 of straight ahead: only the men it has to climb over count, where it comes down is anybody's guess */
export function climb(S: Sim, p: Pl, side: number): number {
  const d = S.dir[p.team], a = Math.atan2(side * 0.7, 1), l = 0.66 / hypot(1, side), [px, pz] = from(p), x0 = px + d * (0.4 + l), z0 = pz + side * l, x1 = x0 + d * Math.cos(a) * 3, z1 = z0 + Math.sin(a) * 3;
  return hand(S, 1 - p.team, THROW.BOOT, 0.14, 5, x0, z0, x1, z1, (T) => [T / 0.14, 0.42 + 11 * T - 4.95 * T * T]);
}
/** the way out for a punt nearest to the one he has in mind */
export function clearest(S: Sim, p: Pl, side: number): number {
  let b = side, bm = -9; for (const o of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) { const s = side + o; if (Math.abs(s) > 1) continue; const m = climb(S, p, s); if (m >= THROW.LEAST) return s; if (m > bm + 0.02) { bm = m; b = s; } }
  return b;
}
