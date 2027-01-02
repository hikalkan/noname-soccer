import { clamp, clamp01, dampAngle, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { abreast, crossTarget, meet, ride } from './ai.ts';
import type { Swing } from './contest.ts';
import { around, DRIB, rooted } from './dribble.ts';
import { F } from './field.ts';
import { dodge } from './freekick.ts';
import { Hand, press, shown } from './intent.ts';
import { attack, LATE, stops } from './intercept.ts';
import { wayOut } from './keeper.ts';
import { hypot } from './metric.ts';
import { receiver, weight } from './passing.ts';
import { GLIDE } from './penalty.ts';
import { RESCUE } from './rescue.ts';
import { SWEET, type Sim } from './sim.ts';
import { ahead, bearing, heelable, REFLEX } from './strike.ts';
import { goAfter, receive, stutter } from './touch.ts';
import { surprised } from './tricks.ts';
import type { Btn, Duel, Input, Pl, PState } from './types.ts';
import { screens, Will } from './will.ts';

export type Want = 'shoot' | 'pass' | 'lob' | 'through';
/** His presses for the ball that is on its way: when the one that counts and the last of them was, with which button and for which man, and how often he has changed his mind. See `ask` */
interface Asked { at: number; last: number; k: Want | ''; man: Pl | null; turns: number }
/** his side has the ball and he does not: further away from it than this he is out of the picture, metres */
const LOST = 27;
/** seconds nobody can have answered yet to what he has just been shown: a button pressed that soon was meant for the picture before */
export const BLIND = 0.2;
/** seconds of a lunge after which he is as good as on his feet again: a shoulder that has landed is over at 0.3 */
const LUNGE = 0.28;
/** seconds into a lunge or a slide in which it can still win the ball, as sim.ts has it: for so long the game does not take his man away from him */
const REACHES: Partial<Record<PState, number>> = { charge: 0.32, slide: 0.62 };
/** Two who are equally good would take turns from step to step, and nobody could press for either of them. So whoever the change button has promised keeps his place until another one is better by more than this, in metres of a sprint (see SPRINT).
 *  FRESH before anybody can have seen his mark, that is for AFTER seconds, and SEEN from then on. When it burns, the better one counts again: a rival's ball nearer to the own goal than NEAR metres, or PAST the promised man by so many */
const KEEP = { FRESH: 3, SEEN: 7, AFTER: 0.18, NEAR: 25, PAST: 1 };
/** m/s, what a second is worth in those metres; so many of them somebody else has to be better before the game gives him that man by itself, and never while his own is that near to the ball */
const SPRINT = 7, RELIEF = 12, DUEL = 3;
/** Whoever leads his man somewhere himself (will.ts) keeps him, see `keeps`. Seconds: a man who needs more than SOON to stop the attack is beaten when he runs after the ball, and too late in front of the own goal; the change button counts for CHOSE, a man the game has given him is not taken away again for GIVEN when he leads him elsewhere,
 *  and after SEEN he knows of the pass that beats his man. Metres: a loose ball no further away than LOOSE is worth the race */
const LEAD = { SOON: 2, CHOSE: 2, GIVEN: 2, SEEN: 0.4, LOOSE: 10 };
/** Whoever presses again at once does not want the man he has just let go of, he wants a third one: FOR seconds that one has to be better by COST metres to come back */
const AGAIN = { FOR: 0.8, COST: 4 };
/** A pass tapped before the ball is there goes where the arrow pointed then. Whoever turns the arrow right away already shows where he runs next, that is no other man; held for so many seconds, or once the arrow is TURN radians off, it is */
const EARLY = { HELD: 0.35, TURN: 0.3 };
/** seconds a press waits for a ball in the air (`buf`), so long the next one belongs to it; and a press that was no answer to that ball at all, see `asked` */
const LASTS = 1.1, AGES = 99;
/** Whom a button was meant for that means a challenge as well, see `duels`. Metres: a rival no further away than NEAR may be challenged, one further away than FAR nobody goes in on; up to GOAL from the goal line the ball comes first.
 *  From UP metres on, or when it climbs with LIFTED m/s, a ball is in the air: the same as in `aerials` of sim.ts. A pass no further away than FEET is as good as at his feet, and one further away than SLIDE no slide gets to: `slide` in sim.ts does not even turn to it, see `awaits` */
const MEANT = { NEAR: 3, FAR: 10, GOAL: 20, UP: 0.75, LIFTED: 3.4, FEET: 2, SLIDE: 6 };
/** seconds after he has gone in for a rival in which that button once more is another go at him */
const INSISTS = 0.5;
/** metres: from further away than SHOT the shot button only clears. Seconds: down for less than TAP it was a tap, see `nudge` */
const SHOT = 46, TAP = 0.24;
/** a button for the ball goes down in this step, whatever else it means */
const forBall = (I: Input) => I.shoot.pressed || I.pass.pressed || I.through.pressed || I.lob.pressed;
/** it is down, but nothing has begun with it */
const unpressed = (b: Btn): Btn => ({ ...b, pressed: false });
/** metres he is behind a man who runs, along that one's way */
const behind = (p: Pl, o: Pl) => ((o.x - p.x) * o.vx + (o.z - p.z) * o.vz) / (hypot(o.vx, o.vz) || 1);
/** a button that was let go before the ball was there */
type Early = NonNullable<Control['buf']>;
/** one person with a keyboard or a pad: which man he plays, where he runs, what his buttons mean */
export class Control {
  /** his place at the computer, 0 = the first person, and the side he plays for */ readonly seat: number; readonly team: 0 | 1;
  /** the man he plays */ man!: Pl; /** the one he played when this step began: his buttons, a pass or the ball may have moved him on since */ had: Pl | null = null; /** the other person on the same side */ mate: Control | null = null;
  /** false: without the ball only the change button and a pass move him to another man, never the game by itself (but see `leads`) */ auto = true;
  /** the button he holds and how far its bar is, 0..1 */ charging: '' | Want = ''; charge = 0;
  /** who a pass would go to right now (his man on the ball) */ aimAt: Pl | null = null; /** the arrows across the pitch, -1..1 */ lastAim = 0;
  /** seconds until a high ball reaches his man in front of goal, -1 when there is none; the match writes it down */ cue = -1;
  /** whom the change button has promised him at the end of the last step, and since when (see `promise`) */ private shown: Pl | null = null; private since = -9;
  /** when he last took his man with that button, or asked for the one the game had just given him; and when the game by itself gave him the very man it promised */ private picked = -9; private given = -9;
  /** he presses for another man in this step; whom he has let go of last, and when that was his own wish (see `parts` and AGAIN) */ private asks = false; private left: Pl | null = null; private leftAt = -9;
  /** The last time the button meant a man to him: it promised one, or he has only then been handed the one on the ball, whose lunge was over (see `waits`). Until he can have seen what has become of it, it is no trick */ private sought = -9;
  /** a button pressed before the ball arrived is played first time; `by` = the man who was meant to do it, `to` = whom a pass was for, `said` = when the arrow last agreed with that, `leg` = his leg is on its way with it, see `spend`; `again` = it has gone past the ball, see `whiffed`; `up` = how he has timed it for a ball in the air */
  buf: { kind: Want; t: number; power: number; mx: number; mz: number; by: Pl; to?: Pl | null; said?: number; leg?: boolean; again?: boolean; up?: Asked } | null = null;
  /** the challenge button is held: he hunts the carrier and leans on him */ hunts = false; /** this press was a shoulder on the way to a loose ball, or for the ball that he fights for with a rival (`fights`): let go at once it is nothing else */ private nudge = false;
  /** the arrow while a button for the ball was last down: whoever turns it in the same moment as he lets go already means his next step */ private aimed: [number, number] = [0, 0];
  fine = 0; private switchCd = 0; private autoT = 0; private pressAt = -9; private toe = 0; /** the way the keeper at the mark is being sent */ private lean = 0; /** his arrows and his sprint button as they are now */ mx = 0; mz = 0; sprint = false; /** the arrows as he means them for a shot or a cross */ private hand = new Hand(); private S: Sim;
  /** what he means to do with his man while his side defends */ private will = new Will();
  /** at the mark buttons and arrows count from the moment they have been let go once */ private at: Duel | null = null; private armed = false; private free = false;
  /** when his man last had the ball. A challenge pressed before anybody can have seen that it is gone was meant for the ball he had */ private mineAt = -9;
  /** whom a pass was on its way to when it was last seen coming, null = he might have gone in for it as well; and when that was (see `awaits` and `robbed`) */ private due: Pl | null = null; private dueAt = -9;
  /** the man a pass was on its way to in the last step, and whether it has been above everybody's chest since it was struck: that is known until the next one */ private comes: Pl | null = null; private high = false;
  /** That pass has come off somebody far away from him and is nobody's now, or his man has lost the ball without a kick and he already plays another one. He cannot have seen it yet, or he still holds the button he pressed for it: that one counts as if the pass were still on its way */ private strays = false;
  /** The rival who last had the ball at his feet, and when: the other way round, a button pressed that soon was a challenge. Where he and that ball were then, in metres from the own man: this one has run on since as well */ private foe: Pl | null = null; private foeAt = -9; private foeX = 0; private foeZ = 0; private preyX = 0; private preyZ = 0;
  /** when he last got another man, whoever or whatever has given him that one */ private movedAt = -9;
  /** when he last went in for a rival: with a button, or his man has thrown himself at the ball (see `insists`) */ private tried = -9;
  /** the challenge button went down for a ball of his own, as a shot or a pass: it has to be let go before it means a rival */ private stale = false; /** match time at which he made a shot into a sham: the button that goes down in the same step belongs to it */ private shamAt = -9;
  /** the last of them */ private up: Asked = { at: -9, last: -9, k: '', man: null, turns: 0 };
  constructor(S: Sim, seat = 0, team: 0 | 1 = 0) { this.S = S; this.seat = seat; this.team = team; }
  clear() { this.buf = null; this.charging = ''; this.charge = 0; this.lean = 0; }
  /** a pass is on its way to this man: from now on he is the one we play, and the button that has sent it is used up */
  follow(p: Pl) { if (this.buf?.leg) this.buf = null; this.S.people.give(this, p); this.switchCd = 0; }
  /** He has it, at his feet or safely in his hands. That counts for more than the change button, even if it was pressed in this very step: whoever stands there with the ball is never nobody's (a lunge can wait, see `waits`). What was pressed early to play the ball is played by him */
  got(p: Pl) { if (this.waits(p)) { this.buf = null; return; } const q = this.open(p); this.S.people.give(this, p); this.buf = null; if (!q || (p.state !== 'move' && p.state !== 'hold')) return; if (this.means(p, q)) this.aimAt = q.to!; this.act(p, q.kind, q.power, ...this.arrows(p, q), q.t); }
  /** What he has pressed is used up when his leg has swung, and not when it begins to: somebody else may be quicker. If it is one of ours, that one plays it. If he does not get to swing at all, it counts until he can have seen that, and no longer */
  private spend() {
    const q = this.buf, k = (q ? q.by : this.man).kick; if (q?.leg) { if (k?.done) this.buf = this.whiffed(q, k); else if (!k) { q.leg = false; q.t = Math.min(q.t, BLIND); } }
    else if (!q && k?.first && !k.done && k.kind === 'shot') this.buf = { kind: 'shoot', t: 1.1, power: k.power, mx: k.ax, mz: k.az, by: this.man, leg: true };      // sim.ts has begun that one by itself (`traps`)
  }
  /** A pass he wanted to play first time has come off a rival while his leg was on its way to it: nobody could have held that leg back. If the ball still gets to him he plays it with the same press, he and nobody else, and only until he can have seen that he has missed it.
   *  Another button, a rival or a team-mate who has it, or another man to play ends that at once (see `play`). A shot is over with its swing: what is left in front of goal he has to ask for again */
  private whiffed(q: Early, k: Swing): Early | null {
    const S = this.S, b = S.ball; if (!k.missed || !k.first || (q.kind !== 'pass' && q.kind !== 'through') || q.by !== this.man || b.owner || !S.stray || b.last?.team === this.team || S.turnedAt <= k.planned!) return null;
    return { ...q, t: Math.min(q.t, BLIND), leg: false, again: true };
  }
  /** What is there for this man to play, now that he has the ball. Has he taken it right off a foot that was about to strike it, he stands where that one stands, and it goes where it would have gone. A shot is none any more for somebody so far behind him that he could only clear it */
  private open(p: Pl): Early | null {
    const q = this.buf, k = q?.leg ? q.by.kick : null; if (!q || k?.done || (q.again && q.by !== p)) return null;
    if (q.kind === 'shoot' && this.range(q.by) <= SHOT && this.range(p) > Math.max(SHOT, this.range(q.by) + MEANT.FAR)) return null;
    if (!k || q.by === p) return q; this.fine = k.fine; return { ...q, by: p, to: k.target === p ? null : k.target, said: this.S.now };
  }
  /** metres to their goal */
  private range(p: Pl) { return hypot(this.S.goalX(p.team) - p.x, p.z); }
  /** The other person gets the man he plays. If he was given that one only in this very step he has not seen him yet and stays who he was, as if nothing had happened; else, in the turns of a shoot-out, he gets `q` */
  yields(q: Pl) { const own = this.had; this.clear(); this.man = own && own !== this.man && !own.off ? own : q; this.switchCd = 0; this.given = -9; }
  /** the arrows as they are now; without any the ones that were held with the button, but only for the man who was meant: the next one stands somewhere else */
  private arrows(p: Pl, q: Early): [number, number] { const a = this.points(q.kind); return hypot(a.mx, a.mz) > 0.2 && !this.means(p, q) ? [a.mx, a.mz] : q.by === p ? [q.mx, q.mz] : [0, 0]; }
  /** a shot is for a corner, and that one outlasts the finger that has just come up; everything else asks for the arrows as they are */
  private points(k: Want | ''): { mx: number; mz: number } { return k === 'shoot' ? this.hand : this; }
  /** the pass he tapped early is still for the man he pointed at then, see EARLY */
  private means(p: Pl, q: Early) { return q.by === p && !!q.to && this.S.now - (q.said ?? -9) < EARLY.HELD; }
  /** while the ball is on its way: does the arrow still say what it said with the button? None at all says nothing else */
  private listen() { const q = this.buf; if (q?.to && (hypot(this.mx, this.mz) <= 0.2 || Math.abs(wrapPi(Math.atan2(this.mx, this.mz) - Math.atan2(q.mx, q.mz))) < EARLY.TURN)) q.said = this.S.now; }
  /** whom a pass with an arrow is for that is let go before the ball is there: asked as if he had it at his feet already */
  private early(p: Pl, k: 'pass' | 'through', charge: number, mx: number, mz: number): Pl | null { const S = this.S; return hypot(mx, mz) > 0.2 ? receiver(Object.create(S, { ball: { value: { ...S.ball, x: p.x, z: p.z } } }) as Sim, p, mx, mz, k, charge) : null; }
  /** A pass struck as the ball arrives: only if he is round far enough, the harder it comes in the further. Otherwise he takes it first, and so he does with a loose ball a rival is near to: whoever swings his leg at that one leaves it to him */
  first(p: Pl, speed: number): boolean {
    const q = this.buf, b = this.S.ball; if (!q || (q.kind !== 'pass' && q.kind !== 'through') || (b.target !== p && this.S.space(b.x, b.z, 1 - this.team) < MEANT.NEAR)) return false; const [mx, mz] = this.arrows(p, q); if (this.means(p, q)) this.aimAt = q.to!; const to = this.forWhom(p, q.kind, q.power, mx, mz, 0.6); if (!to) return false;
    const f = bearing(this.S, p, q.kind, mx, mz, to), turn = Math.abs(wrapPi(f - p.face)); if (turn > lerp(1.8, 0.8, clamp01((speed - 14) / 8)) && !(q.kind === 'pass' && heelable(this.S, p, f, q.power, to))) return false;
    this.S.startKick(p, q.kind, q.power, mx, mz, to); this.buf = { ...q, mx, mz, by: p, to: null, leg: true }; return true;
  }
  /** He has the ball, it is meant for him, or he is about to put it back into play. A key with one meaning for that and another one without the ball has the first one now (core/input.ts, Seat.meant) */
  get onBall(): boolean { const S = this.S, b = S.ball; return (b.owner ?? b.target) === this.man || S.set?.taker === this.man; }
  /** the button that is held or was pressed early */
  get wants(): Want | '' { const q = this.buf; return q && !(q.leg && this.charging) ? q.kind : this.charging; }
  /** A button goes down for the ball, whichever it is. While the same one still waits for the same ball it is only that press once more: hammering away does not find the right moment. Another button, or one he has called off before, counts from now on, but nobody changes his mind twice.
   *  Has the game given him another man in the meantime, the first press he makes once he can have seen that is one of its own for that man. One before that still belongs to the press for the other man, and so does all that follows it: whoever hammers through the change gains nothing by it */
  private ask(k: Want) {
    const S = this.S, u = this.up, kept = !!this.buf && !this.buf.leg, anew = u.man !== this.man && (!kept || (u.last < this.movedAt && S.now - this.movedAt >= BLIND + 1 / 120)), more = !anew && u.last > S.turnedAt && S.now - u.last < LASTS;
    this.up = more && kept && u.k === k ? { ...u, last: S.now } : { at: S.now, last: S.now, k, man: this.man, turns: more ? u.turns + 1 : 0 };
  }
  /** Seconds since he has asked for this ball, that is how well he has timed it; AGES when it was no answer to it: pressed before he could see where it goes, or with one button after the other and back. What he has pressed for the man before is still played by the one the game has given him since, but it is no timing of that one */
  private asked(u?: Asked) { const S = this.S; return !u || u.man !== this.man || u.turns > 1 || u.at - S.turnedAt < BLIND ? AGES : S.now - u.at; }
  /** What the buttons want from a ball in the air. `since` = seconds since the shot went down: has he been ready for it? `timed` = since he has asked for it, with any of them */
  air() { const q = this.buf, u = this.up, since = this.S.now - this.pressAt, timed = this.asked(q && !(q.up?.k === u.k && q.up.man !== u.man) /* the same button once more, for this man now */ ? q.up /* not another button that has gone down since */ : u); if (q) { const [mx, mz] = this.arrows(this.man, q); return { kind: q.kind, power: q.power, mx, mz, since, timed }; } const { mx, mz } = this.points(this.charging); return this.charging ? { kind: this.charging as Want, power: this.charge, mx, mz, since, timed } : null; }

  // ------------------------------------------------------------------ whom the ball is for
  /** on a pad a pass that is held becomes a through ball; the keyboard has a key of its own for it */
  private meaning(k: Want, charge: number, I: Input): Want { return k === 'pass' && I.holdThrough && charge > 0.42 ? 'through' : k; }
  /** what the lob button gives from where he stands: a cross, a chip over a keeper who has come out, or a long ball to somebody */
  private lofted(p: Pl, set: boolean): 'cross' | 'chip' | 'lob' {
    const S = this.S, gx = S.goalX(p.team), d = S.dir[p.team], g = S.gk(1 - p.team), dg = hypot(gx - p.x, p.z); if ((Math.abs(p.z) > 11 && (gx - p.x) * d < 26) || (set && S.set?.kind === 'corner')) return 'cross';
    return !set && dg < 25 && dg > 6 && Math.abs(p.z) < 13 && Math.abs(g.x - gx) > 2.2 && Math.cos(wrapPi(Math.atan2(gx - p.x, -p.z) - p.face)) > 0.2 ? 'chip' : 'lob';
  }
  /** Who gets it when button `k` is let go now? The ring and the boot both ask here, so what he sees is what he plays; the boot sticks to the ringed man more firmly (`keep`), a step's run must not change its mind. Null = nobody: into the open, or at goal */
  private forWhom(p: Pl, k: Want, charge: number, mx: number, mz: number, keep = 0.2): Pl | null {
    const S = this.S, s = S.set?.taker === p ? S.set : null;
    if (s?.kind === 'throwin') return S.throwTo(p, mx, mz, lerp(7, 22, weight(charge)));
    if (!p.idx && p.state === 'hold') return k === 'pass' || k === 'through' ? this.byHand(p, charge, mx, mz)[0] : null;
    if (k === 'shoot') return s?.indirect && hypot(S.goalX(p.team) - p.x, p.z) < 34 ? S.mates(p.team).filter((q) => q !== p && q.idx > 0).sort((a, c) => hypot(a.x - p.x, a.z - p.z) - hypot(c.x - p.x, c.z - p.z))[0] ?? null : null;
    if (k === 'lob') { const how = this.lofted(p, !!s); if (how !== 'lob') return how !== 'cross' ? null : s?.kind === 'corner' ? S.corner.aim(p, mx, mz, charge) : crossTarget(S, p, mz); }
    const plain = s?.kind === 'corner' && hypot(mx, mz) <= 0.2, near = plain && k === 'pass' ? S.corner.short : null; if (near) return near;
    const was = plain && k === 'through' && shown(S, p) ? this.aimAt : null /* ringed by this very press: asked before `receiver` looks at it again */, q = receiver(S, p, mx, mz, k, charge, this.aimAt, keep); return was && q ? S.corner.onward(was, q) : q;
  }
  /** a keeper with the ball in his hands: to whom he throws it, or nobody and the side he punts it to */
  private byHand(p: Pl, charge: number, mx: number, mz: number) { return wayOut(this.S, p, mx, mz, lerp(13, 30, weight(charge)), clamp(mz, -1, 1)); }
  /** the man under the ring: whom a pass would go to, while a button is down whom this one goes to, and once the leg is on its way whom it is meant for */
  private look(I: Input) {
    const S = this.S, p = this.man, set = (S.phase === 'setpiece' || S.phase === 'kickoff') && S.set?.taker === p; if (p.kick) { this.aimAt = p.kick.done ? null : p.kick.target; return; }
    if (S.pk || S.so || (S.phase !== 'play' && !set) || (!set && S.ball.owner !== p) || (p.state !== 'move' && p.state !== 'hold' && p.state !== 'throw')) { this.aimAt = null; return; }
    const k = this.charging; if (!k && S.tick % 3) return;      // nothing pressed: twenty times a second is as good as always
    this.aimAt = this.forWhom(p, k ? this.meaning(k, this.charge, I) : set && S.set!.kind === 'corner' ? 'lob' : 'pass', this.charge, I.mx, I.mz);
  }

  step(dt: number, I: Input) { const { phase, ball: b } = this.S; this.had = this.man; this.asks = I.change.pressed && phase === 'play' && (b.owner ?? b.target)?.team !== this.team; this.play(dt, I); this.look(I); }
  private play(dt: number, I: Input) {
    const S = this.S, b = S.ball, t = this.team, o = b.owner; let p = this.man; this.switchCd -= dt; this.mx = I.mx; this.mz = I.mz; this.sprint = I.sprint; this.hunts = false; if (p.off) p = this.man = S.nearest(t, b.x, b.z, 1, this);
    const play = S.phase === 'play', set = S.phase === 'setpiece' || S.phase === 'kickoff', mag = Math.min(1, hypot(I.mx, I.mz)); this.hand.feel(S.now, I.mx, I.mz); this.lastAim = this.hand.mz / Math.max(1, hypot(this.hand.mx, this.hand.mz)); this.will.step(dt, p, I.mx, I.mz, play && (o ?? b.target)?.team !== t);
    const k = S.pk; if (k && (set ? S.set?.kind === 'penalty' : play && k.gk.team === t && !k.gone && k.t < 0.25)) { this.mark(dt, I, k); return; }
    if ((!play && !set) || (S.so && !(set && S.set?.team === t))) { this.charging = ''; this.charge = 0; return; }
    this.spend(); if (this.buf?.again && (this.buf.by !== p || (o && o !== p) || forBall(I) || I.tackle.pressed || I.slide.pressed || I.change.pressed || I.dummy.pressed)) this.buf = null;
    if (this.buf && (b.target !== p || this.buf.again) && (this.buf.t -= dt) <= 0) this.buf = null; this.listen();
    if (o && o.team !== t) this.theirs(o); if (o && o === p) this.mineAt = S.now; this.expect(p); if (I.tackle.pressed) this.stale = !this.duels(p, I) && (this.late || this.robbed(I) || (!o && b.target === p)); else if (!I.tackle.down) this.stale = false;
    if (REACHES[p.state] || (this.foeAt === S.now && (I.slide.pressed || (I.tackle.down && !this.stale)))) this.tried = S.now;
    if (play) {
      if (forBall(I)) this.picked = this.leftAt = -9;      // he wants to play the ball: whoever has it is his at once
      const turn = this.turn();
      if (turn === 'ours') { if (p !== o) this.sought = S.now; p = S.people.take(this, o!); }
      else if (turn === 'mate') p = this.support(I);
      else if (turn === 'pass') p = S.people.take(this, b.target!);
      else if (turn === 'free' && I.change.pressed) { const c = this.promised() ?? this.spare(true); if (c) { this.clear(); this.due = null; this.strays = false; p = S.people.take(this, c); this.switchCd = 1.2; this.picked = S.now; } }      // what he had pressed for the man before is over with him: the challenge of that one would be a wild kick of this one
      else if (turn === 'free' && this.leads && this.switchCd <= 0) { const c = this.relief(p); if (c) { this.given = S.now; p = S.people.take(this, c); this.switchCd = 0.55; } }
      else if (turn === 'stay' && I.change.pressed && o?.team !== t) { if (this.up.man !== p) this.clear(); this.picked = S.now; this.switchCd = 1.2; }      // the game was a moment quicker than his finger: he has chosen this man all the same, and what he had pressed for the one before is over here as well. A team-mate's lunge does not take him away (see `waits`), nor does the game for as long as after any other press
    }
    const feints = play && I.change.pressed && !!p.idx;      // a keeper has no tricks and no sham: with the ball the button means nothing to him, and whatever else he has pressed goes on
    if (feints && !o && b.target === p && this.wants === 'shoot') this.clear();      // the ball is still on its way to him: he does not strike it first time after all
    if (feints && b.owner === p && S.now - this.sought >= BLIND) this.trick(p, I);      // a moment ago it still meant a man: then he did not ask for a trick of somebody who has won the ball only just now
    if (set && S.set) {
      const s = S.set, k = s.taker; if (this.mate && s.team === t && p !== k) p = this.support(I);
      if (s.team !== t || !s.ready || (this.mate && p !== k)) { p.wx = I.mx; p.wz = I.mz; p.run = I.sprint; this.respect(p); return; }
      p = this.man = k; if (k.kick) return; k.wx = k.wz = 0; if (mag > 0.2) k.face = dampAngle(k.face, Math.atan2(I.mx, I.mz), 8, dt); this.buttons(dt, I, p, s.kind !== 'drop'); return;      // the referee still has it in his hands: a button pressed now waits until it has dropped
    }
    p.wx = I.mx; p.wz = I.mz; p.run = I.sprint; p.shuffle = false; const op = b.owner && b.owner.team !== t ? b.owner : null, bd = hypot(b.x - p.x, b.z - p.z); this.autoT -= dt;
    // the man a pass is meant for goes to meet it by himself; the arrows already mean his first touch
    if (!b.owner && b.target === p && p.state === 'move') { meet(S, p); receive(S, p); }
    else if (b.owner === p && S.opening?.by === p && p.state === 'move') goAfter(S, p);
    else if (!b.owner && p.state === 'move' && (S.inter[t] === p || bd < 5)) { // a loose ball: a little help with the angle
      const dx = p.tx - p.x, dz = p.tz - p.z, l = hypot(dx, dz); if (mag < 0.2) { if (l < 10 && S.inter[t] === p) meet(S, p); } else if (l > 0.3) { const off = Math.abs(wrapPi(Math.atan2(I.mx, I.mz) - Math.atan2(dx, dz))); if (off < 1.15) { const w = 1 - off * 0.35; p.wx = lerp(I.mx, dx / l, w); p.wz = lerp(I.mz, dz / l, w); } } if (mag >= 0.2) stutter(S, p);      // a long cross that comes across his way: the angle was all of the help, now it is the moment as well
    }
    if (mag < 0.2 && p.state === 'move') dodge(S, p);      // a free kick of his own side comes past and no arrow is held: he gets out of its way by himself
    if (op && p.state === 'move' && !S.inHands(op)) {
      const dd = hypot(op.x - p.x, op.z - p.z), [rx, rz] = around(p, op, b), planted = dd < 2.2 && rooted(S, op);
      if (planted && mag > 0.2) { // that one only stands there: an arrow at him or past him leads to the ball at his foot, not into his back
        const a = Math.atan2(I.mx, I.mz), wide = Math.min(Math.abs(wrapPi(a - Math.atan2(rx, rz))), Math.abs(wrapPi(a - Math.atan2(op.x - p.x, op.z - p.z)))); if (wide < 1) { const w = Math.min(1, 1.15 * S.aid) * (1 - 0.5 * wide); p.wx = lerp(I.mx, rx * mag, w); p.wz = lerp(I.mz, rz * mag, w); p.run = false; p.shuffle = true; }
      } else if (mag > 0.2) { // he runs at the man with the ball: the same little help. Not where that one is but where he will be, and a step towards the own goal
        const gx = -S.dir[t] * F.HX, L = hypot(gx - op.x, op.z) || 1, T = clamp(dd / 9, 0, 1), off = Math.min(1, dd * 0.5), dx = op.x + op.vx * T + ((gx - op.x) / L) * off - p.x, dz = op.z + op.vz * T - (op.z / L) * off - p.z, l = hypot(dx, dz) || 1, a = Math.atan2(I.mx, I.mz), wide = Math.abs(wrapPi(a - Math.atan2(op.x - p.x, op.z - p.z)));
        if (wide < 1 && l > 0.3) { const w = Math.min(1, 1.15 * S.aid) * (1 - 0.5 * wide); p.wx = lerp(I.mx, (dx / l) * mag, w); p.wz = lerp(I.mz, (dz / l) * mag, w); }
      }
      const chases = I.tackle.down && !this.stale && I.tackle.t > 0.13; if (chases && ((p.rub.foe === op && p.rub.press > 0.12 && hypot(op.vx, op.vz) > 3) || abreast(p, op, 1.9))) { // he has got him: level with him, weight on him, a foot in when the ball is free. The shoulder itself wants a tap at the right moment
        this.hunts = true; ride(p, op, lerp(0.8, 0.04, smooth(0.15, 0.5, behind(p, op))) /* half a step behind he draws level first: whoever steers into him from there loses that one's side and is left with his back */); if (bd < 1.3 && op.rub.hold < 0.6 && this.autoT <= 0 && I.tackle.t > 0.4 && !this.unseen) { this.autoT = 0.9; S.tackle(p, false); }
      } else if (chases) { // holding the button hunts the carrier down, tapping it is the challenge itself
        this.hunts = true; const gx = -S.dir[t] * F.HX, L = hypot(gx - op.x, op.z) || 1, off = dd > 4 ? 1.1 : 0.2, T = abreast(p, op, 4) ? clamp(dd / 3, 0.3, 1.4) : 0.3 /* side by side already: he closes in bit by bit and stays level, cutting across would cost him that */, tx = op.x + op.vx * T + ((gx - op.x) / L) * off - p.x, tz = op.z + op.vz * T + (-op.z / L) * off - p.z, l = hypot(tx, tz) || 1; p.wx = tx / l; p.wz = tz / l; p.run = true;
        // through the back of a man who stands there is only a foul: he goes round him, and the foot waits until the ball is free
        const stands = planted || hypot(op.vx, op.vz) < DRIB.STANDS; if (stands && dd < 2.2) { p.wx = rx; p.wz = rz; p.run = false; p.shuffle = true; } if (bd < 1.7 && !(stands && S.legInWay(p, op) > 0.2) && this.autoT <= 0 && I.tackle.t > 0.4 && !this.unseen) { this.autoT = 0.9; S.tackle(p, false); }
      } else if (!I.sprint && mag > 0.2 && dd < 4.5 && Math.cos(wrapPi(Math.atan2(I.mx, I.mz) - Math.atan2(b.x - p.x, b.z - p.z))) < 0.35) p.shuffle = true;      // giving ground: eyes on the ball
      // a ball that runs away from his feet is there for the taking
      if (op.idx && op.state === 'move' && p.cool <= 0 && op.juke <= 0 && op.ownT > 0.35 && bd < 0.98 && bd < hypot(b.x - op.x, b.z - op.z) + 0.25) { this.toe += dt * lerp(2.6, 0.9, S.hard); if (this.toe > 0.3 && !this.unseen) { this.toe = 0; S.tackle(p, false); } } else this.toe = Math.max(0, this.toe - dt);
    }
    this.buttons(dt, I, p, false);
  }
  /** his man was still on the ball when he made up his mind */
  private get late() { return this.S.now - this.mineAt < BLIND; }
  /** keeps in mind what a pass on its way to his man looks like: how high it has been, and whether he counts on it (see `awaits`) */
  private expect(p: Pl) {
    const b = this.S.ball, comes = !b.owner && b.target === p ? p : null; if (comes) this.high = b.y > REFLEX.CHIN || (this.high && this.comes === p); this.comes = comes;
    const his = this.awaits(p); if (his !== null) { this.due = his ? p : null; this.dueAt = this.S.now; }
    this.strays = !b.owner && !b.target && !b.shot && b.last !== p && hypot(b.x - p.x, b.z - p.z) > MEANT.SLIDE /* any nearer it is a loose ball like any other */ && ((!!this.due && this.S.now - this.dueAt < BLIND + 1 / 120) || (this.late && !b.last?.kick) || (this.strays && !!this.charging));
  }
  /** A pass comes nearer to him, he stands up: if a rival takes it now, was a button that goes down a moment later still for the pass? null = there is none, or a rival had the ball so short a time ago that a button is still meant for that one.
   *  It was when the pass is low and as good as at his feet: near, or there before he can see that somebody has taken it. And when it is still so far away that nobody goes in for it from there. In between he may have seen the rival step in, and his slide gets there: that one counts.
   *  One that comes down from above everybody's chest (`high`) is as good as a low one: nobody could take it until just now. One that hops along no higher than that any rival could, and he has seen him at it.
   *  A keeper neither slides nor goes in, all that button does is send him out to the rival: only right at his feet it is not meant like that */
  private awaits(p: Pl): boolean | null {
    const S = this.S, b = S.ball, dx = p.x - b.x, dz = p.z - b.z, far = hypot(dx, dz), v = ((b.vx - p.vx) * dx + (b.vz - p.vz) * dz) / (far || 1); if (b.owner || b.target !== p || p.state !== 'move' || v <= 0 || S.now - this.foeAt < BLIND) return null;
    return ((b.y < MEANT.UP || this.high) && (far < MEANT.FEET || (!!p.idx && far - DRIB.HAS < v * BLIND))) || (!!p.idx && far > MEANT.SLIDE);
  }
  /** A rival has taken that pass, or has got a touch to a high one or to one far away (`strays`), and nobody can have seen it yet: a button that would have played the ball was meant for the pass and is no challenge. A key that means nothing but the challenge always is one, and so is any key for another man */
  private robbed(I: Input): boolean { const S = this.S, { owner: o, lastTeam } = S.ball; return (this.strays || ((o ? o.team !== this.team : this.high && lastTeam !== this.team) && this.due === this.man && S.now - this.dueAt < BLIND)) && forBall(I); }
  /** a rival has it. What was pressed early for a loose ball is over as soon as he can have seen that: he wins it back with another press, and that one does not strike */
  private theirs(o: Pl) { if (o.ownT > BLIND) this.buf = null; if (!this.S.inHands(o)) { this.foe = o; this.foeAt = this.S.now; const { ball: b } = this.S, { x, z } = this.man; this.foeX = o.x - x; this.foeZ = o.z - z; this.preyX = b.x - x; this.preyZ = b.z - z; } }
  /** A button for a challenge and for the ball has just gone down, and nobody can have seen yet that the rival has lost it: was it meant for him? Then it strikes neither a ball that has just been won nor one that comes along, and it means no strike until it is let go.
   *  It was meant for the ball all the same when any boot on it is right: in front of their goal, unless it is a pass of theirs, the shot button at a ball nobody has, and any button if that rival had it too short to be seen with it; at the own goal, unless that rival was near enough to go in on and has either passed it or only just lost it to his own man's lunge (`spills`);
   *  wherever they shoot, or lift it from so far away that nobody goes in there; when his man has it already and he had not gone in for that rival at all (`insists`); and when that rival has only just knocked it off his own man's foot (`slipped`) */
  private duels(p: Pl, I: Input, now = this.S.now): boolean {
    const S = this.S, b = S.ball, f = this.foe; if (!f || (b.owner && b.owner !== p) || now - this.foeAt > BLIND + 1 / 120 /* the twelfth step still counts, whatever sixtieths add up to */) return false;
    const x = p.x * S.dir[this.team], pass = !!b.target && b.target.team !== this.team, brief = now - this.foeAt + f.ownT < BLIND; if (!b.owner && !pass && this.slipped(p, I, now)) return false; if (!pass && x > F.HX - F.BOXX && Math.abs(p.z) < F.BOXZ && (brief || (I.shoot.pressed && !b.owner))) return false; if (b.owner) return this.insists(p, f, I, now);
    const home = x < MEANT.GOAL - F.HX, far = hypot(f.x - p.x, f.z - p.z); return !b.shot && !(home && (!(pass || this.spills(p)) || far > MEANT.NEAR)) && !(far > MEANT.FAR && (b.y > MEANT.UP || b.vy > MEANT.LIFTED));
  }
  /** His own lunge has knocked the ball loose and he is still in it. Before he is on his feet he strikes nothing: what the button struck now would be up to whichever team-mate the ball runs to. So right after it that button is another go at the rival, in front of his own goal as everywhere else.
   *  Not when any boot on it is right all the same: it is in the air, it goes on into his own goal, or he has just turned it away from there (rescue.ts) */
  private spills(p: Pl): boolean {
    const S = this.S, b = S.ball; if (b.owner || b.last !== p || !p.slideHit || !REACHES[p.state] || b.y > MEANT.UP || b.vy > MEANT.LIFTED || S.rescue.lunge(p)) return false;
    const G = S.reach(-S.goalX(p.team)); return !G || Math.abs(G.z) > F.GW || G.y > F.GH;
  }
  /** The ball is nobody's. In the last picture he can have answered to his man had it, and a rival has only touched it since: as long as that one held it the button was no challenge (`late`), and it does not become one because he has lost it again.
   *  Had his man got it too short a time ago to be seen with it, it may have been the rival's in that picture, and it counts as ever. So it does for another man than the one who had it, right after he has gone in for somebody (INSISTS), and with a key that means nothing but the challenge */
  private slipped(p: Pl, I: Input, now: number): boolean {
    const gone = now - this.mineAt; return forBall(I) && gone < BLIND && gone + p.ownT >= BLIND && this.foeAt > this.mineAt && p === this.had && this.movedAt <= this.mineAt && now - this.tried >= INSISTS;
  }
  /** The ball has just come to his man. Is he still after the rival who had it? Yes if he has only just gone in for him, or if he cannot have seen yet that this is his man now: arrows and button were for the one before, who had another way to the ball.
   *  If not, that one has to be in reach of a slide, and a ball that has rolled to him by itself is his as soon as his arrows lead away from that one: from him and the ball at his foot, both as he last saw them from where he stood himself, as well as from where that one has run since. Then the press counts at once */
  private insists(p: Pl, f: Pl, I: Input, now: number): boolean {
    if (now - this.tried < INSISTS || p !== this.had || now - this.movedAt < BLIND + 1 / 120) return true;
    const rolled = this.S.now - this.foeAt - p.ownT > 1 / 120, dx = f.x - p.x, dz = f.z - p.z, away = (x: number, z: number) => I.mx * x + I.mz * z < 0; return hypot(dx, dz) < MEANT.SLIDE && !(rolled && away(this.foeX, this.foeZ) && away(this.preyX, this.preyZ) && away(dx, dz));
  }
  /** What goes out over the net of what he does now (net/session.ts). It is heard some steps later, and by then it looks as if he had seen who has the ball. So it is asked here, for the picture he presses it in: would the next step, `dt` seconds on, take it for a challenge, as it does at one computer? Then it goes out as that and not as a strike as well. To ask changes nothing.
   *  The shot button at a loose ball that near to his own goal is left to the match: it may be the last boot on the line, see `buttons`. Out of the lunge that has just knocked it loose it is not (`spills`) */
  sends(I: Input, dt: number): Input {
    const S = this.S, { owner: o, x } = S.ball; if (S.phase !== 'play' || S.pk || !(I.tackle.pressed || I.slide.pressed) || !forBall(I) || (!o && I.shoot.pressed && F.HX + x * S.dir[this.team] < RESCUE.DEEP + 2 && !this.spills(this.man))) return I;
    return this.duels(o?.team === this.team ? o : this.man, I, S.now + dt) ? { ...I, shoot: unpressed(I.shoot), pass: unpressed(I.pass), through: unpressed(I.through), lob: unpressed(I.lob) } : I;
  }
  /** A ball on the ground that is nobody's, a rival at it as well and their goal too far away to shoot: he has to win it first. A button that means a challenge too is for that when it is only tapped, whatever else it means, and nothing is struck because of it */
  private fights(p: Pl): boolean { const S = this.S, b = S.ball; return b.y < MEANT.UP && S.space(b.x, b.z, 1 - this.team) < MEANT.NEAR && this.range(p) > SHOT; }
  /** The trick button. With the shot button down, or the leg already on its way to the ball, it makes a sham of that shot: nothing of it is left, neither the bar nor a button that is still held */
  private trick(p: Pl, I: Input) {
    const k = p.kick, S = this.S; if (this.wants !== 'shoot' && !I.shoot.pressed && !(k && !k.done && (k.kind === 'shot' || k.kind === 'clear' || k.own))) { S.skill(p, I.mx, I.mz); return; } this.clear(); this.shamAt = S.now; S.sham(p, I.mx, I.mz);
  }
  /** at the mark [14]. The taker: arrows lead his eyes along the goal and may do so until he plants his foot, the shot button strikes. The keeper: an arrow at the moment of the strike sends him, none keeps him on his feet. Whatever was pressed before the whistle does not count: it has to be let go first */
  private mark(dt: number, I: Input, k: Duel) {
    const S = this.S, t = k.taker, x = Math.abs(I.mz) > 0.25 ? clamp(I.mz * 1.4, -1, 1) : 0; if (this.at !== k) { this.at = k; this.armed = this.free = false; } if (!x || S.phaseT > 0.5) this.free = true; if (!I.shoot.down && !I.shoot.pressed) this.armed = true;
    if (this.mate && this.man !== t && this.man !== k.gk) { this.charging = ''; this.charge = 0; this.man.wx = this.man.wz = 0; return; }      // it is between the other person and them
    if (t.team === this.team) { this.man = t; if (this.free && t.t < 0 === !!t.kick) k.aim = clamp(k.aim + x * GLIDE * dt, -1, 1); if (this.armed && !t.kick) this.buttons(dt, I, t, true); return; }
    this.charging = ''; this.charge = 0; const g = this.free ? Math.sign(x) : 0; if (g && g !== this.lean) { k.side = g; k.at = S.now; } else if (!g && k.side !== null && k.t < 0 && S.now - k.at > 0.35) k.side = null; this.lean = g;
  }
  /** opponents of a restart may not walk up to the ball */
  private respect(p: Pl) { const S = this.S, t = this.team, s = S.set!, r = s.kind === 'throwin' ? 2.2 : s.kind === 'drop' ? 4.1 : 9.3, dx = p.x - s.x, dz = p.z - s.z, l = hypot(dx, dz) || 1; if (s.team !== t && l < r + 0.3 && p.wx * dx + p.wz * dz < 0) { const k = (p.wx * dx + p.wz * dz) / (l * l); p.wx -= dx * k; p.wz -= dz * k; } if (s.kind === 'kickoff' && p.x * S.dir[t] > -0.4 && p.wx * S.dir[t] > 0) p.wx = 0; }
  /** How useful is he right now? The smaller the better: the seconds until he is in the way of the attack (intercept.ts), in metres of a sprint */
  private use(p: Pl, way = attack(this.S, this.team)) { return stops(this.S, p, way) * SPRINT; }

  // ------------------------------------------------------------------ whom he plays next
  /** What decides in open play whom he plays. ours = the man on the ball, mate = the other person has it or gets it, even if that one still waits for the end of a lunge (see `waits`), kick = his leg is on its way to a ball that is nobody's: he stays the one we play until he has struck it, or it would be a computer's pass and not go by the bar; pass = the man a ball of ours is meant for, free = the change button, and the game if it may.
   *  stay = he has just been given the man he wants: by the button, while the one who has won the ball is still in his lunge, or by the game a moment before he pressed for that very man, and the button would take him away again */
  private turn(): 'ours' | 'mate' | 'kick' | 'pass' | 'stay' | 'free' {
    const S = this.S, { owner: o, target } = S.ball, t = this.team, p = this.man;
    if (o?.team === t) return S.people.whose(o) !== this ? 'mate' : this.waits(o) ? 'stay' : 'ours';
    if (p.state === 'kick' && p.kick && !p.kick.done && (p.kick.first || !o)) return 'kick';
    if (target?.team === t) { if (this.taken(target)) return 'mate'; if (this.switchCd <= 0 && S.people.heir(target) === this) return 'pass'; }
    return S.now - this.given < BLIND ? 'stay' : 'free';
  }
  /** One of ours has won the ball with a lunge, right after the change button was pressed for somebody else. As long as he lunges nobody can do anything with him: the man who was chosen stays, and the ball follows just before the other one is on his feet */
  private waits(o: Pl) { return o !== this.man && o.state === 'charge' && (this.picked === this.S.now || (this.fresh && o.t < LUNGE)); }
  /** He has taken his man with the change button only just now and cannot have seen yet where that one stands. A press of the challenge button counts, but nobody lunges by himself: neither because that button was still held for the man before nor because the ball lies right at his feet */
  private get fresh() { return this.S.now - this.picked < BLIND; }
  /** the same when the game has given him the man: nobody he has not seen yet throws himself at the ball because a button was held for somebody else */
  private get unseen() { return this.fresh || this.S.now - this.given < BLIND; }
  /** The man the change button has promised him, whatever he has begun or whatever has happened to him since. Only if he was promised to the other person as well, who has pressed in the same step, it is somebody else; if that one has got him without a promise, from the game or by a press of his own, he does not keep him (see `yields`) */
  private promised(): Pl | null { const q = this.shown, m = this.mate; return q && !q.off && q !== this.man && !(m?.man === q && m.shown === q && m.picked === this.S.now) ? q : null; }
  /** The man the change button takes: the most useful one on his feet whom nobody plays, or the one it has promised already if he is as good as that. `blind` = the button is down and he has not been promised to him: then it is not the one the other person has only just left,
   *  or two who want the same man would end up with him and in his place */
  private spare(blind = false): Pl | null {
    const S = this.S, was = this.shown, way = attack(S, this.team); let c: Pl | null = null, best = Infinity, kept = Infinity; for (const q of S.mates(this.team)) { if (q === this.man || !q.idx || q.state !== 'move' || this.taken(q) || (blind && this.vacated(q))) continue; const u = this.use(q, way) + (q === this.left && S.now - this.leftAt < AGAIN.FOR ? AGAIN.COST : 0); if (u < best) { best = u; c = q; } if (q === was) kept = u; }
    return was && kept < best + Math.min(this.grip(was), best / 2) ? was : c;      // one who is at the ball already gets it at once: with half a step to go nobody is as good as he is
  }
  /** how much better than him another one has to be to take his place, see KEEP */
  private grip(q: Pl) { const S = this.S, b = S.ball, d = S.dir[this.team]; return S.now - this.since < KEEP.AFTER || hypot(b.x + d * F.HX, b.z) < KEEP.NEAR || (b.owner && (q.x - b.x) * d > KEEP.PAST) ? KEEP.FRESH : KEEP.SEEN; }
  /** The match calls this last of all in every step, when everybody has moved: it is the picture in which he presses his next button, so whom that button gives him is written down now. By the time the press is looked at others have
   *  already made up their minds in the new step, and the way of a loose ball has been read again */
  promise() { this.parts(); const q = this.next; if (q) this.sought = this.S.now; if (q !== this.shown) { this.shown = q; this.since = this.S.now; } }
  /** Whom has he let go of in this step? Only what has come of it counts: whoever the ball has given back to him in the very step of the press he has not left, and the one before him is not forgotten. The game takes him to the man it has promised, anybody else comes to him with the ball.
   *  After a penalty nobody has a mark until the duel is over (S.pk). Then he starts afresh with the best man */
  private parts() {
    const { S, had, man } = this, b = S.ball, moved = !!had && had !== man; if (moved) this.movedAt = S.now; if (moved && (this.asks || (man === this.shown && man !== b.owner && man !== b.target))) this.left = had;
    if (this.asks && (moved || S.now - this.given < BLIND)) this.leftAt = S.now; if (this.at && !S.pk) { this.at = null; this.leftAt = -9; }
  }
  /** Whom he gets if he presses the change button now, null = it would do something else or nothing. The button keeps to what this says at the end of a step (see `promise` and `promised`), so what is shown is what he gets. To ask changes nothing */
  get next(): Pl | null { const S = this.S; return S.phase === 'play' && !S.pk && !S.so && !this.man.off && this.turn() === 'free' ? this.spare() : null; }
  /** the game may give him another man by itself. A keeper whose ball is gone it always relieves: with `auto` off somebody would stand in goal until he finds the button */
  private get leads() { return this.auto || !this.man.idx; }

  // ------------------------------------------------------------------ two people on one side
  /** the other person plays him */
  private taken(q: Pl) { return !!this.mate && this.mate.man === q; }
  /** the other person has only just left him: his place is not free yet */
  private vacated(q: Pl) { return !!this.mate && this.S.people.lately(q) === this.mate; }
  /** The man the game gives him by itself, null = he stays who he is. It is the one with the mark and nobody else, not before the mark can be seen, and only when he is clearly better off with him.
   *  Two people do not both go for the ball: when the other one is the better man for it already it takes more, and when neither is, the one who is worse off goes.
   *  A man whom the other one has only just left is not handed on, whatever has made that one leave: nobody jumps into the place of the other person, and if the ball comes to him now he goes back (see People.lately) */
  private relief(p: Pl): Pl | null {
    const S = this.S, b = S.ball, m = this.mate, c = this.promised(); if (!c || c.state !== 'move' || this.taken(c) || this.vacated(c)) return null; if (!p.idx || p.state === 'down') return c;
    const far = hypot(b.x - p.x, b.z - p.z), reaches = REACHES[p.state]; if (S.now - this.since < KEEP.AFTER || far < DUEL || (reaches && p.t < reaches)) return null;      // it may be about to be his: nobody is taken off the ball at the last moment, or out of a challenge he has begun
    const way = attack(S, this.team), own = this.use(p, way), his = this.use(c, way), mate = m ? this.use(m.man, way) : Infinity; if (m && mate >= his && mate > own && m.auto && m.switchCd <= 0 && !m.keeps(m.man, mate, his)) return null;
    if (his > LATE * SPRINT && hypot(b.x - c.x, b.z - c.z) > far) return null;      // that one does not stop it in time either: nobody is taken further away from the ball for him
    return own > his + RELIEF + (mate < his ? 9 : 0) && !this.keeps(p, own, his) ? c : null;
  }
  /** Somebody else is better placed (`own` and `his`, see `use`), but he knows what he wants of his man: body to body with a rival, in the lane of a pass, chosen with the button, or simply led somewhere. Then the game leaves him to it.
   *  Not when the own goal is in danger and the other one is there in time, nor when he is out of the picture or runs after a ball he does not get to any more. But one change is enough: who goes his own way with the man he has been given for that is not handed on to the next one at once */
  private keeps(p: Pl, own: number, his: number): boolean {
    const S = this.S, b = S.ball, w = this.will, dx = b.x - p.x, dz = b.z - p.z, far = hypot(dx, dz), chases = w.to(dx, dz), soon = own <= LEAD.SOON * SPRINT; if (!p.idx || p.state === 'down') return false;
    if ((w.led || hypot(this.mx, this.mz) > 0.2 || S.inter[this.team] === p) && this.beats(p)) return true;      // there is no attack to stop: whoever of ours is nearer takes it by himself, and `got` gives him that one with the ball. He need not have led him for long, `led` starts afresh with every ball his side has lost
    if (!w.led) return false;
    if ((p.rub.foe && p.rub.press > 0.12 && far < LEAD.LOOSE) || (w.leads && !chases && S.now - this.given < LEAD.GIVEN)) return true;
    if (!soon && his <= LATE * SPRINT && hypot(b.x + S.dir[this.team] * F.HX, b.z) < KEEP.NEAR) return false;
    if (screens(S, p) || (w.leads && S.now - this.picked < LEAD.CHOSE)) return true;
    return chases ? soon || (!b.owner && !b.target && far < LEAD.LOOSE) || S.sinceKick < LEAD.SEEN : w.leads && (far < LOST || own <= LATE * SPRINT);
  }
  /** No rival plays the loose ball before him. `interT` is up to four steps old, and whoever has gone to ground for the ball since then is not there as soon as it says: so each of them is asked again as he is now */
  private beats(p: Pl): boolean { const S = this.S; if (S.ball.owner) return false; const T = S.etaBall(p); return T < S.interT[1 - this.team] || S.ps.every((q) => q.team === this.team || q.off || S.etaBall(q) > T); }
  /** the other person has the ball, or it is on its way to him: he stays who he is and runs into space. The change button makes him the man the arrows point at, without them the one nearest to the ball; so does the game when he is no use where he is */
  private support(I: Input): Pl {
    const S = this.S, b = S.ball, p = this.man, far = hypot(b.x - p.x, b.z - p.z), idle = !p.idx || p.state === 'down' || far > LOST, want = I.change.pressed; if (!want && !(this.leads && idle && this.switchCd <= 0)) return p;
    const aim = want && hypot(I.mx, I.mz) > 0.2 ? Math.atan2(I.mx, I.mz) : null; let c: Pl | null = null, best = 1e9;
    for (const q of S.mates(this.team)) {
      if (q === p || q === b.owner || !q.idx || q.state !== 'move' || this.taken(q) || this.vacated(q)) continue; const D = hypot(q.x - b.x, q.z - b.z), s = aim === null ? D - (q.x - b.x) * S.dir[this.team] * 0.4 : hypot(q.x - p.x, q.z - p.z) * 0.12 + 9 * Math.abs(wrapPi(Math.atan2(q.x - p.x, q.z - p.z) - aim)) + Math.max(0, D - LOST); if (s < best) { best = s; c = q; }
    }
    if (c) { S.people.give(this, c); this.switchCd = want ? 1.2 : 0.55; } return this.man;
  }

  private buttons(dt: number, I: Input, p: Pl, set: boolean) {
    const S = this.S, b = S.ball, t = this.team, own = b.owner === p || set, d = hypot(b.x - p.x, b.z - p.z);
    // A second tap during the keeper's wind-up is still his, even if released after the throw.
    if (own && (p.kick?.kind === 'gkthrow' || p.kick?.kind === 'gkkick')) { this.clear(); return; }
    if (this.buf && own && !set && (p.state === 'move' || p.state === 'hold') && !p.kick) { this.got(p); return; }
    const incoming = !b.owner && (b.target === p || S.set?.taker === p || this.strays || (b.target?.team !== t && (d < 9 || S.inter[t] === p)));
    // on its way into his own goal: the slide, or the clearance when his feet are too slow for it, is the last boot on the line. A tap that came a moment early still counts
    if (!own && !set && (I.slide.pressed || I.shoot.pressed || ((this.charging === 'shoot' || this.buf?.kind === 'shoot') && S.now - this.pressAt < 0.4)) && S.rescue.press(p, I.slide.pressed)) { this.clear(); return; }
    // nobody's ball in the open field and a rival at his side: the challenge button is the shoulder here as well. In front of either goal it stays the early shot or clearance
    const goes = I.tackle.pressed || I.slide.pressed; if (goes) this.nudge = false;      // what became of the press before says nothing about this one
    if (incoming && !own && !set && goes && b.target !== p && !this.robbed(I) && d > 1.2 && p.state === 'move' && Math.abs(p.x) < F.HX - MEANT.GOAL) { const q = I.tackle.pressed ? S.clinch.rival(p) : null; this.nudge = this.fights(p); if (q && S.clinch.charge(p, q)) this.nudge = true; }
    const duel = !set && (I.tackle.pressed || I.slide.pressed) && this.duels(p, I);
    if (own || incoming) {
      for (const k of ['shoot', 'lob', 'through', 'pass'] as const) {
        const q = I[k]; if (S.set?.kind === 'penalty' && set && k !== 'shoot') continue; if (q.pressed && !this.charging && !duel && !(k === 'shoot' && this.shamAt === S.now) && (k !== 'lob' || own || b.target === p || this.strays || this.late || b.y > 0.8)) { this.charging = k; this.charge = 0; if (!goes) this.nudge = false; /* that shoulder was another press, on a key of its own: this one is for the ball */ if (k === 'shoot') this.pressAt = S.now; if (!this.buf) this.fine = 0; /* a bar that stood in the green and was called off is not this one's */ this.ask(k); } if (this.charging !== k) continue;
        if (q.down || k === 'shoot' || !this.charge) this.charge = clamp01(this.charge + dt / (k === 'pass' || k === 'through' ? 0.55 : 0.72)); /* let go: the bar stays where the ring has shown it */ if (q.down || q.pressed) { const a = own || k === 'shoot' || k === 'lob' ? this.hand : press(S, p, I.mx, I.mz, this.charge); this.aimed = [a.mx, a.mz]; } if (!(q.released || !q.down || (this.charge >= 1 && q.t > 1.15))) continue;
        const [mx, mz] = this.aimed; const pw = this.charge, kind = this.meaning(k, pw, I); this.charging = ''; this.charge = 0; const spent = this.nudge && q.t < TAP; this.nudge = false; if (spent) continue; this.fine = k !== 'shoot' ? 0 : pw >= SWEET[0] && pw <= SWEET[1] ? 1 : pw > 0.94 ? -1 : 0;
        if (own && !p.kick && (p.state === 'move' || p.state === 'throw' || p.state === 'hold')) this.act(p, kind, pw, mx, mz); else if (kind === 'pass' || kind === 'through') this.buf = { kind, t: 1.1, power: pw, mx, mz, by: p, to: this.early(p, kind, pw, mx, mz), said: S.now, up: this.up }; else this.buf = { kind, t: 1.1, power: pw, mx, mz, by: p, up: this.up };
      }
      if (own) return;
    } else if (this.charging) { this.charging = ''; this.charge = 0; }
    if (p.state !== 'move' || set || this.late || this.robbed(I)) return;
    if (b.owner && b.owner.team !== t) { const { cool } = p; if (surprised(p, b.owner)) p.cool = 0; /* what that has cost him counts from the next step on */ if (I.slide.pressed) S.slide(p); else if (I.tackle.pressed) S.tackle(p); p.cool = cool; }
    else if (I.slide.pressed && !b.owner && b.target !== p && d < 3.2 && b.y < 0.6 && b.lastTeam !== t && !this.charging) S.slide(p);
  }

  /** turn a button into a football action. `t` = so many seconds it may still wait for the ball if he does not get to strike it */
  act(p: Pl, k: Want, pw: number, mx: number, mz: number, t = 1.1) {
    const S = this.S, gx = S.goalX(p.team), s = S.set?.taker === p ? S.set : null, dg = hypot(gx - p.x, p.z), d = S.dir[p.team];
    if (s?.kind === 'throwin') { S.throwIn(p, mx, mz, this.forWhom(p, k, pw, mx, mz)); return; }
    if (!p.idx && p.state === 'hold') {
      const [target, side] = k === 'pass' || k === 'through' ? this.byHand(p, pw, mx, mz) : [null, mz];      // the punt he asked for goes where he points, one instead of a throw past the men in front of him
      if (target) S.startKick(p, 'gkthrow', 0.5, mx, mz, target);
      else S.startKick(p, 'gkkick', 0.55 + pw * 0.45, d, side, null);
      return;
    }
    if (k === 'shoot') {
      const m = this.forWhom(p, k, pw, mx, mz); if (m) { const f = this.fine; S.startKick(p, 'pass', 0, 0, 0, m); if (!this.mate) { this.buf = { kind: 'shoot', t: 2, power: pw, mx, mz, by: m }; this.fine = f; } return; }      // laid off, struck first time: by him, or by the other person if there is one
      if (dg > SHOT && s?.kind !== 'penalty') S.startKick(p, 'clear', 0.5 + pw * 0.5, mx * d > 0 ? mx : d, mz, null); else S.startKick(p, 'shot', pw, mx, mz, null);      /* the shot button never sends it towards his own goal */
    } else {
      const how = k === 'lob' ? this.lofted(p, !!s) : k, [x, z] = how === 'cross' || how === 'chip' ? [mx, mz] : this.meant(p, mx, mz); S.startKick(p, how, pw, x, z, this.forWhom(p, k, pw, mx, mz, 0.6));
    }
    if (!s) this.buf = { kind: k, t, power: pw, mx, mz, by: p, leg: true };
  }
  /** no arrow and nobody there: into the space he looks at, never at his own goal */
  private meant(p: Pl, mx: number, mz: number): [number, number] { if (hypot(mx, mz) > 0.2) return [mx, mz]; const a = ahead(this.S, p); return [Math.sin(a), Math.cos(a)]; }
}
