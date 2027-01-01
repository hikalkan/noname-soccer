import { clamp, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import { F } from './field.ts';
import { sees, Take, type P3, type Tape } from './highlight.ts';
import { G, type Sim } from './sim.ts';
import type { Pl, Save } from './types.ts';

/*
 * A flying save that turns the ball behind for a corner is over before anybody has seen it. Now and then, while the ball is out anyway, it is shown once more: what it takes to be worth that, from where, how fast.
 * Nothing in here draws or listens, so tools/savecut.ts can play it through. app.ts gives it the time in which it would have shown a face, director.ts moves the lens (the 'replay' shot).
 */

/** Seconds of the cut. WAIT = first the ball is seen going out, LOOK = the save once more, DARK = its last moments run on under the blink that puts everybody in his place. All of it takes no longer than the face it stands in for */
export const CUT = { WAIT: 0.3, LOOK: 1.3, DARK: 0.3 };
/** So good it has to be, the second one of a match better than that, and there is no third. GAP = steps between the two */
export const BAR = 0.45, AGAIN = 0.6, MOST = 2, GAP = 60 * 45;
/** steps from his gloves to the line: any later and it was another ball that went out */
const SOON = 60 * 1.5;

// ------------------------------------------------------------------ which one
/** the man, the frame of the tape in which his gloves have the ball, which goal (sign of x), and how good it was */
export interface Stop { gk: Pl; hit: number; s: number; worth: number }
type Match = Pick<Sim, 'ball' | 'events' | 'so' | 'pk' | 'score' | 'minute'>;
/** What his arms do without him, metres: so far from the middle of him, and so high with both feet on the grass (SPAN and lift() in keeper.ts). Short of both he has neither flown nor gone up to the bar, however hard and close it came */
const SPAN = 1.5, STRETCH = 2.25;

/** 0 = one of many .. 1. Only what he has turned away with his gloves on its way into the goal, v = how it came: far from where he took off, high, just inside post or bar, close to the line, and hard. With the match open it is worth a little more, with four goals between them less */
export function worth(s: Save, v: P3, S: Pick<Match, 'score' | 'minute'>): number {
  if (!s.shot || s.again || !/^(low|mid|top|tip|high)$/.test(s.kind) || (s.out !== 'tip' && s.out !== 'parry') || v.x * s.x <= 0) return 0;
  const line = Math.max(0, F.HX - Math.abs(s.x)), t = line / Math.max(1, Math.abs(v.x)), inside = Math.min(F.GW - Math.abs(s.z + v.z * t), F.GH - (s.y + v.y * t - 0.5 * G * t * t)); if (inside < 0) return 0;
  const far = hypot(s.x - s.x0, s.z - s.z0), d = Math.abs(S.score[0] - S.score[1]); if (far < SPAN && s.y < STRETCH) return 0;
  return 0.42 * smooth(1.3, 2.7, far) + 0.24 * smooth(1.4, 2.4, s.y) + 0.2 * (1 - smooth(0.15, 1, inside)) + 0.12 * (1 - smooth(0.5, 2.5, line)) + 0.14 * smooth(15, 27, hypot(v.x, v.y, v.z)) + (d > 3 ? -0.15 : d < 2 ? 0.08 * smooth(60, 88, S.minute) : 0);
}

/** Looks on, once after every step, before its events are gone, and remembers the last save as long as nobody else has met the ball. A new one for every match */
export class Stops {
  /** how the ball flew one step ago: when a save is reported his gloves have turned it already */ private v: P3 = { x: 0, y: 0, z: 0 }; private last: Stop | null = null; private n = 0; private shown = -GAP;
  /** frame = the one of the tape that will show the end of this step */
  step(S: Match, frame: number) {
    const b = S.ball; for (const e of S.events) switch (e.e) {
      case 'save': { const s = e.gk.save, w = s && e.by && !e.caught && !S.so && !S.pk ? worth(s, this.v, S) : 0; this.last = w ? { gk: e.gk, hit: frame, s: Math.sign(s!.x), worth: w } : null; break; }
      case 'kick': case 'block': case 'touch': this.last = null; break;
      case 'set': if (e.kind !== 'corner' || b.last !== this.last?.gk || frame - this.last.hit > SOON) this.last = null; break;
    }
    this.v = { x: b.vx, y: b.vy, z: b.vz };
  }
  /** The ball has gone out for a corner: was that a save to be seen again? Whoever asks shows it */
  take(): Stop | null { const q = this.last; this.last = null; if (!q || this.n >= MOST || q.worth < (this.n ? AGAIN : BAR) || q.hit - this.shown < GAP) return null; this.n++; this.shown = q.hit; return q; }
}

// ------------------------------------------------------------------ from where
/** frames before his gloves have it, and after: his leap, and the ball on its way out */
const LEAD = 25, TAIL = 20;
/** how fast it runs while he leaps, at the touch, and when the ball goes */
const PACE = [0.85, 0.27, 0.7];
/** How near to the edge of the picture anything may come, to the side and up: the black bars take 13 % of its height. FLESH = metres around every point that belong to it, his arms go to the side */
const EDGE = [0.92, 0.8], FLESH = [0.56, 0.22];
/** the lens: radians beside the straight look at the goal, metres from him, metres above the grass, how much of the way it goes up to him, and metres to anybody else */
const SIDE = [0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2], AWAY = [6.2, 7.6, 9.2], HIGH = [0.9, 1.5, 2.4], PUSH = 0.08, ROOM = 2.3;
/** the lens begins to turn after the ball so many frames after the touch, and is there so many later */
const TURN = 2, ROUND = 15;
/** He does not stop at the touch: he flies on, and his gloves are the first of him. So many frames later they still belong to it */
const ON = 6;

/** What belongs into the picture: first the whole man from his take-off to the touch and the ball that comes, then the ball that goes and the hands it leaves. The tape knows where he was, the rest is how long he is from the ball down to his boots when he is stretched out.
 *  upright = the window is taller than wide: he fills it from side to side, and where his gloves fly on to has to be reckoned with. Any other one has room for that beside him and stays as close as it is */
function parts(T: Tape, q: Stop, from: number, to: number, upright: boolean): [P3[], P3[]] {
  const at = (f: number, y: number): P3 => { const [x, z] = T.man(f, q.gk.id); return { x, y, z }; }, b = T.ball(q.hit), m = at(q.hit, 0), l = Math.max(0.6, hypot(m.x - b.x, m.z - b.z)), boots = (y: number): P3 => ({ x: m.x + ((m.x - b.x) / l) * 0.95, y, z: m.z + ((m.z - b.z) / l) * 0.95 }), hands: P3[] = [{ ...b, y: b.y + 0.2 }, { ...b, y: Math.max(0, b.y - 0.2) }];
  const leap = [at(from, 0), at(from, 2), boots(0), boots(Math.min(1, b.y)), ...hands], way = [...hands, at(q.hit, 0.25)]; for (let f = q.hit - 5; f < q.hit + TURN + 2; f++) leap.push(T.ball(f)); for (let f = q.hit; f <= to; f++) way.push(T.ball(f));
  if (upright) { const p = at(q.hit + ON, b.y), gloves: P3 = { x: b.x + p.x - m.x, y: b.y, z: b.z + p.z - m.z }; leap.push(gloves); way.push(gloves); /* in both, so they are in it as well while the lens turns from one to the other */ } return [leap, way];
}
/** the look from e that has all of these points in it: yaw, pitch, and half the height of the picture one metre away */
function look(e: P3, L: P3[], aspect: number): [number, number, number] {
  const y0 = Math.atan2(L[0].x - e.x, L[0].z - e.z), w = L.map((p) => wrapPi(Math.atan2(p.x - e.x, p.z - e.z) - y0)), h = L.map((p) => Math.atan2(p.y - e.y, hypot(p.x - e.x, p.z - e.z))), yaw = y0 + (Math.min(...w) + Math.max(...w)) / 2, pitch = (Math.min(...h) + Math.max(...h)) / 2;
  let open = 0.2; for (const p of L) { const [x, y, d] = sees(e, yaw, pitch, 1, aspect, p); open = Math.max(open, (Math.abs(x) + FLESH[0] / (d * aspect)) / EDGE[0], (Math.abs(y) + FLESH[1] / d) / EDGE[1]); } return [yaw, pitch, open];
}
/** how much of p a man at x, z takes away from the lens, 0..1 */
function hides(e: P3, p: P3, x: number, z: number) {
  const dx = p.x - e.x, dz = p.z - e.z, l = hypot(dx, dz) || 1, a = ((x - e.x) * dx + (z - e.z) * dz) / l; if (a < 0.2 || a > l - 0.3 || lerp(e.y, p.y, a / l) > 2.05) return 0; return 1 - smooth(0.3, 0.6, Math.abs((x - e.x) * dz - (z - e.z) * dx) / l);
}
/** The save from the best place on the pitch: in front of the goal and to one side of it, so that he is seen in his full length and nobody stands in between. null = there is none */
export function film(T: Tape, q: Stop, aspect: number): Take | null {
  const from = Math.max(T.first, q.hit - LEAD), to = Math.min(T.total - 1, q.hit + TAIL), n = to - from + 1, b = T.ball(q.hit), [mx, mz] = T.man(q.hit, q.gk.id), cx = (b.x + mx) / 2, cz = (b.z + mz) / 2, long = hypot(b.x - mx, b.z - mz) || 1, tall = clamp(Math.sqrt(1.2 / aspect), 1, 1.4) /* a tall window needs more distance */, [leap, way] = parts(T, q, from, to, aspect < 1); if (n < LEAD) return null;
  let best: Take | null = null, least = 1; for (const a of SIDE) for (const r of AWAY) for (const y of HIGH) {
    const R = r * tall, eye = (k: number): P3 => ({ x: cx - q.s * Math.cos(a) * R * k, y, z: cz + Math.sin(a) * R * k }), e = eye(1 - PUSH / 2); if (q.s * e.x > F.HX - 2.5) continue;
    const A = look(e, leap, aspect), B = look(e, way, aspect), end = ((b.x - mx) * (cx - e.x) + (b.z - mz) * (cz - e.z)) / long / R /* 1 = he flies away from the lens, or at it */;
    let cost = 0.18 * Math.max(0, Math.max(A[2], B[2]) * R - 2.2 / Math.min(1, aspect)) /* so wide that he is small in it */ + 0.3 * end * end + 0.05 * y + 0.4 * Math.abs(wrapPi(B[0] - A[0]));
    for (let f = from; f <= to && cost < least; f += 3) { const ball = T.ball(f), touch = Math.abs(f - q.hit) < 7 ? 0.5 : 0.12, [x, z] = T.man(f, q.gk.id); for (let i = 0, men = T.men(f) /* the officials as well */; i < men; i++) { if (i === q.gk.id) continue; const [px, pz] = T.man(f, i); cost += touch * hides(e, ball, px, pz) + (f < q.hit + 7 ? 0.25 * hides(e, { x, y: 1, z }, px, pz) : 0) + (hypot(px - e.x, pz - e.z) < ROOM ? 0.4 : 0); } }
    if (cost < least) { least = cost; best = pan(new Take('front', from, n, eye(1), eye(1 - PUSH)), q.hit - from, A, B, R); }
  }
  return best;
}
/** the lens turns from one look to the other while the ball leaves his gloves, and the tape all but stands still for them */
function pan(k: Take, hit: number, A: number[], B: number[], far: number): Take {
  for (let i = 0; i < k.n; i++) {
    const u = smooth(hit + TURN, hit + TURN + ROUND, i), g = i - 0.5 - hit; k.yaw[i] = A[0] + wrapPi(B[0] - A[0]) * u; k.pitch[i] = lerp(A[1], B[1], u); k.tan[i] = lerp(A[2], B[2], u); k.far[i] = far;
    if (i) k.clock[i] = k.clock[i - 1] + 1 / lerp(g < 0 ? PACE[0] : PACE[2], PACE[1], 1 - smooth(3, 12, Math.abs(g)));
  }
  const g = CUT.LOOK / k.secs; for (let i = 0; i < k.n; i++) k.clock[i] *= g; return k;
}

// ------------------------------------------------------------------ and when
/** 'film' = the tape is on from here, 'none' = nobody could see it, 'dark' = the blink has to begin */
export type Sign = '' | 'film' | 'none' | 'dark';
/** The cut from the moment the ball is out. Says what has to happen now, each thing once */
export class Encore {
  /** the angle, and which of its frames */ take: Take | null = null; frame = 0; private over = false;
  constructor(private T: Tape, private q: Stop) {}
  /** t = seconds into the cut */
  step(t: number, aspect: number): Sign {
    if (t < CUT.WAIT) return ''; if (!this.take) { if (this.over) return ''; this.take = film(this.T, this.q, aspect); this.over = !this.take; return this.take ? 'film' : 'none'; }
    this.frame = this.take.frame(t - CUT.WAIT); if (this.over || t < CUT.WAIT + CUT.LOOK - CUT.DARK) return ''; this.over = true; return 'dark';
  }
  /** seconds back from the newest picture of the recording */
  get back() { return this.take ? Math.max(0, (this.T.total - 1 - this.take.from - this.frame) / 60) : -1; }
}
