import { clamp, hypot, smooth } from '../core/math.ts';
import { blocked, first, otherWing, reads, turned } from './choices.ts';
import { F } from './field.ts';
import { need } from './rally.ts';
import { aisle } from './runs.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * The way round for a side of the computer that is shut in on one wing: back to somebody who stands free, and from him to where nobody is. Every one of them decides for himself and with his own eyes. The man out there
 * only turns back for it when the other one would have somewhere to go with it, and the gladder the more that is. Only to get rid of the ball he does not need this: when they are at him relief() in choices.ts finds somebody.
 * While there is a way round he thinks twice about a ball forward that they are as likely to get. Whoever has it then is told nothing but which side the ball has come from, whatever it has been played back for: he looks at
 * who is free now, and when nobody is he plays on as always.
 * On KOLAY nobody sees any of this, a side somebody plays for is left alone, and nobody runs or passes any better for it. Metres and seconds.
 */
const ROUND = {
  /** out on the wing: so far from the middle, not in front of their own goal, and not where a ball into the middle is the better idea */ WIDE: 11, DEEP: -30, HIGH: 22,
  /** he has it at his feet for so long before he turns round with it, seconds */ HAS: 0.25,
  /** so many of them on his side of the pitch, this near to him, are a crowd, and one of them stands this near in front of him, not only behind his back */ CROWD: 5, ACROSS: 17, ALONG: 17, FACES: 6, LEVEL: -1.5,
  /** a team-mate in front of him is on: seconds in hand, metres of grass round him, and no further away than this */ SAFE: 0.25, ROOM: 2.6, AHEAD: 24,
  /** so many metres he runs himself: on a way so wide unless they are there this much sooner, always when nobody is this near to him, and on a narrower one only when he is there that much sooner */ STEPS: 9, OPEN: 3, SOONER: 0.2, ALONE: 5, NARROW: 2,
  /** the other wing is worth that much from where he is: then he plays it straight over there or not at all */ STRAIGHT: 0.25,
  /** the man behind: seconds in hand on the way to him, how much later than the ball the first of them is there, how near and how far off he is, and never this near to their own goal */ SURE: 0.12, TIME: 0.05, NEAR: 5, BEHIND: 24, HOME: 20,
  /** at least so far behind him: whoever stands beside him stands in the same crowd. For somebody well inside, OVER metres from him, a step is enough, but never square: whoever picks that one off is away */ OUT: 4, STEP: 1,
  /** along the grass to the open side: at least so far across, to somebody out of the crowd, no further than this, and not far back again */ OVER: 10, MIDDLE: 5, FAR: 32, BACK: -6, /** with nobody free out there the grass alone is worth this much: by the time he has carried it over they are there */ CARRY: 0.4,
  /** through the air over there: time for him to take it down before one of them is at him. With less he can only head it away, and to nobody */ DOWN: 0.3,
  /** what the man behind has to see over there: from here on it is worth going back to him, and up to there he does it the gladder. And from where on that one plays it over there at all */ WORTH: [0.2, 0.6], LEAST: 0.2,
  /** and however plain it is, he does it no more often than this: the other times he looks for something else out there, and they never know */ OFTEN: 0.75,
  /** this far up the pitch he takes them on: a gamble forward costs him nothing there */ UP: 18,
  /** a gamble forward: from SAFE seconds in hand down to so many, and what that costs in the coin of bestPass() while there is a way round: without one he dares it as always */ HARDLY: 0.08, GAMBLE: 1.5,
  /** the ball has only just been won: everybody is on his way somewhere. And up to there a quick attack may still be on: whoever gets it next plays that on, and does not look for the way round because somebody else was shut in */ FRESH: 0.7, SETTLED: 6,
  /** after one of these his side tries something else first, and so long they know which side it has come from. Whoever gets it so soon after somebody was shut in has it from there */ REST: 7, KNOWS: 5, JUST: 2.5,
  /** what it costs to play it back into the crowd, and more to the man who has just got out of it, in the coin of bestPass() */ RETURN: 1.6, AGAIN: 0.8,
};
/** somebody in a crowd: who, on which wing, how far out, how far up the pitch, and when */
interface Turn { by: Pl; side: number; from: number; up: number; at: number; /** 0..1: there is a way round, somebody behind him sees it */ way: number }
type Turns = WeakMap<Sim, [Turn?, Turn?]>;
/** `turns` = the last ball a side has played back out of there, `traps` = the last look of somebody shut in who has seen nobody free in front of him */
const turns: Turns = new WeakMap(), traps: Turns = new WeakMap(), note = (M: Turns, S: Sim, T: Turn) => { const both = M.get(S) ?? []; both[T.by.team] = T; M.set(S, both); };
/** How ready he has to be for it before he turns back, 0..1, once for every time he has the ball. He looks up several times a second: a new throw of the dice with every look would make sure of what is only likely */
const moods = new WeakMap<Pl, { since: number; bar: number }>();
function bar(S: Sim, p: Pl) { const since = S.now - p.ownT; let M = moods.get(p); if (!M || Math.abs(M.since - since) > 0.05) moods.set(p, (M = { since, bar: S.rng.next() })); return M.bar; }
/** he has it on the way round: it has just come out of there, nobody has taken it off them in between, and it is not on the other wing yet */
function relay(S: Sim, p: Pl): Turn | null {
  const out = (T: Turn) => p.z * T.side < T.from - 3, J = traps.get(S)?.[p.team]; let T = turns.get(S)?.[p.team];
  if (J && J.at > (T?.at ?? -1) && J.by !== p && S.ball.owner === p && S.now - J.at < ROUND.JUST && p.x * S.dir[p.team] < J.up && out(J)) note(turns, S, (T = J));      // whatever it was played back for
  return T && S.now - T.at <= ROUND.KNOWS && S.wonAt <= T.at && out(T) && p.z * T.side > -ROUND.WIDE ? T : null;
}
/** how well he reads it, 0..1: the level, and less while they play it direct and when time runs out */
const sees = (S: Sim, p: Pl) => (S.manned(p.team) ? 0 : (reads(S, p.team) * (1 - S.ease) * (1 - 0.5 * Math.max(0, need(S, p.team)))) / Math.max(1, S.sty(p.team).direct));
/** seconds in hand of a pass along the grass, his turn counted: before he has come round they have seen it. None at all when somebody is right in front of the boot */
function inHand(S: Sim, p: Pl, q: Pl) { const b = S.ball, g = S.ground(b.x, b.z, q.x, q.z), x = q.x + q.vx * g.t * 0.6, z = q.z + q.vz * g.t * 0.6, turn = turned(p, q, 1.5); return blocked(S, p, x, z, turn) ? 0 : S.cut(b.x, b.z, x, z, g.v, 1 - p.team, 0.2 - turn); }

/** most of them have come over to him, and one of them faces him */
function crowded(S: Sim, p: Pl) {
  const side = Math.sign(p.z), edge = Math.abs(p.z) - ROUND.ACROSS, d = S.dir[p.team]; let n = 0, faced = false;
  for (const f of S.ps) { const x = f.x - p.x; if (f.team === p.team || !f.idx || f.off || f.state === 'down' || f.z * side <= edge || Math.abs(x) >= ROUND.ALONG) continue; n++; faced ||= x * d > ROUND.LEVEL && hypot(x, f.z - p.z) < ROUND.FACES; } return faced && n >= ROUND.CROWD;
}
/** There is a way forward: he runs on himself, down the line or inside, or somebody in front of him gets it without a gamble. `near` = metres to the nearest rival */
function open(S: Sim, p: Pl, near: number) {
  const d = S.dir[p.team], foe = 1 - p.team, x = p.x + d * ROUND.STEPS;
  for (const z of [p.z, p.z - Math.sign(p.z) * 7]) { const way = aisle(S, p.x, p.z, x, z, foe), wide = way > ROUND.OPEN; if ((wide && near > ROUND.ALONE) || (way > ROUND.NARROW && first(S, foe, x, z, 0.6) > S.eta(p, x, z) + (wide ? -ROUND.SOONER : ROUND.SOONER))) return true; }
  return S.mates(p.team).some((q) => {
    if (q === p || !q.idx || q.state !== 'move' || (q.x - p.x) * d <= 3 || hypot(q.x - p.x, q.z - p.z) >= ROUND.AHEAD || S.rules.beyond(q) || S.space(q.x, q.z, foe) <= ROUND.ROOM) return false;
    const m = inHand(S, p, q); return m > ROUND.SAFE || (m > 0 && aisle(S, p.x, p.z, q.x, q.z, foe) > ROUND.OPEN);      // his man stands behind him and nobody in between: he has it first, that is enough
  });
}
/** somebody in front of him shows himself all the same, as anybody in the stands sees it: grass round him and nobody in between. He may be too late for the ball, but to him he does not turn his back */
function shown(S: Sim, p: Pl) {
  const d = S.dir[p.team], foe = 1 - p.team; return S.mates(p.team).some((q) => q !== p && q.idx > 0 && q.state === 'move' && (q.x - p.x) * d > 3 && hypot(q.x - p.x, q.z - p.z) < ROUND.AHEAD && !S.rules.beyond(q) && S.space(q.x, q.z, foe) > 2.4 && aisle(S, p.x, p.z, q.x, q.z, foe) > 1.7);
}
/** 0..1: nobody stands in his way when he takes it across the pitch himself. `side` = the crowded one, here and below */
const grass = (S: Sim, p: Pl, side: number) => smooth(2, 5, aisle(S, p.x, p.z, p.x + S.dir[p.team] * 3, p.z - side * 11, 1 - p.team));
/** 0..1: a man in the middle is only a station. He has somewhere to go with it when one of his own stands free out there and nobody in between, and less than half as much when he has to take it there himself */
function leads(S: Sim, q: Pl, side: number) {
  if (q.z * side < -ROUND.WIDE) return 1; const d = S.dir[q.team], foe = 1 - q.team; let k = ROUND.CARRY * grass(S, q, side);
  for (const m of S.mates(q.team)) if (m !== q && m.idx && m.state === 'move' && m.z * side < -ROUND.WIDE && (m.x - q.x) * d > ROUND.BACK && !S.rules.beyond(m)) k = Math.max(k, smooth(2.5, 6, S.space(m.x, m.z, foe)) * smooth(1, 3, aisle(S, q.x, q.z, m.x, m.z, foe)));
  return k;
}
/** Somebody towards the open side for a man who has the ball where he stands, and what it is worth, about 1 when it is plainly the right thing: through the air to the other wing, or along the grass to whoever is on the way there. `down` = seconds the one over there has to have for a ball out of the air */
function across(S: Sim, p: Pl, side: number, down = 0) {
  const d = S.dir[p.team], foe = 1 - p.team, far = otherWing(S, p, S.space(p.x, p.z, foe)); let best: { to: Pl; kind: 'lob' | 'pass'; worth: number } | null = far && far.to.z * side < 0 && far.hand >= down ? { to: far.to, kind: 'lob', worth: far.worth } : null;
  for (const q of S.mates(p.team)) {
    if (q === p || !q.idx || q.state !== 'move' || (p.z - q.z) * side < ROUND.OVER || q.z * side > ROUND.MIDDLE || (q.x - p.x) * d < ROUND.BACK || hypot(q.x - p.x, q.z - p.z) > ROUND.FAR || S.rules.beyond(q)) continue;
    const safe = smooth(0.05, 0.45, inHand(S, p, q)) * smooth(3, 7, S.space(q.x, q.z, foe)), worth = safe && safe * (0.8 * leads(S, q, side) + 0.012 * clamp((q.x - p.x) * d, -8, 15)); if (worth > (best?.worth ?? 0.1)) best = { to: q, kind: 'pass', worth };
  }
  return best;
}
/** he has it out on the wing in the middle of a crowd. Whether there is a way out of it all the same is up to `open` */
function caught(S: Sim, p: Pl) {
  const u = p.x * S.dir[p.team]; return S.ball.owner === p && Math.abs(p.z) >= ROUND.WIDE && u >= ROUND.DEEP && u <= ROUND.HIGH && S.now - S.wonAt >= ROUND.FRESH && sees(S, p) > 0 && crowded(S, p);
}

/** Shut in out there: the free man behind him to play it back to, null = he does something else. As long as somebody in front of him shows himself he is not, and then nothing of all this is thought of. `near` = metres to the nearest rival, the closer the sooner */
export function outlet(S: Sim, p: Pl, near: number): Pl | null {
  const t = p.team, d = S.dir[t], w = Math.abs(p.z), side = Math.sign(p.z), last = turns.get(S)?.[t]; if (p.ownT < ROUND.HAS || !caught(S, p) || shown(S, p) || open(S, p, near)) return null;
  const T: Turn = { by: p, side, from: w, up: p.x * d, at: S.now, way: 0 }; if (T.up < ROUND.UP && S.now - S.wonAt >= ROUND.SETTLED) note(traps, S, T); let to: Pl | null = null, bs = 0, will = 0;
  for (const q of S.mates(t)) {
    const g = S.ground(p.x, p.z, q.x, q.z), x = q.x + q.vx * g.t * 0.6, z = q.z + q.vz * g.t * 0.6 /* where the ball gets to him: a step behind him now and on his way up he is square to him by then, and on his way out to the wing he is in the crowd himself */, back = (p.x - x) * d, D = hypot(q.x - p.x, q.z - p.z); if (q === p || !q.idx || q.state !== 'move' || back < (w - z * side > ROUND.OVER ? ROUND.STEP : ROUND.OUT) || z * side > w - 3 || D < ROUND.NEAR || D > ROUND.BEHIND || hypot(q.x + d * F.HX, q.z) < ROUND.HOME) continue;
    const time = first(S, 1 - t, x, z, 1) - g.t; if (time < ROUND.TIME) continue; const m = inHand(S, p, q); if (m < ROUND.SURE) continue;
    const there = Object.create(S, { ball: { value: { ...S.ball, x: q.x, z: q.z } } }) as Sim, on = across(there, q, side)?.worth ?? 0, k = smooth(ROUND.WORTH[0], ROUND.WORTH[1], on); if (!k) continue; T.way = Math.max(T.way, k);      // what he would see with the ball at his feet
    const s = on + 0.3 * grass(S, q, side) + 0.8 * Math.min(time, 1.2) + 0.5 * Math.min(m, 0.6) - 0.015 * back; if (s > bs) { bs = s; to = q; will = k; }
  }
  if (!to || (last && S.now - last.at < ROUND.REST) || (near > 1.7 && (otherWing(S, p, near)?.worth ?? 0) > ROUND.STRAIGHT)) return null;
  const least = bar(S, p); if (least >= ROUND.OFTEN) T.way = 0;      // one of those other times: then a ball forward costs him no more than ever, or he would end up playing it back all the same
  if (least >= Math.min(ROUND.OFTEN, sees(S, p) * will * (0.7 + 0.5 * smooth(6, 2.5, near)))) return null; note(turns, S, T); return to;
}
/** On the way round: whoever is free towards the open side now that he has it. Null = nobody is, or he does something else */
export function onward(S: Sim, p: Pl) { const T = relay(S, p), on = T && across(S, p, T.side, ROUND.DOWN); return on && on.worth > ROUND.LEAST && S.rng.chance(1.4 * on.worth) ? on : null; }
/** What a pass to him is worth less, in the coin of bestPass(): when it goes back to where the ball has just come from, and when it is a gamble forward, on the way round or out of there while somebody behind him sees one */
export function returns(S: Sim, p: Pl, q: Pl) {
  const T = relay(S, p), J = traps.get(S)?.[p.team], wary = T ? 1 : J?.by === p && J.at === S.now ? J.way : 0, risk = wary && (q.x - p.x) * S.dir[p.team] > 0 ? wary * ROUND.GAMBLE * smooth(ROUND.SAFE, ROUND.HARDLY, inHand(S, p, q)) : 0; return T ? -risk - ROUND.RETURN * smooth(2, 10, q.z * T.side) - (q === T.by ? ROUND.AGAIN : 0) : -risk;
}
/** on the way round he takes it away from there while he looks, as far as there is grass: -1..1 across the pitch, 0 = he runs as always */
export function opens(S: Sim, p: Pl) { const T = relay(S, p); return T ? -T.side * grass(S, p, T.side) : 0; }
