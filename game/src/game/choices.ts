import { clamp, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { look, xg, type How } from './chance.ts';
import { F } from './field.ts';
import { open } from './rally.ts';
import { aisle, bound } from './runs.ts';
import type { Sim } from './sim.ts';
import { BODY } from './strike.ts';
import { caution, doubled, pressed } from './tactics.ts';
import type { Pl } from './types.ts';

/*
 * What the computer's man on the ball reads before he gives it away. He knows no more than anybody in the stands: who is where, who runs which way, who is there first.
 * In front of goal every way out is weighed in the same coin, the goals to be expected from it (chance.ts): his own strike, the ball back along the grass, the cross to the near or the far
 * post. Further out it is time in hand: on the other wing, or in behind for a runner. When he does it, and how gladly, is left to ai.ts and to the style of his side. Metres and seconds.
 */
const CHOICE = {
  /** out on the wing near their goal: this far from the middle, less so right at the goal line, and no further from the line than END */ WIDE: 8, CORNER: 5.5, LINE: 10, END: 22,
  /** a man in the line of a strike from out there leaves hardly anything of it: so much of its worth is gone */ SHUT: 0.88,
  /** From the side the goal closes to a slit: from so many metres to the line for every one to the middle of the goal, and there nothing else is left of it. By then a strike has to be worth that much more before he believes in it at all, and before he does so without a doubt */ SLIT: [0.7, 0.4], DOUBT: [0.05, 0.1],
  /** a ball back has to be this safe, and from there on he does not worry any more; a weaker rival wants so much more daylight */ SAFE: 0, SURE: 0.28, SHY: 0.2,
  /** the other wing: at least this far across, to somebody out there, no further than a boot sends it with some feeling, and time for him to take it down */ ACROSS: 17, OUT: 11, FAR: 46, TIME: 0,
  /** in behind: seconds in hand along the grass and through the air */ GRASS: 0.14, AIR: 0.3,
  /** the ball has just been won: they are not in their places yet */ BREAK: 4,
  /** a cross: so long after he has made up his mind the boot gets to it, seconds. And so far in front of him it is still low enough for a leg, metres */ BOOT: 0.2, LOW: 1.5,
};
/** What he thinks a strike is worth, one weight for each of TERMS in chance.ts and in that order. His own on purpose: WEIGHTS over there are fitted anew to the shots of real matches for the analysis, and a new fit must not change how he plays. Whoever changes these changes the wing play */
const CHOICE_WEIGHTS: readonly number[] = [0.471, 1.081, -0.531, -1.552, -0.286, -0.829, 1.095, -0.014, -0.699, -0.365, 0.042, -2.109, -0.305, 1.547];
/** how well he reads it, 0..1: for a rival of a person the difficulty decides, and none of them sees everything. On ORTA nearly as well as on ZOR while somebody runs at them flat out, or two people at once close them down, see pressed() */
export const reads = (S: Sim, t: number) => (S.rival(t) ? 0.75 * lerp(S.hard, 1, pressed(S, t)) : 1);
/** seconds until the first of the others gets to a place, keeper aside. `near` = as far as his foot or his head reaches */
export function first(S: Sim, foe: number, x: number, z: number, near: number) { let m = 9; for (const f of S.ps) if (f.team === foe && f.idx && !f.off && f.state !== 'down') m = Math.min(m, S.eta(f, x, z, near)); return m; }
/** seconds until his hips have come round to a team-mate, `free` radians cost him nothing: before he has got there with the ball they have seen it */
export const turned = (p: Pl, q: Pl, free: number) => Math.max(0, Math.abs(wrapPi(Math.atan2(q.x - p.x, q.z - p.z) - p.face)) - free) / BODY.SPIN;

// ------------------------------------------------------------------ in front of goal
/** he is out on the wing, near enough for a ball into the middle */
export function flank(S: Sim, p: Pl) { const away = Math.abs(S.goalX(p.team) - p.x), w = Math.abs(p.z); return away < CHOICE.END && w > (away < CHOICE.LINE ? CHOICE.CORNER : CHOICE.WIDE); }
/** goals to be expected when he strikes it from (x, z), everybody standing where he stands now */
function strike(S: Sim, by: Pl, x: number, z: number, how: How) {
  const there = Object.create(S, { ball: { value: { ...S.ball, x, z, shot: null } } }) as Sim, shut = 1 - S.lane(x, z, S.goalX(by.team), 0, 1 - by.team);
  return xg({ ...look(there, by), how }, CHOICE_WEIGHTS) * (1 - CHOICE.SHUT * shut * smooth(5, 12, Math.abs(z)));
}
/** 0..1: how much of a slit the goal is from there. KOLAY never knew that */
const slit = (S: Sim, p: Pl) => { const away = Math.abs(S.goalX(p.team) - p.x); return (1 - S.ease) * smooth(CHOICE.SLIT[0], CHOICE.SLIT[1], away / (hypot(away, p.z) || 1)); };
/** A ball along the grass: the boot gets to it so long after he has made up his mind, seconds. Whoever is no further in front of it than LOW then and no further beside its way than WAY has a leg in it, metres. And so near to the ball somebody who comes for it has got there: he does not run through it */
const LEGS = { BOOT: 0.11, LOW: 2.2, WAY: 0.7, THERE: 0.5 };
/** Metres between the way of a ball to (x, z) and whoever is in it right in front of his boot when that gets to it, `by` seconds from now: he runs on as he does now, and so does the man with the ball. A cross is low enough for a leg as far as `low`, metres. 9 = nobody. On KOLAY nobody sees that coming, and a side somebody plays for is left alone */
function stepsIn(S: Sim, p: Pl, x: number, z: number, by: number = CHOICE.BOOT, low: number = CHOICE.LOW) {
  if (S.ease || S.manned(p.team)) return 9; const b = S.ball, L = hypot(x - b.x, z - b.z) || 1, ux = (x - b.x) / L, uz = (z - b.z) / L; let m = 9;
  for (const f of S.ps) {
    if (f.team === p.team || f.off || f.state === 'down') continue; const x0 = f.x - b.x, z0 = f.z - b.z, D2 = x0 * x0 + z0 * z0; if (D2 > 64) continue;
    const vx = f.vx - p.vx, vz = f.vz - p.vz, v2 = vx * vx + vz * vz, c = D2 - LEGS.THERE * LEGS.THERE, h = x0 * vx + z0 * vz, k = h * h - v2 * c, t = c <= 0 ? 0 : h < 0 && k > 0 ? Math.min(by, (-h - Math.sqrt(k)) / v2) : by;
    const dx = x0 + vx * t, dz = z0 + vz * t, on = dx * ux + dz * uz; if (on > 0 && on < low) m = Math.min(m, Math.abs(dx * uz - dz * ux));
  }
  return m;
}
/** Before he plays it along the grass to (x, z) he sees who will be right in front of him by then. How far it is to everybody else on its way is up to Sim.cut: that one asks for the first time a step or two in front of the boot, and whoever comes at him has run past there. `turn` = seconds until he has come round to it. One rule for all of these balls, over somebody's head is another matter */
export const blocked = (S: Sim, p: Pl, x: number, z: number, turn: number) => stepsIn(S, p, x, z, LEGS.BOOT + turn, LEGS.LOW) < LEGS.WAY;
/** KOLAY, and a side somebody plays for: nothing of what is said about the ball back under LATE goes for them, they play it as they always did */
const asEver = (S: Sim, t: number) => S.ease > 0 || S.manned(t);
/** 0..1: how much of their goal the men in between leave to somebody at (x, z), their keeper aside */
const opening = (S: Sim, t: number, x: number, z: number) => smooth(LATE.SIGHT[0], LATE.SIGHT[1], S.lane(x, z, S.goalX(t), 0, 1 - t, S.mates(1 - t).filter((q) => q.idx)));
/** Goals to be expected from a ball along the grass that he strikes as it comes at (x, z): he runs on to it with the goal in front of him, and the keeper has to come all the way across. `back` = it comes from further up the pitch: with the goal open that is worth more still, they are all on their way to their own line */
const rolled = (S: Sim, q: Pl, x: number, z: number, back: boolean) => Math.min(1, (back ? lerp(LATE.ROLLED[0], LATE.ROLLED[1], opening(S, q.team, x, z)) : LATE.ROLLED[0]) * strike(S, q, x, z, 'first'));
/** a ball into the middle: how it is struck, for whom, and the goals to be expected from it. `back` = along the grass to somebody who comes from behind the ball */
export interface Service { kind: 'pass' | 'cross'; to: Pl; power: number; worth: number; back: boolean }
/** The best ball into the middle, null = nobody there who would get it. Back along the grass to somebody the defenders have run past, or through the air to where one of his own is before them: high, or low and hard when nobody stands in between */
export function service(S: Sim, p: Pl): Service | null {
  const b = S.ball, t = p.team, d = S.dir[t], foe = 1 - t, see = reads(S, t), shy = CHOICE.SHY * (1 - see), slip = lerp(0.45, 0.12, see), gk = S.gk(foe), old = asEver(S, t), on = old ? 0 : LATE.COMES /* whoever is on his way counts from where the ball meets him, not from where he is now */; let best: Service | null = null;
  const weigh = (kind: Service['kind'], to: Pl, power: number, worth: number, back = false) => { worth *= 1 + S.rng.range(-slip, slip); /* he looks, he does not measure */ if (worth > (best?.worth ?? 0)) best = { kind, to, power, worth, back }; };
  for (const q of S.mates(t)) {
    const away = F.HX - (q.x + q.vx * on) * d; if (q === p || !q.idx || q.state !== 'move' || away > 24 || Math.abs(q.z + q.vz * on) > 14 || S.rules.beyond(q)) continue;
    const turn = turned(p, q, 1.3);
    const r = S.route(p, q, true, 0.24, 12), sure = r.air || blocked(S, p, r.x, r.z, turn) ? 0 : smooth(CHOICE.SAFE + shy, CHOICE.SURE + shy, r.m - turn), back = !old && (b.x - r.x) * d > LATE.BACK; if (sure > 0) weigh('pass', q, 0.5, sure * rolled(S, q, r.x, r.z, back), back);
    // where a cross to him comes down and how long it takes: as the boot plays it, see Sim.release
    const x = d * Math.min((q.x + q.vx * 0.55) * d + 0.8, F.HX - 4.2), z = q.z + q.vz * 0.55, D = hypot(x - b.x, z - b.z); if (D < 9) continue;
    const me = S.eta(q, x, z, 0.5), them = first(S, foe, x, z, 0.7) + 0.2 - shy, his = F.HX - x * d < 9.5 && Math.abs(z) < 8.5 && !gk.off ? S.eta(gk, x, z, 0.8) + 0.12 : 9, k = Math.min(1, 4 / D), leg = smooth(0.2, 1, Math.min(aisle(S, b.x, b.z, lerp(b.x, x, k), lerp(b.z, z, k), foe), stepsIn(S, p, x, z))) /* somebody right in front of him gets a leg to it, or will in a moment */;
    const nods = old ? 1 : lerp(LATE.DOWN, 1, smooth(LATE.NODS[0], LATE.NODS[1], hypot(F.HX - x * d, z)));
    for (const low of [false, true]) {
      const T = S.crossing(D, low).by + turn, there = smooth(0.35, 0, me - T), won = lerp(0.2, 1, smooth(-0.7, 0.25, them - T)), kept = his < T ? 0.3 : 1, way = low ? smooth(0.9, 2.2, aisle(S, b.x, b.z, x, z, foe)) : 1, get = there * won * kept * way * leg * nods;
      if (get > 0.05) weigh('cross', q, low ? 0.2 : 0.7, get * strike(S, q, x, z, low ? 'volley' : 'header'));
    }
  }
  return best;
}
/** How much is left of his wish to shoot from out there, 0..1: next to nothing with somebody in the line, less the better the others stand. With a clear sight of goal he shoots. That nobody stands in the middle does not make a strike into the side netting any better, see SLIT, and nobody has to read the game well to see that one: ORTA does not keep trying it either. KOLAY never knew that. `bold` = how much his side likes shots */
export function faith(S: Sim, p: Pl, ball: Service | null, bold: number) {
  const thin = slit(S, p), own = strike(S, p, S.ball.x, S.ball.z, 'shot') * bold, other = ball?.worth ?? 0, k = smooth(0.03 + CHOICE.DOUBT[0] * thin, 0.15 + CHOICE.DOUBT[1] * thin, own) * (Math.pow(own, 3) / (Math.pow(own, 3) + Math.pow(other, 3))); return lerp(1, k, Math.max(thin, lerp(0.4, 1, reads(S, p.team))));
}
/** how likely he is to play it at this look, 0..1: the better it is the sooner. While nobody comes and the line is far he waits for somebody to get free. A ball back along the grass is only open until they have turned round, so for that one he does not wait: as well as he reads the game. A really good one to a man who comes from behind he hardly ever lets go, a poor one is worth no more than any other ball */
export function urge(S: Sim, p: Pl, ball: Service, near: number) {
  const old = asEver(S, p.team), see = reads(S, p.team), gap = ball.kind === 'pass' && !old ? LATE.GAP * see : 0;
  const now = Math.max(smooth(3.6, 1.8, near), smooth(15, 5, Math.abs(S.goalX(p.team) - p.x)), gap), bar = lerp(0.42, 0.08, now), k = 0.5 * smooth(bar * 0.6, bar * 2.2, ball.worth);
  return ball.back && !old ? Math.max(k, lerp(LATE.EAGER[0], LATE.EAGER[1], see) * smooth(LATE.GOOD[0], LATE.GOOD[1], ball.worth)) : k;
}
/*
 * The man who comes late. With a rival at him a winger puts any ball into the middle, and what is open a moment later he never sees: he goes on to the goal line, the others run back with him, and behind them one of his own arrives for
 * the ball back (`pull` in runs.ts). So before he crosses he looks a moment ahead: how far he gets with it himself, where that one is when the ball gets there, and where the others are when they run on the way they run now. When that
 * promises more than what he could play at once he keeps the ball and takes it there. It is no promise: he looks again every time, and as soon as it is shut, or something better is on, he does that instead.
 * All of it in the coin of service(), there are no dice in it, and nobody runs, passes or strikes any better for it. On KOLAY nobody sees it, and a side somebody plays for is left alone. Metres, seconds, m/s.
 */
const LATE = {
  /** so far ahead he looks. How a rival runs now says something about where he is for no longer than RUNS */ AHEAD: [0.35, 0.7, 1.05], RUNS: 0.6,
  /** he takes the ball along at this pace, up to so far in front of the goal line and that much nearer to the middle for every metre of it, then along the line, but no nearer to the post than INSIDE */ PACE: 6.2, LINE: 4.5, IN: 0.25, INSIDE: 8,
  /** he has to be that far out for every metre to the line: from further inside the way to the goal is the better one */ SIDE: 0.6,
  /** the first of them is at that place so much later than he is: he does not get there, and nothing is in his way */ FREE: [-0.35, 0.1], /** with somebody at his feet so much of it is gone, see pinch() */ HOT: 0.5,
  /** the other one comes from behind the ball and gets it at least so far behind it, from so near to so far away, no further from their goal line and from the middle than this, and no nearer to the line than END */ BACK: 1.5, NEAR: 6, FAR: 22, DEEP: 21, WIDE: 13, END: 9,
  /** until his hips have come round to him */ TURN: 0.06, /** much can happen until then: this share of its worth is left after a second, and to whoever reads nothing of the game this share of it */ KEEPS: 0.6, SEES: 0.6, /** goals to be expected: for less he does not wait */ LEAST: 0.07,
  /** he keeps it no longer than this every time he has the ball, and what he has seen is good for so long without another look */ MOST: 1.4, LOOK: 0.45,
  /** a ball back that is open already is only kept when a moment later it is that much better: he is still far out and comes nearer */ BETTER: 1.5,
  /** how soon he plays the ball back once it is open, 1 = as with somebody at his feet, see urge() */ GAP: 0.9,
  /** Goals to be expected: from here on a ball back is a good one, and there it is as good as he will get. That one he plays so often with every look, whoever reads nothing of the game and whoever reads all of it */ GOOD: [0.12, 0.3], EAGER: [0.4, 0.9],
  /** seconds a ball back is on its way, about: so far ahead of himself a man who runs is met by it */ COMES: 0.7, /** what the run on to it is worth, and what it is worth when he sees the goal as well */ ROLLED: [1.3, 1.6],
  /** nobody heads or volleys at goal from out there (`airPlan` in sim.ts): a cross to him he can only take down, which is worth this share. Metres to the goal, and from there on it is a strike */ NODS: [19, 14], DOWN: 0.5,
  /** out of ten balls back so many more are struck as they come when the goal is open, and how much of it the men in between leave him: nothing of that, and all of it */ STRIKES: 3, SIGHT: [0.25, 0.7],
};
/** where he has the ball when he has taken it `s` metres further: down to the goal line, and from there along it */
function further(S: Sim, p: Pl, s: number): [number, number] {
  const d = S.dir[p.team], w = Math.abs(p.z), down = clamp(F.HX - LATE.LINE - p.x * d, 0, s); return [p.x + d * down, (Math.sign(p.z) || 1) * Math.max(Math.min(w, LATE.INSIDE), w - LATE.IN * down - (s - down))];
}
/** The best ball back a moment from now: goals to be expected from it, and where he takes the ball meanwhile. Null = nobody comes, he does not get there, or it will be as shut as it is */
function late(S: Sim, p: Pl): { worth: number; x: number; z: number } | null {
  const t = p.team, d = S.dir[t], foe = 1 - t, see = reads(S, t), shy = CHOICE.SHY * (1 - see), men = S.mates(t).filter((q) => q !== p && q.idx && q.state === 'move' && (S.ball.x - q.x) * d > LATE.BACK); if (!men.length) return null;
  const calm = lerp(LATE.SEES, 1, see) * (1 - LATE.HOT * pinch(S, p)); let best: { worth: number; x: number; z: number } | null = null;
  for (const h of LATE.AHEAD) {
    const [x, z] = further(S, p, LATE.PACE * h), way = smooth(LATE.FREE[0], LATE.FREE[1], first(S, foe, x, z, 0.9) - h); if (!way) break;
    const k = Math.min(h, LATE.RUNS), there = Object.create(S, { ps: { value: S.ps.map((f) => (f.team === t ? f : { ...f, x: f.x + f.vx * k, z: f.z + f.vz * k })) } }) as Sim;
    for (const q of men) {
      const to = bound(S, q), X = Math.min(to.x * d + Math.max(0, (x - p.x) * d) /* his place goes along with the ball */, x * d - LATE.BACK, F.HX - LATE.END) * d, on = Math.min(1, (h + S.ground(x, z, X, to.z, 12).t) / (S.eta(q, X, to.z, 0.4) + 0.01)) /* as far on his way there as he is when the ball comes */, qx = lerp(q.x, X, on), qz = lerp(q.z, to.z, on), D = hypot(qx - x, qz - z);
      if (F.HX - qx * d > LATE.DEEP || Math.abs(qz) > LATE.WIDE || (x - qx) * d < LATE.BACK || D < LATE.NEAR || D > LATE.FAR) continue;
      const sure = smooth(CHOICE.SAFE + shy, CHOICE.SURE + shy, there.cut(x, z, qx, qz, S.ground(x, z, qx, qz, 12).v, foe, 0.24) - LATE.TURN); if (!sure) continue;
      const worth = calm * way * Math.pow(LATE.KEEPS, h) * sure * rolled(there, q, qx, qz, true); if (worth > (best?.worth ?? LATE.LEAST)) best = { worth, x, z };
    }
  }
  return best;
}
/** what he keeps the ball for: `since` = when he has got it, `from` = when he first waited with it, `until` = so long it holds without another look, (x, z) = where he takes it */
const kept = new WeakMap<Pl, { since: number; from: number; until: number; x: number; z: number }>();
/** Out on the wing he keeps the ball for somebody who comes late, instead of what he could play at once (`ball`). When the ball back is open already there is nothing to wait for, unless that one is still far out and plainly better off a moment later */
export function lingers(S: Sim, p: Pl, ball: Service | null): boolean {
  if (asEver(S, p.team) || Math.abs(p.z) < LATE.SIDE * Math.abs(S.goalX(p.team) - p.x)) return false; const since = S.now - p.ownT, K = kept.get(p), had = K && Math.abs(K.since - since) < 0.05 ? K : null; if (had) had.until = -9;
  if ((ball?.kind === 'pass' && !ball.back) || (had && S.now - had.from > LATE.MOST)) return false; const L = late(S, p); if (!L || L.worth <= (ball?.worth ?? 0) * (ball?.back ? LATE.BETTER : 1)) return false;
  kept.set(p, { since, from: had?.from ?? S.now, until: S.now + LATE.LOOK, x: L.x, z: L.z }); return true;
}
/** the way he takes it meanwhile, null = he keeps it for nobody */
export function toTheLine(S: Sim, p: Pl): [number, number] | null {
  const K = kept.get(p); if (!K || S.now > K.until || Math.abs(K.since - (S.now - p.ownT)) >= 0.05) return null; const x = K.x - p.x, z = K.z - p.z, l = hypot(x, z); return l > 0.5 ? [x / l, z / l] : null;
}
/** A ball that is rolled back to him from the wing comes against the run of all the others, and their keeper is still on his way across: with the goal open he strikes it as it comes and does not stop it first. So many out of ten more than any other ball, see `traps` in sim.ts. On KOLAY none */
export function atOnce(S: Sim, p: Pl): number {
  const by = S.lastPassFrom; if (S.ease || !by || by.team !== p.team || S.ball.vx * S.dir[p.team] > -1 || !flank(S, by)) return 0;
  return LATE.STRIKES * opening(S, p.team, p.x, p.z);
}

// ------------------------------------------------------------------ with somebody coming at him
/*
 * Whoever keeps his head up sees a man come at him before that one is there, and does not play the first ball that comes to his mind while somebody else stands free. He only knows what is in front of him: a rival at his back
 * he notices when he feels him, and a team-mate behind him is nobody to play to, unless he is near enough to be heard. Seconds, metres, radians.
 */
const HEAD = {
  /** a rival who is at his feet in so many seconds, and one who is there already */ COMES: 0.75, HERE: 0.3, /** or stands this near to him, whatever he does */ BESIDE: 2.6, ON: 1.4,
  /** so far off his nose he sees somebody, a rival further round he feels from here on, a team-mate he hears */ SEES: 1.9, FEELS: 1.7, HEARS: 9,
  /** a pass out of there: how short, how long, and in front of their own goal nobody gets one */ SHORT: 4.5, LONG: 26, HOME: 18,
  /** he stands free: that much grass around him, and nobody nearer to the line between them */ ROOM: 2.6, WAY: 1.5,
  /** it is safe with so many seconds in hand on the way, and when the first rival is with the other one that much later than the ball */ SAFE: 0.2, TIME: 0.1, /** what a metre up the pitch is worth against that */ UP: 0.04, /** from here on, metres to the goal, he looks at nothing else, and up to here he looks around as ever */ GOAL: 18, FAR: 30,
};
/** he has him in front of him */
const faces = (p: Pl, q: Pl) => Math.abs(wrapPi(Math.atan2(q.x - p.x, q.z - p.z) - p.face)) < HEAD.SEES;
/** he has him in front of him, or so near that he need not look, `near` = up to there. Or he has only just seen him, see recalls() */
const aware = (S: Sim, p: Pl, q: Pl, near: number) => hypot(q.x - p.x, q.z - p.z) < near || faces(p, q) || recalls(S, p, q);
/** how soon he sees somebody on him, 0 = he has all the time .. 1 = now */
export function pinch(S: Sim, p: Pl) {
  let k = 0; for (const f of S.ps) {
    if (f.team === p.team || !f.idx || f.off || f.state === 'down') continue; const x = p.x - f.x, z = p.z - f.z, D = hypot(x, z) || 1; if (D > 9 || !aware(S, p, f, HEAD.FEELS)) continue;
    const pace = ((f.vx - p.vx) * x + (f.vz - p.vz) * z) / D; k = Math.max(k, smooth(HEAD.BESIDE, HEAD.ON, D), pace > 1 ? smooth(HEAD.COMES, HEAD.HERE, (D - 1) / pace) : 0);
  }
  return k;
}
/** how far he has his head up, 0..1: as well as he reads the game, and less the nearer the goal is, there he looks at nothing else. On KOLAY nobody has, and a side somebody plays for is left alone */
export const heads = (S: Sim, p: Pl, dist: number) => (S.manned(p.team) || S.ease ? 0 : reads(S, p.team) * smooth(HEAD.GOAL, HEAD.FAR, dist));
/** What a pass to him is worth to somebody who has to get rid of it, 0 = he does not see him or it is a gamble: the ball gets there, and he has time for it. The further up the pitch the better */
export function sound(S: Sim, p: Pl, q: Pl) {
  const b = S.ball, d = S.dir[p.team], foe = 1 - p.team, D = hypot(q.x - b.x, q.z - b.z); if (q === p || !q.idx || q.state !== 'move' || D < HEAD.SHORT || D > HEAD.LONG || !aware(S, p, q, HEAD.HEARS) || hypot(q.x + d * F.HX, q.z) < HEAD.HOME || S.rules.beyond(q)) return 0;
  if (S.space(q.x, q.z, foe) < HEAD.ROOM || aisle(S, b.x, b.z, q.x, q.z, foe) < HEAD.WAY) return 0;
  const time = first(S, foe, q.x, q.z, 0.8) - S.ground(b.x, b.z, q.x, q.z).t; if (time < HEAD.TIME) return 0; const r = S.route(p, q, true, 0.24), turn = turned(p, q, 1.5), hand = r.m - turn; if (r.air || hand < HEAD.SAFE || blocked(S, p, r.x, r.z, turn)) return 0;
  return 1 + Math.min(hand, 0.6) + 0.5 * Math.min(time, 1) + HEAD.UP * clamp((q.x - p.x) * d, -12, 14);
}
/** The man he had in mind (`plan`) when that is no gamble, otherwise the best of those who are none. `extra` = what a pass to somebody is worth on top of that, below 0 = less: whoever has just got the ball out of a crowd only plays it back in there when nobody else is safe. Null = nobody */
export function relief(S: Sim, p: Pl, plan: Pl | null, extra: (q: Pl) => number = () => 0): Pl | null {
  if (plan && sound(S, p, plan)) return plan; let best: Pl | null = null, bs = -1e9; for (const q of S.mates(p.team)) { const safe = q === plan ? 0 : sound(S, p, q), s = safe && safe + extra(q); if (safe && s > bs) { bs = s; best = q; } } return best;
}
/*
 * Two of them have come for him, and where they were nobody is now. relief() only asks whether a ball is safe: mostly that is one back, they run after it, and the next man is no better off. Here he looks for the way out of there, to
 * somebody's feet, into a run or over their heads, and what decides is what that one can do with it before they are with him. With somebody on him already he plays it with his first touch, when there is a ball he need not turn for.
 * When everything is shut there is none of this and he plays on as always. He only counts those he sees or feels, and nobody runs, turns or passes any better for it. On KOLAY nobody sees it, and a side somebody plays for is left alone.
 */
const TRAP = {
  /** the second one: no further off than this, metres, coming at him with so many m/s of his own, and at his feet in so many seconds, or this near already, metres */ FROM: 10, PACE: 1.5, SOON: [1.2, 0.7], BESIDE: [3.6, 2.2], /** from here on it is two of them, 0..1 */ TWO: 0.3,
  /** he has it for so long before he plays it, seconds, and the nearer they are the less of it */ TOUCH: 0.2, /** the first of them is at the ball before he has come round to that one, seconds in hand: too late, and time enough */ LATE: [-0.3, 0.1],
  /** not back, metres up the pitch at least. So far up it is worth all of it, everyone of them it leaves behind counts for so much, and square is worth this share */ BACK: -3, UP: 16, PAST: 0.15, FLAT: 0.6,
  /** the other one turns and goes on when he has so many seconds before they are with him, and whoever is on his way up the pitch already, m/s, needs that much less */ TURNS: [0.25, 0.8], GOES: 2.5, RUNS: 0.35,
  /** or he lays it on to a third man, which is worth this share: seconds for that touch, no further off than this and no further back, metres, with grass round him and nobody in between */ LAYS: 0.8, TAP: 0.35, NEXT: 20, DROP: -8, ROOM: 5, WAY: [1, 2.5],
  /** a ball into a run that has to go over them: seconds in hand. And what one into a run is worth against one to somebody's feet */ AIR: 0.35, INTO: 0.9,
  /** a long one: from so many metres on, time to take it down, seconds, and what it is worth against one along the grass */ LONG: 18, DOWN: 0.3, HIGH: 0.8,
  /** what a way out has to be worth, and from where on he does not think twice. However plain it is he sees it no more often than this */ WORTH: [0.2, 0.5], OFTEN: 0.75,
  /** two people are after him: a safe ball is worth that much more when the one who gets it gets on with it, in the coin of sound() */ SECOND: 0.8,
};
/** 0..1: a second one comes at him as well. Whoever stands off and waits for him has not left his place */
export function trapped(S: Sim, p: Pl) {
  let one = 0, two = 0; for (const f of S.ps) {
    if (f.team === p.team || !f.idx || f.off || f.state === 'down') continue; const x = p.x - f.x, z = p.z - f.z, D = hypot(x, z) || 1; if (D > TRAP.FROM || !aware(S, p, f, HEAD.FEELS)) continue;
    const comes = (f.vx * x + f.vz * z) / D, pace = comes - (p.vx * x + p.vz * z) / D, k = Math.max(smooth(TRAP.BESIDE[0], TRAP.BESIDE[1], D), comes > TRAP.PACE && pace > 1 ? smooth(TRAP.SOON[0], TRAP.SOON[1], (D - 1) / pace) : 0); if (k > one) { two = one; one = k; } else two = Math.max(two, k);
  }
  return two;
}
/** What `q` makes of the ball at (x, z), 0..1, `time` seconds before the first of them is with him: he goes on into the grass, or one of his own stands free and he only has to lay it on. `p` has given it to him and stands in the crowd, back to him is no way out */
export function follows(S: Sim, p: Pl, q: Pl, x: number, z: number, time: number) {
  const d = S.dir[p.team], foe = 1 - p.team, lay = TRAP.LAYS * smooth(0, TRAP.TAP, time); let k = smooth(TRAP.TURNS[0], TRAP.TURNS[1], time); if (k) k *= lawn(S, p.team, x, z);
  if (lay > k) for (const m of S.mates(p.team)) {
    const D = hypot(m.x - x, m.z - z); if (m === p || m === q || !m.idx || m.state !== 'move' || D < HEAD.SHORT || D > TRAP.NEXT || (m.x - x) * d < TRAP.DROP || S.rules.beyond(m)) continue;
    k = Math.max(k, lay * smooth(HEAD.ROOM, TRAP.ROOM, S.space(m.x, m.z, foe)) * smooth(TRAP.WAY[0], TRAP.WAY[1], aisle(S, x, z, m.x, m.z, foe)));
  }
  return k;
}
/** Two people are after him (doubled() in tactics.ts), and they run after the ball as soon as he plays it. So of all the safe ones, see relief(), he would rather have the one who gets on with it than the next man they shut in. 0 against anybody else */
export function getsOn(S: Sim, p: Pl, q: Pl): number {
  const k = doubled(S, p.team), b = S.ball; return k && TRAP.SECOND * k * follows(S, p, q, q.x, q.z, first(S, 1 - p.team, q.x, q.z, 0.8) - S.ground(b.x, b.z, q.x, q.z).t);
}
/** A long ball to him over their heads, null = nothing for him: too near, or he has no time to take it down. (x, z) = where it comes down, `hand` = seconds he has there before the first of them, `turn` = seconds until the one who strikes it has come round to it */
function over(S: Sim, p: Pl, q: Pl): { x: number; z: number; hand: number; turn: number } | null {
  const b = S.ball, d = S.dir[p.team], D = hypot(q.x - b.x, q.z - b.z); if (D <= TRAP.LONG || D >= CHOICE.FAR || (Math.abs(q.z - p.z) <= CHOICE.ACROSS && (q.x - p.x) * d <= TRAP.LONG) || hypot(q.x + d * F.HX, q.z) <= HEAD.HOME) return null;
  const { x, z, hand } = falls(S, p, q), turn = turned(p, q, 1.2); return hand > TRAP.DOWN && stepsIn(S, p, x, z, CHOICE.BOOT + turn) > LEGS.WAY ? { x, z, hand, turn } : null;
}
/** Two people are at him deep in his own half and nothing short is on: before he only hoofs it away he looks for whoever further up has most time to take a long ball down. Null = nobody, or it is not two people */
export function longWay(S: Sim, p: Pl): Pl | null {
  if (!doubled(S, p.team)) return null; let to: Pl | null = null, most = 0;
  for (const q of S.mates(p.team)) { if (q === p || !q.idx || q.state !== 'move' || (q.x - p.x) * S.dir[p.team] < 0 || S.rules.beyond(q) || !aware(S, p, q, HEAD.HEARS)) continue; const far = over(S, p, q); if (far && far.hand > most) { most = far.hand; to = q; } }
  return to;
}
/** the way out: how it is played, for whom, and what it is worth, 0..1 */
export interface Exit { kind: 'pass' | 'through' | 'lob'; to: Pl; worth: number }
/** The best way out from between two of them, null = there is none, or nobody has come. He looks, there are no dice in it */
export function breakout(S: Sim, p: Pl): Exit | null {
  if (S.manned(p.team) || S.ease || trapped(S, p) < TRAP.TWO) return null; const b = S.ball, d = S.dir[p.team], foe = 1 - p.team, left = first(S, foe, b.x, b.z, 0.9); let best: Exit | null = null;
  const weigh = (kind: Exit['kind'], to: Pl, x: number, z: number, time: number, turn: number, share: number) => {
    const on = (x - p.x) * d; if (on < TRAP.BACK) return; let past = 0; for (const f of S.ps) if (f.team === foe && f.idx && !f.off && (f.x - p.x) * d > -1 && (f.x - x) * d < 0) past++;
    const worth = share * smooth(TRAP.LATE[0], TRAP.LATE[1], left - turn) * lerp(TRAP.FLAT, 1, clamp(on / TRAP.UP + past * TRAP.PAST, 0, 1)) * follows(S, p, to, x, z, time); if (worth > (best?.worth ?? TRAP.WORTH[0])) best = { kind, to, worth };
  };
  for (const q of S.mates(p.team)) {
    if (q === p || !q.idx || q.state !== 'move' || S.rules.beyond(q) || !aware(S, p, q, HEAD.HEARS)) continue; const goes = q.vx * d > TRAP.GOES, more = goes ? TRAP.RUNS : 0;
    if (sound(S, p, q)) { const { t } = S.ground(b.x, b.z, q.x, q.z), x = q.x + q.vx * t * 0.6, z = q.z + q.vz * t * 0.6; weigh('pass', q, x, z, first(S, foe, x, z, 0.8) - t + more, turned(p, q, 1.5), 1); }
    if (goes && q.role !== 'DF') { const r = S.runInto(p, q, 0.7), turn = turned(p, q, 1.5), hand = r.m - turn; if (r.into && (r.x - p.x) * d > SURGE.RUN && F.HX - r.x * d > SURGE.LINE && hand > (r.air ? TRAP.AIR : SURGE.GRASS) && !gathers(S, q, r) && (r.air || !blocked(S, p, r.x, r.z, turn))) weigh('through', q, r.x, r.z, hand + more, turn, TRAP.INTO); }
    const far = over(S, p, q); if (far) weigh('lob', q, far.x, far.z, far.hand, far.turn, TRAP.HIGH);
  }
  return best;
}
/** How ready he has to be for it, 0..1, once for every time he has the ball: a new throw of the dice with every look would make sure of what is only likely */
const nerves = new WeakMap<Pl, { since: number; bar: number }>();
/** He sees that way out and takes it, null = he does something else. `head` = how far he has his head up, see heads(), `hot` = pinch(). The dice are only thrown when there is one */
export function escapes(S: Sim, p: Pl, head: number, hot: number): Exit | null {
  if (!head || !hot || p.ownT <= TRAP.TOUCH * (1 - hot)) return null; const E = breakout(S, p); if (!E) return null;
  const since = S.now - p.ownT; let N = nerves.get(p); if (!N || Math.abs(N.since - since) > 0.05) nerves.set(p, (N = { since, bar: S.rng.next() })); return N.bar < Math.min(TRAP.OFTEN, head * hot * smooth(TRAP.WORTH[0], TRAP.WORTH[1], E.worth)) ? E : null;
}
/*
 * What that ball is worth is decided by the one who gets it: the two of them run after it at once. Whoever goes back to meet it at a run, as one does with somebody on his back, takes it right in front of them and with his own pace the wrong way.
 * He stands free, so he lets it come as far as that is safe. Meanwhile he has his face to it and sees who comes along behind it, so he knows with his first steps which way they are last: up the pitch when that is open, otherwise to the side of it.
 * Only for the man a way out from between two of them has been played to, see getsOut(), and only until he is away from there: then he plays on as always. Nobody runs, turns or takes a ball any better for it, and there are no dice in it.
 */
const AFTER = {
  /** seconds from the boot in which it is still that ball, and so long at his feet it still counts */ SENT: 4, LASTS: 1.8, /** he has seen while it came who is about, and reckons with them for so long, seconds */ KNOWS: 0.8,
  /** he lets it come: no higher than a foot takes it, metres, still rolling so fast, m/s, and the first of them so many seconds behind it. More than PLENTY he does not need */ LOW: 0.7, ROLLS: 5, SPARE: 0.35, PLENTY: 1,
  /** what that costs, in seconds: every m/s he has to run towards his own goal for it, because he has to turn round with it, and every second it takes longer */ TURNS: 0.08, WAITS: 0.25,
  /** the ways he can take it, radians off straight up the pitch, how far he looks along each of them, metres, and no nearer to a line than this */ WAYS: [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6], STEPS: [4, 8.5], LINE: 2,
  /** he is there so many seconds before them: that is enough, and that is no way at all. What a metre up the pitch is worth against it, and a second more than enough */ ENOUGH: 0.6, LEAST: -0.2, UP: 0.02, MORE: 0.02,
};
/** for whom it is, how and when it was played; `got` = since when he has it, `saw` = who was in front of him when it came, `way` = which way he takes it, along the pitch and across */
interface Away { to: Pl; kind: Exit['kind']; at: number; got?: number; saw: Pl[]; way: [number, number] | null }
/** the last one of each side */
const outs = new WeakMap<Sim, (Away | undefined)[]>();
/** he plays that way out, and his side remembers for whom it was */
export function getsOut(S: Sim, p: Pl, { kind, to }: Exit) {
  const M = outs.get(S) ?? []; M[p.team] = { to, kind, at: S.now, saw: [], way: null }; outs.set(S, M); if (kind === 'through') sends(S, p, to); else S.startKick(p, kind, kind === 'lob' ? 0.5 : 0.2, 0, 0, to);
}
/** it is on its way to him or he has it, and none of the others has had it in between */
function played(S: Sim, p: Pl): Away | null { const M = outs.get(S)?.[p.team]; return M?.to === p && S.now - M.at < AFTER.SENT && S.wonAt <= M.at ? M : null; }
/** he still has that very ball */
const holds = (S: Sim, p: Pl, M: Away) => S.ball.owner === p && M.got !== undefined && Math.abs(M.got - (S.now - p.ownT)) < 0.05;
/** he had him in front of him when that ball came, and that is only a moment ago */
function recalls(S: Sim, p: Pl, q: Pl) { const M = played(S, p); return !!M && p.ownT < AFTER.KNOWS && holds(S, p, M) && M.saw.includes(q); }
/** Where he takes that ball, and in how many seconds it is there: of all the places on its way that he gets to in time the one where they are furthest behind it. From the first one on where somebody else might be there as soon nobody waits for it any longer. Null = he goes to meet it as always */
export function letsCome(S: Sim, p: Pl): { x: number; z: number; T: number } | null {
  const b = S.ball, M = played(S, p); if (M?.kind !== 'pass' || b.owner || b.target !== p || b.y > AFTER.LOW) return null; const d = S.dir[p.team], pace = hypot(b.vx, b.vz), old = S.now - S.readAt; let best: { x: number; z: number; T: number } | null = null, bs = -1e9;
  for (let i = 1; i < 24; i++) {
    const [x, y, z] = S.predAt(i), T = i * 0.1 - old; if (T <= 0.02 || y > AFTER.LOW || S.eta(p, x, z, 0.4) > T) continue; const hand = first(S, 1 - p.team, x, z, 0.8) - T; if (hand < AFTER.SPARE || pace - S.fric() * T < AFTER.ROLLS || Math.abs(x) > F.HX - 1.5 || Math.abs(z) > F.HZ - 1.5) break;
    const s = Math.min(hand, AFTER.PLENTY) - (AFTER.TURNS * Math.max(0, (p.x - x) * d)) / Math.max(T, 0.3) - AFTER.WAITS * T; if (s > bs) { bs = s; best = { x, z, T }; }
  }
  return best;
}
/** the way on which he is furthest in front of all of them, null = there is none */
function leaves(S: Sim, p: Pl): [number, number] | null {
  const d = S.dir[p.team], foe = 1 - p.team, far = AFTER.STEPS[AFTER.STEPS.length - 1]; let best: [number, number] | null = null, bs = -1e9;
  for (const a of AFTER.WAYS) {
    const ux = Math.cos(a) * d, uz = Math.sin(a); let hand = 9; for (const l of AFTER.STEPS) { const x = p.x + ux * l, z = p.z + uz * l; hand = Math.abs(x) > F.HX - AFTER.LINE || Math.abs(z) > F.HZ - AFTER.LINE ? -9 : Math.min(hand, first(S, foe, x, z, 0.9) - S.eta(p, x, z, 0.3)); }
    if (hand < AFTER.LEAST) continue; const s = Math.min(hand, AFTER.ENOUGH) + AFTER.MORE * Math.max(0, hand - AFTER.ENOUGH) + AFTER.UP * far * Math.cos(a); if (s > bs) { bs = s; best = [ux, uz]; }
  }
  return best;
}
/** Which way he takes that ball away from them, null = he plays on as always: it was none of these, he has had it for long enough, their goal is near, or they are everywhere. He makes up his mind with the first touch, looks up again once he has it under control and from then on with every look (`looks`) */
export function flees(S: Sim, p: Pl, looks: boolean): [number, number] | null {
  const M = played(S, p); if (!M || p.ownT > AFTER.LASTS || hypot(S.goalX(p.team) - p.x, p.z) < HEAD.FAR) return null;
  if (M.got === undefined) { M.got = S.now - p.ownT; M.saw = S.ps.filter((q) => q !== p && !q.off && faces(p, q)); M.way = leaves(S, p); p.think = Math.max(p.think, TRAP.TOUCH * (1 - pinch(S, p))) /* that is when escapes() may ask him for the first time: a look any sooner is lost, and the next one comes late */; } else if (!holds(S, p, M)) return null; else if (looks) M.way = leaves(S, p);
  return M.way;
}
/*
 * A real chance does not last: a man is on his way to him, or their keeper comes out. Whoever has one decides now, for goal or for somebody who stands plainly better (lays), and does not look for one more pass. It is asked where he stands
 * and what the strike is worth, never on which side that is. He sees nothing sooner and strikes no better for it, and he still has to have the ball under control first. A slit is no chance: about that one faith() decides.
 */
const NOW = {
  /** metres to the goal: from further out nothing of it */ FAR: 24, /** goals to be expected from his own strike: from here on it is a chance, and from there one he must not let go */ GOOD: [0.2, 0.4],
  /** their keeper comes out: so near to the ball, metres, or there in so many seconds, he begins to think of him and has no time left. That far his hands reach, and slower than this, m/s, he does not come */ NEAR: [7, 4], SOON: [0.9, 0.5], ARMS: 1.5, PACE: 2,
};
/** 0..1: their keeper is nearly at the ball. pinch() knows nothing of him */
export function comesOut(S: Sim, p: Pl) {
  const b = S.ball, g = S.gk(1 - p.team); if (g.off || g.state !== 'move') return 0; const x = b.x - g.x, z = b.z - g.z, D = hypot(x, z) || 1, pace = ((g.vx - p.vx) * x + (g.vz - p.vz) * z) / D;
  return Math.max(smooth(NOW.NEAR[0], NOW.NEAR[1], D), pace > NOW.PACE ? smooth(NOW.SOON[0], NOW.SOON[1], (D - NOW.ARMS) / pace) : 0);
}
/** 0..1: somebody closes him down, one of their men or their keeper */
export const closing = (S: Sim, p: Pl) => Math.max(pinch(S, p), comesOut(S, p));
/** How much it is now or never for his own strike, 0..1: as well as he reads the game. He looks, there are no dice in it. On KOLAY nobody sees it, and a side somebody plays for is left alone. `dist` = metres to the goal */
export function fleeting(S: Sim, p: Pl, dist: number) {
  if (S.manned(p.team) || S.ease || dist > NOW.FAR) return 0; const k = closing(S, p) * (1 - slit(S, p)); return k && k * reads(S, p.team) * smooth(NOW.GOOD[0], NOW.GOOD[1], strike(S, p, S.ball.x, S.ball.z, 'shot'));
}
/*
 * Near their goal with somebody in the way of his strike: instead of hitting that one he looks whether one of his own has the goal in front of him. Both strikes are weighed in the coin of CHOICE_WEIGHTS, and he only gives it
 * to somebody who plainly has the better one and time for it. When he sees the goal himself he does not think of it, unless somebody closes him down: what is a reason to strike at once in fleeting() is one to look for that man here, or half a step past
 * his rival he would forget him. Right in front of it he strikes whoever is in the way. Out on the wing service() does this.
 */
const LAYS = {
  /** metres to the goal: from here on he looks for it, none of it this near to it and all of it from there on */ FAR: 28, NEAR: [9, 14], /** how much of the goal the men in between leave him, 0..1: that is enough, and that is nothing */ SHUT: [0.7, 0.2],
  /** how short and how long, and so far from their goal line nobody has a strike worth it, metres */ SHORT: 4.5, LONG: 19, DEEP: 26, /** seconds in hand on the way, and how much later than the ball the first of them is with the other one: too soon, and time enough */ HAND: 0.15, TIME: [0, 0.35],
  /** the keeper has to come across with the ball: so much more a strike is worth then. His own is worth that much more to him because he has the ball already */ ACROSS: 1.2, HIS: 1.25, /** goals to be expected on top of that: he thinks of it, he does it */ MORE: [0.04, 0.16],
  /** the ball has to be at his feet for so long before it goes, and so much longer at most while it lies on his wrong foot, seconds. By then it still has to be this share of what it was when he saw it */ TOUCH: 0.25, SETS: 0.1, STAYS: 0.4,
};
interface Lay { to: Pl; k: number }
/** One of his own who has a better strike than he has, and how much it is the right thing, 0..1: as well as he reads the game. Null = nobody. He looks, there are no dice in it. On KOLAY nobody sees it, and a side somebody plays for is left alone. `dist` = metres to the goal */
export function lays(S: Sim, p: Pl, dist: number): Lay | null {
  if (S.manned(p.team) || S.ease || dist > LAYS.FAR || dist < LAYS.NEAR[0]) return null; const b = S.ball, t = p.team, d = S.dir[t], foe = 1 - t;
  const shut = smooth(LAYS.NEAR[0], LAYS.NEAR[1], dist) * Math.max(smooth(LAYS.SHUT[0], LAYS.SHUT[1], S.lane(b.x, b.z, S.goalX(t), 0, foe, S.mates(foe).filter((q) => q.idx))), closing(S, p)); if (!shut) return null;
  const own = LAYS.HIS * strike(S, p, b.x, b.z, 'shot'); let to: Pl | null = null, more = LAYS.MORE[0];
  for (const q of S.mates(t)) {
    const D = hypot(q.x - b.x, q.z - b.z); if (q === p || !q.idx || q.state !== 'move' || D < LAYS.SHORT || D > LAYS.LONG || F.HX - q.x * d > LAYS.DEEP || S.rules.beyond(q) || !aware(S, p, q, HEAD.HEARS)) continue;
    const r = S.route(p, q, true, 0.24), turn = turned(p, q, 1.3); if (r.air || r.m - turn < LAYS.HAND || blocked(S, p, r.x, r.z, turn)) continue; const time = smooth(LAYS.TIME[0], LAYS.TIME[1], first(S, foe, r.x, r.z, 0.8) - r.t); if (!time) continue;
    const v = time * LAYS.ACROSS * strike(S, q, r.x, r.z, 'first') - own; if (v > more) { more = v; to = q; }
  }
  return to && { to, k: reads(S, t) * shut * smooth(LAYS.MORE[0], LAYS.MORE[1], more) };
}
/** whom he has seen for it with the ball only just at his feet, how much it was the right thing then, and when that was */
const seen = new WeakMap<Pl, Lay & { at: number }>();
/** He has made up his mind for `lay`. True: the ball has only just come, so it is one more touch first and he keeps that one in mind */
export function bears(S: Sim, p: Pl, lay: Lay) { if (p.ownT > LAYS.TOUCH) return false; seen.set(p, { ...lay, at: S.now }); return true; }
/** The one he has in mind since then. `now` = the ball goes: he has it under control and that one still has the better strike. No second throw of the dice, he has decided already. Null = nobody, or it is over */
export function meant(S: Sim, p: Pl, dist: number): { to: Pl; now: boolean } | null {
  const M = seen.get(p); if (!M || S.now - M.at >= p.ownT /* he has lost the ball in between */) return null;
  const wrong = S.leftFoot(p, Math.atan2(M.to.x - p.x, M.to.z - p.z)) !== p.left; if (p.ownT <= LAYS.TOUCH + (wrong ? LAYS.SETS : 0)) return { to: M.to, now: false };
  seen.delete(p); const L = lays(S, p, dist); return L && L.k > LAYS.STAYS * M.k ? { to: L.to, now: true } : null;
}

// ------------------------------------------------------------------ on the way there
/** A long ball to him over their heads: where it comes down, and how many seconds he has it before the first of them is there, his own way to it and the turn of the man who strikes it counted */
function falls(S: Sim, p: Pl, q: Pl) {
  const b = S.ball, d = S.dir[p.team], D = hypot(q.x - b.x, q.z - b.z), T = 0.78 + D * 0.026, x = clamp(q.x + q.vx * T * 0.75 + d * 1.2, 2 - F.HX, F.HX - 2), z = clamp(q.z + q.vz * T * 0.75, 1 - F.HZ, F.HZ - 1), wait = 0.16 + turned(p, q, 1.2) /* they see it coming before it is on its way */;
  return { x, z, hand: first(S, 1 - p.team, x, z, 0.6) - T - wait - Math.max(0, S.eta(q, x, z, 0.8) - T - wait) };
}
/** The other wing: somebody out there who has the ball under control before they have come across, and how much it is worth, about 1 when it is plainly the right thing. Null = nobody */
export function otherWing(S: Sim, p: Pl, near: number): { to: Pl; worth: number; hand: number } | null {
  const b = S.ball, d = S.dir[p.team], foe = 1 - p.team, side = Math.abs(p.z) > 6 ? Math.sign(p.z) : 0, least = CHOICE.TIME + CHOICE.SHY * (1 - reads(S, p.team)); let to: Pl | null = null, worth = 0, spare = 0;
  const crowd = (x: number, z: number) => { let n = 0; for (const f of S.ps) if (f.team === foe && f.idx && !f.off && (f.x - x) * d > -2 && hypot(f.x - x, f.z - z) < 14) n++; return n; }, here = crowd(p.x, p.z);
  for (const q of S.mates(p.team)) {
    const D = hypot(q.x - b.x, q.z - b.z); if (q === p || !q.idx || q.state !== 'move' || q.z * side > 0 || Math.abs(q.z) < CHOICE.OUT || Math.abs(q.z - p.z) < CHOICE.ACROSS || D > CHOICE.FAR || (q.x - p.x) * d < -7 || S.rules.beyond(q)) continue;
    const { x, z, hand } = falls(S, p, q); if (hand < least) continue;
    const v = 0.7 * smooth(least, least + 0.7, hand) * smooth(3, 7, S.space(q.x, q.z, foe)) + 0.12 * clamp(here - crowd(x, z), -2, 4) + 0.012 * clamp((x - p.x) * d, -8, 20) + 0.25 * smooth(4.5, 2, near); if (v > worth) { worth = v; to = q; spare = hand; }
  }
  return to && { to, worth, hand: spare };
}
/** the ball has just been won, and the others are still out of their places */
export const breaking = (S: Sim, t: number) => S.had === t && S.now - S.wonAt < CHOICE.BREAK;
/** Their keeper in his own area: he sets out with the ball and not a moment later like a man who has to turn first, his hands reach further than a boot, metres, and whoever is there only so much before him, seconds, has nothing of it */
const KEEPER = { ARMS: 0.9, SPARE: 0.1 };
/** A ball into the run of `q` that is their keeper's: it leads into his area and he is there first, see Sim.runInto for everybody else. On KOLAY nobody sees it, and a side somebody plays for is left alone */
export function gathers(S: Sim, q: Pl, r: { x: number; z: number; t: number }) {
  const g = S.gk(1 - q.team); if (S.ease || S.manned(q.team) || g.off || F.HX - r.x * S.dir[q.team] > F.BOXX || Math.abs(r.z) > F.BOXZ) return false; return S.eta(g, r.x, r.z, KEEPER.ARMS) < Math.max(S.eta(q, r.x, r.z, 0.4), r.t) + KEEPER.SPARE;
}
/** In behind: of all the runners the one who gets most out of it. Whoever is on a run for it already comes before somebody who would have to set off first. `direct` = how much his side dares */
export function behind(S: Sim, p: Pl, direct: number, high: boolean): Pl | null {
  const d = S.dir[p.team], gx = S.goalX(p.team), least = CHOICE.GRASS - 0.08 * clamp(direct - 1, 0, 1); let best: Pl | null = null, bs = 0;
  for (const q of S.mates(p.team)) {
    if (q === p || !q.idx || q.role === 'DF' || q.state !== 'move' || S.rules.beyond(q)) continue; const x = clamp(q.x + d * 8, 5 - F.HX, F.HX - 5), on = (x - p.x) * d; if (on < 9 || on > 36 || (gx - x) * d < 5) continue;
    const r = S.runInto(p, q, 0.7); if (r.m <= (r.air ? CHOICE.AIR : least) || (r.air && (on <= 15 || !high)) || (r.x - q.x) * d <= 3 || gathers(S, q, r) || (!r.air && blocked(S, p, r.x, r.z, turned(p, q, 1.5)))) continue;
    const s = 1 + Math.min(r.m, 0.6) * 1.5 + on * 0.03 - Math.abs(r.z) * 0.015 + (S.slot[q.id]?.run ? 0.35 : 0) + clamp(q.vx * d, 0, 8) * 0.04; if (s > bs) { bs = s; best = q; }
  }
  return best;
}
/** so long after a ball in behind it is still the run of whoever has got it, seconds from the boot */
const SENT = 4;
/** the last ball in behind of each side */
const sent = new WeakMap<Sim, ({ to: Pl; at: number } | undefined)[]>();
/** in behind for `to`, and his side remembers it */
export function sends(S: Sim, p: Pl, to: Pl) { const M = sent.get(S) ?? []; M[p.team] = { to, at: S.now }; sent.set(S, M); S.startKick(p, 'through', 0.7, 0, 0, to); }
/** 0..1: he has just been sent away himself. Then he takes it on, the gladder the more grass there is in front of him and the further off they are, and does not play the same ball once more only because somebody runs again. KOLAY plays on as it always did */
export function served(S: Sim, p: Pl) { const M = S.ease ? undefined : sent.get(S)?.[p.team]; return M?.to === p && S.now - M.at < SENT ? lerp(0.7, 1, grass(S, p)) * (1 - 0.4 * pinch(S, p)) : 0; }
/*
 * A break: the ball has just been won and there are hardly more of them behind it than men of his own who come along, see open() in rally.ts. Whoever plays it back then gives them the time they need. So he looks up the pitch
 * first, and when nobody is on he runs with it as long as there is grass. Only what the pass is worth decides, a ball nobody would get stays a ball nobody plays. Every side sees it, one that lives on it sooner and for less.
 */
const SURGE = {
  /** metres up the pitch a ball has to make: to his feet, into his run. No further than this, and that far from their goal line at least */ FEET: 6, RUN: 9, LONG: 38, LINE: 4,
  /** into his run: seconds in hand along the grass and through the air. To his feet: the same, how much later than the ball the first of them is there, and metres of grass around him */ GRASS: 0.2, AIR: 0.4, SAFE: 0.16, TIME: 0.1, ROOM: 2.6, /** somebody is coming at him and the next look is one too late: over their heads he does with so much less in hand, seconds. Along the grass that one would only get a leg to it */ PRESSED: 0.15,
  /** to his feet he needs so much more time before the first of them is there, seconds, or the break ends with him: he has to turn and go on with it. A side that lives on it dares it without, and so does everybody once somebody is coming at him: waiting for a better one then only ends in a ball back */ TURNS: 0.15,
  /** A side that lives on it at the moment does with so much less in hand, seconds. To every other one a ball into the run is worth that much less than one to somebody's feet: that one he has for sure */ DARES: 0.07, DEEP: 0.65,
  /** what it is worth: a second in hand, a metre up the pitch, every one of them who is left behind it, a metre off the middle, and the least of all that he plays it for: that much more on a side that does not live on it */ HAND: 1.5, UP: 0.035, PAST: 0.3, OFF: 0.012, LEAST: 0.9, WARY: 0.2,
  /** Their last line stands back already, so far up the pitch, and he has grass himself: then he takes it up to them until one of them has to come out, and only a ball worth so much more goes before that */ BACK: [10, 20], DRAW: 1.2,
  /** he runs on himself: so far ahead he looks, and nobody nearer to that way than this, metres */ STEPS: 9, SHUT: 1.8, FREE: 4,
  /** With somebody at his feet so much of his wish to go on is gone and the safe ball is the better one. A side that lives on the break (`direct`, from here to there) keeps going */ HOLDS: 0.7, LIVES: [2, 1],
  /** and in front of their goal it still counts as one for so long, seconds. There he strikes the gladder the more goals are to be expected from it, from here on, and from there at the first look */ ENDS: 4, GOOD: [0.08, 0.2],
};
/** how much of a break he makes, 0..1: as well as he reads the game. On KOLAY nobody does, and a side somebody plays for is left alone */
export const surge = (S: Sim, p: Pl) => (S.manned(p.team) || S.ease ? 0 : reads(S, p.team) * open(S, p));
/** when each side was last on a break */
const broke = new WeakMap<Sim, number[]>();
/** The end of a break, 0..1: how gladly he strikes it now, before they are back. Only what the strike is worth decides, a hopeless one stays one. `rush` = surge(): as long as that is on he is still on his way */
export function finish(S: Sim, p: Pl, rush: number) {
  const t = p.team, M = broke.get(S) ?? []; if (rush) { M[t] = S.now; broke.set(S, M); } return S.had === t && M[t] >= S.wonAt && S.now - M[t] < SURGE.ENDS ? reads(S, t) * smooth(SURGE.GOOD[0], SURGE.GOOD[1], strike(S, p, S.ball.x, S.ball.z, 'shot')) : 0;
}
/** 0..1: grass in front of whoever has the ball at (X, Z), straight on or towards their goal */
function lawn(S: Sim, t: number, X: number, Z: number) {
  const x = X + S.dir[t] * SURGE.STEPS, way = (z: number) => aisle(S, X, Z, x, z, 1 - t); return smooth(SURGE.SHUT, SURGE.FREE, Math.max(way(Z), way(Z - clamp(Z * 0.35, -5, 5))));
}
/** 0..1: he has grass in front of him */
export const grass = (S: Sim, p: Pl) => lawn(S, p.team, p.x, p.z);
/** 0..1: on a break with grass in front of him he does not turn back, a careful side less so. When they are at him already (`hot` = pinch()) he would only run into them and lose it. `rush` = surge(), `direct` = how much his side dares */
export const goesFor = (S: Sim, p: Pl, rush: number, hot: number, direct: number) => rush && rush * (1 - caution(S, p.team)) * grass(S, p) * (1 - SURGE.HOLDS * hot * clamp((SURGE.LIVES[0] - direct) / (SURGE.LIVES[0] - SURGE.LIVES[1]), 0, 1));
/** The ball up the pitch on a break: into somebody's run or to his feet, whichever leaves more of them behind it with more time in hand. Whoever has just been sent away himself only plays it to feet. `direct` = how much his side dares. Null = nobody is on */
export function upfield(S: Sim, p: Pl, direct: number): { to: Pl; kind: 'pass' | 'through' } | null {
  const d = S.dir[p.team], foe = 1 - p.team, lives = clamp((direct - 1) / 0.7, 0, 1), dares = SURGE.DARES * lives, soon = Math.min(1, 1.5 * pinch(S, p)), air = SURGE.AIR - SURGE.PRESSED * soon, turns = SURGE.TURNS * (1 - lives) * (1 - soon); let best: { to: Pl; kind: 'pass' | 'through' } | null = null, bs = SURGE.LEAST + SURGE.WARY * (1 - lives) + SURGE.DRAW * grass(S, p) * smooth(SURGE.BACK[0], SURGE.BACK[1], S.rules.line(p.team)); const again = served(S, p) > 0.5;
  const weigh = (to: Pl, kind: 'pass' | 'through', x: number, z: number, hand: number) => {
    const on = (x - p.x) * d; if (on > SURGE.LONG || F.HX - x * d < SURGE.LINE) return; let past = 0; for (const f of S.ps) if (f.team === foe && f.idx && !f.off && (f.x - p.x) * d > 1 && (f.x - x) * d < 0) past++;
    const s = Math.min(hand, 0.6) * SURGE.HAND + on * SURGE.UP + past * SURGE.PAST - Math.abs(z) * SURGE.OFF - (kind === 'through' ? SURGE.DEEP * (1 - lives) : 0); if (s > bs) { bs = s; best = { to, kind }; }
  };
  for (const q of S.mates(p.team)) {
    if (q === p || !q.idx || q.state !== 'move' || (q.x - p.x) * d < 3 || S.rules.beyond(q)) continue; const turn = turned(p, q, 1.5) /* before he has come round to him they have seen it */;
    if (q.role !== 'DF' && !again) { const r = S.runInto(p, q, 0.7), hand = r.m - turn; if (r.into && (r.x - p.x) * d > SURGE.RUN && hand > (r.air ? air : SURGE.GRASS) - dares && !gathers(S, q, r) && (r.air || !blocked(S, p, r.x, r.z, turn))) weigh(q, 'through', r.x, r.z, hand); }
    const r = S.route(p, q, true, 0.24), hand = r.m - turn; if (!r.air && (r.x - p.x) * d > SURGE.FEET && hand > SURGE.SAFE - dares && S.space(r.x, r.z, foe) > SURGE.ROOM && first(S, foe, r.x, r.z, 0.8) - r.t > SURGE.TIME + turns && !blocked(S, p, r.x, r.z, turn)) weigh(q, 'pass', r.x, r.z, hand);
  }
  return best;
}
/** which way a winger goes with it, 0 = inside .. 1 = down the line: where nobody stands. `lean` = what he would rather do, about -1..1 */
export function downTheLine(S: Sim, p: Pl, lean: number) {
  const d = S.dir[p.team], foe = 1 - p.team, s = Math.sign(p.z), line = aisle(S, p.x, p.z, p.x + d * 11, s * (F.HZ - 4), foe), inside = aisle(S, p.x, p.z, p.x + d * 8, p.z - s * 8, foe); return smooth(-1.6, 1.6, Math.min(line, 4) - Math.min(inside, 4) + lean);
}
/** One against one, 0..1: up the pitch, a single rival between him and the grass behind that one, and nobody near enough to help */
export function alone(S: Sim, p: Pl, who: Pl) {
  const d = S.dir[p.team], x = who.x + d * 2, z = who.z; if (p.x * d < -10 || !who.idx || (who.x - p.x) * d < -0.5) return 0; let help = 99; for (const q of S.ps) if (q.team !== p.team && q !== who && q.idx && !q.off && q.state !== 'down') help = Math.min(help, hypot(q.x - x, q.z - z), hypot(q.x - p.x, q.z - p.z)); return smooth(3.5, 7.5, help);
}
/** the side he cuts to, across the pitch: where there is more room, and not where the rival is on his way to */
export function cutSide(S: Sim, p: Pl, who: Pl) {
  const foe = 1 - p.team, x = p.x + S.dir[p.team] * 2, room = (s: number) => Math.min(6, S.space(x, p.z + s * 4.5, foe)) - s * who.vz * 0.35; if (!S.rng.chance(lerp(0.4, 1, reads(S, p.team)))) return S.rng.chance(0.5) ? 1 : -1; return room(1) > room(-1) ? 1 : -1;
}
