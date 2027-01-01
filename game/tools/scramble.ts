// node tools/scramble.ts - the last two metres: a shot from close up, the ball that comes back, and a keeper who is on the ground already
// 1. laboratory: shots from three to nine metres. What he meets them with, and that he does not read what he has not seen
// 2. he lies on the turf after a save, and there is another shot, or the ball lies near him with a rival on his way to it
// 3. the same scenes on the real skeletons: glove or boot at the ball, nobody pulled there, nobody somewhere else in the next picture
// 4. whole matches: goals, saves, how often he only stood there, and both ends alike
// Every limit is measured here on purpose, not imported from the game; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Ev, type Pl, type Save, type SaveKind } from '../src/game/types.ts';

const DT = 1 / 60, IDLE = newInput(), hyp = Math.hypot, T0 = Date.now(), W: any = globalThis;
let R = new Rng(5), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(60)} ${note}`); };
const pc = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(0) : '0') + '%';
const count = (a: string[]) => { const m: Record<string, number> = {}; for (const x of a) m[x] = (m[x] ?? 0) + 1; return Object.entries(m).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k} ${n}`).join(', '); };

type V = [number, number, number];
interface Shot { n: number; from: [number, number]; to: V; v: number; out: number; off: number; react: number; level: number }
interface Meet { kind: SaveKind; clip: string; caught: boolean; far: number; /** metres its way led beside the middle of him */ by: number; pace: number; off: number; through: boolean; y: number; seen: number; again: boolean; /** metres between the place he went for and the one where he met it */ drift: number }

// the real Actors with real bones, as in contacts.ts; only skin and canvas are left out
const V3 = THREE.Vector3, CAM = new THREE.PerspectiveCamera(), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts');
/** one picture of him: air between the ball and his gloves, his boots, the line from his hips to his neck; where hips and head are; how far his body is pulled */
interface Pic { hand: number; boot: number; trunk: number; hip: V; head: V; low: number; pull: number }
const less = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], gap = (p: V, L: V[]) => { let m = 9; for (let i = 0; i + 1 < L.length; i++) { const u = less(L[i + 1], L[i]), w = less(p, L[i]), t = Math.max(0, Math.min(1, (w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2 || 1))); m = Math.min(m, hyp(w[0] - u[0] * t, w[1] - u[1] * t, w[2] - u[2] * t)); } return m; };
/** every step is a picture, drawn at the end of it: that is the one that stands still at a save */
class Eye {
  A: any; n = 0; g: Pl; pics: Pic[] = []; constructor(s: Sim, g: Pl) { this.g = g; this.A = new Actors(s, TEAM, TEAM); this.A.sync(true); }
  draw() {
    const A = this.A, a = A.a[this.g.id], I = a.view.rig.idx; A.update(DT, 1, CAM, ++this.n * DT, 900); if (Number.isNaN(a.x + this.g.x)) throw new Error('sahne bozuk: kalecinin yeri yok'); const B = A.ball, b: V = [B.x, B.y, B.z], at = (n: string, x = 0, y = 0, z = 0): V => { const v = A.joint(a, I[n], new V3(), x, y, z); return [v.x, v.y, v.z]; };
    const boot = (q: string) => gap(b, [at('foot' + q, 0, -0.045, -0.045), at('foot' + q, 0, -0.02, 0.03), at('toe' + q, 0, 0.012, 0), at('toe' + q, 0, 0.01, 0.065)]) - 0.05 - F.BALL, hand = (q: string, x: number) => hyp(...less(at('hand' + q, x, -0.06), b)) - 0.05 - F.BALL, hip = at('hips'), head = at('head', 0, 0.12);
    this.pics.push({ hand: Math.min(hand('L', 0.05), hand('R', -0.05)), boot: Math.min(boot('L'), boot('R')), trunk: gap(b, [hip, at('chest'), at('neck')]) - F.BALL, hip, head, low: Math.min(hip[1], head[1]), pull: hyp(a.shX, a.shY, a.shZ) });
  }
}
let eye: Eye | null = null, look = false;

/** nobody on the pitch but one keeper and one man who shoots; x runs from his goal up the pitch */
function set(c: Shot, human = false) {
  const t = (c.n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: c.level, seed: 3000 + c.n, human }, [0.8, 0.8]), g = s.gk(t), by = s.mates(1 - t)[9], d = s.dir[t], L = hyp(...c.from), o = Math.min(c.out, L * 0.5);
  for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1; s.events.length = 0;
  Object.assign(g, { x: d * ((c.from[0] / L) * o - F.HX), z: (c.from[1] / L) * o + c.off, face: (Math.PI / 2) * d }); eye = look ? new Eye(s, g) : null;
  if (look) { const { x, z, face } = g; s.tick = 4; for (let i = 0; i < 25; i++) { Object.assign(by, { x: d * (35 - F.HX), z: 20, vx: 0, vz: 0 }); s.putBall(d * (22 - F.HX), c.from[1]); step(s, g); s.events.length = 0; Object.assign(g, { x, z, face, vx: 0, vz: 0 }); } if (s.phase !== 'play' || g.state !== 'move') throw new Error(`sahne bozuk: ${s.phase}, ${g.state}`); }      // first he stands there as in a match, not as the scene has put him down
  strike(s, by, d, c.from, c.to, c.v); g.react = c.react; return { s, g, by, d };
}
/** he strikes it from there, and nobody asks how it got to him */
function strike(s: Sim, by: Pl, d: number, from: [number, number], to: V, v: number) {
  Object.assign(by, { x: d * (from[0] + 0.5 - F.HX), z: from[1], cool: 2 }); s.putBall(d * (from[0] - F.HX), from[1]); (s as any).launch(d * (to[0] - F.HX), to[1], to[2], hyp(from[0] - to[0], to[2] - from[1]) / v);
  Object.assign(s.ball, { last: by, lastTeam: by.team, shot: { by, t: 0, on: false, fine: false, dist: hyp(...from), pen: false } }); s.lastShot = { by, t: s.now }; s.sinceKick = 0; s.turnedAt = s.now;
}
/** one step, and the save in it as the ball has felt it */
function step(s: Sim, g: Pl): Meet | null {
  const b = s.ball, t = b.shot?.t ?? 9, pace = hyp(b.vx, b.vy, b.vz), ux = b.vx, uz = b.vz, w0 = g.save, X = w0?.x ?? 0, Y = w0?.y ?? 0, Z = w0?.z ?? 0; eye?.A.prev(); s.step(DT, IDLE); eye?.draw(); const e = s.events.find((q): q is Extract<Ev, { e: 'save' }> => q.e === 'save' && q.gk === g); if (!e) return null;
  const v = g.save!, x = v.x - g.x, z = v.z - g.z, w = hyp(b.vx, b.vz) || 1, T = -(x * b.vx + z * b.vz) / (w * w); return { kind: e.kind, clip: g.clip, caught: e.caught, far: hyp(x, z), by: Math.abs(x * uz - z * ux) / (hyp(ux, uz) || 1), again: !!v.again, drift: w0 === v ? hyp(v.x - X, v.y - Y, v.z - Z) : 0, pace, off: hyp(b.vx, b.vy, b.vz), through: !e.caught && T > 0 && Math.abs(x * b.vz - z * b.vx) / w < 0.2 && v.y + b.vy * T - 5.75 * T * T < 1.9, y: v.y, seen: t };
}

// ------------------------------------------------------------------ 1. from close up
console.log('1. Yakından şut');
{
  const N = 3000, met: (Meet & { end: number })[] = [], goals = [0, 0], still = [0, 0]; let n = 0; R = new Rng(21);
  for (; n < N; n++) {
    const c: Shot = { n, from: [R.range(3, 9), R.range(-5, 5)], to: [0, R.range(0.15, 2.3), R.range(-3.5, 3.5)], v: R.range(17, 30), out: R.range(1, 3), off: R.range(-0.4, 0.4), react: R.range(0.09, 0.2), level: [0.45, 0.76, 0.95][n % 3] }, { s, g } = set(c); let moved = false;
    for (let i = 0; i < 60 && s.phase === 'play'; i++) { const m = step(s, g); s.events.length = 0; if (g.state === 'dive' || hyp(g.vx, g.vz) > 1) moved = true; if (m) { met.push({ ...m, end: n & 1 }); break; } } if ((s.phase as string) === 'goal') { goals[n & 1]++; if (!moved) still[n & 1]++; }
  }
  const G = goals[0] + goals[1]; console.log(`  ${N} şut: ${met.length} kurtarış (${count(met.map((m) => m.kind + (m.caught ? '+' : '')))}), ${G} gol, ${still[0] + still[1]} golde hiç kıpırdamadı`);
  ok('yakından gol atılır', G > N * 0.3 && G < N * 0.75, pc(G, N)); ok('iki kalede aynı', Math.abs(goals[0] - goals[1]) < G * 0.12, goals.join(' - '));
  const body = met.filter((m) => m.kind === 'block' || m.kind === 'leg').length, away = met.filter((m) => !m.caught), fast = away.filter((m) => m.off > m.pace), thr = away.filter((m) => m.through), far = Math.max(...met.map((m) => m.far)); ok('gövde ve ayak da kurtarır, eller yine çoğunlukta', body > met.length * 0.2 && body < met.length * 0.5, pc(body, met.length));
  ok('sekerken hızlanmaz, içinden geçmez, kol boyundan uzağa değmez', !fast.length && !thr.length && far < 1.52, `${fast.length}, ${thr.length}, en uzak ${far.toFixed(2)} m`); ok('gol yerken nadiren kıpırdamaz', still[0] + still[1] < G * 0.03, pc(still[0] + still[1], G));
  R = new Rng(22); const blind: Meet[] = []; for (n = 0; n < 800; n++) { const { s, g } = set({ n, from: [R.range(3, 9), R.range(-5, 5)], to: [0, R.range(0.15, 2.3), R.range(-3.5, 3.5)], v: R.range(17, 30), out: R.range(1, 3), off: R.range(-0.4, 0.4), react: 9, level: 0.95 }); for (let i = 0; i < 60 && s.phase === 'play'; i++) { const m = step(s, g); s.events.length = 0; if (m) { blind.push(m); break; } } }
  ok('görmediği topa uzanmaz, yalnız üstüne gelen çarpar', blind.length > 0 && blind.every((m) => m.by < 0.8 /* as far as his arms are out already, closing.ts */ && !m.again), `${blind.length}/800, en yanda ${Math.max(...blind.map((m) => m.by)).toFixed(2)} m`);
}

// ------------------------------------------------------------------ 2. from the turf
/** a shot to one side of him that he can only turn away; from the moment he lies there the scene is ours */
function down(n: number) {
  const c = set({ n, from: [17, R.range(-3, 3)], to: [0, R.range(0.15, 1.3), (n & 2 ? 1 : -1) * R.range(1.5, 2.3)], v: R.range(30.5, 33), out: 1.2, off: 0, react: 0.1, level: [0.45, 0.76, 0.95][n % 3] });
  for (let i = 0; i < 80 && c.s.phase === 'play'; i++) { step(c.s, c.g); c.s.events.length = 0; const v = c.g.save; if (v?.done && c.g.t >= v.land) return /low|mid|top/.test(v.kind) && v.out !== 'miss' ? c : null; } return null;
}
/** the next shot, from close up, at him or beside him */
function second(n: number, react: number) {
  const c = down(n); if (!c) return null; const { s, g, by, d } = c, from: [number, number] = [R.range(4, 8), g.z + R.range(-2.5, 2.5)]; strike(s, by, d, from, [0, R.range(0.12, 0.9), Math.max(-3.4, Math.min(3.4, g.z + R.range(-1.6, 1.6)))], R.range(15, 24)); g.react = react; let hit = false;
  for (let i = 0; i < 60 && s.phase === 'play'; i++) { const m = step(s, g); if (s.events.some((e) => e.e === 'touch' && e.p === g)) hit = true; s.events.length = 0; if (m) return { ...c, m, hit, goal: false }; if (hit) break; } return { ...c, m: null, hit, goal: (s.phase as string) === 'goal' };
}
/** the ball lies in front of him, and a rival has it nearly as near */
function stray(n: number) {
  const c = down(n); if (!c) return null; const { s, g, by, d } = c, m = g.clip.endsWith('_M') ? -1 : 1, f = Math.sin(g.face), k = Math.cos(g.face), a = R.range(0.6, 1.3), l = R.range(0.3, 1.3), x = g.x + f * a + k * m * l, z = g.z + k * a - f * m * l; if (Math.abs(x) > F.HX - 0.4) return null;
  s.putBall(x, z); s.ball.shot = null; s.ball.last = g; s.ball.lastTeam = g.team; s.turnedAt = s.now; Object.assign(by, { x: x + d * R.range(2.5, 4.5), z: z + R.range(-2, 2), vx: 0, vz: 0, face: (-Math.PI / 2) * d, cool: 0 }); const t0 = s.now;
  for (let i = 0; i < 90 && s.phase === 'play'; i++) { const q = step(s, g); s.events.length = 0; if (q) return { ...c, m: q, t: s.now - t0 }; if (s.ball.owner) return { ...c, m: null, t: s.now - t0 }; } return { ...c, m: null, t: 9 };
}
console.log('\n2. Yerden ikinci hamle');
{
  R = new Rng(31); let n = 0, tried = 0, hits = 0, goals = 0; const met: Meet[] = [], ends = [0, 0], lie = [0, 0]; for (; n < 1500; n++) { const r = second(n, R.range(0.1, 0.2)); if (!r) continue; tried++; lie[n & 1]++; if (r.m) { met.push(r.m); ends[n & 1]++; } else if (r.hit) hits++; else if (r.goal) goals++; }
  const low = met.filter((m) => m.again), away = met.filter((m) => !m.caught); console.log(`  ${tried} ikinci şut: ${met.length} kurtarış (yerden ${low.length}, tutulan ${met.length - away.length}), ${hits} kez gövdesine çarptı, ${goals} gol`);
  ok('yerdeyken de ikinci topa uzanır, ama çoğu gol olur', low.length > tried * 0.08 && goals > tried * 0.4, `${pc(low.length, tried)}, gol ${pc(goals, tried)}`); ok('iki kalede aynı', Math.abs(ends[0] / lie[0] - ends[1] / lie[1]) < 0.09, ends.map((x, i) => pc(x, lie[i])).join(' - '));
  ok('hızlanmaz, içinden geçmez', away.every((m) => m.off < m.pace && !m.through) && met.every((m) => m.far < 1.52), `en uzak ${Math.max(...met.map((m) => m.far)).toFixed(2)} m`);
  R = new Rng(32); let blind = 0, all = 0; for (n = 0; n < 600; n++) { const r = second(n, 9); if (!r) continue; all++; if (r.m?.again) blind++; } ok('görmediği ikinci şuta yerden atılmaz', all > 100 && !blind, `${blind}/${all}`);
  R = new Rng(33); const got: number[] = []; let lost = 0; for (n = 0; n < 900; n++) { const r = stray(n); if (!r) continue; if (r.m) got.push(r.t); else lost++; } got.sort((a, b) => a - b); ok('yakınındaki boş topa ikinci kez kapanır', got.length > lost && got[got.length >> 1] < 0.8 && got[0] > 0.3, `${got.length} aldı, ${lost} alamadı, ortanca ${got[got.length >> 1]?.toFixed(2)} s, en erken ${got[0]?.toFixed(2)} s`);
}

// ------------------------------------------------------------------ 3. what the picture shows of it
console.log('\n3. Görüntü (gerçek iskelet)');
{
  look = true; const seen: { clip: string; leg: boolean; body: boolean; again: boolean; p: Pic; pull: number; jump: number; low: number; at: string }[] = [];
  const note = (g: Pl, m: Meet, s: Sim) => { const v = g.save!, sd = (v.z - g.z) * Math.sin(g.face) * (m.clip.endsWith('_M') ? 1 : -1), at = `${v.y.toFixed(2)} yüksek, ${sd.toFixed(2)} yanda, ${((v.x - g.x) * s.dir[g.team]).toFixed(2)} önde, ${v.hit.toFixed(2)} s, ${m.pace.toFixed(0)} m/s, plandan ${(m.drift * 100).toFixed(0)} cm, ${((g.t - v.hit) * 1000).toFixed(0)} ms sonra, koşu ${hyp(g.vx, g.vz).toFixed(1)}`, E = eye!, p = E.pics.at(-1)!, from = Math.max(1, E.pics.length - 14); for (let i = 0; i < 24 && s.phase === 'play'; i++) { step(s, g); s.events.length = 0; } let jump = 0, low = 9, pull = 0; const P = E.pics; for (let i = from; i < P.length; i++) { jump = Math.max(jump, hyp(...less(P[i].hip, P[i - 1].hip)), hyp(...less(P[i].head, P[i - 1].head)) * 0.7); low = Math.min(low, P[i].low); pull = Math.max(pull, P[i].pull); } seen.push({ clip: m.clip.replace('_M', ''), leg: m.clip.startsWith('gk_leg'), body: m.clip.startsWith('gk_body'), again: m.again, p, pull, jump, low, at }); };
  R = new Rng(41); for (let n = 0; n < 420; n++) { const { s, g } = set({ n, from: [R.range(3, 8), R.range(-4, 4)], to: [0, R.range(0.15, 1.7), R.range(-2, 2)], v: R.range(18, 30), out: R.range(1, 2.5), off: R.range(-0.3, 0.3), react: R.range(0.09, 0.17), level: 0.95 }); for (let i = 0; i < 50 && s.phase === 'play'; i++) { const m = step(s, g); s.events.length = 0; if (m) { note(g, m, s); break; } } }
  for (let n = 0; n < 260; n++) { const r = n & 4 ? stray(n) : second(n, 0.12); if (r?.m) note(r.g, r.m, r.s); } look = false; eye = null;
  const by: Record<string, typeof seen> = {}; for (const x of seen) (by[x.clip] ??= []).push(x); const cm = (x: number) => (x * 100).toFixed(0).padStart(4), top = (a: number[]) => Math.max(-9, ...a); console.log('  klip            n  boşluk  gövdeye  çekilme  karede yol  en alçak, cm; 4 cm üstündeki temaslar');
  const air1 = (x: (typeof seen)[0]) => (x.leg ? x.p.boot : x.p.hand); for (const [k, a] of Object.entries(by).sort()) console.log(`  ${k.padEnd(13)} ${String(a.length).padStart(3)}   ${cm(top(a.map((x) => (x.leg ? x.p.boot : x.p.hand))))}     ${cm(top(a.map((x) => x.p.trunk)))}     ${cm(top(a.map((x) => x.pull)))}      ${cm(top(a.map((x) => x.jump)))}       ${cm(Math.min(...a.map((x) => x.low)))}` + (top(a.map(air1)) > 0.05 ? [...a].sort((x, y) => air1(y) - air1(x)).filter((x, i) => i < 8 && air1(x) > 0.04).map((x) => `\n      ${cm(air1(x))} cm: ${x.at}`).join('') : ''));
  const body = seen.filter((x) => x.body), again = seen.filter((x) => x.again), air = seen.map((x) => (x.leg ? x.p.boot : x.p.hand)); ok('yeterince örnek', body.length > 10 && again.length > 10 && seen.some((x) => x.leg), `${body.length} gövde, ${again.length} yerden`);
  ok('temasta eldiven ya da ayak toptadır', top(air) < 0.06, `en açık ${cm(top(air))} cm`); ok('gövde bloğunda top gövdenin önündedir', body.every((x) => x.p.trunk < 0.42 && x.p.trunk > 0), `${cm(Math.min(...body.map((x) => x.p.trunk)))} ile ${cm(top(body.map((x) => x.p.trunk)))} cm`);
  ok('vücut topa çekilmez, sıçramaz, çime girmez', top(seen.map((x) => x.pull)) < 0.45 && top(seen.map((x) => x.jump)) < 0.3 && seen.every((x) => x.low > 0.05), `${cm(top(seen.map((x) => x.pull)))} cm, karede ${cm(top(seen.map((x) => x.jump)))} cm, en alçak ${cm(Math.min(...seen.map((x) => x.low)))} cm`);
}

// ------------------------------------------------------------------ 4. matches
console.log('\n4. Maçlar');
{
  const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'); W.window = W; const LEVELS: [string, number, boolean, number][] = [['kolay, klavye botu', 0.45, true, 10], ['orta, klavye botu', 0.76, true, 10], ['zor, klavye botu', 0.95, true, 10], ['bilgisayar', 0.76, false, 14]];
  for (const [name, difficulty, human, M] of LEVELS) {
    const goals = [0, 0], shots = [0, 0], saves = [0, 0], tried: string[] = [], near = { shots: 0, goals: 0 }, back = [0, 0]; let still = 0, second = 0, follow = 0, last = 99; const kinds: string[] = [];
    for (let m = 0; m < M; m++) {
      R = new Rng(900 + m); const s = new Sim({ half: 100, difficulty, seed: 8100 + m, human, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), I = newInput(), game: any = (W.__game = { S: s, ctl: {} }); (0, eval)(BOT); s.setPhase('kickoff'); const calm = [0, 0], busy: (Save | null)[] = [null, null]; let beat = -9, side = -1;
      for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) {
        if (human) game.ctl.bot(I); s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false;
        for (const t of [0, 1]) { const g = s.gk(t); if (busy[t]?.done && busy[t] !== g.save) back[g.save?.again ? 1 : 0]++; calm[t] = g.state === 'move' && hyp(g.vx, g.vz) < 0.6 ? calm[t] + DT : 0; busy[t] = g.save; }
        for (const e of s.events as Ev[]) {
          if (e.e === 'goal') { const g = s.gk(1 - e.team), v = g.save; tried.push(`${last < 9 ? 'yakın' : last < 16 ? 'orta' : 'uzak'} ${v ? `${v.kind}${v.done ? '' : ' yolda'}` : hyp(g.vx, g.vz) > 1 ? 'koşuyor' : 'ayakta'}`); if (last < 9) near.goals++; goals[e.team]++; if (calm[1 - e.team] > 0.3) still++; if (s.now - beat < 4 && side === e.team) follow++; } if (e.e === 'save') { kinds.push(e.kind + (e.caught ? '+' : '')); if (e.by) saves[e.gk.team]++; if (s.now - beat < 3 && side !== e.gk.team) second++; if (!e.caught) { beat = s.now; side = 1 - e.gk.team; } } if (e.e === 'kick' && s.ball.shot?.by === e.p) { shots[e.p.team]++; last = s.ball.shot.dist; if (last < 9) near.shots++; }
        }
        s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) { s.afterGoal(s.lastGoal === 0 ? 1 : 0); beat = -9; } if (s.phase === 'half') s.nextHalf();
      }
    }
    const G = goals[0] + goals[1]; console.log(`  ${name.padEnd(20)} ${M} maç: gol ${goals.join(' - ')} (${(G / M).toFixed(2)}), şut ${shots.join(' - ')}, kurtarış ${saves.join(' - ')}, ikinci hamle ${second}, dönen toptan gol ${follow}, kıpırdamadan yenen ${still}\n    ${count(kinds)}\n    gollerde kaleci: ${count(tried)}; 9 m içinden ${near.shots} şut, ${near.goals} gol; hamleden sonra ${back[0]} kez ayağa, ${back[1]} kez yerden yeniden`);
  }
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
