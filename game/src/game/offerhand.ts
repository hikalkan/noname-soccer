import type { Vector3 } from 'three';
import { clamp, clamp01, damp, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import { CLIPS } from '../player/clips.ts';
import { F } from './field.ts';
import { course, PASS } from './passing.ts';
import type { Sim } from './sim.ts';
import { BODY } from './strike.ts';
import type { Pl, Route } from './types.ts';

/*
 * Who asks a person for the ball. A raised hand is a promise: the pass that button would play to him now gets there along the grass, before any rival and onside. So only one man asks at a time, the one
 * it helps most, first with his eyes and then with his hand, and the hand comes down as soon as the promise no longer holds. A picture of the match and no more: nothing flows back, and no dice of the
 * match are thrown. Metres, seconds, radians.
 */
export const ASK = {
  /** from the ball to him, before his hand goes up and while it is up */ NEAR: [8.5, 6.5], FAR: [28, 31],
  /** the straight way to him as anybody sees it, 0 = shut .. 1 = clean */ LINE: [0.25, 0.08], /** time in hand over the quickest rival. It melts away while the passer sees the hand, holds the button and swings: with less than the second one left he would play it into a rival, so the hand is down before that */ SPARE: [0.33, 0.22], /** less than so much is a risk, and only a ball that opens the match is worth it */ SAFE: 0.5, /** and room around him where he gets it */ ROOM: [3, 1.6],
  /** that far behind the offside line */ ONSIDE: [0.5, 0.1], /** no further round from where the passer faces */ ROUND: [1.9, 2.8], /** he looks so far ahead before he moves his hand */ SOON: 0.4,
  /** by then no nearer to the ball than this */ APART: 7.5, /** nor the passer turned further away from him, nor he from the passer */ AWAY: [1.8, 2.6], /** and the way no narrower */ WIDE: 0.7,
  /** a pass that is worth less than this is not worth a shout, see `worth` */ WORTH: 0.62,
  /** he looks at the passer before he moves his hand, longer when he has to look over his shoulder */ EYES: [0.2, 0.32], /** and so quickly his head goes there, 1/s */ HEAD: 12,
  /** radians from where he faces to the passer: his neck does that much alone, then his shoulders open by up to TRUNK while his legs run on, OPEN = how soon, 1/s. From there no look goes further round than BACK */
  NECK: 1.2, TRUNK: 0.7, OPEN: 10, BACK: 2.1,
  /** and that is as far round as shoulders, neck and eyes get together, before his hand goes up and while it is up: with the passer straight behind him, or on his way round to the other side, he waits for a better moment */ BLIND: [2.85, 3.2],
  /** between two looks for somebody, and between two at the one who asks */ LOOK: 0.1, CHECK: 0.05,
  /** until somebody asks: after the ball has got to its man, after a hand that nobody has answered, and after one that had to come down */ FIRST: [0.1, 0.35], REST: [0.7, 1.6], AGAIN: [0.15, 0.4],
  /** the same man does not ask again before that */ SAME: 3.5,
};
const [TAP, FULL] = PASS.REACH.pass;
/** how long a person holds the button for somebody `D` metres away: the way back through `distance` of passing.ts */
const press = (D: number) => lerp(PASS.TAP, 1, clamp01(Math.log(D / TAP) / Math.log(FULL / TAP)));
/** where `q` has the passer, radians to his own left from where he faces */
const bearing = (q: Pl, o: Pl) => wrapPi(Math.atan2(o.x - q.x, o.z - q.z) - q.face);
/** the way somebody is turning to: his body has followed his next step long before a hand is up */
const heading = (p: Pl) => (hypot(p.wx, p.wz) > 0.2 ? Math.atan2(p.wx, p.wz) : p.face);

/** Everybody goes on as he does now: will it still be so when his hand is up? Not on top of each other, the way still open, room around him, and neither of the two about to turn his back on the other */
function lasts(S: Sim, o: Pl, q: Pl) {
  const h = ASK.SOON, b = S.ball, foe = 1 - o.team, x = q.x + q.vx * h, z = q.z + q.vz * h, bx = b.x + o.vx * h, bz = b.z + o.vz * h, way = Math.atan2(x - bx, z - bz);
  if (hypot(x - bx, z - bz) < ASK.APART || (o.state !== 'trick' && Math.abs(wrapPi(way - heading(o))) > ASK.AWAY[0]) || Math.abs(wrapPi(way + Math.PI - heading(q))) > ASK.AWAY[1]) return false;
  const men = S.ps.map((f) => ({ team: f.team, off: f.off, state: f.state, x: f.x + f.vx * h, z: f.z + f.vz * h })); return S.space(x, z, foe, men) >= ASK.ROOM[0] && S.lane(bx, bz, x, z, foe, men) >= ASK.WIDE;
}

/** The pass the button would play to him, null = he had better keep quiet. `up` = 1 while his hand is up: a promise takes more than it takes to keep it, so that no hand flickers */
export function open(S: Sim, o: Pl, q: Pl, up: 0 | 1): Route | null {
  if (q.state !== 'move' || q.off || q.trap || q.leap > 0 || q.daze > 0) return null;
  const b = S.ball, foe = 1 - o.team, D = hypot(q.x - b.x, q.z - b.z), turn = o.state === 'trick' ? 0 : Math.abs(wrapPi(Math.atan2(q.x - o.x, q.z - o.z) - o.face));
  if (D < ASK.NEAR[up] || D > ASK.FAR[up] || turn > ASK.ROUND[up] || S.rules.beyond(q, -ASK.ONSIDE[up]) || S.lane(b.x, b.z, q.x, q.z, foe) < ASK.LINE[up]) return null;
  if (!up && !lasts(S, o, q)) return null;
  const r = course(S, o, q, 'pass', press(D)), late = Math.max(0, turn - 1.5) / BODY.SPIN;
  return !r.air && r.m - late >= ASK.SPARE[up] && S.space(r.x, r.z, foe) >= ASK.ROOM[up] ? r : null;
}
/** What the pass is good for: grass gained, a run into it, the ball back in front of goal, a way out for somebody with a rival on him, less what it risks. The other person on his side comes first */
function worth(S: Sim, o: Pl, q: Pl, r: Route) {
  const b = S.ball, d = S.dir[o.team], foe = 1 - o.team, on = (r.x - b.x) * d, back = b.x * d > F.HX - 20 && Math.abs(b.z) > 9 && on < 1 && F.HX - r.x * d < 24 && Math.abs(r.z) < 12;
  const run = smooth(2.5, 6, q.vx * d) * smooth(2, 8, on), help = on < 3 ? smooth(4.5, 2, S.space(o.x, o.z, foe)) : 0, risk = smooth(ASK.SAFE, ASK.SPARE[0], r.m);
  return 0.8 * smooth(-2, 16, on) + 0.3 * smooth(1, 8, S.space(r.x, r.z, foe)) + 0.35 * Math.min(r.m, 0.6) + 0.5 * run + (back ? 0.7 : 0) + 0.3 * help + (S.who(q) ? 0.4 : 0) - 0.4 * risk;
}

export class OfferHand {
  /** who asks, whom, since when, and with which clip */ private man: Pl | null = null; private from: Pl | null = null; private at = -9; clip = '';
  /** match time of the next look, the step it has been brought up to, and how many have asked */ private next = 0; private tick = -1; private n = 0;
  /** who has asked last, and until when he keeps quiet */ private last: Pl | null = null; private quiet = -9;
  /** the side he has the passer on, 1 = his left: hand, eyes and shoulders agree on it. Seconds his eyes are ahead of his hand, how far his shoulders are open, and match time of that */ private side = 1; private lead = 0; private turn = 0; private seen = 0;
  clear() { this.man = this.from = this.last = null; this.next = 0; }
  asks(p: Pl) { return this.man === p; }

  /** `t` = match time of the picture, `busy` = his hands are doing something else. Seconds since his hand has begun to move, below 0 only his eyes ask. null = he does not */
  read(S: Sim, p: Pl, t: number, busy: (q: Pl) => boolean): number | null {
    if (S.tick !== this.tick) { this.tick = S.tick; this.step(S, busy); }
    return this.man === p ? t - this.at - this.lead : null;
  }
  /** Once per picture for whoever asks: leaves in `look` where his eyes go, always over the shoulder on the passer's side. Returns how far his shoulders have opened to him, radians to his own left */
  glance(p: Pl, t: number, look: Vector3): number {
    const o = this.from!, s = this.side, a = this.round(p, o), D = hypot(o.x - p.x, o.z - p.z);
    this.turn = damp(this.turn, clamp(a - ASK.NECK, 0, ASK.TRUNK), ASK.OPEN, Math.max(0, t - this.seen)); this.seen = t;
    const f = p.face + s * Math.min(a, this.turn + ASK.BACK); look.set(p.x + Math.sin(f) * D, 1.5, p.z + Math.cos(f) * D); return s * this.turn;
  }
  /** how far round to the passer over that shoulder, radians: more than half a turn once he is beyond straight behind him */
  private round(p: Pl, o: Pl) { const half = Math.PI / 2; return wrapPi(this.side * bearing(p, o) - half) + half; }
  private step(S: Sim, busy: (q: Pl) => boolean) {
    const o = S.ball.owner, m = this.man, now = S.now;
    if (!o?.idx || S.phase !== 'play' || S.so || S.pk || S.set?.taker === o || o.state === 'kick' || !S.manned(o.team)) { if (m) this.rest(now, ASK.AGAIN); return; }
    if (o !== this.from) { this.from = o; this.rest(now, ASK.FIRST); return; }
    if (now < this.next && this.next < now + 6) return;
    if (!m) { this.next = now + ASK.LOOK; if (o.state === 'move') this.pick(S, o, busy); return; }
    this.next = now + ASK.CHECK; const up = now - this.at > this.lead, k = up ? 1 : 0, r = open(S, o, m, k); if (this.round(m, o) > ASK.BLIND[k] || !r || (!up && worth(S, o, m, r) < ASK.WORTH) /* what he has only looked for so far is still worth a hand */) { if (up) this.rest(now, ASK.AGAIN); else this.man = null; /* nobody has seen a hand yet: somebody else may ask at once */ } else if (now - this.at > this.lead + CLIPS[this.clip].dur) this.rest(now, ASK.REST);
  }
  /** whoever asks has done so, and nobody does for a while */
  private rest(now: number, [a, b]: number[]) { if (this.man) { this.last = this.man; this.quiet = now + ASK.SAME; } this.man = null; this.next = now + lerp(a, b, this.dice(1)); }
  private pick(S: Sim, o: Pl, busy: (q: Pl) => boolean) {
    let best = ASK.WORTH, way: Route | null = null;
    for (const q of S.mates(o.team)) {
      if (q === o || !q.idx || busy(q) || (q === this.last && S.now < this.quiet) || Math.abs(bearing(q, o)) > ASK.BLIND[0]) continue;
      const r = open(S, o, q, 0), v = r ? worth(S, o, q, r) : 0; if (v > best) { best = v; way = r; this.man = q; }
    }
    if (!this.man) return; const a = bearing(this.man, o), [soon, late] = ASK.EYES; this.n++; this.at = this.seen = S.now; this.next = S.now + ASK.CHECK; this.turn = 0; this.lead = lerp(soon, late, smooth(ASK.NECK, ASK.BLIND[0], Math.abs(a)));
    this.side = (Math.abs(a) < 0.35 ? this.dice(2) < 0.5 : a > 0) ? 1 : -1; this.clip = this.sign(S, this.man, way!);
  }
  /** On his way forward he throws an arm up or points at the grass he wants it on, somebody close by holds both hands open for it, somebody far away waves. Always the hand on the side of the ball */
  private sign(S: Sim, q: Pl, r: Route) {
    const b = S.ball, d = S.dir[q.team];
    const run = q.vx * d > 3 && Math.sin(q.face) * d > 0.7, near = hypot(r.x - b.x, r.z - b.z) < 15, name = run ? (this.dice(3) < 0.4 ? 'g_point' : 'g_call') : this.dice(3) < (near ? 0.7 : 0.25) ? 'g_open' : 'g_call'; return this.side > 0 ? name + '_M' : name;
  }
  /** the same hands at the same moments in the same match */
  private dice(k: number) { const x = Math.sin((this.from?.id ?? 0) * 12.9898 + this.n * 78.233 + k * 37.719) * 43758.5453; return x - Math.floor(x); }
}
