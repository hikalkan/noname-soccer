// node --experimental-transform-types tools/savecut.ts [matches] - the save that is shown once more on its way to a corner (src/game/savecut.ts), on the real skeletons and without a browser
// 1. whole matches: which saves get it, and that nothing else does   2. what is on the screen: gloves, body and ball in windows of every shape, from those matches and from shots into a crowded area   3. how long the match waits for it at 30, 60 and 144 pictures a second, and what becomes of the keys
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Controls } from '../src/core/input.ts';
import { Rng, smooth } from '../src/core/math.ts';
import type { Clock } from '../src/game/actors.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { Tape } from '../src/game/highlight.ts';
import { AGAIN, BAR, CUT, Encore, film, GAP, MOST, Stops, worth, type Stop } from '../src/game/savecut.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Ev, type Input, type Pl, type SetKind } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const G = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, MATCHES = +(process.argv[2] ?? 6), T0 = Date.now(), hyp = Math.hypot; let R = new Rng(7), bad = 0; Math.random = () => R.next();
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
// the real Actors with real bones, as in tools/contacts.ts; only skin and canvas are left out
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors, blow, pass } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera(), BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(64)} ${note}`); }, at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * u)] ?? 0, top = (a: number[]) => Math.max(-99, ...a), low = (a: number[]) => Math.min(99, ...a), sec = () => `${((Date.now() - T0) / 1000).toFixed(0)} sn`;

// ---------------------------------------------------------------- the match as app.ts runs it, as far as the cut has to do with it
/** One ball that was out: what for, what was shown, and what the save before it was worth. Seconds until the restart, how long of that the tape ran, how dark the picture was when everybody got his place, how often it blinked, and seconds from there until the ball was played */
interface Out { kind: SetKind; again: Stop | null; face: boolean; save: Saved | null; wait: number; tape: number; dark: number; blinks: number; free: number }
interface Saved { caught: boolean; pen: boolean; kind: string; out: string; far: number; y: number; worth: number }
class App implements Clock {
  acc = 0; ts = 1; tsWant = 1; stop = 0; slow = 0; due = 0; time = 0; /** steps so far */ n = 0; tape = new Tape(); stops = new Stops(); cuts: { d: number; t: number; tick?: (t: number) => void }[] = []; still = -1; faded: object | null = null; fadeT = 0; A: any = null; outs: Out[] = []; live: Out | null = null; saves: Saved[] = []; idle = newInput();
  private moment: { gk: Pl; t: number } | null = null; private reactT = -99; private save: Saved | null = null; private v = { x: 0, y: 0, z: 0 };
  /** I = who plays, eyes = the first step from which bodies are needed, on = replay and cinematics are both switched on, film = told when the tape comes on */
  constructor(public S: Sim, private o: { hz?: number; I?: () => Input; used?: () => void; eyes?: number; on?: boolean; film?: (a: App, q: Stop) => void } = {}) {}
  get dark() { return this.fadeT > 0 ? smooth(0, 0.28, Math.min(this.fadeT, 0.62 - this.fadeT)) : 0; }
  private blink() { this.fadeT = 0.62; if (this.live) this.live.blinks++; }
  /** ENTER, a click or a button, as in Game.key() */ press() { if (this.cuts.length && this.cuts[0].t > 0.9) this.cuts[0].t = 1e3; }
  /** one picture, in the order of Game.advance() */
  frame() {
    const { S, live } = this, dt = 1 / (this.o.hz ?? 60); this.time += dt; if (live && S.phase === 'dead') live.wait += dt; else if (live) live.free += dt;
    if (this.cuts.length) { if (S.phase !== 'dead') { this.cuts.length = 0; this.still = -1; } else { const c = this.cuts[0]; c.t += dt; c.tick?.(c.t); if (c.t >= c.d) { this.cuts.shift(); this.still = -1; if (!this.cuts.length) S.phaseT = 1.05 + (this.faded === S.set ? 0.62 - this.fadeT : 0); } } }
    if (S.phase === 'dead' && S.set && S.set.kind !== 'throwin' && !this.cuts.length && S.phaseT >= 1.05 && this.faded !== S.set) { this.faded = S.set; this.blink(); }
    let sdt = pass(this, dt); if (this.still >= 0) { if (live) live.tape += dt; this.A?.play(this.still, CAM, 900); }
    else {
      this.acc += Math.min(sdt, 0.1); let n = 0; const I = this.o.I?.() ?? this.idle; while (this.acc >= DT && n < 7) { this.acc -= DT; n++; const was = this.stop; this.step(I); sdt -= blow(this, was); }
      this.A?.update(sdt, this.acc * 60, CAM, this.time, 900); for (let i = 0; i < n; i++) if (this.A) { this.A.record(); this.tape.push(this.A.ball, this.A.a); } else this.tape.push(S.ball, S.ps);
    } this.fadeT = Math.max(0, this.fadeT - dt);
  }
  private step(I: Input) {
    const { S, v } = this, b = S.ball; if (!this.A && this.n >= (this.o.eyes ?? Infinity)) { this.A = new Actors(S, TEAM, TEAM); this.A.sync(true); } this.n++; this.A?.prev(); if (this.cuts.length && S.phase === 'dead') S.phaseT = 0; S.step(DT, S.phase === 'play' || S.phase === 'setpiece' || S.phase === 'kickoff' ? I : this.idle); this.o.used?.(); this.stops.step(S, this.tape.total);
    for (const e of S.events) switch (e.e) {
      case 'save': { const s = e.gk.save!; this.saves.push((this.save = { caught: e.caught, pen: !!S.pk, kind: s.kind, out: s.out, far: hyp(s.x - s.x0, s.z - s.z0), y: s.y, worth: worth(s, v, S) })); if (e.by) { if (!e.caught && (e.hot || S.shotFrom < 17)) this.moment = { gk: e.gk, t: this.time }; this.stop = e.hot ? 0.12 : 0.05; } break; }
      case 'kick': if (this.live?.dark) { this.outs.push(this.live); this.live = null; } this.save = null; break;
      case 'set': {
        const M = this.moment, calm = this.time - this.reactT > 20 && !this.cuts.length, q = calm && (this.o.on ?? true) ? this.stops.take() : null; this.moment = null; let face: ((gone: number) => void) | null = null; const o: Out = (this.live = { kind: e.kind, again: q, face: false, save: this.save, wait: 0, tape: 0, dark: 0, blinks: 0, free: 0 }); this.save = null;
        if (M && (e.kind === 'corner' || e.kind === 'goalkick') && this.time - M.t < 3.4 && calm) { this.reactT = this.time; const d = M.gk.team ? (S.rng.chance(0.7), 1.8) : 1.7; face = (gone) => { o.face = true; this.cuts.push({ t: 0, d: d - gone }); }; }
        if (q) this.again(q, () => face?.(CUT.WAIT)); else face?.(0); break;
      }
      case 'phase': if (e.p === 'setpiece' && S.set?.kind === 'throwin') this.A?.ease(); else if (e.p === 'kickoff' || e.p === 'setpiece') this.cut(); if (e.p === 'setpiece' && this.live) this.live.dark = this.dark || 1e-9; break;
    }
    S.events.length = 0; Object.assign(v, { x: b.vx, y: b.vy, z: b.vz }); if (S.phase === 'goal' && S.phaseT > 0.6) { S.afterGoal(S.lastGoal === 0 ? 1 : 0); this.cut(); } if (S.phase === 'half') { S.nextHalf(); this.live = null; this.cut(); }
  }
  private cut() { this.tape.cut(); this.A?.sync(true); }
  private again(q: Stop, instead: () => void) {
    const h = new Encore(this.tape, q), cut: App['cuts'][number] = { t: 0, d: CUT.WAIT + CUT.LOOK, tick: (t) => {
      switch (h.step(t, 16 / 9)) { case 'film': this.o.film?.(this, q); break; case 'none': cut.d = 0; instead(); break; case 'dark': if (this.cuts.length < 2) { this.faded = this.S.set; this.blink(); } break; } if (h.take) this.still = h.back;
    } }; this.cuts.push(cut);
  }
}

// ---------------------------------------------------------------- 1. whole matches; the bot has its own dice, so a match never depends on who looks on
const match = (m: number, eyes = Infinity, film?: (a: App, q: Stop) => void) => {
  R = new Rng(12345 + m); const luck = new Rng(777 + m), human = m % 3 < 2, S = new Sim({ half: 110, difficulty: 0.76, seed: 100 + m * 37, human, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), I = newInput(), game: any = (G.__game = { S, ctl: {} }); (0, eval)(BOT); S.setPhase('kickoff');
  return new App(S, { eyes, film, I: () => { if (human) { const own = R; R = luck; game.ctl.bot(I); R = own; } return I; }, used: () => { for (const b of BTNS) I[b].pressed = I[b].released = false; } });
};
const outs: (Out & { m: number })[] = [], per: number[] = [], saves: Saved[] = []; for (let m = 0; m < MATCHES; m++) { const a = match(m); for (let i = 0; i < 60 * 420 && a.S.phase !== 'full' && !a.S.so; i++) a.frame(); if (a.live) a.outs.push(a.live); outs.push(...a.outs.map((o) => ({ ...o, m }))); saves.push(...a.saves); per.push(a.outs.filter((o) => o.again).length); }
const shown = outs.filter((o) => o.again), behind = outs.filter((o) => o.kind === 'corner' && o.save && !o.save.caught), plain = behind.filter((o) => !o.again), name = (s: Saved) => `${s.kind}/${s.out} ${s.far.toFixed(1)} m uzanış, ${s.y.toFixed(1)} m yüksek, değeri ${s.worth.toFixed(2)}`;
console.log(`1. Seçicilik  ${MATCHES} maç, ${saves.length} kurtarış (${saves.filter((s) => s.caught).length} tutulan), ${behind.length} tanesi doğrudan kornere; ${sec()}`); for (const o of shown) console.log(`       maç ${o.m}: ${name(o.save!)}`);
ok('bir maçta en çok iki, ortalama birden az', top(per) <= 2 && shown.length <= MATCHES, `${shown.length} tekrar, ${MATCHES} maçta; en çok ${top(per)}`); ok('yalnız kornere çelinen, tutulmayan, penaltı olmayan kurtarış', shown.every((o) => o.kind === 'corner' && o.save && !o.save.caught && !o.save.pen && /tip|parry/.test(o.save.out)), `${outs.length} duraklamadan ${shown.length}`);
ok('yalnız uçarak ya da üst direğe uzanarak yapılan', shown.every((o) => o.save!.far > 1.3 || o.save!.y > 2.2), plain.length ? `gösterilmeyenlerin en iyisi: ${name(plain.sort((a, b) => b.save!.worth - a.save!.worth)[0].save!)}` : '');

// the rules one by one, on a save that really happened; only what is said about it changes
const shot = (k: number, o: ConstructorParameters<typeof App>[1] = {}, human = false) => {
  R = new Rng(300 + k); const S = new Sim({ half: 600, difficulty: 0.76, seed: 700 + k, human, style: STYLES[2] }, [0.8, 0.8]), d = S.dir[1], gx = -d * F.HX, g = S.gk(1), by = S.ps[9], b = S.ball, r = (a: number, b: number) => a + (b - a) * R.next(), dist = r(16, 24), z = r(-10, 10), I = newInput(); S.setPhase('kickoff'); for (let i = 0; i < 180; i++) S.step(DT, I); S.events.length = 0; S.setPhase('play'); S.set = null; S.sinceKick = 0.05; for (const p of S.ps) S.resetTo(p);
  // four defenders and three rivals in and before the area, the others behind them, a hard shot at one of the corners
  for (const p of S.ps) if (p.idx) { const back = p.team && p.idx < 5; p.x = gx + d * (back ? r(6, 13) : p.idx > 7 ? r(8, 20) : r(18, 34)); p.z = back ? (p.idx - 2.5) * 4.5 + r(-1.5, 1.5) : r(-16, 16); p.face = (Math.PI / 2) * (p.team ? d : -d); } g.x = gx + d * r(1.4, 3.4); g.z = z * 0.12; g.face = (Math.PI / 2) * d; g.react = 0.1; by.x = gx + d * dist; by.z = z; by.cool = 2;
  Object.assign(b, { x: by.x - d * 0.5, y: F.BALL, z, last: by, lastTeam: 0, owner: null }); (S as any).launch(gx, [0.4, 1.2, 1.9, 2.35][k % 4], r(1.6, 3.7) * (k % 8 < 4 ? 1 : -1), dist / r(22, 29)); b.shot = { by, t: 0, on: false, fine: false, dist, pen: false }; return new App(S, o);
}, scenes = (n: number, human: boolean) => { const L: number[] = []; for (let k = 0; k < 400 && L.length < n; k++) { const a = shot(k, {}, human); for (let i = 0; i < 150 && !a.live; i++) a.frame(); if (a.live?.again) L.push(k); } return L; }, crowd = scenes(36, false);
{
  const { S } = shot(crowd[0]), v = { x: 0, y: 0, z: 0 }; let e: Extract<Ev, { e: 'save' }> | undefined; for (let i = 0; i < 150 && !e; i++) { Object.assign(v, { x: S.ball.vx, y: S.ball.vy, z: S.ball.vz }); S.events.length = 0; S.step(DT, newInput()); e = S.events.find((x) => x.e === 'save'); } const gk = e!.gk, all = { save: {}, on: {}, between: null as string | null, kind: 'corner' as SetKind, last: gk as Pl, late: 20 };
  /** he makes that save at step n, and then the ball is out */
  const play = (T: Stops, n: number, c: Partial<typeof all> = {}) => { const q = { ...all, ...c }, on = { so: null, pk: null, score: [1, 1] as [number, number], minute: 50, ...q.on }, say = (frame: number, E: unknown[], vx = 0) => T.step({ ...on, ball: { ...S.ball, vx, vy: v.y, vz: v.z, last: q.last }, events: E } as never, frame); say(n - 1, [], v.x); say(n, [{ ...e!, ...q.save }]); if (q.between) say(n + 5, [{ e: q.between, p: S.ps[3] }]); say(n + q.late, [{ e: 'set', kind: q.kind, team: 0, why: '' }]); return !!T.take(); }, one = (c: Partial<typeof all> = {}) => play(new Stops(), 500, c);
  const never: [string, Partial<typeof all>][] = [['tutulan', { save: { caught: true } }], ['şut olmayan', { save: { by: null } }], ['penaltı', { on: { pk: {} } }], ['seri', { on: { so: {} } }], ['aut', { kind: 'goalkick' }], ['taç', { kind: 'throwin' }], ['faul', { kind: 'freekick' }], ['sonra vurulan', { between: 'kick' }], ['sonra değen', { between: 'touch' }], ['sonra bloklanan', { between: 'block' }], ['savunmacıdan çıkan', { last: S.ps[14] }], ['geç çıkan', { late: 120 }]], wrong = never.filter(([, c]) => one(c)).map(([n]) => n);
  ok('aynı kurtarış başka koşulda gösterilmez', one() && !wrong.length, wrong.length ? 'gösterilen: ' + wrong.join(', ') : never.map(([n]) => n).join(', ')); const T = new Stops(), w = worth(gk.save!, v, { score: [1, 1], minute: 50 }), row = [play(T, 500), play(T, 500 + GAP - 60), play(T, 500 + GAP + 60), play(T, 500 + GAP * 3)]; ok('ikincisi daha iyi ve 45 sn sonra, üçüncüsü yok', row[0] && !row[1] && row[2] === w >= AGAIN && !(row[2] && row[3]) && MOST === 2 && AGAIN > BAR, `değeri ${w.toFixed(2)}: ${row.map((x) => (x ? 'var' : 'yok')).join(', ')}`);
}

// ---------------------------------------------------------------- 2. what the lens shows, on the pictures Actors has recorded
const SHAPES: [string, number][] = [['21:9', 21 / 9], ['16:9', 16 / 9], ['4:3', 4 / 3], ['1:1', 1], ['9:16', 9 / 16]], BAND = 0.872 /* what the black bars leave of the height */, LIMBS: [string, string, number][] = [['hips', 'head', 0.17], ['armL', 'armR', 0.1], ...['L', 'R'].flatMap((s): [string, string, number][] => [['arm' + s, 'fore' + s, 0.05], ['fore' + s, 'hand' + s, 0.05], ['thigh' + s, 'shin' + s, 0.08], ['shin' + s, 'foot' + s, 0.06]])];
/** 1 = the edge of the picture: the worst of the whole man until the touch, of ball and gloves around it, of the ball that goes. hid = the share of the touch that somebody covers; gap = from glove to ball; man, ball = how long he and how large the ball is at the touch, rows of 1080; turn = degrees a second; close, deep = metres from the lens to anybody else and to the goal line;
 *  both = seconds in which ball and gloves are in the picture, off = seconds the ball is seen going away before it gets dark, and how many metres; ms = what the choice costs */
interface View { from: string; shape: string; leap: number; touch: number; way: number; hid: number; gap: number; man: number; ball: number; turn: number; close: number; deep: number; both: number; off: number; gone: number; secs: number; ms: number }
const views: View[] = []; let none = 0;
function measure(a: App, q: Stop, from: string) {
  const { A, S, tape } = a, g = A.a[q.gk.id], p = new V3(), dir = new V3(), was = new V3(), J = (b: any, n: string, x = 0, y = 0): THREE.Vector3 => A.joint(b, b.view.rig.idx[n], new V3(), x, y), touch = new V3().copy(tape.ball(q.hit) as THREE.Vector3);
  for (const [shape, aspect] of SHAPES) {
    const t0 = performance.now(), k = film(tape, q, aspect), ms = performance.now() - t0; if (!k) { none++; continue; } const o: View = { from, shape, leap: 0, touch: 0, way: 0, hid: 0, gap: 9, man: 0, ball: 0, turn: 0, close: 99, deep: 99, both: 0, off: 0, gone: 0, secs: k.secs, ms }; views.push(o); let n = 0;
    const cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 300), D = new Director({ cam, post: { setDof() {} }, focusShadows() {} } as never, A), e = cam.position, edge = (x: THREE.Vector3) => { p.copy(x).project(cam); return p.z > 1 ? 9 : Math.max(Math.abs(p.x), Math.abs(p.y) / BAND); }, worst = (L: THREE.Vector3[]) => Math.max(...L.map(edge)), rows = (m: number, d: number) => (m * 540) / (d * Math.tan((cam.fov * Math.PI) / 360)); D.take = k; D.cut('replay');
    for (let t = 0; t < CUT.LOOK; t += DT) {
      D.frame = k.frame(t); A.play((tape.total - 1 - k.from - D.frame) / 60, cam, 1080); D.update(DT, S, t); const f = k.from + D.frame - q.hit, B: THREE.Vector3 = A.ball, hands = [J(g, 'handL', 0.05, -0.06), J(g, 'handR', -0.05, -0.06)], feet = [J(g, 'footL', 0, -0.06), J(g, 'footR', 0, -0.06)];
      if (f < 3) o.leap = Math.max(o.leap, worst([...hands, ...feet, J(g, 'head', 0, 0.2), J(g, 'hips')])); if (Math.abs(f) < 5) o.touch = Math.max(o.touch, worst([B, ...hands])); if (f >= 0) { o.way = Math.max(o.way, edge(B)); if (t < CUT.LOOK - 0.2 && edge(B) < 1) { o.off += DT; o.gone = B.distanceTo(touch); } } if (worst([B, ...hands]) < 1) o.both += DT;
      cam.getWorldDirection(dir); if (t) o.turn = Math.max(o.turn, (dir.angleTo(was) * 180) / Math.PI / DT); was.copy(dir); o.deep = Math.min(o.deep, F.HX - q.s * e.x); const men = A.a.filter((b: any) => b !== g && b.view.root.visible), off = (b: any) => hyp(b.view.root.position.x - e.x, b.view.root.position.z - e.z); o.close = Math.min(o.close, ...men.map(off)); if (Math.abs(f) > 6) continue;
      o.gap = Math.min(o.gap, ...hands.map((h) => h.distanceTo(B) - F.BALL)); o.ball = rows(2 * F.BALL, e.distanceTo(B)); o.man = Math.max(o.man, rows(Math.max(hands[0].distanceTo(feet[0]), hands[1].distanceTo(feet[1])), e.distanceTo(J(g, 'hips'))));
      for (const x of [B, ...hands]) { n++; const far = e.distanceTo(x), ray = new THREE.Ray(e.clone(), x.clone().sub(e).normalize()), w = new V3(); if (men.some((b: any) => off(b) < far + 1 && LIMBS.some(([i, j, r]) => Math.sqrt(ray.distanceSqToSegment(J(b, i), J(b, j), w)) < r && e.distanceTo(w) < far - 0.15))) o.hid++; }
    } o.hid /= n;
  }
}
for (const o of shown) { const a = match(o.m, o.again!.hit - 200, (a, q) => { if (q.hit === o.again!.hit) measure(a, q, `maç ${o.m}`); }); while (a.tape.total < o.again!.hit + 150 && a.S.phase !== 'full') a.frame(); }
const real = views.length / SHAPES.length; for (const k of crowd) { const a = shot(k, { eyes: 0, film: (a, q) => measure(a, q, `sahne ${k}`) }); while (a.n < 300 && !a.live?.dark) a.frame(); }
{
  const L = views, col = (f: (v: View) => number) => L.map(f), far = (f: (v: View) => number, s = 1) => { const v = [...L].sort((a, b) => s * (f(b) - f(a)))[0]; return `${f(v).toFixed(2)} (${v.from}, ${v.shape})`; };
  console.log(`\n2. Kadraj  ${real} gerçek maç, ${crowd.length} kalabalık ceza sahası, ${SHAPES.map(([s]) => s).join(' ')}; 1 = siyah şeritlerin içindeki resmin kenarı; ${sec()}\n   ekran  uçuş %50 en çok   temas %50 en çok   çıkış %50 en çok   kaleci ve top, 1080 satırda`);
  for (const [s] of SHAPES) { const l = L.filter((v) => v.shape === s), c = (f: (v: View) => number) => [0.5, 1].map((u) => at(l.map(f), u).toFixed(2).padStart(6)).join(' '); console.log(`   ${s.padEnd(5)} ${c((v) => v.leap)}      ${c((v) => v.touch)}      ${c((v) => v.way)}      ${at(l.map((v) => v.man), 0.5).toFixed(0)} ve ${at(l.map((v) => v.ball), 0.5).toFixed(0)}`); }
  ok('her kurtarış için bir yer bulunur', !none && L.length >= 30 * SHAPES.length, `${L.length} çekim, ${none} tanesi yersiz`); ok('uçuş: eller, baş, kalça ve ayaklar temasa kadar resimde', top(col((v) => v.leap)) < 1, 'en çok ' + far((v) => v.leap)); ok('temas: top ve iki eldiven resimde', top(col((v) => v.touch)) < 1, 'en çok ' + far((v) => v.touch)); ok('çıkış: top sonuna kadar resimde', top(col((v) => v.way)) < 1, 'en çok ' + far((v) => v.way));
  ok('topun nereye gittiği kararmadan önce görülür', low(col((v) => v.off)) > 0.3 && low(col((v) => v.gone)) > 0.8, `en az ${low(col((v) => v.off)).toFixed(2)} sn ve ${low(col((v) => v.gone)).toFixed(1)} m, ortanca ${at(col((v) => v.gone), 0.5).toFixed(1)} m`); ok('top ve eldivenler birlikte resimde', low(col((v) => v.both)) > 0.6, `en az ${low(col((v) => v.both)).toFixed(2)} sn, ortanca ${at(col((v) => v.both), 0.5).toFixed(2)}`);
  ok('gösterilen gerçek temas: eldiven topta', top(col((v) => v.gap)) < 0.06, `en açık ${far((v) => v.gap)} m`); ok('temasın önünde kimse yok', at(col((v) => v.hid), 0.95) < 0.1 && top(col((v) => v.hid)) < 0.34, `en çok yüzde ${(100 * top(col((v) => v.hid))).toFixed(0)}`); ok('mercek sahada, kimsenin dibinde değil', low(col((v) => v.deep)) > 2.5 && low(col((v) => v.close)) > 1.6 /* nearer than that clearLens() takes him out of the picture */, `kale çizgisine ${low(col((v) => v.deep)).toFixed(1)} m, en yakın adama ${low(col((v) => v.close)).toFixed(1)} m`);
  ok('göz izleyebilir', top(col((v) => v.turn)) < 150 && at(col((v) => v.turn), 0.95) < 100, `derece/sn yüzde 95 ${at(col((v) => v.turn), 0.95).toFixed(0)}, en çok ${top(col((v) => v.turn)).toFixed(0)}`); ok('yer seçimi bir kareye sığar', at(col((v) => v.ms), 0.95) < 8, `ortanca ${at(col((v) => v.ms), 0.5).toFixed(1)} ms, yüzde 95 ${at(col((v) => v.ms), 0.95).toFixed(1)}`);
}
{ // a wall of men all around him: then nobody sees it from anywhere, and the face comes instead
  const a = shot(crowd[0]); let hit = 0; while (!hit && a.n < 300) { a.frame(); if (a.live?.again) hit = a.live.again.hit; } for (let i = 0; i < 18; i++) a.frame(); const q = { gk: a.S.gk(1), hit, s: Math.sign(a.S.gk(1).x), worth: 1 }, [x, z] = a.tape.man(hit, 11), wall = Object.create(a.tape, { man: { value: (f: number, i: number) => (i === 11 ? a.tape.man(f, i) : [x + Math.sin(i * 0.3) * 2, z + Math.cos(i * 0.3) * 2]) } }) as Tape; ok('kapalı görüşte hiç başlamaz', !film(wall, q, 16 / 9) && !!film(a.tape, q, 16 / 9));
}

// ---------------------------------------------------------------- 3. the clock, and real keys through the real controls
console.log(`\n3. Süre ve kontrol  ${sec()}`); const on: Record<string, (e: any) => void> = {}; G.addEventListener = (t: string, f: (e: any) => void) => { on[t] = f; }; Object.defineProperty(G, 'navigator', { value: { getGamepads: () => [] }, configurable: true });
const ctl = new Controls(), mine = scenes(3, true), key = (code: string, down: boolean) => on[down ? 'keydown' : 'keyup']({ code, preventDefault() {} });
/** One person has shot, the corner is his. skip = he wants to go on at this second of the cut, tap = he plays with the pass button all the while. Until the ball is played again, or two seconds after the restart */
const run = (k: number, hz: number, o: { on?: boolean; skip?: number; tap?: boolean; kick?: boolean } = {}) => {
  ctl.rest(); const a = shot(k, { hz, on: o.on, I: () => ctl.I, used: () => ctl.used() }, true); let skipped = 0, kicked = false, leak = false, down = false, was = 0; for (let i = 0; i < hz * 9 && !a.outs.length && !((a.live?.free ?? 0) > 2); i++) {
    const c = a.cuts[0], l = a.live; if (o.tap && l && !l.dark && i % 7 === 0) key('KeyS', (down = !down)); if (l?.dark && down) key('KeyS', (down = false)); if (o.kick && l?.dark && l.free > 0.02 && !kicked) { kicked = true; key('KeyS', true); } if (o.kick && l && l.free > 0.15) key('KeyS', false); if (o.skip && c && c.t >= o.skip && !skipped) { a.press(); skipped = a.time; } ctl.poll(1 / hz); a.frame(); if (l?.dark && !was) { was = a.time; leak = !o.kick && a.S.ps.some((p) => !!p.kick); }
  } const l = a.outs[0] ?? a.live!; return { ...l, gap: skipped ? was - skipped : 0, leak, played: a.outs.length > 0, still: a.still, left: a.cuts.length };
};
const HZ = [30, 60, 144], all = mine.flatMap((k) => HZ.map((hz) => ({ k, hz, again: run(k, hz), off: run(k, hz, { on: false }) }))), A = all.map((r) => r.again), O = all.map((r) => r.off), span = (a: number[]) => `${low(a).toFixed(2)}–${top(a).toFixed(2)} sn`;
ok('30, 60 ve 144 Hz: aynı kurtarış gösterilir', mine.length === 3 && A.every((r) => r.again && r.tape > 0), `${mine.length} sahne`); ok('tekrar en çok 1,35 sn', top(A.map((r) => r.tape)) < 1.35, span(A.map((r) => r.tape))); ok('korner, yüz gösterilen bugünkü kesmeden geç başlamaz', all.every((r) => r.off.face && r.again.wait <= r.off.wait + 0.01), `tekrarla ${span(A.map((r) => r.wait))}, yüzle ${span(O.map((r) => r.wait))}`);
ok('herkes yerine karanlıkta geçer, resim bir kez kararır', [...A, ...O].every((r) => r.dark > 0.9 && r.blinks === 1), `karanlık en az yüzde ${(100 * low(A.map((r) => r.dark))).toFixed(0)}`); ok('arkasında kilit kalmaz', A.every((r) => r.still < 0 && !r.left)); ok('ayarlardan biri kapalıysa tekrar yok', O.every((r) => !r.again && !r.tape));
const S1 = mine.flatMap((k) => HZ.flatMap((hz) => [0.95, 1.2, 1.4, 1.55].map((skip) => run(k, hz, { skip })))); ok('geçme tuşu her anda hemen kornere götürür, bir kararmayla', S1.every((r) => r.gap > 0 && r.gap < 0.4 && r.dark > 0.9 && r.blinks === 1 && r.still < 0), `en geç ${top(S1.map((r) => r.gap)).toFixed(2)} sn sonra`);
const tap = mine.map((k) => run(k, 60, { tap: true })), kick = mine.map((k) => run(k, 60, { kick: true })); ok('tekrar sırasında basılan pas korneri attırmaz', tap.every((r) => !r.leak && !r.played), 'top 2 sn boyunca oyuncuyu bekledi'); ok('korner kurulur kurulmaz tuşlar oyuncunun', kick.every((r) => r.played && r.free < 1.6), `ilk karede basılan pas ${span(kick.map((r) => r.free))} sonra vuruldu`);
const cpu = crowd.slice(0, 12).map((k) => { const a = shot(k); while (a.n < 900 && !a.outs.length) a.frame(); return a.outs[0]; }).filter(Boolean); ok('bilgisayar atarken de önce kontrol açılır', cpu.length > 8 && low(cpu.map((o) => o.free)) > 0.8, `top en erken ${low(cpu.map((o) => o.free)).toFixed(2)} sn sonra oyunda`);
console.log(bad ? `\n${bad} HATA, ${sec()}` : `\nhepsi sınırların içinde, ${sec()}`); process.exitCode = bad ? 1 : 0;
