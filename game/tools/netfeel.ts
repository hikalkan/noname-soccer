// node tools/netfeel.ts - ağın topa tepkisi. Toplar gerçek Sim'den çıkar, ağ yalnız ekrana giden köşelerinden ölçülür, içine bakılmaz. Aynı topla hep aynı sonuç; bir sınır aşılırsa çıkış kodu 1
// 1. gelen top: değmeden kıpırtı yok; cep değdiği yerde, değdiği yüzden dışarı, hızla büyür, yayılır, geri salınır, durur
// 2. top hiçbir karede ağın içinden geçmez
// 3. dışarıdan gelen top yan, arka ve tavanı kaleye doğru iter
// 4. direk ve üst direk: yalnız vurulan yerin yakını, zarsız
// 5. 30, 60, 144, 240 kare/sn ve ağır çekim aynı hareketi gösterir; 30 kare/sn'de top iki resim arasında dönse de cebin en derin anı görülür
// 6. duraklatma, tekrar, sahne kesmesi, salınırken sıfırlama, uyku; iki kale; süre
// 7. dalga: cep topla birlikte toplanır, vuruş halka halinde bütün arka ağa yayılır, geri gelir, söner; şutla büyür, yumuşak topa sert dalga yok
import * as THREE from 'three';
import { clamp, hypot, lerp } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { Goal } from '../src/render/goal.ts';

const DT = 1 / 60, IDLE = newInput(), T0 = performance.now(); let bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(48)} ${note}`); }, cm = (x: number) => `${(x * 100).toFixed(1)} cm`, ms = (t: number) => (t < 9 ? `${Math.round(t * 1000)} ms` : 'hiç'), pc = (x: number) => `%${(x * 100).toFixed(0)}`;

// ------------------------------------------------------------------ balls, step by step as the match throws them
type P3 = [number, number, number];
interface Path { name: string; end: 1 | -1; at: P3[]; v: P3[]; /** steps in which the frame was hit */ wood: number[] }
interface Start { x: number; y: number; z: number; vx: number; vy: number; vz: number }
/** `s` counts from the middle of the goal line into the goal, mirrored for the other end; `given` = the goal is being celebrated already */
function fly(name: string, end: 1 | -1, s: Start, given = false, steps = 340): Path {
  const S = new Sim({ half: 600, difficulty: 0.76, seed: 11, human: false }, [0.8, 0.8]), by = S.mates(0)[9], b = S.ball; for (const p of S.ps) { p.off = p !== by && p.idx > 0; p.x = 0; p.z = p.team ? 20 : -20; }
  S.setPhase('play'); S.set = null; S.tick = 4; S.now = S.sinceKick = 1; b.last = by; b.lastTeam = 0; if (S.dir[0] !== end) S.dir = [end, -end]; if (given) { S.inGoal = true; S.setPhase('goal'); } S.events.length = 0;
  Object.assign(b, { x: end * (F.HX + s.x), y: s.y, z: end * s.z, vx: end * s.vx, vy: s.vy, vz: end * s.vz }); const P: Path = { name, end, at: [[b.x, b.y, b.z]], v: [[b.vx, b.vy, b.vz]], wood: [] };
  for (let i = 1; i <= steps && (S.phase === 'play' || S.phase === 'goal'); i++) { S.step(DT, IDLE); if (S.events.some((e) => e.e === 'post')) P.wood.push(i); S.events.length = 0; P.at.push([b.x, b.y, b.z]); P.v.push([b.vx, b.vy, b.vz]); } return P;
}
/** through the point (y, z) of the mouth at v m/s, `side` and `up` in radians */
const shot = (name: string, y: number, z: number, v: number, side = 0, up = 0, end: 1 | -1 = 1, early = 0.1) => { const h = Math.cos(up) * v, vx = Math.cos(side) * h, vy = Math.sin(up) * v, vz = Math.sin(side) * h; return fly(name, end, { x: -vx * early, y: Math.max(F.BALL, y - vy * early), z: z - vz * early, vx, vy, vz }); };

// ------------------------------------------------------------------ the net as the screen gets it
const T = new THREE.Triangle(), Q = new THREE.Vector3(), RAY = new THREE.Ray();
class Net {
  goal: Goal; now: Float32Array; rest: Float32Array; idx: ArrayLike<number>; /** in the measure of the goal: x into it, y up, z to the side */ ball = new THREE.Vector3(); private end: number; private v = new THREE.Vector3();
  constructor(end: 1 | -1) { this.end = end; this.goal = new Goal(end); const m = this.goal.group.children.find((o) => o.renderOrder === 2) as THREE.Mesh; this.now = m.geometry.attributes.position.array as Float32Array; this.rest = this.now.slice(); this.idx = m.geometry.index!.array; }
  /** one picture */
  show(dt: number, at: ArrayLike<number>, v: ArrayLike<number>) { this.goal.update(dt, this.ball.set(at[0], at[1], at[2]), this.v.set(v[0], v[1], v[2])); this.ball.set((at[0] - this.end * F.HX) * this.end, at[1], at[2] * this.end); }
  off(i: number) { const k = i * 3; return hypot(this.now[k] - this.rest[k], this.now[k + 1] - this.rest[k + 1], this.now[k + 2] - this.rest[k + 2]); }
  along(i: number, out: THREE.Vector3) { const k = i * 3; return (this.now[k] - this.rest[k]) * out.x + (this.now[k + 1] - this.rest[k + 1]) * out.y + (this.now[k + 2] - this.rest[k + 2]) * out.z; }
  /** the vertex that is furthest from its place, or furthest in this direction */
  most(out?: THREE.Vector3) { let at = 0, far = 0; for (let i = 0; i < this.rest.length / 3; i++) { const d = out ? this.along(i, out) : this.off(i); if (d > far) { far = d; at = i; } } return { at, far }; }
  place(i: number, of = this.rest) { return new THREE.Vector3(of[i * 3], of[i * 3 + 1], of[i * 3 + 2]); }
  /** all vertices whose place is this far from p */
  ring(p: THREE.Vector3, from: number, to: number) { const L: number[] = []; for (let i = 0; i < this.rest.length / 3; i++) { const d = this.place(i).distanceTo(p); if (d >= from && d < to) L.push(i); } return L; }
  near(p: THREE.Vector3) { let at = 0, least = Infinity; for (let i = 0; i < this.rest.length / 3; i++) { const d = this.place(i).distanceToSquared(p); if (d < least) { least = d; at = i; } } return at; }
  /** from the middle of the ball to the netting, metres */
  gap(of = this.now) {
    let least = Infinity; const { idx, ball } = this; for (let t = 0; t < idx.length; t += 3) { const k = idx[t] * 3; if (Math.abs(of[k] - ball.x) + Math.abs(of[k + 1] - ball.y) + Math.abs(of[k + 2] - ball.z) > 2.5) continue; T.a.fromArray(of, k); T.b.fromArray(of, idx[t + 1] * 3); T.c.fromArray(of, idx[t + 2] * 3); least = Math.min(least, T.closestPointToPoint(ball, Q).distanceTo(ball)); } return least;
  }
  /** from the middle of the ball to where the back of the net hangs at rest, metres; below 0 = it has carried it along and is behind that place */
  free() {
    let least = Infinity, side = 1; const { idx, ball, rest } = this; for (let t = 0; t < idx.length; t += 3) { const k = idx[t] * 3; if (Math.abs(rest[k] - ball.x) + Math.abs(rest[k + 1] - ball.y) + Math.abs(rest[k + 2] - ball.z) > 2.5) continue; T.a.fromArray(rest, k); T.b.fromArray(rest, idx[t + 1] * 3); T.c.fromArray(rest, idx[t + 2] * 3); const d = T.closestPointToPoint(ball, Q).distanceTo(ball); if (d < least) { least = d; side = Q.x < ball.x ? -1 : 1; } } return side * least;
  }
  /** how often the way from the ball in this direction meets the netting */
  crossed(dir: THREE.Vector3, far: number) { let n = 0; const { idx, now } = this; RAY.set(this.ball, dir); for (let t = 0; t < idx.length; t += 3) { const hit = RAY.intersectTriangle(T.a.fromArray(now, idx[t] * 3), T.b.fromArray(now, idx[t + 1] * 3), T.c.fromArray(now, idx[t + 2] * 3), false, Q); if (hit && hit.distanceTo(this.ball) < far) n++; } return n; }
}
/** the clock of app.ts: steps of the match, the picture between two of them. `rate` = slow motion. see() after every picture, with the time of the match */
function film(net: Net, p: Path, fps: number, rate: number, see: (t: number) => void, long = 3.6) {
  const dt = rate / fps; let acc = 0, i = 0; net.show(0, p.at[0], p.v[0]);
  for (let n = 1; n * dt < Math.min(long, (p.at.length - 2) * DT); n++) { acc += dt; while (acc >= DT) { acc -= DT; i++; if (p.wood.includes(i)) net.goal.shake(0.05); } const k = acc / DT, a = p.at[Math.max(0, i - 1)], b = p.at[i]; net.show(Math.min(1 / 30, dt), [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], p.v[i]); see(n * dt); }
}
const away = (net: Net) => net.show(0, [0, F.BALL, 0], [0, 0, 0]);
/** when a film shows the ball at the net, or five thousandths of a second before: read from its flight, it may be on its way back in the next picture already */
function due(net: Net, p: Path, room = 0.03) { for (let i = 1; i < p.at.length; i++) for (let k = 0; k < 1; k += 0.125) { const a = p.at[i - 1], b = p.at[i]; net.ball.set((lerp(a[0], b[0], k) - p.end * F.HX) * p.end, lerp(a[1], b[1], k), lerp(a[2], b[2], k) * p.end); if (net.gap(net.rest) < F.BALL + room + hypot(...p.v[i - 1]) * 0.005) return (i + k) * DT; } return Infinity; }

// ------------------------------------------------------------------ 1. what a shot does
interface Feel {
  /** furthest movement before the ball was there, and when it was */ quiet: number; touch: number; from: THREE.Vector3; /** the deepest place, how it has moved, when */ depth: number; at: THREE.Vector3; way: THREE.Vector3; peak: number; /** how much of the net goes along: mean way out within 0.7 m */ body: number;
  /** half as deep at this distance, and what is left of it 3 m away */ wide: number; far: number; /** first sign of it two metres away */ spread: number; /** share of the pocket it swings to the other side */ back: number; /** last movement of a centimetre, and what is left in the end */ still: number; end: number; /** the ball has stayed there and leans against it */ leans: boolean; /** nearest to the middle of the ball, pictures with netting on the wrong side of it */ gap: number; torn: number;
}
const TOWARDS = new THREE.Vector3(-1, 0, 0), OUT: Record<string, THREE.Vector3> = { arka: new THREE.Vector3(1, 0, 0), sol: new THREE.Vector3(0, 0, -1), sağ: new THREE.Vector3(0, 0, 1), tavan: new THREE.Vector3(0, 1, 0) };
function feel(net: Net, p: Path, face: string, fps = 240, rate = 1): Feel {
  const out = OUT[face], f: Feel = { quiet: 0, touch: 9, from: new THREE.Vector3(), depth: 0, at: new THREE.Vector3(), way: new THREE.Vector3(), peak: 9, body: 0, wide: 0, far: 0, spread: 9, back: 0, still: 0, end: 0, leans: false, gap: 9, torn: 0 }; let two: number[] = [], about: number[] = [], mid = 0; const there = due(net, p); away(net);
  film(net, p, fps, rate, (t) => {
    const b = net.ball; if (f.touch > 8) { if (t < there) { f.quiet = Math.max(f.quiet, net.most().far); f.from.copy(b); return; } f.touch = t; mid = net.near(b); const c = net.place(mid); two = net.ring(c, 1.88, 2.12); about = net.ring(c, 0, 0.7); }
    const { at, far } = net.most(out), since = t - f.touch; if (far > f.depth) { f.depth = far; f.peak = since; f.at = net.place(at); f.way = net.place(at, net.now).sub(f.at); f.wide = f.far = 0; for (let i = 0; i < net.rest.length / 3; i++) { const d = net.place(i).distanceTo(f.at), o = net.off(i); if (o > far / 2) f.wide = Math.max(f.wide, d); if (d > 3) f.far = Math.max(f.far, o); } }
    f.body = Math.max(f.body, about.reduce((s, i) => s + net.along(i, out), 0) / about.length); if (f.spread > 8 && two.some((i) => net.off(i) > 0.004)) f.spread = since; f.end = net.most().far; if (f.end > 0.01) f.still = since; if (since > f.peak) f.back = Math.max(f.back, -net.along(mid, out) / f.depth);
    if (b.x > 0) { f.gap = Math.min(f.gap, net.gap()); if (net.crossed(TOWARDS, b.x) > 0) f.torn++; }
  }); f.leans = net.gap(net.rest) < F.BALL + 0.05; return f;
}
const SHOTS: [string, Path][] = [
  ['arka', shot('yavaş, orta', 1, 0.4, 9)], ['arka', shot('orta hız, orta', 1.1, 0.4, 19)], ['arka', shot('sert, orta', 1.1, 0.4, 32)], ['arka', shot('sert, köşe', 0.6, 3.1, 30, 0.08)], ['arka', shot('sert, yerden', 0.13, -1.7, 28)], ['arka', shot('sert, üst', 2.05, -2.2, 30, 0, 0.02)], ['arka', shot('çapraz', 0.9, -0.8, 28, 0.55)],
  ['sağ', shot('yan ağ, sağ', 0.9, 2.6, 24, 0.95)], ['sol', shot('yan ağ, sol', 1.2, -2.9, 20, -0.95)], ['tavan', shot('tavan', 1.75, 0.8, 26, 0, 0.95)],
];
console.log('1. Kaleye giren top             cep   çevresi  yarı derinlik     tepe   2 m öteye  karşı salınım      durur');
{
  const all = SHOTS.map(([face, p]) => { const f = feel(new Net(1), p, face); console.log(`  ${p.name.padEnd(16)} ${face.padEnd(6)} ${cm(f.depth).padStart(9)} ${cm(f.body).padStart(9)} ${cm(f.wide).padStart(15)} ${ms(f.peak).padStart(8)} ${ms(f.spread).padStart(11)} ${pc(f.back).padStart(14)} ${(f.leans ? 'top dayalı' : ms(f.still)).padStart(10)}`); return { face, p, f }; }), free = all.filter((x) => !x.f.leans);
  type One = (typeof all)[0]; const most = (g: (x: One) => number, L = all) => Math.max(...L.map(g)), least = (g: (x: One) => number, L = all) => Math.min(...L.map(g)), out = (x: One) => x.f.way.clone().normalize().dot(OUT[x.face]);
  const miss = (x: One) => Math.min(...x.p.at.map((q) => new THREE.Vector3(q[0] - F.HX, q[1], q[2])).filter((q) => q.x > x.f.from.x - 0.01).map((q) => q.distanceTo(x.f.at))), body = all.slice(0, 3).map((x) => x.f.body);
  ok('top değmeden ağ kıpırdamaz', most((x) => x.f.quiet) < 1e-4, `en çok ${cm(most((x) => x.f.quiet))}`); ok('cebin dibi topun geldiği yerde', most(miss) < 0.35, `en uzağı ${cm(most(miss))}`); ok('vurulan yüzden dışarı açılır', least(out) > 0.8, `en az ${least(out).toFixed(2)}`);
  ok('hard strike carries the back over a metre, soft shot stays shallow', all[2].f.depth > 1.05 && all[0].f.depth < 0.2 && least((x) => x.f.depth) > 0.09 && least((x) => x.f.depth, all.slice(1)) > 0.16 && most((x) => x.f.depth) < 1.30, `${cm(least((x) => x.f.depth))} - ${cm(most((x) => x.f.depth))}`); ok('sert şut ağı daha çok götürür', body[1] > body[0] * 1.2 && body[2] > body[1] * 1.2, body.map(cm).join(' < '));
  ok('yerel: 3 m ötesi yerinde', most((x) => x.f.far / x.f.depth) < 0.1 && most((x) => x.f.wide) < 1.2, `cebin en çok ${pc(most((x) => x.f.far / x.f.depth))} kadarı`); ok('hareket hızla yayılır', most((x) => x.f.spread) < 0.24, `2 m öteye en geç ${ms(most((x) => x.f.spread))}`);
  // The slow one used to end leaning against the net and was left out for that. Now it drops off it at walking pace and the cloth sinks back with it: nothing has thrown it, so it does not have to swing
  const thrown = free.filter((x) => x !== all[0]); ok('geri salınır, taşmaz', free.length >= 6 && least((x) => x.f.back, thrown) > 0.02 && most((x) => x.f.back) < 0.45, `${pc(least((x) => x.f.back, thrown))} - ${pc(most((x) => x.f.back))}`); ok('sert şutta top geri döndükten sonra dalga sürer', all[2].f.still > 2.1 && all[2].f.back > 0.2, ms(all[2].f.still));
  ok('toparlanır', most((x) => x.f.still, free) < 2.4 && most((x) => x.f.end, free) < 0.003, `son 1 cm en geç ${ms(most((x) => x.f.still, free))}, 3,6 s sonra ${cm(most((x) => x.f.end, free))}`);
}

// ------------------------------------------------------------------ 2. never through the ball
console.log('\n2. Top ve ağ'); const right = new Net(1);
{ let gap = 9, torn = 0, n = 0, quiet = 0, who = ''; for (const [face, p] of SHOTS) for (const [fps, rate] of [[20, 1], [30, 1], [60, 1], [60, 0.3], [144, 1]]) { const f = feel(right, p, face, fps, rate); n++; torn += f.torn; quiet = Math.max(quiet, f.quiet); if (f.gap < gap) { gap = f.gap; who = `${p.name}, ${fps} kare/sn`; } } ok('ağ topun içine girmez', gap > F.BALL - 0.004, `en yakın ${cm(gap)}, top ${cm(F.BALL)} (${who})`); ok('top hep ağın iç yüzünde', torn === 0, `${torn} kare, ${n} çekim`); ok('hiçbir kare hızında erken kıpırdamaz', quiet < 1e-4, cm(quiet)); }

// A diagonal drive may travel from the first knot to a resting
// neighbour in one frame. A falling ball must ride up over the hem.
for (const [fps, p] of [
  [20, shot('drive across the pocket', 1.2473, 1.0822, 37.3835, -0.4856, 0.11907, 1, 0.12539)],
  [20, shot('near the right post', 0.8983, 3.6774, 39.4526, -0.39725, 0.01247, -1, 0.08811)],
  [60, shot('falling into the corner', 1.8927, -2.4106, 15.0588, -0.38951, -0.14689, 1, 0.10552)],
  [144, shot('rolling against the hem', 1.4139, -2.3022, 10.3954, -0.43715, -0.05481, -1, 0.07783)],
] as const) {
  const f = feel(new Net(p.end), p, 'arka', fps);
  ok(p.name, f.touch < 0.6 && f.gap > F.BALL - 0.004 && f.gap < F.BALL + 0.05 && f.torn === 0, `${fps} Hz, ${cm(f.gap)}, ${f.torn} frames outside`);
}

// ------------------------------------------------------------------ 3. from outside
console.log('\n3. Dışarıdan vuran top');
{
  const HITS: [string, THREE.Vector3, Path][] = [['yan', OUT.sol, fly('yandan', 1, { x: 1, y: 0.8, z: 6, vx: 1, vy: 1.4, vz: -20 }, true)], ['öbür yan', OUT.sağ, fly('öbür yandan', 1, { x: 1.2, y: 0.5, z: -6, vx: 0, vy: 1, vz: 14 }, true)], ['arka', TOWARDS, fly('arkadan', 1, { x: 4.4, y: 0.7, z: 0.6, vx: -15, vy: 1, vz: 0 }, true)], ['tavan', new THREE.Vector3(0, -1, 0), fly('üstten', 1, { x: 0.5, y: 5, z: 1, vx: 0, vy: -10, vz: 0 }, true)]];
  for (const [name, way, p] of HITS) for (const fps of [30, 60, 144]) {
    let deep = 0, to = 0, gap = 9, inside = 0, quiet = 0; const from = way.clone().negate(), there = due(right, p, 0.21); away(right);
    film(right, p, fps, 1, (t) => { const m = right.most(); if (t < there) quiet = Math.max(quiet, m.far); if (m.far > deep) { deep = m.far; to = right.place(m.at, right.now).sub(right.place(m.at)).normalize().dot(way); } gap = Math.min(gap, right.gap()); if (right.crossed(from, 3)) inside++; });
    ok(`${name}, ${fps} kare/sn: kaleye doğru`, to > 0.8 && deep > 0.05 && deep < 0.4 && gap > F.BALL - 0.004 && !inside && quiet < 1e-4, `${cm(deep)}, yön ${to.toFixed(2)}, topa en yakın ${cm(gap)}, erken ${cm(quiet)}`);
  }
}

// ------------------------------------------------------------------ 4. the frame
console.log('\n4. Direkler');
{
  const HITS: [string, Path, THREE.Vector3][] = [['sağ direk', shot('direk', 1.2, 4.02, 27), new THREE.Vector3(0, 1.2, 4)], ['sol direk', shot('direk', 0.6, -4.05, 24), new THREE.Vector3(0, 0.6, -4)], ['üst direk', shot('üst direk', 2.68, 1, 27), new THREE.Vector3(0, F.GH, 1)]];
  for (const [name, p, at] of HITS) {
    const about = right.ring(at, 0, 1.2), distant = right.ring(at, 3, 99), run = (roll: number) => { const dice = Math.random, seen = { near: 0, far: 0, when: 9, still: 0, own: new Float32Array(right.rest.length) }; Math.random = () => roll; away(right); film(right, p, 144, 1, (t) => { seen.near = Math.max(seen.near, ...about.map((i) => right.off(i))); seen.far = Math.max(seen.far, ...distant.map((i) => right.off(i))); if (right.most().far > 0.004) { seen.when = Math.min(seen.when, t); seen.still = t; } if (Math.abs(t - 0.3) < 0.004) seen.own.set(right.now); }); Math.random = dice; return seen; };
    const a = run(0.1), b = run(0.9), fair = a.own.every((x, i) => x === b.own[i]); ok(name, p.wood.length > 0 && a.near > 0.012 && a.near < 0.1 && a.far < a.near * 0.25 && a.when >= (p.wood[0] - 1) * DT && fair, `yakında ${cm(a.near)}, 3 m ötede ${cm(a.far)}, ${ms(a.still - a.when)} sürer, zar ${fair ? 'yok' : 'VAR'}`);
  }
}

// ------------------------------------------------------------------ 5. every frame rate
console.log('\n5. Kare hızı: 240 kare/sn ile fark, tepe farkı');
{
  const RATES: [string, number, number][] = [['240', 240, 1], ['144', 144, 1], ['60', 60, 1], ['30', 30, 1], ['60 ağır', 60, 0.3], ['144 ağır', 144, 0.3]], /** places all over the net */ PROBES = [[2, 1.1, 0.4], [1.8, 1.1, 1.2], [1.2, 0.9, 4], [0.6, 2.6, 0.8], [2.1, 0.6, -1]].map((q) => right.near(new THREE.Vector3(...q)));
  const read = (c: number[][], t: number, k: number) => { let i = 1; while (i < c.length - 1 && c[i][0] < t) i++; const a = c[i - 1], b = c[i]; return lerp(a[k], b[k], clamp((t - a[0]) / (b[0] - a[0]), 0, 1)); }, tall = (c: number[][]) => Math.max(...c.map((x) => Math.max(...x.slice(1))));
  for (const n of [2, 7, 9]) {
    const p = SHOTS[n][1], [ref, ...others] = RATES.map(([, fps, rate]) => { const c: number[][] = []; away(right); film(right, p, fps, rate, (t) => c.push([t, ...PROBES.map((i) => right.off(i))]), 1.6); return c; }), notes: string[] = []; let good = tall(ref) > 0.1;
    others.forEach((c, i) => { let sum = 0, m = 0; for (let t = 0.05; t < 1.5; t += 0.01) for (let k = 1; k <= PROBES.length; k++) { sum += (read(c, t, k) - read(ref, t, k)) ** 2; m++; } const off = Math.sqrt(sum / m), high = tall(c) / tall(ref) - 1; if (off > 0.02 || Math.abs(high) > 0.12) good = false; notes.push(`${RATES[i + 1][0]}: ${cm(off)} ${pc(high)}`); }); ok(p.name, good, notes.join(', '));
  }
  // At 30 pictures a second a hard ball touches the net and turns round between two of them. Whenever in that time it arrives, one of them has to show how deep the net was: the same in both goals, and the same again.
  // It may be a little deeper than at 240: the last pace such a screen has heard of can be that of a step earlier, when the net had not taken anything from it yet
  const left = new Net(-1), deepest = (net: Net, p: Path, fps: number) => { let far = 0; away(net); film(net, p, fps, 1, () => (far = Math.max(far, net.most().far)), 0.4); return far; }; let low = 9, high = 0, apart = 0, who = '';
  for (const v of [28, 32, 38]) for (let k = 0; k < 8; k++) {
    const make = (end: 1 | -1) => shot('sert', 1.1, 0.4, v, 0, 0, end, 0.1 + k / 240), p = make(1), q = deepest(right, p, 30), x = q / deepest(right, p, 240); if (x < low) { low = x; who = `${v} m/s, ${k}. an`; } high = Math.max(high, x); apart = Math.max(apart, Math.abs(q - deepest(right, p, 30)), Math.abs(q - deepest(left, make(-1), 30)));
  }
  ok('iki resim arasında dönen top, 30 kare/sn', low > 0.88 && high < 1.2, `en derin an 240 kare/sn'dekinin ${pc(low)} - ${pc(high)} kadarı, en azı ${who}`); ok('30 kare/sn: iki kale ve tekrar aynı', apart < 1e-3, `en çok ${(apart * 1000).toFixed(3)} mm`);
}

// ------------------------------------------------------------------ 6. pause, replay, cut, both ends, cost
console.log('\n6. Kesme, tekrar, süre');
{
  const p = SHOTS[2][1], tape = (net: Net, q = p) => { const L: Float32Array[] = []; film(net, q, 60, 1, () => L.push(net.now.slice()), 1.2); return L; }, same = (a: ArrayLike<number>, b: ArrayLike<number>) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }; away(right); const first = tape(right), last = first.at(-1)!;
  for (let i = 0; i < 5; i++) right.show(0, p.at[71], p.v[71]); ok('duraklatınca resim durur', same(right.now, last)); right.show(DT, p.at[0], p.v[0]); ok('kesmede ağ hemen yerinde', same(right.now, right.rest)); const again = tape(right); ok('tekrar bit bit aynı', first.every((f, i) => same(f, again[i])));
  // Another angle while the net is on its way in, on its way back, or still swinging with the ball back on the pitch. In the last one the ball goes on as if nothing had happened, so nothing but reset() tells of the cut
  { let left = 0; for (const s of [0.23, 0.28, 0.4, 0.8]) { away(right); film(right, p, 60, 1, () => {}, s); if (same(right.now, right.rest)) left++; /* it has to be moving, or this proves nothing */ right.goal.reset(); if (tape(right).some((f, i) => !same(f, first[i]))) left++; } ok('ağ salınırken sıfırlanınca eskisinden iz kalmaz', !left, `${left} fark / 4 an`); }
  { const back = (cut: boolean) => { let i = 0; away(right); film(right, p, 60, 1, () => i++, 0.8); if (cut) right.goal.reset(); right.show(DT, p.at[i + 1], p.v[i + 1]); return { still: same(right.now, right.rest), out: right.ball.x < 0 }; }, on = back(false), off = back(true); ok('top aynı yerdeyken de yalnız reset() keser', on.out && !on.still && off.still); }
  away(right); film(right, p, 60, 1, () => {}, 5.4); ok('sonunda bit bit yerinde', same(right.now, right.rest), cm(right.most().far)); const left = new Net(-1), other = tape(left, shot('sert, orta', 1.1, 0.4, 32, 0, 0, -1)); let off = 0; first.forEach((f, i) => f.forEach((x, k) => (off = Math.max(off, Math.abs(x - other[i][k]))))); ok('iki kale aynı', off < 1e-3, `en çok ${(off * 1000).toFixed(3)} mm`);
  away(right); let i = 0; const N = 200000, t0 = performance.now(); for (let k = 0; k < N; k++) right.show(DT, [30 + (i++ % 100) * 0.05, 0.2, 3], [3, 0, 0]); const asleep = (performance.now() - t0) / N, times: number[] = []; for (let k = 0; k < 12; k++) { let was = 0; away(right); film(right, p, 60, 1, (t) => { const now = performance.now(); if (t > 0.15) times.push(now - was); was = performance.now(); }, 1); } times.sort((x, y) => x - y);
  ok('uyurken bedava', asleep < 0.001, `${(asleep * 1e6).toFixed(0)} ns`); ok('uyanıkken kareye sığar', times[times.length >> 1] < 1.2, `orta ${times[times.length >> 1].toFixed(2)} ms, yüzde 95 ${times[Math.floor(times.length * 0.95)].toFixed(2)} ms, ${right.rest.length / 3} köşe`);
}

// ------------------------------------------------------------------ 7. the wave
console.log('\n7. Dalga, arka ağda topun değdiği yerden uzakta\n                         0,8 m           1,5 m           2,3 m   1,5 m\'de hızı   topun yerinde kalan');
{
  /** metres from where the ball has touched it, and half the width of the ring that is looked at */
  const AT = [0.8, 1.5, 2.3], HALF = 0.12;
  interface Wave { /** for every ring: how far it is carried out of the goal and back into it, metres, and when most of that has got there for the first time, seconds since the touch */ crest: number[]; trough: number[]; when: number[]; /** fastest movement 1.5 m away, m/s */ swift: number; /** deepest pocket, and what sticks out where the ball was a tenth of a second after it has left, null = it has never left. After a hard shot the ring is then still on its way out: what one sees there is what has stayed of the pocket, not the wave that comes back later */ depth: number; hump: number | null }
  /** The ball has left when it has been in the netting and is clear of it again, by as much as `leans` above asks for. Its place alone does not tell: a fair one lets go of the net as it drops, straight down and not towards the pitch */
  const CLEAR = F.BALL + 0.05, swell = (p: Path, fps = 240, rate = 1): Wave => {
    const w: Wave = { crest: [0, 0, 0], trough: [0, 0, 0], when: [9, 9, 9], swift: 0, depth: 0, hump: null }, there = due(right, p), out = OUT.arka, tape: number[][] = []; let touch = -1, held = false, gone = -1, before = 0, rings: number[][] = [], spot: number[] = [], was: number[] = []; away(right);
    film(right, p, fps, rate, (t) => {
      if (touch < 0) { if (t < there) return; touch = t; const c = right.place(right.near(right.ball)), back = (L: number[]) => L.filter((i) => { const q = right.place(i); return Math.abs(q.z) < 3.9 && q.y > 0.05 && q.y < F.GH - 0.1; }); rings = AT.map((r) => back(right.ring(c, r - HALF, r + HALF))); spot = back(right.ring(c, 0, 0.35)); was = rings[1].map((i) => right.along(i, out)); before = t; return; }
      const high = rings.map((L, k) => { let top = 0; for (const i of L) { const a = right.along(i, out); top = Math.max(top, a); w.trough[k] = Math.max(w.trough[k], -a); } w.crest[k] = Math.max(w.crest[k], top); return top; }); tape.push([t - touch, ...high]); const now = rings[1].map((i) => right.along(i, out)); now.forEach((a, k) => (w.swift = Math.max(w.swift, Math.abs(a - was[k]) / (t - before)))); was = now; before = t;
      const far = Math.max(...spot.map((i) => right.along(i, out))); if (gone < 0) { w.depth = Math.max(w.depth, far); if (right.free() < CLEAR) held = true; else if (held) gone = t; } else if (w.hump === null && t >= gone + 0.1) w.hump = far;
    }, 2); w.when = AT.map((_, k) => tape.find((x) => x[k + 1] > 0.6 * w.crest[k])?.[0] ?? 9); return w;
  };
  const stays = (w: Wave) => `${w.hump === null ? 'top ağda kaldı' : cm(w.hump)} / ${cm(w.depth)}`, [slow, mid, hard] = [0, 1, 2].map((n) => { const p = SHOTS[n][1], w = swell(p); console.log(`  ${p.name.padEnd(16)}` + w.crest.map((c, k) => `${`${cm(c)} / -${(w.trough[k] * 100).toFixed(1)}`.padStart(16)}`).join('') + `${w.swift.toFixed(1).padStart(12)} m/s ${stays(w).padStart(21)}`); return w; });
  ok('sert golde dalga geniş bölgede görünür', hard.crest[1] > 0.2 && hard.crest[1] + hard.trough[1] > 0.55 && hard.crest[2] > 0.16, `1,5 m'de tepeden çukura ${cm(hard.crest[1] + hard.trough[1])}, 2,3 m'de ${cm(hard.crest[2] + hard.trough[2])}`); ok('çarpılan yerden dışarı doğru ilerler', hard.when[0] < hard.when[1] && hard.when[1] < hard.when[2] && hard.when[2] - hard.when[0] > 0.1 && hard.when[2] < 0.5, hard.when.map(ms).join(' < ')); ok('geri gelir', hard.trough[1] > 0.25 * hard.crest[1] && hard.trough[2] > 0.2 * hard.crest[2]);
  ok('yumuşak topa sert dalga yok', slow.swift < 0.45 * hard.swift && slow.crest[1] < 0.75 * hard.crest[1] /* it leans against the net much longer and draws it along, but softly */ && slow.swift < mid.swift && mid.swift < hard.swift, `${slow.swift.toFixed(1)} < ${mid.swift.toFixed(1)} < ${hard.swift.toFixed(1)} m/s`); ok('top gidince yerinde ikinci bir top gibi çıkıntı kalmaz', [hard, mid].every((w) => w.hump !== null && w.hump < 0.3 * w.depth), `${stays(hard)}, ${stays(mid)}`);
  ok('şut sertleştikçe dalga da büyür', mid.crest[1] > 1.1 * slow.crest[1] && hard.crest[1] > 1.1 * mid.crest[1], `1,5 m'de ${[slow, mid, hard].map((w) => cm(w.crest[1])).join(' < ')}`);
  const other = ([[60, 1], [30, 1], [60, 0.3]] as const).map(([fps, rate]) => swell(SHOTS[2][1], fps, rate).crest[1] / hard.crest[1]); ok('her kare hızında aynı dalga', other.every((x) => Math.abs(x - 1) < 0.35), other.map((x) => pc(x)).join(', '));
}

// Face-on, depth is nearly invisible. In the first few frames the strands
// flanking a drive should close around the ball and then spring apart.
{
  const p = SHOTS[2][1];
  for (const fps of [30, 60, 240]) {
    away(right);
    const start = due(right, p);
    let ring: { i: number; inward: THREE.Vector3 }[] = [];
    let pull = 0, release = 0;
    film(right, p, fps, 1, (t) => {
      if (t < start) return;
      if (!ring.length) {
        const c = right.place(right.near(right.ball));
        ring = right.ring(c, 0.45, 0.8).map((i) => ({ i, inward: c.clone().sub(right.place(i)).setX(0).normalize() }));
      }
      const spread = ring.reduce((sum, r) => sum + right.along(r.i, r.inward), 0) / ring.length;
      if (t - start < 0.1) pull = Math.max(pull, spread);
      else release = Math.max(release, -spread);
    }, start + 0.4);
    ok(`önden de ağ topun çevresinde toplanır ve açılır, ${fps} kare/sn`,
      pull > 0.05 && release > 0, `içe ${cm(pull)}, sonra dışa ${cm(pull + release)}`);
  }
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((performance.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
