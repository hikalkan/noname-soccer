// node --experimental-transform-types tools/cutball.ts - he brakes or cuts with the ball at pace: is a real boot at it when its way is bent, and does it go through any of his boots?
// The real Actors with the real bones and the real skin of both boots (player.bin, lod0) through the arrows and E, without a browser. tools/cutplant.ts looks at every touch with a line through the boot, this at the difficult ones with the leather itself:
// 1. a ball that rolled ahead of him and that he has back while he brakes or turns: air between skin and ball in the pictures around that touch. Both legs, both sides, both goals, a rival beside him, 30, 60 and 144 pictures a second
// 2. skin of a boot inside the ball in the second after the cut, whether that boot stands or swings
// 3. how he gets there: no quicker boots, no knee the wrong way, nobody knows an arrow before it is pressed, the ball is drawn where the match has it
// WAS = the same films of version 2.1.0, when his boots went by where his eyes were and only a sprint straight on prepared them for such a ball. The exit code is 1 when a limit is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, HZ = [60, 30, 144], hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, share = (a: number[], f: (x: number) => boolean) => (100 * a.filter(f).length) / (a.length || 1);
const check = (what: string, ok: boolean, value: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what.padEnd(62)} ${value}`); };

// the real Actors with real bones; only shaders and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

// ------------------------------------------------------------------ the skin of his boots: region 4 of the body, one list for each side
const BIN = readFileSync(new URL('../public/assets/player.bin', import.meta.url)), M = PACK.player, buf = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length) as ArrayBuffer, own = (n: string, T: any, c: number) => new T(buf, M['lod0.' + n].o, M['lod0.' + n].n * c);
const P: Float32Array = own('position', Float32Array, 3), SI: Uint8Array = own('skinIndex', Uint8Array, 4), SW: Uint8Array = own('skinWeight', Uint8Array, 4), REGION: Uint8Array = own('region', Uint8Array, 4), IX: Uint32Array = own('index', Uint32Array, 1);
const BOOT = [1, -1].map((side) => { const at: number[] = [], tris: number[] = [], seen = new Map<number, number>(); for (let i = 0; i < IX.length; i += 3) { const t = [IX[i], IX[i + 1], IX[i + 2]]; if (t.every((v) => REGION[v * 4] === 4 && P[v * 3] * side > 0)) for (const v of t) { if (!seen.has(v)) { seen.set(v, at.length); at.push(v); } tris.push(seen.get(v)!); } } return { at, tris, pos: new Float64Array(at.length * 3), far: new Float64Array(at.length) }; });
const _m = new THREE.Matrix4(), _t = new THREE.Triangle(), _p = new V3();
/** m of air between boot `s` and the ball as both are drawn, less than 0 = its skin is in the ball */
function air(a: any, s: number, ball: THREE.Vector3): number {
  const G: Rig = a.view.rig, r: THREE.Group = a.view.root, K = BOOT[s], rows = new Map<number, number[]>(), b = r.worldToLocal(_p.copy(ball)).multiply(r.scale); let near = 9, d = 9;      // seen from him, in metres
  K.at.forEach((v, i) => {
    let x = 0, y = 0, z = 0; for (let k = 0; k < 4; k++) { const w = SW[v * 4 + k] / 255, j = SI[v * 4 + k]; if (!w) continue; let e = rows.get(j); if (!e) { const [X, Y, Z] = M.bones[j].j; rows.set(j, (e = _m.makeRotationFromQuaternion(G.wq[j]).setPosition(G.wp[j]).multiply(new THREE.Matrix4().makeTranslation(-X, -Y, -Z)).elements)); } const X = P[v * 3], Y = P[v * 3 + 1], Z = P[v * 3 + 2]; x += w * (e[0] * X + e[4] * Y + e[8] * Z + e[12]); y += w * (e[1] * X + e[5] * Y + e[9] * Z + e[13]); z += w * (e[2] * X + e[6] * Y + e[10] * Z + e[14]); }
    K.pos[i * 3] = x * r.scale.x; K.pos[i * 3 + 1] = y * r.scale.y; K.pos[i * 3 + 2] = z * r.scale.z; near = Math.min(near, (K.far[i] = hyp(K.pos[i * 3] - b.x, K.pos[i * 3 + 1] - b.y, K.pos[i * 3 + 2] - b.z)));
  });
  const B = b.clone(); for (let i = 0; i < K.tris.length; i += 3) { const t = [K.tris[i], K.tris[i + 1], K.tris[i + 2]]; if (Math.min(...t.map((v) => K.far[v])) > near + 0.04) continue; _t.a.fromArray(K.pos, t[0] * 3); _t.b.fromArray(K.pos, t[1] * 3); _t.c.fromArray(K.pos, t[2] * 3); d = Math.min(d, _t.closestPointToPoint(B, _p).distanceTo(B)); } return d - F.BALL;
}

// ------------------------------------------------------------------ one man and his ball
/** seconds, degrees off the way to goal (null = no arrow), E */
type Leg = [number, number | null, boolean?];
interface Scene { path: Leg[]; /** a rival at his side */ by?: boolean }
interface Shot { t: number; own: boolean; air: number[]; stands: boolean[]; foot: THREE.Vector3[]; knee: number[] }
interface Film { hz: number; /** s at which he brakes or cuts */ from: number; shots: Shot[]; /** s at which a foot had back a ball that had rolled on its own */ got: number[]; /** m between the ball as it is drawn and as the match has it */ off: number }
function film(o: Scene, seed: number, side: number, hz: number): Film {
  R = new Rng(seed * 31 + 1); const end = seed % 2 ? 1 : -1, s: any = new Sim({ half: 6000, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8]), S: Sim = s, I = newInput(), p = S.ps[9], q = S.ps[14], b = S.ball; S.dir = end > 0 ? [1, -1] : [-1, 1]; S.setPhase('play'); S.set = null;
  for (const m of S.ps) { S.resetTo(m); m.off = m.idx > 0 && m !== p && !(m === q && o.by); m.x = (m.team ? 49 : -49) * end; m.z = 0; m.think = 1e9; } Object.assign(p, { x: -24 * end, z: 0, face: (Math.PI / 2) * end, ph: R.next(), vx: 0 }); S.ctrl = p; S.now = S.sinceKick = 1; S.tick = 4; S.rules.off = null; S.rules.second = null; S.putBall(p.x + 0.6 * end, 0); S.gain(p);
  const A: any = new Actors(S, TEAM, TEAM), a = A.a[p.id], G: Rig = a.view.rig, f: Film = { hz, from: o.path.length > 1 ? o.path[0][0] : 0.8, shots: [], got: [], off: 0 }, T = o.path.reduce((n, l) => n + l[0], 0), w = new V3(); A.sync(true); let acc = 0, t = 0, rolls = false;
  for (let i = 1; i <= T * hz + 1e-6; i++) {
    acc += 1 / hz; while (acc >= DT - 1e-9) {
      acc -= DT; let u = t + 1e-6, k = o.path.at(-1)!; for (const l of o.path) { if (u < l[0]) { k = l; break; } u -= l[0]; } const r = ((k[1] ?? 0) * Math.PI) / 180; I.mx = k[1] === null ? 0 : Math.cos(r) * end; I.mz = k[1] === null ? 0 : Math.sin(r) * side; I.sprint = !!k[2];
      if (o.by) Object.assign(q, { x: p.x + 0.3 * end, z: p.z + 1.45 * side, vx: p.vx, vz: p.vz, state: 'move', cool: 9, face: Math.atan2(-0.3 * end, -1.45 * side) }); A.prev(); S.step(DT, I); t += DT; const felt = S.events.splice(0).some((e) => e.e === 'touch' && e.p === p && hyp(p.vx, p.vz) > 2.5);
      if (rolls && felt && b.owner === p) f.got.push(t); rolls = !!s.dr.free || (rolls && !felt);
    }
    const k = Math.min(1, acc / DT || 1); A.update(1 / hz, k, CAM, i / hz, 900); a.view.root.updateMatrixWorld(); f.off = Math.max(f.off, hyp(A.ball.x - (A.pb.x + (b.x - A.pb.x) * k), A.ball.z - (A.pb.z + (b.z - A.pb.z) * k)));
    const out = new V3(1, 0, 0).applyQuaternion(G.wq[0]), at = (n: string) => A.joint(a, G.idx[n], new V3()) as THREE.Vector3; f.shots.push({ t: t + (k - 1) * DT, own: b.owner === p, air: [0, 1].map((n) => air(a, n, A.ball)), stands: a.ft.map((e: any) => e.lock), foot: [at('footL'), at('footR')],
      knee: ['L', 'R'].map((n, j) => { const H = G.wp[G.idx['thigh' + n]], K = G.wp[G.idx['shin' + n]]; w.subVectors(G.wp[G.idx['foot' + n]], H); return w.multiplyScalar(w.dot(_p.subVectors(K, H)) / w.lengthSq()).add(H).sub(K).dot(out) * (j ? -1 : 1); }) });
  }
  return f;
}

// ------------------------------------------------------------------ the scenes
/** the one that was filmed: a sprint, the arrow let go for a moment, back and across, and straight back */ const FILMED: Leg[] = [[1.25, 0, true], [0.22, null], [1, 130.5, true], [1, 180, true]];
const SCENES: Record<string, Scene[]> = {
  'straight on, run and sprint': [{ path: [[2.4, 0]] }, { path: [[2.8, 0, true]] }], 'sprint, let go, back and across': [{ path: FILMED }], 'sprint, E held, cut': [90, 135, 180].map((d) => ({ path: [[1.5, 0, true], [1, d, true]] as Leg[] })),
  'sprint, E let go, cut': [90, 180].map((d) => ({ path: [[1.3, 0, true], [0.3, 0], [1, d]] as Leg[] })), 'sprint, then no arrow': [{ path: [[1.5, 0, true], [0.8, null]] }], 'run, cut': [90, 180].map((d) => ({ path: [[1.5, 0], [1, d]] as Leg[] })), 'rival beside him, cut': [90, 180].flatMap((d) => [false, true].map((E) => ({ path: [[1.5, 0, E], [1, d, E]] as Leg[], by: true }))),
}, NAMES = Object.keys(SCENES), FILMS: Record<string, Film[]> = Object.fromEntries(NAMES.map((n) => [n, SCENES[n].flatMap((o) => HZ.flatMap((hz) => [1, 2, 3, 4].flatMap((seed) => [1, -1].map((side) => film(o, seed, side, hz)))))])), CUTS = NAMES.slice(1).flatMap((n) => FILMS[n]);

/** [boot that is nearest, m of air] in the pictures around every time he has a ball back, from the cut on */
const gets = (fs: Film[]) => fs.flatMap((f) => f.got.filter((t) => t > f.from - 0.05).map((t): [number, number] => { let n: [number, number] = [0, 9]; for (const q of f.shots) if (Math.abs(q.t - t) < Math.max(DT, 1 / f.hz) + 1e-3) q.air.forEach((x, s) => { if (Math.abs(x) < n[1]) n = [s, Math.abs(x)]; }); return n; })), gaps = (fs: Film[]) => gets(fs).map((g) => g[1]);
const after = (fs: Film[]) => fs.flatMap((f) => f.shots.filter((q) => q.own && q.t > f.from && q.t < f.from + 1)), deep = (fs: Film[], f = (_q: Shot, _s: number) => true) => { const L = after(fs); return (100 * L.filter((q) => q.air.some((x, s) => x < -0.04 && f(q, s))).length) / L.length; };
const quick = (fs: Film[]) => pick(fs.flatMap((f) => f.shots.slice(1).flatMap((q, i) => (q.own && q.t > 0.5 ? [0, 1].map((s) => q.foot[s].distanceTo(f.shots[i].foot[s]) * f.hz) : []))), 0.999), knees = (fs: Film[]) => 100 * pick(fs.flatMap((f) => f.shots.filter((q) => q.own && q.t > 0.5).flatMap((q) => q.knee)), 0.999);
const M1: Record<string, [number, number]> = {}; for (const n of NAMES) { const g = gaps(FILMS[n]); if (g.length) M1[n] = [share(g, (x) => x < 0.06), 100 * mean(g)]; } for (const hz of HZ) { const g = gaps(CUTS.filter((f) => f.hz === hz)); M1[`${hz} pictures a second`] = [share(g, (x) => x < 0.06), 100 * mean(g)]; } for (const s of [0, 1]) { const g = gets(CUTS).filter((x) => x[0] === s).map((x) => x[1]); M1[`nearest is the ${s ? 'right' : 'left'} boot`] = [share(g, (x) => x < 0.06), 100 * mean(g)]; } { const g = gaps(CUTS); M1['all the cuts'] = [share(g, (x) => x < 0.06), 100 * mean(g)]; }
const M2: Record<string, number> = { 'all the cuts': deep(CUTS), 'a boot that stands': deep(CUTS, (q, s) => q.stands[s]), 'a boot that swings': deep(CUTS, (q, s) => !q.stands[s]), ...Object.fromEntries(HZ.map((hz) => [`${hz} pictures a second`, deep(CUTS.filter((f) => f.hz === hz))])) }, M3 = { quick: quick(CUTS), knee: knees(CUTS) };
if (process.argv[2] === '--was') { console.log(JSON.stringify({ M1, M2, M3 }, (_k, v) => (typeof v === 'number' ? +v.toFixed(1) : v))); process.exit(0); }

// ------------------------------------------------------------------ before and after
const WAS: { M1: Record<string, [number, number]>; M2: Record<string, number>; M3: { quick: number; knee: number } } = {
  M1: {
    'straight on, run and sprint': [100, 1.2], 'sprint, let go, back and across': [2.1, 30.3], 'sprint, E held, cut': [50, 15.5], 'sprint, E let go, cut': [41.7, 20], 'sprint, then no arrow': [50, 15.2],
    '60 pictures a second': [32.8, 21.5], '30 pictures a second': [37.5, 17.5], '144 pictures a second': [37.5, 21.8], 'nearest is the left boot': [51.5, 15.1], 'nearest is the right boot': [0, 32.3], 'all the cuts': [35.9, 20.3],
  },
  M2: { 'all the cuts': 4.1, 'a boot that stands': 2.1, 'a boot that swings': 2, '60 pictures a second': 4.4, '30 pictures a second': 5.3, '144 pictures a second': 3.7 }, M3: { quick: 23.8, knee: 6.2 },
};
console.log(`1. He has it back: boots within 6 cm of it, and the air on average  (${gets(CUTS).length} times in ${CUTS.length} films)`); for (const n in M1) { const [a, c] = M1[n], was = WAS.M1[n], easy = n === NAMES[0]; check(n, easy ? a === 100 : c < was[1] * 0.75 && a >= was[0], `${was[0].toFixed(0)}% -> ${a.toFixed(0)}%, ${was[1].toFixed(1)} -> ${c.toFixed(1)} cm`); }
console.log('\n2. Skin of a boot more than 4 cm inside the ball, % of the pictures in the second after'); for (const n in M2) check(n, M2[n] < WAS.M2[n] * 0.75, `${WAS.M2[n].toFixed(1)} -> ${M2[n].toFixed(1)}`);
console.log('\n3. How he gets there'); check('no quicker boots for it, 99.9%', M3.quick < WAS.M3.quick + 0.5, `${WAS.M3.quick.toFixed(1)} -> ${M3.quick.toFixed(1)} m/s`); check('no knee gives the wrong way, 99.9%', M3.knee < WAS.M3.knee + 1, `${WAS.M3.knee.toFixed(1)} -> ${M3.knee.toFixed(1)} cm`); check('the ball is drawn where the match has it', Math.max(...CUTS.map((f) => f.off)) < 1e-9, '');
{ // the same man with another arrow to come: until it is pressed not one joint may differ
  const same = HZ.every((hz) => [1, 2].every((seed) => { const [a, c] = [90, 180].map((d) => film({ path: [[1.3, 0, true], [0.3, 0], [0.5, d]] }, seed, 1, hz)); return a.shots.every((q, i) => q.t > 1.6 + 1e-6 || [0, 1].every((s) => q.foot[s].equals(c.shots[i].foot[s]) && q.knee[s] === c.shots[i].knee[s])); })); check('nobody knows an arrow before it is pressed', same, ''); }
console.log(bad ? `\n${bad} FAILED` : `\nall within limits, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
