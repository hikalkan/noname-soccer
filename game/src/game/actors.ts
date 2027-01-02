import * as THREE from 'three';
import { clamp, clamp01, damp, DEG, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import { Body, newCue, type Cue } from '../player/body.ts';
import { acted, CLIPS, fallen, getsUp } from '../player/clips.ts';
import { CATCH, PALM } from '../player/cradle.ts';
import { Face, type Mood } from '../player/face.ts';
import { Footing } from '../player/footing.ts';
import { Gather } from '../player/gather.ts';
import { Headhold } from '../player/headhold.ts';
import { CH } from '../player/pose.ts';
import { HAIRS, PlayerView, type Look } from '../player/view.ts';
import type { Team } from '../player/kit.ts';
import { neutral } from '../player/wardrobe.ts';
import { alone, Beaten, drawn, lone } from './beaten.ts';
import { CUSHION } from './cushion.ts';
import { check } from './dribble.ts';
import { F } from './field.ts';
import { BIG } from './gait.ts';
import { ASTRAY, comes, turned } from './glove.ts';
import type { GoalBeat } from './goalbeat.ts';
import { HEED, Heed } from './heed.ts';
import type { Wits } from './highlight.ts';
import { faceDice, SQUADS } from './identity.ts';
import { ASK, OfferHand } from './offerhand.ts';
import type { Stage } from './parade.ts';
import { WIDE } from './penalty.ts';
import { Protest, TALK } from './protest.ts';
import type { Cut } from './reel.ts';
import { FETCH, Retrieve } from './retrieve.ts';
import { G, type Sim } from './sim.ts';
import { SlideLeg } from './slideleg.ts';
import { BODY, force, inAir } from './strike.ts';
import { boot, tap } from './tricks.ts';
import type { Duel, KickPlan, Pl, Save, Trap } from './types.ts';

const HC = ['#15100c', '#2a1a10', '#4a2c16', '#100d0b', '#0c0a0a', '#6b4423'];
export const NUMS = [1, 2, 4, 5, 3, 7, 8, 6, 11, 9, 10];
/** what a replay needs of a body: place, turn, hips, every joint and the face */
const JOINTS = 21, FACE = 8 + JOINTS * 4, HANDS = FACE + 6, FRAME = HANDS + 2, N = 25;
const JOY = ['kneeslide', 'fistpump', 'roar', 'backflip', 'clapup', 'lift', 'wings', 'belly', 'badge', 'ears', 'hug'];
/** the middle of a ball that is held against the hip, seen from the right hand of the clip 'p_carry' */
const UNDER: [number, number, number] = [0.042, -0.152, 0];
/** Both hands over his head: caught or fisted away. How quickly his head goes after such a ball and round the pitch afterwards, 1/s, how far ahead of it he looks, seconds: less than his neck is behind.
 *  And after how many seconds in his gloves the ball is safe */
const HIGH = /^gk_(claim|high|punch)/, /** the ball at his chest, his knees bent */ LOW = 1.25, GAZE = { /** 1/s */ BALL: 19, FIELD: 9, /** s */ AHEAD: 0.09, SAFE: 0.6 };
/** A keeper's boot goes out to the ball from under his hips. One that is AHEAD of him, m, it has straight in front of it. One that is level with him or has nearly gone by he meets with the inside of it, from his own side:
 *  so much OUT for every metre up the pitch the boot then looks. Behind such a ball his leg would have to get round it first, and it is not long enough for that */
const SOLE = { AHEAD: 0.3, OUT: 0.9 };
/** A throw-in. How far he turns from the straight way into the pitch while he waits, radians, and how much of that when he only looks round; seconds until he has the ball up in front of his forehead;
 *  as far into his throw he is then, seconds; the share of its pace it may lose while the picture brings it from his hands to where the simulation has it, and seconds after which it is there;
 *  that long before he lets go it is up in front of his forehead when he has only just picked it up */
const THROW = { TURN: 0.95, IDLY: 0.2, LIFT: 0.4, UP: 0.13, LAG: 0.22, JOIN: 0.42, LATE: 0.065 };
/** small things people do with their hands: name, seconds into it, seconds until the next idea */
interface Gesture { n: string; t: number; wait: number; /** he asks for the ball with it */ ask?: boolean; /** the arm he has called for it with, 1 = his left, -1 = his right, and match time of the last picture in which he did */ arm?: number; called?: number; /** his hands belong to the foul */ foul?: boolean }
interface Mark { x: number; z: number; f: number; vx: number; vz: number }
/** A shoulder counts while the middles of the two are still further apart than two shoulders are wide. In the picture whoever throws it goes the rest of the way over the foot he stands on, until the two of them touch, and no more than MOST, m;
 *  seconds until he is there and m/s at most on that way, seconds he stays in it, and how quickly he is back above his feet, 1/s */
const SHOULDER = { MOST: 0.36, IN: 0.1, PACE: 5, STAY: 0.035, BACK: 7 };
/** what somebody at his side runs into, as balls: from this joint so much of the way to that one, and how thick he is there, m */
const BULK: [string, string, number, number][] = [['arm', 'fore', 0, 0.08], ['arm', 'fore', 0.5, 0.065], ['arm', 'fore', 1, 0.055], ['chest', 'arm', 0.45, 0.13], ['spine', 'chest', 0.3, 0.15], ['head', 'neck', -1, 0.1]];
/** he throws his shoulder at somebody */
const barging = (p: Pl) => p.state === 'charge' && p.clip.startsWith('barge');
/** No cut covers a throw-in: whoever the simulation puts further from the ball walks there. The longest way, m, is that of a rival behind the line who has to be beside the thrower in the pitch, 3.8 and what his picture is behind.
 *  Beyond that he has been put somewhere else */
const WALKED = 4.5;
/** a man who is stepped up to after a foul: how soon he has come round to the other one, 1/s, and how fast his feet turn him at most, rad/s. At the end of his neck his head goes round with him, and that is as fast as a head can */
const ROUND = { SOON: 13, TOP: 11, /** the same for somebody the dead ball has turned round, who has only just got up: nothing calls him */ SOFT: 7 };
/** A restart puts the men in their places. m in one step from which nobody has got there on his own feet, and m in one frame of a replay from which nothing has moved there: a man, the ball */
const PUT = 0.5, RELAID = { MAN: 1, BALL: 3 };
/** and it has everybody on his legs at once, also one who still lies there. s a slide lasts in the simulation; from where on in a fall that does not say so itself he gets up, s, the share of its pace that takes then, and how soon he goes over to that, 1/s; how soon he stops sliding, 1/s;
 *  how far the match may run away from him meanwhile before he hurries, m, and how far once the ball is in play again before he leaves off; s in which he goes easy on his legs afterwards */
const SLID = 1.12, GETS_UP = { FROM: 0.65, PACE: 0.65, SOON: 10, BRAKES: 6, FAR: 2, NEAR: 0.8, AFTER: 0.4 };
/** On his legs again he runs after the match. He gathers pace like everybody there, m/s2; so much faster than the match he comes nearer to it at most, m/s, and less in time so that he does not run past his place, 1/s; and until the ball is in play nobody sees him run faster than that, m/s */
const AFTER_IT = { PULL: 20, GAINS: 5, HOLDS: 8, TOP: 8.4 };
/** an arm that points: from the shoulder to the tips of his fingers, m. The elbow keeps a little of its bend */
const GUN = 0.68;
/** An arm up to call for the ball. He leans into a turn or brakes and both arms go out for balance: over his head that would lay it down sideways. Degrees it has come up from his side until it counts as up, how far out from
 *  straight up it is at most, and so many more until it is held there with all he has; the two halves of it, m, and how far beyond his wrist `hands` of body.ts has what he reaches for;
 *  seconds until it is down again */
const CALL = { UP: [60, 120], OUT: 26, SLACK: 8, HALF: 0.3, PALM: 0.145, SINK: 0.2 };
/** a keeper who waits for a penalty: how far down he is until the run-up, 0..1, and seconds after the whistle at which he sees to his glove */
const LINE = { EASY: 0.55, CUFF: 0.2 };
/** The ball is dead: s after the whistle until his eyes leave it, s they stay on one thing, and m from which he still looks at an official or at the men of a foul, and at anybody else */
const IDLE = { SOON: [0.12, 0.5], FOR: [0.7, 1.5], REF: 34, MAN: 14 };
/** s his eyes are ahead of his head, and radians from what they were on from which it is something else */
const LEAD = { FOR: 0.05, FROM: 0.2 };
/** A shot that is by a keeper before he has done anything about it. No further than NEAR beside him, m, he starts at it: seconds until his glove is as far as it gets, and until that is over. Faster than PACE, m/s, he is on his way somewhere already.
 *  Not further than LINE, m, off his goal line the simulation throws him after it as soon as he knows, and that is his movement then */
const STARTS = { NEAR: 2.5, HIT: 0.05, FOR: 0.15, PACE: 2, LINE: 2 };
/** A rival with the ball that near, m, may shoot before a keeper sees anything of it: from FROM on he draws in his arms, at ALL they are where he wants them */
const CLOSE = { FROM: 18, ALL: 9 };
/** A ball a keeper picks up off the turf: s that are gone at most when the picture first sees him at it, how deep in his crouch he is down there, and s his arm and his leg need when he throws or punts it at once: up to then he brings it up */
const PICKS = { NEW: 0.1, GUARD: 0.9, gkthrow: 0.15, gkkick: 0.2 };
/** A body as capsules: from joint to joint, and how thick, m. ENDS = what is no joint itself: the one it sits on, and where */
type Limb = readonly [from: string, to: string, thick: number];
const SIDES = ['L', 'R'], ENDS: Record<string, [string, number, number, number]> = { top: ['head', 0, 0.17, 0.02], tipL: ['handL', 0.11, -0.11, 0], tipR: ['handR', -0.11, -0.11, 0] };
const ARM = SIDES.map((s): Limb[] => [['arm' + s, 'fore' + s, 0.045], ['fore' + s, 'hand' + s, 0.036], ['hand' + s, 'tip' + s, 0.03]]);
const TRUNK: Limb[] = [['hips', 'chest', 0.13], ['chest', 'neck', 0.1], ['armL', 'armR', 0.07], ['neck', 'top', 0.085], ...SIDES.flatMap((s): Limb[] => [['thigh' + s, 'shin' + s, 0.07], ['shin' + s, 'foot' + s, 0.05]])];
const FLESH = [...new Set([...TRUNK, ...ARM.flat()].flatMap(([a, b]) => [a, b]))], /** what moves with a hand */ REST = SIDES.map((s) => ['fore' + s, 'hand' + s, 'tip' + s]);
/** the axis an elbow bends about, left and right, as in body.ts */
const HINGE = [-1, 1].map((s) => new THREE.Vector3(-Math.SQRT1_2, s * Math.SQRT1_2, 0));
/** Friends in their joy stand shirt to shirt. A hand that would go into one of them stays on him and slides along him: its own man takes it in to his chest, only as far as that needs.
 *  From middle to middle, m, up to which they are looked at; how deep a shirt gives way, m; that many seconds ahead he feels somebody run up to him; how quickly the hand sets off, how quickly it goes in at most and out again, shares of its way in a second: a hand at rest gathers pace, it has all of it once it is SOFT of its way in; how often a picture looks again */
const TACT = { NEAR: 1.7, GIVES: 0.005, FEELS: 0.045, OFF: 5, SOFT: 0.25, IN: 15, OUT: 3, LOOKS: 5 };
/** a keeper on the turf: the saves that leave him there, m from him in which others look where they put their feet, and seconds: before he is down from which on they do, or his body would come down on their legs, before he stands again in which they no longer do,
 *  after the ball until his arms have nothing more to do with it, and after a strike until that leg is free */
const LIES = { FLAT: ['low', 'mid', 'top'], NEAR: 2, FALLS: 0.085, RISES: 0.3, IDLE: 0.1, STRUCK: 0.12 };
/** a friend beside him, and how much nearer he will be in a moment, m */
interface Near { id: number; soon: number }
/** one arm of his: how far it is in, 0..1, how far it may be in this picture, and the way of the wrist, from where his pose has it to his chest, seen from his body */
interface Tuck { in: number; most: number; from: THREE.Vector3; to: THREE.Vector3 }
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
/** from line to line, p-q and a-b, m */
function apart(p: THREE.Vector3, q: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) {
  _a.subVectors(q, p); _b.subVectors(b, a); _w.subVectors(p, a); const A = _a.lengthSq() || 1e-9, B = _b.lengthSq() || 1e-9, c = _a.dot(_b), d = _a.dot(_w), e = _b.dot(_w), n = A * B - c * c;
  let s = n > 1e-9 ? clamp01((c * e - d * B) / n) : 0, t = (c * s + e) / B; if (t < 0 || t > 1) { t = clamp01(t); s = clamp01((c * t - d) / A); } return _w.addScaledVector(_a, s).addScaledVector(_b, -t).length();
}

/** how real time becomes game time: app.ts plays with it, tools/contacts.ts measures with it */
export interface Clock { /** game time that still waits for its step */ acc: number; ts: number; tsWant: number; /** real seconds the picture is held, and those of slow motion after it */ stop: number; slow: number; /** game time until the picture shows the blow it will be held for */ due: number; /** a goal is being told, and once nothing is held any more it has a pace of its own until that is over */ curve?: GoalBeat | null }
const STEP = 1 / 60, HELD = 0.03;
/** `dt` real seconds in game time. A blow is reported while its step is calculated, and that step is still to be drawn: the picture runs on until boot and ball are together and is held there, not on the way to it */
export function pass(c: Clock, dt: number): number {
  const curve = c.curve && !c.curve.over ? c.curve : null; if (c.stop <= 0) { if (curve && dt > 0) { const run = curve.run(dt); c.ts = run / dt; return run; } if (c.slow > 0) { c.slow -= dt; c.ts = damp(c.ts, c.tsWant, 24, dt); } else c.ts = damp(c.ts, 1, 7, dt); return dt * c.ts; }
  const v = Math.max(c.ts, 0.35), run = Math.min(c.due, dt * v), held = dt - run / v; c.due -= run; if (held < 1e-6) return run; c.stop -= held; c.ts = HELD; if (!curve || c.stop >= 0) return run + held * HELD;
  const late = -c.stop; c.stop = 0; return run + (held - late) * HELD + curve.run(late); /* the hold has ended between two pictures: the rest of this one belongs to the goal, or a slow screen would be behind */
}
/** after every step: has it stopped the clock? `was` = what was left of the last stop. Returns the game time a slow screen would have drawn beyond the blow; it is dropped */
export function blow(c: Clock, was: number): number {
  if (c.stop <= was || (was > 0 && !c.due)) return 0; const over = Math.max(0, c.acc - STEP); c.acc -= over; c.due = STEP - c.acc; return over;      // held already: that picture stays, only longer
}

/** 22 players and three officials: translates the state of the simulation into bodies */
export class Actors {
  group = new THREE.Group(); a: Body[] = []; ball = new THREE.Vector3(); ballQ = new THREE.Quaternion(); private spin = new THREE.Vector3(); private pb = new THREE.Vector3(); private hand = 0; private away = new THREE.Vector3(); private was: Mark[] = []; private cue: Cue = newCue(); private spot: { x: number; y: number; z: number; dx: number; dz: number; /** how fast the ball has left, 0 = not yet, -1 = without him */ pace: number; force: number; /** how far round from where he faces a header gets to him */ ear: number; /** the ball he takes comes down on him more than it comes at him */ falls: boolean; /** the strike he was in before the last step, its clip and how far it was */ kick: KickPlan | null; clip: string; t: number }[] = []; private ges: Gesture[] = []; private faces: Face[] = []; private feels: { m: Mood; t: number }[] = [];
  // replay ring buffer: every joint, so any angle can be re-shot
  private cap = 60 * 14; private rec = new Float32Array(this.cap * FRAME * N); private recB = new Float32Array(this.cap * 8); head = 0; count = 0; /** frames recorded since the beginning */ total = 0;
  private blob!: THREE.InstancedMesh; private flags: { pole: THREE.Group; cloth: THREE.Mesh; id: number }[] = [];
  sim: Sim;      // written out so that node can load it for tools/contacts.ts
  /** a scene before or after the match: it tells everybody where to look, whose hand to take and who carries the ball. null = the ball has their eyes, as in every match */ stage: Stage | null = null;
  /** after a goal: whom everybody looks at and where his hand goes (highlight.ts). null = no goal is being told */ party: { wits(id: number): Wits | null } | null = null;
  /** Eyes on a face, an arm out towards somebody or a hand on his shoulder: all of it goes to where his bones are, on his feet or on his knees. A hand on a shoulder takes the trunk along a little, a hand that points does not */
  private heart(p: Pl, C: Cue, k: number) {
    if (p.state !== 'emote') return;
    const S = this.sim, so = S.so;
    if (so?.stage === 'after' && so.how === 'goal' && p === S.pk?.taker && !p.lookBall) {
      // Follow the turn with the eyes, then pick out the team at halfway.
      const a = p.face + (p.aim === 0 ? -1 : 1) * 0.6 * smooth(1.08, 0.6, so.t);
      C.look.set(p.x + Math.sin(a) * 9, 1.6, p.z + Math.cos(a) * 9);
      C.look.lerp(_v.set(0, 1.6, p.team ? 4 : -4), smooth(0.8, 1.24, so.t));
      if (C.clip.startsWith('fistpump') && C.t >= CLIPS[C.clip].dur) C.clip = '';
      return;
    }
    const w = this.party?.wits(p.id); if (!w) return; const q = w.to && this.a[w.to.id], I = q?.view.rig.idx, m = this.was[p.id], x = lerp(m.x, p.x, k), z = lerp(m.z, p.z, k);
    if (q) this.joint(q, I!.head, C.look, 0, 0.08, 0); else if (w.ahead) C.look.set(x + Math.sin(p.face) * 7, w.ahead, z + Math.cos(p.face) * 7); C.gaze = Math.max(C.gaze, w.gaze); if (!q || w.up <= 0 || C.hit) return;
    const l = this.joint(q, I!.armL, _v), r = this.joint(q, I!.armR, _w), at = hypot(l.x - x, l.z - z) < hypot(r.x - x, r.z - z) ? l : r, up = smooth(0, 1, w.up); if (w.on) { C.hit = { part: 'hands', one: w.one, x: at.x, y: at.y + 0.09 + w.pat, z: at.z, dt: lerp(0.3, 0.02, up), dx: 0, dz: 0, keep: true }; return; }
    const own = this.a[p.id], o = own.view.root.position, s = this.joint(own, own.view.rig.idx[w.one ? 'armR' : 'armL'], _v), sx = x + s.x - o.x, sz = z + s.z - o.z, dx = C.look.x - sx, dy = C.look.y - 0.25 - s.y, dz = C.look.z - sz, d = GUN / (hypot(dx, dy, dz) || 1); C.hit = { part: 'hands', one: w.one, x: sx + dx * d, y: s.y + dy * d, z: sz + dz * d, dt: -0.3 * (1 - up), dx: 0, dz: 0, keep: true };
  }
  /** both arms of everybody at the party */ private tucks: Tuck[][] = []; /** where their limbs are in this picture */ private flesh: Record<string, THREE.Vector3>[] = [];
  private limbs(id: number, names = FLESH) { const a = this.a[id], I = a.view.rig.idx, o = (this.flesh[id] ??= Object.fromEntries(FLESH.map((n) => [n, new THREE.Vector3()]))); for (const n of names) { const [on, x, y, z] = ENDS[n] ?? [n, 0, 0, 0]; this.joint(a, I[on], o[n], x, y, z); } }
  /** his hand lies on the shoulder of the other one: that is meant */
  private holds(p: Pl, q: Pl) { const w = this.party!.wits(p.id); return !!w && w.on && w.up > 0 && w.to === q; }
  /** how deep his arm is in one of his friends, m. Where two arms meet each of them does half of it */
  private sunk(id: number, s: number, by: Near[]) {
    const own = this.flesh[id]; let deep = 0;
    for (const q of by) { const his = this.flesh[q.id]; for (const [a, b, r] of ARM[s]) { const at = ([c, d, t]: Limb) => r + t + q.soon - apart(own[a], own[b], his[c], his[d]); for (const l of TRUNK) deep = Math.max(deep, at(l)); for (const arm of ARM) for (const l of arm) deep = Math.max(deep, at(l) / 2); } }
    return deep;
  }
  private tuck(id: number, s: number, o: Tuck) { const R = this.a[id].view.rig, I = R.idx, n = SIDES[s]; R.reach(I['arm' + n], I['fore' + n], I['hand' + n], _v.lerpVectors(o.from, o.to, o.in), HINGE[s]); this.limbs(id, REST[s]); }
  /** once per picture, when all of them have their poses: nobody's arm goes through a friend */
  private mingle(dt: number) {
    if (!this.party) return; const at = (p: Pl) => this.a[p.id].view.root, joy = this.sim.ps.filter((p) => p.state === 'emote' && at(p).visible), arms: { id: number; s: number; o: Tuck; by: Near[] }[] = [];
    const comes = (p: Pl, q: Pl) => { const x = p.x - q.x, z = p.z - q.z; return Math.max(0, ((q.vx - p.vx) * x + (q.vz - p.vz) * z) / (hypot(x, z) || 1)); };
    for (const p of joy) {
      const by = joy.filter((q) => q !== p && q.team === p.team && at(p).position.distanceTo(at(q).position) < TACT.NEAR && !this.holds(p, q) && !this.holds(q, p)).map((q): Near => ({ id: q.id, soon: comes(p, q) * TACT.FEELS })), R = this.a[p.id].view.rig, w = this.party.wits(p.id); if (by.length) this.limbs(p.id);
      (this.tucks[p.id] ??= SIDES.map(() => ({ in: 0, most: 0, from: new THREE.Vector3(), to: new THREE.Vector3() }))).forEach((o, s) => {
        o.most = Math.min(1, o.in + lerp(TACT.OFF, TACT.IN, clamp01(o.in / TACT.SOFT)) * dt); o.in = Math.max(0, o.in - TACT.OUT * dt); if (!o.in && !by.length) return; const arm = R.idx['arm' + SIDES[s]];
        o.from.copy(R.wp[R.idx['hand' + SIDES[s]]]); o.to.set(0, -0.2, 0.28).applyQuaternion(R.wq[R.idx.chest]).add(R.wp[arm]); if (o.in) this.tuck(p.id, s, o); if (by.length && !(w?.on && w.up > 0 && w.one === s)) arms.push({ id: p.id, s, o, by });
      });
    }
    for (let i = 0, more = true; more && i < TACT.LOOKS; i++) { more = false; for (const { id, s, o, by } of arms) { if (o.in >= o.most) continue; const deep = this.sunk(id, s, by); if (deep < TACT.GIVES) continue; o.in = Math.min(o.most, o.in + deep / o.from.distanceTo(o.to)); this.tuck(id, s, o); more = true; } }
  }
  /** whoever runs close by a keeper on the turf looks where he puts his feet */ private footing = new Footing((a, i, o, x, y, z) => this.joint(a, i, o, x, y, z));
  /** once per picture, when all of them have their poses: nobody's legs go through a keeper who lies there */
  private stepOver(dt: number) {
    const S = this.sim; for (const t of [0, 1]) {
      const g = S.gk(t), s = g.save; if (g.off || g.state !== 'dive' || !s || !LIES.FLAT.includes(s.kind) || !(s.again || (s.done && g.t >= s.land - LIES.FALLS)) || g.lock - g.t < LIES.RISES) continue;
      const own = this.a[g.id], c = own.view.root.position, runs = (p: Pl) => p.state === 'move' || (p.state === 'kick' && !!p.kick?.done && p.t > p.kick.at + LIES.STRUCK);
      this.footing.pass(dt, own, S.ps.filter((p) => p.idx && !p.off && runs(p) && this.a[p.id].view.root.position.distanceTo(c) < LIES.NEAR).map((p) => ({ a: this.a[p.id], ball: p.trap && !p.trap.done ? (p.trap.left ? 0 : 1) : -1, left: p.trap?.dt ?? 0 })), s.done && g.t > s.hit + LIES.IDLE && S.ball.owner !== g);
    }
    this.footing.rest(dt);
  }
  private direct(id: number, C: Cue) { const s = this.stage; if (!s) return; s.look(id, C.look); C.gaze = 1; const h = s.hand(id); if (h) C.hit = { part: 'hands', one: 1, x: h.x, y: h.y, z: h.z, dt: h.dt, dx: 0, dz: 0, keep: true }; }
  constructor(sim: Sim, home: Team, away: Team) {
    this.sim = sim;
    { const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), n = N * 3 + 2; g.setAttribute('k', new THREE.InstancedBufferAttribute(new Float32Array(n), 1)); this.blob = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: 'attribute float k; varying vec2 vU; varying float vK; void main(){ vU = uv * 2. - 1.; vK = k; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vU; varying float vK; void main(){ float r = clamp(1. - dot(vU, vU), 0., 1.); gl_FragColor = vec4(.004, .010, .002, r * r * vK); }' }), n); this.blob.frustumCulled = false; this.blob.renderOrder = 2; this.group.add(this.blob); }
    const own =(i: number, n: number) => { const x = Math.sin(i * 12.9898 + n * 78.233 + 4.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; }, face = (i: number): [number, number, number, number] => [own(i, 1), own(i, 2), own(i, 3), own(i, 4)];
    // height, bulk and how he carries himself are his club's business and end here, in the picture: the simulation knows nothing of them (ability.ts)
    const looks = (t: Team) => t.squad ?? SQUADS[0], look = (t: Team, i: number, k: number): Look => ({ face: face(faceDice(t, i, k)), skin: t.skin[i], hair: k === 1 && i === 7 ? null : HAIRS[(i * 3 + k * 5 + 1) % 8], hairColor: HC[(i * 5 + k * 2) % HC.length], beard: [0.2, 0.9, 0, 0.55, 0.1, 0.85, 0][(i + k * 3) % 7], fade: i % 3 ? 0.9 : 0.4, boots: t.boots[(i * 3 + k) % 7], height: looks(t)[i].height, bulk: looks(t)[i].bulk, num: NUMS[i], name: t.players[i], keeper: i === 0, band: i === 6 });
    for (const p of sim.ps) { const t = p.team ? away : home; this.add(new PlayerView(p.idx ? t.kit : t.gk, look(t, p.idx, t.cast ?? p.team))); this.a[p.id].view.rig.carriage = looks(t)[p.idx].carriage; }
    const judges = neutral(home.kit, away.kit); for (let i = 0; i < 3; i++) this.add(new PlayerView(judges, { face: face(i + 60), skin: [1, 3, 0][i], hair: ['side', 'crop', 'quiff'][i], hairColor: ['#1a1410', '#0c0a0a', '#4a2c16'][i], beard: [0, 0.6, 0.1][i], fade: 0.9, boots: '#10131a', height: [1, 0.98, 1.02][i], bulk: 1, num: 0, name: '' }));
    for (const id of [23, 24]) this.flag(id); this.sync(true);
  }
  /** From here on they play in `S`, which is this very moment of the match once more (net/flow.ts, copy). Nobody is put anywhere, only a save is known by who it is and not by its number */
  moves(S: Sim) { for (const t of [0, 1]) { const was = this.sim.gk(t).save, now = S.gk(t).save; if (was && this.met === was) this.met = now; this.lost[t].moves(was, now); } this.sim = S; }
  /** they leave the ground for good: everything that was made for them alone is given back to the GPU. Bodies, hair and the shirts somebody else still wears stay */
  dispose() {
    this.group.removeFromParent(); for (const a of this.a) a.view.dispose(); this.blob.geometry.dispose(); (this.blob.material as THREE.Material).dispose(); this.blob.dispose();
    for (const f of this.flags) for (const m of f.pole.children as THREE.Mesh[]) { const q = m.material as THREE.MeshStandardMaterial; m.geometry.dispose(); q.map?.dispose(); q.dispose(); }
  }
  private add(v: PlayerView) { v.root.scale.multiplyScalar(BIG); this.a.push(new Body(v)); this.group.add(v.root); this.was.push({ x: 0, z: 0, f: 0, vx: 0, vz: 0 }); this.spot.push({ x: 0, y: 0, z: 0, dx: 0, dz: 1, pace: 0, force: 1, ear: 0, falls: false, kick: null, clip: '', t: 0 }); this.ges.push({ n: '', t: 0, wait: 1 + Math.random() * 6 }); this.faces.push(new Face()); this.feels.push({ m: 'calm', t: 0 }); }
  /** an assistant without a flag is just a man on the touchline */
  private flag(id: number) {
    const g = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.56, 6).translate(0, 0.26, 0), new THREE.MeshStandardMaterial({ color: '#15181f', roughness: 0.4 })), c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; for (let i = 0; i < 4; i++) { x.fillStyle = (i + (i >> 1)) % 2 ? '#ff2d1f' : '#fff01f'; x.fillRect((i % 2) * 32, (i >> 1) * 32, 32, 32); } const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.40, 0.32, 8, 2).translate(0.20, 0.37, 0), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.12 })); pole.castShadow = cloth.castShadow = true; cloth.frustumCulled = false; g.add(pole, cloth); this.flags.push({ pole: g, cloth, id }); this.a[id].view.rig.bones.by.handR.add(g); this.hold(g, false);
  }
  private hold(g: THREE.Group, left: boolean) { const s = left ? 1 : -1; g.position.set(s * 0.05, -0.05, 0.03); g.quaternion.setFromUnitVectors(_v.set(0, 1, 0), _w.set(s * 0.68, -0.68, 0.27).normalize()); }

  /** soft dark spots under every boot, body and the ball: this is what glues them to the turf */
  contacts() {
    const M = this.blob.instanceMatrix.array as Float32Array, K = (this.blob.geometry.attributes.k as THREE.InstancedBufferAttribute); let n = 0;
    const put = (x: number, z: number, rx: number, rz: number, rot: number, k: number) => { const o = n * 16, c = Math.cos(rot), s = Math.sin(rot); M[o] = c * rx; M[o + 1] = 0; M[o + 2] = -s * rx; M[o + 3] = 0; M[o + 4] = 0; M[o + 5] = 1; M[o + 6] = 0; M[o + 7] = 0; M[o + 8] = s * rz; M[o + 9] = 0; M[o + 10] = c * rz; M[o + 11] = 0; M[o + 12] = x; M[o + 13] = 0.018; M[o + 14] = z; M[o + 15] = 1; K.array[n++] = k; };
    for (const a of this.a) {
      if (!a.view.root.visible) { for (let i = 0; i < 3; i++) put(0, 0, 0, 0, 0, 0); continue; }
      const I = a.view.rig.idx; this.joint(a, I.hips, _v); put(_v.x, _v.z, 0.66, 0.66, 0, 0.44 * clamp01(1.35 - _v.y * 0.35)); for (const f of [I.footL, I.footR]) { this.joint(a, f, _v); const h = Math.max(0, _v.y - 0.1); put(_v.x, _v.z, 0.19 + h * 0.3, 0.30 + h * 0.3, a.view.root.rotation.y, 0.95 * clamp01(1 - h * 2.1)); }
    }
    const under = (b: THREE.Vector3, r: number, k: number) => { const h = Math.max(0, b.y - 0.12); put(b.x, b.z, r + h * 0.10, r + h * 0.10, 0, k / (1 + h * 0.9)); }, o = this.stray; under(this.ball, 0.17, 0.9);
    if (o) under(o, 0.2, 0.95); /* a little wider: the soft spot of fx.ts lies under one ball only */ else put(0, 0, 0, 0, 0, 0); this.blob.instanceMatrix.needsUpdate = true; K.needsUpdate = true;
  }
  /** world position of a joint */
  joint(a: Body, i: number, o: THREE.Vector3, x = 0, y = 0, z = 0) { const r = a.view.root, R = a.view.rig; o.set(x, y, z).applyQuaternion(R.wq[i]).add(R.wp[i]).multiply(r.scale); const c = Math.cos(r.rotation.y), s = Math.sin(r.rotation.y), X = o.x; o.set(r.position.x + X * c + o.z * s, r.position.y + o.y, r.position.z - X * s + o.z * c); return o; }

  /** the middle of the ball a keeper has caught, as his left (0) or right (1) glove has it */
  private glove(a: Body, s: number, o: THREE.Vector3) { const c = a.cup, m = s ? -1 : 1; return this.joint(a, a.view.rig.idx[s ? 'handR' : 'handL'], o, m * lerp(CATCH.x, PALM.x, c), lerp(CATCH.y, PALM.y, c), lerp(CATCH.z, PALM.z, c)); }

  /** copy positions before a fixed step so rendering can interpolate */
  prev() { this.placed(); this.mark(); }
  private mark() { const S = this.sim; this.beaten(); this.startled(); this.faced(); this.protest.step(S); for (const p of S.ps) { this.keep(p.id, p.x, p.z, p.face, p.vx, p.vz); if (p.state === 'down' || p.state === 'slide') this.due[p.id] = (p.state === 'down' ? p.lock : SLID) - p.t; if (p.state === 'slide' && !S.rescue.lunge(p)) this.lead.clip(S, p); /* a slow screen has no picture of the step in which he goes down: which leg leads is made up there all the same */ const o = this.spot[p.id]; o.kick = p.state === 'kick' ? p.kick : null; o.clip = p.clip; o.t = p.t; } S.refs.forEach((r, i) => this.keep(22 + i, r.x, r.z, r.face, r.vx, r.vz)); this.pb.set(S.ball.x, S.ball.y, S.ball.z); }
  private keep(i: number, x: number, z: number, f: number, vx: number, vz: number) { const m = this.was[i]; m.x = x; m.z = z; m.f = f; m.vx = vx; m.vz = vz; }
  /** Looked at after every step. A dead ball moves everybody to where he belongs, also a man who has just been knocked over. Whoever cuts away from that says so (`sync`), and whoever has them walk there too (`ease`): behind a cut he simply
   *  stands. Nobody has said anything here, so he is seen all the time: his body goes there as it is, no picture shows him halfway across the pitch, and he does not forget his fall from one picture to the next */
  private placed() {
    for (const p of this.sim.ps) {
      const a = this.a[p.id], m = this.was[p.id], dx = p.x - m.x, dz = p.z - m.z; if (!p.idx || p.off || !a.shaken || (p.state !== 'move' && p.state !== 'down') || hypot(dx, dz) < PUT) continue;
      a.moved(dx, dz); if (Math.abs(wrapPi(p.face - a.f)) > TALK.SPUN) this.round[p.id] = { f: a.f - (this.slack[p.id]?.f ?? 0), v: 0, soon: ROUND.SOFT }; this.keep(p.id, p.x, p.z, p.face, p.vx, p.vz);
    }
  }
  /** the last ball a keeper has beaten away: when the step of it was over, and from where the simulation has it by then back to his gloves */
  private met: Pl['save'] = null; private metT = -9; private back = new THREE.Vector3();
  /** the leg that leads in a slide goes to the ball */ private lead = new SlideLeg();
  /** looked at after every step. The simulation lets such a ball go in the very step that turns it: in the picture gloves and ball are together at the end of that step, like boot and ball, and from there it joins its flight */
  private beaten() { const S = this.sim, b = S.ball; for (const t of [0, 1]) { const g = S.gk(t), s = g.save; if (!s?.done || s === this.met) continue; this.met = s; if ((s.out === 'parry' || s.out === 'tip') && b.last === g && !b.owner && this.back.set(s.x - b.x, s.y - b.y, s.z - b.z).length() < 1.2) this.metT = S.now; } }
  /** Whoever is stepped up to after a foul faces the other one from one step of the match to the next (shoulder.ts). In the picture he comes round to him on his own feet, the shorter way, and gathers pace first:
   *  `f` = the way he faces there, `v` = how fast that changes, rad/s. null = where the simulation has him face, as nearly always */
  private round: ({ f: number; v: number; /** how soon he is there, 1/s */ soon: number; /** where the other one stands, seen from him, if there is one */ to?: number } | null)[] = [];
  /** looked at after every step: who has been turned like that in it */
  private faced() { const S = this.sim; if (S.phase !== 'dead' || S.set?.why !== 'foul') return; for (const p of S.ps) { const m = this.was[p.id]; if (Math.abs(wrapPi(p.face - m.f)) > TALK.SPUN) { (this.round[p.id] ??= { f: m.f, v: 0, soon: ROUND.SOON }).to = m.f = p.face; } } }
  /** his eyes are on the other one as soon as he can see him, his body comes after them */
  private meets(p: Pl, C: Cue) { const o = this.round[p.id]; if (o?.to !== undefined && p.idx && Math.abs(wrapPi(o.to - o.f)) < TALK.ROUND[1]) C.look.set(p.x + Math.sin(o.to), 1.6, p.z + Math.cos(o.to)); }
  /** once per picture: how far he still is from there, radians, with the little he has opened up to somebody else. Who is still getting up stays as he lies, and turns when he stands */
  private comes(p: Pl, dt: number, k: number, opens: number) {
    const m = this.was[p.id], face = m.f + wrapPi(p.face - m.f) * k; if (this.rouses[p.id]?.clip) { const stays = wrapPi(this.a[p.id].f - face - opens - (this.slack[p.id]?.f ?? 0)); this.round[p.id] = { f: face + stays, v: 0, soon: ROUND.SOFT }; return stays + opens; }
    const o = this.round[p.id]; if (!o) return opens; const x = wrapPi(o.f - face), c = o.v + o.soon * x, e = Math.exp(-o.soon * dt), most = ROUND.TOP * dt;
    o.f += clamp(wrapPi(face + (x + c * dt) * e - o.f), -most, most); o.v = clamp((o.v - o.soon * c * dt) * e, -ROUND.TOP, ROUND.TOP); const left = wrapPi(o.f - face); if (Math.abs(left) < 0.01 && Math.abs(o.v) < 0.5 /* there, and not just on his way past it */) this.round[p.id] = null; return left + opens;
  }
  /** men whose fall the match has ended before they were up: where they are in it, how fast that goes on, 1 = as it is drawn, and how fast they still slide. No clip = he stands again and has only just got up; `runs` = he is still after the match, `vx` and `vz` are his own then */ private rouses: ({ clip: string; t: number; vx: number; vz: number; pace: number; runs: boolean } | null)[] = [];
  /** s the match had still left him on the turf before the last step */ private due: number[] = [];
  /** A restart has everybody on his legs at once. No cut covers that at a throw-in: in the picture whoever lies there or is halfway up goes on with it where he is, takes his time over the last of it, and runs after the match from there (`slack`).
   *  The simulation waits for nobody: the further it runs away from him the sooner he is up, and once he has the ball he is where it has him */
  private rouse(p: Pl, C: Cue, dt: number, k: number) {
    const S = this.sim, a = this.a[p.id], up = p.state === 'move' && p.idx > 0; let r = up ? this.rouses[p.id] ?? null : null; if (up) { const cut = this.due[p.id] > 1.5 * STEP; this.due[p.id] = 0; if (cut && S.phase !== 'play' && !this.stage) { const q = a.midway(); r = q && { ...q, pace: 1, runs: false }; if (r?.clip.startsWith('pain')) { r.clip = fallen(r.clip.replace('pain', 'rise'), p.id)!.name; r.t = 0; } } }
    if (r) {
      const m = this.was[p.id], o = (this.slack[p.id] ??= { x: 0, z: 0, f: 0 }), x = a.x + r.vx * dt - lerp(m.x, p.x, k), z = a.z + r.vz * dt - lerp(m.z, p.z, k), far = hypot(x, z), play = S.phase === 'play', has = S.ball.owner === p || this.fetch.p === p;
      if (r.clip) {
        const c = CLIPS[r.clip], e = Math.exp(-GETS_UP.BRAKES * dt); r.pace = damp(r.pace, r.t < (c.rises ?? GETS_UP.FROM) /* nobody falls slowly */ || far > GETS_UP.FAR ? 1 : GETS_UP.PACE, GETS_UP.SOON, dt); r.t += dt * r.pace;
        if (r.t >= c.dur || has || far > (play ? GETS_UP.NEAR : WALKED)) { r.clip = ''; r.t = 0; r.runs = true; }
        else { o.x = x; o.z = z; r.vx *= e; r.vz *= e; C.clip = r.clip; C.t = r.t; C.hit = C.plant = null; C.turn = C.own = false; C.guard = 0; }
      } else r.t += dt;
      if (!r.clip) {
        r.runs &&= !has && far < 2 * WALKED /* further away he has been put somewhere else */; if (r.runs) { // nobody is at a run from one picture to the next: that would tear the boot he stands on along with him
          const g = Math.min(AFTER_IT.GAINS, AFTER_IT.HOLDS * far, Math.sqrt(AFTER_IT.PULL * far)) / (far || 1), vx = lerp(m.vx, p.vx, k) - x * g, vz = lerp(m.vz, p.vz, k) - z * g, w = play ? 1 : Math.min(1, AFTER_IT.TOP / (hypot(vx, vz) || 1)), dx = vx * w - r.vx, dz = vz * w - r.vz, d = hypot(dx, dz), s = Math.min(1, (AFTER_IT.PULL * dt) / (d || 1));
          r.vx += dx * s; r.vz += dz * s; o.x = x + dx * s * dt; o.z = z + dz * s * dt; r.runs = far > 0.05 || d > 0.5;
        }
        if (!r.runs && r.t > GETS_UP.AFTER) r = null;
      }
    }
    this.rouses[p.id] = r; C.slow = !!r && (!!r.clip || r.t < GETS_UP.AFTER);
  }
  /** keepers a ball has got past: they look and turn after it */ private lost = [new Beaten(), new Beaten()];
  /** Whom a shot has passed before he knows of it, or in that very moment, the simulation leaves standing. In the picture he starts like everybody who is called too late: `save` = the one he would have been called into, and where the ball was beside him, `at` = match time of that */
  private starts: ({ at: number; save: Save } | null)[] = [null, null];
  /** looked at after every step: has a shot that will go in just come by a keeper who stands there and looks at it? */
  private startled() {
    const S = this.sim, b = S.ball, s = b.shot; if (S.phase !== 'play' || S.so || !s || s.pen || b.owner) return; const t = 1 - s.by.team, p = S.gk(t), d = S.dir[t], v = hypot(b.vx, b.vz) || 1, ux = b.vx / v, uz = b.vz / v, dx = b.x - p.x, dz = b.z - p.z, by = dx * ux + dz * uz;
    if (p.state !== 'move' || by < 0 || by > v * STEP * 1.5 || Math.abs(dx * uz - dz * ux) > STARTS.NEAR || hypot(p.vx, p.vz) > STARTS.PACE || ux * Math.sin(p.face) + uz * Math.cos(p.face) > -0.3 || S.now - (this.starts[t]?.at ?? -9) < 1) return;
    const G = S.reach(-d * F.HX); if (!G || Math.abs(G.z) > F.GW || G.y > F.GH) return; const n = Math.ceil(G.t / STEP) - 1, look = n - ((S.tick + 1 + n + p.id) & 1);      // steps until he looks for the last time before it is in: he does so in every other one
    if (Math.abs(p.x + p.vx * G.t + d * F.HX) < STARTS.LINE && look >= 0 && s.t + look * STEP > p.react - STEP) return;
    this.starts[t] = { at: S.now, save: { kind: 'block', side: 1, hit: STARTS.HIT, x: b.x - ux * by, y: Math.max(F.BALL, b.y - (b.vy * by) / v), z: b.z - uz * by, x0: p.x, z0: p.z, px: p.x, pz: p.z, land: STARTS.HIT, out: 'miss', done: false, shot: true } };
  }
  /** what beaten.ts makes of him, `t` seconds into his state. His glove goes to where the ball was beside him, his eyes are on it where it is now */
  private late(p: Pl, C: Cue, t: number, ago: number) {
    const S = this.sim, L = this.lost[p.team], o = this.starts[p.team], u = o ? S.now - o.at : 9; if (!o || u + ago >= STARTS.FOR || !(p.state === 'move' || (p.state === 'emote' && !p.clip))) return L.read(S, p, C, t, ago);
    C.look.set(o.save.x, o.save.y, o.save.z); const own = L.read(S, { ...p, state: 'dive', clip: 'gk_block', t: u, save: o.save }, C, u + ago, ago); C.look.copy(this.ball); return own;
  }
  /** small corrections of the simulation are walked, not jumped */
  private slack: { x: number; z: number; f: number; /** he is ahead of the simulation by `f` since he got up: it catches up with him */ up?: boolean }[] = [];
  ease() { this.mark(); this.round.length = this.opened.length = 0; const R = this.fetch; this.a.forEach((a, i) => { const m = this.was[i], o = (this.slack[i] ??= { x: 0, z: 0, f: 0 }), his = R.p?.id === i; o.x = his && R.alone ? 0 : a.x - m.x - (his ? R.x : 0); o.z = his && R.alone ? 0 : a.z - m.z - (his ? R.z : 0); o.f = his ? 0 /* `throwing` turns him */ : wrapPi(a.f - m.f); if (hypot(o.x, o.z) > WALKED) o.x = o.z = o.f = 0; }); for (const l of [...this.lost, ...this.picks]) l.clear(); this.starts = [null, null]; }
  sync(snap = false) { this.mark(); this.due.length = this.rouses.length = 0; this.fetch.stray.on = false; this.metT = -9; for (const l of [...this.lost, ...this.picks]) l.clear(); this.starts = [null, null]; for (const o of this.slack) if (o) o.x = o.z = o.f = 0; this.throws.length = this.round.length = this.opened.length = this.tucks.length = this.lookTargets.length = 0; this.footing.clear(); for (const h of this.heed) h?.clear(); this.offer.clear(); this.lead.clear(); if (snap) { this.a.forEach((a, i) => { const m = this.was[i]; a.snap(m.x, m.z, m.f); }); this.heads.clear(); this.afoot = !!this.stage; const T = this.thrower; T.p = null; T.has = false; T.turn = T.rest = 0; T.miss.set(0, 0, 0); this.fetch.clear(); this.sag.y = Infinity; } }
  /** Somebody who has stood around sets off with one foot or the other, and a scene puts all of them on their feet in the same moment: they would march. So after its first picture everybody takes the step the scene has given him */ private afoot = false;
  private stagger() { if (!this.afoot) return; this.afoot = false; const S = this.sim; for (const p of S.ps) this.a[p.id].ph = p.ph; S.refs.forEach((r, i) => { this.a[22 + i].ph = r.ph; }); }

  /** Up from the turf he comes round to where he wants to go on the boot that lifts him: a part of the turn is done when he runs, he does not spin on the spot then. With his first steps the simulation turns him the rest of the way */
  private rounds(p: Pl, C: Cue, dt: number) {
    const end = p.state === 'slide' ? SLID : p.state === 'down' && CLIPS[C.clip]?.rises !== undefined ? p.lock : 0, o = (this.slack[p.id] ??= { x: 0, z: 0, f: 0 }); if ((!end && !o.up) || hypot(p.wx, p.wz) < 0.3) { o.up = false; return; }
    let way = wrapPi(Math.atan2(p.wx, p.wz) - p.face); if (Math.abs(way) > 2.4 && way * o.f < 0) way -= Math.sign(way) * Math.PI * 2; /* right behind him: he stays with the side he has begun with */ const most = 0.4 * way;
    if (end) { o.f += clamp(most * smooth(end - 0.45, end, p.t) - o.f, -14 * dt, 14 * dt); C.turn = o.up = true; } else if (most * o.f > 0) { if (Math.abs(o.f) > Math.abs(most)) o.f = most; } else o.up = false;
  }
  /** state of a player → what his body should be doing */
  private read(p: Pl, C: Cue, k: number) {
    // brought down in the step in which he strikes or in the one after it: his fall begins at the end of that step, up to there the picture still shows the strike
    const S = this.sim, b = S.ball, spot = this.spot[p.id], last = p.state === 'down' && spot.kick?.done ? spot.kick : null, now = last ? spot.t + STEP : p.t, t = now + (k - 1) / 60 * p.clipRate; C.clip = ''; C.t = 0; C.hit = null; C.plant = null; C.turn = false; C.hop = -1; C.rise = 1; C.own = C.wants = false; C.guard = C.tight = 0; C.rub = p.rub; C.keeper = !p.idx; C.wish = hypot(p.wx, p.wz); C.ph = p.ph; C.look.copy(this.ball); C.ball = this.ball; const q = S.pk; if (q?.taker === p && q.t < 0 && !(p.kick && p.kick.at - p.t < 0.16)) C.look.set(q.end * F.HX, 1.1, q.look * WIDE);      // at the mark his eyes are on the corner, not on the ball
    C.line = q?.gk === p && !q.gone && p.state === 'move'; C.gaze = C.track = C.grip = C.behind = 0; C.vain = false; C.drops = null; if (!p.idx && this.late(p, C, t, (k - 1) / 60)) return;
    const foot = (part: 'L' | 'R') => { C.hit = { part, x: spot.x, y: spot.y, z: spot.z, dt: 0, dx: spot.dx, dz: spot.dz }; };
    switch (last ? 'kick' : p.state) {
      case 'kick': {
        const K = last ?? p.kick!, clip = last ? spot.clip : p.clip, c = CLIPS[clip], left = clip.endsWith('_M'), air = inAir(K.kind), way = K.heel || K.kind === 'bicycle' ? -1 : 1; if (!K.done) { spot.dx = Math.sin(p.aim) * way; spot.dz = Math.cos(p.aim) * way; spot.pace = 0; spot.force = force(p, K); }
        if (t < 0 || !c) { C.wish = 1; if (b.owner === p && b.y < 0.6 && hypot(b.x - p.x, b.z - p.z) < BODY.REACH) { spot.x = this.ball.x; spot.y = this.ball.y; spot.z = this.ball.z; foot(left ? 'L' : 'R'); C.turn = true; } return; }      // the foot that will strike takes it round first
        C.clip = clip; C.t = Math.max(0, c.hit + (t - K.at)); if (K.kind === 'gkthrow') return;
        // the ball leaves in the first step of the simulation that gets past K.at: that is the moment at which boot or forehead is there
        const at = now - Math.floor((now - K.at) * 60 + 1e-6) / 60, dt = at - t, T = at - now, head = c.name.includes('header');
        if (K.kind === 'throwin') { C.t = this.fetch.rushed && dt > THROW.LATE ? THROW.UP : Math.max(0, c.hit - dt) + THROW.UP * this.thrower.lift * (1 - smooth(0, 0.25, t)); C.turn = true; C.grip = this.thrower.has ? 1 : 0; C.look.copy(this.thrower.look); return; }      // with the ball up already he begins further on and has more time for the rest
        if (!K.done) { // where the two will meet
          if (K.cy !== undefined) { spot.x = K.cx!; spot.y = K.cy; spot.z = K.cz!; } else if (K.kind === 'gkkick') { spot.x = p.x + p.vx * T + Math.sin(p.face) * 0.66; spot.y = 0.42; spot.z = p.z + p.vz * T + Math.cos(p.face) * 0.66; } else { const w = b.owner === p ? check(S, p, T)[1] : T; spot.x = b.x + b.vx * w; spot.y = K.own && T > 0.03 ? 0.5 : Math.max(F.BALL, b.y); spot.z = b.z + b.vz * w; }
          if (head) { const m = BODY.TWIST * T, e = wrapPi(Math.atan2(K.cx! - K.bx!, K.cz! - K.bz!) - p.face - clamp(wrapPi(p.aim - p.face), -m, m)); spot.ear = c.free || K.bx === undefined ? 0 : e * smooth(0.9, 1.6, Math.abs(e)); }      // seen from where he means to be, as far round as he gets by then
        } else if (!spot.pace) { // it is gone, or somebody else had it first
          const v = hypot(b.vx, b.vz), hit = b.last === p && !b.owner && S.sinceKick < 0.1; spot.pace = hit ? Math.max(v, 0.1) : -1; if (hit) { spot.x = b.x - b.vx * S.sinceKick; spot.y = b.y - b.vy * S.sinceKick; spot.z = b.z - b.vz * S.sinceKick; if (!head && v > 1) { spot.dx = b.vx / v; spot.dz = b.vz / v; spot.force = force(p, K, hypot(v, b.vy)); } }
        }
        const turf = !air && K.kind !== 'gkkick'; if (turf || K.kind === 'volley') { const u = dt / Math.min(at, c.hit * 1.35); C.t = dt > 0 ? (u < 1 ? c.hit * (1 - u * (1.5 - 0.5 * u)) : 0) : c.hit - dt + 0.025 * (1 - Math.exp(dt * 20)); } else C.t = Math.max(0, c.hit - dt);      // the leg waits behind him, then it whips through
        if (head) C.hit = { part: 'head', x: spot.x - p.vx * dt, y: spot.y, z: spot.z - p.vz * dt /* he flies on: seen from where his body is at the strike */, dt, dx: spot.dx, dz: spot.dz, ear: spot.ear }; else { foot(left ? 'L' : 'R'); C.hit!.dt = dt; C.hit!.heel = !!K.heel; C.hit!.force = spot.force; C.hit!.pace = Math.max(0, spot.pace); C.hit!.boot = K.part; C.hit!.forced = K.done ? K.forced : 0; }
        if (turf || K.own) { const sd = left ? -1 : 1, fx = Math.sin(p.aim), fz = Math.cos(p.aim), lx = Math.cos(p.aim) * sd, lz = -Math.sin(p.aim) * sd, out = K.kind === 'shot' && K.part === 'outside' /* room for a leg that turns in */, by = out ? 0.3 : 0.27, back = K.heel ? -0.06 : out ? 0.16 : 0.12; C.plant = { x: spot.x + lx * by - fx * back, z: spot.z + lz * by - fz * back, yaw: p.aim + sd * 0.1 }; } return;
      }
      case 'slide': {
        const L = S.rescue.lunge(p), c = fallen(L ? p.clip : this.lead.clip(S, p), p.id)!; C.clip = c.name; C.t = t; if (!L) return; const dt = L.at - t;      // meant for one ball: down in time, the leg stays out until the boot meets it, and from there on to his feet
        C.t = dt > 0 ? Math.min(c.hit, t * Math.max(1, c.hit / L.at)) : c.hit - (dt * (c.dur - c.hit)) / (c.dur - L.at); spot.x = L.x; spot.y = L.y; spot.z = L.z; spot.dx = L.dx; spot.dz = L.dz; foot(L.leg > 0 ? 'L' : 'R'); C.hit!.dt = dt; C.hit!.pace = L.pace; return;
      }
      case 'block': if (t < 0) { C.guard = 1; return; } C.clip = p.clip; C.t = t; return;
      case 'charge': { C.clip = p.clip; C.t = t; if (p.clip.startsWith('poke')) { const R = !p.clip.endsWith('_M'); if (t < 0.16) { spot.x = b.x; spot.y = Math.min(b.y, 0.3); spot.z = b.z; spot.dx = Math.sin(p.face); spot.dz = Math.cos(p.face); } if (hypot(spot.x - p.x, spot.z - p.z) < 1.15) { foot(R ? 'R' : 'L'); C.hit!.dt = 0.14 - t; } } return; }
      case 'down': { const c = fallen(p.clip, p.id); C.clip = c?.name ?? ''; C.t = c ? (p.clip.startsWith('stumble') || p.clip.startsWith('trip') ? t * c.dur / p.lock : p.clip.startsWith('rise') ? t : p.clip.startsWith('pain') ? (t < c.dur ? t : 0.3 + ((t - 0.3) % (c.dur - 0.3))) : getsUp(c, t, p.lock)) : 0; return; }
      case 'dive': { const s = p.save, c = CLIPS[p.clip]; if (!s || !c) return; C.clip = drawn(p, s, this.a[p.id].clip); const up = s.kind === 'claim' || s.kind === 'punch' || s.kind === 'high'; C.t = t < s.hit ? (s.hit <= c.hit && !up ? c.hit - (s.hit - t) : t * c.hit / s.hit) : s.done ? c.hit + (t - s.hit) * (c.dur - c.hit) / Math.max(0.3, p.lock - s.hit) : c.hit /* he waits for it with his hands out */; C.hit = { part: 'hands', x: s.x, y: s.y, z: s.z, dt: s.done ? s.hit - t : Math.max(0, s.hit - t), dx: 0, dz: 0, keep: s.out === 'catch' }; const M = p.clip.endsWith('_M'); if (s.kind === 'mid') C.rise = clamp((s.y - 0.3) / 0.8, 0.3, 1.4); else if (s.kind === 'top') C.rise = clamp((s.y - 0.9) / 1.3, 0.55, 1.2); else if (s.kind === 'high' && !p.clip.startsWith('gk_tip')) C.rise = clamp((s.y - 1.75) / 0.6, 0.15, 1.2); else if (s.kind === 'tip' || s.kind === 'high') C.rise = clamp((s.y - 1.9) / 0.9, 0.3, 1.1); else if (s.kind === 'claim' || s.kind === 'punch') C.rise = clamp((s.y - 1.7) / 0.9, 0.3, 1.15); if (up) C.rise = Math.min(C.rise, clamp((s.hit - 0.1) * 4, 0.05, 1.2)); /* a jump takes time */ if (s.out === 'miss' && (s.kind === 'block' || (s.again && C.vain) /* too late once more, and on the turf already: nothing pulls him or his gloves to it, his arms do what is drawn */)) C.hit = null; else if (s.kind === 'leg') { const d = S.dir[p.team], out = SOLE.OUT * smooth(SOLE.AHEAD, 0, (s.x - s.px) * d), l = hypot(1, out); C.hit.part = M ? 'R' : 'L'; C.hit.dx = d / l; C.hit.dz = (Math.sign(s.z - s.pz) * out) / l; } else {
        if (s.kind === 'block') C.hit.one = M ? 1 : 0;      // it is his body that stops it, the near glove only comes down on it
        if (s.out === 'tip' || (s.kind === 'tip' && s.out !== 'catch') || lone(C.clip)) C.hit.one = (s.kind === 'top') !== M ? 1 : 0;
        const glove = C.vain ? alone(C.clip) : null; if (glove !== null) { C.hit.one = glove; C.hit.long = true; }      // in vain from the first moment on. Hands that were right until the ball turned away finish together what they began
        const bent = !s.done && s.shot && turned(S, p), T = bent ? Math.max(0, comes(b, s)[0]) : s.hit - p.t; if (!s.done && s.out !== 'miss' && T < 0.25) { const q = smooth(0.25, 0.05, T), x = b.x + b.vx * T, y = Math.max(F.BALL, b.y + b.vy * T - 4.9 * T * T), z = b.z + b.vz * T; if (hypot(x - s.x, z - s.z) + Math.abs(y - s.y) < (bent ? ASTRAY : 1.2)) { C.hit.x = lerp(s.x, x, q); C.hit.y = lerp(s.y, y, q); C.hit.z = lerp(s.z, z, q); } }      // the ball bends or bounces on: his hands follow it
        if (C.behind) { C.t = Math.max(0, C.t - C.behind); C.hit.dt += C.behind; }      // no time to get off the ground: he does it all the same, and stretches out for a ball that has gone by
        const w = this.was[p.id], ex = s.px - lerp(w.x, p.x, k), ez = s.pz - lerp(w.z, p.z, k), l = hypot(ex, ez), u = l > 0.01 && C.hit.dt > 0 ? Math.min(1, (9.5 * C.hit.dt) / l) : 0; C.hit.x -= ex * u; C.hit.z -= ez * u;      // his legs or his flight still take him that far: arms and trunk only have to do the rest
        const on = C.hit.long ? -C.hit.dt : CLIPS[C.clip]?.lone ? -C.hit.dt - STEP /* the picture in which glove and ball meet is up to a step late */ : 0; if (on > 0) { C.hit.x += p.vx * on; C.hit.z += p.vz * on; }      // he flies on with his arm out: it does not stay behind where the ball has been
      } this.aloft(p, C, t, k); return; }
      case 'hold': C.clip = 'gk_hold'; this.aloft(p, C, t, k); return;
      case 'throw': { const { lift, look, has } = this.thrower; C.grip = has ? 1 : 0; C.clip = lift ? 'throwlift' : 'throwhold'; C.t = lift || S.now + (k - 1) * STEP + p.id; C.look.copy(look); return; }
      case 'move': {
        if (p.leap > 0) { C.clip = p.id % 2 ? 'hurdle_M' : 'hurdle'; C.t = p.leap + (k - 1) / 60; return; }
        const d = hypot(b.x - p.x, b.z - p.z), foe = (b.owner?.team ?? b.lastTeam) !== p.team, play = S.phase === 'play' || S.phase === 'setpiece'; C.own = b.owner === p && b.y < 0.6; C.wants = C.own && !!S.dr.free && !!S.dr.hold; if (S.soft?.by === p && S.soft.t > CUSHION.WITH) C.drops = this.ball;
        if (!p.idx) { C.hop = this.hop(p); C.tight = this.tight(p, foe ? d : Infinity); if (S.phase === 'setpiece' && S.set?.taker === p) this.scan(p, C.look); } C.guard = !p.idx ? (play ? this.alert(p, d) : 0.1) : p.shuffle ? 1 : !play ? 0 : p.daze > 0 ? 0.7 : foe ? 0.75 * smooth(15, 5, d) : Math.max(0.3 * smooth(9, 4, d), 0.9 * p.rub.hold * (1 - smooth(3, 6, hypot(p.vx, p.vz))) /* a man at his back: he sits down on it */);
        if (C.line) this.ready(q!, C, S.phaseT + (k - 1) * STEP);
        const T = p.trap; if (T) { const l = hypot(b.vx, b.vz) || 1; if (!T.done) { spot.dx = -b.vx / l; spot.dz = -b.vz / l; } if (T.y > 0.28 /* off the turf, his boot has to come up for it */) this.cushion(p, T, C, k); else C.hit = { part: T.left ? 'L' : 'R', x: T.done ? this.ball.x : T.x, y: T.done ? Math.min(this.ball.y, T.y) : T.y, z: T.done ? this.ball.z : T.z, dt: T.dt, dx: spot.dx, dz: spot.dz }; if (p.idx && !C.own && T.y <= 0.28) this.watch(p, C, k); return; }
        this.gesture(p, C, d, foe, play, S.now + (k - 1) * STEP); this.raise(p, C, k); if (play && p.idx && !C.clip && !C.own && !this.offer.asks(p) && !S.pk && !S.so && S.set?.taker !== p) this.watch(p, C, k); return;
      }
      case 'trick': { // the boot that sends the ball away, or stops at it instead of striking it, is really there
        if (!CLIPS[p.clip]) return; C.clip = p.clip; C.t = t; const at = tap(p, t); if (at === null) return;
        if (at > -STEP) { const a = p.trick === 'sham' ? p.ploy!.aim : p.trickH; spot.x = b.x; spot.y = Math.min(b.y, 0.3); spot.z = b.z; spot.dx = Math.sin(a); spot.dz = Math.cos(a); } if (hypot(spot.x - p.x, spot.z - p.z) < 1.15) { foot(boot(p)); C.hit!.dt = at; } return;
      }
      default: { const clip = acted(p.clip); if (CLIPS[clip]) { C.clip = clip; C.t = t - C.behind; } }
    }
  }

  /** A ball he takes out of the air: chest, thigh or boot is where it gets to him, to the picture and not only to the step, and stays with it from there on. One that falls lands on his instep, any other one on the inside of his boot. His eyes go down with it */
  private cushion(p: Pl, T: Trap, C: Cue, k: number) {
    const b = this.sim.ball, B = this.ball, spot = this.spot[p.id], dt = T.dt + (T.done ? 2 - k : 1 - k) * STEP, on = T.done && dt <= 0, X = T.done ? b : T; if (!T.done) spot.falls = -b.vy > 0.8 * hypot(b.vx, b.vz);
    C.hit = { part: T.part === 'chest' ? 'chest' : T.left ? 'L' : 'R', x: on ? B.x : X.x - p.vx * dt, y: on ? B.y : X.y, z: on ? B.z : X.z - p.vz * dt, dt, dx: spot.dx, dz: spot.dz, thigh: T.part === 'thigh', boot: T.part === 'foot' ? (spot.falls ? 'laces' : 'inside') : undefined };
    if (T.part === 'chest') { C.clip = 'chest'; C.t = Math.max(0, CLIPS.chest.hit - dt); } else if (Math.cos(Math.atan2(C.hit.x - p.x, C.hit.z - p.z) - p.face) < -0.3) C.hit = null; /* it has come from behind him: no leg goes there */ C.guard = Math.max(C.guard, 0.7 * smooth(0.25, 0.05, dt) * smooth(-0.4, -0.15, dt)); C.track = GAZE.BALL; const far = 0.35 * smooth(0.7, 1.1, B.y); C.nose.set(B.x + Math.sin(p.face) * far, B.y, B.z + Math.cos(p.face) * far);      // his chin does not go down on it
  }

  /** A keeper who takes a high ball or fists it away, `t` seconds into it. He keeps it in sight all the way into his gloves; once he has it they go with it, down to his chest, and so do
   *  his eyes, until it is safe there. Only then he looks up for somebody to give it to. What he has fisted away he looks after */
  private aloft(p: Pl, C: Cue, t: number, k: number) {
    const b = this.sim.ball, s = p.save, B = this.ball, own = b.owner === p; if (p.state === 'dive') this.high[p.team] = HIGH.test(p.clip); if (!this.high[p.team] || (!s && p.clip !== 'gk_hold')) return;
    C.track = GAZE.BALL; const T = s ? s.hit - t : -9, N = C.nose; if (s && s.kind !== 'high') C.rise = Math.min(C.rise, clamp((s.y - 1.93) / 0.9, 0.15, 1.1));      // no higher than it takes to meet it in front of his forehead
    const m = this.was[p.id], x = lerp(m.x, p.x, k), z = lerp(m.z, p.z, k), fx = Math.sin(p.face), fz = Math.cos(p.face), l = GAZE.AHEAD - T;
    /** `u` s after the contact: on its way down the ball goes round his face, also when he has run in under it */
    const round = (o: THREE.Vector3, u: number) => { const f = (o.x - x) * fx + (o.z - z) * fz, f0 = s ? Math.min(0.34, (s.x - s.px) * fx + (s.z - s.pz) * fz) : 0.34, g = Math.max(f, lerp(f0, 0.34, smooth(0, 0.12, u))) + 0.16 * Math.sin(Math.PI * smooth(0, 0.4, u)) - f; o.x += fx * g; o.z += fz * g; };
    C.look.copy(B); if (own) { if (C.hit) { round(C.look, -T); C.hit.x = C.look.x; C.hit.y = C.look.y; C.hit.z = C.look.z; C.hit.bring = 0.35; } }
    if (own && T < -GAZE.SAFE) { C.track = GAZE.FIELD; this.survey(p, C.look); N.copy(C.look); return; }
    // his head is a moment ahead of it: along its flight to his hands and, when he means to keep it, on with them to his chest. Where a fisted ball will go he does not know before it does
    if (s && (own || (T > 0 && l > 0))) { const u = own || s.out === 'catch' ? smooth(0, 0.4, l) : 0; N.set(lerp(s.x, x + fx * 0.34, u), lerp(s.y, LOW, u), lerp(s.z, z + fz * 0.34, u)); if (u) round(N, l); } else if (own) N.copy(C.look); else N.copy(B).addScaledVector(_v.set(b.vx, b.vy, b.vz), GAZE.AHEAD);
  }
  /** what each keeper has done last with his hands was that */ private high = [false, false];
  /** With the ball at his chest he looks who is free, one after the other. A person who holds the button down has made up his mind: he looks at the man under the ring, or where he will punt it */
  private survey(p: Pl, look: THREE.Vector3) {
    const S = this.sim, e = this.free, who = S.who(p), far = (q: Pl | null) => (q ? look.set(q.x, 1.5, q.z) : look.set(p.x + Math.sin(p.face) * 20, 1.7, p.z + Math.cos(p.face) * 20)); if (who?.charging) { far(who.aimAt); return; }
    if (S.now >= e.until || e.until > S.now + 3 || (e.at && e.at.team !== p.team)) {
      let best: Pl | null = null, room = 2; for (const q of this.options(p, e.at)) { const r = Math.min(9, S.space(q.x, q.z, 1 - p.team)) - (q === e.was ? 4 : 0); if (r > room) { room = r; best = q; } }
      e.was = e.at; e.at = best; e.until = S.now + 0.75 + 0.25 * Math.sin(S.now * 7 + p.id);
    }
    far(e.at);
  }
  private free: { at: Pl | null; /** the one before */ was: Pl | null; /** match time */ until: number } = { at: null, was: null, until: -9 };

  /** how the man who throws it in gets the ball, from the moment it is out */ private fetch = new Retrieve();
  /** once per picture, before anybody is drawn: where the ball that is out has got to, and how far he is on his way to it */
  private fetching(dt: number, k: number, cam: THREE.PerspectiveCamera) {
    const S = this.sim, R = this.fetch, s = S.set, on = s?.kind === 'throwin' && (S.phase === 'dead' || S.phase === 'setpiece') ? s : null, t = S.now + (k - 1) * STEP;
    if (R.p && R.set !== on && (on || R.p.state !== 'kick')) { const o = (this.slack[R.p.id] ??= { x: 0, z: 0, f: 0 }); o.x += R.x; o.z += R.z; R.clear(); }      // from wherever he has thrown it he walks back into the match
    if (on && R.set !== on) R.plan(S, on); const p = R.p; if (!p) return; const m = this.was[p.id], o = R.stray, had = o.on, x = o.at.x, z = o.at.z; R.step(dt, S, lerp(m.x, p.x, k), lerp(m.z, p.z, k), lerp(m.vx, p.vx, k), lerp(m.vz, p.vz, k), t, cam); if (on && (R.left > 0 || R.veiled)) R.ball(this.ball, t);
    this.bow = R.turn(m.f + wrapPi(p.face - m.f) * k); if (o.on) this.straying(dt, had, o.at.x - x, o.at.z - z, o.at.y);
  }
  /** It turns on as it did, `had` = in the last picture already, and down on the grass it rolls, like `ball` at the end of `update`. (dx, dz) = its way since then */
  private straying(dt: number, had: boolean, dx: number, dz: number, y: number) {
    const w = this.strayW, l = hypot(dx, dz); if (!had) { this.strayQ.copy(this.ballQ); w.copy(this.spin); } else if (l > 1e-4 && dt > 0 && y < 0.2) w.lerp(_v.set(dz, 0, -dx).multiplyScalar(Math.min(l / dt / F.BALL, 42) / l), 1 - Math.exp(-dt * 26));
    const s = w.length(); if (s > 0.01) this.strayQ.premultiply(_q.setFromAxisAngle(_v.copy(w).divideScalar(s), s * dt)).normalize();
  }
  /** The ball that has gone out, as long as it can still be seen beside the one that has been tossed to him; null = there is only `ball`, as nearly always. A replay does not know of it */
  get stray(): THREE.Vector3 | null { const s = this.fetch.stray; return s.on ? s.at : null; }
  /** how it lies and how fast it turns, rad/s */ strayQ = new THREE.Quaternion(); private strayW = new THREE.Vector3();
  /** turned to the ball already while he still runs, radians */ private bow = 0;
  /** he goes down for it, and up again with it. What his legs, his throw and his arms do otherwise comes from `read` */
  private stoop(p: Pl, C: Cue) {
    const R = this.fetch, l = R.left; C.held = null; if (R.p !== p) return; if (l < 0 && R.alone) C.turn = true; /* back to the line in quick short steps, not in strides */ const free = p.state !== 'kick' || l > -0.04; if (l > FETCH.BEND || l < -FETCH.RISE * (free ? 1 : 1.2)) return;
    if (free) { C.clip = l > 0 ? 'stoop' : 'stoop_up'; C.t = R.bend; } if (hypot(p.vx + R.vx, p.vz + R.vz) < 5) C.turn = true; /* the last steps are short ones */ C.guard = Math.max(C.guard, R.bend); C.rub = null; if (l > -0.12) C.look.copy(R.at); this.carry.copy(R.at); C.held = this.carry; C.pull = l > 0 ? smooth(0.24, 0.05, l) : 1 - smooth(0, (free ? lerp(0.5, 1, smooth(0.3, 1.1, R.at.y)) : 1.2) * FETCH.RISE, -l);
    C.hit = l >= 0 ? { part: 'hands', x: R.at.x, y: R.at.y, z: R.at.z, dt: Math.max(0.03, l - 0.05), dx: 0, dz: 0, keep: true } : null;      // his hands are there a moment before it moves
  }
  /** what each keeper does with a ball he picks up off the turf */ private picks = [new Gather(), new Gather()];
  /** Once per picture, before anybody is drawn. The simulation has such a ball at his chest at once, here it lies where it was until his gloves are on it. `old` = where the last picture had it */
  private picking(dt: number, k: number, old: THREE.Vector3) {
    const S = this.sim, b = S.ball; for (const t of [0, 1]) {
      const p = S.gk(t), P = this.picks[t], a = this.a[p.id], m = this.was[p.id], hold = p.state === 'hold' && p.clip === 'gk_pick', K = p.state === 'kick' && (p.kick?.kind === 'gkthrow' || p.kick?.kind === 'gkkick') ? p.kick : null;
      const x = lerp(m.x, p.x, k), z = lerp(m.z, p.z, k), f = m.f + wrapPi(p.face - m.f) * k, near = hypot(a.x - x, a.z - z) < 1 && old.distanceTo(this.ball) < 1.5;
      if (b.owner === p && p.t < PICKS.NEW && !P.begun && near && (hold || (K && !P.on && this.hand < 0.5 && old.y < 1))) { P.begin(old, a.x, a.z, a.f, a.vx, a.vz); this.lost[t].clear(); this.away.set(0, 0, 0); const o = this.slack[p.id]; if (o) o.x = o.z = o.f = 0; } else if (hold && !P.on) P.has();
      if (!P.on) continue; P.step(dt, x, z, f, lerp(m.vx, p.vx, k), lerp(m.vz, p.vz, k), K ? K.at - p.t - (k - 1) * STEP - PICKS[K.kind as 'gkthrow' | 'gkkick'] : Infinity);
      if (P.left > 0) { if (b.owner === p) this.ball.copy(P.ball); else { P.left = 0; this.away.subVectors(old, this.ball); } } if (!hold && !K && P.home) P.clear();
    }
  }
  /** down for it, up again with it, and as he holds it from then on */
  private picksUp(p: Pl, C: Cue) {
    const P = this.picks[p.team], down = P.left > 0; if (p.idx || !P.on || !(p.state === 'hold' || (p.state === 'kick' && !P.free && this.sim.ball.owner === p))) return; C.clip = 'gk_pick'; C.t = P.bend; C.lift = P.lift; C.pull = P.reach; C.plant = null; C.behind = 0;
    C.turn = P.busy; C.held = P.busy ? this.ball : null; C.guard = Math.max(C.guard, PICKS.GUARD * P.bend); C.hit = down ? { part: 'hands', x: P.ball.x, y: P.ball.y, z: P.ball.z, dt: P.left, dx: 0, dz: 0, keep: true } : null; if (P.busy) C.rub = null;
  }
  /** once he is in his place: the ball comes up with his body and goes round with it, also when he turns meanwhile */
  private bring(C: Cue) {
    const R = this.fetch, o = this.low, c = Math.cos(C.f), s = Math.sin(C.f); C.x += R.x; C.z += R.z; if (!CLIPS[C.clip] || CLIPS[C.clip].up) { C.vx += R.vx; C.vz += R.vz; } if (!C.held) return;
    if (R.left >= 0) { const x = R.at.x - C.x, z = R.at.z - C.z; o.set(x * c - z * s, R.at.y, x * s + z * c); } else { const z = o.z + 4 * (1 - C.pull) * (CLIPS[C.clip]?.up ? 0.05 : 0.15); C.held.set(C.x + o.x * c + z * s, o.y, C.z - o.x * s + z * c); }      // round his shins, and round his chest and face when it goes straight up into a throw
  }
  /** where the ball was when he got hold of it: in the pitch, and seen from his body */ private carry = new THREE.Vector3(); private low = new THREE.Vector3();
  /** Who takes the throw-in, from the moment the simulation has him at the line until he is back in balance. It only knows that he stands there; how he turns to the man he has in mind and holds the ball is the picture's own */
  private thrower = { p: null as Pl | null, /** it is in his hands in this picture */ has: false, /** the way he faces and how fast that changes; `turn` = seen from where the simulation has him face */ f: 0, v: 0, turn: 0, /** 0 = at his chest .. 1 = in front of his forehead */ lift: 0, look: new THREE.Vector3(), /** how far beside it his hands closed; that dies away at once */ miss: new THREE.Vector3(), /** how fast his hands move the ball, and how long they still did in the first picture without it */ pace: new THREE.Vector3(), rest: 0 };
  /** once per picture; `_p0` is where the last one had the ball */
  private throwing(dt: number, k: number) {
    const S = this.sim, T = this.thrower, s = S.set, now = s?.kind === 'throwin' && s.ready && S.phase === 'setpiece' ? s.taker : null, late = (k - 1) * STEP;
    const R = this.fetch; if (now && now !== T.p) { T.p = now; T.f = this.a[now.id].f; T.v = T.turn = T.lift = 0; }
    const p = T.p; if (!p) return; const K = p.kick?.kind === 'throwin' ? p.kick : null, was = T.has; T.has = (!!now && R.left <= 0) || (!!K?.done && S.ball.last === p && S.sinceKick + late < 1e-6);      // released in this step: in the picture it leaves his hands at the end of it
    T.rest = was && !T.has && K ? clamp(dt - S.sinceKick - late, 0, dt) : 0; if (was && !T.has && !K) { this.sag.y = _p0.y; this.sag.v = 0; }
    const m = this.was[p.id], face = m.f + wrapPi(p.face - m.f) * k; if (!T.has && !now) { T.turn *= Math.exp(-dt * 9); if (Math.abs(T.turn) < 0.002) { T.turn = 0; if (p.state !== 'kick') T.p = null; } return; }
    const into = p.z > 0 ? Math.PI : 0, who = S.who(p), off = (a: number) => wrapPi(a - into), to = (q: Pl) => off(Math.atan2(q.x - p.x, q.z - p.z)); let want = 0, om = 5.2;
    if (K) { want = clamp(off(p.aim), -1.75, 1.75); om = 15; const q = K.target; T.look.set(q ? q.x : p.x + Math.sin(p.aim) * 12, 1.5, q ? q.z : p.z + Math.cos(p.aim) * 12); }
    else {
      const up = !R.veiled && R.left < -0.8 * FETCH.RISE && (who ? !!who.charging : S.phaseT + late > S.aiHold - THROW.LIFT), q = who ? (up || hypot(who.mx, who.mz) > 0.2 ? who.aimAt : null) : up ? S.throwTo(p, 0, 0) : null; T.lift = clamp01(T.lift + (up ? dt : -dt) / THROW.LIFT);      // never empty hands: as long as the first ball is still to be seen they stay in front of his chest
      if (q) T.look.set(q.x, 1.5, q.z); else this.survey(p, T.look); want = clamp((q ? to(q) : off(Math.atan2(T.look.x - p.x, T.look.z - p.z)) * THROW.IDLY), -THROW.TURN, THROW.TURN);
    }
    if (R.left >= 0 || R.veiled) want = off(R.f); if (R.left > -1) om = Math.max(om, 10);      // down to the ball first, and round with it at once
    const x = wrapPi(T.f - into - want), c = T.v + om * x, e = Math.exp(-om * dt); T.f = into + want + (x + c * dt) * e; T.v = (T.v - om * c * dt) * e; T.turn = wrapPi(T.f - face);
  }
  /** where the ball is between the palms of the man who throws it in */
  private palms(o: THREE.Vector3) { const a = this.a[this.thrower.p!.id], I = a.view.rig.idx; return this.joint(a, I.handL, o, PALM.x, PALM.y, PALM.z).lerp(this.joint(a, I.handR, _w, -PALM.x, PALM.y, PALM.z), 0.5); }
  /** he has waited too long and has to give it away: it drops from where he held it, how high it is and how fast it falls */ private sag = { y: Infinity, v: 0 };

  /** how ready a keeper stands with the ball `d` metres away: on his toes with his gloves out as soon as it may be his turn, upright with his arms down when the restart is his own side's, and nearly so while they have the ball and nobody is near it */
  private alert(p: Pl, d: number) {
    const S = this.sim, b = S.ball; if (S.phase === 'setpiece' && S.set?.team === p.team) return 0.05 + 0.05 * Math.sin(S.now * 1.4 + p.id);      // his weight goes from one leg to the other
    const ours = ((b.owner ?? b.target)?.team ?? (b.vx * S.dir[p.team] > 6 ? b.lastTeam : -1)) === p.team; return (0.12 + 0.88 * smooth(46, 24, d)) * (ours ? 1 - 0.7 * smooth(4, 10, S.space(b.x, b.z, 1 - p.team)) : 1);
  }
  /** How far he has drawn in his arms for a rival who has the ball `d` metres away. Once it is struck he stays as he is: where it goes he does not know before he is called. A penalty and every other restart he awaits as ever */
  private tight(p: Pl, d: number) {
    const S = this.sim, b = S.ball; if (!b.shot || b.owner) this.drawnIn[p.team] = S.phase === 'play' && !S.pk && !S.so ? smooth(CLOSE.FROM, CLOSE.ALL, d) : 0; return this.drawnIn[p.team];
  }
  private drawnIn = [0, 0];
  /** A keeper before a penalty, `t` seconds after the whistle: he stands easy and breathes, and before every other kick he pulls a glove tight, one and then the other. When the run-up begins or he goes to a side he is down in his crouch */
  private ready(k: Duel, C: Cue, t: number) {
    const easy = k.t < 0 && !k.taker.kick && k.side === null, n = this.sim.so?.kicks[k.taker.team].length ?? 0; if (!easy) return; C.guard = LINE.EASY;
    if (n % 2 === 0 && t > LINE.CUFF && t < LINE.CUFF + CLIPS.gk_cuff.dur) { C.clip = n % 4 ? 'gk_cuff_M' : 'gk_cuff'; C.t = t - LINE.CUFF; }
  }
  /** before his own goal kick he looks for somebody to play it to, one after the other, and now and then at the ball. Once the button is down, or he runs up, it is only the ball */
  private scan(p: Pl, look: THREE.Vector3) {
    const S = this.sim, e = this.eyes; if (S.charging && S.ctrl === p) { e.at = null; return; }
    if (S.now >= e.until || e.until > S.now + 3) {
      const free = this.options(p, e.at);
      e.at = free.length && (!e.at || Math.random() < 0.75) ? free[Math.floor(Math.random() * free.length)] : null; e.until = S.now + (e.at ? 0.8 : 0.4) + Math.random() * 0.9;
    }
    if (e.at) look.set(e.at.x, 1.5, e.at.z);
  }
  private eyes: { at: Pl | null; /** match time */ until: number } = { at: null, until: -9 };
  /** whoever is in front of him and near enough, but for the man he is looking at */
  private options(p: Pl, at: Pl | null) { return this.sim.mates(p.team).filter((q) => q !== p && q !== at && hypot(q.x - p.x, q.z - p.z) < 48 && Math.cos(Math.atan2(q.x - p.x, q.z - p.z) - p.face) > 0.4); }

  /** the split step of a keeper: off the ground while the boot swings, down again the moment the ball leaves it */
  private hop(p: Pl): number {
    const S = this.sim, b = S.ball; for (const q of S.ps) if (q.team !== p.team && q.state === 'kick' && q.kick && !q.kick.done && (q.kick.kind === 'shot' || q.kick.kind === 'volley' || q.kick.kind === 'bicycle' || q.kick.kind === 'header') && Math.abs(q.x - p.x) < 34) { const t = 0.16 - (q.kick.at - q.t); return t > 0 ? t : -1; }
    return b.shot && !b.owner && b.shot.by.team !== p.team ? 0.16 + b.shot.t : -1;
  }

  /** what those without the ball look at */ private heed: Heed[] = [];
  /** and how far their shoulders are open to one that comes from behind, radians to their own left, how fast that changes, and how far they are to be */ private opened: { f: number; v: number; to: number }[] = [];
  /** his eyes, and for a ball that is nearly his the rest of him: `opened` and the chin */
  private watch(p: Pl, C: Cue, k: number) {
    const m = this.was[p.id], turned = wrapPi(p.face - m.f), o = (this.opened[p.id] ??= { f: 0, v: 0, to: 0 }), f = m.f + turned * k + o.f, L = C.look; if (!(this.heed[p.id] ??= new Heed()).read(this.sim, p, L, this.sim.now + (k - 1) * STEP, f, turned / STEP)) return;
    const r = wrapPi(Math.atan2(L.x - p.x, L.z - p.z) - f), way = r + o.f; o.to = Math.sign(way) * clamp(Math.abs(way) - HEED.NECK, 0, HEED.TRUNK); if (Math.abs(r) < HEED.NECK && Math.abs(r - this.a[p.id].look * DEG) < HEED.SIGHT) { C.track = HEED.HEAD; C.nose.copy(L); }
  }
  /** once per picture: his shoulders open while `watch` says so, and are back above his legs soon after */
  private opens(p: Pl, dt: number) {
    const o = this.opened[p.id]; if (!o || !(o.f || o.to)) return 0; const q = o.to ? HEED.OPEN : HEED.CLOSE, x = o.f - o.to, c = o.v + q * x, e = Math.exp(-q * dt);
    o.f = o.to + (x + c * dt) * e; o.v = (o.v - q * c * dt) * e; if (!o.to && Math.abs(o.f) < 0.004 && Math.abs(o.v) < 0.1) o.f = o.v = 0; o.to = 0; return o.f;
  }
  /** how far each of them is out of his place to get a shoulder in, and seconds since the first picture in which it has landed */ private throws: { x: number; z: number; t: number }[] = [];
  /** once per picture, before anybody is drawn: whose turn it is does not matter to the two of them */
  private shoulder(p: Pl, dt: number, k: number) {
    const o = (this.throws[p.id] ??= { x: 0, z: 0, t: 0 }), q = barging(p) ? p.prey : null; o.t = q && p.slideHit ? o.t + dt : -dt;
    if (!q || o.t > SHOULDER.STAY) { const e = Math.exp(-dt * SHOULDER.BACK); o.x *= e; o.z *= e; return; }
    const a = this.was[p.id], b = this.was[q.id], x = lerp(b.x, q.x, k) - lerp(a.x, p.x, k), z = lerp(b.z, q.z, k) - lerp(a.z, p.z, k), d = hypot(x, z) || 1, s = (clamp(this.apart(p, q, x, z, d), 0, SHOULDER.MOST) * smooth(0, SHOULDER.IN, p.t + (k - 1) * STEP) * smooth(1.34, 1.06, d)) / d, X = x * s - o.x, Z = z * s - o.z, go = Math.min(1, (SHOULDER.PACE * dt) / (hypot(X, Z) || 1)); o.x += X * go; o.z += Z * go;
  }
  private mine: THREE.Vector4[] = []; private theirs: THREE.Vector4[] = [];
  /** the half of him that looks along (nx, nz), seen from where he stands. His bones are those of the last picture: from one to the next he runs on, but his shoulders hardly move in himself */
  private bulk(p: Pl, nx: number, nz: number, o: THREE.Vector4[]) {
    const a = this.a[p.id], { position: r, scale } = a.view.root, I = a.view.rig.idx, n = nx * Math.cos(p.face) - nz * Math.sin(p.face) > 0 ? 'L' : 'R', at = (j: string) => I[j] ?? I[j + n];
    BULK.forEach(([from, to, u, w], i) => { this.joint(a, at(from), _v).lerp(this.joint(a, at(to), _w), u); (o[i] ??= new THREE.Vector4()).set(_v.x - r.x, _v.y, _v.z - r.z, w * scale.x); }); return o;
  }
  /** m p has to go straight towards q, who is (x, z) away from him, until the first of him touches the first of that one */
  private apart(p: Pl, q: Pl, x: number, z: number, d: number) {
    const nx = x / d, nz = z / d, A = this.bulk(p, nx, nz, this.mine), B = this.bulk(q, -nx, -nz, this.theirs); let way = Infinity;
    for (const a of A) for (const b of B) { const X = b.x + x - a.x, Y = b.y - a.y, Z = b.z + z - a.z, on = X * nx + Z * nz, free = (a.w + b.w) ** 2 - (X * X + Y * Y + Z * Z - on * on); if (free > 0) way = Math.min(way, on - Math.sqrt(free)); } return way;
  }
  /** the man whose shoulder is in his side, or the one who has his in it: there is no room for a hand where that one is */
  private beside(p: Pl, k: number) {
    const q = barging(p) ? p.prey : this.sim.ps.find((o) => o.prey === p && barging(o)); if (!q) return null; const a = this.was[p.id], b = this.was[q.id], o = this.throws[q.id], x = lerp(b.x, q.x, k) + o.x, z = lerp(b.z, q.z, k) + o.z, dx = lerp(a.x, p.x, k) - x, dz = lerp(a.z, p.z, k) - z, d = hypot(dx, dz) || 1;
    const B = this.bulk(q, dx / d, dz / d, this.theirs); for (const v of B) { v.x += x; v.z += z; } return B;
  }

  /** who asks a person for the ball */ private offer = new OfferHand(); /** and who has something to say about a foul */ private protest = new Protest();
  /** his hands say something already. Hands on hips say nothing */ private busy = (p: Pl) => { const g = this.ges[p.id]; return !!g.n && !g.ask && !g.n.startsWith('g_hips'); };
  /** hands talk: calling for the ball, pointing at a runner, hands on hips when nothing happens. `t` = match time of the picture */
  private gesture(p: Pl, C: Cue, d: number, foe: boolean, play: boolean, t: number) {
    const S = this.sim, g = this.ges[p.id], ask = this.offer.read(S, p, t, this.busy); if (ask !== null) { (this.slack[p.id] ??= { x: 0, z: 0, f: 0 }).f = this.offer.glance(p, t, C.look); /* his legs run on under it, and once he is done it dies away */ C.track = ASK.HEAD; C.nose.copy(C.look); if (ask >= 0) { g.n = C.clip = this.offer.clip; g.t = C.t = ask; g.ask = true; if (g.n.startsWith('g_call')) { g.arm = g.n.endsWith('_M') ? 1 : -1; g.called = t; } } else if (g.n) { C.clip = g.n; C.t = g.t; } return; }
    if (g.ask) { g.ask = false; g.n = ''; g.wait = 3 + Math.random() * 9; }      // out of any moment of it his arms sink back into his run
    const say = this.protest.read(S, p, t, C.look); if (say !== null) { if (say || g.foul /* one that is cut short is over at once, only what his hands said about the play may still end */ || t > this.protest.hush(p) || (g.n && g.t > CLIPS[g.n].dur)) { g.foul = true; g.n = say; g.t = this.protest.time; } if (g.n) { C.clip = g.n; C.t = g.t; } return; }
    if (g.foul) { g.foul = false; g.n = ''; g.wait = 1 + Math.random() * 8; }      // the restart: nobody goes on complaining, and they do not all find something else to do at once
    if (C.own || (!p.idx && d < 36)) { g.n = ''; return; } if (g.n) { if (d < 6 || g.t > CLIPS[g.n].dur) { g.n = ''; g.wait = 3 + Math.random() * 9; } else { C.clip = g.n; C.t = g.t; } return; } if (g.wait > 0 || d < 8) return; const v = hypot(p.vx, p.vz), o = S.ball.owner; let n = ''; if (!p.idx) { const r = Math.random(); g.wait = 2 + Math.random() * 5; if (r < 0.55) { g.n = r < 0.2 ? 'g_shout' : r < 0.38 ? 'g_point' : 'g_clap'; g.t = 0; } return; }
    if (play && S.phase === 'play') { if (!foe && o && o.idx && !S.manned(o.team) /* whom a person can trust is up to `offer` */ && d < 28 && (p.x - o.x) * S.dir[p.team] > -4 && S.space(p.x, p.z, 1 - p.team) > 3.2) n = Math.random() < 0.75 ? 'g_call' : 'g_open'; else if (foe && p.role !== 'FW') n = Math.random() < 0.7 ? 'g_point' : 'g_shout'; else if (v < 1 && d > 22) n = 'g_hips'; }
    else n = v < 1.5 ? ['g_hips', 'g_hips', 'g_wipe', 'g_point', 'g_shout', 'g_clap'][Math.floor(Math.random() * 6)] : Math.random() < 0.5 ? 'g_clap' : 'g_point';
    if (n) { g.n = Math.random() < 0.5 ? n : n + '_M'; g.t = 0; } else g.wait = 0.6;
  }
  /** The arm he calls with stays up however he leans, and waves as it is drawn. Only one that sinks to the side is held, and as it comes down by itself afterwards that lets go of it */
  private raise(p: Pl, C: Cue, k: number) {
    const { arm: s, called } = this.ges[p.id], late = this.sim.now + (k - 1) * STEP - (called ?? 9e9); if (!s || C.hit || late < 0 || late > (C.clip ? 0 : CALL.SINK)) return;
    const a = this.a[p.id], I = a.view.rig.idx, n = s > 0 ? 'L' : 'R', at = (c: string) => a.pose[CH[c]], up = at('arF' + n), out = at('arA' + n) + s * (at('roll') + at('spS') + at('chS')), w = smooth(CALL.UP[0], CALL.UP[1], up) * smooth(CALL.OUT, CALL.OUT + CALL.SLACK, out); if (w <= 0) return;
    // seen from his shoulder: how far up, ahead and out his wrist is, with both halves of the arm bent as they are drawn
    const f = up * DEG, g = f + at('foF' + n) * DEG, high = -CALL.HALF * (Math.cos(f) + Math.cos(g)), ahead = CALL.HALF * (Math.sin(f) + Math.sin(g)), side = hypot(high, ahead) * Math.sin(CALL.OUT * DEG);
    const own = this.joint(a, I['arm' + n], _v), mid = this.joint(a, I[s > 0 ? 'armR' : 'armL'], _w).lerp(own, 0.5), l = hypot(own.x - mid.x, own.z - mid.z) || 1, ox = (own.x - mid.x) / l, oz = (own.z - mid.z) / l;
    const x = own.x + ox * side - s * oz * ahead - mid.x, y = own.y + high * Math.cos(CALL.OUT * DEG) - mid.y, z = own.z + oz * side + s * ox * ahead - mid.z, far = 1 + CALL.PALM / (hypot(x, y, z) || 1);
    // his shoulders are those of the last picture: he has run on since
    const m = this.was[p.id], o = this.slack[p.id], r = a.view.root.position, dx = lerp(m.x, p.x, k) + (o?.x ?? 0) - r.x, dz = lerp(m.z, p.z, k) + (o?.z ?? 0) - r.z;
    C.hit = { part: 'hands', one: s > 0 ? 0 : 1, x: mid.x + x * far + dx, y: mid.y + y * far, z: mid.z + z * far + dz, dt: -0.3 * (1 - w), dx: 0, dz: 0, keep: true };
  }

  /** a sign with the hands, as soon as they are free */
  tell(id: number, clip: string) { const g = this.ges[id]; g.n = clip; g.t = 0; }
  /** something moves him for a while: a near miss, a card, a goal */
  feel(id: number, m: Mood, t: number) { this.feels[id].m = m; this.feels[id].t = t; }
  private mood(p: Pl, v: number): Mood {
    const S = this.sim, f = this.feels[p.id], told = this.stage?.mood(p.id) || (p.state === 'emote' && this.party?.wits(p.id)?.mood); if (told) return told; if (f.t > 0) return f.m;
    switch (p.state) { case 'kick': return 'strike'; case 'slide': case 'block': case 'charge': case 'dive': return 'strain'; case 'down': return p.clip.startsWith('rise') || p.clip.startsWith('stumble') ? 'strain' : 'pain'; case 'emote': { const c = p.clip.replace('_M', ''); if (c) return JOY.includes(c) ? 'joy' : c === 'pound' ? 'pain' : c === 'push' || c.startsWith('g_') ? 'angry' : c === 'shoved' ? (p.t < 0.6 ? 'shock' : 'angry') : c === 'handshead' && p.t < 1.6 ? 'shock' : 'sad'; } }
    if (S.phase === 'goal') return S.lastGoal === p.team ? 'joy' : 'sad'; const g = this.ges[p.id].n; if (g) return g.startsWith('g_protest') ? 'angry' : g.startsWith('g_shout') || g.startsWith('g_call') || g.startsWith('g_point') ? 'shout' : 'calm';
    return p.rub.press > 0.3 || v > 7 || S.who(p)?.charging === 'shoot' ? 'strain' : v > 3 ? 'run' : 'calm';
  }
  /** mouth, brows and eyes; the eyes find what the head has not reached yet. A ball near him that is not his yet they do not let go of, least of all in the last moment, when it is down at his feet */
  private face(i: number, m: Mood, tired: number, dt: number) {
    const C = this.cue, a = this.a[i], R = a.view.rig, h = R.idx.head, r = a.view.root, F = this.faces[i], c = Math.cos(r.rotation.y), s = Math.sin(r.rotation.y); this.joint(a, h, _v, 0, 0.11, 0.07); _w.copy(C.look).sub(_v); _w.set(_w.x * c - _w.z * s, _w.y, _w.x * s + _w.z * c).applyQuaternion(_q.copy(R.wq[h]).invert());
    const dist = _w.length(), z = Math.max(_w.z, 0.2 * dist, 0.01); F.update(dt, m, tired, clamp(_w.x / z, -1, 1), clamp(_w.y / z, -0.6, 0.6), _q.setFromAxisAngle(_v.set(0, 1, 0), r.rotation.y).multiply(R.wq[h]), dist, !C.own && dist < HEED.NEAR && C.look.equals(this.ball)); a.view.express(F.v, 0);
  }
  /** what the head of each of them is on, and s it still stays there */ private lookTargets: { on: THREE.Vector3; left: number }[] = []; private eyed = new THREE.Vector3();
  /** Something else to look at: his eyes go there at once, his head sets off LEAD.FOR later. Until then the body gets what it had, and `eyed` is where he really looks. Hands, boots and a ball he follows with his chin do not wait */
  private glance(p: Pl, C: Cue, dt: number) {
    const o = (this.lookTargets[p.id] ??= { on: C.look.clone(), left: 0 }), way = (v: THREE.Vector3) => Math.atan2(v.x - p.x, v.z - p.z); this.eyed.copy(C.look);
    if (p.idx && !C.hit && !C.held && !C.track && Math.abs(wrapPi(way(C.look) - way(o.on))) > LEAD.FROM) { o.left = o.left > 0 ? o.left - dt : LEAD.FOR; if (o.left > 0) { C.look.copy(o.on); return; } }
    o.left = 0; o.on.copy(C.look);
  }
  /** a face he looks into, where the last picture has it */
  private eyesOf(id: number, o: THREE.Vector3) { const q = this.a[id]; return this.joint(q, q.view.rig.idx.head, o, 0, 0.08, 0); }
  /** The ball is dead, and nobody else has asked for his eyes: he takes them off it. First to whoever has the say or whom the whistle was about, then to the men around him, and in between back to the ball. `t` = s since the whistle */
  private idle(p: Pl, C: Cue, t: number) {
    const S = this.sim, s = S.set; if (!(S.phase === 'dead' || S.phase === 'kickoff') || p.state !== 'move' || p.off || !s || s.taker === p || this.fetch.p === p || !C.look.equals(this.ball)) return;
    const dice = (k: number) => { const x = Math.sin(p.id * 12.9898 + k * 78.233 + s.x * 3.71 + s.z * 1.93) * 43758.5453; return x - Math.floor(x); }, u = t - lerp(IDLE.SOON[0], IDLE.SOON[1], dice(1)); if (u < 0) return;
    const n = Math.floor(u / lerp(IDLE.FOR[0], IDLE.FOR[1], dice(2))), d = dice(7 + n), foul = s.why === 'foul' ? S.foul : null, sees = (q: { x: number; z: number }, far: number) => hypot(q.x - p.x, q.z - p.z) < far && Math.abs(wrapPi(Math.atan2(q.x - p.x, q.z - p.z) - p.face)) < HEED.ROUND;
    const flag = s.why === 'offside' ? S.refs.findIndex((r) => r.clip.startsWith('flag')) : -1, judge = flag > 0 ? flag : 0, card = S.refs[0].clip === 'ref_card', say = card ? 0.9 : s.why ? (n ? 0.4 : 0.6) : 0.25; if (d < say && sees(S.refs[judge], IDLE.REF)) { this.eyesOf(22 + judge, C.look); return; }
    let who: Pl | null = null, near = IDLE.MAN; if (foul && d < say + 0.2) who = dice(20 + n) < 0.5 ? foul.by : foul.on; else if (d < 0.8) for (const q of S.ps) { const l = hypot(q.x - p.x, q.z - p.z); if (q !== p && !q.off && l < near && sees(q, near)) { near = l; who = q; } }
    if (who && who !== p && !who.off && sees(who, IDLE.REF)) this.eyesOf(who.id, C.look);
  }
  /** whom the card in the referee's hand is for: from the pocket until he has it back in there he looks at him, on his way off as well and whatever the match does meanwhile */ booked: Pl | null = null;
  /** the referee looks at the man he has something to say to, not at the ball */
  private rules(i: number, C: Cue) {
    const S = this.sim, r = S.refs[i], shows = r.clip === 'ref_card' && !!this.booked, by = shows ? this.booked : S.foul?.by; if (i || !by || (shows ? by.off && !by.leave : S.phase !== 'dead' || S.set?.why !== 'foul' || by.off || S.phaseT < IDLE.SOON[0])) return;
    if (Math.abs(wrapPi(Math.atan2(by.x - r.x, by.z - r.z) - r.face)) <= HEED.ROUND) this.eyesOf(by.id, C.look);
  }

  /** eyes straight into the lens: the big close-ups */
  glare(id: number, m: Mood, dt: number, cam: THREE.Camera) { this.cue.look.copy(cam.position); this.face(id, m, 0.5, dt); }

  /** whose hands go to his own head. One that is wanted somewhere else, on a shoulder or out for a ball, stays there.
   *  A keeper who is beaten looks round for the ball while he still flies, gets up or lets his arms drop: from a dive that gets nothing until the goal has been told his gloves keep out of his face */ private heads = new Map<Body, Headhold>();
  private onHead(a: Body, C: Cue, dt: number) { let h = this.heads.get(a); if (!h) this.heads.set(a, (h = new Headhold())); h.step(a.view.rig, C.hit ? '' : C.clip, C.t, dt, a.view.look.hair, !!a.view.look.keeper, C.keeper && (C.vain || !!this.party)); }

  /** How much of his own carriage shows: all of it on the run, half of it when he stands about, none as soon as trunk or arms have something to do. It goes quicker than it comes */
  private bearing(a: Body, C: Cue, p: Pl, dt: number) { const R = a.view.rig, busy = !!(C.clip || C.hit || C.held || C.grip); R.worn = damp(R.worn, busy ? 0 : lerp(0.5, 1, smooth(1, 5, hypot(p.vx, p.vz))), busy ? 18 : 6, dt); }

  update(dt: number, k: number, cam: THREE.PerspectiveCamera, time: number, viewH: number) {
    const S = this.sim, b = S.ball, C = this.cue, T = this.thrower, R = this.fetch, had = T.has; for (const g of this.ges) { if (g.n) g.t += dt; else g.wait -= dt; } for (const f of this.feels) f.t -= dt;
    const old = _p0.copy(this.ball); this.ball.set(lerp(this.pb.x, b.x, k), lerp(this.pb.y, b.y, k), lerp(this.pb.z, b.z, k)); this.beaten(); { const t = S.now - this.metT + (k - 1) * STEP; if (t < 0.4) { this.ball.addScaledVector(this.back, t < 0 ? 1 + t / STEP : Math.exp(-t * 13)); this.ball.y = Math.max(F.BALL, this.ball.y); } } this.placed(); this.startled(); this.faced(); this.fetching(dt, k, cam); this.throwing(dt, k); this.picking(dt, k, old); if (this.ball.distanceTo(old) > 6) old.copy(this.ball);
    const go = (a: Body, m: Mark, x: number, z: number, f: number, vx: number, vz: number, turn = 0, into?: { x: number; z: number }, trail?: { x: number; z: number; vx: number; vz: number } | null) => { C.x = lerp(m.x, x, k); C.z = lerp(m.z, z, k); C.f = m.f + wrapPi(f - m.f) * k + turn; C.vx = lerp(m.vx, vx, k); C.vz = lerp(m.vz, vz, k); const i = this.a.indexOf(a), o = this.slack[i], up = this.rouses[i], own = !!up && (!!up.clip || up.runs); if (up && own) { C.vx = up.vx; C.vz = up.vz; } /* the match runs on, he does not yet or comes after it, and `rouse` says where he is */ if (o && (o.x || o.z || o.f)) { const w = 5 / Math.max(hypot(o.x, o.z), 0.625) /* never faster than a run, and his legs do it */, e = Math.exp(-dt * w); C.x += o.x; C.z += o.z; C.f += o.f; if (!own) { if (!C.clip) { C.vx -= o.x * w; C.vz -= o.z * w; } o.x *= e; o.z *= e; } if (!o.up) o.f *= e; if (hypot(o.x, o.z) + Math.abs(o.f) < 0.004) o.x = o.z = o.f = 0; } if (into) { C.x += into.x; C.z += into.z; } if (trail) { C.x += trail.x; C.z += trail.z; C.vx += trail.vx; C.vz += trail.vz; } if (R.p && a === this.a[R.p.id]) this.bring(C); const r = a.view.root; r.position.set(C.x, 0, C.z); r.rotation.y = C.f; a.update(dt, C, time); this.onHead(a, C, dt); a.cloth(dt); this.lod(a, cam, viewH); };
    for (const p of S.ps) this.shoulder(p, dt, k);
    for (const p of S.ps) {
      const a = this.a[p.id]; a.view.root.visible = !p.off || p.leave > 0; if (p.off && !p.leave) continue; this.read(p, C, k); this.meets(p, C); this.stoop(p, C); this.picksUp(p, C); this.heart(p, C, k); this.direct(p.id, C); this.idle(p, C, S.phaseT + (k - 1) * STEP); if (p.off) { C.look.set(p.x + Math.sin(p.face) * 3, 0.2, p.z + Math.cos(p.face) * 3); C.guard = 0; C.wish = hypot(p.vx, p.vz) > 0.3 ? 1 : 0; } this.rouse(p, C, dt, k); this.bearing(a, C, p, dt); this.rounds(p, C, dt); C.foe = this.beside(p, k); this.glance(p, C, dt); go(a, this.was[p.id], p.x, p.z, p.face, p.vx, p.vz, p === T.p ? T.turn : p === R.p ? this.bow : p.idx ? this.comes(p, dt, k, this.opens(p, dt)) : this.lost[p.team].step(dt, this.was[p.id].f + wrapPi(p.face - this.was[p.id].f) * k) + this.picks[p.team].turn, this.throws[p.id], p.idx ? null : this.picks[p.team].on ? this.picks[p.team] : this.lost[p.team].trail); this.lead.reach(S, p, this.ball, a, dt, k, wrapPi(p.face - this.was[p.id].f) * (1 - k)); C.look.copy(this.eyed); if (C.hit?.bring && C.track === GAZE.BALL) { this.glove(a, 0, C.look).lerp(this.glove(a, 1, _w), a.cup ? a.share : 0.5); /* his eyes are on it where his hands have it now */ } { const v = hypot(p.vx, p.vz); this.face(p.id, this.mood(p, v), 0.25 + 0.75 * clamp01(v / 7), dt); }      if (p.state === 'slide' || (p.state === 'down' && !p.clip.startsWith('stumble') && !p.clip.startsWith('trip'))) a.dirt = Math.min(1, a.dirt + dt * 0.35); if (p.state === 'dive') a.dirt = Math.min(1, a.dirt + dt * 0.2);
    }
    this.mingle(dt); this.stepOver(dt); S.refs.forEach((r, i) => { const a = this.a[22 + i]; a.view.root.visible = true; /* a close-up may have cleared him away for one frame, not for the rest of the match */ C.clip = CLIPS[r.clip] ? r.clip : ''; C.t = r.t; C.hit = C.held = C.foe = null; C.plant = null; C.turn = false; C.hop = -1; C.rise = 1; C.own = C.wants = false; C.gaze = C.track = C.grip = 0; C.guard = i ? 0.15 : 0; C.rub = null; C.keeper = C.line = C.slow = false; C.wish = hypot(r.vx, r.vz) > 0.3 ? 1 : 0; C.ph = r.ph; C.look.copy(this.ball); this.rules(i, C); this.direct(22 + i, C); go(a, this.was[22 + i], r.x, r.z, r.face, r.vx, r.vz); this.face(22 + i, r.clip === 'ref_card' ? 'angry' : 'calm', 0.3, dt); });
    this.stagger(); for (const f of this.flags) { const cl = S.refs[f.id - 22].clip, left = cl.endsWith('_M'), h = this.a[f.id].view.rig.bones.by[left ? 'handL' : 'handR']; if (f.pole.parent !== h) { h.add(f.pole); this.hold(f.pole, left); } this.wave(f.cloth, time + f.id, cl ? 1.6 : 0.6); }
    // ---- ball in the hands
    const o = b.owner, P = o && !o.idx && this.picks[o.team].on ? this.picks[o.team] : null, held = !!o && !(P && P.left > 0) && (o.state === 'hold' ||(!o.idx && o.state === 'dive') || (o.state === 'kick' && (o.kick?.kind === 'gkthrow' || (o.clip.startsWith('gkkick') && (o.t < 0.16 || (!!P && !P.free)))) && !o.kick?.done));
    if (T.has) { this.palms(_v); if (had || R.left < -1) T.miss.multiplyScalar(Math.exp(-dt * 14)); else T.miss.subVectors(this.carry, _v); _v.add(T.miss); if (dt > 0) T.pace.subVectors(_v, old).divideScalar(dt); this.away.subVectors(_v, this.ball); if (!R.veiled) this.ball.copy(_v); this.hand = 0; }      // once it is gone it flies on from exactly there
    else { if (!held && this.hand > 0.5 && (!b.owner || P)) this.away.copy(old).sub(this.ball); this.away.addScaledVector(T.pace, T.rest).multiplyScalar(Math.exp((T.rest - dt) * (T.p ? Math.min(13, Math.max((THROW.LAG * hypot(b.vx, b.vz)) / (this.away.length() + 1e-6), 1 / Math.max(0.05, THROW.JOIN - S.sinceKick))) : 13))); if ((b.owner && !P) || this.away.lengthSq() > (T.p ? 12 : 4)) this.away.set(0, 0, 0); this.hand = held ? Math.min(1, this.hand + dt * (P || o!.state === 'dive' ? 30 : 12)) : 0; if (!held && this.away.lengthSq() > 1e-5) { this.ball.add(this.away); this.ball.y = Math.max(0.125, this.ball.y); } }
    if (held && this.hand > 0) { const a = this.a[o!.id]; this.glove(a, 0, _v); this.glove(a, 1, _w); if (o!.kick?.kind === 'gkthrow') _v.lerp(_w, smooth(0, 0.14, o!.t)); _v.lerp(_w, a.cup ? a.share : 0.5); _v.y = Math.max(_v.y, 0.125); (P?.begun ? this.ball.copy(old) /* off the turf, not from where the simulation has it */ : this.ball).lerp(_v, this.hand); if (o!.state === 'dive' && this.high[o!.team]) a.outOfFace(this.ball); /* he runs on, and the simulation has it where his face is by now: on its way into his gloves it goes round it */ }
    else if (!b.owner) for (const t of [0, 1]) { const p = S.gk(t), s = p.save; if (p.state === 'dive' && s && s.out === 'catch' && p.t < s.hit && this.high[t]) this.a[p.id].outOfFace(this.ball); }      // nor does it come through his face when he is only just getting up to it
    const g = this.sag; if (g.y < Infinity) { g.v += G * dt; g.y = Math.max(F.BALL, g.y - g.v * dt); if (T.has || this.ball.y <= g.y) g.y = Infinity; else this.ball.y = g.y; }
    if (S.set?.kind === 'drop' && S.phase === 'setpiece' && S.set.ready) { const a = this.a[22]; this.joint(a, a.view.rig.idx.handR, _v, -0.02, -0.17, 0.02); this.ball.copy(_v); }
    const arm = this.stage ? this.a[this.stage.carrier] : undefined; if (arm) { this.joint(arm, arm.view.rig.idx.handR, _v, ...UNDER); this.ball.copy(_v); }
    // ---- it rolls along the grass; in the air it shows the spin it was struck with: back or top spin, swerve, or none at all for a knuckle ball
    const d = _w.copy(this.ball).sub(old), l = Math.hypot(d.x, d.z), w = this.spin; if (held || arm || T.has) w.set(0, 0, 0); else if (l > 1e-4 && l < 3 && dt > 0) {
      const v = l / dt, gx = d.z / l, gz = -d.x / l; if (this.ball.y < 0.2) _v.set(gx, 0, gz).multiplyScalar(Math.min(v / 0.125, 42)); else if (b.wob) _v.set(gx, 0.4, gz).multiplyScalar(1.6); else { const r = b.lift ? -b.lift * 9 : Math.min(16, v * 0.9); _v.set(gx * r, clamp(b.curl * 4.5, -38, 38), gz * r); }
      w.lerp(_v, 1 - Math.exp(-dt * (this.ball.y < 0.2 ? 26 : 9))); const s = w.length(); if (s > 0.01) this.ballQ.premultiply(_q.setFromAxisAngle(_v.copy(w).divideScalar(s), s * dt)).normalize();
    }
  }
  private wave(m: THREE.Mesh, t: number, k: number) { const p = m.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, Math.sin(x * 16 - t * 13) * x * 0.13 * k + Math.sin(x * 7 - t * 5) * x * 0.12); } p.needsUpdate = true; }
  private lod(a: Body, cam: THREE.PerspectiveCamera, h: number) { const d = cam.position.distanceTo(a.view.root.position), px = (1.8 / (2 * d * Math.tan((cam.fov * DEG) / 2))) * h; a.view.setLod(px > 210 ? 0 : 1); }

  // ------------------------------------------------------------------ replay
  record() {
    const i = this.head, R = this.rec; let o = i * FRAME * N, n = 0; for (const a of this.a) { const r = a.view.root, L = a.view.rig.list, h = L[0].position; R[o] = r.position.x; R[o + 1] = r.position.y; R[o + 2] = r.position.z; R[o + 3] = r.rotation.y; R[o + 4] = r.visible ? 1 : 0; R[o + 5] = h.x; R[o + 6] = h.y; R[o + 7] = h.z; for (let j = 0, q = o + 8; j < JOINTS; j++, q += 4) { const u = L[j].quaternion; R[q] = u.x; R[q + 1] = u.y; R[q + 2] = u.z; R[q + 3] = u.w; } R.set(this.faces[n++].v, o + FACE); R.set(a.view.rig.curl, o + HANDS); o += FRAME; }
    const b = i * 8, B = this.ball, q = this.ballQ; this.recB.set([B.x, B.y, B.z, q.x, q.y, q.z, q.w, this.sim.ball.hot], b); this.head = (i + 1) % this.cap; this.total++; this.count = Math.min(this.cap, this.count + 1);
  }
  clearRecord() { this.count = 0; }
  /** `back` seconds before the newest frame */
  play(back: number, cam: THREE.PerspectiveCamera, viewH: number) {
    const f = clamp(this.count - 1 - back * 60, 0, this.count - 1), i0 = Math.floor(f), i1 = Math.min(this.count - 1, i0 + 1), s = (this.head - this.count + this.cap * 2) % this.cap; return this.posed(this.rec, this.recB, (s + i0) % this.cap, (s + i1) % this.cap, f - i0, cam, viewH);
  }
  /** A copy of n frames, the first of them by its number since the beginning (`total`): the ring is written over, what reel.ts keeps is not. null = they are not all there any more */
  take(from: number, n: number): Cut | null {
    if (n < 2 || from < this.total - this.count || from + n > this.total) return null; const s = (this.head - (this.total - from) + this.cap * 2) % this.cap, k = Math.min(n, this.cap - s);
    const part = (ring: Float32Array, row: number) => { const o = new Float32Array(n * row); o.set(ring.subarray(s * row, (s + k) * row)); o.set(ring.subarray(0, (n - k) * row), k * row); return o; }; return { from, n, rec: part(this.rec, FRAME * N), ball: part(this.recB, 8) };
  }
  /** the same picture out of such a copy, f = which of its frames */
  show(c: Cut, f: number, cam: THREE.PerspectiveCamera, viewH: number) { f = clamp(f, 0, c.n - 1); const i = Math.floor(f); return this.posed(c.rec, c.ball, i, Math.min(c.n - 1, i + 1), f - i, cam, viewH); }
  /** everybody and the ball between two rows, u = how far on the way from A to B. Returns whether it was a storm shot */
  private posed(R: Float32Array, b: Float32Array, A: number, B: number, u: number, cam: THREE.PerspectiveCamera, viewH: number) {
    this.fetch.stray.on = false; this.a.forEach((a, n) => {
      const p = (A * N + n) * FRAME, next = (B * N + n) * FRAME, q = hypot(R[next] - R[p], R[next + 2] - R[p + 2]) > RELAID.MAN ? p /* a restart has put him there: slow motion does not make a way of it, he stays until he is there */ : next, r = a.view.root, rig = a.view.rig; r.position.set(lerp(R[p], R[q], u), lerp(R[p + 1], R[q + 1], u), lerp(R[p + 2], R[q + 2], u)); r.rotation.y = R[p + 3] + wrapPi(R[q + 3] - R[p + 3]) * u; r.visible = R[p + 4] > 0.5; rig.list[0].position.set(lerp(R[p + 5], R[q + 5], u), lerp(R[p + 6], R[q + 6], u), lerp(R[p + 7], R[q + 7], u));
      for (let j = 0, x = p + 8, y = q + 8; j < JOINTS; j++, x += 4, y += 4) rig.list[j].quaternion.set(R[x], R[x + 1], R[x + 2], R[x + 3]).slerp(_p.set(R[y], R[y + 1], R[y + 2], R[y + 3]), u); rig.fk(); rig.grasp(lerp(R[p + HANDS], R[q + HANDS], u), lerp(R[p + HANDS + 1], R[q + HANDS + 1], u)); a.view.express(R, p + FACE); this.lod(a, cam, viewH);
    });
    const p = A * 8, q = hypot(b[B * 8] - b[p], b[B * 8 + 2] - b[p + 2]) > RELAID.BALL ? p : B * 8; this.ball.set(lerp(b[p], b[q], u), lerp(b[p + 1], b[q + 1], u), lerp(b[p + 2], b[q + 2], u)); this.ballQ.set(b[p + 3], b[p + 4], b[p + 5], b[p + 6]).slerp(_q.set(b[q + 3], b[q + 4], b[q + 5], b[q + 6]), u); return b[p + 7];
  }
  /** nobody stands right in front of a cinematic camera */
  /** nobody stands between the lens and him */
  sight(cam: THREE.PerspectiveCamera, id: number, w = 0.75) {
    const c = cam.position, h = this.a[id].view.root.position, dx = h.x - c.x, dz = h.z - c.z, l = hypot(dx, dz) || 1;
    this.a.forEach(({ view: { root: q } }, i) => { if (i === id) return; const ax = q.position.x - c.x, az = q.position.z - c.z, a = (ax * dx + az * dz) / l, s = Math.abs(ax * dz - az * dx) / l; if (a > -0.5 && a < l - 0.7 && s < w + a * 0.05) q.visible = false; });
  }
  /** his moment: nobody from the other side dances into it */
  alone(id: number, r: number) { const h = this.a[id].view.root.position; this.a.forEach(({ view: { root: q } }, i) => { if (i < 22 && i < 11 !== id < 11 && hypot(q.position.x - h.x, q.position.z - h.z) < r) q.visible = false; }); }
  clearLens(cam: THREE.PerspectiveCamera, r: number, keep = -1, also = -1) { for (const a of this.a) { const p = a.view.root.position; if (a !== this.a[keep] && a !== this.a[also] && hypot(p.x - cam.position.x, p.z - cam.position.z) < r) a.view.root.visible = false; } }
  posOf(id: number) { return this.a[id].view.root.position; }
}
const _p0 = new THREE.Vector3();
