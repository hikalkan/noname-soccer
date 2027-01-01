// node tools/keeperreach.ts [flights per kind and side] - a keeper flies after a ball he does not get: what his two arms do from the last of the stretch until he lies on the turf
// 1. the clips alone: the saves of one glove are what they were, key by key, and the vain flight still leaves, turns and lands like the one before it
// 2. real shots he flies after in vain, low, middle and high, to both sides, and those as well for which he has only a fifth of a second. Two controls fly after the same shots and have to fail: ESKİ = the arms as they were before,
//    İLK = the first way down they were given, with the forearm that balances him straight ahead like the other one and its hand at his throat. Neither of them lifts his shorts out of the turf
// 3. the match does not notice any of it, and no save is ever drawn like that
// What a vain flight has to be apart from that (legs, neck, palms, face) is in tools/vainflight.ts and tools/divechin.ts. Every limit is written here on purpose. The exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Save } from '../src/game/types.ts';
import { CLIPS, sampleClip } from '../src/player/clips.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { CH, mirrorPose, newPose, Rig, toPose, type Pose, type PoseKeys } from '../src/player/pose.ts';

const EACH = +(process.argv[2] ?? 10), W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, H = Math.SQRT1_2, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); };
const pick = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), cm = (x: number) => (x * 100).toFixed(1) + ' cm', deg = (x: number) => x.toFixed(0) + '°';

// ------------------------------------------------------------------ the real Actors with real bones, as in tools/vainflight.ts; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

type P = [number, number, number]; type Kind = 'low' | 'mid' | 'top'; type S = 'L' | 'R'; type Keys = [number, PoseKeys][];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: P) => hyp(...a), mid = (a: P, b: P, u: number): P => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], angle = (a: P, b: P) => Math.acos(clamp(dot(a, b) / (len(a) * len(b) || 1), -1, 1)) * DEG;
const KINDS: Kind[] = ['low', 'mid', 'top'], VAIN = /^gk_(low|mid|top)n(_M)?$/, NAME: Record<Kind, string> = { low: 'ALÇAK', mid: 'ORTA', top: 'YÜKSEK' };
/** s into the clip: he touches the turf, all of him is down and his hand with him, he begins to get up */
const LAND: Record<Kind, number> = { low: 0.45, mid: 0.81, top: 0.95 }, DOWN: Record<Kind, number> = { low: 0.54, mid: 0.81, top: 0.95 }, UP: Record<Kind, number> = { low: 0.62, mid: 0.96, top: 1.10 };
const JOINTS = ['hips', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'];

// ---- the cloth of his shorts, skinned as in tools/rise.ts: the balls a body is measured with (CONTACT in pose.ts) do not know how wide it is
const BIN = readFileSync(new URL('../public/assets/keeper.bin', import.meta.url)), buf = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length) as ArrayBuffer, BONES = PACK.keeper.bones as { n: string; j: P }[], lod = (n: string) => PACK.keeper['lod0.' + n] as { o: number; n: number };
const POS = new Float32Array(buf, lod('position').o, lod('position').n * 3), SI = new Uint8Array(buf, lod('skinIndex').o, lod('skinIndex').n * 4), SW = new Uint8Array(buf, lod('skinWeight').o, lod('skinWeight').n * 4), REGION = new Uint8Array(buf, lod('region').o, lod('region').n * 4);
/** the points of it: region 2, see cloth.ts */
const SHORTS = Array.from({ length: lod('position').n }, (_, i) => i).filter((i) => REGION[i * 4] === 2), ROW = new Float64Array(BONES.length * 4), _m = new THREE.Matrix4();
/** the lowest one, m over the turf */
const cloth = (G: Rig, sy: number) => {
  BONES.forEach(({ j }, b) => { const e = _m.makeRotationFromQuaternion(G.wq[b]).elements; ROW[b * 4] = e[1]; ROW[b * 4 + 1] = e[5]; ROW[b * 4 + 2] = e[9]; ROW[b * 4 + 3] = G.wp[b].y - e[1] * j[0] - e[5] * j[1] - e[9] * j[2]; });
  let lo = 9; for (const i of SHORTS) { let y = 0; for (let k = 0; k < 4; k++) { const w = SW[i * 4 + k], b = SI[i * 4 + k] * 4; if (w) y += (w / 255) * (ROW[b] * POS[i * 3] + ROW[b + 1] * POS[i * 3 + 1] + ROW[b + 2] * POS[i * 3 + 2] + ROW[b + 3]); } if (y < lo) lo = y; } return lo * sy;
};

// ------------------------------------------------------------------ 1. the clips
/** the vain flights up to the turf as they were before the arms got a way of their own down to it. The middle and the high one still carry the saves of one glove: whoever means to change those changes them here as well */
const CROUCH: PoseKeys = { thF: 50, shF: 84, ftF: -32, thA: 15, thT: 14, pitch: 22, spF: 10, chF: 6, nkF: -10, hdF: -18, arF: 50, arA: 40, arT: -40, foF: 70, foT: 50, haF: -14 }, BEFORE: Record<Kind, Keys> = {
  low: [[0, CROUCH],
    [0.12, { pitch: 28, roll: 16, thFL: 62, shFL: 98, thAL: 22, thFR: 34, shFR: 50, thAR: 20, ftFR: 12, spS: 2, chS: -2, arFL: 44, arAL: 36, arTL: -26, foFL: 50, foTL: 4, arFR: 38, arAR: 32, arTR: -30, foFR: 66, foTR: 26, hdF: -14, lift: -0.08 }],
    [0.24, { pitch: 20, roll: 48, thFL: 46, shFL: 74, thAL: 14, thFR: 50, shFR: 78, thAR: 16, ftFR: 26, spF: 4, chF: 1, spS: 4, chS: 2, chT: -2, clUL: 7, arFL: 100, arAL: 34, arTL: -24, foFL: 38, foTL: -26, haFL: -20, arFR: 28, arAR: 22, arTR: -28, foFR: 62, foTR: 8, lift: -0.16 }],
    [0.36, { pitch: 11, roll: 80, thFL: -12, shFL: 20, ftFL: 40, thAL: 3, thFR: 76, shFR: 100, thAR: 14, ftFR: 28, spF: -2, chF: -4, spS: 6, chS: 5, spT: -3, chT: -5, clUL: 14, clUR: 2, arFL: 150, arAL: 14, foFL: 12, foTL: -46, haFL: -28, fiL: -24, arFR: 22, arAR: 12, arTR: -26, foFR: 56, foTR: -12, haFR: -14, lift: 0.01 }],
    [0.45, { roll: 88, lift: 0, thFL: 4, shFL: 42, thFR: 58, shFR: 80, thAR: 8, spF: 4, chF: 0, spS: 0, chS: 0, chT: -6, hdF: -8, clUL: 8, clUR: 0, arFL: 134, arAL: 14, arTL: -42, foFL: 26, foTL: -64, haFL: -16, fiL: -6, arFR: 44, arAR: 10, arTR: -18, foFR: 50, foTR: -20 }],
    [0.54, { thFL: 34, shFL: 68, thFR: 66, shFR: 84, thAR: 0, spF: 8, chF: 3, spT: -2, chT: -4, clUL: 3, arFL: 116, arAL: 8, arTL: -56, foFL: 36, foTL: -76, haFL: -8, fiL: 0, arFR: 62, arAR: 8, arTR: -10, foFR: 42, foTR: -28, haFR: -20 }]],
  mid: [[0, CROUCH],
    [0.14, { pitch: 26, roll: 12, thFL: 68, shFL: 106, thAL: 22, thFR: 30, shFR: 42, thAR: 18, ftFR: 14, spS: -1, chS: -3, arFL: 22, arAL: 36, arTL: -26, foFL: 54, foTL: 10, arFR: 32, arAR: 32, arTR: -30, foFR: 66, foTR: 24, hdF: -16, lift: -0.09 }],
    [0.28, { pitch: 10, roll: 40, thFL: 8, shFL: 14, ftFL: 38, thAL: 14, thFR: 80, shFR: 104, thAR: 10, ftFR: 20, spF: 4, chF: 0, spS: 4, chS: 4, spT: -2, chT: -4, clUL: 8, arFL: 100, arAL: 42, arTL: -22, foFL: 44, foTL: -20, haFL: -20, arFR: 14, arAR: 30, arTR: -24, foFR: 60, foTR: 6, lift: 0.14 }],
    [0.43, { pitch: 2, roll: 70, thFL: -16, shFL: 14, ftFL: 42, thAL: 2, thFR: 70, shFR: 94, thAR: 18, ftFR: 28, spF: -4, chF: -6, spS: 8, chS: 7, spT: -3, chT: -6, nkS: 4, clUL: 16, clUR: 2, arFL: 156, arAL: 14, arTL: -18, foFL: 10, foTL: -40, haFL: -28, fiL: -24, arFR: 6, arAR: 28, arTR: -22, foFR: 54, foTR: -10, haFR: -10, lift: 0.50 }],
    [0.55, { roll: 77, lift: 0.43, thFL: -12, shFL: 28, thFR: 48, shFR: 70, thAR: 22, spF: 0, chF: -3, spS: 3, chS: 2, spT: -5, chT: -9, clUL: 10, arFL: 142, arAL: 20, arTL: -30, foFL: 24, foTL: -54, haFL: -16, fiL: -6, arFR: 20, arAR: 22, foFR: 54, foTR: -16 }],
    [0.65, { roll: 83, lift: 0.27, thFL: 2, shFL: 48, thFR: 36, shFR: 50, thAR: 14, spF: 6, chF: 1, spS: -4, chS: -3, nkS: 0, clUL: 4, arFL: 126, arAL: 18, arTL: -44, foFL: 36, foTL: -68, haFL: -12, fiL: 0, arFR: 38, arAR: 15, arTR: -18, foFR: 52, foTR: -20 }],
    [0.75, { roll: 87, lift: 0.04, thFL: 16, shFL: 52, thFR: 44, shFR: 64, thAR: 4, spT: -3, chT: -6, arFL: 111, arAL: 10, arTL: -54, foFL: 36, foTL: -75, haFL: -8, arFR: 57, arAR: 9, arTR: -12, foFR: 44, foTR: -26, haFR: -18 }],
    [0.81, { roll: 90, lift: 0, thFR: 60, shFR: 86, thAR: -6, spF: 10, chF: 4, spS: 0, chS: 0, nkS: -6, clU: 0, arFL: 106, arAL: 8, arTL: -56, foFL: 32, foTL: -76, arFR: 64, arAR: 7, arTR: -10, foFR: 40, foTR: -28 }]],
  top: [[0, CROUCH],
    [0.15, { pitch: 22, roll: 8, thFL: 70, shFL: 110, thAL: 18, thFR: 34, shFR: 50, thAR: 14, ftFR: 12, spS: 0, chS: -3, arFL: 26, arAL: 38, arTL: -34, foFL: 62, foTL: 10, arFR: 8, arAR: 32, arTR: -22, foFR: 50, foTR: 12, hdF: -24, lift: -0.10 }],
    [0.29, { pitch: 2, roll: 28, thFL: 0, shFL: 6, ftFL: 40, thAL: 10, thFR: 88, shFR: 108, thAR: 8, ftFR: 20, spF: 2, chF: -2, spS: 4, chS: 4, chT: 4, clUR: 8, clUL: 3, arFR: 112, arAR: 30, arTR: -20, foFR: 46, foTR: -18, haFR: -20, arFL: 20, arAL: 42, arTL: -36, foFL: 60, foTL: -36, haFL: -18, lift: 0.26, hdF: -26 }],
    [0.47, { pitch: -4, roll: 52, thFL: -20, shFL: 18, ftFL: 42, thAL: 0, thFR: 66, shFR: 102, thAR: 18, ftFR: 30, spF: -4, chF: -8, spS: 10, chS: 8, spT: 3, chT: 8, nkS: 4, clUR: 17, clUL: 4, arFR: 164, arAR: 12, arTR: -18, foFR: 10, foTR: -40, haFR: -28, fiR: -24, arFL: 12, arAL: 42, arTL: -38, foFL: 56, foTL: -68, haFL: -24, lift: 0.94 }],
    [0.62, { roll: 66, lift: 0.83, thFL: -14, shFL: 36, thFR: 46, shFR: 76, thAR: 24, spF: 0, chF: -4, spS: 4, chS: 3, spT: 0, chT: 0, clUR: 10, arFR: 142, arAR: 25, foFR: 28, foTR: -34, haFR: -12, fiR: -6, arFL: 36, arAL: 38, arTL: -42, foFL: 54, foTL: -72, haFL: -20 }],
    [0.75, { roll: 77, lift: 0.54, thFL: 0, shFL: 48, thFR: 34, shFR: 54, thAR: 18, spF: 5, chF: 0, spS: -2, chS: -2, spT: -3, chT: -6, nkS: 0, clU: 3, arFR: 96, arAR: 14, foFR: 54, foTR: -30, fiR: 0, arFL: 66, arAL: 28, arTL: -48, foFL: 46, foTL: -74, haFL: -14 }],
    [0.88, { roll: 85, lift: 0.08, thFL: 16, shFL: 52, thFR: 44, shFR: 62, thAR: 6, spS: -3, chS: -2, arFR: 76, arAR: 11, arTR: -12, foFR: 46, haFR: -18, arFL: 92, arAL: 14, arTL: -54, foFL: 38, foTL: -76, haFL: -10 }],
    [0.95, { roll: 90, lift: 0, thFR: 60, shFR: 86, thAR: -6, spF: 10, chF: 4, spS: 0, chS: 0, nkS: -6, clU: 0, arFR: 67, arAR: 9, arTR: -10, foFR: 40, arFL: 104, arAL: 8, arTL: -56, foFL: 32, haFL: -8 }]],
};
/** what the glove at the ball does in the saves, and how his arms lay after all of these flights */
const TIPS: Record<'mid' | 'top', Record<number, PoseKeys>> = {
  mid: { 0.14: { arTL: -36, foTL: 22 }, 0.28: { arTL: -36, foTL: -6, haFL: -34 }, 0.43: { arTL: -36, foTL: -22, haFL: -42, hdF: -12, nkS: -6, hdS: -6 }, 0.55: { arFL: 150, arAL: 24, arTL: -36, foFL: 8, foTL: -30, haFL: 10, fiL: -18 }, 0.65: { hdS: 0 } },
  top: { 0.15: { arTR: -36, foTR: 24 }, 0.29: { arTR: -36, foTR: -4, haFR: -34, hdF: -20 }, 0.47: { arAR: 24, arTR: -36, foTR: -22, haFR: -42, hdF: -14 }, 0.62: { arFR: 150, arAR: 22, foFR: 12, foTR: -28, haFR: 10, fiR: -18 }, 0.75: { arTR: -18, haFR: -14 } },
}, LAY: PoseKeys = { arFL: 104, arAL: 10, foFL: 26, arFR: 66, arAR: 6, foFR: 34, haFL: -10, haFR: -20 };
const chain = (keys: Keys) => { let p = newPose(); return keys.map(([, k]) => (p = toPose(k, p))); }, same = (a: Pose, b: Pose) => a.every((x, i) => x === b[i]);
/** the vain flights as they were, to be put in place of those of today */
const OLD: Record<string, (typeof CLIPS)[string]> = {}; for (const k of KINDS) {
  const c = CLIPS[`gk_${k}n`], f = chain(BEFORE[k]), n = f.length, poses = c.k.map((p, i) => (i < n ? f[i] : i === n ? toPose({ ...LAY, clU: 0, clF: 0, fi: 0, nkS: -10, hdT: 0, arTL: -56, foTL: -76, arTR: -10, foTR: -28 }, p) : p)); OLD[c.name] = { ...c, k: poses }; OLD[c.name + '_M'] = { ...CLIPS[c.name + '_M'], k: poses.map((p) => mirrorPose(p)) };
}
/** İLK: what the upper arm did then, by the time of the key, and last of all as he lay there. Everything else is as today, but for his head: that one was held up from the turf */
const ARM = ['arFR', 'arAR', 'arTR', 'foFR', 'foTR', 'haFR'], LAID = [76, -38, -36, 34, -4, -50], FIRST: Record<Kind, Record<number, number[]>> = {
  low: { 0.12: [44, 32, -30, 66, 26, -14], 0.24: [48, 22, -28, 58, 4, -14], 0.36: [54, 12, -28, 50, -4, -18], 0.45: [64, -12, -33, 42, -4, -34], 0.54: [76, -37, -36, 34, -4, -48] },
  mid: { 0.14: [42, 34, -30, 66, 24, -14], 0.28: [38, 28, -28, 56, 0, -14], 0.43: [38, 22, -28, 50, -4, -14], 0.55: [48, 14, -30, 48, -4, -14], 0.65: [62, -2, -32, 42, -4, -26], 0.75: [72, -22, -34, 38, -4, -42], 0.81: [76, -38, -36, 34, -4, -48] },
  top: { 0.75: [124, 4, -24, 42, -18, -20], 0.88: [86, -20, -34, 38, -4, -42], 0.95: [76, -38, -36, 34, -4, -48] },
}, TRIED: typeof OLD = {}; for (const k of KINDS) {
  const c = CLIPS[`gk_${k}n`], n = BEFORE[k].length, poses = c.k.map((p, i) => { const arm = i < n ? FIRST[k][BEFORE[k][i][0]] : i === n ? LAID : undefined; return arm ? toPose({ ...Object.fromEntries(ARM.map((a, j) => [a, arm[j]])), ...(i === n ? { nkS: -10, hdT: 0, clUR: 0 } : i === n - 1 ? { nkS: k === 'low' ? 0 : -6, hdT: 0 } : {}) } as PoseKeys, p) : p; });
  TRIED[c.name] = { ...c, k: poses }; TRIED[c.name + '_M'] = { ...CLIPS[c.name + '_M'], k: poses.map((p) => mirrorPose(p)) };
}
type Arms = 'now' | 'before' | 'first'; const SETS: Record<Arms, typeof OLD> = { now: {}, before: OLD, first: TRIED };
{
  console.log('1. Klipler'); const wrong: string[] = [], drift: string[] = [], skew: string[] = [], left: string[] = [], a = newPose(), b = newPose();
  for (const k of ['mid', 'top'] as const) {
    const c = CLIPS[`gk_${k}t`], m = CLIPS[`gk_${k}t_M`], keys = chain(BEFORE[k].map(([t, p]): [number, PoseKeys] => [t, { ...p, ...TIPS[k][t] }])), lies = c.k[keys.length]; keys.forEach((p, i) => { if (c.t[i] !== BEFORE[k][i][0] || !same(c.k[i], p) || !same(m.k[i], mirrorPose(p))) wrong.push(`${c.name} ${BEFORE[k][i][0]}`); });
    for (const n in LAY) if (lies[CH[n]] !== (LAY as any)[n]) wrong.push(`${c.name} yerde ${n}`); if (c.k.some((p) => p[CH.clFL] || p[CH.clFR])) wrong.push(`${c.name} clF`);
  }
  for (const k of KINDS) {
    const n = CLIPS[`gk_${k}n`], o = OLD[n.name]; if (BEFORE[k].some(([t], i) => n.t[i] !== t)) drift.push(k + ' anahtarları');
    for (let t = 0; t <= n.dur; t += 0.01) { sampleClip(n, t, a); sampleClip(o, t, b); if (['roll', 'pitch', 'yaw', 'lift', 'x', 'y', 'z'].some((c) => Math.abs(a[CH[c]] - b[CH[c]]) > 1e-3)) { drift.push(`${k} ${t.toFixed(2)}`); break; } sampleClip(CLIPS[n.name + '_M'], t, b); if (!mirrorPose(a).every((v, i) => Math.abs(v - b[i]) < 1e-3)) { skew.push(`${k} ${t.toFixed(2)}`); break; } }
    const e = n.k[n.k.length - 1], x = CLIPS[`gk_${k}x`].k.at(-1)!, more = Object.keys(CH).filter((c) => Math.abs(e[CH[c]] - x[CH[c]]) > 1e-3); if (more.length) left.push(`${k} ${more}`);
  }
  ok('tek eldivenle kurtarışlar bire bir eskisi gibi, iki yanda', !wrong.length, wrong.slice(0, 5).join(', ')); ok('boşa uçuş aynı anlarda ayrılıyor, aynı dönüyor ve iniyor', !drift.length, drift.join(', ')); ok('sol ve sağ tam ayna', !skew.length, skew.join(', ')); ok('kalkınca omuzda ve kolda bir şey kalmıyor', !left.length, left.join(', '));
}

// ------------------------------------------------------------------ 2. real shots
interface Case { n: number; dist: number; z0: number; y: number; z: number; v: number; off: number; tall: number }
/** one picture. `u` = seconds of the clip after the ball is by him, `up` and `ahead` = along his trunk towards his head, and where his chest looks, `trunk` = the lowest point of his trunk and head, `low` = of all of him, `shorts` = of their cloth from the ball on, m over the turf */
interface Shot { step: number; u: number; clip: string; J: Record<string, P>; tip: Record<S, P>; palm: Record<S, P>; skull: P; up: P; ahead: P; trunk: number; low: number; shorts: number; ball: P; long: boolean }
interface Film { c: Case; kind: Kind | null; M: boolean; vain: boolean; save: Save | null; shots: Shot[]; path: string; end: string }
/** When the arm let go of the ball before: 0.01 to 0.12 s after it. The same share of the way in the seconds of today, see LONG in body.ts */
const early = (t: number) => (t > -0.01 ? t : -0.26 + (t + 0.12) * (0.18 / 0.11));
/** `arms` = the same shot with the arms of before, or with those of the first try, `pics` = pictures for every step, 0 = nobody looks on */
function film(c: Case, pics = 1, arms: Arms = 'now'): Film {
  const old = arms === 'before', kept: typeof OLD = {}; for (const n in SETS[arms]) { kept[n] = CLIPS[n]; CLIPS[n] = SETS[arms][n]; }
  R = new Rng(500 + c.n); const D = new Rng(900 + c.n), t = (c.n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.76, seed: 4000 + c.n, human: false }, [0.8, 0.8]), g = s.gk(t), by = s.mates(1 - t)[9], d = s.dir[t], b = s.ball, I = newInput(), v = new V3(), q = new THREE.Quaternion();
  for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1; s.wet = (c.n >> 1) & 1; const L = hyp(c.dist, c.z0), o = Math.min(3.4, 0.9 + L * 0.1), A: any = pics ? new Actors(s, TEAM, TEAM) : null, a = A?.a[g.id];
  Object.assign(g, { x: d * ((c.dist / L) * o - F.HX), z: (c.z0 / L) * o + c.off, face: Math.atan2(d * (c.dist - (c.dist / L) * o), c.z0 * (1 - o / L)), react: D.range(0.1, 0.19), vz: 0 }); Object.assign(by, { x: d * (c.dist + 0.5 - F.HX), z: c.z0, cool: 2 }); s.putBall(d * (c.dist - F.HX), c.z0); b.last = by; b.lastTeam = by.team;
  let long = false; /* one and the same cue goes round all of them: what it said to him has to be written down when he gets it */ if (a) { if (arms !== 'now') a.hem = () => {}; const go = a.update.bind(a); a.update = (dt: number, C: any, T: number) => { long = !!C.hit?.long; if (old && long) C.hit.dt = early(C.hit.dt); go(dt, C, T); }; a.view.root.scale.multiplyScalar(c.tall); A.sync(true); for (let i = 0; i < 45; i++) { s.now -= DT; A.prev(); A.update(DT, 1, CAM, i * DT, 900); s.now += DT; } }
  (s as any).launch(-d * F.HX, c.y, c.z, hyp(c.dist, c.z - c.z0) / c.v); s.sinceKick = 0; b.shot = { by, t: 0, on: false, fine: false, dist: c.dist, pen: false }; s.lastShot = { by, t: s.now };
  const f: Film = { c, kind: null, M: false, vain: false, save: null, shots: [], path: '', end: '' }; let over = 170; for (let i = 0; i < over; i++) {
    A?.prev(); s.step(DT, I); for (const e of s.events) if (e.e === 'goal' || e.e === 'save' || e.e === 'post') f.end ||= e.e; s.events.length = 0; if (g.save && !f.save) { const k = g.save; f.save = k; f.vain = k.out === 'miss'; f.M = g.clip.endsWith('_M'); if (k.kind === 'low' || k.kind === 'mid' || k.kind === 'top') f.kind = k.kind; over = Math.min(over, i + Math.ceil((k.land + 0.5) * 60)); } f.path += [b.x, b.y, b.z, g.x, g.z, g.face, g.state, s.rng.s].join() + ';'; if (!A) continue;
    for (let j = 1; j <= pics; j++) {
      A.update(DT / pics, j / pics, CAM, (i - 1 + j / pics) * DT, 900); const G: Rig = a.view.rig, r = a.view.root, co = Math.cos(r.rotation.y), si = Math.sin(r.rotation.y), at = (n: string, x = 0, y = 0, z = 0): P => { A.joint(a, G.idx[n], v, x, y, z); return [v.x, v.y, v.z]; }, way = (n: string, x: number, y: number, z: number): P => { v.set(x, y, z).applyQuaternion(q.copy(G.wq[G.idx[n]])); return [v.x * co + v.z * si, v.y, v.z * co - v.x * si]; };
      const clip = a.clip as string, u = VAIN.test(clip) ? a.ct - CLIPS[clip].hit : NaN; f.shots.push({ step: i, u, clip, shorts: u > -0.02 ? cloth(G, r.scale.y) : 9, J: Object.fromEntries(JOINTS.map((n) => [n, at(n)])), tip: { L: at('handL', 0.11, -0.11), R: at('handR', -0.11, -0.11) }, palm: { L: way('handL', -H, -H, 0), R: way('handR', H, -H, 0) }, skull: at('head', 0, 0.12, 0), up: way('chest', 0, 1, 0), ahead: way('chest', 0, 0, 1), trunk: G.lowest(1) * r.scale.y, low: G.lowest(7) * r.scale.y, ball: [A.ball.x, A.ball.y, A.ball.z], long });
    }
  }
  Object.assign(CLIPS, kept); return f;
}
/** he has less than a quarter of a second for it: most of the goals of a real match are like that */
const QUICK = 0.25, quick = (f: Film) => f.save!.hit < QUICK;
const cases: Case[] = [], missed: Film[] = [], reached: Case[] = [], count: Record<string, number> = {}, full = () => KINDS.every((k) => ['sol', 'sağ'].every((m) => ['', ' kısa'].every((q) => (count[`${k} ${m}${q}`] ?? 0) >= EACH))); {
  const D = new Rng(57); for (let n = 10; n < 7000 && !(full() && reached.length >= 40); n++) {
    const close = n % 2 > 0, c: Case = { n: n >> 1 /* whose goal it is must not hang on how close he is */, dist: close ? D.range(7, 13) : D.range(8, 22), z0: D.range(-10, 10), y: D.next() < 0.34 ? D.range(0.13, 0.6) : D.range(0.6, 2.5), z: D.range(-3.9, 3.9), v: close ? D.range(24, 33) : D.range(18, 33), off: D.range(-0.5, 0.5), tall: D.range(0.92, 1.08) }, f = film(c, 0); if (!f.kind) continue; if (!f.vain) { if (reached.length < 40) reached.push(c); continue; }
    if (f.save!.hit < 0.15) continue; const k = `${f.kind} ${f.M ? 'sağ' : 'sol'}${quick(f) ? ' kısa' : ''}`; if ((count[k] ?? 0) >= EACH) continue; count[k] = (count[k] ?? 0) + 1; cases.push(c); missed.push(f);
  }
}
const now = cases.map((c) => film(c)), was = cases.map((c) => film(c, 1, 'before')), first = cases.map((c) => film(c, 1, 'first')), hurried = now.filter(quick).length;
console.log(`\n2. ${cases.length} uçuş, ${now.filter((f) => f.end === 'goal').length} gol, ${hurried} tanesine çeyrek saniyeden az kalmış: ${Object.entries(count).map(([k, n]) => `${k} ${n}`).join(', ')}`);
ok('alçak, orta ve yüksek, iki yana, yeterince; kısa süreli de var', KINDS.every((k) => ['sol', 'sağ'].every((m) => (count[`${k} ${m}`] ?? 0) + (count[`${k} ${m} kısa`] ?? 0) >= Math.min(8, EACH))) && hurried >= Math.min(12, EACH), `her birinden en çok ${EACH}`);

/** the arm that goes for it, and the other one; the side he falls to */
const near = (f: Film): S => (f.M ? 'R' : 'L'), other = (s: S): S => (s === 'L' ? 'R' : 'L'), lead = (f: Film): S => (f.kind === 'top' ? other(near(f)) : near(f)), free = (f: Film): S => other(lead(f)), upper = (f: Film): S => other(near(f));
const hit = (f: Film) => CLIPS[`gk_${f.kind}n`].hit, at = (f: Film, u: number) => f.shots.reduce((m, q) => (Math.abs(q.u - u) < Math.abs(m.u - u) || Number.isNaN(m.u) ? q : m), f.shots[0]), during = (f: Film, a: number, b: number) => { const q = f.shots.filter((x) => x.u >= a && x.u <= b); return q.length ? q : [at(f, (a + b) / 2)]; };
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length, many = (a: Film[], g: (f: Film) => number, u = 0.5) => pick(a.map(g), u), bone = (q: Shot, a: string, b: string) => sub(q.J[b], q.J[a]), worst = (a: Film[], g: (f: Film) => number) => { const f = a.reduce((m, q) => (g(q) > g(m) ? q : m)); return `n=${f.c.n} ${f.kind} ${f.M ? 'sağ' : 'sol'}`; };
/** m the wrist that reaches is past the middle of his head, along his trunk, at least, from the ball on and as long as he holds the stretch */
const beyond = (f: Film) => Math.min(...during(f, 0, 0.12).map((q) => dot(sub(q.J['hand' + lead(f)], q.skull), q.up)));
/** degrees between that arm and his trunk, a moment later: an arm that swings down to the pitch leaves that line */
const swings = (f: Film) => mean(during(f, 0.1, 0.24).map((q) => angle(bone(q, 'arm' + lead(f), 'hand' + lead(f)), q.up)));
/** m from the wrist of the other arm to the hip on its own side, at least, around the ball */
const offHip = (f: Film) => Math.min(...during(f, -0.08, 0.1).map((q) => len(bone(q, 'thigh' + free(f), 'hand' + free(f)))));
/** m the shoulder that reaches is further up along his trunk than the other one */
const shrug = (f: Film) => mean(during(f, 0, 0.1).map((q) => dot(bone(q, 'arm' + free(f), 'arm' + lead(f)), q.up)));
/** he lies there and has not begun to get up: m the upper wrist is over the turf at most, and degrees its palm looks away from it */
const lying = (f: Film) => during(f, DOWN[f.kind!] - hit(f) + 0.04, UP[f.kind!] - hit(f)), hangs = (f: Film) => Math.max(...lying(f).map((q) => q.J['hand' + upper(f)][1])), turned = (f: Film) => mean(lying(f).map((q) => angle(q.palm[upper(f)], [0, -1, 0])));
/** and it comes down in front of his chest, not under it: m ahead of his upper shoulder */
const props = (f: Film) => mean(lying(f).map((q) => dot(bone(q, 'arm' + upper(f), 'hand' + upper(f)), q.ahead)));
/** degrees between his two forearms at least, from the ball until all of him is down: two arms that point the same way are a man who walks in his sleep */
const parted = (f: Film) => Math.min(...during(f, -0.02, DOWN[f.kind!] - hit(f)).map((q) => angle(bone(q, 'foreL', 'handL'), bone(q, 'foreR', 'handR'))));
/** How near the upper arm gets to his throat for somebody who looks at him from the front: m from the joint of his neck to forearm, hand and fingers, at least, without how far ahead of him they are. Until he gets up. In the high flight that arm comes
 *  from over his head and has to pass his face once, there it counts from just before he is down */
const throat = (f: Film) => { const s = upper(f), d = DOWN[f.kind!] - hit(f); return Math.min(...during(f, f.kind === 'top' ? d - 0.06 : -0.02, UP[f.kind!] - hit(f)).flatMap((q) => { const flat = (p: P): P => { const v = sub(p, q.J.neck), h = dot(v, q.ahead); return [v[0] - h * q.ahead[0], v[1] - h * q.ahead[1], v[2] - h * q.ahead[2]]; }, [e, w, t] = [q.J['fore' + s], q.J['hand' + s], q.tip[s]].map(flat); return ([[e, w], [w, t]] as [P, P][]).map(([a, b]) => { const g = sub(b, a); return len(mid(a, b, clamp(-dot(a, g) / (dot(g, g) || 1), 0, 1))); }); })); };
/** degrees an elbow is bent, and a wrist against its forearm */
const bend = (q: Shot, s: S) => angle(bone(q, 'arm' + s, 'fore' + s), bone(q, 'fore' + s, 'hand' + s)), wrist = (q: Shot, s: S) => angle(bone(q, 'fore' + s, 'hand' + s), sub(q.tip[s], q.J['hand' + s]));
/** That arm breaks his fall: its elbow opens from the ball on, as the hand looks for the turf (the high one is long at the ball, it has nothing to open), and when his weight is on it it gives way again, degrees */
const opens = (f: Film) => bend(at(f, 0), upper(f)) - Math.min(...during(f, 0.06, DOWN[f.kind!] - hit(f)).map((q) => bend(q, upper(f)))), gives = (f: Film) => bend(at(f, UP[f.kind!] - hit(f) - 0.02), upper(f)) - Math.min(...during(f, DOWN[f.kind!] - hit(f) - 0.08, UP[f.kind!] - hit(f) - 0.02).map((q) => bend(q, upper(f))));
/** degrees his head stands up from the line of his trunk as he lies there: nobody holds it up for nothing */
const upright = (f: Film) => mean(lying(f).map((q) => { const h = sub(q.skull, q.J.neck); return (Math.asin(clamp(h[1] / len(h), -1, 1)) - Math.asin(clamp(q.up[1], -1, 1))) * DEG; }));

for (const k of [...KINDS, null]) {
  const A = k ? now.filter((f) => f.kind === k) : now.filter(quick), B = k ? was.filter((f) => f.kind === k) : was.filter(quick), T = k ? first.filter((f) => f.kind === k) : first.filter(quick); console.log(`\n  ${k ? NAME[k] : 'KISA SÜRELİ'}, ${A.length} uçuş (eski -> yeni)`); if (!A.length) { ok('uçuş var', false); continue; }
  ok('topun ardından da uzanıyor: bileği başının ötesinde, ortanca', many(A, beyond) > 0.12 && many(A, beyond) > many(B, beyond) - 0.01, `${cm(many(B, beyond))} -> ${cm(many(A, beyond))}`);
  ok('uzanan kol sahaya doğru savrulmuyor: gövdeyle açısı, ortanca', many(A, swings) < 38 && many(A, swings) < many(B, swings) - 6, `${deg(many(B, swings))} -> ${deg(many(A, swings))}`);
  ok('öteki eldiven kalçaya yapışmıyor, ortanca / en az', many(A, offHip) > 0.42 && many(A, offHip, 0) > 0.3, `${cm(many(B, offHip))} -> ${cm(many(A, offHip))} / ${cm(many(A, offHip, 0))}`);
  ok('iki omuz farklı: uzanan kulağında, öteki aşağıda, ortanca', many(A, shrug) > 0.04 &&many(A, shrug) > many(B, shrug), `${cm(many(B, shrug))} -> ${cm(many(A, shrug))}`);
  ok('inince üstteki el yerde, ortanca / en yüksek', many(A, hangs) < 0.15 && many(A, hangs, 1) < 0.25 && many(A, hangs) < many(B, hangs) - 0.08, `${cm(many(B, hangs))} -> ${cm(many(A, hangs))} / ${cm(many(A, hangs, 1))}, ${worst(A, hangs)}`);
  ok('avcu çimde, gövdesinin önünde, ortanca', many(A, turned) < 50 && many(A, props) > 0.12, `${deg(many(B, turned))} -> ${deg(many(A, turned))}, ${cm(many(A, props))} önde`);
  ok('ön kollar yere kadar paralel değil, ortanca / en az', many(A, parted) > 35 && many(A, parted, 0) > 20, `ilk ${deg(many(T, parted))} / ${deg(many(T, parted, 0))} -> ${deg(many(A, parted))} / ${deg(many(A, parted, 0))}, ${worst(A, (f) => -parted(f))}`);
  ok('yeri ararken eli boğazına gelmiyor, önden bakınca, ortanca / en az', many(A, throat) > 0.22 && many(A, throat, 0) > 0.19, `ilk ${cm(many(T, throat))} -> ${cm(many(A, throat))} / ${cm(many(A, throat, 0))}, ${worst(A, (f) => -throat(f))}`);
  if (k && k !== 'top') ok('dirseği yere uzanırken açılıyor, ortanca', many(A, opens) > 6, deg(many(A, opens)));
  ok('ağırlığı binince dirseği yaylanıyor, ortanca', many(A, gives) > 4, `ilk ${deg(many(T, gives))} -> ${deg(many(A, gives))}`);
  { const most = (g: (q: Shot, s: S) => number) => many(A, (f) => Math.max(...during(f, -0.02, UP[f.kind!] - hit(f)).map((q) => g(q, upper(f)))), 1); ok('o dirsek ve bilek insan sınırında, en kötü', most(bend) < 120 && most(wrist) < 75, `${deg(most(bend))}, ${deg(most(wrist))}`); }
  ok('yatarken başı ilk hâlindeki kadar dik değil, ortanca', many(A, upright) < many(T, upright) - 2, `ilk ${deg(many(T, upright))} -> ${deg(many(A, upright))}`);
}
console.log('\n  Eskiye göre, aynı şutta');
{ const far = now.map((f, i) => (f.kind === 'mid' ? offHip(f) - offHip(was[i]) : NaN)).filter((x) => !Number.isNaN(x)); ok('ortada öteki eldiven kalçadan belirgin uzakta: ne kadar fazla, ortanca', pick(far) > 0.1, `+${cm(pick(far))}`); }
{ const less = now.map((f, i) => hangs(was[i]) - hangs(f)); ok('eskiden havada kalan el şimdi yerde: ne kadar aşağıda, ortanca / en az', many(was, hangs) > 0.25 && pick(less) > 0.25 && pick(less, 0) > 0.15, `-${cm(pick(less))} / -${cm(pick(less, 0))}`); }
{ const A = first.filter((f) => f.kind === 'mid'); ok('ölçü ilk denemedeki hataları görüyor: el boğazda, ön kollar yan yana', many(first, throat) < 0.19 && many(A, parted, 0) < many(now.filter((f) => f.kind === 'mid'), parted, 0), `${cm(many(first, throat))}, ${deg(many(A, parted, 0))}`); }

console.log('\n  Zemin, hareket, çeşitlilik ve iki yan');
{ const lies = (f: Film) => at(f, UP[f.kind!] - hit(f) - 0.02).trunk; ok('kalçası çimin üstünde yatıyor: ne içinde ne havada, en alçak / ortanca / %90', many(now, lies, 0) > -0.005 && many(now, lies) > 0.008 && many(now, lies, 0.9) < 0.08, `${cm(many(now, lies, 0))} / ${cm(many(now, lies))} / ${cm(many(now, lies, 0.9))}`); }
{ const deep = (f: Film) => Math.max(0, ...during(f, 0, UP[f.kind!] - hit(f)).map((q) => -q.low)); ok('kol, bacak ve gövde çime gömülmüyor, %90 / en kötü', many(now, deep, 0.9) < 0.04 && many(now, deep, 1) < 0.1, `${cm(many(was, deep, 0.9))} / ${cm(many(was, deep, 1))} -> ${cm(many(now, deep, 0.9))} / ${cm(many(now, deep, 1))}, ${worst(now, deep)}`); }
{ // the cloth itself: a finger's breadth of it may be in the grass. The knee that sees to that does not take the rest of him along
  const sunk = (f: Film) => Math.max(...during(f, 0, UP[f.kind!] - hit(f)).map((q) => -q.shorts)), lies = (f: Film) => at(f, UP[f.kind!] - hit(f) - 0.02).shorts;
  ok('şortunun paçası çime gömülmüyor, ortanca / %90 / en kötü', many(now, sunk) < 0.022 && many(now, sunk, 0.9) < 0.028 && many(now, sunk, 1) < 0.035 && many(now, sunk) < many(first, sunk) - 0.012, `ilk ${cm(many(first, sunk))} / ${cm(many(first, sunk, 1))} -> ${cm(many(now, sunk))} / ${cm(many(now, sunk, 0.9))} / ${cm(many(now, sunk, 1))}, ${worst(now, sunk)}`);
  ok('ama havada da durmuyor: yatarken en alçak yeri, ortanca / %90', many(now, lies) < 0.01 && many(now, lies, 0.9) < 0.03, `${cm(many(now, lies))} / ${cm(many(now, lies, 0.9))}`);
  const moved = now.map((f, i) => Math.max(...f.shots.map((q, j) => (q.u > -0.02 && q.u < UP[f.kind!] - hit(f) ? Math.max(...['hips', 'footL', 'footR'].map((n) => len(sub(q.J[n], first[i].shots[j].J[n])))) : 0)))); ok('bunun için kalçası ve ayakları yerinden oynamıyor, en kötü', pick(moved, 1) < 0.01, cm(pick(moved, 1)));
}
{ const pace = (f: Film) => { let m = 0; f.shots.forEach((q, i) => { const p = f.shots[i - 1]; if (p && q.u > 0 && q.u < UP[f.kind!] - hit(f)) for (const n of ['foreL', 'foreR', 'handL', 'handR']) m = Math.max(m, len(sub(sub(q.J[n], q.J.chest), sub(p.J[n], p.J.chest))) / DT); }); return m; }; ok('toptan sonra hiçbir kol sıçramıyor, %99', many(now, pace, 0.99) < 16, `${many(was, pace, 0.99).toFixed(1)} -> ${many(now, pace, 0.99).toFixed(1)} m/s, ${worst(now, pace)}`); }
{ // nobody flies twice in quite the same way, and nobody flies in quite another
  const lifted = (f: Film) => { const q = at(f, 0); return angle(bone(q, 'arm' + free(f), 'fore' + free(f)), q.up); }, wide = KINDS.map((k) => { const a = now.filter((f) => f.kind === k && !quick(f)); return many(a, lifted, 0.9) - many(a, lifted, 0.1); }); ok('dengeleyen kol her uçuşta biraz başka, %10 - %90', wide.every((x) => x > 3 && x < 40), wide.map(deg).join(', '));
  const twice = cases.filter((_, i) => i % 9 === 0).map((c, i) => { const a = now[i * 9], b = film(c); return Math.max(...a.shots.map((q, j) => Math.max(...JOINTS.map((n) => len(sub(q.J[n], b.shots[j].J[n])))))); }); ok('ama aynı uçuş her tekrarda aynı', Math.max(...twice) < 1e-3, cm(Math.max(...twice)));
}
{ // the ball goes by, it does not go through an arm more often than it did. Between two pictures it flies further than it is wide
  const through = (f: Film) => { for (let i = 1; i < f.shots.length; i++) { const p = f.shots[i - 1], q = f.shots[i]; if (!(p.u > -0.15 && q.u < 0.3)) continue; for (let j = 0; j < 8; j++) { const u = j / 8, B = mid(p.ball, q.ball, u); for (const s of ['L', 'R'] as S[]) for (const [x, y] of [[mid(p.J['arm' + s], q.J['arm' + s], u), mid(p.J['fore' + s], q.J['fore' + s], u)], [mid(p.J['fore' + s], q.J['fore' + s], u), mid(p.J['hand' + s], q.J['hand' + s], u)], [mid(p.J['hand' + s], q.J['hand' + s], u), mid(p.tip[s], q.tip[s], u)]] as [P, P][]) { const d = sub(y, x); if (len(sub(B, mid(x, y, clamp(dot(sub(B, x), d) / (dot(d, d) || 1), 0, 1)))) < F.BALL) return true; } } } return false; };
  const part = (a: Film[]) => (100 * a.filter(through).length) / a.length; ok('top kollarının içinden eskisinden sık geçmiyor', part(now) <= part(was) + 5, `${part(was).toFixed(0)}% -> ${part(now).toFixed(0)}%`);
}
{ // the same shot from the other side of the pitch, at the ball and on the turf
  const flip = (n: string) => n.replace(/[LR]$/, (c) => (c === 'L' ? 'R' : 'L')), air: number[] = [], turf: number[] = []; for (const [i, c] of cases.entries()) { const a = now[i], b = film({ ...c, z0: -c.z0, z: -c.z, off: -c.off }); if (b.kind !== a.kind || !b.vain || b.M === a.M || Math.abs(b.save!.hit - a.save!.hit) > 1e-3) continue; const gap = (u: number) => { const p = at(a, u), q = at(b, u); return Math.max(...JOINTS.slice(0, 10).map((n) => { const x = p.J[n], y = q.J[flip(n)]; return hyp(x[0] - y[0], x[1] - y[1], x[2] + y[2]); })); }; air.push(gap(0.1)); turf.push(gap(UP[a.kind!] - hit(a) - 0.04)); }
  ok('sola ve sağa aynı uçuş ve aynı iniş, ortanca', air.length > cases.length * 0.3 && pick(air) < 0.12 && pick(turf) < 0.12, `${cm(pick(air))} / ${cm(pick(turf))}, ${air.length} çift`);
}
{ const slow = cases.filter((_, i) => i % 3 === 0).map((c, i) => { const f = film(c, 3), p = at(now[i * 3], 0.1), q = f.shots.filter((x) => x.step === p.step).at(-1)!; return Math.max(...JOINTS.map((n) => len(sub(p.J[n], q.J[n])))); }); ok('ağır çekimde aynı uzanış, ortanca / %90', pick(slow) < 0.06 && pick(slow, 0.9) < 0.15, `${cm(pick(slow))} / ${cm(pick(slow, 0.9))}`); }

// ------------------------------------------------------------------ 3. the match
console.log('\n3. Oyuna dokunmuyor');
ok('top, kaleci ve rastgele sayılar çizimle ve çizimsiz aynı', now.every((f, i) => f.path === missed[i].path) && was.every((f, i) => f.path === missed[i].path) && first.every((f, i) => f.path === missed[i].path), `${now.length} uçuş`);
ok('boşa giden her uçuş böyle çiziliyor', now.every((f) => { const q = at(f, 0); return VAIN.test(q.clip) && q.long; }));
{ const saved = reached.map((c) => film(c)).filter((f) => f.end === 'save' && f.save!.out !== 'miss'), wrong = saved.filter((f) => f.shots.some((q) => q.long || VAIN.test(q.clip))); ok('kurtarış hiç böyle çizilmiyor', saved.length > 8 && !wrong.length, `${saved.length} kurtarış, ${wrong.length} yanlış`); }
console.log(bad ? `\n${bad} HATA, ${((Date.now() - T0) / 1000).toFixed(0)} s` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
