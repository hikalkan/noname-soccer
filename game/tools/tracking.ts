// node --experimental-transform-types tools/tracking.ts - where a keeper looks and what his hands do while a high ball comes down on him, and afterwards
// 1. the ball that came back off the bar, at both ends: he took it in front of his face and stared into the sky
// 2. laboratory, at both ends: lofted balls from every side, crosses into a crowd, rebounds, shots at his head. Caught ones and fisted ones apart
// 3. neck, gloves and ball: nothing beyond what a man can do, nothing jumps, nothing goes through anything
// 4. the ball at his chest: he looks up for somebody to give it to
// 5. the same in slow motion, in a replay and after a cut; the match does not feel any of it
// 6. whole matches: everybody else is drawn exactly as before, and so is he until his first high ball
// art/cache/tracking gets pictures from every side. Before and after come out of the same code: `old` = without what Actors.aloft adds. The exit code is 1 when a limit is broken.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { crc32, deflateSync } from 'node:zlib';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };
const pick = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity), clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), deg = (x: number) => x.toFixed(0) + '°', cm = (x: number) => (x * 100).toFixed(0) + ' cm';

// the real Actors with real bones; only skin and canvas are left out
const file = (n: string) => new URL(`../public/assets/${n}`, import.meta.url), PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(file(n + '.json'), 'utf8'))]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, ch, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
const bodies = (s: Sim, old = false): any => { const A: any = new Actors(s, TEAM, TEAM); if (old) A.aloft = () => {}; return A; }, HIGH = /^gk_(claim|high|punch)/;

type P = [number, number, number];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: P) => hyp(...a), angle = (a: P, b: P) => Math.acos(clamp(dot(a, b) / (len(a) * len(b) || 1), -1, 1)) * DEG, rise = (a: P) => Math.atan2(a[1], hyp(a[0], a[2])) * DEG, mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
/** one picture of him */
interface Shot {
  /** seconds since the gloves had it */ t: number; ball: P; /** where the simulation has it */ real: P; eye: P; /** the middle of his skull */ skull: P; /** where head, eyes and chest point */ head: P; sight: P; chest: P; /** his head seen from his chest, degrees: to his left, up */ yaw: number; nod: number;
  /** the palm that is further from the ball */ gap: number; shoulder: P; /** ball to breastbone */ hug: number; hip: P; pull: number; slip: number; state: string; clip: string; /** degrees to the nearest of his own men in front of him */ mate: number; wp: number[]; wq: number[]; root: [number, number, number, number, number]; feet: P[]; lock: boolean[];
}
interface Film { label: string; kind: string; how: 'tuttu' | 'yumruk' | 'çeldi' | ''; end: 0 | 1; /** which way the ball came, degrees from straight up the pitch */ from: number; shots: Shot[]; path: number[]; /** how far the tape is off the live picture */ replay: number }
function shoot(A: any, p: Pl, was: Shot | undefined): Shot {
  const s: Sim = A.sim, b = s.ball, a = A.a[p.id], G = a.view.rig, r = a.view.root, c = Math.cos(r.rotation.y), k = Math.sin(r.rotation.y), v = new V3(), q = new THREE.Quaternion(), ch = a.view.ch;
  const at = (n: string, x = 0, y = 0, z = 0): P => { A.joint(a, G.idx[n], v, x, y, z); return [v.x, v.y, v.z]; }, way = (n: string, x: number, y: number, z: number): P => { v.set(x, y, z).applyQuaternion(G.wq[G.idx[n]]); return [v.x * c + v.z * k, v.y, v.z * c - v.x * k]; };
  const rel = v.set(0, 0, 1).applyQuaternion(G.wq[G.idx.head]).applyQuaternion(q.copy(G.wq[G.idx.chest]).invert()), yaw = Math.atan2(rel.x, rel.z) * DEG, nod = Math.asin(clamp(rel.y, -1, 1)) * DEG, eye = at('head', 0, 0.11, 0.07), head = way('head', 0, 0, 1), ball: P = [A.ball.x, A.ball.y, A.ball.z], palm = (n: string, x: number) => len(sub(at(n, x, -0.09, 0.03), ball));
  const mates = s.mates(p.team).filter((m) => m !== p && !m.off).map((m) => angle(head, sub([m.x, 1.5, m.z], eye))), feet = ['footL', 'footR'].map((n) => at(n)), lock = a.ft.map((f: any) => f.lock && Math.abs(f.pit) < 0.05), slip = was ? most([0, 1].map((i) => (lock[i] && was.lock[i] ? hyp(feet[i][0] - was.feet[i][0], feet[i][2] - was.feet[i][2]) / DT : 0))) : 0;
  return { t: NaN, ball, real: [b.x, b.y, b.z], eye, skull: at('head', 0, 0.12, 0), head, sight: way('head', ch[AT.gx], ch[AT.gy], 1), chest: way('chest', 0, 0, 1), yaw, nod, gap: Math.max(palm('handL', 0.03), palm('handR', -0.03)), shoulder: mid(at('armL'), at('armR')), hug: len(sub(at('chest', 0, 0.05, 0.1), ball)), hip: at('hips'), pull: hyp(a.shX, a.shY, a.shZ) * r.scale.y, slip, state: p.state, clip: p.clip, mate: Math.min(180, ...mates), wp: G.wp.flatMap((p: THREE.Vector3) => p.toArray()), wq: G.wq.flatMap((p: THREE.Quaternion) => p.toArray()), root: [r.position.x, r.position.z, r.rotation.y, r.scale.x, r.scale.y], lock, feet };
}

// ------------------------------------------------------------------ scenes, x from his goal up the pitch
interface Scene { s: Sim; g: Pl; d: number; own: Pl[]; foes: Pl[]; D: Rng }
const put = (c: Scene, p: Pl, x: number, z: number, face = ((p.team === c.g.team ? c.d : -c.d) * Math.PI) / 2) => Object.assign(p, { x: c.d * (x - F.HX), z, face }), only = (c: Scene, ...men: Pl[]) => { for (const p of c.s.ps) p.off = p !== c.g && !men.includes(p); };
/** the ball leaves `from` and would be at `to` after T seconds */
function strike(c: Scene, by: Pl, from: [number, number], to: P, T: number, shot = false) {
  const { s, d } = c, b = s.ball; put(c, by, from[0] + 0.5, from[1]); by.cool = 2; s.putBall(d * (from[0] - F.HX), from[1]); (s as any).launch(d * (to[0] - F.HX), to[1], to[2], T); b.last = by; b.lastTeam = by.team; s.sinceKick = 0; if (shot) { b.shot = { by, t: 0, on: false, fine: false, dist: from[0], pen: false }; s.lastShot = { by, t: s.now }; }
}
/** on the bisector, as in a match */
const ready = (c: Scene, [x, z]: [number, number], off: number, react: number) => { const L = hyp(x, z), o = Math.min(3.4, 0.9 + L * 0.1); put(c, c.g, (x / L) * o, (z / L) * o + off); c.g.react = react; };
/** men of his own up the pitch, somebody he can give it to */
const outlets = (c: Scene) => { const m = [c.own[2], c.own[4], c.own[6], c.own[8]]; m.forEach((p, i) => put(c, p, c.D.range(16, 34), (i - 1.5) * 13 + c.D.range(-4, 4))); return m; };
const BAR = (c: Scene) => { const from: [number, number] = [8.766731075011194, -0.9983093775808811], to: P = [0, 2.5210904923384074, -0.5529292864492161]; c.s.wet = 0; only(c, c.foes[9]); ready(c, from, -0.14708714396692812, 0.1683515250030905); return () => strike(c, c.foes[9], from, to, hyp(from[0], to[2] - from[1]) / 24.52642686245963, true); };
const SCENES: Record<string, (c: Scene) => () => void> = {
  havadan: (c) => { const { D } = c, by = c.foes[8], a = D.range(-1.35, 1.35), l = D.range(9, 26), at = [D.range(1.5, 5), D.range(-2.5, 2.5)], from: [number, number] = [Math.max(1, at[0] + Math.cos(a) * l), at[1] + Math.sin(a) * l], y = D.range(1.5, 2.6), T = D.range(0.8, 1.6); only(c, by, ...outlets(c)); put(c, c.g, at[0] + D.range(-1, 1), at[1] + D.range(-1, 1)); return () => strike(c, by, from, [at[0], y, at[1]], T); },
  orta: (c) => { const { D } = c, by = c.foes[8], sg = D.chance(0.5) ? 1 : -1, near = [5, 7, 9, 10].map((i) => c.foes[i]).concat([1, 3].map((i) => c.own[i])), from: [number, number] = [D.range(2, 16), sg * D.range(12, 28)], to: P = [D.range(1.5, 7), D.range(1.7, 2.3), D.range(-3, 3)], l = hyp(from[0] - to[0], from[1] - to[2]); only(c, by, ...near, ...outlets(c)); put(c, c.g, 1.1, sg * 0.8); for (const p of near) put(c, p, to[0] + D.range(-1.5, 4.5), to[2] + D.range(-3.5, 3.5)); return () => { strike(c, by, from, to, 0.74 + l * 0.021); c.s.ball.target = c.foes[9]; }; },
  direkten: (c) => { const { D } = c, by = c.foes[9], from: [number, number] = [D.range(8, 22), D.range(-9, 9)], to: P = [0, F.GH + D.range(-0.19, 0.12), D.range(-3, 3)]; only(c, by, ...outlets(c)); ready(c, from, D.range(-0.5, 0.5), D.range(0.1, 0.19)); return () => strike(c, by, from, to, hyp(from[0], to[2] - from[1]) / D.range(18, 30), true); },
  'yüksek şut': (c) => { const { D } = c, by = c.foes[9], from: [number, number] = [D.range(12, 25), D.range(-9, 9)], to: P = [0, D.range(1.5, 2.4), 0]; only(c, by, ...outlets(c)); ready(c, from, D.range(-0.2, 0.2), 0.12); to[2] = c.g.z * D.range(0.6, 1.2) + D.range(-0.4, 0.4); return () => strike(c, by, from, to, hyp(from[0], to[2] - from[1]) / D.range(16, 25), true); },
};
/** `slow` = three pictures for every step, `drawn` = without a picture there is only the match, `cut` = the camera cuts to him that long after the contact */
interface Opts { old?: boolean; slow?: boolean; drawn?: boolean; tall?: number; cut?: number }
/** from the strike until two seconds after his hands had it. No contact with both hands high: no film */
function film(kind: string, n: number, o: Opts = {}): Film | null {
  R = new Rng(500 + n); const t = (n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.76, seed: kind ? 7000 + n : 4005, human: false }, [0.8, 0.8]), g = s.gk(t), c: Scene = { s, g, d: s.dir[t], own: s.mates(t), foes: s.mates((1 - t) as 0 | 1), D: new Rng(900 + n) }; s.setPhase('play'); s.set = null; s.now = 1; s.wet = (n >> 1) & 1;
  const go = (kind ? SCENES[kind] : BAR)(c), A = o.drawn === false ? null : bodies(s, o.old), f: Film = { label: `${kind || 'direkten çime'} ${n}`, kind, how: '', end: t, from: 0, shots: [], path: [], replay: 0 }; if (A) { A.a[g.id].view.root.scale.multiplyScalar(o.tall ?? 1); A.sync(true); for (let i = 0; i < 45; i++) { A.prev(); A.update(DT, 1, CAM, i * DT, 900); A.record(); } } go();
  let hit = -1; for (let i = 0; i < 330 && (hit < 0 || (i - hit) * DT < 2); i++) {
    A?.prev(); const { vx, vz } = s.ball; s.step(DT, newInput()); for (const e of s.events) if (e.e === 'save' && e.gk === g && hit < 0) { if (!HIGH.test(g.clip)) return null; hit = i; f.how = e.caught ? 'tuttu' : g.save!.kind === 'punch' ? 'yumruk' : 'çeldi'; f.from = angle([-vx, 0, -vz], [c.d, 0, 0]); } s.events.length = 0; f.path.push(s.ball.x, s.ball.y, s.ball.z, g.x, g.z, g.face, s.rng.s); if (hit < 0 && (s.phase !== 'play' || i > 200)) return null;
    if (A) { if (o.cut !== undefined && hit >= 0 && i - hit === Math.round(o.cut * 60)) A.sync(true); for (let j = 1, m = o.slow ? 3 : 1; j <= m; j++) A.update(DT / m, j / m, CAM, (45 + i - 1 + j / m) * DT, 900); A.record(); f.shots.push(shoot(A, g, f.shots.at(-1))); }
  }
  if (hit < 0) return null; f.shots.forEach((q, i) => (q.t = (i - hit) * DT));
  if (A) { const last = f.shots.length, a = A.a[g.id]; for (const i of [hit - 6, hit, hit + 20, hit + 50]) if (i > 0 && i < last) { A.play((last - 1 - i) / 60, CAM, 900); f.replay = Math.max(f.replay, ...a.view.rig.wq.map((q: THREE.Quaternion, j: number) => 2 * Math.acos(Math.min(1, Math.abs(q.dot(new THREE.Quaternion(...(f.shots[i].wq.slice(j * 4, j * 4 + 4) as [number, number, number, number]))))))  * DEG)); } }
  return f;
}
const frame = (f: Film, t: number) => f.shots[clamp(f.shots.findIndex((q) => q.t > t - DT / 2), 0, f.shots.length - 1)], span = (f: Film, a: number, b: number) => f.shots.filter((q) => q.t > a - 1e-6 && q.t < b + 1e-6);
/** degrees from his nose and from his gaze to the ball */
const off = (q: Shot) => angle(q.head, sub(q.ball, q.eye)), seen = (q: Shot) => angle(q.sight, sub(q.ball, q.eye)), up = (q: Shot) => rise(sub(q.ball, q.eye));
/** air between his skull and the ball */
const air = (q: Shot) => len(sub(q.ball, q.skull)) - 0.121 - F.BALL;
/** the fastest turn of his head between two pictures, degrees a second, and the greatest change of that between one picture and the next */
const spin = (f: Film, a = -0.35, b = 1.6) => { const S = span(f, a, b); return S.slice(1).map((q, i) => angle(q.head, S[i].head) / DT); }, jerk = (f: Film) => { const v = spin(f); return most(v.slice(1).map((x, i) => Math.abs(x - v[i]))); };

// ------------------------------------------------------------------ the picture: his real skin, drawn without a browser, as in miss.ts
class Sheet {
  rgb: Uint8Array; z: Float32Array; w: number; h: number; private mesh: { p: Float32Array; si: Uint8Array; sw: Uint8Array; rg: Uint8Array; ix: Uint32Array };
  constructor(w: number, h: number) {
    this.w = w; this.h = h; this.rgb = new Uint8Array(w * h * 3).fill(30); this.z = new Float32Array(w * h).fill(1e9); const m = PACK.keeper, d = readFileSync(file('keeper.bin')), buf = d.buffer.slice(d.byteOffset, d.byteOffset + d.length), g = (k: string, T: any) => { const a = m['lod1.' + k]; return new T(buf, a.o, a.n * a.c); };
    this.mesh = { p: g('position', Float32Array), si: g('skinIndex', Uint8Array), sw: g('skinWeight', Uint8Array), rg: g('region', Uint8Array), ix: g('index', Uint32Array) };
  }
  /** one tile: him, the ball and where he looks (red) from `eye` towards `look` */
  tile(X: number, Y: number, w: number, h: number, eye: P, look: P, fov: number, q: Shot) {
    const f = sub(look, eye), l = len(f), fw: P = [f[0] / l, f[1] / l, f[2] / l], rl = hyp(fw[0], fw[2]), rt: P = [-fw[2] / rl, 0, fw[0] / rl], uw: P = [rt[1] * fw[2] - rt[2] * fw[1], rt[2] * fw[0] - rt[0] * fw[2], rt[0] * fw[1] - rt[1] * fw[0]], k = h / 2 / Math.tan(fov / 2 / DEG);
    const at = (p: P): P => { const e = sub(p, eye), D = dot(e, fw); return [X + w / 2 + (dot(e, rt) / D) * k, Y + h / 2 - (dot(e, uw) / D) * k, D]; }, put = (x: number, y: number, D: number, c: number[], s = 1) => { if (x < X || y < Y || x >= X + w - 2 || y >= Y + h - 2 || D < 0.1) return; const i = (y | 0) * this.w + (x | 0); if (D >= this.z[i]) return; this.z[i] = D; for (let n = 0; n < 3; n++) this.rgb[i * 3 + n] = clamp(c[n] * s, 0, 255); };
    for (let y = Y; y < Y + h - 2; y++) for (let x = X; x < X + w - 2; x++) { const a = (x - X - w / 2) / k, b = (Y + h / 2 - y) / k, dy = fw[1] + uw[1] * b, i = y * this.w + x, D = dy < 0 ? -eye[1] / dy : 1e8, gx = eye[0] + (fw[0] + rt[0] * a + uw[0] * b) * D, gz = eye[2] + (fw[2] + rt[2] * a + uw[2] * b) * D, c = dy < 0 ? ((Math.floor(gx) + Math.floor(gz)) & 1 ? [52, 104, 48] : [58, 114, 52]) : [70, 78, 96]; this.rgb.set(c, i * 3); this.z[i] = dy < 0 ? D * 1.002 : 1e8; }
    { const [x, y, D] = at(q.ball), e = (F.BALL / D) * k; for (let i = -e; i <= e; i++) for (let j = -e; j <= e; j++) if (i * i + j * j <= e * e) put(x + i, y + j, D - Math.sqrt(1 - (i * i + j * j) / e / e) * F.BALL, [255, 210, 40], 1 - 0.4 * ((i + j) / e / 2 + 0.3)); } for (let i = 16; i < 90; i++) { const [x, y, D] = at([q.eye[0] + (q.sight[0] * i) / 100, q.eye[1] + (q.sight[1] * i) / 100, q.eye[2] + (q.sight[2] * i) / 100]); put(x, y, D, [250, 60, 60]); put(x + 1, y, D, [250, 60, 60]); }
    const M = this.mesh, n = M.p.length / 3, O = new Float32Array(n * 3), S = new Float32Array(n * 3), B = PACK.keeper.bones as { j: P }[], c = Math.cos(q.root[2]), s = Math.sin(q.root[2]), v = new V3(), o = new V3(), Q = B.map((_, i) => new THREE.Quaternion(...(q.wq.slice(i * 4, i * 4 + 4) as [number, number, number, number])));
    for (let i = 0; i < n; i++) { o.set(0, 0, 0); for (let j = 0; j < 4; j++) { const u = M.sw[i * 4 + j] / 255; if (!u) continue; const b = M.si[i * 4 + j], J = B[b].j; v.set(M.p[i * 3] - J[0], M.p[i * 3 + 1] - J[1], M.p[i * 3 + 2] - J[2]).applyQuaternion(Q[b]); o.x += u * (v.x + q.wp[b * 3]); o.y += u * (v.y + q.wp[b * 3 + 1]); o.z += u * (v.z + q.wp[b * 3 + 2]); } o.x *= q.root[3]; o.y *= q.root[4]; o.z *= q.root[3]; const w: P = [q.root[0] + o.x * c + o.z * s, o.y, q.root[1] - o.x * s + o.z * c]; O.set(w, i * 3); S.set(at(w), i * 3); }
    const COL = [[196, 150, 120], [40, 190, 90], [28, 34, 40], [40, 170, 80], [225, 225, 230], [250, 250, 250], [245, 245, 245], [250, 250, 250]], g = (i: number): P => [O[i * 3], O[i * 3 + 1], O[i * 3 + 2]];
    for (let i = 0; i < M.ix.length; i += 3) {
      const [a, b, d] = [M.ix[i], M.ix[i + 1], M.ix[i + 2]], u = sub(g(b), g(a)), e = sub(g(d), g(a)), N: P = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]], m = len(N) || 1, lit = 0.42 + (0.5 * Math.max(0, N[1] * 0.75 + N[2] * 0.5)) / m + (0.22 * Math.abs(dot(N, fw))) / m, col = COL[M.rg[d * 4]] ?? COL[0];
      const [x0, y0, z0, x1, y1, z1, x2, y2, z2] = [S[a * 3], S[a * 3 + 1], S[a * 3 + 2], S[b * 3], S[b * 3 + 1], S[b * 3 + 2], S[d * 3], S[d * 3 + 1], S[d * 3 + 2]], A = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(A) < 1e-6) continue;
      for (let y = Math.max(Y, Math.ceil(Math.min(y0, y1, y2))); y <= Math.min(Y + h, Math.max(y0, y1, y2)); y++) for (let x = Math.max(X, Math.ceil(Math.min(x0, x1, x2))); x <= Math.min(X + w, Math.max(x0, x1, x2)); x++) { const p = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / A, r = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / A, t = 1 - p - r; if (p >= -1e-4 && r >= -1e-4 && t >= -1e-4) put(x, y, p * z0 + r * z1 + t * z2, col, lit); }
    }
  }
  save(name: string) {
    const raw = Buffer.alloc((this.w * 3 + 1) * this.h); for (let y = 0; y < this.h; y++) raw.set(this.rgb.subarray(y * this.w * 3, (y + 1) * this.w * 3), y * (this.w * 3 + 1) + 1); const part = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b) >>> 0, b.length + 4); return o; }, H = Buffer.alloc(13); H.writeUInt32BE(this.w, 0); H.writeUInt32BE(this.h, 4); H.set([8, 2, 0, 0, 0], 8);
    const dir = new URL('../art/cache/tracking/', import.meta.url); mkdirSync(dir, { recursive: true }); writeFileSync(new URL(name + '.png', dir), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', H), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]));
  }
}
/** the lens round him: degrees from in front of him to his left, height */
const VIEWS: [number, number][] = [[0, 1.7], [50, 1.5], [90, 1.7], [180, 2.2], [-50, 4.6], [-90, 0.5]];
/** a row per film and side it is seen from, a column per moment */
function sheet(name: string, rows: [Film, [number, number]][], times: number[], w = 170, h = 240) {
  const S = new Sheet(times.length * w, rows.length * h); rows.forEach(([f, [a, y]], j) => times.forEach((t, i) => { const q = frame(f, t), b = frame(f, 0).root[2] + a / DEG, c = q.hip, l = Math.sqrt(Math.max(4, 5.2 ** 2 - (y - 1.4) ** 2)); S.tile(i * w, j * h, w, h, [c[0] + Math.sin(b) * l, y, c[2] + Math.cos(b) * l], [c[0], Math.max(1.15, c[1] + 0.35), c[2]], 31, q); })); S.save(name);
}

// ------------------------------------------------------------------ 1. the ball of the pictures
console.log('1. Üst direkten çime, çimden kalecinin üstüne'); const EX = [5, 0].map((n) => ({ was: film('', n, { old: true })!, now: film('', n)! }));
for (const [i, { was, now }] of EX.entries()) {
  console.log(`  ${i ? 'sol' : 'sağ'} kale, açılar derece              önce: baş top göz-top | şimdi: baş top göz-top göğüs`); for (const t of [-0.2, -0.1, -0.05, 0, 0.05, 0.1, 0.2, 0.3, 0.5, 0.7, 1]) { const a = frame(was, t), b = frame(now, t), n = (x: number) => x.toFixed(0).padStart(5); console.log(`       ${(t < 0 ? '' : '+') + t.toFixed(2)} s, top ${b.ball[1].toFixed(2)} m, gözü ${b.eye[1].toFixed(2)} m `.padEnd(48), n(rise(a.head)), n(up(a)), n(seen(a)), '  | ', n(rise(b.head)), n(up(b)), n(seen(b)), n(rise(b.chest))); }
  const at = frame(now, 0), old = frame(was, 0); ok('aynı an, aynı kurtarış', was.how === 'tuttu' && now.how === 'tuttu' && was.path.join() === now.path.join()); ok('yakaladığı anda başı ve gözü topta', off(at) < 25 && seen(at) < 30 /* it goes past his eyes at 600 degrees a second, and they need 0.09 s for a jump (face.ts) */,`baş ${deg(off(old))} -> ${deg(off(at))}, göz ${deg(seen(old))} -> ${deg(seen(at))}`);
  ok('0.1 s önce gözü topta, başı onunla iniyor', seen(frame(now, -0.1)) < 15 && rise(frame(now, -0.1).head) > rise(at.head) + 15 && rise(at.head) > rise(frame(now, 0.15).head) + 15); ok('top göğse inerken başı da iniyor', rise(frame(now, 0.4).head) < -35, `+0.4 s ${deg(rise(frame(was, 0.4).head))} -> ${deg(rise(frame(now, 0.4).head))}`);
}
{ const [a, b] = EX.map((e) => e.now); ok('iki kalede aynı baş hareketi, en büyük fark', most(span(a, -0.3, 1).map((q) => Math.abs(rise(q.head) - rise(frame(b, q.t).head)))) < 10, deg(most(span(a, -0.3, 1).map((q) => Math.abs(rise(q.head) - rise(frame(b, q.t).head)))))); }

// ------------------------------------------------------------------ 2. balls from everywhere
interface Pair { was: Film; now: Film; kind: string; n: number }
const ALL: Pair[] = []; for (const [kind, N] of [['havadan', 90], ['orta', 90], ['direkten', 160], ['yüksek şut', 60]] as [string, number][]) for (let n = 0; n < N; n++) { const tall = 0.95 + (n % 11) * 0.01, now = film(kind, n, { tall }), was = now && film(kind, n, { old: true, tall }); if (now && was) ALL.push({ was, now, kind, n }); }
const CAUGHT = ALL.filter((x) => x.now.how === 'tuttu'), FIST = ALL.filter((x) => x.now.how === 'yumruk'), of = (a: Pair[], g: (f: Film) => number, u = 0.5, w: 'was' | 'now' = 'now') => pick(a.map((x) => g(x[w])), u), both = (a: Pair[], g: (f: Film) => number, f = deg, u = 0.9) => `${f(of(a, g, 0.5, 'was'))} / ${f(of(a, g, u, 'was'))} -> ${f(of(a, g))} / ${f(of(a, g, u))}`;
console.log(`\n2. Her yönden yüksek toplar: ${CAUGHT.length} yakalama, ${FIST.length} yumruk, ${ALL.length - CAUGHT.length - FIST.length} çelme (ortanca / %90)`);
{
  const kinds = Object.keys(SCENES).map((k) => `${k} ${ALL.filter((x) => x.kind === k).length}`).join(', '), left = CAUGHT.filter((x) => x.now.end), right = CAUGHT.filter((x) => !x.now.end); ok('yeterince örnek, iki kale, geniş yön', CAUGHT.length > 100 && FIST.length > 15 && Math.min(left.length, right.length) > 40 && of(ALL, (f) => f.from, 0.95) > 60, `${kinds}; yön ${deg(of(ALL, (f) => f.from, 0.05))}..${deg(of(ALL, (f) => f.from, 0.95))}`);
  for (const [name, a, lim] of [['yakalama', CAUGHT, [[-0.1, 20, 30], [0, 25, 45]]], ['yumruk', FIST, [[-0.1, 20, 30], [0, 25, 40]]]] as [string, Pair[], number[][]][]) for (const [t, m, w] of lim) { const h = (f: Film) => off(frame(f, t)), e = (f: Film) => seen(frame(f, t)); ok(`${name}, ${t ? t + ' s' : 'temas'}: baş topa uzaklığı`, of(a, h) < m && of(a, h, 0.9) < w, both(a, h)); ok(`${name}, ${t ? t + ' s' : 'temas'}: göz topa uzaklığı`, of(a, e) < 15 && of(a, e, 0.9) < 30, both(a, e)); }
  const down = (f: Film) => { const S = span(f, 0, 0.6), a = S.findIndex((q) => rise(q.head) < -25), b = S.findIndex((q) => up(q) < -25); return a < 0 ? 1 : (a - Math.max(0, b)) * DT; }; ok('yakaladıktan sonra başı topun ardından iniyor, gecikme', of(CAUGHT, down) < 0.12 && of(CAUGHT, down, 0.9) < 0.2, `${of(CAUGHT, down, 0.5, 'was').toFixed(2)} / ${of(CAUGHT, down, 0.9, 'was').toFixed(2)} -> ${of(CAUGHT, down).toFixed(2)} / ${of(CAUGHT, down, 0.9).toFixed(2)} s`);
  const sky = (f: Film) => span(f, 0, 0.6).filter((q) => rise(q.head) > up(q) + 45 && rise(q.head) > 15).length * DT; ok('top elindeyken göğe bakmıyor, en uzunu', of(CAUGHT, sky, 1) < 0.051, `${of(CAUGHT, sky, 0.5, 'was').toFixed(2)} / ${of(CAUGHT, sky, 1, 'was').toFixed(2)} -> ${of(CAUGHT, sky).toFixed(2)} / ${of(CAUGHT, sky, 1).toFixed(2)} s`);
  const chest = (f: Film) => seen(frame(f, 0.5)); ok('göğsüne alınca bir an ona bakıyor, +0.5 s göz', of(CAUGHT, chest) < 25 && of(CAUGHT, chest, 0.9) < 35, both(CAUGHT, chest)); const late = (f: Film) => { const S = span(f, 0.04, 0.6); return pick(S.map(seen)); }; ok('yumruktan sonra gözü uzaklaşan topta, 0.04-0.6 s', of(FIST, late) < 15 && of(FIST, late, 0.9) < 35, both(FIST, late));
  ok('iki kale birbirinin aynısı, temasta baş ortancası', Math.abs(of(left, (f) => off(frame(f, 0))) - of(right, (f) => off(frame(f, 0)))) < 8, `${deg(of(left, (f) => off(frame(f, 0))))}, ${deg(of(right, (f) => off(frame(f, 0))))}`);
}

// ------------------------------------------------------------------ 3. his body and the ball
console.log('\n3. Boyun, eller ve top (yakalamada, en kötüsü aksi yazmıyorsa)');
{
  const all = (g: (q: Shot) => number, a = -0.3, b = 1.5) => (f: Film) => most(span(f, a, b).map(g)), held = (g: (q: Shot) => number, a = 0.06, b = 1.5) => all((q) => (q.state === 'dive' || q.state === 'hold' ? g(q) : -Infinity), a, b), two = (a: Pair[], g: (f: Film) => number, f: (x: number) => string, u = 1) => `${f(of(a, g, u, 'was'))} -> ${f(of(a, g, u))}`, dps = (x: number) => x.toFixed(0) + '°/s';
  ok('boyun: yana, yukarı, aşağı', of(ALL, all((q) => Math.abs(q.yaw)), 1) < 80 && of(ALL, all((q) => q.nod), 1) < 62 && of(ALL, all((q) => -q.nod), 1) < 45, `${two(ALL, all((q) => Math.abs(q.yaw)), deg)}, ${two(ALL, all((q) => q.nod), deg)}, ${two(ALL, all((q) => -q.nod), deg)}`);
  ok('baş dönüş hızı, ortanca / %95', of(ALL, (f) => most(spin(f))) < 650 && of(ALL, (f) => most(spin(f)), 0.95) < 950, both(ALL, (f) => most(spin(f)), dps, 0.95)); ok('tek karede baş hızı sıçraması, ortanca / %95', of(ALL, jerk, 0.95) <= of(ALL, jerk, 0.95, 'was'), both(ALL, jerk, dps, 0.95));
  ok('avuçlar tuttuğu topta, %95', of(CAUGHT, held((q) => q.gap), 0.95) < 0.17, two(CAUGHT, held((q) => q.gap), cm, 0.95)); ok('top temasta eldivende, çizim ve maç arası', of(CAUGHT, (f) => len(sub(frame(f, 0).ball, frame(f, 0).real)), 0.95) < 0.15, two(CAUGHT, (f) => len(sub(frame(f, 0).ball, frame(f, 0).real)), cm, 0.95));
  const apart = (f: Film) => most(span(f, 0, 0.4).map((q) => len(sub(q.ball, q.real)))); ok('göğse inerken çizim maçtaki toptan kopmuyor, ortanca / %95', of(CAUGHT, apart, 0.95) < 0.6 /* the simulation holds it at 1.1 m, his chest is higher */, both(CAUGHT, apart, cm, 0.95)); const back = (f: Film) => { const S = span(f, 0, 0.4); let lo = S[0].ball[1], m = 0; for (const q of S) { m = Math.max(m, q.ball[1] - lo); lo = Math.min(lo, q.ball[1]); } return m; }; ok('yakaladığı top elinde yeniden yükselmiyor, %95', of(CAUGHT, back, 0.95) < 0.05, two(CAUGHT, back, cm, 0.95));
  const jump = (f: Film) => { const S = span(f, 0, 1.5).filter((q) => q.state === 'dive' || q.state === 'hold'); return most(S.slice(1).map((q, i) => len(sub(q.ball, S[i].ball)) / DT)); }; ok('top ışınlanmıyor: elindeyken en hızlısı, %95', of(CAUGHT, jump, 0.95) < 9.5,two(CAUGHT, jump, (x) => x.toFixed(1) + ' m/s', 0.95));
  const face = (f: Film) => -Math.min(...span(f, -0.05, 1.5).map(air)); ok('top başının içinden geçmiyor, en derini %95 / en kötü', of(CAUGHT, face, 0.95) < 0.01 && of(CAUGHT, face, 1) < 0.05, `${two(CAUGHT, face, cm, 0.95)} / ${two(CAUGHT, face, cm)}`); ok('gövdesi topa çekilmiyor, %95 / en kötü eskisi kadar', of(ALL, all((q) => q.pull), 0.95) < 0.2 &&of(ALL, all((q) => q.pull), 1) < of(ALL, all((q) => q.pull), 1, 'was') + 0.01, `${two(ALL, all((q) => q.pull), cm, 0.95)} / ${two(ALL, all((q) => q.pull), cm)}`);
  ok('+0.55 s: top göğsünde, %95', of(CAUGHT, (f) => frame(f, 0.55).hug, 0.95) < 0.45, two(CAUGHT, (f) => frame(f, 0.55).hug, cm, 0.95)); ok('basan ayak eskisinden çok kaymıyor, %95', of(ALL, all((q) => q.slip), 0.95) < of(ALL, all((q) => q.slip), 0.95, 'was') + 0.1, two(ALL, all((q) => q.slip), (x) => x.toFixed(2) + ' m/s', 0.95));
}

// ------------------------------------------------------------------ 4. the ball is safe
console.log('\n4. Sonra dağıtacak adam arıyor');
{
  const has = (f: Film) => span(f, 0, 2).filter((q) => q.state === 'dive' || q.state === 'hold'), HELD = CAUGHT.filter((x) => has(x.now).length * DT > 1.05), lift = (f: Film) => rise(has(f).at(-1)!.head), mate = (f: Film) => Math.min(...has(f).filter((q) => q.t > 0.8).map((q) => q.mate)), first = (f: Film) => span(f, 0.55, 2).find((q) => rise(q.head) > -18)?.t ?? 9;
  ok('elinden çıkarmadan önce başı yukarıda, ortanca', HELD.length > 60 && of(HELD, lift) > -15 && of(HELD, lift, 0.1) > -25, `${deg(of(HELD, lift, 0.5, 'was'))} -> ${deg(of(HELD, lift))} (${HELD.length})`); ok('önce topa, sonra sahaya: başı kalkıyor', of(HELD, first, 0.1) > 0.65 && of(HELD, first, 0.9) < 1.2, `${of(HELD, first, 0.1).toFixed(2)}..${of(HELD, first, 0.9).toFixed(2)} s`); ok('önündeki bir arkadaşına bakıyor, en yakın açı', of(HELD, mate) < 12 && of(HELD, mate, 0.9) < 30, both(HELD, mate));
}

// ------------------------------------------------------------------ 5. slow motion, tape, cut, simulation
console.log('\n5. Aynı hareket, başka koşul');
{
  const some = ALL.filter((_, i) => i % 5 === 0), T = [-0.1, 0, 0.1, 0.3, 0.8], slow = some.flatMap((x) => { const f = film(x.kind, x.n, { slow: true, tall: 0.95 + (x.n % 11) * 0.01 })!; return T.map((t) => angle(frame(f, t).head, frame(x.now, t).head)); }), cut = CAUGHT.filter((_, i) => i % 5 === 0).map((x) => frame(film(x.kind, x.n, { cut: 0.02 })!, 0.1)).map(off);
  ok('ağır çekimde aynı baş, ortanca / %95', pick(slow) < 3 && pick(slow, 0.95) < 10, `${deg(pick(slow))} / ${deg(pick(slow, 0.95))}`); ok('tekrar bandı canlısıyla aynı', of(ALL, (f) => f.replay, 1) < 0.5, `${of(ALL, (f) => f.replay, 1).toFixed(2)}°`); ok('kamera tam o an ona geçse de başı topta, %90', pick(cut, 0.9) < 60 && cut.every((x) => Number.isFinite(x)), `${deg(pick(cut))} / ${deg(pick(cut, 0.9))}`);
  const same = ALL.filter((x) => { const p = film(x.kind, x.n, { drawn: false })!.path.join(); return p === x.now.path.join() && p === x.was.path.join(); }).length; ok('top, kaleci ve rastgele sayılar çizimle ve çizimsiz aynı', same === ALL.length, `${same}/${ALL.length}`);
}

// ------------------------------------------------------------------ 6. whole matches
console.log('\n6. Tam maçlar: başka kimse değişmiyor');
{
  interface Run { /** a number for every pose */ mark: Int32Array; /** where the bones of the two keepers are */ gk: Float32Array; /** seconds since a keeper has last been after a high ball; -1 = never yet */ since: Float32Array; busy: Uint8Array; n: number; sim: number; seen: Record<string, number> }
  const f32 = new Float32Array(400), bits = new Int32Array(f32.buffer), J = 12, play = (m: number, old: boolean): Run => {
    R = new Rng(40 + m); const s = new Sim({ half: 120, difficulty: 0.76, seed: 300 + m, human: false, style: STYLES[m % STYLES.length] }, [0.8, 0.8]), A = bodies(s, old), CAP = 60 * 420, r: Run = { mark: new Int32Array(CAP * 25), gk: new Float32Array(CAP * 2 * J * 3), since: new Float32Array(CAP * 2).fill(-1), busy: new Uint8Array(CAP * 2), n: 0, sim: 0, seen: {} }, last = [-1, -1], v = new V3(), I = newInput(), names = ['hips', 'chest', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'footL', 'footR', 'neck'];
    s.setPhase('kickoff'); A.sync(true); let clips = Array(22).fill('');
    for (let i = 0; i < CAP && s.phase !== 'full'; i++, r.n++) {
      if (s.phase === 'half') { s.nextHalf(); A.sync(true); } A.prev(); s.step(DT, I); for (const e of s.events) { if (e.e === 'goal') r.seen.gol = (r.seen.gol ?? 0) + 1; if (e.e === 'kick') r.seen[e.kind] = (r.seen[e.kind] ?? 0) + 1; } if (s.phase === 'goal' && s.t > 3) s.afterGoal((1 - s.lastGoal!) as 0 | 1); s.events.length = 0; A.update(DT, 1, CAM, i * DT, 900);
      for (const p of s.ps) { if (p.clip !== clips[p.id] && p.clip.startsWith('gk_')) { const k = p.clip.replace(/_M$/, ''); r.seen[k] = (r.seen[k] ?? 0) + 1; } clips[p.id] = p.clip; } for (const g of [0, 1] as const) { const p = s.gk(g), k = i * 2 + g; if ((p.state === 'dive' && HIGH.test(p.clip)) || (A.high[g] && (p.state === 'hold' || p.state === 'dive'))) last[g] = i; r.since[k] = last[g] < 0 ? -1 : (i - last[g]) * DT; r.busy[k] = p.state === 'move' || p.state === 'dive' ? 0 : 1; names.forEach((n, j) => { A.joint(A.a[p.id], A.a[p.id].view.rig.idx[n], v); v.toArray(r.gk, (k * J + j) * 3); }); }
      for (let q = 0; q < 25; q++) { const G = A.a[q].view.rig; let o = 0; for (const w of G.wp) { f32[o++] = w.x; f32[o++] = w.y; f32[o++] = w.z; } for (const w of G.wq) { f32[o++] = w.x; f32[o++] = w.y; f32[o++] = w.z; f32[o++] = w.w; } let h = 17; for (let e = 0; e < o; e++) h = Math.imul(h ^ bits[e], 16777619) + e | 0; r.mark[i * 25 + q] = h; } r.sim = Math.imul(r.sim ^ (Math.fround(s.ball.x * 1e4) | 0) ^ s.rng.s, 16777619) | 0;
    } return r;
  };
  let men = 0, other = 0, own = 0, ownBad = 0, sims = 0, gone = 0; const after: number[] = [], seenAll: Record<string, number> = {}, M = 8;
  for (let m = 0; m < M; m++) {
    const a = play(m, true), b = play(m, false); if (a.sim === b.sim && a.n === b.n) sims++; for (const [k, n] of Object.entries(b.seen)) seenAll[k] = (seenAll[k] ?? 0) + n;
    for (let i = 0; i < b.n; i++) for (let q = 0; q < 25; q++) { const g = q === 0 ? 0 : q === 11 ? 1 : -1, same = a.mark[i * 25 + q] === b.mark[i * 25 + q]; if (g < 0) { men++; if (!same) other++; continue; } const k = i * 2 + g, t = b.since[k]; if (t < 0) { own++; if (!same) ownBad++; } else if (t > 1.5 && !b.busy[k]) { gone++; let d = 0; for (let j = 0; j < J * 3; j += 3) { const o = k * J * 3 + j; d = Math.max(d, hyp(a.gk[o] - b.gk[o], a.gk[o + 1] - b.gk[o + 1], a.gk[o + 2] - b.gk[o + 2])); } after.push(d); } }
  }
  const n = (k: string) => seenAll[k] ?? 0; console.log('       ' + Object.entries(seenAll).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(', ')); ok('maçlar adım adım aynı', sims === M, `${sims}/${M}`); ok('saha oyuncuları ve hakemler bire bir aynı', other === 0 && men > 5e5 && n('header') > 10 && n('shot') > 10, `${men - other}/${men} poz`); ok('kaleciler ilk yüksek topa kadar bire bir aynı', ownBad === 0 && own > 5e3, `${own - ownBad}/${own} poz`);
  ok('yüksek toptan 1.5 s sonra eski duruşunda, %99 / en kötü', gone > 1000 && pick(after, 0.99) < 0.02 && most(after) < 0.05, `${(pick(after, 0.99) * 1000).toFixed(1)} / ${(most(after) * 1000).toFixed(1)} mm (${gone} poz)`);
}

// art/cache/tracking: the example before and after, from every side; high balls from the left, the right and in front; fisted ones
{
  const T = [-0.3, -0.15, -0.05, 0, 0.07, 0.15, 0.25, 0.4, 0.6, 0.8, 1.2], { was, now } = EX[0], side = (a: Pair[]) => [...a].sort((x, y) => y.now.from - x.now.from), worst = [...CAUGHT].sort((x, y) => off(frame(y.now, 0)) - off(frame(x.now, 0))); sheet('once-simdi', [[was, VIEWS[0]], [now, VIEWS[0]], [was, VIEWS[2]], [now, VIEWS[2]]], T); sheet('her-yonden', VIEWS.map((v) => [now, v]), T);
  sheet('yumruk', FIST.length ? [[side(FIST)[0].was, VIEWS[2]], [side(FIST)[0].now, VIEWS[2]], [side(FIST)[0].now, VIEWS[1]], [side(FIST).at(-1)!.now, VIEWS[2]], [side(FIST).at(-1)!.now, VIEWS[0]]] : [], T); sheet('yakalama', [[side(CAUGHT)[0].now, VIEWS[1]], [side(CAUGHT)[0].now, VIEWS[2]], [side(CAUGHT).at(-1)!.now, VIEWS[2]], [worst[0].now, VIEWS[1]], [worst[0].now, VIEWS[2]]], T); console.log(`\nart/cache/tracking: en yandan ${side(CAUGHT)[0].now.label}, en kötü ${worst[0].now.label}`);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
