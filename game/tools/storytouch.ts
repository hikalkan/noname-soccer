// node --experimental-transform-types tools/storytouch.ts - gol tekrarının hikayesi (read, src/game/story.ts) topa kimin dokunduğunu doğru okuyor mu. Birkaç saniye sürer, maç oynatmaz: take.ts'nin yanında durur, onun yerine geçmez
// Her örnek elle çizilmiş bir top yolu ve birkaç adamdır. Eldivenin ve kayan ayağın ne kadar uzandığı buraya yazılmaz, keeper.ts ile rescue.ts'den okunur: orada büyürse burada görülür
// 1. temas var: hikaye onu, adamını ve karesini söyler   2. temas yok ya da başka bir şey: uydurmaz   3. kamera: aynı kareler, aynı hız. Hepsi iki kalede ve iki kanatta
import { readFileSync } from 'node:fs';
import { clamp, hypot, lerp } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { plan, Tape, type Strike, type Take } from '../src/game/highlight.ts';
import { plain, read, retell, strike, type Plot } from '../src/game/story.ts';

const T0 = Date.now(), num = (file: string, re: RegExp) => { const m = re.exec(readFileSync(new URL(`../src/game/${file}`, import.meta.url), 'utf8')); if (!m) throw Error(`${file}: ${re} bulunamadı`); return m.slice(1).map(Number); }; let bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); };
/** metres from the middle of him: the gloves of a keeper at full stretch, and the boot of a man who slides */
const [GLOVE] = num('keeper.ts', /SPAN = ([\d.]+)/), [AHEAD, BESIDE] = num('rescue.ts', /AHEAD: ([\d.]+), BESIDE: ([\d.]+)/), [LEG] = num('rescue.ts', /TOUCH: ([\d.]+), FULL/), BOOT = hypot(AHEAD, BESIDE) + LEG;

/** where something is at which frame, straight on from one to the next: [frame, x, y, z] for the ball, [frame, x, z] for a man */
type Way = number[][]; const at = (w: Way, t: number) => { let i = 0; while (i < w.length - 2 && w[i + 1][0] <= t) i++; const a = w[i], b = w[i + 1] ?? a, u = b === a ? 0 : clamp((t - a[0]) / (b[0] - a[0]), 0, 1); return a.slice(1).map((v, k) => lerp(v, b[k + 1], u)); };
/** from frame t on it flies from there over the line at z1, v metres in a frame, and stays in the net */
const into = (t: number, [x, y, z]: number[], z1: number, v: number): Way => { const X = F.HX + 1.9, Z = z + ((z1 - z) * (X - x)) / (F.HX - x), T = hypot(X - x, Z - z) / v; return [[t, x, y, z], [t + T, X, 0.5, Z], [t + T + 60, X - 0.2, F.BALL, Z]]; };
/** The side of 9 attacks the goal at +x, 11 is its keeper. 8 plays with 9, 14 against him; whoever is not named stands far away. hit = the frame of the strike of 9; by = who has turned the ball, -1 = the wood; at = and in which frame */
interface Scene { name: string; ball: Way; men: Record<number, Way>; hit: number; plot: Plot; by?: number; at?: number }
const HIT: Scene[] = [
  { name: 'tam boy uzanan eldivenden seken', hit: 104, plot: 'rebound', by: 11, at: 84, ball: [[0, 28, 0.125, -6.2], [50, 34, 0.125, -4], [84, 48.2, 0.9, 2.6], ...into(104, [43.5, 0.5, 6.2], -1, 0.42)],
    men: { 8: [[0, 27.5, -6.4], [50, 33.5, -4.2]], 9: [[0, 38, 9], [104, 43.2, 6.5]], 11: [[0, 48.6, 0], [70, 48.2, -0.1], [84, 48.2, 2.6 - GLOVE], [104, 48.2, 2.75 - GLOVE]] } },
  { name: 'eldivenin hızını kesip yana bıraktığı top', hit: 84, plot: 'rebound', by: 11, at: 68, ball: [[0, 26, 0.125, -6.5], [40, 32, 0.125, -5.5], [68, 44, 0.8, -1], ...into(84, [47.52, 0.4, 3.16], 1, 0.4)],
    men: { 8: [[0, 25.5, -6.6], [40, 31.5, -5.6]], 9: [[0, 42, 8], [84, 47.2, 3.6]], 11: [[0, 48.6, 0], [55, 45.5, -0.4], [68, 44.3, 0.1], [90, 44.4, 0.2]] } },
  { name: 'kornerde yumruklanan top', hit: 150, plot: 'rebound', by: 11, at: 114, ball: [[0, 49.65, 0.125, -31.6], [30, 49.65, 0.125, -31.6], [114, 44.6, 2.2, -1], ...into(150, [35, 0.9, 4], -2, 0.48)],
    men: { 7: [[0, 41, -4], [114, 43.4, -1.4]], 8: [[0, 49.4, -31.9]], 9: [[0, 36, -3], [150, 34.7, 4.3]], 11: [[0, 48.6, 0], [96, 47.5, -0.2], [114, 45, -0.6], [135, 45.2, -0.5]] } },
  { name: 'direkten dönen', hit: 94, plot: 'rebound', by: -1, at: 72, ball: [[0, 31, 0.125, -1], [40, 36, 0.125, -1], [72, 49.86, 1.1, 3.857], ...into(94, [48.5, 0.5, -3.9], -1, 0.4)],
    men: { 8: [[0, 30.5, -1], [40, 35.5, -1]], 9: [[0, 44, -6], [94, 48.1, -4.2]], 11: [[0, 48.6, 0], [60, 48.6, 0.6], [94, 48.6, 0.2]] } },
  { name: 'ceza sahasının dışında bloklanan şut', hit: 70, plot: 'rebound', by: 14, at: 50, ball: [[0, 20, 0.125, 3.4], [40, 24, 0.125, 3], [50, 28.5, 0.5, 2.2], ...into(70, [26.5, 0.125, -1.5], 1.5, 0.5)],
    men: { 8: [[0, 19.5, 3.5], [40, 23.5, 3.1]], 9: [[0, 22, -4], [70, 26.1, -1.7]], 14: [[0, 30, 1], [44, 29, 2], [50, 28.8, 2.15]] } },
  // struck in one step and at his leg in the next: in the frames before it the ball all but stands still at the boot. It only slips off him (turn 0.58 of its pace)
  { name: 'ayağın dibinde bloklanan şut: bir adım uçar, sıyırıp geçer', hit: 70, plot: 'rebound', by: 14, at: 57, ball: [[0, 33, 0.125, 4.6], [56, 37.2, 0.125, 5], [57, 37.55, 0.2, 4.93], ...into(70, [39.89, 0.4, 2.46], -1, 0.45)],
    men: { 8: [[0, 32.5, 4.6], [56, 36.7, 5.05], [80, 38, 5]], 9: [[0, 38, 0], [57, 39.3, 3.4], [70, 39.6, 2.7]], 14: [[0, 41, 3.5], [56, 37.93, 4.75], [57, 37.85, 4.8], [80, 37.9, 4.7]] } },
  { name: 'golcünün ayağının dibinde bloklanıp yine ona gelen kendi şutu', hit: 80, plot: 'rebound', by: 14, at: 57, ball: [[0, 34, 0.125, -2.2], [56, 38, 0.125, -2], [57, 38.3, 0.2, -1.97], ...into(80, [36.46, 0.4, 0.79], 2, 0.46)],
    men: { 9: [[0, 33.5, -2.3], [56, 37.5, -2.05], [80, 36.2, 0.5]], 14: [[0, 42, -1], [56, 38.75, -1.9], [57, 38.6, -1.92], [90, 38.7, -1.8]] } },
  { name: 'eldivenin ucundan içeri', hit: 70, plot: 'turned', by: 11, at: 103, ball: [[0, 27, 0.125, -3], [70, 33, 0.125, -3], ...into(103, [47.9, 1.6, 3], 2.86, 0.3)],
    men: { 9: [[0, 26.5, -3], [70, 32.5, -3], [103, 36, -2.5]], 11: [[0, 48.2, 0], [88, 47.9, 0], [103, 47.9, 3 - GLOVE], [125, 48, 3.3 - GLOVE]] } },
  { name: 'çizgide kayan ayağın yalnız hızını kestiği top', hit: 80, plot: 'turned', by: 14, at: 110, ball: [[0, 32, 0.125, 2], [80, 38, 0.125, 2], ...into(110, [49.4, 0.125, -1.6], -1.79, 0.179)],
    men: { 9: [[0, 31.5, 2], [80, 37.5, 2], [110, 42, 1]], 11: [[0, 48.5, 1], [95, 48, 2], [105, 47.4, 3.4]], 14: [[0, 44, -9], [96, 48, -4.9], [110, 49.4, -1.6 - BOOT], [120, 49.6, -1.1 - BOOT]] } },
  { name: 'iç direkten içeri', hit: 60, plot: 'turned', by: -1, at: 94, ball: [[0, 30, 0.125, -4], [60, 36, 0.125, -4], ...into(94, [49.95, 0.8, 3.806], 3.748, 0.4137)],
    men: { 9: [[0, 29.5, -4], [60, 35.5, -4]], 11: [[0, 48.4, 0], [94, 48.3, 0.8]] } },
  // worked out with frame() of mouth.ts: 0.8 of the step to the post, off it at (50.08, 3.8167), over the line with what is left, and one step later it is in the side net. No frame shows its new way
  { name: 'çizgiyi geçtiği adımda iç direk, hemen arkasında yan ağ', hit: 60, plot: 'turned', by: -1, at: 95, ball: [[0, 31.6, 0.125, -7.3], [60, 37.552, 0.125, -7.3193], [94, 49.792, 0.8, 3.5607], [95, 50.1725, 0.82, 3.8336], [96, 50.634, 0.84, 3.916], [97, 51.08, 0.86, 3.95], [101, 51.6, 0.7, 3.93], [160, 51.5, 0.125, 3.8]],
    men: { 9: [[0, 31.1, -7.4], [60, 37.1, -7.6]], 11: [[0, 48.4, 0], [94, 48.3, -0.6]] } },
  { name: 'eldivenden sonra direk: top yolunun bir karış yanında çizilir', hit: 60, plot: 'turned', by: -1, at: 94, ball: [[0, 30, 0.125, -4], [60, 36, 0.125, -4], ...into(94, [49.93, 1.2, 3.64], 3.588, 0.336)],
    men: { 9: [[0, 29.5, -4], [60, 35.5, -4]], 11: [[0, 48.4, 0], [94, 48.2, 1.2]] } },
];
const NOT: Scene[] = [
  { name: 'kalecinin yetişemediği düz şut', hit: 70, plot: 'shot', ball: [[0, 27, 0.125, -3], ...into(70, [33, 0.125, -3], 2.6, 0.49)], men: { 9: [[0, 26.5, -3], [70, 32.5, -3]], 11: [[0, 48.4, 0], [85, 48.4, -0.1], [100, 48.2, 1]] } },
  { name: 'kalecinin dibinde çimden seken şut', hit: 70, plot: 'shot', ball: [[0, 27, 0.125, -3], [70, 33, 0.125, -3], ...into(98, [46.5, 0.125, 1], 2.037, 0.377)], men: { 9: [[0, 26.5, -3], [70, 32.5, -3]], 11: [[0, 48.4, 0], [98, 46.9, 2.1]] } },
  { name: 'direğin yanından yan ağa giren şut', hit: 60, plot: 'shot', ball: [[0, 32, 0.125, -1], [60, 38, 0.125, -1], [90, 50.4, 0.9, 3.86], [93, 50.75, 0.8, 3.88], [150, 50.8, 0.125, 3.8]], men: { 9: [[0, 31.5, -1], [60, 37.5, -1]], 11: [[0, 48.3, 0.5]] } },
  // the match ends the step of the goal as soon as the ball is in, here after half of it: 0.24 m instead of 0.48. It has passed the post 3 cm clear and lost none of its pace
  { name: 'gol adımı yarım kalan, direğin dibinden geçen şut', hit: 60, plot: 'shot', ball: [[0, 30, 0.125, -4.05], [60, 36.1, 0.125, -3.9607], [93, 49.96, 0.9, 3.7149], [94, 50.17, 0.91, 3.8312], [95, 50.5, 0.9, 3.92], [99, 50.9, 0.6, 3.9], [150, 50.9, 0.125, 3.8]], men: { 9: [[0, 29.5, -4.05], [60, 35.6, -4]], 11: [[0, 48.4, 0], [94, 48.3, 0.8]] } },
  { name: 'ayağın dibinde bloklanan orta: kaleye vurulmamış, seken değil', hit: 68, plot: 'shot', ball: [[0, 40.5, 0.125, 17], [56, 44, 0.125, 14], [57, 44.05, 0.2, 13.62], ...into(68, [42.51, 0.4, 11.42], 1, 0.45)],
    men: { 8: [[0, 40.1, 17.4], [56, 43.65, 14.4], [80, 44, 14.2]], 9: [[0, 38, 9], [56, 41.5, 10.8], [68, 42.3, 11.75]], 14: [[0, 45, 9], [56, 44.1, 13.25], [57, 44.15, 13.33], [80, 44.3, 13]] } },
  { name: 'pas, pası verenin dibinde rakip: asist', hit: 100, plot: 'assist', at: 40, ball: [[0, 26, 0.125, -13], [40, 30, 0.125, -12], ...into(100, [42, 0.125, -3], 1.5, 0.45)],
    men: { 8: [[0, 25.5, -13.1], [40, 29.5, -12.2]], 9: [[0, 34, -2], [100, 41.7, -3.3]], 14: [[0, 27, -11.5], [40, 30.9, -11.9]] } },
  { name: 'golcünün kalecinin dibinde kontrolü: seken değil, asist', hit: 100, plot: 'assist', ball: [[0, 29, 0.125, 0], [20, 30.8, 0.125, 0], [80, 44, 0.125, 0], ...into(100, [44.6, 0.125, -1.8], 1, 0.45)],
    men: { 8: [[0, 28.5, 0], [20, 30.3, 0]], 9: [[0, 36, 0], [80, 43.6, 0.2], [100, 44.2, -1.55]], 11: [[0, 48.6, 0], [80, 45.3, 0.3], [100, 45.6, -0.2]] } },
  { name: 'top sürerken yapılan müdahale', hit: 90, plot: 'shot', ball: [[0, 31.6, 0.125, 0], [70, 40, 0.125, 0], ...into(90, [38, 0.125, 5], 1, 0.5)], men: { 8: [[0, 30.2, 0], [70, 38.6, 0], [90, 39.5, 0]], 9: [[0, 36, 6], [90, 37.7, 5.3]], 14: [[0, 43, 0.5], [70, 40.5, 0.1]] } },
  { name: 'orta sahada kesilen pas', hit: 98, plot: 'shot', ball: [[0, 14, 0.125, 0], [30, 18, 0.125, 0], [78, 30, 0.125, 0], ...into(98, [28, 0.125, 3], -1, 0.5)], men: { 8: [[0, 13.5, 0], [30, 17.5, 0]], 9: [[0, 24, 4], [98, 27.6, 3.2]], 14: [[0, 33, 1], [78, 30.4, 0.2]] } },
  { name: 'bir saniye önceki kurtarış: seken değil, şut da asist sayılmaz', hit: 100, plot: 'shot', ball: [[0, 35, 0.125, -4], [10, 36, 0.125, -4], [40, 48.2, 0.9, 2.6], ...into(100, [40, 0.125, 8], 1, 0.45)],
    men: { 8: [[0, 34.5, -4], [10, 35.5, -4]], 9: [[0, 38, 10], [100, 39.7, 8.3]], 11: [[0, 48.2, 0], [26, 48.2, -0.1], [40, 48.2, 2.6 - GLOVE], [70, 48.3, 2.7 - GLOVE]] } },
];

/** the scene on a tape. sx = -1: at the other goal, where the sides change over, sz = -1: on the other wing */
function film(q: Scene, sx: 1 | -1, sz: 1 | -1): { T: Tape; m: Strike } {
  const id = (i: number) => (sx > 0 ? i : (i + 11) % 22), rest = (i: number) => (i === 0 ? [-48, 0] : i === 11 ? [48.6, 0] : i < 11 ? [-12 - 2 * i, 26] : [12 - 2 * i, -26]); let line = q.hit; while (at(q.ball, line)[0] < F.HX + F.BALL) line++; const T = new Tape();
  for (let f = 0; f < line + 60; f++) { const [x, y, z] = at(q.ball, f), men: { x: number; z: number }[] = []; for (let i = 0; i < 22; i++) { const [a, b] = q.men[i] ? at(q.men[i], f) : rest(i); men[id(i)] = { x: sx * a, z: sz * b }; } T.push({ x: sx * x, y, z: sz * z }, men); } return { T, m: { who: id(9), hit: q.hit, line, s: sx, gk: id(11) } };
}
const cuts: string[] = [], hits: string[] = []; let moved = 0, takes = 0;
function tell(q: Scene) {
  const wrong: string[] = []; for (const sx of [1, -1] as const) for (const sz of [1, -1] as const) {
    const { T, m } = film(q, sx, sz), where = `${sx > 0 ? 'sağ' : 'sol'} kale ${sz > 0 ? '+' : '-'}z`; for (const aspect of sx + sz > 1 ? [16 / 9, 9 / 16] : [16 / 9]) {
      const k: Take = plan(T, m, aspect, false)[0], t = read(T, k), by = q.by === undefined ? t.by : q.by < 0 ? -1 : sx > 0 ? q.by : (q.by + 11) % 22; takes++; if (strike(k) !== m.hit) hits.push(`${q.name}, ${where}`);
      if (t.plot !== q.plot || t.by !== by || t.who !== m.who || t.s !== sx || (q.at !== undefined && Math.abs(t.at - q.at) > 1)) wrong.push(`${where}: ${t.plot}, adam ${t.by}, kare ${t.at}`);
      // the other place, if there is one: not a frame more, not a moment slower, and never less of the story
      const s = retell(T, k, aspect, () => (sx * Math.PI) / 2); if (s !== k) moved++; if (s.from !== k.from || s.n !== k.n || s.over !== k.over || !s.clock.every((c, i) => c === k.clock[i]) || (t.plot === 'shot' && s !== k) || plain(T, s, t, aspect) < plain(T, k, t, aspect) - 1e-9) cuts.push(`${q.name}, ${where}`);
    }
  }
  ok(q.name, !wrong.length, wrong.length ? wrong.join(' | ') : q.plot);
}
console.log(`\n1. TEMAS VAR  eldiven ${GLOVE.toFixed(2)} m, kayan ayak ${BOOT.toFixed(2)} m uzanır`); HIT.forEach(tell); console.log('\n2. UYDURMAZ'); NOT.forEach(tell);
console.log('\n3. KAMERA'); ok('vuruş karesi bandın saatinden doğru okunur', !hits.length, hits.join(' | ')); ok('aynı kareler, aynı hız; düz şutta açı kalır; hikaye daha kötü okunmaz', !cuts.length, cuts.length ? cuts.join(' | ') : `${takes} çekim, ${moved} tanesi başka yerden`);
console.log(`\n${bad ? `${bad} HATA` : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(1)} sn`); process.exitCode = bad ? 1 : 0;
