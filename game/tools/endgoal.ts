// node tools/endgoal.ts [matches] - SON GOL: the added time is over and the last attack ends in the net. The goal is told to its end, and then comes the final whistle: no kick-off, no button, no whistle for one
// 1. whole matches from their seeds, nobody touches the clock: every goal in them, and every one that falls with the time up
// 2. strikes out of real play that go in, with the time up in every period and at every score that ends another way: alone at a computer and over the net, with the rule as it was beside it
// 3. the same strikes with time left. Less than half a second: it ends as if the time were up. Half a second or more: there is a kick-off as ever, and it waits for whoever takes it
// 4. what F8 keeps of it and what the commentator says
// What is right is written here on purpose and not asked of the game. The exit code is 1 when something is wrong.
import { eventCalls } from '../src/audio/commentator.ts';
import { Ledger } from '../src/game/ledger.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Btn, type Input, type Phase, type Pl } from '../src/game/types.ts';
import { Recorder, type Extra } from '../src/marks/recorder.ts';
import { copy, Flow, FLOW } from '../src/net/flow.ts';
import { digest, STEP } from '../src/net/frames.ts';
import type { Kit, Team } from '../src/player/kit.ts';

type Side = 0 | 1; type Given = Input | Input[]; type Play = (s: Sim) => Given;
const MATCHES = +(process.argv[2] ?? 160), T0 = Date.now(), hyp = Math.hypot;
let bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? '✓' : '✗ HATA'} ${name.padEnd(74)} ${note}`); };
const head = (text: string) => console.log(`\n${text}  [${((Date.now() - T0) / 1000).toFixed(0)} s]`);
const sec = (steps: number) => (steps * STEP).toFixed(2), mid = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0, most = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0);

// ------------------------------------------------------------------ who plays
const KINDS = [
  { name: 'bilgisayar maçı', human: false, seats: [0] }, { name: 'tek kişi', human: true, seats: [0] },
  { name: 'karşılıklı', human: true, seats: [0, 1] }, { name: 'aynı takım', human: true, seats: [0, 0] },
] as const;
const IDLE = newInput(), nobody: Play = (s) => (s.people.all.length > 1 ? [IDLE, IDLE] : IDLE);
const hold = (q: Btn, on: boolean) => { q.pressed = on && !q.down; q.released = !on && q.down; q.t = on && q.down ? q.t + STEP : 0; q.down = on; };
/** somebody who runs after the ball, takes it to the goal and shoots there. He takes what he has to take */
function hand(): (s: Sim, p: Pl) => Input {
  const I = newInput(); return (s, p) => {
    const b = s.ball, gx = s.goalX(p.team), own = b.owner === p, set = s.phase !== 'play' && s.set?.taker === p, near = hyp(gx - p.x, p.z) < (set ? 28 : 21), beat = s.tick % 45 < 3;
    hold(I.shoot, I.shoot.down ? I.shoot.t < 0.36 : (own || set) && near && beat); hold(I.pass, set && !near && s.tick % 45 < 12);
    const x = own || set ? gx - p.x : b.x - p.x, z = own || set ? -p.z / 2 : b.z - p.z, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = s.tick % 200 < 140; return I;
  };
}
const people = (): Play => { const H = [hand(), hand()]; return (s) => { const all = s.people.all.map((c, i) => H[i](s, c.man)); return all.length > 1 ? all : all[0]; }; };

// ------------------------------------------------------------------ what is right
/** the added time of this period is over */
const up = (s: any): boolean => s.addT >= 0 && s.time >= s.len + s.addT;
/** seconds of it that are left, Infinity before it is announced */
const rest = (s: any): number => (s.addT < 0 ? Infinity : s.len + s.addT - s.time);
/** over, or less than half a second left: no kick-off after a goal. Half a second but for a rounding error is half a second */
const brief = (s: Sim) => rest(s) < 0.5 - 1e-6;
/** the rule as it was: a kick-off after every goal, whatever the clock says */
const before = (s: any): Sim => { s.afterGoal = (t: Side) => { s.rules.lost += 40; s.placeKickoff(t); s.setPhase('kickoff'); }; return s; };
interface Ending { phase: Phase; next: string; whistle: number }
/** how the period has to end at this score [7, 10] */
function right({ period, score: [a, b], cfg }: Sim): Ending {
  if (period === 1 || period === 3) return { phase: 'half', next: period === 1 ? 'second' : 'extra2', whistle: 2 };
  return a !== b || (period === 2 && cfg.draw) ? { phase: 'full', next: '', whistle: 3 } : { phase: 'half', next: period === 2 && cfg.extra ? 'extra' : 'shootout', whistle: 3 };
}
const book = (s: Sim) => JSON.stringify([s.score, s.stats]);

/** from a goal to the end of the period */
interface Told { want: Ending; /** the time was up already */ up: boolean; phase: Phase; next: string; /** the goal has been cut short */ cut: boolean; /** what it was between afterGoal() and the next step */ between: Phase; /** steps from there to the whistle */ steps: number; phases: string[]; whistles: number[]; kicks: number; /** score and statistics are those of the goal */ kept: boolean; /** whistles and phases in the three seconds after it */ more: number; /** two machines were never apart */ same: boolean }
const start = (s: Sim): Told => ({ want: right(s), up: up(s), phase: 'goal', next: '', cut: false, between: 'goal', steps: 0, phases: [], whistles: [], kicks: 0, kept: false, more: 0, same: true });
const listen = (s: Sim, r: Told) => { for (const e of s.events) { if (e.e === 'phase') r.phases.push(e.p); if (e.e === 'whistle') r.whistles.push(e.n); if (e.e === 'kick') r.kicks++; } };
const over = (s: Sim) => s.phase === 'half' || s.phase === 'full';
function done(s: Sim, r: Told, was: string) { r.phase = s.phase; r.next = s.phase === 'half' ? s.next : ''; r.kept = book(s) === was; for (let i = 0; i < 180; i++) { s.events.length = 0; s.step(STEP, nobody(s)); r.more += s.events.filter((e) => e.e === 'whistle' || e.e === 'phase').length; } return r; }
/** Alone at a computer (app.ts): it is told for `tell` seconds, then somebody calls afterGoal() between two steps, and throws away what is in `events` */
function solo(s: Sim, tell: number, play: Play = nobody, see: (s: Sim, given: Given) => void = () => {}): Told {
  const r = start(s), was = book(s), step = () => { s.events.length = 0; const given = play(s); s.step(STEP, given); listen(s, r); see(s, given); };
  for (let i = 0; i < tell / STEP; i++) { step(); r.cut ||= s.phase !== 'goal'; }
  s.afterGoal((1 - s.lastGoal) as Side); s.events.length = 0; r.between = s.phase; while (!over(s) && r.steps < 1800) { r.steps++; step(); } return done(s, r, was);
}
/** Over the net: flow.ts says when, on both machines. One of them shows the goal with a copy that goes on in its own way */
function net(s: Sim): Told {
  const r = start(s), was = book(s), both = [s, copy(s)], flows = both.map(() => new Flow()), scene = copy(s); let n = 0;
  while (!over(s) && n < 1800) { n++; both.forEach((m, i) => { m.events.length = 0; flows[i].before(m); m.step(STEP, nobody(m)); flows[i].after(m); }); scene.rng.next(); scene.step(STEP, nobody(scene)); listen(s, r); r.same &&= digest(both[0]) === digest(both[1]); }
  r.steps = n; return done(s, r, was);
}
const clean = (r: Told) => r.phase === r.want.phase && r.next === r.want.next && r.whistles.join() === String(r.want.whistle) && r.phases.join() === r.want.phase && !r.kicks && !r.cut && r.kept && !r.more && r.same;
const swift = (r: Told) => r.between === 'goal' && r.steps === 1, timed = (r: Told) => Math.abs(r.steps - FLOW.GOAL / STEP) <= 2;
const tell = (r: Told) => `${r.phases.join('>')} [düdük ${r.whistles.join()}] ${r.kicks} vuruş, ${r.steps} adım${r.kept ? '' : ', istatistik değişti'}${r.more ? ', sonra yine düdük' : ''}`;

// ------------------------------------------------------------------ 1. whole matches
interface Run { S: Sim; goals: number; /** the goals with the time up or less than half a second left */ late: Told[]; at: string[]; /** a kick-off after every goal there was time left for */ kickoffs: boolean; prints: string[]; /** as many of them come before the first late goal */ upto: number; xg: string; books: boolean; whistles: number; ends: number }
function whole(seed: number, old: boolean): Run {
  const { human, seats } = KINDS[seed % 4], s = new Sim({ half: 24, difficulty: [0.45, 0.76, 0.95][seed % 3], seed, human, seats, ...[{ draw: true }, { extra: true }, {}][seed % 3] }, [0.8, 0.82]), play = human ? people() : nobody, ledger = new Ledger();
  const r: Run = { S: s, goals: 0, late: [], at: [], kickoffs: true, prints: [], upto: -1, xg: '', books: false, whistles: 0, ends: 0 }; if (old) before(s); s.setPhase('kickoff');
  for (let i = 0; i < 60 * 400 && s.phase !== 'full'; i++) {
    s.step(STEP, play(s)); ledger.step(s); if (i % 10 === 0) r.prints.push(digest(s)); for (const e of s.events) if (e.e === 'whistle' && e.n > 1) r.whistles++; if (over(s)) r.ends++; s.events.length = 0;
    if (s.phase === 'goal' && s.phaseT > 0.6) {
      r.goals++; if (brief(s)) { if (r.upto < 0) r.upto = r.prints.length; r.at.push(`tohum ${seed}, ${s.period}. devre, ${s.score.join('-')}${up(s) ? '' : `, ${rest(s).toFixed(2)} s kala`}`); const t = solo(s, 0.5, play, (m) => ledger.step(m)); r.late.push(t); r.whistles += t.whistles.filter((n) => n > 1).length; r.ends++; }
      else { s.afterGoal((1 - s.lastGoal) as Side); r.kickoffs &&= (s.phase as Phase) === 'kickoff' && s.events.some((e) => e.e === 'phase' && e.p === 'kickoff'); }
    }
    if (s.phase === 'half') s.nextHalf();
  }
  r.xg = [0, 1].map((t) => ledger.xg(t).toFixed(9)).join(); r.books = ledger.goals.length === s.score[0] + s.score[1]; return r;
}
console.log(`1. Tohumdan bütün maçlar (${MATCHES})`);
{
  // with the old rule beside it: all of those with such a goal, and every fourth of the others
  const N = Array.from({ length: MATCHES }, (_, n) => whole(8100 + n, false)), R = N.flatMap((now, n) => (now.late.length || n % 4 === 0 ? [{ now, old: whole(8100 + n, true) }] : [])), ends = N.flatMap((r) => r.late), late = ends.filter((r) => r.up), was = R.flatMap((x) => x.old.late).filter((r) => r.up), n = N.reduce((a, r) => a + r.goals, 0);
  console.log(`  ${n} gol, ${late.length} tanesi süre bittikten sonra, ${ends.length - late.length} tanesi yarım saniyeden az kala. Süre bittikten sonra golün anlatımından bitiş düdüğüne: eskiden orta ${sec(mid(was.map((r) => r.steps)))} s, en çok ${sec(most(was.map((r) => r.steps)))} s; şimdi en çok ${sec(most(late.map((r) => r.steps)))} s`);
  for (const { now, old } of R.filter((x) => x.now.late.length).slice(0, 4)) console.log(`  ${now.at[0]}: ${tell(old.late[0])} → ${tell(now.late[0])}`);
  ok('kendiliğinden gelen örnek var, eski kural onlarda santra yaptırıyordu', late.length > 4 && was.length > 4 && was.every((r) => r.kicks > 0 && r.between === 'kickoff' && r.phases[0] === 'play'), `${was.length} gol`);
  const wrong = ends.filter((r) => !clean(r) || !swift(r)); ok('her biri doğrudan, tek ve doğru düdükle bitiyor', !wrong.length, wrong.slice(0, 3).map(tell).join(' | '));
  ok('süre varken gelen her golden sonra santra', N.every((r) => r.kickoffs), `${n - ends.length} gol`); ok('her maç bitiyor, her devreye tek bitiş düdüğü', N.every((r) => r.S.phase === 'full' && r.whistles === r.ends - (r.S.so ? 1 : 0) /* the shoot-out ends without one */));
  ok('süresi biten gole kadar adım adım eski maç', R.every(({ now, old }) => { const k = now.upto < 0 ? Infinity : now.upto; return now.upto === old.upto && now.prints.slice(0, k).join() === old.prints.slice(0, k).join(); }), `${R.filter((x) => x.now.upto < 0).length} maç sonuna kadar`);
  const same = R.filter(({ now }) => now.upto < 0 || (now.late.length === 1 && now.late[0].up /* or the old rule still has something to play */ && now.S.phase === 'full' && now.late[0].want.phase === 'full')); ok('oralarda skor ve xG de aynı, defterdeki gol skorla bir', same.every(({ now, old }) => now.xg === old.xg && now.S.score.join() === old.S.score.join()) && N.every((r) => r.books), `${same.length} maç`);
}

// ------------------------------------------------------------------ 2. strikes that go in
/** the picture right behind a strike that ends in the net */
interface Strike { s: Sim; team: Side; kind: (typeof KINDS)[number] }
function strikes(kind: Strike['kind'], seed: number, many: number): Strike[] {
  const s = new Sim({ half: 900, difficulty: 0.76, seed, human: kind.human, seats: kind.seats }, [0.8, 0.8]), play = kind.human ? people() : nobody, L: Strike[] = []; let last: Sim | null = null; s.setPhase('kickoff');
  for (let i = 0; i < 48000 && L.length < many; i++) {
    s.step(STEP, play(s)); for (const e of s.events.splice(0)) { if (e.e === 'kick' && s.ball.shot?.by === e.p) last = copy(s); if (e.e === 'goal') { if (last && !e.own) L.push({ s: last, team: e.team, kind }); last = null; } }
    if (s.phase === 'goal' && s.phaseT > 0.6) { s.afterGoal((1 - s.lastGoal) as Side); s.score = [1, 1]; }
  } return L;
}
interface End { name: string; period: number; /** score of the side that is about to score, and of the other one */ from: [number, number]; cfg?: object; want: Ending }
const full: Ending = { phase: 'full', next: '', whistle: 3 }, half = (next: string, whistle: number): Ending => ({ phase: 'half', next, whistle }), ENDS: End[] = [
  { name: 'ilk yarı', period: 1, from: [0, 0], want: half('second', 2) }, { name: 'maç, son golle kazanılan', period: 2, from: [1, 1], want: full }, { name: 'maç, son golle berabere', period: 2, from: [1, 2], cfg: { draw: true }, want: full },
  { name: 'maç, fark kapanmıyor', period: 2, from: [0, 3], want: full }, { name: 'kupa, uzatmaya', period: 2, from: [0, 1], cfg: { extra: true }, want: half('extra', 3) }, { name: 'doğrudan penaltılara', period: 2, from: [0, 1], want: half('shootout', 3) },
  { name: 'uzatmanın ilk yarısı', period: 3, from: [1, 1], cfg: { extra: true }, want: half('extra2', 2) }, { name: 'uzatmada kazanılan', period: 4, from: [1, 1], cfg: { extra: true }, want: full }, { name: 'uzatmadan penaltılara', period: 4, from: [0, 1], cfg: { extra: true }, want: half('shootout', 3) },
];
/** the clock stands `left` seconds before the end of the added time, or behind it */
function put({ s, team }: Strike, end: End, left = 0): any {
  const c = copy(s) as any; Object.assign(c.cfg, { half: 24, extra: false, draw: false }, end.cfg); c.period = end.period; c.lastMinute = end.period % 2 === 0; c.score = team ? [end.from[1], end.from[0]] : [...end.from]; Object.assign(c, { addT: 2.5, over: 0, time: c.len + 2.5 - left }); return c;
}
/** it ends cleanly, and in the way this one has to */
const fits = (r: Told, e: End) => clean(r) && JSON.stringify(r.want) === JSON.stringify(e.want);
/** steps until it is in, -1 = this time it does not go in */
const scored = (s: Sim) => { for (let i = 1; i < 240; i++) { s.events.length = 0; s.step(STEP, nobody(s)); if (s.phase === 'goal') return i; if (s.phase !== 'play') break; } return -1; };
head('2. Süre bitmişken ağlara giden gerçek vuruşlar, düğmelere kimse dokunmuyor');
const SHOTS = KINDS.flatMap((k, i) => [strikes(k, 610 + i, 4), strikes(k, 660 + i, 4)].flat()), CASES = ENDS.flatMap((end) => SHOTS.flatMap((shot) => { const s = put(shot, end); return scored(s) > 0 && up(s) ? [{ end, shot, s: s as Sim }] : []; }));
{
  const miss: string[] = [], waits: Record<string, number[]> = {}; let quick = 0, late = 0;
  for (const end of ENDS) {
    const C = CASES.filter((c) => c.end === end), now = C.map((c) => solo(copy(c.s), 2.5)), soon = C.map((c) => solo(copy(c.s), 0.05)), line = C.map((c) => net(copy(c.s))), old = C.map((c) => solo(before(copy(c.s)), 2.5)); C.forEach((c, i) => (waits[c.shot.kind.name] ??= []).push(old[i].steps)); quick += soon.filter((r) => fits(r, end) && swift(r)).length; late += C.length;
    ok(`${end.name}: tek ekranda`, C.length > 8 && now.every((r) => fits(r, end) && swift(r)), `${C.length} gol, düdüğe en çok ${sec(most(now.map((r) => r.steps)))} s (eskiden orta ${sec(mid(old.map((r) => r.steps)))}, en çok ${sec(most(old.map((r) => r.steps)))} s)`);
    ok(`  ağda, iki makinede aynı`, line.every((r) => fits(r, end) && timed(r)), `gol çizgisinden düdüğe ${sec(mid(line.map((r) => r.steps)))} s`); for (const r of [...now, ...soon, ...line]) if (!fits(r, end)) miss.push(`${end.name}: ${tell(r)}`);
  }
  ok('hemen geçilen golden sonra da', quick === late, `${quick}/${late}`); ok('dört oyun türünde de örnek var', KINDS.every((k) => (waits[k.name]?.length ?? 0) > 8), KINDS.map((k) => `${k.name} ${waits[k.name]?.length ?? 0}`).join(', '));
  console.log(`  Eskiden ölü santrada bekleme, en çok: ${KINDS.map((k) => `${k.name} ${sec(most(waits[k.name] ?? []))} s`).join(', ')}`); for (const m of miss.slice(0, 5)) console.log(`      ${m}`);
  // and on from there: the next period begins afresh, a shoot-out as well, and the match gets to its end
  let fresh = 0, ended = 0, n = 0, pens = 0; for (const end of ENDS.filter((e) => e.want.phase === 'half')) for (const k of KINDS) for (const c of CASES.filter((x) => x.end === end && x.shot.kind === k).slice(0, 2)) {
    const s = copy(c.s) as any, play = k.human ? people() : nobody; solo(s, 1); n++; s.events.length = 0; s.nextHalf(); if (!s.inGoal && s.addT < 0 && s.time === 0 && s.lastAttack < 0 && !s.never && s.ball.vx === 0 && s.set?.taker && (s.phase === (end.want.next === 'shootout' ? 'setpiece' : 'kickoff'))) fresh++; if (s.so) pens++;
    let last = 0; for (let i = 0; i < 60 * 400 && s.phase !== 'full'; i++) { s.events.length = 0; s.step(STEP, play(s)); for (const e of s.events) if (e.e === 'phase' && e.p === 'full') last++; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(1 - s.lastGoal); if (s.phase === 'half') s.nextHalf(); } if (last === 1 && (s.so ? s.so.won === s.winner && s.winner >= 0 : s.winner >= 0 || s.cfg.draw)) ended++;
  }
  ok('sonraki devre ve seri tertemiz başlıyor', n > 20 && fresh === n, `${n} devam, ${pens} seri`); ok('oradan oynanan maç sonucuna varıyor', ended === n, `${ended}/${n}`);
}

// ------------------------------------------------------------------ 3. time is left
head('3. Süre varken gol: yarım saniyeden az kala santra yok, yarım saniye ve üstünde yerinde');
/** the strikes that are in the net with `left` seconds to go */
const goalsAt = (end: End, left: number) => SHOTS.flatMap((shot) => { const n = scored(put(shot, end)), s = n > 0 ? put(shot, end, n * STEP + left) : null; return s && scored(s) === n && !up(s) && Math.abs(rest(s) - left) < 1e-6 ? [{ s: s as Sim, shot }] : []; });
for (const [name, left] of [['bir adım', STEP], ['0,13 saniye', 0.13], ['29 adım', 29 * STEP]] as const) {
  const miss: string[] = []; let goals = 0, lines = 0, least = Infinity;
  for (const end of ENDS) {
    const C = goalsAt(end, left), alone = C.map(({ s }) => solo(copy(s), 0.5)), line = C.filter((_, i) => i % 4 === 0).map(({ s }) => net(copy(s))); goals += C.length; lines += line.length; least = Math.min(least, C.length);
    for (const r of alone) if (!fits(r, end) || !swift(r)) miss.push(`${end.name}: ${tell(r)}`); for (const r of line) if (!fits(r, end) || !timed(r)) miss.push(`${end.name}, ağda: ${tell(r)}`);
  }
  ok(`${name} kala: santra yok, dokuz sonda da tek ve doğru düdük`, least > 8 && !miss.length, `${goals} gol, ${lines} tanesi ağda da`); for (const m of miss.slice(0, 5)) console.log(`      ${m}`);
}
{
  let n = 0, there = 0, early = 0; for (const end of ENDS) for (const { s, shot } of goalsAt(end, 30 * STEP)) {
    const a = copy(s), b = copy(s) as any, foe = (1 - shot.team) as Side; Object.assign(b, { addT: -1, time: b.len - STEP }); n++; a.afterGoal(foe); b.afterGoal(foe); if (a.phase === 'kickoff') there++; if (b.phase === 'kickoff') early++;
  }
  ok('30 adım kala dokuz sonda da santra', n > 8 * ENDS.length && there === n, `${there}/${n}`); ok('eklenen süre daha açıklanmadan, devrenin son adımında da santra', early === n, `${early}/${n}`);
}
for (const [name, left] of [['30 adım', 30 * STEP], ['31 adım', 31 * STEP], ['bir saniye', 1]] as const) {
  const end = ENDS[1], C = goalsAt(end, left); let kick = 0, same = 0, waits = 0, asked = 0, once = 0;
  for (const { s, shot } of C) {
    const a = copy(s), b = before(copy(s)), foe = (1 - shot.team) as Side; for (const m of [a, b]) { m.events.length = 0; m.afterGoal(foe); } if (a.phase === 'kickoff' && a.set?.kind === 'kickoff' && a.set.team === foe && a.events.some((e) => e.e === 'phase' && e.p === 'kickoff')) kick++;
    let good = true; for (let i = 0; i < 300; i++) { a.step(STEP, nobody(a)); b.step(STEP, nobody(b)); good &&= digest(a) === digest(b); } if (good) same++; if (a.manned(foe)) { asked++; if (a.phase === 'kickoff' && !a.set!.taker.kick) waits++; }
    const m = copy(s), play = shot.kind.human ? people() : nobody, r = start(m); m.events.length = 0; m.afterGoal(foe); for (let i = 0; i < 3600 && !over(m); i++) { m.step(STEP, play(m)); listen(m, r); m.events.length = 0; if (m.phase === 'goal' && m.phaseT > 0.6) m.afterGoal((1 - m.lastGoal) as Side); } if (r.phases[0] === 'kickoff' && r.kicks > 0 && over(m) && r.whistles.filter((n) => n > 1).length === 1) once++;
  }
  ok(`${name} kala: santra, eskisiyle adım adım aynı`, C.length > 12 && kick === C.length && same === C.length, `${C.length} gol`); ok('  düğmesine basana kadar bekliyor, sonra oynanıp tek düdükle bitiyor', asked > 3 && waits === asked && once === C.length, `${asked} kez bir kişinin santrası`);
}

// ------------------------------------------------------------------ 4. what is kept and what is said
head('4. F8 kaydı ve anlatım');
{
  const kit = (shirt: string): Kit => ({ shirt, shirt2: '#fff', accent: '#fff', shorts: '#fff', socks: '#fff', sockBand: '#fff', number: '#fff', pattern: 'claw' }), team = (name: string, shirt: string): Team => ({ name, short: name.slice(0, 3), city: '', cheer: '', kit: kit(shirt), alt: kit('#eee'), gk: kit('#1c7'), players: Array.from({ length: 11 }, (_, i) => `${name[0]}${i + 1}`), skin: [], motto: '', boots: [] });
  const EXTRA: Extra = { teams: [team('GÜNEY', '#c5081c'), team('DOĞU', '#0f7a4c')], nums: [1, 2, 4, 5, 3, 7, 8, 6, 11, 9, 10], mode: 'quick', together: 'single', sky: 1, time: 'evening', scene: 'live' }; let film = 0, n = 0; const said: string[] = [];
  for (const end of ENDS) for (const k of KINDS) {
    const c = CASES.find((x) => x.end === end && x.shot.kind === k); if (!c) continue; n++; const s = put(c.shot, end) as Sim, rec = new Recorder(), news: string[] = [], hear = (m: Sim, given: Given) => { rec.step(m, given); for (const e of m.events) for (const x of eventCalls(e, m)) news.push(x.as); };
    while (s.phase !== 'goal') { s.events.length = 0; const given = nobody(s); s.step(STEP, given); hear(s, given); } solo(s, 2.5, nobody, hear); const F = rec.take(s, 0, EXTRA)!, rows = Array.from({ length: F.head.rows }, (_, r) => F.word(r, 'phase')), at = rows.indexOf('goal'), tail = F.head.events.filter(([r]) => r > at);
    if (new Set(rows.slice(at)).size === 2 && rows.at(-1) === end.want.phase && tail.filter(([, e]) => e === 'whistle').map(([, , q]) => q.n).join() === String(end.want.whistle) && !tail.some(([, e]) => e === 'kick') && F.score(F.head.rows - 1) === s.score.join('-')) film++;
    const last = end.want.phase === 'full' ? 'end' : end.want.whistle === 2 ? 'half' : ''; /* the way to extra time and to the penalties app.ts tells itself */ if (news.filter((a) => a === 'goal').length !== 1 || news.includes('kickoff') || news.filter((a) => a === 'end' || a === 'half').join() !== last) said.push(`${end.name}: ${news.join(' ')}`);
  }
  ok('kayıtta golden sonra yalnız bitiş, tek düdük, doğru skor', n > 20 && film === n, `${film}/${n} kayıt`); ok('anlatım: gol, sonra bitiş, santra sözü yok', !said.length, said.slice(0, 3).join(' | ') || `${n} son`);
}
console.log(`${bad ? `\n${bad} HATA` : '\nhepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
