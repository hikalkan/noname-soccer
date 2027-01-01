import type { Vector3 } from 'three';
import { clamp, clamp01, dampAngle, hypot, lerp, smooth, TAU } from '../core/math.ts';
import { CLIPS, WALKING } from '../player/clips.ts';
import type { Mood } from '../player/face.ts';
import { F } from './field.ts';
import { BIG, stride } from './gait.ts';
import type { P3 } from './highlight.ts';
import type { Sim } from './sim.ts';
import type { Official, Pl } from './types.ts';

/*
 * The teams come out before the match and thank the stands after it: who walks where, what his hands do, whom he looks at, whose hand he shakes, and where the lens stands meanwhile.
 * Nothing in here draws or listens to keys, so tools/parade.ts can play it through. app.ts runs it on the clock of the match, actors.ts gives it bodies, director.ts looks through eye().
 * While a scene lasts the men belong to it: after every step of the simulation it puts them where it wants them. It takes its chances from the seed of the match, never from the dice of the simulation.
 */

/** a hand on its way to a point: dt = seconds until it is there, 0 = it holds on */
export interface Grasp extends P3 { dt: number }
/** what the bodies ask of a scene. The numbers are those of the bodies: 0-21 players, 22-24 officials */
export interface Stage { /** who has the ball under his arm, -1 = nobody */ readonly carrier: number; look(id: number, o: Vector3): void; /** his right hand */ hand(id: number): Grasp | null; mood(id: number): Mood | '' }
/** where the lens is, what it looks at, half of what the picture shows; dof = metres to what is sharp, how deep that is, how soft the rest */
export interface Eye { p: P3; l: P3; fov: number; dof: [number, number, number] }

/** from then on he does this with his hands: a gesture once, a loop until `end` */
interface Act { t: number; clip: string; end: number; rate: number; /** he was at it already, only the pace is new */ on?: boolean }
/** what somebody's hands do and when: seconds, gesture. _M = the same with the left hand */
type Cue = [number, string];
/** clapping can go on for as long as the result is on the screen: nobody knows more than these few seconds of it in advance */
const AHEAD = 4;
interface Man {
  id: number; who: Pl | Official; x: number; z: number; vx: number; vz: number; f: number; ph: number;
  /** his place, how fast the place itself moves, how fast he may hurry after it, m/s and m/s2 */ gx: number; gz: number; wx: number; wz: number; pace: number; acc: number;
  /** where he turns once he stands */ turn: number; mood: Mood | ''; eyes: P3; plan: Act[]; /** goes on with his plan and says up to when it is ready */ more: Iterator<number> | null; ready: number; act: Act | null; grasp: Grasp | null; /** he walks up to this one, not round him */ mate: number;
}
/** nobody comes nearer to anybody than this unless he wants his hand */
const ROOM = 1.05;

export abstract class Scene implements Stage {
  /** seconds since it began */ t = 0; carrier = 22; /** which picture is on, 0 = the first */ shot = 0; readonly men: Man[]; protected S: Sim; private seed: number;
  /** when the pictures change */ abstract readonly cuts: readonly number[]; /** whom the lens looks for instead of the captain, -1 = nobody */ protected star = -1;
  constructor(S: Sim) {
    this.S = S; this.seed = S.cfg.seed % 997; S.ball.owner = S.ball.target = null; for (const p of S.ps) if (p.off) p.leave = 0;      // whoever was sent off has long gone inside
    this.men = [...S.ps.filter((p) => !p.off).map((p) => { S.resetTo(p); p.state = 'emote'; return this.man(p.id, p); }), ...S.refs.map((r, i) => this.man(22 + i, r))];
  }
  private man(id: number, who: Pl | Official): Man { return { id, who, x: who.x, z: who.z, vx: 0, vz: 0, f: who.face, ph: this.dice(id, 0), gx: who.x, gz: who.z, wx: 0, wz: 0, pace: 1.4, acc: 3, turn: who.face, mood: '', eyes: { x: 0, y: 1.7, z: 0 }, plan: [], more: null, ready: 0, act: null, grasp: null, mate: -1 }; }
  /** 0..1, the same for the same man in the same match */
  protected dice(id: number, n: number) { const x = Math.sin((id + 1) * 12.9898 + n * 78.233 + this.seed * 3.7) * 43758.5453; return x - Math.floor(x); }
  protected get(id: number) { return this.men.find((m) => m.id === id)!; }
  /** a side with its captain first, the keeper second and the others in an order of their own. Whoever has taken the captain's place, see front(), comes before him */
  protected side(t: number): Man[] { const T = this.men.filter((m) => m.id < 22 && +(m.id > 10) === t), rank = (m: Man) => (m.id === this.star ? -1 : [1, 10, 6, 7, 8, 4, 0, 5, 9, 2, 3][m.id % 11]); return T.sort((a, b) => rank(a) - rank(b)); }
  /** The man whose name is going to be on the screen and his captain change places before anybody has moved: the lens looks at the captain's. Everything the place is about stays with it, the way there, the gestures and whose hand he shakes. Whoever was sent off is not here and does not come back for it */
  front(id: number) {
    const a = this.men.find((m) => m.id === id); if (!a || id > 21) return; const b = this.side(+(id > 10))[0], cap = b.id, now = (n: number) => (n === id ? cap : n === cap ? id : n);
    for (const m of this.men) m.mate = now(m.mate); this.pair = [now(this.pair[0]), now(this.pair[1])]; [a.id, b.id] = [cap, id]; [a.who, b.who] = [b.who, a.who]; a.act = b.act = null; this.star = id; this.put();
  }
  protected set(m: Man, x: number, z: number, f: number) { m.x = m.gx = x; m.z = m.gz = z; m.f = m.turn = f; m.vx = m.vz = 0; }
  /** what he is up to now: the last thing he has begun, but clapping waits for a gesture to end */
  private doing(m: Man) { let a: Act | null = null; for (const q of m.plan) if (this.t >= q.t && this.t < q.end && (!a || CLIPS[a.clip].loop || !CLIPS[q.clip].loop)) a = q; return a; }
  /** a gesture lasts as long as it does, clapping until he claps in another way */
  protected plan(m: Man, t: number, clip: string, rate = 1, end = CLIPS[clip].loop ? Infinity : t + CLIPS[clip].dur / rate, on = false) { if (CLIPS[clip].loop) this.hush(m, t); m.plan.push({ t, clip, end, rate, on }); m.plan.sort((a, b) => a.t - b.t); }
  /** whatever he claps by then, he stops */
  private hush(m: Man, t: number) { for (const a of m.plan) if (CLIPS[a.clip].loop && a.t < t) a.end = Math.min(a.end, t); }
  /** that time, or as soon after it as nobody else begins the very same with the same hand, or goes over to clapping in the same instant */
  protected free(t: number, clip: string) { const { loop, dur } = CLIPS[clip], len = loop ? 0 : dur; while (this.men.some((o) => o.plan.some((a) => !a.on && ((a.clip === clip && Math.abs(a.t - t) < 0.35) || Math.abs((CLIPS[a.clip].loop ? a.t : a.end) - t - len) < 0.03)))) t += 0.1; return t; }
  /** a gesture at about that time. Returns when he begins it */
  protected apart(m: Man, t: number, clip: string) { t = this.free(t, clip); this.plan(m, t, clip); return t; }
  /** how fast he claps those n times: of a few paces the one that keeps him least in time with anybody else, and for how many seconds on end he still claps like one man with somebody */
  private pace(m: Man, t: number, clip: string, rate: number, n: number): [rate: number, same: number] {
    const { dur } = CLIPS[clip], from = t - 1.5, to = t + (dur * n) / rate / 0.8, k = 200 + m.plan.length * 12, near = (o: Man) => o.plan.filter((a) => a.clip === clip && a.t < to && a.end > from), at = (acts: Act[], s: number) => { for (const a of acts) if (s >= a.t && s < a.end) return ((s - a.t) * a.rate) / dur; return NaN; };
    const mine = near(m), others = this.men.filter((o) => o !== m).map(near).filter((acts) => acts.length); let least = Infinity, best = rate;
    for (let i = 0; i < 12; i++) {
      const r = rate * (0.8 + this.dice(m.id, k + i) * 0.4), end = t + (dur * n) / r; let most = 0;
      for (const his of others) { let run = 0; for (let s = from; s < end && most < least; s += 0.1) { const u = (s < t ? at(mine, s) : ((s - t) * r) / dur) - at(his, s); run = Math.abs(u - Math.round(u)) < 0.25 ? run + 0.1 : 0; if (s >= t && run > most) most = run; } if (run) most = Math.max(most, run + 0.4); /* and it goes on */ }
      if (most < least) { least = most; best = r; }
    }
    return [best, least];
  }
  /** claps n times from then on, or longer if nothing else comes. Returns when he is through */
  protected beat(m: Man, t: number, clip: string, rate: number, n = 5, on = false) { const [r] = this.pace(m, t, clip, rate, n); this.plan(m, t, clip, r, Infinity, on); return t + (CLIPS[clip].dur * n) / r; }
  /** Claps on until then, now faster, now slower: another pace after every few claps. If he would only clap along with somebody, his hands rest for a moment */
  protected *claps(m: Man, t: number, clip: string, rate: number, until = Infinity): Generator<number> {
    yield t; t = this.free(t, clip); for (let on = false; t < until; yield t) {
      const n = 3 + Math.floor(this.dice(m.id, 100 + m.plan.length) * 3), rest = this.pace(m, t, clip, rate, n)[1] > 1.1; if (rest) { this.hush(m, t); t = this.free(t + 0.6 + this.dice(m.id, 900 + Math.floor(t)) * 0.9, clip); } else t = this.beat(m, t, clip, rate, n, on); on = !rest;
    }
  }

  /** goals, hands and eyes for this step */
  protected abstract play(dt: number): void;
  /** the lens. null = two men face to face, `pair`: the camera for that is there already */
  abstract eye(): Eye | null;
  pair: [number, number] = [0, 0];
  look(id: number, o: Vector3) { const m = this.men.find((q) => q.id === id); if (m) o.set(m.eyes.x, m.eyes.y, m.eyes.z); }
  hand(id: number) { return this.men.find((q) => q.id === id)?.grasp ?? null; }
  mood(id: number) { return this.men.find((q) => q.id === id)?.mood ?? ''; }

  /** once after every step of the simulation */
  step(dt: number) {
    this.t += dt; while (this.shot < this.cuts.length && this.t >= this.cuts[this.shot]) this.shot++; this.play(dt); const V = this.men.map((m) => this.wish(m)); this.men.forEach((m, i) => this.go(m, V[i], dt)); this.put();
  }
  /** what he would like to do with his legs: to his place, and early out of the way of whoever crosses it */
  private wish(m: Man): [number, number] {
    const dx = m.gx - m.x, dz = m.gz - m.z, l = hypot(dx, dz), v = l > 0.03 ? Math.min(m.pace, l * 2) / l : 0; let x = m.wx + dx * v, z = m.wz + dz * v;
    for (const o of this.men) {
      if (o === m || o.id === m.mate) continue; const rx = o.x - m.x, rz = o.z - m.z, d = hypot(rx, rz) || 1e-3; if (d > 6) continue; if (d < ROOM) { const k = ((ROOM - d) * 6) / d; x -= rx * k; z -= rz * k; }
      const ux = o.vx - m.vx, uz = o.vz - m.vz, w = ux * ux + uz * uz, at = w > 0.04 ? -(rx * ux + rz * uz) / w : 0; if (at <= 0 || at > 1.6) continue; const mx = rx + ux * at, mz = rz + uz * at, miss = hypot(mx, mz), R = ROOM + 0.2; if (miss > R) continue;
      const k = (1 - miss / R) * (1 - at / 1.6) * 3.5, s = miss > 0.05 ? 1 / miss : 0; x -= (s ? mx * s : -rz / d) * k; z -= (s ? mz * s : rx / d) * k;
    }
    return [x, z];
  }
  private go(m: Man, [x, z]: [number, number], dt: number) {
    const dx = x - m.vx, dz = z - m.vz, l = hypot(dx, dz), k = l > m.acc * dt ? (m.acc * dt) / l : 1; m.vx += dx * k; m.vz += dz * k; m.x += m.vx * dt; m.z += m.vz * dt; const v = hypot(m.vx, m.vz);
    const f = v > 0.45 ? dampAngle(m.f, Math.atan2(m.vx, m.vz), 6, dt) : dampAngle(m.f, m.turn, 4.5, dt); m.f += clamp(f - m.f, -5.5 * dt, 5.5 * dt); m.ph = (m.ph + (v * dt) / (stride(v) * BIG)) % 1;
  }
  /** into the simulation, which knows nothing of all this */
  protected put() {
    for (const m of this.men) {
      while (m.more && m.ready < this.t + AHEAD) { const { done, value } = m.more.next(); if (done) m.more = null; else m.ready = value; }
      const w = m.who, v = hypot(m.vx, m.vz); w.x = m.x; w.z = m.z; w.vx = m.vx; w.vz = m.vz; w.face = m.f; w.ph = m.ph; const act = this.doing(m), clip = act?.clip ?? '';
      if (act !== m.act) { m.act = act; w.t = act ? (this.t - act.t) * act.rate : 0; if ('clipRate' in w) w.clipRate = act?.rate ?? 1; } w.clip = clip || (m.id === this.carrier ? 'p_carry' : ''); if ('state' in w) { w.state = 'emote'; w.wx = v > 0.12 ? m.vx / 6 : 0; w.wz = v > 0.12 ? m.vz / 6 : 0; }
    }
    const c = this.get(this.carrier); Object.assign(this.S.ball, { x: c.x, y: F.BALL, z: c.z, vx: 0, vy: 0, vz: 0, owner: null });
  }
  /** somewhere in the stand on that side, another block every few seconds */
  protected stand(m: Man, dx: number, dz: number, every = 1.9): P3 { const k = Math.floor(this.t / every + this.dice(m.id, 7)), a = Math.atan2(dx, dz) + (this.dice(m.id, 20 + k) - 0.5) * 1.1, r = 26; return { x: m.x + Math.sin(a) * r, y: 3.5 + this.dice(m.id, 40 + k) * 6.5, z: m.z + Math.cos(a) * r }; }
}

// ------------------------------------------------------------------ before the match
/** pace of the two files, metres from man to man, half the way between the files, and where their heads begin: the last man is still well inside the boards */
const PACE = WALKING.v, GAP = 1.32, LANE = 1.72, HEAD = -21.2;
/** Home and away, from the captain and the keeper backwards. The home captain greets, the other one means his crest; one keeper claps while the other sees to his gloves. The lens is with the home side from 3 s on and with the visitors from 4.5: that is when most of them have something to do.
 *  On the walk a man greets with one hand once at the most, his legs are timed for it. In the pictures from beside a file nobody near the lens lifts the arm that would hide the faces behind him */
const HANDS: Cue[][][] = [[
  [[0.5, 'p_wave'], [6.3, 'g_clap'], [7.6, 'g_shout']], [[0.55, 'p_cuff'], [2.55, 'p_cuff_M'], [6.7, 'g_clap']], [[3.4, 'p_badge']], [[1.2, 'p_loose'], [3.0, 'p_wave_M']], [[1.5, 'g_wipe'], [6.5, 'p_fist']], [[3.6, 'p_crest']], [[2.2, 'p_loose']], [[3.7, 'p_hail']], [[1.0, 'g_clap'], [6.9, 'g_point_M']], [[2.0, 'p_crest']], [[0.8, 'p_hail_M']],
], [
  [[1.9, 'p_badge'], [4.0, 'p_cuff'], [6.8, 'p_fist_M']], [[0.9, 'g_clap'], [4.55, 'p_wave_M'], [6.7, 'g_shout']], [[1.4, 'p_loose'], [4.5, 'p_crest']], [[0.5, 'g_wipe_M'], [4.8, 'p_hail']], [[2.4, 'g_clap']], [[4.9, 'p_badge']], [[1.6, 'p_hail_M'], [6.4, 'g_clap']], [[3.2, 'p_loose']], [[4.7, 'p_wave']], [[6.6, 'p_fist']], [[2.6, 'p_wave']],
]];
/** Two files side by side with the referee and the ball between the captains, home on the left as on the scoreboard. Then they break up and jog to where the match begins */
export class WalkOut extends Scene {
  readonly cuts = [3.0, 4.5, 6.0]; private static readonly SPLIT = 5.9; /** the last picture */ static readonly END = 8.0;
  /** which file, how far back in it, and which way he goes when they break up, 0 = straight ahead. They open like a fan: the front goes forward, the end to the side, and nobody has to cross anybody */
  private file = new Map<number, { x: number; n: number; way: number }>();
  constructor(S: Sim) {
    super(S); const T = [this.side(0), this.side(1)]; T.forEach((s, t) => s.forEach((m, n) => this.file.set(m.id, { x: t ? LANE : -LANE, n: n + (n > 1 ? (this.dice(m.id, 1) - 0.5) * 0.14 : 0), way: (t ? 1 : -1) * (lerp(0.42, 1.62, n / 10) + (this.dice(m.id, 9) - 0.5) * 0.1) })));
    for (const n of HANDS[0].keys()) T.forEach((s, t) => { if (s[n]) this.gestures(s[n], t, n); });      // the captains choose first, then the keepers: the others give way to them
    [22, 23, 24].forEach((id, n) => this.file.set(id, { x: 0, n: n * 1.05 + (n ? 0.2 : 0.12), way: [0, -0.3, 0.3][n] }));
    for (const m of this.men) { const p = this.place(m); this.set(m, p.x, p.z, 0); m.vx = p.vx; m.vz = p.vz; m.pace = 0.35; m.acc = 3; } this.put();
  }
  /** everybody walks as he is: a little ahead or behind, not on a rail */
  private place(m: Man) { const q = this.file.get(m.id)!, a = this.dice(m.id, 2) * TAU, b = this.dice(m.id, 3) * TAU, t = this.t; return { x: q.x + 0.05 * Math.sin(t * 0.9 + a), z: HEAD - q.n * GAP + PACE * t + 0.07 * Math.sin(t * 0.7 + b), vx: 0.045 * Math.cos(t * 0.9 + a), vz: PACE + 0.049 * Math.cos(t * 0.7 + b) }; }
  /** captains and keepers to the tenth of a second, the others a little different in every match */
  private gestures(m: Man, t: number, n: number) {
    m.mood = n === 0 ? 'stare' : (['calm', 'calm', 'stare', 'joy'] as const)[Math.floor(this.dice(m.id, 5) * 4)];
    for (const [i, [at, clip]] of HANDS[t][n].entries()) {
      const go = clip.replace(/(_M)?$/, '_go$1'), walks = at < WalkOut.SPLIT - 0.8 && go in CLIPS, t0 = this.apart(m, at + (n > 1 ? this.dice(m.id, 60 + i) * 0.3 : 0), walks ? go : clip);
      if (walks) { const { from, cycle } = WALKING, p = from + (clip.endsWith('_M') ? 0.5 : 0) - t0 / cycle; m.ph = p - Math.floor(p); }
    }
  }
  protected play() {
    const { SPLIT } = WalkOut; for (const m of this.men) {
      const q = this.file.get(m.id)!, late = SPLIT + q.n * 0.05 + this.dice(m.id, 6) * 0.4, out = m.x < 0 ? -1 : 1, clip = m.act?.clip ?? '';
      if (this.t < late) { const p = this.place(m); m.gx = p.x; m.gz = p.z; m.wx = p.vx; m.wz = p.vz; } else { m.wx = m.wz = 0; m.gx = m.x + Math.sin(q.way) * 9; m.gz = m.z + Math.cos(q.way) * 9; m.acc = 2.8 + this.dice(m.id, 10) * 1.3; m.pace = m.id > 21 ? 2.4 - q.n * 0.2 : 3.5 + this.dice(m.id, 8) * 1.2; }
      // ahead of him, up into the stands on his side, across to the others, down at the grass: everybody looks around at his own pace. Whoever greets looks at them, whoever sees to his glove glances at it before he pulls
      const every = 1.2 + this.dice(m.id, 11) * 0.9, k = Math.floor(this.t / every + this.dice(m.id, 7)), c = this.dice(m.id, 20 + k), up = /^p_(wave|hail|fist)/.test(clip);
      if (clip.startsWith('p_cuff') && this.t - m.act!.t < 0.5) m.eyes = { x: m.x + Math.sin(m.f) * 0.6, y: 1.2, z: m.z + Math.cos(m.f) * 0.6 }; else if (up || c < (this.t > late ? 0.25 : 0.42)) m.eyes = this.stand(m, out * 0.75, 1, every); else if (this.t > late) m.eyes = { x: m.gx, y: 1.7, z: m.gz };
      else if (c < 0.56 && m.id < 22 && this.shot !== (out < 0 ? 1 : 2) /* not while the lens is beside his own file: it would see the back of his head */) m.eyes = { x: -m.x, y: 1.75, z: m.z + 1.4 }; else if (c < 0.66) m.eyes = { x: m.x, y: 0.2, z: m.z + 4 }; else m.eyes = { x: m.x * 0.5, y: 1.9, z: m.z + 14 };
    }
  }
  eye(): Eye {
    const t = this.t, h = HEAD + PACE * t, C = [0, ...this.cuts, WalkOut.END], n = this.shot, u = clamp01((t - C[n]) / (C[n + 1] - C[n])), e = smooth(0, 1, u);
    if (n === 0) { const d = lerp(6.4, 4.7, e); return { p: { x: lerp(1.25, 0.3, e), y: lerp(0.85, 1.42, e), z: h + d }, l: { x: 0, y: lerp(1.55, 1.46, e), z: h }, fov: 37, dof: [d, 4.5, 2] }; }      // low in front of the captains and the referee, who come up to the lens
    if (n < 3) { const s = n === 1 ? -1 : 1; return { p: { x: s * lerp(3.25, 3.0, u), y: 1.66, z: h + lerp(4.3, 3.7, u) }, l: { x: s * 1.66, y: 1.52, z: h - 1.6 }, fov: 20, dof: [5.4, 2.2, 3] }; }      // a long lens beside the file: face behind face
    return { p: { x: 0, y: lerp(1.7, 7.4, e), z: h - PACE * (t - C[3]) * 0.8 + lerp(7.4, 15.5, e) }, l: { x: 0, y: lerp(1.3, 0.6, e), z: h - lerp(3, 1.5, e) }, fov: lerp(38, 42, e), dof: [lerp(9, 18, e), 16, 1] };      // up and away while they spread out over the pitch
  }
}

// ------------------------------------------------------------------ after the match
/** Whose supporters stand where: the home side thanks the long stand with the flags, the visitors theirs in the corner. x, z = the middle of the row, dx, dz = the way to the seats. The lens goes between the row and the boards */
const POST = [{ x: -10, z: -27.6, dx: 0, dz: -1 }, { x: 38.2, z: -26.2, dx: 0.6, dz: -0.8 }] as const;
/** what a winner does when he does not clap: everybody goes through it from another place on. And with which part of the round in cheer() he begins. The men beside each other are 0-1-3-5 to the one side and 0-2-4-6 to the other: no two of them do the same when the lens comes back to them */
const OWN = ['p_wave', 'p_fist', 'p_both', 'p_wave_M', 'p_badge', 'p_fist_M', 'p_hail', 'p_both_M'], FROM = [0, 1, 4, 4, 2, 0, 3, 2, 1, 3, 0];
/** the losers, from the captain on. No hand goes higher than a head: a few slow claps, most of them in front of the belly, a word of thanks with one hand, or nothing but standing there. One way of clapping for each */
const THANKS: Cue[][] = [[[2.3, 'p_low'], [3.7, 'p_sorry'], [8, 'g_hips']], [[2.5, 'g_hips'], [6.6, 'p_low_M']], [[4.3, 'p_low_M'], [7.4, 'p_sorry']], [[2.9, 'g_wipe'], [5.2, 'p_clap']], [[2.1, 'p_low'], [6.2, 'g_hips']], [[4.2, 'p_sorry_M'], [6.3, 'p_clap_M']], [[3.6, 'p_low']], [[2.7, 'g_hips'], [7.0, 'p_clap']], [[2.6, 'p_low_M'], [5.6, 'g_wipe_M']], [[6.8, 'p_sorry']], [[4.0, 'p_clap_M']]];
/** Somebody has won. The winners come up to their supporters, clap and sing with them; the losers thank their own as well, tired and briefly */
export class Salute extends Scene {
  cuts: readonly number[] = [2.8, 4.8]; private won: number; /** where the winners are */ readonly at: { x: number; z: number };
  constructor(S: Sim, won: number) {
    super(S); this.won = won; this.at = POST[won]; for (const t of [0, 1]) {
      const { x, z, dx, dz } = POST[t], win = t === won, gap = win ? 1.18 : 1.4, f = Math.atan2(dx, dz); this.side(t).forEach((m, n) => {
        const o = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * gap + (this.dice(m.id, 1) - 0.5) * 0.16, a = (this.dice(m.id, 2) - 0.5) * 0.4 - (win ? 0.014 : 0.03) * o * o, back = (win ? 3.0 : 2.4) + this.dice(m.id, 3) * 0.7, X = x - dz * o + dx * a, Z = z + dx * o + dz * a;
        this.set(m, X - dx * back, Z - dz * back, f); m.gx = X; m.gz = Z; m.pace = (win ? 1.5 : 1.15) + this.dice(m.id, 4) * 0.2; m.mood = win ? 'joy' : n % 3 ? 'sad' : 'calm'; if (win) m.more = this.cheer(m, n); else this.thank(m, n);
      });
    }
    this.officials(4, 3); this.put();
  }
  /** his name has to be read while his side is in the picture: that one stays a little longer, at the expense of the two others */
  front(id: number) { super.front(id); if (this.star >= 0) this.cuts = +(id > 10) === this.won ? [3.4, 5.0] : [2.8, 5.1]; }
  /** Clapping on the way, a greeting here and there. Then they sing with the stand, each in his own time: some clap over their heads, some have their hands at the chest, and in between comes something of his own. So the row is never one man eleven times */
  private *cheer(m: Man, n: number): Generator<number> {
    let k = 60; const d = () => this.dice(m.id, k++), hand = () => (d() < 0.4 ? '_M' : ''), rate = () => 0.9 + d() * 0.16, sing = 2.9 + ((n * 4) % 11) * 0.12;
    if (n % 4 === 0) this.apart(m, 0.8 + d() * 0.6, n % 8 ? 'p_wave_M' : 'p_wave'); if (n % 4 === 3) this.apart(m, 1.2 + d() * 0.4, 'p_badge'); yield* this.claps(m, d() * 1.5 - 0.3, 'p_clap' + (n % 2 ? '_M' : ''), rate(), sing);
    // over the head, chest, his own, chest, his own, and again
    for (let i = FROM[n], t = sing; ; i++, yield t) {
      const full = this.men.filter((o) => o.plan.some((a) => a.t < t + 2.5 && a.end > t && /^p_(up|over|both)/.test(a.clip))).length > 5;      // enough arms in the air for now: he claps, or means his crest
      if (i % 5 === 0 && !full) { const h = hand(); this.beat(m, this.apart(m, t, 'p_up' + h) + CLIPS.p_up.dur, 'p_over' + h, rate()); t += 2.9 + d() * 1.6; }
      else if (i % 5 % 2 || i % 5 === 0) { const clip = 'p_clap' + hand(); t = this.beat(m, i % 5 === 1 || t === sing ? this.free(t, clip) : t, clip, rate(), 2 + Math.round(d() * 2)); } else { const o = OWN[(n + i) % OWN.length], own = full && o.startsWith('p_both') ? 'p_badge' : o; t = this.apart(m, t, own) + CLIPS[own].dur; }
    }
  }
  private thank(m: Man, n: number) { for (const [i, [at, clip]] of THANKS[n].entries()) { const t = at + this.dice(m.id, 60 + i) * 0.3; if (CLIPS[clip].loop) m.more = this.claps(m, t, clip, (clip.startsWith('p_low') ? 0.78 : 0.62) + this.dice(m.id, 6) * 0.2); else this.apart(m, t, clip); } }
  /** the referee has the ball, his assistants stand beside him */
  protected officials(x: number, z: number) { [[0, 0], [1.2, -0.5], [-1.1, -0.6]].forEach(([a, b], i) => this.set(this.get(22 + i), x + a, z + b, Math.PI)); }
  protected play() {
    for (const m of this.men) {
      if (m.id > 21) { m.eyes = this.stand(m, 0, -1); continue; } const t = +(m.id > 10), { dx, dz } = POST[t], win = t === this.won, every = 1.5 + this.dice(m.id, 11), c = this.dice(m.id, 80 + Math.floor(this.t / every + this.dice(m.id, 7)));
      m.wx = m.wz = 0; m.acc = this.t < (win ? this.dice(m.id, 8) * 0.5 : 1.7 + this.dice(m.id, 8) * 0.7) ? 0 : win ? 3 : 2;      // nobody sets off on the same foot as his neighbour
      // the stand, now and then a team mate along the row; the losers look at the grass as often
      if (c < (win ? 0.2 : 0.15)) { const s = this.dice(m.id, 12) < 0.5 ? -1 : 1; m.eyes = { x: m.x + dx * 1.2 - dz * s * 1.6, y: 1.75, z: m.z + dz * 1.2 + dx * s * 1.6 }; } else if (!win && c < 0.55 && !m.act?.clip.startsWith('p_sorry')) m.eyes = { x: m.x + dx * 2.6, y: 0.2, z: m.z + dz * 2.6 }; else m.eyes = this.stand(m, dx, dz, every);
    }
  }
  eye(): Eye {
    const t = this.t, [c0, c1] = this.cuts, n = this.shot, w = n === 1 ? 1 - this.won : this.won, { x, z, dx, dz } = POST[w], at = (r: number, d: number, y: number): P3 => ({ x: x - dz * r + dx * d, y, z: z + dx * r + dz * d }), cap = this.side(w)[0], to = (r: number, y: number): P3 => ({ x: cap.x - dz * r, y, z: cap.z + dx * r }), far = (p: P3) => hypot(p.x - cap.x, p.z - cap.z);
    if (n === 0) { const u = clamp01(t / c0), p = at(lerp(2.6, -0.4, u), lerp(6.3, 5.5, u), lerp(1.1, 1.4, u)); return { p, l: to(lerp(0.5, 0, u), 1.42), fov: 34, dof: [far(p), 3.6, 2.2] }; }      // their faces, from between them and the seats
    if (n === 1) { const u = clamp01((t - c0) / (c1 - c0)), p = at(lerp(-1.9, -1.1, u), lerp(5.6, 5.1, u), 1.45); return { p, l: to(0.2, 1.5), fov: 28, dof: [far(p), 2.6, 2.6] }; }
    const u = smooth(0, 7, t - c1), p = at(lerp(-2.6, -1.2, u), lerp(-4.4, -5.6, u), lerp(1.2, 1.75, u)); return { p, l: at(lerp(0.9, 0.3, u), 8, 3.1), fov: 45, dof: [6, 12, 1.2] };      // over their shoulders: the stand they do it for
  }
}

/** between the middles of two men who shake hands, how high their hands are, how long */
const REACH = 0.94, GRIP = 1.07, SHAKE = 1.25;
/** seconds until a hand is wanted that is not on its way yet: far enough off that no arm moves for it */
const SOON = 0.3;
/** where the pairs meet: the captains on the centre spot, the others behind them as the lens sees it */
const MEET = [[0, 0], [-3.5, -2.9], [3.4, -3.0], [-0.9, -4.7], [4.6, -4.9], [-5.8, -4.8], [1.9, -6.6], [-3.2, -6.7], [6.7, -6.8], [-0.7, -8.6], [4.2, -8.7]] as const;
interface Pair { a: Man; b: Man; x: number; z: number; wait: number; /** since when they have been near enough */ met: number; /** their hands are free again */ done: boolean }
/** Nobody has won: man for man they shake hands, then both teams turn to the main stand and clap together. If somebody has stood out he meets the captain of the others, and the lens turns to him */
export class Level extends Scene {
  readonly cuts = [3.0]; private pairs: Pair[] = [];
  constructor(S: Sim) {
    super(S); const A = this.side(0), B = this.side(1), n = Math.min(A.length, B.length); this.pair = [A[0].id, B[0].id];
    for (let i = 0; i < Math.max(A.length, B.length); i++) {
      const [x, z] = MEET[i], a = A[i], b = B[i], far = i ? 1.35 + this.dice(i, 11) * 0.35 : 1.3; if (a) this.set(a, x - (b ? far : 0), z, Math.PI / 2); if (b) this.set(b, x + (a ? far : 0), z, -Math.PI / 2);
      if (i < n) { a.mate = b.id; b.mate = a.id; this.pairs.push({ a, b, x, z, wait: i ? 0.1 + this.dice(i, 12) * 0.6 : 0, met: -1, done: false }); } for (const m of [a, b]) if (m) { m.mood = 'calm'; m.pace = 1.25; m.acc = i < n ? 0 : 2; }
    }
    let k = 0; this.men.forEach((m, i) => { if (m.id > 21) return; const d = this.dice(m.id, 5); if (m.mate < 0) this.clap(m, 0.2 + d); const cap = m.id % 11 === 6; if (cap || i % 2) this.apart(m, cap ? 5 + d * 1.4 : 4.6 + d * 4, ['p_wave', 'p_hail_M', 'p_badge', 'p_wave_M', 'p_hail'][k++ % 5]); }); [[8.6, -2.4], [9.8, -3.0], [9.4, -1.3]].forEach(([x, z], i) => this.set(this.get(22 + i), x, z, -Math.PI / 2)); this.put();
  }
  /** as many clap one way as the other, and never the two who have just shaken hands */
  private clap(m: Man, t: number, way = m.id) { m.more = this.claps(m, t, ['p_low', 'p_clap', 'p_low_M', 'p_clap_M'][(way + Math.floor(this.dice(0, 13) * 4)) % 4], 0.8 + this.dice(m.id, 6) * 0.3); }
  /** Until he claps his right hand is either wanted soon or has just been let go. A big man carries his arms wide: he lets them hang meanwhile, or they would seem to be out all the time and be in the way of the other one when both turn */
  hand(id: number) { const m = this.men.find((q) => q.id === id); return m?.grasp ?? (m && m.mate >= 0 && !m.act ? { x: m.x, y: GRIP, z: m.z, dt: SOON } : null); }
  protected play() {
    const t = this.t; for (const q of this.pairs) {
      const { a, b } = q, d = hypot(b.x - a.x, b.z - a.z); if (t > q.wait) a.acc = b.acc = 2.6; if (q.met < 0 && d < REACH + 0.34) { q.met = t; const end = t + 0.42 + SHAKE + 0.2; this.plan(a, t, 'p_shake', 1, end); this.plan(b, t, 'p_shake', 1, end); }
      const s = q.met < 0 ? -1 : t - q.met, up = s < 0 ? 0 : s < 0.42 + SHAKE ? clamp01(s / 0.42) : 1 - clamp01((s - 0.42 - SHAKE) / 0.3), k = s > 0.42 ? smooth(0, 0.15, s - 0.42) * smooth(SHAKE, SHAKE - 0.3, s - 0.42) : 0, done = s > 0.75 + SHAKE && t > this.cuts[0] - 0.2; if (done && !q.done) { q.done = true; for (const m of [a, b]) this.clap(m, t + 0.35 + this.dice(m.id, 9) * 0.9, a.id + (m === b ? 3 : 0)); }
      for (const m of [a, b]) {
        const o = m === a ? b : a, e = m === a ? -1 : 1; m.wx = m.wz = 0; if (!done) { m.gx = q.x + (e * REACH) / 2; m.gz = q.z; m.turn = (-e * Math.PI) / 2; m.eyes = { x: o.x, y: 1.76, z: o.z }; }
        // palm to palm: both hands move with the same point, each a little to its own right and past the other's fingers
        m.grasp = up > 0 ? { x: (a.x + b.x) / 2 - e * 0.05, y: GRIP + 0.032 * k * Math.sin((s - 0.42) * TAU * 1.8), z: (a.z + b.z) / 2 - e * 0.022, dt: 0.2 * (1 - up) } : null; if (up > 0.9) m.mood = 'joy'; if (done) this.turn(m, q.x + (e * REACH) / 2 + e * 0.32, q.z + 1.1);
      }
    }
    for (const m of this.men) if (m.id > 21) m.eyes = { x: 0, y: 1.6, z: -2 }; else if (m.mate < 0) this.turn(m, m.gx, m.gz);
  }
  /** a step towards the stand, and hands up for it */
  private turn(m: Man, x: number, z: number) { m.gx = x; m.gz = z; m.pace = 1.1; m.turn = clamp(m.x * 0.03, -0.25, 0.25); m.eyes = this.stand(m, m.x * 0.02, 1); }
  eye(): Eye | null {
    if (!this.shot) return null; const u = smooth(0, 6, this.t - this.cuts[0]), p = { x: lerp(1.9, -0.6, u), y: lerp(1.25, 1.6, u), z: lerp(7.4, 6.5, u) }, { x, z } = this.star < 0 ? { x: 0, z: 0 } : this.get(this.star); return { p, l: { x: x + lerp(0.3, 0, u), y: 1.5, z }, fov: 36, dof: [hypot(p.x, p.z - 1), 5, 1.8] };
  }
}
