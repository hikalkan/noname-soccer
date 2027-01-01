// node --experimental-transform-types tools/freekickview.ts [tekrar] - the picture of a direct free kick from the strike to the next scene, on real kicks and real skeletons. What the kick itself does is the business of tools/freekick.ts
// 1. the sample   2. can it be read: keeper, ball, both posts, and who stands in the way   3. after the ball is out   4. one smooth way   5. off the wall, out at the side, and when the match camera takes over   6. nothing else has changed   7. 30, 60 and 144 pictures a second
// ÖNCE = the camera this one has replaced, formula by formula, on the same kicks and in the same pictures. The same number always gives the same result; the exit code is 1 when one of the checks fails
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { clamp, clamp01, DEG, hypot, Rng, smooth } from '../src/core/math.ts';
import { Director, Grip } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { widen } from '../src/game/follow.ts';
import { BIG } from '../src/game/gait.ts';
import { sees } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type BtnName, type Input } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const T0 = Date.now(), DT = 1 / 60, N = +(process.argv[2] ?? 0) || 2, W = globalThis as any, V = THREE.Vector3; type V = THREE.Vector3; let dice = new Rng(1), bad = 0; Math.random = () => dice.next();
const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? `  (${info})` : ''}`); }, head = (t: string) => console.log('\n' + t);
const at = (a: number[], k: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] ?? 0, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), top = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0), pc = (x: number) => `%${(100 * x).toFixed(1)}`;

// ------------------------------------------------------------------ real bones without skin, as in netcam.ts
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; W.window = W;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

const d1 = new V(), d2 = new V(), d3 = new V();
/** how near the straight way from e to p comes to the limb a-b */
const gap = (e: V, p: V, a: V, b: V) => { d1.subVectors(p, e); d2.subVectors(b, a); d3.subVectors(e, a); const A = d1.dot(d1), E = d2.dot(d2), B = d1.dot(d2), c = d1.dot(d3), f = d2.dot(d3), n = A * E - B * B; let s = E < 1e-9 ? clamp(-c / A, 0, 1) : n > 1e-9 ? clamp((B * f - c * E) / n, 0, 1) : 0, t = E < 1e-9 ? 0 : (B * s + f) / E; if (t < 0 || t > 1) { t = clamp(t, 0, 1); s = clamp((B * t - c) / A, 0, 1); } return d3.addScaledVector(d1, s).addScaledVector(d2, -t).length(); };
const LIMB: [string, string, number][] = [['hips', 'chest', 0.15], ['chest', 'neck', 0.12], ['armL', 'armR', 0.09], ['head', 'head', 0.115], ...['L', 'R'].flatMap((s) => ([['arm', 'fore', 0.05], ['fore', 'hand', 0.04], ['thigh', 'shin', 0.085], ['shin', 'foot', 0.055], ['foot', 'toe', 0.04]] as [string, string, number][]).map(([a, b, r]): [string, string, number] => [a + s, b + s, r]))], KEEPER = ['head', 'chest', 'hips', 'handL', 'handR', 'shinL', 'shinR'];
type Limbs = [V, V, number][];
const joint = (A: any, a: any, n: string): V => A.joint(a, a.view.rig.idx[n], new V(), 0, n === 'head' ? 0.1 : 0), limbs = (A: any, a: any): Limbs => LIMB.map(([p, q, r]) => [joint(A, a, p), joint(A, a, q), r * BIG]);

// ------------------------------------------------------------------ the camera behind a free kick as it was
const soft = (v: number, a: number, c: number) => { const o = Math.abs(v) - a; return o > 0 ? Math.sign(v) * (a + c * (1 - Math.exp(-o / c))) : v; }, look = (e: V, g: V) => [Math.atan2(g.x - e.x, g.z - e.z), Math.atan2(g.y - e.y, hypot(g.x - e.x, g.z - e.z))];
/** it knew no shot, and the next restart was its own from the moment the ball was out */
class Old {
  P = new V(); L = new V(); free = 0; private p0 = new V(); private l0 = new V(); private u = new V(); private lay = [0, 0];
  constructor(public cam: THREE.PerspectiveCamera, private dir: number) {}
  get heading() { return look(this.P, this.L)[0]; }
  update(dt: number, S: Sim, b: V) {
    const { P, L, cam } = this, s = S.set; this.free = s ? 0 : this.free + dt; const bx = s ? s.x : b.x, bz = s ? s.z : b.z, gx = this.dir * F.HX, l = hypot(gx - bx, bz) || 1, ux = (gx - bx) / l, uz = -bz / l;
    if (s) { this.p0.set(bx - ux * 7.6 - uz * 1.5, 2.35, bz - uz * 7.6 + ux * 1.5); this.l0.set(bx + ux * l * 0.55, 0.75, bz + uz * l * 0.55); this.u.set(ux, 0.05, uz); }
    P.copy(this.p0).addScaledVector(this.u, smooth(0, 1.6, this.free) * 2); L.copy(this.l0); if (!s) L.lerp(b, 0.35 * smooth(0, 0.8, this.free)); this.pan(!s, b);
    cam.position.copy(P); cam.lookAt(L); cam.fov = 37 * widen(cam.aspect); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  private pan(live: boolean, b: V) {
    const { P, L } = this, A = this.cam.aspect, t = Math.tan((37 * widen(A) * DEG) / 2), [y, p] = look(P, L), [x, h] = sees(P, y, p, t, A, b); if (!live) { this.lay = [Math.min(0.8, Math.abs(x)), Math.min(0.8, Math.abs(h))]; return; }
    const X = soft(x, Math.max(0.6, this.lay[0]), 0.1) * t * A, Y = soft(h, Math.max(0.6, this.lay[1]), 0.1) * t, [by, bp] = look(P, b), q = Math.asin(clamp((Math.sin(bp) * hypot(1, X, Y)) / hypot(1, Y), -1, 1)) - Math.atan(Y), a = by + Math.atan2(X, Math.cos(q) - Y * Math.sin(q)), r = P.distanceTo(L); L.set(P.x + Math.sin(a) * Math.cos(q) * r, P.y + Math.sin(q) * r, P.z + Math.cos(a) * Math.cos(q) * r);
  }
}

// ------------------------------------------------------------------ one kick, seen through every window at once
/** name, shape of the window, and the match camera he has chosen */
const VIEWS: [name: string, aspect: number, zoom: number][] = [['16:9', 16 / 9, 2], ['21:9', 21 / 9, 3], ['4:3', 4 / 3, 0], ['9:16', 9 / 16, 1]], WIDE = [0, 1, 2], HOLD = 1.5 /* app.ts, behindHold */, LATE = 0.6 /* so much of its way the ball has behind it when the keeper begins to matter, and so many seconds from then on he does */;
interface Plan { /** metres to the goal, and how far to the right of its middle he sees the ball */ m: number; side: number; /** none = the computer takes it */ key?: BtnName; hold?: number; /** the arrow on the picture: left, none, right */ way?: number; seed: number; /** he plays towards the other goal */ flip?: boolean; team?: 0 | 1; seats?: readonly (0 | 1)[]; /** sent into the wall, metres beside the middle of it */ wall?: number; /** off somebody, on its way, and out at the side */ out?: boolean }
/** One window: in every pair the first number is the new camera and the second one the old. All of it as long as both are still behind the kick */
interface Seen {
  view: number; /** the keeper as a share of the height, the ball in rows of 1080, the share of him somebody hides */ man: [number[], number[]]; ball: [number[], number[]]; hid: [number[], number[]]; /** pictures of that time in which he, the ball or a post is not in it */ cut: [number, number]; late: number;
  /** pictures with the ball dead, those of them in which keeper and the place where it went out are seen, and metres the lens has leapt when it went out */ dead: number; kept: [number, number]; leap: [number, number];
  /** pictures without the ball while it is in play; also on the way to the match camera */ lost: number; /** metres of the longest step, degrees a second of the quickest turn */ step: number; turn: number[]; /** metres it has gone back and opened again, as a share, before anybody has met the ball */ back: number; open: number; /** metres to the nearest head, and over the grass to the taker */ close: [number, number]; taker: number;
  /** seconds from the strike until the match camera takes over, -1 = never */ hand: [number, number]; /** how wide it is open once the ball has been off the wall for 0.9 s, as a share of the old one */ wide: number; /** degrees between the two headings */ head: number;
  /** how far it is from the old camera before the strike, and until the ball is out: the largest of place, look and opening */ before: number; apart: number;
}
interface Take { p: Plan; /** it was a shot */ shot: boolean; how: string; next: string; /** seconds to the first touch, and until it was out */ met: number; gone: number; seen: Seen[]; /** the way of the lens of the first window, t, x, y, z and where it looks */ way: number[][]; touched: number; /** the match camera was on before the throw-in was given */ ready: boolean }
const press = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
const state = (S: Sim) => [S.rng.s, S.phase, S.phaseT, S.ball.x, S.ball.y, S.ball.z, S.ball.vx, S.ball.vy, S.ball.vz, S.ball.shot?.t, S.events.length, ...S.ps.map((p) => p.x + p.z * 3 + p.t * 7)].join();

function play(p: Plan, hz = 60): Take {
  dice = new Rng(900 + p.seed); const t0 = p.team ?? 0, S = new Sim({ half: 600, difficulty: 0.76, seed: p.seed, human: true, seats: p.seats }, [0.8, 0.8]), none = newInput(), I = newInput(), grip = new Grip(), A: any = new Actors(S, TEAM, TEAM); if (p.flip) S.dir = [-1, 1];
  const d = S.dir[t0], gx = S.goalX(t0), b = S.ball; S.phase = 'play'; S.phaseT = 5; S.time = 100; S.events.length = 0; S.dead('freekick', t0, gx - d * Math.sqrt(p.m * p.m - p.side * p.side), p.side * d, 'foul'); for (let i = 0; i < 200 && S.phase !== 'setpiece'; i++) S.step(DT, p.seats ? S.people.all.map(() => none) : none);
  const s = S.set!, taker = s.taker, foe = S.gk(1 - t0).id, w = s.wall, ux = (gx - s.x) / p.m, uz = -s.z / p.m, posts = [-F.GW, F.GW].flatMap((z) => [new V(gx, 0, z), new V(gx, F.GH, z)]), u = new V(ux, 0, uz); S.events.length = 0; A.sync(true);
  const eyes = VIEWS.map(([, aspect, zoom], view) => {
    const cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 300), D: any = new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, A); D.zoom = zoom; D.setDir = d; D.cut('behind');
    const seen: Seen = { view, man: [[], []], ball: [[], []], hid: [[], []], cut: [0, 0], late: 0, dead: 0, kept: [0, 0], leap: [0, 0], lost: 0, step: 0, turn: [], back: 0, open: 0, close: [99, 99], taker: 99, hand: [-1, -1], wide: 0, head: 0, before: 0, apart: 0 };
    return { cam, D, old: new Old(new THREE.PerspectiveCamera(40, aspect, 0.1, 300), d), seen, left: [HOLD, HOLD], pos: new V(), was: new V(), dir: new V(), to: new V(), tan: 0 };
  });
  const r: Take = { p, shot: false, how: '', next: '', met: -1, gone: -1, seen: eyes.map((e) => e.seen), way: [], touched: 0, ready: false }, spot = new V(); let now = 0, acc = 0, tick = 0, struck = -1, late = -1, /** seconds since the ball has come off the wall for good */ loose = 0, goal = false, sent = false;
  const step = () => {
    tick++; now += DT; const go = struck < 0; I.mx = go && tick > 24 ? p.way ?? 0 : 0; I.mz = 0; if (p.key) press(I, p.key, go && tick > 36 && tick <= 36 + Math.max(1, Math.round((p.hold ?? 0.5) * 60)));
    grip.turn(I, eyes[0].D.relative, eyes[0].D.heading()); S.step(DT, p.seats ? S.people.all.map((c) => (c.team === t0 && (!S.set?.ready || c.man === S.set.taker) ? I : none)) : I);
    for (const e of S.events) {
      if (e.e === 'kick' && go && e.p === taker) { struck = now; r.shot = !!b.shot; if (p.wall !== undefined && w) { b.curl = b.lift = b.wob = 0; (S as any).launch(w.x - uz * p.wall, 1.1, w.z + ux * p.wall, 0.36); } }
      else if (!go && !r.how) { r.how = e.e === 'save' ? (e.caught ? 'tuttu' : 'çeldi') : e.e === 'block' ? 'baraj' : e.e === 'post' ? 'direk' : e.e === 'miss' ? 'aut' : e.e === 'goal' ? 'gol' : ''; if (r.how) r.met = now - struck; }
      if (e.e === 'goal') goal = true;
    } S.events.length = 0;
    if (p.out && !sent && !go && now - struck > 0.3) { sent = true; const q = S.ps.find((q) => q.team !== t0 && q.idx)!; Object.assign(b, { shot: null, target: null, last: q, lastTeam: q.team, curl: 0, lift: 0, wob: 0, vx: 0, vy: 6, vz: 28 * (Math.sign(s.z) || 1) }); }
  };
  for (let n = 0; n < hz * 9; n++) {
    acc += 1 / hz; while (acc > DT - 1e-9) { acc -= DT; A.prev(); step(); } A.update(1 / hz, clamp01(acc * 60), CAM, n / hz, 900); const t = struck < 0 ? -1 : now + acc - struck, ball: V = A.ball, live = S.phase === 'play', dead = S.phase === 'dead', side = dead && S.set?.kind === 'throwin', was = state(S);
    if (goal || (struck >= 0 && !live && !dead) || t > 3.4) { r.ready = eyes.every((e) => e.D.mode === 'play'); break; } const fresh = dead && r.gone < 0; if (fresh) { r.gone = t; r.next = S.set!.kind; spot.copy(ball); }
    if (late < 0 && struck >= 0 && ((ball.x - s.x) * ux + (ball.z - s.z) * uz > LATE * p.m || r.how)) late = t; loose = live && r.how === 'baraj' && !b.shot && hypot(gx - b.x, b.z) > p.m / 2 ? loose + 1 / hz : 0;
    const men = A.a.filter((a: any, i: number) => i !== foe && a.view.root.visible), K = KEEPER.map((n) => joint(A, A.a[foe], n)), hips = K[2], flesh = new Map<any, Limbs>(), at0 = A.a[taker.id].view.root.position;
    /** the share of the keeper that somebody hides from e */ const hides = (e: V) => { const dx = hips.x - e.x, dz = hips.z - e.z, l = hypot(dx, dz), by = men.filter((a: any) => { const q = a.view.root.position, x = q.x - e.x, z = q.z - e.z, f = (x * dx + z * dz) / l; return f > 0 && f < l + 1 && Math.abs(x * dz - z * dx) / l < 3; }).map((a: any) => { if (!flesh.has(a)) flesh.set(a, limbs(A, a)); return flesh.get(a)!; }); return K.filter((k) => by.some((L: Limbs) => L.some(([p, q, r]) => gap(e, k, p, q) < r))).length / K.length; };
    let shut: [number, number] | null = null;
    for (const e of eyes) {
      const { cam, D, old, seen } = e, behind = D.mode === 'behind', both = behind && seen.hand[1] < 0;
      // the line of app.ts that hands over to the match camera, for both of them; the old one knew nothing of a throw-in
      if (behind && (!S.set || side)) { e.left[0] -= 1 / hz; if ((e.left[0] <= 0 || b.owner || D.tight) && (live || side)) { D.to('play', 0.95); if (live) seen.hand[0] = t; } } if (seen.hand[1] < 0 && !S.set) { e.left[1] -= 1 / hz; if ((e.left[1] <= 0 || b.owner || old.P.distanceTo(ball) < 5) && live) seen.hand[1] = t; }
      D.update(1 / hz, S, n / hz); e.was.copy(old.cam.position); if (seen.hand[1] < 0) old.update(1 / hz, S, ball); const on = D.mode === 'behind' && seen.hand[1] < 0, pair = [cam, old.cam], off = (c: THREE.Camera, q: V) => { const m = q.clone().project(c); return m.z > 1 ? 9 : Math.max(Math.abs(m.x), Math.abs(m.y)); };
      if (on) { const f = Math.max(D.P.distanceTo(old.P), D.L.distanceTo(old.L), Math.abs(D.fov - 37)); if (struck < 0) seen.before = Math.max(seen.before, f); if (!dead) seen.apart = Math.max(seen.apart, f); }
      if (!Number.isFinite(cam.position.x + cam.fov + cam.quaternion.x)) throw Error('kamera sayı değil: ' + JSON.stringify(p));
      if (struck >= 0) { // how it moves
        const gone = cam.position.distanceTo(e.pos); cam.getWorldDirection(e.dir); if (D.mode === 'behind') { seen.step = Math.max(seen.step, gone); seen.turn.push((Math.acos(clamp(e.dir.dot(e.to), -1, 1)) / DEG) * hz); } if (fresh && both && on) seen.leap = [gone, old.cam.position.distanceTo(e.was)];
        if (live && off(cam, ball) > 0.97) seen.lost++; const tan = Math.tan((cam.fov * DEG) / 2); if (on && live && b.shot && !r.how) { seen.back = Math.max(seen.back, e.pos.clone().sub(cam.position).dot(u), e.pos.y - cam.position.y); seen.open += Math.max(0, tan / e.tan - 1); } if (on && loose > 0.9 && !seen.wide) seen.wide = tan / Math.tan((37 * widen(cam.aspect) * DEG) / 2);
        if (on) { if (!e.seen.view) for (const i of [0, 1]) for (const a of men) seen.close[i] = Math.min(seen.close[i], joint(A, a, 'head').distanceTo(pair[i].position)); if (t < 1.2) seen.taker = Math.min(seen.taker, hypot(at0.x - cam.position.x, at0.z - cam.position.z)); if (live) seen.head = Math.max(seen.head, Math.abs(Math.atan2(Math.sin(D.heading() - old.heading), Math.cos(D.heading() - old.heading))) / DEG); }
      }
      e.pos.copy(cam.position); cam.getWorldDirection(e.to); e.tan = Math.tan((cam.fov * DEG) / 2); if (!e.seen.view && struck >= 0) { const q = D.P.clone().add(e.to); r.way.push([t, cam.position.x, cam.position.y, cam.position.z, q.x - D.P.x, q.y - D.P.y, q.z - D.P.z]); }
      if (!on || late < 0 || r.how === 'baraj' /* then the keeper is not what it is about */) continue;
      if (live && t < late + LATE) { shut ??= [hides(cam.position), hides(old.cam.position)]; seen.late++; for (const i of [0, 1]) { const c = pair[i], e5 = c.projectionMatrix.elements[5]; seen.man[i].push((1.82 * e5) / (2 * hips.distanceTo(c.position))); seen.ball[i].push((F.BALL * 1080 * e5) / ball.distanceTo(c.position)); seen.hid[i].push(shut[i]); if (off(c, hips) > 1 || off(c, ball) > 1 || (!r.how && posts.some((q) => off(c, q) > 1))) seen.cut[i]++; } }
      if (dead) { seen.dead++; for (const i of [0, 1]) if (off(pair[i], hips) < 1 && off(pair[i], spot) < 1) seen.kept[i]++; }
    }
    if (state(S) !== was) r.touched++;
  }
  return r;
}

// ------------------------------------------------------------------ the kicks: the reported one first, then from everywhere, by a person, by two of them and by the computer
const FROM = [17.5, 21, 25, 28, 30.5], SIDES = [-13, -6, 0, 6, 13], HOLDS = [0.35, 0.5, 0.58], kicks: Take[] = [], told = Math.hypot(23, 13), /** as far to the side as the ball is still in front of the area */ beside = (m: number, side: number) => { const most = Math.sqrt(m * m - 16.3 ** 2); return clamp(side, -most, most); };
for (const flip of [false, true]) for (const side of [13, -13]) for (const hold of [0.5, 0.58]) kicks.push(play({ m: told, side, key: 'shoot', hold, way: hold > 0.5 === side > 0 ? -1 : 1, seed: 40 + side + (flip ? 1 : 0), flip }));
for (let k = 0; k < N; k++) for (const m of FROM) for (const side of SIDES) for (const hold of HOLDS) { const n = kicks.length, cpu = n % 5 === 4; kicks.push(play({ m, side: beside(m, side), key: cpu ? undefined : 'shoot', hold, way: cpu ? 0 : ((n >> 1) % 3) - 1, seed: 100 + n * 7, flip: n % 2 > 0, team: n % 5 > 2 ? 1 : 0, seats: cpu ? undefined : n % 5 === 3 ? [0, 1] : n % 5 === 2 ? [0, 0] : undefined })); }
const shots = kicks.filter((r) => r.shot), of = (v: number, L = shots) => L.map((r) => r.seen[v]), all = (L: Seen[], f: (s: Seen) => number[]) => L.flatMap(f), count = (L: Take[], f: (r: Take) => boolean) => L.filter(f).length, name = (r: Take) => `${r.p.m.toFixed(1)} m, ${r.p.side.toFixed(1)} yana, tohum ${r.p.seed}, ${r.how || 'dokunulmadı'}`, worst = (L: Take[], f: (r: Take) => number) => { const r = [...L].sort((a, b) => f(b) - f(a))[0]; return r ? name(r) : '-'; };

head('1. ÖRNEK'); const HOWS = ['gol', 'tuttu', 'çeldi', 'direk', 'baraj', 'aut'], outs = shots.filter((r) => r.next === 'corner' || r.next === 'goalkick');
check('yeterince gerçek direkt frikik, her sonuçtan', shots.length > kicks.length * 0.8 /* the computer also plays some of them short */ && count(shots, (r) => /tuttu|çeldi/.test(r.how)) >= 20 && outs.length >= 10, `${shots.length} şut: ${HOWS.map((h) => `${h} ${count(shots, (r) => r.how === h)}`).join(', ')}; auta ya da kornere ${outs.length}`);
check('iki yön, iki takım, iki taraf', [(r: Take) => !!r.p.flip, (r: Take) => !!r.p.team, (r: Take) => r.p.side > 0].every((f) => Math.min(count(shots, f), count(shots, (r) => !f(r))) > shots.length * 0.2));

head('2. OKUNUYOR MU  top yolun yüzde 60\'ını aşınca başlayan 0,6 sn, önce → şimdi');
VIEWS.forEach(([v], i) => {
  const L = of(i), far = of(i, shots.filter((r) => r.p.m >= 25)), man = [1, 0].map((k) => at(all(L, (s) => s.man[k]), 0.5)), long = [1, 0].map((k) => at(all(far, (s) => s.man[k]), 0.5)), ball = [1, 0].map((k) => at(all(L, (s) => s.ball[k]), 0.5)), cut = [1, 0].map((k) => L.reduce((a, s) => a + s.cut[k], 0) / L.reduce((a, s) => a + s.late, 0)), tall = i === 3;
  check(`${v.padEnd(5)} kaleci ve top büyür`, man[1] > man[0] * (tall ? 1.1 : 1.3) && ball[1] > ball[0] * (tall ? 1.1 : 1.3) && long[1] > long[0] * (tall ? 1.2 : 1.45), `kaleci boyun ${pc(man[0])} → ${pc(man[1])}, 25 m ve ötesinde ${pc(long[0])} → ${pc(long[1])}; top 1080 satırda ${ball[0].toFixed(0)} → ${ball[1].toFixed(0)}`);
  check(`${v.padEnd(5)} kaleci, top ve iki direk resimde`, cut[1] <= (tall ? Math.max(0.05, cut[0]) : 0.02), `eksik kare ${pc(cut[0])} → ${pc(cut[1])}${cut[1] ? ', en kötü ' + worst(shots, (r) => r.seen[i].cut[0]) : ''}`);
});
{ const L = of(0), hid = [1, 0].map((k) => mean(all(L, (s) => s.hid[k]))), half = [1, 0].map((k) => { const a = all(L, (s) => s.hid[k]); return a.filter((x) => x > 0.4).length / (a.length || 1); }); check('kaleciyi baraj ve sırtlar kapatmaz', hid[1] < hid[0] * 0.6 && hid[1] < 0.12, `kalecinin kapalı payı ${pc(hid[0])} → ${pc(hid[1])}, yarıya yakını kapalı kare ${pc(half[0])} → ${pc(half[1])}`); }
{ const r = kicks[1], s = r.seen[0]; console.log(`    bildirilen vuruş (${name(r)}): kaleci boyun ${pc(at(s.man[1], 0.5))} → ${pc(at(s.man[0], 0.5))}, kapalı ${pc(mean(s.hid[1]))} → ${pc(mean(s.hid[0]))}`); }

head('3. TOP ÇIKINCA  sonraki sahneye kadar, sinema kapalıyken de');
{ const L = outs.filter((r) => r.how !== 'baraj' && r.seen[0].dead); check('köşe direğinin arkasına atlamaz', L.length >= 8 && L.every((r) => r.seen.every((s) => s.leap[0] < 0.17)) && L.some((r) => r.seen[0].leap[1] > 5), `${L.length} çıkış, ilk karede en çok ${(100 * top(L.flatMap((r) => r.seen.map((s) => s.leap[0])))).toFixed(0)} cm; önce ortanca ${at(L.map((r) => r.seen[0].leap[1]), 0.5).toFixed(0)} m`);
  VIEWS.forEach(([v], i) => { const S = of(i, L), kept = S.reduce((a, s) => a + s.kept[0], 0) / S.reduce((a, s) => a + s.dead, 0); check(`${v.padEnd(5)} kaleci ve topun çıktığı yer görünür kalır`, kept > (i === 3 ? 0.7 : 0.92), `karelerin ${pc(kept)}; en kötü ${worst(L, (r) => 1 - r.seen[i].kept[0] / (r.seen[i].dead || 1))}`); }); }

head('4. TEK AKIŞ');
{ const S = WIDE.flatMap((v) => of(v)), every = VIEWS.flatMap((_, v) => of(v)), calm = VIEWS.flatMap((_, v) => of(v, shots.filter((r) => r.how !== 'baraj'))), turn = all(calm, (s) => s.turn), step = top(every.map((s) => s.step));
  check('hiçbir karede atlamaz', step > 0 && step < 0.17, `bir karede en çok ${(100 * step).toFixed(0)} cm`); check('top kaleciye varana dek geri çekilmez, açı yeniden açılmaz', top(S.map((s) => s.back)) < 0.01 && top(S.map((s) => s.open)) < 0.03, `geri ${(100 * top(S.map((s) => s.back))).toFixed(1)} cm, açılma ${pc(top(S.map((s) => s.open)))}`);
  check('gözün izleyebileceği hızda döner', at(turn, 0.99) < 45 && at(turn, 1) < 90, `yüzde 99'u ${at(turn, 0.99).toFixed(0)}, en çok ${at(turn, 1).toFixed(0)} derece/sn`); check('vuranın üstünden geçmez, kimsenin dibine girmez', every.every((s) => s.taker > 2.5) && of(0).every((s) => s.close[0] > Math.min(1.6, s.close[1]) - 0.01), `vurana en yakın ${Math.min(...every.map((s) => s.taker)).toFixed(1)} m, bir başa ${Math.min(...of(0).map((s) => s.close[0])).toFixed(1)} m`);
  check('top oyundayken hiç resimden çıkmaz, maç kamerasına giderken de', every.every((s) => !s.lost), `${every.reduce((a, s) => a + s.lost, 0)} kare${every.some((s) => s.lost) ? ', en kötü ' + worst(shots, (r) => top(r.seen.map((s) => s.lost))) : ''}`); }

head('5. BARAJDAN DÖNEN, KENARDAN ÇIKAN, KONTROL');
{ const L: Take[] = []; for (const m of FROM) for (const side of [-11, 4, 11]) for (const wall of [-0.3, 0.3]) { const n = L.length; L.push(play({ m, side: beside(m, side), key: 'shoot', hold: 0.5, way: 0, seed: 2000 + n * 3, flip: n % 2 > 0, team: n % 4 > 1 ? 1 : 0, seats: n % 4 > 1 ? [0, 1] : undefined, wall })); } const hit = L.filter((r) => r.how === 'baraj'), S = VIEWS.flatMap((_, v) => of(v, hit)), wide = S.map((s) => s.wide).filter((x) => x);
  check('barajdan önüne düşen top hep resimde', hit.length >= 15 && S.every((s) => !s.lost), `${hit.length} top, resim dışında ${S.reduce((a, s) => a + s.lost, 0)} kare`); check('0,9 sn sonra resim yine geniş', wide.every((x) => x > 0.93), wide.length ? `eskisinin en az ${pc(Math.min(...wide))}` : 'o zamana dek hep maç kamerası');
  const diff = [...shots, ...L].flatMap((r) => r.seen.filter((s) => s.hand[0] >= 0 && s.hand[1] >= 0).map((s) => Math.abs(s.hand[0] - s.hand[1]))), one = [...shots, ...L].flatMap((r) => r.seen).filter((s) => s.hand[0] >= 0 !== s.hand[1] >= 0).length; check('maç kamerası eskisiyle aynı anda gelir', diff.length > 50 && at(diff, 0.98) < 0.1 && top(diff) < 0.5 /* a ball that rolls back at the lens and stops just short of it */ && one <= diff.length * 0.02, `${diff.length} geçiş, farkın yüzde 98'i ${at(diff, 0.98).toFixed(2)}, en çoğu ${top(diff).toFixed(2)} sn, yalnız birinde olan ${one}`);
  const turned = [...shots, ...L].flatMap((r) => r.seen.map((s) => s.head)); check('basılı ok aynı yere götürür', at(turned, 0.95) < 8 && at(turned, 1) < 20, `iki kameranın yönü arasında yüzde 95'i ${at(turned, 0.95).toFixed(1)}, en çok ${at(turned, 1).toFixed(1)} derece`); }
{ const L = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => play({ m: [24, 28][n % 2], side: n & 2 ? 16 : -16, key: 'shoot', hold: 0.5, way: 0, seed: 3000 + n * 11, flip: n > 3, out: true })), T = L.filter((r) => r.next === 'throwin' && r.gone > 0); check('taçta maç kamerası atıştan önce gelir, sıçramadan', T.length >= 3 && T.every((r) => r.ready && r.seen.every((s) => s.leap[0] < 0.17)), `${T.length} taç, hazır ${count(T, (r) => r.ready)}`);
  const app = readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8'); check('app.ts bu kuralla geçer', /S\.phase === 'dead' && S\.set\?\.kind === 'throwin'/.test(app) && /\(S\.phase === 'play' \|\| side\)\) D\.to\('play', D\.mode === 'corner' \? 1\.1 : 0\.95\)/.test(app) && /D\.cut\('behind'\); this\.behindHold = S\.so \? 9 : 1\.5/.test(app)); }

head('6. BAŞKA HER ŞEY ESKİSİ GİBİ');
check('vuruştan önceki resim aynı', kicks.every((r) => r.seen.every((s) => s.before < 1e-9)), `fark en çok ${top(kicks.flatMap((r) => r.seen.map((s) => s.before))).toExponential(1)}`);
{ const L: Take[] = []; for (const key of ['pass', 'lob'] as const) for (const m of [20, 25, 30]) for (const side of [-15, 0, 15]) { const n = L.length; L.push(play({ m, side: beside(m, side), key, hold: key === 'pass' ? 0.1 : [0.15, 0.45][n % 2], way: (n % 3) - 1, seed: 4000 + n * 5, flip: n % 2 > 0 })); } const P = L.filter((r) => !r.shot); check('pas ve ortada vuruştan sonraki resim de aynı', P.length >= 14 && P.every((r) => r.seen.every((s) => s.apart < 1e-9)), `${P.length} vuruş, fark en çok ${top(P.flatMap((r) => r.seen.map((s) => s.apart))).toExponential(1)}`);
  check('yalnız bakar: top, oyuncular ve zar aynı kalır', [...kicks, ...L].every((r) => !r.touched)); }
{ // at the mark there is no wall to look over: whether it is called a shot or not, the picture is the same
  const run = (shot: boolean) => { const S: any = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8]), ball = new V(F.HX - F.SPOT, F.BALL, 0), cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 300), D = new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, { ball, a: [] } as any), out: number[] = []; S.phase = 'setpiece'; S.pk = { end: 1, lens: 1, t: -1 }; S.set = { kind: 'penalty', team: 0, x: ball.x, z: 0, taker: S.ps[9], ready: true, why: '', indirect: false, t: 0 }; D.cut('behind'); for (let i = 0; i < 90; i++) { if (i === 20) { S.phase = 'play'; S.set = null; } if (i >= 20) { S.pk.t = (i - 20) * DT; ball.x = Math.min(F.HX, ball.x + 0.4); ball.z += 0.1; S.ball.shot = shot ? { by: S.ps[9], t: 0, on: true, fine: false, dist: 11, pen: true } : null; S.ball.vx = 24; } D.update(DT, S, i * DT); out.push(...cam.matrixWorld.elements, cam.fov); } return out.join(); }; check('penaltının resmi şutu bilmez', run(true) === run(false)); }

head('7. KARE HIZI');
{ const at2 = (w: number[][], t: number) => { const i = w.findIndex((q) => q[0] >= t); if (i < 1) return null; const a = w[i - 1], b = w[i], k = (t - a[0]) / (b[0] - a[0] || 1); return a.map((x, j) => x + (b[j] - x) * k); }, far: number[] = [], turn: number[] = []; for (const r of [kicks[0], kicks[1], kicks[2], kicks[6]]) { const [a, b, c] = [30, 60, 144].map((hz) => play(r.p, hz).way); for (const o of [a, c]) for (let t = 0.1; t < 1; t += 0.05) { const p = at2(o, t), q = at2(b, t); if (p && q) { far.push(hypot(p[1] - q[1], p[2] - q[2], p[3] - q[3])); turn.push(hypot(p[4] - q[4], p[5] - q[5], p[6] - q[6]) / DEG); } } }
  check('30, 60 ve 144 kare/sn aynı yolu izler', far.length > 50 && at(far, 1) < 0.35 && at(turn, 1) < 1.5, `en çok ${(100 * at(far, 1)).toFixed(0)} cm ve ${at(turn, 1).toFixed(1)} derece`); }
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
