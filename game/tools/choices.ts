// node tools/choices.ts [matches per rival and level] - what does the computer do with the ball, and has it looked before it does it?
// 1. laboratory: one picture at a time, at both ends and on both wings, with other luck each time. Only where the others stand is different, and what he does with the ball has to follow from that:
//    the ball back, the far post, the near post, a strike when he can see the goal and none when he cannot, the other wing only when it is empty; then the same picture for sides of another style
// 2. whole matches of the person of tools/runs.ts on every level, and of the computer against itself: what is played, what becomes of it, how the clubs differ, what it costs
// Nothing is forced: the match runs by itself and is looked at from outside. Every limit is checked; the exit code is 1 when one of them is broken.
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { look, xg } from '../src/game/chance.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const hyp = Math.hypot, DT = 1 / 60, CPU = 1, NAMES = ['ŞİMŞEK', 'TORMENTA', 'RONIN', 'FALKEN', 'SIMBA'];
type Sums = Record<string, [number, number]>;
/** a match as tools/runs.ts plays it: fan = its person against the computer, shape = the computer against itself, the second side in the style of the rival */
interface Job { kind: 'fan' | 'shape'; level: number; rival: number; seed: number; games: number; forms: [string, string] }
interface Out { score: [number, number]; pts: [number, number]; ms: number; steps: number; games: number }
const merge = (a: Sums, b: Sums) => { for (const k in b) { const o = (a[k] ??= [0, 0]); o[0] += b[k][0]; o[1] += b[k][1]; } };

if (!isMainThread) {
  let sums: Sums = {}; const add = (k: string, v: number | boolean = 1, n = 1) => { const o = (sums[k] ??= [0, 0]); o[0] += +v; o[1] += n; };
  /** one match: every ball the computer's side plays out of open play, and what becomes of it */
  class Watch {
    follow: { k: string; p: Pl; t: number; got: boolean; shot: boolean; goals: number } | null = null; had = -1; won = -9;
    look(s: Sim) {
      const b = s.ball, o = b.owner, d = s.dir[CPU], f = this.follow, T = s.now; if (o && o.team !== this.had) { this.had = o.team; this.won = T; }
      if (f) { if (b.last !== f.p && b.last?.team === CPU && (o || b.shot)) f.got = true; if (b.shot?.by.team === CPU) f.shot = true; if (T - f.t > 3.5 || s.phase !== 'play' || o?.team === 1 - CPU) { add(f.k + ' > arkadaşta', f.got); add(f.k + ' > şut', f.shot); if (f.k.startsWith('kanat')) add(f.k + ' > gol', s.score[CPU] > f.goals); this.follow = null; } }
      for (const e of s.events) {
        if (e.e === 'goal' && e.team === CPU && !e.own) add('gol/maç', 1, 0); if ((e.e === 'trick' || e.e === 'beat') && e.p.team === CPU) add(e.e === 'beat' ? 'adam geçti/maç' : 'çalım denedi/maç', 1, 0);
        if (e.e !== 'kick' || e.p.team !== CPU || !e.p.idx || s.rules.direct || e.kind === 'header') continue; const p = e.p, to = b.target, u = b.x * d, side = Math.sign(b.z) || 1, away = F.HX - u, dg = hyp(away, b.z), out = away < 16 && Math.abs(b.z) > 9;
        if (b.shot) { const tight = away / dg < 0.5 && dg > 6; add('şut/maç', 1, 0); add('şutun değeri', xg(look(s, p))); add('şut mesafesi', dg); if (tight) add('dar açıdan şut/maç', 1, 0); if (dg > 20) add('uzaktan şut/maç', 1, 0); if (out) add('kanat ucu: şut/maç', 1, 0); continue; }
        if (!to) continue; let k = ''; const back = (b.x - to.tx) * d;
        if (out && e.kind === 'cross') k = to.z * side > 0 ? 'kanat ucu: yakın direğe orta' : 'kanat ucu: uzak direğe orta'; else if (out && (e.kind === 'pass' || e.kind === 'through') && back > 1 && Math.abs(to.tz) < Math.abs(b.z) - 4) k = 'kanat ucu: geri çıkarma';
        else if (e.kind === 'lob') k = to.z * b.z < 0 && Math.abs(to.z - b.z) > 20 ? 'ters kanat' : 'aynı yana uzun top'; else if (e.kind === 'through') k = T - this.won < 4 ? 'erken derin top' : 'derin top';
        if (k) { add(k + '/maç', 1, 0); this.follow = { k, p, t: T, got: false, shot: false, goals: s.score[CPU] }; }
      }
    }
  }
  const eyes = new WeakMap<Sim, Watch>(), step = Sim.prototype.step; Sim.prototype.step = function (this: Sim, ...a: Parameters<typeof step>) { step.apply(this, a); let w = eyes.get(this); if (!w) eyes.set(this, (w = new Watch())); w.look(this); };
  await import('./runs.ts'); parentPort!.on('message', () => { parentPort!.postMessage(sums); sums = {}; });      // its answer to the job goes out first, this one right behind it
} else {
  const started = Date.now(), N = +(process.argv[2] ?? 6), broken: string[] = []; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(what); console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(64)} ${value}`); }, pc = (x: number) => `%${Math.round(100 * x)}`;

  // ------------------------------------------------------------------ 1. the laboratory
  /** up the pitch from the middle, across it (+ = the wing with the ball), pace up the pitch and across */
  type Spot = [number, number, number?, number?];
  /** he has the ball, his mates, the others, their keeper. `fresh` = they have only just won it, `long` = seconds he is looked at */
  interface Picture { man: Spot; mates: Spot[]; foes: Spot[]; gk?: Spot; fresh?: boolean; long?: number }
  /** what he has done with it, `to` = which of the mates, `t` = after how long; what became of it */
  interface Deed { kind: string; to: number; t: number; got: boolean; shot: boolean; goal: boolean; tricks: number; beat: number; x: number }
  function show(P: Picture, style: number, end: 1 | -1, wing: 1 | -1, seed: number): Deed {
    const s = new Sim({ half: 6000, difficulty: 0.95, seed, human: false, style: STYLES[style] }, [0.8, 0.8]), I = newInput(), T = s.ps.slice(11), O = s.ps.slice(0, 11), jit = () => s.rng.range(-0.5, 0.5); s.dir = [-end, end]; s.set = null; s.setPhase('play'); s.now = 20;
    const put = (p: Pl, [u, z, vu = 0, vz = 0]: Spot, face: number) => { Object.assign(p, { x: (u + jit()) * end, z: (z + jit()) * wing, vx: vu * end, vz: vz * wing, off: false }); p.face = hyp(vu, vz) > 1 ? Math.atan2(p.vx, p.vz) : face; Object.assign(s.plan[p.id], { x: p.x + p.vx * 2, z: p.z + p.vz * 2, run: hyp(vu, vz) > 5 }); p.think = s.rng.range(0, 0.3); }; for (const p of s.ps) { s.resetTo(p); p.off = true; p.x = -49 * s.dir[p.team]; }
    // his mates from the front to the back of the team, so that a striker is a striker, and in the mirror the man of the other side takes his place; the others from the back line on, whoever belongs to the wing with the ball first. Both keepers are always there
    const ahead = (end * Math.PI) / 2, order = end * wing > 0 ? [9, 10, 8, 7, 6, 5] : [10, 9, 5, 6, 7, 8], men = P.mates.map((_, i) => T[order[i + 1]]); put(T[0], [-47, 0], ahead); put(O[0], P.gk ?? [48.2, 1], -ahead); put(T[order[0]], P.man, ahead); P.mates.forEach((q, i) => put(men[i], q, ahead)); P.foes.forEach((q, i) => put(O[end * wing > 0 ? i + 1 : [4, 3, 2, 1, 8, 7, 6, 5][i]], q, -ahead));
    const p = T[order[0]]; s.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); s.ball.lastTeam = CPU; s.gain(p); s.had = CPU; s.wonAt = P.fresh ? s.now : s.now - 9; s.events.length = 0;
    const D: Deed = { kind: '', to: -1, t: 9, got: false, shot: false, goal: false, tricks: 0, beat: 0, x: 0 }; let t = 0; const most = P.long ?? 2.5; for (; t < most + 3.5; t += DT) {
      s.step(DT, I); const b = s.ball; for (const e of s.events.splice(0)) { if (e.e === 'goal' && e.team === CPU) D.goal = true; if (e.e === 'trick' && e.p === p) D.tricks++; if (e.e === 'beat' && e.p === p) D.beat++; if (e.e === 'kick' && e.p === p && !D.kind) { D.kind = b.shot ? 'shot' : e.kind; D.to = b.target ? men.indexOf(b.target) : -1; D.t = t; } }
      if (b.owner === p && !D.kind) D.x = p.x * end - P.man[0]; if (D.kind && b.last !== p && b.last?.team === CPU && (b.owner || b.shot)) D.got = true; if (b.shot?.by.team === CPU) D.shot = true; if (s.phase !== 'play' || (b.owner && b.owner.team !== CPU) || (!D.kind && t > most)) break;
    }
    return D;
  }
  const SIDES = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const, LUCK = 40, often = (P: Picture, style = 0) => SIDES.map(([end, wing], k) => Array.from({ length: LUCK }, (_, i) => show(P, style, end, wing, 700 + i * 13 + k)));
  /** the share of it at both ends and on both wings */
  const share = (R: Deed[][], f: (d: Deed) => boolean) => R.map((a) => a.filter(f).length / a.length), four = (v: number[]) => v.map(pc).join(' / '), mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1), low = (what: string, v: number[], m: number, more = '') => check(what, Math.min(...v) >= m, `${four(v)}, en az ${pc(m)}${more}`), high = (what: string, v: number[], m: number, more = '') => check(what, Math.max(...v) <= m, `${four(v)}, en çok ${pc(m)}${more}`);
  const deeds = (R: Deed[][]) => { const n: Record<string, number> = {}; for (const d of R.flat()) { const k = d.kind ? d.kind + (d.to >= 0 ? d.to + 1 : '') : 'taşıdı'; n[k] = (n[k] ?? 0) + 1; } return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pc(v / R.flat().length)}`).join(', '); }, after = (R: Deed[][], f: (d: Deed) => boolean) => { const a = R.flat().filter(f); return `   (arkadaşta ${pc(mean(a.map((d) => +d.got)))}, gol ${pc(mean(a.map((d) => +d.goal)))})`; };
  console.log(`1. Laboratuvar: iki yöne hücum, iki kanat (sağa+yakın / sağa+uzak / sola+yakın / sola+uzak kanat), ${LUCK}'ar kez`);
  {
    const man: Spot = [44.5, 15, 2, -1.5], post: Spot = [48.6, 2.8], back = (d: Deed) => d.kind === 'pass' && d.to === 0, cross = (n: number) => (d: Deed) => d.kind === 'cross' && d.to === n, struck = (d: Deed) => d.kind === 'shot';
    const A = often({ man, mates: [[36, 3], [43, -5]], foes: [[45.6, 11.8], [45, 3], [44.5, 0], [44, -4.2]], gk: post }); console.log(`  çizgide, geride boş adam: ${deeds(A)}`); low('gerideki boş adama çıkarır', share(A, back), 0.55, after(A, back)); high('önü kapalıyken oradan kaleye vurmaz', share(A, struck), 0.12);
    const B = often({ man, mates: [[36, 3], [42.5, -7]], foes: [[45.6, 11.8], [40, 9], [37, 4], [44.5, 2], [43.5, 0.5]], gk: post }); console.log(`  gerideki tutulmuş, uzak direk boş: ${deeds(B)}`); low('uzak direkteki adama ortalar', share(B, cross(1)), 0.5, after(B, cross(1)));
    const C = often({ man: [38, 20, 3, 0], mates: [[37.5, 5, 2.5, 0], [40, -7]], foes: [[40.5, 17], [34, 6], [42, -6], [41, -7.6], [30, 14], [38, -4.5]], gk: [48, 1.2] }); console.log(`  uzak direk tutulmuş, yakındaki adamının önünde: ${deeds(C)}`); low('yakındaki adama oynar', share(C, (d) => d.to === 0), 0.5, after(C, (d) => d.to === 0));
    const Z = often({ man, mates: [[30, 22]], foes: [[45.6, 11.8], [45, 3], [44.5, 0], [40, 6]], gk: post }); console.log(`  içeride kimse yok, önü kapalı: ${deeds(Z)}`); high('dar açıdan körlemesine vurmaz', share(Z, struck), 0.25);
    const E = often({ man: [40, 10, 3, -2], mates: [[37, -2], [42, -6]], foes: [[37.6, -1], [36, 9], [42.8, -5], [41, 1]], gk: [48, 2] }); console.log(`  kaleyi görüyor, ötekiler tutulmuş: ${deeds(E)}`); low('kale açıkken vurur', share(E, struck), 0.5, after(E, struck));
  }
  {
    const wing = (free: boolean): Picture => ({ man: [6, 21, 3, 0], mates: [[9, -21], [-4, 12]], foes: [[13, 25], [18, 14], [19, 6], free ? [20, 0] : [10.2, -19.8], [10, 20], [8, 14.5], [0, 11]], long: 3 }), far = (d: Deed) => d.kind === 'lob' && d.to === 0, on = often(wing(true)), off = often(wing(false));
    console.log(`  kanatta sıkışık, ters kanat boş: ${deeds(on)}\n  aynı yer, ters kanat tutulmuş:   ${deeds(off)}`); low('boş ters kanada çevirir, ama her seferinde değil', share(on, far), 0.3, after(on, far)); high('tutulmuş adama çevirmez', share(off, far), 0.08);
  }
  {
    const counter: Picture = { man: [-6, 3, 4, 0], mates: [[13, 10, 6.5, 0], [11, -10, 6, 0], [-9, -6]], foes: [[16, 0], [17.5, 20], [17, -19], [0, 9], [3, -5]], fresh: true, long: 2.2 }, deep = (d: Deed) => d.kind === 'through', R = [0, 1, 2].map((k) => often(counter, k)), v = R.map((r) => mean(share(r, deep)));
    console.log(`  top yeni kazanılmış, ileride iki koşu: ${R.map((r, k) => `\n    ${NAMES[k].padEnd(9)} ${deeds(r)}`).join('')}`); low('RONIN hemen derine oynar', share(R[2], deep), 0.45, after(R[2], deep)); check('kontra takımı ötekilerden çok erken derine oynar', v[2] > v[1] + 0.12 && v[2] > v[0] + 0.06, NAMES.slice(0, 3).map((n, k) => `${n} ${pc(v[k])}`).join(', '));
    const duel: Picture = { man: [8, 10, 6, 0], mates: [[2, 0], [0, 18], [6, -12]], foes: [[14.5, 9.5], [27, 2], [28, -8], [8, -9]], long: 3 }, S = [0, 1, 3].map((k) => often(duel, k)), tries = S.map((r) => mean(r.flat().map((d) => +(d.tricks > 0)))), past = S.map((r) => mean(r.flat().map((d) => +(d.beat > 0))));
    console.log(`  teke tek, yanında pas da var: ${S.map((r, i) => `\n    ${NAMES[[0, 1, 3][i]].padEnd(9)} ${deeds(r)}, çalım ${pc(tries[i])}, geçti ${pc(past[i])}`).join('')}`); check('dribling takımı yalnız kalan adamın üstüne gider ve onu geçer', tries[1] > tries[0] * 1.4 && tries[1] > tries[2] * 1.8 && past[1] > 2 * past[0], `çalım ${four(tries)}, geçti ${four(past)}`);
  }
  check('aynı tohum aynı karar', JSON.stringify(show({ man: [44, 15], mates: [[36, 3]], foes: [[45, 12], [44, 2]] }, 1, 1, 1, 5)) === JSON.stringify(show({ man: [44, 15], mates: [[36, 3]], foes: [[45, 12], [44, 2]] }, 1, 1, 1, 5)), 'iki kez');

  // ------------------------------------------------------------------ 2. matches
  const pool = async (jobs: Job[]) => {
    const out: { o: Out; seen: Sums }[] = Array(jobs.length); let n = 0;
    await Promise.all(Array.from({ length: Math.min(6, jobs.length) }, () => new Promise<void>((done, fail) => {
      const w = new Worker(new URL(import.meta.url)); let i = 0, o: Out | null = null; const go = () => { if (n >= jobs.length) { void w.terminate(); done(); } else w.postMessage(jobs[(i = n++)]); };
      w.on('error', fail); w.on('message', (r) => { if (!o) { o = r as Out; return; } out[i] = { o, seen: r as Sums }; o = null; go(); }); go();
    }))); return out;
  };
  const HANDS: [Job['kind'], number, string][] = [['fan', 0.45, 'KOLAY'], ['fan', 0.76, 'ORTA'], ['fan', 0.95, 'ZOR'], ['shape', 0.76, 'cpu-cpu']], RIVALS = [0, 1, 2, 3, 4], jobs: Job[] = HANDS.flatMap(([kind, level]) => RIVALS.flatMap((rival) => [61000, 74000].map((seed) => ({ kind, level, rival, seed: seed + rival * 100, games: N, forms: ['4-4-2', '4-4-2'] as [string, string] })))), res = await pool(jobs);
  type Total = { seen: Sums; score: number[]; pts: number; games: number; ms: number; steps: number };
  const total = (which: (j: Job) => boolean) => { const T: Total = { seen: {}, score: [0, 0], pts: 0, games: 0, ms: 0, steps: 0 }; res.forEach(({ o, seen }, i) => { if (!which(jobs[i])) return; merge(T.seen, seen); T.score[0] += o.score[0]; T.score[1] += o.score[1]; T.pts += o.pts[0]; T.games += o.games; T.ms += o.ms; T.steps += o.steps; }); return T; }, val = (T: Total, k: string) => (!T.seen[k] ? 0 : k.endsWith('/maç') ? T.seen[k][0] / T.games : T.seen[k][0] / (T.seen[k][1] || 1));
  const table = (title: string, heads: string[], cols: Total[]) => {
    console.log(`\n${title.padEnd(44)}${heads.map((h) => h.padStart(10)).join('')}`); const line = (k: string, v: string[]) => console.log('  ' + k.padEnd(42) + v.map((x) => x.padStart(10)).join('')); for (const k of [...new Set(cols.flatMap((T) => Object.keys(T.seen)))].sort((a, b) => a.localeCompare(b, 'tr'))) line(k, cols.map((T) => val(T, k).toFixed(2)));
    line('gol (karşı taraf - cpu)', cols.map((T) => T.score.map((g) => (g / T.games).toFixed(2)).join('-'))); line('karşı tarafın puan payı', cols.map((T) => (T.pts / T.games).toFixed(2))); line('bir adım, µs', cols.map((T) => ((1000 * T.ms) / T.steps).toFixed(0)));
  };
  const levels = HANDS.map(([kind, level]) => total((j) => j.kind === kind && j.level === level)), clubs = RIVALS.map((r) => total((j) => j.rival === r && (j.kind === 'shape' || j.level === 0.95))); table(`2. Maçlar, seviyeye göre (${2 * N * RIVALS.length}'er)`, HANDS.map((h) => h[2]), levels); table(`Takıma göre, ZOR ve cpu-cpu (${4 * N}'er)`, NAMES, clubs); console.log();
  const by = (k: string) => clubs.map((T) => val(T, k)), list = (v: number[]) => v.map((x) => x.toFixed(2)).join(' / '), rest = (v: number[], i: number) => mean(v.filter((_, k) => k !== i)), trick = by('adam geçti/maç'), early = by('erken derin top/maç'), all = total(() => true), served = ['geri çıkarma', 'yakın direğe orta', 'uzak direğe orta'].map((k) => val(all, `kanat ucu: ${k}/maç`));
  check('kanattan içeri oynanan top oradan atılan şuttan çok', served.reduce((a, b) => a + b, 0) > 3 * val(all, 'kanat ucu: şut/maç'), `geri/yakın/uzak ${list(served)}, şut ${val(all, 'kanat ucu: şut/maç').toFixed(2)}`); check('ama şut bitmedi, uzaktan da', val(levels[2], 'şut/maç') > 1.2 && val(all, 'uzaktan şut/maç') > 0.4, `ZOR ${val(levels[2], 'şut/maç').toFixed(2)}, uzaktan ${val(all, 'uzaktan şut/maç').toFixed(2)}`); check('oyun ters kanada da açılır, her topta değil', val(all, 'ters kanat/maç') > 0.4 && val(all, 'ters kanat/maç') < 5, val(all, 'ters kanat/maç').toFixed(2));
  check('TORMENTA adam geçer', trick[1] > 1.4 * rest(trick, 1), list(trick)); check('RONIN erken derine oynar', early[2] > 1.2 * rest(early, 2), list(early)); check('KOLAY kolay kalır', levels[0].pts / levels[0].games > 0.9 && levels[0].score[1] / levels[0].games < 0.7, `puan payı ${(levels[0].pts / levels[0].games).toFixed(2)}, yenen ${(levels[0].score[1] / levels[0].games).toFixed(2)}`); check('bir adım 60 Hz karesinin yüzde birine yakın', (1000 * all.ms) / all.steps < 200, `${((1000 * all.ms) / all.steps).toFixed(0)} µs`);
  console.log(`\n${broken.length ? `${broken.length} SORUN: ${broken.join(', ')}` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken.length) process.exitCode = 1;
}
