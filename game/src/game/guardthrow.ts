import { clamp, clamp01, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { SLIDE } from './ai.ts';
import type { Sim } from './sim.ts';
import { REFLEX } from './strike.ts';
import { best, hang, look, THROW, type Look, type Way } from './throwing.ts';
import type { KickPlan, Pl } from './types.ts';

/**
 * The ball leaves the keeper's hands, and somebody is right there. `throwing.ts` judges the whole way to a team-mate by how far a man reaches; this is about the first
 * step of it, body against body: from where it really goes, who can be there by then, and that nobody gets to it through the keeper. Metres, seconds.
 */
export const GUARD = {
  /** in hand on every rival all the way before he winds up: his arm takes a third of a second, and a man at a sprint is three metres further on by then. And in the moment it leaves him */ SURE: 0.12, TIGHT: 0.05,
  /** so long before it leaves him he can still hold on to it: after that the arm is through, or the ball has dropped out of his hands for a punt */ ARM: 0.1, BOOT: 0.3,
  /** how far in front of him he has the ball, and where it is when he bowls it */ HOLD: 0.34, BOWL: 0.75,
  /** a ball that is suddenly there only touches whom it hits: from the middle of him up to here, and for so long */ SKIN: 0.34, QUICK: 0.18, /** and it has left him behind after */ GONE: 0.3,
  /** middle to middle: a man who has to get round the keeper does not come nearer, and that is how fast he goes round, m/s */ BODY: 0.7, ROUND: 4.5, /** a person who stands still sees the arm go back and is off */ READS: 0.15,
  /** with everything shut he waits so long for a better moment, and then takes what gets past the men around him; from LAST on whatever is left */ WAITS: 2.5, LAST: 6.8,
  /** a rival that near makes him look for room, and so far from the middle he goes for it */ NEAR: 4, WIDE: 10,
};
/** what he has made up his mind about by himself he can think better of; what a person has asked for he does */
export interface Throw extends KickPlan { wary?: boolean }

/** the way a ball leaves him: from where, how fast over the grass, how high it is T seconds later, and for how long that counts */
interface Exit { x: number; z: number; vx: number; vz: number; y: (T: number) => number; t: number }
/** a throw to `q` that leaves in `wind` seconds: he stops for it, and it goes from where he has come round to by then */
function thrown(p: Pl, q: Pl, way: Way, wind: number, S: Sim): Exit {
  const roll = way === 'roll', s = hypot(p.vx, p.vz) / 28, px = p.x + p.vx * s, pz = p.z + p.vz * s; let a = wrapPi(Math.atan2(q.x + q.vx * 0.5 - px, q.z + q.vz * 0.5 - pz) - p.face); for (let i = Math.round(wind * 60); i > 0; i--) a -= clamp(a * TURN, -8 / 60, 8 / 60);
  const lead = wind + (roll ? 0.5 : 0.6), tx = q.x + q.vx * lead, tz = q.z + q.vz * lead, f = Math.atan2(tx - px, tz - pz) - a, r = roll ? GUARD.BOWL : GUARD.HOLD, x = px + Math.sin(f) * r, z = pz + Math.cos(f) * r, dx = tx - x, dz = tz - z, D = hypot(dx, dz) || 1;
  if (roll) { const { v, t } = S.ground(x, z, tx, tz, 9); return { x, z, vx: (dx / D) * v, vz: (dz / D) * v, y: () => 0.2, t }; }
  const [h, t] = hang(D, way === 'high'), vy = (0.3 - h) / t + 5.75 * t; return { x, z, vx: dx / t, vz: dz / t, y: (T) => h + vy * T - 5.75 * T * T, t };
}
/** how far round he comes in a step with the ball in his hands, see `move` in sim.ts */
const TURN = 1 - Math.exp(-9 / 60);
/** a punt `side` = -1 .. 1 of straight ahead, as `climb` in throwing.ts has it: a step forward, and off the boot */
function punted(S: Sim, p: Pl, side: number, wind: number): Exit {
  const d = S.dir[p.team], a = Math.atan2(side * 0.7, 1), l = 0.66 / hypot(1, side), s = hypot(p.vx, p.vz) / 28; return { x: p.x + p.vx * s + d * (0.4 * Math.min(1, wind / THROW.BOOT) + l), z: p.z + p.vz * s + side * l, vx: d * Math.cos(a) * 21, vz: Math.sin(a) * 21, y: (T) => 0.42 + 11 * T - 4.95 * T * T, t: 0.14 };
}
/** how much further it is to a place because the keeper stands in the way */
function detour(k: Pl, f: Pl, x: number, z: number): number {
  const R = GUARD.BODY, ax = f.x - k.x, az = f.z - k.z, bx = x - k.x, bz = z - k.z, a = hypot(ax, az), b = hypot(bx, bz), dx = bx - ax, dz = bz - az, l = hypot(dx, dz) || 1, u = clamp01(-(ax * dx + az * dz) / (l * l));
  if (hypot(ax + dx * u, az + dz * u) >= R || a < 1e-3 || b < 1e-3) return 0; const turn = Math.acos(clamp((ax * bx + az * bz) / (a * b), -1, 1)) - Math.acos(Math.min(1, R / a)) - Math.acos(Math.min(1, R / b));
  return Math.max(0, Math.sqrt(Math.max(0, a * a - R * R)) + Math.sqrt(Math.max(0, b * b - R * R)) + R * Math.max(0, turn) - l);
}
/** Is his boot at the ball `T` seconds from now, sliding along the turf? He lies already, or he goes down for it as soon as he has seen the arm go back. One who would have to go through the keeper's legs has fouled him first */
function swept(k: Pl, f: Pl, x: number, z: number, T: number): boolean {
  if (f.state === 'slide') { const go = Math.min(T, SLIDE.OUT - f.t); return go > 0 && !f.slideHit && hypot(f.vx, f.vz) > SLIDE.SPENT && hypot(x - f.x - f.vx * go - Math.sin(f.face) * SLIDE.BOOT, z - f.z - f.vz * go - Math.cos(f.face) * SLIDE.BOOT) < SLIDE.BALL; }
  const on = T - THROW.REACT, dx = x - f.x, dz = z - f.z, u = clamp01(((k.x - f.x) * dx + (k.z - f.z) * dz) / (dx * dx + dz * dz || 1)); return f.state === 'move' && f.cool <= 0.1 && on > 0 && hypot(k.x - f.x - dx * u, k.z - f.z - dz * u) > SLIDE.LEG
    && hypot(dx - f.vx * THROW.REACT, dz - f.vz * THROW.REACT) < Math.max(SLIDE.PACE, hypot(f.vx, f.vz) + SLIDE.PUSH) * on + SLIDE.BOOT + SLIDE.BALL;
}
/** Seconds in hand over the first rival who gets to a ball that leaves in `wind` seconds, for as long as `e` counts. `ready` = also over one who has yet to go down for it.
 *  Whoever is on his way there already or stands in its way needs no time to think, everybody else has to see the arm go back first */
function spare(S: Sim, p: Pl, e: Exit, wind: number, ready: boolean): number {
  let m = 2; const far = 14 + hypot(e.vx, e.vz) * e.t; for (const f of S.ps) {
    if (f.team === p.team || f.off || f.state === 'down' || hypot(f.x - e.x, f.z - e.z) > far) continue; const wits = S.who(f) ? GUARD.READS : THROW.REACT * clamp01((hypot(f.x - p.x, f.z - p.z) - 1) / 1.6);
    for (let T = 0; T <= e.t; T += T < GUARD.QUICK ? 0.03 : 0.08) {
      const y = e.y(T), x = e.x + e.vx * T, z = e.z + e.vz * T, quick = T < GUARD.QUICK; if (y > (quick ? REFLEX.CROWN : 2.4)) continue;      // over his head
      if (y < 0.7 && T < GUARD.GONE && (ready || f.state === 'slide') && swept(p, f, x, z, wind + T)) return -1; if (quick && hypot(x - p.x, z - p.z) < GUARD.BODY - GUARD.SKIN) continue;      // still between his own arms
      const need = S.eta(f, x, z, quick ? GUARD.SKIN : y > REFLEX.CHIN ? 1.1 : 0.7), dx = x - f.x, dz = z - f.z; m = Math.min(m, (need && need + detour(p, f, x, z) / GUARD.ROUND + wits * (1 - smooth(1, 5, (f.vx * dx + f.vz * dz) / (hypot(dx, dz) || 1)))) - wind - T);
    }
  } return m;
}
/** the first moments of a throw that leaves in `wind` seconds: below 0 somebody is there with it */
export function leaves(S: Sim, p: Pl, q: Pl, way: Way, wind = THROW.ARM, ready = true): number { const e = thrown(p, q, way, wind, S); e.t = Math.min(e.t, GUARD.GONE); return spare(S, p, e, wind, ready); }
/** and those of a punt */
export const rises = (S: Sim, p: Pl, side: number, wind = THROW.BOOT, ready = true): number => spare(S, p, punted(S, p, side, wind), wind, ready);
/** how he throws it to him, `l` = as he sees the whole way: only that he bowls nothing past a man who can still go down for it, if it gets there through the air as well */
export function manner(S: Sim, p: Pl, q: Pl, l: Look = best(S, p, q)): Way {
  if (l.way !== 'roll' || leaves(S, p, q, 'roll') >= 0) return l.way; const flat = look(S, p, q, 'flat'), up = flat.m >= THROW.SAFE ? flat : look(S, p, q, 'high'), o = up.m > flat.m ? up : flat; return o.m >= Math.min(l.m, GUARD.SURE) && leaves(S, p, q, o.way) >= 0 ? o.way : 'roll';
}
/** He has waited long enough: whom does he get it to past the men around him, and with how much in hand? Now his own body counts, and that a ball goes over a head */
export function squeeze(S: Sim, p: Pl): { to: Pl; m: number } | null {
  const d = S.dir[p.team]; let r: { to: Pl; m: number } | null = null; for (const q of S.mates(p.team)) {
    const dx = q.x - p.x, D = hypot(dx, q.z - p.z); if (q === p || q.state !== 'move' || D < 4 || D > 34 || dx * d < -1.5) continue; const way = manner(S, p, q), m = Math.min(leaves(S, p, q, way), spare(S, p, thrown(p, q, way, THROW.ARM, S), THROW.ARM, false)); if (!r || m > r.m) r = { to: q, m };
  } return r;
}
/** his arm is on its way, and what he has seen when he began is no longer true: he holds on to it as long as he still can */
export function holdsOn(S: Sim, p: Pl, k: Throw): boolean {
  const rest = k.at - p.t; if (!k.wary || k.done) return false; if (k.kind === 'gkkick') return rest >= GUARD.BOOT && rises(S, p, k.az, rest, false) < 0;
  return k.kind === 'gkthrow' && !!k.target && rest >= GUARD.ARM && leaves(S, p, k.target, k.roll ? 'roll' : k.power === 1 ? 'high' : 'flat', rest, false) < 0;
}
/** how far in front of him the ball is when he lets it roll: his arm does not go through a man who stands there */
export function bowled(S: Sim, p: Pl): number {
  const ux = Math.sin(p.face), uz = Math.cos(p.face), R = GUARD.SKIN; let r = GUARD.BOWL; for (const f of S.ps) { if (f.team === p.team || f.off || f.state === 'down') continue; const dx = f.x - p.x, dz = f.z - p.z, on = dx * ux + dz * uz, by = Math.abs(dx * uz - dz * ux); if (on > 0 && by < R) r = Math.min(r, on - Math.sqrt(R * R - by * by)); } return Math.max(GUARD.HOLD, r);
}
/** which way he steps along his line to get away from the men around him, -1..1 */
export function room(S: Sim, p: Pl): number {
  let w = 0; for (const f of S.ps) { if (f.team === p.team || f.off || f.state === 'down') continue; const dx = f.x + f.vx * 0.2 - p.x, dz = f.z + f.vz * 0.2 - p.z, D = hypot(dx, dz); if (D < GUARD.NEAR) w -= (Math.sign(dz) || (p.z > 0 ? 1 : -1)) * (1 - D / GUARD.NEAR); }
  return w && p.z * Math.sign(w) < GUARD.WIDE ? Math.sign(w) * lerp(0.5, 0.9, clamp01(Math.abs(w))) : 0;
}
