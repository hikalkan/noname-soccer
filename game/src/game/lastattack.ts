import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import { hypot } from './metric.ts';
import type { Side } from './people.ts';
import type { Sim } from './sim.ts';
import type { Pl, SetKind } from './types.ts';

/*
 * The time is up: is there still something to play? [7]
 * What nobody may take away from anybody, in every half and at every score: a shot in the air or in the leg, a ball on its way over the line, a penalty, an advantage.
 * And in a close match, at the end of it, the attack that is on right now is played to its end: once, by the side that has it, as long as it really goes for goal. It is over with the first ball the others have, with the ball out of play and with the second shot.
 * All of it only looks: it rolls no dice and moves nobody, so until the time is up a match is the match it always was.
 */
export const LAST = {
  /** s after the time is up: so long somebody may still carry it or send it on, */ CARRY: 7, /** and after that long nothing counts but what nobody may take away */ MOST: 10,
  /** metres to the goal line: a man with the ball is dangerous from there on, one who runs on to a pass a few steps earlier, and from further out only when nobody is between him and the keeper */ NEAR: 24, RUN: 30, THROUGH: 40,
  /** he has to get nearer to the goal, by a metre at least in every so many seconds, and may not go back further than that, m */ STALL: 2, BACK: 6,
  /** a ball on its way to somebody: it gets there in so many seconds at most, and so far from the goal nobody asks whether it went forward, m */ FLIGHT: 2.6, BOX: 18,
  /** how much later than the first rival he may be there and still have his chance, s: in the box, where they go up together, and outside of it */ DUEL: 0.3, CLEAR: 0.1,
  /** the second ball, off gloves, post or a leg: he is there that soon and no later than that after the first rival, who has seen no more of it than he has, s */ LOOSE: 1.3, EVEN: 0.35,
  /** whoever gets it has that long to strike, s */ FINISH: 1.1, /** and a danger that is gone is over after that, s */ LINGER: 0.25,
  /** from further out than that a leg on its way to the ball is no shot, m */ SHOT: 34, /** a shot takes no longer than that, s */ AIR: 4, /** and a ball nobody has shot counts as good as in when it gets there that soon, s */ ROLLS: 1.5,
  /** a foul no further from the goal than that is still a free kick, m */ FREE: 40, /** the ball is out and nobody waits for it: so long after that the final whistle, s */ BEAT: 0.6,
};

export class LastAttack {
  /** whose attack it is, -1 = nobody's */ side: Side | -1 = -1; private S: Sim;
  /** nobody has had his last attack yet */ private open = true; /** they have got a free kick after the time was up: it is played out at every score, and there is no second one */ private given = false;
  /** so long it goes on without anything new, match time */ private till = -9; /** how near to the goal they have come, m, and when */ private best = Infinity; private since = 0;
  /** the last shot that has been counted, and how many there were */ private shot: Sim['lastShot'] = null; private shots = 0;
  /** the last time the ball was sent another way, and how far from the goal that was; the last reading of its path */ private turned = -9; private from = 0; private read = -9; /** one of them had it a step ago */ private held = false;
  constructor(S: Sim) { this.S = S; }

  /** a level score or one goal, and no other half after this one */
  get close() { const { period: P, score: [a, b] } = this.S; return (P === 2 || P === 4) && Math.abs(a - b) <= 1; }
  /** `open` = the next one may come: a new half. A goal in it was the last attack, only the final whistle comes after it */
  reset(open: boolean) { this.side = -1; this.open = open; this.given = false; }

  /** Asked in every step once the time is up, `over` = for how long that has been: does it go on? */
  alive(over: number): boolean {
    const { S } = this, due = this.due(); if (!this.close && !this.given) return due >= 0 || (over < LAST.CARRY && this.near());
    if (this.side < 0) { if (!this.open) return due >= 0; if (due < 0 && this.unsure) return true; this.take(due < 0 ? this.whose() : due as Side); }
    const goes = this.look(over), on = due >= 0 || (goes && over < LAST.MOST && (this.unsure || S.now < this.till)); if (!on) this.reset(false); return on;
  }
  /** The ball is dead and the time is up: is it put back into play? A penalty always is, and so is one free kick in front of the goal, or a foul would be worth it. For a throw-in, a corner and everything else nobody waits */
  waits(kind: SetKind, team: Side, x: number, z: number): boolean {
    const free = kind === 'freekick' && !this.given && hypot(this.S.goalX(team) - x, z) < LAST.FREE, given = this.given || free; if (kind !== 'penalty' && !free) { this.reset(false); return false; }
    this.take(team); this.given = given; this.shots = 0; return true;
  }

  /** what is not taken away from anybody, and whose it is; -1 = there is nothing like it */
  private due(): Side | -1 {
    const { S } = this, b = S.ball, s = b.shot, { adv } = S.rules; if (adv) return adv.team; if (S.pk && S.pk.t < 0.6) return S.pk.taker.team; if (s && s.t < LAST.AIR && b.vx * S.dir[s.by.team] > 2) return s.by.team;
    for (const p of S.ps) if (p.state === 'kick' && this.strikes(p)) return p.team; if (b.owner || b.target || Math.abs(b.x) < 20) return -1;
    const e = Math.sign(b.vx), G = S.reach(e * (F.HX + F.BALL)); return G && G.t < LAST.ROLLS && Math.abs(G.z) < F.GW && G.y < F.GH ? this.at(e) : -1;
  }
  /** his leg is on its way to the ball, and it is a shot */
  private strikes(p: Pl) { const k = p.kick, b = this.S.ball; return !!k && !k.done && (k.kind === 'shot' || k.kind === 'volley' || k.kind === 'bicycle' || k.kind === 'chip' || (k.kind === 'header' && !k.plain)) && (b.owner === p || (!b.owner && k.cx !== undefined)) && hypot(this.S.goalX(p.team) - p.x, p.z) < LAST.SHOT; }
  /** the side that attacks the goal at this end */
  private at(end: number): Side { return end === this.S.dir[0] ? 0 : 1; }
  /** a shot, or a man with the ball in front of their goal. That is all a half waits for that does not decide the match */
  private near() { const { S } = this, { shot, owner: o, x } = S.ball; return !!shot || (!!o && Math.abs(x - S.goalX(o.team)) < LAST.NEAR); }

  /** it has only just been sent this way: until its path has been read again, a few steps, nobody knows what becomes of it */
  private get unsure() { const { S } = this; return !S.ball.owner && S.turnedAt >= S.readAt; }
  /** Whose attack would it be? A ball that has come off somebody is there for those who attack that goal */
  private whose(): Side { const { S } = this, b = S.ball; return b.owner ? b.owner.team : S.stray ? this.at(Math.sign(b.x)) : b.lastTeam; }
  private take(t: Side) {
    const { S } = this, b = S.ball, s = S.lastShot; this.side = t; this.till = this.read = -9; this.best = Infinity; this.since = S.now; this.held = false; this.turned = S.turnedAt; this.from = this.far(b.x, b.z);
    this.shot = s; this.shots = s && s.by.team === t && (b.shot || (S.stray && !b.owner)) && S.now - s.t < LAST.AIR ? 1 : 0;
  }
  private far(x: number, z: number) { return hypot(this.S.goalX(this.side) - x, z); }
  /** what has become of their attack since the last step. False = the others have got the ball or have sent it away */
  private look(over: number): boolean {
    const { S } = this, b = S.ball, o = b.owner, s = S.lastShot; if (s !== this.shot) { this.shot = s; if (s?.by.team === this.side) this.shots++; } if (S.turnedAt !== this.turned) { this.turned = S.turnedAt; this.from = this.far(b.x, b.z); }
    if (o) { this.held = o.team === this.side; if (this.held && this.carries(o, over)) this.till = Math.max(this.till, S.now + LAST.LINGER); return this.held; }
    if (b.lastTeam !== this.side && (this.held /* taken off his foot */ || !S.stray)) return false; this.held = false;
    if (!this.unsure && S.readAt !== this.read) { this.read = S.readAt; const T = this.falls(over); if (T >= 0) this.till = Math.max(this.till, S.now + T + LAST.FINISH); } return true;
  }
  /** One of them has it and goes for goal with it. After a shot he only has the time to strike once more */
  private carries(p: Pl, over: number): boolean {
    const { S } = this, d = S.dir[p.team], D = this.far(p.x, p.z), x = (S.goalX(p.team) - p.x) * d; if (this.shots || over >= LAST.CARRY) return false; if (D < this.best - 1) { this.best = D; this.since = S.now; }
    return S.now - this.since < LAST.STALL && D < this.best + LAST.BACK && (x < LAST.NEAR || this.through(p));
  }
  private through(p: Pl) { const { S } = this, d = S.dir[p.team]; return (S.goalX(p.team) - p.x) * d < LAST.THROUGH && p.vx * d > 2 && S.rules.cover(p) === 0; }
  /** Nobody has it: in how many seconds one of them gets to it where he can do something with it, -1 = nobody does. A pass has to go forward or into the box, and after their first shot there is only the second ball */
  private falls(over: number): number {
    const { S } = this, second = S.stray; if (second ? this.shots > 1 : this.shots || over >= LAST.CARRY) return -1; let man: Pl | null = null, T = second ? LAST.LOOSE : LAST.FLIGHT, foe = 9;
    for (const p of S.ps) { if (p.off) continue; const t = S.etaBall(p); if (p.team !== this.side) foe = Math.min(foe, t); else if (S.raid.plays(p) /* the keeper too, when he has come up for it */ && t <= T && t >= p.cool && !S.rules.flagged(p) && !(man && t === T)) { man = p; T = t; } }
    if (!man) return -1; const [x, , z] = S.predAt(Math.round(T * 10)), D = this.far(x, z), deep = (S.goalX(man.team) - x) * S.dir[man.team]; if (deep < 0 || Math.abs(z) > F.HZ) return -1;
    if (second) return D < LAST.BOX && T <= foe + LAST.EVEN ? T : -1; if (D > LAST.BOX && D > this.from - 1) return -1;
    const d = S.dir[man.team], runs = man.vx * d > 2 || (x - man.x) * d > 2;      // he is on his way already, or the pass sends him
    return T <= foe + (deep < F.BOXX && Math.abs(z) < F.BOXZ ? LAST.DUEL : LAST.CLEAR) && (deep < (runs ? LAST.RUN : LAST.NEAR) || this.through(man)) ? T : -1;
  }
}
