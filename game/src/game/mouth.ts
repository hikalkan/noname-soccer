import { clamp01, hypot, lerp, smooth } from '../core/math.ts';
import { F } from './field.ts';
const SLIDE = 1.6; // drag per second while sliding down a loaded pocket

/*
 * The goal as the ball meets it: posts, bar and netting. A hard ball goes a third of a metre in one step, further than a post is thick, so it is always the way it has
 * come that counts and never only the place where it is now. Nothing here knows whether a goal has been given: that is for the Laws, Sim.goalCheck.
 */
export interface Spot { x: number; y: number; z: number; netStroke?: number }
interface Flying extends Spot { vx: number; vy: number; vz: number; curl?: number; lift?: number; wob?: number }
/** Where a straight way of the ball has begun. `bar` = `frame` has turned it there, and it was the bar and nothing but the bar. One that has met a post as well, or the corner where the two are one piece of wood, is off the post: that is true either way.
 *  `left` = the seconds it has flown since */
export interface Turn extends Spot { bar?: boolean; left?: number }

/** from the middle of post or bar to the middle of a ball that touches it */
const TOUCH = F.BALL + F.POST;
/** the frame as [y, z] where it is fixed, null = it runs along there: two posts, the bar, and the corners where they meet */
const WOOD: readonly (readonly [number | null, number | null])[] = [[null, -F.GW], [null, F.GW], [F.GH, null], [F.GH, -F.GW], [F.GH, F.GW]];
/** The box is tied at the same depth at the top and on the grass. Only the span
 * between the stays dips a few centimetres. The mesh, contacts and audio share it. */
export function netRoof(u: number, z: number): number {
  const t = clamp01(u / F.GD), span = clamp01(1 - (z / F.GW) ** 2);
  return F.GH - 0.01 * t - 0.045 * span * t * (2 - t);
}

const behind = (p: Spot) => Math.abs(p.x) - F.HX;
const BACK = F.GD - F.BALL; // centre of the ball at first contact
const REAR = 0.94, SIDE = 0.12, HEM = 0.15, RISE = 1.22; // travel at full stretch, metres
// Extra travel on a hard drive. The force law stays in reference metres
// so the same work is done over a longer stroke. The hem has half the give.
const GIVE = 0.42, HEM_GIVE = 0.5;
export const MAX_STROKE = REAR * (1 + GIVE);
const TIED = 0.2, LOOSE = 0.4, CUT = 24;
const GRIP = 0.012; // loss along the sheet per m/s of normal impulse

/** Includes the pocket while it is moving. The side and roof never carry
 * the centre past the posts, so a miss cannot be mistaken for a goal. */
export const inNet = (p: Spot) => {
  const u = behind(p);
  return u > 0 && Math.abs(p.z) < F.GW && p.y < F.GH && u <= (p.netStroke ? BACK + p.netStroke : F.GD) + 1e-6;
};

/** The ball has come from `from` in `h` seconds. Where it touches post or bar it turns, and flies the rest of the time from there; `from` is then the place where it has turned last, and knows whether it was the bar.
 *  Returns how hard it has hit the frame, m/s */
export function frame(from: Turn, b: Flying, h: number): number {
  const X = Math.sign(b.x) * F.HX; let hard = 0;
  for (let n = 0; n < 3; n++) { // off the post against the bar, and perhaps back again
    const mx = b.x - from.x, my = b.y - from.y, mz = b.z - from.z, dx = from.x - X; let k = 2, nx = 0, ny = 0, nz = 0, bar = false;
    for (const [Y, Z] of WOOD) {
      const dy = Y === null ? 0 : from.y - Y, dz = Z === null ? 0 : from.z - Z, wy = Y === null ? 0 : my, wz = Z === null ? 0 : mz, A = mx * mx + wy * wy + wz * wz, B = dx * mx + dy * wy + dz * wz, C = dx * dx + dy * dy + dz * dz - TOUCH * TOUCH, D = B * B - A * C;
      if (B >= 0 || D < 0) continue; const t = C > 0 ? (-B - Math.sqrt(D)) / A : 0; if (t > 1 || t >= k || (Y === null && from.y + my * t > F.GH) || (Z === null && Math.abs(from.z + mz * t) > F.GW)) continue;
      k = t; bar = Z === null && Math.abs(from.z + mz * t) < F.GW - F.POST; nx = dx + mx * t; ny = dy + wy * t; nz = dz + wz * t;
    }
    if (k > 1) break;
    const l = hypot(nx, ny, nz), out = TOUCH / l - 1; from.x += mx * k + nx * out; from.y += my * k + ny * out; from.z += mz * k + nz * out; nx /= l; ny /= l; nz /= l;
    const v = b.vx * nx + b.vy * ny + b.vz * nz; if (v < 0) { b.vx -= 1.72 * v * nx; b.vy -= 1.72 * v * ny; b.vz -= 1.72 * v * nz; from.bar = bar && (from.bar || !hard); hard = Math.max(hard, -v); }
    h *= 1 - k; b.x = from.x + b.vx * h; b.y = Math.max(F.BALL, from.y + b.vy * h); b.z = from.z + b.vz * h;
  }
  from.left = h; return hard;
}

/** has it come over the line through the mouth of the goal, and not past it or over it? `from` = where its last straight way began */
export function entered(from: Spot, b: Spot): boolean {
  const u = behind(from), k = u < 0 ? u / (u - behind(b)) : 0; return Math.abs(lerp(from.z, b.z, k)) < F.GW && lerp(from.y, b.y, k) < F.GH;
}

/** Spring with a lossy loading stroke. The basic weave returns a soft ball
 * gently. Tension builds as a wider patch stretches, then the extra load
 * goes into the rest of the net instead of launching an extreme shot halfway
 * up the field. Only compression drags new cloth along. Both pulls vanish
 * at first touch and meet continuously as the ball turns around. */
function tug(deep: number, stroke: number, w: number, dt: number): number {
  const scale = REAR / stroke, x = Math.min(REAR, deep * scale), q = x * x;
  const taut = smooth(0.32, 0.56, x) * (1 - 0.72 * smooth(0.71, 0.81, x));
  const spring = 5 ** 2 + 2 * 24 ** 2 * q * taut;
  const load = 32 ** 2 + 3 * 42 ** 2 * q * q;
  return dt * scale * x * lerp(spring, load, clamp01(w / 6));
}

/** The ball in the netting, from inside, for the `h` seconds since `from`. It carries the net along, is stopped, and the net brings it back: the harder and the straighter it has come the faster. Along the net it slips, and loses pace there.
 *  A ball that touches nothing is left as it is. True when it has just run into the back of the net, and hard enough to be heard */
function pocket(from: Turn, b: Flying, h: number): boolean {
  const R = F.BALL, s = Math.sign(b.x), t = h / CUT, vx = b.vx * s, { vy, vz } = b;
  const mx = (behind(b) - behind(from)) / CUT, my = (b.y - from.y) / CUT, mz = (b.z - from.z) / CUT;
  let u = behind(from), { y, z } = from, du = vx, dy = vy, dz = vz;
  // A returning ball may have been moved back to a collision with a player.
  let stroke = u > BACK ? b.netStroke || 0 : 0, met = false, heard = false;
  for (let n = 0; n < CUT; n++) {
    // The free path plus the change in velocity since contact.
    u += mx + (du - vx) * t; y = Math.max(R, y + my + (dy - vy) * t); z += mz + (dz - vz) * t;
    if (u > BACK) {
      if (!stroke) {
        heard = du > 3;
        // Shorten the pocket by the pegs and the two upper ties. Keep this
        // length throughout the stroke: changing stiffness under a falling
        // ball would put energy into it. Allow for its travel as it loads.
        const foot = Math.max(R, y + Math.min(0, dy) * 0.04);
        const tie = hypot(F.GH - y - Math.max(0, dy) * 0.04, Math.max(0, F.GW - Math.abs(z + dz * 0.04)));
        const travel = 1 + GIVE * smooth(12, 27, du) * lerp(HEM_GIVE, 1, smooth(R, 0.58, foot));
        stroke = travel * Math.min(REAR, HEM + RISE * (foot - R), 0.12 + 0.96 * tie);
        // The hem turns part of a low drive upwards before the net returns it.
        const lift = 0.048 * (1 - smooth(R, 0.28, y)) * smooth(3, 16, du);
        if (lift > 0) dy = Math.max(dy, du * lift);
        du *= Math.sqrt(1 - lift * lift);
      }
      const d = tug(u - BACK, stroke, du, t);
      const k = 1 / (1 + GRIP * d + SLIDE * t * clamp01((u - BACK) / 0.04));
      u = Math.min(u, BACK + stroke); du -= d; dy *= k; dz *= k; met = true;
      // A ball descending in the pocket rests on the lower strands until
      // the pocket opens. It cannot fall through the fixed bottom rail.
      // Start lifting 2.5 cm before the centre is above the fixed rail.
      // Waiting for the full hem stroke pins the bottom row inside the ball.
      const floor = R + (u - (F.GD - 0.025)) / (RISE * (1 + GIVE * smooth(HEM, 0.55, stroke)));
      if (y < floor) { y = floor; dy = Math.max(0, dy); }
    } else stroke = 0;
    // At the frame there is no run-up for a spring. Limit travel and bleed
    // off the remaining inward speed if the ball reaches the lacing.
    const room = SIDE * clamp01((u - TIED) / LOOSE), side = Math.sign(z), wide = Math.abs(z) - F.GW + R;
    if (wide > 0) {
      const w = dz * side, d = Math.max(tug(wide, SIDE, w, t), wide >= room ? 1.2 * w : 0);
      const k = 1 / (1 + GRIP * d);
      if (wide > room) z = side * (F.GW - R + room);
      dz -= d * side; du *= k; dy *= k; met = true;
    }
    const top = netRoof(u, z) - R, high = y - top;
    if (high > 0) {
      const d = Math.max(tug(high, SIDE, dy, t), high >= room ? 1.2 * dy : 0);
      const k = 1 / (1 + GRIP * d);
      if (high > room) y = top + room;
      dy -= d; du *= k; dz *= k; met = true;
    }
  }
  b.netStroke = stroke;
  if (!met) return false;
  b.x = s * (F.HX + u); b.y = y; b.z = z; b.vx = du * s; b.vy = dy; b.vz = dz;
  if (b.curl) b.curl = 0; if (b.lift) b.lift = 0; if (b.wob) b.wob = 0;
  return heard;
}

/** The netting takes the ball on the side it is on: `within` = in the goal, and only through its mouth does it get out again; from outside it never gets in. True when it is to be heard */
export function net(from: Turn, b: Flying, within: boolean): boolean {
  const R = F.BALL, s = Math.sign(b.x), u = behind(b), side = Math.sign(b.z); let heard = false;
  // Beyond the resting back, the same spot can hold a shot stretching the
  // fabric or a ball coming from outside. Keep that distinction only while
  // the ball is carrying the back. A fixed enlarged box blocks outside shots
  // in thin air, and a fixed small box turns a deep strike into a miss.
  if (within || (b.netStroke && behind(from) > F.GD)) {
    if (u > TIED) {
      heard = pocket(from, b, from.left ?? 1 / 120);
      return heard;
    }
    if (Math.abs(b.z) > F.GW - R) { b.z = side * (F.GW - R); b.vz *= -0.2; b.vx *= 0.6; }
    const top = netRoof(u, b.z) - R;
    if (b.y > top) { b.y = top; b.vy *= -0.2; }
    return heard;
  }
  // how far outside of side, roof and back it was and is, metres. It has come through the one it has passed last
  const gap = (p: Spot) => [Math.abs(p.z) - F.GW - R - 0.05, p.y - netRoof(behind(p), p.z) - R, behind(p) - F.GD - R], now = gap(b); if (now.some((g) => g >= 0)) return false;
  const when = gap(from).map((g, i) => (g > 0 ? g / (g - now[i]) : g)), last = when.indexOf(Math.max(...when));
  if (last === 0) { b.z = side * (F.GW + R + 0.06); if (b.vz * side < 0) { heard = b.vz * side < -1; b.vz *= -0.25; b.vx *= 0.5; } }
  else if (last === 1) { b.y = netRoof(u, b.z) + R; b.vy = Math.abs(b.vy) * 0.2; b.vx *= 0.6; b.vz *= 0.6; }
  else { b.x = s * (F.HX + F.GD + R); if (b.vx * s < 0) { heard = b.vx * s < -1; b.vx *= -0.25; } }
  return heard;
}
