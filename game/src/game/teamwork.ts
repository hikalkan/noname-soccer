import { clamp, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { hypot } from './metric.ts';
import type { Seen } from './sight.ts';
import type { Sim } from './sim.ts';
import { pressed } from './tactics.ts';
import type { Pl } from './types.ts';

/*
 * What the computer's eleven do for each other against one person, from ORTA on. Everybody on the pitch runs, shoots and tackles alike, so a level can only be what they decide, and there it was too easy to read:
 * the first man, the second one and the last one stood behind each other on one line, and whoever ran round the first had run round them all; the second man strolled while somebody sprinted at him; nobody shut
 * the way of a pass; whoever had the ball took as long over it with a rival at his feet as without one; and hardly anybody ran for him.
 * Nobody gets quicker, stronger or sees anything sooner for it. All of it goes by the level that was chosen and by what can be seen on the pitch: no score, no button, no memory of how well somebody plays, no luck.
 * KOLAY, two people (against each other or on the same side), the computer against itself and a side somebody plays for get none of it: there every one of these is 0. Metres, seconds, m/s.
 */
export const TEAMWORK = {
  /** how hard the level is (Sim.hard) where it begins and where all of it is there: next to nothing in the first round of the ORTA cup, everything from ORTA to ZOR */ FROM: 0.32, FULL: 0.62,
  /** the same for the runs off the ball: on ORTA about half of what ZOR does */ RUNS: [0.2, 1],
  /** with somebody at his feet so much of the extra time between two looks (look() in pressure.ts) is gone */ EYES: 0.8,
  /** in front of their goal, see inFront(): all of it so far from the middle and from the goal, none of it from there on */ MID: [6, 9], NIGH: [18, 22],
  /** he comes at their goal: that fast, and from so far out */ JOG: 4.8, RUN: 6.6, FAR: 62, DEEP: 50, /** and he sprints, whichever way: at a jog he runs away from nobody, the same pace as for standsOff() in pressure.ts */ PACE: [5.8, 7],
  /** the second man stands so far to the side the first one leaves open; all of it when the one with the ball is so far past the first man to that side, as he will be in a moment, and as long as the first man is in front of him and near */ SIDE: 1.7, PAST: 0.9, SOON: 0.25, NEAR: 3.5, OFF: 6,
  /** a man in midfield steps into the way of a pass forward: so far at most, for one no further from his place than that; it leads so far up the pitch and is that long */ STEP: 1.6, REACH: 5.5, UP: 3, SHORT: 6, LONG: 26,
  /** the share of that way between which he meets it: neither at the boot nor behind the man it is for */ WAY: [0.2, 0.88],
};

/** how much of it this side has, 0..1 */
export const drilled = (S: Sim, t: number) => (S.rival(t) && !S.ease && S.people.all.length < 2 ? smooth(TEAMWORK.FROM, TEAMWORK.FULL, S.hard) : 0);

/** how much they run for the man on the ball at least, 0..1, see moves() in runs.ts. With somebody running at him flat out nearly as much as on ZOR, see tactics.ts */
export const eager = (S: Sim, t: number) => drilled(S, t) * lerp(smooth(TEAMWORK.RUNS[0], TEAMWORK.RUNS[1], S.hard), 1, pressed(S, t));

/** with somebody on him he lifts his head sooner: this share of the extra time between two looks is gone then */
export const headsUp = (S: Sim, t: number) => drilled(S, t) * TEAMWORK.EYES;
/**
 * 0..1: he has the ball right in front of their goal, where a strike is the first thing to think of. Before he has it under control he may pass but not shoot yet (PRESSURE.SET), so the sooner look would only make him give it away from there;
 * and somebody at his feet does not make the place he has any worse. It belongs to headsUp(): where that is 0 this is 0 as well
 */
export function inFront(S: Sim, p: Pl): number {
  const k = headsUp(S, p.team) / TEAMWORK.EYES; return k && k * smooth(TEAMWORK.MID[1], TEAMWORK.MID[0], Math.abs(p.z)) * smooth(TEAMWORK.NIGH[1], TEAMWORK.NIGH[0], hypot(S.goalX(p.team) - p.x, p.z));
}

/** 0..1: the man with the ball runs at the goal of `t`, as far as somebody sees it (`e`). Then nobody strolls back. Whoever only jogs there is no rush */
export function rushes(S: Sim, t: number, e: Seen): number {
  const k = drilled(S, t); if (!k) return 0; const x = -S.goalX(t) - e.x, L = hypot(x, e.z) || 1; return k * smooth(TEAMWORK.JOG, TEAMWORK.RUN, (e.vx * x - e.vz * e.z) / L) * smooth(TEAMWORK.FAR, TEAMWORK.DEEP, L) * smooth(TEAMWORK.PACE[0], TEAMWORK.PACE[1], hypot(e.vx, e.vz));
}
/**
 * Metres the second man stands to the side of the straight way to goal, + = along (uz, -ux) when (ux, uz) leads there: behind the shoulder the first man leaves open, not behind his back. He goes by the run he sees (`e`), as late as ever:
 * whoever turns back inside behind the first man has the two of them on the wrong side
 */
export function shades(S: Sim, t: number, e: Seen): number {
  const k = rushes(S, t, e), c = S.press[t]; if (!k || !c) return 0; const x = -S.goalX(t) - e.x, L = hypot(x, e.z) || 1, ux = x / L, uz = -e.z / L, dx = c.x - e.x, dz = c.z - e.z;
  return k * TEAMWORK.SIDE * smooth(-0.6, 0.6, dx * ux + dz * uz) * smooth(TEAMWORK.OFF, TEAMWORK.NEAR, hypot(dx, dz)) * clamp(((e.vx * uz - e.vz * ux) * TEAMWORK.SOON - (dx * uz - dz * ux)) / TEAMWORK.PAST, -1, 1);
}
/** The first man is at the ball, so the ones in midfield shut a way forward: a step from his place (`plan`) towards the pass that would go by him. The way back and across stays open, and so does the grass he has left.
 *  `from` = the man with the ball as he sees him, `see` = how he sees any other */
export function steps(S: Sim, p: Pl, plan: { x: number; z: number }, from: Seen, see: (q: Pl) => Seen) {
  const k = drilled(S, p.team), c = S.press[p.team]; if (!k || !c || c === p || p.role !== 'MF' || p.post === 'wb') return; const on = k * smooth(TEAMWORK.OFF, TEAMWORK.NEAR, hypot(c.x - from.x, c.z - from.z)); if (!on) return;
  const d = S.dir[p.team], meet = (q: { x: number; z: number }) => { const dx = q.x - from.x, dz = q.z - from.z, u = clamp(((plan.x - from.x) * dx + (plan.z - from.z) * dz) / (dx * dx + dz * dz || 1), TEAMWORK.WAY[0], TEAMWORK.WAY[1]), x = from.x + dx * u, z = from.z + dz * u; return { x, z, l: hypot(x - plan.x, z - plan.z) }; };
  let to: Pl | null = null, bs = TEAMWORK.REACH; for (const q of S.ps) { if (q.team === p.team || !q.idx || q.off || q.state === 'down' || (from.x - q.x) * d < TEAMWORK.UP) continue; const D = hypot(q.x - from.x, q.z - from.z); if (D < TEAMWORK.SHORT || D > TEAMWORK.LONG) continue; const { l } = meet(q); if (l < bs) { bs = l; to = q; } }
  if (!to) return; const m = meet(see(to)); if (m.l < 0.1) return; const w = (on * Math.min(TEAMWORK.STEP, m.l)) / m.l; plan.x += (m.x - plan.x) * w; plan.z += (m.z - plan.z) * w;
}
