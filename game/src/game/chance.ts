// What a shot is worth before anybody knows how it ends: the xG of this game. It is a small model of this game and of no other, fitted to its own shots (tools/analysis.ts --fit), it says nothing about real football.
// It is asked in the step in which boot meets ball. All it sees is where everybody is at that moment and how the ball is taken. What comes later stays out of it: where the ball goes, how well it was hit, what the keeper does, how it ends.
import { clamp, hypot, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/** how the ball is taken. first = as it arrives, free = straight from a free kick, corner = straight from the flag */
export type How = 'shot' | 'placed' | 'first' | 'header' | 'volley' | 'bicycle' | 'chip' | 'free' | 'corner' | 'pen';

/** the moment before the strike, seen from the ball. Metres and radians */
export interface Look {
  how: How; /** a full FIRTINA meter goes into it */ storm: boolean;
  /** to the middle of the goal */ dist: number; /** between the two posts */ angle: number;
  /** to the nearest rival on his feet, keepers aside */ near: number; /** rivals on the way to the goal, keepers aside */ bodies: number;
  /** from the ball to the keeper */ keeper: number; /** the widest part of the goal he does not stand in front of, 0..1 */ open: number; /** he is on the ground, after a save or a duel */ floored: boolean;
}

/** how far to either side of him a keeper covers the goal without a dive, and how wide a man in the way is, metres */
const REACH = 1, BODY = 0.4;
/** no chance is certain, neither way */
export const LEAST = 0.02, MOST = 0.95;

/** how he takes it, read from his plan in the step of the strike */
export function taken(S: Sim, by: Pl): How {
  const k = by.kick, set = S.rules.direct; if (S.ball.shot?.pen) return 'pen'; if (set === 'freekick') return 'free'; if (set === 'corner') return 'corner';
  if (k?.kind === 'header' || k?.kind === 'volley' || k?.kind === 'bicycle' || k?.kind === 'chip') return k.kind; return k?.placed ? 'placed' : k?.first ? 'first' : 'shot';
}

export function look(S: Sim, by: Pl): Look {
  const b = S.ball, d = S.dir[by.team], g = S.gk(1 - by.team), away = Math.max(0.3, F.HX - b.x * d), lo = Math.atan2(-F.GW - b.z, away), hi = Math.atan2(F.GW - b.z, away), angle = hi - lo; let near = 30, bodies = 0;
  for (const q of S.ps) {
    if (q.team === by.team || !q.idx || q.off || q.state === 'down') continue; const x = (q.x - b.x) * d, z = q.z - b.z, l = hypot(x, z); near = Math.min(near, l);
    if (x > 0 && x < away && l > 0.3) { const a = Math.atan2(z, x), w = Math.atan(BODY / l); if (a > lo - w && a < hi + w) bodies++; }
  }
  const x = (g.x - b.x) * d, z = g.z - b.z, keeper = hypot(x, z), at = Math.atan2(z, x), half = Math.atan(REACH / Math.max(keeper, 0.1)), open = x > 0.2 ? clamp(Math.max(at - half - lo, hi - at - half) / angle, 0, 1) : 1;
  return { how: taken(S, by), storm: !!by.kick?.hot, dist: hypot(away, b.z), angle, near, bodies, keeper, open, floored: g.state === 'down' || (g.state === 'dive' && !!g.save?.done) };
}

/** what the model looks at, in this order. Everything that is not 0 or 1 is about 1 where it matters */
export const TERMS = ['base', 'angle', 'dist', 'far', 'press', 'bodies', 'open', 'floored', 'placed', 'header', 'volley', 'chip', 'free', 'storm'] as const;
export const terms = (l: Look): number[] => [
  1, l.angle, l.dist / 10, smooth(15, 26, l.dist), smooth(3, 0.8, l.near), Math.min(l.bodies, 3), l.open, +l.floored,
  +(l.how === 'placed'), +(l.how === 'header'), +(l.how === 'volley' || l.how === 'bicycle'), +(l.how === 'chip'), +(!l.storm && (l.how === 'free' || l.how === 'corner')) /* the wall is in bodies already, this gives some of it back. A storm shot has only its own weight */, +l.storm,
];
/** one weight for every term, and what a kick from the mark is worth: there everybody stands where he always stands.
 *  Fitted to 1400 matches with 9193 shots and 2409 goals: the weights to the 9076 shots and 2341 goals that were no penalties, the mark to 4159 kicks, those of the shoot-outs as well */
export const WEIGHTS: readonly number[] = [-0.96, 2.263, -0.185, -1.619, -0.35, -0.631, 1.188, -0.238, -0.998, -0.693, -0.165, -2.026, 0.645, 1.254], PENALTY = 0.59;

export const logistic = (x: number) => 1 / (1 + Math.exp(-x));
/** goals to be expected from one shot like this */
export function xg(l: Look, w = WEIGHTS): number { return l.how === 'pen' ? PENALTY : clamp(logistic(terms(l).reduce((s, v, i) => s + v * w[i], 0)), LEAST, MOST); }
