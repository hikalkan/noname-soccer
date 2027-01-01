// node --experimental-transform-types tools/headform.ts - is a head round where a face is round? The packed models as they are, and the shader that paints them:
// 1. where the triangles go: enough of them on cheeks, jaw, chin and temples, few where nobody looks, and no more than before  2. the eye is an almond and the paint knows it, no ditch under the ear
// 3. a beard is made of hairs and thins out, nobody's hairline is drawn with a compass  4. the pull of the face ends softly on the neck. Numbers are millimetres
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assemble, compile } from './glsl.ts';

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2);
const ROOT = fileURLToPath(new URL('..', import.meta.url)), G = globalThis as any;
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx);
  return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
const pen: any = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 1 }) : /Gradient$|Pattern$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
G.document = { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) }; THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
G.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { HAIRS, loadPlayers, PlayerView } = await import('../src/player/view.ts'), { TEAMS } = await import('../src/player/kit.ts'), { loadPack, packGeometry } = await import('../src/core/assets.ts'), { HEAD } = await import('../src/player/visage.ts'); await loadPlayers();
const at = (a: number[], q: number) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] : NaN), mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length, lum = (c: ArrayLike<number>) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

// ---- the skin of a head, seen from the middle between the eyes like in visage.ts
type P3 = THREE.Vector3; const EYE = [0.0318, 0, 0.0672], EYE_R = 0.0125;
interface Tri { at: P3[]; key: string[]; mid: P3; n: P3; area: number }
const head = (g: THREE.BufferGeometry): Tri[] => {
  const P = g.attributes.position, R = g.attributes.region, I = g.index!.array, l: Tri[] = []; for (let i = 0; i < I.length; i += 3) {
    const t = [I[i], I[i + 1], I[i + 2]]; if (t.some((v) => R.getX(v) > 0.5 || P.getY(v) < 1.5)) continue; const q = t.map((v) => new THREE.Vector3(P.getX(v), P.getY(v) - 1.705, P.getZ(v) - 0.004)), n = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])), area = n.length() / 2; if (area < 1e-12) continue;
    l.push({ at: q, key: q.map((p) => p.toArray().map((v) => v.toFixed(6)).join()), mid: q[0].clone().add(q[1]).add(q[2]).divideScalar(3), n: n.normalize(), area });
  } return l;
};
/** nobody ever sees these: inside of the mouth, and the cups the eyeballs lie in */
const hidden = (t: Tri) => { const { x, y, z } = t.mid, e = new THREE.Vector3(Math.abs(x) - EYE[0], y, z - EYE[2]), n = new THREE.Vector3(x < 0 ? -t.n.x : t.n.x, t.n.y, t.n.z); return (x / 0.0262) ** 2 + ((y + 0.0722) / 0.0148) ** 2 + ((z - 0.054) / 0.0295) ** 2 < 1.12 || (e.length() < EYE_R + 0.0012 && e.dot(n) < 0); };
const jaw = (z: number) => -0.1235 + (0.080 - z) * 0.6 - 0.225 * Math.max(0.030 - z, 0), PATCH: Record<string, (p: P3) => boolean> = {
  elmacık: ({ x, y, z }) => Math.abs(x) > 0.038 && y > -0.052 && y < -0.014 && z > 0.020, çene: ({ x, y, z }) => Math.abs(x) > 0.022 && y < -0.070 && y > jaw(z) - 0.002 && z > -0.005,
  'çene ucu': ({ x, y, z }) => Math.abs(x) < 0.022 && y < -0.095 && y > -0.128 && z > 0.060, şakak: ({ x, y, z }) => Math.abs(x) > 0.030 && y > 0.022 && y < 0.055 && z > 0.030 };
/** edges inside a part: how long they are, and how far a flat facet lies off the round thing it stands for */
const facets = (l: Tri[], inside: (p: P3) => boolean) => {
  const by = new Map<string, { len: number; t: Tri[] }>(); for (const t of l) if (inside(t.mid)) for (let j = 0; j < 3; j++) { const a = t.key[j], b = t.key[(j + 1) % 3], k = a < b ? a + b : b + a, e = by.get(k) ?? { len: t.at[j].distanceTo(t.at[(j + 1) % 3]), t: [] }; e.t.push(t); by.set(k, e); }
  const all = [...by.values()]; return { len: all.map((e) => e.len * 1000), off: all.filter((e) => e.t.length === 2).map((e) => (Math.min(...e.t.map((t) => (2 * t.area) / e.len)) * e.t[0].n.angleTo(e.t[1].n) * 1000) / 8) };
};

const PACKS = await Promise.all((['player', 'keeper'] as const).map(async (tag) => { const p = await loadPack(tag); return { tag, lod: [0, 1].map((l) => { const g = packGeometry(p, `lod${l}`); return { all: g.index!.count / 3, skin: head(g) }; }) }; }));
console.log('\n1. ÜÇGENLER NEREDE');
{
  const n = PACKS.flatMap((p) => p.lod.map((l, i) => `${p.tag} ${i}: ${l.all} (baş ${l.skin.length})`)); check('oyuncular eskisinden ağır değil', PACKS.every((p) => p.lod[0].all <= 21600 && p.lod[1].all <= 8200), n.join(', '));
  const hair = await loadPack('hair'), size = HAIRS.map((k) => [0, 1].map((l) => packGeometry(hair, k + l).index!.count / 3)); check('saçlar da', size.every(([a, b]) => a <= 6400 && b <= 1500), size.map(([a, b], i) => `${HAIRS[i]} ${a}/${b}`).join(', '));
  // half of what it was: the head before this one had 19 to 24 mm on average and 25 to 40 for the long ones, from afar 38 to 56 and 41 to 85 (its jaw alone was fine enough on average, its long edges gave it away). What a facet does to the outline is measured in the next check
  for (const [l, most, long] of [[0, 10, 15], [1, 16, 27]] as const) { const m = PACKS.flatMap((p) => Object.entries(PATCH).map(([k, f]) => ({ k: `${p.tag} ${k}`, e: facets(p.lod[l].skin, f).len }))); check(`elmacık, çene ve şakak ${l ? 'uzakta' : 'yakın planda'} birkaç düz yüzeyden ibaret değil`, m.every((x) => x.e.length > 20 && mean(x.e) < most && at(x.e, 0.95) < long), `kenarlar ortalama, uzunları: ${m.map((x) => `${x.k} ${f1(mean(x.e))}, ${f1(at(x.e, 0.95))}`).join('; ')}`); }
  const off = PACKS.flatMap((p) => Object.entries(PATCH).map(([k, f]) => ({ k: `${p.tag} ${k}`, v: at(facets(p.lod[0].skin, f).off, 0.95) }))); check('yakın planda yüzün dış çizgisi köşesizdir', off.every((x) => x.v < 0.4), `düz yüzeyler yuvarlaktan en çok ${off.map((x) => `${x.k} ${f2(x.v)}`).join(', ')} ayrılır`);
  const lost = PACKS.map((p) => p.lod[0].skin.filter(hidden).length / p.lod[0].skin.length); check('ağzın içi ve göz yuvası üçgen yemez', lost.every((v) => v < 0.15), lost.map((v, i) => `${PACKS[i].tag} yüzde ${f1(100 * v)}`).join(', '));
  const lids = ({ x, y, z }: P3) => { const r = Math.hypot(Math.abs(x) - EYE[0], y, z - EYE[2]); return r > EYE_R && r < 0.015 && z > 0.0712 && Math.abs(y) < 0.007; }, lips = ({ x, y, z }: P3) => Math.abs(x) < 0.024 && Math.abs(y + 0.0715) < 0.010 && z > 0.076, fine = PACKS.flatMap((p) => [lids, lips].map((f) => mean(facets(p.lod[0].skin.filter((t) => !hidden(t)), f).len)));
  check('kapaklar ve dudaklar ince kalır', fine.every((v, i) => v < (i % 2 ? 3.8 : 3.0)), `kapak ${f1(fine[0])} ve ${f1(fine[2])}, dudak ${f1(fine[1])} ve ${f1(fine[3])}`);
}

// ---- the program that paints the skin
const NUMS: Record<string, number> = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }; for (const k of 'NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ')) NUMS[k] = 0;
const own = (i: number, n: number) => { const x = Math.sin(i * 12.9898 + n * 78.233 + 4.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; }, MEN = Array.from({ length: 10 }, (_, i) => new PlayerView(TEAMS[0].kit, { face: [own(i, 1), own(i, 2), own(i, 3), own(i, 4)], skin: 1, hair: 'crop', hairColor: '#15100c', beard: 0, fade: 0.9, boots: '#222222', height: 1, bulk: 1, num: 9, name: '' }));
const src: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; MEN[0].mat.onBeforeCompile(src, null as any);
const skin = compile(assemble('uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; vec4 linearToOutputTexel(vec4 v){ return v; }\n' + src.fragmentShader, THREE.ShaderChunk as any, NUMS), { USE_NORMALMAP: '', USE_NORMALMAP_TANGENTSPACE: '', NORMALMAP_UV: 'uv', USE_TANGENT: '', USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '', OPAQUE: '', ...MEN[0].mat.defines }); try { skin.run(); } catch { /* only its constants are needed */ }
const plain = (v: any): any => (Array.isArray(v) ? v.map(plain) : v?.toArray ? v.toArray() : v), dress = (m: (typeof MEN)[number]) => { for (const [k, u] of Object.entries(m.u)) if (!(u.value as any)?.isTexture) skin.set(k, plain(u.value)); };
/** brightness of the skin at a point of the resting head, half a millimetre a pixel */
const paint = skin.fn('headSkin'), dot = (x: number, y: number, z: number, beard: number, mask: number) => lum(paint([x, y + 1.705, z + 0.004], [x, y, z], 0.0005, [1, 0, 0, 1], [mask, 0], [0.01, 0.007, 0.005], beard, 0.9, 0.3, [0.6, 0.35, 0.24])[1]);

console.log('\n2. GÖZ VE KULAK');
{
  /** a straight look at an eye along one upright line, x outwards from its middle: the first skin in front of the ball above `mid` and below it. Read where the triangles are cut and not at their corners: a long edge across the opening has none there */
  const slit = (l: Tri[], s: number, x: number, mid: number) => {
    let hi = 9, lo = -9; for (const t of l) {
      const cut: P3[] = []; for (let j = 0; j < 3; j++) { const a = t.at[j], b = t.at[(j + 1) % 3], k = (x - (a.x * s - EYE[0])) / ((b.x - a.x) * s); if (k >= 0 && k <= 1) cut.push(a.clone().lerp(b, k)); } if (cut.length < 2) continue;
      for (let k = 0; k <= 8; k++) { const { y, z } = cut[0].clone().lerp(cut[1], k / 8); if (z - EYE[2] < 0.003 || Math.hypot(x, y, z - EYE[2]) < EYE_R) continue; if (y > mid) hi = Math.min(hi, y); else lo = Math.max(lo, y); }
    } return { hi, lo };
  };
  const opening = skin.fn('opening') as (u: number) => [number, number], shape: string[] = [], seam: string[] = []; let almond = true, curved = true, worst = 0, where = '', wide = 0, tight = 0;
  for (const p of PACKS) for (const s of [1, -1]) {
    const near = p.lod[0].skin.filter((t) => Math.hypot(t.mid.x * s - EYE[0], t.mid.y, t.mid.z - EYE[2]) < 0.024), rim = Array.from({ length: 47 }, (_, i) => { const x = (i - 23) * 0.0005, edge = opening(x / 0.0146); return { x, edge, ...slit(near, s, x, (edge[0] + edge[1]) / 2) }; });
    const gap = (a: number, b: number) => { const l = rim.filter((q) => q.x > a && q.x < b), lo = Math.max(...l.map((q) => q.lo)); return { lo: lo * 1000, tall: (Math.min(...l.map((q) => q.hi)) - lo) * 1000 }; }, nose = gap(-0.0112, -0.0078), mid = gap(-0.0022, 0.0022), out = gap(0.0078, 0.0112);
    almond &&= mid.tall > 7 && mid.tall < 10.5 && [nose, out].every((q) => q.tall > 1.5 && q.tall < 0.7 * mid.tall); curved &&= nose.lo - mid.lo > 0.65 && out.lo - mid.lo > 1.6; shape.push(`${f1(nose.tall)}/${f1(mid.tall)}/${f1(out.tall)}, alt kapak +${f1(nose.lo - mid.lo)}/+${f1(out.lo - mid.lo)}`);
    // above 0 the model is open wider than the paint, below 0 it is not open as far. One curve paints both eyes: what helps the wide one costs the tight one
    for (const [k, off] of [['üst', rim.map((q) => (q.hi - q.edge[0]) * 1000)], ['alt', rim.map((q) => (q.edge[1] - q.lo) * 1000)]] as const) {
      const lid = `${p.tag}, ${s > 0 ? 'sol' : 'sağ'} göz, ${k} kapak`; seam.push(`${lid}: ${off.filter((_, i) => i % 2).map((d) => f2(d)).join(' ')}`); wide = Math.max(wide, ...off); tight = Math.max(tight, ...off.map((d) => -d));
      off.forEach((d, i) => { if (Math.abs(d) > worst) { worst = Math.abs(d); where = `${lid}, ortadan ${f1(rim[i].x * 1000)} mm dışarıda, açıklık ${d < 0 ? 'dar' : 'geniş'}`; } });
    }
  }
  check('göz badem biçimlidir: köşelere doğru daralır', almond, shape.join('; ')); check('alt kapak düz bir çizgi değildir', curved); check('gölgelendirici kapağı modelin olduğu yerde boyar', worst < 0.9, `en çok ${f2(worst)} mm ayrı: ${where}; boyadan en çok ${f2(wide)} geniş, ${f2(tight)} dar (art/body.py ve visage.ts: opening)`);
  if (worst >= 0.9) console.log(`    model eksi boya, burundan (-11 mm) şakağa (+11 mm) her milimetrede, artı: açıklık boyadan geniş\n${seam.map((l) => `    ${l}`).join('\n')}`);
  /** how far the head reaches to one side at this height and depth */
  const side = (l: Tri[], s: number, y: number, z: number) => { let x = -9; for (const t of l) { const [a, b, c] = t.at, A = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y); if (Math.abs(A) < 1e-12) continue; const v = ((y - a.y) * (c.z - a.z) - (z - a.z) * (c.y - a.y)) / A, w = ((b.y - a.y) * (z - a.z) - (b.z - a.z) * (y - a.y)) / A; if (v >= 0 && w >= 0 && v + w <= 1) x = Math.max(x, s * (a.x + (b.x - a.x) * v + (c.x - a.x) * w)); } return x * 1000; };
  const ditch: number[] = [], twist: number[] = []; for (const p of PACKS) { const l = p.lod[0].skin; for (const y of [-0.050, -0.058]) { const [front, deep, back] = [0.004, -0.012, -0.028].map((z) => (side(l, 1, y, z) + side(l, -1, y, z)) / 2); ditch.push(Math.min(front, back) - deep); } for (const [y, z] of [[-0.03, 0.05], [-0.06, 0.03], [-0.08, 0.02], [0.03, 0.03], [-0.05, 0]]) twist.push(Math.abs(side(l, 1, y, z) - side(l, -1, y, z))); }
  check('çene, kulak memesi ve boyun birbirine geçer, arada çukur yok', ditch.every((v) => v < 4), `en çok ${f1(Math.max(...ditch))}`); check('iki yarı aynı adamındır', twist.every((v) => v < 1.8), `en çok ${f1(Math.max(...twist))} fark`);
}

console.log('\n3. SAKAL VE SAÇ ÇİZGİSİ');
{
  const grid = (m: (typeof MEN)[number], mask: number, beard = 0.9) => { dress(m); return Array.from({ length: 900 }, (_, i) => dot(0.054 + ((i % 30) - 15) * 0.0005, -0.070 + (Math.floor(i / 30) - 15) * 0.0005, 0.045, beard, mask)); }, S = MEN.slice(0, 5).map((m) => [0, 0.25, 0.5, 1].map((k) => grid(m, k))), rel = (k: number, q: number) => S.map((s) => at(s[k], q) / at(s[0], 0.5));
  const thick = S.map((s) => at(s[3], 0.9) / at(s[3], 0.1)); check('en gür sakal bile tek renk bir plaka değildir', thick.every((v) => v > 1.5) && rel(3, 0.9).every((v) => v < 0.55), `açık tutamlar koyuların ${f1(Math.min(...thick))}–${f1(Math.max(...thick))} katı, tenin en çok yüzde ${(100 * Math.max(...rel(3, 0.9))).toFixed(0)}'i kadar açık`);
  check('seyrek yerde kılların arasından ten görünür', rel(2, 0.9).every((v) => v > 0.62) && rel(2, 0.1).every((v) => v < 0.65), `kıl araları tenin yüzde ${(100 * Math.min(...rel(2, 0.9))).toFixed(0)}'i, kıllar ${(100 * Math.max(...rel(2, 0.1))).toFixed(0)}'i`);
  const steps = [0, 1, 2, 3].map((k) => mean(rel(k, 0.5))); check('sıklaştıkça koyulaşır', steps.every((v, i) => !i || v < steps[i - 1] - 0.08), steps.map(f2).join(' > '));
  /** where the painted roots begin on the forehead, along 84 mm, smoothed over 6.5 */
  const line = (m: (typeof MEN)[number]) => { dress(m); const raw = Array.from({ length: 169 }, (_, i) => { const x = (i - 84) * 0.0005, bare = dot(x, 0.045, 0.085, 0, 0); let y = 0.05; while (y < 0.09 && dot(x, y, 0.085, 0, 0) > 0.5 * bare) y += 0.0005; return y * 1000; }); return raw.map((_, i) => mean(raw.slice(Math.max(0, i - 6), i + 7))); }, L = MEN.map(line);
  const uneven = mean(L.map((l) => mean(l.slice(0, 84).map((v, i) => Math.abs(v - l[168 - i]))))), pairs = mean(L.slice(1).map((l, i) => mean(l.map((v, k) => Math.abs(v - L[i][k]))))); check('saç çizgisi pergelle çizilmiş gibi değil', uneven > 0.42 && uneven < 4, `sağı ile solu arasında ortalama ${f2(uneven)}`); check('ve her oyuncuda başka', pairs > 0.35, `iki oyuncu arasında ortalama ${f2(pairs)}`);
}

console.log('\n4. BOYUN');
{
  // The vertex shader moves nothing below 1.53, and it finds the turned normals by differences over 0.9 mm. When the pull began there with a step, a normal just above it was thrown over: a bright diamond on the throat.
  // So here the neck is cut a little above that line, where those differences reach across it, and on up to the chin, on the longest and the shortest face there is (persona: -1.4..1.4)
  const sh = compile(`${HEAD.VERT}\nvoid main() { gl_Position = vec4(headWarp(vec3(0.), 0.), 1.); }`, {}, 'vertex'), warp = sh.fn('headWarp'), frame = sh.fn('headFrame'), stretch = sh.fn('stretch'); sh.run();
  const LOW = 1.5304, step: number[] = [], turn: number[] = [], chin: number[][] = [], tris = PACKS.flatMap((p) => p.lod.flatMap((l) => l.skin)), tips = tris.filter((t) => PATCH['çene'](t.mid) || PATCH['çene ucu'](t.mid)).map((t) => t.mid);
  for (const long of [1.4, -1.4]) {
    sh.set('uBuild', [0, long, 0, 0, 0].map((w) => [0, 0, 0, w])); chin.push(tips.map(({ x, y, z }) => warp([x, y + 1.705, z + 0.004], 0)[1] - stretch([x, y, z])));
    for (const y of [LOW, 1.538, 1.545, 1.552, 1.5604]) for (const t of tris) for (let j = 0; j < 3; j++) {
      const a = t.at[j], b = t.at[(j + 1) % 3], k = (y - 1.705 - a.y) / (b.y - a.y); if (!(k >= 0 && k <= 1)) continue; const q = a.clone().lerp(b, k), p = [q.x, y, q.z + 0.004];
      if (y === LOW) step.push(Math.hypot(...(warp(p, 0) as number[])) * 1000); turn.push(new THREE.Vector3(...(frame(p, 0, t.n.toArray(), [0, 0, 0])[1] as [number, number, number])).angleTo(t.n) * 180 / Math.PI);
    }
  }
  const most = (a: number[]) => a.reduce((m, v) => (v <= m ? m : v), 0), off = most(tips.map((_, i) => Math.abs(chin[0][i] - chin[1][i]) * 1000));
  check('yüzün çekişi boyunda basamakla başlamaz', step.length > 20 && most(step) < 0.1, `sınırın 0.4 mm üstünde en çok ${f2(most(step))} (${step.length} nokta)`);
  check('boyunda hiçbir normal ters dönmez', turn.length > 100 && turn.every((v) => v < 45), `en çok ${f1(most(turn))}° döner (${turn.length} nokta)`);
  check('çene bütün boyuyla uzar ve kısalır', tips.length > 100 && off < 0.001, `eksik kalan en çok ${f2(off)}`);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi doğru'); if (bad) process.exitCode = 1;
