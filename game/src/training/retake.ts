// One frame of a marked moment, played again and again on the real Sim. It is not the old match that goes on: places, directions, speeds and the ball are those of the film, everything else begins anew. No page, tools/retake.ts plays it as it is.
//   const r = new Retake(sim, take); r.hear = (n) => ...;
//   r.step(dt, input)     instead of sim.step(). Everybody stands in his place until press(), then it runs until the ball is dead, and everybody is back in his place
//   r.press()             begins, and while it is on goes back to the beginning. again() only goes back
import { clamp, hypot, wrapPi } from '../core/math.ts';
import { F } from '../game/field.ts';
import type { Sim } from '../game/sim.ts';
import { BTNS, newBtn, type BtnName, type Input } from '../game/types.ts';
import { clear, Friendly } from './drills.ts';
import { having, man, mine, type Take } from './moment.ts';
import { LOOP, quiet, type End, type Loop } from './session.ts';

export type Tell = { e: 'place' | 'ready' | 'go' } | { e: 'end'; end: End };
/** m/s: whoever was sliding or falling in the film is on his feet here, and no faster than somebody who runs */
const RUN = 9;
/** the minutes of each period, from and how many. The last ones are never reached: the final whistle and what leads up to it belong to a match */
const MINUTES = [[0, 45], [45, 45], [90, 15], [105, 15]], LATE = 2.5;
const OFF = newBtn();

export class Retake implements Loop {
  readonly S: Sim; readonly take: Take; hear: (n: Tell) => void = () => {}; /** everybody stands and waits for press() */ waiting = true; end: End | null = null; left = Infinity; placed = false;
  private due = true; private begun = false; private told = false; private held = 0; /** held since before it began: means nothing until it has been let go */ private stale = new Set<BtnName>(); private time = 0; private score: [number, number];
  constructor(S: Sim, take: Take) { this.S = S; this.take = take; const { film: f, row, side } = take, s = [f.v(row, 'score0'), f.v(row, 'score1')]; this.score = [s[side], s[1 - side]]; }

  press() { if (this.due) return; if (this.waiting) this.begun = true; else this.due = true; }
  again() { this.due = true; }
  step(dt: number, input: Input) {
    this.placed = false; if (this.end && (this.left -= dt) <= 0) this.due = true; if (this.due) { this.place(); return; }
    if (this.waiting) { if (!this.begun) { if (!this.told) { this.told = true; this.hear({ e: 'ready' }); } return; } this.go(input); }
    const { S } = this; S.step(dt, this.fresh(input)); if (!this.end) { this.end = this.over(dt); if (this.end) { this.left = LOOP.REST; this.hear({ e: 'end', end: this.end }); } } quiet(S, this.end === 'foul' || this.end === 'offside', this.time, this.score);
  }
  /** Whoever starts with a button in his hand has not asked for a shot. Directions and sprint count at once, they set nothing off */
  private fresh(I: Input): Input { if (!this.stale.size) return I; const o = { ...I }; for (const k of this.stale) { o[k] = OFF; if (!I[k].down) this.stale.delete(k); } return o; }

  /** the frame as a photograph: everybody where he was, and nobody moves */
  private place() {
    const { S, take } = this, { film: f, row, side } = take, has = having(f, row), v = (c: string) => f.v(row, c), of = (c: string) => (v(c) < 0 ? null : S.ps[mine(v(c), side)]), d = side ? -v('dir') : v('dir'), b = S.ball, [from, n] = MINUTES[v('period') - 1];
    S.dir = [d, -d]; S.period = v('period'); S.lastMinute = false; S.rules = new Friendly(S); clear(S, (p) => !v(`p${mine(p.id, side)}.out`)); this.time = (S.len * clamp(v('minute') - from, 0, n - LATE)) / n;
    for (const p of S.ps) if (!p.off) { const k = `p${mine(p.id, side)}.`; p.x = v(k + 'x'); p.z = v(k + 'z'); p.face = wrapPi(v(k + 'face')); }
    S.refs.forEach((r, i) => { const x = v(`r${i}.x`), z = v(`r${i}.z`); r.vx = r.vz = 0; r.clip = ''; if (Math.abs(x) < F.HX + 9 && Math.abs(z) < F.HZ + 9) { r.x = x; r.z = z; } });
    S.putBall(v('bx'), v('bz')); S.pred.length = 0; /* the lens would follow the way of the last attempt */ b.y = Math.max(F.BALL, v('by')); b.last = of('last'); b.lastTeam = has === side ? 0 : 1; S.people.give(S.me, S.ps[mine(man(take), side)]);
    const o = of('owner'); if (o) { S.gain(o, true); o.juke = 0; o.ownT = this.since((r) => f.v(r, 'owner') === v('owner')); } else { b.target = of('target'); S.sinceKick = this.since((r) => !f.head.events.some(([at, e]) => at === r && e === 'kick')); }
    S.had = b.lastTeam; S.wonAt = S.now - this.since((r) => f.v(r, 'owner') < 0 || having(f, r) === has);      // otherwise the computer would take it that the ball has only just been won
    S.events.length = 0; quiet(S, false, this.time, this.score); this.due = this.begun = this.told = false; this.waiting = this.placed = true; this.end = null; this.left = Infinity; this.held = 0; this.stale.clear(); this.hear({ e: 'place' });
  }
  /** seconds for which it has been like that in the film, up to six: nobody who plays looks further back */
  private since(so: (row: number) => boolean) { const { film: { head: { fps } }, row } = this.take; let n = 0; while (n < 6 * fps && row - n >= 0 && so(row - n)) n++; return n / fps; }
  /** And it moves, as fast as it did. Everybody runs on the way he was going until it is his turn to think, and they do not all think in the same step */
  private go(I: Input) {
    const { S, take: { film: f, row, side } } = this, v = (c: string) => f.v(row, c); for (const p of S.ps) if (!p.off) { const k = `p${mine(p.id, side)}.`, x = v(k + 'vx'), z = v(k + 'vz'), q = Math.min(1, RUN / (hypot(x, z) || 1)); p.vx = x * q; p.vz = z * q; p.think = (p.id % 10) * 0.03; Object.assign(S.plan[p.id], { x: p.x + p.vx, z: p.z + p.vz, run: v(k + 'run') > 0 }); }
    Object.assign(S.ball, { vx: v('bvx'), vy: v('bvy'), vz: v('bvz') }, S.ball.owner ? {} : { curl: v('curl'), lift: v('lift'), wob: v('wob') }); S.tick += 4 - (S.tick % 5);      // with every fifth step the match works out where the ball is going: the first one has to be such a step, nobody can go for a ball without it
    for (const k of BTNS) if (I[k].down || I[k].pressed || I[k].released) this.stale.add(k); this.waiting = false; this.hear({ e: 'go' });
  }
  private over(dt: number): End | null {
    const S = this.S, o = S.ball.owner; if (S.phase === 'goal') return S.lastGoal === 0 ? 'goal' : 'conceded'; if (S.phase !== 'play') { const why = S.set?.why; return why === 'offside' ? 'offside' : why === 'foul' || why === 'handball' ? 'foul' : 'out'; }
    this.held = o && !o.idx ? this.held + dt : 0; return this.held > LOOP.HANDS ? 'saved' : null;
  }
}
