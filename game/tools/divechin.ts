// node tools/divechin.ts [flights per kind and side] - where a keeper looks who flies after a ball and does not get it, from the leap until he lies: head and neck only, measured on the real skeleton
// 1. the geometry: the pictures of the live match (art/cache/qa/a-6.json) and every place a ball can be in, seen from a chest that lies on its side
// 2. real goals, low, middle and high, to both sides. ESKİ = the same shots with the old way of looking after a ball: the control has to fail
// 3. nothing but his head has changed: neither the match, nor his trunk and legs, nor any save, nor another clip
// Every limit is written here on purpose. The exit code is 1 when one of them is broken. Arms and legs of the same flights: vainflight.ts
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Save } from '../src/game/types.ts';
import { CLIPS } from '../src/player/clips.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const EACH = +(process.argv[2] ?? 10), W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); };
const pick = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), cm = (x: number) => (x * 100).toFixed(1) + ' cm', deg = (x: number) => x.toFixed(0) + '°', two = (x: number) => x.toFixed(2);

// ------------------------------------------------------------------ the real Actors with real bones, as in tools/vainflight.ts; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), { Body, lookBack, newCue } = await import('../src/player/body.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

type P = [number, number, number]; type Kind = 'low' | 'mid' | 'top';
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: P) => hyp(...a), angle = (a: P, b: P) => Math.acos(clamp(dot(a, b) / (len(a) * len(b) || 1), -1, 1)) * DEG;
const KINDS: Kind[] = ['low', 'mid', 'top'], VAIN = /^gk_(low|mid|top)n(_M)?$/;
/** seconds into the clip at which he is down, and at which he begins to get up again */
const LAND: Record<Kind, number> = { low: 0.45, mid: 0.81, top: 0.95 }, UP: Record<Kind, number> = { low: 0.62, mid: 0.96, top: 1.10 };
/** How high his face may point at any time, 1 = straight into the sky. In the live match it was 0.97. SKY in body.ts is 0.84: the lower it is the further his face is off the ball behind him, see miss.ts, +0.3 s */
const SKY = 0.845;
/** how far a neck goes comfortably from the middle of the chest, radians: to either side, up, down. Degrees by which a head that points to `v`, seen from the chest, is beyond that. It gives a little more, ENDS degrees */
const ENDS = 9;
const SIDE = 1.25, HIGH = 1, LOW = 0.65, beyond = ([x, y, z]: P) => { const r = hyp(x, y) || 1e-9; return (Math.atan2(r, z) - 1 / hyp(x / r / SIDE, y / r / (y > 0 ? HIGH : LOW))) * DEG; };

// ------------------------------------------------------------------ 1. the geometry
/** Three pictures of the goal in the live match, he falls to his left: how high his head was, m; how high his face pointed; where the ball was; and his chest: to his left, up his spine, ahead */
const LIVE: { high: number; face: number; ball: P; x: P; y: P; z: P }[] = [
  { high: 1.11, face: 0.54, ball: [-0.81, 0.08, -0.58], x: [0.21, -0.98, -0.08], y: [0, 0.08, -1], z: [0.98, 0.2, 0.02] },
  { high: 0.88, face: 0.97, ball: [-0.99, 0.06, -0.15], x: [0.25, -0.95, -0.19], y: [0.23, 0.24, -0.94], z: [0.94, 0.18, 0.28] },
  { high: 0.48, face: 0.94, ball: [-1, 0.05, 0.06], x: [0.15, -0.98, -0.1], y: [0.28, 0.13, -0.95], z: [0.95, 0.11, 0.3] },
];
{
  console.log('1. Geometri'); const into = (q: (typeof LIVE)[number], v: P) => new V3(dot(v, q.x), dot(v, q.y), dot(v, q.z)).normalize();
  /** what `follow` made of it before: turned to the side and up as two angles, and over the shoulder that is up once the ball is behind him */
  const before = (d: THREE.Vector3, sky: THREE.Vector3) => { const r = Math.atan2(d.x, d.z), a = clamp(Math.abs(r) < 1.9 ? r : Math.sign(sky.x) * 9, -1.25, 1.25), e = clamp(Math.atan2(d.y, hyp(d.x, d.z)), -0.7, 0.7); return new V3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); };
  /** and what it makes of it now, `u` seconds after the ball was by him. In all three pictures his right shoulder is up */
  const now = (d: THREE.Vector3, sky: THREE.Vector3, u: number) => lookBack(d.clone(), sky, -1, u);

  ok('klip süreleri: yere iniş ve kalkış hâlâ aynı anda', KINDS.every((k) => { const c = CLIPS[`gk_${k}n`]; return Math.abs(c.dur - 0.74 - UP[k]) < 1e-6 && c.t.some((t) => Math.abs(t - LAND[k]) < 1e-6); }));
  const old = LIVE.map((q) => { const s = into(q, [0, 1, 0]); return before(into(q, q.ball), s).dot(s); }); ok('eski hedef canlı maçtaki hatayı veriyor: yüz göğe', Math.min(...old) > 0.6, `${old.map(two).join(', ')} (canlı ${LIVE.map((q) => two(q.face)).join(', ')})`);
  const faces: number[] = [], nearer: number[] = [], left: number[] = [], Z = new V3(0, 0, 1); for (const q of LIVE) for (let u = 0; u <= 0.6; u += 0.02) {
    const s = into(q, [0, 1, 0]), d = into(q, q.ball), o = now(d, s, u), off = o.angleTo(d) * DEG; faces.push(o.dot(s)); left.push(off); nearer.push(Z.angleTo(d) * DEG - off);
  }
  ok('aynı karelerde yeni hedef: ne göğe ne çime, bütün düşüş boyunca', Math.max(...faces) < SKY && Math.min(...faces) > -0.31, `${two(Math.min(...faces))} .. ${two(Math.max(...faces))}`);
  ok('topun ardından dönüyor: göğsünün baktığı yerden ne kadar yakın, en azı', Math.min(...nearer) > 45 && Math.max(...left) < 112, `${deg(Math.min(...nearer))}, topa en uzağı ${deg(Math.max(...left))}`);

  // every place a ball can be in: what it does there, and whether his head leaps while the ball goes one degree further
  let leap = 0, leapOld = 0, past = -99, wrong = 0, above = -9, lower = -9; const lost: number[] = [], g = 1 / DEG, a = new V3(), b = new V3(); for (const q of LIVE) { const s = into(q, [0, 1, 0]); for (let i = 2; i < 180; i += 4) for (let j = 0; j < 360; j += 6) {
    const d = new V3(Math.sin(i * g) * Math.cos(j * g), Math.sin(i * g) * Math.sin(j * g), Math.cos(i * g)); a.set(Math.cos(i * g) * Math.cos(j * g), Math.cos(i * g) * Math.sin(j * g), -Math.sin(i * g)); b.crossVectors(d, a); const near = [a, b].map((v) => d.clone().multiplyScalar(Math.cos(g)).addScaledVector(v, Math.sin(g)));
    { const o = before(d, s); for (const n of near) leapOld = Math.max(leapOld, before(n, s).angleTo(o) * DEG); }
    for (const u of [-0.1, 0, 0.12, 0.4]) { const o = now(d, s, u); if (!(Math.abs(o.length() - 1) < 1e-6)) wrong++; past = Math.max(past, beyond([o.x, o.y, o.z])); above = Math.max(above, o.dot(s)); if (i > 110) lower = Math.max(lower, o.x); if (i > 138 && u > 0.1) lost.push((o.angleTo(d) - before(d, s).angleTo(d)) * DEG); for (const n of near) leap = Math.max(leap, now(n, s, u).angleTo(o) * DEG); }
  } }
  ok('top nerede olursa olsun boynunun sonunu geçmiyor', !wrong && past < ENDS, `en çok ${deg(past)} ötesi`); ok('hiçbir yerde sınırından yukarı bakmıyor', above < SKY, two(above)); ok('top arkasındayken hep aynı, yukarıdaki omzun üstünden', lower < -0.3, two(lower));
  ok('top arkasındayken eskisi kadar ona dönük, ortanca fark', pick(lost) < 9, deg(pick(lost))); ok('top 1° ilerleyince hedef sıçramıyor, eskisi omuz değiştiriyordu', leapOld > 60 && leap < 25, `${deg(leapOld)} -> ${leap.toFixed(1)}°`);
}

// ------------------------------------------------------------------ 2. real goals
interface Case { n: number; dist: number; z0: number; y: number; z: number; v: number; hot: boolean; off: number; tall: number }
/** one picture. `u` = seconds of the clip after the ball is by him, `eyes` = where his face points on the pitch, `seen` = the same seen from his chest, `front` = where that looks, `still` = hips, back, chest and legs, `all` = every bone */
interface Shot { step: number; u: number; clip: string; eyes: P; seen: P; front: P; nose: P; ball: P; hands: P[]; still: number[]; all: number[] }
interface Film { c: Case; kind: Kind | null; M: boolean; vain: boolean; save: Save | null; shots: Shot[]; path: string; end: string }
const STILL = ['hips', 'spine', 'chest', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR'];
/** his head follows the ball as it did before: `follow` in body.ts does not know which clip it is */
const asBefore = (a: any) => { const go = a.follow; a.follow = (...q: any[]) => { const { clip } = a; a.clip = ''; go.apply(a, q); a.clip = clip; }; };
/** `pics` = pictures for every step, 0 = nobody looks on */
function film(c: Case, pics = 1, old = false): Film {
  R = new Rng(500 + c.n); const D = new Rng(900 + c.n), t = (c.n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.76, seed: 4000 + c.n, human: false }, [0.8, 0.8]), g = s.gk(t), by = s.mates(1 - t)[9], d = s.dir[t], b = s.ball, I = newInput(), v = new V3(), q = new THREE.Quaternion();
  for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1; s.wet = (c.n >> 1) & 1; const L = hyp(c.dist, c.z0), o = Math.min(3.4, 0.9 + L * 0.1), A: any = pics ? new Actors(s, TEAM, TEAM) : null, a = A?.a[g.id];
  Object.assign(g, { x: d * ((c.dist / L) * o - F.HX), z: (c.z0 / L) * o + c.off, face: Math.atan2(d * (c.dist - (c.dist / L) * o), c.z0 * (1 - o / L)), react: D.range(0.1, 0.19), vz: 0 }); Object.assign(by, { x: d * (c.dist + 0.5 - F.HX), z: c.z0, cool: 2 }); s.putBall(d * (c.dist - F.HX), c.z0); b.last = by; b.lastTeam = by.team;
  if (a) { if (old) asBefore(a); a.view.root.scale.multiplyScalar(c.tall); A.sync(true); for (let i = 0; i < 45; i++) { s.now -= DT; A.prev(); A.update(DT, 1, CAM, i * DT, 900); s.now += DT; } }
  (s as any).launch(-d * F.HX, c.y, c.z, hyp(c.dist, c.z - c.z0) / c.v); s.sinceKick = 0; b.shot = { by, t: 0, on: false, fine: false, dist: c.dist, pen: false }; s.lastShot = { by, t: s.now }; if (c.hot) b.hot = 1;
  const f: Film = { c, kind: null, M: false, vain: false, save: null, shots: [], path: '', end: '' }; let over = 170; for (let i = 0; i < over; i++) {
    A?.prev(); s.step(DT, I); for (const e of s.events) if (e.e === 'goal' || e.e === 'save' || e.e === 'post') f.end ||= e.e; s.events.length = 0; if (g.save && !f.save) { const k = g.save; f.save = k; f.vain = k.out === 'miss'; f.M = g.clip.endsWith('_M'); if (k.kind === 'low' || k.kind === 'mid' || k.kind === 'top') f.kind = k.kind; over = Math.min(over, i + Math.ceil((k.land + 0.5) * 60)); } f.path += [b.x, b.y, b.z, g.x, g.z, g.face, g.state, s.rng.s].join() + ';'; if (!A) continue;
    for (let j = 1; j <= pics; j++) {
      A.update(DT / pics, j / pics, CAM, (i - 1 + j / pics) * DT, 900); const G: Rig = a.view.rig, r = a.view.root, co = Math.cos(r.rotation.y), si = Math.sin(r.rotation.y), at = (n: string, x = 0, y = 0, z = 0): P => { A.joint(a, G.idx[n], v, x, y, z); return [v.x, v.y, v.z]; }, way = (n: string, x: number, y: number, z: number): P => { v.set(x, y, z).applyQuaternion(q.copy(G.wq[G.idx[n]])); return [v.x * co + v.z * si, v.y, v.z * co - v.x * si]; };
      const clip = a.clip as string, eyes = way('head', 0, 0, 1), bones = (names: string[]) => names.flatMap((n) => [...G.wq[G.idx[n]].toArray(), ...G.wp[G.idx[n]].toArray()]) as number[]; f.shots.push({ step: i, u: VAIN.test(clip) ? a.ct - CLIPS[clip].hit : NaN, clip, eyes, seen: [dot(eyes, way('chest', 1, 0, 0)), dot(eyes, way('chest', 0, 1, 0)), dot(eyes, way('chest', 0, 0, 1))], front: way('chest', 0, 0, 1), nose: at('head', 0, 0.074, 0.108), ball: [A.ball.x, A.ball.y, A.ball.z], hands: [at('handL'), at('handR')], still: bones(STILL), all: bones(Object.keys(G.idx)) });
    }
  }
  return f;
}
const cases: Case[] = [], blank: Film[] = [], hurried: Case[] = [], reached: Case[] = [], count: Record<string, number> = {}; {
  const D = new Rng(47); for (let n = 10; n < 9000 && (cases.length < EACH * 6 || reached.length < 30); n++) {
    const c: Case = { n, dist: D.range(6, 22), z0: D.range(-12, 12), y: D.next() < 0.34 ? D.range(0.13, 0.6) : D.range(0.6, 2.4), z: D.range(-3.5, 3.5), v: D.range(18, 33), hot: D.next() < 0.2, off: D.range(-0.5, 0.5), tall: D.range(0.92, 1.08) }, f = film(c, 0); if (!f.kind) continue;
    if (!f.vain) { if (reached.length < 30) reached.push(c); continue; } if (f.end !== 'goal') continue; if (f.save!.hit < 0.25) { if (hurried.length < 16) hurried.push(c); continue; } /* he has hardly time to get off the ground */
    const k = `${f.kind} ${f.M ? 'sağ' : 'sol'}`; if ((count[k] ?? 0) >= EACH) continue; count[k] = (count[k] ?? 0) + 1; cases.push(c); blank.push(f);
  }
}
const now = cases.map((c) => film(c)), was = cases.map((c) => film(c, 1, true)), quick = hurried.map((c) => film(c));
console.log(`\n2. ${cases.length} gol: ${Object.entries(count).map(([k, n]) => `${k} ${n}`).join(', ')}; ${quick.length} tanesi de çok yakından`);
ok('alçak, orta ve yüksek, iki yana, yeterince', KINDS.every((k) => ['sol', 'sağ'].every((m) => (count[`${k} ${m}`] ?? 0) >= Math.min(6, EACH))), `her birinden en çok ${EACH}`);

const many = (a: Film[], g: (f: Film) => number, u = 0.5) => pick(a.map(g), u), worst = (a: Film[], g: (f: Film) => number) => { const f = a.reduce((m, q) => (g(q) > g(m) ? q : m)); return `n=${f.c.n} ${f.kind} ${f.M ? 'sağ' : 'sol'}`; };
/** the picture `u` seconds of the clip after the ball is by him, all of them between two such moments, and the clip time from there until he is down, and until he gets up */
const at = (f: Film, u: number) => f.shots.reduce((m, q) => (Math.abs(q.u - u) < Math.abs(m.u - u) || Number.isNaN(m.u) ? q : m), f.shots[0]), during = (f: Film, a: number, b: number) => f.shots.filter((q) => q.u >= a && q.u <= b), hit = (f: Film) => CLIPS[`gk_${f.kind}n`].hit, down = (f: Film) => LAND[f.kind!] - hit(f), lies = (f: Film) => UP[f.kind!] - hit(f);
/** how high his face points at most, 1 = straight into the sky, and how low; how far his chin is up, seen from his chest, degrees; how far his face is off the ball */
const sky = (f: Film, a: number, b: number) => Math.max(...during(f, a, b).map((q) => q.eyes[1])), turf = (f: Film) => Math.max(...during(f, down(f), lies(f)).map((q) => -q.eyes[1])), chin = (q: Shot) => Math.asin(clamp(q.seen[1], -1, 1)) * DEG, gaze = (f: Film, u: number) => { const q = at(f, u); return angle(q.eyes, sub(q.ball, q.nose)); };
/** 0.42 s after the ball was by him is 0.3 s after the goal, the moment tools/miss.ts looks at; or the last one before he gets up. And how much nearer to the ball his face is then than if he only looked where his chest does, degrees */
const last = (f: Film) => Math.min(0.42, lies(f)), turns = (f: Film) => { const q = at(f, last(f)); return angle(q.front, sub(q.ball, q.nose)) - angle(q.eyes, sub(q.ball, q.nose)); };
const flight = (f: Film) => sky(f, -0.05, lies(f)), lying = (f: Film) => at(f, lies(f)).eyes[1];
ok('eski hâlinde ölçü hatayı görüyor: yüz göğe', many(was, flight) > 0.6, two(many(was, flight)));
for (const k of KINDS) {
  const A = now.filter((f) => f.kind === k), B = was.filter((f) => f.kind === k); console.log(`\n  ${{ low: 'ALÇAK', mid: 'ORTA', top: 'YÜKSEK' }[k]}`); if (!A.length) { ok('uçuş var', false); continue; }
  { const T = [-0.1, 0, 0.1, 0.2, 0.3, 0.45, 0.6].filter((u) => u <= lies(A[0]) + 0.05), row = (a: Film[], g: (q: Shot) => number, s: (x: number) => string) => T.map((u) => s(many(a, (f) => g(at(f, u)))).padStart(6)).join(''); console.log(`       toptan sonra, s    ${T.map((u) => u.toFixed(2).padStart(6)).join('')}\n       yüzün Y'si, eski   ${row(B, (q) => q.eyes[1], two)}\n       yüzün Y'si, yeni   ${row(A, (q) => q.eyes[1], two)}\n       çene göğse, yeni   ${row(A, chin, deg)}\n       baş topa, eski     ${row(B, (q) => angle(q.eyes, sub(q.ball, q.nose)), deg)}\n       baş topa, yeni     ${row(A, (q) => angle(q.eyes, sub(q.ball, q.nose)), deg)}\n       göğüs topa         ${row(A, (q) => angle(q.front, sub(q.ball, q.nose)), deg)}`); }
  ok('önce topu kovalıyor: top gelirken eskisi kadar, ortanca', many(A, (f) => gaze(f, -0.04)) < 60 && many(A, (f) => gaze(f, -0.04)) < many(B, (f) => gaze(f, -0.04)) + 3, `${deg(many(B, (f) => gaze(f, -0.04)))} -> ${deg(many(A, (f) => gaze(f, -0.04)))}`);
  ok('top geçince de ardından dönüyor: göğsünden ne kadar öteye, ortanca', many(A, turns) > (k === 'low' ? 25 : 45), deg(many(A, turns)));
  { const g = (f: Film) => gaze(f, last(f)); ok('ve onu eskisi kadar görüyor, golden 0.3 s sonra, ortanca', many(A, g) < many(B, g) + (k === 'low' ? 20 /* he is down in a tenth of a second, his head is still on its way */ : 10), `${deg(many(B, g))} -> ${deg(many(A, g))}`); }
  ok('ama göğe değil, ortanca / en kötü', many(A, flight) < many(B, flight) + 0.01 && many(A, flight, 1) < SKY,`${two(many(B, flight))} -> ${two(many(A, flight))} / ${two(many(A, flight, 1))}, ${worst(A, flight)}`);
  if (k !== 'low') ok('yerde yatarken de eskisinden aşağıda, ortanca', many(A, lying) < many(B, lying) - 0.02, `${two(many(B, lying))} -> ${two(many(A, lying))}`);
  ok('yüzünü çime sokmuyor: en aşağı bakış, burnun yüksekliği', many(A, turf, 1) < 0.5 && many(A, (f) => Math.min(...during(f, down(f), lies(f)).map((q) => q.nose[1])), 0) > 0.03, `${two(-many(A, turf, 1))}, ${cm(many(A, (f) => Math.min(...during(f, down(f), lies(f)).map((q) => q.nose[1])), 0))}`);
  ok('çenesi boynunun izin verdiği yerde, göğsüne göre, en aşağı / en yukarı', many(A, (f) => Math.min(...during(f, 0.1, lies(f)).map(chin)), 0) > -45 && many(A, (f) => Math.max(...during(f, 0.1, lies(f)).map(chin)), 1) < 60, `${deg(many(A, (f) => Math.min(...during(f, 0.1, lies(f)).map(chin)), 0))} / ${deg(many(A, (f) => Math.max(...during(f, 0.1, lies(f)).map(chin)), 1))}`);
}
console.log('\n  Boyun ve hareket');
{ const neck = (f: Film) => Math.max(...during(f, -0.1, lies(f)).map((q) => beyond(q.seen))); ok('boynunun sonunu geçmiyor, en kötü', many(now, neck, 1) < ENDS, `${many(was, neck, 1).toFixed(0)}° -> ${many(now, neck, 1).toFixed(0)}°, ${worst(now, neck)}`); }
{ // the shoulder that is up is his right one when he falls to his left: once his head is over it, it stays there until he gets up
  const over = (q: Shot, f: Film) => (f.M ? 1 : -1) * q.seen[0], home = (f: Film) => { let m = -1, back = 0; for (const q of during(f, -0.05, lies(f))) { m = Math.max(m, over(q, f)); if (m > Math.sin(20 / DEG)) back = Math.max(back, -over(q, f)); } return back; }, late = (f: Film) => Math.max(...during(f, 0.15, lies(f)).map((q) => -over(q, f)));
  ok('hep yukarıdaki omuz: oraya bir kez dönüyor, geri dönen yok', many(now, home, 1) < 0.05 && many(now, late, 1) < 0.05, `geri ${two(many(now, home, 1))}, 0.15 s sonra ${two(many(now, late, 1))}, ${worst(now, late)}`);
}
{ const swing = (f: Film) => { const x = during(f, 0.05 /* until then his eyes are still on it, on its way past him */, lies(f)).map((q) => q.seen[0]); return Math.min(Math.max(...x), -Math.min(...x)); }; ok('bir omuzdan ötekine savrulmuyor: iki yana da 20° dönen yok', many(now, swing, 1) < Math.sin(20 / DEG), `${two(many(was, swing, 1))} -> ${two(many(now, swing, 1))}`); }
{ // seen from his chest, picture by picture: how fast his head turns, and by how much that changes from one picture to the next
  const runs = (f: Film) => f.shots.map((q, i) => [f.shots[i - 2], f.shots[i - 1], q]).filter(([a, b, c]) => a?.u >= -0.1 && b.u > a.u && c.u <= lies(f) + 0.2), fast = (f: Film) => Math.max(0, ...runs(f).map(([, b, c]) => angle(b.seen, c.seen) / DT)), jolt = (f: Film) => Math.max(0, ...runs(f).map(([a, b, c]) => len(sub(sub(c.seen, b.seen), sub(b.seen, a.seen))) * DEG));
  ok('bir başın dönebileceğinden hızlı değil, en kötü', many(now, fast, 1) < 640, `${deg(many(was, fast, 1))}/s -> ${deg(many(now, fast, 1))}/s, ${worst(now, fast)}`); ok('hızı bir kareden ötekine sıçramıyor, ortanca / en kötü', many(now, jolt) < 3.5 && many(now, jolt, 1) < 6, `${many(was, jolt).toFixed(1)}° / ${many(was, jolt, 1).toFixed(1)}° -> ${many(now, jolt).toFixed(1)}° / ${many(now, jolt, 1).toFixed(1)}°, ${worst(now, jolt)}`);
  const three = (f: Film) => Math.max(0, ...f.shots.map((q, i) => (f.shots[i - 3]?.u >= -0.1 && q.u <= lies(f) ? angle(f.shots[i - 3].seen, q.seen) : 0))); ok('üç karede savrulmuyor, en kötü', many(now, three, 1) < 30, `${deg(many(was, three, 1))} -> ${deg(many(now, three, 1))}, ${worst(now, three)}`);
  const calm = (f: Film) => { const a = during(f, Math.max(0.3, down(f) + 0.03), lies(f) + 0.05); return Math.max(0, ...a.slice(1).map((q, i) => angle(a[i].seen, q.seen) / DT)); }; ok('yere indikten sonra boynu sakin, ortanca / en kötü', many(now, calm) < 200 && many(now, calm, 1) < 420, `${deg(many(was, calm))}/s / ${deg(many(was, calm, 1))}/s -> ${deg(many(now, calm))}/s / ${deg(many(now, calm, 1))}/s, ${worst(now, calm)}`);
}
ok('çok yakından gelen golde de göğe dönmüyor, en kötü', quick.length > 3 && many(quick, (f) => sky(f, 0.15, lies(f)), 1) < SKY,`${two(many(quick, (f) => sky(f, 0.15, lies(f)), 1))}, ${quick.length} gol`);
{ // the same shot from the other side of the pitch, seen in the moment he is down
  const gaps: number[] = []; for (const [i, c] of cases.entries()) { const a = now[i], b = film({ ...c, z0: -c.z0, z: -c.z, off: -c.off }); if (b.kind !== a.kind || !b.vain || b.M === a.M || Math.abs(b.save!.hit - a.save!.hit) > 1e-3) continue; const [x, y, z] = at(b, down(b)).eyes; gaps.push(angle(at(a, down(a)).eyes, [x, y, -z])); }
  ok('sola ve sağa aynı bakış, ortanca', gaps.length > cases.length * 0.3 && pick(gaps) < 8, `${deg(pick(gaps))}, ${gaps.length} çift`);
}
{ const far = cases.map((c, i) => ({ c, i })).filter(({ i }) => i % 3 === 0).map(({ c, i }) => { const p = at(now[i], down(now[i])), q = film(c, 3).shots.filter((x) => x.step === p.step).at(-1)!; return angle(p.eyes, q.eyes); }); ok('ağır çekimde aynı bakış, ortanca / %90', pick(far) < 4 && pick(far, 0.9) < 10, `${deg(pick(far))} / ${deg(pick(far, 0.9))}`); }

// ------------------------------------------------------------------ 3. everything else
console.log('\n3. Başından başka hiçbir şey değişmedi');
ok('top, kaleci ve rastgele sayılar çizimle ve çizimsiz aynı', now.every((f, i) => f.path === blank[i].path) && was.every((f, i) => f.path === blank[i].path), `${now.length} gol`);
{ const off = (f: Film, i: number) => Math.max(...f.shots.flatMap((q, j) => q.still.map((x, k) => Math.abs(x - was[i].shots[j].still[k])))), most = Math.max(...now.map(off)); ok('gövde ve bacaklar bütün uçuşta aynı', most < 1e-6, most.toExponential(1)); }
{ const off = now.map((f, i) => Math.max(...f.shots.filter((q) => !(q.u > lies(f))).map((q) => Math.max(...q.hands.map((h, s) => len(sub(h, was[i].shots[f.shots.indexOf(q)].hands[s]))))))); /* a glove only gives way where it would be in his face, see headhold.ts */ ok('eldivenler aynı yerde, ortanca / %90', pick(off) < 0.01 && pick(off, 0.9) < 0.05, `${cm(pick(off))} / ${cm(pick(off, 0.9))}`); }
{ const a = reached.map((c) => film(c)), b = reached.map((c) => film(c, 1, true)), same = a.filter((f, i) => f.path === b[i].path && f.shots.every((q, j) => q.all.every((x, k) => x === b[i].shots[j].all[k]))); ok('kurtarışların bütün kemikleri bire bir aynı', a.length >= 30 && same.length === a.length, `${same.length}/${a.length} kurtarış`); }
{ // one picture of every dive there is, with the ball in the net behind him: only the six flights in vain look at it in another way
  const pose = (name: string, old: boolean) => { R = new Rng(3); const a: any = new Body(W.__view({ keeper: true, height: 1, bulk: 1 })), C = newCue(); if (old) asBefore(a); Object.assign(C, { keeper: true, clip: name, t: CLIPS[name].hit + 0.2, gaze: 1 }); C.look.set(0.6, 0.6, -2.5); a.update(DT, C, 0); return a.view.rig.wq.flatMap((q: THREE.Quaternion) => q.toArray()) as number[]; };
  const dives = Object.keys(CLIPS).filter((n) => n.startsWith('gk_') && CLIPS[n].free), other = dives.filter((n) => { const p = pose(n, false), q = pose(n, true); return p.some((x, i) => x !== q[i]); }); ok('yalnız altı kaçan uçuş, ikinci hamle (gk_againn) değil', dives.includes('gk_againn') && other.length === 6 && other.every((n) => VAIN.test(n)), `${other.join(', ')} / ${dives.length} dalış`);
}
console.log(bad ? `\n${bad} HATA, ${((Date.now() - T0) / 1000).toFixed(0)} s` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
