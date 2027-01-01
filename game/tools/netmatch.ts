// node tools/netmatch.ts   Two players and one connection, from the first word to the rematch (src/net/session.ts, flow.ts, pact.ts): real Session, real Lockstep, real Sim, only the line and the time are made up.
//
// Each machine does what the game does (app.ts): with every picture it reads the hands, runs the steps that are due and shows a goal with a copy of the match, for as long as it likes and with dice of its own.
import { Rng } from '../src/core/math.ts';
import { copy, FLOW } from '../src/net/flow.ts';
import { STEP } from '../src/net/frames.ts';
import { deal, readTerms, type Choice, type Terms } from '../src/net/pact.ts';
import { GAME, LIMIT, Session, VERSION, type End, type Stage } from '../src/net/session.ts';
import type { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type Input } from '../src/game/types.ts';

const F64 = new Float64Array(1), U32 = new Uint32Array(F64.buffer), sec = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const CHOICE: Choice = { home: 0, away: 3, lines: ['4-4-2', '4-3-3'], half: 20, sky: 1, time: 'evening', draw: 'pens' };

/** the same terms, whatever order they are written in */
const told = (t: Terms | null) => JSON.stringify(Object.entries(t ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)));
/** the whole match in one number, everything that can be reached from it, the referees as well */
function whole(S: Sim): number {
  let h = 0x811c9dc5; const met = new Map<object, number>(), word = (w: number) => { h = Math.imul(h ^ w, 0x01000193); h ^= h >>> 13; }, text = (s: string) => { for (let i = 0; i < s.length; i++) word(s.charCodeAt(i)); word(-1); };
  const read = (x: unknown) => {
    if (typeof x === 'number') { F64[0] = x; word(U32[0]); word(U32[1]); return; } if (typeof x !== 'object' || x === null) { text(typeof x === 'function' ? 'f' : String(x)); return; } const id = met.get(x); if (id !== undefined) { word(~id); return; } met.set(x, met.size);
    if (x instanceof Map) for (const [k, v] of x) { read(k); read(v); } else if (x instanceof Set || Array.isArray(x) || x instanceof Float64Array) for (const v of x as Iterable<unknown>) read(v); else for (const v of Object.values(x)) read(v);
  }; read(S); return h >>> 0;
}

// ------------------------------------------------------------------ time, the line, the hands
class World {
  t = 0; private jobs: { t: number; run: () => void }[] = [];
  at(t: number, run: () => void) { const J = this.jobs; let i = J.length; while (i && J[i - 1].t > t) i--; J.splice(i, 0, { t, run }); }
  until(end: number, stop = () => false) { const J = this.jobs; while (J.length && J[0].t <= end && !stop()) { const j = J.shift()!; this.t = j.t; j.run(); } }
}
interface Line { ms: number; jitter: number; loss: number; dead: boolean }
/** a channel that keeps the order: what has to be sent again holds up whatever comes after it. While the line is dead it keeps everything, as SCTP does */
class Channel {
  readonly sent: string[] = []; open = true; private last = 0; private late: string[] = []; private R: Rng; private w: World; private line: Line; to!: (text: string) => void;
  constructor(w: World, line: Line, seed: number) { this.w = w; this.line = line; this.R = new Rng(seed); }
  send(text: string) { if (!this.open) return; this.sent.push(text); if (this.line.dead) { this.late.push(text); return; } const { R, w, line: L } = this; this.last = Math.max(this.last, w.t + L.ms + R.next() * L.jitter + (R.chance(L.loss) ? L.ms * 2 + 20 : 0)); w.at(this.last, () => this.to(text)); }
  back() { const L = this.late; this.late = []; for (const t of L) this.send(t); }
}
/** Somebody who does not look: he runs about and presses what comes to his mind. A second one steers with a stick */
class Hands {
  readonly I = newInput(); private R: Rng; private stick: boolean; private turn = 0; private act = 0; private off = 0;
  constructor(seed: number, stick: boolean) { this.R = new Rng(seed); this.stick = stick; }
  read(now: number): Input {
    const { I, R } = this; for (const k of BTNS) I[k].pressed = I[k].released = false;
    if (now > this.turn) { this.turn = now + R.range(120, 1100); const a = R.range(-3.2, 3.2), way = R.chance(0.85); I.mx = way ? (this.stick ? R.range(-1, 1) : Math.round(Math.cos(a))) : 0; I.mz = way ? (this.stick ? R.range(-1, 1) : Math.round(Math.sin(a))) : 0; I.sprint = R.chance(0.5); I.holdThrough = this.stick; }
    if (now > this.off) for (const k of BTNS) if (I[k].down) { I[k].down = false; I[k].released = true; } if (now > this.act) { this.act = now + R.range(250, 1400); this.off = now + R.range(20, 600); const b = I[R.pick(BTNS)]; if (!b.down) { b.down = b.pressed = true; } } return I;
  }
}

// ------------------------------------------------------------------ one machine
type Tap = (S: Sim, seat: number, tick: number) => void;
class Machine {
  readonly s: Session; readonly out: Channel; awake = true; frozen = false; /** the page is stuck: no pictures, no clock, and nobody answers */ readonly stages: Stage[] = ['greet']; ended = -1; tap: Tap | null = null; open = true;
  whole: number[] = []; phases: string[] = []; seen: Record<string, number> = {}; leaks = 0; copies = 0; /** wants to play again as soon as it can */ eager = true; again = false; private last = -1; private phase = ''; private scene: Sim | null = null; private acc = 0; private hands: Hands; private R: Rng; private w: World; readonly scenes: boolean; readonly hz: number;
  constructor(w: World, out: Channel, seat: 0 | 1, hz: number, seed: number, rig: Rig) {
    this.w = w; this.out = out; this.hz = hz; this.R = new Rng(seed + 77); this.hands = new Hands(seed, seat === 1); this.scenes = rig.scenes?.[seat] ?? seat === 0;
    this.s = new Session({ host: !seat, send: (t) => out.send(t), close: () => { w.at(w.t + 400, () => { out.open = false; }); } }, { choice: () => ({ ...CHOICE, ...rig.choice }), auto: () => !seat, clock: () => w.t, changed: (g) => { if (this.stages.at(-1) !== g) this.stages.push(g); if (g === 'end') this.ended = w.t; } });
  }
  /** one picture */
  frame() {
    const { s, w } = this, dt = this.last < 0 ? 0 : (w.t - this.last) / 1000; this.last = w.t; s.tick(true); if (s.stage === 'card' && this.eager && this.stages.at(-1) === 'card') s.ready(); if (s.stage === 'over' && this.again) { this.again = false; s.ready(); } if (!s.live || !this.open) return;
    s.sample(this.hands.read(w.t)); s.time(dt); while (s.step(() => this.tap?.(s.S!, s.seat, s.net!.tick))) this.look();
    // the goal: men are thrown about in the copy, with dice of this machine and at the pace of its pictures
    if (this.scene) { const C = this.scene, { R } = this; if (s.S!.phase !== 'goal') { this.scene = null; return; } const was = whole(s.S!); for (this.acc += dt * 0.6; this.acc > STEP; this.acc -= STEP) { for (const p of C.ps) if (R.chance(0.2)) { p.x += R.range(-1, 1); p.state = 'emote'; p.clip = 'roar'; p.face = R.range(-3, 3); } C.rng.next(); C.step(STEP, newInput()); C.events.length = 0; } if (whole(s.S!) !== was) this.leaks++; }
  }
  private look() {
    const { s } = this, S = s.S!, n = s.net!.tick; if (n % 15 === 0 || S.phase === 'full') this.whole.push(whole(S)); for (const e of S.events) this.seen[e.e] = (this.seen[e.e] ?? 0) + 1; if (S.phase === this.phase) return; this.phase = S.phase; this.phases.push(`${S.phase}@${n}`); if (S.phase === 'goal' && this.scenes) { this.scene = s.copy(); this.copies++; this.acc = 0; }
  }
}

interface Rig { seed?: number; hz?: [number, number]; line?: Partial<Line>; secs?: number; choice?: Partial<Choice>; /** shows goals with a copy */ scenes?: [boolean, boolean]; tap?: Tap; at?: [number, (g: Pair) => void][]; stop?: (g: Pair) => boolean; begin?: (g: Pair) => void }
class Pair {
  readonly w = new World(); readonly line: Line; readonly m: [Machine, Machine];
  constructor(rig: Rig) {
    const { seed = 1, hz = [60, 60], secs = 400, tap = null, at = [] } = rig, { w } = this; this.line = { ms: 20, jitter: 4, loss: 0, dead: false, ...rig.line }; const c = [0, 1].map((i) => new Channel(w, this.line, seed * 7 + i)), m = ([0, 1] as const).map((i) => new Machine(w, c[i], i, hz[i], seed * 3 + i, rig)) as [Machine, Machine]; this.m = m; c.forEach((x, i) => { x.to = (t) => { if (!m[1 - i].frozen) m[1 - i].s.receive(t); }; });
    m.forEach((x, i) => { x.tap = tap; const go = () => { if (x.awake && !x.frozen) x.frame(); w.at(w.t + 1000 / x.hz, go); }; w.at(i * 3, go); const slow = () => { if (!x.frozen) x.s.tick(x.awake); w.at(w.t + 1000, slow); }; w.at(500 + i, slow); }); rig.begin?.(this);
    for (const [t, f] of at) w.at(t, () => f(this)); const stop = rig.stop ?? ((g: Pair) => g.m.every((x) => x.s.stage === 'over' || x.s.stage === 'end')); w.until(secs * 1000, () => stop(this));
  }
  /** where the two are not one match, '' = nowhere */
  get split(): string { const [a, b] = this.m, n = Math.min(a.whole.length, b.whole.length), i = a.whole.slice(0, n).findIndex((x, k) => x !== b.whole[k]), p = a.phases.slice(0, Math.min(a.phases.length, b.phases.length)).findIndex((x, k) => x !== b.phases[k]); return [i >= 0 && `durum adım ~${(i + 1) * 15}`, p >= 0 && `${a.phases[p]} yerine ${b.phases[p]}`, !n && 'hiç oynanmadı', this.leaks && 'kopya gerçek maça dokundu'].filter(Boolean).join(', '); }
  get leaks() { return this.m[0].leaks + this.m[1].leaks; }
  get ends() { return this.m.map((x) => x.s.why || x.s.stage).join('/'); }
}

// ------------------------------------------------------------------ what a match rarely does by itself, done to both at the same step
/** the ball in front of the goal: in the given periods, for the side that shoots to the right or to the left */
const gift = (...when: [period: number, right: boolean][]): Tap => { const done = [new Set<number>(), new Set<number>()]; return (S, seat) => { if (S.phase !== 'play' || S.so || S.time < 5) return; when.forEach(([P, right], i) => { if (P !== S.period || done[seat].has(i) || (i && !done[seat].has(i - 1))) return; done[seat].add(i); const s = right ? 1 : -1; Object.assign(S.ball, { owner: null, target: null, shot: null, x: s * 48.5, y: 0.5, z: 1, vx: s * 26, vy: 1, vz: 0 }); }); }; };
/** A goal in every period, and whoever is behind gets another chance until it is level again. Once it is level in the last minute the ball stays in midfield: after a goal in added time the whistle comes right behind the kick-off, too soon for another chance */
const level = (): Tap => { const last = [-999, -999], half = [0, 0]; return (S, seat, tick) => {
  const d = S.score[0] - S.score[1], b = S.ball; if (S.phase !== 'play' || S.so || S.time < 4) return; if (!d && half[seat] === S.period) { if (S.lastMinute && Math.abs(b.x) > 25) S.putBall(0, b.z); return; }
  if (tick - last[seat] < 60) return; last[seat] = tick; half[seat] = S.period; const s = S.dir[d > 0 ? 1 : 0]; Object.assign(b, { owner: null, target: null, shot: null, x: s * 48.5, y: 0.5, z: 1, vx: s * 26, vy: 1, vz: 0 }); }; };
/** a yellow and a red card, an offside and a penalty, one after the other */
const trouble = (): Tap => { const n = [0, 0]; return (S, seat, tick) => {
  if (S.phase !== 'play' || S.so || tick < 200 + n[seat] * 700) return; const k = n[seat]++; if (k === 0) S.rules.cards.push({ p: S.ps[14], c: 1, second: false }); if (k === 1) S.rules.cards.push({ p: S.ps[16], c: 2, second: false }); if (k < 2) S.dead('throwin', 0, 5, 33.6);
  if (k === 2) { const p = S.ps[9]; S.emit({ e: 'offside', p, line: 20, team: 0, ago: 0.6 }); S.dead('freekick', 1, 20, 4, 'offside'); } if (k === 3) S.dead('penalty', 1, S.goalX(1) - S.dir[1] * 11, 0, 'foul'); }; };

let bad = 0; const say = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info && `  (${info})`}`); }, head = (s: string) => console.log('\n' + s);

head('1. TANIŞMA');
for (const [name, line, hz, most] of [['aynı ev 60/60 Hz', { ms: 2, jitter: 1 }, [60, 60], 2], ['ülke içi 30/144 Hz', { ms: 28, jitter: 6, loss: 0.01 }, [30, 144], 5], ['uzak 144/30 Hz', { ms: 90, jitter: 10, loss: 0.01 }, [144, 30], 8]] as const) {
  const g = new Pair({ line, hz: [...hz], secs: 30, stop: (g) => g.m.every((x) => x.s.live && x.s.net!.tick > 60) }), [a, b] = g.m, t = a.s.terms!;
  say(`${name}: tanışır, dener, ikisi de hazır olunca başlar`, a.stages.join() === 'greet,trial,card,match' && b.stages.join() === a.stages.join() && !g.split, g.split || `başlangıç ${sec(g.w.t)}, gecikme ${t.delay} adım`); say(`${name}: iki uçta aynı koşullar, kuran P1`, told(t) === told(b.s.terms) && a.s.seat === 0 && b.s.seat === 1 && t.delay <= most && t.home === CHOICE.home && t.away === CHOICE.away && a.s.S!.wet === 1);
  say(`${name}: otomatik oyuncu seçimi kişiye özel, iki uçta aynı`, [a, b].every((x) => x.s.S!.people.all.map((c) => c.auto).join() === 'true,false'));
}
{ const seeds = new Set([1, 2, 3, 4].map(() => new Pair({ secs: 20, stop: (g) => g.m[0].s.stage === 'card' }).m[0].s.terms!.seed)); say('her maçın zarı başka', seeds.size === 4); }
{ let was = ''; const g = new Pair({ secs: 40, begin: (g) => { g.m[1].eager = false; }, at: [[20000, (g) => { was = g.m.map((x) => x.s.stage).join(); g.m[1].s.ready(); }]], stop: (g) => g.m.every((x) => x.s.live && x.s.net!.tick > 30) }); say('biri hazır değilken başlamaz', was === 'card,card' && g.m.every((x) => x.s.stage === 'match') && !g.split); }
{ const T: Terms = { ...CHOICE, id: 1, seed: 5, delay: 2 }, S = deal(T), C = copy(S), was = whole(S); say('kopya aynı maçtır', whole(C) === was); const t1 = performance.now(); copy(S); const ms = performance.now() - t1; for (let i = 0; i < 600; i++) C.step(STEP, [newInput(), newInput()]); say('kopya oynanır, gerçek maça dokunmaz', whole(S) === was && whole(C) !== was, `kopyalamak ${ms.toFixed(1)} ms`);
  // functions kept inside a match would still mean the first one: there must be none
  const met = new Set<object>(), found: string[] = [], walk = (x: unknown, at: string) => { if (typeof x === 'function') found.push(at); if (typeof x !== 'object' || x === null || met.has(x)) return; met.add(x); if (x instanceof Map || x instanceof Set) for (const v of x) walk(v, at); else for (const [k, v] of Object.entries(x)) walk(v, `${at}.${k}`); }; walk(S, 'S'); walk(C, 'S'); say('maçın içinde işlev saklanmaz', !found.length, found.slice(0, 5).join(' ')); }

head('2. BÜTÜN MAÇ  30/144 Hz, oynak hat; golü yalnız bir uç sahnede kopyayla gösterir');
const all: Record<string, number> = {};
for (const [name, seed, draw, tap, want] of [
  ['berabere biter', 1, 'draw', gift([1, true], [2, true]), 'full'], ['uzatma ve seri', 2, 'extra', level(), 'so'], ['doğrudan penaltılar', 3, 'pens', level(), 'so'], ['kazananlı', 4, 'pens', gift([1, true], [2, false]), 'full'], ['kart, ofsayt, penaltı', 5, 'draw', trouble(), 'full'],
] as const) {
  const g = new Pair({ seed, choice: { draw }, tap, hz: seed % 2 ? [30, 144] : [144, 60], line: { ms: 25, jitter: 18, loss: 0.01 }, scenes: [true, false], secs: 600 }), [a, b] = g.m, S = a.s.S!; for (const [e, n] of Object.entries(a.seen)) all[e] = (all[e] ?? 0) + n;
  say(`${name}: sonuna kadar aynı, ikisi de onaylar`, !g.split && g.m.every((x) => x.s.stage === 'over' && x.s.settled) && S.score.join() === b.s.S!.score.join() && S.winner === b.s.S!.winner && (want !== 'so' || !!S.so) && a.phases.length === b.phases.length, g.split || `${a.s.net!.tick} adım, ${S.score.join('-')}${S.so ? ` pen ${S.so.kicks.map((k) => k.filter(Boolean).length).join('-')}` : ''}, ${g.ends}, ${a.copies} gol sahnesi`);
  // from the line to the kick-off, and from the whistle to the second half: the steps in FLOW and no other
  const at = a.phases.map((p) => p.split('@')).map(([p, n]) => [p, +n] as const), long = (p: string, s: number) => at.every(([q, n], i) => q !== p || !at[i + 1] || Math.abs(at[i + 1][1] - n - s / STEP) <= 2); say(`${name}: gol ve devre arası adımla ölçülür`, long('goal', FLOW.GOAL) && long('half', FLOW.BREAK));
}
{ const need = ['goal', 'card', 'offside', 'set', 'shootout', 'so', 'kick', 'save'], none = need.filter((k) => !all[k]); say('gol, kart, ofsayt, duran top ve seri penaltı görüldü', !none.length, none.join(' ') || need.map((k) => `${k} ${all[k]}`).join(', ')); }

head('3. DURAKLATMA');
const ticks = (g: Pair) => g.m.map((x) => x.s.net!.tick), mid: { t: number[]; h: string }[] = [], look = (g: Pair) => { mid.push({ t: ticks(g), h: g.m.map((x) => x.s.held.map(Number).join('')).join() }); };
{ mid.length = 0; const g = new Pair({ seed: 11, secs: 40, choice: { half: 60 }, at: [[10000, (g) => g.m[1].s.pause(true)], [11000, look], [18000, look], [18100, (g) => g.m[1].s.pause(false)], [20000, look]] }); say('ikisi de aynı adımda durur, sonra aynı maç sürer', !g.split && mid[0].t[0] === mid[0].t[1] && mid[1].t.join() === mid[0].t.join() && mid[0].h === '01,01' && mid[2].t[0] > mid[1].t[0] && mid[2].h === '00,00', mid.map((x) => x.t.join('/')).join(' → ')); }
{ mid.length = 0; const g = new Pair({ seed: 12, secs: 90, choice: { half: 60 }, at: [[10000, (g) => g.m[0].s.pause(true)], [60000, look], [73000, look]] }); say('unutulan duraklatma 60 s sonra kendiliğinden biter', !g.split && mid[0].h === '10,10' && mid[1].h === '00,00' && mid[1].t[0] > mid[0].t[0] && g.m.every((x) => x.s.live)); }
{ mid.length = 0; const hide = (on: boolean) => (g: Pair) => { g.m[1].awake = !on; if (on) g.m[1].s.pause(true); }, g = new Pair({ seed: 13, secs: 50, choice: { half: 60 }, at: [[10000, hide(true)], [12000, look], [35000, look], [35100, hide(false)], [35200, (g) => g.m[1].s.pause(false)], [38000, look]] }); say('gizlenen sekme 25 s: iki uç da durur, dönünce aynı maç sürer', !g.split && mid[1].t[0] === mid[0].t[0] && mid[2].t[0] > mid[1].t[0] && g.m.every((x) => x.s.live), mid.map((x) => x.t.join('/')).join(' → '));
  const h = new Pair({ seed: 13, secs: 120, at: [[10000, hide(true)]] }); say('hiç dönmeyen sekme: maç iki uçta da kapanır', h.ends === 'idle/idle' && h.m.every((x) => x.ended < 10000 + LIMIT.PAUSE + LIMIT.GRACE + 3000), `${h.ends}, ${h.m.map((x) => sec(x.ended - 10000)).join(' ')}`); }

head('4. HAT KOPAR, SAYFA DONAR');
{ const g = new Pair({ seed: 21, secs: 60, choice: { half: 60 }, at: [[10000, (g) => { g.line.dead = true; }], [18000, (g) => { g.line.dead = false; for (const x of g.m) x.out.back(); }]], stop: (g) => g.w.t > 30000 }); say('8 s kopan hat: dönünce aynı maç sürer', !g.split && g.m.every((x) => x.s.live && x.s.net!.tick > 900), g.split || `${ticks(g).join('/')} adım`); }
{ const g = new Pair({ seed: 22, secs: 60, choice: { half: 60 }, at: [[10000, (g) => { g.line.dead = true; }]] }); say('dönmeyen hat: ikisi de kendi başına anlar', g.ends === 'lost/lost' && g.m.every((x) => x.ended - 10000 < LIMIT.LOST + 1500), g.m.map((x) => sec(x.ended - 10000)).join(' ')); }
{ const g = new Pair({ seed: 23, secs: 60, choice: { half: 60 }, at: [[10000, (g) => { g.m[1].frozen = true; }]], stop: (g) => g.m[0].s.stage === 'end' }); say('donan sayfa: öteki uç bekler, sonra kapatır', g.m[0].s.why === 'lost', sec(g.m[0].ended - 10000)); }
{ const g = new Pair({ seed: 24, secs: 90, choice: { half: 60 }, at: [[10000, (g) => { g.m[1].awake = false; }]] }); say('yanıt verip oynamayan sayfa: süre dolunca iki uç da kapanır', g.ends === 'idle/idle', g.m.map((x) => sec(x.ended - 10000)).join(' ')); }
{ const g = new Pair({ secs: 60, begin: (g) => { g.m[1].frozen = true; }, stop: (g) => g.m[0].s.stage === 'end' }); say('hiç konuşmayan uç: süre dolar', ['late', 'lost'].includes(g.m[0].s.why), `${g.m[0].s.why} ${sec(g.m[0].ended)}`); }

head('5. AYNI OYUN DEĞİL');
{ const hello = (f: (x: Record<string, unknown>) => void): Rig => ({ secs: 40, begin: (g) => { const c = g.m[1].out, to = c.to; c.to = (t) => { const x = JSON.parse(t); if (x.m === 'hello') f(x); to(JSON.stringify(x)); }; } });
  let g = new Pair(hello((x) => { x.v = VERSION + 1; })); say('başka sürüm: ikisi de söyler', g.ends === 'version/version', g.ends); g = new Pair(hello((x) => { x.game = 'x'; })); say('başka oyun', g.ends === 'version/version', `${GAME} değil`);
  // one man who is a hair quicker on one of the two machines: nobody can choose that, so it is done to the trial itself
  let odd = false; g = new Pair({ secs: 40, stop: (g) => { const T = (g.m[1].s as unknown as { trial: { S: Sim } | null }).trial; if (T && !odd) { odd = true; T.S.ps[9].speed += 0.001; } return g.m.every((x) => x.s.stage === 'over' || x.s.stage === 'end'); } }); say('ön deneme tutmaz: maç başlamadan kapanır', odd && g.ends === 'check/check' && !g.m[0].s.S, g.ends); }
for (const [name, nudge] of [['bir oyuncu 1 µm yanda', (S: Sim) => { S.ps[7].x += 1e-6; }], ['bir zar fazla', (S: Sim) => { S.rng.next(); }], ['skor', (S: Sim) => { S.score[1]++; }], ['bir oyuncunun otomatik seçimi', (S: Sim) => { S.people.all[0].auto = !S.people.all[0].auto; }]] as const) {
  const AT = 700, g = new Pair({ seed: 31, secs: 60, choice: { half: 60 }, tap: (S, seat, tick) => { if (seat && tick === AT) nudge(S); } }); say(`maç içinde sapma, ${name}: iki uç da durur`, g.ends === 'desync/desync' && ticks(g).every((t) => t < AT + 90), `${g.ends} adım ${ticks(g).join('/')}`);
}

head('6. BOZUK MESAJ');
{ const T: Record<string, unknown> = { ...CHOICE, id: 1, seed: 1, delay: 3 }; say('düzgün koşullar okunur', !!readTerms(T)); const wrong: [string, unknown][] = [['id', 0], ['seed', -1], ['seed', 1.5], ['delay', 1e9], ['home', 9], ['home', 3], ['away', '1'], ['half', 0], ['half', NaN], ['half', 1e9], ['sky', 3], ['sky', null], ['time', 'dawn'], ['draw', 'x'], ['lines', ['4-4-2']], ['lines', ['4-4-2', '9-0-1']], ['lines', '4-4-2'], ['lines', null]];
  const through = wrong.filter(([k, v]) => readTerms({ ...T, [k]: v })).map(([k, v]) => `${k}=${v}`); say('oynanamaz koşullar geri çevrilir', !through.length, through.join(' ') || `${wrong.length} çeşit`);
  const at: Record<string, (g: Pair) => boolean> = { kart: (g) => g.m.every((x) => x.s.stage === 'card'), maç: (g) => g.m.every((x) => x.s.live && x.s.net!.tick > 100) }, texts = ['', '{', '[]', 'null', '{}', '{"m":"x"}', '{"m":"hello","game":"noname-soccer","v":1}', '{"m":"ready","id":9,"auto":true}', '{"m":"ready","id":1}', '{"m":"again","id":1}', '{"m":"terms"}', '{"m":"check","id":1,"sum":"x"}', '{"m":"pong","n":3}', 'q12', 'f', 'f000000zz', '{"m":"ping","n":"' + 'x'.repeat(5000) + '"}'], miss: string[] = [];
  for (const [where, when] of Object.entries(at)) for (const text of texts) { let sent = false; const g = new Pair({ secs: 40, choice: { half: 60 }, begin: (g) => { if (where === 'kart') g.m[0].eager = g.m[1].eager = false; }, stop: (g) => { if (!sent && when(g)) { sent = true; g.m[1].out.send(text); } return g.m.every((x) => x.s.stage === 'end'); } }); if (g.ends !== 'odd/odd') miss.push(`${where} ${text.slice(0, 24)}: ${g.ends}`); }
  say('her aşamada: iki uç da aynı nedenle kapanır', !miss.length, miss.join(' | ') || `${texts.length * 2} deneme`); { const s = new Pair({ secs: 10, stop: (g) => g.m[0].s.live }).m[0].s; s.receive(new ArrayBuffer(8)); say('metin olmayan veri', s.stage === 'end' && s.why === 'odd'); }
}

head('7. RÖVANŞ VE AYRILMA');
{ let first = 0; const g = new Pair({ seed: 41, secs: 500, choice: { draw: 'draw' }, begin: (g) => { for (const x of g.m) x.again = true; }, stop: (g) => { if (!first && g.m[0].s.S) { first = g.m[0].s.terms!.seed; for (const x of g.m) x.eager = false; } return g.m.every((x) => x.s.terms?.id === 2 && (x.s.stage === 'over' || x.s.stage === 'end')); } }), [a, b] = g.m, way = (x: Machine) => x.stages.join().replace(/trial,card,match,over$/, 'trial,match,over') /* there only for a moment, nobody is asked */;
  say('ikisi de isteyince yeni maç, ikinci onay sorulmaz', way(a) === 'greet,trial,card,match,over,greet,trial,match,over' && way(b) === way(a) && !g.split, g.split || g.ends); say('aynı koşullar, başka zar', a.s.terms!.seed !== first && a.s.terms!.seed === b.s.terms!.seed && a.s.terms!.home === CHOICE.home); }
{ const g = new Pair({ seed: 42, secs: 300, choice: { draw: 'draw' }, begin: (g) => { g.m[0].again = true; }, stop: (g) => g.m.every((x) => x.s.stage === 'over') && g.w.t > 0 && g.m[1].s.yes[0] }); say('biri isterse öteki görür', g.m[1].s.yes.join() === 'true,false' && g.m[0].s.stage === 'over'); g.m[1].s.leave(); g.w.until(g.w.t + 2000); say('öteki ayrılırsa söylenir, sonuç kalır', g.ends === 'left/quit' && g.m.every((x) => x.s.settled)); }
{ const g = new Pair({ seed: 43, secs: 60, choice: { half: 60 }, at: [[9000, (g) => g.m[0].s.leave()]] }); say('maçın ortasında ayrılan: ötekine hemen söylenir', g.ends === 'quit/left' && g.m[1].ended - g.m[0].ended < 200, g.ends); }
{ const g = new Pair({ secs: 60, begin: (g) => { for (const x of g.m) x.eager = false; }, at: [[9000, (g) => g.m[1].s.closed()]], stop: (g) => g.w.t > 9100 }); say('kapanan kanal', g.m[1].s.why === ('left' satisfies End)); }
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
