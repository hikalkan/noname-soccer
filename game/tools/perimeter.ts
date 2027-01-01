// node tools/perimeter.ts - sahanın çevresi: top reklam panosuna, arkasındaki duvara ve tribüne nasıl çarpıyor, direğe çarpma ne zaman haber oluyor. ÖNCE = aynı sim.ts, yalnız bu iki kural eski haliyle. Aynı tohumla hep aynı sonuç
// 1. adı konmuş toplar: her biri dört köşede; önden, üstten aşan, arkadan, tepesine düşen, duvara ve tribüne giden, köşeye giden, 60 m/s
// 2. rastgele toplar: yolun sürekliliği, panonun içinden geçen, hız kazanan, dört köşede aynı mı
// 3. direk: oyunda, penaltıda ve seride haber; golden, auttan, düdükten ve sonucu belli olan atıştan sonra değil. Topun yolu, zar ve sayaçlar iki durumda da aynı
//    Ek pozisyonlar: direğe giden top yoldayken oyunu saat, çizgi ya da gol bitirir. Maçta seyrek ve taktiğe bağlı olan geç haber burada her koşuda aynı sayıda çıkar
// 4. eşlenik maçlar ve penaltı serileri
// Panonun ve duvarın yeri oyundan değil çizilen dünyadan okunur (stadium.ts, stadium.bin); bir sınır aşılırsa çıkış kodu 1
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { hypot, Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { G, Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Ev } from '../src/game/types.ts';

const T0 = Date.now(), DT = 1 / 60, W: any = globalThis, IDLE = newInput(); let dice = new Rng(1), bad = 0; Math.random = () => dice.next(); W.window = W;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); };
const cm = (x: number) => `${(x * 100).toFixed(1)} cm`, read = (file: string) => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

// ------------------------------------------------------------------ the game as it was
/** the two rules in sim.ts, new and old: nothing else is different, and whoever rewrites them hears of it here */
const FENCE = [`{ if (boards(x0, y0, z0, b, h) > 1) this.emit({ e: 'board' }); } // any higher and it clears the boards. The match camera goes after it: no deeper into the rows than the lens may follow
    else { if (ax > F.HX + 15) { b.vx *= -0.2; b.x = s * (F.HX + 15); } if (Math.abs(b.z) > F.HZ + 14) { b.vz *= -0.2; b.z = Math.sign(b.z) * (F.HZ + 14); } stand(x0, y0, z0, b, h); }`, `{ if (ax > F.HX + 5.9 && b.vx * s > 0) { b.x = s * (F.HX + 5.9); b.vx *= -0.45; this.emit({ e: 'board' }); } if (Math.abs(b.z) > F.HZ + 5 && b.vz * b.z > 0) { b.z = Math.sign(b.z) * (F.HZ + 5); b.vz *= -0.45; this.emit({ e: 'board' }); } }
    if (Math.abs(b.x) > F.HX + 9) { b.vx *= -0.2; b.x = s * (F.HX + 9); } if (Math.abs(b.z) > F.HZ + 8) { b.vz *= -0.2; b.z = Math.sign(b.z) * (F.HZ + 8); }`], WOOD = [`if (so ? so.stage === 'flight' : this.phase === 'play') this.emit({ e: 'post', hot, bar });`, `this.emit({ e: 'post', hot, bar });`];
const OLD: Record<string, string[][]> = { before: [FENCE, WOOD], wood: [WOOD] };
registerHooks({ load: (url, c, next) => { const r = next(url, c), rules = OLD[url.split('/sim.ts?')[1]]; if (!rules) return r; let source = String(r.source).replaceAll('\r\n', '\n'); for (const [now, was] of rules) { if (source.split(now).length !== 2) throw Error('sim.ts: kural bulunamadı: ' + now.slice(0, 90)); source = source.replace(now, () => was); } return { ...r, source }; } });
const load = async (which: string) => ((await import('../src/game/sim.ts?' + which)) as { Sim: typeof Sim }).Sim, Before = await load('before'), /** the new boards, but every touch of the wood is told */ Told = await load('wood');

// ------------------------------------------------------------------ the world as it is drawn
interface Spot { x: number; y: number; z: number }
interface Free extends Spot { vx: number; vy: number; vz: number }
const DRAWN = read('src/render/stadium.ts'), find = (re: RegExp) => { const m = DRAWN.match(re); if (!m) throw Error('stadium.ts: bulunamadı ' + re); return m[1]; };
const HIGH = +find(/h = ([\d.]+), tx = /), THICK = +find(/, t = ([\d.]+), lean = /), LEAN = +find(/lean = ([\d.]+);/), FOOT = +find(/-lean - t - ([\d.]+)\)/), RUNS: number[][] = new Function('F', `const ${find(/const (bz = [^;]+);/)}; return ${find(/const runs: [^=]+ = (\[\[.+\]\]);/)};`)(F);
/** a board from the side, metres towards the pitch and up: lit face, top, back */
const FACES = [[0, 0.05, -LEAN, HIGH], [-LEAN, HIGH, -LEAN - THICK, HIGH], [-LEAN - THICK, HIGH, -LEAN - THICK - FOOT, 0]];
const local = (r: number[], p: Spot) => { const L = hypot(r[2] - r[0], r[3] - r[1]), tx = (r[2] - r[0]) / L, tz = (r[3] - r[1]) / L, x = p.x - r[0], z = p.z - r[1]; return { L, s: x * tx + z * tz, d: z * tx - x * tz, y: p.y }; };
/** from the middle of the ball to the nearest board */
const apart = (p: Spot) => { let m = Infinity; for (const r of RUNS) { const { L, s, d, y } = local(r, p), by = Math.max(0, -s, s - L); for (const [a, b, c, e] of FACES) { const t = Math.max(0, Math.min(1, ((d - a) * (c - a) + (y - b) * (e - b)) / ((c - a) ** 2 + (e - b) ** 2))); m = Math.min(m, hypot(d - a - (c - a) * t, y - b - (e - b) * t, by)); } } return m; };
/** how high the middle of the ball was when it went through the front or the back of a board, null = it did not */
const through = (p: Spot, q: Spot) => { for (const r of RUNS) { const P = local(r, p), Q = local(r, q), dd = Q.d - P.d, dy = Q.y - P.y; for (const [a, b, c, e] of [FACES[0], FACES[2]]) { const D = dd * (e - b) - dy * (c - a); if (!D) continue; const t = ((a - P.d) * (e - b) - (b - P.y) * (c - a)) / D, u = ((a - P.d) * dy - (b - P.y) * dd) / D, s = P.s + (Q.s - P.s) * t; if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && s >= 0 && s <= P.L) return P.y + dy * t; } } return null; };
const SD = JSON.parse(read('src/render/stadium-data.json')) as { A: number; B: number; R: number; low: number[][] }, META = JSON.parse(read('public/assets/stadium.json'))['bowl.position'], BIN = readFileSync(new URL('../public/assets/stadium.bin', import.meta.url)), BOWL = new Float32Array(BIN.buffer.slice(BIN.byteOffset + META.o, BIN.byteOffset + META.o + META.n * 12));
/** metres behind the first row, below 0 = in front of it */
const ring = (x: number, z: number) => hypot(Math.max(0, Math.abs(x) - SD.A + SD.R), Math.max(0, Math.abs(z) - SD.B + SD.R)) - SD.R;
/** the front wall as it was modelled: where it stands and how high it is */
let FRONT = 9, WALL = 0; for (let i = 0; i < META.n; i++) FRONT = Math.min(FRONT, ring(BOWL[i * 3], BOWL[i * 3 + 2])); for (let i = 0; i < META.n; i++) if (ring(BOWL[i * 3], BOWL[i * 3 + 2]) < FRONT + 0.01) WALL = Math.max(WALL, BOWL[i * 3 + 1]);
/** metres the ball is inside the wall or under the floor of the rows */
const buried = (p: Spot) => { const d = ring(p.x, p.z); if (p.y < WALL) return d - FRONT + F.BALL; const row = SD.low.filter((r) => r[0] <= d).at(-1); return row ? row[1] - p.y + F.BALL : -1; };

// ------------------------------------------------------------------ a ball that is watched in every step
const copy = (b: Free): Free => ({ x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz }), pace = (b: Free) => hypot(b.vx, b.vy, b.vz);
interface Seen { way: Free[]; /** furthest a step has put it from where its own pace could have taken it, and what it has gained */ jump: number; jumps: number; gain: number; /** how deep it has been in a board, the wall or the rows */ deep: number; into: number; /** heights at which it went through a board */ holes: number[]; heard: Ev[] }
const seen = (): Seen => ({ way: [], jump: 0, jumps: 0, gain: 0, deep: 0, into: 0, holes: [], heard: [] });
function watch(S: Sim, o: Seen, when = () => true) {
  const fly = S.fly; S.fly = (b, h, real) => {
    if (!real) return fly.call(S, b, h, false); const was = copy(b), n = S.events.length; fly.call(S, b, h, true); if (!when()) return; const now = copy(b), j = hypot(now.x - was.x, now.y - was.y, now.z - was.z) - (pace(was) + 12.7 * Math.abs(S.ball.wob) /* struck without spin it swims to the side */) * h - 0.001; o.heard.push(...S.events.slice(n)); o.way.push(now);
    if (Math.abs(now.x) < 54 && Math.abs(now.z) < 35.5) return;      // the goal is measured in goalline.ts
    o.jump = Math.max(o.jump, j); if (j > 0.1) o.jumps++; o.gain = Math.max(o.gain, pace(now) - pace(was) - G * h); o.deep = Math.max(o.deep, F.BALL - apart(now)); o.into = Math.max(o.into, buried(now)); const y = through(was, now); if (y !== null) o.holes.push(y);
  };
}
/** nobody near the ball, and no restart that would take it away: the half is over */
function empty(Game: typeof Sim, seed = 5) { const S = new Game({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), by = S.mates(0)[9]; for (const p of S.ps) { p.off = p !== by && p.idx > 0; p.x = 0; p.z = p.team ? 22 : -22; } S.setPhase('half'); S.set = null; S.tick = 4; S.now = 3; S.sinceKick = 1; S.events.length = 0; Object.assign(S.ball, { owner: null, last: by, lastTeam: 0, target: null }); return { S, by }; }
function roll(Game: typeof Sim, b: Partial<Sim['ball']>, frames = 240): Seen { const { S } = empty(Game), o = seen(); Object.assign(S.ball, b); watch(S, o); for (let i = 0; i < frames; i++) { S.step(DT, IDLE); S.events.length = 0; } return o; }
/** thrown from (x, y, z) so that it is at height Y when it has gone `far` metres, with pace v over the ground, `side` = away from the middle of the ground */
const hurl = (x: number, y: number, z: number, vx: number, vz: number, far = 0, Y = y): Free => { const T = far / hypot(vx, vz); return { x, y, z, vx, vy: T ? (Y - y) / T + (G * T) / 2 : 0, vz }; };
const flip = (b: Free, sx: number, sz: number): Free => ({ ...b, x: b.x * sx, z: b.z * sz, vx: b.vx * sx, vz: b.vz * sz });

// ------------------------------------------------------------------ 1.
console.log(`Çizilen dünya: ${RUNS.length} pano, ${HIGH} m yüksek; duvar x ${(SD.A + FRONT).toFixed(2)}, z ${(SD.B + FRONT).toFixed(2)}, ${WALL.toFixed(2)} m yüksek`);
console.log('\n1. Adı konmuş toplar (dört köşede)');
{
  type Place = 'önünde' | 'arkasında' | 'tribünde'; const thuds = (o: Seen) => o.heard.filter((e) => e.e === 'board').length, place = (p: Spot): Place => (ring(p.x, p.z) > FRONT ? 'tribünde' : RUNS.some((r) => { const q = local(r, p); return q.s > -0.3 && q.s < q.L + 0.3 && q.d < -LEAN; }) ? 'arkasında' : 'önünde');
  /** it is heard once, and it has turned at the drawn face and no sooner: a step ends up to the length of a step away from it */ const touch = (o: Seen) => Math.min(...o.way.map(apart)), once = (o: Seen) => thuds(o) === 1 && touch(o) > F.BALL - 0.002 && touch(o) < F.BALL + 0.01 + Math.max(...o.way.map(pace)) / 120;
  const CASES: [string, Free, Place, ((o: Seen) => boolean)?][] = [
    ['kale arkası, yerden 12 m/s', hurl(54, F.BALL, 3, 12, 0), 'önünde', once], ['kale arkası, 0,7 m yüksekten 25 m/s', hurl(53, 0.6, 5, 25, 2, 3.7, 0.7), 'önünde', once], ['kalenin yanı, yerden 12 m/s', hurl(53, F.BALL, 15, 12, 3), 'önünde', once], ['taç çizgisi, yerden 12 m/s', hurl(10, F.BALL, 34, 5, 12), 'önünde', once], ['taç çizgisi, sıyırarak 25 m/s', hurl(-20, F.BALL, 35.5, 25, 4), 'önünde'],
    ['kale arkası, yerden 60 m/s', hurl(54, F.BALL, 3, 60, 0), 'önünde', once], ['taç çizgisi, 0,8 m, 60 m/s', hurl(10, 0.8, 34, 0, 60), 'önünde', once], ['köşeye, yerden 30 m/s', hurl(50, F.BALL, 32, 21, 20), 'önünde'], ['köşeye, yerden 60 m/s', hurl(50, F.BALL, 32, 42, 40), 'önünde'],
    ['kale arkasındaki panoyu aşan', hurl(50, 2.9, 2, 9, 0, 7.5, 1.4), 'arkasında'], ['kalenin yanındaki panoyu aşan', hurl(50, 3, 12, 8, 1, 7, 1.4), 'arkasında'], ['taç çizgisindeki panoyu aşan', hurl(5, 2.5, 32, 3, 7, 6, 1.4), 'arkasında'], ['panoyu aşıp duvardan dönen, 20 m/s', hurl(50, 2.2, 14, 20, 0, 8, 1.25), 'arkasında'],
    ['arkadan panoya, yerden 5 m/s', hurl(58.5, F.BALL, 15, -5, 0), 'arkasında', (o) => thuds(o) === 1], ['arkadan panoya, taç çizgisi, 8 m/s', hurl(-8, 0.4, 39.5, 0, -8, 1.5, 0.45), 'arkasında'], ['kale arkasında, panonun arkasından 8 m/s', hurl(58.9, 0.4, 3, -8, 0, 1.5, 0.45), 'arkasında'], ['arkadan 15 m/s, eğik sırtından yukarı seker', hurl(58.5, 0.4, 15, -15, 0, 1.5, 0.45), 'tribünde', (o) => thuds(o) > 0],
    ['üstten aut, panodan ağın arkasına döner', hurl(50.3, 3.6, 1, 20, 0, 6.3, 0.6), 'önünde', (o) => once(o) && o.way.some((q) => Math.abs(q.x) < 53.2) && !o.way.some((q) => Math.abs(q.x) > 50 && Math.abs(q.x) < 51.2 && q.y < 2.4)],
    ['arkadan aşıp sahaya dönen', hurl(58.5, 0.3, 15, -5, 0, 2.2, 1.6), 'önünde'], ['panonun tam üstüne düşen', { x: 56.32, y: 3, z: 20, vx: 0.1, vy: 0, vz: 0 }, 'arkasında', (o) => thuds(o) > 0], ['üst kenarına düşüp sahaya sekene kadar', { x: 56.05, y: 3, z: 20, vx: 0, vy: 0, vz: 0 }, 'önünde'],
    ['üstten aut, tribüne', hurl(50, 3.2, 1, 24, 0, 9, 3.6), 'tribünde', (o) => pace(o.way.at(-1)!) < 0.5], ['tribüne, taç çizgisinden', hurl(12, 3, 33, 4, 18, 7, 3.4), 'tribünde', (o) => pace(o.way.at(-1)!) < 0.5], ['köşe tribününe', hurl(50, 3, 33, 15, 9, 9, 3.4), 'tribünde'], ['gökten, 22 m yükseklikten', { x: 58, y: 22, z: 6, vx: 10, vy: -7, vz: 1 }, 'tribünde'],
  ];
  let first = ''; for (const [name, b, want, extra] of CASES) {
    let was = 0, good = true, thud = 0; for (const sx of [1, -1]) for (const sz of [1, -1]) { const p = flip(b, sx, sz); was = Math.max(was, roll(Before, p).jump); const o = roll(Sim, p), at = place(o.way.at(-1)!); thud = thuds(o); if (at === want && o.jump < 0.01 && o.gain < 0.01 && o.deep < 0.06 && o.into < 0.01 && !o.holes.length && (!extra || extra(o))) continue; good = false; first ||= `${name} (${sx}, ${sz}): ${at}, sıçrama ${cm(o.jump)}, hız artışı ${o.gain.toFixed(2)}, panoya ${cm(o.deep)}, duvara ${cm(o.into)}, delik ${o.holes.map((y) => y.toFixed(2))}, ses ${thud}, en yakın ${cm(touch(o))}, son ${JSON.stringify(o.way.at(-1))}`; }
    ok(name, good, `${want}, pano sesi ${thud}${was > 0.1 ? `; önce ${cm(was)} ışınlanıyordu` : ''}`);
  } if (first) console.log('    ilk hata: ' + first);
}

// ------------------------------------------------------------------ 2.
console.log('\n2. Rastgele toplar');
{
  const R = new Rng(83), N = 9000, A = seen(), B = seen(); let hit = [0, 0], thrown = 0, mirror = 0, away = 0, skim = 9; const count = { önünden: 0, üstünden: 0, arkasından: 0 } as Record<string, number>;
  for (let n = 0; n < N; n++) {
    const kind = n % 3, line = n % 2 === 0, along = line ? R.range(0, 54) : R.range(0, 36), v = R.range(1, n % 5 ? 34 : 60), g = R.range(-1.2, 1.2) + (kind === 2 ? Math.PI : 0), out = kind === 0 ? R.range(-6, -0.4) : kind === 1 ? R.range(-5, 1) : R.range(0.9, 1.6), y = kind === 0 ? R.range(F.BALL, 0.8) : kind === 1 ? R.range(1.3, 9) : R.range(F.BALL, 1.3), vy = kind === 0 ? R.range(-1, 3) : kind === 1 ? R.range(-22, 8) : R.range(-1, 6);
    const o = Math.cos(g) * v, a = Math.sin(g) * v, foot = line ? 37.2 : along < 7.3 ? 56.8 : 56.2, p: Free = line ? { x: along, y, z: foot + out, vx: a, vy, vz: o } : { x: foot + out, y, z: along, vx: o, vy, vz: a }; if (buried(p) > -0.01 || apart(p) < 0.14) continue; thrown++; count[['önünden', 'üstünden', 'arkasından'][kind]]++;
    const curl = R.chance(0.3) ? R.range(-8, 8) : 0, [was, now] = [Before, Sim].map((g) => roll(g, { ...p, curl }, 150)); [was, now].forEach((o, i) => { const T = i ? B : A; if (o.jumps) hit[i]++; for (const k of ['jump', 'gain', 'deep', 'into'] as const) T[k] = Math.max(T[k], o[k]); T.holes.push(...o.holes); });
    if (now.way.some((q) => !Number.isFinite(q.x + q.y + q.z + pace(q)) || Math.abs(q.x) > 65 || Math.abs(q.z) > 46)) away++; for (const y of now.holes) skim = Math.min(skim, y);    if (n % 6 === 0) for (const [sx, sz] of [[-1, 1], [1, -1], [-1, -1]]) { const m = roll(Sim, { ...flip(p, sx, sz), curl: curl * sx * sz }, 150); if (m.way.some((q, i) => q.x !== now.way[i].x * sx || q.y !== now.way[i].y || q.z !== now.way[i].z * sz)) mirror++; }
  }
  console.log(`  ${thrown} top: ${Object.entries(count).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  ok('eski kural bu ölçüde yakalanır', hit[0] > 500 && A.holes.length > 500, `${hit[0]} top ışınlanıyordu, en çok ${cm(A.jump)}; panonun içinden ${A.holes.length} geçiş`); ok('ışınlanma yok, hiçbir adım topun kendi yolundan uzun değil', !hit[1] && B.jump < 0.001, `en çok ${cm(Math.max(0, B.jump))}`); ok('çarpan top hız kazanmaz', B.gain < 0.01, `${B.gain.toFixed(3)} m/s`);
  ok('panonun içine girmez, yalnız üst kenarını sıyırır', B.deep < 0.06, `en çok ${cm(B.deep)} (önce ${cm(A.deep)})`); ok('panonun içinden geçmez', skim > 0.9, `${B.holes.length ? `${B.holes.length} top yükselirken üst kenarı sıyırıp aşıyor, en alçağı ${skim.toFixed(2)} m` : '0'}`); ok('duvarın ve tribün basamaklarının içine girmez', B.into < 0.01, `en çok ${cm(Math.max(0, B.into))}`); ok('stadyumda kalır', !away); ok('dört köşede bit bit aynı', !mirror, `${mirror} fark`);
}

// ------------------------------------------------------------------ 3.
console.log('\n3. Direğe çarpma ne zaman haber');
/** late news under the old rules in the extra positions, see `ENDS` */ let strays = 0;
{
  /** thrown at the post or the bar from in front, or from out of the net, in whatever state the match is */
  const front = (e: number, s: number): Free => ({ x: e * 47, y: 0.8, z: s * 3.95, vx: e * 24, vy: 0.6, vz: 0 }), inner = (e: number, s: number): Free => ({ x: e * 48, y: 0.8, z: s * 3.4, vx: e * 24, vy: 0.6, vz: s * 5.0 }), bar = (e: number): Free => ({ x: e * 47, y: 2.5, z: 1, vx: e * 24, vy: 1.9, vz: 0 }), out = (e: number, s: number): Free => ({ x: e * 51.2, y: 0.6, z: s * 3.72, vx: -e * 14, vy: 0.4, vz: s * 1.6 });
  interface Thrown { posts: number; order: string; state: string; way: string; S: Sim }
  /** everything but the ball that must not notice whether the wood was news */ const state = (S: Sim) => JSON.stringify([S.rng.s, S.score, S.stats, S.phase, S.meter, S.turnedAt, S.so && [S.so.how, S.so.since, S.so.stage, S.so.kicks], S.ps.map((p) => [p.x, p.z, p.vx, p.vz, p.state])]);
  const go = (Game: typeof Sim, b: Free, set: (S: Sim) => void, frames = 40): Thrown => { const { S, by } = empty(Game), way: number[] = [], order: string[] = []; S.phase = 'play'; Object.assign(S.ball, b, { hot: 1 }); S.ball.shot = { by, t: 0, on: true, fine: false, dist: 11, pen: false }; S.lastShot = { by, t: S.now }; if (Math.sign(b.x) !== S.dir[0]) S.dir = [-S.dir[0], -S.dir[1]]; set(S); S.events.length = 0; let posts = 0; for (let i = 0; i < frames; i++) { S.step(DT, IDLE); for (const e of S.events) { if (e.e === 'post') posts++; if (['post', 'goal', 'so', 'miss', 'nogoal'].includes(e.e)) order.push(e.e === 'so' ? `so:${e.how}` : e.e); } S.events.length = 0; way.push(S.ball.x, S.ball.y, S.ball.z, S.ball.vx, S.ball.vy, S.ball.vz, S.ball.hot); }
    return { posts, order: order.join(' '), state: state(S), way: way.join(), S }; };
  /** a shoot-out with the ball just struck */
  const series = (S: Sim, stage: 'flight' | 'after') => { const b = { ...S.ball }; S.ps.forEach((p) => { p.off = false; }); S.score = [3, 3]; S.period = 2; S.phase = 'half'; S.next = 'shootout'; S.nextHalf(); S.so!.end = Math.sign(b.x); S.phase = 'play'; S.set = null; S.so!.stage = stage; S.so!.t = 0; S.so!.how = stage === 'after' ? 'goal' : ''; S.inGoal = stage === 'after'; S.pk!.gk.x = 0; Object.assign(S.ball, b, { shot: b.shot }); };
  const LIVE: [string, (e: number, s: number) => Free, (S: Sim) => void, string][] = [['oyunda yan direkten dönen', front, () => {}, 'post'], ['oyunda üst direkten dönen', bar, () => {}, 'post'], ['direkten giren gol: önce DİREK, sonra gol', inner, () => {}, 'post goal'], ['maç içi penaltı', front, (S) => { S.ball.shot!.pen = true; }, 'post'], ['seri penaltı, dönen', front, (S) => series(S, 'flight'), 'post so:post'], ['seri penaltı, direkten giren', inner, (S) => series(S, 'flight'), 'post so:goal']];
  const LATE: [string, (e: number, s: number) => Free, (S: Sim) => void][] = [['gol olmuş, ağdan dönüyor', out, (S) => { S.inGoal = true; S.lastGoal = 0; S.setPhase('goal'); }], ['aut olmuş', front, (S) => S.dead('goalkick', 1, 44.5, 3.6)], ['korner olmuş', bar, (S) => S.dead('corner', 0, 49.6, 31.6)], ['faul düdüğünden sonra', front, (S) => S.dead('freekick', 1, 20, 5, 'foul')], ['devre düdüğünden sonra', front, (S) => S.setPhase('half')], ['maç bitmiş', bar, (S) => S.setPhase('full')], ['seride atış sonuçlanmış', out, (S) => series(S, 'after')]];
  const all = (b: (e: number, s: number) => Free, set: (S: Sim) => void) => [1, -1].flatMap((e) => [1, -1].map((s) => [Told, Sim].map((g) => go(g, b(e, s), set)))), same = (r: Thrown[][]) => r.every(([a, b]) => a.way === b.way && a.state === b.state);
  for (const [name, b, set, want] of LIVE) { const r = all(b, set); ok(`${name}`, r.every(([a, n]) => n.order === want && a.order === want) && same(r), [...new Set(r.map((x) => x[1].order))].join(' | ')); }
  for (const [name, b, set] of LATE) { const r = all(b, set); ok(`${name}: çarpar, seker, haber olmaz`,r.every(([a, n]) => a.posts > 0 && n.posts === 0) && same(r), `haber ${r.reduce((x, [a]) => x + a.posts, 0)} → ${r.reduce((x, [, n]) => x + n.posts, 0)}, yol ve durum ${same(r) ? 'aynı' : 'FARKLI'}`); }

  // The same without a phase set by hand: the ball is on its way to the wood, and the clock, the line or the goal ends the play before it gets there, or just after. Nobody plays it, so no tactics can make it rarer
  /** struck off the turf with the game's own flight, `x` in front of the goal line and `z` from the middle, to be `X` behind the line, Y high and Z from the middle. Returns the seconds it takes */
  const strike = (S: Sim, e: number, x: number, z: number, X: number, Y: number, Z: number, v: number, curl = 0) => { const T = hypot(x + X, z - Z) / v; Object.assign(S.ball, { x: e * (F.HX - x), y: F.BALL, z, curl }); S['launch'](e * (F.HX + X), Y, Z, T); return T; };
  const POSITIONS = 100, ENDS: [string, (S: Sim, R: Rng, e: number, s: number) => number][] = [
    ['devre düdüğü top yoldayken', (S, R, e, s) => { const bar = R.chance(0.5), T = strike(S, e, R.range(10, 28), R.range(-20, 20), 0, bar ? F.GH + R.range(-0.12, 0.12) : R.range(0.3, 2.2), s * (bar ? R.range(0, 3.5) : F.GW + R.range(-0.15, 0.15)), R.range(14, 24)); S['addT'] = 2.5; S.time = S.len + 2.5 - T * R.range(0.3, 1.2); return T; }],
    ['havada auta çıkıp kavisle dönen', (S, R, e, s) => strike(S, e, R.range(0.3, 0.8), s * R.range(16, 26), R.range(-0.15, 0.1), R.range(0.4, 2.2), s * F.GW, R.range(18, 24), -e * s * R.range(6, 9.5))],
    ['dar açıdan gol, ardından uzak direk', (S, R, e, s) => strike(S, e, R.range(1.2, 3), s * R.range(8, 14), R.range(0.1, 0.2), R.range(0.4, 2.2), -s * F.GW, R.range(18, 28))],
  ];
  /** `posts` = off the wood in play, `late` = after the event that has ended it, also within one step */
  const stray = (Game: typeof Sim, n: number, aim: (typeof ENDS)[number][1]) => { const { S } = empty(Game, 700 + n), e = n & 1 ? 1 : -1, way: number[] = []; let open = true, posts = 0, late = 0; S.dir = [e, -e]; S.setPhase('play'); const T = aim(S, new Rng(1300 + n), e, n & 2 ? 1 : -1); S.events.length = 0;
    for (let i = 0; i < T * 60 + 12; i++) { S.step(DT, IDLE); for (const q of S.events) { if (q.e === 'phase') open = q.p === 'play'; if (q.e === 'post') { if (open) posts++; else late++; } } S.events.length = 0; way.push(S.ball.x, S.ball.y, S.ball.z, S.ball.vx, S.ball.vy, S.ball.vz, S.ball.hot); } return { posts, late, way: way.join(), state: state(S) }; };
  for (const [name, aim] of ENDS) {
    const r = Array.from({ length: POSITIONS }, (_, n) => [Before, Told, Sim].map((g) => stray(g, n, aim))), sum = (i: number, k: 'posts' | 'late') => r.reduce((x, q) => x + q[i][k], 0), alike = r.filter(([, a, b]) => a.way === b.way && a.state === b.state && a.posts === b.posts).length; strays += sum(0, 'late');
    ok(`${name}: eskisi yakalanır, yenisi susar`, sum(0, 'late') > 2 && sum(1, 'late') > 2 && !sum(2, 'late') && alike === POSITIONS, `geç haber ${sum(0, 'late')} → ${sum(2, 'late')}, oyundaki haber ${sum(1, 'posts')} → ${sum(2, 'posts')}, ${alike} / ${POSITIONS} bit bit aynı`);
  }
}

// ------------------------------------------------------------------ 4.
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), MATCHES = 72, SERIES = 24;
interface Played extends Seen { path: number[]; log: string[]; late: number; posts: number; pens: string; goals: number; shots: number; corners: number; kicks: number; ms: number; steps: number }
function play(Game: typeof Sim, m: number): Played {
  dice = new Rng(4100 + m); const human = m % 3 < 2, S = new Game({ half: 80, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 910 + m * 7, human, style: STYLES[1 + (m % 4)] }, [0.84, [0.8, 0.76, 0.78, 0.76][m % 4]]), I = newInput(), game: any = (W.__game = { S, ctl: {} }), P: Played = { ...seen(), path: [], log: [], late: 0, posts: 0, pens: '', goals: 0, shots: 0, corners: 0, kicks: 0, ms: 0, steps: 0 }; (0, eval)(BOT);
  if (m >= MATCHES) { S.score = [3, 3]; S.period = 2; S.time = S.len; S.phase = 'half'; S.next = 'shootout'; S.nextHalf(); } else S.setPhase('kickoff'); watch(S, P);
  for (let i = 0; i < 60 * 600 && S.phase !== 'full'; i++) {
    const open = S.so ? S.so.stage === 'flight' : S.phase === 'play'; if (human) game.ctl.bot(I); S.step(DT, I); P.steps++; for (const k of BTNS) I[k].pressed = I[k].released = false;
    for (const e of S.events) { if (e.e === 'post') { if (open) P.posts++; else P.late++; if (!open) continue; } if (e.e === 'goal') P.goals++; if (e.e === 'so') P.pens += e.ok ? '1' : '0'; if (e.e === 'set') { if (e.kind === 'corner') P.corners++; if (e.kind === 'goalkick') P.kicks++; } P.log.push(`${i} ${e.e} ${'kind' in e ? e.kind : ''}${'team' in e ? e.team : ''}`); }
    S.events.length = 0; let h = 0; for (const p of S.ps) h = (h * 31 + p.x * 7 + p.z) % 1e6; P.path.push(S.ball.x, S.ball.y, S.ball.z, S.rng.s, h, (S.so ? S.so.stage === 'flight' : S.phase === 'play') ? 1 : 0); if (S.phase === 'goal' && S.phaseT > 3) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
  }
  P.shots = S.stats.shots[0] + S.stats.shots[1]; P.log.push(JSON.stringify([S.score, S.stats, S.rng.s])); return P;
}
console.log(`\n4. Eşlenik maçlar (${MATCHES} maç, ${SERIES} penaltı serisi)`);
{
  const was: Played[] = [], told: Played[] = [], now: Played[] = [], inside: string[] = [], unlike: string[] = []; let whole = 0; for (let m = 0; m < MATCHES + SERIES; m++) {
    const [a, t, b] = [Before, Told, Sim].map((g) => play(g, m)); was.push(a); told.push(t); now.push(b); if (t.log.join() !== b.log.join() || t.path.length !== b.path.length || t.path.some((v, i) => v !== b.path[i])) unlike.push(`maç ${m}`);
    const n = Math.min(a.path.length, b.path.length); let i = 0; while (i < n && a.path[i] === b.path[i]) i++; if (i === n && a.path.length === b.path.length) { whole++; continue; } const j = i - (i % 6), p = b.path; if (p[j + 5] || (Math.abs(p[j]) < 55 && Math.abs(p[j + 2]) < 36)) inside.push(`maç ${m} adım ${j / 6}: ${p.slice(j, j + 3).map((v) => v.toFixed(1))}`);
  }
  const sum = (P: Played[], f: (p: Played) => number) => P.reduce((x, p) => x + f(p), 0), most = (P: Played[], f: (p: Played) => number) => Math.max(...P.map(f)), line = (P: Played[]) => `${sum(P, (p) => p.goals)} gol / ${sum(P, (p) => p.shots)} şut, ${sum(P, (p) => p.corners)} korner, ${sum(P, (p) => p.kicks)} kale vuruşu, direk ${sum(P, (p) => p.posts)}, pano ${sum(P, (p) => p.heard.filter((e) => e.e === 'board').length)}`;
  console.log(`  önce  ${line(was)}\n  şimdi ${line(now)}`); const pens = (P: Played[]) => P.slice(MATCHES).map((p) => p.pens).join(' ');
  ok('eski kural bu maçlarda ve ek pozisyonlarda yakalanır', sum(was, (p) => p.jumps) > 5 && sum(was, (p) => p.late) + strays > 2, `maçlarda ${sum(was, (p) => p.jumps)} ışınlanma, en çok ${cm(most(was, (p) => p.jump))}; geç direk haberi maçlarda ${sum(was, (p) => p.late)}, ek pozisyonlarda ${strays}`); ok('ışınlanma yok, hız artışı yok', !sum(now, (p) => p.jumps) && most(now, (p) => p.jump) < 0.001 && most(now, (p) => p.gain) < 0.01, `en çok ${cm(Math.max(0, most(now, (p) => p.jump)))}`);
  ok('panonun, duvarın ve tribünün içine girmez', most(now, (p) => p.deep) < 0.06 && most(now, (p) => p.into) < 0.01 && !now.some((p) => p.holes.some((y) => y < 0.9)), `panoya en çok ${cm(Math.max(0, most(now, (p) => p.deep)))} (önce ${cm(most(was, (p) => p.deep))}), içinden geçen ${sum(now, (p) => p.holes.length)} (önce ${sum(was, (p) => p.holes.length)})`);
  ok('gol, aut ve devreden sonra direk haberi yok', !sum(now, (p) => p.late), `${sum(told, (p) => p.late)} → 0`); ok('susturulan haber hiçbir şeyi değiştirmez: top, oyuncular, zar, olaylar', !unlike.length, `${MATCHES + SERIES - unlike.length} / ${MATCHES + SERIES} maç bit bit aynı, oyundaki ${sum(now, (p) => p.posts)} direk haberi yerinde ${unlike.slice(0, 3).join(', ')}`);
  ok('maçlar ilk kez hep ölü top panodayken ayrılır, karar verilmişken', !inside.length, `${whole} sonuna kadar aynı, ${MATCHES + SERIES - whole} ayrılan ${inside.slice(0, 3).join('; ')}`); ok('seri penaltıların sonucu aynı', pens(was) === pens(now), `${pens(now).replaceAll(' ', '').length} atış`);
  { const { S } = empty(Sim), time = (b: Free) => { const t = process.hrtime.bigint(); for (let i = 0; i < 2e5; i++) { Object.assign(S.ball, b); S.fly(S.ball, 1 / 120, true); S.events.length = 0; } return Number(process.hrtime.bigint() - t) / 2e5; }, mid = { x: 10, y: 3, z: 5, vx: 12, vy: 2, vz: 3 }; time(mid); const a = time(mid), b = time({ x: 56, y: 0.5, z: 15, vx: 20, vy: 0, vz: 3 }); console.log(`  hesap yükü, bir adım: sahada ${(a / 1000).toFixed(2)} µs, panoya çarparken ${(b / 1000).toFixed(2)} µs`); }
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
