// node tools/lockstep.ts   Two machines play one match over a bad line (src/net/lockstep.ts): real Sim, real keys, pictures of their own, a line that is late, loses, repeats and mixes up.
//
// Time is made up here, so every run is the same. Each machine is what the game will be: with every picture it reads the keys, hands them over and runs the steps that are due.
import { PAD, Seat } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input } from '../src/game/types.ts';
import { rules } from '../src/match.ts';
import { decode, digest, encode, IDLE, latch, newHands, STEP } from '../src/net/frames.ts';
import { DELAY, Lockstep, LOST } from '../src/net/lockstep.ts';

const TICK = STEP * 1000;
/** seconds after which a goal and a break are over, on the clock of the match */
const PAUSE = 0.6;
const F64 = new Float64Array(1), U32 = new Uint32Array(F64.buffer);

// ------------------------------------------------------------------ the whole match in one number
/** everything that can be reached from the match, what `digest` leaves out as well */
function whole(S: Sim): number {
  let h = 0x811c9dc5; const met = new Map<object, number>(), word = (w: number) => { h = Math.imul(h ^ w, 0x01000193); h ^= h >>> 13; };
  const text = (s: string) => { for (let i = 0; i < s.length; i++) word(s.charCodeAt(i)); word(-1); };
  const read = (x: unknown) => {
    if (typeof x === 'number') { F64[0] = x; word(U32[0]); word(U32[1]); return; } if (typeof x !== 'object' || x === null) { text(typeof x === 'function' ? 'f' : String(x)); return; }
    const id = met.get(x); if (id !== undefined) { word(~id); return; } met.set(x, met.size);
    if (x instanceof Map) for (const [k, v] of x) { read(k); read(v); } else if (x instanceof Set || Array.isArray(x) || x instanceof Float64Array) for (const v of x as Iterable<unknown>) read(v); else for (const v of Object.values(x)) read(v);
  };
  read(S); return h >>> 0;
}

// ------------------------------------------------------------------ time and the line
class World {
  t = 0; private jobs: { t: number; run: () => void }[] = [];
  at(t: number, run: () => void) { const J = this.jobs; let i = J.length; while (i && J[i - 1].t > t) i--; J.splice(i, 0, { t, run }); }
  until(end: number, stop = () => false) { const J = this.jobs; while (J.length && J[0].t <= end && !stop()) { const j = J.shift()!; this.t = j.t; j.run(); } }
}
/** ms one way, what comes on top of it by chance, the share that has to be sent again (whatever comes after it waits, as WebRTC does it), the share that arrives twice */
interface Line { ms: number; jitter: number; loss: number; twice: number; /** no order at all */ mess: boolean; dead: boolean }
const line = (ms: number, jitter = 0, loss = 0, more: Partial<Line> = {}): Line => ({ ms, jitter, loss, twice: 0, mess: false, dead: false, ...more });
class Pipe {
  sent = 0; bytes = 0; longest = 0; private last = 0; private R: Rng; private w: World; private line: Line; private to: (p: string) => void;
  constructor(w: World, line: Line, seed: number, to: (p: string) => void) { this.w = w; this.line = line; this.R = new Rng(seed); this.to = to; }
  send(p: string) {
    this.sent++; this.bytes += p.length; this.longest = Math.max(this.longest, p.length); const { R, w, line: L } = this; if (L.dead) return;
    let t = w.t + L.ms + R.next() * L.jitter + (R.chance(L.loss) ? L.ms * 2 + 20 : 0); if (!L.mess) t = this.last = Math.max(t, this.last);
    const come = () => { if (!L.dead) this.to(p); }; w.at(t, come); if (R.chance(L.twice)) w.at(t + R.range(0, 1500), come);
  }
}

// ------------------------------------------------------------------ somebody with a keyboard
interface Press { key: string; at: number; ms: number }
/** what the match has made of a press: how often it was pressed and let go, for how many steps it was down, and when it came */
interface Felt { on: number; off: number; steps: number; late: number }
const KEY: Record<string, BtnName> = { KeyS: 'pass', KeyD: 'shoot', KeyW: 'through', KeyA: 'lob', KeyQ: 'change', KeyR: 'dummy' }, ARROWS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
/** He never looks at the match: keys go down and up at times of his own, in ms and not in pictures. The second person steers with a stick and has the buttons on the keyboard */
class Person {
  readonly seat = new Seat(); readonly presses: Press[]; private jobs: { t: number; run: () => void }[] = []; private n = 0; private held = new Set<string>(); private edge = new Set<string>();
  private pad: { axes: number[]; buttons: { pressed: boolean; value: number }[] } | null;
  constructor(seed: number, ms: number, stick: boolean, presses?: Press[]) {
    const R = new Rng(seed), J = this.jobs; this.seat.kb = true; this.pad = stick ? { axes: [0, 0], buttons: Object.keys(PAD).map(() => ({ pressed: false, value: 0 })) } : null;
    for (let t = 300; t < ms; t += R.range(120, 1200)) { const way = R.int(0, 8), x = R.range(-1, 1), z = R.range(-1, 1), run = R.chance(0.6); J.push({ t, run: () => this.steer(way, x, z, run) }); }
    if (!presses) { presses = []; for (let t = 500; t < ms;) { const p = { key: R.pick(Object.keys(KEY)), at: t, ms: R.chance(0.3) ? R.range(2, 12) : R.range(20, 760) }; presses.push(p); t += p.ms + R.range(70, 700); } }
    for (const p of presses) J.push({ t: p.at, run: () => this.key(p.key, true) }, { t: p.at + p.ms, run: () => this.key(p.key, false) }); this.presses = presses; J.sort((a, b) => a.t - b.t);
  }
  private key(k: string, on: boolean) { if (!on) this.held.delete(k); else if (!this.held.has(k)) { this.held.add(k); this.edge.add(k); } }
  private steer(way: number, x: number, z: number, run: boolean) { this.key('KeyE', run); if (this.pad) { this.pad.axes = way < 8 ? [x, z] : [0, 0]; return; } ARROWS.forEach((k, i) => this.key(k, way < 8 && (way >> 1 === i || (way % 2 === 1 && ((way >> 1) + 1) % 4 === i)))); }
  /** `Controls.poll` for one */
  poll(now: number, dt: number): Input { while (this.n < this.jobs.length && this.jobs[this.n].t <= now) this.jobs[this.n++].run(); this.seat.read(dt, this.held, this.edge, (this.pad ?? undefined) as unknown as Gamepad, null); this.edge.clear(); return this.seat.I; }
  /** `Controls.used` */
  used() { for (const k of BTNS) this.seat.I[k].pressed = this.seat.I[k].released = false; }
}

// ------------------------------------------------------------------ one machine
const match = (seed: number, half: number) => {
  const home = seed % 5, away = (home + 2) % 5, S = new Sim({ ...rules({ cup: false, home, away, people: 'versus', half, sky: 0, time: 'night', draw: 'pens', level: 1, d: 0 }), seed, human: true }, [0.8, 0.82]); S.wet = seed & 1; S.setPhase('kickoff'); return S;
};
/** goals and breaks, on the clock of the match */
const drive = (S: Sim) => { S.events.length = 0; if (S.phase === 'goal' && S.phaseT > PAUSE) S.afterGoal(S.lastGoal === 0 ? 1 : 0); else if (S.phase === 'half' && S.phaseT > PAUSE) S.nextHalf(); };
const written = (I: Input) => { const h = newHands(); latch(h, I); return encode(h); };

class Machine {
  readonly S: Sim; readonly net: Lockstep; readonly who: Person; readonly hz: number; acc = 0; asleep = false; scenes: boolean; /** lays hands on the match before a step */ tap: ((S: Sim, tick: number) => void) | null = null;
  /** what every step was given, both seats; the whole match every 15 steps; the delay in every step; the step at every picture */ given: string[] = []; whole: number[] = []; delays: number[] = []; steps: [number, number][] = [];
  felt: Felt[]; seen: Record<string, number> = {}; /** pictures without the step that was due, and when */ waits: number[] = []; /** steps in one picture */ most = 0;
  private last = -1; private scene = 0; private R: Rng; private next: number[] = []; private now: (Felt | null)[] = BTNS.map(() => null); private lastPhase = '';
  constructor(S: Sim, net: Lockstep, who: Person, hz: number, scenes: boolean, seed: number) { this.S = S; this.net = net; this.who = who; this.hz = hz; this.scenes = scenes; this.R = new Rng(seed); this.felt = who.presses.map(() => ({ on: 0, off: 0, steps: 0, late: 0 })); }

  /** one picture, as in the example in lockstep.ts */
  frame(now: number) {
    const { S, net } = this, dt = this.last < 0 ? 0 : (now - this.last) / 1000; this.last = now; net.sample(this.who.poll(now, dt), now); this.who.used(); if (now < this.scene) return;
    this.acc += Math.min(dt, 0.1) * net.pace; let n = 0;
    for (; this.acc >= STEP && n < 7; n++) {
      const pair = net.next(); if (!pair) { this.acc = STEP; if (net.state !== 'pause') this.waits.push(now); break; }
      this.acc -= STEP; drive(S); this.tap?.(S, net.tick); S.step(STEP, pair); net.after(S); this.note(pair, now);
    }
    if (n === 7) this.acc = 0; this.most = Math.max(this.most, n); this.steps.push([now, net.tick]);
  }
  private note(pair: [Input, Input], now: number) {
    const { S, net } = this; this.given.push(written(pair[0]) + written(pair[1])); this.delays.push(net.delay); if (net.tick % 15 === 0) this.whole.push(whole(S)); for (const e of S.events) this.seen[e.e] = (this.seen[e.e] ?? 0) + 1;
    if (S.phase !== this.lastPhase) { this.lastPhase = S.phase; if (S.phase === 'goal' && this.scenes) this.scene = now + this.R.range(300, 2500); }      // a scene of its own length, somebody may have cut it short
    BTNS.forEach((k, i) => {
      const q = pair[net.seat][k], P = this.who.presses; if (q.pressed) { let n = this.next[i] ?? 0; while (n < P.length && KEY[P[n].key] !== k) n++; this.next[i] = n + 1; const f = (this.now[i] = this.felt[n] ?? null); if (f) { f.on++; f.late = now - P[n].at; } }
      const f = this.now[i]; if (f && q.down) f.steps++; if (f && q.released) f.off++;
    });
  }
  /** steps run by then */
  at(t: number) { let n = 0; for (const [now, tick] of this.steps) { if (now > t) break; n = tick; } return n; }
  /** 1 = as fast as a match should go */
  speed(from: number, to: number) { return ((this.at(to) - this.at(from)) * TICK) / (to - from); }
}

interface Rig { seed?: number; delay?: number; hz?: [number, number]; line?: Line; secs?: number; half?: number; /** goals show a scene, on each machine for as long as it likes */ scenes?: boolean; /** the share of pictures that hang for 60 to 120 ms */ hitch?: number; begin?: (S: Sim) => void; presses?: [Press[], Press[]]; at?: [number, (g: Game) => void][] }
class Game {
  readonly w = new World(); readonly line: Line; readonly m: [Machine, Machine]; readonly pipe: [Pipe, Pipe];
  constructor({ seed = 1, delay = 3, hz = [60, 60], line: L = line(20), secs = 30, half = 60, scenes = false, hitch = 0, begin, presses, at = [] }: Rig) {
    this.line = L; const { w } = this, make = (seat: 0 | 1) => {
      const S = match(seed, half); begin?.(S); const P = new Pipe(w, L, seed * 7 + seat, (p) => this.m[1 - seat].net.receive(p));
      return [new Machine(S, new Lockstep(seat, delay, (p) => P.send(p)), new Person(seed * 2 + 100 + seat, secs * 1000, seat === 1, presses?.[seat]), hz[seat], scenes, seed * 3 + seat), P] as const;
    }, a = make(0), b = make(1); this.m = [a[0], b[0]]; this.pipe = [a[1], b[1]];
    // the second one hears of the kick-off a little later, and its pictures are not those of the first
    this.m.forEach((m, i) => { const R = new Rng(seed * 5 + i), gap = 1000 / m.hz, go = (t: number) => { if (!m.asleep) m.frame(w.t); const n = t + gap * (R.chance(hitch) ? Math.ceil(R.range(60, 120) / gap) : 1); w.at(n, () => go(n)); }, from = hz[0] === hz[1] && !L.jitter ? 0 : i * (L.ms + 5); w.at(from, () => go(from)); });
    for (const [t, f] of at) w.at(t, () => f(this)); w.until(secs * 1000, () => this.m.every((m) => m.S.phase === 'full' && m.net.agreed && m.S.phaseT > 1));
  }
  /** what is wrong with two machines that should have run one match, '' = nothing */
  get split(): string {
    const [a, b] = this.m, n = Math.min(a.given.length, b.given.length), first = (p: unknown[], q: unknown[], k: number) => { for (let i = 0; i < k; i++) if (p[i] !== q[i]) return i; return -1; };
    const g = first(a.given, b.given, n), s = first(a.whole, b.whole, Math.min(a.whole.length, b.whole.length)), d = first(a.delays, b.delays, n), f = this.m.map((m) => m.net.fault).filter(Boolean).join(' ');
    return [f && `hata ${f}`, g >= 0 && `girdi adım ${g}`, s >= 0 && `durum adım ${(s + 1) * 15}`, d >= 0 && `gecikme adım ${d}`, !n && 'hiç oynanmadı'].filter(Boolean).join(', ');
  }
}

// ------------------------------------------------------------------ tests
let bad = 0; const say = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info && `  (${info})`}`); }, head = (s: string) => console.log('\n' + s);
const median = (L: number[]) => [...L].sort((a, b) => a - b)[L.length >> 1] ?? 0, pc = (v: number) => `%${(v * 100).toFixed(1)}`, right = (ms: number) => Math.ceil(ms / TICK) + 1;

head('1. HATLAR VE EKRANLAR  30 s maç, ilk 6 s sonrası ölçülür');
const LINES: [string, Line, [number, number], number?][] = [
  ['aynı ev, 60/60 Hz', line(2, 1), [60, 60]], ['aynı ev, 30/120 Hz', line(2, 1), [30, 120]], ['aynı şehir, 60/144 Hz', line(15, 6, 0.005), [60, 144]], ['ülke içi, 59.94/75 Hz', line(28, 8, 0.01), [59.94, 75]],
  ['uzak, 30/60 Hz', line(60, 12, 0.005), [30, 60]], ['kıta aşırı, 120/60 Hz', line(105, 15, 0.005), [120, 60]], ['takılan bilgisayar, 60/60 Hz', line(20, 6), [60, 60], 0.004],
];
for (const [i, [name, L, hz, hitch]] of LINES.entries()) {
  const g = new Game({ seed: i + 1, line: L, hz, delay: right(L.ms), hitch }), [a, b] = g.m, v = g.m.map((m) => m.speed(6000, 29500)), wait = g.m.map((m) => m.waits.filter((t) => t > 6000).length), late = g.m.map((m) => median(m.felt.filter((f) => f.on).map((f) => f.late))), old = g.m.map((m) => { const F = m.felt.filter((f) => f.on), k = Math.floor(F.length / 3); return median(F.slice(-k).map((f) => f.late)) - median(F.slice(0, k).map((f) => f.late)); });
  say(`${name}: iki uç bit bit aynı maç`, !g.split, g.split || `${Math.min(a.given.length, b.given.length)} adım, ${g.pipe.map((p) => `${(p.bytes / 30000).toFixed(1)} KB/s`).join(' ')}`);
  say(`${name}: 60 adım/s, sıçrama yok, gecikme birikmez`, v.every((x) => x > 0.985 && x < 1.015) && old.every((x) => x < 40) && (!!hitch || g.m.every((m) => m.most <= Math.ceil(60 / m.hz) + 1)), `hız ${v.map(pc).join(' ')}, bir resimde en çok ${a.most}/${b.most} adım, bekleme ${wait.join('/')} resim, tuş ${late.map((x) => x.toFixed(0)).join('/')} ms, gecikme ${a.delays[0]}→${a.net.delay}`);
}

head('2. TUŞLAR  milisaniyeyle basılır, 30, 60, 120 ve 144 Hz ekranda');
for (const hz of [30, 60, 120, 144]) {
  const g = new Game({ seed: 21, hz: [hz, 60], line: line(20) }), [m] = g.m, P = m.who.presses.map((p, i) => ({ ...p, ...m.felt[i] })).filter((p) => p.at + p.ms < 28500), gap = 60 / hz, off = P.map((p) => p.steps - p.ms / TICK), tap = P.filter((p) => p.ms < 13);
  say(`${hz} Hz: her basış bir kez basılır, bir kez bırakılır`, !g.split && P.every((p) => p.on === 1 && p.off === 1), `${P.length} basış, ${tap.length} tanesi 2-12 ms`);
  say(`${hz} Hz: basılı kalan süre adımla aynı`, off.every((d) => Math.abs(d) <= 1 + gap) && Math.abs(off.reduce((s, d) => s + d, 0) / off.length) < 0.6 * Math.max(1, gap), `sapma ${Math.min(...off).toFixed(1)} .. ${Math.max(...off).toFixed(1)} adım`);
}
for (const hz of [30, 60, 120]) { // the same person in front of the same screen, alone: the loop of the game today
  const D = DELAY.MIN, g = new Game({ seed: 22, hz: [hz, hz], line: line(5), delay: D, secs: 20 }), [m] = g.m, who = new Person(144, 20000, false), alone: string[] = []; let acc = 0, last = -1;
  for (const [now] of m.steps) { const dt = last < 0 ? 0 : (now - last) / 1000; last = now; const I = who.poll(now, dt); acc += Math.min(dt, 0.1); for (let n = 0; acc >= STEP && n < 7; n++) { acc -= STEP; alone.push(written(I)); who.used(); } }
  const mine = m.given.map((s) => s.slice(0, IDLE.length)), n = Math.min(alone.length, mine.length - D), at = alone.slice(0, n).findIndex((s, i) => s !== mine[i + D]);
  say(`${hz} Hz: çevrimdışıyla aynı girdiler, yalnız ${D} adım sonra`, !g.split && n > 1100 && at < 0, at < 0 ? `${n} adım` : `adım ${at}: ${alone[at]} yerine ${mine[at + D]}`);
}
{ const S = match(3, 60), g = new Game({ seed: 3, secs: 40, line: line(30, 10, 0.01) }), pair: [Input, Input] = [newInput(), newInput()]; for (const s of g.m[0].given) { decode(s.slice(0, IDLE.length), pair[0]); decode(s.slice(IDLE.length), pair[1]); drive(S); S.step(STEP, pair); } say('kaydedilen girdilerle çevrimdışı oynanan maç aynı maç', whole(S) === whole(g.m[0].S), `${g.m[0].given.length} adım`); }
{ const I = newInput(), J = newInput(); let worst = 0, ok = true; for (let i = -1000; i <= 1000; i++) { I.mx = i / 1000; I.mz = -I.mx; decode(written(I), J); worst = Math.max(worst, Math.abs(J.mx - I.mx)); ok &&= J.mz === -J.mx && written(J) === written(I); } I.mx = NaN; I.mz = 1.2; decode(written(I), J); say('analog yön: 1/127 adım, iki yana eşit, yeniden yazınca aynı, sınır dışı kırpılır', ok && worst <= 0.5 / 127 + 1e-9 && J.mx === 0 && J.mz === 1, `en çok ${worst.toFixed(4)}`); }

head('3. BÜTÜN MAÇ  tekrar gelen, sırası karışan paketler, her makinede başka uzunlukta gol sahnesi, 20 s devre');
const all: Record<string, number> = {};
/** two people who do not look rarely score: in every half the ball is once put in front of a goal, by the clock of the match and so on both machines alike */
const gift = () => { let half = 0; return (S: Sim) => { if (S.phase !== 'play' || S.so || S.time < 5 || half === S.period) return; half = S.period; const b = S.ball, s = half % 2 ? 1 : -1; Object.assign(b, { owner: null, target: null, x: s * 47, y: 0.5, z: 2.5, vx: s * 24, vy: 1, vz: 0 }); }; };
for (const seed of [1, 2, 3, 4]) {
  const g = new Game({ at: [[1, ({ m }) => { for (const x of m) x.tap = gift(); }]], seed, secs: 500, half: 20, scenes: true, hitch: 0.002, hz: seed % 2 ? [60, 144] : [30, 60], line: line(25, 20, 0.01, { twice: 0.3, mess: seed > 2 }) }), [a, b] = g.m, k = a.S.so?.kicks.map((x) => x.filter(Boolean).length); for (const [e, n] of Object.entries(a.seen)) all[e] = (all[e] ?? 0) + n;
  say(`tohum ${seed}: sonuna kadar aynı, son düdükte iki uç da onaylar`, !g.split && g.m.every((m) => m.S.phase === 'full' && m.net.agreed) && a.S.score.join() === b.S.score.join(), g.split || `${a.given.length} adım, ${a.S.score.join('-')}${k ? ` pen ${k.join('-')}` : ''}`);
  const kept = g.m.map((m) => Math.max(...Object.values(m.net).map((v) => (Array.isArray(v) ? v.length : typeof v === 'string' ? v.length : 0)))); say(`tohum ${seed}: tamponlar maç boyunca sabit, paketler küçük`, kept.every((n) => n <= 32) && g.pipe.every((p) => p.longest < 160), `ortalama ${(g.pipe[0].bytes / g.pipe[0].sent).toFixed(0)}, en uzun ${Math.max(...g.pipe.map((p) => p.longest))} karakter`);
}
{ const g = new Game({ seed: 5, secs: 120, line: line(40, 15, 0.01), delay: 4, begin: (S) => { S.next = 'shootout'; S.nextHalf(); } }), [a] = g.m; say('seri penaltı: aynı vuruşlar, aynı kazanan', !g.split && g.m.every((m) => m.net.agreed) && !!a.S.so && a.S.so.won >= 0, g.split || `${a.S.so?.kicks.map((k) => k.filter(Boolean).length).join('-')}`); }
{ const need = ['kick', 'tackle', 'save', 'goal', 'set'], none = need.filter((k) => !all[k]); say('pas, müdahale, kurtarış, gol ve duran top görüldü', !none.length, none.join(' ') || need.map((k) => `${k} ${all[k]}`).join(', ')); }

head('4. TAMPON KENDİNİ AYARLAR');
{ const L = line(20, 5), g = new Game({ seed: 6, secs: 90, line: L, at: [[15000, () => { L.ms = 105; }], [45000, () => { L.ms = 20; }]] }), D = (t: number) => g.m[0].delays[g.m[0].at(t) - 1], v = g.m.map((m) => m.speed(21000, 44000));
  say('hat 20 → 105 ms: gecikme büyür, hız geri gelir', !g.split && D(44000) > D(14000) && D(44000) <= DELAY.MAX && v.every((x) => x > 0.985), g.split || `${D(14000)} → ${D(44000)} adım, 6 s sonra hız ${v.map(pc).join(' ')}`); say('hat düzelince gecikme geri iner', D(89000) <= D(14000) + 1, `${D(89000)} adım`); }
{ const g = new Game({ seed: 7, delay: 2, line: line(70, 8) }), v = g.m.map((m) => m.speed(8000, 29500)); say('baştan yanlış ölçülmüş gecikme', !g.split && v.every((x) => x > 0.985), `2 → ${g.m[0].net.delay} adım, ${v.map(pc).join(' ')}`); }

head('5. UYUYAN SEKME, KOPAN HAT');
{ let from = [0, 0], sent = 0, mid = '', quiet = 0; const g = new Game({ seed: 8, secs: 40, at: [[10000, ({ m }) => { m[1].asleep = true; }], [10500, ({ m, pipe }) => { from = m.map((x) => x.net.tick); sent = pipe[0].sent; }], [21900, ({ m, pipe }) => { mid = m[0].net.state; quiet = m[0].net.quiet; from.push(m[0].net.tick); sent = pipe[0].sent - sent; }], [22000, ({ m }) => { m[1].asleep = false; }]] }), v = g.m.map((m) => m.speed(24000, 39500));
  say('12 s uyuyan sekme: öteki en çok gecikme kadar ilerler ve bekler', from[2] === from[0] && from[0] - from[1] <= DELAY.MAX && mid === 'wait', `${from[0] - from[1]} adım önde, durum ${mid}`); say('beklerken paket birikmez, kopmuş sayılmaz', sent <= 13 && quiet < LOST, `${sent} paket`); say('uyanınca aynı maç aynı hızda sürer', !g.split && v.every((x) => x > 0.985), g.split || v.map(pc).join(' ')); }
{ const at: number[][] = [], states: string[][] = [], look = ({ m }: Game) => { at.push(m.map((x) => x.net.tick)); states.push(m.map((x) => x.net.state)); }; const g = new Game({ seed: 9, secs: 25, at: [[10000, (g) => { g.line.dead = true; }], [11500, look], [17000, look], [18000, (g) => { g.line.dead = false; }]] });
  say('kopan hat: ikisi de durur, önce bekler sonra kopuk der', at[0].join() === at[1].join() && states[0].join() === 'wait,wait' && states[1].join() === 'lost,lost', states.map((s) => s.join('/')).join(' → ')); say('hat dönünce kopuk demez, yiten girdinin yerine bir şey uydurmaz', g.m.every((m, i) => m.net.tick === at[1][i] && m.net.state === 'wait') && !g.split, g.split || g.m.map((m) => m.net.state).join('/')); }

head('6. DURAKLATMA');
{ const at: number[][] = [], states: string[][] = [], look = ({ m }: Game) => { at.push(m.map((x) => x.net.tick)); states.push(m.map((x) => x.net.state)); }, P: Press[] = [{ key: 'KeyD', at: 6500, ms: 90 }, { key: 'KeyS', at: 12000, ms: 200 }];
  const g = new Game({ seed: 10, secs: 20, line: line(45, 10), delay: 4, presses: [P, P], at: [[5000, ({ m }) => m[0].net.pause()], [6000, look], [7000, ({ m }) => m[1].net.pause()], [8000, ({ m }) => m[0].net.resume()], [9000, look], [10000, ({ m }) => m[1].net.resume()], [10600, look]] }), F = g.m.map((m) => m.felt);
  say('ikisi de aynı adımda durur', at[0][0] === at[0][1] && states[0].join() === 'pause,pause', `adım ${at[0][0]}`); say('öteki de istemişse onun da bırakması beklenir', at[1][0] === at[1][1] && states[1].join() === 'pause,pause'); say('sonra aynı maç sürer', !g.split && states[2].join() === 'play,play' && at[2][0] > at[1][0], g.split || states[2].join()); say('duraklamada basılan sayılmaz, sonra basılan sayılır', F.every((f) => !f[0].on && f[1].on === 1 && f[1].off === 1)); }

head('7. SAPMA YAKALANIR');
const ulp = (v: number) => { F64[0] = v; U32[0] ^= 1; return F64[0]; };
for (const [name, nudge] of [['bir oyuncu 1 µm yanda', (S: Sim) => { S.ps[7].x += 1e-6; }], ['bir zar fazla', (S: Sim) => { S.rng.next(); }], ['skor', (S: Sim) => { S.score[1]++; }]] as const) {
  const AT = 700, g = new Game({ seed: 11, secs: 25, line: line(30, 10) }), h = new Game({ seed: 11, secs: 25, line: line(30, 10), at: [[1, ({ m }) => { m[1].tap = (S, n) => { if (n === AT) nudge(S); }; }]] }), n = h.m.map((m) => m.net.tick);
  say(`${name}: iki uç da durur`, !g.split && h.m.every((m) => m.net.fault === 'desync' && m.net.state === 'error' && !m.net.next()) && n.every((t) => t >= AT && t <= AT + 90), `adım ${AT}, durdu ${n.join('/')}`);
}
{ let done = false; const g = new Game({ seed: 1, secs: 120, half: 12, at: [[1, ({ m }) => { m[1].tap = (S) => { if (!done && S.period === 2 && S.time > S.len && S.phase === 'play' && !S.ball.owner) { done = true; S.meter[0] = ulp(S.meter[0] || 0.1); } }; }]] }); say('son saniyelerdeki fark da sonucu onaylatmaz', done && g.m.every((m) => !m.net.agreed && m.net.fault === 'desync'), g.m.map((m) => m.net.state).join('/')); }
{ let S = match(5, 60); S.next = 'shootout'; S.nextHalf(); const was = digest(S), pk = S.pk!, so = S.so!, find = (f: () => void, back: () => void) => { f(); const d = digest(S) !== was; back(); return d && digest(S) === was; };
  const vals: [string, object, string][] = [['top', S.ball, 'x'], ['topun hızı', S.ball, 'vz'], ['falso', S.ball, 'curl'], ['oyuncu', S.ps[21], 'z'], ['yönü', S.ps[3], 'face'], ['kart', S.ps[3], 'yellow'], ['zar', S.rng, 's'], ['saat', S, 'time'], ['fırtına', S.meter, '1'], ['şarj', S.people.all[1], 'charge'], ['penaltı yönü', pk, 'aim'], ['penaltı saati', pk, 't'], ['seri sırası', so, 'turn'], ['bekleme', S.set!, 't']];
  const missed = vals.filter(([, o, k]) => { const x = o as Record<string, number>, v = x[k]; return !find(() => { x[k] = v === 0 ? 1e-12 : ulp(v); }, () => { x[k] = v; }); }).map(([n]) => n), b = S.ball; if (!find(() => { b.owner = S.ps[4]; }, () => { b.owner = null; })) missed.push('sahip'); if (!find(() => { so.kicks[0].push(true); }, () => { so.kicks[0].pop(); })) missed.push('vuruş');
  say('özet her kritik değeri görür', !missed.length, missed.join(' ') || `${vals.length + 2} değer`); S.refs[0].x += 1; S.refs[1].clip = 'x'; S.ps[2].clip = 'x'; S.events.length = 0; say('hakemi, klibi ve olayları görmez', digest(S) === was);
  S = match(5, 60); const t = performance.now(); for (let i = 0; i < 2000; i++) digest(S); console.log(`    özet ${(((performance.now() - t) * 1000) / 2000).toFixed(0)} µs, saniyede bir`); }

head('8. BOZUK PAKET');
{ const lone = () => { const out: string[] = [], net = new Lockstep(0, 3, (p) => out.push(p)); net.next(); return { net, out }; }, F = IDLE, G = '80800010100';
  const wrong: [string, unknown][] = [['boş', ''], ['sayı', 42], ['null', null], ['nesne', {}], ['tanınmayan', 'q12'], ['adımsız', 'f'], ['kareli eksik', 'f000003' + F.slice(1)], ['kareli fazla', 'f000003' + F + '0'], ['büyük harf', 'f000003' + F.toUpperCase().replace('8', 'A')], ['çubuk sınır dışı', 'f000003' + '00' + F.slice(2)], ['olmayan bayrak', 'f000003' + '80807' + F.slice(5)], ['çok ileriden', 'f000100' + F], ['dev', 'f' + '8'.repeat(1e6)], ['raporsuz saniye', 'f00003c' + F], ['kısa duraklatma', 'h0001'], ['kısa son', 'z000001'], ['uzun yoklama', 'k1'], ['bilinmeyen hata', 'xoops'], ['satır sonu', 'k\n']];
  const through = wrong.filter(([, p]) => { const { net, out } = lone(); net.receive(p as string); return !(net.fault === 'packet' && net.state === 'error' && net.next() === null && out.at(-1) === 'xpacket'); }).map(([n]) => n); say('hepsi hata verir, durur ve ötekine söyler', !through.length, through.join(', ') || `${wrong.length} çeşit`);
  { const { net } = lone(); net.receive('f000003' + F); net.receive('f000003' + F); net.receive('f000000' + G); say('aynısı ikinci kez, geçmişten gelen: zararsız', !net.fault); net.receive('f000003' + G); say('aynı adım için başka tuşlar: hata', net.fault === 'packet'); }
  { const { net, out } = lone(), n = out.length; for (let i = 0; i < 500; i++) { net.sample(newInput(), i * TICK); net.next(); } say('8 s beklerken her resimde sorulur, girdi bir kez gider', out.slice(n).filter((p) => p[0] === 'f').length === 3 && out.length - n <= 12, `${out.length - n} paket`); }
  { const { net, out } = lone(); net.receive('k'); say('yoklama hemen yanıtlanır, yanıta yanıt verilmez', out.at(-1) === 'a' && (net.receive('a'), out.at(-1) === 'a' && out.filter((p) => p === 'a').length === 1)); }
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
