import { hypot, lerp, smooth } from '../core/math.ts';
import { known } from './feint.ts';
import { strain } from './pressure.ts';
import type { Seen } from './sight.ts';
import type { Sim } from './sim.ts';
import { unhurried, WAKE, wakes } from './tactics.ts';
import type { Pl } from './types.ts';

/*
 * When a defence stops being patient. Nobody gets quicker, stronger or sees anything sooner for it: it is only a matter of where they stand and when they go in, and all it goes by can be seen on the pitch.
 * They may give a man time to look up (standsOff in pressure.ts), but not in front of their own goal, where that is a shot, and not to one after the other while the ball goes round between them.
 * A side that tries one trick after the other is let go through with it, and then the foot goes in.
 */
const RESIST = {
  /** metres from the ball to their goal: from here on nobody stands off any more, and out here it is as it always was; a careful side (ORTA) makes up its mind so much later, whoever comes at a sprint notices nothing of it */ SHOT: 24, FREE: 34, LATER: 5,
  /** passes in a row: the first one costs them little of their patience, after so many the next man no longer gets the time to look for another one */ MANY: 3,
  /** how much more willingly he goes in when a trick everybody has waited for is over */ AFTER: 1.6,
  /** a quick attack: the man on the ball no longer jogs but runs, m/s, */ JOG: 5.8, RUN: 7, /** and is on his way into their last third, metres to the goal; */ OUT: 42, NEAR: 30, /** or the ball goes from man to man, seconds for each pass since they have won it */ SLOW: 4, QUICK: 2.5,
  /** how far his mind is made up by it, 1 = he goes in as often as on ZOR */ BOLD: 0.6,
  /** cosine between the way he has come and the way he goes: no longer straight, and as straight as anybody runs */ BENT: 0.94, STRAIGHT: 0.99,
};
/** 0..1: the side in front of `t` attacks quickly, and a middling rival (ORTA) notices. `dist` = metres from the ball to the goal of `t`, `v` = how fast he sees the man on the ball come. Somebody who jogs and keeps the ball has his time as before */
export function alarm(S: Sim, t: number, dist: number, v: number) {
  const k = wakes(S, t), n = S.chain[1 - t]; if (!k) return 0;
  return k * Math.max(smooth(RESIST.JOG, RESIST.RUN, v) * smooth(RESIST.OUT, RESIST.NEAR, dist), n > 1 ? smooth(RESIST.SLOW, RESIST.QUICK, (S.now - S.wonAt) / n) : 0);
}
/**
 * 0..1: the man on the ball runs and has not left his way for as long as his steps are remembered (sight.ts), so everybody can tell where he will be next. `e` = what the defender sees of him, late as ever: a turn he has not
 * seen yet still looks like a straight run, and he goes in where nobody is any more. After a turn it takes that long again
 */
export function straight(S: Sim, t: number, o: Pl, e: Seen) {
  const k = wakes(S, t), s = o.steps, kept = s ? s.at.length / 4 : 0; if (!k || !s || s.n < kept) return 0;
  const i = ((s.last + 1) % kept) * 4, dx = e.x - s.at[i], dz = e.z - s.at[i + 1], v = hypot(e.vx, e.vz);
  return k * smooth(RESIST.JOG, RESIST.RUN, v) * smooth(RESIST.BENT, RESIST.STRAIGHT, (dx * e.vx + dz * e.vz) / (hypot(dx, dz) * v || 1));
}
/** how readily he goes in for the ball then: from `k`, as always, some of the way to `top`, as on ZOR and never beyond it. `haste` = alarm() or straight() */
export const bolder = (k: number, haste: number, top = WAKE.ZOR) => lerp(k, top, RESIST.BOLD * haste);

/** 0 = he may give the man on the ball time .. 1 = he goes and closes him down. `t` = the side that defends, `dist` = metres to its goal, `haste` = alarm(). KOLAY keeps its patience everywhere, and ZOR has none that could be taken away. On ORTA passes only wear it out when they come quickly, see unhurried() */
export const shut = (S: Sim, t: number, dist: number, haste: number) => strain(S, t) * Math.max(1 - smooth(RESIST.SHOT, RESIST.FREE, dist + RESIST.LATER * S.care), smooth(0, RESIST.MANY, S.chain[1 - t]) * (1 - unhurried(S, t)), haste);

/** 1 = a trick of his is just over and everybody could see it: the next one takes him a moment. The same for both teams, but on KOLAY nobody makes anything of it */
export const spent = (S: Sim, o: Pl) => (o.state === 'move' && o.juke <= 0 && o.trickCd > 0 ? 1 - S.ease : 0);

/** how much more willingly somebody goes in for the ball now: only against a side known for its tricks, and only right after one */
export const punish = (S: Sim, o: Pl) => RESIST.AFTER * spent(S, o) * known(S, o.team);
