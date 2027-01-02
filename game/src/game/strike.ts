import { clamp, clamp01, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { check } from './dribble.ts';
import { F } from './field.ts';
import type { Sim } from './sim.ts';
import type { Ball, KickKind, KickPlan, Part, Pl } from './types.ts';

/**
 * What a body can do with a ball. It goes where the hips point, so for anything behind him a man first gets to the ball, takes it round with his
 * foot, plants the other one and only then swings. The short way out is the heel: soft, along the grass, straight back to somebody near.
 * Radians, metres, seconds.
 */
export const BODY = {
  /** quickest turn on the standing foot, and in the air */ SPIN: 10, TWIST: 7,
  /** from the middle of the body to a ball his foot still gets to */ REACH: 0.9,
  /** how fast a foot takes the ball along, as he sees it */ DRAG: 5.5,
  /** how hard he pushes off for the last step, and how long before it lands he brakes */ RUSH: 40, BRAKE: 0.05,
  /** nobody prepares a strike for longer */ WAIT: 0.7,
  /** past the ball that fast he still stands on his other foot; for a full swing no faster than that, he brakes first */ STEADY: 2, SLIDE: 4.5,
};
export const HEEL = { NEAR: 1.8, FAR: 9, SLOW: 5, FAST: 11, /** still rolling when it gets there */ ARRIVE: 4.5, /** off straight back */ CONE: 0.8, /** a longer press wants more than a heel can give */ POWER: 0.6, /** too quick to stop the ball under him */ RUN: 6.5 };
/** hips off the way the ball goes: when the leg starts to swing, when it meets the ball */
const OPEN: Partial<Record<KickKind, [number, number]>> = {
  pass: [1.5, 1.2], through: [1.4, 1.1], lob: [1.2, 0.95], cross: [1.2, 0.95], clear: [1.2, 0.95], chip: [1.0, 0.8], shot: [1.1, 0.75], volley: [1.1, 1.1], header: [1.3, 1.3], bicycle: [0.7, 0.7],
};
/** a ball ahead of its man that no foot touches: it keeps its way and only loses pace, down to about half of his. Returns the share of its speed and of its way (s) after T seconds */
export function coast(b: Ball, p: Pl, T: number, left = 0.55, dies = 7): [number, number] {
  const v = hypot(b.vx, b.vz); if (v < 0.01) return [1, T]; const w = Math.min(v, Math.max(0, (p.vx * b.vx + p.vz * b.vz) / v) * left), e = Math.exp(-dies * T); return [(w + (v - w) * e) / v, (w * T + ((v - w) * (1 - e)) / dies) / v];
}
export const inAir = (k: KickKind) => k === 'header' || k === 'volley' || k === 'bicycle';
export const byFoot = (k: KickKind) => !!OPEN[k] && !inAir(k);

/** What each part of the boot makes of a shot: share of the pace and of the spread of a plain one, and how far it bends, m/s², least and most: + = towards his other foot, as the inside of a boot bends it, below 0 = away from it */
export const BOOT: Record<Part, { pace: number; wild: number; spin: readonly [number, number] }> = {
  inside: { pace: 0.97, wild: 0.97, spin: [3.5, 6] }, laces: { pace: 1, wild: 1, spin: [0.6, 2.6] }, outside: { pace: 0.95, wild: 1.08, spin: [-6.5, -4] },
};
/** the bend of a ball he places: he has the time to go all the way round it. And of a drive with somebody in its way */
export const WRAP = [6, 9.5] as const, ROUND = [2, 6.5] as const;
/** A ball he has only just stopped, and that came across the way he shoots: his boot gets behind it but no longer all the way round. Up to CALM m/s² he bends it as ever, of what goes beyond that the less is left the shorter he had it at his foot
 *  before the leg swung (READY .. RUSHED seconds) and the quicker it came across (ALONG .. ACROSS m/s) */
const HASTE = { CALM: 3.5, READY: 0.3, RUSHED: 0.1, ALONG: 3, ACROSS: 9, /** share he loses of it at most */ LOSS: 0.85 };
export function hasty(curl: number, held: number, across: number) { const H = HASTE, more = Math.max(0, Math.abs(curl) - H.CALM); return curl - Math.sign(curl) * more * H.LOSS * smooth(H.READY, H.RUSHED, held) * smooth(H.ALONG, H.ACROSS, Math.abs(across)); }
/** A ball struck as it arrives. One that comes at him bounces off his boot: quicker, and he gets under it more easily. One that rolls away in front of him he only pushes on: slower, and it stays low.
 *  PACE = m/s a ball gives that crosses him, SHARE and LIFT = m/s and metres for every m/s it comes against the shot, counted from AWAY to AT m/s */
const CAROM = { PACE: 1.5, SHARE: 0.12, LIFT: 0.012, AWAY: -10, AT: 20 };
/** what the ball itself brings into a shot that goes the way `a`: [pace, m/s, height, m] */
export function carom(b: Ball, a: number): [number, number] { const C = CAROM, at = clamp(-(b.vx * Math.sin(a) + b.vz * Math.cos(a)), C.AWAY, C.AT); return [C.PACE + C.SHARE * at, C.LIFT * at]; }
/** When he takes which. Radians count from his hips to the way the ball goes, + = to the outer side of the foot he strikes with */
export const PART = {
  /** a shot, or a pass, that goes so far to that side he flicks there instead of coming round for it; further than WIDE he has to turn in any case, and once he has been getting ready for LATE seconds he also comes round */ OUT: 0.5, PASS: 0.6, WIDE: 1.05, LATE: 0.1, /** m/s: slower than that he does not run the way he looks, see `swung` */ STROLL: 2.5, /** so far his hips stay behind then */ SHUT: 0.28,
  /** everybody also bends one round the keeper that way, from the side of his strong foot: m off the middle, m to the goal, and how much of the bar he leaves out */ FLANK: 6, FROM: 13, TO: 27, FULL: 0.86,
  /** so far to the other side he goes round it with the inside, up to this much of the bar: the green of it belongs to the instep. When the ball lies dead a little more */ IN: 0.35, SOFT: 0.58, DEAD: 0.78,
  /** m/s: a ball that comes across his way so quickly wants the broad side of the boot */ ACROSS: 6, /** nearer to the goal nobody bends it round a keeper, and nobody flicks it, m */ BEND: 11, NEAR: 7,
};
/** the clips for it */
const FLAT = { inside: 'pass', laces: 'pass', outside: 'pass_out' }, SWING: Partial<Record<KickKind, Record<Part, string>>> = { pass: FLAT, through: FLAT, shot: { inside: 'placed', laces: 'shoot', outside: 'shoot_out' } };
/** the foot he strikes with, 1 = left, -1 = right. That is also the way its inside bends a ball, see `Ball.curl` */
export const footed = (p: Pl) => (p.clip.endsWith('_M') ? 1 : -1);
/** the ball is at his feet and has to go so far to the outer side of his strong foot (`f`) that he does it with the outside of that one, from where he stands */
export function flicks(p: Pl, kind: KickKind, f: number) { const out = wrapPi(f - p.face) * (p.left ? 1 : -1); return out < PART.WIDE && (kind === 'shot' ? out > PART.OUT : (kind === 'pass' || kind === 'through') && out > PART.PASS); }
/** The arrow that names a corner also turns a man who stands. When that is the corner to the inner side of his strong foot he looks past it within a few steps, and the goal seems to lie to the outer side: he has not run that way, so there is nothing to flick, he swings back to it */
export const swung = (S: Sim, p: Pl, az: number) => az * S.dir[p.team] * (p.left ? 1 : -1) > 0.25 && hypot(p.vx, p.vz) < PART.STROLL;
/** With what he takes it, as his leg begins to swing: that goes by where his hips are, where the ball comes from, how hard he wants it and which foot he has got there. Only the strong one can do it with the outside */
function part(S: Sim, p: Pl, k: KickPlan): Part {
  const b = S.ball, sd = footed(p), out = wrapPi(p.aim - p.face) * sd, set = S.set?.taker === p ? S.set.kind : '', can = !set && (k.wait ?? 0) < PART.LATE && sd > 0 === p.left, flick = can && !k.swung && flicks(p, k.kind, p.aim); if (k.kind !== 'shot') return flick ? 'outside' : 'inside';
  if (k.hot || set === 'penalty') return 'laces'; if (set) return k.power < PART.DEAD ? 'inside' : 'laces';
  const dg = hypot(S.goalX(p.team) - p.x, p.z), flank = -p.z * S.dir[p.team] * sd /* + = the goal lies to the inner side of that foot */, gift = flank > PART.FLANK && dg > PART.FROM && dg < PART.TO && k.power < PART.FULL && Math.abs(out) < 0.25;
  if (dg > PART.NEAR && (flick || (can && gift))) return 'outside'; if (k.placed) return 'inside'; if (k.power > PART.SOFT) return 'laces';
  const across = !!k.first && Math.abs(b.vx * Math.cos(p.aim) - b.vz * Math.sin(p.aim)) > PART.ACROSS, bends = dg > PART.BEND && k.az * S.dir[p.team] * sd < -0.25;      // round the keeper, and in at the post he points at
  return out < -PART.IN || across || bends ? 'inside' : 'laces';
}
/** He makes up his mind about that. The outside of a boot needs no hips behind it: they stay where they are, so he is ready sooner */
export function take(S: Sim, p: Pl, k: KickPlan) {
  const how = SWING[k.kind], sd = footed(p); if (!how || k.heel) return; k.part = part(S, p, k); p.clip = how[k.part] + (sd > 0 ? '_M' : ''); if (k.kind === 'shot' && k.part === 'outside') p.aim = shut(p);
}
/** as things are he would shoot with the outside of his boot: until his leg swings his hips stay where they are */
export const flicking = (S: Sim, p: Pl, k: KickPlan) => k.kind === 'shot' && part(S, p, k) === 'outside';
/** where they go with that shot: not all the way round */
const shut = (p: Pl) => wrapPi(p.aim - footed(p) * PART.SHUT);

/** size of the swing, 1 = as drawn: a long ball takes more of it than a lay-off. `v` = how fast it has left, before that about how fast it will be */
const DRAWN: Partial<Record<KickKind, number>> = { pass: 13.5, through: 13.5, lob: 25, cross: 27, clear: 29, chip: 18, shot: 30, volley: 31 };
export function force(p: Pl, k: KickPlan, v = 0): number {
  const n = k.heel ? 7.5 : k.placed ? 23 : DRAWN[k.kind]; if (!n) return 1;
  if (!v) v = k.kind === 'shot' ? (k.placed ? 18.5 + k.power * 9 : 20.5 + k.power * 11.5 + (k.hot ? 6 : 0)) : k.target && !k.heel && n < 14 ? Math.min(24, Math.sqrt(110 + 5.6 * hypot(k.target.x - p.x, k.target.z - p.z))) : n;
  return clamp(Math.pow(v / n, 0.8), 0.72, 1.3);
}
/** where a man looks who gives no direction: straight ahead, but never at his own goal */
export function ahead(S: Sim, p: Pl) { const d = S.dir[p.team]; return p.idx && Math.sin(p.face) * d < -0.2 ? (d * Math.PI) / 2 : p.face; }
/** the way he has to face for it; (x, z) = where he strikes it from, when that is not where he is now */
export function bearing(S: Sim, p: Pl, kind: KickKind, ax: number, az: number, to: Pl | null, x = p.x, z = p.z) {
  const gx = S.goalX(p.team); if (kind === 'bicycle') return Math.atan2(x - gx, z); if (to) return Math.atan2(to.x + to.vx * 0.4 - x, to.z + to.vz * 0.4 - z);
  if (kind === 'shot' || kind === 'chip' || kind === 'volley' || kind === 'header') return Math.atan2(gx - x, az * 2.5 - z); return hypot(ax, az) > 0.2 ? Math.atan2(ax, az) : p.face;
}
/** Meeting a ball first time without an arrow he sees which side the keeper leaves open and turns a little that way while his leg goes back: share of what an arrow would turn him, all of it once the keeper is CLEAR metres off */
const VEER = { TURN: 0.4, CLEAR: 1 };
/** that turn, as the `az` of an arrow; `z` = where he meets the ball. Open is what `Sim.strike` takes for it: a person's shot goes by the angle, the computer's by the middle of the goal */
export function veer(S: Sim, p: Pl, z: number) { const off = S.stood[(1 - p.team) * 11].z - (S.manned(p.team) ? z * 0.15 : 0); return -VEER.TURN * clamp(off / VEER.CLEAR, -1, 1); }
/** from the middle of the body to the ball at contact: the standing foot is beside it */
export function stance(p: Pl, k: KickPlan, a = p.aim): [number, number] {
  const s = Math.sin(a), c = Math.cos(a), volley = k.kind === 'volley', on = k.heel ? 0.04 : volley ? 0.55 : 0.42, side = (volley ? 0.48 : k.kind === 'pass' || k.kind === 'through' ? 0.12 : 0.18) * (p.clip.endsWith('_M') ? 1 : -1);
  return [s * on + c * side, c * on - s * side];
}
/** how fast he, or the ball, slides past the line he strikes along, m/s: across it, or backwards */
const slide = (q: Pl | Ball, a: number) => { const s = Math.sin(a), c = Math.cos(a); return hypot(q.vx * c - q.vz * s, Math.min(0, q.vx * s + q.vz * c)); };
/** as far as he gets that way in T seconds when he goes `v` m/s now, pushes off, brakes at the very end and is no faster than SLIDE when he plants his foot, m */
const sidestep = (v: number, T: number) => { const { RUSH, SLIDE, BRAKE } = BODY, top = SLIDE + RUSH * BRAKE; return top * T - Math.pow(top - v, 2) / (2 * RUSH) - (RUSH * BRAKE * BRAKE) / 2; };
/** 0 = the other foot stands beside the ball .. 1 = he slides past it or only just gets a boot there: less pace, less precision. `a` = the way it goes */
export function unsteady(b: Ball, p: Pl, k: KickPlan, a: number) {
  if (!byFoot(k.kind)) return 0; const [gx, gz] = stance(p, k); return Math.min(1, smooth(BODY.STEADY, BODY.SLIDE * 1.5, slide(p, a)) + smooth(0.12, 0.5, hypot(b.x - gx - p.x, b.z - gz - p.z)));
}
/** may the leg swing now? Hips far enough round, not running away from it, and he will be beside the ball when the foot gets there. A shot wants more: he does not fly across it, and a ball that has only just come to him has been stopped first */
export function settled(S: Sim, p: Pl, k: KickPlan): boolean {
  const b = S.ball, T = k.at, shot = k.kind === 'shot', s = Math.sin(p.aim), c = Math.cos(p.aim); if (b.y > 0.6 || (!k.heel && (Math.abs(wrapPi(p.aim - p.face)) > OPEN[k.kind]![0] || p.vx * s + p.vz * c < -4)) || (shot && Math.max(slide(p, p.aim), slide(b, p.aim)) > BODY.SLIDE)) return false;
  const [gx, gz] = stance(p, k, flicking(S, p, k) ? shut(p) : p.aim), way = check(S, p, T)[1], dx = b.x + b.vx * way - gx - p.x, dz = b.z + b.vz * way - gz - p.z, l = hypot(dx, dz) || 1;
  if (shot) { const ex = b.x + b.vx * T - gx - p.x, ez = b.z + b.vz * T - gz - p.z /* it does not slow down while he goes after it */, x = ex * c - ez * s, z = Math.min(0, ex * s + ez * c), w = hypot(x, z) || 1; if (w > sidestep(((p.vx * c - p.vz * s) * x + (p.vx * s + p.vz * c) * z) / w, T)) return false; }      // he would get there, but still flying past the ball: first he takes it round a bit further
  return l - Math.min(9.5 * T, ((p.vx * dx + p.vz * dz) / l) * T + 0.5 * BODY.RUSH * T * T) < 0.42;
}
/** his foot takes the ball to where it will be struck, no faster than a foot moves */
export function drag(S: Sim, p: Pl, k: KickPlan, dt: number) {
  const b = S.ball, h = p.aim, q = k.heel ? 0 : wrapPi(h - p.face); p.aim = p.face + clamp(q, -1.1, 1.1); const [gx, gz] = stance(p, k); p.aim = h;      // it stays in front of him while he turns
  const dx = p.x + gx - b.x, dz = p.z + gz - b.z, l = hypot(dx, dz) || 1, v = Math.min(l * 14, BODY.DRAG) / l, e = 1 - Math.exp(-dt * 28); b.vx += (p.vx + dx * v - b.vx) * e; b.vz += (p.vz + dz * v - b.vz) * e;
}

/** a heel will do: somebody near, right behind him, the way is free, the ball lies on the grass and he is not flying along */
export function heelable(S: Sim, p: Pl, f: number, power: number, to: Pl | null): boolean {
  const b = S.ball; if (!to || !p.idx || power > HEEL.POWER || b.y > 0.4 || hypot(to.x - b.x, to.z - b.z) > HEEL.FAR || Math.abs(wrapPi(f - p.face)) < Math.PI - HEEL.CONE || p.vx * Math.sin(p.face) + p.vz * Math.cos(p.face) > HEEL.RUN) return false;
  const r = S.route(p, to, false, 0.2, HEEL.ARRIVE), D = hypot(r.x - b.x, r.z - b.z); return D > HEEL.NEAR && D < HEEL.FAR && r.m > 0;
}
/** what a heel gives: less against his own run */
export const heelPace = (p: Pl, want: number) => clamp(want, HEEL.SLOW, HEEL.FAST - 0.35 * Math.max(0, p.vx * Math.sin(p.face) + p.vz * Math.cos(p.face)));

/** how far a direction is off the part of the body that strikes */
const off = (p: Pl, k: KickPlan, a: number) => wrapPi(a - p.face - (k.heel || k.kind === 'bicycle' ? Math.PI : 0));
const most = (k: KickPlan) => (k.heel ? HEEL.CONE : OPEN[k.kind]?.[1] ?? Math.PI);
/** the way the ball really leaves: the body allows only so much, less for one he has to lift */
export function leave(p: Pl, k: KickPlan, a: number, lift = false) { const e = off(p, k, a), m = Math.min(most(k), lift && byFoot(k.kind) ? OPEN.lob![1] : Math.PI); return a - e + clamp(e, -m, m); }
/** 0 = square in front of him .. 1 = as far round as the leg goes: less pace, less precision */
export const awkward = (p: Pl, k: KickPlan, a: number) => smooth(0.4, most(k), Math.abs(off(p, k, a)));

/**
 * A ball that has only just been sent his way. A man plays it as he wants to once he has seen where it goes, and that takes time. Before that the ball
 * does with him what it does with everything that stands in its way: it comes off him, slower than it came, on the side it hit. Seconds, metres.
 */
export const REFLEX = {
  /** since the ball was sent this way: up to here he has seen nothing, from there on it is a ball like any other */ BLIND: 0.15, FREE: 0.3,
  /** his mind was made up before it came: that much earlier */ LEAD: 0.04, /** share of a header that has to be his own to call it one */ OWN: 0.2,
  /** from the middle of him to the ball that touches him */ SKIN: 0.24, /** with all of it seen: how far he leans over to it, how much higher his head gets */ LEAN: 0.45, RISE: 0.35,
  /** lower it is a matter for his legs, then for his chest, then for his head, there it meets him square on, higher it flies over him */ HIP: 0.9, CHIN: 1.45, BROW: 1.72, CROWN: 1.95,
  /** what is left of its pace straight into somebody who gives way, and along him */ BOUNCE: 0.35, SLIP: 0.85, /** off the top of a head it climbs no faster, m/s */ LOOP: 8, /** the neck alone turns it no further, radians */ NECK: 0.15,
  /** m/s: what comes off a boot slower than this has hardly any way of its own, and a ball that lies dead has none at all: it goes where he strikes it */ DEAD: 0.5,
};
/** A header at goal. With a full jump behind it he puts it where he wants. One he goes up for too late, or that takes him away from the goal, has less pace, less precision and less of the corner in it. Seconds, m/s */
export const HEAD = {
  /** from leaving the ground to the ball: enough for all of it, and only just enough to get a forehead there */ JUMP: 0.2, SNATCH: 0.06,
  /** he has made up his mind so long before he goes up: then he is on his way to it. Otherwise it counts how far it has come down meanwhile, metres: still at the top of his jump, no higher than his brow */ READY: 0.1, TOP: 2.05, BROW: 1.65,
  /** he flies backwards, to a ball that comes down behind him: from here on it tells, and that fast he only just gets there */ BACK: 2, FALL: 6,
  /** share of the corner he loses with nothing behind it */ SHUT: 0.4,
  /** the button let go so early in the bar heads it down, from HIGH on it goes up; so many metres lie between the two at the goal line */ LOW: 0.2, HIGH: 0.4, DOWN: 0.9,
};
/** a header, and how many seconds he is ahead of the ball with it: some if the button was down before it came, far behind if he never meant to go for it. `near` = he does not go to the ball, it comes to him.
 *  At goal: `late` = 0 a full jump .. 1 none at all, `low` = 0 up into the goal .. 1 down to the grass, `live` = a person's, his arrows and his button still count */
export interface Nod extends KickPlan { lead?: number; near?: boolean; late?: number; low?: number; live?: boolean }
/** He goes up now and heads it in `T` seconds, `y` metres up, `since` seconds after he has made up his mind: 0 = in time .. 1 = far too late, with no jump behind it, or it had already dropped on him when he thought of it */
export const tardy = (T: number, y: number, since: number) => Math.max(smooth(HEAD.JUMP, HEAD.SNATCH, T), smooth(HEAD.READY, 0, since) * smooth(HEAD.TOP, HEAD.BROW, y));
/** how much of what happens is his own doing when he has had `seen` seconds: 0 = it hits him .. 1 = he does what he wants */
export const wits = (seen: number) => smooth(REFLEX.BLIND, REFLEX.FREE, seen);
/** a ball in the air and a man in its way: `by` = how near it comes to the middle of him, `t` = seconds until it touches him, less than 0 if it is past that, (x, z) = from the middle of him to the ball at that moment, `mid` = seconds until it is nearest to the middle of him, from then on it leaves him, `out` = until it would be out of him again on the other side. Null when it is not coming */
export function impact(b: Ball, p: Pl) {
  const x = b.x - p.x, z = b.z - p.z, vx = b.vx - p.vx, vz = b.vz - p.vz, a = vx * vx + vz * vz, c = x * vx + z * vz; if (a < 9) return null; const by = Math.sqrt(Math.max(0, x * x + z * z - (c * c) / a)), t = (-c - Math.sqrt(Math.max(0, a * (REFLEX.SKIN * REFLEX.SKIN - by * by)))) / a;
  return { by, t, mid: -c / a, out: (-2 * c) / a - t, x: x + vx * t, z: z + vz * t };
}
/** how it comes off him; (x, z) as above. He shrinks back from it, so only half of his own pace goes into it. A ball that comes down nearer to the middle of him than his skin lands on top of his head and hops off it */
export function rebound(b: Ball, p: Pl, x: number, z: number): [number, number, number] {
  const R = REFLEX, l = hypot(x, z) || 1, dome = Math.sqrt(Math.max(0, 1 - Math.pow(l / R.SKIN, 2))) * smooth(R.BROW, R.CROWN, b.y), u = b.y < R.CHIN ? 0 : clamp((b.y - R.BROW) * 2.2, dome || -0.2, 0.6), c = Math.sqrt(1 - u * u) / l, hx = p.vx * 0.5, hz = p.vz * 0.5, vx = b.vx - hx, vz = b.vz - hz, e = Math.min(0, (vx * x + vz * z) * c + b.vy * u) * (R.SLIP + R.BOUNCE);
  return [vx * R.SLIP - e * x * c + hx, Math.min(R.LOOP, b.vy * R.SLIP - e * u), vz * R.SLIP - e * z * c + hz];
}
/** how fast he heads it that way: at goal with all he has, otherwise with more feeling */
export const nodPace = (p: Pl, k: KickPlan, a: number) => ((k.plain ? 11 : 16) + k.power * 7) * (1 - 0.3 * awkward(p, k, a));
/** a nod to somebody on the run gets the pace it takes to reach him (`v`), as long as his body is behind it. From `STRAIN` radians off his chest on that fades, and as far round as his head goes there is only what
 *  the neck gives: it comes down short of him. Returns the share of `v` that is left */
const STRAIN = 0.85;
export function strain(p: Pl, k: KickPlan, a: number, v: number) { const own = nodPace(p, k, a); return v > own ? lerp(1, own / v, smooth(STRAIN, most(k), Math.abs(off(p, k, a)))) : 1; }
/** the way it leaves a head that was late for it: from where it comes off him (`raw`) his neck takes it to where he wants it, or as far towards it as it goes, past his face and not round the back: the further the more of it is his own doing (`c`).
 *  The same for a boot at a ball that has been knocked off it. One that a body has stopped dead in front of him comes off him no way at all: to ask for its angle there is to ask the pitch, and the same strike would lean towards the same touchline at either end */
export function nudge(p: Pl, k: KickPlan, raw: number[], want: number, c: number) {
  const a = Math.atan2(raw[0], raw[2]), m = lerp(REFLEX.NECK, Math.PI, Math.max(c * c, byFoot(k.kind) ? smooth(REFLEX.DEAD, 0, hypot(raw[0], raw[2])) : 0)); return Math.abs(wrapPi(want - a)) <= m ? want : a + m * Math.sign(off(p, k, want) - off(p, k, a));
}
/** A FIRTINA is hit with all he has. That he meets it dead in the middle all the same he owes to the goal in front of him. From out wide that is a slit: he is no more exact than anybody who swings that hard,
 *  and a ball not quite met in the middle swims no more than any other long drive. [in a slit, with the goal open in front of him]: SPREAD = share of the spread of a full swing, SWIM = metres to either side.
 *  Radians between the posts: SLIT = no more to see than that, OPEN = all he needs */
export const STORM = { SPREAD: [1, 0.45], SWIM: [0.24, 0.34], SLIT: 0.105, OPEN: 0.26 } as const;
/** how much of the goal he has in front of him, `away` metres from its line and `z` metres off the middle: 0 = a slit .. 1 = all he needs */
export const sighted = (away: number, z: number) => smooth(STORM.SLIT, STORM.OPEN, Math.atan2(F.GW - z, away) - Math.atan2(-F.GW - z, away));
/** What his body takes away from a strike that goes the way `a`, each of them 0..1: hips not round, no firm footing, somebody's shoulder in him or no balance left, on his way back from it; `all` = the lot in one number.
 *  `rise` = metres it goes higher because he leans back or stretches for it, below 0 when he is over the ball */
export function posture(b: Ball, p: Pl, k: Nod, a: number) {
  const s = Math.sin(a), c = Math.cos(a), r = p.rub, foot = byFoot(k.kind), head = k.kind === 'header', aw = awkward(p, k, a), shoved = clamp01(0.5 * r.press * Math.max(0, -r.edge) + 0.7 * smooth(0.85, 0.3, r.poise));
  const back = foot ? smooth(0.8, 4, -(p.vx * s + p.vz * c)) : head ? smooth(HEAD.BACK, HEAD.FALL, -(p.vx * s + p.vz * c)) : 0, loose = head ? Math.max(k.late ?? 0, 0.8 * back) : unsteady(b, p, k, a), far = foot ? (b.x - p.x) * s + (b.z - p.z) * c - 0.46 : 0 /* m further ahead of him than a ball that lies right */;
  return { aw, loose, shoved, back, rise: 0.25 * back + 0.9 * clamp(far - 0.1, 0, 0.4) - 0.5 * clamp(-far - 0.1, 0, 0.3), all: 1 - (1 - aw) * (1 - 0.8 * loose) * (1 - 0.8 * shoved) * (1 - 0.6 * back) };
}
export const STEADY: ReturnType<typeof posture> = { aw: 0, loose: 0, shoved: 0, back: 0, rise: 0, all: 0 };
/** After a shot. The leg takes hips and trunk along: who has put everything into it goes on over his standing foot and comes down on the one he has struck with, who has only guided it stops there. Without balance he
 *  falls away over the standing foot. Returns how hard he brakes meanwhile, m/s² */
export function carryOn(p: Pl, k: KickPlan, dt: number): number {
  const t = p.t - k.at, w = smooth(0.14, 0.02, t) * dt, s = Math.sin(p.aim), c = Math.cos(p.aim), go = k.drive ?? 0, off = k.forced ?? 0, on = p.vx * s + p.vz * c < 8.4 ? 32 * go * w : 0, by = 24 * off * w * footed(p);
  p.vx += s * on - c * by; p.vz += c * on + s * by; return lerp(10, 4.5, smooth(0.22, 0.06, t) * Math.min(1, Math.max(go, off * 0.7)));
}

/** has he headed it, or has it only hit him? He has, if he had a moment for it, gets it round to where a head can play it, and gives it no less than it brings along */
export function headed(p: Pl, k: KickPlan, raw: number[], want: number, c: number) {
  if (c < REFLEX.OWN) return false; const w = leave(p, k, want), h = nudge(p, k, raw, w, c); return Math.abs(off(p, k, h)) <= most(k) + 1e-6 && c * nodPace(p, k, w) * Math.cos(h - w) >= (1 - c) * (raw[0] * Math.sin(h) + raw[2] * Math.cos(h));
}
