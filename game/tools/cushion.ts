// node --experimental-transform-types tools/cushion.ts - a ball out of the air is taken down: chest, thigh or boot against the ball on the real bones and the real skin, and what becomes of it until it lies at his feet
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng, wrapPi } from '../src/core/math.ts';
import { CUSHION } from '../src/game/cushion.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl, type Trap } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot; let R = new Rng(7), bad = 0; Math.random = () => R.next();
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
// the real Actors with real bones; only the shaders and the canvas are left out
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); }, head = (s: string) => console.log(`\n${s}`);
const pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), cm = (x: number) => (x * 100).toFixed(1), three = (a: number[], u: number[]) => u.map((q) => (pick(a, q) * 100).toFixed(0).padStart(4)).join('');

// ---------------------------------------------------------------- his skin, sorted by what it belongs to
const BIN = readFileSync(new URL('../public/assets/player.bin', import.meta.url)), M = PACK.player, buf = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length) as ArrayBuffer, BONE: string[] = M.bones.map((b: any) => b.n), REST = M.bones.map((b: any) => new V3(...(b.j as [number, number, number])));
const at = (n: string) => M['lod0.' + n], POS = new Float32Array(buf, at('position').o, at('position').n * 3), SI = new Uint8Array(buf, at('skinIndex').o, at('skinIndex').n * 4), SW = new Uint8Array(buf, at('skinWeight').o, at('skinWeight').n * 4), PART: Record<string, number[]> = {};
/** what of him a bone moves, and the joints next to which that skin lies */
const HOLDS: Record<string, string[]> = { trunk: ['hips', 'chest', 'neck'], head: ['head'], armL: ['armL', 'foreL', 'handL'], armR: ['armR', 'foreR', 'handR'], thighL: ['thighL', 'shinL'], thighR: ['thighR', 'shinR'], shinL: ['shinL', 'footL'], shinR: ['shinR', 'footR'], footL: ['footL'], footR: ['footR'] };
for (let i = 0; i < POS.length / 3; i++) { let k = 0; for (let j = 1; j < 4; j++) if (SW[i * 4 + j] > SW[i * 4 + k]) k = j; const n = BONE[SI[i * 4 + k]], p = /^(hips|spine|chest|clav)/.test(n) ? 'trunk' : /^(head|neck)$/.test(n) ? 'head' : /^(arm|fore|hand)/.test(n) ? 'arm' + n.at(-1) : n.replace('toe', 'foot'); (PART[p] ??= []).push(i); }
const UP = new V3(0, 1, 0), t1 = new V3(), t2 = new V3(), t3 = new V3();
const skin = (a: any, i: number, o: THREE.Vector3) => { const G: Rig = a.view.rig, r = a.view.root; o.set(0, 0, 0); for (let k = 0; k < 4; k++) { const w = SW[i * 4 + k] / 255, b = SI[i * 4 + k]; if (w) o.addScaledVector(t1.set(POS[i * 3], POS[i * 3 + 1], POS[i * 3 + 2]).sub(REST[b]).applyQuaternion(G.wq[b]).add(G.wp[b]), w); } return o.multiply(r.scale).applyAxisAngle(UP, r.rotation.y).add(r.position); };
/** air between a part of him and the ball, below 0 = inside it; 9 = nowhere near */
const air = (A: any, a: any, part: string, ball: THREE.Vector3) => { if (HOLDS[part].every((n) => A.joint(a, a.view.rig.idx[n], t3).distanceTo(ball) > 0.8)) return 9; let m = 99; for (const i of PART[part]) m = Math.min(m, skin(a, i, t2).distanceToSquared(ball)); return Math.sqrt(m) - F.BALL; };
const around = (A: any, a: any) => Object.fromEntries(Object.keys(PART).map((n) => [n, air(A, a, n, A.ball)]));

// ---------------------------------------------------------------- one ball, one man
type Word = Trap['part'];
interface Case { /** how high and how fast it gets to him */ y: number; v: number; /** where it comes from, degrees to his own left, 0 = he looks at it */ from: number; /** m it passes beside the middle of him */ side: number; /** m/s he runs, straight on */ run: number; who: 'insan' | 'cpu'; /** arrow, degrees to his own left; null = none */ way: number | null; sprint: boolean; /** which goal he plays at */ end: 1 | -1; /** pictures per second */ hz: number; n: number; /** from so far away, m; 12 if not given */ far?: number; /** it bounces so many metres in front of him; `v` is its pace up to there */ hop?: number }
/** t = seconds since the contact, k = air by part, at = where the part that takes it is */
interface Shot { t: number; ball: THREE.Vector3; root: THREE.Vector3; k: Record<string, number>; at: THREE.Vector3 }
interface Film { c: Case; shots: Shot[]; /** what the simulation says about the contact */ hit: null | { T: number; part: Word; left: boolean; y: number; d: number; /** the ball seen from him, degrees */ turn: number; /** how fast it came, and which way, unit vector */ v: number; ux: number; uz: number }; /** every step of the simulation */ steps: string[]; /** still his after a second */ kept: boolean }
const print = (s: Sim) => { let h = 2166136261; const add = (x: number) => { h = Math.imul(h ^ (Math.round(x * 1e6) | 0), 16777619) >>> 0; }; for (const p of s.ps) [p.x, p.z, p.face, p.t].forEach(add); [s.ball.x, s.ball.y, s.ball.z, s.ball.vx, s.rng.s].forEach(add); return h.toString(36); };
/** the joint that shows how a part gives way */
const JOINT = { chest: ['chest', 0, 0.06, 0.1], thigh: ['shin', 0, 0.06, 0.03], foot: ['foot', 0, -0.02, 0.05] } as const;
/** a pitch with one man on it and the ball on its way to him, nobody else near */
const pitch = (seed: number, human: boolean, end: number, near: (q: Pl) => boolean) => { const s: any = new Sim({ half: 6000, difficulty: 0.76, seed, human, style: STYLES[1] }, [0.8, 0.8]), S: Sim = s; S.dir = [end, -end] as any; S.setPhase('play'); S.set = null; S.tick = 4; S.now = S.sinceKick = 1; for (const q of S.ps) { S.resetTo(q); if (q.idx) q.off = !near(q); } S.refs.forEach((r) => { r.z = 45; }); /* nor a referee in its way */ return { s, S, p: S.ps[9], b: S.ball }; };

function play(c: Case, drawn = true): Film {
  R = new Rng(40 + c.n); const { s, S, p, b } = pitch(900 + c.n, c.who === 'insan', c.end, (q) => [9, 2, 6].includes(q.idx)), I = newInput(); for (const q of S.ps) { q.x = c.end * (q.team ? 44 : -44) * (q.idx ? 0.6 : 1); q.z = q.idx ? c.end * (q.idx === 2 ? 26 : -26) : 0; }
  const f0 = (Math.PI / 2) * c.end, fx = c.end, far = c.far ?? 12, T = far / c.v, a = f0 + c.from / DEG, hop = c.hop ?? 0; Object.assign(p, { x: -fx * c.run * T * 0.5, z: ((c.n % 3) * 4 - 4) * c.end, face: f0, vx: fx * c.run, vz: 0 }); if (S.cfg.human) S.ctrl = p;
  const X = p.x + fx * c.run * T + Math.cos(a) * c.side, Z = p.z - Math.sin(a) * c.side; Object.assign(b, { owner: null, x: X + Math.sin(a) * far, z: Z + Math.cos(a) * far, y: hop ? 2.2 : 0.6, last: S.ps[7], lastTeam: 0, target: p }); s.launch(X + Math.sin(a) * hop, hop ? F.BALL : c.y, Z + Math.cos(a) * hop, (T * (far - hop)) / far); S.lastPassFrom = null;
  const A: any = drawn ? new Actors(S, TEAM, TEAM) : null, f: Film = { c, shots: [], hit: null, steps: [], kept: true }, gain = s.gain.bind(s); A?.sync(true);
  s.gain = (q: Pl, force?: boolean) => {
    if (q === p && !f.hit) { const v = hyp(b.vx, b.vz) || 1, dx = b.x - p.x, dz = b.z - p.z; f.hit = { T: S.now, part: p.trap?.part ?? 'foot', left: !!p.trap?.left, y: b.y, d: hyp(dx, dz), turn: DEG * wrapPi(Math.atan2(dx, dz) - p.face), v: hyp(b.vx - p.vx, b.vy, b.vz - p.vz), ux: b.vx / v, uz: b.vz / v }; } gain(q, force);
  };
  let acc = 0; for (let i = 0; i < 4 * c.hz; i++) {
    acc += 1 / c.hz; while (acc >= DT - 1e-9) { acc -= DT; A?.prev(); const w = c.way === null ? null : f0 + c.way / DEG; I.mx = w === null ? 0 : Math.sin(w); I.mz = w === null ? 0 : Math.cos(w); I.sprint = c.sprint; S.step(DT, I); S.events.length = 0; f.steps.push(print(S)); }
    const now = S.now - DT + Math.min(DT, acc), H = f.hit, since = H ? now - H.T : -1; if (A) {
      A.update(1 / c.hz, Math.min(1, acc / DT), CAM, i / c.hz, 900); if (since < 0.75 && hyp(A.ball.x - p.x, A.ball.z - p.z) < 1.6) { const e = A.a[p.id], [j, x, y, z] = JOINT[H?.part ?? p.trap?.part ?? 'foot'], sd = (H ? H.left : p.trap?.left) ? 'L' : 'R'; f.shots.push({ t: now, ball: A.ball.clone(), root: e.view.root.position.clone(), k: around(A, e), at: A.joint(e, e.view.rig.idx[j === 'chest' ? j : j + sd], new V3(), x, y, z) }); }
    }
    if (since > 1) break;
  }
  for (const q of f.shots) q.t -= f.hit?.T ?? 0; f.kept = b.owner === p; return f;
}

// ---------------------------------------------------------------- what the pictures say
const claims = (part: Word, left: boolean) => { const s = left ? 'L' : 'R'; return part === 'chest' ? ['trunk'] : part === 'thigh' ? ['thigh' + s, 'shin' + s] : ['foot' + s, 'shin' + s]; }, least = (k: Record<string, number>, parts = Object.keys(k)) => Math.min(...parts.map((n) => k[n])), mine = (f: Film, q: Shot) => least(q.k, claims(f.hit!.part, f.hit!.left));
/** the picture of the contact: air between the ball and the part he takes it with */
const gap = (f: Film) => { const q = f.shots.find((x) => x.t > -1e-3); return q ? mine(f, q) : 9; };
/** seconds from the contact in the simulation to the first picture in which that part has the ball; 9 = in none of them */
const lag = (f: Film) => f.shots.find((q) => q.t > -0.2 && q.t < 0.2 && mine(f, q) < 0.05)?.t ?? 9;
/** seconds until it is down on the turf */
const down = (f: Film) => f.shots.find((q) => q.t > 0 && q.ball.y < F.BALL + 0.04)?.t ?? 9;
/** the deepest the ball gets into him while it is in the air, and into what */
const deep = (f: Film) => { let m = 9, s = ''; const end = down(f); for (const q of f.shots) if (q.t > -0.3 && q.t < end && (q.t < 0 || q.ball.y > 0.3)) for (const n in q.k) if (q.k[n] < m) { m = q.k[n]; s = n.replace(/[LR]$/, ''); } return { m, s }; };
/** how far that part goes along with the ball after the contact, seen from his feet */
const give = (f: Film) => { const i = f.shots.findIndex((x) => x.t > -1e-3), a = f.shots[i], H = f.hit!; let m = 0; for (const q of f.shots.slice(i)) if (q.t < 0.22) { const dx = q.at.x - q.root.x - a.at.x + a.root.x, dz = q.at.z - q.root.z - a.at.z + a.root.z; m = Math.max(m, H.part === 'chest' ? dx * H.ux + dz * H.uz : a.at.y - q.at.y); } return m; };
/** m/s by which the ball changes its way in the air with nothing of him near it */
const pull = (f: Film) => { let m = 0; const L = f.shots.filter((q) => q.t > 0.02); for (let i = 2; i < L.length && L[i].ball.y > 0.3; i++) { const [a, b, c] = [L[i - 2], L[i - 1], L[i]], u = b.t - a.t, w = c.t - b.t; if (u > 1e-6 && w > 1e-6 && least(b.k) > 0.06) m += hyp((c.ball.x - b.ball.x) / w - (b.ball.x - a.ball.x) / u, (c.ball.z - b.ball.z) / w - (b.ball.z - a.ball.z) / u); } return m; };
/** m the ball goes further from one picture to the next than it could at the pace it came with */
const leap = (f: Film) => { let m = 0; for (let i = 1; i < f.shots.length; i++) { const a = f.shots[i - 1], b = f.shots[i]; if (b.t > -0.1 && b.t < 0.7) m = Math.max(m, a.ball.distanceTo(b.ball) - (f.hit!.v + f.c.run + 3) * Math.max(b.t - a.t, 1 / f.c.hz)); } return m; };

const CASES: Case[] = []; { const add = (c: Omit<Case, 'who' | 'way' | 'end' | 'hz' | 'n' | 'sprint'>, end: number, hz: number, sprint: boolean) => { const n = CASES.length, who = n % 4 === 3 ? 'cpu' : 'insan'; CASES.push({ ...c, who, way: who === 'cpu' ? null : [null, 0, 90, -90, 180, 45, null][n % 7], sprint, end: end % 2 ? 1 : -1, hz: [60, 30, 144, 75][hz % 4], n }); };
  for (const y of [0.35, 0.55, 0.7, 0.9, 1.1, 1.25, 1.38]) for (const v of [7, 10, 14]) for (const from of [0, 35, -35, 90, -120, 180]) { const n = CASES.length; add({ y, v, from, side: [0, 0.2, -0.2, 0.4, -0.4][n % 5], run: [0, 0, 4, 7][(n >> 1) % 4] }, n, n, n % 3 === 0); }
  // flat and hard, or up from the turf: these he has to take with thigh and boot
  for (const [far, y, v, hop] of [[6, 0.45, 13, 0], [6, 0.6, 13, 0], [6, 0.75, 13, 0], [6, 0.9, 13, 0], [7, 0.5, 18, 0], [7, 0.65, 18, 0], [7, 0.85, 18, 0], [9, 0, 11, 2.2], [9, 0, 11, 3.2], [9, 0, 15, 2.6]]) for (const from of [0, 30, -30, 75]) for (const side of [0, 0.25, -0.25]) { const n = CASES.length; add({ y, v, from, side, far, hop, run: [0, 3, 6][n % 3] }, n >> 1, n >> 2, n % 5 === 0); } }
/** The same pictures of the game as it was before `src/game/cushion.ts`, taken once with this very tool: a picture of the past cannot be drawn again. Air at the contact in the middle, 95% and at most, the deepest in the middle, how far he gives with it (cm), m/s it is pulled in the air (95%) */
const OLD: Record<Word, { gap: [number, number, number]; deep: number; give: number; pull: number }> = { chest: { gap: [10, 33, 43], deep: -9, give: 0, pull: 10.3 }, thigh: { gap: [-8, 9, 12], deep: -11, give: 35, pull: 5.6 }, foot: { gap: [-7, 10, 22], deep: -10, give: 28, pull: 6.1 } };
/** the game as it was, as far as the simulation goes: nothing is taken out of the air any more, the reach is the old one */
const past = <T>(run: () => T): T => { const now = structuredClone(CUSHION); Object.assign(CUSHION, { LOW: 99, FAR: 99, THIGH: 0.58, CHEST: 1.02, OUT: { chest: 0.25, thigh: 0.35, foot: 0.36 }, MISSES: { chest: 9, thigh: 9, foot: 9 } }); try { return run(); } finally { Object.assign(CUSHION, now); } };

const films = CASES.map((c) => play(c)), taken = films.filter((f) => f.hit && f.shots.some((q) => q.t > 0.3)), of = (part: Word) => taken.filter((f) => f.hit!.part === part), PARTS: Word[] = ['chest', 'thigh', 'foot'], NAME = { chest: 'göğüs', thigh: 'diz', foot: 'ayak' };
head(`1. TEMAS  (${CASES.length} havadan top: dört yönden ve arkadan, 7-18 m/s, dururken ve koşarken, dört kare hızı; ${films.reduce((n, f) => n + f.shots.length, 0)} kare, topla ten arası cm, eksi = içinde)`);
console.log('                    n   boşluk orta %95 en çok   en derin orta %5 en çok   esneme   havada çekim %95');
for (const part of PARTS) { const L = of(part), O = OLD[part]; console.log(`  ${NAME[part].padEnd(6)} eski        ${O.gap.map((x) => String(x).padStart(4)).join('')}               ${String(O.deep).padStart(4)}                   ${String(O.give).padStart(4)}          ${O.pull.toFixed(1)} m/s`); console.log(`         yeni  ${String(L.length).padStart(4)}  ${three(L.map(gap), [0.5, 0.95, 1])}               ${three(L.map((f) => deep(f).m), [0.5, 0.05, 0])}           ${three(L.map(give), [0.5])}          ${pick(L.map(pull), 0.95).toFixed(1)} m/s`); }
{ const note = (g: (p: Word) => string) => PARTS.map((p) => `${NAME[p]} ${g(p)}`).join(', '), gaps = (p: Word) => of(p).map(gap), sink = (p: Word) => 100 * pick(of(p).map((f) => deep(f).m), 0.5), limit = { chest: 7, thigh: 9, foot: 8 };
  ok('hepsi alınır', taken.length === CASES.length, `${taken.length}/${CASES.length}`);
  ok('temas anında top o parçanın teninde', PARTS.every((p) => Math.abs(pick(gaps(p), 0.5)) < 0.045 && pick(gaps(p), 0.95) * 100 < limit[p]), note((p) => `${cm(pick(gaps(p), 0.5))} / ${cm(pick(gaps(p), 0.95))} cm`));
  ok('çoğu eskisinden daha az gömülür', PARTS.every((p) => sink(p) - OLD[p].deep >= 5), note((p) => `${OLD[p].deep} -> ${sink(p).toFixed(0)} cm`)); { const n = (d: number) => taken.filter((f) => deep(f).m < d).length, by: Record<string, number> = {}; for (const f of taken) if (deep(f).m < -0.08) { const s = deep(f).s; by[s] = (by[s] ?? 0) + 1; } console.log(`       hâlâ gömülen: ${n(-0.05)}/${taken.length} topta 5 cm'den, ${n(-0.08)} topta 8 cm'den derin (${Object.entries(by).map(([k, x]) => `${k} ${x}`).join(', ')})`); }
  const L = taken.map(lag), near = L.filter((x) => Math.abs(x) <= 0.05).length; ok('görüntüdeki temas simülasyondakiyle aynı anda (3 adım)', near / L.length > 0.9, `${near}/${L.length}, orta ${(1000 * pick(L.filter((x) => x < 9), 0.5)).toFixed(0)} ms`);
  ok('havada mıknatıs yok: top yalnız dokununca yön değiştirir', PARTS.every((p) => pick(of(p).map(pull), 0.95) < 0.65 * OLD[p].pull), note((p) => `${OLD[p].pull.toFixed(1)} -> ${pick(of(p).map(pull), 0.95).toFixed(1)} m/s`)); ok('top bir kareden öbürüne sıçramaz', Math.max(...taken.map(leap)) < 0.06, `en çok ${cm(Math.max(...taken.map(leap)))} cm`);
  ok('top havadan görünerek iner', PARTS.every((p) => pick(of(p).filter((f) => f.hit!.y > CUSHION.LOW).map(down), 0.1) > 0.15), note((p) => `${pick(of(p).map(down), 0.5).toFixed(2)} s`)); }

head('2. AÇI, HIZ, İNSAN VE CPU');
{ const legs = taken.filter((f) => f.hit!.part !== 'chest'), turn = Math.max(...legs.map((f) => Math.abs(f.hit!.turn))), group = (name: string, g: (f: Film) => boolean) => { const L = taken.filter(g), x = L.map(gap); return { name, n: L.length, mid: pick(x, 0.5), most: pick(x, 0.95), kept: L.filter((f) => f.kept).length / (L.length || 1) }; };
  ok('ayak ve diz arkasındaki topa uzanmaz', turn < 100, `bakışından en çok ${turn.toFixed(0)}°`); const G = [group('insan', (f) => f.c.who === 'insan'), group('cpu', (f) => f.c.who === 'cpu'), group('hızlı pas (13+ m/s)', (f) => f.c.v >= 13), group('dururken', (f) => !f.c.run), group('koşarken', (f) => f.c.run > 5), ...[30, 60, 75, 144].map((hz) => group(`${hz} kare`, (f) => f.c.hz === hz))];
  for (const g of G) ok(`${g.name}: temas yerinde, top onda kalır`, Math.abs(g.mid) < 0.045 && g.most < 0.1 && g.kept > 0.93, `${g.n} top, ${cm(g.mid)} / ${cm(g.most)} cm, bir saniye sonra %${(100 * g.kept).toFixed(0)}`);
  const before = past(() => CASES.map((c) => play(c, false))), kept = (L: Film[]) => (100 * L.filter((f) => f.kept).length) / L.length; ok('eskisi kadar güvenli', kept(films) >= kept(before) - 2, `bir saniye sonra onda: %${kept(before).toFixed(0)} -> %${kept(films).toFixed(0)}`); }

head('3. İKİ KALE, KARE HIZI');
{ const some = CASES.filter((c) => c.n % 13 === 0), ends = some.map((c) => [1, -1].map((end) => play({ ...c, end: end as 1 | -1, who: 'insan' }))), off = ends.map(([a, b]) => (a.hit?.part === b.hit?.part ? Math.abs(gap(a) - gap(b)) : 9)); ok('iki kaleye de aynı kontrol, aynı temas', Math.max(...off) < 0.01, `${some.length} top, fark en çok ${cm(Math.max(...off))} cm`);
  let same = 0, all = 0, wide = 0; for (const c of some) { const ref = play(c, false).steps, L = [30, 60, 75, 144].map((hz) => play({ ...c, hz })); for (const f of L) { all++; if (f.steps.every((x, i) => i >= ref.length || x === ref[i])) same++; } const g = L.map(gap); wide = Math.max(wide, Math.max(...g) - Math.min(...g)); } ok('simülasyon çizimden ve kare hızından bağımsız', same === all, `${same}/${all} aynı adımlar, temasın görüntüsü en çok ${cm(wide)} cm değişir`); }

head('4. BEKLEYEN TUŞ  (top gelirken basılan pas, şut, hava pası; beş yöne)');
{ const L: { a: number; first: boolean; heel: boolean }[] = []; let n = 0; for (const btn of ['pass', 'shoot', 'lob'] as const) for (const [y, v] of [[0.13, 14], [0.13, 20], [0.3, 10], [0.3, 15], [0.7, 10], [0.7, 15], [1.3, 10], [1.3, 15]]) for (const way of [0, 60, 120, 180, -90]) {
    const end = n % 2 ? 1 : -1, f0 = (Math.PI / 2) * end, { s, S, p, b } = pitch(70 + n++, true, end, (q) => q.team === 0 && [9, 7, 8, 10].includes(q.idx)), I = newInput(); for (const q of S.ps) { q.x = q.idx ? end * [14, -12, 6][q.idx % 3] : end * (q.team ? 44 : -44); q.z = q.idx ? [0, 10, -14][q.idx % 3] : 0; }
    Object.assign(p, { x: end * 18, z: 0, face: f0, vx: 0, vz: 0 }); S.ctrl = p; Object.assign(b, { owner: null, x: p.x + end * 9, z: 0, y: y < 0.2 ? F.BALL : 0.6, last: S.ps[7], lastTeam: 0, target: p }); if (y < 0.2) Object.assign(b, { vx: -end * v, vy: 0, vz: 0 }); else s.launch(p.x, y, 0, 9 / v); let hit = false; const emit = S.emit.bind(S); s.emit = (e: any) => { if (e.e === 'kick' && e.p === p && !hit) { hit = true; L.push({ a: DEG * Math.abs(wrapPi(Math.atan2(b.vx, b.vz) - p.face)), first: !!p.kick?.first, heel: !!p.kick?.heel }); } emit(e); };
    for (let i = 0; i < 150 && !hit; i++) { const w = f0 + way / DEG, q = I[btn], on = i > 14 && i < 26; I.mx = Math.sin(w); I.mz = Math.cos(w); q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? q.t + DT : 0; q.down = on; S.step(DT, I); q.pressed = q.released = false; S.events.length = 0; }
  }
  const worst = (g: (q: (typeof L)[0]) => boolean) => Math.max(0, ...L.filter((q) => !q.heel && g(q)).map((q) => q.a)), F1 = L.filter((q) => q.first).length; ok('hiçbir basış yutulmaz', L.length === n, `${L.length}/${n}`); ok('gelişine vurulan da, indirip vurulan da bakışından uzağa gitmez', F1 > 0 && worst(() => true) <= 100, `${F1} gelişine en çok ${worst((q) => q.first).toFixed(0)}°, ${L.length - F1} sonradan ${worst((q) => !q.first).toFixed(0)}°, topuk ${L.filter((q) => q.heel).length}`); }

head('5. ÇİZİLEN MAÇLAR  (havadan alınan her top)');
{ W.window = globalThis; const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'); for (const [human, seed] of [[true, 500], [true, 501], [false, 301], [false, 302]] as const) {
    R = new Rng(5); const s: any = new Sim({ half: 110, difficulty: 0.76, seed, human, style: STYLES[human ? 1 : 2] }, [0.8, 0.8]), S: Sim = s, I = newInput(), G: any = (W.__game = { S, ctl: {} }); (0, eval)(BOT); S.setPhase('kickoff'); const A: any = new Actors(S, TEAM, TEAM), gain = s.gain.bind(s); A.sync(true); const g: number[] = [], d: number[] = [], n: Record<string, number> = {}, /** so many steps he has seen it coming */ ready = new Map<Pl, number>(), jolts: number[] = []; let w: null | { p: Pl; part: Word; left: boolean; m: number; seen: boolean } = null;
    s.gain = (p: Pl, force?: boolean) => { const high = p.idx && !force && S.ball.y > CUSHION.LOW && p.state === 'move'; gain(p, force); if (high && p.trap) w = { p, part: p.trap.part, left: p.trap.left, m: 9, seen: false }; };
    for (let i = 0; i < 60 * 260 && S.phase !== 'full' && !S.so; i++) {
      A.prev(); if (human) G.ctl.bot(I); S.step(DT, I); for (const k of ['pass', 'through', 'shoot', 'lob', 'tackle', 'slide', 'change'] as const) I[k].pressed = I[k].released = false; S.events.length = 0; A.update(DT, 1, CAM, i * DT, 900); for (const p of S.ps) if (!p.trap) ready.set(p, 0); else if (!p.trap.done) ready.set(p, (ready.get(p) ?? 0) + 1);
      if (w) { const k = around(A, A.a[w.p.id]); if (!w.seen) { w.seen = true; n[w.part] = (n[w.part] ?? 0) + 1; (ready.get(w.p)! < 6 ? jolts : g).push(least(k, claims(w.part, w.left))); } w.m = Math.min(w.m, least(k)); if (S.ball.owner !== w.p || w.p.state !== 'move' || A.ball.y < 0.3) { d.push(w.m); w = null; } }
      if (S.phase === 'goal' && S.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') s.nextHalf();
    }
    ok(`${human ? 'insan (bot)' : 'cpu'}, tohum ${seed}`, Math.abs(pick(g, 0.5)) < 0.05 && pick(g, 0.9) < 0.13 && pick(d, 0.5) > -0.05, `${PARTS.map((p) => `${NAME[p]} ${n[p] ?? 0}`).join(', ')}; boşluk orta / %90 ${cm(pick(g, 0.5))} / ${cm(pick(g, 0.9))} cm, en derin orta / %10 ${cm(pick(d, 0.5))} / ${cm(pick(d, 0.1))} cm; gelişini göremediği ${jolts.length} topta boşluk ${jolts.map((x) => (x > 1 ? 'uzak' : cm(x))).join(', ') || '-'}`);
  } console.log('       eski (tohum 500 ve 301): göğüste boşluk insan orta 1.4, %90 47.6 cm, cpu orta 17.5 cm; en derin %10 -11.7 ve -11.2 cm'); }

head('6. MAÇIN AKIŞI  (çizilmeyen cpu maçları, eski ve yeni aynı tohumlarla)');
{ const N = 48, season = () => { const out: number[][] = [], sum = { n: 0, kept: 0 }; for (let m = 0; m < N; m++) {
      const s: any = new Sim({ half: 110, difficulty: 0.76, seed: 300 + m, human: false, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), gain = s.gain.bind(s); let watch: { p: Pl; at: number }[] = []; s.wet = m % 2; s.setPhase('kickoff'); s.gain = (p: Pl, force?: boolean) => { if (p.idx && !force && s.ball.y > 0.45) { sum.n++; watch.push({ p, at: s.now + 1 }); } gain(p, force); };
      for (let i = 0; i < 60 * 260 && s.phase !== 'full' && !s.so; i++) { s.step(DT, newInput()); s.events.length = 0; watch = watch.filter((w) => { if (s.now < w.at) return true; if (s.phase === 'play' && (s.ball.owner?.team ?? s.ball.lastTeam) === w.p.team) sum.kept++; return false; }); if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); }
      const t = (a: number[]) => a[0] + a[1], P = t(s.stats.pass); out.push([t(s.score), t(s.stats.shots), P, (100 * t(s.stats.passOk)) / P]);
    } return { out, n: sum.n / N, kept: (100 * sum.kept) / sum.n }; }, a = past(season), b = season();
  // So much may the middle of so few matches differ by chance alone: this only finds what is broken. Small shifts take hundreds of matches, see below
  for (const [k, name, most] of [[0, 'gol', 0.9], [1, 'şut', 1.7], [2, 'pas', 5], [3, 'isabet %', 2.5]] as const) { const x = a.out.map((q) => q[k]), d = b.out.map((q, i) => q[k] - x[i]), e = Math.sqrt(mean(d.map((q) => (q - mean(d)) ** 2)) / (N - 1)); ok(`${name}: en çok ${most} kayar`, Math.abs(mean(d)) < most, `${mean(x).toFixed(2)} -> ${mean(b.out.map((q) => q[k])).toFixed(2)}, fark ${mean(d).toFixed(2)} ± ${e.toFixed(2)}`); }
  ok('havadan alınan top elde kalır', b.kept >= a.kept - 3, `maçta ${a.n.toFixed(1)} -> ${b.n.toFixed(1)} kez, bir saniye sonra takımda %${a.kept.toFixed(0)} -> %${b.kept.toFixed(0)}`);
  console.log('       uzun ölçüm (bir kez, 220 eski ve 340 yeni maç): gol 4.18 -> 3.71 (± 0.16), xG 4.61 -> 4.16 (± 0.13), şut 9.9 -> 9.2 (± 0.26), pas 111.1 -> 113.1 (± 0.6), isabet %80.9 -> %81.7 (± 0.3)'); }
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
