// node tools/offer.ts [matches per pairing] - his side has the ball: does somebody get free where it helps, at the right moment, and what comes of it?
// Whole matches, played by themselves and only looked at from outside: the patient person of tools/runs.ts who passes his way up the pitch, on ORTA and ZOR against all five clubs, and the computer against itself
// in all nine pairings of the three formations. Both sides are looked at.
// 1. on the wing: does he have a pass past his man and the way inside at the same time? 2. near the goal line: near post, far post and the ball back, and what the best of them is worth 3. after his own pass: is he there again?
// 4. every kind of run: how often, was it ever open, was it played, did he stand and wait, a shot out of it 5. what it costs: offside, two in the same place, who is at home, counters
// Every limit is checked; the exit code is 1 when one of them is broken.
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { look, xg } from '../src/game/chance.ts';
import { service } from '../src/game/choices.ts';
import { F } from '../src/game/field.ts';
import { aisle, type Run } from '../src/game/runs.ts';
import { Sim } from '../src/game/sim.ts';
import type { Pl } from '../src/game/types.ts';

const hyp = Math.hypot, FORMS = ['4-4-2', '4-3-3', '3-5-2'] as const;
type Sums = Record<string, [number, number]>;
interface Job { kind: 'calm' | 'shape'; level: number; rival: number; seed: number; games: number; forms: [string, string] }
/** what tools/runs.ts sends back, as far as it is needed here */
interface Out { sums: [Sums, Sums]; score: [number, number]; pts: [number, number]; ms: number; steps: number; games: number }
const merge = (a: Sums, b: Sums) => { for (const k in b) { const o = (a[k] ??= [0, 0]); o[0] += b[k][0]; o[1] += b[k][1]; } };

if (!isMainThread) {
  let sums: [Sums, Sums] = [{}, {}]; const add = (t: number, k: string, v: number | boolean = 1, n = 1) => { const o = (sums[t][k] ??= [0, 0]); o[0] += +v; o[1] += n; }, many = (t: number, k: string) => add(t, k + '/maç', 1, 0);
  /** one run from its first step to its last; `still` = seconds he stood there and waited, `until` = a shot up to then came out of it */
  interface Trail { p: Pl; r: Run; open: number; played: boolean; still: number; until: number; past: boolean }
  class Watch {
    runs = new Map<Run, Trail>(); after: Trail[] = []; pass: { a: Pl; b: Pl; t: number; got: number } | null = null; back: { t: number; team: number; got: boolean } | null = null; lost: { t: number; by: number } | null = null; had = -1; deep = -1; before = 0;
    look(s: Sim) {
      const b = s.ball, o = b.owner, T = s.now, play = s.phase === 'play', kicked = s.sinceKick === 0 && !!b.last && !!b.last.idx && !s.rules.direct && T !== this.before;
      if (!play) { this.runs.clear(); this.after.length = 0; this.pass = this.back = this.lost = null; this.had = this.deep = -1; return; }
      if (b.shot && b.shot.t < 1 / 40 && kicked) this.shot(s, b.shot.by); else if (kicked && b.target && b.target.team === b.last!.team) this.passed(s, b.last!, b.target); if (kicked) this.before = T;
      if (o && o.team !== this.had) { if (this.had >= 0) this.lost = { t: T, by: this.had }; this.had = o.team; this.deep = -1; this.back = null; }
      this.trails(s); if (this.back && T - this.back.t > 3.5) this.back = null; const P = this.pass; if (P && o && o !== P.b) this.pass = null; if (!o?.idx) return;
      const t = o.team, d = s.dir[t], u = b.x * d; if (u > 20 && this.deep !== t) { this.deep = t; many(t, 'son 30 metreye giriş'); } if (this.back && !this.back.got && this.back.team === t) { this.back.got = true; add(t, 'geri çıkarma arkadaşta', 1, 0); }
      if (P && o === P.b && P.got < 0) P.got = T; if (o.state !== 'move') return; if (P && P.got > 0 && T - P.got > 0.7) { this.pass = null; if (P.a.idx && !s.who(P.a) && P.a.state === 'move') { const r = s.rules.beyond(P.a) ? null : s.route(o, P.a), on = !!r && !r.air && r.m >= 0.1; add(t, 'pastan sonra: veren açık', on); add(t, 'pastan sonra: veren önde ve açık', on && (r!.x - b.x) * d > 3); } }
      if (o.ownT > 0.25 && s.tick % 12 === 0) this.scan(s, o, t, d, u);
    }
    /** five times a second: what the man on the ball could do now */
    scan(s: Sim, o: Pl, t: number, d: number, u: number) {
      const b = s.ball, foe = 1 - t, w = Math.abs(b.z), S = Math.sign(b.z) || 1, M = s.mates(t).filter((q) => q !== o && q.idx && q.state === 'move'), ways = M.map((q) => ({ q, r: s.rules.beyond(q) ? null : s.route(o, q) })).filter((x) => x.r && !x.r.air && x.r.m >= 0.1) as { q: Pl; r: ReturnType<Sim['route']> }[];
      if (w > 9 && u > -10 && u < 36) { // on the wing: a pass that takes him past the first man, and grass to go inside with it
        const past = ways.some(({ r }) => (r.x - b.x) * d > 3 && Math.abs(r.z) > 6 && r.z * S > 0), inside = aisle(s, b.x, b.z, b.x + 6 * d, b.z - S * 7, foe) > 2; add(t, 'kanatta: önüne geçene pas', past); add(t, 'kanatta: içeri yol', inside); add(t, 'kanatta: ikisi birden', past && inside);
        const R = M.find((q) => s.slot[q.id]?.run?.way === 'round' && (q.x - b.x) * d > 0); add(t, 'kanatta: bindiren önde', !!R); if (R) { const on = ways.some((x) => x.q === R); add(t, 'bindiren öne geçince: ona pas ya da içeri yol', on || inside); add(t, 'bindiren öne geçince: ikisi birden', on && inside); add(t, 'bindiren öne geçince: dıştan', R.z * S > w); }
      }
      if (u > 14 && u < 40 && w < 16) add(t, 'kale önünde: ileri ya da yana açık adam', ways.some(({ r }) => r.x * d > u - 3 && F.HX - r.x * d < 24 && Math.abs(r.z) < 15 && this.worth(s, o, r.x, r.z) > 0.12));
      if (u > 32 && w > 9) { // near the goal line: three different balls into the middle
        const line = s.rules.line(t), back = ways.filter(({ r }) => (b.x - r.x) * d > 1.5 && F.HX - r.x * d < 24 && Math.abs(r.z) < 14), near = M.some((q) => q.x * d > Math.min(38, line - 3) && q.z * S > -1 && q.z * S < 8), far = M.some((q) => q.x * d > Math.min(36, line - 3) && q.z * S <= -1 && q.z * S > -12), value = Math.max(0, ...back.map(({ r }) => this.worth(s, o, r.x, r.z)));
        add(t, 'dipte: yerden şutluk pas', ways.some(({ r }) => F.HX - r.x * d < 24 && Math.abs(r.z) < 14 && this.worth(s, o, r.x, r.z) > 0.15)); add(t, 'dipte: geri çıkarma açık', back.length > 0); add(t, 'dipte: açık geri çıkarmanın gol değeri', value); add(t, 'dipte: geri çıkarmadan iyi şut', value > 0.15); add(t, 'dipte: ön direk', near); add(t, 'dipte: arka direk', far); add(t, 'dipte: üçü birden', near && far && back.length > 0);
        add(t, 'dipte: en iyi servisin gol değeri', service(Object.create(s, { rng: { value: { range: () => 0 } } }) as Sim, o)?.worth ?? 0);
      }
      let pairs = 0; const N = M.filter((q) => !s.who(q)); for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) if (hyp(N[i].x - N[j].x, N[i].z - N[j].z) < 4) pairs++; add(t, 'üst üste: 4 m’den yakın çift', pairs); add(t, 'ofsaytta duran', N.filter((q) => s.rules.beyond(q, 0.3)).length);
      if (u > 5) { const home = (k: number) => s.mates(k).filter((q) => q.idx && q.x * d < u - 6).length; add(t, 'topun arkasında adam', home(t)); add(t, 'arkada sayı üstünlüğü yok', home(t) - home(foe) < 1); } add(t, 'koşudaki adam', M.filter((q) => s.slot[q.id]?.run).length); add(t, 'süre, sn', 0.2, 0);
    }
    /** goals to be expected from a first-time strike there, everybody where he is now */
    worth(s: Sim, by: Pl, x: number, z: number) { return xg({ ...look(Object.create(s, { ball: { value: { ...s.ball, x, z, shot: null } } }) as Sim, by), how: 'first' }); }
    trails(s: Sim) {
      const b = s.ball, o = b.owner, seen = new Set<Run>();
      for (const p of s.ps) {
        const J = s.slot[p.id], r = J?.run; if (!J || !r || p.off) continue; seen.add(r); let R = this.runs.get(r); if (!R) this.runs.set(r, (R = { p, r, open: 0, played: false, still: 0, until: 0, past: false })); if ((p.x - r.by.x) * s.dir[p.team] > 1) R.past = true; if (b.target === p && b.last !== p && b.last?.team === p.team) R.played = true;
        if (hyp(p.vx, p.vz) < 1.2 && s.now - r.at > 0.5) R.still += 1 / 60; if (o && o.team === p.team && o !== p && s.tick % 6 === 0 && !s.rules.beyond(p)) { const w = s.route(o, p); if (!w.air && w.m >= 0.1) R.open += 0.1; }
      }
      for (const [r, R] of this.runs) if (!seen.has(r)) { this.runs.delete(r); if (o === R.p && b.last === R.p) R.played = true; const k = `koşu ${r.way}`, t = R.p.team; many(t, k); add(t, `${k}: açık kaldı, sn`, R.open); add(t, `${k}: açıldı`, R.open > 0.15); add(t, `${k}: oynandı`, R.played); if (r.way === 'round') { add(t, `${k}: adamın önüne geçti`, R.past); add(t, `${k}: sürdü, sn`, s.now - r.at); } add(t, `${k}: durup bekledi, sn`, R.still); R.until = s.now + 4; this.after.push(R); }
      this.after = this.after.filter((R) => { if (s.now <= R.until && s.had === R.p.team) return true; add(R.p.team, `koşu ${R.r.way}: ardından şut`, 0); return false; });
    }
    passed(s: Sim, a: Pl, to: Pl) {
      const b = s.ball, t = a.team, d = s.dir[t], u = b.x * d; add(t, 'pas/maç', 1, 0); if (this.pass && this.pass.b === a && this.pass.a === to && s.now - this.pass.t < 4) { many(t, 'verkaç'); if ((to.tx - b.x) * d > 3) many(t, 'verkaç, dönüşü ileri'); } this.pass = { a, b: to, t: s.now, got: -1 };
      if (u > 32 && Math.abs(b.z) > 9 && b.vy < 2 && (b.x - to.tx) * d > 1 && Math.abs(to.tz) < Math.abs(b.z) - 4) { many(t, 'geri çıkarma'); this.back = { t: s.now, team: t, got: false }; }
    }
    shot(s: Sim, by: Pl) {
      const t = by.team; many(t, 'şut'); add(t, 'xG/maç', xg(look(s, by)), 0); if (this.back?.team === t) { many(t, 'geri çıkarmadan şut'); this.back = null; } if (this.lost && this.lost.by !== t && s.now - this.lost.t < 9) many(1 - t, 'kaptırınca yenen kontra şutu');
      this.after = this.after.filter((R) => { if (R.p.team !== t) return true; add(t, `koşu ${R.r.way}: ardından şut`, 1); return false; });
    }
  }
  const eyes = new WeakMap<Sim, Watch>(), step = Sim.prototype.step; Sim.prototype.step = function (this: Sim, ...a: Parameters<typeof step>) { step.apply(this, a); let w = eyes.get(this); if (!w) eyes.set(this, (w = new Watch())); w.look(this); for (const e of this.events) if (e.e === 'offside') many(e.team, 'ofsayt'); };
  await import('./runs.ts'); parentPort!.on('message', () => { parentPort!.postMessage(sums); sums = [{}, {}]; });      // its answer to the job goes out first, this one right behind it
} else {
  const started = Date.now(), N = +(process.argv[2] ?? 14), broken: string[] = []; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(what); console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(62)} ${value}`); };
  const pool = async (jobs: Job[]) => {
    const out: { o: Out; seen: [Sums, Sums] }[] = Array(jobs.length); let n = 0;
    await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, () => new Promise<void>((done, fail) => {
      const w = new Worker(new URL(import.meta.url)); let i = 0, o: Out | null = null; const go = () => { if (n >= jobs.length) { void w.terminate(); done(); } else w.postMessage(jobs[(i = n++)]); };
      w.on('error', fail); w.on('message', (r) => { if (!o) { o = r as Out; return; } out[i] = { o, seen: r as [Sums, Sums] }; o = null; go(); }); go();
    }))); return out;
  };
  const jobs: Job[] = [...[0.76, 0.95].flatMap((level) => [0, 1, 2, 3, 4].map((rival) => ({ kind: 'calm' as const, level, rival, seed: 83000 + rival * 100, games: rival === 2 ? 2 * N : N, forms: ['4-4-2', '4-4-2'] as [string, string] }))), ...FORMS.flatMap((a, i) => FORMS.map((c, k) => ({ kind: 'shape' as const, level: 0.76, rival: 0, seed: 91000 + i * 300 + k * 100, games: N, forms: [a, c] as [string, string] })))], res = await pool(jobs);
  /** what tools/runs.ts and tools/wing.ts ask for in their own matches, here from these */
  const HOUSE = ['açık pas', 'öne açık pas', 'hiç açık pas yok', 'aynı noktaya giden çift', 'kanatta: ceza yayındaki adam açık', 'kanatta: ön direk', 'kanatta: arka direk', 'kanatta: geriye açık çıkarma', 'koşunun sonunda pas açık ya da 4 m boşluk', 'koşarken geri dönme/dk', '_dk'];
  /** one column of the table: the sides of the matches that belong to it */
  interface Col { name: string; seen: Sums; games: number; goals: [number, number]; pts: number }
  const col = (name: string, which: (j: Job, t: 0 | 1) => boolean): Col => { const C: Col = { name, seen: {}, games: 0, goals: [0, 0], pts: 0 }; res.forEach(({ o, seen }, i) => { for (const t of [0, 1] as const) if (which(jobs[i], t)) { merge(C.seen, seen[t]); if (o.sums) for (const k in o.sums[t]) if (HOUSE.includes(k)) merge(C.seen, { ['ev: ' + k]: o.sums[t][k] }); C.games += o.games; C.goals[0] += o.score[t]; C.goals[1] += o.score[1 - t]; C.pts += o.pts[t]; } }); return C; };
  const calm = (level: number, side: 0 | 1) => (j: Job, t: number) => j.kind === 'calm' && j.level === level && t === side, cols = [col('ORTA biz', calm(0.76, 0)), col('ORTA cpu', calm(0.76, 1)), col('ZOR biz', calm(0.95, 0)), col('ZOR cpu', calm(0.95, 1)), col('RONİN’e', (j, t) => j.kind === 'calm' && j.rival === 2 && !t), ...FORMS.map((f) => col(f, (j, t) => j.kind === 'shape' && j.forms[t] === f))];
  const val = (C: Col, k: string) => { const v = C.seen[k]; return !v ? 0 : k.endsWith('/maç') ? v[0] / C.games : k === 'süre, sn' || !v[1] ? v[0] / C.games : v[0] / v[1]; }, line = (k: string, v: string[]) => console.log('  ' + k.padEnd(44) + v.map((x) => x.padStart(10)).join(''));
  console.log(`Topsuz oyuncular, ${cols.map((C) => `${C.name.trim()} ${C.games}`).join(', ')} maç`); line('', cols.map((C) => C.name)); for (const k of [...new Set(cols.flatMap((C) => Object.keys(C.seen)))].sort((a, b) => a.localeCompare(b, 'tr'))) line(k, cols.map((C) => val(C, k).toFixed(2)));
  line('gol', cols.map((C) => C.goals.map((g) => (g / C.games).toFixed(2)).join('-'))); line('puan payı', cols.map((C) => (C.pts / C.games).toFixed(2))); const cost = (1000 * res.reduce((n, { o }) => n + o.ms, 0)) / res.reduce((n, { o }) => n + o.steps, 0); console.log(`  bir adım, bakan gözle birlikte ${cost.toFixed(0)} µs`);
  // the two columns of a weaker computer are only shown: how little it makes of all this is part of the difficulty
  const [ORTA, , ZOR, , RONIN] = cols, us = [ORTA, ZOR, RONIN], all = [...us, ...cols.slice(5)], show = (C: Col[], k: string) => C.map((c) => val(c, k).toFixed(2)).join(' / '), low = (what: string, C: Col[], k: string, m: number) => check(what, Math.min(...C.map((c) => val(c, k))) >= m, `${show(C, k)}, en az ${m}`), high = (what: string, C: Col[], k: string, m: number) => check(what, Math.max(...C.map((c) => val(c, k))) <= m, `${show(C, k)}, en çok ${m}`); console.log();
  low('bindiren, topu taşıyanın gerçekten önüne geçer', all, 'koşu round: adamın önüne geçti', 0.55); low('öne geçince ya ona pas ya da içeri yol var', all, 'bindiren öne geçince: ona pas ya da içeri yol', 0.65); high('bindirme seyrektir', all, 'koşu round/maç', 12); high('bindiren durup beklemez, sn', all, 'koşu round: durup bekledi, sn', 0.3);
  low('dipte ön direk', us, 'dipte: ön direk', 0.75); low('dipte arka direk', us, 'dipte: arka direk', 0.75); low('dipte yerden şutluk pas', us, 'dipte: yerden şutluk pas', 0.14); low('ceza yayındaki adam açık', us, 'ev: kanatta: ceza yayındaki adam açık', 0.65); low('pası veren yeniden açık', all, 'pastan sonra: veren açık', 0.6);
  high('ofsayt bayrağı seyrek', all, 'ofsayt/maç', 0.7); high('ofsaytta beklemezler', all, 'ofsaytta duran', 0.2); high('üst üste binmezler', all, 'üst üste: 4 m’den yakın çift', 0.65); low('arkada adam kalır', all, 'topun arkasında adam', 3.4); high('kaptırınca yenen kontra', us, 'kaptırınca yenen kontra şutu/maç', 1.9);
  console.log(`\n${broken.length ? `${broken.length} SORUN: ${broken.join(', ')}` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken.length) process.exitCode = 1;
}
