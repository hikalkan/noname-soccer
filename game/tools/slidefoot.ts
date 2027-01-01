// node --experimental-transform-types tools/slidefoot.ts - a slide at a man who simply runs with the ball: is the boot there when he loses it?
// 1. how far the leg really gets, step by step, on the real bones of every man  2. duels of two people, slide button against arrows, from every side, near and far: how far away the ball was and how much air the picture still showed
// 3. what a slide does to a loose ball and to a shot is as it was  4. whole matches of the computer
// "eski" is the same slide as it was before: the boot had a ball at somebody's foot from 1.77 m, whatever the leg was doing. Limits are written here on purpose, not imported. The exit code is 1 when one is broken
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { legOut, SLIDE } from '../src/game/ai.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, hyp = Math.hypot, dice = new Rng(7); let bad = 0; Math.random = () => dice.next();
/** metres: the ball, a boot, and what a slide and a man who comes at it close in one step. Never further than FAR from the middle of him (tools/shamcheck.ts has the same); air between him and the ball in the last picture before he has it, in the middle and at most */
const BALL = 0.11, BOOT = 0.05, STEP = 0.17, FAR = 1.5, AIR = [0.5, 0.8];
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); }, pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, m = (...a: number[]) => a.map((x) => x.toFixed(2)).join(' / ');
/** the same work with the old reach and with the one of today */
const NOW = { ...SLIDE }, both = <T>(f: () => T): [T, T] => { Object.assign(SLIDE, { FROM: 99, FULL: 99 }); const old = f(); Object.assign(SLIDE, NOW); return [old, f()]; };

// the real Actors with real bones; only skin and canvas are left out, see footpose.ts
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
const picture = (A: any, s: Sim, I: Input | Input[], i: number) => { A.prev(); s.step(DT, I); A.update(DT, 1, CAM, i * DT, 900); };

/** a part of him, from bone to bone, and how thick it is */
interface Limb { a: THREE.Vector3; b: THREE.Vector3; r: number }
function limbs(A: any, p: Pl): Limb[] {
  const a = A.a[p.id], I = a.view.rig.idx, at = (n: string, y = 0, z = 0): THREE.Vector3 => A.joint(a, I[n], new V3(), 0, y, z), L: Limb[] = [{ a: at('hips'), b: at('neck'), r: 0.14 }];
  for (const q of ['L', 'R']) L.push({ a: at('toe' + q, 0.01, 0.065), b: at('foot' + q, -0.02, 0.03), r: BOOT }, { a: at('foot' + q, -0.045, -0.045), b: at('foot' + q, -0.02, 0.03), r: BOOT }, { a: at('shin' + q), b: at('foot' + q), r: 0.055 }, { a: at('thigh' + q), b: at('shin' + q), r: 0.08 }); return L;
}
const line = new THREE.Line3(), spot = new V3(), air = (L: Limb[], b: THREE.Vector3) => Math.min(...L.map((l) => line.set(l.a, l.b).closestPointToPoint(b, true, spot).distanceTo(b) - l.r)) - BALL;

// ---------------------------------------------------------------- 1
console.log('1. BACAK  (yirmi oyuncu, iki yön, üç hız: gövdenin ortasından krampon ucu + top + bir adımda kapanan yol)');
{
  const reach: number[][] = Array.from({ length: 31 }, () => []); for (let who = 1; who < 22; who++) for (const clip of ['slide', 'slide_M']) for (const v of [2, 5, 8]) {
    if (who === 11) continue; const s = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: false }), p = s.ps[who], I = newInput(); s.setPhase('play'); s.set = null; for (const q of s.ps) q.off = q !== p; s.putBall(0, 20); Object.assign(p, { x: 0, z: 0, vx: 0, vz: v, face: 0 }); const A: any = new Actors(s, TEAM, TEAM); A.sync(true);
    for (let i = 0; i < 3; i++) picture(A, s, I, i); s.setState(p, 'slide', clip); p.face = 0; p.vx = 0; p.vz = Math.max(9.2, v + 2.2); p.slideHit = true; for (let i = 1; i <= 30; i++) { picture(A, s, I, i); reach[i].push(Math.max(...limbs(A, p).flatMap((l) => [l.a, l.b].map((q) => hyp(q.x - p.x, q.z - p.z) + l.r))) + BALL + STEP); }
  }
  const at = [3, 5, 7, 9, 12, 18, 30]; console.log(`    adım                  ${at.map((i) => String(i).padStart(5)).join('')}\n    en kısa bacak, m      ${at.map((i) => pick(reach[i], 0).toFixed(2).padStart(5)).join('')}\n    en uzun bacak, m      ${at.map((i) => pick(reach[i], 1).toFixed(2).padStart(5)).join('')}\n    oyunun verdiği, m     ${at.map((i) => legOut(i * DT).toFixed(2).padStart(5)).join('')}   (eski hep 1.77)`);
  const over = reach.slice(3).map((a, i) => legOut((i + 3) * DT) - pick(a, 0.5)); ok('oyun bacağa yetişemeyeceği yeri vermez', Math.max(...over) < 0.1, `ortanca oyuncudan en çok ${m(Math.max(...over))} m fazla (eski ${m(1.77 - pick(reach[18], 0.5))})`);
}

// ---------------------------------------------------------------- 2
/** the man with the ball runs up the pitch at `v` m/s, no trick and no shot; the other one goes down `far` m from him, `from` = radians off the way he runs: 0 = he comes at him. `way` = up or down the pitch */
interface Duel { team: 0 | 1; way: 1 | -1; v: number; from: number; far: number; seed: number; /** he strikes: the button goes down at this step, seen from the slide */ shoots?: number; /** he has just lost it: it rolls on ahead of him */ loose?: boolean }
interface Told { end: 'top' | 'adam' | 'boş'; /** the ball was at his foot, and he was not striking it */ carried: boolean; d: number; air: number; foul: boolean; shot: boolean; stopped: boolean; trail: string }
const button = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on && q.down ? q.t + DT : 0; q.down = on; };
function duel(c: Duel, draw = false): Told | null {
  const { team, way: k, v } = c, s = new Sim({ half: 600, difficulty: 0.76, seed: c.seed, human: true, seats: [0, 1], style: STYLES[1] }, [0.8, 0.8]), o = s.ps[team * 11 + 9], p = s.ps[(1 - team) * 11 + 4], b = s.ball, I = [newInput(), newInput()], his = I[team], my = I[1 - team], x0 = c.shoots === undefined ? -20 : 18;
  s.dir = (team ? -k : k) > 0 ? [1, -1] : [-1, 1]; s.setPhase('play'); s.set = null; s.now = 20; for (const q of s.ps) { s.resetPl(q); q.off = q !== o && q !== p; } s.people.all[team].man = o; s.people.all[1 - team].man = p;
  Object.assign(o, { x: x0 * k, z: 0, vx: v * k, face: (Math.PI / 2) * k, ph: (c.seed % 7) / 7 }); Object.assign(p, { x: -40 * k, z: 25 * k }); s.putBall(o.x + 0.6 * k, 0); s.gain(o); s.sinceKick = 2; his.mx = k * Math.min(1, v / 5.8); his.sprint = v > 6;
  const strike = (t: number) => { if (c.shoots !== undefined) button(his, 'shoot', t >= c.shoots && t < c.shoots + 8); }; for (let t = -30; t < 0; t++) { strike(t); s.step(DT, I); } if (b.owner !== o) return null;
  const x = o.x + (v * 0.2 + Math.cos(c.from) * c.far) * k, z = o.z + Math.sin(c.from) * c.far * k; if (c.loose) { b.owner = null; b.vx = (v + 3) * k; s.sinceKick = 0.5; o.cool = o.daze = 1; } const l = hyp(b.x - x, b.z - z) || 1, ux = (b.x - x) / l, uz = (b.z - z) / l;
  s.resetPl(p); Object.assign(p, { x, z, vx: ux * 6, vz: uz * 6, face: Math.atan2(ux, uz) }); my.mx = ux; my.mz = uz; s.events.length = 0; const A: any = draw ? new Actors(s, TEAM, TEAM) : null; A?.sync(true);
  const r: Told = { end: 'boş', carried: false, d: 0, air: 0, foul: false, shot: false, stopped: false, trail: '' }, trail: number[] = []; let went = false, L: Limb[] = [], B = new V3();
  for (let t = 0; t < 72 && s.phase === 'play'; t++) {
    strike(t); button(my, 'slide', t < 3); const was = p.slideHit, had = b.owner === o, struck = o.state === 'kick'; if (A && went && !was) { L = limbs(A, p); B = new V3(b.x, b.y, b.z); } const d = hyp(b.x - p.x, b.z - p.z); if (A) picture(A, s, I, t); else s.step(DT, I); trail.push(b.x, b.z, p.x, p.z);
    if ((p.state as string) === 'slide') went = true; if (went && p.slideHit && !was && r.end === 'boş') { r.end = 'top'; r.carried = had && !struck; r.d = d; if (L.length) r.air = air(L, B); if (had) r.stopped = true; }
    for (const e of s.events) { if (e.e === 'foul') r.foul = true; if (e.e === 'tackle' && e.p === p && r.end === 'boş') r.end = 'adam'; if (e.e === 'kick' && e.p === o && !r.stopped) r.shot = true; } if (r.shot && b.last === p) r.stopped = true; s.events.length = 0;
  }
  r.trail = trail.map((n) => n.toFixed(6)).join(); return went ? r : null;
}
const SIDES = ['önden', 'yandan', 'arkadan'] as const, side = (c: Duel) => SIDES[Math.cos(c.from) > 0.5 ? 0 : Math.cos(c.from) < -0.5 ? 2 : 1], cases: Duel[] = [];
for (const seed of [11, 12, 13]) for (const v of [2.5, 5, 8]) for (let a = 0; a < 12; a++) for (const far of [1.8, 2.4, 3, 3.6]) for (const team of [0, 1] as const) for (const way of [1, -1] as const) cases.push({ seed: seed * 100 + a, v, from: (a / 12) * Math.PI * 2 + 0.1, far, team, way });
type Row = { c: Duel; r: Told }; const play = (list: Duel[], draw = false) => list.map((c) => ({ c, r: duel(c, draw)! })).filter(({ r }) => r), won = (a: Row[]) => a.filter(({ r }) => r.end === 'top').length, fouls = (a: Row[]) => a.filter(({ r }) => r.foul).length;

console.log(`\n2. NORMAL HÜCUM  (iki kişi: biri oklarla topu sürer, öteki kayma tuşuna basar; ${cases.length} ikili mücadele, şut ve çalım yok)`);
{
  const [old, now] = both(() => play(cases, true)), took = (a: Row[]) => a.filter(({ r }) => r.carried).map(({ r }) => r), [D0, D1] = [old, now].map((a) => took(a).map((r) => r.d)), [A0, A1] = [old, now].map((a) => took(a).map((r) => r.air));
  console.log('                 eski: top  adam  boş  faul     yeni: top  adam  boş  faul'); for (const n of SIDES) console.log(`    ${n.padEnd(10)} ${[old, now].map((a) => { const g = a.filter(({ c }) => side(c) === n); return `${['top', 'adam', 'boş'].map((e) => String(g.filter(({ r }) => r.end === e).length).padStart(6)).join('')}${String(fouls(g)).padStart(6)}`; }).join('      ')}`);
  ok('ayaktaki top uzaktan alınmaz', Math.max(...D1) < FAR, `gövdenin ortasından orta, en çok ${m(pick(D1, 0.5), Math.max(...D1))} m (eski ${m(pick(D0, 0.5), Math.max(...D0))}), ${FAR} m'den uzak ${D1.filter((d) => d >= FAR).length}/${D1.length} (eski ${D0.filter((d) => d >= FAR).length}/${D0.length})`);
  ok('temastan önceki karede bacak topun yanında', pick(A1, 0.5) < AIR[0] && Math.max(...A1) < AIR[1], `aradaki hava orta, %90, en çok ${m(pick(A1, 0.5), pick(A1, 0.9), Math.max(...A1))} m (eski ${m(pick(A0, 0.5), pick(A0, 0.9), Math.max(...A0))})`);
  const of = (a: Row[], n: string) => { const g = a.filter(({ c }) => side(c) === n); return won(g) / g.length; }; ok('önden ve yandan kayma yine topu alır', of(now, 'önden') > 0.98 * of(old, 'önden') /* the rest: in front of a man at a sprint the help of control.ts takes him along with that one, and his slide goes that way too, then as now */ && of(now, 'yandan') > 0.93 * of(old, 'yandan'), `önden %${(100 * of(now, 'önden')).toFixed(0)}, yandan %${(100 * of(now, 'yandan')).toFixed(0)} (eski %${(100 * of(old, 'önden')).toFixed(0)}, %${(100 * of(old, 'yandan')).toFixed(0)})`);
  ok('kayma güçsüzleşmez, faul yağmaz', won(now) > 0.9 * won(old) && fouls(now) < 1.1 * fouls(old), `top ${won(old)} → ${won(now)}, faul ${fouls(old)} → ${fouls(now)}`);
  const half = (f: (c: Duel) => boolean) => won(now.filter(({ c }) => f(c))), W4 = [half((c) => !c.team), half((c) => !!c.team), half((c) => c.way > 0), half((c) => c.way < 0)]; ok('iki takım ve iki yön eşit', Math.abs(W4[0] - W4[1]) < 0.06 * won(now) && Math.abs(W4[2] - W4[3]) < 0.06 * won(now), `takım ${W4[0]} / ${W4[1]}, yön ${W4[2]} / ${W4[3]}`);
  const again = play(cases.slice(0, 60)); ok('aynı tohum ve tuşlar aynı sonuç, çizim maçı değiştirmez', again.every(({ r }, i) => r.trail === now[i].r.trail));
}

// ---------------------------------------------------------------- 3
console.log('\n3. DOKUNULMAYANLAR');
{
  const loose = cases.filter((_, i) => i % 2 === 0).map((c) => ({ ...c, loose: true })), [a, b] = both(() => play(loose)), same = a.filter(({ r }, i) => r.trail === b[i].r.trail).length; ok('boştaki topa kayma adım adım eskisi gibi', same === a.length && won(a) > 0, `${same}/${a.length} aynı, ${won(b)} kez top alındı`);
  const shots = cases.flatMap((c) => [-10, -6, -2].map((shoots) => ({ ...c, shoots }))), [x, y] = both(() => play(shots)), stopped = (g: Row[]) => g.filter(({ r }) => r.stopped).length; ok('vurmakta olan adamın şutunu yine bozar ya da keser', stopped(y) > 0.95 * stopped(x), `${stopped(x)} → ${stopped(y)} / ${y.length}`);
}

// ---------------------------------------------------------------- 4
console.log('\n4. MAÇLAR  (bilgisayar kendi kendine)');
{
  const N = 80, whole = (seed: number) => {
    const s = new Sim({ half: 100, difficulty: [0.45, 0.62, 0.76, 0.95][seed % 4], seed, human: false, style: STYLES[seed % 5] }, [0.8, 0.8]), I = newInput(), q = { slides: 0, fouls: 0, goals: 0, shots: 0, d: [] as number[], log: '' }; s.setPhase('kickoff');
    for (let i = 0; i < 60 * 260 && s.phase !== 'full' && !s.so; i++) {
      const b = s.ball, o = b.owner, X = b.x, Z = b.z, men = o && o.state !== 'kick' ? s.ps.filter((p) => p.state === 'slide' && !p.slideHit).map((p) => ({ p, x: p.x, z: p.z })) : []; s.step(DT, I); for (const e of s.events) { if (e.e === 'slide') q.slides++; if (e.e === 'foul' && e.by.state === 'slide') q.fouls++; if (e.e === 'steal') { const g = men.find((n) => n.p === e.p); if (g) q.d.push(hyp(X - g.x, Z - g.z)); } }
      s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    } q.goals = s.score[0] + s.score[1]; q.shots = s.stats.shots[0] + s.stats.shots[1]; q.log = [s.score, s.rng.s, s.ball.x, s.ball.z].join(); return q;
  };
  const [old, now] = both(() => Array.from({ length: N }, (_, i) => whole(500 + i))), sum = (a: typeof old, k: 'slides' | 'fouls' | 'goals' | 'shots') => a.reduce((n, q) => n + q[k], 0), D = (a: typeof old) => a.flatMap((q) => q.d), tell = (a: typeof old) => `kayma ${sum(a, 'slides')}, ayaktan kapılan ${D(a).length} (orta ${m(pick(D(a), 0.5))}, en uzak ${m(Math.max(...D(a)))} m), faul ${sum(a, 'fouls')}, gol ${sum(a, 'goals')}, şut ${sum(a, 'shots')}`;
  console.log(`    ${N} maç, eski  ${tell(old)}\n    ${N} maç, yeni  ${tell(now)}`); ok('maçta da ayaktaki top uzaktan alınmaz', D(now).length > 0 && Math.max(...D(now)) < FAR); ok('aynı tohum, aynı maç', whole(503).log === now[3].log);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
