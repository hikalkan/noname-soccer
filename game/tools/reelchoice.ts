// node --experimental-transform-types tools/reelchoice.ts - which four moments tell a match at its end (src/game/reel.ts), without a browser
// 1. MOLEN - ARNO 4-2, moment by moment from the places in mac4-2.log: what the value alone would pick, and what is shown   2. the rules of the choice, each in a match of its own. Everything is played for either side
import { F } from '../src/game/field.ts';
import { Tape } from '../src/game/highlight.ts';
import { POOL, Reel, SHOW, type Clip, type Source } from '../src/game/reel.ts';
import type { KickKind } from '../src/game/types.ts';

const DT = 1 / 60, V = 24, AIM = 3, hyp = Math.hypot; let bad = 0; const ok = (name: string, good: boolean, note: unknown = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(74)} ${note}`); };
const BLANK: Source = { take: (from, n) => ({ from, n, rec: new Float32Array(0), ball: new Float32Array(0) }) };

/** One moment: the minute, which side strikes, who of them, what becomes of it, and from where: metres from the line, and to the side for somebody who looks at the goal. far = metres the keeper flies. Without a period it is one of the first two */
interface Act { min: number; t: 0 | 1; by: number; end: 'goal' | 'save' | 'so'; dist: number; side?: number; how?: KickKind; hot?: boolean; pen?: boolean; far?: number; period?: number }
interface Played { R: Reel; /** what each of them was worth when it was kept, by its minute */ worth: Map<number, number>; most: number }
/** as much of a match as Reel can see of it. flip = the two sides have changed places */
function play(acts: Act[], flip = false): Played {
  const ps = Array.from({ length: 22 }, (_, id) => ({ id, team: id > 10 ? 1 : 0, idx: id % 11, x: 0, z: ((id % 11) - 5) * 3, save: null as any })), b: any = { x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, owner: null, shot: null }, S: any = { ps, dir: [1, -1], ball: b, events: [], score: [0, 0], minute: 0, period: 1, /* the clock of ledger.ts, in minutes */ get len() { return this.period > 2 ? 15 : 45; }, get time() { return this.minute - [0, 45, 90, 105][this.period - 1]; }, lastMinute: false, so: null, set: null, phase: 'play', lastShot: null, goalX: (t: number) => S.dir[t] * F.HX, gk: (t: number) => ps[t * 11] };
  const T = new Tape(), R = new Reel(), worth = new Map<number, number>(); let most = 0;
  const tick = (n: number, e?: unknown) => { for (let i = 0; i < n; i++) { b.x += b.vx * DT; b.z += b.vz * DT; if (!i && e) S.events.push(e); R.step(S, T, BLANK); S.events.length = 0; T.push(b, ps); most = Math.max(most, R.pool.length); } };
  for (const a of acts) {
    const t = flip ? 1 - a.t : a.t, by = ps[t * 11 + a.by], gk = ps[(1 - t) * 11], { how = 'shot', hot = false, side = 0, pen = false } = a, l = hyp(a.dist, AIM - side);
    S.minute = a.min - 0.5; S.period = a.period ?? (a.min > 45 ? 2 : 1); S.dir = S.period % 2 ? [1, -1] : [-1, 1]; S.lastMinute = (S.period === 2 && S.minute >= 88) || (S.period === 4 && S.minute >= 118); const s = S.dir[t]; S.so = a.end === 'so' ? { end: s } : null;
    Object.assign(b, { x: s * (F.HX - a.dist), z: s * side, vx: 0, vz: 0 }); by.x = b.x; by.z = b.z; T.cut(); tick(270);
    S.lastShot = { by }; b.shot = { by, pen, fine: false }; b.vx = (s * V * a.dist) / l; b.vz = (s * V * (AIM - side)) / l; tick(1, { e: 'kick', kind: how, p: by, power: 0.8, hot, v: V }); while (s * b.x < F.HX + (a.end === 'save' ? -1 : 0.15)) tick(1);
    if (a.end === 'save') { gk.save = { kind: 'low', side: 1, x: b.x, y: 1, z: b.z, x0: b.x, z0: b.z - s * (a.far ?? 1), shot: true, out: 'parry', done: true }; b.vx = -s * 5; b.vz = s * 9; tick(1, { e: 'save', gk, by, caught: false, hot, kind: 'low' }); }
    else { b.vx = b.vz = 0; if (a.end === 'goal') S.score[t]++; tick(1, a.end === 'goal' ? { e: 'goal', team: t, by, own: false, hot, dist: pen ? 11 : hyp(a.dist, side), how, pen } : { e: 'so', team: t, by, gk, ok: true, how: 'goal', why: '', fine: false, last: true }); }
    tick(40); tick(1, { e: 'phase', p: 'kickoff' }); for (const c of R.pool) worth.set(c.min, c.worth);
  }
  return { R, worth, most };
}
const NAME = { goal: 'gol', save: 'kurtarış', line: 'çizgi', post: 'direk', miss: 'az fark' }, mins = (L: readonly Clip[]) => L.map((c) => c.min).sort((a, b) => a - b).join(' '), say = (L: readonly Clip[]) => L.map((c) => `${c.so ? 'P' : c.min + "'"} ${NAME[c.kind]} ${c.worth.toFixed(2)}`).join(', ');
/** What is shown of it, and what holds for every match: the same for the other side, the play of the match is there and comes first if it has not been seen, then the order of the match, nothing twice, and never more than there is room for */
function shown(name: string, acts: Act[]): Clip[] {
  const [p, q] = [false, true].map((f) => play(acts, f)), L = p.R.show(), M = q.R.show(), top = p.R.best(), order = (l: Clip[]) => l.every((c, i) => !i || c.cut.from > l[i - 1].cut.from); p.R.seen = true; const seen = p.R.show();
  ok(`${name}: iki taraf için de aynı seçim`, L.length > 0 && L.length === M.length && L.every((c, i) => c.min === M[i].min && c.kind === M[i].kind && c.hero.team !== M[i].hero.team && c.hero.idx === M[i].hero.idx && Math.abs(c.worth - M[i].worth) < 1e-9), say(seen));
  ok(`${name}: maçın hareketi içinde, sıra ve sınırlar doğru`, L[0] === p.R.pool[0] && (!top || seen.includes(top)) && order(L.slice(1)) && order(seen) && new Set(seen).size === seen.length && seen.length === Math.min(SHOW, p.R.pool.length) && p.most <= POOL && q.most <= POOL, `havuzda en çok ${p.most}`); return seen;
}

// ---------------------------------------------------------------- 1. the match that has shown it
console.log('1. MOLEN - ARNO 4-2');
{
  const L: Act[] = [
    { min: 12, t: 0, by: 9, end: 'goal', dist: 25, side: 7 }, { min: 40, t: 0, by: 9, end: 'goal', dist: 26, side: 5, hot: true /* the log does not say so, but only then it is the play of the match */ }, { min: 44, t: 1, by: 9, end: 'goal', dist: 14, side: -8, hot: true },
    { min: 63, t: 0, by: 9, end: 'save', dist: 11, pen: true }, { min: 64, t: 0, by: 2, end: 'goal', dist: 10, side: -1, how: 'volley' }, { min: 71, t: 1, by: 6, end: 'goal', dist: 13, side: 1, how: 'volley' }, { min: 93, t: 0, by: 10, end: 'save', dist: 20, side: -12, far: 2.3 }, { min: 94, t: 0, by: 10, end: 'goal', dist: 9, side: 7, how: 'header' },
  ], { worth, R } = play(L), old = [...worth].sort((a, b) => b[1] - a[1]).slice(0, SHOW).map(([m]) => m).sort((a, b) => a - b).join(' '), S = shown('4-2', L);
  console.log(`       değerler: ${[...worth].sort((a, b) => a[0] - b[0]).map(([m, w]) => `${m}' ${w.toFixed(3)}`).join(', ')}`);
  ok('yalnız değere göre: günlükteki eski dörtlü', worth.size === L.length && old === '12 40 44 63', old); ok('maçın hareketi değişmedi', R.best()?.min === 40);
  ok('aynı köşeden ikinci frikik yok; 3-2 ve 4-2 özette', mins(S) === '40 63 71 94', mins(S)); ok('iki takımın da kahramanı var', new Set(S.map((c) => c.hero.team)).size === 2);
}

// ---------------------------------------------------------------- 2. the rules
console.log('\n2. Kurallar');
{
  const first: Act = { min: 20, t: 0, by: 9, end: 'goal', dist: 25, side: 7 }, last: Act = { ...first, min: 91 }, L: Act[] = [first, { min: 35, t: 1, by: 8, end: 'goal', dist: 12, how: 'volley' }, { min: 50, t: 1, by: 7, end: 'goal', dist: 12, how: 'volley' }, { min: 70, t: 0, by: 5, end: 'goal', dist: 8, how: 'header' }];
  const twin = shown('devreden sonra aynı yer', [...L, last]); ok('ikizlerden iyisi kalır: son dakikadaki galibiyet golü', mins(twin) === '35 50 70 91', mins(twin));
  const side = play([...L, { ...last, side: -7 }]).R.show(), man = play([...L, { ...last, by: 10 }]).R.show(); ok('öbür köşe ya da başka oyuncu ikiz değildir', [side, man].every((l) => mins(l) === '20 35 70 91'), `${mins(side)} | ${mins(man)}`);
  const few = shown('az an', [first, last]); ok('başka an yoksa ikizlerin ikisi de gösterilir', mins(few) === '20 91');
}
{
  const S = shown('erken röveşata', [{ min: 20, t: 0, by: 9, end: 'goal', dist: 12, how: 'bicycle' }, { min: 59, t: 1, by: 8, end: 'goal', dist: 24, hot: true }, { min: 80, t: 0, by: 7, end: 'goal', dist: 12 }, { min: 84, t: 1, by: 6, end: 'goal', dist: 12 }, { min: 87, t: 0, by: 5, end: 'goal', dist: 12 }, { min: 93, t: 0, by: 4, end: 'goal', dist: 12 }]);
  ok('olağanüstü olan, son dakikaların kalabalığında kaybolmaz', [20, 59].every((m) => S.some((c) => c.min === m)), mins(S));
}
{
  const S = shown('kopmuş maç', [10, 20, 30, 40, 91].map((min, i): Act => ({ min, t: 0, by: 9 - i, end: 'goal', dist: 12 }))); ok('kopmuş maçın son golü geç olduğu için öne geçmez', mins(S) === '10 20 30 40', mins(S));
}
{
  const S = shown('uzatma ve seri', [{ min: 30, t: 0, by: 9, end: 'goal', dist: 22, hot: true }, { min: 85, t: 1, by: 8, end: 'goal', dist: 12 }, { min: 100, t: 0, by: 7, end: 'goal', dist: 12, period: 3 }, { min: 118, t: 1, by: 6, end: 'goal', dist: 12, how: 'volley', period: 4 }, { min: 120, t: 0, by: 5, end: 'so', dist: 11, pen: true, period: 5 }]);
  ok('seriyi bitiren vuruş ve uzatmanın son golü özette', S.length === SHOW && S.at(-1)!.so && S.some((c) => c.min === 118), mins(S));
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
