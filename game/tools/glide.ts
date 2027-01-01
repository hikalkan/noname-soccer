// node --experimental-transform-types tools/glide.ts - how softly a beaten keeper moves his limbs: the shots of tools/miss.ts, how fast each part gets, how abruptly, and which joint is the quickest in which movement
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Save } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, hyp = Math.hypot; let R = new Rng(7); Math.random = () => R.next();
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

const JOINTS = ['chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR'];
interface Case { n: number; dist: number; z0: number; y: number; z: number; v: number; hot: boolean; off: number; tall: number }
/** `J` = the joints seen from his hips, `q` = the turns of all bones, `glove` = air between the ball and the nearer glove */
interface Shot { clip: string; t: number; hit: string; lock: string; J: Float64Array; q: number[]; glove: number; /** where the ball is, seen from his hips */ ball: number[]; /** his hips on the pitch */ at: number[] }
/** `late` = the movement of a man who stays on his feet and does not get there, '' = he flies; `pass` = the picture in which the ball is level with him */
interface Film { n: number; shots: Shot[]; goal: number; pass: number; save: Save | null; late: string }

/** the same shot as film() in tools/miss.ts */
function film(c: Case): Film {
  R = new Rng(500 + c.n); const D = new Rng(900 + c.n), wait = D.range(0.1, 1), react = D.range(0.1, 0.19), t = (c.n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.76, seed: 4000 + c.n, human: false }, [0.8, 0.8]), g = s.gk(t), by = s.mates(1 - t)[9], d = s.dir[t], b = s.ball, I = newInput();
  for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1; s.wet = (c.n >> 1) & 1;
  const L = hyp(c.dist, c.z0), o = Math.min(3.4, 0.9 + L * 0.1), A: any = new Actors(s, TEAM, TEAM), a = A.a[g.id], G: Rig = a.view.rig;
  Object.assign(g, { x: d * ((c.dist / L) * o - F.HX), z: (c.z0 / L) * o + c.off, face: Math.atan2(d * (c.dist - (c.dist / L) * o), c.z0 * (1 - o / L)), react, vz: 0 });
  Object.assign(by, { x: d * (c.dist + 0.5 - F.HX), z: c.z0, cool: 2 }); s.putBall(d * (c.dist - F.HX), c.z0); b.last = by; b.lastTeam = by.team;
  a.view.root.scale.multiplyScalar(c.tall); A.sync(true); for (let i = 0; i < 45; i++) { s.now -= DT; A.prev(); A.update(DT, 1, CAM, i * DT, 900); s.now += DT; }
  (s as any).launch(-d * F.HX, c.y, c.z, hyp(c.dist, c.z - c.z0) / c.v); s.sinceKick = 0; b.shot = { by, t: 0, on: false, fine: false, dist: c.dist, pen: false }; s.lastShot = { by, t: s.now }; if (c.hot) b.hot = 1;
  const f: Film = { n: c.n, shots: [], goal: -1, pass: -1, save: null, late: '' }, v = new V3(), SAD = ['handshead', 'handship', 'despair'][c.n % 3]; let sad = -1, done = 0, cue = { clip: '', t: 0, hit: '' };
  const update = a.update; a.update = function (h: number, C: any, T: number) { cue = { clip: C.clip, t: C.t, hit: C.hit ? `${C.hit.part}${C.hit.one ?? ''}@${C.hit.dt.toFixed(2)}` : '-' }; return update.call(this, h, C, T); };
  for (let i = 0; i < 400; i++) {
    A.prev(); const ahead = (b.x - g.x) * d > 0; if (f.goal >= 0) { sad += DT; if (g.state === 'emote' || g.state === 'move') { if (g.state === 'move') { const { vx, vz } = g; s.resetTo(g); g.state = 'emote'; g.vx = vx; g.vz = vz; } g.wx = g.wz = 0; if (sad > wait && !g.clip) { g.clip = SAD; g.t = 0; } } }
    s.step(DT, I); if (g.save && !f.save) f.save = g.save; for (const e of s.events) { if (e.e === 'goal') { f.goal = f.shots.length; sad = 0; } if (e.e === 'save' || (e.e === 'phase' && e.p === 'dead')) done ||= i; } s.events.length = 0; if (f.pass < 0 && ahead && (b.x - g.x) * d <= 0) f.pass = f.shots.length;
    A.update(DT, 1, CAM, i * DT, 900); if (cue.clip.startsWith('gk_late')) f.late = cue.clip;
    const J = new Float64Array(JOINTS.length * 3), { x, y, z } = A.joint(a, G.idx.hips, v); JOINTS.forEach((n, j) => { A.joint(a, G.idx[n], v); J.set([v.x - x, v.y - y, v.z - z], j * 3); });
    f.shots.push({ ...cue, lock: a.ft.map((k: any) => (k.lock ? 'x' : '.')).join(''), J, q: G.list.flatMap((k) => k.quaternion.toArray()), glove: Math.min(...['handL', 'handR'].map((n) => A.joint(a, G.idx[n], v).distanceTo(A.ball))) - F.BALL, ball: [A.ball.x - x, A.ball.y - y, A.ball.z - z], at: [x, y, z] });
    if (f.goal >= 0 ? sad >= 1.1 : done && (i - done) * DT >= 1.1) break;
  }
  return f;
}

type Measure = (f: Film, i: number, j: number) => number;
const speed: Measure = (f, i, j) => { const a = f.shots[i - 1].J, b = f.shots[i].J, k = j * 3; return hyp(b[k] - a[k], b[k + 1] - a[k + 1], b[k + 2] - a[k + 2]) / DT; };
/** how much the velocity of a joint changes from one picture to the next, m/s: large = the limb is thrown about, not moved */
const jolt: Measure = (f, i, j) => { const a = f.shots[i - 2].J, b = f.shots[i - 1].J, c = f.shots[i].J, d = (k: number) => (c[k] - 2 * b[k] + a[k]) / DT, k = j * 3; return hyp(d(k), d(k + 1), d(k + 2)); };
/** the most of it from 0.15 s before the goal until 1 s after it, like the rule in tools/miss.ts */
function most(f: Film, g: Measure, names = /./) { let m = { v: 0, i: 2, j: 0 }; for (let i = Math.max(2, f.goal - 9); i < Math.min(f.shots.length, f.goal + 60); i++) JOINTS.forEach((n, j) => { if (!names.test(n)) return; const v = g(f, i, j); if (v > m.v) m = { v, i, j }; }); return m; }
/** how far the glove he sends after the ball gets from his shoulder */
const reach = (f: Film) => { const s = f.late.endsWith('_M') ? 'R' : 'L', a = JOINTS.indexOf('arm' + s) * 3, h = JOINTS.indexOf('hand' + s) * 3; return Math.max(...f.shots.filter((q) => q.clip === f.late).map(({ J }) => hyp(J[h] - J[a], J[h + 1] - J[a + 1], J[h + 2] - J[a + 2]))); };
/** air between his arms and the ball while it goes past, looked at eight times a step like in tools/miss.ts; negative = through him */
function air(f: Film) {
  let m = 9; const p = new V3(), a = new V3(), b = new V3(), o = new V3(), at = (q: Shot, v: ArrayLike<number>, k: number, out: THREE.Vector3) => out.set(v[k] + q.at[0], v[k + 1] + q.at[1], v[k + 2] + q.at[2]);
  for (let i = Math.max(1, f.pass - 4); i < Math.min(f.shots.length, f.pass + 5); i++) for (let j = 1; j <= 8; j++) for (const s of ['L', 'R']) for (const [n, e, r] of [['arm', 'fore', 0.045], ['fore', 'hand', 0.04]] as const) { const A = f.shots[i - 1], B = f.shots[i], u = j / 8, mix = (v: (q: Shot) => ArrayLike<number>, k: number, out: THREE.Vector3) => at(A, v(A), k, out).lerp(at(B, v(B), k, o), u), J = (q: Shot) => q.J; mix((q) => q.ball, 0, p); mix(J, JOINTS.indexOf(n + s) * 3, a); mix(J, JOINTS.indexOf(e + s) * 3, b).sub(a); p.sub(a); m = Math.min(m, p.addScaledVector(b, -Math.max(0, Math.min(1, p.dot(b) / (b.lengthSq() || 1)))).length() - r - F.BALL); }
  return m;
}
const pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0;
/** every joint of every picture in one number: a movement that must not change has the same one before and after */
const print = (a: Film[]) => { const w = new Float64Array(1), b = new Uint32Array(w.buffer); let h = 2166136261; for (const f of a) for (const s of f.shots) for (const k of [s.q, s.J]) for (const x of k) { w[0] = x; h = Math.imul(Math.imul(h ^ b[0], 16777619) ^ b[1], 16777619); } return (h >>> 0).toString(16); };

const D = new Rng(11), all: Film[] = []; for (let n = 10; n < 700; n++) all.push(film({ n, dist: D.range(5, 22), z0: D.range(-14, 14), y: D.next() < 0.45 ? D.range(0.13, 0.7) : D.range(0.7, 2.45), z: D.range(-3.8, 3.8), v: D.range(18, 33), hot: D.next() < 0.3, off: D.range(-0.5, 0.5), tall: D.range(0.92, 1.08) }));
const goals = all.filter((f) => f.goal >= 0), stood = goals.filter((f) => f.late), flown = goals.filter((f) => !f.late), rest = all.filter((f) => f.goal < 0 && !f.late);
console.log(`parmak izi: ${rest.length} kurtarış ve dışarı ${print(rest)}, ${flown.length} uçarken yenen gol ${print(flown)}`);
const row = (name: string, g: (f: Film) => number) => { const a = stood.map(g); console.log(`  ${name.padEnd(52)}${[0, 0.1, 0.5, 0.9, 1].map((u) => pick(a, u).toFixed(2).padStart(7)).join('')}`); };
console.log(`\n${`${stood.length} gol ayakta`.padEnd(54)}  en az    %10    %50    %90  en çok`); for (const [n, r] of [['el', /hand/], ['dirsek', /fore/], ['ayak', /foot|toe/], ['diz', /shin/], ['baş', /head/]] as const) { row(`${n}: hız, m/s`, (f) => most(f, speed, r).v); row(`${n}: bir karede hız değişimi, m/s`, (f) => most(f, jolt, r).v); }
row('kollarla geçen top arasında kalan en az hava, m', air); console.log(`    içinden geçen: ${stood.filter((f) => air(f) < -0.02).map((f) => `#${f.n} ${f.late} ${(air(f) * 100).toFixed(0)} cm`).join(', ') || 'yok'}`); row('yakın eldivenle top arasında kalan en az hava, m', (f) => Math.min(...f.shots.map((q) => q.glove))); row('topa giden el omuzdan en çok bu kadar açılıyor, m', reach);

let bad = 0; const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); }, of = (g: (f: Film) => number, u: number) => pick(stood.map(g), u), hand = (g: Measure) => (f: Film) => most(f, g, /hand/).v, foot = (g: Measure) => (f: Film) => most(f, g, /foot|toe/).v; console.log('');
ok('ayakta: el hiçbir golde 20, ayak 16 m/s üstüne çıkmıyor', stood.length > 50 && of(hand(speed), 1) < 20 && of(foot(speed), 1) < 16, `${of(hand(speed), 1).toFixed(1)}, ${of(foot(speed), 1).toFixed(1)} m/s`);
ok('elin hızı bir karede değil, birkaç karede değişiyor, %90 / en çok', of(hand(jolt), 0.9) < 10 && of(hand(jolt), 1) < 17, `${of(hand(jolt), 0.9).toFixed(1)} / ${of(hand(jolt), 1).toFixed(1)} m/s`);
ok('top hiçbir kolun içinden geçmiyor', of(air, 0) > -0.02, `${(of(air, 0) * 100).toFixed(0)} cm`); ok('eldiven yine de topa uzanıyor, ortanca', of(reach, 0.5) > 0.5, `${(of(reach, 0.5) * 100).toFixed(0)} cm`);

for (const [name, a] of [['ayakta', stood], ['uçarken', flown]] as const) for (const [what, g] of [['en hızlı', speed], ['en ani', jolt]] as const) {
  console.log(`\n${name}, ${what} eklemler`);
  for (const { f, v, i, j } of a.map((f) => ({ f, ...most(f, g) })).sort((x, y) => y.v - x.v).slice(0, 6)) console.log(`  ${v.toFixed(1).padStart(4)} ${JOINTS[j].padEnd(6)} gol${i < f.goal ? '-' : '+'}${(Math.abs(i - f.goal) * DT).toFixed(2)} ${f.save?.kind}:${f.save?.out} #${f.n}  ${[-2, -1, 0, 1, 2].filter((o) => i + o > 0 && i + o < f.shots.length).map((o) => { const q = f.shots[i + o]; return `${q.clip || '-'} ${q.t.toFixed(2)} ${q.hit} ${q.lock} ${speed(f, i + o, j).toFixed(0)}`; }).join(' | ')}`);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
