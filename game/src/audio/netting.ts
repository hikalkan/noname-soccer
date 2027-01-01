// Side and roof of the net as they are heard. The match has a word only for the back of it (mouth.ts), those two turn the ball without one. So whoever wants to hear them looks at the ball himself: where it was a step ago and where it is now
// Pure logic without sound or DOM, and it only reads: the match never hears of it (tools/goalsound.ts)
import { hypot } from '../core/math.ts';
import { F } from '../game/field.ts';
import { inNet, netRoof } from '../game/mouth.ts';

/** Recut each decoded net take once. The opening hit in the pack is a
 * solid slap. Only the rubbing fibres after it belong in the net. Overlap
 * short, tapered pieces of those fibres as adjacent cords take the load. */
export function softenNet(b: AudioBuffer) {
  const rate = b.sampleRate;
  if (b.duration < 0.24) return;
  for (let ch = 0; ch < b.numberOfChannels; ch++) {
    const out = b.getChannelData(ch), src = out.slice();
    out.fill(0);
    // Milliseconds from contact, source offset, duration and relative gain.
    for (const [at, from, length, gain] of [
      [0, 60, 62, 0.41], [19, 69, 97, 0.64], [54, 38, 71, 0.41],
      [86, 78, 135, 0.59], [126, 52, 66, 0.32], [163, 86, 118, 0.53],
      [213, 61, 110, 0.24], [291, 77, 113, 0.21], [378, 81, 142, 0.11],
    ]) {
      const start = Math.round(at * rate / 1000), a = Math.round(from * rate / 1000);
      const size = Math.min(Math.round(length * rate / 1000), out.length - start);
      for (let i = 0; i < size; i++) {
        const window = Math.sin(Math.PI * i / size);
        out[start + i] += src[a + i] * gain * window * window;
      }
    }
  }
}

interface Flying { netStroke?: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }
/** One touch. into = straight into the sheet, pace = all of it, m/s, both as they were right before */
export interface Touch { face: 'side' | 'roof'; into: number; pace: number }

/** Seconds of a step. LEAST = m/s straight into it, the same that is asked of the back: a slower ball only leans on it. TIED = up to here behind the line, metres, side and roof hang on the wood: whatever is met there is the frame. LEAP = metres, further than a ball flies in a step: somebody has put it there */
const STEP = 1 / 60, LEAST = 3, TIED = 0.2, LEAP = 1.2;
/** Close to the frame the net gives so little that the ball is off it again before the step is over. One that is still this near, metres, was on its way through it and has no more than TURNED of that pace left has been there all the same */
const NEAR = 0.06, TURNED = 0.4;
const behind = (q: Flying) => Math.abs(q.x) - F.HX;

export class Netting {
  private was: Flying | null = null;
  /** m/s with which the ball goes into the next step, 0 = nobody knows, or somebody has it */
  get pace() { const { was } = this; return was ? hypot(was.vx, was.vy, was.vz) : 0; }
  /** The ball after a step, every one of them once. Returns the sheet it has run into in this one, from inside. In a corner that is the one it has met harder: one ball, one touch. As long as it stays in there it is still that touch */
  look(b: Flying & { owner: unknown }): Touch | null {
    const a = this.was; this.was = b.owner ? null : { netStroke: b.netStroke, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz };
    if (!a || b.owner || behind(b) <= TIED || !inNet(b) || (behind(a) > 0 && !inNet(a)) || hypot(b.x - a.x, b.y - a.y, b.z - a.z) > LEAP) return null;
    const X = Math.sign(b.x), Z = Math.sign(b.z);
    /** its pace into a sheet if it has met it now, else 0. `deep` = how far it is in there, metres, as mouth.ts measures it, `to` = its pace that way */
    const met = (deep: (q: Flying) => number, to: (q: Flying) => number) => {
      const from = deep(a), at = deep(b), v = to(a); if (from > 1e-9 || v < LEAST) return 0; if (at > 0) return v;
      const t = -from / v; return at > -NEAR && t < STEP && to(b) < TURNED * v && behind(a) + a.vx * X * t > TIED ? v : 0;
    };
    const side = met((q) => q.z * Z - F.GW + F.BALL, (q) => q.vz * Z), roof = met((q) => q.y - netRoof(behind(q), q.z) + F.BALL, (q) => q.vy);
    return side || roof ? { face: side >= roof ? 'side' : 'roof', into: Math.max(side, roof), pace: hypot(a.vx, a.vy, a.vz) } : null;
  }
}
