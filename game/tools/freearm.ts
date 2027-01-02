// node tools/freearm.ts [flights per kind, side and end] - a keeper flies after a ball he does not get: what the arm that does NOT reach for it does in the air, measured on his bones and on the skin of his glove, shirt and shorts
// 1. the clips alone: left and right are the same movement, and what one glove saves has nothing of it
// 2. real shots he flies after in vain, low, middle and high, to both sides and at both ends, and the three of tools/scene.js this was drawn for. The control flies after the same shots with that arm as it was before - its forearm hanging towards
//    his hip, its glove in front of his shorts - and has to fail. Everything else of him has to be where it is with the control
// 3. the match does not notice any of it, and every bone of a save is what it was
// How far that arm may stand up from his shoulder, what it does on the turf and how the other one reaches is in tools/vainflight.ts and tools/keeperreach.ts. Every limit is written here on purpose. The exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { CLIPS, sampleClip } from '../src/player/clips.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { mirrorPose, newPose, Rig, toPose, type PoseKeys } from '../src/player/pose.ts';

const EACH = +(process.argv[2] ?? 4), W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, H = Math.SQRT1_2, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'FAIL'} ${name.padEnd(74)} ${note}`); };
const pick = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, cm = (x: number) => (x * 100).toFixed(1) + ' cm', deg = (x: number) => x.toFixed(0) + '°', part = (x: number) => (x * 100).toFixed(0) + '%', sec = (x: number) => x.toFixed(2) + ' s';

// ------------------------------------------------------------------ the real Actors with real bones, as in tools/keeperreach.ts; only the canvas is left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

type Kind = 'low' | 'mid' | 'top'; const KINDS: Kind[] = ['low', 'mid', 'top'], VAIN = /^gk_(low|mid|top)n(_M)?$/, N = ['L', 'R'], SD = [1, -1];
/** s into the clip: he touches the turf, all of him is down, he begins to get up; and until when after the ball that arm has to be clear of him: along the turf he is down right behind the ball, there its hand comes round in front of him at once */
const LAND: Record<Kind, number> = { low: 0.45, mid: 0.81, top: 0.95 }, DOWN: Record<Kind, number> = { low: 0.54, mid: 0.81, top: 0.95 }, UP: Record<Kind, number> = { low: 0.62, mid: 0.96, top: 1.10 }, CLEAR: Record<Kind, number> = { low: 0.005, mid: 0.13, top: 0.13 };

// ---- his skin, the level a camera sees from some way off: trunk and shorts as a surface, glove and forearm as points
const M = PACK.keeper, BIN = readFileSync(new URL('../public/assets/keeper.bin', import.meta.url)), buf = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length) as ArrayBuffer, BONE: string[] = M.bones.map((b: any) => b.n), REST: number[][] = M.bones.map((b: any) => b.j), from = (n: string, T: any, c: number) => new T(buf, M[`lod1.${n}`].o, M[`lod1.${n}`].n * c);
const POS: Float32Array = from('position', Float32Array, 3), SI: Uint8Array = from('skinIndex', Uint8Array, 4), SW: Uint8Array = from('skinWeight', Uint8Array, 4), REGION: Uint8Array = from('region', Uint8Array, 4), INDEX: Uint32Array = from('index', Uint32Array, 1);
/** the bone each point belongs to most of all; region 2 = shorts, see cloth.ts */
const OWN = Array.from({ length: POS.length / 3 }, (_, v) => { let b = 0; for (let k = 1; k < 4; k++) if (SW[v * 4 + k] > SW[v * 4 + b]) b = k; return BONE[SI[v * 4 + b]]; }), TRUNK: number[] = [], TRIS: number[] = []; {
  const at = new Map<number, number>(); for (let i = 0; i < INDEX.length; i += 3) { const t = [INDEX[i], INDEX[i + 1], INDEX[i + 2]]; if (!t.every((v) => /^(hips|spine|chest)$/.test(OWN[v]) || REGION[v * 4] === 2)) continue; for (const v of t) { if (!at.has(v)) { at.set(v, TRUNK.length); TRUNK.push(v); } TRIS.push(at.get(v)!); } }
}
const points = (n: string) => N.map((s) => OWN.map((o, v) => (o === n + s ? v : -1)).filter((v) => v >= 0).filter((_, i) => i % 4 === 0)), GLOVE = points('hand'), FORE = points('fore'), _m = new THREE.Matrix4();
/** those points as the shader puts them, m: x = to his left, y = up, z = where he faces */
function skin(a: any, list: number[]): Float64Array {
  const G: Rig = a.view.rig, s = a.view.root.scale, rows: Record<number, number[]> = {}, o = new Float64Array(list.length * 3), row = (b: number) => (rows[b] ??= (() => { const e = _m.makeRotationFromQuaternion(G.wq[b]).elements, [x, y, z] = REST[b], p = G.wp[b]; return [e[0], e[4], e[8], p.x - e[0] * x - e[4] * y - e[8] * z, e[1], e[5], e[9], p.y - e[1] * x - e[5] * y - e[9] * z, e[2], e[6], e[10], p.z - e[2] * x - e[6] * y - e[10] * z]; })());
  list.forEach((v, i) => { for (let k = 0; k < 4; k++) { const w = SW[v * 4 + k] / 255; if (!w) continue; const e = row(SI[v * 4 + k]), x = POS[v * 3], y = POS[v * 3 + 1], z = POS[v * 3 + 2]; for (let c = 0; c < 3; c++) o[i * 3 + c] += w * (e[c * 4] * x + e[c * 4 + 1] * y + e[c * 4 + 2] * z + e[c * 4 + 3]); } o[i * 3] *= s.x; o[i * 3 + 1] *= s.y; o[i * 3 + 2] *= s.z; }); return o;
}
/** his outline for whoever stands in front of him, in squares of 2 cm */
const CELL = 0.02, WIDE = 160, MAP = new Uint8Array(WIDE * WIDE), square = (x: number, y: number) => Math.floor(y / CELL + 10) * WIDE + Math.floor(x / CELL + 80);
function outline(T: Float64Array) {
  MAP.fill(0); for (let i = 0; i < TRIS.length; i += 3) {
    const k = [TRIS[i] * 3, TRIS[i + 1] * 3, TRIS[i + 2] * 3], x = k.map((j) => T[j] / CELL + 80), y = k.map((j) => T[j + 1] / CELL + 10), area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (Math.abs(area) < 1e-9) continue;
    for (let u = Math.max(0, Math.floor(Math.min(...x))); u <= Math.min(WIDE - 1, Math.max(...x)); u++) for (let v = Math.max(0, Math.floor(Math.min(...y))); v <= Math.min(WIDE - 1, Math.max(...y)); v++) { const X = u + 0.5, Y = v + 0.5, p = ((x[1] - X) * (y[2] - Y) - (x[2] - X) * (y[1] - Y)) / area, q = ((x[2] - X) * (y[0] - Y) - (x[0] - X) * (y[2] - Y)) / area; if (p >= 0 && q >= 0 && p + q <= 1) MAP[v * WIDE + u] = 1; }
  }
}

// ------------------------------------------------------------------ 1. the clips
/** that arm as it was before it got a movement of its own, by the time of the key: arF, arA, arT, foF, foT, haF. Its fingers were as they are in his crouch */
const ARM = ['arF', 'arA', 'arT', 'foF', 'foT', 'haF'], BEFORE: Record<Kind, Record<number, number[]>> = {
  low: { 0.24: [44, 28, -48, 64, 4, -14], 0.36: [38, 24, -58, 66, -2, -18] },
  mid: { 0.28: [46, 32, -52, 62, 4, -14], 0.43: [70, 28, -112, 59, 30, -14], 0.55: [66, 23, -98, 57, 20, -18], 0.65: [58, 4, -70, 48, 2, -28] },
  top: { 0.29: [30, 42, -36, 60, -36, -18], 0.47: [62, 50, -112, 57, -38, -24], 0.62: [68, 44, -98, 54, -48, -20], 0.75: [76, 28, -48, 46, -74, -14] },
}, CONTROL: Record<string, (typeof CLIPS)[string]> = {};
for (const k of KINDS) {
  const c = CLIPS[`gk_${k}n`], s = k === 'top' ? 'L' : 'R', poses = c.k.map((p, i) => { const b = BEFORE[k][c.t[i]]; return b ? toPose({ ...Object.fromEntries(ARM.map((n, j) => [n + s, b[j]])), ['fi' + s]: 0 } as PoseKeys, p) : p; }); CONTROL[c.name] = { ...c, k: poses }; CONTROL[c.name + '_M'] = { ...CLIPS[c.name + '_M'], k: poses.map((p) => mirrorPose(p)) };
}
{
  console.log('1. Clips'); const skew: string[] = [], a = newPose(), b = newPose(); for (const k of KINDS) for (let t = 0; t <= CLIPS[`gk_${k}n`].dur; t += 0.01) { sampleClip(CLIPS[`gk_${k}n`], t, a); sampleClip(CLIPS[`gk_${k}n_M`], t, b); if (!mirrorPose(a).every((v, i) => Math.abs(v - b[i]) < 1e-3)) { skew.push(`${k} ${t.toFixed(2)}`); break; } }
  ok('left and right are the same movement', !skew.length, skew.join(', ')); const keys = KINDS.flatMap((k) => Object.keys(BEFORE[k]).filter((t) => !CLIPS[`gk_${k}n`].t.some((x) => x === +t)).map((t) => `${k} ${t}`)); ok('the control has every one of its keys', !keys.length, keys.join(', '));
}

// ------------------------------------------------------------------ 2. real shots
/** one picture. `cover` = share of that glove in front of shirt and shorts, `open` = m of air between it and their outline, both as seen from the front, `air`, `fore` = m from the skin of glove and forearm to that of the trunk, `hand` = the wrist seen from his chest (out, up, ahead), `way` = from its shoulder to there, `rest`, `lead`, `wristAt` = where trunk and legs, the arm that reaches and that wrist are */
interface Shot { way: number[]; u: number; cover: number; open: number; air: number; fore: number; bend: number; wrist: number; parted: number; arms: number; face: number; hand: number[]; rest: number[]; lead: number[]; wristAt: number[]; clip: string }
interface Film { kind: Kind | null; M: boolean; vain: boolean; out: string; hit: number; end: string; shots: Shot[]; path: string; bones: string }
type Stage = { s: any; g: any; go: () => void }; const _v = new V3(), angle = (a: THREE.Vector3, b: THREE.Vector3) => a.angleTo(b) * DEG;
/** m from a point to the line from a to b */
const off = (p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => { const g = b.clone().sub(a), k = Math.max(0, Math.min(1, p.clone().sub(a).dot(g) / (g.lengthSq() || 1))); return a.clone().addScaledVector(g, k).distanceTo(p); };
function look(a: any, clip: string): Shot {
  const m = VAIN.exec(clip)!, near = m[2] ? 1 : 0, one = m[1] === 'top' ? 1 - near : near, free = 1 - one, f = N[free], l = N[one], G: Rig = a.view.rig, r = a.view.root, at = (n: string, x = 0, y = 0) => new V3(x, y, 0).applyQuaternion(G.wq[G.idx[n]]).add(G.wp[G.idx[n]]).multiply(r.scale), S = at('arm' + f), E = at('fore' + f), K = at('hand' + f), T = at('hand' + f, SD[free] * 0.11, -0.11), LS = at('arm' + l), LE = at('fore' + l), LH = at('hand' + l), skull = at('head', 0, 0.12);
  const trunk = skin(a, TRUNK), glove = skin(a, GLOVE[free]), fore = skin(a, FORE[free]); outline(trunk); let air = 9, arm = 9, open = 9, cover = 0; for (let j = 0; j < glove.length; j += 3) if (MAP[square(glove[j], glove[j + 1])]) cover++;
  for (let i = 0; i < trunk.length; i += 3) { for (let j = 0; j < glove.length; j += 3) { const q = (glove[j] - trunk[i]) ** 2 + (glove[j + 1] - trunk[i + 1]) ** 2; if (q < open) open = q; air = Math.min(air, q + (glove[j + 2] - trunk[i + 2]) ** 2); } for (let j = 0; j < fore.length; j += 3) arm = Math.min(arm, (fore[j] - trunk[i]) ** 2 + (fore[j + 1] - trunk[i + 1]) ** 2 + (fore[j + 2] - trunk[i + 2]) ** 2); }
  const hand = K.clone().sub(at('chest')).applyQuaternion(G.wq[G.idx.chest].clone().invert()), all = (names: string[]) => names.flatMap((n) => { const p = G.wp[G.idx[n]]; return [p.x, p.y, p.z]; });
  return { way: K.clone().sub(S).applyQuaternion(G.wq[G.idx.chest].clone().invert()).toArray(), u: a.ct - CLIPS[clip].hit, clip, cover: cover / (glove.length / 3), open: cover ? 0 : Math.sqrt(open), air: Math.sqrt(air), fore: Math.sqrt(arm), bend: angle(E.clone().sub(S), K.clone().sub(E)), wrist: angle(K.clone().sub(E), T.clone().sub(K)), parted: angle(K.clone().sub(E), LH.clone().sub(LE)), arms: angle(K.clone().sub(S), LH.clone().sub(LS)), face: Math.min(off(skull, E, K), off(skull, K, T)), hand: [hand.x * SD[free], hand.y, hand.z], rest: all(['hips', 'chest', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR']), lead: all(['fore' + l, 'hand' + l]), wristAt: all(['hand' + f]) };
}
/** `old` = the same shot with the control, `pics` = pictures for every step, 0 = nobody looks on */
function film(stage: () => Stage, pics = 1, old = false, steps = 110): Film {
  const kept: typeof CONTROL = {}; if (old) for (const n in CONTROL) { kept[n] = CLIPS[n]; CLIPS[n] = CONTROL[n]; } const { s, g, go } = stage(), A: any = pics ? new Actors(s, TEAM, TEAM) : null, a = A?.a[g.id], I = newInput(), f: Film = { kind: null, M: false, vain: false, out: '', hit: 0, end: '', shots: [], path: '', bones: '' };
  if (A) { A.sync(true); for (let i = 0; i < 20; i++) { s.now -= DT; A.prev(); A.update(DT, 1, CAM, i * DT, 900); s.now += DT; } } go(); let over = steps; for (let i = 0; i < over; i++) {
    A?.prev(); s.step(DT, I); for (const e of s.events) if (e.e === 'goal' || e.e === 'save' || e.e === 'post') f.end ||= e.e; s.events.length = 0; if (g.save && !f.out) { const k = g.save; f.out = k.out; f.hit = k.hit; f.vain = k.out === 'miss'; f.M = g.clip.endsWith('_M'); if (KINDS.includes(k.kind)) f.kind = k.kind; over = Math.min(over, i + Math.ceil((k.land + 0.45) * 60)); } f.path += [s.ball.x, s.ball.y, s.ball.z, g.x, g.z, g.face, g.state, s.rng.s].join() + ';'; if (!A) continue;
    for (let j = 1; j <= pics; j++) { A.update(DT / pics, j / pics, CAM, (i - 1 + j / pics) * DT, 900); const clip: string = a.clip; if (VAIN.test(clip)) { const u = a.ct - CLIPS[clip].hit; if (u > -0.2 && j === pics) f.shots.push(look(a, clip)); } else if (!f.vain) f.bones += a.view.rig.wp.map((p: any) => `${p.x},${p.y},${p.z}`).join() + a.view.rig.wq.map((q: any) => `${q.x},${q.y},${q.z},${q.w}`).join(); }
  }
  Object.assign(CLIPS, kept); return f;
}
interface Case { n: number; dist: number; z0: number; y: number; z: number; v: number; off: number }
const random = (c: Case) => (): Stage => {
  R = new Rng(500 + c.n); const D = new Rng(900 + c.n), t = (c.n & 1) as 0 | 1, s: any = new Sim({ half: 600, difficulty: 0.76, seed: 4000 + c.n, human: false }, [0.8, 0.8]), g = s.gk(t), by = s.mates(1 - t)[9], d = s.dir[t], b = s.ball; for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1; s.wet = (c.n >> 1) & 1; const L = hyp(c.dist, c.z0), o = Math.min(3.4, 0.9 + L * 0.1);
  Object.assign(g, { x: d * ((c.dist / L) * o - F.HX), z: (c.z0 / L) * o + c.off, face: Math.atan2(d * (c.dist - (c.dist / L) * o), c.z0 * (1 - o / L)), react: D.range(0.1, 0.19), vz: 0 }); Object.assign(by, { x: d * (c.dist + 0.5 - F.HX), z: c.z0, cool: 2 }); s.putBall(d * (c.dist - F.HX), c.z0); b.last = by; b.lastTeam = by.team;
  return { s, g, go: () => { s.launch(-d * F.HX, c.y, c.z, hyp(c.dist, c.z - c.z0) / c.v); s.sinceKick = 0; b.shot = { by, t: 0, on: false, fine: false, dist: c.dist, pen: false }; s.lastShot = { by, t: s.now }; } };
};
/** __shot of tools/scene.js */
const filmed = (dist: number, z: number, zz: number, y: number, v: number, team: 0 | 1, seed: number) => (): Stage => {
  R = new Rng(seed * 31 + 1); const s: any = new Sim({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), d = s.dir[team], gx = s.goalX(team), p = s.ps[team * 11 + 9], b = s.ball, k = s.gk(1 - team); s.setPhase('play'); s.set = null; for (const q of s.ps) if (q.idx && q !== p) q.off = true; s.resetTo(p); Object.assign(p, { cool: 1, x: gx - d * (dist + 0.5), z, face: Math.atan2(d, 0) }); s.resetTo(k); Object.assign(k, { x: gx - d * 1.4, z: z * 0.12, face: Math.atan2(-d, 0), react: 0.14 });
  return { s, g: k, go: () => { const T = dist / v; Object.assign(b, { x: gx - d * dist, y: 0.2, z, owner: null, last: p, lastTeam: team, target: null, hot: 0, curl: 0, vx: (d * dist) / T, vz: (zz - z) / T, vy: (y - 0.2) / T + 0.5 * 11.5 * T, shot: { by: p, t: 0, on: true, fine: false, dist, pen: false } }); s.sinceKick = 0; } };
};
const cases: Case[] = [], blank: Film[] = [], saves: Case[] = [], count: Record<string, number> = {}, full = () => KINDS.every((k) => N.every((m) => [0, 1].every((e) => (count[`${k} ${m} ${e}`] ?? 0) >= EACH))); {
  const D = new Rng(83); for (let n = 10; n < 6000 && !(full() && saves.length >= 40); n++) {
    const close = n % 2 > 0, c: Case = { n: n >> 1, dist: close ? D.range(7, 13) : D.range(8, 22), z0: D.range(-10, 10), y: D.next() < 0.34 ? D.range(0.13, 0.6) : D.range(0.6, 2.5), z: D.range(-3.9, 3.9), v: close ? D.range(24, 33) : D.range(18, 33), off: D.range(-0.5, 0.5) }, f = film(random(c), 0); if (!f.kind || f.hit < 0.15) continue; if (!f.vain) { if (saves.length < 40) saves.push(c); continue; }
    const k = `${f.kind} ${f.M ? 'R' : 'L'} ${c.n & 1}`; if ((count[k] ?? 0) >= EACH) continue; count[k] = (count[k] ?? 0) + 1; cases.push(c); blank.push(f);
  }
}
const now = cases.map((c) => film(random(c))), was = cases.map((c) => film(random(c), 1, true)); console.log(`\n2. ${cases.length} flights in vain, ${now.filter((f) => f.end === 'goal').length} goals, ${now.filter((f) => f.hit < 0.25).length} of them with less than a quarter of a second to go`);
ok('low, middle and high, to both sides, at both ends', full() && now.every((f) => f.shots.length > 20), `${EACH} of each`);

const hit = (f: Film) => CLIPS[`gk_${f.kind}n`].hit, at = (f: Film, u: number) => f.shots.reduce((m, q) => (Math.abs(q.u - u) < Math.abs(m.u - u) ? q : m)), during = (f: Film, a: number, b: number) => { const q = f.shots.filter((x) => x.u >= a && x.u <= b); return q.length ? q : [at(f, (a + b) / 2)]; }, many = (a: Film[], g: (f: Film) => number, u = 0.5) => pick(a.map(g), u), far = (a: number[], b: number[]) => { let m = 0; for (let i = 0; i < a.length; i += 3) m = Math.max(m, hyp(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2])); return m; };
/** the stretch: from just before the ball until that arm may come round in front of him */
const stretch = (f: Film) => during(f, -0.06, CLEAR[f.kind!]), covers = (f: Film) => stretch(f).reduce((s, q) => s + q.cover, 0) / stretch(f).length, opens = (f: Film) => Math.min(...stretch(f).map((q) => q.open)), air = (f: Film) => Math.min(...stretch(f).map((q) => q.air)), fore = (f: Film) => Math.min(...stretch(f).map((q) => q.fore));
/** s that hand hangs in front of his chest as if it were nailed to it, slower than 0.8 m/s, at the longest; and m it gets on around the ball */
const nailed = (f: Film) => { let most = 0, n = 0; const q = during(f, -0.12, LAND[f.kind!] - hit(f)); for (let i = 1; i < q.length; i++) { n = far(q[i].hand, q[i - 1].hand) / DT < 0.8 ? n + 1 : 0; most = Math.max(most, n); } return most * DT; }, goes = (f: Film) => far(at(f, -0.1).hand, at(f, 0.1).hand);
/** degrees that arm sweeps from the leap to the turf, seen from his chest: out, and round into the brace. A windmill goes all the way round */
const sweeps = (f: Film) => { const q = during(f, -0.12, DOWN[f.kind!] - hit(f)), v = (x: Shot) => new V3().fromArray(x.way); let l = 0; for (let i = 1; i < q.length; i++) l += angle(v(q[i]), v(q[i - 1])); return l; };
const pace = (f: Film) => { const q = during(f, -0.15, UP[f.kind!] - hit(f)); return Math.max(...q.slice(1).map((x, i) => far(x.hand, q[i].hand) / DT)); }, jolt = (f: Film) => { const q = during(f, -0.1, DOWN[f.kind!] - hit(f)); return Math.max(...q.slice(2).map((x, i) => far(x.hand.map((v, c) => v - 2 * q[i + 1].hand[c] + q[i].hand[c]), [0, 0, 0]) / DT)); };
const LIMIT: Record<Kind, { open: number; nailed: number; goes: number; air: number; fore: number }> = { low: { open: 0.02, nailed: 0.12, goes: 0.3, air: 0.25, fore: 0.1 }, mid: { open: 0.04, nailed: 0.12, goes: 0.14, air: 0.22, fore: 0.1 }, top: { open: 0.15, nailed: 0.13, goes: 0.09, air: 0.28, fore: 0.18 } };
for (const k of KINDS) {
  const A = now.filter((f) => f.kind === k), B = was.filter((f) => f.kind === k), L = LIMIT[k]; console.log(`\n  ${k.toUpperCase()}, ${A.length} flights (before -> now)`); if (!A.length) { ok('there are some', false); continue; }
  ok('its glove is clear of shirt and shorts from the front: in front of them, mean', A.reduce((s, f) => s + covers(f), 0) / A.length < 0.06, `${part(B.reduce((s, f) => s + covers(f), 0) / B.length)} -> ${part(A.reduce((s, f) => s + covers(f), 0) / A.length)}`);
  ok('there is open air between it and his outline, median', many(A, opens) > L.open && many(A, opens) > many(B, opens) + 0.02, `${cm(many(B, opens))} -> ${cm(many(A, opens))}`);
  ok('nothing of it touches him in the stretch: glove / forearm to skin, least', many(A, air, 0) > L.air && many(A, fore, 0) > L.fore, `${cm(many(B, air, 0))} / ${cm(many(B, fore, 0))} -> ${cm(many(A, air, 0))} / ${cm(many(A, fore, 0))}`);
  ok('it does not hang there frozen, median / longest', many(A, nailed) < L.nailed && many(A, nailed, 1) < 0.2, `${sec(many(B, nailed))} / ${sec(many(B, nailed, 1))} -> ${sec(many(A, nailed))} / ${sec(many(A, nailed, 1))}`);
  ok('it goes on around the ball, median', many(A, goes) > L.goes, `${cm(many(B, goes))} -> ${cm(many(A, goes))}`);
  ok('but it is no windmill: how far it sweeps until he is down, median / most', many(A, sweeps, 1) < 240, `${deg(many(B, sweeps))} / ${deg(many(B, sweeps, 1))} -> ${deg(many(A, sweeps))} / ${deg(many(A, sweeps, 1))}`);
  ok('its elbow is bent, neither stiff nor folded, median / least / most', many(A, (f) => at(f, 0).bend) > 40 && many(A, (f) => at(f, 0).bend) < 62 && many(A, (f) => Math.min(...during(f, -0.1, CLEAR[k]).map((q) => q.bend)), 0) > 32 && many(A, (f) => Math.max(...during(f, -0.1, CLEAR[k]).map((q) => q.bend)), 1) < 90, `${deg(many(A, (f) => at(f, 0).bend))} / ${deg(many(A, (f) => Math.min(...during(f, -0.1, CLEAR[k]).map((q) => q.bend)), 0))} / ${deg(many(A, (f) => Math.max(...during(f, -0.1, CLEAR[k]).map((q) => q.bend)), 1))}`);
  ok('its wrist does not break before he is down, most', many(A, (f) => Math.max(...during(f, -0.1, CLEAR[k]).map((q) => q.wrist)), 1) < 45, deg(many(A, (f) => Math.max(...during(f, -0.1, CLEAR[k]).map((q) => q.wrist)), 1)));
  ok('the two arms are not parallel: forearms / whole arms around the ball, least', many(A, (f) => Math.min(...during(f, -0.05, 0.08).map((q) => q.parted)), 0) > 22 && many(A, (f) => Math.min(...during(f, -0.05, 0.08).map((q) => q.arms)), 0) > 30, `${deg(many(A, (f) => Math.min(...during(f, -0.05, 0.08).map((q) => q.parted)), 0))} / ${deg(many(A, (f) => Math.min(...during(f, -0.05, 0.08).map((q) => q.arms)), 0))}`);
  ok('it stays away from his face, least', many(A, (f) => Math.min(...during(f, -0.15, DOWN[k] - hit(f)).map((q) => q.face)), 0) > 0.2, cm(many(A, (f) => Math.min(...during(f, -0.15, DOWN[k] - hit(f)).map((q) => q.face)), 0)));
  ok('no jump in it: fastest, and the most its pace changes in one picture', many(A, pace, 1) < 12 && many(A, jolt, 1) < Math.max(2.6, many(B, jolt, 1) + 0.6), `${many(B, pace, 1).toFixed(1)} -> ${many(A, pace, 1).toFixed(1)} m/s, ${many(B, jolt, 1).toFixed(1)} -> ${many(A, jolt, 1).toFixed(1)} m/s`);
}
console.log('\n  The control, and what has to stay');
{ const B = was.filter((f) => f.kind !== 'low'), C = was.filter((f) => f.kind !== 'top'); ok('the control shows what was wrong: frozen in the air, the glove in front of him', many(B, nailed) > 0.14 && many(B, goes) < 0.1 && C.reduce((s, f) => s + covers(f), 0) / C.length > 0.3, `${sec(many(B, nailed))}, ${cm(many(B, goes))}, ${part(C.reduce((s, f) => s + covers(f), 0) / C.length)}`); }
{ const same = (g: (q: Shot) => number[], a: number, b: (f: Film) => number) => Math.max(...now.map((f, i) => Math.max(...f.shots.map((q, j) => (q.u >= a && q.u <= b(f) ? far(g(q), g(was[i].shots[j])) : 0))))), t = [same((q) => q.rest, -1, () => 9), same((q) => q.lead, -1, () => 9)]; ok('trunk and legs, and the arm that reaches, are where they were all the time', t[0] < 0.002 && t[1] < 0.01, `${cm(t[0])} / ${cm(t[1])}`);
  const lies = same((q) => q.wristAt, 0, () => -1) || Math.max(...now.map((f, i) => far(at(f, UP[f.kind!] - hit(f) - 0.02).wristAt, at(was[i], UP[f.kind!] - hit(f) - 0.02).wristAt))); ok('and that arm breaks his fall on the same spot', lies < 0.03, cm(lies)); }
{ const VIEWS: [Kind, number[]][] = [['top', [16, -1, 3.7, 2.3, 31]], ['mid', [14, -3, 3.72, 1.27, 29]], ['low', [15, 1.2, -3.61, 0.28, 30]]], bits: string[] = []; let good = true; for (const [k, v] of VIEWS) for (const e of [0, 1] as const) { const go = filmed(...(v as [number, number, number, number, number]), e, 1), a = film(go), b = film(go, 1, true); good &&= a.kind === k && a.vain && a.path === b.path && covers(a) < 0.06 && nailed(a) < 0.15 && opens(a) > opens(b); if (!e) bits.push(`${k} ${cm(opens(b))} -> ${cm(opens(a))}`); } ok('the three shots it was drawn for, at both ends: open air', good, bits.join(', ')); }
{ const slow = cases.filter((_, i) => i % 4 === 0).map((c, i) => { const f = film(random(c), 3), a = now[i * 4]; return Math.max(...[-0.05, 0.05, 0.15].map((u) => far(at(f, u).hand, at(a, u).hand))); }); ok('the same arm in slow motion, median / most', pick(slow) < 0.03 && pick(slow, 1) < 0.1, `${cm(pick(slow))} / ${cm(pick(slow, 1))}`); }
{ const twice = cases.filter((_, i) => i % 6 === 0).map((c, i) => { const f = film(random(c)), a = now[i * 6]; return Math.max(...f.shots.map((q, j) => Math.max(far(q.wristAt, a.shots[j].wristAt), far(q.rest, a.shots[j].rest)))); }); ok('and the very same in every replay', Math.max(...twice) < 1e-9, cm(Math.max(...twice))); }

// ------------------------------------------------------------------ 3. the match
console.log('\n3. The match does not notice');
ok('ball, keeper and random numbers are the same with it, with the control and with nobody looking', now.every((f, i) => f.path === blank[i].path && f.path === was[i].path), `${now.length} flights`);
{ const a = saves.map((c) => film(random(c))), b = saves.map((c) => film(random(c), 1, true)), same = a.filter((f, i) => f.path === b[i].path && f.bones.length > 0 && f.bones === b[i].bones && !f.shots.length); ok('every bone of a save is what it was, bit by bit', a.length >= 40 && same.length === a.length, `${same.length} of ${a.length}, one glove alone in ${a.filter((f) => f.out === 'tip').length}`); }
console.log(bad ? `\n${bad} FAILED, ${((Date.now() - T0) / 1000).toFixed(0)} s` : `\nall within limits, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
