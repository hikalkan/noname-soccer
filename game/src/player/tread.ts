import { clamp, hypot, lerp, smooth } from '../core/math.ts';

/**
 * Where a running man puts his feet. A step is planned before the boot is down: while it carries him he runs on, so it has to land where the leg can hold it to the end, and away from where he pushes
 * himself to. Then the boot is slowed down over that spot instead of being dragged into it. Metres and seconds on the pitch, no bones.
 */
export const TREAD = {
  /** seconds before it comes down from which a boot is on its way to one spot on the turf: at a sprint, and more at a walk */ AIM: 0.085, SLOW: 0.05,
  /** m/s a boot gets there faster than he runs himself. What is further away it does not reach: a man who turns on the spot takes a short step */ QUICK: 6,
  /** how far behind his hips a boot still carries him, its heel up, m */ TRAIL: 0.56,
  /** m the boot lands away from the push for every m/s² of it, and at most; the share of that he gives up when he would run away from it before his step is over, turning or pulling up, and setting off */ PUSH: 0.025, WIDE: 0.45, YIELDS: [0.5, 0.8],
  /** who still pushes hard straight ahead when he is at a run already does it with the boot under his weight, not in front of it: he gives up that much less then, and m/s from which on that counts, and at which it does in full */ UNDER: 0.6, RUNS: [4, 5.5],
  /** share of the way he makes on this boot that lies ahead of him when it lands */ AHEAD: 0.42,
  /** radians a heel comes up before the toes leave the turf, and m a leg may be too short for a boot that has only just come down */ ROLL: 1.05, GIVE: 0.05,
  /** m his hips go down at most for a boot he stands on without running: what his leg lacks beyond that the heel makes up for. And rad/s that heel sinks again when the boot takes its next step */ KNEES: 0.16, SINKS: 6,
  /** m between turf and a boot that is about to land, and how far one that is down too early still gets to its spot */ CLEAR: 0.05, SHORT: 0.04,
  /** m beside its spot a boot may come down and simply stand there. What is more than that his joints make up for, but one that lies flat (radians) they pull no faster than DRAG over the turf, m/s: the rest of the way its spot comes to it. And m/s one that has to carry him all of a sudden goes down with at least */ REST: 0.1, DRAG: 0.45, LEVEL: 0.05, DOWN: 1.6,
  /** m/s² from which a man pushes hard, and from which with all he has. With no boot on the turf he can do neither: the next one is down that much sooner, share of the pace of his steps */ HARD: 5, HARDEST: 14, HURRY: 0.2,
  /** m the boot he pushes from may be behind him before the other one has to be down, double steps a second his legs make for that at most, and m/s from which he has no time for it any more, and where he has it all: at a sprint his steps are as quick as they get */ STAYS: 0.6, STEPS: 2.5, FAST: [8, 5.5],
  /** m between a boot that comes down and the one that stands, when they are beside each other */ BESIDE: 0.17,
  /** m of air under a boot that swings through,and m/s it is picked up with when the toes leave the turf */ OVER: 0.02, LIFT: 1.4,
  /** rad/s a boot on the turf rolls at most, and how softly its heel comes off it until it is FLAT radians up */ ROLLS: 16, PEEL: 3, FLAT: 0.03,
};
export interface Spot { x: number; z: number }

/**
 * Where the boot comes down, seen from his hips at that moment. `o` brings what the hips want: how far to the side. (vx, vz) = how fast he is then, (ax, az) = where he pushes, `T` = how long the boot will carry him,
 * `reach` = how far ahead of his hips a leg gets, `calm` = 0 while somebody has thrown him off balance
 */
export function landing(o: Spot, vx: number, vz: number, ax: number, az: number, T: number, reach: number, calm: number): Spot {
  const sx = vx * T + 0.5 * ax * T * T, sz = vz * T + 0.5 * az * T * T, a = hypot(ax, az), k = a > 1e-6 ? (Math.min(a * TREAD.PUSH, TREAD.WIDE) / a) * calm : 0;
  o.x += vx * T * TREAD.AHEAD - ax * k; o.z += vz * T * TREAD.AHEAD - az * k;
  // by the end of it he would be out of reach: he gives up half of his push for it, and the rest of the time his toes go earlier. In a turn that boot has to stay out there; whoever sets off gives up more, or he would run on from a boot that is behind him
  // already and hang in the air until the next one is down. At a run his steps are quick enough for that: straight ahead the boot comes down under him again
  const ex = o.x - sx, ez = o.z - sz, e = hypot(ex, ez), off = clamp((vx * ax + vz * az) / ((a || 1) * hypot(vx, vz, 1)), 0, 1), under = TREAD.UNDER * smooth(TREAD.RUNS[0], TREAD.RUNS[1], hypot(vx, vz)) * smooth(0.9, 0.98, off) * smooth(TREAD.HARD, TREAD.HARDEST, a);
  const over = Math.min(e - TREAD.TRAIL, a * k * (lerp(TREAD.YIELDS[0], TREAD.YIELDS[1], off) - under)); if (over > 0) { o.x -= (ex / e) * over; o.z -= (ez / e) * over; }
  const l = hypot(o.x, o.z); if (l > reach) { o.x *= reach / l; o.z *= reach / l; } return o;
}

/**
 * Double steps a second it takes to have the next boot down before he has run away from the one he pushes from. `rest` = share of its cycle that boot still needs, `behind` = m the one that carries him is behind him already
 * (Infinity = none does), `v` = m/s and `a` = m/s² along his way. A man who pulls up before he gets that far has all the time there is: 0
 */
export function due(rest: number, behind: number, v: number, a: number): number {
  const s = Math.max(0, TREAD.STAYS - behind), q = v * v + 2 * a * s; return q <= 0 && s > 0 ? 0 : Math.min(TREAD.STEPS, (rest * (v + Math.sqrt(Math.max(0, q)))) / Math.max(2 * s, 1e-3));
}

/** one picture further from `x`, moving at `v`, to `to`, where it comes to rest in `left` seconds */
export function alight(x: number, v: number, to: number, left: number, dt: number): number {
  if (left <= dt) return to; const s = dt / left, r = 1 - s; return to + r * r * ((1 + 2 * s) * (x - to) + s * left * v);
}

/** the leg behind him gets no longer: the heel comes up, from `pit` on, just as far as it takes. `short(p)` = m the leg is too short with the heel at p. More than ROLL = the toes have to go as well */
export function heelUp(pit: number, short: (p: number) => number): number {
  if (short(pit) <= 0) return pit; let lo = pit, hi: number = Math.max(pit, TREAD.ROLL); if (short(hi) > 0) return Infinity;
  for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (short(m) > 0) lo = m; else hi = m; } return hi;
}

/**
 * The same for a boot he has to hold on to, whichever way it points. When it lies across his way the ankle comes nearer as the heel goes up, and then further away again: the least heel that is enough lies somewhere in between.
 * Where none is enough, the one that helps most
 */
export function onToes(pit: number, short: (p: number) => number): number {
  let best = pit, least = short(pit); if (least <= 0) return pit; const looks = 14, end = Math.max(pit, TREAD.ROLL);
  for (let i = 1; i <= looks; i++) {
    let lo = lerp(pit, end, (i - 1) / looks), hi = lerp(pit, end, i / looks); const s = short(hi); if (s < least) { least = s; best = hi; } if (s > 0) continue;
    for (let j = 0; j < 6; j++) { const m = (lo + hi) / 2; if (short(m) > 0) lo = m; else hi = m; } return hi;
  }
  return best;
}

/** as far as the heel of a boot that carries him is up one picture later at most: from flat it begins softly, or his ankle would jump ahead over toes that stay where they are */
export const peel = (pit: number, dt: number) => Math.min(pit + TREAD.ROLLS * dt, Math.max(pit, 0) + (pit < TREAD.FLAT ? TREAD.PEEL : TREAD.ROLLS) * dt);

/** what keeps a boot that swings through out of the leg he stands on: how far it has to go aside, `side` and `along` = where it is seen from the other one. `across` = how far that other one stands beyond his hips
 *  because he leans into a turn: then it lies across the way of this leg up to the knee, and the boot has to go round it sooner and for longer */
export const clearOf = (side: number, along: number, gap: number, across: number) => Math.max(0, gap - side) * clamp((0.42 + across - Math.abs(along)) / 0.2, 0, 1);
