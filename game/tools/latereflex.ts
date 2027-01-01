// node --experimental-transform-types tools/latereflex.ts - a shot that is past the keeper before he has seen it: the simulation leaves him standing, the picture lets him start at it (actors.ts, `startled`)
// ÖNCE = the same shot without that. Everything is measured on the real bones, his head left out: a man who only looks after the ball stands still. art/cache/gecrefleks shows both, from close by
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { crc32, deflateSync } from 'node:zlib';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); }, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), pick = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, cm = (x: number) => (x * 100).toFixed(0) + ' cm', deg = (x: number) => x.toFixed(0) + '°';

// the real Actors with real bones, as in tools/miss.ts; only skin and canvas are left out
const file = (n: string) => new URL(`../public/assets/${n}`, import.meta.url), PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(file(n + '.json'), 'utf8'))]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; W.window = W;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

type P = [number, number, number];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: P) => hyp(...a), angle = (a: P, b: P) => Math.acos(clamp(dot(a, b) / (len(a) * len(b) || 1), -1, 1)) * DEG, mid = (a: P, b: P, u: number): P => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
const BODY = ['hips', 'chest', 'neck', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR'], JOINTS = [...BODY, 'head'], ENDS = ['handL', 'handR', 'footL', 'footR'];
/** one picture of him */
interface Shot { ball: P; J: Record<string, P>; eyes: P; chest: P; hip: P; low: number; slip: number; state: string; clip: string; wp: number[]; wq: number[]; root: number[] }
/** the ball and his bones at the moment `t`, in steps. In slow motion there are several of them in a step */
interface Look { t: number; ball: P; J: Record<string, P> }
/** what is no joint itself: the one it sits on, and where, as in actors.ts */
const ENDINGS: [string, string, number, number, number][] = [['tipL', 'handL', 0.11, -0.11, 0], ['tipR', 'handR', -0.11, -0.11, 0], ['top', 'head', 0, 0.17, 0.02]], POINTS = [...JOINTS.map((m): typeof ENDINGS[0] => [m, m, 0, 0, 0]), ...ENDINGS];
/** `pass`, `goal` = pictures in which the ball is by him and in; `near` = how near it came; `at` = the picture in which he starts, -1 = never */
interface Film { c: Case; shots: Shot[]; looks: Look[]; pass: number; goal: number; near: number; at: number; path: string; dive: boolean }
/** `out`, `side` = m from his line and from the middle of it, `react` = seconds he needs to see it */
interface Case { n: number; dist: number; z0: number; y: number; z: number; T: number; hot: boolean; out: number; side: number; react: number; drift: number }
/** nobody on the pitch but a keeper and the man who shoots. `old` = as it was, `n` = pictures for every step, 0 = nothing is drawn */
function film(c: Case, old = false, n = 1): Film {
  R = new Rng(500 + c.n); const t = (c.n & 1) as 0 | 1, s: any = new Sim({ half: 600, difficulty: 0.45, seed: 4000 + c.n, human: false }, [0.8, 0.8]), g = s.gk(t), by = s.mates(1 - t)[9], d = s.dir[t], b = s.ball, I = newInput(), v = new V3(), q = new THREE.Quaternion();
  for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1; Object.assign(g, { x: d * (c.out - F.HX), z: c.side, react: c.react, vz: c.drift }); g.face = Math.atan2(d * (c.dist - F.HX) - g.x, c.z0 - g.z); Object.assign(by, { x: d * (c.dist + 0.5 - F.HX), z: c.z0, cool: 2 }); s.putBall(d * (c.dist - F.HX), c.z0); b.last = by; b.lastTeam = by.team;
  const A: any = n ? new Actors(s, TEAM, TEAM) : null, a = A?.a[g.id]; if (A) { if (old) A.startled = () => {}; A.sync(true); for (let i = 0; i < 40; i++) { s.now -= DT; A.prev(); A.update(DT, 1, CAM, i * DT, 900); s.now += DT; } }
  s.launch(-d * F.HX, c.y, c.z, c.T); s.sinceKick = 0; b.shot = { by, t: 0, on: false, fine: false, dist: c.dist, pen: false }; s.lastShot = { by, t: s.now }; if (c.hot) b.hot = 1; const f: Film = { c, shots: [], looks: [], pass: -1, goal: -1, near: 9, at: -1, path: '', dive: false }; let was: Shot | null = null, stood = [false, false];
  for (let i = 0; i < 140 && !(f.goal >= 0 && i > f.goal + 50); i++) {
    A?.prev(); const vx = b.vx, vz = b.vz; s.step(DT, I); if (f.goal < 0) f.near = Math.min(f.near, hyp(b.x - g.x, b.z - g.z)); if (f.pass < 0 && (b.x - g.x) * vx + (b.z - g.z) * vz >= 0) f.pass = i; for (const e of s.events) if (e.e === 'goal') f.goal = i; s.events.length = 0; if (g.state === 'dive') f.dive = true; f.path += [b.x, b.y, b.z, g.x, g.z, g.face, g.state, s.rng.s].join() + ';'; if (!A) continue;
    for (let j = 1; j <= n; j++) { A.update(DT / n, j / n, CAM, (i + j / n) * DT, 900); f.looks.push({ t: i - 1 + j / n, ball: [A.ball.x, A.ball.y, A.ball.z], J: Object.fromEntries(POINTS.map(([m, on, x, y, z]) => { A.joint(a, a.view.rig.idx[on], v, x, y, z); return [m, [v.x, v.y, v.z] as P]; })) }); }
    if (f.at < 0 && A.starts[t]) f.at = i; const r = a.view.root, G = a.view.rig, k = Math.cos(r.rotation.y), l = Math.sin(r.rotation.y), way = (m: string): P => { v.set(0, 0, 1).applyQuaternion(q.copy(G.wq[G.idx[m]])); return [v.x * k + v.z * l, v.y, v.z * k - v.x * l]; }, { ball, J } = f.looks[f.looks.length - 1];
    let slip = 0; for (const m of [0, 1]) { const on = a.ft[m].lock && Math.abs(a.ft[m].pit) < 0.05, e = ENDS[2 + m]; if (was && on && stood[m]) slip = Math.max(slip, hyp(J[e][0] - was.J[e][0], J[e][2] - was.J[e][2]) / DT); stood[m] = on; }
    f.shots.push((was = { ball, J, eyes: way('head'), chest: way('chest'), hip: way('hips'), low: G.lowest(7) * r.scale.y, slip, state: g.state, clip: a.clip, wp: G.wp.flatMap((p: THREE.Vector3) => p.toArray()), wq: G.wq.flatMap((p: THREE.Quaternion) => p.toArray()), root: [r.position.x, r.position.z, r.rotation.y, r.scale.x, r.scale.y] }));
  }
  return f;
}

// ------------------------------------------------------------------ what a man looks like
const at = (f: Film, i: number) => f.shots[clamp(i, 0, f.shots.length - 1)];
/** a joint seen from his hips and the way they face: whoever only turns round moves nothing */
const own = (q: Shot, n: string): P => { const [x, y, z] = sub(q.J[n], q.J.hips), l = hyp(q.hip[0], q.hip[2]), s = q.hip[0] / l, c = q.hip[2] / l; return [x * c - z * s, y, x * s + z * c]; };
/** in the `n` steps after the ball has come by him, or `from` steps earlier on: how much nearer a hand or a foot of his gets to where it was then, as he stands and faces, and how far his weight goes on the pitch */
const goes = (f: Film, n: number, from = 0) => { const o = at(f, f.pass - from), b = own({ ...o, J: { ...o.J, ball: at(f, f.pass).ball } }, 'ball'), off = (q: Shot, e: string) => len(sub(own(q, e), b)); let m = 0; for (let i = f.pass - from; i <= f.pass + n; i++) for (const e of ENDS) m = Math.max(m, off(o, e) - off(at(f, i), e)); return m; };
const sways = (f: Film, n: number) => { const o = at(f, f.pass); let m = 0; for (let i = f.pass; i <= f.pass + n; i++) for (const e of ['hips', 'chest']) m = Math.max(m, len(sub(at(f, i).J[e], o.J[e]))); return m; };
const BONES: [string, string, number][] = ['L', 'R'].flatMap((s) => [['arm' + s, 'fore' + s, 0.045], ['fore' + s, 'hand' + s, 0.04]] as [string, string, number][]);
/** air between the ball and his arms on its way past, eight looks a step; negative = through them */
function air(f: Film) { let m = 9; for (let i = Math.max(1, f.pass - 3); i < Math.min(f.shots.length, f.pass + 5); i++) for (let j = 1; j <= 8; j++) { const A = f.shots[i - 1], B = f.shots[i], u = j / 8, p = mid(A.ball, B.ball, u); for (const [x, y, r] of BONES) { const a = mid(A.J[x], B.J[x], u), b = sub(mid(A.J[y], B.J[y], u), a), k = clamp(dot(sub(p, a), b) / dot(b, b), 0, 1); m = Math.min(m, len(sub(p, [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k])) - r - F.BALL); } } return m; }
/** all of him part by part, from joint to joint and how thick, m: his arms as in BONES, the rest as in actors.ts */
const PARTS: [part: string, side: string, from: string, to: string, thick: number][] = [
  ...[['L', 'sol '], ['R', 'sağ ']].flatMap(([s, side]): typeof PARTS => [['üst kol', side, 'arm' + s, 'fore' + s, 0.045], ['ön kol', side, 'fore' + s, 'hand' + s, 0.04], ['eldiven', side, 'hand' + s, 'tip' + s, 0.03], ['bacak', side, 'thigh' + s, 'shin' + s, 0.07], ['bacak', side, 'shin' + s, 'foot' + s, 0.05], ['ayak', side, 'foot' + s, 'toe' + s, 0.04]]),
  ['gövde', '', 'hips', 'chest', 0.13], ['gövde', '', 'chest', 'neck', 0.1], ['gövde', '', 'armL', 'armR', 0.07], ['baş', '', 'neck', 'top', 0.085]];
/** The ball on its way past one part of him: `deep` = how far it gets into it at most, m, negative = air, and `at` that moment; `from` = the moment they touch, and `to` = how fast that part goes towards the ball's way then, m/s, negative = out of it, `self` = without what his whole body does.
 *  Moments are steps, 0 = the first whole step in which he starts: up to -1 he knows of nothing yet */
interface Cut { part: string; side: string; deep: number; at: number; from: number; to: number; self: number }
function cuts(f: Film, start: number): Cut[] {
  const all: Record<string, Cut> = {}; for (const [part, side, x, y, thick] of PARTS) {
    const c = (all[side + part] ??= { part, side, deep: -9, at: 0, from: Infinity, to: 0, self: 0 }); for (let i = 1; i < f.looks.length; i++) {
      const A = f.looks[i - 1], B = f.looks[i], T = B.t - A.t, n = Math.max(1, Math.round(T * 8)); if (B.t <= f.pass - 4 || B.t > f.pass + 4) continue;
      for (let j = 1; j <= n; j++) {
        const u = j / n, t = A.t + T * u - start, p = mid(A.ball, B.ball, u), a = mid(A.J[x], B.J[x], u), b = mid(A.J[y], B.J[y], u), l = sub(b, a), k = clamp(dot(sub(p, a), l) / dot(l, l), 0, 1), off = sub(p, mid(a, b, k)), deep = thick + F.BALL - len(off); if (deep > c.deep) { c.deep = deep; c.at = t; }
        if (deep > 0 && t < c.from) { const go = sub(B.ball, A.ball), way = sub(off, mid([0, 0, 0], go, dot(off, go) / dot(go, go))) /* to the ball, square to its flight */, v = sub(mid(B.J[x], B.J[y], k), mid(A.J[x], A.J[y], k)), pace = (v: P) => dot(v, way) / (len(way) || 1) / (T * DT); c.from = t; c.to = pace(v); c.self = pace(sub(v, sub(B.J.hips, A.J.hips))); }
      }
    }
  }
  return Object.values(all);
}
const over = (f: Film, g: (i: number) => number) => { let m = 0; for (let i = Math.max(1, f.pass - 2); i < Math.min(f.shots.length, f.pass + 40); i++) m = Math.max(m, g(i)); return m; }, bent = (q: Shot, a: string, b: string, c: string) => angle(sub(q.J[b], q.J[a]), sub(q.J[c], q.J[b]));
const joints = (f: Film) => over(f, (i) => Math.max(...['L', 'R'].flatMap((s) => [bent(f.shots[i], 'arm' + s, 'fore' + s, 'hand' + s), bent(f.shots[i], 'thigh' + s, 'shin' + s, 'foot' + s)]))), neck = (f: Film) => over(f, (i) => angle(f.shots[i].eyes, f.shots[i].chest)), quick = (f: Film) => over(f, (i) => Math.max(...JOINTS.map((n) => len(sub(sub(f.shots[i].J[n], f.shots[i].J.hips), sub(f.shots[i - 1].J[n], f.shots[i - 1].J.hips))) / DT))), slip = (f: Film) => over(f, (i) => f.shots[i].slip), deep = (f: Film) => over(f, (i) => -f.shots[i].low), leaps = (f: Film) => over(f, (i) => (i > f.pass + 12 /* he runs after it by then */ ? 0 : len(sub(f.shots[i].J.hips, f.shots[i - 1].J.hips)) / DT));
const same = (a: Film, b: Film) => a.shots.length === b.shots.length && a.shots.every((q, i) => q.wq.every((x, j) => x === b.shots[i].wq[j]) && q.wp.every((x, j) => x === b.shots[i].wp[j]) && q.root.every((x, j) => x === b.shots[i].root[j]));

// ------------------------------------------------------------------ 1. the two goals of the match, and many like them
/** seconds an easy keeper needs to see it, as sim.ts draws them; `first` = struck first time */
const D = new Rng(11), sees = (first: boolean) => (D.range(0.09, 0.2) + (first ? 0.04 : 0)) * 1.05 * 1.4;
const REAL: [string, number, (n: number) => Case][] = [
  ['11.38 m, 0.48 s vole, 1.15 m yanından', 1.15, (n) => { const z0 = D.range(-6, 6); return { n, dist: Math.sqrt(11.38 ** 2 - z0 * z0), z0, y: 0.48, z: (D.next() < 0.5 ? -1 : 1) * D.range(2.6, 3.7), T: 0.48, hot: false, out: D.range(1, 4), side: D.range(-1.5, 1.5), react: sees(true), drift: 0 }; }],
  ['6.9 m, 0.23 s FIRTINA, 0.49 m yanından', 0.49, (n) => { const z0 = D.range(-3, 3); return { n, dist: Math.sqrt(6.9 ** 2 - z0 * z0), z0, y: 1.25, z: D.range(-3, 3), T: 0.23, hot: true, out: D.range(0.6, 3.5), side: D.range(-1.5, 1.5), react: sees(false), drift: 0 }; }]];
const twins: [Film, Film][] = [], pair = (c: Case): [Film, Film] => [film(c, true), film(c)]; console.log('1. Maçtaki iki gol: kaleci nasıl duruyor olabilirdi');
for (const [name, near, make] of REAL) {
  let fit = 0, left = 0; const won: [Film, Film][] = [], moved: Film[] = []; for (let n = 0; n < 6000; n++) { const c = make(n), f = film(c, false, 0); if (f.goal < 0 || Math.abs(f.near - near) > 0.2) continue; fit++; if (f.dive) { if (moved.length < 150) moved.push(film(c)); continue; } left++; const p = pair(c); if (p[1].at >= 0) won.push(p); }
  const show = (a: Film[]) => [0.5, 0].map((u) => cm(pick(a.map((f) => goes(f, 8, 8)), u))).join(' / '); ok(name, fit > 0 && won.length === left, `${fit} gol, ${left} tanesinde simülasyon onu yerinde bırakıyor, ${won.length} tanesinde irkiliyor`); twins.push(...won.slice(0, 40));
  console.log(`       eli ya da ayağı topa doğru, ortanca / en az: simülasyonun oynattığı ${moved.length} golde ${show(moved)}${left ? `, bıraktıklarında ${show(won.map((p) => p[0]))} -> ${show(won.map((p) => p[1]))}` : ''}`);
  sheet(near > 1 ? 'az-vole' : 'az-firtina', moved.sort((a, b) => goes(a, 8, 8) - goes(b, 8, 8)).slice(0, 4));      // the ones who move least of all who are moved
}
/** `called` = too late as well, but the simulation has called him: the measure for all who only start at it */
const lab: [Film, Film][] = [], called: Film[] = []; let shots = 0, untouched = 0, equal = 0, goals = 0, frozen = 0; for (let n = 0; n < 1100; n++) {
  const dist = D.range(5, 16), z0 = D.range(-9, 9), z = D.range(-3.8, 3.8), c: Case = { n, dist, z0, y: D.next() < 0.4 ? D.range(0.13, 0.7) : D.range(0.7, 2.4), z, T: hyp(dist, z - z0) / D.range(20, 34), hot: D.next() < 0.3, out: Math.min(dist * 0.5, D.range(0.4, 4)), side: D.range(-1.6, 1.6), react: sees(D.next() < 0.4), drift: D.next() < 0.3 ? D.range(-2, 2) : 0 }, [o, f] = pair(c); shots++; if (f.goal >= 0) goals++;
  if (f.at >= 0) lab.push([o, f]); else { untouched++; if (same(o, f)) equal++; if (f.goal > f.pass + 1 && !f.dive && f.near < 2.5) frozen++; if (f.goal >= 0 && f.shots.slice(f.pass - 3, f.pass + 3).some((q) => q.clip.startsWith('gk_late'))) called.push(f); }
}
const all = [...twins, ...lab], was = all.map((p) => p[0]), now = all.map((p) => p[1]), of = (a: Film[], g: (f: Film) => number, u = 0.5) => pick(a.map(g), u), hands = (f: Film) => goes(f, 8);
console.log(`\n2. ${shots} şut, ${goals} gol: ${lab.length} tanesinde irkiliyor, yukarıdakilerle ${all.length}; ${called.length} tanesinde simülasyon onu geç çağırıyor`);
ok('yakınından geçip giren hiçbir topta donup kalmıyor', !frozen, `${frozen} gol`); ok('ölçü eski hâlindeki donmayı görüyor, 0.13 s', of(was, hands) < 0.2, `el ya da ayak ortanca ${cm(of(was, hands))}`); ok('eldiven ya da ayak topa gidiyor, ortanca / en az', of(now, hands) > 0.3 && of(now, hands, 0) > 0.15, `${cm(of(now, hands))} / ${cm(of(now, hands, 0))}, çağrılanlarda ${cm(of(called, hands))} / ${cm(of(called, hands, 0))}`); ok('ağırlığı kayıyor, ortanca / en çok', of(now, (f) => sways(f, 8)) > 0.05 && of(now, (f) => sways(f, 8), 1) < 0.6, `${cm(of(was, (f) => sways(f, 8)))} -> ${cm(of(now, (f) => sways(f, 8)))} / ${cm(of(now, (f) => sways(f, 8), 1))}`);
ok('top yanına gelmeden kıpırdamıyor', now.every((f, i) => f.at >= f.pass - 1 && f.shots.slice(0, f.at).every((q, j) => q.wq.join() === was[i].shots[j].wq.join())));

console.log('\n3. Vücut, zemin ve top'); ok('dirsek, diz ve boyun insan sınırında', of(now, joints, 1) < 166 && of(now, neck, 1) < 80, `${deg(of(now, joints, 1))}, ${deg(of(now, neck, 1))}`); ok('hiçbir eklem sıçramıyor, en hızlısı', of(now, quick, 1) < 22, `${of(was, quick, 1).toFixed(1)} -> ${of(now, quick, 1).toFixed(1)} m/s`); ok('kalçası bir yerden bir yere atlamıyor', of(now, leaps, 1) < 7, `${of(was, leaps, 1).toFixed(1)} -> ${of(now, leaps, 1).toFixed(1)} m/s`);
ok('basan ayak kaymıyor, %90', of(now, slip, 0.9) < 0.25, `${of(was, slip, 0.9).toFixed(2)} -> ${of(now, slip, 0.9).toFixed(2)} m/s`); ok('çime gömülmüyor', of(now, deep, 1) < 0.1, `${cm(of(was, deep, 1))} -> ${cm(of(now, deep, 1))}`); { const h = (a: Film[]) => a.filter((f) => air(f) < -0.02).length; ok('top kolunun içinden geçmiyor', h(now) <= h(was), `${h(was)} -> ${h(now)} / ${all.length}, ortanca açıklık ${cm(of(now, air))}`); }
{ // three pictures a step. His springs do not land on the same centimetre then, in the reflexes that have always been there neither
  const gap = (f: Film) => { const q = at(film(f.c, false, 3), f.pass + 6), p = at(f, f.pass + 6); return Math.max(...BODY.map((n) => len(sub(p.J[n], q.J[n])))); }, g = now.map(gap), h = called.slice(0, 100).map(gap); ok('ağır çekimde çağrılanlar kadar aynı, ortanca / %90', pick(g) < 0.05 && pick(g, 0.9) < pick(h, 0.9) + 0.01, `${(pick(g) * 100).toFixed(1)} / ${(pick(g, 0.9) * 100).toFixed(1)} cm, çağrılanlarda ${(pick(h) * 100).toFixed(1)} / ${(pick(h, 0.9) * 100).toFixed(1)} cm`); }

console.log('\n4. Topun içinden geçtiği yerler, eski -> yeni, 2 cm\'den derin');
// What is left are gloves and forearms he holds ready beside him: for the simulation he ends at his shoulders (deflection.ts). The ball is in them before he can know of it, no reflex takes them out of its way
for (const [how, n] of [['60 resim', 1], ['ağır çekim', 8]] as const) { // drawn eight times a step he starts within the step in which it comes by, and not at the end of it
  const pairs = all.map(([o, f], i) => { const [a, b] = n > 1 ? [film(f.c, true, n), film(f.c, false, n)] : [o, f]; return { name: `${i >= twins.length ? 'karışık' : f.c.hot ? 'fırtına' : 'vole'} ${f.c.n}`, was: cuts(a, f.at), now: cuts(b, f.at) }; }), into = (c: Cut) => c.deep > 0.02, most = (a: Cut[]) => cm(Math.max(0, ...a.map((c) => c.deep))), ms = (t: number) => (t * DT * 1000).toFixed(0) + ' ms'; let more = 0, fresh = 0;
  console.log(`  ${how}: bölge, vaka, en derin, yenide temas irkilmeden önce / geldiği adımda / sonra`);
  for (const part of new Set(PARTS.map((p) => p[0]))) { const [a, b] = (['was', 'now'] as const).map((k) => pairs.flatMap((p) => p[k].filter((c) => c.part === part && into(c)))), late = (q: Cut[]) => q.filter((c) => c.from > 0).length; more += Math.max(0, b.length - a.length); fresh += Math.max(0, late(b) - late(a)); console.log(`       ${part.padEnd(8)} ${a.length} -> ${b.length}, ${most(a)} -> ${most(b)}, ${b.filter((c) => c.from <= -1).length} / ${b.filter((c) => c.from > -1 && c.from <= 0).length} / ${late(b)}`); }
  console.log(`       hepsi    ${(['was', 'now'] as const).map((k) => pairs.filter((p) => p[k].some(into)).length).join(' -> ')} / ${pairs.length} şut`);
  if (n > 1) for (const { name, was, now } of pairs) now.forEach((c, i) => { if (into(c) || into(was[i]) || (name === 'fırtına 3951' /* the one watched in the match */ && c.deep > -0.15)) console.log(`       ${name.padEnd(13)} ${(c.side + c.part).padEnd(11)} ${(was[i].deep * 100).toFixed(1)} -> ${(c.deep * 100).toFixed(1)} cm, ${c.from < Infinity ? `temas ${ms(c.from)}, topun yoluna ${c.to.toFixed(1)} m/s, kolun kendisi ${c.self.toFixed(1)}, ` : ''}en yakın ${ms(c.at)}`); });
  ok(`${how}: irkilme hiçbir bölgede yeni kesişme açmıyor`, !more, `${more} vaka`); ok(`${how}: irkildikten sonra yeni temas başlamıyor`, !fresh, `${fresh} vaka`);
}

console.log('\n5. Gerisi eskisi gibi'); ok('irkilmediği her şutta pozlar bire bir aynı', equal === untouched, `${equal}/${untouched}`); ok('top, kaleci ve rastgele sayılar çizimle ve çizimsiz aynı', all.every((p) => p[0].path === p[1].path && film(p[1].c, false, 0).path === p[1].path), `${all.length} şut`); ok('uçuşu değişen dalış yok', now.every((f) => !f.dive), `${now.filter((f) => f.dive).length} dalış`);
{ // whole matches: the scripted player on easy, drawn and not drawn
  const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), play = (g: number, drawn: boolean) => {
    const dice = new Rng(4100 + g), paint = new Rng(1); R = dice; const s: any = new Sim({ half: 60, difficulty: 0.45, seed: 910 + g * 7, human: true, style: STYLES[1 + (g % 4)] }, [0.86, 0.76]), game = (W.__game = { S: s, ctl: {} as any }), I: Input = newInput(); R = paint; const A: any = drawn ? new Actors(s, TEAM, TEAM) : null; R = dice; let sum = '', starts = 0, last: unknown = null, goals = 0; (0, eval)(BOT); s.setPhase('kickoff'); if (A) for (const [i, a] of A.a.entries()) if (i % 11 || i > 11) a.update = a.cloth = () => {};
    for (let i = 0; i < 60 * 300 && s.phase !== 'full' && !s.so; i++) { if (A) { R = paint; A.prev(); R = dice; } if (s.phase !== 'goal') game.ctl.bot(I); s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; goals += s.events.filter((e: any) => e.e === 'goal').length; s.events.length = 0; if (A) { R = paint; A.update(DT, 1, CAM, i * DT, 900); R = dice; const o = A.starts[0] ?? A.starts[1]; if (o && o !== last) { last = o; starts++; } } if (i % 30 === 0) sum += [s.ball.x, s.ball.z, s.rng.s].join() + ';'; if (s.phase === 'goal' && s.phaseT > 1) { s.afterGoal(s.lastGoal === 0 ? 1 : 0); s.events.length = 0; } if (s.phase === 'half') { if (s.next === 'shootout') break; s.nextHalf(); } }
    return { sum, starts, goals };
  };
  let eq = 0, starts = 0, goals = 0; const N = 8; for (let g = 0; g < N; g++) { const a = play(g, true), b = play(g, false); if (a.sum === b.sum) eq++; starts += a.starts; goals += a.goals; } ok('kolay seviyede bütün maçlar çizimle ve çizimsiz aynı', eq === N, `${eq}/${N} maç, ${goals} gol, ${starts} irkilme`);
}

// ------------------------------------------------------------------ the picture: his real skin, drawn without a browser as in tools/miss.ts
function sheet(name: string, films: Film[], steps = [-6, -2, 0, 2, 4, 6, 9, 14, 22], w = 200, h = 230) {
  const X = steps.length * w, Y = films.length * h, rgb = new Uint8Array(X * Y * 3), zb = new Float32Array(X * Y).fill(1e9), m = PACK.keeper, d = readFileSync(file('keeper.bin')), buf = d.buffer.slice(d.byteOffset, d.byteOffset + d.length) as ArrayBuffer, g = (k: string, T: any) => { const a = m['lod1.' + k]; return new T(buf, a.o, a.n * a.c); }, pos = g('position', Float32Array), si = g('skinIndex', Uint8Array), sw = g('skinWeight', Uint8Array), rg = g('region', Uint8Array), ix = g('index', Uint32Array), COL = [[196, 150, 120], [40, 190, 90], [28, 34, 40], [40, 170, 80], [225, 225, 230], [250, 250, 250], [245, 245, 245], [250, 250, 250]];
  films.forEach((f, j) => steps.forEach((o, i) => {
    const q = at(f, f.pass + o), end = Math.sign(q.root[0]), c = at(f, f.pass).J.hips, eye: P = [c[0] - end * 4.2, 1.6, c[2] + 2.2 * (Math.sign(at(f, f.pass).ball[2] - c[2]) || 1)] /* from the side it comes by */, fw = sub([c[0], 0.95, c[2]], eye), l = len(fw), n: P = [fw[0] / l, fw[1] / l, fw[2] / l], rl = hyp(n[0], n[2]), rt: P = [-n[2] / rl, 0, n[0] / rl], up: P = [-rt[2] * n[1], rt[2] * n[0] - rt[0] * n[2], rt[0] * n[1]], k = h / 2 / Math.tan(17 / DEG), x0 = i * w, y0 = j * h;
    const to = (p: P): P => { const e = sub(p, eye), D = dot(e, n); return [x0 + w / 2 + (dot(e, rt) / D) * k, y0 + h / 2 - (dot(e, up) / D) * k, D]; }, put = (x: number, y: number, D: number, col: number[], s: number) => { x |= 0; y |= 0; if (x < x0 || y < y0 || x >= x0 + w - 2 || y >= y0 + h - 2 || D < 0.1 || D >= zb[y * X + x]) return; zb[y * X + x] = D; for (let e = 0; e < 3; e++) rgb[(y * X + x) * 3 + e] = clamp(col[e] * s, 0, 255); };
    for (let y = y0; y < y0 + h - 2; y++) for (let x = x0; x < x0 + w - 2; x++) { const a = (x - x0 - w / 2) / k, b = (y0 + h / 2 - y) / k, dy = n[1] + up[1] * b, D = -eye[1] / dy, gx = eye[0] + (n[0] + rt[0] * a + up[0] * b) * D, gz = eye[2] + (n[2] + rt[2] * a + up[2] * b) * D; rgb.set(dy >= 0 ? [70, 78, 96] : Math.abs(gx * end - F.HX) < 0.06 ? [225, 235, 225] : (Math.floor(gx) + Math.floor(gz)) & 1 ? [52, 104, 48] : [58, 114, 52], (y * X + x) * 3); }
    { const [x, y, D] = to(q.ball), e = (F.BALL / D) * k; if (D > 0.3) for (let a = -e; a <= e; a++) for (let b = -e; b <= e; b++) if (a * a + b * b <= e * e) put(x + a, y + b, D, [255, 210, 40], 1 - 0.2 * ((a + b) / e + 0.6)); }
    const B = m.bones as { j: P }[], N = pos.length / 3, S: P[] = [], O: P[] = [], co = Math.cos(q.root[2]), s = Math.sin(q.root[2]), v = new V3(), Q = B.map((_, b) => new THREE.Quaternion(...(q.wq.slice(b * 4, b * 4 + 4) as [number, number, number, number])));
    for (let a = 0; a < N; a++) { let x = 0, y = 0, z = 0; for (let e = 0; e < 4; e++) { const u = sw[a * 4 + e] / 255, b = si[a * 4 + e]; if (!u) continue; const J = B[b].j; v.set(pos[a * 3] - J[0], pos[a * 3 + 1] - J[1], pos[a * 3 + 2] - J[2]).applyQuaternion(Q[b]); x += u * (v.x + q.wp[b * 3]); y += u * (v.y + q.wp[b * 3 + 1]); z += u * (v.z + q.wp[b * 3 + 2]); } x *= q.root[3]; y *= q.root[4]; z *= q.root[3]; const p: P = [q.root[0] + x * co + z * s, y, q.root[1] - x * s + z * co]; O.push(p); S.push(to(p)); }
    for (let a = 0; a < ix.length; a += 3) { const [A, C, E] = [ix[a], ix[a + 1], ix[a + 2]], u = sub(O[C], O[A]), e = sub(O[E], O[A]), nn: P = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]], lit = 0.42 + (0.5 * Math.max(0, nn[1] * 0.75 - nn[0] * 0.4 * end + nn[2] * 0.5) + 0.22 * Math.abs(dot(nn, n))) / (len(nn) || 1), [p, r, t] = [S[A], S[C], S[E]], area = (r[0] - p[0]) * (t[1] - p[1]) - (t[0] - p[0]) * (r[1] - p[1]); if (Math.abs(area) < 1e-6) continue;
      for (let y = Math.ceil(Math.min(p[1], r[1], t[1])); y <= Math.max(p[1], r[1], t[1]); y++) for (let x = Math.ceil(Math.min(p[0], r[0], t[0])); x <= Math.max(p[0], r[0], t[0]); x++) { const a1 = ((r[0] - x) * (t[1] - y) - (t[0] - x) * (r[1] - y)) / area, a2 = ((t[0] - x) * (p[1] - y) - (p[0] - x) * (t[1] - y)) / area, a3 = 1 - a1 - a2; if (a1 >= -1e-4 && a2 >= -1e-4 && a3 >= -1e-4) put(x, y, a1 * p[2] + a2 * r[2] + a3 * t[2], COL[rg[A * 4]] ?? COL[0], lit); } }
  }));
  const raw = Buffer.alloc((X * 3 + 1) * Y); for (let y = 0; y < Y; y++) raw.set(rgb.subarray(y * X * 3, (y + 1) * X * 3), y * (X * 3 + 1) + 1); const part = (t: string, b: Buffer) => { const c = Buffer.concat([Buffer.from(t), b]), o = Buffer.alloc(c.length + 8); o.writeUInt32BE(b.length); c.copy(o, 4); o.writeUInt32BE(crc32(c) >>> 0, c.length + 4); return o; }, H = Buffer.alloc(13); H.writeUInt32BE(X, 0); H.writeUInt32BE(Y, 4); H.set([8, 2, 0, 0, 0], 8);
  const dir = new URL('../art/cache/gecrefleks/', import.meta.url); mkdirSync(dir, { recursive: true }); writeFileSync(new URL(name + '.png', dir), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', H), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]));
}
sheet('firtina', twins.sort((a, b) => Math.abs(a[1].near - 0.49) - Math.abs(b[1].near - 0.49)).slice(0, 3).flat()); sheet('digerleri', [0.1, 0.5, 0.85].flatMap((u) => lab[Math.floor(lab.length * u)]));      // before above after
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
