import { hypot, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/**
 * What the arrows mean while a pass button is down. A hand never lets go of everything at once: of two keys one comes up first, and the arrow often before
 * the button. That is no new wish. A stick trembles, that is none either. Seconds, radians.
 */
const HAND = { /** one key of two that has come up: so long it may just be the first to go */ LIFT: 0.08, /** a stick with less left than this share of its push is on its way back */ BACK: 0.7, /** the arrow has turned that far: he means something else */ TURN: 0.12, /** nobody has looked for that long: another press */ GONE: 0.05 };
interface Held { /** when it was last looked at */ at: number; charge: number; /** the arrow he means */ mx: number; mz: number; /** the way it pointed when the ring was last free to go anywhere, NaN = nowhere */ way: number; /** since when a key is missing, -1 = none */ missing: number }
const hands = new WeakMap<Pl, Held>();

/** all arrows let go, or one of the two that make a diagonal */
const lifted = (h: { mx: number; mz: number }, mx: number, mz: number) => hypot(mx, mz) <= 0.2 ? hypot(h.mx, h.mz) > 0.2 : !mx !== !mz && (mx ? mx * h.mx > 0 && Math.abs(h.mz) > 0.2 : mz * h.mz > 0 && Math.abs(h.mx) > 0.2);

/** a stick on its way back to the middle: still the same side, but he has let go of it */
const eased = (h: Hand, mx: number, mz: number) => mx * h.mx + mz * h.mz > 0 && hypot(mx, mz) < HAND.BACK * hypot(h.mx, h.mz);
/**
 * The arrows of one person as he means them when he points at a place and not at a man: the corner of a shot, the post of a cross. No ring holds on to that for him, so his hand has to:
 * what has only just come up still counts, and is forgotten a few steps later. A new way counts at once
 */
export class Hand {
  mx = 0; mz = 0; private missing = -1;
  /** once in every step, whatever button is down */
  feel(now: number, mx: number, mz: number) {
    if (lifted(this, mx, mz) || eased(this, mx, mz)) { if (this.missing < 0) this.missing = now; if (now - this.missing < HAND.LIFT) return; }
    this.missing = -1; this.mx = mx; this.mz = mz;
  }
}

/** The arrow this press of the button is about. `same` = it still says what it said when somebody got the ring, so he is the one who is meant wherever he has run since. Asked in every step while the button is down */
export function press(S: Sim, p: Pl, mx: number, mz: number, charge: number): { mx: number; mz: number; same: boolean } {
  const h = hands.get(p), none = hypot(mx, mz) <= 0.2, way = none ? NaN : Math.atan2(mx, mz); if (!h || S.now - h.at > HAND.GONE || charge < h.charge) { hands.set(p, { at: S.now, charge, mx, mz, way, missing: -1 }); return { mx, mz, same: false }; }
  h.at = S.now; h.charge = charge;
  if (lifted(h, mx, mz)) { if (h.missing < 0) h.missing = S.now; if (none || S.now - h.missing < HAND.LIFT) return { mx: h.mx, mz: h.mz, same: true }; }
  h.missing = -1; h.mx = mx; h.mz = mz; const same = none || Math.abs(wrapPi(way - h.way)) < HAND.TURN; if (!same) h.way = way; return { mx, mz, same };
}
/** the button has just been let go: the ring was there to see while it was down */
export const shown = (S: Sim, p: Pl) => S.now - (hands.get(p)?.at ?? -9) <= HAND.GONE;
