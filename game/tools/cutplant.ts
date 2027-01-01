// node --experimental-transform-types tools/cutplant.ts - running with the ball and cutting: is there a boot at the ball when it is touched, does the other one stand still, does he sit down into it before he goes the other way?
// The real Actors with real bones through the arrows and E, without a browser: straight on, cuts of 45 to 180 degrees at a run, with E held and with E let go before, one cut after the other, a rival at his side, passes he
// runs on to. Both goals, both sides, 30, 60 and 144 pictures a second.
// 1. boot and ball  2. boots on the turf, knees, hips  3. the match does not feel any of it, and he answers at once
// WAS = the same films while his legs only found back to the step counter of the match by chance (before src/player/onball.ts). The exit code is 1 when a limit is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity);

// the real Actors with real bones; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

/** seconds, degrees off the way to goal (null = no arrow), E */
type Leg = [number, number | null, boolean?];
interface Scene { path: Leg[]; /** a rival at his side */ by?: boolean; /** he gets the ball on the run: where the pass comes from, m ahead of him and to his side */ pass?: [number, number] }
/** one picture. air = m between the ball and each boot, foot = its ankle, knee = m the knee is on the wrong side of the line from hip to ankle */
interface Shot { t: number; v: number; own: boolean; air: number[]; /** it lies flat on the turf and carries him */ flat: boolean[]; foot: THREE.Vector3[]; knee: number[]; hip: number; head: number; turn: number }
interface Film { hz: number; from: number; shots: Shot[]; /** seconds at which a foot has touched it */ felt: number[]; got: number; log: number[] }

function film(o: Scene, seed: number, side: number, end: number, hz: number): Film {
  R = new Rng(seed * 31 + 1); const s: any = new Sim({ half: 6000, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8]), S: Sim = s, I = newInput(), p = S.ps[9], q = S.ps[14], b = S.ball; S.dir = end > 0 ? [1, -1] : [-1, 1]; S.setPhase('play'); S.set = null;
  for (const m of S.ps) { S.resetTo(m); m.off = m.idx > 0 && m !== p && !(m === q && o.by); m.x = (m.team ? 49 : -49) * end; m.z = 0; m.think = 1e9; } const ph = R.next(); Object.assign(p, { x: -24 * end, z: 0, face: (Math.PI / 2) * end, ph, vx: o.pass ? 5.5 * end : 0 }); S.ctrl = p; S.now = S.sinceKick = 1; S.tick = 4; S.rules.off = null; S.rules.second = null;
  if (o.pass) { const [ahead, across] = o.pass, T = 0.9; Object.assign(b, { owner: null, x: p.x + ahead * end, y: F.BALL, z: across * side, vy: 0, last: S.ps[7], lastTeam: 0, target: p }); b.vx = (p.x + (5.5 * T + 0.4) * end - b.x) / T * 1.15; b.vz = -b.z / T * 1.15; } else { S.putBall(p.x + 0.6 * end, 0); S.gain(p); }
  const A: any = new Actors(S, TEAM, TEAM), a = A.a[p.id], G: Rig = a.view.rig, at = (n: string, x = 0, y = 0, z = 0): THREE.Vector3 => A.joint(a, G.idx[n], new V3(), x, y, z), T = o.path.reduce((n, l) => n + l[0], 0), f: Film = { hz, from: T - o.path.at(-1)![0], shots: [], felt: [], got: o.pass ? -1 : 0, log: [] }; A.sync(true); const line = new THREE.Line3(), w = new V3(); let acc = 0, t = 0;
  if (o.pass) a.ph = R.next();      // his legs have run on their own for a long time
  for (let i = 1; i <= T * hz; i++) {
    acc += 1 / hz; while (acc >= DT - 1e-9) {
      acc -= DT; let u = t + 1e-6, k = o.path[o.path.length - 1]; for (const l of o.path) { if (u < l[0]) { k = l; break; } u -= l[0]; } const r = (k[1] ?? 0) / DEG; I.mx = k[1] === null ? 0 : Math.cos(r) * end; I.mz = k[1] === null ? 0 : Math.sin(r) * side; I.sprint = !!k[2];
      if (o.by) Object.assign(q, { x: p.x + 0.3 * end, z: p.z + 1.45 * side, vx: p.vx, vz: p.vz, state: 'move', cool: 9, face: Math.atan2(-0.3 * end, -1.45 * side) }); A.prev(); S.step(DT, I); t += DT; for (const e of S.events.splice(0)) if (e.e === 'touch' && e.p === p && hyp(p.vx, p.vz) > 2.5) f.felt.push(t); if (f.got < 0 && b.owner === p) f.got = t; f.log.push(p.x, p.z, p.face, p.vx, p.vz, b.x, b.z, p.ph, S.rng.s);
    }
    const k = Math.min(1, acc / DT || 1), now = t + (k - 1) * DT; A.update(1 / hz, k, CAM, i / hz, 900); const hips = G.wq[0], out = new V3(1, 0, 0).applyQuaternion(hips);
    f.shots.push({ t: now, v: hyp(p.vx, p.vz), own: b.owner === p, hip: at('hips').y, head: at('head', 0, 0.12, 0).y, turn: a.f + Math.atan2(-out.z, out.x), flat: a.ft.map((e: any) => e.lock && e.mode === 'gait' && Math.abs(e.pit) < 0.05), foot: ['L', 'R'].map((n) => at('foot' + n)),
      air: ['L', 'R'].map((n) => { line.set(at('foot' + n), at('toe' + n, 0, 0.01, 0.065)); return line.closestPointToPoint(A.ball, true, w).distanceTo(A.ball) - 0.05 - F.BALL; }),
      knee: ['L', 'R'].map((n, j) => { const H = G.wp[G.idx['thigh' + n]], K = G.wp[G.idx['shin' + n]], E = G.wp[G.idx['foot' + n]]; w.subVectors(E, H); const c = w.clone().multiplyScalar(w.dot(K.clone().sub(H)) / w.lengthSq()).add(H).sub(K); return c.dot(out) * (j ? -1 : 1); }) });
  }
  return f;
}

// ------------------------------------------------------------------ the scenes
const cut = (deg: number, E: boolean, early = false): Leg[] => (early ? [[1.3, 0, true], [0.3, 0], [1.1, deg]] : [[1.5, 0, E], [1.1, deg, E]]), DEGS = [45, 90, 135, 180], zig: Leg[] = [[1, 0], ...Array.from({ length: 8 }, (_, i): Leg => [0.3, i % 2 ? 90 : -90])];
const SCENES: Record<string, Scene[]> = {
  koşu: [{ path: [[0.8, 0], [2, 0]] }], depar: [{ path: [[0.8, 0, true], [2.4, 0, true]] }], kırış: DEGS.map((d) => ({ path: cut(d, false) })), 'E bırakıp kırış': DEGS.map((d) => ({ path: cut(d, false, true) })), 'E basılı kırış': DEGS.map((d) => ({ path: cut(d, true) })),
  'iki yana peş peşe': [{ path: zig }], 'yanında rakip': [{ path: [[0.8, 0], [1.6, 0]], by: true }, ...[90, 180].map((d) => ({ path: cut(d, false), by: true }))], 'koşarken gelen pas': ([[-9, 3], [-6, -7], [14, 4], [6, 9]] as [number, number][]).map((pass) => ({ path: [[0.2, 0], [2.4, 0]] as Leg[], pass })),
};
const HZ = [60, 30, 144], NAMES = Object.keys(SCENES), FILMS: Record<string, Film[]> = Object.fromEntries(NAMES.map((n) => [n, SCENES[n].flatMap((o) => HZ.flatMap((hz) => [1, 2, 3].flatMap((seed) => [1, -1].map((side) => film(o, seed, side, seed % 2 ? 1 : -1, hz)))))])), ALL = NAMES.flatMap((n) => FILMS[n]);

/** the air at every touch, m: the boot that is nearest, in the picture of the touch and the ones around it */
const touches = (f: Film) => f.felt.filter((t) => t > (f.got > 0 ? f.got + 0.05 : 0.8)).flatMap((t) => { const near = f.shots.filter((q) => Math.abs(q.t - t) < Math.max(DT, 1 / f.hz) + 1e-3); return near.length ? [near.flatMap((q) => q.air).reduce((m, x) => (Math.abs(x) < Math.abs(m) ? x : m), 9)] : []; });
const at = (fs: Film[]) => { const a = fs.flatMap(touches); return a.filter((x) => Math.abs(x) < 0.06).length / a.length; }, late = (fs: Film[]) => 100 * mean(fs.flatMap(touches).map((x) => Math.abs(x)));
const carried = (fs: Film[]) => fs.flatMap((f) => f.shots.filter((q) => q.own && q.t > 0.5)), pairs = (fs: Film[]) => fs.flatMap((f) => f.shots.slice(1).flatMap((q, i): [Shot, Shot, number][] => (q.t > 0.5 && q.own ? [[f.shots[i], q, f.hz]] : [])));
/** cm/s a boot moves that lies flat on the turf and carries him */
const slide = (fs: Film[]) => pairs(fs).flatMap(([p, q, hz]) => [0, 1].flatMap((j) => (p.flat[j] && q.flat[j] ?[100 * hyp(q.foot[j].x - p.foot[j].x, q.foot[j].z - p.foot[j].z) * hz] : [])));
/** cm his hips are lower in the first 0.35 s of a cut than they were in the stride before it */
const sits = (fs: Film[]) => mean(fs.map((f) => { const hips = (a: number, b: number) => f.shots.filter((q) => q.t > f.from + a && q.t <= f.from + b).map((q) => q.hip); return 100 * (mean(hips(-0.5, 0)) - -most(hips(0, 0.35).map((x) => -x))); }));
const M: Record<string, number> = {};
for (const n of NAMES) { M['at ' + n] = 100 * at(FILMS[n]); M['air ' + n] = late(FILMS[n]); }
for (const hz of HZ) M['hz ' + hz] = 100 * at(ALL.filter((f) => f.hz === hz)); M.deep = (100 * carried(ALL).filter((q) => Math.min(...q.air) < -0.06).length) / carried(ALL).length;
M.flat = mean(slide(ALL)); M.flatTop = pick(slide(ALL), 0.99); M.knee = 100 * pick(carried(ALL).flatMap((q) => q.knee), 0.99); M.kneeTop = 100 * most(carried(ALL).flatMap((q) => q.knee)); M.foot = pick(pairs(ALL).flatMap(([p, q, hz]) => [0, 1].map((j) => p.foot[j].distanceTo(q.foot[j]) * hz)), 0.999);
const six = ALL.filter((f) => f.hz === 60); M.hip = 100 * most(pairs(six).map(([p, q]) => Math.abs(q.hip - p.hip))); M.head = 100 * most(pairs(six).map(([p, q]) => Math.abs(q.head - p.head))); M.sits = sits(['kırış', 'E bırakıp kırış'].flatMap((n) => FILMS[n]));
{ // the first picture of a cut in which his hips turn or sink otherwise than they would have
  const wait = [90, 180].flatMap((d) => [1, 2, 3].flatMap((seed) => [1, -1].map((side) => { const f = film({ path: cut(d, false) }, seed, side, 1, 60), g = film({ path: [[1.5, 0], [1.1, 0]] }, seed, side, 1, 60), i = f.shots.findIndex((q, j) => q.t > f.from && (Math.abs(q.turn - g.shots[j].turn) * DEG > 0.5 || Math.abs(q.hip - g.shots[j].hip) > 0.002)); return Math.round((f.shots[i].t - f.from) * 60); }))); M.answer = most(wait);
}

// ------------------------------------------------------------------ before and after
const WAS: Record<string, number> = {
  'at koşu': 66.7, 'at depar': 76.2, 'at kırış': 48.7, 'at E bırakıp kırış': 42.9, 'at E basılı kırış': 49.7, 'at iki yana peş peşe': 73.5, 'at yanında rakip': 42, 'at koşarken gelen pas': 75.2,
  'air koşu': 7.67, 'air depar': 3.02, 'air kırış': 11.32, 'air E bırakıp kırış': 14.39, 'air E basılı kırış': 17.09, 'air iki yana peş peşe': 6.76, 'air yanında rakip': 11.48, 'air koşarken gelen pas': 6.39,
  'hz 60': 58.7, 'hz 30': 54.4, 'hz 144': 50, deep: 3.69, flat: 6.69, flatTop: 29.96, knee: 0.12, kneeTop: 33.08, foot: 22.24, hip: 2.7, head: 4.61, sits: 10.11,
};
/** % of the touches that have a boot at the ball, at least. A ball that has run ahead of him changes its way while both boots are behind him: there nobody gets to all of them */
const LEAST: Record<string, number> = { koşu: 95, depar: 76, kırış: 78, 'E bırakıp kırış': 62, 'E basılı kırış': 60, 'iki yana peş peşe': 85, 'yanında rakip': 55, 'koşarken gelen pas': 83 };
const num = (x: number) => (Math.abs(x) < 9.95 ? x.toFixed(1) : x.toFixed(0)), ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); }, both = (k: string, unit = '') => `${num(WAS[k])} -> ${num(M[k])}${unit}`;
console.log(`1. Krampon ve top (${ALL.length} film, ${ALL.flatMap(touches).length} dokunuş; topa 6 cm'den yakın ayak, dokunuşların %)`);
for (const n of NAMES) ok(n, M['at ' + n] >= LEAST[n], `%${both('at ' + n)}, arada ort ${both('air ' + n, ' cm')}`);
ok('60, 30 ve 144 Hz', HZ.every((hz) => M['hz ' + hz] > 72), HZ.map((hz) => `%${both('hz ' + hz)}`).join(', ')); ok('ayakkabı topun içinde, karelerin %', M.deep < 2.5, both('deep'));
console.log('\n2. Taban, diz, kalça'); ok('düz basan ayak kaymaz, ort ve %99', M.flat < 7.5 && M.flatTop < 32, `${both('flat')} ve ${both('flatTop', ' cm/s')}`); ok('diz içeri kırılmaz, %99 ve en çok', M.knee < 0.5 && M.kneeTop < 22, `${both('knee')} ve ${both('kneeTop', ' cm')}`); ok('ayak ışınlanmaz, %99.9', M.foot < 23.5, both('foot', ' m/s')); ok('kalça ve baş karede sıçramaz, en çok', M.hip < 2.7 && M.head < 4.6, `${both('hip')} ve ${both('head', ' cm')}`); ok('kırarken kalça frene oturur', M.sits > 8 && M.sits < 13, both('sits', ' cm'));
console.log('\n3. Komut ve maç'); ok('beden ok değişince hemen yanıt verir', M.answer <= 2, `${M.answer} kare`);
{ const same = [cut(135, true), zig].every((path) => { const a = film({ path }, 2, 1, 1, 60).log.join(); return HZ.every((hz) => { const l = film({ path }, 2, 1, 1, hz).log.join(); return a.startsWith(l) || l.startsWith(a); }); }); ok('maç kare hızını ve çizimi hissetmez', same); }
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
