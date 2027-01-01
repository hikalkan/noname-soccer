// node tools/tactics.ts [matches per rival, 14] [root of the copy before, ../base] - does ORTA make something of somebody who runs at it flat out (src/game/tactics.ts), and does nobody notice it who must not?
// 1. the rule alone, in single pictures: who sets it off and who does not, how far it goes (never past ZOR), and what slow passes, a strike and an open place are worth
// 2. pictures in motion with somebody at the keys, towards both ends and on both wings, from the same seeds in the game of the other copy and in this one. Whoever closes down at a jog has to meet the other copy step by step
// 3. whole matches with the hands and the seeds of tools/levels.ts, played by its own code in the workers: ORTA before and now, and what becomes of the balls the computer wins. KOLAY and ZOR have to be the other copy step by step
// 4. the same for two people against each other, two on the same side and the computer against itself
// Only the src folder of the copy before is read. Everything printed is also written to art/cache/qa/tactics.log. Every limit is checked; the exit code is 1 when one of them is broken.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMainThread, MessageChannel, type MessagePort, parentPort, Worker, workerData } from 'node:worker_threads';
import type { Side } from '../src/game/people.ts';
import type { Seen } from '../src/game/sight.ts';
import type { Config, Sim } from '../src/game/sim.ts';
import type { BtnName, Input, Pl } from '../src/game/types.ts';

const DT = 1 / 60, KOLAY = 0.45, ORTA = 0.76, ZOR = 0.95, hyp = Math.hypot, HERE = new URL('../src/', import.meta.url).href;
/** `base` = the root of the copy whose src is played instead of ours, null = ours */
interface Setup { role: 'hands' | 'scenes'; base: string | null }
/** a job and an answer of tools/levels.ts */
interface Job { who: string; level: number; rival: number; games: number }
interface Row { n: number; w: number; d: number; l: number; sum: Record<string, number> }
/** What this one sees of the same matches. `print` = another number as soon as one step goes another way. Balls the computer has won in open play: how many, how many of them it still had three seconds later without a break, metres up the pitch by then,
 *  and shots before it lost them again. `held` = steps it had the ball, `chased` = how much of tactics.ts was at work in them, summed up */
interface Look { print: number; wins: number; kept: number; up: number; shots: number; held: number; chased: number }

// ------------------------------------------------------------------ pictures in motion
/** up the pitch the way the side with the ball attacks, across it, pace up the pitch and across */
type Spot = [number, number, number?, number?];
/** `us` = the side of the person, `cpu` = the other one, by the number of the man in 4-4-2. The person is number 9 of his side. `has` = who has the ball, `sprint` = he holds the key down, and at the ball the challenge button as well */
interface Picture { title: string; us: Record<number, Spot>; cpu: Record<number, Spot>; has: 'us' | 'cpu'; sprint: boolean }
/** he has left the first man behind and runs up to strike it, the last ones wait in front of the goal */
const RUNS: Picture = {
  title: 'ilk adamı geçmiş, vurmaya koşuyor', has: 'us', sprint: true, us: { 0: [-47, 0], 9: [20, 1, 7.5, 0], 10: [30, -15, 2, 0], 7: [10, 12, 3, 0] },
  cpu: { 0: [48.5, 0], 6: [17.5, 2.4, 6.5, 0], 7: [20, -8, 5, 1], 2: [36, 1, 2, 0], 3: [37, -8, 2, 0], 4: [33.5, -14, 2, 0] },
};
/** the computer has just won it, and somebody sprints at him */
const CHASED: Picture = {
  title: 'topu yeni kazandı, üstüne depar atan var', has: 'cpu', sprint: true, us: { 0: [48.5, 0], 9: [-1, 4, -7.5, -0.5], 10: [-24, -9], 5: [2, 11], 6: [6, 0], 7: [9, -10], 8: [-20, -16], 2: [24, 5], 3: [24, -6], 1: [21, 17], 4: [22, -18] },
  cpu: { 0: [-47, 0], 6: [-10, 3, 2, 0], 7: [-13, -6, 3, 0], 5: [-6, 19, 5, 0], 8: [-6, -18, 5, 0], 9: [17, 1, 3, 0], 10: [15, -9, 3, 0], 2: [-26, 5], 3: [-26, -5] },
};
const PICTURES = {
  runs: RUNS, walks: { ...RUNS, title: 'aynısı, koşmadan', sprint: false, us: { ...RUNS.us, 9: [20, 1, 5.5, 0] } } as Picture,
  chased: CHASED, calm: { ...CHASED, title: 'topu yeni kazandı, üstüne yürüyen var', sprint: false, us: { ...CHASED.us, 9: [-1, 4, -5.5, -0.5] } } as Picture,
};
type Name = keyof typeof PICTURES; const NAMES = Object.keys(PICTURES) as Name[], CELLS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const, LUCK = 40;
interface Shot { pic: Name; cell: number }
/** `gap` = metres from the ball to the first of them on the way to goal when he strikes it, -1 = he never did. `up` = metres the ball has gone up the pitch, `kept` = the side that had it still has it, `print` = every step as long as the person has not had the ball and has not run */
interface Deed { gap: number; goal: boolean; up: number; kept: boolean; shot: boolean; print: number }
interface Quiet { name: string; seats: Side[] | null; level: number; seed: number }

const KEYS: BtnName[] = [];
/** one button at a time, held as long as he wants */
const hold = (I: Input, key: BtnName | '') => { for (const k of KEYS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.t = down ? (q.down ? q.t + DT : 0) : q.t; q.down = down; } };
const steer = (I: Input, x: number, z: number, sprint: boolean) => { const l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = sprint; };
const stir = (print: number, v: number) => Math.imul(print ^ (v * 1e6), 16777619);

async function scenes() {
  const { Sim: Game } = await import('../src/game/sim.ts'), { STYLES } = await import('../src/game/styles.ts'), { BTNS, newInput } = await import('../src/game/types.ts'); KEYS.push(...BTNS);
  const show = (P: Picture, end: 1 | -1, wing: 1 | -1, seed: number): Deed => {
    const t: Side = P.has === 'us' ? 0 : 1, s = new Game({ half: 6000, difficulty: ORTA, seed, human: true, style: STYLES[0] }, [0.8, 0.8]), I = newInput(), jit = () => s.rng.range(-0.5, 0.5); s.dir = t ? [-end, end] : [end, -end]; s.set = null; s.setPhase('play'); s.now = 20 + s.rng.next();
    for (const p of s.ps) { s.resetTo(p); p.off = true; p.x = -49 * s.dir[p.team]; p.z = 0; }
    for (const [team, men] of [P.us, P.cpu].entries()) for (const [i, [u, z, vu = 0, vz = 0]] of Object.entries(men)) { const p = s.ps[team * 11 + +i]; Object.assign(p, { x: (u + jit()) * end, z: (z + jit()) * wing, vx: vu * end, vz: vz * wing, off: false, think: s.rng.range(0, 0.3) }); p.face = hyp(vu, vz) > 1 ? Math.atan2(p.vx, p.vz) : (s.dir[team] * Math.PI) / 2; Object.assign(s.plan[p.id], { x: p.x, z: p.z, run: false }); }
    const me = s.ps[9], p = t ? s.ps[17] : me, from = p.x * end, D: Deed = { gap: -1, goal: false, up: 0, kept: true, shot: false, print: 7 }; s.ctrl = me; s.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); s.ball.lastTeam = t; s.gain(p); s.had = t; s.wonAt = s.now - (t ? 0 : 5); s.sinceKick = 9; s.events.length = 0; let held = 0, alike = true;
    for (let n = 0; n < (t ? 360 : 420) && s.phase === 'play'; n++) {
      const c = s.ctrl, b = s.ball, gx = s.goalX(0), l = hyp(b.x - c.x, b.z - c.z); if (b.owner === c) { steer(I, gx - c.x, -c.z, P.sprint); if (held || hyp(gx - c.x, c.z) < 20) held++; hold(I, held > 0 && held < 29 ? 'shoot' : ''); } else { held = 0; hold(I, P.sprint && b.owner?.team === 1 && l < 4.5 ? 'tackle' : ''); steer(I, b.x + b.vx * 0.25 - c.x, b.z + b.vz * 0.25 - c.z, P.sprint); }
      s.step(DT, I); alike &&= s.ball.owner?.team !== 0 && hyp(s.ctrl.vx, s.ctrl.vz) < 6.5; if (alike) for (const v of [s.ball.x, s.ball.z, s.rng.s, ...s.ps.map((q) => q.x)]) D.print = stir(D.print, v);
      for (const e of s.events.splice(0)) {
        if (e.e === 'goal' && e.team === t) D.goal = true; if (e.e !== 'kick' || e.p.team !== t || b.shot?.by !== e.p || D.shot) continue; D.shot = true; const x = s.goalX(t) - b.x, L = hyp(x, b.z) || 1, ux = x / L, uz = -b.z / L; D.gap = L;
        for (const q of s.mates(1 - t)) { if (!q.idx) continue; const dx = q.x - b.x, dz = q.z - b.z, on = dx * ux + dz * uz; if (on > 0 && Math.abs(dx * uz - dz * ux) < 2) D.gap = Math.min(D.gap, on); }
      }
      if (!t && b.owner?.team === 1) break;
    }
    D.up = s.ball.x * end - from; D.kept = D.goal || (s.ball.owner?.team ?? s.ball.lastTeam) === t; return D;
  };
  /** simple hands for everybody who sits there: at the ball, at the goal, a pass when somebody is near */
  const quiet = ({ seats, level, seed }: Quiet) => {
    const s = new Game({ half: 90, difficulty: level, seed, human: !!seats, ...(seats ? { seats } : {}), draw: true, style: STYLES[seed % STYLES.length] }, [0.8, 0.8]), H = s.people.all.map((c) => ({ c, I: newInput(), key: '' as BtnName | '', left: 0, next: 0 })), none = newInput(); let print = 7; s.setPhase('kickoff');
    for (let n = 0; n < 40000 && s.phase !== 'full'; n++) {
      const I = H.map((h) => {
        const p = h.c.man, b = s.ball, set = s.set?.taker === p, own = b.owner === p || set, gx = s.goalX(p.team), dg = hyp(gx - p.x, p.z), l = hyp(b.x - p.x, b.z - p.z); if (own) steer(h.I, gx - p.x, -p.z * 0.4, true); else steer(h.I, b.x + b.vx * 0.25 - p.x, b.z + b.vz * 0.25 - p.z, true);
        if (n >= h.next) { const key: BtnName | '' = own ? (!set && dg < 21 ? 'shoot' : set || !p.idx || s.space(p.x, p.z, 1 - p.team) < 3 ? 'pass' : '') : b.owner && b.owner.team !== p.team && l < 5 ? 'tackle' : ''; if (key) { h.key = key; h.left = key === 'shoot' ? 26 : 8; h.next = n + h.left + 16; } } hold(h.I, h.key); if (--h.left <= 0) h.key = ''; return h.I;
      });
      s.step(DT, I.length > 1 ? I : I[0] ?? none); s.events.length = 0; if (n % 10 === 0) for (const v of [s.ball.x, s.ball.z, s.rng.s, ...s.ps.map((p) => p.x)]) print = stir(print, v); if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    return print;
  };
  parentPort!.on('message', (j: Shot | Quiet) => parentPort!.postMessage('pic' in j ? Array.from({ length: LUCK }, (_, i) => show(PICTURES[j.pic], CELLS[j.cell][0], CELLS[j.cell][1], 700 + i * 13 + j.cell)) : quiet(j)));
}
/** levels.ts plays, this only looks on */
async function hands(ours: boolean) {
  const { Sim: Game } = await import('../src/game/sim.ts'), pressed = ours ? (await import('../src/game/tactics.ts')).pressed : null /* the copy before knows nothing of it */, step = Game.prototype.step, blank = (): Look => ({ print: 7, wins: 0, kept: 0, up: 0, shots: 0, held: 0, chased: 0 });
  let L = blank(), of: Sim | null = null, had = -1, shots = 0, won: { at: number; x: number; told: boolean } | null = null; const mix = (v: number) => { L.print = stir(L.print, v); };
  Game.prototype.step = function (this: Sim, dt: number, input: Input | readonly Input[]) {
    step.call(this, dt, input); mix(this.ball.x); mix(this.ball.z); mix(this.rng.s); if (this.tick % 60 === 0) for (const p of this.ps) { mix(p.x); mix(p.z); }
    if (of !== this) { of = this; had = -1; shots = 0; won = null; } if (this.had !== 1) won = null; else if (had === 0) { won = { at: this.now, x: this.ball.x, told: false }; L.wins++; }
    if (won && !won.told && this.now - won.at >= 3) { won.told = true; L.kept++; L.up += (this.ball.x - won.x) * this.dir[1]; } const n = this.stats.shots[1]; if (n > shots && won) L.shots++; shots = n; had = this.had;
    if (this.phase === 'play' && this.ball.owner?.team === 1) { L.held++; L.chased += pressed?.(this, 1) ?? 0; }
  };
  await import('./levels.ts'); parentPort!.on('message', () => { parentPort!.postMessage(L); L = blank(); });      // its answer to the job goes out first, this one right behind it
}

if (!isMainThread) {
  // The end of the work is told on a line of its own, levels.ts would take it for a job. Nothing but these two ports keeps a worker alive, so with both shut it ends by itself
  const { role, base, stop } = workerData as Setup & { stop: MessagePort }; stop.once('message', () => { stop.close(); parentPort!.close(); });
  if (base) registerHooks({ resolve: (name, from, next) => { const r = next(name, from); return r.url.startsWith(HERE) ? { ...r, url: new URL('src/', base).href + r.url.slice(HERE.length) } : r; } });
  await (role === 'hands' ? hands(!base) : scenes());
} else {
  // ---------------------------------------------------------------- the whole test
  const started = Date.now(), N = Number(process.argv[2] ?? 14), BASE = process.argv[3] ? pathToFileURL(resolve(process.argv[3]) + '/') : new URL('../../base/', import.meta.url), broken: string[] = [], text: string[] = [], say = (x = '') => { text.push(x); console.log(x); };
  if (!Number.isInteger(N) || N < 1) throw Error(`maç sayısı 1 ya da daha büyük bir tam sayı olmalı: ${process.argv[2]}`); if (!existsSync(new URL('src/game/sim.ts', BASE))) throw Error(`eski sürüm burada yok, yolunu ikinci sırada ver: ${BASE.href}`);
  const check = (what: string, ok: boolean, info = '') => { if (!ok) broken.push(what); say(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(76)} ${info}`); }, f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2), pc = (x: number) => `%${Math.round(100 * x)}`, mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1);
  /** All the jobs, `parts` answers to each, once every worker has ended by itself. When one of them fails, or ends before it was told to, the others finish what they have in hand, get no more, and the first failure is thrown */
  const pool = async <J>(setup: Setup, jobs: J[], parts = 1): Promise<unknown[][]> => {
    const out: unknown[][] = jobs.map(() => []), wrong: Error[] = []; let n = 0;
    const worker = () => new Promise<void>((ended) => {
      const { port1: line, port2: stop } = new MessageChannel(), w = new Worker(new URL(import.meta.url), { workerData: { ...setup, stop }, transferList: [stop] }); let i = 0, told = false, cause: unknown;
      const go = () => { if (wrong.length || n >= jobs.length) { told = true; line.postMessage('stop'); } else w.postMessage(jobs[(i = n++)]); };
      w.on('message', (r) => { out[i].push(r); if (out[i].length === parts) go(); }); w.on('error', (e) => { cause = e; });
      w.on('exit', (code) => { line.close(); if (cause !== undefined || code || !told) wrong.push(Error(`işçi düzgün kapanmadı (kod ${code}), son işi: ${JSON.stringify(jobs[i])}`, { cause })); ended(); }); go();
    });
    await Promise.all(Array.from({ length: Math.max(1, Math.min(4, jobs.length, availableParallelism() - 2)) }, worker)); if (wrong.length) throw wrong[0]; return out;
  }, both = async <J>(role: Setup['role'], jobs: J[], parts = 1) => [await pool({ role, base: BASE.href }, jobs, parts), await pool({ role, base: null }, jobs, parts)];

  // ---------------------------------------------------------------- 1. the rule alone
  say(`Önce: ${BASE.href}\n\n1. Kural`);
  {
    const { Sim: Game } = await import('../src/game/sim.ts'), { caution, comesOut, feels, grants, minded, pressed, sooner, TACTICS, vacated, wakes } = await import('../src/game/tactics.ts'), { shut } = await import('../src/game/resist.ts'), { keeps, standsOff } = await import('../src/game/pressure.ts'), { reads } = await import('../src/game/choices.ts'), { moves } = await import('../src/game/runs.ts');
    const ends = [1, -1] as const, show = (v: number[], f = f1) => v.map(f).join(' / '), make = (o: Partial<Config> = {}) => { const s = new Game({ half: 110, difficulty: ORTA, seed: 5, human: true, ...o }); s.now = 60; return s; }, only = (s: Sim, men: Pl[]) => { for (const q of s.ps) q.off = !men.includes(q); };
    const none: Partial<Config>[] = [KOLAY, 0.55, 0.62, ZOR, 0.98].map((difficulty): Partial<Config> => ({ difficulty })).concat({ seats: [0, 1] }, { seats: [0, 0] }, { human: false });
    /** Somebody `from` metres in front of the man with the ball runs at him with v m/s, below 0 = away from him, for so many steps. `man` = his number, 9 is the one at the keys. The match right after it */
    const chase = (v: number, { steps = 60, from = 9, end = 1, man = 9, cfg = {}, more = () => {} }: { steps?: number; from?: number; end?: 1 | -1; man?: number; cfg?: Partial<Config>; more?: (s: Sim) => void } = {}) => {
      const s = make(cfg); s.phase = 'play'; s.dir = [-end, end]; for (const q of s.ps) Object.assign(q, { x: -45 * end, z: 20, vx: 0, vz: 0 }); Object.assign(s.ps[17], { x: 0, z: 0 }); Object.assign(s.ps[man], { x: from * end, z: 0, vx: -v * end }); s.ctrl = s.ps[9]; s.ball.owner = s.ps[17]; more(s); for (let i = 0; i < steps; i++) feels(s); return s;
    };
    const far = ends.map((end) => pressed(chase(8.5, { end }), 1)); check('üstüne deparla koşulunca ZOR’a yaklaşır, iki yön aynı', far[0] === far[1] && Math.abs(far[0] - TACTICS.SHARE) < 1e-9 && TACTICS.SHARE <= 1, show(far, f2));
    const calm = [chase(6), chase(0), chase(-8.5), chase(8.5, { from: 20 }), chase(8.5, { man: 10 })].map((s) => pressed(s, 1)); check('yürüyen, duran, uzaklaşan, uzaktaki ve takım arkadaşı başlatmaz', calm.every((k) => k === 0), calm.join(' '));
    const others = none.flatMap((cfg) => { const s = chase(8.5, { cfg }); return [pressed(s, 0), pressed(s, 1), minded(s, 0), minded(s, 1), grants(s, 1), sooner(s, 1)]; }).concat(pressed(chase(8.5), 0), minded(make(), 0)); check('KOLAY, ZOR, kişinin takımı, iki kişi ve bilgisayar kendiyle: hiç yok', others.every((k) => k === 0), alike(others));
    const first = pressed(chase(8.5, { steps: 3 }), 1), after = (n: number) => { const s = chase(8.5); s.ps[9].vx = 0; for (let i = 0; i < n; i++) feels(s); return pressed(s, 1); }; check('ilk adımda inanmaz, durunca hemen unutmaz, sonra unutur', first > 0 && first < 0.2 && after(30) > 0.4 && after(100) === 0, `${f2(first)}, ${f2(after(30))}, ${f2(after(100))}`);
    const o = chase(0), run = chase(8.5), z = chase(8.5, { cfg: { difficulty: ZOR } }), of = (f: (s: Sim, t: number) => number) => [o, run, z].map((s) => f(s, 1)), care = of(caution), eyes = of(reads), legs = of(moves), between = ([a, b, c]: number[]) => (b - a) * (c - a) > 0 && Math.abs(b - a) <= Math.abs(c - a) + 1e-9 && Math.abs(b - a) > 0.5 * Math.abs(c - a);
    check('kararlar ORTA ile ZOR arasında kalır, ZOR’u geçmez', [care, eyes, legs].every(between) && care[0] === o.care, `özen ${show(care, f2)}, görüş ${show(eyes, f2)}, koşu ${show(legs, f2)}`);
    const opens = [o, run, z].map((s) => { s.wonAt = s.now - 1; return keeps(s, 1); }); check('yeni kazandığı topla beklemez, yalnız o zaman', opens.join() === 'true,false,false' && sooner(o, 1) === 0 && sooner(run, 1) > 1 && sooner(run, 1) < 2, `pası ${f1(sooner(run, 1))} m erken`);
    const levels = Array.from({ length: 101 }, (_, i) => 0.5 + i * 0.005), way = levels.map((difficulty) => wakes(make({ difficulty }), 1)), cares = levels.map((difficulty) => caution(chase(8.5, { cfg: { difficulty } }), 1)), jump = (v: number[]) => Math.max(...v.slice(1).map((k, i) => Math.abs(k - v[i]))); check('ORTA’da tam, düzeyler arasında basamak yok', minded(make(), 1) === 1 && jump(way) < 0.1 && jump(cares) < 0.1, `0.005’te en çok ${f2(jump(way))}, ${f2(jump(cares))}`);

    /** The man at the keys is `away` metres off his place, somebody of theirs stands `at` metres beside that place, and the nearest other rival is `near` metres from that one: what a pass there is worth more */
    const spot = (away: number, at: number, near = 20) => ends.map((end) => { const s = chase(8.5, { end }), [p, q, f, m] = [17, 20, 9, 5].map((i) => s.ps[i]), [x, y] = s.anchor(f, s.ball.x, s.ball.z, false); only(s, [p, q, f, m]); Object.assign(f, { x, z: y + away }); Object.assign(q, { x: x + at, z: y }); Object.assign(m, { x: q.x + near, z: y }); return vacated(s, p, q); });
    const room = spot(12, 0), nothing = [spot(0, 0), spot(12, 14), spot(12, 0, 1.5)].flat(); check('koşanın boş bıraktığı yere pas değerlenir; o yerindeyse, uzaktaysa ya da kapalıysa hayır', Math.min(...room) > 0.4 && nothing.every((k) => k === 0), `${show(room, f2)} | ${nothing.join(' ')}`);

    /** three passes in a row, so many seconds for each: how much of their patience is gone, far from the goal, and how much longer the first man waits */
    const pace = (secs: number, difficulty = ORTA) => { const s = make({ difficulty }); s.chain = [3, 0]; s.wonAt = s.now - 3 * secs; return [shut(s, 1, 60, 0), grants(s, 1)]; }, [quick, slow, hard] = [pace(1.5), pace(5), pace(5, ZOR)]; check('çabuk dönen top sabrı bitirir, ağır dönen bitirmez; ZOR hiç beklemez', quick[0] > 0.95 && quick[1] === 0 && slow[0] < 0.05 && slow[1] > 0.5 && hard[0] > 0.95 && hard[1] === 0, `1.5 s ${f2(quick[0])}, 5 s ${f2(slow[0])} ve ${f1(slow[1])} s, ZOR ${f2(hard[0])}`);
    const waits = (v: number) => { const s = make(); return Array.from({ length: 60 }, (_, i) => standsOff(s, 1, 60, i * 0.1, v)).reduce((a, k) => a + k * 0.1, 0); }; check('yürüyerek geleni bekler, depar atanı hiç beklemez', waits(5.4) > 2 && waits(8) === 0, `${f1(waits(5.4))} s / ${f1(waits(8))} s`);

    /** One of the two behind the first man, `gap` metres in front of somebody L metres from their goal who runs at it with v m/s: how many metres he comes nearer. `more` = what else is so */
    const comes = (last: boolean, v: number, L: number, gap: number, more: (s: Sim, x: number, end: number) => Pl[] = () => []) => ends.map((end) => { const s = make(); s.dir = [end, -end]; const e: Seen = { x: s.goalX(0) - L * end, z: 0, vx: v * end, vz: 0, cut: 0, ball: 0.6 }, [o, p] = [s.ps[9], s.ps[13]]; Object.assign(o, { x: e.x, z: 0, ownT: 0.6 }); s.ball.owner = o; only(s, [o, p, ...more(s, e.x, end)]); const x = e.x + (v * 0.3 + gap) * end, plan = { x, z: 0, run: false }; comesOut(s, p, plan, e, last); return (x - plan.x) * end; });
    const shot = comes(true, 8, 22, 8), jog = comes(true, 5.4, 22, 8), taken = comes(true, 8, 22, 8, (s, x, end) => [Object.assign(s.ps[14], { x: x + 3 * end, z: 0 })]), out = comes(true, 8, 40, 8); check('vurmaya koşanın önüne çıkar; yürüyene, uzaktakine ve önü kapalı olana çıkmaz', Math.min(...shot) > 2 && [...jog, ...taken, ...out].every((l) => Math.abs(l) < 1e-9), `${show(shot)} | ${show([...jog, ...taken, ...out])} m`);
    const passes = (secs: number) => (s: Sim): Pl[] => { s.chain = [3, 0]; s.wonAt = s.now - 3 * secs; return []; }, easy = comes(false, 5, 65, 6, passes(5)), fast = comes(false, 5, 65, 6, passes(1.5)), sprint = comes(false, 8, 65, 6, passes(5)), near = comes(false, 5, 24, 6, passes(5)); check('ikinci adam ağır oynayana yer bırakır; çabuk oynayana, koşana ve kale önünde bırakmaz', Math.max(...easy) < -0.8 && [...fast, ...sprint, ...near].every((l) => Math.abs(l) < 1e-9), `${show(easy)} | ${show([...fast, ...sprint, ...near])} m`);
    const blind = (more: (s: Sim) => void) => { const s = chase(8.5, { more }); s.chain = [3, 0]; s.wonAt = s.now - 6; return [pressed(s, 1), caution(s, 1), reads(s, 1), shut(s, 1, 50, 0), standsOff(s, 1, 50, 1, 5)].join(); }; check('skoru, dakikayı ve basılan tuşu bilmez', [(s: Sim) => { s.score = [4, 0]; }, (s: Sim) => { s.score = [0, 4]; s.period = 2; s.time = s.len * 0.9; }, (s: Sim) => { Object.assign(s.me, { charging: 'pass', charge: 0.6, mx: 1, sprint: true }); }].every((f) => blind(f) === blind(() => {})));
  }

  // ---------------------------------------------------------------- 2. in motion
  say(`\n2. Hareketli sahneler, ORTA: iki yön, iki kanat, ${LUCK}'ar kez; önce → şimdi`);
  {
    const shots: Shot[] = NAMES.flatMap((pic) => CELLS.map((_, cell) => ({ pic, cell }))), [was, is] = (await both('scenes', shots)).map((R) => R.map((r) => r[0] as Deed[])), of = (R: Deed[][], pic: Name) => R.filter((_, i) => shots[i].pic === pic).flat();
    const gap = (R: Deed[][], pic: Name) => mean(of(R, pic).filter((d) => d.gap >= 0).map((d) => d.gap)), up = (R: Deed[][], pic: Name) => mean(of(R, pic).map((d) => d.up)), share = (R: Deed[][], pic: Name, k: 'goal' | 'kept' | 'shot') => mean(of(R, pic).map((d) => +d[k])), two = (f: (R: Deed[][]) => string) => `${f(was)} → ${f(is)}`;
    for (const pic of NAMES) say(`  ${PICTURES[pic].title.padEnd(42)} ${PICTURES[pic].has === 'us' ? `vurdu ${two((R) => pc(share(R, pic, 'shot')))}, önündeki ilk adam ${two((R) => f1(gap(R, pic)))} m, gol ${two((R) => pc(share(R, pic, 'goal')))}` : `6 s sonra top ${two((R) => f1(up(R, pic)))} m ilerde, takımında ${two((R) => pc(share(R, pic, 'kept')))}, şut ${two((R) => pc(share(R, pic, 'shot')))}`}`);
    check('vurmaya koşanın önüne biri çıkar', gap(is, 'runs') < gap(was, 'runs') - 0.3, two((R) => `${f1(gap(R, 'runs'))} m`)); check('koşmadan gelene eskisinden sert davranmaz', gap(is, 'walks') > gap(was, 'walks') - 0.5, two((R) => `${f1(gap(R, 'walks'))} m`)); check('ama gol yine olur', share(is, 'runs', 'goal') > 0.05, two((R) => pc(share(R, 'runs', 'goal'))));
    check('üstüne depar atılınca top daha çabuk ileri gider', up(is, 'chased') > up(was, 'chased') + 0.5, two((R) => `${f1(up(R, 'chased'))} m`)); check('ve bunun için boşa harcanmaz', share(is, 'chased', 'kept') > share(was, 'chased', 'kept') - 0.05, two((R) => pc(share(R, 'chased', 'kept'))));
    const steps = (R: Deed[][], pic: Name) => of(R, pic).map((d) => d.print), same = steps(was, 'calm').filter((x, i) => x === steps(is, 'calm')[i]).length; check('yürüyerek basana karşı hücumu eskisiyle adım adım aynı', same === 4 * LUCK, `${same}/${4 * LUCK}`);
  }

  // ---------------------------------------------------------------- 3. the matches
  {
    const CELL: [string, number][] = [['alışmış', ORTA], ['ilk akşam', ORTA], ['ilk akşam, E', ORTA], ['usta pas', ORTA], ['alışmış', KOLAY], ['ilk akşam', KOLAY], ['alışmış', ZOR], ['usta pas', ZOR]], RIVALS = [1, 2, 3, 4], few = Math.min(N, 3), jobs: Job[] = CELL.flatMap(([who, level]) => RIVALS.map((rival) => ({ who, level, rival, games: level === ORTA ? N : few })));
    interface Cell { row: Row; look: Look; prints: string } const sum = (R: unknown[][]) => CELL.map((_, i): Cell => {
      const mine = R.slice(i * 4, i * 4 + 4) as [Row, Look][], row: Row = { n: 0, w: 0, d: 0, l: 0, sum: {} }, look: Look = { print: 0, wins: 0, kept: 0, up: 0, shots: 0, held: 0, chased: 0 }; for (const [r, l] of mine) { row.n += r.n; row.w += r.w; row.d += r.d; row.l += r.l; for (const k in r.sum) row.sum[k] = (row.sum[k] ?? 0) + r.sum[k]; for (const k of Object.keys(look) as (keyof Look)[]) look[k] += l[k]; } return { row, look, prints: mine.map(([, l]) => l.print).join() };
    }), [was, is] = (await both('hands', jobs, 2)).map(sum);
    const per = (c: Cell, k: string) => (c.row.sum[k] ?? 0) / c.row.n, points = (c: Cell) => (c.row.w + c.row.d / 2) / c.row.n, won = (c: Cell, k: 'kept' | 'shots') => c.look[k] / (c.look.wins || 1), two = (i: number, f: (c: Cell) => string) => `${f(was[i])} → ${f(is[i])}`; say(`\n3. Maçlar, levels.ts’in elleri ve tohumları, ORTA ${4 * N}'şer; önce → şimdi`);
    CELL.forEach(([who, level], i) => {
      if (level !== ORTA) return; say(`  ${who.padEnd(14)} ${two(i, (c) => `${c.row.w}-${c.row.d}-${c.row.l}`).padEnd(22)} puan ${two(i, (c) => pc(points(c))).padEnd(12)} gol ${two(i, (c) => `${f2(per(c, 'gf'))}-${f2(per(c, 'ga'))}`).padEnd(24)} şut ${two(i, (c) => `${f1(per(c, 'sf'))}-${f1(per(c, 'sa'))}`).padEnd(20)} top ${two(i, (c) => pc(per(c, 'poss')))}`);
      say(`  ${''.padEnd(14)} rakibin kaptığı top ${two(i, (c) => f1(c.look.wins / c.row.n))}, 3 s sonra hâlâ onda ${two(i, (c) => pc(won(c, 'kept')))} ve ${two(i, (c) => f1(c.look.up / (c.look.kept || 1)))} m ilerde, şutla biten ${two(i, (c) => pc(won(c, 'shots')))}, kural topun ${pc(is[i].look.chased / (is[i].look.held || 1))}'inde işledi`);
    });
    // 56 matches are good for about 6 points either way, so the limits are that much wider than what is aimed at: 60 to 74 for the regular
    check('alışmış oyuncunun işi zorlaşır, ama önde kalır (hedef %60-74)', points(is[0]) < points(was[0]) && points(is[0]) > 0.54 && points(is[0]) < 0.8, two(0, (c) => pc(points(c)))); check('rakip kaptığı topla ona karşı daha çok iş yapar', won(is[0], 'shots') > won(was[0], 'shots') && per(is[0], 'sa') > per(was[0], 'sa'), `${two(0, (c) => pc(won(c, 'shots')))}, şut ${two(0, (c) => f1(per(c, 'sa')))}`); check('hücum etmek yine gol getirir', per(is[0], 'gf') > 1.2, two(0, (c) => f2(per(c, 'gf'))));
    check('ilk akşam aşağı itilmez', [1, 2].every((i) => points(is[i]) > points(was[i]) - 0.06 && per(is[i], 'gf') > 0.9 && per(is[i], 'ga') < 4), [1, 2].map((i) => two(i, (c) => pc(points(c)))).join(', ')); check('ve topa daha az dokunmaz', per(is[1], 'poss') > per(was[1], 'poss') - 0.02, two(1, (c) => pc(per(c, 'poss')))); const at = (i: number) => is[i].look.chased / (is[i].look.held || 1); check('kural, deparla basana karşı işler; yürüyerek basana karşı pek işlemez', at(1) < 0.5 * at(0), `${pc(at(0))}, ${pc(at(1))}`);
    for (const [name, level] of [['KOLAY', KOLAY], ['ZOR', ZOR]] as const) { const same = CELL.flatMap(([, l], i) => (l === level ? [was[i].prints === is[i].prints] : [])); check(`${name}: maçlar adım adım aynı`, same.every(Boolean), `${same.filter(Boolean).length}/${same.length} el, ${4 * few}'şer maç`); } check('ORTA: burada gerçekten ayrılır', was[0].prints !== is[0].prints);      // otherwise "the same" above would say nothing
    const [twin] = await pool({ role: 'hands', base: null }, [jobs[0]], 2); check('aynı tohum aynı maç', (twin[1] as Look).print === Number(is[0].prints.split(',')[0]));
  }

  // ---------------------------------------------------------------- 4. nobody else notices
  {
    say('\n4. Değişmemesi gerekenler, adım adım'); const KINDS: Omit<Quiet, 'seed'>[] = [{ name: 'karşılıklı iki kişi', seats: [0, 1], level: ORTA }, { name: 'aynı takımda iki kişi, ORTA', seats: [0, 0], level: ORTA }, { name: 'aynı takımda iki kişi, ZOR', seats: [0, 0], level: ZOR }, { name: 'tek kişi, KOLAY', seats: [0], level: KOLAY }, { name: 'tek kişi, ZOR', seats: [0], level: ZOR }, { name: 'bilgisayar kendiyle', seats: null, level: ORTA }], EACH = 4, jobs: Quiet[] = KINDS.flatMap((k) => Array.from({ length: EACH }, (_, i) => ({ ...k, seed: 300 + i }))), [was, is] = await both('scenes', jobs);
    KINDS.forEach(({ name }, k) => { const same = Array.from({ length: EACH }, (_, i) => +(was[k * EACH + i][0] === is[k * EACH + i][0])).reduce((a, x) => a + x, 0); check(`${name}: eski sürümle aynı`, same === EACH, `${same}/${EACH} maç`); });
  }
  say(`\n${broken.length ? `${broken.length} SORUN: ${broken.join(', ')}` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken.length) process.exitCode = 1;
  const QA = new URL('../art/cache/qa/', import.meta.url); mkdirSync(QA, { recursive: true }); writeFileSync(new URL('tactics.log', QA), text.join('\n') + '\n');
}
/** the same number again and again is said once */
function alike(v: number[]) { return [...new Set(v)].join(' '); }
