// node --experimental-transform-types tools/kitform.ts - hands, gloves, boots and the edges of the clothes, measured on the exported models: are there four fingers and no mitten, does the wrist get narrower, do studs stand on the
// ground, do sleeve, hem and shorts lie close without a bell or a slit, do triangles and texels go where one looks; and does the shader paint laces, strap and palm where they are sculpted. Needs a fresh `art/build_player.sh export keeper`
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assemble, compile } from './glsl.ts';

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, mm = (x: number) => (x * 1000).toFixed(1), ROOT = fileURLToPath(new URL('..', import.meta.url)), H = Math.SQRT1_2;
type P3 = [number, number, number]; const range = (a: number[]) => [a.reduce((m, x) => Math.min(m, x), 9), a.reduce((m, x) => Math.max(m, x), -9)], median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? NaN;

/** one model. Regions: 0 skin, 1 shirt, 2 shorts, 3 socks, 4 boots, 6 the arm of a keeper with his glove */
function model(tag: string, lod: string) {
  const M = JSON.parse(readFileSync(`${ROOT}public/assets/${tag}.json`, 'utf8')), B = readFileSync(`${ROOT}public/assets/${tag}.bin`), buf = B.buffer.slice(B.byteOffset, B.byteOffset + B.length) as ArrayBuffer, of = (n: string, T: any) => { const m = M[`${lod}.${n}`]; return new T(buf, m.o, m.n * m.c); };
  const P = of('position', Float32Array) as Float32Array, N = of('normal', Int16Array) as Int16Array, UV = of('uv', Uint16Array) as Uint16Array, R = of('region', Uint8Array) as Uint8Array, ix = of('index', Uint32Array) as Uint32Array, count = P.length / 3;
  const at = (i: number): P3 => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], reg = (i: number) => R[i * 4];
  /** seen from the left or right arm: along it from the shoulder (the wrist is at .54), out of the back of the hand, towards the thumb */
  const arm = (i: number): P3 => { const [x, y, z] = at(i), a = Math.abs(x) - 0.187, b = y - 1.438; return [(a - b) * H, (a + b) * H, z + 0.015]; };
  const tris = Array.from({ length: ix.length / 3 }, (_, t) => [ix[t * 3], ix[t * 3 + 1], ix[t * 3 + 2]]), limb = (i: number) => (reg(i) === 0 || reg(i) === 6) && Math.abs(P[i * 3]) > 0.2 && P[i * 3 + 1] > 0.8;
  const size = (t: number[], uv = false) => { if (uv) { const [a, b, c] = t.map((i) => [UV[i * 2] / 65535, UV[i * 2 + 1] / 65535]); return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; } const [a, b, c] = t.map((i) => new THREE.Vector3(...at(i))); return b.sub(a).cross(c.sub(a)).length() / 2; };
  return { name: `${tag} ${lod}`, tag, lod, count, P, N, at, reg, arm, tris, limb, size, all: Array.from({ length: count }, (_, i) => i) };
}
const MEN = ['player', 'keeper'].flatMap((t) => ['lod0', 'lod1'].map((l) => model(t, l))), NEAR = MEN.filter((m) => m.lod === 'lod0'); type Man = (typeof MEN)[number];
const each = (men: Man[], f: (m: Man) => [boolean, string]): [boolean, string] => { const r = men.map(f); return [r.every((x) => x[0]), r.map((x, i) => `${men[i].name}: ${x[1]}`).join('; ')]; };

console.log('\n1. ELLER VE ELDİVEN');
/** the hand cut straight through, `a` m from the wrist, and seen from its back: from where to where each finger goes, from the little one to the first. That is a finger's real width. The little one is curled the most and lies
 * 5 mm deeper than the others there: a straight line through all four meets it off its middle and finds it 2 mm too thin. Air is only what no finger covers at any height */
const fingers = (m: Man, side: number, a: number) => {
  const bits: number[][] = []; for (const t of m.tris) {
    if (!t.every((i) => m.limb(i) && Math.sign(m.P[i * 3]) === side)) continue; const q = t.map(m.arm).map(([u, , w]) => [u - 0.54 - a, w]), cut: number[] = [];
    q.forEach(([u, w], i) => { const [v, x] = q[(i + 1) % 3]; if ((u < 0) !== (v < 0)) cut.push(w + ((x - w) * u) / (u - v)); }); if (cut.length) bits.push(range(cut));
  }
  const all: number[][] = []; for (const [from, to] of bits.sort((x, y) => x[0] - y[0])) { const last = all[all.length - 1]; if (last && from < last[1] + 1e-5) last[1] = Math.max(last[1], to); else all.push([from, to]); } return all;
};
{
  check('dört ayrı parmak, aralarında hava, hiçbiri ince değil', ...each(NEAR, (m) => {
    const S = [1, -1].map((s) => fingers(m, s, 0.112)), air = Math.min(...S.flatMap((q) => q.slice(1).map((x, i) => x[0] - q[i][1]))), wide = S.map((q) => q.map(([a, b]) => b - a)), [thin, thick] = range(wide.flat());
    return [S.every((q) => q.length === 4) && air > 0.0025 && thin > 0.013 && thick < 0.024, `${S.map((q) => q.length).join(' ve ')} parmak, en dar aralık ${mm(air)} mm, en incesi ${mm(thin)}, en kalını ${mm(thick)} mm (küçük parmaktan işarete ${wide.map((q) => q.map(mm).join(' ')).join(' / ')})`];
  }));
  const hand = (m: Man, a: number, b: number, f = (_: P3) => true) => m.all.filter((i) => m.limb(i)).map(m.arm).map(([u, h, w]) => [u - 0.54, h, w] as P3).filter((q) => q[0] >= a && q[0] <= b && f(q));
  check('el eskisi kadar uzun ve kalın: tutuşlar, yumruk ve kutlamalar ona göre', ...each(MEN, (m) => { const q = hand(m, 0, 1), [, long] = range(q.map((x) => x[0])), [lo, hi] = range(q.map((x) => x[2])), flat = hand(m, 0.03, 0.08, (x) => x[2] < 0.03), [palm, back] = range(flat.map((x) => x[1])), g = m.tag === 'keeper'; return [long > 0.155 && long < 0.174 && lo > -0.048 && hi < 0.077 && palm > (g ? -0.030 : -0.026) && palm < (g ? -0.018 : -0.013) && back < (g ? 0.028 : 0.021), `boy ${mm(long)}, en ${mm(lo)}..${mm(hi)}, avuç ${mm(palm)}, sırt ${mm(back)} mm`]; }));
  check('bilek elden dar', ...each(NEAR, (m) => { const w = (a: number, b: number) => { const [lo, hi] = range(hand(m, a, b, (x) => x[2] < 0.047).map((x) => x[2])); return hi - lo; }, wrist = w(-0.004, 0.010), palm = w(0.060, 0.090); return [wrist < palm * 0.93, `${mm(wrist)} ve ${mm(palm)} mm`]; }));
}

console.log('\n2. KRAMPON');
{
  const boot = (m: Man, s = 0) => m.all.filter((i) => m.reg(i) === 4 && (!s || Math.sign(m.P[i * 3]) === s)).map(m.at);
  check('taban yerde, boyu değişmedi', ...each(MEN, (m) => { const q = boot(m), [low, top] = range(q.map((p) => p[1])), [heel, toe] = range(q.map((p) => p[2])); return [Math.abs(low) < 0.0015 && top < 0.122 && heel > -0.098 && heel < -0.086 && toe > 0.180 && toe < 0.192, `en alçak ${mm(low)}, topuk ${mm(heel)}, burun ${mm(toe)} mm`]; }));
  check('on bir çivinin hepsi ayrı durur', ...each(NEAR, (m) => { const n = [1, -1].map((s) => { const tips: P3[] = []; for (const p of boot(m, s)) if (p[1] < 0.003 && !tips.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 0.014)) tips.push(p); return tips.length; }); return [n.every((x) => x === 11), n.join(' ve ')]; }));
}

console.log('\n3. FORMA VE ŞORT');
check('kol ağzı kola yakın, çan gibi açılmaz', ...each(MEN, (m) => { const r = m.all.filter((i) => m.reg(i) === 1 && Math.abs(m.P[i * 3]) > 0.24).map(m.arm).filter((q) => q[0] > 0.190), far = range(r.map((q) => Math.hypot(q[1], q[2])))[1], [, end] = range(r.map((q) => q[0])); return [far > 0.052 && far < 0.067 && end > 0.190 && end < 0.202, `yarıçap ${mm(far)}, ucu ${mm(end)} mm`]; }));
check('etek şorta yakın iner, yanlarda biraz yükselir', ...each(MEN, (m) => { const q = m.all.filter((i) => m.reg(i) === 1 && m.P[i * 3 + 1] < 0.905 && m.P[i * 3 + 1] > 0.8).map(m.at), wide = range(q.map((p) => Math.abs(p[0])))[1], deep = range(q.map((p) => Math.abs(p[2])))[1], low = range(q.map((p) => p[1]))[0], side = range(q.filter((p) => Math.abs(p[0]) > 0.175).map((p) => p[1]))[0]; return [wide > 0.185 && wide < 0.213 && deep < 0.165 && low > 0.862 && low < 0.880 && side > low + 0.002, `yarı en ${mm(wide)}, yarı derinlik ${mm(deep)}, alt ${mm(low)}, yanda ${mm(side)} mm`]; }));
check('etek şortun dışında kalır', ...each(NEAR, (m) => { const at = (r: number) => range(m.all.filter((i) => m.reg(i) === r && Math.abs(m.P[i * 3 + 1] - 0.885) < 0.025).map((i) => Math.abs(m.P[i * 3])))[1], air = at(1) - at(2); return [air > 0.006, `yanda ${mm(air)} mm`]; }));
check('şort paçası dar, ağı kara bir yarık değil', ...each(MEN, (m) => { const q = m.all.filter((i) => m.reg(i) === 2 && m.P[i * 3 + 1] < 0.660).map(m.at), [low] = range(q.map((p) => p[1])), end = q.filter((p) => p[1] < 0.63), [apart, wide] = range(end.map((p) => Math.abs(p[0]))); return [low > 0.600 && low < 0.624 && wide < 0.226 && apart > 0.015, `alt ${mm(low)}, dış ${mm(wide)}, iki bacağın arası ${mm(apart * 2)} mm`]; }));

console.log('\n4. BÜTÇE');
{
  check('üçgen sayısı aynı sınırda, yüzünkilere dokunulmadı', ...each(MEN, (m) => { const head = m.tris.filter((t) => t.every((i) => m.reg(i) === 0 && m.P[i * 3 + 1] > 1.4 && Math.abs(m.P[i * 3]) < 0.2)).length, near = m.lod === 'lod0'; return [m.tris.length <= (near ? 21600 : 8200) && head > (near ? 6700 : 2150), `${m.tris.length}, baş ${head}`]; }));
  // What nobody ever sees of an arm. A player's sleeve is hollow from its end up to HOLLOW, build_shirt() in art/body.py says where: one looks into it from below, so skin beyond that is seen and is no waste. Only triangles that lie
  // in the solid part with all three corners are hidden. A keeper's sleeve is solid down to its end at .198, but it sways: his arm counts as hidden up to .170, which is as far as it did before
  const HOLLOW = Number(/([\d.]+) - down\(x, y\)/.exec(readFileSync(ROOT + 'art/body.py', 'utf8'))![1]);
  const parts = (m: Man) => {
    const u = (t: number[]) => median(t.map((i) => m.arm(i)[0])), arms = m.tris.filter((t) => t.every(m.limb)), solid = m.tag === 'keeper' ? 0.170 : HOLLOW, area = (T: number[][]) => T.reduce((s, t) => s + m.size(t), 0), dense = (T: number[][]) => Math.sqrt(T.reduce((s, t) => s + m.size(t, true), 0) / area(T));
    return { hands: arms.filter((t) => u(t) > 0.54), sleeve: arms.filter((t) => u(t) < 0.17), hidden: arms.filter((t) => t.every((i) => m.arm(i)[0] < solid)), shirt: m.tris.filter((t) => m.reg(t[0]) === 1), dense, /** triangles per cm² */ many: (T: number[][]) => T.length / (area(T) * 1e4) };
  };
  check('üçgenler elde, kolun gizli yerinde değil', ...each(NEAR, (m) => { const { hands, hidden } = parts(m); return [hands.length > 2200 && hidden.length < 400, `iki elde ${hands.length}, hiç görünmeyen yerde ${hidden.length}`]; }));
  // the rest of the sleeve is not free either: one only catches a glimpse of a smooth arm in the shade of the cloth. Its edges have to be at least 1.4 times as long as those of a hand, that is half as many triangles on the same area
  check('forma kolunun içi, görünen yeriyle birlikte, elden seyrek', ...each(NEAR, (m) => { const { hands, sleeve, many } = parts(m), [h, s] = [many(hands), many(sleeve)]; return [s < h / 2, `cm² başına elde ${h.toFixed(2)}, kolun içinde ${s.toFixed(2)} üçgen (${sleeve.length})`]; }));
  // the numbers of ARM_FROM in art/body.py: a player's sleeve is hollow up to .105 and the shader pulls his hidden skin .027 further in, a keeper's sleeve is solid and sways a little
  check('kolun omuz ucu formanın dolu yerinde kalır, daha yukarısı yok', ...each(MEN, (m) => { const g = m.tag === 'keeper', [from] = range(m.all.filter(m.limb).map((i) => m.arm(i)[0])); return [from > 0.055 && from + (g ? 0 : 0.027) < (g ? 0.150 : 0.100), `omuzdan ${mm(from)} mm`]; }));
  check('resim de öyle: el formadan sık, gizli kol seyrek', ...each(NEAR, (m) => { const { hands, sleeve, shirt, dense } = parts(m), s = dense(shirt); return [dense(hands) > s * 1.6 && dense(sleeve) < s * 0.8, `formanın ${(dense(hands) / s).toFixed(2)} ve ${(dense(sleeve) / s).toFixed(2)} katı, elde texel başına ${(1000 / (dense(hands) * 2048)).toFixed(2)} mm`]; }));
  check('normaller birim, üçgenler ve resimdeki yerleri boş değil', ...each(MEN, (m) => { let off = 0, thin = 0, blank = 0, n = 0; for (let i = 0; i < m.count; i++) off = Math.max(off, Math.abs(Math.hypot(m.N[i * 4], m.N[i * 4 + 1], m.N[i * 4 + 2]) / 32767 - 1)); for (const t of m.tris) { if (![0, 1, 2, 3, 4, 6].includes(m.reg(t[2]))) continue; n++; if (m.size(t) < 1e-9) thin++; if (m.size(t, true) < 1e-10) blank++; } return [off < 0.01 && thin < n * 0.004 && blank < n * 0.02, `sapma ${off.toFixed(4)}, ince ${thin}, resimsiz ${blank} / ${n}`]; }));
}

console.log('\n5. GÖLGELENDİRİCİ, yontulan yerde mi boyar');
const G = globalThis as any; registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx);
  return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 1 }) : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
G.document = { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) }; THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
G.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
{
  const { loadPlayers, PlayerView } = await import('../src/player/view.ts'), { TEAMS } = await import('../src/player/kit.ts'); await loadPlayers();
  const mat = new PlayerView(TEAMS[0].gk, { skin: 2, hair: null, hairColor: '#2a1a10', beard: 0.3, fade: 0.9, boots: '#f0e22c', height: 1, bulk: 1, num: 1, name: '', keeper: true }).mat, src: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; mat.onBeforeCompile(src, null as any);
  const nums = Object.fromEntries('NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ').map((k) => [k, 0])), DEFS = { USE_NORMALMAP: '', USE_NORMALMAP_TANGENTSPACE: '', NORMALMAP_UV: 'uv', USE_TANGENT: '', USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '', OPAQUE: '' };
  const HEAD = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; vec4 linearToOutputTexel(vec4 v){ return v; }\n', DOOR = '\nvec4 gloveAt(vec3 p, vec3 n, float u, float px) { vRestN = n; gPx = px; return glove(p, u); }\nvec4 lacesAt(vec3 p, float px) { gPx = px; return laces(p); }\nvoid main() {';      // two doors into the shader, for this file only
  const F = compile(assemble(HEAD + src.fragmentShader.replace(/void main\(\) \{/, DOOR).replaceAll(/varying vec3 vRestN;/g, 'vec3 vRestN;'), THREE.ShaderChunk as any, { ...nums, NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }), DEFS);
  /** a point of a glove: along the arm, towards the thumb, and how far it faces out of the back of the hand; m = 1 left, -1 right */
  const glove = (u: number, w: number, o: number, m = 1): number[] => { const n: P3 = [o * H * m, o * H, Math.sqrt(1 - o * o)], h = o * 0.02; return F.fn('gloveAt')([m * (0.187 + (u + h) * H), 1.438 - (u - h) * H, w - 0.015], n, u, 0.0005) as number[]; };
  const both = (f: (m: number) => boolean) => f(1) && f(-1), on = (x: number) => x > 0.95, no = (x: number) => x < 0.05;
  check('bilek bandı çepeçevre, ucu elin sırtında', both((m) => on(glove(0.522, 0.004, 1, m)[0]) && on(glove(0.522, 0, -1, m)[0]) && no(glove(0.545, 0, 1, m)[0]) && on(glove(0.522, 0.004, 1, m)[1]) && no(glove(0.522, 0.004, -1, m)[1]) && no(glove(0.522, 0.030, 0.8, m)[1])));
  check('avuç başka, sırt başka, aralarında esnek kumaş', both((m) => [0.57, 0.60].every((u) => no(glove(u, 0, -1, m)[2]) && on(glove(u, 0, 1, m)[2]) && no(glove(u, 0, 1, m)[3]) && no(glove(u, 0, -1, m)[3]) && on(glove(u, 0.03, 0.1, m)[3]))));
  // the lacing: metres from its middle and along it, like lace_line() in art/body.py
  const py = readFileSync(ROOT + 'art/body.py', 'utf8'), [row, out] = /LACE_ROW, LACE_OUT = ([\d.]+), ([\d.]+)/.exec(py)!.slice(1).map(Number), lace = (m: number, s: number, side = 1, px = 0.0003): number[] => F.fn('lacesAt')([side * (0.1155 + m), 0.1045 - s * 0.493, 0.024 + s * 0.87], px) as number[];
  const cells = [0, 1, 2, 3, 4], way = (t: number) => (1 - 2 * t) * out, both2 = (f: (side: number) => boolean) => f(1) && f(-1);
  check('bağlar halkadan halkaya çapraz gider', both2((d) => cells.every((c) => [0.2, 0.35, 0.65, 0.8].every((t) => on(lace(way(t), (c + t) * row, d)[0]) && on(lace(-way(t), (c + t) * row, d)[0])) && no(lace(0, (c + 0.02) * row, d)[0]) && no(lace(out * 0.93, (c + 0.5) * row, d)[0]))), `aralık ${mm(row)}, yarı en ${mm(out)} mm, art/body.py ile aynı`);
  const under = (c: number, sign: number) => lace(sign * way(0.36), (c + 0.36) * row)[1]; check('her çaprazda biri üstte, sırayla', cells.every((c) => { const a = under(c, 1), b = under(c, -1), top = c % 2 ? a : b, low = c % 2 ? b : a; return top > 0.99 && low < 0.92; }));
  check('altı çift halka', both2((d) => [0, 1, 2, 3, 4, 5].every((k) => [1, -1].every((m) => on(lace(m * 0.0172, k * row, d)[2]))) && no(lace(0.0172, 2.5 * row, d)[2])));
  check('uzakta titremez: bağ yumuşar', [0.2, 0.35, 0.65].every((t) => lace(way(t), (2 + t) * row, 1, 0.012)[0] < 0.95));
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi doğru'); if (bad) process.exitCode = 1;
