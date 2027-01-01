// node --experimental-transform-types tools/plant.ts - does a boot that carries him stay where it is, and does his weight go over it when he turns?
// One man on the real skeleton, with the ball and without it: the path of tools/scene.js that showed the fault, cuts from 45 degrees to a full turn, straight runs. Every one towards both goals and to either side.
// 1. his boots on the turf  2. his weight in a turn, his head  3. his joints  4. the same with more pictures than steps, to either side, and a match that does not feel any of it
// WAS = what these same films measured before the steps were planned (src/player/tread.ts). art/cache/plant gets a strip of the path. The exit code is 1 when a limit is broken.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { crc32, deflateSync } from 'node:zlib';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity), least = (a: number[]) => -most(a.map((x) => -x)), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };

// the real Actors with real bones; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

type P = [number, number, number];
/** seconds, arrows (x = towards the goal), sprint, button */
type Leg = [number, number, number, boolean?, BtnName?];
interface Boot { ankle: P; /** heel, ball of the foot and tip of the sole */ sole: P[]; /** the body says it carries him / and lies flat */ lock: boolean; flat: boolean; /** degrees the knee is bent, negative = backwards */ knee: number; /** knee, ankle, tip of the boot */ leg: P[] }
interface Shot { t: number; clip: string; a: P; hip: P; head: P; /** centre of mass */ com: P; boots: Boot[]; bones: P[][] }
interface Film { shots: Shot[]; /** every step of the simulation */ log: number[] }
interface Opts { end?: 0 | 1; seed?: number; ball?: boolean; /** pictures for every step, 0 = nobody draws him */ sub?: number }
const MASS: [string, string, number][] = [['hips', 'neck', 0.5], ['neck', 'head', 0.08], ...['L', 'R'].flatMap((s) => [['arm' + s, 'fore' + s, 0.028], ['fore' + s, 'hand' + s, 0.022], ['thigh' + s, 'shin' + s, 0.1], ['shin' + s, 'foot' + s, 0.0465], ['foot' + s, 'toe' + s, 0.0135]] as [string, string, number][])];
const LIMBS = [['hips', 'chest', 'neck', 'head'], ...['L', 'R'].flatMap((s) => [['neck', 'arm' + s, 'fore' + s, 'hand' + s], ['hips', 'thigh' + s, 'shin' + s, 'foot' + s, 'toe' + s]])];

function film(path: Leg[], o: Opts = {}): Film {
  const { end = 0, seed = 5, ball = true, sub = 1 } = o; R = new Rng(seed * 31 + 1); const s = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8]), I = newInput(), p = s.ps[9]; if (end) s.dir = [-1, 1]; const d = s.dir[0]; s.setPhase('play'); s.set = null; for (const q of s.ps) if (q.idx && q !== p) q.off = true;
  s.resetTo(p); Object.assign(p, { x: 18 * d, z: 0, face: (Math.PI / 2) * d, ph: R.next() }); s.ctrl = p; if (ball) { s.putBall(p.x + d * 0.6, p.z); s.gain(p); } else { s.putBall(p.x + d * 30, -30); s.ball.lastTeam = 0; s.now = s.sinceKick = 1; s.tick = 4; } s.rules.off = null; s.rules.second = null;
  const A: any = new Actors(s, TEAM, TEAM), a = A.a[p.id], G: Rig = a.view.rig, at = (n: string, x = 0, y = 0, z = 0): P => A.joint(a, G.idx[n], new V3(), x, y, z).toArray(), f: Film = { shots: [], log: [] }, was = [p.vx, p.vz], T = path.reduce((n, q) => n + q[0], 0); A.sync(true); let t = 0;
  for (let i = 0; i < T * 60; i++) {
    let u = i * DT + 1e-6, k = path[path.length - 1]; for (const q of path) { if (u < q[0]) { k = q; break; } u -= q[0]; } I.mx = k[1] * d; I.mz = k[2]; I.sprint = !!k[3]; for (const b of BTNS) { const q = I[b], on = k[4] === b; q.pressed = on && !q.down; q.released = !on && q.down; q.down = on; q.t = on ? q.t + DT : 0; }
    A.prev(); s.step(DT, I); s.events.length = 0; f.log.push(p.x, p.z, p.face, p.ph, p.vx, p.vz, s.ball.x, s.ball.y, s.ball.z, s.rng.s); const acc: P = [(p.vx - was[0]) / DT, 0, (p.vz - was[1]) / DT]; was[0] = p.vx; was[1] = p.vz;
    for (let j = 1; j <= sub; j++) {
      A.update(DT / sub, j / sub, CAM, (t += DT / sub), 900); const com: P = [0, 0, 0]; for (const [m, n, w] of MASS) { const x = at(m), y = at(n); for (let c = 0; c < 3; c++) com[c] += w * (x[c] + y[c]) * 0.5; }
      const boots = ['L', 'R'].map((S, q): Boot => { const e = a.ft[q]; return { ankle: at('foot' + S), sole: [at('foot' + S, 0, -0.084, -0.045), at('toe' + S, 0, -0.019, 0), at('toe' + S, 0, -0.017, 0.065)], lock: e.lock, flat: e.lock && Math.abs(e.pit) < 0.05, knee: new THREE.Euler().setFromQuaternion(G.list[G.idx['shin' + S]].quaternion).x * DEG, leg: [at('shin' + S), at('foot' + S), at('toe' + S, 0, 0, 0.05)] }; });
      if (j === sub) f.shots.push({ t, clip: p.clip, a: acc, hip: at('hips'), head: at('head', 0, 0.12), com, boots, bones: LIMBS.map((l) => l.map((n) => at(n))) });
    }
  }
  return f;
}

// ------------------------------------------------------------------ the films
const PATH: Leg[] = [[0.4, 0.45, 0], [0.82, 1, 0, true], [0.5, 0, 1, true], [0.73, -1, 0, true], [0.45, 0.77, -0.7, true], [0.37, 0, 0], [0.33, 1, 0], [0.31, 1, 0, true, 'shoot'], [1, 1, 0, true]];
const other = (p: Leg[]) => p.map(([t, x, z, ...o]): Leg => [t, x, -z, ...o]), cut = (deg: number, run: boolean): Leg[] => [[1.15, 1, 0, run], [0.9, Math.cos(deg / DEG), Math.sin(deg / DEG), run]], both = (path: Leg[], ball: boolean, seeds: number[]) => seeds.flatMap((seed) => ([0, 1] as const).flatMap((end) => [path, other(path)].map((q) => ({ path: q, o: { end, seed, ball } }))));
const SETS: Record<string, { path: Leg[]; o: Opts }[]> = {
  yol: both(PATH, true, [1, 2, 3, 4]), 'yol, topsuz': both(PATH.map(([t, x, z, r]): Leg => [t, x, z, r]), false, [1, 2, 3, 4]),
  'keskin dönüş': [45, 90, 135, 180].flatMap((a) => [true, false].flatMap((b) => both(cut(a, true), b, [5, 6]))), 'koşuda dönüş': [90, 180].flatMap((a) => [true, false].flatMap((b) => both(cut(a, false), b, [7]))),
  'düz sprint': [true, false].flatMap((b) => both([[2.6, 1, 0, true]], b, [8, 9])), 'düz koşu': [true, false].flatMap((b) => both([[2.6, 1, 0]], b, [8, 9])),
};
const NAMES = Object.keys(SETS), TURNS = NAMES.slice(0, 4), FILMS = Object.fromEntries(NAMES.map((k) => [k, SETS[k].map((x) => film(x.path, x.o))]));

// ------------------------------------------------------------------ what they show
/** SKIM = m above the turf up to which a sole touches the grass, PUSH = m/s² from which a push is a hard one */
const SKIM = 0.012, PUSH = 11, go = (a: P, b: P, h = DT) => hyp(b[0] - a[0], b[2] - a[2]) / h, steps = (f: Film) => f.shots.slice(1).map((q, i): [Shot, Shot] => [f.shots[i], q]), run = (f: Film) => steps(f).filter(([p, q]) => !p.clip && !q.clip && p.t > 0.3), each = (fs: Film[], g: (f: Film) => number[]) => fs.flatMap(g), share = (a: boolean[]) => (100 * a.filter((x) => x).length) / a.length;
/** from a point to a stretch, and between two chains of them */
const near = (p: P, a: P, b: P) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = Math.max(0, Math.min(1, (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2))); return hyp(w[0] - u[0] * t, w[1] - u[1] * t, w[2] - u[2] * t); };
const apart = (a: P[], b: P[]) => { let m = 9; for (const [x, y] of [[a, b], [b, a]]) for (let i = 0; i + 1 < x.length; i++) for (let k = 0; k <= 6; k++) { const p = x[i].map((c, j) => c + ((x[i + 1][j] - c) * k) / 6) as P; for (let j = 0; j + 1 < y.length; j++) m = Math.min(m, near(p, y[j], y[j + 1])); } return m; };
const low = (b: Boot) => least(b.sole.map((x) => x[1])), slides = (f: Film) => run(f).flatMap(([p, q]) => [0, 1].flatMap((j) => (p.boots[j].flat && q.boots[j].flat ? [100 * go(p.boots[j].ankle, q.boots[j].ankle)] : []))), rise = ([p, q]: [Shot, Shot]) => 100 * (q.head[1] - p.head[1]);
/** cm from the boot that is down to his weight, along the push, in every picture of a hard push; NaN = none is down */
const weight = (f: Film) => run(f).filter(([, q]) => hyp(q.a[0], q.a[2]) > PUSH).map(([, q]) => { const l = hyp(q.a[0], q.a[2]), b = q.boots.filter((x) => x.lock); return b.length ? 100 * most(b.map((x) => ((q.com[0] - x.sole[1][0]) * q.a[0] + (q.com[2] - x.sole[1][2]) * q.a[2]) / l)) : NaN; });
const legs = (f: Film) => run(f).map(([, q]) => 100 * apart(q.boots[0].leg, q.boots[1].leg)), bumps = (f: Film) => { const v = run(f).map(rise); return v.slice(1).map((x, i) => Math.abs(x - v[i])); };
/** what is measured, and per kind of film (in the order of SETS) what it was */
const M: Record<string, { what: string; of: (fs: Film[]) => number; was: number[] }> = {
  slide: { what: 'düz basan ayak bileği, ort cm/s', of: (fs) => mean(each(fs, slides)), was: [30.7, 13.1, 28.1, 10.3, 11.4, 5.4] },
  slideTop: { what: 'düz basan ayak bileği, en çok cm/s', of: (fs) => most(each(fs, slides)), was: [384.5, 237, 341.7, 244.7, 201.2, 25.2] },
  // whatever the body says about it: the part of a sole that is down in two pictures running. A flag that is dropped does not help here
  scrape: { what: 'çimde sürüklenme, cm / adım', of: (fs) => { let l = 0, n = 0; for (const f of fs) for (const [p, q] of run(f)) for (const j of [0, 1]) { const a = p.boots[j], b = q.boots[j], m = least(a.sole.map((x, k) => (x[1] < SKIM && b.sole[k][1] < SKIM ? go(x, b.sole[k], 1) : 9))); if (!a.lock && b.lock) n++; if (m < 9) l += m; } return (100 * l) / n; }, was: [22.2, 18.3, 27.1, 19.4, 21.6, 16.3] },
  carries: { what: 'bir ayak taşıyor, zamanın %', of: (fs) => share(fs.flatMap((f) => run(f).map(([, q]) => q.boots.some((b) => b.lock)))), was: [44.2, 40.4, 36.3, 46, 37.3, 49.5] },
  flat: { what: 'bir ayak düz basıyor, zamanın %', of: (fs) => share(fs.flatMap((f) => run(f).map(([, q]) => q.boots.some((b) => b.flat)))), was: [28.1, 23.3, 20.1, 26.3, 16.9, 24.1] },
  hover: { what: 'taşıyan taban havada, en çok cm', of: (fs) => 100 * most(each(fs, (f) => run(f).flatMap(([, q]) => q.boots.filter((b) => b.lock).map(low)))), was: [14.2, 13.1, 15.1, 5, 0.6, 0.6] },
  sunk: { what: 'krampon çimin altında, en çok cm', of: (fs) => -100 * least(each(fs, (f) => run(f).flatMap(([, q]) => q.boots.map(low)))), was: [11.1, 7.3, 16.2, 4.3, 3, 4.9] },
  bears: { what: 'sert itiş basan ayağın üstünden, %', of: (fs) => share(fs.flatMap(weight).map((x) => x > 0)), was: [36, 38.3, 35.5, 55.7, 14.7, 15.4] },
  air: { what: 'sert itişte ayağı yerde değil, %', of: (fs) => share(fs.flatMap(weight).map(Number.isNaN)), was: [51.2, 53.6, 55.3, 44.3, 79.4, 73.1] },
  head: { what: 'baş yüksekliği, karede en çok cm', of: (fs) => most(each(fs, (f) => run(f).map((x) => Math.abs(rise(x))))), was: [6.3, 4.4, 5.1, 3.5, 3.4, 3] },
  nod: { what: 'baş hızının karede değişimi, %99 cm', of: (fs) => pick(each(fs, bumps), 0.99), was: [3.4, 3.1, 2.8, 2.8, 1.1, 0.7] },
  knee: { what: 'diz en az bu kadar bükük, derece', of: (fs) => least(each(fs, (f) => run(f).flatMap(([, q]) => q.boots.map((b) => b.knee)))), was: [-6.6, -8.1, -7.4, -3.4, 2.8, 2.6] },
  legs: { what: 'iki bacak arası, %1 cm', of: (fs) => pick(each(fs, legs), 0.01), was: [6.1, 5.5, 6.8, 7.8, 12.8, 16] },
};
const now = Object.fromEntries(Object.entries(M).map(([m, { of }]) => [m, NAMES.map((k) => of(FILMS[k]))])), num = (x: number) => (Math.abs(x) < 99.5 ? x.toFixed(1) : x.toFixed(0));
console.log(`önce -> şimdi`.padEnd(38) + NAMES.map((k) => k.padStart(16)).join('')); for (const [m, { what, was }] of Object.entries(M)) console.log(what.padEnd(38) + now[m].map((x, i) => `${num(was[i])} -> ${num(x)}`.padStart(16)).join(''));

const all = (m: string, good: (x: number, was: number) => boolean, of = NAMES) => of.every((k) => { const i = NAMES.indexOf(k); return good(now[m][i], M[m].was[i]); }), worst = (m: string, u = 1) => { const x = u > 0 ? most(now[m]) : least(now[m]); return num(x); };
console.log('\n1. Ayaklar çimde'); ok('düz basan ayak yerinde kalır, dönüşte de', all('slide', (x) => x < 10) && all('slideTop', (x) => x < 75), `ort en çok ${worst('slide')}, tek karede en çok ${worst('slideTop')} cm/s`); ok('dönüşlerde kayma en az yarıya indi', all('slide', (x, w) => x < w * 0.55, TURNS)); ok('bayrağa bakmadan: krampon çimde daha az sürükleniyor', all('scrape', (x, w) => x < w * 0.75));
ok('bunun için hiçbir ayak daha az basmıyor', all('carries', (x, w) => x > w) && all('flat', (x, w) => x > w - 1)); ok('basan taban yerde, hiçbiri gömülmüyor', all('hover', (x) => x < 8) && all('sunk', (x) => x < 0.5), `en çok ${worst('hover')} cm havada, ${worst('sunk')} cm derinde`);
console.log('\n2. Ağırlık ve baş'); ok('sert itişte ağırlığı daha sık basan ayağın üstünden gidiyor', all('bears', (x, w) => x > w + 3, TURNS.slice(0, 3)) && all('bears', (x, w) => x > w - 3), TURNS.map((k) => `%${num(now.bears[NAMES.indexOf(k)])}`).join(' ')); ok('sert itişte daha az havada', all('air', (x, w) => x < w));
const strike = (f: Film) => { const i = f.shots.findIndex((q) => q.clip.startsWith('shoot')); return i < 1 ? [] : steps(f).slice(i - 1, i + 9).map((x) => Math.abs(rise(x))); }, up = most(each(FILMS.yol, strike)); ok('başı dönüşte ve kalkışta sıçramıyor', all('head', (x, w) => x < Math.min(4.5, w)) && all('nod', (x, w) => x < w), `karede en çok ${worst('head')} cm`); ok('şuta girerken başı kaldırılmıyor', FILMS.yol.every((f) => strike(f).length) && up < 6.5, `10.0 -> ${num(up)} cm`);
console.log('\n3. Eklemler'); ok('diz ters bükülmüyor', all('knee', (x) => x > 0), `en az ${worst('knee', 0)}°`); ok('bacaklar birbirinin içinden geçmiyor, %1', all('legs', (x, w) => x > Math.max(w, 11)), `${worst('legs', 0)} cm; tek en kötü kare ${num(least(NAMES.flatMap((k) => each(FILMS[k], legs))))} cm`);

console.log('\n4. Aynı adımlar, başka koşul');
{
  const side = (g: (o: Opts, i: number) => boolean) => mean(TURNS.flatMap((k) => FILMS[k].filter((_, i) => g(SETS[k][i].o, i)).flatMap(slides))), e = [side((o) => !o.end), side((o) => !!o.end)], z = [side((_, i) => !(i & 1)), side((_, i) => !!(i & 1))]; ok('iki kaleye ve iki yana aynı', Math.abs(e[0] - e[1]) < 2 && Math.abs(z[0] - z[1]) < 2, `${e.map(num).join(' ve ')}, ${z.map(num).join(' ve ')} cm/s`);
  const some = NAMES.flatMap((k) => SETS[k].map((x, i) => ({ ...x, f: FILMS[k][i] })).filter((_, i) => i % 5 === 0)), slow = some.map((x) => film(x.path, { ...x.o, sub: 3 })), s = mean(each(slow, slides)), w = mean(each(some.map((x) => x.f), slides)); ok('ekran üç kat sık çizse de', s < 10 && most(each(slow, slides)) < 60, `ort ${num(w)} ve ${num(s)}, en çok ${num(most(each(slow, slides)))} cm/s`);
  const same = some.filter((x) => { const l = film(x.path, { ...x.o, sub: 0 }).log.join(); return l === x.f.log.join(); }).length; ok('maç çizimi hissetmiyor: oyuncu, top ve rastgele sayılar aynı', same === some.length && slow.every((f, i) => f.log.join() === some[i].f.log.join()), `${same}/${some.length}`);
}

// ------------------------------------------------------------------ the picture: a strip of the path, seen from the side he runs past and from in front of him. Left leg and arm red, right ones blue, a boot that carries him white
{
  const w = 118, h = 200, cols = 14, rows: [number, number][] = [[0.95, 0], [1.25, 0], [1.25, 90], [1.72, 0], [1.72, 90], [3.8, 0]], K = 88, wide = w * cols, rgb = new Uint8Array(wide * h * rows.length * 3).fill(34), f = FILMS.yol[0];
  rows.forEach(([t, deg], j) => { const near = new Float32Array(wide * h).fill(1e9); for (let i = 0; i < cols; i++) {
    const q = f.shots[Math.round((t + i * 0.034) * 60)], c = Math.cos(deg / DEG), s = Math.sin(deg / DEG), X = i * w + w / 2, Y = h - 16, dot = (x: number, y: number, r: number, d: number, col: number[]) => { for (let v = Math.ceil(-r); v <= r; v++) for (let u = Math.ceil(-r); u <= r; u++) { const px = Math.round(x + u), py = Math.round(y + v), m = r * r - u * u - v * v; if (m < 0 || px < i * w || px >= (i + 1) * w - 1 || py < 0 || py >= h) continue; const n = py * wide + px, z = d - Math.sqrt(m) / K; if (z > near[n]) continue; near[n] = z; for (let k = 0; k < 3; k++) rgb[(j * wide * h + n) * 3 + k] = col[k] * (0.6 + 0.4 * Math.sqrt(m) / (r + 0.01)); } };
    const at = (p: P): P => { const x = p[0] - q.hip[0], z = p[2] - q.hip[2], d = -x * s + z * c; return [X + (x * c + z * s) * K, Y - p[1] * K + d * 14, -d]; };
    for (let n = -4; n <= 4; n++) for (let m = -3; m <= 3; m++) { const p = at([Math.round(q.hip[0] / 0.5) * 0.5 + n * 0.5, 0, Math.round(q.hip[2] / 0.5) * 0.5 + m * 0.5]); dot(p[0], p[1], 1, 50, [90, 150, 90]); }      // marks on the turf, half a metre apart: against them a boot is seen to stand or to slide
    q.bones.forEach((l, b) => { const boot = b === 2 ? q.boots[0] : b === 4 ? q.boots[1] : null, col = b === 0 ? [215, 215, 205] : b < 3 ? [235, 95, 80] : [90, 140, 245]; for (let k = 0; k + 1 < l.length; k++) { const a = at(l[k]), e = at(l[k + 1]), r = b === 0 ? 9 - k * 2 : boot ? [7, 5.5, 4, 3.5][k] : 3.5; for (let n = 0; n <= 16; n++) dot(a[0] + ((e[0] - a[0]) * n) / 16, a[1] + ((e[1] - a[1]) * n) / 16, r, a[2] + ((e[2] - a[2]) * n) / 16, boot?.lock && k === 3 ? [255, 255, 255] : col); } }); { const p = at(q.head); dot(p[0], p[1], 10, p[2], [230, 190, 150]); }
  } });
  const H = h * rows.length, raw = Buffer.alloc((wide * 3 + 1) * H); for (let y = 0; y < H; y++) raw.set(rgb.subarray(y * wide * 3, (y + 1) * wide * 3), y * (wide * 3 + 1) + 1); const part = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b) >>> 0, b.length + 4); return o; }, I = Buffer.alloc(13); I.writeUInt32BE(wide, 0); I.writeUInt32BE(H, 4); I.set([8, 2, 0, 0, 0], 8);
  const dir = new URL('../art/cache/plant/', import.meta.url); mkdirSync(dir, { recursive: true }); writeFileSync(new URL('yol.png', dir), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', I), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]));
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
