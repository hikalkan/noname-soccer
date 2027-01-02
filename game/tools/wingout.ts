// node tools/wingout.ts [matches per rival] - somebody of the computer is shut in on the wing: what do he and the next two men do with the ball, and where is it lost within eight seconds?
// Whole matches of the computer against itself, with src/game/switchplay.ts and without it, on other seeds than tools/switchplay.ts. It only shows where the ball goes, the limits are checked over there.
import { registerHooks } from 'node:module';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { Sim as Match } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, SPAN = 8, hyp = Math.hypot;
type Sums = Record<string, [number, number]>;
interface Job { rival: number; seed: number; games: number }
/** One time somebody was shut in: every kick of his side after it, and how many others of his own have had the ball since. `kicked` = the last thing they did was a kick */
interface Case { t: number; at: number; side: number; chain: string[]; last: Pl; men: number; kicked: boolean; half: boolean }
const merge = (a: Sums, b: Sums) => { for (const k in b) { const o = (a[k] ??= [0, 0]); o[0] += b[k][0]; o[1] += b[k][1]; } };

if (!isMainThread) {
  const old = workerData as boolean, real = new URL('../src/game/switchplay.ts?real', import.meta.url).href;
  const BEFORE = 'export const outlet = () => null, onward = () => null, away = () => null, returns = () => 0, runsOn = () => false, opens = () => ({ side: 0, runs: false });';
  /** the real one, and a note of who has just decided to play it */
  const NOTED = `import * as R from '${real}'; const why = (globalThis.why = new Map()), note = (k, f) => (S, p, ...a) => { const r = f(S, p, ...a); if (r) why.set(p, [k, S.now]); return r; }; export const { away, returns, runsOn, opens } = R, outlet = note('arkaya', R.outlet), onward = note('açığa', R.onward);`;
  registerHooks({ resolve: (name, from, next) => (name === './switchplay.ts' ? { url: 'data:text/javascript,' + encodeURIComponent(old ? BEFORE : NOTED), shortCircuit: true } : next(name, from)) });
  const { Sim } = await import('../src/game/sim.ts'), { aisle } = await import('../src/game/runs.ts'), why = ((globalThis as unknown as { why?: Map<Pl, [string, number]> }).why ??= new Map());

  /** the same picture as in tools/switchplay.ts: five of them round him on his side, one of them near, and nobody he could play forward to */
  const shutIn = (s: Match, p: Pl) => {
    const foe = 1 - p.team, d = s.dir[p.team], u = p.x * d, side = Math.sign(p.z), w = Math.abs(p.z); if (w < 11 || u < -32 || u > 22 || p.ownT < 0.25) return false;
    const round = s.mates(foe).filter((f) => f.idx && f.z * side > w - 17 && Math.abs(f.x - p.x) < 17); if (round.length < 5 || !round.some((f) => (f.x - p.x) * d > -1.5 && hyp(f.x - p.x, f.z - p.z) < 6)) return false;
    return !s.mates(p.team).some((q) => { const D = hyp(q.x - p.x, q.z - p.z); return q !== p && q.idx && q.state === 'move' && (q.x - p.x) * d > 3 && D > 4.5 && D < 24 && !s.rules.beyond(q) && s.space(q.x, q.z, foe) > 2.4 && aisle(s, p.x, p.z, q.x, q.z, foe) > 1.7; });
  };
  const play = (j: Job) => {
    const sums: Sums = {}, add = (k: string, v: number | boolean = 1, n = 1) => { const o = (sums[k] ??= [0, 0]); o[0] += +v; o[1] += n; };
    for (let g = 0; g < j.games; g++) {
      const s = new Sim({ half: 110, difficulty: 0.76, seed: j.seed + g, human: false, style: STYLES[j.rival], formations: ['4-4-2', '4-4-2'] }, [0.8, 0.8]), I = newInput(); s.setPhase('kickoff');
      let c: Case | null = null, quiet = -9, back: string[] = [], noted = 0;
      /** `lost` = how, '' = they still have it */
      const end = (k: Case, lost: string) => {
        const chain = k.chain.slice(0, 3), first = chain[0] ?? 'taşıdı'; add('maç|sıkışık'); add('hepsi|kaptırdı', !!lost); add('hepsi|öbür yarıya çıktı', k.half); add(`ilk iş|${first}`, !!lost); if (first === 'arkaya') add(`sonra|${chain[1] ?? 'taşıdı'}`, !!lost);
        if (lost) { add(`nerede|${k.men + 1}. adam, ${lost}`); add(`zincir|${[...chain, lost].join(' > ')}`); } c = null; quiet = s.now + 1;
      };
      for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) {
        s.step(DT, I); const b = s.ball, o = b.owner, now: Case | null = c, play = s.phase === 'play';
        for (const e of s.events.splice(0)) {
          if (e.e !== 'kick' || !e.p.idx) continue; const p = e.p, to = b.target, d = s.dir[p.team], told = why.get(p); why.delete(p);
          // `tx` is where a ball along the grass is meant to be met. Through the air it is only known at the next look at the ball: until then it is still the place of his last run, so there it is the man himself
          const u = to ? ((e.kind === 'pass' || e.kind === 'through' ? to.tx : to.x) - p.x) * d : 0, way = b.shot ? 'şut' : !to ? 'boşa' : told && s.now - told[1] < 0.8 ? told[0] + (e.kind === 'lob' ? ', havadan' : '') : e.kind === 'cross' ? 'orta' : e.kind === 'lob' ? 'uzun' : u < -4 ? 'geri' : u < 3 ? 'yana' : 'ileri';
          if (now && p.team === now.t) { now.chain.push(way); now.kicked = true; } if (!to?.idx || !['pass', 'through', 'lob'].includes(e.kind)) continue; add('maç|pas'); add('hepsi|geri pas payı', u < -4);
          back = u < -4 ? [...back, way] : []; if (back.length === 3) { add('maç|üst üste üç geri'); add(`üç geri|${back.join(' > ')}`); } noted = (to.tx - p.x) * d < -4 ? noted + 1 : 0; if (noted === 3) add('maç|üst üste üç geri, switchplay.ts’in saydığı gibi');
        }
        if (!play) { back = []; noted = 0; }
        if (now) {
          if (o?.team === now.t) { if (o !== now.last) { now.last = o; now.men++; } now.kicked = false; if (o.z * now.side < -2) now.half = true; }
          if ((o ? o.team : play ? now.t : s.set?.team ?? now.t) !== now.t) end(now, b.shot || now.chain.at(-1) === 'şut' ? 'şuttan sonra' : now.kicked ? 'pası kesildi' : 'ayağından alındı'); else if (!play || s.now - now.at > SPAN) end(now, '');
        } else if (o?.idx && play && s.tick % 6 === 0 && s.now > quiet && o.state === 'move' && shutIn(s, o)) c = { t: o.team, at: s.now, side: Math.sign(o.z), chain: [], last: o, men: 0, kicked: false, half: false };
        if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
      }
      add('maç|şut', s.stats.shots[0] + s.stats.shots[1]); add('maç|gol', s.score[0] + s.score[1]);
    }
    return sums;
  };
  parentPort!.on('message', (j: Job) => parentPort!.postMessage(play(j)));
} else {
  const N = +(process.argv[2] ?? 60), started = Date.now(), jobs: Job[] = [0, 1, 2, 3, 4].flatMap((rival) => Array.from({ length: Math.ceil(N / 4) }, (_, i) => ({ rival, seed: 64000 + rival * 1000 + i * 4, games: 4 }))), games = jobs.length * 4;
  const run = async (old: boolean) => {
    const T: Sums = {}; let n = 0; await Promise.all(Array.from({ length: Math.max(1, Math.min(10, availableParallelism() - 2, jobs.length)) }, () => new Promise<void>((done, fail) => {
      const w = new Worker(new URL(import.meta.url), { workerData: old }), go = () => { if (n >= jobs.length) { void w.terminate(); done(); } else w.postMessage(jobs[n++]); }; w.on('error', fail); w.on('message', (r: Sums) => { merge(T, r); go(); }); go();
    }))); return T;
  };
  const was = await run(true), is = await run(false), keys = [...new Set([...Object.keys(was), ...Object.keys(is)])], count = (k: string) => (is[k]?.[1] ?? 0) + (was[k]?.[1] ?? 0);
  console.log(`${games}'er maç, eski > yeni`);
  for (const [group, title, rate] of [['maç', 'maç başına', false], ['hepsi', `sıkışınca ${SPAN} sn içinde: oran (kaç kez)`, true], ['ilk iş', 'sıkışan ne yaptı: kaptırma oranı (kaç kez)', true], ['sonra', 'arkaya oynadıysa sonraki adam ne yaptı: kaptırma oranı (kaç kez)', true], ['nerede', 'kimde ve nasıl kaybedildi, maç başına', false], ['zincir', 'kaybedilen zincirler, maç başına', false], ['üç geri', 'üst üste üç geri pas, maç başına', false]] as const) {
    const text = (T: Sums, k: string) => { const o = T[k] ?? [0, 0]; return rate ? `${o[1] ? (o[0] / o[1]).toFixed(3) : '-'} (${o[1]})` : (o[0] / games).toFixed(2); };
    console.log(title); for (const k of keys.filter((k) => k.startsWith(group + '|')).sort((a, b) => count(b) - count(a)).slice(0, 12)) console.log('  ' + k.slice(group.length + 1).padEnd(52) + `${text(was, k)} > ${text(is, k)}`);
  }
  console.log(`${((Date.now() - started) / 1000).toFixed(0)} s`);
}
