// node tools/lockcheck.ts   Can two machines play one match by sending each other nothing but their buttons? Only if every engine gets the same bits out of the same buttons, step by step.
// node tools/lockcheck.ts 7 24000   prints run(7, 24000) as JSON, to be held against the same run from a browser
//
// It needs neither node nor a page, so a browser can run the same file (esbuild --bundle --format=iife --global-name=Lock):
//   Lock.run(seed, ticks)         one match of two people: a checksum of its whole state after every step, all of it safe to send as JSON
//   Lock.episodes()               the same for a few seconds each of what matches seldom have, a penalty, a cross, an overhead kick: a list, to be compared one by one. lockplays.ts tests them
//   Lock.compare(runA, runB)      the first step after which they differ, and which functions do: `math` = the engine's, a match asks for none of them, `own` = those of simmath.ts, must be []
//   Lock.state(seed, tick)        every single value after that step, to the last bit
//   Lock.diff(stateA, stateB)     which of them differ, and by how many units in the last place
// Hold one bundle against the same bundle, in node too: a checksum goes by the order in which an object got its fields, and a bundler may give them another one than node does with this file
import { Seat } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import * as Own from '../src/core/simmath.ts';
import { F } from '../src/game/field.ts';
import type { Formation } from '../src/game/formation.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type Ev, type Input, type Pl } from '../src/game/types.ts';
import { rules } from '../src/match.ts';

const DT = 1 / 60;
/** steps between two of the running checksums */
const BLOCK = 60;
/** seconds after which a goal and a break are over, on the clock of the match: in the game it is the picture that decides */
const PAUSE = 0.6;

// ------------------------------------------------------------------ numbers to the last bit
const F64 = new Float64Array(1), U32 = new Uint32Array(F64.buffer);
/** NaN has many bit patterns and nothing says which one an engine writes: here it is always the same. 0 and -0 stay two numbers */
const load = (v: number) => { if (v === v) F64[0] = v; else { U32[0] = 0; U32[1] = 0x7ff80000; } };
const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
/** JSON makes null of NaN and Infinity and 0 of -0, so a number travels as its 64 bits */
const exact = (v: number) => { load(v); return '#' + hex(U32[1]) + hex(U32[0]); };
const number = (s: string) => { U32[1] = parseInt(s.slice(1, 9), 16); U32[0] = parseInt(s.slice(9), 16); return F64[0]; };

/** what is told about a match, value by value */
interface Reader { num(v: number): void; text(s: string): void; /** an object that has been told already */ same(id: number): void; into(key: string | number): void; out(): void }

const words = new Map<string, number>();
const wordOf = (s: string) => { let h = words.get(s); if (h === undefined) { h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); words.set(s, h); } return h; };
/** two sums of 32 bits. One value that differs always changes both */
class Sum implements Reader {
  a = 0x811c9dc5; b = 0x9e3779b9; nan = false;
  word(w: number) { this.a = Math.imul(this.a ^ w, 0x01000193); this.a ^= this.a >>> 13; this.b = Math.imul(this.b ^ w, 0x5bd1e995); this.b ^= this.b >>> 15; }
  num(v: number) { if (v !== v) this.nan = true; load(v); this.word(U32[0]); this.word(U32[1]); }
  text(s: string) { this.word(wordOf(s)); }
  same(id: number) { this.word(~id); }
  into(key: string | number) { if (typeof key === 'number') this.word(key); else this.text(key); }
  out() { this.word(0x5f); }
  get short() { return hex(this.a ^ this.b); }
  get long() { return hex(this.a) + hex(this.b); }
}
/** the same values with their names */
class List implements Reader {
  values: Record<string, string> = {}; private path: (string | number)[] = [];
  private put(s: string) { this.values[this.path.join('.')] = s; }
  num(v: number) { this.put(exact(v)); }
  text(s: string) { this.put(s); }
  same(id: number) { this.put('@' + id); }
  into(key: string | number) { this.path.push(key); }
  out() { this.path.pop(); }
}

/** Everything that can be reached from x, private fields as well, in the order in which it was made. Only the notes some files keep in a WeakMap (closing, glance, intent, misstep, sight, switchplay) nobody can list: a difference in there shows as soon as somebody acts on it */
function read(x: unknown, to: Reader, met = new Map<object, number>()) {
  if (typeof x === 'number') { to.num(x); return; }
  if (typeof x === 'function') { to.text('function'); return; }
  if (typeof x !== 'object' || x === null) { to.text(String(x)); return; }
  const id = met.get(x); if (id !== undefined) { to.same(id); return; } met.set(x, met.size);
  const part = (key: string | number, v: unknown) => { to.into(key); read(v, to, met); to.out(); };
  if (Array.isArray(x) || x instanceof Float64Array) for (let i = 0; i < x.length; i++) part(i, x[i]);
  else if (x instanceof Map) { let i = 0; for (const [k, v] of x) { part(`key${i}`, k); part(`value${i++}`, v); } }
  else if (x instanceof Set) { let i = 0; for (const v of x) part(i++, v); }
  else for (const k of Object.keys(x)) part(k, (x as Record<string, unknown>)[k]);
}
const sumOf = (S: Sim) => { const s = new Sum(); read(S, s); return s; };
const listOf = (S: Sim) => { const l = new List(); read(S, l); return l.values; };

// ------------------------------------------------------------------ two people
/** What one person sends for one step, six bytes: the stick in steps of 1/127, sprint and the kind of device, and a bit for every button that is down, was pressed, was let go */
function pack(I: Input): Uint8Array {
  let down = 0, pressed = 0, released = 0;
  BTNS.forEach((k, n) => { const q = I[k]; if (q.down) down |= 1 << n; if (q.pressed) pressed |= 1 << n; if (q.released) released |= 1 << n; });
  return Uint8Array.of(Math.round(I.mx * 127) + 128, Math.round(I.mz * 127) + 128, +I.sprint | (+I.holdThrough << 1), down, pressed, released);
}
/** The way back, on both machines alike. How long a button has been down is not sent: it is counted in steps of the match, never in pictures */
function unpack(f: Uint8Array, I: Input) {
  I.mx = (f[0] - 128) / 127; I.mz = (f[1] - 128) / 127; I.sprint = !!(f[2] & 1); I.holdThrough = !!(f[2] & 2);
  BTNS.forEach((k, n) => { const q = I[k], bit = 1 << n; q.down = !!(f[3] & bit); q.pressed = !!(f[4] & bit); q.released = !!(f[5] & bit); if (q.pressed) q.t = 0; if (q.down) q.t += DT; });
}

/** Off while somebody handles his keys or his pad: he does that on his own machine, and only his six bytes leave it */
let hearing = false;
/** one of the two people: what he sends for the next step */
interface Player { step(): Uint8Array }
/** what he holds goes through the game's own `Seat` and into the six bytes */
function send(seat: Seat, held: ReadonlySet<string>, edge: ReadonlySet<string>, pad?: Gamepad): Uint8Array {
  const was = hearing; hearing = false; seat.read(DT, held, edge, pad, null); hearing = was;
  const f = pack(seat.I); for (const k of BTNS) seat.I[k].pressed = seat.I[k].released = false; return f;
}

/** the same button on the keyboard and on a pad; what is there more often is pressed more often */
const BUTTONS: readonly (readonly [string, number])[] = [['KeyS', 0], ['KeyS', 0], ['KeyS', 0], ['KeyD', 2], ['KeyD', 2], ['KeyD', 1], ['KeyW', 3], ['KeyA', 3], ['KeyQ', 4], ['KeyR', 11]];
const ARROWS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'], CROSS = [12, 15, 13, 14], RUN: readonly [string, number] = ['KeyE', 7];
/** Somebody who never looks at the match: where he runs, what he presses and for how long comes from dice of his own and in whole numbers, so he does the same on every machine and in every match.
 *  His keys or his pad go through the game's own `Seat` and then through the six bytes, as they would on their way to the other machine */
class Hand implements Player {
  private seat = new Seat(); private R: Rng; private held = new Set<string>(); private edge = new Set<string>();
  private pad = { axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; private keys: boolean;
  private turn = 0; private hold = 0; private rest = 20; private button = BUTTONS[0];
  constructor(seed: number, keys: boolean) { this.R = new Rng(seed); this.keys = keys; this.seat.kb = keys; if (!keys) this.seat.device = 'pad'; }
  private press([key, n]: readonly [string, number], on: boolean, value = 1) {
    if (!this.keys) { this.pad.buttons[n].pressed = on; this.pad.buttons[n].value = on ? value : 0; }
    else if (!on) this.held.delete(key); else if (!this.held.has(key)) { this.held.add(key); this.edge.add(key); }
  }
  /** another way to run: one of eight or none with keys and cross, any at all with the stick */
  private steer() {
    const { R, pad } = this, way = R.int(0, 8), cross = this.keys || R.chance(0.15); for (let i = 0; i < 4; i++) this.press([ARROWS[i], CROSS[i]], cross && way < 8 && (way >> 1 === i || (way % 2 === 1 && ((way >> 1) + 1) % 4 === i)));
    pad.axes[0] = R.int(-127, 127) / 127; pad.axes[1] = R.int(-127, 127) / 127; this.press(RUN, R.chance(0.7), R.int(2, 10) / 10); this.turn = R.int(8, 70);
  }
  step(): Uint8Array {
    const { R, seat } = this; if (--this.turn < 0) this.steer();
    if (this.hold > 0) { if (!--this.hold) { this.press(this.button, false); this.rest = R.int(3, 50); } }
    else if (--this.rest < 0) { this.button = R.pick(BUTTONS); this.hold = R.int(1, 46); this.press(this.button, true); }
    const f = send(seat, this.held, this.edge, this.keys ? undefined : (this.pad as unknown as Gamepad)); this.edge.clear(); return f;
  }
}
/** a key, the step in which it goes down and the one in which it is let go */
export type Cue = readonly [key: string, down: number, up: number];
/** Somebody who has been told what to press and when. He does not look at the match either */
class Script implements Player {
  private seat = new Seat(); private cues: readonly Cue[]; private n = 0;
  constructor(cues: readonly Cue[]) { this.cues = cues; this.seat.kb = true; }
  step(): Uint8Array { const n = ++this.n, keys = (f: (c: Cue) => boolean) => new Set(this.cues.filter(f).map(([key]) => key)); return send(this.seat, keys(([, down, up]) => n >= down && n < up), keys(([, down]) => n === down)); }
}
const hands = (seed: number): Player[] => [new Hand(seed * 2 + 101, true), new Hand(seed * 2 + 102, false)];
/** all they send, without a match */
const sentBy = (H: readonly Player[], ticks: number) => { const s = new Sum(); for (let i = 0; i < ticks; i++) for (const h of H) for (const b of h.step()) s.word(b); return s.long; };

// ------------------------------------------------------------------ one match
const SHAPES: readonly Formation[] = ['4-4-2', '4-3-3', '3-5-2'];
const nameOf = (e: Ev) => (e.e === 'kick' || e.e === 'set' ? `${e.e} ${e.kind}` : e.e === 'phase' ? `phase ${e.p}` : e.e);
/** Two people against each other as the game would set it up: its rules, the shortest half there is to choose. Shape, rain, extra time and who changes his man by hand go by the seed */
class Game {
  readonly S: Sim; n = 0; /** what has happened, and the kicks of either person's own man */ readonly seen: Record<string, number> = {}; private hands: readonly Player[]; private inputs = [newInput(), newInput()];
  constructor(seed: number, players: readonly Player[] = hands(seed)) {
    const home = seed % 5, away = (home + 2) % 5; this.hands = players;
    this.S = new Sim({ ...rules({ cup: false, home, away, people: 'versus', half: 60, sky: 0, time: 'night', draw: seed % 3 ? 'pens' : 'extra', level: 1, d: 0 }), seed, human: true, formations: [SHAPES[seed % 3], SHAPES[(seed >> 1) % 3]] }, [0.8, 0.82]);
    this.S.wet = seed & 1; this.S.people.all[1].auto = seed % 4 !== 3; this.S.setPhase('kickoff');
  }
  get over() { return this.S.phase === 'full'; }
  private note(name: string) { this.seen[name] = (this.seen[name] ?? 0) + 1; }
  step() {
    const { S, inputs } = this; S.events.length = 0; this.hands.forEach((h, i) => unpack(h.step(), inputs[i]));
    if (S.phase === 'goal' && S.phaseT > PAUSE) S.afterGoal(S.lastGoal === 0 ? 1 : 0); else if (S.phase === 'half' && S.phaseT > PAUSE) S.nextHalf();
    S.step(DT, inputs); this.n++;
    for (const e of S.events) { this.note(nameOf(e)); if (e.e === 'kick') { const c = S.people.had(e.p); if (c) this.note(`seat ${c.seat}`); } }
  }
}

/** the functions of Math that every engine may round in its own way */
export const LOOSE = ['sin', 'cos', 'tan', 'atan', 'atan2', 'asin', 'acos', 'exp', 'log', 'pow', 'hypot', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'expm1', 'log1p', 'log2', 'log10', 'cbrt'];
type Loose = Record<string, (...x: number[]) => number>;
/** f with other functions in Math, which are gone again afterwards */
export function swapped<T>(names: string[], make: (real: Loose[string]) => Loose[string], f: () => T): T {
  const M = Math as unknown as Loose, was: Loose = Object.fromEntries(names.map((k) => [k, M[k]])); for (const k of names) M[k] = make(was[k]);
  try { return f(); } finally { Object.assign(M, was); }
}
/** Chance, the time of day and the last bit of a sine are not the same on two machines. Whoever asks for one of them during f is counted. Chance and the time of day are `answer` */
function sealed<T>(f: () => T, answer = 0): [T, number] {
  const { now } = Date; let asked = 0; const luck = () => { asked++; return answer; }; Date.now = luck; hearing = true;
  try { const r = swapped(['random'], () => luck, () => swapped(LOOSE, (real) => (...x) => { if (hearing) asked++; return real(...x); }, f)); return [r, asked]; } finally { Date.now = now; hearing = false; }
}

/** What an engine makes of the functions no standard fixes to the last bit, and of those that are fixed (sqrt). `m` = its own ones, or those of simmath.ts */
const MATH: Record<string, (m: Loose, x: number, y: number, z: number) => number> = {
  sin: (m, x) => m.sin(x), cos: (m, x) => m.cos(x), tan: (m, x) => m.tan(x), atan: (m, x) => m.atan(x), atan2: (m, x, y) => m.atan2(x, y), asin: (m, x) => m.asin(x / 8), acos: (m, x) => m.acos(x / 8),
  exp: (m, x) => m.exp(x), log: (m, x) => m.log(Math.abs(x)), pow: (m, x, y) => m.pow(Math.abs(x), y), square: (m, x) => (m === ENGINE ? x ** 2 : m.pow(x, 2)), hypot: (m, x, y) => m.hypot(x, y), hypot3: (m, x, y, z) => m.hypot(x, y, z), sqrt: (m, x) => m.sqrt(Math.abs(x)),
};
const ENGINE = Math as unknown as Loose, OWN = Own as unknown as Loose;
const mathOf = (m: Loose) => Object.fromEntries(Object.entries(MATH).map(([name, f]) => { const R = new Rng(7), s = new Sum(); for (let i = 0; i < 4096; i++) s.num(f(m, R.range(-8, 8), R.range(-8, 8), R.range(-8, 8))); return [name, s.short]; }));

export interface Run {
  seed: number; /** asked for */ ticks: number; /** until the match was over */ played: number;
  /** the whole match in one word: equal = the same match, bit by bit */ sign: string; /** the same for what the two people have pressed in `ticks` steps, whatever became of the match */ inputs: string;
  /** everything up to step 0, 60, 120 .. */ sums: string[]; /** the state after every step, eight letters each, beginning with the line-up before the first one */ frames: string;
  end: { phase: string; period: number; score: number[]; /** goals from the mark */ pens: number[] | null }; seen: Record<string, number>;
  /** the first step after which something is not a number, and what */ nan: [number, string] | null; /** how often the match has asked for chance, the time of day or a function of LOOSE: must be 0 */ asked: number; /** a checksum for every function in MATH */ math: Record<string, string>; /** the same for simmath.ts */ own: Record<string, string>;
}
/** for the test of the test: lays hands on the match before a step, or on what the step has left behind (`done`: nothing works with it any more, and it is not written down yet), or looks at it after one */
export interface Tap { before?(S: Sim, n: number): void; done?(S: Sim, n: number): void; after?(S: Sim, n: number): void; answer?: number }

/** plays it, and writes down every step */
function film(G: Game, ticks: number, tap: Tap) {
  const { S } = G, all = new Sum(), frames: string[] = [], sums: string[] = []; let nan: Run['nan'] = null;
  const look = () => {
    const s = sumOf(S); frames.push(s.short); all.word(s.a); all.word(s.b); if (G.n % BLOCK === 0) sums.push(all.long);
    if (s.nan && !nan) nan = [G.n, Object.entries(listOf(S)).find(([, v]) => v === exact(NaN))?.[0] ?? ''];
  };
  look(); while (G.n < ticks && !G.over) { tap.before?.(S, G.n + 1); G.step(); tap.done?.(S, G.n); look(); tap.after?.(S, G.n); }
  return { played: G.n, sign: all.long, sums, frames: frames.join(''), end: { phase: S.phase, period: S.period, score: [...S.score], pens: S.so ? S.so.kicks.map((k) => k.filter(Boolean).length) : null }, seen: G.seen, nan };
}
function play(seed: number, ticks: number, tap: Tap = {}): Run {
  const [r, asked] = sealed(() => film(new Game(seed), ticks, tap), tap.answer);
  return { seed, ticks, inputs: sentBy(hands(seed), ticks), asked, math: mathOf(ENGINE), own: mathOf(OWN), ...r };
}
function stateAt(seed: number, tick: number, tap: Tap = {}) {
  return sealed(() => { const G = new Game(seed); while (G.n < tick && !G.over) { tap.before?.(G.S, G.n + 1); G.step(); tap.done?.(G.S, G.n); } return listOf(G.S); }, tap.answer)[0];
}

/** One match of two people, no longer than `ticks` steps of 1/60 s */
export function run(seed: number, ticks: number): Run { return play(seed, ticks); }
/** every value of the match after step `tick` */
export function state(seed: number, tick: number): Record<string, string> { return stateAt(seed, tick); }

export interface Verdict { same: boolean; /** false = they have not even pressed the same: nothing below means anything */ inputs: boolean; /** the first step after which they differ, 0 = before the first one already, -1 = never */ tick: number; /** functions of Math that do not give the same */ math: string[]; /** functions of simmath.ts that do not: there must be none */ own: string[] }
/** two runs of the same seed and length, from two engines or from one */
export function compare(a: Run, b: Run): Verdict {
  const n = Math.max(a.frames.length, b.frames.length), inputs = a.seed === b.seed && a.ticks === b.ticks && a.inputs === b.inputs; let at = 0; while (at < n && a.frames.slice(at, at + 8) === b.frames.slice(at, at + 8)) at += 8;
  const other = (p: Record<string, string>, q: Record<string, string>) => Object.keys(MATH).filter((k) => p[k] !== q[k]); return { same: inputs && at >= n && a.sign === b.sign, inputs, tick: at < n ? at / 8 : -1, math: other(a.math, b.math), own: other(a.own, b.own) };
}

export interface Gap { path: string; a: string; b: string; /** units in the last place between two numbers, -1 = they are none */ ulps: number }
/** the values that differ between two states, in the order in which a match keeps them */
export function diff(a: Record<string, string>, b: Record<string, string>): Gap[] {
  const is = (s: string | undefined): s is string => !!s && /^#[0-9a-f]{16}$/.test(s), show = (s: string | undefined) => { if (!is(s)) return s ?? 'missing'; const v = number(s); return Object.is(v, -0) ? '-0' : String(v); };
  const place = (s: string) => { const n = BigInt('0x' + s.slice(1)), sign = 1n << 63n; return n & sign ? sign - n : n; };      // numbers next to each other are one apart, 0 and -0 are both 0
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).map((path) => {
    const p = a[path], q = b[path]; let ulps = -1; if (is(p) && is(q)) { const d = place(p) - place(q); ulps = Number(d < 0n ? -d : d); } return { path, a: show(p), b: show(q), ulps };
  });
}

// ------------------------------------------------------------------ moments put up by hand
/** The half that side t attacks, as that side sees it: (x, z) = metres in front of the goal and to one side of it. Whoever has no place in the scene stays behind the halfway line.
 *  It belongs to the match, so its angles are worked out by simmath.ts too */
function stage(S: Sim, t: Side) {
  const d = S.dir[t], X = (x: number) => d * (F.HX - x); S.setPhase('play'); S.set = null; S.tick = 4;      // everybody looks at the match in every fifth step: the next one
  const put = (p: Pl, x: number, z: number) => { p.x = x; p.z = z; Object.assign(S.plan[p.id], { x, z }); };      // he is not on his way to anywhere else yet
  for (const p of S.ps) if (p.team !== t && p.idx) put(p, -p.x - d, p.z + 2); else put(p, p.x, p.z);
  return {
    /** number `idx` of the attackers (0) or of the others (1) stands there, looks at a point and runs towards it, m/s */
    man(side: Side, idx: number, [x, z]: Point, [tx, tz]: Point, v = 0) { const p = S.ps[(side ? 1 - t : t) * 11 + idx], a = Own.atan2(X(tx) - X(x), d * (tz - z)); put(p, X(x), d * z); return Object.assign(p, { face: a, vx: Own.sin(a) * v, vz: Own.cos(a) * v }); },
    /** he has the ball at his feet */ ball(p: Pl) { S.putBall(p.x + Own.sin(p.face) * 0.6, p.z + Own.cos(p.face) * 0.6); S.gain(p); },
    /** the person on his side plays him */ plays(p: Pl) { S.people.give(S.people.all[p.team], p); },
    /** none of that: a kick-off for the attackers, with nothing left on the clock of the second half of a cup tie */ last() { S.cfg.extra = true; S.period = 2; S.time = S.len; S.placeKickoff(t); S.setPhase('kickoff'); },
  };
}
type Point = readonly [x: number, z: number];
/** `ahead` = the arrow the attack goes along */
export interface Scene { name: string; ticks: number; /** what has to happen in it */ shows: readonly string[]; set(on: ReturnType<typeof stage>): void; /** what the one who attacks presses, and the other one */ keys: readonly [readonly Cue[], readonly Cue[]] }
/** What nine matches can well do without. Only where they stand and what is pressed is made up, everything else is the match as ever: nothing here says that there is a penalty. A press lasts long and comes at a time when nothing hangs on a step */
export const SCENES: readonly Scene[] = [
  { name: 'ceza alanında arkadan kayma, penaltı', ticks: 420, shows: ['slide', 'foul', 'card', 'set penalty', 'kick shot'], keys: [[['ahead', 1, 60], ['KeyD', 210, 240]], [['KeyA', 2, 8]]],
    set({ man, ball, plays }) { ball(man(0, 9, [13, 5], [0, 5], 5)); plays(man(1, 3, [14.8, 5], [0, 5], 7)); } },
  { name: 'kanattan orta', ticks: 180, shows: ['kick cross'], keys: [[['KeyA', 3, 20]], []],
    set({ man, ball }) { man(0, 9, [12, -1], [9, 21]); ball(man(0, 8, [9, 21], [12, -1])); } },
  { name: 'havadan pas, göğüs ve vole', ticks: 240, shows: ['kick lob', 'kick volley'], keys: [[['ahead', 1, 12], ['KeyA', 3, 9], ['KeyD', 50, 58]], []],
    set({ man, ball, plays }) { man(0, 9, [25, 0], [48, 0]); plays(man(1, 3, [8, -20], [25, 0])); ball(man(0, 6, [48, 0], [25, 0])); } },
  { name: 'kale önüne havadan pas, röveşata', ticks: 240, shows: ['kick lob', 'kick bicycle'], keys: [[['ahead', 1, 12], ['KeyA', 3, 9], ['KeyD', 50, 58]], []],
    // He stands where a forward stands anyway, onside by the one defender who is back, and the other forward is free as well: nobody has to come short for the ball. So it comes down 12 m from goal, whenever it is played
    set({ man, ball, plays }) { man(0, 9, [10, 2.85], [28, -4.5]); man(0, 10, [19, -17], [28, -4.5]); plays(man(1, 3, [9.45, 20], [10, 2.85])); ball(man(0, 6, [28, -4.5], [10, 2.85])); } },
  { name: 'kaleci çıkmış, boş kaleye gol', ticks: 240, shows: ['kick shot', 'goal', 'phase goal'], keys: [[['KeyD', 3, 15]], []],
    set({ man, ball }) { man(1, 0, [20, 12], [5, 0]); ball(man(0, 9, [5, 0], [0, 0])); } },
  { name: 'son saniyede santra, uzatma', ticks: 420, shows: ['kick pass', 'phase half', 'extra', 'phase kickoff'], keys: [[['KeyS', 40, 46]], []],
    set({ last }) { last(); } },
];
/** The overhead kick at the edge of what the game allows, and therefore not in SCENES. He starts at the keeper's feet and comes short, so every step by which the ball is played later takes it further from goal, and from 17 m on nobody waits
 *  for it up there (`read` in ai.ts): he takes it down, and the same press is a volley. Three steps are enough for that. lockedge.ts holds every one of these matches against that line */
export const EDGE: Scene = { name: 'kaleden koşarak çıkana havadan pas, röveşatanın sınırı', ticks: 240, shows: ['kick lob', 'kick bicycle'], keys: [[['ahead', 1, 12], ['KeyA', 3, 9], ['KeyD', 50, 58]], []],
  set({ man, ball, plays }) { man(0, 9, [7.5, 0], [30, 0]); plays(man(1, 3, [2.5, -20], [7.5, 0])); ball(man(0, 6, [30, 0], [7.5, 0])); } };
export interface Episode extends Run { name: string; shows: readonly string[] }
/** one scene from its first step on, with side t on the attack */
export function act(scene: Scene, t: Side, seed: number, tap: Tap = {}): Episode {
  const say = (cues: readonly Cue[]) => new Script(cues.map(([key, down, up]) => [key === 'ahead' ? ARROWS[t ? 3 : 1] : key, down, up])), players = () => { const [one, two] = scene.keys.map(say); return t ? [two, one] : [one, two]; };
  const [r, asked] = sealed(() => { const G = new Game(seed, players()); scene.set(stage(G.S, t)); return film(G, scene.ticks, tap); }, tap.answer);
  return { name: `${scene.name}, P${t + 1}`, shows: scene.shows, seed, ticks: scene.ticks, inputs: sentBy(players(), scene.ticks), asked, math: mathOf(ENGINE), own: mathOf(OWN), ...r };
}
/** every scene once for each side, the second time in the rain. As with `run`, two engines can hold theirs against each other: compare(a[i], b[i]) */
export function episodes(): Episode[] { return SCENES.flatMap((s) => ([0, 1] as const).map((t) => act(s, t, t))); }

// ------------------------------------------------------------------ on this machine
/** everything one engine can say about itself, and whether this file would notice if two did not agree */
function check(): boolean {
  // What happens in these nine changes with every change to the game. Nobody has to look for other ones because of it: what may be missing in them is in SCENES
  let bad = 0; const TICKS = 30000, SEEDS = [1, 2, 3, 4, 5, 6, 8, 21, 120], runs: Run[] = [];
  const say = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info && `  (${info})`}`); }, head = (s: string) => console.log('\n' + s);
  const where = (v: Verdict) => (v.same ? '' : `${v.inputs ? '' : 'girdiler başka, '}adım ${v.tick}, Math: ${v.math.join(' ') || 'aynı'}, simmath: ${v.own.join(' ') || 'aynı'}`);

  head('1. AYNI MOTORDA İKİ KEZ  P1 klavye, P2 kumanda');
  for (const seed of SEEDS) {
    const a = run(seed, TICKS), text = JSON.stringify(a), b = run(seed, TICKS), v = compare(JSON.parse(text) as Run, b), { score, pens, period } = a.end; runs.push(a);
    say(`tohum ${seed} bit bit aynı`, v.same && text === JSON.stringify(b), where(v) || `${a.sign}, ${a.played} adım, ${period}. bölüm, ${score.join('-')}${pens ? ` pen ${pens.join('-')}` : ''}, ${Math.round(text.length / 1024)} KB`);
  }
  { // whatever a file keeps outside its match would leak from one into the other
    const pair = [runs[0], runs[1]], split = sealed(() => { const G = pair.map((r) => new Game(r.seed)); for (let n = 1; n <= TICKS && G.some((g) => !g.over); n++) for (const [i, g] of G.entries()) { if (g.over) continue; g.step(); if (sumOf(g.S).short !== pair[i].frames.slice(n * 8, n * 8 + 8)) return n; } return -1; })[0];
    say('iki maç aynı anda, adım adım sırayla: birbirine karışmaz', split < 0, split < 0 ? '' : `adım ${split}`);
  }

  head('2. DIŞARIDAN GELEN BİR ŞEY');
  const seats = runs.map((r) => r.inputs); say('her tohumun girdileri kendine özgü', new Set(seats).size === SEEDS.length);
  const nan = runs.filter((r) => r.nan); say('durumda NaN yok', !nan.length, nan.map((r) => `tohum ${r.seed}: ${r.nan!.join(' ')}`).join(', '));
  const asked = runs.map((r) => r.asked); say('maç Math.random, Date.now ve motorun yuvarladığı hiçbir fonksiyonu sormaz', asked.every((n) => n === 0), asked.join(' '));
  { const r = runs[0], last = r.played, gaps = diff(state(r.seed, last), stateAt(r.seed, last, { answer: 0.5 })).map((g) => g.path); say('rastgele sayı ve saat başka olsa da son adımda her değer aynı', !gaps.length, gaps.slice(0, 5).join(' ')); }
  { // the referees' steps come from the seed, but from dice of their own: a line-up throws those of the match as often as it always did
    const line = SEEDS.map((seed) => new Game(seed).S), steps = line.flatMap((S) => S.refs.map((o) => o.ph)), thrown = line.map((S, i) => (S.rng.s - SEEDS[i]) / 0x6d2b79f5), want = line.map((S) => S.ps.reduce((n, p) => n + (p.role === 'DF' || p.role === 'MF' ? 5 : 4), 1));
    say('hakemlerin adımı tohumdan gelir, her birininki başka', new Set(steps).size === steps.length && steps.every((v) => v >= 0 && v < 1)); say('bunun için maçın zarı atılmaz', thrown.join() === want.join(), `kuruluşta ${thrown.join(' ')} zar`);
  }

  head('3. NELER OYNANDI');
  const acts = episodes(), again = episodes(); for (const [i, a] of acts.entries()) {
    const text = JSON.stringify(a), v = compare(JSON.parse(text) as Episode, again[i]), none = a.shows.filter((k) => !a.seen[k]);
    say(`sahne ${a.name}: oldu, bit bit aynı, motora bir şey sormadı`, v.same && text === JSON.stringify(again[i]) && !none.length && !a.nan && !a.asked, [none.length ? `HİÇ GÖRÜLMEDİ: ${none.join(', ')}` : a.shows.join(', '), where(v), a.nan && `NaN ${a.nan.join(' ')}`, a.asked && `${a.asked} soru`, a.sign].filter(Boolean).join('; '));
  }
  const count = (l: readonly Run[]) => { const seen: Record<string, number> = {}; for (const r of l) for (const [k, n] of Object.entries(r.seen)) seen[k] = (seen[k] ?? 0) + n; return seen; }, alone = count(runs), seen = count([...runs, ...acts]);
  const need = ['seat 0', 'seat 1', 'kick pass', 'kick through', 'kick lob', 'kick cross', 'kick shot', 'kick header', 'kick volley', 'kick bicycle', 'tackle', 'slide', 'trick', 'save', 'post', 'goal', 'foul', 'card', 'set throwin', 'set corner', 'set goalkick', 'set freekick', 'set penalty', 'phase half', 'extra', 'shootout', 'so', 'phase full'], none = need.filter((k) => !seen[k]);
  // a handful at most in nine matches, so the next change to the game may leave them without any: for these there are the scenes. The matches themselves still have to bring everything else
  const rare = ['kick cross', 'kick volley', 'kick bicycle', 'goal', 'card', 'set penalty', 'extra'], lacks = need.filter((k) => !rare.includes(k) && !alone[k]);
  say('nadir olmayan her şey dokuz maçın kendisinde', !lacks.length, `${lacks.length ? `HİÇ GÖRÜLMEDİ: ${lacks.join(', ')}; ` : ''}nadirler: ${rare.map((k) => `${k} ${alone[k] ?? 0}`).join(', ')}`);
  say('pas, şut, çalım, müdahale, kart, duran top, penaltı, gol, devre, uzatma ve seri penaltı görüldü', !none.length, none.length ? `HİÇ GÖRÜLMEDİ: ${none.join(', ')}` : need.map((k) => `${k} ${seen[k]}`).join(', ')); say('her maç sonuna kadar oynandı', runs.every((r) => r.end.phase === 'full'));

  head('4. BU DOSYA BİR FARKI GÖRÜR MÜ');
  // The bit is turned in what a step has left behind, not in what it begins with. A step that begins with it goes on working with it: x + vx / 60 may well be rounded to the old x again, and the bit is left in vx and in the notes of where he stood
  const flip = (v: number) => { load(v); U32[0] ^= 1; return F64[0]; }, nudged = (at: number): Tap => ({ done: (S, n) => { if (n === at) S.ps[9].x = flip(S.ps[9].x); } });
  // Whoever is met through somebody else first, as his rival or his target, has his path through him: it is not always ps.9.x. So the list is asked where it has him, with a word in place of the number, which is put back at once
  const pathOf = (S: Sim) => { const p: { x: unknown } = S.ps[9], x = p.x; p.x = '<x>'; const path = Object.entries(listOf(S)).find(([, v]) => v === '<x>')?.[0] ?? ''; p.x = x; return path; };
  const told = (gaps: readonly Gap[]) => `${gaps.slice(0, 4).map((g) => `${g.path} ${g.ulps} ulp`).join(', ')}${gaps.length > 4 ? ` ve ${gaps.length - 4} değer` : ''}`;
  { const AT = 600, MORE = 60, r = runs[0], nudge = nudged(AT), xs: number[] = [], paths: string[] = [], lists: Record<string, string>[] = [];
    const plain = play(r.seed, AT + MORE, { after: (S, n) => { if (n < AT) return; xs[n] = S.ps[9].x; lists[n] = listOf(S); paths[n] = pathOf(S); } });
    say('aynı ölçüm, hiçbir bite dokunmadan: fark yok', plain.played === AT + MORE && plain.frames === r.frames.slice(0, plain.frames.length), `${plain.played} adım`);
    const found = [AT, AT + 1].map((at) => {
      const tap = nudged(at), v = compare(plain, play(r.seed, AT + MORE, tap)), a = state(r.seed, at), b = stateAt(r.seed, at, tap), gaps = diff(a, b), path = paths[at];
      return { ok: v.inputs && v.tick === at && gaps.length === 1 && gaps[0].path === path && gaps[0].ulps === 1 && a[path] === exact(xs[at]) && b[path] === exact(flip(xs[at])), info: `adım ${v.tick}: ${told(gaps)}` };
    });
    say('bir oyuncunun yerinin son biti: adımı ve değeri bulur', found.every((f) => f.ok), found.map((f) => f.info).join('; '));
    // From the next step on the match has the bit. Whether it copies it, spreads it or rounds it away is up to its rules, and nobody asks for one of them here. But no step may have another value and the same checksum
    const follow = (tap: Tap) => {
      const other: number[] = []; let next: Gap[] = []; const q = play(r.seed, AT + MORE, { ...tap, after: (S, n) => { if (n < AT) return; const gaps = diff(lists[n], listOf(S)); if (gaps.length) other.push(n); if (n === AT + 1) next = gaps; } });
      const missed = other.filter((n) => q.frames.slice(n * 8, n * 8 + 8) === plain.frames.slice(n * 8, n * 8 + 8)); return { ok: compare(plain, q).tick === AT && other[0] === AT && !missed.length, steps: other.length, info: `${other.length}/${MORE + 1} adımda başka değer; adım ${AT + 1}: ${told(next) || 'maç biti yuvarlamış'}${missed.length ? `; GÖRÜLMEDİ: adım ${missed.join(' ')}` : ''}` };
    };
    const once = follow(nudge); say('o bit maçla yürürken: değeri başka olan her adımın özeti de başka', once.ok, once.info);
    // and an engine that gets this number wrong in every step, so that the next one differs whatever the match does with the first bit
    const always = follow({ done: (S, n) => { if (n >= AT) S.ps[9].x = flip(xs[n]); } }); say('aynı sayı her adımda son bitte başka: sonraki adımı da, hepsini bulur', always.ok && always.steps === MORE + 1, always.info);
    const path = (to: number[][]): Tap => ({ after: (S) => { to.push([S.ball.x, S.ball.z]); } }), A: number[][] = [], B: number[][] = []; play(r.seed, TICKS, path(A)); const q = play(r.seed, TICKS, { ...nudge, ...path(B) }), w = compare(r, q), far = A.findIndex(([x, z], i) => !B[i] || Math.hypot(x - B[i][0], z - B[i][1]) > 1);
    say('o tek bitle maçın sonuna kadar: iki maç aynı sayılmaz, ilk fark yine o adım', !w.same && w.inputs && w.tick === AT, `top 1 m ayrı: ${far < 0 ? 'hiç' : `adım ${far + 1}, ${((far + 1 - AT) * DT).toFixed(1)} s sonra`}, sonuç ${r.end.score.join('-')} yerine ${q.end.score.join('-')}`); }
  { const AT = 60, v = compare(acts[0], act(SCENES[0], 0, acts[0].seed, nudged(AT))); say('aynısı bir sahnede', !v.same && v.inputs && v.tick === AT, `adım ${v.tick}`); }
  { // Engines that round the functions of Math in another way, as accurately as any other. One of them has only another sine, and it is found. No match may notice, and no scene
    const r = runs[0], bit = (real: Loose[string]) => (...x: number[]) => { const v = real(...x); if (!v || !Number.isFinite(v)) return v; load(v); U32[0] ^= 1; return F64[0]; }, one = compare(r, swapped(['sin'], bit, () => play(r.seed, TICKS))), all = compare(r, swapped(LOOSE, bit, () => play(r.seed, TICKS))), loose = Object.keys(MATH).filter((k) => k !== 'square' && k !== 'sqrt');
    say('sinüsü son bitte başka olan bir motor: maç bit bit aynı, başka olan fonksiyon bulunur', one.same && one.math.join() === 'sin' && !one.own.length, where(one) || one.math.join(' ')); say('hepsi son bitte başka olan bir motor: maç yine bit bit aynı', all.same && all.math.join() === loose.join() && !all.own.length, where(all) || all.math.join(' '));
    const off = swapped(LOOSE, bit, episodes).flatMap((e, i) => { const v = compare(acts[i], e); return v.same && v.math.join() === loose.join() && !v.own.length ? [] : [`${e.name}: ${where(v) || v.math.join(' ')}`]; }); say('o motorda her sahne de bit bit aynı', !off.length, off.join('; ') || `${acts.length} sahne`);
  }

  head('5. BU MOTORUN MATEMATİĞİ  tarayıcınınkiyle karşılaştır');
  for (const [name, cold, hot] of [['Math', runs[0].math, mathOf(ENGINE)], ['simmath, her motorda bu olmalı', runs[0].own, mathOf(OWN)]] as const) { say(`${name}: derleyici ısındıktan sonra da aynı`, Object.keys(MATH).every((k) => cold[k] === hot[k])); console.log('    ' + Object.entries(hot).map(([k, v]) => `${k} ${v}`).join('  ')); }
  { const R = new Rng(7); let n = 0; for (let i = 0; i < 4096; i++) { const x = R.range(-8, 8); if (x ** 2 !== x * x) n++; } console.log(`    x ** 2 ile x * x: 4096 sayıda ${n} fark`); }
  { let n = 0; const t = performance.now(); for (const seed of SEEDS) { const G = new Game(seed); while (G.n < TICKS && !G.over) G.step(); n += G.n; } console.log(`    hız: adım başına ${(((performance.now() - t) * 1000) / n).toFixed(1)} µs, ${n} adım`); }
  console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); return !bad;
}

const host = (globalThis as { process?: { argv: string[]; exitCode?: number } }).process;
if (host && /[\\/]lockcheck\.ts$/.test(host.argv[1] ?? '')) {
  const [seed, ticks] = host.argv.slice(2).map(Number); if (seed >= 0 && ticks > 0) console.log(JSON.stringify(run(seed, ticks))); else if (!check()) host.exitCode = 1;
}
