import { clamp, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * Where a man has his eyes, and what it costs him. His head goes along with the ball as far as his neck lets it; whoever is further round than the corner of his eye, or hidden behind somebody, gets through to him later.
 * That is why he looks over his shoulder now and then, a good one more often, and for that moment he does not see what is in front of him. Whoever closes a man down, or has the ball near and in front of him, keeps his eyes on it.
 * Nothing in here throws dice or knows a button: two men see the same turn at different times only because they stand, run and look differently and have more or less breath left. Nobody is born quicker at it.
 */
const GLANCE = {
  /** radians: so far round goes his head, and so far when he looks over his shoulder */ NECK: 1.3, ROUND: 2.1, /** off his nose: up to here he sees every step, from there on nothing */ CLEAR: 1, LOST: 1.7,
  /** it is not his duel: he has the pass in mind as well, and of the man with the ball he sees that much at best */ ASIDE: 0.7,
  /** somebody in the way hides that much of a man; metres beside the line between the two: all of it, nothing any more */ HIDES: 0.45, BODY: 0.25, PAST: 0.65,
  /** seconds until he turns his head for somebody he does not see, the worst and the best; no picture of anybody gets older than that */ SLOW: 0.2, QUICK: 0.11, OLDEST: 0.5,
  /** seconds from one look over his shoulder to the next, the worst and the best, and how long it takes; a ball in front of him and nearer than that many metres he does not let out of his eyes */ SELDOM: 1.6, OFTEN: 1, LOOK: 0.2, NEAR: 8,
  /** seconds until he has seen that another one has taken his man over, the worst and the best */ LATE: 0.25, SOON: 0.14,
  /** share of his time a man out of breath loses */ TIRED: 0.2,
};

/** how long he takes to see something, 1 = with fresh legs, whoever he is */
export const tempo = (S: Sim, p: Pl) => 1 + GLANCE.TIRED * (1 - S.clinch['wind'][p.id]) /* the shoulders keep the only book on his breath */;

/** seconds he still goes after a man somebody else goes after already */
export const leaves = (S: Sim, p: Pl, sk: number) => lerp(GLANCE.LATE, GLANCE.SOON, sk) * tempo(S, p);

/** he is looking over his shoulder just now. Everybody has a rhythm of his own */
const peeks = (S: Sim, p: Pl, sk: number) => { const every = lerp(GLANCE.SELDOM, GLANCE.OFTEN, sk); return ((S.now / every + p.idx * 0.37) % 1) * every < GLANCE.LOOK; };
/** how much of o somebody else hides from p, 0..1 */
function hidden(S: Sim, p: Pl, o: Pl) {
  const dx = o.x - p.x, dz = o.z - p.z, d = hypot(dx, dz) || 1; let m = 0;
  for (const q of S.ps) { if (q === p || q === o || q.off || q.state === 'down') continue; const x = q.x - p.x, z = q.z - p.z, f = (x * dx + z * dz) / d; if (f > 0.5 && f < d - 0.3) m = Math.max(m, smooth(GLANCE.PAST, GLANCE.BODY, Math.abs(x * dz - z * dx) / d)); }
  return m;
}
/** how well p sees what o does, 0..1. Shoulder to shoulder he feels it, and whoever closes a man down has his eyes on him even while he gives ground with his back half turned */
function sees(S: Sim, p: Pl, o: Pl, sk: number) {
  if (p.rub.foe === o || (S.press[p.team] === p && S.ball.owner === o)) return 1;
  const b = S.ball, off = (x: number, z: number) => wrapPi(Math.atan2(x - p.x, z - p.z) - p.face), ball = off(b.x, b.z), at = off(o.x, o.z), fixed = Math.abs(ball) < GLANCE.NECK && hypot(b.x - p.x, b.z - p.z) < GLANCE.NEAR;
  const head = !fixed && peeks(S, p, sk) ? Math.sign(at) * GLANCE.ROUND : clamp(ball, -GLANCE.NECK, GLANCE.NECK), eye = 1 - smooth(GLANCE.CLEAR, GLANCE.LOST, Math.abs(wrapPi(at - head))); return eye && eye * (S.ball.owner === o ? GLANCE.ASIDE : 1) * (1 - GLANCE.HIDES * hidden(S, p, o));
}

/** match time of the newest picture a man has of every other one, by the `id` of that one */
const pictures = new WeakMap<Pl, Float64Array>();
/** Seconds between what o does and what p knows of it, `lag` = with his eyes on him. He can lose sight of somebody, but he does not forget what he has seen: his picture gets older, it never goes back in time */
export function age(S: Sim, p: Pl, o: Pl, sk: number, lag: number) {
  let at = pictures.get(p); if (!at) pictures.set(p, (at = new Float64Array(22).fill(-9))); const late = lag + (1 - sees(S, p, o, sk)) * lerp(GLANCE.SLOW, GLANCE.QUICK, sk);
  at[o.id] = Math.max(at[o.id], S.now - Math.min(late, Math.max(lag, GLANCE.OLDEST))); return Math.max(lag, S.now - at[o.id]);
}
