import { DUMMY } from '../game/dummy.ts';
import type { Sim } from '../game/sim.ts';
import type { Pl } from '../game/types.ts';

/** seconds the words stand once there was a reason for them: a pass alone is over before anybody has read them */
const STAND = 1;
/** somebody of ours stands behind this man, as the ball sees it, and is nearer than every rival to where a pass that is let run on would come by */
function behind(S: Sim, p: Pl): boolean {
  const b = S.ball, X = p.x - b.x, Z = p.z - b.z, l = Math.hypot(X, Z) || 1, ux = X / l, uz = Z / l, from = b.owner ?? b.last;
  return S.mates(p.team).some((q) => { const x = q.x - p.x, z = q.z - p.z, far = x * ux + z * uz, side = Math.abs(x * uz - z * ux); return q !== from && q.idx > 0 && q.state === 'move' && far >= DUMMY.BEHIND && side <= DUMMY.WIDE + DUMMY.CONE * far && !S.rules.beyond(q) && S.space(p.x + ux * far, p.z + uz * far, 1 - p.team) > side; });
}

/**
 * When the key strip names the button that lets a pass run on (game/dummy.ts): the man a person's pass would go to, or is on its way to, has somebody behind him. That button counts from a moment before the pass is struck,
 * so the words are there before it is. They only look at the match and change nothing: whether it can be done is decided there, when the ball comes.
 */
export class Offer {
  /** the place of the person who would press it, -1 = nobody */ seat = -1; private until = -1; /** who had the ball last time, -1 = it was not in play */ private side = -1;

  /** once for every picture */
  step(S: Sim) {
    const b = S.ball, o = b.owner, t = S.phase === 'play' && !S.so ? (o ?? b.last)?.team ?? -1 : -1; if (t !== this.side) { this.side = t; this.seat = this.until = -1; } if (t < 0 || !S.manned(t)) return;
    const c = S.who(o ?? b.target), to = o ? c?.aimAt : b.target; if (c && to?.idx && to.team === t && behind(S, to)) { this.until = S.now + STAND; this.seat = (o && c.mate ? c.mate : c).seat; /* of two on one side the one who passes is not the one who gets it */ }
    else if (S.now > this.until) this.seat = -1;
  }
}
