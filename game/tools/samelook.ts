// node --experimental-transform-types tools/samelook.ts [oyunun önceki kopyası] [gol sayısı] - gol tekrarının yeri kısa yoldan seçilince de aynı yer mi (plan, src/game/highlight.ts). Maç oynatmaz: goller ve uçan kaleci elle çizilmiştir, yarım dakikadan kısa sürer
// Kalecinin uçuşu aranırken yerlerin çoğu filme alınmadan elenir. Bu yalnız iki şeye dayanır: önünde hiçbir şey yokken uçuşun kaybı en azdır, resmin kenarı da onu ancak artırır. Burada ikisi de ölçülür
// Önceki kopyanın klasörü verilirse (içinde src/game/highlight.ts olan) her gol ikisine de sorulur: aynı kareler, aynı yol, aynı bakış, aynı açıklık, son bitine kadar. Ne kadar iş yapıldığı saatle değil, banda kaç kez bakıldığıyla denetlenir; süreler yalnız yazılır
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { clamp, hypot, lerp, Rng, smooth } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { flight, plan, shrouded, Take, Tape, type P3, type Strike } from '../src/game/highlight.ts';

const T0 = Date.now(), OLD = process.argv[2] ? ((await import(pathToFileURL(resolve(process.argv[2], 'src/game/highlight.ts')).href)) as { plan: typeof plan }) : null, GOALS = +(process.argv[3] ?? 16), HIT = 90, GK = 11, WHO = 9; let bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? '✓' : '✗ HATA'} ${name}  ${note}`); }, at = (a: number[], k: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] ?? 0, sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

// ------------------------------------------------------------------ goals that are drawn
type V = [x: number, y: number, z: number];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a: V, b: V, p: number, q: number): V => [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q], unit = (a: V): V => mix(a, a, 1 / (hypot(...a) || 1), 0);
/** The keeper's joints in the order of the tape (JOINTS in highlight.ts), metres from his hips: towards his head, to his left, to where his chest looks. knee = how far he has pulled up his legs, low = how far his second arm stays behind the first */
const body = (knee: number, low: number): V[] => [[0, 0, 0], [0.3, 0, 0], [0.5, 0, 0], [0.65, 0, 0.02], [0.45, 0.2, 0], [0.73, 0.2, 0.05], [1, 0.17, 0.1], [0.45, -0.2, 0], [0.7 - low * 0.4, -0.24, low * 0.2], [0.95 - low * 0.5, -0.2, low * 0.4], [-0.05, 0.1, 0], [-0.4, 0.12, knee], [-0.8 + knee, 0.1, knee * 0.4], [-0.05, -0.1, 0], [-0.42, -0.12, knee * 0.6], [-0.85 + knee * 0.5, -0.1, 0], [-0.84 + knee, 0.1, knee * 0.4 + 0.12], [-0.9 + knee * 0.5, -0.1, 0.12]];

/** bare = the same goal as if nobody had drawn the keeper: then nobody looks for his flight */
interface Scene { T: Tape; bare: Tape; m: Strike }
/** Goal n: from somewhere in front of it into one of its corners, with the keeper in the air, a crowded box and the referee in it. Dice of its own: number n is always the same goal */
function scene(n: number): Scene {
  const R = new Rng(7000 + n * 131), s = n % 2 ? 1 : -1, side = n % 4 < 2 ? 1 : -1, dist = R.range(9, 25), x0 = F.HX - dist, z0 = R.range(-9, 9), z1 = side * R.range(2.4, 3.5), y1 = R.range(0.3, 2.2), v = R.range(23, 31) / 60, long = hypot(dist, z1 - z0), bow = R.range(0, 0.5), drift = R.range(-0.03, 0.03);
  const ball = (f: number): P3 => {
    const t = f - HIT; if (t <= 0) return { x: s * (x0 + t * 0.075), y: F.BALL, z: z0 + t * drift }; const way = t * v, on = Math.min(way, long + 1.5), u = Math.min(1, way / long);
    return { x: s * (x0 + (dist / long) * on), y: Math.max(F.BALL, lerp(F.BALL, y1, u) + bow * 4 * u * (1 - u) - Math.max(0, way - long - 1.5) * 0.25), z: clamp(z0 + ((z1 - z0) / long) * on, -3.75, 3.75) };
  };
  let line = HIT; while (s * ball(line).x < F.HX + F.BALL) line++;
  const leap = line - R.range(14, 22), deep = R.range(0.4, 1.6), zk = z1 * R.range(0.45, 0.8), low = R.range(0.6, 1.1), lies = R.range(1.25, 1.6), slant = R.range(-0.35, 0.35), roll = R.range(-0.6, 0.6), J = body(R.range(0, 0.38), R.range(0, 1)), hips = (f: number): V => { const u = smooth(leap, line, f); return [s * (F.HX - deep), lerp(1, low, u), lerp(z0 * 0.1, zk, u)]; };
  const pose = (f: number, i: number) => {
    if (i !== GK) return null; const a = lies * smooth(leap, leap + 9, f), up: V = [Math.sin(a) * Math.sin(slant), Math.cos(a), Math.sin(a) * side * Math.cos(slant)], ahead = unit(mix([-s, 0, 0], up, 1, s * up[0])), front = mix(ahead, cross(up, ahead), Math.cos(roll), Math.sin(roll)), left = cross(up, front), h = hips(f);
    return Float32Array.from([...J.flatMap(([p, q, r]) => h.map((w, d) => w + up[d] * p + left[d] * q + front[d] * r)), ...front]);
  };
  // nine of them in the box, the others further back, each on his own slow way; the referee near the box and his assistants on the line
  const men = Array.from({ length: 25 }, (_, i) => { const near = i % 2 === 1, x = i === 22 ? R.range(24, 38) : i > 22 ? R.range(30, 44) : near ? R.range(28, 47) : R.range(-10, 20), z = i > 22 ? (i === 23 ? 33 : -33) : i === 22 || near ? R.range(-12, 12) : R.range(-28, 28); return { x: i ? x : -47, z, vx: R.range(-0.04, 0.04), vz: R.range(-0.04, 0.04) }; });
  const bare = new Tape(); for (let f = 0; f < line + 60; f++) { const b = ball(f), h = hips(f); bare.push(b, men.map((p, i) => (i === GK ? { x: h[0], z: h[2] } : i === WHO ? { x: s * (x0 + Math.min(f - HIT, 12) * 0.075 - 0.5), z: z0 + Math.min(f - HIT, 12) * drift } : { x: s * (p.x + p.vx * (f - HIT)), z: p.z + p.vz * (f - HIT) }))); }
  return { bare, T: Object.create(bare, { pose: { value: pose } }) as Tape, m: { who: WHO, hit: HIT, line, s, gk: GK, art: n % 5 === 4 } };
}

// ------------------------------------------------------------------ what is compared
/** how it is shown: window, whether it is a big goal, and which angle the one before had */
const VIEWS: [name: string, aspect: number, big: boolean, last: string][] = [['16:9', 16 / 9, false, ''], ['16:9 büyük', 16 / 9, true, ''], ['16:9, önceki yandan', 16 / 9, false, 'side'], ['16:9 büyük, önceki önden', 16 / 9, true, 'front'], ['9:16 büyük', 9 / 16, true, '']];
/** the first thing in which these two are not the same to the last bit, '' = none */
function other(a: Take, b: Take): string {
  if (a.angle !== b.angle) return 'angle'; for (const k of ['from', 'n', 'over', 'score', 'veil'] as const) if (a[k] !== b[k]) return k; for (const k of ['a', 'b', 'to'] as const) for (const d of ['x', 'y', 'z'] as const) if (a[k][d] !== b[k][d]) return k;
  for (const k of ['clock', 'ride', 'lean', 'yaw', 'pitch', 'far', 'tan'] as const) { const p = a[k], q = b[k]; if (!p !== !q || p?.some((v, i) => v !== q![i])) return k; } return '';
}
const others = (A: Take[], B: Take[]) => (A.length !== B.length ? 'sayı' : A.map((k, i) => other(k, B[i])).find((d) => d) ?? '');
/** the angles of this goal, and how often the tape has been asked for the ball until they were found */
function ask(how: typeof plan, T: Tape, m: Strike, [, aspect, big, last]: (typeof VIEWS)[number]): [Take[], number] { let n = 0; const C = Object.create(T, { ball: { value: (f: number) => { n++; return T.ball(f); } } }) as Tape; return [how(C, m, aspect, big, last), n]; }
/** a lens that stands at p and follows the ball through a long lens: a man in the air is often beside that picture */
function still(T: Tape, m: Strike, p: P3): Take {
  const from = m.hit - 10, k = new Take('side', from, m.line + 20 - from, p, p); for (let i = 0; i < k.n; i++) { const b = T.ball(from + i), l = hypot(b.x - p.x, b.z - p.z); k.clock[i] = i / 40; k.yaw[i] = Math.atan2(b.x - p.x, b.z - p.z); k.pitch[i] = Math.atan2(b.y - p.y, l); k.far[i] = l; k.tan[i] = 0.06; } return k;
}

const scenes = Array.from({ length: GOALS }, (_, n) => scene(n)), idle: string[] = [], above: string[] = [], again: string[] = [], changed: string[] = [], work = { now: [0, 0], was: [0, 0] }; let moved = 0, shots = 0, beside = 0;
scenes.forEach(({ T, bare, m }, n) => {
  const air = flight(T, m), alone = air.map((w) => ({ ...w, head: [w.head[0], w.head[1], []], glove: [w.glove[0], w.glove[1], []], ball: [w.ball[0], w.ball[1], []] })) as unknown as typeof air; if (!air.length) idle.push(`${n}`);
  /** nobody in front of him <= himself and the others <= and the edge of the picture as well */
  const grows = (k: Take, aspect: number, what: string) => { const a = shrouded(alone, k), b = shrouded(air, k), c = shrouded(air, k, aspect); if (c.all > b.all) beside++; if (a.all > b.all || a.worst > b.worst || b.all > c.all || b.worst > c.worst) above.push(`${n} ${what}`); };
  for (const aspect of [16 / 9, 9 / 16]) for (let a = 0; a < 16; a++) for (const r of [7, 15]) grows(still(T, m, { x: m.s * (F.HX - 2) + Math.sin((a * Math.PI) / 8) * r, y: 1 + (a % 3), z: Math.cos((a * Math.PI) / 8) * r }), aspect, `${a}/${r}`);
  for (const v of VIEWS) {
    const [now, n1] = ask(plan, T, m, v), [blind, n0] = ask(plan, bare, m, v), where = `${n}, ${v[0]}`; shots += now.length; work.now[0] += n0; work.now[1] += n1; if (others(now, blind)) moved++; for (const k of now) grows(k, v[1], v[0]); const twice = others(now, plan(T, m, v[1], v[2], v[3])); if (twice) again.push(`${where}: ${twice}`);
    if (OLD) { const [was, w1] = ask(OLD.plan, T, m, v), [before, w0] = ask(OLD.plan, bare, m, v), a = others(now, was), b = others(blind, before); work.was[0] += w0; work.was[1] += w1; if (a) changed.push(`${where}: ${a}`); if (b) changed.push(`${where}, kalecisi çizilmemiş: ${b}`); }
  }
});

console.log(`\n${GOALS} gol, ${GOALS * VIEWS.length} tekrar, ${shots} açı\n\n1. ÖRNEK`); ok('kaleci hepsinde uçuyor', !idle.length, idle.join(', ')); ok('uçuş yüzünden başka yere geçen tekrarlar var', moved > 0, `${moved}`);
console.log('\n2. KISA YOL'); ok('uçuşun kaybı önünde bir şey olunca da resmin kenarında da azalmaz', !above.length, above.slice(0, 5).join(' | ')); ok('uçuşun resme sığmadığı bakışlar da ölçüldü', beside > 0, `${beside}`); ok('aynı golde hep aynı açı', !again.length, again.slice(0, 5).join(' | '));
const more = ([a, b]: number[]) => b - a; if (!OLD) console.log(`       uçuşu aramak banda %${((100 * more(work.now)) / work.now[0]).toFixed(0)} daha çok baktırıyor\n       önceki kopya verilmedi: onunla karşılaştırma atlandı`); else {
  console.log('\n3. ÖNCEKİ KOPYA'); ok('bütün açılar son bitine kadar aynı', !changed.length, changed.length ? `${changed.length}: ${changed.slice(0, 5).join(' | ')}` : ''); ok('uçuşu aramak belirgin az iş', more(work.now) < 0.8 * more(work.was), `ek bakış ${more(work.was)} > ${more(work.now)}, uçuşsuz ${work.was[0]} > ${work.now[0]}`);
  // each of the four in turn and twice, the quicker run counts: nobody pays for the other's warming up. Only written down, a clock proves nothing on a busy machine
  const ms: number[][] = [[], [], [], []]; for (const { T, bare, m } of scenes) for (const [, aspect, big, last] of VIEWS.slice(0, 2)) { const t = [Infinity, Infinity, Infinity, Infinity]; for (let go = 0; go < 2; go++) [[OLD.plan, bare], [OLD.plan, T], [plan, bare], [plan, T]].forEach(([how, tape], i) => { const t0 = performance.now(); (how as typeof plan)(tape as Tape, m, aspect, big, last); t[i] = Math.min(t[i], performance.now() - t0); }); t.forEach((x, i) => ms[i].push(x)); }
  ['önce, uçuşsuz', 'önce, uçuşla', 'şimdi, uçuşsuz', 'şimdi, uçuşla'].forEach((name, i) => console.log(`       ${name.padEnd(16)} ortanca ${at(ms[i], 0.5).toFixed(1).padStart(5)}  yüzde 95 ${at(ms[i], 0.95).toFixed(1).padStart(5)}  en çok ${at(ms[i], 1).toFixed(1).padStart(5)}  toplam ${sum(ms[i]).toFixed(0).padStart(5)} ms`));
}
console.log(`\n${bad ? `${bad} HATA` : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(1)} sn`); process.exitCode = bad ? 1 : 0;
