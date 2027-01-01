// node tools/divepath.ts - who runs through a keeper who is still in the air on his way to a shot?
// 1. the moment in which it was seen, played on from the shot: a defender on his way to the post, right through his own keeper. The save has to stay what it was
// 2. scenes: a shot, a keeper and one man on the run across him, from everywhere and at every pace, far harsher than any match. Once more with a person's man, who goes where the arrows send him
// 3. whole matches of the computer: how often it comes to that at all, and what it costs
// How deep two men are in each other is measured on the skeletons, as the match draws them. `before` is the same game without Rescue.makeWay: it is taken out from here, the game knows no switch for it.
// Limits are written here on purpose. The exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const G = globalThis as any, V2 = THREE.Vector2, V3 = THREE.Vector3, DT = 1 / 60, IDLE = newInput(), hyp = Math.hypot, cm = (m: number) => `${(m * 100).toFixed(0)} cm`; let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); };

// ------------------------------------------------------------------ the skeletons, without a browser
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
/** the picture has dice of its own: whoever looks on does not change the match */
const draw = (f: () => void) => { const own = R; R = new Rng(9); f(); R = own; };

type P3 = [number, number, number];
/** a body: from joint to joint, and how thick it is there, m */
const PARTS: [string, string, string, number][] = [['gövde', 'hips', 'neck', 0.14], ['kafa', 'head', 'head', 0.11], ['kol', 'armL', 'foreL', 0.05], ['kol', 'armR', 'foreR', 0.05], ['önkol', 'foreL', 'handL', 0.045], ['önkol', 'foreR', 'handR', 0.045], ['uyluk', 'thighL', 'shinL', 0.075], ['uyluk', 'thighR', 'shinR', 0.075], ['baldır', 'shinL', 'footL', 0.055], ['baldır', 'shinR', 'footR', 0.055]];
/** metres between two lines, p1..q1 and p2..q2 */
function between(p1: P3, q1: P3, p2: P3, q2: P3) {
  const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cl = (x: number) => Math.max(0, Math.min(1, x)), d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1) || 1e-9, e = dot(d2, d2) || 1e-9, b = dot(d1, d2), c = dot(d1, r), f = dot(d2, r), den = a * e - b * b;
  let s = den > 1e-9 ? cl((b * f - c * e) / den) : 0, t = (b * s + f) / e; if (t < 0 || t > 1) { t = cl(t); s = cl((b * t - c) / a); } return hyp(...sub([r[0] + d1[0] * s, r[1] + d1[1] * s, r[2] + d1[2] * s], [d2[0] * t, d2[1] * t, d2[2] * t]));
}
/** how deep the two are in each other at most, m (below 0 = so much air between them), and with what */
function depth(A: any, p: number, g: number): [number, string] {
  const at = (id: number, n: string): P3 => { const a = A.a[id], v = A.joint(a, a.view.rig.idx[n], new V3(), 0, n === 'head' ? 0.1 : 0, 0); return [v.x, v.y, v.z]; }, body = (id: number) => PARTS.map(([n, a, b, r]) => ({ n, a: at(id, a), b: at(id, b), r })), X = body(p), Y = body(g);
  let most = -9, what = ''; for (const x of X) for (const y of Y) { const d = x.r + y.r - between(x.a, x.b, y.a, y.b); if (d > most) { most = d; what = `${x.n}/${y.n}`; } } return [most, what];
}
const without = (s: Sim) => { (s.rescue as any).makeWay = () => {}; };
/** in the air, on his way to a shot */
const flies = (g: Pl) => g.state === 'dive' && !!g.save && ['low', 'mid', 'top'].includes(g.save.kind) && g.t < g.save.land;

// ------------------------------------------------------------------
/** That moment, taken out of the match so that it stays what it was however matches change: seed 2705 at commit c039c6b, right after step 3830, in which #6 has struck the ball. These four are all it takes to play it on as it went there: the leap 4 steps
 *  later, the save after 21, the parry, both runs, to the millimetre until his gloves are there. The bodies were 14 cm deep in each other, with makeWay 13 cm of air, and #14 was on his line 0.67 s later. A man = x, z, vx, vz, face; m, m/s, m/s2, radians */
const SEEN = {
  ball: { x: 38.126, y: 0.125, z: 3.052, vx: 28.647, vy: 5.755, vz: -10.305, curl: 0.365, lift: -0.871 },
  men: { 6: [37.808, 3.345, -0.021, -0.638, 1.901], 11: [47.65, 0.676, 1.517, -0.468, -1.322], 14: [46.267, 0.447, 1.751, 1.384, 0.054], 15: [45.251, -5.809, 5.624, 6.15, 0.731] } as Record<number, number[]>,
  /** the two who are measured, so many steps before that: their bodies come into it on the run */ RUN: 20, came: { 11: [46.638, 0.958, 4.166, -1.066, -1.303], 14: [44.595, -0.163, 6.789, 0.509, 1.495] } as Record<number, number[]>,
  /** seconds the keeper needs to read this shot, and the way he was going when it was struck */ react: 0.083, wish: [0.353, -0.109],
  /** the dice of the match: one throw for his leap, the next ones for the way it comes off his gloves */ dice: 357262163,
};
const stand = (q: Pl, [x, z, vx, vz, face]: number[]) => Object.assign(q, { x, z, vx, vz, face });
/** a man on his way from `a` to `b`, u = 0..1 */
function onRun(a: number[], b: number[], u: number) {
  const T = (SEEN.RUN * DT) / 3, at = new THREE.CubicBezierCurve(new V2(a[0], a[1]), new V2(a[0] + a[2] * T, a[1] + a[3] * T), new V2(b[0] - b[2] * T, b[1] - b[3] * T), new V2(b[0], b[1])).getPoint(u); return [at.x, at.y, ...[2, 3, 4].map((i) => a[i] + (b[i] - a[i]) * u)];
}
/** the ball has just left the boot: the match as it stands, and the bodies in it */
function struck(): [Sim, any] {
  R = new Rng(605); const s = new Sim({ half: 110, difficulty: 0.45, seed: 2705, human: false, style: STYLES[2] }, [0.8, 0.8]), b = s.ball, by = s.ps[6], g = s.ps[11]; s.setPhase('play'); s.set = null; s.now = 9; s.tick = 1; /* a keeper looks at every other step */ s.rng = new Rng(SEEN.dice); s.rescue.side = 1; /* #6 was in front of goal with it: the danger is not new */
  for (const q of s.ps) { q.off = !SEEN.men[q.id]; if (!q.off) stand(q, SEEN.men[q.id]); } g.react = SEEN.react; [g.wx, g.wz] = SEEN.wish; g.shuffle = true; s.putBall(SEEN.ball.x, SEEN.ball.z); b.last = by; b.lastTeam = by.team;
  let A: any = null; for (let k = SEEN.RUN; k >= 0; k--) { if (A) A.prev(); for (const id of [11, 14]) stand(s.ps[id], k ? onRun(SEEN.came[id], SEEN.men[id], 1 - k / SEEN.RUN) : SEEN.men[id]); draw(() => { if (A) A.update(DT, 1, CAM, -k * DT, 900); else { A = new Actors(s, TEAM, TEAM); A.sync(true); } }); }
  Object.assign(b, SEEN.ball); b.shot = { by, t: DT, on: false, fine: false, dist: hyp(F.HX - b.x, b.z), pen: false }; s.lastShot = { by, t: s.now }; s.turnedAt = s.now; s.sinceKick = 0; by.cool = 1; return [s, A];
}
console.log('1. Görülen an: tohum 2705, 3830. adımdaki şuttan sonra #14 kendi kalecisi #11 uçarken kale çizgisine koşuyor (adımlar şuttan sayılır)');
{
  const FROM = 3, TO = 39, LAST = 169, play = (was: boolean) => {
    const [s, A] = struck(), b = s.ball, p = s.ps[14], g = s.ps[11]; if (was) without(s); const r = { start: '', save: -1, ball: '', reach: -9, air: -9, what: '', push: 0, home: 0, near: 9 };
    for (let i = 1; i <= LAST; i++) {
      A.prev(); const vx = p.vx, vz = p.vz; s.step(DT, IDLE); const saved = s.events.some((e) => e.e === 'save'); s.events.length = 0;
      if (i <= TO) draw(() => A.update(DT, 1, CAM, i * DT, 900)); if (i === FROM) r.start = JSON.stringify([b.x, b.y, b.z, ...s.ps.flatMap((q) => [q.x, q.z, q.vx, q.vz])]); if (i > FROM && !r.home && Math.abs(p.x) > 48.7) r.home = i; if (i <= FROM || i > TO) continue;
      r.push = Math.max(r.push, hyp(p.vx - vx, p.vz - vz)); r.near = Math.min(r.near, hyp(p.x - g.x, p.z - g.z)); r.ball += [b.x, b.y, b.z, g.x, g.z].join() + ' '; const [m, w] = depth(A, 14, 11); if (m > r.air) { r.air = m; r.what = `${w}, adım ${i}`; } if (r.save < 0) r.reach = Math.max(r.reach, m); if (saved) r.save = i;
    } return r;
  }, a = play(true), b = play(false);
  ok('maç o ana kadar bit bit aynı', a.start === b.start); ok('kurtarış, top ve kaleci yere inene kadar bit bit aynı', a.save === 21 && b.save === a.save && a.ball === b.ball, `kurtarış adımı ${a.save} → ${b.save}`);
  ok('eldiven topa değene kadar içinden geçmez', a.reach > 0.1 && b.reach < 0.03, `en derin ${cm(a.reach)} → ${cm(b.reach)}, orta noktaları en yakın ${a.near.toFixed(2)} → ${b.near.toFixed(2)} m`); ok('yere inene kadar en fazla sürtünme', b.air < 0.08, `en derin ${cm(a.air)} (${a.what}) → ${cm(b.air)} (${b.what})`);
  ok('hızı sıçramaz', b.push < 0.5, `bir adımda en çok ${a.push.toFixed(2)} → ${b.push.toFixed(2)} m/s`); ok('sonra yerine gider', b.home > 0 && b.home - a.home < 45, `kale çizgisinde ${((b.home - a.home) * DT).toFixed(2)} s daha geç`);
}

// ------------------------------------------------------------------
interface Told { kind: string; own: boolean; /** the keeper's mind: when he goes, how, and what comes of it */ save: string; first: string; ball: string; goal: boolean; near: number; depth: number; part: string; /** how often in the air he wants something else all of a sudden */ turns: number; push: number; way: number[] }
let CAST: any = null;
/** Three men: the keeper, whoever has shot, and one on the run. null = no save of that kind */
function scene(n: number, was: boolean, bones: boolean, person = false): Told | null {
  R = new Rng(3000 + n); const t = person ? 0 : n & 1, s = new Sim({ half: 600, difficulty: [0.45, 0.76, 0.95][n % 3], seed: 900 + n, human: person || n % 5 < 2 }, [0.8, 0.8]); if (was) without(s); s.dir = (n & 2) > 0 === (t === 0) ? [1, -1] : [-1, 1];
  const d = s.dir[t], b = s.ball, g = s.gk(t), rival = !person && n % 4 === 3, by = s.mates(1 - t)[9], p = rival ? s.mates(1 - t)[10] : s.mates(t)[1 + (n % 7)]; s.setPhase('play'); s.set = null; s.now = 9; for (const q of s.ps) q.off = q !== g && q !== by && q !== p;
  const from = R.range(10, 22), z0 = R.range(-9, 9), L = hyp(from, z0), out = 1 / L + 0.09, to = R.range(-3.5, 3.5), pace = R.range(19, 30), put = (q: Pl, u: number, z: number, vu = 0, vz = 0) => Object.assign(q, { x: d * (u - F.HX), z, vx: d * vu, vz, face: Math.atan2(vu || vz ? d * vu : d * (q === by ? -1 : 1), vz) });
  put(by, from + 0.5, z0); by.cool = 1; put(g, from * out, z0 * out); const a = R.range(-1.9, 1.9), far = R.range(0.8, 3.2), v = R.range(0, 6), off = R.range(-0.7, 0.7); put(p, from * out + Math.cos(a) * far, z0 * out + Math.sin(a) * far, -Math.cos(a + off) * v, -Math.sin(a + off) * v); if (p.x * d < 0.3 - F.HX) return null;
  s.putBall(d * (from - F.HX), z0); (s as any).launch(-d * F.HX, R.range(0.2, 2.3), to, hyp(from, to - z0) / pace); b.last = by; b.lastTeam = by.team; s.sinceKick = 0; s.turnedAt = s.now; g.react = R.range(0.1, 0.19); b.shot = { by, t: 0, on: false, fine: false, dist: from, pen: false }; s.lastShot = { by, t: s.now }; b.y += 0.01; s.events.length = 0;
  const I = newInput(); if (person) { s.ctrl = p; I.mx = -Math.cos(a + off) * d; I.mz = -Math.sin(a + off); I.sprint = true; }
  const r: Told = { kind: '', own: !rival, save: '', first: '', ball: '', goal: false, near: 9, depth: -9, part: '', turns: 0, push: 0, way: [] }; let A: any = null; if (bones) draw(() => { A = CAST ??= new Actors(s, TEAM, TEAM); A.sim = s; A.sync(true); });
  for (let i = 0; i < 90; i++) {
    const { wx, wz, vx, vz } = p; if (r.kind && !flies(g)) A = null; if (A) A.prev(); s.step(DT, I); if (A) draw(() => A.update(DT, 1, CAM, i * DT, 900)); r.way.push(p.x, p.z, b.x, b.y, b.z, g.x, g.z);
    for (const e of s.events) { if (!r.first && ['save', 'block', 'touch', 'goal', 'miss', 'foul'].includes(e.e)) { r.first = e.e + ('p' in e && e.p === p ? ' koşan' : ''); r.ball = [i, b.x, b.y, b.z, b.vx, b.vy, b.vz].join(); } if (e.e === 'goal') r.goal = true; } s.events.length = 0; if (!flies(g)) continue;
    const k = g.save!; if (!r.kind) { r.kind = k.kind; r.save = [i, k.kind, k.out, k.hit, k.px, k.pz].join(); } else if (!k.done && !k.again && hyp(p.wx - wx, p.wz - wz) > 0.5) r.turns++;
    const e = hyp(p.x - g.x, p.z - g.z); r.near = Math.min(r.near, e); if (p.state === 'move') r.push = Math.max(r.push, hyp(p.vx - vx, p.vz - vz)); if (A && e < 2.2) { const [m, w] = depth(A, p.id, g.id); if (m > r.depth) { r.depth = m; r.part = w; } }
  }
  return r.kind ? r : null;
}
console.log('\n2. Sahneler: şut, kaleci ve onun önünden, arkasından koşan bir adam');
{
  const N = 1000, all = Array.from({ length: N }, (_, n) => n), same = (a: Told, b: Told) => a.way.every((x, i) => x === b.way[i]), pairs = all.map((n) => ({ n, a: scene(n, true, false)!, b: scene(n, false, false)! })).filter((r) => r.a && r.b), close = pairs.filter((r) => r.a.near < 1.1 || r.b.near < 1.1).map((r) => ({ a: scene(r.n, true, true)!, b: scene(r.n, false, true)!, bare: r }));
  const A = close.map((r) => r.a), B = close.map((r) => r.b), n = (x: Told[], f: (r: Told) => boolean) => x.filter(f).length, both = (f: (r: Told) => boolean) => `${n(A, f)} → ${n(B, f)}`, deep = (m: number) => (r: Told) => r.depth > m, body = (r: Told) => r.depth > 0.1 && /gövde|kafa/.test(r.part), saves = (r: Told) => r.first === 'save', sum = (x: Told[], f: (r: Told) => number) => x.reduce((k, r) => k + f(r), 0);
  console.log(`  ${pairs.length} dalış, yakınından geçilen ${close.length} | iç içe >5 cm ${both(deep(0.05))}, >10 cm ${both(deep(0.1))}, >15 cm ${both(deep(0.15))}, >20 cm ${both(deep(0.2))}`);
  for (const [name, f] of [['alçak', (r) => r.kind === 'low'], ['orta', (r) => r.kind === 'mid'], ['yüksek', (r) => r.kind === 'top'], ['kendi adamı', (r) => r.own], ['rakip', (r) => !r.own]] as [string, (r: Told) => boolean][]) console.log(`    ${name.padEnd(12)} ${String(n(A, f)).padStart(3)} sahne, >10 cm ${both((r) => f(r) && r.depth > 0.1)}`);
  console.log(`  ilk temas: kurtarış ${both(saves)}, koşanın kestiği ${both((r) => r.first.endsWith('koşan'))}, gol ${both((r) => r.goal)}`);
  ok('iç içe geçen (>10 cm) belirgin azalır', n(B, deep(0.1)) <= n(A, deep(0.1)) * 0.6, both(deep(0.1))); ok('gövdeyle ya da kafayla geçen de', n(B, body) <= n(A, body) * 0.6, both(body)); ok('derin geçen (>20 cm) yarıdan aza iner', n(B, deep(0.2)) <= n(A, deep(0.2)) / 2, both(deep(0.2)));
  ok('kaleci hep aynı kararı verir', pairs.every((r) => r.a.save === r.b.save), `${pairs.length} dalış: adım, tür, sonuç, yer`); const kept = close.filter((r) => saves(r.a) && r.a.ball === r.b.ball).length; ok('eski kurtarışlar bit bit aynı kalır', kept >= n(A, saves) * 0.95 && n(B, saves) >= n(A, saves), `${kept}/${n(A, saves)}`);
  ok('gol sayısı oynamaz', Math.abs(n(B, (r) => r.goal) - n(A, (r) => r.goal)) <= n(A, (r) => r.goal) * 0.05, both((r) => r.goal)); ok('zikzak artmaz', n(B, (r) => r.turns > 2) <= n(A, (r) => r.turns > 2) * 1.15, both((r) => r.turns > 2));
  const push = (x: Told[]) => Math.max(...x.map((r) => r.push)); ok('hızı bir adımda eskisinden çok değişmez', push(B) <= push(A) + 1e-9, `${push(A).toFixed(2)} → ${push(B).toFixed(2)} m/s`); const past = (from: number, to: number) => pairs.filter((r) => r.a.near > from && r.a.near <= to), off = (x: typeof pairs) => `${x.filter((r) => !same(r.a, r.b)).length}/${x.length}`, wide = past(2.5, 99);
  ok('uzaktaki hiçbir şey fark etmez: bit bit aynı', wide.length > 30 && wide.every((r) => same(r.a, r.b)), `koşusu değişen: 2.5 m'den uzakta ${off(wide)}, 1.5-2.5 m ${off(past(1.5, 2.5))}, daha yakında ${off(past(0, 1.5))}`);
  ok('bakmak ve tekrar oynatmak sonucu değiştirmez', close.every((r) => same(r.b, r.bare.b)), `${close.length} sahne iki kez`); console.log(`  en çok kötüleşen ${cm(Math.max(...close.map((r) => (r.b.depth > 0.05 ? r.b.depth - Math.max(0, r.a.depth) : 0))))}, 5 cm'den çok kötüleşen ${close.filter((r) => r.b.depth > 0.05 && r.b.depth - Math.max(0, r.a.depth) > 0.05).length}, 5 cm'den çok iyileşen ${close.filter((r) => r.a.depth > 0.05 && r.a.depth - Math.max(0, r.b.depth) > 0.05).length} | dönüş ${sum(A, (r) => r.turns)} → ${sum(B, (r) => r.turns)}`);
  const hand = all.map((n) => [scene(n, true, false, true), scene(n, false, false, true)]).filter((r): r is [Told, Told] => !!r[0] && !!r[1]); ok('kişinin adamı oklar nereye derse oraya: bit bit aynı', hand.length > 300 && hand.every(([a, b]) => same(a, b)), `${hand.length} dalış, yakınından geçen ${hand.filter(([a]) => a.near < 1.1).length}`);
}

// ------------------------------------------------------------------
console.log('\n3. Bütün maçlar, bilgisayar bilgisayara karşı');
{
  const GAMES = 24, play = (was: boolean) => {
    const r = { steps: 0, dives: 0, men: 0, held: 0, goals: 0, saves: 0, ms: 0, all: 0, ends: [] as string[] }; for (let n = 0; n < GAMES; n++) {
      R = new Rng(40 + n); const s = new Sim({ half: 110, difficulty: [0.45, 0.76, 0.95][n % 3], seed: 5100 + n, human: false, style: STYLES[n % STYLES.length] }, [0.8, 0.8]), res = s.rescue as any, way = was ? () => {} /* what the clock itself takes */ : res.makeWay, moved = new Set<string>(), up = [false, false]; let left = 0;
      res.makeWay = function (g: Pl, p: Pl, to: any) { const { wx, wz } = p, t0 = performance.now(); way.call(this, g, p, to); r.ms += performance.now() - t0; if (p.wx !== wx || p.wz !== wz) { r.held++; moved.add(`${p.id} ${r.dives}`); } };
      s.setPhase('kickoff'); const t0 = performance.now(); while (s.phase !== 'full' && left++ < 60000) { s.step(DT, IDLE); for (const e of s.events) { if (e.e === 'goal') r.goals++; if (e.e === 'save') r.saves++; } s.events.length = 0; for (const t of [0, 1]) { const f = flies(s.gk(t)); if (f && !up[t]) r.dives++; up[t] = f; } if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); r.steps++; }
      r.all += performance.now() - t0; r.men += moved.size; r.ends.push(JSON.stringify([left, ...s.ps.flatMap((q) => [q.x, q.z])]));
    } return r;
  }, a = play(true), b = play(false), per = (r: typeof a) => `gol ${(r.goals / GAMES).toFixed(2)}, kurtarış ${(r.saves / GAMES).toFixed(2)}, dalış ${(r.dives / GAMES).toFixed(2)}`;
  console.log(`  maç başına önce: ${per(a)}\n  maç başına sonra: ${per(b)}\n  baştan sona bit bit aynı kalan maç: ${b.ends.filter((e, i) => e === a.ends[i]).length}/${GAMES}`); ok('nadiren devreye girer', b.held < b.steps * 0.005, `${GAMES} maçta ${b.men} adam, toplam ${(b.held * DT).toFixed(1)} s; ${b.steps} adımın ${b.held} adam-adımı`); const cost = b.ms / b.steps - a.ms / a.steps; ok('adımı yavaşlatmaz', cost < (b.all / b.steps) * 0.02, `adım başına ${(cost * 1000).toFixed(2)} µs, bütün adım ${((b.all / b.steps) * 1000).toFixed(0)} µs`);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
