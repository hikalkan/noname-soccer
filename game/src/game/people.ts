import { hypot } from '../core/math.ts';
import { BLIND, Control } from './control.ts';      // for use while the match runs only: control.ts leads back here by way of sim.ts, so nothing in this file may need it while it is being loaded
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

export type Side = 0 | 1;
const NOBODY: readonly Control[] = [];

/**
 * Who sits at this computer and whom each of them plays: one person, two against each other, or two on the same side.
 * Two people never have the same man. When they play together the ball decides: whoever plays the man it goes to keeps him, a free man goes to
 * the one who did NOT pass, so that the passer can run on.
 */
export class People {
  /** in the order of the seats. The first one is there even when the computer plays against itself */
  readonly all: readonly Control[]; private S: Sim; private sides: readonly [readonly Control[], readonly Control[]];
  /** who sent the ball away last: null when it was a computer's man, or once somebody has it again */ private passer: Control | null = null; private turn = 0;
  /** the last one who has the ball, and whose he is: that person may still be waiting for him, see Control.waits */ private due: { p: Pl; c: Control } | null = null;
  /** who has gone over from this man to another one, and when: by the change button, with the ball or because the game has moved him on */ private gone = new Map<Pl, { c: Control; at: number }>();
  constructor(S: Sim, seats: readonly Side[] = [0]) {
    this.S = S; this.all = seats.map((team, seat) => new Control(S, seat, team)); this.sides = [this.all.filter((c) => !c.team), this.all.filter((c) => c.team)];
    for (const [a, b] of this.sides) if (b) { a.mate = b; b.mate = a; }
  }
  /** the people on side t, nobody while the computer plays alone */
  of(t: number) { return this.S.cfg.human ? this.sides[t] : NOBODY; }
  /** the person who plays this man, null = the computer */
  who(p: Pl | null): Control | null { if (this.S.cfg.human) for (const c of this.all) if (c.man === p) return c; return null; }
  /** the person who played him when this step began, whatever has become of the two since */
  had(p: Pl): Control | null { for (const c of this.all) if (c.had === p) return c; return null; }

  /** Person c plays this man from now on and leaves his own to the computer. If the other one has him, that one does not move into the empty place as long as he has a man of his own to go back to, see Control.yields */
  take(c: Control, p: Pl): Pl { const m = c.mate, old = c.man; if (old === p) return p; this.gone.set(old, { c, at: this.S.now }); c.man = p; if (m?.man === p) m.yields(old); return p; }
  /** the same, and what he pressed for the man before does not count for this one */
  give(c: Control, p: Pl) { if (c.man !== p && c.mate) c.clear(); this.take(c, p); }
  /** Whoever has gone over from him to somebody else so short a time ago that he cannot have seen yet what has become of him, however often he has pressed since. Until then the man is still his: he gets him back with the ball, and the game gives him to nobody else */
  lately(p: Pl): Control | null { const g = this.gone.get(p); return g && this.S.now - g.at < BLIND ? g.c : null; }
  /** the ball goes to this man of ours: whose is he? */
  heir(p: Pl): Control {
    const own = this.sides[p.team], f = this.passer; if (own.length < 2) return own[0]; const held = this.who(p); if (held) return held; if (f?.mate && f.team === p.team) return f.mate;
    const [a, b] = own, d = (c: Control) => hypot(c.man.x - p.x, c.man.z - p.z); return this.lately(p) ?? (d(b) < d(a) ? b : a);
  }
  /** He has the ball: whose is he? Whoever let go of him in this very step or a moment ago could not know that and gets him back. The other person has asked for nothing and stays who he is */
  private winner(p: Pl) { return this.had(p) ?? this.who(p) ?? this.lately(p) ?? this.heir(p); }
  /** whose the man on the ball is, whether that person plays him already or still waits for the end of his lunge */
  whose(o: Pl): Control { return this.who(o) ?? (this.due?.p === o ? this.due.c : this.heir(o)); }
  /** `by` has struck, headed or thrown it, `to` is the man it is meant for */
  sent(by: Pl, to: Pl | null) { this.passer = this.who(by); if (to && this.of(to.team).length) this.heir(to).follow(to); }
  /** c's man lets a pass run on to `to`: a free man is c's from now on, one the other person plays stays with that person, and c with his own */
  leave(c: Control, to: Pl) { if (!this.who(to)) c.follow(to); }
  /** He has it, at his feet. If the other person has been given him in this very step, that one gets back the man he had */
  got(p: Pl) {
    if (!this.of(p.team).length) { this.passer = null; return; } const c = this.winner(p), m = this.who(p); this.passer = null; this.due = { p, c }; c.got(p);
    if (m && m !== c && m.man === p && m.had !== c.man) m.yields(p);      // c still waits for the end of the lunge
  }
  /** he has it in his hands: whatever they had pressed while they were defending is over */
  caught(p: Pl) { const own = this.of(p.team); for (const c of own) c.clear(); if (own.length) this.give(this.winner(p), p); this.passer = null; }
  /** he has been sent off: whoever of two people played him goes on with the nearest man at once. Somebody alone gets his in the next step, see Control.step */
  sentOff(p: Pl) { const c = this.who(p), b = this.S.ball; if (c && this.all.length > 1) c.man = this.S.nearest(p.team, b.x, b.z, 1, c); }
  /** A restart: `main` is the man who counts, two people on one side take turns unless one of them plays him already. The other one stays who he is as long as he is no further than `near` metres from (x, z), where he can be of use */
  deal(t: Side, main: Pl, x: number, z: number, near = 22) {
    const own = this.of(t); if (!own.length) return; const c = own.length < 2 ? own[0] : this.who(main) ?? own[this.turn++ % 2], m = c.mate; this.give(c, main);
    if (m && (!m.man.idx || m.man.off || hypot(m.man.x - x, m.man.z - z) > near)) this.give(m, this.S.nearest(t, x, z, 1, m));
  }
  /** the n-th kick of a shoot-out for this side: they take turns, at the ball as well as in goal */
  spot(t: Side, main: Pl, n: number) { const own = this.of(t); if (own.length) this.give(own[n % own.length], main); }
  /** the whistle: nothing that was pressed counts any more */
  clear() { for (const c of this.all) c.clear(); }
}
