import { clamp, hypot, lerp, smooth } from '../core/math.ts';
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
 * who is free now, and when nobody is he plays on as always. With the way up the pitch open he takes that: the other wing is for when it is shut.
 * With nobody over there the man in the crowd still plays it inside to somebody who stands free, and when there is none he turns away from them with it, as long as there is grass behind him, and looks again.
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
  /** through the air over there: time for him to take it down before one of them is at him. With less he can only head it away, and to nobody. And a really long one, from here to there, metres, hangs so long that they all get across meanwhile: for that one it takes so much */ DOWN: 0.3, LONG: [26, 34], HANGS: 0.5,
  /** a ball into somebody's run out of the crowd, seconds in hand along the grass: with less it is a gamble, and a safe one back or beside him has as much in it */ INTO: 0.4,
  /** what the man behind has to see over there: from here on it is worth going back to him, and up to there he does it the gladder. And from where on that one plays it over there at all */ WORTH: [0.2, 0.6], LEAST: 0.35,
  /** and however plain it is, he does it no more often than this: the other times he looks for something else out there, and they never know */ OFTEN: 0.75,
  /** this far up the pitch he takes them on: a gamble forward costs him nothing there */ UP: 18,
  /** a gamble forward: from SAFE seconds in hand down to so many, and what that costs in the coin of bestPass() while there is a way round: without one he dares it as always */ HARDLY: 0.08, GAMBLE: 1.5,
  /** the ball has only just been won: everybody is on his way somewhere. And up to there a quick attack may still be on: whoever gets it next plays that on, and does not look for the way round because somebody else was shut in */ FRESH: 0.7, SETTLED: 6,
  /** after one of these his side tries something else first, and so long they know which side it has come from. Whoever gets it so soon after somebody was shut in has it from there */ REST: 7, KNOWS: 5, JUST: 2.5,
  /** whoever has just got it out of there runs on himself when so many metres in front of him are his before anybody else gets to them */ STRIDE: 6, /** so many metres further up at least, or a ball to him is none up the pitch */ GAINS: 6, /** what the other wing has to be worth to whoever gets it out of there: with time on the ball he waits until it is plainly on, with somebody at him LEAST will do. Metres to the nearest rival for the one and the other */ PLAIN: 0.5, CLOSE: [2.5, 7],
  /** so long he looks for the way round before he does with somebody inside, or turns away from them with the ball, seconds */ LOOKS: 0.4,
  /** Away from them with the ball: so many metres, this much grass on both sides of the way, and so many seconds before the first of those who are not behind him then, his turn counted. Nobody turns round with somebody as near as BODY. With a ball at his feet he needs that much longer than without one, and after so many seconds he goes on as always. Once for every time he has it */
  AWAY: 6, BODY: 1.7, CLEAR: 2.2, AHEAD_OF: 0.15, LADEN: 1.2, TURNS: 1.1,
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
/** he runs on himself: straight up the pitch, or away from the crowded side (`side`) with it. `near` = metres to the nearest rival, here and below */
function lane(S: Sim, p: Pl, near: number, side: number) {
  const foe = 1 - p.team, x = p.x + S.dir[p.team] * ROUND.STEPS; return [p.z, p.z - side * 7].some((z) => { const way = aisle(S, p.x, p.z, x, z, foe), wide = way > ROUND.OPEN; return (wide && near > ROUND.ALONE) || (way > ROUND.NARROW && first(S, foe, x, z, 0.6) > S.eta(p, x, z) + (wide ? -ROUND.SOONER : ROUND.SOONER)); });
}
/** The same for somebody who has just got it out of there, and all of it counted: he has to come round first, and with the ball at his feet he is slower. 1 = straight on, 2 = only slanting away from the crowd, 0 = they are there before him */
function stride(S: Sim, p: Pl, side: number) {
  const foe = 1 - p.team, x = p.x + S.dir[p.team] * ROUND.STRIDE, free = (z: number) => aisle(S, p.x, p.z, x, z, foe) > ROUND.OPEN && first(S, foe, x, z, 0.6) > ROUND.LADEN * S.eta(p, x, z) + turned(p, { x, z } as Pl, 0.5); return free(p.z) ? 1 : free(p.z - side * ROUND.STRIDE * 0.7) ? 2 : 0;
}
/** There is a way forward: his own, down the line or inside, or somebody in front of him gets it without a gamble */
function open(S: Sim, p: Pl, near: number) {
  const d = S.dir[p.team], foe = 1 - p.team; if (lane(S, p, near, Math.sign(p.z))) return true;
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
  const T: Turn = { by: p, side, from: w, up: p.x * d, at: S.now, way: 0 }; if (T.up < ROUND.UP && S.now - S.wonAt >= ROUND.SETTLED) note(traps, S, T); let to: Pl | null = null, bs = 0, will = 0, inside: Pl | null = null, is = 0;
  for (const q of S.mates(t)) {
    const g = S.ground(p.x, p.z, q.x, q.z), x = q.x + q.vx * g.t * 0.6, z = q.z + q.vz * g.t * 0.6 /* where the ball gets to him: a step behind him now and on his way up he is square to him by then, and on his way out to the wing he is in the crowd himself */, back = (p.x - x) * d, D = hypot(q.x - p.x, q.z - p.z); if (q === p || !q.idx || q.state !== 'move' || back < (w - z * side > ROUND.OVER ? ROUND.STEP : ROUND.OUT) || z * side > w - 3 || D < ROUND.NEAR || D > ROUND.BEHIND || hypot(q.x + d * F.HX, q.z) < ROUND.HOME) continue;
    const time = first(S, 1 - t, x, z, 1) - g.t; if (time < ROUND.TIME) continue; const m = inHand(S, p, q); if (m < ROUND.SURE) continue;
    const there = Object.create(S, { ball: { value: { ...S.ball, x: q.x, z: q.z } } }) as Sim, on = across(there, q, side)?.worth ?? 0, k = smooth(ROUND.WORTH[0], ROUND.WORTH[1], on), s = on + 0.3 * grass(S, q, side) + 0.8 * Math.min(time, 1.2) + 0.5 * Math.min(m, 0.6) - 0.015 * back; T.way = Math.max(T.way, k);      // what he would see with the ball at his feet
    if (k && s > bs) { bs = s; to = q; will = k; } else if (!k && s > is && S.space(x, z, 1 - t) > ROUND.ROOM) { is = s; inside = q; }
  }
  if ((!to && p.ownT < ROUND.LOOKS) || (last && S.now - last.at < ROUND.REST) || (near > 1.7 && (otherWing(S, p, near)?.worth ?? 0) > ROUND.STRAIGHT)) return null;
  const least = bar(S, p); if (least >= ROUND.OFTEN) T.way = 0;      // one of those other times: then a ball forward costs him no more than ever, or he would end up playing it back all the same
  if (least >= Math.min(ROUND.OFTEN, sees(S, p) * (to ? will : 1) * (0.7 + 0.5 * smooth(6, 2.5, near)))) return null;
  if (!to && !inside) { if (near > ROUND.BODY) turnsAway(S, p, side); return null; } note(turns, S, T); return to ?? inside;      // nobody over there: inside all the same, to somebody who has time with it. And nobody at all: then he takes it out of there himself
}
/** he has turned away from them with the ball: since when he has had it, when that was, and which way */
const aways = new WeakMap<Pl, { since: number; at: number; x: number; z: number }>();
/** nobody is on for him in there: back or inside, wherever there is grass and he gets to it before the first of them */
function turnsAway(S: Sim, p: Pl, side: number) {
  const since = S.now - p.ownT, was = aways.get(p), d = S.dir[p.team], foe = 1 - p.team; if (was && Math.abs(was.since - since) < 0.05) return; let best = 0;
  for (const [u, w] of [[-1, 0], [-0.9, 0.44], [-0.7, 0.71], [-0.37, 0.93], [-0.9, -0.44]]) {
    const ux = u * d, uz = -w * side, x = p.x + ux * ROUND.AWAY, z = p.z + uz * ROUND.AWAY, way = aisle(S, p.x, p.z, x, z, foe); if (way < ROUND.CLEAR || Math.abs(z) > F.HZ - 2 || hypot(x + d * F.HX, z) < ROUND.HOME) continue;
    let there = 9; for (const f of S.ps) if (f.team === foe && f.idx && !f.off && f.state !== 'down' && (f.x - p.x) * ux + (f.z - p.z) * uz > 0) there = Math.min(there, S.eta(f, x, z, 0.6));      // whoever he leaves behind him only has his back
    const spare = there - ROUND.LADEN * S.eta(p, x, z) - turned(p, { x, z } as Pl, 0.5), s = spare > ROUND.AHEAD_OF ? Math.min(spare, 1) + 0.15 * Math.min(way, 5) + 0.3 * w : 0; if (s > best) { best = s; aways.set(p, { since, at: S.now, x: ux, z: uz }); }
  }
}
/** he is on his way out of there with the ball at his feet: which way. Null = he runs as always. It is over when one of them stands in it */
export function away(S: Sim, p: Pl): [number, number] | null {
  const A = aways.get(p); return A && Math.abs(A.since - (S.now - p.ownT)) < 0.05 && S.now - A.at < ROUND.TURNS && aisle(S, p.x, p.z, p.x + A.x * 3, p.z + A.z * 3, 1 - p.team) > 1.2 ? [A.x, A.z] : null;
}
/** somebody further up who is not in that crowd: the ball gets to his feet without a gamble, and he has grass around him when it does. The further up the better */
function forward(S: Sim, p: Pl, side: number): Pl | null {
  const b = S.ball, d = S.dir[p.team], foe = 1 - p.team; let best: Pl | null = null, bs = 0; for (const q of S.mates(p.team)) {
    if (q === p || !q.idx || q.state !== 'move' || q.z * side > ROUND.MIDDLE || (q.x - p.x) * d < ROUND.GAINS || hypot(q.x - p.x, q.z - p.z) > ROUND.AHEAD || S.rules.beyond(q)) continue; const t = S.ground(b.x, b.z, q.x, q.z).t, x = q.x + q.vx * t * 0.6, z = q.z + q.vz * t * 0.6;
    if (S.space(x, z, foe) <= ROUND.ROOM || first(S, foe, x, z, 0.8) - t < ROUND.TIME) continue; const m = inHand(S, p, q), s = m > ROUND.SAFE ? Math.min(m, 0.6) + 0.04 * (x - p.x) * d : 0; if (s > bs) { bs = s; best = q; }
  }
  return best;
}
/** Out of there with it: up the pitch to somebody who is on, otherwise to whoever is free towards the open side. Null = the way up the pitch is his own, nobody is on, or he has time to wait until somebody plainly is. There are no dice in it: with a throw at every look he would do it sooner or later, however little it is worth */
export function onward(S: Sim, p: Pl, near: number): { to: Pl; kind: 'lob' | 'pass' } | null {
  const T = relay(S, p); if (!T || stride(S, p, T.side)) return null; const up = forward(S, p, T.side); if (up) return { to: up, kind: 'pass' };
  const on = across(S, p, T.side, ROUND.DOWN); return on && on.worth > lerp(ROUND.LEAST, ROUND.PLAIN, smooth(ROUND.CLOSE[0], ROUND.CLOSE[1], near)) ? on : null;
}
/** seconds `q` has to have on the other wing before a ball over there is more than a clearance: none for a short one, see LONG */
const hangs = (S: Sim, q: Pl) => ROUND.HANGS * smooth(ROUND.LONG[0], ROUND.LONG[1], hypot(q.x - S.ball.x, q.z - S.ball.z));
/** Really shut in, in a crowd out there or with a ball that has just come out of one (`T`), and seen the way outlet() sees it: nobody in front of him shows himself and his own way up the pitch is shut. Never on a quick attack: that one is played on */
const shut = (S: Sim, p: Pl, near: number, T: Turn | null) => p.ownT >= ROUND.HAS && S.now - S.wonAt >= ROUND.SETTLED && (!!T || caught(S, p)) && !shown(S, p) && !open(S, p, near);
/** Nobody sends it all the way across (`over`) when he has the grass up the pitch to himself, out on the wing or with a ball that has just come out of there. Nor when he is shut in and the one over there has no time to take it down. KOLAY and a side somebody plays for never ask */
export function runsOn(S: Sim, p: Pl, near: number, over: { to: Pl; hand: number } | null = null) {
  if (!sees(S, p)) return false; const T = relay(S, p); if (over && over.hand < hangs(S, over.to) && shut(S, p, near, T)) return true;
  return T ? stride(S, p, T.side) > 0 : Math.abs(p.z) >= ROUND.WIDE && lane(S, p, near, Math.sign(p.z));
}
/** A ball into somebody's run that is none of his business while he is shut in. In a crowd: along the grass with hardly anything in hand, they all stand between him and the place it is meant for.
 *  And to whoever has just got it out of there it is one over their heads from the middle of the pitch: they have all turned round by then, and it hardly ever arrives */
function hasty(S: Sim, p: Pl, q: Pl, T: Turn | null) {
  if ((T && Math.abs(p.z) >= ROUND.WIDE) || !shut(S, p, S.space(p.x, p.z, 1 - p.team), T)) return false;
  const r = S.runInto(p, q, 0.7); return T ? r.air : !r.air && r.m - turned(p, q, 1.5) < ROUND.INTO;
}
/** What a pass to him is worth less, in the coin of bestPass(): when it goes back to where the ball has just come from, and when it is a gamble forward, on the way round or out of there while somebody behind him sees one. `into` = it is meant for his run, and then only the gamble counts */
export function returns(S: Sim, p: Pl, q: Pl, into = false) {
  const T = relay(S, p); if (into) return sees(S, p) && hasty(S, p, q, T) ? -ROUND.GAMBLE : 0;
  const J = traps.get(S)?.[p.team], wary = T ? 1 : J?.by === p && J.at === S.now ? J.way : 0, risk = wary && (q.x - p.x) * S.dir[p.team] > 0 ? wary * ROUND.GAMBLE * smooth(ROUND.SAFE, ROUND.HARDLY, inHand(S, p, q)) : 0; return T ? -risk - ROUND.RETURN * smooth(2, 10, q.z * T.side) - (q === T.by ? ROUND.AGAIN : 0) : -risk;
}
/** on the way round he takes it away from there while he looks, as far as there is grass: -1..1 across the pitch, 0 = he runs as always, and so he does with the way up the pitch open. `runs` = that is his, and he takes it before they have closed it */
export function opens(S: Sim, p: Pl): { side: number; runs: boolean } { const T = relay(S, p), k = T ? stride(S, p, T.side) : 0; return { side: !T || k === 1 ? 0 : -T.side * (k ? 0.8 : grass(S, p, T.side)), runs: k > 0 }; }
