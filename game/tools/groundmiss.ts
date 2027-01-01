// node --experimental-transform-types tools/groundmiss.ts [misses per side] - a keeper on the turf goes for the next shot as well and does not get it (gk_againn): what his arms and his eyes do then, on the real skeleton
// 1. the clips alone: the second effort that gets the ball is what it was, key by key, and the vain one has its times, its trunk, its legs and its way back onto his feet, on both sides
// 2. real second shots, scenes as in tools/scramble.ts, both sides. ESKİ = the same shots as they were drawn before: both gloves pulled to the ball. That control has to fail, otherwise the measure is blind.
//    Ball against glove and forearm is looked at in between two pictures as well, SUB times. And one body alone: he slides over the turf while the ball comes, and what his arms do about it depends on its way past him only
// 3. the match does not notice any of it, and no ball he gets to is ever drawn like that
// Every limit is written here on purpose. The exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng, smooth } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { BIG } from '../src/game/gait.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Save } from '../src/game/types.ts';
import { CLIPS, sampleClip } from '../src/player/clips.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { CH, mirrorPose, newPose, Rig, toPose, type Pose, type PoseKeys } from '../src/player/pose.ts';

const EACH = +(process.argv[2] ?? 14), W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, SUB = 8, IDLE = newInput(), DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
/** m from the middle of the ball to the bones of a hand that does not touch it: the ball itself, and half a padded glove */
const TOUCHES = F.BALL + 0.045;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); };
const pick = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), cm = (x: number) => (x * 100).toFixed(0) + ' cm', deg = (x: number) => x.toFixed(0) + '°', ms = (x: number) => (x * 1000).toFixed(0) + ' ms';
/** the picture has dice of its own: whoever looks on does not change the scene */
const draw = (f: () => void) => { const own = R; R = new Rng(9); f(); R = own; };

// ------------------------------------------------------------------ the real Actors with real bones, as in tools/scramble.ts; only skin and canvas are left out
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), { Body, newCue } = await import('../src/player/body.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

type P = [number, number, number]; type S = 'L' | 'R'; const SIDES: S[] = ['L', 'R'];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: P) => hyp(...a), mid = (a: P, b: P, u: number): P => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], angle = (a: P, b: P) => Math.acos(clamp(dot(a, b) / (len(a) * len(b) || 1), -1, 1)) * DEG;
/** m from a point to the line from a to b */
const away = (p: P, a: P, b: P) => { const d = sub(b, a); return len(sub(p, mid(a, b, clamp(dot(sub(p, a), d) / (dot(d, d) || 1), 0, 1)))); };

// ------------------------------------------------------------------ 1. the clips
/** the crouch every key counts from, and the second effort that gets the ball, copied on the day the vain one got arms of its own. Whoever means to change it changes it here as well */
const CROUCH: PoseKeys = { thF: 50, shF: 84, ftF: -32, thA: 15, thT: 14, pitch: 22, spF: 10, chF: 6, nkF: -10, hdF: -18, arF: 50, arA: 40, arT: -40, foF: 70, foT: 50, haF: -14 }, SAVES: [number, PoseKeys][] = [
  [0, { roll: 80, pitch: 22, yaw: 0, lift: 0, spS: 0, chS: 0, spF: 12, chF: 6, nkF: -8, hdF: -14, nkS: -8, clU: 0, arFL: 98, arAL: 34, arT: 0, foFL: 36, arFR: 72, arAR: 4, foFR: 44, foT: 30, haF: -18, thFL: 66, shFL: 100, thAL: 8, thFR: 88, shFR: 106, thAR: -4, thT: 6, ftF: 16, toF: 0 }],
  [0.09, { roll: 74, pitch: 26, thFL: 80, shFL: 114, ftFL: 24, thFR: 94, shFR: 112, arFL: 106, foFL: 44, arFR: 84, foFR: 52 }],
  [0.22, { roll: 84, pitch: 12, spF: 4, chF: 2, spS: 4, chS: 3, nkS: -4, clU: 10, thFL: 26, shFL: 44, ftFL: 32, thFR: 50, shFR: 70, ftFR: 30, thAR: 0, arFL: 134, arAL: 24, foFL: 10, arFR: 120, arAR: -18, foFR: 14, haF: -8 }],
  [0.34, { roll: 88, spS: 0, chS: 0, thFL: 32, shFL: 58, thFR: 60, shFR: 84 }]];
/** the vain one as it was before, for the control: the arms of the save, and once the ball was through they fell in front of his chest */
const WAS = ['', '_M'].map((m) => { const x = CLIPS.gk_againx, open: PoseKeys = { spT: -10, chT: -18 }, k = x.k.map((p, i) => (i === 3 ? toPose({ ...open, arFL: 104, arAL: 36, foFL: 52, arFR: 52, arAR: 12, foFR: 78, haF: -4, clU: 0 }, p) : i === 4 ? toPose(open, p) : p)); return { ...CLIPS['gk_againx' + m], k: m ? k.map((p) => mirrorPose(p)) : k }; });
{
  console.log('1. Klipler'); const same = (a: Pose, b: Pose) => a.every((x, i) => x === b[i]), wrong: string[] = [], drift = new Set<string>(), skew: string[] = [], a = newPose(), b = newPose(), n = CLIPS.gk_againn, x = CLIPS.gk_againx, NAMES = Object.keys(CH);
  for (const name of ['gk_again', 'gk_againx']) { let pose = toPose(CROUCH); SAVES.forEach(([t, p], i) => { pose = toPose(p, pose); if (CLIPS[name].t[i] !== t || !same(CLIPS[name].k[i], pose) || !same(CLIPS[name + '_M'].k[i], mirrorPose(pose))) wrong.push(`${name} ${t}`); }); }
  if (n.hit !== x.hit || n.dur !== x.dur || n.t.join() !== x.t.join()) drift.add('süreler');
  n.k.forEach((k, i) => { if (n.t[i] > 0.6) for (const c of NAMES) if (!(n.t[i] < 1 && /^(arT|foT)/.test(c)) && k[CH[c]] !== x.k[i][CH[c]]) drift.add(`${c} anahtar ${n.t[i]}`); });      // from the hand on the turf on, 0.68, every key of the way up is the same but for how his forearms are turned
  for (let t = 0; t <= n.dur + 0.005; t += 0.01) { // his arms, and how far his trunk stretches, are his own until he gets up; his arms swing into the first of those keys from somewhere else, and his forearms turn back until he is on his knee
    sampleClip(n, t, a); sampleClip(x, t, b); const own = t < 0.68 ? /^(ar|fo|ha|clU|spS|chS|chT)/ : t < 0.86 ? /^(ar|fo|ha)/ : t < 1.04 ? /^(arT|foT)/ : /^$/; for (const c of NAMES) if (!own.test(c) && Math.abs(a[CH[c]] - b[CH[c]]) > 1e-3) drift.add(`${c} ${t.toFixed(2)}`);
    sampleClip(CLIPS.gk_againn_M, t, b); if (!mirrorPose(a).every((v, i) => Math.abs(v - b[i]) < 1e-3)) skew.push(t.toFixed(2));
  }
  ok('topa ulaşan ikinci hamle bire bir eskisi gibi, iki yanda', !wrong.length, wrong.slice(0, 5).join(', ')); ok('kaçıran hamlenin anları, gövdesi, bacakları ve kalkışı onunla aynı', !drift.size, [...drift].slice(0, 6).join(', ')); ok('sol ve sağ tam ayna', !skew.length, skew.slice(0, 5).join(', '));
}

// ------------------------------------------------------------------ 2. real second shots
const JOINTS = ['hips', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR'];
/** one picture. `u` = seconds since the ball was where the simulation has his hands for it, `front` = the way he faces, `grip` = the middle of each palm, `pulled` = his gloves are sent to a ball */
interface Pic { step: number; u: number; clip: string; J: Record<string, P>; tip: Record<S, P>; grip: Record<S, P>; eyes: P; up: P; nose: P; brow: P; front: P; low: number; ball: P; pulled: boolean; vain: boolean }
/** `vain` = a miss from the first moment on, `stop` = the step in which the ball comes off his body: from there on it may lie against his arms, `saved` = the picture in which he has got it */
interface Film { n: number; M: boolean; save: Save | null; vain: boolean; saved: Pic | null; stop: number; pics: Pic[]; path: string }
/** Scene n: the first shot has put him on the turf, and there is the second one. `pics` = pictures for every step, 0 = nobody looks on, `old` = drawn as it was before. null = he does not lie there after the first one */
function film(n: number, pics = 1, old = false): Film | null {
  const names = ['gk_againn', 'gk_againn_M'], kept = names.map((k) => CLIPS[k]); if (old) names.forEach((k, i) => { CLIPS[k] = WAS[i]; }); try { return play(n, pics, old); } finally { names.forEach((k, i) => { CLIPS[k] = kept[i]; }); }
}
function play(n: number, pics: number, old: boolean): Film | null {
  R = new Rng(n * 17 + 551); const t = (n & 1) as 0 | 1, from: [number, number] = [17, R.range(-3, 3)], to: P = [0, R.range(0.15, 1.3), (n & 2 ? 1 : -1) * R.range(1.5, 2.3)], pace = R.range(30.5, 33);
  const s = new Sim({ half: 600, difficulty: [0.45, 0.76, 0.95][n % 3], seed: 3000 + n, human: false }, [0.8, 0.8]), g = s.gk(t), by = s.mates((1 - t) as 0 | 1)[9], d = s.dir[t], b = s.ball, L = hyp(...from), o = Math.min(1.2, L * 0.5), f: Film = { n, M: false, save: null, vain: false, saved: null, stop: Infinity, pics: [], path: '' };
  for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1; s.events.length = 0; Object.assign(g, { x: d * ((from[0] / L) * o - F.HX), z: (from[1] / L) * o, face: (Math.PI / 2) * d });
  // the cue goes round all of them: what it said to him has to be written down when he gets it. The control gives him what he was told before, his gloves to where the ball is met as seen from where his way still takes him
  let A: any = null, a: any = null, part = 1, cue = { pulled: false, vain: false }; if (pics) draw(() => { A = new Actors(s, TEAM, TEAM); a = A.a[g.id]; A.sync(true); const go = a.update.bind(a); a.update = (dt: number, C: any, T: number) => {
    const v = g.save, vain = !!C.vain; if (old && vain && v?.again && v.out === 'miss') { const left = v.hit - g.t - (part - 1) * DT, T = v.done ? left : Math.max(0, left), ex = v.px - C.x, ez = v.pz - C.z, l = hyp(ex, ez), u = l > 0.01 && T > 0 ? Math.min(1, (9.5 * T) / l) : 0; C.hit = { part: 'hands', x: v.x - ex * u, y: v.y, z: v.z - ez * u, dt: T, dx: 0, dz: 0, keep: false }; C.gaze = smooth(-0.06, 0.1, -left); C.vain = false; }
    cue = { pulled: !!C.hit, vain }; go(dt, C, T); C.vain = vain; }; });
  let touched = false, saved = false; const v = new V3(), q = new THREE.Quaternion();
  const look = (i: number): Pic => {
    const G: Rig = a.view.rig, r = a.view.root, co = Math.cos(r.rotation.y), si = Math.sin(r.rotation.y), at = (n: string, x = 0, y = 0, z = 0): P => { A.joint(a, G.idx[n], v, x, y, z); return [v.x, v.y, v.z]; }, way = (n: string, x: number, y: number, z: number): P => { v.set(x, y, z).applyQuaternion(q.copy(G.wq[G.idx[n]])); return [v.x * co + v.z * si, v.y, v.z * co - v.x * si]; };
    return { step: i, u: f.save && g.save === f.save ? g.t + (part - 1) * DT - f.save.hit : NaN, clip: a.clip, J: Object.fromEntries(JOINTS.map((n) => [n, at(n)])), tip: { L: at('handL', 0.11, -0.11), R: at('handR', -0.11, -0.11) }, grip: { L: at('handL', 0.05, -0.06), R: at('handR', -0.05, -0.06) }, eyes: way('head', 0, 0, 1), up: way('chest', 0, 1, 0), nose: at('head', 0, 0.074, 0.108), brow: at('head', 0, 0.15, 0.09), front: [si, 0, co], low: G.lowest(7) * r.scale.y, ball: [A.ball.x, A.ball.y, A.ball.z], ...cue };
  };
  /** `i` = steps since the second shot, below 0 = it is not struck yet */
  const step = (i: number) => {
    A?.prev(); s.step(DT, IDLE); touched = saved = false; for (const e of s.events as any[]) { if (e.e === 'touch' && e.p === g) touched = true; if (e.e === 'save' && e.gk === g) saved = true; } s.events.length = 0;
    if (i >= 0 && !f.save && g.save?.again) { f.save = g.save; f.vain = g.save.out === 'miss'; f.M = g.clip.endsWith('_M'); } f.path += [b.x, b.y, b.z, g.x, g.z, g.face, g.state, g.clip, s.phase, s.rng.s].join() + ';';
    if (A) draw(() => { for (let j = 1; j <= pics; j++) { part = j / pics; A.update(DT / pics, part, CAM, s.now - DT * (1 - part), 900); if (i >= 0) f.pics.push(look(i)); } });
  };
  const strike = (from: [number, number], to: P, pace: number, react: number) => {
    Object.assign(by, { x: d * (from[0] + 0.5 - F.HX), z: from[1], cool: 2 }); s.putBall(d * (from[0] - F.HX), from[1]); (s as any).launch(d * (to[0] - F.HX), to[1], to[2], hyp(from[0] - to[0], to[2] - from[1]) / pace);
    Object.assign(b, { last: by, lastTeam: by.team, shot: { by, t: 0, on: false, fine: false, dist: hyp(...from), pen: false } }); s.lastShot = { by, t: s.now }; s.sinceKick = 0; s.turnedAt = s.now; g.react = react;
  };
  strike(from, to, pace, 0.1); let lies = false; for (let i = 0; i < 80 && s.phase === 'play' && !lies; i++) { step(-1); const k = g.save; if (k?.done && g.t >= k.land) { if (!/low|mid|top/.test(k.kind) || k.out === 'miss') return null; lies = true; } } if (!lies) return null;
  const at: [number, number] = [R.range(4, 8), g.z + R.range(-2.5, 2.5)], goes: P = [0, R.range(0.12, 0.9), clamp(g.z + R.range(-1.6, 1.6), -3.4, 3.4)]; strike(at, goes, R.range(15, 24), 0.142);
  for (let i = 0; i < 110; i++) {
    step(i); if (!f.save) { if (touched || saved || s.phase !== 'play' || i > 58) break; continue; }
    if (saved) f.saved ??= f.pics.at(-1) ?? null; if (touched) f.stop = Math.min(f.stop, i); if (g.save !== f.save || g.t - f.save.hit > 0.85) break;
  } return f;
}

/** the scenes in which he is too late from the first moment on, as many to either side, and those in which he is not */
const lost: number[] = [], got: number[] = [], raw = new Map<number, string>(), count: Record<S, number> = { L: 0, R: 0 }; let tried = 0;
for (let n = 0; n < 12000 && (Math.min(count.L, count.R) < EACH || got.length < 24); n++) { const f = film(n, 0); if (!f) continue; tried++; if (!f.save) continue; if (!f.vain) { if (got.length < 24) { got.push(n); raw.set(n, f.path); } } else if (count[f.M ? 'R' : 'L'] < EACH) { count[f.M ? 'R' : 'L']++; lost.push(n); raw.set(n, f.path); } }
const now = lost.map((n) => film(n)!), was = lost.map((n) => film(n, 1, true)!);
console.log(`\n2. ${tried} ikinci şut, yerden boşa giden ${lost.length} hamle: sol ${count.L}, sağ ${count.R}; top ${cm(Math.min(...now.map((f) => f.save!.y)))} - ${cm(Math.max(...now.map((f) => f.save!.y)))} yüksek, hamleden topa ${ms(Math.min(...now.map((f) => f.save!.hit)))} - ${ms(Math.max(...now.map((f) => f.save!.hit)))}`);
ok('iki yana yeterince', Math.min(count.L, count.R) >= Math.min(10, EACH), lost.join(' '));

/** the arm he lies on, and the one that gropes for the ball */
const lower = (f: Film): S => (f.M ? 'R' : 'L'), upper = (f: Film): S => (f.M ? 'L' : 'R');
const during = (f: Film, a: number, b: number) => f.pics.filter((q) => q.u >= a && q.u <= b), at = (f: Film, u: number) => f.pics.reduce((m, q) => (Number.isNaN(m.u) || Math.abs(q.u - u) < Math.abs(m.u - u) ? q : m)), many = (a: Film[], g: (f: Film) => number, u = 0.5) => pick(a.map(g), u), share = (a: Film[], g: (f: Film) => boolean) => (100 * a.filter(g).length) / (a.length || 1);
const worst = (a: Film[], g: (f: Film) => number) => 'n=' + a.reduce((m, q) => (g(q) > g(m) ? q : m)).n;
/** m from the middle of the ball to the nearest of his gloves (wrist to finger tips) or forearms (without the elbow), also in between two pictures, and the step after the shot in which that is */
function gap(f: Film, what: 'glove' | 'fore'): [number, number] {
  let m = 9, when = 0; for (let i = 1; i < f.pics.length; i++) {
    const p = f.pics[i - 1], q = f.pics[i]; if (!(q.u > -0.25 && q.u < 0.35) || q.step >= f.stop) continue;
    for (let k = 0; k <= SUB; k++) { const w = k / SUB, ball = mid(p.ball, q.ball, w); for (const s of SIDES) { const H = mid(p.J['hand' + s], q.J['hand' + s], w), o = what === 'glove' ? mid(p.tip[s], q.tip[s], w) : mid(mid(p.J['fore' + s], q.J['fore' + s], w), H, 0.35), x = away(ball, H, o); if (x < m) { m = x; when = q.step; } } }
  } return [m, when];
}
const glove = (f: Film) => gap(f, 'glove')[0], fore = (f: Film) => gap(f, 'fore')[0];
{
  const hits = (a: Film[]) => share(a, (f) => glove(f) < TOUCHES); ok('ESKİ hâlinde ölçü hatayı görüyor: top eldivenin içinde', hits(was) > 30, `uçuşların %${hits(was).toFixed(0)}'i, en yakın ${cm(many(was, glove, 0))}`);
  ok('kaçan top hiçbir eldivene değmiyor, ara karelerde de, en az', many(now, glove, 0) >= TOUCHES, `${cm(many(was, glove, 0))} -> ${cm(many(now, glove, 0))}, ortanca ${cm(many(now, glove))}, ${worst(now, (f) => -glove(f))}`);
  ok('ön kolların içinden de geçmiyor, %5 / en az', many(now, fore, 0.05) >= TOUCHES && many(now, fore, 0) > F.BALL, `${cm(many(was, fore, 0.05))} -> ${cm(many(now, fore, 0.05))} / ${cm(many(now, fore, 0))}, ${worst(now, (f) => -fore(f))}`);
}

{ // m/s, about as in scene 250: he slides along his body with SLIDE, and seen from him the ball goes by like WAY. There an arm that went by its way over the pitch was pulled to the wrong side first, and in the way when it came
  const WAY = { along: -1.94, up: -0.6, ahead: -16.4 }, SLIDE = 4.73;
  /** One body in that clip, from 0.2 s before the ball is there to 0.2 s after, everything seen from where he is. `slide` = m/s towards his head, `aim` = where the ball is when his hands should have it, null = far away from him,
   *  `per` = pictures for every step. `stops` = his arms in one more picture after the last one, in which time stands still */
  const lies = (M: boolean, slide: number, aim: P | null, per = 1): Film & { stops: Record<string, P> } => {
    const m = M ? -1 : 1, pics: any[] = []; let stops: Record<string, P> = {}; draw(() => {
      const view = W.__view({ height: 1, bulk: 1, keeper: true }), b: any = new Body(view), C: any = newCue(), G: Rig = view.rig, at = (n: string, x = 0, y = 0): P => { const q = new V3(x, y, 0).applyQuaternion(G.wq[G.idx[n]]).add(G.wp[G.idx[n]]).multiply(view.root.scale); return [q.x, q.y, q.z]; }, arms = (): Record<string, P> => Object.fromEntries(['foreL', 'foreR', 'handL', 'handR'].map((n) => [n, at(n)]));
      view.root.scale.multiplyScalar(BIG); Object.assign(C, { keeper: true, vain: true, gaze: 1, clip: 'gk_againn' + (M ? '_M' : ''), vx: m * slide }); for (let i = -12 * per; i <= 12 * per; i++) {
        const u = (i * DT) / per, ball: P = aim ? [aim[0] + m * WAY.along * u, aim[1] + WAY.up * u - 4.9 * u * u, aim[2] + WAY.ahead * u] : [9 * m, 1, 9]; C.x = C.vx * u; C.t = CLIPS.gk_againn.hit + u; C.look.set(C.x + ball[0], ball[1], ball[2]); b.update(DT / per, C, u);
        pics.push({ step: i, u, ball, J: arms(), tip: { L: at('handL', 0.11, -0.11), R: at('handR', -0.11, -0.11) } });
      } b.update(0, C, 12 * DT); stops = arms();
    }); return { n: 0, M, stop: Infinity, pics, stops } as any;
  };
  const near = (f: Film) => Math.min(glove(f), fore(f)), was: number[] = [], still: number[] = [], differ: number[] = []; for (const M of [false, true]) {
    // a hand's breadth beside the upper wrist as it is drawn, towards his head: drawn like that the ball would go through it
    const drawn = lies(M, 0, null), w = drawn.pics[12].J[M ? 'handL' : 'handR'], aim: P = [w[0] + (M ? -0.07 : 0.07), w[1] + 0.05, w[2]], f = lies(M, 0, aim); was.push(near({ ...drawn, pics: drawn.pics.map((q, i) => ({ ...q, ball: f.pics[i].ball })) })); still.push(near(f));
    for (const v of [-SLIDE, SLIDE]) lies(M, v, aim).pics.forEach((q, i) => { for (const n in q.J) differ.push(len(sub(q.J[n], f.pics[i].J[n]))); });
  }
  ok('üst bileğine gelen topa kolu bütünüyle yer açıyor, iki yanda', Math.max(...was) < F.BALL && Math.min(...still) >= TOUCHES, `${was.map(cm).join(', ')} -> ${still.map(cm).join(', ')}`);
  ok('kendi kaymasını hesaba katıyor: dururken de kayarken de aynı', Math.max(...differ) < 0.005, `en çok ${(Math.max(...differ) * 100).toFixed(1)} cm fark`);
  // the turf holds his lower arm up. Where it lies must not depend on how many pictures there are: pushed back from the same spot in every one of them it would hang there
  const hangs: number[] = [], stops: number[] = []; for (const M of [false, true]) {
    const one = lies(M, 0, null), s = M ? 'R' : 'L'; for (const per of [2, 3, 4]) {
      const f = lies(M, 0, null, per), end = f.pics[f.pics.length - 1]; for (let i = 12; i <= 24; i++) for (const n of ['fore' + s, 'hand' + s]) hangs.push(len(sub(one.pics[i].J[n], f.pics[i * per].J[n]))); for (const n in f.stops) stops.push(len(sub(f.stops[n], end.J[n])));
    }
  }
  ok('alt kolu yerde hep aynı yerde, 1, 2, 3 veya 4 kat resimde', Math.max(...hangs) < 0.01, `en çok ${(Math.max(...hangs) * 1000).toFixed(1)} mm fark`); ok('ve zaman durunca kolları olduğu yerde kalıyor', Math.max(...stops) < 0.002, `en çok ${(Math.max(...stops) * 1000).toFixed(1)} mm fark`);
}

/** seen by somebody who stands in front of him: along his body, from the hips to the head, and up. Do his forearms or hands lie across each other there? */
const flat = (f: Film, q: Pic, p: P): [number, number] => { const x = sub(p, q.J.hips); return [(x[0] * q.front[2] - x[2] * q.front[0]) * (f.M ? -1 : 1), x[1]]; };
const turns = (a: [number, number], b: [number, number], c: [number, number]) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), cuts = (a: [number, number], b: [number, number], c: [number, number], d: [number, number]) => turns(a, b, c) * turns(a, b, d) < 0 && turns(c, d, a) * turns(c, d, b) < 0;
const crossed = (f: Film, q: Pic) => { const [L, U] = SIDES.map((s) => [q.J['fore' + s], q.J['hand' + s], q.tip[s]].map((p) => flat(f, q, p))); return [0, 1].some((i) => [0, 1].some((j) => cuts(L[i], L[i + 1], U[j], U[j + 1]))); };
/** is there an arm between his face and whoever stands in front of him? */
const hidden = (q: Pic) => SIDES.some((s) => ([[q.J['arm' + s], q.J['fore' + s]], [q.J['fore' + s], q.J['hand' + s]], [q.J['hand' + s], q.tip[s]]] as [P, P][]).some(([a, b]) => { for (let i = 0; i <= 10; i++) for (const eye of [q.nose, q.brow]) { const o = sub(mid(a, b, i / 10), eye), on = dot(o, q.front); if (on > 0.02 && len(sub(o, mid([0, 0, 0], q.front, on))) < 0.08) return true; } return false; }));
const bend = (q: Pic, s: S) => angle(sub(q.J['fore' + s], q.J['arm' + s]), sub(q.J['hand' + s], q.J['fore' + s])), knee = (q: Pic, s: S) => angle(sub(q.J['shin' + s], q.J['thigh' + s]), sub(q.J['foot' + s], q.J['shin' + s]));
{
  const apart = (f: Film) => Math.min(...during(f, 0, 0.35).map((q) => len(sub(q.J.handL, q.J.handR)))), cross = (f: Film) => during(f, 0, 0.35).filter((q) => crossed(f, q)).length, covers = (f: Film) => during(f, -0.02, 0.35).filter(hidden).length, face = (f: Film) => Math.min(...during(f, -0.02, 0.35).flatMap((q) => SIDES.map((s) => away(q.nose, q.J['hand' + s], q.tip[s]))));
  ok('eller ayrı yerde, ortanca / en az', many(now, apart) > 0.28 && many(now, apart, 0) > 0.16, `${cm(many(was, apart))} -> ${cm(many(now, apart))} / ${cm(many(now, apart, 0))}, ${worst(now, (f) => -apart(f))}`);
  ok('kollar göğsünün önünde çaprazlaşmıyor: hamlelerin payı', share(now, (f) => cross(f) > 1) < 5, `${share(was, (f) => cross(f) > 1).toFixed(0)}% -> ${share(now, (f) => cross(f) > 1).toFixed(0)}%`);
  ok('yüzünün önünde kol yok: hamlelerin payı', share(now, (f) => covers(f) > 1) < 8, `${share(was, (f) => covers(f) > 1).toFixed(0)}% -> ${share(now, (f) => covers(f) > 1).toFixed(0)}%`);
  ok('eldiven yüzünden uzak, ortanca / en az', many(now, face) > 0.3 && many(now, face, 0) > 0.2, `${cm(many(was, face))} -> ${cm(many(now, face))} / ${cm(many(now, face, 0))}, ${worst(now, (f) => -face(f))}`);
}
{ // the lower arm carries him
  const low = (f: Film, n: string) => Math.max(...during(f, 0.02, 0.35).map((q) => q.J[n + lower(f)][1])), along = (f: Film) => { const q = at(f, 0.1); return flat(f, q, q.J.head)[0] - flat(f, q, q.J['hand' + lower(f)])[0]; };
  ok('alt kol yerde tutunuyor: dirsek, ortanca / en yüksek', many(now, (f) => low(f, 'fore')) < 0.14 && many(now, (f) => low(f, 'fore'), 1) < 0.22, `${cm(many(now, (f) => low(f, 'fore')))} / ${cm(many(now, (f) => low(f, 'fore'), 1))}`);
  ok('ve eli, ortanca / en yüksek', many(now, (f) => low(f, 'hand')) < 0.2 && many(now, (f) => low(f, 'hand'), 1) < 0.32, `${cm(many(was, (f) => low(f, 'hand')))} -> ${cm(many(now, (f) => low(f, 'hand')))} / ${cm(many(now, (f) => low(f, 'hand'), 1))}`);
  ok('o el başının yanında değil, kaburgalarının önünde, ortanca', many(now, along) > 0.2, `başından ${cm(many(was, along))} -> ${cm(many(now, along))} aşağıda`);
}
{ // the upper one is late and short: it is furthest from him when the ball has gone
  const out = (f: Film, q: Pic) => len(sub(q.J['hand' + upper(f)], q.J.hips)), peak = (f: Film) => during(f, -0.05, 0.32).reduce((m, q) => (out(f, q) > out(f, m) ? q : m)), goes = (f: Film) => len(sub(sub(peak(f).J['hand' + upper(f)], peak(f).J.hips), sub(at(f, 0).J['hand' + upper(f)], at(f, 0).J.hips)));
  ok('refleks geç: el en uzağa top geçtikten sonra varıyor, ortanca', many(now, (f) => peak(f).u) > 0.04 && many(now, (f) => peak(f).u) < 0.26 && share(now, (f) => peak(f).u > 0.02) > 80, `${ms(many(was, (f) => peak(f).u))} -> ${ms(many(now, (f) => peak(f).u))}, hamlelerin %${share(now, (f) => peak(f).u > 0.02).toFixed(0)}'inde`);
  ok('refleks küçük ama görünür: elin yolu, ortanca', many(now, goes) > 0.12 && many(now, goes) < 0.7, cm(many(now, goes))); ok('ve kısa: dirsek orada bile bükük, ortanca', many(now, (f) => bend(peak(f), upper(f))) > 12, deg(many(now, (f) => bend(peak(f), upper(f)))));
}
{
  const gaze = (f: Film, u: number) => { const q = at(f, u); return angle(q.eyes, sub(q.ball, q.nose)); }; ok('gözü topta, top gelirken ortanca', many(now, (f) => gaze(f, -0.04)) < 60 && many(now, (f) => gaze(f, -0.04)) <= many(was, (f) => gaze(f, -0.04)) + 1, `${deg(many(was, (f) => gaze(f, -0.04)))} -> ${deg(many(now, (f) => gaze(f, -0.04)))}`);
  /** a ball behind him is further round than a neck goes: how much nearer to it he looks than if his head had stayed where it was before */
  const after = (f: Film) => { const p = at(f, -0.1), q = at(f, 0.2), to = sub(q.ball, q.nose); return angle(p.eyes, to) - angle(q.eyes, to); }; ok('top geçince başı peşinden dönüyor, ortanca', many(now, after) > 15, `${deg(many(was, after))} -> ${deg(many(now, after))}`);
}

console.log('\n  Hareket, zemin ve ağır çekim');
{ const pace = (names: string[]) => (f: Film) => { let m = 0; f.pics.forEach((q, i) => { const p = f.pics[i - 1]; if (p && q.u > -0.25 && q.u < 0.6) for (const n of names) m = Math.max(m, len(sub(sub(q.J[n], q.J.hips), sub(p.J[n], p.J.hips))) / DT); }); return m; }, hands = pace(['handL', 'handR']), all = pace(JOINTS); ok('eldiven sıçramıyor, en hızlı', many(now, hands, 1) < 20, `${many(was, hands, 1).toFixed(1)} -> ${many(now, hands, 1).toFixed(1)} m/s, ${worst(now, hands)}`); ok('hiçbir eklem sıçramıyor, %99', many(now, all, 0.99) < 24, `${many(was, all, 0.99).toFixed(1)} -> ${many(now, all, 0.99).toFixed(1)} m/s, ${worst(now, all)}`); }
{ const neck = (f: Film) => Math.max(...during(f, -0.3, 0.6).map((q) => 90 - angle(q.eyes, q.up))), most = (f: Film) => Math.max(...during(f, -0.3, 0.6).flatMap((q) => SIDES.flatMap((s) => [bend(q, s), knee(q, s)]))); ok('dirsek, diz ve ense insan sınırında', many(now, most, 1) < 150 && many(now, neck, 1) < 80, `${deg(many(now, most, 1))}, ${deg(many(now, neck, 1))}, ${worst(now, most)}`); }
{ const deep = (f: Film) => Math.max(0, ...during(f, -0.3, 0.6).map((q) => -q.low)); ok('çime gömülmüyor, %90 / en kötü', many(now, deep, 0.9) < 0.04 && many(now, deep, 1) < 0.1, `${cm(many(was, deep, 0.9))} / ${cm(many(was, deep, 1))} -> ${cm(many(now, deep, 0.9))} / ${cm(many(now, deep, 1))}, ${worst(now, deep)}`); }
{
  /** m between the two pictures of the same moment, the joint that is furthest off, at each of these times */
  const apart = (a: Film[][], times: number[]) => a.flatMap(([f, g]) => times.map((u) => { const p = at(f, u), q = g.pics.filter((x) => x.step === p.step).at(-1)!; return Math.max(...JOINTS.slice(0, 10).map((n) => len(sub(p.J[n], q.J[n])))); }));
  const all = lost.map((n, i) => [now[i], film(n, 3)!]), slow = all.filter((_, i) => i % 2 === 0), off = apart(slow, [0, 0.12]);
  ok('ağır çekimde aynı poz, ortanca / %90', pick(off) < 0.06 && pick(off, 0.9) < 0.15, `${cm(pick(off))} / ${cm(pick(off, 0.9))}`); ok('ağır çekimde de eldivene değmiyor, en az', many(slow.map(([, g]) => g), glove, 0) >= TOUCHES, cm(many(slow.map(([, g]) => g), glove, 0)));
  ok('ağır çekim maçı değiştirmiyor', slow.every(([f, g]) => f.path === g.path));
  // all of them once the ball is through: he lies still on his lower arm then, there is nothing left that could be under way
  const later = apart(all, [0.12, 0.22]), mm = (x: number) => (x * 1000).toFixed(0) + ' mm'; ok('top geçtikten sonra da aynı poz, hepsinde, ortanca / %90', pick(later) < 0.02 && pick(later, 0.9) < 0.05, `${mm(pick(later))} / ${mm(pick(later, 0.9))}, n=${later.length}`);
  /** m/s of the quickest elbow or hand from one of those pictures to the next: the turf does not throw an arm from one side to the other either */
  const leaps = (f: Film) => { let m = 0; f.pics.forEach((q, i) => { const p = f.pics[i - 1]; if (p && q.u > -0.25 && q.u < 0.6) for (const n of ['foreL', 'foreR', 'handL', 'handR']) m = Math.max(m, len(sub(sub(q.J[n], q.J.hips), sub(p.J[n], p.J.hips))) / (DT / 3)); }); return m; }, slowed = all.map(([, g]) => g);
  ok('ağır çekimde de hiçbir kol sıçramıyor, en hızlı', many(slowed, leaps, 1) < 24, `${many(slowed, leaps, 1).toFixed(1)} m/s, ${worst(slowed, leaps)}`);
  // he gets up over his lower arm: its elbow lies on the side of his boots and stays there, it is bent, and neither elbow nor hand is in the turf
  const both = all.flat(), least = (g: (f: Film, q: Pic) => number, a: number, b: number) => (f: Film) => Math.min(...during(f, a, b).map((q) => g(f, q)));
  /** m from the line between shoulder and hand to that elbow, level with the turf and towards his boots: below 0 it has gone over to the other side */
  const aside = least((f, q) => { const s = lower(f), d = sub(q.J['hand' + s], q.J['arm' + s]), e = sub(q.J['fore' + s], q.J['arm' + s]); return ((e[2] * d[0] - e[0] * d[2]) / (hyp(d[0], d[2]) || 1)) * (f.M ? -1 : 1); }, 0, 0.5);
  const above = least((f, q) => Math.min(q.J['fore' + lower(f)][1], q.J['hand' + lower(f)][1]), -0.05, 0.6), bent = least((f, q) => bend(q, lower(f)), 0.35, 0.5);
  ok('alt dirsek kalkarken de hep bacaklarının yanında, iki hızda da, en az', many(both, aside, 0) > 0.02, `${cm(many(both, aside, 0))}, ${worst(both, (f) => -aside(f))}`);
  ok('ne o dirsek ne de o el çimin içinde, en alçak', many(both, above, 0) > 0.04, `${cm(many(both, above, 0))}, ${worst(both, (f) => -above(f))}`); ok('ve üstünde kalkarken dirseği bükük, en az', many(both, bent, 0) > 30, `${deg(many(both, bent, 0))}, ${worst(both, (f) => -bent(f))}`);
}

// ------------------------------------------------------------------ 3. the match
console.log('\n3. Oyuna dokunmuyor');
ok('top, kaleci ve rastgele sayılar çizimle ve çizimsiz aynı', now.every((f) => f.path === raw.get(f.n)) && was.every((f) => f.path === raw.get(f.n)), `${now.length} hamle`);
ok('baştan boşa giden her hamlede eldivenler topa çekilmiyor', now.every((f) => { const a = f.pics.filter((q) => q.clip.startsWith('gk_againn')); return a.length > 5 && a.every((q) => q.vain && !q.pulled); }));
{
  const all = got.map((n) => film(n)!), saves = all.filter((f) => f.saved), wrong = all.filter((f) => f.path !== raw.get(f.n) || f.pics.some((q) => q.vain && q.clip.startsWith('gk_again')) || f.pics.some((q) => q.clip.startsWith('gk_againn') && !q.pulled) || (f.saved && f.pics.some((q) => q.clip.startsWith('gk_againn')))), air = (f: Film) => Math.min(...SIDES.map((s) => len(sub(f.saved!.grip[s], f.saved!.ball)))) - F.BALL;
  ok('topa yetişen hamle hiç böyle çizilmiyor', all.length >= 20 && saves.length >= 10 && !wrong.length, `${all.length} hamle, ${saves.length} kurtarış, ${wrong.length} yanlış ${wrong.slice(0, 5).map((f) => f.n).join(' ')}`); ok('ve eldiveni topta, ortanca / %90', many(saves, air) < 0.09 && many(saves, air, 0.9) < 0.115, `${cm(many(saves, air))} / ${cm(many(saves, air, 0.9))}`);
}
console.log('\n  Tek tek:'); for (const n of [4, 2, 128, 250]) { const f = film(n), o = film(n, 1, true); console.log(`  n=${n}: ${!f ? 'ilk şuttan sonra yerde değil' : !f.save ? 'ikinci hamle yok' : !f.vain ? `${f.save.out}, ${f.save.y.toFixed(2)} m yüksekte` : `kaçırdı, ${f.save.y.toFixed(2)} m yüksekte; top eldivene en yakın ${cm(glove(o!))} (adım ${gap(o!, 'glove')[1]}) -> ${cm(glove(f))} (adım ${gap(f, 'glove')[1]}), ön kola ${cm(fore(o!))} -> ${cm(fore(f))} (adım ${gap(f, 'fore')[1]})`}`); }
console.log(bad ? `\n${bad} HATA, ${((Date.now() - T0) / 1000).toFixed(0)} s` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
