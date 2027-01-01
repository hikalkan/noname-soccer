import { go } from './ai.ts';
import { F } from './field.ts';
import { inOwnBox } from './keeper.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * The last corner of a match that is as good as lost: one goal behind, the added time nearly over, no other half to come. The keeper leaves his goal and goes up with the others.
 * Up there he is one more man for a header (corner.ts gives him his run) and nothing else: no gloves, no better at it than anybody. As soon as a rival has the ball at his foot, or it is sent away, he runs home on his own legs,
 * and until he is there the goal behind him is empty. The same for both sides, whoever plays them, and for a person nothing to press: he can be meant by the cross like the others.
 * It rolls no dice of its own: a match in which it does not happen is the match it always was.
 */
export const RAID = {
  /** seconds left on the clock, added time and all. Before the board is up nobody knows how many there are. Enough for this corner and one break: with less nobody would have to fear for the empty goal */ LEFT: 10,
  /** where his run begins and where it ends, places as in corner.ts. No longer than the runs of the others: from further out he comes too late for the ball */ FROM: [17, 4], TO: [11, 2.6], /** what the computer's taker thinks of him, beside CORNER.LIKES */ LIKED: 0.8,
  /** once the corner itself is over he waits that far from their goal line, m, and goes home when the ball is further away from it than that */ STAYS: 12, AWAY: 27,
  /** an empty goal the computer's man on the ball tries from as far out as a person's shot button does (SHOT in control.ts), and hardly waits any longer from there on, m */ RANGE: 46, SURE: 24,
} as const;

export class Raid {
  /** the keeper who has left his goal, until he is back in his own area. null = both are at home */ man: Pl | null = null;
  /** he is still up there, one of the others */ private up = false; private S: Sim;
  constructor(S: Sim) { this.S = S; }

  /** a corner for side t: is it all or nothing? */
  private calls(t: number): boolean { const { period: P, score, left } = this.S; return (P === 2 || P === 4) && score[1 - t] - score[t] === 1 && left <= RAID.LEFT; }
  /** Everybody finds his place for a corner of side t: the keeper who goes up for it, null = he stays at home as always */
  joins(t: number): Pl | null { this.up = this.calls(t); this.man = this.up ? this.S.gk(t) : null; return this.man; }
  /** he plays like a man of the field: all of them do, and a keeper as long as he is up there */
  plays(p: Pl): boolean { return p.idx > 0 || (this.up && p === this.man); }
  /** the goal this man attacks is empty: their keeper is not back yet, and no nearer to it than he is */
  open(p: Pl): boolean { const g = this.man; return !!g && g.team !== p.team && (g.x - p.x) * this.S.dir[p.team] < 0; }

  /** every step, before anybody thinks */
  step() {
    const { S, man } = this, { phase } = S; if (!man) return; if (phase !== 'play' && phase !== 'dead' && phase !== 'setpiece') { this.man = null; this.up = false; return; }
    if (this.up) this.up = this.stays(man.team); else if (inOwnBox(S, man)) this.man = null;
  }
  /** as long as they have it in front of that goal or nobody has it, and for another corner like this one */
  private stays(t: number): boolean {
    const { S } = this, b = S.ball, s = S.set; if (S.phase !== 'play') return s?.kind === 'corner' && s.team === t && (S.phase === 'setpiece' || this.calls(t));
    return (b.owner?.team ?? t) === t && F.HX - b.x * S.dir[t] < RAID.AWAY;
  }
  /** the corner itself is over and he is still up: in front of the goal, for the next ball that comes in */
  waits(p: Pl): boolean { if (p !== this.man || !this.up) return false; go(p, this.S.dir[p.team] * (F.HX - RAID.STAYS), 0, 0.6, 3); p.shuffle = !p.run; return true; }
}
