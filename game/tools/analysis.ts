// node tools/analysis.ts - the match analysis: is the book right, is xG fair, does the screen behave
// node tools/analysis.ts --fit         new weights for src/game/chance.ts from the matches of FIT
// node tools/analysis.ts --calibrate   how well the weights in use fit matches nobody has fitted them to
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { Controls } from '../src/core/input.ts';
import { LEAST, logistic, look, MOST, PENALTY, TERMS, terms, WEIGHTS, xg } from '../src/game/chance.ts';
import { dated, Ledger, minutes, stamp, wave, type Shot } from '../src/game/ledger.ts';
import { Rng } from '../src/core/math.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input, type KickPlan, type Pl } from '../src/game/types.ts';
import { seeds } from './samples.ts';

const DT = 1 / 60;

// ------------------------------------------------------------------ people who play: the more different they are, the less the numbers are about one of them
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** Somebody with a pad. By his seed he shoots from close or from far, with a good feeling for the bar or without */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 40; private range: number; private feel: [number, number]; private side = 0;
  constructor(seed: number) { const R = (this.R = new Rng(seed)); this.range = R.range(15, 30); this.feel = R.pick([[14, 40], [22, 38], [26, 36]] as [number, number][]); }
  step(s: Sim, team: Side, p: Pl) {
    const { I, R } = this, b = s.ball, d = s.dir[team], gx = s.goalX(team), own = b.owner === p, set = s.set?.taker === p, dg = Math.hypot(gx - p.x, p.z), press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 12; this.side = R.pick([-1, 0, 1]); };
    let x = own || set ? gx - d * 5 - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.2) : b.z + b.vz * 0.25 - p.z; const l = Math.hypot(x, z) || 1; x /= l; z /= l;
    if (own && Math.sin(s.now * 1.7 + p.id) > 0.6) z += 0.6; I.sprint = Math.sin(s.now * 0.9 + p.id) > -0.4; this.wait--; if (this.key === 'shoot') z = this.side * 0.9;
    if (s.pk && s.phase !== 'play') { x = 0; z = Math.sin(s.now * 3 + p.id); if (s.pk.taker === p && !this.key && this.wait < 0 && s.phaseT > 0.7) press('shoot', 31); }
    else if (s.pk && s.pk.t < 0.1 && s.pk.gk === p) z = Math.sin(s.now * 5);
    else if (!this.key && this.wait < 0) {
      if (set && s.phase !== 'play') press(s.set!.kind === 'corner' ? 'lob' : s.set!.kind === 'freekick' && dg < 28 ? 'shoot' : 'pass', R.int(4, 30));
      else if (own && !p.idx) press(R.pick(['pass', 'lob', 'shoot']), R.int(4, 25)); else if (own && dg < this.range && R.chance(0.12)) press(R.chance(0.12) ? 'lob' : 'shoot', R.int(...this.feel)); else if (own && R.chance(0.03)) press(R.pick(['pass', 'pass', 'through', 'lob', 'change']), R.int(4, 24));
      else if (!own && b.owner && b.owner.team !== team && l < 5 && R.chance(0.08)) press(R.pick(['tackle', 'tackle', 'slide']), R.int(3, 40)); else if (!own && !b.owner && (b.target === p || s.cue >= 0) && R.chance(0.06)) press(R.pick(['pass', 'shoot', 'shoot', 'through']), R.int(4, 30)); else if (!own && R.chance(0.004)) press('change', 3);
    }
    const m = Math.max(1, Math.hypot(x, z)); I.mx = x / m; I.mz = z / m; if (--this.left < 0) this.key = ''; for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
type Who = 'hand' | 'bot' | 'cpu' | 'versus' | 'coop'; const WHO: readonly Who[] = ['hand', 'bot', 'cpu', 'versus', 'hand', 'bot', 'coop'];
interface Match { seed: number; who: Who; half?: number; level?: number; extra?: boolean; style?: number }
/** a match from kick-off to the last whistle, `look` after every step while its events are still there. If it says true the match stops there */
function play(m: Match, look: (S: Sim) => unknown = () => {}): Sim {
  const level = m.level ?? [0.45, 0.76, 0.95, 0.62][m.seed % 4], style = m.style ?? 1 + (m.seed % 4), seats: readonly Side[] = m.who === 'versus' ? [0, 1] : m.who === 'coop' ? [0, 0] : [0];
  const S = new Sim({ half: m.half ?? 70, difficulty: level, seed: m.seed, human: m.who !== 'cpu', style: STYLES[style], extra: m.extra, seats }, [0.8, 0.8]), hands = seats.map((_, i) => new Hand(m.seed * 7 + i + 1)), none = newInput();
  // bot.js throws the dice of the browser: here they are loaded, and given back afterwards
  const g = globalThis as Record<string, any>, dice = Math.random; let bot: ((I: Input) => void) | null = null; const I = newInput(); if (m.who === 'bot') { const R = new Rng(m.seed * 13 + 5); Math.random = () => R.next(); g.window = g; g.__game = { S, ctl: {} }; (0, eval)(BOT); bot = g.__game.ctl.bot; }
  try {
    S.setPhase('kickoff'); for (let n = 0; n < 60 * 900 && S.phase !== 'full'; n++) {
      if (bot) { bot(I); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; } else S.step(DT, m.who === 'cpu' ? none : S.people.all.map((c, i) => hands[i].step(S, c.team, c.man)));
      const stop = look(S) === true; S.events.length = 0; if (stop) break; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    }
  } finally { Math.random = dice; } return S;
}

// ------------------------------------------------------------------ xG
/** seeds of the matches the weights come from, and of others that have never been used for anything but looking at the result */
const FIT = 40000, CHECK = 910000; type Row = Shot & { who: Who; level: number };
/** every shot of n matches. `spot` = kicks from the mark and how many went in, those of the shoot-outs as well: it is the same duel, and there are too few in the matches */
const gather = (from: number, n: number): { L: Row[]; spot: [number, number] } => {
  const L: Row[] = [], spot: [number, number] = [0, 0]; for (let i = 0; i < n; i++) { const who = WHO[i % WHO.length], seed = from + i, book = new Ledger(), S = play({ seed, who }, (S) => book.step(S)); for (const k of S.so?.kicks.flat() ?? []) { spot[0]++; spot[1] += +k; } for (const s of book.shots) { L.push({ ...s, who, level: [0.45, 0.76, 0.95, 0.62][seed % 4] }); if (s.look.how === 'pen') { spot[0]++; spot[1] += +(s.end === 'goal'); } } } return { L, spot };
};
/** logistic regression, a little held back (ridge), by Newton's steps */
function fit(L: readonly Row[], ridge = 2): number[] {
  const n = TERMS.length, X = L.map((s) => terms(s.look)), w = Array(n).fill(0) as number[];
  for (let round = 0; round < 30; round++) {
    const H = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (j < n ? (i === j && i ? ridge : 0) : i ? -ridge * w[i] : 0)));
    L.forEach((s, r) => { const x = X[r], p = logistic(x.reduce((a, v, i) => a + v * w[i], 0)), y = s.end === 'goal' ? 1 : 0; for (let i = 0; i < n; i++) { if (!x[i]) continue; H[i][n] += x[i] * (y - p); for (let j = 0; j < n; j++) H[i][j] += x[i] * x[j] * p * (1 - p); } });
    for (let i = 0; i < n; i++) { let p = i; for (let r = i; r < n; r++) if (Math.abs(H[r][i]) > Math.abs(H[p][i])) p = r; [H[i], H[p]] = [H[p], H[i]]; for (let r = 0; r < n; r++) if (r !== i) { const k = H[r][i] / H[i][i]; for (let c = i; c <= n; c++) H[r][c] -= k * H[i][c]; } }
    let step = 0; for (let i = 0; i < n; i++) { const s = H[i][n] / H[i][i]; w[i] += s; step = Math.max(step, Math.abs(s)); } if (step < 1e-7) break;
  } return w;
}
const goals = (L: readonly Row[]) => L.filter((s) => s.end === 'goal').length, sum = (L: readonly number[]) => L.reduce((a, b) => a + b, 0);
/** how far a model is off, 0 = it knows everything, and how much better it is than somebody who always says the mean */
const brier = (L: readonly Row[], f: (s: Row) => number) => sum(L.map((s) => (f(s) - +(s.end === 'goal')) ** 2)) / L.length;
const rank = (L: readonly Row[], f: (s: Row) => number) => { const A = L.map((s) => ({ v: f(s), g: s.end === 'goal' })).sort((a, b) => a.v - b.v); let r = 0, G = 0; for (let i = 0; i < A.length; ) { let j = i; while (j < A.length && A[j].v === A[i].v) j++; for (let k = i; k < j; k++) if (A[k].g) { r += (i + j + 1) / 2; G++; } i = j; } return (r - (G * (G + 1)) / 2) / (G * (A.length - G)); };
const table = (title: string, L: readonly Row[], key: (s: Row) => string, w = WEIGHTS) => { console.log(`\n${title.padEnd(22)}${'şut'.padStart(6)}${'gol'.padStart(6)}${'xG'.padStart(8)}${'gol %'.padStart(8)}${'xG %'.padStart(8)}`); const G = Map.groupBy(L, key); for (const k of [...G.keys()].sort()) { const q = G.get(k)!, x = sum(q.map((s) => xg(s.look, w))); console.log(`${k.padEnd(22)}${String(q.length).padStart(6)}${String(goals(q)).padStart(6)}${x.toFixed(1).padStart(8)}${((100 * goals(q)) / q.length).toFixed(0).padStart(8)}${((100 * x) / q.length).toFixed(0).padStart(8)}`); } };
const report = (L: readonly Row[], w = WEIGHTS) => {
  const f = (s: Row) => xg(s.look, w), open = L.filter((s) => s.look.how !== 'pen'), mean = goals(open) / open.length; console.log(`${L.length} şut, ${goals(L)} gol, xG ${sum(L.map(f)).toFixed(1)} · penaltısız Brier ${brier(open, f).toFixed(4)} (hep ortalama: ${brier(open, () => mean).toFixed(4)}) · sıralama ${rank(open, f).toFixed(3)}`);
  table('model diyor ki', L, (s) => { const v = Math.floor(f(s) * 10); return `${v ? '' : ' '}${v * 10}-${v * 10 + 10}%`; }, w); table('mesafe', open, (s) => { const d = s.look.dist; return d < 8 ? ' 0-8 m' : d < 12 ? ' 8-12 m' : d < 16 ? '12-16 m' : d < 20 ? '16-20 m' : d < 25 ? '20-25 m' : '25+ m'; }, w); table('vuruş', L, (s) => s.look.how + (s.look.storm ? ' + fırtına' : ''), w); table('aradaki rakip', open, (s) => String(Math.min(4, s.look.bodies)), w); table('açık kale', open, (s) => (Math.floor(s.look.open * 5) / 5).toFixed(1), w); table('kim', L, (s) => s.who + (s.team ? ' 2' : ' 1'), w); table('zorluk', L, (s) => s.level + (s.who === 'cpu' ? ' cpu' : s.team && s.who !== 'versus' ? ' rakip' : ' kişi'), w); table('son', L, (s) => s.end, w);
};

if (process.argv.includes('--fit')) {
  const { L, spot } = gather(FIT, 1400), w = fit(L.filter((s) => s.look.how !== 'pen')).map((v) => +v.toFixed(3)); console.log(TERMS.map((k, i) => `${k} ${w[i]}`).join(' · ')); console.log(`WEIGHTS = [${w.join(', ')}], PENALTY = ${(spot[1] / spot[0]).toFixed(2)} (${spot[0]} atış, kullanılan ${PENALTY})`); report(L, w); process.exit();
}
if (process.argv.includes('--calibrate')) { const { L, spot } = gather(CHECK, 1000); console.log(`penaltı noktasından ${spot[0]} atış, gol %${((100 * spot[1]) / spot[0]).toFixed(0)}, model %${PENALTY * 100}`); report(L); process.exit(); }

let bad = 0; const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);

// ------------------------------------------------------------------
head('1. DEFTER, GERÇEK MAÇLAR');
/** matches nobody has fitted anything to, neither the weights nor this test */
const TEST = 710000, MATCHES = 126, all: Row[] = [];
{
  const wrong: string[] = [], fail = (n: number, what: string) => { wrong.push(`${TEST + n}: ${what}`); }; let shots = 0, onBook = 0, onGame = 0, extra = 0, so = 0, own = 0, loose = 0, late = 0, side = 0, half = 0; const ends: Record<string, number> = {}, hows: Record<string, number> = {};
  for (let i = 0; i < MATCHES; i++) {
    const who = WHO[i % WHO.length], book = new Ledger(), breaks: string[] = [], S = play({ seed: TEST + i, who, extra: i % 3 === 0 }, (S) => { book.step(S); if (S.phase === 'half' && S.phaseT < DT * 1.5) { half++; for (const t of [0, 1]) if (book.shots.filter((s) => s.team === t).length !== S.stats.shots[t] || book.goals.filter((g) => g.team === t).length !== S.score[t]) breaks.push('arada sayılar farklı'); } });
    if (S.phase !== 'full') fail(i, 'maç bitmedi'); for (const b of breaks) fail(i, b); for (const t of [0, 1]) { const L = book.shots.filter((s) => s.team === t), G = book.goals.filter((g) => g.team === t); if (L.length !== S.stats.shots[t]) fail(i, `şut ${L.length}/${S.stats.shots[t]}`); if (G.length !== S.score[t]) fail(i, `gol ${G.length}/${S.score[t]}`); onBook += L.filter((s) => s.on).length; onGame += S.stats.on[t]; }
    const scored = book.goals.flatMap((g) => (g.shot ? [g.shot] : [])); if (new Set(scored).size !== scored.length || scored.length !== book.shots.filter((s) => s.end === 'goal').length || scored.some((s) => s.end !== 'goal')) fail(i, 'gol ile şutu eşleşmiyor'); if (book.goals.some((g) => g.own && g.shot)) fail(i, 'kendi kalesine gol rakibin şutu sayıldı');
    if (book.shots.some((s, k) => k && (s.at.period < book.shots[k - 1].at.period || (s.at.period === book.shots[k - 1].at.period && s.at.m < book.shots[k - 1].at.m)))) fail(i, 'dakikalar sırasız'); if (book.shots.some((s) => !(s.xg >= LEAST && s.xg <= MOST) || Math.abs(s.x) > 50.5 || Math.abs(s.z) > 32.5 || ![s.to.x, s.to.z, ...Object.values(s.look).filter((v) => typeof v === 'number')].every(Number.isFinite))) fail(i, 'saha dışı ya da sayı olmayan şut');
    if (book.spells.length !== Math.min(4, S.so ? S.period - 1 : S.period) && !(S.so && book.spells.length <= 4)) fail(i, `${book.spells.length} devre`); for (const w of book.spells) { const V = wave(w), one = minutes(w.period) / S.len / 60 /* minutes in one step, a step belongs to the minute in which it ends */; if (w.m < minutes(w.period) - 0.1) fail(i, `devre ${w.m} dakika`); if (w.ran.some((r) => r < 0 || r > 1 + one * 1.01)) fail(i, 'bir dakikaya bir dakikadan çok oyun yazıldı'); if (!V.flat().every((v) => Number.isFinite(v) && v >= 0) || V.at(-1)![0] > w.m + 1e-9 || w.push.some((p) => p.length !== w.ran.length)) fail(i, 'baskı eğrisi bozuk'); }
    for (const s of book.shots) { shots++; ends[s.end] = (ends[s.end] ?? 0) + 1; hows[s.look.how] = (hows[s.look.how] ?? 0) + 1; if (s.x > 0) side++; if (s.at.period > 2) extra++; if (s.at.m > minutes(s.at.period)) late++; all.push({ ...s, who, level: 0 }); } so += +!!S.so; own += book.goals.filter((g) => g.own).length; loose += book.goals.filter((g) => !g.own && !g.shot).length;
  }
  check(`${MATCHES} maçta her takımın şut ve gol sayısı oyunun istatistiğiyle aynı, devre aralarında da`, !wrong.length, wrong.slice(0, 5).join(' | ') || `${shots} şut, ${half} ara`); check('isabetli şutlar da: deftere yazılan oyununkini aşmaz, fark binde beşin altında', onBook <= onGame && onGame - onBook <= onGame * 0.005 + 1, `${onBook} / ${onGame}`);
  check('uzatmalı ve seri penaltılı maçlar da vardı, seri penaltı şuta karışmadı', extra > 0 && so > 3, `uzatmada ${extra} şut, ${so} maç penaltılara gitti`); check('uzayan dakikalarda da şut var', late > 0, late); check('iki takım da hep aynı kaleye çizilir, devre değişince de', side > shots * 0.97, `${side} / ${shots} rakip yarıda`);
  check('kafa, vole, röveşata, penaltı, kurtarış, engel, direk ve dışarı gidenler görüldü', ['header', 'volley', 'bicycle', 'pen', 'shot', 'placed', 'first'].every((k) => hows[k]) && ['goal', 'save', 'block', 'post', 'off'].every((k) => ends[k]), [...Object.entries(hows), ...Object.entries(ends)].map(([k, n]) => `${k} ${n}`).join(', ')); console.log(`    kendi kalesine ${own}, şutsuz ${loose} gol`);
}
{ // the same match with and without somebody who writes it down
  const trace = (m: Match, book: Ledger | null) => { let H = 2166136261; const S = play(m, (S) => { book?.step(S); for (const v of [S.ball.x, S.ball.y, S.ball.z, S.ctrl.x, S.ctrl.z, S.meter[0], S.meter[1], S.time, S.score[0], S.score[1]]) H = Math.imul(H ^ Math.round(v * 1e6), 16777619) >>> 0; }); return `${H.toString(16)} ${S.stats.shots} ${S.score} ${S.rng.next()}`; };
  const L = (['hand', 'bot', 'cpu', 'versus', 'coop'] as Who[]).map((who, i) => { const m = { seed: TEST + 500 + i, who, extra: i % 2 === 0 }; return [trace(m, null), trace(m, new Ledger())]; }); check('defter tutulan maç adım adım aynı', L.every(([a, b]) => a === b), L.map(([, b]) => b.split(' ')[0]).join(' '));
  const one = new Ledger(), counts: number[] = []; let twin = true; for (const seed of seeds(TEST + 510)) { const m = { seed, who: 'hand' as const }, two = new Ledger(); play(m, (S) => one.step(S)); play(m, (S) => two.step(S)); twin &&= JSON.stringify([one.shots, one.goals, one.spells]) === JSON.stringify([two.shots, two.goals, two.spells]); counts.push(one.shots.length); if (one.shots.length) break; } const n = one.shots.length; check('aynı tohum aynı defter', twin && n > 0, `şut: ${counts.join(', ')}`);
  play({ seed: TEST + 511, who: 'cpu' }, (S) => { one.step(S); return true; }); check('yeni maç boş defterle başlar', n > 0 && !one.shots.length && !one.goals.length && one.spells.length === 1 && one.spells[0].period === 1);
}

// ------------------------------------------------------------------
head('2. DEFTER, TEK TEK OLAYLAR');
/** a pitch on which only happens what the test says */
const lab = () => {
  const S = new Sim({ half: 70, difficulty: 0.76, seed: 1, human: true }), B = new Ledger(); S.setPhase('kickoff'); S.phase = 'play'; S.set = null; S.events.length = 0; S.time = 20; const b = S.ball, tick = (...E: Ev[]) => { S.now += DT; S.time += DT; S.events.push(...E); B.step(S); S.events.length = 0; }; tick();
  /** place in the direction of his attack */ const at = (p: Pl, x: number, z: number) => { b.x = x * S.dir[p.team]; b.z = z * S.dir[p.team]; };
  const shoot = (p: Pl, x: number, z: number, o: Partial<KickPlan> = {}) => { at(p, x, z); b.owner = null; b.last = p; b.lastTeam = p.team; b.shot = { by: p, t: 0, on: false, fine: false, dist: 0, pen: false }; S.lastShot = { by: p, t: S.now }; S.stats.shots[p.team]++; p.kick = { kind: 'shot', at: 0, tot: 1, done: true, power: 0.7, ax: 0, az: 0, target: null, hot: false, fine: 0, ...o }; tick({ e: 'kick', kind: p.kick.kind, p, power: 0.7, hot: !!o.hot }); return B.shots.at(-1)!; };
  const save = (g: Pl, by: Pl) => { b.shot!.on = true; S.stats.on[by.team]++; at(by, 49, 1); b.shot = null; b.last = g; b.lastTeam = g.team; tick({ e: 'save', gk: g, caught: false, hot: false, by, kind: 'low' }); }, goal = (team: 0 | 1, by: Pl) => { const own = by.team !== team; if (b.shot && !own && !b.shot.on) S.stats.on[team]++; S.score[team]++; S.phase = 'goal'; b.x = 50.6 * S.dir[team]; b.z = 1; tick({ e: 'goal', team, by, own, hot: false, dist: 10, how: 'shot', pen: false }); S.phase = 'play'; b.shot = null; };
  const [me, pal, foe] = [S.ps[9], S.ps[10], S.ps[13]]; return { S, B, b, tick, at, shoot, save, goal, me, pal, foe, gk: S.gk(1), my: S.gk(0) };
};
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
{
  { const { S, B, shoot, save, goal, me, pal, gk } = lab(), a = shoot(me, 38, 2); save(gk, me); const b = shoot(pal, 45, -1, { kind: 'header' }); goal(0, pal); check('dönen top: ilk şut kurtarış, ikincisi gol, ikisi ayrı şut', B.shots.length === 2 && a.end === 'save' && a.on && b.end === 'goal' && b.on && b.look.how === 'header' && B.goals[0].shot === b && B.shots.length === S.stats.shots[0]); }
  { const { B, b, tick, shoot, goal, me, foe } = lab(), s = shoot(me, 36, 5); b.shot = null; b.last = foe; b.lastTeam = 1; tick({ e: 'block', p: foe, by: me, v: 20, hot: false }); goal(0, me); check('savunmaya çarpıp giren top vuranın golüdür', s.end === 'goal' && s.turned && s.foe === -1 && B.goals[0].shot === s && !B.goals[0].own); }
  { const { B, b, tick, at, shoot, goal, me, foe } = lab(), s = shoot(me, 36, 5); b.shot = null; b.last = foe; b.lastTeam = 1; tick({ e: 'block', p: foe, by: me, v: 20, hot: false }); const x = s.xg; at(foe, -46, -3); tick({ e: 'kick', kind: 'clear', p: foe, power: 0.5, hot: false }); goal(0, foe); const g = B.goals[0]; check('kendi kalesine: gol karşıya yazılır, kimsenin şutu olmaz, eski şut engellenmiş kalır', g.own && g.team === 0 && g.by === foe.idx && !g.shot && s.end === 'block' && s.foe === foe.idx && s.xg === x && B.shots.length === 1 && near(g.x, 46) && near(g.z, 3), `${g.x} ${g.z}`); }
  { const { B, tick, shoot, goal, me } = lab(), a = shoot(me, 40, 0); tick({ e: 'post', hot: false }); goal(0, me); const b = shoot(me, 40, 0); tick({ e: 'post', hot: false }); tick({ e: 'miss', by: me, close: true, pen: false }); check('direkten giren gol, direkten çıkan direk', a.end === 'goal' && a.post && b.end === 'post' && b.post && !b.on && B.goals.length === 1); }
  { const { tick, shoot, me } = lab(), a = shoot(me, 30, 9); tick({ e: 'miss', by: me, close: false, pen: false }); const b = shoot(me, 44, 0, { kind: 'bicycle' }); tick({ e: 'nogoal', why: '' }); check('dışarı giden ve sayılmayan', a.end === 'off' && !a.on && b.end === 'void' && b.look.how === 'bicycle'); }
  { const { b, B, tick, shoot, me, pal } = lab(), s = shoot(me, 30, 0); b.owner = pal; b.shot = null; tick(); const after = s.end; tick({ e: 'kick', kind: 'pass', p: pal, power: 0.3, hot: false }); check('kısa kalan şut boşa gider, ardından gelen pas şut değildir', after === 'lost' && s.end === 'lost' && B.shots.length === 1); }
  { const { S, shoot, me } = lab(), a = shoot(me, 35, 7); S.dir = [-1, 1]; S.period = 2; S.time = 0; const b = shoot(me, 35, 7), c = shoot(S.ps[20], 35, 7); check('devre değişince aynı yer aynı yere yazılır', near(a.x, 35) && near(b.x, 35) && near(b.z, 7) && near(c.x, 35) && near(c.z, 7) && a.at.period === 1 && b.at.period === 2); }
  { const { S, B, shoot, me } = lab(); shoot(me, 35, 7); S.so = {} as Sim['so']; const n = B.shots.length; shoot(me, 39, 0); check('seri penaltı deftere yazılmaz', B.shots.length === n); }
  check('dakikalar maçtaki gibi yazılır', [[1, 0.2, '1'], [1, 45, '45'], [1, 46.4, '45+2'], [2, 0.5, '46'], [2, 47, '90+2'], [3, 14.9, '105'], [4, 15.5, '120+1']].every(([period, m, s]) => stamp({ period: period as number, m: m as number }) === s));
}

// ------------------------------------------------------------------
head('3. xG');
{
  const at = (x: number, z: number, o: { how?: Partial<KickPlan>; men?: [number, number][]; gk?: [number, number]; team?: 0 | 1; dir?: 1 | -1 } = {}) => { const { S, b, me } = lab(), p = o.team ? S.ps[20] : me; const d = o.dir ?? S.dir[p.team]; S.dir = (o.team ? [-d, d] : [d, -d]) as [number, number]; b.x = x * d; b.z = z * d; for (const q of S.ps) if (q.team !== p.team) { q.x = -30 * d; q.z = q.idx * 2 * d; } (o.men ?? []).forEach(([mx, mz], i) => { const q = S.ps[(1 - p.team) * 11 + 1 + i]; q.x = mx * d; q.z = mz * d; }); const g = S.gk(1 - p.team); [g.x, g.z] = (o.gk ?? [49, 0]).map((v) => v * d); p.kick = { kind: 'shot', at: 0, tot: 1, done: true, power: 0.7, ax: 0, az: 0, target: null, hot: false, fine: 0, ...o.how }; return xg(look(S, p)); };
  const goes = (L: number[]) => L.every((v, i) => !i || v < L[i - 1]), txt = (L: number[]) => L.map((v) => v.toFixed(2)).join(' > '); const D = [44, 38, 33, 27, 20].map((x) => at(x, 0)), W = [0, 6, 12, 18].map((z) => at(42, z)), P = [at(38, 0), at(38, 0, { men: [[38, 1.5]] }), at(38, 0, { men: [[38, 1.5], [42, 0]] }), at(38, 0, { men: [[38, 1.5], [42, 0], [44, 0.5]] })];
  check('uzaklaştıkça azalır', goes(D), txt(D)); check('kenara açıldıkça azalır', goes(W), txt(W)); check('baskı ve araya giren her adamla azalır', goes(P), txt(P)); const G = [at(38, 0, { gk: [48, 5] }), at(38, 0, { gk: [48, 0] })]; check('kaleci köşede kalınca artar', goes(G), txt(G)); const K = [at(41, 0), at(41, 0, { how: { kind: 'header' } })]; check('kafa ayaktan zordur', goes(K), txt(K));
  const M = [at(36, 9, { men: [[40, 6]], gk: [48, 2] }), at(36, 9, { men: [[40, 6]], gk: [48, 2], dir: -1 }), at(36, 9, { men: [[40, 6]], gk: [48, 2], team: 1, dir: 1 }), at(36, 9, { men: [[40, 6]], gk: [48, 2], team: 1, dir: -1 })]; check('iki takım ve iki kale için aynı', M.every((v) => Math.abs(v - M[0]) < 1e-9), M.map((v) => v.toFixed(4)).join(' ')); const all0 = [at(49.7, 0, { gk: [20, 20], how: { hot: true } }), at(-49, 31, { men: [[-47, 30], [-40, 25], [-30, 20], [-20, 15]] })]; check('hiçbir şut kesin değildir', all0[0] <= MOST && all0[1] >= LEAST && LEAST > 0 && MOST < 1, all0.map((v) => v.toFixed(2)).join(', '));
}
{ // The dice are swapped in the step before the strike: the same shot flies somewhere else and ends in another way, and is worth the same. Whoever let the end leak into it would be seen here
  let n = 0, off = 0, other = 0, moved = 0; for (let i = 0; i < 14; i++) {
    const m: Match = { seed: TEST + 700 + i, who: i % 2 ? 'versus' : 'hand', half: 40 }, book = new Ledger(), when: number[] = []; let k = 0; play(m, (S) => { const was = book.shots.length; book.step(S); k++; if (book.shots.length > was) when.push(k); });
    /** as far as four seconds after the j-th shot */ const run = (step: number, j: number, swap: boolean) => { const B = new Ledger(); let c = 0, v = [0, 0]; play(m, (S) => { B.step(S); if (++c === step - 1 && swap) S.rng = new Rng(m.seed * 31 + j); if (c === step) v = [S.ball.vx, S.ball.vz]; return c > step + 260; }); return { s: B.shots[j], v }; };
    when.slice(0, 5).forEach((step, j) => { const a = run(step, j, false), b = run(step, j, true); if (!a.s || !b.s || b.s.by !== a.s.by) return; n++; off = Math.max(off, Math.abs(a.s.xg - b.s.xg)); if (a.s.end !== b.s.end) other++; if (Math.hypot(a.v[0] - b.v[0], a.v[1] - b.v[1]) > 0.05) moved++; });
  } check('xG vuruştan önce bellidir: zar değişince top başka yere gider, değer aynı kalır', n > 20 && off < 0.02 && moved > n * 0.5 && other > 0, `${n} şut, en büyük fark ${off.toFixed(4)}, ${moved} başka uçuş, ${other} başka son`);
}
{
  const open = all.filter((s) => s.look.how !== 'pen'), f = (s: Row) => xg(s.look), sumX = sum(all.map(f)), G = goals(all), mean = goals(open) / open.length, B = [brier(open, f), brier(open, () => mean)], sd = Math.sqrt(sum(all.map((s) => f(s) * (1 - f(s)))));
  check('hiç kullanılmamış tohumlarda toplam xG gole yakın', Math.abs(sumX - G) < 3 * sd + G * 0.06, `${all.length} şut, ${G} gol, xG ${sumX.toFixed(1)}`); const cut = [0, 0.1, 0.25, 0.45, 0.65, 1], bands = cut.slice(1).map((hi, i) => { const q = open.filter((s) => f(s) >= cut[i] && f(s) < hi), x = sum(q.map(f)) / q.length, y = goals(q) / q.length; return { n: q.length, x, y, tol: 0.06 + 3 * Math.sqrt((x * (1 - x)) / q.length) }; });
  // three standard errors and a little: another version of the match may move the numbers, a model that no longer fits it fails
  check('her dilimde söylenen ile olan birbirini tutar, dilimler sırayla artar',bands.every((b, i) => b.n > 20 && Math.abs(b.x - b.y) < b.tol && (!i || b.y > bands[i - 1].y)), bands.map((b) => `%${(b.x * 100).toFixed(0)}→%${(b.y * 100).toFixed(0)}`).join(', ')); check('hep ortalamayı söyleyenden belirgin iyi, iyi pozisyonu kötüsünden ayırır', B[0] < B[1] * 0.85 && rank(open, f) > 0.75, `Brier ${B.map((v) => v.toFixed(3)).join(' / ')}, sıralama ${rank(open, f).toFixed(2)}`);
}

// ------------------------------------------------------------------ a page made of cardboard, as strict as a real one where it matters: order of events, focus only on what can be seen. It counts everything that is done to it
type Hear = { type: string; f: (e: any) => void; first: boolean }; let work = 0;
class Target { ears: Hear[] = []; addEventListener(type: string, f: (e: any) => void, first = false) { this.ears.push({ type, f, first }); } }
class Leaf { parent: Card | null = null; data: string; constructor(data: string) { this.data = data; } get textContent() { return this.data; } }
class Card extends Target {
  parent: Card | null = null; kids: (Card | Leaf)[] = []; cls = new Set<string>(); attrs: Record<string, string> = {}; id = ''; lang = ''; type = ''; tabIndex = -1; onclick: ((e: any) => void) | null = null; onmousedown: ((e: any) => void) | null = null; tag: string; style: Record<string, any> = { setProperty(k: string, v: string) { this[k] = v; } };
  constructor(tag: string) { super(); this.tag = tag; work++; }
  get className() { return [...this.cls].join(' '); } set className(x: string) { work++; this.cls = new Set(x.split(' ').filter(Boolean)); }
  get classList() { const c = this.cls; return { add: (x: string) => { work++; c.add(x); }, remove: (x: string) => { work++; c.delete(x); }, contains: (x: string) => c.has(x) }; }
  get textContent(): string { return this.kids.map((k) => k.textContent).join(''); } set textContent(x: string) { this.replaceChildren(x); } set innerHTML(_: string) { work++; }
  append(...K: (Card | Leaf | string)[]) { work++; for (const k of K) { const n = typeof k === 'string' ? new Leaf(k) : k; if (n.parent) n.parent.kids = n.parent.kids.filter((x) => x !== n); n.parent = this; this.kids.push(n); } }
  replaceChildren(...K: (Card | Leaf | string)[]) { for (const k of this.kids) k.parent = null; this.kids = []; this.append(...K); blurred(); }
  remove() { work++; if (this.parent) this.parent.kids = this.parent.kids.filter((x) => x !== this); this.parent = null; blurred(); }
  setAttribute(k: string, v: string) { work++; this.attrs[k] = v; if (k === 'class') this.cls = new Set(v.split(' ')); }
  get path(): Card[] { return [this, ...(this.parent?.path ?? [])]; } get all(): Card[] { return this.kids.flatMap((k) => (k instanceof Card ? [k, ...k.all] : [])); }
  get isConnected() { return this.path.at(-1) === body; } get shown() { return this.isConnected && !this.path.some((e) => e.cls.has('off')); }
  closest(s: string) { return this.path.find((e) => e.cls.has(s.slice(1))) ?? null; } find(s: string) { return this.all.filter((e) => (s[0] === '.' ? e.cls.has(s.slice(1)) : e.tag === s)); }
  querySelector(s: string) { const P = s.split(' '), last = P.pop()!; return this.find(last).find((e) => P.every((p) => e.parent?.closest(p))) ?? null; }
  focus() { if (this.shown && (this.tag === 'button' || this.tabIndex >= 0)) doc.activeElement = this; } click() { fire(this, 'click'); } scrollIntoView() {} getBoundingClientRect() { return { left: 100, top: 50, width: 800, height: 600 }; }
}
const win = new Target(), body = new Card('body'), doc = { activeElement: body, createElement: (t: string) => new Card(t), createElementNS: (_: string, t: string) => new Card(t) }; let ms = 1000;
/** what is gone or hidden cannot keep the focus */ function blurred() { if (doc.activeElement !== body && !doc.activeElement.shown) doc.activeElement = body; }
const fire = (to: Card, type: string, o: object = {}) => { // window, then down to the target, then up again
  const e = { type, target: to, stopped: false, kept: false, repeat: false, key: '', shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, stopPropagation() { this.stopped = true; }, preventDefault() { this.kept = true; }, ...o }, up: Target[] = [...to.path, win];
  for (const [L, first] of [[[...up].reverse(), true], [up, false]] as const) for (const t of L) { if (e.stopped) return e; if (!first && type === 'click') (t as Card).onclick?.(e); if (!first && type === 'mousedown') (t as Card).onmousedown?.(e); for (const h of t.ears) if (h.type === type && h.first === first) h.f(e); } return e;
};
/** a key as the browser treats it: Enter clicks the button that has the focus, Space when it is let go, unless somebody has prevented it */
const key = (code: string, o: object = {}) => { const e = fire(doc.activeElement, 'keydown', { code, ...o }); if (code === 'Enter' && !e.kept && doc.activeElement.tag === 'button') doc.activeElement.click(); return e; }, lift = (code: string) => { const e = fire(doc.activeElement, 'keyup', { code }); if (code === 'Space' && !e.kept && doc.activeElement.tag === 'button') doc.activeElement.click(); }, tap = (code: string, o: object = {}) => { const e = key(code, o); lift(code); return e; };
/** a real click: what is hit takes the focus unless its mousedown is prevented */
const press = (e: Card) => { fire(e, 'pointerdown'); if (!fire(e, 'mousedown').kept) (e.path.find((q) => q.tag === 'button' || q.tabIndex >= 0) ?? body).focus(); fire(e, 'click'); };
let plugged: object[] = []; const pad = (index: number) => { const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes = [0, 0, 0, 0]; return { index, connected: true, mapping: 'standard', axes, buttons, set(i: number, on: boolean) { buttons[i].pressed = on; buttons[i].value = +on; } }; };
Object.assign(globalThis, { document: doc, addEventListener: win.addEventListener.bind(win), location: { search: '' } }); Object.defineProperty(globalThis, 'navigator', { value: { language: 'tr-TR', getGamepads: () => plugged }, configurable: true }); performance.now = () => ms;
registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) });
const { Analysis } = await import('../src/ui/analysis.ts'), { contrast, course, GOLD, NIGHT, onPitch, tints, VIEW } = await import('../src/ui/analysis-draw.ts'), { TEAMS } = await import('../src/player/kit.ts');

/** the game as far as the screen matters: the panel with its buttons, and what the keys do in it (app.ts, hud.ts) */
const desk = (away = 1, pads = 0) => {
  win.ears.length = 0; body.replaceChildren(); doc.activeElement = body; ms += 1000; const root = new Card('div'), pn = new Card('div'), bt = new Card('div'), P = [pad(0), pad(1)]; plugged = P.slice(0, pads); body.append(root); root.append(pn); pn.className = 'pn off'; bt.className = 'bt'; pn.append(bt);
  const C = new Controls(), A = new Analysis(root as unknown as HTMLElement), g = { on: 0, menu: 0, mute: 0, cam: 0, heard: [] as string[] };
  C.onKey = (c, from) => {
    if (A.hear(c, from)) return; g.heard.push(c); if (c === 'KeyM') g.mute++; if (c === 'KeyL' || c === 'Pad8') g.cam++; if (pn.cls.has('off')) return;
    const B = pn.find('button'), i = B.indexOf(doc.activeElement), d = /ArrowLeft|ArrowUp|Pad14|Pad12/.test(c) ? -1 : /ArrowRight|ArrowDown|Pad15|Pad13/.test(c) ? 1 : 0; if (d) B[(i + d + B.length) % B.length].focus(); else if (c === 'Enter' || c === 'Space') (B[i] ?? B[0]).click();
  };
  C.people = pads > 1 ? 2 : 1; C.poll(DT); g.heard.length = 0; const teams = [TEAMS[0], TEAMS[away]] as const, off = () => { pn.className = 'pn off'; blurred(); };
  const panel = (S: Sim) => { const b = ['DEVAM', 'ANA MENÜ'].map((text, i) => { const e = new Card('button'); e.textContent = text; e.onclick = () => { if (i) g.menu++; else { g.on++; off(); } }; return e; }); bt.replaceChildren(...b); pn.className = 'pn'; b[0].focus(); A.offer(S, ...teams, C.count > 0); };
  const push = (n: number, i: number) => { P[n].set(i, true); C.poll(DT); P[n].set(i, false); C.poll(DT); }, one = (s: string) => root.find(s)[0]; return { root, pn, C, A, g, P, teams, panel, off, push, one, text: (s: string) => one(s)?.textContent ?? '', at: () => root.find('.row').findIndex((r) => r.cls.has('on')), calm: () => { ms += 400; }, go: () => one('.ma-go'), focus: () => doc.activeElement.textContent };
};
/** a match as far as its n-th break, or to the end */
const upTo = (T: ReturnType<typeof desk>, m: Match, breaks = 1): Sim => { let n = 0; return play(m, (S) => { T.A.step(S); return S.phase === 'half' && S.phaseT < DT * 1.5 && ++n >= breaks; }); };
/** what the screen owes to every match, also to one without a single shot: open, read, go through it, close. What is wrong with it */
const audit = (T: ReturnType<typeof desk>, S: Sim): string[] => {
  const { A, g, root } = T, { shots, goals } = A.book, n = shots.length + goals.filter((x) => !x.shot).length, wrong: string[] = [], must = (ok: boolean, what: string) => { if (!ok) wrong.push(what); };
  must([0, 1].every((t) => shots.filter((s) => s.team === t).length === S.stats.shots[t] && goals.filter((x) => x.team === t).length === S.score[t]), 'defter oyunla tutmuyor'); T.panel(S); T.calm(); tap('Tab'); must(A.on, 'açılmadı'); if (!A.on) return wrong;
  const rows = root.find('.row').length, marks = T.one('.pitch').find('.mark').length, sides = root.find('.side').map((e) => e.textContent); must(rows === n && marks === n, `${n} pozisyona ${rows} satır, ${marks} işaret`); must([0, 1].every((t) => sides[t].includes(`${S.stats.shots[t]} şut, ${S.stats.on[t]} isabetli`)) && T.text('.res') === `${S.score[0]} - ${S.score[1]}`, 'başlıktaki sayılar'); if (!n) must(T.text('.list') === 'Şut atılmadı.' && T.text('.info') === '', 'şutsuz maçın yazısı');
  const way = ['End', 'Home', 'ArrowUp', 'ArrowDown'].map((c) => { tap(c); return T.at(); }), first = n ? 0 : -1; must(way.join() === [n - 1, first, n - 1, first].join(), `gezinti ${way.join()}`); fire(T.one('.pitch'), 'pointermove', { clientX: 500, clientY: 350 }); must((T.at() < 0) === !n && !/NaN|undefined/.test(T.text('.ma')), 'haritada gezen fare'); tap('Escape'); must(!A.on && !g.on && !g.menu && T.focus() === 'DEVAM' && !root.find('.ma').length, 'kapanmadı'); return wrong;
};
/** The match a test of the screen is made with: the one it has always been, if there is in it what the test is about, else the first of the next ones that has it, with the same hands and the same rival. Each of them has to pass the audit. null = none of them has it, and that is a failure */
const pick = (m: Match, what: string, enough: (b: Ledger) => boolean, away = 1, pads = 0): Match | null => {
  const wrong: string[] = [], counts: number[] = []; let found: Match | null = null; for (const seed of seeds(m.seed)) { const T = desk(away, pads), before = work, S = upTo(T, { ...m, seed }); if (work !== before) wrong.push(`${seed}: maçta sayfaya dokunuldu`); counts.push(T.A.book.shots.length); for (const w of audit(T, S)) wrong.push(`${seed}: ${w}`); if (enough(T.A.book)) { found = { ...m, seed }; break; } }
  check(`${m.who} ${m.seed}: ilk maç ne getirirse getirsin ekran doğru, ${what} bulundu`, !wrong.length && !!found, [...wrong.slice(0, 5), ...(found ? [] : [`ÖRNEK YOK: ${what}`]), `${counts.length} maçta şut: ${counts.join(', ')}`].join(' | ')); return found;
};

// ------------------------------------------------------------------
head('4. EKRAN, KLAVYE VE FARE');
const long = pick({ seed: TEST + 800, who: 'hand' }, 'gezilecek en az iki şut', (b) => b.shots.length > 1 && b.goals.every((x) => x.shot) /* the last row is a shot */); if (long) {
  const T = desk(), { A, g, root } = T, before = work, S = upTo(T, long); check('maç boyunca sayfaya hiç dokunulmaz', work === before && S.phase === 'half', `${A.book.shots.length} şut`); tap('Tab'); check('panel gelmeden Tab açmaz', !A.on); T.panel(S); const kids = root.kids.length;
  check('panelin yanında düğmesi var, panelin kendi düğmeleri ve odağı aynı', T.go().textContent === 'MAÇ ANALİZİTab' && T.pn.find('button').length === 2 && T.focus() === 'DEVAM'); tap('ArrowRight'); const second = T.focus(); tap('ArrowRight'); check('oklar panelde eskisi gibi gezer', second === 'ANA MENÜ' && T.focus() === 'DEVAM'); check('Shift+Tab ve Ctrl+Tab tarayıcınındır', !key('Tab', { shiftKey: true }).kept && !key('Tab', { ctrlKey: true }).kept && !A.on);
  g.heard.length = 0; const e = tap('Tab'); check('Tab açar, odak listede, panel yerinde durur', A.on && e.kept && doc.activeElement === T.one('.list') && T.pn.shown && root.cls.has('ma-on') && T.one('.ma').attrs.role === 'dialog'); const n = root.find('.row').length; check('her şut bir satır, haritada bir işaret', n === A.book.shots.length + A.book.goals.filter((x) => !x.shot).length && n > 1 && T.one('.pitch').find('.mark').length === n, `${n} satır`);
  const p = root.find('.side').map((q) => q.textContent); check('üstteki sayılar panelinkiyle aynı', [0, 1].every((i) => p[i].includes(`${S.stats.shots[i]} şut, ${S.stats.on[i]} isabetli`) && p[i].startsWith(T.teams[i].name)) && T.text('.res') === `${S.score[0]} - ${S.score[1]}`, p.join(' | '));
  const from = T.at(); tap('ArrowDown'); const next = T.at(); tap('ArrowUp'); tap('ArrowUp'); const prev = T.at(); tap('Home'); const first = T.at(); tap('ArrowLeft'); const round = T.at(); tap('End'); check('oklar şutlar arasında gezer, baştan sona döner', next === (from + 1) % n && prev === (from - 1 + n) % n && first === 0 && round === n - 1 && T.at() === n - 1 && T.one('.list').attrs['aria-activedescendant'] === `ma-${n - 1}`);
  const q = A.book.shots.at(-1)!, told = T.text('.info'); check('seçilen şutun dakikası, adı, türü, sonu, yeri ve xG’si yazar', told.includes(`${stamp(dated(q, A.book.goals))}' ${T.teams[q.team].players[q.by]}`) && told.includes(q.xg.toFixed(2).replace('.', ',')) && /Mesafe\d+ m/.test(told) && /Kale açısı\d+°/.test(told), told); check('xG’nin bu oyunun tahmini olduğu hep yazar', /bu oyunun kendi maçlarından çıkarılmış bir tahmin/.test(T.text('.note')) && /Gerçek futbol verisi değildir/.test(T.text('.note')));
  tap('KeyM'); tap('KeyL'); tap('KeyS'); const f5 = tap('F5'); T.C.poll(DT); check('M sesi yine kapatır, L ve oyun tuşları oyuna geçmez, F5 tarayıcınındır', g.mute === 1 && !g.cam && !f5.kept && g.heard.join() === 'KeyM' && !T.C.I.pass.down && !T.C.I.pass.pressed);
  key('Enter'); check('ENTER ekranı kapatır, maçı sürdürmez, sayfada iz kalmaz', !A.on && !g.on && T.focus() === 'DEVAM' && root.kids.length === kids && !root.cls.has('ma-on')); key('Enter', { repeat: true }); lift('Enter'); ms += 60; tap('Enter'); check('basılı kalan ve hemen ardından gelen ENTER de sürdürmez', !g.on);
  T.calm(); tap('Tab'); tap('Escape'); check('Esc kapatır', !A.on && !g.on && T.focus() === 'DEVAM'); T.calm(); tap('Tab'); T.calm(); tap('Tab'); check('Tab da kapatır', !A.on); T.calm(); tap('Tab'); key('Space'); lift('Space'); check('Boşluk kapatır, bırakılınca düğmeye basmaz', !A.on && !g.on);
  T.calm(); tap('ArrowRight'); tap('Tab'); tap('Escape'); check('panelde seçili olan düğme seçili kalır', T.focus() === 'ANA MENÜ'); T.calm(); tap('ArrowLeft'); tap('Enter'); check('sonraki ENTER maçı sürdürür', g.on === 1 && !g.menu && !T.pn.shown); T.calm(); tap('Tab'); check('panel kapanınca açılmaz', !A.on);
}
/** where the shots of a book are on the map, and which of them have the place for themselves: only those can be told apart with the pointer */
const places = (b: Ledger) => { const spots = b.shots.map((s) => (s.team ? [-s.x, -s.z] : [s.x, s.z])); return { spots, lone: spots.map((_, i) => i).filter((i) => spots.every((q, j) => j === i || Math.hypot(spots[i][0] - q[0], spots[i][1] - q[1]) > 0.1)) }; };
const apart = pick({ seed: TEST + 801, who: 'bot' }, 'fareyle seçilecek şut', (b) => places(b).lone.length > 0, 3); if (apart) {
  const T = desk(3), { A, g, root } = T, S = upTo(T, apart); T.panel(S); let through = 0; win.addEventListener('pointerdown', () => through++); press(T.go()); check('düğmeye tıklamak açar', A.on && !g.on); press(T.one('.shut')); check('KAPAT düğmesi, odak yine DEVAM’da', !A.on && T.focus() === 'DEVAM' && !g.on); T.calm(); press(T.go()); through = 0;
  const k = Math.min(800 / VIEW.w, 600 / VIEW.h), px = (x: number, z: number) => ({ clientX: 500 + (x - VIEW.x - VIEW.w / 2) * k, clientY: 350 + (z - VIEW.y - VIEW.h / 2) * k }), { shots } = A.book, { spots, lone } = places(A.book);
  const hit = lone.filter((i) => { fire(T.one('.pitch'), 'pointermove', px(spots[i][0], spots[i][1])); return T.text('.info').includes(`${stamp(dated(shots[i], A.book.goals))}' ${T.teams[shots[i].team].players[shots[i].by]}`); }).length; check('fareyle üstüne gelinen şut seçilir', hit === lone.length && hit > 0, `${hit} şut`); const was = T.at(); fire(T.one('.pitch'), 'pointermove', px(0, -VIEW.h)); check('boş yere gelince seçim kalır', T.at() === was);
  press(root.find('.row')[0]); check('listeden tıklanan seçilir', T.at() === 0); fire(T.one('.ma'), 'pointerdown'); check('ekrana tıklamak ne kapatır ne oyuna geçer', A.on && through === 0); press(T.one('.shut')); T.calm(); T.go().focus(); key('Enter'); check('düğme odaktayken ENTER açar, maçı sürdürmez', A.on && !g.on); tap('Escape'); const c = onPitch({ left: 100, top: 50, width: 800, height: 600 }, 500, 350); check('haritanın ortası sayfadaki yerinde', near(c.x, VIEW.x + VIEW.w / 2) && near(c.z, VIEW.y + VIEW.h / 2));
}

head('5. EKRAN, KUMANDA VE İKİ KİŞİ');
const two = pick({ seed: TEST + 802, who: 'versus' }, 'gezilecek en az iki şut', (b) => b.shots.length > 1, 2, 2); if (two) {
  const T = desk(2, 2), { A, g, P, C } = T, S = upTo(T, two); T.panel(S); check('kumanda varken düğmede Y yazar', T.go().textContent === 'MAÇ ANALİZİTabY'); T.push(1, 3); check('ikinci oyuncu da Y ile açar', A.on && !g.on); const names = T.root.find('.name').map((e) => e.textContent).join(' '); check('takımların yanında kimin oynadığı yazar', names === 'ŞİMŞEKP1 RONINP2', names);
  const n = T.root.find('.row').length, a = T.at(); T.push(0, 13); const down = T.at(); P[1].axes[1] = -1; C.poll(DT); C.poll(DT); P[1].axes[1] = 0; C.poll(DT); check('yön tuşu ve çubuk gezer, her itiş bir adım', n > 1 && down === (a + 1) % n && T.at() === a, `${n} satır`); T.push(0, 8); T.push(0, 2); check('SELECT ve X oyuna geçmez', A.on && !g.cam);
  for (const [i, name] of [[1, 'B'], [0, 'A'], [9, 'START'], [3, 'Y']] as const) { if (!A.on) { T.push(1, 3); T.calm(); } T.push(0, i); const shut = !A.on && !g.on && T.focus() === 'DEVAM'; T.push(1, 0); check(`${name} kapatır, ne o ne ötekinin hemen ardından gelen A’sı maçı sürdürür`, shut && !g.on); T.calm(); }
  P[0].set(3, true); P[1].set(0, true); C.poll(DT); P[0].set(3, false); P[1].set(0, false); C.poll(DT); check('aynı karede biri Y, öteki A: maç yanlışlıkla sürmez', !g.on); T.calm(); if (A.on) { T.push(0, 1); T.calm(); } T.push(1, 0); check('sonraki A sürdürür', g.on === 1);
}

head('6. MAÇTAN MAÇA');
const full = pick({ seed: TEST + 803, who: 'hand' }, 'boşalacak bir defter', (b) => b.shots.length > 0); if (full) {
  const T = desk(1), { A, root } = T, S = upTo(T, full); T.panel(S); tap('Tab'); const open = A.on; S.nextHalf(); A.step(S); check('maç kendiliğinden sürerse ekran kapanır, eski düğme açmaz', open && !A.on && !root.find('.ma').length); T.calm(); tap('Tab'); check('oyun sürerken Tab açmaz', !A.on);
  const old = A.book.shots.length, next = play({ seed: TEST + 804, who: 'cpu' }, (S) => { A.step(S); return S.time > 1; }); check('rövanş ve yeni tur boş defterle başlar', old > 0 && next.time > 1 && A.book.shots.length < old && A.book.shots.every((s) => s.at.m < 2) && A.book.spells.length === 1);
}
{ // cup ties to the very end: extra time and kicks from the mark, on the same screen
  let kicks = 0, extra = 0, seen = 0; const T = desk(4), wrong: string[] = []; for (let i = 0; i < 60 && (!kicks || extra < 2); i++) {
    const S = upTo(T, { seed: TEST + 900 + i, who: i % 2 ? 'cpu' : 'hand', extra: true, half: 45 }, 99); extra += +(S.period > 2); T.panel(S); T.calm(); tap('Tab'); seen++; const { book } = T.A, left = (e: Card) => parseFloat(e.style.left), up = (L: number[]) => L.every((v, i) => v >= 0 && v <= 100 && (!i || v >= L[i - 1])), sides = T.root.find('.side').map((e) => e.textContent), per = T.root.find('.per').map((e) => e.textContent).join(), balls = T.root.find('.g').map(left);
    if (T.root.find('.row').length !== S.stats.shots[0] + S.stats.shots[1] + book.goals.filter((g) => !g.shot).length) wrong.push('satır sayısı'); if (![0, 1].every((t) => sides[t].includes(`${S.stats.shots[t]} şut`))) wrong.push('başlık'); if (per !== ['1. yarı', '2. yarı', 'Uzatma 1', 'Uzatma 2'].slice(0, book.spells.length).join()) wrong.push(per); if (balls.length !== S.score[0] + S.score[1] || !up(balls) || !up(T.one('.ticks').find('span').map(left))) wrong.push('grafikteki goller ve dakikalar'); if (T.text('.ttl') !== 'MAÇ ANALİZİMaç sonu') wrong.push(T.text('.ttl'));
    const res = T.text('.res'); if (S.so) { kicks++; if (!res.includes(`Penaltılar ${S.so.kicks.map((k) => k.filter(Boolean).length).join(' - ')}`) || !T.text('.note').includes('Seri penaltılar sayılmaz.')) wrong.push('penaltılar ' + res); } else if (res.includes('Penaltı')) wrong.push('olmayan penaltılar'); tap('Escape'); T.calm(); T.off();
  } check('kupa maçlarının sonunda sayılar, devreler, goller ve seri penaltılar yerinde', !wrong.length && kicks > 0 && extra > 1, wrong.join(' | ') || `${seen} maç, ${extra} uzatma, ${kicks} seri penaltı`);
}
{ const T = desk(1), { A } = T, S = play({ seed: 5, who: 'cpu' }, (S) => { A.step(S); return true; }); S.phase = 'half'; T.panel(S); tap('Tab'); tap('ArrowDown'); tap('End'); fire(T.one('.pitch'), 'pointermove', { clientX: 300, clientY: 300 }); check('şutsuz maçta da açılır ve bunu söyler', A.on && T.text('.list') === 'Şut atılmadı.' && !/NaN|undefined/.test(T.text('.ma'))); tap('Escape'); }

head('7. ÇİZİM VE DİL');
{
  const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), far = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i])), pairs = TEAMS.flatMap((h) => TEAMS.filter((a) => a !== h).map((a) => ({ h, a, c: tints(h.kit, a.kit) }))), weak = pairs.filter(({ c }) => c.some((x) => contrast(x, NIGHT) < 3 || far(x, GOLD) < 90) || far(c[0], c[1]) < 90);
  check('hangi iki takım oynarsa oynasın renkleri gecede okunur, birbirinden ve seçim sarısından ayrılır', !weak.length, weak.map(({ h, a, c }) => `${h.short}-${a.short} ${c}`).join(' | ') || [TEAMS[0].short, tints(TEAMS[0].kit, TEAMS[1].kit)[0], ...TEAMS.slice(1).map((a) => `${a.short} ${tints(TEAMS[0].kit, a.kit)[1]}`)].join(' '));
  const flat = (v: number, n: number, period: number) => ({ period, m: n, ran: Array(n).fill(1), push: [Array(n).fill(v), Array(n).fill(v / 2)] as [number[], number[]] }), c = course([flat(0.4, 47, 1), flat(0.4, 45, 2)], ['#ffffff', '#ff0000']), x = [c.at({ period: 1, m: 0 }), c.at({ period: 1, m: 20 }), c.at({ period: 1, m: 47 }), c.at({ period: 2, m: 0 }), c.at({ period: 2, m: 45 })]; check('grafikte dakikalar soldan sağa, uzayan dakikalar kendi devresinde', x.every((v, i) => !i || v >= x[i - 1]) && x[0] === 0 && near(x[2], 47 / 92) && near(x[4], 1), x.map((v) => v.toFixed(2)).join(' '));
  check('iki takım aynı ölçekle, eşit baskı düz çizgi', wave(flat(0.4, 45, 1)).every(([, a, b]) => Math.abs(a - 0.4) < 0.02 && Math.abs(b - 0.2) < 0.01));
}
const told = pick({ seed: TEST + 805, who: 'bot', half: 110 }, 'İngilizce anlatılacak şut', (b) => b.shots.length > 0); if (told) {
  Object.assign(globalThis, { location: { search: '?lang=en' } }); const T = desk(1), S = upTo(T, told); T.panel(S); const go = T.go().textContent; tap('Tab'); let words = T.text('.ma'); for (const _ of T.root.find('.row')) { tap('ArrowDown'); words += T.text('.info'); } for (const t of T.teams) for (const n of [t.name, t.short, ...t.players]) words = words.replaceAll(n, '');
  check('İngilizce ekran baştan sona İngilizce', go === 'MATCH ANALYSISTab' && T.one('.ma').lang === 'en' && !/[çğışöüÇĞŞÖÜİ]/.test(words) && !/undefined|NaN/.test(words) && /not real football data/.test(words), T.text('.info')); tap('Escape'); T.calm(); Object.assign(globalThis, { location: { search: '' } }); T.panel(S); tap('Tab'); check('dil değişince sonraki açılış Türkçe', T.one('.ma').lang === 'tr' && T.text('.ttl').startsWith('MAÇ ANALİZİ')); tap('Escape');
}
{ const S = new Sim({ half: 70, difficulty: 0.76, seed: 9, human: false }), B = new Ledger(), none = newInput(); S.setPhase('kickoff'); let t = 0n, n = 0; for (; n < 12000 && S.phase !== 'half'; n++) { S.step(DT, none); const a = process.hrtime.bigint(); B.step(S); t += process.hrtime.bigint() - a; S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); } check('defter bir adımın yüzde birini bile almaz', Number(t) / n < 1e9 / 60 / 100, `${(Number(t) / n / 1000).toFixed(2)} µs`); }
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
