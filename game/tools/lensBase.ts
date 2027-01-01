// The match camera as it was before src/game/follow.ts got its present form: the BEFORE of lens.ts, which lets both film the very same moments. Only for that test, the game never loads it.
// Word for word the old file, only the paths of the imports differ. Do not tidy it up. When a new camera is to be the measure, copy follow.ts over everything below the imports.
import type { Vector3 } from 'three';
import { clamp, damp, DEG, hypot, lerp, smooth } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import type { Sim } from '../src/game/sim.ts';
import type { KickKind, Pl } from '../src/game/types.ts';

/** critically damped: starts and stops softly, does not ring, takes the same way at any frame rate */
export class Spring {
  x = 0; v = 0;
  /** most, top = how hard it may speed up and how fast it may get by itself; it brakes as hard as it takes */
  to(t: number, w: number, dt: number, most = Infinity, top = Infinity) {
    const x = this.x, v = this.v, e = x - t, j = (v + w * e) * dt, k = Math.exp(-w * dt), n = (v - w * j) * k, turn = v * n < 0; this.x = t + (e + j) * k; this.v = n; if (!turn && Math.abs(n) <= Math.abs(v)) return;
    // turning round is both: free until it stands still, and only in what is left of the step it speeds up again
    const a = turn ? 0 : v, left = turn ? (dt * n) / (n - v) : dt, m = Math.max(top, Math.abs(v) - most * dt), s = clamp(clamp(n, -m, m), a - most * left, a + most * left); if (s !== n) { this.v = s; this.x = x + (v * (dt - left) + (a + s) * left) / 2; }
  }
  set(x: number, v = 0) { this.x = x; this.v = v; }
}

/** a spring that is moved by force goes on at least as fast as what pushed it */
const push = (s: Spring, to: number, v: number) => { if (to !== s.x) s.set(to, to > s.x ? Math.max(s.v, v) : Math.min(s.v, v)); };

/** lens of the match camera, and how much every lens opens on a narrow window */
export const FOV = 40, widen = (aspect: number) => (aspect < 1.5 ? lerp(1.35, 1, clamp((aspect - 0.7) / 0.8, 0, 1)) : 1);
/** how fast the lens answers, how much faster when somebody is about to be lost, and the seconds it therefore trails behind: exactly as far ahead it has to look */
const PACE = 4.4, PULL = 4, LAG = 2 / PACE, WIDE = Math.tan((FOV * DEG) / 2) * (16 / 9);
/** the lens has weight: m/s2 at which it sets off. Its top speed and how far it may stand beside its place, in depth half as far, before it sets off at all, both in distances of the chosen zoom */
const START = 150, TOP = 1.6, REST = 0.09;
/** The smallest the ball may get, as a share of the height of the picture: 4.85 pixels of 810, just enough for grow() in ball.ts to make ten of them. And how many metres before that the lens wants to be with it, and how many it begins to hurry */
const LEAST = 4.85 / 810, SPARE = 3, HURRY = 6;

/** balls played to a man or up the field: they change whom we play. A strike at goal has a picture of its own */
const AWAY: readonly KickKind[] = ['pass', 'through', 'lob', 'cross', 'clear', 'gkthrow', 'gkkick', 'throwin'];
/** A leg goes back: whom are we going to play as soon as the ball is struck? A pass of ours has its man, any other ball belongs to whoever of us is nearest to where it comes down */
const heir = (S: Sim, p: Pl) => {
  const k = p.kick, t = k?.target, us = S.manned(p.team) ? p.team : 0; if (!k || k.done || !AWAY.includes(k.kind)) return null; if (t && S.manned(t.team)) return t;
  const D = (k.kind === 'gkkick' ? 46 : 34) / (hypot(k.ax, k.az) || 1); return t ? S.nearest(us, t.x + t.vx * 0.6, t.z + t.vz * 0.6, 1) : S.nearest(us, p.x + k.ax * D, p.z + k.az * D, 1);
};

/** the picture laid on the grass around the point (x, z) the lens looks at: r metres to the right of it, u into the depth, h above it. k = share of the way to the edge */
class Frame {
  x = 0; z = 0; dist = 16; private t = 0; private w = 0; private se = 0; private ce = 1; private sy = 0; private cy = 1;
  lens(tan: number, aspect: number, tilt: number, yaw: number) { this.t = tan; this.w = tan * aspect; this.se = Math.sin(tilt); this.ce = Math.cos(tilt); this.sy = Math.sin(yaw); this.cy = Math.cos(yaw); }
  r(x: number, z: number) { return (x - this.x) * this.cy + (z - this.z) * this.sy; }
  u(x: number, z: number) { return (x - this.x) * this.sy - (z - this.z) * this.cy; }
  go(r: number, u: number) { this.x += r * this.cy + u * this.sy; this.z += r * this.sy - u * this.cy; }
  /** half its width there */
  half(u: number, h: number) { return this.w * Math.max(3, this.dist + u * this.ce - h * this.se); }
  /** how far towards the lens something may come before it drops out at the bottom, how high it may fly before it leaves at the top */
  low(h: number, k: number) { return (k * this.t * (this.dist - h * this.se) + h * this.ce) / (this.se + k * this.t * this.ce); }
  high(u: number, k: number) { return (k * this.t * (this.dist + u * this.ce) - u * this.se) / (this.ce + k * this.t * this.se); }
  /** how far it is from the lens itself, and how deep it may lie before that is more than d */
  away(r: number, u: number, h: number) { return Math.sqrt(r * r + (u + this.ce * this.dist) ** 2 + (h - this.se * this.dist) ** 2); }
  back(r: number, h: number, d: number) { return Math.sqrt(Math.max(0, d * d - r * r - (h - this.se * this.dist) ** 2)) - this.ce * this.dist; }
  eye(P: Vector3, y: number) { P.set(this.x - this.sy * this.ce * this.dist, y + this.se * this.dist, this.z + this.cy * this.ce * this.dist); }
}

/** The camera of open play. It heads for the place where the ball is going to be, not for where it is, and stops where somebody will take it.
 *  The ball never leaves the safe part of the picture; the man we play stays in it as long as both fit, and the lens is on its way to the next one before the ball is; everything else is composition. */
export class Follow {
  private f = new Frame(); private x = new Spring(); private z = new Spring(); private up = new Spring(); private dist = new Spring(); private yaw = new Spring();
  private zk = -1; private flow = 1; private side = 0; private deep = 0; private shot = 0; private duel = 0; private mr = 0; private mu = 0; private tx = 0; private tz = 0;

  /** moves the lens P and the point L it looks at. zoom 0 close .. 2 wide, clock = speed of the match, 1 = real time. Returns the zoom that is on right now and the allowance for a narrow window */
  update(dt: number, S: Sim, ball: Vector3, zoom: number, chance: number, aspect: number, clock: number, snap: boolean, P: Vector3, L: Vector3) {
    const B = S.ball, s = S.set, f = this.f, play = S.phase === 'play', ease = (a: number, b: number, k: number) => (snap ? b : damp(a, b, k, dt)); this.flow = ease(this.flow, clock, 6);
    // a whistle: look at the place, not at the ball that rolled away
    const at = s && (S.phase === 'dead' || S.phase === 'setpiece') && (s.why || s.kind === 'throwin' || s.kind === 'penalty') ? s : null, thr = at?.kind === 'throwin', cor = s?.kind === 'corner' && S.phase === 'setpiece';
    const bx = at ? at.x : ball.x, by = at ? 0.12 : ball.y, bz = at ? at.z : ball.z, o = at ? null : B.owner, d = S.dir[B.owner ? B.owner.team : B.lastTeam], sx = Math.sign(bx);
    this.zk = this.zk < 0 ? zoom : damp(this.zk, zoom, 5, dt); const wide = this.zk, tan = Math.tan((FOV * widen(aspect) * DEG) / 2), slim = 1 + (clamp(WIDE / (tan * aspect), 1, 1.8) - 1) * 0.42, base = 16 * (1 + wide * 0.4 + wide * wide * 0.09) * slim, room = WIDE * base * 0.3;
    // further away than this the ball is lost to the eye; a very narrow window stands so far back that it has to put up with a little less
    const reach = Math.max(F.BALL / (tan * LEAST), base * 1.2);

    // ---- where the ball will be once the lens is there, (na, nb) once a lens in a hurry is there, and a little further along its way: S.pred is its path in tenths of a second, S.interT when somebody gets to it
    const free = play && !o && S.pred.length > 88, meet = free ? Math.min(S.interT[0], S.interT[1]) : 0, wait = snap ? 0 : LAG * this.flow, soon = (wait * PACE) / (PACE + PULL), way = (t: number, i: number) => { const k = clamp(t * 10, 0, 28.9), n = Math.floor(k), q = S.pred; return lerp(q[n * 3 + i], q[n * 3 + 3 + i], k - n) - q[i]; };
    let a = bx, b = bz, na = bx, nb = bz, on = 0, off = 0, peak = by;
    if (o) { const x = lerp(bx, o.x, 0.5), z = lerp(bz, o.z, 0.5); a = x + o.vx * wait * 0.85; b = z + o.vz * wait * 0.85; na = x + o.vx * soon * 0.85; nb = z + o.vz * soon * 0.85; }
    else if (free) { const t = Math.min(wait, meet), u = Math.min(wait + 0.4, meet), n = Math.min(soon, meet); a += way(t, 0); b += way(t, 2); na += way(n, 0); nb += way(n, 2); on = way(u, 0) - way(t, 0); off = way(u, 2) - way(t, 2); for (let i = 1; i < 7; i++) peak = Math.max(peak, S.pred[i * 3 + 1]); }

    // ---- composition: room in front of the side that has the ball, the goal once it is near, and a little more towards the lens than behind the ball: that is where the picture ends first
    let near = 9; if (o) for (const p of S.ps) if (p.team !== o.team && !p.off) near = Math.min(near, hypot(p.x - o.x, p.z - o.z));
    this.duel = ease(this.duel, smooth(6.5, 2.2, near), 1.6); this.side = ease(this.side, o ? d * (S.cpu(o.team) ? 0.6 : 1) : this.side, 1.7); this.deep = ease(this.deep, smooth(20, 40, Math.abs(bx)), 3); const deep = this.deep;
    let tx = a + this.side * room + clamp(on, -room * 1.7, room * 1.7), tz = b * 0.95 + 0.4 + clamp(off * 0.6, -2.4, 4) + base * 0.06; tx = lerp(tx, sx * Math.max(Math.abs(a) * 0.5 + 21, 40), deep * 0.5 * lerp(0.3, 1, smooth(-1, 1, this.side * sx)));
    if (thr) { tx = clamp(bx + d * 5, -F.HX + 8, F.HX - 8); tz = bz > 0 ? 26.4 : -24; } if (cor) { tx = sx * 41; tz = bz * 0.42 - 1; }
    // a shot is brewing or flying: bring the goal into the picture
    const aim = B.owner && S.who(B.owner)?.charging === 'shoot' ? S.goalX(B.owner.team) : B.shot ? S.goalX(B.shot.by.team) : 0, sk = aim && Math.sign(aim) === sx ? smooth(34, 22, hypot(aim - bx, bz)) : 0; this.shot = ease(this.shot, sk, sk > this.shot ? 5 : 1.6);
    if (this.shot > 0.01) { tx = lerp(tx, (bx + sx * F.HX) / 2 + sx * 1.5, this.shot * 0.75); tz = lerp(tz, bz * 0.6 - 0.8, this.shot * 0.6); }

    const tilt = (thr ? 0.285 : lerp(0.355, 0.32, deep)) + wide * 0.055 - chance * 0.045, turn = sx * deep * 0.17; if (snap) { this.yaw.set(turn); f.dist = base; } else this.yaw.to(turn, 2.2, dt);
    f.lens(tan, aspect, tilt, this.yaw.x); f.x = clamp(tx, -F.HX + 6, F.HX - 6); f.z = clamp(tz, -25, 27.2 - wide * 3.6);

    // ---- who has to be in it, the more important the later: the man a pass would go to, the one we are about to play, the one we play. The lens leans towards him while he and the ball fit into one picture, and opens a little if that is all it takes
    const who = S.who(o), mate = !!who || S.ctrl === o, to = who?.aimAt, led: Pl[] = [], kicker = play ? o : cor ? null : s?.taker, next = S.cfg.human && kicker ? heir(S, kicker) : null, x0 = f.x, z0 = f.z; let fit = 0, hold = 0;
    const lean = (p: Pl, most = 99, much = 1) => {
      const x = p.x + p.vx * soon * 0.85, z = p.z + p.vz * soon * 0.85, r = f.r(x, z), u = f.u(x, z), gap = Math.abs(r - f.r(na, nb)) / (1.56 * f.half(u, 0) * (base / f.dist)), k = (1 - smooth(1.2, 1.45, gap)) * much; fit = Math.max(fit, clamp(gap - 0.95, 0, 0.22) * k);
      f.go(Math.sign(r) * clamp(Math.abs(r) - f.half(u, -0.9) * 0.88, 0, most) * k, clamp(u + f.low(-0.9 - this.up.x, 0.84), -most, 0) * k); return k;
    };
    if (next) hold = lean(next); else if (play && to && !to.off) lean(to, room, 1 - this.shot);
    if (play && S.cfg.human) for (const { man } of S.people.all) if (man !== o && !man.off) led.push(man);      // everybody at this computer who has not got the ball: he wants to see himself as well
    if (led.length) { // whoever leans last has the last word: two of them have it in turn and the lens takes the middle, no seat is better than the other
      const x = f.x, z = f.z, all = () => { for (const c of led) hold = Math.max(hold, lean(c)); }; all();
      if (led.length > 1) { const X = f.x, Z = f.z; f.x = x; f.z = z; led.reverse(); all(); f.x = (f.x + X) / 2; f.z = (f.z + Z) / 2; }
    }
    if (next) { led.length = 0; led.push(next); }
    // out to him fast, home again slowly; a way across the middle is as fast as the part of it that leads out, so a target that is only rounding noise counts as home
    const x1 = f.x, z1 = f.z, go = (v: number, t: number) => ease(v, t, next || !mate ? 3 + 9 * (v * t > 0 ? +(Math.abs(t) > Math.abs(v)) : Math.abs(t) / (Math.abs(t - v) || 1)) : 3); f.x = x0; f.z = z0; this.mr = go(this.mr, f.r(x1, z1)); this.mu = go(this.mu, f.u(x1, z1)); f.go(this.mr, this.mu); f.x = clamp(f.x, -F.HX + 5, F.HX - 5);
    // the ball has the last word: its next second counts, but the further the lens has to lean, the more it is the ball of right now
    if (!cor) { const n = smooth(0, room, hypot(this.mr, this.mu)), x = lerp(a, na, n), z = lerp(b, nb, n), r = f.r(x, z), u = f.u(x, z), h = f.half(u, 0) * lerp(0.68, 0.78, n); f.go(r - clamp(r, -h, h), Math.min(0, u + f.low(-0.8 - this.up.x, 0.7))); }

    // ---- distance: the one that was chosen, breathing slowly, but never so far from the ball that it gets lost
    const want = base * (1 + fit + (o || at ? 0 : 0.12 * smooth(9, 22, hypot(B.vx, B.vz))) + 0.09 * smooth(2.5, 7, peak) - 0.05 * this.duel - chance * (0.09 - wide * 0.01)) + this.shot * clamp((F.HX - Math.abs(bx)) * 0.12, 0, 2.6) + (cor ? 4.5 : thr ? -1.4 : S.phase === 'setpiece' ? -0.5 : 0), far = play ? Math.max(base, 49 - f.u(bx, bz) * 0.9) : 99;
    if (snap) this.dist.set(want); else this.dist.to(Math.min(want, far), Math.abs(wide - zoom) > 0.02 ? 6 : 2.6, dt); f.dist = this.dist.x;
    // nor does the lens stay behind with our man while the ball gets away from both of them: it goes after it into the depth, the picture stays as wide as it is
    f.go(0, Math.max(0, f.u(na, nb) - f.back(f.r(na, nb), by - 0.9 - this.up.x, reach - SPARE))); tx = f.x; tz = f.z;

    // ---- fly there: the closer the ball or our man gets to the edge, the harder the lens pulls. In small steps, each with ball, man and target where they were at that moment, so that the way is the same at any frame rate. A target close by is no reason to set off: touches and feints end there. Nothing but the lens itself keeps where that is, so one odd frame leaves no trace
    if (snap) { this.x.set(tx, o ? o.vx : free ? B.vx : 0); this.z.set(tz, o ? o.vz : free ? B.vz : 0); }
    else {
      const n = Math.max(1, Math.round(dt * 120)), h = dt / n, rest = REST * base, edge = Math.max(1, f.low(-0.8 - this.up.x, 0.8)), foot = Math.max(1, f.low(-0.9 - this.up.x, 0.95)), fly = (s: Spring, t: number, near: number, rest: number) => s.to(t - 0.85 * clamp(t - s.x, -rest, rest), PACE + PULL * near, h, START, TOP * base);
      for (let i = 1; i <= n; i++) {
        const ago = (n - i) * h * clock, x = bx - B.vx * ago, z = bz - B.vz * ago; f.x = this.x.x; f.z = this.z.x; const u = f.u(x, z), side = f.r(x, z), r = Math.abs(side) / f.half(u, 0), away = f.away(side, u, by - 0.9 - this.up.x); let q = 0, low = 0; for (const c of led) { const cx = c.x - c.vx * ago, cz = c.z - c.vz * ago, v = f.u(cx, cz); q = Math.max(q, Math.abs(f.r(cx, cz)) / f.half(v, -0.9)); low = Math.max(low, -v / foot); }
        fly(this.x, lerp(this.tx, tx, i / n), Math.max(hold * smooth(0.8, 1.05, q), at ? 0 : smooth(0.5, 0.82, r)), rest); fly(this.z, lerp(this.tz, tz, i / n), Math.max(hold * smooth(0.8, 1.05, low), at ? 0 : Math.max(smooth(0.5, 0.95, -u / edge), smooth(reach - HURRY, reach, away))), rest / 2);
      }
    }
    this.tx = tx; this.tz = tz;
    // whatever happens, the ball stays in and big enough to be seen: sideways, at the bottom and far behind the ground moves, for a high one the lens rises
    f.x = this.x.x; f.z = this.z.x; const lift = (y: number, k: number) => Math.max(0, y - 0.9 - f.high(f.u(bx, bz), k)); if (snap) this.up.set(lift(peak, 0.7)); else this.up.to(lift(peak, 0.7), 4.5, dt); this.up.x = Math.max(this.up.x, lift(by, 0.86));
    if (!at) { const h = by - 0.9 - this.up.x; f.go(0, Math.min(0, f.u(bx, bz) + f.low(h, 0.8))); const r = f.r(bx, bz), w = f.half(f.u(bx, bz), h) * 0.84; if (Math.abs(r) > w) f.go(r - Math.sign(r) * w, 0); f.go(0, Math.max(0, f.u(bx, bz) - f.back(f.r(bx, bz), h, reach))); push(this.x, f.x, B.vx * this.flow); push(this.z, f.z, B.vz * this.flow); }

    // High up the point it looks at would hang in the air, over grass that has long left the picture at the bottom: a man down there, whom the pointer rightly shows below, would count as further away than the middle. So it slides on along the line of sight and stays over grass that can be seen. Where the lens stands and where it is turned to does not change
    const y = 0.9 + this.up.x; L.set(f.x, y, f.z); f.eye(P, y); if (this.up.x > 0) L.sub(P).multiplyScalar(Math.exp((0.6 * this.up.x) / f.dist)).add(P); return { wide, slim };
  }
}
