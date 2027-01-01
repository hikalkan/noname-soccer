// node --experimental-transform-types tools/cutfree.ts - which boot does he stand on when he sets off straight, comes down between two steps of the match, or cuts the ball one way and at once the other?
// 1. the spot of a step: under his weight only when he pushes hard, straight ahead and at a run already. Slower ones and turns are where they were
// 2. drawn three times as often as the match steps: a boot that lies flat is not pulled over the turf, in no single picture. One that has gone round the other leg and is out of reach there comes down on its toes, and
//    a fall that is told in the steps of the match goes on in between
// 3. one cut after the other, with the ball. Not every cut finds him on both boots, so nobody counts how often the old one goes: whenever it is free to go he does not wait on it, it only goes while the new one carries him, and
//    he does not hang in the air for it. When it is free to go stands in a table of its own
// 4. no limits, only where to look: the pictures behind "sert itiş basan ayağın üstünden" of tools/plant.ts for a straight run, and what keeps two legs near each other in the films of 3
// tools/plant.ts, tools/cutplant.ts and tools/turnform.ts judge the whole of it. The exit code is 1 when a limit is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { ROOM } from '../src/player/apart.ts';
import { CLIPS } from '../src/player/clips.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';
import { landing, TREAD } from '../src/player/tread.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity), num = (x: number) => x.toFixed(1);
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };

// the real Actors with real bones; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), { Body, newCue } = await import('../src/player/body.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

/** seconds, arrows (x = towards the goal), sprint */
type Leg = [number, number, number, boolean?];
interface Boot { lock: boolean; /** it had to go because his leg is too short */ early: boolean; /** the point of its step at which it went before its time, 1 = it did not */ begun: number; /** he still stands on it, and it is free to go */ waits: boolean; flat: boolean; ankle: THREE.Vector3; ball: THREE.Vector3; /** m it goes round the other leg */ out: number }
interface Shot { t: number; own: boolean; /** what he pushes with, m/s² */ ax: number; az: number; /** centre of mass */ com: THREE.Vector3; boots: Boot[]; /** m between the two legs */ legs: number }
const MASS: [string, string, number][] = [['hips', 'neck', 0.5], ['neck', 'head', 0.08], ...['L', 'R'].flatMap((s) => [['arm' + s, 'fore' + s, 0.028], ['fore' + s, 'hand' + s, 0.022], ['thigh' + s, 'shin' + s, 0.1], ['shin' + s, 'foot' + s, 0.0465], ['foot' + s, 'toe' + s, 0.0135]] as [string, string, number][])];

/** m between two chains of points */
function apart(a: THREE.Vector3[], b: THREE.Vector3[]) {
  const line = new THREE.Line3(), p = new V3(), w = new V3(); let m = Infinity;
  for (const [x, y] of [[a, b], [b, a]]) for (let i = 0; i + 1 < x.length; i++) for (let k = 0; k <= 6; k++) { p.lerpVectors(x[i], x[i + 1], k / 6); for (let j = 0; j + 1 < y.length; j++) { line.set(y[j], y[j + 1]); m = Math.min(m, line.closestPointToPoint(p, true, w).distanceTo(p)); } }
  return m;
}
/** the man of tools/plant.ts, dice included. `sub` = pictures for every step of the match */
function film(path: Leg[], seed: number, ball: boolean, sub: number): Shot[] {
  R = new Rng(seed * 31 + 1); const s = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8]), I = newInput(), p = s.ps[9], d = s.dir[0]; s.setPhase('play'); s.set = null; for (const q of s.ps) if (q.idx && q !== p) q.off = true;
  s.resetTo(p); Object.assign(p, { x: 18 * d, z: 0, face: (Math.PI / 2) * d, ph: R.next() }); s.ctrl = p; if (ball) { s.putBall(p.x + d * 0.6, p.z); s.gain(p); } else { s.putBall(p.x + d * 30, -30); s.ball.lastTeam = 0; s.now = s.sinceKick = 1; s.tick = 4; } s.rules.off = null; s.rules.second = null;
  const A: any = new Actors(s, TEAM, TEAM), a = A.a[p.id], G: Rig = a.view.rig, at = (n: string, z = 0): THREE.Vector3 => A.joint(a, G.idx[n], new V3(), 0, 0, z), shots: Shot[] = [], T = path.reduce((n, q) => n + q[0], 0); A.sync(true); let t = 0;
  for (let i = 0; i < T * 60; i++) {
    let u = i * DT + 1e-6, k = path[path.length - 1]; for (const q of path) { if (u < q[0]) { k = q; break; } u -= q[0]; } I.mx = k[1] * d; I.mz = k[2]; I.sprint = !!k[3]; const vx = p.vx, vz = p.vz; A.prev(); s.step(DT, I); s.events.length = 0;
    for (let j = 1; j <= sub; j++) {
      A.update(DT / sub, j / sub, CAM, (t += DT / sub), 900); const com = new V3(), leg = (S: string) => [at('shin' + S), at('foot' + S), at('toe' + S, 0.05)]; for (const [m, n, w] of MASS) com.addScaledVector(at(m).add(at(n)), w / 2);
      shots.push({ t, own: s.ball.owner === p, ax: (p.vx - vx) / DT, az: (p.vz - vz) / DT, com, legs: apart(leg('L'), leg('R')), boots: ['L', 'R'].map((S, n): Boot => { const F = a.ft[n]; return { lock: F.lock, early: F.early, begun: F.begun, waits: a.frees(F, a.ft[1 - n], (a.ph + n * 0.5) % 1, Math.max(0.4, a.dph * 60 * sub), { vx: a.vx, vz: a.vz }), flat: F.lock && Math.abs(F.pit) < 0.05, ankle: at('foot' + S), ball: at('toe' + S), out: a.legsApart.out[n] }; }) });
    }
  }
  return shots;
}

console.log('1. Adımın yeri');
{
  /** m ahead of his hips the boot comes down; the same without the rule for a hard push at a run */
  const spot = (vx: number, vz: number, ax: number, az: number) => landing({ x: 0, z: 0 }, vx, vz, ax, az, 0.15, 0.8, 1), was = (...q: [number, number, number, number]) => { const u = TREAD.UNDER; TREAD.UNDER = 0; const o = spot(...q); TREAD.UNDER = u; return o; }, moved = (...q: [number, number, number, number]) => { const a = spot(...q), b = was(...q); return hyp(a.x - b.x, a.z - b.z); };
  const now = spot(0, 5.8, 0, 14).z, old = was(0, 5.8, 0, 14).z; ok('koşuda düz ve sert iterken ayak ağırlığının altına iner', now < 0.15 && now > -0.05 && old - now > 0.12, `kalçanın ${num(100 * old)} -> ${num(100 * now)} cm önüne`);
  const rest: [string, [number, number, number, number]][] = [['yavaşken', [0, 3, 0, 14]], ['90° dönüş', [5.8, 0, 0, 20]], ['45° dönüş', [0, 5.8, 14, 14]], ['fren', [0, 5.8, 0, -18]], ['sabit koşu', [0, 5.8, 0, 2]]]; ok('ilk adım, dönüş, fren ve sabit koşu yerinde kalır', rest.every(([, q]) => moved(...q) < 1e-9), rest.map(([n, q]) => `${n} ${num(100 * moved(...q))}`).join(', ') + ' cm');
}

console.log('\n2. Üç kat sık çizim');
{
  const PATH: Leg[] = [[0.4, 0.45, 0], [0.82, 1, 0, true], [0.5, 0, 1, true], [0.73, -1, 0, true], [0.45, 0.77, -0.7, true], [0.37, 0, 0], [0.33, 1, 0], [0.9, 1, 0, true]], cut = (deg: number, run: boolean): Leg[] => [[1.15, 1, 0, run], [0.9, Math.cos(deg / DEG), Math.sin(deg / DEG), run]], paths = [PATH, ...[45, 90, 135, 180].flatMap((d) => [cut(d, true), cut(d, false)])]; let top = 0, note = '';
  for (const [n, path] of paths.entries()) for (const ball of [true, false]) for (const seed of [1, 5, 6]) { const f = film(path, seed, ball, 3); for (let i = 1; i < f.length; i++) if (f[i - 1].t > 0.3) for (const j of [0, 1]) { const p = f[i - 1].boots[j], q = f[i].boots[j]; if (!p.flat || !q.flat) continue; const v = 100 * hyp(q.ankle.x - p.ankle.x, q.ankle.z - p.ankle.z) * 180; if (v > top) { top = v; note = `yol ${n} ${ball ? 'toplu' : 'topsuz'} tohum ${seed} ${'LR'[j]}, t ${f[i].t.toFixed(2)}`; } } }
  ok('düz basan ayak hiçbir karede çekilmez', top < 60, `en çok ${num(top)} cm/s, ${note}`);
}
{ // his hips a little lower, the left boot 30 cm out on the turf, and another 20 cm on its way round the other leg: further than that leg gets
  const v = W.__view({ height: 1, bulk: 1 }), b: any = new Body(v), C = newCue(), G: Rig = v.rig, I = G.idx, F = b.ft[0], hinge = new V3(1, 0, 0), foot = I.footL, toe = I.toeL; for (let i = 0; i < 30; i++) b.update(DT, C, i * DT);
  const land = (out: number) => {
    b.fresh = true; b.update(DT, C, 1); G.shift(0, -0.1, 0); const H = G.wp[I.thighL], x = H.x + 0.3, z = H.z; G.reach(I.thighL, I.shinL, foot, new V3(x, 0.088, z), hinge); G.wq[foot].identity(); G.local(foot); G.list[toe].quaternion.identity(); G.fk(toe);
    Object.assign(F, { lock: true, mode: 'gait', pit: 0, yaw: 0, lyaw: 0, x, y: 0.088, z, lx: x, lz: z }); b.legsApart.out[0] = out; b.rests(DT, true, 0, 1, 1, 1); const [ax, ay, az] = b.pivot(F.lx, F.lz, F.lyaw, F.pit, 1, 1), A = G.wp[foot]; return { sole: 100 * Math.min(G.lowest(2, foot), G.lowest(2, toe)), out: 100 * (A.x - x), off: 100 * A.distanceTo(new V3(ax, ay, az)), pit: F.pit as number };
  }, far = land(0.2), near = land(0.05);
  ok('uzağa inen ayak parmak ucuna basar, havada kalmaz', far.pit > 0.05 && Math.abs(far.sole) < 1 && far.out > 10 && far.off < 0.5, `taban ${num(far.sole)} cm, topuk ${num(far.pit * DEG)}°, ${num(far.out)} cm dışarıda, basılı yerinden ${num(far.off)} cm`);
  ok('yetişebildiği yere düz basar', Math.abs(near.pit) < 0.01 && Math.abs(near.sole) < 1 && Math.abs(near.out - 5) < 0.5 && near.off < 0.5, `taban ${num(near.sole)} cm, ${num(near.out)} cm dışarıda`);
}
{ // 0.3 s of a slide, drawn 180 times a second: told in steps of 1/60 s, and with the time in between
  const drawn = (told: (i: number) => number, hz: number) => { const he = { clip: '', fresh: false, fallen: { raw: 0, step: 0, still: false, at: 0 } }; return Array.from({ length: 0.3 * hz }, (_, i): number => { const t = (Body.prototype as any).clock.call(he, 1 / hz, CLIPS.slide, told(i)); he.clip = 'slide'; return t; }); };
  const step = (i: number) => Math.floor(i / 3) / 60, steps = drawn(step, 180), leap = most(steps.slice(1).map((t, i) => t - steps[i])), late = most(steps.map((t, i) => Math.abs(step(i) - t))), even = most([60, 144, 180].flatMap((hz) => drawn((i) => i / hz, hz).map((t, i) => Math.abs(t - i / hz)))), held = drawn((i) => Math.min(step(i), 0.1), 180);
  ok('kayma, maçın adımları arasında da sürer', leap < 1.01 / 180 && late < 1 / 60 && Math.abs(held[held.length - 1] - 0.1) < 1e-9, `karede en çok ${num(1000 * leap)} ms, maçtan en çok ${num(1000 * late)} ms geride`); ok('kareyle akan zamana dokunulmaz', even < 1e-9);
}

console.log('\n3. Topla iki yana peş peşe');
const ZIG: Leg[] = [[1, 1, 0], ...Array.from({ length: 8 }, (_, i): Leg => [0.3, 0, i % 2 ? 1 : -1])], ZIGS = [1, 3].flatMap((sub) => [1, 2, 3, 4].map((seed) => ({ name: `tohum ${seed} ${60 * sub} Hz`, f: film(ZIG, seed, true, sub) })));
{
  /** every boot that has gone before its time: was the new one down, and s after that for which he had none on the turf, the longest of them until this one was down again */
  const freed = ZIGS.flatMap(({ f }) => f.slice(1).flatMap((q, i) => [0, 1].flatMap((j) => {
    const p = f[i].boots[j], b = q.boots[j]; if (!p.lock || b.lock || b.early || b.begun >= 1) return []; let air = 0, from = NaN; for (const x of f.slice(i + 1)) { if (x.boots[j].lock) break; if (x.boots[1 - j].lock) from = NaN; else { if (Number.isNaN(from)) from = x.t; air = Math.max(air, x.t - from); } }
    return [{ on: q.boots[1 - j].lock, air }];
  }))), over = freed.filter((x) => x.on).length, air = Math.max(0, most(freed.map((x) => x.air)));
  /** pictures one after the other in which he stands on a boot that is free to go. In the first of them the new one has only just come down, in the second its place may still have come to it */
  const waits = most(ZIGS.flatMap(({ f }) => [0, 1].map((j) => { let n = 0, m = 0; for (const q of f) m = Math.max(m, (n = q.boots[j].waits ? n + 1 : 0)); return m; })));
  ok('boşalabilecek ayak beklemez', freed.length > 0 && waits <= 2, `${ZIGS.length} filmde ${freed.length} kez boşaldı, en çok ${waits} kare bekledi`); ok('yenisi yerdeyken', over >= freed.length * 0.95, `${over}/${freed.length}`); ok('ve bunun için havada kalmaz', air <= 0.2, `en uzun ${air.toFixed(2)} s`);
  // the rule itself: he has just cut hard, both boots are down, the old one is in the second half of its step and the new one, 20 cm beside him, still carries him when it is down again
  const free = ({ cut = 1, down = true, at = 0.6, vx = 1 } = {}): boolean => (Body.prototype as any).frees.call({ cut, x: 0, z: 0, ax: 0, az: 0 }, { lock: true, mode: 'gait' }, { lock: down, mode: 'gait', lx: 0.2, lz: 0 }, at, 2, { vx, vz: 0 });
  ok('sert kesmede yeni ayak taşıyorsa eskisi boşalır', free()); const stays: [string, boolean][] = [['kesmeden', free({ cut: 0.4 })], ['yenisi havadayken', free({ down: false })], ['adımının başında', free({ at: 0.3 })], ['yenisinden uzağa kaçarken', free({ vx: -4 })]], wrong = stays.filter(([, x]) => x).map(([n]) => n); ok('gerekmediğinde ya da dengesi yetmediğinde boşalmaz', !wrong.length, wrong.join(', ') || stays.map(([n]) => n).join(', '));
  const run = ZIG.slice(0, 1).map(([, ...q]): Leg => [2.6, ...q]), calm = film(run, 8, true, 1).slice(60), early = calm.slice(1).filter((q, i) => [0, 1].some((j) => calm[i].boots[j].lock && !q.boots[j].lock && !q.boots[j].early && q.boots[j].begun < 1)); ok('dümdüz koşarken adımına dokunulmaz', !early.length, `${early.length} kez`);
}

console.log('\n4. Nerede (yalnız bilgi)');
for (const ball of [true, false]) for (const seed of [8, 9]) { // cm from the ball of the foot to his weight along the push, more than 0 = he is over it already
  const f = film([[2.6, 1, 0]], seed, ball, 1), hard = f.slice(1).filter((q, i) => f[i].t > 0.3 && hyp(q.ax, q.az) > 11); console.log(`  düz kalkış ${ball ? 'toplu ' : 'topsuz'} tohum ${seed}  ${hard.map((q) => { const l = hyp(q.ax, q.az), b = q.boots.filter((x) => x.lock); return b.length ? num(100 * most(b.map((x) => ((q.com.x - x.ball.x) * q.ax + (q.com.z - x.ball.z) * q.az) / l))) : 'havada'; }).join('  ') || 'sert itiş yok'}`);
}
{
  const all = ZIGS.flatMap(({ name, f }) => f.filter((q) => q.t > 0.5 && q.own).map((q) => ({ name, q }))), tight = all.filter(({ q }) => q.legs < 0.1), on = (n: number) => tight.filter(({ q }) => q.boots.filter((b) => b.lock).length === n), full = on(1).filter(({ q }) => q.boots.some((b) => !b.lock && Math.abs(b.out) > ROOM.MOST - 1e-3)), near = [...tight].sort((a, b) => a.q.legs - b.q.legs).slice(0, 3);
  console.log(`  bacaklar 10 cm'den yakın ${tight.length}/${all.length} kare: iki ayak yerde ${on(2).length}, biri ${on(1).length} (${full.length} tanesinde daha fazla açılamıyor), hiçbiri ${on(0).length}; ${near.map(({ name, q }) => `${num(100 * q.legs)} cm ${name} t ${q.t.toFixed(2)}`).join('; ')}`);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
