import { clamp, clamp01, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { goWith, prepares } from './cushion.ts';
import { crossed } from './diving.ts';
import { chase, DRIB } from './dribble.ts';
import { F } from './field.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/**
 * The first touch of a person. Whoever holds an arrow while the ball arrives does not kill it at his feet but plays it into the space he points at
 * and goes after it. From the touch until he has caught up with it nothing holds the ball: it rolls, he runs. A foot only gets it as far round as
 * the hips allow, so he opens them while he waits; a hard ball, a turn against his body, a rival leaning on him make it less exact and less far
 * round. Without an arrow, or with a button that is waiting for the ball, he takes it close as ever. Radians, metres, seconds.
 */
export const FIRST = {
  /** as far round from where he faces as a foot plays it: at its worst, at its best. Any further and it would go through his standing leg */ CONE: [1.15, 2] as const,
  /** as far round as he opens up for a ball that is still on its way */ HALF: 1,
  /** the same for one out of the air, only with a rival about: all of it when that one is as near as the first, m, nothing any more from the second on. A little less than on the ground: his feet may turn him on by up to 11 degrees in the very step it gets to him, and then he still has to see it come */ ALOFT: 0.92, MARKED: [3, 4.5] as const,
  /** pace of the touch out of a stand, with E held, and what it is faster than he is when he is running already */ PACE: 4.4, SPRINT: 6, AHEAD: 0.7, FURTHER: 1.6, /** less space than this, 0..1, is none */ TIGHT: 0.25,
  /** a ball that comes after him: so far in front of him he wants it, m, and in so many seconds; so much room it needs to get past his legs, and for that he bends its way by no more than this share of its pace, and not towards a line that is so near */ FRONT: 0.3, PAST: 0.26, LEGS: 0.33, BENDS: 0.17, LINE: 1.2, /** it has to come nearer by so much, m/s, or he does not wait for it */ GAINS: 1,
  /** the middle of that ball comes no nearer to the middle of him than this, m, or than this share of the way to where it lies already; when it is at his heels the foot that has it turns it by up to this share of its pace for that, and it stays off the line by twice as much */ CLEAR: 0.2, KEEPS: 0.7, TURNS: 0.36,
  /** cosine between the ball's way and his run: from the first on it begins to be one that comes at his heels, from the second on it is. One from the side has met him before a foot could turn it, and swept away like that it would only be out of his reach */ HEELS: [0.75, 0.9] as const,
  /** by then he is so much faster that way than now, but no faster than he runs, jogging and with E held; how hard he brakes what is not the way he points, m/s2 (`steer` in sim.ts) */ GATHERS: 1.35, RUNS: [6, 8.4] as const, BRAKE: 25,
  /** as fast as it comes at him: up to here it is no trouble, from there on it is as much as he can do */ EASY: 10, FIERCE: 21,
  /** he has caught up with it; nobody runs after it for longer; the foot is still busy */ NEAR: 0.7, LONG: 1.1, LEAVES: 0.1, /** and for no longer than this does he run on beside one that a leg gets to and that has nothing left to get away from him with */ BESIDE: 0.7,
  /** so far has he to turn his arrow after the touch to want it back, less is only a bend in his run; so long his sole takes to stop it, then it follows his foot again */ MIND: 1, SOLE: 0.12,
};
/** a ball he has just played into space: by whom, since when, and how well he took it, 0..1; `past` = it came after him and he has let it run on */
export interface Opening { by: Pl; t: number; q: number; past: boolean; /** where he pointed then */ way: number; /** he has taken it out of the air */ high: boolean }

/** which way round for `turn` radians when both are as far: the side `lean` leans to already, without one over his strong foot */
const round = (p: Pl, turn: number, lean: number) => (Math.abs(turn) < 2.8 ? turn : Math.abs(turn) * (Math.abs(lean) > 0.05 ? Math.sign(lean) : p.left ? 1 : -1));

/** how well he can deal with it as it comes: pace, a stretch for it, a turn against his body, a rival on his back. 1 = all the time in the world */
function grasp(S: Sim, p: Pl, turn: number) {
  const b = S.ball, r = p.rub, hard = smooth(FIRST.EASY, FIRST.FIERCE, hypot(b.vx - p.vx, b.vz - p.vz)), back = smooth(1.2, 2.7, Math.abs(turn));
  return clamp01(1 + (p.skill - 0.8) * 0.4 - 0.4 * hard - back * (0.12 + 0.45 * hard) - 0.25 * smooth(0.6, 1.1, hypot(b.x - p.x, b.z - p.z)) - 0.35 * r.press - 0.5 * (1 - r.poise) - (p.daze > 0 ? 0.3 : 0));
}

/** `w` m/s to the left, seen along (ux, uz), and it goes towards a line that is no further away than `near` */
const nears = (b: Sim['ball'], ux: number, uz: number, w: number, near: number) => (F.HZ - Math.abs(b.z) < near && ux * w * b.z < 0) || (F.HX - Math.abs(b.x) < near && uz * w * b.x > 0);
/** m/s to his left, seen along (ux, uz): what the ball needs to get past his legs and not through them when it is level with him, T seconds from now. By then he runs that way himself, whatever he did before */
function aside(S: Sim, p: Pl, ux: number, uz: number, v: number, T: number): number {
  const b = S.ball, own = p.vx * uz - p.vz * ux, t = Math.min(T, Math.abs(own) / FIRST.BRAKE), off = (b.x - p.x) * uz - (b.z - p.z) * ux + (b.vx * uz - b.vz * ux) * T - (own - (Math.sign(own) * FIRST.BRAKE * t) / 2) * t;
  const w = Math.min(FIRST.BENDS * v, Math.max(0, FIRST.LEGS - Math.abs(off)) / T) * (Math.abs(off) > 0.02 ? Math.sign(off) : p.trap?.left ? 1 : -1);
  return nears(b, ux, uz, w, FIRST.LINE) ? 0 : w;
}
/** The same once more for a hard one that is at his heels already, `w` = what `aside` says. That one reckons with a ball that goes exactly where it is played and with time to bend it; here it is what the ball really does and how he really runs, to (wx, wz) m/s, and it may show that it goes right through him.
 *  Then the foot that has it turns it further in this one contact, by no more than `most` m/s to the side and to the side where less will do. It only turns it: it gives it no more pace than it had, or he would never see it again.
 *  Nearly always `w` is enough and stays as it is, and after the contact nothing pulls the ball any more. Returns the ball's way, m/s */
function clears(S: Sim, p: Pl, wx: number, wz: number, ux: number, uz: number, w: number, most: number): [number, number] {
  const b = S.ball, sent = (a: number): [number, number] => [b.vx + uz * a, b.vz - ux * a], first = sent(w), pace = hypot(first[0], first[1]), room = Math.min(FIRST.CLEAR, FIRST.KEEPS * hypot(b.x - p.x, b.z - p.z));
  const near = ([bx, bz]: [number, number]) => { // the nearest it gets to him within 0.3 s, between two steps as well: by then it is in front of him
    let x = b.x - p.x, z = b.z - p.z, vx = p.vx, vz = p.vz, least = hypot(x, z); for (let i = 0; i < 18; i++) {
      const dx = wx - vx, dz = wz - vz, k = Math.min(1, FIRST.BRAKE / 60 / (hypot(dx, dz) || 1)); vx += dx * k; vz += dz * k;
      const sx = (bx - vx) / 60, sz = (bz - vz) / 60, u = clamp01(-(x * sx + z * sz) / (sx * sx + sz * sz || 1)); least = Math.min(least, hypot(x + sx * u, z + sz * u)); x += sx; z += sz;
    } return least;
  };
  const side = w < 0 ? -1 : 1; let best = first, least = near(first); for (let a = 0.2; least < room && a <= most; a += 0.2) for (const s of [side, -side]) {
    if (nears(b, ux, uz, s * a, 2 * FIRST.LINE)) continue; const [x, z] = sent(s * a), k = Math.min(1, pace / (hypot(x, z) || 1)), to: [number, number] = [x * k, z * k], d = near(to); if (d > least) { least = d; best = to; }
  }
  return best;
}

/** He has it and points somewhere: the ball gets its new way here and now, from what he gives it, what is left of the way it came and what his run adds */
export function openUp(S: Sim, p: Pl, mx: number, mz: number, sprint: boolean): Opening | null {
  if (hypot(mx, mz) < 0.3 || !p.idx) return null;
  const b = S.ball, side = (b.x - p.x) * Math.cos(p.face) - (b.z - p.z) * Math.sin(p.face), turn = round(p, wrapPi(Math.atan2(mx, mz) - p.face), side), q = grasp(S, p, turn), cone = lerp(FIRST.CONE[0], FIRST.CONE[1], q);
  const a = p.face + clamp(turn, -cone, cone) + S.rng.gauss() * lerp(0.16, 0.015, q), ux = Math.sin(a), uz = Math.cos(a), along = p.vx * ux + p.vz * uz, short = clamp01((Math.abs(turn) - cone) / 1.2);
  // a rival there where it would go, or at his side: no space to play it into. The less there is the nearer he keeps it, and with none at all he kills it and has it at his feet. Out of the air it drops, and at the line he does not play it out
  const foe = 1 - p.team, free = smooth(1.5, 4.5, Math.min(S.space(p.x, p.z, foe) + 1.2, S.space(b.x + ux * 1.8, b.z + uz * 1.8, foe))), pace = sprint ? FIRST.SPRINT : FIRST.PACE, more = sprint ? FIRST.FURTHER : FIRST.AHEAD; if (free < FIRST.TIGHT) { b.vx = p.vx; b.vz = p.vz; return null; }
  const least = pace * lerp(0.55, 1, free); let v = Math.max(least, along + more * free) * (1 - 0.45 * short); if (b.y > 0.5) v = Math.min(v, Math.max(3.4, along + 0.4));
  // It comes after him: with hardly more than his own pace it would stay at his heels. He lets it run on past him and into his stride, and it has that from the pass, he gives it none
  const back = (p.x - b.x) * ux + (p.z - b.z) * uz, came = b.vx * ux + b.vz * uz, past = !S.soft && back > -FIRST.FRONT && came > along + more * free ? smooth(1.5, 4, along) /* a man who stands turns with it instead */ : 0, own = Math.min(along * FIRST.GATHERS, FIRST.RUNS[sprint ? 1 : 0] * p.speed), slows = Math.max(0, along - own);
  const heels = past && smooth(FIRST.HEELS[0], FIRST.HEELS[1], (b.vx * p.vx + b.vz * p.vz) / (hypot(b.vx, b.vz) * hypot(p.vx, p.vz) || 1));      // as it came, before his foot changes anything about it
  if (past) v = lerp(v, Math.max(least, Math.min(came, own + Math.max(0, back + (slows * slows) / (2 * FIRST.BRAKE) + FIRST.FRONT * free) / FIRST.PAST)), past);
  const room = Math.min(ux ? (F.HX - Math.sign(ux) * b.x) / Math.abs(ux) : 99, uz ? (F.HZ - Math.sign(uz) * b.z) / Math.abs(uz) : 99); v = Math.min(v, Math.max(2.4, along, Math.sqrt(2 * S.fric() * Math.max(0, room - 0.6))));
  const slip = lerp(0.2, 0.02, q), carry = 0.35, rx = b.vx - p.vx, rz = b.vz - p.vz; b.vx = ux * v + (p.vx - ux * along) * carry + rx * slip; b.vz = uz * v + (p.vz - uz * along) * carry + rz * slip;
  if (past && back > 0) { const k = own / hypot(mx, mz); [b.vx, b.vz] = clears(S, p, mx * k, mz * k, ux, uz, past * aside(S, p, ux, uz, v, back / Math.max(1, v - own)), heels * FIRST.TURNS * v); } return { by: p, t: 0, q, past: past > 0, way: Math.atan2(mx, mz), high: !!S.soft };
}

/** he points somewhere else by now than when he played it, so far off that he does not want it there any more */
function regrets(S: Sim, p: Pl, T: Opening | null): boolean { const c = S.who(p); return !!T && !!c && hypot(c.mx, c.mz) > 0.3 && Math.abs(wrapPi(Math.atan2(c.mx, c.mz) - T.way)) > FIRST.MIND; }

/** The ball he has played is still on its own. From behind it runs past him as long as it gains on him, one that hardly does he takes with him; ahead of him it runs until he comes nearer. A foot has one that has come past him as soon as it is in front of him, unless he sprints after it.
 *  A button goes down while it is still at his foot: he keeps it there. He points back the other way: as soon as his foot is free he puts his sole on it, or goes and gets it when it is out of reach, and `dribble` takes it from there.
 *  A hard one may come off him to the side: then he runs on beside it, always half a step too far away for NEAR. It is not in front of him any more and gains nothing on him: his leg gets to it, so after BESIDE seconds that leg has it */
export function rolls(S: Sim, p: Pl, T: Opening): boolean {
  const b = S.ball, x = b.x - p.x, z = b.z - p.z, vx = b.vx - p.vx, vz = b.vz - p.vz, sp = hypot(b.vx, b.vz) || 1, ahead = (x * b.vx + z * b.vz) / sp, gains = (vx * b.vx + vz * b.vz) / sp > FIRST.GAINS, gap = hypot(x, z), soon = T.past && !p.run;
  if (T.t >= FIRST.LONG) return false; if (T.t < FIRST.LEAVES) return true; if (regrets(S, p, T)) { S.dr.sole = FIRST.SOLE; return false; } if (gap > FIRST.NEAR) return T.t < FIRST.BESIDE || gap > DRIB.LEG || ahead >= 0 || gains; if (S.who(p)?.charging) return false;
  return ahead < (soon ? FIRST.FRONT : 0) ? gains : !soon && vx * x + vz * z > 0;
}

/** While the ball is still on its way: the way he faces, half round to where he will take it. `to` = straight at the ball. One out of the air he takes with his chest square to it as long as he has time; with a rival about he is side-on by then,
 *  and the foot, thigh or shoulder that sends it on has less far to turn it. Not at a sprint, and not with a button down: that one may still become a header or a volley */
export function halfTurn(S: Sim, p: Pl, to: number): number {
  const c = S.who(p), b = S.ball; if (!c || b.owner || b.target !== p || c.wants === 'shoot' || hypot(c.mx, c.mz) < 0.3) return to;
  const most = b.y <= 0.7 ? FIRST.HALF : prepares(c) ? FIRST.ALOFT * smooth(FIRST.MARKED[1], FIRST.MARKED[0], S.space(p.x, p.z, 1 - p.team)) : 0; if (!most) return to;
  return to + clamp(round(p, wrapPi(Math.atan2(c.mx, c.mz) - to), wrapPi(p.face - to)), -most, most);
}

/**
 * Where he takes a pass that is meant for him. Left to himself he goes to meet it as early as he can (`meet` in ai.ts). Later is better in three cases, as long as nobody
 * can be there first: it has been played into his run, he is running the way he points already and it comes after him, or he points away from it and stands: then he lets it
 * come, and is half round by the time it is there.
 */
export function receive(S: Sim, p: Pl) {
  const c = S.who(p), b = S.ball, led = S.led?.to === p ? S.led : null; if (!c || b.y > 0.7) return;
  const m = hypot(c.mx, c.mz), aimed = m > 0.3, ax = aimed ? c.mx / m : 0, az = aimed ? c.mz / m : 0, along = p.vx * ax + p.vz * az, D = hypot(p.x - b.x, p.z - b.z) || 1, away = aimed && !c.wants && ((p.x - b.x) * ax + (p.z - b.z) * az) / D > 0.35;
  const run = !!led && (!aimed || (led.x - p.x) * ax + (led.z - p.z) * az > 0), wait = !run && along < 3; if (!run && !away) return;
  let at = -1, near = wait ? 1.1 : 2.5; for (let j = 1; j < 24; j++) {
    const [x, y, z] = S.predAt(j); if (y > 0.7) continue; if (!run && !wait) { if ((x - p.x) * ax + (z - p.z) * az >= along * j * 0.1) { at = j; break; } continue; }
    const d = run ? hypot(x - led!.x, z - led!.z) : hypot(x - p.x, z - p.z); if (d < near) { near = d; at = j; }
  }
  if (at < 0) return; const T = at * 0.1, [x, , z] = S.predAt(at), dx = x - p.x, dz = z - p.z, l = hypot(dx, dz); if (Math.abs(x) > F.HX - 1.5 || Math.abs(z) > F.HZ - 1.5 /* nobody waits for it at the line */ ||S.interT[1 - p.team] < T + 0.3 || (!run && S.space(x, z, 1 - p.team) < 3 + 7 * T /* one of them would be at his side by then */) ||hypot(b.vx, b.vz) - S.fric() * T < (run ? 3 : 5) || (!wait && S.eta(p, x, z) > T + 0.15)) return;
  if (wait) { const k = l > 0.12 ? 1 / Math.max(0.35, l) : 0; p.wx = dx * k; p.wz = dz * k; p.run = false; p.shuffle = true; return; }
  const v = hypot(p.vx, p.vz), need = l / T, jog = 6 * p.speed, k = clamp(need / (need > jog ? 8.4 * p.speed : jog), 0.35, 1), on = l > 0.5 || v < 1; p.wx = (on ? dx / (l || 1) : p.vx / v) * k; p.wz = (on ? dz / (l || 1) : p.vz / v) * k; p.run = need > jog; p.shuffle = false;
}

/** The last steps before a long cross that is meant for nobody (`receive` has the others). It hangs for a second and a half, and at a sprint he is past the place where it crosses his way before it is there. Metres, seconds */
export const STUTTER = {
  /** so far ahead he times his steps; that near to the ball he only plants his feet, however short the step */ AHEAD: 1.1, LAST: 0.35,
  /** so far in front of him he wants it when it crosses his way, and that much further than to there he may still slide on to have a leg on it */ FRONT: 0.45, REACH: 0.5,
  /** m/s: steps for less than that are no run any more, he would stand and wait: he has come too early, and that is his own affair. From the second one on he goes along with it all the way */ SLOW: [1, 2.5] as const,
  /** the share of his pace that he needs to be at that place in time. Up to the first he is too early and times his steps, from the second on he is just in time or late: `play` in control.ts leads him to where he only just gets to it, and there every step of it counts */ EARLY: [0.85, 0.93] as const,
  /** no higher than he takes it down, and than he goes up for it */ LOW: 1.42, HIGH: 2.2,
  /** the share of its pace with which it crosses his way at least: with one from behind or into his face it is not a matter of the moment. And no further from their goal than this */ ACROSS: 0.5, NEAR: 25,
  /** it is plainly somebody else's when that one has it so many seconds before him; as near does it have to come to one of his own side, and to a rival, whose leg gets less of a quick ball (`touches` in sim.ts) */ SOONER: 0.15, LEG: [0.8, 0.45] as const,
};
/** `t` seconds from now the ball is at `q`: does it come to `o` there, whether he stops where he is or runs on as he runs now? What he might still do to get to it is not asked, only what he is doing already */
function comesTo(p: Pl, o: Pl, q: { x: number; y: number; z: number }, t: number): boolean {
  const dx = q.x - o.x, dz = q.z - o.z, s = t * clamp01((dx * o.vx + dz * o.vz) / ((o.vx * o.vx + o.vz * o.vz) * t || 1)); return q.y < (o.up || o.kick ? STUTTER.HIGH : STUTTER.LOW) && hypot(dx - o.vx * s, dz - o.vz * s) < STUTTER.LEG[o.team === p.team ? 0 : 1];
}
/** A person runs, his arrow held, and a cross of his own side comes across his way. Where the two meet is settled by his way and the ball's, but he would be there too early: he shortens his steps and is there with it. That is all: the arrow keeps his way, he never runs any faster for it, and the ball knows nothing of it.
 *  Whoever points away from it, comes too late or only just in time, cannot stop in time any more or runs away from their goal, with a button or without one (that is the wrong angle and not the wrong moment), runs on as he is told. Nor does anybody wait for a ball that is meant for somebody else, or that another one of his side gets to first.
 *  `S.inter` alone does not say that to the end: it knows the ball's way in tenths of a second, two metres and more apart, and in the last moments a man who stands right in it falls through between two of them. So its whole way up to him is looked at: whoever it comes to before, a person, the computer or a rival, has it */
export function stutter(S: Sim, p: Pl) {
  const N = STUTTER, b = S.ball, c = S.who(p), m = hypot(p.wx, p.wz); if (!c || m < 0.2 || b.target || b.last === p || b.lastTeam !== p.team || S.stray || S.inter[p.team] !== p || !crossed(S)) return;
  const ux = p.wx / m, uz = p.wz / m, q = S.ghost(), men = S.ps.filter((o) => o !== p && o !== b.last && !o.off && o.state !== 'down' && !o.kick?.done && !S.rules.flagged(o)); let his = Infinity, off = (b.x - p.x) * uz - (b.z - p.z) * ux, on = (b.x - p.x) * ux + (b.z - p.z) * uz; for (let i = 1; i <= N.AHEAD * 30; i++) {
    for (const j of [2 * i - 1, 2 * i]) { S.fly(q, 1 / 60, false); if (his === Infinity && men.some((o) => comesTo(p, o, q, j / 60))) his = j / 60; } const o = (q.x - p.x) * uz - (q.z - p.z) * ux, a = (q.x - p.x) * ux + (q.z - p.z) * uz; if (o * off > 0) { off = o; on = a; continue; }
    const u = off / (off - o || 1), T = Math.max(1 / 60, (i - 1 + u) / 30), far = lerp(on, a, u), gx = S.goalX(p.team) - p.x - ux * far, gz = -p.z - uz * far; if (far < 0 || his < T - N.SOONER || Math.abs(off - o) * 30 < N.ACROSS * hypot(q.vx, q.vz) || q.y > (c.wants || p.up ? N.HIGH : N.LOW) || hypot(gx, gz) > N.NEAR || gx * ux + gz * uz < 0 || gx * c.mx + gz * c.mz < 0 /* his own arrow counts as well: the help with the angle may have bent his way by a radian */) return;
    const v = Math.max(0, p.vx * ux + p.vz * uz), t = Math.min(T, v / FIRST.BRAKE), most = (p.run ? 8.6 : 6.1) * p.speed * Math.min(1, m), needs = far / (most * T), w = Math.max(0, far - N.FRONT) / T; if (needs >= N.EARLY[1] || (v - (FIRST.BRAKE * t) / 2) * t > far + N.REACH) return;
    const k = lerp(1, w / most, (1 - smooth(N.EARLY[0], N.EARLY[1], needs)) * (T < N.LAST ? 1 : smooth(N.SLOW[0], N.SLOW[1], w))); p.wx *= k; p.wz *= k; return;
  }
}

/** He goes after his own touch: straight on where he points as long as it lies on his way, to the ball when it does not. One he wants back he follows no further than until his sole gets to it, and as long as it is in the air he stays with it.
 *  Has he let go of the sprint he also gets ready meanwhile (`goWith` in cushion.ts), and the step in which it is down belongs to his new way: his sole is on it in that very step (`rolls`) */
export function goAfter(S: Sim, p: Pl) {
  const b = S.ball, dx = b.x + b.vx * 0.12 - p.x, dz = b.z + b.vz * 0.12 - p.z, l = hypot(dx, dz) || 1, gap = hypot(b.x - p.x, b.z - p.z), back = regrets(S, p, S.opening);
  if (back && S.opening!.high && prepares(S.who(p))) { if (S.soft) { goWith(S, S.soft); return; } if (gap < DRIB.LEG) return; }
  const w = back ?(S.soft ? smooth(0.2, 0.5, gap) : chase(S, p)) : hypot(p.wx, p.wz) < 0.2 ? 1 : smooth(0.5, 1.05, gap); p.wx = lerp(p.wx, dx / l, w); p.wz = lerp(p.wz, dz / l, w);
}
