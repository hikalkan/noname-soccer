// node tools/contacts.ts [matches] - does the picture show what the simulation says? Boot, forehead and gloves against the ball on the real skeletons, without a browser
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type KickPlan, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';
import type { Clock } from '../src/game/actors.ts';

const G = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, hyp = Math.hypot, MATCHES = +(process.argv[2] ?? 3), t0 = Date.now(); let R = new Rng(7), bad = 0; Math.random = () => R.next();
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
// the real Actors with real bones; only skin and canvas are left out
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors, blow, pass } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); }, cm = (x: number) => (x * 100).toFixed(0) + ' cm', pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, top = (a: number[]) => Math.max(-9, ...a);

type P = [number, number, number];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: P) => hyp(a[0], a[1], a[2]);
/** from a point to a chain of points */
const reach = (p: P, L: P[]) => { let m = 9; for (let i = 0; i + 1 < L.length; i++) { const u = sub(L[i + 1], L[i]), w = sub(p, L[i]), t = Math.max(0, Math.min(1, dot(w, u) / (dot(u, u) || 1))); m = Math.min(m, len([w[0] - u[0] * t, w[1] - u[1] * t, w[2] - u[2] * t])); } return m; };
/** the boot a keeper saves with when it is too late for his hands, 0 = left, 1 = right; -1 = he saves with his gloves. The clip is drawn for his own left, and Actors sends that same foot to the ball */
const shin = (clip: string) => (clip.startsWith('gk_leg') ? (clip.endsWith('_M') ? 1 : 0) : -1);
interface Shot { /** game time this picture shows */ t: number; /** the clock stands still in it */ held: boolean; ball: P; boot: P[][]; head: P[]; hand: P[]; hip: P; root: P; pull: number; flat: boolean[] }
/** the first picture that has got to game time `T`: at the end of the step that reports a strike or a save, ball and boot, forehead or gloves are together */
const since = (L: Shot[], T: number) => L.findIndex((x) => x.t > T - 1e-3);
/** what stands on the screen while a blow holds the clock: the widest gap in it, how far off the moment of contact it is, how fast boot, forehead or glove came */
interface Held { label: string; gap: number; off: number; v: number; at: string }
interface Hit { label: string; gap: number; boot: number; back: number; thru: number; plant: number; slip: number; at: string }

/** a match and its bodies, frame by frame; every kick and save the simulation reports is looked at a moment later */
class Show {
  /** the clock of app.ts, held at every strike and every save. Without it: one step, one picture */ C: Clock | null; held: Held[] = []; private blows: { p: Pl; T: number; n: number; clip: string; label: string; save: boolean }[] = [];
  s: Sim; A: any; I = newInput(); idle = newInput(); k: number; n = 0; /** whoever is this near to the ball is looked at */ near = 7; log: Shot[][] = Array.from({ length: 22 }, () => []); kicks: { p: Pl; K: KickPlan; /** game time of the strike */ T: number; n: number; clip: string; set: string }[] = []; saves: { p: Pl; n: number; kind: string }[] = [];
  hits: Hit[] = []; grabs: { kind: string; gap: number; pull: number; at: string }[] = []; missed = 0; slide: number[] = []; jumps: string[] = []; private was: P[] = []; private struck = new WeakSet<KickPlan>(); private seen = new WeakSet<KickPlan>();
  constructor(s: Sim, k = 0, clock = false) {
    this.s = s; this.k = k; this.C = clock ? { acc: k * DT, ts: 1, tsWant: 1, stop: 0, slow: 0, due: 0 } : null; this.A = new Actors(s, TEAM, TEAM); const emit = s.emit.bind(s);
    s.emit = (e) => { const set = s.set?.kind ?? ''; emit(e); if (e.e === 'kick' && e.p.kick) { this.struck.add(e.p.kick); if (e.kind !== 'throwin' && e.kind !== 'gkthrow') this.kicks.push({ p: e.p, K: e.p.kick, T: s.now, n: this.n, clip: e.p.clip, set: s.rules.direct || set }); } if (e.e === 'save') this.saves.push({ p: e.gk, n: this.n, kind: e.kind });
      if (this.C && ((e.e === 'kick' && e.kind !== 'throwin' && e.kind !== 'gkthrow') || e.e === 'save')) { const p = e.e === 'save' ? e.gk : e.p; this.C.stop = 0.05; this.blows.push({ p, T: s.now, n: this.n, clip: p.clip, save: e.e === 'save', label: p.clip.replace('_M', '') + (e.e === 'kick' ? ':' + e.kind : e.caught ? '' : ' (tokat)') }); } };
  }
  cut() { this.A.sync(true); this.was.length = 0; for (const l of this.log) l.length = 0; }
  at(a: any, n: string, x = 0, y = 0, z = 0): P { const v = this.A.joint(a, a.view.rig.idx[n], new V3(), x, y, z); return [v.x, v.y, v.z]; }
  /** one picture: a step of the simulation, or as many as the clock lets pass */
  step() {
    const C = this.C; if (!C) { this.turn(); this.draw(DT, this.k); return; }
    let dt = pass(C, DT); C.acc += dt; while (C.acc >= DT) { C.acc -= DT; const was = C.stop; this.turn(); dt -= blow(C, was); } this.draw(dt, C.acc / DT); this.blows = this.blows.filter((q) => { if (this.n - q.n < 9) return true; this.look(q); return false; });
  }
  private turn() {
    const s = this.s, A = this.A, I = s.phase === 'play' || s.phase === 'setpiece' || s.phase === 'kickoff' ? this.I : this.idle; A.prev(); s.step(DT, I); for (const b of BTNS) this.I[b].pressed = this.I[b].released = false; for (const e of s.events) if (e.e === 'phase' && e.p === 'setpiece') { if (s.set?.kind === 'throwin') A.ease(); else this.cut(); } s.events.length = 0;      // after the step, as in app.ts
    if (s.phase === 'goal' && s.phaseT > 0.6) { s.afterGoal(s.lastGoal === 0 ? 1 : 0); this.cut(); } if (s.phase === 'half') { s.nextHalf(); this.cut(); }
  }
  private draw(dt: number, k: number) {
    const s = this.s, A = this.A; this.n++; A.update(dt, k, CAM, this.n * DT, 900); const B = A.ball, ball: P = [B.x, B.y, B.z];
    for (const p of s.ps) {
      const a = A.a[p.id], L = this.log[p.id], K = p.kick, o = this.was[p.id], go = o && !p.off ? hyp(a.x - o[0], a.z - o[2]) : 0; if (go > 0.4) this.jumps.push(`yer ${cm(go)} ${p.state} t${s.now.toFixed(2)} id${p.id}`); this.was[p.id] = [a.x, 0, a.z]; if (p.state === 'kick' && K?.done && !this.seen.has(K)) { this.seen.add(K); if (!this.struck.has(K)) this.missed++; } if (p.off || (p.state === 'move' && hyp(p.x - B.x, p.z - B.z) > this.near)) { L.length = 0; continue; }
      const boot = (q: string): P[] => [this.at(a, 'foot' + q, 0, -0.045, -0.045), this.at(a, 'foot' + q, 0, -0.02, 0.03), this.at(a, 'toe' + q, 0, 0.012, 0), this.at(a, 'toe' + q, 0, 0.01, 0.065)];
      L.push({ t: s.now + (k - 1) * DT, held: !!this.C && this.C.ts < 0.05, ball, boot: [boot('L'), boot('R')], head: [this.at(a, 'head', 0, 0.02), this.at(a, 'head', 0, 0.15, 0.01)], hand: [this.at(a, 'handL', 0.05, -0.06), this.at(a, 'handR', -0.05, -0.06)], hip: this.at(a, 'hips'), root: [a.x, 0, a.z], pull: hyp(a.shX, a.shY, a.shZ), flat: a.ft.map((f: any) => f.lock && Math.abs(f.pit) < 0.05) }); if (L.length > 40) L.shift();
      const m = L.length, x = L[m - 1], y = L[m - 2]; if (m < 5) continue; if (p.state === 'move') for (const q of [0, 1]) if (x.flat[q] && y.flat[q]) this.slide.push(hyp(x.boot[q][0][0] - y.boot[q][0][0], x.boot[q][0][2] - y.boot[q][0][2]) / DT);      // a boot that lies flat on the turf stays there
      for (const w of ['baş', 'kalça']) { const d = (i: number) => { const o = (j: number) => sub(w === 'baş' ? L[j].head[0] : L[j].hip, L[j].root); return len(sub(o(i), o(i - 1))); }; if (d(m - 2) > 0.2 && d(m - 2) > 2 * Math.max(d(m - 3), d(m - 1))) this.jumps.push(`${w} ${cm(d(m - 2))} ${p.state} ${p.clip} t${s.now.toFixed(2)} id${p.id}`); }      // nobody is somewhere else in the next picture
    }
    this.kicks = this.kicks.filter((q) => { if (this.n - q.n < 13) return true; const h = this.judge(q); if (h) this.hits.push(h); return false; }); this.saves = this.saves.filter((q) => { if (this.n - q.n < 8) return true; this.grab(q); return false; });
  }
  /** the pictures in which the clock stands still: strike or save has to be seen in them, not the way to it. No better picture beside them counts */
  private look(q: Show['blows'][0]) {
    const L = this.log[q.p.id], c = since(L, q.T), h = q.clip.endsWith('_M') ? 0 : 1, air = /^(dive)?header/.test(q.clip); if (c < 4) return;
    const leg = q.save ? shin(q.clip) : -1, at = (x: Shot): P[] => (leg >= 0 ? [x.boot[leg][2]] : q.save ? x.hand : [air ? x.head[1] : x.boot[h][2]]), gap = (x: Shot) => (leg >= 0 ? reach(x.ball, x.boot[leg]) - 0.05 : q.save ? Math.min(...x.hand.map((g) => len(sub(g, x.ball)))) - 0.05 : air ? reach(x.ball, x.head) - 0.11 : reach(x.ball, x.boot[h]) - 0.05) - F.BALL;
    const stood = L.filter((x) => x.held && Math.abs(x.t - q.T) < 1.2 * DT); let b = c - 1; while (b > 0 && L[c].t - L[b].t < DT / 2) b--;
    this.held.push({ label: q.label, gap: stood.length ? top(stood.map(gap)) : 9, off: stood.length ? top(stood.map((x) => Math.abs(x.t - q.T))) : 9, v: top(at(L[c]).map((x, i) => len(sub(x, at(L[b])[i])) / (L[c].t - L[b].t))), at: `top ${L[c].ball[1].toFixed(2)} m, t${this.s.now.toFixed(2)} id${q.p.id}` });
  }
  /** what the pictures show of a strike: air between boot and ball, speed of the boot, how far it comes from behind and goes on, where the other foot stands and whether it stays there */
  private judge(q: Show['kicks'][0]): Hit | null {
    const L = this.log[q.p.id]; if (L.length - (this.n - q.n) < 10) return null; const c = since(L, q.T), air = /^(dive)?header/.test(q.clip), h = q.clip.endsWith('_M') ? 0 : 1;      // the ball does not tell when it was: a hard cross is as fast on its way to him as it is afterwards
    const d = sub(L[c + 2].ball, L[c + 1].ball), l = hyp(d[0], d[2]) || 1, u: P = [d[0] / l, 0, d[2] / l], B = L[c].ball, gap = (i: number) => (air ? reach(L[i].ball, L[i].head) - 0.11 : reach(L[i].ball, L[i].boot[h]) - 0.05) - F.BALL, m = (i: number): P => (air ? L[i].head[1] : L[i].boot[h][2]), o = (i: number) => L[i].boot[1 - h][2]; let back = 0, thru = 0, slip = 0;
    for (let i = c - 8; i <= c; i++) back = Math.max(back, dot(sub(sub(m(c), B), sub(m(i), L[i].ball)), u)); for (let i = c; i < Math.min(L.length, c + 11); i++) thru = Math.max(thru, dot(sub(m(i), m(c)), u)); for (let i = c; i < c + 3; i++) slip = Math.max(slip, hyp(o(i)[0] - o(i - 1)[0], o(i)[2] - o(i - 1)[2]) / DT);
    return { label: `${q.clip.replace('_M', '')}:${q.K.kind}${q.set ? ':' + q.set : q.K.first ? ':ilk' : q.K.own ? ':kendi' : ''}`, gap: Math.min(gap(c), gap(c - 1)), boot: dot(sub(m(c), m(c - 1)), u) / DT, back, thru, plant: hyp(o(c)[0] - B[0], o(c)[2] - B[2]), slip, at: `t${this.s.now.toFixed(2)} id${q.p.id}` };
  }
  /** gloves and ball, and how far the body has been pulled there */
  private grab(q: Show['saves'][0]) { const L = this.log[q.p.id], c = L.length - 8; if (c < 14) return; const leg = shin(q.p.clip), way = [L[c - 2].ball, L[c - 1].ball, L[c].ball, L[c + 1].ball], gap = (i: number) => Math.min(...(leg >= 0 ? L[i].boot[leg] : L[i].hand).map((h) => reach(h, way))) - 0.05 - F.BALL; this.grabs.push({ kind: q.p.clip.replace('_M', '') + ':' + q.kind, gap: Math.min(gap(c), gap(c - 1)), pull: top(L.slice(c - 12, c + 6).map((x) => x.pull)), at: `t${this.s.now.toFixed(2)} id${q.p.id}` }); }
}

// ---------------------------------------------------------------- one man and the ball: [seconds, arrows, sprint, button]
console.log('1. Vuruş (tek oyuncu, gerçek tuşlar)'); const D: [string, number, [number, number, number, number, BtnName?][], number?][] = [
  ['geri pas, koşarken', 7, [[0.9, 1, 0, 1], [0.1, -1, 0, 0, 'pass'], [9, 1, 0, 0]]], ['geri pas, dururken', 7, [[0.9, 1, 0, 0], [0.1, -1, 0, 0, 'pass'], [9, 0, 0, 0]]], ['düz pas', 9, [[0.9, 1, 0, 1], [0.1, 1, 0, 1, 'pass'], [9, 1, 0, 1]]], ['yan pas', 7, [[0.9, 1, 0, 0], [0.1, 0, 1, 0, 'pass'], [9, 1, 0, 0]]], ['şut', 20, [[0.9, 1, 0, 1], [0.5, 1, 0, 1, 'shoot'], [9, 1, 0, 0]], 22], ['plase', 13, [[0.9, 1, 0, 0], [0.25, 1, 0.5, 0, 'shoot'], [9, 1, 0, 0]], 24]];
for (const [name, speed, path, x = -10] of D) {
  R = new Rng(11); const s = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: true, style: STYLES[2] }, [0.8, 0.78]), p = s.ps[9], d = s.dir[0]; s.setPhase('play'); s.set = null; for (const q of s.ps) if (q.idx && q !== p) q.off = true; s.resetTo(p); Object.assign(p, { x: x * (x > 0 ? 1 : d), z: 0, face: (Math.PI / 2) * d }); s.ctrl = p; s.putBall(p.x + d * 0.6, 0); s.gain(p);
  const S = new Show(s), hold = (I: Input, b: BtnName, on: boolean) => { const q = I[b]; q.pressed = on && !q.down; q.released = !on && q.down; q.down = on; q.t = on ? q.t + DT : 0; }; S.A.sync(true); for (let i = 0, j = 0, t = 0; i < 260 && !S.hits.length; i++) { while (j < path.length - 1 && t >= path[j][0]) { t = 0; j++; } const q = path[j]; t += DT; S.I.mx = q[1] * d; S.I.mz = q[2]; S.I.sprint = !!q[3]; for (const b of BTNS) hold(S.I, b, q[4] === b); S.step(); }
  const h = S.hits[0]; if (!h) ok(name, false, 'vuruş yok'); else ok(name + ': sallanır, değer, sürer; destek ayağı durur', h.gap < 0.05 && h.boot > speed && h.back > 0.45 && h.thru > 0.3 && h.plant > 0.15 && h.plant < 0.45 && h.slip < 2, `boşluk ${cm(h.gap)}, ayak ${h.boot.toFixed(0)} m/s, geri ${cm(h.back)}, ileri ${cm(h.thru)}, destek ${cm(h.plant)} yanda, kayma ${h.slip.toFixed(1)} m/s`);
}

// ---------------------------------------------------------------- the keeper on his own, a loose ball thrown at him from `from` metres: height, pace, how far beside him
console.log('\n2. Kaleci (tek başına, üstüne atılan top)'); { const all: Show['grabs'] = []; let k = 0; for (const from of [22, 3.2, 1.8]) for (const y of from > 9 ? [1.65, 2.25] : [0.2, 0.9, 1.35, 1.65, 1.95, 2.25, 2.5]) for (const v of [8, 13]) for (const off of [0, 0.6]) {
  R = new Rng(50 + k); const s = new Sim({ half: 600, difficulty: 0.76, seed: 90 + k++, human: false, style: STYLES[2] }, [0.8, 0.8]), g = s.gk(1), d = s.dir[1], b = s.ball; for (const q of s.ps) if (q.idx) { q.off = q.idx !== 9; q.x = d * (q.team ? 10 : 20); q.z = q.team ? 25 : -25; } s.setPhase('play'); s.set = null; s.tick = 4; g.x = -d * (F.HX - 3); g.z = 0; g.face = (Math.PI / 2) * d; b.owner = null; b.last = s.ps[9]; b.lastTeam = 0; s.sinceKick = 1; b.x = g.x + d * 22; b.z = 7;
  const S = new Show(s); S.near = 99; S.A.sync(true); for (let i = 0; i < 25; i++) { b.vx = b.vy = b.vz = 0; b.y = F.BALL; S.step(); } b.y = 0.3; if (from < 9) { b.x = g.x + d * from; b.z = g.z + from * 0.3; b.y = y; s.sinceKick = 0.2; } (s as any).launch(g.x + d * 0.3, y, g.z + off, hyp(b.x - g.x, b.z - g.z) / v); b.last = s.ps[9]; for (let i = 0; i < 240 && !S.grabs.length; i++) S.step(); for (const q of S.grabs) all.push({ ...q, at: `${from} m, ${y} m yüksek, ${v} m/s` }); }
  const far = [...all].sort((x, y) => y.gap - x.gap)[0], pull = [...all].sort((x, y) => y.pull - x.pull)[0]; ok('uzanabildiği topları tutar', all.length >= 56, `${all.length}/64`); ok('top eldivende biter, 1.8 m öteden atılan da', far.gap < 0.15, `en açık ${cm(far.gap)} (${far.kind}, ${far.at})`); ok('vücut topa çekilmez, bacakları götürür', pull.pull < 0.45, `en çok ${cm(pull.pull)} (${pull.kind}, ${pull.at})`); }

// ---------------------------------------------------------------- the picture that is held, with the clock of app.ts and at three phases of the screen
console.log('\n3. Duraklama (app.ts saatiyle: ekranda duran kare temasın kendisi olmalı)'); const held: Held[] = [], PH = [0, 0.4, 0.97]; let nr = 0;
const field = (since = 1) => { const k = nr++; R = new Rng(300 + k); const s = new Sim({ half: 600, difficulty: 0.76, seed: 700 + k, human: false, style: STYLES[2] }, [0.8, 0.8]), d = s.dir[0]; for (const q of s.ps) if (q.idx) { q.off = q.idx !== 9; q.x = -d * 20; q.z = q.team ? 20 : -20; } s.setPhase('play'); s.set = null; s.tick = 4; s.ball.owner = null; s.now = s.sinceKick = since; return s; };
const watch = (s: Sim, name: string, max = 120) => { const S = new Show(s, PH[nr % 3], true); S.near = 99; S.A.sync(true); for (let i = 0; i < max && !S.held.length; i++) S.step(); held.push(...S.held.map((h) => ({ ...h, at: `${name}, ${h.at}` }))); };
/** a cross that comes to him in the air */
const cross = (y: number, dz: number, v: number, back: boolean, T: number) => {
  const s = field(), p = s.ps[9], b = s.ball, d = s.dir[0], f = (Math.PI / 2) * (back ? -d : d), sx = Math.sin(f); p.x = d * (F.HX - 11); p.z = 2 - (nr % 3) * 2; p.face = f; p.vx = sx * v; b.last = s.ps[7]; b.lastTeam = 0; b.target = p; b.x = p.x + d * 1.5; b.y = 1.2; b.z = p.z + (nr % 2 ? 13 : -13) * T;
  (s as any).launch(p.x + p.vx * T + sx * (back ? -0.1 : 0.55), y, p.z + dz, T); watch(s, `${y} m, ${dz} yana, koşu ${v}`);
};
for (const y of [1.7, 1.9, 2.1, 2.3, 2.4]) for (const dz of [-0.6, -0.2, 0.2, 0.6]) for (const v of [0, 3]) cross(y, dz, v, true, 0.5); for (const y of [0.5, 0.75, 1.0, 1.15]) for (const dz of [-0.8, -0.4, 0.4, 0.8]) for (const v of [0, 4]) cross(y, dz, v, false, 0.42);
// shots from 15 m
for (const y of [0.25, 0.9, 1.3, 1.6, 1.9, 2.2]) for (const z of [0.5, 1.2, 1.9, 2.6, 3.2]) for (const v of [19, 27]) for (const sd of [-1, 1]) {
  const s = field(0.05), g = s.gk(1), by = s.ps[9], b = s.ball, d = s.dir[1]; g.x = -d * (F.HX - 1.2); g.z = 0; g.face = (Math.PI / 2) * d; by.x = g.x + d * 15; by.z = 1; by.cool = 2; b.x = by.x - d * 0.5; b.z = 1; b.y = F.BALL; b.last = by; b.lastTeam = 0;
  (s as any).launch(-d * F.HX, y, sd * z, 15 / v); b.shot = { by, t: 0, on: false, fine: false, dist: 15, pen: false }; g.react = 0.1; watch(s, `${y} m, ${sd * z} yana, ${v} m/s`, 70);
}
/** the held pictures, kind by kind, and what they must show */
const stand = (a: Held[], n: [RegExp, number][]) => {
  const by: Record<string, Held[]> = {}, is = (re: RegExp) => a.filter((h) => re.test(h.label)), wide = (b: Held[]) => { const h = [...b].sort((x, y) => y.gap - x.gap)[0]; return h ? `en açık ${cm(h.gap)} (${h.label}, ${h.at})` : 'yok'; }, GK = /^gk_(?!kick)/; for (const h of a) (by[h.label] ??= []).push(h); console.log(`${'boşluk, cm (eksi = değiyor)'.padEnd(30)}   n  orta   %95 en çok  gelen m/s`);
  for (const [k, b] of Object.entries(by).sort((x, y) => (x[0] < y[0] ? -1 : 1))) console.log(k.padEnd(30), String(b.length).padStart(4), ...[0.5, 0.95, 1].map((u) => (pick(b.map((h) => h.gap), u) * 100).toFixed(0).padStart(5)), pick(b.map((h) => h.v), 0.5).toFixed(1).padStart(9)); console.log();
  for (const [re, least] of n) if (is(re).length < least) ok(`yeterince örnek: ${re.source}`, false, `${is(re).length}/${least}`); const kicks = a.filter((h) => !GK.test(h.label)), saves = is(GK);
  ok('saat temas karesinde durur', top(a.map((h) => h.off)) < 2.5e-3, `en çok ${(top(a.map((h) => h.off)) * 1000).toFixed(1)} ms uzakta, ${a.length} duraklama`); ok('duran karede ayak ya da alın toptadır', top(kicks.map((h) => h.gap)) < 0.06, wide(kicks)); ok('duran karede eldiven toptadır, tokatta da', top(saves.map((h) => h.gap)) < 0.06, wide(saves));
};
stand(held, [[/^bicycle/, 20], [/^volley/, 12], [/^header/, 3], [/tokat/, 20], [/^gk_topx/, 8]]); ok('röveşata ve vole sallanarak gelir', Math.min(...[/^bicycle/, /^volley/].map((re) => pick(held.filter((h) => re.test(h.label)).map((h) => h.v), 0.5))) > 10, [/^bicycle/, /^volley/].map((re) => pick(held.filter((h) => re.test(h.label)).map((h) => h.v), 0.5).toFixed(0)).join(' ve ') + ' m/s');
{ let late = 0, short = 9, long = 0; for (const hz of [24, 30, 50, 60, 75, 120, 144, 240]) for (let ph = 0; ph < 1; ph += 0.13) for (const ts of [1, 0.34]) { // any screen, also in slow motion: the blow comes in step 20
    const C: Clock = { acc: ph * DT, ts, tsWant: ts, stop: 0, slow: 9, due: 0 }; let n = 0, stood = 0; for (let i = 0; i < hz * 2; i++) { C.acc += pass(C, 1 / hz); while (C.acc >= DT) { C.acc -= DT; n++; const was = C.stop; if (n === 20) C.stop = 0.1; blow(C, was); } if (C.ts < 0.05) { stood += 1 / hz; late = Math.max(late, Math.abs((n - 1) * DT + C.acc - 20 * DT)); } } short = Math.min(short, stood); long = Math.max(long, stood - 2 / hz); }
  ok('24 ile 240 Hz arasında her ekranda aynı an, aynı süre durur', late < 5e-3 && short > 0.095 && long < 0.105, `en çok ${(late * 1000).toFixed(1)} ms uzakta, ${short.toFixed(2)} ile ${long.toFixed(2)} s`); }

// ---------------------------------------------------------------- whole matches in the rain; the bot has its own dice, so the match never depends on how it looks
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), hits: Hit[] = [], grabs: Show['grabs'] = [], slide: number[] = [], jumps: string[] = []; let missed = 0;
for (let m = 0; m < MATCHES; m++) {
  R = new Rng(12345 + m); const luck = new Rng(777 + m), human = m % 3 < 2, seed = [733, 214, 408, 12, 78, 153][m % 6] + 1000 * Math.floor(m / 6), s = new Sim({ half: 110, difficulty: 0.76, seed, human, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]); s.wet = 1; const game: any = (G.__game = { S: s, ctl: {} }); (0, eval)(BOT); const S = new Show(s, [0, 0.5, 0.98][m % 3]);
  s.setPhase('kickoff'); for (let i = 0; i < 60 * 245 && s.phase !== 'full' && !s.so; i++) { if (human) { const own = R; R = luck; game.ctl.bot(S.I); R = own; } S.step(); }
  const tag = <T extends { at: string }>(a: T[]) => a.map((x) => ({ ...x, at: `seed ${seed} ${x.at}` })); hits.push(...tag(S.hits)); grabs.push(...tag(S.grabs)); for (const x of S.slide) slide.push(x); jumps.push(...S.jumps.map((x) => `seed ${seed} ${x}`)); missed += S.missed;
}
// two of them once more with the clock of app.ts
const heldM: Held[] = []; for (let m = 0; m < Math.min(2, MATCHES); m++) {
  R = new Rng(12345 + m); const luck = new Rng(777 + m), seed = [733, 214][m], s = new Sim({ half: 110, difficulty: 0.76, seed, human: true, style: STYLES[2 + m] }, [0.8, 0.8]); s.wet = 1; const game: any = (G.__game = { S: s, ctl: {} }); (0, eval)(BOT); const S = new Show(s, m * 0.45, true);
  s.setPhase('kickoff'); for (let i = 0; i < 60 * 245 && s.phase !== 'full' && !s.so; i++) { const own = R; R = luck; game.ctl.bot(S.I); R = own; S.step(); } heldM.push(...S.held.map((h) => ({ ...h, at: `seed ${seed} ${h.at}` })));
}
console.log(`\n4. Maçlar (${MATCHES} × 245 s, yağmur): ${hits.length} vuruş, ${missed} ıska (temas sayılmaz), ${grabs.length} kurtarış\n${'boşluk, cm (eksi = değiyor)'.padEnd(30)}   n  orta   %95 en çok  ayak m/s`); const by: Record<string, Hit[]> = {}; for (const h of hits) (by[h.label] ??= []).push(h);
for (const [k, a] of Object.entries(by).sort((x, y) => y[1].length - x[1].length)) console.log(k.padEnd(30), String(a.length).padStart(4), ...[0.5, 0.95, 1].map((u) => (pick(a.map((h) => h.gap), u) * 100).toFixed(0).padStart(5)), pick(a.map((h) => h.boot), 0.5).toFixed(1).padStart(9));
const worst = (a: { gap: number; at: string }[]) => { const h = [...a].sort((x, y) => y.gap - x.gap)[0]; return h ? `en açık ${cm(h.gap)} (${h.at})` : 'yok'; }, some = (re: RegExp) => hits.filter((h) => re.test(h.label)), gaps = hits.map((h) => h.gap), mean = slide.reduce((a, b) => a + b, 0) / slide.length;
console.log(); ok('vurulan her topa gerçekten değilir', top(gaps) < 0.25 && pick(gaps, 0.95) < 0.1, `%95 ${cm(pick(gaps, 0.95))}, ${worst(hits)}`); ok('kafa vuruşunda alın toptadır', top(some(/header:/).map((h) => h.gap)) < 0.08, worst(some(/header:/))); ok('kale vuruşu ve duran top topun yanından atılır', top(some(/goalkick|freekick|corner|kickoff/).map((h) => h.gap)) < 0.1, worst(some(/goalkick|freekick|corner|kickoff/)));
ok('pasta ve şutta ayak sallanır', pick(some(/^pass/).map((h) => h.boot), 0.5) > 8 && pick(some(/^shoot/).map((h) => h.boot), 0.5) > 18, `orta ${pick(some(/^pass/).map((h) => h.boot), 0.5).toFixed(0)} ve ${pick(some(/^shoot/).map((h) => h.boot), 0.5).toFixed(0)} m/s`);
ok('kaleci topa eldiveniyle değer, vücudu çekilmez', top(grabs.map((g) => g.gap)) < 0.2 && top(grabs.map((g) => g.pull)) < 0.45, `${worst(grabs)}, çekilme en çok ${cm(top(grabs.map((g) => g.pull)))}`); ok('basan ayak yerinde kalır', mean < 0.32, `ortalama ${mean.toFixed(2)} m/s, %99 ${pick(slide, 0.99).toFixed(1)}`); ok('kimse tek karede yer değiştirmez, başı ve kalçası sıçramaz', jumps.length <= MATCHES && !jumps.some((x) => x.includes(' yer ')), `${jumps.length}${jumps.length ? ': ' + jumps.slice(0, 3).join('; ') : ''}`);
if (heldM.length) { console.log(`\n5. Aynı maçlar app.ts saatiyle: her vuruşta ve kurtarışta duran kare`); stand(heldM, []); }
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
