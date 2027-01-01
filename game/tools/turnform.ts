// node --experimental-transform-types tools/turnform.ts - what a man with the ball looks like while he turns, pulls up and sets off again: arms, the boot under his weight, the way his legs pass each other, shoulders
// The real Actors with real bones through the arrows and E, without a browser: cuts of 90 to 180 degrees at a run and with E held, one cut after the other, a rival at his side, stop and go. Both goals, both sides, 30, 60 and 144 pictures a second.
// 1. his arms hold his balance and are back at work soon, they are no wings  2. there is a boot under him while he pushes hard, and when he sets off again  3. the boot that goes to the ball does not go through the other leg
// 4. his shoulders are never thrown  5. the match does not feel any of it
// tools/plant.ts and tools/cutplant.ts judge whether that boot slides and whether it gets to the ball. The exit code is 1 when a limit is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity), pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };

// the real Actors with real bones; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

/** seconds, degrees off the way to goal (null = no arrow), E */
type Leg = [number, number | null, boolean?];
interface Scene { path: Leg[]; /** a rival at his side */ by?: boolean }
interface Shot {
  t: number; own: boolean; /** how hard he pushes, m/s² */ push: number; /** degrees each upper arm is away from his side, seen from his chest */ arms: number[]; /** a boot carries him, and which of them do */ down: boolean; locks: boolean[];
  /** m between knee, ankle and toes of one leg and those of the other */ legs: number; /** his shoulders, seen from the spot he is on, along the pitch */ neck: THREE.Vector3;
}
interface Film { /** which one it is, for the last part */ name: string; hz: number; /** seconds at which the last part of the path begins */ from: number; shots: Shot[]; /** every step of the simulation */ log: number[] }

/** m between two chains of points */
function apart(a: THREE.Vector3[], b: THREE.Vector3[]) {
  const line = new THREE.Line3(), p = new V3(), w = new V3(); let m = Infinity;
  for (const [x, y] of [[a, b], [b, a]]) for (let i = 0; i + 1 < x.length; i++) for (let k = 0; k <= 6; k++) { p.lerpVectors(x[i], x[i + 1], k / 6); for (let j = 0; j + 1 < y.length; j++) { line.set(y[j], y[j + 1]); m = Math.min(m, line.closestPointToPoint(p, true, w).distanceTo(p)); } }
  return m;
}

function film(o: Scene, seed: number, side: number, end: number, hz: number): Film {
  R = new Rng(seed * 31 + 1); const S = new Sim({ half: 6000, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8]), I = newInput(), p = S.ps[9], q = S.ps[14], b = S.ball; S.dir = end > 0 ? [1, -1] : [-1, 1]; S.setPhase('play'); S.set = null;
  for (const m of S.ps) { S.resetTo(m); m.off = m.idx > 0 && m !== p && !(m === q && o.by); m.x = (m.team ? 49 : -49) * end; m.z = 0; m.think = 1e9; }
  Object.assign(p, { x: -24 * end, z: 0, face: (Math.PI / 2) * end, ph: R.next() }); S.ctrl = p; S.now = S.sinceKick = 1; S.tick = 4; S.rules.off = null; S.rules.second = null; S.putBall(p.x + 0.6 * end, 0); S.gain(p);
  const A: any = new Actors(S, TEAM, TEAM), a = A.a[p.id], G: Rig = a.view.rig, at = (n: string, z = 0): THREE.Vector3 => A.joint(a, G.idx[n], new V3(), 0, 0, z), T = o.path.reduce((n, l) => n + l[0], 0), f: Film = { name: `${o.path.at(-1)![1]}°${o.path.at(-1)![2] ? ' E' : ''} tohum ${seed} yan ${side} ${hz} Hz`, hz, from: T - o.path.at(-1)![0], shots: [], log: [] }; A.sync(true); let acc = 0, t = 0, push = 0;
  for (let i = 1; i <= T * hz; i++) {
    acc += 1 / hz; while (acc >= DT - 1e-9) {
      acc -= DT; let u = t + 1e-6, k = o.path[o.path.length - 1]; for (const l of o.path) { if (u < l[0]) { k = l; break; } u -= l[0]; } const r = (k[1] ?? 0) / DEG, vx = p.vx, vz = p.vz; I.mx = k[1] === null ? 0 : Math.cos(r) * end; I.mz = k[1] === null ? 0 : Math.sin(r) * side; I.sprint = !!k[2];
      if (o.by) Object.assign(q, { x: p.x + 0.3 * end, z: p.z + 1.45 * side, vx: p.vx, vz: p.vz, state: 'move', cool: 9, face: Math.atan2(-0.3 * end, -1.45 * side) });
      A.prev(); S.step(DT, I); S.events.length = 0; t += DT; push = hyp(p.vx - vx, p.vz - vz) / DT; f.log.push(p.x, p.z, p.face, p.vx, p.vz, b.x, b.z, p.ph, S.rng.s);
    }
    const k = Math.min(1, acc / DT || 1); A.update(1 / hz, k, CAM, i / hz, 900); const left = new V3(1, 0, 0).applyQuaternion(G.wq[G.idx.chest]), leg = (s: string) => [at('shin' + s), at('foot' + s), at('toe' + s, 0.05)];
    f.shots.push({ t: t + (k - 1) * DT, own: b.owner === p, push, down: a.ft.some((e: any) => e.lock), locks: a.ft.map((e: any) => e.lock), legs: apart(leg('L'), leg('R')), neck: at('neck').sub(a.view.root.position),
      arms: ['L', 'R'].map((s, j) => { const d = new V3().subVectors(G.wp[G.idx['fore' + s]], G.wp[G.idx['arm' + s]]).normalize(); return Math.asin(Math.max(-1, Math.min(1, d.dot(left) * (j ? -1 : 1)))) * DEG; }) });
  }
  return f;
}

// ------------------------------------------------------------------ the scenes
const cut = (deg: number, E: boolean): Leg[] => [[1.5, 0, E], [1.1, deg, E]], DEGS = [90, 135, 180], zig: Leg[] = [[1, 0], ...Array.from({ length: 8 }, (_, i): Leg => [0.3, i % 2 ? 90 : -90])];
const SCENES: Record<string, Scene[]> = {
  kırış: DEGS.map((d) => ({ path: cut(d, false) })), 'E basılı kırış': DEGS.map((d) => ({ path: cut(d, true) })), 'iki yana peş peşe': [{ path: zig }], 'yanında rakip': [90, 180].map((d) => ({ path: cut(d, false), by: true })),
  'dur kalk': [0, 90, 180].map((d) => ({ path: [[1.3, 0], [0.5, null], [0.9, d]] as Leg[] })),
};
const HZ = [60, 30, 144], NAMES = Object.keys(SCENES), FILMS = Object.fromEntries(NAMES.map((n) => [n, SCENES[n].flatMap((o) => HZ.flatMap((hz) => [1, 2, 3].flatMap((seed) => [1, -1].map((side) => film(o, seed, side, seed % 2 ? 1 : -1, hz)))))])), ALL = NAMES.flatMap((n) => FILMS[n]);

// ------------------------------------------------------------------ what they show
/** WIDE = degrees from his side at which an arm on the run looks like a wing, PUSH = m/s² from which a push is a hard one, as in tools/plant.ts */
const WIDE = 48, PUSH = 11, num = (x: number) => x.toFixed(1), seen = (f: Film) => f.shots.filter((q) => q.t > 0.5 && q.own), between = (f: Film, a: number, b: number) => f.shots.filter((q) => q.own && q.t > f.from + a && q.t <= f.from + b);
/** seconds for which `what` goes on without a break, the longest of them */
const lasts = (f: Film, what: (q: Shot) => boolean) => { let n = 0, m = 0; for (const q of f.shots) { n = q.t > 0.5 && what(q) ? n + 1 : 0; m = Math.max(m, n); } return m / f.hz; };
/** % of these pictures without a boot that carries him */
const hangs = (a: Shot[]) => (100 * a.filter((q) => !q.down).length) / (a.length || 1);
const M = Object.fromEntries(NAMES.map((n) => { const fs = FILMS[n], hard = fs.flatMap((f) => seen(f).filter((q) => q.push > PUSH)); return [n, {
  wings: most(fs.map((f) => lasts(f, (q) => q.own && Math.min(...q.arms) > WIDE))), top: pick(fs.flatMap((f) => seen(f).flatMap((q) => q.arms)), 0.99), air: hangs(hard), hop: most(fs.map((f) => lasts(f, (q) => q.push > PUSH && !q.down))),
  legs: 100 * pick(fs.flatMap((f) => seen(f).map((q) => q.legs)), 0.01), near: -100 * most(fs.flatMap((f) => seen(f).map((q) => -q.legs))),
  neck: most(fs.flatMap((f) => f.shots.slice(1).flatMap((q, i) => (q.t > 0.3 ? [q.neck.distanceTo(f.shots[i].neck) * f.hz] : [])))),
}]; }));

const line = (k: keyof (typeof M)[string], unit: string, digits = 1) => NAMES.map((n) => `${n} ${M[n][k].toFixed(digits)}`).join(', ') + unit;
console.log(`1. Kollar (${ALL.length} film)`);
ok(`iki kol birden ${WIDE}°'den açık kalmaz, art arda en uzun`, NAMES.every((n) => M[n].wings <= 0.2), line('wings', ' s', 2)); ok('tek kol da omuz hizasına kalkmaz, %99', NAMES.every((n) => M[n].top < 60), line('top', '°'));
{ const turns = ['kırış', 'E basılı kırış', 'yanında rakip'].flatMap((n) => FILMS[n]), arms = (a: number, b: number) => mean(turns.flatMap((f) => between(f, a, b).flatMap((q) => q.arms))), was = arms(-0.5, 0), after = arms(0.45, 0.9); ok('dönüşten 0.45 s sonra yine koşudaki yerinde', after < was + 8, `koşarken ${num(was)}°, dönerken ${num(arms(0.05, 0.4))}°, sonra ${num(after)}°`); }
console.log('\n2. Destek ayağı');
ok('sert itişte çoğu zaman bir ayak taşıyor, havada %', NAMES.every((n) => M[n].air < 38), line('air', '')); ok('ve hiçbir itiş uzun süre boşta kalmaz, art arda en uzun', NAMES.every((n) => M[n].hop <= 0.2 + 1e-6), line('hop', ' s', 2));
{ const go = hangs(FILMS['dur kalk'].flatMap((f) => between(f, 0, 0.6))); ok('durup yeniden kalkarken ayak yerde, ilk 0.6 s, havada %', go < 45, num(go)); }
console.log('\n3. Bacaklar'); ok('topa giden ayak öbür bacağın içinden geçmez, %1', NAMES.every((n) => M[n].legs > 10), `${line('legs', ' cm')}; en yakın tek kare ${num(Math.min(...NAMES.map((n) => M[n].near)))} cm`);
console.log('\n4. Omuzlar'); ok('hiçbir karede fırlamaz, en çok', NAMES.every((n) => M[n].neck < 7.2), line('neck', ' m/s (60 Hz\'de 12 cm = 7.2)'));
console.log('\n5. Maç'); { const same = [cut(180, true), zig].every((path) => { const a = film({ path }, 2, 1, 1, 60).log.join(); return HZ.every((hz) => { const l = film({ path }, 2, 1, 1, hz).log.join(); return a.startsWith(l) || l.startsWith(a); }); }); ok('maç kare hızını ve çizimi hissetmez', same); }
{ // where the worst of it is to be seen: no limits, only the film and the second to look at
  console.log('\n6. Nerede (yalnız bilgi)'); /** the longest stretch of `what` in these films, and when it ends */ const spell = (fs: Film[], what: (q: Shot) => boolean) => { let s = 0, note = 'yok'; for (const f of fs) { let n = 0; for (const q of f.shots) { n = q.t > 0.5 && what(q) ? n + 1 : 0; if (n / f.hz > s) { s = n / f.hz; note = `${s.toFixed(2)} s, ${f.name}, t ${q.t.toFixed(2)}`; } } } return note; };
  for (const n of NAMES) {
    const fs = FILMS[n], all = fs.flatMap((f) => seen(f).map((q) => ({ f, q }))), near = all.reduce((a, b) => (b.q.legs < a.q.legs ? b : a)), tight = all.filter(({ q }) => q.legs < 0.1), on = (k: number) => tight.filter(({ q }) => q.locks.filter(Boolean).length === k).length;
    console.log(`  ${n}\n    havada    ${spell(fs, (q) => q.push > PUSH && !q.down)}\n    kollar    ${spell(fs, (q) => q.own && Math.min(...q.arms) > WIDE)}\n    bacaklar  ${num(100 * near.q.legs)} cm, ${near.f.name}, t ${near.q.t.toFixed(2)}, basan ${near.q.locks.map((x, i) => (x ? 'LR'[i] : '-')).join('')}; 10 cm altı ${tight.length}/${all.length} kare: iki ayak yerde ${on(2)}, biri ${on(1)}, hiçbiri ${on(0)}`);
  }
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
