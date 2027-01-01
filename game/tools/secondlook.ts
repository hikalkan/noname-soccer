// node --experimental-transform-types tools/secondlook.ts - golün ikinci açısı kalecinin uçuşunu kaybediyorsa başka yere geçiyor mu (retell, src/game/story.ts). Birkaç saniye sürer, maç oynatmaz: gerçek gollerde aynı şeyi flightview.ts ölçer, onun yerine geçmez
// Düz bir şut ve boylu boyunca uçan bir kaleci, ikisi de elle çizilmiş; iki kale, iki köşe. Mercek bir kez uçuşun tam uzantısına konur (boyu görünmez), bir kez sahanın içine (boyu görünür)
import { clamp, hypot, lerp, wrapPi } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { flight, plan, shrouded, Take, Tape, type P3, type Strike } from '../src/game/highlight.ts';
import { APART, retell, way } from '../src/game/story.ts';

const T0 = Date.now(), WIDE = 16 / 9, HIT = 70, DIVES = 88; let bad = 0;
const ok = (name: string, wrong: string[], note = '') => { if (wrong.length) bad++; console.log(`  ${wrong.length ? 'HATA' : 'ok  '} ${name.padEnd(74)} ${wrong.length ? wrong.join(' | ') : note}`); };
/** where something is at which frame, straight on from one to the next, as in storytouch.ts */
const at = (w: number[][], t: number) => { let i = 0; while (i < w.length - 2 && w[i + 1][0] <= t) i++; const a = w[i], b = w[i + 1], u = clamp((t - a[0]) / (b[0] - a[0]), 0, 1); return a.slice(1).map((v, k) => lerp(v, b[k + 1], u)); };
/** the shot at the right goal and into the corner at +z: the ball, the man who strikes it, the keeper */
const BALL = [[0, 27, 0.125, -3], [HIT, 33, 0.125, -3], [110.6, 51.9, 0.5, 3.23], [170, 51.7, 0.125, 3.23]], SCORER = [[0, 26.5, -3], [HIT, 32.5, -3]], KEEPER = [[0, 48.4, 0], [85, 48.4, -0.1], [100, 48.2, 1]];
/** The keeper's joints in the order of the tape (JOINTS in highlight.ts), metres from his hips: towards his head, to his left shoulder, to where his chest looks */
const BODY = [[0, 0, 0], [0.3, 0, 0], [0.5, 0, 0], [0.65, 0, 0], [0.45, 0.2, 0], [0.75, 0.2, 0], [1, 0.17, 0], [0.45, -0.2, 0], [0.75, -0.2, 0], [1, -0.17, 0], [-0.05, 0.1, 0], [-0.45, 0.1, 0], [-0.85, 0.1, 0], [-0.05, -0.1, 0], [-0.45, -0.1, 0], [-0.85, -0.1, 0], [-0.9, 0.1, 0.12], [-0.9, -0.1, 0.12]];
/** metres, for the right goal and +z: two places along his flight, one before his gloves and one behind his boots, and two from which all of him is seen. Of each pair one is always far enough from the first look */
const ALONG = [[47, 1.3, 16], [47, 1.3, -14]], ACROSS = [[30, 1.6, 12], [30, 1.6, -15]];

/** bare = the same tape as if nobody had drawn the keeper */
function scene(sx: 1 | -1, sz: 1 | -1): { bare: Tape; T: Tape; m: Strike } {
  const id = (i: number) => (sx > 0 ? i : (i + 11) % 22), bare = new Tape(); let line = HIT; while (at(BALL, line)[0] < F.HX + F.BALL) line++;
  for (let f = 0; f < line + 60; f++) {
    const men: { x: number; z: number }[] = [], [x, y, z] = at(BALL, f); for (let i = 0; i < 22; i++) { const [a, b] = i === 9 ? at(SCORER, f) : i === 11 ? at(KEEPER, f) : i ? [(i < 11 ? -12 : 12) - 2 * i, i < 11 ? 26 : -26] : [-48, 0]; men[id(i)] = { x: sx * a, z: sz * b }; }
    bare.push({ x: sx * x, y, z: sz * z }, men);
  }
  const gk = id(11), pose = (f: number, i: number) => {
    if (i !== gk) return null; const flat = f >= DIVES, [x, z] = bare.man(f, gk), hips = [x, flat ? 0.8 : 1, z], up = flat ? [0, 0.1, sz] : [0, 1, 0], left = flat ? [0, -sx * sz, 0] : [0, 0, sx], front = [-sx, 0, 0];
    return Float32Array.from([...BODY.flatMap(([a, b, c]) => hips.map((h, d) => h + up[d] * a + left[d] * b + front[d] * c)), ...front]);
  };
  return { bare, T: Object.create(bare, { pose: { value: pose } }) as Tape, m: { who: id(9), hit: HIT, line, s: sx, gk } };
}
/** a lens that stands at p and only follows the ball, in the frames of this look */
function still(T: Tape, like: Take, p: P3): Take {
  const k = new Take('front', like.from, like.n, p, p); k.clock.set(like.clock); k.over = like.over; for (let i = 0; i < k.n; i++) { const b = T.ball(k.from + i), l = hypot(b.x - p.x, b.z - p.z); k.yaw[i] = Math.atan2(b.x - p.x, b.z - p.z); k.pitch[i] = Math.atan2(b.y - p.y, l); k.far[i] = hypot(l, b.y - p.y); k.tan[i] = 0.3; } return k;
}

const none: string[] = [], blind: string[] = [], moves: string[] = [], reads: string[] = [], near: string[] = [], cut: string[] = [], other: string[] = [], alone: string[] = [], undrawn: string[] = [], stays: string[] = [], seen: string[] = [];
for (const sx of [1, -1] as const) for (const sz of [1, -1] as const) {
  const where = `${sx > 0 ? 'sağ' : 'sol'} kale ${sz > 0 ? '+' : '-'}z`, { bare, T, m } = scene(sx, sz), air = flight(T, m), [one, two] = plan(T, m, WIDE, true); if (!air.length || !two) { none.push(where); continue; }
  const looks = () => (sx * Math.PI) / 2, worst = (k: Take) => shrouded(air, k, WIDE).worst, apart = (k: Take) => Math.abs(wrapPi(way(T, k, m.hit) - way(T, one, m.hit))), place = (L: number[][]) => L.map(([x, y, z]) => still(T, two, { x: sx * x, y, z: sz * z })).find((k) => apart(k) > APART)!;
  const sore = place(ALONG), good = place(ACROSS); if (worst(sore) < 0.6 || worst(good) > 0.4) blind.push(`${where}: ${worst(sore).toFixed(2)}, ${worst(good).toFixed(2)}`);
  const now = retell(T, sore, WIDE, looks, one), again = retell(T, sore, WIDE, looks, one); seen.push(`${worst(sore).toFixed(2)} > ${worst(now).toFixed(2)}`);
  if (now === sore) moves.push(where); if (worst(now) > 0.4) reads.push(`${where}: ${worst(now).toFixed(2)}`); if (apart(now) < APART - 1e-6) near.push(where); if (now.from !== sore.from || now.n !== sore.n || now.over !== sore.over || !now.clock.every((c, i) => c === sore.clock[i])) cut.push(where);
  if ((['x', 'y', 'z'] as const).some((d) => now.a[d] !== again.a[d] || now.b[d] !== again.b[d]) || now.yaw.some((y, i) => y !== again.yaw[i])) other.push(where);
  if (retell(T, sore, WIDE, looks) !== sore) alone.push(where); if (retell(bare, sore, WIDE, looks, one) !== sore) undrawn.push(where); if (retell(T, good, WIDE, looks, one) !== good) stays.push(where);
}
console.log('\n1. ÖRNEK'); ok('kaleci uçar, golün iki açısı vardır', none); ok('uçuşun uzantısındaki mercek onu kaybeder, sahanın içindeki görür', blind);
console.log('\n2. UÇUŞU KAYBEDEN İKİNCİ AÇI'); ok('onaylanmaz, başka yere geçer', moves); ok('orada başı, eldiveni ve boyu okunur', reads, `en çok kaybolan ${seen.join(', ')}`); ok('ilk açıdan en az 30 derece ayrı', near); ok('aynı kareler, aynı hız', cut); ok('aynı golde hep aynı yer', other);
console.log('\n3. YERİNDE KALANLAR'); ok('uçuşu gösteren ikinci açı', stays); ok('ondan önce açı gösterilmemişse düz şutun açısı', alone); ok('kalecisi çizilmemiş bant', undrawn);
console.log(`\n${bad ? `${bad} HATA` : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(1)} sn`); process.exitCode = bad ? 1 : 0;
