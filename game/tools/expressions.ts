// node tools/expressions.ts - the faces without a browser: the shaders compile, eyes and teeth stay out of the big one, lids and lips really close, a laugh is a laugh, every mood has faces of its own, eyes blink and find the lens
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assemble, compile, preprocess, type Program } from './glsl.ts';

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, mm = (x: number) => (x * 1000).toFixed(1) + ' mm';

// ---- the real player code, with just enough of a browser around it
const ROOT = fileURLToPath(new URL('..', import.meta.url)), G = globalThis as any;
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx);
  return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 1 }) : /Gradient$|Pattern$/.test(String(k)) ? () => ({ addColorStop() {} }) : /ImageData$/.test(String(k)) ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}), set: () => true });
G.document = { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) }; THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
G.fetch = async (u: string) => { const f = ROOT + 'public' + u, b = existsSync(f) ? readFileSync(f) : Buffer.alloc(4 << 20); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };      // hair.bin may be missing: an empty one will do
const { loadPlayers, PlayerView, HAIRS } = await import('../src/player/view.ts'), { TEAMS } = await import('../src/player/kit.ts'), { AT, CHANNELS, Face, LOOKS, pack, PACKED, shape, unpack } = await import('../src/player/face.ts'); await loadPlayers();
const own = (n: number, k: number) => { const x = Math.sin(n * 12.9898 + k * 78.233 + 4.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
const man = (i: number, hair = 'crop') => new PlayerView(TEAMS[i % 2].kit, { face: [own(i, 1), own(i, 2), own(i, 3), own(i, 4)], skin: i % 6, hair, hairColor: '#2a1a10', beard: (i % 4) / 3, fade: 0.9, boots: '#222222', height: 1, bulk: 1, num: i + 1, name: '', keeper: i % 11 === 0 });

console.log('\n1. GÖLGELENDİRİCİLER');
const NUMS: Record<string, number> = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }; for (const k of 'NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ')) NUMS[k] = 0;
const VERT = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; attribute vec3 position, normal; attribute vec2 uv; attribute vec4 tangent, skinIndex, skinWeight;\n', FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; vec4 linearToOutputTexel(vec4 v){ return v; }\n';
const BODY = { USE_NORMALMAP: '', USE_NORMALMAP_TANGENTSPACE: '', NORMALMAP_UV: 'uv', USE_TANGENT: '' }, ENV = { USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '', OPAQUE: '' };
interface Source { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string } interface Pair { v: Program; f: Program }
const source = (mat: THREE.Material): Source => { const s: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; mat.onBeforeCompile(s, null as any); return s; };
function build(mat: THREE.Material, defs: Record<string, string | number>): Pair {
  const s = source(mat), d = { ...ENV, ...mat.defines, ...defs }, C = THREE.ShaderChunk as any;
  return { v: compile(assemble(VERT + s.vertexShader, C, NUMS), d, 'vertex'), f: compile(assemble(FRAG + s.fragmentShader, C, NUMS), d) };
}
const tries = (name: string, f: () => void) => { try { f(); check(name, true); } catch (e: any) { check(name, false, e.message); } }, first = man(1), eyesOf = (p: InstanceType<typeof PlayerView>) => p.eyes.material as THREE.Material; let sh!: Pair, small!: Pair;
tries('oyuncu gövdesi ve yüzü derlenir', () => { build(first.mat, { ...BODY, USE_SKINNING: '' }); sh = build(first.mat, BODY); });
tries('gözleri ve dişleri derlenir', () => { build(eyesOf(first), { ...BODY, USE_SKINNING: '' }); small = build(eyesOf(first), BODY); });
for (const h of HAIRS) if (h === 'crop' || h === 'afro') tries(`saç derlenir (${h})`, () => { build(man(1, h).hair!.material as THREE.Material, { DOUBLE_SIDED: '' }); }); if (!sh || !small) process.exit(1);

for (const p of [sh.v, sh.f, small.v, small.f]) try { p.run(); } catch { /* only its constants are needed, there is nothing to draw */ }
const plain = (v: any): any => (Array.isArray(v) ? v.map(plain) : v?.toArray ? v.toArray() : v), dress = (p: InstanceType<typeof PlayerView>, ch: ArrayLike<number>) => { p.show(ch); for (const x of [sh.v, sh.f, small.v, small.f]) for (const [k, u] of Object.entries(p.u)) if (!(u.value as any)?.isTexture) x.set(k, plain(u.value)); };
// ---- one pixel of him through both stages of a program, under four lamps, a sky and painted textures
const cam = new THREE.PerspectiveCamera(20, 16 / 9, 0.1, 100); cam.position.set(0.35, 1.72, 2.2); cam.lookAt(0, 1.66, 0); cam.updateMatrixWorld();
const VIEW = cam.matrixWorldInverse, turned = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize().transformDirection(VIEW).toArray(), wave = (a: number, b: number, c: number) => (uv: number[]) => [0.55 + 0.4 * Math.sin(uv[0] * a), 0.5 + 0.5 * Math.sin(uv[1] * b), 0.5 + 0.5 * Math.sin((uv[0] + uv[1]) * c), 1];
const SCENE: Record<string, any> = { modelMatrix: [...new THREE.Matrix4().elements], modelViewMatrix: [...VIEW.elements], viewMatrix: [...VIEW.elements], projectionMatrix: [...cam.projectionMatrix.elements], normalMatrix: [...new THREE.Matrix3().getNormalMatrix(VIEW).elements], normalMapTransform: [1, 0, 0, 0, 1, 0, 0, 0, 1], normalScale: [1.25, 1.25], cameraPosition: cam.position.toArray(), isOrthographic: false,
  diffuse: [1, 1, 1], emissive: [0, 0, 0], roughness: 1, metalness: 0, opacity: 1, ambientLightColor: [0, 0, 0], receiveShadow: true, directionalLights: ([[-54, 42, -46, 1.75], [54, 42, -46, 1.75], [-46, 44, 50, 1.28], [46, 44, 50, 1.28]] as const).map(([x, y, z, k]) => ({ direction: turned(x, y, z), color: [k, k * 0.97, k * 0.92] })), hemisphereLights: [{ direction: turned(0, 1, 0), skyColor: [0.26, 0.34, 0.5], groundColor: [0.02, 0.05, 0.01] }],
  uKit: wave(40, 30, 20), uNum: wave(9, 7, 5), uMask: wave(40, 60, 50), uMask2: wave(30, 45, 25), normalMap: (uv: number[]) => [0.5 + 0.1 * Math.sin(uv[0] * 90), 0.5 + 0.1 * Math.cos(uv[1] * 90), 0.97, 1], dfgLUT: () => [0.9, 0.02, 0, 1] };
for (const q of [sh, small]) { for (const x of [q.v, q.f]) for (const { n, q: k } of x.io) if (n in SCENE && k !== 'gl') x.set(n, SCENE[n]); q.f.stub('getIBLIrradiance', (n: number[]) => [0.1 + 0.03 * n[0], 0.12 + 0.04 * n[1], 0.15 + 0.05 * n[2]]); q.f.stub('getIBLRadiance', (_: number[], n: number[], r: number) => [0.2 + 0.05 * n[0] * r, 0.22 + 0.05 * n[1], 0.26 + 0.05 * n[2]]); }
const read = (g: THREE.BufferGeometry, n: string, i: number) => { const a = g.attributes[n]; return Array.from({ length: n === 'normal' ? 3 : a.itemSize }, (_, c) => a.getComponent(i, c)); };
/** what the vertex shader makes of corner i */
const corner = (q: Pair, g: THREE.BufferGeometry, i: number): Record<string, any> => { for (const n of ['position', 'normal', 'uv', 'tangent', 'region']) q.v.set(n, read(g, n, i)); q.v.run(); return Object.fromEntries([...q.v.io.filter((o) => o.q === 'varying').map((o) => o.n), 'gl_Position'].map((n) => [n, q.v.get(n)])); };
/** `tri`: three corners of the mesh, px: metres of him per pixel, a and b: where in the triangle */
const pixel = (q: Pair, g: THREE.BufferGeometry, tri: number[], px: number, a = 1 / 3, b = 1 / 3) => {
  const A = tri.map((i) => corner(q, g, i)), [O, X, Y] = tri.map((i) => new THREE.Vector3(...(read(g, 'position', i) as [number, number, number]))), e1 = X.sub(O), e2 = Y.sub(O), n = e1.clone().cross(e2), nn = n.lengthSq(); if (nn < 1e-24) return null;
  const step = (d: THREE.Vector3) => [d.clone().cross(e2).dot(n) / nn, e1.clone().cross(d).dot(n) / nn], s = step(e1.clone().setLength(px)), t = step(n.clone().cross(e1).setLength(px)), f = q.f, Q = f.quad, into = f.io.filter((o) => o.q === 'varying' && o.n in A[0]);
  const run = (k: number) => { const u = a + (k & 1) * s[0] + (k >> 1) * t[0], v = b + (k & 1) * s[1] + (k >> 1) * t[1], w = 1 - u - v, mix = (x: number, y: number, z: number) => x * w + y * u + z * v; Q.k = k; for (const { n: m } of into) { const [x, y, z] = A.map((o) => o[m]); f.set(m, m === 'vReg' ? z : Array.isArray(x) ? x.map((_, c) => mix(x[c], y[c], z[c])) : mix(x, y, z)); } f.run(); };
  Q.rec = true; for (let k = 0; k < 4; k++) run(k); Q.rec = false; run(0); return f.get('gl_FragColor') as number[];
};
{ // the D3D11 compiler chokes on a man in one piece, so his eyes and teeth have a program of their own: neither may drag the other's sums back in, and nobody may see where he was cut
  const men = [man(1), man(2), man(0)], bodyOf = (p: InstanceType<typeof PlayerView>) => p.mat as THREE.Material, a = source(first.mat), b = source(eyesOf(first)), text = (s: Source) => (s.vertexShader + s.fragmentShader).replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
  const words = (s: Source) => preprocess(assemble(FRAG + s.fragmentShader, THREE.ShaderChunk as any, NUMS), { ...ENV, ...BODY }).length, lit = (s: Source) => text(s).slice(text(s).indexOf('#include <lights_fragment_begin>')).replace(/\n *float g = .*(?= \}$)/m, '');
  check('gövde göz ve diş hesabı görmez, küçük program yüz ve forma hesabı görmez', !/\b(teeth|eyeball|toothWarp|gEye|uIris)\b/.test(text(a)) && !/\b(headSkin|folds|headWarp|hangs|build|mimic|lids|uKit|uNum|uMask2?)\b/.test(text(b)) && words(b) < 0.7 * words(a), `${words(a)} ve ${words(b)} sözcük`); check('ışık ikisinde de aynı', lit(a).length > 1000 && lit(a) === lit(b));
  const same = (f: typeof eyesOf) => men.every((p) => f(p).customProgramCacheKey() === f(first).customProgramCacheKey() && text(source(f(p))) === text(source(f(first)))); check('iki program karışmaz, her biri bütün oyunculara yeter', first.mat.customProgramCacheKey() !== eyesOf(first).customProgramCacheKey() && same(bodyOf) && same(eyesOf));
  check('ikisi de aynı adamın sayılarını okur', Object.keys(first.u).length > 30 && Object.keys(first.u).every((k) => a.uniforms[k] === first.u[k] && b.uniforms[k] === first.u[k]));
  const { loadPack, packGeometry } = await import('../src/core/assets.ts'), tris = (g: THREE.BufferGeometry, from = 0, to = g.index!.count) => Array.from({ length: (to - from) / 3 }, (_, t) => [0, 1, 2].map((c) => g.index!.getX(from + t * 3 + c))), id = (t: number[][]) => t.map(String).sort().join(' '), n: string[] = []; let whole = true, clean = true, shade = true, bones = true;
  for (const [i, tag] of [[1, 'player'], [0, 'keeper']] as const) { const p = man(i), pack = await loadPack(tag); for (const l of [0, 1] as const) {
    p.setLod(l); const g = p.mesh.geometry, e = p.eyes.geometry, R = (v: number) => g.attributes.region.getX(v), cut = e.drawRange.start, end = g.index!.count, hook = p.mesh as any; n.push(`${tag} ${l}: ${e.drawRange.count / 3}/${end / 3}`);
    whole &&= id(tris(packGeometry(pack, `lod${l}`))) === id(tris(g)) && g.drawRange.start === 0 && g.drawRange.count === cut && cut + e.drawRange.count === end && e.index === g.index && Object.keys(g.attributes).every((k) => e.attributes[k] === g.attributes[k]);
    clean &&= cut > 0 && cut < end && tris(g, 0, cut).every((t) => t.every((v) => R(v) !== 5 && R(v) !== 7)) && [5, 7].every((r) => tris(g, cut).some((t) => R(t[2]) === r)) && tris(g, cut).every((t) => (R(t[2]) === 5 || R(t[2]) === 7) && t.every((v) => R(v) === R(t[2])));
    hook.onBeforeShadow(); shade &&= g.drawRange.start === 0 && g.drawRange.count >= end; hook.onAfterShadow(); shade &&= g.drawRange.count === cut && p.mesh.castShadow && !p.eyes.castShadow && p.eyes.receiveShadow;
  } bones &&= p.eyes.skeleton === p.mesh.skeleton && p.eyes.parent === p.mesh && p.eyes.matrix.equals(new THREE.Matrix4()); }
  check('hiçbir üçgen kaybolmaz, ikisi aynı belleği çizer', whole, `göz ve diş ${n.join(', ')}`); check('gövdede göz ve diş, küçük parçada başka bir şey kalmaz', clean); check('gölgeye tek çizimde birlikte düşerler', shade); check('aynı kemiklere bağlıdırlar', bones);
  const p = man(2), g = p.mesh.geometry, own = tris(g, p.eyes.geometry.drawRange.start), lum = (r: number, ch: Float32Array) => { dress(p, ch); return own.filter((t) => g.attributes.region.getX(t[2]) === r && (r === 7 || g.attributes.normal.getZ(t[2]) > 0.6)).map((t) => pixel(small, g, t, 0.0003)).filter((c) => !!c).map((c) => c![0] * 0.2126 + c![1] * 0.7152 + c![2] * 0.0722); }, ball = lum(5, shape({})), row = lum(7, shape({ jaw: 0.4, upper: 0.6 })), dim = lum(7, shape({}));
  check('küçük program gerçekten boyar: kara bebek, ışıyan göz, açık ağızda dişler', [...ball, ...row, ...dim].every(Number.isFinite) && Math.min(...ball) < 0.02 && Math.max(...ball) > 0.4 && Math.max(...row) > 0.2 && Math.max(...row) > 2 * Math.max(...dim), `gözde ${Math.min(...ball).toFixed(3)}–${Math.max(...ball).toFixed(2)}, dişte en çok ${Math.max(...row).toFixed(2)}, ağız kapalıyken ${Math.max(...dim).toFixed(2)}`);
}

console.log('\n2. KAPAK, DUDAK VE DERİ');
type V = [number, number, number]; const warp = (p: number[], r = 0): V => { const w = r > 6.5 ? small.v.fn('toothWarp')(p) : sh.v.fn('headWarp')(p, r); return [p[0] + w[0], p[1] + w[1], p[2] + w[2]]; };
/** the resting head as a list of triangles, eyes and teeth left out */
const skin = (g: THREE.BufferGeometry) => { const P = g.attributes.position, R = g.attributes.region, ix = g.index!.array, t: number[] = []; for (let i = 0; i < ix.length; i += 3) if ([0, 1, 2].every((k) => P.getY(ix[i + k]) > 1.56 && R.getX(ix[i + k]) < 0.5)) t.push(ix[i], ix[i + 1], ix[i + 2]); const at = new Map<number, V>(); for (const i of t) at.set(i, [P.getX(i), P.getY(i), P.getZ(i)]); return { t, at }; };
/** the opening between an upper and a lower rim, measured in three places */
const gap = (pts: { x: number; up: boolean; y: number }[], w: number) => [-1, 0, 1].map((k) => { const at = pts.filter((q) => Math.abs(q.x - k * w * 0.67) < w * 0.45), a = at.filter((q) => q.up).map((q) => q.y), b = at.filter((q) => !q.up).map((q) => q.y); return Math.min(...a) - Math.max(...b); });
const eye = (at: Map<number, V>, s: number) => { const o = []; for (const p of at.values()) { const x = p[0] * s - 0.0318, y = p[1] - 1.705, z = p[2] - 0.0712; if (z > 0.003 && Math.abs(x) < 0.0095 && Math.hypot(x, y, z) < 0.0143) o.push({ x, up: y > 0, y: warp(p)[1] }); } return gap(o, 0.0095); };
const mouth = (at: Map<number, V>) => { const o = []; for (const p of at.values()) { const m = p[1] - 1.705 + 0.0702 + 0.0228 * p[2]; if (p[2] > 0.082 && Math.abs(p[0]) < 0.014 && Math.abs(m) < 0.0045) o.push({ x: p[0], up: m > 0, y: warp(p)[1] }); } return gap(o, 0.014); };
{
  const men = [0, 1, 2, 3, 4, 5, 6, 7, 11].map((i) => man(i)), heads = new Map(men.map((p) => [p.mesh.geometry, skin(p.mesh.geometry)])), all = (ch: Float32Array, f: (at: Map<number, V>) => number[]) => men.flatMap((p) => { dress(p, ch); return f(heads.get(p.mesh.geometry)!.at); }), both = (at: Map<number, V>) => [...eye(at, 1), ...eye(at, -1)];
  const open = Math.min(...all(shape({}), both)), shut = Math.max(...all(shape({ lid: 0.59, low: 0.10 }), both)); check('göz kapakları açılır ve tam kapanır', open > 0.004 && open < 0.02 && shut < 0.0012, `açık en az ${mm(open)}, kapalı en çok ${mm(shut)}`);
  // gap() does not look into the corners, so here the rim as it is sculpted, up to 2 mm before they meet, also on the most slanting eyes a man can have
  const rim = sh.f.fn('opening') as (u: number) => number[]; let slit = -1, which = '';
  for (const p of men) { const build = (p.u.uBuild.value as THREE.Vector4[])[2], was = build.x; for (const tilt of [-1.4, 0, 1.4]) { build.x = tilt; dress(p, shape({ lid: 0.59, low: 0.10 }));
    for (const s of [1, -1]) for (let i = -8; i <= 8; i++) { const x = i * 0.00146, [a, b] = rim(i / 10).map((y) => warp([s * (0.0318 + x), 1.705 + y, 0.0712 + Math.sqrt(0.0146 ** 2 - x * x - y * y)])[1]); if (a - b > slit) { slit = a - b; which = `ortadan ${mm(x)} dışarıda, eğim ${tilt}`; } } } build.x = was; }
  check('kapalı gözün köşelerinde de yarık kalmaz', slit < 0.0006, `en çok ${mm(slit)} (${which})`);
  const lips = Math.max(...all(shape({}), mouth)), wide = Math.min(...all(shape({ jaw: 0.55 }), mouth)); check('susan ağız kapalıdır, bağıran açık', lips < 0.0012 && wide > 0.008 && wide < 0.06, `kapalı en çok ${mm(lips)}, açık en az ${mm(wide)}`);
  // a triangle that turns its back on the camera is a hole in the face
  const cross = (a: V, b: V, c: V): V => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; }; let worst = 0, who = '', nan = false;
  for (const l of [0, 1] as const) for (const p of [men[2], men[0]]) { p.setLod(l); const { t, at } = skin(p.mesh.geometry); for (const [m, set] of Object.entries(LOOKS)) set.forEach((L, k) => { dress(p, L.v); const q = new Map([...at].map(([i, x]) => [i, warp(x)])); let area = 0, back = 0; for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i], t[i + 1], t[i + 2]], n0 = cross(at.get(a)!, at.get(b)!, at.get(c)!), n1 = cross(q.get(a)!, q.get(b)!, q.get(c)!), s = Math.hypot(...n0); area += s; if (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < 0) back += s; if (n1.some(Number.isNaN)) nan = true; } if (back / area > worst) { worst = back / area; who = `${m} ${k}, ayrıntı ${l}`; } }); }
  check('hiçbir ifade deriyi ters çevirmez', worst < 0.004 && !nan, `en çok binde ${(worst * 1000).toFixed(1)} (${who})`);
}
/** what the lens sees of a head straight ahead: for every square millimetre the depth of the nearest surface, the resting point it shows and its region */
const see = (p: InstanceType<typeof PlayerView>, ch: ArrayLike<number>, ny = 85) => {
  dress(p, ch); const nx = 130, x0 = -0.065, y0 = -0.125, g = p.mesh.geometry, P = g.attributes.position, R = g.attributes.region, ix = g.index!.array, W = new Map<number, number[]>(), F: (number[] | undefined)[] = Array(nx * ny);
  const at = (i: number) => { let v = W.get(i); if (!v) { const w = warp([P.getX(i), P.getY(i), P.getZ(i)], R.getX(i)); W.set(i, (v = [(w[0] - x0) * 1000, (w[1] - 1.705 - y0) * 1000, w[2], P.getX(i), P.getY(i) - 1.705, P.getZ(i) - 0.004])); } return v; };
  for (let i = 0; i < ix.length; i += 3) {
    const r = R.getX(ix[i]); if (P.getY(ix[i]) < 1.56 || (r > 0.5 && r < 6.5)) continue; const a = at(ix[i]), b = at(ix[i + 1]), c = at(ix[i + 2]), A = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (A <= 0) continue;
    const lo = (k: number) => Math.max(0, Math.floor(Math.min(a[k], b[k], c[k]))), hi = (k: number, n: number) => Math.min(n - 1, Math.floor(Math.max(a[k], b[k], c[k])));
    for (let y = lo(1); y <= hi(1, ny); y++) for (let x = lo(0); x <= hi(0, nx); x++) { const X = x + 0.5, Y = y + 0.5, u = ((b[0] - X) * (c[1] - Y) - (b[1] - Y) * (c[0] - X)) / A, v = ((c[0] - X) * (a[1] - Y) - (c[1] - Y) * (a[0] - X)) / A, w = 1 - u - v, k = y * nx + x, mix = (j: number) => u * a[j] + v * b[j] + w * c[j]; if (u >= 0 && v >= 0 && w >= 0 && mix(2) > (F[k]?.[0] ?? -9)) F[k] = [mix(2), mix(3), mix(4), mix(5), r]; }
  }
  return (x: number, y: number) => F[Math.floor((y - y0) * 1000) * nx + Math.floor((x - x0) * 1000)];
};
/** an open mouth in numbers: how far its corners are above the middle of the upper lip, how much tooth shows there, how much of the whole opening is teeth; null if it is closed */
const smile = (p: InstanceType<typeof PlayerView>, ch: ArrayLike<number>) => {
  const f = see(p, ch), cols: { x: number; y: number[]; t: number; up: number }[] = [], mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
  for (let x = -0.0445; x < 0.045; x += 0.001) { const o = { x, y: [] as number[], t: 0, up: 0 }; for (let y = -0.1245; y < -0.045; y += 0.001) { const q = f(x, y), tooth = !!q && q[4] > 6.5; if (!q || (!tooth && Math.hypot(q[1] / 0.0262, (q[2] + 0.0722) / 0.0148, (q[3] - 0.054) / 0.0295) > 1.07)) continue; o.y.push(y); if (tooth) o.t++; if (tooth && q[2] > -0.0765) o.up++; } if (o.y.length > 2) cols.push(o); }
  const mid = cols.filter((c) => Math.abs(c.x) < 0.004); if (!mid.length) return null; const side = (l: typeof cols) => mean(l.map((c) => mean(c.y)));
  return { rise: (side(cols.slice(0, 2)) + side(cols.slice(-2))) / 2 - mean(mid.map((c) => Math.max(...c.y))), teeth: mean(mid.map((c) => c.up)) / 1000, share: cols.reduce((s, c) => s + c.t, 0) / cols.reduce((s, c) => s + c.y.length, 0) };
};
{ // laughing and crying are a few millimetres apart: it depends on where the corners are, and on what is behind the lips
  const men = [1, 2, 3, 4, 5, 6, 7, 11].map((i) => man(i)), tip = () => warp([0, 1.6, 0.08])[1]; let rise = 9, teeth = 9, share = 9, chin = 0, shut = true, who = '', ledge = 0;
  for (const [n, p] of men.entries()) {
    const f = see(p, shape({}), 120), rest = tip(); for (const s of [-1, 1]) ledge = Math.max(ledge, f(s * 0.0565, -0.0205)![0] - f(s * 0.0565, -0.0455)![0]);
    LOOKS.joy.forEach((L, k) => { const s = smile(p, L.v); chin = Math.max(chin, rest - tip()); if (L.v[AT.jaw] < 0.05) { if (s) shut = false; return; } if (!s) { teeth = 0; return; } if (s.rise < rise) { rise = s.rise; who = `oyuncu ${n}, sevinç ${k}`; } teeth = Math.min(teeth, s.teeth); share = Math.min(share, s.share); });
  }
  check('gülen ağzın köşeleri yukarıdadır', rise > 0, `üst dudağın ortasından en az ${mm(rise)} yüksekte (${who})`); check('gülüş diş gösterir, boş bir oyuk değildir', teeth > 0.005 && share > 0.35, `ortada en az ${mm(teeth)} üst diş, açıklığın en az yüzde ${(share * 100).toFixed(0)}'i diş`); check('dudakları kapalı gülüş gerçekten kapanır', shut);
  check('sevinçten çene uzamaz', chin < 0.015, `en çok ${mm(chin)}`); check('elmacığın altında basamak yok', ledge < 0.010, `en çok ${mm(ledge)}`);
  let live = 9, n = 0; for (let i = 0; i < 8; i++) { const f = new Face(i / 8); for (let k = 1; k <= 160; k++) { f.update(1 / 60, 'joy', 0.6, 0, 0); if (k % 20 || f.ch[AT.jaw] < 0.12) continue; const s = smile(men[i], f.ch); if (s) { n++; live = Math.min(live, s.rise); } } } check('hareket halinde de gülüş gülüştür', n > 20 && live > -0.001, `${n} anda köşeler en az ${mm(live)}`);
}
{ // a whole face, 15 mm per pixel: how much does the colour change when the picture moves by half a pixel, with and without the shader knowing the size of its pixels?
  const flicker = (px: number) => { let s = 0; for (let i = 0; i < 1600; i++) { const p: V = [-0.045 + (i % 40) * 0.0023, 1.60 + Math.floor(i / 40) * 0.0035, 0.085], c = (d: number) => sh.f.fn('headSkin')([p[0], p[1] + d, p[2]], [p[0], p[1] + d - 1.705, p[2] - 0.004], px, [1, 0, 0.5, 1], [0.5, 0], [0.02, 0.01, 0.005], 0.5, 0.9, 0.3, [0.6, 0.4, 0.3])[1][1]; s += Math.abs(c(0) - c(0.0075)); } return s / 1600; }; dress(man(2), shape({})); const raw = flicker(0.0002), now = flicker(0.015); check('uzakta pikselden ince ayrıntı titreşmez', now < raw * 0.6, `yarım piksel kaymada renk farkı yüzde ${(100 * raw).toFixed(1)} yerine ${(100 * now).toFixed(1)}`);
  // painted hair ends hair by hair: none where its mask is empty, all where it is full, in between neighbours differ, and from afar they melt together
  dress(man(5), shape({})); const span = (a: number[]) => Math.max(...a) - Math.min(...a), edge = (name: string, [x0, y, z]: V, m2: (g: number) => number[], beard: number) => {
    const [none, some, full, afar] = ([[0, 0.0005], [0.4, 0.0005], [1, 0.0005], [0.4, 0.004]] as const).map(([g, px]) => Array.from({ length: 60 }, (_, i) => { const x = x0 + (i - 30) * 0.0006; return sh.f.fn('headSkin')([x, y + 1.705, z + 0.004], [x, y, z], px, [1, 0, 0, 1], m2(g), [0.01, 0.007, 0.005], beard, 0.9, 0.3, [0.6, 0.35, 0.24])[1][0] as number; }));
    check(name, span(some) > 3 * span(none) && span(some) > 0.12 && Math.min(...none) > 2 * Math.max(...full) && span(afar) < 0.5 * span(some), `yarı yolda komşu farkı ${span(some).toFixed(2)}, boşta ${span(none).toFixed(2)}, doluda en açık ${Math.max(...full).toFixed(2)}`);
  }; edge('saç çizgisi kıl kıl seyrelir', [0, 0.06, 0.086], (g) => [0, g], 0); edge('sakal kenarı kıl kıl seyrelir', [0.054, -0.060, 0.045], (g) => [g, 0], 0.9);
}

console.log('\n3. MİMİKLER');
const DT = 1 / 60, far = (a: ArrayLike<number>, b: ArrayLike<number>) => { let s = 0; for (let i = 0; i < 16; i++) if (i !== AT.gx && i !== AT.gy && i !== AT.blood) s += Math.abs(a[i] - b[i]) * (i === AT.lid || i === AT.low ? 3 : 1); return s; };
{
  let e = 0; const a = new Float32Array(CHANNELS.length), b = new Float32Array(CHANNELS.length), v = new Float32Array(PACKED); for (let n = 0; n < 500; n++) { const f = LOOKS.joy[n % 5].v; for (let i = 0; i < a.length; i++) a[i] = f[i] * Math.abs(own(n, i)); pack(a, v); unpack(v, 0, b); for (let i = 0; i < a.length; i++) e = Math.max(e, Math.abs(a[i] - b[i])); } check('tekrar kaydı altı sayıya sığar', PACKED === 6 && new Face().v.length === 6 && e < 0.005, `en çok ${e.toFixed(4)} sapma`);
  const m = Object.entries(LOOKS); let twin = 9, alike = 9, pair = ''; for (const [i, [, x]] of m.entries()) { x.forEach((p, k) => x.slice(k + 1).forEach((q) => { if (i > 1) twin = Math.min(twin, far(p.v, q.v)); })); for (const [n, y] of m.slice(i + 1)) for (const p of x) for (const q of y) { const d = far(p.v, q.v); if (d < alike) { alike = d; pair = `${m[i][0]} / ${n}`; } } } check('her duygunun kendi yüzleri var', twin > 0.9 && alike > 0.35, `aynı duyguda en az ${twin.toFixed(2)}, farklılarda ${alike.toFixed(2)} (${pair})`);
}
{
  const faces = Array.from({ length: 24 }, (_, i) => new Face(i / 24)), was = new Float32Array(CHANNELS.length); let fine = true, jump = 0, late = 0; for (const f of faces) {
    for (let i = 0; i < 90; i++) f.update(DT, 'calm', 0.3, 0.1, 0); const cheek: number[] = []; for (let i = 0; i < 50; i++) { was.set(f.ch); f.update(DT, 'joy', 0.3, 0.1, 0); cheek.push(f.ch[AT.cheek]); for (const c of ['jaw', 'corner', 'wide', 'upper', 'inner', 'outer', 'nod'] as const) jump = Math.max(jump, Math.abs(f.ch[AT[c]] - was[AT[c]])); } late = Math.max(late, (cheek.findIndex((x) => x > 0.8 * cheek[49]) + 1) * DT);
    for (const d of [0, 0.1, 0.5, DT]) for (const x of Object.keys(LOOKS) as (keyof typeof LOOKS)[]) { f.update(d, x, 1, 0.5, -0.3); if (![...f.ch, ...f.v].every(Number.isFinite)) fine = false; }
  }
  check('sevinç hemen gelir ama sıçramaz', late > 0.08 && late < 0.35 && jump < 0.2, `yüzde 80'i en geç ${(late * 1000).toFixed(0)} ms içinde, karede en çok ${jump.toFixed(2)}`); check('sıfır ve uzun karelerde de geçerli', fine);
  const goal = faces.map((_, i) => { const f = new Face(i / 24); for (let k = 0; k < 40; k++) f.update(DT, 'joy', 0.3, 0, 0); return f; }), kinds = new Set(goal.map((f) => LOOKS.joy.map((L, k) => [far(L.v, f.ch), k]).sort((a, b) => a[0] - b[0])[0][1])).size; check('golde herkes aynı gülmez', kinds >= 4, `24 oyuncuda ${kinds} ayrı sevinç`);
}
{
  let n = 0, long = 0, short = 9, on = 0, half = true; for (let s = 0; s < 12; s++) { const f = new Face(s / 12); on = 0; for (let t = 0; t < 60; t += DT) { f.update(DT, 'calm', 0.3, 0.05, 0); if (f.ch[AT.lid] > 0.25) on += DT; else if (on) { n++; long = Math.max(long, on); short = Math.min(short, on); on = 0; } } if (![...f.ch].some(Boolean)) half = false; } n /= 12; check('gözler insan gibi kırpılır', half && n > 12 && n < 30 && short > 0.05 && long < 0.35, `dakikada ${n.toFixed(0)}, ${(short * 1000).toFixed(0)}–${(long * 1000).toFixed(0)} ms`);
  // actors.ts asks twice per frame during a close-up, first for the ball and then for the lens
  const f = new Face(0.4) as any; for (let i = 0; i < 60; i++) f.update(DT, 'calm', 0.3, -0.4, -0.25); const t0 = f.t; let off = 0; for (let i = 0; i < 90; i++) { f.update(DT, 'stare', 0.3, -0.4, -0.25); f.update(DT, 'stare', 0.5, 0.08, 0.05); if (i > 20) off = Math.max(off, Math.hypot(f.ch[AT.gx] - 0.08, f.ch[AT.gy] - 0.05)); } check('yakın planda bakış merceği bulur', off < 0.03 && f.t - t0 < 1.6, `en çok ${(off * 57.3).toFixed(1)}° sapma, ${(f.t - t0).toFixed(2)} sn'de 1.50 sn'lik zaman`);
  const { Body, newCue } = await import('../src/player/body.ts'), chin = (nod: number, tilt: number) => { const p = man(2), b = new Body(p), C = newCue(); C.look.set(0, 1.7, 10); p.show(shape({ nod, tilt })); for (let i = 0; i < 60; i++) b.update(DT, C, i * DT); const q = p.rig.wq[p.rig.idx.head]; return [new THREE.Vector3(0, 0, 1).applyQuaternion(q).y, new THREE.Vector3(0, 1, 0).applyQuaternion(q).x].map((x) => Math.asin(x) * 57.3); }, up = chin(-0.8, 0), down = chin(0.8, 0), left = chin(0, 0.8), right = chin(0, -0.8);
  check('baş duyguyla eğilir', up[0] - down[0] > 15 && left[1] - right[1] > 8, `öne arkaya ${(up[0] - down[0]).toFixed(0)}°, yana ${(left[1] - right[1]).toFixed(0)}°`);
  const all = Array.from({ length: 25 }, (_, i) => new Face(i / 25)), s = performance.now(); for (let i = 0; i < 2000; i++) for (const x of all) x.update(DT, i % 200 < 100 ? 'run' : 'joy', 0.7, 0.1, 0); const us = ((performance.now() - s) * 1000) / 2000; check('25 yüzün işlemci yükü küçüktür', us < 400, `karede ${us.toFixed(0)} µs`);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi doğru'); if (bad) process.exitCode = 1;
