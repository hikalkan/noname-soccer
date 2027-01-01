// node tools/reaction.ts - does a defender see the man with the ball change his way, or does he know about it?
// Every measurement is a pair: the same two men, the same seed, the same run up to one moment. Then the man with the ball turns in one of them and runs on in the other.
// Up to that moment the two are the same to the last digit, so the first step in which the defender differs is the first step in which he has reacted.
// 1. how long that takes, how much room it opens and whether his weight was still on the wrong foot: per level, per turn, per place, per way of closing down
// 2. what comes of it with tackles and shoulders allowed: beaten, robbed, still in front. And the same for the man who simply runs on: nothing may have become slower there
// 3. what has to stay: both teams and both directions alike, the same match twice, the man at the keyboard without any delay, no swaying behind a straight run
// BEFORE is what this very file measured on the code without perception. Every limit is checked; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, started = Date.now(), SEEDS = 4;
let broken = 0;
const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(66)} ${value}`); };
const pick = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN;
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1), share = (a: boolean[]) => mean(a.map(Number));
const pc = (x: number) => `%${Math.round(100 * x)}`, ms = (x: number) => `${Math.round(1000 * x)}`;

// ------------------------------------------------------------------ the scenes
type Way = [number, number];
/** where the man with the ball runs `t` seconds after the moment; x = at the goal, z = to the side. Eight directions, like the arrows */
const TURNS: Record<string, (t: number) => Way> = {
  'kır 90°': (t) => (t < 0.5 ? [0, 1] : [1, 0]),
  'şerit değiştir': (t) => (t < 0.4 ? [1, 1] : [1, 0]),
  'geri dön': (t) => (t < 0.45 ? [-1, 1] : [0, 1]),
  'dur kalk': (t) => (t < 0.4 ? [0, 0] : [1, 0]),
  'sağ sol': (t) => (t < 0.3 ? [1, 1] : t < 0.75 ? [1, -1] : [1, 0]),
};
/** metres from the middle towards the goal he attacks, and to the side */
const PLACES: Record<string, Way> = { 'kendi yarısı': [-26, 3], 'orta saha': [-4, -5], 'kanat': [6, 21], 'ceza önü': [24, 6] };
/** where the defender comes from and how fast, and how fast the other one is; the moment is when they are that close, or after that time */
const CLOSING = {
  'koşup gelen': { at: [11, 1.5] as Way, v: -6.5, run: 7.5, sprint: true, near: 3.6, after: 3 },
  'karşılayan': { at: [2.6, 0.6] as Way, v: 4, run: 5, sprint: false, near: 0, after: 0.6 },
  'yan yana': { at: [0.3, 1.7] as Way, v: 8, run: 8, sprint: true, near: 0, after: 0.45 },
};
type Closing = keyof typeof CLOSING;
const LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const;

interface Case { level: number; turn: string; place: string; closing: Closing; seed: number; /** the side he turns to */ side: 1 | -1; /** two computers instead of the arrows */ auto?: boolean; /** the second team has the ball */ swap?: boolean; /** the pitch turned round */ flip?: boolean }
/** one step after the moment: both men in the runner's own frame */
interface Shot { wx: number; wz: number; vx: number; vz: number; x: number; z: number; ax: number; az: number; avx: number; avz: number; /** the two touch: he does not have to see it, he feels it */ felt: boolean }
interface Film { shots: Shot[]; end: 'geçti' | 'kaptı' | 'önünde' | 'düdük'; /** seconds until the defender was within two metres */ there: number; /** how much his way swayed before the moment, rad/s */ sway: number; /** the two ran into each other */ crash: boolean }

/** two men on the pitch. `turns` = the man with the ball turns, `real` = tackles and shoulders are allowed */
function film(c: Case, turns: boolean, real: boolean, seconds: number): Film {
  const s = new Sim({ half: 600, difficulty: c.level, seed: c.seed, human: !c.auto }, [0.8, 0.8]), R = new Rng(c.seed * 31 + 5), u = c.flip ? -1 : 1, w = u * c.side, how = CLOSING[c.closing], [X, Z] = PLACES[c.place];
  const a = s.ps[c.swap ? 18 : 7], b = s.ps[c.swap ? 7 : 18], I = newInput(); s.phase = 'play'; s.set = null; s.dir = a.team === 0 ? [u, -u] : [-u, u];
  for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; }
  /** `off` = a little askew: were he to turn exactly half round, the last digit would decide which way */
  const put = (p: Pl, x: number, z: number, v: number, face: number, off = 0) => Object.assign(p, { x: x * u, z: z * w, vx: v * u, vz: v * off * w, face: Math.atan2(face * u, off * w), power: 1, speed: 1, skill: 0.8, think: 0.1, ph: (R.next() + (c.side > 0 ? 0 : 0.5)) % 1 });
  const x0 = X + R.range(-1.5, 1.5), z0 = Z * c.side + R.range(-1, 1); put(a, x0, z0, how.run, 1); put(b, x0 + how.at[0] + R.range(-0.2, 0.2), z0 + how.at[1] * R.range(0.4, 1) * (R.chance(0.5) ? 1 : -1), how.v, c.closing === 'yan yana' ? 1 : -1, R.range(0.04, 0.12));
  s.putBall(a.x + 0.6 * u, a.z); s.gain(a); a.ownT = 1; s.ctrl = s.ps[7]; s.sinceKick = 2;
  if (!real) { s.tackle = s.slide = () => {}; s.clinch.charge = () => false; } if (c.auto) { s.startKick = () => {}; s.skill = () => false; s.rng.range = (x, y) => (x + y) / 2; s.rng.chance = (p) => p >= 0.5; s.rng.next = () => 0.5; }      // two computers are there to be compared: luck favours one of the teams
  let way: Way = [1, 0]; const steer = (p: { mx: number; mz: number }) => { const l = Math.max(1, hyp(...way)); p.mx = (way[0] / l) * u; p.mz = (way[1] / l) * w; };
  const guide = s.clinch.guide.bind(s.clinch); if (c.auto) s.clinch.guide = (dt) => { const m = { mx: 0, mz: 0 }; steer(m); a.wx = m.mx; a.wz = m.mz; a.run = I.sprint; guide(dt); };
  const out: Film = { shots: [], end: 'önünde', there: 9, sway: 0, crash: false }; let from = -1, was = Math.atan2(b.vz, b.vx), n = 0;
  for (let k = 0; k < 400; k++) {
    const d = hyp(a.x - b.x, a.z - b.z); if (d < 2 && out.there > 8) out.there = k * DT; if (from < 0 && (d < how.near || k * DT >= how.after)) from = k;
    const t = (k - from) * DT; if (from >= 0 && t >= seconds) break; way = from >= 0 && turns ? TURNS[c.turn](t) : [1, 0]; I.sprint = how.sprint || (from >= 0 && t > 0.3); steer(I); s.step(DT, I);
    if (from < 0 || !turns) { const h = Math.atan2(b.vz, b.vx); if (hyp(b.vx, b.vz) > 2) { out.sway += Math.abs(Math.atan2(Math.sin(h - was), Math.cos(h - was))) / DT; n++; } was = h; }
    if (from >= 0) out.shots.push({ wx: b.wx * u, wz: b.wz * w, vx: b.vx * u, vz: b.vz * w, x: b.x * u, z: b.z * w, ax: a.x * u, az: a.z * w, avx: a.vx * u, avz: a.vz * w, felt: b.rub.foe === a });
    if (s.events.some((e) => e.e === 'clash')) out.crash = true; s.events.length = 0;
    if (real && from >= 0) { if (s.phase !== 'play') { out.end = 'düdük'; break; } if (s.ball.owner !== a) { out.end = 'kaptı'; break; } }
  }
  out.sway /= n || 1; if (out.end === 'önünde') { const gx = s.dir[a.team] * F.HX - a.x, gz = -a.z, l = hyp(gx, gz) || 1, d = hyp(b.x - a.x, b.z - a.z); if (((b.x - a.x) * gx + (b.z - a.z) * gz) / l < -0.25 || d > 4.5) out.end = 'geçti'; }
  return out;
}

/** wish: until he wants to go another way. legs: until he does. gap: the room the turn has opened, compared with the man who ran on. wrong: a third of a second later his weight is still going the old way */
interface Pair { c: Case; wish: number; legs: number; gap: number; wrong: boolean; /** their shoulders met before he reacted: that is touch, not sight, and counts on its own */ felt: boolean }
function pair(c: Case): Pair {
  const T = film(c, true, false, 1).shots, S = film(c, false, false, 1).shots, first = (f: (i: number) => boolean) => { for (let i = 0; i < T.length; i++) if (f(i)) return (i + 1) * DT; return 1; };
  const turned = (i: number) => { const x = T[i].avx - S[i].avx, z = T[i].avz - S[i].avz, l = hyp(x, z) || 1; return [x / l, z / l, l]; }, [nx, nz, much] = turned(15);
  let gap = 0; for (let i = 0; i < 42; i++) gap = Math.max(gap, (T[i].ax - T[i].x - S[i].ax + S[i].x) * nx + (T[i].az - T[i].z - S[i].az + S[i].z) * nz);
  const k = 19, wish = first((i) => hyp(T[i].wx - S[i].wx, T[i].wz - S[i].wz) > 0.15), felt = [T, S].some((q) => q.slice(0, Math.round(wish / DT)).some((x) => x.felt)); return { c, gap, wish, felt, legs: first((i) => hyp(T[i].vx - S[i].vx, T[i].vz - S[i].vz) > 0.6), wrong: much > 3 && (T[k].vx - S[k].vx) * nx + (T[k].vz - S[k].vz) * nz < 0.3 * much };
}

// ------------------------------------------------------------------ before
/** per level: wish ms, legs ms, gap m, wrong-footed, then of those who turned: beaten, robbed; of those who ran on: beaten, robbed, seconds to get there, sway rad/s; and with their shoulders already together: gap m, wrong-footed */
const BEFORE: Record<string, number[]> = {
  KOLAY: [67, 67, 1.13, 0.01, 0.51, 0.21, 0.6, 0.23, 0.78, 1, 1.07, 0.08],
  ORTA: [50, 117, 1.16, 0, 0.11, 0.55, 0.15, 0.68, 0.69, 1.66, 0.68, 0.01],
  ZOR: [50, 100, 0.87, 0, 0.14, 0.55, 0.07, 0.85, 0.83, 2.57, 0.68, 0.01],
};

const all: Case[] = []; { let seed = 0; for (const [, level] of LEVELS) { seed = 0; for (const turn in TURNS) for (const place in PLACES) for (const closing in CLOSING) for (const side of [1, -1] as const) for (let i = 0; i < SEEDS; i++) all.push({ level, turn, place, closing: closing as Closing, side, seed: 100 + seed++ }); } }
const pairs = all.map(pair), of = (f: (c: Case) => boolean, felt = false) => pairs.filter((p) => p.felt === felt && f(p.c));

console.log(`1. Tepki (${pairs.length} eş çift; tuşla koşan oyuncuya karşı bilgisayarın savunmacısı)`);
const line = (name: string, a: Pair[]) => a.length && console.log(`  ${name.padEnd(24)} niyet ${ms(pick(a.map((p) => p.wish))).padStart(4)} ms (en az ${ms(pick(a.map((p) => p.wish), 0))})   bacak ${ms(pick(a.map((p) => p.legs))).padStart(4)} ms   açılan yer ${mean(a.map((p) => p.gap)).toFixed(2)} m   ters ayak ${pc(share(a.map((p) => p.wrong)))}`);
for (const [name, level] of LEVELS) {
  line(name, of((c) => c.level === level)); line(`  omuz omuza (${of((c) => c.level === level, true).length} çift)`, of((c) => c.level === level, true)); for (const turn in TURNS) line(`  ${turn}`, of((c) => c.level === level && c.turn === turn));
  for (const closing in CLOSING) line(`  ${closing}`, of((c) => c.level === level && c.closing === closing)); for (const place in PLACES) line(`  ${place}`, of((c) => c.level === level && c.place === place));
}

console.log('\n2. Sonuç (ayak uzatma ve omuz serbest, 2.4 s)');
const ends = all.map((c) => ({ c, on: film(c, true, true, 2.4), off: film(c, false, true, 2.4) })), now: Record<string, number[]> = {}, NAMES = ['niyet ms', 'bacak ms', 'açılan m', 'ters ayak', 'kıran geçti', 'kıran kaptırdı', 'düz geçti', 'düz kaptırdı', 'yetişme s', 'salınım', 'temasta açılan', 'temasta ters'];
for (const [name, level] of LEVELS) {
  const P = of((c) => c.level === level), Q = of((c) => c.level === level, true), E = ends.filter((e) => e.c.level === level), rate = (k: 'on' | 'off', end: Film['end'], a = E) => share(a.map((e) => e[k].end === end)), r = (x: number, n = 2) => +x.toFixed(n);
  now[name] = [r(1000 * pick(P.map((p) => p.wish)), 0), r(1000 * pick(P.map((p) => p.legs)), 0), r(mean(P.map((p) => p.gap))), r(share(P.map((p) => p.wrong))), r(rate('on', 'geçti')), r(rate('on', 'kaptı')), r(rate('off', 'geçti')), r(rate('off', 'kaptı')), r(mean(E.filter((e) => e.c.closing === 'koşup gelen').map((e) => e.off.there))), r(mean(E.map((e) => e.off.sway))), r(mean(Q.map((p) => p.gap))), r(share(Q.map((p) => p.wrong)))];
  for (const turn in TURNS) { const a = E.filter((e) => e.c.turn === turn); console.log(`  ${name.padEnd(6)} ${turn.padEnd(15)} geçti ${pc(rate('on', 'geçti', a)).padEnd(4)}  kaptırdı ${pc(rate('on', 'kaptı', a)).padEnd(4)}  önünde ${pc(rate('on', 'önünde', a)).padEnd(4)}  düdük ${pc(rate('on', 'düdük', a))}`); }
  const a = E; console.log(`  ${name.padEnd(6)} ${'yönünü bozmayan'.padEnd(15)} geçti ${pc(rate('off', 'geçti', a)).padEnd(4)}  kaptırdı ${pc(rate('off', 'kaptı', a)).padEnd(4)}  önünde ${pc(rate('off', 'önünde', a)).padEnd(4)}  düdük ${pc(rate('off', 'düdük', a))}`);
}
console.log(`\n  önce → sonra     ${LEVELS.map(([n]) => n.padEnd(18)).join('')}`); NAMES.forEach((n, i) => console.log(`  ${n.padEnd(16)} ${LEVELS.map(([l]) => `${BEFORE[l][i]} → ${now[l][i]}`.padEnd(18)).join('')}`));

console.log('\n3. Sınırlar');
{
  const wish = LEVELS.map(([, l]) => of((c) => c.level === l).map((p) => p.wish)), mid = wish.map((a) => pick(a)), low = wish.map((a) => pick(a, 0));
  check('hiçbir seviyede, hiçbir yerde anında tepki yok', low.every((x) => x >= 0.1), `en erken ${low.map(ms).join(' / ')} ms`);
  check('tepki insan ölçüsünde: ne sıfır ne uykulu', mid.every((x) => x > 0.13 && x < 0.45), `orta değer ${mid.map(ms).join(' / ')} ms`);
  check('zorluk arttıkça tepki hızlanır', mid[0] > mid[1] + 0.03 && mid[1] > mid[2] + 0.03, mid.map(ms).join(' > '));
  const spread = LEVELS.map(([, l]) => { const a = Object.keys(PLACES).map((p) => pick(of((c) => c.level === l && c.place === p).map((q) => q.wish))); return Math.max(...a) - Math.min(...a); }); check('sahanın her yerinde aynı göz', Math.max(...spread) < 0.07, `yerler arası fark ${spread.map(ms).join(' / ')} ms`);
  const wrong = LEVELS.map(([n]) => now[n][3]), beaten = LEVELS.map(([n]) => now[n][4]), robbed = LEVELS.map(([n]) => now[n][5]);
  check('ani dönüş ters ayağa yakalar, kolayda daha sık', wrong[0] > wrong[1] && wrong[1] > wrong[2] && wrong[2] > 0.1, wrong.map(pc).join(' > ')); check('dönen adam geçebilir ama her zaman değil', beaten.every((x) => x > 0.1 && x < 0.9) && beaten[0] > beaten[2], beaten.map(pc).join(' / ')); check('iyi savunmacı topu yine kapar', robbed[2] > robbed[0] && robbed[2] > 0.2, robbed.map(pc).join(' / '));
  const taken = LEVELS.map(([, l]) => ends.filter((e) => e.c.level === l && e.on.end === 'kaptı')), run = taken.map((a) => share(a.map((e) => e.on.crash))); check('topu ayak alır, görmeden çarpmak değil', run.every((x) => x < 0.12), `kapılan topta çarpışma ${run.map(pc).join(' / ')}`);
  // both sides are measured in hundredths, so they are compared as whole hundredths: as fractions 0.68 - 0.60 comes out a hair above 0.08
  const cents = (x: number) => Math.round(100 * x), same = (i: number, by: number) => LEVELS.every(([n]) => Math.abs(cents(now[n][i]) - cents(BEFORE[n][i])) <= cents(by)), say = (i: number) => LEVELS.map(([n]) => `${BEFORE[n][i]} → ${now[n][i]}`).join(', ');
  check('düz koşana baskı aynı: yetişme süresi', same(8, 0.08), say(8)); check('düz koşana baskı aynı: kapılan top', same(7, 0.08), say(7)); check('düz koşunun arkasında yalpalamaz', LEVELS.every(([n]) => now[n][9] <= BEFORE[n][9] + 0.15), say(9));
  check('omuz omuzayken de gölge gibi yapışmaz', LEVELS.every(([n]) => now[n][10] > BEFORE[n][10] + 0.15 && now[n][11] > BEFORE[n][11]), say(10));
}
{
  const path = (o: Partial<Case>, turn: string, closing: Closing) => film({ level: 0.62 /* two computers: both sides play at this one */, turn, place: 'orta saha', closing, seed: 41, side: 1, auto: true, ...o }, true, false, 1.2).shots;
  const off = (o: Partial<Case>, turns: string[]) => Math.max(...turns.flatMap((t) => (Object.keys(CLOSING) as Closing[]).map((c) => { const A = path({}, t, c), B = path(o, t, c); return A.length === B.length ? Math.max(...A.map((q, i) => hyp(q.x - B[i].x, q.z - B[i].z, q.vx - B[i].vx, q.vz - B[i].vz))) : 9; })));
  // whoever stands still has no front for his legs in sim.ts: pushed there, he gives way a few centimetres differently when the pitch is turned. That is the man with the ball, not the eyes of the other one
  const run = Object.keys(TURNS).filter((t) => t !== 'dur kalk'), ways: Partial<Case>[] = [{ flip: true }, { swap: true }, { swap: true, flip: true }], twice = off({}, Object.keys(TURNS)), same = ways.map((o) => off(o, run)), stop = ways.map((o) => off(o, ['dur kalk']));
  check('aynı maç iki kez aynı', twice === 0, `${twice}`); check('saha dönünce ve takımlar yer değişince aynı tepki', Math.max(...same) < 1e-6, same.map((x) => x.toExponential(0)).join(' / ')); check('durup kalkanda da, birkaç santim içinde', Math.max(...stop) < 0.1, stop.map((x) => x.toExponential(0)).join(' / '));
}
{
  // the man at the keyboard defends: whatever he presses is in his legs in the same step, also while the computer beside him has not seen anything yet
  let late = 0, tried = 0; for (const level of [0.45, 0.76, 0.95]) for (const [mx, mz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const s = new Sim({ half: 600, difficulty: level, seed: 9, human: true }, [0.8, 0.8]), p = s.ps[7], o = s.ps[18], I = newInput(); s.phase = 'play'; s.set = null; for (const q of s.ps) { s.resetPl(q); q.off = q !== p && q !== o; }
    p.x = 0; o.x = 9; o.z = 1; s.putBall(o.x - 0.6, o.z); s.gain(o); s.ctrl = p; for (let i = 0; i < 20; i++) s.step(DT, I); const vx = p.vx, vz = p.vz; I.mx = mx; I.mz = mz; I.sprint = true; s.step(DT, I); tried++; if (s.ctrl !== p || (p.vx - vx) * mx + (p.vz - vz) * mz < 0.1) late++;
  }
  check('klavyedeki savunmacı aynı karede tepki verir', !late, `${tried - late}/${tried}`);
}
{
  // two computers, one against one, often enough for luck to even out: does he win the ball, or does the other one get his shot or get away? Whatever is still open after eight seconds does not count
  const versus = (swap: boolean, L = 0.76) => { let won = 0, kept = 0; for (let i = 0; i < 1500; i++) {
    const s = new Sim({ half: 600, difficulty: L, seed: 5000 + i, human: false }, [0.8, 0.8]), a = s.ps[swap ? 18 : 7], b = s.ps[swap ? 7 : 18], d = s.dir[a.team]; s.phase = 'play'; s.set = null; for (const q of s.ps) { s.resetPl(q); q.off = q !== a && q !== b; }
    a.x = -26 * d; a.z = (i % 5) - 2; b.x = (-20 + (i % 3)) * d; b.z = a.z + ((i % 7) - 3); a.face = (Math.PI / 2) * d; b.face = -a.face; s.putBall(a.x + 0.6 * d, a.z); s.gain(a);
    for (let k = 0; k < 480 && s.phase === 'play'; k++) { s.step(DT, newInput()); s.events.length = 0; if (s.ball.owner === b) { won++; break; } if (a.kick || (a.x * d > 14 && s.ball.owner === a)) { kept++; break; } } } return won / (won + kept); };
  // they see alike, but the second team plays at the level of the match and goes to ground twice as often (press in ai.ts): that much may lie between them
  const x = versus(false), y = versus(true), weak = versus(false, 0.45), strong = versus(false, 0.95);
  check('teke tekte iki takımın savunması da işe yarar', Math.abs(x - y) < 0.1 && Math.min(x, y) > 0.5 && Math.max(x, y) < 0.8, `savunan kazanır ${pc(x)} / ${pc(y)}`); check('bilgisayara karşı da iyi savunmacı daha iyidir', strong > weak + 0.03, `${pc(weak)} → ${pc(strong)}`);
}
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`);
if (broken) process.exit(1);
