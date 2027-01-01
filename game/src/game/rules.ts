import { clamp, hypot } from '../core/math.ts';
import { F } from './field.ts';
import type { Sim } from './sim.ts';
import type { Pl, SetKind, Why } from './types.ts';

/** The Laws of the Game (IFAB 2026/27) as far as they can happen here. Numbers in brackets are the law. */
export const LAW = {
  AWAY: 9.15,        // [8, 13, 14, 17] opponents at kick-off, free kick, corner
  THROW: 2,          // [15] opponents at a throw-in
  DROP: 4,           // [8] everybody else at a dropped ball
  WALL: 1,           // [13] attackers from a wall of three or more
  HANDS: 8,          // [12] seconds a keeper may hold the ball, then it is a corner
  COUNT: 5,          // [12, 15, 16] the last five are counted with the raised hand
  MIN: 7,            // [3] fewer players than this and the match is over
};
export interface Contact { ball: boolean; speed: number; behind: boolean; late: boolean; slide: boolean }

export class Rules {
  /** [11] team-mates who stood beyond the line at the moment the ball was last played */
  off: { team: 0 | 1; ids: number[]; line: number; tick: number } | null = null;
  /** [5] advantage being played */
  adv: { team: 0 | 1; x: number; z: number; t: number; by: Pl; on: Pl } | null = null;
  /** cards wait for the next stoppage [12.4] */
  cards: { p: Pl; c: 1 | 2; second: boolean }[] = [];
  /** the taker of a restart may not touch the ball again before anybody else has [8, 13-17] */
  second: Pl | null = null;
  /** nobody but the taker has touched it yet; a goal would not count from an indirect free kick or a throw-in [13, 15] */
  indirect = false; direct: SetKind | '' = '';
  /** [12] this keeper was just played to by a team-mate's foot or throw: no hands */
  noHands: 0 | 1 | -1 = -1;
  /** [9] the ball came off the referee: whose ball it was */
  refHit: 0 | 1 | -1 = -1;
  /** [7] seconds of the match lost to stoppages */
  lost = 0;
  private S: Sim;
  constructor(S: Sim) { this.S = S; }

  // ------------------------------------------------------------------ offside
  /** the offside line for an attacking team in its own direction of play: second last opponent, the ball or halfway */
  line(team: number) { const S = this.S, d = S.dir[team]; let a = -1e9, b = -1e9; for (const p of S.ps) { if (p.team === team || p.off) continue; const x = p.x * d; if (x > a) { b = a; a = x; } else if (x > b) b = x; } return Math.max(b, S.ball.x * d, 0); }
  /** in an offside position right now? level is onside, the arms do not count */
  beyond(q: Pl, tol = 0.12) { return q.x * this.S.dir[q.team] > this.line(q.team) + tol; }
  flagged(p: Pl) { return !!this.off && this.off.team === p.team && this.off.ids.includes(p.id); }

  /** somebody plays the ball on purpose */
  played(p: Pl, set: SetKind | '' = '') {
    this.direct = set; this.refHit = -1; if (set) this.second = p;
    if (set === 'throwin' || set === 'corner' || set === 'goalkick') { this.off = null; return; }
    const L = this.line(p.team); this.off = { team: p.team, line: L, tick: this.S.tick, ids: this.S.ps.filter((q) => q.team === p.team && q !== p && !q.off && this.beyond(q)).map((q) => q.id) };
  }
  /** a player gets the ball: false when the whistle goes instead */
  touch(p: Pl): boolean {
    const S = this.S, b = S.ball; if (S.phase !== 'play') return true;
    if (this.second === p) { this.offence(p, 'second'); return false; }
    this.second = null; this.indirect = false; this.direct = '';
    if (this.flagged(p)) { S.emit({ e: 'offside', p, line: this.off!.line, team: p.team, ago: (S.tick - this.off!.tick) / 60 }); this.offence(p, 'offside'); return false; }
    if (this.off && this.off.team !== p.team) this.off = null;
    if (this.refHit >= 0 && p.team !== this.refHit) { const t = this.refHit as 0 | 1; this.refHit = -1; S.dead('drop', t, b.x, b.z, 'ref'); return false; } this.refHit = -1;
    if (p.idx > 0 || p.team !== this.noHands) this.noHands = -1;
    return true;
  }
  /** a save, a block or a rebound is not a deliberate play: it does not put anybody onside, but it ends the "taker only" stage */
  brush(p: Pl) { if (this.second !== p) this.second = null; this.indirect = false; this.direct = ''; if (p.team !== this.noHands) this.noHands = -1; }

  /** technical offences: indirect free kick for the other side */
  offence(p: Pl, why: Why) { const S = this.S, b = S.ball; S.emit({ e: 'infringe', p, why }); S.dead('freekick', (1 - p.team) as 0 | 1, clamp(why === 'offside' ? p.x : b.x, -F.HX + 0.6, F.HX - 0.6), clamp(why === 'offside' ? p.z : b.z, -F.HZ + 0.6, F.HZ - 0.6), why); }

  // ------------------------------------------------------------------ fouls
  /** defenders (keeper aside) who could still stop a player on his way to goal */
  cover(on: Pl) { const S = this.S, d = S.dir[on.team], gx = d * F.HX; let n = 0; for (const q of S.ps) if (q.team !== on.team && q.idx > 0 && !q.off && q.state !== 'down' && (gx - q.x) * d < (gx - on.x) * d + 1 && Math.abs(q.z - on.z * 0.6) < 14 && hypot(q.x - on.x, q.z - on.z) < 24) n++; return n; }
  /** the referee looks at a contact */
  contact(by: Pl, on: Pl, c: Contact) {
    const S = this.S, R = S.rng; if (S.phase !== 'play') return;
    const b = S.ball, had = b.owner === on || (b.last === on && hypot(b.x - on.x, b.z - on.z) < 3.2);
    // 0 fair, 0.35+ careless, 0.8+ reckless, 1.3+ excessive force
    let s = (c.slide ? 0.42 : 0.24) + (c.behind ? 0.3 : 0) + (c.late ? 0.26 : 0) + Math.max(0, c.speed - 7) * 0.05 - (c.ball ? (c.behind ? 0.34 : 0.52) : 0) + (R.next() - 0.5) * 0.34;
    // an arcade referee lets them play: border-line contacts are waved on
    if (s < 0.42) { if (c.slide || s > 0.12 || (on.state === 'down' && on.lock > 1.3)) S.emit({ e: 'playon', by, on }); return; }
    const gx = S.goalX(on.team), d = S.dir[on.team], dg = hypot(gx - on.x, on.z), box = Math.abs(gx - on.x) < F.BOXX && Math.abs(on.z) < F.BOXZ, cov = this.cover(on);
    by.fouls++; S.stats.fouls[by.team]++; let card: 0 | 1 | 2 = s > 1.3 ? 2 : s > (by.yellow ? 1.08 : 0.95) ? 1 : 0;
    if (had && cov === 0 && dg < 28 && Math.abs(on.z) < 15 && (gx - on.x) * d > 2 && on.vx * d > 1.5) card = box && !(c.behind && !c.ball && s > 1) ? 1 : 2;      // obvious goal-scoring opportunity: near, central, on his way
    else if (had && !card && cov <= 2 && dg < 42 && !box && !by.yellow && R.chance(0.35)) card = 1;                                                        // stopping a promising attack
    else if (!card && by.fouls >= 4) { card = 1; by.fouls = 0; }                                                                                // persistent offences
    S.emit({ e: 'foul', by, on, why: 'foul', sev: s }); S.foul = { by, on, sev: s, t: S.now }; S.shown = card; if (card) this.book(by, card); if (on.state === 'down' && s > 0.6 && !on.clip.startsWith('stumble') && !on.clip.startsWith('trip')) on.hurt = 0.7 + s * 1.3;
    const x = clamp(on.x, -F.HX + 0.6, F.HX - 0.6), z = clamp(on.z, -F.HZ + 0.6, F.HZ - 0.6);
    if (box) { S.dead('penalty', on.team, gx - d * F.SPOT, 0, 'foul'); return; }
    // advantage: the other side keeps the ball and it is going somewhere [5]
    if (card < 2 && (b.x * d > -8 || cov <= 1) && this.flows(on, s)) { this.adv = { team: on.team, x, z, t: 0, by, on }; S.emit({ e: 'advantage', team: on.team, x, z }); return; }
    S.dead('freekick', on.team, x, z, 'foul');
  }
  /** Would the whistle take something away from the side of the man who was fouled? Their shot is in the air, one of them has the ball or gets to it first, a pass is on its way to somebody nobody can cut it off from, or it was a light one and he runs on with the ball himself */
  private flows(on: Pl, sev: number): boolean {
    const S = this.S, b = S.ball, t = on.team, o = b.owner; if (b.shot) return b.shot.by.team === t;
    if (o) return o.team === t && (o !== on || (sev < 0.8 && o.state === 'move' && o.vx * S.dir[t] > 2.5));
    const n = S.nearest(t, b.x, b.z, 1), l = hypot(n.x - b.x, n.z - b.z); if (n !== on && l < 3.5 && !S.ps.some((q) => q.team !== t && !q.off && q.state === 'move' && hypot(q.x - b.x, q.z - b.z) < l + 0.8)) return true;
    const to = b.target; return !!to && to.team === t && to !== on && S.inter[t] === to && S.interT[t] + 0.15 < S.interT[1 - t];
  }
  handball(p: Pl, x: number, z: number) {
    const S = this.S; if (S.phase !== 'play') return; const t = (1 - p.team) as 0 | 1, gx = S.goalX(t), box = Math.abs(gx - x) < F.BOXX && Math.abs(z) < F.BOXZ; S.stats.fouls[p.team]++;
    S.emit({ e: 'infringe', p, why: 'handball' }); if (box) S.dead('penalty', t, gx - S.dir[t] * F.SPOT, 0, 'handball'); else S.dead('freekick', t, x, z, 'handball');
  }
  private book(p: Pl, c: 1 | 2) {
    const S = this.S; if (this.cards.some((k) => k.p === p && k.c === 2)) { S.shown = 2; return; }      // his red one waits already, and nobody is sent off twice
    let second = false; if (c === 1) { p.yellow++; if (p.yellow >= 2) { c = 2; second = true; } }
    if (c === 2 && (p.idx === 0 || S.mates(p.team).length <= LAW.MIN)) { c = 1; second = false; }      // a match has to stay a match
    if (c === 2) S.shown = 2; this.cards.push({ p, c, second });
  }
  /** cards come out when the ball is dead. Only here do they count: one that never got its stoppage has not been shown to anybody */
  show() { const S = this.S; for (const k of this.cards) {
    if (k.c === 2 && S.mates(k.p.team).length <= LAW.MIN) { k.c = 1; k.second = false; }      // a team-mate whose red one waited has just gone: as in book, a match has to stay a match
    S.stats.cards[k.p.team]++; if (k.c === 2) S.stats.reds[k.p.team]++; S.emit({ e: 'card', p: k.p, card: k.c, second: k.second }); this.lost += 25; if (k.c === 2) { const p = k.p, busy = p.state === 'slide' || p.state === 'charge' || p.state === 'down'; if (!busy) S.resetPl(p); p.off = true; p.leave = 0.01; S.people.sentOff(p); if (!busy) { p.state = 'emote'; p.clip = 'handshead'; } } } this.cards.length = 0; }
  step(dt: number) {
    const a = this.adv, S = this.S, b = S.ball; if (!a) return; a.t += dt;
    if (b.shot || a.t > 2.6 || (b.owner?.team === a.team && (b.x - a.x) * S.dir[a.team] > 14)) { this.adv = null; return; }
    if (b.owner && b.owner.team !== a.team) { this.adv = null; S.emit({ e: 'advback' }); S.dead('freekick', a.team, a.x, a.z, 'foul'); }      // it did not come off: back to the foul
  }
  /** whole minutes the fourth official puts on the board */
  added() { const n = clamp(Math.round(this.lost / 60 + 0.6), 1, 6); this.lost = 0; return n; }
}
