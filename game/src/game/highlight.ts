import type { Vector3 } from 'three';
import { clamp, dampAngle, hypot, lerp, Rng, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { CLIPS } from '../player/clips.ts';
import type { Mood } from '../player/face.ts';
import { F } from './field.ts';
import type { Sim } from './sim.ts';
import type { Ev, KickKind, Pl } from './types.ts';

/*
 * How a goal is told: what it is worth, which pictures it gets and for how long, who goes where on the pitch, and where the lens stands when it is shown again.
 * Nothing in here draws or listens to keys, so tools/highlights.mjs can play it through. app.ts does what it says, director.ts moves the lens.
 */
export type Goal = Extract<Ev, { e: 'goal' }>;
export interface P3 { x: number; y: number; z: number }

/** A lens for everybody in one picture: which way it looks is worked out once, and then it can be asked for point after point (sees) */
function lens(e: P3, yaw: number, pitch: number, tan: number, aspect: number): (q: P3) => [number, number, number] {
  const s = Math.sin(yaw), c = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch); return (q) => { const x = q.x - e.x, y = q.y - e.y, z = q.z - e.z, a = x * s + z * c, d = a * cp + y * sp, w = Math.max(d, 0.2) * tan; return [(z * s - x * c) / (w * aspect), (y * cp - a * sp) / w, d]; };
}
/** a point as the lens sees it: to the right and up as a share of the way to the edge of the picture, and metres in front of it */
export function sees(e: P3, yaw: number, pitch: number, tan: number, aspect: number, q: P3): [number, number, number] { return lens(e, yaw, pitch, tan, aspect)(q); }
/** What has been worked out for something is kept: whoever asks for it again gets the very same */
const once = <K, V>(make: (k: K) => V) => { const M = new Map<K, V>(); return (k: K): V => { let v = M.get(k); if (v === undefined) M.set(k, (v = make(k))); return v; }; };

// ------------------------------------------------------------------ what it is worth
const SKILL: Partial<Record<KickKind, number>> = { bicycle: 0.6, chip: 0.35, volley: 0.3, header: 0.12 };
/** from here on a goal gets a second angle and one more face */
export const GREAT = 0.5;
/** 0 one of many .. 1 the one they will talk about: how it was scored, and what it does to the match. nth = how many he has by now */
export function weight(e: Goal, S: Pick<Sim, 'score' | 'minute' | 'period' | 'lastMinute'>, nth: number) {
  const d = S.score[e.team] - S.score[1 - e.team], late = S.lastMinute || S.period > 2 ? 1 : smooth(60, 88, S.minute), art = e.own || e.pen ? 0 : (SKILL[e.how] ?? 0) + (e.hot ? 0.45 : 0) + (e.dist > 17 ? 0.25 + 0.2 * smooth(17, 30, e.dist) : 0);
  return clamp(art + (d === 0 ? 0.22 + late * 0.45 : d === 1 ? 0.2 + late * 0.45 : d === -1 ? 0.08 + late * 0.25 : d > 2 || d < -1 ? -0.2 : 0) + (nth && nth % 3 === 0 && !e.own ? 0.4 : 0), 0, 1);
}

/** Whose pass it was. The match keeps no such record, so this looks on: once after every step, before its events are gone. A ball that was meant for a team-mate and got to him belongs to the man who played it
 *  as long as that one keeps it, and through his one strike, also off the post, a glove or a leg. A rival's touch, a second strike or a whistle ends it: then it was nobody's */
export class Assist {
  /** he has set up the goal of this step, null = nobody has. Stays until the ball is played again */ by: Pl | null = null; private sent: Pl | null = null; private given: { from: Pl; to: Pl; struck: boolean } | null = null;
  step(S: Pick<Sim, 'ball' | 'events'>) {
    const b = S.ball; for (const e of S.events) switch (e.e) {
      case 'kick': { const p = e.p, f = this.sent, g = this.given; this.by = null; this.given = f && f !== p && f.team === p.team ? { from: f, to: p, struck: true } : g?.to === p && !g.struck ? { ...g, struck: true } : null; this.sent = e.kind === 'pass' || e.kind === 'through' || b.target?.team === p.team ? p : null; if (this.sent) this.given = null; break; }
      case 'goal': { const g = this.given; this.by = g && !e.own && !e.pen && g.to === e.by && !g.from.off ? g.from : null; this.sent = this.given = null; return; }
      case 'set': case 'foul': this.sent = this.given = null; break;
    }
    const o = b.owner, f = this.sent, g = this.given; if (f && (o || b.last !== f)) { this.sent = null; this.given = o && o !== f && o.team === f.team ? { from: f, to: o, struck: false } : null; }
    else if (g && (o ? o !== g.to || g.struck : !g.struck && b.last !== g.to)) this.given = null;
  }
}

/** What a goal does to those who have scored it. lead = in front, or one to go with time left, level, turned = they had been behind and are not any more, more = ahead already, solace = far behind and it changes little,
 *  hurry = still behind and hardly any time left, gift = a rival has put it in */
export type Feeling = 'lead' | 'level' | 'turned' | 'more' | 'solace' | 'hurry' | 'gift';
const ending = (S: Pick<Sim, 'minute' | 'lastMinute'>) => S.lastMinute || S.minute > 85;
/** `down` = by how many they had been behind at the worst moment of the match */
export function feeling(e: Pick<Goal, 'team' | 'own'>, S: Pick<Sim, 'score' | 'minute' | 'lastMinute'>, down: number): Feeling {
  const d = S.score[e.team] - S.score[1 - e.team]; if (d < 0) return d > -3 && ending(S) ? 'hurry' : d < -1 ? 'solace' : e.own ? 'gift' : 'lead'; return e.own ? 'gift' : d > 1 ? 'more' : down > 1 || (d && down) ? 'turned' : d ? 'lead' : 'level';
}
/** by how many a side was behind at the worst moment, from the goals in their order */
export function trailed(goals: readonly { team: number }[], team: number) { let d = 0, m = 0; for (const g of goals) { d += g.team === team ? 1 : -1; m = Math.max(m, -d); } return m; }
/** What the scorer may begin with. A late one that leaves them behind is a fist on the way back to the middle, nothing that takes his time */
export function openers(f: Feeling, big: boolean, forward: boolean): string[] {
  switch (f) {
    case 'hurry': return ['p_fist', 'g_call']; case 'solace': return ['p_fist', 'g_clap']; case 'gift': return ['fistpump', 'clapup', 'roar'];
    case 'level': return big ? ['kneeslide', 'fistpump', 'roar', 'badge'] : ['roar', 'fistpump', 'badge']; case 'turned': return big ? ['kneeslide', 'belly', 'roar', 'badge', 'ears'] : ['roar', 'kneeslide', 'fistpump', 'badge'];
    case 'more': return ['fistpump', 'badge', 'ears', forward ? 'backflip' : 'roar']; default: return big ? ['kneeslide', 'belly', 'backflip', 'roar', 'badge', 'ears'] : ['roar', 'fistpump', 'badge', 'kneeslide', forward ? 'backflip' : 'roar'];
  }
}

// ------------------------------------------------------------------ the running order
/** seconds until the wipe covers the whole picture */
export const COVER = 0.39;
export type Cue = '' | 'hero' | 'quiet' | 'cast' | 'react' | 'tape' | 'next' | 'end';
/** the net, the scorer, sometimes one more face, the tape, the kick-off. Says what has to happen now, each thing once */
export class Show {
  /** seconds since it crossed the line */ t = 0; /** 0 live, 1 the wipe before the tape, 2 the tape, 3 the wipe before the kick-off */ stage = 0; /** somebody wants to play on */ skip = false;
  takes: Take[] = []; /** which angle, how many seconds into it, which of its frames, how fast it runs */ n = 0; sec = 0; frame = 0; rate = 1; private i = 0; private plan: [number, Cue][];
  /** replay = false: the celebration leads straight to the kick-off. cinema = false: only the scorer, no other face, and he makes it short */
  constructor(public big: boolean, own: boolean, private with_: { replay: boolean; cinema: boolean } = { replay: true, cinema: true }) { this.plan = !with_.cinema ? [[1.2, 'hero'], [2.6, 'quiet'], [2.9, 'tape']] : big ? [[1.4, 'hero'], [3.6, 'quiet'], [4.2, 'cast'], [4.55, 'react'], [5.8, 'tape']] : own ? [[1.35, 'hero'], [2.5, 'cast'], [2.85, 'react'], [4.1, 'tape']] : [[1.35, 'hero'], [3.5, 'quiet'], [3.9, 'tape']]; }
  /** One deliberate press, whenever it comes, leads to the kick-off. Arrows, sprint and the buttons that play the ball never do. A on the pad is one of those as well, so it counts only when the shot is out of the fingers */
  press(code: string, pad = false) { if (/^(Enter|NumpadEnter|Click)$/.test(code) && (!pad || this.t > 1.2)) this.skip = true; }
  /** does the stadium know of the goal in the picture that is on? Live at once. Every angle of the tape begins before it, and there it is news again when all of the ball is in */
  get known() { const k = this.takes[this.n]; return !k || this.frame >= k.over; }
  /** seconds after which the lens leaves the goal for the scorer: until then the ball in the net has the picture to itself (goalbeat.ts) */
  get leaves() { return this.plan[0][0]; }
  /** the picture is covered: the tape may start */
  roll(takes: Take[]) { this.takes = takes; this.stage = 2; this.n = this.sec = this.frame = 0; }
  step(dt: number): Cue {
    this.t += dt; const k = this.takes[this.n], last = this.n === this.takes.length - 1;
    if (k) { const f = k.frame((this.sec += dt)); if (dt > 0) this.rate = Math.max(0.05, (f - this.frame) / (60 * dt)); this.frame = f; }      // it also runs on under the wipe
    if (this.skip && (this.stage === 2 || (this.stage === 0 && this.t > 0.5))) { this.stage = 3; return 'end'; }
    if (this.stage === 0 && this.t >= this.plan[this.i][0]) { const c = this.plan[this.i++][1]; if (c !== 'tape') return c; this.stage = this.with_.replay ? 1 : 3; return this.with_.replay ? c : 'end'; }
    if (this.stage === 2 && !last && this.sec >= k.secs) { this.n++; this.sec = this.frame = 0; return 'next'; }
    if (this.stage === 2 && last && this.sec >= k.secs - COVER) { this.stage = 3; return 'end'; } return '';
  }
}

// ------------------------------------------------------------------ the tape
/** MEN = the players, CREW = with the referee and his assistants, who are numbered after them. A frame is the ball, how many were there, and where */
const CAP = 60 * 14, MEN = 22, CREW = MEN + 3, ROW = 4 + CREW * 2;
/** What is to be seen of a keeper in the air is a matter of his limbs and not of where he stands. So the joints of both of them are on the tape as well, three numbers each, and after them which way his face looks. SIDE = from one keeper to the other, POSE = numbers for one of them.
 *  SKULL = metres from the joint of his head to the middle of it, and that is what the tape has: a neck gives less than half of the way he looks round (bend in body.ts), so from the joints alone his head would be guessed up to 7 cm beside where it is */
const SKULL = 0.1, SIDE = 11, JOINTS = ['hips', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'toeL', 'toeR'], POSE = JOINTS.length * 3 + 3;
/** somebody as the tape is given him. view = his body (actors.ts): a match without pictures has none, and then only his place is known */
interface Figure { x: number; z: number; view?: { root: { position: P3; rotation: { y: number }; scale: P3 }; rig: { idx: Record<string, number>; wp: ArrayLike<P3>; wq: ArrayLike<P3 & { w: number }> } } }
/** the strike that counted: who, the frame of the contact, the frame on the line, which goal, the man it beat. art = a rare one: overhead, volley, header or from far out */
export interface Strike { who: number; hit: number; line: number; s: number; gk: number; art?: boolean }
/** where the ball and everybody on the pitch were, frame by frame along with the recording of actors.ts: enough to set up a camera before the pictures run again */
export class Tape {
  total = 0; private since = 0; private d = new Float32Array(CAP * ROW); private kicks: { id: number; f: number }[] = [];
  push(b: P3, a: ArrayLike<Figure>) { const d = this.d, r = this.total++ % CAP, o = r * ROW, n = Math.min(a.length, CREW); d[o] = b.x; d[o + 1] = b.y; d[o + 2] = b.z; d[o + 3] = n; for (let i = 0; i < n; i++) { d[o + 4 + i * 2] = a[i].x; d[o + 5 + i * 2] = a[i].z; } this.bones(a[0], r * 2 * POSE); this.bones(a[SIDE], (r * 2 + 1) * POSE); }
  /** the joints of both keepers in every frame. null = nobody with a body has been here yet */ private poses: Float32Array | null = null;
  /** where his joints are on the pitch, as Actors.joint has them. Without a body the row is left empty: what is in it belongs to an older frame */
  private bones(q: Figure | undefined, i: number) {
    const v = q?.view; if (!v?.rig?.wp) { this.poses?.fill(0, i, i + POSE); return; } const o = (this.poses ??= new Float32Array(CAP * 2 * POSE)), { root: { position: r, rotation, scale: k }, rig: R } = v, c = Math.cos(rotation.y), s = Math.sin(rotation.y);
    const h = R.wq[R.idx.head], ux = 2 * (h.x * h.y - h.w * h.z), uy = 1 - 2 * (h.x * h.x + h.z * h.z), uz = 2 * (h.y * h.z + h.w * h.x) /* up through his head */;
    for (const n of JOINTS) { const p = R.wp[R.idx[n]], up = n === 'head' ? SKULL : 0, x = (p.x + ux * up) * k.x, z = (p.z + uz * up) * k.z; o[i++] = r.x + x * c + z * s; o[i++] = r.y + (p.y + uy * up) * k.y; o[i++] = r.z - x * s + z * c; }
    const x = 2 * (h.x * h.z + h.w * h.y), z = 1 - 2 * (h.x * h.x + h.y * h.y); o[i++] = x * c + z * s; o[i++] = 2 * (h.y * h.z - h.w * h.x); o[i] = z * c - x * s;
  }
  /** the joints of this man in frame f, in the order of JOINTS. null = he is no keeper, or nobody has drawn him */
  pose(f: number, i: number): Float32Array | null { if (!this.poses || i % SIDE || i >= MEN) return null; const o = ((this.row(f) / ROW) * 2 + i / SIDE) * POSE; return this.poses.subarray(o, o + POSE); }
  /** everybody was put somewhere else: what came before is another scene */
  cut() { this.since = this.total; this.kicks.length = 0; }
  /** the oldest frame that can be shown */
  get first() { return Math.max(this.since, this.total - CAP + 2, 0); }
  private row(f: number) { return (clamp(Math.round(f), this.first, this.total - 1) % CAP) * ROW; }
  ball(f: number): P3 { const o = this.row(f), d = this.d; return { x: d[o], y: d[o + 1], z: d[o + 2] }; }
  /** how many are in this frame: the officials only if they were recorded with the others */
  men(f: number) { return this.d[this.row(f) + 3]; }
  man(f: number, i: number): [number, number] { const o = this.row(f) + 4 + i * 2; return [this.d[o], this.d[o + 1]]; }
  /** the first frame that shows all of the ball behind the line. The goal is given a moment earlier, in a step whose picture is still on its way there */
  over(m: Strike) { let f = m.line; while (f < this.total - 1 && m.s * this.ball(f).x < F.HX + F.BALL) f++; return f; }
  kick(id: number) { this.kicks.push({ id, f: this.total }); if (this.kicks.length > 8) this.kicks.shift(); }
  /** his own last kick, otherwise whatever set the ball off, otherwise half a second before the line */
  strike(e: Goal, s: number, gk: number): Strike { const line = this.total, K = this.kicks.filter((k) => line - k.f < 240).reverse(), k = (e.own ? null : K.find((q) => q.id === e.by.id)) ?? K[0]; return { who: k?.id ?? e.by.id, hit: k ? Math.min(k.f, line - 2) : line - 30, line, s, gk, art: !e.own && !e.pen && (/^(bicycle|volley|header)$/.test(e.how) || e.dist > LONGSHOT) }; }
}

// ------------------------------------------------------------------ the cameras of the replay
/** beside him, over his shoulder, from the goal line towards him */
export type Angle = 'side' | 'behind' | 'front';
/** one angle on the goal: the lens goes from a to b on its rail. The operator has seen it all before: he turns early and never has to hurry after the ball */
export class Take {
  yaw: Float32Array; pitch: Float32Array; /** half the height of the picture one metre away */ tan: Float32Array; far: Float32Array; /** seconds on the screen up to each frame */ clock: Float32Array; score = 0; /** the share of the moment on the line in which somebody hides the ball, 0..1 (veiled) */ veil = 0; /** what its score would be with nobody in front of that ball. -Infinity = it was out of the race before that was asked (judge) */ fair = -Infinity; /** which of its frames is the first one with the ball in */ over = 0; /** how far along its rail the lens is in every frame, 0..1. null = one even sweep from the first frame to the last */ ride: Float32Array | null = null; /** how far it has left its rail for the point `to` in every frame, as a share of the way there. null = never */ lean: Float32Array | null = null; to: P3 = { x: 0, y: 0, z: 0 }; /** the second look at the same goal, if this is the first one and there is another (plan). Whoever moves this one has to leave it its 30 degrees (retell in story.ts) */ next: Take | null = null;
  constructor(public angle: Angle, /** first frame on the tape */ public from: number, public n: number, readonly a: P3, readonly b: P3) { this.yaw = new Float32Array(n); this.pitch = new Float32Array(n); this.tan = new Float32Array(n); this.far = new Float32Array(n); this.clock = new Float32Array(n); }
  get secs() { return this.clock[this.n - 1]; }
  /** which frame is on after so many seconds */
  frame(sec: number) { const c = this.clock; let i = 0, j = this.n - 1; while (j - i > 1) { const m = (i + j) >> 1; if (c[m] > sec) j = m; else i = m; } return i + clamp((sec - c[i]) / (c[j] - c[i]), 0, 1); }
  eye(k: number): P3 { const { a, b, n, ride, lean, to } = this, i = clamp(Math.floor(k), 0, n - 2), t = clamp(k - i, 0, 1), u = ride ? lerp(ride[i], ride[i + 1], t) : smooth(0, n - 1, k), c = lean ? lerp(lean[i], lean[i + 1], t) : 0; return { x: lerp(lerp(a.x, b.x, u), to.x, c), y: lerp(lerp(a.y, b.y, u), to.y, c), z: lerp(lerp(a.z, b.z, u), to.z, c) }; }
  /** puts the lens P and the point L it looks at, returns the opening */
  at(k: number, P: Vector3, L: Vector3) { const i = clamp(Math.floor(k), 0, this.n - 2), g = (q: Float32Array) => lerp(q[i], q[i + 1], clamp(k - i, 0, 1)), y = g(this.yaw), p = g(this.pitch), d = g(this.far), e = this.eye(k); P.set(e.x, e.y, e.z); L.set(e.x + Math.sin(y) * Math.cos(p) * d, e.y + Math.sin(p) * d, e.z + Math.cos(y) * Math.cos(p) * d); return g(this.tan); }
}
/** no corners in a movement: twice the mean of the neighbours. least = first spread the largest values so far that the result is nowhere smaller than what went in */
function calm(a: Float32Array, r: number, least = false) {
  const n = a.length; for (let p = least ? 0 : 1; p < 3; p++) {
    const w = p ? r : 2 * r, q = new Float32Array(n + 2 * w).fill(a[0], 0, w).fill(a[n - 1], n + w); q.set(a, w); // before the first and after the last one it goes on as it is there
    for (let i = 0; i < n; i++) { const end = i + 2 * w; let s = 0; if (p) { for (let j = i; j <= end; j++) s += q[j]; a[i] = s / (2 * r + 1); } else { for (let j = i; j <= end; j++) s = Math.max(s, q[j]); a[i] = s; } }
  }
}
/** a ball behind the line can only be seen through the open side of the goal: post, bar or net in between? */
const barred = (e: P3, b: P3, s: number) => { if (s * b.x < F.HX + 0.06) return false; const u = (s * F.HX - e.x) / (b.x - e.x); return Math.abs(lerp(e.z, b.z, u)) > F.GW - 0.14 || lerp(e.y, b.y, u) > F.GH - 0.14; };
type Spot = [Angle, P3, P3];
/** the frames of the strike itself, from the swing of the leg until it is down again: in these he is seen from head to foot */
const struck = (f: number, m: Strike) => f > m.hit - 9 && f < m.hit + 7;
/** the longest lens he has, half the height of the picture one metre away: over the shoulder of a shot from far out the ball on the line has to be read across 25 metres. WIDEST = and the shortest */
const LONG = 0.105, WIDEST = 0.62;
/** Whoever strikes a ball is wider than one who stands. REACH = metres from the middle of him to a boot that swings out, ROUND = the sides to which that is looked at, 1, 0 = towards the lens. SIDE, DOWN = shares of the picture in which it has to stay, MORE = by so much at most the lens opens for it */
const BOOTS = { REACH: 0.7, ROUND: [[1, 0], [0.7, 0.7], [0.7, -0.7], [0, 1], [0, -1]], SIDE: 0.94, DOWN: 0.84, MORE: 0.25 } as const;
/** where his boots may be when he strikes it, as a lens at e has them around the man at x, z */
function soles(e: P3, x: number, z: number): P3[] { const l = hypot(e.x - x, e.z - z) || 1, ux = ((e.x - x) / l) * BOOTS.REACH, uz = ((e.z - z) / l) * BOOTS.REACH; return BOOTS.ROUND.map(([a, b]) => ({ x: x + ux * a - uz * b, y: 0, z: z + uz * a + ux * b })); }
/** A phone held upright shows 16 degrees to each side and no more, even through the shortest lens, and a smooth hand is further than that behind a ball that turns round at the strike. There the look itself is held to it, and as long as he strikes it to the man as well, if there is room for both.
 *  First in wide bends, then in what these have left. The last word has the ball. whole = to the man with his boots, as far as the ball leaves room for them: no lens opens any further, so only the look can keep them in */
function follow(k: Take, T: Tape, m: Strike, aspect: number, whole = false) {
  const most = Math.atan(0.86 * WIDEST * aspect), spare = Math.atan(BOOTS.SIDE * WIDEST * aspect) - most /* so much nearer to the edge than the ball his boots may be */; for (const r of [6, 4, 2, 0]) {
    const left = new Float32Array(k.n), right = new Float32Array(k.n); let late = false; for (let i = 0; i < k.n; i++) {
      const f = k.from + i, e = k.eye(i), off = (x: number, z: number) => wrapPi(Math.atan2(x - e.x, z - e.z) - k.yaw[i]), b = T.ball(f), c = T.ball(f + 1), u = off(b.x, b.z), v = off(c.x, c.z); let lo = Math.min(u, v), hi = Math.max(u, v);
      if (r && struck(f, m)) {
        const [x, z] = T.man(f, m.who), o = off(x, z); if (Math.max(hi, o) - Math.min(lo, o) < 2 * most) {
          lo = Math.min(lo, o); hi = Math.max(hi, o); if (whole) { const w = Math.max(0, Math.atan2(BOOTS.REACH, hypot(x - e.x, z - e.z)) - spare), l = lo, h = hi; lo = Math.max(Math.min(l, o - w), h - 2 * most); hi = Math.min(Math.max(h, o + w), l + 2 * most); }
        }
      }
      if (hi > most) right[i] = hi - most; else if (lo < -most) left[i] = -most - lo; else continue; late = true;
    }
    if (!late) return; calm(left, r, true); calm(right, r, true); for (let i = 0; i < k.n; i++) k.yaw[i] += right[i] - left[i];
  }
}
/** A goal they will talk about is told in one movement, from the boot to the net. Seconds on the screen: SETS before the strike the lens sets off, it goes with the ball while that is on its way, and RESTS after the line it stands still. DRIFT = the share of its rail on which it is never quite at rest.
 *  EASE = by how much it may close in half way there, and PUSH = how close it goes on ball and beaten man once it is in. Neither the clock nor the number of frames knows of it */
const LED = { SETS: 0.35, RESTS: 0.55, DRIFT: 0.25, EASE: 0.12, PUSH: 0.86 };
/** And it comes to the strike itself, on its feet and not by zooming: IN = the share of the way to the ball by which it leaves its rail for it. Seconds on the screen: BEFORE = so long it takes to get there, it arrives with the boot, HOLDS = it stays until everybody has seen it, AFTER = back on its rail, while the ball is on its way */
const DOLLY = { IN: 0.18, BEFORE: 1, HOLDS: 0.15, AFTER: 1.2 };
function lean(k: Take, m: Strike) { const h = k.clock[clamp(m.hit - k.from, 0, k.n - 1)], back = h + DOLLY.HOLDS; return k.clock.map((s) => DOLLY.IN * smooth(Math.max(0, h - DOLLY.BEFORE), h, s) * (1 - smooth(back, back + DOLLY.AFTER, s))); }
function ride(k: Take, m: Strike) {
  const c = k.clock, at = (f: number) => c[clamp(f - k.from, 0, k.n - 1)], a = Math.max(0, at(m.hit) - LED.SETS), b = Math.min(k.secs, at(m.line) + LED.RESTS); return Float32Array.from(c, (s) => lerp(smooth(a, b, s), smooth(0, k.secs, s), LED.DRIFT));
}
/** The man it beat, as far as the tape can tell: it only knows where he stood. at = the frame in which the ball goes past him, for one who has come out that is long before the line, from = from here on he belongs into the picture beside it.
 *  x, z = metres from the middle of him to his gloves at full stretch, dive = 0 on his feet .. 1 flat in the air, runs = 0 he faces the ball .. 1 he has turned round and runs home after it, along x, z, lob = the same, and it goes over his gloves, lx, lz = which way his chest looks on that run, limbs = gloves, crown and boots in every frame since `first` */
interface Beaten { at: number; from: number; x: number; z: number; lx: number; lz: number; dive: number; runs: number; lob: number; first: number; limbs: P3[][] }
/** Frames: LASTS = his leap up to the ball, BEFORE = that early all of him is in the picture, COMES = so long the picture takes to go over to him, FALLS = until he is down again. ARMS = metres from the middle of him to his gloves, STRIDE = the same when he runs, LEGS = to his boots, as a share of that.
 *  OVER = under a lob he looks over his shoulder: so far to the side for every metre ahead */
const VAIN = { LASTS: 14, BEFORE: 8, COMES: 10, FALLS: 24, ARMS: 1.15, STRIDE: 0.5, LEGS: 0.8, OVER: 0.5 };
function beaten(T: Tape, m: Strike): Beaten {
  let at = m.line, least = Infinity; for (let f = m.hit + 1; f <= m.line; f++) { const b = T.ball(f), [x, z] = T.man(f, m.gk), d = hypot(b.x - x, b.z - z); if (d < least) { least = d; at = f; } }
  // where he threw himself: half a metre is enough for that, the rest is arms. A dive goes along his line: whoever gets nearer to his goal by a metre meanwhile runs after a chip, upright and with his hands down
  const [x0, z0] = T.man(at - VAIN.LASTS, m.gk), [x1, z1] = T.man(at, m.gk), jump = hypot(x1 - x0, z1 - z0), runs = smooth(0.6, 1, m.s * (x1 - x0)), dive = Math.min(1, jump * 2) * (1 - runs), long = lerp(dive * VAIN.ARMS, VAIN.STRIDE, runs) / (jump || 1), x = (x1 - x0) * long, z = (z1 - z0) * long;
  const from = Math.min(m.line - 12, at - VAIN.BEFORE), first = from - VAIN.COMES, high = lerp(least < 2.2 ? clamp(T.ball(at).y, 0.2, 2.5) : 1.2 /* nowhere near it: his hands stay down */, 1.2, runs), limbs: P3[][] = [];
  for (let f = first; f <= Math.max(first, Math.min(T.total - 1, m.line + 42)); f++) {
    const [px, pz] = T.man(f, m.gk), u = smooth(at - VAIN.LASTS, at - 2, f), y = lerp(high, lerp(1.2, 0.2, dive), smooth(at + 4, at + 4 + VAIN.FALLS, f));
    limbs.push([{ x: px + x * u, y: lerp(1.2, y, u), z: pz + z * u }, { x: px + x * 0.6 * u, y: lerp(1.85, 0.25 + y * 0.75, dive * u), z: pz + z * 0.6 * u }, { x: px - x * VAIN.LEGS * u, y: 0.05, z: pz - z * VAIN.LEGS * u }]);
  }
  // his boots run home, but head and chest turn to a lob, over the shoulder it goes past: all of that from half a metre beside him on, nothing if it is right above him
  const b = T.ball(at), l = hypot(x, z) || 1, ux = x / l, uz = z / l, lob = runs * smooth(2, 2.5, b.y), by = VAIN.OVER * lob * clamp(2 * ((b.z - z1) * ux - (b.x - x1) * uz), -1, 1), k = hypot(1, by);
  return { at, from, x, z, lx: (ux - uz * by) / k, lz: (uz + ux * by) / k, dive, runs, lob, first, limbs };
}
const limbsOf = (g: Beaten, f: number) => g.limbs[clamp(f - g.first, 0, g.limbs.length - 1)];
/** So far the lens opens for him and no further, half the height of the picture one metre away: about as far as for the man who strikes it, so nothing gets smaller. A narrow window needs more to get two into it. If he is too far from the ball for that, the picture belongs to the ball */
const opens = (aspect: number) => Math.min(0.42, 0.18 * Math.max(1, 1.6 / aspect));
/** Between the man who has struck it and the goal the ball would be alone in the picture: the lens would close on it and open again, and nobody knew where it is going. So the picture goes over from the one to the other: as wide as both of them need, and the look leaves him behind and is with goal and keeper before the ball is there */
function carry(k: Take, T: Tape, m: Strike, g: Beaten) {
  const i0 = m.hit + 5 - k.from, i1 = g.from + 1 - k.from; if (i0 >= 0 && i1 - i0 > 2) {
    const ball = (i: number) => { const e = k.eye(i), q = T.ball(k.from + i); return [Math.atan2(q.x - e.x, q.z - e.z), Math.atan2(q.y - e.y, hypot(q.x - e.x, q.z - e.z))]; }, beside = (i: number) => { const [y, p] = ball(i); return [wrapPi(k.yaw[i] - y), k.pitch[i] - p]; }, [y0, p0] = beside(i0), [y1, p1] = beside(i1), t0 = k.tan[i0], t1 = k.tan[i1];
    for (let i = i0 + 1; i < i1; i++) { const u = smooth(i0, i1, i), [y, p] = ball(i); k.yaw[i] = k.yaw[i - 1] + wrapPi(y + lerp(y0, y1, u) - k.yaw[i - 1]); k.pitch[i] = p + lerp(p0, p1, u); k.tan[i] = Math.max(k.tan[i], lerp(t0, t1, u) * (1 - 4 * LED.EASE * u * (1 - u))); }
  }
  const s = k.clock[clamp(m.line - k.from, 0, k.n - 1)]; for (let i = 0; i < k.n; i++) k.tan[i] = Math.max(LONG, k.tan[i] * lerp(1, LED.PUSH, smooth(s, s + LED.RESTS, k.clock[i])));
}
/** Where the lens is in every frame, and for how long: lead and tail in frames, at least lo and at most hi seconds long. led = in one movement with the ball. It looks nowhere yet, that is up to film(). But whoever stands in its way, how near it comes and what of the keeper is behind his own knees can be asked already, and laying a track costs next to nothing */
function track(T: Tape, m: Strike, [angle, a, b]: Spot, lead: number, tail: number, lo: number, hi: number, led: boolean): Take {
  const from = Math.max(T.first, m.hit - lead); let to = Math.min(T.total - 1, m.line + tail); for (let f = m.line + 8; f < to; f++) if (barred(b, T.ball(f), m.s)) to = f - 1;      // it rolls behind the post: enough
  const n = Math.max(8, to - from + 1), k = new Take(angle, from, n, a, b), fly = clamp((m.line - m.hit) / 66, 0.75, 1.8), near = (d: number, w: number, s: number) => 1 - smooth(w, w + s, Math.abs(d)); k.over = Math.min(n - 1, T.over(m) - from);
  // the run-up as it happened, all but standing still at the strike, held back once more on the line
  for (let i = 1; i < n; i++) { const f = from + i - 0.5, r = lerp(f < m.hit ? 1 : fly, 0.3, near(f - m.hit + 1, 5, 14)); k.clock[i] = k.clock[i - 1] + 1 / (60 * lerp(r, Math.min(r, 0.42), near(f - m.line - 2, 6, 12))); }
  const pace = clamp(clamp(k.secs, lo, hi) / k.secs, 0.6, 1.6); for (let i = 0; i < n; i++) k.clock[i] *= pace; if (led) { k.ride = ride(k, m); k.lean = lean(k, m); k.to = T.ball(m.hit); } return k;
}
/** shoots the strike from a track that has been laid: where the lens looks in every frame, and how far it opens. whole = an upright window holds the man who strikes it with his boots and not only the middle of him */
function film(T: Tape, m: Strike, g: Beaten, k: Take, aspect: number, whole = false) {
  // what has to be in the picture: the striker from head to foot with the ball, also when he meets it over his head, then the ball and where it is going, at the end the goal and all of the man it beat, from his gloves to his boots
  const { from, n } = k, led = !!k.ride, eyes: P3[] = [], tall = Math.max(2.1, T.ball(m.hit).y + 0.35), most = opens(aspect), side = Math.atan(0.4 * aspect), span = 2 * Math.atan(0.8 * aspect * most), rise = 2 * Math.atan(0.72 * most), /** how much he belongs to it, frame by frame, 0..1 */ his = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const f = from + i, e = (eyes[i] = k.eye(i)), q = T.ball(f), to = Math.atan2(q.x - e.x, q.z - e.z), yaw = (p: P3) => wrapPi(Math.atan2(p.x - e.x, p.z - e.z) - to), pitch = (p: P3) => Math.atan2(p.y - e.y, hypot(p.x - e.x, p.z - e.z)), high = pitch(q), pts: P3[] = []; /* from the ball on: to the left and right, down and up */ let l = 0, r = 0, d = high, u = high;
    if (f < m.hit + 6) { const [x, z] = T.man(f, m.who); pts.push({ x, y: 0, z }, { x, y: tall, z }); } if (f > m.hit) pts.push(T.ball(f + 4)); if (f > m.line - 12) pts.push({ x: m.s * F.HX, y: 1.3, z: q.z * 0.4 });
    for (const p of pts) { const y = yaw(p), h = pitch(p); l = Math.min(l, y); r = Math.max(r, y); d = Math.min(d, h); u = Math.max(u, h); }
    const body = limbsOf(g, f), c = (his[i] = f > g.first ? smooth(g.first, g.from, f) * (1 - smooth(span, 1.4 * span, Math.abs(yaw(body[1])))) : 0); if (c) for (const p of body) { const y = c * clamp(yaw(p), -span, span), h = high + c * clamp(pitch(p) - high, -rise, rise); l = Math.min(l, y); r = Math.max(r, y); d = Math.min(d, h); u = Math.max(u, h); }
    const y = to + clamp((l + r) / 2, -side, side);      // if they are too far apart for one picture, it belongs to the ball
    k.yaw[i] = i ? k.yaw[i - 1] + wrapPi(y - k.yaw[i - 1]) : y; k.pitch[i] = (d + u) / 2; k.far[i] = hypot(q.x - e.x, q.y - e.y, q.z - e.z); k.tan[i] = clamp(Math.max(Math.tan((u - d) / 2) / 0.72, Math.tan(Math.min(1.4, (r - l) / 2)) / (0.8 * aspect)), LONG, 0.5);
  }
  if (led) carry(k, T, m, g); calm(k.yaw, 8); calm(k.pitch, 8); calm(k.far, 8); if (aspect < 1) follow(k, T, m, aspect, whole);
  // a smooth hand cuts corners: open the lens where the ball or the striker would touch the edge (the black bars take 6 % at the top and at the bottom), and as far as he may ask for it also for the man it beat
  for (let i = 0; i < n; i++) {
    const f = from + i, e = eyes[i], q = [T.ball(f), T.ball(f + 1)], was = k.tan[i], see = lens(e, k.yaw[i], k.pitch[i], was, aspect), edge = (L: P3[], w: number, h: number) => { let o = 0; for (const v of L) { const [x, y, d] = see(v); o = Math.max(o, d > 0.5 ? Math.max(Math.abs(x) / w, Math.abs(y) / h) : 9); } return o; };
    let o = 0; if (struck(f, m)) { const [x, z] = T.man(f, m.who); q.push({ x, y: 0, z }, { x, y: tall - 0.05, z }); if (whole) o = edge(soles(e, x, z), BOOTS.SIDE, BOOTS.DOWN); } o = Math.max(o, edge(q, 0.88, 0.8)); if (o > 1) k.tan[i] = Math.min(WIDEST, was * o);
    if (his[i]) { const need = was * edge(limbsOf(g, f), 0.9, 0.82); k.tan[i] = Math.max(k.tan[i], his[i] * Math.min(most, need) * (1 - smooth(most, 1.5 * most, need))); }
  }
  // on its way to the strike it is already as wide as it has to be there: he grows because the lens comes nearer (DOLLY)
  if (led) { const ih = clamp(m.hit - from, 0, n - 1); for (let i = 0; i < ih; i++) k.tan[i] = Math.max(k.tan[i], k.tan[ih]); }
  calm(k.tan, 4, true);
}
/** how much of what is at q a man at x, z takes away from the lens, 0..1. The look down from the lens passes him at his legs, his trunk or his head, each as wide as it is, or goes over him; soft at the edge, because the tape only knows where he stood. sx, sz = where to and how far a keeper is stretched out in his dive, top = how high he is then */
function covers(e: P3, q: P3, x: number, z: number, sx = 0, sz = 0, top = 2.05) {
  const dx = q.x - e.x, dz = q.z - e.z, l = hypot(dx, dz) || 1, p = ((x - e.x) * dz - (z - e.z) * dx) / l, r = (sx * dz - sz * dx) / l, u = r ? clamp(-p / r, 0, 1) : 0, a = ((x + sx * u - e.x) * dx + (z + sz * u - e.z) * dz) / l; if (a < 0.3 || a > l - 0.15) return 0;
  const y = lerp(e.y, q.y, a / l), w = y > top ? 0 : y < 0.95 ? 0.24 : y < 1.62 ? 0.34 : 0.17; return w && 1 - smooth(w - 0.1, w + 0.12, Math.abs(p + r * u));
}
/** metres: whoever is nearer to the lens is left out of the picture (app.ts, 1.6), and a little more, because he moves on between two frames */
const GONE = 1.7;
/** does somebody at x, z vanish from frame i, although he belongs in it? What counts is the part of him that is closest to the middle of the picture, 0.35 m to each side */
function vanishes(k: Take, i: number, e: P3, aspect: number, x: number, z: number) {
  const dx = x - e.x, dz = z - e.z; if (hypot(dx, dz) > GONE) return false; const yaw = k.yaw[i], pitch = k.pitch[i], tan = k.tan[i], ahead = dx * Math.sin(yaw) + dz * Math.cos(yaw), [u, v, d] = sees(e, yaw, pitch, tan, aspect, { x, y: clamp(e.y + ahead * Math.tan(pitch), 0, 1.95), z });
  return d > 0 && Math.abs(u) < 1 + 0.35 / (Math.max(d, 0.2) * tan * aspect) && Math.abs(v) < 0.88;
}
/** What it costs an angle if it does not tell the two things a goal is shown again for. The strike: ALONG = ball and boot are one in the picture because it flies right at the lens or away from it, CROWD = a rival is in the same place, RARE = so much more both count for a rare one.
 *  The man it beat: GONE = he is not in the picture with the ball, SHORT = he flies along the look, and nobody sees how far he got, BACK = he is seen from behind, twice that if he runs back after a chip and shows it all the way, LOB = and so much more as long as his face is not seen at least from the side while it goes over him. AFTER = frames after the line until which he and the ball belong together */
const COST = { ALONG: 0.25, CROWD: 2, RARE: 1.4, GONE: 1.1, SHORT: 0.25, BACK: 0.4, LOB: 0.8, AFTER: 10 };
/** The duel for the ball. AT = frames from the contact and what each of them counts: most of all the contact itself, but also how it came to it. Up to CORE metres beside the look to the ball somebody is right in it, from CLEAR on he stands apart: a trunk is no wider than that (covers).
 *  SHUT = from here on the lens looks for other places as well (plan) */
const DUEL = { AT: [[-8, 0.15], [-4, 0.2], [0, 0.5], [3, 0.15]] as const, CORE: 0.25, CLEAR: 0.55, SHUT: 0.15 };
/** How much of the strike is lost in somebody else, 0..1. In front of them he hides boot and ball, close behind them nobody tells the legs apart: here both count the same, what he really hides judge() counts once more. Whoever goes up for a high ball is as high as it is */
function crowded(T: Tape, m: Strike, k: Take): number {
  let all = 0; for (const [n, w] of DUEL.AT) {
    const f = m.hit + n, b = T.ball(f), e = k.eye(f - k.from), dx = b.x - e.x, dz = b.z - e.z, l = hypot(dx, dz) || 1; let most = 0; for (let q = 0; q < MEN; q++) {
      if (q === m.who) continue; const [x, z] = T.man(f, q), a = ((x - e.x) * dx + (z - e.z) * dz) / l, off = Math.abs((x - e.x) * dz - (z - e.z) * dx) / l; if (a < 0.5 || off > DUEL.CLEAR) continue;
      if (a < l && lerp(e.y, b.y, a / l) > (hypot(x - b.x, z - b.z) < 1.6 ? Math.max(2.05, b.y + 0.3) : 2.05)) continue; most = Math.max(most, (1 - smooth(DUEL.CORE, DUEL.CLEAR, off)) * (1 - smooth(0.8, 2, a - l)));
    }
    all += w * most;
  }
  return all;
}
/** 0 = both are plain to see. The officials are not asked for here, judge() has an eye on them. filmed = false: only what the place itself leaves untold, whatever the lens does there. A picture never makes that less */
function missed(T: Tape, m: Strike, g: Beaten, k: Take, aspect: number, filmed = true): number {
  const H = T.ball(m.hit), N = T.ball(Math.min(m.hit + 6, m.line)), e0 = k.eye(m.hit - k.from), vx = N.x - H.x, vz = N.z - H.z, hx = H.x - e0.x, hz = H.z - e0.z, across = Math.abs(vx * hz - vz * hx) / (hypot(vx, vz) * hypot(hx, hz) || 1); let all = 0, seen = 0;
  // gloves, trunk and boots beside the ball, seconds on the screen
  if (filmed) for (let f = Math.max(g.from, k.from), end = Math.min(m.line + COST.AFTER, k.from + k.n - 2); f <= end; f += 2) {
    const i = f - k.from, see = lens(k.eye(i), k.yaw[i], k.pitch[i], k.tan[i], aspect), s = k.clock[Math.min(i + 2, k.n - 1)] - k.clock[i]; all += s; limbsOf(g, f).forEach((p, j) => { const [x, y, d] = see(p); if (d > 0.5 && Math.abs(x) < 0.95 && Math.abs(y) < 0.86) seen += s * (j < 2 ? 0.4 : 0.2); });
  }
  const e = k.eye(g.at - k.from), [x, z] = T.man(g.at, m.gk), dx = x - e.x, dz = z - e.z, l = hypot(dx, dz) || 1, broad = Math.abs(g.x * dz - g.z * dx) / (hypot(g.x, g.z) * l || 1), sx = x - H.x, sz = z - H.z, from = hypot(sx, sz) || 1;
  // he looks to where the ball comes from. Only one who runs home after it has turned round, and looks where he runs or after a lob
  const front = lerp((sx * dx + sz * dz) / (from * l), -(g.lx * dx + g.lz * dz) / l, g.runs);
  return (m.art ? COST.RARE : 1) * (COST.ALONG * (1 - smooth(0.15, 0.5, across)) + COST.CROWD * crowded(T, m, k)) + (all ? COST.GONE * (1 - seen / all) : 0) + COST.SHORT * Math.min(1, Math.abs(g.z)) * (1 - smooth(0.2, 0.55, broad)) + COST.BACK * (1 + g.runs) * (1 - smooth(-0.4, 0.15, front)) + COST.LOB * g.lob * (1 - smooth(0, 0.6, front));
}
/** The moment a goal is shown again for, from FROM frames before the line until TO after it. By the second a back in front of it is cheap, for it is short: a lens that got rid of the referee went behind a player for it, and in a narrow window, where the places differ by more, it stayed there. So whatever is lost of this moment costs an angle once more, whoever it is that hides it, and more than all the rest it has to offer together.
 *  BALL = the ball is behind somebody, MAN = so is the man it beat, both in full from the share MOST of that moment on, LAW = an official stands before the ball or that man or fills the picture, if only once: else the lens would flee from a player to him. FILLS = shares of the picture from where that begins and where it counts in full.
 *  WORTH = an angle that would be better than the best one by so much, if only nobody stood before its ball: the lens looks for a gap beside it. SHUT = from this share on it looks for other places as well (plan) */
const LINE = { FROM: 3, TO: 9, BALL: 5.5, MAN: 0.5, LAW: 9, MOST: 0.2, FILLS: [0.07, 0.15], WORTH: 0.15, SHUT: 0.05 } as const;
/** A picture without the ball, one through post or net, a striker who is cut off, an official who suddenly is no more: whatever else an angle has to offer, with one of these it is taken only if all the others have one too */
const FLAW = 15;
/** How much of that moment is lost, 0..1 of its seconds on the screen: the ball behind anybody but the man it beat, who is what the picture is about, and that man behind anybody else. Every frame of it is asked: a ball that flies across the picture is behind a back for one or two of them */
function veiled(T: Tape, m: Strike, g: Beaten, k: Take, men: number): [ball: number, man: number] {
  let all = 0, ball = 0, man = 0; for (let f = Math.max(k.from, m.line - LINE.FROM), last = k.n - 1, end = Math.min(m.line + LINE.TO, k.from + last); f <= end; f++) {
    const i = f - k.from, e = k.eye(i), b = T.ball(f), [kx, kz] = T.man(f, m.gk), trunk = { x: kx, y: 0.9, z: kz }, gloves = limbsOf(g, f)[0], s = k.clock[Math.min(i + 1, last)] - k.clock[Math.max(i - 1, 0)]; let c = 0, h = 0;
    for (let q = 0, n = Math.min(men, T.men(f)); q < n; q++) { if (q === m.gk) continue; const [x, z] = T.man(f, q); c = Math.max(c, covers(e, b, x, z)); h = Math.max(h, covers(e, trunk, x, z), covers(e, gloves, x, z)); }
    all += s; ball += s * c; man += s * h;
  }
  return all ? [ball / all, man / all] : [0, 0];
}
/** from joint to joint, and how thick he is there, metres (everybody is a tenth larger than life, gait.ts) */
type Limb = readonly [a: P3, b: P3, thick: number];
/** something round that has to be seen: where it is, metres from its middle to its edge, and what can be in front of it: his own limbs, and whoever stands there */
type Round = readonly [at: P3, r: number, by: readonly Limb[]];
/** One frame of a keeper in the air: his head, the glove that is further out and the ball, where his chest is, `long` = one metre from his hips towards that glove, and which way chest and face look */
interface Aloft { f: number; head: Round; glove: Round; ball: Round; chest: P3; long: P3; front: P3; face: P3 }
/** His flight is what makes such a goal. From behind his boots it is a knee and a sole with a hip on top: no face, and no glove that the ball goes past. And a shoulder or an arm takes his face away just as well as a knee.
 *  EACH = every so many frames he is looked at, from EARLY frames before the line on. He flies when his head is no higher above his hips than the share LEAN of the way between them and a glove is REACH metres beside them, and LATE frames after the line at most, or it had nothing to do with this ball. LYING = metres: with his hips that low at the strike he was down already.
 *  HEAD, GLOVE, BALL = what it counts if that is not behind himself, and head and glove not behind anybody else either, LENGTH = if his whole length is seen and not along it; all of them are 1. SHUT = with more than that lost the lens looks for another place, which has to save GAIN of it at least: most of a face is enough for that, and nothing else has to be wrong. AGAIN = the same for a second look, it is there to show what the first one could not: half a face. COST = what the whole flight lost costs an angle: a hidden face more than the side of the pitch the lens likes better (judge).
 *  But face, glove and length do not make up for each other. MOST = with more than that share of one of them lost nobody reads the flight, however well the other two are seen: GRAVE = what that costs an angle on top, more than the better side of the pitch, another kind of angle than last time and a larger ball are worth together (judge). No place is taken that loses one of them for another, and a second look that is like that looks for another place in any case.
 *  GONE = with that much of one of them lost a first look looks for another place as well, however little that is of everything together: somebody who flies straight at the lens has a face and two gloves, and no flight.
 *  LEAST = one that saves so much is enough for such a second look, and for a first one if none of the three is lost there any more.
 *  STEPS, UPS = radians round him and metres up: so far the lens that has been found is moved to see him better from nearly the same place. A short step is often enough to look past an arm, and from higher up his head is above his own legs.
 *  The goal itself must not pay for it. SIZE = the ball on the line stays so large at least, as a share of what it was, or has ROWS in a full HD picture, that is plain to see: a man who is foreshortened needs less room than one who is seen from hand to foot, so the worst look at him has the largest ball, LEGS = metres: nobody stands nearer than that beside the look to the ball at the strike, unless somebody did before, JOLT = rad/s on the screen: by no more than that the turning of the lens changes from one picture to the next, WAY = seconds: by no more than that the ball is longer behind somebody while it flies */
const FLIGHT = { EACH: 3, EARLY: 12, LEAN: 0.7, REACH: 0.7, LATE: 3, LYING: 0.35, HEAD: 0.4, GLOVE: 0.25, LENGTH: 0.2, BALL: 0.15, SHUT: 0.28, AGAIN: 0.2, GAIN: 0.16, COST: 2.2, MOST: 0.45, GRAVE: 0.9, GONE: 0.8, LEAST: 0.1, STEPS: [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45, 0.6, -0.6, 0.9, -0.9], UPS: [0, 1.1, 2], SIZE: 0.8, ROWS: 48, LEGS: 0.6, JOLT: 0.14, WAY: 0.2 };
/** Anybody else in front of his face takes it away just as well. The tape only knows where they stood, so each of them is upright: metres above the grass from LOW to HIGH, his knees and his chin, and WIDE = from the middle of him to his side, without his arms. NEAR = metres from the keeper: nobody further away is asked */
const UPRIGHT = { LOW: 0.5, HIGH: 1.75, WIDE: 0.18, NEAR: 20 };
/** the point k times as far from a as b is */
const beyond = (a: P3, b: P3, k: number): P3 => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) });
/** what the tape has of a keeper in one frame: his joints in the order of JOINTS, and last which way his face looks */
const points = (J: Float32Array) => Array.from({ length: POSE / 3 }, (_, i): P3 => ({ x: J[i * 3], y: J[i * 3 + 1], z: J[i * 3 + 2] }));
/** The flight of the man it beat, as he was drawn, from the moment he lies in the air until he and the ball have nothing more to do with each other. Empty = he has stood there, he came too late, or nobody has drawn him */
export function flight(T: Tape, m: Pick<Strike, 'hit' | 'line' | 'gk'>): Aloft[] {
  const L: Aloft[] = []; for (let f = m.hit, end = Math.min(m.line + COST.AFTER, T.total - 1); f <= end; f += FLIGHT.EACH) {
    const J = T.pose(f, m.gk); if (!J) return []; const [hips, chest, neck, head, armL, foreL, handL, armR, foreR, handR, thighL, shinL, footL, thighR, shinR, footR, toeL, toeR, face] = points(J), far = (p: P3) => hypot(p.x - hips.x, p.y - hips.y, p.z - hips.z);
    // the middle of his gloves is beyond the joint, as far as the model has it
    const palms = [beyond(foreL, handL, 1.3), beyond(foreR, handR, 1.3)], out = far(palms[0]) > far(palms[1]) ? 0 : 1, glove = palms[out], l = far(glove) || 1, flat = far(head) > 0.3 && head.y - hips.y < FLIGHT.LEAN * far(head) && hypot(glove.x - hips.x, glove.z - hips.z) > FLIGHT.REACH;
    if (f === m.hit && flat && hips.y < FLIGHT.LYING) return []; if (f < m.line - FLIGHT.EARLY || (!L.length && (!flat || f > m.line + FLIGHT.LATE))) continue;
    const ax = armL.x - armR.x, ay = armL.y - armR.y, az = armL.z - armR.z, ux = neck.x - hips.x, uy = neck.y - hips.y, uz = neck.z - hips.z, fx = ay * uz - az * uy, fy = az * ux - ax * uz, fz = ax * uy - ay * ux, w = hypot(fx, fy, fz) || 1;
    // trunk and legs down to the soles, his head, and both arms
    const body: Limb[] = [[hips, chest, 0.16], [chest, neck, 0.13], [thighL, shinL, 0.095], [shinL, footL, 0.062], [footL, beyond(footL, toeL, 1.3), 0.045], [thighR, shinR, 0.095], [shinR, footR, 0.062], [footR, beyond(footR, toeR, 1.3), 0.045]], crown: Limb = [neck, head, 0.125], arms: Limb[] = [[armL, foreL, 0.055], [foreL, palms[0], 0.05], [armR, foreR, 0.055], [foreR, palms[1], 0.05]];
    const others: Limb[] = []; for (let i = 0, n = Math.min(MEN, T.men(f)); i < n; i++) { const [x, z] = T.man(f, i); if (i !== m.gk && hypot(x - hips.x, z - hips.z) < UPRIGHT.NEAR) others.push([{ x, y: UPRIGHT.LOW, z }, { x, y: UPRIGHT.HIGH, z }, UPRIGHT.WIDE]); }
    L.push({ f, head: [head, 0.09, [...body, ...arms, ...others]], glove: [glove, 0.08, [...body, crown, ...arms.filter((_, i) => i !== out * 2 + 1), ...others]], ball: [T.ball(f), F.BALL, [...body, crown, ...arms]], chest, long: { x: (glove.x - hips.x) / l, y: (glove.y - hips.y) / l, z: (glove.z - hips.z) / l }, front: { x: fx / w, y: fy / w, z: fz / w }, face });
  }
  return L;
}
/** The man it beat with glove, crown and boot where they were drawn, and not where his feet say they should be (beaten) */
function drawn(T: Tape, m: Strike, g: Beaten): Beaten {
  return { ...g, limbs: g.limbs.map((guess, i) => {
    const J = T.pose(g.first + i, m.gk); if (!J || !J[1] /* in this frame nobody has drawn him */) return guess; const [hips, , , head, , foreL, handL, , foreR, handR, , , footL, , , footR] = points(J), far = (p: P3) => hypot(p.x - hips.x, p.y - hips.y, p.z - hips.z), out = (p: P3, q: P3) => (far(p) > far(q) ? p : q);
    return [out(beyond(foreL, handL, 1.3), beyond(foreR, handR, 1.3)), head, out(footL, footR)];
  }) };
}
/** metres between the straight look from e to p and the nearest point of a limb. Infinity = that is not by `before` metres nearer to the lens than p itself, so it is in nobody's way */
function misses(e: P3, p: P3, [a, b]: Limb, before = 0.12): number {
  const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z, ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, wx = e.x - a.x, wy = e.y - a.y, wz = e.z - a.z, A = dx * dx + dy * dy + dz * dz, B = dx * ux + dy * uy + dz * uz, C = ux * ux + uy * uy + uz * uz || 1e-9, D = dx * wx + dy * wy + dz * wz, E = ux * wx + uy * wy + uz * wz, n = A * C - B * B;
  let s = n > 1e-9 ? clamp((B * E - C * D) / n, 0, 1) : 0, t = (B * s + E) / C; if (t < 0 || t > 1) { t = clamp(t, 0, 1); s = clamp((B * t - D) / A, 0, 1); }
  if ((1 - s) * Math.sqrt(A) < before) return Infinity; const x = wx + dx * s - ux * t, y = wy + dy * s - uy * t, z = wz + dz * s - uz * t; return Math.sqrt(x * x + y * y + z * z);
}
/** the middle of something round and eight points on its edge */
const RIM = [[0, 0], ...Array.from({ length: 8 }, (_, i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)])];
/** How much of it is behind something, 0..1. Two arms to both sides of a face or a shoulder below it each take their part of it, so it is asked point by point, but only for what comes near it: an arm right beside the middle of a face may still be before its edge */
function hides(e: P3, [p, r, by]: Round): number {
  const L = by.filter((l) => misses(e, p, l, 0) < l[2] + r); if (!L.length) return 0;
  const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z, w = hypot(dx, dz) || 1, d = hypot(dx, dy, dz) || 1, ux = dz / w, uz = -dx / w /* to the side of the look */, vx = (-dx * dy) / (w * d), vy = w / d, vz = (-dz * dy) / (w * d) /* and up across it */;
  let n = 0; for (const [a, b] of RIM) { const q = { x: p.x + r * (ux * a + vx * b), y: p.y + r * vy * b, z: p.z + r * (uz * a + vz * b) }; if (L.some((l) => misses(e, q, l) < l[2])) n++; } return n / RIM.length;
}
/** What is lost of his flight, 0..1. all = everything together, as it counts (FLIGHT), worst = of his face, the glove that is further out and his length the one of which the least is left to see */
export interface Lost { all: number; worst: number }
/** what a lens at e loses in this frame, 0..1: everything together, and then face, glove and length alone. out = is this point beside the picture? */
function loses(e: P3, { head, glove, ball, chest, long, front, face }: Aloft, out?: (p: P3) => boolean): [all: number, face: number, glove: number, long: number] {
  const x = e.x - chest.x, y = e.y - chest.y, z = e.z - chest.z, d = hypot(x, y, z) || 1, broad = hypot(long.y * z - long.z * y, long.z * x - long.x * z, long.x * y - long.y * x) / d, faces = Math.max(front.x * x + front.y * y + front.z * z, face.x * x + face.y * y + face.z * z) / d, h = out?.(head[0]) ? 1 : hides(e, head), g = out?.(glove[0]) ? 1 : hides(e, glove);
  return [1 - FLIGHT.HEAD * (1 - h) * lerp(0.4, 1, smooth(-0.5, 0.2, faces)) /* from behind it is only hair */ - FLIGHT.GLOVE * (1 - g) - FLIGHT.LENGTH * smooth(0.35, 0.75, broad) - FLIGHT.BALL * (1 - hides(e, ball)), h, g, 1 - broad];
}
/** The same for all of his flight. at = where the lens is in such a frame, how long that is on the screen, and what is beside the picture there. null = that frame is not shown */
function lose(L: readonly Aloft[], at: (w: Aloft) => [e: P3, s: number, out?: (p: P3) => boolean] | null): Lost {
  let time = 0, all = 0, head = 0, glove = 0, long = 0; for (const w of L) { const q = at(w); if (!q) continue; const s = q[1], [a, h, g, l] = loses(q[0], w, q[2]); time += s; all += s * a; head += s * h; glove += s * g; long += s * l; }
  return time ? { all: all / time, worst: Math.max(head, glove, long) / time } : { all: 0, worst: 0 };
}
/** How much of his flight is lost from this lens because he himself or somebody else is in the way, by its seconds on the screen, and with the window it is shown in also because his head or that glove is not in the picture. Nothing is lost if he does not fly */
export function shrouded(L: readonly Aloft[], k: Take, aspect = 0): Lost {
  return lose(L, ({ f }) => {
    const i = f - k.from; if (i < 0 || i >= k.n) return null; const e = k.eye(i), s = k.clock[Math.min(i + FLIGHT.EACH, k.n - 1)] - k.clock[i]; if (!aspect) return [e, s];
    const see = lens(e, k.yaw[i], k.pitch[i], k.tan[i], aspect); return [e, s, (p) => { const [x, y, d] = see(p); return d < 0.5 || Math.abs(x) > 0.96 || Math.abs(y) > 0.86; }];
  });
}
/** Metres from the look to the ball to the nearest of the others who stand before it, right around the strike. The tape only knows where he stood, and a leg that goes for this ball reaches further than the trunk it belongs to. eye = where the lens is in frame f */
function clearance(T: Tape, m: Strike, eye: (f: number) => P3): number {
  let least = Infinity; for (let f = m.hit - 3; f <= m.hit + 3; f++) {
    const b = T.ball(f), e = eye(f), dx = b.x - e.x, dz = b.z - e.z, l = hypot(dx, dz) || 1; for (let q = 0; q < MEN; q++) {
      if (q === m.who) continue; const [x, z] = T.man(f, q), a = ((x - e.x) * dx + (z - e.z) * dz) / l; if (a < 0.5 || a > l + 0.3 || lerp(e.y, b.y, a / l) > (hypot(x - b.x, z - b.z) < 1.6 ? Math.max(2.05, b.y + 0.3) : 2.05)) continue; least = Math.min(least, Math.abs((x - e.x) * dz - (z - e.z) * dx) / l);
    }
  }
  return least;
}
/** does the turning of this lens change by more than `most` from one picture on the screen to the next? rad/s */
function jolts(k: Take, most: number): boolean {
  let yaw = 0, pitch = 0, was = 0; for (let n = 0; n / 60 < k.secs; n++) {
    const u = k.frame(n / 60), i = Math.min(Math.floor(u), k.n - 2), y = lerp(k.yaw[i], k.yaw[i + 1], u - i), p = lerp(k.pitch[i], k.pitch[i + 1], u - i), v = 60 * hypot((y - yaw) * Math.cos(p), p - pitch); if (n > 1 && Math.abs(v - was) > most) return true; yaw = y; pitch = p; was = v;
  }
  return false;
}
/** by how much the picture is too narrow for his boots in every frame, as a share of it. 0 = there is room, or it is not the strike */
function tight(T: Tape, m: Strike, k: Take, aspect: number): Float32Array {
  const L = new Float32Array(k.n); for (let i = 0; i < k.n; i++) {
    const f = k.from + i; if (!struck(f, m)) continue; const e = k.eye(i), [x, z] = T.man(f, m.who), see = lens(e, k.yaw[i], k.pitch[i], k.tan[i], aspect);
    L[i] = Math.max(0, ...soles(e, x, z).map((p) => { const [u, v, d] = see(p); return d > 0.5 ? Math.max(Math.abs(u) / BOOTS.SIDE, Math.abs(v) / BOOTS.DOWN) - 1 : 9; }));
  }
  return L;
}
/** The same look with room for his boots. film() keeps a man in the picture who stands upright: from close behind him the boot that swings back towards the lens is below it. So it opens a little at the strike, and only there; one that comes to the strike on its feet (DOLLY) is as wide on its way, or it would be a zoom.
 *  It is a copy: what has been filmed from this place stays as it is */
function roomy(T: Tape, m: Strike, k: Take, aspect: number): Take {
  const more = tight(T, m, k, aspect).map((v) => Math.min(v, BOOTS.MORE)), most = Math.max(...more); if (!most) return k; if (k.ride) more.fill(most, 0, Math.max(0, m.hit - k.from)); calm(more, 4, true);
  return Object.assign(new Take(k.angle, k.from, k.n, k.a, k.b), k, { tan: k.tan.map((t, i) => Math.max(t, Math.min(WIDEST, t * (1 + more[i])))) });
}
/** what it costs an angle to look down on a goal, y = metres above the grass at the strike: down there is where it is exciting */
const lofty = (y: number) => smooth(2.2, 4.6, y) * 0.8 + smooth(3.4, 4.8, y) * 0.25;
/** What an angle has to offer as long as nobody gets in its way, and what it leaves untold (missed). From here on judge() only takes away.
 *  filmed = false: nobody has looked through this lens yet, so he is as large as he should be, the ball as large as anybody could want it and the keeper in the picture all the time. No picture from this place is ever worth more than that */
function offers(T: Tape, m: Strike, g: Beaten, k: Take, aspect: number, last: string, filmed = true): [most: number, untold: number] {
  const ih = m.hit - k.from, H = T.ball(m.hit), e0 = k.eye(ih), [wx, wz] = T.man(m.hit, m.who), D = hypot(wx - e0.x, wz - e0.z), tall = filmed ? 1.05 / (k.tan[clamp(ih, 0, k.n - 1)] * D) : 0.7, gx = m.s * F.HX, dist = hypot(gx - H.x, H.z), front = ((gx - H.x) * (e0.x - H.x) - H.z * (e0.z - H.z)) / (dist * hypot(e0.x - H.x, e0.z - H.z) || 1);
  const il = clamp(m.line - k.from, 0, k.n - 1), size = filmed ? (1080 * F.BALL) / (k.tan[il] * k.far[il]) : 99; // the ball on the line, in rows of a full HD picture
  const untold = missed(T, m, g, k, aspect, filmed), most = -untold + smooth(0.2, 0.5, tall) - smooth(0.95, 1.2, tall) * 2 + smooth(36, 62, size) * 0.2 + (front + 1) * 0.12 + (k.angle === 'behind' ? 0.05 + 0.4 * smooth(16, 27, dist) : k.angle === 'side' ? (e0.z > H.z ? 0.3 : 0.1) : 0.12) - (k.angle === last ? 0.25 : 0) - lofty(e0.y);
  return [most, untold];
}
/** how good an angle is: is he large enough and nobody in the way, how large is the ball when it goes in, does it stay in the picture, is it seen all the way and going in through the open side of the goal, can the eye follow, and is it told how he struck it and what the keeper did about it (missed).
 *  least = what the best one so far has got, floor = what it has to be worth without what it leaves untold and what is lost on the line (LINE): these decide between two places, no goal goes without its second look for them. Whoever cannot beat that any more is out, -Infinity. men = who counts: everybody, or with MEN only the players */
function judge(T: Tape, m: Strike, g: Beaten, k: Take, aspect: number, last: string, least: number, men: number, floor: number) {
  const ih = m.hit - k.from, [wx, wz] = T.man(m.hit, m.who), [most, untold] = offers(T, m, g, k, aspect, last), need = Math.max(least, floor - untold);
  if (most < need) return -Infinity; const { x: sx, z: sz, dive } = g; // stretched out the beaten man hides more than on his feet
  let out = 0, turn = 0, close = 9, bar = 0, block = 0, blind = 0, crew = 0; for (let i = 0; i < k.n; i++) {
    const f = k.from + i, e = k.eye(i), b = T.ball(f), see = lens(e, k.yaw[i], k.pitch[i], k.tan[i], aspect), lost = (q: P3, h: number) => { const [x, y, d] = see(q); return d < 0.5 || Math.abs(x) > 0.95 || Math.abs(y) > h; }; if (lost(b, 0.85)) out++; if (barred(e, b, m.s)) bar += 3;
    // so close that no lens is wide enough for the striker and the ball that leaves him: like one look through the post, that is worse than any place in the open
    if (struck(f, m)) { const [x, z] = T.man(f, m.who); if (lost({ x, y: 0, z }, 0.88) || lost({ x, y: 2, z }, 0.88)) bar += 3; }
    // an official who is there and then is not: just as bad
    for (let q = MEN, n = Math.min(men, T.men(f)); q < n; q++) { const [x, z] = T.man(f, q); if (vanishes(k, i, e, aspect, x, z)) bar += 3; }
  }
  const flaw = out + bar && FLAW + out + bar; for (let i = 0; i < k.n; i += 2) {
    if (most - flaw - blind < need) return -Infinity; const f = k.from + i, e = k.eye(i), b = T.ball(f); if (i + 1 < k.n) turn = Math.max(turn, Math.abs(k.yaw[i + 1] - k.yaw[i]) / (k.clock[i + 1] - k.clock[i]));
    // seconds on the screen in which the ball is behind somebody, whoever it is, the striker himself as well: its way, and most of all the two moments it is shown again for, the strike and the line. The same for the man it beat, and for backs that fill the picture
    const s = k.clock[Math.min(i + 2, k.n - 1)] - k.clock[i], over = f > m.line + 9, w = over || f < m.hit - 5 ? 0 : f > m.hit + 3 && f <= m.line - 4 ? 1.6 : 2.6, end = !over && f > g.from - 2, [kx, kz] = T.man(f, m.gk), G = { x: kx, y: 0.9, z: kz }, gloves = limbsOf(g, f)[0], hit = Math.abs(i - ih) < 13, l = hypot(wx - e.x, wz - e.z), lb = hypot(b.x - e.x, b.z - e.z), lk = end ? hypot(kx - e.x, kz - e.z) : 0, tan = k.tan[i], see = lens(e, k.yaw[i], k.pitch[i], tan, aspect), /* how much of the ball, of the man it beat and of the picture is behind somebody, and behind an official */ all = [0, 0, 0], law = [0, 0, 0], toll = ([c, g, back]: number[]) => w * Math.min(1, c) + 0.5 * Math.min(1, g) + 6 * Math.max(0, back - 0.07); if (w) all[0] = end ? covers(e, b, kx, kz, sx, sz, lerp(2.05, Math.min(2.6, b.y + 0.35), dive)) : covers(e, b, kx, kz);
    for (let q = 0, n = Math.min(men, T.men(f)); q < n; q++) {
      // once the ball is in, the players in front of the lens are part of the joy. An official never is: he counts until the last frame, and three times as much
      const [x, z] = T.man(f, q), ax = x - e.x, az = z - e.z, d = hypot(ax, az), his = q >= MEN, hide = (what: number, part: number) => { all[what] += part; if (his) law[what] += part; }; if (e.y < 2.5) close = Math.min(close, d); if ((over && !his) || q === m.gk) continue; if (w && d < lb) hide(0, covers(e, b, x, z)); if (d < lk) hide(1, Math.max(covers(e, G, x, z), covers(e, gloves, x, z))); if (q === m.who) continue;
      if (hit) { const along = (ax * (wx - e.x) + az * (wz - e.z)) / l, off = Math.abs(ax * (wz - e.z) - az * (wx - e.x)) / l; if (along > 0.5 && along < l - 0.6 && off < 0.55) block++; }
      if (d < lb - 0.6) { const [u, v, D] = see({ x, y: 1, z }), W = 0.3 / (D * tan * aspect), H = 1 / (D * tan); if (D > 0.3) hide(2, Math.max(0, Math.min(1, u + W) - Math.max(-1, u - W)) * Math.max(0, Math.min(0.88, v + H) - Math.max(-0.88, v - H)) * 0.2); }
    }
    blind += s * (toll(all) + 2 * toll(law)); crew = Math.max(crew, smooth(LINE.FILLS[0], LINE.FILLS[1], law[2]), smooth(0.5, 1, Math.max(law[0], law[1])));
  }
  const sum = most - flaw - smooth(1.1, 2.3, turn) - clamp(turn - 2.2, 0, 2) - Math.min(1.2, block * 0.09) - blind - (close < 1.7 ? 1.5 : close < 2.6 ? 0.25 : 0); if (sum <= need) return -Infinity;
  // only whoever is still in the race is asked frame by frame what of the line itself is lost
  const [ball, man] = veiled(T, m, g, k, men), left = (k.fair = sum - LINE.MAN * smooth(0, LINE.MOST, man) - LINE.LAW * crew) - LINE.BALL * smooth(0, LINE.MOST, ball); k.veil = ball; return left > least ? left : -Infinity;
}
/** A net that has been hit hard throws the ball out again, and no angle ends in the middle of that. Frames after the line: from FIRST to LAST it counts, and it is shown for MORE after it has crossed the line again: the last of them are under the wipe already. SHORT = what it costs an angle whose own post ends it before */
const THROWN = { FIRST: 4, LAST: 48, MORE: 20, SHORT: 0.5 };
/** the frame in which it is back over the line, 0 = it has stayed in */
function thrown(T: Tape, m: Strike) { for (let f = m.line + THROWN.FIRST; f <= Math.min(T.total - 1, m.line + THROWN.LAST); f++) if (m.s * T.ball(f).x < F.HX) return f; return 0; }
/** the old rule of the cutting room: a lens less than 30 degrees from the one before, as the ball sees the two at the strike, is a jump in the same picture and not another view */
const APART = Math.PI / 6;
/** The gap beside somebody who stands before the ball on the line (plan). STEP, FAR = radians round that ball from one look to the next, and how far at most, HID = so much of the ball may be behind anybody, NEAR = metres: down among them nobody stands closer to the lens, UP = metres: and once more from that much higher.
 *  CLOSE = metres from the ball, HIGH = metres above the grass: the two places close to the goal, PUSH = from so much further away the lens comes there. RAIL = metres: no rail gets longer than that because of it */
const PAST_LENS = { STEP: 0.05, FAR: 1.4, HID: 0.05, NEAR: 1.9, UP: 1.6, CLOSE: 9, HIGH: [1.5, 4.6], PUSH: 1.12, RAIL: 9 };
/** The places that are there for a flight alone (facing). ROUND = so many directions around him, AWAY, UP = metres from him and above the grass. Close to him he is large, but the look has far to go from the strike to him, and further away the lens is calmer: which of them the goal allows is only known once it is filmed. So every direction has a place of its own in each of these rings, and in a ring the first ones are the best. MORE = one further on has to show so much more of him, NEAR = metres: no closer to the man who strikes it, PAN = radians: so far apart are strike and keeper at most, seen from there, or the lens would have to rush.
 *  PUSH = from so much further away it comes towards him while he flies */
const FACING = { ROUND: 24, AWAY: [[9], [12], [16], [20, 25]], UP: [1.35, 2.2, 2.9], MORE: 0.04, NEAR: 7, PAN: 1.25, PUSH: 1.18 };
/** A crane looks over their heads, but it stands as high as the list of places has it and not as high as this goal needs it. So a first look from up there comes down as far as it can (lowered in plan). The second look stays as high as it was found: it tells the same goal in a wider view.
 *  FROM = metres above the grass while the ball goes in: only a lens that is higher than that is asked, LEAST = where the way down would end, just below the top of a head, DOWN = shares of that way, the lowest place first: never more than half of it, or it would be another view of his flight.
 *  WORTH = so little it may lose by it, its height left out (lofty), SIZE = the ball on the line stays so large at least, as a share of what it was, FLOWN = and no more than that is lost of a flight that could not be read before either */
const CRANE = { FROM: 2.9, LEAST: 1.9, DOWN: [0.5, 0.35, 0.2], WORTH: 0.1, SIZE: 0.97, FLOWN: 0.04 };
/** A place for his flight. at = from there the lens looks at him while he flies, lost = what is lost of it from there, worked out when somebody asks for it */
interface Stand { spot: Spot; at: P3; lost?: Lost }
/** One of those around him. way = where it is as the ball sees it at the strike, free = metres from the look to the ball to the nearest man before it (clearance), when somebody asks for it */
interface Seat extends Stand { way: number; free?: number }
/** The strike once more. Every sensible place is tried on the tape and the best one is taken; a big goal is also seen from another side, if there is a good one. All of them stand on the pitch: never behind the net, never in it.
 *  A keeper whose flight nobody could make out from there is looked at from another one of them, or from in front of him, if the goal does not pay for it (FLIGHT).
 *  And a first look that was found high above them comes down as far as their heads allow (CRANE).
 *  In a big goal or a rare one the first look goes with the ball (LED). Every other goal, the second look and the moments of reel.ts are told as ever, or it would soon be nothing special */
export function plan(T: Tape, m: Strike, aspect: number, big: boolean, last = ''): Take[] {
  const H = T.ball(m.hit), G = T.ball(m.line), X = m.s * F.HX, dx = X + m.s - H.x, dz = G.z - H.z, l = hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, go = Math.min(4.5, l * 0.25), wide = Math.min(2.4, l * 0.07), spots: Spot[] = [], more: Spot[] = [];
  const put = (x: number, y: number, z: number): P3 => ({ x: m.s * Math.min(m.s * x, F.HX - 2.4), y, z: clamp(z, -34, 34) }), at = (al: number, sd: number, y: number) => put(H.x + ux * al - uz * sd, y, H.z + uz * al + ux * sd);
  // the lens over his shoulder starts behind everything that happens in the run-up and comes along
  let back = 0; for (const f of [60, 45, 30, 15]) { const b = T.ball(m.hit - f), [x, z] = T.man(m.hit - f, m.who); back = Math.min(back, (b.x - H.x) * ux + (b.z - H.z) * uz, (x - H.x) * ux + (z - H.z) * uz); } const a0 = Math.max(-14, Math.min(-6.4, back - 3.4)), a1 = clamp(-12.4 - a0, -5.6, -3.4), [mx, mz] = T.man(m.hit - 60, m.who), drift = clamp((mz - H.z) * ux - (mx - H.x) * uz, -5, 5) * 0.6;
  // low and close, further back, over the heads, from a crane for when everything else is in the crowd, and two steps to the side down on the grass, to look past somebody.
  // Those marked with a 1 are for the second look only: the first one has taken the free view, and down there somebody stands in most of the others. Close by and just above the heads there is nearly always one left
  for (const s of [1, -1]) {
    for (const [al, d, y0, y1, again] of [[0.4, 6, 1.15, 1.4], [-3.6, 8.2, 1.15, 1.4], [-1.6, 9.8, 2.8, 2.6], [-2.4, 13, 4.8, 4.4], [-6.5, 7.6, 1.2, 1.4], [-3.2, 5.2, 2.8, 2.6, 1]]) { const sd = s * (d + wide); (again ? more : spots).push(['side', at(al, sd, y0), at(al + go, sd * 0.92, y1)]); }
    for (const [r, d, h, again] of [[0, 1.7, 1.8], [1, 3.2, 2.1], [2, 2.4, 3.3], [3, 3.4, 5.2], [0.5, 5.2, 1.7], [1, 7.4, 1.9], [0, 6, 2.8, 1], [1, 8.6, 2.8, 1]]) (again ? more : spots).push(['behind', at(a0 - r, s * d + drift, h), at(a1 - r, s * d * 0.8, h - 0.15)]);
    for (const [xc, d, y0, y1] of [[3.2, 3.4, 1.15, 1.4], [6.4, 6.2, 1.15, 1.4], [4.6, 10, 2.8, 2.6], [8, 13, 4.8, 4.4], [11, 8.4, 1.25, 1.4]]) { const zc = s * (F.GW + d); spots.push(['front', put(X - m.s * xc, y0, zc), put(X - m.s * (xc + 1.2), y1, zc * 0.9)]); }
    spots.push(['front', put(X, 1.3, s * (F.GW + 8)), put(X, 1.4, s * (F.GW + 7))]);      // along the goal line, for a scramble in front of it
  }
  const g = beaten(T, m), air = flight(T, m), all = [...spots, ...more], out = thrown(T, m), rest = out ? out - m.line + THROWN.MORE : 0, way = (k: Take) => { const e = k.eye(m.hit - k.from); return Math.atan2(e.x - H.x, e.z - H.z); };
  /** An upright window has no room to spare: the places that are there for his flight alone (soars) frame him as he was drawn, or his glove is beside the picture, and whoever strikes the ball with his boots (film) */
  const body = aspect < 1 && air.length ? drawn(T, m, g) : g;
  /** p, gone round o by t radians and `up` metres higher */
  const swing = (p: P3, o: P3, t: number, up = 0) => { const c = Math.cos(t), s = Math.sin(t), x = p.x - o.x, z = p.z - o.z; return put(o.x + x * c + z * s, p.y + up, o.z + z * c - x * s); };
  /** Is the ball in plain sight from p while it goes in, through the mouth of the goal and past all of them? */
  const plain = (p: P3, men: number) => {
    for (let f = Math.max(T.first, m.line - LINE.FROM), end = Math.min(T.total - 1, m.line + LINE.TO); f <= end; f++) {
      const b = T.ball(f); if (f < m.line + 8 && barred(p, b, m.s)) return false;
      for (let q = 0, n = Math.min(men, T.men(f)); q < n; q++) { const [x, z] = T.man(f, q); if ((q !== m.gk && covers(p, b, x, z) > PAST_LENS.HID) || (p.y < 2.4 && hypot(x - p.x, z - p.z) < PAST_LENS.NEAR)) return false; }
    }
    return true;
  };
  /** Where to look past whoever stands before the ball of k. It is measured, not guessed: from the place of that lens on the line, and from above it, round the ball to both sides as far as the first gap. The rail leads through that gap, all of it turned, half of it, or from where it has begun.
   *  And close to the goal, down on the grass and from a crane above the heads, where it hardly moves */
  const past = (k: Take, men: number): Spot[] => {
    const e = k.eye(m.line - k.from), rail = hypot(k.b.x - k.a.x, k.b.z - k.a.z), u = clamp(hypot(e.x - k.a.x, e.z - k.a.z) / (rail || 1), 0.5, 1) /* so far along it the lens is by then */, c = PAST_LENS.CLOSE /(hypot(e.x - G.x, e.z - G.z) || 1), L: Spot[] = [];
    const gaps = (p: P3) => [1, -1].flatMap((side) => { for (let t = 0, was = false; t < PAST_LENS.FAR; t += PAST_LENS.STEP) { const free = plain(swing(p, G, side * t), men); if (free && was) return [side * (t - PAST_LENS.STEP / 2)]; was = free; } return []; });
    for (const up of [0, PAST_LENS.UP]) for (const t of gaps({ ...e, y: e.y + up })) for (const h of [1, 0.5, 0]) {
      const p = swing(e, G, t, up), a = swing(k.a, G, h * t, h * up), b = put(a.x + (p.x - a.x) / u, a.y + (p.y - a.y) / u, a.z + (p.z - a.z) / u); if (hypot(b.x - a.x, b.z - a.z) < Math.max(rail, PAST_LENS.RAIL) + 1) L.push([k.angle, a, b]);
    }
    for (const y of PAST_LENS.HIGH) { const p = put(lerp(G.x, e.x, c), y, lerp(G.z, e.z, c)); for (const t of gaps(p)) { const b = swing(p, G, t); L.push(['front', put(lerp(G.x, b.x, PAST_LENS.PUSH), y, lerp(G.z, b.z, PAST_LENS.PUSH)), b]); } }
    return L;
  };
  /** Every place gets its track once for each cut, and every cut has a lead of its own: whoever is asked for afterwards, its pictures stay the same */
  const reels = new Map<Spot, Take>(); let cut = 0; const lay = (s: Spot, lead: number, tail: number, lo: number, hi: number, not?: Take) => {
    if (cut !== lead) { reels.clear(); cut = lead; } let k = reels.get(s); if (!k) reels.set(s, (k = track(T, m, s, lead, Math.max(tail, rest), lo, hi, !not && (big || !!m.art)))); return k;
  };
  /** And it is filmed once, when the place alone has not ruled it out already: that is what takes the time. man = the one it beat, as the picture has to hold him (g or body) */
  const filmed = new Set<Take>(), shoot = (k: Take, man = g) => { if (!filmed.has(k)) { filmed.add(k); film(T, m, man, k, aspect, man !== g); } return k; }, near = (k: Take, not?: Take) => !!not && Math.abs(wrapPi(way(k) - way(not))) < APART, short = (k: Take) => (k.from + k.n - 1 < out ? THROWN.SHORT : 0);
  /** The best of these places, or none if nobody is worth more than floor. not = the angle that has just been shown, top = the one they have to beat: whoever cannot is soon out (judge). men = who counts.
   *  If one of them would be better still and only somebody before its ball is against it, the gaps beside that one are tried as well. gaps = false: not again */
  const best = (from: Spot[], lead: number, tail: number, lo: number, hi: number, ask: { men: number; floor?: number; not?: Take; top?: Take | null; gaps?: boolean }): Take | null => {
    const { men, floor = -1e9, not, gaps = true } = ask; let top = ask.top ?? null, least = top?.score ?? -1e9, wish: Take | null = null; for (const s of from) {
      if (s[0] === not?.angle) continue; const k = lay(s, lead, tail, lo, hi, not); if (near(k, not)) continue;
      shoot(k); k.fair = -Infinity; k.score = judge(T, m, g, k, aspect, last, least, men, floor) - short(k); k.fair -= short(k); if (k.score > least) { top = k; least = k.score; } if (k.fair > (wish?.fair ?? -Infinity)) wish = k;
    }
    return gaps && wish && wish.fair > least + LINE.WORTH ? best(past(wish, men), lead, tail, lo, hi, { ...ask, top, gaps: false }) : top;
  };
  /** how much of the strike is behind somebody, himself included */
  const duel = once((k: Take) => { const [x, z] = T.man(m.hit, m.who); return crowded(T, m, k) + covers(k.eye(m.hit - k.from), H, x, z); });
  /** which kind of angle a place is, as the ball sees it at the strike */
  const kind = (p: P3): Angle => { const on = ((p.x - H.x) * ux + (p.z - H.z) * uz) / (hypot(p.x - H.x, p.z - H.z) || 1); return on > 0.35 ? 'front' : on < -0.7 ? 'behind' : 'side'; };
  // What is lost of his flight has nothing to do with the officials, and the places around him nothing with the cut. But everything is asked again with them (seek), and for a second look again. So all of this is worked out once and kept,
  // and above all a place stays the same Spot: as a new one it would be filmed once more each time (shoot)
  /** what is lost of his flight in this picture */
  const loss = once((k: Take) => shrouded(air, k, aspect));
  /** The same flight with nothing in front of it, no knee, no arm and nobody else. Then only the way the lens looks at him counts, and never is more of him lost than with all of that: it is asked in no time, and a place that loses too much already needs no second question */
  const open = ([at, r]: Round): Round => [at, r, []], alone = air.map((w): Aloft => ({ ...w, head: open(w.head), glove: open(w.glove), ball: open(w.ball) }));
  /** what a lens that stands still at p loses of his flight: enough to tell a good place from a bad one, nothing has to be filmed for it */
  const stands = (p: P3, L = air) => lose(L, () => [p, 1]);
  /** what is lost of it from this place, or null if that is more than `most` */
  const keeps = (q: Stand, most: number): Lost | null => { if (stands(q.at, alone).all > most) return null; const now = (q.lost ??= stands(q.at)); return now.all > most ? null : now; };
  /** A few steps round the man in the air from where the lens of k is, and the same from higher up (FLIGHT). Often that is enough to look past his own knee or arm, and nearly everything stays for which this place has been chosen. Only what may save enough of his flight: no more than `most` is lost from where the lens is when the ball goes in, four fifths of its rail */
  const stepped = once((k: Take): Stand[] => { const o = air[air.length >> 1].chest; return FLIGHT.STEPS.flatMap((t) => FLIGHT.UPS.map((up): Stand => { const a = swing(k.a, o, t, up), b = swing(k.b, o, t, up); return { spot: [k.angle, a, b], at: beyond(a, b, 0.8) }; })); });
  const steps = (k: Take, most: number): Spot[] => stepped(k).filter((q) => keeps(q, most + FACING.MORE)).map((q) => q.spot);
  /** every place around him from which strike and flight can be seen without rushing, for each direction ring by ring (FACING) */
  const around = (): Seat[][] => {
    const o = air[air.length >> 1].chest, L: Seat[][] = []; for (let n = 0; n < FACING.ROUND; n++) for (const ring of FACING.AWAY) {
      const t = (n / FACING.ROUND) * 2 * Math.PI, sx = Math.sin(t), sz = Math.cos(t), row: Seat[] = []; for (const r of ring) for (const y of FACING.UP) {
        const p = { x: o.x + sx * r, y, z: o.z + sz * r }, hx = H.x - p.x, hz = H.z - p.z; if (m.s * p.x > F.HX - 2.4 || Math.abs(p.z) > 34 || hypot(hx, hz) < FACING.NEAR || Math.abs(wrapPi(Math.atan2(hx, hz) - Math.atan2(-sx, -sz))) > FACING.PAN) continue;
        row.push({ spot: [kind(p), put(lerp(o.x, p.x, FACING.PUSH), y, lerp(o.z, p.z, FACING.PUSH)), p], at: p, way: Math.atan2(-hx, -hz) });
      }
      L.push(row);
    }
    return L;
  };
  /** Where his flight is seen best. The places around the strike look at him from wherever they happen to be: here it begins with him, and of every direction around him the best places are taken, one in each ring (FACING), from which no more than `most` of it is lost, and ball and strike are as free as they have to be (plain, clearance). That is his chest and his full length, from the side of the pitch */
  let rows: Seat[][] | null = null; const facing = (most: number, clear: number, men: number, not?: Take): Spot[] => {
    const L: Spot[] = []; for (const row of (rows ??= around())) {
      let top: Spot | null = null, least = most + FACING.MORE; for (const q of row) {
        const { spot, at } = q; if (not && (spot[0] === not.angle || Math.abs(wrapPi(q.way - way(not))) < APART)) continue;
        if ((q.free ??= clearance(T, m, () => at)) < clear) continue; const now = keeps(q, least - FACING.MORE); if (!now || now.worst > FLIGHT.MOST || !plain(at, men)) continue; top = spot; least = now.all;
      }
      if (top) L.push(top);
    }
    return L;
  };
  /** how large the ball on the line is in the picture, in rows of a full HD one (judge) */
  const large = (k: Take) => { const i = clamp(m.line - k.from, 0, k.n - 1); return (1080 * F.BALL) / (k.tan[i] * k.far[i]); };
  /** in how many frames of the strike there is no room for his boots */
  const cramped = once((k: Take) => tight(T, m, k, aspect).filter((v) => v > 0.01).length);
  /** metres from the look to the ball at the strike to the nearest man before it */
  const free = once((k: Take) => clearance(T, m, (f) => k.eye(f - k.from)));
  /** the same picture with room for his boots, and whether its lens jerks */
  const eased = once((k: Take) => roomy(T, m, k, aspect)), jerks = once((k: Take) => jolts(k, FLIGHT.JOLT));
  /** the same place once more, to be filmed in another way */
  const retake = once((s: Spot): Spot => [...s]);
  /** seconds on the screen in which the ball is behind somebody while it flies. The strike and the line are asked for on their own (duel, veiled), and the man it beats is what the picture is about */
  const hidden = (k: Take, men: number) => {
    let sum = 0; for (let f = Math.max(k.from, m.hit + 4); f < m.line - LINE.FROM; f += 2) { const i = f - k.from, e = k.eye(i), b = T.ball(f); let c = 0; for (let q = 0, n = Math.min(men, T.men(f)); q < n; q++) { if (q === m.gk) continue; const [x, z] = T.man(f, q); c = Math.max(c, covers(e, b, x, z)); } sum += c * (k.clock[i + 2] - k.clock[i]); }
    return sum;
  };
  /** what it costs an angle that so much of his flight is lost */
  const toll = ({ all, worst }: Lost) => FLIGHT.COST * all + FLIGHT.GRAVE * smooth(FLIGHT.MOST - 0.1, FLIGHT.MOST + 0.1, worst);
  /** He flies, and from the place that has been found nobody sees how (shrouded). Then all the places are asked once more, a few steps beside this one and those in front of him as well, and this time it counts. Another one is taken only if it shows clearly more of his flight and is good enough in everything else: never for a back before the ball or a leg before the strike, a striker without his boots, a ball that gets small or a lens that jerks.
   *  With nothing better anywhere it stays as it was. What the place alone can tell is asked before anybody films it, judge() comes last. And if the best of them shows more of him, but still not enough to read it, a few steps beside that one are tried as well.
   *  In an upright window it does not help that the striker had no more room before: there he is whole in every frame of the strike, or the place is not taken. One that only fails in that is filmed once more with room for his boots */
  const soars = (k: Take | null, lead: number, tail: number, lo: number, hi: number, men: number, floor = -1e9, not?: Take): Take | null => {
    if (!k || !air.length) return k; const was = loss(k), sore = was.worst > FLIGHT.MOST; if (was.worst <= (not ? FLIGHT.MOST : FLIGHT.GONE) && was.all < (not ? FLIGHT.AGAIN : FLIGHT.SHUT)) return k;
    const most = was.all - (sore ? FLIGHT.LEAST : FLIGHT.GAIN), worst = Math.max(FLIGHT.MOST, was.worst), veil = Math.max(LINE.SHUT, k.veil), held = Math.max(DUEL.SHUT, duel(k)), clear = Math.min(FLIGHT.LEGS, free(k)), size = Math.min(FLIGHT.SIZE * large(k), FLIGHT.ROWS), boots = body === g ? cramped(k) : 0, gone = hidden(k, men) + FLIGHT.WAY, again: Spot[] = [];
    /** is that worth another first look? One in which he still cannot be read has to save the whole GAIN */ const pays = ({ all, worst }: Lost) => !!not || worst <= FLIGHT.MOST || all <= was.all - FLIGHT.GAIN;
    /** too little of him is left to see */ const poor = (q: Lost) => q.all > most || q.worst > worst || !pays(q);
    let top = k, seen = was, least = k.score - toll(was); const weigh = (from: Spot[], man = g) => {
      for (const s of from) {
        if (s[0] === not?.angle) continue; const shot = lay(s, lead, tail, lo, hi, not); if (shot === k || near(shot, not)) continue;
        // Most places are out before there is a picture, and that changes nothing: once it is filmed no more of his flight is seen from there (his head or that glove can only be beside it), nobody steps aside, and it is worth no more than the place has to offer. The last digits of a sum are not worth a goal: 1e-9
        const offer = offers(T, m, man, shot, aspect, last, false)[0] - short(shot) + 1e-9, idle = (q: Lost) => poor(q) || offer <= least + toll(q);
        if (idle(shrouded(alone, shot)) || free(shot) < clear || duel(shot) > held || hidden(shot, men) > gone || idle(shrouded(air, shot))) continue;
        const now = loss(shoot(shot, man)), need = least + toll(now); if (poor(now) || large(shot) < size) continue; const q = eased(shot);
        const cut = cramped(q) > boots; if ((cut && man === body) || large(q) < size) continue; if (cut) { again.push(retake(s)); continue; } if (offer <= need || jerks(q)) continue;
        const score = judge(T, m, man, q, aspect, last, need, men, floor) - short(q); if (score <= need || q.veil > veil) continue; top = q; seen = now; q.score = score; least = score - toll(now);
      }
    };
    weigh(all); weigh([...again, ...steps(k, most), ...facing(most, clear, men, not)], body); if (top !== k && seen.worst > FLIGHT.MOST) weigh(steps(top, most), body); return top;
  };
  /** The first look from further down, as far as their heads allow (CRANE). Its rail stays where it is over the grass, so it is the same side and the same kind of angle, as near as before, and everybody is seen from eye to eye and less from above.
   *  Nothing else pays for it: everybody counts, the officials as well, and apart from its height it is worth what it was (judge). The ball gets no smaller, his flight can still be read, no boot is cut off and no jerk comes in. Otherwise it stays up there. A lens that soars() has found for his flight is not asked: there the height is part of what it was taken for */
  const lowered = (k: Take, lead: number, tail: number, lo: number, hi: number): Take => {
    if (k.eye(m.line - k.from).y < CRANE.FROM) return k; const high = (q: Take) => lofty(q.eye(m.hit - q.from).y), worth = (q: Take, least: number) => judge(T, m, g, q, aspect, last, least, CREW, -1e9), least = worth(k, -1e9) - short(k) + high(k) - CRANE.WORTH;
    const was = loss(k), all = Math.max(FLIGHT.SHUT, was.all + CRANE.FLOWN), worst = Math.max(FLIGHT.MOST, was.worst + CRANE.FLOWN); for (const u of CRANE.DOWN) {
      const down = (p: P3): P3 => ({ ...p, y: p.y - u * Math.max(0, p.y - CRANE.LEAST) }), q = lay([k.angle, down(k.a), down(k.b)], lead, tail, lo, hi), now = loss(shoot(q)); if (now.all > all || now.worst > worst || large(q) < CRANE.SIZE * large(k) || cramped(q) > cramped(k) || (jerks(q) && !jerks(k)) || worth(q, least + short(q) - high(q)) === -Infinity) continue;
      q.score = k.score; /* what a second look has to be worth goes by this (after), and that is as it was */ return q;
    }
    return k;
  };
  /** First as if only the players were there. If that picture has nothing to do with the officials it stays, wherever they are; otherwise everything is asked once more with them */
  const seek = (find: (men: number) => Take | null) => { const k = find(MEN), worth = (k: Take, men: number) => judge(T, m, g, k, aspect, last, -1e9, men, -1e9); return k && worth(k, CREW) !== worth(k, MEN) ? find(CREW) : k; };
  // The first look. With somebody else right at the ball it also tries the places of the second one, and to walk round the ball with the lens it has chosen: as near as before, so the picture gets no wider. It only goes there if that is better as a whole.
  // The start of the rail goes round by the whole angle, its end by half of it: at the strike the lens looks past the man, and on the line ball and keeper are seen nearly from where they have been found best
  const round = once(({ angle, a, b }: Take): Spot[] => [0.9, -0.9, 1.2, -1.2].map((t) => [angle, swing(a, H, t), swing(b, H, t / 2)]));
  // The same if somebody still hides the ball on the line. With no way round him anywhere it stays where it is: a goal is always shown again
  let still = null as Take | null; /* the first look as it would be if nobody had flown */ const first = (lead: number, tail: number, lo: number, hi: number): Take => {
    const one = seek((men) => { const k = best(spots, lead, tail, lo, hi, { men })!; still = crowded(T, m, k) < DUEL.SHUT && k.veil < LINE.SHUT ? k : best([...more, ...round(k)], lead, tail, lo, hi, { men, top: k }); return soars(still, lead, tail, lo, hi, men); })!;
    const found = still!, low = lowered(found, lead, tail, lo, hi); still = low; return one === found ? low : one;
  };
  if (!big) return [first(66, 32, 3.4, 4.4)];
  /** the same place from higher up, over his head, and from a few steps beside */
  const raised = once(([angle, a, b]: Spot): Spot[] => [[0, 0.6], [0, 1.2], [0, 2], [0.35, 0], [-0.35, 0]].map(([t, up]) => [angle, swing(a, G, t, up), swing(b, G, t, up)]));
  const after = (one: Take, floor = Math.max(-0.2, one.score - 1.2)): Take | null => seek((men) => {
    const second = (from: Spot[], ask: { men?: number; top?: Take; gaps?: boolean } = {}) => best(from, 30, 20, 2.2, 2.6, { men, floor, not: one, ...ask });
    // no second look, and nobody but an official has spoiled it: the places that would do without him once more, a little aside (raised). As long as only the players count there are none, or one of them would have been found
    const found = second(all) ?? (men === MEN ? null : second(all.filter((s) => second([s], { men: MEN, gaps: false })).flatMap((s) => raised(s))));
    return soars(found && found.veil >= LINE.SHUT ? second(round(found), { top: found }) : found, 30, 20, 2.2, 2.6, men, floor, one);
  });
  // A flight that is seen better costs no goal its second look: if there is none any more beside the new first one, both are told as they would have been without it
  const one = first(62, 24, 3.4, 4); for (const k of new Set([one, still ?? one])) { const two = after(k); if (two) { k.next = two; return [k, two]; } } return [first(84, 40, 4.7, 5.1)];
}

// ------------------------------------------------------------------ the people
/** Chance after a goal: dice of its own that come from the goal itself, when it was, who it is about, the score and what it means. So every machine throws the same, and those of the match are left alone */
function luck(S: Pick<Sim, 'tick' | 'score'>, who: Pl, about: string) { let h = 0x811c9dc5; for (const n of [S.tick, who.id, S.score[0], S.score[1], ...[...about].map((c) => c.charCodeAt(0))]) h = Math.imul(h ^ n, 0x01000193); return new Rng(h); }
/** metres above the grass that a leap of joy needs, all others stay on the ground */
export const REACH: Record<string, number> = { fistpump: 2.9, backflip: 2.7, belly: 2.35 };
/** What a friend does when he is there, one thing after the other. The first of them begins with the first, the second with the second. LATE = in the last minutes, and nobody opens his arms wide next to a man who jumps */
const HAPPY = ['hug', 'fistpump', 'clapup', 'roar'], LATE = ['fistpump', 'roar', 'clapup', 'roar'];
/** What is done standing: on his own legs he runs out his pace first, down to so many m/s. The others take it with them, onto their knees or over their heads */
const STANDS = /^(roar|fistpump|badge|ears|clapup)$/, LEAPS = /^backflip$/, CALM = 0.5, /** seconds: a scorer who will not leave it at one roar gathers himself again from here on */ AGAIN = 0.88, /** radians: a friend further round than that stands behind his shoulder */ SIGHT = 1.75;
const ARC:[number, number][] = [[0.45, 0], [-0.45, 0], [1.25, 0], [-1.25, 0], [0, 1.15], [0.62, 1.25], [-0.62, 1.25], [1.12, 1.3], [-1.12, 1.3]];
/** An arm's length from man to man, metres: a friend on his way goes round everybody at this distance, and with somebody closer than that nobody spreads his arms. TOUCH = their shirts touch, he moves up */
const ROOM = 1.3, TOUCH = 1, WIDE = /^(hug|roar)/, bare = (p: Pl) => p.clip.replace('_M', '');
/** seconds: whoever begins the same so soon after another man looks like his echo, whichever side he is on */
const ECHO = 0.1;
/** a = his place around the scorer, r = metres behind the first row, pace = how quick his gestures are: nobody keeps time with his neighbour. Whoever is first there has run the fastest and takes the most time over them */
interface Guest { p: Pl; wait: number; a: number; r: number; n: number; run: boolean; clip: string; pace: number; /** how many are nearer than he is */ k: number; /** what he does only once he has done */ did: number; /** whom he goes to, to comfort him, and for how many seconds his hand has been there */ to: Pl | null; held: number; /** where his legs take him on the way, as a wish: he follows what he wants with some weight */ wx: number; wz: number; /** seconds: when he has last changed places with somebody */ moved: number }
/** per second: how soon the legs of a friend on his way follow what he wants, so that a crowd does not make him waver. KEEP = seconds: that long he goes to his new place before he may change it again */
const LEGS = 12, KEEP = 0.5;
/** What a man of the party does with his eyes, one hand and his face, on top of his clip. actors.ts makes a body of it, because only a body knows where shoulders and hands are */
export interface Wits {
  /** whom he looks at. Nobody: straight ahead, `ahead` metres above the grass, or with 0 at the ball */ to: Pl | null; ahead: number; /** 0..1: how much of that a clip leaves him that has its own idea of his head */ gaze: number;
  /** the hand that is out to him, 0 left, 1 right. on = it goes to his shoulder, otherwise it points at him; up = how far it has got, 0..1; pat = metres above that shoulder */ one: 0 | 1; on: boolean; up: number; pat: number; /** '' = whatever goes with the clip */ mood: Mood | '';
}
/** what the party has to know about the goal: who has set it up (null = nobody, and nobody is thanked), what it means to them, and the rival who has put it in himself */
export interface Tale { pal: Pl | null; mood: Feeling; unlucky: Pl | null }
/** From middle to middle, metres: that near he comes to somebody whose shoulder he wants. MEET = near enough to begin, FULL = all of his own reach is gone, no hand gets there */
const CLOSE = 1.02, MEET = 1.32, FULL = 1.24, /** seconds: his last step up to him */ STEP = 0.25, /** on his knees or on the turf: no shoulder to put a hand on */ LOW = /^(kneeslide|belly|despair|pound|sink)/;
/** Somebody it has hit hard, and the friend who comes to him. BESIDE = metres: so near he is with him, and nobody goes down on the turf next to a friend. REACH = metres: from there his hand gets to the shoulder, from further away he takes another step.
 *  DOWN = metres: on a shoulder that hangs the hand lies lower than on one in joy. EYES = seconds the hand has been there when he looks up at him, SIDE = radians: further round than that he does not turn his head for it */
const COMFORT = { BESIDE: 1.6, REACH: CLOSE + 0.12, DOWN: 0.04, EYES: 0.3, SIDE: 1.4 };
/** The arm that says it was you. SEEN = seconds it has to be out for everybody to understand it. Further round than FRONT, radians, he does not leave the man he stops for, nor further than SIDE the one who is coming to his place: his eyes and his arm would have to go over his shoulder.
 *  No arm goes further round than REACH, and none begins beyond BEGIN: it would be down again before anybody has seen it.
 *  TURNS = radians: with him further round than that he keeps to the way round he has made up his mind for, even if the other one has become the shorter.
 *  STOP = seconds after the goal: with him behind his back he runs that long, and no further. BEND = by how much at most somebody who takes his run into a slide or a jump runs another way because of him, BRAKE = m/s: slower than that he turns round to him while he still runs out his pace, WAIT = seconds after which he goes on without it */
const THANKS = { SEEN: 0.4, FRONT: 0.9, SIDE: 1.3, BEGIN: 1.7, REACH: 1.95, TURNS: 2.2, STOP: 0.45, BEND: 0.9, BRAKE: 3, WAIT: 1.9 };
/** how far round from his way dx, dz he will have q after so many metres of it, radians */
const aside = (p: Pl, q: Pl, dx: number, dz: number, on: number) => { const k = on / (hypot(dx, dz) || 1); return wrapPi(Math.atan2(q.x - p.x - dx * k, q.z - p.z - dz * k) - Math.atan2(dx, dz)); };
/** m/s: the scorer on his run */
const RUN = 7.5, /** m/s²: how he comes to rest, on his boots or sliding */ BRAKES = 14, SLIDES = 5.7, /** metres from the middle: nobody takes his place behind the goal line */ EDGE = F.HX - 0.6;
/** m/s that a wish of 1 stands for (sim.ts) */
const PACE = 6, /** m/s² with which a friend counts when he stops in front of somebody: less than his legs can do */ STOPS = 9, /** seconds: that early he sees the scorer coming at him, and that long arms take to come down */ COMES = 1, ARMS = 0.3;
/** what they run round: people and posts */
type Body = Pick<Pl, 'x' | 'z' | 'vx' | 'vz' | 'off'>;
const POSTS: readonly Body[] = [1, -1].flatMap((s) => [1, -1].map((k) => ({ x: s * F.HX, z: k * F.GW, vx: 0, vz: 0, off: false }))), /** metres from the middle of a man to the post he runs past */ PAST = 0.65;
/** The goal is no way through. Somebody behind the line who wants to go wx, wz for l metres: out of the net he comes between the posts, from beside it past them, from behind it round the corner first */
function outside(p: Pl, wx: number, wz: number, l: number): [number, number] {
  const s = Math.sign(p.x), over = s * p.x - F.HX, v = hypot(wx, wz); if (over <= 0 || !v) return [wx, wz];
  const k = Math.sign(p.z) || 1, wide = k * p.z; if (over > F.GD && wide < F.GW + PAST) return [0, k * v];
  const on = (-s * wx * l) / v, z = p.z + ((wz * l) / v) * (on > over ? over / on : 1), free = wide < F.GW ? clamp(z, PAST - F.GW, F.GW - PAST) : k * Math.max(k * z, F.GW + PAST); if (free === z) return [wx, wz];
  const dx = s * EDGE - p.x, dz = free - p.z, d = hypot(dx, dz); return [(dx / d) * v, (dz / d) * v];
}
/** seconds after which a scorer who sees the man coming he owes it to has had enough of his own moment */
const ENOUGH: Record<string, number> = { roar: 0.82, fistpump: 0.8, clapup: 0.72, badge: 0.84, ears: 1.2, backflip: 1.0 };
/** hands of those who run back to the middle: with no time to lose, or with nothing to celebrate */
const URGE = ['g_call', 'g_clap', '', 'g_point', 'g_clap', 'g_shout'], NOD = ['g_clap', '', 'p_fist', '', 'g_clap', ''];
/** What it costs those who have let it in: '' = there is time to put it right, late = hardly any, and it takes a lead or a point from them, lost = far behind, it changes little */
type Toll = '' | 'late' | 'lost';
/** What they do: the man it went past, those near him, the others. Nobody does what one of the two before him has just begun */
const GRIEF: Record<Toll, readonly string[][]> = {
  '': [['handshead', 'g_open', 'winded'], ['handship', 'g_open', 'g_hip', 'winded', 'g_face'], ['g_hips', 'g_face', 'g_hip', '', 'g_open']],
  late: [['sink', 'handshead', 'winded'], ['handshead', 'winded', 'handship', 'g_hip'], ['g_hips', 'g_face', 'winded', '', 'g_hip']],
  lost: [['g_hip', 'winded', 'handship'], ['handship', 'g_open', 'g_face', 'winded', 'g_hip'], ['g_hips', 'g_face', '', 'g_open', 'g_hip']],
}, /** what anybody can do instead, wherever he is */ SPARE = ['g_face', 'g_hip', 'g_hips'];
/** What the match knows about how it came: one of them has put it in (own), the keeper has had his gloves on it or should have (spill), nobody gets to that one (beaten), the scorer had been left alone in front of him (loose) */
type Fault = 'own' | 'spill' | 'beaten' | 'loose' | '';
/** what the keeper does about it, once he is on his feet */
const GUARD: Record<Fault, readonly string[]> = { own: ['g_hip', 'handship'], spill: ['sink', 'handshead', 'sink'], beaten: ['g_hip', 'handship', 'g_open'], loose: ['handship', 'g_hip'], '': ['handship', 'g_open', 'g_hip'] };
/** ROOM = metres to the next rival: with more than that he has been left alone, if he strikes from nearer than BOX. HARD = m/s, WIDE = metres from where the keeper stood, HIGH = metres up: a ball he does not get. SOFT = m/s, NEAR = metres: one he should have */
const BLAME = { ROOM: 2.4, BOX: 16, HARD: 25, WIDE: 2.2, HIGH: 1.9, SOFT: 17, NEAR: 1 };
function fault(S: Sim, h: Pl, own: Pl | null): Fault {
  const b = S.ball, g = S.gk(1 - h.team), v = hypot(b.vx, b.vy, b.vz), wide = Math.abs(b.z - (g.save ? g.save.z0 : g.z)), from = S.lastShot?.by === h ? S.shotFrom : 0; if (own) return own.idx ? 'own' : 'spill'; if (b.last === g) return 'spill'; if (b.shot?.pen) return 'beaten';
  if (from < BLAME.BOX && !S.mates(g.team).some((p) => p.idx && gap(p, h) < BLAME.ROOM)) return 'loose'; return v > BLAME.HARD || wide > BLAME.WIDE || b.y > BLAME.HIGH ? 'beaten' : v < BLAME.SOFT && wide < BLAME.NEAR ? 'spill' : '';
}
/** A keeper has something to say to one of his own. PACE = the wish with which he comes out towards him: that brings him round, beaten.ts has turned him to the net. TURN = seconds of it at least, GIVES = after so many he leaves it, FRONT = radians: so far round he has him in front of him, CLOSE = metres: nearer than that no arm goes out.
 *  RISEN = seconds: whoever has been on the turf, or in a tackle, stands that long before his hands say anything. LOOKS = and a keeper who has nothing to say to anybody: he turns round to the ball in the net first. BACK = radians: if it is further round than that when he gets up, he turns with a step towards it, until beaten.ts can do the rest (less than its BEHIND). HOME = the wish at most with which somebody walks back to the middle, PASS = metres he keeps from those who have their arms up */
const TELLS = { PACE: 0.18, TURN: 0.7, GIVES: 1.6, FRONT: 0.5, CLOSE: 2, RISEN: 0.35, LOOKS: 1, BACK: 1, HOME: 0.3, PASS: 1.6 }, /** the man with the armband (actors.ts) */ CAPTAIN = 6;
/** The same grief for a rival who has to make way: his legs are free to walk, and next to the scorer nobody's arms go out */
const WALKING: Record<string, string> = { handshead: 'g_head', sink: 'g_head', handship: 'g_hips', winded: 'g_hip', g_open: 'g_face' };
/** hands on the head or on the hips look the same whether his legs are free or not */
const look = (clip: string) => clip.replace('handshead', 'g_head').replace('handship', 'g_hips');
/** Hands that lie on his head come down with the last part of 'g_head', from so many seconds into it. If they were let go at once, his arms would hang before his palms are off his hair (headhold.ts), and an elbow would snap round. True = they are on their way */
const LOWERS = 1.05, lowers = (p: Pl) => { if (bare(p) !== 'handshead') return false; p.clip = 'g_head'; p.t = Math.min(p.t, LOWERS); return true; };
/** Where a rival does not stay, metres. NEAR = that close to the scorer or to where he runs within AHEAD seconds, LINE = that close to the line to the man he points at, over the first SIGHT metres of it. MORE = that much further he goes once he goes, REACT = seconds before he sees any of it */
const YIELD = { NEAR: 1.15, AHEAD: 0.6, LINE: 0.6, SIGHT: 3.5, MORE: 0.35, REACT: 0.2 };
const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => hypot(a.x - b.x, a.z - b.z), away = (p: Pl, q: { x: number; z: number }) => wrapPi(Math.atan2(q.x - p.x, q.z - p.z) - p.face);
/** he turns on the spot, not faster than feet do */
const turn = (p: Pl, q: { x: number; z: number }, dt: number, most = 4) => { p.face += clamp(away(p, q) * 5, -most, most) * dt; };
/** 'hug', 'roar' and 'fistpump' belong to the right hand. This is the one on the side of x, z */
const hand = (p: Pl, x: number, z: number) => (wrapPi(Math.atan2(x - p.x, z - p.z) - p.face) > 0 ? '_M' : '');
/** he is done with whatever he was doing: from now on he is told what to do. He keeps his momentum, nobody stops dead */
const mine = (S: Sim, p: Pl) => { if (p.state === 'emote') return true; if (p.state !== 'move') return false; const { vx, vz } = p; S.resetTo(p); p.state = 'emote'; p.vx = vx; p.vz = vz; return true; };
/** a gesture ends, it does not freeze */
const done = (p: Pl) => { const c = CLIPS[p.clip]; return !c || p.t > (c.loop ? Math.ceil(1.4 / c.dur) * c.dur : c.dur) - 0.06; };
/** From which side the lens looks at the scorer: the one that goes with his half of the pitch. Only if a rival is going to stand between them where he stops, and the view from the other side is clearly open, it is that one. Worked out once, when the ball goes in: the rivals stand where they come to a halt (they brake with 14 m/s²), and he gets as far as the first one in his way, 0.85 m from him. ux, uz = where he runs, to = how far he wants to go */
function view(S: Sim, h: Pl, team: number, ux: number, uz: number, to: number) {
  const side = h.z > 0 ? -1 : 1, foes: [number, number][] = []; let stop = to; for (const p of S.ps) if (p.team !== team && !p.off) { const b = hypot(p.vx, p.vz) / 28, x = p.x + p.vx * b, z = p.z + p.vz * b, a = (x - h.x) * ux + (z - h.z) * uz, o = (x - h.x) * uz - (z - h.z) * ux; foes.push([x, z]); if (a > 0 && Math.abs(o) < 0.6) stop = Math.min(stop, Math.max(0, a - Math.sqrt(0.72 - o * o))); }
  // 0..1 over his last steps, from d on. Only a man right in front of him counts, with his elbows: whoever stands nearer to the lens is left out of this picture anyway. And the other side is no choice if the lens has no room there
  const hid = (sd: number, d: number) => { const b = Math.atan2(ux, uz) + sd * 0.6, sx = Math.sin(b), sz = Math.cos(b); if (sd !== side && (Math.abs(h.x + ux * d + sx * 5) > F.HX - 0.6 || Math.abs(h.z + uz * d + sz * 5) > 36)) return 1; let c = 0; for (const n of [d, d + 0.35, d + 0.7]) { let m = 0; for (const [x, z] of foes) { const px = x - h.x - ux * n, pz = z - h.z - uz * n, a = px * sx + pz * sz; if (a > 0.1 && a < 1) m = Math.max(m, 1 - smooth(0.35, 0.65, Math.abs(px * sz - pz * sx))); } c += m / 3; } return c; };
  return hid(side, stop) - Math.max(hid(-side, stop), hid(-side, to)) > 0.5 ? -side : side;
}
/** What kind of moment it is for the lens (director.ts). behind = there is still something to catch up, late = the last minutes, and they have won it or saved it, far = struck from a long way out, level = they had been behind, pair = there is somebody to thank */
export type Tone = 'behind' | 'late' | 'far' | 'level' | 'pair' | 'plain';
/** radians: so near to half a turn nobody can say beforehand which way round somebody goes */
const EITHER = 0.3;
/** What the lens chooses its way by: players and officials by their number, which way the scorer runs, where he will be when he has stopped, how far he is going to turn round to the man he thanks, radians, and how much of that the lens knows already (Party.due).
 *  stays = he stands there first (Party.stays): then heads is where he looks, and turns how far it is from there to his way home. either = that is so nearly half a turn that he may as well go round the other way.
 *  ways = where everybody will be at MOMENTS, by the same numbers, and settles = in how many seconds his run is over: with these the lens can look through its whole way before it takes it */
export interface Outlook { men: { x: number; z: number; vx: number; vz: number; f: number }[]; heads: number; rest: [number, number]; turns: number; due: number; stays: boolean; either: boolean; ways: [number, number][][]; settles: number }
/** seconds from now, as long as the lens is on him */
export const MOMENTS = [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1, 2.4, 2.7, 3] as const;
/** Seconds of the match: just before the lens comes on (Show). At which step it does depends on the screen, this one is the same on all of them: what is chosen for good must not hang on a step more or less */
const CHOICE = 0.38;
/** metres: the same long shot that counts in `weight` */
const LONGSHOT = 17;
/** where somebody is in T seconds who goes to x, z with v m/s and stops there, and somebody who only comes to a halt */
const gets = (p: { x: number; z: number }, x: number, z: number, v: number, T: number): [number, number] => { const k = clamp((v * T) / (hypot(x - p.x, z - p.z) || 1), 0, 1); return [lerp(p.x, x, k), lerp(p.z, z, k)]; };
const rests = (p: { x: number; z: number; vx: number; vz: number }, T: number): [number, number] => { const v = hypot(p.vx, p.vz), t = clamp(T, 0, v / BRAKES), k = v ? t - (BRAKES * t * t) / 2 / v : 0; return [p.x + p.vx * k, p.z + p.vz * k]; };
/** The scorer runs a few metres towards the corner and lets go; the others gather in an arc behind him as the lens sees him, each with room for his arms. On the other side every man takes it in his own time, then walks back.
 *  A goal in the last minutes that levels it, wins it or leaves one to go is more than the others: he gathers himself for a second roar, and they come at a sprint and jump.
 *  Whoever has set it up has the place at his side: he points at him on the run, and when he has had his moment the two of them meet. If they are still behind and time is short, or far behind, nobody runs to the corner: they go back to the middle */
export class Party {
  t = 0; /** on which side of his face the lens is */ side: number; private late: boolean; private base: number; /** he stops running, and he has begun */ private on = false; private out = false; private x: number; private z: number; private near: number; private glad: Guest[] = []; private sad: Guest[] = [];
  /** they go back to the middle */ readonly back: boolean; /** the man whose pass it was */ private pal: Guest | null = null; /** the scorer and he: 0 the scorer has his own moment, 1 he points at him, 2 the hand is on his shoulder, 3 open arms for a man who is not there yet, 4 that was it */ private scene = 0; private minds = new Map<number, Wits>();
  /** everybody and everything there is to run round */ private bodies: readonly Body[];
  constructor(private S: Sim, private h: Pl, team: number, private s: number, public clip: string, private run: string, private tale: Tale = { pal: null, mood: 'lead', unlucky: null }) {
    this.bodies = [...S.ps, ...POSTS];
    const back = (this.back = tale.mood === 'hurry' || tale.mood === 'solace'), pal = tale.pal && tale.pal !== h && tale.pal.team === team && !tale.pal.off ? tale.pal : null; let dx = back ? -h.x : s * (F.HX - 7) - h.x, dz = back ? h.z * -0.6 : (h.z >= 0 ? 23 : -23) - h.z; const l = hypot(dx, dz) || 1, k = Math.min(1, 7.5 / l);
    // on his knees or in the air he cannot turn round to anybody: he runs so that the man he owes it to is not behind his back
    if (pal && !back && !STANDS.test(clip)) { const a = aside(h, pal, dx, dz, 4), b = Math.sign(a) * clamp(Math.abs(a) - THANKS.SIDE, 0, THANKS.BEND), cs = Math.cos(b), sn = Math.sin(b); [dx, dz] = [dx * cs + dz * sn, dz * cs - dx * sn]; }
    const slip = clip === 'kneeslide' ? 3.2 : clip === 'belly' ? 4.9 : 0, ex = h.x + dx * (k + slip / l), ez = h.z + dz * (k + slip / l) /* there he comes to rest */; this.x = h.x + dx * k; this.z = h.z + dz * k; this.side = view(S, h, team, dx / l, dz / l, l * k + slip); this.base = Math.atan2(dx, dz) + Math.PI + this.side * 0.55; this.near = clip === 'belly' ? 2.3 : clip === 'backflip' ? 1.95 : clip === 'kneeslide' ? 1.75 : 1.5;
    this.late = tale.mood === 'turned' || (ending(S) && Math.abs(S.score[0] - S.score[1]) < 2); const from = (p: Pl) => hypot(p.x - ex, p.z - ez), free = [...ARC], beside = ARC.find(([a, r]) => !r && a === this.side * 1.25)!; let seats = tale.mood === 'gift' ? 3 : tale.mood === 'more' ? 6 : 9, far = 0;
    const trip = (p: Pl, [a, r]: [number, number]) => hypot(ex + Math.sin(this.base + a) * (this.near + r) - p.x, ez + Math.cos(this.base + a) * (this.near + r) - p.z);
    const comes =!!pal && !back && pal.idx > 0 && from(pal) < 45; if (comes) { free.splice(free.indexOf(beside), 1); seats--; } this.mind(h).mood = tale.mood === 'hurry' ? 'shout' : tale.mood === 'solace' ? 'stare' : 'joy';
    const dice = luck(S, h, clip + tale.mood); for (const p of [...S.ps].sort((a, b) => from(a) - from(b))) {
      if (p.off || p === h) continue; const n = this.glad.length % 4, g: Guest = { p, wait: this.glad.length * (this.late ? 0.02 : 0.03) + dice.next() * (this.late ? 0.06 : 0.1) /* one after the other, whoever is nearest first */, a: 0, r: -1, n, run: false, clip: '', pace: 0.94 + n * 0.04, k: this.glad.length, did: 0, to: null, held: 0, wx: 0, wz: 0, moved: -KEEP }; if (p.team !== team) { this.sad.push({ ...g, wait: dice.next(), n: 0, a: dice.next() }); continue; }
      this.glad.push(g); const w = this.mind(p); w.to = h; w.mood = back ? (tale.mood === 'hurry' ? 'stare' : 'calm') : 'joy'; if (p === pal) { this.pal = g; if (comes) { [g.a, g.r] = beside; w.on = true; continue; } } if (back) continue; if (!p.idx || from(p) > 34 || seats < 1) { g.wait += 0.35 + far++ * 0.28; continue; } seats--;
      // the first four stand next to him, each on the side he comes from
      const row = free.length > 5 ? free.slice(0, free.length - 5) : free, q = row.reduce((a, b) => (trip(p, b) < trip(p, a) ? b : a)); free.splice(free.indexOf(q), 1); [g.a, g.r] = q;
    }
    this.sort(this.glad.filter((g) => g.r >= 0 && g !== this.pal), ex, ez, 0.01); this.mourn(); const d = S.score[team] - S.score[1 - team], long = S.lastShot?.by === h && S.shotFrom > LONGSHOT && tale.mood !== 'gift'; this.tone = d < 0 ? 'behind' : ending(S) && d < 2 ? 'late' : long ? 'far' : tale.mood === 'level' || tale.mood === 'turned' ? 'level' : comes ? 'pair' : 'plain'; this.outlook = this.look();
  }
  /** Two whose ways would cross change places, and so do two of whom the one behind has the place in front: nobody has to get past the other. x, z = where the scorer comes to rest, least = m² that it has to be worth */
  private sort(L: Guest[], x: number, z: number, least: number) {
    const far = ({ p }: Guest, { a, r }: Guest) => Math.pow(x + Math.sin(this.base + a) * (this.near + r) - p.x, 2) + Math.pow(z + Math.cos(this.base + a) * (this.near + r) - p.z, 2);
    for (let again = true; again; ) { again = false; for (const g of L) for (const q of L) if (far(g, q) + far(q, g) < far(g, g) + far(q, q) - least) { [g.a, g.r, q.a, q.r] = [q.a, q.r, g.a, g.r]; g.moved = q.moved = this.t; again = true; } }
  }
  /** for the lens: what it tells */ readonly tone: Tone;
  /** for the lens: the man who comes to his side to be thanked */
  get friend(): Pl | null { return this.pal && this.pal.r >= 0 ? this.pal.p : null; }
  /** for the lens: his run is over */
  get settled() { return this.back ? this.out : this.on; }
  /** for the lens: which way he runs */
  get heads() { const { h } = this; return this.settled ? h.face : this.back ? Math.atan2(-h.x, h.z * -0.6) : Math.atan2(this.x - h.x, this.z - h.z); }
  /** he has to go back to the middle, but the man whose pass it was is behind him then: he stands there until he has pointed at him */
  get stays() { const { h } = this; return this.back && this.owes() && (this.halts || (!this.free && Math.abs(aside(h, this.pal!.p, -h.x, h.z * -0.6, 2.5)) > 1.6)); }
  /** for the lens: how it was when it had to choose its way */
  outlook: Outlook;
  /** Seconds of the match in which nobody does anything about it yet: they come to a halt and watch the ball in the net. As much more of that as the lens now sees, the party begins later, and the scorer is where he always was when it comes to him (GoalBeat.waits) */
  pause = 0;
  private look(): Outlook {
    const { S, h, clip, stays } = this, heads = stays ? h.face : this.heads, q = this.friend, leaps = LEAPS.test(clip), a = wrapPi(h.face - heads), men = [...S.ps, ...S.refs].map(({ x, z, vx, vz, face }) => ({ x, z, vx, vz, f: face }));
    /** how far he looks away from where he runs, T seconds from now: that is how sim.ts turns him round to it. He goes on with it until the lens is there */
    const left = (T: number) => (h.state === 'emote' && !this.halts /* he has stopped for somebody and looks at him */ ? Math.sign(a) * Math.max(Math.abs(a) * Math.exp(-8 * T), Math.abs(a) - 8 * T) : a); men[h.id].f = heads + left(0.035);
    // to the man behind him he turns round the short way: when he has landed from his leap, or as soon as he stops for him (lead), from where he looks by then
    let turns = 0, stop = false; if (q && !LOW.test(clip)) { const T = leaps ? 0.4 : Math.max(0, THANKS.STOP - this.t) + (RUN - THANKS.BRAKE) / BRAKES /* until then both of them run on */, [x, z] = this.soon(T), to = wrapPi(Math.atan2(q.x + q.vx * T - x, q.z + q.vz * T - z) - heads), f = leaps ? 0 : left(Math.max(0, THANKS.STOP - this.t)), b = wrapPi(to - f); this.spin = 0; if (Math.abs(to) > THANKS.BEGIN) { turns = f + b - Math.sign(b) * (leaps ? THANKS.SIDE : THANKS.FRONT); this.spin = Math.sign(b); stop = !leaps && !this.back; } }
    let either = false; if (stays) { const b = away(h, this.pal!.p), f = Math.sign(b) * Math.max(0, Math.abs(b) - THANKS.FRONT) /* so far he comes round to him (regard) */, home = wrapPi(this.heads - heads - f); turns = f + home; either = Math.abs(home) > Math.PI - EITHER; }
    const settles = this.back ? Math.max(0, (this.pal ? 1.2 : 0.5) - this.t) : stop ? Math.max(0, THANKS.STOP - this.t) : this.onward / RUN;
    return { men, heads, rest: stop ? this.will(2, true) : this.soon(2), turns, due: this.due, stays, either, ways: MOMENTS.map((T) => this.foresee(T, heads + turns * smooth(0.5, 1.4, T), stop)), settles };
  }
  /** Where the scorer will be in T seconds, whatever this goal means to him. stop = he stops for the man behind him as soon as he may (lead) */
  private will(T: number, stop: boolean): [number, number] {
    const { h } = this; if (this.back) return gets(h, 0, h.z * 0.4, (this.tale.mood === 'hurry' ? 0.98 : 0.5) * PACE, T - (this.stays ? 1 : 0)); if (!stop) return this.soon(T);
    const a = this.heads, v = h.state === 'emote' ? RUN : 0, go = Math.max(0, THANKS.STOP - this.t), t = clamp(T - go, 0, v / BRAKES), d = Math.min(T, go) * v + v * t - (BRAKES * t * t) / 2; return [h.x + Math.sin(a) * d, h.z + Math.cos(a) * d];
  }
  /** Where everybody will be in T seconds, players and officials: his friends are on their way to their places around him, whoever comforts somebody goes to that one, the referee comes to the edge of the box when he has given the goal (officials.ts), and all the others come to a halt.
   *  Good enough to see who is going to stand in the picture; for the rest of it the lens has its own eyes (Director.dodge). f = which way the scorer looks by then */
  private foresee(T: number, f: number, stop: boolean): [number, number][] {
    const { S, h, s, back } = this, rush = this.tale.mood === 'hurry', [hx, hz] = this.will(T, stop), base = f + Math.PI + this.side * 0.55, after = (wait: number) => T - Math.max(0, wait);
    const man = (p: Pl): [number, number] => {
      if (p === h) return [hx, hz]; const g = this.glad.find((q) => q.p === p); if (g && back) { const x = -s * (2 + ((g.k * 5) % 14)); return p.idx && (p.x - x) * s > 1.5 ? gets(p, x, p.z * 0.8, (rush ? 1.04 - (g.k % 5) * 0.05 : 0.5 - (g.k % 4) * 0.04) * PACE, T) : rests(p, T); }
      if (g) { const a = base + g.a, r = g === this.pal ? CLOSE : this.near + g.r; return g.r < 0 ? rests(p, T) : gets(p, clamp(hx + Math.sin(a) * r, -EDGE, EDGE), hz + Math.cos(a) * r, 7, after(g.wait - this.t)); }
      const o = this.sad.find((q) => q.p === p), q = o?.to, wait = o ? o.wait - this.t : 0; if (!q || !p.idx || T < wait) return rests(p, T); const k = Math.min(1, CLOSE / (gap(p, q) || 1)); return gets(p, lerp(q.x, p.x, k), lerp(q.z, p.z, k), 3, after(wait));
    };
    const b = S.ball; return [...S.ps.map(man), ...S.refs.map((r, i) => (i || S.pk ? rests(r, T) : gets(r, s * 42, b.z * 0.55 + (b.z > 0 ? 7.5 : -7.5), 5.5, after(r.clip ? 1.7 - r.t : 0.2))))];
  }
  /** which way he turns round to that man, 1 = to the left, 0 = the short one: made up when the lens chooses its way, or straight behind his back a step more or less would turn him away from it */ private spin = 0;
  /** how far round he has that man, radians, on the side to which he turns */
  private behind(q: Pl) { const a = away(this.h, q); return !this.shown && a * this.spin < 0 && Math.abs(a) > THANKS.TURNS ? a + this.spin * 2 * Math.PI : a; }
  /** For the lens: how far he still has to turn round to that man, radians: when he has landed from his leap (thank), or as soon as he stops for him (lead). Straight behind his back it is open which way he goes, there it counts for nothing, unless he has made up his mind */
  get due() {
    const { h, clip } = this, q = this.friend; if (!q || this.scene > 1) return 0; const a = this.behind(q), m = Math.abs(a), leaps = LEAPS.test(clip), will = leaps || !this.out && STANDS.test(clip) && this.owes() && (this.on || m > THANKS.BEGIN);
    return will ? Math.sign(a) * Math.max(0, m - (leaps ? THANKS.SIDE : THANKS.FRONT)) * (this.spin ? 1 : smooth(Math.PI, 2.9, m)) : 0;
  }
  /** eyes, hand and face of a man, null = he has none of his own: the ball has him, or beaten.ts */
  wits(id: number): Wits | null { return this.minds.get(id) ?? null; }
  private mind(p: Pl) { let w = this.minds.get(p.id); if (!w) this.minds.set(p.id, (w = { to: null, ahead: 0, gaze: 0, one: 1, on: false, up: 0, pat: 0, mood: '' })); return w; }
  /** how it came and what it costs the other side */ private why: Fault = ''; private toll: Toll = '';
  /** On the other side it goes through them one after the other, from the man at the ball to those far away. The keeper has seen to the ball first (beaten.ts), the longer the more it costs them. If the scorer had been left alone he tells the man next to him,
   *  if one of his own has put it in he has a word for that one; else somebody comes to him. One of the others turns to the captain, who has something to say as long as it is not lost */
  private mourn() {
    const { S, h } = this, b = S.ball, own = this.tale.unlucky, d = S.score[1 - h.team] - S.score[h.team], L = this.sad.filter((g) => g.p.idx).sort((x, y) => (x.p === own ? -1 : gap(x.p, b)) - (y.p === own ? -1 : gap(y.p, b))), gk = this.sad.find((g) => !g.p.idx), was = ['', ''], done: string[] = [];
    this.why = fault(S, h, own); this.toll = d < -2 ? 'lost' : ending(S) && d < 1 && d > -2 ? 'late' : ''; const { why, toll } = this, left = why === 'loose' && toll !== 'lost' && gk ? L.reduce<Guest | null>((m, g) => (m && gap(m.p, h) < gap(g.p, h) ? m : g), null) : null;
    L.forEach((g, k) => { g.k = k; const all = this.griefs(g), few = all.filter((c) => !c || (!was.includes(c) && done.filter((d) => d === look(c)).length < 2 /* and no more than two of them in all */)), pool = few.length ? few : all, w = this.mind(g.p); g.wait = 0.3 + k * 0.27 + g.wait * 0.18; g.clip = g === left ? 'g_open' : pool[Math.floor(g.a * pool.length)]; done.push(look(g.clip)); if (g === left) g.wait = Math.min(g.wait, 0.7); was.shift(); was.push(g.clip); w.mood = g.clip === 'g_open' ? 'angry' : g.clip === 'sink' ? 'pain' : 'sad'; if (k % 3 === 2) w.to = L[k - 1].p; });
    if (gk) { const pool = this.griefs(gk); gk.to = left?.p ?? (why === 'own' ? own : null); gk.wait = gk.to ? 1.2 + gk.wait * 0.4 : (toll === 'late' ? 1.9 : 1.5) + gk.wait * 0.9; gk.clip = pool[Math.floor(gk.a * pool.length)]; }
    const hurt = why === 'own' ? L[0] : left ? null : gk, by = L.find((g) => g.k && g !== left); if (by && hurt && gap(by.p, hurt.p) < 20) { by.to = hurt.p; this.mind(by.p).on = true; }
    const cap = L.find((g) => g.p.idx === CAPTAIN), asks = L.find((g) => g.k > 1 && g !== cap && g !== left && g !== by); if (!cap || cap.k < 2 || cap === left || cap === by || !asks || toll === 'lost') return;
    this.mind(asks.p).to = cap.p; if (!CLIPS[asks.clip]?.up) asks.clip = WALKING[asks.clip] ?? asks.clip; cap.clip = toll ? 'g_shout' : 'g_clap'; cap.wait += 0.4; const w = this.mind(cap.p); w.to = asks.p; w.mood = 'shout';
  }
  /** what a man of the other side may do about it */
  private griefs({ p, k }: Guest) { const { why, toll } = this; return p.idx ? (p === this.tale.unlucky ? ['handshead'] : GRIEF[toll][k ? (k < 4 ? 1 : 2) : 0]) : toll === 'lost' ? GUARD.loose : toll && why !== 'spill' ? [...GUARD[why], 'sink'] : GUARD[why]; }
  /** What he does when it gets to him. That is not always when he was meant to: the match may have held him until now. If anybody on the pitch has just begun the same, or two of his own are in the middle of it, he does something else of his own */
  private grieve(g: Guest) {
    const does = (q: Pl, c: string) => q !== g.p && !q.off && q.state === 'emote' && look(bare(q)) === look(c), echo = (c: string) => this.S.ps.some((q) => q.t < ECHO && does(q, c)) || this.sad.filter((o) => does(o.p, c)).length > 1; if (!g.clip || !echo(g.clip)) return g.clip;
    return [...this.griefs(g), ...SPARE].map((c) => (g.did ? WALKING[c] ?? c : c)).find((c) => c && !echo(c)) ?? g.clip;
  }
  /** somebody has a scene of his own now, once */
  leave(p: Pl) { this.solo = p; this.minds.delete(p.id); if (this.pal?.p === p) this.pal = null; for (const L of [this.glad, this.sad]) { const i = L.findIndex((g) => g.p === p); if (i >= 0) L.splice(i, 1); } }
  private solo: Pl | null = null;
  /** The friend who is there, or will be in a moment, and stands more beside the scorer than behind him */
  private beside() {
    const { h } = this; let to: Guest | null = null, most = -0.6; for (const g of this.glad) { const c = Math.cos(this.base + g.a - h.face); if (g.r === 0 && c > most && gap(g.p, h) < this.near + 2.5) { most = c; to = g; } }
    return to;
  }
  /** How he does something that has a side to it: for that friend, on the side of his place, because on the way there he may still come round from the other. Behind his shoulder nobody has anything of it: then it is for the stand behind the lens */
  private towards(clip: string) { const { h } = this, g = this.beside(), a = g ? wrapPi(this.base + g.a - h.face) : Math.PI; return clip + (Math.abs(a) < SIGHT ? (a > 0 ? '_M' : '') : this.lens(h)); }
  private lens(p: Pl) { const { h, base } = this; return hand(p, h.x - Math.sin(base) * 4, h.z - Math.cos(base) * 4); }
  /** metres to the next man, whoever it is, at the nearest moment of the next T seconds */
  private room(p: Pl, T = 0) { let m = 99; for (const q of this.S.ps) if (q !== p && !q.off) { const x = q.x - p.x, z = q.z - p.z, vx = q.vx - p.vx, vz = q.vz - p.vz, t = clamp(-(x * vx + z * vz) / (vx * vx + vz * vz || 1), 0, T); m = Math.min(m, hypot(x + vx * t, z + vz * t)); } return m; }
  /** How far from him they run past him. The scorer takes more room if he slides or jumps, but never so much that the first row stands in it */
  private reach(q: Body, p: Pl) { return POSTS.includes(q) ? PAST : (q === this.h && p === this.pal?.p && this.ready && !this.runs && !LOW.test(this.h.clip)) || this.sad.some((g) => g.p === p && g.to === q) ? 0.9 : q === this.h ? Math.min(this.near - 0.2, 1.6) : p.team !== this.h.team && this.glad.some((g) => g.p === q) ? TELLS.PASS : ROOM; }
  /** He wants to go wx, wz and has l metres to go: as he sees the others move now, he goes round whoever he would come too close to on the way */
  private round(p: Pl, wx: number, wz: number, l: number) {
    const ahead = Math.min(0.45, l / Math.max(1, hypot(p.vx, p.vz))); let top = Math.max(0.5, hypot(wx, wz)); [p.wx, p.wz] = outside(p, wx, wz, l);
    for (const q of this.bodies) {
      const x = q.x - p.x, z = q.z - p.z; if (q === p || q.off || (q === this.h && this.runs && this.lane.has(p.id)) /* he makes way for him already. From behind he goes past him like past anybody */ || Math.abs(x) > 6 || Math.abs(z) > 6) continue;
      const vx = p.vx - q.vx, vz = p.vz - q.vz, t = clamp((x * vx + z * vz) / (vx * vx + vz * vz || 1), 0, ahead), mx = x - vx * t, mz = z - vz * t, d = hypot(mx, mz), free = this.reach(q, p); if (d >= free) continue;
      const k = 1.1 * (1 - d / free), [ox, oz] = d > 0.05 ? [mx / d, mz / d] : [z / (hypot(x, z) || 1), -x / (hypot(x, z) || 1)]; p.wx -= ox * k; p.wz -= oz * k;      // straight at him: past him on one side
    }
    if (p !== this.h && this.clears(p)) top = Math.max(top, 1.3);
    // nobody is run into: he goes at him no faster than he can stop in front of him. hits = 0..1, the less the further he misses him: on the edge he would waver otherwise
    for (const q of this.bodies) {
      const x = q.x - p.x, z = q.z - p.z, d = hypot(x, z) || 1, c = (p.wx * x + p.wz * z) / d; if (q === p || q.off || c <= 0) continue;
      const near = this.reach(q, p) - 0.2, miss = Math.abs(p.wx * z - p.wz * x) / hypot(p.wx, p.wz), hits = clamp(Math.max(1 - (d - near) / 0.2, 3 - (3 * miss) / near), 0, 1);
      const most = (Math.sqrt(2 * STOPS * Math.max(0, d - near)) + Math.max(0, q.vx * x + q.vz * z) / d) / PACE, k = (hits * Math.max(0, c - most)) / d; p.wx -= x * k; p.wz -= z * k;
    }
    const v = hypot(p.wx, p.wz); if (v > top) { p.wx *= top / v; p.wz *= top / v; }
  }
  /** how the run of the scorer ends: so many metres before his place, or after so many seconds at the latest */
  private get halt(): [number, number] { return STANDS.test(this.clip) ? [2, this.pal ? 0.7 /* he waits for him */ : 1.05] : [1.2, 1.25]; }
  /** seconds he runs on at most. After a diving header he only gets up when it is long over: a few steps he runs all the same, or he would let go with his face to the net. Whoever lets go standing has to come to rest after them, so he takes fewer: the lens has waited for him all that time */
  private left(until: number) { const up = this.t - this.free; return (up < until ? until : up + (STANDS.test(this.clip) ? 0.19 : 0.28)) - this.t; }
  /** metres of his run that are still before him */
  private get onward() { const { h } = this, [short, until] = this.halt; return this.on ? 0 : Math.max(0, Math.min(hypot(this.x - h.x, this.z - h.z) - short, this.left(until) * RUN)); }
  /** Where the scorer will be in T seconds: he runs his way to its end and brakes there, or slides on. As long as the match still has him, only what is left of the time for it counts */
  private soon(T: number): [number, number] {
    const { h, on } = this, dx = this.x - h.x, dz = this.z - h.z, l = hypot(dx, dz) || 1, v = hypot(h.vx, h.vz), run = this.onward, v0 = on ? v : h.state === 'emote' ? RUN : 0;
    const b = LOW.test(this.clip) ? SLIDES : BRAKES, t = clamp(T - run / RUN, 0, v0 / b), d = Math.min(T * RUN, run) + v0 * t - (b * t * t) / 2; return on ? [h.x + (h.vx / (v || 1)) * d, h.z + (h.vz / (v || 1)) * d] : [h.x + (dx / l) * d, h.z + (dz / l) * d];
  }
  /** he is on his run, or about to begin it, or slides, or is still carried on by his leap: nobody turns him now. Once he stands, a push does not count */
  private get runs() { const { h, back, on, out } = this; return back || on ? hypot(h.vx, h.vz) > CALM && (back || !out || LOW.test(h.clip) || LEAPS.test(h.clip)) : true; }
  /** on which side of the scorer's way a friend lets him by, 1 = left: he does not change his mind */ private lane = new Map<number, 1 | -1>();
  /** His way belongs to the scorer. Whoever he is about to meet on it keeps to one side of it, clear of him by then, and turns in behind him when he has gone by. True = he has to go elsewhere for that than he wants to */
  private clears(p: Pl) {
    const { h, lane, back } = this, a = this.heads, ux = Math.sin(a), uz = Math.cos(a), x = p.x - h.x, z = p.z - h.z, far = x * ux + z * uz, off = x * uz - z * ux, free = this.reach(h, p), [ex, ez] = this.soon(3), left = back ? 99 : (ex - h.x) * ux + (ez - h.z) * uz;
    const now = hypot(h.vx, h.vz), v = back || this.on ? now : RUN, T = far / Math.max(0.5, v - p.vx * ux - p.vz * uz), meets = Math.min(far, v * T) /* nearer than he is now if he comes the other way */; if (!this.runs || far < -0.2 || meets > left + free || T > COMES) { lane.delete(p.id); return false; }
    // The side where he would come to a halt now, if he gets clear of him there. At a sprint he may not: then he goes on, and is across in front of him sooner. soon = seconds until the scorer is there, who may only just have begun to run, then = where that finds him as he runs now
    const goes = p.vx * uz - p.vz * ux, soon = Math.max(0, far) / Math.max(0.5, (v + now) / 2 - Math.min(0, p.vx * ux + p.vz * uz)), then = off + goes * soon, stays = off + (goes * Math.abs(goes)) / 2 / STOPS < 0 ? -1 : 1, k = lane.get(p.id) ?? (stays * then + (STOPS * soon * soon) / 2 > free ? stays : then < 0 ? -1 : 1);
    // by then he has to be clear of him there: so fast he goes that way, or may come from it
    const least = (free - k * off) / Math.max(T, 0.1) / PACE, by = k * Math.min(least, 1.4), to = p.wx * ux + p.wz * uz, on = Math.max(to, least > 0.6 ? Math.min(least - 0.6, 0.6) : (least - 0.6) * 4) /* not at him while he is in his way: the tighter it gets, the more he runs on ahead of him */, cut = Math.min(1, 1.4 / (hypot(on, by) || 1));
    lane.set(p.id, k); if (k * (p.wx * uz - p.wz * ux) >= least) return false; p.wx = (ux * on + uz * by) * cut; p.wz = (uz * on - ux * by) * cut; return true;
  }
  /** The way of a friend to his place, a = on which side of the scorer, r = metres from him. He does not run after him: he goes where that place will be when he can be there. Taken for as fast as the scorer, everybody finds one such moment */
  private way(p: Pl, a: number, r: number): [number, number] {
    const sx = Math.sin(a) * r, sz = Math.cos(a) * r, to = (T: number): [number, number] => { const [x, z] = this.soon(T); return [clamp(x + sx, -EDGE, EDGE) - p.x, z + sz - p.z]; }; let lo = 0, hi = 2;
    for (let i = 0; i < 10; i++) { const T = (lo + hi) / 2, [dx, dz] = to(T); if (hypot(dx, dz) > T * RUN) lo = T; else hi = T; } return to(hi);
  }
  /** how fast a friend comes at most, as a wish: at a run, after a late goal with all he has */
  private get haste() { return this.late ? 1.42 : 1.32; }
  /** the scorer runs with his arms out, or will as soon as he is up again */
  private get soars() { return !!this.run && !this.out && !this.pal; }
  /** arms out like an aeroplane on the way: one at a time, the scorer before all others, and only where nobody is in reach of them */
  private flies(p: Pl, l: number, room: number) { return l > 5 && p.id % 3 === 0 && !this.soars && room > (p.clip === 'wings' ? 1.4 : 2) && !this.glad.some((g) => g.p !== p && g.p.clip === 'wings'); }
  /** What he does next: his turn in the list, but nothing the scorer or a friend near him is in the middle of, not the same twice running, and nothing wide in a crowd. If every one of them is taken, the one that was begun the longest ago; only the clapping, with both hands up all the time, is never done by two */
  private next(g: Guest) {
    const L = this.late ? LATE : HAPPY, near = [this.h, ...this.glad.map((q) => q.p)].filter((p) => p !== g.p && (p.t < ECHO /* nor what anybody begins just now */ || hypot(p.x - g.p.x, p.z - g.p.z) < 8)), opens = this.on && !this.out ? this.clip : '' /* the scorer comes to a halt and is about to let go */;
    const age = (k: number) => (L[k] === opens ? 0 : Math.min(L[k] === g.clip ? ECHO : 99, ...near.filter((p) => bare(p) === L[k]).map((p) => p.t)));
    const tight = this.room(g.p, 0.5) < ROOM, turn = [0, 1, 2, 3].map((k) => (g.n + k) % 4).filter((k) => L[k] !== 'clapup' || age(k) === 99), k = turn.find((k) => age(k) === 99 && !(tight && WIDE.test(L[k]))) ?? turn.reduce((a, b) => (age(b) > age(a) ? b : a)); g.n = k + 1; return (g.clip = L[k]);
  }
  /** his other hand has something to do: the one that is not on the side of q */
  private spare(p: Pl, q: { x: number; z: number }) { return hand(p, q.x, q.z) ? '' : '_M'; }
  /** The scorer after his first shout, if there is somebody to thank: he points at him, they meet, and with the man at his side he shows the stand his fist. Whoever is still on his way gets open arms, and another sign after that */
  private thank(q: Guest) {
    const { h } = this, d = gap(q.p, h), c = bare(h), go = (n: number, clip: string) => { this.scene = n; h.clip = clip; h.t = 0; }, meet = d < MEET && q.r >= 0; switch (this.scene) {
      case 0: if (done(h) || ((d < 14 || (this.first && c === 'roar') /* one roar, however far that man still has to come */) && h.t > this.enough(c))) { if (meet && this.shown) go(2, 'p_fist' + this.spare(h, q.p)); else go(1, ''); } break;
      case 1: if (meet && this.shown && h.t > 0.35) go(2, 'p_fist' + this.spare(h, q.p)); else if (h.t > 1.3) go(3, 'hug' + hand(h, q.p.x, q.p.z)); break;
      case 3: if (meet && h.t > 1) go(2, 'p_fist' + this.spare(h, q.p)); else if (done(h)) go(1, ''); break;
      case 2: if (done(h)) { go(4, 'badge'); this.near = Math.min(this.near, 1.5); q.r = CLOSE + 0.04 - this.near; } break;
      default: if (done(h)) go(4, c === 'badge' ? 'p_fist' + this.spare(h, q.p) : 'badge');
    }
  }
  /** how long his own moment lasts when somebody is waiting for him, seconds of what he does */
  private enough(clip: string) { return this.late && clip === 'roar' && !this.first ? 1.6 : ENOUGH[clip] ?? 99; }
  /** The scorer has time for the man he owes it to, or will have when that one has made his last step up to him. Until then he jumps, turns over or throws out his arms, and that man stays as clear of him as all the others */
  private get ready() { const { h } = this; return this.scene > 0 || (this.out && h.t > this.enough(bare(h)) - STEP); }
  /** he has pointed at him, long enough to be seen; for how long his arm has been out */ private shown = false; private hold = 0; /** seconds since the match has let go of him, and he stands still for it: on his way he would have him behind his back */ private free = 0; private halts = false; /** he has stopped for it before he let go: then he leaves it at one roar */ private first = false; /** from which side of him that man comes up to him then, radians, null = he goes to his place */ private comes: number | null = null;
  /** there is somebody to thank, he has not done it yet, and there is time for it */
  private owes() { return !!this.pal && !this.shown && this.free < THANKS.WAIT; }
  /** Arm out towards somebody, as long as that is a way an arm goes and he is not beside him already. Which one is made up while both hang down */
  private point(p: Pl, q: Pl, want: boolean, dt: number) { const w = this.mind(p), a = away(p, q), one = a > 0 ? 0 : 1; if (w.up <= 0) w.one = one; w.up = clamp(w.up + (want && Math.abs(a) < (w.up > 0 ? THANKS.REACH : THANKS.BEGIN) &&(!this.shown || gap(p, q) > MEET) && (one === w.one || Math.abs(a) < 0.6) ? 5 : -5) * dt, 0, 1); }
  /** A hand on a shoulder: the one on the side to which that man looks, so that his face stays free. It lies there and pats twice. low = metres further down */
  private touch(p: Pl, q: Pl, want: boolean, held: number, dt: number, low = 0) { const w = this.mind(p); if (w.up <= 0) w.one = wrapPi(q.face - p.face) > 0 ? 0 : 1; w.up = clamp(w.up + (want ? 4 : -4) * dt, 0, 1); w.pat = 0.035 * Math.max(0, Math.sin((held - 0.3) * 11)) * (held > 0.3 && held < 1.4 ? 1 : 0) - low; }
  /** what the scorer does with his eyes, and with the arm that says: it was you */
  private regard(dt: number) {
    const { h, back } = this, pal = this.pal?.p ?? null, w = this.mind(h), c = CLIPS[h.clip], over = back && this.out && this.t > 1.5; w.ahead = 1.7; w.gaze = !c || c.up ? 1 : pal && h.clip.startsWith('hug') ? 0.5 : 0; if (w.up <= 0) w.to = over ? null : pal ?? (this.out && !back ? this.beside()?.p ?? null : null); if (!pal) return;
    this.hold = w.up > 0.96 ? this.hold + dt : 0; if (this.hold > THANKS.SEEN || (this.halts && gap(h, pal) < MEET) /* he stands in front of him: nobody points at him now */) this.shown = true; const now = this.scene === 1 || (!this.shown && h.clip === 'kneeslide' && h.t > 1.35) /* from his knees, once he has come to rest */;
    if (this.scene === 1 || this.halts) { const a = this.behind(pal), m = Math.abs(a) - (this.halts ? THANKS.FRONT : THANKS.SIDE); if (m > 0) h.face += Math.sign(a) * Math.min(m * 5, 4) * dt; } this.point(h, pal, now || (this.t > 0.3 && !this.out && (!back || this.t < 1.15 || !this.shown)), dt);
  }
  /** He is told that there is no time, or knows himself that it changes little: back to the middle, with a fist on the way. If the man whose pass it was is behind him then, he points at him first */
  private home() {
    const { h, s } = this, pal = this.pal?.p, dx = -h.x, dz = h.z * -0.6, l = hypot(dx, dz) || 1, rush = this.tale.mood === 'hurry'; this.halts = this.stays;
    const v = h.x * s > 4 && !this.halts ? (rush ? 0.98 : 0.5) / l : 0; h.wx = h.wz = 0; if (v) this.round(h, dx * v, dz * v, l);      // a rival or his keeper may still stand there
    if (!this.out) { h.clip = ''; if (this.t > (pal ? 1.2 : 0.5) && !this.owes()) { this.out = true; h.clip = this.clip + (this.lens(h) ? '' : '_M'); h.t = 0; } } else if (h.clip && done(h)) { h.clip = ''; h.t = 0; } else if (!h.clip && rush && !this.scene && h.t > 0.45) { this.scene = 4; h.clip = 'g_clap'; h.t = 0; }
  }
  /** and the others with him, each to his own place in their half and at his own pace */
  private regroup(g: Guest, dt: number) {
    const { s, h } = this, p = g.p, rush = this.tale.mood === 'hurry', w = this.mind(p), dx = -s * (2 + ((g.k * 5) % 14)) - p.x, dz = p.z * -0.2, l = hypot(dx, dz) || 1, v = (rush ? 1.04 - (g.k % 5) * 0.05 : 0.5 - (g.k % 4) * 0.04) / l; w.ahead = 1.6; w.gaze = 1; w.to = this.t < 1.1 + g.k * 0.12 ? h : null;
    if (p.idx && -dx * s > 1.5) this.round(p, dx * v, dz * v, l); else if (hypot(p.vx, p.vz) < CALM) turn(p, h, dt);
    if (!g.did && this.t > g.wait + 0.3 + g.k * 0.23) { g.did = 1; const c = (rush ? URGE : NOD)[g.k % 6]; p.clip = c && c + (p.id % 2 ? '_M' : ''); p.t = 0; } else if (p.clip && done(p)) p.clip = '';
  }
  /** The man whose pass it was: open arms on his last metres, then up to the side of the scorer as soon as that one has time for him, and a hand on his shoulder */
  private meet(g: Guest, dt: number) {
    const { h, scene } = this, p = g.p, d = gap(p, h), b = this.behind(p);
    // that one is turning round to him: straight up to where his arm will be then, on the side away from the lens. After his place he would only run in circles, so he takes it up from there, step by step
    if (this.halts) this.comes = h.face + Math.sign(b) * Math.max(0, Math.abs(b) - THANKS.FRONT) - this.side * THANKS.FRONT; else if (this.comes !== null) this.comes = dampAngle(this.comes, h.face + Math.PI + this.side * 0.55 + g.a, 3, dt);
    const a = this.comes ?? this.base + g.a, r = this.ready ? CLOSE : this.near, dx = h.x + Math.sin(a) * r - p.x, dz = h.z + Math.cos(a) * r - p.z, l = hypot(dx, dz) || 1, full = !!CLIPS[p.clip] && !CLIPS[p.clip].up, there = scene > 0 && d < CLOSE + 0.1; p.wx = p.wz = 0; if (full && !scene && !done(p)) return; if (full || (p.clip && done(p))) p.clip = '';
    if (!there && l > (g.run || r === CLOSE ? 0.14 : 0.4)) { const v = Math.min(this.haste, 0.1 + l * 0.5) / l; g.run = true; this.round(p, dx * v, dz * v, l); if (!g.did && d < 7.5 && d > 2.5 && this.room(p, 0.5) > ROOM /* not into the face of the man he runs past */) { g.did = 1; p.clip = 'g_open'; p.t = 0; } }
    else { g.run = false; turn(p, h, dt, 6); if (!scene && !p.clip && g.did < 2 && hypot(p.vx, p.vz) < CALM) { g.did = 2; p.clip = 'g_clap'; p.t = 0; } }
    const want = scene === 2 && d < FULL && h.t < 1.5 && hypot(p.vx, p.vz) < 0.7; if (want) { p.clip = ''; g.held += dt; } this.touch(p, h, want, g.held, dt);
  }
  /** A rival who is in the scorer's way, right next to him or between him and the man he points at takes a step or two out of it, the short way. True as long as he is on it */
  private yields(g: Guest) {
    const { h, base, scene } = this, p = g.p, x = p.x - h.x, z = p.z - h.z, more = g.run ? YIELD.MORE : 0, q = scene === 2 || scene === 4 ? null : this.pal?.p; g.run = false; if (this.t < YIELD.REACT || hypot(x, z) > 6) return false; let most = 0, ox = 0, oz = 0;
    /** from the scorer sx, sz metres on: how far he is off it, and which way is out */
    const off = (sx: number, sz: number, need: number) => {
      const l = hypot(sx, sz), long = l > 0.6, ux = long ? sx / l : 0, uz = long ? sz / l : 0, on = clamp(x * ux + z * uz, 0, l), dx = x - ux * on, dz = z - uz * on, d = hypot(dx, dz) || 0.01, short = 1 - d / need; if (short <= most) return; most = short;
      if (on > 0) { const a = x * uz - z * ux, k = (Math.abs(a) > 0.2 ? a : Math.sin(base) * uz - Math.cos(base) * ux /* in the middle of it: to the side away from the lens */) < 0 ? -1 : 1; ox = uz * k; oz = -ux * k; } else { ox = dx / d; oz = dz / d; }
    };
    off(h.vx * YIELD.AHEAD, h.vz * YIELD.AHEAD, YIELD.NEAR + more); if (q) { const k = Math.min(1, YIELD.SIGHT / (gap(q, h) || 1)); off((q.x - h.x) * k, (q.z - h.z) * k, YIELD.LINE + more); }
    if (most <= 0) return false; const v = Math.min(0.42, 0.2 + most * 0.35); g.run = true; this.round(p, ox * v, oz * v, 1); return true;
  }
  /** One of those who have let it in. First he stops and looks: at the ball, or at a man beside him. Then it gets to him, and at last he goes back, his eyes on the grass. Whoever has made way for the scorer does not turn back to him. g.n = 0 he looks, 1 his hands, 2 on his way, 3 he goes to somebody it has hit harder */
  private sorrow(g: Guest, dt: number) {
    const { S, s } = this, p = g.p, w = this.mind(p), by = this.sad.find((o) => o.p.idx && o.to === p && o.n === 3 && gap(o.p, p) < COMFORT.BESIDE), eyes = by && by.held > COMFORT.EYES && Math.abs(away(p, by.p)) < COMFORT.SIDE ? by.p : null; p.wx = p.wz = 0; if (!p.idx) { this.keeper(g, dt, !!by, eyes); return; }
    const q = g.to, goes = g.n !== 3 && w.up <= 0 && !LOW.test(p.clip) && !this.sad.some((o) => o.to === p && o.n === 3 && o.held > 0) && this.yields(g);
    if (goes) { g.did = 1; g.clip = WALKING[g.clip] ?? g.clip; if (CLIPS[p.clip] && !CLIPS[p.clip].up && !lowers(p)) p.clip = WALKING[p.clip] ?? ''; w.to = null; w.ahead = 0.4; w.mood = 'sad'; }
    const v = hypot(p.vx, p.vz), c = CLIPS[p.clip]; w.gaze = !c || c.up ? 1 : p.clip.startsWith('handship') ? 0.7 : 0; if (g.n < 2 && !g.did && this.t > 0.15 && v < CALM && (!c || c.up)) turn(p, w.to ?? S.ball, dt); if (g.n !== 3 && w.up > 0) this.touch(p, q!, false, 9, dt, COMFORT.DOWN);
    if (!g.n && this.t > g.wait) { if (q) { g.n = 3; w.to = q; } else if (p.t > TELLS.RISEN && (v < CALM || g.did)) { g.n = 1; p.clip = this.grieve(g); p.t = 0; } } else if ((g.n === 1 || g.n === 2) && done(p)) { g.n = 2; if (!lowers(p)) p.clip = ''; }
    if (g.n === 2) { w.to = w.up > 0 ? w.to : null; w.ahead = 0.4; w.mood = 'sad'; if (!goes && p.x * s > 5 && !(g.did && (p.x - this.h.x) * s > 0 && gap(p, this.h) < 3) /* not back past the scorer */ && !this.sad.some((o) => o.to === p && o.n !== 2)) { this.round(p, -s * (0.15 + (p.id % 5) * 0.02), Math.sin(p.id * 2.4) * 0.08, 3); const l = hypot(p.wx, p.wz); if (l > TELLS.HOME) { p.wx *= TELLS.HOME / l; p.wz *= TELLS.HOME / l; } } }
    if (eyes) w.to = eyes;
    if (g.n === 3 && q) {
      const d = gap(p, q), up = q.state === 'emote' && !LOW.test(q.clip), r = up ? CLOSE : 1.45, l = d - r, want = up && d < COMFORT.REACH && v < 0.7; if (l > (g.run ? 0.05 : up ? COMFORT.REACH - CLOSE : 0.3)) { const k = Math.min(0.62, 0.1 + l * 0.45) / d; g.run = true; this.round(p, (q.x - p.x) * k, (q.z - p.z) * k, l); } else { g.run = false; turn(p, q, dt); }
      if (want) g.held += dt; this.touch(p, q, want && g.held < 1.6, g.held, dt, COMFORT.DOWN); if (g.held >= 1.6 || this.t > g.wait + 6) g.n = 2;
    }
  }
  /** The keeper. Until he is back on his feet his eyes are with the ball, and with one he could not get they stay there. g.to = whom he has something to say to: g.n = 3 he comes out towards him, then he points at the man who had left the scorer alone, or claps for the one who has put it in himself. friend = somebody is with him */
  private keeper(g: Guest, dt: number, friend: boolean, eyes: Pl | null) {
    const { why } = this, p = g.p, w = this.mind(p), q = g.to, begin = (clip: string, mood: Wits['mood']) => { g.n = 1; p.clip = clip; p.t = 0; w.mood = mood; };
    if (!g.n && this.t > g.wait && p.t > (q ? TELLS.RISEN : TELLS.LOOKS)) { if (q && !friend) g.n = 3; else { const c = friend ? 'handship' : this.grieve(g); begin(c, c === 'sink' ? 'pain' : c === 'handshead' ? '' /* first the shock */ : 'sad'); } }
    else if (g.n === 3 && q) {
      const d = gap(p, q) || 1, k = TELLS.PACE / d; g.held += dt; if (g.held < TELLS.TURN || (g.held < TELLS.GIVES && Math.abs(away(p, q)) > TELLS.FRONT)) this.round(p, (q.x - p.x) * k, (q.z - p.z) * k, d);
      else if (why === 'own') begin('g_clap', 'calm'); else begin(d > TELLS.CLOSE ? 'g_point' + hand(p, q.x, q.z) : 'g_open', 'angry');
    } else if (!g.n && !q && this.t - p.t > TELLS.RISEN /* he has just got up */ && Math.abs(away(p, this.S.ball)) > TELLS.BACK) { const b = this.S.ball, d = gap(p, b) || 1, k = TELLS.PACE / d; this.round(p, (b.x - p.x) * k, (b.z - p.z) * k, d); }
    else if ((g.n === 1 || (g.n === 2 && p.clip)) && done(p)) { const points = p.clip.startsWith('g_point'); if (!points) { g.n = 2; w.mood = 'sad'; } if (!lowers(p)) { p.clip = points ? 'g_open' : ''; p.t = 0; } }
    const tells = !!q && (g.n === 3 || g.n === 1), points = tells && p.clip.startsWith('g_point'), to = tells ? q : g.n ? eyes : null /* the ball first */, most = tells ? 1 : to ? 0.5 : g.n === 1 && why === 'beaten' ? 1 : 0; if (to) w.to = to; w.gaze += clamp(most - w.gaze, -2 * dt, 2 * dt); if (!w.gaze) w.to = null;
    if (q) this.point(p, q, points && p.t < 0.85, dt); if (points && p.t > 0.4) this.owns(q!, p);
  }
  /** he has seen whom the keeper means: a hand goes up, if they are free by now */
  private owns(p: Pl, gk: Pl) { const g = this.sad.find((o) => o.p === p); if (g?.n !== 2 || p.clip || p.state !== 'emote') return; const w = this.mind(p); g.n = 1; p.clip = 'p_sorry'; p.t = 0; w.to = gk; }
  /** once per step of the simulation */
  step(dt: number) {
    const { S, h, solo, back, pal } = this; if (this.pause > 1e-6) { this.pause -= dt; for (const p of S.ps) if (!p.off && mine(S, p)) p.wx = p.wz = 0; return; }
    if (this.t < CHOICE) this.outlook = this.look(); this.t += dt; if (solo&& solo.state === 'emote' && done(solo) && !lowers(solo)) solo.clip = '';
    if (mine(S, h)) { if (back) this.home(); else this.lead(); this.regard(dt); this.free += dt; }
    this.base = dampAngle(this.base, h.face + Math.PI + this.side * 0.55, 3, dt);
    if (!back) { const L = this.glad.filter((g) => g.r >= 0 && g !== pal && (g.run || done(g.p)) && this.t - g.moved > KEEP); if (L.some((g) => g.run)) this.sort(L, ...this.soon(2), 1); }      // on the way it turns out who is there first
    for (const g of this.glad) {
      const p = g.p; if (!mine(S, p)) continue; p.wx = p.wz = 0; if (back) { this.regroup(g, dt); continue; }
      if (!g.run && this.clears(p)) { if (CLIPS[p.clip] && !CLIPS[p.clip].up) p.clip = ''; continue; }      // he stands in the way: a step or two aside
      const ran = g.run; if (g === pal && g.r >= 0 && this.scene < 4 && (this.scene || !LOW.test(h.clip))) { if (this.t >= g.wait) this.meet(g, dt); } else this.join(g, dt);
      if (g.run) this.steady(g, ran, dt);
    }
    for (const g of this.sad) if (mine(S, g.p)) this.sorrow(g, dt);
  }
  /** On his way a friend turns off with some weight, but he brakes at once, and out of the way of the scorer he gets quickly. ran = he has been on his way already */
  private steady(g: Guest, ran: boolean, dt: number) {
    const p = g.p, v = hypot(p.wx, p.wz), k = 1 - Math.exp(-dt * (this.lane.has(p.id) ? 4 : 1) * LEGS); if (!ran) { g.wx = p.vx / PACE; g.wz = p.vz / PACE; }
    g.wx = lerp(g.wx, p.wx, k); g.wz = lerp(g.wz, p.wz, k); const less = Math.min(1, v / (hypot(g.wx, g.wz) || 1)); p.wx = g.wx * less; p.wz = g.wz * less;
  }
  /** A rival right in front of him may still lie there, or not have seen him yet: he runs past him, on the side to which that one does not step out (yields). ux, uz = his way, > 0 = to the left of it */
  private dodge(ux: number, uz: number) {
    const { h, base } = this; let by = 0, next = 1.8; for (const { p } of this.sad) {
      const x = p.x - h.x, z = p.z - h.z, far = x * ux + z * uz, off = x * uz - z * ux; if (p.off || far < 0 || far > next || Math.abs(off) > YIELD.NEAR) continue;
      next = far; by = ((Math.abs(off) > 0.2 ? off : Math.sin(base) * uz - Math.cos(base) * ux) < 0 ? 1 : -1) * Math.min(0.7, (YIELD.NEAR - Math.abs(off)) * 1.5);
    }
    return by;
  }
  /** the scorer: a few metres on the run, then he lets go. If he had the man whose pass it was behind his back all the way, he turns round while he brakes and points at him first */
  private lead() {
    const { h } = this, dx = this.x - h.x, dz = this.z - h.z, l = hypot(dx, dz) || 1, stands = STANDS.test(this.clip), [short, until] = this.halt, lost = this.owes() && this.mind(h).up <= 0 && Math.abs(away(h, this.pal!.p)) > THANKS.BEGIN; if (l < short || (stands && lost ? this.t > THANKS.STOP /* he is behind him: no further */ : this.left(until) < 0)) this.on = true;
    const v0 = hypot(h.vx, h.vz), stops = stands && this.on && !this.out && v0 < THANKS.BRAKE && this.owes(); this.first ||= stops; this.halts = stops && gap(h, this.pal!.p) >= MEET; if (stops && !this.halts) this.shown = true; /* he is with him already: nothing to wait for */ if (this.on && !this.out && (!stands || (!this.halts && (v0 < CALM || (this.first && this.t > 1.6) /* he has stopped, but somebody leans on him */)))) { this.out = true; h.clip = this.clip === 'roar' ? this.towards('roar') : this.clip === 'fistpump' ? 'fistpump' + this.lens(h) /* the fist that stays down would be in front of his face on that side */ : this.clip; h.t = 0; }
    if (!this.on) { const ux = dx / l, uz = dz / l, by = this.dodge(ux, uz); h.wx = ux * 1.25 + uz * by; h.wz = uz * 1.25 - ux * by; } else { const v = Math.min(v0 / PACE /* on the turf nobody gets faster */, h.clip === 'kneeslide' ? Math.max(0, 1 - h.t * 0.75) * 1.3 : h.clip === 'belly' ? Math.max(0, 1 - h.t * 0.66) * 1.4 : 0); h.wx = Math.sin(h.face) * v; h.wz = Math.cos(h.face) * v; }
    if (this.run && !this.out && (this.room(h, ARMS) < 1.4 || this.t - this.free >= until /* only just up again: out and straight back in would be a twitch */)) this.run = ''; /* his arms come in before they hit somebody he runs past, and stay in */ if (!this.out) h.clip = this.pal ? '' /* he needs his arm to point */ : this.run; else if (this.pal) this.thank(this.pal); else { const roar = h.clip.startsWith('roar'), enough = roar && !this.late && h.t > AGAIN && h.t < AGAIN + 0.1 && this.beside(); if (enough || done(h)) { h.clip = this.towards(roar || !h.clip.startsWith('hug') ? 'hug' : 'roar'); h.t = 0; } }
  }
  /** a friend: to his place around the scorer, or where he stands if it is too far, and one gesture after the other */
  private join(g: Guest, dt: number) {
    const { h } = this, p = g.p, w = this.mind(p), full = !!CLIPS[p.clip] && !CLIPS[p.clip].up; w.gaze = full ? 0.6 : 1; if (w.on && w.up > 0) this.touch(p, h, false, 9, dt); p.wx = p.wz = 0; if (this.t < g.wait) return;
    const [dx, dz] = this.way(p, this.base + g.a, this.near + g.r), l = hypot(dx, dz), room = this.room(p);
    if (g.r > -1 && l > (g.run || (room < TOUCH && done(p)) ? 0.35 : 1.1)) {
      const v = (Math.min(this.haste, 0.32 + l * 0.44, Math.sqrt(2 * STOPS * l) / PACE /* he does not overrun his place */) * (2 - g.pace)) / l; this.round(p, dx * v, dz * v, l);
      if (l > 1.1 || room < TOUCH || p.wx * dx + p.wz * dz > 0.15 * l) { g.run = true; const c = this.flies(p, l, this.room(p, ARMS)) ? 'wings' : ''; if (p.clip !== c) { p.clip = c; p.t = 0; } return; } p.wx = p.wz = 0;      // the others leave him no more than this: here is good enough
    }
    g.run = false; const to = Math.atan2(h.x - p.x, h.z - p.z); p.face = dampAngle(p.face, to, 7, dt); if (p.clip !== 'wings' && !done(p)) return;
    // first he comes to a halt and turns round to him: no boot slides or twists under a gesture
    if (hypot(p.vx, p.vz) > CALM || Math.abs(wrapPi(to - p.face)) > 0.5) p.clip = ''; else { const c = this.next(g); p.clip = c === 'clapup' ? c : c + this.lens(p); p.clipRate = g.pace; p.t = 0; }
  }
}
/** what a man does about a chance that has come to nothing: a sign of his hands while the match goes on. t = seconds until it comes, d = how long his face shows it */
export interface Sigh { p: Pl; clip: string; t: number; mood: Mood; d: number }
/** Off the post, saved or wide. The man who struck it, two of his own near him and two rivals near the ball feel it, each in his own way and one after the other; whoever may still get to the ball has no hands for that (actors.ts) */
export function sighs(S: Sim, by: Pl, how: 'post' | 'save' | 'miss'): Sigh[] {
  const b = S.ball, t = how === 'miss' ? 0.06 : 0.34, near = (team: number, to: { x: number; z: number }, r: number) => S.mates(team).filter((p) => p !== by && p.idx && !p.off && gap(p, to) < r).sort((x, y) => gap(x, to) - gap(y, to)).slice(0, 2), [m, n] = near(by.team, by, 22), [q, r] = near(1 - by.team, b, 24), way = (p: Pl) => (p.id % 2 ? '_M' : '');
  const L: [Pl | undefined, string, number, Mood][] = [[by.off ? undefined : by, how === 'save' ? 'g_open' : 'g_head', 0, 'shock'], [m, how === 'save' ? 'g_head' : 'g_open', 0.34, 'sad'], [n, 'g_clap', 0.8, 'calm'], [q, how === 'save' ? 'g_point' : 'g_shout', 0.52, 'shout'], [r, how === 'save' ? 'p_fist' : 'g_point', 1.0, 'strain']];
  return L.flatMap(([p, clip, w, mood]) => (p ? [{ p, clip: /^(g_point|p_fist)/.test(clip) ? clip + way(p) : clip, t: t + w, mood, d: 1.7 }] : []));
}
/** One more face for a big goal: somebody it breaks, or the man at the other end it saves. Neither he nor what he does comes twice in a row. He turns to the pitch and begins; key = what to remember */
export function cast(S: Sim, e: Goal, last: string): { p: Pl; key: string } {
  const [who, what] = last.split(' '), foes = S.mates(1 - e.team), near = foes.filter((p) => p.idx > 0 && p.idx < 5 && !p.off).sort((a, b) => hypot(a.x - S.ball.x, a.z - S.ball.z) - hypot(b.x - S.ball.x, b.z - S.ball.z))[0], tight = Math.abs(S.score[0] - S.score[1]) < 2;
  const L: [Pl | undefined, string, number][] = e.own ? [[e.by, 'handshead', 0.2]] : [[S.gk(1 - e.team), 'pound', 0.1], [S.gk(1 - e.team), 'handship', 0.15], [near, 'handshead', 0.15], [near, 'despair', 0.1], [foes.find((p) => p.idx === 6), 'handship', 0.15], [foes.find((p) => p.idx === 6), 'handshead', 0.15], ...(tight ? [[S.gk(e.team), 'roar', 0], [S.gk(e.team), 'clapup', 0]] as [Pl, string, number][] : [])];
  const ok = L.filter(([p]) => p && !p.off && p.state !== 'dive' && p.state !== 'down' /* nobody is put on his feet for it */), fresh = ok.filter(([p, c]) => String(p!.id) !== who && c !== what), [p, clip, t] = (fresh.length ? fresh : ok.length ? ok : L)[Math.floor(luck(S, e.by, last).next() * (fresh.length || ok.length || 1))] as [Pl, string, number];
  S.resetTo(p); p.state = 'emote'; p.clip = clip; p.t = t; p.x = clamp(p.x, 1.4 - F.HX, F.HX - 1.4); p.face = Math.atan2(-Math.sign(p.x) || 1, p.z > 0 ? -0.35 : 0.35); return { p, key: p.id + ' ' + clip };
}
