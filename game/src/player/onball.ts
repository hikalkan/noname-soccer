import { clamp, hypot, lerp, smooth } from '../core/math.ts';

/**
 * The legs of a man who runs with the ball. The simulation has a step counter and plays the ball on it; his body has steps of its own, it was running before he got the ball, and a hard turn puts the
 * two out of step. Then the ball leaves while his boot is still behind him. Here they find together again, and a boot that swings goes to a ball he takes another way. Shares, metres and seconds, no bones.
 */
export const ONBALL = {
  /** cycles his legs may be ahead of the counter, or behind it, before the other foot is the nearer one for the next touch: to wait takes longer than to hurry */ AHEAD: 0.2, BEHIND: 0.4, /** how soon he has made up for it, 1/s */ SOON: 9, /** and cycles a man who needs a boot under him right now gets ahead of it at most: more than that he has to wait for again, and until then no boot is at the ball when it is played */ LEAVES: 0.02,
  /** share of his pace he gives up at most while he waits on the boot that carries him: slow, and on the run; and how much quicker he steps to catch up, but nobody takes more than so many double steps a second */ WAITS: 0.5, RUNS: 0.25, HURRY: 0.7, STEPS: 2.5,
  /** m/s from which he is on the run, and at which he is all the way; m the boot he waits on may be behind him, and from where on it has to go */ FROM: 2.5, FULL: 5, TRAIL: [0.1, 0.35],
  /** m/s the ball is sent aside all of a sudden: from here on it is a cut, and here it is a sharp one. How soon that is over, 1/s */ CUT: 2, SHARP: 5, OVER: 9, /** and how soon his legs are done with it, 1/s: the next step still belongs to it */ LATE: 2.5,
  /** m from the middle of him to a ball he has caught up with: from the first one on he stretches out for it, at the second one he does with all he has, and nearer than the last two his next step does it */ SEES: 1.3, WANTS: 0.95, HAS: [0.75, 0.6],
  /** share of the swing from which a boot can go to it, and has the whole way behind it; m of air from which it does not get there any more, and from which it does */ LIFTS: 0.12, THERE: 0.45, FAR: 0.7, NEAR: 0.2, /** m/s it leaves its own way for the ball at most: a boot is led there, it does not snap to it */ LEADS: 7, /** m/s the ball moves about in front of him at most, as far as he can see it coming */ ROLLS: 3,
  /** m/s: only a man who is that fast pushes it into open grass. How he has it back from there is up to dribble.ts: m from the middle of him to a ball for the foot that is in front of him just then, and for any foot (SWING and HAS);
   *  the point of the running cycle at which a foot is in front of him, the other one half a cycle later, and how long before and after it that counts */ FAST: 7, GETS: [0.82, 0.54], FRONT: 0.43, ABOUT: 0.06,
} as const;
const wrap1 = (x: number) => x - Math.round(x), /** what is left of so many cycles after whole steps, 0..0.5 */ rest = (x: number) => x - Math.floor(x * 2) / 2;

export class OnBall {
  /** 0.5 = he plays it with the other foot than the one the counter means */ private other = 0; private x = 0; private z = 0; private vx = 0; private vz = 0; private had = false; private aside = 0; private out = 0; /** how far each boot has left its own way for the ball, m */ private led = [{ x: 0, z: 0 }, { x: 0, z: 0 }];
  /** m/s the ball comes nearer to him while he sprints straight on */ private nears = 0; /** `aside`, as long as his legs have to do with it */ private late = 0;

  /** where the ball is in this picture, seen from him, and how fast he runs himself */
  see(dt: number, own: boolean, x: number, z: number, vx: number, vz: number) {
    if (dt <= 0) return; const ux = (x - this.x) / dt, uz = (z - this.z) / dt, v = hypot(vx, vz) || 1, gap = hypot(x, z), near = this.had ? hypot(this.x, this.z) - gap : 0, had = this.had; this.x = x; this.z = z; this.had = own; if (!own) { this.aside = this.other = this.out = this.nears = this.late = 0; return; }
    if (had) this.aside = Math.min(this.aside + Math.abs((ux - this.vx) * vz - (uz - this.vz) * vx) / v, 2 * ONBALL.SHARP); this.aside *= Math.exp(-ONBALL.OVER * dt); this.vx = ux; this.vz = uz;
    this.late = Math.max(this.aside, this.late * Math.exp(-ONBALL.LATE * dt)); this.out = near > 0 ? smooth(ONBALL.SEES, ONBALL.WANTS, gap) * smooth(ONBALL.HAS[1], ONBALL.HAS[0], gap) : 0; this.nears = v > ONBALL.FAST && this.aside < ONBALL.CUT ? near / dt : 0;
  }

  /** 0..1: how sharply he has cut it a moment ago */
  get cuts() { return smooth(ONBALL.CUT, ONBALL.SHARP, this.late); }
  /** where it will be in `t` seconds, seen from him: as it goes now, but no foot sends it further than that meanwhile */
  in(t: number): [number, number] { const v = hypot(this.vx, this.vz), k = t * Math.min(1, ONBALL.ROLLS / (v || 1)); return [this.x + this.vx * k, this.z + this.vz * k]; }
  /** Seconds until he has a ball back that comes to him over open grass, and where it is then, seen from him, but only when that is between two steps of the counter: it is played all the same, and the boot that swings is still on its way.
   *  Otherwise a foot is in front of him before that, and his next step does it: Infinity. `pace` = cycles a second */
  back(counter: number, pace: number): [number, number, number] {
    if (this.nears <= 0) return [Infinity, 0, 0]; const gap = hypot(this.x, this.z), until = (m: number) => Math.max(0, gap - m) / this.nears, near = until(ONBALL.GETS[0]), t = until(ONBALL.GETS[1]);
    return rest(ONBALL.FRONT + ONBALL.ABOUT - counter - pace * near) - 2 * ONBALL.ABOUT < pace * (t - near) ? [Infinity, 0, 0] : [t, this.x + this.vx * t, this.z + this.vz * t];
  }

  /** cycles his legs are behind the next touch, less than 0 = ahead of it. Whichever foot gets there sooner takes it */
  lag(counter: number, ph: number) { let e = wrap1(counter + this.other - ph); if (e < -ONBALL.AHEAD || e > ONBALL.BEHIND) { this.other = 0.5 - this.other; e = wrap1(counter + this.other - ph); } return e; }
  /** what his steps gain or lose for it in `dt` seconds in which they would go on by `d` cycles, at `v` m/s. `trail` = m the boot that carries him is behind him already: from one he runs away from he does not hang, and in the air (Infinity) nothing holds him up */
  catchUp(lag: number, d: number, v: number, trail: number, dt: number) {
    const waits = lerp(ONBALL.WAITS, ONBALL.RUNS, smooth(ONBALL.FROM, ONBALL.FULL, v)) * smooth(ONBALL.TRAIL[1], ONBALL.TRAIL[0], trail); return clamp(lag * (1 - Math.exp(-dt * ONBALL.SOON)), -waits * d, Math.min(ONBALL.HURRY * d, Math.max(0, ONBALL.STEPS * dt - d)));
  }

  /** boot `s` is to be (x, z) beside its own way: as far as it gets by now. `starts` = its swing has just begun, `soon` = seconds it takes over it, 0 = as few as it can */
  lead(s: number, x: number, z: number, starts: boolean, dt: number, soon: number) {
    const o = this.led[s]; if (starts) o.x = o.z = 0; const l = hypot(x - o.x, z - o.z), k = Math.min(soon > dt ? dt / soon : 1, (ONBALL.LEADS * dt) / (l || 1)); o.x += (x - o.x) * k; o.z += (z - o.z) * k; return o;
  }
  /** has boot `s` left its own way, by more than `m`? */
  leads(s: number, m = 0.02) { return hypot(this.led[s].x, this.led[s].z) > m; }
  /** share of the way to the leather a boot makes, `u` = 0..1 through its swing, `air` = m between the two. With every step just before it comes down, and at once when he takes it another way or gets to one that has run ahead of him */
  reach(u: number, air: number) {
    const step = smooth(0.55, 0.76, u) * (1 - smooth(0.76, 0.96, u)) * smooth(0.43, 0.03, air) * 0.8, now = Math.max(smooth(ONBALL.CUT, ONBALL.SHARP, this.aside), this.out);
    return Math.max(step, now * smooth(ONBALL.LIFTS, ONBALL.THERE, u) * (1 - smooth(0.85, 1, u)) * smooth(ONBALL.FAR, ONBALL.NEAR, air) * 0.9);
  }
}
