// node --experimental-transform-types tools/nearfall.ts - a keeper has thrown himself along the grass, often a second time, and somebody runs by right beside him: do their limbs go through each other in the picture?
// Bone against bone, with and without src/player/footing.ts. The match itself must not notice any of it
// 1. eleven moments of real matches. What the men in them do changes whenever the game does, so by now some of them never come to it: those are named as empty and prove nothing, all the others are held to every limit
// 2. moments that are put up: a real save of keeper.ts, a real man on a fixed run beside him, over his arms, his head and his legs. Nobody decides anything there and no dice are thrown, so they stay what they are.
//    The control is the same run without footing.ts: every place has to show real contact there, otherwise the test is empty and fails
// 3. as many runs that have nothing to step over: not one bone may move for them
// Limits are written here on purpose, and each part is held to them by itself. The exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng, wrapPi } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { flight, plan, reachTime } from '../src/game/keeper.ts';
import { newInput, type Input, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

type Side = 0 | 1; type End = 1 | -1; type P3 = [number, number, number];
const G = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, IDLE = newInput(), hyp = Math.hypot, LEVELS = [0.45, 0.76, 0.95]; let R = new Rng(3), bad = 0; Math.random = () => R.next();
/** scene, side of the keeper, end and level: of 9600 such shots these were the ones in which a leg got into him */
const SCENES: [number, Side, End, number][] = [[3841, 1, 1, 1], [2051, 1, -1, 2], [3824, 1, 1, 1], [3182, 1, 1, 0], [3001, 1, 1, 0], [2390, 1, -1, 2], [2166, 1, -1, 2], [0, 0, 1, 0], [3616, 1, -1, 1], [46, 0, 1, 0], [245, 0, 1, 0]];

// ------------------------------------------------------------------ the skeletons without a browser
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
/** the picture has dice of its own: whoever looks on does not change the match */
const draw = (f: () => void) => { const own = R; R = new Rng(9); f(); R = own; };
const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(52)} ${note}`); }, cm = (x: number) => (x * 100).toFixed(0);

/** asked after every step that is drawn */
type Look = (s: Sim, g: Pl, T: number, A: any) => void;
/** `why` = what it has failed at, '' = it has come to the keeper on the turf; `way` = the match after every single step, see `print` */
interface Told { why: string; way: string[] }
/** `rule`: false = without footing.ts, true = the game as it is; `pics` pictures for every step of the match, 0 = nobody looks on */
type Take = (rule: boolean, pics: number, look: Look) => Told;
const cast = (s: Sim, rule: boolean) => { const A: any = new Actors(s, TEAM, TEAM); if (!rule) A.stepOver = () => {}; return A; };
/** the whole match in one line: its dice, the ball, and of every man where he is, how fast, where he wants to and what he is at */
const print = (s: Sim) => { const b = s.ball; return [s.rng.s, R.s, s.tick, s.phase, b.x, b.y, b.z, b.vx, b.vy, b.vz, b.curl, b.lift, b.owner?.id, b.last?.id, b.target?.id, ...s.ps.flatMap((p) => (p.off ? [] : [p.x, p.z, p.vx, p.vz, p.wx, p.wz, p.face, p.state, p.t, p.clip, p.ph, p.lock, p.cool]))].join(' '); };

/** on the pitch → from the hips of a keeper on the turf: l = towards his head, a = the way he looks, m. `spot` is the way back */
type Lying = Pick<Pl, 'x' | 'z' | 'face' | 'clip'>;
const mirrored = (g: Lying) => (g.clip.endsWith('_M') ? -1 : 1);
function seen(g: Lying, x: number, z: number): [number, number] { const m = mirrored(g), f = Math.sin(g.face), c = Math.cos(g.face); return [(x * c - z * f) * m, x * f + z * c]; }
function turned(g: Lying, l: number, a: number): [number, number] { const m = mirrored(g), f = Math.sin(g.face), c = Math.cos(g.face); return [l * m * c + a * f, a * c - l * m * f]; }
const spot = (g: Lying, l: number, a: number): [number, number] => { const [x, z] = turned(g, l, a); return [g.x + x, g.z + z]; };
function gap(p: Pl, g: Pl) { const [l, a] = seen(g, p.x - g.x, p.z - g.z); return hyp(l - Math.max(-0.5, Math.min(0.75, l)), a); }
/** he lies there, or is on his way along the grass once more */
const lies = (g: Pl) => g.state === 'dive' && !!g.save && (!!g.save.again || (g.save.done && g.t >= g.save.land)) && g.lock - g.t > 0.3 && ['low', 'mid', 'top'].includes(g.save.kind);

// ------------------------------------------------------------------ 1. a moment of a match
function hand(s: Sim, I: Input, T: number, at: [number, number]) {
  const c = s.ctrl, b = s.ball, has = b.owner === c, q = I.shoot, on = has && q.t < 0.2, knows = T > 0.3, x = has ? s.dir[c.team] : (knows ? b.x + b.vx * 0.3 : at[0]) - c.x, z = has ? 0 : (knows ? b.z + b.vz * 0.3 : at[1]) - c.z, l = hyp(x, z) || 1;
  q.pressed = on && !q.down; q.released = !on && q.down; q.down = on; q.t = on ? q.t + DT : 0; I.mx = x / l; I.mz = z / l; I.sprint = true;
}
function scene([n, t, end, k]: (typeof SCENES)[0], ...[rule, pics, look]: Parameters<Take>): Told {
  const way: string[] = [], told = (why: string): Told => ({ why, way });
  R = new Rng(9000 + n); const s = new Sim({ half: 600, difficulty: LEVELS[k], seed: 100 + n, human: true }, [0.8, 0.8]), b = s.ball, u = (1 - t) as Side, g = s.gk(t), by = s.mates(u)[9]; s.dir = (end > 0) === (t === 0) ? [1, -1] : [-1, 1]; const d = s.dir[t], own = (x: number) => F.HX + x * d;
  s.setPhase('play'); s.set = null; s.now = 9; s.tick = n % 5; s.wet = n & 1; const X = d * (R.range(15, 26) - F.HX), Z = R.range(-10, 10), run = newInput();
  for (const p of s.ps) { const [x, z] = s.anchor(p, X, Z, p.team === u); Object.assign(p, { x: Math.max(-F.HX + 2, Math.min(F.HX - 2, x + R.range(-2, 2))), z: z + R.range(-2, 2), face: Math.atan2(X - x, Z - z) }); }
  Object.assign(by, { x: X, z: Z, face: (-d * Math.PI) / 2 }); s.ctrl = u ? s.nearest(0, X, Z, 1) : by; s.putBall(X - d * 0.5, Z); s.gain(by); run.mx = u ? 0 : -d;
  for (let i = R.range(50, 80); i > 0; i--) { by.think = 9; s.step(DT, run); s.events.length = 0; way.push(print(s)); if (b.owner !== by || s.phase !== 'play') return told('şuttan önce topu kaybediyor'); } const dist = own(b.x), from = b.z; if (dist < 7) return told('şut için kaleye çok yakın');
  const to = R.range(-3.6, 3.6), v = R.range(20, 31); g.react = R.range(0.1, 0.19); by.cool = 0.5; s.putBall(b.x, from); (s as any).launch(-d * F.HX, R.range(0.15, 2.3), to, hyp(dist, to - from) / v); b.last = by; b.lastTeam = u; s.sinceKick = 0; s.turnedAt = s.now; b.shot = { by, t: 0, on: false, fine: false, dist, pen: false }; s.lastShot = { by, t: s.now };
  let A: any = null, clock = 0; if (pics) draw(() => { A = cast(s, rule); }); const step = (I: Input) => { if (A) A.prev(); s.step(DT, I); draw(() => { for (let i = 1; i <= pics; i++) A.update(DT / pics, i / pics, CAM, clock + (i * DT) / pics, 900); }); clock += DT; way.push(print(s)); };
  for (let i = 0; ; i++) { step(IDLE); const e = s.events.find((e) => e.e === 'save'); s.events.length = 0; if (e?.e === 'save') { if (e.caught) return told('kaleci topu tutuyor'); break; } if (b.owner || s.phase !== 'play' || i === 119) return told('kurtarış olmuyor'); }
  const I = newInput(), at: [number, number] = [b.x, b.z], t0 = s.now; let got = 9, T = 0;
  while (T < 3 && !(b.owner && got < 8 && T > got + 1.5)) { hand(s, I, T, at); step(I); s.events.length = 0; T = s.now - t0; if (s.phase !== 'play') break; if (b.owner && got > 8) got = T; if (A) look(s, g, T, A); } return told('');
}

// ------------------------------------------------------------------ 2. and 3. a moment that is put up
/** how high the shot comes and how far beside him, m. `again` = a low one, and from the turf once more after it */
const SAVES = { low: [0.3, 1.9], mid: [1, 2], top: [1.9, 2.1], again: [0.3, 1.9] } as const; type Kind = keyof typeof SAVES;
/** steps from the shot to his leap; from the turf to the moment in which the man is level with him; steps a parried ball rolls */
const READY = 9, PASSES = [5, 12], ROLLS = 24;
/** A run in the frame of the keeper on the turf (`seen`): the two places at which the hips of the man pass him, the way he goes, m/s there, what he slows down and how his way bends, m/s2 for `BENDS` s before and after. The ball lies `ball` m further on, `takes` = there he takes it.
 *  By scramble.ts the computer's men run round the middle of him (l 0.125) at 1.05 m, over his hands and his feet that is l 1.18 and -0.93, and nearer when the ball lies there; a person's man goes where the arrows send him, over his head too */
interface Place { at: [number, number][]; way: [number, number]; v: number; slows?: number; bends?: number; ball: number; rival: boolean; takes?: boolean }
const BENDS = 0.6, OVER: Record<string, Place> = {
  'kollar, savunmacı': { at: [[1, 0.35], [1.12, 0.35]], way: [0, -1], v: 6.5, bends: -4, ball: 2.5, rival: false },
  'kafa, kişinin adamı': { at: [[0.85, 0], [0.97, 0]], way: [0, -1], v: 5.5, ball: 1.5, rival: true },
  'bacaklar, savunmacı': { at: [[-0.75, 0], [-0.92, 0]], way: [0, -1], v: 7.5, ball: 2.5, rival: false },
  'göğsünün önü, forvet': { at: [[0.9, 0.4], [0.9, 0.5]], way: [1, 0], v: 5, ball: 2.5, rival: true },
  'ribaunt, forvet': { at: [[0.9, 0.42], [0.9, 0.52]], way: [1, 0], v: 4, slows: 6, ball: 0.5, rival: true, takes: true },
}, CLEAR: Record<string, Place> = {
  'sırtının arkası': { at: [[0.2, -0.7], [0.2, -0.85]], way: [1, 0], v: 6, ball: 2.5, rival: true },
  'ellerinin ötesi': { at: [[1.75, 0], [1.9, 0]], way: [0, -1], v: 6.5, ball: 2.5, rival: false },
  'ayaklarının ötesi': { at: [[-1.5, 0], [-1.65, 0]], way: [0, -1], v: 6.5, ball: 2.5, rival: true },
  '2 m ötesi': { at: [[2.6, 0], [-2.4, 0]], way: [0, -1], v: 7, ball: 2.5, rival: false },
};
/** the most a man runs, pushes and turns in these moments, m/s, m/s2, rad/s, and how many of them find the keeper on the turf */
const real = { v: 0, push: 0, turn: 0, down: 0, all: 0 };
/** a keeper 4 m off his line and nobody else */
function ground(): Sim { const s = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8]), g = s.gk(1); s.dir = [1, -1]; s.setPhase('play'); s.set = null; s.now = 9; s.turnedAt = 9; for (const q of s.ps) q.off = q !== g; Object.assign(g, { x: F.HX - 4, z: 0, vx: 0, vz: 0, face: -Math.PI / 2 }); s.events.length = 0; return s; }
/** Step n of his save. Leap, flight and slide are those of keeper.ts. Only what comes of it is told from here, he beats it away: `resolve` would ask the match for it, and `lunge` of scramble.ts its dice for the second reach */
function dives(s: Sim, kind: Kind, side: End, n: number) {
  const g = s.gk(1), [y, need] = SAVES[kind], o = g.save; if (n === READY) plan(s, g, reachTime(need, y), g.x - 0.3, y, g.z + side * need, 'parry', true, kind === 'again' ? 'low' : kind);
  if (kind === 'again' && o && !o.again && g.t > o.land + 0.25) { const [x, z] = spot(g, 1.45, 0.4), [px, pz] = spot(g, 0.4, 0), hit = 0.2; s.setState(g, 'dive', `gk_againx${mirrored(g) < 0 ? '_M' : ''}`); g.save = { kind: 'low', side: o.side, hit, x, y: F.BALL, z, x0: g.x, z0: g.z, px, pz, land: hit + 0.08, out: 'parry', done: false, shot: false, again: true }; g.lock = hit + 0.95; g.jx = g.vx; g.jz = g.vz; }
  const k = g.save; if (!k) return; g.t += DT; if (!k.done && g.t >= k.hit) { k.done = true; s.ball.last = g; s.ball.lastTeam = 1; s.ball.shot = null; s.turnedAt = s.now; s.stray = true; }
  flight(s, g, DT); g.x += g.vx * DT; g.z += g.vz * DT; s.events.length = 0; if (g.t > g.lock) { g.save = null; g.lock = g.vx = g.vz = 0; s.setState(g, 'move', ''); }
}
/** the same save with nobody there: where it has him after every step, when and where he beats the ball away, and the step in which he is down for good */
interface Alone { at: Lying[]; hits: [number, P3][]; land: number }
const known = new Map<string, Alone>();
function alone(kind: Kind, side: End): Alone {
  const key = kind + side, has = known.get(key); if (has) return has; const s = ground(), g = s.gk(1), o: Alone = { at: [], hits: [], land: 0 };
  for (let n = 0; n <= READY || g.state === 'dive'; n++) { const was = g.save?.done ? g.save : null; dives(s, kind, side, n); o.at.push({ x: g.x, z: g.z, face: g.face, clip: g.clip }); const k = g.save; if (k?.done && k !== was) { o.hits.push([n, [k.x, k.y, k.z]]); o.land = n + Math.ceil((k.land - k.hit) * 60); } } known.set(key, o); return o;
}
/** i = 0..3: another place, another moment and another foot in front each time */
function stage({ at, way, v, slows = 0, bends = 0, ball, rival, takes }: Place, kind: Kind, side: End, i: number, ...[rule, pics, look]: Parameters<Take>): Told {
  R = new Rng(77); const save = alone(kind, side), N = save.land + PASSES[i >> 1], g0 = save.at[N], [l0, a0] = at[i & 1], [wl, wa] = way, s = ground(), g = s.gk(1), b = s.ball, p = s.ps[rival ? 9 : 14], by = s.ps[9], prints: string[] = []; p.off = false;
  // the ball: shot, gloves, once more his gloves, and there it lies
  const [rx, rz] = spot(g0, l0 + wl * ball, a0 + wa * ball), last = save.hits[save.hits.length - 1][0], first = save.hits[0], W: [number, P3][] = [[0, [first[1][0] - 20 * first[0] * DT, 0.3, 0]], ...save.hits, [last + ROLLS, [rx, F.BALL, rz]]];
  const rolls = (n: number) => { const j = W.findIndex(([m]) => m > n); if (j < 0) { Object.assign(b, { x: rx, y: F.BALL, z: rz, vx: 0, vy: 0, vz: 0 }); return; } const [m, o] = W[j - 1], [M, q] = W[j], e = (n - m) / (M - m), w = q.map((x, k) => (x - o[k]) / ((M - m) * DT)); Object.assign(b, { x: o[0] + (q[0] - o[0]) * e, y: o[1] + (q[1] - o[1]) * e, z: o[2] + (q[2] - o[2]) * e, vx: w[0], vy: w[1], vz: w[2] }); if (b.shot) b.shot.t = n * DT; };
  // the man, u seconds after he is level with the keeper: how far along his way, and how far beside it. A bend goes along the body of the keeper
  const run = (u: number) => { const c = Math.max(-BENDS, Math.min(BENDS, u)), I = (c * c) / 2 + c * (u - c), on = v * u - slows * I, pace = v - slows * c; return { on, l: l0 + wl * on + bends * I, a: a0 + wa * on, vl: wl * pace + bends * c, va: wa * pace }; };
  let meets = N; if (takes) while (run((meets - N) * DT).on < ball - 0.3) meets++;      // his boot is so far in front of him
  const runs = (n: number) => {
    const o = run((n - N) * DT), [x, z] = spot(g0, o.l, o.a), [vx, vz] = turned(g0, o.vl, o.va), l = hyp(vx, vz), face = Math.atan2(vx, vz), T = (meets - n) * DT; if (n) { real.v = Math.max(real.v, l); real.push = Math.max(real.push, hyp(vx - p.vx, vz - p.vz) * 60); real.turn = Math.max(real.turn, Math.abs(wrapPi(face - p.face)) * 60); }
    Object.assign(p, { x, z, vx, vz, face, wx: vx / l, wz: vz / l, run: true, trap: takes && T <= 0.25 && T > -0.45 ? { part: 'foot', left: i === 1 || i === 2, dt: T, x: rx, y: F.BALL, z: rz, done: T <= 0 } : null });
  };
  let A: any = null; b.last = by; b.lastTeam = 0; b.shot = { by, t: 0, on: true, fine: false, dist: 12, pen: false };
  for (let n = 0; n <= READY || g.state === 'dive'; n++) {
    if (A) A.prev(); if (n) { s.now += DT; s.tick++; s.phaseT += DT; s.sinceKick = n * DT; } dives(s, kind, side, n); rolls(n); runs(n); if (n === N && !pics) { real.all++; if (lies(g)) real.down++; }
    if (A) draw(() => { for (let k = 1; k <= pics; k++) A.update(DT / pics, k / pics, CAM, (n - 1 + k / pics) * DT, 900); }); else if (pics) draw(() => { A = cast(s, rule); A.a[p.id].ph = i / 4; }); prints.push(print(s)); if (A && n) look(s, g, n * DT, A);
  } return { why: '', way: prints };
}

// ------------------------------------------------------------------ bone against bone
const PARTS: [string, string, string, number][] = [['gövde', 'hips', 'neck', 0.14], ['kafa', 'top', 'top', 0.11], ['kol', 'armL', 'foreL', 0.05], ['kol', 'armR', 'foreR', 0.05], ['önkol', 'foreL', 'handL', 0.045], ['önkol', 'foreR', 'handR', 0.045], ['uyluk', 'thighL', 'shinL', 0.075], ['uyluk', 'thighR', 'shinR', 0.075], ['baldır', 'shinL', 'footL', 0.055], ['baldır', 'shinR', 'footR', 0.055], ['ayak', 'footL', 'toeL', 0.04], ['ayak', 'footR', 'toeR', 0.04]];
const NAMES = [...new Set(PARTS.flatMap(([, a, b]) => [a, b]))], /** what footing.ts may move: legs of those on their feet, arms of a keeper */ LOOSE = { man: /^(shin|foot|toe)/, keeper: /^(fore|hand)/ };
type Bones = Record<string, P3>;
const bones = (A: any, id: number): Bones => Object.fromEntries(NAMES.map((n) => { const a = A.a[id], v = A.joint(a, a.view.rig.idx[n === 'top' ? 'head' : n], new V3(), 0, n === 'top' ? 0.1 : 0, 0); return [n, [v.x, v.y, v.z] as P3]; }));
const off = (a: P3, b: P3) => hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** metres between two lines, p1..q1 and p2..q2. A head is a point */
function between(p1: P3, q1: P3, p2: P3, q2: P3) {
  const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cl = (x: number) => Math.max(0, Math.min(1, x)), d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1) || 1e-9, e = dot(d2, d2) || 1e-9, b = dot(d1, d2), c = dot(d1, r), f = dot(d2, r), den = a * e - b * b;
  let s = den > 1e-6 * a * e ? cl((b * f - c * e) / den) : 0, t = (b * s + f) / e; if (t < 0 || t > 1) { t = cl(t); s = cl((b * t - c) / a); } return hyp(...sub([r[0] + d1[0] * s, r[1] + d1[1] * s, r[2] + d1[2] * s], [d2[0] * t, d2[1] * t, d2[2] * t]));
}
/** how deep the two are in each other at most, m (below 0 = so much air between them), and with what: his part, that of the other one */
function depth(X: Bones, Y: Bones): [number, string, string] {
  let most = -9, his = '', other = ''; for (const [n, a, b, r] of PARTS) for (const [m, c, d, q] of PARTS) { const x = r + q - between(X[a], X[b], Y[c], Y[d]); if (x > most) { most = x; his = n; other = m; } } return [most, his, other];
}
/** an angle between two bones, degrees */
const bend = (a: P3, b: P3, c: P3) => { const u = new V3(...a).sub(new V3(...b)), v = new V3(...c).sub(new V3(...b)); return (u.angleTo(v) * 180) / Math.PI; };

/** one step of the match in the picture. `by` = who is on his run right beside the keeper on the turf, `late` = who is there in the last 0.3 s, when he gets up and footing.ts leaves the two alone */
interface Step { T: number; all: Bones[]; ball: P3; g: number; late: number[]; by: { id: number; v: number; at: string; job: string; again: boolean; /** boots that carry him */ on: boolean[] }[] }
function film(take: Take, rule: boolean, pics: number): Told & { L: Step[] } {
  const L: Step[] = [], told = take(rule, pics, (s, g, T, A) => {
    const all: Bones[] = [], near = s.ball.owner === g ? [] : s.ps.filter((p) => p.idx && !p.off && p.state === 'move' && gap(p, g) < 1.3); for (const p of s.ps) if (!p.off) all[p.id] = bones(A, p.id);
    L.push({ T, all, ball: [A.ball.x, A.ball.y, A.ball.z], g: g.id, late: g.state === 'dive' && g.save?.done && g.lock - g.t <= 0.3 ? near.map((p) => p.id) : [], by: !lies(g) ? [] : near.map((p) => ({ id: p.id, v: hyp(p.vx, p.vz), at: seen(g, p.x - g.x, p.z - g.z).map((x) => x.toFixed(2)).join(','), job: s.ball.owner === p ? 'toplu' : s.who(p) ? 'insan' : 'takım', again: !!g.save!.again, on: A.a[p.id].ft.map((f: any) => f.lock) })) });
  }); return { ...told, L };
}

const DEEP = 0.04;
/** what a whole part comes to. `was`, `now`: steps deeper than DEEP without and with footing.ts, `twice` the same at 120 pictures a second; `parts` = what of the keeper they were in without it; `same` = where two matches first differ; `moved` = the furthest any joint goes beside its place; `gave` = steps in which an arm gave way */
const tally = () => ({ was: 0, now: 0, worst: 0, twice: [0, 0], parts: {} as Record<string, number>, late: 0, same: '', steps: 0, calm: true, moved: 0, air: -9, jump: 0, low: 0, knee: 180, elbow: 180, gave: 0, tall: 0, drag: 0, where: { jump: '', low: '', drag: '' } }); type Tally = ReturnType<typeof tally>;
/** one moment five times: without footing.ts, with it, both at 120 pictures a second, and with nobody looking on */
function compare(name: string, take: Take, K: Tally) {
  const A = film(take, false, 1), B = film(take, true, 1), C = film(take, true, 2), D = film(take, false, 2), men = new Map<number, { a: number; b: number; how: string; left: string; na: number; nb: number; note: string }>();
  for (const X of [B, C, D, film(take, true, 0)]) { const n = Math.max(A.way.length, X.way.length); let i = 0; while (i < n && A.way[i] === X.way[i]) i++; if (i < n || A.why !== X.why) K.same ||= `${name}, adım ${i}`; } K.steps += A.way.length;
  A.L.forEach((a, i) => {
    const b = B.L[i], c = C.L[i], e = D.L[i]; if (!b || !c || !e) return; /* `same` has it already */ const him = b.all[b.g]; if (off(a.ball, b.ball) > 1e-9) K.same ||= `${name}, resimdeki top, T ${a.T.toFixed(2)}`;
    a.all.forEach((X, id) => { const Y = b.all[id], own = id % 11 ? LOOSE.man : LOOSE.keeper; for (const n of NAMES) { const d = off(X[n], Y[n]); K.moved = Math.max(K.moved, d); if (!own.test(n) && d > 1e-9) K.calm = false; } });
    for (const id of a.late) if (depth(b.all[id], him)[0] > DEEP) K.late++;
    for (const m of a.by) {
      const x = depth(a.all[m.id], a.all[a.g]), y = depth(b.all[m.id], him), z = depth(c.all[m.id], c.all[c.g]); let r = men.get(m.id); if (!r) men.set(m.id, (r = { a: -9, b: -9, how: '', left: '', na: 0, nb: 0, note: '' })); if (x[0] > DEEP) { r.na++; K.parts[x[2]] = (K.parts[x[2]] ?? 0) + 1; } if (y[0] > DEEP) r.nb++; if (z[0] > DEEP) K.twice[1]++; if (depth(e.all[m.id], e.all[a.g])[0] > DEEP) K.twice[0]++;
      if (y[0] > r.b) { r.b = y[0]; r.left = `${y[1]}/${y[2]}`; } if (x[0] > r.a) { r.a = x[0]; r.how = `${x[1]}/${x[2]}`; r.note = `${m.job}${m.again ? ', ikinci uzanış' : ''}, T ${a.T.toFixed(2)} yer ${m.at} hız ${m.v.toFixed(1)}`; }
      const p = A.L[i - 1], q = B.L[i - 1], X = a.all[m.id], Y = b.all[m.id], when = `${name}/${m.id} T ${a.T.toFixed(2)}`; if (p) ['L', 'R'].forEach((s, j) => { // what footing.ts adds, from one step to the next
        const f = 'foot' + s, add = (k: 0 | 1 | 2) => Y[f][k] - X[f][k] - (q.all[m.id][f][k] - p.all[m.id][f][k]), v = hyp(add(0), add(1), add(2)) * 60; if (v > K.jump) { K.jump = v; K.where.jump = when; } K.tall = Math.max(K.tall, Y[f][1] - X[f][1]);
        const under = Math.min(X['toe' + s][1], 0.02) - Y['toe' + s][1]; if (under > K.low) { K.low = under; K.where.low = when; } K.knee = Math.min(K.knee, bend(Y['thigh' + s], Y['shin' + s], Y[f])); const side = hyp(add(0), add(2)) * 60; if (m.on[j] && Y[f][1] - X[f][1] < 0.02 && side > K.drag) { K.drag = side; K.where.drag = when; }
      });
    }
    for (const s of ['L', 'R']) if (a.by.length && off(a.all[a.g]['hand' + s], him['hand' + s]) > 0.005) { K.gave++; K.elbow = Math.min(K.elbow, bend(him['arm' + s], him['fore' + s], him['hand' + s])); }
  });
  const o = { why: A.why, near: men.size, was: 0, now: 0, most: -9, worst: -9, rows: [] as string[] }; for (const [id, r] of men) { o.was += r.na; o.now += r.nb; o.most = Math.max(o.most, r.a); o.worst = Math.max(o.worst, r.b); if (Math.max(r.a, r.b) > 0.03) o.rows.push(`  ${name}/${id} ${cm(r.a)} cm ${r.how}, ${r.na} kare → ${cm(r.b)} cm ${r.left}, ${r.nb} kare (${r.note})`); }
  K.was += o.was; K.now += o.now; K.worst = Math.max(K.worst, o.worst); K.air = Math.max(K.air, o.most); return o;
}
/** `full`: the control has to be full by itself. Moments of matches cannot be held to that any more, see `hollow`: with an empty control the first lines say so and prove nothing */
function limits(K: Tally, full: boolean) {
  const none = (n: number) => (full || n ? '' : ' (kontrol boş: bir şey kanıtlamaz)');
  ok('uzuvlar birbirinin içinden geçmiyor', (!full || K.was > 60) && K.now * 5 <= K.was && K.worst < 0.1, `4 cm üstü ${K.was} → ${K.now} kare, en çok ${cm(K.worst)} cm${none(K.was)}`); ok('saniyede 120 resimde de', (!full || K.twice[0] > 60) && K.twice[1] * 5 <= K.twice[0], `${K.twice[0]} → ${K.twice[1]} kare${none(K.twice[0])}`);
  ok('maç aynı: top, sahibi, koşular, zarlar', !K.same && K.steps > 0, K.same ? `ilk fark: ${K.same}` : `${K.steps} adım, 60 ve 120 resimle, adımsız ve resimsiz`); ok('yalnız ayaktakinin bacağı ve kalecinin kolu oynuyor', K.calm, 'gövde, kafa, kalça ve ötekiler birebir');
  ok('bacak sıçramıyor', K.jump <= 9, `eklenen en çok ${K.jump.toFixed(1)} m/s (${K.where.jump}), en çok ${cm(K.tall)} cm yukarı`); ok('basan ayak sürüklenmiyor', K.drag <= 3, `yerdeyken en çok ${K.drag.toFixed(1)} m/s yana (${K.where.drag})`);
  ok('ayak çimin altına inmiyor', K.low <= 0.01, `eskisinden en çok ${(K.low * 100).toFixed(1)} cm aşağı ${K.where.low}`); ok('diz ve dirsek kapanmıyor', K.knee >= 30 && K.elbow >= 30, `diz ${K.knee.toFixed(0)}°, ${K.gave ? `dirsek ${K.elbow.toFixed(0)}°, kol ${K.gave} karede çekildi` : 'hiçbir kol çekilmedi: dirsek sınanmadı'}`);
  console.log(`  bilgi: kaleci kalkarken, oyunun adım attırmadığı son 0.3 saniyede 4 cm üstü ${K.late} kare`);
}

console.log('1. Eski maç sahneleri. En derin iç içelik ve 4 cm üstü kare sayısı, öncesi → şimdi (yer = kalecinin kalçasından başına, baktığı yana)');
{
  const K = tally(), hollow: string[] = []; for (const S of SCENES) { const r = compare(`${S[0]}/${S[2]}`, (...x) => scene(S, ...x), K); for (const x of r.rows) console.log(x); if (!r.near) hollow.push(`${S[0]} ${r.why || 'yerdeki kalecinin yanından geçen yok'}`); else if (r.most <= DEEP) hollow.push(`${S[0]} geçen var, temas yok (${r.most > 0 ? `en derin ${cm(r.most)}` : `en yakın ${cm(-r.most)}`} cm)`); }
  console.log(`  dolu sahne ${SCENES.length - hollow.length}/${SCENES.length}${hollow.length ? `; boşa düşenler:\n    ${hollow.join('\n    ')}` : ''}`); limits(K, false);
}

const KINDS = Object.keys(SAVES) as Kind[];
function every(P: Record<string, Place>, K: Tally, each: (name: string, all: ReturnType<typeof compare>[]) => void) {
  for (const [name, p] of Object.entries(P)) each(name, KINDS.flatMap((kind) => ([1, -1] as const).flatMap((side) => [0, 1, 2, 3].map((i) => compare(`${name} ${kind}${side > 0 ? '' : ' ayna'} ${i}`, (...x) => stage(p, kind, side, i, ...x), K)))));
}
const sum = (x: number[]) => x.reduce((a, b) => a + b, 0);
console.log('\n2. Kurulu anlar: gerçek kurtarış, yerdeki kalecinin üstünden ve dibinden sabit koşular');
{
  const K = tally(), left: string[] = []; every(OVER, K, (name, all) => {
    const was = sum(all.map((r) => r.was)), now = sum(all.map((r) => r.now)), worst = Math.max(...all.map((r) => r.worst)); for (const r of all) if (r.now) left.push(...r.rows);
    ok(name, was > 0 && now * 5 <= was && worst < 0.1, was ? `${all.filter((r) => r.was).length}/${all.length} anda temas, 4 cm üstü ${was} → ${now} kare, en çok ${cm(worst)} cm` : 'KONTROL BOŞ: adımsız da temas yok');
  });
  const arms = (K.parts['kol'] ?? 0) + (K.parts['önkol'] ?? 0), head = K.parts['kafa'] ?? 0; ok('kontrolde kafaya da kollara da basılıyor', head > 0 && arms > 0, Object.entries(K.parts).map(([n, x]) => `${n} ${x}`).join(', ') + ' kare'); limits(K, true);
  if (left.length) console.log(`  4 cm üstü kalanlar (${left.length}):\n${left.slice(0, 20).map((x) => '  ' + x).join('\n')}${left.length > 20 ? '\n    ...' : ''}`);
}
console.log('\n3. Kurulu anlar: üstünden atlanacak bir şey olmayan koşular');
{
  const K = tally(); let n = 0; every(CLEAR, K, (name, all) => { n += all.length; const most = Math.max(...all.map((r) => r.most)); console.log(`  ${name}: ${all.length} an, ${most > -9 ? `arada en az ${cm(-most)} cm` : 'hep uzakta'}`); });
  ok('hiçbirinde temas yok', K.was === 0 && K.twice[0] === 0 && K.air < 0, `${n} an, 4 cm üstü ${K.was} kare`); ok('hiçbir kemik yerinden oynamıyor', K.moved <= 1e-9, `en çok ${(K.moved * 1000).toFixed(3)} mm`); ok('maç aynı: top, sahibi, koşular, zarlar', !K.same && K.steps > 0, K.same ? `ilk fark: ${K.same}` : `${K.steps} adım`);
}
ok('kurulu anlar gerçek: kaleci yerde, koşu oyundaki gibi', real.all > 0 && real.down === real.all && real.v <= 8.6 && real.push <= 24 && real.turn <= 11, `${real.down}/${real.all} an, en çok ${real.v.toFixed(1)} m/s, ${real.push.toFixed(1)} m/s², ${real.turn.toFixed(1)} rad/s`);
console.log(`\n${bad ? bad + ' HATA' : 'hepsi ok'}`); process.exitCode = bad ? 1 : 0;
