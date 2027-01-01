import { clamp, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { hypot } from './metric.ts';
import type { Seen } from './sight.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * What a middling rival (ORTA) makes of somebody who closes it down flat out. A careful side keeps the ball first, settles on it and looks around: with a sprinter in his way that is just the time in which it was lost again.
 * So as long as somebody does that, and only then, it plays nearly like ZOR: the ball goes forward sooner, the others set off with it, he runs instead of walking, and he plays it before that one is there.
 * And it knows where there is room then: in the place that one has left. The sprint alone is not enough: whoever only runs after the ball leaves the way to his goal open, and nobody has to hurry for him.
 * Without the ball it is the same: whoever comes out of a quick passing move is met sooner in front of the goal than somebody who has run all the way there on his own.
 * Nobody runs, sees, tackles, strikes or thinks any faster for it. It goes by where everybody is and how fast he runs, and by how quickly the ball goes round: no score, no clock, no button, no memory of how well somebody plays.
 * Whoever keeps his place or closes down at a jog meets the ORTA he knows, and whoever passes slowly gets a little more time than before.
 * KOLAY, ZOR, two people (against each other or on the same side), a side somebody plays for and the computer against itself get none of it: there wakes() or minded() is 0 and every number stays what it was. Metres, seconds, m/s.
 *
 * Two people on the same side are the one exception, and only with the ball: while both of them close the same man down at once, ORTA and ZOR wake up to it in the same way, see hunted(). That is where a side is under most pressure,
 * and there ORTA used to play its slowest game: it took longest over the ball, read least of the pitch, and hardly anybody showed himself. One of the two alone, or both of them in their places, and it is the rival it always was.
 */
export const TACTICS = {
  /** THE one number for how strong all of it is with the ball: the share of the way from ORTA to ZOR these decisions go at most. Nearly all of it, so that they already answer the first time somebody shuts the way in front of them; 1 would be ZOR itself */ SHARE: 0.9,
  /** flat out, only with the sprint held down: at the man with the ball, or beside him from here on */ FLAT: [6.6, 7.8], BESIDE: [5, 2.5], /** and from no further away than that */ COMES: [14, 10],
  /** he shuts the way to his goal or is at least level with the ball, cosine between that way and the one to him: somebody who runs after it from behind shuts nothing */ FRONT: [-0.4, 0.2],
  /** nobody believes in it with the first step, and nobody has forgotten it with the last one, seconds from nothing to all of it, and back: running past him once is not closing him down */ RISES: 0.4, HOLDS: 1.3,
  /** how careful ZOR is, see Sim.care: no side gets less careful than that */ CALM: 0.05, /** metres sooner that he gives the ball away then: about as far as that one runs between two looks */ EARLY: 1.6,
  /** the place he has left: so far off it he is, and so near to it somebody has to stand, with that much grass around him; and what it is worth, in the coin of bestPass() */ LEFT: [4, 9], INTO: [11, 5], ROOM: [2.5, 5], WORTH: 0.8,
  /** two people close a man down: each of them stands BESIDE him, or is no further off than this and comes at him that fast. It is about the way out of their own half: all of it up to so far beyond the middle, and nothing of it from there on */ BOTH: [11, 7], PACE: [2.5, 5], OUTSIDE: [22, 8],
  /** their keeper has it in his hands and the two of them wait in front of his area for the short ball, metres from him. What it is worth then that the man he throws it to gets on with it, in the coin of throwTarget() */ LURKS: [34, 24], THROWS: 1.5,
  /** he jogs, and he runs, as in pressure.ts and resist.ts */ JOG: 5.8, RUN: 7,
  /** one of the two behind the first man comes out to somebody who runs at their goal: from so far out, and no longer right in front of it, metres to the goal; at the goal, cosine */ SHOT: [28, 23], NIGH: [6, 9], STRAIGHT: [0.5, 0.85],
  /** so many passes in a row, and quick ones, make a move of theirs: at the end of it they come out so many metres sooner, and also to somebody who cuts across to open up the goal, cosine */ MOVE: [0.5, 2], SOONER: 4, ACROSS: 0.3, /** without one only this share of it: the others are kept in sight, and a late pass still gets through */ SOLO: 0.7,
  /** not when somebody else is in the way already: so far in front of him, and so far beside the straight way to goal */ DEEP: [7, 5], WAY: [2.2, 1.3], /** and so far in front of the place the other one will be in LEAD seconds he stops */ LEAD: 0.3, LAST: 3.6, SECOND: 2.2,
  /** the ball goes round this slowly, seconds a pass: that wears nobody's patience out, and the first man gives whoever gets it so much longer */ SLOW: [3, 4.5], WAIT: 0.6,
  /** then the second man stays so much further off somebody who has only just got it and jogs, and for so long; not in front of the goal */ OFF: 1.2, TIME: [2.2, 1.2], OUT: [26, 36],
};
/** The difficulties between which a quick attack wakes them up: not yet in the first round of the ORTA cup, all of it from ORTA to the final of that cup, and nothing on ZOR, which waits for nobody anyway */
export const WAKE = { FROM: 0.62, ORTA: 0.76, FINAL: 0.86, ZOR: 0.95 };

/** how much of it this side has at this difficulty, 0..1 */
export const wakes = (S: Sim, t: number) => (S.rival(t) ? smooth(WAKE.FROM, WAKE.ORTA, S.cfg.difficulty) * smooth(WAKE.ZOR, WAKE.FINAL, S.cfg.difficulty) : 0);
/** the same for everything in here: only against one person */
export const minded = (S: Sim, t: number) => (S.people.all.length < 2 ? wakes(S, t) : 0);
/** how much of hunted() this side has: only against two people on one side, from ORTA on. ZOR has all of it as well, two men at his feet are two men there too. KOLAY has nothing of it */
const paired = (S: Sim, t: number) => (S.rival(t) && S.people.of(1 - t).length > 1 ? smooth(WAKE.FROM, WAKE.ORTA, S.cfg.difficulty) : 0);

// ------------------------------------------------------------------ with the ball
/** How much each side goes by it at this moment, 0..1. Kept by the people of a match: a Sim that only pictures the ball somewhere else (Object.create) has the same ones */
const chases = new WeakMap<Sim['people'], [number, number]>();
/** 0..1: the man at the keyboard closes down whoever of side `t` has the ball or gets it next: flat out at him or right beside him, and not from behind. His team-mates close down too, but in their shape and with somebody behind them: they leave no place open */
function chased(S: Sim, t: number): number {
  const o = S.ball.owner ?? S.ball.target, f = S.people.of(1 - t)[0]?.man; if (S.phase !== 'play' || o?.team !== t || !o.idx || !f?.idx || f.off || f.state === 'down') return 0;
  const x = o.x - f.x, z = o.z - f.z, D = hypot(x, z) || 1, at = (f.vx * x + f.vz * z) / D, gx = S.goalX(t) - o.x, front = (z * o.z - x * gx) / (D * (hypot(gx, o.z) || 1));
  return smooth(TACTICS.COMES[0], TACTICS.COMES[1], D) * smooth(TACTICS.FRONT[0], TACTICS.FRONT[1], front) * smooth(TACTICS.FLAT[0], TACTICS.FLAT[1], lerp(at, hypot(f.vx, f.vz), smooth(TACTICS.BESIDE[0], TACTICS.BESIDE[1], D)));
}
/** 0..1: both people close down whoever of side `t` has the ball or gets it next, at the same time: the one who does less of it counts. Whoever only waits in his place, marks somebody else or strolls does not */
function hunted(S: Sim, t: number): number {
  const o = S.ball.owner ?? S.ball.target; if (S.phase !== 'play' || o?.team !== t || !o.idx) return 0; let k = smooth(TACTICS.OUTSIDE[0], TACTICS.OUTSIDE[1], o.x * S.dir[t]);
  for (const { man: f } of S.people.of(1 - t)) {
    if (!f.idx || f.off || f.state === 'down') return 0; const x = o.x - f.x, z = o.z - f.z, D = hypot(x, z) || 1;
    k = Math.min(k, Math.max(smooth(TACTICS.BESIDE[0], TACTICS.BESIDE[1], D), smooth(TACTICS.BOTH[0], TACTICS.BOTH[1], D) * smooth(TACTICS.PACE[0], TACTICS.PACE[1], (f.vx * x + f.vz * z) / D)));
  }
  return k;
}
/** once a step, before anybody thinks */
export function feels(S: Sim) {
  for (const t of [0, 1]) { const two = paired(S, t), w = two || minded(S, t); if (!w) continue; let K = chases.get(S.people); if (!K) chases.set(S.people, (K = [0, 0])); K[t] += clamp(w * (two ? hunted(S, t) : chased(S, t)) - K[t], -1 / 60 / TACTICS.HOLDS, 1 / 60 / TACTICS.RISES); }
}
/** 0..SHARE: how far side `t` has gone over to playing like ZOR because somebody runs at it */
export const pressed = (S: Sim, t: number) => TACTICS.SHARE * (chases.get(S.people)?.[t] ?? 0);
/** the same, but 0 unless it is two people who run at it together, see hunted() */
export const doubled = (S: Sim, t: number) => (S.people.of(1 - t).length > 1 ? pressed(S, t) : 0);
/** 0..1: the keeper of side `t` has the ball in his hands and both people wait in front of his area for the short way out */
export function lurked(S: Sim, t: number): number { let k = paired(S, t); if (k) for (const { man: f } of S.people.of(1 - t)) k = Math.min(k, smooth(TACTICS.LURKS[0], TACTICS.LURKS[1], hypot(f.x - S.gk(t).x, f.z - S.gk(t).z))); return k; }
/** how carefully it plays the ball at the moment: Sim.care as always, and hardly any of it then */
export const caution = (S: Sim, t: number) => lerp(S.care, Math.min(S.care, TACTICS.CALM), pressed(S, t));
/** metres by which he does not wait for that one to come nearer */
export const sooner = (S: Sim, t: number) => TACTICS.EARLY * pressed(S, t);
/** What a pass from p to q is worth more, in the coin of bestPass(): the one who runs at them has left his place in the shape, and there q stands with grass around him. Of two people the place that is worth more */
export function vacated(S: Sim, p: Pl, q: Pl): number {
  const t = p.team, k = p.idx ? pressed(S, t) : 0; let best = 0; if (k) for (const { man: f } of S.people.of(1 - t)) {
    if (!f.idx) continue; const [x, z] = S.anchor(f, S.ball.x, S.ball.z, false);
    best = Math.max(best, TACTICS.WORTH * k * smooth(TACTICS.LEFT[0], TACTICS.LEFT[1], hypot(f.x - x, f.z - z)) * smooth(TACTICS.INTO[0], TACTICS.INTO[1], hypot(q.x - x, q.z - z)) * smooth(TACTICS.ROOM[0], TACTICS.ROOM[1], S.space(q.x, q.z, 1 - t)));
  }
  return best;
}

// ------------------------------------------------------------------ without it
const jogs = (v: number) => 1 - smooth(TACTICS.JOG, TACTICS.RUN, v);
/** 0..1: the others pass it round, but slowly, or not at all, `t` = the side that defends */
export const unhurried = (S: Sim, t: number) => { const n = S.chain[1 - t]; return minded(S, t) * (n ? smooth(TACTICS.SLOW[0], TACTICS.SLOW[1], (S.now - S.wonAt) / n) : 1); };
/** seconds the first man gives them longer then */
export const grants = (S: Sim, t: number) => TACTICS.WAIT * unhurried(S, t);

/** 0..1: the ball has gone from man to man, and quickly: whoever has it now comes out of a passing move and not out of a run on his own */
const flows = (S: Sim, t: number) => smooth(TACTICS.MOVE[0], TACTICS.MOVE[1], S.chain[1 - t]) * (1 - unhurried(S, t));
/** 0..1: he runs at their goal (`e`, `L` metres away along (ux, uz)) and nobody but p is there to close him down before he strikes. All of it, and sooner, at the end of a passing move */
function strikes(S: Sim, p: Pl, e: Seen, L: number, ux: number, uz: number): number {
  const v = hypot(e.vx, e.vz), f = flows(S, p.team), out = TACTICS.SOONER * f, wide = TACTICS.ACROSS * f;
  const k = lerp(TACTICS.SOLO, 1, f) * (1 - jogs(v)) * smooth(TACTICS.STRAIGHT[0] - wide, TACTICS.STRAIGHT[1] - wide, (e.vx * ux + e.vz * uz) / (v || 1)) * smooth(TACTICS.SHOT[0] + out, TACTICS.SHOT[1] + out, L) * smooth(TACTICS.NIGH[0], TACTICS.NIGH[1], L); if (!k) return 0;
  let shut = 0; for (const q of S.ps) {
    if (q.team !== p.team || q === p || !q.idx || q.off || q.state === 'down') continue; const dx = q.x - e.x, dz = q.z - e.z, on = dx * ux + dz * uz;
    shut = Math.max(shut, smooth(-0.3, 0.4, on) * smooth(TACTICS.DEEP[0], TACTICS.DEEP[1], on) * smooth(TACTICS.WAY[0], TACTICS.WAY[1], Math.abs(dx * uz - dz * ux)));
  }
  return k * (1 - shut);
}
/**
 * The two behind the first man, `last` = the one on the straight way to goal, otherwise the second one: nearer to the man with the ball than their place (`plan`) is when he is about to strike, and the second one further off as long as
 * they take their time. Along the way to goal only, to which side of it they stand is settled already. They go by what each of them has seen of him (`e`), as late as ever, and what they come out of is open then
 */
export function comesOut(S: Sim, p: Pl, plan: { x: number; z: number; run: boolean }, e: Seen, last: boolean) {
  const t = p.team, w = minded(S, t), o = S.ball.owner; if (!w || !o) return; const gx = -S.goalX(t) - e.x, L = hypot(gx, e.z) || 1, ux = gx / L, uz = -e.z / L;
  const k = w * strikes(S, p, e, L, ux, uz), far = (plan.x - e.x - e.vx * TACTICS.LEAD) * ux + (plan.z - e.z - e.vz * TACTICS.LEAD) * uz, on = Math.max(0, far - (last ? TACTICS.LAST : TACTICS.SECOND)) * k;
  const off = last ? 0 : (1 - k) * TACTICS.OFF * unhurried(S, t) * jogs(hypot(e.vx, e.vz)) * smooth(TACTICS.TIME[0], TACTICS.TIME[1], o.ownT) * smooth(TACTICS.OUT[0], TACTICS.OUT[1], L);
  plan.x += (off - on) * ux; plan.z += (off - on) * uz; if (k > 0.4 && hypot(plan.x - p.x, plan.z - p.z) > 1.5) plan.run = true;
}
