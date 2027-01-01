import { hypot } from './metric.ts';
import type { Sim } from './sim.ts';
import type { Ev, Pl } from './types.ts';

/*
 * What fills the FIRTINA meter besides a trick, a save and a goal conceded: rivals who are out of the game. Everything here is counted in men.
 *   1. Every rival the ball leaves behind counts, with a pass or on the run. In one attack nobody counts twice, so however long they pass it about there is only so much to be had.
 *   2. Quick play counts double: played with one touch, given back into the run of the man who has passed, or soon after the last good thing (ball won, shot stopped, man beaten, rivals left behind).
 *   3. The attack is over with the whistle, and as soon as the other side plays the ball. The meter keeps what it has.
 * A ball won, a pass cut out and a shot blocked are worth one man, a pass a shot comes of is worth two. A ball that goes nowhere is worth nothing.
 * The same for both sides, no dice, and it never touches the match, only `Sim.addMeter`. Metres and seconds.
 */
export const SPARK = {
  /** of the meter, for one rival (before `addMeter` has its say), and so many of them at the most with one pass */ MAN: 0.075, MOST: 4,
  /** behind the ball by so much he is out of it */ PAST: 1,
  /** so soon after the last good thing it is all one move */ SOON: 3,
  /** no longer at his feet than this: played with one touch */ TOUCH: 0.35,
  /** one touch across the pitch: those who were that near and in the way are out of it when they are this far from the man who gets it */ NEAR: 14, AWAY: 17,
  /** a one-two: he has it back so soon, and so much further up */ RETURN: 2.5, GAIN: 4,
  /** on the run: a rival was this near and in front of him, and now he is so much behind him */ BESIDE: 2.5, LEFT: 1.5,
  /** a pass is worth so many rivals when the man who gets it shoots so soon, and no further out than that */ ASSIST: 2, SHOOTS: 2, RANGE: 30,
};

/** a pass on its way. `ahead` = the rivals who were in front of the ball, a bit for each, `near` = those of them one touch can take out of the game by going round them */
interface Sent { by: Pl; x: number; t: number; ahead: number; near: number; quick: boolean }
/** the last one that has found its man */
interface Got { by: Pl; to: Pl; x: number; t: number }

export class Spark {
  private S: Sim; /** whose attack it is, -1 = the ball is dead */ private side = -1; /** the rivals who have counted in it, a bit for each */ private gone = 0; /** match time of the last good thing in it */ private lit = -9;
  private sent: Sent | null = null; private got: Got | null = null;
  /** who has the ball, since when, and which rivals he has had right in front of him */ private man: Pl | null = null; private since = 0; private faced = 0;
  constructor(S: Sim) { this.S = S; }

  /** everything the match has to tell */
  hear(e: Ev) {
    if (e.e === 'kick') this.struck(e.p);
    else if (e.e === 'beat') { this.turn(e.p.team); this.gone |= 1 << e.on.idx; this.lit = this.S.now; }
    else if (e.e === 'steal' || e.e === 'block') { this.turn(e.p.team); this.earn(1, false); }
    else if (e.e === 'save' && e.by) { this.turn(e.gk.team); this.lit = this.S.now; }
  }
  /** once a step, after the ball has moved */
  step() {
    const { S } = this, o = S.ball.owner; if (S.phase !== 'play') { this.side = -1; this.man = null; return; }
    if (o !== this.man) { this.man = o; this.since = S.now; this.faced = 0; } if (!o) return; this.turn(o.team); this.sent = null; if (o.idx) this.runs(o);
  }
  /** a pass has found its man */
  came(p: Pl) {
    const { S, sent: q, got: g } = this, d = S.dir[p.team]; this.sent = null; if (!q || q.by.team !== p.team) return; let n = 0;
    for (const r of S.ps) {
      const bit = 1 << r.idx; if (r.team === p.team || !(q.ahead & bit) || this.gone & bit) continue;
      if ((p.x - r.x) * d > SPARK.PAST || (q.near & bit && p.x * d > 0 && hypot(r.x - p.x, r.z - p.z) > SPARK.AWAY)) { this.gone |= bit; n++; }
    }
    const back = !!g && g.by === p && g.to === q.by && q.t - g.t < SPARK.RETURN && (p.x - g.x) * d > SPARK.GAIN;
    this.got = { by: q.by, to: p, x: q.x, t: S.now }; if (n) this.earn(Math.min(n, SPARK.MOST), q.quick || back);
  }

  /** the other side has the ball now, perhaps because they have cut out a pass */
  private turn(team: number) { if (team === this.side) return; const cut = this.side >= 0 && this.sent; this.side = team; this.gone = 0; this.sent = this.got = null; this.lit = -9; if (cut) this.earn(1, false); }
  private get soon() { return this.S.now - this.lit < SPARK.SOON; }
  private earn(men: number, quick: boolean) { this.lit = this.S.now; this.S.addMeter(this.side as 0 | 1, SPARK.MAN * men * (quick ? 2 : 1)); }

  private struck(p: Pl) {
    const { S } = this, b = S.ball, d = S.dir[p.team], dead = this.side < 0, touch = !dead && (this.man !== p || S.now - this.since < SPARK.TOUCH); this.turn(p.team); this.sent = null;
    const g = this.got; if (b.shot?.by === p && b.shot.dist < SPARK.RANGE && g?.to === p && S.now - g.t < SPARK.SHOOTS) { this.got = null; this.earn(SPARK.ASSIST, this.soon); }
    if (S.lastPassFrom !== p) return; let ahead = 0, near = 0;
    for (const r of S.ps) if (r.team !== p.team && r.idx && !r.off && (r.x - b.x) * d > SPARK.PAST) { ahead |= 1 << r.idx; if (touch && hypot(r.x - b.x, r.z - b.z) < SPARK.NEAR) near |= 1 << r.idx; }
    this.sent = { by: p, x: b.x, t: S.now, ahead, near, quick: touch || (!dead && this.soon) };
  }
  /** he runs with it, and whoever stood in his way is behind him */
  private runs(o: Pl) {
    const { S } = this, d = S.dir[o.team]; for (const r of S.ps) {
      const bit = 1 << r.idx, on = (r.x - o.x) * d; if (r.team === o.team || !r.idx || r.off || this.gone & bit) continue;
      if (on > 0 && hypot(r.x - o.x, r.z - o.z) < SPARK.BESIDE) this.faced |= bit; else if (on < -SPARK.LEFT && this.faced & bit) { this.gone |= bit; this.earn(1, this.soon); }
    }
  }
}
