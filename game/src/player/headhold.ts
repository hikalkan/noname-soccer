import * as THREE from 'three';
import { damp, DEG, hypot, lerp, smooth } from '../core/math.ts';
import type { Rig } from './pose.ts';

/**
 * Hands that lie on his own head. The clips only bring them near it: how his neck hangs, where he looks and how thick his hair is are different in every picture and for every man. So the palm belongs
 * to a spot on his skull and not to his shoulders: it comes down on it from outside, goes with it wherever his head goes, and lifts off before his arm sinks.
 */
interface Spot {
  /** degrees from his nose round to the ear on that side, and up from there */ side: number; up: number;
  /** which way the fingers point there: 0 = to the crown, 90 = on round his head, below 0 = back to the middle of his face */ way: number;
  /** a head is no ball: slopes by which the palm is tipped there, towards the back of his head and towards the crown */ back: number; high: number;
  /** m from the middle of his skull to his skin, for a flat hand */ out: number;
}
interface Touch { /** seconds into the clip between which it lies there, or is on its way */ from: number; to: number; at: Spot; /** the right hand alone, or the left one in the mirror, and it wipes from the one to the other */ end?: Spot }
/** over the temples, the fingers back over his hair */
const TEMPLE: Spot = { side: 88, up: 28, way: 55, back: 0.3, high: -0.3, out: 0.088 };
/** and without hair there: nothing holds his palm off his ears, so it is tipped until the ball of his thumb goes over their rim */
const BARE: Spot = { side: 86, up: 27, way: 56, back: 0.2, high: -0.25, out: 0.092 };
/** across the brow */
const BROW: Spot = { side: 12, up: 28, way: -40, back: 0, high: -0.05, out: 0.1155 }, EDGE: Spot = { side: 44, up: 35, way: -30, back: 0.3, high: 0, out: 0.1125 };
const TOUCHES: Record<string, Touch> = { handshead: { from: 0.14, to: Infinity, at: TEMPLE }, g_head: { from: 0.1, to: 1.16, at: TEMPLE }, g_wipe: { from: 0.12, to: 1.02, at: BROW, end: EDGE } };
/**
 * m of hair under his palm there: over the temples, above the middle of his brow and at its edge. A hollow palm does not touch it itself: over a temple with short hair the ball of his thumb comes down on the rim of his ear, on thick
 * hair the ends of his curled fingers get there first. So these numbers are not simply how thick the hair is, they belong to the hand in art/body.py as well: after a change there run tools/griefhands.ts, and tools/handfit.ts for each hair by itself
 */
const HAIR: Record<string, readonly [number, number, number]> = {
  crop: [0.0105, 0.0115, 0.009], quiff: [0.0105, 0.029, 0.019], side: [0.0095, 0.023, 0.008], afro: [0.036, 0.012, 0.022], curlytop: [0.017, 0.0175, 0.0145], mohawk: [0, 0.0178, 0.013], bun: [0.009, 0.012, 0.0075], long: [0.014, 0.015, 0.011],
}, BALD = [0, 0.0054, 0] as const, /** and how much more on his right, where it is combed over: at the temple, at the edge of his brow */ PARTED: Record<string, readonly [number, number]> = { side: [0.007, 0.009] }, EVEN = [0, 0] as const;
/**
 * m a padded glove goes nearer than HAIR says, as its thick fingers bridge a hollow that bare ones reach into: over the temples, all along his brow, and only half-way along it. The last is for hair in which its fingers are deep enough
 * already where the wipe begins or ends. HALF = seconds into the wipe between which that comes and goes again, a little early since the hand follows its spot (ROUND.SOON)
 */
const PADDED: Record<string, readonly [number, number, number]> = {
  crop: [0.001, 0.002, 0], quiff: [0.0015, 0.0012, 0], side: [0.0012, 0.0014, 0], afro: [0, 0.0008, 0.0008], mohawk: [0, 0, 0.0022], bun: [0.0018, 0, 0.0012], long: [0, 0.0015, 0],
}, /** the same for a bare hand: a quiff falls away under it half-way along his brow, while at the edge its fingers are soon too deep in it. Not taken off HAIR, which gloves and the way round his head (clear) go by too */ UNPADDED: Record<string, readonly [number, number, number]> = { quiff: [0, 0.00055, 0.00105] }, AS_IS = [0, 0, 0] as const, HALF = { FROM: 0.4, THERE: 0.52, LEAVES: 0.62, TO: 0.82 };
/** from the joint of his head to the middle of his skull, m, and how far his brow stands out half-way to its edge */
const SKULL = new THREE.Vector3(0, 0.115, -0.01), ARCH = 0.003;
/** the middle of his palm, m from the wrist: along the hand, out of it, and out of a padded glove */
const PALM = { ALONG: 0.055, OUT: 0.02, GLOVE: 0.025 };
/** how soon it is there and gone again, 1/s; m it is still off his head when the arm has found its place, the share of the way after which only that is left, and the share after which it lies on him: the last of the way takes for ever, a hand must not hover that long */
const COMES = 12, GOES = 12, OFF = 0.07, FOUND = 0.8, DOWN = 0.94;
/** from one spot to another one it goes round his head: how quickly, 1/s, and as long as it is that many degrees away, so far off his hair, m */
const ROUND = { SOON: 14, NEAR: 8, FAR: 40, OFF: 0.05 };
/** m: out of the way of his head no wrist goes lower than this, or than it has been already */
const TURF = 0.06;
/** radians a forearm turns at most; his elbow goes where the fingers come from, and so much of it in front of his chest and out to the side */
const TURN = 80 * DEG, ELBOW = new THREE.Vector3(0.6, 0, 0.6);
/** what a hand on its way goes round: half as wide, high and long as his bare head, and a hand thick, m; further down there is his chin. And where in his hand that is looked at, m from the wrist along the fingers, out of his palm and towards the thumb */
const HEAD = new THREE.Vector3(0.112, 0.148, 0.152), CHIN = 0.21, HAND = [[0, 0, 0], [0.085, 0.015, 0.055], [0.09, 0.01, -0.03], [0.155, 0.04, 0.03], [0.15, 0.04, -0.02]] as const;

const SIDE = ['L', 'R'], SD = [1, -1], H = Math.SQRT1_2, v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), quat = () => new THREE.Quaternion(), NONE = quat();
const _w = v3(), _f = v3(), _n = v3(), _c = v3(), _e = v3(), _l = v3(), _wrist = v3(), _elbow = v3(), _aim = v3(), _r = v3(), _m = new THREE.Matrix4(), _q = quat(), upper = quat(), fore = quat(), hand = quat(), about = [quat(), quat()], turned = quat(), goal = { ...TEMPLE }, KEYS = Object.keys(TEMPLE) as (keyof Spot)[];
const basis = (f: THREE.Vector3, n: THREE.Vector3, o: THREE.Matrix4) => o.makeBasis(f, n, _c.crossVectors(f, n));
/** the skeleton is built with arms and fingers down and outwards and the palms looking at the thighs */
const FINGERS = SD.map((m) => v3(m * H, -H, 0)), BUILT = SD.map((m, s) => basis(FINGERS[s], v3(-m * H, -H, 0), new THREE.Matrix4()).transpose());
/** the turn that lays a bone of arm `s` along `f`, its inner side towards `n` */
const along = (o: THREE.Quaternion, f: THREE.Vector3, n: THREE.Vector3, s: number) => o.setFromRotationMatrix(basis(f, n, _m).multiply(BUILT[s]));
/** `upper` and `fore` of arm `s` for an elbow at `e` and a wrist at `w`, both seen from his shoulder */
function arm(e: THREE.Vector3, w: THREE.Vector3, s: number) {
  _f.subVectors(w, e).normalize(); _e.copy(e).normalize(); _n.crossVectors(_e, _f); if (_n.lengthSq() < 1e-8) _n.set(_e.y, -_e.x, 0); _n.normalize().multiplyScalar(SD[s]); along(upper, _e, _n, s); along(fore, _f, _n, s);
}
/** the elbow `e` of an arm whose wrist gets as near to `w` as it can, on the side to which `e` points; l1, l2 = its two halves */
function bend(e: THREE.Vector3, w: THREE.Vector3, l1: number, l2: number) {
  const l = Math.min(w.length(), (l1 + l2) * 0.99), x = (l1 * l1 - l2 * l2 + l * l) / (2 * l); w.setLength(l); _l.copy(w).divideScalar(l); e.addScaledVector(_l, -e.dot(_l)).normalize().multiplyScalar(Math.sqrt(Math.max(0, l1 * l1 - x * x))).addScaledVector(_l, x);
}

export class Headhold {
  private begun = false;
  /** each hand: how far it is there, 0..1, how fast that changes, 1/s, its spot with the hair on it, and how far it is off on its way to another one, 0..1 */
  private hands = SD.map(() => ({ w: 0, v: 0, at: { ...TEMPLE }, hop: 0 }));
  /** 0..1: how much a hand that has nothing to do at his head is kept out of it */ private care = 0;
  /** once per picture, when all the rest of him is where it belongs: `t` seconds into `clip`. `spare` = his arms fly or drop where they like while he turns his head: a hand that would go through it goes round it */
  step(rig: Rig, clip: string, t: number, dt: number, hair: string | null, glove: boolean, spare = false) {
    this.care = this.begun ? damp(this.care, spare ? 1 : 0, COMES, dt) : spare ? 1 : 0;
    const left = clip.endsWith('_M'), T = TOUCHES[left ? clip.slice(0, -2) : clip], first = !this.begun, room = (hair && HAIR[hair]) || BALD, [temple, brow, edge] = room, parted = (hair && PARTED[hair]) || EVEN, u = T?.end ? smooth(T.from, T.to, t) : 0; this.begun = true;
    const [beside, across, midway] = (hair && (glove ? PADDED : UNPADDED)[hair]) || AS_IS, nearer = T?.end ? across + midway * (smooth(HALF.FROM, HALF.THERE, t) - smooth(HALF.LEAVES, HALF.TO, t)) : beside;
    this.hands.forEach((o, s) => {
      if (T) { const { end } = T, at = T.at === TEMPLE && !temple ? BARE : T.at, [over, aside] = s ? parted : EVEN; for (const n of KEYS) goal[n] = lerp(at[n], (end ?? at)[n], u); goal.out += (end ? lerp(brow, edge + aside, u) + 4 * ARCH * u * (1 - u) : temple + over) - nearer; }
      const on = !!T && t < T.to && (t >= T.from || o.w > 0.3 /* it is on his head already */) && (!T.end || s === (left ? 0 : 1)), to = on ? 1 : 0;
      if (first && on) { const x = COMES * (t - T.from), e = Math.exp(-x); o.w = 1 - (1 + x) * e; o.v = COMES * x * e; Object.assign(o.at, goal); }      // the picture begins in the middle of it
      else { const om = on ? COMES : GOES, x = o.w - to, c = o.v + om * x, e = Math.exp(-om * dt); o.v = (o.v - om * c * dt) * e; o.w = to + (x + c * dt) * e; }
      if (o.w < 0.002) { o.hop = 0; if (on) Object.assign(o.at, goal); if (this.care > 0.01 && this.clear(rig, s, room, _l)) this.lay(rig, s, o.at, 0, 0, room, glove, 0, this.care); return; }
      if (on) { const k = 1 - Math.exp(-ROUND.SOON * dt); o.hop = damp(o.hop, smooth(ROUND.NEAR, ROUND.FAR, hypot(goal.side - o.at.side, goal.up - o.at.up)), 2 * ROUND.SOON, dt); for (const n of KEYS) o.at[n] += (goal[n] - o.at[n]) * k; }
      this.lay(rig, s, o.at, OFF * (1 - smooth(0.3, DOWN, o.w)) + ROUND.OFF * o.hop, o.hop, room, glove, smooth(0, FOUND, o.w));
    });
  }
  /** palm `s` over its spot, `off` m from it, `k` = 0..1 of the way from where the pose has it: straight there, and his elbow comes along. `room` = the hair all around, `most` = how much of the way round his head it goes */
  private lay(rig: Rig, s: number, { side, up, way, back, high, out }: Spot, off: number, hop: number, room: readonly number[], glove: boolean, k: number, most = 1) {
    const m = SD[s], { idx: I, list: L, wq: Q, wp: P } = rig, a = I['arm' + SIDE[s]], b = I['fore' + SIDE[s]], c = I['hand' + SIDE[s]], head = Q[I.head], l1 = L[b].position.length(), l2 = L[c].position.length();
    // what the pose has turned both halves of his arm about themselves
    arm(_elbow.subVectors(P[b], P[a]), _wrist.subVectors(P[c], P[a]), s); about[0].copy(upper).invert().multiply(Q[a]); about[1].copy(fore).invert().multiply(Q[b]);
    // the spot, which way his palm looks there and which way his fingers point
    const sa = Math.sin(side * DEG), ca = Math.cos(side * DEG), su = Math.sin(up * DEG), cu = Math.cos(up * DEG), sw = Math.sin(way * DEG), cw = Math.cos(way * DEG);
    _w.set(m * sa * cu, su, ca * cu).multiplyScalar(out + off).add(SKULL).multiply(rig.bones.by.head.scale).applyQuaternion(head).add(P[I.head]);
    _n.set(-m * (sa * cu + ca * back - sa * su * high), -su - cu * high, sa * back + ca * su * high - ca * cu).normalize().applyQuaternion(head);
    _f.set(m * (ca * sw - sa * su * cw), cu * cw, -sa * sw - ca * su * cw).applyQuaternion(head); _f.addScaledVector(_n, -_f.dot(_n)).normalize();
    along(hand, _f, _n, s); _w.addScaledVector(_f, -PALM.ALONG).addScaledVector(_n, glove ? -PALM.GLOVE : -PALM.OUT).sub(P[a]);
    // the elbow is where the hand comes from, as far as it can be in front of him, and his forearm takes over what the hand is turned about it
    _aim.set(m * ELBOW.x, ELBOW.y, ELBOW.z).applyQuaternion(Q[I.chest]).sub(_f); bend(_aim, _w, l1, l2); arm(_aim, _w, s);
    _q.copy(fore).invert().multiply(hand); const t = 2 * Math.atan2(_l.set(_q.x, _q.y, _q.z).dot(FINGERS[s]), _q.w), turn = Math.atan2(Math.sin(t), Math.cos(t)); turned.setFromAxisAngle(FINGERS[s], Math.min(TURN, Math.max(-TURN, turn))); L[c].quaternion.slerp(_q.copy(fore).multiply(turned).invert().multiply(hand), k);
    // on the way there, or to another spot, round his head and not through it
    const free = most * Math.max(hop, 1 - smooth(0.95, 1, k)); _wrist.lerp(_w, k); _elbow.lerp(_aim, k); about[0].slerp(NONE, k); about[1].slerp(turned, k); const floor = Math.min(_wrist.y, TURF - P[a].y);
    for (let i = 0; i < 6; i++) {
      bend(_elbow, _wrist, l1, l2); arm(_elbow, _wrist, s); upper.multiply(about[0]); fore.multiply(about[1]);
      L[a].quaternion.copy(Q[rig.par[a]]).invert().multiply(upper); L[b].quaternion.copy(upper).invert().multiply(fore); rig.fk(a); if (!free || !this.clear(rig, s, room, _l)) return; _wrist.addScaledVector(_l, free); _wrist.y = Math.max(_wrist.y, floor);
    }
  }
  /** Is any of hand `s` where his head is, with so much hair on it? `o` = the way out: straight away from his head for the whole hand, as far as the deepest point of it needs, m */
  private clear(rig: Rig, s: number, [temple, brow]: readonly number[], o: THREE.Vector3) {
    const { idx: I, wq: Q, wp: P } = rig, c = I['hand' + SIDE[s]], head = Q[I.head]; let deep = 0; _q.copy(head).invert(); o.set(0, 0, 0);
    for (const [far, out, thumb] of HAND) { _c.set(SD[s] * H * (far - out), -H * (far + out), thumb).applyQuaternion(Q[c]).add(P[c]).sub(P[I.head]).applyQuaternion(_q).sub(SKULL); o.add(_c); _r.set(HEAD.x + temple, _c.y < 0 ? CHIN : HEAD.y + Math.max(temple, brow), HEAD.z + brow); const l = _c.length() || 1e-6; deep = Math.max(deep, l / _n.copy(_c).divide(_r).length() - l); }
    o.applyQuaternion(head).setLength(deep); return deep > 0;
  }
}
