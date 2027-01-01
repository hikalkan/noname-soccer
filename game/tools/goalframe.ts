// node --experimental-transform-types tools/goalframe.ts - gol anındaki "net" kamerasına stres: iki kale, sert ve yavaş, iç direk, üst direğin altı, yan ağ, tavan; dikeyden ultra genişe altı pencere, 20, 30, 60 ve 144 kare/sn, falsolu ve süzülen toplar. netcam.ts'nin yanında durur, onun yerine geçmez
// 1. tahmin: kameranın 0,2 sn sonrası için seçtiği nokta, topun o an gerçekten olduğu yer mi
// 2. kadraj: top hep güvenli alanda mı, skor şeridinin altında mı, yenilen kaleci resimde mi
// 3. hareket: dönüş hızı, kareler arası fark, gidip gelme, ağın geri verdiği topla geri dönme, yarıda durup yeniden başlama, açı (zoom) sabit mi
// 4. yalnız bakar: top, oyuncular, olaylar ve iki zar aynı kalır. Aynı tohumla hep aynı sonuç; bir sınır aşılırsa çıkış kodu 1
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import type { Clock } from '../src/game/actors.ts';
import { clamp, DEG, hypot, Rng, wrapPi } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { tell } from '../src/game/goalbeat.ts';
import { Show } from '../src/game/highlight.ts';
import { G as FALL, Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const T0 = Date.now(), DT = 1 / 60, W = globalThis as any, IDLE = newInput(), CAM = new THREE.PerspectiveCamera(); let dice = new Rng(1), rolls = 0, bad = 0; Math.random = () => (rolls++, dice.next());
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? '✓' : '✗ HATA'} ${name}  ${note}`); }, at = (a: number[], k: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] ?? 0;

// ------------------------------------------------------------------ real bones without skin, as in netcam.ts
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new THREE.Vector3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; W.window = W;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors, blow, pass } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };

// ------------------------------------------------------------------ one ball into the goal, watched through every window
const VIEWS: [string, number][] = [['9:16', 9 / 16], ['3:4', 3 / 4], ['4:3', 4 / 3], ['16:9', 16 / 9], ['21:9', 21 / 9], ['32:9', 32 / 9]], END = 1.36 /* the shot is over */, /** the picture of the scorer, as Show has it: that is what the pace of the goal goes by */ HERO = new Show(false, false).leaves, FLASH = 0.1, /** share of the half height that is free under the score */ SCORE = 0.8;
interface Shot { kind: string; end: number; y: number; z: number; v: number; side: number; up: number; curl: number; /** metres it swims to the side; nobody can foresee that, Sim.ghost */ wob: number }
interface Look { shot: string; view: number; fps: number; x: number; y: number; top: number; keeper: number; frames: number; turn: number[]; jerk: number[]; /** to the side and up: the degrees it goes one way before it turns round, slower than 4 a second is standing still, as in netcam.ts */ legs: number[][]; /** on the same two axes: how often it sets off, once it has stood still (less than 1 a second) */ starts: number[]; /** degrees it turns once the ball is out over the line again, -1 = it never is */ after: number; zoom: number }
const LOOKS: Look[] = [], miss: { m: number; shot: string }[] = []; let touched = 0, goals = 0; const ends = [0, 0], off = { post: 0, net: 0, /** back out through the mouth before the shot is over, and how far */ out: 0, far: 0 };
const state = (S: Sim) => JSON.stringify([S.ball.x, S.ball.y, S.ball.z, S.ball.vx, S.ball.vy, S.ball.vz, S.ball.curl, S.ball.lift, S.rng.s, S.events.length, S.phase, S.inGoal, S.score, S.ps.map((p) => [p.x, p.z, p.state, p.t]), rolls]);

/** the same goal once more for every frame rate: match, bodies and clock as in app.ts */
function score(q: Shot, n: number, fps: number): boolean {
  dice = new Rng(300 + n); const S = new Sim({ half: 600, difficulty: 0.76, seed: 700 + n, human: false, style: STYLES[1 + (n % 4)] }, [0.8, 0.8]), R = new Rng(50 + n), t = (n % 2) as 0 | 1; S.dir = t === 0 ? [q.end, -q.end] : [-q.end, q.end]; const g = S.gk(1 - t), by = S.ps[t * 11 + 9], X = q.end * F.HX, b = S.ball;
  for (const p of S.ps) { if (!p.idx) continue; p.x = X - q.end * (3 + R.next() * 14); p.z = (R.next() - 0.5) * 24; p.off = p.idx > 6; p.face = Math.atan2(X - p.x, -p.z); }
  S.setPhase('play'); S.set = null; S.tick = 4; S.now = 3; S.sinceKick = 1; by.off = false; by.x = X - q.end * 9; by.cool = 1; g.x = X - q.end * 1.2; g.z = clamp(-q.z * 0.5, -2, 2); g.face = (-Math.PI / 2) * q.end; Object.assign(g, { state: 'down', clip: 'stumble', t: 0, lock: 1.6 });
  // the way back from the line: there it is q.y high and q.z beside the middle
  const T = 0.09, h = Math.cos(q.up) * q.v, vx = Math.cos(q.side) * h, vz = Math.sin(q.side) * h, vy = Math.sin(q.up) * q.v + FALL * T, low = q.y <= F.BALL; Object.assign(b, { owner: null, last: by, lastTeam: t, target: null, x: q.end * (F.HX - vx * T), y: low ? F.BALL : Math.max(F.BALL, q.y - vy * T + 0.5 * FALL * T * T), z: q.z - vz * T, vx: vx * q.end, vy: low ? 0 : vy, vz, curl: q.curl, lift: 0, wob: q.wob, hot: 0 }); (S as any).wobT = 0.5; (S as any).wobO = q.wob * Math.sin(5.25) /* it has been on its way for half a second */; b.shot = { by, t: 0, on: true, fine: false, dist: 9, pen: false }; S.lastShot = { by, t: S.now };
  const A = new Actors(S, TEAM, TEAM); A.sync(true); let wood = false; for (let i = 0; i < 60; i++) { A.prev(); S.step(DT, IDLE); A.update(DT, 1, CAM, i * DT, 900); if (S.events.some((e) => e.e === 'post')) wood = true; const goal = S.events.some((e) => e.e === 'goal'); S.events.length = 0; if (goal) { film(S, A, q, `${q.kind}, kale ${q.end}, y ${q.y.toFixed(2)} z ${q.z.toFixed(2)}, ${q.v.toFixed(0)} m/s, yana ${q.side.toFixed(2)} yukarı ${q.up.toFixed(2)}`, fps); if (fps === 60) { goals++; ends[q.end > 0 ? 1 : 0]++; if (wood) off.post++; } return true; } if (S.phase !== 'play') return false; }
  return false;
}
function film(S: Sim, A: any, q: Shot, shot: string, fps: number) {
  const luck = dice; dice = new Rng(9); const dt = 1 / fps, foe = S.gk(S.dir[0] === q.end ? 1 : 0).id, told = tell(S, HERO), C: Clock = { acc: 0, ts: 1, due: DT, ...told }, p = new THREE.Vector3(), k = new THREE.Vector3();
  const eyes = VIEWS.map(([, aspect], view) => { const cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 300), D = new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, A); D.goalX = q.end * F.HX; D.gz = S.ball.z; D.beat = told.curve; D.cut('net'); const look: Look = { shot, view, fps, x: 0, y: 0, top: -9, keeper: 0, frames: 0, turn: [], jerk: [], legs: [[], []], starts: [0, 0], after: -1, zoom: 0 }; LOOKS.push(look); return { cam, D, look, dir: new THREE.Vector3(), was: new THREE.Vector3(), left: null as THREE.Vector3 | null, w: -1, yaw: 0, pitch: 0, way: [0, 0], idle: [true, true], fov: 0 }; });
  let steps = 0, out = 0, /** the ball as it is drawn has been over the line */ been = false, there: THREE.Vector3 | null = null, seen: { x: number; y: number; z: number }[] = [];
  for (let n = 0; n * dt < END; n++) {
    let sdt = n ? pass(C, dt) : 0; C.acc += sdt; while (C.acc >= DT) { C.acc -= DT; const was = C.stop; A.prev(); S.step(DT, IDLE); if (S.events.some((e) => e.e === 'net')) off.net++; S.events.length = 0; sdt -= blow(C, was); if (++steps === 12) there = new THREE.Vector3(S.ball.x, S.ball.y, S.ball.z); out = Math.max(out, F.HX - q.end * S.ball.x); } A.update(sdt, C.acc * 60, CAM, n * dt, 900); const deep = q.end * A.ball.x - F.HX; if (deep > 0) been = true;
    for (const e of eyes) {
      const { cam, D, look } = e, was = state(S); D.update(dt, S, n * dt, C.ts); if (state(S) !== was) touched++; p.copy(A.ball).project(cam); if (!Number.isFinite(p.x + p.y)) throw Error('kamera sayı değil: ' + shot); if (!n) seen.push({ ...(D as any).net.N });
      cam.getWorldDirection(e.dir); if (been && deep < 0) { e.left ??= e.dir.clone(); look.after = Math.max(look.after, Math.acos(clamp(e.dir.dot(e.left), -1, 1)) / DEG); } const yaw = Math.atan2(e.dir.x, e.dir.z), pitch = Math.asin(e.dir.y); if (n) { look.zoom = Math.max(look.zoom, Math.abs(cam.fov - e.fov)); const w = Math.acos(clamp(e.dir.dot(e.was), -1, 1)) / DEG / dt; look.turn.push(w); if (e.w >= 0) look.jerk.push(Math.abs(w - e.w)); e.w = w; [wrapPi(yaw - e.yaw), pitch - e.pitch].forEach((d, i) => { d /= DEG * dt; if (Math.abs(d) < 1) e.idle[i] = true; if (Math.abs(d) > 4) { if (e.idle[i]) look.starts[i]++; e.idle[i] = false; if (e.way[i] * d <= 0) look.legs[i].push(0); look.legs[i][look.legs[i].length - 1] += Math.abs(d) * dt; e.way[i] = d; } }); } e.yaw = yaw; e.pitch = pitch; e.fov = cam.fov; e.was.copy(e.dir);
      if (n * dt < FLASH) continue; const r = (F.BALL * cam.projectionMatrix.elements[5]) / A.ball.distanceTo(cam.position), X = Math.abs(p.x) + r / cam.aspect, Y = Math.abs(p.y) + r, gone = p.z > 1 ? 9 : 0; look.x = Math.max(look.x, X, gone); look.y = Math.max(look.y, Y, gone); look.top = Math.max(look.top, p.y + r); look.frames++; const a = A.a[foe]; A.joint(a, a.view.rig.idx.hips, k); k.project(cam); if (k.z < 1 && Math.abs(k.x) < 0.97 && Math.abs(k.y) < 0.97) look.keeper++;
    }
  }
  if (there && !q.wob) for (const N of seen) { const x = Math.max(q.end * there.x - F.HX, 0.8); miss.push({ m: hypot(N.x - x, N.y - there.y, N.z - there.z), shot }); } if (fps === 60 && out) { off.out++; off.far = Math.max(off.far, out); } dice = luck;
}

// ------------------------------------------------------------------ every kind of goal, on both sides of both goals
const KINDS: [string, (R: Rng) => Omit<Shot, 'kind' | 'end' | 'curl' | 'wob'>][] = [
  ['yerden yavaş', (R) => ({ y: F.BALL, z: R.range(-3.6, 3.6), v: R.range(4, 9), side: R.range(-0.5, 0.5), up: 0 })], ['sert', (R) => ({ y: R.range(0.3, 2.3), z: R.range(-3.6, 3.6), v: R.range(24, 42), side: R.range(-0.5, 0.5), up: R.range(-0.1, 0.1) })],
  ['iç direk', (R) => ({ y: R.range(0.2, 2.2), z: 3.835 + R.range(-0.02, 0.03), v: R.range(12, 36), side: R.range(-0.3, 0.8), up: 0 })], ['üst direğin altı', (R) => ({ y: 2.45 + R.range(-0.02, 0.03), z: R.range(-3.3, 3.3), v: R.range(14, 36), side: R.range(-0.4, 0.4), up: R.range(0, 0.25) })],
  ['yan ağ', (R) => ({ y: R.range(0.2, 1.8), z: R.range(2.2, 3.5), v: R.range(14, 34), side: R.range(0.6, 1.1), up: 0 })], ['tavan', (R) => ({ y: R.range(1.6, 2.3), z: R.range(-3, 3), v: R.range(14, 32), side: R.range(-0.4, 0.4), up: R.range(0.25, 0.6) })],
  ['çapraz', (R) => ({ y: R.range(0.2, 2), z: -R.range(2.4, 3.6), v: R.range(18, 38), side: R.range(0.7, 1.15), up: R.range(-0.1, 0.1) })], ['aşırtma', (R) => ({ y: R.range(1.2, 2.3), z: R.range(-3.3, 3.3), v: R.range(7, 12), side: R.range(-0.4, 0.4), up: R.range(-0.9, -0.4) })],
  // straight and hard: nearly all of them come out of the net again before the shot is over
  ['geri çıkan', (R) => ({ y: R.range(F.BALL, 2.2), z: R.range(-3.2, 3.2), v: R.range(28, 40), side: R.range(-0.25, 0.25), up: R.range(-0.08, 0.1) })],
];
const R = new Rng(2026), EACH = 32; let thrown = 0;
for (const [kind, make] of KINDS) for (let i = 0; i < EACH; i++) { const q = make(R), m = i & 1 ? -1 : 1, shot: Shot = { ...q, z: q.z * m, side: q.side * m, kind, end: i & 2 ? 1 : -1, curl: i % 5 ? 0 : R.range(-8, 8), wob: i % 8 < 6 ? 0 : i % 8 === 6 ? 0.34 : -0.34 /* as much as sim.ts gives */ }, n = thrown++; if (score(shot, n, 60) && i % 4 < 2) for (const fps of [20, 30, 144]) score(shot, n, fps); }

console.log(`\n${thrown} toptan ${goals} gol (sol kale ${ends[0]}, sağ kale ${ends[1]}), ${off.post} tanesi direkten, ağ sesi ${off.net}, ağızdan geri çıkan ${off.out} (en çok ${off.far.toFixed(2)} m); ${LOOKS.length} çekim`); ok('yeterince örnek, iki kalede de', goals > thrown * 0.7 && Math.min(...ends) > thrown * 0.3 && off.post > 15 && off.out > 50);
console.log('\n1. TAHMİN'); { const L = [...miss].sort((a, b) => b.m - a.m); ok('0,2 sn sonrası topun gerçekten olduğu yer', L[0].m < 0.01, `en çok ${(100 * L[0].m).toFixed(1)} cm, ortanca ${(100 * at(L.map((l) => l.m), 0.5)).toFixed(1)} cm, 10 cm'den fazla şaşan %${((100 * L.filter((l) => l.m > 0.1).length) / L.length).toFixed(1)}  (${L[0].shot})`); }
console.log('\n2. KADRAJ (topun dış kenarı, resmin yarısının yüzdesi)');
VIEWS.forEach(([name], v) => { const L = LOOKS.filter((l) => l.view === v), w = [...L].sort((a, b) => Math.max(b.x, b.y) - Math.max(a.x, a.y))[0], most = Math.max(w.x, w.y), top = Math.max(...L.map((l) => l.top)); ok(name.padEnd(5), most < 0.92 && top < SCORE, `yatay ${(100 * Math.max(...L.map((l) => l.x))).toFixed(0)}, dikey ${(100 * Math.max(...L.map((l) => l.y))).toFixed(0)}, yukarı ${(100 * top).toFixed(0)}, dışarı çıkan çekim ${L.filter((l) => Math.max(l.x, l.y) > 1).length}, kaleci %${((100 * L.reduce((a, l) => a + l.keeper, 0)) / L.reduce((a, l) => a + l.frames, 0)).toFixed(0)}  (${w.fps} kare/sn, ${w.shot})`); });
console.log('\n3. HAREKET'); { const fast = [...LOOKS].sort((a, b) => Math.max(...b.turn) - Math.max(...a.turn))[0], J = LOOKS.filter((l) => l.fps === 60).flatMap((l) => l.jerk), back = LOOKS.filter((l) => l.legs.some((g) => g.length > 2)), home = (l: Look) => Math.max(...l.legs.map((g) => g[1] ?? 0)), far = [...LOOKS].sort((a, b) => home(b) - home(a))[0]; ok('gözün izleyebileceği hızda döner', Math.max(...fast.turn) < 75, `en çok ${Math.max(...fast.turn).toFixed(0)} derece/sn (${VIEWS[fast.view][0]}, ${fast.shot})`); ok('sarsmaz', at(J, 0.999) < 12, `kareler arası fark binde 999 ${at(J, 0.999).toFixed(1)}, en çok ${at(J, 1).toFixed(1)} derece/sn`); ok('gidip gelmez', back.length === 0, `aynı eksende iki kez yön değiştiren ${back.length} / ${LOOKS.length}; topla birlikte bir kez geri dönen ${LOOKS.filter((l) => home(l) > 0).length}, en çok ${home(far).toFixed(1)} derece (${VIEWS[far.view][0]}, ${far.shot})`);
  // The net gives the ball back now. While it still kept every one of them 866 of 3768 shots turned back once, by 10.6 degrees at most: it must be fewer and less than that although the ball itself turns round more often
  const once = LOOKS.filter((l) => home(l) > 0).length, stops = [...LOOKS].sort((a, b) => Math.max(...b.starts) - Math.max(...a.starts))[0], again = LOOKS.filter((l) => Math.max(...l.starts) > 1).length, left = LOOKS.filter((l) => l.after >= 0), chase = [...left].sort((a, b) => b.after - a.after)[0], still = LOOKS.filter((l) => Math.max(...l.starts) === 0).length;
  ok('ağdan dönen topla birlikte geri dönmez', once < LOOKS.length * 0.05 && home(far) < 10.6, `${once} / ${LOOKS.length}; hiç dönmeden izleyen ${still}`); ok('yarıda durup yeniden başlamaz', again <= LOOKS.length * 0.02, `${again} / ${LOOKS.length}, en çok ${Math.max(...stops.starts)} kez yola çıkar (${VIEWS[stops.view][0]}, ${stops.shot})`);
  ok('çizgiden geri çıkan topun peşinden dönmez', left.length > 200 && left.every((l) => l.after < 8) /* as in goalbeat.ts */, chase ? `${left.length} çekim, en çok ${chase.after.toFixed(1)} derece (${VIEWS[chase.view][0]}, ${chase.fps} kare/sn, ${chase.shot})` : ''); ok('açı bütün çekim boyunca aynı', LOOKS.every((l) => l.zoom < 1e-6)); }
console.log('\n4. YALNIZ BAKAR'); ok('top, oyuncular, olaylar ve zarlar aynı', touched === 0, `${touched}`);
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
