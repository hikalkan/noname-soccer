// node tools/vision.ts [matches] - do the men round the first defender have eyes of their own, or do they all turn in the same breath?
// Every measurement is a pair, as in reaction.ts: the same men, the same seed, the same run up to one moment. Then somebody turns in one of them and runs on in the other, and the first step in which a defender
// wants something else is the first step in which he has reacted. Here it is not the first man that counts but the one behind him, the one beside him, the one with his back to it and the one who marks a runner.
// 1. the second man and the last one, by what they can see: how late, how often in the same breath as the first, how often before the ball has moved
// 2. a runner without the ball, in front of his marker and behind his back    3. a loose ball: nobody may be any slower to it
// 4. one man and the next: nobody sees it sooner than another, only later without breath    5. what has to stay: no look at the buttons, the same match twice, the pitch turned round
// 6. whole matches with tools/bot.js, every one of them played twice, by the game as it is and by the same game without these eyes: shots, xG and goals stay what they are
// BEFORE is what this very file measured before these men had eyes. Passing, first touch and more have changed since, so its matches are only shown and no longer compared with. Every limit is checked; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { Rng } from '../src/core/math.ts';
import { tempo } from '../src/game/glance.ts';
import { Ledger } from '../src/game/ledger.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, started = Date.now(), G = globalThis as any;
let broken = 0;
const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(66)} ${value}`); };
const pick = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN;
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1), share = (a: boolean[]) => mean(a.map(Number));
const pc = (x: number) => `%${Math.round(100 * x)}`, ms = (x: number) => `${Math.round(1000 * x)}`;
const LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const;
/** KOLAY, ORTA, ZOR. xg = of the person and of the computer in 48 matches, luck = standard error of the two */
const BEFORE = { same: [0.15, 0.49, 0.25], early: [0.12, 0.11, 0.06], mid: [0.4, 0.267, 0.283], loose: 0.067, cut: [0.45, 0.017, 0.017], xg: [[5.55, 0.52], [2.49, 1.21], [2.01, 1.7]], luck: [[0.23, 0.08], [0.15, 0.12], [0.13, 0.14]] };

type Way = [number, number];
/** a man on the pitch at the start: x = towards the goal that is attacked, z = to the side, v = along x */
type Spot = { at: Way; v: number };
/** degrees between where his hips point and that place */
const aside = (p: Pl, x: number, z: number) => { const a = Math.atan2(x - p.x, z - p.z) - p.face; return (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180) / Math.PI; };
/** a match with nobody on the pitch but these men */
function stage(level: number, seed: number, u: number, w: number, men: [number, Spot][], R: Rng, Game = Sim) {
  const s = new Game({ half: 600, difficulty: level, seed, human: true }, [0.8, 0.8]); s.phase = 'play'; s.set = null; s.dir = [u, -u]; s.tackle = s.slide = () => {}; s.clinch.charge = () => false; for (const p of s.ps) { s.resetPl(p); p.off = true; }
  for (const [id, { at, v }] of men) Object.assign(s.ps[id], { off: false, x: (at[0] + R.range(-0.5, 0.5)) * u, z: (at[1] + R.range(-0.4, 0.4)) * w, vx: v * u, face: ((v < 0 || (!v && id > 10) ? -1 : 1) * u * Math.PI) / 2, power: 1, speed: 1, skill: 0.8, think: R.range(0, 0.14), ph: R.next() });
  for (const p of s.ps) s.plan[p.id] = { x: p.x, z: p.z, run: false }; s.ctrl = s.ps[7]; s.sinceKick = 9; s.had = 0; s.wonAt = -9; return s;
}

// ------------------------------------------------------------------ 1. the men round the first defender
/** where the man with the ball runs `t` seconds after the moment */
const TURNS: Record<string, (t: number) => Way> = { 'kır 90°': () => [0, 1], 'geri dön': (t) => (t < 0.45 ? [-1, 1] : [0, 1]), 'dur': () => [0, 0], 'çapraz': () => [1, 1] };
const FIRST = 18, LAST = 14;
const PLACES: Record<string, { run: number; first: Spot; second: Spot; last: Spot }> = {
  'arkada': { run: 6, first: { at: [8.5, 0.3], v: -5 }, second: { at: [12.5, 0.2], v: 0 }, last: { at: [21, -1], v: 0 } },
  'yanda': { run: 6, first: { at: [8, -1.5], v: -4 }, second: { at: [8, 3], v: -4 }, last: { at: [20, -1], v: 0 } },
  'geri koşan': { run: 8, first: { at: [2.4, -1.8], v: 7 }, second: { at: [2.5, 3.5], v: 8 }, last: { at: [16, 0], v: 3 } },
  'uzaktan dönen': { run: 7.5, first: { at: [5, 0.5], v: 0 }, second: { at: [-1, 6], v: 8 }, last: { at: [17, 1], v: 2 } },
};
interface Case { level: number; place: string; turn: string; side: 1 | -1; seed: number; flip?: boolean; /** the second man has no breath left when it happens */ tired?: boolean; /** what the arrows say after the moment while the legs run straight on */ keys?: Way; /** another game than the one that is played, see section 6 */ game?: typeof Sim }
/** what each of the three wants, step by step after the moment, where they and the ball are, and what the second one can see when it begins */
interface Film { wish: Way[][]; at: Way[][]; ball: Way[]; /** one of the first two touches the man with the ball, so he does not have to see him, or the ball is gone */ felt: boolean[]; /** all that can be seen or felt of him and the ball */ body: string[]; angle: number; hidden: boolean; roles: boolean }
function film(c: Case, turns: boolean, seconds = 1): Film {
  const R = new Rng(c.seed * 31 + 5), u = c.flip ? -1 : 1, w = u * c.side, P = PLACES[c.place], X = -14 + (c.seed % 3) * 9, Z = c.side * ((c.seed % 4) * 4 - 6), man = 13, spot =(q: Spot): Spot => ({ at: [q.at[0] + X, q.at[1] + Z * c.side], v: q.v });
  const s = stage(c.level, c.seed, u, w, [[7, { at: [X, Z * c.side], v: P.run }], [FIRST, spot(P.first)], [man, spot(P.second)], [LAST, spot(P.last)]], R, c.game), a = s.ps[7], D = [s.ps[FIRST], s.ps[man], s.ps[LAST]], I = newInput(); s.putBall(a.x + 0.6 * u, a.z); s.gain(a); a.ownT = 1;
  let way: Way = [1, 0]; const steer = (p: { mx: number; mz: number }, q: Way) => { const l = Math.max(1, hyp(...q)); p.mx = (q[0] / l) * u; p.mz = (q[1] / l) * w; }, guide = s.clinch.guide.bind(s.clinch);
  if (c.keys) s.clinch.guide = (dt) => { const m = { mx: 0, mz: 0 }; steer(m, [1, 0]); a.wx = m.mx; a.wz = m.mz; guide(dt); };
  const out: Film = { wish: [[], [], []], at: [[], [], []], ball: [], felt: [], body: [], angle: 0, hidden: false, roles: false }; let from = -1; I.sprint = P.run > 7;
  for (let k = 0; k < 200; k++) {
    const d = hyp(a.x - D[0].x, a.z - D[0].z), t = (k - from) * DT; if (from < 0 && k > 24 && (d < 3.4 || k >= 54)) {
      from = k; const q = D[1], dx = a.x - q.x, dz = a.z - q.z, l = hyp(dx, dz), f = ((D[0].x - q.x) * dx + (D[0].z - q.z) * dz) / l; out.angle = aside(q, a.x, a.z); out.hidden = f > 0.5 && f < l - 0.3 && Math.abs((D[0].x - q.x) * dz - (D[0].z - q.z) * dx) / l < 0.45; out.roles = s.press[1] === D[0] && s.cover[1] === q && s.sweep[1] === D[2]; }
    if (from === k && c.tired) s.clinch['wind'][man] = 0.1; if (from >= 0 && (k - from) * DT >= seconds) break; way = from >= 0 && turns ? TURNS[c.turn](t) : [1, 0]; steer(I, from >= 0 && c.keys ? c.keys : way); s.step(DT, I); s.events.length = 0;
    if (from >= 0) { D.forEach((p, i) => { out.wish[i].push([p.wx * u, p.wz * w]); out.at[i].push([p.x * u, p.z * w]); }); out.ball.push([s.ball.x * u, s.ball.z * w]); out.body.push([a.x, a.z, a.face, a.rub.lean, s.ball.x, s.ball.y, s.ball.z].join()); out.felt.push(D[0].rub.foe === a || D[1].rub.foe === a || s.ball.owner !== a); }
  }
  return out;
}
const apart = (a: Way[], b: Way[], by: number) => { for (let i = 0; i < Math.min(a.length, b.length); i++) if (hyp(a[i][0] - b[i][0], a[i][1] - b[i][1]) > by) return (i + 1) * DT; return 1; };
interface Pair { c: Case; /** seconds until each of the three wants something else */ t: number[]; ball: number; sees: 'açık' | 'perdeli' | 'arkası dönük'; /** they were first, second and last man when it began, and neither of the first two touched him before he had reacted */ fit: boolean }
function pair(c: Case): Pair { const T = film(c, true), S = film(c, false), t = [0, 1, 2].map((i) => apart(T.wish[i], S.wish[i], 0.15)), n = Math.round(Math.max(t[0], t[1]) / DT); return { c, t, ball: apart(T.ball, S.ball, 0.15), sees: S.angle > 110 ? 'arkası dönük' : S.hidden ? 'perdeli' : 'açık', fit: S.roles && ![...T.felt.slice(0, n), ...S.felt.slice(0, n)].some(Boolean) }; }

const cases: Case[] = []; for (const [, level] of LEVELS) { let seed = 0; for (const place in PLACES) for (const turn in TURNS) for (const side of [1, -1] as const) for (let i = 0; i < 10; i++) cases.push({ level, place, turn, side, seed: 300 + seed++ }); }
const pairs = cases.map(pair).filter((p) => p.fit), SEES = ['açık', 'perdeli', 'arkası dönük'] as const;
/** in the same breath: no more than two steps apart */ const TOGETHER = 2.5 * DT;
const sum = (P: Pair[], i = 1) => { const t = P.map((p) => p.t[i]); return { n: P.length, first: pick(P.map((p) => p.t[0])), mid: pick(t), low: pick(t, 0), same: share(P.map((p) => p.t[i] < 1 && Math.abs(p.t[i] - p.t[0]) < TOGETHER)), early: share(P.map((p) => p.t[i] < p.ball)), before: share(P.map((p) => p.t[i] < p.t[0] - TOGETHER)) }; };
console.log(`1. Birinci adamın yanındakiler (${pairs.length} eş çift, topu tuşla süren oyuncuya karşı)`);
const line = (name: string, x: ReturnType<typeof sum>) => x.n && console.log(`  ${name.padEnd(24)} ${String(x.n).padStart(4)} çift   birinci ${ms(x.first).padStart(4)}   o ${ms(x.mid).padStart(4)} ms (en az ${ms(x.low)})   aynı nefeste ${pc(x.same).padEnd(4)}   birinciden önce ${pc(x.before).padEnd(4)}   top dönmeden ${pc(x.early)}`);
for (const [name, level] of LEVELS) { const P = pairs.filter((p) => p.c.level === level); line(`${name} ikinci adam`, sum(P)); for (const k of SEES) line(`  ${k}`, sum(P.filter((p) => p.sees === k))); for (const k in PLACES) line(`  (${k})`, sum(P.filter((p) => p.c.place === k))); line(`${name} son adam`, sum(P, 2)); }
{
  const of = (i: number) => LEVELS.map(([, level]) => sum(pairs.filter((p) => p.c.level === level), i)), S = of(1), L = of(2), all = (f: (x: ReturnType<typeof sum>) => number, by = pc) => S.map((x) => by(f(x))).join(' / '), was = (a: number[], by = pc) => `önce ${a.map(by).join(' / ')}`, open = LEVELS.map(([, level]) => sum(pairs.filter((p) => p.c.level === level && p.sees === 'açık')).mid);
  check('ikinci adam birinciyle aynı nefeste en çok %10', S.every((x) => x.same <= 0.1), `${all((x) => x.same)}, ${was(BEFORE.same)}`);
  check('birinciden önce hiç denecek kadar az, top dönmeden hiç', S.every((x) => x.before <= 0.02 && !x.early), `${all((x) => x.before)}, ${was(BEFORE.early)}`);
  check('hiçbir ikinci ya da son adam 200 ms dolmadan', [...S, ...L].every((x) => x.low >= 0.2), `ikinci ${all((x) => x.low, ms)}, son ${L.map((x) => ms(x.low)).join(' / ')} ms`);
  check('ama kısa fark: birinciden en çok 250 ms sonra', S.every((x) => x.mid - x.first <= 0.25), `${all((x) => x.mid - x.first, ms)} ms, ${was(BEFORE.mid.map((x, i) => x - S[i].first), ms)}`);
  check('topu açıkça gören: iyi olan 400 ms içinde, zorluk arttıkça çabuk', open[2] <= 0.4 && open[0] > open[1] && open[1] > open[2], `${open.map(ms).join(' / ')} ms`);
}

// ------------------------------------------------------------------ 2. a runner without the ball
/** where he is, how he strolls until the moment, how he runs then, and how many steps that is after the start */
const RUNS: Record<string, { from: Way; him: Way; jog: Way; go: Way; when: number }> = { 'sırtından': { from: [20, -7.5], him: [18.5, -5.5], jog: [0, 0], go: [1, 0.6], when: 7 }, 'arkasından içeri': { from: [20, -8.5], him: [18.5, -6], jog: [0, 0], go: [0.2, 1], when: 7 }, 'önünden': { from: [10, -7], him: [16, -6], jog: [0.3, 0], go: [1, 0.8], when: 42 }, 'geri gelen': { from: [15, -8], him: [16, -6], jog: [0.5, 0], go: [-1, 0.3], when: 42 } };
/** eyes: what the marker has in front of him until the moment. The same scene twice, only his hips point another way: whatever lies between the two is what he sees */
interface Mark { level: number; run: string; seed: number; eyes?: 'man' | 'ball'; flip?: boolean; game?: typeof Sim }
function marker(c: Mark, turns: boolean) {
  const R = new Rng(c.seed * 17 + 3), u = c.flip ? -1 : 1, q = RUNS[c.run], X = (c.seed % 3) * 5 - 5, s = stage(c.level, c.seed, u, u, [[7, { at: [X + 4, 0], v: 0 }], [9, { at: [q.from[0] + X, q.from[1]], v: q.jog[0] && 2 }], [18, { at: [X + 7, 0], v: 0 }], [17, { at: [X + 10, 3], v: 0 }], [13, { at: [X + 19, 1.5], v: 0 }], [14, { at: [q.him[0] + X, q.him[1]], v: 0 }]], R, c.game);
  const a = s.ps[7], r = s.ps[9], m = s.ps[14], I = newInput(), guide = s.clinch.guide.bind(s.clinch), wish: Way[] = []; s.putBall(a.x + 0.5 * u, a.z); s.gain(a); a.ownT = 1; let way: Way = q.jog, his = false;
  s.clinch.guide = (dt) => { const l = Math.max(1, hyp(...way)); r.wx = (way[0] / l) * u; r.wz = (way[1] / l) * u; r.run = way === q.go; r.shuffle = false; guide(dt); };
  const N = q.when + (c.seed % 6); for (let k = 0; k < N + 60; k++) { if (k === N) { his = s.press[1] !== m && s.cover[1] !== m && s.sweep[1] !== m && hyp(m.x - r.x, m.z - r.z) < 11; if (turns) way = q.go; } if (k <= N && c.eyes) { const e = c.eyes === 'man' ? r : a; m.face = Math.atan2(e.x - m.x, e.z - m.z); } s.step(DT, I); s.events.length = 0; if (k >= N) wish.push([m.wx * u, m.wz * u]); }
  return { wish, his };
}
const markers = (game?: typeof Sim) => LEVELS.flatMap(([, level]) => Object.keys(RUNS).flatMap((run) => (RUNS[run].when < 20 ? (['man', 'ball'] as const) : [undefined]).flatMap((eyes) => Array.from({ length: 60 }, (_, i): Mark => ({ level, run, eyes, seed: 700 + i, game }))))).map((c) => { const T = marker(c, true), S = marker(c, false); return { c, t: apart(T.wish, S.wish, 0.15), his: S.his }; }).filter((m) => m.his), marked = markers();
console.log(`\n2. Topsuz koşu, markaj (${marked.length} eş çift)`); const runs = (level: number, eyes?: 'man' | 'ball', M = marked) => M.filter((m) => m.c.level === level && m.c.eyes === eyes).map((m) => m.t);
for (const [name, level] of LEVELS) for (const [what, eyes] of [['önündeki adam', undefined], ['ardındaki, ona bakıyor', 'man'], ['ardındaki, topa bakıyor', 'ball']] as const) { const t = runs(level, eyes); console.log(`  ${name.padEnd(6)} ${what.padEnd(24)} ${String(t.length).padStart(4)} çift   ${ms(pick(t)).padStart(4)} ms (en az ${ms(pick(t, 0))}, onda biri ${ms(pick(t, 0.1))}, onda dokuzu ${ms(pick(t, 0.9))})   anında ${pc(share(t.map((x) => x < 0.1)))}`); }
{
  const more = LEVELS.map(([, level]) => pick(runs(level, 'ball')) - pick(runs(level, 'man'))); check('ORTA ve ZOR: gözü topta olan, arkasından kaçanı daha geç görür', more[1] >= 0.03 && more[2] >= 0.03, `${more.map(ms).join(' / ')} ms, önce 0 / 0 / 0`);
  check('hiçbir marker 100 ms dolmadan', marked.every((m) => m.t > 0.099), `en az ${ms(pick(marked.map((m) => m.t), 0))} ms, önce 67`);
}

// ------------------------------------------------------------------ 3. nobody's ball
/** seconds until he goes for a ball that somebody else's foot has just sent another way; `back` = he looks the other way */
function loose(level: number, seed: number, back: boolean) {
  const R = new Rng(seed * 13 + 1), side = seed % 2 ? 1 : -1, s = stage(level, seed, 1, 1, [[7, { at: [-30, 20], v: 0 }], [18, { at: [6, 0], v: 0 }]], R), p = s.ps[18], b = s.ball, I = newInput(); s.putBall(-5, 0); b.lastTeam = 0; b.last = s.ps[7]; p.face = back ? Math.PI / 2 : -Math.PI / 2; for (let k = 0; k < 12; k++) { p.wx = p.wz = 0; s.step(DT, I); p.face = back ? Math.PI / 2 : -Math.PI / 2; p.vx = p.vz = 0; p.x = 6; p.z = 0; }
  b.vx = 9; b.vz = side * R.range(3.5, 5); s.sinceKick = 0; s.turnedAt = s.now; for (let k = 0; k < 90; k++) { s.step(DT, I); if (p.vz * side > 0.8 || b.owner === p) return (k + 1) * DT; } return 1.5;
}
const balls = LEVELS.map(([, level]) => [false, true].map((back) => pick(Array.from({ length: 40 }, (_, i) => loose(level, 900 + i, back))))); console.log(`\n3. Seken top: önünde ${balls.map((x) => ms(x[0])).join(' / ')} ms, arkasında ${balls.map((x) => ms(x[1])).join(' / ')} ms`);

/** the same pass, only at the last moment to the other man: seconds from the boot until each of four defenders wants something else than when it goes to the first one */
function late(level: number, seed: number, game?: typeof Sim) {
  const go = (to: number) => {
    const R = new Rng(seed * 23 + 7), s = stage(level, seed, 1, 1, [[7, { at: [0, 0], v: 3 }], [9, { at: [9, 9], v: 0 }], [10, { at: [9, -9], v: 0 }], [18, { at: [5, 0.5], v: 0 }], [17, { at: [8, 3], v: 0 }], [13, { at: [16, 4], v: 0 }], [14, { at: [16, -4], v: 0 }]], R, game), a = s.ps[7], D = [18, 17, 13, 14].map((i) => s.ps[i]), I = newInput(), out: Way[][] = [[], [], [], []]; s.putBall(a.x + 0.5, a.z); s.gain(a); a.ownT = 1; let hit = -1; I.mx = 1;
    for (let k = 0; k < 110; k++) { if (k === 24) s.startKick(a, 'pass', 0.4, 0, 0, s.ps[to]); s.step(DT, I); if (hit < 0 && k > 24 && !s.ball.owner) hit = k; s.events.length = 0; D.forEach((p, i) => out[i].push([p.wx, p.wz])); } return { hit, out };
  }, A = go(9), B = go(10); return A.hit < 0 || B.hit < 0 ? [] : A.out.map((w, i) => { for (let k = 0; k < 50; k++) { const x = w[A.hit + k], y = B.out[i][B.hit + k]; if (!x || !y) break; if (hyp(x[0] - y[0], x[1] - y[1]) > 0.3) return k * DT; } return 1; });
}
const passes: number[][][] = []; for (const [name, level] of LEVELS) { const L = Array.from({ length: 60 }, (_, i) => late(level, 1100 + i)).filter((x) => x.length), each = [0, 1, 2, 3].map((i) => L.map((x) => x[i])); passes.push(each); console.log(`  ${name.padEnd(6)} son an değişen pas (${L.length}): ${each.map((t) => `${ms(pick(t))} (en az ${ms(pick(t, 0))})`).join('  ')} ms`); }
check('seken topa kimse daha geç gitmiyor', balls.flat().every((t) => t <= BEFORE.loose + 0.001), `en çok ${ms(Math.max(...balls.flat()))} ms, önce ${ms(BEFORE.loose)}`);
{ const cut = passes.map((p) => [...p[2], ...p[3]]); check('pası kesen ayak çıkmadan bilmiyor, ama kesmeye de yetişiyor (ORTA, ZOR)', cut.slice(1).every((t) => pick(t, 0) >= 0.12 && pick(t) <= 0.3), `${cut.map((t) => ms(pick(t))).join(' / ')} ms, önce ${BEFORE.cut.map(ms).join(' / ')}`); }

// ------------------------------------------------------------------ 4. one man and the next
/** the same second man in the same scenes, only how much breath he has left is another: seconds on average, for one set of seeds */
const WHO: [string, Pick<Case, 'tired'>][] = [['dinlenmiş', {}], ['nefesi bitmiş', { tired: true }]];
const each = (level: number, set: number, game?: typeof Sim) => WHO.map(([, who]) => mean(Object.keys(TURNS).flatMap((turn) => ([1, -1] as const).flatMap((side) => ['arkada', 'yanda'].flatMap((place) => Array.from({ length: 20 } /* the difference is smaller than one step, a few scenes do not show it */, (_, i) => pair({ level, place, turn, side, seed: set + i, game, ...who }))))).filter((p) => p.fit).map((p) => p.t[1])));
const people = LEVELS.map(([, level]) => [each(level, 500), each(level, 800)]); console.log('\n4. Kişi farkı (aynı ikinci adam, yalnız nefesi başka; iki ayrı tohum kümesi)'); LEVELS.forEach(([name], i) => console.log(`  ${name.padEnd(6)} ${WHO.map(([who], k) => `${who} ${ms(people[i][0][k])}/${ms(people[i][1][k])}`).join('   ')} ms`));
{
  const s = stage(0.76, 500, 1, 1, [], new Rng(1)), eyes = [1, 0.5, 0.1].map((wind) => new Set(s.ps.map((p) => { s.clinch['wind'][p.id] = wind; return tempo(s, p); }))); check('aynı nefesle herkes aynı sürede görür: her numara, iki takım', eyes.every((e) => e.size === 1), `nefes tam, yarım, bitik: ${eyes.map((e) => [...e].map((x) => x.toFixed(2)).join(' ')).join(' / ')} katı`);
  const sets = people.flat(); check('nefesi biten daha geç; iki tohum kümesinde de', sets.every(([a, b]) => b > a), `${sets.map(([a, b]) => ms(b - a)).join(' / ')} ms`);
}

// ------------------------------------------------------------------ 5. what has to stay
/** the arrows point another way from the moment on while the legs run straight on: the first step in which one of the three wants something else, and the first in which there is anything to be seen of it (his weight on a shoulder, the ball let go). 99 = never */
const SOME = cases.filter((_, i) => i % 11 === 0), arrows = SOME.map((c) => { const [A, B] = ([[-1, 1], [1, 0]] as Way[]).map((keys) => film({ ...c, keys }, false)), first = (n: (f: Film, k: number) => string) => { const k = A.body.findIndex((_, i) => n(A, i) !== n(B, i)); return k < 0 ? 99 : k; }; return { wish: first((f, k) => f.wish.map((w) => w[k]).join()), seen: first((f, k) => f.body[k]) }; });
const read = arrows.filter((a) => a.wish < a.seen).length, blind = arrows.filter((a) => a.seen === 99).length;
/** the same scene on the pitch turned round by half: how many steps later or earlier at most */
const round = SOME.map((c) => { const a = pair(c), b = pair({ ...c, flip: true }); return a.fit && b.fit ? Math.abs(a.t[1] - b.t[1]) / DT : 0; });
/** the same match twice, with every way to play */
const replay = () => { const s = new Sim({ half: 60, difficulty: 0.76, seed: 4711, human: false, style: STYLES }, [0.8, 0.8]), I = newInput(); s.setPhase('kickoff'); for (let k = 0; k < 3600; k++) { s.step(DT, I); s.events.length = 0; } return [s.rng.s, s.ball.x, s.ball.z, ...s.ps.flatMap((p) => [p.x, p.z, p.face])].join(); };
const twice = replay() === replay(); console.log(`\n5. Yalnız tuşu değişen ${SOME.length} sahne: ${read} tanesinde bedende iz yokken tepki (${blind} sahnede hiç iz yok), ters sahada ortalama ${mean(round).toFixed(2)} adım fark (en çok ${Math.max(...round).toFixed(0)}), aynı tohum aynı maç: ${twice ? 'evet' : 'HAYIR'}`);
check('kimse tuşu okumuyor', !read && blind > SOME.length / 2, `${read} sahne`); check('ters sahada aynı, aynı tohum aynı maç', !Math.max(...round) && twice, `${Math.max(...round)} adım`);

// ------------------------------------------------------------------ 6. whole matches, with these eyes and without them
/** The game of today without the change this file is about: file by file what stands there now, and what stands there instead. Nothing on the disk is touched, and a rule that no longer finds its line stops the whole run.
 *  The old code is not at hand. What it did is taken from the comments that came with these eyes and from BEFORE, and this is what is assumed here:
 *  - the second and the last man saw the man with the ball as late as the first one did, wherever they stood and looked, whoever they were and however tired: that is why they used to turn in the same breath
 *  - the shape, the choice of the first man and a marker went by where the ball and the men really were; a marker without a man in front of his own goal thought about it no more often than anybody else
 *  - the first man was simply the nearest one, step by step, a job was taken over at once, and a pass was known as soon as it had left the boot
 *  Everything else stays as it is today, also what is younger and looks through these eyes (pattern.ts): there it gets the old ones.
 *  Whether that is right can be seen in the table below: the men of this game have to come out where the recorded ones did. Only the ones who were off before the ball had turned do not, and nothing here moves the ball */
const EYES: Record<string, [now: string, was: string][]> = {
  'sight.ts': [['(p.idx ? age(S, p, o, sk, lag(S, p, o, sk) * tempo(S, p)) : lag(S, p, o, sk))', 'lag(S, p, o, sk)']],
  'glance.ts': [['lerp(GLANCE.LATE, GLANCE.SOON, sk) * tempo(S, p)', '0']],
  'pressure.ts': [['quick * tempo(S, p)', 'quick'], ['return !!to && to.team !== p.team && S.sinceKick < PRESSURE.START * notice(S, p, quick);', 'return false;']],
  'ai.ts': [
    ['chase(S, p, carried(S, p)) - (S.press[t] === p ? 1.2 : 0)', 'chase(S, p)'], ['at = seen ? feet(seen) : b', 'at = b'],
    ['const e = sight(S, p, m, sk, 0.07); p.think = Math.min(p.think, 0.14);', 'const e = m;'],
    ['if (seen && atBack(p) && Math.abs(gx - seen.x) < 62)', 'if (seen && atBack(p) && Math.abs(gx - o.x) < 62)'], ['S.space(seen.x, seen.z, p.team)', 'S.space(o.x, o.z, p.team)'],
  ],
};
/** `?before` = the game without these eyes, `?same` = loaded the same way and nothing changed. Either is a whole game of its own, down to the last file in src/game */
let swapped = 0;
registerHooks({
  resolve: (s, c, next) => { const r = next(s, c), mark = c.parentURL?.split('?')[1]; return mark && r.url.includes('/src/game/') ? { ...r, url: `${r.url}?${mark}` } : r; },
  load: (url, c, next) => {
    const r = next(url, c), [file, mark] = url.split('?'), rules = mark === 'before' && EYES[file.split('/').at(-1)!]; if (!rules) return r; let source = String(r.source);
    for (const [now, was] of rules) { if (source.split(now).length !== 2) throw Error(`${file}: görüş kuralı bulunamadı: ${now}`); source = source.replace(now, () => was); swapped++; } return { ...r, source };
  },
});
const world = async (mark: string) => ((await import(`../src/game/sim.ts?${mark}`)) as { Sim: typeof Sim }).Sim, Same = await world('same'), Before = await world('before');
if (swapped !== Object.values(EYES).flat().length) throw Error(`görüş kurallarının yalnız ${swapped} tanesi yüklendi`);

const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
/** One match. row: shots, xG and goals of the person and of the computer. `dice` = where those of the bot begin, and where they have got to; end = the last state to the last digit */
function match(Game: typeof Sim, level: number, i: number, dice: number) {
  const real = Math.random; Math.random = () => (dice = (dice * 16807) % 2147483647) / 2147483647;
  const s = new Game({ half: 110, difficulty: level, seed: 900 + i, human: true, style: STYLES[1 + (i % 4)] }, [0.8, 0.82 + (level - 0.62) * 0.2]), I = newInput(), book = new Ledger(); s.setPhase('kickoff'); G.window = G; G.__plan = undefined; G.__game = { S: s, ctl: {} }; (0, eval)(BOT);
  for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) { for (const k of BTNS) I[k].pressed = I[k].released = false; G.__game.ctl.bot(I); s.step(DT, I); book.step(s); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); }
  Math.random = real; return { row: [s.stats.shots[0], s.stats.shots[1], book.xg(0), book.xg(1), s.score[0], s.score[1]], dice, end: [s.rng.s, dice, s.ball.x, s.ball.z, ...s.ps.flatMap((p) => [p.x, p.z])].join() };
}
/** matches on each level: 48 for a verdict, `node tools/vision.ts 4` is only a quick look. The limits are the same */
const FULL = 48, GAMES = Math.max(2, Math.floor(Number(process.argv[2])) || FULL);
/** Match by match the same seed, sides, style and shape in both games, and the bot begins with the same dice. The first ones are played a third time, by the game that was loaded without a change */
const played = LEVELS.map(([, level]) => { const now: number[][] = [], was: number[][] = []; let dice = 1771, same = true, other = 0; for (let i = 0; i < GAMES; i++) { const a = match(Sim, level, i, dice), b = match(Before, level, i, dice); if (i < 2) same &&= match(Same, level, i, dice).end === a.end; other += +(a.end !== b.end); now.push(a.row); was.push(b.row); dice = a.dice; } return { now, was, same, other }; });
const column = (rows: number[][], k: number) => rows.map((r) => r[k]), luck = (a: number[]) => Math.sqrt(mean(a.map((x) => (x - mean(a)) ** 2)) / a.length), part = (rows: number[][]) => { const a = mean(column(rows, 2)); return a / (a + mean(column(rows, 3))); };

console.log('\n6. Aynı oyun bu gözlerle ve onlarsız (önce = bugünkü oyunun yalnız bu görüş değişikliği geri alınmış hâli, kayıt = eski oyunda ölçülmüş olan, hüküm vermez)');
{
  const P = cases.map((c) => pair({ ...c, game: Before })).filter((p) => p.fit), W = LEVELS.map(([, level]) => sum(P.filter((p) => p.c.level === level))), N = LEVELS.map(([, level]) => sum(pairs.filter((p) => p.c.level === level))), M = markers(Before), lowest = pick(M.map((m) => m.t), 0), more = LEVELS.map(([, level]) => pick(runs(level, 'ball', M)) - pick(runs(level, 'man', M)));
  const cut = LEVELS.map(([, level]) => pick(Array.from({ length: 60 }, (_, i) => late(level, 1100 + i, Before)).filter((x) => x.length).flatMap((x) => [x[2], x[3]]))), who = each(0.76, 500, Before), row = (what: string, a: number[], b: number[], old: string, by: (x: number) => string) => console.log(`  ${what.padEnd(38)} şimdi ${a.map(by).join(' / ').padEnd(22)}  önce ${b.map(by).join(' / ').padEnd(22)}  kayıt ${old}`);
  row('ikinci adam aynı nefeste', N.map((x) => x.same), W.map((x) => x.same), BEFORE.same.map(pc).join(' / '), pc); row('top dönmeden', N.map((x) => x.early), W.map((x) => x.early), BEFORE.early.map(pc).join(' / '), pc); row('ikinci adam, ms', N.map((x) => x.mid), W.map((x) => x.mid), BEFORE.mid.map(ms).join(' / '), ms);
  row('markajcı en erken, ms', [pick(marked.map((m) => m.t), 0)], [lowest], '67', ms); row('gözü topta olanın gecikmesi, ms', LEVELS.map(([, level]) => pick(runs(level, 'ball')) - pick(runs(level, 'man'))), more, '0 / 0 / 0', ms); row('pası kesen, ms', passes.map((p) => pick([...p[2], ...p[3]])), cut, BEFORE.cut.map(ms).join(' / '), ms); row('dinlenmiş, nefesi bitmiş, ms', people[1][0], who, 'hepsi aynı', ms);
  const after = (A: Pair[]) => LEVELS.map(([, level]) => pick(A.filter((p) => p.c.level === level).map((p) => p.t[1] - p.ball), 0.1)); row('toptan sonra (en erken onda biri), ms', after(pairs), after(P), 'yok', ms);
  check('değişiklik olmadan aynı yoldan yüklenen oyun aynı maçı verir', played.every((p) => p.same), `seviye başına ${Math.min(2, GAMES)} maç, son haneye kadar`); check('önceki görüşle her maç başka oynanıyor', played.every((p) => p.other === GAMES), `${played.map((p) => p.other).join(' / ')} maç`);
  check('önceki görüş gerçekten başka: 1-4. bölümün sınırlarını geçemiyor', W.every((x) => x.same > 0.1) && lowest <= 0.099 && [1, 2].every((i) => more[i] < 0.03 && cut[i] < 0.12) && who.every((t) => t === who[0]), 'aynı nefes, markaj, pas kesme, yorgunluk farkı');
}
console.log(`\n  Tam maçlar (${GAMES}'er çift, tools/bot.js; ± = ortalamanın şans payı)`);
LEVELS.forEach(([name], i) => { for (const [what, rows] of [['şimdi', played[i].now], ['önce', played[i].was]] as const) { const m = [0, 1, 2, 3, 4, 5].map((k) => mean(column(rows, k)).toFixed(2)); console.log(`  ${name.padEnd(6)} ${what.padEnd(6)} şut ${m[0]}-${m[1]}   xG ${m[2]}-${m[3]} (±${luck(column(rows, 2)).toFixed(2)}, ±${luck(column(rows, 3)).toFixed(2)})   gol ${m[4]}-${m[5]}   xG payı ${pc(part(rows))}`); } const [a, b] = BEFORE.xg[i]; console.log(`  ${name.padEnd(6)} kayıt  xG ${a}-${b} (±${BEFORE.luck[i].join(', ±')})   xG payı ${pc(a / (a + b))}`); });
{
  /** how far one match moves the share of its side: the spread of it over all pairs is what chance makes of the difference */
  const pull = (rows: number[][]) => { const s = part(rows), all = mean(column(rows, 2)) + mean(column(rows, 3)); return rows.map((r) => ((1 - s) * r[2] - s * r[3]) / all); }, points = (x: number) => (100 * x).toFixed(1);
  const off = played.flatMap(({ now, was }) => [2, 3].map((k) => { const a = column(now, k), b = column(was, k); return (mean(a) - mean(b)) / hyp(luck(a), luck(b)); })), far = played.map(({ now, was }) => part(now) - part(was)), chance = played.map(({ now, was }) => { const a = pull(now), b = pull(was); return luck(a.map((x, i) => x - b[i])); });
  check('xG önceki görüşle aynı, farkı 3 şans payından küçük', off.every((x) => Math.abs(x) < 3), off.map((x) => x.toFixed(1)).join(' / ')); check('iki tarafın xG payı en çok %5 oynadı', far.every((x) => Math.abs(x) <= 0.05), far.map((x, i) => `${points(x)} (±${points(chance[i])})`).join(' / ') + ' puan');
}

if (GAMES < FULL) console.log(`\nKısa bakış: ${GAMES} çift maç denge için hüküm vermez, onun için ${FULL} gerekir (node tools/vision.ts)`);
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`);
if (broken) process.exit(1);
