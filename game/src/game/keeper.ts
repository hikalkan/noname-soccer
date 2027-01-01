import { clamp, clamp01, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { bestPass } from './ai.ts';
import { follows } from './choices.ts';
import { alone, close, craft, HIPS, hips, observe, poise, recover, shams, swings } from './closing.ts';
import { F } from './field.ts';
import { ASTRAY, fist, graze, waits } from './glove.ts';
import { GUARD, holdsOn, leaves, manner, rises, room, squeeze, type Throw } from './guardthrow.ts';
import { hypot } from './metric.ts';
import { believes, brace, carry, stuck } from './misstep.ts';
import { beat } from './parry.ts';
import { offLine } from './penalty.ts';
import { LAW } from './rules.ts';
import { again, shield } from './scramble.ts';
import { G, type Sim } from './sim.ts';
import { impact, rebound, wits } from './strike.ts';
import { lurked, TACTICS } from './tactics.ts';
import { best, clearest, climb, THROW } from './throwing.ts';
import type { Pl, Save, SaveKind } from './types.ts';

/** seconds a good keeper needs to get his hands to a ball `need` metres beside him, y metres up: standing, step and drop, full dive */
export const reachTime = (need: number, y: number) =>
  (need < 0.35 ? 0.10 : need < 0.9 ? lerp(0.11, 0.20, (need - 0.35) / 0.55) : need < 1.7 ? 0.20 + (need - 0.9) * 0.22 : 0.376 + (need - 1.7) * 0.138) + Math.max(0, y - 1.9) * 0.08 + (need > 0.9 && y < 0.35 ? 0.03 : 0);
export const inOwnBox = (S: Sim, p: Pl, x = p.x, z = p.z) => { const gx = -S.dir[p.team] * F.HX; return Math.abs(x - gx) < F.BOXX && Math.abs(z) < F.BOXZ && Math.abs(x) < F.HX + 0.3; };
export const mayUseHands = (S: Sim, p: Pl, at: { x: number; z: number } = S.ball) => S.rules.noHands !== p.team && inOwnBox(S, p, at.x, at.z);

/** how high his gloves get in T seconds: at full stretch, and then as far as there is time for a jump */
const lift = (T: number) => 2.25 + clamp((T - 0.1) * 2.6, 0, 0.65);
/** where they end: how high, however long he has, and how far from the middle of him */
const PEAK = lift(1), SPAN = 1.5;
/** how far his legs take him that way in T seconds */
const legs = (p: Pl, dx: number, dz: number, T: number) => Math.max(0, (p.vx * dx + p.vz * dz) / (hypot(dx, dz) || 1)) * T + 16 * T * T;
/** both hands get to a ball in the air: with a step, a jump and long arms, as far as the time allows */
const reaches = (p: Pl, T: number, x: number, y: number, z: number) => hypot(x - p.x, z - p.z) - legs(p, x - p.x, z - p.z, T) < 0.85 && y < lift(T);
/** when and where the ball really comes past a point, to the step */
function due(S: Sim, x: number, z: number) { const q = S.ghost(); let m = 9, r = [0.09, q.x, q.y, q.z]; for (let i = 1; i <= 32; i++) { S.fly(q, 1 / 60, false); const d = hypot(q.x - x, q.z - z); if (d < m) { m = d; r = [i / 60, q.x, q.y, q.z]; } else if (d > m + 0.3) break; } return r; }
/** in front of him and to the side he goes down on: where the ball is in his hands, as they are drawn */
const HANDS: Partial<Record<SaveKind, [number, number]>> = { scoop: [0.38, 0], basket: [0.48, 0], high: [0.32, 0], claim: [0.5, 0], punch: [0.55, 0], smother: [0.5, 0.6] };
export const isDive = (k: SaveKind) => k === 'low' || k === 'mid' || k === 'top';
const isStill = (k: SaveKind) => k === 'scoop' || k === 'basket' || k === 'high';
/** where his body goes so that the hands are right when he looks along `face`, no further than his legs carry him; standing in the way of it he never steps back */
function under(p: Pl, kind: SaveKind, hit: number, x: number, z: number, face: number): [number, number] {
  const [ahead, beside] = HANDS[kind]!, still = isStill(kind), sf = Math.sin(face), cf = Math.cos(face), D = hypot(x - p.x, z - p.z) || 1, w = beside * (p.id > 10 ? -1 : 1), k = Math.max(0, D - ahead) / D, fx = still ? p.x + (x - p.x) * k : x - sf * ahead - cf * w, fz = still ? p.z + (z - p.z) * k : z - cf * ahead + sf * w;
  const lx = fx - p.x, lz = fz - p.z, l = hypot(lx, lz), m = legs(p, lx, lz, hit); return l > m ? [p.x + (lx / l) * m, p.z + (lz / l) * m] : [fx, fz];
}
/** radians a second: how fast he comes round to a ball while he goes for it. Nearer to the middle of him than this it is above him, and no side is the right one, metres. And how far beside the way he looks his hands still hold it, radians */
const TURN = 9, NEAR = 0.2, BLIND = 0.6;
/** In a long dive the ball is beyond his head. When it is no further from his hips than his chest is, he has it in front of his chest instead: from FAR to NEAR metres he turns towards it, until it is only so many radians beside the way he looks (TURN) */
const SHORT = { NEAR: 0.45, FAR: 1, TURN: 0.95 };
/** seconds from the ball in his hands until he is down on the grass again */
const LAND: Partial<Record<SaveKind, number>> = { low: 0.09, mid: 0.33, top: 0.44, tip: 0.36, claim: 0.32, punch: 0.32, high: 0.28 };
/** how hard the grass brakes him after a save, m/s2 */
const drag = (S: Sim) => lerp(19, 11, S.wet);
/** a shot he goes for at (x, z) is outside his area, over the front or the side of it. What is over his goal line is not: there he still throws himself after it */
const outside = (S: Sim, p: Pl, x: number, z: number) => !inOwnBox(S, p, clamp(x, -F.HX, F.HX), z);
/** He closes his hands on it at (x, z) and comes to rest with it at (X, Z), looking along `face`: his area has to hold both places, or he may not use them */
const restsIn = (S: Sim, p: Pl, x: number, z: number, X: number, Z: number, face: number) => mayUseHands(S, p, { x, z }) && mayUseHands(S, p, { x: X + Math.sin(face) * 0.34, z: Z + Math.cos(face) * 0.34 });
/** The same for a ball he runs to and holds in T seconds: his legs carry him on with it, see `course` and `flight` */
function holdsIn(S: Sim, p: Pl, kind: SaveKind, T: number, x: number, z: number, face = p.face): boolean {
  const [X, Z] = under(p, kind, T, x, z, face), dx = X - p.x, dz = Z - p.z, l = hypot(dx, dz) || 1e-6, v = Math.min(9.5, (1.379 * l) / T), way = v < 9.5 ? l : v * T * (1 - (1.894 * T) / l) /* he is no faster than that and does not get all the way */, k = (way + v * (LAND[kind] ?? 0) + (v * v) / (2 * drag(S))) / l; return restsIn(S, p, x, z, p.x + dx * k, p.z + dz * k, kind === 'smother' ? face : look(p, kind, T, x, z, face));
}
/** which way he will look when the ball is in his hands: his legs may not have carried him right behind it */
function look(p: Pl, kind: SaveKind, hit: number, x: number, z: number, face: number) { const [X, Z] = under(p, kind, hit, x, z, face); return hypot(x - X, z - Z) > NEAR ? Math.atan2(x - X, z - Z) : face; }
/** he comes that far round in T seconds, but for `rest` radians */
const turns = (p: Pl, a: number, T: number, rest: number) => Math.abs(wrapPi(a - p.face)) < TURN * T + rest;
/** when a ball leaves hands that were meant to hold it: the same movement up to there, but they come down empty */
const EMPTY: Partial<Record<SaveKind, string>> = { scoop: 'push', basket: 'push', high: 'punch', claim: 'punch', low: 'lowx', mid: 'midx', top: 'topx' };
/** a ball that has only just turned and is no faster than this he still gets hold of, m/s */
const EASY = 9;

/** choose the technique and work out where body and hands have to be. `face` = the way he will look when the ball is there, `slide` = metres his other leg pushes him towards it when he goes with a boot,
 *  `dx` = metres he has to go up or down the pitch for it as well, for a shot from the wing, `tips` = metres his fingers get further than his palms in a dive: his body stays that much behind */
export function plan(S: Sim, p: Pl, hit: number, x: number, y: number, z: number, out: Save['out'], shot: boolean, want?: SaveKind, face = p.face, slide = 0, dx = 0, tips = 0): void {
  const dz = z - p.z, need = hypot(dx, dz), side = dz >= 0 ? 1 : -1;
  const kind: SaveKind = want ?? (need < 0.55 ? (y < 0.55 ? 'scoop' : y < 1.45 ? 'basket' : y < 2.4 ? 'high' : 'tip') : y > 2.25 && need < 1.2 ? 'tip' : y < 0.62 ? 'low' : y < 1.5 ? 'mid' : 'top');
  const dive = isDive(kind), arm = (kind === 'low' ? 1.18 : kind === 'mid' ? 1.12 : lerp(1.02, 0.62, clamp01((y - 1.5) / 1.1))) + tips, go = dive ? Math.max(need * 0.22, need - arm) : kind === 'tip' ? need * 0.8 : slide;
  const d = S.dir[p.team], [fx, fz] = HANDS[kind] ? under(p, kind, hit, x, z, face) : [p.x + (dive ? d * 0.12 : 0) + (dx / (need || 1)) * go, p.z + (dz / (need || 1)) * go];
  // with the ball in his arms he takes his time, after a parry he scrambles up, beaten he stays down a moment
  const safe = out === 'catch', slow = safe ? 1 : out === 'miss' ? 1.25 : 0.92, after = { scoop: 0.72, basket: 0.6, high: 0.62, low: safe ? 1.32 : 1.0, mid: safe ? 1.59 : 1.27, top: safe ? 1.69 : 1.37, tip: 1.14, block: 0.52, leg: 0.52, smother: 1.35, punch: 0.66, claim: 0.72 }[kind] * (dive ? slow : 1);
  const left = Math.cos(p.face) * dx - Math.sin(p.face) * dz > 0, name = 'gk_' + (dive ? kind + (safe ? '' : 'x') : safe ? kind : kind === 'basket' || kind === 'scoop' || (kind === 'high' && y < 1.75) ? 'push' : kind === 'high' ? 'tip' : kind === 'block' && out !== 'miss' ? 'body' : kind === 'leg' && out !== 'miss' && need < 0.45 ? 'legin' : kind);       // clips are authored towards the keeper's own left
  S.setState(p, 'dive', name + ((dive || kind === 'tip' || kind === 'block' || kind === 'leg' ? !left : p.id > 10) ? '_M' : ''));
  p.save = { kind, side, hit, x, y, z, x0: p.x, z0: p.z, px: fx, pz: fz, land: hit + (LAND[kind] ?? 0) * (dive ? slow : 1), out, done: false, shot }; p.lock = hit + after; p.jx = p.vx; p.jz = p.vz;
}

/** Where a save has taken him `t` seconds after it began: gather, push off, fly. Once his hands are there he flies on as he was */
export function course(p: Pl, s: Save, t: number): [number, number] {
  const u = t / s.hit, k = u < 0.55 ? 1.254 * u * u : 1 - 1.379 * (1 - u), on = u < 1 && (isDive(s.kind) || s.kind === 'leg' || s.kind === 'block' || s.kind === 'claim' || s.kind === 'punch') ? t * (1 - u) * (1 - u) : 0 /* a step he was on already runs out into it */; return [lerp(s.x0, s.px, k) + p.jx * on, lerp(s.z0, s.pz, k) + p.jz * on];
}
/** body path of a save, called every step while the keeper is in one */
export function flight(S: Sim, p: Pl, dt: number) {
  const s = p.save, b = S.ball; if (!s) { p.vx *= 0.9; p.vz *= 0.9; return; }
  if (p.t < s.hit) {
    const [x, z] = course(p, s, p.t); p.vx = (x - p.x) / dt; p.vz = (z - p.z) / dt; const v = hypot(p.vx, p.vz); if (v > 9.5) { p.vx *= 9.5 / v; p.vz *= 9.5 / v; }
    // meanwhile he comes round to it. Into a dive he goes with his shoulder first, not with his back; a shot at his body he takes a little beside him, square to the pitch
    const dx = s.x - s.px, dz = s.z - s.pz, dive = isDive(s.kind); if (!s.again && (dive || (HANDS[s.kind] && s.kind !== 'smother')) && hypot(dx, dz) > NEAR) { const beside = dive ? lerp(SHORT.TURN, Math.PI / 2, smooth(SHORT.NEAR, SHORT.FAR, hypot(dx, dz))) : 0, a = wrapPi(Math.atan2(dx, dz) + (p.clip.endsWith('_M') ? beside : -beside) - p.face), slack = s.shot && isStill(s.kind) ? 1 : 0; p.face = wrapPi(p.face + Math.sign(a) * clamp(Math.abs(a) - slack, 0, TURN * dt)); }
  } else if (p.t > s.land) { if (p.t - dt <= s.land && s.land > s.hit) S.emit({ e: 'land', p, v: 3 + hypot(p.vx, p.vz) * 0.5 }); const v = hypot(p.vx, p.vz), n = Math.max(0, v - drag(S) * dt); if (v > 0) { p.vx *= n / v; p.vz *= n / v; } }
  else { p.vx *= 1 - dt * 1.2; p.vz *= 1 - dt * 1.2; }
  if (!s.done && s.kind === 'smother' && p.t < s.hit && b.owner && b.owner.team !== p.team && b.y < 0.7 && hypot(b.x - p.x, b.z - p.z) < SHINS) { s.x = b.x; s.z = b.z; resolve(S, p, s); }      // it runs into him before his hands are there
  if (!s.done && p.t >= s.hit) { if (waits(S, p, s)) return; s.hit = Math.max(s.hit, p.t - dt); /* later than that only after he has waited: from here on it counts when they have met */ resolve(S, p, s); }
}
/** His save is over and the ball is still there: he goes for it once more (`again`), or it runs into him, at a rival's foot (`stops`) or loose (`shield`). Asked once a step, when everybody has moved. Men move one after the other,
 *  the keeper of the first side before every rival and that of the second side after them: in his own step one would look at a boot that has yet to move and take the ball off it, the other one at what that boot has done already */
export function aftermath(S: Sim, p: Pl, dt: number) { const s = p.save; if (p.off || p.state !== 'dive' || !s?.done || again(S, p, s)) return; stops(S, p, dt); shield(S, p, dt); }
/** He lies there and a rival leads the ball right into him: no foot takes it through a man. It comes off him as a loose one does (`shield`), or from under him, and that foot has lost it */
function stops(S: Sim, p: Pl, dt: number) {
  const b = S.ball, o = b.owner; if (!o || o.team === p.team) return; b.owner = null; shield(S, p, dt);
  if (b.last !== p && b.y < 0.42 && p.lock - p.t > 0.3) for (let u = 0; u <= 1; u += 0.5) { const [nx, nz] = off(p, b.x + b.vx * dt * u, b.z + b.vz * dt * u); if (hypot(nx, nz) < SHINS) { S.toe(p, hypot(b.vx, b.vz), rebound(b, p, nx, nz)); break; } }      // now or on its way through this step
  if (b.last === p) o.cool = Math.max(o.cool, lerp(0.15, 0.35, craft(S, p))); else b.owner = o;
}
/** from the line of his body on the turf, knees to head, to a point: he lies on his own left side, in the mirrored clips on his right */
function off(p: Pl, x: number, z: number): [number, number] { const m = p.clip.endsWith('_M') ? -1 : 1, hx = Math.cos(p.face) * m, hz = -Math.sin(p.face) * m, l = clamp((x - p.x) * hx + (z - p.z) * hz, -0.5, 0.75); return [x - p.x - hx * l, z - p.z - hz * l]; }
/** where the ball really comes past the gloves in this step, and the share of the step that is over by then */
function meet(S: Sim, s: Save): [number, number, number, number] {
  const b = S.ball, vx = b.vx / 60, vy = b.vy / 60, vz = b.vz / 60, k = clamp01(((s.x - b.x) * vx + (s.y - b.y) * vy + (s.z - b.z) * vz) / (vx * vx + vy * vy + vz * vz || 1)); return [b.x + vx * k, Math.max(F.BALL, b.y + vy * k), b.z + vz * k, k];
}
/** a trick takes the ball out of his reach, not out of his hands: that near to his arms or his trunk it is his all the same, metres */
const GRASP = 0.42;
/** metres from a ball at (x, z) to him, from the middle of him along his arms to his hands */
function apart(p: Pl, s: Save, x: number, z: number) { const dx = s.x - p.x, dz = s.z - p.z, u = clamp01(((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1)); return hypot(x - p.x - dx * u, z - p.z - dz * u); }
/** whatever he meant to do with it, now it only comes off him */
function spill(p: Pl, s: Save) { if (s.out === 'catch' && EMPTY[s.kind]) p.clip = `gk_${s.again ? 'againx' : EMPTY[s.kind]}${p.clip.endsWith('_M') ? '_M' : ''}`; s.out = 'parry'; }
/** Without him it would have gone in, or against the frame. Its way is the one everybody has gone by until now (`S.pred`), nothing is worked out for the books. If it has come off somebody or the post since then nobody knows, and it is no save */
function goalward(S: Sim, p: Pl): boolean {
  const P = S.pred, end = -S.dir[p.team], edge = F.BALL + F.POST; if (S.turnedAt >= S.readAt) return false;
  for (let i = 3; i < P.length; i += 3) { const x = P[i - 3] * end, X = P[i] * end; if (X < F.HX) continue; const u = clamp01((F.HX - x) / (X - x || 1)), arc = (G - S.ball.lift) * 0.005 * u * (1 - u); /* between two samples, a tenth of a second apart, it flies a little above the straight line: at the bar that centimetre decides */ return Math.abs(lerp(P[i - 1], P[i + 2], u)) < F.GW + edge && lerp(P[i - 2], P[i + 1], u) + arc < F.GH + edge; }
  return false;
}
/** the hands arrive: catch it, beat it away or just miss it */
function resolve(S: Sim, p: Pl, s: Save) {
  const b = S.ball; let rub: ReturnType<typeof graze> = null; s.done = true; if (S.phase !== 'play' || S.inGoal /* a kick from the mark that is in: what comes back past him out of the net is nothing to save */) return;
  if (s.kind === 'smother') { // at the feet of an attacker: only if the ball is still there and he has come that far
    const o = b.owner; if (hypot(b.x - s.x, b.z - s.z) > 1.0 || hypot(b.x - p.x, b.z - p.z) > 1.3 || b.y > 0.9 || (o && ((o.state === 'trick' && apart(p, s, b.x, b.z) > GRASP) || o.team === p.team))) { if (o && o.team !== p.team && hypot(o.x - p.x, o.z - p.z) < 1.0 && o.state !== 'trick') S.knock(o, o.vx * 0.8 + p.vx * 0.2, o.vz * 0.8 + p.vz * 0.2, 0.8, true, p, false); return; }
    if (o) S.knock(o, o.vx * 0.75 + p.vx * 0.15, o.vz * 0.75 + p.vz * 0.15, 0.45, true, p, true); s.out = 'catch';      // the attacker tumbles on over him
  } else {
    // A shot he has seen leave the boot is a ball he deals with, however quick it is. Any other one, and one that has turned while he was on his way, he needs a moment for
    const [x, y, z] = meet(S, s), seen = S.now - S['turnedAt'];
    if (b.owner || Math.abs(x) >= F.HX + F.BALL /* all of it is over the line by then: there is nothing left to save */) { s.out = 'miss'; return; } const late = wits(seen) < 0.5 && (!s.shot || seen < p.t - 1 / 120), lost = hypot(x - s.x, y - s.y, z - s.z) > ASTRAY;     // lost: it changed its mind on the way, more than hands can follow
    if (hypot(x - p.x, z - p.z) > SPAN || y > PEAK + 0.1) { s.out = 'miss'; if (late || lost) return; }      // the ball is where he wanted it, but he is not
    else if (s.out === 'miss') { if (lost) return; }
    else if (late || lost) { rub = graze(S, p, s, x, y, z, seen); if (!rub) { s.out = 'miss'; return; } if (s.out === 'catch' && !lost && hypot(b.vx, b.vy, b.vz) < EASY) rub = null; else spill(p, s); }
  }
  if (s.out === 'miss') { if (s.shot) S.dived = b.shot; return; }      // on target only once it is in (`goalCheck` in sim.ts): behind him there is still the post, and perhaps a man on the line
  const by = b.shot?.by ?? null, pen = !!b.shot?.pen, hot = b.hot > 0; if (by) { if (b.shot !== S.dived) S.addMeter(by.team, 0.08); if (!S.so && goalward(S, p)) { S.stats.on[by.team]++; S.stats.saves[p.team]++; } S.addMeter(p.team, 0.06); }
  if (S.so) { S.so.how = 'save'; S.so.since = S.so.t; } S.rules.brush(p); S.emit({ e: 'save', gk: p, caught: s.out === 'catch', hot, by, kind: s.kind, out: s.out });
  { // there the gloves close, and there it stops or turns; on its new way it flies for the rest of the step
    const [x, y, z, k] = meet(S, s); s.x = x; s.y = y; s.z = z; if (s.out === 'catch') { take(S, p); return; } b.x = x; b.y = y; b.z = z; S.spent = k;
  }
  const spin = b.curl; b.last = p; b.lastTeam = p.team; b.shot = null; b.hot = 0; b.curl = b.lift = b.wob = 0; b.target = null; p.cool = 0.5;
  if (rub) [b.vx, b.vy, b.vz] = rub; else if (pen && s.out === 'tip') offLine(S); else if (s.kind !== 'punch' || !fist(S, p, s)) beat(S, p, s, hot, pen, spin);
}
/** safely in his hands */
export function take(S: Sim, p: Pl) {
  const b = S.ball; S.rules.off = null; S.rules.noHands = -1; b.owner = p; b.last = p; b.lastTeam = p.team; b.target = null; b.hot = 0; b.curl = b.lift = b.wob = 0; b.shot = null; p.ownT = 0; p.think = 1.5 + S.rng.next() * 0.8; S.lastPassFrom = null; S.chain[1 - p.team] = 0;
  // A catch ends any first-touch request made while defending.
  S.people.caught(p);
}

/** a loose ball arrives at a keeper who is not diving for it: true when he dealt with it */
export function keeperTouch(S: Sim, p: Pl): boolean {
  const b = S.ball; if (p.state !== 'move' || p.cool > 0 || b.shot?.by.team === (1 - p.team) || S.rules.second === p) return false;
  if (!mayUseHands(S, p)) return false;      // back-pass or outside his area: he is just another player
  if (b.lastTeam === p.team && S.sinceKick < 0.15) return false;
  return gather(S, p);
}
/** he sees it coming: the moment at which it is in front of him, early enough for back and knees to bend or for a jump */
function gather(S: Sim, p: Pl, shot = false): boolean {
  const b = S.ball; let m = hypot(b.x - p.x, b.z - p.z); if (m > 3.5 || b.y > 3.4) return false;
  const q = S.ghost(); let T = 0, x = b.x, y = b.y, z = b.z; for (let i = 1; i <= 15; i++) { S.fly(q, 1 / 60, false); const t = i / 60, D = hypot(q.x - p.x - p.vx * t, q.z - p.z - p.vz * t); if (i > 5 && (m < 0.45 || D > m)) break; m = D; T = t; x = q.x; y = q.y; z = q.z; }
  if (m > (shot ? 0.5 : 0.95) || y > 2.75 || T > (y < 1.5 ? 0.17 : 0.24) || (y >= 1.5 && !reaches(p, T, x, y, z))) return false;      // a shot he has to run down flies on: he takes it when he is really there
  const kind = y < 0.6 ? 'scoop' : y < 1.5 ? 'basket' : T < 0.2 ? 'high' : 'claim'; if (!turns(p, look(p, kind, T, x, z, p.face), T, BLIND) || !holdsIn(S, p, kind, T, x, z)) return false;      // nobody holds a ball behind his back, and none that he would carry out of his area: that one he plays with his feet
  plan(S, p, T, x, y, z, 'catch', shot, kind); return true;
}

/** decisions, thirty times a second */
export function keeper(S: Sim, p: Pl) {
  const b = S.ball, o = b.owner, d = S.dir[p.team], human = S.manned(p.team); p.lookBall = true; p.shuffle = true;
  if (p.state === 'hold') { holding(S, p); return; } if (p.state === 'kick' && o === p) keeps(S, p);
  if (p.state !== 'move') return;
  if (o === p) { p.shuffle = false; if (S.phase === 'play') { const T = hypot(p.vx, p.vz) / (2 * STOPS), swing = 0.15 /* m it may go further out while it comes round into his hands */; if (inOwnBox(S, p) && restsIn(S, p, b.x + d * swing, b.z + Math.sign(b.z) * swing, p.x + p.vx * T, p.z + p.vz * T, p.face) && b.y < 1 && S.rules.second !== p) { S.setState(p, 'hold', 'gk_pick'); p.think = 0.9; } else if (!human) atFeet(S, p); } return; }
  if (S.set?.kind === 'penalty' && S.phase !== 'play' && S.set.team !== p.team) { p.wx = 0; p.wz = -p.z * 0.5; p.run = false; return; }      // back to the middle of his line, and there he waits
  if (S.phase === 'setpiece' && S.set?.taker === p) { p.wx = p.wz = 0; p.run = p.shuffle = false; return; }      // his own restart: he waits behind the ball, the run-up is not longer than that
  if (S.phase !== 'play') { stand(S, p); return; }
  const foe = o ?? b.shot?.by; if (foe && foe.team !== p.team && Math.abs(foe.x + d * F.HX) < 40) observe(S, p, foe);
  const sh = o ? null : b.shot ? (b.shot.by.team !== p.team ? { by: b.shot.by, t: b.shot.t, dist: b.shot.dist, react: p.react } : null) : stray(S, p), away = S.raid.man === p; if (sh && (away ? b.vx * d < 0 /* off the post and away from his goal it is nothing to run after */ && chase(S, p, sh) : facing(S, p, sh))) return;
  if (!o && loose(S, p)) return; if (away) { stand(S, p); return; }      // on his way home from the other end (lastcorner.ts): out there he has no hands and stops for nobody
  const way = o && o.team !== p.team ? tell(S, p, o) : 0; if (way) { p.wx = 0; p.wz = way; p.run = false; return; }
  const man = o && o.team !== p.team ? o : null; if (!(man && duel(S, p, man))) stand(S, p);
  if (man && p.state === 'move') { const leg = shams(S, p, man); if (leg) falls(S, p, man, leg === 'shot'); else carry(S, p); }
}
/** What a man gives away while his leg goes back: his hips say where the ball will go. A keeper only believes them once they have come to rest, and only what he has already seen of them (HIPS in closing.ts).
 *  Metres beside him: nearer than UNSURE it may go to either side, from PLAIN on nobody doubts it. Up to FAR metres from him a full step, from NEAR on inwards he makes himself big and only leans that way, at CLOSE not even that */
const TELL = { UNSURE: 0.4, PLAIN: 1.2, FAR: 12, NEAR: 8, CLOSE: 4, LEAN: 0.5 };
/** Which way he steps off before he knows where the ball goes, and how eagerly, -1..1. Both feet stay on the grass: whoever strikes it across his hips still finds him standing, or on the wrong foot. A shot and a chip begin with the same swing */
function tell(S: Sim, p: Pl, o: Pl): number {
  const away = (o.x - p.x) * S.dir[p.team], k = o.kick; if (!k || (k.kind !== 'shot' && k.kind !== 'chip') || S.set || S.rules.direct || !(k.done || swings(S, p, o))) return 0;
  return points(S, p, o, away) * eager(S, p, away);
}
/** which side of him the hips say it goes, and how sure he can be of it, -1..1 */
function points(S: Sim, p: Pl, o: Pl, away: number): number {
  const h = hips(S, p, o), look = h ? -Math.sin(h.face) * S.dir[p.team] : 0; if (away < 1 || !h || h.turn > HIPS.TURN || look < 0.3) return 0;
  const to = o.z + (away * Math.cos(h.face)) / look - p.z; return Math.sign(to) * smooth(TELL.UNSURE, TELL.PLAIN, Math.abs(to));
}
/** how much of a step he makes of it */
const eager = (S: Sim, p: Pl, away: number) => lerp(TELL.LEAN * craft(S, p) * smooth(TELL.CLOSE - 1, TELL.CLOSE, away), 1, smooth(TELL.NEAR, TELL.FAR, away));
/** The ball is in the air, too high for him where he stands, and he does not know yet where it comes down. He takes no new step for that, but on the one his hips have told him he only goes on as far as they still say so: they have
 *  come round since, and whoever struck it on the turn would otherwise send him the wrong way until he knows. One who is running already is not at such a step, he runs on */
function checks(S: Sim, p: Pl, o: Pl) {
  if (p.run || p.wx) return; const to = tell(S, p, o); p.wz = p.wz * to > 0 ? Math.sign(to) * Math.min(Math.abs(p.wz), Math.abs(to)) : 0;
}
/** The leg goes back and it is a sham. As far as he believes it he stands and leans as for a shot, and has his weight there afterwards (misstep.ts); the rest of him goes on with what he was at. One that began as a shot he takes for a shot (`shot`)
 *  until he has seen better. A man who is past him already shows him nothing */
function falls(S: Sim, p: Pl, o: Pl, shot: boolean) {
  const away = (o.x - p.x) * S.dir[p.team]; if (away < 1) return; const trust = believes(S, p, away), k = shot ? 1 : trust, to = points(S, p, o, away); p.wx *= 1 - k; p.wz = lerp(p.wz, to * eager(S, p, away), k); p.run &&= k < 0.5; if (to) brace(p, to * trust);
}
/** Seconds he needs to get off the ground. With less than that he stays on his feet: a boot, or both hands as far as an arm goes, metres. What comes straight at him meets
 *  his palms that far in front of the middle of him, and up to that height his spread arms are there already: over his head he has to get them up first.
 *  Nearer to the middle of him than BODY it cannot get past without going through him: he is as good at that as with SURE seconds in hand */
const PLANTED = { TIME: 0.2, FOOT: 1.2, HANDS: 0.95, PALMS: 0.4, HEAD: 1.85, BODY: 0.25, SURE: 0.09 };
/** a boot begins on the turf: how high it is after T seconds. What comes higher than that his hands have to get, they are nearer */
const kick = (T: number) => 0.3 + clamp((T - 0.06) * 4, 0, 0.5);
/** the save he can still make standing, from both feet, for a ball that is `dz` beside him, y up and there in T seconds */
function planted(p: Pl, T: number, dz: number, y: number): SaveKind | undefined {
  const need = Math.abs(dz); if (y < kick(T)) return need < PLANTED.FOOT ? 'leg' : undefined; return y < TRUNK.SHIN || need - legs(p, 0, dz, T) > PLANTED.HANDS || y > 2.3 ? undefined : y < 1.45 ? 'basket' : 'high';
}
/** From that close there is no time for gloves, seconds from the moment he knows to the ball: what comes at the middle of him hits his body. Metres either side of the middle, and as far as a boot gets there before
 *  two hands do; from the middle to his skin; up to where it is his shins and boots, and up to where it is thighs and stomach. Higher his hands are up already */
const TRUNK = { QUICK: 0.1, WIDE: 0.3, STEP: 0.55, SKIN: 0.3, SHIN: 0.45, CHEST: 1 };
/** How far beside him his boot gets while his other leg stands, and how much further he slides after it for a ball along the turf, metres. A ball that is by him in so many seconds without his having seen it makes him start */
const BOOT = { FAR: 1.3, SLIDE: 0.45, LOW: 0.45, OUT: 1.15 }, BLINK = 0.04;
/** a ball on its way to his goal as he sees it: who has sent it, how long ago, from how far, and how long he needs to read it */
interface Seen { by: Pl; t: number; dist: number; react: number }
/** Nobody has meant it for a shot: it has come off a leg, off the post or his own gloves. As fast as this, m/s, and in so many seconds between his posts it is one all the same, and it takes him as long as any other to read */
const STRAY = { PACE: 8, SOON: 0.8, READ: 0.2 };
function stray(S: Sim, p: Pl): Seen | null {
  const b = S.ball, d = S.dir[p.team]; if (b.vx * -d < STRAY.PACE || b.target === p || S.rules.noHands === p.team) return null;
  const G = S.reach(-d * F.HX); if (!G || G.t > STRAY.SOON || Math.abs(G.z) > F.GW + 0.1 || G.y > F.GH + 0.1) return null; return { by: S.nearest(1 - p.team, b.x, b.z) ?? S.gk(1 - p.team) /* none of them is on the pitch */, t: S.now - S.turnedAt, dist: hypot(b.x - p.x, b.z - p.z), react: STRAY.READ * (1.5 - p.skill * 0.75) };
}
/** He knows by now where the shot goes. He looks thirty times a second, and the look nearest to that moment counts: with the first one after it he would be late for every shot, by a sixtieth of a second on average.
 *  Only for one that comes in over his head, `y` metres up, he does not lift his arms before he has really seen it */
const knows = (sh: Seen, y = 0) => sh.t > sh.react - (y < PLANTED.HEAD ? 1 / 60 : 0);
/** a ball from close up, as long as it is past him `within` seconds: how far beside the middle of him its way leads (`by`), and where and when it gets to his hands. That is in front of him or beside him: once it is in the middle of him there is nothing left to save.
 *  Square across the mouth of his goal it would be over his line by then: he reaches out for it, `most` metres at the utmost, and meets it before it gets there */
function passing(S: Sim, p: Pl, within = PLANTED.TIME, front = PLANTED.PALMS, most = PLANTED.HANDS) {
  const b = S.ball, q = S.ghost(), h = 1 / 60, goal = -S.dir[p.team]; for (let t = 0; t < within; t += h) {
    const { x, y, z } = q; S.fly(q, h, false); const dx = q.x - x, dy = q.y - y, dz = q.z - z, l = hypot(dx, dz) || 1, s = ((p.x - x) * dx + (p.z - z) * dz) / l; if (s > l) continue;      // s: metres from here to where it is nearest to him
    const by = Math.abs((p.x - x) * dz - (p.z - z) * dx) / l, ahead = (r: number) => s - Math.sqrt(Math.max(0, r * r - by * by)), line = dx * goal > 0 ? ((F.HX - F.BALL - x * goal) * l) / (dx * goal) : Infinity;
    const u = Math.max(ahead(most), Math.min(ahead(front), line)) / l, T = t + u * h; return T > 0 ? { by, t: T, x: x + dx * u, y: Math.max(F.BALL, y + dy * u), z: z + dz * u } : { by, t: 0, x: b.x, y: b.y, z: b.z };
  } return null;
}
/** A shot from in front comes past him in the plane he stands in, a hand's breadth (AHEAD) before his chest, and there he goes for it. One from out on the wing runs along his goal: it crosses that plane metres out of his reach
 *  and comes nearest to him only later, just before it is over the line. FROM .. FULL = the share of its pace that goes across the pitch: in between he meets it somewhere between the two.
 *  STORM = what a FIRTINA leaves of his chances, from in front and from the side: there it has only a narrow slit to go through, and he stands in it. From in front that is where he has to stretch for it. The nearer to the middle
 *  of him it comes, from as far as both hands reach (PLANTED), the more of him is behind them, up to MIDDLE: it has to be aimed as well. He never holds one, whoever strikes it and whoever he is */
const FLANK = { FROM: 0.6, FULL: 0.88, AHEAD: 0.25, STORM: [0.42, 0.7], MIDDLE: 0.85 } as const;
/** where he meets a shot that comes from the side (`w` = how much, 0..1), null when it is past that place. `T` = seconds until it crosses his plane */
function meets(S: Sim, p: Pl, T: number, w: number) {
  const goal = -S.dir[p.team], line = F.HX - F.BALL, h = 1 / 60, q = S.ghost(); let least = Infinity, best = 0;
  for (let i = 0; i < 110 && q.x * goal < line; i++) {
    const { x, z } = q; S.fly(q, h, false); const dx = q.x - x, dz = q.z - z, u = Math.min(clamp01(((p.x - x) * dx + (p.z - z) * dz) / (dx * dx + dz * dz || 1)), dx * goal > 0 ? (line - x * goal) / (dx * goal) : 1), l = hypot(x + dx * u - p.x, z + dz * u - p.z);
    if (l >= least) break; least = l; best = (i + u) * h;
  }
  const t = lerp(T, best, w); if (t <= 0) return null; const r = S.ghost(); let n = t / h; for (; n > 1; n--) S.fly(r, h, false); const { x, y, z } = r; S.fly(r, h, false); return { t, x: lerp(x, r.x, n), y: lerp(y, r.y, n), z: lerp(z, r.z, n) };
}
/** a shot is on its way */
function facing(S: Sim, p: Pl, sh: Seen): boolean {
  const b = S.ball, d = S.dir[p.team], gx = -d * F.HX, w = smooth(FLANK.FROM, FLANK.FULL, Math.abs(b.vz) / (hypot(b.vx, b.vz) || 1)); if (b.vx * -d < lerp(3, 1, w)) return false;
  const G = S.reach(gx), plane = S.reach(clamp(p.x + d * FLANK.AHEAD, -F.HX + 0.2, F.HX - 0.2)), at = w ? meets(S, p, plane?.t ?? 0, w) : plane, past = w ? !at : (b.x - p.x) * d < FLANK.AHEAD, wide = !!G && (Math.abs(G.z) > F.GW + 0.45 || G.y > F.GH + 0.5);
  const late = past && !!G && G.t < 0.2 && Math.abs(gx - p.x) < 2;      // beside him on his line and as good as in: he throws himself after it, but he does not get it any more
  const back = Math.abs(wrapPi(Math.atan2(b.x - p.x, b.z - p.z) - p.face)) > 1, high = !!at && (at.y > lift(at.t + 0.1) /* one glove is up sooner than two */ || (p.vx * -d > 2 && at.y > lift(0) && (back || at.t > 0.35)));      // too high for him here. Already on his way back he does not stop and jump for it, further on it is lower
  if (!wide && !late && (past || high)) { if (!past && !knows(sh)) checks(S, p, sh.by); return chase(S, p, sh); }
  const c = at ?? G; if (wide || !G || !c) { p.wx = p.wz = 0; return true; }                       // going wide, or still far away: he watches it all the way
  const aside = (x: number) => (w ? x - p.x - (1 - w) * FLANK.AHEAD * d : 0), dx = aside(c.x), dz = c.z - p.z, way = hypot(dx, dz), ux = way ? dx / way : 0, uz = way ? dz / way : 1;      // the way he has to go for it: along his line, and for one from the wing also up or down the pitch
  const near = c.t < PLANTED.TIME && !past ? passing(S, p) : null, e = near ?? c;      // standing, from close up, he puts out arms and legs square to its way (e). Into a dive he goes along his line (c)
  /** he goes `m` metres that way and does not get it. With his hands only inside his area, outside he runs after it */
  const beaten = (t: number, y: number, m: number, shot: boolean, want?: SaveKind) => { const x = c.x - dx + ux * m, z = p.z + uz * m; if (!want && outside(S, p, x, z)) return chase(S, p, sh); plan(S, p, t, x, y, z, 'miss', shot, want, p.face, 0, ux * m); return true; };
  const need = near ? near.by : way, { less, late: slow, tips } = poise(S, p, sh.by, dz, e.t, b.shot?.pen ? 1 : w) /* on his line for a penalty his step helps him no more than against the wing: that duel is settled in penalty.ts */, far = Math.max(0, need - (near ? Math.max(less, PLANTED.BODY) : less)), there = !!near && !far && e.y < PLANTED.HEAD, rt = there ? 0 : reachTime(far, e.y) + slow, hands = !outside(S, p, e.x, e.z); p.wx = p.wz = 0; p.run = false;      // there: it has him in its way already, that takes him no time at all
  if (!knows(sh, e.y) && !(there && e.t < 0.12)) {
    if (e.t > BLINK || past || back || b.shot?.pen || Math.abs(G.z) > F.GW || G.y > F.GH) p.wz = tell(S, p, sh.by);
    else return beaten(clamp(c.t, 0.05, 0.12), clamp(c.y, 0.12, 2.6), clamp(way - 0.9, 0.35, 3.4), true, need < 1.5 ? 'block' : undefined);      // it is by him and he has not seen a thing: he starts, and that is too late
    return true;
  }     // he does not know yet: set, both feet down, weight forward, or still on the step his hips have told him. Only what comes straight at arms and legs that are there already needs no knowing
  if (c.t > 0.5 && need < 0.6) { if (need > 0.15) { p.wx = clamp(dx * 2.4, -0.7, 0.7); p.wz = clamp(dz * 2.4, -0.7, 0.7); } return true; }
  if (need > 0.6 && c.t > rt + 0.17) { p.wx = ux; p.wz = uz; p.run = true; return true; }                                     // time for a quick step first
  if (need < 0.6 && c.t > 0.3) return true;
  if (back && !late && c.t > 0.1) return true;                                          // he has been running back and has to turn round first
  if (!hands && !(near && need < BOOT.FAR && e.y < kick(e.t))) return chase(S, p, sh);      // it meets him outside his area: there he has a boot for it, and his body when he stands in its way, but no gloves
  if (Math.abs(G.z) > F.GW + 0.25 + Math.abs(b.wob) || G.y > F.GH + 0.25) { const high = c.y > 2.3; return beaten(clamp(c.t, 0.05, 0.75), clamp(c.y - (high ? 0.4 : 0), 0.12, 2.6), high ? way : clamp(way - 0.45, 0.35, 3.4), false); }      // by inches: he covers his corner, but his hands stay away from it and it goes out
  const can = !late && !back && (c.t > 0.15 || p.vx * -d < 2);                          // out of a sprint his hands do not come up at once
  const fingers = c.t < PLANTED.TIME ? 0 /* he stays on his feet */ : reachTime(far, e.y) - reachTime(Math.max(0, far - tips), e.y);      // seconds sooner than his palms his fingertips are at it
  const m = there ? PLANTED.SURE * craft(S, p) : e.t - rt + fingers, sp = hypot(b.vx, b.vz), hot = b.hot > 0, R = S.rng, storm = hot ? lerp(lerp(FLANK.MIDDLE, FLANK.STORM[0], smooth(PLANTED.BODY, PLANTED.HANDS, need)), FLANK.STORM[1], w) : 1;
  const trunk = !w && need < PLANTED.BODY && e.y > TRUNK.SHIN && e.y < PLANTED.HEAD, P = trunk ? 1 /* right at his chest: nothing goes through a man, all that is open is where it comes off him to. Between his boots there still is a way */ : smooth(-0.12, 0.09, m) * (0.985 - clamp01((sp - 22) / 20) * 0.10 - (need < 0.6 && sh.dist < 7 ? 0.16 : 0)) * storm * (0.86 + p.skill * 0.16);
  const short = c.t < PLANTED.TIME && need >= 0.55, feet = short || !hands ? planted(p, e.t, Math.sign(dz) * need, e.y) : undefined;      // nobody is in the air at once
  const ok = can && need < 3.7 && R.next() < P && (!short || !!feet), hold = ok && !short && hands && !hot && sp < 30 && m - fingers > -0.04 /* nobody holds a ball with his fingertips */ && R.next() < 1.0 - clamp01((sp - 16) / 14) * 0.6 - clamp01((need - 0.8) / 2.4) * 0.55, long = !hold && fingers > 0 && m < fingers;      // long: his palms would be too late for it
  const body = ok && near && near.by < TRUNK.STEP && sh.t + near.t < sh.react + TRUNK.QUICK ? passing(S, p, PLANTED.TIME + 0.05, TRUNK.SKIN, TRUNK.SKIN) : null, shin = !!body && body.y < TRUNK.SHIN; if (body && (shin || (body.by < TRUNK.WIDE && body.y < TRUNK.CHEST))) { plan(S, p, clamp(body.t, 1 / 60, 0.3), body.x, body.y, body.z, 'parry', true, shin ? 'leg' : 'block'); return true; }      // point-blank: he is in its way, his gloves are not
  const slide = e.y < BOOT.LOW ? Math.min(BOOT.SLIDE, legs(p, 0, dz, e.t) * 0.7) : 0; if (!ok && can && e.y < 0.8 && need > 0.25 && need < BOOT.FAR + slide && m < 0.1) { // too close for the hands: a reflex with the foot, along the turf as far as his other leg pushes him
    const wide = need >= BOOT.FAR, boot = e.y < kick(e.t), f = e.t - 0.07 - far * 0.09 - slow, sv = (boot || (need < PLANTED.HANDS && e.y > TRUNK.SHIN)) && R.next() < smooth(-0.1, 0.12, f) * (0.62 + p.skill * 0.2) * (hot ? 0.5 : 1) * (wide ? 0.8 : 1), q = (sv && (near ?? passing(S, p, 0.5))) || c /* the boot meets it beside him, not when it is behind him already */;
    if (sv || !wide) { plan(S, p, clamp(q.t, 0.05, 0.4), q.x, q.y, sv ? q.z : q.z - Math.sign(dz || 1) * 0.35, sv ? 'parry' : 'miss', true, boot || !sv ? 'leg' : 'basket', p.face, sv && boot ? clamp(hypot(aside(q.x), q.z - p.z) - BOOT.OUT, 0, slide) : 0, aside(q.x)); return true; }
  }
  const h = w && !near && way < PLANTED.PALMS ? passing(S, p, c.t + 0.05) ?? c : e;      // one from the wing is nearest to him in the middle of him: his palms meet it before it is there
  if (ok) plan(S, p, clamp(h.t, there ? 1 / 60 : 0.05, 0.75), h.x, h.y, h.z, hold ? 'catch' : !short && (long || need > 2.1 || e.y > 1.9) ? 'tip' : 'parry', true, feet, p.face, 0, aside(h.x), long ? tips : 0);
  else return beaten(clamp(c.t, 0.05, 0.75), clamp(c.y + (c.y > 1.2 ? -0.18 : 0.12), 0.12, 2.6), Math.max(0.35, Math.min(way - clamp(0.32 - m * 1.4, 0.3, 0.9), 3.4)), true, need < (short ? 1.5 : 0.6) ? 'block' : undefined);
  return true;
}
/** The shot is past him or sails over his gloves, a dive gets him nowhere: he goes after it. He makes for the first place on its way where he can be a moment before it,
 *  and if there is none for the one where it goes in: it may come back off the post or die in the grass. Between ball and goal again he faces it like any other shot. */
function chase(S: Sim, p: Pl, sh: Seen): boolean {
  const d = S.dir[p.team], line = -d * (F.HX - 0.5), q = S.ghost(); if (!knows(sh)) return true;      // he does not know yet and goes on as he was
  if (mayUseHands(S, p) && gather(S, p, true)) return true;
  let x = q.x, z = q.z; for (let i = 1; i <= 180; i++) { S.fly(q, 1 / 60, false); if ((q.x - line) * d < 0) break; x = q.x; z = q.z; if (q.y < lift(0) && S.eta(p, x, z, 0.6) + 0.2 < i / 60) break; }
  const dx = x - p.x, dz = z - p.z, l = hypot(dx, dz) || 1; p.shuffle = l < 2; p.run = l > 0.8; if (l > 0.35) { p.wx = dx / l; p.wz = dz / l; } else p.wx = p.wz = 0;      // the last steps with his eyes on the ball
  return true;
}
/** one of the others has started already: his boot or his forehead is on its way to the loose ball. Where on its path he meets it, and in how many seconds */
function swinging(S: Sim, t: number): { x: number; z: number; T: number } | null {
  let r: { x: number; z: number; T: number } | null = null; for (const { team, off, state, kick: k, t: at } of S.ps) if (team === t && !off && state === 'kick' && k && !k.done && k.cx !== undefined && !(r && r.T <= k.at - at)) r = { x: k.cx, z: k.cz!, T: k.at - at }; return r;
}
/** seconds until the first of the others can play the loose ball: he swings at it already, goes up for it, or gets a foot to it */
export function rival(S: Sim, p: Pl): number {
  const t = 1 - p.team; let T = Math.min(swinging(S, t)?.T ?? 9, S.inter[t]?.up ? S.interT[t] : 9); for (const q of S.ps) if (q.team === t && !q.off && q.state === 'move') T = Math.min(T, S.etaBall(q)); return T;
}
/** A ball on the turf that somebody else has nearly got to: he does not bend down for it, he throws himself on it. In how many seconds, how far away, and how much later the other one may be there */
const POUNCE = { SOON: 0.15, LATE: 0.42, NEAR: 0.7, FAR: 2.1, EDGE: 0.3 };
function pounce(S: Sim, p: Pl, x: number, z: number, foe: number): boolean {
  const l = hypot(x - p.x, z - p.z); if (l < POUNCE.NEAR || l > POUNCE.FAR || p.cool > 0 || S.rules.second === p || Math.abs(wrapPi(Math.atan2(x - p.x, z - p.z) - p.face)) > BLIND) return false;
  const [T, X, Y, Z] = due(S, x, z); if (T < POUNCE.SOON || T > POUNCE.LATE || Y > 0.5 || foe > T + POUNCE.EDGE || !holdsIn(S, p, 'smother', T, X, Z)) return false; const [px, pz] = under(p, 'smother', T, X, Z, p.face); if (hypot(X - px, Z - pz) > 0.95) return false;
  plan(S, p, T, X, Y, Z, 'catch', false, 'smother'); return true;
}
/** crosses, through balls and rebounds he can get to first. Once he comes for a high one he comes: to stop halfway is worse than a rival who is there a moment before him, seconds */
const COMES = { PACE: 2.5, EDGE: 0.08 };
/** A high one that goes over him up the pitch he follows: if he overtook it he would have to turn round for it. So far ahead of him he keeps it, metres, and how eagerly, 1/s; the pace he runs with when he does not hold back,
 *  and the one from which on he means it, m/s. With no more than so many seconds in hand he does not hold back */
const FOLLOW = { AHEAD: 0.5, PULL: 3, TOP: 8, PACE: 1, SPARE: 0.15 };
/** where the ball will be in n thirtieths of a second. In a tenth a cross flies two metres: judged by tenths alone he would think he is later than he is, and stop halfway */
function path(S: Sim, n: number): [number, number, number] { const i = Math.floor(n / 3), u = n / 3 - i, a = S.predAt(i); if (!u) return a; const c = S.predAt(i + 1); return [lerp(a[0], c[0], u), lerp(a[1], c[1], u), lerp(a[2], c[2], u)]; }
/** On his way home (lastcorner.ts) he would have to turn round for a ball he meets at x, further up the pitch than he is. He leaves it and runs on: it comes after him, and at home he has his hands. Only one that goes into the empty goal he stops wherever he can */
function leavesIt(S: Sim, p: Pl, x: number): boolean {
  const d = S.dir[p.team]; if (S.raid.man !== p || (x - p.x) * d <= 0) return false; const G = S.reach(-d * F.HX); return !G || Math.abs(G.z) > F.GW || G.y > F.GH;
}
function loose(S: Sim, p: Pl): boolean {
  const b = S.ball, d = S.dir[p.team], gx = -d * F.HX, sp = hypot(b.vx, b.vz), own = b.lastTeam === p.team; if (own && b.target && b.target !== p) return false;
  const foe = rival(S, p), ago = S.now - S.readAt, late = own ? 0 : Math.max(0, reads(S, p) / 2 - S.sinceKick) /* he does not know at the kick where a cross comes down */; if (rise(S, p, foe - ago)) return true; for (let n = 0; n <= 75; n++) {
    const T = n / 30, [x, y, z] = path(S, n); if (n % 3 && y <= JUMP.LOW) continue; if (y > Math.min(JUMP.HIGH, lift(T)) || Math.abs(x) > F.HX || Math.abs(x - gx) > 26 || Math.abs(z) > F.BOXZ + 2) continue;
    const out = !inOwnBox(S, p, x, z); if (y > JUMP.LOW && (out || Math.abs(x - gx) > JUMP.OUT || Math.abs(z) > JUMP.WIDE)) continue; if (out && (S.dir[p.team] * x > 0 || foe < T + 0.55)) continue;
    const me = S.eta(p, x, z) + (y > JUMP.LOW ? 0.12 + ago + late : 0.02); if (me > T + 0.02 && n < 75) continue; const dx = x - p.x, dz = z - p.z, l = hypot(dx, dz) || 1; if (y > 0.6 && l > NEAR && !turns(p, Math.atan2(dx, dz), T, BLIND)) continue;      // off the bar it comes back from behind him: he does not back into it, he lets it over him and takes it where he can look at it
    const over = y > JUMP.LOW && b.vx * d > Math.abs(b.vz), comes = (p.vx * dx + p.vz * dz) / l > (over ? FOLLOW.PACE : COMES.PACE); if (foe < Math.max(T, me) - (y > JUMP.LOW ? (comes ? COMES.EDGE : 0) : 0.12) && T > 0.25) return false; if (out && leavesIt(S, p, x)) return false;
    if (y < 0.5 && !out && pounce(S, p, x, z, foe)) return true; p.shuffle = l < 1.5;
    const k = over && T - me > FOLLOW.SPARE ? clamp01((b.vx * d + ((b.x - p.x) * d - FOLLOW.AHEAD) * FOLLOW.PULL) / FOLLOW.TOP) : 1; if (l > 0.35) { p.wx = (dx / l) * k; p.wz = (dz / l) * k; p.run = l > 1.2; } else p.wx = p.wz = 0;
    return true;
  }
  if (sp < 4 && inOwnBox(S, p, b.x, b.z) && hypot(b.x - p.x, b.z - p.z) < 6) { const dx = b.x - p.x, dz = b.z - p.z, l = hypot(dx, dz) || 1; p.wx = dx / l; p.wz = dz / l; p.run = true; return true; }
  return false;
}
/** A jump for a ball in the air: seconds from take-off to his hands, the least and the most, how far away he still goes up for it, how low and how high it may be, and how far from his line and from the middle of it, metres */
const JUMP = { SOON: 0.08, LATE: 0.42, FAR: 1.9, LOW: 1.3, HIGH: 2.75, OUT: 9.5, WIDE: 8.5 };
/** Two fists instead of two hands, metres: only over his head. A rival nearer than TIGHT is at his shoulders, one further away than FREE leaves him alone. When the ball is further than STRETCH from the middle of him a mere knock makes him drop it, and he minds a rival so much EARLIER.
 *  All that is said of where the rival will be. While he is further away than NOW the keeper sees him coming and stays on his feet, as long as WAIT seconds later he still gets up to the ball; then he makes up his mind, and with nobody there yet he holds it */
const FISTS = { OVER: 1.9, TIGHT: 1, FREE: 1.9, STRETCH: 0.7, EARLIER: 0.7, NOW: 2.4, WAIT: 0.07 };
/** What is easy in the air: so many metres his body may be short of the place from where he holds the ball, and so fast it may fly there, m/s. Any faster and he is torn on past a ball he has only just got hold of.
 *  Further away than MOST he only has his fingertips on it, and nobody holds a ball with those. For an easier place he waits only while no rival has the ball until ROOM seconds later */
const EASE = { SHORT: 0.1, MOST: 0.3, PACE: 3.5, ROOM: 0.2 };
/** a ball he takes in the air: in how many seconds, where, with which movement and looking which way. `strain` = up to 1 it is an easy one */
interface Take { t: number; x: number; y: number; z: number; kind: SaveKind; face: number; strain: number }
/** The first place on its way where a jump brings both hands to it and he holds it well there: he meets it as high as he can, before it has dropped to the foreheads, but not with his fingertips when it comes nearer.
 *  Without a good one it is the best there is before a rival has it (`foe` = in how many seconds). His chest is up the pitch and towards the side it comes from, as far round as he gets in that time */
function peak(S: Sim, p: Pl, foe: number): Take | null {
  const b = S.ball, d = S.dir[p.team], gx = -d * F.HX; if ((b.y < JUMP.LOW && b.vy <= 0) || hypot(b.x - p.x, b.z - p.z) > 16) return null;
  const k = 0.9 / Math.max(10, hypot(b.vx, b.vz)), round = wrapPi(Math.atan2(d - b.vx * k, -b.vz * k) - p.face), q = S.ghost(); let best: Take | null = null; for (let i = 1; i <= JUMP.LATE * 60; i++) {
    S.fly(q, 1 / 60, false); const t = i / 60, { x, y, z } = q; if (best ? foe < t + EASE.ROOM : t > 0.25 && foe < t - COMES.EDGE) break;
    if (t <= JUMP.SOON || y < JUMP.LOW || y > JUMP.HIGH || Math.abs(x) > F.HX || Math.abs(x - gx) > JUMP.OUT || Math.abs(z) > JUMP.WIDE || hypot(x - p.x, z - p.z) >= JUMP.FAR || !reaches(p, t, x, y, z)) continue;
    const kind: SaveKind = t < 0.2 ? 'high' : 'claim', face = p.face + clamp(round, -TURN * t, TURN * t); if (!turns(p, look(p, kind, t, x, z, face), t, BLIND)) continue;      // nobody holds a ball behind his back
    const [X, Z] = under(p, kind, t, x, z, face), short = hypot(x - X, z - Z) - HANDS[kind]![0]; if (short > EASE.MOST) continue;
    const strain = Math.max(short / EASE.SHORT, hypot(X - p.x, Z - p.z) / t / EASE.PACE); if (!best || strain < best.strain) best = { t, x, y, z, kind, face, strain }; if (strain <= 1) break;
  } return best;
}
/** how near a rival will be to (x, z) in the second half of the next T seconds, metres: whoever is still on his way there counts like the one who stands there already, whoever has run past does not */
function pressed(S: Sim, p: Pl, x: number, z: number, T: number): number {
  let m = 9; for (const q of S.ps) if (q.team !== p.team && !q.off && q.state !== 'down') { const vx = q.vx * T, vz = q.vz * T, u = clamp(((x - q.x) * vx + (z - q.z) * vz) / (vx * vx + vz * vz || 1), 0.5, 1); m = Math.min(m, hypot(x - q.x - vx * u, z - q.z - vz * u)); } return m;
}
/** A ball in the air is within his reach before a rival has it (`foe` = in how many seconds): he goes up for it. With rivals at his shoulders a cross is fisted away, if his fists point away from his goal.
 *  What comes back off post, bar or a leg is nothing to swing at: that he takes. True when he is off the ground, or still waits for the right moment */
function rise(S: Sim, p: Pl, foe: number): boolean {
  const at = peak(S, p, foe); if (!at || !mayUseHands(S, p, at)) return false; const { t, x, y, z, kind, face } = at, b = S.ball;
  const a = look(p, 'punch', t, x, z, face), rebound = (b.shot && b.shot.by.team !== p.team) || S.now - S['turnedAt'] < 0.5; if (!rebound && y > FISTS.OVER && Math.sin(a) * S.dir[p.team] > 0.35 && turns(p, a, t, 0.2)) {
    const [X, Z] = under(p, 'punch', t, x, z, face), near = pressed(S, p, x, z, t) - (hypot(x - X, z - Z) > FISTS.STRETCH ? FISTS.EARLIER : 0), sure = smooth(FISTS.FREE, FISTS.TIGHT, near);
    if (sure > 0) {
      if (S.space(x, z, 1 - p.team) < FISTS.NOW) { if (S.rng.chance(sure)) { plan(S, p, t, x, y, z, 'parry', false, 'punch', face); return true; } }
      else if (reaches(p, t - FISTS.WAIT, x, y, z)) { const dx = X - p.x, dz = Z - p.z, l = Math.max(0.35, hypot(dx, dz)); p.wx = dx / l; p.wz = dz / l; p.run = false; return true; }
    }
  }
  plan(S, p, t, x, y, z, 'catch', false, kind, face); return true;
}
/** nearer to the middle of him than that a ball along the turf does not get past his legs, metres */
const SHINS = 0.28;
/** face to face with an attacker: he comes out to him, covers the goal, and stands on both feet when the leg goes back (closing.ts) */
function duel(S: Sim, p: Pl, o: Pl): boolean {
  const b = S.ball, d = S.dir[p.team], gx = -d * F.HX, dist = hypot(b.x - p.x, b.z - p.z); if (hypot(b.x - gx, b.z) > 28) return false;
  const lone = alone(S, p, o); if (!lone && dist > 2.6) return false;
  const away = hypot(b.x - o.x, b.z - o.z), R = S.rng;
  if (dist < 2.5 && p.cool <= 0 && inOwnBox(S, p, b.x, b.z) && b.y < 0.7) { // go down at his feet, best when the ball has run away from him. One that is played right into his shins he only has to fall on
    const m = o.state !== 'kick' || o.t < 0 ? impact(b, p) : null, into = dist < SHINS || (!!m && m.by < SHINS && m.t < 0.1 && m.out > 0); if (into || (o.state !== 'kick' && shams(S, p, o) !== 'shot' && !stuck(S, p, b.z - p.z) && R.chance(away > 0.95 ? 0.32 : dist < 1.5 ? 0.12 : 0.035))) { const a = Math.atan2(b.x - p.x, b.z - p.z), T = into ? clamp(m?.t ?? 0, 0.06, 0.1) : 0.22, x = b.x + b.vx * T * 0.7, z = b.z + b.vz * T * 0.7; if (holdsIn(S, p, 'smother', T, x, z, a)) { p.face = a; plan(S, p, T, x, 0.2, z, 'catch', false, 'smother'); p.cool = 1; return true; } }
  }
  if ((b.x - p.x) * d < 0) recover(S, p); else if (swings(S, p, o) || shams(S, p, o) === 'shot') { p.wx = p.wz = 0; p.run = false; } else close(S, p, o, lone, ...post(S, p));
  return true;
}
/** A ball on its way to one of the others is not struck from where it is now. Seconds after the kick at which he has read its flight, the poorest and the best, and how far ahead, seconds, he thinks */
const READ = { SLOW: 0.5, QUICK: 0.2, AHEAD: 1.4 }, reads = (S: Sim, p: Pl) => lerp(READ.SLOW, READ.QUICK, craft(S, p));
/** From where the next shot can come, and in how many seconds: the ball at somebody's feet, or the place where a rival gets to it. The better he knows his trade the more he trusts what he has read */
function threat(S: Sim, p: Pl): { x: number; z: number; T: number } {
  const b = S.ball, t = 1 - p.team, q = S.inter[t], at = b.owner ? null : swinging(S, t) ?? (q && S.interT[t] < Math.min(READ.AHEAD, S.interT[p.team] + 0.3) ? { x: q.tx, z: q.tz, T: S.interT[t] } : null); if (!at) return { x: b.x, z: b.z, T: 9 };
  const k = craft(S, p), read = reads(S, p), w = smooth(read / 2, read, S.sinceKick) * k; return { x: lerp(b.x, at.x, w), z: lerp(b.z, at.z, w), T: at.T };
}
/** A rival has the ball out by the corner flag: nobody scores from there, it comes through the air. From IN to OUT metres beside the middle, and from FAR to NEAR metres off the goal line, his near post matters less and less:
 *  he waits OFF his line and only a step (SIDE) to that side of the middle, from where he gets to a cross at either post */
const WING = { IN: 13, OUT: 20, FAR: 16, NEAR: 8, OFF: 2, SIDE: 0.5 };
/** the everyday position: on the bisector, higher up the further the ball is */
function post(S: Sim, p: Pl, b: { x: number; z: number } = S.ball): [number, number] {
  const d = S.dir[p.team], gx = -d * F.HX, foe = (S.ball.owner?.team ?? S.ball.lastTeam) !== p.team, L = hypot(b.x - gx, b.z) || 1, flat = Math.abs(b.x - gx) < 7 && Math.abs(b.z) > 6;
  const out = flat ? 0.9 : L < 14 ? lerp(0.9, 2.1, L / 14) : L < 32 ? lerp(2.1, 4.2, (L - 14) / 18) : clamp(4.2 + (L - 32) * 0.2, 4.2, foe ? 9 : 13), x = gx + ((b.x - gx) / L) * out, z = clamp((b.z / L) * out * 1.1 + (flat ? Math.sign(b.z) * 2.1 : 0), -F.GW + 0.5, F.GW - 0.5);
  const wing = foe && S.set?.kind !== 'freekick' /* that one may well go straight for goal */ ? smooth(WING.IN, WING.OUT, Math.abs(b.z)) * smooth(WING.FAR, WING.NEAR, Math.abs(b.x - gx)) : 0; return [lerp(x, gx + d * WING.OFF, wing), lerp(z, Math.sign(b.z) * WING.SIDE, wing)];
}
function stand(S: Sim, p: Pl) {
  const b = S.ball, L = hypot(b.x + S.dir[p.team] * F.HX, b.z), at = threat(S, p), [tx, tz] = post(S, p, at), dx = tx - p.x, dz = tz - p.z, l = hypot(dx, dz), due = at.T < 9 && L < 42;
  p.shuffle = L < 42 && l < 6; p.run = l > (due ? 3.4 * at.T : 4); const k = l > 0.12 ? Math.min(1, (l - 0.12) * (due ? 2 : 0.95)) / l : 0; p.wx = dx * k; p.wz = dz * k;      // he glides after it, no stop and go. When it is about to be struck he wants to be there and stand
}
/** Who gets a throw: the man the arrow means, unless a rival would be there first. Then somebody beside him who is free, but nobody behind the
 *  arrow. `want` = metres, from how long the button was held. Null: every way is shut, better to punt it. `clear` = and nobody is there when it leaves his hands (guardthrow.ts): that is how the computer asks, and with two people
 *  waiting in front of his area he also looks at what becomes of it, whoever he throws it to has the two of them after him at once */
export function throwTarget(S: Sim, p: Pl, mx: number, mz: number, want = 15, least = THROW.LEAST, clear = false) {
  const d = S.dir[p.team], mag = hypot(mx, mz), aimed = mag > 0.2, ax = aimed ? mx / mag : d, az = aimed ? mz / mag : 0, two = clear ? lurked(S, p.team) : 0;
  let to: Pl | null = null, cost = Infinity;
  for (const q of S.mates(p.team)) {
    if (q === p || q.state !== 'move') continue;
    const x = q.x + q.vx * 0.5, z = q.z + q.vz * 0.5, dx = x - p.x, dz = z - p.z, dist = hypot(dx, dz), align = (dx * ax + dz * az) / dist;
    if (dist < 4 || dist > 34 || dx * d < -1.5 || x * d < -F.HX + 4 || (aimed && align < -0.2)) continue;
    const l = best(S, p, q);
    if (l.m < least || (clear && leaves(S, p, q, manner(S, p, q, l)) < GUARD.TIGHT)) continue;
    // a ball lost in front of his own goal costs more than one lost out on the wing
    const near = 1 - clamp01((hypot(l.x + d * F.HX, l.z) - 8) / 26), risk = clamp(0.3 - l.m, 0, 1) * 6 + clamp(0.1 - l.m, 0, 1) * 45 + clamp(0.6 - l.calm, 0, 1.4) * lerp(0.6, 2, near);
    const score = risk + (1 - align) * (aimed ? 3.8 : 2) + Math.abs(dist - want) * 0.08 + (l.way === 'high' ? 0.6 : 0) - (two && TACTICS.THROWS * two * follows(S, p, q, l.x, l.z, l.calm));
    if (score < cost) { cost = score; to = q; }
  }
  return to;
}

/** He has to get rid of it now: the throw, or else a punt as near to `side` as the men in front of him allow. With both shut the lesser evil */
export function wayOut(S: Sim, p: Pl, mx: number, mz: number, want: number, side: number): [Pl | null, number] {
  const to = throwTarget(S, p, mx, mz, want); if (to) return [to, 0];
  const s = clearest(S, p, side), m = climb(S, p, s); return [m < THROW.LEAST ? throwTarget(S, p, mx, mz, want, m) : null, s];
}

/** ball in hand: at most eight seconds, the last five are counted out loud */
function holding(S: Sim, p: Pl) {
  const b = S.ball, R = S.rng, human = S.manned(p.team), d = S.dir[p.team]; if (b.owner !== p) { S.setState(p, 'move', ''); return; } if (S.phase !== 'play') { p.wx = p.wz = 0; return; }
  const left = LAW.HANDS - p.ownT; S.setCount(left < LAW.COUNT ? Math.ceil(left) : -1);
  if (left <= 0) { S.emit({ e: 'infringe', p, why: 'eight' }); S.dead('corner', (1 - p.team) as 0 | 1, -d * (F.HX - 0.35), (Math.sign(p.z) || 1) * (F.HZ - 0.35), 'eight'); return; }
  if (human) return; p.think -= (S.space(p.x, p.z, 1 - p.team) < 5 ? 3.5 : 1) / 30; /* somebody is coming: he makes up his mind before the man is at his chest */ const ed = -d * F.HX + d * 11; p.wx = Math.abs(p.x - ed) > 1 && p.t > 0.7 ? Math.sign(ed - p.x) * 0.8 : 0; if (p.think > AGAIN) p.wz = 0;
  if (p.think >= 0 || b.y < CHEST) return; const long = R.chance(0.3), late = p.ownT > GUARD.WAITS, least = p.ownT < GUARD.LAST ? GUARD.TIGHT : THROW.LEAST; let side = R.range(-0.5, 0.5), t = long ? null : throwTarget(S, p, 0, 0, 18, GUARD.SURE, true); side = clearest(S, p, side);
  // everything is shut, wherever he stands: he keeps it, steps away from them and looks again. When that has lasted long enough he gets it out past them, by hand or with a punt, but never into somebody's feet
  if (!t && late && !long) { const out = squeeze(S, p); if (out && out.m >= least) t = out.to; }
  if (!t && !((late || (long && climb(S, p, side) >= THROW.LEAST)) && rises(S, p, side) >= least)) { p.think = AGAIN; p.wz = room(S, p); return; }
  if (t) S.startKick(p, 'gkthrow', 0.5, 0, 0, t); else S.startKick(p, 'gkkick', R.range(0.5, 1), d, side, null); (p.kick as Throw).wary = true;
}
/** The ball in his hands must not leave his area [12]. So far inside its edge he comes to rest, metres: he holds it in front of him, and a punt takes him another step. And how early he slows down for that, 1/m, or a punt at a run would carry him over */
const EDGE = { IN: 1.15, SLOWS: 0.7 };
/** how hard he brakes on his feet once he has it in his hands (`move` in sim.ts), m/s2 */
const STOPS = 14;
/** where his legs, or a person's arrows, still lead him with the ball in his hands: along the edge, never over it, and back in when he has caught it right there */
export function walks(S: Sim, p: Pl): [number, number] {
  const d = S.dir[p.team], s = Math.sign(p.z) || 1, most = (gap: number) => Math.max(-1, (gap - EDGE.IN) * EDGE.SLOWS); return [d * Math.min(p.wx * d, most(F.BOXX - F.HX - p.x * d)), s * Math.min(p.wz * s, most(F.BOXZ - Math.abs(p.z)))];
}
/** seconds until he looks again when everything was shut */
const AGAIN = 0.2;
/** metres: his arm does not go back before the ball is up there. Whoever winds up while he still lifts it off the grass has nothing in his hands to hold on to when the way is shut */
const CHEST = 1;
/** somebody has got into the way since his arm went back: the ball stays in his hands, and he looks for another way out */
function keeps(S: Sim, p: Pl) { if (LAW.HANDS - p.ownT < 2 * AGAIN || !p.kick || !holdsOn(S, p, p.kick)) return; p.kick = null; S.setState(p, 'hold', 'gk_hold'); p.t = 0.7; /* he has had it up there all the time */ p.think = AGAIN; p.wz = room(S, p); }
/** he may not pick it up: play it like everybody else, and quickly */
function atFeet(S: Sim, p: Pl) {
  const d = S.dir[p.team], near = S.space(p.x, p.z, 1 - p.team), t = near > 5 ? bestPass(S, p) : null; p.wx = d * 0.5; p.wz = -Math.sign(p.z) * 0.2; p.run = false;
  if (t && p.ownT > 0.5) S.startKick(p, 'pass', 0.4, 0, 0, t[0]); else if (near < 7 || p.ownT > 1.6) S.startKick(p, 'clear', S.rng.range(0.6, 1), d, S.rng.range(-0.6, 0.6), null);
}
