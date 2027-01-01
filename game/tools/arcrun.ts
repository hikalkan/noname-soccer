// node tools/arcrun.ts [late windows per level, 40] [root of the copy before, ../base] - one goal behind and the time runs out: does one man of the computer's side come for the ball that is headed out, and what does it cost?
// 1. who and when: the same cross behind, level and ahead, early and late, on every level, with one, two and no people. Where nobody may go the scene has to be the one of the other copy step by step
// 2. scenes, at both ends and on both wings, ORTA and ZOR, the same picture and the same luck for the other copy and for this one, old -> new: a cross comes out of the box, with the way to goal open and with three men in it,
//    and a cross the others take down and break with. Who gets the second ball and when, what he does with it, how many are at home, who has to run back.
//    Their keeper: in his own area as long as somebody is on his way or nothing comes at him. When something does he may come out for it as he always has, no more often than in the other copy and never out of his own third
// 3. the last nine minutes of whole matches with the computer one goal behind, the same seeds in both copies: second balls, shots, goals for and against
// 4. matches that may not change at all, and the others up to the step in which it may begin
// Nothing in a match is touched but in the scenes, where the clearing header is given. Everything printed is also written to art/cache/qa/arcrun.log. The exit code is 1 when a limit is broken.
// The copy before is the game without src/game/arcrun.ts. Only its src folder is read, from ../base when no other place is given. In a clean repository there is none, see the head of tools/lateback.ts for how to make one.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Sim } from '../src/game/sim.ts';
import { Rng } from '../src/core/math.ts';
import { runner } from '../src/game/arcrun.ts';
import { F } from '../src/game/field.ts';
import type { Formation } from '../src/game/formation.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Pl } from '../src/game/types.ts';

type Game = typeof Sim; type Side = 0 | 1;
const DT = 1 / 60, hyp = Math.hypot, KOLAY = 0.45, ORTA = 0.76, ZOR = 0.95, FORMS: Formation[] = ['4-4-2', '4-3-3', '3-5-2'];
/** another number as soon as one step goes another way */
const stamp = (n: number, s: Sim) => { let m = n ^ s.rng.s ^ Math.round(s.ball.x * 1e4) ^ Math.imul(Math.round(s.ball.z * 1e4), 31); for (const p of s.ps) m = Math.imul(m ^ Math.round(p.x * 1e3) ^ Math.imul(Math.round(p.z * 1e3), 17), 16777619); return m; };
/** men of the field of this side who stay at home, `but` aside: 26 m from the goal they attack at the moment he goes, and since then one step has been made, so a metre less counts as well */
const home = (s: Sim, t: number, d: number, but: Pl | null) => s.mates(t).filter((q) => q.idx && q !== but && F.HX - q.x * d >= 25).length;
/** The keeper of the side that is behind, metres from the halfway line, below 0 = in his own half. LINE = a metre inside his own area, where he stays as long as his side attacks: standing he is never more than 13 m off his goal line. THIRD = the end of his own third, further up he has no business at all */
const LINE = -35, THIRD = -F.HX / 3;
/** Does something come at the goal of side t, which attacks towards `end`? A rival has the ball in its half, or it is nobody's, no pass of its own, and in its third within the next 2.5 seconds. Where the keeper is or wants to go is not asked: he cannot excuse himself */
function danger(s: Sim, t: Side, end: number) {
  const b = s.ball; if (b.owner) return b.owner.team !== t && b.x * end < 0; if (b.lastTeam === t && b.target?.team === t) return false; for (let i = 0; i <= 25; i++) if (s.predAt(i)[0] * end < THIRD) return true; return false;
}
/** he is looked at every so many steps, and compared so many seconds after somebody has been sent */
const LOOK = 6, AFTER = [0, 1, 2, 3, 5];
/** where he is then, whether he runs up the pitch, whether something comes at him */
interface Look { x: number; out: boolean; risk: boolean }

// ------------------------------------------------------------------ 1. and 2. scenes
/** score = [their own goals, those of the others], `t` = the side that crosses, `on` = somebody is meant to go */
interface Cond { name: string; level: number; minute: number; score: [number, number]; period?: number; t?: Side; human?: boolean; seats?: Side[]; on: boolean }
const LATE = { level: ORTA, minute: 84, score: [0, 1] as [number, number], on: false }, CONDS = {
  orta: { ...LATE, name: 'ORTA, 84’, bir geride', on: true }, zor: { ...LATE, name: 'ZOR, 84’, bir geride', level: ZOR, on: true }, first: { ...LATE, name: 'bilgisayar ilk takım, ZOR', level: ZOR, t: 0, seats: [1], on: true }, pair: { ...LATE, name: 'iki kişi birlikte, ORTA', seats: [0, 0], on: true },
  early: { ...LATE, name: 'ZOR, 80’, bir geride', level: ZOR, minute: 80 }, half: { ...LATE, name: 'ZOR, ilk yarı 44’, bir geride', level: ZOR, minute: 44, period: 1 }, level: { ...LATE, name: 'ZOR, 84’, berabere', level: ZOR, score: [0, 0] }, ahead: { ...LATE, name: 'ZOR, 84’, bir önde', level: ZOR, score: [1, 0] },
  two: { ...LATE, name: 'ZOR, 84’, iki geride', level: ZOR, score: [0, 2] }, extra: { ...LATE, name: 'ZOR, uzatma 117’, bir geride', level: ZOR, minute: 117, period: 4 }, kolay: { ...LATE, name: 'KOLAY, 84’, bir geride', level: KOLAY }, cup: { ...LATE, name: 'KOLAY kupa finali (0.55), bir geride', level: 0.55 },
  duel: { ...LATE, name: 'karşılıklı iki kişi, 84’, bir geride', level: ZOR, seats: [0, 1] }, cpu: { ...LATE, name: 'bilgisayar kendi kendine, bir geride', human: false },
} satisfies Record<string, Cond>;
type Which = keyof typeof CONDS; type How = 'open' | 'crowd' | 'lost';
/** up the pitch from the middle, across it (+ = the wing with the ball), pace up the pitch and across. By the number of the man in 4-4-2 when the ball is on the wing of number 8; on the other wing the man of the other side takes his place */
type Spot = [number, number, number?, number?];
const MIRROR = [0, 4, 3, 2, 1, 8, 7, 6, 5, 10, 9], WINGER = 8, STRIKER = 10, MEN: Spot[] = [[-44, 0], [14, -20], [10, -6], [9, 7], [25, 18], [33, -17], [20, -2], [34, 9], [39, 22, 1.5, -2], [40.5, -6], [40, 3]];
const FOES: Spot[] = [[49.2, 1], [41.5, 19.5], [42.6, 3], [42.4, -5], [42, -12], [34, 16], [36.5, 3], [36, -6], [32, -15], [19, 7], [16, -6]], /** three of them come out of the box to the arc */ CROWD: Record<number, Spot> = { 5: [31, 8], 6: [31.5, 2], 7: [30, -4] };
const CELLS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const, LUCK = 16, seedOf = (i: number, cell: number) => 700 + i * 17 + cell;
/** `out` = the cross has come out of the box, `ran` = so many men have gone for it, `won` = the first to have the ball after that was one of theirs, after `at` seconds; `behind` = men between the ball and their own goal a second after the others have won it.
 *  Their keeper: `gk` = the furthest up he was while he had to stay in his area, for `calm` seconds in all, `risk` = the same while something came at him, -99 = nothing did; `looks` = one every LOOK steps, `sent` = the look at which the first man had been sent, -1 = nobody */
interface Deed { print: number; out: boolean; ran: number; posts: string[]; home: number; gk: number; calm: number; risk: number; looks: Look[]; sent: number; pace: number; won: boolean; at: number; deed: string; shot: boolean; goal: boolean; behind: number; stays: boolean; back: number }
function show(Game: Game, how: How, C: Cond, end: number, wing: number, seed: number): Deed {
  const t = C.t ?? 1, foe = (1 - t) as Side, P = C.period ?? 2, s = new Game({ half: 6000, difficulty: C.level, seed, human: C.human ?? true, draw: true, style: STYLES[0], ...(C.seats ? { seats: C.seats } : {}) }, [0.8, 0.8]), I = s.people.all.map(() => newInput()), luck = new Rng(seed * 31 + 7), jit = () => luck.range(-0.5, 0.5);
  const at = (i: number) => (end * wing > 0 ? i : MIRROR[i]), T = (i: number) => s.ps[t * 11 + at(i)], O = (i: number) => s.ps[foe * 11 + at(i)];
  s.dir = (t ? [-end, end] : [end, -end]) as [number, number]; s.period = P; s.time = (s.len * (C.minute - [0, 45, 90, 105][P - 1])) / (P < 3 ? 45 : 15); s.score = (t ? [C.score[1], C.score[0]] : C.score.slice()) as [number, number]; s.set = null; s.setPhase('play'); s.now = 20 + luck.next();
  const put = (p: Pl, [u, z, vu = 0, vz = 0]: Spot) => { s.resetTo(p); Object.assign(p, { x: (u + jit()) * end, z: (z + jit()) * wing, vx: vu * end, vz: vz * wing, think: luck.range(0, 0.3) }); p.face = hyp(vu, vz) > 1 ? Math.atan2(p.vx, p.vz) : (s.dir[p.team] * Math.PI) / 2; Object.assign(s.plan[p.id], { x: p.x, z: p.z, run: false }); };
  MEN.forEach((q, i) => put(T(i), q)); FOES.forEach((q, i) => put(O(i), (how === 'crowd' && CROWD[i]) || q));
  const w = T(WINGER), D: Deed = { print: 7, out: false, ran: 0, posts: [], home: 9, gk: -99, calm: 0, risk: -99, looks: [], sent: -1, pace: 0, won: false, at: 9, deed: '', shot: false, goal: false, behind: 0, stays: false, back: 0 }; s.putBall(w.x + Math.sin(w.face) * 0.5, w.z + Math.cos(w.face) * 0.5); s.ball.lastTeam = t; s.gain(w); s.had = t; s.wonAt = s.now - 9; s.events.length = 0; s.startKick(w, 'cross', 0.7, 0, 0, T(STRIKER));
  /** seconds since it has come out, -1 = not yet */ let left = -1, last: Pl | null = null, met = false, man: Pl | null = null, from = 0, risk = false;
  for (let n = 0; n < 60 * 9 && left < 5; n++) {
    s.step(DT, I); const b = s.ball, r = runner(s, t); D.print = stamp(D.print, s); if (left >= 0) left += DT;
    // while somebody is on his way there is no excuse for the keeper. Once he has come out for a danger it lasts until he has stopped (3 m/s) and is back in his area, after that he has to stay there again
    const k = s.gk(t), up = k.x * end; risk = !r && (danger(s, t, end) || (risk && (up >= LINE || k.vx * end > 3))); if (risk) D.risk = Math.max(D.risk, up); else { D.gk = Math.max(D.gk, up); D.calm += DT; }
    if (r && D.sent < 0) D.sent = Math.ceil(n / LOOK); if (n % LOOK === 0) D.looks.push({ x: up, out: k.state === 'move' && k.run && k.wx * end > 0.3, risk });
    if (r) { if (r !== last) { D.ran++; D.posts.push(r.idx ? r.post : 'gk'); D.home = Math.min(D.home, home(s, t, end, r)); } last = r; D.pace = Math.max(D.pace, hyp(r.vx, r.vz)); }
    if (left < 0) {
      if (b.owner && b.owner !== w) break; if (b.owner || b.lastTeam !== t || b.vy >= 0 || b.y > 3.2 || s.sinceKick < 0.4 || F.HX - b.x * end > 16) { s.events.length = 0; if (s.phase !== 'play') break; continue; }
      // it comes down on the heads of all of them: from here on both copies get the same ball
      for (const p of s.ps) if (p.state === 'kick') s.resetTo(p); left = 0; D.out = true; man = r; from = r ? r.x * end : 0;
      if (how === 'lost') { const q = O(9); s.resetTo(q); s.putBall(q.x - end * 0.5, q.z); s.gain(q); for (const i of I) { i.mx = -end; i.sprint = true; } }      // the first ball finds their striker, and whoever plays him runs straight at the goal
      else { const v = luck.range(10, 16), a = luck.range(-0.45, 0.45), h = O(2); Object.assign(b, { vx: -end * Math.cos(a) * v, vz: Math.sin(a) * v, vy: 3.5, curl: 0, lift: 0, wob: 0, hot: 0, target: null, shot: null, last: h, lastTeam: foe }); h.cool = 0.5; s.sinceKick = 0; s.turnedAt = s.now; s.stray = false; s.lastPassFrom = null; }
      s.events.length = 0; continue;
    }
    if (how === 'lost') { if (left < 0.1) D.stays ||= left > 0.04 && !!r; if (Math.abs(left - 1) < DT * 0.6) D.behind = s.mates(t).filter((q) => q.idx && (b.x - q.x) * end > 1).length; if (man && Math.abs(left - 2.5) < DT * 0.6) D.back = from - man.x * end; }
    if (b.owner && !met) { met = true; D.won = b.owner.team === t; D.at = left; } if (b.shot?.by.team === t) D.shot = true;
    for (const e of s.events.splice(0)) {
      if (e.e === 'goal' && e.team === t) D.goal = true; if (e.e !== 'kick') continue; if (!met) { met = true; D.won = e.p.team === t; D.at = left; } if (e.p.team !== t || !D.won || D.deed) continue; const to = b.target;
      D.deed = b.shot?.by === e.p ? (e.p.kick?.first ? 'gelişine şut' : 'şut') : e.kind === 'cross' ? 'orta' : to?.team === t && Math.abs(to.tz) > 13 ? 'kanada' : to?.team === t && hyp(to.tx - b.x, to.tz - b.z) < 13 ? 'kısa pas' : 'başka top';
    }
    if (s.phase !== 'play') break;
  }
  if (D.won && !D.deed) D.deed = s.ball.owner?.team === foe ? 'kaptırdı' : 'taşıdı'; return D;
}

// ------------------------------------------------------------------ 3. and 4. matches
type Sums = Record<string, [number, number]>;
/** from = it begins in this minute with this score (the person first), `strict` = nothing at all may change in it */
interface Mode { name: string; level: number; human?: boolean; seats?: [0, 1]; from?: { minute: number; score: [number, number] }; strict?: boolean }
const BEHIND = { minute: 81, score: [1, 0] as [number, number] }, WINDOWS: Mode[] = [{ name: 'ORTA', level: ORTA, from: BEHIND }, { name: 'ZOR', level: ZOR, from: BEHIND }];
const ALIKE: Mode[] = [
  { name: 'KOLAY, bütün maç', level: KOLAY, strict: true }, { name: 'KOLAY, 81’, bir geride', level: KOLAY, from: BEHIND, strict: true }, { name: 'karşılıklı iki kişi, bütün maç', level: ZOR, seats: [0, 1], strict: true }, { name: 'karşılıklı iki kişi, 81’, bir geride', level: ZOR, seats: [0, 1], from: BEHIND, strict: true },
  { name: 'bilgisayar kendi kendine, bütün maç', level: ORTA, human: false, strict: true }, { name: 'bilgisayar kendi kendine, 81’, bir geride', level: ORTA, human: false, from: BEHIND, strict: true }, { name: 'ORTA, bütün maç', level: ORTA }, { name: 'ZOR, bütün maç', level: ZOR },
  { name: 'ZOR, 81’, berabere', level: ZOR, from: { minute: 81, score: [0, 0] } }, { name: 'ZOR, 81’, bir önde', level: ZOR, from: { minute: 81, score: [0, 1] } }, { name: 'ZOR, 81’, iki geride', level: ZOR, from: { minute: 81, score: [2, 0] } },
];
/** `froze` = the step from which on it may be another match, -1 = never; `wrong` = steps with somebody on his way when nobody may be */
interface Row { seen: Sums; goals: [number, number]; print: number; froze: number; wrong: number; steps: number; ms: number }
/** the time and the score for it, written down once more here and not taken from the game */
const may = (s: Sim) => s.cfg.human && s.cfg.difficulty > 0.6 && s.people.all.length < 2 && s.period === 2 && s.minute >= 82 && s.score[0] - s.score[1] === 1;
/** two people against each other, the same simple hands for both: at the ball, at the goal, a pass when somebody is near */
function hands(s: Sim) {
  const H = s.people.all.map((c) => ({ c, I: newInput(), key: '' as BtnName | '', left: 0, next: 0 })); let t = 0;
  return () => { t++; return H.map((h) => {
    const p = h.c.man, I = h.I, b = s.ball, own = b.owner === p || s.set?.taker === p, gx = s.goalX(p.team), dg = hyp(gx - p.x, p.z), x = own ? gx - p.x : b.x + b.vx * 0.25 - p.x, z = own ? -p.z * (dg < 28 ? 1 : 0.2) : b.z + b.vz * 0.25 - p.z, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = true;
    if (t >= h.next) { const key: BtnName | '' = s.set?.taker === p ? (s.set.kind === 'penalty' ? 'shoot' : 'pass') : own && !p.idx ? 'pass' : own ? (dg < 21 ? 'shoot' : s.space(p.x, p.z, 1 - p.team) < 3 ? 'pass' : '') : b.owner && b.owner.team !== p.team && l < 5 ? 'tackle' : ''; if (key) { h.key = key; h.left = key === 'shoot' ? 26 : 8; h.next = t + h.left + 16; } }
    for (const k of BTNS) { const q = I[k], down = h.key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } if (--h.left <= 0) h.key = ''; return I;
  }); };
}
function match(Game: Game, { level, human = true, seats, from, strict }: Mode, seed: number): Row {
  const s = new Game({ half: from ? 300 : 110, difficulty: level, seed, human, ...(seats ? { seats } : {}), draw: true, style: STYLES, formations: [FORMS[seed % 3], FORMS[(seed >> 1) % 3]] }, [0.8, 0.8]), I = newInput(), two = seats && hands(s), G = { S: s, ctl: {} as { bot?: (I: unknown) => void } }, luck = new Rng(seed);
  Math.random = () => luck.next(); Object.assign(globalThis, { window: globalThis, __game: G }); if (human && !seats) (0, eval)(BOT); if (from) { s.period = 2; if (seed & 1) s.dir = [-1, 1]; s.placeKickoff((seed & 1) as Side); s.time = (s.len * (from.minute - 45)) / 45; s.score = [...from.score]; } s.setPhase('kickoff');
  const R: Row = { seen: {}, goals: [0, 0], print: 7, froze: -1, wrong: 0, steps: 0, ms: 0 }, add = (k: string, v: number | boolean = 1, n = 1) => { const o = (R.seen[k] ??= [0, 0]); o[0] += +v; o[1] += n; }, t0 = performance.now(); let was = false, last: Pl | null = null, ball = -1;
  for (; R.steps < 60000 && s.phase !== 'full'; R.steps++) {
    if (two) s.step(DT, two()); else { G.ctl.bot?.(I); s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; }
    const b = s.ball, d = s.dir[1], now = may(s), r = runner(s, 1); if (R.froze < 0) { if (now && !strict) R.froze = R.steps; else R.print = stamp(R.print, s); }
    if (runner(s, 0) || (r && !now && !was)) R.wrong++; if (r && r !== last) { add('geç gelen/maç', 1, 0); add('o giderken evde kalan', home(s, 1, d, r)); } last = r; if (r) { add('kaleci kalesinde', s.gk(1).x * d < LINE); add('tek kişi, kaleci değil, stoper değil', r.idx > 0 && r.post !== 'cb'); }
    if (from && s.phase === 'play') { // from the header out of the box until somebody has it
      if (ball >= 0 && (b.owner || s.now - ball > 3)) { add('kafayla çıkan top onlarda', b.owner?.team === 1); ball = -1; }
      for (const e of s.events) if (e.e === 'kick') { if (ball >= 0) { add('kafayla çıkan top onlarda', e.p.team === 1); ball = -1; } if (b.shot?.by === e.p) add(e.p.team ? 'şut/maç' : 'yediği şut/maç', 1, 0); if (e.kind === 'header' && !e.p.team && s.had === 1 && F.HX - b.x * d < 18) ball = s.now; }
    } else ball = -1;
    was = now; s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  }
  if (s.phase !== 'full') throw Error(`maç bitmedi: tohum ${seed}`); R.goals = [s.score[0] - (from?.score[0] ?? 0), s.score[1] - (from?.score[1] ?? 0)]; R.ms = performance.now() - t0; return R;
}

// ------------------------------------------------------------------ who does the work
/** `old` = in the game of the other copy */
type Job = { old: boolean } & ({ how: How; cond: Which; cell: number; luck: number } | { mode: Mode; seed: number });
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
if (!isMainThread) {
  const Old = ((await import(new URL('src/game/sim.ts', workerData as string).href)) as { Sim: Game }).Sim;
  parentPort!.on('message', (j: Job | null) => { if (!j) { parentPort!.close(); return; } const G = j.old ? Old : Sim; parentPort!.postMessage('how' in j ? Array.from({ length: j.luck }, (_, i) => show(G, j.how, CONDS[j.cond], CELLS[j.cell][0], CELLS[j.cell][1], seedOf(i, j.cell))) : match(G, j.mode, j.seed)); });
} else {
  const started = Date.now(), N = Number(process.argv[2] ?? 40), BASE = process.argv[3] ? pathToFileURL(resolve(process.argv[3]) + '/') : new URL('../../base/', import.meta.url), broken: string[] = [], text: string[] = [], say = (x = '') => { text.push(x); console.log(x); };
  if (!Number.isInteger(N) || N < 1) throw Error(`maç sayısı 1 ya da daha büyük bir tam sayı olmalı: ${process.argv[2]}`); if (!existsSync(new URL('src/game/sim.ts', BASE))) throw Error(`eski sürüm burada yok, yolunu ikinci sırada ver: ${BASE.href}`); if (existsSync(new URL('src/game/arcrun.ts', BASE))) throw Error(`bu eski sürüm değil, içinde arcrun.ts var: ${BASE.href}`);
  const check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(what); say(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(68)} ${value}`); }, mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1), pc = (x: number) => `%${Math.round(100 * x)}`;
  /** all the answers, in the order of the jobs. When a worker fails the others get no more, and the first failure is thrown */
  const pool = async (jobs: Job[]) => {
    const out: unknown[] = Array(jobs.length), wrong: Error[] = []; let n = 0;
    const worker = () => new Promise<void>((ended) => {
      const w = new Worker(new URL(import.meta.url), { workerData: BASE.href }); let i = 0, told = false, cause: unknown; const go = () => { if (wrong.length || n >= jobs.length) { told = true; w.postMessage(null); } else w.postMessage(jobs[(i = n++)]); };
      w.on('message', (r) => { out[i] = r; go(); }); w.on('error', (e) => { cause = e; }); w.on('exit', (code) => { if (cause !== undefined || code || !told) wrong.push(Error(`işçi düzgün kapanmadı (kod ${code}), son işi: ${JSON.stringify(jobs[i])}`, { cause })); ended(); }); go();
    });
    await Promise.all(Array.from({ length: Math.max(1, Math.min(6, jobs.length, availableParallelism() - 2)) }, worker)); if (wrong.length) throw wrong[0]; return out;
  };

  say(`Önce: ${BASE.href}\n\n1. Kim, ne zaman: aynı orta, iki yön, iki kanat`);
  const W = Object.keys(CONDS) as Which[], HOWS: How[] = ['open', 'crowd', 'lost'], jobs: (Job & { how: How; cond: Which; cell: number })[] = W.flatMap((cond) => (cond === 'orta' || cond === 'zor' ? HOWS : ['open' as How]).flatMap((how) => CELLS.flatMap((_, cell) => [true, false].map((old) => ({ old, how, cond, cell, luck: cond === 'orta' || cond === 'zor' ? LUCK : 5 })))));
  const deeds = (await pool(jobs)) as Deed[][], of = (old: boolean, how: How, conds: Which[], cell = -1) => jobs.flatMap((j, i) => (j.old === old && j.how === how && conds.includes(j.cond) && (cell < 0 || j.cell === cell) ? deeds[i] : []));
  for (const k of W) {
    const now = of(false, 'open', [k]), was = of(true, 'open', [k]), ran = mean(now.map((d) => +(d.ran > 0))), same = now.filter((d, i) => d.print === was[i].print).length;
    if (CONDS[k].on) check(`${CONDS[k].name}: biri geç geliyor`, ran > 0.6, `${pc(ran)}, ${now.length} sahne`); else check(`${CONDS[k].name}: kimse, sahne eskisiyle aynı`, ran === 0 && same === now.length, `${same}/${now.length} adım adım aynı`);
  }
  const MAIN: Which[] = ['orta', 'zor'], all = jobs.flatMap((j, i) => (j.old ? [] : deeds[i])), went = all.filter((d) => d.ran > 0), posts = [...new Set(went.flatMap((d) => d.posts))];
  check('kaleci ve stoper hiç gitmiyor', went.length > 0 && !posts.includes('gk') && !posts.includes('cb'), posts.join(' ')); check('o giderken en az iki kişi evde', went.every((d) => d.home >= 2), `en az ${Math.min(...went.map((d) => d.home))}`);
  // their keeper: every scene of this copy beside the same one of the other, in the jobs they stand one after the other
  const pairs = jobs.flatMap((j, i) => (j.old ? deeds[i].map((was, n) => ({ j, seed: seedOf(n, j.cell), was, now: deeds[i + 1][n] })) : [])), sent = pairs.filter(({ now }) => now.sent >= 0), up = (x: number) => (x < -90 ? 'hiç' : `${x.toFixed(1)} m`), both = (f: (d: Deed) => number) => `${up(Math.max(...pairs.map((q) => f(q.was))))} → ${up(Math.max(...pairs.map((q) => f(q.now))))}`;
  const moments = AFTER.map((sec) => sent.flatMap(({ was, now }) => { const i = now.sent + Math.round(sec / DT / LOOK), a = was.looks[i], b = now.looks[i]; return a && b ? [{ a, b }] : []; })), further = moments.map((M) => mean(M.filter(({ a, b }) => !a.risk && !b.risk).map(({ a, b }) => b.x - a.x))), left = (f: (q: (typeof pairs)[number]) => Deed) => mean(sent.map((q) => +(f(q).risk >= LINE)));
  check('kaleci kalesinde kalıyor: biri yoldayken ve tehlike yokken', all.every((d) => d.gk < LINE) && mean(went.map((d) => d.calm)) > 2, `en ileri ${both((d) => d.gk)}, sahne başına ${mean(went.map((d) => d.calm)).toFixed(1)} sn`);
  check('aynı anda eskisinden önde değil, tehlike yokken', further.every((x) => x < 1), `${AFTER.join(', ')} sn sonra ${further.map((x) => x.toFixed(2)).join(' / ')} m`);
  check('tehlikede eskisinden sık çıkmıyor', left((q) => q.now) <= left((q) => q.was) + 0.05, `${pc(left((q) => q.was))} → ${pc(left((q) => q.now))}`); check('tehlikede bile hücuma gitmiyor, kendi üçte birinde', all.every((d) => d.risk < THIRD), `en ileri ${both((d) => d.risk)}`);
  check('kimse eskisinden hızlı değil', went.every((d) => d.pace < 9.5), `en hızlı ${Math.max(...went.map((d) => d.pace)).toFixed(1)} m/sn`); check('sırayla da kalabalık koşu yok', mean(went.map((d) => d.ran)) < 1.5 && went.every((d) => d.ran < 4), `sahne başına ${mean(went.map((d) => d.ran)).toFixed(2)} kişi, aynı anda hep bir`);
  say('  kaleci, biri gönderildikten sonra aynı anda, önce → şimdi'); moments.forEach((M, i) => {
    const two = (f: (l: Look) => number, show: (x: number) => string) => `${show(mean(M.map(({ a }) => f(a))))} → ${show(mean(M.map(({ b }) => f(b))))}`; say(`    ${AFTER[i]} sn, ${String(M.length).padStart(3)} sahne: kalesine ${two((l) => F.HX + l.x, (x) => x.toFixed(1))} m, öne koşan ${two((l) => +l.out, pc)}, tehlikede ${two((l) => +l.risk, pc)}`);
  });
  const top = (d: Deed) => Math.max(d.gk, d.risk), far = pairs.reduce((a, b) => (top(b.now) > top(a.now) ? b : a)), when = (d: Deed) => `${up(top(d))} (${d.risk > d.gk ? 'tehlikede' : 'tehlike yokken'})`; say(`    en uzak çıkış: ${CONDS[far.j.cond].name}, ${far.j.how}, yön ve kanat ${CELLS[far.j.cell].join(' ')}, tohum ${far.seed}: ${when(far.was)} → ${when(far.now)}`);

  say(`\n2. Sahneler: ${LUCK}'şar kez, iki yön, iki kanat; aynı resim, aynı şans, önce → şimdi`);
  const TITLE: Record<How, string> = { open: 'orta kafayla çıkıyor, ceza yayı boş', crowd: 'orta kafayla çıkıyor, yayda üç rakip', lost: 'ortayı rakip indiriyor, kontra' }, out = (old: boolean, how: How, conds: Which[], cell = -1) => of(old, how, conds, cell).filter((d) => d.out), rate = (D: Deed[], f: (d: Deed) => boolean) => mean(D.map((d) => +f(d))), soon = (D: Deed[]) => mean(D.filter((d) => d.won).map((d) => d.at));
  const tell = (D: Deed[]) => { const n: Record<string, number> = {}, w = D.filter((d) => d.won); for (const d of w) n[d.deed] = (n[d.deed] ?? 0) + 1; return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pc(v / w.length)}`).join(', '); };
  for (const how of HOWS) { say(`  ${TITLE[how]}`); for (const k of MAIN) for (const old of [true, false]) { const D = out(old, how, [k]); say(`    ${k.toUpperCase().padEnd(5)}${old ? 'önce ' : 'şimdi'} ${how === 'lost' ? `bir saniye sonra topun gerisinde ${mean(D.map((d) => d.behind)).toFixed(2)} kişi` : `ikinci top onlarda ${pc(rate(D, (d) => d.won))}, ${soon(D).toFixed(2)} sn'de; şut ${pc(rate(D, (d) => d.shot))}, gol ${pc(rate(D, (d) => d.goal))} | alınca: ${tell(D)}`}`); } }
  check('sahnelerin çoğunda orta gerçekten kale önüne iniyor', rate(of(false, 'open', MAIN), (d) => d.out) > 0.6 && rate(of(true, 'open', MAIN), (d) => d.out) > 0.6, `${pc(rate(of(true, 'open', MAIN), (d) => d.out))} → ${pc(rate(of(false, 'open', MAIN), (d) => d.out))}`);
  const won = (d: Deed) => d.won, A = out(true, 'open', MAIN), B = out(false, 'open', MAIN); check('ikinci topa eskisinden sık yetişiyor', rate(B, won) > rate(A, won) + 0.03, `${pc(rate(A, won))} → ${pc(rate(B, won))}`); check('ve daha geç değil', soon(B) < soon(A) + 0.1, `${soon(A).toFixed(2)} → ${soon(B).toFixed(2)} sn`);
  const cells = CELLS.map((_, c) => [rate(out(true, 'open', MAIN, c), won), rate(out(false, 'open', MAIN, c), won)]); check('iki yönde, iki kanatta da kötüleşmiyor', cells.every(([a, b]) => b > a - 0.1), cells.map(([a, b]) => `${pc(a)} → ${pc(b)}`).join(' / ')); check('ama her top onların değil', rate(B, won) < 0.97, pc(rate(B, won)));
  const shot = (d: Deed) => d.shot, C0 = out(true, 'crowd', MAIN), C1 = out(false, 'crowd', MAIN); check('önü kapalıyken zorla şut yok', rate(C1, shot) < Math.max(rate(C0, shot), rate(B, shot)) + 0.1, `${pc(rate(C0, shot))} → ${pc(rate(C1, shot))}, açıkken ${pc(rate(B, shot))}`); check('gol hazır gelmiyor', rate(B, (d) => d.goal) < rate(A, (d) => d.goal) + 0.15, `${pc(rate(A, (d) => d.goal))} → ${pc(rate(B, (d) => d.goal))}`);
  const L0 = out(true, 'lost', MAIN), L1 = out(false, 'lost', MAIN), behind = (D: Deed[]) => mean(D.map((d) => d.behind)), ran = L1.filter((d) => d.ran > 0 && d.back); check('top kapılınca bedeli var: geride eskisinden çok kişi yok', behind(L1) <= behind(L0) + 0.1, `${behind(L0).toFixed(2)} → ${behind(L1).toFixed(2)} kişi`);
  check('kontrada iş hemen bitiyor, o da geri koşuyor', L1.every((d) => !d.stays) && mean(ran.map((d) => d.back)) > 2, `2.5 sn'de ${mean(ran.map((d) => d.back)).toFixed(1)} m geri`);

  // ------------------------------------------------------------------ matches
  const SEED = 8600, games: (Job & { mode: Mode; seed: number })[] = [...WINDOWS.flatMap((mode) => Array.from({ length: N }, (_, i) => i).flatMap((i) => [true, false].map((old) => ({ old, mode, seed: SEED + i * 7 })))), ...ALIKE.flatMap((mode) => [0, 1, 2].flatMap((i) => [true, false].map((old) => ({ old, mode, seed: SEED + 3 + i * 7 }))))];
  const again = games.findIndex((j) => !j.old && j.mode.name === 'ZOR'), rows = (await pool([...games, games[again]])) as Row[], twin = rows.pop()!;
  const total = (names: string[], old: boolean) => {
    const R = games.flatMap((j, i) => (j.old === old && names.includes(j.mode.name) ? [rows[i]] : [])), seen: Sums = {}; for (const r of R) for (const k in r.seen) { const o = (seen[k] ??= [0, 0]); o[0] += r.seen[k][0]; o[1] += r.seen[k][1]; }
    return { seen, val: (k: string) => (!seen[k] ? 0 : seen[k][0] / (k.endsWith('/maç') ? R.length : seen[k][1] || 1)), goals: mean(R.map((r) => r.goals[1])), against: mean(R.map((r) => r.goals[0])), us: (1000 * R.reduce((n, r) => n + r.ms, 0)) / R.reduce((n, r) => n + r.steps, 0) };
  };
  say(`\n3. Son dokuz dakika, bilgisayar bir geride: ${N}'er kez, aynı tohumlar`); const cols = WINDOWS.flatMap(({ name }) => [true, false].map((old) => ({ head: `${name} ${old ? 'önce' : 'şimdi'}`, T: total([name], old) }))), line = (k: string, v: string[]) => say('  ' + k.padEnd(40) + v.map((x) => x.padStart(14)).join(''));
  line('', cols.map((c) => c.head)); for (const k of [...new Set(cols.flatMap(({ T }) => Object.keys(T.seen)))].sort((a, b) => a.localeCompare(b, 'tr'))) line(k, cols.map(({ T }) => T.val(k).toFixed(2))); line('attığı gol', cols.map(({ T }) => T.goals.toFixed(2))); line('yediği gol', cols.map(({ T }) => T.against.toFixed(2))); line('bir adım, µs', cols.map(({ T }) => T.us.toFixed(0)));
  const X = total(['ORTA', 'ZOR'], true), Y = total(['ORTA', 'ZOR'], false), SECOND = 'kafayla çıkan top onlarda', KEEPS = 'kaleci kalesinde', ALONE = 'tek kişi, kaleci değil, stoper değil';
  say(`  ${SECOND}: ${pc(X.val(SECOND))} → ${pc(Y.val(SECOND))} (${X.seen[SECOND]?.[1] ?? 0} ve ${Y.seen[SECOND]?.[1] ?? 0} top; az ise yalnız bilgi)`);
  check('gerçek maçta da biri geliyor, sürekli değil', Y.val('geç gelen/maç') > 0.2 && Y.val('geç gelen/maç') < 12, `${Y.val('geç gelen/maç').toFixed(2)} kez`); check('o giderken evde yeterince adam', Y.val('o giderken evde kalan') >= 2, Y.val('o giderken evde kalan').toFixed(2)); check('kaleci kalesinde, giden o ya da stoper değil', Y.val(KEEPS) === 1 && Y.val(ALONE) === 1, `${pc(Y.val(KEEPS))}, ${pc(Y.val(ALONE))}`);
  check('gol zorlanmıyor', Math.abs(Y.goals - X.goals) < 0.25, `${X.goals.toFixed(2)} → ${Y.goals.toFixed(2)}`); check('kontra bedeli ölçülü', Y.against < X.against + 0.3, `${X.against.toFixed(2)} → ${Y.against.toFixed(2)}`); check('aynı tohum aynı maç', twin.print === rows[again].print && String(twin.goals) === String(rows[again].goals) && twin.steps === rows[again].steps, 'iki kez');

  say('\n4. Değişmemesi gerekenler, adım adım. Sınırlı olanlar son bölümde bir geriye düşülen adıma kadar');
  for (const { name, strict } of ALIKE) {
    const R = games.flatMap((j, i) => (j.mode.name === name ? [{ j, r: rows[i] }] : [])), pairs = R.filter(({ j }) => j.old).map(({ j, r }) => ({ r, q: R.find((x) => !x.j.old && x.j.seed === j.seed)!.r })), same = pairs.filter(({ r, q }) => r.print === q.print && r.froze === q.froze && (r.froze >= 0 || (r.steps === q.steps && String(r.goals) === String(q.goals)))), some = pairs.filter(({ r }) => r.froze >= 0).length;
    check(`${name}: eski sürümle aynı`, same.length === pairs.length, `${same.length}/${pairs.length} maç${strict ? '' : `, ${some} tanesi o adıma kadar`}`);
  }
  const wrong = rows.reduce((n, r) => n + r.wrong, 0); check('sırası olmadan kimse gitmiyor', wrong === 0, `${wrong} adım`);
  say(`\n${broken.length ? `${broken.length} SORUN: ${broken.join(', ')}` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken.length) process.exitCode = 1;
  const QA = new URL('../art/cache/qa/', import.meta.url); mkdirSync(QA, { recursive: true }); writeFileSync(new URL('arcrun.log', QA), text.join('\n') + '\n');
}
