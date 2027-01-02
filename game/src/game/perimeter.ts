import { clamp, clamp01, hypot } from '../core/math.ts';
import { F } from './field.ts';
import type { Spot } from './mouth.ts';

/*
 * What stands round the pitch, as the ball meets it: the lit boards, and behind them the wall of the stand with the people over it, all of it where stadium.ts draws it.
 * A board has a front, a back and a top, so what counts is the side the ball has come from. It is only ever turned on the way it has flown, never put somewhere else.
 */
interface Flying extends Spot { vx: number; vy: number; vz: number }
/** metres until the ball touches something, below 0 = too near, and as x, y, z the straight way out of there, 1 m long */
interface Near extends Spot { gap: number }
/** keep = the share of its pace the ball gets back from it */
interface Solid { keep: number; near: (p: Spot) => Near }
/** something seen from the side, from the foot of its front over the top: metres out from that foot, metres up. Whatever is under the line is solid */
type Side = readonly (readonly [number, number])[];

/** the lit face leans back a little, the back slopes down to the ground */
const BOARD: Side = [[0, 0], [0.1, 0.98], [0.26, 0.98], [0.56, 0]];
/** one quarter of the ground, the other three are the same: along the touchline, beside the goal, and a step further out behind it. at = foot of the lit face, from .. to = how far it runs */
const BOARDS = [{ end: false, at: F.HZ + 5.2, from: 0, to: 54 }, { end: true, at: F.HX + 6.2, from: 7.4, to: 35.4 }, { end: true, at: F.HX + 6.8, from: 0, to: 7.2 }];
/** the front wall, and from the top of it up over the laps of the people */
const WALL = 1.45, STAND: Side = [[0, 0], [0, WALL], [20, WALL + 9.75]];
/** the outline of that wall: straight sides, and corners R metres round X, Z */
const RING = { X: 46, Z: 27, R: 13.1 };
/** Whole sphere below the sight line over the front
 * wall of the near stand. Its corners curve inwards, so using the straight
 * part is conservative. Only the match camera behind this wall qualifies. */
export function behindWall(eye: Spot, ball: Spot, radius: number) {
  const front = RING.Z + RING.R, h = eye.y - WALL, d = eye.z - front;
  if (d <= 0 || h <= 0 || ball.z < F.HZ || ball.y >= WALL) return false;
  return (WALL - ball.y) * d - (front - ball.z) * h > radius * hypot(d, h);
}

/** the way of the ball is looked at in pieces of this many metres. Nothing out here is so thin that it gets past it in one */
const PIECE = 0.1;

/** the ball beside a thing of that shape, `by` = metres past the end of it. The way out comes as metres out, up and along */
function beside(side: Side, out: number, y: number, by: number): [gap: number, out: number, y: number, by: number] {
  let d = Infinity, u = 0, v = 0, under = true;
  for (let i = 1; i < side.length; i++) {
    const [a, c] = side[i - 1], ex = side[i][0] - a, ey = side[i][1] - c, px = out - a, py = y - c, t = clamp01((px * ex + py * ey) / (ex * ex + ey * ey)), du = px - ex * t, dv = py - ey * t, l = hypot(du, dv);
    if (px * ey < py * ex) under = false; if (l < d) { d = l; u = du; v = dv; }
  }
  if (under && by) return [Math.abs(by) - F.BALL, 0, 0, Math.sign(by)];      // straight in front of its end
  const l = by ? hypot(d, by) : under ? -d : d, k = 1 / (l || 1); return [l - F.BALL, u * k, v * k, by * k];
}
const LIT: readonly Solid[] = BOARDS.map(({ end, at, from, to }) => ({ keep: 0.45, near: (p) => {
  const X = Math.abs(p.x), Z = Math.abs(p.z), along = end ? Z : X, [gap, out, y, by] = beside(BOARD, (end ? X : Z) - at, p.y, along - clamp(along, from, to)); return { gap, x: (end ? out : by) * Math.sign(p.x), y, z: (end ? by : out) * Math.sign(p.z) };
} }));
/** padded, and full of people: it gives little back */
const ROWS: Solid = { keep: 0.2, near: (p) => {
  const x = Math.max(0, Math.abs(p.x) - RING.X), z = Math.max(0, Math.abs(p.z) - RING.Z), r = hypot(x, z), [gap, out, y] = beside(STAND, r - RING.R, p.y, 0), k = out / (r || 1); return { gap, x: x * k * Math.sign(p.x), y, z: z * k * Math.sign(p.z) };
} };
const LOW = [...LIT, ROWS], OVER = [ROWS];

/** The ball has come from x, y, z in `h` seconds. Where it meets one of these it turns, and flies the rest of the time from there. Returns how hard it has hit, m/s */
function meet(solids: readonly Solid[], x: number, y: number, z: number, b: Flying, h: number): number {
  if (Math.abs(b.x) < F.HX + 5 && Math.abs(b.z) < F.HZ + 4) return 0; let hard = 0;
  for (let n = 0; n < 3; n++) { // off one of them against the next, and perhaps once more
    const dx = b.x - x, dy = b.y - y, dz = b.z - z, m = Math.ceil(hypot(dx, dy, dz) / PIECE);
    // what is in its way at this share of it; whatever it is already on its way out of does not hold it
    const look = (t: number): [Near, number] | null => { const p = { x: x + dx * t, y: y + dy * t, z: z + dz * t }; for (const { near, keep } of solids) { const q = near(p); if (q.gap < 0 && q.x * dx + q.y * dy + q.z * dz < 0) return [q, keep]; } return null; };
    let free = 0, to = 0, hit: ReturnType<typeof look> = null; for (let i = 1; i <= m && !hit; i++) { free = to; to = i / m; hit = look(to); } if (!hit) break; for (let i = 0; i < 8; i++) { const t = (free + to) / 2, c = look(t); if (c) { to = t; hit = c; } else free = t; }
    const [q, keep] = hit, v = b.vx * q.x + b.vy * q.y + b.vz * q.z; if (v < 0) { const k = (1 + keep) * v; b.vx -= k * q.x; b.vy -= k * q.y; b.vz -= k * q.z; hard = Math.max(hard, -v); }
    x += dx * free; y += dy * free; z += dz * free; h *= n < 2 ? 1 - free : 0; b.x = x + b.vx * h; b.y = Math.max(F.BALL, y + b.vy * h); b.z = z + b.vz * h;
  }
  return hard;
}

/** a low ball: the boards, from the pitch, from behind or down on top of them, and the wall behind them */
export const boards = (x: number, y: number, z: number, b: Flying, h: number) => meet(LOW, x, y, z, b, h);
/** a ball that is over the boards: the wall, and in the rows above it somebody catches it */
export function stand(x: number, y: number, z: number, b: Flying, h: number) { if (meet(OVER, x, y, z, b, h) && b.y > WALL) { b.vx *= 0.5; b.vz *= 0.5; } }
