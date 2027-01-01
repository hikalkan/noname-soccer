import { clamp, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import { BIG, stride } from './gait.ts';
import type { Sim } from './sim.ts';
import { coast, REFLEX } from './strike.ts';
import { FIRST, goAfter } from './touch.ts';
import { leads } from './tricks.ts';
import type { Pl } from './types.ts';

/**
 * Running with the ball. As long as a leg gets to it the foot leads it: a small touch with every step, left and right in turn. Into open grass he pushes it far ahead of him, and from then on it is
 * on its own: the turf slows it down, he runs after it, and no foot does anything to it before he has caught up. The same goes for every ball that is further away than a leg is long when he changes his mind.
 * With a rival about he keeps it short and on the side away from him; when he stops he puts his sole on it. Radians, metres, seconds.
 */
export const DRIB = {
  /** from the middle of him: as far as a foot gets; where the ball is while he runs, plus so much for every m/s; under his sole; away from the man he shields it from */
  LEG: 0.95, FRONT: 0.46, PACE: 0.014, SOLE: 0.36, HIDE: 0.46,
  /** how far a touch sends it on, per m/s of his own: with every step, with every other one at a sprint, and either of them where there is no room for it */ STEP: 0.036, STRIDE: 0.105, SHORT: 0.012, TIGHT: 0.065,
  /** a push into open grass: as far as it gets away from his foot, the longest first; what the turf takes off a ball he has got under, seen from a clean pass; the fastest rival has to be so much later there, and whoever gets so near to it all the same has it */ FAR: [1, 0.75], DRAG: 3, SPARE: 0.5, TAKES: 0.45,
  /** he only does that at a sprint, once he has held his way for so long, and not so near to goal that he would rather shoot */ FAST: 7.2, STEADY: 0.5, GOAL: 24,
  /** he wants it back while it is out there: how fast it dies on the grass, 1/s, and the share of his own pace that it keeps (as with `coast` in strike.ts, it only ever gets slower); how hard he brakes himself, m/s2 (`steer` in sim.ts); how much of his new way is in his run before he has got to it, no more than a leg makes up for */ DIES: 10, LEFT: 0.2, BRAKE: 25, BEND: 0.18,
  /** he has caught up: near enough for any foot, or for the one that is in front of him just now */ HAS: 0.54, SWING: 0.82,
  /** a rival further away than this does not matter, and from there on he is right beside him; how much of the way to the far foot the ball goes before there is a shoulder to feel (shoulder.ts does the rest) */ SEES: 3.6, BESIDE: 1.6, ASIDE: 0.75,
  /** nobody takes a ball round himself any quicker, rad/s */ ROUND: 15,
  /** Somebody who holds no arrow turns his back to a rival by himself, but only for so long: seconds until he follows him more slowly, and until he is rooted and the ball stays where it lies. A second with an arrow makes up for so many of them */ GUARD: 0.9, ROOTED: 1.9, FRESH: 3,
  /** m/s: slower than this he stands, and whoever wants the ball goes round him; so far from the middle of him, m */ STANDS: 1.5, CLEAR: 0.95,
  /** His body is a shield as far as his feet are planted: from here down he begins to set them as he brakes, m/s, slower than STANDS he has; and they slip again, more and more, when a rival pushes him along as fast as that. So quickly it is there and gone again, 1/s */ PLANTS: 4.2, SLIPS: [3.4, 4.6], SETS: 8, OPENS: 3,
  /** and for a rival it is one only where he is in between: cosine between him and the ball from which on he covers some of it, and all of it; and how far he may have his chest turned to that rival, cosine as well */ COVERS: [0, 0.6], CHEST: [0.35, 0.85],
  /** so far either side of the middle of him a man who has thrown himself in front of a shot has his legs in the way, m; and from the middle of him to a ball on its own that touches them (as SHIN in tricks.ts) */ SPREAD: 0.42, SHIN: 0.32,
};
/** the moment in the running cycle (gait.ts) at which a foot is in front of him: left, right */
const FEET = [0.93, 0.43] as const, part = (x: number) => ((x % 1) + 1) % 1;

/** the ball between two touches of the man who runs with it */
export interface Carry {
  /** 0..1 on its way to the next touch, and how long that takes */ u: number; T: number; /** the way it lies, seen from him */ h: number; /** how far the last touch sends it on */ push: number;
  /** the foot that has it next: 1 left, -1 right */ side: number; /** up or down */ vy: number; /** he has only just taken it, no other touch yet: `push` is what it jumps off his foot */ first?: boolean;
  /** a rival near him, not yet at his shoulder: the ball goes to the other side, -1 right .. 1 left */ far?: number;
  /** the last touch was one of a sprint: when he slows down before the next one he gathers it */ long?: boolean;
  /** seconds it has been rolling out of reach of his feet, 0 = he has it there; `hold` = he wants it back now, not at the end of its way */ free?: number; hold?: boolean;
  /** a first touch he wants back (`rolls` in touch.ts): seconds until his sole has stopped it */ sole?: number; /** the way he wants to go and since when */ way?: number; calm?: number;
  /** whose it is; seconds he has held no arrow, and those of them with a rival at him. They go on when he gets back a ball that nobody else has had since */ by?: Pl; idle?: number; stood?: number;
  /** 0..1: how much he is about to get his body between the nearest rival and the ball. He turns with it (`move` in sim.ts); what that is worth already is `shield` of the man */ guard?: number; /** 0..1: he holds no arrow and digs his heels in with a rival at him, also while that one still pushes him along */ digs?: number; /** m/s his own legs still carry him */ slow?: number;
}

/** the nearest rival on his feet, no further away than r */
function rival(S: Sim, o: Pl, r: number): Pl | null { let f: Pl | null = null; for (const q of S.ps) if (q.team !== o.team && !q.off && q.state !== 'down') { const d = hypot(q.x - o.x, q.z - o.z); if (d < r) { r = d; f = q; } } return f; }

/** m/s he makes the way his arrow points, without the weight that pushes him along: nothing when he holds none */
const gains = (o: Pl) => { const l = hypot(o.wx, o.wz); return l > 0.01 ? Math.max(0, ((o.vx - o.rub.px) * o.wx + (o.vz - o.rub.pz) * o.wz) / l) : 0; };
/** How firmly his feet are planted, 1 = he stands .. 0 = he runs, once a step. Without an arrow his legs brake as hard as they grip (`steer` in sim.ts): what makes him any faster than that is the man who leans on him, and that one has to push him along at a run before his feet slip */
export function plants(S: Sim, o: Pl, dt: number): number {
  const D = S.dr, v = hypot(o.vx, o.vz), still = hypot(o.wx, o.wz) < 0.15; D.slow = still ? Math.min(v, Math.max(0, (D.slow ?? v) - DRIB.BRAKE * o.rub.grip * dt)) : v; const legs = 1 - smooth(DRIB.STANDS, DRIB.PLANTS, D.slow); D.digs = still && legs && rival(S, o, 2) ? legs * guards(D) : 0; return legs * (1 - smooth(DRIB.SLIPS[0], DRIB.SLIPS[1], v));
}
/** how much of o is between q and the ball, 0..1 */
function between(S: Sim, o: Pl, q: Pl) { const b = S.ball, x = b.x - o.x, z = b.z - o.z, dx = q.x - o.x, dz = q.z - o.z; return smooth(DRIB.COVERS[0], DRIB.COVERS[1], -(x * dx + z * dz) / (hypot(x, z) * hypot(dx, dz) || 1)); }
/** What his body keeps q from, 0..1. A shield has one side: whoever comes from the other one finds the ball open, however well it is hidden from somebody else */
export const hides = (S: Sim, o: Pl, q: Pl) => (o.shield ? Math.min(o.shield, between(S, o, q)) : 0);
/** After the ball has made its step: what his body is worth as a shield against f, and that is never there just because an arrow has been let go. His feet have to be planted and to grip, the ball has to be where a foot gets to it, he has to be in between and not to stand there with his chest to the man.
 *  The only place that gives it to him: on the ground, and while it drops off his chest (cushion.ts). `set` = how firmly he stands (`plants`), `guard` = how readily he still turns */
export function screen(S: Sim, o: Pl, f: Pl | null, set: number, guard: number, dt: number) {
  const b = S.ball, k = f ? guard * set : 0; S.dr.guard = k; let to = 0;
  if (f && k) { const x = f.x - o.x, z = f.z - o.z; to = k * o.rub.grip * between(S, o, f) * (1 - smooth(DRIB.HAS, DRIB.SWING, hypot(b.x - o.x, b.z - o.z))) * (1 - smooth(DRIB.CHEST[0], DRIB.CHEST[1], (x * Math.sin(o.face) + z * Math.cos(o.face)) / (hypot(x, z) || 1))); }
  o.shield = Math.min(set, to > o.shield ? Math.min(to, o.shield + dt * DRIB.SETS) : Math.max(to, o.shield - dt * DRIB.OPENS));
}
/** Before he moves. Without the ball there is nothing to shield, and a trick or a swing opens him up: afterwards he has to set his feet anew */
export function opens(S: Sim, p: Pl, dt: number) { if (S.ball.owner !== p) p.shield = 0; else if (p.state !== 'move') { p.shield = Math.max(0, p.shield - dt * DRIB.OPENS); S.dr.slow = undefined; S.dr.guard = S.dr.digs = 0; } }

/** a ball out of reach that he wants back, to run on with it or to strike it: `coast`, and one that he has pushed out there himself checks up sooner */
export const check = (S: Sim, o: Pl, T: number) => (S.dr.free ? coast(S.ball, o, T, DRIB.LEFT, DRIB.DIES) : coast(S.ball, o, T));

/** Does he have to run on for such a ball? 0 = no: when he brakes now and it has come to rest, it lies at his foot .. 1 = yes, it would be out of reach */
export function chase(S: Sim, o: Pl): number {
  const b = S.ball, dx = b.x - o.x, dz = b.z - o.z, g = hypot(dx, dz) || 1, on = Math.max(0, (o.vx * dx + o.vz * dz) / g), away = Math.max(0, (b.vx * dx + b.vz * dz) / g - DRIB.LEFT * on) / DRIB.DIES; return smooth(DRIB.LEG - 0.25, DRIB.LEG, g + away - ((1 - DRIB.LEFT) * on * on) / (2 * DRIB.BRAKE));
}

/** The ball is out there: he goes after it whatever his arrows say, and when they want something else, or he no longer sprints, it is not to run away from him. Before anybody moves */
export function follow(S: Sim) {
  const o = S.ball.owner, D = S.dr, b = S.ball; if (!o || !D.free || o.state !== 'move') return;
  D.hold = !o.run || !!S.who(o)?.charging || hypot(o.wx, o.wz) < 0.15 || Math.abs(wrapPi(Math.atan2(o.wx, o.wz) - Math.atan2(b.vx, b.vz))) > 0.4; if (!D.hold) { goAfter(S, o); return; }
  // as soon as he sees that he will get to it he does what he wanted to do all along: he brakes or bends his run while it still rolls the last bit to his foot
  const x = b.x + b.vx * 0.1 - o.x, z = b.z + b.vz * 0.1 - o.z, l = hypot(x, z) || 1, w = chase(S, o), side = (w * DRIB.BEND * (o.wx * z - o.wz * x)) / (l * l) /* meanwhile he already leans over to the side he wants to go */; o.wx = lerp(o.wx, x / l, w) + side * z; o.wz = lerp(o.wz, z / l, w) - side * x; if (w > 0.5) o.run = true;
}

/** how far he can push it along `h`: nobody else gets there before he does, neither to where it is furthest from him nor to where he has it again, and the lines and the goal are far enough away. 0 = not at all */
function open(S: Sim, o: Pl, h: number, v: number): number {
  const ux = Math.sin(h), uz = Math.cos(h), a = DRIB.DRAG * S.fric();
  for (const P of DRIB.FAR) {
    const T = Math.sqrt((8 * P) / a), at = (t: number, more: number) => [o.x + ux * (v * t + more), o.z + uz * (v * t + more)] as const, [mx, mz] = at(T / 2, DRIB.HAS + P), [x, z] = at(T, DRIB.HAS);
    if (Math.abs(x) > F.HX - 1 || Math.abs(z) > F.HZ - 1 || hypot(S.goalX(o.team) - x, z) < DRIB.GOAL) continue;
    if (S.ps.every((q) => q.team === o.team || q.off || q.state === 'down' || (S.eta(q, mx, mz) > T / 2 + DRIB.SPARE && S.eta(q, x, z) > T + DRIB.SPARE))) return P;
  }
  return 0;
}

/** q has thrown himself in front of a shot, a real one or none, and has not got his legs together yet */
const legs = (o: Pl, q: Pl) => q.state === 'block' && q.team !== o.team && !q.off;

/** The ball is on its own, (x, z) = where it lay before this step, and q's legs are in its way: it comes off them where it has met them, as a ball comes off anybody (REFLEX in strike.ts), and does not roll on into him. How the two have moved counts and not how fast they are, as for `bounce` in tricks.ts.
 *  Nobody has played it, so it is still there for the man who runs after it. True when they have met */
function comesOff(S: Sim, q: Pl, x: number, z: number, dt: number): boolean {
  const b = S.ball, w = S.stood[q.id], wx = q.x - w.x, wz = q.z - w.z, fx = x - w.x, fz = z - w.z, gx = b.x - x - wx, gz = b.z - z - wz /* from where to where, as he sees it */, a = gx * gx + gz * gz, c = fx * gx + fz * gz, k = c * c - a * (fx * fx + fz * fz - DRIB.SHIN * DRIB.SHIN); if (c >= 0 || k <= 0) return false;
  const u = Math.max(0, (-c - Math.sqrt(k)) / a) /* the share of the step until then */; if (u >= 1) return false;
  const nx = fx + gx * u, nz = fz + gz * u, e = ((gx * nx + gz * nz) / (nx * nx + nz * nz || 1)) * (REFLEX.SLIP + REFLEX.BOUNCE), rx = gx * REFLEX.SLIP - nx * e, rz = gz * REFLEX.SLIP - nz * e; b.vx = (rx + wx) / dt; b.vz = (rz + wz) / dt; b.x = q.x + nx + rx * (1 - u); b.z = q.z + nz + rz * (1 - u); return true;
}

/** It rolls and nobody holds it, until a foot has it again: at the end of its way the one that swings through, at once when he wants it back. That foot plays it in the next step */
function roll(S: Sim, o: Pl, dt: number) {
  const b = S.ball, D = S.dr, { x, z } = b, sp = hypot(b.vx, b.vz), k = D.hold ? check(S, o, dt)[0] : Math.max(0, 1 - (DRIB.DRAG * S.fric() * dt) / (sp || 1)); D.free! += dt; b.vx *= k; b.vz *= k; b.x += b.vx * dt; b.z += b.vz * dt; for (const q of S.ps) if (legs(o, q) && comesOff(S, q, x, z, dt)) break; S.drop(dt);
  const dx = b.x - o.x, dz = b.z - o.z, gap = hypot(dx, dz), nears = (b.vx - o.vx) * dx + (b.vz - o.vz) * dz < 0;
  if (gap > DRIB.LEG) { const q = b.y < 0.5 ? S.ps.find((p) => p.team !== o.team && !p.off && p.state === 'move' && p.cool <= 0 && hypot(b.x - p.x, b.z - p.z) < DRIB.TAKES) : null; if (q) b.owner = null; return; }      // a rival is there first: it is anybody's
  if (D.hold || (nears && (gap < DRIB.HAS || (gap < DRIB.SWING && FEET.some((f) => part(o.ph - f + 0.06) < 0.12))))) { D.free = 0; D.h = Math.atan2(dx, dz); D.u = 1; }
}

/** how far over to the foot that is away from a rival: a little as soon as he sees him there, and what his shoulder makes of it once he feels him */
const aside = (o: Pl, D: Carry) => { const see = (D.far ?? 0) * (1 - smooth(0.05, 0.35, o.rub.press)); return Math.abs(o.rub.far) > Math.abs(see) ? o.rub.far : see; };

/** metres along `h` until the ball would be out of play */
const room = (o: Pl, h: number) => { const x = Math.sin(h), z = Math.cos(h); return Math.min((F.HX - Math.sign(x) * o.x) / Math.abs(x || 1e-9), (F.HZ - Math.sign(z) * o.z) / Math.abs(z || 1e-9)); };

/** a foot meets it, and says when and where the next one will */
function touch(S: Sim, o: Pl, v: number, off: number, soon: boolean) {
  const b = S.ball, D = S.dr; D.first = false; const cyc = (stride(v) * BIG) / Math.max(v, 1.4), run = o.run && v > 6.2 && off < 0.5 && !soon && !D.sole, q = rival(S, o, DRIB.SEES), near = q ? smooth(DRIB.SEES, DRIB.BESIDE, hypot(q.x - o.x, q.z - o.z)) : 0, s = q ? ((q.x - o.x) * Math.cos(D.h) - (q.z - o.z) * Math.sin(D.h)) / hypot(q.x - o.x, q.z - o.z) : 0; D.far = -Math.sign(s) * smooth(0.2, 0.6, Math.abs(s)) * near * DRIB.ASIDE;
  const P = run && v > DRIB.FAST && off < 0.2 && !near && (D.calm ?? 0) > DRIB.STEADY && b.y < 0.2 ? open(S, o, D.h, v) : 0;
  if (P) { const w = Math.sqrt(2 * P * DRIB.DRAG * S.fric()), go = v + w; b.vx = Math.sin(D.h) * go; b.vz = Math.cos(D.h) * go; D.free = 1e-6; D.hold = false; D.push = 0; S.emit({ e: 'touch', p: o, v: go }); return; }
  // no room to push it into: a rival, or the line before his next stride is over. And without a sprint whoever has only just changed his way keeps it close until he is on the new one
  const tight = Math.max(near, smooth(v * cyc + 2, v * cyc, room(o, D.h))), short = Math.max(tight, 1 - smooth(0.2, 0.6, D.calm ?? 0)); D.long = run;
  const far = aside(o, D), one = run && tight < 0.5, step = one ? 1 : 0.5, to = one ? part(FEET[D.side > 0 ? 0 : 1] - o.ph) : Math.min(part(FEET[0] - o.ph), part(FEET[1] - o.ph)); let T = to * cyc; if (T < cyc * step * 0.45) T += cyc * step;
  D.u = 0; D.T = clamp(T, 0.17, 0.62); if (!one) D.side = Math.abs(wrapPi((o.ph + T / cyc - FEET[0]) * Math.PI * 2)) < Math.PI / 2 ? 1 : -1; if (Math.abs(far) > 0.45) D.side = Math.sign(far);
  D.push = v * (run ? lerp(DRIB.STRIDE, DRIB.TIGHT, tight) : lerp(DRIB.STEP, DRIB.SHORT, short)) * (1 - 0.35 * o.rub.press); if (v > 2.5) S.emit({ e: 'touch', p: o, v });      // a rival at his side: shorter touches, with the foot that is away from him
}

/** how readily he still turns with a rival by himself, 1 = at once .. 0 = he is rooted: whoever gets round him gets to the ball */
const guards = (D: Carry) => 1 - smooth(DRIB.GUARD, DRIB.ROOTED, D.stood ?? 0);
/** seconds the man on the ball has been left to himself, 0 as soon as anybody leads him somewhere: an arrow that is only tapped and takes him nowhere does not count */
export function idles(S: Sim, o: Pl) { const me = S.who(o); return S.ball.owner === o && (hypot(me ? me.mx : o.wx, me ? me.mz : o.wz) < 0.15 || gains(o) < DRIB.STANDS) ? S.dr.idle ?? 0 : 0; }
/** he does nothing about his rival any more, for everybody to see: he stands there, or is pushed along by the other one's weight */
export const rooted = (S: Sim, o: Pl) => idles(S, o) > 0 && guards(S.dr) < 0.5;
/** p's way to the ball of a man who stands: straight at it, or round him on the shorter side as long as he is in between */
export function around(p: Pl, o: Pl, b: { x: number; z: number }): [number, number] {
  const bx = b.x - p.x, bz = b.z - p.z, l = hypot(bx, bz) || 1, dx = o.x - p.x, dz = o.z - p.z, d = hypot(dx, dz) || 1, on = (dx * bx + dz * bz) / l, off = (dx * bz - dz * bx) / l;
  if (on <= 0 || on >= l || Math.abs(off) > DRIB.CLEAR * 0.8) return [bx / l, bz / l];
  const s = off > 0 ? -1 : 1, k = clamp(d - DRIB.CLEAR, -0.4, 1), x = dz * s + dx * k, z = dz * k - dx * s, m = hypot(x, z) || 1; return [x / m, z / m];
}

/** Where on the pitch his foot wants the ball: so far ahead of him the way it lies, and to the left of that. A rival who has thrown himself in front of a shot, a real one or none, has no foot for it until he has got his legs together again,
 *  but it does not go through them either: with him right in front of it no foot sends it further than level with him, and from there it is led round him, as in a sham */
function spot(S: Sim, o: Pl, ahead: number, left: number): [number, number] {
  const s = Math.sin(S.dr.h), c = Math.cos(S.dr.h); let on = ahead;
  for (const q of S.ps) if (legs(o, q)) { const dx = q.x - o.x, dz = q.z - o.z, al = dx * s + dz * c; if (al > 0 && Math.abs(dx * c - dz * s) < DRIB.SPREAD) on = Math.min(on, Math.max(DRIB.SOLE, al)); }
  let x = o.x + s * on + c * left, z = o.z + c * on - s * left; for (const q of S.ps) if (legs(o, q)) [x, z] = leads(S, o, q, x, z); return [x, z];
}

/** one step of it, after everybody has moved */
export function dribble(S: Sim, o: Pl, dt: number) { const set = plants(S, o, dt), f = carry(S, o, set, dt); screen(S, o, f, set, f ? guards(S.dr) : 0, dt); }
/** the ball and the foot. Returns the rival he wants to keep it from, when he stands or comes to a stand */
function carry(S: Sim, o: Pl, set: number, dt: number): Pl | null {
  const b = S.ball, D = S.dr, v = hypot(o.vx, o.vz), wl = hypot(o.wx, o.wz), still = wl < 0.15, hv = v > 0.7 ? Math.atan2(o.vx, o.vz) : o.face, hw = still ? hv : Math.atan2(o.wx, o.wz), soon = !!S.who(o)?.charging; let want = hv + wrapPi(hw - hv) * (still ? 0 : 0.66);
  if (still || D.way === undefined || Math.abs(wrapPi(hw - D.way)) > 0.3) { D.way = hw; D.calm = 0; } else D.calm = (D.calm ?? 0) + dt;
  if (D.free) { roll(S, o, dt); return null; }
  // Standing still under pressure, or pushed along by the man at his back: body between man and ball, until he is rooted. While he still brakes the ball stays on his way, and goes round him no sooner than his feet let it (`set`).
  // Only a way he has really gone makes him fresh again: an arrow tapped on the spot does not
  const pace = gains(o), f = still && set ? rival(S, o, 2) : null, by = f ? set : 0; D.idle = still ? (D.idle ?? 0) + dt : pace < DRIB.STANDS ? D.idle ?? 0 : 0; D.stood = still ? (D.stood ?? 0) + by * dt : Math.max(0, Math.min(D.stood ?? 0, DRIB.ROOTED) - dt * DRIB.FRESH * smooth(DRIB.STANDS, DRIB.STANDS + 2, pace)); const guard = f ? guards(D) : 1;
  if (f) want = guard > 0 ? Math.atan2(o.x - f.x, o.z - f.z) : D.h;
  const jumps = still && !soon && !!D.first;      // a hard ball has jumped off the foot of a man who stands: no sole is on it before that is over
  const gathers = !!D.long && !o.run; if (soon || gathers || (still && !jumps)) D.push *= Math.exp(-dt * 8);      // the button is down, he stops or slows down: he keeps it close, ready to be struck or taken the other way
  D.u += dt / D.T; const off = Math.abs(wrapPi(want - D.h)), out = DRIB.FRONT + v * DRIB.PACE, sent = (u: number) => D.push * 2.88 * Math.pow(u, 0.6) * (1 - u), gap = hypot(b.x - o.x, b.z - o.z);
  if (gap > DRIB.LEG && (off > 0.2 || still || soon || gathers || gap > out + sent(Math.min(1, D.u)) + 0.25)) { D.free = 1e-6; D.hold = true; roll(S, o, dt); return null; }      // too far away for his foot to change anything about it
  if (D.u >= 1 || (off > 0.45 && !jumps && D.u * D.T > 0.12)) { touch(S, o, v, off, soon); if (D.free) { b.x += b.vx * dt; b.z += b.vz * dt; S.drop(dt); return null; } }
  const most = DRIB.ROUND * guard * (f ? set : 1) * dt; D.h = wrapPi(D.h + clamp(wrapPi(want - D.h) * (1 - Math.exp(-dt * (D.u < 0.4 ? 17 : 9))), -most, most));
  // turning back he draws it in under himself, and when he stops his sole is on it
  const far = aside(o, D) * guard, ahead = (lerp(still ? DRIB.SOLE + v * 0.03 : out, DRIB.HIDE, by) + (still && !jumps ? 0 : sent(D.u))) * (1 - 0.4 * smooth(1.1, 2.6, f ? off * set : off)), lat = lerp(0.09 * D.side * (1 - by), 0.25 * far, Math.abs(far));
  D.sole = Math.max(0, (D.sole ?? 0) - dt); const firm = 1 - D.sole / FIRST.SOLE;
  const [x, z] = spot(S, o, ahead, lat); S.fetch(o, x, z, (still && !jumps ? lerp(14, 22, by) : 22) * firm, dt); S.drop(dt); return f;
}
