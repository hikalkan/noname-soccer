import { clamp01, hypot, lerp } from '../core/math.ts';
import type { Control } from './control.ts';
import { F } from './field.ts';
import { RUB } from './shoulder.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/**
 * A pass he does not take: he steps off its line and lets it run on to a team-mate behind him. A person asks for it with a button of its own, while a pass along the turf is on its way
 * to his man or a moment before it is struck. The ball knows nothing of it: it keeps its way and its pace, and a rival who is there first has it. When it cannot be done, because it is too
 * late, somebody is in the way of his step, nobody is behind him or another button is waiting for the ball already, the press means nothing and he takes it as ever. Metres, seconds.
 */
export const DUMMY = {
  /** pressed so long before a pass is struck it still means that one */ EARLY: 0.6,
  /** no higher than this, and no slower, m/s */ LOW: 0.35, SLOW: 4.5,
  /** from the middle of him to the line of the ball: far enough to let it by, and where he steps to */ CLEAR: 0.55, ASIDE: 0.8,
  /** m/s2 his legs give him, and take off the way he runs; m/s he steps aside with, see Sim.steer */ PUSH: 18, BRAKE: 23, PACE: 4.3,
  /** m/s2: so quickly he loses what he runs to that side faster than PACE already, and so gently he comes to rest there */ CUT: 30, REST: 20,
  /** m/s: somebody who comes near may turn in on him by so much, and then there is no room for the step any more */ DOUBT: 1,
  /** he shows himself for the ball as long as he can: the step takes that long at least, and he begins it no earlier than that before he has to */ STEP: 0.25, SPARE: 0.1,
  /** that far behind him the ball is out of his reach again */ GONE: 1.2,
  /** the man behind him: that far at least, and no further to the side than this, for every metre and to begin with */ BEHIND: 2, CONE: 0.8, WIDE: 1,
  /** a rival who seems to be so many tenths of a second quicker than he is a risk worth taking, anything more is giving the ball away */ RISK: 2,
};

/** what a person has asked for */
interface Ask { /** seconds for which the press still waits for a pass */ left: number; /** the man who is to let through the one that is on its way to him */ man: Pl | null }
/** a pass that is let through: by whom, for whom, who has struck it, the side of its line he steps to (+ = left of it as it rolls), and whether it is past him */
interface Pass { by: Pl; to: Pl; from: Pl; side: number; past: boolean }

export class Dummy {
  private S: Sim; private asks: readonly Ask[] = [{ left: 0, man: null }, { left: 0, man: null }]; /** until somebody touches the ball: one pass is let through once */ private pass: Pass | null = null;
  constructor(S: Sim) { this.S = S; }

  /** Once a step for every person, after his other buttons have had their say: those come first */
  hear(c: Control, pressed: boolean, dt: number) {
    const S = this.S, b = S.ball, a = this.asks[c.seat], p = c.man; if (S.phase !== 'play' || this.pass) { a.left = 0; a.man = null; return; }
    if (pressed && (b.owner ?? b.last)?.team === c.team) a.left = DUMMY.EARLY;
    if (!this.due(p)) { a.left -= dt; a.man = null; return; }
    if (c.wants) a.man = null; else if (a.left > 0) a.man = p;
    a.left = 0; if (a.man === p && this.lets(c, p)) a.man = null;
  }
  /** a team-mate has played it to this man, out of open play. Keepers and offside men have no part in this */
  private due(p: Pl) { const S = this.S, b = S.ball, f = S.lastPassFrom; return !b.owner && b.target === p && !!p.idx && !!f?.idx && f !== p && f.team === p.team && !S.so && !S.rules.direct && !S.rules.flagged(p); }

  /** Is it time to step aside? Not before he has to, and never when he would not get out of its way any more. From here on the ball is meant for the man behind him */
  private lets(c: Control, p: Pl): boolean {
    const S = this.S, b = S.ball, t = p.team, v = hypot(b.vx, b.vz); if (p.state !== 'move' || p.leap > 0 || p.cool > 0 || p.daze > 0 || b.y > DUMMY.LOW || v < DUMMY.SLOW || S.inter[t] !== p || S.interT[1 - t] < S.interT[t]) return false;
    const ux = b.vx / v, uz = b.vz / v, x = p.x - b.x, z = p.z - b.z, along = x * ux + z * uz, run = p.vx * ux + p.vz * uz, off = x * uz - z * ux, drift = p.vx * uz - p.vz * ux, T = (along + (run * Math.abs(run)) / (2 * DUMMY.BRAKE) /* until he has checked his run */) / v;
    /* metres he gets along its line and off it within t seconds, if he steps to that side */ const way = (side: number, t: number) => { const w = side * drift, more = DUMMY.PACE - w, turn = hypot(run, more) / (more < 0 ? DUMMY.CUT : lerp(DUMMY.PUSH, DUMMY.BRAKE, clamp01(Math.abs(run) / DUMMY.PACE)) /* on the run he brakes and cuts, from a stand he has to get going */) || 1 /* seconds until nothing is left of his run */, n = Math.min(t, turn); return [run * n * (1 - n / (2 * turn)), side * off + w * t + (more / turn) * n * (t - n / 2)]; }, away = (side: number, t: number) => way(side, t)[1];
    /* would q be in the way of that step t seconds from now, when he is f metres along the line and s off it? Whoever lies there he would have to jump over */ const blocks = (q: Pl, side: number, t: number, f: number, s: number) => { const a = q.x + q.vx * t - p.x, c = q.z + q.vz * t - p.z, l = side * (a * uz - c * ux + off) - s; return q !== p && !q.off && (l > 0 || q.state === 'down' || q.state === 'slide') && hypot(a * ux + c * uz - f, l) < RUB.MEET + DUMMY.DOUBT * t; };
    /* there is room for it until the ball has gone by: between the two of them, and for him to get there */ const fits = (side: number) => { for (let t = 0; ; t += 1 / 60) { const [f, s] = way(side, t), gap = along + f - v * t; if (gap < -DUMMY.CLEAR) return true; if (hypot(gap, s) < DUMMY.CLEAR || S.ps.some((q) => blocks(q, side, t, f, s))) return false; } };
    const mid = Math.sign(p.z * ux) || 1 /* towards the middle of the pitch, unless the other side is the shorter way */, side = away(mid, T) > away(-mid, T) - 0.1 ? mid : -mid; if (T <= 0 || away(side, T) < DUMMY.CLEAR || (T > DUMMY.STEP + DUMMY.SPARE && away(side, T - DUMMY.SPARE) >= DUMMY.CLEAR) || !fits(side)) return false;
    const from = S.lastPassFrom!, to = this.behind(p, from, ux, uz); if (!to) return false;
    this.pass = { by: p, to, from, side, past: false }; b.target = to; S.led = null; p.trap = null; S.people.leave(c, to); return true;
  }
  /** the one of ours behind him who gets to it first, null = nobody, or a rival would be there long before */
  private behind(p: Pl, from: Pl, ux: number, uz: number): Pl | null {
    const S = this.S, [to, t] = this.first(p, ux, uz, S.mates(p.team).filter((q) => { const x = q.x - p.x, z = q.z - p.z, far = x * ux + z * uz; return q !== from && q.idx && q.state === 'move' && far >= DUMMY.BEHIND && Math.abs(x * uz - z * ux) <= DUMMY.WIDE + DUMMY.CONE * far && !S.rules.flagged(q); }));
    return to && this.first(p, ux, uz, S.mates(1 - p.team).filter((q) => q.state !== 'down'))[1] >= t - DUMMY.RISK ? to : null;
  }
  /** who of these men gets to it first once it is past p, the way it rolls by itself, and in how many tenths of a second */
  private first(p: Pl, ux: number, uz: number, men: readonly Pl[]): [Pl | null, number] {
    const S = this.S; for (let i = 1; i < 29; i++) { const [X, , Z] = S.predAt(i); if (Math.abs(X) > F.HX || Math.abs(Z) > F.HZ) break; if ((X - p.x) * ux + (Z - p.z) * uz > DUMMY.GONE) for (const q of men) if (S.eta(q, X, Z) <= i * 0.1) return [q, i]; } return [null, 99];
  }

  /** Every step, after everybody has made up his mind: off the line with his eyes on the ball, and no foot to it until it is past him */
  step() {
    const P = this.pass, S = this.S, b = S.ball; if (!P) return; if (S.phase !== 'play' || b.owner || b.last !== P.from || b.target !== P.to) { this.pass = null; return; } if (P.past) return;
    const p = P.by, v = hypot(b.vx, b.vz) || 1, ux = b.vx / v, uz = b.vz / v, x = p.x - b.x, z = p.z - b.z; if (p.state !== 'move' || x * ux + z * uz < -DUMMY.GONE) { P.past = true; return; }
    const w = Math.min(0, P.side * (p.vx * uz - p.vz * ux)) /* he still runs towards the line: that has to be checked first */, left = DUMMY.ASIDE - P.side * (x * uz - z * ux) + (w * w) / (2 * DUMMY.REST), k = P.side * clamp01(Math.sqrt(2 * DUMMY.REST * Math.max(0, left)) / DUMMY.PACE) /* at full pace until he is nearly there */; p.wx = uz * k; p.wz = -ux * k; p.run = false; p.shuffle = true; p.cool = Math.max(p.cool, 0.05);
  }
}
