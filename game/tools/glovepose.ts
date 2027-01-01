// node --experimental-transform-types tools/glovepose.ts - a keeper takes a high ball with both hands: are his arms arms? On the real bones and the real skin of his gloves, without a browser
// tools/headsave.ts asks whether anything is in his face. This one asks how he holds it: two gloves on two sides of the ball and not in each other, elbows under his arms, no broken wrist, nothing that jerks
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

const G = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, UP = new V3(0, 1, 0); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
// the real Actors with real bones, as in tools/headsave.ts; only the shaders and the canvas are left out
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(34)} ${note}`); };

// ---------------------------------------------------------------- the skin of gloves, forearms and trunk, each seen from its own joint
type P3 = [number, number, number];
const M = PACK.keeper, BIN = readFileSync(new URL('../public/assets/keeper.bin', import.meta.url)), buf = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length) as ArrayBuffer, lod = (n: string) => M['lod0.' + n], POS = new Float32Array(buf, lod('position').o, lod('position').n * 3), SI = new Uint8Array(buf, lod('skinIndex').o, lod('skinIndex').n * 4), SW = new Uint8Array(buf, lod('skinWeight').o, lod('skinWeight').n * 4), H2 = Math.SQRT1_2;
/** whatever hangs on this bone more than on any other */
const skin = (bone: string) => { const b = M.bones.findIndex((q: any) => q.n === bone), J = M.bones[b].j, out: P3[] = []; for (let i = 0; i < POS.length / 3; i++) { let k = 0; for (let j = 1; j < 4; j++) if (SW[i * 4 + j] > SW[i * 4 + k]) k = j; if (SI[i * 4 + k] === b) out.push([POS[i * 3] - J[0], POS[i * 3 + 1] - J[1], POS[i * 3 + 2] - J[2]]); } return out; };
/** the left arm hangs down and outwards: along it, towards the palm, towards the thumb */
const limb = (bone: string) => skin(bone).map(([x, y, z]): P3 => [(x - y) * H2, (-x - y) * H2, z]), GLOVE = limb('handL'), FORE = limb('foreL'), span = (q: P3[], k: number) => [Math.min(9, ...q.map((v) => v[k])), Math.max(-9, ...q.map((v) => v[k]))];
/** how thick and how wide the glove is, slice by slice */
const CUT = 0.02, SLICE = Array.from({ length: 11 }, (_, i) => { const q = GLOVE.filter((v) => Math.abs(v[0] - i * CUT) < CUT); return [...span(q, 1), ...span(q, 2)]; });
/** m a point is inside a glove, below 0 = outside of it */
const inGlove = (v: P3) => { const s = SLICE[Math.round(v[0] / CUT)]; return s ? Math.min(v[1] - s[0], s[1] - v[1], v[2] - s[2], s[3] - v[2]) : -1; };
/** his trunk as a pile of ovals: half its width, the middle and half of its depth */
const RING = 0.03, TRUNK = ['chest', 'spine'].map((n) => { const all = skin(n), [low, top] = span(all, 1), ring = Array.from({ length: Math.ceil((top - low) / RING) }, (_, i) => { const q = all.filter((v) => Math.abs(v[1] - low - (i + 0.5) * RING) < 0.02), [a, b] = span(q, 2); return [Math.max(...q.map((v) => Math.abs(v[0]))), (a + b) / 2, (b - a) / 2]; }); return { n, all, low, ring }; });

// ---------------------------------------------------------------- one save, as in tools/headsave.ts, and how he holds the ball afterwards
/** his head, seen from its joint: skull, jaw, nose. x, y, z, radius */ const HEAD: [number, number, number, number][] = [[0, 0.12, 0, 0.1], [0, 0.035, 0.035, 0.055], [0, 0.074, 0.108, 0.012]], /** seconds after the contact */ END = 1.78;
interface Case { from: number; y: number; v: number; off: number; team: number; seed: number; hz: number; phase: number }
/** one picture. Metres, degrees, seconds */
interface Shot { /** since the contact */ t: number; /** gloves and forearms in his head, one glove in the other */ head: number; both: number; /** from the skin of the glove to the ball: the nearest and the deepest place, the worse hand */ gap: number; deep: number; /** between the two palms, seen from the middle of the ball */ span: number; /** left wrist to the left of the right one */ order: number; /** the higher elbow over its wrist, and over the straight line from its shoulder to there */ over: number; lift: number; /** the narrower elbow, the sharper wrist */ elbow: number; wrist: number; /** the ball over his shoulders */ high: number; /** the ball in his trunk, forearms and gloves in it */ chest: number; body: number; /** how fast hands and ball come seen from him, m/s, and how much the hands have changed that since the last picture */ v: number; ball: number; jerk: number; held: boolean }
interface Save { c: Case; clip: string; L: Shot[] }
function save(c: Case): Save | null {
  R = new Rng(c.seed); const s = new Sim({ half: 600, difficulty: 0.76, seed: c.seed + 40, human: false, style: STYLES[2] }, [0.8, 0.8]), g = s.gk(c.team), d = s.dir[c.team], b = s.ball, by = s.ps[(1 - c.team) * 11 + 9]; for (const q of s.ps) if (q.idx) { q.off = q.idx !== 9; q.x = d * (q.team === c.team ? 10 : 20); q.z = q.team === c.team ? 25 : -25; }
  s.setPhase('play'); s.set = null; s.tick = 4; g.x = -d * (F.HX - 3); g.z = 0; g.face = (Math.PI / 2) * d; b.owner = null; b.last = by; b.lastTeam = by.team; s.sinceKick = 1; b.x = g.x + d * 22; b.z = 7;
  const A: any = new Actors(s, TEAM, TEAM), a = A.a[g.id], rig: Rig = a.view.rig, r = a.view.root, J = rig.idx, I = newInput(), L: Shot[] = [], h = r.scale.y; let acc = c.phase * DT, time = 0, T = Infinity, clip = '', n = 0, old: THREE.Vector3[] = [], pace: THREE.Vector3[] = [], last: THREE.Vector3 | null = null; A.sync(true); s.events.length = 0;
  const step = () => { A.prev(); s.step(DT, I); for (const e of s.events) if (e.e === 'save' && e.gk === g) { T = s.now; clip = g.clip; } s.events.length = 0; }, picture = () => { const dt = 1 / c.hz; acc += dt; while (acc > DT + 1e-9) { acc -= DT; step(); n++; } time += dt; A.update(dt, acc / DT, CAM, time, 900); };
  while (n < 25) { b.vx = b.vy = b.vz = 0; b.y = F.BALL; picture(); } b.x = g.x + d * c.from; b.z = g.z + c.from * 0.3 * (c.team ? 1 : -1); b.y = c.y; s.sinceKick = 0.2; (s as any).launch(g.x + d * 0.3, c.y, g.z + c.off, Math.hypot(b.x - g.x, b.z - g.z) / c.v); b.last = by;
  /** everything as big as it is on the pitch, but seen from him; and the way back to one of his joints */
  const at = (j: string, x = 0, y = 0, z = 0) => new V3(x, y, z).applyQuaternion(rig.wq[J[j]]).add(rig.wp[J[j]]).multiply(r.scale), from = (j: string, v: THREE.Vector3) => v.clone().divide(r.scale).sub(rig.wp[J[j]]).applyQuaternion(rig.wq[J[j]].clone().invert());
  const inTrunk = (v: THREE.Vector3) => Math.max(...TRUNK.map((k) => { const o = from(k.n, v), q = k.ring[Math.floor((o.y - k.low) / RING)]; return q ? (1 - Math.hypot(o.x / q[0], (o.z - q[1]) / q[2])) * Math.min(q[0], q[2]) : -1; }));
  for (let i = 0; i < c.hz * 2.4 && s.now < T + END; i++) {
    picture(); const B: THREE.Vector3 = A.ball.clone().sub(r.position).applyAxisAngle(UP, -r.rotation.y), H = HEAD.map(([x, y, z, q]) => ({ p: at('head', x, y, z), q: q * h }));
    const arms = ['L', 'R'].map((q) => { const m = q === 'L' ? 1 : -1, on = (bone: string) => ([u, p, z]: P3) => at(bone + q, m * (u - p) * H2, (-u - p) * H2, z), glove = GLOVE.map(on('hand')); return { a: at('arm' + q), e: at('fore' + q), w: at('hand' + q), mid: at('hand' + q, m * 0.055, -0.055), tip: at('hand' + q, m * 0.1, -0.1), glove, all: [...glove, ...FORE.map(on('fore'))], far: glove.map((v) => v.distanceTo(B) - F.BALL), into: (v: THREE.Vector3) => { const o = from('hand' + q, v); return inGlove([(m * o.x - o.y) * H2, (-m * o.x - o.y) * H2, o.z]); } }; }), [l, k] = arms;
    const now = arms.map((m) => m.mid), v = now.map((p, j) => (old[j] ? p.clone().sub(old[j]).multiplyScalar(c.hz) : new V3())), jerk = Math.max(...v.map((p, j) => (pace[j] ? p.distanceTo(pace[j]) : 0))), ball = last ? B.distanceTo(last) * c.hz : 0; old = now; pace = v; last = B;
    L.push({
      t: s.now + acc - DT, held: b.owner === g && g.state !== 'kick', high: B.y - (l.a.y + k.a.y) / 2, v: Math.max(...v.map((p) => p.length())), jerk, ball,
      head: Math.max(...arms.flatMap((m) => m.all.map((p) => Math.max(...H.map((x) => x.q - x.p.distanceTo(p)))))), both: Math.max(...l.glove.map(k.into), ...k.glove.map(l.into)), body: Math.max(...arms.flatMap((m) => m.all.map(inTrunk))), chest: Math.max(...TRUNK.map((q) => F.BALL - Math.min(...q.all.map((p) => at(q.n, ...p).distanceTo(B))))),
      gap: Math.max(...arms.map((m) => Math.min(...m.far))), deep: -Math.min(...arms.flatMap((m) => m.far)), span: l.mid.clone().sub(B).angleTo(k.mid.clone().sub(B)) * DEG, order: l.w.clone().sub(k.w).dot(l.a.clone().sub(k.a).normalize()),
      over: Math.max(...arms.map((m) => m.e.y - m.w.y)), lift: Math.max(...arms.map((m) => m.e.y - new THREE.Line3(m.a, m.w).closestPointToPoint(m.e, true, new V3()).y)), elbow: Math.min(...arms.map((m) => m.a.clone().sub(m.e).angleTo(m.w.clone().sub(m.e)) * DEG)), wrist: Math.max(...arms.map((m) => m.w.clone().sub(m.e).angleTo(m.tip.clone().sub(m.w)) * DEG)),
    });
  }
  if (T === Infinity) return null; for (const x of L) x.t -= T; return { c, clip, L: L.filter((x) => x.t > -0.12 && x.t < END && (x.t < 0.02 || x.held)) };
}

// ---------------------------------------------------------------- what they must show
const cm = (x: number) => (x * 100).toFixed(1) + ' cm', deg = (x: number) => x.toFixed(0) + '°', mps = (x: number) => x.toFixed(1) + ' m/s';
function judge(P: Save[], least: number) {
  /** in every picture between `t0` and `t1` seconds after the contact it is `most` at most; below 0 = that much at least */
  const row = (name: string, t0: number, t1: number, f: (x: Shot) => number, most: number, unit: (x: number) => string) => {
    let v = -Infinity, t = 0, c = P[0].c, n = 0; for (const r of P) for (const x of r.L) if (x.t >= t0 && x.t <= t1) { const y = f(x); if (y > most) n++; if (y > v) { v = y; t = x.t; c = r.c; } }
    ok(name, n === 0 && v > -Infinity, `en kötü ${unit(v)}, sınır ${unit(most)}${n ? `, ${n} kare dışında` : ''}; ${t.toFixed(3)} s, ${c.from} m, ${c.y} m yüksek, ${c.v} m/s, ${c.off} yana, takım ${c.team}, ${c.hz} Hz, tohum ${c.seed}`);
  };
  ok('yeterince kurtarış', P.length >= least, `${P.length}, en az ${least}`);
  row('eldiven ve kol kafada değil', -0.12, END, (x) => x.head, 0.015, cm); row('eldivenler iç içe değil', -0.12, END, (x) => x.both, 0, cm); row('sol el solda', -0.03, END, (x) => -x.order, -0.15, cm);
  row('temasta iki eldiven de topta', -0.001, 0.0165, (x) => x.gap, 0.06, cm); row('sonra hep topta', 0.034, END, (x) => x.gap, 0.015, cm); row('ama topun içinde değil', 0.034, END, (x) => x.deep, 0.02, cm); row('topun iki ayrı yanında', 0, END, (x) => -x.span, -80, deg);
  row('dirsek kolun altında sarkıyor', 0, END, (x) => x.lift, 0, cm); row('yüksek topta bileğin altında', 0, 0.3, (x) => (x.high > 0 ? x.over : -9), 0.02, cm); row('dirsek kapanmıyor', -0.12, END, (x) => -x.elbow, -30, deg); row('bilek kırılmıyor', -0.03, END, (x) => x.wrist, 55, deg);
  row('top göğse girmiyor', 0.05, END, (x) => x.chest, 0.015, cm); row('kollar gövdeye girmiyor', 0.05, END, (x) => x.body, 0.005, cm);
  row('eller sıçramıyor', -0.12, END, (x) => x.v, 42, mps); row('tutarken silkinmiyor', 0.067, END, (x) => x.jerk, 4.5, mps); row('tutulan top sıçramıyor', 0.021, END, (x) => x.ball, 8, mps);
}
let seed = 105; const RATES = [[60, 1], [144, 0.3]];
/** a ball thrown at him from each of these places, heights and sides, at each pace, for both teams and at two frame rates; only what he takes with both hands counts */
function shoot(froms: number[], ys: number[], vs: number[], offs: number[]) {
  const P: Save[] = []; for (const from of froms) for (const y of ys) for (const v of vs) for (const off of offs) for (const team of [0, 1]) for (const [hz, phase] of RATES) { const r = save({ from, y, v, off, team, seed: seed++, hz, phase }); if (r && /^gk_(high|claim)/.test(r.clip)) P.push(r); } return P;
}
console.log('1. Yakından: 1.8-3.2 m, 1.55-2.4 m yüksek, 8 ve 13 m/s'); judge(shoot([1.8, 2.4, 3.2], [1.55, 1.65, 1.8, 1.95, 2.1, 2.25, 2.4], [8, 13], [-0.8, -0.6, -0.3, 0, 0.3, 0.6, 0.8]), 600);
console.log('\n2. Uzaktan, zıplayarak: 9 ve 14 m, 1.7-2.55 m yüksek, 11 ve 16 m/s'); judge(shoot([9, 14], [1.7, 2, 2.3, 2.55], [11, 16], [-0.8, 0, 0.8]), 120);
console.log(`\n${bad ? bad + ' HATA' : 'hepsi ok'}`); process.exitCode = bad ? 1 : 0;
