import * as THREE from 'three';
import { clamp, clamp01, smooth } from '../core/math.ts';
import type { Body } from './body.ts';

/*
 * A keeper lies on the turf and somebody runs so close by him that their limbs would go through each other. Nobody runs another way for that: whoever is on his legs takes his boot over
 * him or puts it down beside him, and an arm that lies under a boot gives way. All of it is laid on top of the finished poses, once per picture, and dies away afterwards.
 *
 * The end of a limb is sent somewhere, ankle or wrist. Its knee or elbow follows from that as in every leg, a knee may fall out to its own side as well (`joints`), and what is looked at here is exactly what `lay` draws.
 */
const STEP = {
  /** as deep skin gives way before anybody minds, and before a boot that stands does, m */ GIVES: 0.01, FIRM: 0.025,
  /** so far a boot goes out of its way at most, one that stays up for a whole step, and a hand on the turf, m */ LEG: 0.6, OVER: 0.9, ARM: 0.24,
  /** he sees it coming: seconds ahead at which a leg is looked at, and what that counts when there is no way without touching him: what is seen in this picture comes first */ AHEAD: [0, 0.03, 0.06, 0.1], SOON: [1, 0.5, 0.25, 0.12],
  /** all of them for a boot that swings, the first LANDS of them for one that comes down on its spot, the first STANDS for one that carries him */ LANDS: 3, STANDS: 3,
  /** m/s a boot goes out of its way, an arm is pushed away, and both of them come back when there is no hurry; the further a boot is away the sooner, 1/s; and as fast as a boot that is to be at the ball could still get back to it */ LIFT: 8.3, YIELD: 4, BACK: 2.6, HOMES: 6, BALL: 6,
  /** a boot that has to stand further aside than SHORT is not dragged there: it comes off the turf by HOP, m */ SHORT: 0.03, HOP: 0.06, /** where ankle and toes are in a boot that stands, m */ ANKLE: 0.09, TOES: 0.03,
  /** m/s from which on he is at a run, and seconds of his way his knee is ahead of the boot by the middle of his step */ RUNS: 1.5, LEAN: 0.035,
  /** how often a picture looks again for an arm */ LOOKS: 8, /** nearer to hip or shoulder than that nothing gives, share of thigh or upper arm */ ROOT: 0.3, /** as long as a leg or an arm gets, share of its bones */ LONG: 0.99,
  /** as far as a knee or an elbow closes for this, radians between its two bones, and on its way there at most */ FOLD: 0.73, SHUT: 0.6,
  /** a knee falls out to its own side by so much at most, radians, and that fast, rad/s */ KNEE: 0.8, TURNS: 8,
  /** The toes of a boot that is lifted from..to, m, come up until it is FLAT, radians its toes are below the ankle then, and no further than an ankle BENDS, radians from shin to toes. A shin that folds beyond that takes them down. TIPS = most of both, radians */ LIFTED: [0.04, 0.2], FLAT: 0.48, BENDS: 1.75, TIPS: [-0.9, 0.7],
  /** his own two legs may come that near when one of them goes round, share of how thick they are */ BRUSH: 0.7,
};
/** other spots for a boot, seen from the one it is meant for: how far, m, and which way, [out to its own side, ahead]. Never across the other leg */
const RINGS = [0.1, 0.18, 0.26, 0.34, 0.42], WAYS = [[0, 1], [Math.SQRT1_2, Math.SQRT1_2], [1, 0], [0, -1], [Math.SQRT1_2, -Math.SQRT1_2]];
/** Other ways for a leg in the air, seen from the one it is on, [out to its own side, up, ahead, knee out: radians for every half metre]: over him with the knee in front rather than round him. How far, m: the shortest that is enough,
 *  and when none is, a closer look round the best of them */
const OVER = [[0, 1, 0, 0], [0, 0.7, 0.7, 0], [0.7, 0.7, 0, 0], [0.6, 0.6, 0.6, 0.6], [0, 0, 1, 0], [1, 0, 0, 0], [0, 0.7, -0.7, 0], [-0.7, 0.7, 0, 0], [0, 0.8, 0, 1], [0, 0, 0, 1], [0, 0, -1, 0], [-1, 0, 0, 0], [0, -1, 0, 0], [0, 0, 0, -1]], FARS = [0.05, 0.1, 0.18, 0.28, 0.4], FINER = [0.12, 0.06, 0.03];
/** three bones one after the other: joints from root to end, where the last one is seen from its bone, how thick it is between them, m, which side it is on, 1 = left, and whether it ends in a boot */
interface Kind { at: string[]; end: [number, number, number]; thick: number[]; hinge: THREE.Vector3; side: number; boot: boolean }
const SIDES = ['L', 'R'];
const LEGS = SIDES.map((s, i): Kind => ({ at: ['thigh', 'shin', 'foot', 'toe'].map((n) => n + s), end: [0, 0, 0], thick: [0.075, 0.055, 0.04], hinge: new THREE.Vector3(1, 0, 0), side: i ? -1 : 1, boot: true }));
const ARMS = SIDES.map((s, i): Kind => ({ at: ['arm', 'fore', 'hand', 'hand'].map((n) => n + s), end: [i ? -0.11 : 0.11, -0.11, 0], thick: [0.05, 0.045, 0.03], hinge: new THREE.Vector3(-Math.SQRT1_2, i ? Math.SQRT1_2 : -Math.SQRT1_2, 0), side: i ? -1 : 1, boot: false }));
/** trunk, neck and skull. And all there is of a man on the turf, his arms first: only they ever give way */
const TRUNK: Kind = { at: ['hips', 'neck', 'head', 'head'], end: [0, 0.1, 0], thick: [0.14, 0.07, 0.11], hinge: new THREE.Vector3(1, 0, 0), side: 1, boot: false }, HIS = [...ARMS, ...LEGS, TRUNK];

/** a piece of somebody, on the pitch */
interface Bar { a: THREE.Vector3; b: THREE.Vector3; r: number }
/** one leg or arm: where its joints are without all this, and how fast they go there, m/s */
interface Limb {
  kind: Kind; P: THREE.Vector3[]; V: THREE.Vector3[]; /** the way a boot's toes turn about: to his left */ axis: THREE.Vector3; /** how far its end is drawn beside that */ off: THREE.Vector3; /** and its knee out to its own side, radians */ knee: number; /** and where it goes as soon as nobody is in its way: 0, or for one step the other spot a boot has found, along the turf */ home: THREE.Vector3;
  /** a boot on its way down: from its ankle to the spot it is meant for */ down: THREE.Vector3 | null; /** there is no room for it in this step, it stays up over him */ over: boolean; /** it stood in the last picture */ stood: boolean;
}
/** what is laid on top of somebody. `now` = this picture has seen to it, `known` = the last one had */
interface Own { limbs: Limb[]; now: boolean; known: boolean }
const points = (n = 4) => Array.from({ length: n }, () => new THREE.Vector3());
const _u = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Vector3(), _best = new THREE.Vector3(), _beside = new THREE.Vector3(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _P = points(), _try = points(3), _spot = points(3);
/** a leg that looks for its way: where it was, how fast he takes it along beside its pose, m/s, and how far in this picture, where it begins, the way that is looked at, the one round which it looks closer, where that way has gone with him by then, and how far it gets on it */
const [_was, _drift, _along, _from, _to, _mid, _goal, _gets] = points(8);
/** what `deepest` has found: the way out of there, and how much of what the end of a limb does is seen at that spot of it */ const _n = new THREE.Vector3(); let lever = 1;
/** what `joints` has found: radians the toes have come up */ let raised = 0;

/** from the line a-b to the line p-q where they are nearest: `o` = the way from the first to the second. Returns the share of p-q at which that is */
export function nearest(p: THREE.Vector3, q: THREE.Vector3, { a, b }: Bar, o: THREE.Vector3) {
  _u.subVectors(q, p); _v.subVectors(b, a); o.subVectors(p, a); const A = _u.lengthSq() || 1e-9, B = _v.lengthSq() || 1e-9 /* a head is a point */, c = _u.dot(_v), d = _u.dot(o), e = _v.dot(o), n = A * B - c * c;
  let s = n > 1e-6 * A * B ? clamp01((c * e - d * B) / n) : 0, t = (c * s + e) / B; if (t < 0 || t > 1) { t = clamp01(t); s = clamp01((c * t - d) / A); } o.addScaledVector(_u, s).addScaledVector(_v, -t); return s;
}
/** along the turf only. False when it goes straight up or down */
function flat(n: THREE.Vector3) { n.y = 0; const l = n.length(); if (l < 1e-3) return false; n.divideScalar(l); return true; }
/** from `off` on its way to `to`, no further than `most` */
function go(off: THREE.Vector3, to: THREE.Vector3, most: number) { const d = _u.subVectors(to, off).length(); if (d > 0) off.addScaledVector(_u, Math.min(1, most / d)); return off; }
const none = ({ off, knee }: Limb) => off.lengthSq() < 1e-8 && !knee;
const bars = (P: THREE.Vector3[], k: Kind) => k.thick.map((r, i): Bar => ({ a: P[i], b: P[i + 1], r }));
/** The joints of a limb `t` seconds from now when its end is `off` beside its pose and its knee `out` radians on its own side. Its bones get no longer and it closes no further than `fold`: what is folded more than that already stays as it is.
 *  Knee and elbow go round with the line from root to end, as in `Rig.reach`. Were the knee only kept where the pose has it on the pitch, it would end up behind that line as soon as the boot is lifted in front of him: it would bend the wrong way
 *  and the thigh stay down */
function joints(m: Limb, off: THREE.Vector3, t: number, fold = STEP.FOLD, out = m.knee) {
  const [h, k, e, z] = m.P, [vh, , ve] = m.V, [H, K, E, Z] = _P, up = k.distanceTo(h), low = e.distanceTo(k), was = e.distanceTo(h), shut = Math.sqrt(up * up + low * low - 2 * up * low * Math.cos(fold));
  H.copy(h).addScaledVector(vh, t); E.copy(e); if (m.down) E.addScaledVector(m.down, Math.min(1, (ve.length() * t) / (m.down.length() || 1))); else E.addScaledVector(ve, t);
  E.y = Math.max(E.y, Math.min(e.y, STEP.ANKLE)) /* the turf stops it */; E.add(off).sub(H);
  const l = clamp(E.length(), Math.min(shut, was), Math.max((up + low) * STEP.LONG, was)), on = (up * up - low * low + l * l) / (2 * l), line = _v.subVectors(e, h).divideScalar(was || 1); E.setLength(l); const to = _u.copy(E).divideScalar(l);
  K.subVectors(k, h); K.addScaledVector(line, -K.dot(line)); K.addScaledVector(_w.addVectors(line, to), -K.dot(to) / Math.max(0.1, 1 + line.dot(to))).setLength(Math.sqrt(Math.max(0, up * up - on * on)));
  if (out) { _w.crossVectors(K, to); K.multiplyScalar(Math.cos(out)).addScaledVector(_w, Math.sin(out) * m.kind.side); }
  K.addScaledVector(to, on).add(H); E.add(H); Z.subVectors(z, e); raised = 0;
  if (m.kind.boot && off.y > STEP.LIFTED[0]) { // he lifts his toes over him too, as far as his ankle has it
    const down = Math.asin(clamp(-Z.y / Z.length(), -1, 1)), bent = _w.subVectors(E, K).angleTo(Z); raised = smooth(STEP.LIFTED[0], STEP.LIFTED[1], off.y) * clamp(Math.min(Math.max(0, down - STEP.FLAT), STEP.BENDS - bent), STEP.TIPS[0], STEP.TIPS[1]);
    _w.crossVectors(m.axis, Z); Z.multiplyScalar(Math.cos(raised)).addScaledVector(_w, -Math.sin(raised));
  }
  Z.add(E); return _P;
}
/** where a part of the man on the turf is in `t` seconds. One who is only just coming down on it goes no deeper than that */
const lying = (m: Limb, t: number) => joints(m, m.off, 0, STEP.SHUT).map((p, j) => { const o = p.clone().addScaledVector(m.V[j], t); o.y = Math.max(o.y, Math.min(p.y, m.kind.thick[Math.min(j, 2)])); return o; });
/** m a limb is in somebody where it is deepest, with its end `off` beside its pose, in this picture and at the first `looks` moments ahead, `there` = what is in its way at each of them. 0 = nowhere, else see `_n` and `lever` */
function deepest(m: Limb, off: THREE.Vector3, there: Bar[][], looks: number) {
  let deep = 0; for (let i = 0; i < looks; i++) {
    const P = joints(m, off, STEP.AHEAD[i]); for (let j = 0; j < 3; j++) for (const h of there[i]) {
      const s = nearest(P[j], P[j + 1], h, _w), d = m.kind.thick[j] + h.r - _w.length(); if (d <= deep || (j === 0 && s < STEP.ROOT)) continue; deep = d; _n.copy(_w); lever = j === 0 ? Math.max(0.3, s / 2) : j === 1 ? (1 + s) / 2 : 1;
    }
  }
  if (deep) _n.normalize(); return deep;
}
/** How much a leg gets into what is `there` on its way to `to`, with its knee on its way to `out`: looked at where it really is by then. It sets off where the last picture had it and no boot is quicker than LIFT. That he takes it along at `drift` m/s
 *  comes out of the same speed: there is much left of it to go up, but little to get ahead of him. Who took it for past somebody already would run his boot into him instead of lifting it. 0 = not at all. Whatever comes to `enough` is not looked at any further */
function trouble(dt: number, m: Limb, to: THREE.Vector3, out: number, drift: THREE.Vector3, there: Bar[][], looks: number, enough: number) {
  let sum = 0; for (let i = 0; i < looks && sum < enough; i++) {
    const t = STEP.AHEAD[i], s = dt + t, off = go(_gets.copy(m.off), _goal.copy(to).addScaledVector(drift, t), STEP.LIFT * s).addScaledVector(drift, -t), P = joints(m, off, t, STEP.FOLD, m.knee + clamp(out - m.knee, -STEP.TURNS * s, STEP.TURNS * s));
    for (let j = 0; j < 3; j++) for (const h of there[i]) { const u = nearest(P[j], P[j + 1], h, _w), d = m.kind.thick[j] + h.r - STEP.GIVES - _w.length(); if (d > 0 && (j > 0 || u >= STEP.ROOT)) sum += d * d * STEP.SOON[i]; }
  }
  return sum;
}

export class Footing {
  /** a joint on the pitch, see Actors */ private at: (a: Body, i: number, o: THREE.Vector3, x?: number, y?: number, z?: number) => THREE.Vector3;
  private own = new Map<Body, Own>();
  constructor(at: Footing['at']) { this.at = at; }
  /** they have been put somewhere else */
  clear() { this.own.clear(); }

  /** `him` lies there, or will in a moment, and `men` are on their legs beside him. His arms only give way when they are `idle`: not while they are after a ball or have one */
  pass(dt: number, him: Body, men: { a: Body; /** the leg he is about to take the ball with, 0 = left, -1 = none, and seconds until then: by that time it is back at the ball */ ball: number; left: number }[], idle: boolean) {
    if (dt <= 0 || !men.length) return; const his = this.read(him, HIS, dt), there = STEP.AHEAD.map((t) => his.limbs.flatMap((m) => bars(lying(m, t), m.kind))), boots: Bar[] = [];
    if (his.known /* the first picture only shows how fast he comes down */) for (const { a, ball, left } of men) {
      const { limbs } = this.read(a, LEGS, dt); limbs.forEach((m, i) => { this.leg(dt, a, m, limbs[1 - i], i, there, i === ball ? Math.max(0, left) : Infinity); this.lay(a, m); boots.push(...bars(this.where(a, m.kind), m.kind)); });
    }
    for (const m of his.limbs.slice(0, ARMS.length)) { this.gives(dt, m, idle ? boots : []); this.lay(him, m); }
  }
  /** Once per picture, after all of them: where nobody is in the way any more, what is left of it dies away. A boot he runs over stays where it stands until it leaves the turf by itself, any other one steps back */
  rest(dt: number) {
    if (dt <= 0) { for (const [a, o] of this.own) for (const m of o.limbs) this.lay(a, m); return; }      // time stands still, and so does all of this
    for (const [a, o] of this.own) {
      if (!o.now) {
        o.limbs.forEach((m, i) => {
          const F = m.kind === LEGS[i] && a.view.root.visible ? a.ft[i] : null; m.home.set(0, 0, 0); m.over = m.stood = false; m.down = null; m.knee = Math.max(0, m.knee - STEP.TURNS * dt); this.poses(a, m);
          if (F?.lock) { if (F.mode === 'gait') m.home.copy(m.off).setY(0); this.steps(dt, m); } else go(m.off, m.home, this.back(m) * dt); this.lay(a, m);
        });
        if (o.limbs.every(none)) this.own.delete(a);
      }
      o.known = o.now; o.now = false;
    }
  }

  /** Leg `i` of a man on his legs, `other` = the one beside it. Swinging it goes over him, and comes down on a spot where there is room for boot and shin. There it stands. Has he run past it and his shin would lean into somebody, its toes go before
   *  their time; has somebody slid into it, it takes a small step aside. Where there is no room at all it stays up for this step and he takes it along, knee in front. `left` = seconds until it takes the ball */
  private leg(dt: number, a: Body, m: Limb, other: Limb, i: number, there: Bar[][], left: number) {
    const F = a.ft[i], { P: [hip, , ankle], V, off, home } = m, [run, , boot] = V, fast = Math.hypot(run.x, run.z) > STEP.RUNS, lands = !F.lock && F.aim && F.mode === 'gait', face = a.view.root.rotation.y; m.down = lands ? new THREE.Vector3(F.tx, STEP.ANKLE, F.tz).sub(ankle) : null;
    if (!F.lock && !lands) { home.set(0, 0, 0); m.over = false; if (boot.lengthSq() < run.lengthSq()) for (const v of V) v.copy(run); /* a boot that has only just left the turf will soon be as fast as he is */ }
    else if (!m.over) {
      if (F.lock && !m.stood && off.y < STEP.HOP) home.copy(off).setY(0);      // it stays where it has come down
      const past = F.lock && fast && (hip.x - ankle.x - home.x) * run.x + (hip.z - ankle.z - home.z) * run.z > 0;
      if ((F.lock ? deepest(m, home, there, STEP.STANDS) : this.firm(m, home, there)) > STEP.FIRM) m.over = past || (this.beside(m, face, there, F.lock) > STEP.FIRM && fast);
    }
    m.stood = F.lock; if (F.lock && !m.over && this.steps(dt, m, there)) { m.knee = Math.max(0, m.knee - STEP.TURNS * dt); return; }
    const comes = !m.over && (lands || F.lock) /* on its way down, or it should stand by now and has no free way there: it looks for one as before */; _was.copy(off); _drift.set(0, 0, 0); _along.set(0, 0, 0); if (m.over) { // it does not stay behind on a spot it does not stand on: off the turf it goes along with him
      _drift.subVectors(run, boot); _along.copy(_drift).multiplyScalar(dt * (F.lock ? clamp01(off.y / STEP.HOP) : 1)); for (const v of V) v.copy(run); home.set(0, 0, 0); m.down = null;
    }
    this.finds(dt, m, other, there, comes ? STEP.LANDS : STEP.AHEAD.length, comes ? STEP.LIFT : F.lock ? STEP.BACK : this.back(m), Math.min(Math.max(m.over ? STEP.OVER : STEP.LEG, off.length() /* one that is further out already comes home at its own pace */), left * STEP.BALL), face);
    if (F.lock && off.y < STEP.HOP / 2) { const x = off.x - _was.x, z = off.z - _was.z, k = Math.min(1, (STEP.BACK * dt) / (Math.hypot(x, z) || 1)); off.x = _was.x + x * k; off.z = _was.z + z * k; }      // up first: it is not dragged over the turf
  }
  /** m/s a limb comes back when there is no hurry */
  private back({ off }: Limb) { return Math.max(STEP.BACK, off.length() * STEP.HOMES); }
  /** A boot that carries him gets to its place: not dragged over the turf, but up, over and down. One that is still well above HOP, where its own steps never take it, has come over somebody: there may be room at its place and yet none on the way there.
   *  So it comes down to it only when nobody is `there` on that way, else it goes aside as high as it is, else it rises first, no more than it has to. False = none of that is free */
  private steps(dt: number, m: Limb, there: Bar[][] = []) {
    const { off, home } = m, x = home.x - off.x, z = home.z - off.z, far = Math.hypot(x, z), most = STEP.LIFT * dt; if (far < STEP.SHORT) { go(off, home, most); return true; }
    let hop = STEP.HOP; if (there.length && off.y > STEP.HOP * 1.5) {
      const y = off.y, free = (from: number, to: number) => { off.y = from; const bad = trouble(dt, m, _to.set(home.x, to, home.z), 0, _drift.set(0, 0, 0), there, STEP.STANDS, Infinity); off.y = y; return !bad; };
      if (free(y, STEP.HOP)) { go(off, _to, most); return true; }      // not all the way down yet: it would touch the turf while it still goes aside
      const rise = [0, ...FARS].find((up) => free(y + up, y + up)); if (rise === undefined) return false; hop = y + rise;
    }
    const up = clamp(hop - off.y, 0, most), side = Math.min(1, Math.sqrt(most * most - up * up) / far); off.x += x * side; off.y += up; off.z += z * side; return true;
  }
  /** m boot and shin get into him at most, from the moment that boot stands `beside` the spot it is meant for until its man has run on over it */
  private firm(m: Limb, beside: THREE.Vector3, there: Bar[][]) {
    const [A, B, K] = _spot, [hip, knee, ankle, toes] = m.P, [run, , boot] = m.V, [, shin, foot] = m.kind.thick, low = ankle.distanceTo(knee), t = m.down ? Math.min(0.1, m.down.length() / Math.max(1, boot.length())) : 0, then = there[STEP.AHEAD.filter((s) => s < t + 0.015).length - 1]; let deep = 0;
    const look = (to: THREE.Vector3, r: number) => { for (const h of then) { nearest(A, to, h, _w); deep = Math.max(deep, r + h.r - _w.length()); } };
    A.copy(ankle).add(beside); if (m.down) A.add(m.down); A.setY(STEP.ANKLE); look(B.subVectors(toes, ankle).add(A).setY(STEP.TOES), foot);
    look(K.copy(hip).addScaledVector(run, t).sub(A).setLength(low).add(A), shin);      // as it comes down his leg is nearly straight
    K.set(run.x, 0, run.z).multiplyScalar(STEP.LEAN); K.y = Math.sqrt(Math.max(0, low * low - K.lengthSq())); look(K.add(A), shin); return deep;
  }
  /** Another spot for a boot that cannot stand where it is meant to: the nearest one that is `firm`, ahead of him rather than behind, `face` = the way he looks. For one that `stands` already all of its leg has to be clear there, or the step
   *  would help nobody. Returns how deep in somebody it is even there, m */
  private beside(m: Limb, face: number, there: Bar[][], stands: boolean) {
    const c = Math.cos(face), s = Math.sin(face); let least = Infinity; for (const far of RINGS) for (const [out, on] of WAYS) {
      const x = out * m.kind.side * far, z = on * far; let deep = this.firm(m, _beside.set(x * c + z * s, 0, z * c - x * s), there); if (stands && deep < least) deep = Math.max(deep, deepest(m, _beside, there, STEP.STANDS));
      if (deep >= least) continue; least = deep; m.home.copy(_beside); if (!deep) return 0;
    }
    return least;
  }
  /** A leg in the air goes home at `back` m/s as far as he is not in its way, now and at the first `looks` moments ahead. Where he is it takes the shortest other way on which it does not touch him, no further than `most`; and when there is none
   *  the one with the least of it. `face` = the way he looks */
  private finds(dt: number, m: Limb, other: Limb, there: Bar[][], looks: number, back: number, most: number, face: number) {
    const { off, home } = m, from = _from.copy(off).add(_along).clampLength(0, most), best = _best.copy(from); let knee = m.knee, least = Infinity, all = there;
    /** is it free on that way? The best one so far is kept */
    const free = (to: THREE.Vector3, bent: number) => {
      to.y = Math.max(0, to.y); to.clampLength(0, most); const out = clamp(bent, 0, STEP.KNEE), bad = trouble(dt, m, to, out, _drift, all, looks, least); if (bad < least) { least = bad; best.copy(to); knee = out; } return !least;
    };
    const near = go(_mid.copy(from), home, back * dt); if (!(free(_to.copy(near), Math.max(0, m.knee - STEP.TURNS * dt * 0.5)) || free(_to.lerpVectors(from, near, 0.5), m.knee) || free(go(_to.copy(from), _m.copy(home).setY(from.y), back * dt) /* still up over him: aside first, then down */, m.knee) || free(_to.copy(from), m.knee))) {
      const c = Math.cos(face), s = Math.sin(face), own = STEP.AHEAD.slice(0, 2).map((t) => bars(joints(other, other.off, t).map((p) => p.clone()), other.kind).slice(1).map((h): Bar => ({ ...h, r: h.r * STEP.BRUSH })));
      all = there.map((l, i) => (own[i] ? [...l, ...own[i]] : l)); least = trouble(dt, m, best, knee, _drift, all, looks, Infinity);      // nor through his own other leg
      const round = (mid: THREE.Vector3, bent: number, far: number) => OVER.some(([side, up, on, out]) => { const x = side * m.kind.side * far, z = on * far; return free(_to.set(mid.x + x * c + z * s, mid.y + up * far, mid.z + z * c - x * s), bent + out * far * 2); });
      if (!FARS.some((far) => round(from, m.knee, far))) for (const far of FINER) if (round(_mid.copy(best), knee, far)) break;
    }
    go(off, best.copy(joints(m, best, 0, STEP.FOLD, knee)[2]).sub(m.P[2]), STEP.LIFT * dt); m.knee += clamp(knee - m.knee, -STEP.TURNS * dt, STEP.TURNS * dt);
  }
  /** An arm on the turf goes home as far as none of `boots` is there. Where one is it gets out of there, along the turf */
  private gives(dt: number, m: Limb, boots: Bar[]) {
    const [near, half, from] = _try, there = [boots]; from.copy(m.off).clampLength(0, STEP.ARM); go(near.copy(from), m.home, STEP.BACK * dt); half.lerpVectors(from, near, 0.5);
    let deep = 0; const to = [near, half, from].find((o) => (deep = deepest(m, o, there, 1)) <= STEP.GIVES) ?? from, best = _best.copy(to); for (let i = 0, least = deep; least > STEP.GIVES && i < STEP.LOOKS && flat(_m.copy(_n)); i++) {
      to.addScaledVector(_m, deep / (Math.max(0.4, _m.dot(_n)) * lever)).clampLength(0, STEP.ARM); to.y = Math.max(0, to.y); deep = deepest(m, to, there, 1); if (deep < least) { least = deep; best.copy(to); }
    }
    go(m.off, best.copy(joints(m, best, 0)[2]).sub(m.P[2]), STEP.YIELD * dt);
  }

  /** the joints of a limb in this picture */
  private where(a: Body, k: Kind, o = points()) { k.at.forEach((n, i) => { const [x, y, z] = i === 3 ? k.end : [0, 0, 0]; this.at(a, a.view.rig.idx[n], o[i], x, y, z); }); return o; }
  private poses(a: Body, m: Limb) { this.where(a, m.kind, m.P); if (m.kind.boot) this.at(a, a.view.rig.idx[m.kind.at[2]], m.axis, 1, 0, 0).sub(m.P[2]).normalize(); }
  /** where his pose has these limbs, and how fast they go. In the first picture that is as fast as he runs, and a boot that carries him stands */
  private read(a: Body, kinds: Kind[], dt: number) {
    let o = this.own.get(a); if (!o) this.own.set(a, (o = { limbs: kinds.map((kind) => ({ kind, P: points(), V: points(), axis: new THREE.Vector3(1, 0, 0), off: new THREE.Vector3(), knee: 0, home: new THREE.Vector3(), down: null, over: false, stood: false })), now: false, known: false })); o.now = true; const { limbs, known } = o;
    limbs.forEach((m, i) => { const stands = kinds === LEGS && a.ft[i].lock; m.V.forEach((v, j) => v.copy(m.P[j])); this.poses(a, m); m.V.forEach((v, j) => { if (known) v.subVectors(m.P[j], v).divideScalar(dt); else v.set(a.vx, 0, a.vz).multiplyScalar(stands ? Math.max(0, 1 - j / 2) : 1); }); }); return o;
  }
  /** a way on the pitch, seen from his body */
  private seen(a: Body, v: THREE.Vector3, o: THREE.Vector3) { const { rotation: { y }, scale } = a.view.root, c = Math.cos(y), s = Math.sin(y); return o.set((v.x * c - v.z * s) / scale.x, v.y / scale.y, (v.x * s + v.z * c) / scale.z); }
  /** The limb as far beside its pose as it is by now, see `joints`: where it does not get to, `off` is as far as it has come. Hand and boot keep the way they are held, but for the toes he lifts */
  private lay(a: Body, m: Limb) {
    if (none(m)) return; const R = a.view.rig, [i, j, e] = m.kind.at.map((n) => R.idx[n]), [, K, E] = joints(m, m.off, 0, STEP.SHUT); m.off.subVectors(E, m.P[2]); this.seen(a, _w.subVectors(K, m.P[1]), _w).add(R.wp[j]); this.seen(a, m.off, _n).add(R.wp[e]);
    _q.copy(R.wq[e]); if (raised) _q.multiply(_r.setFromAxisAngle(m.kind.hinge, -raised)); R.reach(i, j, e, _n, m.kind.hinge); R.bendTo(i, j, e, _w); if (R.wp[j].y < 0.045) R.swivel(i, j, e, 0.045); /* no elbow goes into the turf */ R.wq[e].copy(_q); R.local(e); R.fk(e);
  }
}
