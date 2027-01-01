import { clamp, clamp01, hypot, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { alone, behind, blocked, breaking, closing, gathers, grass, pinch, served, sound, turned, upfield } from './choices.ts';
import { known } from './feint.ts';
import { F } from './field.ts';
import { duellists, open, snipers } from './rally.ts';
import { aisle } from './runs.ts';
import type { Sim } from './sim.ts';
import { inFront } from './teamwork.ts';
import type { Pl } from './types.ts';

/*
 * What the man on the ball makes of a good moment, in the way the computer plays just then (styles.ts). ai.ts weighs a dozen things at every look and mostly finds a safe ball; here he sees that something is on, makes up his mind and
 * shows it: first he turns to it or runs at it, and only a moment later the boot comes. Whoever steps into the line, closes him down or goes with the runner in that moment has read him, and he lets it be.
 * On the counter it looks in behind as long as the others are out of their places, dribbling it runs at the man who stands alone, pressing it strikes early or plays a wall when it has won the ball high up, in a siege it
 * shoots from far out when nobody stands in between. A clean sight of goal, a free man nearer to it and grass to run into are there at any time. Which club that is, and which of its men, makes no difference.
 * No dice, and nobody runs, shoots or passes any better for it. Only for a rival of a person from ORTA on: KOLAY, the side of a person, two people against each other and the computer against itself have none of it.
 */
const ATTACK = {
  /** seconds between making up his mind and the boot, the same on ORTA and ZOR: a strike and a ball in behind, a pass */ SHOWS: 0.3, PLAYS: 0.16, /** with the ball on his wrong side and nobody about he waits so much longer at most until it has come round to his strong foot */ SETS: 0.2, /** with the ball at his feet for so long he looks up, and when it is a wall he gives it back */ HAS: 0.2, BACK: 0.1,
  /** an idea has to be worth this much to begin with, and a strike this much when the boot comes, 0..1 */ BAR: 0.5, STAYS: 0.35,
  /** from so far out everybody shoots with a clean sight of goal, metres, in a siege from that much further, and a side that presses and has just won it high up */ FAR: 31, LONG: 3, EARLY: 2, /** and so near to it a leg in the way does not keep him from it, metres */ CLOSE: 10, /** somebody so near takes the strike away from him, and from there on he has the time for it, metres */ TIGHT: [0.8, 1.7], /** further out than this he would rather come nearer, and he can as long as nobody is so near to him, metres */ NEARER: 16, CLOSED: 3,
  /** won in their half: so far up the pitch, metres, and so long it counts, seconds */ HIGH: 0, FRESH: 5,
  /** a ball to a free man: seconds in hand, and when it is played, how near and how far, metres. So much more it has to promise where he stands, and only from here on up the pitch. With somebody at him so much of what his own place promises is gone */ SAFE: 0.14, STILL: 0.04, NEAR: 5, WIDE: 26, MORE: 0.12, UP: 2, FADES: 0.5,
  /** Out there, metres to their goal, nobody is played to only because he is nearer to it. From SURE on he has to stand free as well, see sound() in choices.ts: with somebody at him a man half covered is a gamble, and the free one beside him is not.
   *  And as long as nobody comes and there is grass in front of him he has to stand that much better, the more so the further out: otherwise he takes it there himself and draws somebody out */ SURE: 26, OUT: [20, 32], CALM: 0.35,
  /** he stands well himself, see promise(): from here on, and from there with all of it, a ball in behind has to make more of it */ STANDS: [0.3, 0.6],
  /** the wall: so near to him, metres, and so long the one who has played it is looked for, seconds, and so far he runs on past his man, metres */ WALL: [5, 15], RETURN: 2.4, ON: 9, /** what it is worth to a side that does not live on it, 0..1, when somebody comes at him and the way in front of him is shut */ SHUTS: 0.85,
  /** he runs at somebody from here on, metres, and at him the trick comes */ SEES: 9, AT: 2.5,
  /** grass: so far he looks, metres, nobody nearer to the way than this, and nobody nearer to him */ STEPS: 10, SHUT: 1.8, CLEAR: 4, ROOM: 2.2, /** somebody is on his way to him, 0..1, see pinch() */ COMES: 0.35,
  /** he sticks to a run for so long, seconds */ LASTS: 1.6,
};
/** shot = at goal, feed = to somebody who stands better, slip = in behind, wall = to a near man and on for the return, back = that return, duel = at the man who stands alone, drive = into the grass in front of him */
type Kind = 'shot' | 'feed' | 'slip' | 'wall' | 'back' | 'duel' | 'drive';
/** so long after one of them his side looks for something else, seconds */
const REST: Partial<Record<Kind, number>> = { feed: 1.5, slip: 4, wall: 5, duel: 2.5 };

type Heading = { x: number; z: number };
/** (x, z) = where he turns or runs meanwhile, `to` = whom it is for or at whom he runs, `worth` 0..1, `at` = since when, match time */
interface Idea extends Heading { kind: Kind; by: Pl; to: Pl | null; at: number; worth: number; kick: 'pass' | 'through' }
/** what a side has in mind, the last wall it has played, and until when it leaves an idea alone */
interface Mind { idea: Idea | null; wall: { from: Pl; to: Pl; at: number } | null; rest: Partial<Record<Kind, number>> }
const minds = new WeakMap<Sim, Mind>();
const mind = (S: Sim) => { let M = minds.get(S); if (!M) minds.set(S, (M = { idea: null, wall: null, rest: {} })); return M; };

/** they have just won it, and high up the pitch */
const won = (S: Sim, p: Pl) => S.had === p.team && S.now - S.wonAt < ATTACK.FRESH && p.x * S.dir[p.team] > ATTACK.HIGH;
const hunters = (S: Sim, p: Pl) => (won(S, p) ? clamp01((S.sty(p.team).press - 1.25) / 0.25) : 0);
/** 0..1: how much the way the computer plays at the moment is about that, whoever has the ball */
const keen = (S: Sim, p: Pl, kind: 'duel' | 'slip' | 'wall') => (kind === 'duel' ? duellists(S, p.team) : kind === 'slip' ? clamp01((S.sty(p.team).direct - 1.2) / 0.5) : hunters(S, p));
const toward = (p: Pl, x: number, z: number): Heading => { const l = hypot(x - p.x, z - p.z) || 1; return { x: (x - p.x) / l, z: (z - p.z) / l }; };
/** 0..1: their goal as it is seen from there: not from the side, and nobody but the keeper in the way */
const side = (S: Sim, t: number, x: number, z: number) => smooth(0.45, 0.75, Math.abs(S.goalX(t) - x) / (hypot(S.goalX(t) - x, z) || 1));
const clean = (S: Sim, t: number, x: number, z: number) => smooth(0.3, 0.8, S.lane(x, z, S.goalX(t), 0, 1 - t, S.mates(1 - t).filter((q) => q.idx)));
/** what a strike is worth to him now, 0..1. `near` = metres to the nearest rival */
function strike(S: Sim, p: Pl, near: number) {
  const { x, z } = S.ball, t = p.team, D = hypot(S.goalX(t) - x, z), close = smooth(ATTACK.CLOSE + 6, ATTACK.CLOSE, D), far = ATTACK.FAR + Math.max(ATTACK.LONG * snipers(S, t), ATTACK.EARLY * hunters(S, p)), k = smooth(far, far - 5, D) * side(S, t, x, z) * smooth(ATTACK.TIGHT[0], ATTACK.TIGHT[1], near + 0.6 * close); return k && k * lerp(clean(S, t, x, z), 1, 0.6 * close);
}
/** At goal. From far out only when that is the best he will get: on an open break, with grass around him, or in full stride with nobody in front of him, he goes on and comes nearer first. With somebody coming at him there is nothing to wait for, and in a siege he waits less */
function shot(S: Sim, p: Pl, near: number): Chance {
  const g = S.goalX(p.team), to = toward(p, g, 0), far = smooth(ATTACK.NEARER, ATTACK.NEARER + 6, hypot(g - p.x, p.z)), stride = smooth(5, 7, hypot(p.vx, p.vz)) * smooth(ATTACK.SHUT, ATTACK.CLEAR, aisle(S, p.x, p.z, p.x + to.x * ATTACK.STEPS, p.z + to.z * ATTACK.STEPS, 1 - p.team));
  return { worth: strike(S, p, near) * (1 - far * Math.max(Math.min(1, 2 * open(S, p)), smooth(ATTACK.CLOSED, ATTACK.CLOSED + 2.5, near), stride) * (1 - closing(S, p)) * (1 - 0.5 * snipers(S, p.team))), to: null, ...to };
}
/** what it promises to have the ball there, 0..1: the nearer to the middle of their goal and the clearer the way to it the more */
const promise = (S: Sim, t: number, x: number, z: number) => smooth(46, 12, hypot(S.goalX(t) - x, z)) * lerp(0.4, 1, side(S, t, x, z)) * lerp(0.5, 1, clean(S, t, x, z));
/** the ball gets to him along the grass with so many seconds in hand, his own turn counted, and nobody is right in front of the boot by then */
function reaches(S: Sim, p: Pl, q: Pl, hand: number) { const D = hypot(q.x - p.x, q.z - p.z); if (D < ATTACK.NEAR || D > ATTACK.WIDE || q.state !== 'move' || S.rules.beyond(q)) return false; const r = S.route(p, q, true, 0.24), turn = turned(p, q, 1.5); return !r.air && r.m - turn > hand && !blocked(S, p, r.x, r.z, turn); }

// ------------------------------------------------------------------ what is on, each of them with what it is worth
type Chance = Pick<Idea, 'worth' | 'to'> & Heading & { kick?: Idea['kick'] };
/** he has got it off a wall: back to the one who has played it, into his run when there is grass in front of him */
function back(S: Sim, p: Pl): Chance | null {
  const W = mind(S).wall, d = S.dir[p.team]; if (W?.to !== p || S.now - W.at > ATTACK.RETURN || W.from.state !== 'move' || (W.from.x - p.x) * d < -ATTACK.ON || S.rules.beyond(W.from)) return null;
  const r = S.runInto(p, W.from, 0.4), into = r.m > 0.08 && (r.x - p.x) * d > 1 && !gathers(S, W.from, r) && (r.air || !blocked(S, p, r.x, r.z, turned(p, W.from, 1.5))); return into || reaches(S, p, W.from, ATTACK.STILL) ? { worth: 1, to: W.from, ...toward(p, W.from.x, W.from.z), kick: into ? 'through' : 'pass' } : null;
}
/** somebody stands nearer to their goal than he does, or sees it better, and he is free. With somebody coming at him his own place promises less and less: then one who stands about as well will do. Right in front of their goal only one who stands better will, see inFront() in teamwork.ts. Further out see OUT */
function feed(S: Sim, p: Pl): Chance | null {
  const t = p.team; if (p.x * S.dir[t] < ATTACK.UP) return null; const hot = pinch(S, p) * (1 - inFront(S, p)), own = promise(S, t, p.x, p.z) * (1 - ATTACK.FADES * hot) + ATTACK.MORE * (1 - hot), out = hypot(S.goalX(t) - p.x, p.z), calm = ATTACK.CALM * Math.max(0, 1 - 2 * hot) * smooth(ATTACK.OUT[0], ATTACK.OUT[1], out); let best: Pl | null = null, more = calm && calm * grass(S, p);
  for (const q of S.mates(t)) { if (q === p || !q.idx || (q.x - p.x) * S.dir[t] < -4) continue; const v = promise(S, t, q.x + q.vx * 0.4, q.z + q.vz * 0.4) * smooth(1.2, 3, S.space(q.x, q.z, 1 - t)) - own; if (v > more && reaches(S, p, q, ATTACK.SAFE) && (out < ATTACK.SURE || sound(S, p, q))) { more = v; best = q; } } return best && { worth: Math.min(0.9, ATTACK.BAR + 0.05 + 1.2 * more), to: best, ...toward(p, best.x, best.z) };
}
/** in behind, and that means behind their last man: on a break as soon as somebody is on, later on only when he runs there already. Whoever has just been sent away himself takes it on, and whoever stands well in front of their goal only gives it away for something better */
function slip(S: Sim, p: Pl): Chance | null {
  const t = p.team, d = S.dir[t], k = keen(S, p, 'slip'), { direct } = S.sty(t); if (k < ATTACK.BAR) return null; const fast = breaking(S, t), up = fast && open(S, p) > 0.2 ? upfield(S, p, direct) : null, q = up?.kind === 'through' ? up.to : behind(S, p, direct, fast);
  if (!q) return null; const r = S.runInto(p, q, 0.7), own = promise(S, t, p.x, p.z), gain = 1 - smooth(ATTACK.STANDS[0], ATTACK.STANDS[1], own) * smooth(0.15, 0, promise(S, t, r.x, r.z) - own); return r.m > ATTACK.SAFE && r.x * d > S.rules.line(t) + 1 ? { worth: k * gain * (1 - served(S, p)) * (S.slot[q.id]?.run || q.vx * d > 4 ? 0.95 : fast ? 0.75 : 0.4) * lerp(0.6, 1, side(S, t, r.x, r.z)), to: q, ...toward(p, q.x + d * 5, q.z), kick: 'through' } : null;
}
/** Somebody near and in front of him has his back free, and he himself has a man to get past. Right after they have won it high up it is what a pressing side looks for. Any other one plays it when somebody comes at him and the way is shut, and only to a man who stands free */
function wall(S: Sim, p: Pl): Chance | null {
  const t = p.team, d = S.dir[t], own = keen(S, p, 'wall'); if (F.HX - p.x * d < 18) return null; const way = aisle(S, p.x, p.z, p.x + d * ATTACK.ON, p.z, 1 - t); if (way > ATTACK.CLEAR) return null;
  const k = Math.max(own, ATTACK.SHUTS * pinch(S, p) * smooth(ATTACK.CLEAR, ATTACK.SHUT, way)); if (k < ATTACK.BAR) return null; let best: Pl | null = null, room = 1.8;
  for (const q of S.mates(t)) { const D = hypot(q.x - p.x, q.z - p.z), r = S.space(q.x, q.z, 1 - t); if (q !== p && q.idx && D > ATTACK.WALL[0] && D < ATTACK.WALL[1] && (q.x - p.x) * d > 1 && r > room && reaches(S, p, q, ATTACK.SAFE) && (own >= ATTACK.BAR || sound(S, p, q))) { room = r; best = q; } } return best && { worth: k * lerp(0.6, 0.85, smooth(1.8, 4, room)), to: best, ...toward(p, best.x, best.z) };
}
/** at the man who stands alone in front of him, and the gladder the more there is to win behind that one. A side that has just tried it thinks twice */
function duel(S: Sim, p: Pl): Chance | null {
  const k = keen(S, p, 'duel') * (1 - known(S, p.team)) * smooth(-12, 8, p.x * S.dir[p.team]); if (k < 0.3) return null; let who: Pl | null = null, m = ATTACK.SEES; for (const f of S.mates(1 - p.team)) { const l = hypot(f.x - p.x, f.z - p.z); if (f.idx && f.state === 'move' && l < m && (f.x - p.x) * S.dir[p.team] > 0.5) { m = l; who = f; } } return who && { worth: k * alone(S, p, who), to: who, ...toward(p, who.x, who.z) };
}
/** grass in front of him: at their goal, or a little to the side of that when there is more of it. Somebody who comes at him closes it sooner than he is through: then he lifts his head again while there is time */
function drive(S: Sim, p: Pl, near: number): Chance | null {
  if (near < ATTACK.ROOM || F.HX - p.x * S.dir[p.team] < 14 || pinch(S, p) > ATTACK.COMES) return null; const g = toward(p, S.goalX(p.team), 0); let best: Chance | null = null;
  for (const a of [0, 0.35, -0.35, 0.7, -0.7]) { const s = Math.sin(a), c = Math.cos(a), x = g.x * c - g.z * s, z = g.z * c + g.x * s, Z = p.z + z * ATTACK.STEPS, worth = Math.abs(Z) > F.HZ - 2 ? 0 : smooth(ATTACK.SHUT, ATTACK.CLEAR, aisle(S, p.x, p.z, p.x + x * ATTACK.STEPS, Z, 1 - p.team)) - Math.abs(a) * 0.2; if (worth > (best?.worth ?? 0)) best = { worth, to: null, x, z }; } return best;
}
/** the best of it, null = nothing is on: then he plays on as always. Into the grass he only runs when there is nothing better */
function consider(S: Sim, p: Pl, near: number): Idea | null {
  const M = mind(S); let best: Idea | null = null; const weigh = (kind: Kind, c: Chance | null) => { if (c && c.worth > (best?.worth ?? ATTACK.BAR)) best = { kick: 'pass', ...c, kind, by: p, at: S.now }; }, fresh = (kind: Kind) => (M.rest[kind] ?? -9) < S.now;
  weigh('back', back(S, p)); if (best) return best; weigh('shot', shot(S, p, near)); if (fresh('feed')) weigh('feed', feed(S, p)); if (fresh('slip')) weigh('slip', slip(S, p)); if (fresh('wall')) weigh('wall', wall(S, p)); if (fresh('duel')) weigh('duel', duel(S, p)); if (!best) weigh('drive', drive(S, p, near)); return best;
}
/** the ball into his run still gets there before anybody else, their keeper as well, and along the grass past whoever is right in front of the boot */
function arrives(S: Sim, by: Pl, to: Pl) { if (to.state !== 'move') return false; const r = S.runInto(by, to, 0.7); return r.m > 0.05 && !gathers(S, to, r) && (r.air || !blocked(S, by, r.x, r.z, turned(by, to, 1.5))); }
/** it is still on when the boot comes */
function holds(S: Sim, { kind, by, to, kick }: Idea, near: number) { return kind === 'shot' ? strike(S, by, near) > ATTACK.STAYS : !!to && !S.rules.beyond(to) && (kick === 'through' ? arrives(S, by, to) : reaches(S, by, to, ATTACK.STILL)); }
/** So long he shows it before the boot comes. Right in front of their goal he strikes the sooner the nearer somebody is to closing him down, their keeper as well. With nobody about and the ball on his wrong side he takes one more touch, he is turning to the goal meanwhile: whoever is quick gets there in that time */
function shows(S: Sim, { kind, by, x, z }: Idea, near: number) {
  if (kind === 'back') return 0; if (kind === 'feed' || kind === 'wall') return ATTACK.PLAYS; if (kind !== 'shot') return ATTACK.SHOWS;
  return lerp(ATTACK.SHOWS, ATTACK.PLAYS, closing(S, by) * inFront(S, by)) + (near > ATTACK.CLOSED && S.leftFoot(by, Math.atan2(x, z)) !== by.left ? ATTACK.SETS : 0);
}

// ------------------------------------------------------------------ what ai.ts asks
/** what he is up to, and `now` = the boot or the trick */
export type Venture = Readonly<Idea> & { now: boolean; /** he runs, otherwise he turns to it and shows it */ run: boolean };
/** Null = nothing of all this. `looks` = he has his head up in this very step: only then he thinks of something else */
export function venture(S: Sim, p: Pl, near: number, looks: boolean): Venture | null {
  if (!S.rival(p.team) || S.ease) return null; const M = mind(S); let I = M.idea; if (I && (I.by !== p || S.now - I.at > ATTACK.LASTS)) I = null; const runs = (k: Kind) => k === 'duel' || k === 'drive';
  if (looks && p.ownT > (M.wall?.to === p ? ATTACK.BACK : ATTACK.HAS) && (!I || runs(I.kind))) { const next = consider(S, p, near); I = I && next?.kind === I.kind ? { ...next, at: I.at } : next; }
  if (I?.kind === 'duel') I = { ...I, ...toward(p, I.to!.x, I.to!.z) }; const run = !!I && runs(I.kind), now = !!I && (run ? I.kind === 'duel' && near < ATTACK.AT : S.now - I.at >= shows(S, I, near)); if (I && now && !run && !holds(S, I, near)) I = null;
  if (looks) M.idea = I; return I && { ...I, now, run };
}
/** he has done it */
export function ventured(S: Sim, { kind, by, to }: Venture) { const M = mind(S); M.idea = null; M.rest[kind] = S.now + (REST[kind] ?? 0); M.wall = kind === 'wall' && to ? { from: by, to, at: S.now } : null; }
/** he has played a wall: past his man and on, until the other one has given it back. Never beyond their last line */
export function goesOn(S: Sim, p: Pl, plan: { x: number; z: number; run: boolean }) {
  const W = minds.get(S)?.wall, d = S.dir[p.team]; if (W?.from !== p || S.now - W.at > ATTACK.RETURN) return; plan.x = d * Math.min(p.x * d + ATTACK.ON, Math.max(S.rules.line(p.team) - 0.4, 0)); plan.z = clamp(p.z * 0.85, 2 - F.HZ, F.HZ - 2); plan.run = true;
}
