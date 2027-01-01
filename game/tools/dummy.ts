// node tools/dummy.ts - letting a pass run on to the man behind (R, or the right stick pressed in), from the key on the keyboard to the ball in the match
// 1. the keys: old settings, old recordings and everything that was there before stay as they are
// 2. it works: both ways, eight directions, keyboard and pad, at the touchlines, early and late, on the run
// 3. the ball knows nothing of it, and a rival may have it
// 4. whenever it cannot be done or is not the time for it, the match goes on step by step as if nobody had pressed
// 5. two people  6. whole matches
// Every limit is checked; the exit code is 1 when one of them is broken.
import { Binds, refusal, slots, type Dev, type Slot } from '../src/core/binds.ts';
import { Controls, KEYS, PAD } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { DUMMY } from '../src/game/dummy.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim, type Config } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, type Ev, type Pl, type Style } from '../src/game/types.ts';
import { Recorder, type Extra } from '../src/marks/recorder.ts';

const DT = 1 / 60, DEG = Math.PI / 180, DEVS: Dev[] = ['kb', 'pad'], hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ------------------------------------------------------------------ what a browser has: a window that hears keys, and pads
type Hear = [string, (e: object) => void]; let ears: Hear[] = [], plugged: object[] = [];
Object.assign(globalThis, { addEventListener: (type: string, f: (e: object) => void) => ears.push([type, f]) }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => plugged }, configurable: true });
const gamepad = (index: number) => ({ index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
const ARROWS: [string, number, number][] = [['ArrowRight', 1, 0], ['ArrowLeft', -1, 0], ['ArrowDown', 0, 1], ['ArrowUp', 0, -1]];
/** the real controls and what is in front of them: one person with a keyboard and a pad, or two with one of them each. `kept` = the settings of an earlier visit */
class Desk {
  C: Controls; B: Binds; pads = [gamepad(0)]; private ears: Hear[] = []; private down = new Set<string>();
  constructor(people: 1 | 2 = 1, kept: string | null = null) { ears = this.ears; const C = (this.C = new Controls()); this.B = new Binds(() => kept); C.wear(this.B.keyMap, this.B.fit(0), this.B.fit(1)); C.people = people; C.layout = 'kb+pad'; this.poll(); this.poll(); C.locked = true; C.used(); }
  fire(type: string, code: string, o: object = {}) { const e = { code, repeat: false, ctrlKey: false, metaKey: false, altKey: false, kept: false, preventDefault() { this.kept = true; }, ...o }; for (const [t, f] of this.ears) if (t === type) f(e); return e; }
  key(code: string, on: boolean) { if (on === this.down.has(code)) return; if (on) this.down.add(code); else this.down.delete(code); this.fire(on ? 'keydown' : 'keyup', code); }
  hold(dev: Dev, slot: Slot, on: boolean) { const k = this.B.key(dev, slot); if (dev === 'kb') this.key(k, on); else Object.assign(this.pads[0].buttons[+k], { pressed: on, value: +on }); }
  /** an arrow `deg` degrees off the way to the right, 90 = towards the camera */
  go(dev: Dev, deg: number | null) { const x = deg === null ? 0 : Math.cos(deg * DEG), z = deg === null ? 0 : Math.sin(deg * DEG); if (dev === 'pad') { this.pads[0].axes[0] = x; this.pads[0].axes[1] = z; } else for (const [k, a, b] of ARROWS) this.key(k, x * a + z * b > 0.38); }
  poll() { plugged = this.pads; this.C.poll(DT); }
  get hands() { return this.C.people > 1 ? this.C.seats.map((s) => s.I) : this.C.I; }
}

// ------------------------------------------------------------------ the match
/** somebody has let it run: who, for whom, and what became of it */
interface Let {
  by: Pl; to: Pl; tick: number; /** where he stood, the way the ball rolled and its pace */ x: number; z: number; ux: number; uz: number; pace: number; /** metres he has stepped aside until it was past him */ step: number;
  /** nearest the ball has come to the middle of him */ near: number; /** who had it next */ got: Pl | null; /** he has had something to do with the ball all the same */ foot: boolean; over: boolean;
}
/** a match played through the desk. Watches from outside: whom the ball is for, whether it rolls as a ball does by itself, how he moves */
class Game {
  s: Sim; d: Desk; lets: Let[] = []; kicks: { p: Pl; tick: number }[] = []; E: Ev[] = []; /** the referee is not to stand in the way of the ball */ empty = false; /** of everything that has happened so far */ print = 0;
  /** furthest a free ball has been from where turf and air alone would have taken it */ odd = 0; /** hardest he has been pushed about while he stepped aside, m/s2, and turned, rad/s */ jerk = 0; whirl = 0;
  constructor(s: Sim, d: Desk) { this.s = s; this.d = d; }
  step() {
    const { s, d } = this, b = s.ball, to = b.target, last = b.last, free = !b.owner && s.phase === 'play', q = s.ghost(), L = this.lets.at(-1), p = L && !L.over ? L.by : null, was = p && [p.vx, p.vz, p.face]; s.fly(q, 1 / 120, false); s.fly(q, 1 / 120, false);
    if (this.empty) s.refs[0].x = -F.HX - 20; d.poll(); s.step(DT, d.hands); d.C.used(); this.E = s.events.splice(0); for (const e of this.E) { if (e.e === 'kick') this.kicks.push({ p: e.p, tick: s.tick }); if (p && L && (e.e === 'touch' || e.e === 'trap' || e.e === 'kick') && e.p === p) L.foot = true; }
    /* he may have been the last on the ball already, after a dropped ball: then his own kick changes the target and not `last`, and that is a pass */ const own = this.E.some((e) => e.e === 'kick' && e.p === to);
    if (free && to && b.target && b.target !== to && b.last === last && !b.owner && !own) { const v = hyp(b.vx, b.vz); this.lets.push({ by: to, to: b.target, tick: s.tick, x: to.x, z: to.z, ux: b.vx / v, uz: b.vz / v, pace: v, step: 0, near: 9, got: null, foot: false, over: false }); }
    const N = this.lets.at(-1); if (N && !N.over) this.watch(N, last, q);
    if (p && was && p.state === 'move') { this.jerk = Math.max(this.jerk, hyp(p.vx - was[0], p.vz - was[1]) / DT); this.whirl = Math.max(this.whirl, Math.abs(wrap(p.face - was[2])) / DT); }
    let h = this.print; const add = (v: number) => { h = Math.imul(h ^ Math.round(v * 1e6), 16777619) >>> 0; }; for (const v of [s.rng.s, b.x, b.y, b.z, b.vx, b.vz, b.target?.id ?? -1, b.owner?.id ?? -1, s.charge, s.score[0], s.score[1]]) add(v); for (const c of s.people.all) add(c.man.id); for (const p of s.ps) for (const v of [p.x, p.z, p.vx, p.vz, p.face, p.t, p.cool]) add(v); this.print = h;
  }
  private watch(N: Let, last: Pl | null, q: { x: number; y: number; z: number; vx: number; vz: number }) {
    const s = this.s, b = s.ball, p = N.by; if (b.owner || b.last !== last || s.phase !== 'play') { N.over = true; N.got = b.owner ?? (b.last !== last ? b.last : null); if (N.got === p) N.foot = true; return; }
    N.near = Math.min(N.near, hyp(b.x - p.x, b.z - p.z)); if ((p.x - b.x) * N.ux + (p.z - b.z) * N.uz > -0.5) N.step = Math.max(N.step, Math.abs((p.x - N.x) * N.uz - (p.z - N.z) * N.ux)); this.odd = Math.max(this.odd, hyp(b.x - q.x, b.y - q.y, b.z - q.z), hyp(b.vx - q.vx, b.vz - q.vz));
  }
}
interface Scene {
  dev?: Dev; seed?: number; /** the way we attack */ dir?: 1 | -1; /** the way the pass goes, degrees, and the man who is to let it run */ deg?: number; at?: [number, number]; /** metres from the passer to him and on to the man behind, who stands so far to the side */ gap?: number; back?: number | null; lat?: number;
  /** the button it is played with, the steps it is held, and the steps before it goes down */ slot?: Slot; hold?: number; lead?: number; /** steps after it was let go at which R goes down */ press?: readonly number[]; /** the arrow from then on */ arrow?: number | null; /** the man behind stands still until the ball is meant for him */ calm?: boolean;
  begin?: (g: Game) => void; /** anything else, `t` = steps since the pass button was let go */ more?: (g: Game, t: number) => void;
}
const A = 7, P = 8, Q = 9;
/** An empty pitch: 7 has the ball, 8 stands in front of him, 9 behind that one. Everybody else has gone, but for two of either side at their corner flags: nobody is offside */
function set(o: Scene, seats: readonly Side[] = [0]): Game {
  const s = new Sim({ half: 6000, difficulty: 0.76, seed: o.seed ?? 11, human: true, seats }, [0.8, 0.8]), g = new Game(s, new Desk(seats.length as 1 | 2)), d = o.dir ?? 1; g.empty = true; s.dir = [d, -d]; s.set = null; s.setPhase('play'); s.sinceKick = 1;
  for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx; q.x = -s.dir[q.team] * 49; q.z = 0; q.think = 1e9; } for (const t of [0, 1] as const) for (const i of [1, 4]) put(g, t, i, -s.dir[t] * 48.5, i === 1 ? -31 : 31).cool = 1e9;
  const [x, z] = o.at ?? [0, 0], a = (o.deg ?? 0) * DEG, ux = Math.cos(a), uz = Math.sin(a), gap = o.gap ?? 14, back = o.back === undefined ? 8 : o.back, lat = o.lat ?? 0, me = put(g, 0, A, x - ux * gap, z - uz * gap, a); put(g, 0, P, x, z, a + Math.PI); if (back !== null) put(g, 0, Q, x + ux * back - uz * lat, z + uz * back + ux * lat, a + Math.PI);
  s.putBall(me.x + ux * 0.5, me.z + uz * 0.5); s.ball.lastTeam = 0; s.gain(me); s.me.man = me; s.now = 5; o.begin?.(g); return g;
}
function put(g: Game, t: Side, idx: number, x: number, z: number, a = 0) { const p = g.s.ps[t * 11 + idx], plan = g.s.plan[p.id]; Object.assign(p, { off: false, x, z, vx: 0, vz: 0, face: Math.PI / 2 - a, cool: 0 }); plan.x = x; plan.z = z; plan.run = false; return p; }
/** 7 plays it to 8, and whatever is asked for happens on the way. Goes on for `n` steps, returns the fingerprint of every one of them */
function play(o: Scene, n = 170): { g: Game; trail: number[] } {
  const g = set(o), { d } = g, dev = o.dev ?? 'kb', trail: number[] = [], wait = man(g, Q), { x, z } = wait;
  for (let t = -(o.hold ?? 6) - (o.lead ?? 0), end = t + n; t < end; t++) {
    if (o.calm && g.s.ball.target !== wait && g.s.ball.owner !== wait) Object.assign(wait, { x, z, vx: 0, vz: 0 });
    const on = t >= -(o.hold ?? 6); d.go(dev, !on ? null : t <= 0 ? o.deg ?? 0 : o.arrow ?? null); d.hold(dev, o.slot ?? 'pass', on && t < 0); d.hold(dev, 'dummy', !!o.press?.some((p) => t >= p && t < p + 3)); o.more?.(g, t); g.step(); trail.push(g.print);
  }
  return { g, trail };
}
const man = (g: Game, idx: number, t: Side = 0) => g.s.ps[t * 11 + idx], who = (p: Pl | null | undefined) => (p ? (p.team ? 'r' : '') + p.idx : '-');
/** it went as it should: 8 has let it run once, has not touched it, 9 had it next and is the one we play */
const good = (g: Game) => { const L = g.lets[0]; return g.lets.length === 1 && L.by === man(g, P) && L.to === man(g, Q) && L.got === L.to && !L.foot && g.odd < 1e-9; };
/** the first step in which two matches differ, -1 = none */
const differ = (a: number[], b: number[]) => a.findIndex((v, i) => v !== b[i]);

// ------------------------------------------------------------------
head('1. TUŞLAR, ESKİ AYARLAR, ESKİ KAYITLAR');
{
  const OLD = { kb: { pass: 'KeyS', through: 'KeyW', shoot: 'KeyD', lob: 'KeyA', change: 'KeyQ', sprint: 'KeyE' }, pad: { pass: '0', shoot: '2', lob: '3', change: '4', sprint: '5' } } as Record<Dev, Partial<Record<Slot, string>>>, kept = (o: object) => new Binds(() => JSON.stringify({ v: 1, ...o }));
  const fits = (B: Binds, want: typeof OLD) => DEVS.every((d) => (Object.keys(want[d]) as Slot[]).every((s) => B.of(d, s) === want[d][s])), whole = (B: Binds) => DEVS.every((d) => new Set(slots(d).map((s) => B.of(d, s))).size === slots(d).length && slots(d).every((s) => !refusal(d, B.of(d, s))));
  const B = new Binds(), { KeyR, ...keys } = KEYS, { 11: r3, ...pads } = PAD; check('R ve R3 yeni, öteki tuşların anlamı aynı', same([KeyR, r3], [['dummy'], ['dummy']]) && B.of('kb', 'dummy') === 'KeyR' && B.of('pad', 'dummy') === '11' && fits(B, OLD) && Object.keys(keys).length === 13 && Object.keys(pads).length === 12 && ![...Object.values(keys), ...Object.values(pads)].flat().includes('dummy'));
  check('kayıttaki tuş sırası korunur, yenisi sonda', BTNS.slice(0, 7).join() === 'pass,through,shoot,lob,tackle,slide,change' && BTNS[7] === 'dummy' && BTNS.length === 8);
  const own = { kb: { pass: 'KeyJ', through: 'KeyK', shoot: 'Space', lob: 'KeyI', change: 'KeyU', sprint: 'ShiftLeft' }, pad: { pass: '1', shoot: '7', lob: '3', change: '6', sprint: '10' } } as typeof OLD; check('eski ayarlar olduğu gibi açılır, yeni eylem R ve R3', [OLD, own].every((w) => { const b = kept(w); return fits(b, w) && whole(b) && b.of('kb', 'dummy') === 'KeyR' && b.of('pad', 'dummy') === '11'; }));
  const busy = { kb: { ...OLD.kb, shoot: 'KeyR' }, pad: { ...OLD.pad, sprint: '11' } }, C = kept(busy); check("R'yi ya da R3'ü önceden başka işe vermiş olan onu korur, yeni eylem boş tuşa düşer", fits(C, busy) && whole(C) && C.of('kb', 'dummy') === 'KeyD' && C.of('pad', 'dummy') === '5', `${C.of('kb', 'dummy')} / ${C.of('pad', 'dummy')}`);
  let text = '', wrong = 0; const D = new Binds((v) => (v === undefined ? text || null : (text = v))), R = new Rng(3); D.choose('pad', 'modern'); for (let i = 0; i < 3000; i++) { const d = R.pick(DEVS); D.put(d, R.pick(slots(d)), R.pick(d === 'kb' ? ['KeyR', 'KeyS', 'KeyT', 'Space', 'KeyD', 'KeyE', 'KeyG'] : ['0', '1', '2', '4', '5', '10', '11'])); if (!whole(D) || (i % 50 === 0 && !same(new Binds(() => text).keyMap, D.keyMap))) wrong++; } check('F2 düzeni: yeni eylem de taşınır, takas edilir, saklanır', !wrong && refusal('kb', 'KeyR') === '' && refusal('pad', '11') === ''); D.reset('kb'); D.reset('pad'); check('fabrika ayarı R ve R3', D.of('kb', 'dummy') === 'KeyR' && D.key('pad', 'dummy') === '11');
  const d = new Desk(), web = d.fire('keydown', 'KeyR', { ctrlKey: true }); d.poll(); const quiet = !d.C.I.dummy.down && !web.kept; let edges = 0; for (let i = 0; i < 40; i++) { d.fire('keydown', 'KeyR', { repeat: i > 0 }); d.poll(); if (d.C.I.dummy.pressed) edges++; d.C.used(); } check('Ctrl+R tarayıcının, basılı tutulan R tek basış', quiet && edges === 1 && d.C.I.dummy.down);
}
{ // a recording of it: the old bits where they were, the new one after them
  const rec = new Recorder(), club = { name: 'A', short: 'A', kit: { shirt: '#fff', number: '#000' }, gk: { shirt: '#fff', number: '#000' }, players: Array.from({ length: 11 }, (_, i) => 'O' + i) }, { g } = play({ press: [12], more: (g) => { if (g.s.tick > 1) rec.step(g.s, g.d.hands); } }, 90), f = rec.take(g.s, 0, { teams: [club, club], nums: Array.from({ length: 11 }, (_, i) => i + 1), mode: 'quick', together: 'single', sky: 0, time: 'night', scene: 'live' } as unknown as Extra)!, down = new Set(Array.from({ length: f.head.rows }, (_, r) => f.v(r, 's0.down'))); check('maç kaydı: pas 1. bit, bırakma 8. bit', f.head.keys.join() === BTNS.join() && down.has(1) && down.has(128) && [...down].every((v) => v === 0 || v === 1 || v === 128), [...down].join(' '));
}

// ------------------------------------------------------------------
head('2. OYNANIR');
{
  const rows: [string, Scene][] = [['sağa, klavye', {}], ['sola, klavye', { deg: 180, dir: -1 }], ['sağa, kumanda', { dev: 'pad' }], ['sola, kumanda', { deg: 180, dir: -1, dev: 'pad' }], ['kendi kalesine doğru', { deg: 180 }], ['yakın çizgi boyunca', { at: [0, F.HZ - 0.8] }], ['uzak çizgi boyunca', { at: [0, 0.8 - F.HZ], deg: 180 }], ['yakın çizgiye doğru', { at: [0, F.HZ - 7], deg: 90, back: 5 }], ['kısa pas', { gap: 10, back: 5 }], ['uzun pas', { gap: 24, hold: 24, back: 10 }], ['arkadaki solda', { lat: 3 }], ['arkadaki sağda', { lat: -3 }]], bads: string[] = [];
  console.log('  durum                 top m/s   adım m  topa en yakın m  bıraktı -> aldı  oynanan');
  for (const [name, o] of rows) { const plain = play(o).g, { g } = play({ ...o, press: [14] }), L = g.lets[0]; if (!good(g) || g.s.ctrl !== man(g, Q) || plain.lets.length || plain.s.ball.owner !== man(plain, P)) bads.push(name); console.log(`  ${name.padEnd(21)} ${(L?.pace ?? 0).toFixed(1).padStart(7)} ${(L?.step ?? 0).toFixed(2).padStart(8)} ${(L?.near ?? 0).toFixed(2).padStart(16)}  ${`${who(L?.by)} -> ${who(L?.got)}`.padStart(15)}  ${who(g.s.ctrl).padStart(7)}`); }
  check('her durumda 8 dokunmaz, 9 alır ve onu oynarız; tuşsuz hep 8 alır', !bads.length, bads.join(', ') || `${rows.length} durum`);
  let n = 0, ok = 0; const odd: string[] = []; for (const dir of [1, -1] as const) for (let deg = 0; deg < 360; deg += 45) for (const dev of DEVS) { const { g } = play({ deg, dir, dev, press: [12] }); n++; if (good(g)) ok++; else odd.push(`${dev} ${deg}/${dir}`); } check('sekiz yön, iki hücum yönü, iki cihaz', ok === n, `${ok}/${n} ${odd.join(' ')}`);
}
{ // when to press: from just before the ball is struck until he cannot get out of its way any more
  const reach = (o: Scene) => {
    const plain = set(o), hold = o.hold ?? 6; let struck = 0, there = 0, near = 9; for (let t = -hold; t < 164 && !there; t++) { plain.d.go('kb', t <= 0 ? 0 : null); plain.d.hold('kb', 'pass', t < 0); plain.step(); if (!struck && plain.kicks.length) struck = t; if (plain.s.ball.owner === man(plain, P)) there = t; }
    const span = Array.from({ length: there + 60 }, (_, i) => i - 50).filter((t) => { const { g } = play({ ...o, lead: 60, press: [t] }, 224 + hold), ok = good(g); if (ok) near = Math.min(near, g.lets[0].near); return ok; }), lo = span[0], hi = span.at(-1)!; return { struck, there, lo, hi, near, whole: span.length === hi - lo + 1 };
  };
  const { struck, there, lo, hi, whole } = reach({}); console.log(`  pas tuşu bırakıldıktan ${struck} adım sonra vurulur, ${there} adım sonra gelir; R ${lo}. adımdan ${hi}. adıma kadar geçerli`);
  check('vuruştan az önce de, yolda da basılabilir, arada boşluk yok', whole && struck - lo >= 27, `vuruştan ${((struck - lo) * DT).toFixed(2)} s önce`); check('gelmesine yarım saniyeden az kala bile yeter', there - hi <= 24, `son an ${((there - hi) * DT).toFixed(2)} s kala`);
  const wet = (g: Game) => { g.s.wet = 1; }, rows: [string, Scene][] = [['kısa', { gap: 10, hold: 3, back: 5 }], ['uzun, sert', { gap: 24, hold: 24, back: 10 }], ['ıslak', { begin: wet }], ['ıslak, uzun, sert', { gap: 24, hold: 24, back: 10, begin: wet }]], spans = rows.map(([name, o]) => ({ name, ...reach(o) }));
  check('geç basış her pas hızında işler, son anda bile bedeninden geçmez', spans.every((r) => r.whole && r.there - r.hi <= 24 && r.near > 0.36), spans.map((r) => `${r.name} ${((r.there - r.hi) * DT).toFixed(2)} s, ${r.near.toFixed(2)} m`).join('; '));
}
{ // on the run, anywhere, any moment
  const R = new Rng(17), near: number[] = [], step: number[] = []; let meant = 0, done = 0, got = 0, foot = 0, free = 0, jerk = 0, whirl = 0, twice = 0;
  for (let i = 0; i < 600; i++) {
    const dev = R.pick(DEVS), o: Scene = { dev, calm: true, seed: 100 + i, dir: R.pick([1, -1] as const), deg: R.int(0, 7) * 45, at: [R.range(-18, 18), R.range(-12, 12)], gap: R.range(10, 20), back: R.range(4, 11), lat: R.range(-2.5, 2.5), hold: R.int(3, 24), arrow: R.chance(0.6) ? R.int(0, 7) * 45 : null, press: [R.int(-2, 14)] }, run = R.chance(0.4); let first: Pl | null = null;
    const { g } = play({ ...o, more: (g) => { g.d.hold(dev, 'sprint', run); if (g.kicks.length) first ??= g.s.ball.target; } }), L = g.lets[0]; if (first !== man(g, P)) continue; /* a long bar means the man behind to begin with */ meant++; if (!L) continue;
    done++; near.push(L.near); step.push(L.step); if (L.got === L.to) got++; if (L.foot) foot++; if (g.lets.length > 1) twice++; free = Math.max(free, g.odd); jerk = Math.max(jerk, g.jerk); whirl = Math.max(whirl, g.whirl);
  }
  near.sort((a, b) => a - b); step.sort((a, b) => a - b); check('ona gelen değişik pasların çoğunda olur, olmayınca kendi alır', meant > 300 && done > meant * 0.85, `${meant} pasın ${done} tanesi`); check('bıraktığını hemen hep arkadaki alır', got > done * 0.95, `${got}/${done}`); check('hiçbirinde ayağı değmez, top bedeninden geçmez, bir pas bir kez bırakılır', !foot && !twice && near[0] > 0.36, `en yakın ${near[0].toFixed(2)} m, orta ${near[near.length >> 1].toFixed(2)} m`);
  check('top yalnız kendi yolunda yuvarlanır', free < 1e-9, `en büyük sapma ${free.toExponential(1)}`); check('kısa bir adım, bacakla atılır: ivme ve dönüş sınırlı', step[step.length >> 1] < 1 && step.at(-1)! < 2.5 && jerk < 40 && whirl < 11.2, `orta ${step[step.length >> 1].toFixed(2)} m, en uzun ${step.at(-1)!.toFixed(2)} m, ${jerk.toFixed(0)} m/s², ${whirl.toFixed(1)} rad/s`);
}

// ------------------------------------------------------------------
head('3. RAKİP');
{
  const foe = (x: number, z: number) => (g: Game) => { put(g, 1, 6, x, z, Math.PI); }, R = new Rng(8); let won = 0, let2 = 0, n = 0, wrong = 0; for (let i = 0; i < 240; i++) { const g = play({ seed: 300 + i, press: [14], back: 9, begin: foe(R.range(2, 14), R.range(-7, 7)) }).g, L = g.lets[0]; n++; if (!L) continue; let2++; if (L.got?.team === 1) won++; if (g.odd > 1e-9 || L.foot) wrong++; }
  check('bağışıklık yok: yakındaki rakip bırakılan topu bazen alır, bazen alamaz', !wrong && won > n * 0.1 && let2 - won > n * 0.1, `${n} pas, ${let2} bırakma, ${won} rakibe`);
  { // one of them at either side of him, on the way he would step
    const R = new Rng(31), near: number[] = []; let n = 0, lost = 0, foot = 0, free = 0; for (let i = 0; i < 400; i++) { const spots = [-1, 1].map((side) => [R.range(0, 6), side * R.range(1.5, 8)]), { g } = play({ seed: 900 + i, press: [14], back: R.range(2.5, 5), begin: (g) => spots.forEach(([x, z], k) => put(g, 1, 6 + k, x, z, Math.PI)) }), L = g.lets[0]; n++; if (!L) continue; near.push(L.near); if (L.got?.team === 1) lost++; if (L.foot) foot++; free = Math.max(free, g.odd); }
    near.sort((a, b) => a - b); check('dar alanda yer yoksa bırakmaz, bırakırsa top bedeninden geçmez, rakip yine alabilir', near.length > n * 0.1 && near.length < n * 0.9 && lost > 0 && !foot && free < 1e-9 && near[0] > 0.36, `${n} pas, ${near.length} bırakma, ${lost} rakibe, en yakın ${near[0]?.toFixed(2)} m`);
  }
  for (const [name, o] of [['rakip topa ondan önce varıyorsa bırakmaz', { begin: foe(-3, 0.4) }], ['arkasındaki boşlukta rakip bekliyorsa bırakmaz', { back: 11, begin: foe(4, 0.3) }]] as [string, Scene][]) { const a = play(o), b = play({ ...o, press: [14] }); check(name, !b.g.lets.length && differ(a.trail, b.trail) < 0); }
}

// ------------------------------------------------------------------
head('4. YAN ETKİ YOK  (aynı maç R ile ve R olmadan, her adım karşılaştırılır)');
{
  const alike = (name: string, o: Scene, press: readonly number[], n = 170) => { const out = DEVS.map((dev) => { const a = play({ ...o, dev }, n), b = play({ ...o, dev, press }, n); return b.g.lets.length ? `${dev} bıraktı` : differ(a.trail, b.trail) < 0 ? '' : `${dev} ${differ(a.trail, b.trail)}. adımda ayrıldı`; }).filter(Boolean); check(name, !out.length, out.join(', ')); }, often = Array.from({ length: 28 }, (_, i) => i * 6 - 4);
  alike('arkada kimse yok', { back: null }, often); alike('arkadaki yanda duruyor', { back: 1, lat: 9 }, often); alike('arkadaki çok dibinde', { back: 1.5, more: (g) => { if (!g.s.ball.owner) Object.assign(man(g, Q), { x: man(g, P).x + 1.5, z: man(g, P).z }); } }, often); alike('arkadaki ofsaytta', { at: [38, 0], back: 6, begin: (g) => { for (const i of [1, 4]) put(g, 1, i, 40, i === 1 ? -20 : 20).cool = 1e9; } }, often);
  alike('arkada yalnız kaleci var', { deg: 180, at: [-38, 0], back: null, begin: (g) => { Object.assign(g.s.gk(0), { x: -46, z: 0 }); } }, often); alike('çok geç', {}, [56, 62, 70, 90]); alike('çok erken: pastan bir saniye önce', { lead: 80 }, [-66], 250); alike('havadan gelen top', { slot: 'lob', gap: 26, hold: 20 }, [10, 20, 30]);
  for (const [slot, name] of [['pass', 'pas'], ['shoot', 'şut']] as const) for (const later of [false, true]) for (const dev of DEVS) { // the button that waits for the ball comes first, before R and after it
    const o: Scene = { dev, at: [22, 0], more: (g, t) => { if (t >= 0) { const at = later ? 16 : 10; g.d.hold(dev, slot, t >= at && t < at + 8); } } }, a = play(o), b = play({ ...o, press: [later ? 11 : 22] }); check(`${later ? "R'den hemen sonra" : 'önceden'} basılmış ${name} oynanır, ${dev === 'kb' ? 'klavye' : 'kumanda'}`, differ(a.trail, b.trail) < 0 && !b.g.lets.length && b.g.kicks.length > 1 && b.g.kicks[1].p === man(b.g, P), b.g.kicks.map((k) => who(k.p)).join(' > '));
  }
  const once = play({ press: [12] }), again = play({ press: [12] }), many = play({ press: Array.from({ length: 40 }, (_, i) => 12 + i * 4) }), held = play({ more: (g, t) => { if (t >= 12) { g.d.key('KeyR', true); g.d.fire('keydown', 'KeyR', { repeat: true }); } } }); check('tuşa defalarca basmak da basılı tutmak da bir basışla aynı', good(once.g) && [again, many, held].every((x) => good(x.g) && differ(once.trail, x.trail) < 0));
}
/** how they play: the usual way, or one of STYLES. `wet` = the ball runs further, `sprint` = the key is held for good (1), never (-1) or now and then (0) */
interface Card { formations?: Config['formations']; style?: Style; wet?: number; sprint?: -1 | 0 | 1 }
/** somebody who plays a whole match on the keyboard. `passes` = he also passes; `R` = his finger on R, asked in every step */
function match(seed: number, passes: boolean, R: ((s: Sim, r: Rng) => boolean) | null, look?: (g: Game) => void, { wet = 0, sprint = 0, ...sides }: Card = {}): { g: Game; trail: number[]; presses: number } {
  const s = new Sim({ half: 60, difficulty: [0.45, 0.76, 0.95][seed % 3], seed, human: true, ...sides }, [0.8, 0.82]), g = new Game(s, new Desk()), d = g.d, r = new Rng(seed * 3 + 1), own = new Rng(seed + 77), trail: number[] = []; let slot: Slot | '' = '', left = 0, wait = 30, on = false, presses = 0; s.wet = wet; s.setPhase('kickoff');
  for (let i = 0; i < 60 * 400 && s.phase !== 'full' && !s.so; i++) {
    const p = s.ctrl, b = s.ball, mine = b.owner === p, taker = s.set?.taker === p && s.phase !== 'play', gx = s.goalX(0), x = mine || taker ? gx - p.x : b.x + b.vx * 0.25 - p.x, z = mine || taker ? -p.z * 0.4 : b.z + b.vz * 0.25 - p.z, near = hyp(gx - p.x, p.z);
    if (i % 10 === 0) { d.go('kb', hyp(x, z) > 0.5 ? Math.round(Math.atan2(z, x) / DEG / 45 + (mine && r.chance(0.3) ? r.pick([-1, 1]) : 0)) * 45 : null); d.hold('kb', 'sprint', sprint ? sprint > 0 : Math.sin(i * 0.02) > 0); }
    if (--left < 0 && slot) { d.hold('kb', slot, false); slot = ''; } if (!slot && --wait < 0) { slot = taker ? (s.set!.kind === 'penalty' || !passes ? 'shoot' : 'pass') : mine ? (near < 24 ? 'shoot' : passes ? r.pick(['pass', 'pass', 'pass', 'through', 'change'] as const) : r.pick(['change', 'shoot'] as const)) : b.owner?.team === 1 && hyp(x, z) < 3 ? r.pick(['shoot', 'lob'] as const) : r.chance(0.02) ? 'change' : ''; if (slot) { d.hold('kb', slot, true); left = r.int(3, 22); wait = left + r.int(12, 60); } }
    const want = !!R?.(s, own) && !on; if (want) presses++; on = want; d.hold('kb', 'dummy', on); g.step(); trail.push(g.print); look?.(g); if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  }
  return { g, trail, presses };
}
/** what the picture is made of in one step, by name */
const state = (s: Sim): Record<string, unknown> => { const b = s.ball; return { zar: s.rng.s, top: [b.x, b.y, b.z, b.vx, b.vy, b.vz], hedef: who(b.target), sahip: who(b.owner), oynanan: s.people.all.map((c) => who(c.man)), güç: s.charge, skor: [...s.score], ...Object.fromEntries(s.ps.map((p) => [who(p), [p.x, p.z, p.vx, p.vz, p.face, p.t, p.cool]])) }; };
/** what has come apart first between a match without R and the same one with it: plays both of them again up to there */
function parted(seed: number, passes: boolean, R: (s: Sim, r: Rng) => boolean, a: number[], b: number[]): string {
  const i = differ(a, b), at = i < 0 ? Math.min(a.length, b.length) - 1 : i; let when = ''; const look = (R: ((s: Sim, r: Rng) => boolean) | null) => { let n = 0, out: Record<string, unknown> = {}; match(seed, passes, R, ({ s }) => { if (n++ === at) { out = state(s); when = s.set?.kind ?? s.phase; } }); return out; }, x = look(null), y = look(R), odd = Object.keys(x).filter((k) => !same(x[k], y[k]));
  return `maç ${seed}, adım ${at}, ${when}, süre ${a.length}/${b.length}: ${odd.slice(0, 4).map((k) => `${k} ${JSON.stringify(x[k])} -> ${JSON.stringify(y[k])}`).join(', ')}`;
}
{ // six matches, and more of them until everything has been seen in which R means nothing
  const seen = new Set<string>(), missing = () => ['savunma', 'throwin', 'goalkick', 'kickoff'].filter((k) => !seen.has(k)), away = (s: Sim) => { const on = s.phase !== 'play' || (s.ball.owner ?? s.ball.last)?.team === 1; if (on) { seen.add(s.set?.kind ?? s.phase); if (s.phase === 'play') seen.add('savunma'); } return on; }; let n = 0, presses = 0, apart = 0, lets = 0, first = '';
  for (; n < 6 || (n < 40 && (presses <= 2000 || missing().length)); n++) { const a = match(40 + n, true, null), b = match(40 + n, true, away); presses += b.presses; lets += b.g.lets.length; if (differ(a.trail, b.trail) >= 0 || a.trail.length !== b.trail.length) { apart++; first ||= parted(40 + n, true, away, a.trail, b.trail); } }
  check('savunmada ve duran toplarda: maç adım adım aynı', apart === 0 && lets === 0 && presses > 2000 && !missing().length, `${n} maç, ${presses} basış: ${[...seen].join(' ')}${missing().length ? `; görülmedi: ${missing().join(' ')}` : ''}${apart || lets ? `; ${apart} maç ayrıldı, ${lets} bırakma; ${first}` : ''}`);
  let tricks = 0, shots = 0, slides = 0, k = 0, off = 0, runs = 0; for (let m = 0; m < 6; m++) { const a = match(60 + m, false, null), b = match(60 + m, false, () => true, (g) => { for (const e of g.E) if (e.e === 'trick') tricks++; else if (e.e === 'kick' && e.kind === 'shot') shots++; else if (e.e === 'slide') slides++; if (g.s.ctrl.run && g.s.ball.owner === g.s.ctrl) runs++; }), at = b.g.lets[0]?.tick ?? 1e9, i = differ(a.trail, b.trail); k += b.presses; if (i >= 0 && i < at - 1) off++; }
  check('çalım, depar, şut ve müdahale sürerken: maç adım adım aynı', off === 0 && tricks > 10 && shots > 10 && slides > 3 && runs > 500, `${k} basış, ${tricks} çalım, ${shots} şut, ${slides} kayma, ${runs} kare depar`);
}

// ------------------------------------------------------------------
head('5. İKİ KİŞİ');
{
  /** the first person has the keyboard, the second one the pad */
  const duo = (seats: readonly Side[], begin: (g: Game) => void, each: (g: Game, i: number) => void) => { const g = set({}, seats); begin(g); let twice = 0; for (let i = 0; i < 170; i++) { each(g, i); g.step(); if (g.s.people.all[0].man === g.s.people.all[1].man) twice++; } return { g, twice, a: g.s.people.all[0], b: g.s.people.all[1] }; };
  const pass = (g: Game, i: number) => { g.d.go('kb', i <= 6 ? 0 : null); g.d.hold('kb', 'pass', i < 6); }, r3 = (g: Game, i: number) => g.d.hold('pad', 'dummy', i >= 26 && i < 29), r = (g: Game, i: number) => g.d.hold('kb', 'dummy', i >= 26 && i < 29), mates = (g: Game) => { g.s.people.all[0].man = man(g, A); g.s.people.all[1].man = man(g, P); };
  { const { g, a, b, twice } = duo([0, 0], mates, (g, i) => { pass(g, i); r3(g, i); }); check('aynı takım: ikinci kişi bırakır, arkadaki boş adam onun olur, birinci kişi kendi adamında kalır', good(g) && a.man === man(g, A) && b.man === man(g, Q) && !twice, `P1 ${who(a.man)}, P2 ${who(b.man)}`); }
  { const { g, a, b } = duo([0, 0], mates, (g, i) => { pass(g, i); r(g, i); }); check("pası verenin R'si ötekinin adamına bıraktırmaz", !g.lets.length && g.s.ball.owner === man(g, P) && a.man === man(g, A) && b.man === man(g, P)); }
  { // whoever has passed goes over to 9 with the change button while the ball is on its way
    const { g, a, b, twice } = duo([0, 0], mates, (g, i) => { pass(g, i); if (i > 14) g.d.go('kb', i < 22 ? 0 : null); g.d.hold('kb', 'change', i >= 17 && i < 20); r3(g, i); }); check('arkadaki öteki kişinin adamıysa onda kalır, kimse yer değiştirmez', good(g) && a.man === man(g, Q) && b.man === man(g, P) && !twice, `P1 ${who(a.man)}, P2 ${who(b.man)}`); }
  { // against each other: the second one attacks to the left, his three stand where ours do
    const { g, a, b } = duo([0, 1], (g) => { const s = g.s; for (const i of [A, P, Q]) man(g, i).off = true; put(g, 0, 6, -30, 20); const me = put(g, 1, A, 14, 0, Math.PI); put(g, 1, P, 0, 0); put(g, 1, Q, -8, 0); s.ball.owner = null; s.putBall(13.5, 0); s.ball.lastTeam = 1; s.gain(me); s.people.all[0].man = man(g, 6); s.people.all[1].man = me; }, (g, i) => { g.d.go('pad', i <= 6 ? 180 : null); g.d.hold('pad', 'pass', i < 6); r3(g, i); r(g, i); }), L = g.lets[0]; check("karşılıklı: kumandadaki de sola doğru yapar, rakibinin R'si bir şey değiştirmez", g.lets.length === 1 && L.by === man(g, P, 1) && L.got === man(g, Q, 1) && !L.foot && b.man === man(g, Q, 1) && a.man.team === 0, `${who(L?.by)} -> ${who(L?.got)}`); }
}

// ------------------------------------------------------------------
head('6. MAÇLAR  (ona gelen pasların çoğunda R)');
/** n whole matches, all with the same limits. Returns how near the ball has come to him every time, the nearest first */
function season(n: number, seed: number, card: (m: number) => Card = () => ({})): number[] {
  let lets = 0, ours = 0, theirs = 0, out = 0, foot = 0, odd = 0, again = 0, steps = 0; const near: number[] = [], T = performance.now(); for (let m = 0; m < n; m++) {
    const { g } = match(seed + m, true, (s, r) => s.ball.target === s.ctrl && r.chance(0.2), undefined, card(m)), L = g.lets; steps += g.s.tick; lets += L.length; odd = Math.max(odd, g.odd); for (const l of L) { near.push(l.near); if (l.foot) foot++; if (!l.got) out++; else if (l.got.team) theirs++; else ours++; } L.forEach((l, i) => { if (i && !g.kicks.some((k) => k.tick > L[i - 1].tick && k.tick <= l.tick)) again++; });
  }
  near.sort((a, b) => a - b); check('gerçek maçta da olur, top daha çok bizde kalır', lets >= n && ours > theirs && theirs > 0, `${n} maç, ${lets} kez: ${ours} bizde, ${theirs} rakipte, ${out} dışarıda`); check('bir pas bir kez bırakılır, ayak değmez, top bedeninden geçmez, yalnız kendi yolunda gider', !again && !foot && odd < 1e-9 && near[0] > 0.36, `en yakın ${near[0].toFixed(2)} m, orta ${near[near.length >> 1].toFixed(2)} m, ${again} yeniden, ${foot} ayak`); console.log(`  ${steps} adım, ortalama ${((performance.now() - T) / steps).toFixed(3)} ms`);
  return near;
}
season(24, 200);
{ // every way to play, other formations, a dry and a wet pitch, legs that always, never or now and then sprint
  const FORMS = ['4-4-2', '4-3-3', '3-5-2'] as const; console.log('  zorlama: her oyun tarzı, üç diziliş, kuru ve ıslak zemin, üç koşu temposu');
  const near = season(60, 7000, (m) => ({ style: STYLES[m % STYLES.length], formations: [FORMS[m % 3], FORMS[Math.floor(m / 3) % 3]], wet: m & 1, sprint: ([0, 1, -1] as const)[Math.floor(m / 2) % 3] }));
  check('yirmide on dokuzunda hedeflenen 0.55 m açılır', near[Math.floor(near.length / 20)] >= DUMMY.CLEAR && DUMMY.CLEAR === 0.55, `${near.filter((v) => v < 0.55).length}/${near.length} daha yakın`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
