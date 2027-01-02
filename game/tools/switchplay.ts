// node tools/switchplay.ts [matches per job] - the computer is shut in on one wing: does it find the way round to the other side, and only when there is one?
// 1. laboratory: eleven against eleven, one picture at a time, for both sides, at both ends and on both wings, with other luck each time. Only where the others stand is different
// 2. whole matches of the computer against itself and of the person of tools/runs.ts: every time somebody is shut in out there, what does he do with it and what becomes of it
// Everything is played twice with the same luck, with src/game/switchplay.ts and without it: without it is how the game was before. Nothing in the game knows about this test, it is looked at from outside.
// Every limit is checked; the exit code is 1 when one of them is broken.
import { registerHooks } from 'node:module';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { F } from '../src/game/field.ts';
import type { Sim as Match } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, LUCK = 24, hyp = Math.hypot;
type Sums = Record<string, [number, number]>;
/** up the pitch from the middle, across it (+ = the wing with the ball), pace up the pitch and across */
type Spot = [number, number, number?, number?];
/** Ten men each, from the wing with the ball to the other one: four at the back, four in midfield, two up front. `man` = who has the ball, `swap` = where some of the others are from the moment the first pass is struck,
 *  `fresh` = the ball has only just been won, `level` = against a person, on this level */
interface Picture { own: Spot[]; foes: Spot[]; man: number; swap?: Record<number, Spot>; fresh?: boolean; level?: number }
/** The first ball: how it is played, to whom, how far back. The one after it: `z` = where that one leads to, + = still on the crowded wing, `kept` = one of his own gets it, `pong` = it goes straight back to the first man.
 *  `over` = seconds until somebody has it on the other wing, `lost` = until the others have it, `trail` = after every step one number for all that has happened, `shut` = the steps after which somebody is shut in on a wing, counted from the first ball on */
interface Deed { /** src/game/switchplay.ts has chosen that first ball */ own: boolean; kind: string; to: number; back: number; next: string; z: number; kept: boolean; pong: boolean; over: number; lost: number; up: number; trail: number[]; shut: number[] }
interface Job { kind: 'fan' | 'shape'; level: number; rival: number; seed: number; games: number; forms: [string, string] }
interface Out { score: [number, number]; pts: [number, number]; shots: [number, number]; pass: number[]; ms: number; steps: number; games: number }
interface Seen { sums: Sums; print: number }
const merge = (a: Sums, b: Sums) => { for (const k in b) { const o = (a[k] ??= [0, 0]); o[0] += b[k][0]; o[1] += b[k][1]; } };

if (!isMainThread) {
  const { old, lab } = workerData as { old: boolean; lab: boolean }, BEFORE = 'data:text/javascript,export const outlet = () => null, onward = () => null, away = () => null, returns = () => 0, runsOn = () => false, opens = () => ({ side: 0, runs: false });';
  // in the laboratory the real one leaves a note when it has chosen the ball back: relief() in choices.ts plays one as well, with and without it, and that one says nothing about how often this is done
  const NOTED = 'data:text/javascript,' + encodeURIComponent(`import * as R from '${new URL('../src/game/switchplay.ts?real', import.meta.url).href}'; const told = (globalThis.told = new WeakMap()); export const { onward, away, returns, runsOn, opens } = R, outlet = (S, p, near) => { const q = R.outlet(S, p, near); if (q) told.set(p, S.now); return q; };`);
  if (old || lab) registerHooks({ resolve: (name, from, next) => (name === './switchplay.ts' ? { url: old ? BEFORE : NOTED, shortCircuit: true } : next(name, from)) });
  const { Sim } = await import('../src/game/sim.ts'), { aisle } = await import('../src/game/runs.ts');
  const mix = (h: number, s: Match) => Math.imul(h ^ s.rng.s ^ Math.round(s.ball.x * 1e4) ^ Math.imul(Math.round(s.ball.z * 1e4), 31), 0x01000193);

  // ------------------------------------------------------------------ one picture
  function show(P: Picture, t: 0 | 1, end: 1 | -1, wing: 1 | -1, seed: number): Deed {
    const s = new Sim({ half: 6000, difficulty: P.level ?? 0.95, seed, human: P.level !== undefined }, [0.8, 0.8]), I = newInput(), jit = () => s.rng.range(-0.6, 0.6);
    s.dir = t ? [-end, end] : [end, -end]; s.set = null; s.setPhase('play'); s.now = 20; for (const p of s.ps) s.resetTo(p);
    const put = (p: Pl, [u, z, vu = 0, vz = 0]: Spot) => { Object.assign(p, { x: (u + jit()) * end, z: (z + jit()) * wing, vx: vu * end, vz: vz * wing }); p.face = hyp(vu, vz) > 1 ? Math.atan2(p.vx, p.vz) : (s.dir[p.team] * Math.PI) / 2; Object.assign(s.plan[p.id], { x: p.x, z: p.z, run: false }); };
    /** the same man of the picture has the same post in the team, whichever wing and end it is */
    const man = (team: number, i: number) => s.ps[team * 11 + (s.dir[team] * wing < 0 ? i + 1 : i < 4 ? 4 - i : i < 8 ? 12 - i : 18 - i)];
    for (const g of [t, 1 - t]) put(s.gk(g), [g === t ? -47 : 47, 0]); P.own.forEach((q, i) => put(man(t, i), q)); P.foes.forEach((q, i) => put(man(1 - t, i), q)); for (const p of s.ps) p.think = s.rng.range(0, 0.3);
    const p = man(t, P.man), own = P.own.map((_, i) => man(t, i)), b = s.ball, x0 = p.x; s.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); b.lastTeam = t; s.gain(p); s.had = t; s.wonAt = P.fresh ? s.now : s.now - 9; s.events.length = 0;
    const D: Deed = { own: false, kind: '', to: -1, back: 0, next: '', z: 0, kept: false, pong: false, over: 99, lost: 99, up: 0, trail: [], shut: [] }, eye = new Watch(); let to: Pl | null = null, by: Pl | null = null, print = 1;
    for (let T = 0; T < 8; T += DT) {
      s.step(DT, I); print = mix(print, s); D.trail.push(print); const o = b.owner;
      for (const e of s.events.splice(0)) {
        if (e.e !== 'kick' || e.p.team !== t) continue; const kind = b.shot ? 'shot' : e.kind;
        if (!D.kind && e.p === p) { D.kind = kind; D.own = s.now - ((globalThis as unknown as { told?: WeakMap<Pl, number> }).told?.get(p) ?? -9) < 0.8; to = b.target; D.to = to ? own.indexOf(to) : -1; D.back = to ? (p.x - to.tx) * end : 0; for (const i in P.swap) put(man(1 - t, +i), P.swap[+i]); }
        else if (D.kind && !D.next && e.p === to) { D.next = kind; by = e.p; D.z = (b.target ? b.target.z : b.z) * wing; D.pong = b.target === p; }
      }
      if (o?.team === t) { D.up = (o.x - x0) * end; if (o.z * wing < -9) D.over = Math.min(D.over, T); if (by && o !== by) D.kept = true; if (D.kind && eye.see(s, o)) D.shut.push(D.trail.length - 1); }
      if (s.phase !== 'play' || (o && o.team !== t)) { if ((o?.team ?? s.set?.team) !== t) D.lost = T; break; }
    }
    return D;
  }

  // ------------------------------------------------------------------ whole matches
  let sums: Sums = {}, print = 1; const add = (k: string, v: number | boolean = 1, n = 1) => { const o = (sums[k] ??= [0, 0]); o[0] += +v; o[1] += n; };
  /** Somebody is shut in out on the wing, as anybody in the stands sees it: five of them round him on his side of the pitch, one of them near, nobody he could play forward to. What he does first, and whether his side gets the ball across the middle, to the other wing, or a shot */
  interface Shut { p: Pl; t: number; at: number; side: number; kick: string; half: boolean; over: boolean; shot: boolean }
  class Watch {
    shut: Shut | null = null; quiet = -9; pair: [Pl, Pl] | null = null; pong = 0; back = 0;
    see(s: Match, p: Pl): Shut | null {
      const t = p.team, d = s.dir[t], u = p.x * d, side = Math.sign(p.z), w = Math.abs(p.z); if (w < 11 || u < -32 || u > 22 || p.ownT < 0.25 || s.manned(t)) return null;
      const round = s.mates(1 - t).filter((f) => f.idx && f.z * side > w - 17 && Math.abs(f.x - p.x) < 17); if (round.length < 5 || !round.some((f) => (f.x - p.x) * d > -1.5 && hyp(f.x - p.x, f.z - p.z) < 6)) return null;
      const forward = s.mates(t).some((q) => { const D = hyp(q.x - p.x, q.z - p.z); return q !== p && q.idx && q.state === 'move' && (q.x - p.x) * d > 3 && D > 4.5 && D < 24 && !s.rules.beyond(q) && s.space(q.x, q.z, 1 - t) > 2.4 && aisle(s, p.x, p.z, q.x, q.z, 1 - t) > 1.7; });
      return forward ? null : { p, t, at: s.now, side, kick: '', half: false, over: false, shot: false };
    }
    end(s: Match, lost: boolean) {
      const c = this.shut!, age = s.now - c.at; add('sıkışık/maç', 1, 0); add(`sıkışık: ${c.kick || 'taşıdı'}/maç`, 1, 0); add('sıkışık > 5 sn içinde kaptırdı', lost && age < 5); add('sıkışık > 8 sn içinde kaptırdı', lost && age < 8);
      add('sıkışık > öbür yarıya çıktı', c.half); add('sıkışık > öbür kanatta oynadı', c.over); add('sıkışık > 12 sn içinde şut', c.shot); this.shut = null; this.quiet = s.now + 1;
    }
    look(s: Match) {
      const b = s.ball, o = b.owner, c = this.shut; if (s.tick % 30 === 0) print = mix(print, s);
      for (const e of s.events) {
        if (e.e !== 'kick' || !e.p.idx || s.manned(e.p.team)) continue; const p = e.p, to = b.target, u = to ? (to.tx - p.x) * s.dir[p.team] : 0;
        if (c && c.p === p && !c.kick) c.kick = b.shot ? 'şut' : !to ? 'boşa' : to.z * c.side < -6 ? 'öbür kanada' : u < 2 ? 'geri ya da yana' : 'ileri';
        if (!to?.idx || (e.kind !== 'pass' && e.kind !== 'through' && e.kind !== 'lob')) continue; add('pas/maç', 1, 0); add('geri pas payı', u < -4);
        this.back = u < -4 ? this.back + 1 : 0; if (this.back === 3) add('üst üste üç geri pas/maç', 1, 0); if (e.kind === 'lob' && to.z * p.z < 0 && Math.abs(to.z - p.z) > 20) add('uzun yön değiştirme/maç', 1, 0);
        this.pong = this.pair && this.pair[0] === to && this.pair[1] === p ? this.pong + 1 : 0; this.pair = [p, to]; if (this.pong === 2) add('gidip gelen top/maç', 1, 0);      // a to b, b to a and a to b again
      }
      if (c) {
        const age = s.now - c.at, z = o ? o.z * c.side : 0; if (b.shot?.by.team === c.t) c.shot = true; if (o?.team === c.t && age < 9) { if (z < -2) c.half = true; if (z < -9) c.over = true; }
        const lost = (o ? o.team : s.phase === 'play' ? c.t : s.set?.team ?? c.t) !== c.t; if (lost || s.phase !== 'play' || age > 12) this.end(s, lost);
      } else if (o?.idx && s.phase === 'play' && s.tick % 6 === 0 && s.now > this.quiet && o.state === 'move') this.shut = this.see(s, o);
      if (s.phase !== 'play') { this.pair = null; this.pong = this.back = 0; }
    }
  }
  if (lab) parentPort!.on('message', (P: Picture) => parentPort!.postMessage(([0, 1] as const).flatMap((t) => ([1, -1] as const).flatMap((end) => ([1, -1] as const).map((wing) => Array.from({ length: LUCK }, (_, i) => show(P, t, end, wing, 900 + i * 17)))))));
  else {
    const eyes = new WeakMap<Match, Watch>(), step = Sim.prototype.step; Sim.prototype.step = function (this: Match, ...a: Parameters<typeof step>) { step.apply(this, a); let w = eyes.get(this); if (!w) eyes.set(this, (w = new Watch())); w.look(this); };
    await import('./runs.ts'); parentPort!.on('message', () => { parentPort!.postMessage({ sums, print } satisfies Seen); sums = {}; print = 1; });      // its answer to the job goes out first, this one right behind it
  }
} else {
  const started = Date.now(), N = +(process.argv[2] ?? 2), broken: string[] = [], pc = (x: number) => `%${Math.round(100 * x)}`, mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1);
  const check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(what); console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(66)} ${value}`); };
  /** every job to the next worker that has nothing to do, `answers` = messages that belong to one of them */
  const pool = async <T, R>(jobs: T[], data: { old: boolean; lab: boolean }, answers: number) => {
    const out: R[][] = jobs.map(() => []); let n = 0; await Promise.all(Array.from({ length: Math.min(6, jobs.length) }, () => new Promise<void>((done, fail) => {
      const w = new Worker(new URL(import.meta.url), { workerData: data }); let i = 0; const go = () => { if (n >= jobs.length) { void w.terminate(); done(); } else w.postMessage(jobs[(i = n++)]); }; w.on('error', fail); w.on('message', (r: R) => { out[i].push(r); if (out[i].length === answers) go(); }); go();
    }))); return out;
  };
  const both = async <T, R>(jobs: T[], lab: boolean, answers = 1) => [await pool<T, R>(jobs, { old: true, lab }, answers), await pool<T, R>(jobs, { old: false, lab }, answers)];

  // ------------------------------------------------------------------ 1. the laboratory
  // the man out on the right has five of them round him, a full-back and the centre-backs stand free behind him, and hardly anybody is on the other side
  const own: Spot[] = [[-6, 13], [-13, 4], [-13, -8], [-3, -19], [4, 22, 2, 0], [2, 9], [3, -4], [9, -24], [15, 14], [15, 3]], foes: Spot[] = [[15, 21], [13.4, 14.4], [16.5, 3.5], [17, -8], [7.5, 22], [8.5, 17], [6, 9.5], [9, -2], [3, 16.8], [2, 1]];
  const edit = (a: Spot[], q: Record<number, Spot>) => a.map((v, i) => q[i] ?? v), base: Picture = { own, foes, man: 4 }, there: Record<number, Spot> = { 2: [5, -3.6], 3: [10.5, -22.5], 7: [0, -17], 9: [-5, -8] };
  const PICS = {
    'sıkışık, arkada adam boş, öbür yan boş': base, 'aynısı, bir daha': base,
    'aynısı, öbür yan tutulmuş': { ...base, foes: edit(foes, there) },
    'top yoldayken öbür yan kapanıyor': { ...base, swap: there },
    'top yoldayken öbür yan açılıyor': { ...base, foes: edit(foes, { 3: [15, -19] }), swap: { 3: [18, -4], 7: [10, 2] } },
    'önü boş': { ...base, foes: edit(foes, { 4: [9, 11], 0: [22, 14], 5: [7, 8], 8: [-1, 17] }) },
    'top yeni kazanılmış, hızlı hücum': { ...base, own: edit(own, { 4: [4, 20, 6, 0], 8: [14, 13, 6, 0], 9: [14, 1, 6, 0] }), foes: edit(foes, { 4: [-3, 21], 5: [-4, 12], 6: [-5, 4], 7: [-2, -6], 8: [1, 16], 9: [-8, 0] }), fresh: true },
    'çizgide, kale önü': { own: [[22, 14], [8, 6], [8, -8], [20, -16], [44, 17, 2, -1], [35, 4], [30, -6], [38, -16], [43.5, 3], [42.5, -6]], foes: [[45.5, 14], [45, 3.5], [44, -1], [43, -6.5], [40, 12], [37, 8], [36, 0], [36, -10], [20, 8], [18, -4]], man: 4 },
    'KOLAY rakip': { ...base, level: 0.45 }, 'ORTA rakip': { ...base, level: 0.76 }, 'ZOR rakip': { ...base, level: 0.95 },
  } satisfies Record<string, Picture>;
  type Name = keyof typeof PICS; const names = Object.keys(PICS) as Name[], [before, after] = await both<Picture, Deed[][]>(names.map((n) => PICS[n]), true), S = (n: Name) => { const i = names.indexOf(n); return { old: before[i][0], now: after[i][0] }; };
  const round = (D: Deed) => D.kind === 'pass' && D.back > 1, over = (D: Deed) => D.over < 8, lost = (D: Deed) => D.lost < 8, part = (a: Deed[], f: (d: Deed) => boolean) => mean(a.map((d) => +f(d))), all = (R: Deed[][], f: (d: Deed) => boolean) => part(R.flat(), f);
  /** the second ball after one that has gone back */ const second = (R: Deed[][]) => R.flat().filter((d) => round(d) && d.next), away = (R: Deed[][]) => second(R).filter((d) => d.z < 9), same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const deeds = (R: Deed[][]) => { const n: Record<string, number> = {}; for (const d of R.flat()) { const k = (d.kind || 'taşıdı') + (d.to >= 0 ? d.to + 1 : ''); n[k] = (n[k] ?? 0) + 1; } return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${pc(v / R.flat().length)}`).join(', '); };
  console.log(`1. Laboratuvar: iki takım, iki yön, iki kanat, ${LUCK}'er kez`);
  for (const n of names) {
    const { old, now } = S(n); console.log(`  ${n}${same(old, now) ? `: eskisiyle aynı, ${deeds(old)}` : ''}`); if (same(old, now)) continue;
    for (const [k, R] of [['eski', old], ['yeni', now]] as const) console.log(`    ${k}  geriye ${pc(all(R, round))}, öbür kanatta ${pc(all(R, over))}, 8 sn içinde kaptırdı ${pc(all(R, lost))}, ileri ${mean(R.flat().map((d) => d.up)).toFixed(1)} m; geri alan: kalabalıktan çıkardı ${pc(away(R).length / (second(R).length || 1))} (arkadaşta ${pc(part(away(R), (d) => d.kept))}), verene ${pc(part(second(R), (d) => d.pong))}, sonunda öbür kanatta ${pc(part(R.flat().filter(round), over))}   | ${deeds(R)}`);
  }
  const free = S('sıkışık, arkada adam boş, öbür yan boş'), held = S('aynısı, öbür yan tutulmuş'), shuts = S('top yoldayken öbür yan kapanıyor'), opened = S('top yoldayken öbür yan açılıyor'), hard = S('ZOR rakip'), mid = S('ORTA rakip'), to = (a: number, b: number) => `${pc(a)} > ${pc(b)}`;
  const sides = free.now.map((a) => part(a, (d) => d.own)); check('without it nobody has noted a ball back', !all(free.old, (d) => d.own), pc(all(free.old, (d) => d.own))); check('sıkışınca arkadaki boş adamı görür', all(free.now, round) > all(free.old, round) + 0.2, to(all(free.old, round), all(free.now, round))); check('iki takım, iki yön ve iki kanatta da, ama her seferinde değil', Math.min(...sides) > 0.2 && Math.max(...sides) < 0.8, sides.map(pc).join(' / '));
  check('top öbür kanada ulaşır', all(free.now, over) > 0.13 && all(free.now, over) > 2.5 * all(free.old, over), to(all(free.old, over), all(free.now, over))); check('top daha az kaybedilir', all(free.now, lost) < all(free.old, lost), to(all(free.old, lost), all(free.now, lost)));
  check('öbür yan tutulmuşsa daha seyrek döner', all(held.now, round) < all(free.now, round) - 0.08, to(all(free.now, round), all(held.now, round))); check('kapanan yana körlemesine oynamaz: oynadığı top arkadaşta kalır', part(away(shuts.now), (d) => d.kept) > 0.75, `${pc(part(away(shuts.now), (d) => d.kept))}, ${away(shuts.now).length} top`);
  check('açılan yanı kapanandan çok kullanır', all(opened.now, over) > all(shuts.now, over), to(all(shuts.now, over), all(opened.now, over))); check('top gidip gelmez', part(second(free.now), (d) => d.pong) < 0.35, to(part(second(free.old), (d) => d.pong), part(second(free.now), (d) => d.pong)));
  for (const n of ['önü boş', 'çizgide, kale önü', 'KOLAY rakip'] as const) check(`${n}: hiçbir şey değişmedi`, same(S(n).old, S(n).now), `${8 * LUCK} oyun, adım adım`);
  // the quick attack may end with somebody shut in on the wing, and he gets his way out. Up to there every step is the same, and that stays rare: a game that parts anywhere else has lost something that was open
  const quick = S('top yeni kazanılmış, hızlı hücum'), run = quick.now.flat(), apart = quick.old.flat().flatMap((d, i) => (same(d, run[i]) ? [] : [d.shut.includes(d.trail.findIndex((v, k) => v !== run[i].trail[k]) - 1)])), spoilt = apart.filter((v) => !v).length;
  check('top yeni kazanılmış, hızlı hücum: açıkken hiçbir şey değişmedi', !spoilt && apart.length < 0.05 * run.length, `${run.length} oyun, adım adım; açıkken ${spoilt}, sonradan sıkışınca ${apart.length - spoilt}`);
  check('ZOR ORTA’dan çok, ikisi de eskisinden çok görür', all(hard.now, round) > all(mid.now, round) && all(mid.now, round) > all(mid.old, round), `ORTA ${to(all(mid.old, round), all(mid.now, round))}, ZOR ${to(all(hard.old, round), all(hard.now, round))}`); check('aynı tohum aynı oyun', same(free.now, S('aynısı, bir daha').now), 'iki kez');

  // ------------------------------------------------------------------ 2. matches
  // a result says little about one match, so there are most of those that decide about the balance
  const jobs: Job[] = [...[0, 1, 2, 3, 4].flatMap((rival) => [{ kind: 'shape' as const, level: 0.76, rival, games: N }, ...[0.76, 0.95].map((level) => ({ kind: 'fan' as const, level, rival, games: 2 * N }))]), ...[0, 3].map((rival) => ({ kind: 'fan' as const, level: 0.45, rival, games: N }))].map((j) => ({ ...j, seed: 88000 + j.rival * 100, forms: ['4-4-2', '4-4-2'] })), [was, is] = await both<Job, Out | Seen>(jobs, false, 2);
  const total = (R: typeof was, which: (j: Job) => boolean) => { const T = { seen: {} as Sums, score: [0, 0], pts: 0, shots: [0, 0], pass: [0, 0, 0, 0], games: 0, ms: 0, steps: 0, prints: [] as number[] }; R.forEach(([a, b], i) => { if (!which(jobs[i])) return; const o = a as Out, w = b as Seen; merge(T.seen, w.sums); T.prints.push(w.print); for (const t of [0, 1]) { T.score[t] += o.score[t]; T.shots[t] += o.shots[t]; } o.pass.forEach((v, k) => (T.pass[k] += v)); T.pts += o.pts[0]; T.games += o.games; T.ms += o.ms; T.steps += o.steps; }); return T; };
  type Total = ReturnType<typeof total>; const val = (T: Total, k: string) => { const o = T.seen[k]; return !o ? 0 : k.endsWith('/maç') ? o[0] / T.games : o[0] / o[1]; }, cost = (T: Total) => (1000 * T.ms) / T.steps, struck = (T: Total) => (T.shots[0] + T.shots[1]) / T.games;
  const GROUPS: [string, (j: Job) => boolean][] = [['cpu-cpu', (j) => j.kind === 'shape'], ['KOLAY', (j) => j.level === 0.45], ['ORTA', (j) => j.kind === 'fan' && j.level === 0.76], ['ZOR', (j) => j.level === 0.95]], T = GROUPS.map(([, f]) => [total(was, f), total(is, f)]);
  console.log(`\n${`2. Maçlar (${T.map((g) => g[0].games).join(', ')}), eski > yeni`.padEnd(48)}${GROUPS.map((g) => g[0].padStart(18)).join('')}`); const line = (k: string, f: (t: Total) => string) => console.log('  ' + k.padEnd(46) + T.map((g) => `${f(g[0])} > ${f(g[1])}`.padStart(18)).join(''));
  for (const k of [...new Set(T.flat().flatMap((t) => Object.keys(t.seen)))].sort((a, b) => a.localeCompare(b, 'tr'))) line(k, (t) => val(t, k).toFixed(2));
  line('şut (karşı taraf - cpu)', (t) => t.shots.map((v) => (v / t.games).toFixed(1)).join('-')); line('gol (karşı taraf - cpu)', (t) => t.score.map((v) => (v / t.games).toFixed(1)).join('-')); line('karşı tarafın puan payı', (t) => (t.pts / t.games).toFixed(2)); line('cpu pas isabeti', (t) => pc(t.pass[3] / t.pass[1])); line('bir adım, µs', (t) => cost(t).toFixed(0)); console.log();
  // what a step costs: one match at a time, old and new in turn, and of each the quickest one. Whatever else the machine is doing then does not count
  const us = [1e9, 1e9]; for (let i = 0; i < 4; i++) for (const k of [0, 1]) { const [[o]] = await pool<Job, Out | Seen>([{ ...jobs[0], seed: 77000 + i, games: 1 }], { old: !k, lab: false }, 2), { ms, steps } = o as Out; us[k] = Math.min(us[k], (1000 * ms) / steps); }
  const [[a, z], [e0, e1], ...rest] = T, two = (k: string) => `${val(a, k).toFixed(2)} > ${val(z, k).toFixed(2)}`;
  check('sıkışan taraf topu daha çok tutar', val(z, 'sıkışık > 8 sn içinde kaptırdı') < val(a, 'sıkışık > 8 sn içinde kaptırdı'), two('sıkışık > 8 sn içinde kaptırdı')); check('ve daha çok öbür yarıya çıkarır', val(z, 'sıkışık > öbür yarıya çıktı') > val(a, 'sıkışık > öbür yarıya çıktı'), two('sıkışık > öbür yarıya çıktı'));
  check('oyun geriye dönmez', val(z, 'geri pas payı') < val(a, 'geri pas payı') + 0.05 && val(z, 'üst üste üç geri pas/maç') < 1, `${two('geri pas payı')}, üç kez üst üste ${two('üst üste üç geri pas/maç')}`); check('top iki kişi arasında gidip gelmez', val(z, 'gidip gelen top/maç') < val(a, 'gidip gelen top/maç') + 1, two('gidip gelen top/maç'));
  check('şut sayısı yerinde', Math.abs(struck(z) / struck(a) - 1) < 0.3, `${struck(a).toFixed(1)} > ${struck(z).toFixed(1)}`); check('KOLAY adım adım eskisiyle aynı', same(e0.prints, e1.prints), `${e0.games} maç`); check('ORTA ve ZOR’da denge kaymaz', rest.every(([o, n]) => Math.abs(o.pts / o.games - n.pts / n.games) < 0.3), rest.map(([o, n]) => `${(o.pts / o.games).toFixed(2)} > ${(n.pts / n.games).toFixed(2)}`).join(', '));
  check('bir adım pahalılaşmaz', us[1] < us[0] * 1.25, us.map((v) => v.toFixed(0)).join(' > ') + ' µs'); console.log(`  eski maçların izi ${(T.flatMap((g) => g[0].prints).reduce((h, v) => Math.imul(h ^ v, 16777619), 1) >>> 0).toString(16)}`);

  console.log(`\n${broken.length ? `${broken.length} SORUN: ${broken.join(', ')}` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken.length) process.exitCode = 1;
}
