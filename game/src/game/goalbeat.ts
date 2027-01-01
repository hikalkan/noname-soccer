import { clamp, clamp01, hypot, lerp, smooth } from '../core/math.ts';
import { F } from './field.ts';
import { entered, frame, inNet, net } from './mouth.ts';
import type { Sim } from './sim.ts';

/*
 * The pace of a goal, from the line to the picture of the scorer. That picture comes when it always has (Show in highlight.ts); what is told here is how much of the match goes by until then, and where it takes its time.
 * A goal has one moment nobody may miss: the ball in the net, the net pulled tight, and the ball on its way out again if it comes out. So the pace is not the same for all of them, it is read off the way this ball is about to take:
 * a hard one is all but held when the net is tight and let go again ever faster, a ball that rolls in is brought to the net without any fuss.
 * It is a table of real seconds over seconds of the match. The match itself never hears of it, and every screen reads the same table, however many pictures a second it draws.
 */
export interface Spot { x: number; y: number; z: number }
type Free = ReturnType<Sim['ghost']>;

/** seconds of the match: moveBall in sim.ts takes the ball on in halves of a step */
export const HALF = 1 / 120;
/** a copy of the ball, half a step further. Sim.fly keeps post, bar and netting for the real one, so the copy meets them here, in the same order. Returns how much of its pace the netting has turned round, m/s */
export function onward(S: Pick<Sim, 'fly'>, q: Free): number {
  const from = { x: q.x, y: q.y, z: q.z }, behind = Math.abs(q.x) > F.HX, was = inNet(from); S.fly(q, HALF, false); frame(from, q, HALF); if (Math.abs(q.x) <= F.HX) return 0;
  const { vx, vy, vz } = q; net(from, q, behind ? was : entered(from, q)); return hypot(q.vx - vx, q.vy - vy, q.vz - vz);
}

/** What the ball is about to do, in seconds of the match from now, Infinity = not as far as anybody looks ahead: the net has it, the net is pulled tight, the net has let go of it, and the middle of it is back over the line. hard = what the net has to do for that, 0..1, out = m/s with which it comes out */
export interface Fate { meets: number; tight: number; leaves: number; back: number; hard: number; out: number }
/** half steps: so far ahead, and so long a net has hold of a ball. PULL = m/s in one of them: less than that is no net */
const AHEAD = 108, GRIPS = 19, PULL = 0.05, /** shares of all the net does to it: by then it is tight, and by then it has let go */ TIGHT = 0.78, GONE = 0.985, /** m/s the net takes from it and gives it: a ball that is put in, and a storm */ SOFT = 10, STORM = 36;
export function foresee(S: Pick<Sim, 'ghost' | 'fly'>, s: number): Fate {
  const q = S.ghost(true), pulls: number[] = []; let first = -1, back = Infinity, out = 0;
  for (let i = 0; i < AHEAD; i++) { pulls.push(onward(S, q)); if (first < 0 && pulls[i] > PULL) first = i; if (s * q.x < F.HX) { back = (i + 1) * HALF; out = hypot(q.vx, q.vz); break; } }
  if (first < 0) return { meets: Infinity, tight: Infinity, leaves: Infinity, back, hard: 0, out };
  const all = pulls.slice(first, first + GRIPS), sum = all.reduce((a, b) => a + b, 0), by = (share: number) => { let n = 0, a = 0; while (n < all.length - 1 && (a += all[n]) < share * sum) n++; return (first + n + 1) * HALF; };
  return { meets: (first + 1) * HALF, tight: by(TIGHT), leaves: by(GONE), back, hard: clamp01((sum - SOFT) / (STORM - SOFT)), out };
}

/** real seconds the picture is held on the line, under the flash: `blow` in actors.ts has it wait there for the step in which the goal was given */
export const HOLD = 0.06;
/** and until the ball is there as it is drawn: a step behind the match */
const DRAWN = 1 / 60;
/** Seconds of the match that go by until the lens leaves for the scorer. A ball that comes out is seen on its way for OUT seconds, or FAR metres if that is less: further out it would be past the lens. One that stays in is seen to calm down, from REST up to so much more the harder it has come */
const SHOWS = { LEAST: 0.42, MOST: 0.8, OUT: 0.2, FAR: 2.2, REST: 0.34, MORE: 0.16, IN: [0.55, 0.74] as const };
/** How deep it dips when the net is tight, as a share of the pace: for a ball that comes out, and for one that stays in. HARD = from there to there, 0..1, it comes to that at all. LEAD, TRAIL = seconds of the match in which it gets there and out of it again */
const DIP = { OUT: 0.7, IN: 0.42, HARD: [0.1, 0.65] as const, LEAD: 0.025, TRAIL: 0.07 };
/** and by how much it is faster afterwards, over so many seconds, and before the net if that is a long way */
const RUSH = { OUT: 0.6, IN: 0.25, OVER: 0.28, COMES: 0.35, LONG: [0.12, 0.4] as const };
/** seconds of the match from one line of the table to the next, and after it in which the match is back at full pace. No picture ever stands: SLOWEST */
const GRAIN = 1 / 240, EASE = 0.15, SLOWEST = 0.1;
/** Seconds of the match a party has had when the lens comes to the scorer (CHOICE in highlight.ts is just before that). Whatever goes by before is for the ball: they only watch it */
const JOY = 0.4;

export class GoalBeat {
  /** seconds of the match from the line to the picture of the scorer */ readonly shows: number; /** real seconds of it that are over */ private t = 0; private clock: number[] = [0];
  /** until = real seconds from the line to the picture of the scorer. even = somebody has asked for less movement: one quiet pace, nothing dips and nothing rushes */
  constructor(readonly fate: Fate, until: number, even = false) {
    const { back, hard, out } = fate, touch = Number.isFinite(fate.meets), comes = back < SHOWS.MOST - 0.1, [meets, tight, leaves] = touch ? [fate.meets, fate.tight, fate.leaves] : [0.3, 0.3, 0.3], time = until - HOLD - DRAWN;
    this.shows = comes ? clamp(back + Math.min(SHOWS.OUT, SHOWS.FAR / Math.max(1, out)), SHOWS.LEAST, SHOWS.MOST) : clamp(meets + SHOWS.REST + SHOWS.MORE * hard, ...SHOWS.IN);
    const dip = even || !touch ? 0 : (comes ? DIP.OUT : DIP.IN) * smooth(...DIP.HARD, hard), rush = even ? 0 : comes ? RUSH.OUT : RUSH.IN, soon = even ? 0 : RUSH.COMES * smooth(...RUSH.LONG, meets);
    /** the pace at m, as a share of an even one */
    const shape = (m: number) => (1 - dip * smooth(meets - DIP.LEAD, tight, m) * (1 - smooth(leaves, leaves + DIP.TRAIL, m))) * (1 + soon * (1 - smooth(meets - 0.1, meets, m)) + rush * smooth(leaves, leaves + RUSH.OVER, m));
    // that even pace is the one with which the scorer comes on time
    const n = Math.round(this.shows / GRAIN), forms = Array.from({ length: n }, (_, i) => shape((i + 0.5) * GRAIN)), pace = (k: number, f: number) => clamp(k * f, SLOWEST, 1), takes = (k: number) => forms.reduce((a, f) => a + GRAIN / pace(k, f), 0);
    let lo = SLOWEST, hi = 4; for (let i = 0; i < 24; i++) { const k = (lo + hi) / 2; if (takes(k) > time) lo = k; else hi = k; }
    const c = this.clock; for (const f of forms) c.push(c[c.length - 1] + GRAIN / pace(hi, f)); const last = pace(hi, forms[n - 1]); for (let m = GRAIN / 2; m < EASE; m += GRAIN) c.push(c[c.length - 1] + GRAIN / lerp(last, 1, smooth(0, EASE, m)));
  }
  /** seconds of the match after t real ones since the hold on the line */
  private at(t: number): number {
    const c = this.clock, n = c.length - 1; if (t <= 0) return 0; if (t >= c[n]) return n * GRAIN + t - c[n]; let i = 0, j = n; while (j - i > 1) { const m = (i + j) >> 1; if (c[m] > t) j = m; else i = m; } return (i + (t - c[i]) / (c[j] - c[i])) * GRAIN;
  }
  /** dt real seconds more: how much of the match goes by in them. However they are cut into pictures, it adds up to the same */
  run(dt: number): number { const was = this.at(this.t); this.t += dt; return this.at(this.t) - was; }
  /** the match is back at full pace: from here on its clock is the usual one */
  get over() { return this.t >= this.clock[this.clock.length - 1]; }
  /** for the lens (director.ts): real seconds since the line after which m seconds of the match are on the screen */
  real(m: number): number { const c = this.clock, n = c.length - 1, u = Math.max(0, m) / GRAIN, i = Math.min(n - 1, Math.floor(u)); return HOLD + DRAWN + (u >= n ? c[n] + (u - n) * GRAIN : lerp(c[i], c[i + 1], u - i)); }
  /** seconds of the match the others only watch before their party begins (Party.pause): so the lens finds the scorer where it always has */
  get waits() { return Math.max(0, this.shows - JOY); }
}

/** A goal has just been given: what app.ts, and every tool that measures with its clock, sets on that clock (Clock in actors.ts). until = when the picture of the scorer comes, Show.leaves */
export function tell(S: Pick<Sim, 'ghost' | 'fly' | 'ball'>, until: number, even = false) { return { stop: HOLD, slow: 0, tsWant: 1, curve: new GoalBeat(foresee(S, Math.sign(S.ball.x)), until, even) }; }
