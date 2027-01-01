// node tools/reach.ts - does the ball really get to a keeper's hands, or do his hands get to it through himself?
// 1. laboratory, both ends, three levels, from five metres to twenty-five: where ball and body are in the instant they meet, what he had seen of it by then, and which way it goes from there
// 2. the same meeting on the real skeleton: gloves at the ball, and the ball not through chest or head on its way to them
// Every limit is measured here on purpose, not imported from the game; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Ev, type Pl, type SaveKind } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const DT = 1 / 60, IDLE = newInput(), hyp = Math.hypot, T0 = Date.now(), W: any = globalThis;
let R = new Rng(41), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); };
const mid = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0;

type V = [number, number, number];
/** a meeting. Metres: `far` from the middle of him to the ball, `past` = how near it has been to that middle until then, `high` above the turf. Seconds: `seen` since the strike when he made up his mind, `react` = what he needs before he knows, `took` = from there to the ball */
interface Meet { kind: SaveKind; caught: boolean; end: 0 | 1; far: number; past: number; high: number; seen: number; react: number; took: number; pace: number; /** the way back leads through him */ through: boolean; label: string }
const STANDS = /^(scoop|basket|high)$/;

/** one shot, one keeper. x runs from his goal up the pitch */
interface Shot { n: number; from: [number, number]; to: V; v: number; out: number; off: number; react: number }
const draw = (n: number): Shot => ({ n, from: [R.range(5, 25), R.range(-11, 11)], to: [0, R.range(0.15, 2.55), R.range(-3.85, 3.85)], v: R.range(17, 32), out: R.range(1, 5), off: R.range(-0.5, 0.5), react: R.range(0.08, 0.2) });
function set(c: Shot) {
  const t = (c.n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: [0.45, 0.76, 0.95][c.n % 3], seed: 9000 + c.n, human: false }, [0.8, 0.8]), g = s.gk(t), by = s.mates((1 - t) as 0 | 1)[9], d = s.dir[t], b = s.ball, [x, z] = c.from, L = hyp(x, z), o = Math.min(c.out, L * 0.5);
  for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1;
  Object.assign(g, { x: d * ((x / L) * o - F.HX), z: (z / L) * o + c.off, face: (Math.PI / 2) * d, react: c.react }); Object.assign(by, { x: d * (x + 0.5 - F.HX), z, cool: 2 });
  s.putBall(d * (x - F.HX), z); (s as any).launch(-d * F.HX, c.to[1], c.to[2], hyp(x, c.to[2] - z) / c.v); b.last = by; b.lastTeam = by.team; s.sinceKick = 0; b.shot = { by, t: 0, on: false, fine: false, dist: x, pen: false }; s.lastShot = { by, t: s.now };
  return { s, g, d };
}
const told = (c: Shot) => `atış ${c.n}: ${c.from[0].toFixed(0)} m, ${c.from[1].toFixed(0)} yandan, ${c.to[1].toFixed(2)} yükseğe, ${c.to[2].toFixed(2)} yana, ${c.v.toFixed(0)} m/s`;
/** until somebody has met it; `each` = after every step, with the step in which it was */
function shoot(c: Shot, each?: (s: Sim, g: Pl, met: boolean) => void): Meet | null {
  const { s, g } = set(c), b = s.ball; let save = g.save, seen = 0, out: Meet | null = null;
  for (let i = 0; i < 120 && !out && s.phase === 'play'; i++) {
    const t = b.shot?.t ?? 9, v: V = [b.vx, b.vy, b.vz], sp = hyp(v[0], v[2]) || 1; s.step(DT, IDLE); if (g.save !== save) { save = g.save; seen = t; }
    const e = s.events.find((e): e is Extract<Ev, { e: 'save' }> => e.e === 'save'); s.events.length = 0;
    if (e && save) {
      const x = save.x - g.x, z = save.z - g.z, far = hyp(x, z), before = -(x * v[0] + z * v[2]) / sp, w = hyp(b.vx, b.vz) || 1, T = -(x * b.vx + z * b.vz) / (w * w);
      out = { kind: e.kind, caught: e.caught, end: g.team, far, past: before > 0 ? far : Math.abs(x * v[2] - z * v[0]) / sp, high: save.y, seen, react: c.react, took: save.hit, pace: hyp(...v), through: !e.caught && T > 0 && Math.abs(x * b.vz - z * b.vx) / w < 0.2 && save.y + b.vy * T - 5.75 * T * T < 1.9, label: told(c) };
    }
    each?.(s, g, !!e); if (b.owner && !e) break;
  } return out;
}

console.log('1. Laboratuvar');
{
  const all: Meet[] = [], N = 9000; for (let n = 0; n < N; n++) { const m = shoot(draw(n)); if (m) all.push(m); }
  const stood = all.filter((m) => STANDS.test(m.kind)), low = stood.filter((m) => m.high < 1.9), up = stood.filter((m) => m.high >= 1.9), held = all.filter((m) => m.caught), some = (a: Meet[]) => `${a.length} ${a.slice(0, 2).map((m) => `${m.kind}, ${m.label}`).join('; ')}`, worst = (a: Meet[], f: (m: Meet) => number) => [...a].sort((p, q) => f(q) - f(p))[0];
  const kinds = [...new Set(all.map((m) => m.kind))].map((k) => { const a = all.filter((m) => m.kind === k); return `${k} ${a.length} (${a.filter((m) => m.caught).length} tuttu)`; }); console.log(`  ${N} şut, ${all.length} kurtarış: ${kinds.join(', ')}`);
  const near = worst(low, (m) => -m.past), far = worst(all, (m) => m.far), quick = worst(held, (m) => -m.took), thr = all.filter((m) => m.through), blind = up.filter((m) => m.seen < m.react);
  ok('top eline gelmeden gövdesinden geçmez', near.past > 0.24, `ortasına en az ${near.past.toFixed(2)} m, %1 ${mid(low.map((m) => m.past), 0.01).toFixed(2)}, ortanca ${mid(low.map((m) => m.past)).toFixed(2)} (${near.kind}, ${near.label})`);
  ok('elinden çıkınca da geçmez', !thr.length, some(thr)); ok('kolu uzamaz', far.far < 1.51 && all.every((m) => m.high < 3.01), `en uzak ${far.far.toFixed(2)} m (${far.kind}, ${far.label})`);
  ok('başının üstündekine görmeden uzanmaz', !blind.length, `${up.length} yüksek top, görmeden ${some(blind)}`); ok('tuttuğu top için vakti vardır', quick.took > 0.049, `en kısa ${quick.took.toFixed(3)} s, ${held.filter((m) => m.took < 0.07).length}/${held.length} tanesi 0.07 s altında (${quick.kind}, ${quick.pace.toFixed(0)} m/s, ${quick.label})`);
  const own = all.filter((m) => !m.end).length / all.length; ok('iki kalede aynı', own > 0.46 && own < 0.54, `sol kalenin payı ${(own * 100).toFixed(0)} %`); ok('ölçüm boş değil: ayakta alçak, ayakta yüksek, uçarak', low.length > 300 && up.length > 60 && all.length - stood.length > 600, `${low.length}, ${up.length}, ${all.length - stood.length}`);
}

console.log('\n2. Gerçek iskelet');
{
  const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
  W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new THREE.Vector3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
  W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
  registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
  const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera(), v = new THREE.Vector3();
  /** trunk and head, with their half width */ const TRUNK: [string, string, number][] = [['hips', 'chest', 0.13], ['chest', 'neck', 0.12], ['neck', 'head', 0.07]], NAMES = ['hips', 'chest', 'neck', 'head', 'handL', 'handR'];
  const mix = (a: V, b: V, u: number): V => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], gap = (a: V, b: V) => hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const off = (p: V, a: V, b: V) => { const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], u = Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1))); return gap(p, mix(a, b, u)); };
  /** metres: hands to ball in the instant they meet, air between ball and trunk until then, furthest a hand has gone in one step */ const seen: { hand: number; air: number; leap: number; label: string }[] = [];
  for (let n = 0; n < 9000 && seen.length < 160; n++) {
    const c = draw(20000 + n), first = shoot(c); if (!first || !STANDS.test(first.kind)) continue;      // without the picture first: that costs nothing
    let A: any = null, was: Record<string, V> | null = null, ball: V = [0, 0, 0], air = 9, hand = 9, leap = 0;
    shoot(c, (s, g, met) => {
      const b = s.ball; if (!A) { A = new Actors(s, TEAM, TEAM); A.sync(true); for (let i = 0; i < 45; i++) { s.now -= DT; A.prev(); A.update(DT, 1, CAM, i * DT, 900); s.now += DT; } /* he stands ready */ } A.update(DT, 1, CAM, s.now, 900); const a = A.a[g.id], J = Object.fromEntries(NAMES.map((k) => { A.joint(a, a.view.rig.idx[k], v); return [k, [v.x, v.y, v.z] as V]; })), at: V = met ? [g.save!.x, g.save!.y, g.save!.z] : [b.x, b.y, b.z];
      if (was) { const u1 = met ? Math.max(0, Math.min(1, 1 - (g.t - g.save!.hit) / DT)) : 1; for (let j = 1; j <= 8; j++) { const u = (j / 8) * u1, p = mix(ball, at, j / 8); for (const [q, r, w] of TRUNK) air = Math.min(air, off(p, mix(was[q], J[q], u), mix(was[r], J[r], u)) - w - F.BALL); } if (met) hand = Math.min(...['handL', 'handR'].map((k) => gap(at, mix(was![k], J[k], u1)))); leap = Math.max(leap, ...['handL', 'handR'].map((k) => gap(was![k], J[k]))); }
      was = J; ball = at; A.prev();
    });
    seen.push({ hand, air, leap, label: `${first.kind}, ${first.label}` });
  }
  const top = (f: (x: (typeof seen)[number]) => number) => [...seen].sort((a, b) => f(b) - f(a))[0], h = top((x) => x.hand), a = top((x) => -x.air), l = top((x) => x.leap), cm = (x: number) => `${(x * 100).toFixed(0)} cm`;
  ok('eldiven topun yanındadır', mid(seen.map((x) => x.hand), 0.9) < 0.24, `${seen.length} kurtarış, ortanca ${cm(mid(seen.map((x) => x.hand)))}, %90 ${cm(mid(seen.map((x) => x.hand), 0.9))}, en çok ${cm(h.hand)} (${h.label})`);
  // against the stomach it may be pressed, but the middle of the ball never gets into him
  ok('top göğsünden ve başından geçerek gelmez', a.air > -F.BALL, `açıklık ortanca ${cm(mid(seen.map((x) => x.air)))}, %2 ${cm(mid(seen.map((x) => x.air), 0.02))}, en az ${cm(a.air)} (${a.label})`); console.log(`  ölçüm, sınırsız: eli bir karede ortanca ${cm(mid(seen.map((x) => x.leap)))}, %95 ${cm(mid(seen.map((x) => x.leap), 0.95))}, en çok ${cm(l.leap)} (${l.label})`);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
