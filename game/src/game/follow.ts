import type { Vector3 } from 'three';
import { clamp, damp, DEG, hypot, lerp, smooth } from '../core/math.ts';
import type { Control } from './control.ts';
import { F } from './field.ts';
import { attack, stops } from './intercept.ts';
import type { Sim } from './sim.ts';
import type { KickKind, Pl } from './types.ts';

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
/** the speed, m/s, at which a lens on its way to the other side is no longer turned round by a leg that goes back. Up to there it is by degrees: a few cm/s must not decide where it goes */
const TURN = 1.2;
/** A lens that has just gone the other way lets that much more than REST pass before it goes back, as long as nobody is about to be lost and the ball does not run there itself: a man who only checks his step does not swing the picture */
const STAY = 1.5;
/** seconds after the man who throws it in has come to the line until another ball takes the place of the one that is gone, retrieve.ts: on the near side it is on its way to him before that, on the far side it shows when he gets up with it */
const SWAP = [-0.1, 0.28] as const;
/** somebody or something that has to get into the picture */
type Spot = Pick<Pl, 'x' | 'z' | 'vx' | 'vz'>;
/** The smallest the ball may get, as a share of the height of the picture: 4.85 pixels of 810, just enough for grow() in ball.ts to make ten of them. And how many metres before that the lens wants to be with it, and how many it begins to hurry */
const LEAST = 4.85 / 810, SPARE = 3, HURRY = 6;

/** balls played to a man or up the field: they change whom we play. A strike at goal has a picture of its own */
const AWAY: readonly KickKind[] = ['pass', 'through', 'lob', 'cross', 'clear', 'gkthrow', 'gkkick', 'throwin'];
/** how fast such a ball gets there, m/s: on the ground or in the air, short or long, it is about the same */
const FLIGHT = 18;
/** A leg goes back for one of them: where is it meant to come down, and in how many seconds, T, does it leave the foot? While he still gets round to it that is a guess: a fifth of a second and the swing */
const leaves = (p: Pl | null | undefined) => {
  const k = p?.kick; if (!p || !k || k.done || !AWAY.includes(k.kind)) return null; const t = k.target, D = (k.kind === 'gkkick' ? 46 : 34) / (hypot(k.ax, k.az) || 1), T = Math.max(0, k.at - Math.max(p.t, -0.2));
  return t ? { t, T, x: t.x + t.vx * 0.6, z: t.z + t.vz * 0.6 } : { t, T, x: p.x + k.ax * D, z: p.z + k.az * D };
};
/** Whom are we going to play as soon as it is struck? A pass of ours has its man, any other ball belongs to whoever of us is nearest to where it comes down */
const heir = (S: Sim, p: Pl, { t, x, z }: NonNullable<ReturnType<typeof leaves>>) => (t && S.manned(t.team) ? t : S.nearest(S.manned(p.team) ? p.team : 0, x, z, 1));

/** Without the ball the game gives a person another man once that one stops the attack so many seconds sooner, RELIEF in control.ts. From the first number on the lens begins to believe it */
const SOONER = [0.4, 1.4] as const;
/** The man this person is about to get without a pass, and how sure that is. With `auto` off only a keeper is relieved, otherwise nobody but the button changes him */
const relief = (S: Sim, c: Control): readonly [Pl, number] | null => { const q = c.auto || !c.man.idx ? c.next : null; if (!q) return null; const way = attack(S, c.team); return [q, smooth(...SOONER, stops(S, c.man, way) - stops(S, q, way))]; };

/** strikes at goal */
const STRIKE: readonly KickKind[] = ['shot', 'volley', 'bicycle', 'chip', 'header'];
/** seconds after a strike in which a ball that comes back off post, gloves or shins still belongs to that goal, the later the less */
const LOOSE = 2;
const NONE = [0, 0] as const;
/** The goal the picture is about, as its x, 0 = none, and how much: somebody holds the button for it, the ball is on its way, a leg everybody can see goes back for it, or the ball has come back out and is nobody's yet */
export const goal = (S: Sim): readonly [number, number] => {
  const { owner: o, shot } = S.ball, last = S.lastShot; if (o && S.who(o)?.charging === 'shoot') return [S.goalX(o.team), 1]; if (shot) return [S.goalX(shot.by.team), 1]; if (S.phase !== 'play') return NONE;
  for (const p of o ? [o] : S.ps) { const k = p.kick; if (k && !k.done && !k.plain && STRIKE.includes(k.kind)) return [S.goalX(p.team), 1]; }
  return !o && last ? [S.goalX(last.by.team), smooth(LOOSE, LOOSE / 2, S.now - last.t)] : NONE;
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
  private zk = -1; private flow = 1; private side = 0; private deep = 0; private shot = 0; private duel = 0; private tx = 0; private tz = 0; /** the way the lens has gone along the pitch lately, m/s: what is long past fades */ private run = 0; /** how far it has gone on into the field at this throw-in, m */ private past = 0;
  /** how far the lens leans out of the composition towards somebody, and one picture ago: how far it was meant to, and in what hurry */ private mr = 0; private mu = 0; private lr = 0; private lu = 0; private haste = 0;

  /** moves the lens P and the point L it looks at. zoom 0 close .. 2 wide, clock = speed of the match, 1 = real time. Returns the zoom that is on right now and the allowance for a narrow window */
  update(dt: number, S: Sim, ball: Vector3, zoom: number, chance: number, aspect: number, clock: number, snap: boolean, P: Vector3, L: Vector3) {
    // whatever answers quickly goes in n small steps of h seconds: what is new in this picture came about on the way to it, and at 30 pictures a second that way is two steps of the match
    const n = Math.max(1, Math.round(dt * 120)), h = dt / n;
    const B = S.ball, s = S.set, f = this.f, play = S.phase === 'play', ease = (a: number, b: number, k: number) => (snap ? b : damp(a, b, k, dt)); this.flow = ease(this.flow, clock, 6);
    // a whistle: look at the place, not at the ball that rolled away
    const at = s && (S.phase === 'dead' || S.phase === 'setpiece') && (s.why || s.kind === 'throwin' || s.kind === 'penalty') ? s : null, thr = at?.kind === 'throwin', cor = s?.kind === 'corner' && S.phase === 'setpiece';
    const bx = at ? at.x : ball.x, by = at ? 0.12 : ball.y, bz = at ? at.z : ball.z, o = at ? null : B.owner, d = S.dir[at ? at.team /* until it is thrown the last touch was theirs */ : B.owner ? B.owner.team : B.lastTeam], sx = Math.sign(bx);
    this.zk = this.zk < 0 ? zoom : damp(this.zk, zoom, 5, dt); const wide = this.zk, tan = Math.tan((FOV * widen(aspect) * DEG) / 2), slim = 1 + (clamp(WIDE / (tan * aspect), 1, 1.8) - 1) * 0.42, base = 16 * (1 + wide * 0.4 + wide * wide * 0.09) * slim, room = WIDE * base * 0.3;
    // further away than this the ball is lost to the eye; a very narrow window stands so far back that it has to put up with a little less
    const reach = Math.max(F.BALL / (tan * LEAST), base * 1.2);

    // ---- where the ball will be once the lens is there, (na, nb) once a lens in a hurry is there, and a little further along its way: S.pred is its path in tenths of a second, S.interT when somebody gets to it
    const free = play && !o && S.pred.length > 88, meet = free ? Math.min(S.interT[0], S.interT[1]) : 0, wait = snap ? 0 : LAG * this.flow, soon = (wait * PACE) / (PACE + PULL), way = (t: number, i: number) => { const k = clamp(t * 10, 0, 28.9), n = Math.floor(k), q = S.pred; return lerp(q[n * 3 + i], q[n * 3 + 3 + i], k - n) - q[i]; };
    // A cut shows the place, and knows neither the height of the picture before it nor of a leg that already goes back: the first picture may come a step of the match later on a slow computer, and it would begin with another man
    let a = bx, b = bz, na = bx, nb = bz, on = 0, off = 0, peak = by; if (snap) this.run = this.up.x = 0; const kicker = play ? o : cor ? null : s?.taker, out = snap ? null : leaves(kicker);
    // A leg everybody can see goes back: by the time the lens is there the ball has left the foot, so the lens sets off with the leg and not with the ball. But a lens that has just been on its way to the other side does not turn round before the ball does, and what happens in front of a goal is seen to its end
    const early = out ? (1 - this.shot) * (1 - smooth(0, TURN, -this.run * Math.sign(out.x - bx))) : 0;
    if (o) { const x = lerp(bx, o.x, 0.5), z = lerp(bz, o.z, 0.5), feet = (t: number) => (out ? lerp(t, Math.min(t, out.T), early) : t) * 0.85, t = feet(wait), n = feet(soon); a = x + o.vx * t; b = z + o.vz * t; na = x + o.vx * n; nb = z + o.vz * n; }
    else if (free) { const t = Math.min(wait, meet), u = Math.min(wait + 0.4, meet), n = Math.min(soon, meet); a += way(t, 0); b += way(t, 2); na += way(n, 0); nb += way(n, 2); on = way(u, 0) - way(t, 0); off = way(u, 2) - way(t, 2); for (let i = 1; i < 7; i++) peak = Math.max(peak, S.pred[i * 3 + 1]); }
    if (out) { const x = out.x - bx, z = out.z - bz, D = hypot(x, z) || 1, gone = (t: number) => early * Math.min(1, (Math.max(0, t - out.T) * FLIGHT) / D), t = gone(wait), n = gone(soon); a += x * t; b += z * t; na += x * n; nb += z * n; }

    // ---- composition: room in front of the side that has the ball, the goal once it is near, and a little more towards the lens than behind the ball: that is where the picture ends first
    let near = 9; if (o) for (const p of S.ps) if (p.team !== o.team && !p.off) near = Math.min(near, hypot(p.x - o.x, p.z - o.z));
    this.duel = ease(this.duel, smooth(6.5, 2.2, near), 1.6); const has = o ?? (thr ? at : null); this.side = ease(this.side, has ? d * (S.cpu(has.team) ? 0.6 : 1) : this.side, 1.7); this.deep = ease(this.deep, smooth(20, 40, Math.abs(bx)), 3); const deep = this.deep;
    let tx = a + this.side * room + clamp(on, -room * 1.7, room * 1.7), tz = b * 0.95 + 0.4 + clamp(off * 0.6, -2.4, 4) + base * 0.06; tx = lerp(tx, sx * Math.max(Math.abs(a) * 0.5 + 21, 40), deep * 0.5 * lerp(0.3, 1, smooth(-1, 1, this.side * sx)));
    // first the man on his way to the ball, then the field he throws it into
    if (thr) { tx = clamp(S.phase === 'dead' ? lerp(bx, at!.taker.x, 0.4) : bx + d * 5, -F.HX + 8, F.HX - 8); tz = bz > 0 ? 26.4 : -24; } if (cor) { tx = sx * 41; tz = bz * 0.42 - 1; }
    // a shot is brewing or flying, or has only just come back: bring the goal into the picture and keep it there. What counts is also where the ball will be once the lens is there: on its way out it belongs to the men who go after it, not to the goal
    const [aim, much] = goal(S), sk = Math.sign(aim) === sx ? much * smooth(34, 22, Math.max(hypot(aim - bx, bz), hypot(aim - a, b))) : 0; this.shot = ease(this.shot, sk, sk > this.shot ? 5 : 1.6);
    if (this.shot > 0.01) { tx = lerp(tx, (bx + sx * F.HX) / 2 + sx * 1.5, this.shot * 0.75); tz = lerp(tz, bz * 0.6 - 0.8, this.shot * 0.6); }

    const tilt = (thr ? 0.285 : lerp(0.355, 0.32, deep)) + wide * 0.055 - chance * 0.045, turn = sx * deep * 0.17; if (snap) { this.yaw.set(turn); f.dist = base; } else this.yaw.to(turn, 2.2, dt);
    f.lens(tan, aspect, tilt, this.yaw.x); f.x = clamp(tx, -F.HX + 6, F.HX - 6); f.z = clamp(tz, -25, 27.2 - wide * 3.6);
    // A shot that comes off somebody and runs away towards the far touchline draws the lens into the depth, and the near post is the first to drop out at the bottom. The lens stays back for it as much as the picture is still about the goal, and never by more than a few steps: the ball goes on
    if (this.shot > 0.01) f.go(0, clamp(f.u(sx * F.HX, F.GW) + f.low(-0.8 - this.up.x, 0.88), -room, 0) * this.shot);
    // A ball that runs away along the line is not the one he will throw, retrieve.ts gives him another. By then it has to be out of the picture: the lens goes on into the field in front of him, over there along the line, over here into the depth, no further than leaves him well in it, and stays there until he has thrown. It gets there by degrees: one odd picture, with the ball just coming off the boards, must not decide where it stays
    if (thr) {
      const far = bz < 0, T = 0.85 * Math.max(0, SWAP[+far] + (S.phase === 'dead' ? S.eta(at!.taker, bx, bz, 0.32) : -S.phaseT)), x = ball.x + B.vx * T, z = ball.z + B.vz * T, gone = smooth(5, 8, far ? d * (bx - x) : Math.abs(bx - x)) * smooth(F.HZ + 6, F.HZ + 5, Math.abs(z));
      const left = (x: number, z: number, k: number) => (far ? k * f.half(f.u(x, z), -0.9) + d * f.r(x, z) : f.low(-0.9, k) + f.u(x, z));      // metres until it is at k of the way to that edge
      this.past = Math.max(this.past, ease(this.past, gone * clamp(left(x, z, 1.06), 0, Math.max(0, left(bx, bz, far ? 0.64 : 0.7))), 4)); f.go(far ? d * this.past : 0, far ? 0 : this.past);
    } else this.past = 0;

    // ---- who has to be in it, the more important the later: the man a pass would go to, the one we are about to play, the one we play. The lens leans towards him while he and the ball fit into one picture, and opens a little if that is all it takes
    const who = S.who(o), mate = !!who || S.ctrl === o, to = who?.aimAt, led: Pl[] = [], x0 = f.x, z0 = f.z; let fit = 0;
    // whom the lens hurries for and how much. A leg that goes back for a pass has all of it for its man, otherwise it is only as much as the lens leans to each: of two men at this computer one may be out of reach, and for him it must not tear at the picture of the other
    const rush: [Spot, number][] = [];
    // while the button for a pass is held down the lens sets off already, in no hurry yet: he may still aim at somebody else. With the leg on its way back it is certain
    const struck = S.cfg.human && kicker && out ? heir(S, kicker, out) : null, next = struck ?? (play && who?.charging && who.charging !== 'shoot' ? to : null);
    const lean = (p: Pl, most = 99, much = 1) => {
      // down = the way back towards him, on which the lens may go half as far again as sideways. The picture is as wide as it will be there: right under the lens it is so narrow that nobody at the near touchline would ever fit
      // Whether he fits in with the ball at all is asked there too: half the picture at his feet and half of it at the ball. With two people at this computer it is asked half way there, which is stricter with a man in front, or the lens would run to and fro between them; not so for the one who is about to be played
      const half = S.people.all.length > 1 && p !== struck, x = p.x + p.vx * soon * 0.85, z = p.z + p.vz * soon * 0.85, r = f.r(x, z), u = f.u(x, z), down = clamp(u + f.low(-0.9 - this.up.x, 0.8), -most * 1.5, 0), v = u - down, gap = Math.abs(r - f.r(na, nb)) / ((half ? 1.56 * f.half(u - down / 2, 0) : 0.78 * (f.half(v, -0.9) + f.half(f.u(na, nb) - down, 0))) * (base / f.dist)), k = (1 - smooth(1.2, 1.45, gap)) * much; fit = Math.max(fit, clamp(gap - 0.95, 0, 0.22) * k);
      f.go(Math.sign(r) * clamp(Math.abs(r) - f.half(v, -0.9) * 0.88, 0, most) * k, down * k); return k;
    };
    if (struck) rush.push([struck, lean(struck)]); else if (next) lean(next); else if (play && to && !to.off) lean(to, room, 1 - this.shot);
    // a ball runs away from him, or he is out of the game: the lens is on its way to the one he gets next before he has him
    if (play && S.cfg.human && !struck && !snap) for (const c of S.people.all) { const q = relief(S, c); if (q && q[1] > 0) lean(q[0], 99, q[1]); }
    if (play && S.cfg.human) for (const { man } of S.people.all) if (man !== o && !man.off) led.push(man);     // everybody at this computer who has not got the ball: he wants to see himself as well
    if (led.length) { // whoever leans last has the last word: two of them have it in turn and the lens takes the middle, no seat is better than the other
      const x = f.x, z = f.z, all = () => { for (const c of led) { const k = lean(c); if (struck || !next) rush.push([struck ?? c, k]); } }; all();
      if (led.length > 1) { const X = f.x, Z = f.z; f.x = x; f.z = z; led.reverse(); all(); f.x = (f.x + X) / 2; f.z = (f.z + Z) / 2; }
    }
    // of the goal it is the near post, which is always the last to come in
    if (sk) rush.push([{ x: aim, z: F.GW, vx: 0, vz: 0 }, sk]);
    // out to him fast, home again slowly; a way across the middle is as fast as the part of it that leads out, so a target that is only rounding noise counts as home
    const x1 = f.x, z1 = f.z, haste = struck || !mate ? 9 : next ? 4.5 : 0; f.x = x0; f.z = z0; const lr = f.r(x1, z1), lu = f.u(x1, z1);
    const go = (v: number, from: number, to: number) => {
      if (snap) return to; for (let i = 1; i <= n; i++) { const t = lerp(from, to, i / n), out = v * t > 0 ? +(Math.abs(t) > Math.abs(v)) : Math.abs(t) / (Math.abs(t - v) || 1); v = damp(v, t, 3 + lerp(this.haste, haste, i / n) * out, h); } return v;
    };
    this.mr = go(this.mr, this.lr, lr); this.mu = go(this.mu, this.lu, lu); this.lr = lr; this.lu = lu; this.haste = haste; f.go(this.mr, this.mu); f.x = clamp(f.x, -F.HX + 5, F.HX - 5);
    // the ball has the last word: its next second counts, but the further the lens has to lean, the more it is the ball of right now
    if (!cor) { const n = smooth(0, room, hypot(this.mr, this.mu)), x = lerp(a, na, n), z = lerp(b, nb, n), r = f.r(x, z), u = f.u(x, z), h = f.half(u, 0) * lerp(0.68, 0.78, n); f.go(r - clamp(r, -h, h), Math.min(0, u + f.low(-0.8 - this.up.x, 0.7))); }

    // ---- distance: the one that was chosen, breathing slowly, but never so far from the ball that it gets lost
    const want = base * (1 + fit + (o || at ? 0 : 0.12 * smooth(9, 22, hypot(B.vx, B.vz))) + 0.09 * smooth(2.5, 7, peak) - 0.05 * this.duel - chance * (0.09 - wide * 0.01)) + this.shot * clamp((F.HX - Math.abs(bx)) * 0.12, 0, 2.6) + (cor ? 4.5 : thr ? -1.4 : S.phase === 'setpiece' ? -0.5 : 0), far = play ? Math.max(base, 49 - f.u(bx, bz) * 0.9) : 99;
    if (snap) this.dist.set(want); else this.dist.to(Math.min(want, far), Math.abs(wide - zoom) > 0.02 ? 6 : 2.6, dt); f.dist = this.dist.x;
    // nor does the lens stay behind with our man while the ball gets away from both of them: it goes after it into the depth, the picture stays as wide as it is
    f.go(0, Math.max(0, f.u(na, nb) - f.back(f.r(na, nb), by - 0.9 - this.up.x, reach - SPARE))); tx = f.x; tz = f.z;

    // ---- fly there: the closer the ball, our man or the goal of a shot gets to the edge, the harder the lens pulls. In small steps, each with ball, man and target where they were at that moment, so that the way is the same at any frame rate. A target close by is no reason to set off: touches and feints end there. Nothing but the lens itself keeps where that is, so one odd frame leaves no trace
    if (snap) { this.x.set(tx, o ? o.vx : free ? B.vx : 0); this.z.set(tz, o ? o.vz : free ? B.vz : 0); }
    else {
      const goes = smooth(0, 4, this.past), rest = REST * base * (1 - goes), edge = Math.max(1, f.low(-0.8 - this.up.x, 0.8)), foot = Math.max(1, f.low(-0.9 - this.up.x, 0.95)), held = (way: number) => (struck || S.who(B.target) ? 0 : STAY * smooth(0, TURN, -this.run * way) * (1 - smooth(2, 7, B.vx * way))), fly = (s: Spring, t: number, near: number, rest: number) => s.to(t - 0.85 * clamp(t - s.x, -rest, rest), PACE + PULL * near, h, START, TOP * base);
      for (let i = 1; i <= n; i++) {
        const ago = (n - i) * h * clock, x = bx - B.vx * ago, z = bz - B.vz * ago; f.x = this.x.x; f.z = this.z.x; const u = f.u(x, z), side = f.r(x, z), r = Math.abs(side) / f.half(u, 0), away = f.away(side, u, by - 0.9 - this.up.x); let q = 0, low = 0; for (const [c, k] of rush) { const cx = c.x - c.vx * ago, cz = c.z - c.vz * ago, v = f.u(cx, cz); q = Math.max(q, k * smooth(0.8, 1.05, Math.abs(f.r(cx, cz)) / f.half(v, -0.9))); low = Math.max(low, k * smooth(0.8, 1.05, -v / foot)); }
        const t = lerp(this.tx, tx, i / n), hurry = Math.max(q, at ? 0.35 * goes : smooth(0.5, 0.82, r)); fly(this.x, t, hurry, rest * (1 + held(Math.sign(t - this.x.x)) * (1 - hurry))); fly(this.z, lerp(this.tz, tz, i / n), Math.max(low, at ? 0.35 * goes : Math.max(smooth(0.5, 0.95, -u / edge), smooth(reach - HURRY, reach, away))), rest / 2);
        if (!out) this.run = damp(this.run, this.x.v, 3, h);      // up to this very moment: a leg that goes back in the next picture asks for it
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
