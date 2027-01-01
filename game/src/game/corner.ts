import { clamp, lerp } from '../core/math.ts';
import { go } from './ai.ts';
import { F } from './field.ts';
import { press } from './intent.ts';
import { RAID } from './lastcorner.ts';
import { hypot } from './metric.ts';
import { LAW } from './rules.ts';
import type { Sim } from './sim.ts';
import type { Pl, Post } from './types.ts';

/*
 * A corner, from the moment everybody finds his place until the ball is somebody's. Three men run to the near post, the middle and the far post, a fourth one stays on the penalty spot, one shows himself for the
 * short one and one waits on the arc for what is headed out. All of them run every time, whoever the ball is meant for: nobody can read it off them. The others have a man each, see him go and go after him, a moment
 * later. Two of them guard the posts and two stay up for the counter. Whom somebody plays is left alone all the time.
 * Places are [metres from the goal line, metres from the middle of the goal towards the flag]. Seconds.
 */
type Place = readonly [number, number];
type Part = 'near' | 'far' | 'middle' | 'short' | 'arc' | 'spot';
export const CORNER = {
  /** how much further off than any other cross it may come down: from so far out nobody puts it on a forehead every time, and he has to go and get it */ STRAY: 2.4,
  /** where a run ends, or where he stands */ TO: { near: [6.6, 6.2], far: [8.4, -7.6], middle: [9.8, -0.6], short: [6.5, 22.5], arc: [18.5, 0], spot: [13, -2] } as Record<Part, Place>,
  /** the runs begin here, the one to the penalty spot at the last place. Who starts where is another matter every time: they cross each other, or go straight */ FROM: [[12, 2.6], [14.2, -0.4], [12.4, -3.6], [16.5, -5]] as readonly Place[], WAYS: [[0, 1, 2], [2, 1, 0], [1, 0, 2], [2, 0, 1]],
  /** no run ends on the same blade of grass twice, metres */ LOOSE: 0.9,
  /** he sets off so that he is there this much before the ball */ EARLY: 0.15,
  /** a marker stands goal side of his man, metres; nobody who is out there needs him that close */ GAP: { near: 0.85, far: 0.85, middle: 0.85, spot: 1.1, short: 3.2, arc: 2.2 } as Record<Part, number>, FRONT: { near: 0.4, middle: 0.4, spot: 0.4 } as Partial<Record<Part, number>>,
  /** he sees his man go: faster than this, m/s, and after so many seconds he goes too, the slowest rival and the quickest one, everybody else, and one a bit later than the other */ GOES: 2.2, SLOW: 0.38, QUICK: 0.18, SEES: 0.26, SPREAD: 0.12,
  /** the second ball: so long everybody stays where he is of use, and no longer once it is that far from the goal, metres */ SECOND: 2.2, AWAY: 27, /** and this far from the middle whoever has it can still cross it */ WIDE: 12,
  /** a bar this short is meant for the near post, this long for the far one */ TAP: 0.2, FULL: 0.8,
  /** the computer: how often it plays it short, and what it thinks of the rest */ SHORT: 0.2, LIKES: { near: 1, far: 0.9, middle: 0.6, spot: 0.45 } as Partial<Record<Part, number>>,
};
/** the parts in the order in which they are given away, and who is made for them: the less the better */
const PARTS: readonly Part[] = ['near', 'far', 'middle', 'short', 'arc', 'spot'];
/** and in which the others look after them: the centre-backs take whoever comes in front of the middle of the goal and beyond it */
const GUARDED: readonly Part[] = ['middle', 'far', 'near', 'spot', 'short', 'arc'];
const AIR: Partial<Record<Post, number>> = { st: 0, cb: 1, wf: 2, cm: 3, dm: 4, wm: 5, wb: 6 }, FEET: Partial<Record<Post, number>> = { wm: 0, wb: 0, wf: 1, cm: 2, dm: 3, st: 5, cb: 6 }, SHIELD: Partial<Record<Post, number>> = { dm: 0, cm: 1, wm: 2, wb: 2, wf: 3, st: 4, cb: 6 };
const FIT: Record<Part, Partial<Record<Post, number>>> = { near: AIR, far: AIR, middle: AIR, short: FEET, arc: SHIELD, spot: SHIELD };
/** the best of them, taken out of the list */
function take(men: Pl[], fit: Partial<Record<Post, number>>): Pl | null { let b = 0; for (let i = 1; i < men.length; i++) if ((fit[men[i].post] ?? 9) < (fit[men[b].post] ?? 9)) b = i; return men.splice(b, 1)[0] ?? null; }
/** seconds a cross is in the air over D metres, as Sim.release strikes it */
const hangs = (D: number) => 0.74 + D * 0.021;

interface Job { x: number; z: number; /** what he is up to, as an attacker or with regard to `man` */ part: Part | 'post'; /** the one he looks after */ man?: Pl; /** seconds until he has seen that one go, and since when that one goes, -1 = not yet */ slow: number; since: number }

export class Corner {
  private S: Sim; private jobs: (Job | null)[] = Array(22).fill(null); private by: Pl | null = null; /** which goal, and which flag */ private d = 1; private side = 1;
  /** match time at which somebody has got to the ball first, -1 = it is still on its way */ private met = -1;
  constructor(S: Sim) { this.S = S; }
  private at([u, w]: Place): [number, number] { return [this.d * (F.HX - u), w * this.side]; }
  /** where the ball is, as a place */
  private get ball(): Place { const b = this.S.ball; return [F.HX - b.x * this.d, b.z * this.side]; }

  /** everybody finds his place */
  begin() {
    const S = this.S, s = S.set!, t = s.team, d = (this.d = S.dir[t]), sg = (this.side = Math.sign(s.z) || 1), R = S.rng; this.by = s.taker; this.met = -1; this.jobs.fill(null);
    const put = (p: Pl, x: number, z: number, job: Omit<Job, 'x' | 'z' | 'slow' | 'since'> | null) => { p.x = x; p.z = z; if (job) this.jobs[p.id] = { slow: 0, since: -1, ...job, x, z }; };
    // three stay at home, whatever the formation: a centre-back only goes up where there is a place left for him
    const own = S.mates(t).filter((p) => p !== s.taker), up = own.filter((p) => p.idx && p.role !== 'DF'), back = own.filter((p) => p.role === 'DF'), high = back.find((p) => p.idx === 2); if (high && up.length < PARTS.length) { up.push(high); back.splice(back.indexOf(high), 1); }
    for (const p of own) if (!p.idx) put(p, -d * F.HX * 0.9, 0, null); for (const p of back) put(p, d * (F.HX - 40 - p.idx * 3), p.fz * 24, null);
    // the last one of all (lastcorner.ts): the keeper comes on top of them, one man more than the others can look after
    const way = R.pick(CORNER.WAYS), gk = S.raid.joins(t), men: [Part, Pl][] = []; PARTS.forEach((part) => { const p = take(up, FIT[part]); if (p) men.push([part, p]); }); if (gk) men.push(['spot', gk]);
    for (const [part, p] of men) {
      const k = ['near', 'middle', 'far', 'spot'].indexOf(part), [u, w] = p === gk ? RAID.TO : CORNER.TO[part], off = () => R.range(-CORNER.LOOSE, CORNER.LOOSE); put(p, ...this.at(k < 0 ? [u, w] : p === gk ? RAID.FROM : CORNER.FROM[way[k] ?? k]), { part }); if (k >= 0) [this.jobs[p.id]!.x, this.jobs[p.id]!.z] = this.at([u + off(), w + off()]);
    }
    for (const p of up) put(p, ...this.at([22, -10]), null);
    // the others: a keeper, a man at either post, two up for the counter, everybody else has a man
    const foes = S.mates(1 - t), free: Pl[] = []; for (const p of foes) { if (!p.idx) put(p, d * (F.HX - 0.9), sg * 0.4, null); else if (p.idx >= 9) put(p, d * (F.HX - 24 - p.idx), (p.idx - 9.5) * 14, null); else if (p.post === 'fb' || p.post === 'wb') put(p, d * (F.HX - 0.6), (p.fz < 0 ? -1 : 1) * (F.GW - 0.5), { part: 'post' }); else free.push(p); }
    const slow = S.rival(1 - t) ? lerp(CORNER.SLOW, CORNER.QUICK, S.hard) : CORNER.SEES; for (const [part, man] of men.sort((a, b) => GUARDED.indexOf(a[0]) - GUARDED.indexOf(b[0]))) { const p = take(free, part === 'short' || part === 'arc' ? FEET : { cb: 0, dm: 1, cm: 2, wm: 3, wf: 4 }); if (!p) break; put(p, ...this.goalSide(man, part), { part, man }); this.jobs[p.id]!.slow = slow + R.range(0, CORNER.SPREAD); }
    for (const p of free) put(p, ...this.at([7, 0.5]), null);
  }
  /** between his man and the goal, in front of it a bit towards the flag as well: that is where the ball comes from. At the far post it would only fly over him there */
  private goalSide(m: Pl, part: Part): [number, number] {
    const x = this.d * F.HX - m.x, l = hypot(x, m.z) || 1, k = Math.min(CORNER.GAP[part], l) / l, front = (CORNER.FRONT[part] ?? 0) * this.side; return [m.x + x * k, m.z - m.z * k + front];
  }

  // ------------------------------------------------------------------ whom it is for
  /** his part in the attack, null = none */
  private part(q: Pl): Part | null { const j = this.jobs[q.id]; return j && !j.man && j.part !== 'post' ? j.part : null; }
  /** Where the ball has to come down for him: at the end of his run. Somebody a person plays runs wherever that one likes, so it goes to where he is off to now */
  meets(q: Pl): [number, number] { const j = this.jobs[q.id]; return j && !this.S.who(q) ? [j.x, j.z] : [this.d * Math.min((q.x + q.vx * 0.55) * this.d + 0.8, F.HX - 4.2), q.z + q.vz * 0.55]; }
  /** Whom does the cross button mean? The arrow points at the near or the far post, up the pitch at the penalty spot, or at the keeper when he has come up; without one the bar says how far it goes, a tap to the near post, all of it to the far one */
  aim(p: Pl, mx: number, mz: number, charge: number): Pl | null {
    const S = this.S; if (charge > 0) ({ mx, mz } = press(S, p, mx, mz, charge)); const near = mz * this.side, out = -mx * this.d, { TO, TAP, FULL } = CORNER;
    const [u, w] = hypot(mx, mz) <= 0.2 ? [TO.near[0], lerp(TO.near[1], TO.far[1], clamp((charge - TAP) / (FULL - TAP), 0, 1))] : out > 0.5 && out > 1.4 * Math.abs(near) ? (S.raid.man ? RAID.TO : TO.spot) : [TO.near[0], near > 0 ? TO.near[1] * Math.min(1, near / 0.6) : TO.far[1] * Math.min(1, -near / 0.6)];
    const [x, z] = this.at([u, w]); let best: Pl | null = null, bs = 1e9; for (const q of S.mates(p.team)) { const k = this.part(q); if (q === p || !S.raid.plays(q) || q.state === 'down' || (S.who(q) ? hypot(this.d * F.HX - q.x, q.z) > 21 : !k || k === 'short' || k === 'arc')) continue; const [X, Z] = this.meets(q), c = hypot(X - x, Z - z); if (c < bs) { bs = c; best = q; } }
    return best;
  }
  /** who has come for the short one: he is meant by the pass button as long as no arrow says anything else */
  get short(): Pl | null { const S = this.S; return S.ps.find((q) => this.part(q) === 'short' && !q.off && q.state !== 'down') ?? null; }
  /** The through ball while no arrow says anything. Straight ahead of the taker is the goal line, so the one who has come short stands at the very edge of what he looks at and walks into it while the button is down. That is nobody's wish:
   *  once a man has the ring, `was`, a longer press may pass it on to somebody further away, never back to a nearer one */
  onward(was: Pl, q: Pl): Pl { const b = this.S.ball, far = (m: Pl) => hypot(m.x - b.x, m.z - b.z); return !was.off && was.state !== 'down' && far(q) < far(was) ? was : q; }
  /** The computer takes it. Now and then short, otherwise to one of the four, rather to somebody with grass around him */
  serve(p: Pl) {
    const S = this.S, R = S.rng, men = S.mates(p.team).filter((q) => q !== p && this.part(q)), short = this.short; if (short && R.chance(CORNER.SHORT)) { S.startKick(p, 'pass', 0.3, 0, 0, short); return; }
    let to: Pl | null = null, bs = 0; for (const q of men) { const v = (q.idx ? CORNER.LIKES[this.part(q)!] ?? 0 : RAID.LIKED) * (1 + 0.15 * Math.min(3, S.space(q.x, q.z, 1 - p.team))) * R.range(0.4, 1); if (v > bs) { bs = v; to = q; } } S.startKick(p, 'cross', 0.7, 0, 0, to);
  }

  // ------------------------------------------------------------------ until the ball is somebody's
  /** every step, before anybody thinks */
  step() {
    const S = this.S, b = S.ball; if (!this.by || S.phase === 'setpiece') return; if (S.phase === 'play' && this.met < 0 && b.last !== this.by) this.met = S.now;
    // played short, and he has it out there: his mates move as they like, but the cross is still to come, so nobody lets go of his man yet
    const wide = b.owner?.team === this.by.team && Math.abs(this.ball[1]) > CORNER.WIDE, on = S.phase === 'play' && (!b.owner || wide) && this.ball[0] < CORNER.AWAY && (this.met < 0 ? S.sinceKick < 3 : S.now - this.met < CORNER.SECOND); if (on && !wide) return;
    for (const p of S.ps) { const j = this.jobs[p.id]; if (!j || (on && j.man)) continue; const plan = S.plan[p.id]; plan.x = p.x; plan.z = p.z; plan.run = false; p.think = 0; this.jobs[p.id] = null; } if (!on) this.by = null;
  }
  /** Where he goes while the corner is awaited or on its way. False = nowhere in particular */
  runs(p: Pl): boolean {
    const S = this.S, j = this.by && this.jobs[p.id]; if (!j) return false; if (j.man) return this.mark(p, j, j.man); if (j.part === 'post') { if (this.met >= 0) return false; go(p, j.x, j.z, 0.3, 2); p.shuffle = true; return true; }
    const k = this.by!.kick, up = S.phase === 'play'; if (!up && k?.kind !== 'cross') return false; if (j.part === 'short' || j.part === 'arc') { this.waits(p, j.part); return true; }
    // not before the ball: he is only on his way when it is time, and at a sprint then. Once somebody has got to it he stays there with his eyes on it
    const left = hangs(hypot(j.x - S.ball.x, j.z - S.ball.z)), T = up ? this.left(j) : left + k!.at - this.by!.t; if (this.met < 0 && S.eta(p, j.x, j.z, 0.3) > T - CORNER.EARLY) go(p, j.x, j.z, 0.25, 0.5); else { p.wx = p.wz = 0; p.run = false; p.shuffle = true; } return true;
  }
  /** seconds until the ball could be at the end of his run */
  private left(j: Job) { const s = this.at([0.35, F.HZ - 0.35]); return hangs(hypot(j.x - s[0], j.z - s[1])) - this.S.sinceKick; }
  /** the second wave: on the arc and beside it, the further out the nearer to goal the ball is, and on its side */
  private waits(p: Pl, part: 'short' | 'arc') {
    const [u, w] = this.ball, met = this.met >= 0, [x, z] = this.at(part === 'arc' ? [met ? clamp(u + 9, 15, 20) : CORNER.TO.arc[0], met ? clamp(w * 0.6, -7, 7) : 0] : [met ? clamp(u + 7, 13, 19) : 17, met ? clamp(w * 0.6 + 8, 2, 14) : 9]); go(p, x, z, 0.5, 2.5); p.shuffle = !p.run;
  }
  /** Goal side of his man, and after him when he has seen him go. Where the ball is meant to go he does not know: what he sees is the man */
  private mark(p: Pl, j: Job, m: Pl): boolean {
    const S = this.S, wait = S.phase === 'setpiece', part = j.part as Part; if (m.off || (this.met >= 0 && (part === 'short' || part === 'arc')) /* once it has been met these two are free to break */) return false; if (hypot(m.vx, m.vz) > CORNER.GOES) { if (j.since < 0) j.since = S.now; } else if (hypot(m.vx, m.vz) < 1) j.since = -1;
    if (j.since < 0 || S.now - j.since > j.slow) [j.x, j.z] = this.goalSide(m, part); let { x, z } = j; if (wait) { const s = S.set!, dx = x - s.x, dz = z - s.z, l = hypot(dx, dz) || 1, r = LAW.AWAY + 0.3; if (l < r) { x = s.x + (dx / l) * r; z = s.z + (dz / l) * r; } }
    const far = hypot(x - p.x, z - p.z); if (wait && far < 0.9) return false; go(p, x, z, 0.2, 1); p.shuffle = !p.run; return true;
  }
}
