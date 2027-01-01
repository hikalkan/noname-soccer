// node --experimental-transform-types tools/pickup.ts - a keeper picks a ball up off the turf. On the real bones and the real skin, without a browser
// 1. it lies on every side of him, near and far, low and bouncing, he stands or runs, at two frame rates: do his gloves get to it, and do they keep it on its way to his chest?
// 2. he throws or punts it at once, in the middle of all that
// 3. none of it gets back into the match, and every pick-up has been measured
// art/cache/pickup gets pictures of it. The exit code is 1 when a limit is broken.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { crc32, deflateSync } from 'node:zlib';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, SIDES = ['L', 'R'], hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(40)} ${note}`); };

// the real Actors with real bones, as in tools/glovepose.ts; only the shaders and the canvas are left out
const file = (n: string) => new URL(`../public/assets/${n}`, import.meta.url), PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(file(n + '.json'), 'utf8'))]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; W.window = W;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

// ------------------------------------------------------------------ his skin, each piece seen from the bone it hangs on more than on any other
const M = PACK.keeper, BIN = readFileSync(file('keeper.bin')), BUF = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length) as ArrayBuffer, part = (n: string, T: any) => new T(BUF, M[n].o, M[n].n * M[n].c);
const POS: Float32Array = part('lod0.position', Float32Array), SI: Uint8Array = part('lod0.skinIndex', Uint8Array), SW: Uint8Array = part('lod0.skinWeight', Uint8Array), SKIN: Record<string, number[][]> = {};
for (let i = 0; i < POS.length / 3; i++) { let k = 0; for (let j = 1; j < 4; j++) if (SW[i * 4 + j] > SW[i * 4 + k]) k = j; const b = M.bones[SI[i * 4 + k]]; (SKIN[b.n] ??= []).push([0, 1, 2].map((j) => POS[i * 3 + j] - b.j[j])); }
const LEGS = SIDES.flatMap((s) => ['thigh', 'shin', 'foot', 'toe'].map((n) => n + s)), TRUNK = ['hips', 'spine', 'chest'];

// ------------------------------------------------------------------ one pick-up
interface Case { /** where the ball lies: degrees to his left, m from the middle of him, m up */ deg: number; gap: number; y: number; /** m/s he runs ahead */ vx: number; team: number; hz: number; /** steps after which he throws or punts it, -1 = he keeps it */ at: number; how: 'gkthrow' | 'gkkick' }
/** one picture. Metres, degrees, seconds */
interface Shot {
  t: number; state: string; ball: THREE.Vector3; /** where the match has it, and how fast, m/s */ real: THREE.Vector3; pace: number; /** the ball seen from him */ own: THREE.Vector3; /** air between the skin of each glove and the ball, below 0 = it is in it */ gap: number[]; /** the ball in his legs, in his trunk */ legs: number; trunk: number;
  /** how far each elbow is open, each wrist and each knee bent */ elbow: number[]; wrist: number[]; knee: number[]; /** his back: how far it is rounded between hips and chest, how far his chest leans */ round: number; lean: number; /** the way he is drawn, radians, how far that is from the way he faces in the match, and how far he is from his place there, m */ face: number; turn: number; off: number; /** the ball seen from each hand */ grip: THREE.Vector3[];
  hips: THREE.Vector3; hands: THREE.Vector3[]; feet: THREE.Vector3[]; lock: boolean[]; bones: number; wp: number[]; wq: number[]; root: number[];
}
interface Film { c: Case; L: Shot[]; /** s after which it has left him */ gone: number }
const END = 1.3;
function film(c: Case): Film | null {
  R = new Rng(3); const s = new Sim({ half: 6000, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8]), g = s.gk(c.team as 0 | 1), b = s.ball, d = s.dir[c.team as 0 | 1]; s.set = null; s.setPhase('play'); s.wet = 0; for (const q of s.ps) { s.resetTo(q); q.x = -5 * d + q.idx * d; q.z = (q.idx - 5) * 5 + (q.team ? 2 : 0); q.think = 9; }
  Object.assign(g, { x: -45 * d, z: 1, face: (Math.PI / 2) * d, vx: 0, vz: 0 }); const A: any = new Actors(s, TEAM, TEAM), a = A.a[g.id], rig: Rig = a.view.rig, r = a.view.root, I = newInput(), L: Shot[] = [], w = g.face + c.deg / DEG; A.sync(true);
  // it comes to him, and he waits for it or runs already, as in a match
  g.vx = g.wx = c.vx * d; for (let i = 40; i >= 0; i--) { A.prev(); g.x = (c.vx * -i * DT - 45) * d; s.putBall(-45 * d + Math.sin(w) * c.gap + i * d * 0.2, g.z + Math.cos(w) * c.gap); b.y = c.y; A.update(DT, 1, CAM, (40 - i) * DT, 900); } b.lastTeam = 1 - c.team as 0 | 1; s.sinceKick = 1; s.gain(g); g.think = 9;
  let acc = DT * 0.999 /* no picture falls right on a step */, time = 40 * DT, from = -1, n = 0, gone = Infinity; const dt = 1 / c.hz, at = (j: string, x = 0, y = 0, z = 0) => A.joint(a, rig.idx[j], new V3(), x, y, z) as THREE.Vector3;
  while (time < 40 * DT + 0.2 + END) {
    acc += dt; while (acc > DT - 1e-9) { acc -= DT; A.prev(); s.step(DT, I); if (g.state === 'hold') { if (from < 0) from = s.now - DT; g.think = 9; if (n++ === c.at) s.startKick(g, c.how, 0.6, d, 0.1, c.how === 'gkthrow' ? s.ps[c.team * 11 + 4] : null); } if (s.events.some((e: any) => e.e === 'kick' && e.p === g) && gone > 9) gone = s.now - from; s.events.length = 0; } time += dt; const k = acc / DT; A.update(dt, k < 1e-6 ? 1 : k, CAM, time, 900); if (from < 0 || (g.state === 'move' && gone > 9)) { if (n > 0) return null; continue; }
    const t = s.now + (k < 1e-6 ? 0 : acc - DT) - from; if (t > END) break; const B: THREE.Vector3 = A.ball.clone(), cs = Math.cos(r.rotation.y), sn = Math.sin(r.rotation.y), near = (names: string[]) => { let m = 9; for (const j of names) { const q = rig.idx[j], o = B.clone().sub(r.position); o.set((o.x * cs - o.z * sn) / r.scale.x, o.y / r.scale.y, (o.x * sn + o.z * cs) / r.scale.x).sub(rig.wp[q]).applyQuaternion(rig.wq[q].clone().invert()); for (const [x, y, z] of SKIN[j] ?? []) m = Math.min(m, hyp(x - o.x, y - o.y, z - o.z)); } return m * r.scale.y - F.BALL; };
    const bend = (p: string, q: string, e: string) => SIDES.map((k) => at(q + k).sub(at(p + k)).angleTo(at(e + k).sub(at(q + k))) * DEG), up = (j: string) => new V3(0, 1, 0).applyQuaternion(rig.wq[rig.idx[j]]), tips = SIDES.map((k, i) => at('hand' + k, i ? -0.1 : 0.1, -0.1)), wrists = SIDES.map((k) => at('hand' + k)), o = B.clone().sub(r.position);
    let bones = 0; rig.list.forEach((q, i) => { const p = rig.par[i]; if (p >= 0) bones = Math.max(bones, Math.abs(rig.wp[i].distanceTo(rig.wp[p]) - q.position.length())); });
    L.push({
      t, state: g.state, ball: B, real: new V3(b.x, b.y, b.z), pace: hyp(b.vx, b.vy, b.vz), own: new V3(o.x * cs - o.z * sn, o.y, o.x * sn + o.z * cs), gap: SIDES.map((k) => near(['hand' + k])), legs: -near(LEGS), trunk: -near(TRUNK), elbow: bend('arm', 'fore', 'hand').map((x) => 180 - x), wrist: wrists.map((p, i) => p.clone().sub(at('fore' + SIDES[i])).angleTo(tips[i].clone().sub(p)) * DEG), knee: bend('thigh', 'shin', 'foot'),
      round: up('hips').angleTo(up('chest')) * DEG, lean: up('chest').angleTo(new V3(0, 1, 0)) * DEG, face: r.rotation.y, turn: wrap(r.rotation.y - g.face), off: hyp(r.position.x - g.x, r.position.z - g.z), grip: SIDES.map((k) => B.clone().sub(at('hand' + k)).applyAxisAngle(new V3(0, 1, 0), -r.rotation.y).applyQuaternion(rig.wq[rig.idx['hand' + k]].clone().invert())), hips: at('hips'), hands: SIDES.map((k, i) => at('hand' + k, i ? -0.055 : 0.055, -0.055)), feet: SIDES.map((k) => at('foot' + k)), lock: a.ft.map((f: any) => f.lock && Math.abs(f.pit) < 0.05), bones, wp: rig.wp.flatMap((p) => p.toArray()), wq: rig.wq.flatMap((q) => q.toArray()), root: [r.position.x, r.position.z, r.rotation.y, r.scale.x, r.scale.y],
    });
  }
  return L.length ? { c, L, gone } : null;
}
const frame = (f: Film, t: number) => f.L.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));

// ------------------------------------------------------------------ the picture: his real skin, drawn without a browser, as in tools/tracking.ts
type P3 = [number, number, number];
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: P3): P3 => { const l = hyp(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const LOW = { p: part('lod1.position', Float32Array) as Float32Array, si: part('lod1.skinIndex', Uint8Array) as Uint8Array, sw: part('lod1.skinWeight', Uint8Array) as Uint8Array, rg: part('lod1.region', Uint8Array) as Uint8Array, ix: part('lod1.index', Uint32Array) as Uint32Array }, COL = [[196, 150, 120], [40, 190, 90], [28, 34, 40], [40, 170, 80], [225, 225, 230], [250, 250, 250], [245, 245, 245], [250, 250, 250]];
/** a row per film and side it is seen from (degrees from the way he faces in the match to his left), a column per moment */
function sheet(name: string, rows: [Film, number][], times: number[], w = 190, h = 230) {
  const wide = times.length * w, high = rows.length * h, rgb = new Uint8Array(wide * high * 3), depth = new Float32Array(wide * high).fill(1e9);
  rows.forEach(([f, side], row) => times.forEach((t, col) => {
    const q = frame(f, t), X = col * w, Y = row * h, first = f.L[0].root, a = first[2] - f.L[0].turn + side / DEG, look: P3 = [q.root[0], 0.8, q.root[1]], eye: P3 = [look[0] + Math.sin(a) * 4.6, 1.7, look[2] + Math.cos(a) * 4.6], fw = unit(sub(look, eye)), rt = unit([-fw[2], 0, fw[0]]), up = cross(rt, fw), k = h / 2 / Math.tan(15 / DEG);
    const at = (p: P3): P3 => { const e = sub(p, eye), D = dot(e, fw); return [X + w / 2 + (dot(e, rt) / D) * k, Y + h / 2 - (dot(e, up) / D) * k, D]; }, put = (x: number, y: number, D: number, c: number[], s: number) => { if (x < X || y < Y || x >= X + w - 2 || y >= Y + h - 2) return; const i = (y | 0) * wide + (x | 0); if (D >= depth[i]) return; depth[i] = D; for (let n = 0; n < 3; n++) rgb[i * 3 + n] = Math.max(0, Math.min(255, c[n] * s)); };
    for (let y = Y; y < Y + h - 2; y++) for (let x = X; x < X + w - 2; x++) { const u = (x - X - w / 2) / k, v = (Y + h / 2 - y) / k, dy = fw[1] + up[1] * v, D = dy < 0 ? -eye[1] / dy : 1e8, gx = eye[0] + (fw[0] + rt[0] * u + up[0] * v) * D, gz = eye[2] + (fw[2] + rt[2] * u + up[2] * v) * D; put(x, y, dy < 0 ? D * 1.002 : 9e8, dy < 0 ? ((Math.floor(gx * 2) + Math.floor(gz * 2)) & 1 ? [52, 104, 48] : [58, 114, 52]) : [70, 78, 96], 1); }
    { const [x, y, D] = at(q.ball.toArray() as P3), e = (F.BALL / D) * k; for (let i = -e; i <= e; i++) for (let j = -e; j <= e; j++) if (i * i + j * j <= e * e) put(x + i, y + j, D - Math.sqrt(1 - (i * i + j * j) / e / e) * F.BALL, [255, 210, 40], 1 - 0.4 * ((i + j) / e / 2 + 0.3)); }
    const n = LOW.p.length / 3, O: P3[] = [], S: P3[] = [], c = Math.cos(q.root[2]), s = Math.sin(q.root[2]), v = new V3(), Q = M.bones.map((_: any, i: number) => new THREE.Quaternion(...(q.wq.slice(i * 4, i * 4 + 4) as [number, number, number, number])));
    for (let i = 0; i < n; i++) { let x = 0, y = 0, z = 0; for (let j = 0; j < 4; j++) { const m = LOW.sw[i * 4 + j] / 255, b = LOW.si[i * 4 + j]; if (!m) continue; const J = M.bones[b].j; v.set(LOW.p[i * 3] - J[0], LOW.p[i * 3 + 1] - J[1], LOW.p[i * 3 + 2] - J[2]).applyQuaternion(Q[b]); x += m * (v.x + q.wp[b * 3]); y += m * (v.y + q.wp[b * 3 + 1]); z += m * (v.z + q.wp[b * 3 + 2]); } x *= q.root[3]; y *= q.root[4]; z *= q.root[3]; const p: P3 = [q.root[0] + x * c + z * s, y, q.root[1] - x * s + z * c]; O.push(p); S.push(at(p)); }
    for (let i = 0; i < LOW.ix.length; i += 3) {
      const [a, b, d] = [LOW.ix[i], LOW.ix[i + 1], LOW.ix[i + 2]], N = unit(cross(sub(O[b], O[a]), sub(O[d], O[a]))), lit = 0.42 + 0.5 * Math.max(0, N[1] * 0.75 + N[2] * 0.5) + 0.22 * Math.abs(dot(N, fw)), col = COL[LOW.rg[d * 4]] ?? COL[0], [x0, y0, z0] = S[a], [x1, y1, z1] = S[b], [x2, y2, z2] = S[d], A = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(A) < 1e-6) continue;
      for (let y = Math.ceil(Math.min(y0, y1, y2)); y <= Math.max(y0, y1, y2); y++) for (let x = Math.ceil(Math.min(x0, x1, x2)); x <= Math.max(x0, x1, x2); x++) { const p = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / A, r = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / A, t = 1 - p - r; if (p >= -1e-4 && r >= -1e-4 && t >= -1e-4) put(x, y, p * z0 + r * z1 + t * z2, col, lit); }
    }
  }));
  const raw = Buffer.alloc((wide * 3 + 1) * high); for (let y = 0; y < high; y++) raw.set(rgb.subarray(y * wide * 3, (y + 1) * wide * 3), y * (wide * 3 + 1) + 1);
  const chunk = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b) >>> 0, b.length + 4); return o; }, H = Buffer.alloc(13); H.writeUInt32BE(wide, 0); H.writeUInt32BE(high, 4); H.set([8, 2, 0, 0, 0], 8);
  const dir = new URL('../art/cache/pickup/', import.meta.url); mkdirSync(dir, { recursive: true }); writeFileSync(new URL(name + '.png', dir), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', H), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

// ------------------------------------------------------------------ what counts
const base: Case = { deg: 0, gap: 0.5, y: 0.125, vx: 0, team: 0, hz: 60, at: -1, how: 'gkthrow' };
const name = (c: Case) => `${c.deg}° ${c.gap} m, ${c.y} m yüksek, ${c.vx} m/s, ${c.hz} Hz${c.at < 0 ? '' : `, ${c.how} ${c.at}`}`;
class Worst {
  private m = new Map<string, { v: number; at: string; n: number; sum: number }>();
  add(what: string, v: number, f: Film, t: number) { const o = this.m.get(what) ?? { v: -Infinity, at: '', n: 0, sum: 0 }; o.n++; o.sum += v; if (v > o.v) { o.v = v; o.at = `${name(f.c)}, ${t.toFixed(2)} s`; } this.m.set(what, o); }
  /** the largest of all may be no more than `limit`. `k` below 0 = it is the smallest one that counts */
  check(what: string, title: string, limit: number, unit: string, k = 1, d = 1) { const o = this.m.get(what); ok(title, !!o && o.v <= limit, o ? `${(o.v * k).toFixed(d)} ${unit} (ortalama ${((o.sum / o.n) * k).toFixed(d)}, sınır ${(limit * k).toFixed(d)})  ${o.at}` : 'ölçülmedi'); }
}
/** the picture in which it leaves the turf, or his fall into his gloves: from there on they have it */
const taken = (f: Film) => { const o = f.L[0].ball; return f.L.findIndex((q, i) => i > 0 && (q.ball.y > f.L[i - 1].ball.y + 0.004 || hyp(q.ball.x - o.x, q.ball.z - o.z) > 0.01)); };
function judge(f: Film, w: Worst, end: number) {
  const n = taken(f), t0 = f.L[n]?.t ?? 9; w.add('late', t0, f, t0); if (n < 0) return; w.add('air', Math.max(...f.L[n].gap), f, t0);
  f.L.forEach((q, i) => {
    if (q.t >= end) return; const p = f.L[i - 1], dt = 1 / f.c.hz;
    w.add('deep', -Math.min(...q.gap), f, q.t); if (q.t > 0.1) w.add('legs', q.legs, f, q.t); /* before that it is where the match has let it come to: his boots have to get out of its way first */ w.add('trunk', q.trunk, f, q.t); w.add('open', Math.max(...q.elbow), f, q.t); w.add('shut', -Math.min(...q.elbow), f, q.t); w.add('wrist', Math.max(...q.wrist), f, q.t); w.add('knee', Math.max(...q.knee), f, q.t); w.add('straight', -Math.min(...q.knee), f, q.t); w.add('round', q.round, f, q.t); w.add('lean', q.lean, f, q.t); w.add('bones', q.bones, f, q.t);
    if (q.t > t0 + 0.034) w.add('leaves', Math.max(...q.gap), f, q.t);
    if (!p) return; w.add('ball', q.ball.distanceTo(p.ball) / dt, f, q.t); w.add('hips', Math.abs(q.hips.y - p.hips.y) / dt, f, q.t); w.add('spin', (Math.abs(wrap(q.face - p.face)) * DEG) / dt, f, q.t); for (const s of [0, 1]) { w.add('hand', hyp(...q.hands[s].clone().sub(p.hands[s]).toArray()) / dt, f, q.t); if (q.lock[s] && p.lock[s]) w.add('slide', hyp(q.feet[s].x - p.feet[s].x, q.feet[s].z - p.feet[s].z) / dt, f, q.t); }
  });
}
/** what is measured: title, unit, how many of them a metre or a degree has, and the limits for a ball on the turf when he stands, when he runs, for one that bounces, and when he throws or punts it at once */
const LIMITS: [string, string, string, number, number[]][] = [
  ['late', 'eldivenler topta', 's', 1, [0.45, 0.45, 0.45, 0.45]], ['air', 'top kalkarken eldivenle arası', 'cm', 100, [0.02, 0.02, 0.03, 0.045]], ['leaves', 'göğse çıkarken eldivenden ayrılma', 'cm', 100, [0.02, 0.02, 0.02]], ['deep', 'eldiven topun içinde', 'cm', 100, [0.075, 0.105, 0.125, 0.12]],
  ['legs', 'top bacağın içinde, 0,1 s sonra', 'cm', 100, [0.075, 0.12, 0.125, 0.125]], ['trunk', 'top gövdenin içinde', 'cm', 100, [0, 0, 0.05, 0.02]], ['ball', 'çizilen topun hızı', 'm/s', 1, [8, 9, 9, 22]], ['open', 'dirsek en açık', '°', 1, [166, 166, 166, 166]], ['shut', 'dirsek en kapalı', '°', -1, [-60, -60, -60, -60]],
  ['wrist', 'bilek bükülmesi', '°', 1, [52, 52, 52, 52]], ['knee', 'diz en kapalı', '°', 1, [150, 150, 150, 150]], ['straight', 'diz en düz', '°', -1, [-5, -5, -5, -5]], ['round', 'sırt yuvarlanması', '°', 1, [36, 36, 36, 38]], ['hips', 'kalçanın iniş ve çıkışı', 'm/s', 1, [4.2, 4.2, 4.2, 8]],
  ['spin', 'dönüş hızı', '°/s', 1, [620, 620, 800, 1200]], ['hand', 'el hızı', 'm/s', 1, [13, 17, 18.5, 22]], ['slide', 'basan ayağın kayması', 'm/s', 1, [0.4, 1.3, 0.4]], ['bones', 'kemik boyu', 'mm', 1000, [1e-5, 1e-5, 1e-5, 1e-5]], ['off', 'sonunda maçtaki yerinden', 'cm', 100, [0.02, 0.05, 0.05]], ['turn', 'sonunda maçtaki yönünden', '°', 1, [3, 3, 3]],
];
const report = (w: Worst, set: number) => { for (const [k, title, unit, m, limits] of LIMITS) if (limits[set] !== undefined) w.check(k, title, limits[set], unit, m); };
let lost = 0; const FILMS: Film[] = [];
{
  const sets = [new Worst(), new Worst(), new Worst()], n = [0, 0, 0], go = (c: Case) => { const f = film(c), i = c.y > 0.2 ? 2 : c.vx ? 1 : 0, w = sets[i]; if (!f || taken(f) < 0) { lost++; return; } n[i]++; judge(f, w, END); const q = f.L[f.L.length - 1]; w.add('off', q.off, f, q.t); w.add('turn', Math.abs(q.turn) * DEG, f, q.t); if (c.gap === 0.5 && !c.vx && c.y < 0.2 && (c.deg === 0 || c.deg === 60 || c.deg === 270)) FILMS.push(f); };
  for (const deg of [0, 30, 60, 90, 120, 150, 173, 180, 210, 240, 270, 300, 330]) for (const gap of [0.28, 0.5, 0.9]) for (const y of [0.125, 0.6, 0.95]) for (const vx of [0, 3]) go({ ...base, deg, gap, y, vx });
  for (const deg of [0, 45, 90, 135, 173, 225, 270, 315]) for (const gap of [0.29, 0.6]) for (const hz of [60, 144]) for (const vx of [0, 1.5]) go({ ...base, deg, gap, team: 1, hz, vx });
  ['yerdeki top, kaleci duruyor', 'yerdeki top, kaleci koşuyor', 'seken top'].forEach((t, i) => { console.log(`\n1.${i + 1} ${t}: ${n[i]} alış`); report(sets[i], i); });
}
{
  const w = new Worst(), usual = new Worst(); let n = 0; for (const how of ['gkthrow', 'gkkick'] as const) for (const deg of [0, 60, 90, 173, 270]) for (const hz of [60, 144]) for (const at of [0, 2, 6, 12, 19, 24, 48]) {
    const f = film({ ...base, deg, gap: 0.4, hz, at, how }), v = at === 48 ? usual : w, i = f ? taken(f) : -1; if (!f || i < 0 || f.gone > END) { lost++; continue; } n++; judge(f, v, f.gone); v.add('before', f.L[i].t - f.gone, f, f.L[i].t);
    for (let j = i + 1; j < f.L.length; j++) { const q = f.L[j], p = f.L[j - 1]; if (q.t > f.gone + 0.02) v.add('jump', q.ball.distanceTo(p.ball) * hz - Math.max(p.pace, q.pace), f, q.t); else if (q.t < f.gone && how === 'gkthrow') v.add('one', Math.min(...q.gap), f, q.t); }
  }
  console.log(`\n2. alırken hemen atış ve degaj: ${n}`); report(w, 3); w.check('before', 'eldivenler toptayken çıkışa kalan', -0.1, 's', -1, 2); w.check('one', 'atış elinden ayrılma', 0.09, 'cm', 100); w.check('jump', 'çıkıştan sonra maçtan hızlı', 7.5, 'm/s');
  console.log('   aynısı, top göğüsteyken'); usual.check('one', 'atış elinden ayrılma', 0.09, 'cm', 100); usual.check('hand', 'el hızı', 22, 'm/s'); usual.check('jump', 'çıkıştan sonra maçtan hızlı', 1, 'm/s');
}
{
  const run = (drawn: boolean) => { R = new Rng(3); const s = new Sim({ half: 6000, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8]), g = s.gk(0), b = s.ball, d = s.dir[0], A: any = drawn ? new Actors(s, TEAM, TEAM) : null, I = newInput(), out: number[] = []; s.set = null; s.setPhase('play'); Object.assign(g, { x: -45 * d, z: 1, face: (Math.PI / 2) * d, vx: 0, vz: 0 }); s.putBall(g.x - 0.29 * d, 1.03); b.lastTeam = 1; s.gain(g); for (let i = 0; i < 180; i++) { A?.prev(); s.step(DT, I); A?.update(DT, 0.99, CAM, i * DT, 900); s.events.length = 0; out.push(b.x, b.y, b.z, g.x, g.z, g.face); } return out.join(); };
  console.log('\n3. maç'); ok('çizim maçı değiştirmiyor', run(true) === run(false), '3 s, top ve kaleci adım adım aynı'); ok('her alış ölçüldü', lost === 0, `${lost} eksik`);
}
{
  const back = film({ ...base, deg: 173, gap: 0.29 })!, punt = film({ ...base, deg: 173, gap: 0.29, at: 19, how: 'gkkick' })!, roll = film({ ...base, gap: 0.4, at: 2 })!, [a, b, c] = FILMS;
  sheet('pickup', [[a, 90], [a, 20], [b, 20], [c, 20], [back, 90], [back, 200]], [0, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]); sheet('atonce', [[punt, 90], [punt, 200], [roll, 60]], [0, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi ok'); process.exitCode = bad ? 1 : 0;
