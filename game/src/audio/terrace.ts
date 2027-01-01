// what the stands make of the match: how the excitement grows and dies away, and what they shout when it nearly was one. They see what everybody in the ground can see: where the ball is, how fast it comes, how many are still behind it, that somebody shoots. Where a shot will end they do not know, so nothing in here asks for it
// Pure logic without sound or DOM: the engine sets its beds by `beds` and plays what step() returns (tools/terrace.ts takes it through whole matches)
import { clamp01, damp, hypot, lerp, smooth } from '../core/math.ts';
import type { Side } from '../game/people.ts';
import type { Sim } from '../game/sim.ts';
import type { Ev } from '../game/types.ts';

/** what they can see of a match */
export type Scene = Pick<Sim, 'ball' | 'dir' | 'goalX' | 'lastShot' | 'manned' | 'minute' | 'next' | 'now' | 'period' | 'phase' | 'pk' | 'ps' | 'score' | 'set' | 'shotFrom' | 'so'>;
/** the moment as the game knows it. S = the match that is on, null before it, party = a goal is being celebrated: 1 ours, -1 theirs, hush = everybody waits for a kick from the mark, alone = 0..1, a man has the keeper all to himself (breakaway.ts), last = whose last attack is being played, as the SON TOP sign says it, -1 = nobody's */
export interface Moment { S: Scene | null; party: -1 | 0 | 1; hush: boolean; alone: number; last?: Side | -1 }
/** one shout: recording, loudness, speed. fresh = whatever they were shouting before steps back, brief = seconds until it does so by itself, as the ball is still in play, dull = a murmur from all over the ground */
export interface Cry { kind: 'gasp' | 'miss' | 'clap'; g: number; rate?: number; fresh?: boolean; brief?: number; dull?: boolean }
type Close = 'block' | 'save' | 'miss' | 'post';

/** metres from the goal: here the first ones look up, and here everybody does */
const FAR = 48, NEAR = 14;
/** seconds: a foot in between is not the end of an attack before this, a ball off post or keeper is still theirs for this long, and chances this close together belong to one siege */
const GRACE = 0.45, REBOUND = 2.5, SIEGE = 6;
/** seconds between two events that are one and the same ball, between two sighs, two rounds of applause for a corner, two small gasps, and how long a big shout leaves no room for a small one */
const SAME = 0.35, SIGH = 14, URGE = 12, SMALL = 2.2, BIG = 1.6;
/** from this threat on a goal is in the air, and at this one everybody is up; so much more of the excited bed is heard then. Only heard: the mood, by which the commentator and the singing go, is what it was */
const SCENT = 0.5, SURE = 0.9, EDGE = 0.09;
/** seconds: nobody holds his breath any longer for a ball that has come back from keeper, post or defender */
const HANG = 2.2;
/** So much more is heard of the excited bed while it hangs in the air, and so much less of it once it is over. Only heard, like EDGE. Seconds: for so long after a chance, and after the party for a goal */
const HELD = 0.25, EBB = 0.6, SETTLE = 2.5, ECHOES = 5;
/** The last attack. So much more is heard of the excited bed when they are all up for it, like EDGE, and this share of everything if that side is ahead anyway. Seconds: nobody holds his breath for longer, and so long they groan before anybody claps */
const RISEN = 0.16, AHEAD = 0.4, BREATH = 1.2, GROAN = 1.1;
/** What they shout about a chance: so much louder when everything hangs on it, so much quieter in a match that has long been decided, and all of it together never above TOP */
const STAKED = 0.15, SPENT = 0.22, TOP = 0.96;
/** of two events of the same ball the bigger one is heard */
const RANK: Record<Close, number> = { block: 1, save: 2, miss: 2, post: 3 }, NONE: readonly Cry[] = [];

/** the home side, and with two people against each other both */
const ours = (S: Scene, side: number) => !side || S.manned(1);
/** 0..1: how much hangs on the next goal, late in a match that is still open */
function stake(S: Pick<Scene, 'minute' | 'period' | 'score'>): number { const gap = Math.abs(S.score[0] - S.score[1]); return (S.period > 2 ? 1 : S.period === 2 ? smooth(68, 88, S.minute) : 0) * ([1, 0.85, 0.3][gap] ?? 0); }
/** -1..1: what the score makes of a moment. 1 = late and still open, 0 = any other, -1 = this match has long been decided */
function weight(S: Pick<Scene, 'minute' | 'period' | 'score'>): number { return stake(S) - smooth(1, 4, Math.abs(S.score[0] - S.score[1])); }
/** 0..1: what a goal is worth to those who cheer it, the score has it already. 0.4 = any goal, 0 = one more in a match that is over, 1 = late and the one that counts, or one they will talk about */
export function worth(e: Extract<Ev, { e: 'goal' }>, S: Pick<Scene, 'minute' | 'period' | 'score'>): number {
  const art = e.own || e.pen ? 0 : Math.max(e.hot ? 0.3 : 0, 0.3 * smooth(17, 30, e.dist), e.how === 'bicycle' ? 0.4 : e.how === 'volley' ? 0.2 : 0); return clamp01(0.4 + 0.45 * weight(S) + art);
}
/** 0..1: how dangerous it looks for the other side. How near it is counts, more so at speed and with few defenders left. A quick break past most of them is felt from the halfway line on */
function threat(S: Scene, side: Side, alone = 0): number {
  const b = S.ball, o = b.owner, { vx, vz } = o ?? b, dx = S.goalX(side) - b.x, l = hypot(dx, b.z * 0.8) || 1, x = b.x * S.dir[side]; let back = 0; for (const q of S.ps) if (q.team !== side && q.idx && !q.off && q.state !== 'down' && q.x * S.dir[side] > x) back++;
  const near = smooth(FAR, NEAR, l), pace = smooth(4, 13, (vx * dx - vz * b.z) / l), thin = smooth(7, 2, back); let v = near * (0.5 + 0.2 * pace + 0.3 * thin) + 0.4 * (1 - near) * thin * pace * smooth(72, 40, l);
  if (b.shot?.by.team === side) v = Math.max(v, 0.35 + 0.6 * smooth(32, 12, S.shotFrom)); if (o?.team === side) v = Math.max(v, alone * 0.95); return clamp01(v);
}

export class Terrace {
  /** what they expect of the attack, and what is left of the last thing that happened, both 0..1 */ private rise = 0; private glow = 0.3; private until = 0;
  /** whose moment it is: 1 = ours, -1 = theirs, and further down after they have scored */ private lean = 0; private still = 0; private t = 0; /** 0..1: a goal is in the air */ private edge = 0;
  /** the attack: whose, since when, how much they hoped for, and for how long the others have had a foot in it */ private side: Side | -1 = -1; private since = -99; private hope = 0; private swap = 0;
  /** the last one that nearly was, and the how manieth of its siege */ private last: { side: Side | -1; what: Close; t: number; n: number } = { side: -1, what: 'block', t: -99, n: 0 };
  private sighed = -99; /** the last dull murmur, be it a sigh or the one behind a ball off our post */ private dulled = -99; private urged = -99; private small = -99; /** what they are about to shout. safe = not before the danger is over */ private due: { cry: Cry; t: number; safe: boolean }[] = [];
  /** the last one that nearly was is not over yet, and the shot it came from */ private open = false; private shot: Scene['lastShot'] = null;
  /** -1..1: what is heard beyond the mood, 1 = they hold on to it, -1 = they let go; where that is led to, and until when */ private tail = 0; private pull = 0; private pulled = -99;
  /** whose last attack it is, or was until the whistle comes, how far they have got up for it, 0..1, and until when they groan about it */ private final: Side | -1 = -1; private up = 0; private groan = -99;
  /** 0..1: the last shot is in the air and everybody holds his breath. The engine takes all of the stands down for it, shouts as well */ breath = 0;

  /** 0..1: how excited the ground is */
  get mood() { return Math.max(this.rise, this.glow); }
  /** seconds: polite applause waits for so long, the last ball has only just been lost */
  get grief() { return Math.max(0, this.groan - this.t); }
  /** How loud the calm and the excited bed are, and up to what pitch the excited one is heard, Hz. It opens up more than it gets louder, and the murmur makes room for it. When the others come it stays dark: only their corner shouts */
  get beds() {
    const k = smooth(0.14, 0.95, this.mood + EDGE * this.edge + RISEN * this.up + HELD * Math.max(0, this.tail)) * (1 + EBB * Math.min(0, this.tail)), fear = Math.max(0, -this.lean); return { calm: Math.max(0.52, (0.62 - (0.07 + 0.03 * fear) * k) * (1 - 0.2 * this.still)), hot: 0.95 * k * (1 - 0.4 * fear), tone: 1000 * 10 ** (k * (1 - 0.35 * fear)) };
  }
  /** a new match */
  match() { this.rest(); this.rise = this.lean = this.still = this.edge = this.tail = this.up = this.breath = 0; this.glow = 0.3; this.sighed = this.dulled = this.urged = this.small = this.groan = -99; }
  /** something has got them going: at least this much, for so many seconds */
  lift(v: number, secs = 0.8) { this.glow = Math.max(this.glow, v); this.until = Math.max(this.until, this.t + secs); }
  /** something has shut them up */
  sink(v: number) { this.glow = Math.min(this.glow, v); this.rise = Math.min(this.rise, v); this.edge = 0; this.until = this.t; }
  /** is there room for a small gasp? Not into a big shout, and not one after the other */
  room() { if (this.t - this.last.t < BIG || this.t - this.small < SMALL) return false; this.small = this.t; return true; }
  /** nothing more to say about this attack */
  private rest() { this.due.length = 0; this.side = this.last.side = this.final = -1; this.last.t = this.since = this.pulled = -99; this.hope = this.swap = 0; this.open = false; }
  private say(cry: Cry, wait = 0, safe = false) { this.due.push({ cry, t: this.t + wait, safe }); }
  private lead(pull: number, secs: number) { this.pull = pull; this.pulled = this.t + secs; }
  /** It is over. The more hangs on the next one, the less they let go */
  private settle(S: Scene) { this.lead(0.35 * weight(S) - 0.65, SETTLE); }

  /** What happens they see at once. Goals, fouls and cards the game tells the engine itself */
  hear(e: Ev, S: Scene) {
    switch (e.e) {
      case 'goal': { this.rest(); const w = weight(S); this.lead(ours(S, e.team) ? (w > 0 ? w : 0.6 * w) : -Math.max(0, w), ECHOES); break; }      // the one that turns a late match stays in the air, the fifth one does not. Theirs then takes the breath away
      case 'phase': if (this.final >= 0 && (e.p === 'half' || e.p === 'full')) this.whistled(S); else if (e.p === 'kickoff' || e.p === 'half' || e.p === 'full') this.rest(); break;
      case 'block': this.close('block', e.by.team, S, { hot: e.hot }); break;
      case 'save': if (e.by) this.close('save', e.by.team, S, { hot: e.hot, over: e.caught }); break;
      case 'miss': if (e.close || e.pen) this.close('miss', e.by.team, S, { over: true }); break;
      case 'post': { const s = S.lastShot; this.close('post', s && S.now - s.t < 4 ? s.by.team : S.ball.lastTeam, S, { hot: e.hot }); break; }
      case 'set': if (e.kind === 'corner' && this.last.side === e.team) this.pull = Math.max(0, this.pull); if (e.kind === 'corner' && ours(S, e.team) && this.last.side === e.team && this.t - this.last.t < 4 && this.t - this.urged > URGE) { this.urged = this.t; this.say({ kind: 'clap', g: 0.36 + 0.14 * stake(S) }, 0.8); } break;      // go on, once more
    }
  }
  /** It nearly was one. The second and the third of a siege are heard as more and not as the same again. What they shout later on is only for when nothing else has happened by then */
  private close(what: Close, side: Side, S: Scene, { hot = false, over = false }) {
    const { last } = this, on = last.side === side && this.t - last.t < SIEGE; if (on && this.t - last.t < SAME && RANK[what] <= RANK[last.what]) { last.t = this.t; return; }
    const n = on ? last.n + 1 : 1, more = n > 1, pen = !!S.pk && S.pk.t >= 0 && S.pk.t < 2, k = clamp01(0.45 * smooth(28, 9, S.shotFrom) + (hot ? 0.25 : 0) + 0.3 * stake(S) + 0.2 * (n - 1) + (pen ? 0.5 : 0)), first: Cry[] = [], gasp = (g: number, rate: number) => first.push({ kind: 'gasp', g, rate }), miss = (g: number, rate: number, o: Partial<Cry> = {}) => first.push({ kind: 'miss', g, rate, ...o }), clap = (g: number) => first.push({ kind: 'clap', g });
    this.last = { side, what, t: this.t, n }; this.due.length = 0; this.lift(lerp(0.84, 0.96, k), over ? 0.8 : 1.3);
    this.open = !over && !S.so; this.shot = S.lastShot; if (this.open) this.lead(0.7 + 0.3 * weight(S), HANG); else if (over) this.settle(S);
    if (S.so) gasp(0.5, 1); /* the kick is not over yet, its end the game tells itself */
    else if (ours(S, side)) switch (what) {
      case 'post': gasp(0.45, 1.05); miss(0.6 + 0.22 * k, 1); break;
      case 'save': if (over) miss(0.3 + 0.3 * k, 0.95); else { if (more) gasp(0.4 + 0.1 * k, 1.02 + 0.03 * Math.min(n, 4)); miss(0.42 + 0.25 * k, more ? 1.05 : 1.01, { brief: 1.4 }); } break;
      case 'miss': miss(0.56 + 0.3 * k, 0.97); if (more || k > 0.7) this.say({ kind: 'clap', g: 0.3 + 0.2 * k }, 1.7); break;
      case 'block': gasp(0.34 + 0.2 * k, more ? 1.06 : 1); break;
    } else if (pen && what !== 'post') clap(0.85);
    else switch (what) {
      case 'post': gasp(0.6 + 0.2 * k, 0.96); miss(0.28, 0.95, { dull: true }); break;
      case 'save': if (over) clap(0.48 + 0.25 * k); else { gasp(0.34 + 0.2 * k, more ? 1.03 : 0.98); this.say({ kind: 'clap', g: 0.4 + 0.25 * k }, 0.6, true); } break;
      case 'miss': gasp(0.38 + 0.2 * k, 0.96); this.say({ kind: 'clap', g: 0.28 + 0.15 * k }, 0.9); break;
      case 'block': clap(0.36 + 0.2 * k); break;
    }
    first[0].fresh = true; for (const c of first) this.say(c); const w = weight(S), size = Math.min(1 + w * (w > 0 ? STAKED : SPENT), TOP / Math.sqrt(first.reduce((s, c) => s + c.g * c.g, 0))); for (const { cry } of this.due) cry.g *= size;
  }
  /** So much for that one: a sigh, or relief, if there was something to hope for and nothing has been shouted about it. No sigh while the murmur behind our post is still in the ear, the two sound the same */
  private sigh(S: Scene) {
    const { side } = this, end = side === this.final; if (side < 0 || this.hope <= (end ? 0.3 : 0.5) || this.t - this.last.t <= 3.5 || this.t - this.sighed <= SIGH) return;
    const g = 0.2 + 0.12 * stake(S), sad = ours(S, side); if (sad && this.t - this.dulled <= SIGH) return; this.sighed = this.t; this.say(sad ? { kind: 'miss', g: end ? g + 0.15 * this.hope : g, rate: 0.92, dull: true } : { kind: 'clap', g });
  }
  /** The whistle has ended the last attack. If the match is won the engine says so and nobody mourns a ball. Otherwise all of it goes out of them at once: what they shout right now is still heard, nothing after it. They clap for themselves only before the penalties, everywhere else the game has applause of its own */
  private whistled(S: Scene) {
    const { score: [a, b] } = S, sad = this.final >= 0 && ours(S, this.final); if (S.phase === 'full' && a !== b && ours(S, a > b ? 0 : 1)) { this.rest(); return; }
    if (sad || (S.phase === 'half' && S.next === 'shootout')) this.sigh(S); const now = this.due.filter((d) => d.t <= this.t); if (sad && this.t - Math.max(this.last.t, this.sighed) < REBOUND) this.groan = this.t + GROAN; this.rest(); this.due = now; this.lead(-1, SETTLE);
  }

  /** once per picture, dt = 0 while the game is paused. Returns what they shout now */
  step(dt: number, { S, party, hush, alone, last = -1 }: Moment): readonly Cry[] {
    if (dt <= 0) return NONE; this.t += dt; const live = S && (S.phase === 'play' || S.phase === 'dead' || S.phase === 'setpiece'); let v = 0, x = 0.1;
    if (live) { this.follow(S, dt); if (this.open) this.watch(S); if (this.side >= 0) v = threat(S, this.side as Side, alone) * (S.phase === 'play' ? 1 : 0.75); const k = stake(S); x += 0.15 * k + v * (0.78 + 0.1 * k); } else if (!S) this.rest();
    if (hush) x = v = 0.1; if (party) this.lift(1); if (last >= 0 || S?.phase === 'play') this.final = last; this.rally(S, hush ? -1 : last, v, dt);
    // the bigger the surprise the quicker they are up. It takes them longer to sit down again, unless the ball is gone
    this.rise = damp(this.rise, clamp01(x), x > this.rise ? 1.4 + 3 * (x - this.rise) : hush ? 2.2 : this.t - this.since < 4 ? 1.1 : 0.55, dt); this.hope = Math.max(this.hope, Math.min(this.rise, v)); if (hush || this.t > this.until) this.glow = damp(this.glow, 0, hush ? 2.2 : 0.6, dt);
    const scent = smooth(SCENT, SURE, v); this.edge = damp(this.edge, scent, scent > this.edge ? 5 : 1.4, dt); this.still = damp(this.still, hush ? 1 : 0, hush ? 1.5 : 5, dt); const lean = party > 0 ? 1 : party ? -1.5 : S && this.side >= 0 ? (ours(S, this.side) ? 1 : -1) * smooth(0.1, 0.4, v) : 0;
    // a new attack is worth all of it again, whatever they have just let go. And a goal against them is not forgotten as soon as the party is over: it takes an attack of ours, or time
    if (party) this.pulled = Math.max(this.pulled, this.t + ECHOES); else if (this.pull < 0 && v > SCENT && this.since > this.last.t) this.pull = 0; const on = this.t < this.pulled, sore = on && !party && this.lean < 0 && this.last.side < 0; this.tail = damp(this.tail, on ? this.pull * (this.open ? smooth(0.2, 0.55, v) : 1) : 0, on ? 4 : 1, dt); if (!sore || lean > 0) this.lean = damp(this.lean, lean, 2.4, dt);
    const ripe = (d: { t: number; safe: boolean }) => d.t <= this.t && !(d.safe && this.open); if (!this.due.some(ripe)) return NONE; const now = this.due.filter(ripe).map((d) => d.cry); this.due = this.due.filter((d) => !ripe(d)); if (now.some((c) => c.dull)) this.dulled = this.t; return now;
  }
  /** The last attack: they get up for it, the nearer it comes the more, our own are called on once, and from the strike on it is quiet until everybody has seen what becomes of it. While they wait for a free kick they only stand there */
  private rally(S: Scene | null, side: Side | -1, v: number, dt: number) {
    let up = 0, held = 0;
    if (S && side !== -1) {
      const { shot } = S.ball, s = S.lastShot, play = S.phase === 'play', k = S.score[side] > S.score[1 - side] ? AHEAD : 1; up = k * (play ? lerp(0.3, 1, smooth(0.2, 0.7, v)) : 0.3);
      if (play && shot?.by.team === side && s && s !== this.shot /* they have shouted about that one */ && S.now - s.t < BREATH) held = k;
      if (play && !shot && k === 1 && v > SCENT && ours(S, side) && this.t - this.last.t > REBOUND && this.t - this.urged > URGE) { this.urged = this.t; this.say({ kind: 'clap', g: 0.34, brief: 1.2 }); }
    }
    this.up = damp(this.up, up, up > this.up ? 2.5 : 1.5, dt); this.breath = damp(this.breath, held, 18, dt);
  }
  /** Is it over? Not while they shoot again, nor while it is theirs or lies in front of the goal (`follow` knows). If they have it at their feet after all that, nobody claps for the save any more; a corner is theirs too, but saved is saved */
  private watch(S: Scene) {
    const { last } = this, b = S.ball, play = S.phase === 'play', theirs = this.side === last.side || this.swap > 0; if (b.shot?.by.team === last.side && S.lastShot !== this.shot) return;
    const there = play && theirs && b.owner?.idx !== 0; if (there && this.t - last.t < HANG) return;
    this.open = false; if (there && b.owner?.team === last.side) this.due = this.due.filter((d) => !d.safe); else if (play || S.set?.team !== last.side) this.settle(S); else this.pulled = this.t;
  }
  /** whose attack it is */
  private follow(S: Scene, dt: number) {
    const b = S.ball, play = S.phase === 'play', { last } = this, again = play && !b.owner && last.side >= 0 && this.t - last.t < REBOUND && hypot(S.goalX(last.side) - b.x, b.z) < 22, side = again ? (last.side as Side) : !play && S.set ? S.set.team : b.shot?.by.team ?? b.owner?.team ?? b.lastTeam;
    if (side === this.side) { this.swap = 0; return; } if (this.side >= 0 && play && (this.swap += dt) < GRACE) return;
    this.sigh(S); this.side = side; this.since = this.t; this.hope = this.swap = 0;
  }
}
