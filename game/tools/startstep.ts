// node --experimental-transform-types tools/startstep.ts - off the mark, and into another direction: does one boot take over from the other in time, or does he hop?
// One man on the real skeleton through the buttons: cuts from 45 degrees to a full turn at a run and at a sprint, off the mark, from a walk into a run, brakes. With the ball and without it, to either side, and drawn three times as often as well.
// 1. how long no boot carries him  2. a boot that has only just come down stays, one that had to go early swings through  3. his head and his hips
// Then the worst pictures of each of them, with the keys that lead there, to be looked at in the game. WAS = the same films before legs that hurry (src/player/tread.ts HURRY, GIVE). The exit code is 1 when a limit is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); };
const num = (x: number) => x.toFixed(1);

// the real Actors with real bones; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

/** seconds, arrows (x = towards the goal), sprint */
type Leg = [number, number, number, boolean?];
interface Boot { /** the body says it carries him */ lock: boolean; /** it had to go before its time and hangs behind him */ early: boolean; /** 0..1 through its step */ step: number }
interface Shot { t: number; /** m/s, m/s² */ v: number; push: number; head: number; hip: number; boots: Boot[] }
interface Film { name: string; /** what to press for it */ keys: string; /** seconds until the arrows change */ from: number; shots: Shot[] }

/** `sub` = pictures for every step of the simulation */
function film(name: string, keys: string, path: Leg[], seed: number, ball: boolean, sub = 1): Film {
  R = new Rng(seed * 31 + 1); const s = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8]), I = newInput(), p = s.ps[9]; s.setPhase('play'); s.set = null; for (const q of s.ps) if (q.idx && q !== p) q.off = true;
  s.resetTo(p); Object.assign(p, { x: -8, z: 0, face: Math.PI / 2, ph: R.next() }); s.ctrl = p; if (ball) { s.putBall(p.x + 0.6, p.z); s.gain(p); } else { s.putBall(p.x + 30, -30); s.ball.lastTeam = 0; s.now = s.sinceKick = 1; s.tick = 4; } s.rules.off = null; s.rules.second = null;
  const A: any = new Actors(s, TEAM, TEAM), a = A.a[p.id], G: Rig = a.view.rig, up = (n: string, y = 0): number => A.joint(a, G.idx[n], new V3(), 0, y, 0).y, f: Film = { name, keys, from: path[0][0], shots: [] }, was = [p.vx, p.vz], T = path.reduce((n, q) => n + q[0], 0); A.sync(true); let t = 0;
  for (let i = 0; i < T * 60; i++) {
    let u = i * DT + 1e-6, k = path[path.length - 1]; for (const q of path) { if (u < q[0]) { k = q; break; } u -= q[0]; } I.mx = k[1]; I.mz = k[2]; I.sprint = !!k[3];
    A.prev(); s.step(DT, I); s.events.length = 0; const push = hyp(p.vx - was[0], p.vz - was[1]) / DT; was[0] = p.vx; was[1] = p.vz; for (let j = 1; j <= sub; j++) A.update(DT / sub, j / sub, CAM, (t += DT / sub), 900);
    if (p.clip) break; f.shots.push({ t, v: hyp(p.vx, p.vz), push, head: 100 * up('head', 0.12), hip: 100 * up('hips'), boots: [0, 1].map((j) => ({ lock: a.ft[j].lock, early: a.ft[j].early, step: (a.ph + j * 0.5) % 1 })) });
  }
  return f;
}
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8], WITH = (b: boolean) => (b ? 'toplu' : 'topsuz'), SIDE = (z: number) => (z > 0 ? 'aşağı' : 'yukarı');
const CUTS = [45, 90, 135, 180].flatMap((deg) => [true, false].flatMap((run) => [true, false].flatMap((ball) => [1, 3].flatMap((sub) => SEEDS.flatMap((seed) => [1, -1].map((z) => film(`${deg}° ${run ? 'depar' : 'koşu'} ${WITH(ball)} ${SIDE(z)}${sub > 1 ? ' x3' : ''}, adım ${seed}`, `sağ ok${run ? ' + depar' : ''} 1.15 s, sonra ${{ 45: `sağ + ${SIDE(z)}`, 90: SIDE(z), 135: `sol + ${SIDE(z)}`, 180: 'sol' }[deg]}`, [[1.15, 1, 0, run], [0.9, Math.cos(deg / DEG), z * Math.sin(deg / DEG), run]], seed, ball, sub)))))));
const STARTS = [true, false].flatMap((ball) => SEEDS.flatMap((seed) => ([['durarak kalkış', 'dur, sonra sağ', [[0.7, 0, 0], [1.3, 1, 0]]], ['durarak depar', 'dur, sonra sağ + depar', [[0.7, 0, 0], [1.3, 1, 0, true]]], ['koşudan depara', 'sağ, sonra depar', [[1, 1, 0], [1, 1, 0, true]]], ['fren ve yeniden kalkış', 'sağ + depar 1.2 s, bırak 0.35 s, yine sağ', [[1.2, 1, 0, true], [0.35, 0, 0], [0.8, 1, 0, true]]]] as [string, string, Leg[]][]).map(([n, k, path]) => film(`${n} ${WITH(ball)}, adım ${seed}`, k, path, seed, ball))));

/** one thing that lasts `n` pictures or is `n` cm big, and where to find it */
interface Found { f: Film; i: number; n: number }
/** stretches of pictures of which `is` holds, from the moment on in which the arrows change */
const runs = (fs: Film[], is: (q: Shot) => boolean) => fs.flatMap((f) => { const o: Found[] = []; let n = 0; f.shots.forEach((q, i) => { if (q.t > f.from && is(q)) n++; else { if (n) o.push({ f, i: i - n, n }); n = 0; } }); return o; }).sort((a, b) => b.n - a.n);
const jumps = (fs: Film[], of: (q: Shot) => number) => fs.flatMap((f) => f.shots.flatMap((q, i): Found[] => (i && q.t > f.from ? [{ f, i, n: Math.abs(of(q) - of(f.shots[i - 1])) }] : []))).sort((a, b) => b.n - a.n);
/** pictures a runner is in the air between two steps at full speed: more than that is a hop */
const FLIGHT = 10, share = (a: Found[], of = a.length) => (100 * a.filter((x) => x.n > FLIGHT).length) / of;
const air = (q: Shot) => !q.boots.some((b) => b.lock), hangs = (q: Shot) => air(q) && q.boots.every((b) => b.early || b.step < 0.5) && q.boots.some((b) => b.early), turned = CUTS.filter((f) => f.name.startsWith('1'));

const A = runs(CUTS, air), S = runs(STARTS, air), H = runs(CUTS, hangs), head = jumps(CUTS, (q) => q.head), first = jumps(STARTS, (q) => q.head), hips = jumps(turned, (q) => q.hip), hard = CUTS.flatMap((f) => f.shots.filter((q) => q.t > f.from && q.push > 11)), lost = (100 * hard.filter(air).length) / hard.length;
console.log(`1. Havada (${CUTS.length} dönüş, ${STARTS.length} kalkış; tam hızda iki adım arası ${FLIGHT} kare)`);
ok('dönüşte bir ayak ötekinden zamanında devralır', A[0].n <= 12 && share(A) < 0.5, `en uzun 23 -> ${A[0].n} kare, ${FLIGHT} kareden uzunu %1.5 -> %${num(share(A))}`); ok('kalkışta da', S[0].n <= 12, `en uzun 16 -> ${S[0].n} kare`); ok('sert itişte daha az havada', lost < 33, `%34.9 -> %${num(lost)}`);
console.log('\n2. Erken kalkan ayak'); ok('iki bacak birden çekilip beklenmez', !H.length, `11 -> ${H.length} kez`);
console.log('\n3. Baş ve kalça, karede en çok'); ok('baş dönüşte sıçramaz', head[0].n < 4.4, `4.4 -> ${num(head[0].n)} cm`); ok('baş kalkışta sıçramaz', first[0].n < 4, `3.9 -> ${num(first[0].n)} cm`); ok('kalça geri dönerken ayağa kalkmaz', hips[0].n < 2.6, `2.6 -> ${num(hips[0].n)} cm`);
const show = (what: string, l: Found[], unit: string) => { console.log(`  ${what}`); const seen = new Set<string>(); for (const x of l) { const k = x.f.name.replace(/( x3)?, adım.*/, ''); if (seen.has(k)) continue; seen.add(k); console.log(`    ${num(x.n).padStart(5)} ${unit}  ${x.f.name.padEnd(42)} ${x.f.keys}; oklar değişince ${(x.f.shots[x.i].t - x.f.from).toFixed(2)} s, ${num(x.f.shots[x.i].v)} m/s`); if (seen.size === 3) break; } };
console.log('\nEn kötü örnekler'); show('iki ayak birden havada', A, 'kare'); show('kalkışta iki ayak havada', S, 'kare'); show('baş, dönüşte', head, 'cm'); show('baş, kalkışta', first, 'cm'); show('kalça, geri dönüşte', hips, 'cm');
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
