// node tools/miss.ts - a keeper who does not get there: what the picture makes of the shot that beats him, from the strike until half a second after it is in
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { crc32, deflateSync } from 'node:zlib';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Save } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };
const pick = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, cm = (x: number) => (x * 100).toFixed(0) + ' cm', deg = (x: number) => x.toFixed(0) + '°', clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

// the real Actors with real bones; only skin and canvas are left out
const file = (n: string) => new URL(`../public/assets/${n}`, import.meta.url), PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(file(n + '.json'), 'utf8'))]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

type P = [number, number, number];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: P) => hyp(...a), angle = (a: P, b: P) => Math.acos(clamp(dot(a, b) / (len(a) * len(b) || 1), -1, 1)) * DEG;
/** one picture of him */
interface Shot { /** seconds after the ball has gone over the line */ t: number; ball: P; J: Record<string, P>; /** where head, chest and hips look */ eyes: P; chest: P; hip: P; up: P; low: number; slip: number; state: string; clip: string; wp: number[]; wq: number[]; root: [number, number, number, number, number] }
interface Film { label: string; end: 'gol' | 'kurtardı' | 'dışarı'; shots: Shot[]; save: Save | null; /** index of the picture in which the ball is level with him, and in which it is in */ pass: number; goal: number; path: number[] }
interface Case { n: number; dist: number; z0: number; y: number; z: number; v: number; off?: number; hot?: boolean; react?: number; tall?: number; t?: 0 | 1; run?: number }

const JOINTS = ['hips', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR'];
/** `old` = without what src/game/beaten.ts does, `slow` = three pictures for every step, like the slow motion of a goal */
interface Opts { drawn?: boolean; old?: boolean; slow?: boolean }
const NONE = { turn: 0, read: () => false, step: () => 0, clear() {} }, AFTER = 1.1;
/** nobody on the pitch but a keeper and the man who shoots; filmed until a second after the goal or the save */
function film(c: Case, { drawn = true, old = false, slow = false }: Opts = {}): Film {
  R = new Rng(500 + c.n); const D = new Rng(900 + c.n), wait = D.range(0.1, 1), react = D.range(0.1, 0.19) /* the picture draws its own lots */, t = c.t ?? ((c.n & 1) as 0 | 1), s = new Sim({ half: 600, difficulty: 0.76, seed: 4000 + c.n, human: false }, [0.8, 0.8]), g = s.gk(t), by = s.mates(1 - t)[9], d = s.dir[t], b = s.ball, I = newInput();
  for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1; s.wet = (c.n >> 1) & 1;
  const L = hyp(c.dist, c.z0), o = Math.min(3.4, 0.9 + L * 0.1), A = drawn ? new Actors(s, TEAM, TEAM) : null, a = A?.a[g.id];
  Object.assign(g, { x: d * ((c.dist / L) * o - F.HX), z: (c.z0 / L) * o + (c.off ?? 0), face: Math.atan2(d * (c.dist - (c.dist / L) * o), c.z0 * (1 - o / L)), react: c.react ?? react, vz: c.run ?? 0 });
  Object.assign(by, { x: d * (c.dist + 0.5 - F.HX), z: c.z0, cool: 2 }); s.putBall(d * (c.dist - F.HX), c.z0); b.last = by; b.lastTeam = by.team;
  const f: Film = { label: `${c.n}: ${c.dist.toFixed(0)} m, açı ${c.z0.toFixed(0)}, ${c.y.toFixed(1)} m yüksek, ${c.z.toFixed(1)} yana, ${c.v.toFixed(0)} m/s`, end: 'dışarı', shots: [], save: null, pass: -1, goal: -1, path: [] };
  if (a) { a.view.root.scale.multiplyScalar(c.tall ?? 1); if (old) A!.lost = [NONE, NONE]; A!.sync(true); for (let i = 0; i < 45; i++) { s.now -= DT; A!.prev(); A!.update(DT, 1, CAM, i * DT, 900); s.now += DT; } }      // he stands ready
  (s as any).launch(-d * F.HX, c.y, c.z, hyp(c.dist, c.z - c.z0) / c.v); s.sinceKick = 0; b.shot = { by, t: 0, on: false, fine: false, dist: c.dist, pen: false }; s.lastShot = { by, t: s.now }; if (c.hot) b.hot = 1;
  let sad = -1, done = 0; const SAD = ['handshead', 'handship', 'despair'][c.n % 3], v = new V3(), q = new THREE.Quaternion(); let was: Shot | null = null, wasLock = [false, false];
  for (let i = 0; i < 400; i++) {
    A?.prev(); const x0 = (b.x - g.x) * d;
    if (f.goal >= 0) { sad += DT; if (g.state === 'emote' || g.state === 'move') { if (g.state === 'move') { const { vx, vz } = g; s.resetTo(g); g.state = 'emote'; g.vx = vx; g.vz = vz; } g.wx = g.wz = 0; if (sad > wait && !g.clip) { g.clip = SAD; g.t = 0; } } }      // what Party makes of him
    s.step(DT, I); if (g.save && !f.save) f.save = g.save; for (const e of s.events) { if (e.e === 'goal') { f.goal = f.shots.length; f.end = 'gol'; sad = 0; } if (e.e === 'save') { f.end = 'kurtardı'; done ||= i; } if (e.e === 'phase' && e.p === 'dead') done ||= i; } s.events.length = 0;
    if (f.pass < 0 && x0 > 0 && (b.x - g.x) * d <= 0) f.pass = f.shots.length; f.path.push(b.x, b.y, b.z, g.x, g.z, g.face, s.rng.s); if (!A || !a) { f.shots.push({ t: 0 } as Shot); } else {
      const n = slow && f.goal >= 0 ? 3 : 1; for (let j = 1; j <= n; j++) A.update(DT / n, j / n, CAM, (i - 1 + j / n) * DT, 900); const at = (n: string, x = 0, y = 0, z = 0): P => { A.joint(a, a.view.rig.idx[n], v, x, y, z); return [v.x, v.y, v.z]; }, r = a.view.root, G = a.view.rig, way = (n: string, x: number, y: number, z: number): P => { v.set(x, y, z).applyQuaternion(q.copy(G.wq[G.idx[n]])); const c = Math.cos(r.rotation.y), s = Math.sin(r.rotation.y); return [v.x * c + v.z * s, v.y, v.z * c - v.x * s]; };
      const J = Object.fromEntries(JOINTS.map((n) => [n, at(n)])); let slip = 0; if (was) for (const k of [0, 1]) if (a.ft[k].lock && wasLock[k] && Math.abs(a.ft[k].pit) < 0.05) { const n = k ? 'footR' : 'footL'; slip = Math.max(slip, hyp(J[n][0] - was.J[n][0], J[n][2] - was.J[n][2]) / DT); } wasLock = a.ft.map((k: any) => k.lock);
      was = { t: 0, ball: [A.ball.x, A.ball.y, A.ball.z], J, eyes: way('head', 0, 0, 1), chest: way('chest', 0, 0, 1), hip: way('hips', 0, 0, 1), up: way('chest', 0, 1, 0), low: G.lowest(7) * r.scale.y, slip, state: g.state, clip: a.clip || '-', wp: G.wp.flatMap((p: THREE.Vector3) => p.toArray()), wq: G.wq.flatMap((p: THREE.Quaternion) => p.toArray()), root: [r.position.x, r.position.z, r.rotation.y, r.scale.x, r.scale.y] }; f.shots.push(was);
    }
    if (f.goal >= 0 ? sad >= AFTER : done && (i - done) * DT >= AFTER) break;
  }
  f.shots.forEach((x, i) => (x.t = f.goal < 0 ? 0 : (i - f.goal) * DT)); return f;
}

// ------------------------------------------------------------------ the picture: his real skin, drawn without a browser
class Sheet {
  rgb: Uint8Array; z: Float32Array; w: number; h: number; private mesh: { p: Float32Array; si: Uint8Array; sw: Uint8Array; rg: Uint8Array; ix: Uint32Array };
  constructor(w: number, h: number) {
    this.w = w; this.h = h; this.rgb = new Uint8Array(w * h * 3).fill(30); this.z = new Float32Array(w * h).fill(1e9); const m = PACK.keeper, d = readFileSync(file('keeper.bin')), buf = d.buffer.slice(d.byteOffset, d.byteOffset + d.length), g = (k: string, T: any) => { const a = m['lod1.' + k]; return new T(buf, a.o, a.n * a.c); };
    this.mesh = { p: g('position', Float32Array), si: g('skinIndex', Uint8Array), sw: g('skinWeight', Uint8Array), rg: g('region', Uint8Array), ix: g('index', Uint32Array) };
  }
  /** one tile: him, the ball, the goal and its lines, from `eye` towards `look` */
  tile(X: number, Y: number, w: number, h: number, eye: P, look: P, fov: number, q: Shot, end: number) {
    const f = sub(look, eye), l = len(f), fw: P = [f[0] / l, f[1] / l, f[2] / l], rl = hyp(fw[0], fw[2]), rt: P = [-fw[2] / rl, 0, fw[0] / rl], up: P = [rt[1] * fw[2] - rt[2] * fw[1], rt[2] * fw[0] - rt[0] * fw[2], rt[0] * fw[1] - rt[1] * fw[0]], k = h / 2 / Math.tan(fov / 2 / DEG);
    const at = (p: P): P => { const e = sub(p, eye), D = dot(e, fw); return [X + w / 2 + (dot(e, rt) / D) * k, Y + h / 2 - (dot(e, up) / D) * k, D]; }, put = (x: number, y: number, D: number, c: number[], s = 1) => { if (x < X || y < Y || x >= X + w - 2 || y >= Y + h - 2 || D < 0.1) return; const i = (y | 0) * this.w + (x | 0); if (D >= this.z[i]) return; this.z[i] = D; for (let n = 0; n < 3; n++) this.rgb[i * 3 + n] = clamp(c[n] * s, 0, 255); };
    for (let y = Y; y < Y + h - 2; y++) for (let x = X; x < X + w - 2; x++) { const a = (x - X - w / 2) / k, b = (Y + h / 2 - y) / k, dy = fw[1] + up[1] * b, i = y * this.w + x, D = dy < 0 ? -eye[1] / dy : 1e8, gx = eye[0] + (fw[0] + rt[0] * a + up[0] * b) * D, gz = eye[2] + (fw[2] + rt[2] * a + up[2] * b) * D, line = dy < 0 && Math.abs(gx * end - F.HX) < 0.06, c = dy < 0 ? (line ? [225, 235, 225] : (Math.floor(gx) + Math.floor(gz)) & 1 ? [52, 104, 48] : [58, 114, 52]) : [70, 78, 96]; this.rgb.set(c, i * 3); this.z[i] = dy < 0 ? D * 1.002 : 1e8; }
    const rod = (a: P, b: P, r: number, c: number[]) => { const n = 260; for (let i = 0; i <= n; i++) { const u = i / n, [x, y, D] = at([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]), e = Math.max(0.6, (r / D) * k); if (D < 0.2) continue; for (let i = -e; i <= e; i++) for (let j = -e; j <= e; j++) if (i * i + j * j <= e * e) put(x + i, y + j, D - 0.02, c, 1 - 0.35 * Math.abs(i / e)); } };
    const gx = end * F.HX, bx = end * (F.HX + F.GD); for (const z of [-F.GW, F.GW]) { rod([gx, 0, z], [gx, F.GH, z], F.POST, [235, 235, 235]); rod([gx, F.GH, z], [bx, 0, z], 0.02, [150, 150, 150]); } rod([gx, F.GH, -F.GW], [gx, F.GH, F.GW], F.POST, [235, 235, 235]); rod([bx, 0, -F.GW], [bx, 0, F.GW], 0.02, [150, 150, 150]);
    { const [x, y, D] = at(q.ball), e = (F.BALL / D) * k; for (let i = -e; i <= e; i++) for (let j = -e; j <= e; j++) if (i * i + j * j <= e * e) put(x + i, y + j, D, [255, 210, 40], 1 - 0.4 * ((i + j) / e / 2 + 0.3)); }
    const M = this.mesh, n = M.p.length / 3, O = new Float32Array(n * 3), S = new Float32Array(n * 3), B = PACK.keeper.bones as { j: P }[], c = Math.cos(q.root[2]), s = Math.sin(q.root[2]), v = new V3(), o = new V3(), Q = B.map((_, i) => new THREE.Quaternion(...(q.wq.slice(i * 4, i * 4 + 4) as [number, number, number, number])));
    for (let i = 0; i < n; i++) { o.set(0, 0, 0); for (let j = 0; j < 4; j++) { const u = M.sw[i * 4 + j] / 255; if (!u) continue; const b = M.si[i * 4 + j], J = B[b].j; v.set(M.p[i * 3] - J[0], M.p[i * 3 + 1] - J[1], M.p[i * 3 + 2] - J[2]).applyQuaternion(Q[b]); o.x += u * (v.x + q.wp[b * 3]); o.y += u * (v.y + q.wp[b * 3 + 1]); o.z += u * (v.z + q.wp[b * 3 + 2]); } o.x *= q.root[3]; o.y *= q.root[4]; o.z *= q.root[3]; const w: P = [q.root[0] + o.x * c + o.z * s, o.y, q.root[1] - o.x * s + o.z * c]; O.set(w, i * 3); S.set(at(w), i * 3); }
    const COL = [[196, 150, 120], [40, 190, 90], [28, 34, 40], [40, 170, 80], [225, 225, 230], [250, 250, 250], [245, 245, 245], [250, 250, 250]], g = (i: number): P => [O[i * 3], O[i * 3 + 1], O[i * 3 + 2]];
    for (let i = 0; i < M.ix.length; i += 3) {
      const [a, b, d] = [M.ix[i], M.ix[i + 1], M.ix[i + 2]], u = sub(g(b), g(a)), e = sub(g(d), g(a)), N: P = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]], m = len(N) || 1, lit = 0.42 + 0.5 * Math.max(0, (N[0] * -0.4 * end + N[1] * 0.75 + N[2] * 0.5) / m) + 0.22 * Math.abs(dot(N, fw)) / m, col = COL[M.rg[d * 4]] ?? COL[0];
      const [x0, y0, z0, x1, y1, z1, x2, y2, z2] = [S[a * 3], S[a * 3 + 1], S[a * 3 + 2], S[b * 3], S[b * 3 + 1], S[b * 3 + 2], S[d * 3], S[d * 3 + 1], S[d * 3 + 2]], A = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(A) < 1e-6) continue;
      for (let y = Math.max(Y, Math.ceil(Math.min(y0, y1, y2))); y <= Math.min(Y + h, Math.max(y0, y1, y2)); y++) for (let x = Math.max(X, Math.ceil(Math.min(x0, x1, x2))); x <= Math.min(X + w, Math.max(x0, x1, x2)); x++) { const p = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / A, r = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / A, t = 1 - p - r; if (p >= -1e-4 && r >= -1e-4 && t >= -1e-4) put(x, y, p * z0 + r * z1 + t * z2, col, lit); }
    }
  }
  save(name: string) {
    const raw = Buffer.alloc((this.w * 3 + 1) * this.h); for (let y = 0; y < this.h; y++) raw.set(this.rgb.subarray(y * this.w * 3, (y + 1) * this.w * 3), y * (this.w * 3 + 1) + 1); const part = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b) >>> 0, b.length + 4); return o; }, H = Buffer.alloc(13); H.writeUInt32BE(this.w, 0); H.writeUInt32BE(this.h, 4); H.set([8, 2, 0, 0, 0], 8);
    const dir = new URL('../art/cache/miss/', import.meta.url); mkdirSync(dir, { recursive: true }); writeFileSync(new URL(name + '.png', dir), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', H), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]));
  }
}
/** a row per film, a column per moment: the lens of the goal ("net" in director.ts), or one that stays with him */
function sheet(name: string, films: Film[], times: number[], near = true, w = 200, h = 230) {
  const S = new Sheet(times.length * w, films.length * h); films.forEach((f, j) => times.forEach((t, i) => {
    const q = f.shots[clamp(f.goal + Math.round(t * 60), 0, f.shots.length - 1)], B = f.shots[f.goal].ball, s = Math.sign(B[0]), u = clamp(t / 0.5, 0, 1), side = B[2] > 0 ? -1 : 1; let eye: P = [s * (F.HX - 7.5 + 1.7 * u), 2.7 - 1.1 * u, B[2] + side * (6.5 - 1.3 * u)], look: P = [s * (F.HX + 0.7), 0.9 + q.ball[1] * 0.35, q.ball[2] * 0.8], fov = 44;
    if (near) { const c = q.J.hips; const e = sub(eye, [c[0], 0.9, c[2]]), l = hyp(e[0], e[2]); eye = [c[0] + (e[0] / l) * 4.6, 1.5, c[2] + (e[2] / l) * 4.6]; look = [c[0], 0.95, c[2]]; fov = 30; } S.tile(i * w, j * h, w, h, eye, look, fov, q, s);
  })); S.save(name);
}

// ------------------------------------------------------------------ what a man looks like
/** both arms straight out at the height of the shoulders: 0 no .. 1 a cross */
function cross(q: Shot) { let m = 1; for (const s of ['L', 'R']) { const up = sub(q.J['fore' + s], q.J['arm' + s]), low = sub(q.J['hand' + s], q.J['fore' + s]), lift = angle(up, [-q.up[0], -q.up[1], -q.up[2]]), side = 1 - Math.abs(dot(up, q.chest)) / len(up), bend = angle(up, low); m = Math.min(m, clamp((40 - Math.abs(lift - 85)) / 25, 0, 1) * clamp((55 - bend) / 30, 0, 1) * clamp((side - 0.1) / 0.3, 0, 1)); } return m; }
/** how fast the fastest of his joints moves, seen from his own middle, m/s */
const pace = (f: Film, i: number, names = JOINTS) => Math.max(...names.map((n) => len(sub(sub(f.shots[i].J[n], f.shots[i].J.hips), sub(f.shots[i - 1].J[n], f.shots[i - 1].J.hips))) / DT));
const gaze = (q: Shot) => { const h = q.J.head; return angle(q.eyes, sub(q.ball, [h[0], h[1] + 0.12, h[2]])); };

// ------------------------------------------------------------------ 1. the two goals of the real match
/** how the ball left and where it went in is known, how the keeper stood is not: the first place near his own at which he is beaten standing */
const REAL: Case[] = [{ n: 1, t: 0, dist: 9, z0: 7, y: 0.9, z: -2, v: 24 }, { n: 2, t: 1, dist: 9, z0: -16, y: 1.0, z: 3, v: 27, hot: true }];
const real = REAL.map((c) => { const D = new Rng(3 + c.n); for (let i = 0; i < 400; i++) { const q = { ...c, n: c.n + i * 2, off: D.range(-1, 1), react: D.range(0.1, 0.24), y: c.y + D.range(-0.5, 0.6), v: c.v + D.range(-4, 4) }, f = film(q); if (f.end === 'gol' && f.save?.out === 'miss' && (f.save.kind === 'block' || f.save.kind === 'leg')) return { c: q, f, o: film(q, { old: true }) }; } return null; });
const lab: Film[] = []; const many: Case[] = []; { const D = new Rng(11); for (let n = 10; n < 700; n++) many.push({ n, dist: D.range(5, 22), z0: D.range(-14, 14), y: D.next() < 0.45 ? D.range(0.13, 0.7) : D.range(0.7, 2.45), z: D.range(-3.8, 3.8), v: D.range(18, 33), hot: D.next() < 0.3, off: D.range(-0.5, 0.5), tall: D.range(0.92, 1.08) }); }
const before: Film[] = [], cases: Case[] = [], saved: Case[] = []; for (const c of many) { const f = film(c); if (f.end === 'gol') { lab.push(f); cases.push(c); before.push(film(c, { old: true })); } else if (f.end === 'kurtardı') saved.push(c); }
const at = (f: Film, t: number) => f.shots[clamp(f.goal + Math.round(t * 60), 1, f.shots.length - 1)], share = (a: Film[], g: (f: Film) => boolean) => a.filter(g).length / Math.max(1, a.length) * 100;
const flat = (a: P): P => [a[0], 0, a[2]], mid = (a: P, b: P, u = 0.5): P => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
/** distance of a point to a bone */
const off = (p: P, a: P, b: P) => { const d = sub(b, a), u = clamp(dot(sub(p, a), d) / (dot(d, d) || 1), 0, 1); return len(sub(p, mid(a, b, u))); };
/** air between the ball and him on its way past, looked at eight times a step; negative = through him */
const BONES: [string, string, number][] = [['hips', 'chest', 0.13], ['chest', 'neck', 0.12], ['neck', 'head', 0.07], ...['L', 'R'].flatMap((s) => [['thigh' + s, 'shin' + s, 0.075], ['shin' + s, 'foot' + s, 0.05], ['foot' + s, 'toe' + s, 0.04], ['arm' + s, 'fore' + s, 0.045], ['fore' + s, 'hand' + s, 0.04]] as [string, string, number][])];
function air(f: Film, names: RegExp) { let m = 9; for (let i = Math.max(1, f.pass - 4); i < Math.min(f.shots.length, f.pass + 5); i++) for (let j = 1; j <= 8; j++) { const A = f.shots[i - 1], B = f.shots[i], u = j / 8, b = mid(A.ball, B.ball, u); for (const [p, q, r] of BONES) if (names.test(p)) m = Math.min(m, off(b, mid(A.J[p], B.J[p], u), mid(A.J[q], B.J[q], u)) - r - F.BALL); } return m; }
/** the longest time in which no joint gets further than 4 cm, seconds, while it goes past him and until half a second after it is in */
function frozen(f: Film) { let m = 0; const a = Math.max(1, f.pass - 3), e = Math.min(f.shots.length - 1, f.goal + 30); for (let i = a; i < e; i++) { let j = i; while (j < e && JOINTS.every((n) => len(sub(f.shots[j + 1].J[n], f.shots[i].J[n])) < 0.04)) j++; m = Math.max(m, j - i); } return m * DT; }
const step = (f: Film) => Math.max(...['footL', 'footR'].map((n) => len(flat(sub(at(f, 0.6).J[n], at(f, -0.05).J[n]))))), turned = (f: Film, t: number) => angle(flat(at(f, t).hip), flat(f.shots[Math.max(1, f.pass - 6)].hip));
const bent = (q: Shot, a: string, b: string, c: string) => angle(sub(q.J[b], q.J[a]), sub(q.J[c], q.J[b])), top = (f: Film, g: (i: number) => number, a = -0.15, b = 1) => { let m = 0; for (let i = Math.max(2, f.goal + Math.round(a * 60)); i < Math.min(f.shots.length, f.goal + b * 60); i++) m = Math.max(m, g(i)); return m; };
{
  console.log('1. Gerçek maçtaki iki gol'); const long = (f: Film) => { let m = 0, n = 0; for (let i = Math.max(0, f.pass - 6); i < Math.min(f.shots.length, f.goal + 40); i++) { n = cross(f.shots[i]) > 0.3 ? n + 1 : 0; m = Math.max(m, n); } return m * DT; }, s = (x: number) => x.toFixed(2) + ' s', of = (a: Film[], g: (f: Film) => number, u = 0.5) => pick(a.map(g), u);
  for (const [i, r] of real.entries()) { ok(`${i ? 'x=41, z=-16' : 'x=-41, z=7'}: yetişemediği top yeniden kuruldu`, !!r, r?.f.label); if (!r) continue; ok('  eski hâli: kollar iki yanda asılı', long(r.o) > 0.15, s(long(r.o))); ok('  yeni hâli: öyle durmuyor', long(r.f) < 0.05, s(long(r.f))); ok('  +0.3 s: gözü topta', gaze(at(r.f, 0.3)) < 45, `${deg(gaze(at(r.o, 0.3)))} -> ${deg(gaze(at(r.f, 0.3)))}`); }

  const on = lab.map((f) => f.shots.some((q) => q.clip.startsWith('gk_late'))), legs = lab.filter((_, i) => on[i]), was = before.filter((_, i) => on[i]), air0 = lab.filter((_, i) => !on[i]), air1 = before.filter((_, i) => !on[i]), late = was.filter((f) => f.save!.kind === 'block' || f.save!.kind === 'leg');
  console.log(`\n2. ${many.length} şut, iki kale, boy 0.92-1.08: ${lab.length} gol, ${legs.length} tanesinde ayakta kalıyor`);
  ok('eski hâlinde ölçü hatayı görüyor (blok ve ayak)', share(late, (f) => long(f) > 0.12) > 90, share(late, (f) => long(f) > 0.12).toFixed(0) + '%'); ok('haç gibi duran kimse yok, en uzunu', of(lab, long, 1) <= 0.051, `${s(of(before, long, 1))} -> ${s(of(lab, long, 1))}`);
  ok('heykel değil: en uzun hareketsiz an, ortanca / en kötü', of(legs, frozen) < 0.05 && of(legs, frozen, 1) <= 0.1, `${s(of(was, frozen))} / ${s(of(was, frozen, 1))} -> ${s(of(legs, frozen))} / ${s(of(legs, frozen, 1))}`);
  for (const [t, m, w] of [[0.1, 75, 110], [0.3, 35, 60], [0.5, 35, 70]]) ok(`ayakta, +${t} s: baş topa ne kadar uzak, ortanca / en kötü`, of(legs, (f) => gaze(at(f, t))) < m && of(legs, (f) => gaze(at(f, t)), 1) < w, `${deg(of(was, (f) => gaze(at(f, t))))} -> ${deg(of(legs, (f) => gaze(at(f, t))))} / ${deg(of(legs, (f) => gaze(at(f, t)), 1))}`);
  ok('+0.5 s: kalçası topun ardından dönmüş, en azı', of(legs, (f) => turned(f, 0.5), 0) > 75, `${deg(of(was, (f) => turned(f, 0.5)))} -> ${deg(of(legs, (f) => turned(f, 0.5), 0))}`); ok('golden sonra adım atıyor, en kısası', of(legs, step, 0) > 0.2, `${cm(of(was, step, 0))} -> ${cm(of(legs, step, 0))}`);
  ok('+0.45 s: elleri düşmüş, en yükseği', of(legs, (f) => Math.max(at(f, 0.45).J.handL[1], at(f, 0.45).J.handR[1]), 1) < 1.3, cm(of(legs, (f) => Math.max(at(f, 0.45).J.handL[1], at(f, 0.45).J.handR[1]), 1)));
  ok('uçarken ve yerde: +0.3 s baş topa ne kadar uzak, ortanca', of(air0, (f) => gaze(at(f, 0.3))) < 100, `${deg(of(air1, (f) => gaze(at(f, 0.3))))} -> ${deg(of(air0, (f) => gaze(at(f, 0.3))))}`);

  console.log('\n3. Vücut, zemin ve top'); const elbow = (f: Film) => top(f, (i) => Math.max(bent(f.shots[i], 'armL', 'foreL', 'handL'), bent(f.shots[i], 'armR', 'foreR', 'handR'))), knee = (f: Film) => top(f, (i) => Math.max(bent(f.shots[i], 'thighL', 'shinL', 'footL'), bent(f.shots[i], 'thighR', 'shinR', 'footR'))), neck = (f: Film) => top(f, (i) => angle(f.shots[i].eyes, f.shots[i].chest)), quick = (f: Film) => top(f, (i) => pace(f, i)), slip = (f: Film) => top(f, (i) => f.shots[i].slip), deep = (f: Film) => top(f, (i) => -f.shots[i].low), hover = (f: Film) => top(f, (i) => f.shots[i].low);
  ok('dirsek, diz ve boyun insan sınırında', of(lab, elbow, 1) < 166 && of(lab, knee, 1) < 166 && of(lab, neck, 1) < 80, `${deg(of(lab, elbow, 1))}, ${deg(of(lab, knee, 1))}, ${deg(of(lab, neck, 1))}`);
  ok('hiçbir eklem sıçramıyor, ayakta en hızlısı / uçarken %99', of(legs, quick, 1) < 22 && of(air0, quick, 0.99) < 24, `${of(was, quick, 1).toFixed(1)} -> ${of(legs, quick, 1).toFixed(1)} / ${of(air1, quick, 0.99).toFixed(1)} -> ${of(air0, quick, 0.99).toFixed(1)} m/s`);
  ok('basan ayak kaymıyor, %90 / 0.5 m/s üstü', of(legs, slip, 0.9) < 0.25 && share(legs, (f) => slip(f) > 0.5) < 2, `${of(legs, slip, 0.9).toFixed(2)} m/s / ${share(legs, (f) => slip(f) > 0.5).toFixed(1)}%`);
  ok('ayakta: çimin altında ya da havada değil', of(legs, deep, 1) < 0.1 && of(legs, hover, 1) < 0.08, `${cm(of(legs, deep, 1))}, ${cm(of(legs, hover, 1))}`); ok('uçan kaleci çime gömülmüyor, %90 / en kötü', of(air0, deep, 0.9) < 0.04 && of(air0, deep, 1) < of(air1, deep, 1) * 0.6, `${cm(of(air1, deep, 0.9))} / ${cm(of(air1, deep, 1))} -> ${cm(of(air0, deep, 0.9))} / ${cm(of(air0, deep, 1))}`);
  { const G = /arm|fore/, B = /hips|chest|neck|thigh|shin|foot/, h = (a: Film[]) => share(a, (f) => air(f, G) < -0.02), b = (a: Film[]) => share(a, (f) => air(f, B) < -0.02); ok('top eldivenin yanından geçiyor, değmiyor', h(legs) < 4, `içinden geçen ${h(legs).toFixed(0)}%, ortanca açıklık ${cm(of(legs, (f) => air(f, G)))}${legs.filter((f) => air(f, G) < -0.02).map((f) => `\n         ${cm(air(f, G))}, ${f.shots.find((q) => q.clip.startsWith('gk_late'))!.clip}, ${f.label}`).join('')}`); ok('gövde ve bacaktan geçen top eskisinden az', b(legs) < b(was), `${b(was).toFixed(0)}% -> ${b(legs).toFixed(0)}%`); }

  console.log('\n4. Aynı hareket, başka koşul'); const TRUNK = JOINTS.slice(0, 10), gap = (a: Shot, b: Shot, flip = false, names = JOINTS) => Math.max(...names.map((n) => { const m = flip ? n.replace(/[LR]$/, (c) => (c === 'L' ? 'R' : 'L')) : n, p = a.J[n], q = b.J[m]; return hyp(p[0] - q[0], p[1] - q[1], p[2] - (flip ? -q[2] : q[2])); }));
  const pairs = cases.filter((_, i) => on[i]).map((c, i) => [legs[i], film({ ...c, z0: -c.z0, z: -c.z, off: -(c.off ?? 0) })]).filter(([a, b]) => b.end === 'gol' && b.save?.kind === a.save?.kind && b.goal === a.goal), side = [0, 0.1, 0.3].map((t) => pick(pairs.map(([a, b]) => gap(at(a, t), at(b, t), true, TRUNK)))); ok('gövde, baş ve kollar sağda ve solda ayna, 0 / 0.1 / 0.3 s' /* which foot stands in front is his own habit on both sides */, pairs.length > 20 && Math.max(...side) < 0.15, `${side.map(cm).join(', ')} (${pairs.length} çift)`);
  const slow = cases.filter((_, i) => on[i]).map((c, i) => gap(at(legs[i], 0.3), at(film(c, { slow: true }), 0.3))); ok('ağır çekimde aynı poz, ortanca / %90', pick(slow) < 0.05 && pick(slow, 0.9) < 0.12, `${cm(pick(slow))} / ${cm(pick(slow, 0.9))}`);

  console.log('\n5. Oyuna dokunmuyor'); let same = 0, poses = 0, frames = 0; for (const [i, c] of cases.entries()) if (film(c, { drawn: false }).path.join() === lab[i].path.join()) same++; ok('top, kaleci ve rastgele sayılar çizimle ve çizimsiz aynı', same === cases.length, `${same}/${cases.length} gol`);
  for (const c of saved) { const a = film(c), b = film(c, { old: true }); frames += a.shots.length; if (a.path.join() === b.path.join() && a.shots.every((q, i) => q.wq.every((x, j) => x === b.shots[i].wq[j]) && q.wp.every((x, j) => x === b.shots[i].wp[j]))) poses++; } ok('kurtarışların bütün pozları eskisiyle bire bir aynı', saved.length > 100 && poses === saved.length, `${poses}/${saved.length} kurtarış, ${frames} kare`);
}
{
  // the people of highlight.ts tell him what to do after a goal. Node only loads that file with --experimental-transform-types
  console.log('\n6. Gerçek maçlar, gol töreniyle'); const H = await import('../src/game/highlight.ts').catch(() => null); if (!H) console.log('  --   atlandı: node --experimental-transform-types tools/miss.ts'); else {
    let goals = 0, stood = 0, held = 0, spin = 0, off = 0, casts = 0, back = 0; const looks: number[] = [], v = new V3(), q = new THREE.Quaternion();
    for (let m = 0; m < 14; m++) {
      R = new Rng(70 + m); const s = new Sim({ half: 110, difficulty: 0.7, seed: 900 + m, human: false }, [0.8, 0.8]), A: any = new Actors(s, TEAM, TEAM), I = newInput(), b = s.ball; let party: any = null, gk: any = null, e: any = null, t = 0, drawn = false, cross0 = 0, yaw = 0, cast = false; s.setPhase('kickoff');
      for (let i = 0; i < 60 * 420 && s.phase !== 'full'; i++) {
        if (s.phase === 'half') { s.nextHalf(); drawn = false; } const near = !!party || Math.abs(b.x) > 22; if (near && !drawn) A.sync(true); drawn = near; if (near) A.prev(); if (party) { t += DT; party.step(DT); if (!cast && t > 4.2) { cast = true; const p = s.gk((1 - e.team) as 0 | 1); s.resetTo(p); p.state = 'emote'; p.clip = 'handship'; p.t = 0.15; p.face = Math.atan2(-Math.sign(p.x), 0.3); party.leave(p); } }
        s.step(DT, I); for (const x of s.events) if (x.e === 'goal') { e = x; party = new H.Party(s, x.by.idx ? x.by : s.mates(x.team)[9], x.team, Math.sign(b.x), 'roar', ''); gk = s.gk((1 - x.team) as 0 | 1); t = 0; cast = false; cross0 = 0; goals++; yaw = A.a[gk.id].f; } s.events.length = 0; if (!near) continue;
        A.update(DT, 1, CAM, i * DT, 900); if (!party) continue; const a = A.a[gk.id], G = a.view.rig, r = a.view.root, at = (n: string): P => { A.joint(a, G.idx[n], v); return [v.x, v.y, v.z]; }, way = (n: string, x: number, y: number, z: number): P => { v.set(x, y, z).applyQuaternion(q.copy(G.wq[G.idx[n]])); const c = Math.cos(r.rotation.y), k = Math.sin(r.rotation.y); return [v.x * c + v.z * k, v.y, v.z * c - v.x * k]; }, shot = { J: Object.fromEntries(JOINTS.map((n) => [n, at(n)])), chest: way('chest', 0, 0, 1), up: way('chest', 0, 1, 0), eyes: way('head', 0, 0, 1), ball: [A.ball.x, A.ball.y, A.ball.z] } as Shot;
        const wrap = (x: number) => Math.abs(Math.atan2(Math.sin(x), Math.cos(x))), turn = wrap(a.f - yaw) / DT; yaw = a.f; if (t < 4) { spin = Math.max(spin, turn); cross0 = cross(shot) > 0.3 ? cross0 + 1 : 0; held = Math.max(held, cross0 * DT); }
        if (Math.abs(t - 0.3) < DT / 2 && !(gk.state === 'dive' && a.clip.startsWith('gk_') && !a.clip.startsWith('gk_late'))) { stood++; looks.push(gaze(shot)); } if (cast && t > 4.24 && t < 4.3) { casts++; off = Math.max(off, wrap(a.f - gk.face)); }
        if (t > 5.8) { s.afterGoal((1 - e.team) as 0 | 1); s.events.length = 0; A.sync(true); A.update(DT, 1, CAM, i * DT, 900); back = Math.max(back, wrap(A.a[gk.id].f - gk.face)); party = null; }
      }
    }
    ok('yeterince gol', goals > 15 && stood > 3, `${goals} gol, ${stood} kez ayakta`); ok('hiçbir golde haç gibi durmuyor', held <= 0.051, `${held.toFixed(2)} s`); ok('ayaktayken +0.3 s gözü topta', pick(looks) < 60, `ortanca ${deg(pick(looks))}`); ok('dönüşü sıçramıyor', spin < 12, `${spin.toFixed(1)} rad/s`);
    ok('yakın plan için çevrilince tam oraya bakıyor', casts > 0 && off < 0.02, deg(off * DEG)); ok('santrada dönüşten iz kalmıyor', back < 0.02, deg(back * DEG));
  }
}
{
  console.log('\nTürlere göre'); const by: Record<string, Film[]> = {}; for (const f of lab) (by[f.save ? `${f.save.kind}:${f.save.out}` : 'ayakta'] ??= []).push(f);
  for (const [k, a] of Object.entries(by).sort((x, y) => y[1].length - x[1].length)) { console.log(k.padEnd(14), String(a.length).padStart(4), ' haç', [-0.05, 0, 0.1, 0.3, 0.5].map((t) => (a.filter((f) => cross(at(f, t)) > 0.3).length / a.length * 100).toFixed(0).padStart(4)).join(''), '% bakış', [0, 0.1, 0.3, 0.5, 0.8].map((t) => pick(a.map((f) => gaze(at(f, t)))).toFixed(0).padStart(4)).join(''), ' hız', [0, 0.1, 0.2, 0.3, 0.5].map((t) => pick(a.map((f) => pace(f, Math.min(f.shots.length - 1, f.goal + Math.round(t * 60))))).toFixed(1).padStart(5)).join(''), ' geçiş→gol', pick(a.map((f) => (f.goal - f.pass) * DT)).toFixed(2)); }
}
// art/cache/miss: the two goals as the lens of the goal shows them (before, after), the same from close by, and dives
const T = [-0.12, -0.05, 0, 0.1, 0.2, 0.35, 0.5, 0.8], RF = real.filter((r) => r).flatMap((r) => [r!.o, r!.f]), kind = (k: string, n = 0) => lab.filter((f) => f.save?.kind === k)[n]; sheet('gercek', RF, T, false, 300, 200); sheet('yakin', [...RF, ...['low', 'open', 'mid', 'duck', 'high', 'leg'].map((k) => lab.find((f) => f.shots.some((q) => q.clip.startsWith('gk_late_' + k)))!).filter((f) => f)], T); sheet('atlayan', [kind('low'), kind('mid'), kind('mid', 5), kind('top', 2), kind('high')].filter((f) => f), T);
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
