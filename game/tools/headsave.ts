// node --experimental-transform-types tools/headsave.ts - a keeper takes a high ball from very near: is there ever a ball, a glove or a forearm in his face? On the real skeleton, without a browser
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

const G = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, UP = new V3(0, 1, 0); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
// the real Actors with real bones, as in tools/contacts.ts; only skin and canvas are left out
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(50)} ${note}`); }, cm = (x: number) => (x * 100).toFixed(1) + ' cm';

/** his head as it is sculpted (visage.ts), seen from its joint: skull, jaw, nose. x, y, z, radius */
const HEAD: [number, number, number, number][] = [[0, 0.12, 0, 0.1], [0, 0.035, 0.035, 0.055], [0, 0.074, 0.108, 0.012]], /** half as thick as neck, glove and forearm are */ THICK = { NECK: 0.055, GLOVE: 0.03, FORE: 0.035 };
interface Case { from: number; y: number; v: number; off: number; team: number; seed: number; hz: number; phase: number }
interface Shot { /** seconds since the contact */ t: number; /** m of the ball in his head, of a glove or a forearm in it, and a raised glove is behind its own shoulder */ face: number; arm: number; back: number; /** air between the nearer glove and the ball, how fast ball and gloves have come here, seen from him, m/s */ gap: number; pace: number; quick: number; /** the narrower elbow, degrees */ bend: number; held: boolean }
interface Save { c: Case; clip: string; /** from just before the contact until he has it for good */ L: Shot[]; /** the first picture with the contact */ hit: Shot }
const toLine = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => new THREE.Line3(a, b).closestPointToPoint(p, true, new V3()).distanceTo(p);
const say = (c: Case) => `${c.from} m, ${c.y} m yüksek, ${c.v} m/s, ${c.off} yana, takım ${c.team}, ${c.hz} Hz, tohum ${c.seed}`;

/** the keeper on his own and a loose ball thrown at him, exactly like scene 2 of tools/contacts.ts */
function save(c: Case): Save | null {
  R = new Rng(c.seed); const s = new Sim({ half: 600, difficulty: 0.76, seed: c.seed + 40, human: false, style: STYLES[2] }, [0.8, 0.8]), g = s.gk(c.team), d = s.dir[c.team], b = s.ball, by = s.ps[(1 - c.team) * 11 + 9]; for (const q of s.ps) if (q.idx) { q.off = q.idx !== 9; q.x = d * (q.team === c.team ? 10 : 20); q.z = q.team === c.team ? 25 : -25; }
  s.setPhase('play'); s.set = null; s.tick = 4; g.x = -d * (F.HX - 3); g.z = 0; g.face = (Math.PI / 2) * d; b.owner = null; b.last = by; b.lastTeam = by.team; s.sinceKick = 1; b.x = g.x + d * 22; b.z = 7;
  const A: any = new Actors(s, TEAM, TEAM), a = A.a[g.id], r = a.view.root, J = a.view.rig.idx, I = newInput(), at = (n: string, x = 0, y = 0, z = 0): THREE.Vector3 => A.joint(a, J[n], new V3(), x, y, z), L: Shot[] = []; let acc = c.phase * DT, time = 0, T = Infinity, clip = '', old: THREE.Vector3[] = [], n = 0; A.sync(true); s.events.length = 0;
  const step = () => { A.prev(); s.step(DT, I); for (const e of s.events) if (e.e === 'save' && e.gk === g) { T = s.now; clip = g.clip; } s.events.length = 0; }, picture = () => { const dt = 1 / c.hz; acc += dt; while (acc > DT + 1e-9) { acc -= DT; step(); n++; } time += dt; A.update(dt, acc / DT, CAM, time, 900); };
  while (n < 25) { b.vx = b.vy = b.vz = 0; b.y = F.BALL; picture(); } b.x = g.x + d * c.from; b.z = g.z + c.from * 0.3 * (c.team ? 1 : -1); b.y = c.y; s.sinceKick = 0.2; (s as any).launch(g.x + d * 0.3, c.y, g.z + c.off, Math.hypot(b.x - g.x, b.z - g.z) / c.v); b.last = by;
  for (let i = 0; i < c.hz * 1.2 && s.now < T + 0.5; i++) {
    picture(); const B: THREE.Vector3 = A.ball.clone(), h = r.scale.y, his = (v: THREE.Vector3) => v.clone().sub(r.position).applyAxisAngle(UP, -r.rotation.y), H = HEAD.map(([x, y, z, q]) => ({ p: at('head', x, y, z), q: q * h })), arms = ['L', 'R'].map((q) => { const m = q === 'L' ? 1 : -1; return { a: at('arm' + q), e: at('fore' + q), w: at('hand' + q), p: at('hand' + q, m * 0.05, -0.06), f: at('hand' + q, m * 0.11, -0.11) }; });
    const face = Math.max(...H.map((x) => x.q + F.BALL - x.p.distanceTo(B)), THICK.NECK * h + F.BALL - toLine(B, at('neck'), at('head'))), arm = Math.max(...arms.flatMap((m) => H.map((x) => x.q + Math.max(THICK.GLOVE * h - Math.min(toLine(x.p, m.w, m.p), toLine(x.p, m.p, m.f)), THICK.FORE * h - toLine(x.p, m.e, m.w)))));
    const now = [his(B), his(arms[0].w), his(arms[1].w)], v = now.map((p, j) => (old[j] ? p.distanceTo(old[j]) * c.hz : 0)); old = now; const back = Math.max(...arms.map((m) => (m.w.y > m.a.y - 0.05 ? his(m.a).z - his(m.w).z : -9)));
    L.push({ t: s.now + acc - DT, face, arm, back, gap: Math.min(...arms.map((m) => m.p.distanceTo(B))) - 0.05 - F.BALL, pace: v[0], quick: Math.max(v[1], v[2]), bend: Math.min(...arms.map((m) => m.a.clone().sub(m.e).angleTo(m.w.clone().sub(m.e)) * 57.3)), held: b.owner === g });
  }
  if (T === Infinity) return null; for (const x of L) x.t -= T; return { c, clip, L: L.filter((x) => x.t > -0.12 && x.t < 0.45), hit: L.find((x) => x.t > -1e-3)! };
}

const worst = (P: Save[], f: (x: Shot) => number) => { let v = -Infinity, c = P[0].c; for (const r of P) for (const x of r.L) if (f(x) > v) { v = f(x); c = r.c; } return { v, c }; };
/** pictures at 60 Hz of all these saves together */ const pics = (P: Save[], f: (x: Shot) => boolean) => P.reduce((n, r) => n + (r.L.filter(f).length * 60) / r.c.hz, 0);
/** `deep` m at worst, and more than a centimetre (gloves behind him: 5) in no more than one of `few` saves' pictures */
function judge(P: Save[], face: number, arm: number, few: number) {
  const n = P.length, f = worst(P, (x) => x.face), a = worst(P, (x) => x.arm), k = worst(P, (x) => x.back), q = worst(P, (x) => x.quick), e = worst(P, (x) => -x.bend), p = worst(P, (x) => (x.held && x.t > 0.02 ? x.pace : 0)), nf = pics(P, (x) => x.face > 0.01), na = pics(P, (x) => x.arm > 0.01), nb = pics(P, (x) => x.back > 0.05), gap = Math.max(...P.map((r) => r.hit.gap)), many = (m: number) => `${m.toFixed(0)} kare / ${n} kurtarış`;
  ok('top kafada, burunda, boyunda değil', f.v <= face && nf * few <= n, `en çok ${cm(f.v)}, ${many(nf)}; ${say(f.c)}`);
  ok('eldiven ve önkol kafanın içinden geçmiyor', a.v <= arm && na * few <= n, `en çok ${cm(a.v)}, ${many(na)}; ${say(a.c)}`);
  ok('kalkan el omzun arkasında kalmıyor', nb * few <= n, `en çok ${cm(k.v)}, ${many(nb)}; ${say(k.c)}`);
  ok('temasta eldiven topta', gap <= 0, `boşluk en çok ${cm(gap)}`);
  ok('dirsek kapanmıyor', -e.v >= 15, `en dar ${(-e.v).toFixed(0)}°`);
  ok('eldiven ve tutulan top sıçramıyor', q.v <= 42 && p.v <= 8, `eldiven ${q.v.toFixed(1)}, top ${p.v.toFixed(1)} m/s; ${say(q.c)}`);
}

console.log('1. Bildirilen durum: 1.8 m, 1.95 m yüksek, 13 m/s; sağda ve solda, iki takım'); const told: Save[] = []; let seed = 105, tried = 0;
// whether he gets to a ball is up to the simulation (team 0 never does at -0.6): but both sides, both teams and both ways the save is drawn have to be there at each frame rate, or nothing has been measured
for (const [hz, phase] of [[60, 1], [144, 0.3]]) for (const team of [1, 0]) for (const off of [0.6, -0.6]) for (let k = 0; k < 6; k++) { const r = save({ from: 1.8, y: 1.95, v: 13, off, team, seed: 105 + k, hz, phase }); if (r) told.push(r); }
{ const at = (hz: number) => told.filter((r) => r.c.hz === hz), both = (f: (r: Save) => unknown) => [60, 144].every((hz) => new Set(at(hz).map(f)).size === 2); ok('iki yan, iki takım ve iki duruş ölçülüyor', both((r) => r.c.off) && both((r) => r.c.team) && both((r) => r.clip), `${told.length}/48 kurtarış, ${[...new Set(told.map((r) => r.clip))].join(' ')}`); } judge(told, 0.01, 0.01, 15);
const all: Save[] = []; for (const from of [1.8, 2.4, 3.2]) for (const y of [1.55, 1.65, 1.8, 1.95, 2.1, 2.25, 2.4]) for (const v of [8, 13]) for (const off of [-0.8, -0.6, -0.3, 0, 0.3, 0.6, 0.8]) for (const team of [0, 1]) for (const [hz, phase] of [[60, 1], [144, 0.3]]) { tried++; const r = save({ from, y, v, off, team, seed: seed++, hz, phase }); if (r) all.push(r); }
const two = all.filter((r) => /^gk_(high|claim)/.test(r.clip)); console.log(`\n2. İki elle yüksek toplar: 1.8-3.2 m, 1.55-2.4 m yüksek, 8 ve 13 m/s, 0.8 m sağa ve sola kadar (${tried} atış, ${all.length} kurtarış, ${two.length} iki elle)`); judge(two, 0.04, 0.1, 15);
console.log('\n3. Yalnız düz gelenler'); judge(two.filter((r) => r.c.off === 0), 0.04, 0.04, 15);
console.log(`\n${bad ? bad + ' HATA' : 'hepsi ok'}`); process.exitCode = bad ? 1 : 0;
