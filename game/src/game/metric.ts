import { TAU, wrapPi as round } from '../core/math.ts';
import * as Math from '../core/simmath.ts';

/*
 * Sums that are asked hundreds of times in every step, without what makes the general ones slow. Each of them gives the same number as that one down to the last bit,
 * so a match stays the match it was: tools/stepcost.ts holds them against each other.
 */
/** How long a way is. Math.hypot takes any number of sides and makes a list of them first, and here there are nearly always two. Then it does what the engine does */
export function hypot(x: number, z: number, y?: number): number {
  if (y !== undefined) return Math.hypot(x, z, y); const a = Math.abs(x), b = Math.abs(z), long = a < b ? b : a, short = a < b ? a : b; if (long === 0) return short;
  if (!(long < Infinity)) return Math.hypot(x, z); const k = short / long; return Math.sqrt(1 + k * k) * long;
}
/** an angle between -pi and pi. Most of them lie there already, or less than a turn above it: then there is nothing to divide */
export const wrapPi = (a: number) => { const b = a + Math.PI; return b >= 0 && b < TAU ? b - Math.PI : round(a); };
/** where that is in something that runs from 0 to 1 and begins again */
export const cycle = (x: number) => { const t = (x > -1 && x < 1 ? x : x % 1) + 1; return t < 1 ? t : t < 2 ? t - 1 : t % 1; };
