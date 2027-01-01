import { clamp, clamp01, dampAngle, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { DRIB } from './dribble.ts';
import { again, bite, caught, FEINT, known, reads } from './feint.ts';
import { F } from './field.ts';
import { RUB } from './shoulder.ts';
import type { Sim } from './sim.ts';
import { bearing, rebound } from './strike.ts';
import type { Pl, Ploy, Trick } from './types.ts';

/*
 * What he does with the ball to get past somebody. One button and the arrows; which trick it is comes from where the two of them are and how they move:
 * back = he draws it back under his sole, to the side = step over it and cut, straight at a man = a dropped shoulder and past him on the side he cannot get to. If that man is on his way in, the ball goes past him
 * on one side and he runs round the other, and if he stands with his legs apart right on the line it goes through them. Over his head only when there is no way round him. With nobody in front of him he turns round the ball.
 * The other button first, the one for a shot, and it is a shot that is none.
 * Who falls for it is up to feint.ts. The ball never goes through anybody: a foot leads it round him, and one that has been sent away on its own comes off whoever is in its way.
 */
/** seconds they take, those with a ball on its own at the longest */
export const TRICK: Record<Trick, number> = { spin: 0.52, step: 0.42, flick: 0.66, drag: 0.44, feint: 0.5, push: 0.95, nutmeg: 0.95, sham: 0.46 };
const T = {
  /** a man in front of him: no nearer, no further, no more to the side (radians), and he is level with him within so many seconds */ NEAR: 0.9, FAR: 4.2, CONE: 0.6, SOON: 0.95,
  /** from the middle of the one to the middle of the other when they pass, and from there to the ball on the other side of him; so much wider when that one drifts */ WIDE: 0.98, BALL: 0.64, DRIFT: 0.5,
  /** how quickly he gets to the side: m/s, m/s2 */ SIDE: 5.5, PUSH: 28, /** at full tilt, times his own speed */ TOP: 8.3, /** from a standing start he is that fast before he gets there, m/s */ OFF: 5,
  /** seconds of the dropped shoulder before he goes the other way: at the longest, and when there is hardly time for it */ SWAY: 0.16, HINT: 0.05,
  /** when the boot sends the ball away, how far to the side of him that boot is, m/s2 the spin takes it back to him */ BOOT: 0.08, TOE: 0.14, SPIN: 10, /** further away from him than that it is nobody's any more, m */ GONE: 3.1,
  /** past him with the ball on its own: he runs at him no slower than that, m/s; he gets there neither earlier nor later than that, s; the boot sends it no further to the side than that, tangent; and when he is past him himself it is that far ahead, m */ RUN: 4.5, EARLY: 0.22, LATE: 0.66, SLANT: 0.6, LEAD: 0.95,
  /** through his legs: the ball is there within, s; no further off the middle of him, m; everybody else who has seen it twice keeps them shut */ QUICK: 0.22, GAP: 0.13, FRESH: 0.4,
  /** so far off the middle there is room between them, as he stands and once they are apart, m; how long that takes, s */ SHUT: 0.1, APART: 0.3, SPREAD: 0.16, /** how far off his boot may send it, m, and up to twice as far when the man is that near already, s */ MISS: 0.12, RUSH: 0.42,
  /** from the ball to the middle of a rival: a foot that is awake has it, a leg he puts out stops it, the one he stands on whatever he does, and through the middle of him nothing goes at all. Any higher and it is over his head */ FOOT: 0.45, LEG: 0.42, SHIN: 0.32, CORE: 0.24, HEAD: 1.8, /** round him a foot aims no further ahead of the ball than that, radians */ BEND: 0.8,
  /** he sees a leg in the way of the ball that much earlier, s; and for so long after a trick the ball still comes off whoever is in its way back in front of him */ EYES: 0.05, SETTLE: 0.15,
  /** a lunge that began that much later than the trick has been aimed at it, s */ SEEN: 0.1,
  /** the shot that is none: his boot is at the ball; behind somebody who has lost his feet he is that much slower for every metre he is nearer, 1/s, but never stands, m/s */ STOP: 0.2, CHECK: 10, CREEP: 0.5,
  /** a man who holds the way: no further off than that, m, and the ball no more than that off the way he looks, radians; when he steps in for it his boot is well at it and not only just, m */ GUARD: 2.2, SIGHT: 1, STAB: 0.93,
};
/** one step of the game, s */
const STEP = 1 / 60;
/** along direction h, and to the left of it */
const along = (h: number, x: number, z: number) => x * Math.sin(h) + z * Math.cos(h), aside = (h: number, x: number, z: number) => x * Math.cos(h) - z * Math.sin(h);
/** seconds it takes him to get m metres to the side */
const across = (m: number) => { const s = Math.pow(T.SIDE, 2) / (2 * T.PUSH); return m < s ? Math.sqrt((2 * m) / T.PUSH) : T.SIDE / T.PUSH + (m - s) / T.SIDE; };
/** m/s2 the grass takes off a ball he has pushed away */
const drags = (S: Sim) => DRIB.DRAG * S.fric();
/** no faster forwards than he gets m metres to the side before he is at a man `room` metres ahead, who moves that way himself with qa m/s; he has `wait` seconds of something else to do first */
const pace = (room: number, m: number, qa: number, least: number, top: number, wait = 0) => clamp((room - 0.35) / (across(m) + wait) + 0.5 * qa, least, top);
/** how hard he sends it past him, m/s: when he is past the man himself, off at `v` m/s and at a sprint by then, it has rolled that far ahead of him. From there he runs on with it and not after it */
const ahead = (S: Sim, room: number, v: number, qa: number, top: number) => { const w = (v + top) / 2, t = clamp((room + 0.45) / Math.max(1, w - qa), 0.2, 0.6); return w + (T.LEAD - 0.62) / t + 0.5 * drags(S) * t; };
/** the later he goes in for it the less there is of the dropped shoulder: he has to be round the man in time */
const sway = (P: Ploy) => clamp(P.level - across(Math.abs(P.wide)) - 0.06, T.HINT, T.SWAY);
/** he is on his feet and has his eyes on the ball */
const awake = (q: Pl) => q.state === 'move' && q.cool <= 0 && q.daze <= 0;

interface Man { q: Pl; /** metres to him, and radians off the way he wants to go */ d: number; a: number }
const rivals = (S: Sim, p: Pl, h: number): Man[] => S.ps.filter((q) => q.team !== p.team && !q.off && (q.state === 'move' || q.state === 'charge') && q.role !== 'GK').map((q) => ({ q, d: hypot(q.x - p.x, q.z - p.z), a: Math.abs(wrapPi(Math.atan2(q.x - p.x, q.z - p.z) - h)) })).sort((x, y) => x.d - y.d);
/** he holds the way the other one wants to take: near enough, right in it, on both feet and with his eyes on the ball */
const guards = (S: Sim, { q, d, a }: Man) => d < T.GUARD && a < T.CONE && awake(q) && !S.clinch.reeling(q) && Math.abs(wrapPi(Math.atan2(S.ball.x - q.x, S.ball.z - q.z) - q.face)) < T.SIGHT;
/** the pace the ball has when somebody else gets to it: that of the man who runs with it while his foot leads it, its own when he has pushed it further than that */
const pacing = (S: Sim, p: Pl): [number, number] => { const b = S.ball; return hypot(b.x - p.x, b.z - p.z) < DRIB.LEG ? [p.vx, p.vz] : [b.vx, b.vz]; };
/** The ball is still a bit out of his reach: does he get a foot to it in this very step when he goes in for it? The faster it comes the sooner, and it checks up as soon as he is at it */
function meets(S: Sim, p: Pl, q: Pl) {
  const b = S.ball, x = b.x - q.x, z = b.z - q.z, l = hypot(x, z) || 1, [vx, vz] = S.stepIn(q, x, z), [bx, bz] = pacing(S, p), k = 1 - DRIB.DIES * STEP; return l - (((vx - bx * k) * x + (vz - bz * k) * z) / l) * STEP < T.STAB;
}
/** a foot goes out for the ball and has it. It still runs on to him from there */
function wins(S: Sim, q: Pl, p: Pl) { const b = S.ball, v = pacing(S, p); S.poke(q, p, b.x - q.x, b.z - q.z); q.slideHit = true; S.gain(q, true); if (b.owner === q) [b.vx, b.vz] = v; }
/** nobody but q is near this place in t seconds, and it is on the pitch */
const free = (S: Sim, p: Pl, q: Pl, x: number, z: number, t: number) => Math.abs(x) < F.HX - 0.8 && Math.abs(z) < F.HZ - 0.8 && S.ps.every((o) => o.team === p.team || o === q || o.off || o.state === 'down' || hypot(o.x + o.vx * t - x, o.z + o.vz * t - z) > 1.5);

/** which trick, and how. `h` = where his arrows point */
function choose(S: Sim, p: Pl, h: number, men: Man[]): [Trick, Partial<Ploy>] {
  const b = S.ball, turn = wrapPi(h - p.face), rel = Math.abs(turn), nearest = men.find((f) => f.d < 1.9 || (f.d < 2.7 && f.a < 1.9))?.q ?? null; if (rel > 2.2) return ['drag', { on: nearest }]; if (rel > 0.55) return ['step', { on: nearest, side: Math.sign(turn) }];
  const f = men.find((m) => m.d > T.NEAR && m.d < T.FAR && m.a < T.CONE); if (!f) return ['spin', { on: nearest }];
  const q = f.q, al = along(h, q.x - p.x, q.z - p.z), la = aside(h, q.x - p.x, q.z - p.z), run = Math.max(0, along(h, p.vx, p.vz)), soon = Math.max(run, T.OFF), qa = along(h, q.vx, q.vz), ql = aside(h, q.vx, q.vz), t = al / Math.max(0.5, soon - qa); if (t > T.SOON) return ['spin', { on: f.d < 1.9 ? q : nearest }];
  // where he passes him: on the side that is nearer, away from where the man is going, and with his better foot when it is all the same
  const there = la + ql * Math.min(t, 0.4), go = Math.max(run, 6.8) + 0.36 * drags(S), w = bite(S, p, q, h), strong = p.left ? 1 : -1, sin = Math.sin(h), cos = Math.cos(h);
  const ways = [strong, -strong].map((side) => { const wide = there + side * T.WIDE, need = Math.max(0, side * wide); return { side, wide: side * wide > 0 ? wide : 0, need, cost: need + 0.08 * side * ql, open: need < 2.1 && free(S, p, q, p.x + sin * al + cos * wide, p.z + cos * al - sin * wide, t) }; }).sort((x, y) => x.cost - y.cost), open = ways.filter((x) => x.open);
  const far = along(h, q.x - b.x, q.z - b.z), off = aside(h, q.x - b.x, q.z - b.z), tb = far / (go - qa), ready = b.y < 0.25 && hypot(b.x - p.x, b.z - p.z) < 0.95 && far > 0.5 && w >= FEINT.SOLD;
  /** the ball rolls on behind him, and nobody else gets there first */
  const beyond = (lat: number) => { const s = 0.7, d = go * s - 0.5 * drags(S) * s * s, x = b.x + sin * d + cos * lat, z = b.z + cos * d - sin * lat; return Math.abs(x) < F.HX - 1 && Math.abs(z) < F.HZ - 1 && S.ps.every((o) => o.team === p.team || o === q || o.off || o.state === 'down' || S.eta(o, x, z) > s + 0.1); };
  if (ready && open.length && known(S, p.team) < T.FRESH) {
    const lunge = q.state === 'charge' && q.clip.startsWith('poke') && !q.slideHit, astride = lunge || (q.state === 'move' && hypot(q.vx, q.vz) < 2.8);
    if (astride && Math.abs(wrapPi(q.face - h - Math.PI)) < 0.4 && tb < T.QUICK && Math.abs(off + ql * tb) < T.GAP && beyond(0)) return ['nutmeg', { on: q, side: open[0].side, wide: open[0].wide, level: t }];
  }
  if (ready && run > T.RUN && t > T.EARLY && t < T.LATE) for (const { side, wide, need } of open) {
    const left = far - (run - qa) * T.BOOT /* that near he is when the boot gets there */, top = T.TOP * p.speed, out = ahead(S, al - (run - qa) * T.BOOT, pace(al, need, qa, 3, top), qa, top), fly = left / (out - qa), tp = T.BOOT + fly, lat = off + ql * tp - side * T.BALL; if (across(need) < (al - 0.6) / Math.max(1, run - 0.6 * qa) + 0.08 && left > 0.7 && Math.abs(lat) < (T.SLANT * out - 0.5 * T.SPIN * fly) * fly && beyond(lat * 0.6) && free(S, p, q, b.x + sin * far + cos * lat, b.z + cos * far - sin * lat, tp)) return ['push', { on: q, side, wide, level: t }];
  }
  if (open.length) return ['feint', { on: q, side: open[0].side, wide: open[0].wide, level: t }];
  // no way round him on either side: over his head, if the man stands still right in front of him
  const { side, wide } = ways[0]; if (f.d > 1.5 && f.d < 3.4 && Math.abs(la) < 0.5 && hypot(q.vx, q.vz) < 2.6 && run > 6 && b.y < 0.25) return ['flick', { on: q, side, wide: clamp(wide, -0.8, 0.8), level: t }];
  return ['spin', { on: q, side, wide: clamp(wide, -0.6, 0.6), level: t }];
}

function begin(S: Sim, p: Pl, kind: Trick, h: number, plan: Partial<Ploy>, left: boolean) {
  p.trick = kind; p.trickH = h; p.trickF = p.face; p.ploy = { on: null, sold: false, read: null, side: 0, x: p.x, z: p.z, pace: Math.max(0, along(h, p.vx, p.vz)), wide: 0, level: 0, free: false, spin: 0, heel: -1, aim: h, away: false, early: [], ...plan }; S.setState(p, 'trick', kind + (left ? '_M' : '')); S.emit({ e: 'trick', p, kind }); return p.ploy;
}
const warm = (S: Sim, team: number, by: number) => { S.heat[team] = Math.min(1.6, S.heat[team] + by); };

/** He wants to get past somebody. It beats the one it is meant for if that one has committed himself, and whoever is in the middle of a lunge at him; nobody loses his feet only because he stands about */
export function perform(S: Sim, p: Pl, mx: number, mz: number): boolean {
  const b = S.ball; if (p.state !== 'move' || p.trickCd > 0 || b.owner !== p || b.y > 0.4 || S.phase !== 'play' || !p.idx) return false;
  const h = hypot(mx, mz) > 0.2 ? Math.atan2(mx, mz) : p.face, men = rivals(S, p, h), [kind, plan] = choose(S, p, h, men), more = again(S, p, kind), P = begin(S, p, kind, h, plan, kind === 'step' || kind === 'feint' || kind === 'push' || kind === 'nutmeg' ? plan.side! < 0 : p.left);
  let hit = false, seen = false; for (const f of men) {
    const q = f.q, on = q === P.on; if (!on && (f.d > 2.7 || (kind !== 'drag' && f.a > 1.9))) continue; const me = !!S.who(q), w = bite(S, p, q, h), lunge = q.state === 'charge'; seen = true;
    const bx = q.x - b.x, bz = q.z - b.z, l = hypot(bx, bz) || 1, there = f.d < 1.6 && awake(q) && (l < DRIB.LEG || f.d < RUB.HIT), holds = !there && w < FEINT.SOLD && guards(S, f), knows = !hit && (there || holds) && S.rng.chance((holds ? reads : caught)(S, p, q, w));
    if (knows && holds && !meets(S, p, q)) P.read ??= q;      // too far away as yet: he keeps his eyes on it and lets it come to him (`taken`)
    else if (knows) { // he has waited for it: the ball is his who has a foot there or gets it there with one step, and out of the other one's reach it runs off his shoulder
      warm(S, p.team, FEINT.POOR + more); over(S, p); p.trickCd = 1.2; p.cool = 0.5; if (f.d < RUB.HIT) S.knock(p, p.vx * 0.4, p.vz * 0.4, 0.3, true, q, true); else p.daze = 0.4;
      if (holds || l < DRIB.LEG) { if (holds) wins(S, q, p); else S.gain(q, true); if (b.owner === q) S.emit({ e: 'steal', p: q }); } else { b.owner = null; b.last = p; b.target = null; b.vx = p.vx * 0.3 + (bx / l) * 4.4; b.vz = p.vz * 0.3 + (bz / l) * 4.4; b.vy = 0; S.sinceKick = 0.2; S.lastPassFrom = null; } return true;
    }
    if (!on && !lunge) continue;      // it is not about him
    if (w >= FEINT.SOLD) { // sold: in the middle of a lunge he loses his feet, otherwise his weight goes the wrong way, the more of it the longer it takes him to get it back
      const sd = P.side ? -P.side : Math.sign(aside(h, q.x - p.x, q.z - p.z)) || (S.rng.chance(0.5) ? 1 : -1), wx = Math.cos(h) * sd, wz = -Math.sin(h) * sd, k = smooth(FEINT.SOLD, 1, w), alone = kind === 'push' || kind === 'nutmeg' /* the ball goes past him on that side: he is not to be pushed into it */;
      if (on && kind === 'nutmeg') { S.setState(q, 'down', 'stumble_wide'); q.lock = 0.62; q.blow = null; q.prey = null; q.vx *= 0.25; q.vz *= 0.25; }
      else if (lunge && f.d < 1.7) { const s = alone ? 0 : 2.6; S.knock(q, q.vx * 0.3 + wx * s - Math.sin(h) * 1.2, q.vz * 0.3 + wz * s - Math.cos(h) * 1.2, S.rng.chance(0.3) ? 0.5 : 0.36, true, null, true); q.lock = Math.max(q.lock, 0.8); }
      else { if (me && (lunge ? !q.t /* begun in this very step */ : q.cool <= 0.1 /* as `slide` and `tackle` ask for it */)) P.early.push(q); else if (lunge) S.setState(q, 'move', ''); q.daze =Math.max(q.daze, me ? lerp(0.25, 0.5, k) : lerp(0.6, 0.95, k)); q.cool = Math.max(q.cool, me ? lerp(0.2, 0.35, k) : lerp(0.5, 0.8, k)); if (alone) q.rub.grip = Math.min(q.rub.grip, lerp(0.5, 0.1, k)) /* caught on the wrong foot: for a step he goes on the way he was going */; else S.clinch.lure(q, wx, wz, lerp(0.7, 1.5, k)); }
      if (!hit) { S.emit({ e: 'beat', p, on: q, kind }); S.addMeter(p.team, 0.17); } hit = true;
    } else if (w > FEINT.HALF && P.read !== q) { q.daze = Math.max(q.daze, me ? 0.15 : 0.3); if (!me) q.rub.grip = Math.min(q.rub.grip, 0.4); }      // half a step
  }
  // hard to get at as long as it lasts, and a moment longer for him who has really beaten somebody
  P.sold = hit; p.juke = (kind === 'push' || kind === 'nutmeg' ? P.level + 0.25 : TRICK[kind]) + (hit ? 0.42 : 0.06); if (seen) warm(S, p.team, (hit ? FEINT.GOOD : FEINT.POOR) + more); return true;
}

/** The leg goes back as if to shoot, the boot stops at the ball and takes it along. A strike that is on its way is called off as long as the ball has not left. True = nobody shoots any more */
export function pretend(S: Sim, p: Pl, mx: number, mz: number): boolean {
  const b = S.ball, k = p.state === 'kick' ? p.kick : null; if (b.owner !== p || S.phase !== 'play' || !p.idx || (p.state !== 'move' && p.state !== 'trick' && (!k || k.done))) return false; if (p.state === 'trick') return true;
  const wound = !!k && p.t > 0, t = wound ? Math.min(p.t, 0.08) : 0, clip = p.clip; if (k) { p.kick = null; S.setState(p, 'move', ''); } if (p.trickCd > 0 || b.y > 0.4 || hypot(b.x - p.x, b.z - p.z) > 1.3) return true;      // too soon after the last one, or nothing to put a foot on: he simply does not shoot
  const aim = p.face + clamp(wrapPi(bearing(S, p, 'shot', mx, mz, null) - p.face), -0.9, 0.9), P = begin(S, p, 'sham', p.face, { aim }, wound ? clip.endsWith('_M') : S.leftFoot(p, aim)); p.t = t; P.pace = hypot(p.vx, p.vz); p.juke = 0.1; if (!wound) S.bodies(p, T.STOP, true); return true;
}

/** a lunge that was on its way before anybody could see what he was up to misses him. Whoever has waited and goes in then finds the ball where it is */
export const fooled = (p: Pl, o: Pl) => o.state === 'trick' && o.t < p.t + T.SEEN;
/** This trick of o has sold him in the same step in which a person's button sends him in. Who comes first in a step is up to the program: the computer makes up its mind before any button is heard, and two people take turns. Nobody can have seen anything yet, so the button counts: he goes in and misses (`fooled`).
 *  It wins him nothing, he is beaten as ever, and that has been told already. From the next step on he has to get over it first, like anybody who has been sold */
export const sold = (p: Pl, o: Pl) => !!o.ploy?.early.includes(p), surprised = (p: Pl, o: Pl) => o.state === 'trick' && !o.t && sold(p, o);

/** it is over, whatever has become of the ball */
function over(S: Sim, p: Pl) { S.setState(p, 'move', ''); p.trickCd = p.trick === 'sham' ? 0.45 : p.ploy?.sold ? 0.85 : 1.1; p.ploy = undefined; }

/** So wide of the line he began on that he gets past the man, and no faster forwards than he gets out of his way. After a ball he has pushed past him he goes wider when that one stumbles into his way, and is off as soon as there is room beside him. Forwards, to the left */
function round(p: Pl, P: Ploy, top: number, wait = 0): [number, number] {
  const h = p.trickH, q = P.on, chase = q && P.sold && p.trick === 'push' /* the ball is off already, he has to keep up with it */, drift = chase ? clamp(P.side * (aside(h, q.x - P.x, q.z - P.z) - P.wide) + T.WIDE, 0, T.DRIFT) : 0, n = P.wide + P.side * drift - aside(h, p.x - P.x, p.z - P.z), m = Math.abs(n), room = q ? along(h, q.x - p.x, q.z - p.z) : -9; return [q && room > 0 && m > 0.08 && !(chase && P.side * aside(h, p.x - q.x, p.z - q.z) > RUB.GAP - 0.1) ? pace(room, m, along(h, q.vx, q.vz), q.state === 'down' ? 4.6 : 3, top, wait) : top, room > -0.3 ? clamp(n * 9, -T.SIDE, T.SIDE) : 0];
}
/** the ball is behind the man, and he no longer stands between the two of them */
function clear(p: Pl, q: Pl, h: number, b: { x: number; z: number }) {
  const x = b.x - p.x, z = b.z - p.z, u = clamp01(((q.x - p.x) * x + (q.z - p.z) * z) / (x * x + z * z || 1)); return along(h, b.x - q.x, b.z - q.z) > 0.2 && hypot(p.x + x * u - q.x, p.z + z * u - q.z) > RUB.GAP + 0.05;
}
/** Somebody has lost his feet right in front of him, and nothing but his own legs keeps him from running through that one: along m he takes shorter steps, v m/s at the most */
function checks(S: Sim, p: Pl, m: number, v: number) {
  for (const q of S.ps) { if (q.team === p.team || q.off || q.state !== 'down') continue; const dx = q.x - p.x, dz = q.z - p.z; if (along(m, dx, dz) > 0 && Math.abs(aside(m, dx, dz)) < RUB.GAP) v = Math.min(v, Math.max(T.CREEP, along(m, q.vx, q.vz) + (hypot(dx, dz) - RUB.GAP) * T.CHECK)); } return v;
}
/** where his legs take him, m/s. The body spins or feints meanwhile */
export function tread(S: Sim, p: Pl, dt: number): [number, number] {
  const P = p.ploy, b = S.ball, kind = p.trick, D = TRICK[kind], t = p.t, u = clamp01(t / D), top = T.TOP * p.speed; let h = p.trickH, v = 7.4, l = 0; if (!P || (b.owner !== p && S.phase === 'play')) { over(S, p); return [p.vx, p.vz]; }
  const to = (a: number, l = 0): [number, number] => [Math.sin(h) * a + Math.cos(h) * l, Math.cos(h) * a - Math.sin(h) * l], look = (a: number, rate: number) => { p.face = dampAngle(p.face, a, rate, dt); };
  if (kind === 'sham') {
    if (t < T.STOP) { look(P.aim, 16); const m = P.pace > 1 && t > dt ? Math.atan2(p.vx, p.vz) : p.face, a = checks(S, p, m, Math.max(1.8, P.pace * lerp(0.75, 0.5, t / T.STOP))); return [Math.sin(m) * a, Math.cos(m) * a]; }
    if (!P.away) { P.away = true; away(S, p, P); h = p.trickH; } if (t > 0.36) p.clip = ''; look(h, 13); if (t >= D) { S.dr.h = h; S.dr.u = 0.6; over(S, p); } return to(lerp(3.6, 0.95 * top, smooth(T.STOP, 0.4, t)));
  }
  if (kind === 'feint') {
    const s = sway(P); if (t < s) { look(h - P.side * 0.24, 14); return to(Math.min(Math.max(4.2, P.pace * 0.88), round(p, P, top, s - t)[0]), -P.side * 1.3); } [v, l] = round(p, P, top); if (!P.sold) { v *= 0.86; l *= 0.86; } look(h + Math.atan2(l, Math.max(v, 3)) * 0.6, 14);
  } else if (kind === 'push' || kind === 'nutmeg') {
    if (t > 0.3 && p.clip) p.clip = '';      // the boot has done its part, he runs
    if (P.free && (!P.on || along(h, P.on.x - p.x, P.on.z - p.z) < -0.45 || clear(p, P.on, h, b))) { const x = b.x + b.vx * 0.12 - p.x, z = b.z + b.vz * 0.12 - p.z, d = hypot(x, z) || 1; look(Math.atan2(x, z), 12); return [(x / d) * top * 1.03, (z / d) * top * 1.03]; } [v, l] = round(p, P, top); look(h + Math.atan2(l, Math.max(v, 3)) * 0.8, 13); return to(v, l);
  } else {
    if (kind === 'spin') { p.face = p.trickF + wrapPi(h - p.trickF) * smooth(0.5, 1, u) + Math.PI * 2 * smooth(0.04, 0.96, u) * (p.left ? 1 : -1); v = lerp(5.6, 8.6, u * u); }
    else if (kind === 'step') { const w = smooth(0.38, 0.62, u); p.face = p.trickF + wrapPi(h - p.trickF) * w; v = lerp(3.4, 9.0, w); if (u < 0.42) h = p.trickF; }
    else if (kind === 'flick') { p.face = h; v = 8.0; }
    else { p.face = p.trickF + wrapPi(h - p.trickF) * smooth(0.25, 0.9, u); v = u < 0.45 ? 0.6 : 6.4; }
    if (P.wide) l = round(p, P, top)[1]; if (!P.sold) v *= 0.8;      // nobody has fallen for it: all it has done is slow him down
  }
  if (t >= D) { h = p.trickH; if (kind !== 'feint') p.face = h; S.dr.h = h; S.dr.u = kind === 'feint' ? 1 /* that foot sends it on at once: the next one is not to come down on it */ : 0.6; over(S, p); } return to(v, l);
}
/** A sham has cost him his feet and he staggers across the way: the side of him the ball is on, there it goes past him and the man with it. To change over it would have to go all the way round him. 0 = it is not about him */
const beside = (S: Sim, p: Pl, q: Pl, h: number) => (q.state === 'down' && q.t < p.t ? Math.sign(aside(h, S.ball.x - q.x, S.ball.z - q.z)) : 0);
/** the boot has stopped at the ball: off with it where his arrows are now, and if somebody is in the way there, close past the side of him that is nearer */
function away(S: Sim, p: Pl, P: Ploy) {
  const c = S.who(p), m = c ? hypot(c.mx, c.mz) : 0, foes = S.ps.filter((q) => q.team !== p.team && !q.off && q.idx); let h = m > 0.2 ? Math.atan2(c!.mx, c!.mz) : P.aim, q: Pl | null = null, d = 3.2; for (const r of foes) { const l = hypot(r.x - p.x, r.z - p.z); if (l < d && along(h, r.x - p.x, r.z - p.z) > 0 && Math.abs(aside(h, r.x - p.x, r.z - p.z)) < T.WIDE - 0.1) { d = l; q = r; } }
  if (q) { const side = beside(S, p, q, h) || -Math.sign(aside(h, q.x - p.x + 0.3 * q.vx, q.z - p.z + 0.3 * q.vz)) || (p.left ? 1 : -1); h = Math.atan2(q.x - p.x, q.z - p.z) + side * Math.asin(Math.min(1, T.WIDE / d)); }
  p.trickH = h; p.trickF = p.face; P.side = Math.sign(wrapPi(h - p.face)); P.x = p.x; P.z = p.z; const f = foes.map((q) => ({ q, al: along(P.aim, q.x - p.x, q.z - p.z), la: aside(P.aim, q.x - p.x, q.z - p.z) })).filter((f) => f.al > 0 && f.al < 4.8 && Math.abs(f.la) < 0.6 + 0.4 * f.al).sort((x, y) => x.al - y.al), on = f.find((g) => g.q.state === 'block'); P.on = on?.q ?? null; P.sold = !!on; warm(S, p.team, on ? FEINT.GOOD : 0.6 * FEINT.POOR); p.juke = TRICK.sham - p.t + (on ? 0.35 : 0.05); if (on) { S.emit({ e: 'beat', p, on: on.q, kind: 'sham' }); S.addMeter(p.team, 0.12); }
}

/** From (x, z) to (tx, tz), both seen from the middle of a man: where the foot takes the ball next. Straight there when his legs are not in the way, otherwise along the outside of them, the shorter way round from where the ball is now. Wherever he turns meanwhile, it never changes sides through the man */
function skirt(x: number, z: number, tx: number, tz: number): [number, number] {
  const wx = tx - x, wz = tz - z, u = clamp01(-(x * wx + z * wz) / (wx * wx + wz * wz || 1)) || 1 /* it only gets further away from him: the end of it counts */; if (hypot(x + wx * u, z + wz * u) >= T.LEG) return [tx, tz];
  const at = Math.atan2(x, z), on = clamp(wrapPi(Math.atan2(tx, tz) - at) * Math.min(1, hypot(tx, tz) / T.LEG) /* right in the middle of him is on no side of him */, -T.BEND, T.BEND), r = T.LEG / Math.cos(on) /* past his legs and not through them */; return [Math.sin(at + on) * r, Math.cos(at + on) * r];
}
/** o has the ball at his foot and wants it at (x, z): where that foot takes it with q's legs in between, as the two of them will stand in a blink. Nobody in between = right there */
export function leads(S: Sim, o: Pl, q: Pl, x: number, z: number): [number, number] {
  const b = S.ball, dx = x - q.x + (o.vx - q.vx) * T.EYES, dz = z - q.z + (o.vz - q.vz) * T.EYES, [sx, sz] = skirt(b.x - q.x, b.z - q.z, dx, dz); return [x + (sx - dx), z + (sz - dz)];
}
/** the ball meanwhile, after everybody has moved */
export function roll(S: Sim, o: Pl, dt: number) {
  const P = o.ploy, b = S.ball, kind = o.trick, D = TRICK[kind], u = clamp01(o.t / D), h = o.trickH, f = o.trickF; if (!P) return; if (kind === 'push' || kind === 'nutmeg') { send(S, o, P, dt); return; }
  let ox = 0, oz = 0; const at = (a: number, al: number, la = 0) => { ox = Math.sin(a) * al + Math.cos(a) * la; oz = Math.cos(a) * al - Math.sin(a) * la; };
  if (kind === 'flick') { // behind his heel first, then up and over; the later it gets there the lower it goes
    const left = D - P.heel, w = P.heel < 0 ? 0 : clamp01((o.t - P.heel) / left), up = F.BALL + Math.min(2.75, 5.5 * left) * 4 * w * (1 - w); at(h, lerp(-0.42, 0.85, w) + Math.sin(w * Math.PI) * 0.5);
    if (taken(S, o, P)) return; const high = b.y > T.HEAD; S.fetch(o, o.x + ox, o.z + oz, 26, dt); if (P.heel >= 0) {
      b.y = w < 0.5 ? Math.max(up, b.y) : up; b.vy = 0; const q = high && b.y <= T.HEAD ? S.ps.find((q) => q.team !== o.team && !q.off && q.state !== 'down' && hypot(b.x - q.x, b.z - q.z) < T.SHIN) : null; if (q) { b.y = T.HEAD; b.owner = null; S.toe(q, hypot(b.vx, b.vz), [b.vx * 0.6, 2.4, b.vz * 0.6]); over(S, o); return; }      // he has not got far enough: it comes down on the man's head and hops off it
    } else { S.drop(dt); if (hypot(b.x - o.x - ox, b.z - o.z - oz) < 0.2) P.heel = o.t; } stopped(S, o, dt); return;
  }
  if (kind === 'spin') at(h, lerp(0.42, 0.62, u)); else if (kind === 'step') { const w = smooth(0.4, 0.75, u); at(f + wrapPi(h - f) * w, lerp(0.55, 0.85, w)); }
  else if (kind === 'feint') { const s = sway(P), w = smooth(s, s + 0.12, o.t); at(h, lerp(0.62, 0.54, w), P.side * 0.32 * w); }
  else if (kind === 'sham') { const s = o.clip.endsWith('_M') ? 1 : -1; if (o.t < T.STOP) at(o.face, 0.5, s * 0.14); else { const w = smooth(T.STOP, 0.38, o.t), a = f + wrapPi(h - f) * w; at(a, lerp(0.5, 0.64, w), s * 0.14 * (1 - w) + P.side * 0.14 * w); } }
  else { const w = smooth(0.15, 0.7, u), a = lerp(0.6, 0.5, w); ox = lerp(Math.sin(f), Math.sin(h), w) * a; oz = lerp(Math.cos(f), Math.cos(h), w) * a; }
  if (taken(S, o, P)) return; let x = o.x + ox, z = o.z + oz; for (const q of S.ps) { // round whoever stands there, a dropped shoulder on the side he goes himself
    if (q.team === o.team || q.off) continue; if (kind === 'sham') { [x, z] = leads(S, o, q, x, z); continue; }
    const dx = x - q.x + (o.vx - q.vx) * T.EYES, dz = z - q.z + (o.vz - q.vz) * T.EYES; if (hypot(dx, dz) >= T.LEG) continue;
    const la = aside(h, dx, dz), side = kind === 'feint' && q === P.on ? P.side : Math.sign(la) || P.side || 1, more = side * Math.sqrt(Math.pow(T.LEG, 2) - Math.pow(along(h, dx, dz), 2)) - la; x += Math.cos(h) * more; z -= Math.sin(h) * more;
  }
  S.fetch(o, x, z, 26, dt); S.drop(dt); stopped(S, o, dt);
}
/** into the feet of a rival who has kept his eyes on it, in front of him or right beside him. Whoever has read the trick does not wait that long: his foot goes out as soon as it gets there */
function taken(S: Sim, o: Pl, P: Ploy): boolean {
  const b = S.ball; if (o.t <= 0.12 || b.y >= 0.6) return false; for (const q of S.ps) {
    const read = q === P.read; if (q.team === o.team || q.off || !awake(q) || q === (P.sold ? P.on : null) || hypot(b.x - q.x, b.z - q.z) >= (read ? DRIB.LEG : T.FOOT) || Math.abs(wrapPi(Math.atan2(b.x - q.x, b.z - q.z) - q.face)) >= 1.7) continue;
    if (read) wins(S, q, o); else S.gain(q, true); if (b.owner === q) { S.emit({ e: 'steal', p: q }); over(S, o); o.trickCd = 1.2; o.cool = 0.5; o.daze = 0.3; o.juke = 0; return true; }
  }
  return false;
}
/** straight into somebody all the same: it comes off him */
function stopped(S: Sim, o: Pl, dt: number, r = T.SHIN) { for (const q of S.ps) if (q.team !== o.team && !q.off && bounce(S, o, q, r, dt)) return; }
/** he has just come out of it and runs on with the ball: on its way back in front of him it does not go through anybody either */
export function settle(S: Sim, o: Pl, dt: number) { if (o.trickCd > 0 && o.t < T.SETTLE && S.ball.owner === o) stopped(S, o, dt, T.CORE); }
/** Has the ball come nearer to the middle of him than r anywhere on its way through this step? Then it goes back to where it met him, and what is left of the step it runs the way it comes off him: through a man there is no way.
 *  How the two have moved counts and not how fast they are: somebody may have run into him since, and he has made his step all the same */
function bounce(S: Sim, o: Pl, q: Pl, r: number, dt: number): boolean {
  const b = S.ball, w = S.stood[q.id], x = b.x - q.x, z = b.z - q.z, vx = b.vx - (q.x - w.x) / dt, vz = b.vz - (q.z - w.z) / dt, a = vx * vx + vz * vz, c = x * vx + z * vz, d = x * x + z * z - r * r, k = c * c - a * d; if (c >= a * dt /* it has only got further away */ || k <= 0 || (c < 0 && d >= 0) || b.y > T.HEAD) return false;
  const s = Math.min(dt, (c + Math.sqrt(k)) / a) /* so long ago they met */; b.owner = null; b.x -= b.vx * s; b.z -= b.vz * s; S.toe(q, hypot(b.vx, b.vz), rebound(b, q, x - vx * s, z - vz * s)); b.x += b.vx * s; b.z += b.vz * s; over(S, o); return true;
}
/** between his legs: how far off the middle of him there is room for the ball. They need a moment to come apart, so one that is sent from right in front of him finds them half shut */
const apart = (q: Pl) => (q.clip === 'stumble_wide' ? lerp(T.SHUT, T.APART, smooth(0, T.SPREAD, q.t)) : T.SHUT);
/** Past him on the other side, or between his legs. Up to the boot it is on its way to it, from then on nothing holds it: the grass takes its pace, its spin brings it back in, and whoever is there first has it */
function send(S: Sim, o: Pl, P: Ploy, dt: number) {
  const b = S.ball, h = o.trickH, q = P.on!, legs = o.trick === 'nutmeg', a = drags(S);
  if (!P.free) { // in front of the boot that is away from the side he goes himself
    const la = -P.side * T.TOE, al = legs ? 0.62 : 0.54; S.fetch(o, o.x + Math.sin(h) * al + Math.cos(h) * la, o.z + Math.cos(h) * al - Math.sin(h) * la, 26, dt); S.drop(dt); stopped(S, o, dt); if (b.owner !== o || o.t < T.BOOT) return;
    const qa = along(h, q.vx, q.vz), top = T.TOP * o.speed, go = legs ? clamp(0.85 * P.pace, 4.8, 6) + 0.36 * a : ahead(S, along(h, q.x - o.x, q.z - o.z), round(o, P, top)[0], qa, top), far = along(h, q.x - b.x, q.z - b.z), t = Math.max(0.07, far / Math.max(3, go - qa)), lat = aside(h, q.x - b.x, q.z - b.z) + aside(h, q.vx, q.vz) * t - (legs ? 0 : P.side * T.BALL) + S.rng.gauss() * T.MISS * (2 - smooth(T.EARLY, T.RUSH, P.level)), spin = legs ? 0 : P.side * T.SPIN, l = clamp(lat / t - 0.5 * spin * t, -T.SLANT * go, T.SLANT * go);
    b.vx = Math.sin(h) * go + Math.cos(h) * l; b.vz = Math.cos(h) * go - Math.sin(h) * l; P.free = true; P.spin = P.side * (legs ? 0.6 : 1) * T.SPIN; S.emit({ e: 'touch', p: o, v: go }); return;      // for this one step boot and ball are together
  }
  const sp = hypot(b.vx, b.vz), k = Math.max(0, 1 - (a * dt) / (sp || 1)), past = along(h, b.x - q.x, b.z - q.z) > 0.2, s = legs && !past ? 0 : P.spin * dt; b.vx = b.vx * k + Math.cos(h) * s; b.vz = b.vz * k - Math.sin(h) * s; b.x += b.vx * dt; b.z += b.vz * dt; S.drop(dt); if (P.sold && q.state === 'move' && q.daze > 0 && along(h, q.x - o.x, q.z - o.z) > 0) q.rub.grip = Math.min(q.rub.grip, 0.15);      // he stands on the wrong foot until both of them are past him
  const dx = b.x - o.x, dz = b.z - o.z, gap = hypot(dx, dz), v = hypot(o.vx, o.vz), D = S.dr; if (gap > T.GONE) { b.owner = null; b.last = o; over(S, o); return; }
  for (const r of S.ps) {
    if (r === o || r.off || b.y > 1) continue; const x = b.x - r.x, z = b.z - r.z; if (hypot(x, z) > DRIB.TAKES || (legs && r === q && Math.abs(aside(h, x, z)) < apart(q))) continue;
    if (r.team !== o.team && awake(r) && gap > 0.7) { b.owner = null; b.last = o; over(S, o); return; }      // he is there first: anybody's
    if (bounce(S, o, r, r.state === 'slide' ? T.CORE /* his boot has missed it (`fooled`), but it does not go through the rest of him */ : awake(r) ? T.LEG : T.SHIN, dt)) return;
  }
  const near = o.t > 0.2 && past && gap < 1.05 && (gap < 0.75 || (b.vx - o.vx) * dx + (b.vz - o.vz) * dz < 0); if (!near && o.t < TRICK.push) return;
  // he has it again, or he runs on after it as after any ball he has pushed ahead of him
  D.h = Math.atan2(dx, dz); D.hold = false; if (near) { D.free = 0; D.u = 0.6; D.T = 0.3; D.push = clamp((gap - DRIB.FRONT - v * DRIB.PACE) / 0.85, 0, 0.9); } else D.free = 1e-6; over(S, o);
}
/** the boot that has to do with the ball: out of a dropped shoulder he pushes off the one and takes the ball along with the other */
export const boot = (p: Pl): 'L' | 'R' => (p.clip.endsWith('_M') !== (p.trick === 'feint') ? 'L' : 'R');
/** it is at the ball right now, for the picture: seconds until it is, null = no foot has anything to do with it */
export const tap = (p: Pl, t: number): number | null => (p.state !== 'trick' ? null : p.trick === 'feint' ? (p.ploy && t < sway(p.ploy) + 0.16 ? sway(p.ploy) + 0.1 - t : null) : p.trick === 'push' || p.trick === 'nutmeg' ? (t < T.BOOT + 0.1 ? T.BOOT - t : null) : p.trick === 'sham' && t < T.STOP + 0.14 ? Math.max(0, T.STOP - t) : null);
