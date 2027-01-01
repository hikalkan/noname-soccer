import { clamp01, lerp, smooth } from '../core/math.ts';
import { craft } from './closing.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * A shot that is none, as the keeper takes it. He has seen the leg go back and the hips point somewhere, and has his weight on the leg he would push off with. When the boot stops at the ball it is
 * still there: for a moment he cannot go to the other side, neither with his feet nor with his hands. What he has not seen he does not fall for: hips that point straight at him give nothing away.
 * It goes by the distance. From far off he has time to wait for the ball, from near he has to go with the leg; and a man who is at his toes already runs into him before it helps.
 */
const STEP = {
  /** metres to the man up to which he believes all of it, and from which on nothing; what the best makes of it. He has seen many of them, but near his goal he goes with a leg that really goes back as well: he is only a little cooler about it */ NEAR: 5, FAR: 11, COOL: 0.8,
  /** seconds until his weight is back when all of it was on one leg: the poorest and the best. Eyes, hands and pace of a master are his own matter; a body on the wrong foot is nearly as heavy as anybody's */ HEAVY: 0.36, LIGHT: 0.29,/** less than that is no step, share of his weight */ LEAST: 0.15, /** as fast as he goes sideways, m/s (`move` in sim.ts) */ PACE: 4.3,
  /** beside him by more than that he does not get to it from the wrong foot, metres */ BESIDE: 0.3, /** once bitten: that much less of the next one, and he has forgotten it after so many seconds */ WARY: 0.45, FORGET: 90,
};
interface Foot { /** the leg he stands on: 1 = towards +z, -1, 0 = both */ side: number; /** how much of his weight, 0..1 */ load: number; /** m/s he still had that way, and from when until when he carries it; `till` 0 = the leg is still on its way */ v: number; from: number; till: number; /** when he was last taken in */ sold: number }
const feet = new WeakMap<Pl, Foot>();

/** how much of what he sees he takes for a shot, 0..1, with the man that far away */
export const believes = (S: Sim, p: Pl, away: number) => (1 - smooth(STEP.NEAR, STEP.FAR, away)) * lerp(1, STEP.COOL, craft(S, p)) * (1 - STEP.WARY * (1 - clamp01((S.now - (feet.get(p)?.sold ?? -STEP.FORGET)) / STEP.FORGET)));
/** the leg is on its way and he goes with it: `load` = how much of him, + = towards +z */
export function brace(p: Pl, load: number) {
  let f = feet.get(p); if (!f) feet.set(p, (f = { side: 0, load: 0, v: 0, from: 0, till: 0, sold: -STEP.FORGET })); const side = Math.sign(load), n = Math.abs(load); if (f.till || side !== f.side) { f.side = side; f.load = n; f.till = 0; } else f.load = Math.max(f.load, n);
}
/** he is still on the wrong foot for something that lies `dz` metres beside him */
export const stuck = (S: Sim, p: Pl, dz: number) => { const f = feet.get(p); return !!f && f.till > S.now && dz * f.side < -STEP.BESIDE; };
/** No shot after all, and by now he knows where he wants to go. To the other side he only gets when he is over his feet again */
export function carry(S: Sim, p: Pl) {
  const f = feet.get(p); if (!f?.side) return;
  if (!f.till) { if (f.load < STEP.LEAST) { f.side = 0; return; } f.v = Math.max(0, p.vz * f.side); f.from = f.sold = S.now; f.till = S.now + f.load * lerp(STEP.HEAVY, STEP.LIGHT, craft(S, p)); }
  if (f.till <= S.now) { f.side = 0; return; } const on = (f.v / STEP.PACE) * ((f.till - S.now) / (f.till - f.from)); if (p.wz * f.side < on) { p.wz = f.side * on; p.run = false; }
}
