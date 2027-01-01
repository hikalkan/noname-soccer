import { clamp, clamp01, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import type { Control } from './control.ts';
import { F } from './field.ts';
import { Hand, press, shown } from './intent.ts';
import { hypot } from './metric.ts';
import type { Sim } from './sim.ts';
import { ahead, bearing, BODY, HEEL, type Nod } from './strike.ts';
import type { Pl, Route } from './types.ts';

/**
 * What a person says with a pass button. The arrows give the direction, the time he holds the button gives the weight: a tap is for the nearest
 * man who makes sense that way, a longer press for one further along the same line, and it is struck harder and sent further in front of him.
 * The computer's own passes do not come through here (ai.ts). Metres, metres per second, radians.
 */
export type Mode = 'pass' | 'through' | 'lob';
export const PASS = {
  /** a shorter press is a tap, whatever the bar says */ TAP: 0.2,
  /** how far away the man is whom a tap and a full bar are meant for */ REACH: { pass: [10, 31], through: [10, 29], lob: [14, 40] } as Record<Mode, readonly [number, number]>,
  /** with an arrow in open play a tap on the lob button asks for somebody as near as a tap on the pass button does. From this weight on it is the long ball REACH says */ SCOOP: 0.2,
  /** seconds he runs on until a short chip comes down, and how near that is to the one who plays it when it begins to be, and is, no pass any more: straight up and on to his own feet */ FALL: 0.7, FEET: [4, 2] as const,
  /** pace that is left when it gets to him */ SOFT: 10.8, FIRM: 15.5,
  /** no faster forward off the foot, however far he is and whoever stands in between: a tap rolls out on its way to somebody a long way off, lifted over a leg it hangs longer or comes down in front of him */ LIGHT: 17, HARD: 25, /** a run-up at a dead ball gives it that much more */ RUN_UP: 6,
  /** nobody there: how far into the open it goes */ OPEN: [9, 30] as const,
  /** further off the arrow than this he is not meant; when there is nobody at all, up to so much */ CONE: 1.2, WIDE: 2.3,
  /** what it costs to be off the arrow: a key further is dearer than any distance and any rival. Without an arrow, off the way he looks */ AIM: 14, GAZE: 2.25,
  /** that much is not off at all: keys know eight ways and each means all of its share, a stick points at somebody */ KEY: 0.3, STICK: 0.2,
  /** what a way costs that is closed, after a tap and for somebody who holds the button and so dares more */ RISK: 1.5, DARE: 0.8,
  /** as long as the arrow has not changed: so far the ringed man may run off it, and so much more firmly he keeps the ring from somebody who is not further away */ DRIFT: 0.35, HOLD: 0.15, /** `keep` from here on: the boot asks, not the ring */ BOOT: 0.5,
  /** the bar only ever grows: once it asks for more than the way to the ringed man, somebody clearly further away gets the ring that much sooner */ PAST: 0.15,
  /** from this weight on a ground pass goes into the way of a man who is on his way forward */ LEAD: 0.3,
  /** a chip passes a man in its way that high; longer than this it does not hang in the air */ CLEAR: 2.2, HANG: 1.5,
  /** nearer than this there is no pass: he would be on the ball before it has rolled */ CLOSE: 1.8,
};
/**
 * Two people on one side, in open play: the man the other one plays. The two of them look for each other, so with the arrow on him a tap is for him however near he is. A longer press asks for somebody
 * further on as ever, and off the arrow or offside he is a man like any other.
 */
const MATE = {
  /** half as wide as he is: near by, an arrow at his shoulder is an arrow at him */ BODY: 0.2,
  /** what it is worth that it is him, and over how much of an angle that fades on either side of what still counts as on the arrow */ WORTH: 0.6, FADE: 0.1,
  /** from this weight on it begins to be a longer press, and then it is one */ LONGER: [0.1, 0.4] as const,
  /** m/s at which it comes up to him when he is no further off than NEAR; from FAR on it is a pass like any other */ SOFT: 6.5, NEAR: 3, FAR: 9, /** m/s: from here on he is on the run */ RUNS: 3,
};
/**
 * The other half of a one-two: the man who has just played it to p and runs on for the return, see `on` in runs.ts. He does not stand where he was a moment ago, so an arrow at him as he is seen is an arrow at him,
 * and so is one at the grass he runs into when nobody else is meant by it. It is no more than that: the arrow on somebody else is for somebody else. Metres, seconds.
 */
export const WALL = {
  /** what it is worth that it is him, and what it costs when the arrow only shows where he will be, so many seconds ahead. That is for somebody else who is on the arrow: with nobody there it costs ALONE, and below 0 it even speaks for him, the grass he runs into can only mean him */ WORTH: 0.35, LATER: 0.3, ALONE: -0.1, AHEAD: [0.6, 1] as const,
  /** What is left of that when the arrow is on somebody else as well: he runs across an arrow that was never for him, and it must not turn to him for it. The other one only counts when this press reaches him, that is when direction and distance cost him no more than REACHED.
   *  And a tap is for the nearer of two: somebody further away than the man who has come for the return takes nothing from him, as long as the arrow is on that man where he is seen and not only where his run takes him */ SHARED: 0.2, REACHED: 0.6,
  /** Eight keys share out the whole circle, so each of them means 22.5 degrees to either side and not only KEY of it. With nobody else meant he is on the arrow up to there, and it does not matter which way he runs off it */ EDGE: 0.1,
  /** The same for an arrow on the grass in front of him, as long as he is seen no further off it than NEXT, half a key beyond his own: whoever stands on it FARTHER times as far away as he is was not meant by a tap. Nearer than that the one who stands there keeps all of it */ FARTHER: 1.25, NEXT: 0.6,
  /** up to this weight the ring stays on him while the button is down and the arrow on him: a tap is over before anybody could answer to another ring */ TAP: 0,
  /** a tap is laid into his way up to so far in front of him: where he and the ball get to together */ INTO: 9,
  /** With fewer seconds in hand over the rivals than this the boot looks for a better way, see `wall`: so many metres to either side of his run, past a rival on one side of him or the other, and then firmer, with so much pace left when it gets there. It stays a tap: no faster off the foot than LIGHT */ SURE: 0.35, SIDES: [0, 1.3, -1.3, 2.6, -2.6], FIRM: 13.5,
};
/** he runs on for the return, and p is the one who can play it */
const returning = (S: Sim, p: Pl, q: Pl) => { const r = S.slot[q.id]?.run; return r?.way === 'on' && r.by === p && !S.rules.beyond(q); };
/** 0 = a tap .. 1 = the bar is full */
export const weight = (charge: number) => clamp01((charge - PASS.TAP) / (1 - PASS.TAP));
/** the distance a press asks for: every further bit of the bar adds the same share of it */
export const distance = (mode: Mode, k: number) => { const [near, far] = PASS.REACH[mode]; return near * Math.pow(far / near, k); };
export const arrival = (k: number) => lerp(PASS.SOFT, PASS.FIRM, k);
export const fastest = (k: number) => lerp(PASS.LIGHT, PASS.HARD, k);
/** how far in front of a runner a through ball of this weight is meant to come down or be met */
export const lead = (k: number) => lerp(4.5, 12, k);

/** as hard as this man strikes a pass, along the turf or lifted: what the bar says, below 0 = the computer, which has none. The run-up at a dead ball gives it more */
export function boot(S: Sim, p: Pl, k: number) { const s = S.set; return (k < 0 ? PASS.HARD : fastest(k)) + (s?.taker === p && s.kind !== 'kickoff' && s.kind !== 'drop' ? PASS.RUN_UP : 0); }

/** Over their legs is not over their heads: a chip as high as whoever stands in the line makes it, if it can be done at all */
function over(S: Sim, p: Pl, q: Pl, r: Route, most: number): Route {
  const b = S.ball, D = hypot(r.x - b.x, r.z - b.z) || 1, L = S.carry(D, r.t, most).d, dx = ((r.x - b.x) * L) / D, dz = ((r.z - b.z) * L) / D; let T = r.t;
  for (const f of S.mates(1 - p.team)) { if (f.state === 'down') continue; const u = ((f.x - b.x) * dx + (f.z - b.z) * dz) / (L * L); if (u > 0.04 && u < 0.9 && Math.abs((f.x - b.x) * dz - (f.z - b.z) * dx) / L < 1.1) T = Math.max(T, Math.sqrt(PASS.CLEAR / (5.75 * u * (1 - u)))); }      // 5.75 = half of G
  return T === r.t ? r : T > PASS.HANG ? { ...r, m: Math.min(r.m, -0.4) } : S.chip(q, T, 0.2, most);
}
/** the man the other person on this side plays; null = there is nobody, or p takes a restart */
const partner = (S: Sim, p: Pl): Pl | null => (S.set?.taker === p ? null : S.who(p)?.mate?.man ?? null);
/** Pace that is left when it gets to the partner, `D` metres away: a short one is laid into his way and not fired at his shins, but it keeps up with him when he runs across or away. The longer the press the less of that */
function gentle(S: Sim, q: Pl, D: number, k: number) {
  const b = S.ball, x = (q.x - b.x) / (D || 1), z = (q.z - b.z) / (D || 1), away = Math.max(0, q.vx * x + q.vz * z), across = q.vx * z - q.vz * x, firm = arrival(k); return lerp(firm, Math.min(firm, hypot(MATE.SOFT + away, across)), smooth(MATE.FAR, MATE.NEAR, D) * (1 - k));
}
/** A short pass to the partner while he runs across or away from the ball: to where his run takes him, so that he keeps his stride instead of checking back for it. Null when he stands, comes to meet it, or a rival would get to it */
function stride(S: Sim, q: Pl, arrive: number, most: number): Route | null {
  const b = S.ball, v = hypot(q.vx, q.vz), along = q.vx * (q.x - b.x) + q.vz * (q.z - b.z); if (v < MATE.RUNS || along < -0.5 * v * hypot(q.x - b.x, q.z - b.z)) return null;
  let x = q.x, z = q.z, g = S.ground(b.x, b.z, x, z, arrive, most); for (let i = 0; i < 4; i++) { x = clamp(q.x + q.vx * g.t, -F.HX + 1, F.HX - 1); z = clamp(q.z + q.vz * g.t, -F.HZ + 0.8, F.HZ - 0.8); g = S.ground(b.x, b.z, x, z, arrive, most); }
  const m = S.cut(b.x, b.z, x, z, g.v, 1 - q.team); return m > 0.15 ? { x, z, t: g.t, v: g.v, air: false, m, into: true } : null;
}
/** A tap for the man who runs on after his own pass: as far along his way as he still is before the ball, so that he does not check back for it. With less than `sure` seconds in hand there he looks for another way to him: on either side of his run, a little shorter, in the end firmer.
 *  The first one that is sure, or the one with the most in hand; he is at each of them before the ball. Null when he has not set off yet, or a rival would get to all of them */
function wall(S: Sim, p: Pl, q: Pl, arrive: number, most: number, sure: number): Route | null {
  const s = S.slot[q.id]; if (!s || !returning(S, p, q) || q.vx * S.dir[p.team] < MATE.RUNS) return null; const b = S.ball, foe = 1 - q.team, dx = s.x - q.x, dz = s.z - q.z, l = hypot(dx, dz);
  const at = (L: number, w: number, pace: number): Route => { const x = q.x + (dx * L - dz * w) / l, z = q.z + (dz * L + dx * w) / l, g = S.ground(b.x, b.z, x, z, pace, most); return { x, z, t: g.t, v: g.v, air: false, m: 0, into: true }; };
  const first = (r: Route) => S.eta(q, r.x, r.z, 0.4) <= r.t, spare = (r: Route) => (r.m = Math.min(S.cut(b.x, b.z, r.x, r.z, r.v, foe), S.soonest(foe, r.x, r.z, 0.5) + 0.2 - r.t));
  let r: Route | null = null, end = 0; for (let L = 2; L <= Math.min(l, WALL.INTO); L++) { const o = at(L, 0, arrive); if (!first(o)) break; r = o; end = L; } if (!r) return null;
  if (spare(r) < sure) for (const pace of [arrive, Math.max(arrive, WALL.FIRM)]) for (let L = end; L >= Math.max(2, end / 2) /* for less than half of it he would have to stop */; L--) for (const w of WALL.SIDES) {
    const o = at(L, w, pace); if (Math.abs(o.x) > F.HX - 1 || Math.abs(o.z) > F.HZ - 1 || !first(o) || spare(o) <= r.m) continue; r = o; if (r.m >= sure) return r;
  }
  return r.m > 0.15 ? r : null;
}
/** The way it takes to him, and what it is worth: both the choice of the man and the boot go by it. A longer press sends it into the way of somebody who is running forward, not to his feet. `most` = as hard as the boot strikes it, left out by whoever only asks.
 *  `plain` = without looking for a better way to the man who runs on for the return (SURE in WALL). Only the boot looks for it, and the choice when nobody else is meant. A hand that is up (offerhand.ts) and a man who steps out (outlet.ts) go by the plain way: they promise no more than that */
export function course(S: Sim, p: Pl, q: Pl, mode: 'pass' | 'through', charge: number, most?: number, plain = most === undefined): Route {
  const k = weight(charge), top = most ?? boot(S, p, k); if (mode === 'through' || (k > PASS.LEAD && q.vx * S.dir[p.team] > 3 && !S.rules.beyond(q))) { const r = S.runInto(p, q, charge, lead(k) * (mode === 'through' ? 1 : 0.7), top); if (mode === 'through' || (r.m > 0.15 && !r.air)) return r; }
  const pal = partner(S, p) === q, D = pal ? hypot(q.x - S.ball.x, q.z - S.ball.z) : Infinity, short = D < MATE.FAR, arrive = short ? gentle(S, q, D, k) : arrival(k), sure = plain || pal ? -Infinity : WALL.SURE, run = short ? stride(S, q, arrive, top) : wall(S, p, q, arrive, top, sure); if (run && run.m >= sure) return run;
  let r = S.route(p, q, D > MATE.NEAR /* any nearer, and a step beside him may lie behind the ball */, 0.2, arrive, top);
  if (r.m < sure && returning(S, p, q)) { const f = S.route(p, q, true, 0.2, Math.max(arrive, WALL.FIRM), top); if (!f.air && f.m > r.m) r = f; }      // through the gap before it is shut, and only then over their legs
  return run && (r.air || run.m >= r.m) ? run : r.air ? over(S, p, q, r, top) : r;
}
/** seconds he needs to get round to him before the leg can swing: everybody sees it coming. Near and right behind him the heel does it at once */
function late(p: Pl, q: Pl) { const a = Math.abs(wrapPi(Math.atan2(q.x - p.x, q.z - p.z) - p.face)); return a > Math.PI - HEEL.CONE && hypot(q.x - p.x, q.z - p.z) < HEEL.FAR ? 0 : Math.max(0, a - 1.5) / BODY.SPIN; }
/** What it costs that he is `D` metres away when `want` are asked for. Too far is always wrong. Too near is what a tap is about, but not what a long press is. Whoever holds the button has said how far, so that counts for more than after a tap */
function off(D: number, want: number, k: number) { const e = Math.log(D / want) / 0.75, held = smooth(0, 0.3, k), c = lerp(0.9, 1.2, held) * e * e; return e > 0 ? Math.min(3, c) : Math.min(1.25, c * lerp(0.3, 1, held)); }

/** Back to the own keeper only as long as the arrow says so. OFF = radians off him from which on it does not: `receiver` finds him no further off either. LATE = seconds before the boot is there: whoever turns the arrow after that means his next step.
 *  LAST = seconds before the boot is there: a key of two that has come up in time and is still up by then has not been let go, he has turned the arrow. AGAIN = so long after it he may still be turning it: of two keys one comes first.
 *  GONE = nobody has looked at the arrow for that long: another press. SAME = radians between him and somebody else that are still the same direction */
const HOME = { OFF: 0.5, LATE: 0.055, LAST: 0.04, AGAIN: 0.2, GONE: 0.05, SAME: 0.1 };
/** match time at which he has last taken one back */
const taken = new WeakMap<Pl, number>();
type Arrow = { mx: number; mz: number };
/** does the arrow show somewhere else than (x, z)? */
const elsewhere = (h: Arrow, x: number, z: number) => Math.abs(wrapPi(Math.atan2(x, z) - Math.atan2(h.mx, h.mz))) > HOME.OFF;
/** What has become of the arrow since he has asked for the keeper. `hand` = as he means it: a key of two that has only just come up, or a stick on its way back, is no other wish yet. `at` = when it was last looked at, `from` = since when it shows somewhere else, -1 = it does not */
interface Turn { hand: Hand; at: number; from: number }
const turns = new WeakMap<Pl, Turn>();
function follow(S: Sim, p: Pl, now: Arrow, asked: Arrow): Turn {
  let t = turns.get(p); if (!t || S.now - t.at > HOME.GONE) { t = { hand: Object.assign(new Hand(), asked), at: 0, from: -1 }; turns.set(p, t); } t.at = S.now; t.hand.feel(S.now, now.mx, now.mz); return t;
}
/** the match as it is when the ball that is still on its way to him has got there */
const atFeet = (S: Sim, p: Pl): Sim => Object.create(S, { ball: { value: { ...S.ball, x: p.x, z: p.z } } });
/** He has asked for a pass to the own keeper, and before it is struck he turns the arrow, and that one means somebody else or nobody: he does not want it back there any more. A ball that is still on its way to him waits for him again, as one that goes where the arrow points when he meets it, even with the leg already on
 *  its way. The one at his feet goes there as if he had only now pressed, with all the turning that takes; and in the air his forehead turns there, as far as it gets. A pass to anybody else stays what it was, see EARLY in control.ts */
export function recall(S: Sim, p: Pl) {
  const c = S.who(p), k = p.kick, leg = k && !k.done && (k.kind === 'pass' || k.kind === 'lob' || k.kind === 'header') ? k : null, q = !leg && c?.buf?.by === p ? c.buf : null; if (!c || !(leg || q)) return;
  const asked = leg ? { mx: leg.ax, mz: leg.az } : { mx: q!.mx, mz: q!.mz }, to = leg ? leg.target : q!.to, { power } = (leg ?? q)!, left = leg ? leg.at - p.t : 9, { mx, mz } = c, turn = follow(S, p, c, asked), other = hypot(mx, mz) > 0.2 && elsewhere(c, asked.mx, asked.mz);
  const own = S.ball.owner === p || S.set?.taker === p, how = leg?.kind === 'lob' ? 'lob' : 'pass', ask = () => receiver(own ? S : atFeet(S, p), p, mx, mz, how, leg?.kind === 'header' ? 0 : power), gk = S.gk(p.team), away = other && to === gk && ask() !== gk; if (!away) turn.from = -1; else if (turn.from < 0) turn.from = S.now; if (!other) return;
  const sure = left <= HOME.LAST || (turn.hand.mx === mx && turn.hand.mz === mz), home = away && sure && left + S.now - turn.from > HOME.LATE;
  const again = !!leg && left > HOME.LATE && S.now - (taken.get(p) ?? -9) < HOME.AGAIN && (sure || elsewhere(c, gk.x - p.x, gk.z - p.z)) /* the last key to come up may just point at him */; if (!home && !again) return;
  if (!leg || leg.first) { taken.set(p, S.now); c.buf = { kind: 'pass', t: 1.1, power, mx, mz, by: p }; c.aimAt = null; if (leg) { p.kick = null; S.setState(p, 'move', ''); } return; }
  if (leg.kind === 'header') { leg.target = ask(); leg.ax = mx; leg.az = mz; if (!(leg as Nod).near) p.aim = leg.target ? bearing(S, p, 'header', mx, mz, leg.target) : Math.atan2(mx, mz); }
  else if (own) { c.aimAt = null; c.act(p, how, power, mx, mz); p.kick = Object.assign(leg, { part: undefined, wait: 0 }, p.kick); /* it stays the strike he has begun, only for somebody else */ } else return;
  taken.set(p, S.now); c.aimAt = p.kick!.target;
}

/** somebody who is in question. `a` = how far he is off the arrow, `c` = what direction and distance cost, `room` = what it costs that somebody stands close to him, `m` = seconds in hand on the way to him, once somebody has asked.
 *  `back` = he runs on for the return, `wall` = and the arrow is on him, `gain` = what it is worth on top when it is not, or only just, and nobody else is meant by it; `shared` = somebody else is on it as well */
interface Choice { q: Pl; a: number; c: number; room: number; m?: number; back: boolean; wall: boolean; gain: number; shared?: boolean }
/** Who is meant? Direction first, then the distance the press asks for, then who can be reached. `was` = the man who is ringed already: he stays it unless somebody is better by more than `keep`, and while the button is down and the arrow says the same
 *  he may run off it a bit. Let go it is his, so what was seen is what is played */
export function receiver(S: Sim, p: Pl, mx: number, mz: number, mode: Mode, charge: number, was: Pl | null = null, keep = 0.2): Pl | null {
  const ring = was && (was.idx || S.set?.taker === p || p.ownT > HOME.GONE);      // while the ball is still on its way to him nobody has seen a ring: then the keeper has to be on the arrow when the boot asks
  if (was && ring && keep >= PASS.BOOT && !was.off && was.state !== 'down' && shown(S, p)) return was;
  const hand = was && charge > 0 ? press(S, p, mx, mz, charge) : null; if (hand) ({ mx, mz } = hand);
  const set = S.set?.taker === p ? S.set : null, from = set ? S.ball : p, aimed = hypot(mx, mz) > 0.2, way = aimed ? Math.atan2(mx, mz) : ahead(S, p), d = S.dir[p.team], foe = 1 - p.team;
  const k = weight(charge), live = aimed && !set, want = live && mode === 'lob' ? lerp(PASS.REACH.pass[0], distance(mode, k), smooth(0, PASS.SCOOP, k)) : distance(mode, k), front = mode === 'through' ? lead(k) * 0.7 : 0, onside = set?.kind === 'throwin' || set?.kind === 'goalkick' || set?.kind === 'corner', near: Choice[] = [];
  const his = was ? hypot(was.x - from.x, was.z - from.z) : 99, loose = !aimed ? 0.2 : !mx || !mz || Math.abs(Math.abs(mx) - Math.abs(mz)) < 1e-3 ? PASS.KEY : PASS.STICK;
  const wide = (q: Pl, on: number) => Math.abs(wrapPi(Math.atan2(q.x + q.vx * 0.3 + d * on - from.x, q.z + q.vz * 0.3 - from.z) - way)), seen = (q: Pl) => Math.abs(wrapPi(Math.atan2(q.x - from.x, q.z - from.z) - way)); let beside: Pl | null = null, least = 1e9;
  // He runs on for the return and has the ring: a rival who steps in while a tap is down does not take it from him, see TAP in WALL
  if (was && hand?.same && live && mode !== 'lob' && k <= WALL.TAP && !was.off && was.state !== 'down' && returning(S, p, was) && seen(was) <= loose + WALL.EDGE) return was;
  const mate = aimed && mode !== 'lob' ? partner(S, p) : null;
  /** how far the arrow is off his shoulder where he is seen, `D` metres away. The ringed man may run off it a bit while the button is down and the arrow says the same */
  const aside = (q: Pl, D: number) => seen(q) - Math.atan(MATE.BODY / D) - (q === was && hand?.same ? PASS.DRIFT : 0);
  /** How much this press is for the partner, 0..1: he is onside, the button has not been held for somebody further on, nobody else on the arrow is nearer, and it points at him as he is seen. Where he will be does not count: when they run side by side he never gets there */
  const asks = (q: Pl, D: number) => {
    if (q !== mate || !q.idx || S.rules.beyond(q)) return 0; const a = aside(q, D);
    const on = smooth(loose + MATE.FADE, loose - MATE.FADE, a) * (D < want ? 1 - smooth(...MATE.LONGER, k) : 1); return on && S.mates(p.team).every((o) => o === p || o === q || o.state === 'down' || hypot(o.x - from.x, o.z - from.z) > D || wide(o, 0) > loose) ? on : 0;
  };
  for (const q of S.mates(p.team)) {
    const D = hypot(q.x - from.x, q.z - from.z); if (q === p || q.state === 'down' || D > 52) continue; const wish = asks(q, D), back = live && mode !== 'lob' && returning(S, p, q); if (D < PASS.CLOSE && !wish && !(back && q.vx * d > MATE.RUNS) /* he runs past him: the ball goes into his way, not to his feet */) continue;
    let a = !q.idx ? seen(q) /* one step of his run past him, and he would be meant by an arrow that never was at him, or not by the one that is */ : Math.min(wide(q, 0), front ? wide(q, front * smooth(0, 4, q.vx * d)) : 9);      // at him, or where he runs to: who stands still is only where he is
    if (!q.idx && (!aimed || a > HOME.OFF || D > 42 || mode === 'through')) continue;      // back to the keeper only when the arrow says so
    if (live && (mode !== 'through' || back)) a = Math.min(a, seen(q));      // the arrow is at what is there to see: near by, a step of his run is more than a key's share, and he would lose the ball to somebody far behind him
    if (wish) a = Math.min(a, loose); if (q === was && hand?.same) a = Math.max(0, a - PASS.DRIFT);
    const runs = back && a > loose ? Math.min(...WALL.AHEAD.map((t) => Math.abs(wrapPi(Math.atan2(q.x + q.vx * t - from.x, q.z + q.vz * t - from.z) - way)))) : 9, worth = !back ? 0 : a <= loose ? WALL.WORTH : runs < a ? -WALL.LATER : 0; a = Math.min(a, runs);
    const gain = !back || worth > 0 ? 0 : seen(q) <= loose + WALL.EDGE ? WALL.WORTH - worth : worth < 0 ? WALL.LATER - WALL.ALONE : 0;
    let c = -worth + (aimed ? PASS.AIM : PASS.GAZE) * Math.pow(Math.max(0, a - loose), 2) + off(D, want, k) * (D < want ? 1 - (worth > 0 && k < MATE.LONGER[0] ? 1 : wish) : 1) - MATE.WORTH * wish - (q === was ? keep : k > 0 && his < want && D > his * 1.3 ? PASS.PAST : hand?.same ? -PASS.HOLD : 0), room = 0;
    if (mode === 'through') c += (q.role === 'DF' && !back ? 0.4 : 0) - clamp((q.x - p.x) * d, -10, 14) * 0.02; else room = (6 - Math.min(S.space(q.x, q.z, foe), 6)) * 0.075;
    if (live && mode === 'lob') c += smooth(...PASS.FEET, hypot(q.x + q.vx * PASS.FALL - from.x, q.z + q.vz * PASS.FALL - from.z));
    if (!onside && S.rules.beyond(q)) c += 6;      // dearer than any distance
    const deep = (q.x - p.x) * d < -4 && q.x * d < -15; if (a <= (aimed ? PASS.CONE : deep ? 1.6 : 2)) near.push({ q, a, c, room, back, wall: worth > 0, gain }); else if (!deep && a < PASS.WIDE && c + room < least) { least = c + room; beside = q; }      // nobody there: somebody beside it, but not further back in front of his own goal
  }
  if (!near.length) return mode === 'lob' ? null : beside;
  // the arrow is on two of them: that one of the two runs on for the return says less about who is meant, see WALL
  const away = (o: Choice) => hypot(o.q.x - from.x, o.q.z - from.z);
  for (const o of near) if (o.wall && near.some((n) => n !== o && n.q.idx && n.a < loose + MATE.FADE && n.c < WALL.REACHED && (k > 0 || away(n) < away(o) || aside(o.q, away(o)) > loose /* he only runs across it */))) o.c += WALL.WORTH - WALL.SHARED;
  // The arrow is on the grass in front of him, or at the very edge of what is still him: when nobody else is on it whom this press reaches about as well, he is the one it means. When somebody is, all of it stays his: the runner gets nothing of `gain`, and a better way to him (SURE in WALL) is good for the ball but says nothing about who is meant.
  // Somebody a good deal further along the arrow is not in question for a tap as long as the runner is next to it, see FARTHER
  for (const o of near) if (o.back) {
    const most = Math.max(o.c, 0) + WALL.REACHED, past = k < MATE.LONGER[0] && seen(o.q) < WALL.NEXT ? WALL.FARTHER * away(o) : Infinity; let on = 0;
    for (const n of near) if (n !== o && n.c < most && away(n) <= past) on = Math.max(on, smooth(loose + 2 * MATE.FADE, loose + MATE.FADE, n.a));
    o.shared = on > 0; o.c -= o.gain * (1 - on);
  }
  // whether it gets there takes longer to find out: only for those who are still in question
  const hold = (o: Choice) => (o.m ??= mode === 'lob' ? 1 : course(S, p, o.q, mode, charge, undefined, !o.back || !!o.shared).m - (set ? 0 : late(p, o.q))), risk = (o: Choice) => o.room + clamp(0.25 - hold(o), 0, 1.1) * (aimed ? lerp(PASS.RISK, PASS.DARE, smooth(0, 0.3, k)) : 3);
  // a tap is for the nearest man on the arrow: somebody who stands nearer to him than his keeper, and nearer to the arrow, is meant before that one. When both are in the same direction only if he can be reached
  const home = k < MATE.LONGER[0] ? near.findIndex((o) => !o.q.idx) : -1; if (home >= 0 && !(ring && near[home].q === was)) { const gk = near[home].q, far = hypot(gk.x - from.x, gk.z - from.z), least = seen(gk); if (near.some((o) => o.q.idx && hypot(o.q.x - from.x, o.q.z - from.z) < far && !S.rules.beyond(o.q) && (seen(o.q) < least - HOME.SAME || (seen(o.q) < least && hold(o) > 0)))) near.splice(home, 1); }
  // It decides between men in the same direction. Nobody further off the arrow gets the ball because the one it points at has a rival on him: that pass was asked for, risky or not
  const first = near.reduce((x, y) => (y.c < x.c ? y : x)), shut = aimed ? risk(first) : 0; let best = first, bs = 1e9;
  for (const o of near.sort((x, y) => x.c + x.room - y.c - y.room).slice(0, 4)) { if (o.c + o.room > bs) break; const s = o.c + risk(o) + shut * smooth(0.1, 0.4, o.a - first.a); if (s < bs) { bs = s; best = o; } }
  return best.q;
}
