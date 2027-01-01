import { clamp, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import { hypot } from './metric.ts';
import { aisle, deep, free, inside, moves, runs, RUN, WOVEN, type Room, type Run, type Way } from './runs.ts';
import type { Job, Slot } from './shape.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * Runs that belong together. runs.ts answers the man on the ball, one man at a time; here one man answers the run of another.
 *  dart: the ball goes down the wing and somebody is off to the far post. The striker in the middle darts to the near side and takes his man along: where the two of them stood there is grass now, for the one from the
 *        far post and for whoever comes for the ball back. It is short, and he does not need the ball for it.
 *  near: the ball comes near their goal out there, and somebody goes to the near post, level with the last line all the way. When there is time he is the one who darts, and afterwards somebody goes there again.
 *  stretch: in the middle there is mostly somebody near. Somebody else shows himself deep, in another direction, so that the ball has two ways to go and the rivals cannot shut both. He stays in the open as long as
 *        the ball is kept. When their line stands too high for that, somebody goes in behind it instead.
 * They only offer something: who gets the ball is up to the man who has it.
 */
export const WEAVE = {
  /** the ball is so far up the wing that somebody has to be off to the near post, metres, and the places he chooses from there, as far from the middle */ SOON: 20, POST: [2.8, 4.4, 1.4, 6],
  /** a man is worth drawing away when his rival is this near and nobody else is in the room he leaves, metres */ TIED: 5.5, LEFT: 3.5,
  /** as far as a dart takes him, and as near to the touchline, metres; nearer to the goal no further out than the near post itself; the longest it lasts, seconds, and how far up the ball may be, metres: later than this he has to be back at the post when it comes */ DART: 7.5, IN: 11, END: 7.5, TIME: 1.4, LATE: 27,
  /** so far in front of the ball is deep, metres */ DEEP: 9.5,
  /** he can be there in so many seconds, a man who has just sprinted has only LITTLE left in him, one already on his way does not turn round for more than AGAIN, and he shows himself no longer than SHOW. That is no sprint: after BREATH seconds he can do it again */ REACH: 1.9, LITTLE: 0.9, AGAIN: 1.4, SHOW: 3.4, BREATH: 0.8,
  /** what it costs to call a man away from the last line or in from the wing, seconds */ LEAVES: 0.25,
  /** whoever carries the ball faster than this, m/s, is left a way so wide to either side of him, metres */ RUNS: 4.5, ASIDE: 6.5,
  /** as seen from the ball the near one and the deep one are this far apart, radians */ ANGLE: 0.65,
};

/** Everybody on a run at this moment: those of runs.ts, and those who make something of them. Same arguments, called in its place */
export function weave(S: Sim, t: 0 | 1, o: Pl | null, x: number, z: number, men: Pl[], line: number): Pl[] {
  const on = runs(S, t, o, x, z, men, line).filter((p) => { const s = S.slot[p.id]!; if (goesOn(S, p, s, s.run!, o, x, z, line)) return true; S.slot[p.id] = { ...s, run: undefined, tired: S.now + (s.run!.way === 'stretch' ? WEAVE.BREATH : RUN.REST) }; return false; });
  if (!o?.idx || S.phase !== 'play' || moves(S, t) <= 0.4) return on;      // a weaker rival of a person leaves it at that, like the runs into the box
  const has = S.ball.owner === o, u = x * S.dir[t], w = Math.abs(z), busy = (way: Way) => on.some((p) => S.slot[p.id]!.run!.way === way), all = men.filter((p) => p.state === 'move' && !on.includes(p) && S.slot[p.id]?.k !== 'rest'), fresh = (p: Pl) => (S.slot[p.id]?.tired ?? 0) < S.now, up = all.filter(fresh);
  const start = (way: Way, m: Room | null, time: number, k: Job = '') => { if (!m) return false; S.slot[m.p.id] = { x: m.x, z: m.z, k, run: { way, at: S.now, until: S.now + time, by: o }, tired: S.slot[m.p.id]?.tired }; m.p.think = 0; if (!on.includes(m.p)) on.push(m.p); return true; };
  if (w > 12) {
    if (u > WEAVE.SOON && !busy('near') && !busy('dart')) start('near', near(S, all, o, x, z, line), 9, 'box');      // from here on somebody has to be there, whoever else runs: he sets off while the ball is still on its way to the wing
    const post = on.find((p) => S.slot[p.id]!.run!.way === 'near');      // he is the one who darts then: a second one beside him would only bring his man along
    if (has && u > 8 && u < WEAVE.LATE && busy('far') && !busy('dart')) start('dart', dart(S, post ? [post].filter(fresh) : up, o, x, z, line), WEAVE.TIME, 'box');
  }
  // while a pass is on its way already: he has to be there when the other one looks up. Near the goal the forwards know their places
  else if (u > -32 && u < 14 && !busy('stretch') && !busy('deep') && !men.some((p) => seen(S, p, x, z, WEAVE.DEEP - 0.5))) { if (!start('stretch', stretch(S, all, o, x, z, line), WEAVE.SHOW)) start('deep', deep(S, up, o, x, z, line, -0.3), 1.7); }
  return on;
}
/** is it still worth it? Only asked about the runs that begin here, runs.ts has looked at its own. When the ball has gone on to somebody else they do not stop dead: they are for the side, not for one man */
function goesOn(S: Sim, p: Pl, s: Slot, r: Run, o: Pl | null, x: number, z: number, line: number) {
  if (!WOVEN.includes(r.way)) return true; if (!o?.idx || o === p || S.had !== p.team || S.now > r.until || p.state !== 'move') return false;
  if (r.way === 'near') { if (x * S.dir[p.team] < WEAVE.SOON - 4 || Math.abs(z) < 9 || s.z * z < 0) return false; const m = near(S, [p], o, x, z, line, s); if (m) { s.x = m.x; s.z = m.z; } return true; }
  if (r.way === 'dart') return Math.abs(z) > 9 && hypot(s.x - p.x, s.z - p.z) > 0.8;
  const d = S.dir[p.team], foe = 1 - p.team; if (x * d > 18 || Math.abs(z) > 16) return false;
  if ((s.x - x) * d > WEAVE.DEEP - 1.5 && s.x * d < line - 0.2 && !inWay(S, o, x, z, s.x, s.z) && S.space(s.x, s.z, foe) > 2.4 && aisle(S, x, z, s.x, s.z, foe) > 1.7) return true;
  const m = stretch(S, [p], o, x, z, line, s); if (!m) return false; s.x = m.x; s.z = m.z; return true;
}
/** a man who runs with the ball wants grass in front of him, not a team-mate who brings a rival along */
const inWay = (S: Sim, o: Pl, x: number, z: number, X: number, Z: number) => { const v = hypot(o.vx, o.vz); return S.ball.owner === o && v > WEAVE.RUNS && (X - x) * o.vx + (Z - z) * o.vz > 0 && Math.abs((X - x) * o.vz - (Z - z) * o.vx) / v < WEAVE.ASIDE; };
/** he stands in the open, at least `from` metres in front of the ball, and anybody can see that */
const seen = (S: Sim, p: Pl, x: number, z: number, from: number) => { const foe = 1 - p.team; return (p.x - x) * S.dir[p.team] > from && hypot(p.x - x, p.z - z) < 28 && !S.rules.beyond(p) && S.space(p.x, p.z, foe) > 2.4 && aisle(S, x, z, p.x, p.z, foe) > 1.7 && S.cut(x, z, p.x, p.z, S.ground(x, z, p.x, p.z).v, foe) > 0.08; };

/** To the near post, level with the last line as long as it drops, and there a step away from his man. The one who can be there first goes, rather a forward than somebody from midfield, and nobody who is needed at home. `at` = where he is off to already */
function near(S: Sim, men: Pl[], o: Pl, x: number, z: number, line: number, at: Slot | null = null): Room | null {
  const d = S.dir[o.team], foe = 1 - o.team, side = Math.sign(z), X = (x * d < F.HX - 17 ? 39.8 : 43.8) * d /* with the ball, not before it */, now = Math.min(X * d, line - 0.4) * d; let best: Room | null = null, bs = -1e9;
  for (const w of WEAVE.POST) {
    const Z = side * w, worth = Math.min(S.space(now, Z, foe), 3) * 0.12 - (at ? Math.abs(at.z - Z) * 0.06 : 0);
    for (const p of men) { if (p.role === 'DF' || p.post === 'dm') continue; const v = worth - S.eta(p, now, Z) + (p.role === 'FW' ? 0.5 : 0) - (free(S, p, now, Z, o, 4.5) ? 0 : 0.4); if (v > bs) { bs = v; best = { p, x: X, z: Z, v }; } }
  }
  return best;
}
/** To the near side, across the face of his man. Not when he is alone anyway: then he had better stay where he is */
function dart(S: Sim, men: Pl[], o: Pl, x: number, z: number, line: number): Room | null {
  const d = S.dir[o.team], foe = 1 - o.team, side = Math.sign(z); let best: Room | null = null, bs = 0;
  for (const p of men) {
    const job = S.slot[p.id]?.k, from = p.z * side; if ((p.role !== 'FW' && job !== 'last' && job !== 'box') || (p.x - x) * d < 2 || from < -10) continue;
    const to = Math.min(from + WEAVE.DART, lerp(WEAVE.IN, WEAVE.END, smooth(16, 28, x * d)), Math.abs(z) - 7); if (to - from < 3.5) continue;
    let tied: Pl | null = null, man = 99, next = 99; for (const f of S.ps) { if (f.team !== foe || !f.idx || f.off || f.state === 'down') continue; const l = hypot(f.x - p.x, f.z - p.z); if (l < man) { next = man; man = l; tied = f; } else next = Math.min(next, l); }
    if (!tied || man > WEAVE.TIED || next < WEAVE.LEFT || S.space(tied.x, tied.z, p.team) < man - 0.01 /* that one looks after somebody else */) continue;
    const X = Math.min(p.x * d + 4, line - 0.4, 43.5) * d, Z = to * side; if (!free(S, p, X, Z, o, 4.5)) continue;
    const v = Math.min(next, 8) * 0.1 - S.eta(p, X, Z) * 0.25; if (v > bs) { bs = v; best = { p, x: X, z: Z, v }; }
  }
  return best;
}
/** The deep half of the triangle: a place in the open, well in front of the ball and not behind the one who is near already. `at` = where he is off to, he does not leave that for a place as good */
function stretch(S: Sim, men: Pl[], o: Pl, x: number, z: number, line: number, at: Slot | null = null): Room | null {
  const d = S.dir[o.team], foe = 1 - o.team, last = line - 0.6 - x * d; if (last < WEAVE.DEEP) return null; let best: Room | null = null, bs = -0.2;
  let near: Pl | null = null, nd = 15; for (const q of S.mates(o.team)) { const l = hypot(q.x - x, q.z - z); if (q !== o && q.idx && !(at && q === men[0]) && l < nd && l > 3 && S.space(q.x, q.z, foe) > 2 && aisle(S, x, z, q.x, q.z, foe) > 1.6) { nd = l; near = q; } } const side = near && Math.atan2(near.z - z, near.x - x);
  for (const f of [WEAVE.DEEP, 12, 15, 18, 22]) for (const w of [0, 4, -4, 8, -8, 12, -12, 16, -16]) {
    if (f > last && f > WEAVE.DEEP) continue; const X = x + f * d, Z = z + w * d /* the pitch turned round is the same pitch */; if (!inside(X, Z) || inWay(S, o, x, z, X, Z)) continue; const grass = S.space(X, Z, foe); if (grass < 2.8) continue;
    const see = aisle(S, x, z, X, Z, foe); if (see < 1.9 || S.cut(x, z, X, Z, S.ground(x, z, X, Z).v, foe) < 0.08) continue;
    const apart = side === null ? 0 : Math.max(0, WEAVE.ANGLE - Math.abs(wrapPi(Math.atan2(Z - z, X - x) - side))), worth = Math.min(see, 3) * 0.1 + Math.min(grass, 6) * 0.07 + Math.min(f, 16) * 0.01 - apart * 0.6 - (at ? clamp(hypot(X - at.x, Z - at.z), 0, 6) * 0.07 : 0);
    for (const p of men) {
      if (p === near || p.role === 'DF' || p.post === 'dm' || (!at && (p.x - x) * d < 3)) continue; const job = S.slot[p.id], T = S.eta(p, X, Z); if (T > (at ? WEAVE.AGAIN : (job?.tired ?? 0) > S.now ? WEAVE.LITTLE : WEAVE.REACH)) continue;
      // whoever keeps their line back or the pitch wide does that for the others too: he only leaves it when nobody else is as near
      const v = worth - T * 0.45 - ((job?.k === 'last' && last - f > 4) || (job?.k === 'wide' && Math.abs(Z) < Math.abs(p.z) - 5) ? WEAVE.LEAVES : 0); if (v > bs && free(S, p, X, Z, o, 5)) { bs = v; best = { p, x: X, z: Z, v }; }
    }
  }
  return best;
}
