// node --experimental-transform-types tools/tackleboot.ts [matches] - does the boot of a slide really go to the ball it takes (src/game/slideleg.ts)? Two pictures of the same match side by side: "önce" = the leg as the clip draws it, "şimdi" = the one of today
// 1. duels of two people, slide button against arrows, from every side, also with the arrow past the ball: air between boot and ball picture by picture until he has it, by direction, and which leg it is
// 2. whole matches of the computer  3. the leg itself: joints, turf, heads, the end of the clip, screens of 180 Hz, a picture that stands still  4. from where he must not get it: as far as a leg goes in every direction, and what the simulation gives him there
// Nothing of the simulation is judged in 4, it is only told. Limits are written here on purpose, not imported. The exit code is 1 when one is broken
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, started = Date.now(), MATCHES = +(process.argv[2] ?? 32); let bad = 0, dice = new Rng(7); Math.random = () => dice.next();
/** metres: the ball, a boot, what one with pointed toes adds to a straight leg, what boot and ball close in one step, and from the middle of him to a ball at somebody's foot as the simulation has it (tools/slidefoot.ts) */
const BALL = 0.11, BOOT = 0.05, TOES = 0.16, STEP = 0.17, FULL = 1.45, AHEAD = 0.85, ROUND = 0.92;
/** steps he runs before he goes down; a ball he has sooner than EARLY steps after that no leg can be at; metres in front of him from where on a boot can be at it, nearer than that it is beside his hip */
const RUN = 18, EARLY = 6, HIP = 0.25;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(56)} ${note}`); }, pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, most = (a: number[]) => a.reduce((x, y) => Math.max(x, y), -Infinity), least = (a: number[]) => -most(a.map((x) => -x)), m = (...a: number[]) => a.map((x) => (Number.isFinite(x) ? x.toFixed(2) : '-')).join(' / '), pc = (a: unknown[], b: unknown[]) => `%${((100 * a.length) / Math.max(1, b.length)).toFixed(0)}`;

// the real Actors with real bones; only skin and canvas are left out, see slidefoot.ts
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

// ---------------------------------------------------------------- two pictures of one match
interface Eye { A: any; dice: Rng }
/** the same bodies twice, before and now: they only differ in that leg */
const eyes = (s: Sim, seed: number): Eye[] => [false, true].map((now) => { const own = (dice = new Rng(seed)), A: any = new Actors(s, TEAM, TEAM); if (!now) { A.lead.clip = (_: Sim, p: Pl) => p.clip; A.lead.reach = () => {}; } A.sync(true); return { A, dice: own }; });
/** one step of the match, drawn `sub` times by both */
function step(E: Eye[], s: Sim, I: Input | Input[], i: number, sub = 1) { for (const e of E) e.A.prev(); s.step(DT, I); for (const e of E) { dice = e.dice; for (let k = 1; k <= sub; k++) e.A.update(DT / sub, k / sub, CAM, (i + k / sub) * DT, 900); } }

const SIDES = ['L', 'R'] as const, JOINTS = ['thigh', 'shin', 'foot'], line = new THREE.Line3(), spot = new V3();
/** one picture of him. `air` = m from the leather of the boot that leads to the ball, `short` = what of it that leg is too short for, even quite straight and right at it, `leg` = 1 left, -1 right; what a joint of that leg does, degrees; how deep the lower one of his boots is in the turf; how near it is to the head of the other one, m */
interface Shot { t: number; slide: boolean; leg: number; air: number; short: number; ankle: THREE.Vector3; Q: THREE.Quaternion[]; knee: number; up: number; out: number; toes: number; deep: number; head: number }
function shot(A: any, p: Pl, o: Pl | null): Shot {
  const a = A.a[p.id], G: Rig = a.view.rig, I = G.idx, slide = p.state === 'slide', leg = a.clip.endsWith('_M') ? 1 : -1, n = leg > 0 ? 'L' : 'R', at = (j: string, y = 0, z = 0, b = a): THREE.Vector3 => A.joint(b, b.view.rig.idx[j], new V3(), 0, y, z), sole = at('foot' + n, -0.02, 0.03), tip = at('toe' + n, 0.01, 0.065), heel = at('foot' + n, -0.045, -0.045), hip = at('thigh' + n), shin = at('shin' + n), ankle = at('foot' + n);
  const near = (P: THREE.Vector3) => Math.min(...[[tip, sole], [heel, sole]].map(([x, y]) => line.set(x, y).closestPointToPoint(P, true, spot).distanceTo(P))) - BOOT, q = SIDES.flatMap((s) => JOINTS.map((j) => G.list[I[j + s]].quaternion.clone())), k = leg > 0 ? 0 : 3, h = new THREE.Euler().setFromQuaternion(q[k], 'XZY'), f = new THREE.Euler().setFromQuaternion(q[k + 2], 'XZY'), short = Math.max(0, hip.distanceTo(A.ball) - hip.distanceTo(shin) - shin.distanceTo(ankle) - TOES - BALL);
  return { t: p.t, slide, leg, air: near(A.ball) - BALL, short, ankle: ankle.sub(new V3(p.x, 0, p.z)), Q: q, knee: least([0, 3].map((i) => 2 * DEG * Math.atan2(q[i + 1].x, q[i + 1].w))), up: -h.x * DEG, out: leg * h.z * DEG, toes: f.x * DEG, deep: -G.lowest(2) * a.view.root.scale.y, head: o ? near(at('head', 0.1, 0, A.a[o.id])) - 0.1 : 9 };
}
/** what one slide was: the pictures before and now, the one before he has the ball, or -1; how far that was from him, how far round from his slide, + = his left, radians; at somebody's foot, and not struck by him */
interface Film { F: [Shot[], Shot[]]; at: number; d: number; turn: number; carried: boolean; name: string; log: string }
const film = (name: string): Film => ({ F: [[], []], at: -1, d: 0, turn: 0, carried: false, name, log: '' });
/** where the ball is, as `slideContact` finds it at the beginning of the step */
const found = (s: Sim, p: Pl) => { const b = s.ball, x = b.x - p.x, z = b.z - p.z, o = b.owner; return { d: hyp(x, z), turn: Math.atan2(x * Math.cos(p.face) - z * Math.sin(p.face), x * Math.sin(p.face) + z * Math.cos(p.face)), carried: !!o && o.state !== 'kick' }; };

const button = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on && q.down ? q.t + DT : 0; q.down = on; };
/** the man with the ball runs up the pitch at `v` m/s; the other one goes down `far` m from him, `from` = radians off the way he runs. `off` = how far his arrow points past the ball, radians */
interface Duel { team: 0 | 1; way: 1 | -1; v: number; from: number; far: number; off: number; seed: number }
function duel(c: Duel, sub = 1, seen = true): Film | null {
  const { team, way: k, v } = c, s = new Sim({ half: 600, difficulty: 0.76, seed: c.seed, human: true, seats: [0, 1], style: STYLES[1] }, [0.8, 0.8]), o = s.ps[team * 11 + 9], p = s.ps[(1 - team) * 11 + 3 + (c.seed % 6)], b = s.ball, I = [newInput(), newInput()], his = I[team], my = I[1 - team];
  s.dir = (team ? -k : k) > 0 ? [1, -1] : [-1, 1]; s.setPhase('play'); s.set = null; s.now = 20; for (const q of s.ps) { s.resetPl(q); q.off = q !== o && q !== p; } s.people.all[team].man = o; s.people.all[1 - team].man = p;
  Object.assign(o, { x: -20 * k, z: 0, vx: v * k, face: (Math.PI / 2) * k, ph: (c.seed % 7) / 7 }); Object.assign(p, { x: -40 * k, z: 25 * k }); s.putBall(o.x + 0.6 * k, 0); s.gain(o); s.sinceKick = 2; his.mx = k * Math.min(1, v / 5.8); his.sprint = v > 6; for (let t = 0; t < 30; t++) s.step(DT, I); if (b.owner !== o) return null;
  // some steps on his own feet first: hips and leg come out of a real stride
  const x = o.x + (v * 0.2 + Math.cos(c.from) * c.far) * k, z = o.z + Math.sin(c.from) * c.far * k, g = Math.atan2(b.x - x, b.z - z) + c.off * k, ux = Math.sin(g), uz = Math.cos(g), T = RUN * DT; s.resetPl(p); Object.assign(p, { x: x + (v * k - ux * 6) * T, z: z - uz * 6 * T, vx: ux * 6, vz: uz * 6, face: g, ph: ((c.seed * 3) % 11) / 11 }); my.mx = ux; my.mz = uz; s.events.length = 0;
  const E = seen ? eyes(s, c.seed) : [], r = film(JSON.stringify(c)), trail: number[] = []; let went = false;
  for (let t = 0; t < 100 + RUN && s.phase === 'play'; t++) {
    button(my, 'slide', t >= RUN && t < RUN + 3); const had = found(s, p), was = p.slideHit; step(E, s, I, t, sub); trail.push(b.x, b.z, p.x, p.z); if (p.state === 'slide') went = true; if (!went) continue; if (p.slideHit && !was && r.at < 0 && r.F[1].length) Object.assign(r, had, { at: r.F[1].length - 1 }); E.forEach((e, i) => r.F[i].push(shot(e.A, p, o))); s.events.length = 0;
  }
  r.log = trail.map((n) => n.toFixed(6)).join(); return went ? r : null;
}
const cases: Duel[] = []; for (const v of [2.5, 5, 8]) for (let a = 0; a < 12; a++) for (const far of [1.6, 2.2, 2.8, 3.4]) for (const off of [0, 1.05, -1.05, 1.35, -1.35]) { const i = cases.length; cases.push({ seed: 31000 + i, v, from: (a / 12) * Math.PI * 2 + 0.1, far, off, team: (i & 1) as 0 | 1, way: i & 2 ? 1 : -1 }); }
const FILMS = cases.map((c) => duel(c)).filter((f) => !!f) as Film[], won = FILMS.filter((f) => f.at >= 0 && f.carried);

// ---------------------------------------------------------------- what is told about a lot of contacts
/** the leg on the far side of a ball that is clearly to one side of him */
const wrong = (f: Film, w: 0 | 1) => Math.abs(Math.sin(f.turn) * f.d) > 0.12 && Math.sign(f.turn) !== f.F[w][f.at].leg, last = (L: Film[], w: 0 | 1) => L.map((f) => f.F[w][f.at].air);
/** he had the time to get his leg there; and what is left between boot and ball that his leg is not too short for, of the balls in front of his hip and on the side of today's leg */
const timely = (f: Film) => f.at >= EARLY, beside = (f: Film) => Math.cos(f.turn) * f.d < HIP, spare = (L: Film[], w: 0 | 1) => L.filter((f) => timely(f) && !beside(f) && !wrong(f, 1)).map((f) => f.F[w][f.at].air - f.F[w][f.at].short);
const LANES: [string, number, number][] = [['sağ 45°+', -181, -45], ['sağ 25-45°', -45, -25], ['sağ 8-25°', -25, -8], ['karşı ±8°', -8, 8], ['sol 8-25°', 8, 25], ['sol 25-45°', 25, 45], ['sol 45°+', 45, 181]];
function tell(L: Film[]) {
  console.log('    temasa kalan adım      8     6     4     3     2     1     0'); for (const w of [0, 1] as const) console.log(`    ${w ? 'şimdi' : 'önce '} ortanca hava, m ${[8, 6, 4, 3, 2, 1, 0].map((k) => { const a = L.filter((f) => f.at >= k).map((f) => f.F[w][f.at - k].air); return (a.length ? pick(a, 0.5).toFixed(2) : '-').padStart(6); }).join('')}`);
  console.log('    topun yönü     temas  uzaklık   hava ortanca / en çok: önce      şimdi     ters bacak: önce şimdi'); for (const [n, a, b] of LANES) { const g = L.filter((f) => f.turn * DEG >= a && f.turn * DEG < b); if (g.length) console.log(`    ${n.padEnd(14)} ${String(g.length).padStart(5)}  ${pick(g.map((f) => f.d), 0.5).toFixed(2).padStart(7)}   ${m(pick(last(g, 0), 0.5), most(last(g, 0))).padStart(31)} ${m(pick(last(g, 1), 0.5), most(last(g, 1))).padStart(13)} ${pc(g.filter((f) => wrong(f, 0)), g).padStart(15)} ${pc(g.filter((f) => wrong(f, 1)), g).padStart(5)}`); }
}
const three = (a: number[]) => m(pick(a, 0.5), pick(a, 0.9), most(a)), both = (g: (w: 0 | 1) => string) => `${g(1)} (önce ${g(0)})`;
/** how near the boot is in the last picture before he has the ball */
function close(L: Film[]) {
  const all = last(L, 1), left = spare(L, 1); ok('temastan önceki karede krampon topun yanında', pick(all, 0.5) < 0.12 && pick(all, 0.9) < 0.25, `ortanca, %80, %90, en çok ${both((w) => m(...[0.5, 0.8, 0.9, 1].map((u) => pick(last(L, w), u))))} m; bir adımdan az ${both((w) => pc(last(L, w).filter((x) => x < STEP), L))}`);
  ok('boyu yettiği hiçbir topa bir adımdan uzak kalmaz', left.length > 10 && most(left) < STEP, `en çok ${both((w) => m(most(spare(L, w))))} m, ${left.length} temas`); const rest = [L.filter((f) => !timely(f)), L.filter((f) => timely(f) && beside(f))]; console.log(`       buna girmeyen: ilk ${EARLY} adımda alınan ${rest[0].length} (hava ${three(last(rest[0], 1))}), kalçasının yanında alınan ${rest[1].length} (${three(last(rest[1], 1))})`);
}

console.log(`1. İKİLİ MÜCADELE  (${FILMS.length} kayış, ayaktan alınan top ${won.length}; ok topa ya da 60-77° yanına)`);
{
  tell(won); close(won); const near = won.filter(timely), off = (w: 0 | 1) => won.filter((f) => wrong(f, w)); ok('topun olduğu yandaki bacak uzanır', off(1).length < 0.04 * won.length, `ters bacak ${both((w) => pc(off(w), won))}`);
  const closer = near.filter((f) => { const a = f.F[1].slice(f.at - 4, f.at + 1).map((q) => q.air); return a.slice(1).every((x, i) => x < a[i] + 0.02); }); ok('son dört adımda bacak hep topa yaklaşır', closer.length > 0.95 * near.length, `${closer.length}/${near.length}`);
  const half = (f: (x: Film) => boolean) => pick(last(won.filter(f), 1), 0.5), L = half((f) => f.turn > 0), R = half((f) => f.turn < 0); ok('sol ve sağ eşit', Math.abs(L - R) < 0.04, `ortanca ${m(L, R)} m`);
}

console.log(`\n2. MAÇLAR  (bilgisayar kendi kendine, ${MATCHES} maç; kayışlardan bir saniye öncesinden başlayarak çizilir)`);
{
  const run = (seed: number, each: (s: Sim, i: number, go: () => void) => void) => { const s = new Sim({ half: 100, difficulty: [0.45, 0.62, 0.76, 0.95][seed % 4], seed, human: false, style: STYLES[seed % 5] }, [0.8, 0.8]), I = newInput(); s.setPhase('kickoff'); for (let i = 0; i < 60 * 260 && s.phase !== 'full' && !s.so; i++) { each(s, i, () => s.step(DT, I)); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); } return [s.score, s.rng.s, s.ball.x, s.ball.z].join(); };
  const all: Film[] = []; let same = 0; for (let n = 0; n < MATCHES; n++) {
    const seed = 500 + n, downs: number[] = [], log = run(seed, (s, i, go) => { go(); if (s.events.some((e) => e.e === 'slide')) downs.push(i); }); let E: Eye[] = [], on: { p: Pl; f: Film }[] = []; const near = (i: number) => downs.some((d) => i > d - 60 && i < d + 90);
    const again = run(seed, (s, i, go) => { if (!near(i)) { E = []; on = []; go(); return; } if (!E.length) E = eyes(s, seed); const had = new Map(on.map(({ p }) => [p, { ...found(s, p), was: p.slideHit }])); for (const e of E) e.A.prev(); go(); for (const e of E) { dice = e.dice; e.A.update(DT, 1, CAM, i * DT, 900); } for (const e of s.events) if (e.e === 'slide' && !s.rescue.lunge(e.p)) { const f = film(`maç ${seed}, adım ${i}`); on.push({ p: e.p, f }); all.push(f); } for (const { p, f } of on) { const q = had.get(p); if (q && p.slideHit && !q.was && f.at < 0 && f.F[1].length) Object.assign(f, { d: q.d, turn: q.turn, carried: q.carried, at: f.F[1].length - 1 }); if (f.F[1].length < 95) E.forEach((e, w) => f.F[w].push(shot(e.A, p, null))); } });
    if (log === again) same++;
  }
  const C = all.filter((f) => f.at >= 0 && f.carried), L = all.filter((f) => f.at >= 0 && !f.carried), B = [last(L, 0), last(L, 1)]; console.log(`    ${all.length} kayış, ayaktan alınan ${C.length}, boştaki ya da vurulan top ${L.length}`); tell(C); close(C);
  // the leg is chosen as he goes down, by where the ball should be then. When it turns out otherwise he keeps that leg: it does not change in a slide
  const off = (w: 0 | 1) => C.filter((f) => wrong(f, w)); ok('ters bacakta kalan temas az', off(1).length <= 0.2 * C.length, `${both((w) => `${off(w).length}/${C.length}`)}${off(1).map((f) => `; ${f.name}: ${f.at + 1}. adımda ${(f.turn * DEG).toFixed(0)}°, hava ${m(...last([f], 1))} m`).join('')}`);
  ok('boştaki ve vurulan topta boşluk artmaz', pick(B[1], 0.5) < pick(B[0], 0.5) && pick(B[1], 0.9) <= pick(B[0], 0.9) + 0.02, `${both((w) => three(B[w]))} m; buna benzetim 1.77 m'ye kadar izin verir`); ok('çizim maçı değiştirmez', same === MATCHES, `${same}/${MATCHES}`); FILMS.push(...all);
}

console.log('\n3. BACAK');
{
  const W2 = [0, 1] as const, angle = (a: THREE.Quaternion, b: THREE.Quaternion) => 2 * DEG * Math.acos(Math.min(1, Math.abs(a.dot(b))));
  /** degrees a joint of his legs turns from one picture to the next, how much more that is than in the one before, and m by which the way of the ankle changes: from the third picture on */
  const turns = (S: Shot[], from: number) => S.flatMap((q, i) => (i > 2 && q.t >= from && S[i - 1].slide && q.slide ? q.Q.map((x, j) => angle(x, S[i - 1].Q[j])) : [])), snap = (S: Shot[], from = 0) => S.flatMap((q, i) => (i > 2 && q.t >= from && S[i - 1].slide && q.slide ? q.Q.map((x, j) => angle(x, S[i - 1].Q[j]) - angle(S[i - 1].Q[j], S[i - 2].Q[j])) : [])), jolt = (S: Shot[], from: number) => S.flatMap((q, i) => (i > 2 && q.slide && S[i - 2].slide && q.t > from ? [q.ankle.clone().add(S[i - 2].ankle).addScaledVector(S[i - 1].ankle, -2).length()] : []));
  const w = <T,>(f: (S: Shot[]) => T) => W2.map((i) => FILMS.map((x) => f(x.F[i]))), top = (f: (S: Shot[]) => number[]) => w((S) => most(f(S))).map(most), low = (f: (S: Shot[]) => number[]) => w((S) => least(f(S))).map(least), under = (f: (S: Shot[]) => number[]) => w((S) => least(f(S))).map((a) => a.filter((x) => x < 0).length), lead = (g: (q: Shot) => number) => (S: Shot[]) => S.filter((q) => q.slide).map(g), one = (a: number[], d = 0) => `${a[1].toFixed(d)} (önce ${a[0].toFixed(d)})`;
  ok('bir kayışta bacak değişmez', FILMS.every((f) => new Set(f.F[1].filter((q) => q.slide).map((q) => q.leg)).size === 1), `${FILMS.length} kayış`);
  const S = top((x) => snap(x)); ok('eklem tek karede sıçramaz', S[1] < Math.max(45, S[0] + 2), `en çok ${one(S)}° hızlanma`); { const J = top((x) => jolt(x, 0.05)); ok('ayak tek karede yön değiştirmez', J[1] < Math.max(0.14, J[0] + 0.02), `en çok ${one(J, 3)} m`); }
  const end = top((x) => jolt(x, 0.6)), tail = top((x) => turns(x, 0.6)); ok('klip biterken sıçramaz', end[1] < end[0] + 0.01 && tail[1] < tail[0] + 2, `son 0.5 s: ayak ${one(end, 3)} m, eklem tek karede ${one(tail)}°, hızlanma ${one(top((x) => snap(x, 0.6)))}°`);
  { const far = FILMS.map((f) => most(f.F[1].flatMap((q, i) => (q.slide && q.t > 0.75 && f.F[0][i].leg === q.leg ? [q.ankle.distanceTo(f.F[0][i].ankle)] : [])))); ok('kalkarken bacak yine çizilen yerde', most(far) < 0.01, `en çok ${(100 * most(far)).toFixed(1)} cm`); }
  // out of a wide stride the clip itself folds a knee the wrong way for a picture or two: this leg must not add to it
  const bent = lead((q) => q.knee), knee = low(bent), back = under(bent); ok('diz ters bükülmez, önceki resimde olandan başka', back[1] <= back[0] && knee[1] > Math.min(0, knee[0]) - 0.1, `${one(back)} kayışta, en az ${one(knee, 1)}°`);
  const up = top(lead((q) => q.up)), out = top(lead((q) => q.out)), in_ = low(lead((q) => q.out)), toes = top(lead((q) => q.toes)); ok('kalça ve bilek sınırında', up[1] < 129 && out[1] < 50 && in_[1] > Math.min(-30, in_[0]) && toes[1] < 54, `yukarı ${one(up)}°, dışa ${one(out)}°, içe ${one(in_)}°, parmak ucu ${one(toes)}°`);
  const deep = top(lead((q) => q.deep)); ok('krampon çimin altına girmez', deep[1] < Math.max(0.02, deep[0] + 0.005), `en çok ${(100 * deep[1]).toFixed(1)} cm (önce ${(100 * deep[0]).toFixed(1)})`); { const near = lead((q) => q.head), H = under(near); ok('krampon kafaya öncekinden sık değmez', H[1] <= H[0], `${one(H)} kayışta; en yakın ${one(low(near), 2)} m`); }
  { const into = (L: Film[]) => W2.map((i) => L.map((f) => -least(f.F[i].slice(f.at, f.at + 15).map((q) => q.air)))), had = FILMS.filter((f) => f.at >= 0), a = into(had.filter(timely)), b = into(had.filter((f) => !timely(f))); ok('krampon topun içinden geçmez', pick(a[1], 0.9) <= Math.max(0.03, pick(a[0], 0.9)), `temastan sonra 0.25 s, ortanca, %90, en çok ${both((i) => three(a[i]))} m; ilk ${EARLY} adımda alınanlar ${both((i) => three(b[i]))}`); }
  { const slow = cases.filter((_, i) => i % 9 === 0).map((c) => duel(c)).filter((f) => f && f.at >= EARLY && f.carried) as Film[], fast = slow.map((f) => duel(JSON.parse(f.name), 3)!), gap = W2.map((w) => fast.map((f, i) => Math.abs(f.F[w][f.at].air - slow[i].F[w][slow[i].at].air))); ok('180 Hz ekranda da aynı yerde', most(gap[1]) < 0.06, `${fast.length} temas, fark en çok ${both((w) => (100 * most(gap[w])).toFixed(1))} cm`); ok('çizim ikili mücadeleyi değiştirmez', slow.slice(0, 30).every((f) => duel(JSON.parse(f.name), 1, false)!.log === f.log)); }
  { const s = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8]), p = s.ps[4], o = s.ps[20]; s.setPhase('play'); s.set = null; for (const q of s.ps) q.off = q !== p && q !== o; Object.assign(o, { x: 0.8, z: 3.4, face: Math.PI }); s.putBall(0.7, 3); s.gain(o); Object.assign(p, { x: 0, z: 0, vz: 6, face: 0, wz: 1 }); const E = eyes(s, 3); s.slide(p); let far = 0; for (let i = 0; i < 14; i++) { step(E, s, newInput(), i); const A = E[1].A, a = shot(A, p, o).ankle; A.update(0, 1, CAM, i * DT, 900); far = Math.max(far, a.distanceTo(shot(A, p, o).ankle)); } ok('duran resimde bacak kıpırdamaz', far < 1e-6, `${(1000 * far).toFixed(3)} mm`); }
}

console.log('\n4. NEREDEN ALMAMALI  (tam açılmış bacak, yirmi oyuncunun ortancası, m; "oyun" = benzetimin ayaktaki topu verdiği en uzak yer)');
{
  const angles = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90], reach = angles.map(() => [[], []] as number[][]), gives = angles.map((a) => { let far = 0; for (let d = 0.3; d <= FULL + 1e-9; d += 0.01) if (hyp(d * Math.sin(a / DEG), d * Math.cos(a / DEG) - AHEAD) < ROUND) far = d; return far; });
  for (let who = 1; who < 22; who++) for (const side of [1, -1]) { if (who === 11) continue; const s = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: false }), p = s.ps[who]; s.setPhase('play'); s.set = null; for (const q of s.ps) q.off = q !== p; s.putBall(0, 20); Object.assign(p, { x: 0, z: 0, vz: 7, face: 0 }); const E = [eyes(s, who)[1]], A = E[0].A; s.setState(p, 'slide', side > 0 ? 'slide_M' : 'slide'); p.vz = 9.2; p.slideHit = true; for (let i = 0; i < 16; i++) step(E, s, newInput(), i);
    const G: Rig = A.a[who].view.rig, sc = A.a[who].view.root.scale, keep = G.list.map((q) => q.quaternion.clone()); angles.forEach((deg, i) => [1, -1].forEach((own, j) => { const g = (d: number) => { const x = d * Math.sin(deg / DEG) * side * own, z = d * Math.cos(deg / DEG); G.list.forEach((q, n) => q.quaternion.copy(keep[n])); G.fk(); A.lead.lay(G, side > 0 ? 'L' : 'R', new V3(x / sc.x, BALL / sc.y, z / sc.x), BALL / sc.x, 1); A.ball.set(p.x + x, BALL, p.z + z); return shot(A, p, null).air; }; let far = 0; for (let d = 0.4; d < 1.8; d += 0.02) if (g(d) < 0.02) far = d; reach[i][j].push(far); })); }
  const R = reach.map((r) => r.map((x) => pick(x, 0.5))), row = (n: string, a: number[]) => console.log(`    ${n.padEnd(30)}${a.map((x) => (x ? x.toFixed(2) : '-').padStart(6)).join('')}`); console.log(`    ${'topun kayış yönüne açısı'.padEnd(30)}${angles.map((a) => `${a}°`.padStart(6)).join('')}`); row('o yandaki bacak değer', R.map((r) => r[0])); row('ters bacak değer', R.map((r) => r[1])); row('oyun verir', gives); row('fazlası (bir adım düşülmüş)', gives.map((g, i) => Math.max(0, g - R[i][0] - STEP)));
  const reaches = (f: Film) => { const i = Math.min(angles.length - 1, Math.round(Math.abs(f.turn * DEG) / 10)); return f.d < R[i][0] + STEP; }, out = won.filter((f) => !reaches(f)); console.log(`    ikili mücadelede doğal erişimin dışında alınan ${out.length}/${won.length}${out.length ? `: açı ortanca ${pick(out.map((f) => Math.abs(f.turn * DEG)), 0.5).toFixed(0)}°, en çok ${most(out.map((f) => Math.abs(f.turn * DEG))).toFixed(0)}°; aradaki hava ${three(last(out, 1))} m` : ''}`);
  ok('düz önde bacak oyunun verdiği yere bir adım kala yetişir', gives[0] - R[0][0] - STEP < 0.12 && R[0][0] > 1.1, `${m(R[0][0], gives[0])} m`);
}
console.log(bad ? `\n${bad} HATA, ${((Date.now() - started) / 1000).toFixed(0)} s` : `\nHEPSİ GEÇTİ, ${((Date.now() - started) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
