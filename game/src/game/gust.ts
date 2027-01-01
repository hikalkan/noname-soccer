import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import { hypot } from './metric.ts';
import type { Sim } from './sim.ts';
import { byFoot, posture, type Nod } from './strike.ts';
import type { Ev, Pl, Route } from './types.ts';

/*
 * What a full FIRTINA meter is worth besides the shot: one gust, once until it has been spent and filled again. Nobody asks for it and there is no button for it. It comes along with something a man has done well by himself:
 *   through   a ball into the way of a runner that takes rivals out of the game. It leaves the boot a touch livelier, the same way and to the same man
 *   cross     struck firmly and in balance from the wing into the box. It bends more on its way and comes down at the same place at the same time
 *   tackle    a shoulder from beside him that knocks the ball off him and that the referee has nothing to say about, and whoever has thrown it is the first one on that ball
 *   cut       a forward pass he has read, run to and taken cleanly
 * The two at the back are only told: they are won with what everybody has. None of them takes anything out of the meter, only a storm shot does that (`strike` in sim.ts).
 * The same for both sides, a person's and the computer's, and no dice. Where people play only what their own man does counts, not what the computer does for them. Metres, seconds, m/s.
 */
export const GUST = {
  /** times the pace of the through ball, never beyond what the boot gives anyway, and times the usual bend of a cross: less than the inside of a boot gives a shot */ LIVELY: 1.03, BEND: 1.8,
  /** the body behind a ball he plays (`posture` in strike.ts, 0 = nothing is wrong with it): hips off its way, and all of it together, for a pass along the grass and for a cross on the run */ HIPS: 0.3, PASS: 0.3, CROSS: 0.5,
  /** a rival's shoulder in him, one who is that near, and a ball that comes across the way he strikes it so fast */ PRESS: 0.2, ROOM: 1.8, ACROSS: 6, /** higher than that it is no ball for a clean boot */ LOW: 0.5,
  /** the through ball: so far up the pitch, past so many of them, each behind it by so much; seconds it has in hand; the man it is for is on his way and no later there than that */ GAIN: 8, MEN: 2, PAST: 1, SPARE: 0.15, RUNS: 3, LATE: 0.3,
  /** the cross: how much of the bar, how far out, from where to where it goes. Further away it hangs and has rules of its own (`crossing` in sim.ts), those stay what they are; and no further off the middle than this */ HARD: 0.45, WING: 14, NEAR: 12, FAR: 34, MIDDLE: 12,
  /** the shoulder: share of the way to him that lies along the way he looks, how clear it is (`s` of a tackle), and he has the ball himself so soon after he may play it again: until then his own shoulder keeps him from it (`cool` in shoulder.ts), and that half second was all but over before his foot was allowed to the ball */ SIDE: 0.6, CLEAR: 0.4, SOON: 0.5,
  /** the pass he cuts out: meant to go so far forward, so fast when he gets it, and he has come so far for it */ AHEAD: 4, PACE: 9, STEPS: 2,
};
export type GustKind = Extract<Ev, { e: 'gust' }>['kind'];

/** a pass of the other side on its way, how fast it was a step ago, and where everybody stood when it was struck */
interface Sent { by: Pl; pace: number; from: [number, number][] }

export class Gust {
  private S: Sim; /** by side: this full meter has had its gust */ readonly spent: [boolean, boolean] = [false, false]; /** what is told at the end of this step */ private due: [{ p: Pl; kind: GustKind } | null, { p: Pl; kind: GustKind } | null] = [null, null];
  /** a clean shoulder: nobody knows yet who gets the ball. `t` = when he who has thrown it may play it again */ private hit: { p: Pl; on: Pl; t: number } | null = null; private sent: Sent | null = null;
  constructor(S: Sim) { this.S = S; }

  /** the meter is full and nothing has come of it yet */
  private free(t: 0 | 1) { const { S } = this; return S.meter[t] >= 1 && !this.spent[t] && !this.due[t] && !S.so && S.phase === 'play'; }
  /** and it is up to this man: on a side people play, the one a person had when the step began */
  private ready(p: Pl) { return this.free(p.team) && (!this.S.manned(p.team) || !!this.S.people.had(p)); }
  /** both feet on the grass, hips round, nobody at him, and the ball does not cross his boot: he can strike it cleanly the way `a` */
  private sound(p: Pl, k: Nod, a: number, most: number) {
    const { S } = this, b = S.ball, { aw, all } = posture(b, p, k, a), across = Math.abs((b.vx - p.vx) * Math.cos(a) - (b.vz - p.vz) * Math.sin(a));
    return p.idx > 0 && byFoot(k.kind) && !k.heel && !p.leap && p.daze <= 0 && b.y < GUST.LOW && aw < GUST.HIPS && all < most && across < GUST.ACROSS && p.rub.press < GUST.PRESS && S.space(p.x, p.z, 1 - p.team, S.stood) > GUST.ROOM;
  }

  /** p plays it to t along `r`, in open play. Returns what the pace of the ball is multiplied with, 1 = a pass like any other */
  lane(p: Pl, k: Nod, t: Pl, r: Route): number {
    const { S } = this, b = S.ball, d = S.dir[p.team]; if (k.kind !== 'through' || !this.ready(p) || !r.into || r.air || r.m < GUST.SPARE || (r.x - b.x) * d < GUST.GAIN || t.vx * d < GUST.RUNS || S.rules.flagged(t) || S.eta(t, r.x, r.z, 0.4) > r.t + GUST.LATE) return 1;
    let men = 0; for (const q of S.ps) if (q.team !== p.team && q.idx && !q.off && (q.x - b.x) * d > GUST.PAST && (r.x - q.x) * d > GUST.PAST) men++; if (men < GUST.MEN || !this.sound(p, k, Math.atan2(r.x - b.x, r.z - b.z), GUST.PASS)) return 1;
    this.due[p.team] = { p, kind: 'through' }; return GUST.LIVELY;
  }
  /** p crosses it to t and it is to come down at (x, z), in open play. Returns what its bend is multiplied with, 1 = a cross like any other */
  whip(p: Pl, k: Nod, t: Pl, x: number, z: number): number {
    const { S } = this, b = S.ball, D = hypot(x - b.x, z - b.z); if (!this.ready(p) || k.power < GUST.HARD || Math.abs(b.z) < GUST.WING || D < GUST.NEAR || D > GUST.FAR || Math.abs(S.goalX(p.team) - x) > F.BOXX || Math.abs(z) > GUST.MIDDLE || S.rules.flagged(t) || !this.sound(p, k, Math.atan2(x - b.x, z - b.z), GUST.CROSS)) return 1;
    this.due[p.team] = { p, kind: 'cross' }; return GUST.BEND;
  }

  /** everything the match has to tell */
  hear(e: Ev) {
    const { S } = this, b = S.ball; if (e.e === 'kick' || (e.e === 'touch' && e.p !== this.hit?.p)) this.hit = null;      // somebody has met it since: it does not come from the shoulder any more
    if (e.e === 'kick') this.struck(e.p, e.kind === 'pass' || e.kind === 'through' || e.kind === 'lob');
    else if (e.e === 'tackle') { // the ball is still at the other one's feet, and the referee has not looked yet
      const { p, on } = e, dx = on.x - p.x, dz = on.z - p.z; if (p.state !== 'charge' || !p.clip.startsWith('barge') || p.prey !== on || b.owner !== on || e.s < GUST.CLEAR) return;
      if (Math.abs(dx * Math.sin(on.face) + dz * Math.cos(on.face)) < GUST.SIDE * hypot(dx, dz) && this.ready(p)) this.hit = { p, on, t: S.now + Math.max(0, p.cool) };
    } else if ((e.e === 'foul' || e.e === 'playon') && e.by === this.hit?.p) this.hit = null;
  }
  /** a pass forward in open play, while the other side has something to win with it */
  private struck(p: Pl, pass: boolean) {
    const { S } = this, b = S.ball, to = b.target; this.sent = null; if (!pass || !to || S.rules.direct || !this.free((1 - p.team) as 0 | 1) || (to.x - b.x) * S.dir[p.team] < GUST.AHEAD) return;
    this.sent = { by: p, pace: 0, from: S.ps.map((q) => [q.x, q.z]) };
  }

  /** once a step, when everything in it is settled */
  step() {
    const { S, due } = this; if (S.phase !== 'play') { this.hit = this.sent = due[0] = due[1] = null; } else { this.won(); this.read(); }
    for (const t of [0, 1] as const) { if (S.meter[t] < 1) this.spent[t] = false; const g = due[t]; due[t] = null; if (g) { this.spent[t] = true; S.emit({ e: 'gust', p: g.p, kind: g.kind }); } }
  }
  /** The shoulder was clean: does he come away with the ball? At once, or it has run loose and he is the first one on it: it leaves quicker than either of them runs, and is back at a foot when the turf has slowed it down.
   *  Whoever still has it after the contact has stood up to it. What the other one takes off him later he has won with something else */
  private won() {
    const { S, hit: h } = this, { owner: o, last } = S.ball; if (!h) return;
    if (S.now - h.t > GUST.SOON || (o && o !== h.p) || (last !== h.p && last !== h.on)) this.hit = null; else if (o) { this.hit = null; if (this.ready(o)) this.due[o.team] = { p: o, kind: 'tackle' }; }
  }
  /** their pass is on its way: does somebody take it out of the air or off the grass before anybody else has touched it? */
  private read() {
    const { S, sent: q } = this, b = S.ball, o = b.owner; if (!q) return; if (!o) { if (b.last === q.by) q.pace = hypot(b.vx, b.vz); else this.sent = null; return; }
    this.sent = null; const [x, z] = q.from[o.id]; if (o.team !== q.by.team && o.idx && o.state === 'move' && q.pace >= GUST.PACE && hypot(o.x - x, o.z - z) >= GUST.STEPS && this.ready(o)) this.due[o.team] = { p: o, kind: 'cut' };
  }
}
