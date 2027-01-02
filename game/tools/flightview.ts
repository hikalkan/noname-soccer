// node --experimental-transform-types tools/flightview.ts [maç] - gol tekrarında yenilen kalecinin uçuşu okunuyor mu: başı ve topa uzanan eldiveni görünüyor mu, yoksa kendi dizinin, tabanının, kalçasının arkasında mı. take.ts ve replaystory.ts'nin yanında durur, onların yerine geçmez
// A/B: "önce" = aynı bant, ama kalecinin eklemleri yok; o zaman highlight.ts ve story.ts uçuşu hiç sormaz. "şimdi" = oyundaki gibi. İkisi de Director'dan geçer ve aynı kareler gerçek iskelet, gerçek three.js kamerasıyla ölçülür. highlight.ts'nin kendi hesabı (shrouded) ölçüye karışmaz
// 1. örnek: bildirilen gol ve benzerleri, iki kale, iki köşe; donup kalan kaleci; gerçek maçların bütün golleri   2. uçuş   3. golün kalanı: top, vuruş, öndekiler, hareket, açı çeşitliliği   4. düzen ve süre
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { clamp, DEG, hypot, Rng, wrapPi } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { BIG } from '../src/game/gait.ts';
import { plan, Tape, type Strike, type Take } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { APART, way } from '../src/game/story.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const T0 = Date.now(), DT = 1 / 60, W = globalThis as any, MATCHES = +(process.argv[2] ?? 14), IDLE = newInput(), CAM = new THREE.PerspectiveCamera(), V = THREE.Vector3; type V = THREE.Vector3; let dice = new Rng(1), bad = 0; Math.random = () => dice.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? '✓' : '✗ HATA'} ${name}  ${note}`); }, at = (a: number[], k: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] ?? 0, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

// ------------------------------------------------------------------ real bones without skin, as in replaystory.ts
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; W.window = W;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');

/** a goal that can be shown again. A and T have begun together, so a frame of the one is a frame of the other */
interface Goal { name: string; real: boolean; S: Sim; A: any; T: Tape; m: Strike }

// ------------------------------------------------------------------ goals that are set up
/** as in replaystory.ts: from, z = where it comes from and where it crosses the line, metres from the middle; still = a keeper who does not move */
interface Case { name: string; dist: number; from: number; y: number; z: number; v: number; still?: boolean }
const REPORTED = 'bildirilen gol', CASES: Case[] = [ // the first one at the right goal and with -z is the one that was seen in a match: 13 metres, half high, into the far corner
  { name: REPORTED, dist: 13.2, from: 0.83, y: 1.35, z: 3, v: 28 }, { name: 'yerden, yakından', dist: 10, from: -3, y: 0.25, z: 3.2, v: 24 }, { name: 'üst köşe', dist: 19, from: 2, y: 2.1, z: 3.1, v: 28 },
  { name: 'çapraz, uzak köşe', dist: 17, from: -5, y: 1.1, z: 3.3, v: 29 }, { name: 'uzaktan', dist: 24, from: 1, y: 1.6, z: 3.2, v: 31 }, { name: 'kaleci donup kaldı', dist: 15, from: -2, y: 0.9, z: 3, v: 27, still: true },
];
/** He strikes it with his real clip, it flies exactly where it is meant to, and what the keeper does about it is up to him. null = no goal, or he has not done what this case is about */
function stage(q: Case, end: 1 | -1, side: 1 | -1, seed: number): Goal | null {
  dice = new Rng(seed); const t = (seed % 2) as 0 | 1, S = new Sim({ half: 600, difficulty: 0.76, seed, human: false, style: STYLES[1 + (seed % 4)] }, [0.8, 0.8]), b = S.ball, gx = end * F.HX, by = S.ps[t * 11 + 9], g = S.gk(1 - t), x = gx - end * q.dist, z = q.from * side, to = q.z * side; S.dir = t === 0 ? [end, -end] : [-end, end]; S.phase = 'play'; S.phaseT = 5; S.set = null; S.now = 20; S.time = 60; S.sinceKick = 9;
  for (const p of S.ps) { S.resetPl(p); p.think = 9; p.cool = 1; p.off = !!p.idx && p !== by; p.x = p.idx ? -end * (15 + p.idx * 2) : -S.dir[p.team] * (F.HX - 1.3); p.z = p.idx ? 28 : 0; }
  const put = (i: number, px: number, pz: number) => { const p = S.ps[i]; p.off = false; p.x = px; p.z = pz; p.face = Math.atan2(x - px || 1, z - pz); }, foe = (1 - t) * 11; [[7, 6.5], [9, -6.5], [5, -5.5]].forEach(([a, c], i) => put(foe + 2 + i, gx - end * a, c)); put(t * 11 + 8, gx - end * 8, -side * 8);
  by.cool = g.cool = 0; g.x = gx - end * 1.3; g.z = clamp(z * 0.12, -0.6, 0.6); g.face = Math.atan2(x - g.x, z - g.z); by.x = x; by.z = z; by.face = Math.atan2(gx - x, to - z); S.putBall(x + Math.sin(by.face) * 0.5, z + Math.cos(by.face) * 0.5); S.gain(by); S.startKick(by, 'shot', 0.7, end, 0, null);
  S.events.length = 0; const A: any = new Actors(S, TEAM, TEAM), T = new Tape(); let time = 0, sent = false, m: Strike | null = null, left = 50; A.sync(true); const shoot = () => { A.update(DT, 1, CAM, (time += DT), 900); A.record(); T.push(A.ball, A.a); }; for (let i = 0; i < 45; i++) { A.prev(); shoot(); }
  for (let i = 0; i < 260 && left > 0; i++) {
    A.prev(); S.step(DT, IDLE); for (const e of S.events.splice(0)) {
      if (e.e === 'kick') { T.kick(e.p.id); if (e.p !== by || sent) return null; sent = true; if (q.still) g.react = 9; Object.assign(b, { curl: 0, lift: 0, wob: 0, hot: 0 }); (S as any).launch(gx, q.y, to, hypot(gx - b.x, to - b.z) / q.v); }
      if (e.e === 'goal' && !m) { if (e.own || e.by !== by || (g.state === 'dive' && !!g.save) === !!q.still) return null; m = T.strike(e, Math.sign(b.x), g.id); }
    }
    shoot(); if (m) left--; else if (S.phase !== 'play') return null;
  }
  return m && { name: `${q.name}, ${end > 0 ? 'sağ' : 'sol'} kale, ${to > 0 ? '+' : '-'}z`, real: false, S, A, T, m };
}

// ------------------------------------------------------------------ goals of real matches
/** Plays match g as in take.ts, to its end or until `done`. From step `eyes` on there are bodies. goal = told one second after each goal, step = when it was */
function play(g: number, eyes: number, goal: (q: Goal, step: number) => boolean) {
  dice = new Rng(4100 + g); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), I = newInput(), game = (W.__game = { S, ctl: {} as any }), aside = <R>(f: () => R) => { const own = dice; dice = new Rng(9); const x = f(); dice = own; return x; }; (0, eval)(BOT); S.setPhase('kickoff');
  let A: any = null, T = new Tape(), wait = 0, step = 0, m: Strike | null = null; const cut = () => { T.cut(); A?.sync(true); };
  for (let t = 0; t < 60 * 400 && S.phase !== 'full' && !S.so; t++) {
    if (!A && t >= eyes) aside(() => { A = new Actors(S, TEAM, TEAM); A.sync(true); T = new Tape(); });
    A?.prev(); if (!m) game.ctl.bot(I); S.step(DT, m ? IDLE : I); for (const k of BTNS) I[k].pressed = I[k].released = false;
    for (const e of S.events) { if (e.e === 'kick') T.kick(e.p.id); if (e.e === 'phase' && (e.p === 'kickoff' || (e.p === 'setpiece' && S.set!.kind !== 'throwin'))) cut(); if (e.e === 'goal') { m = T.strike(e, Math.sign(S.ball.x), S.gk((1 - e.team) as 0 | 1).id); wait = 60; step = t; } } S.events.length = 0;
    if (A) aside(() => { A.update(DT, 1, CAM, t * DT, 900); A.record(); T.push(A.ball, A.a); }); else T.push(S.ball, S.ps);
    if (m && --wait < 0) { const q: Goal = { name: `maç ${g}, adım ${step}`, real: true, S, A, T, m }; if (aside(() => goal(q, step))) return; S.afterGoal(S.ball.x > 0 === S.dir[0] > 0 ? 1 : 0); cut(); m = null; }
    if (S.phase === 'half') { if (S.next === 'shootout') return; S.nextHalf(); cut(); }
  }
}

// ------------------------------------------------------------------ what is on the screen
/** from joint to joint, and how thick he is there */
const LIMB: [string, string, number][] = [['hips', 'chest', 0.15], ['chest', 'neck', 0.12], ['head', 'head', 0.115], ...['L', 'R'].flatMap((s) => ([['arm', 'fore', 0.05], ['fore', 'hand', 0.04], ['thigh', 'shin', 0.085], ['shin', 'foot', 0.055], ['foot', 'toe', 0.04]] as const).map(([a, b, r]): [string, string, number] => [a + s, b + s, r]))];
interface Bone { a: V; b: V; r: number; n: string }
const joint = (A: any, id: number, n: string, y = 0, z = 0): V => A.joint(A.a[id], A.a[id].view.rig.idx[n], new V(), 0, y, z), body = (A: any, id: number): Bone[] => LIMB.map(([a, b, r]) => ({ a: joint(A, id, a), b: joint(A, id, b, a === 'head' ? 0.1 : 0), r: r * BIG, n: b })), ray = new THREE.Ray(), on = new V();
/** is one of these limbs between the lens and p? but = the one p belongs to */
const shut = (e: V, p: V, L: Bone[], but = '') => { const far = p.distanceTo(e) - 0.12; ray.origin.copy(e); ray.direction.subVectors(p, e).normalize(); return L.some((q) => q.n !== but && ray.distanceSqToSegment(q.a, q.b, undefined, on) < q.r ** 2 && on.distanceTo(p) > 0.12 && on.distanceTo(e) < far); };
/** the middle of something round and eight points on its edge, as the lens sees it */
const disc = (e: V, c: V, r: number): V[] => { const d = c.clone().sub(e).normalize(), u = new V(0, 1, 0).cross(d).normalize(), v = d.clone().cross(u); return [c, ...Array.from({ length: 8 }, (_, i) => c.clone().addScaledVector(u, r * Math.cos((i * Math.PI) / 4)).addScaledVector(v, r * Math.sin((i * Math.PI) / 4)))]; };
/** the keeper in this picture: the middle of his head and of the glove that is further out, which hand that is, and whether he lies in the air */
function keeper(A: any, id: number) {
  const hips = joint(A, id, 'hips'), head = joint(A, id, 'head', 0.1), [l, r] = ['L', 'R'].map((s) => { const f = joint(A, id, 'fore' + s), h = joint(A, id, 'hand' + s); return h.clone().addScaledVector(h.clone().sub(f), 0.3); }), left = l.distanceTo(hips) > r.distanceTo(hips), glove = left ? l : r;
  return { hips, head, glove, hand: left ? 'handL' : 'handR', lies: head.y - hips.y < 0.75 * head.distanceTo(hips) && hypot(glove.x - hips.x, glove.z - hips.z) > 0.65 };
}
/** has he thrown himself before the ball was in? One who was down already when it was struck has not */
function flies({ A, m }: Goal): boolean { for (let f = m.hit; f <= Math.min(m.line + 3, A.total - 1); f++) { A.play((A.total - 1 - f) / 60, CAM, 1080); const q = keeper(A, m.gk); if (q.lies) return f > m.hit || q.hips.y > 0.3; } return false; }

/** One angle as it was on the screen. Shares of the time he is in the air, from 12 frames before the line until 9 after it: head, glove = so much of them is in the picture with nothing before it, ball = it is not behind him, long = his length across the look, 1 = all of it, front = chest or face to the lens, 0..1. clear = the mean of these five, severe = head, glove or length is lost.
 *  both = ball and foot or head in the picture at the strike, rival = somebody else hides the ball there, cut = pictures of it without all of the scorer, foes = seconds in which somebody else hides the ball on the line, out = pictures without the ball, px = its size on the line; turn = degrees a second, jerk = by how much that changes from one picture to the next */
interface Look { k: Take; head: number; glove: number; ball: number; long: number; front: number; clear: number; severe: boolean; both: number; rival: number; cut: number; foes: number; out: number; px: number; turn: number; jerk: number }
function watch({ S, A, m }: Goal, air: boolean, D: any, cam: THREE.PerspectiveCamera, k: Take): Look {
  const L: Look = { k, head: 0, glove: 0, ball: 0, long: 0, front: 0, clear: 1, severe: false, both: 0, rival: 0, cut: 0, foes: 0, out: 0, px: 0, turn: 0, jerk: 0 }, e = cam.position, dir = new V(), was = new V(), inside = (p: V) => { const v = p.clone().project(cam); return v.z < 1 && Math.abs(v.x) < 0.98 && Math.abs(v.y) < 0.872; }; let hits = 0, n = 0, w0 = -1;
  for (let i = 0; i * DT < k.secs; i++) {
    const fr = k.frame(i * DT), f = k.from + fr, hit = Math.abs(f - m.hit), line = f >= m.line - 12 && f <= m.line + 9; A.play((A.total - 1 - f) / 60, cam, 1080); D.frame = fr; D.update(DT, S, 0); const b: V = A.ball.clone(); if (!inside(b)) L.out++;
    if (hit < 6 || line) {
      // everybody near the look. app.ts leaves whoever is closer than 1.6 metres out of the picture
      const l = hypot(b.x - e.x, b.z - e.z) || 1, men: [number, Bone[]][] = []; A.a.forEach((a: any, id: number) => { const r = a.view.root.position, x = r.x - e.x, z = r.z - e.z; if (hypot(x, z) > 1.6 && Math.abs(x * (b.z - e.z) - z * (b.x - e.x)) / l < 4 && x * (b.x - e.x) + z * (b.z - e.z) < (l + 4) * l) men.push([id, body(A, id)]); }); const but = (id: number) => men.flatMap(([i, B]) => (i === id ? [] : B));
      if (hit < 6 && ['head', 'footL', 'footR'].some((j) => !inside(joint(A, m.who, j)))) L.cut++;
      if (hit <= 2.5) { hits++; const near = ['head', 'footL', 'footR', 'toeL', 'toeR', 'shinL', 'shinR'].map((j) => joint(A, m.who, j)).sort((p, q) => p.distanceTo(b) - q.distanceTo(b))[0]; if (inside(b) && inside(near)) L.both++; if (shut(e, b, but(m.who))) L.rival++; }
      if (line) {
        const rest = but(m.gk); if (f >= m.line - 3 && shut(e, b, rest)) L.foes += DT; if (Math.abs(f - m.line) < 1) L.px = (F.BALL * 1080 * cam.projectionMatrix.elements[5]) / b.distanceTo(e);
        const q = keeper(A, m.gk); if (air && f >= m.hit && q.lies) {
          const own = body(A, m.gk), all = [...own, ...rest], seen = (c: V, r: number, but: string) => mean(disc(e, c, r).map((p) => +(inside(p) && !shut(e, p, all, but)))), faces = (j: string) => { const o = joint(A, m.gk, j); return joint(A, m.gk, j, 0, 1).sub(o).normalize().dot(e.clone().sub(o).normalize()); };
          n++; L.head += seen(q.head, 0.09, 'head'); L.glove += seen(q.glove, 0.08, q.hand); L.ball += +!shut(e, b, own); L.long += q.glove.clone().sub(q.hips).normalize().cross(e.clone().sub(q.hips).normalize()).length(); L.front += clamp((Math.max(faces('chest'), faces('head')) + 0.5) / 0.7, 0, 1);
        }
      }
    }
    cam.getWorldDirection(dir); const w = i ? dir.angleTo(was) / DEG / DT : -1; L.turn = Math.max(L.turn, w); if (w0 >= 0) L.jerk = Math.max(L.jerk, Math.abs(w - w0)); w0 = w; was.copy(dir);
  }
  L.both /= hits || 1; L.rival /= hits || 1; if (n) { for (const s of ['head', 'glove', 'ball', 'long', 'front'] as const) L[s] /= n; L.clear = (L.head + L.glove + L.ball + L.front + Math.min(1, L.long / 0.7)) / 5; L.severe = L.head < 0.5 || L.glove < 0.5 || L.long < 0.45; } return L;
}

// ------------------------------------------------------------------ every goal, before and now
/** how it is shown: window, whether it is a big goal, and which angle the one before had */
const VIEWS: [name: string, aspect: number, big: boolean, last: string][] = [['16:9', 16 / 9, false, ''], ['16:9 büyük', 16 / 9, true, ''], ['16:9, önceki yandan', 16 / 9, false, 'side'], ['16:9, önceki arkadan', 16 / 9, false, 'behind'], ['16:9 büyük, önceki önden', 16 / 9, true, 'front'], ['9:16 büyük', 9 / 16, true, '']];
/** n = first or second angle. Where both have the same lens, was and now are the same look */
interface Pair { name: string; real: boolean; where: string; air: boolean; view: number; n: number; was: Look; now: Look }
const pairs: Pair[] = [], kinds: { was: string[]; now: string[] } = { was: [], now: [] }, cuts: { view: number; was: number; now: number; apart: number; secs: number }[] = [], cost = { was: [] as number[], now: [] as number[] }, tells = { was: [] as number[], now: [] as number[] }; let goals = 0, touched = 0, other = 0, boned = 0;
const alike = (a: Take, b: Take) => a.angle === b.angle && a.from === b.from && a.n === b.n && (['x', 'y', 'z'] as const).every((d) => a.a[d] === b.a[d] && a.b[d] === b.b[d]) && a.yaw.every((y, i) => y === b.yaw[i]) && a.tan.every((y, i) => y === b.tan[i]), same = (A: Take[], B: Take[]) => A.length === B.length && A.every((k, i) => alike(k, B[i]));
/** the same tape as if nobody had drawn the keepers, and one that has never had a body on it: reel.ts and matches without pictures have such */
const blind = (T: Tape): Tape => Object.create(T, { pose: { value: () => null } }), bare = (T: Tape): Tape => { const t = new Tape(), from = T.first; t.total = from; t.cut(); for (let f = from; f < T.total; f++) t.push(T.ball(f), Array.from({ length: T.men(f) }, (_, i) => { const [x, z] = T.man(f, i); return { x, z }; })); return t; };
/** all angles of the goal as the Director shows them with this tape. known = what has been measured already */
function show(q: Goal, air: boolean, T: Tape, [, aspect, big, last]: (typeof VIEWS)[number], ms: number[], known: Look[] = []): Look[] {
  const cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 300), D: any = new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, q.A); D.tape = T;
  return plan(T, q.m, aspect, big, last).map((k) => { q.A.play((q.A.total - 1 - k.from) / 60, cam, 1080); D.take = k; D.frame = 0; D.cut('replay'); const t = performance.now(); D.update(DT, q.S, 0); ms.push(performance.now() - t); const s: Take = D.shown; return known.find((l) => alike(l.k, s)) ?? watch(q, air, D, cam, s); });
}
const state = (S: Sim) => JSON.stringify([S.ball.x, S.ball.y, S.ball.z, S.rng.s, S.score, S.ps.map((p) => [p.x, p.z, p.state, p.t])]);
function tell(q: Goal) {
  const { S, T, m } = q, before = state(S), air = flies(q), old = blind(T), never = bare(T), where = `${m.s > 0 ? 'sağ' : 'sol'} ${T.ball(m.line).z > 0 ? '+' : '-'}z`; goals++; VIEWS.forEach((v, view) => {
    const [, aspect, big, last] = v; dice = new Rng(9); if (view < 2) { // each of them twice and in turn: the quicker run counts, so neither pays for the other's warming up
      const run = (T: Tape): [Take[], number] => { const t = performance.now(), K = plan(T, m, aspect, big, last); return [K, performance.now() - t]; }, a = run(old), b = run(T), c = run(old), d = run(T); cost.was.push(Math.min(a[1], c[1])); cost.now.push(Math.min(b[1], d[1])); if (!same(b[0], d[0])) other++; if (!same(a[0], plan(never, m, aspect, big, last))) boned++;
    }
    const was = show(q, air, old, v, tells.was), now = show(q, air, T, v, tells.now, was); was.forEach((l) => kinds.was.push(l.k.angle)); now.forEach((l) => kinds.now.push(l.k.angle));
    cuts.push({ view, was: was.length, now: now.length, apart: now[1] ? Math.abs(wrapPi(way(T, now[0].k, m.hit) - way(T, now[1].k, m.hit))) : Math.PI, secs: now.reduce((s, l) => s + l.k.secs, 0) }); for (let n = 0; n < Math.min(was.length, now.length); n++) pairs.push({ name: q.name, real: q.real, where, air, view, n, was: was[n], now: now[n] });
  });
  if (state(S) !== before) touched++;
}
CASES.forEach((q, c) => { for (const end of [1, -1] as const) for (const side of [1, -1] as const) { let s: Goal | null = null; for (let go = 0; go < 14 && !s; go++) s = stage(q, end, side, 2000 + c * 97 + (end > 0 ? 0 : 31) + (side > 0 ? 0 : 13) + go * 1009); if (s) tell(s); else console.log(`    gol olmadı: ${q.name}, ${end > 0 ? 'sağ' : 'sol'} kale, ${side > 0 ? '+' : '-'}z`); } });
for (let g = 0; g < MATCHES; g++) { const steps: number[] = []; play(g, Infinity, (_, step) => { steps.push(step); return false; }); for (const s of steps) play(g, s - 240, (q, step) => { if (step !== s) return false; tell(q); return true; }); }

// ------------------------------------------------------------------ what it was like
const WHERE = ['sağ +z', 'sağ -z', 'sol +z', 'sol -z'], air = pairs.filter((p) => p.air), moved = air.filter((p) => p.was !== p.now), first = air.filter((p) => !p.n), led = moved.filter((p) => !p.n), lost = (L: Pair[], s: 'was' | 'now') => L.filter((p) => p[s].severe).length, names = (L: Pair[]) => new Set(L.map((p) => p.name)).size, pct = (x: number) => (100 * x).toFixed(0).padStart(3);
const avg = (L: Pair[], f: (l: Look) => number, d = 2) => `${mean(L.map((p) => f(p.was))).toFixed(d)} > ${mean(L.map((p) => f(p.now))).toFixed(d)}`, worst = (L: Pair[], f: (p: Pair) => number) => { if (!L.length) return '-'; const p = L.reduce((a, b) => (f(b) < f(a) ? b : a)); return `en kötü ${f(p).toFixed(2)} (${p.name}, ${VIEWS[p.view][0]}, ${p.n + 1}. açı)`; };
/** `clear` is a mean of five: with glove, ball and chest in full view it is above 0.85 although his head is lost, and that is severe. So a first look that moves away from there has not left a flight that could be read, it has repaired one: the loss is gone and the mean is no lower than it was. Nothing else counts as that */
const mended = (was: Pick<Look, 'severe' | 'clear'>, now: Pick<Look, 'severe' | 'clear'>) => was.severe && !now.severe && now.clear >= was.clear;
console.log(`\n${goals} gol, ${pairs.length} çekim; kaleci ${names(air)} golde uçuyor. Ağır = başının ya da uzanan eldiveninin yarıdan azı görünüyor ya da boyu bakış boyunca\n\nuçuş, ilk açı                                açı               başı %      eldiveni %   boyu           okunur         ağır`);
for (const p of first) if (p.view < 2 && (!p.real || p.was !== p.now || p.was.severe)) console.log(`${p.name.padEnd(38)} ${p.view ? 'B' : ' '}  ${`${p.was.k.angle} > ${p.now.k.angle}`.padEnd(16)}  ${pct(p.was.head)} > ${pct(p.now.head)}   ${pct(p.was.glove)} > ${pct(p.now.glove)}   ${p.was.long.toFixed(2)} > ${p.now.long.toFixed(2)}   ${p.was.clear.toFixed(2)} > ${p.now.clear.toFixed(2)}   ${p.was.severe ? 'evet' : '-'} > ${p.now.severe ? 'evet' : '-'}${p.was === p.now ? '' : '  yeni yer'}`);

console.log('\n1. ÖRNEK'); ok('iki kale, iki köşe, hepsinde uçan kaleci', WHERE.every((w) => names(air.filter((p) => p.where === w)) >= 4), WHERE.map((w) => `${w} ${names(air.filter((p) => p.where === w))}`).join(', ')); ok('gerçek maçlardan da uçuşlar var', names(air.filter((p) => p.real)) >= 5, `${names(air.filter((p) => p.real))} gol`);
ok('ölçü hatayı gerçekten görüyor: önce ağır kayıplar var', lost(air, 'was') >= 6, `${lost(air, 'was')} / ${air.length} çekim`);
console.log('\n2. UÇUŞ'); for (const [name, L] of [['kontrollü', air.filter((p) => !p.real)], ['gerçek maç', air.filter((p) => p.real)], ...WHERE.map((w): [string, Pair[]] => [w, air.filter((p) => p.where === w)]), ...VIEWS.map(([n], i): [string, Pair[]] => [n, air.filter((p) => p.view === i)])] as [string, Pair[]][]) console.log(`       ${name.padEnd(26)} ağır ${String(lost(L, 'was')).padStart(3)} > ${String(lost(L, 'now')).padStart(3)} / ${String(L.length).padEnd(4)} baş ${avg(L, (l) => l.head)}  eldiven ${avg(L, (l) => l.glove)}  boy ${avg(L, (l) => l.long)}  okunur ${avg(L, (l) => l.clear)}`);
ok('ağır kayıp belirgin azalır', lost(air, 'now') <= 0.7 * lost(air, 'was'), `${lost(air, 'was')} > ${lost(air, 'now')}`); ok('her kalede ve köşede, kontrollüde de maçta da artmaz', [...WHERE.map((w) => air.filter((p) => p.where === w)), air.filter((p) => p.real), air.filter((p) => !p.real)].every((L) => lost(L, 'now') <= lost(L, 'was')));
ok('değişen ilk açılarda uçuş belirgin daha okunur', led.length > 0 && mean(led.map((p) => p.now.clear - p.was.clear)) > 0.1, `${led.length} çekim, ${avg(led, (l) => l.clear)}`); ok('hemen hiçbiri kötüleşmez', led.filter((p) => p.now.clear < p.was.clear - 0.08).length <= 0.1 * led.length, worst(led, (p) => p.now.clear - p.was.clear));
{ const raw = led.filter((p) => p.was.clear > 0.85), left = raw.filter((p) => !mended(p.was, p.now)); ok('uçuş zaten okunuyorsa ilk açı yerinde kalır', left.length <= 0.03 * first.length, `${left.length} / ${first.filter((p) => p.was.clear > 0.85).length}; ham ${raw.length}, onarılan ağır kayıp ${raw.length - left.length}`); }
{ // what is no repair: a step backwards, a loss that stays one, a look that had none, and a lens that has not moved, whatever it sees
  const look = (severe: boolean, clear: number) => ({ severe, clear }), sore = look(true, 0.86), fine = look(false, 0.86), none = [[sore, look(false, 0.859)], [sore, look(true, 1)], [fine, look(false, 1)], [fine, look(true, 1)], [fine, look(true, 0.7)], [sore, sore], [fine, fine]];
  ok('onarım yalnız gerçekten giderilen ağır kayıp', mended(sore, look(false, 0.86)) && mended(sore, look(false, 1)) && none.every(([a, b]) => !mended(a, b)) && air.every((p) => p.was !== p.now || !mended(p.was, p.now)), `${none.length} karşı örnek`); }
{ const L = first.filter((p) => p.name === `${REPORTED}, sağ kale, -z`); ok('bildirilen golde hiçbir ilk açı kötüleşmez, ağır kayıp en az yarıya iner', L.length === VIEWS.length && L.every((p) => p.now.clear >= p.was.clear - 0.05) && lost(L, 'now') <= lost(L, 'was') / 2, `${lost(L, 'was')} > ${lost(L, 'now')} ağır, okunur ${avg(L, (l) => l.clear)}`); }

console.log('\n3. GOLÜN KALANI, yeri değişen çekimlerde'); ok('top her karede resimde', pairs.every((p) => !p.now.out), worst(pairs, (p) => -p.now.out)); ok('vuruşta top ile vuran ayak ya da kafa birlikte', moved.every((p) => p.now.both >= (p.was.both < 1 ? p.was.both - 0.05 : 1)), worst(moved, (p) => p.now.both)); ok('golcü vuruşta tepeden tırnağa resimde, öncekinden az değil', moved.every((p) => p.now.cut <= p.was.cut + 3) && mean(moved.map((p) => p.now.cut)) <= mean(moved.map((p) => p.was.cut)) + 0.5, `eksik kare ${avg(moved, (l) => l.cut, 1)}, ${worst(moved, (p) => p.was.cut - p.now.cut)}`);
ok('vuruşta rakip topu daha çok örtmez', mean(moved.map((p) => p.now.rival)) <= mean(moved.map((p) => p.was.rival)) + 0.03, avg(moved, (l) => l.rival)); ok('çizgide başkası topu daha çok örtmez', mean(moved.map((p) => p.now.foes)) <= mean(moved.map((p) => p.was.foes)) + 0.02, `${avg(moved, (l) => l.foes, 3)} sn`); ok('top belirgin küçülmez', !moved.length || at(moved.map((p) => p.now.px / (p.was.px || 1)), 0.5) > 0.8, `çizgide ${avg(moved, (l) => l.px, 0)} satır`);
ok('göz izleyebilir, sarsılmaz', at(moved.map((p) => p.now.turn), 0.95) < 150 && at(moved.map((p) => p.now.jerk), 0.95) < 9, `yüzde 95 ${at(moved.map((p) => p.now.turn), 0.95).toFixed(0)} derece/sn, kareler arası ${at(moved.map((p) => p.now.jerk), 0.95).toFixed(1)}`);
{ const two = cuts.filter((c) => VIEWS[c.view][2]), A = ['side', 'behind', 'front'], share = (L: string[], a: string) => L.filter((k) => k === a).length / (L.length || 1); ok('ikinci açı kaybolmaz', two.filter((c) => c.now > 1).length >= 0.97 * two.filter((c) => c.was > 1).length, `${two.filter((c) => c.was > 1).length} > ${two.filter((c) => c.now > 1).length} / ${two.length}`); ok('iki açı en az 30 derece ayrı', cuts.every((c) => c.apart > APART - 1e-6)); ok('tekrar uzamaz', cuts.every((c) => c.secs <= (!VIEWS[c.view][2] ? 4.4 : c.now > 1 ? 6.6 : 5.1) + 0.02), `en uzun ${Math.max(...cuts.map((c) => c.secs)).toFixed(2)} sn`);
  ok('açılar tekdüzeleşmez', A.every((a) => share(kinds.now, a) < Math.max(0.6, Math.max(...A.map((b) => share(kinds.was, b))) + 0.1) && (!share(kinds.was, a) || share(kinds.now, a) > 0)), A.map((a) => `${a} %${pct(share(kinds.was, a)).trim()} > %${pct(share(kinds.now, a)).trim()}`).join(', ')); }

console.log('\n4. DÜZEN VE SÜRE'); { const L = pairs.filter((p) => !p.air); ok('kaleci uçmuyorsa hiçbir açı değişmez', L.length > 0 && L.every((p) => p.was === p.now), `${names(L)} gol, ${L.filter((p) => p.was !== p.now).length} değişen`); } ok('bedensiz bantta uçuş sorulmaz', !boned, `${boned}`); ok('aynı golde hep aynı açı; maça ve zarlara dokunmaz', !other && !touched, `${other}, ${touched}`);
ok('açı seçimi uzamaz', at(cost.now, 0.5) < 1.5 * at(cost.was, 0.5) + 1 && at(cost.now, 0.95) < 1.6 * at(cost.was, 0.95) + 2, `plan ortanca ${at(cost.was, 0.5).toFixed(1)} > ${at(cost.now, 0.5).toFixed(1)}, yüzde 95 ${at(cost.was, 0.95).toFixed(1)} > ${at(cost.now, 0.95).toFixed(1)}, en çok ${at(cost.was, 1).toFixed(1)} > ${at(cost.now, 1).toFixed(1)} ms`); ok('hikayenin yeri de kısa sürede bulunur', at(tells.now, 0.95) < 60, `retell yüzde 95 ${at(tells.was, 0.95).toFixed(1)} > ${at(tells.now, 0.95).toFixed(1)}, en çok ${at(tells.was, 1).toFixed(1)} > ${at(tells.now, 1).toFixed(1)} ms`);
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exit(bad ? 1 : 0);
