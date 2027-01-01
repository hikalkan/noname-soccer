// node --experimental-transform-types tools/lastroar.ts [endings] - SON TOP: can you hear that this is the last attack, and how it ends? What reaches the loudspeakers, without a browser
// 1. one attack put up by hand: they get up for it, hold their breath for the shot, and every way it can end lets go of them at once
// 2. the whistle, and whatever is not the usual: level, won, lost, extra time, penalties, a goal in it, a side that is ahead, a long wait, nothing in it
// 3. the engine: pause and F8, M, the levels, no new sounds, no singing, the commentator is left alone
// 4. real endings out of real play, each of them heard with the sign and without it: the same match, no louder, nobody is left with his breath held
//    [endings] = matches played for it, 240. Not every one gets a last attack and few of those are goals: 80 matches gave 36 of them and 4 goals, too few to say anything about goals. What became of every single match is printed
import { readFileSync } from 'node:fs';
import type { Side } from '../src/game/people.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Ev } from '../src/game/types.ts';
import { digest } from '../src/net/frames.ts';

const T0 = Date.now(), DT = 1 / 60, ENDINGS = +(process.argv[2] ?? 240), IDLE = newInput(), SIDES: readonly Side[] = [0, 1];
const f2 = (x: number) => x.toFixed(2), dB = (a: number, b: number) => 20 * Math.log10(a / b), db = (a: number, b: number) => `${dB(a, b).toFixed(1)} dB`, root = (l: number[]) => Math.sqrt(l.reduce((s, x) => s + x * x, 0)), most = (l: number[]) => l.reduce((m, x) => Math.max(m, x), 0), mean = (l: number[]) => l.reduce((s, x) => s + x, 0) / (l.length || 1), mid = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); }, head = (t: string) => console.log('\n' + t);
/** dice of this file, so that every run says the same: the engine varies its recordings */
let die = 1; Math.random = () => { die = (Math.imul(die, 1103515245) + 12345) & 0x7fffffff; return die / 0x80000000; };

// ------------------------------------------------------------------ an audio context made of cardboard, as in terrace.ts
let clock = 0, made: Node[] = [];
class Param {
  base: number; list: { t: number; v: number; k: number }[] = []; constructor(v: number) { this.base = v; } get value() { return this.at(clock); } set value(v: number) { this.base = v; }
  at(t: number) { let x = this.base, on: { t: number; v: number; k: number } | null = null; const to = (u: number) => { if (on) x = on.k ? on.v + (x - on.v) * Math.exp(-(u - on.t) / on.k) : on.v; }; for (const e of this.list) { if (e.t > t) break; to(e.t); on = e; } to(t); return x; }
  setTargetAtTime(v: number, t: number, k: number) { if (t <= clock) { this.base = this.at(clock); this.list = [{ t: clock, v, k }, ...this.list.filter((e) => e.t > clock)]; } else this.list = [...this.list, { t, v, k }].sort((a, b) => a.t - b.t); }
  setValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } linearRampToValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } exponentialRampToValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } cancelScheduledValues(t: number) { this.list = this.list.filter((e) => e.t < t || e.t <= clock); }
}
class Node {
  made: string; to: Node[] = []; gain = new Param(1); pan = new Param(0); frequency = new Param(350); Q = new Param(1); detune = new Param(0); playbackRate = new Param(1); threshold = new Param(0); ratio = new Param(1); attack = new Param(0); release = new Param(0); buffer: any = null; loop = false; from = -1;
  constructor(made: string) { this.made = made; } connect(n: Node) { this.to.push(n); return n; } disconnect() { this.to = []; } start(t = 0) { this.from = t; } stop() {}
  /** how much of it gets to n */ reach(n: Node): number { if (this === n) return 1; let s = 0; for (const x of this.to) s += x.reach(n); return (this.made === 'Gain' ? this.gain.value : 1) * s; }
}
const make = (k: string) => () => { const n = new Node(k); made.push(n); return n; }, ctx = { sampleRate: 48000, state: 'running', destination: new Node('end'), get currentTime() { return clock; }, resume: async () => {}, suspend: async () => {}, ...Object.fromEntries(['Gain', 'StereoPanner', 'BiquadFilter', 'BufferSource', 'Oscillator', 'Convolver', 'DynamicsCompressor', 'WaveShaper'].map((k) => ['create' + k, make(k)])) };
Object.assign(globalThis, { location: { search: '?voice=off' }, localStorage: { getItem: () => null, setItem: () => {} }, document: { hidden: false, addEventListener: () => {} }, AudioContext: class { constructor() { return ctx; } } });
const { Sound } = await import('../src/audio/audio.ts'), INDEX = JSON.parse(readFileSync(new URL('../public/assets/sound.json', import.meta.url), 'utf8')) as Record<string, { d: number; a?: number; b?: number }[]>;
const BEDS = ['calm', 'hot'], SHOUTS = ['miss', 'gasp', 'clap', 'goal', 'win', 'hush', 'boo', 'ole', 'chant'];

/** The real engine with a match on it. One at a time: they share the clock */
class Ground {
  s = new Sound() as any; S: Sim; /** every recording: when it was asked for, and when it begins */ heard: { kind: string; said: number; t: number }[] = []; party: -1 | 0 | 1 = 0; hush = false;
  constructor(S: Sim) {
    clock = 0; made = []; die = 7; this.S = S; const { s } = this; s.ir = { sampleRate: 48000 }; s.prep = Promise.resolve(); s.attach(Object.fromEntries(Object.entries(INDEX).map(([k, l]) => [k, l.map((e) => ({ b: { duration: e.d, kind: k }, a: e.a ?? 0, z: e.b ?? e.d, t: '' }))])));
    void s.start(); s.startSong('none'); s.onPlay = (kind: string, _i: number, t: number) => this.heard.push({ kind, said: clock, t }); s.chantT = 1e9; s.match();
  }
  /** one picture, dt = 0 while the game is paused */
  frame(dt = DT) { clock += DT; this.s.update(dt, { S: this.S, party: this.party, hush: this.hush, alone: 0 }, 1); }
  /** what app.ts makes of the events: the stands hear all of them first, then goal, extra time and the end have their own applause */
  pump() {
    const { S, s } = this, E = S.events.splice(0), our = (t: number) => !t || S.manned(1); for (const e of E) s.hear(e, S);
    for (const e of E) if (e.e === 'goal') { if (our(e.team)) s.roar(1.15); else s.silence(); this.party = our(e.team) ? 1 : -1; } else if (e.e === 'extra') s.roar(0.4); else if (e.e === 'phase' && e.p === 'full') { if (S.winner < 0) s.roar(0.3); else if (our(S.winner)) s.win(); } else if (e.e === 'phase' && e.p === 'kickoff') this.party = 0;
    return E;
  }
  /** loudness of these at the loudspeakers, now */
  out(kinds: readonly string[]) { return root(made.filter((n) => n.made === 'BufferSource' && n.from >= 0 && n.from <= clock && kinds.includes(n.buffer?.kind) && (n.loop || clock < n.from + n.buffer.duration)).map((n) => n.reach(this.s.master) * this.s.master.gain.value)); }
  get beds() { return this.out(BEDS); } get all() { return this.out([...BEDS, ...SHOUTS]); }
  /** how much of the stands is let through, 1 = all of it */ get open() { return this.s.crowd.gain.value / 0.8; }
  /** what has been shouted since then, in the order it is heard */ since(t: number) { return [...new Set(this.heard.filter((h) => h.said >= t - 1e-6).sort((a, b) => a.t - b.t).map((h) => h.kind))].join('+') || 'yok'; }
}

// ------------------------------------------------------------------ put up by hand
interface Setting { side?: Side; score?: [number, number]; period?: number; cfg?: object; two?: boolean; /** is it the last attack? */ sign?: boolean }
class Scene extends Ground {
  side: Side;
  constructor({ side = 0, score = [1, 1], period = 2, cfg = { draw: true }, two = false, sign = true }: Setting = {}) {
    const S = new Sim({ half: 145, difficulty: 0.76, seed: 5, human: false, ...cfg }, [0.8, 0.8]); super(S); this.side = side; Object.assign(S, { phase: 'play', set: null, score: [...score], period }); S.time = S.len; S.events.length = 0; if (two) S.manned = () => true;
    this.ball(50).run(6); if (sign) this.sign(side);
  }
  /** lastattack.ts has given it to them. Whether it counts the match says itself */
  sign(side: Side | -1) { (this.S as any).last.side = side; return this; }
  man(i: number, t: number = this.side) { return this.S.ps[t * 11 + i]; }
  /** they have it m metres in front of the goal and run at v m/s, five defenders behind the ball */
  ball(m: number, v = 0) {
    const { S, side } = this, d = S.dir[side], b = S.ball, p = this.man(9); for (const q of S.ps) if (q.team !== side && q.idx) Object.assign(q, { x: (q.idx <= 5 ? 1 : -1) * (F.HX - 1) * d, z: q.idx * 3 - 16, state: 'move' });
    Object.assign(b, { x: (F.HX - m) * d, z: 0, vx: v * d, vz: 0, owner: p, shot: null, lastTeam: side }); Object.assign(p, { x: b.x, z: 0, vx: b.vx, vz: 0 }); return this;
  }
  shoot(m = 16, v = 24) { const { S } = this, by = this.man(9); S.shotFrom = m; S.lastShot = { by, t: S.now }; Object.assign(S.ball, { owner: null, vx: v * S.dir[this.side], shot: { by, t: 0, on: true, fine: false, dist: m, pen: false } }); return this; }
  tell(...E: Ev[]) { this.S.events.push(...E); this.pump(); return this; }
  run(secs: number, each?: () => void, dt = DT) { for (let i = 0; i < Math.round(secs * 60); i++) { const b = this.S.ball; this.S.now += dt; b.x += b.vx * dt; if (b.owner) b.owner.x = b.x; this.frame(dt); each?.(); } return this; }
  /** the referee ends it, as the match does it */
  whistle() { (this.S as any).finish(); this.pump(); return this; }
}
const ENDS = {
  'tutuldu': (P: Scene) => { const gk = P.man(0, 1 - P.side); Object.assign(P.S.ball, { shot: null, owner: gk, lastTeam: gk.team, vx: 0 }); P.tell({ e: 'save', gk, caught: true, hot: false, by: P.man(9), kind: 'low' }); },
  'çelindi': (P: Scene) => { Object.assign(P.S.ball, { shot: null, vx: 0 }); P.tell({ e: 'save', gk: P.man(0, 1 - P.side), caught: false, hot: false, by: P.man(9), kind: 'low' }); },
  'direk': (P: Scene) => { P.S.ball.vx *= -0.3; P.tell({ e: 'post', hot: false }); },
  'blok': (P: Scene) => { Object.assign(P.S.ball, { shot: null, vx: 0 }); P.tell({ e: 'block', p: P.man(4, 1 - P.side), by: P.man(9), v: 20, hot: false }); },
  'yakın aut': (P: Scene) => out(P, true), 'uzak aut': (P: Scene) => out(P, false),
  'gol': (P: Scene) => { const { S, side } = P; S.score[side]++; S.lastGoal = side; S.ball.vx = 0; S.events.push({ e: 'goal', team: side, by: P.man(9), own: false, hot: false, dist: 16, how: 'shot', pen: false }); S.setPhase('goal'); P.pump(); },
} as const;
/** wide of the goal: a goal kick nobody waits for */
function out(P: Scene, close: boolean) { const { S } = P, foe = (1 - P.side) as Side; Object.assign(S.ball, { shot: null, vx: 0 }); (S as any).last.side = -1; S.phase = 'dead'; S.set = { kind: 'goalkick', team: foe } as Sim['set']; P.tell({ e: 'miss', by: P.man(9), close, pen: false }); }
/** from 34 metres to 16, and the shot. t = when it is struck */
const attack = (o: Setting = {}) => { const P = new Scene(o); P.ball(34, 6).run(3); const top = P.all, t = clock; P.shoot(16); return { P, top, t }; };

head('1. SON HÜCUMUN SESİ');
{
  const course = (o: Setting) => { const P = new Scene(o), L: number[] = [], from = clock; P.ball(40, 6); for (let i = 0; i < 4; i++) L.push(P.run(1).beds); return { L, claps: P.since(from) }; }, on = course({}), off = course({ sign: false }), them = course({ side: 1 }), plain = course({ side: 1, sign: false }), row = (l: number[]) => l.map(f2).join(' ');
  check('hücumla birlikte yükseliyor, aynı hücumun işaretsizinden yukarıda', on.L.every((x, i) => (!i || x > on.L[i - 1] - 0.01) && x >= off.L[i]) && dB(on.L[1], off.L[1]) > 0.5, `34/28/22/16 m: ${row(on.L)}, son atak değilken ${row(off.L)}`);
  check('konuğun son hücumunda da, ama kısık kalıyor', them.L.every((x, i) => x >= plain.L[i] && x < on.L[i]), row(them.L)); check('kendi takımını bir kez ayağa kaldırıyor, rakibi alkışlamıyor', on.claps === 'clap' && off.claps === 'yok' && them.claps === 'yok', `${on.claps} / ${off.claps} / ${them.claps}`);
}
for (const side of SIDES) {
  const { P, top } = attack({ side }); let low = 9; P.run(0.4, () => { low = Math.min(low, P.all); }); const off = attack({ side, sign: false }); let same = 9; off.P.run(0.4, () => { same = Math.min(same, off.P.all); });
  check(`${side ? 'konuk' : 'ev sahibi'} vurunca nefesler tutuluyor, sıradan şutta tutulmuyor`, dB(low, top) < -5 && low > 0.15 && dB(same, off.top) > -1.5, `${db(low, top)}, sıradan şutta ${db(same, off.top)}`);
}
{
  /** seconds from the decision until nine tenths of the stands are back, what is shouted, and what is left of the beds two seconds after the whistle */
  const end = (side: Side, what: keyof typeof ENDS) => { const { P } = attack({ side }); P.run(0.4); const t = clock; ENDS[what](P); let back = 0; P.run(0.5, () => { if (!back && P.open > 0.9) back = clock - t; }); return { what, back, said: P.since(t), all: P.all }; };
  for (const side of SIDES) { const L = (Object.keys(ENDS) as (keyof typeof ENDS)[]).map((k) => end(side, k)); check(`${side ? 'konuk' : 'ev sahibi'}: yedi sonun yedisi de nefesi hemen bırakıyor`, L.every((x) => x.back > 0 && x.back < 0.3), `en geç ${f2(most(L.map((x) => x.back)))} s`); check('  ve hepsinin bir cevabı var', L.every((x) => x.said !== 'yok'), L.map((x) => `${x.what}: ${x.said}`).join(', ')); }
  const { P, t } = attack(); let held = 0; P.S.ball.vx = 2; P.run(3, () => { if (P.open < 0.6) held = clock - t; }); check('kimsenin dokunmadığı yavaş topta nefes bir yerde biter', held > 0.8 && held < 1.5 && P.open > 0.95, `${f2(held)} s`);
  const Q = attack().P; Q.run(0.4); ENDS['çelindi'](Q); Q.run(0.6); const loose = Q.beds; Q.shoot(7).run(0.3); const again = Q.open; ENDS['yakın aut'](Q); Q.run(0.4); check('dönen topta ayaktalar, ikinci vuruşta nefes yeniden tutuluyor', loose > 0.7 && again < 0.6 && Q.open > 0.9, `${f2(loose)}, açıklık ${f2(again)} > ${f2(Q.open)}`);
}

// ------------------------------------------------------------------ 2. the whistle and the unusual
head('2. DÜDÜK VE SIRA DIŞI HALLER');
{
  /** an attack that ends like that, the whistle right behind it, and what is heard from there on. fall = what is left of the beds two seconds later, against the moment before the shot */
  const after = (o: Setting, how: keyof typeof ENDS | 'kapıldı') => { const P = new Scene(o); P.ball(34, 6).run(3); const was = P.beds; P.shoot(16); if (how === 'kapıldı') { P.ball(16); P.run(0.3); const q = P.man(4, 1 - P.side); Object.assign(P.S.ball, { owner: q, lastTeam: q.team, vx: 0 }); } else { P.run(0.4); ENDS[how](P); } P.run(2 * DT); const t = clock; P.whistle(); P.run(2); return { P, t, fall: dB(P.beds, was), said: P.since(t), clap: P.heard.find((h) => h.kind === 'clap' && h.said >= t - 1e-6)?.t ?? Infinity }; };
  const draw = after({}, 'tutuldu'), plain = after({ sign: false }, 'tutuldu'); check('berabere bitti: önce inilti, alkış ondan sonra', draw.clap - draw.t > 0.9 && draw.clap - draw.t < 1.5 && plain.clap - plain.t < 0.1, `alkış ${f2(draw.clap - draw.t)} s sonra, eskiden ${f2(plain.clap - plain.t)} s`); check('düdükten sonra gerilim boşalıyor, eskisinden belirgin', draw.fall < -3 && draw.fall < plain.fall - 1, `2 s sonra ${draw.fall.toFixed(1)} dB, eskiden ${plain.fall.toFixed(1)} dB`);
  const lost = after({}, 'kapıldı'); check('vuramadan kaptırdılar: iç çekiş, sonra alkış', lost.said === 'miss+clap', lost.said); const down = after({ score: [0, 1] }, 'kapıldı'); check('yenik bittiyse yalnız iç çekiş', down.said === 'miss', down.said); const beaten = after({ side: 1, score: [0, 1] }, 'yakın aut'); check('konuk öndeyken son topu kaçırdı ve kazandı: alkış yok', beaten.said === 'yok', beaten.said);
  const won = after({ side: 1, score: [1, 0] }, 'tutuldu'); check('galibiyet düdüğü: yalnız zafer, eski tepkiden iz yok', won.said === 'win+goal' && won.P.out(['clap', 'miss', 'gasp']) < 0.02 && won.P.beds > 0.7, `${won.said}, yatak ${f2(won.P.beds)}`);
  const extra = after({ cfg: { extra: true } }, 'yakın aut'); check('uzatmaya gidiyor: inilti, sonra alkış', extra.P.S.next === 'extra' && extra.clap - extra.t > 0.9, `alkış ${f2(extra.clap - extra.t)} s sonra`);
  const pens = after({ side: 1, cfg: {} }, 'kapıldı'), late = after({ side: 1, period: 4, cfg: { extra: true } }, 'kapıldı'); check('90 ve 120. dakikada penaltılara kalan konuk hücumu: rahatlama alkışı', [pens, late].every((x) => x.P.S.next === 'shootout' && x.said === 'clap'), `${pens.said} / ${late.said}`);
}
{
  const P = attack().P; P.run(0.4); ENDS.gol(P); let back = 0; const t = clock; P.run(0.6, () => { if (!back && P.open > 0.9) back = clock - t; }); const roar = P.out(['goal']), old = P.out(['miss', 'gasp']), from = clock; P.run(3); P.S.afterGoal(1); P.pump(); P.run(0.5); P.S.phase = 'play'; P.run(0.1); P.whistle(); const at = clock; P.run(1); check('90+ gol: patlama tam seviyede, altında ne inilti ne nefes', back < 0.25 && roar > 0.9 && !old && P.since(from).indexOf('gasp') < 0, `${f2(back)} s'de açık, gol ${f2(roar)}`); check('  santra ve bitiş düdüğünde son top bir daha duyulmuyor', P.since(at).indexOf('miss') < 0 && P.open > 0.95, P.since(at));
}
{
  const { P, top } = attack({ score: [2, 1] }); let low = 9; P.run(0.4, () => { low = Math.min(low, P.all); }); check('öndeki takım oynuyor: abartı yok', dB(low, top) > -3.5 && dB(low, top) < -0.5 && P.since(0).indexOf('clap') < 0, db(low, top)); const two = attack({ side: 1, two: true }).P; check('iki kişi karşılıklı: konuğun da tribünü var', two.since(0) === 'clap');
  const N = new Scene(); N.ball(45).run(0.2); const n = clock; N.whistle(); N.run(1); const K = N.since(n), at = N.heard.find((h) => h.said >= n - 1e-6)!.t - n; check('umut yoksa iç çekiş de yok, alkış beklemiyor', K === 'clap' && at < 0.1, `${K}, ${f2(at)} s sonra`);
}
{
  const same = (name: string, o: Setting) => { const L = [true, false].map((sign) => { const { P } = attack({ ...o, sign }), l: number[] = []; P.run(0.4, () => l.push(P.all)); ENDS['yakın aut'](P); P.run(1, () => l.push(P.all)); return l; }); check(`${name}: birebir eskisi gibi`, L[0].every((x, i) => x === L[1][i])); }; same('ilk yarı', { period: 1 }); same('uzatmanın ilk yarısı', { period: 3 }); same('iki fark', { score: [3, 1] }); same('seri penaltılar', { period: 5 });
  // a free kick for a person who takes his time: they stand there and wait, and it does not grow into a constant roar
  const P = new Scene(); P.ball(22, 0).run(1.5); P.S.phase = 'setpiece'; P.S.set = { kind: 'freekick', team: 0 } as Sim['set']; P.S.ball.owner = null; P.run(4); const t = clock, early = P.beds; let top = 0, low = 9; P.run(40, () => { top = Math.max(top, P.beds); low = Math.min(low, P.open); }); check('serbest vuruşu 40 s bekletmek uğultuyu büyütmüyor, nefes tutturmuyor', top <= early * 1.02 && low > 0.98 && P.since(t) === 'yok', `${f2(early)} > ${f2(P.beds)}, ${P.since(t)}`); P.S.phase = 'play'; P.S.set = null; P.shoot(22).run(0.3); check('  vurulunca tutuluyor', P.open < 0.6, f2(P.open));
  const Q = new Scene(); Q.ball(11, 0).run(1); Q.S.phase = 'setpiece'; Q.S.set = { kind: 'penalty', team: 0 } as Sim['set']; Q.hush = true; const w = clock; Q.run(3); const quiet = Q.beds; Q.run(6); check('penaltı beklenirken penaltının kendi sessizliği, üstüne bir şey yok', Q.since(w) === 'yok' && Q.open > 0.98 && Q.beds <= quiet + 0.01, `${f2(quiet)} > ${f2(Q.beds)}`);
}

// ------------------------------------------------------------------ 3. the engine
head('3. SES MOTORU');
{
  const { P } = attack(), osc = made.filter((n) => n.made === 'Oscillator').length; P.run(0.3); const open = P.open, low = P.all, n = P.heard.length; P.run(5, undefined, 0); const rest = P.all; check('duraklatınca ve F8 notunda nefes yerinde bekliyor, ses çıkmıyor', P.heard.length === n && rest < low * 0.6 && rest > 0, `${f2(low)} > ${f2(rest)}`); P.run(0.1); check('  devam edince kaldığı yerden', Math.abs(P.open - open) < 0.25 && P.open < 0.75, `${f2(open)} > ${f2(P.open)}`); ENDS.direk(P); P.run(0.5); check('  ve çözülüyor', P.open > 0.9);
  check('yeni ses üretilmiyor, müzik yok, spikerin yolu ve saha aynı seviyede', made.filter((x) => x.made === 'Oscillator').length === osc && P.s.song === 'none' && Math.abs(P.s.voice.gain.value - 1) < 1e-6 && Math.abs(P.s.sfx.gain.value - 1.05) < 1e-6 && Math.abs(P.s.give.gain.value - 1) < 1e-6);
  const level = (v: number, mute = false) => { const A = new Scene(); A.s.setLevel('crowd', v); A.s.setMuted(mute); A.ball(34, 6).run(3); const before = A.all; A.shoot().run(0.4); return { before, held: A.all }; }, full = level(1), half = level(0.5), none = level(0), mute = level(1, true); check('tribün ayarı nefese de uyuyor, sıfır ve M sessiz', Math.abs(half.held / full.held - 0.5) < 0.08 && most([none.before, none.held, mute.before, mute.held]) < 1e-3, `${f2(full.held)} / ${f2(half.held)} / ${none.held.toFixed(4)} / ${mute.held.toFixed(4)}`);
  const sing = (sign: boolean) => { const A = new Scene({ sign }); A.ball(44); A.s.chantT = 0.5; const t = clock; A.run(3); return A.since(t).includes('chant'); }; check('son hücumun içinde tezahürat başlamıyor, öteki dakikalarda sürüyor', !sing(true) && sing(false));
}

// ------------------------------------------------------------------ 4. real endings
head(`4. GERÇEK OYUNDAN ${ENDINGS} SON`);
{
  interface Told { side: number; /** metres to the goal line when the time was up */ from: number; goal: boolean; next: string; tops: number[]; /** s with less than 70 % of the stands, one by one */ holds: number[]; /** and s of that with the ball no longer in play */ stuck: number; /** pictures with less than 90 % of them, long after the whistle */ late: number; /** one shout is two recordings, left and right */ shouts: number; print: number; shots: number; ms: number }
  /** A close match runs until somebody is on his way to the goal, then the time is up. From there on the match does everything itself. sign = false: the engine is never told whose last attack it is. A match without such an ending says why */
  const play = (n: number, sign: boolean): Told | string => {
    const S = new Sim({ half: 600, difficulty: [0.45, 0.76, 0.95][n % 3], seed: 8100 + n, human: false, ...[{ draw: true }, {}, { extra: true }, { extra: true }][n % 4] }, [0.8, 0.8]) as any, G = new Ground(S), r: Told = { side: -1, from: 0, goal: false, next: '', tops: [], holds: [], stuck: 0, late: 0, shouts: 0, print: 0, shots: 0, ms: 0 };
    if (!sign) Object.defineProperty(S, 'lastAttack', { get: () => -1 }); S.period = n % 4 === 3 ? 4 : 2; S.score = [[1, 1], [1, 0], [0, 1], [1, 1], [2, 2]][n % 5]; S.lastMinute = true; S.placeKickoff(n & 1); S.setPhase('kickoff'); let up = false, end = 0, hold = 0, from = 0, count = 0;
    for (let i = 0; i < 9000 && end < 180; i++) {
      S.step(DT, IDLE); const o = S.ball.owner; if (!up && S.phase === 'goal') return 'süre dolmadan gol oldu'; if (!up && i > 400 && S.phase === 'play' && o?.idx && (S.goalX(o.team) - o.x) * S.dir[o.team] < 26 && Math.abs(o.z) < 18 && o.vx * S.dir[o.team] > 2) { up = true; Object.assign(S, { addT: 0, over: 0, time: S.len }); from = clock; r.from = (S.goalX(o.team) - o.x) * S.dir[o.team]; }
      for (const e of G.pump()) if (up && e.e === 'goal') r.goal = true; else if (up && e.e === 'kick' && S.ball.shot?.by === e.p) r.shots++; const t0 = performance.now(); G.frame(); r.ms += performance.now() - t0; count++;
      if (up) { r.side = Math.max(r.side, S.last.close ? S.last.side : -1); r.tops.push(G.all); const held = G.open < 0.7; if (held) hold += DT; else if (hold) { r.holds.push(hold); hold = 0; } if (held && S.phase !== 'play') r.stuck += DT; if (S.phase === 'half' || S.phase === 'full') { end++; if (G.open < 0.9 && end > 24) r.late++; } if (S.phase === 'goal' && S.phaseT > 2) S.afterGoal((1 - S.lastGoal) as Side); }
      if (i % 30 === 0 && up) r.print = (Math.imul(r.print, 31) + digest(S)) | 0;
    }
    if (!end) return up ? '150 s içinde bitiş düdüğü yok' : '150 s içinde kaleye giden yok'; r.next = S.phase === 'full' ? 'bitti' : S.next; r.shouts = G.heard.filter((h) => h.t >= from).length / 2; r.ms /= count; return r;
  };
  const began = Date.now(), runs = Array.from({ length: ENDINGS }, (_, n) => ({ n, on: play(n, true), off: play(n, false) })), secs = (Date.now() - began) / 1000;
  /** what became of a match: every one of them is in one of these, counted or not */
  const fate = ({ on, off }: (typeof runs)[number]) => typeof on === 'string' ? on : typeof off === 'string' ? `işaretsizinde ${off}` : on.side < 0 ? 'son atak sayılmadı, düdük geldi' : on.goal ? 'son atak, gol' : 'son atak, golsüz';
  console.log(`     ${ENDINGS} maç ikişer kez oynandı, ${secs.toFixed(0)} s. Hepsinin akıbeti, maç numaralarıyla:`);
  for (const k of [...new Set(runs.map(fate))].sort()) { const l = runs.filter((x) => fate(x) === k), m = l.flatMap(({ on }) => typeof on === 'string' ? [] : [on.from]); console.log(`     ${l.length} x ${k}${m.length ? ` (süre dolunca kale çizgisine ${Math.min(...m).toFixed(1)}-${most(m).toFixed(1)} m)` : ''}: ${l.map((x) => x.n).join(' ')}`); }
  const all = runs.filter((x): x is { n: number; on: Told; off: Told } => typeof x.on !== 'string' && typeof x.off !== 'string' && x.on.side >= 0), on = all.map((x) => x.on), goals = on.filter((r) => r.goal), dry = on.filter((r) => !r.goal), of = (k: string) => on.filter((r) => r.next === k).length, holds = on.flatMap((r) => r.holds);
  console.log(`     ${all.length} son atak: ${goals.length} gol, ${dry.length} golsüz; ${of('bitti')} maç bitti, ${of('extra')} uzatma, ${of('shootout')} penaltılar; ${on.reduce((n, r) => n + r.shots, 0)} şut, ${holds.length} kez nefes tutuldu`);
  check('her türden yeterince var', goals.length > 4 && dry.length > 15 && ['bitti', 'extra', 'shootout'].every((k) => of(k) > 1) && SIDES.every((t) => on.filter((r) => r.side === t).length > 5), `gol ${goals.length} (en az 5), golsüz ${dry.length} (en az 16), bitti/uzatma/penaltılar ${['bitti', 'extra', 'shootout'].map(of).join('/')} (en az 2), ev sahibi/konuk ${SIDES.map((t) => on.filter((r) => r.side === t).length).join('/')} (en az 6)`); check('ses maçı değiştirmiyor: işaretli ve işaretsiz aynı maç', all.every((x) => x.on.print === x.off.print));
  check('nefes kısa: her tutuş bir şut kadar', holds.length > 10 && most(holds) < 1.5, `ortanca ${f2(mid(holds))}, en uzun ${f2(most(holds))} s`); check('golde, autta, düdükte kimse nefesini tutmuş kalmıyor', on.every((r) => r.stuck < 0.25 && !r.late), `en çok ${f2(most(on.map((r) => r.stuck)))} s`);
  const peak = (r: Told) => most(r.tops); check('tepe ve ortalama yükselmiyor: limitere yeni yük yok', most(on.map(peak)) <= most(all.map((x) => peak(x.off))) * 1.03 && mean(all.map((x) => mean(x.on.tops))) <= mean(all.map((x) => mean(x.off.tops))) * 1.02, `tepe ${f2(most(all.map((x) => peak(x.off))))} > ${f2(most(on.map(peak)))}, ortalama ${f2(mean(all.map((x) => mean(x.off.tops))))} > ${f2(mean(all.map((x) => mean(x.on.tops))))}`);
  const more = mean(all.map((x) => x.on.shouts - x.off.shouts)); check('son başına en çok bir ses fazla', more < 1 && all.every((x) => x.on.shouts - x.off.shouts <= 2), `ortalama +${f2(more)}, en çok +${most(all.map((x) => x.on.shouts - x.off.shouts))}`); check('bir karede yük', mean(on.map((r) => r.ms)) < 0.5, `${(mean(on.map((r) => r.ms)) * 1000).toFixed(0)} µs, karton motorla birlikte`);
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
