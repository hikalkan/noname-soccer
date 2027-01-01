// node tools/hintpick.ts - a ball that has only come off one of ours, off the keeper's gloves above all, is nobody's and has to be defended: is the mark on the grass there, and does the change button give the very man it lies under?
// Real shots at the keeper first, then whole matches. Whose ball it is, is worked out here from what happens (who has it, who strikes it), and what the button does is found out by pressing it, in a copy of the match
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import type { Control } from '../src/game/control.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input } from '../src/game/types.ts';
import { GUIDES } from '../src/guides.ts';
import { Pointers } from '../src/render/pointers.ts';

const DT = 1 / 60, hyp = Math.hypot, COLORS = ['#ffd21f', '#2fc0ff'], LEVELS = [0.45, 0.76, 0.95], SEATS: Record<string, readonly Side[]> = { 'tek kişi': [0], 'karşılıklı': [0, 1], 'aynı takım': [0, 0] }; let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t), pc = (a: number, n: number) => `%${((a / (n || 1)) * 100).toFixed(0)}`;
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
const match = (seed: number, seats: readonly Side[], half = 60) => { const s = new Sim({ half, difficulty: LEVELS[seed % 3], seed, human: true, style: STYLES[seed % 5], seats }, [0.8, 0.82]); s.setPhase('kickoff'); return s; };
/** the whole match as it is now, on its own from here on */
const copy = <T>(root: T): T => {
  const seen = new Map<object, unknown>(), go = (v: any): any => {
    if (typeof v !== 'object' || v === null) return v; const had = seen.get(v); if (had) return had; if (ArrayBuffer.isView(v)) { const c = (v as Float64Array).slice(); seen.set(v, c); return c; }
    if (v instanceof Map) { const c = new Map(); seen.set(v, c); for (const [k, w] of v) c.set(go(k), go(w)); return c; }
    const c: any = Array.isArray(v) ? [] : Object.create(Object.getPrototypeOf(v)); seen.set(v, c); for (const k of Object.keys(v)) c[k] = go(v[k]); return c;
  }; return go(root);
};

/** steps in which the button means the same man before his mark must be there to be read, and the ones it may still be read when it is over */
const SOON = 20, OVER = 2;
/** Looks at a match from the outside, and at the marks on the grass, after every step */
class Watch {
  /** steps in which the button gives somebody a ball that has come off one of ours, those in which his mark can be read, the ones in which it is missing, and for how many in a row another one could still be read */ steps = 0; lit = 0; missing = 0; stale = 0; /** the same for a ball ours have played themselves or have lost control of: there it must not be */ ours = 0; stray = 0;
  /** presses in a copy: he has got the marked man, the ball came to one of his own or the whistle went in that very step, or it is somebody else */ right = 0; other = 0; wrong: string[] = []; /** both of a side in the same step: two men, and the marked ones */ pairs = 0; split = 0;
  /** two marks of one side at once, those under the same man, and those that are drawn into each other there */ both = 0; same = 0; mixed = 0; saves = 0; readonly why = new Map<string, number>();
  /** the side that had the ball last or took the restart, the one that has struck it last, and what has sent it here */ private had = -1; private struck = -1; private from = ''; private eye: { id: number; n: number; own: number; late: number; a: number; out: boolean }[]; private scene = new THREE.Scene(); private P = new Pointers(this.scene, COLORS); private last = -99;
  private s: Sim; constructor(s: Sim) { this.s = s; this.eye = s.people.all.map(() => ({ id: -1, n: 0, own: 0, late: 0, a: 0, out: false })); }
  private uniforms(i: number) { return ((this.scene.children[i] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms; }
  /** under whom the mark of this person can be read now, -1 = there is none. `out` = it is going out: he sees that this one is over */
  private mark(i: number) { const m = this.scene.children[i], a = m.visible ? this.uniforms(i).uA.value : 0, e = this.eye[i]; e.out = a < e.a; e.a = a; return a > 0.4 ? this.s.ps.findIndex((p) => p.x === m.position.x && p.z === m.position.z) : -1; }
  after(E: readonly Ev[]) {
    const { s } = this, b = s.ball, C = s.people.all; for (const e of E) {
      if (e.e === 'set') { this.had = e.team; this.struck = -1; } else if (e.e === 'kick') { if (this.had < 0) this.had = e.p.team; this.struck = e.p.team; this.from = 'vuruş'; }
      else if (e.e === 'save') { this.from = 'kurtarış'; if (!e.caught) this.saves++; } else if (e.e === 'block') this.from = 'blok'; else if (e.e === 'touch') this.from = 'dokunuş'; else if (e.e === 'steal' || e.e === 'tackle') this.from = 'müdahale';
    }
    if (s.phase === 'goal' || s.phase === 'half' || s.phase === 'kickoff') this.had = this.struck = -1; if (b.owner) { this.had = b.owner.team; if (this.struck !== this.had) this.struck = -1; this.from = 'ayaktan'; }
    this.P.update(DT, s, s.ps, GUIDES, s.phase === 'play'); if (s.phase !== 'play') { for (const e of this.eye) e.n = e.own = 0; return; }
    const marks = C.map((_, i) => this.mark(i)); let press = false; C.forEach((c, i) => {
      const e = this.eye[i], id = c.next?.id ?? -1; e.n = id === e.id ? e.n + 1 : 0; e.id = id; const loose = !b.owner && b.lastTeam === c.team, off = loose && this.had !== c.team && this.struck !== c.team; e.own = loose && !off ? e.own + 1 : 0;
      if (e.own) { if (id >= 0) this.ours++; if (e.own > OVER && marks[i] >= 0) this.stray++; }
      if (off && id >= 0) { const k = this.from === 'vuruş' ? 'kayarak' /* their pass, met by one of ours who slides: nothing is said about that */ : this.from; this.steps++; this.why.set(k, (this.why.get(k) ?? 0) + 1); if (marks[i] === id) { this.lit++; press = true; } else if (e.n >= SOON) this.missing++; e.late = marks[i] >= 0 && marks[i] !== id ? e.late + 1 : 0; this.stale = Math.max(this.stale, e.late); }
    });
    if (C.length > 1 && C[0].team === C[1].team && marks[0] >= 0 && marks[1] >= 0) { this.both++; if (marks[0] === marks[1]) { this.same++; if (this.touching()) this.mixed++; } }
    if (press && s.tick - this.last >= 8) { this.last = s.tick; this.press(marks.map((id, i) => (this.eye[i].out ? -1 : id))); }
  }
  /** the ring of the first and the open corners of the second, which end 22.5 degrees off the axes (see FRAG in pointers.ts): is there grass between the two lines? */
  private touching() { const a = Math.PI / 8; return this.uniforms(1).uR.value / 0.82 / (Math.cos(a) + Math.sin(a)) - this.uniforms(0).uR.value < 0.06; }
  /** what does the button really do now? First each of them alone, then both at once */
  private press(marks: number[]) {
    const { s } = this, C = s.people.all, go = (who: (i: number) => boolean) => { const t = copy(s); t.events.length = 0; t.step(DT, C.map((_, i) => { const I = newInput(); hold(I, 'change', who(i)); return I; })); return t; }, over = (t: Sim, team: number) => t.phase !== 'play' || t.ball.owner?.team === team;
    marks.forEach((id, i) => { if (id < 0) return; const t = go((k) => k === i), got = t.people.all[i].man; if (got.id === id) this.right++; else if (over(t, C[i].team)) this.other++; else this.wrong.push(`${s.tick}: ${id}→${got.id}`); });
    if (C.length < 2 || C[0].team !== C[1].team || marks[0] < 0 || marks[1] < 0) return; const t = go(() => true), [p, q] = t.people.all.map((c) => c.man.id); if (over(t, C[0].team)) return; this.pairs++;
    if (p !== q && (marks[0] === marks[1] ? p === marks[0] || q === marks[0] : p === marks[0] && q === marks[1])) this.split++;
  }
}
const add = (W: readonly Watch[], k: 'steps' | 'lit' | 'missing' | 'ours' | 'stray' | 'right' | 'other' | 'pairs' | 'split' | 'both' | 'same' | 'mixed' | 'saves') => W.reduce((a, w) => a + w[k], 0);
const judge = (name: string, W: readonly Watch[], few: number) => {
  const n = add(W, 'steps'), wrong = W.flatMap((w) => w.wrong), why = new Map<string, number>(); for (const w of W) for (const [k, v] of w.why) why.set(k, (why.get(k) ?? 0) + v);
  check(`${name}: bizden seken sahipsiz topta tuşun vereceği adam işaretli`, n > few && add(W, 'missing') === 0 && add(W, 'lit') > n * 0.4 && Math.max(...W.map((w) => w.stale)) <= OVER, `${n} adımın ${pc(add(W, 'lit'), n)} kadarında okunur, eskiyen işaret en çok ${Math.max(...W.map((w) => w.stale))} kare; ${[...why].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  check(`${name}: basınca işaretli adam gelir`, add(W, 'right') > few / 20 && !wrong.length, `${add(W, 'right')} basış, ${add(W, 'other')} kez top o adımda bize geçti ya da düdük çaldı${wrong.length ? `, YANLIŞ ${wrong.length}: ${wrong.slice(0, 3).join(', ')}` : ''}`);
  if (name === 'aynı takım') { check(`${name}: ikisi birden basınca iki ayrı adam, işaretli olan da birinde`, add(W, 'pairs') > 10 && add(W, 'split') === add(W, 'pairs'), `${add(W, 'split')}/${add(W, 'pairs')}`); check(`${name}: aynı adamdaki iki işaret iç içe çizilmez`, add(W, 'same') > 0 && add(W, 'mixed') === 0, `iki işaretli ${add(W, 'both')} adımın ${pc(add(W, 'same'), add(W, 'both'))} kadarı aynı adamda, ${add(W, 'mixed')} karışık`); }
};

// ------------------------------------------------------------------
head('1. KALECİDEN SEKEN ŞUTLAR');
for (const [name, seats] of Object.entries(SEATS)) {
  const W: Watch[] = []; for (let i = 0; i < 150; i++) { // a rival shoots from in front of our goal, everybody else stands where his side wants him
    const s = match(3000 + i, seats, 600), R = new Rng(i * 17 + 5), p = s.ps[20], d = s.dir[0], x = -d * R.range(26, 36), z = R.range(-13, 13), w = new Watch(s), I = seats.map(() => newInput()); s.set = null; s.phase = 'play'; s.rules.second = null; for (const q of s.ps) { s.resetTo(q); const [a, c] = s.anchor(q, x, z, q.team === 1); Object.assign(q, { x: a + R.range(-1.5, 1.5) * +!!q.idx, z: c + R.range(-1.5, 1.5) * +!!q.idx }); }
    Object.assign(p, { x, z, face: Math.atan2(-d * 50 - x, -z) }); s.putBall(x - d * 0.5, z); s.gain(p); s.people.all.forEach((c, k) => { if (!c.team) c.man = s.ps[9 + k]; }); for (let n = 0; n < 240 && s.phase === 'play'; n++) { if (n === 6) s.startKick(p, 'shot', R.range(0.3, 0.8), 0, R.range(-0.8, 0.8), null); s.step(DT, I); w.after(s.events.splice(0)); } if (w.saves) W.push(w);
  }
  check(`${name}: kaleci yeterince şut çeler`, W.length > 20, `150 şuttan ${W.length}`); judge(name, W, 300);
}

// ------------------------------------------------------------------
/** Somebody at the buttons who runs after the ball, passes, shoots and now and then changes his man */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 40; constructor(seed: number) { this.R = new Rng(seed); }
  step(s: Sim, c: Control): Input {
    const { I, R } = this, p = c.man, b = s.ball, gx = s.goalX(c.team), own = b.owner === p, set = s.set?.taker === p, press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 12; }, x = own || set ? gx - Math.sign(gx) * 5 - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * 0.3 : b.z + b.vz * 0.25 - p.z, m = Math.max(1, hyp(x, z)); this.wait--;
    if (!this.key && this.wait < 0) { if (s.pk) { if (s.pk.taker === p && s.phaseT > 0.7) press('shoot', 31); } else if (set && s.phase !== 'play') press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(4, 30)); else if (own && hyp(gx - p.x, p.z) < 23) press('shoot', R.int(14, 40)); else if (own) { if (R.chance(0.04)) press(R.pick(['pass', 'pass', 'through', 'lob']), R.int(4, 30)); } else if (b.owner && b.owner.team !== c.team && hyp(x, z) < 3 && R.chance(0.05)) press('tackle', 3); else if (R.chance(0.012)) press('change', 3); }
    I.mx = x / m; I.mz = z / m; I.sprint = true; if (--this.left < 0) this.key = ''; for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}
head('2. BÜTÜN MAÇLAR');
for (const [name, seats] of Object.entries(SEATS)) {
  const W: Watch[] = []; for (let g = 0; g < 12; g++) {
    const s = match(900 + g, seats), H = seats.map((_, i) => new Hand(g * 7 + i + 1)), w = new Watch(s); W.push(w);
    for (let n = 0; n < 60 * 500 && s.phase !== 'full'; n++) { s.step(DT, s.people.all.map((c, i) => H[i].step(s, c))); w.after(s.events.splice(0)); if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); }
  }
  judge(name, W, 400); check(`${name}: kendi pasımızda, şutumuzda ve ayağımızdan kaçan topta işaret yok`, add(W, 'ours') > 1000 && add(W, 'stray') === 0, `${add(W, 'ours')} adımda tuş birini verirdi, ${add(W, 'stray')} işaret`);
}

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
