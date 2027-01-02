// node tools/localplay.ts - two people at one computer: the match for one is still the match for one, two against each other are equal, two together never get in each other's way, and everybody's hardware is his own
// node tools/localplay.ts --iz   prints the fingerprints of section 1 (to be renewed on purpose, when the football itself has changed)
import { registerHooks } from 'node:module';
import { Controls, KEYS, PAD, stick, type KeyMap, type PadMap } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { BEATS, felt, Rumble, type Beat } from '../src/core/rumble.ts';
import type { Control } from '../src/game/control.ts';
import type { Side } from '../src/game/people.ts';
import { Sim, SWEET } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60; let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t), sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

/** what a person has in front of him: his side and the man he plays */
interface Place { team: Side; man: Pl }
/** Somebody with a pad: runs, passes, shoots, tackles, tricks, all of it through the buttons and nothing else. */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 40;
  constructor(seed: number) { this.R = new Rng(seed); }
  step(s: Sim, me: Place) {
    const { I, R } = this, p = me.man, b = s.ball, d = s.dir[me.team], gx = s.goalX(me.team), own = b.owner === p, set = s.set?.taker === p, dg = Math.hypot(gx - p.x, p.z), press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 12; };
    let x = own || set ? gx - d * 5 - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.2) : b.z + b.vz * 0.25 - p.z; const l = Math.hypot(x, z) || 1; x /= l; z /= l;
    if (own && Math.sin(s.now * 1.7 + p.id) > 0.6) z += 0.6; I.sprint = Math.sin(s.now * 0.9 + p.id) > -0.4; this.wait--;
    if (s.pk && s.phase !== 'play') { x = 0; z = Math.sin(s.now * 3 + p.id); if (s.pk.taker === p && !this.key && this.wait < 0 && s.phaseT > 0.7) press('shoot', 31); }
    else if (s.pk && s.pk.t < 0.1 && s.pk.gk === p) z = Math.sin(s.now * 5);
    else if (!this.key && this.wait < 0) {
      if (set && s.phase !== 'play') press(s.set!.kind === 'corner' ? 'lob' : s.set!.kind === 'freekick' && dg < 28 ? 'shoot' : 'pass', R.int(4, 30));
      else if (own && !p.idx) press(R.pick(['pass', 'lob', 'shoot']), R.int(4, 25)); else if (own && dg < 23) press('shoot', R.int(14, 40)); else if (own && R.chance(0.03)) press(R.pick(['pass', 'pass', 'through', 'lob', 'change']), R.int(4, 24));
      else if (!own && b.owner && b.owner.team !== me.team && l < 5 && R.chance(0.08)) press(R.pick(['tackle', 'tackle', 'slide']), R.int(3, 40)); else if (!own && !b.owner && b.target === p && R.chance(0.04)) press(R.pick(['pass', 'shoot', 'through']), R.int(4, 24)); else if (!own && R.chance(0.004)) press('change', 3);
    }
    const m = Math.max(1, Math.hypot(x, z)); I.mx = x / m; I.mz = z / m; if (--this.left < 0) this.key = '';
    for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** what the game does around the simulation: everybody back after a goal, on after the break */
const usher = (s: Sim) => { if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); };

// ------------------------------------------------------------------
head('1. SOLO PLAY  compare every step with the recorded matches');
{
  class Print { h = 2166136261; add(v: number) { this.h = Math.imul(this.h ^ Math.round(v * 1e6), 16777619) >>> 0; } get hex() { return this.h.toString(16).padStart(8, '0'); } }
  const mark = (H: Print, s: Sim) => { const b = s.ball; for (const v of [b.x, b.y, b.z, b.vx, b.vz, s.charge, s.cue, s.meter[0], s.meter[1], s.ctrl.id, s.aimAt?.id ?? -1, s.count, s.score[0], s.score[1], s.rng.s]) H.add(v); for (const p of s.ps) { H.add(p.x); H.add(p.z); H.add(p.face); H.add(p.t); } };
  /** a whole match, every step of it in one number. With `seats` they are named to the match, and the buttons go in as a row, one for each of them, as with two people */
  const single = (seed: number, difficulty: number, human: boolean, extra: boolean, seats?: readonly Side[]) => {
    const s = new Sim({ half: 70, difficulty, seed, human, extra, style: STYLES[seed % 5], seats }, [0.8, 0.82]), hand = new Hand(seed * 7 + 1), H = new Print(), none = newInput(); s.setPhase('kickoff'); let n = 0;
    for (; n < 60 * 700 && s.phase !== 'full'; n++) { const I: Input = human ? hand.step(s, { team: 0, man: s.ctrl }) : none; s.step(DT, seats ? [I] : I); s.events.length = 0; mark(H, s); usher(s); }
    return `${H.hex} ${n} ${s.score.join('-')} ${s.so ? s.so.kicks.map((k) => k.filter(Boolean).length).join('/') : ''}`.trim();
  };
  // Ten solo matches and two CPU matches. Renewed for 2.2.0, when a man who lets go of the arrow at pace no longer shielded the ball in the same step (tools/brakeshield.ts).
  // 905 and 906 once more in the same version: in 905 a team-mate nobody played had shot a loose ball by himself, in 906 a first-time through ball that a rival had just touched was dropped although it still got to its man (tools/turnoverintent.ts).
  // 902 once more in the same version: whoever steps out for a pressed man does not come from beyond the offside line, steps again when a rival shuts the way to him, and comes on the wing near their goal as well (tools/layback.ts).
  // 904 once more in the same version: a person's high ball counts as well timed by the first press for it, with any button. There D went down twice, the first time 0.13 s after the ball was struck, and the header was clean by the second (tools/headtiming.ts).
  // The first one includes a shootout. Check any simulation change before renewing these with --iz.
  // All but 900, 904 and 908 once more in the same version: a side of the computer that gets the ball out of a crowd on the wing looks up the pitch before it switches, and the man in there finds somebody inside (tools/wingnext.ts). Those three are on KOLAY, where nobody sees any of that.
  // 901, 902, 905 and 909 once more in the same version: a ball that drops past a man who is ready for it with his chest is his only as far as a chest gets, and no leg is up there for it in the next step. Each of them leaves its old trace at such a ball, 68 to 82 cm from the middle of him (tools/chestreach.ts).
  // 910 once more in the same version: shut in on the wing, with nobody on in front of him and his own way shut, the computer no longer plays a ball into a run with hardly anything in hand. It leaves its old trace in the step in which it refuses one, after 71.6 s.
  const WAS = ['e914437b 12435 0-0 4/2', 'a53b12be 10074 1-0', '2a84a465 10514 0-2', '9fd22d85 12637 0-0 0/2', '6c0e1777 10282 1-0', '4f4f46f3 10655 3-0', '12bab3df 10921 2-0', 'f090ece6 12348 0-0 2/4', '1d6e9a6d 14912 2-1', '8ac40cff 13396 1-1 3/2', 'cb9eb69f 9643 1-2', '5330e19e 16944 0-0 2/3'];
  const match = (i: number, seats?: readonly Side[]) => single(900 + i, [0.45, 0.62, 0.76, 0.95][i % 4], i < 10, i % 3 === 2, seats), now = WAS.map((_, i) => match(i)), other = now.filter((v, i) => v !== WAS[i]); if (process.argv.includes('--iz')) console.log(now.map((v) => `'${v}'`).join(', '));
  check('10 solo matches and 2 CPU matches', !other.length, other.length ? `${other.length} traces differ. Use --iz to inspect them before updating the baseline` : '12/12 match, including extra time and shootouts');
  // The ten of one person once more, the way two people are handed to the match: the same hand has to leave the same trace, whatever the football is like. This one is never renewed, a difference is always an error
  const apart = now.slice(0, 10).flatMap((v, i) => { const row = match(i, [0]); return row === v ? [] : [`${900 + i}: [${v}] vs [${row}]`]; });
  check('the same 10 matches with seats: [0] and [input] agree at every step', !apart.length, apart.length ? `${apart.length} matches differ: ${apart.join(' | ')}` : '10/10 match');
}

// ------------------------------------------------------------------
/** a match of two people, looked at before and after every step */
interface Watch { before(): void; after(E: readonly Ev[]): void }
/** `series` = from the final whistle of a draw on, straight to the shoot-out; `through` = what their hands do goes through this before the match gets it, see `desk` */
const play = (seed: number, seats: readonly Side[], o: { half?: number; difficulty?: number; extra?: boolean; swap?: boolean; series?: boolean }, look: (s: Sim) => Watch, through: (I: readonly Input[]) => readonly Input[] = (I) => I) => {
  const s = new Sim({ half: o.half ?? 70, difficulty: o.difficulty ?? 0.76, seed, human: true, extra: o.extra, style: STYLES[seed % 5], seats }, [0.8, 0.86]), w = look(s), hands = [1, 2].map((n) => new Hand(seed * 7 + (o.swap ? 3 - n : n))); if (o.series) Object.assign(s, { score: [1, 1], period: 2, time: s.len, phase: 'half', next: 'shootout' }); else s.setPhase('kickoff');
  for (let n = 0; n < 60 * 900 && s.phase !== 'full'; n++) { w.before(); s.step(DT, through(s.people.all.map((c, i) => hands[i].step(s, c)))); w.after(s.events.splice(0)); usher(s); } return s;
};

head('2. KARŞILIKLI');
{
  const T = { goals: [0, 0], shots: [0, 0], poss: [0, 0], pass: [0, 0], ok: [0, 0], throws: [0, 0], set: [0, 0], own: [0, 0], pens: [0, 0], saves: [0, 0], won: [0, 0], fouls: [0, 0], hot: [0, 0] }, kinds = new Set<string>(); let wrong = 0, ends = 0, turned = 0, extra = 0, order = 0, unlike = 0, deaf = 0, steps = 0, early = '';
  // Why 128 matches: such a match has about 1.1 goals, so 24 of them gave some 25, and the share of one side in 25 goals strays by 0.10 (0.5 / sqrt(goals)) on luck alone: the tolerance of 0.14 was
  // only 1.4 of those, and one honest set of seeds in six fell outside. 128 matches give about 140 goals and 0.042, the same tolerance is 3.3 of those (one in a thousand), and a side that really
  // scored 70% would still be caught nine times out of ten. The first 24 are the matches they always were; what has to be seen or counted often enough is asked of as many matches as before (CORE).
  const CORE = 24, N = 128, more = N / CORE;
  for (let g = 0; g < N; g++) {
    // every pair of matches has the same seed and the same two hands, once on either side
    const s = play(300 + (g >> 1), [0, 1], { half: g % 6 < 2 ? 25 : 70, extra: g % 4 === 1, swap: !!(g & 1) }, (S) => {
      for (let i = 0; i < 11; i++) for (const k of ['speed', 'skill', 'power'] as const) if (S.ps[i][k] !== S.ps[11 + i][k]) unlike++; if (S.sty(0) !== S.sty(1) || S.cpu(1) || S.rival(1) || S.legs(S.ps[14]) !== 1) unlike++;
      let dir = S.dir[0], per = 1, taker: Pl | null = null, his: Control | null = null, kind = '';
      return {
        before() { taker = S.set?.ready ? S.set.taker : null; his = S.who(taker); kind = S.set?.kind ?? ''; const k = S.pk; if (k && S.phase === 'setpiece' && (S.who(k.taker)?.team !== k.taker.team || S.who(k.gk)?.team !== k.gk.team)) order++; },
        after(E) {
          const [a, b] = S.people.all, o = S.ball.owner; steps++; if (a.man.team !== 0 || b.man.team !== 1 || a.man.off || b.man.off || S.who(a.man) !== a || S.who(b.man) !== b) wrong++; if (S.phase === 'play' && o?.idx && o.state === 'move' && !S.who(o)) deaf++;
          if (S.period !== per) { if (S.period < 5) { if (S.dir[0] === -dir && S.dir[1] === dir) turned++; else wrong++; if (S.period > 2) extra++; } per = S.period; dir = S.dir[0]; }
          for (const e of E) {
            if (e.e === 'kick') { const t = e.p.team; if (e.kind === 'gkthrow' || e.kind === 'gkkick') T.throws[t]++; if (e.hot) T.hot[t]++; if (e.p === taker) { T.set[t]++; if (his === S.people.all[t]) T.own[t]++; if (g < CORE) kinds.add(kind + t); } }
            if (e.e === 'save') T.saves[e.gk.team]++; if (e.e === 'so') T.pens[e.team]++; if (e.e === 'foul') T.fouls[e.by.team]++;
          }
        },
      };
    });
    if (s.phase === 'full') ends++; for (const t of [0, 1]) { T.goals[t] += s.score[t]; T.shots[t] += s.stats.shots[t]; T.poss[t] += s.stats.poss[t]; T.pass[t] += s.stats.pass[t]; T.ok[t] += s.stats.passOk[t]; } const w = s.so ? s.so.won : s.score[0] > s.score[1] ? 0 : s.score[0] < s.score[1] ? 1 : -1; if (w >= 0) T.won[w]++;
    if (g === CORE - 1) early = T.goals.join(' / ');
  }
  const share = (a: number[]) => a[0] / Math.max(1, sum(a)), even = (a: number[], tol: number) => Math.abs(share(a) - 0.5) < tol, pc = (a: number[]) => a.join(' / ');
  check(`${N} maç sonuna kadar oynanır, her maçın kazananı belli`, ends === N && sum(T.won) === N, `P1 ${T.won[0]}, P2 ${T.won[1]}`); check('iki taraf da adam adam aynı hız, beceri ve güçte, zorluk kimseye işlemez', unlike === 0); check('herkes hep kendi tarafında, sahadaki birini oynar', wrong === 0, `${steps} adım`); check('topu süren her saha oyuncusu bir kişinin elinde', deaf === 0);
  check('devrede ve uzatmada kaleler ikisi için de değişir', turned > N, `${turned} kez, ${extra} uzatma devresi`); check('duran topları iki tarafta da kişi kullanır', T.set.every((n) => n > 60 * more) && pc(T.own) === pc(T.set), pc(T.own)); check('santra, taç, korner, frikik, kale vuruşu ve penaltı iki tarafta da görüldü', ['kickoff', 'throwin', 'corner', 'freekick', 'goalkick', 'penalty'].every((k) => kinds.has(k + 0) && kinds.has(k + 1)));
  check('kaleciler topu dağıtır', T.throws.every((n) => n > 10 * more), pc(T.throws)); check('penaltıda atan da kurtaran da insandır', order === 0 && sum(T.pens) > 40 * more, `seri penaltı ${pc(T.pens)}`);
  // 40 each is the least that says anything: with 80 goals luck is worth 0.056, and the tolerance below is still 2.5 of those
  check('üstünlüğü ölçmeye yetecek gol iki tarafta da var', T.goals.every((n) => n >= 40), `${pc(T.goals)}, ilk ${CORE} maçta ${early}`);
  check('aynı eller, taraflar değişince oyun ortada', even(T.shots, 0.08) && even(T.poss, 0.05) && even(T.pass, 0.05) && even(T.goals, 0.14), `şut ${pc(T.shots)}, gol ${pc(T.goals)}, top %${Math.round(share(T.poss) * 100)}, pas ${pc(T.ok)}, kurtarış ${pc(T.saves)}, faul ${pc(T.fouls)}`);
}
{ // the same thing done by either of them, the pitch turned round: not a statistic but the same numbers
  /** Everybody but the two people, their keepers and one far away is off; `me` does it, the other one only stands there. Two men, 9 and 21 in the
   *  match: the same strong foot and the same abilities, as everybody has (ability.ts), and chance always says the same: it is asked man by man, in the order of the teams, so the same row of numbers would reach different men; and
   *  what it adds to a shot is measured along the pitch, not turned round with it. The keepers take turns to think, one in the even steps and one in the odd ones, and the two sides make their plans seven steps
   *  apart: MIRROR steps later each has the turn of the other (odd times 7), and what both do in the same step falls where it did (a multiple of 5 and 3). `beat` = the step it begins with: both turns are tried, tools/mirror.ts shows them step by step */
  const MIRROR = 105, once = (me: Side, k: BtnName | 'run' | 'turn', n: number, at: [number, number], way: [number, number], beat: number) => {
    const S = new Sim({ half: 600, difficulty: 0.76, seed: 11, human: true, seats: [0, 1] }, [0.8, 0.8]), s = me ? -1 : 1; S.tick = beat + me * MIRROR; const I = [newInput(), newInput()], two = [S.ps[9], S.ps[21]], p = two[me], q = two[1 - me]; S.rng.next = () => 0.5; S.rng.gauss = () => 0; for (const m of ['speed', 'skill', 'power'] as const) q[m] = p[m] = 0.8; S.set = null; S.setPhase('play'); for (const c of S.ps) { c.off = !(two.includes(c) || c.idx === 0 || c.idx === 5); c.think = 9; c.vx = c.vz = c.ph = 0; if (c.idx === 5) { c.x = -S.dir[c.team] * 30; c.z = S.dir[c.team] * 25; } }
    Object.assign(p, { x: at[0] * s, z: at[1] * s, face: me ? -Math.PI / 2 : Math.PI / 2 }); Object.assign(q, { x: -20 * s, z: 20 * s }); S.people.all[me].man = p; S.people.all[1 - me].man = q; Object.assign(S.ball, { x: p.x + 0.4 * s, z: p.z, y: 0.125, vx: 0, vy: 0, vz: 0 }); S.gain(p); S.events.length = 0; const out: number[] = [];
    for (let i = 0; i < 100; i++) { const J = I[me]; J.mx = way[0] * s; J.mz = way[1] * s; J.sprint = true; if (k !== 'run' && k !== 'turn') hold(J, k, i >= 5 && i < 5 + n); else if (k === 'turn' && i > 40) J.mz = 1 * s; S.step(DT, I); const b = S.ball, hit = S.events.splice(0).some((e) => e.e === 'kick'); if (hit || i % 20 === 19) out.push(b.x * s, b.z * s, b.y, b.vx * s, b.vz * s, b.vy, p.x * s, p.z * s); if (hit) return { out, hit }; } return { out, hit: false };
  };
  const acts: [string, BtnName | 'run' | 'turn', number, [number, number], [number, number]][] = [['şut', 'shoot', 31, [32, -6], [1, 0.4]], ['uzak şut', 'shoot', 40, [24, 8], [1, 0]], ['pas', 'pass', 10, [5, 4], [1, 0.2]], ['orta', 'lob', 24, [38, 22], [0.7, -0.7]], ['depar', 'run', 0, [0, 0], [1, 0]], ['dönüş', 'turn', 0, [0, 0], [1, 0]]];
  let max = 0, kicks = 0; const unlike: string[] = []; for (const beat of [0, 1]) for (const [name, k, n, at, way] of acts) { const a = once(0, k, n, at, way, beat), b = once(1, k, n, at, way, beat), d = a.out.length === b.out.length ? Math.max(...a.out.map((v, i) => Math.abs(v - b.out[i]))) : 99; if (a.hit && b.hit) kicks++; if (d >= 1e-6) unlike.push(`${name} (${beat}. adımdan)`); max = Math.max(max, d); }
  check('aynı düğme iki tarafta aynı sonucu verir', max < 1e-6 && kicks === 8, `${acts.map((a) => a[0]).join(', ')}, ikişer başlangıçta: en çok ${max.toExponential(0)} fark${unlike.length ? `; başka çıkan: ${unlike.join(', ')}` : ''}`);
}

// ------------------------------------------------------------------
/** the browser as far as the controls know it */
const on: Record<string, (e: unknown) => void> = {}; let plugged: (object | null)[] = []; Object.assign(globalThis, { addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => plugged }, configurable: true });
const key = (code: string, down = true) => on[down ? 'keydown' : 'keyup']({ code, repeat: false, preventDefault() {} }), shaken: { pad: number; ms: number; weak: number; strong: number }[] = []; let hushed = 0;
const pad = (index: number, mapping = 'standard') => { const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes = [0, 0, 0, 0]; return { index, connected: true, mapping, axes, buttons, vibrationActuator: { playEffect: (_: string, o: { duration: number; weakMagnitude: number; strongMagnitude: number }) => { shaken.push({ pad: index, ms: o.duration, weak: o.weakMagnitude, strong: o.strongMagnitude }); return Promise.resolve('complete'); }, reset: () => { hushed++; return Promise.resolve('complete'); } }, press(i: number, v = 1) { buttons[i].pressed = v > 0.1; buttons[i].value = v; return this; }, tilt(x: number, z: number) { axes[0] = x; axes[1] = z; return this; } }; };
const pressed = (I: Input) => BTNS.filter((k) => I[k].pressed).join('+'), idle = (I: Input) => !I.mx && !I.mz && !I.sprint && BTNS.every((k) => !I[k].down);
/** Two people with something in their hands, P1 the keyboard and P2 a pad: what they mean to do goes through keys, buttons and the stick, and the match gets what the real Controls make of it */
const desk = () => {
  const C = new Controls(), p = pad(0), find = (map: KeyMap | PadMap, k: BtnName) => Object.entries(map).find(([, L]) => L.includes(k))?.[0]; C.people = 2; plugged = [p]; C.poll(DT); C.poll(DT); C.locked = true;
  return { seats: C.seats, through: ([a, b]: readonly Input[]): readonly Input[] => {
    C.used(); for (const k of BTNS) { const q = a[k], r = b[k]; if (q.pressed || q.released) key(find(KEYS, k)!, q.pressed); if (r.pressed || r.released) p.press(+(find(PAD, k) ?? 0), +r.pressed); }      // a Hand never has two buttons down; the through ball has none of its own on a pad, there it is the pass
    for (const [code, v] of [['ArrowLeft', -a.mx], ['ArrowRight', a.mx], ['ArrowUp', -a.mz], ['ArrowDown', a.mz], ['KeyE', +a.sprint]] as const) key(code, v > 0.4); p.press(5, +b.sprint).tilt(b.mx, b.mz); C.poll(DT); return C.seats.map((s) => s.I);
  } };
};

head('3. AYNI TAKIM');
{
  let same = 0, side = 0, kept = 0, came = 0, loose = 0, free = 0, heir = 0, stay = 0, moved = 0, steps = 0, ends = 0, stuck = 0, far = 0; const stolen: string[] = [], N = 18, turns = [0, 0], held = [0, 0], goals = [0, 0], shots: boolean[] = [], gloves: boolean[] = [];
  /** a kick of the shoot-out is over: was the taker, or the keeper, the man of the person whose turn it was? */
  const took = (S: Sim, E: readonly Ev[]) => { for (const e of E) if (e.e === 'so') { const n = S.so!.kicks[e.team].length - 1, w = S.who(e.team ? e.gk : e.by); (e.team ? gloves : shots).push(w?.seat === n % 2); } };
  for (let g = 0; g < N; g++) {
    const s = play(500 + g, [0, 0], { half: g % 3 === 0 ? 20 : 70, difficulty: [0.45, 0.76, 0.95][g % 3], extra: g % 2 === 0 }, (S) => {
      const [a, b] = S.people.all; let was: Pl[] = [], owner: Pl | null = null, target: Pl | null = null, passer: Control | null = null; const rob = (p: Pl) => stolen.push(`${500 + g}:${S.tick} top ${p.idx}, ${was.map((q) => q.idx)} → ${[a.man.idx, b.man.idx]}`);
      return {
        before() { was = [a.man, b.man]; owner = S.ball.owner; target = S.ball.target; },
        after(E) {
          const o = S.ball.owner, live = S.phase === 'play'; steps++; if (a.man === b.man) same++; if (a.man.team || b.man.team || (S.phase !== 'dead' && (a.man.off || b.man.off))) side++;
          for (const e of E) if (live && (e.e === 'kick' || e.e === 'touch')) { // whose man struck it, and whose is the one it goes to?
            passer = S.people.all[was.indexOf(e.p)] ?? null; const to = S.ball.target; if (!passer || e.e !== 'kick' || (e.kind !== 'pass' && e.kind !== 'through') || to?.team !== 0) continue;
            const k = was.indexOf(to); if (k >= 0) S.who(to) === S.people.all[k] ? kept++ : rob(to); else S.who(to) === passer.mate ? free++ : heir++; passer.man === e.p ? stay++ : moved++;
          }
          if (live && o && o !== owner && !o.team) { const k = was.indexOf(o); if (k >= 0 ? S.who(o) !== S.people.all[k] : !S.who(o)) rob(o); else if (k >= 0) o === target ? came++ : loose++; }      // it is there: a pass, or a ball that was nobody's or a rival's
          if (live && o && !o.team && o.idx && o.state === 'move') { const w = S.who(o); if (w) held[w.seat]++; else stuck++; }
          if (live && Math.min(...was.map((p) => Math.hypot(p.x - S.ball.x, p.z - S.ball.z))) > 27) far++;
          if (S.phase === 'setpiece' && S.set?.team === 0 && S.phaseT < DT * 1.5) { const w = S.who(S.set.taker); if (w) turns[w.seat]++; else side++; }
          took(S, E);
        },
      };
    }); if (s.phase === 'full') ends++; for (const t of [0, 1]) goals[t] += s.score[t];
  }
  // Those matches may well be without a single draw, it depends on the football. So these shoot-outs come on top of them, whatever it is like: the same game from the final whistle of a draw on, no less than three kicks a side in each, P1 at real keys and P2 with a pad
  const SERIES = 4, struck: boolean[] = [], sent: boolean[] = [], kicks = [0, 0]; let won = 0;
  for (let g = N; g < N + SERIES; g++) {
    const D = desk(), s = play(500 + g, [0, 0], { difficulty: [0.45, 0.76, 0.95][g % 3], series: true }, (S) => {
      let ran = false; return {
        before() { ran = !!S.pk?.taker.kick; },
        after(E) {
          took(S, E); const k = S.pk; if (!k || !S.so) return; const t = k.taker.team, { I } = D.seats[S.so.kicks[t].length % 2];      // what the one whose turn it is has in his hands
          if (!t && S.phase === 'setpiece' && k.taker.kick && !ran) struck.push(I.shoot.released); if (t && k.side && k.at === S.now) sent.push(Math.sign(I.mz) === k.side);
        },
      };
    }, D.through); if (s.phase === 'full' && s.so!.won >= 0) won++; for (const t of [0, 1]) kicks[t] += s.so!.kicks[t].length;
  } plugged = [];
  check(`${N} maç biter, iki kişi hiçbir adımda aynı futbolcuda değil`, ends === N && same === 0 && side === 0, `${steps} adım, goller ${goals.join('-')}`); check('pas zaten yönetilen adama gidince o kişi onda kalır', !stolen.length && kept > 20 && came > 20 && loose > 20, `vuruşta ${kept} pas, varınca ${came} pas, ${loose} kez boştaki ya da rakipten alınan top${stolen.length ? `; elden giden ${stolen.length}: ${stolen.slice(0, 3).join(' | ')}` : ''}`); check('serbest alıcıyı pası vermeyen devralır', heir === 0 && free > 100, `${free} pas`);
  check('pası veren kendi adamında kalır, koşusuna devam eder', moved === 0 && stay > 150, `${stay} pas`); check('bizim sürdüğümüz top hep iki kişiden birinde, ikisinde de sık sık', stuck === 0 && Math.min(...held) > 0.3 * sum(held), `P1 ${held[0]}, P2 ${held[1]} adım`); check('ikisi birden oyundan kopmaz', far / steps < 0.02, `ikisi de topa 27 m'den uzak: %${((far / steps) * 100).toFixed(1)}`);
  check('duran topları sırayla kullanırlar', Math.min(...turns) > 0.3 * sum(turns), turns.join(' / ')); check('seri penaltıda sırayla atar, sırayla kaleye geçerler', shots.length > 8 && gloves.length > 8 && shots.every(Boolean) && gloves.every(Boolean), `${shots.length} atış, ${gloves.length} kez kalede`);
  check(`klavye ve kumandayla ${SERIES} seri penaltı biter: vuran da kaleciyi yollayan da sırası gelenin elindeki`, won === SERIES && struck.length === kicks[0] && struck.every(Boolean) && sent.length >= kicks[1] && sent.every(Boolean), `${struck.length} vuruş, ${kicks[1]} kurtarış denemesinde ${sent.length} yön`);
}
{ // the two of them press everything at once, all the time: still two men, and the change button never takes the other one's
  const S = new Sim({ half: 60, difficulty: 0.76, seed: 77, human: true, seats: [0, 0] }, [0.8, 0.8]), R = new Rng(5), I = [newInput(), newInput()], [a, b] = S.people.all; S.setPhase('kickoff'); let same = 0, robbed = 0, changes = 0;
  for (let i = 0; i < 60 * 100 && S.phase !== 'full'; i++) { const was = [a.man, b.man], o = S.ball.owner; I.forEach((J, n) => { J.mx = Math.sin(i * 0.05 + n * 2); J.mz = Math.cos(i * 0.031 + n); for (const k of BTNS) hold(J, k, k === 'change' ? i % 14 < 3 : R.chance(0.04) || (J[k].down && R.chance(0.8))); }); S.step(DT, I); const E = S.events.splice(0); usher(S); if (a.man === b.man) same++; if (a.man !== was[0] || b.man !== was[1]) changes++; if (S.phase === 'play' && o && was.includes(o) && S.ball.owner === o && !E.length && S.who(o) !== S.people.all[was.indexOf(o)]) robbed++; }
  check('ikisi aynı anda düğmelere asılınca da çakışma yok, toplu adam kimsenin elinden alınmaz', same === 0 && robbed === 0 && changes > 50, `${changes} değişim`);
}
{ // The setting for it, in scenes of their own and not in whatever a match has left behind: two men up front, a rival with the ball in front of the own goal, nobody near enough to take it. Left to the game somebody is called back; by hand both stay who they are until one of them presses, and then he alone gets the man he was promised
  const N = 12; let called = 0, stayed = 0, chosen = 0;
  for (let g = 0; g < N; g++) for (const auto of [true, false]) {
    const S = new Sim({ half: 600, difficulty: 0.76, seed: 640 + g, human: true, seats: [0, 0] }, [0.8, 0.8]), d = S.dir[0], C = S.people.all, I = [newInput(), newInput()], foe = S.ps[19]; S.setPhase('play'); S.set = null; S.now = 20;
    for (const p of S.ps) { S.resetPl(p); Object.assign(p, { off: false, think: 9, cool: 9, x: -S.dir[p.team] * (p.idx ? 8 + (p.idx % 4) * 8 : 50), z: p.idx ? (p.idx - 5.5) * 5 : 0 }); } C.forEach((c, i) => { c.auto = auto; c.man = S.ps[9 + i]; Object.assign(c.man, { x: d * 40, z: i ? 12 : -12 }); }); Object.assign(foe, { x: -d * 22, z: g - 6 }); S.putBall(foe.x - d * 0.5, foe.z); S.gain(foe);
    const men = C.map((c) => c.man), same = () => C.every((c, i) => c.man === men[i]), run = (n: number) => { for (let i = 0; i < n; i++) S.step(DT, I); }; run(45); if (auto) { if (!same()) called++; continue; } if (!same()) continue; stayed++;
    const k = g % 2, want = C[k].next; hold(I[k], 'change', true); run(1); hold(I[k], 'change', false); if (want && want !== men[k] && C[k].man === want) { men[k] = want; run(1); hold(I[k], 'change', false); run(45); if (same()) chosen++; }
  }
  check('manual switching: the game moves nobody by itself, the button still does, for both people', called === N && stayed === N && chosen === N, `${called}/${N} called back with auto on, ${stayed}/${N} stayed with it off, ${chosen}/${N} chosen by hand`);
}

// ------------------------------------------------------------------
head('4. KLAVYE VE KUMANDALAR');
{
  { const C = new Controls(), p = pad(0); C.poll(DT); const alone = C.ready; key('KeyD'); C.poll(DT); const kb = pressed(C.I), dev = C.device; C.used(); key('KeyD', false); C.poll(DT); plugged = [p]; C.poll(DT); C.used(); p.press(0).tilt(1, 0); C.poll(DT); check('tek kişi: klavye de kumanda da onun', alone && kb === 'shoot+tackle' && dev === 'kb' && pressed(C.I) === 'pass+tackle' && C.I.mx === 1 && C.device === 'pad' && idle(C.seats[1].I)); p.press(0, 0).tilt(0, 0); }
  { const C = new Controls(), p = pad(0), q = pad(1), says: string[] = []; let news = 0; C.people = 2; plugged = []; C.onSeats = () => news++; C.onKey = (c, from) => says.push(c + '<' + from); C.poll(DT); const wait = C.ready; plugged = [p]; C.poll(DT); const [a, b] = C.seats; key('KeyD'); key('ArrowRight'); p.press(3).tilt(0, -1); C.poll(DT);
    check('iki kişi, bir kumanda: P1 klavye, P2 kumanda, kimse ötekininkine karışmaz', !wait && C.ready && news >= 2 && pressed(a.I) === 'shoot+tackle' && a.I.mx === 1 && a.I.mz === 0 && pressed(b.I) === 'lob' && b.I.mz === -1 && b.I.mx === 0 && a.device === 'kb' && b.device === 'pad' && !a.I.holdThrough && b.I.holdThrough);
    key('KeyD', false); key('ArrowRight', false); p.press(3, 0).tilt(0, 0); C.poll(DT); C.used(); says.length = 0; p.press(9); C.poll(DT); p.press(9, 0).press(0); C.poll(DT); p.press(0, 0).press(14); C.poll(DT); p.press(14, 0); C.poll(DT); p.tilt(0.9, 0.1); C.poll(DT); C.poll(DT); p.tilt(0.4, 0); C.poll(DT); p.tilt(0.8, 0); C.poll(DT); p.tilt(0, 0); C.poll(DT); p.tilt(0, 0.8); C.poll(DT); p.tilt(0, 0); C.poll(DT);
    check('kumandadan menü: START, A, yön tuşları, çubuk (her itiş bir adım)', says.join(' ') === 'Escape<0 Enter<0 Pad14<0 Pad15<0 Pad13<0', says.join(' ')); C.used();
    plugged = [p, q]; C.poll(DT); C.poll(DT); check('ikinci kumanda takılınca P2 elindekini korur, yenisi P1 olur', a.pad === 1 && b.pad === 0 && !a.kb);
    { const D = new Controls(), [c, d] = D.seats, codes: string[] = []; D.people = 2; D.onKey = (k) => codes.push(k); D.poll(DT); D.poll(DT); p.press(2); q.press(4); key('KeyS'); D.poll(DT); check('iki kumanda baştan takılıysa: P1 birinci, P2 ikinci, klavye yalnız menüde', c.pad === 0 && d.pad === 1 && pressed(c.I) === 'shoot+slide' && pressed(d.I) === 'change' && codes[0] === 'KeyS'); key('KeyS', false); p.press(2, 0); q.press(4, 0); D.poll(DT); }
    C.layout = 'kb+pad'; C.poll(DT); q.press(5); C.poll(DT); check('klavye + kumanda seçilince P2 iki kumandadan tuşuna bastığını alır', a.kb && a.pad === -1 && b.pad === 1); q.press(5, 0); C.poll(DT); }
  { const z = stick(0.19, 0), full = stick(0.95, 0), diag = stick(1, 1), slant = stick(0.3, 0.15), half = stick(-0.6, 0); check('ölü bölge yuvarlak: yön bozulmaz, kaymış çubuk koşturmaz, aşınmış çubuk tam hıza varır', !z[0] && Math.abs(full[0] - 1) < 1e-9 && Math.abs(Math.hypot(...diag) - 1) < 1e-9 && Math.abs(slant[1] / slant[0] - 0.5) < 1e-9 && half[0] < -0.4 && half[0] > -0.6 && !Math.hypot(...stick(0.13, 0.13)), `yarım itiş ${half[0].toFixed(2)}`);
    const C = new Controls(), p = pad(0); plugged = [p]; p.press(7, 0.2); C.poll(DT); const soft = C.I.sprint; p.press(7, 0.7); C.poll(DT); check('tetik ancak gerçekten çekilince depar', !soft && C.I.sprint); }
  { const C = new Controls(), p = pad(0), q = pad(1), r = pad(2); let gone = -1, news = 0; C.people = 2; C.onSeats = (s) => { news++; if (s) gone = C.seats.indexOf(s as (typeof C.seats)[0]); }; plugged = [p, q]; C.poll(DT); C.poll(DT); C.locked = true; const [a, b] = C.seats; q.press(2).press(5).tilt(1, 0); C.poll(DT); C.used(); const ran = b.I.sprint && b.I.shoot.down;
    plugged = [p, null]; C.poll(DT); check('kopan kumanda: oyuncusu durur, hiçbir tuş basılı kalmaz, kim olduğu bildirilir', ran && idle(b.I) && !C.ready && gone === 1 && a.ready);
    plugged = [p, null, r]; C.poll(DT); const lazy = b.pad; p.press(0); C.poll(DT); const mine = a.pad === 0 && b.pad === -1; p.press(0, 0); r.press(0); C.poll(DT); const took = b.pad, quiet = !b.I.pass.pressed && !b.I.pass.down; r.press(0, 0); C.poll(DT); r.press(0); C.poll(DT); check('boştaki kumandada tuşa basan yerini alır, o basış pas sayılmaz, ötekinin kumandası kimseye geçmez', lazy === -1 && mine && took === 2 && quiet && b.I.pass.pressed && C.ready); r.press(0, 0); C.poll(DT); C.used();
    plugged = [p]; C.poll(DT); const out = C.ready; plugged = [p, null, r]; r.press(2); C.poll(DT); const back = b.pad === 2 && !b.I.shoot.down; r.press(2, 0); C.poll(DT); check('aynı kumanda dönünce kendiliğinden bağlanır, basılı gelen tuş işlemez', !out && back && C.ready); r.press(4); q.connected = true; plugged = [p, q, r]; q.press(0); C.poll(DT); check('maç sürerken üçüncü kumanda kimsenin yerini alamaz', a.pad === 0 && b.pad === 2 && !a.I.pass.down); q.press(0, 0); r.press(4, 0);
    plugged = [null, null, r]; C.poll(DT); const can = C.free(0) && !C.ready; C.keyboard(0); C.keyboard(1); key('KeyW'); C.poll(DT); check('iki kumandadan biri kopunca oyuncusu klavyeyle sürdürebilir, klavye bir kişinindir', can && a.kb && C.ready && a.I.through.pressed && !b.kb && !C.free(1) && !b.I.through.down); key('KeyW', false); }
  { const C = new Controls(), p = pad(0, ''); plugged = [p]; C.people = 2; p.press(0); C.poll(DT); check('tuş düzeni tanınmayan kumanda kabul edilmez ve söylenir', C.strange && !C.ready && C.count === 0); }
  { const C = new Controls(), p = pad(0); plugged = [p]; C.poll(DT); key('KeyE'); key('ArrowLeft'); key('KeyD'); C.poll(DT); const ran = C.I.sprint && C.I.mx === -1; on.blur({}); C.poll(DT); const stop = idle(C.I); key('KeyE', false); C.used(); check('pencere odağı kaybolunca basılı tuşlar bırakılır', ran && stop);
    key('ShiftLeft'); key('KeyE'); key('KeyE', false); C.poll(DT); const still = C.I.sprint; key('ShiftLeft', false); C.poll(DT); check('E ve Shift birlikte: biri bırakılınca depar sürer', still && !C.I.sprint);
    p.press(0); C.poll(0); C.rest(); const first = pressed(C.I); C.poll(DT); const later = C.I.pass.down; p.press(0, 0); C.poll(DT); p.press(0); C.poll(DT); check("duraklatmada A ile DEVAM pas vurdurmaz, bırakıp basınca vurdurur", first === '' && !later && C.I.pass.pressed); p.press(0, 0); C.poll(DT); C.used();
    key('KeyD'); C.poll(DT); C.used(); C.poll(0); C.rest(); C.poll(DT); const same = C.I.shoot.down && !C.I.shoot.pressed; key('KeyD', false); C.poll(DT); check('duraklatmadan önce dolmaya başlayan şut sürer, bırakınca çıkar', same && C.I.shoot.released); C.used(); key('KeyS'); C.rest(); C.poll(DT); check('kare arasında kalan basış da sayılmaz', !C.I.pass.down); key('KeyS', false); C.poll(DT); }
  { const C = new Controls(); plugged = []; C.people = 2; C.layout = 'pad+pad'; C.seats[1].keyMap = { KeyJ: ['pass'], KeyL: ['r'] }; C.poll(DT); C.seats[0].kb = false; C.seats[1].kb = true; C.locked = true; key('KeyJ'); key('KeyL'); key('KeyS'); C.poll(DT); check('tuş haritası kişiye özel değiştirilebilir', pressed(C.seats[1].I) === 'pass' && C.seats[1].I.mx === 1 && idle(C.seats[0].I)); for (const k of ['KeyJ', 'KeyL', 'KeyS']) key(k, false); }
}

head('5. TİTREŞİM');
{
  let t = 0; const C = new Controls(), p = pad(0), q = pad(1), R = new Rumble((n) => C.padOf(n), () => t); C.people = 2; plugged = [p, q]; C.poll(DT); C.poll(DT); let loud = 0; shaken.length = 0; hushed = 0;
  /** who has to feel it and what, from the event and the men before and after the step alone: whoever played him when it began, or else has him now */
  const due = (e: Ev, S: Sim, was: readonly Pl[]): string[] => {
    const all = S.people.all, his = (p: Pl, b: Beat) => { const c = all[was.indexOf(p)] ?? S.who(p); return c ? [c.seat + b] : []; }, side = (f: (team: number) => Beat | '') => all.flatMap((c) => (f(c.team) ? [c.seat + f(c.team)] : []));
    if (e.e === 'kick') return ['shot', 'volley', 'bicycle', 'header'].includes(e.kind) ? his(e.p, 'shot') : []; if (e.e === 'clash' || e.e === 'tackle') return [...his(e.p, 'bump'), ...his(e.on, 'bump')]; if (e.e === 'foul') return [...his(e.by, 'foul'), ...his(e.on, 'foul')];
    return e.e === 'post' ? side(() => 'post') : e.e === 'save' ? side((t) => (t === e.gk.team ? 'save' : '')) : e.e === 'goal' ? side((t) => (t === e.team ? 'goal' : 'against')) : [];
  };
  // A post is hit about twice in five matches: four of them often see none. After the first four it goes on, every match looked at like the others, until everything has been felt; what has not been after forty is an error
  for (const [title, seats] of [['karşılıklı', [0, 1]], ['aynı takım', [0, 0]]] as const) {
    const seen = new Map<Beat, number>(), odd: string[] = [], beats = Object.keys(BEATS) as Beat[]; let g = 0, passed = 0;
    for (; g < 4 || (g < 40 && !beats.every((b) => seen.has(b))); g++) play(700 + g, seats, {}, (S) => { let was: Pl[] = []; return { before() { was = S.people.all.map((c) => c.man); }, after(E) { t += 1000 / 60; for (const e of E) {
      const F = felt(e, S), n = shaken.length, want = due(e, S, was).sort().join(), got = F.map(([seat, b]) => seat + b).sort().join(); for (const [seat, b, k] of F) { seen.set(b, (seen.get(b) ?? 0) + 1); if (k < 0 || k > 1 || seat > 1) loud++; } if (e.e === 'kick' && want && !S.who(e.p)) passed++; R.hear(e, S); const pads = shaken.slice(n).map((s) => s.pad);
      if (want !== got || pads.some((i) => !want.includes(i + '')) || (e.e === 'post' && new Set(pads).size !== 2)) odd.push(`${700 + g}:${S.tick} ${e.e} [${want}] yerine [${got}], titreyen ${pads}`);
    } } }; });
    const missing = beats.filter((b) => !seen.has(b)); check(`${title}: şut, omuz, faul, direk, kurtarış ve gol doğru elde hissedilir`, !odd.length && !missing.length, `${g} maç: ${[...seen].map(([k, n]) => `${k} ${n}`).join(', ')}${passed ? `; ${passed} kez kafayla pas verip o adımda alıcıya geçmişti` : ''}${missing.length ? `; HİÇ GÖRÜLMEDİ: ${missing.join(', ')}` : ''}${odd.length ? `; ${odd.length} yanlış: ${odd.slice(0, 3).join(' | ')}` : ''}`);
  }
  check('kısa ve ölçülü', loud === 0 && shaken.length > 50 && shaken.every((s) => s.ms <= 600 && s.weak <= 1 && s.strong <= 1) && Object.entries(BEATS).every(([k, b]) => k === 'goal' || b[2] <= 0.25), `${shaken.length} vuruş`);
  t += 5000; shaken.length = 0; R.play(0, 'post'); R.play(0, 'bump'); const one = shaken.length; t += 400; R.play(0, 'bump'); check('hafif olan sertini kesmez', one === 1 && shaken.length === 2); t += 5000; R.on = false; const h = hushed; R.play(0, 'goal'); check('kapatınca susar ve bir daha titremez', h === 2 && shaken.length === 2 && !R.on); R.on = true; R.play(1, 'goal'); check('açınca yeniden çalışır', shaken.length === 3 && shaken[2].pad === 1);
  t += 5000; C.layout = 'kb+pad'; C.poll(DT); shaken.length = 0; R.play(0, 'goal'); const n = shaken.length; delete (q as { vibrationActuator?: unknown }).vibrationActuator; delete (p as { vibrationActuator?: unknown }).vibrationActuator; R.play(1, 'goal'); R.stop(); check('klavyedekine ve titreşimi olmayan kumandaya dokunmaz', n === 0 && shaken.length === 0);
}

head('6. İŞARETLER');
{ // the HUD on a page made of cardboard, as in tools/highlights.mjs
  registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) });
  class El { cls = new Set<string>(); style: Record<string, unknown> = { setProperty() {} }; dataset: Record<string, string> = {}; textContent = ''; innerHTML = ''; private kids = new Map<string, El>(); get className() { return [...this.cls].join(' '); } set className(x) { this.cls = new Set(x.split(' ').filter(Boolean)); } get classList() { const c = this.cls; return { add: (x: string) => c.add(x), remove: (x: string) => c.delete(x), contains: (x: string) => c.has(x), toggle: (x: string, on = !c.has(x)) => (on ? c.add(x) : c.delete(x)) }; } querySelector(s: string): El { if (!this.kids.has(s)) this.kids.set(s, new El()); return this.kids.get(s)!; } querySelectorAll() { return [new El(), new El()]; } get firstElementChild() { return this.querySelector('>'); } get lastElementChild() { return this.querySelector('<'); } appendChild(e: El) { return e; } getAnimations() { return []; } animate() { return {}; } getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0 }; } }
  Object.assign(globalThis, { document: { createElement: () => new El() }, innerWidth: 1600, innerHeight: 900, devicePixelRatio: 1 }); const { Hud, PERSON } = await import('../src/ui/hud.ts'), { TEAMS } = await import('../src/player/kit.ts');
  const make = (seats: readonly Side[], mode: 'single' | 'versus' | 'coop') => { const hud = new Hud(new El() as unknown as HTMLElement), S = new Sim({ half: 80, difficulty: 0.76, seed: 5, human: true, seats }, [0.8, 0.8]); hud.people(mode); hud.teams(TEAMS[0], TEAMS[1]); hud.play(true); S.phase = 'play'; S.set = null; return { hud, S, own: (hud as unknown as { own: Record<'pc' | 'bar' | 'tag' | 'me', El>[] }).own, ea: (hud as unknown as { ea: El[] }).ea, draw: () => hud.update(S, TEAMS[0], TEAMS[1], (x, y, z) => { const X = 800 + x * 28, Y = 450 + z * 18 - y * 24; return [X, Y, X > 0 && X < 1600 && Y > 0 && Y < 900]; }) }; }, at = (e: El) => String(e.style.transform).match(/-?[\d.]+/g)!.map(Number);
  { const { S, own, draw } = make([0, 1], 'versus'), [a, b] = S.people.all; for (const p of S.ps) { p.x = 0; p.z = 0; } Object.assign(a.man, { x: 0, z: 0 }); Object.assign(b.man, { x: 0.8, z: 0.2 }); S.gain(b.man); b.charging = 'shoot'; b.charge = (SWEET[0] + SWEET[1]) / 2; S.meter = [0.2, 1]; draw(); const [ax, ay] = at(own[0].tag), [bx, by] = at(own[1].tag), name = (i: number) => own[i].tag.querySelector('span').textContent;
    check('ikisinin de adı kendi adamının üstünde, omuz omuzayken de üst üste binmez', !own[0].tag.cls.has('off') && !own[1].tag.cls.has('off') && name(0) === TEAMS[0].players[a.man.idx] && name(1) === TEAMS[1].players[b.man.idx] && Math.abs(ax - bx) < 40 && Math.abs(ay - by) > 40, `${Math.abs(ay - by).toFixed(0)} piksel ara`);
    check('şut çubuğu yalnız vuranda dolar, yeşili onda yanar', own[1].bar.cls.has('hit') && !own[0].bar.cls.has('sw') && own[1].bar.lastElementChild.style.transform === `scaleX(${b.charge})` && own[0].bar.lastElementChild.style.transform === 'scaleX(0)'); let jump = 0, last = by; for (let i = 0; i <= 200; i++) { b.man.z = 0.2 + i * 0.02; b.man.x = 0.8 + i * 0.03; draw(); const y = at(own[1].tag)[1]; jump = Math.max(jump, Math.abs(y - last)); last = y; } check('adlar ayrılırken sıçramaz', jump < 6, `kare başına en çok ${jump.toFixed(1)} piksel`);
    Object.assign(b.man, { x: 45, z: 0 }); Object.assign(a.man, { x: -45, z: 0 }); draw(); check('resmin dışında kalana kenardan P1 / P2 gösterir', own[0].me.lastElementChild.textContent === 'P1' && own[1].me.lastElementChild.textContent === 'P2' && !own[0].me.cls.has('off') && !own[1].me.cls.has('off') && own[1].me.cls.has('two')); }
  { const { S, own, ea, draw } = make([0, 1], 'versus'), b = S.people.all[1]; S.gain(b.man); for (const p of S.ps) if (p.team && p !== b.man) p.x = 48; draw(); check("top P2'deyken kenar okları onun arkadaşlarını onun renginde gösterir", ea.some((e) => !e.cls.has('off')) && ea.filter((e) => !e.cls.has('off')).every((e) => e.cls.has('two') && e.cls.has('away')) && !own[1].tag.cls.has('off')); }
  { const { S, own, draw } = make([0], 'single'); S.gain(S.ctrl); draw(); check('tek kişide ikinci kişiden hiçbir iz yok', own[1].tag.cls.has('off') && own[1].me.cls.has('off') && own[0].me.lastElementChild.textContent !== 'P1' && PERSON[0].color !== (PERSON[1].color as string)); }
}

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
