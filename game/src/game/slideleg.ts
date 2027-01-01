import * as THREE from 'three';
import { clamp, DEG, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import type { Body } from '../player/body.ts';
import type { Rig } from '../player/pose.ts';
import { bootOut, SLIDE } from './ai.ts';
import { F } from './field.ts';
import { brake } from './rescue.ts';
import { G, type Sim } from './sim.ts';
import { fooled, TRICK } from './tricks.ts';
import type { Pl } from './types.ts';

/*
 * The leg that leads in an ordinary slide. The clip stretches one of them straight out in front of him, the simulation takes a ball anywhere in reach of a boot. So the picture looks a few steps ahead:
 * the leg on the side of the ball leads, for the whole of the slide, and its boot goes to where the two will meet, as far as a hip, a knee and an ankle get. Nothing flows back into the match.
 * A slide that is meant for one ball (rescue.ts) has its leg already. Metres, seconds, radians.
 */
export const LEAD = {
  /** a ball no further than that to one side of him is good for either leg */ EVEN: 0.08, /** and one further away than that has no say in it */ NEAR: 4,
  /** A man who runs across him mostly turns when he sees him come, and then his boot has the ball before it is on the other side: for every second until then so much of the way back to where it is now */ SOONER: 1,
  /** so far his leg gets round to its own side, and across the other one */ OUT: 0.85, ACROSS: 0.42, /** no boot goes for a ball higher than that, nor for one nearer to his hip: his shin has it then */ HIGH: 0.45, LEAST: 0.75,
  /** from his hip to the leather: from there on he points his toes, and there as far as he does */ POINT: [0.84, 1.0], TOES: 0.55, /** from hip to ankle: from there on his leg gives less and less, and how much more there is. It never snaps straight, nor out of it */ GIVES: 0.76, MORE: 0.08,
  /** seconds it takes the boot to get out there when nothing hurries it, and seconds back into the slide as it is drawn */ QUICK: 0.14, BACK: 0.18, /** the same when he has the ball before his leg is out: it is not thrown after it */ LATE: 0.2, /** seconds into the slide at which the leg is where the clip has it, at the latest: he is about to get up on it */ UP: 0.73,
  /** How hard a leg sets off and stops at most: of the whole way out, 1/s2, that is a tenth of a second from rest to rest, and the place it goes to, m/s2. A ball that is there sooner than that he meets with his leg still on its way: it never runs into a wall at the end */ PUSH: 600, SHIFT: 800,
  /** PUSH is a share of the way and knows nothing of metres. A boot that his last stride has left behind him has to go through under his hip and round it: half way there the share changes least, and the boot turns hardest.
   *  From the first of these ways on, m from his ankle to the ball, it sets off softer, from the second one on like that, 1/s2: an eighth of a second from rest to rest */ LONG: [0.9, 1.3], SOFT: 360,
  /** Nor do they know of his hips: they sink under a leg that is nearly out, his knee folds again in that very picture, and the boot would stop dead. It has weight: along its way it sets off, stops and turns with no more than that, m/s2, as hard as a drawn leg does out of a wide stride.
   *  And seconds into the slide until which his last stride still goes over into it: there his whole body changes its plan, not this boot alone */ STOPS: 880, DOWN: 0.055,
  /** m/s that place moves at most from where it was to where it will be, seen from him */ TURNS: 6, /** so long he still goes for a ball that he does not see himself getting any more */ TRIES: 0.08,
  /** m by which it may pass his boot and he goes for it all the same while it comes nearer: the man who has it may still turn. And seconds his boot is out there before such a man's ball */ NEARLY: 0.4, EARLY: 0.03,
  /** seconds into the slide after which he lets go of the ball: the leg is about to come in, he gets up over it */ LETS: 0.48,
  /** along the turf from his hip to a ball that his leg just gets to, and so much further he slides on his seat at most for one the simulation gives him beyond that, or further round than a hip goes */ LEG: 1.15, SEAT: 0.16,
};
/** as far as a hip goes, degrees: thigh up, turned out, out to its side. As GOES in body.ts, a little less */
const HIP = [[-29, 115], [-42, 57], [-28, 47]];
/** a boot from heel to toes, seen from ankle and toes, and how thick it is */
const HEEL = [0, -0.045, -0.045], SOLE = [0, -0.02, 0.03], TIP = [0, 0.01, 0.065], THICK = 0.05;
/** a picture is worked out in slices of about that many seconds: a quick screen and a slow one take the leg the same way */
const SLICE = 1 / 360;
const STEP = 1 / 60, KNEE = new THREE.Vector3(1, 0, 0), _d = new THREE.Vector3(), _t = new THREE.Vector3(), _a = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _l = [new THREE.Line3(), new THREE.Line3()], _was = [0, 1, 2].map(() => new THREE.Quaternion());

/** a thigh in the angles of HIP, radians, `side` = 1 left, -1 right, and back into its bone */
const angles = (q: THREE.Quaternion, side: number) => { _e.setFromQuaternion(q, 'XZY'); return [-_e.x, side * _e.y, side * _e.z]; };
const turned = (q: THREE.Quaternion, side: number, [up, turn, out]: number[]) => q.setFromEuler(_e.set(-up, side * turn, side * out, 'XZY'));
/** no further than that, and from beyond it back to the end that is nearer */
const within = (x: number, [lo, hi]: number[]) => { const m = ((lo + hi) / 2) * DEG, h = ((hi - lo) / 2) * DEG; return m + clamp(wrapPi(x - m), -h, h); };
/** how far a joint is bent about its hinge, radians. A quaternion and its opposite are the same turn: taken by its sign a knee could be bent backwards by nearly a whole one */
const bent = (q: THREE.Quaternion) => 2 * Math.atan2(q.w < 0 ? -q.x : q.x, Math.abs(q.w));
/** What he does for a place on the turf that is (x, z) away from his hip, `side` = 1 left, -1 right: his leg goes round and out as far as it gets, [x, z], and for what is left of the way he slides on his seat, [x, z], as far as that goes.
 *  The leg is always in front of his hip. One that went after a ball behind him would be thrown from his one side to the other in a single picture, as soon as the ball is on that side. Nor does his seat go after one behind him or right at his hip */
function goes(x: number, z: number, side: number): [number, number, number, number] {
  const l = hypot(x, z), far = Math.max(LEAD.LEAST, l), n = far / (l || 1), round = clamp(Math.atan2(x * side, z), -LEAD.ACROSS, LEAD.OUT), out = Math.min(far, LEAD.LEG), X = Math.sin(round) * out * side, Z = Math.cos(round) * out, sx = x * n - X, sz = z * n - Z;
  const k = smooth(LEAD.LEAST / 2, LEAD.LEAST, l) * smooth(-LEAD.SEAT, LEAD.SEAT, z) * Math.min(1, LEAD.SEAT / (hypot(sx, sz) || 1)); return [X, Z, sx * k, sz * k];
}

/** the ball as he will have it at his boot, seen from him, in `left` seconds */
interface Meet { x: number; y: number; z: number; left: number; /** so far it stays out of what the simulation gives him, m, 0 = he gets it */ off: number }
/** The man with the ball at his foot comes round to where he wants to go, and the ball with him, much as `steer` in sim.ts and `dribble` have it: m/s he trots and sprints with it, m/s2 at which he turns, and how much of that way the ball lies ahead of him, and how quickly it gets there, 1/s */
const BENDS = { TROT: 5.8, RUN: 8.2, TURN: 22, AHEAD: 0.66, ROUND: 13 };
/** A trick has fooled him, but only for as long as it lasts: after so many steps the ball is there for his boot again, one sooner when the other man makes his step before him */
const tricked = (p: Pl, o: Pl) => Math.max(1, Math.ceil((TRICK[o.trick] - o.t) / STEP - 1e-6)) - (o.id < p.id ? 1 : 0);
/** When and where does this slide get the ball, if everybody goes on as he does now, and whoever has it goes where he wants to? The same question as in `slideContact` of sim.ts, null = not at all. With `miss` it is told as well where a ball he does not get comes nearest to his boot.
 *  The end of a trick he sees as early as his leg needs to get out there, and only when the ball is his then: the simulation gives it to him in the very next step */
export function meets(S: Sim, p: Pl, miss = false): Meet | null {
  const b = S.ball, o = b.owner; if (p.slideHit || (o && (o.team === p.team || o.leap > 0 || S.inHands(o)))) return null; const till = o && fooled(p, o) ? tricked(p, o) : 0; if (till * STEP > LEAD.QUICK) return null;
  const s = Math.sin(p.face), c = Math.cos(p.face), k = o ? 0.75 : 0 /* as in `slide`: where the man with it goes, not where his last touch points */; let bx = lerp(b.vx, o ? o.vx : 0, k), bz = lerp(b.vz, o ? o.vz : 0, k), v = hypot(p.vx, p.vz), x = b.x - p.x, z = b.z - p.z, best: Meet | null = null, least = Infinity; const ux = p.vx / (v || 1), uz = p.vz / (v || 1);
  const bend = o && o.state === 'move' && !S.dr.free ? bends(o, b) : null;
  for (let i = 0, t = p.t + STEP; ; i++, t += STEP) {
    v -= brake(t) * STEP; if (t >= SLIDE.OUT || v <= SLIDE.SPENT) return best; const left = i * STEP, y = Math.max(F.BALL, b.y + b.vy * left - (G / 2) * left * left), far = hypot(x - s * SLIDE.BOOT, z - c * SLIDE.BOOT);
    if (i >= till && y < 0.7 && far < SLIDE.BALL && !(o && hypot(x, z) >= bootOut(t, o, o.t + left))) return { x, y, z, left, off: 0 }; if (miss && !till && far < least) { least = far; best = { x, y, z, left, off: Math.max(0.01, far - SLIDE.BALL) }; }
    if (bend) [bx, bz] = bend(); x += (bx - ux * v) * STEP; z += (bz - uz * v) * STEP;
  }
}
/** how fast the ball at his foot goes, step by step from now on */
function bends(o: Pl, b: Sim['ball']) {
  const top = o.run ? BENDS.RUN : BENDS.TROT, still = hypot(o.wx, o.wz) < 0.15, dx = b.x - o.x, dz = b.z - o.z; let vx = o.vx, vz = o.vz, far = hypot(dx, dz), h = Math.atan2(dx, dz); const out = (0.25 * ((b.vx - vx) * dx + (b.vz - vz) * dz)) / (far || 1);
  return (): [number, number] => {
    const ax = o.wx * top - vx, az = o.wz * top - vz, k = Math.min(1, (BENDS.TURN * STEP) / (hypot(ax, az) || 1)), x = Math.sin(h) * far, z = Math.cos(h) * far; vx += ax * k; vz += az * k;
    const on = hypot(vx, vz) > 0.7 ? Math.atan2(vx, vz) : o.face, to = still ? on : on + BENDS.AHEAD * wrapPi(Math.atan2(o.wx, o.wz) - on); h += wrapPi(to - h) * (1 - Math.exp(-BENDS.ROUND * STEP)); far += out * STEP;
    return [vx + (Math.sin(h) * far - x) / STEP, vz + (Math.cos(h) * far - z) / STEP];
  };
}

/** match time at which he went down, and his clip with the leg that leads. `to` = 1 that leg is on its way to the ball, 0 back again; how far it is, 0..1, how fast it goes on, 1/s, and in how many seconds after the last picture it is there;
 *  seconds since he has last seen himself getting the ball, whether he had it in the last picture, and where it is for him, seen from his body: where the boot goes just now, how fast that moves, and where it moves to; and how hard his leg sets off on its way out, see PUSH and SOFT: that is settled as it leaves the clip;
 *  and where the last picture has shown the ankle of that leg, seen from his body, and how fast it went there, 1/s */
interface Lead { from: number; clip: string; to: 0 | 1; w: number; v: number; due: number; idle: number; hit: boolean; at: THREE.Vector3 | null; goes: THREE.Vector3; goal: THREE.Vector3; push: number; shown: THREE.Vector3 | null; pace: THREE.Vector3 }
/** From where he is, and as fast as he goes there, he comes to rest at `to` in `T` seconds: how far and how fast `dt` later. Asked again in every picture it is one and the same movement */
function settle(o: Lead, T: number, dt: number) {
  if (T <= dt) { if (dt > 0) { o.w = o.to; o.v = 0; } return; } const x = o.w - o.to, a = (-3 * x) / T - 2 * o.v, b = (2 * x) / T + o.v, s = dt / T; o.w = clamp(o.w + dt * (o.v + s * (a + s * b)), 0, 1); o.v += s * (2 * a + 3 * s * b);
}
/** the same for the place the boot goes to */
function glide(o: Lead, at: THREE.Vector3, T: number, dt: number) {
  if (T <= dt) { at.copy(o.goal); o.goes.set(0, 0, 0); return; } const s = dt / T, x = _a.copy(at).sub(o.goal), b = _t.copy(x).multiplyScalar(2 / T).add(o.goes), a = x.multiplyScalar(-3 / T).addScaledVector(o.goes, -2); at.addScaledVector(o.goes, dt).addScaledVector(a, dt * s).addScaledVector(b, dt * s * s); o.goes.addScaledVector(a, 2 * s).addScaledVector(b, 3 * s * s);
}
/** Such a movement sets off and stops with no more than `A` when it takes so many seconds or longer. `x` = how far it is, `u` = how fast he already goes there, `q` = how fast he goes past it. Who is too fast to stop in time goes beyond it and comes back */
function least(x: number, u: number, q: number, A: number) {
  const g = 6 * A * x, s = u * u; return Math.max(4 * q, u < 0 ? Math.sqrt(4 * s + g) - 2 * u : g < 3 * s ? 2 * u + Math.sqrt(4 * s - g) : Math.sqrt(s + g) - u) / A;
}

export class SlideLeg {
  private of: (Lead | undefined)[] = [];
  clear() { this.of.length = 0; }
  /** The clip of his slide. Which leg leads is made up once, as he goes down, and stays */
  clip(S: Sim, p: Pl): string {
    const from = S.now - p.t, was = this.of[p.id]; if (was && Math.abs(was.from - from) < 0.025) return was.clip;
    const b = S.ball, m = meets(S, p, true) ?? { x: b.x - p.x, z: b.z - p.z, left: 0 }, u = b.owner ? Math.min(1, m.left * LEAD.SOONER) : 0, x = lerp(m.x, b.x - p.x, u), z = lerp(m.z, b.z - p.z, u);
    const side = x * Math.cos(p.face) - z * Math.sin(p.face), clip = Math.abs(side) < LEAD.EVEN || hypot(m.x, m.z) > LEAD.NEAR ? p.clip : side > 0 ? 'slide_M' : 'slide';
    this.of[p.id] = { from, clip, to: 0, w: 0, v: 0, due: 0, idle: 0, hit: false, at: null, goes: new THREE.Vector3(), goal: new THREE.Vector3(), push: LEAD.PUSH, shown: null, pace: new THREE.Vector3() }; return clip;
  }
  /** Once per picture, when his body has its pose: the boot goes to the ball, stays with it while it is won, and comes back. `ball` = where the picture has it, `k` = share of the step that is to be seen,
   *  `turns` = radians his body still turns until the end of it. As he goes down he turns to the ball within a single step: a place seen from a body that is only half round would be a metre beside it, and only a quick screen draws that one */
  reach(S: Sim, p: Pl, ball: THREE.Vector3, a: Body, dt: number, k: number, turns = 0) {
    const R = a.view.rig; if (p.state === 'slide') this.unfold(R); const o = this.of[p.id]; if (!o) return; const on = p.state === 'slide' && !S.rescue.lunge(p), near = on ? meets(S, p, true) : null, m = near && (!near.off || (near.off < LEAD.NEARLY && near.left > 0 && p.t < LEAD.LETS - LEAD.TRIES)) ? near : null;
    const b = S.ball, r = a.view.root, sc = r.scale, rest = (1 - k) * STEP, left = m ? Math.max(0, m.left - (b.owner ? LEAD.EARLY : 0)) + rest : 0, seen = (v: THREE.Vector3, f: number) => { const s = Math.sin(f), c = Math.cos(f); return v.set((v.x * c - v.z * s) / sc.x, v.y / sc.y, (v.x * s + v.z * c) / sc.x); };
    const n = o.clip.endsWith('_M') ? 'L' : 'R', side = n === 'L' ? 1 : -1, H = R.wp[R.idx['thigh' + n]], gets = (v: THREE.Vector3) => { const [x, z, sx, sz] = goes(v.x - H.x, v.z - H.z, side); v.x = H.x + x + sx; v.z = H.z + z + sz; };
    // what he does goes by the step, only the place of a ball he has won goes by the picture: every screen comes to the same decision in the same moment
    const B = seen(_d.set(b.x - p.x, b.y, b.z - p.z), r.rotation.y + turns), far = hypot(B.x, B.z);
    const won = on && p.slideHit && (o.to === 1 || !o.hit) /* let go of it he does not go for it again */ && p.t < LEAD.LETS && b.last === p && !b.owner && B.z > 0.3 && far > LEAD.LEAST && far < SLIDE.FULL + F.BALL, first = won && !o.hit; o.hit = p.slideHit;
    if (m || won) { o.idle = 0; if (m) seen(o.goal.set(m.x, m.y, m.z), r.rotation.y + turns); else seen(o.goal.copy(ball).sub(r.position), r.rotation.y); gets(o.goal); /* only there: on its way to a place he cannot get to it would pass his hip, and close to that a small way is a big swing */ if (!o.at || o.w <= 0) { o.at = (o.at ?? new THREE.Vector3()).copy(o.goal); o.goes.set(0, 0, 0); const A = R.wp[R.idx['foot' + n]], s = Math.sin(turns), c = Math.cos(turns); o.push = lerp(LEAD.PUSH, LEAD.SOFT, smooth(LEAD.LONG[0], LEAD.LONG[1], hypot(A.x * c - A.z * s - o.goal.x, A.y - o.goal.y, A.x * s + A.z * c - o.goal.z))); } } else o.idle += dt;
    const to = m || won || (on && !p.slideHit && o.at && o.idle + rest < LEAD.TRIES) ? 1 : 0; if (to !== o.to) { o.to = to; o.due = to ? LEAD.QUICK : clamp(LEAD.UP - p.t, 0.1, LEAD.BACK); }
    if (first) o.due = Math.max(o.due, Math.min(LEAD.LATE, (3 * (1 - o.w)) / Math.max(o.v, 1))); /* any longer and it would swing beyond the ball */
    for (let c = Math.max(1, Math.round(dt / SLICE)), h = dt / c, i = c; dt > 0 && i > 0; i--) {
      const T = Math.max(m && !m.off /* for one that may pass him it is out at once and waits there */ ? left + i * h : o.due, least(Math.abs(o.to - o.w), o.to ? o.v : -o.v, 0, o.to ? o.push : LEAD.PUSH)); settle(o, T, h); o.due = T - h; if (!o.at) continue;
      const x = _d.copy(o.goal).sub(o.at), l = x.length(), u = l > 1e-6 ? x.dot(o.goes) / l : 0; glide(o, o.at, Math.max(m ? left + i * h : 0, l / LEAD.TURNS, least(l, u, Math.sqrt(Math.max(0, o.goes.lengthSq() - u * u)), LEAD.SHIFT)), h);
    }
    if (!o.at || o.w <= 0) { if (p.state !== 'slide') this.of[p.id] = undefined; else this.weigh(R, n, o, sc, dt, false); return; }
    this.lay(R, n, o.at, F.BALL / sc.x, o.w); const [, , sx, sz] = goes(o.at.x - H.x, o.at.z - H.z, side), k3 = o.w ** 3; /* his leg first */ R.shift(sx * k3, 0, sz * k3); this.weigh(R, n, o, sc, dt, on && p.t > LEAD.DOWN);
  }
  /** The boot as this picture has it, against the way it was on in the last ones, see STOPS. `firm` = where it would stop or turn harder than that it goes on a little and is there a picture later; if not, it is only looked at.
   *  It is not pushed into the turf by that: what the turf stops it stops, and the less is left for the way along it. A quick screen looks at no shorter time than a step, and a picture that stands still is the last one again */
  private weigh(rig: Rig, n: string, o: Lead, sc: THREE.Vector3, dt: number, firm: boolean) {
    const I = rig.idx, a = I['thigh' + n], b = I['shin' + n], c = I['foot' + n], e = I['toe' + n], P = rig.wp[c], S = o.shown; if (!S) { o.shown = P.clone(); return; }
    const on = _t.copy(S).addScaledVector(o.pace, dt), d = _d.copy(P).sub(on).multiply(sc), far = d.length(), most = LEAD.STOPS * Math.max(dt, STEP) * dt; if (firm && far > most + 1e-6) {
      const flat = hypot(d.x, d.z) || 1; let up = (d.y * most) / far; for (let i = 0; i < 4; i++) {
        const k = Math.min(1, Math.sqrt(Math.max(0, most * most - up * up)) / flat); rig.reach(a, b, c, _a.set(on.x + (d.x * k) / sc.x, on.y + up / sc.y, on.z + (d.z * k) / sc.z), KNEE); rig.fk(e);
        const low = Math.min(rig.lowest(2, b), rig.lowest(2, c), rig.lowest(2, e)); if (low >= 0) break; up -= low * sc.y;
      }
    }
    if (dt > 0) { o.pace.copy(P).sub(S).divideScalar(dt); S.copy(P); }
  }
  /** What is left of his last stride may take a knee through the stretch as he goes down, and from there on every reach of body.ts folds it the wrong way. Here its boot stays where it is, and the knee goes round to the side it belongs to */
  private unfold(rig: Rig) {
    const I = rig.idx, L = rig.list; for (const n of ['L', 'R']) {
      const a = I['thigh' + n], b = I['shin' + n], c = I['foot' + n]; if (bent(L[b].quaternion) >= 0) continue; _t.copy(rig.wp[c]); _q.copy(rig.wq[c]); L[b].quaternion.setFromAxisAngle(KNEE, DEG); rig.fk(a); rig.reach(a, b, c, _t, KNEE); rig.wq[c].copy(_q); rig.local(c); rig.fk(I['toe' + n]);
    }
  }
  /** Boot `n` to a ball at `B`, `r` its size, `w` of the way there from where the clip has it. A leg gets no longer: what lies beyond it stays beyond it */
  private lay(rig: Rig, n: string, B: THREE.Vector3, r: number, w: number) {
    const I = rig.idx, a = I['thigh' + n], b = I['shin' + n], c = I['foot' + n], e = I['toe' + n], leg = [a, b, c], L = rig.list, H = rig.wp[a], side = n === 'L' ? 1 : -1, bend = (i: number) => bent(L[i].quaternion); L[b].quaternion.setFromAxisAngle(KNEE, Math.max(DEG, bend(b))) /* from beyond the stretch it would fold the wrong way */; rig.fk(a); leg.forEach((i, j) => _was[j].copy(L[i].quaternion));
    const d = _d.copy(B).sub(H), far = Math.max(LEAD.LEAST, hypot(d.x, d.z)), round = clamp(Math.atan2(d.x * side, d.z), -LEAD.ACROSS, LEAD.OUT); d.set(Math.sin(round) * far * side, Math.min(B.y, LEAD.HIGH) - H.y, Math.cos(round) * far); const l = d.length(); d.divideScalar(l);
    L[c].quaternion.multiply(_q.setFromAxisAngle(KNEE, Math.max(0, LEAD.TOES - bend(c)) * smooth(LEAD.POINT[0], LEAD.POINT[1], l - r)));
    // how far from his hip the ankle has to be for it. His toes and his heel turn with the leg: a few looks until one of them is at the ball
    const put = (g: number) => { const G = LEAD.GIVES, M = LEAD.MORE; rig.reach(a, b, c, _a.copy(H).addScaledVector(d, g > G ? G + M * (1 - Math.exp((G - g) / M)) : g), KNEE); rig.fk(e); }; let go = l - r - 0.1;
    for (let i = 0; i < 4; i++) { put(go); go += this.off(rig, c, e, _t.copy(rig.wp[c]).addScaledVector(d, l - go)) - r; } put(go);
    // his thigh goes there angle by angle: the shortest turn would take it out further than a hip goes, and round the other way from one picture to the next
    const from = angles(_was[0], side), to = angles(L[a].quaternion, side).map((x, i) => within(x, HIP[i])), most = Math.max(from[2], HIP[2][1] * DEG);
    turned(L[a].quaternion, side, to.map((x, i) => lerp(from[i], x, w))); for (const j of [1, 2]) { _q.copy(L[leg[j]].quaternion); L[leg[j]].quaternion.slerpQuaternions(_was[j], _q, w); } rig.fk(a);
    for (let i = 0; i < 3; i++) { const low = Math.min(rig.lowest(2, b), rig.lowest(2, c), rig.lowest(2, e)); if (low >= 0) break; rig.reach(a, b, c, _a.copy(rig.wp[c]).setY(rig.wp[c].y - low), KNEE); const h = angles(L[a].quaternion, side); if (h[2] > most) { h[2] = most; turned(L[a].quaternion, side, h); rig.fk(a); } else rig.fk(e); }
  }
  /** from the leather of that boot to a point */
  private off(rig: Rig, c: number, e: number, P: THREE.Vector3) {
    const at = (i: number, [x, y, z]: number[], o: THREE.Vector3) => o.set(x, y, z).applyQuaternion(rig.wq[i]).add(rig.wp[i]); at(c, HEEL, _l[0].start); at(c, SOLE, _l[0].end); _l[1].start.copy(_l[0].end); at(e, TIP, _l[1].end); return Math.min(..._l.map((l) => l.closestPointToPoint(P, true, _p).distanceTo(P))) - THICK;
  }
}
