// node --experimental-transform-types tools/textile.ts - the clothes without a browser: the shader compiles and stays within what a GPU can bind, every material is one of its own, nothing finer than a pixel flickers, colours and numbers stay what they are
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assemble, compile, preprocess } from './glsl.ts';

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, pct = (x: number) => `yüzde ${(x * 100).toFixed(1)}`;
const ROOT = fileURLToPath(new URL('..', import.meta.url)), G = globalThis as any;
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx);
  return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 1 }) : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
G.document = { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) }; THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
G.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { loadPlayers, PlayerView } = await import('../src/player/view.ts'), { TEAMS } = await import('../src/player/kit.ts'), { locomotion } = await import('../src/player/clips.ts'), { clothUniforms } = await import('../src/player/cloth.ts'); await loadPlayers();
const man = (keeper = false, team = 0) => new PlayerView(keeper ? TEAMS[team].gk : TEAMS[team].kit, { skin: 2, hair: null, hairColor: '#2a1a10', beard: 0.3, fade: 0.9, boots: '#f0e22c', height: 1, bulk: 1, num: 7, name: '', keeper });

console.log('\n1. KUMAŞ RESİMLERİ');
const t0 = performance.now(), { uKnit, uFold } = clothUniforms(), took = performance.now() - t0, pics = [uKnit.value, uFold.value];
type Mip = { n: number; a: Float32Array };
/** all sizes of a picture, as the GPU makes them */
const mips = (t: THREE.DataTexture): Mip[] => {
  let n = t.image.width, a = Float32Array.from(t.image.data as Uint8Array, (x) => x / 255); const out = [{ n, a }];
  while (n > 1) { const m = n / 2, b = new Float32Array(m * m * 4); for (let i = 0; i < b.length; i++) { const c = i & 3, x = (i >> 2) % m, y = Math.floor((i >> 2) / m), o = (2 * y * n + 2 * x) * 4 + c; b[i] = (a[o] + a[o + 4] + a[o + n * 4] + a[o + n * 4 + 4]) / 4; } n = m; a = b; out.push({ n, a }); }
  return out;
};
/** reads it like textureLod: between texels and between sizes */
const sampler = (t: THREE.DataTexture) => {
  const all = mips(t), at = ({ n, a }: Mip, u: number, v: number) => { const x = u * n - 0.5, y = v * n - 0.5, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, w = (k: number) => ((k % n) + n) % n, p = (r: number, s: number, c: number) => a[(w(s) * n + w(r)) * 4 + c]; return [0, 1, 2, 3].map((c) => (p(i, j, c) * (1 - f) + p(i + 1, j, c) * f) * (1 - g) + (p(i, j + 1, c) * (1 - f) + p(i + 1, j + 1, c) * f) * g); };
  return (uv: number[], lod: number) => { const l = Math.min(all.length - 1, Math.max(0, lod)), k = Math.floor(l), a = at(all[k], uv[0], uv[1]); return k === l ? a : a.map((x, c) => x + (at(all[k + 1], uv[0], uv[1])[c] - x) * (l - k)); };
};
check('iki küçük resim bir kez ve çabuk üretilir', took < 400 && clothUniforms().uKnit === uKnit && man().u.uKnit === man(true, 1).u.uKnit, `${took.toFixed(0)} ms, ${pics.map((t) => t.image.width).join(' ve ')} piksel`);
check('kenarları birleşir', pics.every((t) => { const n = t.image.width, d = t.image.data as Uint8Array, gap = (i: number, j: number) => Math.abs(d[i * 4 + 2] - d[j * 4 + 2]); let seam = 0, inner = 0; for (let y = 0; y < n; y++) { seam = Math.max(seam, gap(y * n, y * n + n - 1), gap(y, (n - 1) * n + y)); for (let x = 1; x < n; x++) inner = Math.max(inner, gap(y * n + x, y * n + x - 1), gap(x * n + y, (x - 1) * n + y)); } return seam <= inner; }));
check('uzakta düz ve ortalama bir yüzeye dönüşür', pics.every((t) => mips(t).at(-1)!.a.every((x) => Math.abs(x - 0.5) < 0.03)) && pics.every((t) => t.generateMipmaps && t.minFilter === THREE.LinearMipmapLinearFilter));

console.log('\n2. GÖLGELENDİRİCİ');
const LIGHTS = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }, none = Object.fromEntries('NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ').map((k) => [k, 0])), NUMS: Record<string, number> = { ...none, ...LIGHTS };
const VERT = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; attribute vec3 position, normal; attribute vec2 uv; attribute vec4 tangent, skinIndex, skinWeight;\n', FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; vec4 linearToOutputTexel(vec4 v){ return v; }\n';
const DEFS = { USE_NORMALMAP: '', USE_NORMALMAP_TANGENTSPACE: '', NORMALMAP_UV: 'uv', USE_TANGENT: '', USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '', OPAQUE: '' }, C = THREE.ShaderChunk as any;
const source = (m: THREE.Material) => { const s: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; m.onBeforeCompile(s, null as any); return s as { vertexShader: string; fragmentShader: string }; };
/** a door into the shader, for this file only: one point of the resting body in, colour, material and relief out */
const DOOR = `\nvec4 swatch(vec3 p, vec3 n, float reg, float px, vec3 c, float print) { vec3 col = c; gReg = reg; gPx = px; vRestN = n; gAO = 1.; gRough = .8; gSkin = 0.; gCloth = 0.; gSpec = 1.; gSoft = 0.; gBump = vec3(0.); tailor(p, print, col); return vec4(col, gAO); }
vec3 stuff() { return vec3(gRough, gSpec, gCloth); } vec3 bump() { return gBump; }\nvoid main() {`;
const first = man(), src = source(first.mat); let V!: ReturnType<typeof compile>, F!: ReturnType<typeof compile>, error = '';
try { compile(assemble(VERT + src.vertexShader, C, NUMS), DEFS, 'vertex'); compile(assemble(FRAG + src.fragmentShader, C, NUMS), DEFS); V = compile(assemble(VERT + src.vertexShader, C, NUMS), { ...DEFS, USE_SKINNING: '' }, 'vertex'); F = compile(assemble(FRAG + src.fragmentShader.replace(/void main\(\) \{/, DOOR).replaceAll(/varying vec3 vRestN;/g, 'vec3 vRestN;'), C, NUMS), DEFS); } catch (e: any) { error = e.message; }
check('oyuncu kemikli ve kemiksiz derlenir', !error, error); if (error) process.exit(1);
{
  const text = preprocess(assemble(FRAG + src.fragmentShader, C, { ...NUMS, NUM_DIR_LIGHT_SHADOWS: 4 }), { ...DEFS, USE_SHADOWMAP: '', SHADOWMAP_TYPE_PCF: '' }), n = text.reduce((s, t, i) => { if (t.s !== 'uniform' ) return s; let j = i + 1; while (/^(highp|mediump|lowp)$/.test(text[j].s)) j++; if (!/sampler/.test(text[j].s)) return s; for (; text[j].s !== ';'; j++) { if (text[j].s === ',') s++; if (text[j].s === '[') s += Number(text[j + 1].s) - 1; } return s + 1; }, 0);
  check('dört gölgeyle birlikte en çok 16 resim bağlar', n > 8 && n <= 16, `${n} resim`);
  const body = src.fragmentShader.slice(src.fragmentShader.indexOf('void tailor(')).replace(/\/\/.*/g, ''); let depth = 0, reads = 0, inside = 0; for (let i = 0; i < body.length; i++) { if (body[i] === '{') depth++; else if (body[i] === '}' && !--depth) break; if (body.startsWith('textureLod(', i)) { reads++; if (depth > 1) inside++; } }
  check('kumaş üç kez okur, hiçbiri dal içinde değil', reads === 3 && !inside); check('bütün formalar aynı programı paylaşır', man(true, 2).mat.customProgramCacheKey() === first.mat.customProgramCacheKey() && source(man(true, 2).mat).fragmentShader === src.fragmentShader);
}

console.log('\n3. MALZEMELER');
const wear = (dry = 0.35) => { for (const [k, v] of Object.entries({ uKnit: sampler(uKnit.value), uFold: sampler(uFold.value), uSway: [0, 0, 0], uFlap: 0, uTime: 1, uWet: dry, vFold: [0.5, 0] })) F.set(k, v); };
type P3 = [number, number, number]; wear(); try { F.run(); } catch { /* only its constants are needed */ } wear();
const GREY: P3 = [0.4, 0.4, 0.4], swatch = (p: P3, n: P3, r: number, px: number, c = GREY, print = 0) => F.fn('swatch')(p, n, r, px, c, print) as number[], stuff = () => F.fn('stuff')() as number[], relief = () => Math.hypot(...(F.fn('bump')() as number[]));
/** a patch of w by h steps from p on, seen from the front */
const patch = (p: P3, n: P3, r: number, px: number, step: number, w = 24, h = 24, dx = 0, print = 0, c = GREY) => { const col: number[][] = [], up: number[] = [], made = [0, 0, 0]; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { col.push(swatch([p[0] + i * step + dx, p[1] + j * step, p[2]], n, r, px, c, print)); up.push(relief()); stuff().forEach((v, k) => (made[k] += v / (w * h))); } return { col, up, made }; };
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length, dev = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); }, PARTS = { forma: [[0, 1.05, 0.127], [0, 0, 1], 1], şort: [[0.05, 0.68, 0.1], [0, 0, 1], 2], çorap: [[0.1, 0.25, 0.045], [0, 0, 1], 3], krampon: [[0.14, 0.045, 0.02], [1, 0, 0], 4], avuç: [[0.56, 1.0, -0.02], [-0.7, -0.7, 0], 6], 'elin sırtı': [[0.61, 1.05, -0.02], [0.7, 0.7, 0], 6] } as unknown as Record<string, [P3, P3, number]>;
{
  const all = Object.entries(PARTS).map(([k, [p, n, r]]) => ({ k, ...patch(p, n, r, 0.0005, 0.0005, 30, 30) })), pairs = all.flatMap((a, i) => all.slice(i + 1).map((b) => ({ n: `${a.k}/${b.k}`, d: Math.hypot(...a.made.map((v, c) => v - b.made[c])) }))).sort((a, b) => a.d - b.d);
  check('altı parçanın altı ayrı malzemesi var', pairs[0].d > 0.1, `en yakın ${pairs[0].n} ${pairs[0].d.toFixed(2)}; pürüz ${all.map((a) => `${a.k} ${a.made[0].toFixed(2)}`).join(', ')}`);
  check('yakından hepsinin dokusu var, sayılar geçerli', all.every((a) => mean(a.up) > 0.015 && [...a.up, ...a.col.flat()].every(Number.isFinite)), all.map((a) => `${a.k} ${mean(a.up).toFixed(2)}`).join(', '));
  const line = (p: P3, n: P3, r: number, d: P3) => { const at = (k: number) => swatch([p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k], n, r, 0.0005)[0]; return 1 - mean([-1, 0, 1].map((k) => at(k * 0.0002))) / mean([-14, -12, -10, 10, 12, 14].map((k) => at(k * 0.001))); };
  const seams = { 'sırt omuz': line([0.02, 1.447, -0.12], [0, 0.3, -0.95], 1, [0, 1, 0]), 'kol evi': line([0.1684, 1.335, 0.05], [0.3, 0, 0.95], 1, [1, 0, 0]), 'etek ucu': line([0.05, 0.898, 0.14], [0, 0, 1], 1, [0, 1, 0]), 'şort arkası': line([0.08, 0.7975, -0.12], [0, 0, -1], 2, [0, 1, 0]), 'şort şeridi': line([0.19, 0.7, 0.025], [1, 0, 0], 2, [0, 0, 1]) };
  check('omuzda, sırtta ve şort kesiminde ince dikiş var', Object.values(seams).every((x) => x > 0.12 && x < 0.6), Object.entries(seams).map(([k, v]) => `${k} ${pct(v)}`).join(', '));
  const [p, n, r] = PARTS.forma, bare = patch(p, n, r, 0.0005, 0.0005), ink = patch(p, n, r, 0.0005, 0.0005, 24, 24, 0, 1); check('baskı numara kumaştan düz ve parlaktır', ink.made[0] < bare.made[0] - 0.15 && dev(ink.col.map((c) => c[0])) < dev(bare.col.map((c) => c[0])));
  wear(1); const wet = patch(p, n, r, 0.0005, 0.004); wear(); const dry = patch(p, n, r, 0.0005, 0.004), dim = mean(wet.col.map((c) => c[0])) / mean(dry.col.map((c) => c[0])); check('yağmurda kumaş ağırlaşır ama rengi kaybolmaz', wet.made[0] < dry.made[0] - 0.04 && dim > 0.88 && dim < 1, `renk ${pct(dim)}`);
}

console.log('\n4. UZAKTAN');
{ // the picture moves by half a pixel: whatever changes then is not on the shirt but between it and the pixels
  const size = [0.0005, 0.001, 0.0015, 0.002, 0.003, 0.004, 0.006, 0.010, 0.016], worst = Object.entries(PARTS).slice(0, 3).map(([k, [p, n, r]]) => ({ k, d: Math.max(...size.map((s) => { const N = 16, a = patch(p, n, r, s * 1.414, s, N, 4), b = patch(p, n, r, s * 1.414, s, N, 4, s / 2), soft = (q: number[][]) => Array.from({ length: N / 8 }, (_, i) => mean(q.filter((_, j) => Math.floor((j % N) / 8) === i).map((c) => c[0] * c[3]))); return Math.max(...soft(a.col).map((x, i) => Math.abs(x - soft(b.col)[i]) / GREY[0])); })) }));
  check('hiçbir uzaklıkta hare yapmaz', worst.every((x) => x.d < 0.03), worst.map((x) => `${x.k} ${pct(x.d)}`).join(', '));
  const [p, n, r] = PARTS.forma, loops = (px: number) => dev(patch(p, n, r, px, 0.0005).up), far = patch(p, n, r, 0.023, 0.016, 8, 6), spots = dev(far.col.map((c) => c[0])) / GREY[0];
  F.set('uFold', () => [0.5, 0.5, 0.5, 0.5]); const left = Math.max(...[0.0057, 0.010, 0.023].map(loops)) / loops(0.0007); wear();      // the knit alone, from where one row of it is one pixel high
  check('maç kamerasında ilmek kalmaz, kıvrım kalır', left < 0.05 && mean(far.up) > 0.04 && spots < 0.06, `ilmeğin ${pct(left)} kadarı, kıvrım eğimi ${mean(far.up).toFixed(2)}, renk oynaması ${pct(spots)}`);
  // every shirt there is, home, away and keepers: seen from the stand it keeps its colour, and two of them their distance
  const lin = (s: string) => new THREE.Color(s).toArray() as P3, lab = (c: number[]) => c.map((x) => Math.cbrt(x)), gap = (a: number[], b: number[]) => Math.hypot(...lab(a).map((x, i) => x - lab(b)[i])), kits = TEAMS.flatMap((t) => [t.kit, t.alt, t.gk]), seen = kits.map((k) => { const q = patch(p, n, r, 0.023, 0.016, 8, 6, 0, 0, lin(k.shirt)).col; return [0, 1, 2].map((c) => mean(q.map((x) => x[c]))); });
  const shift = Math.max(...kits.map((k, i) => gap(lin(k.shirt), seen[i]))); let keep = 9; kits.forEach((a, i) => kits.forEach((b, j) => { const was = gap(lin(a.shirt), lin(b.shirt)); if (j > i && was > 0.05) keep = Math.min(keep, gap(seen[i], seen[j]) / was); })); check('bütün takımların rengi ve aralarındaki fark korunur', shift < 0.03 && keep > 0.95, `${kits.length} formada en çok ${shift.toFixed(3)} kayma, ikililerde fark en az ${pct(keep)}`);
}

console.log('\n5. HAREKET');
{ // the squeeze comes from the bones alone: standing men have hardly any, a high knee has it where the shorts bend
  const p = first, g = p.mesh.geometry, id = [...new THREE.Matrix4().elements], read = (n: string, i: number) => { const a = g.attributes[n]; return Array.from({ length: n === 'normal' ? 3 : a.itemSize }, (_, c) => a.getComponent(i, c)); }, plain = (v: any): any => (Array.isArray(v) ? v.map(plain) : v?.toArray ? v.toArray() : v);
  for (const [k, u] of Object.entries(p.u)) if (!(u.value as any)?.isTexture) V.set(k, plain(u.value)); for (const k of ['modelMatrix', 'modelViewMatrix', 'viewMatrix', 'projectionMatrix', 'bindMatrix', 'bindMatrixInverse']) V.set(k, id); V.set('normalMatrix', [1, 0, 0, 0, 1, 0, 0, 0, 1]); V.set('normalMapTransform', [1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const squeeze = (speed: number, phase: number) => { p.pose.fill(0); locomotion(p.pose, phase, speed, 0, {}); p.rig.apply(p.pose); p.root.updateMatrixWorld(true); p.mesh.skeleton.update(); const M = p.mesh.skeleton.boneMatrices as Float32Array, f: any = ([x, y]: number[]) => { const o = (y * 64 + x) * 4; return [...M.subarray(o, o + 4)]; }; f.size = [64, 64]; V.set('boneTexture', f); let hip = 0, low = 1, high = 0; for (let i = 0; i < g.attributes.position.count; i += 2) { if (g.attributes.region.getX(i) !== 2) continue; for (const n of ['position', 'normal', 'uv', 'tangent', 'region', 'skinIndex', 'skinWeight']) V.set(n, read(n, i)); V.run(); const q = V.get('vFold')[1] as number; hip = Math.max(hip, q); low = Math.min(low, q); high = Math.max(high, q); } return { hip, ok: low >= 0 && high <= 1 }; };
  const stand = squeeze(0, 0), sprint = [0, 0.25, 0.5, 0.75].map((f) => squeeze(8, f)); check('kıvrım kalça bükülünce doğar', stand.ok && sprint.every((s) => s.ok) && Math.max(...sprint.map((s) => s.hip)) > stand.hip + 0.15, `dururken ${stand.hip.toFixed(2)}, koşarken ${Math.max(...sprint.map((s) => s.hip)).toFixed(2)}`);
  const [q, n, r] = PARTS.forma, look = (k: number, flap: number, t: number) => { F.set('vFold', [1, k]); F.set('uFlap', flap); F.set('uTime', t); return patch(q, n, r, 0.003, 0.006, 12, 12).up; }, calm = look(0, 0, 1), calm2 = look(0, 0, 1.1), bent = look(1, 0, 1), run1 = look(0, 1, 1), run2 = look(0, 1, 1.1), diff = (a: number[], b: number[]) => mean(a.map((x, i) => Math.abs(x - b[i]))); wear();
  check('kumaş koşarken dalgalanır, dururken durur', diff(calm, calm2) === 0 && diff(run1, run2) > 0.01 && mean(bent) > mean(calm) * 1.15, `dalga ${diff(run1, run2).toFixed(3)}, bükülünce eğim ${mean(calm).toFixed(2)} → ${mean(bent).toFixed(2)}`);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi doğru'); if (bad) process.exitCode = 1;
