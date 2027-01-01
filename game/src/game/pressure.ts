import { hypot, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { tempo } from './glance.ts';
import { wit } from './runs.ts';
import type { Sim } from './sim.ts';
import { caution, grants } from './tactics.ts';
import type { Pl } from './types.ts';

/**
 * What the computer's eleven cannot do all at once. They see a pass later when it is played behind their backs, they need a moment to change from one job to
 * the other when the ball changes sides, and they look up before they shoot. That moment is what a good pass or a man beaten is worth.
 *
 * It is the same for every person and in every minute: nothing in here knows the score, the buttons or how well somebody plays. KOLAY has its own patience
 * (Sim.ease) and stays as it is; two people against each other and the computer against itself get none of this. Seconds and metres.
 */
export const PRESSURE = {
  /** a kick behind his back: nobody has eyes there, however quick his mind is */ BEHIND: 0.6, /** the share of his time that is over before he makes a first step to cut a pass out */ START: 0.4,
  /** the ball has changed sides: the first man gives up his old job after this long, the last one that much later */ TURN: 0.26, SPREAD: 0.28,
  /** on the ball: longer between two looks, and longer still the more careful his side is (ORTA) */ LOOK: 0.05, CARE: 0.19,
  /** he has it under control before he shoots */ SET: 0.45,
  /** from out here he shoots only half as often */ FAR: 0.5,
  /** a careful side (ORTA) that has only just won the ball keeps it first: nothing in behind yet, and no shot from further out than CLOSE */ KEEP: 2.5, CLOSE: 20, /** from there on it gets keener on a shot from out there little by little, all of it is back so many seconds after it has won the ball */ CALM: 5,
  /** he stands off for a moment this much nearer to his goal as well */ OFF: 10,
  /** a careful side (ORTA) is so much longer patient with a man who comes at a jog: he runs away from nobody, so nobody has to dive in */ JOG: 2.1,
  /** a strike out of the air or with somebody at him: so much of the clean touch the difficulty gives a rival is gone */ HURRIED: 0.8, /** a man at him, metres: from there on he feels him, and here with all of it */ FEELS: 2.4, BODY: 1.2,
  /** how much wilder a ball gets with somebody at his feet, for everybody and for a rival who plays as cleanly as ZOR does */ WILD: 1.35, WILDER: 1.6,
  /** how well the team-mates of a person defend, at least: it used to get less with every level, so that the rival grew twice */ MATE: 0.62,
  /** a defender in his place keeps his chest to the ball: this near to where he wants to be, and to the ball */ PLACE: 5, NEAR: 16,
};

/** how much of it counts for this side, 0..1 */
export const strain = (S: Sim, t: number) => (S.rival(t) ? 1 - S.ease : 0);

/** seconds until he reacts to somebody else's kick: `quick` with the ball in front of him, longer the further it is behind him */
export function notice(S: Sim, p: Pl, quick: number) {
  if (!p.idx || !S.rival(p.team) || quick >= PRESSURE.BEHIND) return quick;
  const dx = S.ball.x - p.x, dz = S.ball.z - p.z, facing = (dx * Math.sin(p.face) + dz * Math.cos(p.face)) / (hypot(dx, dz) || 1);
  return lerp(PRESSURE.BEHIND, Math.min(PRESSURE.BEHIND, quick * tempo(S, p)), smooth(-0.2, 0.7, facing));
}

/** a rival's pass has only just left the boot and he does not know yet where it goes: so long he goes on with what he was doing. The leg could be seen coming, so that is only a part of `quick`. A rebound or a ball knocked loose is meant for nobody, there he goes at once */
export const unaware = (S: Sim, p: Pl, quick: number) => { const to = S.ball.target; return !!to && to.team !== p.team && S.sinceKick < PRESSURE.START * notice(S, p, quick); };

/** the ball has just changed sides and he is still at his old job. They do not all turn in the same breath, and whose turn it is to be the last goes by the step in which it was lost: over a match nobody is slower than the next man */
export const turning = (S: Sim, p: Pl) => S.now - S.wonAt < (PRESSURE.TURN + (PRESSURE.SPREAD * ((p.idx * 2 + Math.round(S.wonAt * 60)) % 5)) / 4) * strain(S, p.team);

/** seconds more between two decisions on the ball */
export const look = (S: Sim, t: number) => (S.rival(t) ? PRESSURE.CARE * S.care + PRESSURE.LOOK * strain(S, t) : 0);

/** they have only just won it: first of all the ball stays with them, unless somebody runs at it flat out, see caution() in tactics.ts */
export const keeps = (S: Sim, t: number) => S.rival(t) && S.now - S.wonAt < PRESSURE.KEEP * caution(S, t);

/** 0..1: how much a careful side would still rather get nearer first than shoot from `dist` metres, because it has not had the ball for long. In front of the goal nobody waits */
const patient = (S: Sim, t: number, dist: number) => { const care = caution(S, t); return S.rival(t) ? care * (1 - smooth(PRESSURE.KEEP * care, PRESSURE.CALM, S.now - S.wonAt)) * smooth(16, PRESSURE.CLOSE, dist) : 0; };

/** how ready he is to shoot from `dist` metres, 0..1: not with the first touch, seldom from far out, and from there not as the first idea after winning the ball */
export const aims = (S: Sim, p: Pl, dist: number) => { const k = strain(S, p.team); return p.ownT < PRESSURE.SET * k || (dist > PRESSURE.CLOSE && keeps(S, p.team)) ? 0 : (1 - PRESSURE.FAR * k * smooth(16, 26, dist)) * (1 - patient(S, p.team, dist)); };

/**
 * How much a defender stands off and lets the man with the ball look up, 0..1. Less so near his own goal (`dist` = metres from the ball to it), not against a sprint, and no longer once that one dwells
 * on the ball (`own` = seconds he has had it). `v` = how fast he sees him come: a careful side gives more grass and more time to a man at a jog, who runs away from nobody.
 */
export function standsOff(S: Sim, t: number, dist: number, own: number, v: number) {
  const r = S.room, jog = S.care * (1 - smooth(5.8, 7, v)), k = PRESSURE.OFF * strain(S, t);
  return lerp(r, 1, jog) * lerp(0.15, 1, smooth(16 - k, 36 - k, dist)) * (1 - smooth(lerp(0.3, 1.6, r), lerp(1, 3.6, r), own - (PRESSURE.JOG + grants(S, t)) * jog)) * (1 - smooth(6.6, 7.8, v));
}

/** he is where he wants to be, or nearly, and the ball is about: sideways, with his eyes on it, and not with his back to it. `l` = metres to his place */
export const squares = (S: Sim, p: Pl, o: Pl, l: number) => strain(S, p.team) > 0.5 && !p.run && l < PRESSURE.PLACE && hypot(o.x - p.x, o.z - p.z) < PRESSURE.NEAR;

/** what is left of a rival's clean touch when he strikes it now, 0..1: `air` = he takes it as it comes, in full flight */
export const poised = (S: Sim, p: Pl, air: boolean) => 1 - PRESSURE.HURRIED * strain(S, p.team) * (air ? 1 : smooth(PRESSURE.FEELS, PRESSURE.BODY, S.space(p.x, p.z, 1 - p.team)));

/** how much further off a ball of his may be with somebody at his feet, 1.35 = as anybody's. ZOR knows where everybody is, but a foot in the way is a foot in the way */
export const hustled = (S: Sim, t: number) => (S.rival(t) ? lerp(PRESSURE.WILD, PRESSURE.WILDER, wit(S, t)) : PRESSURE.WILD);

/**
 * How closely the team-mates of a person look after the men in front of their goal, 0..1: the ball is out on the wing, or on its way to somebody near it. They answer as much as the rival makes of his
 * runs into the box: all of it on ZOR, next to nothing on ORTA, nothing on KOLAY. Nobody gets quicker for it, they leave their zone for the man.
 */
export function minds(S: Sim, t: number) {
  const b = S.ball, foe = 1 - t, o = b.owner ?? b.target; if (!S.rival(foe) || o?.team !== foe) return 0;
  return wit(S, foe) * smooth(32, 24, Math.abs(S.goalX(foe) - o.x)) * (b.owner ? smooth(8, 13, Math.abs(o.z)) : 1);
}

/** how well a team-mate defends, 0..1, when a person plays with him */
export const mate = (S: Sim, t: number) => Math.max(S.rival(1 - t) ? PRESSURE.MATE : 0, lerp(0.72, 0.5, S.cfg.difficulty));
