// node tools/upright.ts - direkten dönen topta spiker doğru direği mi söylüyor. ÖNCE = aynı oyun, olay hangi direk olduğunu söylemiyor ve spiker topun son yerinden tahmin ediyor. Aynı tohumla hep aynı sonuç
// 1. maçta duyulan yanlış: 39. dakikanın topu, iki kalede ve iki köşede, Türkçe ve İngilizce spikerin ağzından
// 2. adı konmuş toplar: ön, iç, dış, alt, üst, tam orta, iki direğin birleştiği yer
// 3. rastgele toplar: temas burada topun yolundan yeniden bulunur, kale kodundan alınmaz; söz birkaç adım gecikirse ne olur
// 4. seri penaltılar ve maçlar, eşlenik: söylenen direk doğru mu; top, zar, skor, sayaçlar ve olaylar önce ve sonra aynı mı
// Kalenin ölçüsü burada bilerek yeniden yazılır; bir sınır aşılırsa çıkış kodu 1
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { Commentator, eventCalls, type Index } from '../src/audio/commentator.ts';
import { lerp, Rng } from '../src/core/math.ts';
import { G, Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev } from '../src/game/types.ts';

const T0 = Date.now(), DT = 1 / 60, IDLE = newInput(), { hypot, abs, sign, max, min } = Math; let bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); }, pc = (a: number, b: number) => `${a} / ${b} (%${b ? ((100 * a) / b).toFixed(1) : 0})`;

// ------------------------------------------------------------------ the game as it was: the event does not know which piece it was. Whoever rewrites one of these lines hears of it here
const RULES: readonly (readonly [string, string, string])[] = [['mouth.ts', ' from.bar = bar && (from.bar || !hard);', ''], ['sim.ts', "this.emit({ e: 'post', hot, bar });", "this.emit({ e: 'post', hot });"]], OLD = '?before';
registerHooks({
  resolve: (s, c, next) => { const r = next(s, c); return c.parentURL?.endsWith(OLD) && r.url.includes('/src/game/') ? { ...r, url: r.url + OLD } : r; },
  load: (url, c, next) => { const r = next(url, c); if (!url.endsWith(OLD)) return r; let source = String(r.source); for (const [file, now, was] of RULES) { if (!url.endsWith(`/${file}${OLD}`)) continue; const parts = source.split(now); if (parts.length !== 2) throw Error(`${file}: direk kuralı bulunamadı: ${now}`); source = parts.join(was); } return { ...r, source }; },
});
const Before = ((await import('../src/game/sim.ts' + OLD)) as { Sim: typeof Sim }).Sim;

// ------------------------------------------------------------------ the frame, measured once more
/** half the pitch, half the mouth, height of the bar, half the thickness of the wood, middle of the ball on the grass, from the middle of a post to the middle of a ball that touches it, and the knock from which on it is heard, m/s */
const LINE = 50, WIDE = 4, HIGH = 2.62, HALF = 0.075, BALL = 0.125, TOUCH = 0.2, LOUD = 3;
interface Spot { x: number; y: number; z: number }
interface Free extends Spot { vx: number; vy: number; vz: number }
type Line = 'post' | 'bar'; type Piece = 'yan' | 'üst' | 'köşe';
interface Knock extends Spot { piece: Piece; v: number }
const toPost = (p: Spot) => hypot(abs(p.x) - LINE, abs(p.z) - WIDE, max(0, p.y - HIGH)), toBar = (p: Spot) => hypot(abs(p.x) - LINE, p.y - HIGH, max(0, abs(p.z) - WIDE)), wood = (p: Spot) => min(toPost(p), toBar(p));
/** Every touch of the wood on the way from `was` to `end` in h seconds: the way is walked in small steps until the ball is too near, there it is turned and walks on */
function knocks(was: Spot, end: Free, h: number): { list: Knock[]; end: Free } {
  const list: Knock[] = []; let a: Spot = { ...was }, b = { ...end };
  while (list.length < 3) {
    const at = (k: number): Spot => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) }), inside = (k: number) => wood(at(k)) < TOUCH - 1e-10, N = 600;
    let i = 1; while (i <= N && !inside(i / N)) i++; if (i > N) break; let lo = (i - 1) / N, hi = i / N; for (let n = 0; n < 50; n++) { const m = (lo + hi) / 2; if (inside(m)) hi = m; else lo = m; }
    const p = at(lo), Z = abs(p.z) - WIDE, Y = p.y - HIGH, post = toPost(p) < toBar(p), piece: Piece = (post ? Y : Z) > -HALF ? 'köşe' : post ? 'yan' : 'üst', n = [p.x - sign(p.x) * LINE, post ? max(0, Y) : Y, sign(p.z) * (post ? Z : max(0, Z))], l = hypot(...n), [nx, ny, nz] = n.map((q) => q / l), v = b.vx * nx + b.vy * ny + b.vz * nz; if (v >= 0) break;
    list.push({ ...p, piece, v: -v }); h *= 1 - lo; const c = { vx: b.vx - 1.72 * v * nx, vy: b.vy - 1.72 * v * ny, vz: b.vz - 1.72 * v * nz }; a = p; b = { ...c, x: p.x + c.vx * h, y: max(BALL, p.y + c.vy * h), z: p.z + c.vz * h };
  }
  return { list, end: b };
}
/** What has to be said: "üst direk" only if it was the bar and nothing else. köşe = where post and bar are one piece of wood, or both of them in the same half step: there "direk" is true whatever somebody has seen */
const truth = (L: readonly Knock[]): Line => (L.every((k) => k.piece === 'üst') ? 'bar' : 'post'), sort = (L: readonly Knock[]): Piece => (L.every((k) => k.piece === L[0].piece) ? L[0].piece : 'köşe');

/** a loud touch, as the ball has made it and as the game has told it */
interface Hit { list: Knock[]; e: Extract<Ev, { e: 'post' }> | null; /** how far the ball of the game is from the one walked here, m; -1 = it is behind the line, where the netting has its say */ off: number }
/** listens to every real step of the ball near a goal */
function watch(S: Sim, hits: Hit[]) {
  const fly = S.fly; S.fly = (b, h, real) => {
    if (!real || abs(b.x) < LINE - 2) return fly.call(S, b, h, real);
    const was = { x: b.x, y: b.y, z: b.z }, q = S.ghost(), n = S.events.length, swum = (S as any).wobO, live = S.phase === 'play' && (!S.so || S.so.stage === 'flight'), sp = hypot(q.vx, q.vz); fly.call(S, q, h, false); fly.call(S, b, h, true); const d = sp > 6 ? (S as any).wobO - swum : 0; q.x -= (q.vz / sp || 0) * d; q.z += (q.vx / sp || 0) * d;      // struck without spin it swims to the side, and what is only foreseen does not
    if (!live || abs(q.x) <= LINE - 1 || wood(was) < TOUCH - 1e-9) return; const w = knocks(was, q, h), e = S.events.slice(n).find((x) => x.e === 'post') as Hit['e'] ?? null, loud = w.list.some((k) => k.v > LOUD); if (loud || e) hits.push({ list: w.list, e, off: abs(b.x) > LINE || b.y < 1.05 ? -1 : hypot(b.x - w.end.x, b.y - w.end.y, b.z - w.end.z) });
  };
}
/** the line the commentator is asked for, '' = he keeps quiet. `blind` = by an event that does not say which piece it was */
const asked = (e: Extract<Ev, { e: 'post' }>, S: Sim, blind = false) => (eventCalls(blind ? { e: 'post', hot: e.hot } : e, S).find((n) => n.as === 'post')?.lines[0] ?? '') as Line | '';

// ------------------------------------------------------------------ one ball on an empty pitch
interface Throw { end: number; att: 0 | 1; b: Partial<Sim['ball']>; pen?: boolean }
interface Told { hit: Hit; line: Line | ''; /** by the place of the ball alone, right after the step and LATER steps on */ guess: (Line | '')[]; /** the same with what the event says */ later: (Line | '')[] }
const LATER = [0, 3, 6, 12];
function lay(t: Throw, seed = 5) {
  const S = new Sim({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), by = S.mates(t.att)[9], b = S.ball; S.dir = t.att === 0 ? [t.end, -t.end] : [-t.end, t.end]; for (const p of S.ps) { p.off = p !== by && p.idx > 0; p.x = 0; p.z = p.team ? 22 : -22; }
  S.setPhase('play'); S.set = null; S.tick = 4; S.now = 3; S.sinceKick = 1; S.events.length = 0; Object.assign(b, { owner: null, last: by, lastTeam: t.att, target: null, curl: 0, lift: 0, wob: 0, hot: 0 }, t.b); b.shot = { by, t: 0, on: true, fine: false, dist: 11, pen: !!t.pen }; S.lastShot = { by, t: S.now }; S.shotFrom = 11; return S;
}
function run(t: Throw, seed?: number, each?: (S: Sim, i: number, posts: Extract<Ev, { e: 'post' }>[]) => void, frames = 40) {
  const S = lay(t, seed), hits: Hit[] = [], told: Told[] = [], ages: { q: Told; i: number }[] = []; watch(S, hits); let n = 0;
  for (let i = 0; i < frames; i++) {
    S.step(DT, IDLE); const E = S.events.splice(0), posts = E.filter((e) => e.e === 'post'); each?.(S, i, posts); for (; n < hits.length; n++) { const q: Told = { hit: hits[n], line: '', guess: [], later: [] }; told.push(q); ages.push({ q, i }); if (q.hit.e) q.line = asked(q.hit.e, S); }
    for (const { q, i: born } of ages) if (q.hit.e && LATER.includes(i - born)) { q.guess.push(asked(q.hit.e, S, true)); q.later.push(asked(q.hit.e, S)); }
  } return told;
}
/** a ball that is at (y, z) after T seconds, over the line by then, with pace v; `side` = away from the middle, `up`, radians */
function to(end: number, y: number, z: number, v: number, side = 0, up = 0, T = 0.12) { const h = Math.cos(up) * v, sg = sign(z) || 1, vx = Math.cos(side) * h, vz = Math.sin(side) * h * sg, vy = Math.sin(up) * v + G * T; return { x: end * (LINE - vx * T), y: max(BALL, y - vy * T + 0.5 * G * T * T), z: z - vz * T, vx: vx * end, vy: y <= BALL ? 0 : vy, vz }; }

// ------------------------------------------------------------------ 1.
const LANG = { tr: 'voice', en: 'voice-en' } as const, IDX = Object.fromEntries(Object.entries(LANG).map(([l, f]) => [l, JSON.parse(readFileSync(new URL(`../public/assets/${f}.json`, import.meta.url), 'utf8')) as Index])), f2 = (p: Spot) => `[${[p.x, p.y, p.z].map((x) => x.toFixed(2)).join(', ')}]`;
/** the same ball, and what comes out of the mouth of the real commentator, with the event as it is and as it was */
function aloud(t: Throw, l: string, blind: boolean) {
  const him = new Commentator(IDX[l], null, () => 0.5); let said = ''; run(t, 5, (S, _, posts) => { for (const e of posts) for (const n of eventCalls(blind ? { e: 'post', hot: e.hot } : e, S)) him.say(n); const q = him.step(DT); if (q) said ||= `${q.kind}: ${IDX[l][q.kind][q.i].t}`; }, 150); return said;
}
console.log('1. 39. dakika: vole, sol kale');
{
  const b = { x: -48.65, y: 2.38, z: -3.22, vx: -23.3, vy: -1, vz: -12.4 }, way: string[] = [], [q] = run({ end: -1, att: 0, b }, 5, (S, i, posts) => { if (i < 7) way.push(f2(S.ball) + (posts.length ? ' olay' : '')); }), k = q.hit.list;
  console.log(`  top ${f2(b)} → ${way.join(' ')}`); console.log(`  temas ${k.map((x) => `${x.piece} ${f2(x)} ${x.v.toFixed(1)} m/s`).join(', ')}`);
  ok('temas yan direkte, önce "üst direk" deniyordu', sort(k) === 'yan' && q.guess[0] === 'bar' && q.line === 'post', `önce ${q.guess[0]}, şimdi ${q.line}`);
  for (const l in LANG) { const say = (blind: boolean) => [-1, 1].flatMap((e) => [1, -1].map((s) => aloud({ end: e, att: 0, b: { ...b, x: -b.x * e, vx: -b.vx * e, z: b.z * s, vz: b.vz * s } }, l, blind))), was = say(true), now = say(false); ok(`${l}: iki kale, iki köşe, duyulan söz`, was.every((x) => x.startsWith('bar:')) && now.every((x) => x.startsWith('post:')), `${[...new Set(was)].join(' | ')}  →  ${[...new Set(now)].join(' | ')}`); }
}

// ------------------------------------------------------------------ 2.
console.log('\n2. Adı konmuş toplar (iki kale x iki takım x iki köşe, oyunda ve penaltıda)');
{
  const CASES: [string, Piece, number, number, number, number?, number?][] = [
    ['yan direk, önden', 'yan', 1, 3.95, 24], ['yan direk, tam ortası', 'yan', 1, 4, 24], ['yan direk, iç yüzü', 'yan', 0.8, 3.835, 24], ['yan direk, dış yüzü', 'yan', 0.8, 4.18, 24], ['yan direk, iç yüzü, çapraz, yukarıda', 'yan', 2.25, 4.02, 28, 0.5], ['yan direk, dıştan içeriye', 'yan', 1.6, 3.98, 24, -0.6], ['yan direk, üst direğin hemen altı', 'yan', 2.38, 3.95, 26],
    ['üst direk, önden', 'üst', 2.6, 0.5, 24], ['üst direk, tam ortası', 'üst', 2.62, 0, 24], ['üst direk, altı', 'üst', 2.455, 0.5, 24], ['üst direk, üstü', 'üst', 2.8, 0.5, 24], ['üst direk, yan direğe yakın', 'üst', 2.6, 3.6, 26], ['üst direk, köşeden içeriye', 'üst', 2.55, 3.3, 30, -0.7],
    ['birleşme yeri, önden', 'köşe', 2.62, 3.96, 26], ['birleşme yeri, dıştan ve üstten', 'köşe', 2.74, 4.1, 24], ['birleşme yeri, içten, ikisine birden', 'köşe', 2.47, 3.86, 30, 0.35, 0.3],
  ];
  for (const [name, piece, y, z, v, side, up] of CASES) {
    const want: Line = piece === 'üst' ? 'bar' : 'post', L = [1, -1].flatMap((end) => ([0, 1] as const).flatMap((att) => [1, -1].flatMap((s) => [false, true].map((pen) => run({ end, att, pen, b: to(end, y, z * s, v, side, up) })[0])))), all = (f: (q: Told) => unknown) => [...new Set(L.map((q) => String(q && f(q))))].join(' / ');
    ok(name, L.every((q) => q?.hit.e && sort(q.hit.list) === piece && q.line === want), `temas ${all((q) => q.hit.list.map((k) => `${k.piece} y ${k.y.toFixed(2)} z ${abs(k.z).toFixed(2)}`).join(' + '))}; önce ${all((q) => q.guess[0])}, şimdi ${all((q) => q.line)}`);
  }
}

// ------------------------------------------------------------------ 3.
console.log('\n3. Rastgele toplar');
{
  const R = new Rng(39), N = 9000, sorts: Record<Piece, number[]> = { yan: [0, 0, 0], üst: [0, 0, 0], köşe: [0, 0, 0] }, late = LATER.map(() => [0, 0, 0]), first: string[] = []; let mute = 0, off = 0, walked = 0, mirror = 0, mirrors = 0, twice = 0, mixed = 0, silent = 0;
  for (let n = 0; n < N; n++) {
    const end = n & 1 ? 1 : -1, s = n & 2 ? 1 : -1, att = n & 4 ? 1 : 0, k = n % 3, y = k === 0 ? R.range(0.2, 2.6) : k === 1 ? R.range(2.4, 2.85) : R.range(2.3, 2.85), z = (k === 0 ? R.range(3.75, 4.25) : k === 1 ? R.range(0, 4) : R.range(3.7, 4.25)) * s, b = { ...to(end, y, z, R.range(8, 42), R.range(-0.9, 0.9), R.range(-0.4, 0.4), R.range(0.03, 0.12)), curl: R.chance(0.3) ? R.range(-9, 9) : 0, lift: R.chance(0.2) ? R.range(-4, 2) : 0, wob: R.chance(0.2) ? R.range(-0.34, 0.34) : 0 }, L = run({ end, att, b }, 100 + n);
    for (const q of L) {
      const { list, e } = q.hit; if (!e || !list.some((x) => x.v > LOUD)) { mute++; first.push(`${n}: olay ${!!e}, ${list.map((x) => x.piece + x.v.toFixed(2))}`); continue; } if (q.hit.off >= 0) { walked++; off = max(off, q.hit.off); } if (!q.line) { silent++; continue; }
      const want = truth(list), c = sorts[sort(list)]; c[0]++; if (q.guess[0] !== want) c[1]++; if (q.line !== want || e.bar !== (want === 'bar')) { c[2]++; first.push(`${n}: ${list.map((x) => `${x.piece} ${f2(x)} ${x.v.toFixed(2)}`).join(' + ')} → ${q.line}`); }
      q.guess.forEach((g, i) => { if (!g) return; late[i][0]++; if (g !== want) late[i][1]++; if (q.later[i] !== want) late[i][2]++; });
    }
    if (L.length > 1) { twice++; if (new Set(L.map((q) => q.line)).size > 1) mixed++; }
    if (n % 5 === 0) { const M = run({ end: -end, att, b: { ...b, x: -b.x, vx: -b.vx, curl: -b.curl, wob: -b.wob } }, 100 + n); mirrors++; if (M.map((q) => q.line).join() !== L.map((q) => q.line).join()) mirror++; }
  }
  const sum = (i: number) => Object.values(sorts).reduce((a, c) => a + c[i], 0); if (first.length) console.log('    ' + first.slice(0, 5).join('\n    '));
  for (const [p, c] of Object.entries(sorts)) ok({ yan: 'yalnız yan direğe değen', üst: 'yalnız üst direğe değen', köşe: 'birleşme yeri ya da ikisi birden' }[p]!, c[2] === 0 && c[0] > 200, `yanlış söz: önce ${pc(c[1], c[0])}, şimdi ${pc(c[2], c[0])}`);
  ok('eski tahmin bu ölçüde yakalanır', sum(1) > 100, `${pc(sum(1), sum(0))}`); ok('duyulan her temasın olayı var, fazlası yok', !mute, `${mute} fark; olayı olup spikerin sustuğu ${silent}`); ok('burada yürütülen top oyundakiyle aynı yere varıyor', walked > 500 && off < 1e-3, `${walked} topta en çok ${(off * 1000).toFixed(4)} mm`);
  ok('söz geciktikçe de değişmiyor', late.every((c) => !c[2] && c[0] > 200), LATER.map((n, i) => `${n} adım: önce %${((100 * late[i][1]) / late[i][0]).toFixed(1)}, şimdi %${((100 * late[i][2]) / late[i][0]).toFixed(1)}`).join('; ')); ok('iki kalede aynı', !mirror, `${mirror} fark / ${mirrors}`);
  console.log(`    bilgi: ${twice} top art arda iki kez duyuluyor, ${mixed} tanesinde biri üst direk, öbürü değil: iki ayrı olay, her biri kendi direğini söylüyor`);
}

// ------------------------------------------------------------------ 4.
const BITS = new Float64Array(1), HALVES = new Uint32Array(BITS.buffer), SHOTS = new Set(['shot', 'volley', 'bicycle', 'header']);
interface Played { print: number; steps: number; score: string; events: string; posts: { want: Line; line: Line | ''; bar?: boolean }[]; mute: number }
/** a whole match or a series between two computers. `aimed` = every second shot is sent at the wood, from the boot it comes from */
function play(Game: typeof Sim, m: number, series: boolean, aimed: boolean): Played {
  const S = new Game({ half: 80, difficulty: 0.76, seed: 390 + m * 7, human: false, draw: true, style: STYLES[1 + (m % 4)] }, [0.84, 0.78]), R = new Rng(m + 1), hits: Hit[] = [], P: Played = { print: 0, steps: 0, score: '', events: '', posts: [], mute: 0 }, mix = (x: number) => { BITS[0] = x; P.print = Math.imul(P.print ^ HALVES[0], 16777619) ^ HALVES[1]; }; watch(S, hits);
  if (series) { S.score = [2, 2]; S.period = 2; S.time = S.len; S.phase = 'half'; S.next = 'shootout'; S.nextHalf(); } else S.setPhase('kickoff');
  for (; P.steps < 60 * 600 && S.phase !== 'full'; P.steps++) {
    if (S.so?.stage === 'after' && m & 1) S.so.end = -1;      // the game always uses the right goal, here every second series goes on at the left one
    S.step(DT, IDLE); const b = S.ball; for (const x of [b.x, b.y, b.z, b.vx, b.vy, b.vz, b.curl, b.lift, b.hot, S.rng.s, S.phaseT, S.meter[0], S.meter[1]]) mix(x);
    for (const e of S.events) {
      const line = e.e === 'post' ? asked(e, S) : (eventCalls(e, S), ''), hit = e.e === 'post' && hits.find((h) => h.e === e); if (e.e === 'post') { if (hit) P.posts.push({ want: truth(hit.list), line, bar: e.bar }); else P.mute++; }
      P.events += `${P.steps}${Object.entries(e).filter(([k]) => k !== 'bar').map(([, v]) => (v && typeof v === 'object' ? v.id : v))};`;
      if (aimed && e.e === 'kick' && SHOTS.has(e.kind) && R.chance(series ? 0.8 : 0.5) && b.shot?.by === e.p) { const side = R.chance(0.5) ? 1 : -1, high = R.chance(0.4), y = high ? R.range(2.45, 2.75) : R.range(0.3, 2.6), z = side * (high ? R.range(0.3, 4) : R.range(3.84, 4.1)), X = S.goalX(e.p.team); b.curl = b.lift = b.wob = 0; (S as any).launch(X, y, z, hypot(X - b.x, z - b.z) / R.range(22, 32)); }
    }
    P.mute += hits.filter((h) => !h.e).length; hits.length = S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 3) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
  }
  P.score = JSON.stringify([S.score, S.stats, S.so?.kicks]); return P;
}
console.log('\n4. Seri penaltılar ve maçlar (önce ve şimdi yan yana)');
for (const [name, series, aimed, N] of [['seri penaltı, direğe nişanlı', true, true, 12], ['maç, şutların yarısı direğe', false, true, 6], ['maç, olduğu gibi', false, false, 6]] as const) {
  let same = 0, steps = 0; const was: Played['posts'] = [], now: Played['posts'] = []; let mute = 0; for (let m = 0; m < N; m++) { const [a, b] = [Before, Sim].map((g) => play(g, m, series, aimed)); if (a.print === b.print && a.steps === b.steps && a.score === b.score && a.events === b.events) same++; steps += b.steps; mute += b.mute; was.push(...a.posts); now.push(...b.posts); }
  const heard = (L: Played['posts']) => L.filter((p) => p.line), wrong = (L: Played['posts']) => heard(L).filter((p) => p.line !== p.want).length; ok(`${name}: söylenen direk doğru`, !wrong(now) && !mute && now.every((p) => p.bar === (p.want === 'bar')) && (!aimed || heard(now).length > 10), `${now.length} direk (üst ${now.filter((p) => p.want === 'bar').length}); yanlış söz: önce ${wrong(was)}, şimdi ${wrong(now)} / ${heard(now).length}`);
  ok(`${name}: oyun aynı`, same === N && was.every((p) => p.bar === undefined), `${same} / ${N}, ${steps} adımda top, zar, skor, sayaçlar, olaylar`);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
