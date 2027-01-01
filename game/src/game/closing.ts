import { clamp, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import { sight } from './sight.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * A man is through and only the keeper is left. He cannot save what he does not cover, so he comes off his line on the way that halves the goal and goes along with the man
 * sideways. What he must not do is still be running when it is struck: with the ball at the other one's feet he comes in short steps, only while it has run away from them he
 * hurries. All he goes by is what can be seen, and that a moment late: where the man was running, where his hips pointed, that his leg has gone back. No button, no aim.
 * Whoever keeps his way is read. Whoever turns late finds him on the wrong foot, whoever waits until he is far out can lift it over him or roll it across.
 */
const CLOSE = {
  /** metres from goal at which he begins to come, and at which he is as far out as he wants to be */ FROM: 28, FULL: 15,
  /** the share of the way to the ball he comes, never further than that from his line, and never nearer to the ball, metres */ SHARE: 0.66, MOST: 7.4, GAP: 3,
  /** seconds he is ahead of the man's run with his own: as much as his feet are behind his head. Any more and he stands beside the right place, on the wrong foot when that one turns back */ LEAD: 0.21, /** nearer than this and at the man's feet the ball can be struck at any time: metres, and the share of his pace he then still comes with */ REACH: 0.95, NEAR: 11, CALM: 0.55,  /** seconds until something the other one's body does gets through to him: the poorest and the best */ SLOW: 0.12, QUICK: 0.06,
  /** a defender that near on the goal side of the man leaves nothing to come out for; from there on he is alone with him */ HELP: 4.8, ALONE: 7,
};
/** how well he knows this trade, 0..1. On KOLAY the rival's keeper has still to learn it, on ZOR he is a master */
export const craft = (S: Sim, p: Pl) => (S.rival(p.team) ? lerp(0.35, 1, S.hard) : 0.75);
/** seconds between what the man does and what this keeper knows of it */
export const lag = (S: Sim, p: Pl) => lerp(CLOSE.SLOW, CLOSE.QUICK, craft(S, p));

// ------------------------------------------------------------------ what he has seen
/** looks that are kept, thirty a second: longer than anybody's lag */
const KEPT = 10;
/** a leg on its way to the ball: meant, or only for show */
type Leg = 'shot' | 'sham' | '';
/** one man, look by look: when, which way his hips pointed, and what his leg was at */
interface Eyes { of: Pl; t: number[]; face: number[]; leg: Leg[] }
const eyes = new WeakMap<Pl, Eyes>();
/** both are on their way until the boot has struck the ball or has stopped at it */
const winds = (o: Pl): Leg => (o.state === 'kick' ? (o.kick && !o.kick.done && o.t >= 0 ? 'shot' : '') : o.state === 'trick' && o.trick === 'sham' && !o.ploy?.away ? 'sham' : '');
/** once per decision: he has his eyes on the man with the ball */
export function observe(S: Sim, p: Pl, o: Pl) {
  let e = eyes.get(p); if (!e) eyes.set(p, (e = { of: o, t: [], face: [], leg: [] })); const { t, face, leg } = e; if (e.of !== o || S.now - (t.at(-1) ?? -9) > 0.1) { e.of = o; t.length = face.length = leg.length = 0; }      // somebody else, or he has looked away
  if (t.at(-1) === S.now) return; t.push(S.now); face.push(o.face); leg.push(winds(o)); if (t.length > KEPT) { t.shift(); face.shift(); leg.shift(); }
}
/** Hips tell him something once they have come to rest: all of it when they turn no faster than STILL, nothing from TURN on, rad/s. The same for where he goes (`close`) and for the step he takes when the leg goes back (`points` in keeper.ts) */
export const HIPS = { STILL: 1, TURN: 2.5 };
/** where the man's hips pointed when he last got a clear picture of them, and how fast they were turning then, rad/s. Null: he has not looked at him for long enough */
export function hips(S: Sim, p: Pl, o: Pl): { face: number; turn: number } | null {
  const e = eyes.get(p); if (!e || e.of !== o) return null; const { t, face } = e, T = S.now - lag(S, p); let i = t.length - 1; while (i > 0 && t[i] > T) i--; if (i < 1 || t[i] > T) return null;
  const n = Math.min(i + 1, t.length - 1), u = n > i ? clamp((T - t[i]) / (t[n] - t[i]), 0, 1) : 0; return { face: wrapPi(face[i] + wrapPi(face[n] - face[i]) * u), turn: Math.abs(wrapPi(face[i] - face[i - 1])) / (t[i] - t[i - 1]) };
}
/** the leg has gone back, long enough ago for him to have seen it */
export const swings = (S: Sim, p: Pl, o: Pl) => o.state === 'kick' && !!o.kick && !o.kick.done && o.t >= lag(S, p);
/** It is a sham: what he sees of it. A leg that was meant when it went back is still a shot to him for as long as his eyes need, and just as late he sees that the boot has stopped at the ball */
export function shams(S: Sim, p: Pl, o: Pl): Leg {
  const e = eyes.get(p), T = S.now - lag(S, p); if (o.state !== 'trick' || o.trick !== 'sham' || !e || e.of !== o) return ''; for (let i = e.t.length - 1; i >= 0; i--) if (e.t[i] <= T) return e.leg[i]; return '';
}

// ------------------------------------------------------------------ where he goes
/** 0 = one of his own is still between the man and the goal .. 1 = there is only him */
export function alone(S: Sim, p: Pl, o: Pl): number {
  const d = S.dir[p.team]; let near = 99; for (const q of S.ps) if (q.team === p.team && q !== p && !q.off && q.state !== 'down' && (q.x - o.x) * d < 0.4) near = Math.min(near, hypot(q.x - o.x, q.z - o.z)); return smooth(CLOSE.HELP, CLOSE.ALONE, near);
}
/** He goes for the place from which both posts are equally far, `lone` = how much this is his alone, (hx, hz) = where he would stand otherwise */
export function close(S: Sim, p: Pl, o: Pl, lone: number, hx: number, hz: number) {
  const b = S.ball, d = S.dir[p.team], gx = -d * F.HX, k = craft(S, p), e = sight(S, p, o, k), near = hypot(b.x - p.x, b.z - p.z), T = CLOSE.LEAD * k * smooth(3, CLOSE.NEAR, near) /* from close up it can come at any moment: then what counts is the ball as it lies */;
  // his hips go round before his run does: whoever looks at them does not run on with a man who has turned. While they still spin they say nothing, and he goes on with the run he has seen: his weight is on that side when it is struck to the other one
  const h = hips(S, p, o), v = hypot(e.vx, e.vz), sure = h ? k * (1 - smooth(HIPS.STILL, HIPS.TURN, h.turn)) : 0, x = b.x + (h ? lerp(e.vx, Math.sin(h.face) * v, sure) : e.vx) * T, z = b.z + (h ? lerp(e.vz, Math.cos(h.face) * v, sure) : e.vz) * T;
  // from the ball halfway between the two posts: with a man out wide that is nearer to the first post than the middle of the goal is
  const ax = gx - x, an = Math.atan2(-F.GW - z, Math.abs(ax)), af = Math.atan2(F.GW - z, Math.abs(ax)), a = (an + af) / 2, ux = Math.cos(a) * -d, uz = Math.sin(a), L = Math.abs(ax) / Math.max(0.2, Math.cos(a));
  const out = Math.min(L * CLOSE.SHARE, CLOSE.MOST, Math.max(0.6, L - CLOSE.GAP)), w = lone * lerp(0.35, 1, k) * smooth(CLOSE.FROM, CLOSE.FULL, hypot(b.x - gx, b.z)), dx = lerp(hx, x + ux * (L - out), w) - p.x, dz = lerp(hz, z + uz * (L - out), w) - p.z;
  // forward and sideways are two different things: sideways he stays with the man at all times, forward only as far as he can still stop
  const free = hypot(b.x - o.x, b.z - o.z) > CLOSE.REACH || near > CLOSE.NEAR, f = -(dx * ux + dz * uz), s = dz * ux - dx * uz, ahead = clamp(f * 1.1, near < CLOSE.NEAR ? 0 : -0.5, free ? 1 : CLOSE.CALM), beside = clamp(s * 1.8, -1, 1), l = Math.max(1, hypot(ahead, beside));
  p.wx = (-ux * ahead - uz * beside) / l; p.wz = (-uz * ahead + ux * beside) / l; p.run = free && f > 1.4 && near > 6;
}
/** The ball is past him. No use in standing there with his arms out: he turns and runs for the place where he gets between it and the goal again */
export function recover(S: Sim, p: Pl) {
  const b = S.ball, gx = -S.dir[p.team] * F.HX, x = b.x + b.vx * 0.3, z = b.z + b.vz * 0.3, dx = lerp(x, gx, 0.5) - p.x, dz = lerp(z, 0, 0.5) - p.z, l = hypot(dx, dz) || 1; p.shuffle = false; p.run = l > 0.8; const k = Math.min(1, l * 1.5) / l; p.wx = dx * k; p.wz = dz * k;
}

// ------------------------------------------------------------------ how he stands when it is struck
/** Weight. Metres a step he is on already saves him on that side for every m/s, seconds it costs him to get back out of it, and seconds for every m/s he still comes forward with, but for the first one.
 *  Above KOLAY keepers push off out of that step instead of stopping first: on ZOR they take that share of its pace along until the ball is there, for so many seconds at most. A shot from in front passes him right where that step
 *  leads (FRONT): half of the way his feet would have made anyway is his, the other half goes into the push. For one from the wing he has to go up or down the pitch as well, less of it helps him (CARRY) */
const WEIGHT = { WITH: 0.03, AGAINST: 0.045, FORWARD: 0.03, FRONT: 0.5, CARRY: 0.3, LONGEST: 0.35 };
/** arms and legs spread, both feet down: metres either side that are his already. Only from near, further away he stays compact and free to dive; m from the man who strikes. On KOLAY his hands
 *  hang down again from FAR on, on ZOR he stands set with his arms out as far away as SET */
const BIG = { WIDE: 0.8, NEAR: 6, FAR: 9, SET: 15 };
/** A ball struck hard, by its pace, m/s, from where it tells to where it tells in full, and how many seconds later he gets going for it at most. Whoever still has to learn his trade is late for a FIRM one already (RAW), an ABLE keeper (`craft`)
 *  is not. A master stands wider and pushes off out of his step: for a really CLEAN strike he first has to pull himself together (WIDE). Both only up to NEAR, metres to the man who strikes, from FAR on he has the time to
 *  get behind it. What comes straight at him hits him all the same */
const HARD = { FIRM: [22.5, 25], CLEAN: [26, 30], ABLE: 0.75, RAW: 0.08, WIDE: 0.045, NEAR: 14, FAR: 20 } as const;
/** At full stretch his fingers get to a ball his palms do not: from the middle of the palm they go on for 0.12 m, and half of the ball's radius on them is enough to turn it. So many metres MORE. Only a body that is on its way there already comes out
 *  that long, from and in full with a STEP of so many m/s towards the ball. Whoever stands or steps the other way has to push off first. NEAR, FAR: metres to the man who strikes. From close up nobody gets that long in time, from far off he gets there with
 *  his palms. A hand is as long on ORTA as on ZOR (`S.hard` from ABLE on), only on KOLAY he does not get it out. For one from the wing, a penalty and a FIRTINA, which bends fingers back, there is none of it */
const TIPS = { MORE: 0.175, STEP: [0.3, 1.2], NEAR: [6, 9], FAR: [18, 22], ABLE: 0.6 } as const;
/** what his balance makes of a ball `dz` metres beside him that is there in T seconds: how much less he has to stretch for it, how much later he gets going, and how many metres further than his palms his fingertips get in a dive (`tips`).
 *  `wing` = how much it comes from the side, 0..1 */
export function poise(S: Sim, p: Pl, by: Pl, dz: number, T: number, wing: number): { less: number; late: number; tips: number } {
  const k = craft(S, p), away = hypot(by.x - p.x, by.z - p.z), v = Math.sign(dz) * p.vz, forward = p.vx * S.dir[p.team], still = 1 - smooth(1, 3, hypot(p.vx, p.vz)), near = 1 - smooth(BIG.NEAR, lerp(BIG.FAR, BIG.SET, S.hard), away);
  const carry = lerp(WEIGHT.CARRY * S.hard, WEIGHT.FRONT * Math.sqrt(S.hard) /* ORTA knows most of it already */, 1 - wing), step = Math.max(WEIGHT.WITH, carry * Math.min(T, WEIGHT.LONGEST)), pace = hypot(S.ball.vx, S.ball.vz), raw = Math.max(0, 1 - k / HARD.ABLE), master = Math.max(0, (k - HARD.ABLE) / (1 - HARD.ABLE));
  const hard = (HARD.RAW * raw * smooth(...HARD.FIRM, pace) + HARD.WIDE * master * smooth(...HARD.CLEAN, pace)) * (1 - smooth(HARD.NEAR, HARD.FAR, away));
  const tips = S.ball.hot > 0 ? 0 : TIPS.MORE * smooth(0, TIPS.ABLE, S.hard) * (1 - wing) * smooth(...TIPS.STEP, v) * smooth(...TIPS.NEAR, away) * (1 - smooth(...TIPS.FAR, away));
  return { less: Math.max(0, v) * step + BIG.WIDE * k * still * near, late: Math.max(0, -v) * WEIGHT.AGAINST + Math.max(0, forward - 1) * WEIGHT.FORWARD + hard, tips };
}
