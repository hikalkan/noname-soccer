// node --experimental-transform-types tools/handreach.ts - a high ball from very near, his arms still swinging from his run: are both gloves on it in the moment he has it, at any frame rate?
// The quick look at one question of tools/glovepose.ts: the same bones, skin, throws from 1.8 m and limits, but nothing after the contact, and more frame rates
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const G = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, UP = new V3(0, 1, 0), H2 = Math.SQRT1_2; let R = new Rng(7), bad = 0; Math.random = () => R.next();
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
// the real Actors with real bones, as in tools/glovepose.ts; only the shaders and the canvas are left out
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

type P3 = [number, number, number];
const M = PACK.keeper, BIN = readFileSync(new URL('../public/assets/keeper.bin', import.meta.url)), buf = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length) as ArrayBuffer, lod = (n: string) => M['lod0.' + n], POS = new Float32Array(buf, lod('position').o, lod('position').n * 3), SI = new Uint8Array(buf, lod('skinIndex').o, lod('skinIndex').n * 4), SW = new Uint8Array(buf, lod('skinWeight').o, lod('skinWeight').n * 4);
/** the skin of the left glove, seen from its joint; the right one mirrors it */
const GLOVE: P3[] = []; { const b = M.bones.findIndex((q: any) => q.n === 'handL'), J = M.bones[b].j; for (let i = 0; i < POS.length / 3; i++) { let k = 0; for (let j = 1; j < 4; j++) if (SW[i * 4 + j] > SW[i * 4 + k]) k = j; if (SI[i * 4 + k] === b) { const x = POS[i * 3] - J[0], y = POS[i * 3 + 1] - J[1]; GLOVE.push([(x - y) * H2, (-x - y) * H2, POS[i * 3 + 2] - J[2]]); } } }

interface Case { from: number; y: number; v: number; off: number; team: number; seed: number; hz: number; phase: number }
/** one picture: seconds since the contact, m from the skin of the worse glove to the ball, how fast the quicker hand is seen from him, m/s */
interface Shot { t: number; gap: number; v: number }
interface Save { c: Case; L: Shot[] }
function save(c: Case): Save | null {
  R = new Rng(c.seed); const s = new Sim({ half: 600, difficulty: 0.76, seed: c.seed + 40, human: false, style: STYLES[2] }, [0.8, 0.8]), g = s.gk(c.team), d = s.dir[c.team], b = s.ball, by = s.ps[(1 - c.team) * 11 + 9]; for (const q of s.ps) if (q.idx) { q.off = q.idx !== 9; q.x = d * (q.team === c.team ? 10 : 20); q.z = q.team === c.team ? 25 : -25; }
  s.setPhase('play'); s.set = null; s.tick = 4; g.x = -d * (F.HX - 3); g.z = 0; g.face = (Math.PI / 2) * d; b.owner = null; b.last = by; b.lastTeam = by.team; s.sinceKick = 1; b.x = g.x + d * 22; b.z = 7;
  const A: any = new Actors(s, TEAM, TEAM), a = A.a[g.id], rig: Rig = a.view.rig, r = a.view.root, hands = [1, -1].map((m) => ({ m, i: rig.idx[m > 0 ? 'handL' : 'handR'], old: null as THREE.Vector3 | null })), I = newInput(), L: Shot[] = []; let acc = c.phase * DT, time = 0, T = Infinity, clip = '', n = 0; A.sync(true); s.events.length = 0;
  const step = () => { A.prev(); s.step(DT, I); for (const e of s.events) if (e.e === 'save' && e.gk === g) { T = s.now; clip = g.clip; } s.events.length = 0; }, picture = () => { const dt = 1 / c.hz; acc += dt; while (acc > DT + 1e-9) { acc -= DT; step(); n++; } time += dt; A.update(dt, acc / DT, CAM, time, 900); };
  while (n < 25) { b.vx = b.vy = b.vz = 0; b.y = F.BALL; picture(); } b.x = g.x + d * c.from; b.z = g.z + c.from * 0.3 * (c.team ? 1 : -1); b.y = c.y; s.sinceKick = 0.2; (s as any).launch(g.x + d * 0.3, c.y, g.z + c.off, Math.hypot(b.x - g.x, b.z - g.z) / c.v); b.last = by;
  for (let i = 0; i < c.hz * 2.4 && s.now < T + 0.03; i++) {
    picture(); const B: THREE.Vector3 = A.ball.clone().sub(r.position).applyAxisAngle(UP, -r.rotation.y), at = (j: number, x: number, y: number, z: number) => new V3(x, y, z).applyQuaternion(rig.wq[j]).add(rig.wp[j]).multiply(r.scale);
    const gap = Math.max(...hands.map(({ m, i: j }) => Math.min(...GLOVE.map(([u, p, z]) => at(j, m * (u - p) * H2, (-u - p) * H2, z).distanceTo(B))) - F.BALL)), v = Math.max(...hands.map((q) => { const p = at(q.i, q.m * 0.055, -0.055, 0), l = q.old ? p.distanceTo(q.old) * c.hz : 0; q.old = p; return l; })); L.push({ t: s.now + acc - DT, gap, v });
  }
  if (T === Infinity || !/^gk_(high|claim)/.test(clip)) return null; for (const x of L) x.t -= T; return { c, L: L.filter((x) => x.t > -0.12) };
}

/** in every picture between `t0` and `t1` seconds after the contact it is `most` at most, as in tools/glovepose.ts */
function row(name: string, P: Save[], t0: number, t1: number, f: (x: Shot) => number, most: number, unit: (x: number) => string) {
  let v = -Infinity, t = 0, c = P[0].c, n = 0; for (const r of P) for (const x of r.L) if (x.t >= t0 && x.t <= t1) { const y = f(x); if (y > most) n++; if (y > v) { v = y; t = x.t; c = r.c; } }
  const good = n === 0 && v > -Infinity; if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(30)} en kötü ${unit(v)}, sınır ${unit(most)}${n ? `, ${n} kare dışında` : ''}; ${t.toFixed(3)} s, ${c.from} m, ${c.y} m yüksek, ${c.v} m/s, ${c.off} yana, takım ${c.team}, ${c.hz} Hz, tohum ${c.seed}`);
}
const cm = (x: number) => (x * 100).toFixed(1) + ' cm', mps = (x: number) => x.toFixed(1) + ' m/s';
// the throws of tools/glovepose.ts from 1.8 m with their seeds, each of them at every frame rate
for (const [hz, phase] of [[60, 1], [60, 0.5], [120, 1], [144, 0.3], [240, 1]]) {
  const P: Save[] = []; let seed = 105;
  for (const y of [1.55, 1.65, 1.8, 1.95, 2.1, 2.25, 2.4]) for (const v of [8, 13]) for (const off of [-0.8, -0.6, -0.3, 0, 0.3, 0.6, 0.8]) for (const team of [0, 1]) for (const own of [60, 144]) { const c = { from: 1.8, y, v, off, team, seed: seed++, hz, phase }; if (own !== 60) continue; const r = save(c); if (r) P.push(r); }
  console.log(`${hz} Hz, ${phase} adım: ${P.length} kurtarış`); if (P.length < 100) { bad++; console.log('  HATA yeterince kurtarış yok'); continue; }
  row('temasta iki eldiven de topta', P, -0.001, 0.0165, (x) => x.gap, 0.06, cm); row('eller sıçramıyor', P, -0.12, 0.03, (x) => x.v, 42, mps);
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi ok'}`); process.exitCode = bad ? 1 : 0;
