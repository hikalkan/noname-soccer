import { clamp01 } from '../core/math.ts';
import type { Clock } from './actors.ts';

/*
 * The clock of the picture while a shot is on its way. From the boot into the goalmouth, off whatever it meets there and out to whoever goes for the rebound it runs at the pace of the match:
 * nothing is slowed down and nothing is held because it may go in, not for a FIRTINA and not for a save either. How hard it was is said by the lens, the sound and the turf (app.ts).
 * Only a goal has a pace of its own, and that begins behind the line: goalbeat.ts. It knows by itself when the net is tight, so the net does not hold the clock either.
 * Seconds are real ones. The match itself never hears of any of this.
 */
/** m/s: a ball no faster than FROM, a placed shot into the keeper's arms, shakes nothing; FULL is a storm shot at the end of its way */
const PACE = { FROM: 22, FULL: 32 };

/** what it can meet */
export type Meets = 'wood' | 'glove' | 'body' | 'net';

export class FlightBeat {
  constructor(private clock: Clock) {}
  /** A strike at goal. Whatever has held the picture up or slowed it down before is over with it, at once: a clock that only drifts back to full pace takes that time off the flight of the ball */
  strike() { const c = this.clock; c.stop = c.slow = c.due = 0; c.ts = c.tsWant = 1; c.curve = null; }
  /** The ball has met something at `v` m/s. Returns how hard that was, 0..1; the clock never hears of it, whatever it was */
  meets(_on: Meets, v: number): number { return clamp01((v - PACE.FROM) / (PACE.FULL - PACE.FROM)); }
}
