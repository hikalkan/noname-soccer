import { clamp, clamp01, dampAngle, hypot, lerp, smooth, type Rng } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import { plan, reachTime } from './keeper.ts';
import type { Sim } from './sim.ts';
import { Tell } from './tell.ts';
import type { Pl } from './types.ts';

/*
 * The duel at the mark [14], one set of rules for both sides, in the match and in the shoot-out.
 * Taker: the ball goes where he looks, and his body shows where he looks. Early gives the corner away, late may not get there in time.
 * Keeper: the right side needs the right moment. Gone too soon he is seen, too late he is short, on his toes he only gets what comes near him.
 * Distance to the ball against its time of flight decides a save, so a clean strike into the corner pays, and nothing is ever certain.
 * Neither of them knows more than he has seen of the other's body (tell.ts) and what that side did the last times.
 */
/** seconds of run-up before the leg swings: always the same, so that it can be learned */
export const RUN = 0.62;
/** how fast the eyes wander along the goal: from the middle to a post in a little under half a second */
export const GLIDE = 2.3;
/** from the middle of the goal to the last spot a clean strike is put */
export const WIDE = F.GW - 0.45;
/** A computer's keeper edges over to the side he is sure of, metres: nearer to that corner, further from the other one, and the taker can see it. With his weight on that foot he gets off the ground later, seconds */
const LEAN = 0.22, HEAVY = 0.038;
/** height of the shot for the power behind it: reticle and ball share it */
export const rise = (power: number) => lerp(0.25, 2.15, Math.pow(power, 1.25));
/** the referee's place: beside the goal, across from the assistant on that line, clear of the shot, of a parry and of the lens */
export const refSpot = (end: number) => ({ x: end * (F.HX - 1.6), z: end * 7.6, face: Math.atan2(end * (1.6 - F.SPOT), end * -7.6) });
/** the lens looks over the shoulder he does not run up from: ball, taker and keeper side by side */
export const lens = (end: number, side: number) => ({ x: end * (F.HX - F.SPOT - 7.6), y: 2.35, z: end * side * 1.5, lx: end * (F.HX - F.SPOT * 0.45), ly: 0.75, lz: 0 });

/** left, middle, right as the taker sees them */
const zone = (z: number) => (Math.abs(z) < 0.9 ? 0 : Math.sign(z));
const draw = (w: number[], R: Rng) => { const x = R.next() * (w[0] + w[1] + w[2]); return x < w[0] ? -1 : x < w[0] + w[1] ? 0 : 1; };
/** what somebody did lately weighs more than what he did at first */
const learn = (m: number[], side: number) => { for (let i = 0; i < 3; i++) m[i] = m[i] * 0.8 + (i === side + 1 ? 1 : 0); };

/** the ball is on the spot, everybody stands in his place */
export function duelOn(S: Sim, taker: Pl) {
  const R = S.rng, h = S.hard, gk = S.gk(1 - taker.team), end = Math.sign(S.goalX(taker.team)), ai = (t: number) => !S.manned(t), lag = lerp(0.28, 0.18, h);
  const fake = ai(taker.team) && R.chance(lerp(0.08, 0.28, h)), hasty = lerp(0.4, 0.08, h), x = ai(gk.team) ? R.next() : 1;      // one roll says whether this keeper is a hasty one, and how much
  S.pk = { taker, gk, end, lens: taker.z * end > 0 ? -1 : 1, look: 0, aim: 0, gkSees: new Tell(lag, 0.3), takerSees: new Tell(lag, 0.25), tell: lerp(0.56, 0.36, h), fake, saw: false, side: null, at: 0, nerve: x < hasty ? lerp(0.7, 1.3, x / hasty) : Infinity, t: -1, hit: -1, gone: false, fine: false, why: '' };
}
/** a computer's taker picks a corner, rather not the one this keeper likes; now and then his nerves put it too close to the post. Returns the power */
export function choose(S: Sim): number {
  const k = S.pk!, R = S.rng, h = S.hard, m = S.tend.dive[k.gk.team], q = lerp(0.1, 0.7, h), s = draw([1 / (1 + m[0] * q), 0.2 / (1 + m[1] * q * 2), 1 / (1 + m[2] * q)], R) * k.end;
  k.aim = !s ? R.range(-0.1, 0.1) : s * (R.chance(lerp(0.1, 0.05, h)) ? R.range(1.05, 1.18) : R.range(lerp(0.36, 0.76, h), lerp(0.88, 1, h))); return R.range(0.4, 0.86);
}

/** every step from the whistle until the ball has been dealt with */
export function duel(S: Sim, dt: number) {
  const k = S.pk!, t = k.taker, g = k.gk, K = t.kick, R = S.rng, h = S.hard;
  if (k.t >= 0) { // struck
    k.t += dt; if (!k.gone && S.phase === 'play') { if (k.side === null && k.t > 0.2) k.side = 0; if (k.side !== null && k.t > (k.side ? 0.04 : 0.14)) dive(S); }
    else if (!S.so && S.phase === 'play' && k.t > 1.7 && (S.ball.x * k.end < F.HX - 18 || k.t > 5)) S.pk = null; return;
  }
  const left = K && !K.done ? K.at - t.t : 9 /* until boot meets ball */; k.takerSees.see(g.z, dt);
  if (S.manned(t.team)) k.look = k.aim;
  else if (K) {
    if (!k.saw && left < 0.3) { k.saw = true; const s = k.takerSees.side; if (s && R.chance(lerp(0.12, 0.6, h) * smooth(0, 0.2, Math.abs(s)))) { k.aim = -Math.sign(s) * Math.max(0.6, Math.abs(k.aim)); k.fake = false; k.why = 'early'; } }      // the keeper has stepped over: the other corner is open
    const to = left > k.tell ? 0 : k.fake && left > 0.16 ? -k.aim : k.aim; k.look += clamp(to - k.look, -dt * 7, dt * 7);
  }
  k.gkSees.see(k.look, dt);
  const yaw = Math.atan2(k.end * F.SPOT, k.look * 4.8); t.lookBall = false; if (K) t.aim = yaw; else t.face = dampAngle(t.face, yaw, 9, dt);
  if (S.phaseT > k.nerve) { // over to one side for a moment, back on his toes, over again: the strike finds him somewhere, and nobody can wait until he is sure of it
    if (k.side === null) { const m = S.tend.shot[t.team]; k.side = draw([1 + m[0], 0, 1 + m[2]], R) * k.end; k.at = S.now; k.nerve = S.phaseT + 1.2; } else { k.side = null; k.nerve = S.phaseT + 0.3; }
  }
  if (g.state === 'move') { // he stands in the middle of his line on both feet. A decision shows, and so does what a computer's keeper believes he has read
    const s = S.manned(g.team) ? 0 : k.gkSees.side, z = k.side ? k.side * (k.nerve < Infinity ? 0.55 : 0.35) : s * LEAN; g.wx = 0; g.wz = clamp((z - g.z) * 4, -0.55, 0.55); g.run = false; g.shuffle = true;
  }
}
/** boot has met ball: a computer's keeper makes up his mind */
export function struck(S: Sim, fine: boolean) {
  const k = S.pk; if (!k) return; const R = S.rng, h = S.hard, m = S.tend.shot[k.taker.team]; k.t = 0; k.hit = S.now; k.fine = fine; k.taker.lookBall = true;
  if (k.side === null && !S.manned(k.gk.team)) { // he trusts his eyes, the more the longer the man has looked there, or goes by what this side likes. Has he seen nothing, his eyes tell him to stay
    const q = lerp(0.8, 1.15, h), s = k.gkSees.side; if (R.next() < lerp(0.03, 0.12, h) + lerp(0.2, 0.34, h) * smooth(0.1, 1.1, Math.abs(s))) { k.side = Math.sign(s); if (Math.abs(s) > 0.2) k.why = 'read'; } else { k.side = draw([1 + m[0] * q, 0.34 + m[1] * q, 1 + m[2] * q], R) * k.end; if (m[k.side * k.end + 1] > 1) k.why = 'habit'; }
  }
  learn(m, zone(S.reach(k.end * (F.HX - 0.6))?.z ?? 0) * k.end);      // where it really goes is for the next time
}
/** he goes, or stands up big in the middle */
function dive(S: Sim) {
  const k = S.pk!, p = k.gk, b = S.ball, R = S.rng, d = S.dir[p.team], you = S.manned(p.team), s = k.side ?? 0, c = S.reach(p.x + d * 0.5), G = S.reach(k.end * F.HX); k.gone = true; learn(S.tend.dive[p.team], s * k.end); if (!c || !G || !b.shot) return;
  const dz = c.z - p.z, need = Math.abs(dz), sg = dz < 0 ? -1 : 1, wait = k.hit - k.at, off = Math.abs(G.z) > F.GW + 0.1 || G.y > F.GH + 0.1, on = !s || dz * s > 0.35;
  // seconds in hand: whoever goes has started before the strike, whoever waits has to see it first
  const lead = !s ? -0.15 : !you ? lerp(0.2, 0.268, S.hard) - (k.nerve < Infinity ? 0 : HEAVY * Math.abs(k.gkSees.side)) : wait > 0.5 ? 0.16 : wait > 0.16 ? lerp(0.25, 0.16, (wait - 0.16) / 0.34) : wait > -0.07 ? 0.265 : lerp(0.24, 0.1, clamp01((-0.07 - wait) / 0.13));
  // a clean strike leaves the boot without a warning
  const m = k.t + c.t + lead - (k.fine ? 0.03 : 0) - reachTime(need, c.y), ok = on && !off && R.next() < smooth(-0.16, 0.1, m) * 0.9, was = k.why;      // a storm shot needs no favours: it is there sooner
  k.why = ok ? (!s ? 'stood' : you ? (wait < 0.16 && wait > -0.07 ? 'timed' : '') : was === 'read' || was === 'habit' ? was : '') : !s ? (need > 0.9 ? 'stood' : 'short') : !on ? (was === 'early' ? 'early' : 'wrong') : you && wait < -0.07 ? 'late' : 'short';
  const z = ok ? c.z : !on ? s * 2.6 : !s && need > 1.25 ? p.z + sg * 1.25 : c.z - sg * Math.min(need * 0.6, lerp(0.35, 0.85, clamp01(-m / 0.15)));
  p.face = d > 0 ? Math.PI / 2 : -Math.PI / 2; plan(S, p, Math.max(0.15, c.t), c.x, on ? clamp(c.y, 0.12, 2.5) : 0.9, z, !ok ? 'miss' : hypot(b.vx, b.vz) < 24.5 && need < 2.2 && R.chance(0.5) ? 'catch' : need > 2.2 || c.y > 1.9 ? 'tip' : 'parry', !off);
}
/** on his line there is little room behind the hands: a ball he turns away has to clear post or bar before it is over the line */
export function offLine(S: Sim) {
  const b = S.ball, R = S.rng, e = Math.sign(b.x), sd = Math.sign(b.z) || 1, room = Math.max(0.1, F.HX - Math.abs(b.x) - 0.28);
  if (b.y > 1.7) { b.vy = R.range(5.6, 6.6); b.vx = e * Math.min(2.8, (b.vy * room) / Math.max(0.2, F.GH - b.y)); b.vz = b.vz * 0.15 + sd * R.range(0.4, 1.6); }
  else { b.vz = sd * R.range(8, 11); b.vx = e * Math.min(3.6, (Math.abs(b.vz) * room) / Math.max(0.3, F.GW - Math.abs(b.z))); b.vy = R.range(0.6, 2.4); }
}
