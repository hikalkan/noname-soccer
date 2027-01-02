import { clamp, clamp01, dampAngle, lerp, Rng, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { FIELD, FOOT, foot, KEEPER, STANDARD } from './ability.ts';
import { bootOut, passTarget, read, think } from './ai.ts';
import { atOnce } from './choices.ts';
import type { Control } from './control.ts';
import { called, contest, front, gets, share, tracks, until, type Swing } from './contest.ts';
import { CUSHION, meet, partAt, reaches, sendOn, since, sink, waitFor, within, type Soft } from './cushion.ts';
import { Corner, CORNER } from './corner.ts';
import { chase, check, dribble, follow, opens, rooted, type Carry } from './dribble.ts';
import { attack, DIVE, dived, dives, skid } from './diving.ts';
import { Dummy } from './dummy.ts';
import { contact, deflect, TOUCHED, type Contact } from './deflection.ts';
import { FEINT, known } from './feint.ts';
import { F } from './field.ts';
import { home, lineup, winger, type Formation } from './formation.ts';
import { answer, bend, build, corner, keeps, letsBy, meets, part, RANGE, room, spread, whip } from './freekick.ts';
import { BIG, stride } from './gait.ts';
import { bowled, manner } from './guardthrow.ts';
import { off, type V } from './glove.ts';
import { roundThrower, sprintPast } from './goaround.ts';
import { Gust } from './gust.ts';
import { aftermath, flight, keeperTouch, walks } from './keeper.ts';
import { LAST, LastAttack } from './lastattack.ts';
import { Raid } from './lastcorner.ts';
import { cycle, hypot, wrapPi } from './metric.ts';
import { entered, frame, inNet, net, type Turn } from './mouth.ts';
import { newOfficial, officials, signal, wallSpot } from './officials.ts';
import { duel, duelOn, refSpot, RUN, struck } from './penalty.ts';
import { People, type Side } from './people.ts';
import { boards, stand } from './perimeter.ts';
import { brake, Rescue } from './rescue.ts';
import { LAW, Rules } from './rules.ts';
import { laid, LYING } from './scramble.ts';
import { fromSpot, soGoal, soStep } from './shootout.ts';
import type { Slot } from './shape.ts';
import { RUB, Shoulders } from './shoulder.ts';
import { Spark } from './spark.ts';
import { awkward, bearing, BODY, BOOT, byFoot, carom, carryOn, drag, flicking, flicks, footed, force, hasty, HEAD, headed, HEEL, heelable, heelPace, impact, inAir, leave, nodPace, nudge, PART, posture, rebound, REFLEX, ROUND, settled, sighted, stance, STEADY, STORM, strain, swung, take, tardy, veer, wits, WRAP, type Nod } from './strike.ts';
import { boot, course, PASS, recall, weight } from './passing.ts';
import { hustled, poised } from './pressure.ts';
import { SPELL } from './styles.ts';
import { hang } from './throwing.ts';
import { Through } from './through.ts';
import { halfTurn, openUp, rolls, type Opening } from './touch.ts';
import { fooled, perform, pretend, roll, settle, sold, tread } from './tricks.ts';
import { newInput, newRub, type Ball, type Blow, type Duel, type Ev, type Input, type KickKind, type KickPlan, type Phase, type Pl, type PState, type Route, type SetKind, type SetPiece, type Shootout, type Shot, type Style, type Why } from './types.ts';

export const G = 11.5;                 // slightly heavy, keeps lofted balls snappy
export type { Formation } from './formation.ts';
export interface Config { half: number; difficulty: number; seed: number; human: boolean; /** how the computer likes to play, both sides alike: one way from the first minute to the last, or several that take turns (`STYLES`). Without it nothing about it is special. Which clubs are playing is nothing the simulation ever hears of */ style?: Style | readonly Style[]; /** how the two sides line up, 4-4-2 without it */ formations?: [Formation, Formation]; /** a cup tie: extra time before the penalties */ extra?: boolean; /** a level score after ninety minutes stands. Without either of the two it is penalties at once */ draw?: boolean; /** the side of everybody at this computer: [0] = one person, the usual match, [0, 1] = against each other, [0, 0] = together. Only with `human` */ seats?: readonly Side[] }
/** nobody touches anything */
const IDLE = newInput();
const NEUTRAL: Style = { press: 1, flair: 1, shots: 1, direct: 1 };
/** release the shot button inside this part of the bar for a clean strike */
export const SWEET: [number, number] = [0.6, 0.84];
export { TRICK } from './tricks.ts';
type Free = { netStroke?: number; wob?: number; drift?: { t: number; offset: number }; x: number; y: number; z: number; vx: number; vy: number; vz: number; curl: number; lift: number };
/** what there is of a man in somebody's way */
type Stand = Pick<Pl, 'team' | 'off' | 'state' | 'x' | 'z'>;
/** air drag per metre: a hard shot loses a sixth of its pace over twenty metres, a long ball drops steeper than it climbed */
const AIR = 0.0095;
/** Spin and turf: where a ball that bends comes down the grass gets hold of it, and it breaks a little further to the side it was bending to. The slower it is the more that turns it. m/s to the side for every m/s² of its bend, on dry turf and on wet, where it slides on;
 *  and the most it can turn, radians. It gains no pace by that, and most of its spin stays in the grass */
const BREAK = { DRY: 0.1, WET: 0.05, MOST: 0.12 };
/** m/s: about as fast a shot that misses the goal climbs at most, and exactly so a ball off post or bar; a keeper's fists send none up any faster (glove.ts). How high a shot is on the goal line knows nothing of how near that line is: from two metres it would go up like a rocket */
export const CLIMB = 14;
/** A header to somebody: when he will be further away than FAR metres no forehead gets it there, then it is only away, and one with hardly any pace hangs in the air no longer than HANG seconds.
 *  And no header at all, to somebody or at goal, leaves faster than MOST, m/s along and up together: a neck has no more in it than a full one at goal, which leaves with 25. To a man who runs away from it that is not always enough: then it comes down short and runs on after him */
const NOD = { FAR: 35, HANG: 2, MOST: 26 };
/** A cross in open play leaves the boot no faster forward than MOST, m/s: a swing at a ball beside him is no full shot. Further away it is struck higher instead and hangs longer, up to HANG seconds like a long lob, and what is too far for that comes down short. With what it climbs that is 34 m/s at the very most */
const CROSS = { MOST: 31, HANG: 2.1 };
/** An ordinary restart, a goal kick or a free kick (see `plain`), keeps the match going */
const QUICK = {
  /** a free kick is one from so many metres on, further out than anybody swings it into the box, and after a foul lighter than that: from there on it gets a scene and hard words */ FAR: 44, LIGHT: 0.62,
  /** so many seconds after the ball went out for a goal kick there is nothing left to see: the blink that hides how they find their places begins then and not as late as in app.ts. A foul keeps its time, somebody lies there */ OUT: 0.55, BLINK: 1.05,
  /** so long after they have been put there the picture is still dark, s */ DARK: 0.2, /** the computer's taker looks round for that share of the usual time */ LOOKS: 0.5,
};
/** After a goal nobody lines up for less than half a second of play, s. A hair below it: the clock is a sum of many steps, and with exactly half a second to go there is a kick-off */
const RESUME = 0.5 - 1e-6;
/** A keeper's hands and a ball he picks up: how fast they move it, seen from him, m/s; they get to none that is further away from the middle of him, m */
const SCOOP = { PACE: 6, REACH: 1.5 };
/** m/s, legs and push together: as fast as two team-mates who stand in each other get apart. A little more than the best sprint; up to a jog (6) the whole push (5) fits in, see `collide` */
const APART = 11;
/** where a ground pass is on its way and when, for the one `cut` that is being worked out */
const WAY = { x: new Float64Array(12), z: new Float64Array(12), t: new Float64Array(12) };

export class Sim {
  ps: Pl[] = []; /** all of them as they stood before anybody moved in this step. Men move one after the other: the keeper, the man in the way and the one at his shoulder are these for whoever strikes, or his place in the list would pick the corner. And from there to where he is now is the way a man with the ball has really gone */ readonly stood: Stand[];
  ball: Ball = { netStroke: 0, x: 0, y: F.BALL, z: 0, vx: 0, vy: 0, vz: 0, curl: 0, lift: 0, wob: 0, owner: null, last: null, lastTeam: 0, hot: 0, target: null, shot: null, air: 0 };
  /** referee, far side assistant, near side assistant */
  refs = [newOfficial(4, -8), newOfficial(12, -F.HZ - 1.1), newOfficial(-12, F.HZ + 1.1)]; /** the referee has his place beside a wall, see wallSpot */ refWaits = false;
  /** the last foul, for everybody who has something to say about it */ foul: { by: Pl; on: Pl; sev: number; t: number } | null = null; /** card that goes with it */ shown: 0 | 1 | 2 = 0;
  phase: Phase = 'intro'; phaseT = 0; time = 0; period = 1; score: [number, number] = [0, 0]; dir: [number, number] = [1, -1];
  /** what follows the break we are in */
  next: 'second' | 'extra' | 'extra2' | 'shootout' = 'second'; so: Shootout | null = null;
  /** who sits at this computer and whom they play */ readonly people: People; /** how the two sides line up */ readonly forms: readonly [Formation, Formation];
  /** the FIRTINA meter of both teams, 0..1; a full one turns the next shot into fire */
  meter: [number, number] = [0, 0]; /** what an attack has to do for it */ readonly spark = new Spark(this); /** what a full one is worth besides the shot */ readonly gust = new Gust(this); heat = [0, 0]; now = 0;
  /** the referee's raised hand: seconds left, -1 when nobody is wasting time */
  count = -1;
  /** completed passes in a row, per team */
  chain: [number, number] = [0, 0];
  set: SetPiece | null = null; /** the last ordinary one, see QUICK */ private quick: SetPiece | null = null; /** the time was up and nobody waits for this one: the final whistle comes instead */ private never: SetPiece | null = null;
  events: Ev[] = []; rng: Rng; cfg: Config; lastMinute = false; wet = 0;
  stats = { shots: [0, 0], /** shots that went in and shots a keeper has saved, nothing else: not the post, not a man in the way */ on: [0, 0], poss: [0, 0], fouls: [0, 0], saves: [0, 0],/** balls sent on purpose to one of his own, or into space with the pass button, and those of them that got there, see `settlePass` */ pass: [0, 0], passOk: [0, 0], offs: [0, 0], corners: [0, 0], /** offences a card was shown for; a second yellow and the red that comes with it are one */ cards: [0, 0], /** those of them that sent a man off, straight or by a second yellow */ reds: [0, 0] };
  tick = 0; aiHold = 0; pred: number[] = []; /** match time at which that path was worked out */ readAt = -9; press: [Pl | null, Pl | null] = [null, null]; cover: [Pl | null, Pl | null] = [null, null]; inter: [Pl | null, Pl | null] = [null, null]; interT: [number, number] = [9, 9];
  sinceKick = 9; /** match time at which boot, head, gloves, shin or post last sent the ball another way: nobody knew before where it goes now */ turnedAt = -9; /** and it was no kick: it has come off gloves, a leg or the post, and nobody meant it for anybody, not for his own side either */ stray = false; danger = 0; lastPassFrom: Pl | null = null; private firstKick: 0 | 1 = 0; private addT = -1; private over = 0;
  rules = new Rules(this); /** body to body */ clinch = new Shoulders(this); /** what a boot that has won the ball still does to the man */ private through = new Through(this); /** the second ball in front of goal, and the last boot on the line */ rescue = new Rescue(this); /** passes a person lets run on to somebody behind his man */ dummy = new Dummy(this); /** who runs where at a corner, and whom it is for */ corner = new Corner(this); /** a keeper who has gone up for the last one */ raid = new Raid(this); /** what is still played when the time is up */ private last = new LastAttack(this); inGoal = false; lastGoal = -1;
  /** taker against keeper at the mark, from the whistle until the ball has been dealt with */ pk: Duel | null = null;
  /** where each side likes to shoot and where its keeper likes to go: left, middle, right as the taker sees them */
  tend = { shot: [[0, 0, 0], [0, 0, 0]], dive: [[0, 0, 0], [0, 0, 0]] }; /** the last period played with a running clock */ private played = 1;
  /** the ball between two touches of the man who runs with it */
  dr: Carry = { u: 1, T: 0.3, h: 0, push: 0, side: 1, vy: 0 };
  /** his first touch has sent it into space and he is still on his way after it: nothing holds the ball meanwhile */
  opening: Opening | null = null; /** taken out of the air and not down yet, see cushion.ts */ soft: Soft | null = null; /** a person's last pass went into somebody's run: whose, and where the two should meet */ led: { to: Pl; x: number; z: number } | null = null;
  /** where the computer players are heading */
  plan = Array.from({ length: 22 }, () => ({ x: 0, z: 0, run: false })); /** jobs in the attacking shape */ slot: (Slot | null)[] = Array(22).fill(null); tilt = [1, 1];
  /** the side that has the ball and since when; the defender who guards the straight way to goal */ had = -1; wonAt = -9; sweep: [Pl | null, Pl | null] = [null, null];
  /** what the computer's side has learned about the attacks of a person, see pattern.ts */ habit: import('./pattern.ts').Habit = { seen: [0, 0], wing: -1, from: 0, at: -9, told: false, man: null, k: 0, x: 0, z: 0, on: false };

  /** Everybody plays as well as everybody else (STANDARD), on both sides and at every difficulty: that one is about what the computer decides, and when. `_strength` is what older tools still hand in for the two sides, nobody reads it */
  constructor(cfg: Config, _strength?: readonly [number, number]) {
    this.cfg = cfg; this.forms = cfg.formations ?? ['4-4-2', '4-4-2']; this.people = new People(this, cfg.seats); this.rng = new Rng(cfg.seed); const R = this.rng;
    for (const team of [0, 1] as const) lineup(this.forms[team]).forEach(({ role, post, fx, fz }, idx) => {
      const { speed, power } = idx ? FIELD : KEEPER;
      for (let n = role === 'DF' || role === 'MF' ? 3 : 2; n; n--) R.next();      // dice that used to make him another man in every match. Nobody reads them any more, but an old seed goes on where it always did
      this.ps.push({
        id: team * 11 + idx, team, idx, role, post, fx, fz, speed, skill: STANDARD, power, left: false,
        x: 0, z: 0, vx: 0, vz: 0, face: 0, ph: R.next(), wx: 0, wz: 0, run: false, state: 'move', t: 0, clip: '', clipRate: 1, lock: 0, kick: null, save: null, blow: null, cool: 0, think: R.next() * 0.2, tx: 0, tz: 0, aim: 0, trap: null, lookBall: true,
        yellow: 0, fouls: 0, off: false, leave: 0, react: 0, jx: 0, jz: 0, shuffle: false, slideHit: false, pressT: 0, ownT: 0, juke: 0, cut: 0, shield: 0, trick: 'spin', trickCd: 0, trickH: 0, trickF: 0, runT: 0, daze: 0, leap: 0, rub: newRub(), shove: 0, prey: null, hurt: 0, up: false,
      });
    });
    this.stood = this.ps.map(({ team, off, state, x, z }) => ({ team, off, state, x, z }));
    for (const c of this.people.all) c.man = this.ps[c.team * 11 + 9 + (c.mate?.seat === 0 ? 1 : 0)]; this.firstKick = R.chance(0.5) ? 0 : 1;      // the coin [8]
    const own = new Rng(~cfg.seed); for (const o of this.refs) o.ph = own.next();      // so the three do not walk in step. Dice of their own: those of the match must not notice
    this.placeKickoff(this.firstKick);
  }

  // ------------------------------------------------------------------ people
  /** the first person, and what everybody who knows only one asks about him: his man, his button and its bar, whom a pass would go to, his arrows, a high ball in front of goal */
  get me() { return this.people.all[0]; }
  get ctrl() { return this.me.man; } set ctrl(p) { this.people.give(this.me, p); }
  get charging() { return this.me.charging; } set charging(k) { this.me.charging = k; }
  get charge() { return this.me.charge; } set charge(v) { this.me.charge = v; }
  get aimAt() { return this.me.aimAt; } set aimAt(p) { this.me.aimAt = p; }
  get cue() { return this.me.cue; } set cue(v) { this.me.cue = v; } get lastAim() { return this.me.lastAim; }
  /** the person who plays this man, null = the computer */
  who(p: Pl | null) { return this.people.who(p); }
  /** somebody plays for this side: his team-mates are at his service, whatever the difficulty does to the others it does not do to them */
  manned(t: number) { return this.people.of(t).length > 0; }
  /** nobody plays for this side, all of it is the computer's. In a match without people that goes for both of them, and neither has anything the other one has not */
  cpu(t: number) { return !this.manned(t); }
  /** the computer's side, and there are people on the other one: the side the difficulty is about */
  rival(t: number) { return this.cfg.human && this.cpu(t); }

  emit(e: Ev) {
    this.events.push(e); this.spark.hear(e); this.gust.hear(e); const [r, far, near] = this.refs, b = this.ball, as = b.z < 0 ? far : near; if (e.e === 'kick' || e.e === 'touch' || e.e === 'save' || e.e === 'block' || e.e === 'post') { this.turnedAt = this.now; this.stray = e.e !== 'kick' && !b.owner; }
    if (e.e === 'advantage') signal(r, 'ref_advantage'); else if (e.e === 'playon') { if (!r.clip) signal(r, 'ref_playon'); } else if (e.e === 'count') { if (e.n > 0 && r.clip !== 'ref_count') signal(r, 'ref_count'); } else if (e.e === 'offside') signal(this.refs[this.dir[e.team] > 0 ? 1 : 2], 'flag_offside'); else if (e.e === 'goal') signal(r, 'ref_direct', this.dir[1 - e.team] > 0 ? Math.PI / 2 : -Math.PI / 2);
    else if (e.e === 'set') {
      const h = this.dir[e.team] > 0 ? Math.PI / 2 : -Math.PI / 2; if (e.kind === 'throwin') signal(as, as === far ? (this.dir[e.team] > 0 ? 'flag_throw' : 'flag_throw_M') : this.dir[e.team] > 0 ? 'flag_throw_M' : 'flag_throw'); else if (e.kind === 'corner') { signal(r, 'ref_corner', Math.atan2(this.set!.x - r.x, this.set!.z - r.z)); signal(as, 'flag_corner'); } else if (e.kind === 'goalkick') { signal(r, 'ref_direct', h + Math.PI); signal(as, 'flag_goalkick'); }
      else if (e.kind === 'penalty') signal(r, 'ref_penalty', Math.atan2(this.set!.x - r.x, this.set!.z - r.z)); else if (e.kind === 'freekick') signal(r, this.set!.indirect ? 'ref_indirect' : 'ref_direct', h);
    }
  }
  /** 0 on KOLAY, 1 on ZOR: only ever helps the computer against a human */
  get hard() { return this.cfg.human ? clamp01((this.cfg.difficulty - 0.45) / 0.5) : 0.5; }
  /** KOLAY only: 1 = a patient rival and keen team-mates for somebody still looking for the buttons, a little less in the easy cup final (0.55). 0 from 0.61 up, so ORTA, whose first cup round is 0.62, and ZOR never feel it */
  get ease() { return this.cfg.human ? clamp01((0.61 - this.cfg.difficulty) / 0.07) : 0; }
  /** how much time the computer leaves a man on the ball before it goes in for him: 1 on KOLAY, 0.7 on ORTA, 0.05 on ZOR, no step in between. It is what the rivals do with their legs, not the legs themselves */
  get room() { return this.cfg.human ? smooth(1, 0.62, this.cfg.difficulty) : 0; }
  /** how much his own side does for the man at the keyboard: 1 on KOLAY, 0.8 on ORTA, half of it on ZOR. Somebody goes to the ball when he is not in its way, comes short when he is pressed, and his run at the man on the ball leads to where that one will be */
  get aid() { return this.cfg.human ? lerp(0.45, 1, this.room) : 0; }
  /** how carefully the computer attacks: on ORTA it keeps one man more at home, looks up before it runs and does not force the killer ball. On KOLAY it need not, its legs are slow enough */
  get care() { return this.room * (1 - this.ease); }
  /** the share of a full sprint in his legs: on KOLAY the computer's field players run but do not fly. What they plan (eta) and what they do (move) both ask here */
  legs(p: Pl) { return p.idx && this.cpu(p.team) ? 1 - 0.14 * this.ease : 1; }
  /** how the computer plays at this moment. Asked for a side, and the same for either: no club has a way of its own. When there are several, both sides go on to the next one together, by the clock */
  sty(_side: number): Style { const w = this.cfg.style; return !w ? NEUTRAL : 'press' in w ? w : w[((this.cfg.seed >>> 0) + Math.floor(this.minute / SPELL)) % w.length] ?? NEUTRAL; }
  addMeter(t: 0 | 1, v: number) {
    if (this.meter[t] >= 1 || this.phase === 'half' || this.phase === 'full' || this.so) return; const k = 0.42 * (this.lastMinute || this.period > 2 ? 1.8 : 1) * (this.rival(t) ? lerp(0.55, 0.95, this.cfg.difficulty) : 1);
    this.meter[t] = Math.min(1, this.meter[t] + v * k); if (this.meter[t] >= 1) this.emit({ e: 'ready', team: t });
  }
  mates(t: number) { const M: Pl[] = []; for (const p of this.ps) if (p.team === t && !p.off) M.push(p); return M; }
  gk(t: number) { return this.ps[t * 11]; }
  goalX(t: number) { return this.dir[t] * F.HX; }
  setPhase(p: Phase) { this.phase = p; this.phaseT = 0; if (p === 'goal' || p === 'half' || p === 'full') this.last.reset(p !== 'goal' || !this.late); this.emit({ e: 'phase', p }); }
  setCount(n: number) { if (n !== this.count) { this.count = n; this.emit({ e: 'count', n }); if (n < 0 && this.refs[0].clip === 'ref_count') this.refs[0].clip = ''; } }
  /** real seconds of the period being played */
  get len() { return this.period > 2 ? this.cfg.half * 0.36 : this.cfg.half; }
  get minute() { const P = Math.min(this.period, 4) - 1, base = [0, 45, 90, 105][P], n = P < 2 ? 45 : 15; return this.period > 4 ? this.cap : base + (this.time / this.len) * n; }
  /** last regular minute of this period; during the shoot-out the clock stands where the match ended: 90, or 120 after extra time */
  get cap() { return [45, 90, 105, 120][(this.period > 4 ? this.played : this.period) - 1]; }
  /** the added time is over as well: from now on it only goes on for what lastattack.ts lets them play */
  private get late() { return this.addT >= 0 && this.time >= this.len + this.addT; }
  /** seconds of play until then, Infinity as long as the board with the added time is not up */
  get left() { return this.addT < 0 ? Infinity : this.len + this.addT - this.time; }
  /** the side whose last attack is being played, with the time up, the match about to end and no more than a goal between them; -1 = there is none */
  get lastAttack(): Side | -1 { return this.last.close ? this.last.side : -1; }

  // ------------------------------------------------------------------ restarts
  resetPl(p: Pl) { p.state = 'move'; p.t = 0; p.clip = ''; p.clipRate = 1; p.lock = 0; p.kick = null; p.save = null; p.blow = null; p.trap = null; p.cool = 0; p.vx = p.vz = 0; p.wx = p.wz = 0; p.shuffle = false; p.runT = p.daze = p.trickCd = p.cut = p.leap = p.shove = p.hurt = 0; Object.assign(p.rub, newRub()); p.prey = null; }
  resetTo(p: Pl) { this.resetPl(p); }
  placeKickoff(team: 0 | 1) {
    for (const p of this.ps) {
      if (p.off) { p.leave = 0; continue; } this.resetPl(p);
      const d = this.dir[p.team]; let fx = Math.min(p.fx, -0.03) * 0.92, fz = p.fz * 0.86;
      if (p.post === 'st') { fx = p.team === team ? -0.012 : -0.215; fz = p.team === team ? (p.idx === 9 ? -0.03 : 0.10) : p.fz * 1.1; }
      p.x = fx * F.HX * d; p.z = fz * F.HZ * d; p.face = d > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    const taker = this.mates(team).find((p) => p.idx === 9) ?? this.mates(team).at(-1)!; taker.x = -0.55 * this.dir[team]; taker.z = 0; this.apart(0, 0, LAW.AWAY + 0.3, 1 - team);
    this.putBall(0, 0); this.ball.lastTeam = team; this.rules.off = null; this.rules.noHands = -1; this.rules.second = null; this.rules.adv = null; this.inGoal = false; this.pk = null;
    this.set = { kind: 'kickoff', team, x: 0, z: 0, taker, ready: true, why: '', indirect: false, t: 0 };
    if (!this.cfg.human) this.me.man = this.ps[9]; for (const t of [0, 1] as const) this.people.deal(t, t === team ? taker : this.nearest(t, 0, 0, 1), 0, 0); Object.assign(this.refs[0], { x: -6 * this.dir[team], z: -7, clip: '' }); this.refs[1].x = 0.5; this.refs[2].x = -0.5;
  }
  /** opponents keep their distance [8, 13, 15, 17]; a wall has its place already */
  private apart(x: number, z: number, r: number, team: number, wall: Pl[] = []) { for (const p of this.mates(team)) { if (p.idx === 0 || wall.includes(p)) continue; const dx = p.x - x, dz = p.z - z, l = hypot(dx, dz); if (l >= r) continue; const k = (r + 0.05) / Math.max(l, 0.1); p.x = x + (l > 0.1 ? dx : -this.dir[1 - team]) * k; p.z = z + dz * k; if (Math.abs(p.z) > F.HZ - 0.5) { p.z = Math.sign(p.z) * (F.HZ - 0.5); p.x = x + (this.set?.kind === 'throwin' && dx ? Math.sign(dx) /* no cut covers him there: he stays on his side of the ball */ : -this.dir[team]) * Math.sqrt(Math.max(0, r * r - Math.pow(p.z - z, 2))); } p.x = clamp(p.x, -F.HX + 0.4, F.HX - 0.4); } }
  putBall(x: number, z: number) { this.passBy = null; Object.assign(this.ball, { netStroke: 0, x, y: F.BALL, z, vx: 0, vy: 0, vz: 0, curl: 0, lift: 0, wob: 0, owner: null, hot: 0, target: null, shot: null, air: 0 }); }

  /** Nobody has to be given time for this one. Asked at the whistle, with the cards still in the referee's pocket. Not in the last minute, not after a near miss or a penalty (`sighs`) or a goal that does not count, and not when an advantage came to nothing: that foul was a while ago */
  private plain(kind: SetKind, team: 0 | 1, x: number, z: number, why: Why, sighs: boolean): boolean {
    if (this.lastMinute || this.rules.cards.length) return false; if (kind === 'goalkick') return !sighs && !inNet(this.ball);
    return kind === 'freekick' && hypot(this.goalX(team) - x, z) >= QUICK.FAR && (why !== 'foul' || (this.foul?.t === this.now && this.foul.sev < QUICK.LIGHT));
  }
  /** the ball is dead: who restarts, where and why */
  dead(kind: SetKind, team: 0 | 1, x: number, z: number, why: Why = '') {
    if (this.phase !== 'play' || this.so) return; const { late } = this, never = late && !this.last.waits(kind, team, x, z); if (late) this.over = 0; const b = this.ball, R = this.rules, close =!!b.shot && Math.abs(b.z) < F.GW + 2.2 && b.y < F.GH + 1.6, plain = this.plain(kind, team, x, z, why, close || !!b.shot?.pen);
    if (b.shot && kind === 'goalkick') this.emit({ e: 'miss', by: b.shot.by, close, pen: b.shot.pen });
    b.shot = null; b.owner = null; b.target = null; this.people.clear(); this.setCount(-1); R.adv = null; R.off = null; R.second = null; R.noHands = -1; R.indirect = false; this.chain = [0, 0]; this.lastPassFrom = null;
    const indirect = kind === 'freekick' && (why === 'offside' || why === 'backpass' || why === 'second' || why === 'danger'), gx = this.goalX(team), d = this.dir[team];
    // an indirect kick inside the goal area goes back to its line, the defenders' own may be taken from anywhere in it [13]
    if (kind === 'freekick' && Math.abs(gx - x) < F.SIXX && Math.abs(z) < F.SIXZ) x = gx - d * F.SIXX;
    let taker = this.gk(team);
    if (kind !== 'goalkick' && !(kind === 'drop' && Math.abs(x + gx) < F.BOXX && Math.abs(z) < F.BOXZ)) {
      let bd = 1e9; for (const p of this.mates(team)) { if (!p.idx) continue; let q = hypot(p.x - x, p.z - z); if (kind === 'penalty' || (kind === 'freekick' && !indirect && Math.abs(x - gx) < 30)) q = p.post === 'st' ? 0 : p.role === 'DF' ? 20 : 5; if (kind === 'corner') q = winger(p) ? q * 0.2 : q + 40; if (p.state === 'down') q += 30; if (q < bd) { bd = q; taker = p; } }
    }
    R.lost += { kickoff: 0, throwin: 5, corner: 12, goalkick: 10, freekick: 14, penalty: 45, drop: 12 }[kind]; if (kind === 'corner') this.stats.corners[team]++; if (why === 'offside') this.stats.offs[1 - team]++;
    this.set = { kind, team, x, z, taker, ready: false, why, indirect, t: 0 }; this.quick = plain ? this.set : null; this.never = never ? this.set : null; this.setPhase('dead'); if (!never) { if (why || kind === 'penalty') this.emit({ e: 'whistle', n: 1 }); this.emit({ e: 'set', kind, team, why }); } R.show();
    if (taker.off) this.set.taker = this.nearest(team, x, z, 1);
  }
  /** The ball is out for an ordinary goal kick, and there is nothing left to see: on to the blink. As long as somebody lies there or is still in a movement it waits as ever */
  private hurry(s: SetPiece) { if (s === this.quick && s.kind === 'goalkick' && this.phaseT > QUICK.OUT && this.phaseT < QUICK.BLINK && this.ps.every((p) => p.off || p.state === 'move')) this.phaseT = QUICK.BLINK; }
  /** everybody finds his place; all but the throw-in are covered by a blink of the camera */
  private beginSet() {
    const s = this.set!, d = this.dir[s.team], t = s.taker, gx = this.goalX(s.team), foe = 1 - s.team, foes = this.mates(foe), own = this.mates(s.team), sg = Math.sign(s.z) || 1, dg = hypot(gx - s.x, s.z);
    this.putBall(s.x, s.z); this.ball.lastTeam = s.team; for (const p of this.ps) if (s.kind !== 'throwin' || p === t || (p.state !== 'move' && p.state !== 'down')) this.resetPl(p);
    if (s.kind === 'corner') {
      this.corner.begin(); this.apart(s.x, s.z, LAW.AWAY, foe);
    } else if (s.kind === 'penalty') { // outside the area, behind the mark, 9.15 m away [14]
      for (const p of [...own, ...foes]) { if (p === t) continue; if (!p.idx) { p.x = p.team === s.team ? -gx * 0.94 : gx - d * 0.12; p.z = 0; continue; } const k = p.idx - 1 + (p.team === s.team ? 0 : 0.5), sd = k < 5 ? -1 : 1, j = k < 5 ? k : k - 5; p.x = gx - d * (17 + (p.idx % 3) * 1.2); p.z = sd * (7.4 + j * 2.7); }
    } else if (s.kind !== 'throwin') {
      for (const p of this.ps) { if (p === t || p.off) continue; const a = this.anchor(p, s.x, s.z, p.team === s.team); p.x = a[0]; p.z = a[1]; }
      if (s.kind === 'freekick' && dg < RANGE) {
        const wall = build(this, s, foes); own.filter((p) => p !== t && p.idx >= 5).forEach((p, i) => { p.x = gx - d * (9.5 + i * 2.2); p.z = (i % 2 ? 1 : -1) * (4.4 + i * 1.6); for (const w of wall) { const q = hypot(p.x - w.x, p.z - w.z); if (q < LAW.WALL + 0.2) p.z += Math.sign(p.z || 1) * (1.4 - q); } });
        if (s.indirect) { const m = own.find((p) => p !== t && p.idx >= 5); if (m) { m.x = s.x - d * 2.2; m.z = s.z + (s.z > 0 ? -2.6 : 2.6); } }
      }
      const area = s.kind === 'goalkick' || (Math.abs(s.x + gx) < F.BOXX && Math.abs(s.z) < F.BOXZ); this.apart(s.x, s.z, s.kind === 'drop' ? LAW.DROP : LAW.AWAY, foe, s.wall?.men); if (s.kind === 'drop') this.apart(s.x, s.z, LAW.DROP, s.team); if (area) for (const p of foes) if (Math.abs(p.x + gx) < F.BOXX + 0.6 && Math.abs(p.z) < F.BOXZ + 0.6 && p.idx) p.x = -gx + d * (F.BOXX + 1);
    } else this.apart(s.x, s.z, LAW.THROW + 0.4, foe);
    if (s.kind !== 'throwin') for (const p of this.ps) { p.face = Math.atan2(s.x - p.x, s.z - p.z); if (p !== t && p.team === s.team && s.kind !== 'penalty' && (p.x - gx) * d < 0 && this.rules.beyond(p) && s.kind !== 'corner' && s.kind !== 'goalkick') p.x = d * (Math.max(this.rules.line(p.team), 0) - 0.4); }
    if (s.wall) { const w = s.wall, tx = Math.cos(w.a), tz = -Math.sin(w.a), half = (w.n - 1) * 0.3 + LAW.WALL + 0.35; let i = 0; for (const p of own) { if (p === t || !p.idx) continue; const al = (p.x - w.x) * tx + (p.z - w.z) * tz, ac = Math.abs((p.x - w.x) * Math.sin(w.a) + (p.z - w.z) * Math.cos(w.a)); if (ac > 1.6 || Math.abs(al) > half) continue; const sd = i++ % 2 ? -1 : 1, e = sd * (half + Math.floor((i - 1) / 2) * 1.1); p.x = w.x + tx * e; p.z = w.z + tz * e; if (this.rules.beyond(p)) p.x = d * (Math.max(this.rules.line(p.team), 0) - 0.3); p.face = Math.atan2(gx - p.x, -p.z); } part(this, s); }
    const aim =s.kind === 'throwin' ? [0, -sg] : s.kind === 'corner' ? [gx - 8 * d - s.x, -s.z] : s.kind === 'goalkick' || (s.kind === 'freekick' && dg > 45) ? [d, 0] : [gx - s.x, -s.z], l = hypot(aim[0], aim[1]) || 1, back = s.kind === 'penalty' ? 3.0 : s.kind === 'freekick' ? 2.5 : s.kind === 'goalkick' ? 2.6 : s.kind === 'drop' ? 1.2 : 1.7;
    if (s.kind === 'throwin') { t.x = s.x; t.z = s.z + sg * 0.32; t.vx = t.vz = 0; t.face = Math.atan2(0, -sg); this.setState(t, 'throw', 'throwin'); t.clipRate = 0; }
    else { const beside = back * (t.left ? -0.35 : 0.35) /* he runs up from the side of his other foot */; t.x = s.x - (aim[0] / l) * back + (aim[1] / l) * beside; t.z = s.z - (aim[1] / l) * back - (aim[0] / l) * beside; t.face = Math.atan2(s.x - t.x, s.z - t.z); t.vx = t.vz = 0; }
    if (s.kind === 'freekick') spread(this, s);
    if (s.kind === 'drop') { const r = this.refs[0], a = Math.atan2(t.x - s.x, t.z - s.z); this.ball.y = 1.02; r.x = s.x - Math.sin(a) * 0.72 + Math.cos(a) * -0.2; r.z = s.z - Math.cos(a) * 0.72 - Math.sin(a) * -0.2; r.vx = r.vz = 0; signal(r, 'ref_drop', a); }
    else if (s.kind === 'penalty') Object.assign(this.refs[0], refSpot(d), { vx: 0, vz: 0, clip: '' }); else if (s.wall) { Object.assign(this.refs[0], wallSpot(this, s), { vx: 0, vz: 0, clip: '' }); this.refWaits = true; }
    for (const p of this.ps) if (p.off && p.leave) { p.leave = Math.max(p.leave, 2.6); const lim = F.HZ - 1; if (s.kind !== 'throwin' && Math.abs(p.z) < lim) p.z = (Math.sign(p.z) || 1) * lim; }
    s.ready = true; s.t = 0; this.aiHold = s.kind === 'penalty' ? 1.7 : s.kind === 'throwin' ? 0.55 + this.rng.next() * 0.5 : (0.9 + this.rng.next() * 0.5) * (s === this.quick ? QUICK.LOOKS : 1); this.pk = null; if (s.kind === 'penalty') { this.people.clear(); duelOn(this, t); }
    for (const u of [0, 1] as const) { // whoever waits for the kick stands where it comes down
      const ours = u === s.team, [x, z, near] = ours && s.kind === 'corner' ? [gx - d * 8, 0, 14] : ours && s.kind === 'goalkick' ? [s.x + d * 18, s.z, 22] : [s.x, s.z, 22]; this.people.deal(u, ours ? t : s.kind === 'penalty' ? this.gk(u) : this.nearest(u, s.x, s.z, 1), x, z, near);
    }
    this.setPhase('setpiece'); if (s.kind === 'penalty' || s.kind === 'freekick') this.emit({ e: 'whistle', n: 1 });
  }
  /** nobody may sleep on a restart: the last five seconds are counted, then the other side gets it [15, 16] */
  private waiting(dt: number) {
    const s = this.set; if (!s?.ready || this.so) return; s.t += dt; if (s.kind === 'drop') { if (s.t > 0.95) { this.setPhase('play'); this.set = null; const b = this.ball; b.y = 1.02; b.vy = 0; b.target = s.taker; b.lastTeam = s.team; } return; }
    if (s.taker.kick) { this.setCount(-1); return; } const left = (s.kind === 'throwin' || s.kind === 'goalkick' ? 6 : 99) + LAW.COUNT - s.t; this.setCount(left < LAW.COUNT ? Math.max(0, Math.ceil(left)) : -1);
    if (left > 0) return; const o = (1 - s.team) as 0 | 1; this.emit({ e: 'infringe', p: s.taker, why: 'delay' }); if (s.taker.state === 'throw') this.setState(s.taker, 'move', ''); this.phase = 'play';
    if (s.kind === 'throwin') this.dead('throwin', o, s.x, s.z, 'delay'); else this.dead('corner', o, this.goalX(o) - this.dir[o] * 0.35, (Math.sign(s.z) || 1) * (F.HZ - 0.35), 'delay');
  }

  // ------------------------------------------------------------------ helpers
  /** `by` = not one whom somebody else but him plays */
  nearest(team: number, x: number, z: number, minIdx = 0, by: Control | null = null) { let b = this.mates(team)[1], bd = 1e9; for (const p of this.mates(team)) { if (p.idx < minIdx || (by?.mate && by.mate.man === p)) continue; const d = hypot(p.x - x, p.z - z) + (p.state === 'down' ? 12 : 0); if (d < bd) { bd = d; b = p; } } return b; }
  /** 0 blocked .. 1 clean */
  lane(x0: number, z0: number, x1: number, z1: number, foe: number, men: readonly Stand[] = this.ps) {
    const dx = x1 - x0, dz = z1 - z0, L2 = dx * dx + dz * dz || 1; let m = 1;
    for (const p of men) { if (p.team !== foe || p.off || p.state === 'down') continue; const t = ((p.x - x0) * dx + (p.z - z0) * dz) / L2; if (t < 0.04 || t > 1.05) continue; const d = hypot(p.x - x0 - dx * t, p.z - z0 - dz * t), r = 0.9 + t * Math.sqrt(L2) * 0.09; m = Math.min(m, smooth(r * 0.35, r * 1.6, d)); }
    return m;
  }
  space(x: number, z: number, foe: number, men: readonly Stand[] = this.ps) { let m = 99, in2 = 1e4 /* only who may be nearer than the nearest so far gets a root */; for (const p of men) if (p.team === foe && !p.off && p.state !== 'down') { const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz > in2) continue; m = Math.min(m, hypot(dx, dz)); in2 = m * m * (1 + 1e-9); } return m; }
  /** seconds a player needs to get a foot to a point, from the way he is moving now */
  eta(p: Pl, x: number, z: number, near = 0.5) {
    const dx = x - p.x, dz = z - p.z, D = hypot(dx, dz), d = D - near; if (d <= 0) return p.state === 'move' ? 0 : 0.3; const top = 8.3 * p.speed * this.legs(p), v = (p.vx * dx + p.vz * dz) / D, A = 14, tA = Math.max(0, top - v) / A, dA = v * tA + 0.5 * A * tA * tA;
    return (d <= dA ? (Math.sqrt(v * v + 2 * A * d) - v) / A : tA + (d - dA) / top) + Math.abs(p.vx * dz - p.vz * dx) / D * 0.02 + (p.state === 'move' ? 0 : p.state === 'kick' ? 0.15 : 0.8);
  }
  /** True: even flat out all the way he is not there in T seconds, so `eta` says more than that. False: ask it. For whoever only wants to know who is in time, and most are not: it takes neither a root nor a division */
  tooFar(p: Pl, x: number, z: number, T: number, near = 0.5) { const dx = x - p.x, dz = z - p.z, r = T * 8.3 * p.speed + near + 1e-6; return r < 0 || dx * dx + dz * dz > r * r; }
  /** seconds until the first man of side t is at a point, nobody who lies on the grass; 9 = none of them for a long time */
  soonest(t: number, x: number, z: number, near: number) { let T = 9; for (const p of this.ps) if (p.team === t && !p.off && p.state !== 'down' && !this.tooFar(p, x, z, T, near)) T = Math.min(T, this.eta(p, x, z, near)); return T; }
  /** the ball's path three seconds ahead, in tenths. As long as nobody has read it yet (`read` in ai.ts) the ball is where it is */
  predAt(i: number): [number, number, number] { if (!this.pred.length) { const { x, y, z } = this.ball; return [x, y, z]; } const k = Math.min(i, this.pred.length / 3 - 1) * 3; return [this.pred[k], this.pred[k + 1], this.pred[k + 2]]; }
  /** seconds until he can play the loose ball */
  etaBall(p: Pl) { const P = this.pred, last = P.length / 3 - 1; for (let i = 0; i < 28; i++) { const k = Math.min(i, last) * 3, T = i * 0.1 + 0.02; if (P[k + 1] < 1.95 && !this.tooFar(p, P[k], P[k + 2], T) && this.eta(p, P[k], P[k + 2]) <= T) return i * 0.1; } return 9; }
  /** where the ball will cross the plane x = X, null if it never gets there */
  reach(X: number) {
    const b = this.ball; if ((X - b.x) * b.vx <= 0) return null; const q = this.ghost();
    for (let i = 1; i <= 110; i++) { const x0 = q.x, y0 = q.y, z0 = q.z; this.fly(q, 1 / 60, false); if ((q.x - X) * (x0 - X) <= 0) { const u = (X - x0) / (q.x - x0 || 1); return { t: (i - 1 + u) / 60, x: X, y: lerp(y0, q.y, u), z: lerp(z0, q.z, u) }; } }
    return null;
  }
  /** where the formation wants a player for a given ball position */
  anchor(p: Pl, bx: number, bz: number, att: boolean): [number, number] {
    const d = this.dir[p.team]; if (p.role === 'GK') return [-d * (F.HX - 2.2), clamp(bz * 0.12, -2, 2)];
    const [x, z] = home(p, (bx * d) / F.HX, (bz * d) / F.HZ, att); return [x * F.HX * d, z * F.HZ * d];
  }

  // ------------------------------------------------------------------ passing geometry
  fric() { return lerp(3.2, 2.4, this.wet); }
  /** launch speed and travel time of a ground pass that still has `arrive` m/s when it gets there; struck no harder than `most`, further away it has less left */
  ground(x: number, z: number, tx: number, tz: number, arrive = 11, most: number = PASS.HARD) { const d = hypot(tx - x, tz - z), v = Math.sqrt(arrive * arrive + 2 * this.fric() * d); return v > most ? { v: most, t: d / ((most + this.rolls(most, d)) / 2) } : { v, t: d / ((v + arrive) / 2) }; }
  /** pace a ball on the turf has left after d metres */
  private rolls(v: number, d: number) { return Math.sqrt(Math.max(0, v * v - 2 * this.fric() * d)); }
  /** A ball lifted over D metres in T seconds, that leaves the boot no faster than `most`. If that is not enough it is struck higher and hangs longer, up to `hang` seconds, and if that is not enough either
   *  it comes down short of there and runs on. t = seconds in the air, d = metres to where it lands, by = when it gets to D, v = pace it runs on with */
  carry(D: number, T: number, most: number, hang: number = PASS.HANG) {
    const c = AIR * 1.05 /* it flies a bow, not a line */, way = (Math.exp(c * D) - 1) / c /* as far as it would get without the air */; if (way <= most * T) return { t: T, d: D, by: T, v: 0 };
    const t = Math.min(way / most, Math.max(T, hang)), d = Math.min(D, Math.log(1 + c * most * t) / c), v = most * Math.exp(-c * d) * 0.85, s = D - d; return { t, d, by: t + (2 * s) / (v + this.rolls(v, s)), v };
  }
  /** a cross in open play over D metres, a person's and the computer's: `low` = flat and hard, as long as his boot has the pace for it */
  crossing(D: number, low: boolean) { return this.carry(D, (0.74 + D * 0.021) * (low ? 0.72 : 1), CROSS.MOST, CROSS.HANG); }
  /** Over the leg in the lane: to him, `T` seconds in the air or as long as the boot needs for it, or down in front of him and on to his feet. A route says where it is meant to be met and how long it should hang; what the boot makes of that is `carry` */
  chip(q: Pl, T: number, react: number, most: number): Route {
    const b = this.ball, foe = 1 - q.team, aim = (t: number) => { const dx = q.x - b.x, dz = q.z - b.z, l = hypot(dx, dz) || 1; return [clamp(q.x + q.vx * t * 0.7 + (dx / l) * 0.6, -F.HX + 1, F.HX - 1), clamp(q.z + q.vz * t * 0.7 + (dz / l) * 0.6, -F.HZ + 1, F.HZ - 1)]; };
    let [X, Z] = aim(T); const c = this.carry(hypot(X - b.x, Z - b.z), T, most); if (c.by > T) [X, Z] = aim(c.by); const k = Math.min(1, c.d / (hypot(X - b.x, Z - b.z) || 1)), short = c.by > c.t, x = short ? lerp(b.x, X, k) : X, z = short ? lerp(b.z, Z, k) : Z;
    let m = 2; for (const f of this.ps) if (f.team === foe && !f.off && f.state !== 'down') m = Math.min(m, this.eta(f, x, z, 0.6) + react - c.t * 0.92); if (short) m = Math.min(m, this.cut(x, z, X, Z, c.v, foe, react - c.t)); return { x: X, z: Z, t: T, v: 0, air: true, m: m - Math.max(0, this.eta(q, X, Z, 0.8) - c.by) };
  }
  /** seconds in hand before the quickest opponent cuts out a ground pass; `react` = how long they sleep */
  cut(x0: number, z0: number, x1: number, z1: number, v: number, foe: number, react = 0.2) {
    const D = hypot(x1 - x0, z1 - z0) || 1, a = this.fric(), n = clamp(Math.ceil(D / 2.2), 4, 11); let m = 2;
    for (let i = 1; i <= n; i++) { const f = i / n, s = D * f; WAY.x[i] = lerp(x0, x1, f); WAY.z[i] = lerp(z0, z1, f); WAY.t[i] = (v - Math.sqrt(Math.max(1, v * v - 2 * a * s))) / a; }      // the ball rolls the same way for all of them
    for (const q of this.ps) { if (q.team !== foe || q.off || q.state === 'down') continue; if (hypot(q.x - (x0 + x1) / 2, q.z - (z0 + z1) / 2) > D / 2 + 14) continue; for (let i = 1; i <= n; i++) { const x = WAY.x[i], z = WAY.z[i], t = WAY.t[i], late = i > 1 ? react : react * 0.5; if (this.tooFar(q, x, z, m - late + t, 0.62)) continue; const need = this.eta(q, x, z, 0.62) + late - t; if (need < m) { m = need; if (m < -0.6) return m; } } }
    return m;
  }
  /** the best way to a team-mate: to his feet, a little beside them, away from his marker - or over the leg in the lane. `most` = as hard as it is struck */
  route(p: Pl, q: Pl, wide = true, react = 0.2, arrive = 11, most: number = PASS.HARD): Route {
    const b = this.ball, foe = 1 - p.team, dx = q.x - b.x, dz = q.z - b.z, D0 = hypot(dx, dz) || 1, ux = dx / D0, uz = dz / D0; let best: Route = { x: q.x, z: q.z, t: 1, v: 14, air: false, m: -9 }, bs = -1e9;
    for (const [al, la] of wide ? [[0, 0], [-1.4, 0], [0, 1.7], [0, -1.7], [1.8, 1.2], [1.8, -1.2], [2.6, 0]] : [[0, 0]]) {
      let T = D0 / 14, x = 0, z = 0, g = { v: 14, t: T }; for (let i = 0; i < 3; i++) { x = clamp(q.x + q.vx * T * 0.62 + ux * al - uz * la, -F.HX + 1, F.HX - 1); z = clamp(q.z + q.vz * T * 0.62 + uz * al + ux * la, -F.HZ + 0.8, F.HZ - 0.8); g = this.ground(b.x, b.z, x, z, arrive, most); T = g.t; }
      const m = this.cut(b.x, b.z, x, z, g.v, foe, react), late = Math.max(0, this.eta(q, x, z, 0.7) - T), s = Math.min(m, 0.55) - late * 1.6 - (Math.abs(al) + Math.abs(la)) * 0.05; if (s > bs) { bs = s; best = { x, z, t: T, v: g.v, air: false, m: m - late }; }
    }
    if (wide && best.m < 0.06 && D0 > 7) { const c = this.chip(q, 0.62 + D0 * 0.026, react, most); if (c.m > best.m + 0.05) best = c; }      // the ground is closed: chip it
    return best;
  }

  // ------------------------------------------------------------------ main step
  /** `input` = what the first person does, or one for every person in the order of the seats */
  step(dt: number, input: Input | readonly Input[]) {
    this.phaseT += dt; this.tick++; this.sinceKick += dt; this.now += dt; for (const t of [0, 1]) this.heat[t] = Math.max(0, this.heat[t] - dt * FEINT.COOL);
    const b = this.ball;
    if (this.phase === 'play') {
      if (this.set && b.owner !== this.set.taker) this.set = null; if (b.owner) { if (!this.so) this.stats.poss[b.owner.team] += dt; b.owner.ownT += dt; }
      if (!this.so) { this.time += dt; if (!this.lastMinute && (this.period === 2 || this.period === 4) && this.minute >= this.cap - 2) { this.lastMinute = true; this.emit({ e: 'lastminute' }); } this.clock(dt); this.rules.step(dt); }
    } else if (this.never && this.set === this.never) { if (this.phase === 'goal' /* it has been celebrated long enough */ || this.phaseT > LAST.BEAT) { this.set = this.never = null; this.finish(); } }
    else if (this.phase === 'dead') { const s = this.set!, t = s.taker; this.hurry(s); if (s.kind === 'throwin' ? (this.phaseT > 0.55 && hypot(t.x - s.x, t.z - s.z - (Math.sign(s.z) || 1) * 0.32) < 0.32) || this.phaseT > 2.8 : this.phaseT > 1.35) this.beginSet(); }
    else if (this.phase === 'kickoff') { if (this.phaseT > 0.4 && this.set) this.set.ready = true; }
    else if (this.phase === 'setpiece') this.waiting(dt);
    if (this.so) soStep(this, dt);
    const woke = this.rescue.wakes(); if (woke || this.tick % 5 === 0 || this.sinceKick < dt * 1.5) { read(this); this.readAt = this.now; this.rescue.read(); }
    this.corner.step(); this.raid.step(); think(this); if (this.thrower) roundThrower(this, this.thrower); if (this.cfg.human) this.hands(dt, input); if (this.thrower) sprintPast(this, this.thrower); this.rescue.step(); this.dummy.step(); if (this.phase === 'play') { follow(this); waitFor(this); attack(this); } if (this.pk) duel(this, dt); this.clinch.guide(dt); const first = contest(this, dt); this.clinch.settle(dt);
    for (let i = 0; i < this.ps.length; i++) { const p = this.ps[i], s = this.stood[i]; s.off = p.off; s.state = p.state; s.x = p.x; s.z = p.z; } if (first) this.move(first, dt);
    for (const p of this.ps) if (p === first) continue; else if (!p.off) this.move(p, dt); else if (p.leave) this.walkOff(p, dt);
    for (const t of [0, 1]) aftermath(this, this.gk(t), dt);
    this.clinch.step(dt); this.through.step(dt); this.collide(dt); this.moveBall(dt); if (this.phase === 'play') this.aerials(); this.traps(dt); if (this.passBy && (b.owner || b.last !== this.passBy)) this.settlePass(b.owner); this.spark.step(); this.gust.step();
    for (const h of this.people.all) { const c = h.man; h.cue = -1; if (this.cfg.human && this.phase === 'play' && !b.owner && b.target === c && b.y > 0.7 && hypot(this.goalX(c.team) - c.x, c.z) < 19) { const v = hypot(b.vx, b.vz), D = hypot(b.x - c.x, b.z - c.z); if (v > 4 && D < 14) h.cue = Math.max(0, D - 0.6) / v; } }
    officials(this, dt); this.danger = smooth(0.35, 0.95, Math.abs(b.x) / F.HX) * (b.owner ? 1 : 0.8);
    if (this.cfg.human) for (const h of this.people.all) h.promise();      // everybody stands where the picture shows him: whom the change button gives in it
  }
  /** everybody's buttons. With two people it is each one's turn to be first: when both go for the ball in the same step, the seat must not decide */
  private hands(dt: number, input: Input | readonly Input[]) {
    const P = this.people.all, n = P.length, blind = this.blind; for (let i = 0; i < n; i++) { const c = P[n > 1 && this.tick & 1 ? n - 1 - i : i], I = 'mx' in input ? (c.seat ? IDLE : input) : input[c.seat] ?? IDLE; c.step(dt, blind ? { ...I, pass: IDLE.pass, through: IDLE.through, shoot: IDLE.shoot, lob: IDLE.lob } : I); this.dummy.hear(c, I.dummy.pressed, dt); }
  }
  /** A quick restart comes while a finger may still be busy with the play before, and the picture is only just coming back: a button for the ball that goes down now was not meant for this kick. It has to be let go first, as at the mark */
  private get blind(): boolean { return this.phase === 'setpiece' && !!this.quick && this.set === this.quick && this.phaseT < QUICK.DARK; }
  /** the red card: he cannot believe it, turns round and walks over the nearest touchline and away */
  private walkOff(p: Pl, dt: number) {
    p.leave += dt; if (p.state === 'slide' || p.state === 'charge' || p.state === 'down') { this.move(p, dt); if (p.off && (p.state as PState) === 'move') { this.resetPl(p); p.state = 'emote'; p.clip = 'handshead'; } return; }
    p.t += dt; if (p.leave < 2.3) { p.vx = p.vz = 0; return; } if (p.state !== 'move') { p.state = 'move'; p.clip = ''; }
    const sz = Math.sign(p.z) || 1, out = Math.abs(p.z) > F.HZ + 2, tx = out ? 0 : p.x * 0.94, tz = sz * (F.HZ + 2.6), dx = tx - p.x, dz = tz - p.z, l = hypot(dx, dz); if (out && l < 2) { p.leave = 0; return; }
    const k = Math.min(1, dt * 4); p.vx += ((dx / l) * 1.9 - p.vx) * k; p.vz += ((dz / l) * 1.9 - p.vz) * k; p.x += p.vx * dt; p.z += p.vz * dt; const v = hypot(p.vx, p.vz); if (v > 0.2) p.face = dampAngle(p.face, Math.atan2(p.vx, p.vz), 5, dt); p.ph = (p.ph + (v * dt) / stride(v)) % 1;
  }
  private clock(dt: number) {
    const L = this.len; if (this.time < L) return; if (this.addT < 0) { const n = this.period > 2 ? 1 : this.rules.added(); this.addT = Math.max(2.5, (n / 45) * this.cfg.half); this.over = 0; this.emit({ e: 'added', n }); }
    if (!this.late) return; this.over += dt; if (!this.last.alive(this.over)) this.finish();      // never in the middle of a chance
  }
  /** the final whistle of this period */
  private finish() {
    this.addT = -1; this.people.clear(); this.setCount(-1); const draw = this.score[0] === this.score[1], P = this.period; this.rules.cards.length = 0; this.rules.lost = 0;
    if (P === 1 || P === 3) { this.next = P === 1 ? 'second' : 'extra2'; this.setPhase('half'); this.emit({ e: 'whistle', n: 2 }); }
    else if (draw && !(P === 2 && this.cfg.draw)) { this.next = P === 2 && this.cfg.extra ? 'extra' : 'shootout'; if (this.next === 'extra') this.emit({ e: 'extra' }); this.setPhase('half'); this.emit({ e: 'whistle', n: 3 }); }
    else { this.setPhase('full'); this.emit({ e: 'whistle', n: 3 }); }
  }
  /** the side that is ahead, at the end the one that has won; -1 = nobody */
  get winner(): Side | -1 { const [a, b] = this.score; return this.so && this.so.won >= 0 ? (this.so.won as Side) : a === b ? -1 : a > b ? 0 : 1; }
  nextHalf() {
    this.dir = [-this.dir[0], -this.dir[1]]; this.time = 0; this.lastMinute = false; this.rules.lost = 0; const n = this.next;
    if (n === 'shootout') { this.played = this.period; this.period = 5; soStep(this, 0, true); return; }
    if (n === 'second') { this.period = 2; this.placeKickoff((1 - this.firstKick) as 0 | 1); } else if (n === 'extra') { this.period = 3; this.firstKick = this.rng.chance(0.5) ? 0 : 1; this.placeKickoff(this.firstKick); } else { this.period = 4; this.placeKickoff((1 - this.firstKick) as 0 | 1); }
    this.setPhase('kickoff');
  }
  /** The goal has been told: everybody is back in his own half, and on it goes with the kick-off. With the time up, or as good as up (RESUME), nobody waits for that one: the next step blows the final whistle, not this call, so nobody who empties `events` or stops the match in between can miss it */
  afterGoal(conceded: 0 | 1) { this.rules.lost += 40; this.placeKickoff(conceded); if (this.left < RESUME) this.never = this.set; else this.setPhase('kickoff'); }

  // ------------------------------------------------------------------ actions
  setState(p: Pl, s: PState, clip: string, rate = 1) { p.state = s; p.t = 0; p.clip = clip; p.clipRate = rate; }
  static HIT: Record<KickKind, [string, number, number]> = { // clip, contact time, total
    pass: ['pass', 0.11, 0.42], through: ['pass', 0.11, 0.42], lob: ['lob', 0.15, 0.55], cross: ['cross', 0.16, 0.62], shot: ['shoot', 0.19, 0.78], clear: ['clear', 0.17, 0.72], header: ['header', 0.30, 0.86], volley: ['volley', 0.22, 0.80], bicycle: ['bicycle', 0.42, 2.0],
    gkthrow: ['gkthrow', 0.32, 0.8], gkkick: ['gkkick', 0.42, 1.05], throwin: ['throwin', 0.4, 0.9], chip: ['chip', 0.15, 0.55],
  };
  startKick(p: Pl, kind: KickKind, power: number, ax: number, az: number, target: Pl | null) {
    const s = this.set?.taker === p ? this.set : null, mine = !s && this.ball.owner === p; let own = kind === 'shot' && mine && this.ball.y > 0.52, drop = 0; if (own) { const v = this.dr.vy, g = G * 1.15; drop = clamp((v + Math.sqrt(Math.max(0, v * v + 2 * g * (this.ball.y - 0.5)))) / g, 0.17, 0.5); own = Math.abs(wrapPi(bearing(this, p, kind, ax, az, target) - p.face)) < 0.9 + BODY.SPIN * 0.8 * drop; }      /* off the chest and struck before it lands, if he gets round in time */
    if (own) kind = 'volley'; let [clip, at, tot] = Sim.HIT[kind]; if (own) { tot += drop - at; at = drop; }
    const H = this.manned(p.team), c = this.asks(p), gx = this.goalX(p.team), goalish = kind === 'shot' || kind === 'volley' || kind === 'bicycle';
    const hot = goalish && !this.so && this.meter[p.team] >= 1 && (H ? power > 0.5 : hypot(gx - p.x, p.z) < 31), fine = H ? c?.fine ?? 0 : this.rng.chance(0.12 + p.skill * 0.16 + (this.cpu(p.team) ? this.hard * 0.28 * poised(this, p, inAir(kind)) : 0)) ? 1 : 0; for (const h of this.people.all) if (h === c || h.team !== p.team) h.fine = 0;
    // the way he has to face; at the mark that is the goal behind the ball, his run-up starts beside it and the duel opens his body [14]
    let f = s?.kind === 'penalty' ? Math.atan2(gx - s.x, 0) : bearing(this, p, kind, ax, az, target); const heel = kind === 'pass' && !s && heelable(this, p, f, power, target); if (heel) clip = 'heel';
    const placed = kind === 'shot' && !s && !hot && power < 0.42 && hypot(gx - p.x, p.z) > 7;
    const left = kind !== 'gkthrow' && kind !== 'throwin' && kind !== 'gkkick' && this.leftFoot(p, mine && !hot && !heel && flicks(p, kind, f) ? p.face /* he does not come round for that one, or has only just looked away from the goal: it counts where the ball lies in front of his hips */ : f), run = s && s.kind !== 'throwin' && s.kind !== 'kickoff' && s.kind !== 'drop' ? (s.kind === 'penalty' ? RUN : 0.40) : 0;
    let roll = false; if (kind === 'gkthrow') { target ??= passTarget(this, p, ax, az, 'pass', 14) ?? this.nearest(p.team, p.x + this.dir[p.team] * 18, p.z, 1); const way = manner(this, p, target); roll = way === 'roll'; power = way === 'high' ? 1 : 0.5; if (roll) clip = 'gkroll'; f = Math.atan2(target.x + target.vx * 0.5 - p.x, target.z + target.vz * 0.5 - p.z); }
    this.setState(p, 'kick', clip + (left ? '_M' : '')); p.t = -run; p.kick = { kind, at, tot, done: false, power, ax, az, target, hot, fine, heel, roll, placed, swung: mine && kind === 'shot' && swung(this, p, az), own }; p.aim = heel ? p.face : f; p.shuffle = false; p.trap = null; if (mine && byFoot(kind) && !settled(this, p, p.kick)) p.t = -1; else this.swing(p);
  }
  /** whose buttons a kick of this man goes by: the person who plays him. Somebody who has the side to himself answers for all of it */
  private asks(p: Pl) { const own = this.people.of(p.team); return own.length > 1 ? this.who(p) : own[0] ?? null; }
  /** the leg goes back: from now on everybody can see it coming */
  private swing(p: Pl) { const k = p.kick!, goalish = k.kind === 'shot' || k.kind === 'volley' || k.kind === 'bicycle'; take(this, p, k); if (byFoot(k.kind)) tracks(this, p, k); if (goalish && this.set?.taker !== p && this.phase === 'play') this.bodies(p, k.at); if (k.hot) this.emit({ e: 'wind', p }); }
  /** before the leg swings: to the ball, foot on it, round with it. The strike waits for the body, not the other way about */
  private settle(p: Pl, k: KickPlan, dt: number) {
    const b = this.ball, dx = b.x - p.x, dz = b.z - p.z, far = hypot(dx, dz) > BODY.REACH && (!this.dr.free || chase(this, p) > 0.1); p.t = -1; k.wait = (k.wait ?? 0) + dt; if (b.owner !== p || k.wait > BODY.WAIT) { p.kick = null; this.setState(p, 'move', ''); return; }
    if (!k.heel) p.aim = bearing(this, p, k.kind, k.ax, k.az, k.target); const h = far ? Math.atan2(dx, dz) : p.aim, v = far ? 9.5 : 1.6; this.steer(p, Math.sin(h) * v, Math.cos(h) * v, 22, 27, 30, dt); if (far || !flicking(this, p, k)) this.turn(p, h, 18, BODY.SPIN, dt); if (settled(this, p, k)) { p.t = 0; this.swing(p); }
  }
  /** a shot is about to be struck: whoever stands near its path throws himself in front of it. `sham` = it only looks like one: the better they know him the fewer believe it, and a person decides for himself */
  bodies(by: Pl, at: number, sham = false) {
    const b = this.ball, R = this.rng, L = hypot(this.goalX(by.team) - b.x, b.z) || 1, ux = (this.goalX(by.team) - b.x) / L, uz = -b.z / L; if (L > 34) return; let n = 0;
    for (const q of this.mates(1 - by.team)) {
      if (!q.idx || q.state !== 'move' || q.cool > 0.2 || n > 1) continue; const dx = q.x - b.x, dz = q.z - b.z, al = dx * ux + dz * uz, la = dx * uz - dz * ux; if (al < 1 || al > 7 || Math.abs(la) > 0.7 + al * 0.26 || (sham && this.who(q))) continue;
      const brave = this.who(q) ? 0.7 : this.rival(q.team) ? lerp(0.3, 0.72, this.hard) : 0.5; if (!R.chance(sham ? brave * (1 - 0.7 * known(this, by.team)) : brave)) continue; n++; const wait = R.range(0.02, 0.12), T = Math.max(0.16, at + al / 27 - wait), v = clamp((Math.abs(la) - 0.12) / T, 0, 5.8) * (la > 0 ? -1 : 1);
      this.setState(q, 'block', la > 0 ? 'block' : 'block_M'); q.t = -wait; q.lock = 1.02; q.aim = Math.atan2(-ux, -uz); q.jx = uz * v + ux * -0.6; q.jz = -ux * v + uz * -0.6; q.slideHit = false; q.trap = null;      /* la > 0: he stands left of the shot and has to go to his own left, face to face with it */
    }
  }
  /** his strong foot, or the other one when that is clearly nearer to the ball */
  leftFoot(p: Pl, f: number) { const b = this.ball; return foot(p.left, (b.x - p.x) * Math.cos(f) - (b.z - p.z) * Math.sin(f), FOOT.SHOT); }
  /** struck with the wrong one */
  private weak(p: Pl, k: KickPlan) { return byFoot(k.kind) && !k.heel && p.clip.endsWith('_M') !== p.left; }

  private release(p: Pl) {
    const k: Swing = p.kick!, b = this.ball, d = this.dir[p.team], gx = this.goalX(p.team), R = this.rng, s = this.set?.taker === p ? this.set : null; k.done = true; if (k.live) this.guide(p, k); if (this.phase !== 'play' && this.phase !== 'setpiece' && this.phase !== 'kickoff') return;
    if (this.struck) return;      // somebody has struck it in this very step: there is nothing left to meet
    const rest = until(this, p, k); if (!s && (!gets(this, p, k, rest) || (dived(p) && Math.abs(b.y - k.cy!) > DIVE.NECK))) { k.missed = true; return; }      // somebody else was there first, or it is out of his reach
    if (rest) { b.x += b.vx * rest; b.y += b.vy * rest; b.z += b.vz * rest; this.spent += rest * 60; }      // it touches him within this step: up to there it flies on
    // how much of a header is his own, and what the ball does by itself with a man who has had no time for it. Below that it has hit him: nobody has played it, no pass, no shot, and it puts nobody onside
    const c = share(this, k, rest), raw = c < 1 ? rebound(b, p, ...front(p, k)) : null, to = k.target, want = to ? Math.atan2(to.x - b.x, to.z - b.z) : k.plain ? Math.atan2(k.ax, k.az) : Math.atan2(gx - b.x, -b.z), hit = !!raw && !headed(p, k, raw, want, c), off = this.rules.off; if (hit) { k.plain = true; k.ax = Math.sin(want); k.az = Math.cos(want); k.target = null; }
    if (!s && !this.rules.touch(p)) return; if (hit && off?.team !== p.team) this.rules.off = off; const came = hypot(b.vx, b.vy, b.vz); this.sinceKick = 0; this.struck = this.sent = true; const rush = s ? 0 : smooth(9, 22, hypot(b.vx - p.vx, b.vz - p.vz)); if (k.first) this.arrived(p);
    if (this.phase === 'setpiece' || this.phase === 'kickoff') { this.setPhase('play'); this.setCount(-1); }
    const human = this.manned(p.team), err = (1.12 - p.skill) * (this.rival(p.team) ? lerp(1.25, 0.72, this.hard) + 0.1 * this.ease : 1) * (this.space(p.x, p.z, 1 - p.team, this.stood) < 1.6 ? hustled(this, p.team) : 1), kind = s?.kind ?? '', loose = this.weak(p, k) ? FOOT.WILD : 1 /* how far off a pass of his may be, 1 = as with the strong foot */;
    this.settlePass(hit ? null : p); if (hit) this.rules.brush(p); else this.rules.played(p, kind); this.rules.indirect = !!s && (s.indirect || s.kind === 'throwin');
    this.thrown = k.kind === 'throwin'; b.owner = null; b.last = p; b.lastTeam = p.team; b.hot = 0; b.curl = b.lift = b.wob = 0; b.target = null; b.shot = null; b.air = 0; p.cool = 0.42; this.lastPassFrom = null; this.led = null; if (!s && (k.kind === 'pass' || k.kind === 'through')) p.runT = 1.7; if (this.rules.second === p) p.cool = 0.9;
    const m = hypot(k.ax, k.az), fx = m > 0.2 ? k.ax / m : Math.sin(p.face), fz = m > 0.2 ? k.az / m : Math.cos(p.face), loft = (tx: number, tz: number, T: number, y1 = 0.3, most?: number) => { if (!s) { const a = leave(p, k, Math.atan2(tx - b.x, tz - b.z), true), D = hypot(tx - b.x, tz - b.z); tx = b.x + Math.sin(a) * D; tz = b.z + Math.cos(a) * D; } this.launch(tx, y1, tz, T, most); }; b.lift = k.kind === 'lob' || k.kind === 'clear' || k.kind === 'chip' || k.kind === 'gkkick' || k.kind === 'cross' ? 1.6 : 0;      /* long balls are hit under: back spin carries them and stops them after the bounce */
    switch (hit ? 'header' : k.kind) {
      case 'pass': case 'through': {
        const t = k.target, w = this.who(p) ? weight(k.power) : -1 /* how long a person has held the button; below 0 it is the computer's pass */, round = (a: number) => Math.min(1, awkward(p, k, a)), along = (a: number, v: number) => { if (!s) { v = k.heel ? heelPace(p, v) : Math.min(v, lerp(26, 10, round(a))); a = leave(p, k, a); } b.vx = Math.sin(a) * v; b.vz = Math.cos(a) * v; b.vy = k.heel ? 0 : 0.5; };
        const aw = s || !t ? 0 : round(Math.atan2(t.x - b.x, t.z - b.z)), most = Math.min(boot(this, p, w), lerp(26, 10, aw)); this.lastPassFrom = p; const wob = R.gauss() * (human ? 0.010 : 0.03 * err) * loose * (1 + 1.5 * rush + aw);
        if (!t) { const D = w < 0 ? 15 : lerp(...PASS.OPEN, w); along(Math.atan2(fx, fz) + wob, this.ground(b.x, b.z, b.x + fx * D, b.z + fz * D, 5).v); break; }
        const r = this.way(p, t, k, w, most), D = hypot(r.x - b.x, r.z - b.z), c = r.air ? this.carry(D, r.t, most) : null; b.target = t; t.tx = r.x; t.tz = r.z; this.led = (!c || c.d < D - 1) && (w > PASS.LEAD ? r.into || t.vx * d > 3 : w >= 0 && r.into) ? { to: t, x: r.x, z: r.z } : null;      // meant for where he will be: he runs on to it instead of turning back for it
        if (c) loft(lerp(b.x, r.x, c.d / D) + wob * 14, lerp(b.z, r.z, c.d / D) + wob * 14, c.t, 0.35, most); else along(Math.atan2(r.x - b.x, r.z - b.z) + wob, s ? r.v : Math.min(Math.max(most, r.v), r.v * this.gust.lane(p, k, t, r))); break;
      }
      case 'lob': case 'clear': {
        const t = k.kind === 'lob' ? k.target : null; let D = k.kind === 'clear' ? 26 + k.power * 20 : 13 + k.power * 27, tx = clamp(b.x + fx * D, -F.HX + 2, F.HX - 2), tz = clamp(b.z + fz * D, -F.HZ + 1.5, F.HZ - 1.5);
        const w = k.kind === 'lob' && this.who(p) ? weight(k.power) : -1, flat = w < 0 ? 1 : lerp(1.04, 0.92, w);      // a person's longer press: flatter, and further in front of somebody who is on his way
        if (t) { this.lastPassFrom = p; D = hypot(t.x - b.x, t.z - b.z); const T = (0.78 + D * 0.026) * flat, on = w < 0 ? 1.2 : lerp(1.2, 1 + 4 * w, smooth(2, 5, t.vx * d)); tx = clamp(t.x + t.vx * T * 0.75 + d * on, -F.HX + 2, F.HX - 2); tz = clamp(t.z + t.vz * T * 0.75, -F.HZ + 1, F.HZ - 1); b.target = t; }
        D = hypot(tx - b.x, tz - b.z); const e = (human ? 0.4 : 1) * loose; loft(tx + R.gauss() * err * D * 0.03 * e, tz + R.gauss() * err * D * 0.03 * e, (0.78 + D * 0.026) * flat, 0.9); break;
      }
      case 'cross': {
        const t = k.target; let tx = gx - d * 7.5, tz = -Math.sign(b.z) * 1.5; if (t) { tx = t.x + t.vx * 0.55 + d * 0.8; tz = t.z + t.vz * 0.55; tx = d > 0 ? Math.min(tx, gx - 4.2) : Math.max(tx, gx + 4.2); if (kind === 'corner') [tx, tz] = this.corner.meets(t); b.target = t; }
        const D = hypot(tx - b.x, tz - b.z), low = !s && k.power < 0.3, c = s ? null : this.crossing(D, low), T = s?.kind === 'freekick' ? whip(this, k, s, tx, tz, 0.74 + D * 0.021) : c ? c.t : 0.74 + D * 0.021, off = err * loose * 1.1 * (kind === 'corner' ? CORNER.STRAY : 1); if (c && c.d < D) { tx = lerp(b.x, tx, c.d / D); tz = lerp(b.z, tz, c.d / D); }
        b.curl = Math.sign(b.z) * d * 3 * (s || !t ? 1 : this.gust.whip(p, k, t, tx, tz)); loft(tx + R.gauss() * off, tz + R.gauss() * off, T, low ? 0.7 : R.chance(0.3) ? R.range(0.9, 1.25) : 2.05, c ? CROSS.MOST : undefined); break;
      }
      case 'shot': case 'volley': case 'header': case 'bicycle': if (k.plain) this.headAway(p, k, loft); else this.strike(p, k, s, err, human, m, loft); break;
      case 'chip': { // over the keeper: find the flattest arc that clears the hands
        const dg = hypot(gx - b.x, b.z), g = this.stood[(1 - p.team) * 11]; this.stats.shots[p.team]++; const az = m > 0.2 && Math.abs(k.az) > 0.25 ? k.az : -Math.sign(g.z || 1) * 0.4, tz = clamp(az, -1, 1) * (F.GW - 0.9) + R.gauss() * err * 1.0, ty = 1.15 + R.gauss() * err * 0.8 + Math.max(0, k.power - 0.8) * 3;
        let T = 0.62; const u = clamp((g.x - b.x) / (gx - b.x || 1), 0, 0.92); for (; T < 1.7; T += 0.04) { const vy = (ty - b.y) / T + 0.5 * G * T, t = u * T; if (b.y + vy * t - 0.5 * G * t * t > 3.15) break; } loft(gx, tz, T, ty); this.shotOff(p, k, dg, false); break;
      }
      case 'gkthrow': { const t = k.target ?? passTarget(this, p, fx, fz, 'pass', 14) ?? this.nearest(p.team, p.x + d * 18, p.z, 1), D = hypot(t.x - b.x, t.z - b.z); b.target = t; this.lastPassFrom = p; if (k.roll) { const r = bowled(this, p); b.x = p.x + Math.sin(p.face) * r; b.z = p.z + Math.cos(p.face) * r; const g = this.ground(b.x, b.z, t.x + t.vx * 0.5, t.z + t.vz * 0.5, 9), a = Math.atan2(t.x + t.vx * 0.5 - b.x, t.z + t.vz * 0.5 - b.z); b.y = 0.2; b.vx = Math.sin(a) * g.v; b.vz = Math.cos(a) * g.v; b.vy = 0; } else { const [y, air] = hang(D, k.power === 1); b.y = y; loft(t.x + t.vx * 0.6, t.z + t.vz * 0.6, air, 0.3); } this.rules.noHands = p.team; break; }
      case 'gkkick': { const D = 36 + k.power * 20, a = Math.atan2(k.az * 0.7, 1); loft(p.x + d * D * Math.cos(a), clamp(p.z + D * Math.sin(a), -26, 26), 1.2 + D * 0.022, 0.4); this.rules.noHands = p.team; break; }
      case 'throwin': { const t = k.target, tx = t ? t.x + t.vx * 0.5 : b.x + fx * 9, tz = t ? t.z + t.vz * 0.5 : b.z - Math.sign(b.z) * 7; b.target = t; b.y = 2.1; loft(tx, tz, 0.5 + hypot(tx - b.x, tz - b.z) * 0.024, 0.5); break; }
    }
    if (!hit && (b.target || k.kind === 'pass' || k.kind === 'through')) { this.stats.pass[p.team]++; this.passBy = p; }      // before `temper`: a header that slips off his forehead was meant for somebody all the same. A ball that has only hit his leg was not, whatever he was about to do with it
    if (raw) this.temper(p, k, raw, c, hit); if (k.kind === 'header' && !hit) { const u = NOD.MOST / hypot(b.vx, b.vy, b.vz); if (u < 1) { b.vx *= u; b.vy *= u; b.vz *= u; } }      // the same way, only not as fast
    // a team-mate's foot or throw plays it to the keeper: no hands [12]
    const T = b.target as Pl | null; if (T && !T.idx && T.team === p.team && k.kind !== 'header') this.rules.noHands = p.team;
    this.people.sent(p, T); this.set = null; this.emit(hit ? { e: 'touch', p, v: came } : { e: 'kick', kind: k.kind, p, power: k.power, hot: k.hot, v: hypot(b.vx, b.vy, b.vz) });
  }
  private shotOff(p: Pl, k: NonNullable<Pl['kick']>, dg: number, pen: boolean) {
    const b = this.ball, g = this.gk(1 - p.team), R = this.rng; b.hot = k.hot ? 1 : 0; b.shot = { by: p, t: 0, on: false, fine: k.fine > 0, dist: dg, pen }; this.lastShot = { by: p, t: this.now }; this.onBefore = this.stats.on[p.team]; this.savedBefore = this.stats.saves[1 - p.team]; this.shotFrom = dg; this.shotHow = k.kind;
    // a clean strike comes faster and nearer to the post: that is what it is worth, it does not make a keeper sleep. A chip begins like a shot: he has sat down for one and has to get up again
    g.react = pen ? 9 : (R.range(0.09, 0.2) + (k.kind === 'chip' ? 0.16 : 0) + (k.placed ? 0.05 : 0) + (k.first ? 0.04 : 0)) * (1.5 - g.skill * 0.75) * (this.rival(g.team) ? lerp(1.4, 0.68, this.hard) : 1);
    if (pen) struck(this, k.fine > 0);
  }
  /** a strike at goal: foot, head or bicycle */
  private strike(p: Pl, k: Nod, s: SetPiece | null, err: number, human: boolean, m: number, loft: (x: number, z: number, T: number, y?: number) => void) {
    const b = this.ball, gx = this.goalX(p.team), R = this.rng, dg = hypot(gx - b.x, b.z), g = this.stood[(1 - p.team) * 11], pen = s?.kind === 'penalty', free = s?.kind === 'freekick' && dg < RANGE ? s : null, sight = k.hot ? sighted(Math.abs(gx - b.x), b.z) : 1; if (!this.so) this.stats.shots[p.team]++;
    let az = pen ? this.pk!.aim : free ? corner(this, p, k, free) : m > 0.2 && Math.abs(k.az) > 0.25 ? k.az : 0; if (!az && !pen) az = human ? (g.z > b.z * 0.15 ? -0.72 : 0.72) * (0.55 + R.next() * 0.5) : (R.chance(0.72) ? -Math.sign(g.z || R.gauss()) : R.next() * 2 - 1) * R.range(0.55, 0.98);
    // hips not round, no firm footing, a ball that comes across his swing: each of them costs him something
    const way = Math.atan2(gx - b.x, clamp(az, -1, 1) * (F.GW - 0.45) - b.z), how = BOOT[k.part ?? 'laces'], { aw, loose, shoved, back, rise, all } = s ? STEADY : posture(b, p, k, way), across = k.first ? smooth(4, 18, Math.abs((b.vx - p.vx) * Math.cos(way) - (b.vz - p.vz) * Math.sin(way))) : 0, [brings, lifts] = k.first ? carom(b, way) : [0, 0];
    const boot = k.kind === 'shot', run = boot && !s ? 0.1 * (clamp(p.vx * Math.sin(way) + p.vz * Math.cos(way), 0, 8) - 4) : 0 /* what he brings along goes into it, and from a stand there is a little missing */, placed = !!k.placed && !k.hot, weak = this.weak(p, k), speed = (weak ? FOOT.PACE : 1) * how.pace * (k.kind === 'header' ? 16 + k.power * 7 : placed ? 18.5 + k.power * 9 : k.kind === 'shot' ? 20.5 + k.power * 11.5 + (k.hot ? 6 : k.fine > 0 ? 2.5 : 0) + brings + run : 24 + k.power * 8) * (1 - 0.34 * aw) * (1 - 0.2 * loose) * (1 - 0.14 * shoved) * (1 - 0.15 * back);
    if (k.hot) this.meter[p.team] = 0; if (k.fine > 0 && !k.hot) this.emit({ e: 'perfect', p, air: k.kind !== 'shot', pen });
    const spread = (0.34 + dg * 0.03) * 2.9 * err * (weak ? FOOT.WILD : 1) * how.wild * (0.55 + k.power * 0.75) * (k.kind === 'shot' ? 1 : k.own ? 1.3 : 1.65) * (human ? 1.0 : 1.12) * (pen ? 0.42 : 1) * (k.hot ? lerp(...STORM.SPREAD, sight) : k.fine > 0 ? 0.32 : k.fine < 0 ? 1.7 : 1) * (placed ? 0.8 : 1) * (1 + 0.7 * aw + 0.6 * loose + 0.3 * across + 0.45 * shoved + 0.25 * back), over = (k.fine < 0 && !k.hot ? 0.55 : 0) + rise + lifts;
    const head = k.kind === 'header', aim = (pen ? az : clamp(az, -1, 1)) * (F.GW - 0.45) * (head ? 1 - HEAD.SHUT * loose : 1), off = R.gauss() * spread;
    // a boot is that much off beside the way the ball goes, not along the goal line: from out by the touchline the goal is a narrow slit, and the same strike misses it sooner
    const D = hypot(gx - b.x, aim - b.z) || 1, foot = !head && !s, tx = foot ? gx - ((aim - b.z) / D) * off * this.dir[p.team] : gx, lands = aim + off * (foot ? Math.abs(gx - b.x) / D : 1), tz = free ? keeps(this, p, k, free, lands) : lands, ty = Math.max(0.25, (placed ? lerp(0.5, 2.0, clamp01(k.power / 0.42)) : lerp(0.25, 2.15, Math.pow(k.power, 1.25))) * (dg < 9 ? 0.75 : 1) + over + R.gauss() * spread * 0.55 - (head ? 0.5 + HEAD.DOWN * (k.low ?? 0) : 0)); let T = Math.max(0.12, (s ? dg : hypot(tx - b.x, tz - b.z)) / speed);      /* a wild one goes no faster than he struck it */
    // spin comes from the boot: its inside bends the ball towards his other foot, its outside away from it, an instep makes it dip, struck dead in the middle it wobbles
    const laces = how === BOOT.laces, inside = how === BOOT.inside, drive = k.kind !== 'header' && laces && k.power > 0.55; b.lift = k.kind === 'header' ? 0 : inside ? 0.5 : drive ? -R.range(2, 4.5) * smooth(9, 20, dg) : 0; this.wobT = this.wobO = 0; b.wob = 0;
    if (k.hot) b.wob = lerp(...STORM.SWIM, sight) * (R.chance(0.5) ? 1 : -1); else if (drive && dg > 21 && !s && R.chance(k.fine > 0 ? 0.6 : 0.25)) { b.wob = 0.24 * (R.chance(0.5) ? 1 : -1); b.lift *= 0.4; }
    if (free) T = bend(this, p, k, free, tz, ty, T);
    else if ((boot || k.kind === 'volley') && dg > (placed ? 8 : PART.BEND) && !b.wob) { // more of it with somebody in the way, less when it is gone again before the boot is round it
      const block = this.lane(b.x, b.z, gx, tz, 1 - p.team, this.stood) < 0.4, [least, most] = placed && inside ? WRAP : laces && (block || s) ? ROUND : how.spin; b.curl = footed(p) * R.range(least, most) * (block || s ? 1.35 : 1) * (k.first ? 0.65 : 1) * (laces ? smooth(10, 24, dg) : smooth(7, 16, dg));
      if (boot && !s && !k.first) b.curl = hasty(b.curl, p.ownT - k.at, this.brought.x * Math.cos(way) - this.brought.z * Math.sin(way));
    }
    loft(tx, tz, T, ty); if (b.vy > CLIMB) { const G = this.reach(gx); if (!G || b.vx * gx < 0 || Math.abs(G.z) > F.GW || G.y > F.GH) loft(tx, tz, Math.max(T, (ty - b.y) / CLIMB), ty); }      // it misses at the same place, only later. One that goes in is as steep as he has struck it: the net is over it. One that lies on the line already can also come back out through the mouth, and out there nothing is over it
    if (boot && !pen) { // what becomes of him now: `carryOn`. Who had no balance has to find his feet again
      k.forced = all; k.drive = force(p, k, speed) * (laces ? 1 : 0.45) * (1 - 0.7 * all); if (all > 0.35) p.daze = Math.max(p.daze, k.tot - k.at + 0.28 * all);
    }
    this.shotOff(p, k, dg, pen); if (free) answer(this, free);
  }
  /** the way a ground pass or a through ball takes to him. `w` = how much weight a person has given it (passing.ts), below 0 for the computer; `most` = as hard as his body lets him strike it */
  private way(p: Pl, t: Pl, k: KickPlan, w: number, most: number): Route {
    if (w >= 0 && !k.heel) return course(this, p, t, k.kind === 'through' ? 'through' : 'pass', k.power, most);
    return k.kind === 'through' ? this.runInto(p, t, k.power, undefined, most) : this.route(p, t, !k.heel, this.rival(p.team) ? 0.24 : 0.2, k.heel ? HEEL.ARRIVE : 10.5 + k.power * 3, most);
  }
  /** a ball into the space ahead of a runner: as far as he still gets there first. `want` = as far in front of him as a person would like to have it */
  runInto(p: Pl, q: Pl, power: number, want?: number, most: number = PASS.HARD): Route {
    const b = this.ball, d = this.dir[p.team], foe = 1 - p.team, sp = hypot(q.vx, q.vz), ux = sp > 2 ? (q.vx / sp) * 0.45 + d * 0.8 : d, uz = sp > 2 ? (q.vz / sp) * 0.45 : 0, l = hypot(ux, uz) || 1; let best: Route | null = null, bs = -1e9;
    for (let L = 4; L <= 15; L += 1.5) for (const sd of [0, -0.35, 0.35]) {
      const ax = ux / l - (uz / l) * sd, az = uz / l + (ux / l) * sd, x = clamp(q.x + ax * L, -F.HX + 2.5, F.HX - 2.5), z = clamp(q.z + az * L, -F.HZ + 1.5, F.HZ - 1.5), me = this.eta(q, x, z, 0.4) + 0.08, them = Math.min(9, this.soonest(foe, x, z, 0.5) + 0.22);
      const D = hypot(x - b.x, z - b.z), g = this.ground(b.x, b.z, x, z, clamp((2 * D) / Math.max(me, 0.3) * 0.42, 5.5, want === undefined ? 11 : lerp(11, 14, power)), most), air = this.cut(b.x, b.z, x, z, g.v, foe) < 0.05; if (air && D < 9) continue;
      const up = Math.max(0.75 + D * 0.02, me * 0.92), c = air ? this.carry(D, up, most) : null, T = c ? c.by : g.t; let win = them - Math.max(me, T); if (c && c.d < D) win = Math.min(win, this.cut(lerp(b.x, x, c.d / D), lerp(b.z, z, c.d / D), x, z, c.v, foe, 0.2 - c.t));      // down in front of it and on into the space
      const s = Math.min(win, 0.5) * 2.4 + (want === undefined ? L * (0.03 + power * 0.05) : -Math.abs(L - want) * 0.08) - Math.abs(me - T) * 0.8 - (air ? 0.25 : 0) - Math.abs(sd) * 0.3; if (s > bs) { bs = s; best = { x, z, t: air ? up : T, v: g.v, air, m: win, into: true }; }
    }
    return best && best.m > -0.15 ? best : this.route(p, q, true, 0.2, 11, most);
  }
  /** whom a throw-in is for. `want` = as far as a person would like to throw it, the computer takes the nearer one */
  throwTo(p: Pl, mx: number, mz: number, want?: number): Pl | null {
    let best: Pl | null = null, bs = -1e9; const m = hypot(mx, mz);
    for (const q of this.mates(p.team)) { if (q === p || !q.idx) continue; const dx = q.x - p.x, dz = q.z - p.z, dd = hypot(dx, dz); if (dd > 24 || dd < 2.5) continue; const s = Math.min(6, this.space(q.x, q.z, 1 - p.team)) * 0.4 - (want === undefined ? dd * 0.05 : Math.abs(dd - want) * 0.1) + (m > 0.2 ? ((dx * mx + dz * mz) / dd / m) * 2.5 : ((dx * this.dir[p.team]) / dd) * 0.4); if (s > bs) { bs = s; best = q; } }
    return best;
  }
  throwIn(p: Pl, mx: number, mz: number, best = this.throwTo(p, mx, mz)) {
    const [clip, at, tot] = Sim.HIT.throwin; this.setState(p, 'kick', clip); p.kick = { kind: 'throwin', at, tot, done: false, power: 0.5, ax: mx, az: mz, target: best, hot: false, fine: 0 }; p.aim = best ? Math.atan2(best.x - p.x, best.z - p.z) : p.face;
  }
  /** dribbling trick with the ball at the feet; beats whoever has committed himself */
  skill(p: Pl, mx: number, mz: number): boolean { return perform(this, p, mx, mz); }
  /** a shot that is none, also out of one he has already begun. True = he does not shoot any more */
  sham(p: Pl, mx: number, mz: number): boolean { return pretend(this, p, mx, mz); }

  // ------------------------------------------------------------------ duels
  /** the ball is in this keeper's hands: from the catch or the pick-up, without a gap, until his throw or his boot has sent it away. Until then nobody can take it off him. With the ball at his feet he is a player like any other */
  inHands(p: Pl) { const k = p.kick?.kind; return !p.idx && this.ball.owner === p && (p.state === 'hold' || p.state === 'dive' || (p.state === 'kick' && (k === 'gkthrow' || k === 'gkkick'))); }
  /** a shoulder has thrown him and he has not caught himself yet: the computer does not go in like that. A person's button always counts */
  private unready(p: Pl) { return this.clinch.reeling(p) && !this.who(p); }
  slide(p: Pl) {
    if (p.state !== 'move' || p.cool > 0.1 || !p.idx || this.unready(p)) return; const b = this.ball, m = hypot(p.wx, p.wz);
    let a = m > 0.2 ? Math.atan2(p.wx, p.wz) : p.face; const o = b.owner, k = o ? 0.75 : 0, bvx = lerp(b.vx, o ? o.vx : 0, k), bvz = lerp(b.vz, o ? o.vz : 0, k); let lead = 0.2; for (let i = 0; i < 3; i++) lead = clamp(hypot(b.x + bvx * lead - p.x, b.z + bvz * lead - p.z) / 9.5, 0.08, 0.42); const ta = Math.atan2(b.x + bvx * lead - p.x, b.z + bvz * lead - p.z);      /* where the man with the ball will be, not where his last touch points */
    if (Math.abs(wrapPi(ta - a)) < 1.15 && hypot(b.x - p.x, b.z - p.z) < 6) a = ta;
    this.setState(p, 'slide', this.rng.chance(0.5) ? 'slide' : 'slide_M'); p.face = a; const v = Math.max(9.2, hypot(p.vx, p.vz) + 2.2); p.vx = Math.sin(a) * v; p.vz = Math.cos(a) * v; p.slideHit = false; p.pressT = 0; p.lock = this.rng.next(); this.emit({ e: 'slide', p });
  }
  /** go for the ball: a foot in from the front, a shoulder when they run side by side */
  tackle(p: Pl, shoulder = true) {
    if (p.state !== 'move' || p.cool > 0.1 || !p.idx || this.unready(p)) return; const b = this.ball, o = b.owner; if (!o || o.team === p.team || this.inHands(o)) return; const T = 0.16, bx = b.x + lerp(b.vx, o.vx, 0.7) * T, bz = b.z + lerp(b.vz, o.vz, 0.7) * T, dx = bx - p.x, dz = bz - p.z, d = hypot(dx, dz) || 1; if (d > (this.who(p) ? 2.7 : 2.4)) return;
    if (shoulder && this.clinch.charge(p, o)) return; this.poke(p, o, dx, dz);
  }
  /** the step he goes in with for something (dx, dz) away from him, m/s: nobody is at full speed out of nothing */
  stepIn(p: Pl, dx: number, dz: number): [number, number] { const d = hypot(dx, dz) || 1, v = hypot(p.vx, p.vz), sp = Math.max(v, Math.min(5.4, v + 3.6)); return [lerp(p.vx, (dx / d) * sp, 0.75), lerp(p.vz, (dz / d) * sp, 0.75)]; }
  /** that step, with a boot stretched out in front of him */
  poke(p: Pl, o: Pl, dx: number, dz: number) {
    this.setState(p, 'charge', 'poke' + (Math.cos(p.face) * dx - Math.sin(p.face) * dz > 0 ? '_M' : '')); [p.vx, p.vz] = this.stepIn(p, dx, dz); p.slideHit = false; p.pressT = 0; p.prey = o; this.rush[p.id] = this.closing(p, o);
  }
  /** somebody is hit: he staggers or goes down, the harder the further */
  knock(p: Pl, vx: number, vz: number, s: number, low = false, by: Pl | null = null, _clean = true) {
    const v = hypot(vx, vz), a = v > 0.3 ? Math.atan2(vx, vz) : by ? Math.atan2(p.x - by.x, p.z - by.z) : p.face, fall = s >= 0.42, run = hypot(p.vx, p.vz), blow: Blow = { x: Math.sin(a), z: Math.cos(a), s, low };
    // which way the blow goes as he feels it: 0 = from behind, + = towards his own left, pi = from the front. Legs taken away: the body falls against the push, a shoulder: with it
    const r = wrapPi((by ? (low && hypot(by.vx, by.vz) > 2 ? Math.atan2(by.vx, by.vz) : Math.atan2(p.x - by.x, p.z - by.z)) : a) - p.face), ar = Math.abs(r), M = p.id % 2 ? '_M' : ''; let clip = run > 4 && s > 0.3 ? 'trip' : 'stumble';
    if (fall) clip = ar > 2.25 ? (low && run > 4 ? (s > 0.7 ? 'tumble' + M : 'fall' + M) : 'fallback' + M) : ar > 0.7 ? 'fallside' + (r > 0 === low ? '_M' : '') : s > 0.72 && run > 5.5 ? 'tumble' + M : 'fall' + M;
    this.setState(p, 'down', clip); p.rub.fell = this.now; p.blow = blow; p.kick = null; p.save = null; p.vx = vx; p.vz = vz; p.hurt = 0; p.lock = fall ? (clip.startsWith('tumble') ? 1.36 : clamp(1.2 + s * 0.75, 1.5, 2.2)) : 0.42 + s * 0.4;
    if (this.ball.owner === p) { const b = this.ball; b.owner = null; b.last = p; b.vx = vx * 0.8 + b.vx * 0.2; b.vz = vz * 0.8 + b.vz * 0.2; this.sinceKick = 0; }
  }
  /** he had no time to move: it hits him, chest, shoulder or the back of his head, and comes off him. `t` = seconds until it touches him, (x, z) = from the middle of him to the ball.
   *  The ball has flown its way in this step already: back to where it met him, and what is left of it goes the new way. Both together are never longer than one step */
  private hits(p: Pl, m: { t: number; x: number; z: number }) {
    const b = this.ball, t = clamp(m.t, -this.flown, 0), x = m.x + (b.vx - p.vx) * (t - m.t), z = m.z + (b.vz - p.vz) * (t - m.t), l = hypot(x, z) || 1, sp = hypot(b.vx, b.vy, b.vz), go = (s: number) => { b.x += b.vx * s; b.y = Math.max(F.BALL, b.y + b.vy * s); b.z += b.vz * s; };
    go(t); this.toe(p, sp, rebound(b, p, x, z)); go(-t); this.flown = -t; this.clinch.blow(p, -x / l, -z / l, 0, 0.3);
  }
  /** only a toe to it, or whatever else of him was in its way (`way` = where it goes from there): the ball changes its way and loses pace, he does not have it */
  toe(p: Pl, sp: number, way?: [number, number, number]) {
    if (this.rules.second === p) return; const b = this.ball, R = this.rng; if (way) { [b.vx, b.vy, b.vz] = way; b.shot = null; b.hot = 0; } else { const a = Math.atan2(b.vx, b.vz) + R.range(-0.6, 0.6), k = R.range(0.35, 0.7); b.vx = Math.sin(a) * sp * k; b.vz = Math.cos(a) * sp * k; b.vy = R.range(0, 2.4); } this.rules.brush(p); b.last = p; b.lastTeam = p.team; b.target = null; b.curl = b.lift = b.wob = 0; p.cool = 0.35; this.sinceKick = 0.25; this.emit({ e: 'touch', p, v: sp });
  }
  /** the ball squirts away from a challenge */
  private winBall(p: Pl, push: number, wide = 0.35) { const b = this.ball; this.rules.off = null; b.owner = null; b.last = p; b.lastTeam = p.team; b.target = null; b.shot = null; b.hot = 0; b.curl = b.lift = b.wob = 0; const a = p.face + this.rng.range(-wide, wide); b.vx = Math.sin(a) * push; b.vz = Math.cos(a) * push; b.vy = 1.4; this.sent = true; this.sinceKick = 0.2; this.lastPassFrom = null; }
  /** he is at the man's back, no more than 60 degrees off it. That both look the same way says nothing about it: so do two who run side by side */
  private behind(p: Pl, o: Pl) { const dx = o.x - p.x, dz = o.z - p.z; return dx * Math.sin(o.face) + dz * Math.cos(o.face) > 0.5 * hypot(dx, dz); }
  /** m/s, man by man: how fast he was coming at the other one when he went in. Their bodies meet before the boot does, and by then they run at the same pace */ private rush = new Float64Array(22);
  private closing(p: Pl, o: Pl) { const dx = o.x - p.x, dz = o.z - p.z; return Math.max(0, ((p.vx - o.vx) * dx + (p.vz - o.vz) * dz) / (hypot(dx, dz) || 1)); }
  /** m/s that make themselves felt when a boot goes in: how fast the two of them close, and a man at a sprint loses his feet to less than one who stands */
  private force(p: Pl, o: Pl) { return Math.max(this.closing(p, o), this.rush[p.id] - 5 * p.t) + 0.4 * hypot(o.vx, o.vz); }
  /** how much of a leg the boot has to go through on its way to the ball, 0..1: all of it from right behind him, nothing from in front, where the ball comes first */
  legInWay(p: Pl, o: Pl) {
    const b = this.ball, ux = b.x - p.x, uz = b.z - p.z, dx = o.x - p.x, dz = o.z - p.z, l = hypot(ux, uz) || 1, t = (dx * ux + dz * uz) / (l * l); return t > 0 ? (1 - smooth(0.8, 1.05, t)) * (1 - smooth(0.2, 0.5, Math.abs(dx * uz - dz * ux) / l)) : 0;
  }
  /** The boot has not got the ball and the two of them touch. A leg that was in its way is taken along, `k` = how easily: he loses his feet, and that is a foul. Where the ball came first nobody has done anything wrong: he feels it and plays on. True = it was the leg, and that has been told */
  private missed(p: Pl, o: Pl, k: number): boolean {
    const R = this.rng, b = this.ball, f = this.force(p, o), dx = o.x - p.x, dz = o.z - p.z, D = hypot(dx, dz) || 1, front = dx * Math.sin(o.face) + dz * Math.cos(o.face) < 0 && hypot(b.x - p.x, b.z - p.z) < D - 0.1; if (!R.chance(front ? 0 : k * this.legInWay(p, o) * smooth(2, 8, f))) { this.clinch.blow(o, dx / D, dz / D, clamp(0.15 + 0.06 * f, 0.2, 0.5), 0.35); return false; }
    const speed = hypot(p.vx - o.vx, p.vz - o.vz), behind = this.behind(p, o), s = clamp(0.24 + 0.045 * f + R.range(-0.05, 0.05), 0.3, 0.6); this.emit({ e: 'tackle', p, on: o, hard: false, s: 0.4 }); this.knock(o, o.vx * 0.8 + p.vx * 0.2, o.vz * 0.8 + p.vz * 0.2, s, true, p, false); this.rules.contact(p, o, { ball: false, speed, behind, late: true, slide: false }); return true;
  }
  private slideContact(p: Pl) {
    const b = this.ball, fx = p.x + Math.sin(p.face) * 0.85, fz = p.z + Math.cos(p.face) * 0.85, o = b.owner;
    const near = !p.slideHit && b.y < 0.7 && Math.abs(b.x) < F.HX + F.BALL /* what is in the goal nobody gets out again */ && !this.rescue.lunge(p) && !(o && o.leap > 0) && hypot(b.x - fx, b.z - fz) < 0.92 && !(o && o.team === p.team) && !(o && (fooled(p, o) || this.inHands(o)));
    const wait = near && !!o && hypot(b.x - p.x, b.z - p.z) >= bootOut(p.t, o, o.t - (o.id < p.id ? 1 / 60 : 0) /* the first team has made its step already: both as the step began */);      // the ball runs along at somebody's foot and his boot is still on its way there: a few steps, and until then it has not got to that man's legs either. At a strike he still throws his leg, but not before there is one: that a button has gone down in this step makes no leg longer
    if (near && !wait) { p.slideHit = true; p.cool = 0.25; if (this.rules.second === p) return; this.rules.brush(p); this.winBall(p, 7.5); this.rescue.spare(p); if (o) { o.cool = 0.7; this.emit({ e: 'steal', p }); } }
    for (const q of this.ps) {
      const held = this.inHands(q); if (q.team === p.team || q.off || q.leap > 0 || q.state === 'down' || (q.state === 'dive' && !held) || fooled(p, q)) continue; if (((wait && q === o) || hypot(q.x - fx, q.z - fz) > 0.74) && hypot(q.x - p.x, q.z - p.z) > 0.62) continue;
      // a keeper with the ball in his hands is no ghost. Whoever was on his way before he had it only runs into him; everybody else has fouled him, and knocks him over if he is on his feet
      const v = hypot(p.vx, p.vz), behind = this.behind(p, q), clean = held ? p.t > q.ownT : p.slideHit, firm = held && (clean || q.state === 'dive'), k = firm ? 0.2 : 0.5, rel = hypot(p.vx - q.vx, p.vz - q.vz), s = clamp(0.3 + rel * 0.055 + (clean ? -0.12 : 0.08), 0.3, 1.2);
      if (!firm) { this.knock(q, p.vx * 0.24 + q.vx * 0.74, p.vz * 0.24 + q.vz * 0.74, s, true, p, clean); q.cool = 0.6; } if (held) b.owner = q;      /* his until the whistle: no advantage with a ball that has dropped out of his arms */
      p.vx *= k; p.vz *= k; this.emit({ e: 'tackle', p, on: q, hard: v > 6.5, s }); this.rules.contact(p, q, { ball: clean, speed: v, behind, late: !clean, slide: true }); return;
    }
  }
  private chargeContact(p: Pl) {
    const b = this.ball, o = b.owner, fx = p.x + Math.sin(p.face) * 0.62, fz = p.z + Math.cos(p.face) * 0.62;
    if (!o) { if (!b.shot && b.y < 0.45 && b.lastTeam !== p.team && !this.rules.flagged(p) && hypot(b.x - fx, b.z - fz) < 0.42) { p.slideHit = true; this.toe(p, hypot(b.vx, b.vz)); } return; }      // he has just got rid of it: only a ball that really comes to the boot is touched
    if (o.team === p.team || this.inHands(o)) return; const ago = o.id < p.id ? 1 / 60 : 0, D = hypot(o.x - o.vx * ago - p.x, o.z - o.vz * ago - p.z), me = !!this.who(p), R = this.rng;      // the first team has made its step already: both as they stood before it, or only one side could reach a man who runs away
    if (fooled(p, o)) { if (D < 1.5) { this.knock(p, p.vx * 0.4, p.vz * 0.4, 0.36, true, null); if (!sold(p, o) /* told and paid for when it began */) { this.emit({ e: 'beat', p: o, on: p, kind: o.trick }); this.addMeter(o.team, 0.16); } } return; }
    const reads = this.rival(p.team) ? 0.08 * this.hard * smooth(0.4, 0.9, this.dr.calm ?? 0) : 0;      // a man who has long been running straight on is easy to time, for a good rival. Whoever has just turned is not, and on KOLAY nobody is
    const edge = (p.skill - o.skill) * 0.6 + (me ? lerp(0.28, 0.04, this.cfg.difficulty) : this.cpu(p.team) ? this.hard * 0.16 - 0.04 : 0) + reads - (o.juke > 0 ? (me ? 0.25 : 0.5) : 0) - (o.ownT < 0.6 ? 0.25 : 0);
    const reach = me ? 0.7 : 0.6, at = hypot(b.x - p.x, b.z - p.z);      // from the middle of his body no further than a leg is long
    if (hypot(b.x - fx, b.z - fz) > reach && at > reach) { if (D < 0.74 && p.t > 0.14 && !p.slideHit) { // he meets the man and not the ball: mostly they just bump into each other, now and then he takes his legs
      p.slideHit = true; p.cool = 0.4; this.missed(p, o, 0.85); } return; }
    const body = D < 1.15, wrong = ((b.x - o.x) * (p.x - o.x) + (b.z - o.z) * (p.z - o.z)) < -0.08 && D < 1.4, given = !wrong && rooted(this, o) /* he only stands there and the ball lies open: a foot that gets to it has it */, win = R.next() < 0.7 + edge + (given ? 0.2 : 0) - (wrong ? 0.36 /* he has to get round his back */ : 0) - 0.18 * o.rub.hold + (o.run ? 0.08 : -0.06); p.slideHit = true;
    if (win) { // the ball is what he hits. What becomes of the man is seen when their bodies meet, see through.ts
      this.emit({ e: 'touch', p, v: 6 }); o.cool = 0.7; o.daze = Math.max(o.daze, 0.3); this.through.won(p, o);
      if (at < 1.2 && R.chance(given ? 0.92 : 0.66)) this.gain(p, true); else { this.rules.brush(p); this.winBall(p, R.range(3, 5.5), 0.8); } this.emit({ e: 'steal', p }); if (wrong && body) this.rules.contact(p, o, { ball: true, speed: 5, behind: true, late: false, slide: false });
    }
    else { p.cool = 0.5; p.daze = 0.35; const leg = D < 1.05 && this.missed(p, o, me ? 0.8 : 0.9); if (body && !leg) this.emit({ e: 'tackle', p, on: o, hard: false, s: 0.22 }); }      // one boot, one contact: he only brushes him, or he takes the leg and `missed` has told it
  }

  // ------------------------------------------------------------------ movement
  /** change of velocity with the legs' limits: quick off the mark, slower near top speed, braking and cutting cost time */
  private steer(p: Pl, ax: number, az: number, A: number, B: number, L: number, dt: number) {
    const sp = hypot(p.vx, p.vz), want = hypot(ax, az), top = Math.max(sp, want, 0.1), own = sp > 0.4 || want <= 0.01 /* he runs or comes to rest: along his own way, whichever goal it leads to */, hx = own ? p.vx / (sp || 1) : ax / want, hz = own ? p.vz / (sp || 1) : az / want, dx = ax - p.vx, dz = az - p.vz, f = dx * hx + dz * hz, s = dx * hz - dz * hx, lim = f > 0 ? A * (1 - 0.62 * clamp01(sp / Math.max(top, 8))) : B, need = Math.sqrt(Math.pow(f / lim, 2) + Math.pow(s / L, 2)), k = need > dt ? dt / need : 1; p.vx += dx * k; p.vz += dz * k;
  }
  private turn(p: Pl, want: number, rate: number, max: number, dt: number) { const a = wrapPi(want - p.face), s = a * (1 - Math.exp(-rate * dt)); p.face = wrapPi(p.face + clamp(s, -max * dt, max * dt)); }
  private move(p: Pl, dt: number) {
    if (p.leap > 0) { p.leap += dt; if (p.leap > 0.52 || p.state !== 'move') p.leap = 0; }
    p.t += dt * p.clipRate; p.cool -= dt; p.juke -= dt; p.trickCd -= dt; p.runT -= dt; p.daze -= dt;
    const b = this.ball, own = b.owner === p, me = !!this.who(p); opens(this, p, dt); let ax = 0, az = 0, acc = 0; const slow = (a: number) => { const v = hypot(p.vx, p.vz), n = Math.max(0, v - a * dt); if (v > 1e-4) { p.vx *= n / v; p.vz *= n / v; } };
    switch (p.state) {
      case 'move': {
        if (p.leap > 0.05 && p.leap < 0.46) break;      // in the air: nothing to push against
        let l = hypot(p.wx, p.wz); if (l > 1) { p.wx /= l; p.wz /= l; l = 1; } const r = p.rub, sp = hypot(p.vx, p.vz), foeBall = !!b.owner && b.owner.team !== p.team;
        let top = (p.run ? 8.6 * this.legs(p) : 6.1) * p.speed * (own ? (this.rival(p.team) ? lerp(0.92, 1.0, this.hard) : 0.96) : foeBall && !me ? lerp(0.90, 1.0, this.hard) : 1) * (this.lastMinute ? 1.03 : 1) * (this.phase === 'play' ? 1 : p.run ? 1.05 : 0.8) * (p.daze > 0 ? 0.45 : 1) * (1 - 0.03 * r.press - 0.1 * Math.max(0, -r.edge) * r.press) * (0.88 + 0.12 * r.poise); if (p.shuffle) top = Math.min(top, p.run ? 5.4 : 4.3);
        if (own && l > 0.5 && p.juke < -0.9 && sp > 4.5 && (p.wx * p.vx + p.wz * p.vz) / (l * sp) < 0.55) { p.juke = 0.40; this.emit({ e: 'juke', p }); }
        // his own way plus what a rival's shoulder makes of it; right after a blow the boots slide and it takes a step before he can do anything about it
        const vx = p.wx * top + r.px, vz = p.wz * top + r.pz, g = 0.12 + 0.88 * r.grip; if (p.juke > 0) this.steer(p, vx, vz, 26 * g, 34 * g, 36 * g, dt); else if (me) this.steer(p, vx, vz, 22 * g, 27 * g, (own ? 28 : 30) * g, dt); else this.steer(p, vx, vz, 18 * g, 23 * g, (own ? 22 : 24) * g, dt);
        const v = hypot(p.vx, p.vz); if (p.shuffle) this.turn(p, halfTurn(this, p, Math.atan2(b.x - p.x, b.z - p.z)), 9, 9, dt);
        else if (own && l < 0.15 && (this.dr.guard ?? 0) > 0.5) this.turn(p, this.dr.h, 6, 6, dt);      // he gets his body in between, also while a weight at his back pushes him along
        else if (l > 0.08 || v > 1.2) this.turn(p, Math.atan2(p.vx * 0.55 + p.wx * 3.2, p.vz * 0.55 + p.wz * 3.2), lerp(15, 10, clamp01(v / 8)), lerp(11, 7.5, clamp01(v / 8)), dt);
        else if (p.lookBall && !own && hypot(b.x - p.x, b.z - p.z) > 0.6) this.turn(p, Math.atan2(b.x - p.x, b.z - p.z), 5, 5.5, dt); break;
      }
      case 'kick': {
        if (me && !p.kick!.done && !p.kick!.first /* see `traps` */) recall(this, p); const k = p.kick!, s = this.set?.taker === p, jump = inAir(k.kind) && !k.own; if (p.t < 0 && !s) { this.settle(p, k, dt); break; }
        if (s && byFoot(k.kind) && !k.done && p.t >= 0 && p.t < dt * 1.01 && this.set!.kind !== 'penalty') { const [gx, gz] = stance(p, k); if (hypot(b.x - gx - p.x, b.z - gz - p.z) > 7.5 * k.at + 0.05) p.t = -1e-4; }      // the leg does not swing before he can be beside the ball
        if (k.kind === 'gkthrow' || k.kind === 'gkkick' || k.kind === 'throwin') { slow(k.kind === 'gkkick' && p.t < 0.3 ? 2 : 14); if (k.kind === 'gkkick' && p.t < 0.3) { p.vx += this.dir[p.team] * 9 * dt; } this.turn(p, p.aim, 9, 8, dt); }
        else if (!k.done) {
          if ((k as Nod).live) this.guide(p, k); if (jump) { if (k.bx !== undefined) { const T = Math.max(dt, k.at - p.t + dt), a = 22 * dt, m = dived(p) ? DIVE.TOP : 7.5; p.jx += clamp(clamp((k.bx - p.x) / T, -m, m) - p.jx, -a, a); p.jz += clamp(clamp((k.bz! - p.z) / T, -m, m) - p.jz, -a, a); } /* pushed on the way up he still stretches for it */ p.vx = p.jx; p.vz = p.jz; }
          else { // plant the standing foot beside the ball: the body comes to the ball, never the other way round
            if (!s && !k.first && !k.own) tracks(this, p, k); const set = k.cx !== undefined /* he knows the place already */, [gx, gz] = stance(p, k), roll = s || set ? 0 : 0.8, dx = (k.cx ?? b.x) - gx - p.x, dz = (k.cz ?? b.z) - gz - p.z, left = Math.max(BODY.BRAKE, k.at - p.t), q = hypot(dx, dz), v = set ? Math.min((2 * q) / left, Math.max(5.5, hypot(p.vx, p.vz))) /* on the run, and braking into the last step */ : Math.min(q / left, s ? 7.5 : 5.5); ax = b.vx * roll + (q > 0.02 ? (dx / q) * v : 0); az = b.vz * roll + (q > 0.02 ? (dz / q) * v : 0); acc = BODY.RUSH;
            const w = hypot(ax, az), top = clamp(hypot(p.vx, p.vz), 8.8, 9.8); if (!s && w > top) { ax *= top / w; az *= top / w; }      // nobody runs faster than he can
          }
          this.turn(p, p.aim, 18, s ? 15 : jump ? BODY.TWIST : BODY.SPIN, dt);
        } else { if ((k as Nod).live) this.guide(p, k); slow(k.kind === 'bicycle' ? 6 : dived(p) ? skid(p.t - k.at) : k.kind === 'header' ? 7 : k.drive === undefined ? 9 : carryOn(p, k, dt)); this.turn(p, p.aim, 12, 10, dt); }
        if (k.lost && p.t > k.at + 0.17) { const s = k.lost; k.lost = 0; if (s > 0.44) { this.knock(p, p.vx, p.vz, s, false, null); break; } p.daze = 0.4; }
        if (!k.done && p.t >= k.at) { // the foot does not get there: one more step
          const D = own ? hypot(b.x - p.x, b.z - p.z) : 0; if (k.own && D > 1.15) { const c = this.asks(p); if (c) c.fine = k.fine; this.startKick(p, 'shot', k.power, k.ax, k.az, null); break; } if (!k.own && byFoot(k.kind) && D > BODY.REACH + 0.06) { p.t = -1; break; } this.release(p);
        }
        const goes = me ? hypot(p.wx, p.wz) > 0.3 : this.manned(p.team) && this.slot[p.id]?.run?.way === 'on' /* he has played a one-two with a person and is off for the return: his leg is down as soon as that one's */, quick = goes && k.done && (k.kind === 'pass' || k.kind === 'through' ? p.t > k.at + 0.14 : k.drive !== undefined && k.forced! < 0.35 && p.t > k.at + 0.46);      // after a clean shot he may go for the second ball as soon as his leg is down
        if (p.t > k.tot || quick) { p.kick = null; if (!p.idx) p.cool = 0.4; this.setState(p, 'move', ''); } break;
      }
      case 'slide': { slow(brake(p.t)); this.rescue.slides(p, dt); if (p.t < 0.62 && hypot(p.vx, p.vz) > 2.5) this.slideContact(p); if (p.state === 'slide' && p.t > 1.12) this.setState(p, 'move', ''); break; }
      case 'block': { if (p.t < 0) slow(16); else if (p.t < 0.3) { ax = p.jx; az = p.jz; acc = 40; } else slow(13); this.turn(p, p.aim, 14, 12, dt); if (p.t > p.lock) { this.setState(p, 'move', ''); p.cool = 0.1; } break; }
      case 'jump': { slow(14); if (p.t > p.lock) this.setState(p, 'move', ''); break; }
      case 'charge': {
        const S = p.clip.startsWith('barge'); if (S) { const v = hypot(p.vx, p.vz) || 1; this.steer(p, (p.vx / v) * Math.min(v, 8.4 * p.speed), (p.vz / v) * Math.min(v, 8.4 * p.speed), 10, 12, 12, dt); } else slow(p.slideHit ? 12 : 5);      // a shoulder is thrown on the run and he runs on, a lunge stops him
        if (!S && p.t > 0.05 && p.t < 0.32 && !p.slideHit) this.chargeContact(p); if (p.state !== 'charge') break;      // where a shoulder lands is seen when everybody has moved
        if (S ? p.t > (p.slideHit ? 0.3 : 0.36) : p.t > 0.46) { this.setState(p, 'move', ''); p.prey = null; if (!p.slideHit) { if (S) this.clinch.whiff(p); else p.cool = 0.4; } } break;
      }
      case 'down': {
        const M = p.clip.endsWith('_M') ? '_M' : ''; slow(p.clip.startsWith('stumble') || p.clip.startsWith('trip') ? 5 : p.t < 0.3 ? 3 : 10);
        if (p.clip.startsWith('pain')) { p.hurt = Math.max(0.001, p.hurt - dt); if (p.hurt < 0.01 && this.phase !== 'dead') { this.setState(p, 'down', 'rise' + M); p.lock = 0.92; p.hurt = 0; } break; }
        if (p.hurt > 0) { if (p.t > 0.6) { this.setState(p, 'down', 'pain' + M); p.lock = 99; } break; }
        if (p.t > p.lock) { this.setState(p, 'move', ''); p.blow = null; p.cool = 0.15; } break; }
      case 'dive': { flight(this, p, dt); if (p.t > p.lock) { p.save = null; this.setState(p, own ? 'hold' : 'move', own ? 'gk_hold' : ''); p.lock = 0; } break; }
      case 'hold': { const [wx, wz] = walks(this, p); this.steer(p, wx * 3.4, wz * 3.4, 12, 14, 14, dt); this.turn(p, hypot(p.wx, p.wz) > 0.3 ? Math.atan2(p.wx + this.dir[p.team] * 1.2, p.wz) : this.dir[p.team] > 0 ? Math.PI / 2 : -Math.PI / 2, 5, 4, dt); break; }
      case 'throw': { if (!this.set) this.setState(p, 'move', ''); break; }
      case 'trick': [ax, az] = tread(this, p, dt); acc = 44; break;
      case 'emote': { if (this.so) fromSpot(this, p); this.steer(p, p.wx * 6, p.wz * 6, 12, 14, 16, dt); if (hypot(p.wx, p.wz) > 0.1) this.turn(p, Math.atan2(p.wx, p.wz), 8, 8, dt); break; }
    }
    if (acc > 0) { const dx = ax - p.vx, dz = az - p.vz, l = hypot(dx, dz), m = acc * dt; if (l <= m) { p.vx = ax; p.vz = az; } else { p.vx += (dx / l) * m; p.vz += (dz / l) * m; } }
    const v = hypot(p.vx, p.vz); p.x += p.vx * dt; p.z += p.vz * dt; const back = v > 0.4 && (p.vx * Math.sin(p.face) + p.vz * Math.cos(p.face)) / v < -0.35; p.ph = cycle(p.ph + ((v * dt) / (stride(v) * BIG)) * (back ? -1 : 1));
    p.x = clamp(p.x, -F.HX - 5, F.HX + 5); p.z = clamp(p.z, -F.HZ - 4, F.HZ + 4);
    if (Math.abs(p.x) > F.HX - 0.2 && Math.abs(Math.abs(p.z) - F.GW) < 0.4) p.z += Math.sign(Math.abs(p.z) - F.GW || 1) * Math.sign(p.z) * dt * 3;      // the goal frame keeps bodies out
  }
  /** a man on the ground takes room: head and feet of whoever slides or lies */
  private lying(p: Pl): [number, number, number, number] | null {
    const f = p.face, c = p.clip; if (p.state === 'slide') { const x = Math.sin(f), z = Math.cos(f); return p.t < 0.8 ? [p.x - x * 0.35, p.z - z * 0.35, p.x + x * 0.9, p.z + z * 0.9] : null; }
    if (dived(p) ? !p.kick!.done || p.t > p.kick!.tot - 0.35 : p.state !== 'down' || p.t < 0.16 || p.t > p.lock - 0.35 || c.startsWith('stumble') || c.startsWith('trip')) return null; const h = c.startsWith('fallback') ? f + Math.PI : c.startsWith('fallside') || c.startsWith('pain') || c.startsWith('rise') ? f + (c.endsWith('_M') ? -1 : 1) * Math.PI / 2 : f, x = Math.sin(h) * 0.8, z = Math.cos(h) * 0.8; return [p.x + x, p.z + z, p.x - x, p.z - z];
  }
  /** he runs into somebody on the turf: jumps over him at speed, walks round him otherwise */
  private across(q: Pl, g: [number, number, number, number], who: Pl, dt: number) {
    if (q.leap > 0 || (q.state !== 'move' && q.state !== 'emote' && !(q.state === 'slide' && q.t > 0.6))) return; const ux = g[2] - g[0], uz = g[3] - g[1], t = clamp01(((q.x - g[0]) * ux + (q.z - g[1]) * uz) / (ux * ux + uz * uz)), dx = q.x - g[0] - ux * t, dz = q.z - g[1] - uz * t, d = hypot(dx, dz) || 0.01, nx = dx / d, nz = dz / d, c = -(q.vx * nx + q.vz * nz), foe = who.state === 'slide' && who.team !== q.team;
    if (c > 2.6 && q.state === 'move' && q.daze <= 0 && d < 0.3 + c * 0.125) { if (foe && who.lock > (this.rival(q.team) ? 0.1 + this.hard * 0.26 : 0.18) + (who.slideHit ? 0.3 : 0)) return; this.leap(q); return; }
    if (foe || d > 0.42) return; const k = Math.min(0.42 - d, 3 * dt); q.x += nx * k; q.z += nz * k; if (c > 0) { q.vx += nx * c; q.vz += nz * c; }      // whoever goes down at his side goes down on his feet: he steps out from under him, he does not jump there
  }
  private leap(q: Pl) { q.leap = 1e-3; const own = this.ball.owner === q; if (own) this.dr.vy = 3; this.emit({ e: 'leap', p: q, ball: own }); }
  /** a keeper with the ball in his arms is in the way until he stands again; on his side he is as long as any man on the turf. He stays where he is: whoever runs at him brakes as hard as legs can, 70 m/s2, and has to go round. Has the ball been taken right in front of him, the body stops him and not the air before it.
   *  The same goes for a man who has the ball in his hands for a throw-in. `rr` = how near anybody gets to him while he is on his feet */
  private pullUp(q: Pl, k: Pl, rr: number, dt: number) {
    const s = k.save, flat = s && (s.kind === 'low' || s.kind === 'mid' || s.kind === 'top' || s.kind === 'smother') ? 1 - smooth(s.land + 0.45, k.lock, k.t) : 0, h = 0.8 * flat, ux = Math.cos(k.face), uz = -Math.sin(k.face);
    const rx = q.x - k.x, rz = q.z - k.z, t = clamp(rx * ux + rz * uz, -h, h), dx = rx - ux * t, dz = rz - uz * t, d = hypot(dx, dz) || 0.01, nx = dx / d, nz = dz / d, gap = d - lerp(rr, 0.42, flat), c =-(q.vx * nx + q.vz * nz);
    if (gap < 0 && c > -3) { const w = Math.min(-gap, (3 + c) * dt); q.x += nx * w; q.z += nz * w; }      // too close already when the gloves closed: walked off, never jumped, and whoever is on his way out needs no help
    if (c > 0 && c * c > 80 * gap) { const v = gap > 0 ? Math.min(c, (c * c * dt) / (2 * gap), 70 * dt) : c; q.vx += nx * v; q.vz += nz * v; }
  }
  /** on his feet with the ball in his hands he stands his ground. They touch where any two men touch, but whoever ran into him pays for it: he is stopped at his chest and can lean on him there, even keep him from walking on. All the keeper loses is speed of his own, nobody gives him any: he is neither moved back nor turned off his way */
  private leanOn(q: Pl, k: Pl, rr: number, dt: number) {
    const dx = q.x - k.x, dz = q.z - k.z, d = hypot(dx, dz), nx = dx / d, nz = dz / d, on = k.vx * nx + k.vz * nz, c = on - q.vx * nx - q.vz * nz, w = Math.min(rr - d, (d < 0.5 ? 5 : 1.8) * dt); q.x += nx * w; q.z += nz * w; if (c <= 0) return;
    const s = c * 0.6, m = clamp(on, 0, s / 2) / (hypot(k.vx, k.vz) || 1), r = s - m * on; k.vx -= k.vx * m; k.vz -= k.vz * m;
    const f = clamp((q.vz - k.vz) * nx - (q.vx - k.vx) * nz, -s / 2, s / 2); q.vx += nx * r + nz * f; q.vz += nz * r - nx * f;      // shirt against shirt: as long as he puts his weight on him he does not slip round to the ball
    if (c > 3) this.clinch.blow(q, nx, nz, 0, clamp((c - 3) * 0.08, 0.05, 0.5));      // at a run his trunk feels it too
  }
  /** he stands at the line with the ball in his hands for a throw-in, null = nobody does. As soon as it has left them he is a man like any other */
  private get thrower(): Pl | null { const s = this.set; return this.phase === 'setpiece' && s?.kind === 'throwin' && s.ready ? s.taker : null; }
  /** metres a team-mate can still be pushed along (nx, nz) in this step: with the way his own legs have made in it he gets no further than APART allows */
  private slack(p: Pl, nx: number, nz: number, dt: number) { const s = this.stood[p.id], x = p.x - s.x, z = p.z - s.z, on = x * nx + z * nz, most = APART * dt; return Math.max(0, Math.sqrt(Math.max(0, on * on + most * most - x * x - z * z)) - on); }
  private collide(dt: number) {
    const P = this.ps, o = this.ball.owner, K = o && this.inHands(o) ? o : null, T = this.thrower, L =P.map((p) => (p.off ? null : this.lying(p))); for (let i = 0; i < 22; i++) for (let j = i + 1; j < 22; j++) {
      const a = P[i], b = P[j], dx = b.x - a.x, dz = b.z - a.z; if (a.off || b.off || Math.abs(dx) > 2.4 || Math.abs(dz) > 2.4) continue; const d = hypot(dx, dz), la = L[i], lb = L[j];
      if (la && lb) { if (d < 0.8 && d > 1e-4 && a.t > 0.3 && b.t > 0.3) { const k = Math.min((0.8 - d) * 0.5, 1.1 * dt) / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; } continue; }
      if (la) { this.across(b, la, a, dt); continue; } if (lb) { this.across(a, lb, b, dt); continue; }
      if (a.leap > 0 || b.leap > 0 || a.state === 'slide' || b.state === 'slide' || a.state === 'down' || b.state === 'down') continue;
      const man = a === K ? b : b === K ? a : null;      // whoever is at the keeper who has it in his hands
      if (a.state === 'dive' || b.state === 'dive') { if (K && man && K.state === 'dive') this.pullUp(man, K, RUB.GAP, dt); continue; }      // without the ball nobody gets in the way of a save
      const foes = a.team !== b.team, rr = foes ? this.clinch.gap(a, b) : room(this, a, b, 0.95);
      if (T && (a === T || b === T)) { this.pullUp(a === T ? b : a, T, rr, dt); continue; }
      if (d > rr || d < 1e-4) continue; if (K && man) { this.leanOn(man, K, rr, dt); continue; } const nx = dx / d, nz = dz / d, vr = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (foes) { // rivals share their speed along the line between them, by weight; what is left of the overlap is walked off, never jumped
        const ma = this.clinch.mass(a, b), mb = this.clinch.mass(b, a), M = ma + mb, h = Math.min(rr - d, (d < 0.5 ? 5 : 1.8) * dt) / M; a.x -= nx * h * mb; a.z -= nz * h * mb; b.x += nx * h * ma; b.z += nz * h * ma;
        if (vr < 0) { if (vr < -3) this.clinch.bump(a, b, nx, nz, -vr); const q = (vr * (a.rub.foe === b ? 1 : 0.6)) / M; a.vx += nx * q * mb; a.vz += nz * q * mb; b.vx -= nx * q * ma; b.vz -= nz * q * ma; } continue;
      }
      const k = Math.min((rr - d) * 0.5, 5 * dt) / d /* one of them gets up right under the other: they walk apart, they do not jump */, wa = o === a ? 0.4 : 1, wb = o === b ? 0.4 : 1, ka = Math.min(k, this.slack(a, -nx, -nz, dt) / (d * wa)), kb = Math.min(k, this.slack(b, nx, nz, dt) / (d * wb));
      a.x -= dx * ka * wa; a.z -= dz * ka * wa; b.x += dx * kb * wb; b.z += dz * kb * wb; if (vr < 0) { const q = vr * 0.35; a.vx += nx * q * wa; a.vz += nz * q * wa; b.vx -= nx * q * wb; b.vz -= nz * q * wb; }      // bodies have weight
    }
  }

  // ------------------------------------------------------------------ possession
  /** whose pass is on its way. Only `stats` asks: `chain` and what a pass is worth for the meter go by `lastPassFrom`, which throw-ins and crosses have no part in */ private passBy: Pl | null = null;
  /** The first one who touches it decides, whatever becomes of the ball after him: `p` has it or strikes it as it comes, null = it has only come off somebody. It has got there if he is another man of the passer's side */
  private settlePass(p: Pl | null) { const by = this.passBy; this.passBy = null; if (by && p && p !== by && p.team === by.team) this.stats.passOk[by.team]++; }
  /** a pass has found its man, whether he stops it or plays it on first time */
  private arrived(p: Pl) { const f = this.lastPassFrom; if (f && f.team === p.team && f !== p) { const n = ++this.chain[p.team]; this.spark.came(p); if (n > 1) this.emit({ e: 'chain', p, n }); } this.lastPassFrom = null; }
  /** how the ball came to the man who has it, m/s; 0 when he has taken it off somebody's foot */ private brought = { x: 0, z: 0 };
  gain(p: Pl, force = false) {
    const b = this.ball; if (b.owner === p) return; if (!this.rules.touch(p)) return; this.brought = force ? { x: 0, z: 0 } : { x: b.vx, z: b.vz }; const prev = b.lastTeam, c = force ? null : this.who(p); this.opening = null;
    this.arrived(p); if (force) p.juke = 0.35; this.soft = force ? null : meet(this, p, this.flown);
    const h =Math.atan2(b.x - p.x, b.z - p.z); this.dr = { u: 0.55, T: 0.3, h: hypot(b.x - p.x, b.z - p.z) > 0.25 ? h : p.face, push: 0.1 /* metres it jumps off his foot */, side: p.left ? 1 : -1, vy: this.soft ? CUSHION.HOPS[p.trap!.part] : b.y > 1.0 ? 0.7 : b.y > 0.4 ? 1.3 : 0, first: true, by: p, ...(this.dr.by === p && { idle: this.dr.idle, stood: this.dr.stood }) }; if (p.trap) { p.trap.done = true; p.trap.dt = 0; }
    b.owner = p; b.last = p; b.lastTeam = p.team; b.target = null; b.hot = 0; b.curl = b.lift = b.wob = 0; b.shot = null; p.ownT = 0; p.think = 0.12; p.shield = 0; if (prev !== p.team || force) p.pressT = 0; this.chain[1 - p.team] = 0; this.people.got(p);
    if (c?.man === p && !c.wants && p.state === 'move') this.opening = openUp(this, p, c.mx, c.mz, c.sprint);      // his arrows, held for this man: somebody he has only just been given takes it close, and so does whoever has a button down
    if (!this.who(p)) this.rescue.leave(p); if (this.soft && !this.opening) sendOn(this, p);
  }

  // ------------------------------------------------------------------ ball
  /** a boot, a head or a hand has sent it away in this very step, see `release` */ private struck = false; /** the same, or a tackle has knocked it away: it is still at that boot, nobody else has met it on its new way yet */ sent = false;
  /** the share of this step that was over when gloves or a waiting forehead turned the ball: its new way begins there and gets only what is left */ spent = 0;
  /** seconds of this step it has flown the way it goes now, none while it is held or struck: nobody has met it any earlier than that */ private flown = 0;
  private moveBall(dt: number) {
    const b = this.ball, o = b.owner, left = dt * (1 - this.spent), struck = this.struck; this.spent = this.flown = 0; this.struck = this.sent = false; if (b.shot) b.shot.t += dt;      // over with this step, whatever becomes of the ball: a keeper may have closed his hands on it at the very boot, and the next strike is a new one
    if (this.set && (this.phase === 'setpiece' || this.phase === 'kickoff')) { const s = this.set; if (s.kind === 'throwin' && s.ready) { b.x = s.taker.x; b.z = s.taker.z - Math.sign(s.z) * 0.1; b.y = 2.15; } else if (s.kind === 'drop') { b.x = s.x; b.z = s.z; b.y = 1.02; } else if (s.ready) { b.x = s.x; b.z = s.z; b.y = F.BALL; } b.vx = b.vy = b.vz = 0; return; }
    if (o) {
      if (o.off || o.state === 'down') { b.owner = null; return; } if (o.state !== 'move' || this.opening?.by !== o) this.opening = null; if (o.state !== 'move' || this.soft?.by !== o) this.soft = null;
      const X = b.x, Z = b.z, put = (x: number, y: number, z: number) => { b.vx = (x - X) / dt; b.vz = (z - Z) / dt; const v = hypot(b.vx, b.vz); if (v > 14) { b.vx *= 14 / v; b.vz *= 14 / v; } b.vy = 0; b.x = x; b.y = y; b.z = z; };
      if (!o.idx && (o.state === 'hold' || o.state === 'dive' || (o.state === 'kick' && (o.kick?.kind === 'gkthrow' || o.kick?.kind === 'gkkick')))) { // in the hands; the picture puts it exactly between them
        const fx = Math.sin(o.face), fz = Math.cos(o.face), s = o.save; if (o.state === 'dive' && s) { const low = s.kind === 'low' || s.kind === 'mid' || s.kind === 'top' || s.kind === 'tip', u = smooth(0, 0.4, o.t - s.hit), rise = low ? smooth(s.land + 0.45, o.lock, o.t) : u, tx = low ? lerp(o.x + 0, o.x + fx * 0.34, rise) : o.x + fx * 0.34, tz = low ? lerp(o.z + s.side * 0.72, o.z + fz * 0.34, rise) : o.z + fz * 0.34, ty = low ? lerp(0.3, 1.1, rise) : 1.1; put(lerp(s.x, tx, u), lerp(s.y, ty, u), lerp(s.z, tz, u)); }
        else { const q = o.kick?.kind === 'gkkick' ? smooth(0.12, o.kick.at, o.t) : 0, pick = o.clip === 'gk_pick' ? smooth(0.1, 0.4, o.t) : 1 /* only one off the grass has to come up, one he has caught is there */; put(...this.scoop(o, lerp(0.34, 0.66, q), lerp(lerp(F.BALL, 1.12, pick), 0.42, q), dt)); } return;
      }
      if (o.state === 'trick') { roll(this, o, dt); this.bounds(); return; }      // it begins with the ball where it is, often a good step ahead of him
      if (o.state === 'kick') {
        const K = o.kick!, free = K.own || o.t < 0; if (o.t < 0 && hypot(b.x - o.x, b.z - o.z) < BODY.REACH) { this.dr.free = 0; drag(this, o, K, dt); } else { const [n] = check(this, o, dt); b.vx *= n; b.vz *= n; } b.x += b.vx * dt; b.z += b.vz * dt;
        if (free) { this.dr.vy -= G * 1.15 * dt; b.y = Math.max(K.own ? 0.4 : F.BALL, b.y + this.dr.vy * dt); if (b.y <= F.BALL) this.dr.vy = 0; } else b.y += (F.BALL - b.y) * (1 - Math.exp(-dt * 14)); b.vy = 0; if (hypot(b.x - o.x, b.z - o.z) > (o.t < 0 ? 2.6 : 1.7) /* he has pushed it ahead of him and runs after it to strike it */) b.owner = null; this.bounds(); return;
      }
      if (this.soft) sink(this, this.soft, dt); else if (this.opening) this.rollOn(o, this.opening, dt); else { dribble(this, o, dt); settle(this, o, dt); } if (hypot(b.x - o.x, b.z - o.z) > 2.6) b.owner = null; this.bounds(); return;
    }
    if (struck) return;      // for one step boot and ball are together: that is the picture the impact freezes
    const n = 2, h = left / n; for (let i = 0; i < n; i++) { this.fly(b, h, true); if (this.goalCheck()) return; } this.flown = left; this.touches(); if (this.phase === 'play') this.bounds();
  }
  /** The keeper's hands hold it `out` metres in front of him, `y` metres up. One he has only just picked up may still lie beside him or behind his heels: they take it round him to there, not through him and no faster than SCOOP.PACE. Where it is after this step */
  private scoop(o: Pl, out: number, y: number, dt: number): [number, number, number] {
    const b = this.ball, s = this.stood[o.id], x = b.x - s.x, z = b.z - s.z, r = hypot(x, z), most = r > SCOOP.REACH ? Infinity : SCOOP.PACE * dt, to = (from: number, end: number, m = most) => (Math.abs(end - from) <= m ? end : from + Math.sign(end - from) * m);
    const at = Math.atan2(x, z), left = wrapPi(o.face - at), m = most / Math.max(r, 0.1), h = Math.abs(left) <= m ? o.face : at + Math.sign(left) * m, d = to(r, out); return [o.x + Math.sin(h) * d, to(b.y, y), o.z + Math.cos(h) * d];
  }
  /** it goes along with him and his foot takes it to (tx, tz), `pull` = how eagerly. A foot fetches it no faster than 10 m/s, also the one that has just won it or begins a trick.
   *  A body that runs into him changes his pace when he has made his step already: the ball goes with the new one, he has gone with the old one. Both together can be more than a leg does, and then the foot gives way: seen from him it never gets to 12 m/s */
  fetch(o: Pl, tx: number, tz: number, pull: number, dt: number) {
    const b = this.ball, k = 1 - Math.exp(-dt * pull), rx = (tx - b.x - o.vx * dt) * k, rz = (tz - b.z - o.vz * dt) * k, m = Math.min(1, (10 * dt) / (hypot(rx, rz) || 1)); b.vx = o.vx + (rx * m) / dt; b.vz = o.vz + (rz * m) / dt;
    const s = this.stood[o.id], qx = b.vx - (o.x - s.x) / dt, qz = b.vz - (o.z - s.z) / dt, q = hypot(qx, qz); if (q > 11.9) { const over = 1 - 11.9 / q; b.vx -= qx * over; b.vz -= qz * over; } b.x += b.vx * dt; b.z += b.vz * dt;
  }
  /** it drops off chest or thigh by its own weight */
  drop(dt: number) { const b = this.ball, D = this.dr; b.vy = 0; if (b.y > F.BALL + 0.005 || D.vy > 0) { D.vy -= G * 1.15 * dt; b.y += D.vy * dt; if (b.y <= F.BALL) { b.y = F.BALL; D.vy = D.vy < -3 ? -D.vy * 0.3 : 0; } } else b.y = F.BALL; }
  /** Between his first touch and the second the ball is on its own: turf and air slow it down, no foot does. When he has caught up with it he runs on with it from there */
  private rollOn(o: Pl, T: Opening, dt: number) {
    const b = this.ball, D = this.dr; T.t += dt; if (b.y <= F.BALL + 0.02) { const v = hypot(b.vx, b.vz), k = v > 0 ? Math.max(0, 1 - (this.fric() * dt) / v) : 0; b.vx *= k; b.vz *= k; } b.x += b.vx * dt; b.z += b.vz * dt; this.drop(dt);
    const dx = b.x - o.x, dz = b.z - o.z, gap = hypot(dx, dz), v = hypot(o.vx, o.vz); if (gap > 0.1) D.h = Math.atan2(dx, dz); if (rolls(this, o, T)) return;
    this.opening = null; D.first = false; D.u = 0.6; D.T = 0.3; D.push = clamp((gap - 0.46 - v * 0.014) / 0.85, 0, 0.9);      // 0.85 = what `dribble` makes of a push at u = 0.6: it goes on from where the ball is
  }
  /** a copy of the ball to look ahead with; nobody can foresee a wobble */
  ghost(netFlight = false): Free {
    const b = this.ball, q: Free = { x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, curl: b.curl, lift: b.lift };
    // On a tight corner the last few centimetres decide which panel will
    // return the shot. The goal camera can follow the knuckleball exactly
    // without giving the players any extra foresight.
    if (netFlight) {
      q.netStroke = b.netStroke;
      if (b.wob) { q.wob = b.wob; q.drift = { t: this.wobT, offset: this.wobO }; }
    }
    return q;
  }
  /** launch the ball so that it is at (tx, ty, tz) after T seconds, with drag and whatever spin it has been given; no faster forward than `most`, then it comes down short */
  private launch(tx: number, ty: number, tz: number, T: number, most = Infinity) {
    const b = this.ball, n = Math.max(2, Math.round(T * 60)), h = T / n; b.vx = (tx - b.x) / T; b.vz = (tz - b.z) / T; b.vy = (ty - b.y) / T + 0.5 * G * T;
    for (let k = 0; k < 4; k++) { const q = this.ghost(); for (let i = 0; i < n; i++) this.glide(q, h); b.vx += (tx - q.x) / T; b.vy += (ty - q.y) / T; b.vz += (tz - q.z) / T; }
    const u = most / hypot(b.vx, b.vz); if (u < 1) { b.vx *= u; b.vz *= u; }
  }
  /** a ball in the air: weight, drag, spin */
  private glide(b: Free, h: number) {
    const sp = hypot(b.vx, b.vz), k = 1 - AIR * hypot(sp, b.vy) * h; if (sp > 1) { const c = (b.curl * h) / sp, vx = b.vx; b.vx += -b.vz * c; b.vz += vx * c; } b.vx *= k; b.vz *= k; b.vy *= k; const g = G - b.lift * Math.min(1, sp / 16);
    b.x += b.vx * h; b.z += b.vz * h; b.y += b.vy * h - 0.5 * g * h * h; b.vy -= g * h; b.curl *= 1 - h * 0.5; b.lift *= 1 - h * 0.4;
  }
  /** shared integrator, also used for prediction */
  fly(b: Free, h: number, real: boolean) {
    const sp = hypot(b.vx, b.vz), R = F.BALL, x0 = b.x, y0 = b.y, z0 = b.z;
    if (b.y > R + 0.02 || b.vy > 0.6) this.glide(b, h); else { if (b.curl && sp > 1) { const c = (b.curl * h) / sp, vx = b.vx; b.vx += -b.vz * c; b.vz += vx * c; b.curl *= 1 - h * 0.7; } b.vy -= G * h; b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h; }
    const wob = real ? this.ball.wob : b.drift && b.wob;
    if (wob && sp > 6) {
      const t = (b.drift?.t ?? this.wobT) + h, o = wob * Math.min(1, t * 2.2) * Math.sin(t * 10.5);
      const d = o - (b.drift?.offset ?? this.wobO);
      if (b.drift) { b.drift.t = t; b.drift.offset = o; } else { this.wobT = t; this.wobO = o; }
      b.x += (-b.vz / sp) * d; b.z += (b.vx / sp) * d;
    }
    if (b.y < R) {
      if (real) this.thrown = false; b.y = R; if (b.vy < -1.3) { if (real) this.emit({ e: 'bounce', v: -b.vy }); b.vy *= lerp(-0.56, -0.44, this.wet); const f = clamp(0.88 - b.lift * 0.025, 0.7, 0.97), v = hypot(b.vx, b.vz), c = v > 1 ? clamp((b.curl * lerp(BREAK.DRY, BREAK.WET, this.wet)) / v, -BREAK.MOST, BREAK.MOST) : 0, vx = b.vx; b.vx = (vx - b.vz * c) * f; b.vz = (b.vz + vx * c) * f; b.curl *= 0.4; b.lift = 0; if (real) this.ball.wob = 0; else if (b.drift) b.wob = 0; }
      else { b.vy = 0; const d = this.fric() * h; if (sp > d) { const k = 1 - d / sp; b.vx *= k; b.vz *= k; } else b.vx = b.vz = 0; }
    }
    if (!real) return;
    if (Math.abs(b.x) > F.HX - 1) { // the goal: a ball behind the line stays on the side of the netting it was on, any other one has come through the mouth or past it. Whether it counts makes no difference to it
      const from: Turn = { x: x0, y: y0, z: z0 }, was = inNet(from); if (frame(from, b, h) > 3) this.offWood(from.bar);
      if (Math.abs(b.x) > F.HX) { const within = Math.abs(x0) > F.HX ? was : entered(from, b); if (net(from, b, within)) this.emit({ e: 'net' }); }
    }
    const ax = Math.abs(b.x), s = Math.sign(b.x); if (b.y < 1.05) { if (boards(x0, y0, z0, b, h) > 1) this.emit({ e: 'board' }); } // any higher and it clears the boards. The match camera goes after it: no deeper into the rows than the lens may follow
    else { if (ax > F.HX + 15) { b.vx *= -0.2; b.x = s * (F.HX + 15); } if (Math.abs(b.z) > F.HZ + 14) { b.vz *= -0.2; b.z = Math.sign(b.z) * (F.HZ + 14); } stand(x0, y0, z0, b, h); }
  }
  /** Post or bar. The ball is turned whenever it hits them, but that is only news while it can still go in: not when it comes back out of the net with the goal long given, when it is out or the half is over, or when a kick from the mark has been decided */
  private offWood(bar?: boolean) { const b = this.ball, so = this.so, hot = b.hot > 0; b.hot = 0; b.vy = Math.min(b.vy, CLIMB); this.turnedAt = this.now; this.stray = true; if (so ? so.stage === 'flight' : this.phase === 'play') this.emit({ e: 'post', hot, bar }); if (so && !so.how) { so.how = 'post'; so.since = so.t; } }
  /** a goal: all of the ball is over the line, and in there [10] */
  private goalCheck() {
    const b = this.ball, R = this.rules; if (this.phase !== 'play' || this.inGoal || Math.abs(b.x) < F.HX + F.BALL || !inNet(b)) return false;
    this.comingBack = false; const team = (Math.sign(b.x) === this.dir[0] ? 0 : 1) as 0 | 1; if (this.so) { this.inGoal = true; soGoal(this, true); return true; }
    const sh = this.lastShot, shooter = b.shot?.by ?? (sh && this.now - sh.t < 1.6 && sh.by.team === team && b.last?.team !== team ? sh.by : null), by = shooter ?? b.last ?? this.ps[9], own = by.team !== team;
    // straight from an indirect free kick or a throw-in it does not count: goal kick, or a corner if it was his own goal [13, 15]
    if (R.indirect || (own && R.direct && R.direct !== 'kickoff') || (R.refHit >= 0 && !own)) { const why: Why = R.refHit >= 0 ? 'ref' : ''; this.emit({ e: 'nogoal', why }); b.shot = null; if (why) this.dead('drop', (1 - team) as 0 | 1, this.dir[team] * (F.HX - F.SIXX), 0, 'ref'); else if (own) this.dead('corner', team, Math.sign(b.x) * (F.HX - 0.35), F.HZ - 0.35); else this.dead('goalkick', (1 - team) as 0 | 1, Math.sign(b.x) * (F.HX - F.SIXX), 3.6); return true; }
    this.inGoal = true; this.lastGoal = team; this.score[team]++; if (shooter && !own && this.stats.on[team] === this.onBefore) this.stats.on[team]++; /* also off a defender, but only once: a keeper who has got to it has counted it already */ if (shooter && !own) this.stats.saves[1 - team] = this.savedBefore; /* and what goes in he has not saved */ this.addMeter((1 - team) as 0 | 1, 0.3); const pen = !!b.shot?.pen;
    this.emit({ e: 'goal', team, by, own, hot: b.hot > 0, dist: pen ? 11 : shooter ? this.shotFrom : 0, how: shooter ? this.shotHow : 'shot' /* nobody has shot this one: the last shot was another ball */, pen }); this.emit({ e: 'whistle', n: 1 }); if (R.cards.length && !R.cards.some((k) => k.c === 2 && !k.second)) R.cards = R.cards.filter((k) => k.c === 1); R.adv = null; this.set = null; this.people.clear(); this.setPhase('goal'); return true;
  }
  private wobT = 0; private wobO = 0;
  /** A throw-in leaves the hands behind the line, and a soft one needs more than a step to get over it: until it is in it is not out. That ends when it comes down, turns away or somebody meets it out there [15] */ private thrown = false;
  shotFrom = 0; shotHow: KickKind = 'shot'; lastShot: { by: Pl; t: number } | null = null; /** shots on target his side had before `lastShot`: one more by now, and that one is counted */ private onBefore = 0; /** and the saves of the other side's keeper */ private savedBefore = 0;
  /** the shot a keeper has thrown himself at in vain: when he gets to it after all it fills the meter of the man who shot no more */ dived: Shot | null = null;
  private bounds() {
    const b = this.ball; if (this.phase !== 'play' || this.so) return; const lt = b.owner?.team ?? b.lastTeam, foe = (1 - lt) as 0 | 1;
    const wide = Math.abs(b.z) > F.HZ + F.BALL; if (this.thrown && (!wide || b.vz * b.z >= 0 || Math.abs(b.x) > F.HX + F.BALL || this.rules.direct !== 'throwin')) this.thrown = false;
    if (wide && !this.thrown) { this.dead('throwin', foe, clamp(b.x, -F.HX + 1, F.HX - 1), Math.sign(b.z) * F.HZ); return; }
    if (Math.abs(b.x) > F.HX + F.BALL && !inNet(b)) {
      const s = Math.sign(b.x), defending = (s === this.dir[0] ? 1 : 0) as 0 | 1;
      if (lt === defending) this.dead('corner', (1 - defending) as 0 | 1, s * (F.HX - 0.35), Math.sign(b.z || 1) * (F.HZ - 0.35)); else this.dead('goalkick', defending, s * (F.HX - F.SIXX), Math.sign(b.z || 1) * 3.6); return;
    }
    if (b.owner && Math.abs(b.x) > F.HX + F.BALL) { const o = b.owner; b.owner = null; b.last = o; b.vx = Math.sign(b.x) * 6; this.shotFrom = 0; this.shotHow = 'shot'; this.goalCheck(); }
  }

  /** A hard shot and the men of the other side in its way: the first one it has got to turns it (deflection.ts). True when it did, or the whistle went */
  private blocked(shot: Shot, sp: number): boolean {
    const b = this.ball, R = this.rng; let p: Pl | null = null, c: Contact | null = null; for (const q of this.ps) {
      const guard = q.state === 'block', wall = q.state === 'jump'; if (q.off || q.team === shot.by.team || (guard ? q.slideHit || q.t <= -0.05 || q.t >= 0.62 : (q.state !== 'move' && !wall) || q.cool > 0)) continue;
      const m = wall ? meets(b, q) : contact(b, q, !guard && this.sinceKick < 0.18); if (m && m.t <= 0 && m.out >= -this.flown && !(c && c.t <= m.t)) { p = q; c = m; }
    }
    if (!p || !c) return false; const guard = p.state === 'block'; if (!guard && p.idx && c.by > 0.33 && c.y > 0.85 && R.chance(0.16)) { this.rules.handball(p, p.x, p.z); return true; }
    const back = Math.max(c.t, -this.flown), hot = b.hot > 0, { vx, vz } = b; b.x += vx * back; b.y = Math.max(F.BALL, b.y + b.vy * back); b.z += vz * back; [b.vx, b.vy, b.vz] = deflect(b, p, c, R);      // for the rest of this step it stays at his leg: that is the picture the blow freezes
    this.rules.brush(p); b.last = p; b.lastTeam = p.team; b.target = null; b.hot = 0; b.curl = b.lift = b.wob = 0; p.cool = 0.4; if (guard) p.slideHit = true;
    // It has only taken a touch and still goes for goal: the keeper has to read it anew, the more it has turned the longer that takes him. With any more than that it is a loose ball, wherever it goes
    const turn = Math.abs(wrapPi(Math.atan2(b.vx, b.vz) - Math.atan2(vx, vz))) / TOUCHED, G = turn < 1 && hypot(b.vx, b.vz) > 14 ? this.reach(this.goalX(shot.by.team)) : null; b.shot = null;
    if (G && Math.abs(G.z) < F.GW + 1.5 && G.y < F.GH + 1.5) { const g = this.gk(1 - shot.by.team); g.react = Math.max(g.react - shot.t, lerp(0.04, 0.18, turn)); b.shot = { ...shot, t: 0, on: false, fine: false }; }
    this.emit({ e: 'block', p, by: shot.by, v: sp, hot });
    if (c.square > 0.35 && (hot || !guard)) this.knock(p, (vx - b.vx) * (hot ? 0.09 : 0.04), (vz - b.vz) * (hot ? 0.09 : 0.04), hot ? 0.95 : R.range(0.2, 0.5));      // a ball that only brushes him does not stop him
    return true;
  }
  /** since the goal the ball has turned round, net or post have sent it back towards the field */ private comingBack = false;
  /** The goal has been given and the ball comes back out of it. Nobody plays it any more, but it does not go through anybody either: not through the keeper on the turf, not through the man who has followed it in. He has only been in its way: no news, no dice, nothing for the book.
   *  As long as it is still on its way into the net it is let alone, a goal that has been given does not end on the line */
  private offBodies() {
    const b = this.ball; if (b.vx * b.x < 0) this.comingBack = true; if (!this.comingBack || b.owner) return; let who: Pl | null = null, back = 0, give = 0, slip = 0, n: V = [0, 0, 0];
    for (const p of this.ps) { // whoever it has got to first
      if (p.off || Math.abs(p.x - b.x) > 1.5 || Math.abs(p.z - b.z) > 1.5) continue; const L = this.lying(p) ?? laid(p), [x, z, X, Z] = L ?? [p.x, p.z, p.x, p.z], thick = L ? LYING.SKIN : REFLEX.SKIN, tall = L ? LYING.TALL : REFLEX.CROWN;
      // A hard return can travel farther than the player's radius in one
      // frame. Sweep up to the first contact, even if the ball has already
      // passed the nearest point by the end of the frame.
      const ux = X - x, uz = Z - z, length2 = ux * ux + uz * uz || 1;
      let t = this.flown;
      for (let i = 0; i < 8 && t >= back; i++) {
        const rx = b.x - b.vx * t - x, rz = b.z - b.vz * t - z;
        const on = clamp01((rx * ux + rz * uz) / length2);
        const dx = rx - ux * on, dz = rz - uz * on, dy = Math.max(0, b.y - b.vy * t - tall + thick);
        const d = hypot(dx, dy, dz) || 1e-6, closing = -(b.vx * dx + b.vy * dy + b.vz * dz) / d;
        if (d <= thick + 1e-5) {
          if (closing + (p.vx * dx + p.vz * dz) / d <= 0) break;
          who = p; back = t; give = L ? LYING.GIVE : REFLEX.BOUNCE; slip = L ? LYING.SLIP : REFLEX.SLIP;
          n = [dx / d, dy / d, dz / d]; break;
        }
        if (closing <= 0) break;
        t -= (d - thick) / closing;
      }
    }
    if (!who) return; const x = b.x - b.vx * back, y = Math.max(F.BALL, b.y - b.vy * back), z = b.z - b.vz * back; if (Math.abs(x) <= F.HX || inNet({ x, y, z })) { b.x = x; b.y = y; b.z = z; } /* back to where it has met him, unless that is on the other side of the netting */
    [b.vx, b.vy, b.vz] = off(b, n, who.vx * n[0] + who.vz * n[2], give, slip); b.curl = b.lift = b.wob = 0;
  }
  /** a loose ball meets somebody */
  private touches() {
    if (this.inGoal) { this.offBodies(); return; } const b = this.ball, R = this.rng; if (this.phase !== 'play') return; const sp = hypot(b.vx, b.vy, b.vz); for (const t of [0, 1]) { const g = this.gk(t); if (!g.off && keeperTouch(this, g)) return; } if (this.so) return;
    const r0 = this.refs[0]; if (!this.pk && b.y < 1.9 && sp > 5 && this.sinceKick > 0.12 && hypot(b.x - r0.x, b.z - r0.z) < 0.34 && this.rules.refHit < 0) { const a = Math.atan2(b.x - r0.x, b.z - r0.z) + R.range(-0.7, 0.7); b.vx = Math.sin(a) * sp * 0.4; b.vz = Math.cos(a) * sp * 0.4; b.shot = null; this.rules.refHit = b.lastTeam; this.emit({ e: 'land', p: b.last ?? this.ctrl, v: sp }); return; }
    const to = b.target, past = to && this.manned(to.team) && b.lastTeam === to.team && this.lastPassFrom && (to.x - b.x) * b.vx + (to.z - b.z) * b.vz > 1.5 * sp && sp > 5 ? to : null;      // a person's pass on its way past one of his own: he has seen whom it is for and lets it run
    const shot = sp > 14 ? b.shot : null; if (shot && this.blocked(shot, sp)) return;
    if (this.turnedAt === this.now) return;      // it has only just come off somebody or the post, and for this step it is still there: whoever is next to him meets it in the next one, on its new way
    let best: Pl | null = null, bs = 1e9, bd = 0; const seen = this.now - this.turnedAt, own = letsBy(this, b.lastTeam) || (this.stray && seen < REFLEX.BLIND) /* off his own keeper's gloves it surprises him as much as anybody */, climb = seen < REFLEX.BLIND ? Math.max(0, b.vy) / 60 : 0;      // still in front of his chest a step ago
    for (const p of this.ps) {
      if (shot && p.team !== shot.by.team) continue;      // it has gone past him
      if (own && p.team === b.lastTeam) { // nobody stretches a leg for it, but whoever has not got out of its way is hit by it
        const m = p.off || p.state !== 'move' || p === b.last || b.y > REFLEX.CROWN ? null : impact(b, p); if (!m || m.by > REFLEX.SKIN || m.t > 0 || Math.max(m.t, m.mid) <= -this.flown) continue; if (this.rules.touch(p)) this.hits(p, m); return;
      }
      if (p.state === 'block' && !p.off && !p.slideHit && b.shot && p.team !== b.lastTeam && b.y < 1.5 && p.t > -0.05 && p.t < 0.62) { const d = hypot(b.x - p.x, b.z - p.z), wide = p.t > 0.08 ? 0.66 : 0.45; if (d < wide && d - 2 < bs) { bs = d - 2; bd = d; best = p; } continue; }
      const foe = p.team !== b.lastTeam; if (p.off || p.state !== 'move' || p.cool > 0 || b.y > 1.45 + (foe ? climb : 0) || (this.rules.flagged(p) && b.target !== p)) continue; const d = hypot(b.x - p.x, b.z - p.z), mine = b.target === p, me = !!this.who(p); if (past && !foe && !mine && !me) continue;
      let r = mine ? 1.12 : foe ? clamp(1.05 - sp * 0.026, 0.46, 0.86) : 0.86; if (me && !mine) r += 0.12; if (foe && this.sinceKick < 0.18) r = 0.34; if (d > (b.y > 0.45 ? Math.min(r, reaches(b.y, p.trap?.part)) : r)) continue; if (d > (b.y > 0.45 ? within(b.y) : 0.52) && (p.x - b.x) * (b.vx - p.vx) + (p.z - b.z) * (b.vz - p.vz) > 0) continue; /* still on its way to him */ const s = d - (mine ? 0.5 : 0) - (me ? 0.15 : 0); if (s < bs) { bs = s; bd = d; best = p; }
    }
    if (!best) return; const p = best, foe = b.lastTeam !== p.team || (this.stray && seen < REFLEX.FREE) /* nobody has played it to him */, mine = b.target === p;
    const m = foe && seen < REFLEX.FREE && (b.y > REFLEX.HIP || this.climbs(p) > REFLEX.HIP) && !R.chance(wits(seen)) ? impact(b, p) : null; if (m) { this.hits(p, m); return; }      // nobody kills a ball on his chest that he has not seen coming, and it does not climb through him either
    if (foe && !mine && sp > 9.5 && !R.chance(clamp(0.98 - (sp - 9.5) * 0.045 - bd * 0.25 + (p.skill - 0.75) * 0.5, 0.2, 0.95))) { this.toe(p, sp); return; }
    const way = this.who(p) ? null : this.rescue.away(p); if (way) { this.toe(p, sp, way); return; }
    if (b.y > 0.5 || sp > 9) this.emit({ e: 'trap', p }); this.gain(p);
  }

  // ------------------------------------------------------------------ in the air
  /** the strike falls into the very step in which the ball gets there (men move before the ball does) */
  private meet(p: Pl, T: number) { const k: Swing = p.kick!, L = T + 1 / 60 - 1e-4; k.planned = this.now; p.t = Math.max(0, k.at - L); k.at = Math.max(k.at, L); }
  /** whoever can reach a high ball starts his jump early enough for boot or forehead to meet it */
  private aerials() {
    const b = this.ball; if (b.owner || this.so || (b.y < 0.75 && b.vy < 3.4)) return; const seen = this.now - this.turnedAt + 1 / 60 /* by the step after this one */, q = this.ghost(), P: number[][] = []; for (let i = 1; i <= 14; i++) { this.fly(q, 1 / 60, false); this.fly(q, 1 / 60, false); P.push([q.x, q.y, q.z, i / 30]); }
    for (const p of this.ps) {
      if (p.off || (p === b.last && this.sinceKick < 0.6) || hypot(b.x - p.x, b.z - p.z) > 11 || (this.rules.flagged(p) && b.target !== p)) continue;
      if (p.state !== 'move' || p.cool > 0) { // he has just played it himself, thrown himself in front of it or gone in for it, or he swings at where it was before it was sent this way: all he can do is stand there
        const k: Swing | null = p.kick, m = seen < REFLEX.FREE && (p.state === 'move' || p.state === 'block' || p.state === 'charge' || (k && (k.done || this.turnedAt > k.planned!))) ? this.inTheWay(p, seen, -1, true) : null; if (m && m.t <= 0) { if (k) k.done = true; this.hits(p, m); return; } continue; }
      if (!this.raid.plays(p)) continue; const gx = this.goalX(p.team), dg = hypot(gx - p.x, p.z), h = this.who(p), ctl = !!h, w = h && h.air(), self = ctl && !w && p.up, human = ctl && !self, ai = human || this.rescue.blind(p.team) /* off a keeper's gloves, and his side has not seen yet where it goes */ ? '' : this.airPlan(p, dg), idle = human ? !w : !ai || this.ps.some((o) => o !== p && o.team === p.team && o.state === 'kick' && o.kick!.bx !== undefined && !o.kick!.done) /* one of his own is up already */, ahead = idle ? -1 : human ? REFLEX.LEAD : 0, near = seen < REFLEX.FREE ? this.inTheWay(p, seen, ahead) : null; if (!near && idle) continue;
      if (near && (near.t <= 0 || !near.sees)) { if (near.t > 0) continue; this.hits(p, near); return; }      // the back of his head, an ear, or there before he could lift his head: off it goes, in the step in which it gets to him
      const turned = Math.cos(wrapPi(Math.atan2(gx - p.x, -p.z) - p.face)), back = turned < -0.4, shot = !idle && (human ? w!.kind === 'shoot' && dg < 30 : ai === 'shot') && !(near && turned < -0.75);
      const dive = shot && !back && !near && seen >= REFLEX.FREE ? dives(this, p, P, human ? w!.since : HEAD.READY) : null; let kind: KickKind | null = near || dive ? 'header' : null, hit: number[] | null = near ? near.at : dive;
      let low = 9, ld = 1e9; for (const c of P) { const D = hypot(c[0] - p.x - p.vx * c[3] * 0.5, c[2] - p.z - p.vz * c[3] * 0.5); if (D < ld) { ld = D; low = c[1]; } }      // how high it passes him
      if (!hit) for (const c of P) {
        const [x, y, z, T] = c, D = hypot(x - p.x - p.vx * T * 0.5, z - p.z - p.vz * T * 0.5), r = 0.4 + T * 3.6, swing = shot && !back && y > 0.42 && y < DIVE.SWING &&Math.abs(T - 0.22) < 0.05; if (!ctl && called(this.gk(p.team), x, z, T)) break;
        if (D > r && !(swing && hypot(x - p.x - p.vx * T, z - p.z - p.vz * T) < DIVE.STEP /* at a sprint his run takes him to it: `dives` has left that one to his boot */)) continue; if (low < 1.38 && y > 1.5) continue;
        if (y > 1.62 && y < 2.4 && T >= 0.12 && T < (self ? 0.27 : 0.35) && T > (self ? 0.2 : 0.25)) { kind = shot && back && dg < 19 && T >= 0.26 && (human || this.airy(p)) ? 'bicycle' : 'header'; hit = c; break; }
        if (swing) { kind = 'volley'; hit = c; break; }
        if (y > 1.55 && y < 1.9 + Math.max(0, T - 0.05) * 4 && T < 0.16 && D < 0.75 && seen + T >= REFLEX.FREE) { // suddenly within reach, but he has seen it coming: no higher than he gets off the ground in that time
          kind = 'header'; hit = c; break; }
      }
      if (!kind || !hit || (kind === 'header' && shot && turned < -0.75)) continue;      /* nobody heads or volleys at a goal behind his back: he takes it down and turns, or it is the overhead kick */ const T = hit[3], goes = shot && kind === 'header' && !near, late = goes && !dive ? tardy(T, hit[1], human ? w!.since : HEAD.READY) : 0; let ax = 0, az = 0, pw = 0.7, to: Pl | null = null;
      if (human && !idle) { ax = w!.mx; az = w!.mz; pw = Math.max(0.5, w!.power); h!.fine = !late && w!.timed > 0.02 && w!.timed < 0.34 ? 1 : 0; if (h!.fine && shot) pw = Math.max(pw, 0.8); if (!goes) h!.clear(); if (!shot) to = passTarget(this, p, ax, az, 'pass', 12); } else pw = this.rng.range(0.45, 0.95);
      if (!shot && !human) { if (self) { ax = h!.mx; az = h!.mz; to = passTarget(this, p, ax, az, 'pass', 9); } else if (ai === 'nod') to = this.nod(p); if (!to) { ax = this.dir[p.team]; az = this.rng.range(-0.7, 0.7); } } if (!shot && !to && hypot(ax, az) < 0.2) ax = this.dir[p.team];
      this.startKick(p, kind, kind === 'bicycle' ? Math.max(pw, 0.8) : pw, ax, az, to); const k: Nod = p.kick!; k.late = late; k.live = goes && human; if (late || (this.manned(p.team) && (!human || idle)) /* nobody has asked him for it: what a person has timed on the ground is not his */) k.fine = 0; if (!shot && !to) p.aim = Math.atan2(ax, az); if (dive) { p.clip = p.clip.replace('header', 'diveheader'); p.aim = Math.atan2(dive[0] - p.x, dive[2] - p.z); k.at = 0.26; } this.meet(p, T); if (dive) k.tot = k.at + DIVE.UP; k.plain = !shot; k.lead = ahead; k.near = !!near; k.cx = hit[0]; k.cy = hit[1]; k.cz = hit[2];
      if (near) { // no jump and no run-up: he keeps his feet and his way, only the forehead goes to meet it, and he is ready again at once
        const a = Math.atan2(near.x, near.z), c = wits(seen + near.t + ahead); p.aim = a + wrapPi(p.aim - a) * c; k.tot = k.at + lerp(0.25, 0.56, c); k.bx = hit[0] - Math.sin(a) * 0.22; k.bz = hit[2] - Math.cos(a) * 0.22; p.jx = p.vx; p.jz = p.vz; continue; }
      const lead = kind === 'bicycle' ? -0.15 : dive ? DIVE.LENGTH : 0.22, hx = Math.sin(p.aim), hz = Math.cos(p.aim); let sx = 0, sz = 0, on = lead; if (kind === 'volley') { /* a full swing needs room: the ball beside and in front of him, on the side where he gets there first */ on = 0.57; const w = lerp(0.48, 0.66, clamp01((hit[1] - 0.45) / 0.6)), q = (hit[0] - hx * on - p.x) * hz - (hit[2] - hz * on - p.z) * hx, L = Math.abs(q) > 0.08 ? q > 0 : p.clip.endsWith('_M'); p.clip = L ? 'volley_M' : 'volley'; sx = hz * (L ? w : -w); sz = -hx * (L ? w : -w); } k.bx = hit[0] - hx * on - sx; k.bz = hit[2] - hz * on - sz; if (dive) { p.jx = p.vx; p.jz = p.vz; continue; } /* out of his run */ p.jx = clamp((k.bx - p.x) / (T + 1 / 60), -7.5, 7.5); p.jz = clamp((k.bz - p.z) / (T + 1 / 60), -7.5, 7.5);
    }
  }
  /** A person's header at goal: when he goes up is settled, where it goes is not. Until his forehead is there the arrows choose the corner, as far as what is left of the jump brings his shoulders round, and the button chooses the height: let go
   *  at once he heads it down, held on to he heads it up. After that the press is used up, whether he has got the ball or not */
  private guide(p: Pl, k: Nod) {
    const h = this.who(p); if (k.done) { k.live = false; if (h) { h.clear(); h.fine = 0; } return; } const w = h?.air(); if (w?.kind !== 'shoot') return;
    k.ax = w.mx; k.az = w.mz; k.power = Math.max(k.fine > 0 ? 0.8 : 0.5, w.power); k.low = h!.buf ? smooth(HEAD.HIGH, HEAD.LOW, w.power) : 0; if (!dived(p)) p.aim = bearing(this, p, k.kind, k.ax, k.az, null);      // who flies flat does not come round any more, only his neck does
  }
  /** how high the ball would be when it has gone all the way through him; 0 = it is not coming at him */
  private climbs(p: Pl) { const b = this.ball, m = impact(b, p); return m ? b.y + b.vy * m.out - 0.5 * G * m.out * m.out : 0; }
  /** a ball that was sent this way only a moment ago gets to his head before he can do much about it. He does not go and fetch it, he is in its way; what he will have seen of it by then (`seen` so far, `ahead` of it or, below 0, without any use for it) lets him lean over and stretch.
   *  A ball climbs or falls on its way through the room he takes, so how high it is where it gets there is not all that counts. One that falls touches him where it has come down to his head.
   *  One that climbs out of the reach of his legs has his hips in its way: a man who can play it takes it there (`touches`), for any other one, `stuck`, it is settled here.
   *  A rival's hard shot is a matter for his trunk only as long as it is no higher than his chin when it is level with him (`blocked`): one that touches him below it and climbs past it meets his head.
   *  `at` = where it touches him, and the whole steps before that in seconds, `sees` = it comes from where he looks */
  private inTheWay(p: Pl, seen: number, ahead: number, stuck = false) {
    const b = this.ball, R = REFLEX, m = impact(b, p); if (!m) return null; const c = wits(seen + m.t + ahead), top = R.CROWN + R.RISE * c, up = (s: number) => b.y + b.vy * s - 0.5 * G * s * s;
    const t = up(m.t) > top ? (b.vy + Math.sqrt(b.vy * b.vy + 2 * G * (b.y - top))) / G : m.t, y = up(t); if (t > m.out || Math.max(t, m.mid) <= -this.flown /* it had passed him before it came this way */ || t > 0.16 || seen + t >= R.FREE) return null;
    const shot = b.shot && b.shot.by.team !== p.team && hypot(b.vx, b.vy, b.vz) > 14, high = shot ? Math.max(y, up(m.mid)) : y;
    if (m.by > R.SKIN + R.LEAN * c || (stuck ? Math.max(y, this.climbs(p)) < R.HIP : high < R.CHIN) || (p.team === b.lastTeam ? ahead < 0 || this.sinceKick + t < 0.1 : ahead < 0 && wits(seen + t) >= R.OWN)) return null;      // his own side ducks, and so does a rival who sees it coming and has no use for it
    const x = m.x + (b.vx - p.vx) * (t - m.t), z = m.z + (b.vz - p.vz) * (t - m.t); return { t, x, z, at: [b.x + b.vx * t, y, b.z + b.vz * t, Math.max(0, Math.floor(t * 60)) / 60], sees: c > 0.5 || Math.cos(Math.atan2(x, z) - p.face) > 0.5 };
  }
  /** the man it comes to gets ready a moment before: foot, thigh or chest */
  private traps(dt: number) {
    const b = this.ball; for (const p of this.ps) if (p.trap) { p.trap.dt -= dt; if (p.trap.dt < -0.45 || p.state !== 'move' || (!p.trap.done && b.owner && b.owner !== p)) p.trap = null; } if (b.owner || this.so || this.phase !== 'play') return;
    for (const t of [0, 1]) {
      const p = b.target?.team === t ? b.target : this.inter[t]; if (p) recall(this, p); if (!p || !p.idx || p.state !== 'move' || p.cool > 0 || p.trap?.done) continue; const q = this.ghost(); let m = 9, T = 0, x = 0, y = 0, z = 0;
      for (let i = 1; i <= 15; i++) { this.fly(q, 1 / 60, false); const u = i / 60, d = hypot(q.x - p.x - p.vx * u, q.z - p.z - p.vz * u); if (d < m - 0.01 && q.y < 1.45) { m = d; T = u; x = q.x; y = q.y; z = q.z; } if (d < (q.y > 0.45 ? within(q.y) : 0.42) && q.y < 1.45) break; }
      if (m > 0.95 || y > 1.45) { p.trap = null; continue; } const part = p.trap?.part === 'chest' && T < 0.02 && m > CUSHION.MISSES.chest && y > 0.58 ? 'chest' /* it is past his chest already: no leg is up there for it in a single step */ : partAt(y, m, p.trap?.part, p.trap ? (T < 0.17 ? 0.2 : 0.05) : 0); if (y > 0.45) { const r = CUSHION.OUT[part], vx = q.vx - p.vx, vz = q.vz - p.vz, s = Math.min(1 / 60, since(x - p.x - p.vx * T, z - p.z - p.vz * T, vx, vz, r)); x -= vx * s; y -= q.vy * s; z -= vz * s; } /* where `meet` will have it */ const left = (x - p.x - p.vx * T) * Math.cos(p.face) - (z - p.z - p.vz * T) * Math.sin(p.face); p.trap = { part, left: p.trap ? p.trap.left : foot(p.left, left, FOOT.TRAP), dt: T, x, y, z, done: false };
      if (y > 0.58) { const v = hypot(b.vx, b.vz) || 1, k = CUSHION.OUT[p.trap.part] - 0.05; p.tx = x + (b.vx / v) * k; p.tz = z + (b.vz / v) * k; }      // get the whole body behind it
      if (y < 0.45 && T > 0.06 && T < 0.215 && this.rules.second !== p && (this.who(p) || !this.rescue.blind(t))) { // struck as it comes, if he is round far enough: a shot needs a longer swing than a pass. Nobody swings at a ball that has just come off a keeper before he has seen it
        const gx = this.goalX(p.team), dg = hypot(gx - p.x, p.z), c = this.who(p), w = c && c.air(), tick = (p.idx * 13 + Math.round((this.now - this.sinceKick) * 10)) % 10 /* by the moment it was played, so over a match nobody is keener than the next man */; let go = false;
        if (T > 0.13) go = Math.abs(wrapPi(Math.atan2(gx - p.x, -p.z) - p.face)) < 1.5 && (c ? w?.kind === 'shoot' && dg < 31 && (c.wants !== c.charging || w.power > 0.3) : this.cpu(p.team) /* whoever plays for this side has him as soon as he has the ball: nobody else shoots for that person */ && dg < 19 && Math.abs(gx - p.x) / dg > 0.35 && tick < 2 + this.hard * 4 + atOnce(this, p)); else if (c && T < 0.125 && c.first(p, hypot(b.vx, b.vz))) go = true;
        if (go) { if (T > 0.13) { const pw = w ? w.power : this.rng.range(0.4, 0.8), mx = w?.mx ?? 0, mz = w?.mz ?? 0; if (w) c!.clear(); this.startKick(p, 'shot', Math.max(pw, 0.45), mx, mz, null); } const k = p.kick!; k.first = true; k.cx = x; k.cy = Math.max(F.BALL, y); k.cz = z; this.meet(p, k.kind === 'shot' ? this.plant(p, k, T) : T); if (k.kind === 'shot') take(this, p, k); /* now that he knows where he meets it */ }
      }
    }
  }
  /** A shot at a ball that is still on its way: of all the places it passes while a leg swings he takes the one where he can brake and put his other foot beside it, and he faces the goal from there. Returns the seconds until then, `T` if there is none */
  private plant(p: Pl, k: KickPlan, T: number) {
    const q = this.ghost(), free = hypot(k.ax, k.az) < 0.2; let least = 1e9, aim = p.aim; for (let i = 1; i <= 15; i++) {
      this.fly(q, 1 / 60, false); const u = i / 60; if (u < 0.13 || q.y > 0.6) continue; p.aim = bearing(this, p, k.kind, k.ax, free ? veer(this, p, q.z) : k.az, null, q.x, q.z);
      const [gx, gz] = stance(p, k), e = hypot(q.x - gx - p.x - p.vx * u * 0.5, q.z - gz - p.z - p.vz * u * 0.5); if (e < least) { least = e; aim = p.aim; T = u; k.cx = q.x; k.cy = Math.max(F.BALL, q.y); k.cz = q.z; }
    }
    p.aim = aim; return T;
  }
  /** what a computer player wants from a ball in the air: strike, clear, lay off, or leave it */
  private airPlan(p: Pl, dg: number): '' | 'shot' | 'clear' | 'nod' {
    const b = this.ball, near = this.space(p.x, p.z, 1 - p.team); if (p.team === b.lastTeam && ((b.target && b.target !== p) || letsBy(this, p.team))) return ''; if (dg < 15) return 'shot'; const own = hypot(-this.goalX(p.team) - p.x, p.z);
    if (own < 26 && p.team !== b.lastTeam) return 'clear'; if (p.up || (near < 1.7 && b.y > 1.4 && (b.target !== p || this.airy(p)))) return own < 30 ? 'clear' : 'nod'; return '';      // with room around him he lets it drop and takes it down
  }
  /** The same answer for the whole flight: does he go up for this one? Four in ten do, and who they are goes by the step in which it was played: every man is as often among them as any other one, on both sides */
  private airy(p: Pl) { return ((p.idx * 7 + Math.round((this.now - this.sinceKick) * 60)) % 10) < 4; }
  /** team-mate to nod a high ball down to */
  private nod(p: Pl): Pl | null { let b: Pl | null = null, bs = 1.6; for (const q of this.mates(p.team)) { if (q === p || !q.idx || q.state !== 'move' || this.rules.beyond(q)) continue; const D = hypot(q.x - p.x, q.z - p.z); if (D < 3 || D > 15 || Math.abs(wrapPi(Math.atan2(q.x - p.x, q.z - p.z) - p.face)) > 2.2) continue; const s = Math.min(6, this.space(q.x, q.z, 1 - p.team)) + (q.x - p.x) * this.dir[p.team] * 0.08; if (s > bs) { bs = s; b = q; } } return b; }
  /** header that is not meant for the goal: to a team-mate or simply away */
  private headAway(p: Pl, k: KickPlan, loft: (x: number, z: number, T: number) => void) {
    const b = this.ball, to = k.target, w = Math.atan2(k.ax, k.az), a = leave(p, k, w), v = nodPace(p, k, w); b.vx = Math.sin(a) * v; b.vz = Math.cos(a) * v; b.vy = hypot(-this.goalX(b.lastTeam) - b.x, b.z) < 26 ? 5.2 : 2.4; if (to) { const D = hypot(to.x - b.x, to.z - b.z), T = Math.max(0.42 + D * 0.035, Math.min(NOD.HANG, D / v)), x = to.x + to.vx * T, z = to.z + to.vz * T; if (hypot(x - b.x, z - b.z) > NOD.FAR) return; b.curl = b.lift = 0; loft(x, z, T); const u = strain(p, k, Math.atan2(b.vx, b.vz), hypot(b.vx, b.vz)); b.vx *= u; b.vz *= u; b.target = to; this.lastPassFrom = b.last; }
  }
  /** a header he was late for: the ball has just been given the way he wants, but it comes off him the way it hit him (`raw`), and only his share of it, `c`, turns it round and gives it pace.
   *  Of the two, each with its share, there is left what points the way it goes: nobody takes a ball round a corner and keeps its pace. `hit` = nobody has headed it, it goes wherever that is */
  private temper(p: Pl, k: KickPlan, raw: [number, number, number], c: number, hit: boolean) {
    const b = this.ball, want = Math.atan2(b.vx, b.vz), way = nudge(p, k, raw, want, c), h = hit ? way : leave(p, k, way), v = Math.max(0, lerp(raw[0], b.vx, c) * Math.sin(h) + lerp(raw[2], b.vz, c) * Math.cos(h));
    b.vx = Math.sin(h) * v; b.vz = Math.cos(h) * v; b.vy = lerp(raw[1], b.vy, c); if (Math.abs(wrapPi(h - want)) > 0.3) b.target = this.lastPassFrom = null;
    if (b.shot) { const G = this.reach(this.goalX(p.team)); if (!G || Math.abs(G.z) > F.GW + 1.5 || G.y > F.GH + 1.5) b.shot = null; }      // it is not on its way there any more
  }
}
