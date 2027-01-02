// node --experimental-transform-types tools/trapclock.ts [lab] - a ball comes to his chest and the match finds out on the way that it is there sooner or later than it thought: a rival slows him down, the ball is met elsewhere. The real Actors with real bones, without a browser
// 1. laboratory: the same man twice, once he knows the moment from the start, once it leaps. His trunk makes up for it on the way, no picture has all of it, and when the ball is there he is where he belongs
// 2. whole matches: the same for every ball that is taken on the chest. `lab` leaves them out
// The number before the arrow is what this tool said while the clip was drawn at whatever moment the match had just worked out. The exit code is 1 when a limit is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, newRub, type Input, type Pl } from '../src/game/types.ts';
import { CLIPS } from '../src/player/clips.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { CH, Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, T0 = Date.now(), HIT = CLIPS.chest.hit; let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'FAIL'} ${name.padEnd(58)} ${note}`); };
const most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity), num = (x: number, n = 1) => x.toFixed(n);

// the real Actors with real bones; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, ch, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; W.window = W;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), { Body, newCue } = await import('../src/player/body.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera(), BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');

// ------------------------------------------------------------------ 1. one man
/** `leap` = s by which the moment comes nearer all at once, less than 0 = it goes further away, with `left` s still to go; `v` = m/s he runs at, and what is left of it from there on; pictures a second, and how fast time runs: a replay is slower */
interface Case { leap: number; left: number; v: number; slows: number; hz: number; pace: number; pressed: boolean; seed: number }
interface Pic { t: number; head: number[]; feet: number[][]; locked: boolean[]; trunk: number; clock: number; shirt: number }
function trap(c: Case): Pic[] {
  R = new Rng(c.seed); const view = W.__view({ height: 1, bulk: 1 }), b: any = new Body(view), C: any = newCue(), dt = c.pace / c.hz, S = 1.1, film: Pic[] = [], local = (n: string, x = 0, y = 0, z = 0) => new V3(x, y, z).applyQuaternion(view.rig.wq[view.rig.idx[n]]).add(view.rig.wp[view.rig.idx[n]]).multiplyScalar(S); view.root.scale.multiplyScalar(S);
  C.ball = new V3(); C.wish = 1; C.vz = c.v; for (let i = Math.round(-1.2 / dt); i * dt < 0.6; i++) {
    const t = i * dt, known = t >= -c.left - 1e-9, told = Math.min(0.25, -t + (known ? 0 : c.leap)), near = told < 0.25 || t > -0.4; C.vz = known ? c.v - c.slows : c.v; C.z += C.vz * dt; C.own = t > 0;
    const drop = Math.max(0, t - 0.05), y = t < 0 ? 1.27 - 2.4 * t - 4.9 * t * t : Math.max(0.3, 1.27 - 4.9 * drop * drop), at = C.z + 0.31 + Math.max(0, -t) * 9; C.ball.set(0.05, y, at); C.look.copy(C.ball); C.nose.copy(C.ball); C.track = 0; C.clip = ''; C.hit = null; C.t = 0;
    if (near && t < 0.45) { C.clip = 'chest'; C.t = Math.max(0, HIT - told); C.track = 19; C.hit = { part: 'chest', x: 0.05, y: Math.min(y, 1.27), z: C.z + 0.31, dt: told, dx: 0, dz: 1 }; }
    C.rub = c.pressed ? { ...newRub(), x: 0.9, z: 0.3, d: 0.8, press: 0.5, lean: 0.3, edge: -0.35, jx: known ? -0.3 : 0, jz: known ? -0.15 : 0 } : null; b.update(dt, C, i * dt);
    const P = b.pose; film.push({ t, head: local('head').toArray(), feet: ['footL', 'footR'].map((n) => local(n).add(new V3(C.x, 0, C.z)).toArray()), locked: b.ft.map((F: any) => F.lock && F.level), trunk: P[CH.pitch] + P[CH.spF] + P[CH.chF], clock: b.upT, shirt: Math.hypot(local('chest', 0, 0.06, 0.1).x - 0.05, local('chest', 0, 0.06, 0.1).z - 0.31) });
  }
  return film;
}
/** m/s his head has in every picture, seen from where he is on the pitch, in the time of the match */
const speeds = (f: Pic[]) => f.map((q, i) => (i ? Math.hypot(...q.head.map((x, j) => x - f[i - 1].head[j])) / (q.t - f[i - 1].t) : 0));
/** cm more than in the pictures on either side of it: what the eye takes for a hop. At 60 pictures a second, others are brought to that */
const hops = (f: Pic[]) => { const v = speeds(f); return v.map((x, i) => (i > 1 && i < v.length - 1 && f[i].t > -0.45 && f[i].t < 0.3 ? (100 * (x - Math.max(v[i - 1], v[i + 1]))) / 60 : 0)); };
const SEEDS = [1, 2, 3, 4], base: Case = { leap: 0.05, left: 0.117, v: 7.9, slows: 2.2, hz: 60, pace: 1, pressed: true, seed: 1 };
/** cm a boot that stands flat goes in a picture at most, at 60 of them a second */
const slides = (f: Pic[]) => most(f.flatMap((p, i) => (i ? [0, 1].flatMap((s) => (p.locked[s] && f[i - 1].locked[s] ? [(100 * Math.hypot(p.feet[s][0] - f[i - 1].feet[s][0], p.feet[s][2] - f[i - 1].feet[s][2])) / (p.t - f[i - 1].t) / 60] : [])) : [])));
/** each case beside the man who has known it all along */
const pairs = (L: Partial<Case>[]) => L.flatMap((q) => SEEDS.map((seed) => { const c = { ...base, ...q, seed }, f = trap(c), twin = trap({ ...c, leap: 0 }), on = f.findIndex((p) => p.t > -1e-6), v = speeds(f), w = speeds(twin); return { c, f, twin, hop: most(hops(f)), even: most(hops(twin)), fast: most(v.map((x, i) => (f[i].t > -0.45 && f[i].t < 0.3 ? x - Math.max(w[i - 1] ?? 0, w[i], w[i + 1] ?? 0) : 0))), late: Math.abs(f[on].clock - twin[on].clock), bent: Math.abs(f[on].trunk - twin[on].trunk), gap: 100 * (f[on].shirt - twin[on].shirt), slid: slides(f), slides: slides(twin) }; }));
const LEAPS = [0.017, 0.033, 0.05, 0.067], LEFTS = [0.2, 0.15, 0.117, 0.083, 0.05], /** the cases, and what they said before: the hop of his head, cm, how much faster it went than that of the man who knew, m/s, and how far off his trunk was with the ball there, degrees */ GROUPS: [string, Partial<Case>[], number, number, number][] = [
  ['the one that was seen: 50 ms, 117 ms before the ball', [{}, { pressed: false }, { slows: 0 }], 8.8, 4.9, 0],
  ...([[30, 5.8, 3.0, 0], [60, 9.8, 6.3, 0], [144, 7.9, 6.0, 7.1]] as const).map(([hz, ...was]): [string, Partial<Case>[], number, number, number] => [`${hz} pictures a second`, LEAPS.flatMap((leap) => LEFTS.map((left) => ({ leap, left, hz }))), ...was]),
  ['a replay at a quarter of the pace', LEAPS.flatMap((leap) => LEFTS.map((left) => ({ leap, left, pace: 0.25 }))), 4.9, 4.2, 6.7],
  ['nobody at his side', LEAPS.flatMap((leap) => LEFTS.map((left) => ({ leap, left, pressed: false, slows: 0, v: 4 }))), 9.8, 5.9, 0],
  ['a long leap', [0.083, 0.1, 0.15].flatMap((leap) => [0.117, 0.083, 0.05].flatMap((left) => [60, 144].map((hz) => ({ leap, left, hz })))), 11.7, 7.2, 22],
  ['later than he thought', [-0.017, -0.033, -0.05].flatMap((leap) => LEFTS.map((left) => ({ leap, left }))), 1.0, 1.0, 0]];

console.log('1. One man: the moment the ball is at his chest leaps while he gets ready for it');
for (const [name, L, hop, fast, bent] of GROUPS) {
  const a = pairs(L), g = (k: 'hop' | 'even' | 'fast' | 'late' | 'bent' | 'gap' | 'slid' | 'slides') => most(a.map((q) => q[k])), long = name === 'a long leap'; console.log(`  ${name}`);
  ok('  his head does not hop', a.every((q) => q.hop < q.even + 2) && g('hop') < g('even') + 1.5 && g('fast') < 4, `${num(hop)} -> ${num(g('hop'))} cm, ${num(g('even'))} when he knows; ${num(fast)} -> ${num(g('fast'))} m/s faster than then`);
  ok('  he is ready when the ball is there, on the same boots', g('late') < (long ? 0.08 /* too late for anybody: his shirt is there, the rest of it comes after */ : 1e-3) && g('bent') < (long ? 10 : 0.5) && g('gap') < 1.5 && g('slid') < g('slides') + 0.15, `trunk ${num(bent)} -> ${num(g('bent'))} deg off, ${num(1000 * g('late'), 0)} ms late, shirt ${num(g('gap'))} cm further away`);
}

// ------------------------------------------------------------------ 2. matches
function match(seed: number, m: number, hz: number) {
  R = new Rng(12345 + m); const luck = new Rng(777 + m), s: any = new Sim({ half: 110, difficulty: 0.76, seed, human: true, style: STYLES[1 + (m % 2)] }, [0.8, 0.8]), I: Input = newInput(), idle = newInput(), A: any = new Actors(s, TEAM, TEAM), game: any = (W.__game = { S: s, ctl: {} }), dt = 1 / hz; s.wet = 1; (0, eval)(BOT);
  const o = { balls: 0, leaps: 0, pace: [] as number[], back: 0, late: [] as number[], hops: [] as { by: number; note: string }[] }, films: any[][] = Array.from({ length: 22 }, () => []), told: any[] = []; let acc = 0;
  for (const p of s.ps as Pl[]) { const a = A.a[p.id], f = a.update; a.update = function (d: number, C: any, t: number) { told[p.id] = C.clip === 'chest' ? { t: C.t, dt: C.hit.dt } : null; f.call(this, d, C, t); }; }
  const cut = () => { A.sync(true); films.forEach((l) => (l.length = 0)); }; s.setPhase('kickoff');
  for (let i = 0; i < hz * 245 && s.phase !== 'full' && !s.so; i++) {
    for (acc += dt; acc >= DT - 1e-9; acc -= DT) { { const own = R; R = luck; game.ctl.bot(I); R = own; } A.prev(); s.step(DT, ['play', 'setpiece', 'kickoff'].includes(s.phase) ? I : idle); for (const b of BTNS) I[b].pressed = I[b].released = false; for (const e of s.events) if (e.e === 'phase' && e.p === 'setpiece') { if (s.set?.kind === 'throwin') A.ease(); else cut(); } s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) { s.afterGoal(s.lastGoal === 0 ? 1 : 0); cut(); } if (s.phase === 'half') { s.nextHalf(); cut(); } }
    A.update(dt, Math.min(1, acc / DT), CAM, i * dt, 900);
    for (const p of s.ps as Pl[]) { const l = films[p.id], a = A.a[p.id], now = told[p.id], was = l.at(-1); if (!p.idx || p.off || p.state !== 'move') { l.length = 0; continue; } const h = A.joint(a, a.view.rig.idx.head, new V3()).sub(a.view.root.position).toArray(), same = now && was?.now, leap = same ? now.t - was.now.t - dt : 0; if (now && !was?.now) o.balls++;
      if (same) { if (Math.abs(leap) > 0.012) o.leaps++; if (leap > -0.05 - 2 * dt && (leap < 0.05 + 2 * dt || now.dt > 0)) { o.pace.push((a.upT - was.clock) / dt); if (a.upT < was.clock - 1e-6) o.back++; } if (now.dt <= 1e-6 && was.now.dt > 1e-6) o.late.push(1000 * Math.abs(now.t - a.upT)); }
      l.push({ h, now, leap, clock: a.upT, t: s.now }); const n = l.length; if (n > 3 && l[n - 2].now && l[n - 2].now.dt > -0.01) { const d = [3, 2, 1].map((j) => (100 * Math.hypot(...l[n - j].h.map((x: number, k: number) => x - l[n - j - 1].h[k])) * hz) / 60); if (Math.abs(l[n - 2].leap) > 0.012) o.hops.push({ by: d[1] - Math.max(d[0], d[2]), note: `${seed} t${l[n - 2].t.toFixed(2)} id${p.id} ${d.map((x) => num(x)).join(' ')} cm` }); } if (n > 6) l.shift(); }
  }
  return o;
}
if (process.argv[2] !== 'lab') { console.log('\n2. Matches'); for (const [seed, m, hz, pace, back, hop] of [[733, 0, 60, 2, 0, 2.4], [214, 1, 30, 1.5, 0, 1.5], [58, 2, 144, 3.4, 10, 4.8], [1207, 3, 60, 2, 0, 2.6]]) { const o = match(seed, m, hz), h = [...o.hops].sort((a, b) => b.by - a.by); ok(`seed ${seed}, ${hz} pictures a second`, o.balls > 9 && o.leaps > 9 && most(o.pace) < 2.51 && !o.back && most(o.late) < 20 && (h[0]?.by ?? 0) < 3, `${o.balls} balls, ${o.leaps} leaps; he moves ${num(pace)} -> ${num(most(o.pace))} times as quick as drawn at most, ${back} -> ${o.back} times backwards, ${num(most(o.late), 0)} ms late at the ball; hop ${num(hop)} -> ${num(h[0]?.by ?? 0)} cm ${h[0]?.note ?? ''}`); } }
console.log(bad ? `\n${bad} FAILED` : `\nall within limits, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
