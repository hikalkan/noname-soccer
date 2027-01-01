// The six exercises: who is on the pitch, where it begins, and what counts. Everything runs on the Sim of a match with its own rules, buttons, keepers and computer players: an exercise only puts people in their places and then looks at what happens (session.ts keeps the loop).
// Another exercise needs its goals in progress.ts, a line in SPOTS, its way to begin in place(), a Watch and its words.
import { hypot } from '../core/math.ts';
import { F } from '../game/field.ts';
import { Rules, type Contact } from '../game/rules.ts';
import type { Sim } from '../game/sim.ts';
import type { Input, Part, Pl, SetKind, Trick } from '../game/types.ts';
import type { DrillKey, Goal } from './progress.ts';

/** where the ball lies: metres from the goal line it is about (when defending that is our own), and metres from the middle, + = to the right for whoever looks at that goal */
export interface Spot { far: number; side: number }
/** one after the other: left and right take turns, near and far as well */
export const SPOTS: Readonly<Record<DrillKey, readonly Spot[]>> = {
  free: [{ far: 34, side: -13 }, { far: 34, side: 13 }, { far: 40, side: 0 }, { far: 30, side: -21 }, { far: 30, side: 21 }],
  freekick: [{ far: 20, side: -7 }, { far: 20, side: 7 }, { far: 25, side: -3 }, { far: 25, side: 3 }, { far: 18, side: -10 }, { far: 18, side: 10 }],
  corner: [{ far: 0.35, side: -F.HZ + 0.35 }, { far: 0.35, side: F.HZ - 0.35 }],
  penalty: [{ far: F.SPOT, side: 0 }],
  defend: [{ far: 38, side: -12 }, { far: 38, side: 12 }, { far: 42, side: 0 }],
  duel: [{ far: 28, side: -9 }, { far: 28, side: 9 }, { far: 30, side: 0 }],
};
/** the exercises that begin with a dead ball */
export const SETS: Readonly<Partial<Record<DrillKey, SetKind>>> = { freekick: 'freekick', corner: 'corner', penalty: 'penalty' };
/** how close the others are when it begins, metres: a rival to the man with the ball, our man to the one he defends against, and the defender of the duel */
const ROOM = 5, MARK = 6, FACE = 8;

/** The referee of training blows for the same things as in a match, but he shows nobody a card: the next attempt needs all of them, so nobody walks off before it either */
export class Friendly extends Rules {
  protected sim: Sim;
  constructor(S: Sim) { super(S); this.sim = S; }
  show() { this.cards.length = 0; this.sim.shown = 0; }
  /** with an advantage no whistle takes the card away again, and after a goal none ever would */
  contact(by: Pl, on: Pl, c: Contact) { super.contact(by, on, c); this.show(); }
}
/** Nobody but a keeper on the other side. With him alone the offside line would be the ball, and nobody could run ahead of it; and there is no team-mate of his the referee could leave an advantage to */
class Alone extends Friendly {
  /** our men still come from behind: no further ahead of the ball than that, and not into the keeper's arms */
  line(team: number) { const S = this.sim; return Math.min(Math.max(S.ball.x * S.dir[team] + 13, 0), F.HX - 9); }
  beyond() { return false; }
  contact(by: Pl, on: Pl, c: Contact) {
    const S = this.sim; if (S.mates(on.team).length > 1) { super.contact(by, on, c); return; } if (S.phase !== 'play' || c.ball || (!c.slide && c.speed < 6)) return;
    S.emit({ e: 'foul', by, on, why: 'foul', sev: 0.5 }); S.dead('freekick', on.team, on.x, on.z, 'foul');
  }
}

/** who takes part. Both keepers always do: without one of them there is no goal to play at */
function plays(S: Sim, d: DrillKey, n: number): (p: Pl) => boolean {
  if (d === 'free') return (p) => !p.team || !p.idx; if (d !== 'duel') return () => true;
  const own = S.ps.slice(0, 11).filter((p) => p.role === 'FW'), foe = S.ps.slice(11).filter((p) => p.role === 'DF'), a = own[n % own.length] ?? S.ps[9], b = foe[n % foe.length] ?? S.ps[13]; return (p) => !p.idx || p === a || p === b;
}
/** nothing of the attempt before is left, on whatever man */
export function clear(S: Sim, on: (p: Pl) => boolean) {
  S.people.clear(); S.foul = S.lastShot = S.lastPassFrom = null; S.shown = 0; S.chain = [0, 0]; S.led = S.opening = S.soft = null; S.sinceKick = 9; S.had = -1; S.slot.fill(null); for (const L of [S.press, S.cover, S.sweep, S.inter]) L[0] = L[1] = null;
  for (const p of S.ps) { p.off = !on(p); p.leave = p.yellow = p.fouls = p.think = p.pressT = p.ownT = p.juke = p.shield = 0; p.ploy = undefined; }
  S.placeKickoff(0); S.set = null; S.phase = 'play'; S.phaseT = 0;
}
/** everybody of this side keeps that far away from (x, z) */
function room(S: Sim, team: number, x: number, z: number, r: number) { for (const p of S.mates(team)) { const dx = p.x - x, dz = p.z - z, l = hypot(dx, dz) || 1; if (p.idx && l < r) { p.x = x + (dx / l) * r; p.z = z + (dz / l) * r; } } }

/** Everybody to his place, the ball to this spot, attempt `n`. A dead ball is given by the referee, he puts them there with the next step of the match */
export function place(S: Sim, d: DrillKey, { far, side }: Spot, n: number) {
  S.rules = d === 'free' ? new Alone(S) : new Friendly(S); clear(S, plays(S, d, n)); const kind = SETS[d], att = d === 'defend' ? 1 : 0, e = S.dir[att], x = e * (F.HX - far), z = side * e;
  if (kind) { S.dead(kind, 0, x, z, kind === 'corner' ? '' : 'foul'); S.phaseT = 2; return; }
  for (const p of S.ps) if (!p.off) { [p.x, p.z] = S.anchor(p, x, z, p.team === att); p.face = Math.atan2(x - p.x, z - p.z); }
  const l = hypot(far, side), ux = (e * far) / l, uz = (-side * e) / l, own = S.nearest(att, x, z, 1); room(S, 1 - att, x, z, ROOM); Object.assign(own, { x: x - ux * 0.5, z: z - uz * 0.5, face: Math.atan2(ux, uz) });
  /** the rival who stands in the way, a few metres on: ours when we defend, theirs in the duel */
  const r = d === 'duel' ? FACE : MARK, foe = d === 'free' ? null : S.nearest(1 - att, x + ux * r, z + uz * r, 1); if (foe) Object.assign(foe, { x: x + ux * r, z: z + uz * r, face: Math.atan2(-ux, -uz) });
  // the referee and the flag of this half are there already, and the computer knows where everybody stands
  Object.assign(S.refs[0], { x: x - ux * 9, z: z + (z > 0 ? -7 : 7), vx: 0, vz: 0, clip: '' }); Object.assign(S.refs[e > 0 ? 1 : 2], { x: S.rules.line(att) * e, vx: 0, clip: '' }); for (const p of S.ps) { const w = S.plan[p.id]; w.x = p.x; w.z = p.z; w.run = false; }
  S.putBall(x, z); S.ball.lastTeam = att; S.people.give(S.me, att ? foe! : own); S.gain(own, true);
}

// ------------------------------------------------------------------ what counts
/** looks at one step of the match: `man` = whom the person played when it began, `I` = what he did with him. Every attempt begins with a new one */
export type Watch = (man: Pl, dt: number, I: Input) => void;
type Tell = (g: Goal) => void;
/** a wall pass goes back within so many seconds, to a man who has gained so many metres; a through ball is met that far ahead of where it was struck */
const WALL = { FAST: 1.8, GAIN: 2 }, AHEAD = 5;
/** what is the near and the far post at a corner, metres from the middle of the goal, and what a corner of the goal from the mark */
const POST = 2.6, CORNER = 1.2;
/** pressing: so near to the man with the ball, metres, and so long in one attempt, seconds. Or the ball is won out of it: with the button held for longer than HELD the foot goes in by itself (control.ts), before that it was a tap and a tackle */
const PRESS = { NEAR: 2.6, FOR: 0.6, HELD: 0.4 };
/** a ball that is won so long after the button was let go is still his tackle, seconds */
const ASKED = 0.7;
/** tricks that go at a man, those that go past him with a step to the side, and the shot that is none */
const PAST: Partial<Record<Trick, Goal>> = { feint: 'feint', push: 'feint', nutmeg: 'feint', flick: 'feint', step: 'step', sham: 'sham' };

/** our pass has just found somebody: who has it, or has struck it first time */
function arrived(S: Sim, count: { n: number }): Pl | null {
  const n = S.stats.passOk[0]; if (n <= count.n) return null; count.n = n; for (const e of S.events) if (e.e === 'kick') return e.p; return S.ball.owner;
}
/** our goal, if this step has brought one */
function scored(S: Sim) { for (const e of S.events) if (e.e === 'goal' && !e.team && !e.own) return e; return null; }

export const WATCH: Readonly<Record<DrillKey, (S: Sim, tell: Tell) => Watch>> = {
  free(S, tell) {
    const count = { n: S.stats.passOk[0] }; let /** the pass that is on its way */ sent: { by: Pl; through: boolean; ball: number; x: number; t: number } | null = null, /** the one before it */ last: { by: Pl; to: Pl; x: number; t: number } | null = null;
    return (man) => {
      const to = arrived(S, count), d = S.dir[0]; if (to && sent && to !== sent.by) {
        const { by, through, ball, x, t } = sent; tell('pass'); if (through && (S.ball.x - ball) * d > AHEAD) tell('through');
        const back = last && last.to === by && last.by === to && t - last.t < WALL.FAST && (to.x - last.x) * d > WALL.GAIN; if (back) tell('wall'); last = back ? null : { by, to, x, t: S.now }; sent = null;
      }
      for (const e of S.events) if (e.e === 'kick') sent = e.p === man ? { by: man, through: e.kind === 'through', ball: S.ball.x, x: man.x, t: S.now } : null; if (scored(S)) tell('goal');
    };
  },
  freekick(S, tell) {
    let part: Part | '' = '', /** nobody of ours has struck it again, and nobody has stood in its way either */ direct = false, clean = false, on = S.stats.on[0]; return () => {
      for (const e of S.events) if (e.e === 'kick' && !e.p.team) { direct = clean = !part && e.kind === 'shot'; part = e.p.kick?.part ?? 'laces'; } else if (e.e === 'block') clean = false;
      if (S.stats.on[0] > on) { on = S.stats.on[0]; if (clean) tell(part === 'inside' ? 'bend' : 'drive'); clean = false; } if (direct && scored(S)) tell('goal');
    };
  },
  corner(S, tell) {
    const count = { n: S.stats.passOk[0] }, side = Math.sign(S.set!.z); let near: Pl | null = null, /** how it was taken: null = not yet, '' = somebody has met it since */ kind: string | null = null; return () => {
      if (S.phase === 'setpiece') near = S.corner.short; const to = arrived(S, count), w = S.ball.z * side; if (to && kind === 'cross' && Math.abs(w) > POST) tell(w > 0 ? 'near' : 'far'); else if (to && kind === 'pass' && to === near) tell('short');
      if (kind && (to || S.ball.owner)) kind = ''; for (const e of S.events) if (e.e === 'kick') kind = kind === null ? e.kind : ''; if (scored(S)) tell('goal');
    };
  },
  penalty(S, tell) {
    return () => { if (S.events.some((e) => e.e === 'perfect' && e.pen)) tell('green'); if (scored(S)?.pen && Math.abs(S.ball.z) > CORNER) tell(S.ball.z * S.dir[0] < 0 ? 'left' : 'right'); };
  },
  defend(S, tell) {
    let on = 0, /** seconds since he has asked for it: now and then a man puts a foot in by himself */ asked = 9, /** how long the button was down */ held = 0; const press = () => { if (on < PRESS.FOR) tell('press'); on = PRESS.FOR; };
    return (man, dt, I) => {
      const o = S.ball.owner; if (I.tackle.down || I.slide.down) { asked = 0; held = I.tackle.down ? I.tackle.t : 0; } else asked += dt; if (S.me.hunts && o?.team && hypot(o.x - man.x, o.z - man.z) < PRESS.NEAR) { if (on + dt >= PRESS.FOR) press(); else on += dt; }
      for (const e of S.events) if (e.e === 'steal' && e.p === man && asked < ASKED) { if (man.state === 'slide') tell('slide'); else if (held > PRESS.HELD) press(); else tell('tackle'); }
    };
  },
  duel(S, tell) {
    let past = false; return (man) => { for (const e of S.events) if (e.e === 'beat' && e.p === man) { past = true; const g = PAST[e.kind]; if (g) tell(g); } if (past && scored(S)) tell('goal'); };
  },
};
