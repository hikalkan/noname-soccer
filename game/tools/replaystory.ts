// node --experimental-transform-types tools/replaystory.ts - gol tekrarı golü anlatıyor mu: vuruş anında ayak (ya da kafa) ile top, çizgide top ile uçan kaleci aynı resimde mi. highlights.mjs, take.ts ve refinshot.ts'nin yanında durur, onların yerine geçmez
// Vuruşlar gerçek kliplerle, kaleci kendi kararıyla, resim gerçek iskelet ve gerçek three.js kamerasıyla ölçülür; highlight.ts'nin kendi tahmini (yalnız ayak bastığı yer) kullanılmaz
// 1. örnek: iki kale, iki köşe; uzak köşe, parmak ucu, iç direk, aşırtma, vole, kafa, röveşata, kalabalık   2. vuruş   3. top ve kaleci, çizgiden 10 kare önceden 9 kare sonrasına   4. seçim: topun önüne ya da dibine rakip konunca   5. süre, kadraj, hareket, düzen
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { clamp, DEG, hypot, Rng } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { BIG } from '../src/game/gait.ts';
import { plan, sees, Tape, type P3, type Strike, type Take } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { strike } from '../src/game/story.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type KickKind } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const T0 = Date.now(), DT = 1 / 60, W = globalThis as any, IDLE = newInput(), CAM = new THREE.PerspectiveCamera(), V = THREE.Vector3; type V = THREE.Vector3; let dice = new Rng(1), bad = 0; Math.random = () => dice.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? '✓' : '✗ HATA'} ${name}  ${note}`); }, at = (a: number[], k: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] ?? 0, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), pc = (x: number) => `%${(100 * x).toFixed(1)}`;

// ------------------------------------------------------------------ real bones without skin, as in keeperframe.ts
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; W.window = W;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };

type Limb = [string, string, number]; const LIMB: Limb[] = [['hips', 'chest', 0.15], ['chest', 'neck', 0.12], ['head', 'head', 0.115], ...['L', 'R'].flatMap((s) => ([['arm', 'fore', 0.05], ['fore', 'hand', 0.04], ['thigh', 'shin', 0.085], ['shin', 'foot', 0.055], ['foot', 'toe', 0.04]] as const).map(([a, b, r]): Limb => [a + s, b + s, r]))];
const joint = (A: any, id: number, n: string, y = 0, z = 0): V => A.joint(A.a[id], A.a[id].view.rig.idx[n], new V(), 0, y, z), ray = new THREE.Ray(), on = new V();
/** does one of these men hide p from the lens? but = joints that may be in front of it: the boot that strikes the ball */
const hides = (A: any, e: V, p: V, men: number[], but = '') => { const far = p.distanceTo(e) - 0.12; ray.origin.copy(e); ray.direction.subVectors(p, e).normalize(); return men.some((id) => LIMB.some(([a, b, r]) => a !== but && b !== but && ray.distanceSqToSegment(joint(A, id, a), joint(A, id, b, a === 'head' ? 0.1 : 0), undefined, on) < (r * BIG) ** 2 && on.distanceTo(p) > 0.12 && on.distanceTo(e) < far)); };

// ------------------------------------------------------------------ one goal, struck by a real man past a real keeper
/** from, z = where it comes from and where it crosses the line, metres from the middle; near = a rival at his heels; out = metres the keeper has come off his line. v = 0: the ball flies as the match itself strikes it, z is only the side it is meant for */
interface Case { name: string; kind: KickKind; dist: number; from: number; y: number; z: number; v: number; near?: boolean; out?: number }
const CASES: Case[] = [
  { name: 'uzak köşe, adam yapışık', kind: 'shot', dist: 22, from: -6, y: 0.9, z: 3.3, v: 29, near: true }, { name: 'parmak ucundan', kind: 'shot', dist: 17, from: 3, y: 1.7, z: 2.9, v: 27 }, { name: 'iç direkten', kind: 'shot', dist: 14, from: -3, y: 0.8, z: 3.83, v: 27 }, { name: 'aşırtma', kind: 'chip', dist: 25, from: 1, y: 0, z: 2.5, v: 0, out: 12 /* struck from 20 metres he is back in time for every chip that clears his hands, and saves it */ },
  { name: 'vole', kind: 'volley', dist: 13, from: 2, y: 1.2, z: -3.2, v: 25, near: true }, { name: 'kafa', kind: 'header', dist: 8, from: -1, y: 1.6, z: 3, v: 17, near: true }, { name: 'röveşata', kind: 'bicycle', dist: 11, from: 0, y: 1.5, z: -2.9, v: 23 }, { name: 'kalabalıkta yerden', kind: 'shot', dist: 10, from: 4, y: 0.2, z: -3.1, v: 23, near: true },
];
/** foe = the rival at his heels, -1 = nobody */
interface Shot { q: Case; name: string; end: number; S: Sim; A: any; T: Tape; m: Strike; foe: number }
/** as in tools/overhead.ts, but the ball goes exactly where it is meant to as soon as he has struck it (not a chip). null = no goal, or a keeper who has done nothing about it: he throws himself after a shot, and runs back after a chip */
function stage(q: Case, end: 1 | -1, side: 1 | -1, seed: number): Shot | null {
  dice = new Rng(seed); const t = (seed % 2) as 0 | 1, S = new Sim({ half: 600, difficulty: 0.76, seed, human: false, style: STYLES[1 + (seed % 4)] }, [0.8, 0.8]), X = S as any, b = S.ball, d = end, gx = d * F.HX, by = S.ps[t * 11 + 9], g = S.gk(1 - t), x = gx - d * q.dist, z = q.from * side, to = q.z * side; S.dir = t === 0 ? [d, -d] : [-d, d]; S.phase = 'play'; S.phaseT = 5; S.set = null; S.now = 20; S.time = 60; S.sinceKick = 9;
  for (const p of S.ps) { S.resetPl(p); p.think = 9; p.cool = 1; p.off = !!p.idx && p !== by; p.x = p.idx ? -d * (15 + p.idx * 2) : -S.dir[p.team] * (F.HX - 1.3); p.z = p.idx ? 28 : 0; /* the tape knows nothing of `off`: whoever does not play is far away */ }
  const put = (i: number, px: number, pz: number) => { const p = S.ps[i]; p.off = false; p.x = px; p.z = pz; p.face = Math.atan2(x - px || 1, z - pz); }, foe = (1 - t) * 11; [[7, 6.5], [9, -6.5], [5, -5.5]].forEach(([a, c], i) => put(foe + 2 + i, gx - d * a, c)); put(t * 11 + 8, gx - d * 8, -side * 8); if (q.near) put(foe + 6, x + d * 0.75, z - Math.sign(to - z || 1) * 1.05);
  by.cool = g.cool = 0; g.x = gx - d * (q.out ?? 1.3); g.z = clamp(z * 0.12, -0.6, 0.6); g.face = Math.atan2(x - g.x, z - g.z); g.react = 0.1 + 0.02 * (seed % 4);
  if (q.kind === 'shot' || q.kind === 'chip') { by.x = x; by.z = z; by.face = Math.atan2(gx - x, to - z); S.putBall(x + Math.sin(by.face) * 0.5, z + Math.cos(by.face) * 0.5); S.gain(by); S.startKick(by, q.kind, 0.7, d, q.kind === 'chip' ? 0.8 * Math.sign(to) : 0, null); }
  else { // the ball comes in from the side on which no rival stands, and he meets it in the air
    const N = 26, y = q.kind === 'volley' ? 0.8 : 1.95; S.putBall(x - d * 2, z + Math.sign(to - z || 1) * 9); b.y = 1; b.last = S.ps[t * 11 + 8]; b.lastTeam = t; S.sinceKick = 0; X.launch(x, y, z, N * DT); const c = S.ghost(); for (let i = 0; i < N * 2; i++) S.fly(c, DT / 2, false);
    by.x = c.x; by.z = c.z; by.face = (Math.PI / 2) * (q.kind === 'bicycle' ? -d : d); S.startKick(by, q.kind, 0.85, 0, 0, null); const k = by.kick as any; by.face = by.aim; X.meet(by, N * DT);
    const ax = Math.sin(by.aim), az = Math.cos(by.aim), ahead = q.kind === 'bicycle' ? -0.15 : q.kind === 'volley' ? 0.57 : 0.22, w = q.kind === 'volley' ? (by.clip.endsWith('_M') ? 0.55 : -0.55) : 0; Object.assign(k, { cx: c.x, cy: c.y, cz: c.z, plain: false, lead: 0, near: false, bx: c.x - ax * ahead - az * w, bz: c.z - az * ahead + ax * w }); by.x = k.bx; by.z = k.bz; by.jx = by.jz = 0;
  }
  S.events.length = 0; const A: any = new Actors(S, TEAM, TEAM), T = new Tape(); let time = 0, sent = false, m: Strike | null = null, left = 50, stood = g.x; A.sync(true); const shoot = () => { A.update(DT, 1, CAM, (time += DT), 900); A.record(); T.push(A.ball, A.a); }; for (let i = 0; i < 45; i++) { A.prev(); shoot(); }
  for (let i = 0; i < 260 && left > 0; i++) {
    A.prev(); S.step(DT, IDLE); for (const e of S.events.splice(0)) {
      if (e.e === 'kick') { T.kick(e.p.id); if (e.p !== by || sent) return null; sent = true; stood = g.x; if (q.v) { Object.assign(b, { curl: 0, lift: 0, wob: 0, hot: 0 }); X.launch(gx, q.y, to, hypot(gx - b.x, to - b.z) / q.v); } }
      if (e.e === 'goal' && !m) { const dives = g.state === 'dive' && !!g.save; if (e.own || e.by !== by || !(dives || (q.out && d * (g.x - stood) > 1))) return null; m = T.strike(e, Math.sign(b.x), g.id); }
    }
    shoot(); if (m) left--; else if (S.phase !== 'play') return null;
  }
  return m && { q, name: `${q.name}, ${end > 0 ? 'sağ' : 'sol'} kale, ${to > 0 ? '+' : '-'}z`, end, S, A, T, m, foe: q.near ? foe + 6 : -1 };
}

// ------------------------------------------------------------------ what is on the screen
const VIEWS: [name: string, aspect: number, big: boolean][] = [['16:9', 16 / 9, true], ['16:9 sıradan', 16 / 9, false], ['4:3', 4 / 3, true], ['21:9', 21 / 9, true], ['9:16', 9 / 16, true]], TRUNK = ['head', 'chest', 'hips', 'handL', 'handR'];
/** Shares of the seconds. Strike: both = ball and boot or head in the picture, rival = a rival hides the ball, own = he does himself, duel = in the last fifth of a second before it the rival at his heels is in the picture too. Line: whole = ball, head, trunk and both gloves in the picture, part = the ball and at least his trunk, clear = nobody hides ball, head or gloves; front = how far his chest looks to the lens as the ball goes past him, -1..1 */
interface Look { shot: Shot; view: number; n: number; angle: string; both: number; rival: number; own: number; duel: number; whole: number; part: number; clear: number; front: number; out: number; px: number; tan: number; secs: number; turn: number; jerk: number; hit: boolean }
function watch(shot: Shot, view: number, n: number, k: Take): Look {
  const { S, A, T, m } = shot, cam = new THREE.PerspectiveCamera(40, VIEWS[view][1], 0.1, 300), D = new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, A), e = cam.position, dir = new V(), was = new V(), others = (...not: number[]) => S.ps.filter((p) => !p.off && !not.includes(p.id) && hypot(A.a[p.id].view.root.position.x - e.x, A.a[p.id].view.root.position.z - e.z) > 1.6).map((p) => p.id), inside = (p: V) => { const v = p.clone().project(cam); return v.z < 1 && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.872; };
  const r: Look = { shot, view, n, angle: k.angle, both: 0, rival: 0, own: 0, duel: 0, whole: 0, part: 0, clear: 0, front: 0, out: 0, px: 0, tan: 0, secs: k.secs, turn: 0, jerk: 0, hit: strike(k) === m.hit }; let struck = 0, line = 0, before = 0, w0 = -1, past = Infinity; D.take = k; D.cut('replay');
  for (let i = 0; i * DT < k.secs; i++) {
    const fr = k.frame(i * DT), f = k.from + fr; A.play((A.total - 1 - f) / 60, cam, 1080); D.frame = fr; D.update(DT, S, 0); const b: V = A.ball.clone(), seen = inside(b); if (!seen) r.out++;
    if (shot.foe >= 0 && f >= m.hit - 12 && f <= m.hit) { before++; if (others().includes(shot.foe) && inside(joint(A, shot.foe, 'chest'))) r.duel++; }
    if (Math.abs(f - m.hit) <= 2.5) {
      const near = ['head', 'footL', 'footR', 'toeL', 'toeR', 'shinL', 'shinR'].map((n) => ({ n, p: joint(A, m.who, n) })).sort((p, q) => p.p.distanceTo(b) - q.p.distanceTo(b))[0]; struck++; if (seen && inside(near.p)) r.both++; if (hides(A, e, b, others(m.who))) r.rival++; else if (hides(A, e, b, [m.who], near.n)) r.own++;
    }
    if (f >= m.line - 10 && f <= m.line + 9) {
      const J = TRUNK.map((n) => joint(A, m.gk, n)), rest = others(m.gk), it = J.map(inside); line++; if (seen && it.every(Boolean)) r.whole++; if (seen && it[1] && it[2]) r.part++; if (![b, J[0], J[3], J[4]].some((p) => hides(A, e, p, rest))) r.clear++;
      if (Math.abs(f - m.line) < 1) { r.px = (F.BALL * 1080 * cam.projectionMatrix.elements[5]) / b.distanceTo(e); r.tan = 1 / cam.projectionMatrix.elements[5]; }
    }
    if (f >= m.hit) { const hips = joint(A, m.gk, 'hips'), l = hips.distanceTo(b); if (f <= m.line && l < past) { past = l; const chest = joint(A, m.gk, 'chest'); r.front = joint(A, m.gk, 'chest', 0, 1).sub(chest).normalize().dot(e.clone().sub(chest).normalize()); } }
    cam.getWorldDirection(dir); const w = i ? Math.acos(clamp(dir.dot(was), -1, 1)) / DEG / DT : -1; r.turn = Math.max(r.turn, w); if (w0 >= 0) r.jerk = Math.max(r.jerk, Math.abs(w - w0)); w0 = w; was.copy(dir);
  }
  r.duel /= before || 1; for (const s of ['both', 'rival', 'own'] as const) r[s] /= struck || 1; for (const s of ['whole', 'part', 'clear'] as const) r[s] /= line || 1; return r;
}

// ------------------------------------------------------------------ every case at both ends and into both corners
const shots: Shot[] = [], looks: Look[] = [], takes: Take[][] = [], cost: number[] = [], state = (S: Sim) => JSON.stringify([S.ball.x, S.ball.y, S.ball.z, S.rng.s, S.score, S.ps.map((p) => [p.x, p.z, p.state, p.t])]); let touched = 0, other = 0;
/** two pictures more for every goal: a rival right in front of the ball, or right behind it, as seen from the lens that was chosen without him. Where the striker himself stands there (from behind, over his shoulder) nobody else can: then he is that much further away on the same line, APART from him. off = metres he stands beside the look to the ball in the angle that knows him, wall = he still stands before it, pair = share of the frames around the line that show ball and keeper together in that angle */
const APART = 0.8, planted: Record<'önünde' | 'dibinde', { q: Case; off: number; wall: boolean; pair: number }[]> = { önünde: [], dibinde: [] };
const pair = (T: Tape, m: Strike, k: Take) => { let n = 0; for (let f = m.line - 8; f < m.line + 8; f++) { const i = f - k.from, [x, z] = T.man(f, m.gk), shows = (p: P3) => { const [u, v, d] = sees(k.eye(i), k.yaw[i], k.pitch[i], k.tan[i], 16 / 9, p); return d > 0.5 && Math.abs(u) < 0.95 && Math.abs(v) < 0.872; }; if (shows(T.ball(f)) && shows({ x, y: 0.9, z })) n++; } return n / 16; };
CASES.forEach((q, c) => { for (const end of [1, -1] as const) for (const side of [1, -1] as const) {
  let s: Shot | null = null; for (let go = 0; go < 14 && !s; go++) s = stage(q, end, side, 1000 + c * 97 + (end > 0 ? 0 : 31) + (side > 0 ? 0 : 13) + go * 1009); if (!s) { console.log(`    gol olmadı: ${q.name}, ${end > 0 ? 'sağ' : 'sol'} kale`); continue; } shots.push(s); const { T, m, S } = s, before = state(S); dice = new Rng(9);
  VIEWS.forEach(([, aspect, big], v) => { const t0 = performance.now(), K = plan(T, m, aspect, big); cost.push(performance.now() - t0); takes.push(K); const again = plan(T, m, aspect, big); if (again.length !== K.length || again.some((k, i) => k.angle !== K[i].angle || k.yaw.some((y, j) => y !== K[i].yaw[j]) || k.tan.some((y, j) => y !== K[i].tan[j]))) other++; K.forEach((k, n) => looks.push(watch(s!, v, n, k))); });
  const k = plan(T, m, 16 / 9, false)[0], e = k.eye(m.hit - k.from), b = T.ball(m.hit), l = hypot(b.x - e.x, b.z - e.z), ux = (b.x - e.x) / l, uz = (b.z - e.z) / l, man = S.ps.find((p) => p.off && p.idx)!.id;
  for (const [where, on] of [['önünde', -0.9], ['dibinde', 0.7]] as const) { const [hx, hz] = T.man(m.hit, m.who); let to: number = on; while (hypot(b.x + ux * to - hx, b.z + uz * to - hz) < APART) to += Math.sign(on) * 0.05; const x = b.x + ux * to, z = b.z + uz * to, T2 = Object.create(T, { man: { value: (f: number, i: number) => (i === man && Math.abs(f - m.hit) < 14 ? [x, z] : T.man(f, i)) } }) as Tape, k2 = plan(T2, m, 16 / 9, false)[0], E = k2.eye(m.hit - k2.from), L = hypot(b.x - E.x, b.z - E.z), off = Math.abs((x - E.x) * (b.z - E.z) - (z - E.z) * (b.x - E.x)) / L, along = ((x - E.x) * (b.x - E.x) + (z - E.z) * (b.z - E.z)) / L; planted[where].push({ q, off, wall: off < 0.3 && along < L && E.y + ((b.y - E.y) * along) / L < 1.9, pair: pair(T2, m, k2) }); }
  if (state(S) !== before) touched++;
} });

const first = looks.filter((l) => !l.n), worst = (L: Look[], f: (l: Look) => number, s = 1) => { const l = [...L].sort((a, b) => s * (f(a) - f(b)))[0]; return l ? `en kötü ${f(l).toFixed(2)} (${l.shot.name}, ${VIEWS[l.view][0]}, ${l.angle}.${l.n + 1})` : '-'; };
console.log(`\n1. ÖRNEK  ${CASES.length * 4} denemeden ${shots.length} gol, ${looks.length} çekim`); ok('her türden, iki kalede de', CASES.every((q) => shots.some((s) => s.q === q)) && shots.length >= 24 && Math.min(shots.filter((s) => s.end > 0).length, shots.filter((s) => s.end < 0).length) >= 10, CASES.map((q) => `${q.name} ${shots.filter((s) => s.q === q).length}`).join(', '));
ok('her gol gerçek çizgiyi direklerin arasından, topun tamamıyla geçer', shots.every(({ T, m, end }) => { const b = T.ball(T.over(m)); return m.s === end && end * b.x >= F.HX + F.BALL - 1e-3 && Math.abs(b.z) < F.GW && b.y < F.GH; }));
{ const high = shots.filter((s) => s.q.out).map(({ T, m }) => { let f = m.hit; while (f < m.line && m.s * T.ball(f).x < m.s * T.man(f, m.gk)[0]) f++; return T.ball(f).y; }); ok('aşırtma, geri koşan kalecinin gerçekten üstünden geçer', high.length > 0 && Math.min(...high) > 2.25, `yanından geçerken ${high.map((y) => y.toFixed(2)).join(', ')} m`); }
console.log('\ngol türü (16:9, ilk açı)     açı             vuruşta rakip / kendi  kaleci+top tam  gövdesi  önü açık  göğsü');
for (const q of CASES) { const L = first.filter((l) => l.shot.q === q && !l.view); if (L.length) console.log(`${q.name.padEnd(28)}  ${L.map((l) => l.angle[0]).join(' ').padEnd(14)}  ${`${pc(mean(L.map((l) => l.rival)))} / ${pc(mean(L.map((l) => l.own)))}`.padStart(20)}  ${pc(mean(L.map((l) => l.whole))).padStart(14)}  ${pc(mean(L.map((l) => l.part))).padStart(7)}  ${pc(mean(L.map((l) => l.clear))).padStart(8)}  ${mean(L.map((l) => l.front)).toFixed(2)}`); }

console.log('\n2. VURUŞ ANI'); ok('top ile vuran ayak ya da kafa hep aynı resimde', looks.every((l) => l.both === 1), worst(looks, (l) => l.both)); ok('rakip topu örtmez', mean(first.map((l) => l.rival)) < 0.04 && first.filter((l) => l.rival > 0.5).length <= first.length * 0.03, worst(first, (l) => l.rival, -1)); ok('vuranın kendi gövdesi de seyrek örter', mean(first.map((l) => l.own)) < 0.15, `${pc(mean(first.map((l) => l.own)))}, ${worst(first, (l) => l.own, -1)}`);
{ const L = first.filter((l) => !l.view && l.shot.foe >= 0); ok('vuruştan önceki ikili mücadele kaybolmaz: dibindeki rakip de resimde', L.length > 0 && mean(L.map((l) => l.duel)) >= 0.8, `${pc(mean(L.map((l) => l.duel)))}, ${worst(L, (l) => l.duel)}`); }
console.log('\n3. TOP VE KALECİ, ÇİZGİDE');
VIEWS.forEach(([name, , big], v) => { const L = first.filter((l) => l.view === v), need = v === 4 ? 0.7 : 0.85; ok(`${name.padEnd(12)} başı, gövdesi, iki eldiveni ve top birlikte`, mean(L.map((l) => l.whole)) >= need, `sürenin ${pc(mean(L.map((l) => l.whole)))}${big ? '' : ' (tek hareketli değil)'}, ${worst(L, (l) => l.whole)}`); ok(`${name.padEnd(12)} hiçbir golde top yalnız kalmaz`, L.every((l) => l.part > 0.5), worst(L, (l) => l.part)); });
{ const L = first.filter((l) => l.shot.q.out); ok('aşırtmada da kaleci topla birlikte, sırtından değil', mean(L.map((l) => l.part)) > 0.75 && mean(L.map((l) => l.front)) > 0, `gövdesi ${pc(mean(L.map((l) => l.part)))}, başı ve eldivenleriyle ${pc(mean(L.map((l) => l.whole)))}, göğsü ${mean(L.map((l) => l.front)).toFixed(2)}`); }
ok('kaleci arkadan bir karaltı değildir', first.filter((l) => l.front < -0.45).length <= first.length * 0.08, `${first.filter((l) => l.front < -0.45).length} / ${first.length}, ${worst(first, (l) => l.front)}`); ok('top, başı ve eldivenleri açık', mean(first.map((l) => l.clear)) > 0.9, `${pc(mean(first.map((l) => l.clear)))}, ${worst(first, (l) => l.clear)}`);

console.log('\n4. SEÇİM'); { const a = planted.önünde, b = planted.dibinde, blocked = a.filter((p) => p.wall).length; ok('rakip topun önüne girince o açı seçilmez', a.length > 0 && blocked <= a.length * 0.04, `${blocked} / ${a.length}`); ok('topun hemen arkasındaki rakip ayakla karışmaz: çoğu golde yana ayrılır', mean(b.map((p) => p.off)) > 0.3, `önce 0 m, şimdi ortalama ${mean(b.map((p) => p.off)).toFixed(2)} m, yarım metreden çok ayrılan ${b.filter((p) => p.off > 0.5).length} / ${b.length}`); ok('ondan kaçarken bu kez onu topun önüne almaz', b.filter((p) => p.wall).length <= b.length * 0.04, `${b.filter((p) => p.wall).length} / ${b.length}`);
  ok('ve golü kaybetmez: çizgide top ile kaleci yine birlikte', b.length > 0 && mean(b.map((p) => p.pair)) >= 0.85, `karelerin ${pc(mean(b.map((p) => p.pair)))}`); for (const q of CASES) { const L = b.filter((p) => p.q === q); if (L.length) console.log(`       ${q.name.padEnd(26)} yana ${L.map((p) => p.off.toFixed(2)).join('  ')} m   çizgide ${pc(mean(L.map((p) => p.pair)))}`); } }

console.log('\n5. ESKİ SÖZLER'); ok('süre uzamaz, en çok iki açı, sıradan golde bir', takes.every((K, i) => { const { 2: big } = VIEWS[i % VIEWS.length]; return K.length <= (big ? 2 : 1) && K[0].secs <= (big ? (K.length > 1 ? 4 : 5.1) : 4.4) + 0.01 && (!K[1] || K[1].secs <= 2.61); }), `en uzun ${Math.max(...takes.map((K) => K.reduce((s, k) => s + k.secs, 0))).toFixed(2)} sn`); ok('ağır çekim vuruşta, yerinden oynamamış', looks.every((l) => l.hit));
ok('top her karede resimde', looks.every((l) => !l.out), worst(looks, (l) => l.out, -1)); { const L = looks.filter((l) => VIEWS[l.view][1] > 1.5 && VIEWS[l.view][1] < 2); ok('kadraj gevşemez, top küçülmez (16:9)', at(L.map((l) => l.tan), 0.5) < 0.19 && at(L.map((l) => l.px), 0.5) > 45, `çizgide yarı yükseklik ortanca ${at(L.map((l) => l.tan), 0.5).toFixed(3)}, en çok ${at(L.map((l) => l.tan), 1).toFixed(3)}; top ortanca ${at(L.map((l) => l.px), 0.5).toFixed(0)}, en az ${at(L.map((l) => l.px), 0).toFixed(0)} satır`); }
ok('göz izleyebilir, sarsılmaz', at(looks.map((l) => l.turn), 0.95) < 150 && at(looks.map((l) => l.jerk), 0.95) < 9, `derece/sn ortanca ${at(looks.map((l) => l.turn), 0.5).toFixed(0)}, yüzde 95 ${at(looks.map((l) => l.turn), 0.95).toFixed(0)}; kareler arası fark yüzde 95 ${at(looks.map((l) => l.jerk), 0.95).toFixed(1)}; ${worst(looks, (l) => l.turn, -1)}`);
ok('aynı golde hep aynı açı; maça ve zarlara dokunmaz', !other && !touched, `${other}, ${touched}`); console.log(`       açı seçimi ortanca ${at(cost, 0.5).toFixed(0)}, yüzde 95 ${at(cost, 0.95).toFixed(0)} ms`);
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
