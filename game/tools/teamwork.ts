// node tools/teamwork.ts [matches per way to play and row, 8] [parça] - what is it worth that the computer's eleven work together (src/game/teamwork.ts), and does anybody notice it who must not?
// The hands and the matches are those of tools/levels.ts, played by its own code in the workers: the same squads, the same seeds, the same buttons. Every match is played twice, in the football of today and in the same
// football with nothing of teamwork.ts in it. Nothing on the disk is touched, and no number of an older version is kept here.
// 1. the rule alone: who gets it, and what it does in single pictures, towards both ends and on both sides
// 2. KOLAY, two people and the computer against itself: both matches have to end the same, down to where everybody stands
// 3. ORTA and ZOR side by side. With "parça" as the second word every part once more on its own, on ORTA: what it alone makes of the football without any
// Every limit is checked; the exit code is 1 when one of them is broken.
import { registerHooks } from 'node:module';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Rng } from '../src/core/math.ts';
import type { Seen } from '../src/game/sight.ts';
import type { Config, Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, HOME = '/src/game/teamwork.ts';
/** Each part: the beginning of its line in teamwork.ts, and what stands there when it is left out. Whoever rewrites one of these beginnings hears of it here */
const PARTS = {
  'koşu': ['export const eager = ', 'export const eager = () => 0;\nconst _eager = '], 'bakış': ['export const headsUp = ', 'export const headsUp = () => 0;\nconst _headsUp = '],
  'kademe': ['export function rushes(', 'export function rushes() { return 0; }\nfunction _rushes('], 'pas yolu': ['export function steps(', 'export function steps() {}\nfunction _steps('],
} as const;
type Part = keyof typeof PARTS; const ALL = Object.keys(PARTS) as Part[];
/** what a worker plays, and the parts that are left out in it */
interface Setup { role: 'hands' | 'quiet'; off: Part[] }
/** a job and an answer of tools/levels.ts */
interface Job { who: string; level: number; rival: number; games: number }
interface Row { n: number; w: number; d: number; l: number; sum: Record<string, number> }
/** seen from the outside: minutes of the longest time without a shot of either side, a sum over the matches, and a number that is another one as soon as one step goes another way */
interface Look { spell: number; print: number }
/** a match without levels.ts. seats = who sits there, null = nobody */
interface Quiet { seats: (0 | 1)[] | null; level: number; seed: number }

// ------------------------------------------------------------------ in the workers
/** levels.ts plays, this looks on */
async function hands() {
  const { Sim } = await import('../src/game/sim.ts'), step = Sim.prototype.step, seen = new Map<Sim, Look & { shots: number; from: number }>();
  Sim.prototype.step = function (this: Sim, dt: number, input: Input | readonly Input[]) {
    step.call(this, dt, input); let e = seen.get(this); if (!e) seen.set(this, (e = { spell: 0, print: 7, shots: 0, from: 0 })); const n = this.stats.shots[0] + this.stats.shots[1], b = this.ball, mix = (v: number) => { e!.print = Math.imul(e!.print ^ (v * 1e6), 16777619); };
    if (n > e.shots) { e.shots = n; e.from = this.minute; } e.spell = Math.max(e.spell, this.minute - e.from); mix(b.x); mix(b.z); mix(this.rng.s); if (this.tick % 60 === 0) for (const p of this.ps) { mix(p.x); mix(p.z); }
  };
  await import('./levels.ts'); parentPort!.on('message', () => { const out: Look = { spell: 0, print: 7 }; for (const e of seen.values()) { out.spell += e.spell; out.print = Math.imul(out.print ^ e.print, 16777619); } seen.clear(); parentPort!.postMessage(out); });      // its answer to the job goes out first, this one right behind it
}
/** somebody who runs to the ball or at the goal and presses what comes to his mind */
function clumsy(seed: number) {
  const I = newInput(), R = new Rng(seed); let key: BtnName | '' = '', left = 0, wait = 40;
  return (s: Sim, p: Pl) => {
    const b = s.ball, own = b.owner === p || s.set?.taker === p, gx = s.goalX(p.team), x = own ? gx - p.x : b.x - p.x, z = own ? -p.z * 0.5 : b.z - p.z, l = Math.hypot(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = R.chance(0.7); wait--;
    if (!key && wait < 0 && (s.set?.taker === p || R.chance(0.06))) { key = s.set?.taker === p ? 'pass' : own ? (Math.hypot(gx - p.x, p.z) < 25 ? 'shoot' : R.pick(['pass', 'through', 'lob', 'change'] as const)) : l < 5 ? R.pick(['tackle', 'slide'] as const) : 'change'; left = R.int(4, 30); wait = left + 12; }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], on = key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? q.t + DT : 0; q.down = on; } return I;
  };
}
async function quiet() {
  const { Sim } = await import('../src/game/sim.ts'), { STYLES } = await import('../src/game/styles.ts'); parentPort!.on('message', ({ seats, level, seed }: Quiet) => {
    const s = new Sim({ half: 110, difficulty: level, seed, human: !!seats, ...(seats ? { seats } : {}), draw: true, style: STYLES[seed % STYLES.length] }), H = [1, 2].map((n) => clumsy(seed * 7 + n)), none = newInput(); s.setPhase('kickoff');
    for (let i = 0; i < 40000 && s.phase !== 'full'; i++) { const I = seats ? s.people.all.map((c, k) => H[k](s, c.man)) : [none]; s.step(DT, I.length > 1 ? I : I[0]); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); }
    parentPort!.postMessage(JSON.stringify([s.phase, s.score, s.stats, s.rng.s, s.now, s.ball.x, s.ball.y, s.ball.z, s.ps.map((p) => [p.x, p.z])]));
  });
}

if (!isMainThread) {
  const { role, off } = workerData as Setup;
  registerHooks({ load(url, context, next) { const r = next(url, context); if (!off.length || !url.endsWith(HOME)) return r; let text = String(r.source); for (const k of off) { const [from, to] = PARTS[k], a = text.split(from); if (a.length !== 2) throw Error(`teamwork.ts: bir kez bulunmalıydı: ${from}`); text = a.join(to); } return { ...r, source: text }; } });
  await (role === 'hands' ? hands() : quiet());
} else {
  // ---------------------------------------------------------------- the whole test
  const T0 = Date.now(), N = +(process.argv[2] ?? 8), apart = (process.argv[3] ?? '').startsWith('par') /* a console may lose the ç */; if (!Number.isInteger(N) || N < 1) throw Error(`maç sayısı 1 ya da daha büyük bir tam sayı olmalı: ${process.argv[2]}`);
  let bad = 0; const check = (what: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(76)} ${info}`); }, f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2), pc = (x: number) => `%${Math.round(100 * x)}`;
  /** all the jobs, `parts` answers to each. A worker that goes away without an answer is an error, not a wait without an end */
  const pool = async <J>(setup: Setup, jobs: J[], parts: number): Promise<unknown[][]> => {
    const out: unknown[][] = jobs.map(() => []); let n = 0; await Promise.all(Array.from({ length: Math.max(1, Math.min(8, jobs.length, availableParallelism() - 2)) }, () => new Promise<void>((done, fail) => {
      const w = new Worker(new URL(import.meta.url), { workerData: setup }); let i = 0; const go = () => { if (n >= jobs.length) { done(); void w.terminate(); } else w.postMessage(jobs[(i = n++)]); };
      w.on('error', fail); w.on('exit', (code) => fail(Error(`işçi yanıt vermeden kapandı: ${code}`))); w.on('message', (r) => { out[i].push(r); if (out[i].length === parts) go(); }); go();
    }))); console.error(`${setup.role}, kapalı: ${setup.off.join(', ') || 'yok'}: ${jobs.length} iş, ${((Date.now() - T0) / 1000).toFixed(0)} s`); return out;
  };

  // ---------------------------------------------------------------- 1. the rule alone
  console.log('1. Kural');
  {
    const { Sim } = await import('../src/game/sim.ts'), { drilled, shades, steps, TEAMWORK } = await import('../src/game/teamwork.ts'), make = (o: Partial<Config> = {}) => new Sim({ half: 110, difficulty: 0.76, seed: 5, human: true, ...o }), at = (o: Partial<Config>, t = 1) => drilled(make(o), t);
    const none = [...[0.45, 0.55, 0.6].map((difficulty) => at({ difficulty })), ...[0.76, 0.95].flatMap((difficulty) => [at({ difficulty }, 0), at({ difficulty, seats: [0, 1] }), at({ difficulty, seats: [0, 1] }, 0), at({ difficulty, seats: [0, 0] }), at({ difficulty, human: false }), at({ difficulty, human: false }, 0)])]; check('KOLAY, kişinin takımı, iki kişi ve bilgisayar kendiyle: hiç yok', none.every((x) => x === 0), none.join(' '));
    const way = [0.62, 0.71, 0.76, 0.86, 0.95].map((difficulty) => at({ difficulty })); check('ORTA kupasının ilk turunda yok gibi, ORTA ve ZOR’da tam, arada basamaksız artar', way[0] < 0.1 && way.every((x, i) => !i || x >= way[i - 1]) && way[2] > 0.99 && way[4] > 0.99, way.map(f2).join(' '));
    const told = (f: (s: Sim) => void) => { const s = make(); f(s); return drilled(s, 1); }; check('skoru, dakikayı ve basılan tuşu bilmez', [(s: Sim) => { s.score = [4, 0]; }, (s: Sim) => { s.score = [0, 4]; s.period = 2; s.time = s.len * 0.9; }, (s: Sim) => { Object.assign(s.me, { charging: 'pass', charge: 0.6, mx: 1, sprint: true }); }].every((f) => told(f) === told(() => {})));

    /** A man runs at the goal of the second team, 30 m from it, and their first man is `up` metres in front of him and `side` metres to the side. How far the second man stands to that same side, metres */
    const cover = (end: 1 | -1, up: number, side: number, v = 7.5, vz = 0) => { const s = make(); s.dir = [end, -end]; const x = s.goalX(0) - 30 * end, c = s.ps[14], e: Seen = { x, z: 0, vx: v * end, vz, cut: 0, ball: 0.6 }; Object.assign(c, { x: x + up * end, z: side }); s.press[1] = c; return -end * shades(s, 1, e); };
    const open = ([1, -1] as const).flatMap((end) => [1, -1].map((side) => cover(end, 1.7, side) * side)), run = ([1, -1] as const).flatMap((end) => [1, -1].map((side) => cover(end, 1.7, 0, 6, 5 * side) * side)); check('ikinci adam, birincinin boş bıraktığı omuzda durur; iki kale ve iki yan aynı', open.every((x) => x < -1 && Math.abs(x - open[0]) < 1e-9 && x >= -TEAMWORK.SIDE - 1e-9), open.map(f2).join(' '));
    check('birinci tam önündeyse koşunun kaydığı yanda', run.every((x) => x > 0.8 && Math.abs(x - run[0]) < 1e-9), run.map(f2).join(' ')); const straight = [cover(1, 1.7, 0), cover(1, 1.7, 1, 4), cover(1, -1.5, 1), cover(1, 9, 1)]; check('düz geleni, yürüyeni, birinciyi geçmişi ve uzaktakini eskisi gibi kale yolunda bekler', straight.every((x) => Math.abs(x) < 1e-9), straight.map(f2).join(' '));

    /** a midfielder `off` metres beside the way of a pass that leads `up` metres forward; metres to that way before and after, and how far he has gone */
    const shut = (end: 1 | -1, up: number, off: number, far = 1.5) => { const s = make(); s.dir = [end, -end]; const [o, q, c, p] = [s.ps[7], s.ps[9], s.ps[14], s.ps[17]]; for (const m of s.ps) m.off = ![o, q, c, p].includes(m); Object.assign(o, { x: 0, z: 0 }); Object.assign(q, { x: up * end, z: 0 }); Object.assign(c, { x: far * end, z: 0.5 }); s.press[1] = c; const plan = { x: (up / 2) * end, z: off }, see = (m: Pl): Seen => ({ x: m.x, z: m.z, vx: 0, vz: 0, cut: 0, ball: 0.6 }); steps(s, p, plan, see(o), see); return [Math.abs(off), Math.abs(plan.z), Math.hypot(plan.x - (up / 2) * end, plan.z - off)]; };
    const lane = ([1, -1] as const).flatMap((end) => [3, -3].map((off) => shut(end, 16, off))); check('ilk adam toptayken orta saha öne giden pasın yoluna bir adım girer', lane.every(([a, b, l]) => b < a - 1 && l <= TEAMWORK.STEP + 1e-9), lane.map(([a, b]) => `${f1(a)} → ${f1(b)} m`).join(', '));
    const free = [shut(1, -16, 3), shut(1, 16, 9), shut(1, 16, 3, 9)]; check('geri pas, uzaktaki adam ve ilk adamın daha gitmediği top: kimse kıpırdamaz', free.every(([, , l]) => l === 0));
  }

  // ---------------------------------------------------------------- 2. nobody else notices
  console.log('\n2. Aynı kalması gerekenler: teamwork.ts olmadan → bugün');
  const KINDS: [string, Quiet['seats'], number][] = [['karşılıklı iki kişi', [0, 1], 0.95], ['aynı takımda iki kişi, ORTA', [0, 0], 0.76], ['aynı takımda iki kişi, ZOR', [0, 0], 0.95], ['bilgisayar kendiyle', null, 0.76], ['KOLAY, tek kişi', [0], 0.45], ['KOLAY kupa finali, tek kişi', [0], 0.55], ['ORTA, tek kişi', [0], 0.76]], EACH = Math.min(10, Math.max(5, N)), still: Quiet[] = KINDS.flatMap(([, seats, level]) => Array.from({ length: EACH }, (_, i) => ({ seats, level, seed: 300 + i })));
  const [q0, q1] = [await pool({ role: 'quiet', off: ALL }, still, 1), await pool({ role: 'quiet', off: [] }, still, 1)]; KINDS.forEach(([name, , level], k) => { const same = Array.from({ length: EACH }, (_, i) => +(q0[k * EACH + i][0] === q1[k * EACH + i][0])).reduce((a, x) => a + x, 0); if (k < KINDS.length - 1) check(`${name} (${level}): maçlar birebir aynı biter`, same === EACH, `${same}/${EACH}`); else check(`${name}: burada gerçekten ayrılır`, same < EACH, `${EACH - same}/${EACH} farklı`); });      // otherwise "the same" above would say nothing

  // ---------------------------------------------------------------- 3. the matches
  const LINES: [string, number, string[]][] = [['KOLAY', 0.45, ['ilk akşam', 'alışmış']], ['ORTA', 0.76, ['ilk akşam', 'ilk akşam, E', 'alışmış', 'usta çalım', 'Q asılan', 'bot Q yok']], ['ZOR', 0.95, ['ilk akşam', 'alışmış', 'usta pas', 'usta çalım', 'bot Q yok']]];
  const cells = LINES.flatMap(([name, level, who]) => who.map((w) => ({ name, level, who: w }))), jobsOf = (C: typeof cells): Job[] => C.flatMap(({ level, who }) => [1, 2, 3, 4].map((rival) => ({ who, level, rival, games: level < 0.6 ? Math.ceil(N / 2) : N })));
  interface Cell { row: Row; spell: number; prints: string }
  const play = async (off: Part[], C: typeof cells) => { const out = await pool({ role: 'hands', off }, jobsOf(C), 2); return C.map((_, i): Cell => { const mine = out.slice(i * 4, i * 4 + 4) as [Row, Look][], row: Row = { n: 0, w: 0, d: 0, l: 0, sum: {} }; let spell = 0; for (const [r, l] of mine) { row.n += r.n; row.w += r.w; row.d += r.d; row.l += r.l; spell += l.spell; for (const k in r.sum) row.sum[k] = (row.sum[k] ?? 0) + r.sum[k]; } return { row, spell: spell / row.n, prints: mine.map(([, l]) => l.print).join() }; }); };
  const per = (c: Cell, k: string) => (c.row.sum[k] ?? 0) / c.row.n, points = (c: Cell) => (c.row.w + c.row.d / 2) / c.row.n, pass = (c: Cell) => (c.row.sum.ok ?? 0) / (c.row.sum.pass || 1), duo = (a: Cell, b: Cell, f: (c: Cell) => string, n: number) => `${f(a)} → ${f(b)}`.padEnd(n);
  const show = (name: string, a: Cell, b: Cell) => console.log(`  ${name.padEnd(30)} ${duo(a, b, (c) => `${c.row.w}-${c.row.d}-${c.row.l}`, 20)} ${duo(a, b, (c) => pc(points(c)), 13)} ${duo(a, b, (c) => `${f2(per(c, 'gf'))}-${f2(per(c, 'ga'))}`, 23)} ${duo(a, b, (c) => `${f1(per(c, 'sf'))}-${f1(per(c, 'sa'))}`, 20)} ${duo(a, b, (c) => pc(pass(c)), 12)} ${duo(a, b, (c) => pc(per(c, 'poss')), 12)} ${duo(a, b, (c) => f1(c.spell), 14)}`), head = () => console.log(`  ${''.padEnd(30)} ${'G-B-M'.padEnd(20)} ${'puan'.padEnd(13)} ${'gol'.padEnd(23)} ${'şut'.padEnd(20)} ${'pas'.padEnd(12)} ${'top'.padEnd(12)} şutsuz en uzun süre, dk`);
  const before = await play(ALL, cells), now = await play([], cells); console.log(`\n3. Maçlar, ${4 * N}'şer (KOLAY ${4 * Math.ceil(N / 2)}): teamwork.ts olmadan → bugün`); head(); cells.forEach((c, i) => show(`${c.name}, ${c.who}`, before[i], now[i]));
  if (apart) { const C = cells.filter((c) => c.name === 'ORTA' && ['ilk akşam', 'alışmış', 'bot Q yok'].includes(c.who)); console.log('\n   Her parça tek başına, ORTA'); head(); for (const part of ALL) { const only = await play(ALL.filter((k) => k !== part), C); C.forEach((c, i) => show(`${part}: ${c.who}`, before[cells.indexOf(c)], only[i])); } }

  console.log('\nsınırlar'); const of = (name: string, who: string) => cells.findIndex((c) => c.name === name && c.who === who), was = (name: string, who: string) => before[of(name, who)], is = (name: string, who: string) => now[of(name, who)];
  check('KOLAY: aynı eller, maçlar adım adım aynı', cells.every((c, i) => c.name !== 'KOLAY' || before[i].prints === now[i].prints)); check('iki takımın oyuncuları her maçta birebir aynı', [...before, ...now].every((c) => !c.row.sum.uneven));
  const m = is('ORTA', 'alışmış'), m0 = was('ORTA', 'alışmış'); check('ORTA: alışmış oyuncuyla çekişmeli (levels.ts sınırı)', points(m) > 0.45 && points(m) < 0.8, `${pc(points(m0))} → ${pc(points(m))}`); check('ORTA: rakip daha çok şut bulur', per(m, 'sa') > per(m0, 'sa'), `${f1(per(m0, 'sa'))} → ${f1(per(m, 'sa'))}`);
  check('ORTA: hücum etmek yine gol getirir', per(m, 'gf') > 1.2, `maç başına ${f2(per(m, 'gf'))}`); check('ORTA: şutsuz geçen süre uzamaz', m.spell < m0.spell + 3, `${f1(m0.spell)} → ${f1(m.spell)} dk`); for (const who of ['bot Q yok', 'Q asılan']) check(`ORTA: ${who} daha az kazanır`, points(is('ORTA', who)) < points(was('ORTA', who)), `${pc(points(was('ORTA', who)))} → ${pc(points(is('ORTA', who)))}`);
  const first = ['ilk akşam', 'ilk akşam, E'].map((w) => is('ORTA', w)); check('ORTA: ilk akşam oyunda kalır (levels.ts sınırı)', points(first[0]) > 0.12 && points(first[1]) > 0.04 && first.some((c) => c.row.w / c.row.n > 0.05) && first.every((c) => per(c, 'gf') > 0.9 && per(c, 'ga') < 4), first.map((c) => `${pc(points(c))}, gol ${f1(per(c, 'gf'))}-${f1(per(c, 'ga'))}`).join('; '));
  const good = (points(is('ZOR', 'usta pas')) + points(is('ZOR', 'usta çalım'))) / 2; check('ZOR: ustalar maça ortak olur', good > 0.35, pc(good)); check('ZOR, ORTA’dan kolay değil', ['ilk akşam', 'alışmış', 'usta çalım', 'bot Q yok'].every((w) => points(is('ZOR', w)) <= points(is('ORTA', w)) + 0.06), ['ilk akşam', 'alışmış', 'usta çalım', 'bot Q yok'].map((w) => `${pc(points(is('ORTA', w)))} / ${pc(points(is('ZOR', w)))}`).join(', '));
  const one = [cells[of('ORTA', 'alışmış')]]; check('aynı tohum aynı maç', (await play([], one))[0].prints === m.prints);
  console.log(`\n${bad ? `${bad} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
}
