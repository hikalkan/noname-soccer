import { clamp01, hypot, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import type { Sim } from './sim.ts';
import type { Pl, Trick } from './types.ts';

/*
 * Who falls for a trick? Whoever cannot go along. What counts is how far the way he is going is off the way the ball goes next: a man who comes rushing in,
 * lunges or races past is gone, a man who gives ground with his eyes on the ball loses half a step at the most. So there is a right moment and a right side
 * for it, and both can be seen. One set of rules for both teams.
 * A side that tries one trick after the other is known for it: `heat` goes up with every try, more with one that fools nobody, and is forgotten slowly.
 */
export const FEINT = {
  /** m/s: what he comes out of it with */ OUT: 7.5, /** m/s between the two ways: up to here the rival simply goes along, from there on he is beaten */ ALONG: 5, GONE: 10.5,
  /** he has bitten: he is out of it. Less, but more than nothing: half a step */ SOLD: 0.5, HALF: 0.2,
  /** heat of a try that worked, of one that did not, and what is forgotten in a second */ GOOD: 0.32, POOR: 0.5, COOL: 0.03, /** and so much more when he comes with the same one again */ AGAIN: 0.14,
};
/** 0 = nobody expects the next one .. 1 = everybody waits for it */
export const known = (S: Sim, team: number) => smooth(0.4, 1.3, S.heat[team]);
/** heat on top of a try of p with this trick: the last one he tried was the same and is not forgotten yet. Only a rival of a person learns that, and on KOLAY not even he. `trickF` = 0: he has not tried any so far */
export const again = (S: Sim, p: Pl, kind: Trick) => (S.rival(1 - p.team) && p.trick === kind && p.trickF && S.heat[p.team] > 0 ? FEINT.AGAIN * (1 - S.ease) : 0);
/** how badly q is caught when p takes the ball away in direction h: 0 = stays with him .. 1 = goes the wrong way. A lunge cannot be taken back, however well he knows the trick */
export function bite(S: Sim, p: Pl, q: Pl, h: number) {
  if (q.state !== 'move') return q.state === 'charge' ? 1 : 0; const off = hypot(Math.sin(h) * FEINT.OUT - q.vx, Math.cos(h) * FEINT.OUT - q.vz);
  return clamp01(smooth(FEINT.ALONG, FEINT.GONE, off) * (q.shuffle ? 0.6 : 1) - 0.5 * known(S, p.team));
}
/** the chance that a man with the ball in reach, who has not been fooled, gets a foot in */
export function caught(S: Sim, p: Pl, q: Pl, b: number) {
  return clamp01(1 - b / FEINT.SOLD) * (lerp(0.2, 0.65, known(S, p.team)) + (S.rival(q.team) ? 0.16 * S.hard - 0.1 * S.ease : 0));
}
/** the same for a man who holds the way and has to step in for it. On KOLAY the computer only does that to somebody it has seen do it before */
export const reads = (S: Sim, p: Pl, q: Pl, b: number) => caught(S, p, q, b) * (S.rival(q.team) ? 1 - S.ease * (1 - known(S, p.team)) : 1);
