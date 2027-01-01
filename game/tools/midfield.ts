// node tools/midfield.ts [matches per rival] - is ORTA a contest for good hands, and where does it come from? Without a number only the regular on ORTA, for a quick look
// The hands and the matches are those of tools/levels.ts, played by its own code in the workers. This file only plays more of them and looks at how the attacks of the person end:
// a cell of levels.ts is 56 matches, good for 6 points either way, and that is too coarse to see what a defence is worth.
// 1. points, goals and shots of every row
// 2. how the person gets to his shots: from how far, with how many between him and the goal, how long he had been running with the ball
// A take is the same rivals and seeds with the level moved by a hair: too little for anything to be harder, enough for every match to go its own way.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { Sim } from '../src/game/sim.ts';

type Tally = Record<string, number>;
interface Job { who: string; level: number; rival: number; games: number }
interface Row { n: number; w: number; d: number; l: number; sum: Tally }
const hyp = Math.hypot;

// ------------------------------------------------------------------ in the worker: levels.ts plays, this looks on
async function look() {
  let T: Tally = {}; const add = (k: string, v = 1) => { T[k] = (T[k] ?? 0) + v; }, step = Sim.prototype.step;
  /** the run of the man with the ball, and the shot that is in the air */ interface Watch { id: number; x: number; from: number; shots: number; shot: string; goals: number }
  const seen = new WeakMap<Sim, Watch>();
  Sim.prototype.step = function (this: Sim, dt, input) {
    step.call(this, dt, input); let w = seen.get(this); if (!w) seen.set(this, (w = { id: -1, x: 0, from: 0, shots: 0, shot: '', goals: 0 })); const b = this.ball, o = b.owner, d = this.dir[0];
    if (o && o.team === 0 && o.idx && this.phase === 'play') {
      if (o.id !== w.id) { w.id = o.id; w.x = o.x * d; } add('own', dt); const near = this.space(o.x, o.z, 1); if (near > 3.5) add('free', dt); if (near < 1.8) add('tight', dt);
      const ahead = this.mates(1).filter((q) => q.idx && q.state !== 'down' && (q.x - o.x) * d > 0).length; if (o.x * d > 15) { add('deep', dt); add('behind', ahead * dt); }
    } else if (o) { if (w.id >= 0 && o.team) add('lost'); w.id = -1; }
    if (this.stats.shots[0] > w.shots) {
      w.shots = this.stats.shots[0]; const p = this.lastShot!.by, gx = this.goalX(0), dist = hyp(gx - p.x, p.z), men = this.mates(1).filter((q) => q.idx && q.state !== 'down' && (q.x - p.x) * d > 0 && Math.abs(q.z - p.z * (1 - (q.x - p.x) / (gx - p.x || 1))) < 3).length, run = p.x * d - w.x, long = p.id === w.id && run > 14;
      const near = this.space(p.x, p.z, 1), kinds = [dist < 14 ? 'near' : 'far', men ? 'covered' : 'open', long ? 'solo' : 'team', near < 1.6 ? 'pressed' : 'unpressed']; add('shots'); add('dist', dist); add('run', Math.max(0, run)); for (const k of kinds) add(`s:${k}`); w.shot = kinds.join();
    }
    if (this.score[0] > w.goals) { w.goals = this.score[0]; for (const k of w.shot.split(',')) add(`g:${k}`); }
  };
  parentPort!.on('message', () => { T = {}; }); await import('./levels.ts'); parentPort!.on('message', () => parentPort!.postMessage(T));
}

// ------------------------------------------------------------------ rows
interface Line { name: string; who: string; level: number; takes: number }
const ORTA = 0.76, ZOR = 0.95, lines: Line[] = [
  { name: 'ORTA alışmış', who: 'alışmış', level: ORTA, takes: 4 }, { name: 'ORTA ilk akşam', who: 'ilk akşam', level: ORTA, takes: 2 }, { name: 'ORTA ilk akşam, E', who: 'ilk akşam, E', level: ORTA, takes: 2 },
  { name: 'ORTA usta çalım', who: 'usta çalım', level: ORTA, takes: 1 }, { name: 'ORTA Q asılan', who: 'Q asılan', level: ORTA, takes: 1 }, { name: 'ORTA bot Q yok', who: 'bot Q yok', level: ORTA, takes: 2 }, { name: 'ORTA bot Q .04', who: 'bot Q .04', level: ORTA, takes: 2 }, { name: 'ORTA bot Q .12', who: 'bot Q .12', level: ORTA, takes: 2 },
  { name: 'ZOR usta pas', who: 'usta pas', level: ZOR, takes: 2 }, { name: 'ZOR usta çalım', who: 'usta çalım', level: ZOR, takes: 2 }, { name: 'ZOR bot Q yok', who: 'bot Q yok', level: ZOR, takes: 1 }, { name: 'ZOR bot Q .04', who: 'bot Q .04', level: ZOR, takes: 1 }, { name: 'ZOR bot Q .12', who: 'bot Q .12', level: ZOR, takes: 1 },
];
const HAIR = 1e-7;

if (!isMainThread) await look();
else {
  const started = Date.now(), games = +(process.argv[2] ?? 0), pc = (x: number) => `%${(100 * x).toFixed(1)}`, only = games ? lines : lines.filter((l) => l.who === 'alışmış'), n = games || 14;
  const jobs = only.flatMap((line) => Array.from({ length: line.takes }, (_, k) => [1, 2, 3, 4].map((rival) => ({ line, job: { who: line.who, level: line.level + (k + 1) * HAIR /* none of them is a match levels.ts has already played */, rival, games: n } as Job }))).flat()), rows = new Map<Line, Row>(), looks = new Map<Line, Tally>();
  const into = (a: Tally, b: Tally) => { for (const k in b) a[k] = (a[k] ?? 0) + b[k]; return a; };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, jobs.length, availableParallelism() - 2)) }, () => new Promise<void>((done, fail) => {
    const w = new Worker(new URL(import.meta.url)); let at: (typeof jobs)[number], row: Row | null = null; const go = () => { const q = jobs.shift(); if (!q) { void w.terminate(); done(); } else w.postMessage((at = q).job); }; w.on('error', fail);
    w.on('message', (m: Row | Tally) => { if (!row) { row = m as Row; return; } const r = rows.get(at.line); if (!r) rows.set(at.line, row); else { r.n += row.n; r.w += row.w; r.d += row.d; r.l += row.l; into(r.sum, row.sum); } looks.set(at.line, into(looks.get(at.line) ?? {}, m as Tally)); row = null; go(); }); go();
  })));
  const points = (r: Row) => (r.w + r.d / 2) / r.n, sure = (r: Row) => Math.sqrt(Math.max(0, (r.w + r.d / 4) / r.n - points(r) ** 2) / r.n), of = (name: string) => rows.get(lines.find((l) => l.name === name)!)!;
  console.log('1. Sonuçlar'); for (const l of only) { const r = rows.get(l)!, a = (k: string, f = 2) => ((r.sum[k] ?? 0) / r.n).toFixed(f); console.log(`  ${l.name.padEnd(18)} ${`${r.w}G ${r.d}B ${r.l}M`.padEnd(14)} puan ${pc(points(r)).padEnd(6)} ± ${(100 * sure(r)).toFixed(1)}   gol ${a('gf')}-${a('ga')}   şut ${a('sf', 1)}-${a('sa', 1)}   pas ${pc((r.sum.ok ?? 0) / (r.sum.pass || 1))}   top ${pc((r.sum.poss ?? 0) / r.n)}   çalım ${a('beat0', 1)}/${a('trick0', 1)}`); }
  console.log('\n2. Şuta nasıl gidiyor (pay, ayraçta o şutların gole dönmesi)'); for (const l of only) { const t = looks.get(l)!, s = t.shots || 1, k = (x: string) => `${pc((t[`s:${x}`] ?? 0) / s)} (${pc((t[`g:${x}`] ?? 0) / (t[`s:${x}`] || 1))})`; console.log(`  ${l.name.padEnd(18)} ${(t.dist / s).toFixed(1)} m   14 m içi ${k('near')}   önü açık ${k('open')}   tek başına ${k('solo')}   baskı altında ${k('pressed')}   topla: rahat ${pc(t.free / t.own)}, sıkışık ${pc(t.tight / t.own)}, son bölgede önünde ${(t.behind / t.deep).toFixed(1)} kişi, maçta ${(t.lost / rows.get(l)!.n).toFixed(1)} kayıp`); }
  let broken = 0; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(58)} ${value}`); }, m = points(of('ORTA alışmış')), z = games ? (points(of('ZOR usta pas')) + points(of('ZOR usta çalım'))) / 2 : 0;
  console.log('\n3. Sınırlar'); check('ORTA alışmış oyuncuyla çekişmeli, yine onun lehine', m > 0.65 && m < 0.75, pc(m)); if (games) check('ZOR ustalarla başa baş', z > 0.4 && z < 0.55, pc(z));
  if (games) for (const L of ['ORTA', 'ZOR']) { const w = ['yok', '.04', '.12'].map((q) => of(`${L} bot Q ${q}`)).map((r) => r.w / r.n); check(`${L}: Q'ya asılan bot seçerek oynayandan iyi değil`, w[2] < Math.max(w[0], w[1]) + 0.08, w.map(pc).join(' / ')); }
  if (games) check("ORTA: Q'ya asılan el doğru anı bekleyenden iyi değil", points(of('ORTA Q asılan')) < points(of('ORTA usta çalım')) + 0.05, `${pc(points(of('ORTA Q asılan')))} / ${pc(points(of('ORTA usta çalım')))}`);
  console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken) process.exitCode = 1;
}
