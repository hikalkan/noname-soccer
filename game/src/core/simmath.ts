/*
 * Math for everything a match is made of. The standard lets every engine round sin, exp or hypot in its own way, and two browsers would soon play two different matches out of the same buttons.
 * In here there are only + - * / and what else is fixed to the last bit (sqrt, floor, min ..), always in the same order, so everybody gets the same number. How good these numbers are: tools/simmath.ts.
 * A file of the simulation puts it in the place of the engine's:   import * as Math from '../core/simmath.ts';
 * `random` is missing on purpose. And a ** b is the engine's again, or whatever the bundler has made of it: in a match it is Math.pow(a, b).
 */
export const { PI, abs, ceil, floor, imul, max, min, round, sign, sqrt, trunc } = Math;

/** a quarter of a turn in three parts. The first two are so short that a million times each of them is still exact */
const QUARTER = 0x1921fb544 / 0x100000000, QUARTER2 = 0x42d18469 / 0x100000000 / 0x100000000, QUARTER3 = (0x898cc517 + 0x01b839a2 / 0x100000000) / 0x100000000 / 0x100000000 / 0x100000000;
/** the same for the logarithm of 2 */
const LN2 = 0xb17217f7 / 0x100000000, LN2B = (0xd1cf79ab + 0xc9e3b398 / 0x100000000) / 0x100000000 / 0x100000000;
const TURN = PI * 2, HALF = PI / 2, PER_QUARTER = 2 / PI, PER_LN2 = 1 / (LN2 + LN2B), ROOT = sqrt(0.5);
/** what PI and its half are short of */
const PI_REST = 1.2246467991473532e-16, HALF_REST = 6.123233995736766e-17;
/** 1 / n!, for the series of sin, cos and exp */
const F3 = 1 / 6, F4 = 1 / 24, F5 = 1 / 120, F6 = 1 / 720, F7 = 1 / 5040, F8 = 1 / 40320, F9 = 1 / 362880, F10 = 1 / 3628800, F11 = 1 / 39916800, F12 = 1 / 479001600, F13 = 1 / 6227020800, F14 = 1 / 87178291200, F15 = 1 / 1307674368000, F16 = 1 / 20922789888000, F17 = 1 / 355687428096000;
/** 1 / n, for those of atan and log */
const N3 = 1 / 3, N5 = 1 / 5, N7 = 1 / 7, N9 = 1 / 9, N11 = 1 / 11, N13 = 1 / 13, N15 = 1 / 15, N17 = 1 / 17, N19 = 1 / 19, N21 = 1 / 21;
/** the angle whose tangent is 0, 1/8, 2/8 .. 1, and what each of these numbers is short of */
const ANGLE = [0, 0.12435499454676144, 0.24497866312686414, 0.35877067027057225, 0.4636476090008061, 0.5585993153435624, 0.6435011087932844, 0.7188299996216245, 0.7853981633974483];
const ANGLE_REST = [0, -3.1253241424539383e-18, 1.0698755618734451e-17, -2.4623815582638635e-17, 2.2698777452961687e-17, -5.4556305485916264e-18, 1.5834785051444286e-17, -2.1478388444456983e-17, 3.061616997868383e-17];
/** 2 to the power of -540 .. 540 */
const TWO = new Float64Array(1081).fill(1); for (let i = 1; i <= 540; i++) { TWO[540 + i] = TWO[539 + i] * 2; TWO[540 - i] = TWO[541 - i] / 2; }

/** The sine of x >= 0, a quarter of a turn further on for every `on`. Whole quarters are taken off until at most half of one is left, r + rest, and for that much the series is short */
function wave(x: number, on: number): number {
  if (x > 2e6) x %= TURN;      // that far out two neighbouring numbers are not much closer to each other than what this loses
  const k = Math.floor(x * PER_QUARTER + 0.5), a = x - k * QUARTER, b = k * QUARTER2, s = a - b, d = s - a, lost = a - (s - d) - (b + d) - k * QUARTER3, r = s + lost, rest = s - r + lost, z = r * r, w = z * z, q = k + on; let y: number;
  if (q & 1) { const h = 0.5 * z, c = 1 - h; y = c + (1 - c - h + (w * (F4 - z * F6 + w * (F8 - z * F10 + w * (F12 - z * F14 + w * F16))) - r * rest)); }
  else y = r + (rest * (1 - 0.5 * z) - r * z * (F3 - z * F5 + w * (F7 - z * F9 + w * (F11 - z * F13 + w * (F15 - z * F17)))));
  return q & 2 ? -y : y;
}
export const sin = (x: number): number => (x > 0 ? wave(x, 0) : x < 0 ? -wave(-x, 0) : x);
export const cos = (x: number): number => wave(Math.abs(x), 1);
export const tan = (x: number): number => sin(x) / cos(x);

/** Everything is turned into the eighth of a circle where the tangent goes from 0 to 1, and there the nearest ANGLE leaves very little to work out */
export function atan2(y: number, x: number): number {
  const up = Math.abs(y), on = Math.abs(x), steep = up > on, long = steep ? up : on, short = steep ? on : up, q = short === long ? (long === 0 ? 0 : 1) : short / long;
  const k = Math.floor(q * 8 + 0.5), c = k * 0.125, t = (q - c) / (1 + q * c), z = t * t, w = z * z, a = ANGLE[k] + (ANGLE_REST[k] + (t - t * z * (N3 - z * N5 + w * (N7 - z * N9 + w * (N11 - z * N13)))));
  const back = x < 0 || (x === 0 && 1 / x < 0), r = steep ? (back ? HALF + (a + HALF_REST) : HALF - (a - HALF_REST)) : back ? PI - (a - PI_REST) : a;
  return y < 0 || (y === 0 && 1 / y < 0) ? -r : r;
}
export const atan = (x: number): number => atan2(x, 1);
export const asin = (x: number): number => atan2(x, Math.sqrt((1 - x) * (1 + x)));
export const acos = (x: number): number => atan2(Math.sqrt((1 - x) * (1 + x)), x);

/** as many times 2 as there are in it, and a series for the rest */
export function exp(x: number): number {
  if (x > 709.782712893384) return Infinity; if (x < -745.2) return 0;
  const k = Math.floor(x * PER_LN2 + 0.5), a = x - k * LN2, b = k * LN2B, r = a - b, z = r * r, w = z * z, half = k >> 1;
  const even = 0.5 + z * F4 + w * (F6 + z * F8 + w * (F10 + z * F12)), odd = F3 + z * F5 + w * (F7 + z * F9 + w * (F11 + z * F13));
  return (1 + (r + (a - r - b + z * (even + r * odd)))) * TWO[540 + half] * TWO[540 + k - half];
}
/** the way back: x is 2 to the power of k times 1 + f, and with s = f / (2 + f) the logarithm of 1 + f is 2 * (s + s^3 / 3 + s^5 / 5 ..) = f - s * (f - more) */
export function log(x: number): number {
  if (!(x > 0 && x < Infinity)) return x === 0 ? -Infinity : x > 0 ? x : NaN;
  let k = 0; while (x < 1 / 65536) { x *= 65536; k -= 16; } while (x < ROOT) { x *= 2; k--; } while (x > 65536) { x /= 65536; k += 16; } while (x > 2 * ROOT) { x /= 2; k++; }
  const f = x - 1, s = f / (2 + f), z = s * s, w = z * z, more = 2 * z * (N3 + z * N5 + w * (N7 + z * N9 + w * (N11 + z * N13 + w * (N15 + z * N17 + w * (N19 + z * N21)))));
  return k * LN2 + (f - (s * (f - more) - k * LN2B));
}

function power(b: number, e: number): number {
  const whole = e === Math.floor(e);
  if (whole && Math.abs(e) <= 64) { let y = 1; for (let n = Math.abs(e); n; n >>= 1) { if (n & 1) y *= b; b *= b; } return e < 0 ? 1 / y : y; }
  if (b < 0) return !whole ? NaN : e % 2 ? -power(-b, e) : power(-b, e);
  return exp(e * log(b));
}
/** nearly always it is a square */
export const pow = (b: number, e: number): number => (e === 2 ? b * b : power(b, e));

/** Two sides or three, measured in the longest of them. What gets lost where the first two squares meet goes on to the third */
export function hypot(x: number, y: number, z?: number): number {
  const a = Math.abs(x), b = Math.abs(y), c = z === undefined ? 0 : Math.abs(z); if (a === Infinity || b === Infinity || c === Infinity) return Infinity;
  if (z === undefined) { const long = Math.max(a, b), k = long && Math.min(a, b) / long; return Math.sqrt(1 + k * k) * long; }
  const long = Math.max(a, b, c); if (long === 0) return 0;
  const p = a / long, q = b / long, r = c / long, pp = p * p, qq = q * q, sum = pp + qq; return Math.sqrt(sum + (r * r - (sum - pp - qq))) * long;
}
