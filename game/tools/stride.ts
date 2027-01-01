// node --experimental-transform-types tools/stride.ts - how a man without the ball sets off, brakes and turns, and what his head does meanwhile. The real Actors with real bones, without a browser
// 1. laboratory: whatever the match does from one step to the next, his head is not somewhere else in the next picture
// 2. films of one man: off the mark, from a walk into a run, brakes, cuts. Trunk and arms, his steps, his head
// 3. whole matches: where he looks, before a pass gets to him and otherwise; nobody jumps; the match does not feel any of it
// The number before the arrow is written down here, not measured again: what this tool said before src/player/sway.ts and src/game/heed.ts, or, for the slide in 1. and the walk, the braking and the feet in 2.,
// with those parts switched off in today's body. The exit code is 1 when a limit is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, newRub, type Input, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); };
const pick = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity), least = (a: number[]) => -most(a.map((x) => -x)), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

// the real Actors with real bones; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, ch, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; W.window = W;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), { Body, newCue } = await import('../src/player/body.ts'), { CLIPS } = await import('../src/player/clips.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
type P = [number, number, number];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (a: P) => hyp(...a), angle = (a: P, b: P) => Math.acos(clamp((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (len(a) * len(b) || 1), -1, 1)) * DEG;

// ------------------------------------------------------------------ 1. one body and a cue that jumps
/** `hop` = cm his head moves in the worst picture beyond what it moves in the ones around it, `spin` = degrees a second it turns at most. `script` writes what the match says in step i */
function lab(script: (i: number, C: any) => void, hz = 60) {
  R = new Rng(3); const v = W.__view({ height: 1, bulk: 1 }), b: any = new Body(v), C: any = newCue(), n = hz / 60, at: P[] = [], yaw: number[] = [], H = v.rig.idx.head, f = new V3(); b.view.root.scale.multiplyScalar(1.1); let x = 0, z = 0;
  for (let i = 0; i < 120 * n; i++) { script(Math.floor(i / n), C); x += C.vx / hz; z += C.vz / hz; C.x = x; C.z = z; b.update(1 / hz, C, i / hz); const p = v.rig.wp[H], c = Math.cos(C.f), s = Math.sin(C.f); at.push([(p.x * c + p.z * s) * 1.1, p.y * 1.1, (p.z * c - p.x * s) * 1.1]); f.set(0, 0, 1).applyQuaternion(v.rig.wq[H]); yaw.push(Math.atan2(f.x, f.z) + C.f); }
  const d = at.slice(1).map((p, i) => len(sub(p, at[i]))); return { hop: 100 * most(d.slice(58 * n, 64 * n).map((x, i) => x - Math.min(d[i + 58 * n - 1], d[i + 58 * n + 1]))), spin: most(yaw.slice(50 * n).map((a, i) => Math.abs(wrap(a - yaw[i + 50 * n - 1])) * DEG * hz)) };
}
const running = (v: number) => (_: number, C: any) => { C.vx = 0; C.vz = v; C.wish = 1; C.look.set(4, 0.2, 60); };
/** what it was, and what it may be. A man who loses 3 m/s in a step does not lose them with his head: that one goes on */
const LAB: [string, number, number, (i: number, C: any) => void][] = [
  ['göğsüyle aldığı toptan hemen sonra bir yenisi', 27.7, 4, (i, C) => { running(6.5)(i, C); C.clip = i > 30 ? 'chest' : ''; C.t = i < 60 ? (i - 31) / 60 : 0; }],
  ['arkasında rakip varken bir adımda yavaşlar', 25.2, 8, (i, C) => { running(i < 60 ? 5.6 : 2.6)(i, C); C.rub = { ...newRub(), press: 0.9, x: 0, z: -1, d: 0.8 }; }],
  ['kaymaya girerken yüzü bir adımda başka yana döner', 11.6, 6, (i, C) => { running(i < 60 ? 2 + Math.max(0, i - 44) * 0.36 : 8)(i, C); if (i >= 60) { C.f = -0.85; C.clip = 'slide'; C.t = (i - 60) / 60; } }],
];
/** and heads that have to turn: degrees a second */
const HEADS: [string, number, (i: number, C: any) => void][] = [
  ['top arkasından bir omzundan ötekine geçer', 962, (i, C) => { running(6)(i, C); C.look.set((60 - i) * 0.09, 0.2, (i / 60) * 6 - 12); }],
  ['topa bakarken gövdesi 0.25 s içinde 150° döner', 1030, (i, C) => { running(4)(i, C); C.look.set(6, 0.2, 5); C.f = clamp((i - 60) / 15, 0, 1) * 2.6; C.x = C.z = 0; C.vx = Math.sin(C.f) * 4; C.vz = Math.cos(C.f) * 4; }],
];

// ------------------------------------------------------------------ 2. one man on the pitch: seconds, arrows, sprint
type Leg = [number, number, number, boolean?];
interface Boot { ankle: P; sole: P[]; lock: boolean; flat: boolean }
interface Shot { t: number; v: number; /** along the way he goes, m/s2 */ a: number; /** seen from his hips, along his way: chest and hands, m */ chest: number; hands: number[]; /** degrees the elbows are bent */ elbow: number; /** from hand to hand, m */ span: number; hip: P; head: P; /** degrees his nose and his chest are off the ball, level */ nose: number; ball: number; /** which way his head points on the pitch, degrees */ yaw: number; boots: Boot[] }
interface Film { shots: Shot[]; /** a number for every step of the simulation */ log: number[] }
const COURSES: Record<string, Leg[]> = { 'durarak kalkış': [[0.7, 0, 0], [1.3, 1, 0]], 'yürüyüşten koşuya': [[1.3, 0.28, 0], [1.3, 1, 0, true]], fren: [[1.7, 1, 0, true], [1.3, 0, 0]], 'geri dönüş': [[1.4, 1, 0, true], [1.2, -1, 0, true]], 'yana kesme': [[1.4, 1, 0, true], [1, 0, 1, true]] };
/** when the arrows change */
const TURN = (c: string) => COURSES[c][0][0];
function film(path: Leg[], end: 0 | 1, seed: number, parts = 1): Film {
  R = new Rng(seed * 31 + 1); const s = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8]), I = newInput(), p = s.ps[9]; if (end) s.dir = [-1, 1]; const d = s.dir[0]; s.setPhase('play'); s.set = null; for (const q of s.ps) if (q.idx && q !== p) q.off = true;
  s.resetTo(p); Object.assign(p, { x: -8 * d, z: 0, face: (Math.PI / 2) * d, ph: R.next() }); s.ctrl = p; s.putBall(p.x + d * 24, -16); s.ball.lastTeam = 0; s.now = s.sinceKick = 1; s.tick = 4; s.rules.off = null; s.rules.second = null;
  const A: any = new Actors(s, TEAM, TEAM), a = A.a[p.id], G: Rig = a.view.rig, at = (n: string, x = 0, y = 0, z = 0): P => A.joint(a, G.idx[n], new V3(), x, y, z).toArray(), f: Film = { shots: [], log: [] }, T = path.reduce((n, q) => n + q[0], 0); A.sync(true); let t = 0, was = 0, way = p.face; const top = p.speed; A.heed[p.id] = { read() {}, clear() {} };      // here his eyes stay on the ball; where they go otherwise is a matter of whole matches
  for (let i = 0; i < T * 60; i++) {
    let u = i * DT + 1e-6, k = path[path.length - 1]; for (const q of path) { if (u < q[0]) { k = q; break; } u -= q[0]; } I.mx = k[1] * d; I.mz = k[2]; I.sprint = !!k[3]; p.speed = top * (hyp(k[1], k[2]) || 1) /* the arrows know no walk */; A.prev(); s.step(DT, I); s.events.length = 0; f.log.push(p.x, p.z, p.face, p.vx, p.vz, s.rng.s); const v = hyp(p.vx, p.vz), acc = (v - was) / DT; was = v;
    for (let j = 1; j <= parts; j++) {
      A.update(DT / parts, j / parts, CAM, (t += DT / parts), 900); if (j < parts) continue; if (v > 1.2) way = Math.atan2(p.vx, p.vz); const hip = at('hips'), along = (q: P) => (q[0] - hip[0]) * Math.sin(way) + (q[2] - hip[2]) * Math.cos(way), head = at('head', 0, 0.11, 0.07), nose = sub(at('head', 0, 0.11, 1), at('head', 0, 0.11, 0)), l = at('handL'), r = at('handR'), to = Math.atan2(A.ball.x - head[0], A.ball.z - head[2]), yaw = Math.atan2(nose[0], nose[2]);
      f.shots.push({ t, v, a: acc, chest: along(at('neck')), hands: [along(l), along(r)], elbow: mean(['L', 'R'].map((S) => 180 - angle(sub(at('arm' + S), at('fore' + S)), sub(at('hand' + S), at('fore' + S))))), span: len(sub(l, r)), hip, head, nose: Math.abs(wrap(to - yaw)) * DEG, ball: Math.abs(wrap(to - p.face)) * DEG, yaw: yaw * DEG, boots: ['L', 'R'].map((S, q): Boot => { const e = a.ft[q]; return { ankle: at('foot' + S), sole: [at('foot' + S, 0, -0.084, -0.045), at('toe' + S, 0, -0.019, 0), at('toe' + S, 0, -0.017, 0.065)], lock: e.lock, flat: e.lock && Math.abs(e.pit) < 0.05 }; }) });
    }
  }
  return f;
}
const SEEDS = [1, 2, 3, 4], NAMES = Object.keys(COURSES), FILMS: Record<string, Film[]> = Object.fromEntries(NAMES.map((c) => [c, SEEDS.flatMap((seed) => ([0, 1] as const).flatMap((end) => [1, -1].map((m) => film(COURSES[c].map(([t, x, z, r]): Leg => [t, x, z * m, r]), end, seed))))])), ALL = NAMES.flatMap((c) => FILMS[c]);
const span = (f: Film, a: number, b: number) => f.shots.filter((q) => q.t > a && q.t <= b + 1e-6), pairs = (f: Film) => f.shots.slice(1).map((q, i): [Shot, Shot] => [f.shots[i], q]), late = (c: string, a: number, b: number, g: (S: Shot[]) => number) => mean(FILMS[c].map((f) => g(span(f, TURN(c) + a, TURN(c) + b)))), each = (g: (f: Film) => number[]) => ALL.flatMap(g);
const pump = (S: Shot[]) => 100 * mean([0, 1].map((h) => most(S.map((q) => q.hands[h] - q.chest)) - least(S.map((q) => q.hands[h] - q.chest)))), low = (b: Boot) => least(b.sole.map((x) => x[1]));
/** metres from one footfall to the next while he pushes hard */
const step = (fs: Film[]) => mean(fs.flatMap((f) => { let n = 0, l = 0; for (const [p, q] of pairs(f)) if (Math.abs(q.a) > 7 && q.v > 1) { l += hyp(q.hip[0] - p.hip[0], q.hip[2] - p.hip[2]); for (const j of [0, 1]) if (!p.boots[j].lock && q.boots[j].lock) n++; } return n ? [l / n] : []; }));
const slides = (f: Film) => pairs(f).filter(([p]) => p.t > 0.3).flatMap(([p, q]) => [0, 1].flatMap((j) => (p.boots[j].flat && q.boots[j].flat ? [(100 * hyp(q.boots[j].ankle[0] - p.boots[j].ankle[0], q.boots[j].ankle[2] - p.boots[j].ankle[2])) / DT] : []))), spins = (f: Film) => pairs(f).map(([p, q]) => (wrap((q.yaw - p.yaw) / DEG) * DEG) / DT), moves = (f: Film) => pairs(f).map(([p, q]) => 100 * len(sub(sub(q.head, q.hip), sub(p.head, p.hip))));
/** degrees his nose is off the ball in a turn, as long as a neck gets there */
const noses = () => ['geri dönüş', 'yana kesme'].flatMap((c) => FILMS[c].flatMap((f) => span(f, TURN(c), TURN(c) + 0.7).filter((q) => q.ball < 95).map((q) => q.nose))), of = (g: (q: Shot) => number, how: (a: number[]) => number = mean) => (S: Shot[]) => how(S.map(g));
/** what is measured, what it was, and what it has to be */
const M: [string, number, () => number, (x: number, was: number) => boolean][] = [
  ['durarak kalkışta kol salınımı, ilk 0.45 s, cm', 56.2, () => late('durarak kalkış', 0.05, 0.45, pump), (x, w) => x > w * 1.3], ['yürüyüşten koşuya kol salınımı, ilk 0.4 s, cm', 49.3, () => late('yürüyüşten koşuya', 0.05, 0.4, pump), (x, w) => x > w * 1.2], ['yürüyüşten koşuya dirsek, 0.12 s sonra, derece', 64.7, () => late('yürüyüşten koşuya', 0.09, 0.15, of((q) => q.elbow)), (x, w) => x > w + 6],
  ['yürüyüşten koşuya göğüs kalçanın önünde, cm', 29.5, () => 100 * late('yürüyüşten koşuya', 0, 0.5, of((q) => q.chest, most)), (x, w) => Math.abs(x - w) < 5], ['frene girerken göğüs hâlâ önde, 0.1 s sonra, cm', -1.24, () => 100 * late('fren', 0.08, 0.12, of((q) => q.chest)), (x, w) => x > w + 4], ['frende göğüs kalçanın gerisinde, cm', 18.1, () => -100 * late('fren', 0, 0.6, of((q) => q.chest, least)), (x, w) => Math.abs(x - w) < 3],
  ['durunca göğüs öne taşar, cm', 0.08, () => 100 * late('fren', 0.4, 1.3, (S) => most(S.map((q) => q.chest)) - S[S.length - 1].chest), (x) => x > 1.5 && x < 8], ['frenin ilk 0.3 saniyesinde kol salınımı, cm', 36.8, () => late('fren', 0.12, 0.3, pump), (x, w) => x < w * 0.85], ['frende iki el arası, cm', 108, () => 100 * late('fren', 0.12, 0.35, of((q) => q.span)), (x, w) => x > w - 5 && x < 130], ['durduktan 0.1 s sonra dirsek, derece', 10.8, () => late('fren', 0.42, 0.48, of((q) => q.elbow)), (x, w) => x > w + 6],
  ['sert itişte adım boyu, m', 1.65, () => step(ALL), (x, w) => x < w * 0.9], ['dönerken burun topa, ortanca derece', 17.5, () => pick(noses()), (x) => x < 8], ['dönerken burun topa, %90 derece', 59.2, () => pick(noses(), 0.9), (x) => x < 25],
  ['baş dönüşü, en hızlı derece/s', 690, () => most(each(spins).map(Math.abs)), (x) => x < 500], ['baş hızının karede değişimi, %99 derece/s', 141, () => pick(each((f) => { const v = spins(f); return v.slice(1).map((x, i) => Math.abs(x - v[i])); }), 0.99), (x, w) => x < w * 0.5], ['baş kalçaya göre, karede en çok cm', 6.38, () => most(each(moves)), (x, w) => x < w],
  ['düz basan ayak, ort cm/s', 2.58, () => mean(each(slides)), (x) => x < 5], ['düz basan ayak, en çok cm/s', 25.2, () => most(each(slides)), (x) => x < 45], ['taşıyan taban havada, en çok cm', 0.7, () => 100 * most(each((f) => f.shots.flatMap((q) => q.boots.filter((b) => b.lock).map(low)))), (x) => x < 2], ['krampon çimin altında, en çok cm', 0.21, () => -100 * least(each((f) => f.shots.flatMap((q) => q.boots.map(low)))), (x) => x < 0.5],
];
const num = (x: number) => (Math.abs(x) < 9.95 ? x.toFixed(2) : x.toFixed(Math.abs(x) < 99.5 ? 1 : 0));

// ------------------------------------------------------------------ 3. matches, the same as in contacts.ts
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
interface Eyes { /** pictures of men without the ball in open play, and how many of them have their eyes on it */ n: number; on: number; /** looks at something else that last long enough to be one, and how long */ looks: number[]; /** one number per pass that arrives: seconds he has looked round on its way or just before it was played; degrees off the ball in the last moment */ before: number[]; last: number[]; jumps: string[]; /** fastest turns of a head */ spin: number[]; sim: number }
function match(m: number, drawn = true): Eyes {
  R = new Rng(12345 + m); const luck = new Rng(777 + m), seed = [733, 214][m], s: any = new Sim({ half: 110, difficulty: 0.76, seed, human: true, style: STYLES[1 + m] }, [0.8, 0.8]), I: Input = newInput(), idle = newInput(), A: any = drawn ? new Actors(s, TEAM, TEAM) : null, game: any = (W.__game = { S: s, ctl: {} }), o: Eyes = { n: 0, on: 0, looks: [], before: [], last: [], jumps: [], spin: [], sim: 0 }; s.wet = 1; (0, eval)(BOT);
  interface Look { off: number; t: number; yaw: number; rel: P[] } const log: Look[][] = Array.from({ length: 22 }, () => []), away = Array(22).fill(0), cut = () => { A?.sync(true); for (const l of log) l.length = 0; away.fill(0); }; let had: Pl | null = null; s.setPhase('kickoff');
  for (let i = 0; i < 60 * 245 && s.phase !== 'full' && !s.so; i++) {
    { const own = R; R = luck; game.ctl.bot(I); R = own; } A?.prev(); s.step(DT, ['play', 'setpiece', 'kickoff'].includes(s.phase) ? I : idle); for (const b of BTNS) I[b].pressed = I[b].released = false; for (const e of s.events) if (e.e === 'phase' && e.p === 'setpiece') { if (s.set?.kind === 'throwin') A?.ease(); else cut(); } s.events.length = 0;
    if (s.phase === 'goal' && s.phaseT > 0.6) { s.afterGoal(s.lastGoal === 0 ? 1 : 0); cut(); } if (s.phase === 'half') { s.nextHalf(); cut(); } o.sim = (Math.imul(o.sim ^ (Math.fround(s.ball.x * 1e4) | 0) ^ s.rng.s, 16777619) + i) | 0; if (!A) continue; A.update(DT, [0, 0.5][m], CAM, i * DT, 900);
    const own: Pl | null = s.ball.owner; if (own && own !== had && own.idx && own.state === 'move' && s.phase === 'play') { const L = log[own.id]; if (L.length > 60) { o.before.push(L.slice(-110, -14).filter((q) => q.off > 32).length * DT); o.last.push(mean(L.slice(-14, -1).map((q) => q.off))); } } had = own ?? had;
    for (const p of s.ps as Pl[]) {
      const a = A.a[p.id], G: Rig = a.view.rig, L = log[p.id], r = a.view.root.position, free = p.state === 'move' && !p.off; if (!free) { L.length = 0; away[p.id] = 0; continue; } const at = (n: string, x = 0, y = 0, z = 0): P => A.joint(a, G.idx[n], new V3(), x, y, z).toArray(), eye = at('head', 0, 0.11, 0.07), ch = a.view.ch, see = sub(at('head', ch[AT.gx], 0.11 + ch[AT.gy], 1.07), eye), nose = sub(at('head', 0, 0.11, 1), at('head', 0, 0.11, 0)), hd = at('head'), h = at('hips');
      const q: Look = { off: angle(see, sub([A.ball.x, A.ball.y, A.ball.z], eye)), t: s.now, yaw: Math.atan2(nose[0], nose[2]) * DEG, rel: [[hd[0] - r.x, hd[1], hd[2] - r.z], [h[0] - r.x, h[1], h[2] - r.z]] }; L.push(q); if (L.length > 130) L.shift(); const n = L.length; if (n > 1 && p.idx) o.spin.push(Math.abs(wrap((q.yaw - L[n - 2].yaw) / DEG) * DEG) / DT);
      if (n > 4) for (const w of [0, 1]) { const d = (j: number) => len(sub(L[j].rel[w], L[j - 1].rel[w])); if (d(n - 2) > 0.12 && d(n - 2) > 1.8 * Math.max(d(n - 3), d(n - 1))) o.jumps.push(`${seed} ${w ? 'kalça' : 'baş'} ${(d(n - 2) * 100).toFixed(0)} cm t${s.now.toFixed(2)} id${p.id}`); }
      if (!p.idx || own === p || s.phase !== 'play') { away[p.id] = 0; continue; } o.n++; if (q.off < 32) { o.on++; if (away[p.id] > 0.12) o.looks.push(away[p.id]); away[p.id] = 0; } else away[p.id] += DT;
    }
  }
  return o;
}

console.log('1. Tek adımda değişen maç, tek beden: başı bir karede ne kadar sıçrar'); for (const [name, was, lim, script] of LAB) { const a = lab(script).hop, b = lab(script, 180).hop; ok(name, a < lim && b < lim, `${num(was)} -> ${num(a)} cm, üç kat sık çizimde ${num(b)} cm`); }
for (const [name, was, script] of HEADS) { const a = lab(script).spin, b = lab(script, 180).spin; ok(name, a < was * 0.75 && b < was * 0.8, `${num(was)} -> ${num(a)} derece/s, üç kat sık çizimde ${num(b)}`); }
console.log('\n2. Topsuz tek oyuncu, önce -> şimdi'); for (const [name, was, get, good] of M) { const x = get(); ok(name, good(x, was), `${num(was)} -> ${num(x)}`); }
{ const slow = NAMES.map((c) => film(COURSES[c], 0, SEEDS[0], 3)), a = most(slow.flatMap(spins).map(Math.abs)), b = mean(slow.flatMap(slides)); ok('ekran üç kat sık çizse de', a < 500 && b < 5 && slow.every((f, i) => f.log.join() === FILMS[NAMES[i]][0].log.join()), `baş ${num(a)} derece/s, basan ayak ${num(b)} cm/s, aynı koşu`); }
console.log('\n3. Maçlar'); const E = [0, 1].map((m) => match(m)), all = <K extends keyof Eyes>(k: K) => E.flatMap((e) => e[k] as any) as any[], N = E.reduce((n, e) => n + e.n, 0), looks = all('looks'), rate = (looks.length * 3600) / N, on = (100 * E.reduce((n, e) => n + e.on, 0)) / N, before = 100 * mean(all('before').map((x) => +(x > 0.15))), last = all('last'), spin = all('spin'), fast = (100 * spin.filter((x) => x > 650).length) / spin.length, jumps = all('jumps');
ok('gözü çoğunlukla topta, arada başka yerde', on > 60 && on < 85 && rate > 18 && rate < 40, `zamanın %80 -> %${num(on)} kadarı topta; başka yere 17.4 -> ${num(rate)} kez / dk`); ok('bir bakış bir bakıştır, dalıp gitmez', pick(looks) > 0.3 && pick(looks) < 0.8 && pick(looks, 0.95) < 2.6, `ortanca ${num(pick(looks))} s, %95 ${num(pick(looks, 0.95))} s`);
ok('pas gelmeden önce çevresine bakmıştır', before > 60, `%44 -> %${num(before)} (${last.length} pas)`); ok('ve top gelirken gözü ondadır', pick(last) < 16 && pick(last, 0.9) < 38, `ortanca 13.9 -> ${num(pick(last))}, %90 34.1 -> ${num(pick(last, 0.9))} derece`);
ok('başı gövdesiyle birlikte savrulmaz', pick(spin, 0.99) < 700 && fast < 0.6 && most(spin) < 1500, `650 derece/s üstü ${num((100 * 22700) / spin.length)} -> ${num(fast)} % kare; %99 1029 -> ${num(pick(spin, 0.99))}, en hızlı ${num(most(spin))}`); ok('kimsenin başı ve kalçası sıçramaz (12 cm)', !jumps.length, `8 -> ${jumps.length} ${jumps.slice(0, 4).join('; ')}`);
ok('maç çizimi hissetmiyor', [0, 1].every((m) => match(m, false).sim === E[m].sim));
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
