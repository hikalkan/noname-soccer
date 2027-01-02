import { clamp, clamp01, hypot, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import type { Control } from './control.ts';
import { plants, screen } from './dribble.ts';
import type { Sim } from './sim.ts';
import type { Pl, Trap } from './types.ts';

/**
 * A ball he takes out of the air. It gets as far as his shirt, his thigh or his boot and not into him; that part goes along with it for a moment, which takes the pace out of it, and from there it
 * drops by its own weight to where he will be when it is down. Until then no foot leads it: when he turns or runs into it it comes off him, it never goes through him. Metres, seconds.
 */
export const CUSHION = {
  /** any lower and it is a ball for a foot as ever; that low it has to drop before a foot leads it on */ LOW: 0.42, DOWN: 0.24,
  /** from there on he takes it with his thigh, with his chest */ THIGH: 0.76, CHEST: 1.1,
  /** from the middle of him to the middle of the ball when they meet; one that passes further off than that is out of reach of a thigh */ OUT: { chest: 0.31, thigh: 0.37, foot: 0.58 }, FAR: 0.55,
  /** and so far off he still gets to one that flies past him, leaning or stretching out for it */ MISSES: { chest: 0.57, thigh: 0.7, foot: 0.8 },
  /** so long it stays on him, and so far he goes back with it per m/s, at most */ WITH: 0.05, GIVES: 0.008, MOST: 0.08,
  /** up again off him, m/s: so long is it in the air, and rivals have that time */ HOPS: { chest: 0.7, thigh: 1.3, foot: 1.3 },
  /** no quicker than that, seen from him, does he send it on to where he wants it */ SENDS: 2.6,
  /** how soon he is as fast as he wants to be, 1/s */ GATHERS: 4,
  /** where it is to come down: in front of him, and more for every m/s */ AHEAD: 0.6, PACE: 0.014, /** no further off than this he lets it drop where it is */ STAYS: 0.65,
  /** the room he takes while it drops: his chest, his sides with an arm, his legs, and more for every m/s they carry him */ BODY: 0.3, SIDE: 0.37, LEGS: 0.42, STRIDES: 0.025,
  /** A person points away from it while it drops (`goWith`): so far beside or behind him it may come down, a leg still has it there and then (LEG in dribble.ts). Up to the first he goes his new way at once, from the second on he goes along with the ball first */ TAKES: [0.62, 0.8] as const,
  /** meanwhile his legs keep so much out of its way, and so soon is he at its side, 1/s; how hard he brakes and turns, m/s2 (`steer` in sim.ts) */ SPARE: 0.04, CLOSES: 8, BRAKE: 25,
};
/** how fast it drops, m/s2, and seconds until one that is `y` high and goes up with `u` m/s is down */
const DROP = 13, falls = (y: number, u: number) => (u + Math.sqrt(u * u + 2 * DROP * Math.max(0, y - CUSHION.DOWN))) / DROP;
/** a ball that is not down yet: who has taken it, since when, and how far he goes along with it at first */
export interface Soft { by: Pl; t: number; x: number; y: number; z: number }

/** what he takes a ball with that is `y` high and `d` from the middle of him. Has he made up his mind already (`was`), it takes `sure` metres to change it; only his chest is there at once, a leg has to come up first */
export function partAt(y: number, d = 0, was?: Trap['part'], sure = 0): Trap['part'] {
  const C = CUSHION; return y > C.CHEST + (was === 'chest' ? -sure : was ? 0.03 : 0) ? 'chest' : d < C.FAR && y > C.THIGH + (was === 'foot' ? sure : -sure) ? 'thigh' : 'foot';
}
/** a ball that high is with him as soon as it is so near to the middle of him, also while it still comes nearer */
export const within = (y: number) => Math.max(0.36, CUSHION.OUT[partAt(y)]);
/** m from the middle of him to one that high and flies past him which he still gets to. He takes it with what he has got ready for it (`was`), even if it has dropped as low as his thigh by then: that is no reason for his chest to get any further */
export const reaches = (y: number, was?: Trap['part']) => Math.min(CUSHION.MISSES[partAt(y)], was ? CUSHION.MISSES[was] : Infinity);
/** seconds since a ball that is at (x, z) now, seen from him, and moves at (vx, vz) was `r` from the middle of him; 0 = it is not that near yet */
export function since(x: number, z: number, vx: number, vz: number, r: number): number { const v2 = vx * vx + vz * vz, on = x * vx + z * vz, c = x * x + z * z - r * r; return c < 0 && v2 > 1e-6 ? (on + Math.sqrt(on * on - v2 * c)) / v2 : 0; }

/** He has it, somewhere within the last step (`flown` seconds of it): the ball goes back along its way to where it met him */
export function meet(S: Sim, p: Pl, flown: number): Soft | null {
  const b = S.ball, C = CUSHION; if (!p.idx || p.state !== 'move' || b.y <= C.LOW) return null;
  const x = b.x - p.x, z = b.z - p.z, vx = b.vx - p.vx, vz = b.vz - p.vz; p.trap ??= { part: partAt(b.y, hypot(x, z)), left: x * Math.cos(p.face) > z * Math.sin(p.face), dt: 0, x: b.x, y: b.y, z: b.z, done: true };
  const back = Math.min(flown, since(x, z, vx, vz, C.OUT[p.trap.part])), v = hypot(vx, vz, b.vy) || 1, lap = p.trap.part === 'thigh'; b.x -= vx * back; b.y -= b.vy * back; b.z -= vz * back; const g = (Math.min(C.MOST, v * C.GIVES) / v) * smooth(0.18, 0.3, hypot(b.x - p.x, b.z - p.z));
  return { by: p, t: 0, x: vx * g * (lap ? 0.3 : 1), y: Math.min(0, b.vy) * g - (lap ? 0.05 : 0), z: vz * g * (lap ? 0.3 : 1) };      // a chest goes back with it, a thigh goes down
}

/** he stands with it and has a rival on him: he keeps his body between that one and the ball, as `dribble` has it on the ground */
function shields(S: Sim, p: Pl): Pl | null {
  if (hypot(p.wx, p.wz) >= 0.15 || (hypot(p.vx, p.vz) >= 2.5 && p.rub.press <= 0.3)) return null; let f: Pl | null = null, near = 2; for (const q of S.ps) if (q.team !== p.team && !q.off && q.state !== 'down') { const d = hypot(q.x - p.x, q.z - p.z); if (d < near) { near = d; f = q; } } return f;
}

/** as fast as he runs with it, m/s */
const pace = (p: Pl) => (p.run ? 8 : 5.8) * p.speed;

/** Where to with it: on the way he means to go, at his boot by the time it is down. Chest and thigh only nudge it, so a man who turns back on it has to wait for it */
export function sendOn(S: Sim, p: Pl) {
  const b = S.ball, C = CUSHION, T = falls(b.y, S.dr.vy), top = pace(p), wx = p.wx * top, wz = p.wz * top, all = T + C.WITH, e = Math.exp(-C.GATHERS * all), k = (1 - e) / C.GATHERS;
  const vx = wx + (p.vx - wx) * e, vz = wz + (p.vz - wz) * e, v = hypot(vx, vz), x = b.x + S.soft!.x - p.x, z = b.z + S.soft!.z - p.z, d = hypot(x, z), m = smooth(0.6, 2, v), lx = d > 0.1 ? x / d : Math.sin(p.face), lz = d > 0.1 ? z / d : Math.cos(p.face), foe = shields(S, p), fd = foe ? hypot(p.x - foe.x, p.z - foe.z) || 1 : 1, hx = foe ? (p.x - foe.x) / fd : lerp(lx, vx / (v || 1), m), hz = foe ? (p.z - foe.z) / fd : lerp(lz, vz / (v || 1), m), off = S.dr.push * 0.85 /* what a hard one jumps off him, as `dribble` has it */, out = C.AHEAD + v * C.PACE + off;
  const sx = (wx * all + (p.vx - wx) * k + hx * out - x - p.vx * C.WITH) / T - p.vx, sz = (wz * all + (p.vz - wz) * k + hz * out - z - p.vz * C.WITH) / T - p.vz, q = Math.min(1, (C.SENDS + off / T) / (hypot(sx, sz) || 1)); b.vx = p.vx + sx * q; b.vz = p.vz + sz * q;
}

/** A person points somewhere, does not sprint and has no button down: he is getting ready to play it that way. Whoever holds the sprint runs on as he runs, and has to see how he gets back to it */
export const prepares = (c: Control | null): boolean => !!c && !c.sprint && !c.wants && hypot(c.mx, c.mz) > 0.3;

/** Where it comes down, seen from him, if he goes the way he points from now on: metres ahead of him on that way, and metres beside it. The ball flies as it flies, only his own legs are reckoned with */
function lands(S: Sim, C: Soft, p: Pl): [number, number] {
  const b = S.ball, top = pace(p), wx = p.wx * top, wz = p.wz * top, held = Math.max(0, Math.ceil((CUSHION.WITH - C.t) * 60)) /* steps it still lies on him */, n = held + Math.ceil(falls(b.y, S.dr.vy) * 60), m = hypot(p.wx, p.wz) || 1; let x = b.x - p.x, z = b.z - p.z, vx = p.vx, vz = p.vz;
  for (let i = 0; i < n; i++) { const dx = wx - vx, dz = wz - vz, k = Math.min(1, CUSHION.BRAKE / 60 / (hypot(dx, dz) || 1)); vx += dx * k; vz += dz * k; if (i >= held) { x += (b.vx - vx) / 60; z += (b.vz - vz) / 60; } }
  return [(x * p.wx + z * p.wz) / m, (x * p.wz - z * p.wx) / m];
}

/** It is on its way down and the man who has it points elsewhere. Nobody turns a ball in the air: he goes along beside it, out of its way, and brakes and turns just early enough to be on his new way when it is down and a leg still gets to it.
 *  So his body is ready and not the ball. False = it comes down in front of him anyway, there is nothing to get ready for */
export function goWith(S: Sim, C: Soft): boolean {
  const p = C.by, b = S.ball, [on, off] = lands(S, C, p); if (on > Math.abs(off)) return false; const w = smooth(CUSHION.TAKES[0], CUSHION.TAKES[1], hypot(Math.min(0, on), off)); if (!w) return true;
  const x = b.x - p.x, z = b.z - p.z, d = hypot(x, z) || 1, near = CUSHION.LEGS + hypot(p.vx, p.vz) * CUSHION.STRIDES + CUSHION.SPARE, r = (d - near) * CUSHION.CLOSES, vx = b.vx + (x / d) * r, vz = b.vz + (z / d) * r;
  if (w > 0.5 && hypot(b.vx, b.vz) > pace(p)) p.run = true;      // he has sent it off at a sprint: at a jog it would be gone before it is down
  const k = 1 / Math.max(pace(p), hypot(vx, vz)); p.wx = lerp(p.wx, vx * k, w); p.wz = lerp(p.wz, vz * k, w); return true;
}

/** He does not run away from a ball that is still in the air: the further off it is the more he goes to it. Before anybody moves.
 *  On his way to his own goal it only counts how fast it gets away from him: he pushes it along himself, and running after that he would never stop before the line */
export function waitFor(S: Sim) {
  const C = S.soft, b = S.ball; if (!C || b.owner !== C.by || C.by.state !== 'move' || S.opening || (prepares(S.who(C.by)) && goWith(S, C))) return; const p = C.by, home = S.rescue.home(p) && p.vx * S.dir[p.team] < 0, x = b.x + (b.vx - (home ? p.vx : 0)) * 0.12 - p.x, z = b.z + (b.vz - (home ? p.vz : 0)) * 0.12 - p.z, l = hypot(x, z) || 1, w = smooth(CUSHION.STAYS, CUSHION.STAYS + 0.45, l); p.wx = lerp(p.wx, x / l, w); p.wz = lerp(p.wz, z / l, w);
}

/** one step of it, after everybody has moved */
export function sink(S: Sim, C: Soft, dt: number) {
  const b = S.ball, D = S.dr, p = C.by, was = clamp01(C.t / CUSHION.WITH), T = S.opening; C.t += dt; if (T) T.t += dt; screen(S, p, shields(S, p), plants(S, p, dt), 1, dt);
  if (was < 1) { const k = Math.pow(1 - was, 2) - Math.pow(1 - clamp01(C.t / CUSHION.WITH), 2); b.x += p.vx * dt + C.x * k; b.y += C.y * k; b.z += p.vz * dt + C.z * k; b.vy = 0; return; }      // on him: it slows down with him
  b.x += b.vx * dt; b.z += b.vz * dt; S.drop(dt); aside(S, C, dt); if (b.y > CUSHION.DOWN) return;
  S.soft = null; if (T) return; const x = b.x - p.x, z = b.z - p.z; D.h = Math.atan2(x, z); D.first = false; D.u = 0.6; D.T = 0.3; D.push = clamp((hypot(x, z) - 0.46 - hypot(p.vx, p.vz) * CUSHION.PACE) / 0.85, 0, 0.9);      // a foot leads it on from where it is, as in `rollOn`
}
/** he is where it wants to go: it is pushed along by him */
function aside(S: Sim, C: Soft, dt: number) {
  const b = S.ball, p = C.by, x = b.x - p.x, z = b.z - p.z, d = hypot(x, z), nx = d > 0.02 ? x / d : Math.sin(p.face), nz = d > 0.02 ? z / d : Math.cos(p.face), side = Math.abs(nx * Math.cos(p.face) - nz * Math.sin(p.face));
  const r = lerp(lerp(CUSHION.BODY, CUSHION.SIDE, side), CUSHION.LEGS + hypot(p.vx, p.vz) * CUSHION.STRIDES, smooth(1.2, 0.95, b.y)) * lerp(0.72, 1, smooth(CUSHION.WITH, 0.25, C.t)); if (d >= r) return;
  const k = Math.min(r - d, 2.5 * dt), on = (b.vx - p.vx) * nx + (b.vz - p.vz) * nz; b.x += nx * k; b.z += nz * k; if (on < 0) { b.vx -= nx * on; b.vz -= nz * on; }
}
