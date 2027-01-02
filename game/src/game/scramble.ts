import { clamp, hypot, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { craft } from './closing.ts';
import { F } from './field.ts';
import { off, type V } from './glove.ts';
import { mayUseHands, rival } from './keeper.ts';
import type { Sim } from './sim.ts';
import type { Pl, Save } from './types.ts';

/*
 * He has done something about the ball and it is still there to be had. A keeper does not wait until his movement is over: on his feet he is ready again at once, from the turf he
 * throws himself along the grass a second time, at a ball that lies there or at the next shot, and as often as it takes. What he has not seen he does not go for, and what is out
 * of his reach stays out of it. But he is not air either: a low ball that runs into him as he lies there comes off him.
 */
const DOWN = {
  /** seconds on the turf, or on his feet after a parry, before he can push off again; what the poorest needs on top of it */ REST: 0.1, SLOW: 0.14, /** seconds until he knows where a ball goes that has just turned */ READ: 0.2,
  /** seconds for the arms alone, metres a second his legs push him along the grass, and how far */ ARMS: 0.09, PUSH: 3.4, SLIDE: 1.2, /** he looks that far ahead, seconds, and gets up no higher than that, metres */ AHEAD: 0.55, HIGH: 0.85,
  /** where his gloves get without the rest of him, metres: in front of his chest from .. to, and along him from his hips to beyond his head */ NEAR: 0.22, FAR: 0.62, HIP: 0.1, HEAD: 1.05,
  /** a loose ball matters as long as it is that near to him, metres, and only with a rival as near to it as that is it worth another dive */ LOOSE: 6, FOE: 6, /** so many seconds before he would stand again his feet are under him already */ FEET: 0.22, /** harder than this he only pushes it away, m/s */ HOLD: 12,
};
/** his body on the turf, metres: from his knees to the top of his head, seen from his hips, and from his middle to the middle of a ball that touches him; what he gives back of its pace, what it keeps along him */
export const LYING = { KNEES: -0.5, HEAD: 0.75, SKIN: 0.28, TALL: 0.42, GIVE: 0.28, SLIP: 0.7 };
const flat = (s: Save) => s.kind === 'low' || s.kind === 'mid' || s.kind === 'top' || s.kind === 'smother';
/** along the way he looks, and from his hips to his head: the clips lay him on his own left side, the mirrored ones on his right */
function axes(p: Pl): [number, number, number, number] { const f = Math.sin(p.face), c = Math.cos(p.face), m = p.clip.endsWith('_M') ? -1 : 1; return [f, c, c * m, -f * m]; }
/** Where a keeper lies who has thrown himself at a ball, from his knees to the top of his head: [x, z, x, z]; one who has tipped it over lies on his back, only the middle of him counts. Null before his hands were there, when he has stayed on his feet and when he gets up again */
export function laid(p: Pl): [number, number, number, number] | null {
  const s = p.save, tip = s?.kind === 'tip'; if (p.state !== 'dive' || !s || !(flat(s) || tip) || p.t < s.hit || p.lock - p.t < 0.3) return null; if (tip) return [p.x, p.z, p.x, p.z]; const [, , hx, hz] = axes(p); return [p.x + hx * LYING.KNEES, p.z + hz * LYING.KNEES, p.x + hx * LYING.HEAD, p.z + hz * LYING.HEAD];
}

/** every step after a save is over and before he stands again. True when he is on to something new */
export function again(S: Sim, p: Pl, s: Save): boolean {
  const b = S.ball; if (S.phase !== 'play' || S.so || b.owner) return false;
  const rest = DOWN.REST + DOWN.SLOW * (1 - craft(S, p)), shot = !!b.shot && b.shot.by.team !== p.team; if (p.t < Math.max(s.land, s.hit) + rest) return false;
  const seen = S.now - S.turnedAt, straight = shot && seen >= b.shot!.t - 1 / 30; if (straight ? b.shot!.t < p.react : seen < DOWN.READ) return false;      // off the post or a leg it is a new ball, however long ago it was struck
  const lies = flat(s), left = p.lock - p.t; if (lies && left > DOWN.FEET) return lunge(S, p, shot);
  if (!lies && s.kind === 'tip' && left > DOWN.FEET) return false;      // flat on his back
  if (!shot && hypot(b.x - p.x, b.z - p.z) > DOWN.LOOSE) return false; p.save = null; p.lock = 0; p.cool = Math.min(p.cool, 0.1); S.setState(p, 'move', ''); return true;
}

/** Once more along the grass: the first place on its way where his gloves can be in time. He stays on the side he lies on and does not turn round for it */
function lunge(S: Sim, p: Pl, shot: boolean): boolean {
  const d = S.dir[p.team], [fx, fz, hx, hz] = axes(p), q = S.ghost(); for (let i = 1; i <= DOWN.AHEAD * 60; i++) {
    S.fly(q, 1 / 60, false); if (-q.x * d > F.HX - 0.05) return false; if (q.y > DOWN.HIGH) continue;
    const T = i / 60, x = q.x - p.x, z = q.z - p.z, a = x * fx + z * fz, l = x * hx + z * hz, ahead = clamp(a, DOWN.NEAR, DOWN.FAR), along = clamp(l, DOWN.HIP, DOWN.HEAD), way = hypot(a - ahead, l - along), spare = T - DOWN.ARMS - way / DOWN.PUSH; if (way > DOWN.SLIDE || spare < 0) continue;
    if (!mayUseHands(S, p, q) || S.rules.second === p) return false; if (!shot && (S.space(q.x, q.z, 1 - p.team) > DOWN.FOE || rival(S, p) < T - 0.05)) return false;      // nobody is after it: he gets up and takes it in his own time. Or somebody has it before him: he keeps his arms for the shot
    const v = hypot(q.vx, q.vz), R = S.rng, ok = !shot || R.chance(lerp(0.45, 0.85, craft(S, p)) * lerp(0.6, 1, smooth(0, 0.08, spare)) * (S.ball.hot > 0 ? 0.5 : 1)), out = !ok ? 'miss' : v < DOWN.HOLD && R.chance(0.9) ? 'catch' : 'parry', short = ok ? 0 : 0.35, hit = T - 1 / 120, X = p.x + fx * (a - ahead) + hx * (l - along - short), Z = p.z + fz * (a - ahead) + hz * (l - along - short);
    S.setState(p, 'dive', `gk_again${out === 'catch' ? '' : 'x'}${p.clip.endsWith('_M') ? '_M' : ''}`); p.save = { kind: 'low', side: Math.sign(hz) || 1, hit, x: q.x, y: q.y, z: q.z, x0: p.x, z0: p.z, px: X, pz: Z, land: hit + 0.08, out, done: false, shot, again: true }; p.lock = hit + (out === 'catch' ? 1.3 : 0.95); p.jx = p.vx; p.jz = p.vz; return true;
  } return false;
}

/** so far from the middle of a man on the turf the others run round him, and from that near they look where they put their feet, metres. So far to the side he has to be by then to get past his head or his knees, m; what a cut gives at a run, what is left of it while he
 *  still puts on speed, and what the grass takes off a man who slides on it, m/s2. How fast he can run and jog (`move` in sim.ts), m/s, and the share of it he never goes below for a cut. Nearer to him than FOOT, metres, a way leads over him */
const ROUND = { ROOM: 1.05, SEES: 4, HALF: 0.8, CUT: 24, PUSH: 8, GRASS: 15, RUN: 8.6, JOG: 6.1, LEAST: 0.5, FOOT: 0.36 };
/** D metres along (ux, uz): does that lead over his legs, his trunk or his head? (dx, dz) = from where it begins to the middle of him, (hx, hz) = from his hips to his head */
export function over(dx: number, dz: number, hx: number, hz: number, ux: number, uz: number, D: number): boolean {
  const half = (LYING.HEAD - LYING.KNEES) / 2, end = (l: number): [number, number] => { const x = dx + hx * l, z = dz + hz * l; return [x * ux + z * uz, x * uz - z * ux]; }, near = (on: number, off: number) => hypot(on - clamp(on, 0, D), off) < ROUND.FOOT;
  const [a, p] = end(-half), [b, q] = end(half); if (near(a, p) || near(b, q)) return true; if (p * q >= 0) return false; const on = a + ((b - a) * p) / (p - q); return on > 0 && on < D;
}
/** He lies in the way of somebody who wants to get to (x, z): that one does not run through him but past him, on the side on which there is less to go round. Whoever is on his way past the other side already, and too fast to get across in front of him, stays on that one */
export function around(g: Pl, p: Pl, x: number, z: number) {
  const s = g.save, w = hypot(p.wx, p.wz), D = hypot(x - p.x, z - p.z); if (g.off || g.state !== 'dive' || !s?.done || !flat(s) || g.lock - g.t < 0.3 || !w || !D) return;
  // the middle of him, not where it is but where it will be when the two of them meet: he may still be sliding
  const [, , hx, hz] = axes(g), mid = (LYING.KNEES + LYING.HEAD) / 2, mx = g.x + hx * mid - p.x, mz = g.z + hz * mid - p.z, T = hypot(mx, mz) / (hypot(p.vx - g.vx, p.vz - g.vz) || 0.1), slide = hypot(g.vx, g.vz), t = Math.min(T, slide / ROUND.GRASS), on = t * (1 - (ROUND.GRASS * t) / (2 * slide || 1)), dx = mx + g.vx * on, dz = mz + g.vz * on, far = hypot(dx, dz); if (far > ROUND.SEES) return;
  // the way he really runs, not the one to his place: until he looks up he goes on as he was, with that place somewhere else already
  const tx = (p.wx / w) * D, tz = (p.wz / w) * D, ahead = (dx * tx + dz * tz) / D, side = (dx * tz - dz * tx) / D; if (ahead <= 0 || ahead >= D) return;
  // right beside him the ball is still to be had, and past him at an arm's length. But he is longer than he is wide: to one that lies close behind him nobody gets over his head or his knees, only round them
  const room = over(dx, dz, hx, hz, tx / D, tz / D, D) ? ROUND.ROOM : Math.min(ROUND.ROOM, hypot(tx - dx, tz - dz));
  const near = side < 0 ? -1 : 1, drift = (near * (dx * p.vz - dz * p.vx)) / far, late = drift < 0 && drift * T + (ROUND.CUT / 2) * T * T < ROUND.HALF; if (Math.abs(side) >= room && !late) return;
  // legs that still put on speed hardly turn him: when that is not enough he keeps the pace he has and puts all of it into the cut
  const tight = (late ? -drift : drift) * T + (ROUND.PUSH / 2) * T * T < ROUND.HALF, v = tight ? Math.min(w, Math.max(ROUND.LEAST, hypot(p.vx, p.vz) / ((p.run ? ROUND.RUN : ROUND.JOG) * p.speed))) : w;
  const a = Math.atan2(dx, dz) - (late ? -near : near) * Math.asin(Math.min(1, room / far)); p.wx = Math.sin(a) * v; p.wz = Math.cos(a) * v;
}

/** seconds until something at `x` with the pace `v` gets in between `lo` and `hi`: -1 = it is there already */
const into = (x: number, v: number, lo: number, hi: number) => (x < lo ? (v > 0 ? (lo - x) / v : Infinity) : x > hi ? (v < 0 ? (hi - x) / v : Infinity) : -1);
/** The ball runs into him where he lies. He has not played it, it has hit him: it loses most of its pace and goes back to the side it came from.
 *  Asked once a step, when everybody has moved: otherwise one keeper would be asked before the boot in front of him has met the ball and the other one after it */
export function shield(S: Sim, p: Pl, dt: number) {
  const b = S.ball, s = p.save; if (S.phase !== 'play' || S.so || b.owner || p.off || p.state !== 'dive' || !s?.done || !flat(s) || p.t < s.land || p.lock - p.t < 0.3 || b.y > LYING.TALL || S.rules.second === p || (b.last === p && S.now - S.turnedAt < 0.25)) return;
  const [fx, fz, hx, hz] = axes(p), x = b.x - p.x + p.vx * dt, z = b.z - p.z + p.vz * dt /* he has made his step already, the ball has not */, rx = b.vx - p.vx, rz = b.vz - p.vz, a = x * fx + z * fz, l = x * hx + z * hz, va = rx * fx + rz * fz, vl = rx * hx + rz * hz;
  const ta = into(a, va, -LYING.SKIN, LYING.SKIN), tl = into(l, vl, LYING.KNEES, LYING.HEAD), t = Math.max(0, ta, tl) /* 0 = it is at him already: there it stops */, end = tl > ta /* past his head or his knees it comes in, not from the side */, side = end ? -Math.sign(vl) : Math.sign(a) || 1; if (t > dt || (end ? Math.abs(a + va * t) > LYING.SKIN : va * side >= 0 || l + vl * t < LYING.KNEES || l + vl * t > LYING.HEAD)) return;
  if (Math.abs(b.x + b.vx * t) >= F.HX + F.BALL) return;    // by then all of it is over the line
  if (S.sent) { S.spent = 1; return; }      // a boot has sent it at him in this very step: for that long the two of them are together. It gets to him in the next one
  const n: V = end ? [hx * side, 0, hz * side] : [fx * side, 0, fz * side], v = hypot(b.vx, b.vy, b.vz), [vx, vy, vz] = off(b, n, p.vx * n[0] + p.vz * n[2] /* still sliding he pushes it along */, LYING.GIVE, LYING.SLIP); b.x += b.vx * t; b.y = Math.max(F.BALL, b.y + b.vy * t); b.z += b.vz * t; S.spent = t / dt;
  b.vx = vx; b.vy = vy; b.vz = vz; b.last = p; b.lastTeam = p.team; b.shot = b.target = null; b.hot = 0; b.curl = b.lift = b.wob = 0; S.sinceKick = 0.25; S.rules.brush(p); S.emit({ e: 'touch', p, v });
}
