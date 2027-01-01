import { clamp, hypot, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import { sight, type Seen } from './sight.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * A computer's side that has been hurt down the same wing again and again begins to expect it. Of the men on that flank who have nothing else to do one steps a metre or two into the way of the ball
 * to the forward, bit by bit while the attack comes, and goes back as slowly when it does not. That is all there is to it: nobody runs, sees or tackles any better for it, and the grass he has left is free.
 * An attack counts when it has really come down the wing and got to the goal, once, however long it goes on. Restarts do not count, attacks down the other wing take it back, and time makes them forget.
 * Wings are those of the side that attacks, so nothing has to be turned round at half-time. KOLAY never learns, and neither do two people's sides or the computer against itself. Metres and seconds.
 */
const PATTERN = {
  /** so far from the middle it is the wing */ WING: 12, /** to the goal line: down the wing between these two, and dangerous from the second one on */ FAR: 46, NEAR: 20, /** and on the wing already this far out, or it was only won there */ OUT: 30, /** from the wing to the danger, longer ago it was another attack */ FRESH: 4,
  /** the defenders have had the ball for so long: the next attack is a new one */ OVER: 1, /** half of it is forgotten after so long with a running ball, and more than so many attacks nobody keeps in mind */ HALF: 150, MOST: 4, /** what is left of it after an attack down the other wing */ TURN: 0.7,
  /** attacks down this wing beyond those down the other: up to here it is chance, from there on everybody expects the next one */ FEW: 1.4, MANY: 3,
  /** the step, for a side that presses by plan on ZOR, */ STEP: 2, /** the share of it for a side that does not, and for a rival of the lowest ORTA */ LOOSE: 0.65, MIDDLING: 0.6, /** from nothing to all of it, and back to his place when the ball has gone over to the other side: that takes longer, he still expects it here */ SLOW: 0.9, BACK: 2.4,
  /** to the goal line: he begins with it when the ball is on that side and no further away */ BUILD: 78,
  /** a ball to the forward: no shorter and no longer than this, and no further from his place than that */ SHORT: 5, LONG: 27, REACH: 10,
};
const FORGET = Math.pow(0.5, 1 / 60 / PATTERN.HALF);

/** what the second side makes of the attacks of the first one */
export interface Habit {
  /** attacks they remember, down the left and down the right */ seen: [number, number];
  /** the attack under way: its wing, -1 = none, from how far out, when it was last there, and whether it has been counted or never will be */ wing: number; from: number; at: number; told: boolean;
  /** who steps into the way, how much of the step he has made, 0..1, and where to. `on` = the ball is over there */ man: Pl | null; k: number; x: number; z: number; on: boolean;
}

/** 0 = they expect nothing .. 1 = they are sure of the next one, and the wing it is about */
function expects({ seen: [l, r] }: Habit): [number, number] { return [smooth(PATTERN.FEW, PATTERN.MANY, Math.abs(r - l)), r > l ? 1 : 0]; }
/** metres this side steps out at most */
export const step = (S: Sim) => PATTERN.STEP * lerp(PATTERN.LOOSE, 1, smooth(1, 1.5, S.sty(1).press)) * lerp(PATTERN.MIDDLING, 1, S.hard);

/** the forward the man on the ball would look for: the nearest one who is not behind him */
function outlet(S: Sim, o: Pl): Pl | null {
  let to: Pl | null = null, least = PATTERN.LONG; for (const q of S.ps) { if (q.team !== o.team || q === o || q.role !== 'FW' || q.off || q.state === 'down' || (q.x - o.x) * S.dir[o.team] < -3) continue; const l = hypot(q.x - o.x, q.z - o.z); if (l > PATTERN.SHORT && l < least) { least = l; to = q; } } return to;
}
/** from (x, z) to the nearest point of the way between two men, on the half of the second one but not at his feet */
function into(x: number, z: number, a: { x: number; z: number }, b: { x: number; z: number }): [number, number] {
  const dx = b.x - a.x, dz = b.z - a.z, u = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1), 0.45, 0.88); return [a.x + dx * u - x, a.z + dz * u - z];
}
/** nobody needs him anywhere else: not at the ball, not behind the first man, not on the straight way to goal, and he is not the last one at the back */
const free = (S: Sim, p: Pl) => !p.off && p.state === 'move' && S.press[1] !== p && S.cover[1] !== p && S.sweep[1] !== p && S.ps.some((q) => q.team === 1 && q.idx > 0 && !q.off && (p.x - q.x) * S.dir[1] > 1);
/** full-back or midfielder of that flank, whoever has the shortest way */
function pick(S: Sim, o: Pl, wing: number): Pl | null {
  const to = outlet(S, o), side = wing ? -1 : 1 /* they stand face to face */; let man: Pl | null = null, least = PATTERN.REACH; if (!to) return null;
  for (const p of S.ps) { if (p.team !== 1 || p.role === 'GK' || p.role === 'FW' || p.post === 'cb' || p.fz * side < 0.1 || !free(S, p)) continue; const l = hypot(...into(p.x, p.z, o, to)); if (l < least) { least = l; man = p; } } return man;
}

/** `away` = metres from the ball to their goal line, `w` = across, + = on the right of those who attack */
function remember(S: Sim, M: Habit, away: number, w: number) {
  const o = S.ball.owner; M.seen[0] *= FORGET; M.seen[1] *= FORGET; if (o?.team === 1) { if (S.now - S.wonAt > PATTERN.OVER) { M.wing = -1; M.told = false; } return; }
  const fresh = S.now - M.at < PATTERN.FRESH; if (o && Math.abs(w) > PATTERN.WING && away > PATTERN.NEAR && away < PATTERN.FAR) { const i = w > 0 ? 1 : 0; M.from = M.wing === i && fresh ? Math.max(M.from, away) : away; M.wing = i; M.at = S.now; }
  if (!M.told && M.wing >= 0 && fresh && M.from > PATTERN.OUT && (o ? away < PATTERN.NEAR : S.ball.shot?.by.team === 0)) { M.told = true; M.seen[M.wing] = Math.min(PATTERN.MOST, M.seen[M.wing] + 1); M.seen[1 - M.wing] *= PATTERN.TURN; }
}
function send(S: Sim, M: Habit, away: number, w: number) {
  const o = S.ball.owner, [sure, wing] = expects(M), over = smooth(3, 9, wing ? w : -w), k = S.had === 0 ? sure * over * smooth(PATTERN.BUILD, PATTERN.BUILD - 16, away) * smooth(PATTERN.NEAR, PATTERN.NEAR + 6, away) /* in front of their goal everybody has his man */ : 0; M.on = k > 0;
  if (M.man && (!free(S, M.man) || (!k && !M.k))) M.man = null; if (!M.man) { M.k = M.x = M.z = 0; if (!k || !o?.idx || S.tick % 6) return; M.man = pick(S, o, wing); if (!M.man) return; }
  M.k += clamp(k - M.k, -1 / 60 / (over ? PATTERN.SLOW : PATTERN.BACK), 1 / 60 / PATTERN.SLOW);
}
/** once a step: what has happened, and who does something about it */
export function learn(S: Sim) {
  if (!S.rival(1) || S.ease || S.so) return; const M = S.habit, d = S.dir[0], away = F.HX - S.ball.x * d, w = S.ball.z * d;
  if (S.phase !== 'play') { M.man = null; M.k = 0; M.wing = -1; M.told = S.set?.team === 0 && S.set.x * d > 1; return; }      // a restart in front of their goal is no attack that has come down the wing
  remember(S, M, away, w); send(S, M, away, w);
}

/** He puts that into his `plan`, going by what he sees of the two, `o` = the man on the ball. When the ball has gone over to the other side he is still on his way back, at a walk: that is the moment to use it */
export function cuts(S: Sim, p: Pl, plan: { x: number; z: number }, o: Seen, sk: number) {
  const M = S.habit, by = S.ball.owner; if (M.man !== p || !M.k) return; const to = M.on && by ? outlet(S, by) : null;
  if (to) { const [dx, dz] = into(p.x, p.z, o, sight(S, p, to, sk)), l = hypot(dx, dz) || 1, m = Math.min(l, step(S)) / l; M.x = dx * m; M.z = dz * m; }
  plan.x += M.x * M.k; plan.z = clamp(plan.z + M.z * M.k, 1.5 - F.HZ, F.HZ - 1.5);
}
