import { Vector3, type PerspectiveCamera } from 'three';
import { clamp, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import { F } from './field.ts';
import { FOV } from './follow.ts';
import { behindWall, boards, stand } from './perimeter.ts';
import { G, type Sim } from './sim.ts';
import type { Pl, SetPiece } from './types.ts';

/*
 * From the moment the ball is out until the man who throws it in has it in front of his chest. The simulation lets it roll on, waits until he stands at the line and then simply gives it to him.
 * The picture has the same time for it and nothing more, so it decides at once how he gets it:
 *  - it stops near the line, or the boards send it back there: the grass takes a little more of its pace and he goes the last steps to it;
 *  - it is gone for good: it runs on out of the picture or behind the boards, and he takes another one, as they lie ready round every pitch. That one is never seen to appear: somebody outside the
 *    picture tosses it to him, or he bends over it with his back to the lens.
 * One ball is all there is to be seen of it. Only when the other one has to be on its way to the near line before the first has left the picture, that one rolls on out there as a `stray` for the moment it still takes.
 * When it does so on the shortest way in, the other one is tossed from beside it: the two never meet.
 * Nothing of this gets back into the simulation.
 */
const STEP = 1 / 60, /** samples of its way: four seconds */ N = 240;
export const FETCH = {
  /** seconds after the simulation has him at the line until his hands are on it; the same once he throws at once, seen from the start of his throw */ LEAD: 0.18, HASTE: 0.12,
  /** he begins to bend that long before it and is upright again that long after it, s */ BEND: 0.42, RISE: 0.36, /** so long after it one that nobody was to see has come up behind his thighs and his seat, s */ VEIL: 0.15,
  /** how far in front of him it is then, and how far from his place he goes for it, m */ ARM: 0.5, WALK: 1.8,
};
/** he goes his own way to it for the last moments, s, and stands still that long before his hands are there: nobody bends down with one foot in the air */
const OWN = 0.72, STAND = 0.15, /** so long after it he goes back to the line, s, and as fast as that on the average, m/s; at a trot when it is far */ BACK = 0.12, PACE = 1.35;
/** The simulation does not know of the ball out there. m/s: from here on it has him slide past his place at the line, and then its way is no longer one to the ball; and on his way there nobody is drawn faster than that, whatever is added to his run */
const PAST = 3, HURRY = 11, /** how soon he has turned to it then, 1/s, and how fast his feet turn him at most, rad/s */ ROUND_SOON = 12, ROUND_TOP = 10, /** so near to the ball, m, he makes way for it until he bends down, so fast at most, m/s, and how quickly he gathers that pace, m/s2 */ BESIDE = 0.65, ASIDE = 4, SHIFT = 40;
/** the simulation never begins a throw-in sooner after the ball was out, s */
const SOON = 0.567, /** no rolling ball loses more than that, m/s2: long grass, and the last resort */ GRASS = [4.5, 6.5, 9, 11], MUD = 14, /** then he even goes that far for it, m, and still further when it lies on his way and he need not run faster than that, m/s */ FAR = 3, ALONG = 4.2, RUN = 8.5, /** what is left of its pace when it bounces in there, and in the last resort */ GRAB = 0.6, STUCK = 0.25, /** one that is to leave the picture, and one that has come far enough */ SLICK = 1.2, STOP = 12;
/** another one stays behind his back no longer than that after he has got hold of it, s, and that long before the computer throws he turns round with it in any case, s */
const HIDE = 0.7, ROUND = 0.1, /** so far over the line the lit boards hide all of a ball on the grass, m */ BEHIND = 5.2 + 1.1 * F.BALL;
/** a tossed ball: how high he catches it and how high it was let go, from below, m; for how long it is on its way, s, and how fast it comes at the most, m/s. That it is on its way earlier than planned, s */
const TOSS = { AT: 1.15, FROM: 0.3, MOST: 0.65, LEAST: 0.2, FAST: 16.5, EARLY: 0.16 };
/** so far beside the shortest way it may come in, rad: he still has it in front of him. And how far the whole of its way stays from that of the first one, m */
const ASLANT = [0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85], APART = 1.3, /** so many times the shortest way it may be from there. It takes no longer for it, so it is that much faster as well */ DETOUR = 1.25;
/** so much of the grass round it, m, has something of a ball: the ball itself, and in the last light its shadow as well */
const BARE = 1.1 * F.BALL, SHADE = 0.5;
/** Grow caps the radius at 2.1x, lifting the centre by up to another 1.1 radii. */
const HULL = (2.1 + 1.1) * F.BALL;
type Free = ReturnType<Sim['ghost']>;
const _v = new Vector3();

export class Retrieve {
  set: SetPiece | null = null; p: Pl | null = null; /** seconds until his hands are on the ball, below 0 = since then. One picture shows the very moment, 0, however few there are in a second */ left = Infinity; /** how long before that picture it was, s: the next one makes up for it */ private over = 0;
  /** where they get to it */ at = new Vector3(); /** the way he faces then */ f = 0; /** how far he is from where the simulation has him, m, and how much faster, m/s */ x = 0; z = 0; vx = 0; vz = 0;
  /** it is the ball that has gone out */ own = true; /** it lies on his way: he runs straight to it and not to the line first */ private direct = false; /** the simulation has him slide past his place: he goes on to it from there, and that is the way he faces meanwhile, null = not yet */ private past = false; private h: number | null = null; /** how fast he makes way for it, m/s */ private aside = 0; /** the other one lies where nobody sees it before he has it */ private hidden = false; /** and with it he keeps his back to the lens until the first one is out of sight */ private waits = false;
  private way = new Float32Array((N + 1) * 3); private t0 = 0; private run = 1; /** the other one was tossed that long before he catches it, s, 0 = not yet, and that far away, m, so far beside the shortest way, rad */ private toss = 0; private from = 0; private slant = 0;
  /** the moment of its own way the ball is at, s: the same as in the match until he bends down, then it keeps the date with his hands, `due` */ private now = 0; private due = 0; /** how far ahead he runs, m: he has to brake for it earlier than the simulation does */ private ahead = 0;
  /** where he is and how fast, on his own way to the ball and back */ private q = { x: 0, z: 0, vx: 0, vz: 0, on: false }; /** seconds he needs back to the line, -1 = not on his way yet, 0 = he throws it from where he is; and how far from it he stays, m */ private home = -1; private hx = 0; private hz = 0;
  /** the first ball while the other one is in the air or in his hands already, and where it was in the last picture, which `at` tells before that as well. It goes on as it was planned, so it neither jumps nor changes its pace */ readonly stray = { on: false, at: new Vector3() };

  clear() { this.set = this.p = null; this.left = Infinity; this.x = this.z = this.vx = this.vz = this.toss = this.slant = this.due = this.over = this.aside = 0; this.q.on = this.rushed = this.hidden = this.waits = this.direct = this.past = this.stray.on = false; this.h = null; this.home = -1; }
  /** he throws it straight from the turf: there is no time to swing it behind his head */ rushed = false;
  /** he goes his own way: the small corrections of the simulation mean nothing to him */
  get alone() { return this.q.on; }
  /** how far he turns from the way the simulation has him face: to the ball for the last moments, and on a way of his own he faces where he runs */
  turn(face: number) {
    const l = this.left, k = smooth(0.55, 0.15, l), q = this.q; if (this.past && l > 0) return wrapPi((this.h ??= face) - face); if (!this.direct || !q.on || l <= 0) return wrapPi(this.f - face) * k;
    const way = Math.atan2(q.vx, q.vz); return wrapPi(way + wrapPi(this.f - way) * k - face) * smooth(0, 0.2, this.run - l);
  }
  /** 0 = upright, 1 = down at the turf; a ball that bounces is taken higher */
  get bend() { const l = this.left; return smooth(1.1, 0.3, this.at.y) * (l > 0 ? smooth(FETCH.BEND, 0.05, l) : 1 - smooth(0.02, FETCH.RISE, -l)); }
  /** the middle of the ball in the picture of moment `t`, as long as nobody has it in his hands */
  ball(o: Vector3, t: number) {
    const l = Math.max(0, this.left), T = this.toss; if (T) { const u = l / T; o.copy(this.at); o.y = lerp(TOSS.AT, TOSS.FROM, u) + (G / 2) * l * (T - l); o.x += Math.sin(this.slant) * this.from * u; o.z += Math.sign(o.z) * Math.cos(this.slant) * this.from * u; return o; }
    return t < this.t0 ? o : this.sample(o, this.own ? this.now : t);
  }
  /** he has another one in his hands, but it is still so low that it could be seen between his legs: only behind his back it takes the place of the first, and not before that one is out of sight. Until then he does not turn round with it either */
  get veiled() { return this.hidden && (this.left > -FETCH.VEIL || this.waits); }
  private sample(o: Vector3, t: number) { const u = clamp((t - this.t0) / STEP, 0, N), i = Math.min(N - 1, Math.floor(u)), W = this.way, k = u - i, a = i * 3; return o.set(lerp(W[a], W[a + 3], k), lerp(W[a + 1], W[a + 4], k), lerp(W[a + 2], W[a + 5], k)); }

  /** the ball is out: how does he get it? */
  plan(S: Sim, s: SetPiece) {
    const p = s.taker, sg = Math.sign(s.z) || 1, X = s.x, Z = s.z + sg * 0.32; this.clear(); this.set = s; this.p = p; this.t0 = S.now; this.own = true; this.f = sg > 0 ? 0 : Math.PI; if (S.phase === 'setpiece') { this.left = -9; return; }      // he has been put there: it is in his hands
    const T = Math.max(SOON, S.eta(p, X, Z, 0.32) + 0.08) + FETCH.LEAD, n = Math.min(N, Math.round(T / STEP)), W = this.way; this.left = T; this.run = Math.min(T, 1.8); this.ahead = Math.min(0.75 * Math.max(0, this.run - OWN), 0.12 * hypot(p.x - X, p.z - Z));
    /** how far from his place he would have to go for it, m */
    const off = () => { const a = n * 3; return W[a + 1] < 1 && hypot(W[a] - W[a - 3], W[a + 2] - W[a - 1]) < 3 * STEP ? Math.max(0, hypot(W[a] - X, W[a + 2] - Z) - FETCH.ARM) : 9; };
    let hit: Free | null = null, met = 0; /** does it stop where he can get it? No longer grass than that takes */
    const stops = (grass: number[], walk: number) => { let best = 0, least = walk; for (const a of grass) { const q = S.ghost(), i = this.roll(S, q, 0, a); if (i && !hit) { hit = q; met = i; } const d = i && i <= n ? 9 : off(); if (d < least - (best ? 0.25 : 0)) { least = d; best = a; } } if (best) this.roll(S, S.ghost(), 0, best); return best > 0; };
    if (stops([S.fric(), ...GRASS], FETCH.WALK)) return;
    const H = hit as Free | null; if (H && (n - met) * STEP > 0.6) { // the boards give it back, and not at any angle: as fast as it takes to be there with him
      const x0 = H.x, z0 = H.z, dx = X + clamp(x0 - X, -0.6, 0.6) - x0, dz = Z + sg * FETCH.ARM - z0, L = hypot(dx, dz), v = hypot(H.vx, H.vz), a = n * 3, back = (u: number) => { this.roll(S, { ...H, vx: (dx / L) * u, vz: (dz / L) * u }, met, S.fric(), L); return hypot(W[a] - x0, W[a + 2] - z0) > L - 0.1; };
      this.roll(S, S.ghost(), 0, S.fric()); if (dx * H.vx + dz * H.vz > 0.5 * L * v && back(Math.min(9, 1.3 * v))) { let lo = 0.5, hi = Math.min(9, 1.3 * v); for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; if (back(m)) hi = m; else lo = m; } back(hi); return; }
    }
    /** it comes to rest on his way: straight from where he is and as he runs, he gets there without a sprint */
    const passes = () => this.easy(W[n * 3] - p.x, W[n * 3 + 2] - p.z, FETCH.ARM, p.vx, p.vz, T - STAND);
    const gone = () => { this.roll(S, S.ghost(), 0, SLICK, Infinity, false); }; gone(); const a = Math.max(0, n - (sg < 0 ? 2 : Math.round((TOSS.LEAST + TOSS.EARLY) / STEP))) * 3; if (W[a + 1] < 1.2 && Math.abs(W[a + 2]) < F.HZ + (sg < 0 ? 5.3 : 4.5)) { if (stops([MUD], ALONG)) { this.direct = passes(); if (this.direct) { this.run = T; return; } if (off() <= FAR) return; } gone(); }      // everybody would still see it when he gets another one, behind the far boards or below the picture it is not yet: then he runs after it
    this.own = false; this.sample(this.stray.at, this.t0);
  }
  /** its way from `q` on, beginning with sample `i`. `brake` = the pace the grass takes, m/s2, `most` = metres after which it has come far enough. Returns at which sample it meets the boards and ends there, 0 = it does not; without `lit` it gets behind them */
  private roll(S: Sim, q: Free, i: number, brake: number, most = Infinity, lit = true): number {
    const W = this.way, h = STEP / 2, grass = S.fric(), i0 = i; let gone = 0; const put = () => { W[i * 3] = q.x; W[i * 3 + 1] = q.y; W[i * 3 + 2] = q.z; }; put();
    while (i < N) {
      for (let n = 0; n < 2; n++) {
        const { x, y, z, vy } = q; S.fly(q, h, false); const v = hypot(q.vx, q.vz); gone += hypot(q.x - x, q.z - z);
        if (v > 0 && q.y < F.BALL + 0.02) { const k = vy < -1.3 ? (brake === MUD ? STUCK : brake > grass ? GRAB : 1) : Math.max(0, 1 - (((gone > most ? STOP : brake) - grass) * h) / v); q.vx *= k; q.vz *= k; if (vy < -1.3 && brake === MUD) q.vy *= 0.5; }
        if (!lit || q.y > 1.05) stand(x, y, z, q, h); else if (boards(x, y, z, q, h) > 1 && i > i0 + 5) { i++; put(); const r = i; while (i < N) { i++; put(); } return r; }
      }
      i++; put();
    }
    return 0;
  }

  /** once per picture. (x, z) = where the simulation has him in it, (vx, vz) = how fast he is there, `t` = the moment it shows */
  step(dt: number, S: Sim, x: number, z: number, vx: number, vz: number, t: number, cam: PerspectiveCamera) {
    if (this.stray.on) this.follow(S, t, cam);
    const s = this.set!, p = this.p!, q = this.q, sg = Math.sign(s.z) || 1, X = s.x, Z = s.z + sg * 0.32, late = t - S.now, K = p.kick?.kind === 'throwin' ? p.kick : null, ready = S.phase === 'setpiece' || !!K;
    const him = () => { this.x = q.x - x; this.z = q.z - z; this.vx = q.vx - vx; this.vz = q.vz - vz; };
    if (this.left <= 0) { // it is his: back to the line with it, unless he throws it already
      if (dt > 0) { this.left -= dt * (K ? 1.8 : 1) + this.over; this.over = 0; }
      if (this.waits && this.left <= -FETCH.VEIL) { const who = S.who(p); this.waits = this.left > -HIDE && !K && (who ? !who.charging : S.aiHold - S.phaseT - late > ROUND) && this.sighted(cam, t - dt); }      // once somebody is about to throw he turns round, whatever there is to be seen
      if (!q.on) return;
      if (K) { const e = Math.exp(-dt * 16); q.vx *= e; q.vz *= e; q.x += q.vx * dt; q.z += q.vz * dt; this.home = 0; }
      else if (this.home < 0 && this.left < -BACK) { // the computer will not wait until he is there
        const ox = q.x - x, oz = q.z - z, T = 0.15 + Math.min(1.2, hypot(ox, oz) / PACE), has = S.who(p) ? T : S.aiHold - S.phaseT - late - 0.3, stay = has < 0.25 ? 1 : Math.max(0, 1 - (has - 0.15) / (T - 0.15)); this.home = stay < 1 ? Math.min(T, has) : 0; this.hx = ox * stay; this.hz = oz * stay;
      }
      if (this.home > 0) { this.go(dt, x + this.hx, z + this.hz, this.home); this.home = Math.max(0, this.home - dt); if (!this.home && !this.hx && !this.hz) { this.x = this.z = this.vx = this.vz = 0; q.on = false; return; } }
      him(); return;
    }
    this.rushed = !!K; let want = ready ? FETCH.LEAD - (K ? 0 : S.phaseT + late) : Math.max(SOON - S.phaseT - late, S.eta(p, X, Z, 0.32)) + FETCH.LEAD; if (K) want = Math.min(want, FETCH.HASTE - p.t - late);
    this.left -= dt * clamp(1 + (this.left - want) / 0.12, 0.4, 3); if (!ready) this.left = Math.max(0.05, this.left); if (this.left < 0) { this.over = -this.left; this.left = 0; } const l = this.left;
    if (l > FETCH.BEND) { this.now = t; this.due = t + l; } else this.now += (this.due - this.now) * (dt > 0 ? dt / (l + dt) : 0);
    if (this.own) this.sample(this.at, this.due); else this.at.set(X, 0, Z);
    const out = sg > 0 ? 0 : Math.PI; if (l > 0.45) { // to it by the shortest way, but his heels stay behind the line: one that lies right there he takes from the side. One that nobody is to see he has straight behind him, seen from the lens
      const back = !this.own && sg < 0, dx = back ? X - cam.position.x : this.at.x - x - this.x, dz = back ? Z - cam.position.z : this.at.z - z - this.z, w = this.past ? Math.PI /* he may have run past the ball as well: he takes it from where he is and does not run through it */ : this.own ? 1.1 : 0.5, a = wrapPi((hypot(dx, dz) > (this.past ? 0.2 : 0.7) ? Math.atan2(dx, dz) : this.f) - out), least = this.own ? Math.acos(clamp((this.at.z * sg - F.HZ - 0.22) / FETCH.ARM, 0, 1)) : 0; this.f = out + (a < 0 ? -1 : 1) * clamp(Math.abs(a), least, Math.max(w, least));
    }
    if (!this.own) { this.at.set(X + Math.sin(this.f) * FETCH.ARM, this.hidden ? F.BALL : TOSS.AT, Z + Math.cos(this.f) * FETCH.ARM); if (!this.toss && l < TOSS.MOST) this.other(dt, cam, X, Z, t); }
    const gx = this.at.x - Math.sin(this.f) * FETCH.ARM, gz = this.at.z - Math.cos(this.f) * FETCH.ARM;
    // his run has carried him past his place, after a lunge for one: from now on the simulation leads him back there and away from the ball. He goes on to it from where he is
    if (l > OWN && !q.on && this.own && hypot(vx, vz) > PAST && (X - x) * vx + (Z - z) * vz < 0 && this.easy(gx - x - this.x, gz - z - this.z, 0, vx + this.vx, vz + this.vz, l - STAND)) this.past = true;
    if (this.past && this.h !== null) this.h += clamp(wrapPi(this.f - this.h) * (1 - Math.exp(-ROUND_SOON * dt)), -ROUND_TOP * dt, ROUND_TOP * dt);
    if (l > OWN && !q.on && !this.direct && !this.past) { const e = smooth(this.run, 0.5, l), a = (this.ahead * e) / (hypot(X - x, Z - z) + 0.1), ox = (gx - X) * e + (X - x) * a, oz = (gz - Z) * e + (Z - z) * a; if (dt > 0) { const ux = vx + (ox - this.x) / dt, uz = vz + (oz - this.z) / dt, k = Math.min(1, Math.max(HURRY, hypot(vx, vz)) / (hypot(ux, uz) || 1)); this.vx = ux * k - vx; this.vz = uz * k - vz; this.x += this.vx * dt; this.z += this.vz * dt; } return; }
    if (!q.on) { q.on = true; q.x = x + this.x - vx * dt; q.z = z + this.z - vz * dt; q.vx = vx + this.vx; q.vz = vz + this.vz; }
    this.go(dt, gx, gz, Math.max(l - STAND, Math.min(l, 0.1))); if (this.past) this.clears(dt); him();
  }
  /** it rolls out right beside him as he slides on: he gets his feet out of its way, no faster than a step to the side */
  private clears(dt: number) { const q = this.q, b = this.sample(_v, this.now), dx = q.x - b.x, dz = q.z - b.z, d = hypot(dx, dz) || 1; this.aside += clamp(clamp(12 * (BESIDE - d), 0, ASIDE) * smooth(0.25, 0.45, this.left) - this.aside, -SHIFT * dt, SHIFT * dt); const k = (this.aside * dt) / d; q.x += dx * k; q.z += dz * k; }
  /** as he runs now he is (dx, dz) further on in T seconds, or `near` m short of it, without a sprint: the fastest moment of the way `go` takes */
  private easy(dx: number, dz: number, near: number, vx: number, vz: number, T: number) { const D = hypot(dx, dz) || 1; return (1.5 * Math.max(0, D - near)) / T - (0.25 * (vx * dx + vz * dz)) / D < RUN; }
  /** on from where he is and as he runs, so that he stands at (x, z) in `T` seconds */
  private go(dt: number, x: number, z: number, T: number) {
    const q = this.q, u = T > 1e-4 ? Math.min(1, dt / T) : 1, a = 1 + u * u * (2 * u - 3), b = u * (1 - u) * (1 - u) * T, c = T > 1e-4 ? (6 * u * (1 - u)) / T : 0, d = (1 - u) * (1 - 3 * u), ex = q.x - x, ez = q.z - z;
    q.x = x + ex * a + q.vx * b; q.z = z + ez * a + q.vz * b; q.vx = q.vx * d - ex * c; q.vz = q.vz * d - ez * c;
  }
  /** Where the other ball comes from. With his back to the lens it lies in front of his feet and nobody has seen it; otherwise it is tossed from outside the picture as soon as the first one has left that */
  private other(dt: number, cam: PerspectiveCamera, X: number, Z: number, t: number) {
    const c = cam.position, dx = X - c.x, dz = Z - c.z; if (dx * Math.sin(this.f) + dz * Math.cos(this.f) > 0.75 * hypot(dx, dz)) { this.hidden = this.waits = true; return; }
    const unseen = this.aim(cam, 0, 1.5, 6), o = this.stray.at, gone = (u: number) => this.away(cam, this.sample(_v, u), BARE), lost = this.away(cam, _v.copy(o), BARE), out = gone(t), due = Math.max(TOSS.LEAST, this.from / TOSS.FAST); this.sample(o, t);
    if (this.left > due && !(lost && out)) return;      // the first one has until then to leave the picture, and has to be missing from one before the other comes
    const open = Z > 0 && !lost && !out; if (open && dt > 0 && this.left > due - dt && gone(t + dt)) return;      // it is on the very edge: the other one waits for a single picture, and nobody needs two of them
    // A tall view can see the entire apron. Start the toss in the blind
    // strip at the wall, keeping the catch and release times unchanged.
    const covered = unseen || (Z > 0 && cam.fov > FOV && this.aim(cam, 0, this.from, 7));
    this.toss = this.left; this.stray.on = open && this.outside(cam, t);      // it has not made it. Over there the lit boards stand in its way, over here the lens looks over them and they are not drawn
    if (this.stray.on) this.dodge(cam, t, covered);      // when it is tossed is settled by now, only from where is not
  }
  /** it is to come from that far beside the shortest way, and from as near as the picture allows, but no nearer than `from` and no further than `most`, m. Returns whether nobody sees it there */
  private aim(cam: PerspectiveCamera, slant: number, from: number, most: number) {
    // On tall screens an oblique toss can enter from the left or right.
    // Clear the side plane with the enlarged ball, not just its centre.
    const r = cam.fov > FOV ? HULL : BARE;
    const s = Math.sin(slant), c = Math.cos(slant) * Math.sign(this.at.z); this.slant = slant; this.from = from;
    while (!this.away(cam, _v.set(this.at.x + s * this.from, TOSS.FROM, this.at.z + c * this.from), r)) { if (this.from >= most) return false; this.from += 0.1; } return true;
  }
  /** If the first one rolls where it would come in: as little beside that as keeps them apart, rather on the side the first one does not roll to; if nothing does, where they stay furthest apart. Never from inside the picture when the shortest way begins outside, `unseen` */
  private dodge(cam: PerspectiveCamera, t: number, unseen: boolean) {
    let best = this.apart(t), to = 0, from = this.from; if (best >= APART) return; const far = from, side = Math.sign(this.at.x - this.stray.at.x) || 1;
    for (const a of ASLANT) for (const s of [a * side, -a * side]) { if (!this.aim(cam, s, far, far * DETOUR) && unseen) continue; const d = this.apart(t); if (d >= APART) return; if (d > best) { best = d; to = s; from = this.from; } }
    this.slant = to; this.from = from;
  }
  /** How near the first one still comes to any point of the way the other one is to take, m, seen from above. It does not matter when each of them is where: his hands may be ready a little sooner or later than planned */
  private apart(t: number) {
    const s = Math.sin(this.slant), c = Math.cos(this.slant) * Math.sign(this.at.z), end = t + this.left + 0.5; let d = Infinity;
    for (let u = t; u < end; u += STEP) { this.sample(_v, u); const x = _v.x - this.at.x, z = _v.z - this.at.z, l = clamp(x * s + z * c, 0, this.from); d = Math.min(d, hypot(x - s * l, z - c * l)); }
    return d;
  }
  /** nothing within r metres of `v` is in the picture: it lies that far outside one of the planes that bound it. `v` is used up */
  private away(cam: PerspectiveCamera, v: Vector3, r: number) {
    // With the regular match lens the frame edge sets the hand-off.
    // When the lens opens up on narrow screens, the wall can come first.
    if (cam.fov > FOV && behindWall(cam.position, v, HULL)) return true;
    const e = cam.projectionMatrix.elements, w = e[0], h = e[5]; v.applyMatrix4(cam.matrixWorldInverse); return Math.abs(v.x) * w + v.z > r * hypot(w, 1) || Math.abs(v.y) * h + v.z > r * hypot(h, 1);
  }
  /** the picture of moment `t` had something of the first one: it was neither outside nor down behind the boards over there */
  private sighted(cam: PerspectiveCamera, t: number) { const v = this.sample(_v, t); return (v.z > -F.HZ - BEHIND || v.y + F.BALL > 0.98) && !this.away(cam, v, SHADE); }
  /** from moment `t` on it does not come back over the line before it has left the picture. What it does later, off the stand in the corner for one, nobody sees */
  private outside(cam: PerspectiveCamera, t: number) { for (let i = Math.max(0, Math.floor((t - this.t0) / STEP)); i <= N; i++) { if (Math.abs(this.way[i * 3 + 2]) < F.HZ + F.BALL) return false; if (this.away(cam, _v.fromArray(this.way, i * 3), SHADE)) return true; } return true; }
  /** On with the first one, until a picture has shown nothing of it any more, and never longer than the match waits: `cam` still stands where it took the last picture */
  private follow(S: Sim, t: number, cam: PerspectiveCamera) { const s = this.stray; s.on = (S.phase === 'dead' || S.phase === 'setpiece') && !this.away(cam, _v.copy(s.at), SHADE); if (s.on) this.sample(s.at, t); }
}
