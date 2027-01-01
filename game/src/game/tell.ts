import { clamp } from '../core/math.ts';

/** seconds of looking until he has no doubt left, and how much faster than that he drops a side again once the body says something else */
const SURE = 1, DROP = 2.5;

/**
 * What one of the two at the mark makes of the other: from his body alone, and as it was a moment ago.
 * No button, no aim and no ball gets in here, so nobody can know what he could not have seen.
 */
export class Tell {
  /** the side he expects, -1 .. 1: the further from 0 the surer he is */ side = 0;
  private past: number[] = []; private lag: number; private least: number;
  /** `lag` = seconds his eyes and his head need, `least` = what shows less than that may mean anything */
  constructor(lag: number, least: number) { this.lag = lag; this.least = least; }
  /** every step: how far the other one's body points to a side right now */
  see(x: number, dt: number) {
    this.past.push(x); if (this.past.length <= Math.round(this.lag / dt)) return;
    const seen = this.past.shift()!, to = Math.abs(seen) > this.least ? Math.sign(seen) : 0, step = (to && to * this.side >= 0 ? dt : dt * DROP) / SURE; this.side += clamp(to - this.side, -step, step);
  }
}
