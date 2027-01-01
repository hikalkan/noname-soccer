import { clamp, hypot, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import { CLIMB, G, type Sim } from './sim.ts';
import { wits } from './strike.ts';
import type { Ball, Pl, Save } from './types.ts';

/*
 * Two things a keeper does to a ball that have nothing in common.
 * A fist is swung. It has a pace of its own, so the ball may leave it faster than it came, by what an arm can give and no more. That takes a ball he has seen
 * coming, time for the swing and a chest that points the way it is to go: a cross in a crowd, up and away from his goal.
 * A glove that is only in the way has none. The ball has turned when he was on his way to it already, off a head, a leg or the post: he chooses nothing any
 * more, it comes off him on the side it has met, and always slower than it came.
 * A ball he has seen and turns away with an open hand is neither of the two: parry.ts.
 */
export type V = [number, number, number];
/** a fist, m/s: with a full swing right above him. What it gives back of a ball's own pace, what is left along it, how far round his chest he can swing it, radians, and how sure his aim is. A hard ball runs up a tilted fist as up a ramp: he puts it that much more behind the ball, radians, until it does not go straight up any more */
const FIST = { PACE: 5.5, GIVE: 0.35, SLIP: 0.8, ROUND: 0.9, AIM: 0.07, BEHIND: 0.05 };

/** how a ball leaves something heavy that moves with `pace` along its normal `n`: what runs into it comes back with `give`, what runs along it keeps `slip` */
export function off(b: Ball, n: V, pace: number, give: number, slip: number): V {
  const v = b.vx * n[0] + b.vy * n[1] + b.vz * n[2], out = pace + give * (pace - v); return [(b.vx - v * n[0]) * slip + n[0] * out, (b.vy - v * n[1]) * slip + n[1] * out, (b.vz - v * n[2]) * slip + n[2] * out];
}
const normal = (h: number, up: number): V => [Math.sin(h) * Math.cos(up), Math.sin(up), Math.cos(h) * Math.cos(up)];

/** Out of the crowd with his fists: of the ways his arms can send it the one that comes down furthest from goal and from rivals. False when none leads away from his goal */
export function fist(S: Sim, p: Pl, s: Save): boolean {
  const b = S.ball, R = S.rng, d = S.dir[p.team], pace = FIST.PACE * lerp(0.7, 1, smooth(0.08, 0.28, s.hit)) * lerp(1, 0.75, smooth(0.6, 1.3, hypot(s.x - p.x, s.z - p.z)));
  const hit = (h: number, up: number) => off(b, normal(h, up), pace, FIST.GIVE, FIST.SLIP), clears = (v: V) => v[0] * d >= 2 && v[1] >= 1; let way: [number, number] | null = null, least = Infinity;
  for (let i = -3; i <= 3; i++) for (const up of [0.25, 0.55, 0.85]) {
    const h = p.face + (i / 3) * FIST.ROUND, v = hit(h, up); if (!clears(v)) continue;
    const T = (v[1] + Math.sqrt(v[1] * v[1] + 2 * G * b.y)) / G, x = clamp(b.x + v[0] * T, -F.HX, F.HX), z = clamp(b.z + v[2] * T, -F.HZ, F.HZ), cost = 1.6 * smooth(22, 8, hypot(x + d * F.HX, z)) + smooth(6, 1, S.space(x, z, 1 - p.team)) + Math.abs(i) * 0.08 + R.range(0, 0.4);
    if (cost < least) { least = cost; way = [h, up]; }
  }
  if (!way) return false; let h = way[0] + R.gauss() * FIST.AIM, up = way[1] + R.gauss() * FIST.AIM, v = hit(h, up); if (!clears(v)) { [h, up] = way; v = hit(h, up); }
  while (v[1] > CLIMB) v = hit(h, (up -= FIST.BEHIND)); [b.vx, b.vy, b.vz] = v; return true;
}

/** A shot that has been turned on its way to him has lost pace as well: it is there later than he has thought. So many seconds his hands stay up for it, and no further than so many metres beside them it may come past */
const HOLD = 0.15; export const ASTRAY = 0.6;
/** the ball has been sent another way since he set off */
export const turned = (S: Sim, p: Pl, T = p.t) => S.now - S.turnedAt < T - 1 / 120;
/** seconds until the ball is nearest to where his hands are meant to be, below 0 when it is past them already, and how far from them that is, metres */
export function comes(b: Ball, s: Save): [number, number] {
  const x = s.x - b.x, y = s.y - b.y, z = s.z - b.z, t = (x * b.vx + y * b.vy + z * b.vz) / (b.vx * b.vx + b.vy * b.vy + b.vz * b.vz || 1); return [t, hypot(x - b.vx * t, s.y - Math.max(F.BALL, b.y + b.vy * t - 0.5 * G * t * t), z - b.vz * t)];
}
/** His hands are there and that shot is not yet, `T` seconds after he set off: he does not close them on nothing, he waits for it */
export function waits(S: Sim, p: Pl, s: Save, T = p.t): boolean {
  if (s.done || !s.shot || s.out === 'miss' || T < s.hit || S.phase !== 'play' || S.ball.owner || !turned(S, p, T)) return false; const [t, beside] = comes(S.ball, s); return t > 1 / 60 && T - s.hit + t <= HOLD && beside <= ASTRAY;
}

/** It has turned `seen` seconds ago and comes past at (x, y, z). Null: his hands are not there, or it slips through them; otherwise how it comes off him */
export function graze(S: Sim, p: Pl, s: Save, x: number, y: number, z: number, seen: number): V | null {
  const b = S.ball, R = S.rng, goal = -S.dir[p.team], v = hypot(b.vx, b.vy, b.vz) || 1, dx = x - p.x, dz = z - p.z, D = hypot(dx, dz) || 1;
  if (hypot(x - s.x, y - s.y, z - s.z) > lerp(0.22, 0.6, wits(seen)) && (D > 0.4 || y > 1.9)) return null;
  // palms and chest are where he expected it, between it and him, and yield a little towards the side it comes from
  const nx = dx / D - (b.vx / v) * 0.6, ny = -(b.vy / v) * 0.6, nz = dz / D - (b.vz / v) * 0.6, l = hypot(nx, ny, nz) || 1, n: V = [nx / l, ny / l, nz / l]; if (b.vx * n[0] + b.vy * n[1] + b.vz * n[2] > -0.2 * v) return null;
  const way = off(b, n, 0, R.range(0.12, 0.3), R.range(0.45, 0.65)); if (way[0] * goal <= 0) return way;
  const q = Object.assign(S.ghost(), { x, y, z, vx: way[0], vy: way[1], vz: way[2], curl: 0, lift: 0 }); for (let i = 0; i < 90; i++) { S.fly(q, 1 / 60, false); if (q.x * goal > F.HX) return Math.abs(q.z) < F.GW && q.y < F.GH ? null : way; } return way;
}
