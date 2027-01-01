// node tools/wing.ts - somebody has taken the ball down the wing: who is there for him?
// The person at the keyboard is the one of tools/runs.ts, let loose on other seeds: this file loads it into its workers and looks on after every step.
// 1. the ball is out wide near their goal: a man at the far post and one at the near post, apart from each other, from the first moment on, on both wings and in both directions; a free man for the ball back
// 2. one-twos on the wing: whoever has played it inside gets it back
// 3. what the same matches say about everything else, and how the three formations do against each other
// Every limit is checked; the exit code is 1 when one of them is broken.
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { Sim } from '../src/game/sim.ts';
import type { Pl } from '../src/game/types.ts';

const hyp = Math.hypot, PERSON = 0;
type Sums = Record<string, [number, number]>;
interface Job { kind: 'fan' | 'calm' | 'duel'; level: number; rival: number; seed: number; games: number; forms: [string, string] }
/** what tools/runs.ts sends back, as far as it is needed here */
interface Out { sums: [Sums, Sums]; score: [number, number]; pts: [number, number]; games: number }
const merge = (a: Sums, b: Sums) => { for (const k in b) { const o = (a[k] ??= [0, 0]); o[0] += b[k][0]; o[1] += b[k][1]; } };

if (!isMainThread) {
  let sums: Sums = {}; const add = (k: string, v: number | boolean = 1, n = 1) => { const o = (sums[k] ??= [0, 0]); o[0] += +v; o[1] += n; };
  /** one match: since when the ball is out there, and the last pass that was played on the wing */
  class Watch {
    since = -1; seen = -1; wing: { from: Pl; to: Pl; t: number; x: number } | null = null;
    look(s: Sim) {
      const b = s.ball, o = b.owner, t = PERSON, d = s.dir[t], u = b.x * d, w = Math.abs(b.z), S = Math.sign(b.z); if (s.phase !== 'play' || (o?.team ?? b.lastTeam) !== t) { this.since = -1; this.wing = null; return; }
      if (s.sinceKick === 0 && b.target && b.last && b.target.team === t && b.target !== b.last && s.now !== this.seen) { // a pass has just left the boot
        this.seen = s.now; const P = this.wing, a = b.last, out = u > 5 && w > 13;
        if (P && P.to === a && P.from === b.target && s.now - P.t < 4) { add('kanatta verkaç/maç', 1, 0); add('kanatta verkaç, ileri metre', (b.target.tx - P.x) * d); this.wing = null; } else this.wing = out ? { from: a, to: b.target, t: s.now, x: b.x } : null;
      }
      if (u < 33 || w < 14) { this.since = -1; return; } if (this.since < 0) { this.since = s.now; add('kanattan iniş/maç', 1, 0); }
      if (!o?.idx || o.state !== 'move' || o.ownT < 0.25 || s.tick % 12) return;
      const L = s.rules.line(t), M = s.mates(t).filter((q) => q !== o && q.idx && !s.who(q) && q.state === 'move'), far = M.filter((q) => q.x * d > Math.min(36, L - 3) && q.z * S <= -1 && q.z * S > -12), near = M.filter((q) => q.x * d > Math.min(38, L - 3) && q.z * S > -1 && q.z * S < 8), there = far.length > 0;
      add('arka direk', there); if (s.now - this.since < 0.5) add('arka direk, ilk yarım saniye', there); add(`arka direk, ${b.z > 0 ? 'kamera yanı' : 'karşı yan'}`, there); add(`arka direk, ${d > 0 ? 'sağa' : 'sola'} hücum`, there); add('arka direk, gerçekten arkada', far.some((q) => q.z * S <= -3.5)); add('ön direk', near.length > 0);
      if (there) add('arka direkteki adamın çevresi, metre', Math.max(...far.map((q) => s.space(q.x, q.z, 1 - t)))); if (there && near.length) add('iki direk arası, metre', Math.max(...far.flatMap((q) => near.map((p) => hyp(p.x - q.x, p.z - q.z)))));
      const back = M.filter((q) => { if (s.rules.beyond(q)) return false; const r = s.route(o, q); return !r.air && r.m >= 0.1 && r.x * d < u - 1; }); add('geriye pas', back.length > 0); add('geriye pas, 6 m içeri', back.some((q) => (b.z - q.z) * S > 6));
    }
  }
  const eyes = new WeakMap<Sim, Watch>(), step = Sim.prototype.step; Sim.prototype.step = function (this: Sim, ...a: Parameters<typeof step>) { step.apply(this, a); let w = eyes.get(this); if (!w) eyes.set(this, (w = new Watch())); w.look(this); };
  await import('./runs.ts'); parentPort!.on('message', () => { parentPort!.postMessage(sums); sums = {}; });      // its answer to the job goes out first, this one right behind it
} else {
  const started = Date.now(), HANDS: [Job['kind'], number, string][] = [['fan', 0.45, 'KOLAY'], ['fan', 0.76, 'ORTA'], ['fan', 0.95, 'ZOR'], ['calm', 0.76, 'sabırlı']], SEEDS = [31000, 52000], broken: string[] = [];
  const check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(what); console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(56)} ${value}`); };
  const pool = async (jobs: Job[]) => {
    const out: { o: Out; seen: Sums }[] = Array(jobs.length); let n = 0;
    await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, () => new Promise<void>((done, fail) => {
      const w = new Worker(new URL(import.meta.url)); let i = 0, o: Out | null = null; const go = () => { if (n >= jobs.length) { void w.terminate(); done(); } else w.postMessage(jobs[(i = n++)]); };
      w.on('error', fail); w.on('message', (r) => { if (!o) { o = r as Out; return; } out[i] = { o, seen: r as Sums }; o = null; go(); }); go();
    }))); return out;
  };
  const jobs: Job[] = HANDS.flatMap(([kind, level]) => [1, 2, 3, 4].flatMap((rival) => SEEDS.map((seed) => ({ kind, level, rival, seed: seed + rival * 100, games: 12, forms: ['4-4-2', '4-4-2'] as [string, string] })))), res = await pool(jobs);
  const by = HANDS.map(([kind, level]) => { const us: Sums = {}, them: Sums = {}, score = [0, 0]; let pts = 0, games = 0; res.forEach(({ o, seen }, i) => { if (jobs[i].kind !== kind || jobs[i].level !== level) return; merge(us, seen); merge(us, o.sums[0]); merge(them, o.sums[1]); score[0] += o.score[0]; score[1] += o.score[1]; pts += o.pts[0]; games += o.games; }); return { us, them, score, pts, games }; });
  const val = (o: Sums, k: string, games: number) => (!o[k] ? 0 : k.endsWith('/maç') ? o[k][0] / games : o[k][0] / (o[k][1] || 1)), us = (k: string) => by.map((T) => val(T.us, k, T.games)), show = (v: number[]) => v.map((x) => x.toFixed(2)).join(' / ');
  const low = (k: string, m: number, what = k) => check(what, Math.min(...us(k)) >= m, `${show(us(k))}, en az ${m}`), high = (k: string, m: number, what = k) => check(what, Math.max(...us(k)) <= m, `${show(us(k))}, en çok ${m}`);
  console.log(`1. Top kanatta, kaleye yakın (${by[0].games}'şer maç: ${HANDS.map((h) => h[2]).join(' / ')})`);
  low('arka direk', 0.8); low('arka direk, gerçekten arkada', 0.78); low('arka direk, ilk yarım saniye', 0.7); for (const k of ['kamera yanı', 'karşı yan', 'sağa hücum', 'sola hücum']) low(`arka direk, ${k}`, 0.77); low('arka direkteki adamın çevresi, metre', 3.5);
  low('ön direk', 0.78); low('iki direk arası, metre', 8); low('kanatta: ceza yayındaki adam açık', 0.65); low('geriye pas', 0.85); low('geriye pas, 6 m içeri', 0.6);
  console.log('2. Verkaç'); low('kanatta verkaç/maç', 2.5); low('kanatta verkaç, ileri metre', 2); low('verkaç dönüşü, istenerek/maç', 5); low('verkaç, kazanılan metre', 4);
  console.log('3. Oyunun geri kalanı'); low('açık pas', 3.1); low('pas istenen adama gitti', 0.74); low('pastan sonra veren yine açık', 0.75); high('aynı noktaya giden çift', 0.22); high('ofsaytta duran', 0.2); low('topun arkasında adam', 3.4); high('kaptırınca yenen kontra şutu/maç', 1.2);
  console.log(`  bilgi: şut ${show(us('şut/maç'))}, rakip şut ${show(by.map((T) => val(T.them, 'şut/maç', T.games)))}, gol ${by.map((T) => T.score.map((v) => (v / T.games).toFixed(2)).join('-')).join(' / ')}, puan payı ${show(by.map((T) => T.pts / T.games))}, kanattan iniş ${show(us('kanattan iniş/maç'))}`);
  const F = ['4-4-2', '4-3-3', '3-5-2'], duels = [[0, 1], [0, 2], [1, 2]].map(([a, b]) => ({ a: F[a], b: F[b], pts: 0, games: 0 })), D = duels.flatMap((m) => [0, 1].flatMap((side) => SEEDS.flatMap((seed) => [0, 60].map((more) => ({ m, side, job: { kind: 'duel', level: 0.76, rival: 0, seed: seed + more, games: 30, forms: side ? [m.b, m.a] : [m.a, m.b] } as Job })))));
  (await pool(D.map((x) => x.job))).forEach(({ o }, i) => { D[i].m.pts += o.pts[D[i].side]; D[i].m.games += o.games; }); check('hiçbir diziliş tek doğru değil', duels.every((m) => m.pts / m.games > 0.38 && m.pts / m.games < 0.62), duels.map((m) => `${m.a}, ${m.b}: ${(m.pts / m.games).toFixed(2)}`).join('   '));
  console.log(`\n${broken.length ? `${broken.length} SORUN: ${broken.join(', ')}` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken.length) process.exitCode = 1;
}
