// node --experimental-transform-types tools/plantstep.ts - a man who brakes and turns until his way is behind him goes over from running forwards to running backwards, and back. The real Actors with real bones, without a browser
// 1. laboratory: he pulls up while the way he faces sweeps past that point for a few steps. His head goes on as fast as it was, it does not wait for a picture and then leap
// 2. whole matches: the same for everybody without a ball at his feet or a clip of his own, and the boots he turns on stay where they are
// The number before the arrow is what this tool said while a change of direction still gave the pose his momentum a second time (body.ts, "a change of plan"). The exit code is 1 when a limit is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); };
const most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length, pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * u)] ?? NaN, num = (x: number) => x.toFixed(2);

// the real Actors with real bones; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, ch, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; W.window = W;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), { Body, newCue } = await import('../src/player/body.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera(), BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');

/** cm a point moves in every picture, seen from where he is on the pitch */
const moves = (at: number[][]) => at.map((p, i) => (i ? 100 * Math.hypot(...p.map((x, j) => x - at[i - 1][j])) : 0));
/** and how much more of it there is in picture `i` than in the ones around it */
const hop = (d: number[], i: number) => d[i] - Math.max(d[i - 1], d[i + 1]);

// ------------------------------------------------------------------ 1. one man
/** He runs at `v` m/s and pulls up; for `n` steps of the simulation the way he faces is further from his run than the limit, then he turns back. Returns the worst hop of his head, cm */
function sweep(n: number, v: number, side: number, seed: number, hz: number) {
  R = new Rng(seed); const view = W.__view({ height: 1, bulk: 1 }), b: any = new Body(view), C: any = newCue(), q = hz / 60, at: number[][] = []; view.root.scale.multiplyScalar(1.1); let f = 0.25 * side, back = false;
  for (let i = 0; i < 100 * q; i++) {
    const t = i / q - 60, turn = 10 + n / 2; f += t < 0 || t >= 2 * turn ? 0 : ((t < turn ? 0.15 : -0.15) * side) / q; C.f = f; C.vz = v - Math.max(0, Math.min(16, t)) * 0.2; C.z += C.vz / hz; C.wish = 1; C.look.set(Math.sin(f) * 20, 0.2, C.z + Math.cos(f) * 20);
    b.update(1 / hz, C, i / hz); back ||= b.back; const h = view.rig.wp[view.rig.idx.head], c = Math.cos(f), s = Math.sin(f); at.push([(h.x * c + h.z * s) * 1.1, h.y * 1.1, (h.z * c - h.x * s) * 1.1]);
  }
  const d = moves(at); return { back, hop: most(d.flatMap((_, i) => (i > 55 * q && i < d.length - 1 ? [hop(d, i)] : []))) };
}

// ------------------------------------------------------------------ 2. matches, the same as in stride.ts and two more
interface Pic { t: number; back: boolean; head: number[]; hip: number[]; feet: { x: number; z: number; flat: boolean }[] }
interface Found { /** changes of direction */ turns: number; /** hops of more than 2 cm in the pictures right after one */ hops: string[]; /** more than 12 cm and out of all proportion, the rule of stride.ts */ jumps: string[]; /** boots flat on the turf in the 20 pictures after one, cm/s */ slide: number[] }
function match(seed: number, m: number): Found {
  R = new Rng(12345 + m); const luck = new Rng(777 + m), s: any = new Sim({ half: 110, difficulty: 0.76, seed, human: true, style: STYLES[1 + (m % 2)] }, [0.8, 0.8]), I: Input = newInput(), idle = newInput(), A: any = new Actors(s, TEAM, TEAM), game: any = (W.__game = { S: s, ctl: {} }), o: Found = { turns: 0, hops: [], jumps: [], slide: [] }; s.wet = 1; (0, eval)(BOT);
  const films: Pic[][] = Array.from({ length: 22 }, () => []);
  /** one unbroken film of a man on his feet is over */
  const look = (l: Pic[], id: number) => {
    const turned = l.map((q, i) => i > 0 && q.back !== l[i - 1].back), since = (i: number, n: number) => turned.slice(Math.max(0, i - n + 1), i + 1).includes(true); o.turns += turned.filter(Boolean).length;
    for (const w of ['head', 'hip'] as const) { const d = moves(l.map((q) => q[w])); for (let i = 3; i < l.length - 1; i++) { const by = hop(d, i), note = `${seed} ${w === 'head' ? 'baş' : 'kalça'} ${d.slice(i - 1, i + 2).map((x) => x.toFixed(1)).join(' ')} cm t${l[i].t.toFixed(2)} id${id}`; if (by > 2 && since(i, 4)) o.hops.push(note); if (d[i] > 12 && d[i] > 1.8 * Math.max(d[i - 1], d[i + 1])) o.jumps.push(note); } }
    for (let i = 1; i < l.length; i++) if (since(i, 20)) for (const j of [0, 1]) { const p = l[i - 1].feet[j], q = l[i].feet[j]; if (p.flat && q.flat) o.slide.push((100 * Math.hypot(q.x - p.x, q.z - p.z)) / DT); }
    l.length = 0;
  };
  const cut = () => { A.sync(true); films.forEach(look); }; s.setPhase('kickoff');
  for (let i = 0; i < 60 * 245 && s.phase !== 'full' && !s.so; i++) {
    { const own = R; R = luck; game.ctl.bot(I); R = own; } A.prev(); s.step(DT, ['play', 'setpiece', 'kickoff'].includes(s.phase) ? I : idle); for (const b of BTNS) I[b].pressed = I[b].released = false; for (const e of s.events) if (e.e === 'phase' && e.p === 'setpiece') { if (s.set?.kind === 'throwin') A.ease(); else cut(); } s.events.length = 0;
    if (s.phase === 'goal' && s.phaseT > 0.6) { s.afterGoal(s.lastGoal === 0 ? 1 : 0); cut(); } if (s.phase === 'half') { s.nextHalf(); cut(); } A.update(DT, [0, 0.5][m % 2], CAM, i * DT, 900);
    for (const p of s.ps as Pl[]) { // a keeper's little jumps are his own
      if (!p.idx) continue; const l = films[p.id], a = A.a[p.id], G: Rig = a.view.rig, r = a.view.root.position; if (p.state !== 'move' || p.off) { look(l, p.id); continue; } const at = (n: string): THREE.Vector3 => A.joint(a, G.idx[n], new V3());
      l.push({ t: s.now, back: a.back, head: at('head').sub(r).toArray(), hip: at('hips').sub(r).toArray(), feet: ['L', 'R'].map((S, j) => { const { x, z } = at('foot' + S), F = a.ft[j]; return { x, z, flat: F.lock && F.mode === 'gait' && Math.abs(F.pit) < 0.05 }; }) });
    }
  }
  films.forEach(look); return o;
}

console.log('1. Tek oyuncu: fren yaparken yüzü koşusundan uzaklaşır, birkaç adım geri koşar, geri döner');
const SWEEP: [number, number, number][] = [[2, 0.37, 0.89], [4, 1.12, 1.72], [8, 0.43, 1.41], [28, 0.37, 0.64]];
for (const [n, was, worst] of SWEEP) { const all = (hz: number) => [4, 5, 6, 7].flatMap((v) => [1, -1].flatMap((side) => Array.from({ length: 12 }, (_, i) => sweep(n, v, side, i + 1, hz)))), a = all(60), hops = a.map((q) => q.hop), often = most(all(180).map((q) => q.hop)); ok(`sınırın ötesinde ${n} adım, başı karede ne kadar sıçrar`, mean(hops) < was * 0.8 && most(hops) < worst && often < worst && a.every((q) => q.back), `ort ${num(was)} -> ${num(mean(hops))} cm, en çok ${num(worst)} -> ${num(most(hops))}, üç kat sık çizimde ${num(often)}`); }
console.log('\n2. Maçlar'); const E = [733, 214, 58, 1207].map(match), hops = E.flatMap((e) => e.hops), jumps = E.flatMap((e) => e.jumps), slide = E.flatMap((e) => e.slide);
ok('ileri ile geri koşu arasında gövde atılmaz (2 cm)', hops.length < 30, `159 -> ${hops.length}, ${E.reduce((n, e) => n + e.turns, 0)} geçişte; ${hops.slice(0, 5).join('; ')}`);
ok('kimsenin başı ve kalçası sıçramaz (12 cm)', !jumps.length, `1 -> ${jumps.length} ${jumps.slice(0, 5).join('; ')}`);
ok('geçişten sonra düz basan ayak kaymaz', mean(slide) < 6.5 && pick(slide, 0.99) < 69, `ort 6.49 -> ${num(mean(slide))} cm/s, %99 69.23 -> ${num(pick(slide, 0.99))}`);
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
