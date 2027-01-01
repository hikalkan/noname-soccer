// node --experimental-transform-types tools/footpose.ts - the leg that takes a ball out of the air: is every joint of it, on the real bones, where a hip, a knee and an ankle can be, and is the boot at the ball all the same?
// 1. the pass that showed it, picture by picture, with either foot  2. many of them: heights, sides, ways, standing and running, four frame rates  3. how the leg gets up there and down again  4. whole matches. All of it against the game as it was; the exit code is 1 when a limit is broken
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { CUSHION } from '../src/game/cushion.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Trap } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI; let R = new Rng(7), bad = 0; Math.random = () => R.next();
// the real Actors with real bones; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(52)} ${note}`); }, head = (s: string) => console.log(`\n${s}`), pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, most = (a: number[]) => pick(a, 1), least = (a: number[]) => pick(a, 0), cm = (x: number) => (x * 100).toFixed(1), whole = (a: number[], w = 4) => a.map((x) => x.toFixed(0).padStart(w)).join('');
/** The same pictures of the game before a boot followed its shin, taken once with this very tool: degrees beyond the limits, how far his ankle hangs below his knee at the contact (cm), balls with a joint beyond them, hands and gap in cm, frames in which a joint turns faster than 1300°/s and the pace of the quickest 1% and of all, legs that pass through each other, and degrees beyond in whole matches (middle, 95%, 99%, at most) */
const OLD = { seen: 32, hangs: '11.1, 9.7', foot: { over: 270, most: 73, hands: 0.5, gap: '2.0, -5.0, 5.0' }, thigh: { over: 0, most: 0, hands: 30.6, gap: '' }, fast: 143, pace: [1189, 2258], way: 73, legs: 91, match: [31, 137, 149, 149] };

// ---------------------------------------------------------------- joints as a physiotherapist reads them, degrees
/** thigh: up in front, out to his side, turned out round its own length, like thF, thA and thT of pose.ts; knee: bent, and off its hinge; ankle: toes up, sole towards the other leg, toes out */
interface Joints { up: number; out: number; turn: number; knee: number; off: number; toes: number; sole: number; yaw: number }
/** as far as they go in somebody who plays football, both ways */
const CAN: Record<keyof Joints, [number, number]> = { up: [-30, 130], out: [-30, 50], turn: [-45, 60], knee: [-1, 145], off: [-1, 1], toes: [-55, 38], sole: [-25, 38], yaw: [-35, 40] }, NAME: Record<keyof Joints, string> = { up: 'uyluk öne', out: 'uyluk yana', turn: 'uyluk dışa dönük', knee: 'diz bükük', off: 'diz yana kırık', toes: 'bilek yukarı', sole: 'taban içe', yaw: 'burun dışa' }, KEYS = Object.keys(CAN) as (keyof Joints)[];
const joints = (G: Rig, s: string): Joints => {
  const m = s === 'L' ? 1 : -1, euler = (a: string, b: string, o: THREE.EulerOrder) => new THREE.Euler().setFromQuaternion(G.wq[G.idx[a]].clone().invert().multiply(G.wq[G.idx[b]]), o), h = euler('hips', 'thigh' + s, 'XZY'), k = euler('thigh' + s, 'shin' + s, 'XYZ'), a = euler('shin' + s, 'foot' + s, 'YXZ');
  return { up: -h.x * DEG, out: h.z * m * DEG, turn: h.y * m * DEG, knee: k.x * DEG, off: Math.max(Math.abs(k.y), Math.abs(k.z)) * DEG, toes: -a.x * DEG, sole: a.z * m * DEG, yaw: a.y * m * DEG };
};
/** degrees by which the worst of them is further than it goes */
const beyond = (j: Joints) => Math.max(0, ...KEYS.flatMap((k) => [CAN[k][0] - j[k], j[k] - CAN[k][1]]));

// ---------------------------------------------------------------- one ball, one man
/** the pass comes from `far` m, `from` degrees to his left, and T s later it is `y` high and `side` m to the left of him; run = m/s straight on; left = his strong foot; end = which way he looks; hz = pictures per second */
interface Case { y: number; side: number; from: number; T: number; far: number; run: number; left: boolean; end: 1 | -1; hz: number }
/** t = seconds since the contact; j = the leg that takes it; what it is all about seen from his body; hands, legs = m from bone to bone between that leg and his hands, and the other leg; gap = air between ball and boot */
interface Shot { t: number; j: Joints; knee: THREE.Vector3; ankle: THREE.Vector3; ball: THREE.Vector3; hands: number; legs: number; gap: number; q: THREE.Quaternion[] }
interface Film { c: Case; part: Trap['part']; left: boolean; /** where the simulation has the contact, m */ high: number; shots: Shot[] }
type Bone = [THREE.Vector3, THREE.Vector3];
const apart = ([a, b]: Bone, [c, d]: Bone) => { let m = 9; const p = new V3(), q = new V3(), L = new THREE.Line3(c, d); for (let t = 0; t < 1.01; t += 0.1) m = Math.min(m, L.closestPointToPoint(p.lerpVectors(a, b, t), true, q).distanceTo(p)); return m; }, nearest = (A: Bone[], B: Bone[]) => Math.min(...A.flatMap((a) => B.map((b) => apart(a, b))));

function play(c: Case): Film {
  R = new Rng(3); const s: any = new Sim({ half: 6000, difficulty: 0.76, seed: 11, human: true, style: STYLES[1] }, [0.8, 0.8]), S: Sim = s, p = S.ps[9], b = S.ball, I = newInput(); S.dir = [c.end, -c.end] as any; S.setPhase('play'); S.set = null; S.tick = 4; S.now = S.sinceKick = 1; for (const q of S.ps) { S.resetTo(q); q.off = !!q.idx && q !== p; q.x = c.end * (q.team ? 44 : -44); q.z = 0; }
  const f = (Math.PI / 2) * c.end, a = f + c.from / DEG, X = c.end * c.run * c.T * 0.5, x = X + Math.cos(a) * c.side, z = -Math.sin(a) * c.side; p.left = c.left; Object.assign(p, { x: X - c.end * c.run * c.T, z: 0, vx: c.end * c.run, vz: 0, face: f }); S.ctrl = p; I.mx = c.run ? c.end : 0;
  Object.assign(b, { owner: null, x: x + Math.sin(a) * c.far, y: 0.6, z: z + Math.cos(a) * c.far, last: S.ps[7], lastTeam: 0, target: p }); s.launch(x, c.y, z, c.T); S.lastPassFrom = null; const A: any = new Actors(S, TEAM, TEAM), body = A.a[p.id], G: Rig = body.view.rig, sc = body.view.root.scale; A.sync(true);
  const o: Film = { c, part: 'foot', left: false, high: 0, shots: [] }; let acc = 0, since = -1; for (let i = 1; i <= 1.3 * c.hz; i++) {
    acc += 1 / c.hz; while (acc >= DT - 1e-9) { acc -= DT; A.prev(); S.step(DT, I); S.events.length = 0; if (since >= 0) since += DT; else if (p.trap?.done) { since = 0; Object.assign(o, { part: p.trap.part, left: p.trap.left, high: b.y }); } }
    const k = Math.min(1, acc / DT), T = p.trap; A.update(1 / c.hz, k, CAM, i / c.hz, 900); if (!T) { if (since > 0) break; continue; }
    const n = T.left ? 'L' : 'R', m = T.left ? 'R' : 'L', w = (q: string) => G.wp[G.idx[q]], bone = (u: string, v: string): Bone => [w(u), w(v)], at = (q: string, y: number, z: number) => new V3(0, y, z).applyQuaternion(G.wq[G.idx[q]]).add(w(q)), ball = A.ball.clone().sub(body.view.root.position).applyAxisAngle(new V3(0, 1, 0), -body.view.root.rotation.y).divide(sc);
    const leg = (q: string) => [bone('thigh' + q, 'shin' + q), bone('shin' + q, 'foot' + q)], boot = [at('foot' + n, -0.045, -0.045), at('foot' + n, -0.02, 0.03), at('toe' + n, 0.012, 0), at('toe' + n, 0.01, 0.065)];
    o.shots.push({ t: since < 0 ? -T.dt - (1 - k) * DT : since + (k - 1) * DT, j: joints(G, n), knee: w('shin' + n).clone(), ankle: w('foot' + n).clone(), ball, hands: nearest([bone('foreL', 'handL'), bone('foreR', 'handR')], leg(n)), legs: nearest([leg(n)[1]], leg(m)), gap: nearest([[ball, ball]], [[boot[0], boot[1]], [boot[1], boot[2]], [boot[2], boot[3]]]) - 0.05 - F.BALL / sc.x, q: ['thigh', 'shin', 'foot'].map((q) => G.list[G.idx[q + n]].quaternion.clone()) });
  }
  return o;
}
/** the leg is there for the ball: from a tenth of a second before the contact until it goes down again */
const busy = (f: Film) => f.shots.filter((q) => q.t > -0.1 && q.t < 0.2), worst = (f: Film) => most(busy(f).map((q) => beyond(q.j))), contact = (f: Film) => f.shots.find((q) => q.t > -1e-3)!;

// ---------------------------------------------------------------- 1
head('1. GÖRÜLEN PAS  (6 m\'den tam önden, 4 cm yandan, 0.6 m\'den 0.48 m\'ye 0.5 s; duran insan)');
{ const SEEN: Case = { y: 0.48, side: 0.04, from: 0, T: 0.5, far: 6, run: 0, left: false, end: 1, hz: 60 }, two = [SEEN, { ...SEEN, side: -0.04, left: true }].map(play); for (const f of two) {
    console.log(`  ${f.left ? 'sol' : 'sağ'} ayak, temas ${f.high.toFixed(2)} m\n      s     uyluk öne yana dönük  diz  bilek yukarı içe dışa   diz sol/yük/ön cm   bilek            top`);
    for (const q of busy(f).filter((_, i) => i % 3 === 0)) console.log(`  ${q.t.toFixed(2).padStart(5)}  ${whole([q.j.up, q.j.out, q.j.turn], 7)}  ${whole([q.j.knee], 4)}  ${whole([q.j.toes, q.j.sole, q.j.yaw], 6)}     ${[q.knee, q.ankle, q.ball].map((v) => whole(v.toArray().map((x) => x * 100), 5)).join('  ')}`);
    const hangs = contact(f).knee.y - contact(f).ankle.y, hands = least(busy(f).map((q) => q.hands)), legs = least(busy(f).map((q) => q.legs)); ok('kalça, diz ve bilek gidebildiği yerde', worst(f) === 0, `sınırı aşan en çok ${worst(f).toFixed(0)}° (eski ${OLD.seen}°)`);
    ok('temasta baldır dizden aşağı sarkar', hangs > 0.2, `bilek ${cm(hangs)} cm aşağıda (eski ${OLD.hangs})`); ok('eller dizden, bacak öbür bacaktan uzak', hands > 0.15 && legs > 0.13, `${cm(hands)} ve ${cm(legs)} cm`); ok('krampon topta', Math.abs(contact(f).gap) < 0.04, `${cm(contact(f).gap)} cm`);
  }
  const [a, b] = two.map((f) => contact(f).j), off = most(KEYS.map((k) => Math.abs(a[k] - b[k]))); ok('iki ayak birbirinin aynası', off < 8, `temasta fark en çok ${off.toFixed(1)}°`); }

// ---------------------------------------------------------------- 2
const CASES: Case[] = []; for (const y of [0.3, 0.38, 0.48, 0.58, 0.7, 0.85]) for (const side of [-0.3, -0.12, 0.04, 0.2, 0.35]) for (const [from, run, T] of [[0, 0, 0.5], [0, 0, 0.38], [40, 0, 0.5], [-40, 0, 0.45], [0, 4, 0.5], [20, 6, 0.45], [-75, 0, 0.5]]) for (const left of [false, true]) { const n = CASES.length >> 1; CASES.push({ y, side: left ? -side : side, from: left ? -from : from, T, far: 6, run, left, end: n % 2 ? 1 : -1, hz: [60, 30, 144, 75][n % 4] }); }
const films = CASES.map(play).filter((f) => f.shots.some((q) => q.t > 0.1)), LEGS = ['foot', 'thigh'] as const;
head(`2. SINIRLAR  (${CASES.length} havadan top: iki ayak, dört kare hızı, dururken ve koşarken)`);
for (const part of LEGS) {
  const L = films.filter((f) => f.part === part), all = L.flatMap(busy), w = L.map(worst), was = OLD[part], n = part === 'foot' ? 'ayak' : 'uyluk', hands = least(all.map((q) => q.hands)), gaps = L.map((f) => contact(f).gap), over = w.filter((x) => x > 0).length;
  console.log(`  ${n}: ${L.length} top, temas ${least(L.map((f) => f.high)).toFixed(2)} … ${most(L.map((f) => f.high)).toFixed(2)} m\n    derece              en az  orta   %95  en çok     gidebildiği`); for (const k of KEYS) { const a = all.map((q) => q.j[k]); console.log(`    ${NAME[k].padEnd(18)}${whole([0, 0.5, 0.95, 1].map((u) => pick(a, u)), 7)}      ${CAN[k].join(' … ')}`); }
  ok(`${n}: her eklem gidebildiği yerde`, over <= L.length * 0.02 && most(w) < 5, `aşan ${over}/${L.length}, en çok ${most(w).toFixed(0)}° (eski ${was.over}, en çok ${was.most}°)`); ok(`${n}: el dizin içinden geçmez`, hands > 0.12, `en yakın ${cm(hands)} cm (eski ${was.hands})`);
  if (part === 'foot') { const [mid, low, high] = [0.5, 0.05, 0.95].map((u) => pick(gaps, u)); ok('ayak: krampon yine topta', Math.abs(mid) < 0.03 && low > -0.06 && high < 0.055, `orta, %5, %95: ${[mid, low, high].map(cm).join(', ')} cm (eski ${was.gap})`); }
}

// ---------------------------------------------------------------- 3
head('3. YOLDA  (bacak kalkarken ve inerken)');
{ const pace = films.flatMap((f) => f.shots.slice(1).map((q, i) => most(q.q.map((x, n) => x.angleTo(f.shots[i].q[n]))) * DEG * f.c.hz)), way = most(films.flatMap((f) => f.shots.filter((q) => q.t > -0.16 && q.t < 0.24).map((q) => beyond(q.j)))), legs = films.filter((f) => least(busy(f).map((q) => q.legs)) < 0.09).length, fast = pace.filter((x) => x > 1300).length;
  ok('eklemler eskisinden sakin', pick(pace, 0.99) <= OLD.pace[0] && fast <= OLD.fast, `1300°/s üstü ${fast} kare (eski ${OLD.fast}), %99 ${pick(pace, 0.99).toFixed(0)}, en çok ${most(pace).toFixed(0)}°/s (eski ${OLD.pace.join(', ')})`); ok('yolda da kırılmaz', way < 15, `sınırı aşan en çok ${way.toFixed(0)}° (eski ${OLD.way}°)`); ok('bacaklar eskisinden seyrek birbirine girer', legs <= OLD.legs, `${legs}/${films.length} (eski ${OLD.legs})`); }

// ---------------------------------------------------------------- 4
head('4. ÇİZİLEN MAÇLAR  (üç cpu maçı, ayakla havadan alınan her top)');
{ const a: number[] = []; let n = 0; for (const seed of [301, 302, 303]) {
    R = new Rng(5); const s: any = new Sim({ half: 110, difficulty: 0.76, seed, human: false, style: STYLES[2] }, [0.8, 0.8]), S: Sim = s, I = newInput(); S.setPhase('kickoff'); const A: any = new Actors(S, TEAM, TEAM), had = new Set<Trap>(); A.sync(true);
    for (let i = 0; i < 60 * 260 && S.phase !== 'full' && !S.so; i++) {
      A.prev(); S.step(DT, I); S.events.length = 0; A.update(DT, 1, CAM, i * DT, 900); for (const { id, trap: T } of S.ps) if (T?.done && T.part === 'foot' && T.y > CUSHION.LOW && T.dt > -0.2) { a.push(beyond(joints(A.a[id].view.rig, T.left ? 'L' : 'R'))); if (!had.has(T)) { had.add(T); n++; } }
      if (S.phase === 'goal' && S.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') s.nextHalf();
    }
  }
  const q = [0.5, 0.95, 0.99, 1].map((u) => pick(a, u)); ok('maçta da gidebildiği yerde', q[0] === 0 && q[1] < 25, `${n} top, ${a.length} kare; sınırı aşan orta, %95, %99, en çok:${whole(q)}° (eski${whole(OLD.match)}°)`); }
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
