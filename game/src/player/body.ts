import * as THREE from 'three';
import { clamp, clamp01, damp, DEG, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import { F as PITCH } from '../game/field.ts';
import { BIG, duty, hipMean, hipWave, stride } from '../game/gait.ts';
import { armOut } from '../game/shoulder.ts';
import type { Part, Rub } from '../game/types.ts';
import { Apart, ROOM as STEP_ROOM } from './apart.ts';
import { BRACE, flat, pressing } from './brace.ts';
import { CLIPS, locomotion, sampleClip, type Clip } from './clips.ts';
import { CATCH, cradle, PALM } from './cradle.ts';
import { lean } from './lean.ts';
import { Legroom } from './legroom.ts';
import { ONBALL, OnBall } from './onball.ts';
import { CH, NCH, newPose, Rig, type Pose } from './pose.ts';
import { Sway, SWAY } from './sway.ts';
import { alight, clearOf, due, heelUp, landing, onToes, peel, TREAD } from './tread.ts';
import type { PlayerView } from './view.ts';

/** what the simulation wants to see of a body this frame, world units */
export interface Cue {
  x: number; z: number; f: number; vx: number; vz: number; /** how much he wants to move, 0..1 */ wish: number;
  clip: string; t: number;
  /** ball at his feet; `ph` = the simulation's own step counter, touches happen on it */ own: boolean; ph: number; /** and it rolls on its own, out of his reach, while he wants it back: whichever foot gets to it first has it */ wants: boolean; /** where this picture has it: his boots go by that, his eyes (`look`) may still be on their way to it */ ball: THREE.Vector3;
  /** 0 relaxed, 1 knees bent and on his toes */ guard: number; /** a keeper who may be shot at from close by, 0..1: see TIGHT */ tight: number; keeper: boolean; /** a keeper who waits for a penalty: both boots stand, his weight goes from one to the other, and to a side he takes one step after the other */ line: boolean; look: THREE.Vector3; /** 0..1: his eyes stay on `look` whatever the clip does with his head, and even when he flies or lies */ gaze: number; /** his neck goes after `nose` all by itself, the clip has no say in it: how quickly, 1/s. 0 = as it is drawn */ track: number; /** something quick: his head is on its way to where it will be, his eyes are on it */ nose: THREE.Vector3;
  /** where foot, chest, forehead or hands meet the ball, and in how many seconds (negative = since then) */
  hit: { part: 'L' | 'R' | 'head' | 'hands' | 'chest'; x: number; y: number; z: number; dt: number; /** direction the ball leaves */ dx: number; dz: number; /** he keeps it */ keep?: boolean; /** and brings it in: seconds his hands stay on it wherever it goes */ bring?: number; heel?: boolean; /** meets it with the thigh, the foot hangs below */ thigh?: boolean; /** one hand only */ one?: 0 | 1; /** he flies and does not get there: that one goes for it at the full length of its arm, see LONG */ long?: boolean; /** size of the swing, 1 = as drawn */ force?: number; /** how fast the ball has left, 0 = not yet or not at all */ pace?: number; /** which part of the boot it is meant for */ boot?: Part; /** how little balance he had for it, 0..1: that shows afterwards */ forced?: number; /** a header he cannot get round to: from where it comes, radians to his own left, 0 = in front of his forehead */ ear?: number } | null;
  /** he takes the ball round before he strikes it: quick little steps on the standing foot. In a movement of its own, a throw-in: planted feet swivel with him */ turn: boolean;
  /** a rival at his side and the last blow he felt, straight from the simulation */ rub: Rub | null; /** shoulder against shoulder: the near half of the other man as balls, world units, `w` = radius */ foe: THREE.Vector4[] | null;
  /** a keeper's little jump while the ball is being struck: seconds since it began, -1 = none */ hop: number; /** how high this jump goes, 1 = as drawn */ rise: number; /** a dive he was called into too late, or a gesture he had no hands for yet: seconds he is behind in it */ behind: number; /** a dive that does not get there: from the first moment on his legs keep out of the turf by themselves */ vain: boolean; /** the match has ended his fall before he was up, he takes his time over the rest of it: see EASES */ slow: boolean;
  /** where the standing foot belongs while the other one strikes */ plant: { x: number; z: number; yaw: number } | null;
  /** 0..1: how firmly his palms close on a ball he holds between them, see PALM */ grip: number; /** where that ball is, world units: both palms go there and stay on it, `pull` = 0..1 of the way from where he would have them */ held: THREE.Vector3 | null; pull: number; /** a keeper has picked it up: how far it has come from the turf to his chest, 0..1 */ lift: number;
  /** a ball that has come off him and is on its way down in front of him: his legs keep out of its way */ drops: THREE.Vector3 | null;}
/** skull, jaw, nose and throat, seen from the joint of his head: up, ahead, radius */
const FACE = [[0.12, 0, 0.1], [0.035, 0.035, 0.055], [0.074, 0.108, 0.012], [-0.045, -0.01, 0.055]] as const;
export const newCue = (): Cue => ({ x: 0, z: 0, f: 0, vx: 0, vz: 0, wish: 0, clip: '', t: 0, own: false, ph: 0, wants: false, ball: new THREE.Vector3(), guard: 0, tight: 0, keeper: false, line: false, look: new THREE.Vector3(), gaze: 0, track: 0, nose: new THREE.Vector3(), hit: null, turn: false, rub: null, foe: null, hop: -1, rise: 1, behind: 0, vain: false, slow: false, plant: null, grip: 0, held: null, pull: 0, lift: 0, drops: null });

interface Foot { lock: boolean; /** his leg is too short for all of this boot: he stands on its toes, and its heel is up for nothing else */ tips: boolean; lx: number; lz: number; lyaw: number; x: number; y: number; z: number; yaw: number; pit: number; ox: number; oy: number; oz: number; oyaw: number; opit: number; rel: number; step: number; sT: number; sx: number; sy: number; sz: number; syaw: number; early: boolean; /** what is left of the flat foot after it left the turf */ flat: number; fyaw: number; fpit: number; mode: string; /** how far it moved in the last frame */ wx: number; wz: number; /** seconds to the strike when this movement began */ left: number; /** where the last picture showed it */ hx: number; hy: number; hz: number; /** and how fast it went there, m/s */ ux: number; uy: number; uz: number; /** in a clip with a ball that rides along: how fast it left the turf or came down when that began */ vy: number; /** on the run: where it would swing without a ball in its way, how fast, and the spot it comes down on once it has one */ px: number; pz: number; vx: number; vz: number; aim: boolean; tx: number; tz: number; /** how near to its place on the turf the drawn boot has come: along the turf and above it, m, and radians. 9 = it is not down */ off: number; high: number; tilt: number; /** on the run: it was down in the last picture already, and flat */ level: boolean; /** m of air there has to be under it while it swings */ up: number; /** it has been up for a ball and is not down yet */ aloft: boolean; /** 0..1: how far it has let that ball go, his leg does not get round to it any more */ gone: number; /** the point of its step at which it has begun to swing before its time, 1 = it has not */ begun: number; /** in this swing it goes after a ball that comes back to him over open grass */ after: boolean }
const newFoot = (): Foot => ({ lock: false, tips: false, lx: 0, lz: 0, lyaw: 0, x: 0, y: 0.09, z: 0, yaw: 0, pit: 0, ox: 0, oy: 0, oz: 0, oyaw: 0, opit: 0, rel: 1, step: -1, sT: 0.24, sx: 0, sy: 0, sz: 0, syaw: 0, early: false, flat: 0, fyaw: 0, fpit: 0, mode: '', wx: 0, wz: 0, left: 0, hx: 0, hy: 0, hz: 0, ux: 0, uy: 0, uz: 0, vy: 0, px: 0, pz: 0, vx: 0, vz: 0, aim: false, tx: 0, tz: 0, off: 9, high: 9, tilt: 9, level: false, up: 0, aloft: false, gone: 0, begun: 1, after: false });

/** radians per second; while he runs arms and trunk use less of it, the legs nearly all: slower ones do not get down in time at a sprint, and the boot slides */
const TOP: Record<string, number> = { arm: 22, fore: 30, hand: 34, thigh: 21, shin: 38, foot: 38, toe: 24 }, RUN = 0.64, STRIDE = 0.85, /** the leg that strikes, in the last moment before the ball: a big swing must not come late */ WHIP = 1.5, /** and an arm that would otherwise be late for a ball he catches, or beats away on his feet, by reflex: at most */ HASTE = 1.3;
const WING = { /** degrees from his side at which an arm has done all it can for his balance on the run; how soon it is back at work with the ball at his feet, 1/s */ FREE: 58, SINKS: 8,
  /** With the ball it is what is seen that counts, his shoulders and his own way of carrying his arms included: the outer one of a turn holds his balance, the inner one stays with him, and when he pulls up straight on both of them do */ OUTER: 55, INNER: 43, /** share of his whole lean from which on he has an outer one, and at which it has all the room there is; how softly an arm comes to its end, degrees */ LEANS: [0.1, 0.45], SOFT: 3 };
/** as far out as an arm gets that is asked for `x` degrees and has room for `top` */
const spread = (x: number, top: number) => x - WING.SOFT * Math.log(1 + Math.exp((x - top) / WING.SOFT));
/** a man who turns back sets his hips and his feet for where he will be going in so many seconds, not for the way he comes from */
const AHEAD = 0.07, /** how fast his hips come up or go down over the standing leg, m/s */ RISE = 1.4, /** and how fast he drops when the standing leg lands far ahead of him, m/s */ DROP = 2.6, /** both together on the run, and how deep he sits down into a hard push, m */ BOBS = 1.3, SITS = 0.09, /** his hips have weight: when he begins to run backwards or turns back they gather pace first. How soon they are round, 1/s */ HIPS = 18, /** how fast the heel of the boot he gets up on sinks to the turf, rad/s */ ROLL = 3;
/** Up from the turf and off at once, he does not stand up in between: his legs step as they do at that pace, m/s, until he is as fast himself. And so much deeper are his hips then, m */
const UP_AND_OFF = 2, CROUCH = 0.1;
/** Nobody waits for a man whose fall a restart has ended: his hips come up no faster than that, m/s, and a leg that finds the turf too low takes them down no faster either. Whoever has just caught himself comes up like that too */
const EASES = 1.15, /** and on his legs they gather that pace first: hips that still go down do not bounce up again from one picture to the next, m/s2 */ BOUNCE = 40;
/** what throws a man off his balance or on the turf, and s after it in which it is still to be seen in him */
const KNOCKED = /^(slide|fall|tumble|rise|pain|barge|stumble|trip)/, SHAKEN = 0.5;
/** Thrown on his side: until his hand is down his hips do not hop when his legs give way, and they gather pace before they drop. m/s up and down at most, m/s2 */
const THROWN = { UP: 0.3, DOWN: 3.5, PULL: 40 };
/** a forearm beside another man: how thick it is, from how far away it gives way and how near to his own spine that takes his wrist, m, and where it is looked at: 0 = elbow, 1 = wrist, beyond it his fingers */
const FOREARM = { THICK: 0.04, NEAR: 0.2, OWN: 0.18, AT: [0.5, 1, 1.35, 1.7] };
/** A keeper picks a ball up off the turf: how soon he is in that movement, his hips are where it takes them, and he is up again when he throws it out of his knees, all 1/s;
 *  m from between his shoulders to the ball he gets hold of, how far it goes round his knees on its way up to his chest, and how far from its place a boot stands until it takes a step */
const PICK = 'gk_pick', PICKS = { IN: 26, FOLLOW: 45, UP: 13, FAR: 0.56, ROUND: 0.1, STEP: 0.08 };
/** the clips of a keeper who stays on his feet and does not get there */
const LATE = 'gk_late', /** his trunk and arms then: share of TOP, how much they may quicken in a step of the simulation, rad/s, and how soon they are where they belong, 1/s */ EASY = { TOP: 0.75, PUSH: 6, SPRING: 70 }, /** from the middle of the ball to the bones of an arm it misses, m */ CLEAR = 0.23;
/** A ball over his head from close up. With EASY seconds from the first move to the ball his hands go up as they are drawn, with SHORT it is a pure reflex: they go straight to it from the first moment on */
const REFLEX = { EASY: 0.17, SHORT: 0.12 }, /** m of air between his face and a ball his gloves are behind */ ROOM = 0.04, /** wrist, thumb and finger tips of the left one, seen from the ball, and how thick it is */ GLOVE = { AT: [[0.12, -0.11, -0.07], [0.08, -0.05, -0.13], [0.09, 0.04, -0.05]], THICK: 0.05 }, /** how fast he takes a ball with him that he has, m/s */ CARRY = 4, /** A ball out of the air, seen from the bones it lands on, m: how thick chest and thigh are in front of them, how long thigh and shin are, how far his trunk goes to meet it, and how far beside the middle of his chest it is on the shirt still.
 *  As far round as his shoulders go to it, as far out as he turns a boot whose inside is to face it, as far as his knee falls out to the side for that, how much an ankle gives, and how far a thigh comes up from where it hangs, radians. And no nearer than that does an ankle get to the hip, m */
  CATCHES = { SHIRT: 0.14, THIGH: 0.115, UPPER: 0.43, LOWER: 0.427, LEAN: 0.24, WIDE: 0.1, SQUARE: 1.1, OPEN: 1.25, KNEE: 0.95, ANKLE: 0.55, LIFT: 1.95, FOLD: 0.3 },
/** a ball in front of his chest, and the one he holds there, seen from the middle of his shoulders */ READY = new THREE.Vector3(0, -0.05, 0.33), LAP = new THREE.Vector3(0, -0.17, 0.26), /** one he has comes along with him: m from there where his arms begin to give, and how much more there is. A straight arm would have to snap out of the stretch */ NEAR = { FROM: 0.42, MORE: 0.13 };
/** The one arm that goes after a ball he does not get: the share of its length it is stretched to; how far beside the line of his spine that wrist stays at least, so that the arm goes past his head and not across his face, m, and how far it points
 *  ahead of him at least, as a share of the way. His trunk goes along until the ball is FAR m from the middle of his shoulders: further than for one he gets, that arm needs the room.
 *  It does not fold when the ball is through: he HOLDS the stretch for so many seconds, then the arm LETS go of it bit by bit, until then, and comes down as it is drawn */
const LONG = { ARM: 0.98, BESIDE: 0.17, AHEAD: 0.12, FAR: 0.70, HOLDS: 0.08, LETS: 0.26 };
/** A low ball his shoulders have all but flown past has that arm reach straight out in front of him, right where the forearm that balances him points as well. Then that one sinks from its elbow and hangs in front of his chest, ready for the turf.
 *  NEAR = how much the two point the same way, as a cosine, from which on it does so, and at which it does all of it; DOWN = how far it sinks, as a share of its length. TURNED = degrees its upper arm is turned in (arT in clips.ts) from which on,
 *  and with all of it: only below an elbow that is up like that there is room for it, along the turf there is none. Both of them first for any other flight, then for one over his head (LOFTY): up there is room sooner, and the arm that reaches gets there within three pictures, so this one begins earlier and follows it SOON, 1/s, without a jump. ABOVE = one that points that much less down than the arm that reaches is left alone, it would have to sink past it */
const HANGS = { NEAR: [[Math.cos(40 * DEG), Math.cos(20 * DEG)], [Math.cos(60 * DEG), Math.cos(25 * DEG)]], DOWN: 0.9, TURNED: [[-50, -90], [-30, -38]], ABOVE: -0.3, SOON: 21 } as const;
/** the vain flights in which it is the upper glove that reaches */
const LOFTY = /^gk_topn(_M)?$/;
/** No two of those flights are quite the same: how high the ball is says how far the arm that balances him is up and out and how far its elbow is bent, and how far his upper knee is drawn up, degrees more or less.
 *  It is not left to chance, so a replay and every screen show the same. `FADES` = s of the clip after the ball in which that goes again: he lands as it is drawn */
const VARIES = { ARM: 8, OUT: 4, ELBOW: -5, THIGH: 7, KNEE: -6, FADES: 0.16 };
/** A middle ball that is still in front of him when it is there has the long arm reach straight ahead, and the other one, drawn in front of him too, would lie beside it. He sees that from his leap on: that arm goes out to his side instead, its elbow
 *  behind him, and comes round into the brace like any other. AHEAD = the share of the way from his shoulders to the ball that leads ahead, from which on it does so and at which it does all of it; COMES, GOES = seconds into the clip; TURNED = only an arm that is drawn turned in like that (arT in clips.ts) is led out, another one goes its own way; SOON = how
 *  quickly it follows when that share changes on the way, 1/s. ARM = that arm at the ball, degrees, and how fast it goes on, degrees a second: it pulls back and gets longer all the time, it does not hang there */
const SPREADS = { CLIP: /^gk_midn(_M)?$/, AHEAD: [0.52, 0.68], COMES: [0.14, 0.4], GOES: [0.56, 0.76], TURNED: [-33, -37], SOON: 14, ARM: [['arF', -8, -115], ['arA', 41, 0], ['arT', -30, 0], ['foF', 40, -25], ['foT', -12, 0]] } as const;
/** m his hip and his shoulder are thicker, in shorts and shirt, than the balls they are measured with: lying on his side after such a flight he lies on top of the turf, not in it */
const PADDED = 0.03;
/** And the legs of those shorts are wider than any of these balls, see `hem`: AT = the share of the way from hip to knee at which one ends, THICK = m from the bone to the cloth there, SINKS = m of it the grass may take,
 *  MOST = radians his knee comes up for it at most */
const HEM = { AT: 0.75, THICK: 0.109, SINKS: 0.012, MOST: 0.5 };
/** One glove alone turns the ball away (`lone` in clips.ts), and that arm is long when it gets there: ARM = the share of its length from shoulder to wrist, a little bend is left in the elbow, WRIST = m from there on to the middle of the ball, with
 *  the hand opened and the palm on the leather. His body leaves it that room: it holds back FROM so many seconds before the ball on, is THERE a moment before it, and has caught up with his flight BACK seconds after it; never by more than MOST, m.
 *  Which way that arm points, as shares of it: ahead of him, and up, the upper one well over his head, the lower one below his chin. And he jumps only as high as the upper one needs it, or his face would be where the ball is: it is the STEEPer
 *  the higher the ball is, HIGH = from where to where, m, and JUMP = the share of the drawn jump there is at least and at most. Where MOST still leaves the ball too near to him, the upper arm folds no further than to that
 *  share LEAST of its length: its wrist goes on past where it would stop, by no more than FURTHER, m */
const LONE = { ARM: 0.975, LEAST: 0.87, FURTHER: 0.06, WRIST: 0.198,FROM: 0.32, THERE: 0.05, BACK: 0.4, MOST: 0.44, AHEAD: [0.1, 0.3], UPPER: [0.16, 0.75], LOWER: [-0.5, 0.34], STEEP: [0.4, 0.66], HIGH: [1.35, 2.2], JUMP: [0.2, 1.2] } as const;
/** The four finger tips of a left glove as the upper one is spread at the ball (`fi` -24 in clips.ts), from the first finger to the little one: the middle of each, seen from the wrist, and how thick the glove is around it, m.
 *  With the palm where LONE has it a ball square over the hand still hangs some mm in front of them. As far as there is air the glove goes on to it, by no more than MOST, m: a tip that is on the leather already goes no deeper.
 *  But the elbow gives for that and turns the hand with it, and the tips lose a good part of the way again. What air is left then his wrist closes: it turns the nearest tip to the ball, by no more than MOST either, and the arm stays where it is.
 *  A finger that points straight at the ball gets no nearer like that: LEVER = m it has to go for each radian, with less than that the wrist turns less and less */
const PADS = { AT: [[0.1125, -0.122, 0.036], [0.117, -0.128, 0.012], [0.1095, -0.125, -0.012], [0.094, -0.118, -0.034]], THICK: 0.01, MOST: 0.0035, LEVER: 0.1 } as const;
/** As far as the joints of a leg go that is up for a ball, degrees: thigh up in front, out to the side and turned out, knee bent, toes up, sole towards the other leg, toes out */
const GOES = { UP: [-29, 129], OUT: [-29, 49], TURN: [-44, 59], KNEE: [1, 144], TOES: [-54, 37], SOLE: [-24, 37], YAW: [-34, 39] } as const, /** A thigh further beyond that than FROM..TO degrees lets the ball go, no quicker than that, 1/s */ LETS = { FROM: 3, TO: 20, PACE: 12 };
/** A leg that has had its ball and comes down again, or makes room for one that drops: nothing hurries it any more. rad/s a joint of it turns at most then, and s after the contact from which on that counts:
 *  up to there it has to be with the ball on the dot, as long as that lies on it (WITH in cushion.ts) */
const UNHURRIED = { TOP: 20, WITH: 0.05 };
/** A ball that lands on his thigh beyond the other leg: so far across, radians, that thigh goes to it by itself, the rest his hips turn. m from the middle of them to the joint, and how soon they are round, 1/s */
const ACROSS = { FREE: 20 * DEG, HIP: 0.094, ROUND: 30 };
/** an angle, radians, brought in between two of them the shorter way round */
const bring = (x: number, [lo, hi]: readonly [number, number]) => { const m = ((lo + hi) / 2) * DEG; return clamp(m + wrapPi(x - m), lo * DEG, hi * DEG); };
/** an ankle, seen from its shin, that gives no more than that. `k` = SD of the leg */
const ankle = (q: THREE.Quaternion, k: number) => { const e = _e.setFromQuaternion(q, 'YXZ'); return q.setFromEuler(e.set(-bring(-e.x, GOES.TOES), k * bring(k * e.y, GOES.YAW), k * bring(k * e.z, GOES.SOLE))); };
const LEG = ['thigh', 'shin', 'foot'], ARMS =['armL', 'foreL', 'handL', 'armR', 'foreR', 'handR'];
/** Where a ball sits on the boot, m: from the ankle up and towards the toes, and from there to the middle of the ball. The broad side of it behind the big toe, the laces over the arch with the toes pointing past the ball, the outer edge behind the little toe */
const MEET: Record<Part, readonly [number, number, number]> = { inside: [-0.02, 0.055, 0.17], laces: [0.005, 0.065, 0.16], outside: [-0.01, 0.06, 0.175] };
/** and so far from the middle of the boot is its outer edge */
const EDGE = 0.052;
/** A boot from heel to toes, seen from its ankle and from the joint of its toes: so far down and back, so far ahead, and how thick it is around that line, m. And m/s the ball pushes one aside at most, and it goes that way no quicker than that on top of his run */
const SOLES = { DOWN: -0.04, HEEL: -0.045, TOES: 0.06, THICK: 0.04, QUICK: 7 };
/** the turn that leads from b to a, as axis times angle */
const turn = (a: THREE.Quaternion, b: THREE.Quaternion, o: THREE.Vector3) => { _q2.copy(b).invert().premultiply(a); if (_q2.w < 0) _q2.set(-_q2.x, -_q2.y, -_q2.z, -_q2.w); const s = Math.hypot(_q2.x, _q2.y, _q2.z); return s < 1e-6 ? o.set(0, 0, 0) : o.set(_q2.x, _q2.y, _q2.z).multiplyScalar((2 * Math.atan2(s, _q2.w)) / s); };
/** a weight on a spring that never swings over: `x` away from where it belongs and going at `v`, and both of them `dt` later. `om` = how soon it is there, 1/s */
export const calm = (x: number, v: number, om: number, dt: number): [number, number] => { const c = v + om * x, e = Math.exp(-om * dt); return [(x + c * dt) * e, (v - om * c * dt) * e]; };
/** A ball that comes to his chest, all of it 1/s: how soon he is in that movement and out of it, how soon his shoulders are round to it, how soon his shirt is where the ball is. And how soon his head is back once he has let the ball out of his sight.
 *  Often he only knows a moment before, so each of them gathers pace first. `FOLLOWS` = m/s his shirt goes along with a ball, a quicker one has jumped; `PRESSED` = seconds the ball lies on it, `PUSHES` = m/s it takes it along at most meanwhile,
 *  `HURRY` = so much quicker than it is drawn he gets ready at most for one that comes sooner than he thought, see `nears` */
const SHIRT = { IN: 24, OUT: 14, ROUND: 30, THERE: 40, FOLLOWS: 4, PRESSED: 0.08, PUSHES: 3, HURRY: 2 }, LETS_GO = 14;
/** a keeper's head when a high ball is over: how soon it is back in his movement, 1/s, and seconds after which nothing of that is left */
const SETTLES = { QUICK: 14, FOR: 0.6 };
/** degrees a knee is bent at least: what is left of the last movement must not take it through the stretch, it would fold the wrong way from there */
const STRAIGHT = 1;
/** The save for which a keeper sends one boot out beside him. The clip begins deep in his crouch and that leg ends nearly straight: what is left of how he stood before would take the knee through the stretch just before the ball is there,
 *  and `reach` folds a knee the way it is bent already */
const BESIDE = /^gk_leg(_M)?$/;
/** x = to his left, z = ahead: the same direction seen from somebody, or from a part of him, who faces `a` radians further to his left */
const seen = (a: number, x: number, z: number): [number, number] => { const c = Math.cos(a), s = Math.sin(a); return [x * c - z * s, x * s + z * c]; };
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), KNEE = X.clone();
const ELBOW = [new THREE.Vector3(-1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), 45 * DEG), new THREE.Vector3(-1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), -45 * DEG)];
const TOE = [0.010, -0.066, 0.127], HEEL = [0, -0.070, -0.050], SD = [1, -1], SIDE = ['L', 'R'], LIMBS = [...ARMS, ...LEG.flatMap((n) => SIDE.map((s) => n + s))];
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q =new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _v4 = new THREE.Vector4(), _e = new THREE.Euler(), HOP = 0.2;
/** how far a neck goes from the middle of the chest, radians: up, down, to either side. And the trunk of somebody who looks at what is in front of him: this much of a drawn hollow back is left */
const NECK = { UP: 1, DOWN: 0.65, SIDE: 1.25 }, HOLLOW = 0.45, TRUNK = [CH.pitch, CH.spF, CH.chF];
/** a man on his legs who looks round: degrees his head turns without asking anybody, and how many more it gets with all he has; radians from which a thing is behind him; how quickly he has it, 1/s; the share of a turn of his body his neck takes back at once; how soon a body that turns takes his head along, or no longer does, 1/s: the simulation turns him the other way from one step to the next, a head has weight; degrees a second a head turns on the pitch at most */
const HEAD = { FREE: 45, REST: 33, BEHIND: 2.2, QUICK: 11, STILL: 0.9, RIDE: 16, TOP: 640 };
/** what turns with his eyes, and its share of the way */
const ROUND = [[CH.nkT, 0.36], [CH.hdT, 0.48], [CH.chT, 0.12]] as const;
/** what bends his trunk and his neck, and degrees a second no muscle bends them any faster */
const TILT = [CH.pitch, CH.roll, CH.spF, CH.spS, CH.chF, CH.chS, CH.nkF, CH.nkS, CH.hdF, CH.hdS], LEAP = 360;
/** He sends a ball on that rolls along with him, and the boot that is to carry him meanwhile is still in the air: it comes down no sooner than that, s, that far beside the middle of him, m, and as far ahead as for a step of FOR s */
const BEARS = { SOON: 0.03, WIDE: 0.09, FOR: 0.05 };
/** The boot that sends it on may still hang far behind him from his last step. Setting off softly and coming to rest at the ball it would have to be thrown through in between: the more it has to make up on him, m/s on the average,
 *  the more evenly it spreads its way over the time there is, and swings into the ball instead of stopping at it. EVEN = share of that at most */
const SWEEP = { FROM: 7, TO: 12, EVEN: 0.7 };
/** degrees he looks up with his neck alone */
const ALONE = 44;
/** a boot that points `yaw` radians to his left, its toes `pit` down */
const held = (o: THREE.Quaternion, yaw: number, pit: number) => o.setFromAxisAngle(Y, yaw).multiply(_q2.setFromAxisAngle(X, pit));
/** A keeper on his line, m: how far each boot stands from the middle of him, how far his weight goes towards one of them before that one steps out, or how little once he goes there faster than GOES, m/s, and how much wider than that he stands before the other one comes after it.
 *  No boot comes down nearer to the other one than CLOSE. A step takes STEP seconds, the first one comes down where he will be AHEAD seconds later; the heel he has taken his weight off comes up by HEEL radians, no faster than ROLL, rad/s, and he leans into it with that share LEAN of what a man on the run does */
const LINE = { WIDE: 0.215, FAR: 0.27, NEAR: 0.03, GOES: 0.8, OPEN: 0.1, CLOSE: 0.36, STEP: 0.18, AHEAD: 0.05, HEEL: 0.3, ROLL: 2.5, LEAN: 0.35 };
/** A keeper who may be shot at from close by takes his elbows in, that many degrees from the wide arms of his crouch (clips.ts), and his gloves come in front of him with them. Further out they swing round with him
 *  when he turns after a ball, right into the way of one that goes past him */
const TIGHT = 10;
/** how fast the legs of somebody who flies too low come out of the turf: his boots, m/s, and his knees about the line from hip to ankle, rad/s, the longer it takes the more */
const LIFTS = { BOOT: 3, KNEE: 12, /** what the last picture had above the turf stays there though his hips go on falling: as fast as that a knee turns for it, rad/s */ KEEPS: 30, /** m a boot comes up in one picture at most. Not in a slide: his hips drop by a hand's breadth from one picture to the next while the leg of his last stride still swings through below them, and it folds as far as that takes */ MOST: 0.22 };
/** A keeper who throws himself after a ball in vain falls past the boot he has pushed off with. When his hip has come that near to its ankle, m, the boot lets go: held there any longer it would fold the leg under him, through the turf.
 *  And that leg trails behind him so soon, 1/s. Along the turf he drops right onto that boot instead of flying past it: there it lets go LOW seconds into the clip, while his hips are still high enough for the leg to go through below them */
const PUSHED = { NEAR: 0.36, SOON: 28, LOW: 0.2 };
/** that is the one: a fall along the turf after a ball he never gets */
const skims = (vain: boolean, clip: string) => vain && /^gk_lown(_M)?$/.test(clip);
/** and these are the ones he comes down from on his lower arm, see `propped` */
const drops = (vain: boolean, clip: string) => vain && /^gk_(mid|top)n(_M)?$/.test(clip);
/** on the turf already, and too late for the next one as well: he holds himself on his lower arm and only gropes after it with the other one */
const gropes = (vain: boolean, clip: string) => vain && /^gk_againn(_M)?$/.test(clip);
/** His arms get out of the way of that ball, see `yields`. AT = where a forearm and its glove are looked at: 0 = elbow, 1 = wrist, beyond it his fingers. SOON = seconds before the ball is there an arm begins to give way, by DONE it has done so, STAYS seconds after it it
 *  comes back, and how soon that is over, 1/s. FAR = the share of its length an arm gets to the side: the little that is left would take a long turn. MOST = radians it turns at most, SLOW = a ball that comes past him no faster, m/s, is none to get out of the way of,
 *  FALL = half of what its weight adds to its fall, m/s2 */
const YIELDS = { AT: [1.6, 1.3, 1, 0.65, 0.35], SOON: 0.18, DONE: 0.06, STAYS: 0.012, BACK: 18, FAR: 0.985, MOST: 1, SLOW: 5, FALL: 4.9 };
/** a standing foot lets his hips turn that far, radians, then it swivels with them */
const TWIST = 0.55;
/** as far as they turn to a ball his leg is too short for, radians */
const TURN = 0.75;
/** m/s he is moved without running himself: from here on somebody pushes him */
const SHOVED = 1;
/** a direction seen from his chest, no further round than that and `slack` radians. Returns how far beyond it was */
const neck = (v: THREE.Vector3, slack = 0) => { const r = hypot(v.x, v.y) || 1e-6, x = v.x / r, y = v.y / r, a = Math.atan2(r, v.z), m = 1 / hypot(x / NECK.SIDE, y / (y > 0 ? NECK.UP : NECK.DOWN)), b = Math.min(a, m + slack), s = Math.sin(b); v.set(x * s, y * s, Math.cos(b)); return a - m; };
/** a head on its way from `from` to `d` gets no further round than `m` radians in one picture. Returns the share of its pace that is left */
const brake = (d: THREE.Vector3, from: THREE.Vector3, m: number) => { const a = from.angleTo(d); if (!m || a <= m || a >= 3.1) return 1; d.multiplyScalar(Math.sin(m)).addScaledVector(from, Math.sin(a - m)).normalize(); return m / a; };
/** a flight after a ball that gets past him, from the leap until he is up again. A second dive right after the first one (gk_againn) is none of these */
const BEATEN = /^gk_(low|mid|top)n(_M)?$/;
/** That ball ends up behind him, where no neck turns to. He looks after it over the shoulder that is up and stays with that one, ROUND radians: from BEHIND[0] to BEHIND[1] radians off the middle of his chest he comes round to it, and to the
 *  lower side he follows it less and less LEAVES seconds around the moment it is by him, until AGAIN. Straight over that shoulder there is nothing but sky. So where his face would get within NEAR of SKY, the height of a direction 1 m long,
 *  what is left of his neck goes to the side the ball is on: chin up when it is beyond his head, down when it is behind his back. CHIN = how far, radians, TURNS = how high the ball is, seen from his chest, while that changes. SLACK = radians he
 *  gets further than a neck likes to, STEEP = the furthest his chin goes for a ball he sees.
 *  SOON = how quickly his head follows, 1/s, before the ball is by him and after it, PASSES = seconds in which that changes. DOWN seconds before the end of the clip he is on the turf: within CALM seconds he lets go of that share EASES of the turn */
const PAST = { ROUND: 1.25, BEHIND: [1.2, 1.9], LEAVES: [-0.1, 0], AGAIN: [0.45, 0.25], SKY: 0.84, NEAR: 0.1, CHIN: [-0.4, 0.7], TURNS: [-0.3, 0.25], SLACK: 0.12, STEEP: 0.7, SOON: [18, 13], PASSES: [-0.06, 0.01], DOWN: 0.89, CALM: 0.15, EASES: 0.2 } as const;
/** a head turned `a` radians to his left and `e` up, seen from his chest */
const facing = (o: THREE.Vector3, a: number, e: number) => o.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
/** direction `v` no higher than `most`: it sinks straight away from the sky */
const below = (v: THREE.Vector3, sky: THREE.Vector3, most: number) => { const h = v.dot(sky); return h <= most ? v : v.addScaledVector(sky, -h).multiplyScalar(Math.sqrt((1 - most * most) / Math.max(1e-6, 1 - h * h))).addScaledVector(sky, most); };
/** no further round than a neck goes and `slack` radians, and no higher than SKY. Sinking away from the sky may take him past the end of his neck again: so both of them twice, and the sky has the last word */
const bounded = (v: THREE.Vector3, sky: THREE.Vector3, slack: number) => { for (let i = 0; i < 2; i++) { neck(v, slack); below(v, sky, PAST.SKY); } return v; };
/** `d` = where that ball is, and after this where his head points for it, seen from his chest like `sky`. `k` = the shoulder that is up, 1 = his left, `u` = seconds since the ball was by him */
export const lookBack = (d: THREE.Vector3, sky: THREE.Vector3, k: number, u: number) => {
  d.normalize(); const flat = hypot(d.x, d.z), e = clamp(Math.atan2(d.y, flat), -PAST.STEEP, PAST.STEEP), low = PAST.ROUND * (1 - smooth(...PAST.LEAVES, u) * smooth(...PAST.AGAIN, u));
  const sees = clamp(k * Math.atan2(d.x, d.z), -low, PAST.ROUND) * smooth(0, 0.4, flat) /* right over his head it is on neither side */, a = k * lerp(sees, PAST.ROUND, smooth(...PAST.BEHIND, Math.acos(clamp(d.z, -1, 1))));
  const near = smooth(PAST.SKY - PAST.NEAR, PAST.SKY + PAST.NEAR, facing(d, a, e).dot(sky)); facing(d, a, lerp(e, lerp(...PAST.CHIN, smooth(...PAST.TURNS, e)), near)); return bounded(d, sky, PAST.SLACK);
};
/** a nod, joint by joint: forwards, and the same to his own left */
const NOD = [['pitch', 'roll'], ['spF', 'spS'], ['chF', 'chS'], ['nkF', 'nkS'], ['hdF', 'hdS']].map((n) => n.map((c) => CH[c]));
/** the ball comes from `ear` radians to his left and he has no time to turn: he nods to that side, over his shoulder only half as far as forwards */
const aside = (p: Pose, ear: number) => { const c = Math.cos(ear), s = Math.sin(ear); for (const [f, l] of NOD) { p[l] += p[f] * s; p[f] *= c > 0 ? c : c * 0.5; } };
/** the part of his head it meets then, seen from the joint: forehead, temple or the back of it */
const skull = (o: THREE.Vector3, ear: number) => o.set(0.095 * Math.sin(ear), 0.125, 0.095 * Math.cos(ear));
/** a skeleton nobody sees, to look up where a drawn movement leads, and the pose at the strike */
const GHOST = new Map<object, Rig>(), AT_HIT = newPose();
/** arms in a celebration: seconds one of them is behind the other, from the man whose arms go nearly together to the one who does it one after the other; the share of a bent elbow somebody leaves out at most. SECOND = what the later one does */
const GLEE = { LATE: [0.015, 0.06], LOOSE: 0.08, ARM: ['clU', 'clF', 'arF', 'arA', 'arT', 'foF', 'foT', 'haF', 'haS', 'fi'] }, SECOND = newPose();
/** channels that belong to the legs and pelvis; everything else may be taken over by an upper body clip */
const LOWER = new Uint8Array(NCH); for (const n of ['x', 'y', 'z', 'pitch', 'yaw', 'roll', 'lift']) LOWER[CH[n]] = 1; for (const n of ['thF', 'thA', 'thT', 'shF', 'ftF', 'ftR', 'toF']) for (const s of SIDE) LOWER[CH[n + s]] = 1;

/**
 * One body. The pose curves say how it wants to move, this class makes it obey the ground: a foot that carries weight stays exactly where it was put
 * down, the hips go where the push comes from, the striking foot, the forehead and the gloves meet the ball, and a change of plan never snaps.
 */
export class Body {
  x = 0; z = 0; f = 0; vx = 0; vz = 0; ax = 0; az = 0; ph = Math.random(); pose = newPose(); private raw = newPose(); private up = newPose(); private vel = newPose(); private off = newPose(); private offV = newPose(); private last = newPose();
  clip = ''; private upW = 0; private upV = 0; private upClip: Clip | null = null; /** how far into it he is drawn, and how far in the match has last said he is */ private upT = 0; private upTold = 0; private legs = ''; seed = Math.random() * 40; dirt = 0; look = 0; lookP = 0; nod = 0; tilt = 0; carry = 0; guard = 0; ft = [newFoot(), newFoot()];
  private hipYaw = 0; /** and how fast they turn there, rad/s */ private hipV = 0; private lx = 0; private lz = 0; private low = 0; private sink = 0; private fresh = true; private idleT = 0; private gw = 0; private spin = 0; slip = 0; private shX = 0; private shY = 0; private shZ = 0; private lieA = 0; private lieK = 0; private droop = [0, 0];
  /** body to body, in his own directions (x = left, z = ahead): where the rival is, times how hard they lean; who moves whom; where the arm goes out; how far a blow has thrown his trunk, and how fast it goes on */
  private bx = 0; private bz = 0; private be = 0; /** how firmly he digs his feet in against him */ private dig = 0; private hx = 0; private hz = 0; private kx = 0; private kz = 0; private kvx = 0; private kvz = 0; /** 0..1: how far he is slow enough to sit down on him */ private seat = 0; /** 0..1: how far he is busy with a ball he picks up from the turf */ private bowed = 0;
  /** 1 as he gets up from the turf, then it dies away: he runs off with bent knees. Upright he would be too high for the boot he stands on, and hang in the air until the other one is down */ private risen = 0;
  /** personal way of running */
  private st = { arm: 0.88 + Math.random() * 0.26, elbow: Math.random() * 18 - 9, wide: Math.random() * 8, hunch: Math.random() * 7 - 2.5, bounce: 0.85 + Math.random() * 0.35, toe: 5 + Math.random() * 8 };
  view: PlayerView;      // written out so that node can load it for tools/duels.ts
  constructor(view: PlayerView) { this.view = view; }
  /** forget the past: he has been put somewhere else */
  snap(x: number, z: number, f: number) { this.x = x; this.z = z; this.f = f; this.vx = this.vz = this.ax = this.az = this.lx = this.lz = 0; this.fresh = true; }
  /** he has been put somewhere else and nobody has cut away from him: everything he has on the pitch goes with him, the spots his boots and palms are on too, and he goes on with what he is doing there */
  moved(dx: number, dz: number) {
    this.x += dx; this.z += dz; for (const F of this.ft) { F.lx += dx; F.x += dx; F.sx += dx; F.hx += dx; F.px += dx; F.tx += dx; F.lz += dz; F.z += dz; F.sz += dz; F.hz += dz; F.pz += dz; F.tz += dz; } for (const P of this.palmed) { P.x += dx; P.z += dz; }
  }
  /** s for which a blow, a stagger or a fall is still in his bones, 0 = he has nothing to get over */ shaken = 0;
  /** how far he was into his little jump in the last picture, see `hop` of his cue */ private hops = -1;
  /** The fall he is in the middle of, how far, and how fast he slides, as the last picture had it. null = he is on his legs, or he has been put somewhere since */
  midway() { return !this.fresh && KNOCKED.test(this.clip) && CLIPS[this.clip].free ? { clip: this.clip, t: this.ct, vx: this.vx, vz: this.vz } : null; }

  update(dt: number, C: Cue, time: number) {
    const rig = this.view.rig, sc = this.view.root.scale, sx = sc.x, sy = sc.y; if (hypot(C.x - this.x, C.z - this.z) > 3) this.fresh = true;
    const sf = Math.sin(C.f), cf = Math.cos(C.f), h = Math.max(dt, 1e-4), veer = wrapPi(C.f - this.f), snapped = !this.fresh && Math.abs(veer) > 0.06 + 18 * dt /* told to face another way from one step to the next */; if (!this.fresh) this.about(veer); this.spin = damp(this.spin, wrapPi(C.f - this.f) / h, 14, dt); const px = C.x - this.x - C.vx * dt, pz = C.z - this.z - C.vz * dt; this.x = C.x; this.z = C.z; this.f = C.f;
    if (dt > 0) { const ax = (C.vx - this.vx) / h, az = (C.vz - this.vz) / h, k = 1 - Math.exp(-dt * 11); this.ax += (clamp(ax, -60, 60) - this.ax) * k; this.az += (clamp(az, -60, 60) - this.az) * k; } this.vx = C.vx; this.vz = C.vz;
    const v = C.line ? 0 /* he shifts his weight, that is no run */ : hypot(C.vx, C.vz), af = this.ax * sf + this.az * cf, as = this.ax * cf - this.az * sf, am = hypot(af, as), clip = C.clip ? CLIPS[C.clip] : null, full = clip && !clip.up ? clip : null; this.props = drops(C.vain, C.clip);
    if (full?.press && !this.fresh && hypot(px, pz) > SHOVED * dt) for (const F of this.ft) if (F.lock) { F.lx += px; F.lz += pz; }      // pushed off the man he has fallen over: the boot he gets up on goes with him, his leg cannot stretch back to it

    // ---- which way do the hips point: with the run, while chest and eyes stay on the game
    const lead = C.held ? 0 /* he brakes for the ball at his feet, he does not turn back */ : AHEAD, wx = C.vx + this.ax * lead, wz = C.vz + this.az * lead; if (this.fresh || hypot(wx, wz) > 0.25) this.way = Math.atan2(wx, wz); const goes = v > 0.25 ? wrapPi(this.way - C.f) : 0, go = this.risen > 0.2 ? clamp(goes, -1.5, 1.5) * smooth(UP_AND_OFF / 2, UP_AND_OFF * 2, v) /* up from the turf he comes round with his first steps, none of them goes backwards */ : goes, back = Math.abs(go) > 1.75, run = back ? wrapPi(go + Math.PI) : go, along = full ? 0 : clamp(run, -1.25, 1.25) * smooth(1.6, 4.2, v) * (back ? 0.6 : 0.92), [want, stays] = !full && C.hit?.thigh ? this.lap(C.hit, along, sf, cf, sx, sy) : [along, 0]; if (this.fresh) { this.hipYaw = want; this.hipV = 0; } else { if (!snapped) this.hipYaw = clamp(this.hipYaw - veer * stays, -1.25, 1.25); const [x, u] = calm(this.hipYaw - want, this.hipV, lerp(HIPS, ACROSS.ROUND, stays), dt); this.hipYaw = want + x; this.hipV = u; }
    this.sway.round(dt, snapped ? 0 : veer / DEG, !full && !C.keeper && !C.turn && !stays, this.fresh); const rel = go - this.hipYaw - this.sway.yaw * DEG, sr = Math.sin(rel); this.dirX = this.fresh ? sr : damp(this.dirX, sr, 15, dt); this.dirZ = this.fresh ? Math.cos(rel) : damp(this.dirZ, Math.cos(rel), 15, dt); const side = Math.abs(sr) * smooth(0.3, 1, v);
    this.vs = this.fresh ? v : damp(this.vs, v, v < this.vs ? 13 : 24, dt);      // legs and trunk lose their swing a little later than he loses his speed
    this.sway.work(dt, v > 0.6 ? (this.ax * C.vx + this.az * C.vz) / v : Math.max(0, af), this.vs, !full && !C.keeper && !back, this.fresh); const { drive, brake } = this.sway;

    // ---- steps
    this.ball.see(dt, C.own && !this.fresh, C.ball.x - C.x, C.ball.z - C.z, C.vx, C.vz, C.wants);
    if (this.clip && !full && !C.own && !this.fresh) { const c = CLIPS[this.clip], up = c.free && c.plant?.find((q) => q[2] > c.dur); this.ph = up ? (up[0] ? 0.5 : 0) + 0.12 : c.hit > 0 && this.clip.endsWith('_M') ? 0.02 : 0.52; if (up) { this.risen = 1; this.low = CROUCH; } } else if (full) this.risen = 0;      // the striking foot has just come down, or the one that has lifted him off the turf still carries him
    const off = full || C.wish < 0.16 ? 0 : UP_AND_OFF * smooth(0.2, 0.6, this.risen); this.vs = Math.max(this.vs, off);
    const brisk = C.own ? 1 : 1 - SWAY.SHORT * Math.max(drive, brake), sLen = stride(v) * BIG * lerp(1, 0.56, side) * (back ? 0.74 : 1) * brisk, shove = full ? 0 : smooth(TREAD.HARD, TREAD.HARDEST, am), hangs = !this.ft[0].lock && !this.ft[1].lock; this.cut = C.own ? this.ball.cuts * shove : 0; if (this.fresh && C.own) this.ph = C.ph /* put down with the ball at his feet: he is in step from the first picture on */; const ph0 = this.ph; if (full) this.ph = C.ph; else {
      const thrown = !!C.rub && hypot(C.rub.jx, C.rub.jz) > 0.3;
      this.pace = Math.max(v, Math.min(2.2, am * 0.1) * smooth(0.2, 1, v + C.wish)) / sLen; this.ph += this.pace * dt * (hangs ? 1 + TREAD.HURRY * shove : 1); let room = Infinity; /* cycles his legs may gain without leaving the ball behind */
      if (!back && (C.own || thrown)) { const d = this.ph - ph0; if (thrown) this.ph += clamp(wrap1(C.ph - this.ph) * (1 - Math.exp(-dt * 9)), -0.5 * d, 0.7 * d) /* the step that catches him is the simulation's too */; else { const lag = C.wants ? this.ball.meets(this.ph, this.pace) /* nobody plays it by the counter before he has it back */ : this.ball.lag(C.ph, this.ph), gains = this.ball.catchUp(lag, d, v, this.trail(), dt); this.ph += gains; room = Math.max(0, lag - gains + ONBALL.LEAVES); } }
      if (!thrown && !C.keeper && !back) this.ph += Math.min(room, this.hastens(this.ph - ph0, hangs ? 1 : 1 - side /* steps to the side are short and quick already */, v, dt)); this.dph = this.ph - ph0; this.ph -= Math.floor(this.ph);
    }
    this.carry = damp(this.carry, C.own ? 1 : 0, 8, dt); this.guard = damp(this.guard, full ? 0 : C.guard, 6, dt); this.tight = damp(this.tight, full ? 0 : C.tight, 6, dt); this.bowed = this.fresh ? 0 : damp(this.bowed, C.held ? 1 : 0, C.held ? 14 : 6, dt);
    const beat = duty(Math.max(v, off)) * lerp(1, 1.2, side), D = Math.min(0.72, beat + (full ? 0 : 0.08 * smooth(9, 20, am) + 0.05 * Math.max(drive, brake * smooth(6.5, 4.5, v))) /* who pushes hard stays on his boot for longer, most of all when he sets off or pulls up: in the air nothing gets him there. The wave of his hips keeps its `beat` meanwhile */), out = this.raw;

    // ---- the pose he would like to have
    const fly = !!full?.free && !full.name.startsWith('slide') /* there the turf carries him and the leg does it */ && C.hit?.part.length === 1 /* overhead: nothing but the flight brings the boot to the ball */;
    if (full) { sampleClip(full, this.clock(dt, full, C.t), out); if (full.joy) this.glee(full, C.t, out); if (C.hit?.long) { this.varies(full, C.t, C.hit.one!, C.hit.y, out); if (SPREADS.CLIP.test(full.name)) this.spreads(dt, full, C, sf, cf, sx, sy, out); } const ear = C.hit?.ear ?? 0; if (ear) aside(out, ear); if (C.hit && C.hit.part.length < 2) this.strike(full, C, out); const up = fly || C.hit?.part === 'head' ? this.leap(full, C.hit!.part, C.hit!.y / sy, ear) : full.lone === 'upper' && C.hit?.one !== undefined ? this.loft(full, C.hit.one, C.hit.y / sy) : C.rise, l = Math.max(0, out[CH.lift]); if (fly) this.swing.y += (up - 1) * (l - AT_HIT[CH.lift]); if (l) out[CH.lift] = l * up; if (C.track) { const h = C.hit?.bring ? HOLLOW * smooth(-0.2, 0, C.hit.dt) /* he bends over what he takes in */ : HOLLOW; for (const c of TRUNK) if (out[c] < 0) out[c] *= h; } } else locomotion(out, this.ph, this.vs, time + this.seed, { carry: this.carry, guard: this.guard, keeper: C.keeper, side, back, drive, brake, ...this.st });
    if (full?.name.startsWith('fallside')) { const a = full.name.endsWith('_M') ? CH.arAL : CH.arAR; out[a] = Math.min(out[a], 100 - 1.25 * Math.abs(out[CH.roll])); }      // thrown on his side: the upper arm comes down in front of him, it does not fly over his head and into the other man
    const tight = !full && C.keeper ? this.tighten(v, out) : 0;
    if (!full) { const w = this.hipYaw / DEG; out[CH.yaw] += w; out[CH.spT] -= w * 0.42; out[CH.chT] -= w * 0.42; out[CH.nkT] -= w * 0.1; }
    // an upper body action on running legs: carrying the ball, signals, claps
    const uw = clip?.up ? 1 : 0; if (uw) { const on = this.upW > 0.05 && !this.fresh, comes = clip!.name === 'chest' && C.hit ? C.hit.dt : -1, leap = C.t - this.upTold - dt, anew = this.upClip !== clip || (!C.held && Math.abs(leap) > 0.05 + 2 * dt && !(leap > 0 && comes > 0)) /* another one, or the same one all over again: a second ball at his chest right after the first. One that is only there sooner than he thought is neither */; if (this.upW > 0.05 && anew) this.jump = true; this.upT = on && !anew && clip!.name === 'chest' ? this.nears(dt, C.t, comes) : C.t; this.upClip = clip; this.upTold = C.t; } if (!this.fresh && this.upClip?.name === 'chest') { const [x, v] = calm(this.upW - uw, this.upV, uw ? SHIRT.IN : SHIRT.OUT, dt); this.upW = uw + x; this.upV = v; } else { this.upW = this.fresh ? uw : damp(this.upW, uw, uw && clip!.name === PICK ? PICKS.IN : uw && clip!.name.startsWith('barge') ? 20 : 9 /* a shoulder lands a tenth of a second after he has thrown it: by then he has to be in it */, dt); this.upV = 0; } if (this.upW > 0.01 && this.upClip && !full) { sampleClip(this.upClip, this.upT, this.up); const tilt = this.upClip.up === 2, bent = out[CH.pitch]; for (let i = 0; i < NCH; i++) if (!LOWER[i] || (tilt && (i === CH.pitch || i === CH.roll))) out[i] += (this.up[i] - out[i]) * this.upW; if (this.upClip.steps) for (const n of SIDE) out[CH['thF' + n]] += out[CH.pitch] - bent; if (!tilt) { const w = (this.hipYaw / DEG) * this.upW; out[CH.spT] -= w * 0.42; out[CH.chT] -= w * 0.42; out[CH.nkT] -= w * 0.1; } /* whoever points or shouts on the run still has his chest where he faces, not where his hips go */ }
    this.square(dt, C.hit?.part === 'chest' || C.clip === PICK ? C.hit : null, snapped ? 0 : veer, sf, cf, sx, sy, out); const poised = full ? 0 : this.poise(C.hit, out);
    // weight: lean into the push, arms out when it goes sideways. With a rival at his side it is the other one who moves him, that is a different lean
    const w = full ? full.lean : (C.line ? LINE.LEAN : 1) * (1 - 0.7 * this.bowed) * (this.upClip?.name === 'chest' ? 1 - 0.8 * this.upW : 1) /* he bends back for the ball, not twice */, g = 1 / 13, lf = clamp(af * g, -0.85, 1) * w, ls = clamp(as * g, -1, 1) * w * (1 - 0.65 * Math.min(1, hypot(this.bx, this.bz))) * (!full && this.upClip?.name.startsWith('barge') ? 1 - this.upW : 1) /* who throws his shoulder has his lean from that, the same on every screen */; this.lz = this.fresh ? 0 : damp(this.lz, lf, 10, dt); this.lx = this.fresh ? 0 : damp(this.lx, ls, 10, dt);
    // he leans to where he pushes, whichever way his hips are turned under him: seen from his hips and from his chest that is another side
    const hips = full ? 0 : this.hipYaw + this.sway.yaw * DEG, chest = hips * 0.6 /* his back has taken the rest of it out */, [hipX, hipZ] = seen(hips, this.lx, this.lz), chZ = seen(chest, this.lx, this.lz)[1];
    const bank = full ? 15 : 15 + 5 * smooth(10, 24, am); out[CH.pitch] += hipZ * 13; out[CH.spF] += hipZ * 7; out[CH.chF] += chZ * 4; out[CH.hdF] -= this.lz * 11; out[CH.roll] += hipX * bank; out[CH.spS] += hipX * 3; out[CH.hdS] -= this.lx * 9; out[CH.nkS] -= this.lx * 5;
    // that is where his hips go. Back and chest come after them, and his neck keeps his eyes level meanwhile
    this.sway.follow(dt, this.lx, this.lz, !!full || C.keeper || this.fresh); { const own = 1 - this.bowed /* bent over a ball his trunk belongs to his hands */, z = this.sway.ahead(this.lz) * own, x = (this.sway.x - this.lx) * own, [backX, backZ] = seen(hips, x, z), [upX, upZ] = seen(chest, x, z); out[CH.spF] += backZ * 14; out[CH.chF] += upZ * 11; out[CH.nkF] -= z * 8; out[CH.hdF] -= z * 14; out[CH.spS] += backX * 7; out[CH.chS] += upX * 6; out[CH.nkS] -= x * 4; out[CH.hdS] -= x * 8; const arms = z * 16 * (1 - this.upW); out[CH.arFL] += arms; out[CH.arFR] += arms; }
    // (they go out at once and sink slowly: stop and go must not make them flutter. With the ball, and once he is on his way again, they are back at their work sooner. And they are arms, no wings:
    // what he runs with and what holds his balance together stay below his shoulders. The outer one of a turn does most of it, and with the ball only that one gets far out)
    { const busy = full ? 0 : Math.max(this.carry, drive), free = full || C.keeper ? 1 : Math.max(1 - this.carry, this.upW, poised) /* arms that point or wave, or balance him under a ball out of the air, are where they are drawn */, top = full || C.keeper ? Infinity : WING.FREE; for (const s of [0, 1]) { const k = full ? 0 : this.carry, o = Math.abs(this.lx) * lerp(16, 9, k) + Math.max(0, -this.lz) * lerp(18, 9, k) + Math.max(0, -this.lx * SD[s]) * lerp(16, 14, k), A = this.wing, a = s ? CH.arAR : CH.arAL; A[s] = this.fresh ? o : damp(A[s], o, o > A[s] ? 12 : lerp(3.5, WING.SINKS, busy), dt); const wide = out[a] + Math.min(A[s], Math.max(0, top - out[a])); out[a] = free < 1 ? lerp(spread(out[a] + A[s], this.brim(s, out)), wide, free) : wide; } const tw = clamp(this.spin * 2.4, -13, 13) * (full ? 0 : 1); out[CH.spT] += tw * 0.5 * (1 - tight) /* his shoulders stay square then */; out[CH.hdT] += C.keeper ? tw : -tw * 0.4 /* his chest goes first, his eyes stay on what they are on */; }
    this.rival(dt, C.rub, full ? 0 : 1, v, sf, cf, out); if (!full && !C.keeper && this.carry > 0.01) { const w = this.carry * (1 - Math.max(this.upW, poised)) * smooth(2, 4, v) * (1 - Math.min(1, 2 * hypot(this.kx, this.kz))); for (const s of [0, 1]) { const a = s ? CH.arAR : CH.arAL; out[a] = lerp(out[a], Math.min(out[a], this.brim(s, out)), w); } }      // on the run a rival at his side does not make wings of them either. Who shields the ball holds him off, and a blow throws them up
    // eyes on the ball
    const eyes = full && !full.free ? Math.max(full.look, C.gaze) : full ? full.look : 1, before = this.look; let went = 0; /* degrees his eyes have taken his head round with them since the last picture */ if (!full || full.loop || eyes > 0) {
      const dx = C.look.x - C.x, dz = C.look.z - C.z, d = hypot(dx, dz), r = d > 0.35 ? wrapPi(Math.atan2(dx, dz) - C.f) : 0, p = clamp(Math.atan2(1.72 - C.look.y, Math.max(d, 0.6)) / DEG, -42, 38), q = full?.loop ? 1 : eyes;
      if (full || C.keeper) { this.look = damp(this.look, clamp(r / DEG, -78, 78), 7, dt); this.lookV = this.ride = 0; this.seenAt = this.look; } else { this.regard(dt, r, snapped ? 0 : veer); const far = Math.sign(this.look) * Math.max(0, Math.abs(this.look) - 40) * (this.upClip?.name.startsWith('throw') ? 1 - 0.5 * this.upW : 1) /* over his shoulder: chest and shoulders open that way, but only half as far with the ball for a throw-in between his palms, the rest is his neck's */; out[CH.spT] += far * 0.12; out[CH.chT] += far * 0.25; out[CH.nkT] -= far * 0.17; out[CH.hdT] -= far * 0.2; }
      this.lookP = damp(this.lookP, p, 6, dt); for (const [i, k] of ROUND) out[i] += this.look * k * q; went = C.keeper ? 0 : (this.look - before) * q; const up = lerp(1, 0.34 + 0.26 * Math.sin(time * 2.1 + this.seed), this.carry) /* with it at his feet he looks up, but his chin does not leap in the moment he gets it */; out[CH.hdF] += this.lookP * 0.5 * up * q; out[CH.nkF] += this.lookP * 0.15 * up * q;
    } else { this.look = this.seenAt = damp(this.look, 0, 10, dt); this.lookV = this.ride = 0; this.lookP = damp(this.lookP, 0, 10, dt); }
    // the mood sits in the neck too: a hanging chin, a head thrown back; a clip that has its own idea of the head keeps most of it
    { const m = (full ? 0.45 : 1) * (C.own ? 0.4 : 1); this.nod = damp(this.nod, this.view.nod * m, 12, dt); this.tilt = damp(this.tilt, this.view.tilt * m, 12, dt); out[CH.hdF] += this.nod * 13; out[CH.nkF] += this.nod * 6; out[CH.hdS] += this.tilt * 8; out[CH.nkS] += this.tilt * 3; }
    if (C.keeper && !full) this.rear(out);

    // ---- a change of plan keeps its momentum: the difference to the old movement dies away like a spring
    if (full && C.clip === this.clip && Math.abs(C.t - this.ct - dt) > 0.05 + 2 * dt) this.jump = true;      // the same movement, but from another moment on: waiting for a throw-in, then throwing
    this.ct = C.t; const P = this.pose, O = this.off, V = this.offV, name = full ? C.clip : ''; if (this.fresh) { O.fill(0); V.fill(0); this.vel.fill(0); }
    else if (name !== this.clip || this.jump || (back !== this.back && !full)) { const same = name === this.clip && !this.jump /* only forwards or backwards: that is the run he is in, and it has his momentum already. A second one on top holds him back for a picture, then he leaps */; for (let i = 0; i < NCH; i++) { const v = clamp(this.vel[i], -900, 900); let d = this.last[i] - out[i] + (same ? v * dt : 0); if (i === CH.pitch || i === CH.yaw || i === CH.roll) { const n = Math.round(d / 360) * 360; d -= n; this.last[i] -= n; /* once round is no speed */ } O[i] = d; if (!same) V[i] = v * 0.6; } for (const [i, k] of ROUND) O[i] += went * k; /* his eyes stay on it whatever he does next: `regard` has their momentum already, and knows which way his body turns now */ }
    else if (!full) for (const i of TILT) { const d = out[i] - this.told[i], m = LEAP * dt; if (Math.abs(d) > m) O[i] -= d - Math.sign(d) * m; }      // nor does his trunk leap when nothing but a number of the match has: whatever the reason, the rest of it comes like a change of plan
    this.told.set(out); if (snapped) O[CH.yaw] -= veer / DEG; if (!full && !this.fresh) for (const A of [O, V]) [A[CH.x], A[CH.z]] = seen(veer, A[CH.x], A[CH.z]);      // he turns there, and hips a fall has left beside him do not go round him meanwhile
    const swap = !this.fresh && (name !== this.clip || (this.jump && !full && !C.held /* down for a ball and up with it is one movement */)); this.jump = false; this.back = back; this.clip = name; this.since = swap || this.fresh ? 0 : this.since + dt; this.shaken = KNOCKED.test(C.clip) ? SHAKEN : this.fresh ? 0 : Math.max(0, this.shaken - dt); const om = full ? full.blend : 13, soft = full && C.plant ? lerp(0.5, 1, smooth(0.02, 0.14, this.since)) : 1 /* he runs bent forwards and straightens up into the strike, he is not pulled up */; for (let i = 0; i < NCH; i++) { const w = soft < 1 && TRUNK.includes(i) ? om * soft : om, e = Math.exp(-w * dt), c = V[i] + w * O[i], x = (O[i] + c * dt) * e; V[i] = (V[i] - w * c * dt) * e; O[i] = x; P[i] = out[i] + x; } for (const n of SIDE) if (!C.keeper || (C.hit?.part === n && BESIDE.test(name))) P[CH['shF' + n]] = Math.max(P[CH['shF' + n]], STRAIGHT); for (let i = 0; i < NCH; i++) { if (dt > 0 && !this.fresh /* from the pose he had somewhere else he brings nothing along */) this.vel[i] = (P[i] - this.last[i]) / h; this.last[i] = P[i]; } if (dt > 0 && !this.fresh) for (const [i, k] of ROUND) this.vel[i] -= (went * k) / h;

    // ---- bones, then the ground has its say
    if (C.hop < 0 && !full && !this.fresh && this.hops > 0 && this.hops < HOP) C.hop = Math.min(HOP, this.hops + dt); this.hops = full ? -1 : C.hop;      // off the turf for a strike that somebody has stopped after all: he comes down as he would have, he does not drop
    if (this.reached.w) { const w = this.reached.w / DEG; P[CH.yaw] += w; P[CH.spT] -= w * 0.4; P[CH.chT] -= w * 0.4; } { const w = this.sway.yaw; P[CH.yaw] += w; P[CH.spT] -= w * 0.25; P[CH.chT] -= w * 0.25; P[CH.nkT] -= w * 0.2; P[CH.hdT] -= w * 0.3; } /* into a turn his eyes go first, then his shoulders, then his hips */ rig.apply(P); const air = full ? P[CH.lift] : 0, G = full ? 1 - smooth(0.02, 0.12, air) : 1, hop = !full && C.hop >= 0 ? C.hop : -1; if (full?.free) this.lie(dt, air, !!full.press, full.rises === undefined ? 0 : smooth(full.rises, full.rises + 0.2, C.t), BEATEN.test(full.name) ? PADDED : 0); else { this.lieA = this.lieK = 0; }
    this.low = damp(this.low, full ? 0 : this.guard * (C.keeper ? 0.19 : 0.10) * (1 - smooth(4, 7, v) * 0.5) + Math.min(1, am / 22) * (C.keeper ? 0.075 : SITS) + (hop > HOP && hop < 0.5 ? 0.07 : 0) + CROUCH * (this.risen *= Math.exp(-4 * dt)) + Math.min(0.07, hypot(this.bx, this.bz) * 0.025 + hypot(this.hx, this.hz) * 0.03 + hypot(this.kx, this.kz) * 0.05 + this.dig * 0.03), hop > HOP ? 18 : 9, dt); this.grip = this.fresh ? G : damp(this.grip, G, 14, dt); const push = 0.17 * this.grip;
    // on the run the hips follow their own small wave, whatever the legs do underneath
    const gw = full ? 0 : Math.max(smooth(0.3, 1.4, v), smooth(0, 0.5, this.risen), shove /* who turns back is slow for a moment, he does not stand up in it */); this.gw = this.fresh || swap ? gw : damp(this.gw, gw, lerp(9, 16, shove), dt); this.bob = this.fresh ? (back ? 0.6 : 1) : damp(this.bob, back ? 0.6 : 1, 12, dt) /* backwards he bounces less, but not from one picture to the next */; this.calms = this.fresh ? 1 : damp(this.calms, !full && dt > 0 && this.dph > 0 ? clamp((this.pace * dt) / this.dph, 0.4, 1) : 1, 14, dt); let dy = -this.low; if (this.gw > 0.001) dy += (hipMean(v) + hipWave(v) * Math.pow(brisk * this.calms, 2) /* quick short steps leave him no time to bounce, and steps he hurries with even less */ * Math.cos((this.ph - beat / 2) * Math.PI * 4) * (1 - side * 0.5) * this.bob * lerp(0.9, 1.1, clamp01(this.st.bounce - 0.5)) - (rig.wp[rig.idx.thighL].y + rig.wp[rig.idx.thighR].y) / 2) * this.gw;
    // nor do the hips change their height from one picture to the next, when he does something else or the other foot takes over: what is left of the old height dies away like the pose does
    { const y = rig.wp[0].y + dy, om = 17, e = Math.exp(-om * dt), eases = C.slow && !this.fresh && dt > 0; let go = 0; /* m/s they rise as it is drawn, while he takes longer over it than that */ if (this.fresh) this.ho = this.hv = 0; else if (swap || (full && Math.abs(y + this.ho - this.hl) > 0.05 + 4.5 * dt)) { this.ho = this.hl - y; this.hv = clamp(this.hs, -3, 3); } else if (eases && full) { go = (y - this.yl) / dt; this.hv = this.hs - go; } this.yl = y; const c = this.hv + om * this.ho; this.ho = (this.ho + c * dt) * e; this.hv = (this.hv - om * c * dt) * e;
      const soft = !this.fresh && dt > 0 && (eases || (!C.clip && this.shaken > 0)); this.climbs = soft ? EASES : Infinity; this.gives = soft && (eases || this.risen > 0.2) ? EASES : Infinity;
      if (eases) { const m = EASES * dt, d = y + this.ho - this.hl; if (d > m || (!full /* nobody falls slowly */ && d < -m)) { this.ho -= d - Math.sign(d) * m; this.hv = Math.sign(d) * EASES - go; } }
      else if ((!full || C.plant) && !this.fresh && dt > 0) { const d = y + this.ho - this.hl, m = Math.min(RISE, d > 0 ? this.climbs : this.gives) * dt; if (Math.abs(d) > m) { this.ho -= d - Math.sign(d) * m; this.hv = 0; } }      // off the mark, or out of a sprint into a strike: he comes up over the standing leg, he is not lifted
      if (full?.name.startsWith('fallside') && C.t < full.press![0][1] && !this.fresh && dt > 0) { this.ho = this.hl - y + clamp(y - this.hl, Math.max(-THROWN.DOWN, Math.min(this.hs, THROWN.UP) - THROWN.PULL * dt) * dt, THROWN.UP * dt); this.hv = 0; }
      dy += this.ho; if (dt > 0) this.hs = this.fresh ? 0 : (y + this.ho - this.hl) / h; this.hl = y + this.ho; }
    if (hop >= 0 && hop < HOP) dy += Math.sin((hop / HOP) * Math.PI) * 0.085; rig.shift(this.lx * push, dy, this.lz * push);
    if (fly || C.hit?.part === 'hands' || this.shX || this.shY || this.shZ) this.stretch(dt, C, !!full?.free, fly, sf, cf, sx, sy);
    this.feet(dt, C, full, v, rel, side, back, D, sf, cf, sx, sy, time); if (full?.free) this.legsDown(dt);
    const nod =C.hit?.part === 'head' ? C.hit : null; if (nod || this.neck.lengthSq() > 1e-7) this.head(dt, nod, !!full?.free, sf, cf, sx, sy); const after = C.track > 0 && this.pursue(dt, C.track, C.nose, !C.keeper, sf, cf, sx, sy); if (after) this.eased = 0; else if (this.sight.w && !full?.free && !this.fresh) { if (C.keeper) this.headBack(dt, sf, cf); else this.letGo(dt); } else { this.sight.w = 0; this.follow(dt, full?.free ? C.gaze : 0, C.look, sf, cf, sx, sy); }
    const reflex = full && C.hit?.part === 'hands' && C.hit.dt > 0 ? smooth(REFLEX.EASY, REFLEX.SHORT, this.since + C.hit.dt) : 0; this.rush = C.track ? reflex : 0; this.left = reflex && (C.track || (C.keeper && !full!.free)) ? C.hit!.dt + dt : Infinity; const late = this.clip.startsWith(LATE), lies = gropes(C.vain, this.clip), under = !lies ? -1 : this.clip.endsWith('_M') ? 1 : 0 /* the arm he lies on then, the turf has its say in it only once: see `lean` */; if (!late) { this.watched = false; if (C.hit || lies) this.sent = 0; } if (!lies || this.fresh) this.given.fill(0); if (C.keeper) this.tracks(dt, C.look);
    const cup = this.cup; this.cup = 0; if (C.track && C.clip === 'gk_hold') this.embrace(_a.copy(LAP), this.middle(_b), damp(cup, 1, 8, dt), 1, (CARRY * dt) / sx); else if (C.clip === PICK) this.gather(C, sf, cf, sx, sy); else if (lies) this.yields(dt, C.look, sf, cf, sx, sy); else if (late || this.sent) { this.chase(dt, C.hit, sf, cf, sx, sy); if (late) this.dodge(dt, C.look, sf, cf, sx, sy); } else if (C.hit) { if (C.hit.part === 'hands') this.hands(dt, C, sf, cf, sx, sy); } else if (C.rub && !clip) this.fend(dt, C.rub, sf, cf, sx, sy); else this.touch = 0;
    if (!this.cup && cup > 0.01 && C.hit?.part !== 'hands') this.embrace(_a.copy(this.core), this.middle(_b), damp(cup, 0, 12, dt), 1, Infinity);      // he throws it or kicks it: his gloves come off the way he has held it into the way that is drawn
    if (C.foe) this.armroom(C.foe, sf, cf, sx, sy); if (C.grip) this.clasp(C.grip); if (C.held && C.clip !== PICK) this.take(this.toLocal(C.held.x, C.held.y, C.held.z, sf, cf, sx, sy, _d), C.pull); this.whip = full && C.hit && Math.abs(C.hit.dt) < 0.12 ? (C.hit.part === 'L' ? 0 : C.hit.part === 'R' ? 1 : -1) : -1; if (full?.press) this.brace(dt, full, C, sf, cf, sx, sy); if (full) this.armsUp(under); const short = !!full?.free && C.gaze > 0 && !(C.hit?.long && C.hit.dt > 0) /* his eyes are on it, but that arm is still on its way: it is as quick as any other */; this.tame(dt, short, C.vain); { const H = C.hit?.part === 'chest' ? C.hit : null; if (H || this.bust.lengthSq() + this.bustV.lengthSq() * 1e-3 > 1e-7) this.bosom(dt, H, sf, cf, sx, sy); } this.clear(dt, C, sf, cf, sx, sy); if (this.cup) this.weigh(); else this.share = 0.5; if (C.held && C.grip) this.clasp(1); /* one arm may have come up slower than the other */ const steps = !full && !C.keeper && this.ft.every((F) => F.mode === 'gait'); this.rests(dt, steps, sf, cf, sx, sy); if (dt > 0) this.stay(dt, !full || full.rides, sf, cf, sx, sy); if (steps) { if (C.own && dt > 0) this.stops(C.ball, dt, sf, cf, sx, sy); this.passes(dt, C.own, v); } const flies = !!full?.free && (short || C.vain || !!full.lone /* he pushes off and lands on the same legs as in vain: they keep out of the turf like those */), skim = skims(C.vain, C.clip); if (dt > 0 && (skim || lies)) this.remember(skim ? LIMBS : ARMS); if (dt > 0 && (!full || flies || full.press || full.rides || this.squats)) this.legsUp(full ? 0.01 : 0.002, flies && !skim ? dt : Infinity, skim || full?.name.startsWith('slide') ? Infinity : LIFTS.MOST); else { this.lifts.fill(0); this.sunk.fill(Infinity); } if (under >= 0 && (dt > 0 || this.fresh)) { lean(rig, under); for (const n of ARMS) { const i = rig.idx[n]; this.held[i].copy(rig.list[i].quaternion); } } if (full && (this.lieK > 0.05 || full.press) && dt > 0) { if (full.press) this.hold(sf, cf, sx, sy); this.armsUp(under); for (const n of ARMS) { const i = rig.idx[n]; this.held[i].copy(rig.list[i].quaternion); } } if (BEATEN.test(this.clip)) this.hem(); this.fresh = false; for (const s of [0, 1]) { const F = this.ft[s], q = rig.wp[rig.idx['foot' + SIDE[s]]], x = this.x + (q.x * cf + q.z * sf) * sx, y = q.y * sy, z = this.z + (q.z * cf - q.x * sf) * sx; if (dt > 0) { F.ux = (x - F.hx) / dt; F.uy = (y - F.hy) / dt; F.uz = (z - F.hz) / dt; } F.hx = x; F.hy = y; F.hz = z; }
  }
  /** as far as he is down in his crouch, and on the run his arms are free again, as in `locomotion`. Returns how much of it there is, 0..1 */
  private tighten(v: number, out: Pose) { const k = this.tight * smooth(0.1, 0.9, this.guard) * (1 - smooth(3.5, 6, v)); out[CH.arAL] -= TIGHT * k; out[CH.arAR] -= TIGHT * k; return k; }
  private tight = 0;
  /** Seconds into fall `c` he is drawn at. Told of it in the steps of the match, but drawn more often than that, he goes on falling in between: he does not stop for some pictures and then leap in a single one.
   *  A time that runs with the pictures, or stands still, is taken as it is */
  private clock(dt: number, c: Clip, t: number) {
    const K = this.fallen, same = c.free && KNOCKED.test(c.name) && c.name === this.clip && !this.fresh && dt > 0, went = t - K.raw; if (!same) { K.step = 0; K.still = false; } else if (went) { K.step = K.still && went > 1.5 * dt && went < 0.05 ? went : 0; K.still = false; } else K.still = true;
    K.raw = t; return (K.at = K.step ? clamp(K.at + dt, t - K.step, t) : t);
  }
  /** s into the movement for a ball at his chest he is drawn at. The match works out in every step when it will be there, and whatever he runs into on the way makes that leap: drawn at `t` all the same his trunk would be thrown back in
   *  a single picture. So he makes up for it bit by bit in the seconds that are `left`, and is in time for the ball. One that comes later than he thought he waits for, he does not go back */
  private nears(dt: number, t: number, left: number) { const late = t - this.upT - dt; return this.upT + dt + (late > 0 ? Math.min(late, dt * Math.min(SHIRT.HURRY, late / (Math.max(0, left) + dt))) : Math.max(late, -dt)); }
  /** the time he was told last, how far it had leapt when it last did, whether it has stood still since, and where he is drawn */ private fallen = { raw: 0, step: 0, still: false, at: 0 };
  /** Nobody celebrates quite like the next man: one arm of his leads, the other one comes a moment later, and he does not bend his elbows as far as it is drawn */
  private glee(c: Clip, t: number, out: Pose) {
    const a = this.seed % 1, b = (this.seed * 7) % 1, s = SIDE[a < 0.5 ? 0 : 1]; sampleClip(c, t - lerp(GLEE.LATE[0], GLEE.LATE[1], b), SECOND); for (const n of GLEE.ARM) out[CH[n + s]] = SECOND[CH[n + s]]; for (const n of SIDE) out[CH['foF' + n]] *= 1 - GLEE.LOOSE * ((a * 2) % 1);
  }
  /** Flight `c` after a ball at height `y` that only glove `one` goes for, and in vain: a little of his own in the other arm and the upper leg, see VARIES */
  private varies(c: Clip, t: number, one: 0 | 1, y: number, out: Pose) {
    const w = Math.sin(y * 12) * smooth(0.1, c.hit, t) * (1 - smooth(c.hit, c.hit + VARIES.FADES, t)); if (!w) return; const arm = SIDE[1 - one], leg = c.name.endsWith('_M') ? 'L' : 'R';
    out[CH['arF' + arm]] += VARIES.ARM * w; out[CH['arA' + arm]] += VARIES.OUT * w; out[CH['foF' + arm]] += VARIES.ELBOW * w; out[CH['thF' + leg]] += VARIES.THIGH * w; out[CH['shF' + leg]] += VARIES.KNEE * w;
  }
  /** Flight `c` after a middle ball that stays in front of him: the arm that does not reach goes out to his side, see SPREADS. Where his shoulders will be when the ball is there is known from the drawn pose, where he will be from the match */
  private spreads(dt: number, c: Clip, C: Cue, sf: number, cf: number, sx: number, sy: number, out: Pose) {
    const H = C.hit!, { wp, idx } = this.ghost(c), l = wp[idx.armL], r = wp[idx.armR], dx = H.x - C.x, dz = H.z - C.z, x = (dx * cf - dz * sf) / sx - (l.x + r.x) / 2, y = H.y / sy - (l.y + r.y) / 2 - AT_HIT[CH.lift] * (C.rise - 1), z = (dx * sf + dz * cf) / sx - (l.z + r.z) / 2, asks = smooth(...SPREADS.AHEAD, z / (Math.hypot(x, y, z) || 1));
    this.spread = this.fresh || C.clip !== this.clip ? asks : damp(this.spread, asks, SPREADS.SOON, dt); const n = SIDE[1 - H.one!], k = this.spread * smooth(...SPREADS.COMES, C.t) * (1 - smooth(...SPREADS.GOES, C.t)) * smooth(...SPREADS.TURNED, out[CH['arT' + n]]); for (const [q, v, pulls] of SPREADS.ARM) { const i = CH[q + n]; out[i] += (v + pulls * (C.t - c.hit) - out[i]) * k; }
  }
  /** how much of that he does, 0..1 */ private spread = 0;
  /** What his body carries along - his lean, the rival at his side, a blow, a trunk that has gone to a ball at his chest - is still where it was on the pitch when he faces another way by `a` in the next
   *  picture. He only sees it from there: the way he faces may turn, stop or turn back in a single step, his weight does not go round with it */
  private about(a: number) {
    if (!a) return; const turn = (x: number, z: number) => seen(a, x, z); for (const v of [this.bust, this.bustV, this.bustTo]) [v.x, v.z] = turn(v.x, v.z); [this.lx, this.lz] = turn(this.lx, this.lz); [this.bx, this.bz] = turn(this.bx, this.bz); [this.hx, this.hz] = turn(this.hx, this.hz); [this.kx, this.kz] = turn(this.kx, this.kz); [this.kvx, this.kvz] = turn(this.kvx, this.kvz); this.sway.about(turn);
  }
  /** On his legs his head goes after what he looks at, `r` radians to his own left, and it knows how fast that goes round him: a ball that rolls by he does not lose, and when his body has `turned` by
   *  so much underneath it stays where it was. Far round his neck gives less and less, and what is behind him he sees over the shoulder it went past, until it is well over on the other side */
  private regard(dt: number, r: number, turned: number) {
    const b = Math.abs(r); if (b < HEAD.BEHIND || !this.shoulder) this.shoulder = Math.sign(r) || 1; const d = (b < HEAD.BEHIND ? b : Math.PI) / DEG, a = this.shoulder * (d < HEAD.FREE ? d : HEAD.FREE + HEAD.REST * (1 - Math.exp((HEAD.FREE - d) / HEAD.REST)));
    if (this.fresh) { this.look = this.seenAt = a; this.lookV = this.ride = 0; return; } if (dt <= 0) return;
    const was = this.look - turned / DEG, along = (a - this.look) * turned > 0 && Math.abs(a - this.look) > 25 /* he turns to it with all of him: his neck does not hold him back */, turn = (HEAD.STILL * turned) / DEG;
    this.ride = damp(this.ride, (turn / dt) * (along ? 1 : smooth(HEAD.FREE, 80, -this.look * Math.sign(turned)) /* the end of his neck is near: he comes along softly before it stops him */), HEAD.RIDE, dt); const own = turn - this.ride * dt; this.look = clamp(this.look - own, -80, 80); this.seenAt -= own;
    const go = !along && Math.abs(a - this.seenAt) < 5 + 700 * dt ? (a - this.seenAt) / dt : 0 /* it is something else he looks at now */, x = this.look - (go ? this.seenAt : a), v = this.lookV - go, c = v + HEAD.QUICK * x, e = Math.exp(-HEAD.QUICK * dt); this.look = a + (x + c * dt) * e; this.lookV = go + (v - HEAD.QUICK * c * dt) * e; this.seenAt = a;
    const gone = this.look - was, m = HEAD.TOP * dt; if (Math.abs(gone) > m) { const back = gone - Math.sign(gone) * m; this.look = clamp(this.look - back, -80, 80); this.lookV -= back / dt; }      // his body goes round the same way: together they are no faster than a head can be
  }
  /** and so many of them it gets from a body that takes it along */ private ride = 0;
  /** degrees a second his head goes round, where the thing was in the last picture, the shoulder he sees it over (1 = his left), and the pose that was asked for then */ private lookV = 0; private seenAt = 0; private shoulder = 0; private told = newPose(); private sway = new Sway();
  /** a hard strike is the same movement drawn larger, back and through, a soft one is shorter. `swing` = where the boot is on its way as it is drawn, seen from the point where it meets the ball */
  private strike(c: Clip, C: Cue, out: Pose) {
    const R = this.ghost(c), i = R.idx['foot' + C.hit!.part], k = AT_HIT, g = lerp(C.hit!.force ?? 1, 1, smooth(c.hit + 0.12, c.dur, C.t)); this.swing.copy(R.wp[i]).negate(); for (let j = 0; j < NCH; j++) out[j] = k[j] + (out[j] - k[j]) * g; R.apply(out); this.swing.add(R.wp[i]);
    if (C.hit!.forced) this.reel(c, C.hit!.part === 'R' ? 1 : 0, C.hit!.forced * smooth(-0.01, 0.13, C.t - c.hit) * smooth(c.dur, c.dur - 0.34, C.t), out);
  }
  /** Struck without balance, `u` = how much of it is to be seen just now: his trunk goes back and over the standing leg, away from the ball, and bends the other way to stay up, both arms fly out, and leg `s` does not get through */
  private reel(c: Clip, s: number, u: number, out: Pose) {
    if (u < 0.01 || c.free) return; const m = -SD[s], k = SIDE[s], o = SIDE[1 - s]; out[CH.pitch] -= 9 * u; out[CH.roll] += 12 * m * u; out[CH.spS] -= 8 * m * u; out[CH.chS] -= 5 * m * u; out[CH.hdS] -= 5 * m * u; out[CH.spF] += 7 * u;
    out[CH['arA' + k]] += 34 * u; out[CH['arA' + o]] += 20 * u; out[CH['arF' + o]] -= 16 * u; for (const q of SIDE) out[CH['foF' + q]] -= 12 * u; out[CH['thF' + k]] *= 1 - 0.34 * u; out[CH['shF' + k]] += 22 * u;
  }
  /** a jump goes as high as the ball is: share of the drawn one that brings forehead or boot up to `y`. `brow` = where that is at the strike */
  private leap(c: Clip, part: string, y: number, ear = 0) { const R = this.ghost(c), hd = part === 'head', i = R.idx[hd ? 'head' : 'foot' + part], L = AT_HIT[CH.lift]; if (ear) { aside(AT_HIT, ear); R.apply(AT_HIT); } const b = (hd ? skull(this.brow, ear) : this.brow.set(0, -0.02, 0.08)).applyQuaternion(R.wq[i]).add(R.wp[i]), k = L > 0.05 ? clamp(1 + (y - b.y) / L, 0.12, 1.5) : 1; b.y += (k - 1) * L; return k; }
  private brow = new THREE.Vector3();
  /** The same for a ball at `y` that his upper glove `s` alone turns away: up until it is at the end of that arm over his head, and no higher, see LONE */
  private loft(c: Clip, s: number, y: number) { const R = this.ghost(c), [from, to] = LONE.HIGH, up = lerp(LONE.STEEP[0], LONE.STEEP[1], clamp01((y - from) / (to - from))) * this.span(R, s); return clamp(1 + (y - up - R.wp[R.idx['arm' + SIDE[s]]].y) / AT_HIT[CH.lift], ...LONE.JUMP); }
  /** m from shoulder `s` to the middle of a ball its glove turns away at the end of a long arm */
  private span(rig: Rig, s: number) { const { list: L, idx: I } = rig, n = SIDE[s]; return (L[I['fore' + n]].position.length() + L[I['hand' + n]].position.length()) * LONE.ARM + LONE.WRIST; }
  /** the unseen skeleton in the pose a clip has at its strike */
  private ghost(c: Clip) { const d = this.view.rig.defs; let R = GHOST.get(d); if (!R) GHOST.set(d, (R = new Rig(d))); R.apply(sampleClip(c, c.hit, AT_HIT)); return R; }
  /** height of the hips: the last one, its speed, what is still to go to the new one, and where the pose alone would have had them */ private hl = 0; private hs = 0; private ho = 0; private hv = 0; private yl = 0; /** the same height with what his standing leg has taken off it, how fast that goes up, m/s, and m/s both together may go up and down in this picture: Infinity = as they like */ private stood = 0; private climb = 0; private climbs = Infinity; private gives = Infinity; /** how much of their small wave his hips have on the run, 1 = forwards, and 1 = with steps as quick as his pace asks for */ private bob = 1; private calms = 1; /** how much of his lean the turf takes, 0 in the air */ private grip = 1; private back = false; /** which way he goes on the pitch, radians: while he turns back there is a moment without any */ private way = 0; /** how far into the clip he was, and seconds since he has begun what he is doing */ private ct = 0; private since = 0;
  private swing = new THREE.Vector3(); /** from the middle of his body to the ball at the strike */ private mx = 0; private mz = 0;
  /** a rival at his side. Shoulder into him with the elbow tucked in, the other arm out for balance, eyes level; whoever is being moved bends away over his hips; with the ball behind his body
   *  the arm on that side goes out to hold him off. A blow throws the whole trunk, arms up, and a spring brings it back. All of it follows the direction he is in, so front, side and back differ */
  private rival(dt: number, R: Rub | null, w: number, v: number, sf: number, cf: number, out: Pose) {
    const p = R ? R.press * w : 0, x = R ? R.x * cf - R.z * sf : 0, z = R ? R.x * sf + R.z * cf : 0, g = R ? R.hold * w : 0, jx = R ? (R.jx * cf - R.jz * sf) * w : 0, jz = R ? (R.jx * sf + R.jz * cf) * w : 0, to = (a: number, b: number, k: number) => (this.fresh ? b : damp(a, b, k, dt));
    this.bx = to(this.bx, x * p, 10); this.bz = to(this.bz, z * p, 10); this.seat = to(this.seat, 1 - smooth(3, 7, v), 7); this.be = to(this.be, R ? R.edge * p : 0, 8); this.dig = to(this.dig, R ? R.dig * p : 0, 14); this.hx = to(this.hx, x * g, 9); this.hz = to(this.hz, z * g, 9);
    if (this.fresh) this.kx = this.kz = this.kvx = this.kvz = 0; else for (let t = Math.min(dt, 0.1); t > 1e-5; t -= 1 / 90) { const h = Math.min(t, 1 / 90); this.kvx += ((jx - this.kx) * 300 - this.kvx * 17) * h; this.kvz += ((jz - this.kz) * 300 - this.kvz * 17) * h; this.kx += this.kvx * h; this.kz += this.kvz * h; }
    const a = hypot(this.bx, this.bz), h = hypot(this.hx, this.hz), j = hypot(this.kx, this.kz), kx = this.kx, kz = this.kz;
    if (this.upW > 0.01 && this.upClip?.name.startsWith('barge')) { const u = this.up[CH.roll] * this.upW * w; out[CH.nkS] -= u * 0.4; out[CH.hdS] -= u * 0.3; }      // his shoulder goes in, his head stays out of it
    if (a > 0.02) {
      const bx = this.bx, bz = this.bz, ux = bx / Math.max(a, 0.15), win = Math.max(0, this.be), lose = Math.max(0, -this.be), own = 1 - 0.6 * (this.upClip?.up === 2 ? this.upW : 0), tilt = (bx * 11 + ux * (5 * win - 17 * lose + 6 * this.dig)) * own, fwd = (bz > 0 ? bz * 10 : bz * 25 * this.seat) * own, sd = Math.abs(bx);      // a man at his back: he leans back against him, the more the slower they are
      out[CH.roll] += tilt; out[CH.spS] += (bx * 3 + ux * (2 * win - 6 * lose)) * own; out[CH.chS] += (bx * 4 + ux * (3 * win - 8 * lose)) * own; out[CH.hdS] -= tilt * 0.7; out[CH.nkS] -= tilt * 0.3; out[CH.pitch] += fwd + sd * 4; out[CH.spF] += a * 3; out[CH.hdF] -= fwd * 0.8 + sd * 5; out[CH.chT] -= bx * 9; out[CH.spT] -= bx * 3; out[CH.hdT] += bx * 6;
      for (const s of [0, 1]) { const q = SIDE[s], n = Math.max(0, bx * SD[s]) * own, m = Math.max(0, -bx * SD[s]) * own, L = lose * (m / a); out[CH['arA' + q]] += m * 16 + L * 28 - n * 7; out[CH['arF' + q]] = out[CH['arF' + q]] * (1 - n * 0.6 - m * 0.3) - n * 14; out[CH['foF' + q]] += n * 24 - m * 10 - L * 18; out[CH['clU' + q]] += n * 9; out[CH['clF' + q]] += n * 5; }
    }
    if (h > 0.02) {
      const l = smooth(-0.35, 0.35, this.hx / h), back = clamp01(-this.hz / h);
      for (const s of [0, 1]) { const q = SIDE[s], k = Math.min(1, h * 1.15) * (s ? 1 - l : l), set = (n: string, y: number) => { out[CH[n + q]] += (y - out[CH[n + q]]) * k; }; set('arA', lerp(50, 46, back)); set('arF', lerp(4, -38, back)); set('arT', 10); set('foF', lerp(40, 42, back)); set('haF', -14); out[CH['clU' + q]] += 6 * k; }
    }
    if (j > 0.02) {
      out[CH.roll] += kx * 22; out[CH.spS] += kx * 9; out[CH.chS] += kx * 7; out[CH.nkS] -= kx * 7; out[CH.hdS] -= kx * 13; out[CH.pitch] += kz * 20; out[CH.spF] += kz * 9; out[CH.chF] += kz * 4; out[CH.hdF] -= kz * 10;
      const wild = this.upClip?.up === 2 ? this.upW : 0;      // a stumble has its arms out already
      for (const s of [0, 1]) { const q = SIDE[s], hit = Math.max(0, -kx * SD[s]) / j; out[CH['arA' + q]] += (Math.min(1, j) * (24 - 18 * hit) + Math.max(0, kx * SD[s]) * 22) * (1 - wild); out[CH['arA' + q]] += (30 - out[CH['arA' + q]]) * hit * wild * smooth(0.05, 0.35, j);      /* the arm between the two of them stays down */ out[CH['arF' + q]] += Math.abs(kz) * 22; out[CH['foF' + q]] -= Math.min(1, j) * 20; }
    }
  }
  /** a hand on the other man, on his ribs or his upper arm and never in his face, exactly as far out as he really is: the arm that holds him off at his side, or a palm in the back of whoever shields the ball in front of him */
  private fend(dt: number, R: Rub, sf: number, cf: number, sx: number, sy: number) {
    const a = hypot(this.bx, this.bz), x = R.x * cf - R.z * sf, z = R.x * sf + R.z * cf, near = smooth(1.3, 1.1, R.d), side = armOut(R.hold) * smooth(-0.85, -0.4, z) * smooth(0.25, 0.6, Math.abs(x)), back = smooth(0.35, 0.7, a) * R.lean * smooth(0.55, 0.85, z), feel = R.arm * smooth(0.25, 0.6, Math.abs(x)) * smooth(-0.75, -0.35, z) /* he closes in on him: the hand is out before they touch */, s = x > (this.palm ? 0.15 : -0.15) ? 0 : 1, w = s === this.palm ? Math.max(near * Math.max(side, back), feel) : 0;
    // two men who bounce off each other: the hand comes, stays for a moment and goes, one hand after the other
    this.touch = this.fresh ? w : damp(this.touch, w, w > this.touch ? 11 : 6, dt); if (this.touch < 0.03) { this.palm = s; this.at.set(0, 0, 0); return; }
    if (w > 0.02) { const l = clamp(R.d - 0.25, 0.42, 0.72) /* no straight arm: whoever is still further away meets a bent one */; _a.set((x * l + (back > side ? SD[s] * 0.09 : 0)) / sx, (back > side ? 1.28 : 1.2) / sy, (z * l) / sx); if (this.at.y && !this.fresh) this.at.lerp(_a, 1 - Math.exp(-dt * 12)); else this.at.copy(_a); }
    const rig = this.view.rig, I = rig.idx, n = SIDE[this.palm]; if (this.at.y) rig.reach(I['arm' + n], I['fore' + n], I['hand' + n], this.at, ELBOW[this.palm], this.touch);
  }
  /** degrees arm `s` still has room for beside a man with the ball, see WING: what his shoulder and his own way of carrying his arms take of it is gone */
  private brim(s: number, out: Pose) {
    const { carriage: own, worn } = this.view.rig; return lerp(WING.INNER, WING.OUTER, smooth(WING.LEANS[0], WING.LEANS[1], -this.lx * SD[s])) - out[CH['clU' + SIDE[s]]] - (own ? (own.wide + own.up) * worn : 0);
  }
  /** which hand that is, how firmly it lies there and where */ private palm = 0; private touch = 0; private at = new THREE.Vector3(); /** arms out for balance */ private wing = [0, 0];
  /** a leg that has just left the turf (or changed its mind): the difference to the new movement dies away in the joints themselves */
  private dph = 0; /** his steps and the ball at his feet */ private ball = new OnBall(); /** cycles a second his legs go of their own accord */ private pace = 0; private dirX = 0; private dirZ = 1; private jump = false; private free = [false, false]; private jx: THREE.Vector3[] = []; private jv: THREE.Vector3[] = []; private held: THREE.Quaternion[] = [];
  /** no joint is faster than muscles allow, nor there from one frame to the next: whatever is left of a jump is spread over a few frames. `short` = he flies and the ball gets past him: his arms gather pace too, `vain` = he never gets there, see PUSHED */
  private tame(dt: number, short: boolean, vain: boolean) {
    const rig = this.view.rig, L = rig.list, I = rig.idx; let from = -1; if (dt <= 0 && !this.fresh) { this.again(); return; }
    if (skims(vain, this.clip) || (gropes(vain, this.clip) && this.since /* he begins it from where the last picture has shown him */)) for (const [i, q] of this.meant) this.held[i].copy(q); this.meant.clear();
    for (const s of [0, 1]) for (const n of LEG) {
      const i = I[n + SIDE[s]], q = L[i].quaternion, x = (this.jx[i] ??= new THREE.Vector3()), v = (this.jv[i] ??= new THREE.Vector3()), h = this.held[i]; if (this.fresh || !h) { x.set(0, 0, 0); v.set(0, 0, 0); continue; }
      if (this.free[s]) { turn(h, q, x); v.set(0, 0, 0); }
      if (x.lengthSq() + v.lengthSq() * 1e-3 > 1e-7 && this.settle(i, this.ft[s].aim || this.ft[s].lock ? 34 /* before it carries him it is done with what it did last */ : vain && this.ft[s].early ? PUSHED.SOON : 19, dt) && (from < 0 || i < from)) from = i;
    }
    this.free[0] = this.free[1] = false; for (const s of [0, 1]) for (const n of LEG) this.push[I[n + SIDE[s]]] = this.ft[s].lock || this.ft[s].aim ? 60 : lerp(6, 16, smooth(1, 5, this.vs));      // a leg that carries him answers to the ground alone, and one that is about to is braked for it
    const wn = SIDE[this.whip], wa = I['thigh' + wn] ?? -1, wb = I['shin' + wn] ?? -1, wc = I['foot' + wn] ?? -1;
    const late = this.clip.startsWith(LATE) && !this.fresh; for (const n of ARMS) { // a glove that was called too late gathers pace and comes to rest, it is not thrown from one place to the next
      const i = I[n], x = (this.jx[i] ??= new THREE.Vector3()), v = (this.jv[i] ??= new THREE.Vector3()), h = this.held[i]; if (!late || !h) { v.set(0, 0, 0); continue; } turn(h, L[i].quaternion, x); if (this.settle(i, EASY.SPRING, dt) && (from < 0 || i < from)) from = i;
    }
    const left = this.cup || !CLIPS[this.clip]?.free /* on his feet he beats it away as quickly as he would catch it */ ? this.left : Infinity, picks = this.upClip?.name === PICK && this.cup === 1 /* arms that come up with a ball set off with it at once, or one of them stays behind it */; for (let i = 1; i < L.length; i++) {
      const q = L[i].quaternion, h = (this.held[i] ??= q.clone()), c = Math.abs(q.dot(h)), a = c < 0.99999 ? 2 * Math.acos(c) : 0, top = (this.top[i] ??= TOP[L[i].name.replace(/[LR]$/, '')] ?? 14), w = i === wa || i === wb || i === wc ? WHIP : left < Infinity && ARMS.includes(L[i].name) ? clamp(a / (top * left), 1, HASTE) : 1, easy = late ? !(i in this.push) : short && ARMS.includes(L[i].name), all = this.clip || (picks && ARMS.includes(L[i].name)), m = Math.min(top * (easy ? EASY.TOP : all ? w : i in this.push ? STRIDE : RUN), (this.spd[i] ?? 0) + (easy ? EASY.PUSH : all ? 26 * w : this.push[i] ?? 5.5) * dt * 60) * dt; if (this.fresh) { h.copy(q); this.spd[i] = 0; continue; }
      this.spd[i] = Math.min(a, m) / dt; if (a > m) { h.slerp(q, m / a); q.copy(h); if (from < 0 || i < from) from = i; } else h.copy(q);
    }
    if (from >= 0) rig.fk(from);
  }
  /** A reflex begins bent forwards, his shoulders `S` still far in front of where they are when the ball comes in `t` seconds. His arms set off for where it will be seen from there; aimed from where
   *  his shoulders are now they would first go behind his head. The closer it gets the less of that is left */
  private ahead(B: THREE.Vector3, S: THREE.Vector3, t: number, rise: number) {
    const c = CLIPS[this.clip], R = this.ghost(c), I = R.idx, k = c.blend * t, d = _c.addVectors(R.wp[I.armL], R.wp[I.armR]).multiplyScalar(-0.5).add(S); d.y += AT_HIT[CH.lift] * (1 - rise); B.addScaledVector(d, this.rush * (1 - Math.exp(-k) * (1 + k)) /* as much as the pose still changes until then */);
  }
  /** 0..1: how much of a reflex this save over his head is, and seconds his arms have for it, this picture included */ private rush = 0; private left = Infinity;
  /** A boot that carries him comes to its place on the turf as fast as his joints can, and never goes away from it again, however quickly hips and knee turn above it: then the leg is laid from his hips
   *  to that boot. One that lies flat already is not pulled over the turf for that: it stands, and its spot comes to it. `run` = on his own feet, no clip moves them, or only the one that has the ball */
  private stay(dt: number, run: boolean, sf: number, cf: number, sx: number, sy: number) {
    const rig = this.view.rig, I = rig.idx; for (const s of [0, 1]) {
      const F = this.ft[s], n = SIDE[s], a = I['thigh' + n], b = I['shin' + n], c = I['foot' + n]; if (!run || !F.lock) { F.off = F.high = F.tilt = 9; F.level = false; continue; }
      const w = rig.wp[c], P = this.toLocal(F.x, F.y, F.z, sf, cf, sx, sy, _a), q = _q.setFromAxisAngle(Y, F.yaw - this.f).multiply(_q2.setFromAxisAngle(X, F.pit)); let ex = w.x - P.x, ez = w.z - P.z, d = hypot(ex, ez);
      if (F.off === 9) { const k = Math.min(1, TREAD.REST / (d || 1)), mx = (ex * cf + ez * sf) * sx * k, mz = (ez * cf - ex * sf) * sx * k; F.lx += mx; F.lz += mz; F.x += mx; F.z += mz; P.x += ex * k; P.z += ez * k; ex *= 1 - k; ez *= 1 - k; d *= 1 - k; }      // it has just come down, a little beside its spot: then that is where it stands, it is not dragged there
      const ey = w.y - P.y, u = Math.abs(ey), g = q.angleTo(rig.wq[c]), far = d > F.off + 1e-4 || u > F.high + 1e-4, turned = g > F.tilt + 1e-3; F.off = Math.min(F.off, d); F.high = Math.min(F.high, u); F.tilt = Math.min(F.tilt, g);
      { const k = F.off / Math.max(d, 1e-6); P.x += ex * k; P.y += ey * (F.high / Math.max(u, 1e-6)); P.z += ez * k; }      // that is where it will be seen, and `slips` = m it would slide there from the last picture beyond what it may
      const level = F.mode === 'gait' && Math.abs(F.pit) < TREAD.LEVEL, mx = this.x + (P.x * cf + P.z * sf) * sx - F.hx, mz = this.z + (P.z * cf - P.x * sf) * sx - F.hz, m = hypot(mx, mz), rests = level && F.level, slips = rests ? m - TREAD.DRAG * dt : 0, holds = slips > 1e-5; F.level = level;
      if (holds) { const x = (-mx * slips) / m, z = (-mz * slips) / m; F.lx += x; F.lz += z; F.x += x; F.z += z; P.x += (x * cf - z * sf) / sx; P.z += (x * sf + z * cf) / sx; }
      if (!far && !turned && !holds) continue; q.slerp(rig.wq[c], F.tilt / Math.max(g, 1e-6)); if (far || holds) rig.reach(a, b, c, P, KNEE);
      if (rests && hypot(this.x + (w.x * cf + w.z * sf) * sx - F.hx, this.z + (w.z * cf - w.x * sf) * sx - F.hz) > TREAD.DRAG * dt + 1e-5) this.tiptoe(F, s, q, dt, sf, cf, sx, sy);      // the leg does not get there and pulls it along all the same
      rig.wq[c].copy(q); rig.local(c); rig.fk(I['toe' + n]); for (const i of [a, b, c]) this.held[i].copy(rig.list[i].quaternion);
    }
  }
  /** Boot `s` lies flat, and his leg has become too short for that: it is not dragged over the turf. Its toes stay where the last picture had them and the heel comes up, no faster than a boot rolls. From there on `feet` knows of it.
   *  `q` = how the boot is held, that turns with it */
  private tiptoe(F: Foot, s: number, q: THREE.Quaternion, dt: number, sf: number, cf: number, sx: number, sy: number) {
    const rig = this.view.rig, I = rig.idx, n = SIDE[s], a = I['thigh' + n], e = I['toe' + n], was = F.pit, [ox, , oz] = this.pivot(0, 0, F.lyaw, was, sx, sy); F.lx = F.hx - ox; F.lz = F.hz - oz; F.ox = F.oy = F.oz = F.opit = 0;
    const up = onToes(TREAD.LEVEL, (p) => this.lacks(F, rig.wp[a], p, 0, sf, cf, sx, sy)); F.pit = Math.max(TREAD.LEVEL, Math.min(up, Math.max(was, 0) + TREAD.ROLLS * dt)); [F.x, F.y, F.z] = this.pivot(F.lx, F.lz, F.lyaw, F.pit, sx, sy); F.tips = true; F.level = false;
    rig.reach(a, I['shin' + n], I['foot' + n], this.toLocal(F.x, F.y, F.z, sf, cf, sx, sy, _a), KNEE); q.multiply(_q2.setFromAxisAngle(X, F.pit - was)); rig.list[e].quaternion.multiply(_q2.setFromAxisAngle(X, Math.max(was, 0) - F.pit)); this.held[e].copy(rig.list[e].quaternion);
  }
  /** m the leg below hip `H` is too short for boot `F` to stand on its place with its heel up by `pit`, once his hips have gone down by `low` m for it */
  private lacks(F: Foot, H: THREE.Vector3, pit: number, low: number, sf: number, cf: number, sx: number, sy: number) {
    const [x, y, z] = this.pivot(F.lx, F.lz, F.lyaw, pit, sx, sy), P = this.toLocal(x, y, z, sf, cf, sx, sy, _b); P.y += low; return P.distanceTo(H) - 0.85;
  }
  /** joint `i` is `jx` away from where it belongs and turns at `jv`: a little nearer, like a weight on a spring. Returns whether that has moved it */
  private settle(i: number, om: number, dt: number) { const x = this.jx[i], v = this.jv[i], e = Math.exp(-om * dt); _a.copy(v).addScaledVector(x, om); x.addScaledVector(_a, dt).multiplyScalar(e); v.addScaledVector(_a, -om * dt).multiplyScalar(e); const a = x.length(); if (a <= 1e-4) return false; this.view.rig.list[i].quaternion.premultiply(_q.setFromAxisAngle(_b.copy(x).divideScalar(a), a)); return true; }
  /** Along the turf it is the turf that has the last word on boots, knees and hands, but only in the picture. Their joints go on from where they were without it, see `tame`: if they went on from where it has lifted them to, they would
   *  be pushed back from the same spot in every picture and hang there, the longer the more pictures there are. The arm he lies on when he only gropes for a ball is held up by the turf all the time: there it goes for his arms */
  private remember(limbs: string[]) { const { list, idx } = this.view.rig; for (const n of limbs) this.meant.set(idx[n], list[idx[n]].quaternion.clone()); }
  private meant = new Map<number, THREE.Quaternion>();
  /** time stands still: exactly the picture of the last frame */
  private again() { const rig = this.view.rig; for (let i = 1; i < rig.list.length; i++) if (this.held[i]) rig.list[i].quaternion.copy(this.held[i]); rig.fk(); }
  /** which leg strikes right now, -1 = none */ private whip = -1; private top: number[] = []; private spd: number[] = []; private push: number[] = []; private vs = 0;

  /** whoever lies rests on hip and shoulder; nobody hovers on one hand. `props` = a clip that gets up over hands and knee: with his trunk high above that knee he does not lie any more, however level his back is. `up` = 0..1: how far he is pushing himself off the turf already. It lets go of him bit by bit then, not later and all at once. `pad` = m he lies higher than that */
  private lie(dt: number, lift: number, props: boolean, up: number, pad: number) {
    const rig = this.view.rig, I = rig.idx, h = rig.wp[I.hips], n = rig.wp[I.neck], sy = Math.abs(n.y - h.y) / (h.distanceTo(n) || 1), k = smooth(0.52, 0.24, sy) * (1 - smooth(0.03, 0.25, lift)) * (props ? smooth(0.32, 0.14, rig.lowest(1) - lift) : 1) * (1 - up); this.lieK = this.fresh ? k : damp(this.lieK, k, k > this.lieK ? 30 : lerp(16, 45, up), dt);
    if (this.lieK < 0.01) { this.lieA = 0; return; } const a = rig.slope(_a) * this.lieK; this.lieA = this.fresh ? a : damp(this.lieA, a, 20, dt); if (Math.abs(this.lieA) > 0.002) rig.sinkTowards(_a, this.lieA);
    rig.shift(0, lift + pad * this.lieK - lerp(rig.lowest(3), rig.lowest(1), this.lieK), 0);
  }
  /** legs of a falling or lying body: never below the turf, and they sink onto it when nothing holds them up */
  private legsDown(dt: number) {
    const rig = this.view.rig, I = rig.idx, k = smooth(0.75, 1, this.lieK), kn = [rig.wp[I.shinL], rig.wp[I.shinR]], an = [rig.wp[I.footL], rig.wp[I.footR]];
    for (const s of [0, 1]) {
      const n = SIDE[s], a = I['thigh' + n], b = I['shin' + n], c = I['foot' + n], e = I['toe' + n]; if (this.ft[s].lock) { this.droop[s] = 0; continue; }
      let lo = Math.min(rig.lowest(2, b), rig.lowest(2, c), rig.lowest(2, e)), want = 0;
      if (k > 0) { const o = 1 - s, H = rig.wp[a], P = an[s], near = Math.min(hypot(kn[s].x - kn[o].x, kn[s].z - kn[o].z), hypot(an[s].x - an[o].x, an[s].z - an[o].z)), rest = an[s].y > an[o].y && near < 0.17 ? 0.13 : 0.01, L = Math.max(0.3, hypot(P.x - H.x, P.z - H.z)); want = Math.asin(clamp((lo - rest) / L, 0, 0.75)) * k; }
      this.droop[s] = this.fresh ? want : damp(this.droop[s], want, want > this.droop[s] ? 8 : 14, dt);
      if (this.droop[s] > 0.004) { const H = rig.wp[a], P = an[s]; _a.set(P.x - H.x, 0, P.z - H.z); if (_a.lengthSq() > 0.01) { _a.normalize(); rig.wq[a].premultiply(_q.setFromAxisAngle(_b.set(_a.z, 0, -_a.x), this.droop[s])); rig.local(a); rig.fk(a + 1); lo = Math.min(rig.lowest(2, b), rig.lowest(2, c), rig.lowest(2, e)); } }
      const f = Math.min(rig.lowest(2, c), rig.lowest(2, e)); if (f < 0) { _q.copy(rig.wq[c]); rig.reach(a, b, c, _a.copy(rig.wp[c]).setY(rig.wp[c].y - f), KNEE); rig.wq[c].copy(_q); rig.local(c); rig.fk(e); }
      if (rig.wp[b].y < 0.058) { _q.copy(rig.wq[c]); rig.swivel(a, b, c, 0.058); rig.wq[c].copy(_q); rig.local(c); rig.fk(e); } void lo;
    }
  }
  /** he has dropped faster than his legs could fold, or a leg that changes its mind is slower than he is: they bend as far as it takes, no boot is under the turf by more than `slack`, and one that swings is lifted over the grass.
   *  `gently` = seconds since the last picture for somebody who flies: his legs come out of the turf bit by bit, a knee is not thrown round. But they do not get any deeper into it either: what his hips have fallen since the last picture
   *  the turf takes off them at once. Infinity = all of it at once. `high` = m a boot comes up at most, see MOST */
  private legsUp(slack: number, gently: number, high: number) {
    const rig = this.view.rig, I = rig.idx, flies = gently < Infinity, D = this.sunk; for (const s of [0, 1]) { const n = SIDE[s], a = I['thigh' + n], b = I['shin' + n], c = I['foot' + n], e = I['toe' + n], up = this.ft[s].up, low = () => Math.min(rig.lowest(2, c), rig.lowest(2, e)) - up, deep = low(); if (deep > -slack && rig.wp[b].y > 0.045) { this.lifts[s] = Math.max(0, this.lifts[s] - 4 * gently); D[s] = Math.max(0, -deep); D[s + 2] = 0; continue; }
      const since = (this.lifts[s] = Math.min(1, this.lifts[s] + gently)), most = flies ? since : Infinity, lo = Math.max(-high, Math.min(0, deep + D[s]) - LIFTS.BOOT * most, deep), seat = flies ? 0.0625 : 0.04, kept = 0.058 - D[s + 2]; _q.copy(rig.wq[c]); if (lo < 0) { const H = rig.wp[a], P = _a.copy(rig.wp[c]), l = hypot(P.x - H.x, P.z - H.z) || 1, k = Math.max(1, Math.sqrt(Math.max(0, seat - (P.y - lo - H.y) ** 2)) / l) /* a heel stops at the seat */; rig.reach(a, b, c, P.set(H.x + (P.x - H.x) * k, P.y - lo, H.z + (P.z - H.z) * k), KNEE); }
      if (flies && rig.wp[b].y < kept) rig.swivel(a, b, c, kept, LIFTS.KEEPS * gently); if (rig.wp[b].y < 0.058) rig.swivel(a, b, c, Math.min(0.058, rig.wp[b].y + 0.12), LIFTS.KNEE * most); rig.wq[c].copy(_q); rig.local(c); rig.fk(e); for (const i of [a, b, c]) this.held[i].copy(rig.list[i].quaternion); D[s] = Math.max(0, -low()); D[s + 2] = Math.max(0, 0.058 - rig.wp[b].y); }
  }
  /** He lies on his side after a flight in vain: the lower leg of his shorts would be in the turf by more than the grass is high. That knee comes up a little, about the line from hip to ankle. Hip and boot stay where they are, and so does all the
   *  rest of him. It only looks at how he lies in this picture, nothing of it is kept for the next one: the same in slow motion and in a replay that stands still */
  private hem() {
    const rig = this.view.rig, I = rig.idx; for (const n of SIDE) {
      const a = I['thigh' + n], b = I['shin' + n], c = I['foot' + n], H = rig.wp[a], K = rig.wp[b], level = hypot(K.x - H.x, K.z - H.z) / (H.distanceTo(K) || 1) /* an upright thigh has its cloth beside it, not below */;
      const low = lerp(H.y, K.y, HEM.AT) - HEM.THICK * level + HEM.SINKS; if (low >= 0) continue; _q.copy(rig.wq[c]); rig.swivel(a, b, c, K.y - low / HEM.AT, HEM.MOST); rig.wq[c].copy(_q); rig.local(c); rig.fk(I['toe' + n]);
    }
  }
  /** seconds each leg of somebody who flies has been on its way out of the turf */ private lifts = [0, 0]; /** m both boots and then both knees were in it in the last picture. Infinity = nobody has looked */ private sunk = [Infinity, Infinity, Infinity, Infinity];
  /** Hands that hold him up lie flat on the turf below where the pose has them. As long as he slides they are dragged along, then they stay on their spot and he gets up over them */
  private brace(dt: number, clip: Clip, C: Cue, sf: number, cf: number, sx: number, sy: number) {
    const rig = this.view.rig, I = rig.idx, v = hypot(C.vx, C.vz), drag = smooth(BRACE.HOLD, BRACE.SLIDE, v); for (const s of [0, 1]) {
      const n = SIDE[s], b = I['fore' + n], c = I['hand' + n], w = pressing(clip.press, s, C.t), H = rig.wp[c], P = this.palmed[s]; P.firm = w === 1; if (w <= 0) { P.on = false; continue; }
      const x = this.x + (H.x * cf + H.z * sf) * sx, z = this.z + (H.z * cf - H.x * sf) * sx, k = !P.on ? 1 : P.firm ? Math.min(drag, ((v + BRACE.OWN) * dt) / (hypot(x - P.x, z - P.z) || 1)) : drag; P.on = true; P.x += (x - P.x) * k; P.z += (z - P.z) * k;
      rig.reach(I['arm' + n], b, c, this.toLocal(P.x, BRACE.WRIST, P.z, sf, cf, sx, sy, _a), ELBOW[s], w); if (w === 1) { const dx = H.x - _a.x, dz = H.z - _a.z; P.x += (dx * cf + dz * sf) * sx; P.z += (dz * cf - dx * sf) * sx; } /* his own weight has pushed it off its spot: then it stays where it is, it does not slide back */ rig.wq[c].slerp(flat(_q, _b.subVectors(H, rig.wp[b]), SD[s]), w); rig.local(c);
    }
  }
  /** where on the pitch each of them lies, `firm` = with all the weight it takes */ private palmed = [{ on: false, firm: false, x: 0, z: 0 }, { on: false, firm: false, x: 0, z: 0 }];
  /** an arm that is slower than he is does not pull its palm off that spot, he gives way in the elbow */
  private hold(sf: number, cf: number, sx: number, sy: number) {
    const rig = this.view.rig, I = rig.idx; for (const s of [0, 1]) {
      const n = SIDE[s], c = I['hand' + n], P = this.palmed[s]; if (!P.on || !P.firm) continue; const T = this.toLocal(P.x, BRACE.WRIST, P.z, sf, cf, sx, sy, _a).sub(rig.wp[c]).clampLength(0, BRACE.GIVE).add(rig.wp[c]);
      _q.copy(rig.wq[c]); rig.reach(I['arm' + n], I['fore' + n], c, T, ELBOW[s]); rig.wq[c].copy(_q); rig.local(c);
    }
  }
  /** Two who meet shoulder to shoulder leave no room for a forearm between them: what of it would be inside the other man stays on his own side of that one's shirt. A hand that swings past in front of him begins to give way before it gets there */
  private armroom(foe: THREE.Vector4[], sf: number, cf: number, sx: number, sy: number) {
    const rig = this.view.rig, I = rig.idx, T = this.toLocal(foe[3].x, 0, foe[3].z, sf, cf, sx, sy, _a), d = hypot(T.x, T.z) || 1, nx = T.x / d, nz = T.z / d; for (const s of [0, 1]) {
      const n = SIDE[s], c = I['hand' + n], E = rig.wp[I['fore' + n]], H = rig.wp[c]; let out = 0;
      for (const f of foe) { const F = this.toLocal(f.x, f.y, f.z, sf, cf, sx, sy, _c), r = f.w / sx + FOREARM.THICK; for (const u of FOREARM.AT) { const p = _b.copy(E).lerp(H, u).sub(F), on = p.x * nx + p.z * nz, h2 = Math.max(0, p.lengthSq() - on * on), in_ = on + Math.sqrt(Math.max(0, r * r - h2)); if (in_ > 0) out = Math.max(out, (in_ * smooth(r + FOREARM.NEAR, r, Math.sqrt(h2))) / Math.min(1, u)); } }
      const O = rig.wp[I.spine]; out = Math.min(out, (H.x - O.x) * nx + (H.z - O.z) * nz - FOREARM.OWN); if (out > 1e-4) rig.reach(I['arm' + n], I['fore' + n], c, _b.set(H.x - nx * out, H.y, H.z - nz * out), ELBOW[s]);
    }
  }
  /** hands and elbows push against the turf instead of diving into it. `but` = the arm that `lean` sees to, -1 = none */
  private armsUp(but: number) {
    const rig = this.view.rig, I = rig.idx; for (const s of [0, 1]) { if (s === but) continue; const n = SIDE[s], a = I['arm' + n], b = I['fore' + n], c = I['hand' + n], h = rig.lowest(4, c); if (h < 0) rig.reach(a, b, c, _a.copy(rig.wp[c]).setY(rig.wp[c].y - h), ELBOW[s]); if (rig.wp[b].y < 0.045) { _q.copy(rig.wq[c]); rig.swivel(a, b, c, 0.045); if (this.palmed[s].on) { rig.wq[c].copy(_q); rig.local(c); } /* a palm that holds him stays flat when the elbow gives way */ } }
  }

  /** He lies on his lower arm after a flight in vain. When all of him is where it belongs his gloves are still moved out of his face (headhold.ts), and an elbow that rests on the turf goes down with its glove, right into it. So the turf has the
   *  last word once more: the elbow gives way to the side until it lies on the grass again. The glove stays where it is and keeps the way it lies, it only comes up if it is in the turf itself. In the air there is nothing to do */
  private propped() {
    const rig = this.view.rig, I = rig.idx; for (const s of [0, 1]) {
      const n = SIDE[s], a = I['arm' + n], b = I['fore' + n], c = I['hand' + n], h = rig.lowest(4, c); if (h >= 0 && rig.wp[b].y >= 0.045) continue;
      _q.copy(rig.wq[c]); if (h < 0) rig.reach(a, b, c, _a.copy(rig.wp[c]).setY(rig.wp[c].y - h), ELBOW[s]); if (rig.wp[b].y < 0.045) rig.swivel(a, b, c, 0.045); rig.wq[c].copy(_q); rig.local(c);
    }
  }
  /** he is in such a flight, or on the turf after it */ private props = false;

  /** world point into character space */
  private toLocal(x: number, y: number, z: number, sf: number, cf: number, sx: number, sy: number, o: THREE.Vector3) { const dx = x - this.x, dz = z - this.z; return o.set((dx * cf - dz * sf) / sx, y / sy, (dx * sf + dz * cf) / sx); }

  /** on his line: is it this boot's turn? The one on the side he goes to opens first, the other one comes after it, never past it and never closer */
  private sidestep(F: Foot, O: Foot, s: number, C: Cue, away: number, sf: number, cf: number, sx: number) {
    if (away > 0) return away > LINE.OPEN && ((F.lx - O.lx) * cf - (F.lz - O.lz) * sf) * SD[s] > 2 * LINE.WIDE * sx + LINE.OPEN; return -away > LINE.FAR || (-away > LINE.NEAR && (C.vx * cf - C.vz * sf) * SD[s] > LINE.GOES);
  }
  private feet(dt: number, C: Cue, clip: Clip | null, v: number, rel: number, side: number, back: boolean, D: number, sf: number, cf: number, sx: number, sy: number, time: number) {
    const rig = this.view.rig, hipW = this.f + this.pose[CH.yaw] * DEG, still = !clip && v < 0.5 && C.wish < 0.16; this.idleT = still ? this.idleT + dt : 0; const idle = !clip && (this.idleT > 0.05 || (v < 0.12 && hypot(this.ax, this.az) < 6 && !(this.risen > 0.2 && C.wish >= 0.16) /* a man who turns back or runs off from the turf is slow for a moment, he does not stand */) || C.turn || C.line), mode = clip ? clip.name : idle ? 'idle' : 'gait', gd = this.guard;
    if (mode === 'gait' && this.legs === 'idle') { const r = wrapPi(Math.atan2(C.vx, C.vz) - hipW), lead = Math.sin(r) > 0.25 ? 0 : Math.sin(r) < -0.25 ? 1 : this.ft[0].x * Math.sin(this.f) + this.ft[0].z * Math.cos(this.f) < this.ft[1].x * Math.sin(this.f) + this.ft[1].z * Math.cos(this.f) ? 0 : 1; if (!C.own) { this.ph = (D + 0.02 + lead * 0.5) % 1; this.jump = true; } }
    this.legs = mode; const kicks = clip && C.plant && C.hit!.dt > -0.01 ? (C.hit!.part === 'R' ? 1 : 0) : -1, go = this.reached; if (kicks < 0 || this.fresh) this.drawBack(dt); rig.shift(go.x, 0, go.z); let need = 0; const T: { s: number; x: number; y: number; z: number; yaw: number; pit: number; w: number; free: boolean; /** how far this leg is up for a ball out of the air, 0..1 */ air: number; /** a keeper's boot beside him: how much his ankle has to say, 0..1, see `alongShin` */ led: number }[] = [];
    for (const s of [0, 1]) {
      const F = this.ft[s], iF = rig.idx['foot' + SIDE[s]], p = rig.wp[iF], fz = _a.set(0, 0, 1).applyQuaternion(rig.wq[iF]), hy = this.pose[CH.yaw] * DEG, pitFk = Math.atan2(-fz.y, fz.x * Math.sin(hy) + fz.z * Math.cos(hy)), out = SD[s] * (lerp(9, this.st.toe, smooth(0.5, 3, v)) + gd * 8) * DEG; let x = 0, y = 0, z = 0, yaw = hipW + out, pit = pitFk, lock = false; if (this.fresh || C.hit?.part !== SIDE[s] || C.hit.dt > 0) F.gone = 0; const high = C.hit?.thigh || C.hit?.boot, rc = !clip && C.hit?.part === SIDE[s] ? (1 - F.gone) * (C.hit.dt > 0 ? smooth(0.23, 0.02, C.hit.dt) : C.hit.boot ? smooth(-0.32, -0.13, C.hit.dt) : smooth(-0.24, high ? -0.08 : -0.05, C.hit.dt)) * (1 - smooth(4.5, 7.5, v) * (high ? 0.1 : 0.6)) : 0, fm = rc > 0 ? 'recv' : mode, began = F.mode !== fm, hits = !!clip && C.hit?.part === SIDE[s], bears = !!clip?.rides && s === (clip.name.endsWith('_M') ? 1 : 0) /* the other boot sends the ball on, this one carries him */; let stands = 0, up = 0, air = high ? rc : 0, ankled = 0;
      const world = (lx: number, lz: number) => { x = this.x + (lx * cf + lz * sf) * sx; z = this.z + (-lx * sf + lz * cf) * sx; };
      if (began || this.fresh) F.tips = false;
      if (this.fresh) { world(p.x, p.z); F.hx = x; F.hy = p.y * sy; F.hz = z; F.x = x; F.z = z; F.y = p.y * sy; F.yaw = yaw; F.pit = pitFk; F.ox = F.oy = F.oz = F.oyaw = F.opit = 0; F.lock = F.early = false; F.step = -1; F.rel = 1; F.mode = mode; F.ux = C.vx; F.uy = 0; F.uz = C.vz; if (clip?.rides) F.aim = false; }
      if (clip) {
        const swept = skims(C.vain, C.clip) && C.t >= PUSHED.LOW, plant = swept || (C.behind && clip.free) ? undefined : clip.plant /* he is thrown off his feet: no boot holds him back */, st = plant?.find((q) => q[0] === s && q[4] && C.t < q[1]), k = !F.early && plant?.find((q) => q[0] === s && C.t >= q[1] && C.t < q[2]); if (F.mode !== mode) { if (clip.rides) F.aim = bears && !F.lock && v > 1 && (F.hx - this.x) * C.vx + (F.hz - this.z) * C.vz + v * v * dt > 0 /* in the air, and in front of his hips: it comes down now. One behind them swings through as it is drawn */; if (hits || C.plant || (bears && F.aim)) { /* both legs start from where they really are, with nothing left over in the joints */ F.x = F.hx; F.y = F.hy; F.z = F.hz; for (const n of LEG) { const i = rig.idx[n + SIDE[s]]; this.jx[i]?.set(0, 0, 0); this.jv[i]?.set(0, 0, 0); } } F.early = false; F.flat = 1; F.fyaw = F.yaw; F.fpit = F.pit; F.sx = F.x; F.sz = F.z; F.syaw = F.yaw; F.sT = C.t; F.left = Math.max(0.04, C.hit ? C.hit.dt : 0); F.step = -1; if (bears && F.aim) this.comesDown(F, s, C, dt, rig.wp[rig.idx['thigh' + SIDE[s]]], hy, sf, cf, sx); } if (swept) F.early = true; world(p.x, p.z); y = p.y * sy; yaw = NaN;
        if (C.plant && !F.early && s === (C.hit?.part === 'R' ? 0 : 1) && C.hit!.dt > -0.20) { // the standing foot goes beside the ball and stays there
          const q = clamp01((F.left - C.hit!.dt) / Math.max(0.04, F.left - 0.045)), e = smooth(0, 1, q), k = this.short; stands = Math.max(0.01, e); let bx = C.plant.x, bz = C.plant.z;
          if (k > 0) { const H = rig.wp[rig.idx['thigh' + SIDE[s]]], A = this.far, u = 1 - 0.4 / (hypot(A.x, A.z) || 1); world(H.x - go.x + A.x * u, H.z - go.z + A.z * u); bx = lerp(bx, x + C.vx * C.hit!.dt, k); bz = lerp(bz, z + C.vz * C.hit!.dt, k); }      // too far away for that: it stays behind his hips and pushes them there, the other leg reaches out
          if (q < 1) { x = lerp(F.sx, bx, e); z = lerp(F.sz, bz, e); yaw = F.syaw + wrapPi(C.plant.yaw - F.syaw) * e; y = 0.088 * sy + Math.sin(q * Math.PI) * 0.09; pit = lerp(0.5, -0.12, q); F.lock = false; } else { lock = true; pit = smooth(-0.02, -0.2, C.hit!.dt) * 0.75; if (!F.lock) { F.lock = true; F.lx = bx; F.lz = bz; F.lyaw = C.plant.yaw; } }
        } else if (bears && (F.lock || F.aim)) {
          const left = F.left + F.sT - C.t; if (F.aim && left < 1e-6) { F.aim = false; F.lock = true; F.lx = F.tx; F.lz = F.tz; F.lyaw = F.yaw; }
          if (F.aim) { // still on its way down to its spot, see `comesDown`
            const went = F.left - left; pit = (F.fpit * left) / F.left; yaw = F.syaw + wrapPi(hipW + out - F.syaw) * smooth(0, F.left, went); x = alight(F.sx, F.vx, F.tx, F.left, went); z = alight(F.sz, F.vz, F.tz, F.left, went); y = Math.max(alight(F.sy, F.vy, 0.088 * sy, F.left, went), this.pivot(0, 0, 0, pit, sx, sy)[1] + TREAD.CLEAR * smooth(0, 0.05, left));
          } else { // it stays where it stands and rolls over its toes, the further he is past it the higher its heel. When his leg gets no longer it leaves the turf
            const H = rig.wp[rig.idx['thigh' + SIDE[s]]], past = ((this.x - F.lx) * C.vx + (this.z - F.lz) * C.vz) / (v || 1), heel = clamp(TREAD.ROLL * smooth(0, TREAD.STAYS, past), past > 0 ? F.pit : F.pit - TREAD.ROLLS * dt, peel(F.pit, dt)), up = past > 0 ? heelUp(heel, (a) => this.lacks(F, H, a, 0, sf, cf, sx, sy)) : heel; if (up < 9) { lock = true; pit = up; } else { F.lock = false; F.rel = 0; }
          }
        } else if (st) { // one quick step towards the ball before he goes
          const q = clamp01((C.t - F.sT) / Math.max(0.04, st[1] - F.sT)), e = smooth(0, 1, q); x = F.sx + cf * SD[s] * st[4]! * e; z = F.sz - sf * SD[s] * st[4]! * e; y = 0.088 * sy + Math.sin(q * Math.PI) * 0.07; yaw = F.syaw + SD[s] * 0.35 * Math.sign(st[4]!) * e; pit = 0; F.lock = false; F.flat = 1; F.fyaw = yaw;
        } else if (k) { lock = true; pit = k[3] ? smooth(k[2] - 0.12, k[2], C.t) * k[3] * DEG : Math.max(0, pitFk) * 0.6; if (!F.lock) { F.lock = true; F.lyaw = F.flat > 0.5 ? F.fyaw : F.yaw; const [ax, , az] = clip.press ? this.pivot(0, 0, F.lyaw, F.pit, sx, sy) : [0, 0, 0]; F.lx = F.x - ax; F.lz = F.z - az; /* he gets up on it: it comes down toes first and they stay where they have touched, only the heel sinks */ F.rel = 0; } if (clip.press) pit = Math.max(pit, F.pit - ROLL * dt); if (C.turn) { const dy = wrapPi(hipW + out - F.lyaw); if (Math.abs(dy) > TWIST) F.lyaw += dy - Math.sign(dy) * TWIST; } } else { if (F.lock) F.rel = 0; F.lock = false; }
      } else if (rc > 0 && high) { // out of the air: thigh, inside of the boot or instep against the skin of the ball
        const H = C.hit!, B = this.toLocal(H.x, H.y, H.z, sf, cf, sx, sy, _b), P = rig.wp[rig.idx['thigh' + SIDE[s]]]; let tx = 0, ty = 0, tz = 0, a = hy, q = 0.45; if (H.thigh) [tx, ty, tz] = this.thighAnkle(B, P, sx); else [tx, ty, tz, a, q] = this.boot(s, H.boot!, B, Math.atan2(H.dx, H.dz) - this.f, hy);
        world(lerp(p.x, tx, rc), lerp(p.z, tz, rc)); y = Math.max(lerp(p.y, ty, rc), 0.088) * sy; yaw += wrapPi(this.f + a - yaw) * rc; pit = lerp(pitFk, q, rc); F.lock = false; F.step = -1; F.early = false;
      } else if (rc > 0) { // takes the ball: inside of the foot against a pass
        const H = C.hit!, cu = H.dt < 0 ? 1 : 0; world(p.x, p.z); y = Math.max(p.y * sy, 0.088 * sy); const ty = Math.max(0.10, H.y - 0.02), tx = H.x - H.dx * 0.12, tz = H.z - H.dz * 0.12; x = lerp(x, tx, rc); z = lerp(z, tz, rc); y = lerp(y, ty + (1 - rc) * 0.05 * (1 - cu), rc); yaw += SD[s] * 0.85 * rc; pit = lerp(pitFk, -0.12, rc); F.lock = false; F.step = -1; F.early = false; air = rc * smooth(0.15, 0.35, H.y); if (air) this.kneeUp(s, this.toLocal(x, y, z, sf, cf, sx, sy, _b), CATCHES.KNEE);      // the higher it bounces the more of his leg goes up with that boot
      } else if (idle) {
        F.early = F.aim = false /* a swing the run has left unfinished is over: whatever he does next, this boot may carry him again */; const wide = C.line ? LINE.WIDE : lerp(0.118, C.keeper ? 0.215 : 0.185, gd), stag = (1 - gd * 0.6) * 0.055 * (this.seed % 2 > 1 ? 1 : -1) * SD[s], c = Math.cos(hy), q = Math.sin(hy), ix = SD[s] * wide * c + stag * q, iz = -SD[s] * wide * q + stag * c; world(ix, iz); if (!F.lock && F.step < 0) { F.lx = F.x; F.lz = F.z; F.lyaw = F.yaw; }
        if (C.turn && C.hit) { x += C.vx * 0.05; z += C.vz * 0.05; const bx = x - C.hit.x, bz = z - C.hit.z, d = hypot(bx, bz) || 1, k = Math.max(0, 0.34 - d) / d; x += bx * k; z += bz * k; }      // the other foot has the ball: this one keeps clear of it and lands where he will be
        const O = this.ft[1 - s]; if (C.line) { const on = Math.max(0, (C.vx * cf - C.vz * sf) * SD[s]) * LINE.AHEAD, d = SD[s] * (O.lock ? Math.max(on, LINE.CLOSE * sx - ((x - O.lx) * cf - (z - O.lz) * sf) * SD[s]) : on); x += d * cf; z -= d * sf; }
        const quick = C.turn ? 0.11 : 0, ex = x - F.lx, ez = z - F.lz, err = Math.min(0.9, hypot(ex, ez)), ey = Math.abs(wrapPi(yaw - F.lyaw)), away = C.line ? (ez * sf - ex * cf) * SD[s] : 0 /* how far his weight has gone from this boot to the other one */;
        if (this.fresh) { F.lock = true; F.lx = x; F.lz = z; F.lyaw = yaw; } else if (F.mode !== 'idle' && !F.lock) { F.step = O.step >= 0 && O.step < 0.5 && err < 0.4 ? -0.6 : 0; F.sT = quick || 0.20; F.sx = F.x; F.sz = F.z; F.syaw = F.yaw; } else if (F.step < 0 && O.step < 0 && !(C.held && C.hit && C.hit.dt < 0.1 && err < 0.3) /* his hands are nearly on it: he stands well enough and does not come up again for another small step */ && ((C.line ? this.sidestep(F, O, s, C, away, sf, cf, sx) : err > (C.held && C.clip === PICK ? PICKS.STEP : quick || gd > 0.5 ? 0.15 : 0.19)) || ey > (quick ? 0.45 : C.grip ? 0.5 : 0.62))) { F.step = 0; F.sT = quick || (C.line ? LINE.STEP : 0.25); F.sx = F.lx; F.sz = F.lz; F.syaw = F.lyaw; if (C.line || F.tips) { F.sx = F.x; F.sz = F.z; } /* its heel may be up already */ }
        if (C.hop >= 0 && C.hop < HOP && !this.fresh) { const u = C.hop / HOP, e = smooth(0.1, 0.9, u); if (F.lock) { F.sx = F.lx; F.sz = F.lz; F.syaw = F.lyaw; F.lock = false; } else if (C.line && F.step >= 0) { F.sx = F.x; F.sz = F.z; F.syaw = F.yaw; } /* out of a step he has not finished */ x = lerp(F.sx, x + cf * SD[s] * 0.075, e); z = lerp(F.sz, z - sf * SD[s] * 0.075, e); yaw = F.syaw + wrapPi(yaw - F.syaw) * e; y = 0.088 * sy + Math.sin(u * Math.PI) * 0.085; pit = 0.18; F.step = -1; }
        else if (F.step >= 0 || F.step < -1e-6 && F.step > -0.99) { F.step += dt / F.sT; const u = clamp01(F.step), e = smooth(0, 1, u), to = quick ? 1 : 1 - smooth(0.68, 0.94, u) /* he turns on meanwhile, but the boot makes up its mind for one spot and is over it before it comes down */, over = quick ? e : C.line ? smooth(0.25, 0.85, u) /* up, over and down */ : smooth(0, 0.92, u); F.tx += (x - F.tx) * to; F.tz += (z - F.tz) * to; x = lerp(F.sx, F.tx, over); z = lerp(F.sz, F.tz, over); yaw = F.syaw + wrapPi(yaw - F.syaw) * e; y = 0.088 * sy + Math.sin(u * Math.PI) * (0.045 + err * 0.08) * (C.gaze > 0 ? 0.6 : 1) /* a keeper who turns after a ball that has beaten him may have both boots off the turf: low steps, no hop */; pit = Math.sin(u * Math.PI * 2) * 0.2; if ((C.line || F.tips) && F.pit > pit) { pit = Math.max(pit, F.pit - (F.tips ? TREAD.SINKS : LINE.ROLL) * dt); y = Math.max(y, this.pivot(0, 0, 0, pit, sx, sy)[1] + (F.tips ? Math.sin(u * Math.PI) * 0.045 : 0)); } F.lock = false; if (u >= 1) { F.step = -1; F.tips = false; F.lock = true; F.lx = x; F.lz = z; F.lyaw = yaw; lock = true; pit = 0; } }
        else { lock = true; pit = 0; if (!F.lock) { F.lock = true; F.lx = F.x; F.lz = F.z; F.lyaw = F.yaw; } if (C.line) pit = clamp(LINE.HEEL * smooth(0.05, 0.25, away), F.pit - LINE.ROLL * dt, F.pit + LINE.ROLL * dt); else if (gd > 0.3) pit = gd * 0.10 * (0.5 + 0.5 * Math.sin(time * 7 + s * 2.4 + this.seed));
          // he has pulled up and the boot behind him waits for the other one to come down: where his hips cannot go any lower for it, it stands on its toes. Held flat it would hang above the turf and be dragged along
          { const H = rig.wp[rig.idx['thigh' + SIDE[s]]], up = C.line ? pit : onToes(pit, (a) => this.lacks(F, H, a, TREAD.KNEES - go.y, sf, cf, sx, sy)); F.tips = up > pit; pit = up; } if (C.held) pit = Math.min(pit, Math.max(0, F.pit) + 1.5 * dt); /* a boot that has just come down stays flat: the heel rises, it does not pop up */ }
      } else {
        const q0 = (this.ph + s * 0.5) % 1, H = rig.wp[rig.idx['thigh' + SIDE[s]]], rate = Math.max(0.4, dt > 0 ? this.dph / dt : 0) /* cycles a second */; if (F.early && (q0 >= Math.min(D, 0.5) || F.mode !== 'gait')) { F.early = false; F.rel = 0; F.begun = q0; } if (this.frees(F, this.ft[1 - s], q0, rate, C)) { F.lock = false; F.rel = F.begun = q0; } F.step = -1; const from = Math.min(D, F.begun) /* a boot that had to go before its time swings through as soon as it is its turn, it does not hang there until a slow man would have lifted it */;
        const land = back ? 0.32 : lerp(-0.20, 0.06, smooth(3, 8, v)) * (1 - side), stand = q0 < D && !F.early && (F.lock || q0 < D * 0.5 || (F.aim && q0 < this.dph) /* it was on its way down in the last picture: however quick his step was, he does not run on over it */);
        if (stand) { // carrying weight
          const stood = F.lock && dt > 0; lock = true; F.begun = 1; if (!F.lock) { const k = F.mode === 'gait' && dt > 0 && this.dph > 1e-4 ? clamp01(1 - q0 / this.dph) : 0; const ex = F.aim ? F.tx - F.x : F.wx * k, ez = F.aim ? F.tz - F.z : F.wz * k, m = F.aim ? (this.ball.leads(s) ? 0 /* it has just been at the ball: it comes down there */ : Math.min(1, TREAD.SHORT / (hypot(ex, ez) || 1))) : 1 /* down before its time: it stands where it is, not where it was going */; F.lock = true; F.lx = F.x + ex * m; F.lz = F.z + ez * m; F.lyaw = F.yaw; } const u = q0 / D, dy = wrapPi(yaw - F.lyaw); if (Math.abs(dy) > 0.7) F.lyaw += dy - Math.sign(dy) * 0.7;      // pivots on the ball of the foot
          const off = back ? 0.1 : lerp(0.80, 0.95, smooth(2, 7, v)) * lerp(1, 0.55, side), u0 = lerp(0.52, lerp(0.48, 0.40, smooth(6.5, 8.5, v)), smooth(2, 5, v)) + 0.06 * smooth(TREAD.HARD, TREAD.HARDEST, hypot(this.ax, this.az)) /* the heel stays down until his weight has gone over it: at a sprint it is up soonest, in a hard push latest */; pit = land * (1 - smooth(0, 0.22, u)) + off * Math.pow(clamp01((u - u0) / (1 - u0)), 1.5); if (stood) pit = clamp(pit, F.pit - TREAD.ROLLS * dt, peel(F.pit, dt));      // also when he makes up his mind to go the other way: a boot rolls, it does not snap
          // the leg behind him rolls over its toes. And whatever takes his hips away from a boot that lies flat, its heel comes up as well: held flat it would leave the turf and be dragged along
          const o = this.toLocal(F.lx, 0, F.lz, sf, cf, sx, sy, _b), behind = (o.x - H.x) * (C.vx * cf - C.vz * sf) + (o.z - H.z) * (C.vx * sf + C.vz * cf) < 0; if (behind || (stood && F.pit > -TREAD.LEVEL)) {
            const lacks = (a: number) => this.lacks(F, H, a, 0, sf, cf, sx, sy); if (F.tips) { // see `tiptoe`: on its toes as long as they reach with what his hips have given already, then it goes
              pit = Math.min(onToes(pit, (a) => this.lacks(F, H, a, this.sink - go.y, sf, cf, sx, sy)), F.pit + TREAD.ROLLS * dt); F.tips = pit >= TREAD.LEVEL; if (behind && lacks(pit) > (u > 0.5 ? 0 : TREAD.GIVE)) { F.early = true; lock = false; }
            } else { const up = heelUp(pit, lacks); if (up < 9) pit = up; else if (behind && (u > 0.5 || lacks(pit) > TREAD.GIVE)) { F.early = true; lock = false; } /* else it has only just come: his hips give for it, he does not pull both legs up */ }
          }
        }
        F.aim = false; if (!lock) { // swinging through
          F.tips = false; if (F.lock) { F.lock = false; F.rel = q0; } const u = clamp01((q0 - from) / (1 - from)), hc = Math.cos(hy), hs = Math.sin(hy), ax = p.x * hc - p.z * hs, az = p.x * hs + p.z * hc, wide = lerp(SD[s] * lerp(0.105, 0.062, smooth(4, 8, v)), SD[s] * 0.19, Math.max(side, gd * 0.6)), along = az * lerp(1, 0.52, side) * (back ? 0.72 : 1), lat = lerp(ax, wide, 0.75);
          let px = lat + along * this.dirX, pz = along * this.dirZ; const other = this.ft[1 - s], o = this.toLocal(other.x, 0, other.z, sf, cf, sx, sy, _b), ol = o.x * hc - o.z * hs; if (side > 0.3 && (px - ol) * SD[s] < 0.15) px = lerp(px, ol + SD[s] * 0.15, side);
          // the next step lands on the far side of the push: that is what stops, starts and turns him
          const k = smooth(0.25, 0.95, u); world(px * hc + pz * hs, -px * hs + pz * hc); const j = 1 - Math.min(1, hypot(this.kx, this.kz) * 1.4); x -= clamp(this.ax * 0.019, -0.36, 0.36) * k * j; z -= clamp(this.az * 0.019, -0.36, 0.36) * k * j;
          // against a rival the foot away from him lands wider, he pushes off it; after a blow it catches him on the side he is thrown to
          { const far = this.wider(s), ox = far + this.kx * 0.32, oz = this.kz * 0.32; x += (ox * cf + oz * sf) * k; z += (-ox * sf + oz * cf) * k; } y = lerp(p.y, 0.088 + (p.y - 0.088) * lerp(0.42, 0.6, back ? 1 : 0), Math.max(side, back ? 1 : 0)) * sy; y = lerp(Math.max(y, 0.088 * sy), 0.088 * sy, smooth(0.80, 1.02, u)); y = Math.max(y, (0.088 + (0.12 + 0.07 * Math.min(1, hypot(this.kx, this.kz))) /* thrown off his feet he hops into it */ * Math.sin(Math.PI * Math.min(1, u * 1.08)) * smooth(0.6, 4, v)) * sy); pit = lerp(pitFk * lerp(1, 0.4, Math.max(side, back ? 0.8 : 0)), land, smooth(0.7, 1, u));
          if (F.early) { x = F.x + C.vx * dt; z = F.z + C.vz * dt; y = Math.max(y, F.y + 2.2 * dt); }      // his toes had to go before their time: the leg hangs behind him until it is its turn to swing
          if (pit > 0) y = Math.max(y, this.pivot(0, 0, 0, pit, sx, sy)[1] + 0.03 * smooth(0, 0.12, u) * (1 - smooth(0.8, 1, u)));      // toes that point down are the lowest part of him: they are lifted over the grass, not drawn through it
          const round = () => { if (!other.lock) return; const ex = x - other.x, ez = z - other.z, a = this.f + hy, c = Math.cos(a), q = Math.sin(a), hip = rig.wp[0], m = SD[s] * clearOf((ex * c - ez * q) * SD[s], ex * q + ez * c, 0.17 * sx, Math.max(0, (ol - hip.x * hc + hip.z * hs) * SD[s]) * sx); x += m * c; z -= m * q; }; round();      // round the leg he stands on, not through it
          // a swing begins where the boot is, not where its last one has ended: off the turf at rest, or going along with him when it has hung behind him (`rel` = 0)
          const starts = began || F.rel < 1 || this.fresh, along0 = F.rel === 0 ? 1 : 0; if (starts) { F.px = F.x; F.pz = F.z; F.vx = C.vx * along0; F.vz = C.vz * along0; }
          const left = ((1 - u) * (1 - from)) / rate; up = Math.min(TREAD.OVER, F.up + TREAD.LIFT * dt, left * 0.4); if (!F.early && !this.fresh && dt > 0 && left < TREAD.AIM + TREAD.SLOW * smooth(7, 3, v)) { // it is on its way down to one spot, and slows down over it
            this.place(F, s, C, left, Math.min(0.3, D / Math.max(0.4, this.pace)), wide, j, H, hy, sf, cf, sx); x = alight(F.px, F.vx, F.tx, left, dt); z = alight(F.pz, F.vz, F.tz, left, dt); y = Math.max(y, this.pivot(0, 0, 0, pit, sx, sy)[1] + TREAD.CLEAR * smooth(0, 0.05, left));
          }
          if (dt > 0 && (!starts || F.aim)) { F.vx = (x - F.px) / dt; F.vz = (z - F.pz) / dt; } /* the way from there into the drawn swing is no speed, his joints make up for it */ F.px = x; F.pz = z;
          // a ball that is back between two of his steps: the boot that comes down next ends its swing there, spread over the time that is left. After that it goes through with the ball and is back on its own way when it lands
          const low = C.own ? smooth(0.4, 0.15, C.ball.y) : 0, [t, bx, bz] = C.wants ? this.ball.comes() : this.ball.back(C.ph, this.pace), goes = dt > 0 && u > ONBALL.LIFTS && t < left && left - t < 0.5 / rate; F.after = !C.wants && (goes || (F.after && !starts)); const long = F.after ? Math.max(0, 0.2 * Math.cos(pit) + TOE[1] * Math.sin(pit)) /* its toes point down: so far they are ahead of his ankle */ : 0.2;
          { const [nx, nz, air] = goes ? this.leather(x + F.vx * t, z + F.vz * t, yaw, _d.set(this.x + C.vx * t + bx, 0, this.z + C.vz * t + bz), sx, long) : this.leather(x, z, yaw, C.ball, sx, long), w = low && air > 0 ? low * air * (goes ? 1 : this.ball.reach(s, u, air, smooth(TREAD.HARD, TREAD.HARDEST, hypot(this.ax, this.az)))) : 0, led = this.ball.lead(s, nx * w, nz * w, starts, dt, goes ? t : F.after && this.ball.leads(s, w) ? left : 0); x += led.x; z += led.z; if (F.after) round(); }      // running with the ball: this boot goes to it, and back to its own way when it is gone. Should the other leg be in between, the finished legs see to that: see `passes`
          { const q = this.toLocal(x, y, z, sf, cf, sx, sy, _b), ex = q.x - H.x, ez = q.z - H.z, eh = hypot(ex, ez), lim = Math.sqrt(Math.max(0.01, 0.828 * 0.828 - (q.y - H.y) ** 2)); if (eh > lim) world(H.x + (ex / eh) * lim, H.z + (ez / eh) * lim); }      // no further than the leg is long
          if (low) { const [nx, nz, air] = this.leather(x, z, yaw, C.ball, sx, long), w = air < 0 ? low : 0; x += nx * air * w; z += nz * air * w; }      // and wherever that is, from heel to toe it stops at the leather and not in it
        }
      }
      F.up = up; F.aloft = !clip && !lock && !this.fresh && (air > (high ? 0 : 0.15) || F.aloft); const free = Number.isNaN(yaw) && !lock; if (Number.isNaN(yaw)) yaw = this.f; if (lock) { [x, y, z] = this.pivot(F.lx, F.lz, F.lyaw, pit, sx, sy); yaw = F.lyaw; F.flat = 1; F.fyaw = yaw; F.fpit = pit; } else if (free) F.flat = dt > 0 ? F.flat * Math.exp(-dt * (hits ? 24 : 13)) : F.flat;
      // whatever is left of the last movement fades out
      if (!this.fresh && (began || F.rel < 1)) { if (lock || stands) { F.ox = F.x - x; F.oy = F.y - y; F.oz = F.z - z; F.oyaw = wrapPi(F.yaw - yaw); F.opit = wrapPi(F.pit - pit); } else { F.ox = F.oy = F.oz = F.oyaw = F.opit = 0; if (!hits && !(bears && F.aim)) this.free[s] = true; } F.rel = 1; } F.mode = fm;
      const e = Math.exp(-dt * (lock ? 22 : clip ? 16 : 11 + v * 0.8)); F.ox *= e; F.oy *= e; F.oz *= e; F.oyaw *= e; F.opit *= e; if (lock && mode === 'gait') F.oy = Math.max(Math.min(F.oy, 0), F.oy - TREAD.DOWN * dt) /* he sets off on a foot that was still in the air: it stamps down, he does not run on air */; x += F.ox; y += F.oy; z += F.oz; yaw += F.oyaw; pit += F.opit;
      if (C.held && C.hit && C.hit.y < 0.5 && !(lock && C.clip === PICK)) { const bx = x - C.hit.x, bz = z - C.hit.z, d = hypot(bx, bz) || 1, k = Math.max(0, 0.36 + 0.1 * smooth(0.08, 0.25, C.hit.dt) - d) / d; x += bx * k; z += bz * k; }      // he is about to pick it up: his last steps end in front of it, not in it
      // the boot meets the ball: the swing as it is drawn, laid along the way the ball goes and moved so that it is there on the dot. He runs on meanwhile, so all of it is seen from his body
      const strikes = hits && C.hit!.dt > -0.18; if (strikes) {
        // A ball he strikes waits for him at one spot on the pitch. One that rides along keeps its place in front of him, and he hardly has time for a swing: his boot takes one smooth way there, at the pace it has already and spread over all the time that is left
        const H = C.hit!, t = H.dt, rides = clip.rides, goes = rides && t > 0, B = rides ? C.look /* as this picture shows it, the simulation may have it a step further */ : H, w = t > 0 ? smooth(F.left, F.left * 0.45, t) : 1 - smooth(0.04, rides ? 0.1 /* nobody tells him of it any longer than that */ : 0.18, -t);
        if (began && rides) { F.left = t + dt; F.sx = F.hx + C.vx * dt - this.x; F.sy = F.hy; F.sz = F.hz + C.vz * dt - this.z; F.vx = F.ux - C.vx; F.vy = F.uy; F.vz = F.uz - C.vz; } else if (began) { const o = this.toLocal(F.hx + C.vx * dt, F.hy, F.hz + C.vz * dt, sf, cf, sx, sy, _a); F.sx = o.x; F.sy = o.y; F.sz = o.z; } if (t > 0 && !rides) { world(F.sx, F.sz); y = F.sy * sy; } /* from wherever the run has left it */ if (began || t > -0.01) { const runs = rides ? 0 : t; this.mx = B.x - this.x - C.vx * runs; this.mz = B.z - this.z - C.vz * runs; }
        const q = this.sole(F, iF, _q), dl = H.dx * cf - H.dz * sf, da = H.dx * sf + H.dz * cf, fw = _a.set(0, 0, 1).applyQuaternion(q), on = !clip.free && H.boot ? MEET[H.boot] : null, r = on ? on[2] : 0.17, m = _b.copy(this.spot.set(on && H.boot === 'outside' ? SD[s] * EDGE : 0, on ? on[0] : -0.02, H.heel ? -0.055 : on ? on[1] : lerp(0.045, 0.085, Math.abs(fw.x * dl + fw.z * da)))).applyQuaternion(q);      // inside of the foot, instep or heel, whatever he turns to it
        const a = Math.atan2(H.dx, H.dz) + (da < 0 ? Math.PI : 0) /* a heel or an overhead kick goes behind him */, ca = Math.cos(a), sa = Math.sin(a), g = goes ? _c.set(0, 0, 0) : this.swing; let wx = this.x + this.mx + (g.x * ca + g.z * sa) * sx, wz = this.z + this.mz + (g.z * ca - g.x * sa) * sx; const over = (wx - B.x) * H.dx + (wz - B.z) * H.dz - (t > 0 ? 0 : H.pace ? -t * H.pace : 9); if (over > 0) { wx -= H.dx * over; wz -= H.dz * over; }      // never through the ball
        const tx = wx - H.dx * r - (m.x * cf + m.z * sf) * sx, ty = Math.max(0.085, H.y + (g.y - m.y) * sy), tz = wz - H.dz * r - (m.z * cf - m.x * sf) * sx, went = F.left - t;
        if (goes && began) { const fast = F.vx * H.dx + F.vz * H.dz - (3 / F.left) * Math.max(0, (tx - this.x - F.sx) * H.dx + (tz - this.z - F.sz) * H.dz); if (fast > 0) { F.vx -= H.dx * fast; F.vz -= H.dz * fast; } }      // a leg that comes through at full swing: any faster than that it would go into the ball and have to come back
        if (goes) {
          const even = SWEEP.EVEN * smooth(SWEEP.FROM, SWEEP.TO, hypot(tx - this.x - F.sx, tz - this.z - F.sz) / F.left), way = (from: number, v: number, to: number) => lerp(alight(from, v, to, F.left, went), lerp(from, to, went / F.left), even);
          x = this.x + way(F.sx, F.vx, tx - this.x); y = Math.max(0.088 * sy, way(F.sy, F.vy, ty)); z = this.z + way(F.sz, F.vz, tz - this.z);
        } else { x = lerp(x, tx, w); y = lerp(y, ty, w); z = lerp(z, tz, w); }
        if (BESIDE.test(clip.name)) ankled = t > 0 ? w : 1;
        if (s === kicks) { this.lever.copy(m); this.toLocal(this.x + this.mx - H.dx * r - (m.x * cf + m.z * sf) * sx, Math.max(0.085, H.y - m.y * sy), this.z + this.mz - H.dz * r - (m.z * cf - m.x * sf) * sx, sf, cf, sx, sy, this.tip); }
      }
      if (dt > 0 && lock && !this.fresh) this.slip = Math.max(this.slip * 0.98, hypot(x - F.x, z - F.z) / dt * (pit < 0.05 && Math.abs(pit) < 0.05 ? 1 : 0));
      if (dt > 0) { const l = Math.max(1, hypot(x - F.x, z - F.z) / Math.max(0.02, v * dt * 1.2)); F.wx = (x - F.x) / l; F.wz = (z - F.z) / l; } F.x = x; F.y = y; F.z = z; F.yaw = yaw; F.pit = pit; const w = !free || strikes ? 1 : clamp01((Math.abs(F.ox) + Math.abs(F.oy) + Math.abs(F.oz)) * 14); this.toLocal(x, y, z, sf, cf, sx, sy, _c); T.push({ s, x: _c.x, y: _c.y, z: _c.z, yaw: (free ? F.fyaw : yaw) - this.f, pit: free ? F.fpit : pit, w, free, air, led: ankled });
      if (w && (lock || !clip || stands) && !rc) { const H = rig.wp[rig.idx['thigh' + SIDE[s]]], L = 0.843, r2 = L * L - (H.x - _c.x) ** 2 - (H.z - _c.z) ** 2, top = _c.y + Math.sqrt(Math.max(0.02, r2)); const n = H.y + go.y - top; const gait = !clip && !idle; if (clip && (n > 0.05 ? clip.free || C.t > clip.hit + 0.02 : C.vain && lock && H.distanceTo(_c) < PUSHED.NEAR)) { F.early = true; F.lock = false; F.rel = 0; } else if (clip?.free) { /* nothing holds a falling man up */ } else if (n > 0.03 && gait && lock && (this.ph + s * 0.5) % 1 > D * 0.5) { F.early = true; F.lock = false; F.rel = 0; } else if (lock || stands || n < 0.05) need = Math.max(need, Math.min(n, gait ? 0.05 : TREAD.KNEES) * (stands || 1)); }
    }
    const was = this.sink, had = this.hl - this.stood /* with so much of it they would stay where they were */; this.sink = this.fresh ? damp(this.sink, need, 45, dt) : need > this.sink ? Math.min(damp(this.sink, need, mode === 'gait' ? 22 : 45, dt), this.sink + DROP * dt) : damp(this.sink, need, 14, dt);
    // what the standing leg takes off his hips and gives back again comes on top of their own way: whoever has just got up goes easy on both together
    if (this.climbs < Infinity) this.sink = Math.max(Math.min(this.sink, Math.max(was, had + this.gives * dt)), had - (clip ? this.climbs : Math.min(this.climbs, this.climb + BOUNCE * dt)) * dt);
    // and nobody's hips are at full pace from one picture to the next, whether it is the wave they are on or the leg below them: they gather it, they may stop at once
    else if (!clip && !C.keeper && !this.fresh && dt > 0) { const to = (had - this.sink) / dt /* m/s */, m = Math.min(BOBS, Math.max(0, Math.sign(to) * this.climb) + BOUNCE * dt); if (Math.abs(to) > m) this.sink += (to - Math.sign(to) * m) * dt; }
    if (dt > 0) this.climb = this.fresh ? 0 : (this.hl - this.sink - this.stood) / dt; this.stood = this.hl - this.sink; if (Math.abs(this.sink) > 0.001) rig.shift(0, -this.sink, 0); if (kicks < 0) rig.shift(0, go.y, 0); else this.reachOut(dt, kicks, C.hit!.dt);
    for (const t of T) {
      const S = SIDE[t.s], a = rig.idx['thigh' + S], b = rig.idx['shin' + S], c = rig.idx['foot' + S], e = rig.idx['toe' + S], put = (w: number) => { rig.reach(a, b, c, _a, KNEE, w); rig.wq[c].copy(_q); rig.local(c); rig.fk(e); };
      if (t.free) { this.sole(this.ft[t.s], c, _q); _a.set(t.x, t.y, t.z); if (t.led) this.alongShin(t.s, _a, _q, t.led); if (t.w) put(t.w); const lo = clip?.free ? 0 : Math.min(rig.lowest(2, c), rig.lowest(2, e)); if (lo < -0.004) { _q.copy(rig.wq[c]); _a.copy(rig.wp[c]).y -= lo; put(1); } /* swings over the grass, not through it */ continue; }
      rig.reach(a, b, c, _a.set(t.x, t.y, t.z), KNEE); if (t.air) rig.bendTo(a, b, c, this.knees, t.air); held(_q, t.yaw, t.pit); if (t.air) rig.wq[c].copy(rig.wq[b]).rotateTowards(_q, lerp(Math.PI, CATCHES.ANKLE, smooth(0, 0.15, t.air))); else rig.wq[c].copy(_q); rig.local(c); const bend = t.pit > 0.02 && t.y < 0.26 ? Math.min(t.pit, 0.95) * smooth(0.26, 0.17, t.y - 0.127 * Math.sin(Math.min(1.2, t.pit)) * 0.3) : 0; rig.list[e].quaternion.setFromAxisAngle(X, -bend); rig.fk(e);
      const F = this.ft[t.s]; if (F.aloft) { const over = this.within(t.s); if (t.air && C.hit!.dt < 0) F.gone = clamp(smooth(LETS.FROM, LETS.TO, over), F.gone, F.gone + LETS.PACE * dt); }
    }
  }
  /** A keeper's boot beside him. The nearer the ball is the further his knee folds, and a boot that stayed as it is drawn would have its toes against his shin: it goes along with the shin as soon as the ankle gives no more, `w` = 0..1 of that,
   *  and the spot of it that meets the ball stays where it is. `A` = where the ankle is to go, `q` = how he holds the boot. A few looks until both fit, the leg itself is laid afterwards */
  private alongShin(s: number, A: THREE.Vector3, q: THREE.Quaternion, w: number) {
    const rig = this.view.rig, I = rig.idx, L = rig.list, n = SIDE[s], a = I['thigh' + n], b = I['shin' + n], c = I['foot' + n], thigh = L[a].quaternion.clone(), shin = L[b].quaternion.clone(), drawn = q.clone(), at = _d.copy(this.spot).applyQuaternion(q).add(A);
    for (let i = 0; i < 4; i++) { rig.reach(a, b, c, A, KNEE); q.copy(rig.wq[b]).rotateTowards(drawn, lerp(Math.PI, CATCHES.ANKLE, w)); A.copy(this.spot).applyQuaternion(q).negate().add(at); L[a].quaternion.copy(thigh); L[b].quaternion.copy(shin); rig.fk(a); }
  }
  /** the spot of the boot that meets the ball, seen from its ankle and turned with it */ private spot = new THREE.Vector3();
  /** Leg `s` was sent somewhere: its joints end where a hip, a knee and an ankle do. Returns how much further than that his thigh would have had to go, degrees */
  private within(s: number) {
    const rig = this.view.rig, L = rig.list, k = SD[s], a = rig.idx['thigh' + SIDE[s]], b = rig.idx['shin' + SIDE[s]], c = rig.idx['foot' + SIDE[s]], h = _e.setFromQuaternion(L[a].quaternion, 'XZY'), up = -h.x, turn = k * h.y, out = k * h.z, u = bring(up, GOES.UP), t = bring(turn, GOES.TURN), o = bring(out, GOES.OUT);
    L[a].quaternion.setFromEuler(h.set(-u, k * t, k * o)); { const q = L[b].quaternion; q.setFromAxisAngle(X, bring(2 * Math.atan2(q.x, q.w), GOES.KNEE)); } ankle(L[c].quaternion, k); rig.fk(a); return Math.max(Math.abs(wrapPi(up - u)), Math.abs(wrapPi(turn - t)), Math.abs(out - o)) / DEG;
  }
  /** m the boots he stands on are behind him on his way, the one that is furthest back. Infinity = he is in the air */
  private trail() { const v = hypot(this.vx, this.vz) || 1; let m = -Infinity; for (const F of this.ft) if (F.lock) m = Math.max(m, ((this.x - F.lx) * this.vx + (this.z - F.lz) * this.vz) / v); return m === -Infinity ? Infinity : m; }
  /** a boot on the pitch that points `yaw` radians round, its toes `long` m ahead of the ankle: which way the ball is from the spot of it that is nearest, and m of air between the two, less than 0 = it is in the ball */
  private leather(x: number, z: number, yaw: number, ball: THREE.Vector3, sx: number, long = 0.2): [number, number, number] {
    const s = Math.sin(yaw), c = Math.cos(yaw), bx = ball.x - x, bz = ball.z - z, on = clamp(bx * s + bz * c, 0, long * sx), ex = bx - s * on, ez = bz - c * on, d = Math.max(0.01, hypot(ex, ez)); return [ex / d, ez / d, d - 0.17];
  }
  /** A man who sets off with all he has runs away from the boot he does it with, and in the air he can do nothing at all: the other leg comes through sooner, so that it is down by then. Who pulls up, or pushes to the side, does not run away from it.
   *  Cycles it gains on top of the `d` his legs make in this picture; `share` = 0..1, how much of that he takes */
  private hastens(d: number, share: number, v: number, dt: number) {
    const a = (this.ax * this.vx + this.az * this.vz) / Math.max(v, 0.5) /* m/s² along his way */, push = share * smooth(TREAD.HARD, TREAD.HARDEST, a); if (push <= 0 || dt <= 0 || this.fresh) return 0; let rest = 1; for (const s of [0, 1]) if (!this.ft[s].lock) rest = Math.min(rest, 1 - ((this.ph + s * 0.5) % 1)); if (rest === 1) return 0;      // both are down
    return Math.max(0, due(rest, this.trail(), v, a) * dt - d) * push * smooth(TREAD.FAST[0], TREAD.FAST[1], v);
  }
  /** He has just cut the ball away and the next touch may come at any moment: he does not stand on both boots then. As soon as the new one is down the old one is free, goes round to its own side and is there for the ball, instead of the
   *  wrong one that would have to reach across. But only when the new boot carries him until this one is down again, `rate` = cycles a second: he does not hang in the air for it. `q0` = 0..1, the point of its step this one is at */
  private frees(F: Foot, O: Foot, q0: number, rate: number, C: Cue) {
    if (this.cut < 0.5 || !F.lock || !O.lock || q0 < 0.5 || F.mode !== 'gait' || O.mode !== 'gait') return false; const t = (1 - q0) / rate; if (C.own && C.ball.y < 0.3 && this.leather(F.x, F.z, F.yaw, C.ball, this.view.root.scale.x)[2] < 0.02) return true;      // the ball is drawn to where it stands: it makes room
    return hypot(this.x + C.vx * t + this.ax * t * t * 0.5 - O.lx, this.z + C.vz * t + this.az * t * t * 0.5 - O.lz) < TREAD.STAYS;
  }
  /** 0..1: how sharply he has just cut the ball, as long as he still pushes hard for it */ private cut = 0;
  /** A leg that has gone round the other one: a boot that has just come down stays where it has got to, and so does one he begins something else with, `on` = on the run. His joints know of it from there on, see `tame` */
  private rests(dt: number, on: boolean, sf: number, cf: number, sx: number, sy: number) {
    const rig = this.view.rig, A = this.legsApart; if (this.fresh) A.out[0] = A.out[1] = 0;
    for (const s of [0, 1]) if (A.out[s] && (!on || this.ft[s].lock)) { const up = A.rests(rig, s); if (on) this.plants(s, up, dt, sf, cf, sx, sy); for (const n of LEG) { const i = rig.idx[n + SIDE[s]]; this.held[i].copy(rig.list[i].quaternion); } }
  }
  /** Boot `s` has just come down beyond the other leg: a flat one stands right there, its place comes to it. Where his leg is `up` m too short for that, it comes down on its toes and the heel follows as he comes over it:
   *  flat it would hang above the turf, and his hips would drag it along */
  private plants(s: number, up: number, dt: number, sf: number, cf: number, sx: number, sy: number) {
    const F = this.ft[s]; if (Math.abs(F.pit) >= TREAD.LEVEL && up < 0.01) return; const rig = this.view.rig, c = rig.idx['foot' + SIDE[s]], e = rig.idx['toe' + SIDE[s]], P = rig.wp[c], high = (a: number) => this.pivot(0, 0, 0, a, sx, sy)[1], y = high(F.pit) + up * sy, was = F.pit;
    if (up > 1e-4) F.pit = Math.min(heelUp(was, (a) => y - high(a)), was + TOP.foot * dt); const [ax, ay, az] = this.pivot(0, 0, F.lyaw, F.pit, sx, sy); F.x = this.x + (P.x * cf + P.z * sf) * sx; F.y = ay; F.z = this.z + (P.z * cf - P.x * sf) * sx; F.lx = F.x - ax; F.lz = F.z - az; if (F.pit === was) return;
    rig.wq[c].multiply(_q.setFromAxisAngle(X, F.pit - was)); rig.local(c); rig.list[e].quaternion.multiply(_q.setFromAxisAngle(X, Math.max(was, 0) - Math.max(F.pit, 0))); rig.fk(e); this.held[e].copy(rig.list[e].quaternion);
  }
  /** His legs pass each other on the run. After `stay`: the leg that carries him has to be where it will be seen before the other one goes round it */
  private passes(dt: number, own: boolean, v: number) {
    this.legsApart.keep(this.view.rig, this.ft.map((F) => F.lock), this.ft.map((F, s) => own && !F.lock && this.ball.leads(s)), dt, this.cut * smooth(6, 4, v) /* at a sprint his boots are as quick as they get */);
  }
  private legsApart = new Apart();
  /** And none of them goes through the ball. Where a boot swings is planned clear of it (`feet`), but his joints are still on their way there when he has just gone another way: heel, sole and toes stop at the leather, and they know of it from there on */
  private stops(ball: THREE.Vector3, dt: number, sf: number, cf: number, sx: number, sy: number) {
    const rig = this.view.rig, I = rig.idx, B = this.toLocal(ball.x, ball.y, ball.z, sf, cf, sx, sy, _d), r = PITCH.BALL / sx + SOLES.THICK, push = (SOLES.QUICK * dt) / sx, most = push + (hypot(this.vx, this.vz) * dt) / sx; for (const s of [0, 1]) {
      if (this.ft[s].lock) continue; const n = SIDE[s], c = I['foot' + n], e = I['toe' + n], A = _a.set(0, SOLES.DOWN, SOLES.HEEL).applyQuaternion(rig.wq[c]).add(rig.wp[c]), T = _b.set(0, 0, SOLES.TOES).applyQuaternion(rig.wq[e]).add(rig.wp[e]).sub(A), u = clamp01(_c.subVectors(B, A).dot(T) / T.lengthSq()); A.addScaledVector(T, u).sub(B);
      const d = hypot(A.x, A.z), deep = Math.sqrt(Math.max(0, r * r - A.y * A.y)) - d; if (deep <= 0) continue; const F = this.ft[s], P = rig.wp[c], was = this.toLocal(F.hx, F.hy, F.hz, sf, cf, sx, sy, _b), went = ((P.x - was.x) * A.x + (P.z - was.z) * A.z) / (d || 1), k = Math.min(deep, push, Math.max(0, most - went)) / (d || 1); _q.copy(rig.wq[c]); rig.reach(I['thigh' + n], I['shin' + n], c, _b.copy(P).add(_c.set(A.x * k, 0, A.z * k)), KNEE); rig.wq[c].copy(_q); rig.local(c); rig.fk(e);
      for (const m of LEG) { const i = I[m + n]; this.held[i].copy(rig.list[i].quaternion); }
    }
  }
  /** m to his own left: how much further out boot `s` lands with a rival at his other side, and more when it has to hold against him */
  private wider(s: number) { return Math.max(0, -this.bx * SD[s]) * SD[s] * (0.11 + 0.09 * this.dig); }
  /** the spot on which boot `s` comes down in `left` seconds, to carry him for the next `T`: beside his hips, hardly ever across to the other side of them, and no further than it still gets. `calm` = 0: wherever he is pushing himself to */
  private place(F: Foot, s: number, C: Cue, left: number, T: number, wide: number, calm: number, H: THREE.Vector3, hy: number, sf: number, cf: number, sx: number) {
    const ax = this.ax * calm, az = this.az * calm, vx = C.vx + ax * left, vz = C.vz + az * left, hip = this.view.rig.wp[0], c = Math.cos(hy), q = Math.sin(hy), reach = Math.sqrt(Math.max(0.03, 0.828 * 0.828 - (0.088 - H.y) ** 2)) * sx;
    const lx = (wide * c + this.wider(s) + this.kx * 0.32) * sx, lz = (this.kz * 0.32 - wide * q) * sx, L = landing({ x: lx * cf + lz * sf, z: lz * cf - lx * sf }, vx, vz, ax, az, T, reach, calm);
    { const a = this.f + hy, X = Math.cos(a) * SD[s], Z = -Math.sin(a) * SD[s], over = 0.03 - clamp((ax * X + az * Z) * 0.009, 0, 0.18) /* he leans into the turn, and both his feet are outside of it */ - L.x * X - L.z * Z; if (over > 0) { L.x += X * over; L.z += Z * over; } }
    let x = this.x + (hip.x * cf + hip.z * sf) * sx + (C.vx + vx) * 0.5 * left + L.x - F.px, z = this.z + (hip.z * cf - hip.x * sf) * sx + (C.vz + vz) * 0.5 * left + L.z - F.pz; const O = this.ft[1 - s]; if (O.lock) { // and beside the boot he stands on, not on it. When his hips have run well past that one it lands on the far side of it, but hardly ever right after a cut: from crossed legs he does not get to the ball
      const a = this.f + hy, X = Math.cos(a) * SD[s], Z = -Math.sin(a) * SD[s], ex = F.px + x - O.lx, ez = F.pz + z - O.lz, to = ex * X + ez * Z, w = to > -lerp(STEP_ROOM.ACROSS, STEP_ROOM.BACK, this.cut) ? 1 : -1, m = w * clearOf(to * w, ex * Math.sin(a) + ez * Math.cos(a), TREAD.BESIDE * sx, 0); x += X * m; z += Z * m; }
    F.aim = true; F.tx = F.px + x; F.tz = F.pz + z; const near = () => { const k = Math.min(1, ((hypot(vx, vz) + TREAD.QUICK) * left) / (hypot(F.tx - F.px, F.tz - F.pz) || 1)); F.tx = F.px + (F.tx - F.px) * k; F.tz = F.pz + (F.tz - F.pz) * k; }; near();
    if (C.own && C.ball.y < 0.3) { const [bx, bz] = this.ball.in(left), B = _d.set(this.x + C.vx * left + bx, 0, this.z + C.vz * left + bz), [nx, nz, air] = this.leather(F.tx, F.tz, F.yaw, B, sx); if (air < 0) { F.tx += nx * air; F.tz += nz * air; }      // beside the ball, not on it, nor in the way it goes next
      const ex = F.tx - B.x, ez = F.tz - B.z, l = 0.2 * sx, [mx, mz] = this.ball.past(s, ex, ez, ex + Math.sin(F.yaw) * l, ez + Math.cos(F.yaw) * l, vx, vz, T, smooth(TREAD.HARD, TREAD.HARDEST, hypot(ax, az))); F.tx += mx; F.tz += mz; near(); }
  }
  /** He sends on a ball that rolls along with him, and boot `s`, which carries him meanwhile, is in the air in front of his hips: it comes down when its step on the run is over, at the latest when the ball is met. Its spot, and the time it
   *  has from the last picture on, are settled here once and for all; `alight` takes it there at the pace it has already */
  private comesDown(F: Foot, s: number, C: Cue, dt: number, H: THREE.Vector3, hy: number, sf: number, cf: number, sx: number) {
    const q = (this.ph + s * 0.5) % 1, rest = q < 0.5 ? 0 /* it should be down by now */ : (1 - q) / Math.max(0.4, this.pace), left = clamp(rest, BEARS.SOON, Math.max(BEARS.SOON, C.hit?.dt ?? 0));
    F.sx = F.px = F.hx; F.sy = F.hy; F.sz = F.pz = F.hz; F.vx = F.ux; F.vy = F.uy; F.vz = F.uz; F.sT = C.t - dt; F.left = left + dt; this.place(F, s, C, left, BEARS.FOR, SD[s] * BEARS.WIDE, 0, H, hy, sf, cf, sx);
  }
  /** a leg gets no longer: when the ball lies beyond it, his hips go after it, low and exactly as far as it takes, and turn to it instead of crossing his legs. That fills the whole swing and is done at the strike. `s` = the leg that strikes in `t` seconds */
  private reachOut(dt: number, s: number, t: number) {
    const rig = this.view.rig, O = rig.wp[0], H = rig.wp[rig.idx['thigh' + SIDE[s]]], P = this.tip, M = this.lever, R = this.reached, V = this.reachV, F = this.far, m = -SD[s], hx = H.x - O.x + M.x, hz = H.z - O.z + M.z, y = P.y - H.y, yaw = this.pose[CH.yaw] * DEG - R.w; let x = 0, z = 0, l = 0;
    /** with his hips turned by `u`: the way from hip to ankle, how far too short the leg is, and the turn that asks for */
    const asks = (u: number) => { const [ax, az] = seen(R.w - m * u, hx, hz); x = P.x + M.x - O.x + R.x - ax; z = P.z + M.z - O.z + R.z - az; l = Math.hypot(x, y, z); this.short = smooth(0.06, 0.16, l - 0.855); return clamp(m * wrapPi(Math.atan2(x, z) - yaw) - 0.25, 0, TURN) * this.short; };
    // that turn takes hip and boot along and shortens the way itself: looked up from the turn of the last picture he swings to and fro between two of them, so it is settled here, where both agree
    let u = 0; for (let d = TURN / 2; d > 2e-4; d /= 2) if (asks(u + d) > u + d) u += d; asks(u); const k = clamp(l - 0.855, 0, 0.42) / l; F.set(x * k, y * k, z * k, m * u);
    const at = (q: number) => (q > 0 ? smooth(this.ft[s].left, 0, q) : 1), was = at(t + dt), e = at(t); V.copy(R); R.lerp(F, e < 1 ? (e - was) / (1 - was) : 1);      // from wherever they are: a swing may have to begin anew
    rig.shift(R.x - V.x, R.y, R.z - V.z); V.sub(R).multiplyScalar(-1 / Math.max(dt, 1e-3));
  }
  /** and they come back without haste */
  private drawBack(dt: number) {
    const R = this.reached, V = this.reachV; this.short = 0; if (this.fresh || R.lengthSq() + V.lengthSq() < 1e-7) { R.set(0, 0, 0, 0); V.set(0, 0, 0, 0); return; } const om = 9, e = Math.exp(-om * dt); _v4.copy(V).addScaledVector(R, om); R.addScaledVector(_v4, dt).multiplyScalar(e); V.addScaledVector(_v4, -om * dt).multiplyScalar(e);
  }
  /** from that ankle to the spot of the boot that meets the ball */ private lever = new THREE.Vector3();
  /** where the ankle is at the strike; how far his hips have to go and turn (w) for it, how far they are, how fast they move; 1 = far too short a leg */ private tip = new THREE.Vector3(); private far = new THREE.Vector4(0, 0, 0, 0); private reached = new THREE.Vector4(0, 0, 0, 0); private reachV = new THREE.Vector4(0, 0, 0, 0); private short = 0;
  /** how a foot in the air is held: as it is drawn, and for a moment still the way it left the turf */
  private sole(F: Foot, i: number, o: THREE.Quaternion) { o.copy(this.view.rig.wq[i]); return F.flat > 0.02 ? o.slerp(_q2.setFromAxisAngle(Y, F.fyaw - this.f).multiply(_q3.setFromAxisAngle(X, F.fpit)), F.flat) : o; }
  /** ankle position of a foot that stands at (x, z) and rolls over its toes or its heel */
  private pivot(x: number, z: number, yaw: number, pit: number, sx: number, sy: number): [number, number, number] {
    const o = pit > 0 ? TOE : HEEL, c = Math.cos(pit), s = Math.sin(pit), y1 = o[1] * c - o[2] * s, z1 = o[1] * s + o[2] * c, g = pit > 0 ? 0.022 : 0.018, dz = (o[2] - z1) * sx; return [x + Math.sin(yaw) * dz, (g - y1) * sy, z + Math.cos(yaw) * dz];
  }
  /** a keeper throws his whole body at the ball: move it until the arms can finish the job. An overhead kick is flown so that the boot, as it is drawn, comes past where the ball is */
  private stretch(dt: number, C: Cue, free: boolean, fly: boolean, sf: number, cf: number, sx: number, sy: number) {
    const rig = this.view.rig, H = C.hit, picks = C.clip === PICK; let tx = 0, ty = 0, tz = 0; if (fly) { const t = H!.dt, w = t > 0 ? smooth(0.34, 0.06, t) : 1 - smooth(0.05, 0.45, -t), b = this.toLocal(H!.x - this.vx * t - H!.dx * 0.17, H!.y, H!.z - this.vz * t - H!.dz * 0.17, sf, cf, sx, sy, _a); tx = clamp(b.x - this.brow.x, -0.4, 0.4) * w; tz = clamp(b.z - this.brow.z, -0.4, 0.4) * w; } else if (H?.part === 'hands' && H.one !== undefined && CLIPS[C.clip]?.lone) { const t = H.dt, d = this.holdsBack(H.one, C, this.toLocal(H.x, H.y, H.z, sf, cf, sx, sy, _a), _b).multiplyScalar(t > 0 ? smooth(LONE.FROM, LONE.THERE, t) : smooth(-LONE.BACK, 0, t)); tx = d.x; ty = d.y; tz = d.z; } else if (H?.part === 'hands') { const t = H.dt, w = picks ? C.pull : t > 0 ? smooth(0.30, 0.02, t) : H.keep ? 0 : smooth(-0.22, 0, t); this.toLocal(H.x, H.y, H.z, sf, cf, sx, sy, _a); const S = _b.addVectors(rig.wp[rig.idx.armL], rig.wp[rig.idx.armR]).multiplyScalar(0.5), d = _c.subVectors(_a, S), l = d.length() || 1, k = ((l - clamp(l, 0.30, picks ? PICKS.FAR : C.held ? 0.63 /* with long arms: they need not bend again before he has it */ : H.long ? LONG.FAR : 0.60)) / l) * w, m = Math.min(1, 0.75 / Math.max(0.01, l * Math.abs(k))); tx = d.x * k * m; ty = d.y * k * m; tz = d.z * k * m; }
    if (picks) { const D = this.down, up = 1 - C.lift; if (H) D.set(tx, ty, tz); else { tx = D.x * up; ty = D.y * up; tz = D.z * up; } }      // down to it, and up again as it comes up
    const q = this.fresh ? 1 : 1 - Math.exp(-dt * (picks ? PICKS.FOLLOW : this.squats ? PICKS.UP : H && H.dt > 0 ? 26 : 7)); this.shX += (tx - this.shX) * q; this.shY += (ty - this.shY) * q; this.shZ += (tz - this.shZ) * q; if (Math.abs(this.shX) + Math.abs(this.shY) + Math.abs(this.shZ) < 0.002) this.shX = this.shY = this.shZ = 0;
    this.squats = picks || (this.squats && !free && !!(this.shX || this.shY || this.shZ));
    // the pull itself never pushes him into the turf. With both feet on it he goes down for a low ball: bent knees are the business of his feet, which come next
    const n = free ? 1 : 3, was = free ? 0 : Math.min(0, rig.lowest(n)), k = !free && (this.squats || (this.ft[0].lock && this.ft[1].lock)) ? 1 : 0; this.knee = this.fresh || this.squats ? k : damp(this.knee, k, 18, dt);
    rig.shift(this.shX, this.shY, this.shZ); const lo = rig.lowest(n); if (lo < was) rig.shift(0, (was - lo) * (1 - this.knee), 0); if (this.knee > 0.01) { const t = rig.lowest(1); if (t < 0) rig.shift(0, -t, 0); }
  }
  /** How far his body has to be from where he flies so that glove `s` meets a ball at `B` at the end of a long arm, see LONE: back the way he has come, and up, down or ahead only when that arm would point across his face or behind him otherwise.
   *  On the way there his shoulder still comes up and he still comes round until the ball is beside him. So he goes by where both will be when they meet, `ahead` = 0..1, as much as the pose still changes until then: by where they are just now
   *  he would be pulled to the ball first, and back all at once in the last moment */
  private holdsBack(s: number, C: Cue, B: THREE.Vector3, o: THREE.Vector3) {
    const rig = this.view.rig, c = CLIPS[C.clip], n = 'arm' + SIDE[s], upper = c.lone === 'upper', side = c.name.endsWith('_M') ? -1 : 1, l = this.span(rig, s), A = _c.copy(rig.wp[rig.idx[n]]), k = c.blend * Math.max(0, C.hit!.dt), ahead = 1 - Math.exp(-k) * (1 + k);
    if (ahead > 0) { const rise = upper ? this.loft(c, s, B.y) : C.rise, R = this.ghost(c), S = _d.copy(R.wp[R.idx[n]]); S.y += AT_HIT[CH.lift] * (rise - 1); A.lerp(S, ahead); B.set(lerp(B.x, side * hypot(B.x, B.z), ahead), B.y, lerp(B.z, 0, ahead)); }
    const [low, high] = upper ? LONE.UPPER : LONE.LOWER, d = o.subVectors(B, A).divideScalar(l), y = clamp(d.y, low, high), z = clamp(d.z, ...LONE.AHEAD), x = Math.sqrt(1 - y * y - z * z) * side;
    return d.set(d.x - x, d.y - y, d.z - z).multiplyScalar(l).clampLength(0, LONE.MOST);
  }
  /** how much of the pull downwards his knees may take */ private knee = 0; /** he picks a ball up: he goes down while he still steps to it, and all the way up again his knees carry him, also when he throws it meanwhile */ private squats = false; /** how far he was down when he got hold of it */ private down = new THREE.Vector3();
  /** 0..1: how far his gloves lie on the outside of a ball he has caught in the air, instead of hugging it */ cup = 0;
  /** both palms to the ball */
  private hands(dt: number, C: Cue, sf: number, cf: number, sx: number, sy: number) {
    const rig = this.view.rig, H = C.hit!, t = H.dt, in_ = H.bring ?? 0, w = t > 0 ? lerp(smooth(0.20, 0.03, t), 1, this.rush) : in_ ? 1 : H.keep ? smooth(-0.30, -0.05, t) : H.long ? smooth(-LONG.LETS, -LONG.HOLDS, t) : smooth(-0.12, -0.01, t); if (w <= 0) return; const B = this.toLocal(H.x, H.y, H.z, sf, cf, sx, sy, new THREE.Vector3()), I = rig.idx;
    const S = this.middle(_b), own = in_ ? smooth(0, 0.07, -t) : 0, least = (a: number, b: number) => (a + b + hypot(a - b, 0.05)) / 2; if (this.rush) this.ahead(B, S, t, C.rise); if (in_) { B.y = least(B.y, S.y - 0.14); B.z = least(B.z, S.z + 0.27); /* at his chest, wherever that is while his knees give; it settles there, it does not stop dead */ const l = B.distanceTo(S), k = l > NEAR.FROM ? (NEAR.FROM + NEAR.MORE * (1 - Math.exp((NEAR.FROM - l) / NEAR.MORE))) / l : 1; B.sub(S).multiplyScalar(lerp(1, k, own)).lerp(LAP, smooth(0.05, 0.30, -t - in_)).add(S); }
    if (C.track && H.keep && H.one === undefined) {
      if (!in_) B.z = least(B.z, S.z + 0.2); /* he still runs bent forwards: where he will take it is behind his shoulders just now, his arms go up in front of him all the same */ let go = this.inFace(B, sx, sy, PITCH.BALL + ROOM); for (const m of SD) for (const g of GLOVE.AT) go = Math.max(go, this.inFace(_a.set(B.x + m * g[0], B.y + g[1], B.z + g[2]), sx, sy, GLOVE.THICK)); B.z += go;
      this.embrace(B.sub(S), S, w, own, in_ ? (CARRY * dt) / sx : Infinity); return;
    }
    if (H.long && H.one !== undefined) { const n = SIDE[H.one]; rig.reach(I['arm' + n], I['fore' + n], I['hand' + n], this.strain(H.one, B, S), ELBOW[H.one], w); this.hangs(dt, H.one, w); return; }
    if (H.one !== undefined && CLIPS[C.clip]?.lone) { this.turnsAway(H.one, B, w, sx, sy, CLIPS[C.clip].lone === 'upper'); return; }
    const d = new THREE.Vector3().subVectors(B, S).normalize(), across =new THREE.Vector3().subVectors(rig.wp[I.armL], rig.wp[I.armR]); across.addScaledVector(d, -across.dot(d)).normalize();
    const put = () => { for (const s of [0, 1]) { const n = SIDE[s]; if (H.one !== undefined && H.one !== s) continue; const to = _a.copy(B).addScaledVector(d, -0.145).addScaledVector(across, H.one === undefined ? SD[s] * 0.075 : 0); if (!H.keep) this.closeUp(s, B, to, sx); rig.reach(I['arm' + n], I['fore' + n], I['hand' + n], to, ELBOW[s], w); } }; put();
    if (C.track && H.one === undefined) { this.spare(sx, sy); this.upFront(); }
  }
  /** Where the wrist of arm `s` goes when it is all he has left for a ball at `B`: towards it as seen from the middle of his shoulders `S`, as far as that arm is long, see LONG */
  private strain(s: number, B: THREE.Vector3, S: THREE.Vector3): THREE.Vector3 {
    const rig = this.view.rig, I = rig.idx, L = rig.list, n = SIDE[s], A = rig.wp[I['arm' + n]], arm = (L[I['fore' + n]].position.length() + L[I['hand' + n]].position.length()) * LONG.ARM, out = _c.set(SD[s], 0, 0).applyQuaternion(rig.wq[I.chest]), o = _a.subVectors(B, S).normalize();
    o.z = Math.max(o.z, LONG.AHEAD); o.setLength(arm); const beside = o.dot(out); if (beside < LONG.BESIDE) o.addScaledVector(out, LONG.BESIDE - beside); return o.add(S).sub(A).setLength(arm).add(A);
  }
  /** The forearm of the other arm where arm `one` reaches the way it points itself, see HANGS. `w` = how far that one is there. Shoulder and elbow stay where they are: the upper arm turns about itself and the elbow bends, nothing else does.
   *  It only looks at this picture, but for a ball over his head it knows how far that forearm had sunk in the last one, see `sinks` */
  private hangs(dt: number, one: 0 | 1, w: number) {
    const rig = this.view.rig, I = rig.idx, P = rig.wp, Q = rig.wq, m = SIDE[one], n = SIDE[1 - one], a = I['arm' + n], b = I['fore' + n], high = LOFTY.test(this.clip) ? 1 : 0, [some, all] = HANGS.TURNED[high], turned = smooth(some, all, this.pose[CH['arT' + n]]);
    const R = _a.subVectors(P[I['hand' + m]], P[I['fore' + m]]).normalize(), F = _b.subVectors(P[I['hand' + n]], P[b]).normalize(), same = R.dot(F), below = R.y * same - F.y /* how much further down than R it points */, asks = HANGS.DOWN * w * w * turned * smooth(...HANGS.NEAR[high], same) * smooth(HANGS.ABOVE, 0, below), k = (this.sinks = high && !this.fresh ? damp(this.sinks, asks, HANGS.SOON, dt) : asks); if (k < 1e-3) return;
    const to = _c.copy(F).addScaledVector(R, k * R.y); to.y -= k; to.normalize();      // straight down, but for what of that would only lead along R
    const U = _d.subVectors(P[b], P[a]).normalize(); _q.setFromAxisAngle(U, Math.atan2(_a.crossVectors(F, to).dot(U), F.dot(to) - F.dot(U) * to.dot(U))); Q[a].premultiply(_q); Q[b].premultiply(_q); F.applyQuaternion(_q); Q[b].premultiply(_q.setFromUnitVectors(F, to)); rig.local(a); rig.local(b); rig.fk(a);
  }
  /** how far that forearm has sunk, as a share of its length */ private sinks = 0;
  /** Glove `s` alone turns away a ball at `B`: straight there from his shoulder. The hand is bent back and turns with the arm, so a few looks until the palm lies on the leather, neither short of it nor in it.
   *  An `upper` arm that would have to fold for a ball that near stays long instead, see LEAST: look by look its glove slides round the ball to the side it lies on already, and not into it. Last of all its finger tips go on to the leather, see PADS */
  private turnsAway(s: number, B: THREE.Vector3, w: number, sx: number, sy: number, upper: boolean) {
    const rig = this.view.rig, I = rig.idx, L = rig.list, n = SIDE[s], a = I['arm' + n], b = I['fore' + n], c = I['hand' + n], A = rig.wp[a], arm = L[a].quaternion.clone(), fore = L[b].quaternion.clone(), to = _a.subVectors(A, B).setLength(LONE.WRIST).add(B), bend = _d.set(0, 0, 0) /* how far his wrist turns in the end, axis times radians, see PADS */;
    const least = upper ? Math.min((L[b].position.length() + L[c].position.length()) * LONE.LEAST, to.distanceTo(A) + LONE.FURTHER) : 0, unfold = () => { if (to.distanceTo(A) < least) to.sub(A).setLength(least).add(A); }; unfold();
    for (let i = 0; i < 4; i++) {
      rig.reach(a, b, c, to, ELBOW[s]); const way = _c.set(SD[s] * 0.05, -0.06, 0).applyQuaternion(rig.wq[c]).add(rig.wp[c]).sub(B); to.addScaledVector(way, (PITCH.BALL + GLOVE.THICK) / sx / way.length() - 1); unfold(); L[a].quaternion.copy(arm); L[b].quaternion.copy(fore); rig.fk(a);
    }
    if (upper) {
      rig.reach(a, b, c, to, ELBOW[s]); const off = (x: number, y: number, z: number) => _c.set(SD[s] * x, y, z).applyQuaternion(rig.wq[c]).add(rig.wp[c]).sub(B) /* a place in this hand, seen from the ball */;
      let tip: readonly [number, number, number] = PADS.AT[0]; const gap = () => { let air = Infinity; for (const p of PADS.AT) { const d = off(p[0], p[1], p[2]), l = Math.hypot(d.x * sx, d.y * sy, d.z * sx) - PITCH.BALL - PADS.THICK; if (l < air) { air = l; tip = p; } } return air; } /* m of air in front of the `tip` that is nearest to the leather */;
      const near = clamp(gap(), 0, PADS.MOST), palm = off(0.05, -0.06, 0); to.addScaledVector(palm, -near / sx / palm.length()); L[a].quaternion.copy(arm); L[b].quaternion.copy(fore); rig.fk(a);
      rig.reach(a, b, c, to, ELBOW[s]); const air = gap(); if (air > 0) { // the way out of the ball at that tip, seen from the hand, and across it the axis that takes the tip there: as long as the tip goes for each radian
        const out = off(tip[0], tip[1], tip[2]); out.set(out.x * sx * sx, out.y * sy * sy, out.z * sx * sx).divideScalar(air + PITCH.BALL + PADS.THICK).applyQuaternion(_q.copy(rig.wq[c]).invert());
        bend.crossVectors(out, _b.set(SD[s] * tip[0], tip[1], tip[2])); bend.multiplyScalar(Math.min(air, PADS.MOST) / Math.max(PADS.LEVER ** 2, bend.lengthSq()));
      }
      L[a].quaternion.copy(arm); L[b].quaternion.copy(fore); rig.fk(a);
    }
    rig.reach(a, b, c, to, ELBOW[s], w); const angle = bend.length(); if (angle) { L[c].quaternion.multiply(_q.setFromAxisAngle(bend.divideScalar(angle), angle * w)); rig.fk(c); }
  }
  /** An arm that folds in front of him turns its hand away from the ball, as in `take`. So he looks beforehand how it would lie there: as much air as there would be between the ball at `B` and his glove, so much further
   *  his wrist goes (`to`), and he looks again. Nothing else moves for it, neither ball nor trunk, and an arm that is stretched already gets no longer */
  private closeUp(s: number, B: THREE.Vector3, to: THREE.Vector3, sx: number) {
    const rig = this.view.rig, I = rig.idx, L = rig.list, n = SIDE[s], a = I['arm' + n], b = I['fore' + n], c = I['hand' + n], arm = _q.copy(L[a].quaternion), fore = _q2.copy(L[b].quaternion); for (let i = 0; i < 3; i++) {
      const far = rig.reach(a, b, c, to, ELBOW[s]), way = _b.set(SD[s] * 0.05, -0.06, 0).applyQuaternion(rig.wq[c]).add(rig.wp[c]).sub(B), l = way.length(), air = l - (PITCH.BALL + GLOVE.THICK) / sx; L[a].quaternion.copy(arm); L[b].quaternion.copy(fore); rig.fk(a); if (far > 0 || air <= 0) return; to.addScaledVector(way, -air / l);
    }
  }
  /** Both gloves go to two sides of a ball he takes in the air. `o` = where it is, seen from the middle of his shoulders `S`; once he has it he carries it there, no more than `most` m in this picture.
   *  An arm that would swing up behind him is first raised in front of his chest */
  private embrace(o: THREE.Vector3, S: THREE.Vector3, w: number, own: number, most: number) {
    const rig = this.view.rig, way = o.sub(this.core), chest = _d.copy(S).add(READY); this.core.addScaledVector(way, Math.min(1, most / (way.length() + 1e-6))); this.cup = w;
    cradle(rig, _c.copy(S).add(this.core), w, own); for (const s of [0, 1]) if (this.behind(s, 1)) cradle(rig, chest, 1, own, [s]);
  }
  /** Off the turf: both gloves go to where it lies. From there it comes up with his back, in front of his knees, until it is at his chest, and there it stays */
  private gather(C: Cue, sf: number, cf: number, sx: number, sy: number) {
    const S = this.middle(_b); if (C.hit) { const H = C.hit, o = this.toLocal(H.x, H.y, H.z, sf, cf, sx, sy, _a).sub(S); this.from.copy(o); this.embrace(o, S, C.pull, 0, Infinity); return; }
    const o = _a.lerpVectors(this.from, LAP, C.lift); o.z += PICKS.ROUND * Math.sin(Math.PI * C.lift); this.embrace(o, S, 1, 1, Infinity);
  }
  /** where it was when he got hold of it, seen from the middle of his shoulders */ private from = LAP.clone();
  /** where the ball is that his gloves are after, seen from the middle of his shoulders, and how much of the right one's say there is in where he holds it: a glove that is late does not pull it out of the other */ private core = new THREE.Vector3(); share = 0.5;
  private weigh() {
    const rig = this.view.rig, I = rig.idx, B = this.middle(_b).add(this.core), off = [0, 1].map((s) => { const h = I['hand' + SIDE[s]]; return _a.set(SD[s] * PALM.x, PALM.y, PALM.z).applyQuaternion(rig.wq[h]).add(rig.wp[h]).distanceToSquared(B) + 1e-3; }); this.share = off[0] / (off[0] + off[1]);
  }
  /** between his shoulders */
  private middle(o: THREE.Vector3) { const { wp, idx } = this.view.rig; return o.addVectors(wp[idx.armL], wp[idx.armR]).multiplyScalar(0.5); }
  /** An arm that hangs and has to be over his head at once may well find its shortest way there behind his back, and then through his head. From where the last picture has shown it: does it swing out backwards half-way? `over` = 1: or over his shoulder, when it comes from behind him */
  private behind(s: number, over = 0) {
    const rig = this.view.rig, a = rig.idx['arm' + SIDE[s]], was = this.held[a]; if (!was) return false; const from = _q.copy(rig.wq[rig.par[a]]).multiply(was), ahead = (q: THREE.Quaternion) => { _b.copy(rig.list[a + 1].position).applyQuaternion(q); return _b.z - _b.y * over; }, ends = (ahead(from) + ahead(rig.wq[a])) / 2; return ahead(from.slerp(rig.wq[a], 0.5)) <= ends - 0.03;
  }
  /** then it is raised in front of him first */
  private upFront() {
    const rig = this.view.rig, I = rig.idx, L = rig.list; for (const s of [0, 1]) {
      const n = SIDE[s], a = I['arm' + n], b = I['fore' + n]; if (!this.behind(s)) continue;
      L[a].quaternion.copy(this.held[a]); L[b].quaternion.copy(this.held[b]); rig.fk(a); rig.reach(a, b, I['hand' + n], _a.copy(rig.wp[a]).setZ(rig.wp[a].z + 0.4), ELBOW[s]);
    }
  }
  /** A high ball from very near, or one he has run in under: what is between his gloves, or will be in a moment, stays in front of his face. Both go straight ahead as far as that takes, his elbows open with them */
  private spare(sx: number, sy: number) {
    const rig = this.view.rig, I = rig.idx; for (let i = 0; i < 3; i++) {
      const M = _b.set(0, 0, 0); for (const s of [0, 1]) { const h = I['hand' + SIDE[s]]; M.add(_a.set(SD[s] * CATCH.x, CATCH.y, CATCH.z).applyQuaternion(rig.wq[h])).add(rig.wp[h]); } const go = this.inFace(M.multiplyScalar(0.5), sx, sy); if (go < 1e-3) return;
      for (const s of [0, 1]) { const n = SIDE[s], h = I['hand' + n]; rig.reach(I['arm' + n], I['fore' + n], h, _a.copy(rig.wp[h]).setZ(rig.wp[h].z + go), ELBOW[s]); }
    }
  }
  /** how far straight ahead a ball at `P`, or something else that is `thick` m from its middle to its edge, seen from his body, has to go until it only touches his face. Past the edge of his head it goes by: there it is less and less */
  private inFace(P: THREE.Vector3, sx: number, sy: number, thick: number = PITCH.BALL) {
    const rig = this.view.rig, h = rig.idx.head; let go = 0; for (const [y, z, r] of FACE) { const c = _c.set(0, y, z).applyQuaternion(rig.wq[h]).add(rig.wp[h]), R = r + thick / sx, q = 1 - ((P.x - c.x) / R) ** 2 - ((P.y - c.y) / (r + thick / sy)) ** 2; if (q > 0) go = Math.max(go, (c.z + R * Math.sqrt(q) - P.z) * Math.min(1, q * 4)); } return go;
  }
  /** the same for a ball on the pitch: it is moved out of his face */
  outOfFace(o: THREE.Vector3) { const sc = this.view.root.scale, s = Math.sin(this.f), c = Math.cos(this.f), go = this.inFace(this.toLocal(o.x, o.y, o.z, s, c, sc.x, sc.y, _a), sc.x, sc.y) * sc.x; o.x += s * go; o.z += c * go; }
  /** A ball between his palms. The pose brings them there, but while it changes into another one they drift apart or together: both go to the middle, so that neither lets go of it nor sinks into it */
  private clasp(w: number) {
    const rig = this.view.rig, I = rig.idx; for (let i = 0; i < 2; i++) {
      const L = _b.copy(PALM).applyQuaternion(rig.wq[I.handL]).add(rig.wp[I.handL]), R = _c.set(-PALM.x, PALM.y, PALM.z).applyQuaternion(rig.wq[I.handR]).add(rig.wp[I.handR]), d = _d.subVectors(R, L).multiplyScalar(0.5 * w);
      rig.reach(I.armL, I.foreL, I.handL, _a.addVectors(rig.wp[I.handL], d), ELBOW[0]); rig.reach(I.armR, I.foreR, I.handR, _a.subVectors(rig.wp[I.handR], d), ELBOW[1]);
    }
  }
  /** both palms on a ball at B, `w` of the way there. An arm that bends turns its hand, so it takes a second and a third look. On the way up it is not to snap out of the stretch: it bends a little sooner */
  private take(B: THREE.Vector3, w: number) {
    const rig = this.view.rig, I = rig.idx; if (w <= 0) return; const S = _a.addVectors(rig.wp[I.armL], rig.wp[I.armR]).multiplyScalar(0.5), l = B.distanceTo(S), far = (rig.wp[I.armL].distanceTo(rig.wp[I.foreL]) + rig.wp[I.foreL].distanceTo(rig.wp[I.handL])) * lerp(0.9, 1, w) + 0.05; if (l > far) B.lerpVectors(S, B, lerp(far / l, 1, smooth(0.8, 1, w)));
    for (const s of [0, 1]) { const n = SIDE[s], h = I['hand' + n], palm = () => _b.set(SD[s] * PALM.x, PALM.y, PALM.z).applyQuaternion(rig.wq[h]).add(rig.wp[h]), to = _c.copy(palm()).lerp(B, w); for (let i = 0; i < 4; i++) rig.reach(I['arm' + n], I['fore' + n], h, _a.subVectors(to, palm()).add(rig.wp[h]), ELBOW[s]); }
  }
  /** One glove after a ball that is already going by. How firmly it goes there does not only depend on where the ball is: it was called too late, so it sets off from where it is and gathers
   *  pace, and when the ball is out of reach it ends its way there and sinks back, also when his legs have begun to turn him meanwhile */
  private chase(dt: number, H: Cue['hit'], sf: number, cf: number, sx: number, sy: number) {
    const t = H?.dt ?? 0, w = !H ? 0 : t > 0 ? smooth(0.20, 0.03, t) : smooth(-0.12, -0.01, t); this.sent = this.fresh ? 0 : damp(this.sent, w, w > this.sent ? 22 : 14, dt); if (this.sent < 0.01) { this.sent = 0; return; }
    if (H) { this.toLocal(H.x, H.y, H.z, sf, cf, sx, sy, this.aim); this.near = H.one ?? 0; }
    const rig = this.view.rig, I = rig.idx, n = SIDE[this.near], S = _b.addVectors(rig.wp[I.armL], rig.wp[I.armR]).multiplyScalar(0.5), d = _c.subVectors(this.aim, S).normalize(); rig.reach(I['arm' + n], I['fore' + n], I['hand' + n], _a.copy(this.aim).addScaledVector(d, -0.145), ELBOW[this.near], this.sent);
  }
  /** how firmly that glove is on its way, 0 = not at all, which one it is and where it goes, seen from his body */ private sent = 0; private near = 0; private aim = new THREE.Vector3();
  /** a ball that beats him on his feet does not go through his arms: a glove that is in its way gives way in time, and no further than it has to */
  private dodge(dt: number, look: THREE.Vector3, sf: number, cf: number, sx: number, sy: number) {
    const rig = this.view.rig, I = rig.idx, u = _d.copy(look).sub(this.seen), B = this.toLocal(look.x, look.y, look.z, sf, cf, sx, sy, _a), known = this.watched && !this.fresh; this.seen.copy(look); this.watched = true; if (!known || dt <= 0) return;
    u.set((u.x * cf - u.z * sf) / sx, u.y / sy, (u.x * sf + u.z * cf) / sx); const l = u.length(), v = l / dt; if (v < 5) return; u.divideScalar(l);
    for (const s of [0, 1]) {
      const n = SIDE[s], E = rig.wp[I['fore' + n]], H = rig.wp[I['hand' + n]]; let gap = 0; for (const k of [1, 0.5]) {
        const r = _b.lerpVectors(E, H, k).sub(B), a = r.dot(u), t = a / v; r.addScaledVector(u, -a); const o = r.length() || 1e-6, g = ((CLEAR - o) / k) * (t > 0 ? smooth(0.16, 0.07, t) : smooth(-0.03, 0, t)); if (g > gap) { gap = g; _c.copy(r).divideScalar(o); }
      }
      if (gap > 0) rig.reach(I['arm' + n], I['fore' + n], I['hand' + n], _b.copy(H).addScaledVector(_c, gap), ELBOW[s]);
    }
  }
  /** where the ball was in the last picture, and whether he looked at it then */ private seen = new THREE.Vector3(); private watched = false;
  /** How a ball comes at a keeper, from one picture to the next. He is on his way himself: what gets near his arms is its way as seen from him, not the one it takes over the pitch */
  private tracks(dt: number, look: THREE.Vector3) {
    const P = this.there, V = this.comes, x = look.x - this.x, y = look.y, z = look.z - this.z; if (this.fresh) V.set(0, 0, 0); else if (dt > 0) V.set(x - P.x, y - P.y, z - P.z).divideScalar(dt); if (V.lengthSq() > 3600) V.set(0, 0, 0); /* it has been put somewhere else, or he looks at another thing now */ P.set(x, y, z);
  }
  /** where it was in the last picture, seen from where he stands or lies, and how fast that changes, m/s, both along the axes of the pitch */ private there = new THREE.Vector3(); private comes = new THREE.Vector3();
  /** He lies on the turf and the ball goes past him: neither forearm nor glove is in its way. He may slide by several metres a second meanwhile, so it is its way past him that counts (`tracks`): judged by its way over the pitch an arm would flee from where the
   *  ball never comes, and be late where it does. Each arm turns as a whole about its shoulder, level with the turf and always towards his boots, there is the room. So elbow and wrist stay bent as they are drawn, the arm that holds him slides over the
   *  grass and not into it, and a forearm is clear of the ball from near the elbow on, which it is not when only the wrist gives way. Once the ball is by the arm comes back softly */
  private yields(dt: number, look: THREE.Vector3, sf: number, cf: number, sx: number, sy: number) {
    const rig = this.view.rig, I = rig.idx, V = this.comes, A = this.given, B = this.toLocal(look.x, look.y, look.z, sf, cf, sx, sy, _a), vx = (V.x * cf - V.z * sf) / sx, vz = (V.x * sf + V.z * cf) / sx, v = hypot(vx, vz), ux = vx / (v || 1), uz = vz / (v || 1);
    // square to the way of the ball the side on which his boots are. One that comes along him, from his head or his boots, has no such side
    const P = rig.wp[I.hips], N = rig.wp[I.neck], boots = ((P.x - N.x) * uz - (P.z - N.z) * ux) / (hypot(P.x - N.x, P.z - N.z) || 1), side = boots < 0 ? -1 : 1, px = uz * side, pz = -ux * side, across = smooth(0.25, 0.6, Math.abs(boots));
    for (const s of [0, 1]) {
      const n = SIDE[s], a = I['arm' + n], S = rig.wp[a], far = (S.x - B.x) * ux + (S.z - B.z) * uz, beside = (S.x - B.x) * px + (S.z - B.z) * pz; let want = 0, since = Infinity /* seconds the ball is past all of it */;
      if (v > YIELDS.SLOW) for (const k of YIELDS.AT) {
        // this spot of the arm seen from the shoulder: how far out towards the ball it is and how far down towards his boots. Turned by `turn` it is met in `t` seconds, `high` m above or below the ball
        const q = _b.lerpVectors(rig.wp[I['fore' + n]], rig.wp[I['hand' + n]], k).sub(S), out = -(q.x * ux + q.z * uz), down = q.x * px + q.z * pz, l = hypot(out, down) || 1e-6; let turn = 0, t = 0, high = 0; for (let i = 0; i < 2; i++) {
          t = (far - out * Math.cos(turn) + down * Math.sin(turn)) / v; high = Math.abs(S.y + q.y - Math.max(PITCH.BALL, look.y + (V.y - YIELDS.FALL * t) * t) / sy);
          const room = Math.sqrt(Math.max(0, CLEAR * CLEAR - high * high)); turn = clamp(Math.atan2(out, down) - Math.acos(clamp((room - beside) / l, -1, YIELDS.FAR)), 0, YIELDS.MOST);
        }
        if (t > -YIELDS.STAYS) want = Math.max(want, turn * across * smooth(CLEAR, 0.8 * CLEAR, high) * smooth(-3 * CLEAR, -2 * CLEAR, beside + down) /* one that goes by at his boots is no business of that arm */ * smooth(YIELDS.SOON, YIELDS.DONE, t)); else since = Math.min(since, -YIELDS.STAYS - t);
      }
      let [x, u] = calm(A[s], A[s + 2], YIELDS.BACK, Math.min(dt, since) /* from the moment on at which the ball was by, however few pictures there are */); if (want >= x) { x = want; u = 0; } A[s] = x; A[s + 2] = u; if (x < 1e-3) continue;
      rig.wq[a].premultiply(_q.setFromAxisAngle(Y, -side * x)); rig.local(a); rig.fk(a + 1);
    }
  }
  /** radians both arms have given way like that, and then how fast each of them comes back, rad/s */ private given = [0, 0, 0, 0];
  /** forehead to the ball: the whole movement a little further that way, so that the nod as it is drawn ends there. Only at the strike itself it is the real forehead that counts */
  private head(dt: number, H: Cue['hit'], free: boolean, sf: number, cf: number, sx: number, sy: number) {
    const rig = this.view.rig, i = rig.idx.head, N = this.neck, d = _c.set(0, 0, 0);
    if (H) { const t = H.dt, ear = H.ear ?? 0, w = t > 0 ? smooth(0.22, 0.01, t) : smooth(-0.14, 0, t), B = this.toLocal(H.x, H.y, H.z, sf, cf, sx, sy, _a), f = skull(_b, ear).applyQuaternion(rig.wq[i]).add(rig.wp[i]).lerp(this.brow, smooth(0, 0.07, Math.abs(t))); d.set(clamp(B.x - f.x - 0.115 * Math.sin(ear), -0.3, 0.3), clamp(B.y - f.y, free ? -0.22 : -0.4, 0.75), clamp(B.z - f.z - 0.115 * Math.cos(ear), -0.35, 0.35)).multiplyScalar(w); }
    const l = d.sub(N).length(), m = 9 * dt; N.addScaledVector(d, this.fresh || l <= m ? 1 : m / l); const was = Math.min(0, rig.lowest(3)); rig.shift(N.x, N.y, N.z);      // a trunk bends, it does not jump
    if (!free) for (const n of SIDE) this.crouch(n, was); const lo = rig.lowest(3); if (lo < was) rig.shift(0, was - lo, 0);
  }
  /** His shoulders come round to a ball he will take on his chest, and back when it is on its way down. When he turns on it, by `turned` since the last picture, they stay with the ball for a moment,
   *  and an arm goes over it, not through it */
  private square(dt: number, H: Cue['hit'], turned: number, sf: number, cf: number, sx: number, sy: number, out: Pose) {
    let to = 0; if (H) { const B = this.toLocal(H.x, H.y, H.z, sf, cf, sx, sy, _a), a = CH['arA' + SIDE[B.x > 0 ? 0 : 1]], over = smooth(0.2, 0.05, H.dt) * smooth(0.08, 0.2, Math.abs(B.x)) * smooth(0.8, 1, B.y); out[a] += Math.max(0, 88 - out[a]) * over; const round = Math.atan2(B.x, B.z), k = H.dt > 0 ? smooth(0.26, 0.05, H.dt) : smooth(-0.4, -0.08, H.dt); to = clamp(round, -CATCHES.SQUARE, CATCHES.SQUARE) * smooth(Math.PI, 1.8, Math.abs(round)) /* once it is behind him neither shoulder goes to it */ * k; this.squared = clamp(this.squared - turned * k, -CATCHES.SQUARE, CATCHES.SQUARE); }
    const [x, v] = this.fresh ? [0, 0] : calm(this.squared - to, this.squareV, H && H.dt > 0 ? SHIRT.ROUND : SHIRT.OUT, dt); this.squared = to + x; this.squareV = v; const w = this.squared / DEG; if (Math.abs(w) < 0.1) return; out[CH.yaw] += w * 0.15; out[CH.spT] += w * 0.4; out[CH.chT] += w * 0.45; out[CH.nkT] -= w * 0.4; out[CH.hdT] -= w * 0.4;
  }
  private squared = 0; private squareV = 0;
  /** His shirt to the ball: from his boots up he goes as far that way as it takes, is there on the dot and goes back with it. Once it drops he does not follow it any more, he only keeps chest and belly out of its way */
  private bosom(dt: number, H: Cue['hit'], sf: number, cf: number, sx: number, sy: number) {
    const rig = this.view.rig, N = this.bust, d = _c.set(0, 0, 0); let fx = 0, fz = 0; if (H) {
      const t = H.dt, w = t > 0 ? smooth(0.2, 0, t) : smooth(-0.2, -0.08, t), B = this.toLocal(H.x, H.y, H.z, sf, cf, sx, sy, _a), I = rig.idx;
      /** the ball seen from a bone: beside its middle, above it, off the shirt in front of it; and the way that shirt faces */
      const from = (i: number) => { const v = _b.copy(B).sub(rig.wp[i]).applyQuaternion(_q3.copy(rig.wq[i]).invert()), f = _d.set(0, 0, 1).applyQuaternion(rig.wq[i]), l = hypot(f.x, f.z) || 1; return { x: v.x, y: v.y, off: (v.z - CATCHES.SHIRT - PITCH.BALL / sx) / l, fx: f.x / l, fz: f.z / l, /** 0..1: how much of it is in front of that bone, and not past one of its edges */ near: smooth(0, 0.08, v.z) * smooth(0.3, 0.22, Math.abs(v.x)) * smooth(0.2, 0.14, Math.abs(v.y)) }; };
      const A = from(I.chest), S = from(I.spine), side = (A.x - clamp(A.x, -CATCHES.WIDE, CATCHES.WIDE)) * w; let go = lerp(A.off, S.off, smooth(-0.08, -0.22, A.y)) * w; if (t <= 0) for (const q of [A, S]) go = Math.min(go, lerp(go, q.off, q.near)); d.set(A.fx * go + A.fz * side, 0, A.fz * go - A.fx * side).clampLength(0, CATCHES.LEAN); if (t <= 0 && t > -SHIRT.PRESSED) { fx = A.fx; fz = A.fz; }
    }
    const V = this.bustV, was = this.bustTo, go = this.fresh || d.distanceTo(was) > SHIRT.FOLLOWS * dt ? 0 : 1 / Math.max(dt, 1e-4); if (this.fresh) { N.copy(d); V.set(0, 0, 0); }
    for (const k of ['x', 'z'] as const) { const along = (d[k] - was[k]) * go, [x, v] = calm(N[k] - (go ? was[k] : d[k]), V[k] - along, SHIRT.THERE, dt); N[k] = d[k] + x; V[k] = along + v; }
    const deep = (N.x - d.x) * fx + (N.z - d.z) * fz, into = deep * smooth(2, 1, deep / (SHIRT.PUSHES * dt)); if (into > 0) { N.x -= fx * into; N.z -= fz * into; V.subVectors(d, was).multiplyScalar(go); }      // the ball pushes him back, he does not lean into it. One he has not seen coming does not throw him out of its way
    was.copy(d); rig.shift(N.x, 0, N.z);
  }
  /** how far his trunk has gone to the ball, how fast it goes, m/s, and where it was meant to be in the last picture */ private bust = new THREE.Vector3(); private bustV = new THREE.Vector3(); private bustTo = new THREE.Vector3();
  /** a ball that drops in front of him while his legs are on their way somewhere else. They get out of its way as far as their joints go */
  private clear(dt: number, C: Cue, sf: number, cf: number, sx: number, sy: number) {
    const ball = C.drops, B = ball && this.toLocal(ball.x, ball.y, ball.z, sf, cf, sx, sy, _a); if (B) this.toBall.set(B.x, 0, B.z).normalize(); for (const s of [0, 1]) {
      const F = this.ft[s], R = this.room[s]; R.keep(this.view.rig, SIDE[s], F.lock, B, this.toBall, PITCH.BALL / sx, dt); const gives = !this.clip && R.knee + R.boot > 0, ends = F.aloft || (gives && !F.lock); if (ends) this.within(s);
      if (this.unhurried(s, dt, gives || (F.aloft && !(C.hit && C.hit.dt > -UNHURRIED.WITH))) && ends) this.within(s);
    }
  }
  /** Leg `s` makes room for a ball, or it has had one and comes down again (`on`): from one picture to the next it may be asked for quite another place then, and it gets there as fast as a leg turns, no joint is thrown round.
   *  One that carries him, or will in a moment, is as quick as ever in what it does of its own accord. Returns whether it is still on its way: then it goes on with that in the next picture */
  private unhurried(s: number, dt: number, on: boolean) {
    const rig = this.view.rig, F = this.ft[s], eases = !this.fresh && !this.clip && (on || this.lags[s]), own = !on || F.lock || F.aim || !F.aloft; if (dt <= 0 && F.lock) return false; let late = false;
    for (const n of LEG) {
      const i = rig.idx[n + SIDE[s]], q = rig.list[i].quaternion, k = (this.kept[i] ??= q.clone()); if (!eases) { k.copy(q); continue; }
      const a = q.angleTo(k), m = Math.max(UNHURRIED.TOP, own ? this.spd[i] ?? 0 : 0) * dt; if (a > m) { k.slerp(q, m / a); q.copy(k); late = true; } else k.copy(q);
    }
    this.lags[s] = late; if (late) rig.fk(rig.idx['thigh' + SIDE[s]]); return late;
  }
  /** the joints of both legs as that has left them in the last picture, and which leg was not there yet */ private kept: THREE.Quaternion[] = []; private lags = [false, false];
  private room = [new Legroom(), new Legroom()]; private toBall = new THREE.Vector3(0, 0, 1);
  /** the ankle for a ball `B` that lands on his thigh, seen from his body: hip `P`. The knee comes up under it as far as that takes and the shin hangs from there */
  private thighAnkle(B: THREE.Vector3, P: THREE.Vector3, sx: number): [number, number, number] {
    const x = B.x - P.x, y = B.y - P.y, z = B.z - P.z, h = hypot(x, z) || 1e-3, l = hypot(h, y), a = clamp(Math.atan2(h, -y) - Math.asin(Math.min(0.95, (CATCHES.THIGH + PITCH.BALL / sx) / l)), 0, 1.7), b = -0.12 - 0.2 * a, out = CATCHES.UPPER * Math.sin(a) + CATCHES.LOWER * Math.sin(b);
    this.knees.set(P.x + (x / h) * CATCHES.UPPER * Math.sin(a), P.y - CATCHES.UPPER * Math.cos(a), P.z + (z / h) * CATCHES.UPPER * Math.sin(a)); return [P.x + (x / h) * out, this.knees.y - CATCHES.LOWER * Math.cos(b), P.z + (z / h) * out];
  }
  /** His hips for a ball on his thigh. He has picked that leg before he turned, and no thigh goes far across the other one: they come round until it gets there. `along` = where they point otherwise.
   *  Returns where they are to point, radians to his own left, and 0..1: how firmly they stay with the ball when he turns on it */
  private lap(H: NonNullable<Cue['hit']>, along: number, sf: number, cf: number, sx: number, sy: number): [number, number] {
    const O = this.view.rig.wp[0], B = this.toLocal(H.x, H.y, H.z, sf, cf, sx, sy, _a), k = H.part === 'L' ? 1 : -1, x = B.x - O.x, z = B.z - O.z, w = H.dt > 0 ? smooth(0.26, 0.08, H.dt) : smooth(-0.18, -0.06, H.dt) /* it is off him by then */;
    const least = Math.asin(Math.min(1, (ACROSS.HIP * Math.cos(ACROSS.FREE)) / (hypot(x, z) || 1e-3))) - ACROSS.FREE, over = Math.max(0, least - k * wrapPi(Math.atan2(x, z) - along)); return [clamp(along - k * over * w, -1.25, 1.25), w * smooth(0, 0.25, over)];
  }
  /** where the knee of that leg belongs, seen from his body */ private knees = new THREE.Vector3();
  /** The ankle of boot `s` for a ball `B` out of the air, and how he means to hold that boot: its inside turned to where the ball comes from (`way`, radians to his own left), or the instep under one that falls.
   *  The knee goes up in front of him and falls out only as far as a hip lets it. The boot follows the shin as soon as the ankle gives no more, and the spot that meets the ball goes with it: a few looks until both fit */
  private boot(s: number, part: Part, B: THREE.Vector3, way: number, hips: number): [number, number, number, number, number] {
    const rig = this.view.rig, I = rig.idx, L = rig.list, n = SIDE[s], a = I['thigh' + n], b = I['shin' + n], c = I['foot' + n], k = SD[s], inside = part === 'inside', [up, on, off] = MEET[part], thigh = L[a].quaternion.clone(), shin = L[b].quaternion.clone();
    const yaw = hips + (inside ? k * clamp(k * wrapPi(way - hips) + Math.PI / 2, 0.3, CATCHES.OPEN) : clamp(wrapPi(way - hips), -0.5, 0.5)), pit = inside ? 0 : 0.3, want = held(_q, yaw, pit), sole = _q3.copy(want), A = _a, H = rig.wp[a], down = new THREE.Vector3(0, -1, 0).applyQuaternion(rig.wq[0]); let low = 0;
    /** the ankle under that spot, no nearer to his hip than a leg folds. A ball he runs in under would lift his thigh to his chest: then the boot stays `low` radians below it */
    const look = () => { A.set(inside ? -k * off : 0, inside ? up : up + off, on).applyQuaternion(sole).negate().add(B).sub(H); if (low) A.applyAxisAngle(_d.crossVectors(A, down).normalize(), low); A.setLength(Math.max(CATCHES.FOLD, A.length())).add(H); }; look();
    for (let i = 0; i < 4; i++) { rig.reach(a, b, c, A, KNEE); this.kneeUp(s, A, inside ? CATCHES.KNEE : 0); rig.bendTo(a, b, c, this.knees); sole.copy(rig.wq[b]).rotateTowards(want, CATCHES.ANKLE); ankle(sole.premultiply(_q2.copy(rig.wq[b]).invert()), k).premultiply(rig.wq[b]); low = Math.max(0, low + _d.subVectors(rig.wp[b], H).angleTo(down) - CATCHES.LIFT); look(); }
    L[a].quaternion.copy(thigh); L[b].quaternion.copy(shin); rig.fk(a); return [A.x, A.y, A.z, yaw, pit];
  }
  /** the knee over an ankle at `A`: up in front of his hips, and `open` radians from there out to the side, less when his boot is out there already */
  private kneeUp(s: number, A: THREE.Vector3, open: number) {
    const rig = this.view.rig, K = this.knees, H = rig.wp[rig.idx['thigh' + SIDE[s]]], out = _c.set(SD[s], 0, 0).applyQuaternion(rig.wq[0]), a = open * (1 - Math.max(0, K.subVectors(A, H).normalize().dot(out))); K.cross(out).multiplyScalar(SD[s] * Math.cos(a)).addScaledVector(out, Math.sin(a)).add(H);
  }
  /** A knee that comes up with a boot for a ball out of the air needs the room his hands are in: both arms go out to the sides before it, the one next to it further, and that keeps him in balance on the other leg */
  private poise(H: Cue['hit'], out: Pose) {
    if (!H?.boot) return 0; const w = H.dt > 0 ? smooth(0.25, 0.1, H.dt) : smooth(-0.45, -0.2, H.dt); for (const n of SIDE) { const near = n === H.part, set = (c: string, x: number) => { out[CH[c + n]] += (x - out[CH[c + n]]) * w; }; set('arA', near ? 62 : 46); set('arF', near ? -8 : 12); set('foF', 38); } return w;
  }
  /** his head goes down to a low ball with the turf under his boots: they stay where they are and his knees give. `floor` = no boot goes below that */
  private crouch(n: string, floor: number) {
    const rig = this.view.rig, I = rig.idx, c = I['foot' + n], e = I['toe' + n], N = this.neck, up = floor - Math.min(rig.lowest(2, c), rig.lowest(2, e)); if (up <= 0) return;
    const k = Math.min(1, up / 0.06); _q.copy(rig.wq[c]); rig.reach(I['thigh' + n], I['shin' + n], c, _a.copy(rig.wp[c]).add(_b.set(-N.x * k, up, -N.z * k)), KNEE); rig.wq[c].copy(_q); rig.local(c); rig.fk(e);
  }
  private neck = new THREE.Vector3();
  /** however his trunk lies in the air or on the turf, his head turns to what he looks at, as far as a neck goes: a part of it neck, the rest head */
  private follow(dt: number, w: number, look: THREE.Vector3, sf: number, cf: number, sx: number, sy: number) {
    const A = this.after, beaten = BEATEN.test(this.clip), V = this.outranV; if (this.fresh) A.set(0, 0, 0); if (this.fresh || !beaten) V.set(0, 0, 0); if (w <= 0 && A.lengthSq() < 1e-6) { this.over = 0; return; } const rig = this.view.rig, n = rig.idx.neck, h = rig.idx.head, back = _q3.copy(rig.wq[rig.idx.chest]).invert(), d = this.toLocal(look.x, look.y, look.z, sf, cf, sx, sy, _a).sub(rig.wp[h]).applyQuaternion(back);
    const sky = _d.set(0, 1, 0).applyQuaternion(back), up = sky.x, f = _b.set(0, 0, 1).applyQuaternion(rig.wq[h]).applyQuaternion(back);
    if (beaten) { // like a spring, so that his head neither leaps off nor stops dead, and on its way it gets no further round and no higher than it may in the end
      const clip = CLIPS[this.clip], u = this.ct - clip.hit, rest = smooth(0, PAST.CALM, this.ct - clip.dur + PAST.DOWN), om = lerp(...PAST.SOON, smooth(...PAST.PASSES, u)); this.over = this.clip.endsWith('_M') ? 1 : -1 /* he falls to the other side */;
      const to = lookBack(d, sky, this.over, u), c = _c.crossVectors(f, to), s = c.length(); c.multiplyScalar(s > 1e-4 ? (Math.atan2(s, f.dot(to)) / s) * w * (1 - PAST.EASES * rest) : 0);
      if (this.fresh) A.copy(c); else for (const k of ['x', 'y', 'z'] as const) { const [x, v] = calm(A[k] - c[k], V[k], om, dt); A[k] = c[k] + x; V[k] = v; }
      const g = A.length(), face = d.copy(f); if (g > 1e-4) face.applyAxisAngle(_c.copy(A).divideScalar(g), g); this.headTo(f, bounded(face, sky, PAST.SLACK + 1 - w /* the way he held it before the leap is his own */)); this.bend(); return;
    }
    let a = Math.atan2(d.x, d.z); if (Math.abs(a) < 1.9) this.over = Math.sign(a); else { if (Math.abs(up) > 0.3 || !this.over) this.over = Math.sign(up); a = this.over * 9; } a = clamp(a, -1.25, 1.25); const e = clamp(Math.atan2(d.y, hypot(d.x, d.z)), -0.7, 0.7);      // seen from his chest. What is behind him he looks for over the shoulder that is up
    d.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    const c = _c.crossVectors(f, d), s = c.length(); c.multiplyScalar(s > 1e-4 ? (Math.atan2(s, f.dot(d)) / s) * w : 0); A.lerp(c, this.fresh ? 1 : 1 - Math.exp(-dt * 9)); this.bend();
  }
  /** A keeper in his crouch or on the run holds his head up already, and then the ball is high above him: beyond ALONE his back comes up as well, the more the further he has to look, and his
   *  neck never gets to its end. His head points where it did, and his legs know nothing of it */
  private rear(out: Pose) {
    const up = -out[CH.nkF] - out[CH.hdF], more = up - ALONE; if (more <= 0) return;
    const room = NECK.UP / DEG - ALONE, back = more - room * (1 - Math.exp(-more / room)), k = 1 - back / up; out[CH.nkF] *= k; out[CH.hdF] *= k; out[CH.spF] -= back * 0.55; out[CH.chF] -= back * 0.45;
  }
  /** turns the head by `after` */
  private bend() {
    const A = this.after, g = A.length(); if (g < 1e-3) return; const rig = this.view.rig, n = rig.idx.neck, h = rig.idx.head, c = _c.copy(A).divideScalar(g).applyQuaternion(rig.wq[rig.idx.chest]); rig.wq[n].premultiply(_q.setFromAxisAngle(c, g * 0.4)); rig.local(n); rig.fk(n); rig.wq[h].premultiply(_q.setFromAxisAngle(c, g * 0.6)); rig.local(h); rig.fk(h);
  }
  /** Somebody on his feet or in a jump who does not let a thing out of his sight. His head starts from where it is and goes after it like a spring, a moment behind; what the trunk does
   *  underneath does not shake it. It gets as far as a neck goes and stays there, also when the thing goes on over his head. `feet` = a ball that comes down in front of his feet: there his eyes do the
   *  rest, his nose does not point straight into the turf, where the smallest step of the ball would turn his head right round. And when he turns away from it his head does not go across his chest from one
   *  shoulder to the other: false = it is behind him, he has lost it */
  private pursue(dt: number, om: number, look: THREE.Vector3, feet: boolean, sf: number, cf: number, sx: number, sy: number) {
    const rig = this.view.rig, h = rig.idx.head, q = rig.wq[h], chest = rig.wq[rig.idx.chest], G = this.sight, V = this.sightV, world = (v: THREE.Vector3) => v.set(v.x * cf + v.z * sf, v.y, v.z * cf - v.x * sf), f = _b.set(0, 0, 1).applyQuaternion(q);
    const d = this.toLocal(look.x, look.y, look.z, sf, cf, sx, sy, _a).sub(rig.wp[h]).sub(_c.set(0, 0.11, 0.07).applyQuaternion(q)); d.applyQuaternion(_q3.copy(chest).invert()); if (feet && d.z < d.length() * (G.w > 0 ? -0.3 : -0.1) /* he finds it again a little later than he loses it: his head does not dither */) return false;
    neck(d); d.applyQuaternion(chest); if (feet) { d.z = Math.max(d.z, lerp(-1, 0.7, smooth(0.6, 0.9, -d.y))); d.normalize(); } world(d);
    if (this.fresh) { G.set(d.x, d.y, d.z, 1); V.set(0, 0, 0); } else if (G.w <= 0) { const from = _c.copy(f).applyQuaternion(_q3); if (G.w) from.applyAxisAngle(_d.copy(this.after).normalize(), this.after.length()) /* it was still on its way back */; const over = neck(_d.copy(from)); world(from.applyQuaternion(chest)); G.set(from.x, from.y, from.z, 1 + Math.max(0, over)); V.set(0, 0, 0); }      // further round than that already: he comes back softly
    const e = Math.exp(-om * dt), x = _c.set(G.x, G.y, G.z).sub(d), c = _d.copy(V).addScaledVector(x, om), slack = (G.w - 1) * e; d.addScaledVector(x, e).addScaledVector(c, dt * e).normalize(); V.addScaledVector(c, -om * dt).multiplyScalar(e);
    const from = _c.set(G.x, G.y, G.z), toChest = () => d.set(d.x * cf - d.z * sf, d.y, d.x * sf + d.z * cf).applyQuaternion(_q3); G.set(d.x, d.y, d.z, 1 + slack); toChest(); neck(d, slack);
    if (feet && dt > 0) { // his chest may spin round under him, the end of his neck does not throw his head after it or into the turf: it comes round the arc as fast as a head can, for a moment he is twisted a little further than he likes
      world(d.applyQuaternion(chest)); const low = Math.min(-0.8, from.y); if (d.y < low) { const k = Math.sqrt((1 - low * low) / Math.max(1e-6, 1 - d.y * d.y)); d.set(d.x * k, low, d.z * k); }
      V.multiplyScalar(brake(d, from, HEAD.TOP * DEG * dt)); G.set(d.x, d.y, d.z, 1); toChest(); G.w += Math.max(slack, neck(_d.copy(d)));
    }
    f.applyQuaternion(_q3); const A = this.after, was = _q2.set(A.x, A.y, A.z, 0); this.headTo(f, d); if (dt > 0) this.afterV.set(A.x - was.x, A.y - was.y, A.z - was.z).divideScalar(dt).clampLength(0, 6); this.bend(); return true;
  }
  /** He has seen enough of it: his head comes back into the movement he is in, out of the turn it was just making */
  private letGo(dt: number) {
    const A = this.after, V = this.afterV; for (const k of ['x', 'y', 'z'] as const) [A[k], V[k]] = calm(A[k], V[k], LETS_GO, dt); if (A.lengthSq() + V.lengthSq() * 1e-2 > 1e-6) { this.sight.w = -1; this.bend(); } else { this.sight.w = 0; A.set(0, 0, 0); }
  }
  /** What a keeper was after is safe or gone: his head comes back into the movement he is in from where it points on the pitch, so neither a body that whirls round under it nor the swing of a throw
   *  tears it along. The longer it takes the closer it keeps to that movement, until it is one with it */
  private headBack(dt: number, sf: number, cf: number) {
    const rig = this.view.rig, G = this.sight, V = this.sightV, f = _b.set(0, 0, 1).applyQuaternion(rig.wq[rig.idx.head]), d = _a.set(f.x * cf + f.z * sf, f.y, f.z * cf - f.x * sf), from = _c.set(G.x, G.y, G.z);
    const om = SETTLES.QUICK / Math.max(0.02, 1 - this.eased / SETTLES.FOR), slack = (G.w - 1) * Math.exp(-om * dt); for (const k of ['x', 'y', 'z'] as const) { const [x, v] = calm(from[k] - d[k], V[k], om, dt); d[k] += x; V[k] = v; }
    const left = brake(d.normalize(), from, HEAD.TOP * DEG * dt); V.multiplyScalar(left); if (left === 1) this.eased += dt; /* as long as he cannot keep up with it that does not count */ G.set(d.x, d.y, d.z, 1 + slack);
    const back = _q3.copy(rig.wq[rig.idx.chest]).invert(); d.set(G.x * cf - G.z * sf, G.y, G.x * sf + G.z * cf).applyQuaternion(back); neck(d, slack); this.headTo(f.applyQuaternion(back), d);
    if (this.eased >= SETTLES.FOR && this.after.lengthSq() < 1e-4) { G.w = 0; this.after.set(0, 0, 0); } else this.bend();
  }
  /** seconds of that, without those in which his neck was at its fastest */ private eased = 0;
  /** `after` = from the way his head is drawn to `d`, both seen from his chest */
  private headTo(f: THREE.Vector3, d: THREE.Vector3) { const c = this.after.crossVectors(f, d), s = c.length(); c.multiplyScalar(s > 1e-4 ? Math.atan2(s, f.dot(d)) / s : 0); }
  /** where his head points, seen from the pitch, how fast that changes; w = 0 it is after nothing, -1 it comes back, 1 it is after something, and more by what it was round too far when that began */ private sight = new THREE.Vector4(0, 0, 0, 0); private sightV = new THREE.Vector3();
  /** that turn of the head as axis times angle, seen from his chest, how fast it changes, and the shoulder he looks over */ private after = new THREE.Vector3(); private afterV = new THREE.Vector3(); private over = 0; /** and how fast it changes while he looks after a ball that has beaten him */ private outranV = new THREE.Vector3();

  /** the last thing in every picture, after `update` and his hands on or off his head */
  cloth(dt: number) {
    if (this.props) this.propped();
    const u = this.view.u, s = Math.sin(this.f), c = Math.cos(this.f), v = hypot(this.vx, this.vz), sw = u.uSway.value as THREE.Vector3;
    sw.x = damp(sw.x, clamp(-(this.vx * c - this.vz * s) * 0.0035 - this.lx * 0.008, -0.03, 0.03), 9, dt); sw.z = damp(sw.z, clamp(-(this.vx * s + this.vz * c) * 0.0038 - this.lz * 0.008, -0.035, 0.03), 9, dt); u.uFlap.value = damp(u.uFlap.value, clamp01(v / 8.5), 6, dt); u.uDirt.value = this.dirt;
  }
}
const wrap1 = (x: number) => x - Math.round(x);
export type { Pose };
