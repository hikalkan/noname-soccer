// node --experimental-transform-types tools/drop.ts - a keeper gets his hands to it and cannot hold it: does the ball go where a ball can go, and is there something left of it for somebody?
// 1. the shot that went through him: over the bar comes a chip, off the post, and the volley after it he turned back through his own ribs
// 2. shots from in front, from the wing and volleys off the woodwork, at both ends: the ball against the line hips - chest - neck of the real skeleton, from the touch on
// 3. what drops in front of him: how fast, how far, and who has it first when a forward runs in
// Every limit is measured here on purpose, not imported from the game; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const DT = 1 / 60, IDLE = newInput(), hyp = Math.hypot, W: any = globalThis, V3 = THREE.Vector3, T0 = Date.now(), LOOK = new Rng(9); Math.random = () => LOOK.next();
let R = new Rng(3), bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(56)} ${note}`); };
const mid = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, spread = (a: number[]) => [0.1, 0.5, 0.9].map((u) => mid(a, u).toFixed(1)).join(' - '), pc = (n: number, of: number) => `%${((100 * n) / (of || 1)).toFixed(1)}`;
// the real Actors with real bones, as in tools/rebounds.ts; only the shaders and the canvas are left out
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

// ------------------------------------------------------------------ the scenes. x runs from his goal line (0) up the pitch
type V = [number, number, number];
interface Scene { s: Sim; g: Pl; d: number; what: string }
function pitch(n: number, seed: number) {
  const t = (n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), g = s.gk(t), d = s.dir[t], b = s.ball; s.setPhase('play'); s.set = null; s.now = 1; s.wet = (n >> 1) & 1;
  const put = (p: Pl, x: number, z: number) => Object.assign(p, { x: d * (x - F.HX), z, face: ((p.team === t ? d : -d) * Math.PI) / 2 }), only = (...keep: Pl[]) => { for (const p of s.ps) p.off = p !== g && !keep.includes(p); };
  const strike = (by: Pl, from: [number, number], to: V, T: number, shot: boolean) => { put(by, from[0] + 0.5, from[1]); by.cool = 2; s.putBall(d * (from[0] - F.HX), from[1]); (s as any).launch(d * (to[0] - F.HX), to[1], to[2], T); b.last = by; b.lastTeam = by.team; s.sinceKick = 0; if (shot) { b.shot = { by, t: 0, on: false, fine: false, dist: from[0], pen: false }; s.lastShot = { by, t: s.now }; } };
  return { s, g, d, own: s.mates(t), foes: s.mates((1 - t) as 0 | 1), put, only, strike };
}
/** a chip or a cross comes down on bar or post and he stands under it: 'direğe düşen' of tools/secondball.ts, the same balls */
function chip(n: number): Scene {
  const { s, g, d, own, foes, put, only, strike } = pitch(n, 7000 + n), by = foes[9], men = [foes[10], own[2]], from: [number, number] = [R.range(8, 24), R.range(-18, 18)], to: V = R.chance(0.65) ? [0, F.GH + R.range(-0.19, 0.19), R.range(-3.6, 3.6)] : [0, R.range(0.15, 2.4), (R.chance(0.5) ? 1 : -1) * (F.GW + R.range(-0.19, 0.19))], T = R.range(0.8, 1.7);
  only(by, ...men); for (const p of men) { put(p, R.range(2.5, 9), R.range(-5, 5)); p.vx = -d * R.range(0, 5); } put(g, R.range(0.3, 2.6), to[2] * R.range(0.5, 1) + R.range(-0.8, 0.8)); strike(by, from, to, T, R.chance(0.4)); return { s, g, d, what: `direğe düşen ${n}` };
}
/** a shot at the goal, `wide` = up to so many radians beside the middle; with `run` a forward follows it in */
function shot(n: number, wide: number, run: boolean): Scene {
  const { s, g, d, foes, put, only, strike } = pitch(n, 30000 + n), a = R.range(-wide, wide), L = R.range(8, 23), from: [number, number] = [Math.max(1.5, L * Math.cos(a)), L * Math.sin(a)], to: V = [0, R.range(0.15, 2.5), R.range(-3.7, 3.7)], v = R.range(15, 30), l = hyp(...from), o = Math.min(3.4, 0.9 + l * 0.1) * R.range(0.4, 1), near = (R.chance(0.5) ? 1 : -1) * R.range(2, 4.5);
  only(...(run ? [foes[9], foes[8]] : [foes[9]])); put(g, (from[0] / l) * o, (from[1] / l) * o + R.range(-0.5, 0.5)); g.react = R.range(0.1, 0.19); if (run) { put(foes[8], Math.min(from[0], 11), from[1] * 0.7 + near); foes[8].vx = -d * 4; }
  strike(foes[9], from, to, hyp(from[0], to[2] - from[1]) / v, true); return { s, g, d, what: `şut ${n}: ${from.map((x) => x.toFixed(1)).join(', ')} m, ${v.toFixed(0)} m/s` };
}

// ------------------------------------------------------------------ 1. and 2. the ball and his ribs
/** the first ball he beats away: the step, and whether its new way leads through the middle of him, 1.9 m tall */
interface Beat { step: number; kind: string; clip: string; v: number; off: V; through: boolean }
const over = ({ s, g }: Scene) => s.phase !== 'play' || (!!s.ball.owner && (s.ball.owner !== g || g.state !== 'dive'));
function beaten(c: Scene): Beat | null {
  const { s, g, d } = c, b = s.ball; for (let i = 0; i < 240; i++) {
    const v = hyp(b.vx, b.vy, b.vz); s.step(DT, IDLE); const e = s.events.find((e) => e.e === 'save' && e.gk === g); s.events.length = 0;
    if (e?.e === 'save' && !e.caught && b.last === g) { const sp = hyp(b.vx, b.vz) || 1, T = ((g.x - b.x) * b.vx + (g.z - b.z) * b.vz) / (sp * sp); return { step: i, kind: g.save!.kind, clip: g.clip, v, off: [b.vx * d, b.vy, b.vz], through: T > 0.01 && Math.abs((g.x - b.x) * b.vz - (g.z - b.z) * b.vx) / sp < 0.2 && b.y + b.vy * T - 5.75 * T * T < 1.9 }; } if (over(c)) return null;
  } return null;
}
const LINE = new THREE.Line3(), AT_LINE = new V3();
/** the same scene once more, drawn: metres from the middle of the ball to the line hips - chest - neck at the touch, and the least in the 0.4 s after it */
function ribs({ s, g }: Scene, step: number): [number, number] {
  const A: any = new Actors(s, TEAM, TEAM), a = A.a[g.id], b = s.ball; A.sync(true); let first = 9, least = 9;
  for (let i = 0; i <= step + 24; i++) {
    A.prev(); s.step(DT, IDLE); s.events.length = 0; A.update(DT, 1, CAM, i * DT, 900); if (i < step) continue; if (b.owner || b.last !== g) break;
    const [hip, chest, neck] = ['hips', 'chest', 'neck'].map((n) => A.joint(a, a.view.rig.idx[n], new V3()) as THREE.Vector3), B = new V3(b.x, b.y, b.z), far = (p: THREE.Vector3, q: THREE.Vector3) => LINE.set(p, q).closestPointToPoint(B, true, AT_LINE).distanceTo(B); least = Math.min(least, far(hip, chest), far(chest, neck)); if (i === step) first = least;
  } return [first, least];
}
interface Seen extends Beat { what: string; first: number; least: number }
/** every scene twice from the same dice: once to find the touch, once to look at it */
function sweep(name: string, N: number, seed: number, make: (n: number) => Scene, only = -1): Seen[] {
  R = new Rng(seed); const T: Seen[] = []; for (let n = 0; n < N; n++) { const was = R.s, c = make(n), next = R.s, t = only < 0 || n === only ? beaten(c) : null; if (!t) continue; R.s = was; const [first, least] = ribs(make(n), t.step); R.s = next; T.push({ ...t, what: c.what, first, least }); }
  if (only < 0) console.log(`  ${name.padEnd(14)} ${T.length} temas; gövdenin ortasına en yakın ${spread(T.map((t) => t.least))} m; ${Object.entries(T.reduce<Record<string, number>>((m, t) => { m[t.kind] = (m[t.kind] ?? 0) + 1; return m; }, {})).map(([k, v]) => `${k} ${v}`).join(', ')}`); return T;
}
/** his ribs, and the ball that has got into them after the touch: nearer to the line than that, metres, and by so much nearer than his hands had it */
const RIBS = 0.17, DEEPER = 0.03, into = (t: Seen) => t.least < RIBS && t.first - t.least > DEEPER, some = (a: Seen[]) => `${a.length} ${a.slice(0, 3).map((t) => `${t.clip} ${(t.least * 100).toFixed(0)} cm (${t.what})`).join('; ')}`;
console.log('1. Kaburgasından geçen top');
{ const [t] = sweep('', 3380, 102, chip, 3379); ok('direkten dönen, sonra vole: önünden gider', !!t && !t.through && t.least > RIBS, t ? `${t.clip}, ${t.v.toFixed(1)} → ${hyp(...t.off).toFixed(1)} m/s, sahaya ${t.off[0].toFixed(1)}, yana ${t.off[2].toFixed(1)}; gövdeye en yakın ${(t.least * 100).toFixed(0)} cm` : 'dokunmadı'); }
console.log('\n2. Elden dönen top ve gövdesi');
{
  const T = [...sweep('önden şut', 1500, 5, (n) => shot(n, 0.6, false)), ...sweep('kanattan şut', 2400, 6, (n) => shot(n, 1.35, false)), ...sweep('direğe düşen', 2400, 102, chip)], deep = T.filter(into), thr = T.filter((t) => t.through), close = T.filter((t) => t.first < 0.11), firm = T.filter((t) => t.kind !== 'punch' && hyp(...t.off) > t.v);
  ok('yeni yolu gövdesinin ortasından geçmez', !thr.length, some(thr)); ok('çizilen kaburgalarına girmez', deep.length <= T.length * 0.01, `${pc(deep.length, T.length)}, ${some(deep)}`); ok('gövdesinin içinde değil, önünde karşılar', !close.length, some(close)); ok('hız kazanmaz', !firm.length, some(firm));
}

// ------------------------------------------------------------------ 3. what drops in front of him
console.log('\n3. Elinden önüne düşen, bir hücumcu koşuyor');
{
  /** slower than that off both hands it has dropped, m/s */ const SOFT = 5, N = 4000; R = new Rng(57); let all = 0; const D: { v: number; off: number; far: number; first: 'kaleci' | 'hücum' | 'kimse'; t: number; goal: boolean; dive: boolean }[] = [];
  for (let n = 0; n < N; n++) {
    const c = shot(n, 0.6, true), { s, g } = c, b = s.ball, t = beaten(c); if (!t) continue; all++; const off = hyp(...t.off); if (off >= SOFT || t.kind === 'leg' || t.kind === 'block') continue; const x = g.x, z = g.z, r = { v: t.v, off, far: 0, first: 'kimse' as 'kaleci' | 'hücum' | 'kimse', t: 9, goal: false, dive: /low|mid|top/.test(t.clip) }; D.push(r);
    for (let i = 1; i < 180 && s.phase === 'play'; i++) { s.step(DT, IDLE); s.events.length = 0; if (r.first !== 'kimse') continue; r.far = hyp(b.x - x, b.z - z); const o = b.owner ?? (b.last !== g ? b.last : null); if (o) { r.first = o === g ? 'kaleci' : 'hücum'; r.t = i * DT; } } r.goal = (s.phase as string) === 'goal';
  }
  const n = D.length, by = (k: string) => D.filter((r) => r.first === k), goals = D.filter((r) => r.goal).length;
  console.log(`  ${N} şut, ${all} çeldi, ${n} düştü (${D.filter((r) => r.dive).length} dalışta): gelen ${spread(D.map((r) => r.v))}, giden ${spread(D.map((r) => r.off))} m/s, ilk dokunuşa kadar ${spread(D.map((r) => r.far))} m; kaleci ${spread(by('kaleci').map((r) => r.t))} s, hücum ${spread(by('hücum').map((r) => r.t))} s sonra`);
  ok('olur ama seyrektir', n > all * 0.03 && n < all * 0.15, pc(n, all)); ok('gerçek bir yarıştır', by('kaleci').length > n * 0.15 && by('hücum').length > n * 0.15, `kaleci ${pc(by('kaleci').length, n)}, hücum ${pc(by('hücum').length, n)}, kimse ${pc(by('kimse').length, n)}`); ok('hazır gol değildir', goals < n * 0.4, pc(goals, n)); ok('hep aynı yere düşmez', mid(D.map((r) => r.off), 0.9) > mid(D.map((r) => r.off), 0.1) + 1.5);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
