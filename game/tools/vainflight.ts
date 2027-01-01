// node tools/vainflight.ts [flights per kind and side] - a keeper flies after a ball he does not get: what he looks like from the leap to the turf, measured on the real skeleton
// 1. the clips alone: flights that get the ball are what they were, key by key, and the vain one leaves and lands in the same moments, on both sides
// 2. real shots he flies after in vain from the first moment on, low, middle and high, to both sides. ESKİ = the same shots with the arms and legs of the save, both gloves side by side, as it was before: the control has to fail
// 3. the match does not notice any of it, and no save is ever drawn like that
// Every limit is written here on purpose. The exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng, smooth } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Save } from '../src/game/types.ts';
import { CLIPS, sampleClip } from '../src/player/clips.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { CH, mirrorPose, newPose, Rig, toPose, type Pose, type PoseKeys } from '../src/player/pose.ts';

const EACH = +(process.argv[2] ?? 14), W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, H = Math.SQRT1_2, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(64)} ${note}`); };
const pick = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), cm = (x: number) => (x * 100).toFixed(0) + ' cm', deg = (x: number) => x.toFixed(0) + '°';

// ------------------------------------------------------------------ the real Actors with real bones, as in tools/miss.ts; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

type P = [number, number, number]; type Kind = 'low' | 'mid' | 'top'; type S = 'L' | 'R';
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: P) => hyp(...a), mid = (a: P, b: P, u: number): P => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], angle = (a: P, b: P) => Math.acos(clamp(dot(a, b) / (len(a) * len(b) || 1), -1, 1)) * DEG;
const KINDS: Kind[] = ['low', 'mid', 'top'], VAIN = /^gk_(low|mid|top)n(_M)?$/, LAND: Record<Kind, number> = { low: 0.45, mid: 0.81, top: 0.95 };
const JOINTS = ['hips', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR'];

// ------------------------------------------------------------------ 1. the clips
/** the flights of his saves up to the turf, copied on the day the vain ones got a movement of their own. Whoever means to change a save changes it here as well */
const CROUCH: PoseKeys = { thF: 50, shF: 84, ftF: -32, thA: 15, thT: 14, pitch: 22, spF: 10, chF: 6, nkF: -10, hdF: -18, arF: 50, arA: 40, arT: -40, foF: 70, foT: 50, haF: -14 }, SAVES: Record<Kind, [number, PoseKeys][]> = {
  low: [[0, CROUCH],
    [0.12, { pitch: 28, roll: 16, thFL: 62, shFL: 98, thAL: 22, thFR: 34, shFR: 50, thAR: 20, ftFR: 12, spS: 4, arFL: 48, arAL: 40, arT: 0, foFL: 34, arFR: 58, arAR: 4, foFR: 44, hdF: -14, lift: -0.08 }],
    [0.24, { pitch: 22, roll: 48, thFL: 48, shFL: 78, thAL: 14, thFR: 34, shFR: 58, thAR: 10, ftFR: 26, arFL: 98, arAL: 38, foFL: 16, arFR: 96, arAR: -14, foFR: 28, lift: -0.16 }],
    [0.36, { pitch: 12, roll: 80, thFL: 24, shFL: 54, thAL: 6, thFR: 52, shFR: 74, thAR: 2, ftF: 30, arFL: 142, arAL: 22, foFL: 8, arFR: 126, arAR: -22, foFR: 14, haF: -8, spS: 4, chS: 3, clU: 10, lift: 0.01 }],
    [0.45, { roll: 88, lift: 0, spS: 0, chS: 0, thFR: 58, shFR: 84, thAR: -6, hdF: -8 }]],
  mid: [[0, CROUCH],
    [0.14, { pitch: 26, roll: 12, thFL: 68, shFL: 106, thAL: 22, thFR: 30, shFR: 42, thAR: 18, ftFR: 14, spS: 4, arFL: 6, arAL: 40, arT: 0, foFL: 44, arFR: 8, arAR: 20, foFR: 52, hdF: -16, lift: -0.09 }],
    [0.28, { pitch: 10, roll: 40, thFL: 10, shFL: 16, ftFL: 36, thAL: 16, thFR: 74, shFR: 98, thAR: 2, arFL: 92, arAL: 50, foFL: 18, arFR: 98, arAR: -6, foFR: 30, chS: 3, lift: 0.14 }],
    [0.43, { pitch: 2, roll: 70, thFL: -10, shFL: 26, thAL: 2, thFR: 50, shFR: 82, ftF: 34, arFL: 152, arAL: 18, foFL: 6, arFR: 144, arAR: -20, foFR: 10, haF: -10, spS: 6, chS: 5, nkS: 4, clU: 13, lift: 0.50 }],
    [0.55, { roll: 77, lift: 0.43, thFR: 42, shFR: 70, spS: 2, chS: 2 }],
    [0.65, { roll: 83, lift: 0.27, thFR: 38, shFR: 60, thFL: 4, shFL: 34, spS: -3, chS: -2, nkS: 0 }],
    [0.75, { roll: 87, lift: 0.04, thFL: 14, shFL: 46, thFR: 46, shFR: 68, foF: 20 }],
    [0.81, { roll: 90, lift: 0, spS: 0, chS: 0, nkS: -6, thFR: 60, shFR: 86, thAR: -6 }]],
  top: [[0, CROUCH],
    [0.15, { pitch: 22, roll: 8, thFL: 70, shFL: 110, thAL: 18, thFR: 34, shFR: 50, thAR: 14, ftFR: 12, spS: 3, arFL: -18, arAL: 34, arT: 0, foFL: 36, arFR: -14, arAR: 26, foFR: 42, hdF: -24, lift: -0.10 }],
    [0.29, { pitch: 2, roll: 28, thFL: 0, shFL: 6, ftFL: 38, thAL: 10, thFR: 84, shFR: 104, thAR: 2, arFL: 120, arAL: 34, foFL: 18, arFR: 122, arAR: -4, foFR: 30, chS: 4, lift: 0.26, hdF: -26 }],
    [0.47, { pitch: -4, roll: 52, thFL: -16, shFL: 28, thAL: 0, thFR: 48, shFR: 92, ftF: 36, arFL: 166, arAL: 16, foFL: 6, arFR: 160, arAR: -16, foFR: 8, haF: -14, spS: 10, chS: 8, nkS: 6, clU: 16, lift: 0.94 }],
    [0.62, { roll: 66, lift: 0.83, thFR: 38, shFR: 74, spS: 5, chS: 4 }],
    [0.75, { roll: 77, lift: 0.54, thFR: 34, shFR: 60, thFL: 0, shFL: 32, spS: 0, chS: 0, nkS: 0 }],
    [0.88, { roll: 85, lift: 0.08, thFL: 14, shFL: 44, thFR: 44, shFR: 66, foF: 20, spS: -3 }],
    [0.95, { roll: 90, lift: 0, spS: 0, nkS: -6, thFR: 60, shFR: 86, thAR: -6 }]],
};
{
  console.log('1. Klipler'); const same = (a: Pose, b: Pose) => a.every((x, i) => x === b[i]), wrong: string[] = [], drift: string[] = [], skew: string[] = []; const a = newPose(), b = newPose();
  for (const k of KINDS) {
    for (const name of ['gk_' + k, `gk_${k}x`]) { let pose = newPose(); SAVES[k].forEach(([t, p], i) => { pose = toPose(p, pose); if (CLIPS[name].t[i] !== t || !same(CLIPS[name].k[i], pose) || !same(CLIPS[name + '_M'].k[i], mirrorPose(pose))) wrong.push(`${name} ${t}`); }); }
    const n = CLIPS[`gk_${k}n`], x = CLIPS[`gk_${k}x`]; if (n.hit !== x.hit || n.dur !== x.dur || JSON.stringify(n.plant) !== JSON.stringify(x.plant)) drift.push(k + ' süreleri');
    for (let t = 0; t <= n.dur; t += 0.01) { sampleClip(n, t, a); sampleClip(x, t, b); if (Math.abs(a[CH.roll] - b[CH.roll]) > 0.01 || Math.abs(a[CH.lift] - b[CH.lift]) > 1e-4) { drift.push(`${k} ${t.toFixed(2)}`); break; } sampleClip(CLIPS[`gk_${k}n_M`], t, b); if (!mirrorPose(a).every((v, i) => Math.abs(v - b[i]) < 1e-3)) { skew.push(`${k} ${t.toFixed(2)}`); break; } }
    const end = n.k[n.k.length - 1], left = ['arT', 'foT', 'fi', 'nkT', 'hdT', 'spT', 'chT', 'clU'].flatMap((c) => (c in CH ? [c] : [c + 'L', c + 'R'])).filter((c) => Math.abs(end[CH[c]] - x.k[x.k.length - 1][CH[c]]) > 1e-3); if (left.length) drift.push(`${k} sonunda kalan ${left}`);
  }
  ok('topa ulaşan uçuşlar bire bir eskisi gibi, iki yanda', !wrong.length, wrong.slice(0, 5).join(', ')); ok('kaçıran uçuş aynı anlarda ayrılıyor, uçuyor ve iniyor', !drift.length, drift.slice(0, 5).join(', ')); ok('sol ve sağ tam ayna', !skew.length, skew.join(', '));
  const ARM = ['arF', 'arA', 'foF'].flatMap((c) => [CH[c + 'L'], CH[c + 'R']]), at = (k: Kind) => sampleClip(CLIPS[`gk_${k}n`], CLIPS[`gk_${k}n`].hit, newPose()), gap = ([p, q]: [Kind, Kind]) => { const x = at(p), y = at(q); return Math.max(...ARM.map((i) => Math.abs(x[i] - y[i]))); }, far = ([['low', 'mid'], ['mid', 'top'], ['low', 'top']] as [Kind, Kind][]).map(gap); ok('alçak, orta ve yüksek aynı kalıp değil', Math.min(...far) > 15, far.map(deg).join(', '));
}

// ------------------------------------------------------------------ 2. real shots
interface Case { n: number; dist: number; z0: number; y: number; z: number; v: number; hot: boolean; off: number; tall: number }
/** one picture. `u` = seconds of the clip after the ball is by him, `due` = seconds since the simulation has his hands there, `front` = the way he stands, `palm` = where the inside of each hand looks */
interface Shot { step: number; u: number; due: number; clip: string; J: Record<string, P>; tip: Record<S, P>; palm: Record<S, P>; eyes: P; front: P; nose: P; brow: P; skull: P; hip: P; up: P; low: number; lock: boolean[]; ball: P; long: boolean; vain: boolean }
interface Film { c: Case; kind: Kind | null; M: boolean; vain: boolean; save: Save | null; shots: Shot[]; path: string; end: string }
/** `old` = the arms, legs and gloves of the save on the same shot, `pics` = pictures for every step, 0 = nobody looks on */
function film(c: Case, pics = 1, old = false): Film {
  const kept: Record<string, (typeof CLIPS)[string]> = {}; if (old) for (const k of KINDS) for (const m of ['', '_M']) { const n = `gk_${k}n${m}`; kept[n] = CLIPS[n]; CLIPS[n] = CLIPS[`gk_${k}x${m}`]; }
  R = new Rng(500 + c.n); const D = new Rng(900 + c.n), t = (c.n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.76, seed: 4000 + c.n, human: false }, [0.8, 0.8]), g = s.gk(t), by = s.mates(1 - t)[9], d = s.dir[t], b = s.ball, I = newInput(), v = new V3(), q = new THREE.Quaternion();
  for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1; s.wet = (c.n >> 1) & 1; const L = hyp(c.dist, c.z0), o = Math.min(3.4, 0.9 + L * 0.1), A: any = pics ? new Actors(s, TEAM, TEAM) : null, a = A?.a[g.id];
  Object.assign(g, { x: d * ((c.dist / L) * o - F.HX), z: (c.z0 / L) * o + c.off, face: Math.atan2(d * (c.dist - (c.dist / L) * o), c.z0 * (1 - o / L)), react: D.range(0.1, 0.19), vz: 0 }); Object.assign(by, { x: d * (c.dist + 0.5 - F.HX), z: c.z0, cool: 2 }); s.putBall(d * (c.dist - F.HX), c.z0); b.last = by; b.lastTeam = by.team;
  let cue = { long: false, vain: false }; /* one and the same cue goes round all of them, the referees come last and clear it: what it said to him has to be written down when he gets it */ if (a) { const go = a.update.bind(a); a.update = (dt: number, C: any, T: number) => { if (old && C.hit && VAIN.test(C.clip)) { delete C.hit.long; delete C.hit.one; C.gaze = smooth(-0.06, 0.1, -C.hit.dt); } cue = { long: !!C.hit?.long, vain: !!C.vain }; go(dt, C, T); }; a.view.root.scale.multiplyScalar(c.tall); A.sync(true); for (let i = 0; i < 45; i++) { s.now -= DT; A.prev(); A.update(DT, 1, CAM, i * DT, 900); s.now += DT; } }
  (s as any).launch(-d * F.HX, c.y, c.z, hyp(c.dist, c.z - c.z0) / c.v); s.sinceKick = 0; b.shot = { by, t: 0, on: false, fine: false, dist: c.dist, pen: false }; s.lastShot = { by, t: s.now }; if (c.hot) b.hot = 1;
  const f: Film = { c, kind: null, M: false, vain: false, save: null, shots: [], path: '', end: '' }; let over = 170; for (let i = 0; i < over; i++) {
    A?.prev(); s.step(DT, I); for (const e of s.events) if (e.e === 'goal' || e.e === 'save' || e.e === 'post') f.end ||= e.e; s.events.length = 0; if (g.save && !f.save) { const k = g.save; f.save = k; f.vain = k.out === 'miss'; f.M = g.clip.endsWith('_M'); if (k.kind === 'low' || k.kind === 'mid' || k.kind === 'top') f.kind = k.kind; over = Math.min(over, i + Math.ceil((k.land + 0.5) * 60)); } f.path += [b.x, b.y, b.z, g.x, g.z, g.face, g.state, s.rng.s].join() + ';'; if (!A) continue;
    for (let j = 1; j <= pics; j++) {
      A.update(DT / pics, j / pics, CAM, (i - 1 + j / pics) * DT, 900); const G: Rig = a.view.rig, r = a.view.root, co = Math.cos(r.rotation.y), si = Math.sin(r.rotation.y), at = (n: string, x = 0, y = 0, z = 0): P => { A.joint(a, G.idx[n], v, x, y, z); return [v.x, v.y, v.z]; }, way = (n: string, x: number, y: number, z: number): P => { v.set(x, y, z).applyQuaternion(q.copy(G.wq[G.idx[n]])); return [v.x * co + v.z * si, v.y, v.z * co - v.x * si]; };
      const clip = a.clip as string; f.shots.push({ step: i, u: VAIN.test(clip) ? a.ct - CLIPS[clip].hit : NaN, due: g.save ? g.t + (j / pics - 1) * DT - g.save.hit : NaN, clip, J: Object.fromEntries(JOINTS.map((n) => [n, at(n)])), tip: { L: at('handL', 0.11, -0.11), R: at('handR', -0.11, -0.11) }, palm: { L: way('handL', -H, -H, 0), R: way('handR', H, -H, 0) }, eyes: way('head', 0, 0, 1), front: [si, 0, co], nose: at('head', 0, 0.074, 0.108), brow: at('head', 0, 0.15, 0.09), skull: at('head', 0, 0.12, 0), hip: way('hips', 0, 1, 0), up: way('chest', 0, 1, 0), low: G.lowest(7) * r.scale.y, lock: a.ft.map((k: any) => !!k.lock), ball: [A.ball.x, A.ball.y, A.ball.z], ...cue });
    }
  }
  Object.assign(CLIPS, kept); return f;
}
const cases: Case[] = [], missed: Film[] = [], reached: Case[] = [], count: Record<string, number> = {}; {
  const D = new Rng(31); for (let n = 10; n < 9000 && (missed.length < EACH * 6 || reached.length < 60); n++) {
    const c: Case = { n, dist: D.range(6, 22), z0: D.range(-12, 12), y: D.next() < 0.34 ? D.range(0.13, 0.6) : D.range(0.6, 2.5), z: D.range(-3.9, 3.9), v: D.range(18, 33), hot: D.next() < 0.2, off: D.range(-0.5, 0.5), tall: D.range(0.92, 1.08) }, f = film(c, 0); if (!f.kind) continue; if (!f.vain) { if (reached.length < 60) reached.push(c); continue; }
    if (f.save!.hit < 0.25) continue; /* he has no time to get off the ground for those: tools/miss.ts looks at them */ const k = `${f.kind} ${f.M ? 'sağ' : 'sol'}`; if ((count[k] ?? 0) >= EACH) continue; count[k] = (count[k] ?? 0) + 1; cases.push(c); missed.push(f);
  }
}
const now = cases.map((c) => film(c)), was = cases.map((c) => film(c, 1, true));
console.log(`\n2. ${cases.length} uçuş, ${now.filter((f) => f.end === 'goal').length} gol: ${Object.entries(count).map(([k, n]) => `${k} ${n}`).join(', ')}`);
ok('alçak, orta ve yüksek, iki yana, yeterince', KINDS.every((k) => ['sol', 'sağ'].every((m) => (count[`${k} ${m}`] ?? 0) >= Math.min(8, EACH))), `her birinden en çok ${EACH}`);

/** the arm that goes for it, and the other one; the side he falls to */
const near = (f: Film): S => (f.M ? 'R' : 'L'), other = (s: S): S => (s === 'L' ? 'R' : 'L'), lead = (f: Film): S => (f.kind === 'top' ? other(near(f)) : near(f));
/** the picture `u` seconds of the clip after the ball is by him, all of them between two such moments, and the clip time from there to the turf */
const at = (f: Film, u: number) => f.shots.reduce((m, q) => (Math.abs(q.u - u) < Math.abs(m.u - u) || Number.isNaN(m.u) ? q : m), f.shots[0]), during = (f: Film, a: number, b: number) => f.shots.filter((q) => q.u >= a && q.u <= b), falls = (f: Film) => LAND[f.kind!] - CLIPS[`gk_${f.kind}n`].hit;
const bone = (q: Shot, a: string, b: string) => sub(q.J[b], q.J[a]), bend = (q: Shot, s: S) => angle(bone(q, 'arm' + s, 'fore' + s), bone(q, 'fore' + s, 'hand' + s)), knee = (q: Shot, s: S) => angle(bone(q, 'thigh' + s, 'shin' + s), bone(q, 'shin' + s, 'foot' + s));
/** m from a point to the nearest bone of his arms and hands */
const toArms = (q: Shot, p: P) => Math.min(...(['L', 'R'] as S[]).flatMap((s) => ([[q.J['arm' + s], q.J['fore' + s]], [q.J['fore' + s], q.J['hand' + s]], [q.J['hand' + s], q.tip[s]]] as [P, P][]).map(([a, b]) => { const d = sub(b, a); return len(sub(p, mid(a, b, clamp(dot(sub(p, a), d) / (dot(d, d) || 1), 0, 1)))); })));
/** is there an arm between his face and whoever stands in front of him? */
const hidden = (q: Shot) => (['L', 'R'] as S[]).some((s) => ([[q.J['arm' + s], q.J['fore' + s]], [q.J['fore' + s], q.J['hand' + s]], [q.J['hand' + s], q.tip[s]]] as [P, P][]).some(([a, b]) => { for (let i = 0; i <= 10; i++) for (const eye of [q.nose, q.brow]) { const o = sub(mid(a, b, i / 10), eye), on = dot(o, q.front); if (on > 0.02 && len(sub(o, mid([0, 0, 0], q.front, on))) < 0.08) return true; } return false; }));
const many = (a: Film[], g: (f: Film) => number, u = 0.5) => pick(a.map(g), u), share = (a: Film[], g: (f: Film) => boolean) => (100 * a.filter(g).length) / (a.length || 1);
const parted = (f: Film) => Math.min(...during(f, -0.02, 0.05).map((q) => angle(bone(q, 'foreL', 'handL'), bone(q, 'foreR', 'handR')))), hands = (f: Film) => len(bone(at(f, 0), 'handL', 'handR')), palm = (f: Film) => { const q = at(f, -0.05), s = lead(f); return angle(q.palm[s], sub(q.ball, q.J['hand' + s])); };
const gaze = (f: Film, u: number) => { const q = at(f, u); return angle(q.eyes, sub(q.ball, q.nose)); }, thighs = (f: Film, u = 0) => { const q = at(f, u); return angle(bone(q, 'thighL', 'shinL'), bone(q, 'thighR', 'shinR')); }, covers = (f: Film) => during(f, -0.1, 0.15).filter(hidden).length;
/** seconds after the ball at which his arm has let go again: two thirds of the way to the turf. Along the grass he is down before that, there it gives way as he lands on it */
const lets = (f: Film) => Math.max(0.18, falls(f) * 0.66);
/** and at which he is down with his lower hand on the turf, or just above it; how far, degrees, the palm of that hand is from facing the turf then: beyond 90 it faces the sky */
const downs = (f: Film) => Math.max(0.18, falls(f)), sky = (f: Film, u: number) => angle(at(f, u).palm[near(f)], [0, -1, 0]);
/** m the upper hand stands above its own shoulder at most, while that arm has nothing to reach for: over his head it does until the ball is through, and then comes down */
const mast = (f: Film) => { const s = other(near(f)); return Math.max(...during(f, f.kind === 'top' ? lets(f) : -0.1, downs(f)).map((q) => q.J['hand' + s][1] - q.J['arm' + s][1])); };
/** the one with the most of it, to look it up */
const worst = (a: Film[], g: (f: Film) => number) => { const f = a.reduce((m, q) => (g(q) > g(m) ? q : m)); return `n=${f.c.n} ${f.kind} ${f.M ? 'sağ' : 'sol'}`; };
ok('sıfır anı simülasyonda ellerin orada olduğu an, en kötü', now.every((f) => Math.abs(at(f, 0).due) <= DT + 1e-6), `${(many(now, (f) => Math.abs(at(f, 0).due), 1) * 1000).toFixed(0)} ms`);
ok('eski hâlinde ölçü hatayı görüyor: eldivenler yan yana', many(was, hands) < 0.3, cm(many(was, hands)));

for (const k of [...KINDS, null]) {
  const A = k ? now.filter((f) => f.kind === k) : now, B = k ? was.filter((f) => f.kind === k) : was; console.log(`\n  ${k ? { low: 'ALÇAK', mid: 'ORTA', top: 'YÜKSEK' }[k] : 'HEPSİ'}`);
  if (!A.length) { ok('uçuş var', false); continue; }
  ok('ön kollar paralel değil, ortanca / en az', many(A, parted) > 45 && many(A, parted, 0) > 20, `${deg(many(B, parted))} -> ${deg(many(A, parted))} / ${deg(many(A, parted, 0))}`);
  ok('eldivenler ayrı yerde, ortanca / en az', many(A, hands) > 0.45 && many(A, hands, 0) > 0.3, `${cm(many(B, hands))} -> ${cm(many(A, hands))} / ${cm(many(A, hands, 0))}`);
  ok('uzanan kol uzun, öteki kıvrık, dirsek ortanca', many(A, (f) => bend(at(f, 0), lead(f))) < 38 && many(A, (f) => bend(at(f, 0), other(lead(f)))) > 40, `${deg(many(A, (f) => bend(at(f, 0), lead(f))))}, ${deg(many(A, (f) => bend(at(f, 0), other(lead(f)))))}`);
  ok('topa öteki elden yakın', share(A, (f) => { const q = at(f, 0), s = lead(f); return len(sub(q.ball, q.tip[s])) < len(sub(q.ball, q.tip[other(s)])); }) > 85, `${share(A, (f) => { const q = at(f, 0), s = lead(f); return len(sub(q.ball, q.tip[s])) < len(sub(q.ball, q.tip[other(s)])); }).toFixed(0)}%`);
  ok('avuç topa dönük, ortanca', many(A, palm) < 70 && many(A, palm) < many(B, palm) - 20, `${deg(many(B, palm))} -> ${deg(many(A, palm))}`);
  ok('üstteki kol göğe dikilmiyor: el omzunun üstünde, ortanca / en kötü', many(A, mast) < 0.2 && many(A, mast, 1) < 0.32, `${cm(many(B, mast))} -> ${cm(many(A, mast))} / ${cm(many(A, mast, 1))}`);
  ok('inişte alttaki avuç yere bakıyor, ortanca / en kötü', many(A, (f) => sky(f, downs(f))) < 72 && many(A, (f) => sky(f, downs(f)), 1) < 90, `${deg(many(B, (f) => sky(f, downs(f))))} -> ${deg(many(A, (f) => sky(f, downs(f))))} / ${deg(many(A, (f) => sky(f, downs(f)), 1))}`);
  if (k === 'top') ok('yüksekte alttaki el tabak tutmuyor, ortanca / en kötü', many(A, (f) => sky(f, 0)) < 70 && many(A, (f) => sky(f, 0), 1) < 90, `${deg(many(B, (f) => sky(f, 0)))} -> ${deg(many(A, (f) => sky(f, 0)))} / ${deg(many(A, (f) => sky(f, 0), 1))}`);
  ok('yüzünün önünde kol yok: uçuşların payı', share(A, (f) => covers(f) > 1) < 12, `${share(B, (f) => covers(f) > 1).toFixed(0)}% -> ${share(A, (f) => covers(f) > 1).toFixed(0)}%`);
  ok('kol başının içinden geçmiyor, %5', many(A, (f) => Math.min(...during(f, -0.15, falls(f)).map((q) => toArms(q, q.skull))), 0.05) > 0.12, cm(many(A, (f) => Math.min(...during(f, -0.15, falls(f)).map((q) => toArms(q, q.skull))), 0.05)));
  ok('bacaklar açık: uyluklar arası, ortanca / en az', many(A, (f) => thighs(f)) > 60 && many(A, (f) => thighs(f), 0) > 35, `${deg(many(B, (f) => thighs(f)))} -> ${deg(many(A, (f) => thighs(f)))} / ${deg(many(A, (f) => thighs(f), 0))}`);
  ok('alttaki bacak uzun, üstteki diz kıvrık, ortanca fark', many(A, (f) => knee(at(f, 0), other(near(f))) - knee(at(f, 0), near(f))) > 35, deg(many(A, (f) => knee(at(f, 0), other(near(f))) - knee(at(f, 0), near(f)))));
  { const springs = (f: Film) => { const a = during(f, -0.2, falls(f)).map((q) => angle(q.hip, q.up)); return Math.max(...a) - Math.min(...a); }; ok('gövde yaylanıyor, ortanca', many(A, springs) > 8, `${deg(many(B, springs))} -> ${deg(many(A, springs))}`); }
  ok('gözü topta, top gelirken ortanca', many(A, (f) => gaze(f, -0.04)) < 60 && many(A, (f) => gaze(f, -0.04)) <= many(B, (f) => gaze(f, -0.04)) + 1, `${deg(many(B, (f) => gaze(f, -0.04)))} -> ${deg(many(A, (f) => gaze(f, -0.04)))}`);
  { const soft = (f: Film) => bend(at(f, lets(f)), lead(f)) - bend(at(f, 0), lead(f)); ok('top geçince kol gevşiyor, ortanca', many(A, soft) > 6, deg(many(A, soft))); }
  { const side = (f: Film) => { const q = at(f, falls(f) + 0.02), s = near(f); return q.J['arm' + other(s)][1] - q.J['arm' + s][1]; }; ok('yan iniyor: üst omuz alttakinden yüksek, ortanca / en az', many(A, side) > 0.24 && many(A, side, 0) > 0.12, `${cm(many(A, side))} / ${cm(many(A, side, 0))}`); }
}

console.log('\n  Hareket, zemin ve iki yan');
{ const push = now.filter((f) => f.save!.hit > CLIPS[`gk_${f.kind}n`].hit - 0.1), one = (f: Film) => f.shots.some((q) => q.u > -0.3 && q.u < 0 && q.lock[near(f) === 'L' ? 0 : 1] && !q.lock[near(f) === 'L' ? 1 : 0]); ok('tek ayağından itiyor', push.length > 5 && share(push, one) > 80, `${share(push, one).toFixed(0)}% / ${push.length} uçuş`); }
{ const pace = (f: Film) => { let m = 0; f.shots.forEach((q, i) => { const p = f.shots[i - 1]; if (p && q.u > -0.25 && q.u < falls(f) + 0.15) for (const n of JOINTS) m = Math.max(m, len(sub(sub(q.J[n], q.J.hips), sub(p.J[n], p.J.hips))) / DT); }); return m; }; ok('hiçbir eklem sıçramıyor, %99', many(now, pace, 0.99) < 24, `${many(was, pace, 0.99).toFixed(1)} -> ${many(now, pace, 0.99).toFixed(1)} m/s, ${worst(now, pace)}`); }
{ const neck = (f: Film) => Math.max(...during(f, -0.3, falls(f) + 0.1).map((q) => 90 - angle(q.eyes, q.up))), most = (f: Film) => Math.max(...during(f, -0.3, falls(f) + 0.1).flatMap((q) => [bend(q, 'L'), bend(q, 'R'), knee(q, 'L'), knee(q, 'R')])); ok('dirsek, diz ve ense insan sınırında', many(now, most, 1) < 150 && many(now, neck, 1) < 80, `${deg(many(now, most, 1))}, ${deg(many(now, neck, 1))}, ${worst(now, most)}`); }
{ const deep = (f: Film) => Math.max(0, ...during(f, -0.3, falls(f) + 0.15).map((q) => -q.low)); ok('çime gömülmüyor, %90 / en kötü', many(now, deep, 0.9) < 0.04 && many(now, deep, 1) < 0.1 /* a limit of its own: legs that stay out of the turf help the old shots as well */, `${cm(many(was, deep, 0.9))} / ${cm(many(was, deep, 1))} -> ${cm(many(now, deep, 0.9))} / ${cm(many(now, deep, 1))}, ${worst(now, deep)}`); }
{ // the same shot from the other side of the pitch
  const flip = (n: string) => n.replace(/[LR]$/, (c) => (c === 'L' ? 'R' : 'L')), gaps: number[] = []; for (const [i, c] of cases.entries()) { const a = now[i], b = film({ ...c, z0: -c.z0, z: -c.z, off: -c.off }); if (b.kind !== a.kind || !b.vain || b.M === a.M || Math.abs(b.save!.hit - a.save!.hit) > 1e-3) continue; const p = at(a, 0), q = at(b, 0); gaps.push(Math.max(...JOINTS.slice(0, 10).map((n) => { const x = p.J[n], y = q.J[flip(n)]; return hyp(x[0] - y[0], x[1] - y[1], x[2] + y[2]); }))); }
  ok('sola ve sağa aynı uçuş: gövde, baş ve kollar, ortanca', gaps.length > cases.length * 0.3 && pick(gaps) < 0.12, `${cm(pick(gaps))}, ${gaps.length} çift`);
}
{ const slow = cases.filter((_, i) => i % 3 === 0).map((c, i) => { const f = film(c, 3), p = at(now[i * 3], 0), q = f.shots.filter((x) => x.step === p.step).at(-1)!, off = (n: string) => len(sub(p.J[n], q.J[n])), n = JOINTS.reduce((m, x) => (off(x) > off(m) ? x : m)); return { off: off(n), who: `n=${c.n} ${n}` }; }), far = slow.map((x) => x.off), most = slow.reduce((m, x) => (x.off > m.off ? x : m)); ok('ağır çekimde aynı poz, ortanca / %90', pick(far) < 0.06 && pick(far, 0.9) < 0.15, `${cm(pick(far))} / ${cm(pick(far, 0.9))}, ${most.who} ${cm(most.off)}`); }

// ------------------------------------------------------------------ 3. the match
console.log('\n3. Oyuna dokunmuyor');
ok('top, kaleci ve rastgele sayılar çizimle ve çizimsiz aynı', now.every((f, i) => f.path === missed[i].path) && was.every((f, i) => f.path === missed[i].path), `${now.length} uçuş`);
ok('baştan boşa giden her uçuş tek elle', now.every((f) => { const q = at(f, 0); return VAIN.test(q.clip) && q.long; }) && was.every((f) => f.shots.every((q) => !q.long)));
{ const saved = reached.map((c) => film(c)), wrong = saved.filter((f) => f.shots.some((q) => q.long && !q.vain) || (f.end === 'save' && f.save!.out !== 'miss' && f.shots.some((q) => q.long || VAIN.test(q.clip)))); ok('topa ulaşan uçuş hiç böyle çizilmiyor', saved.length > 40 && !wrong.length, `${saved.length} uçuş, ${wrong.length} yanlış`); }
console.log(bad ? `\n${bad} HATA, ${((Date.now() - T0) / 1000).toFixed(0)} s` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
