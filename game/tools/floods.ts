// node tools/floods.ts - the turf as the match camera has it, without a browser: its grain is fine, neither a woollen rug nor flat paint, a low sun models it without embossing it, nothing flickers while the lens moves, whoever stands on it throws a shadow one can see, and by day that shadow stays as it was
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assemble, compile } from './glsl.ts';

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); };
registerHooks({ load(url, ctx, next) {
  if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx); return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
const { Daylight, TIMES } = await import('../src/render/daylight.ts'), { Pitch } = await import('../src/render/pitch.ts');
type Time = (typeof TIMES)[number]; type V3 = [number, number, number];
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length, sd = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))) / m; }, lum = (c: number[]) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;

// ---- the ground of the best quality with its shadows
const NUMS: Record<string, number> = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1, NUM_DIR_LIGHT_SHADOWS: 4 }, C = THREE.ShaderChunk as any; for (const k of 'NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ')) NUMS[k] = 0;
const FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; vec4 linearToOutputTexel(vec4 v){ return v; }\nfloat held(sampler2DShadow t, vec3 p){ return 1.; }\n', ENV = { USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '', OPAQUE: '', USE_SHADOWMAP: '', SHADOWMAP_TYPE_PCF: '' };
const scene = new THREE.Scene(), sun = new Daylight(scene, 'high'), dome = scene.children.find((o) => (o as any).isHemisphereLight) as THREE.HemisphereLight, pitch = new Pitch(); await pitch.init(scene, 'high');
const mat = pitch.mesh.material as THREE.Material, s: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; mat.onBeforeCompile(s, null as any);
const f = compile(assemble(FRAG + s.fragmentShader, C, NUMS).replace(/\btexture(?=\(\s*shadowMap,)/g, 'held'), { ...ENV, ...mat.defines });

// ---- the noise as a graphics card filters it, or everything would look sharper from afar than it is: mipmaps, chosen by how far apart the pixels of a quad read
const mips = [Float32Array.from((pitch.u.uNoise.value!.image as { data: Uint8Array }).data, (v) => v / 255)];
for (let n = 128; n >= 1; n /= 2) { const a = mips[mips.length - 1], b = new Float32Array(n * n * 4); for (let i = 0; i < b.length; i++) { const c = i % 4, x = (i >> 2) % n, y = Math.floor((i >> 2) / n), o = (y * 4 * n + x * 2) * 4 + c; b[i] = (a[o] + a[o + 4] + a[o + 8 * n] + a[o + 8 * n + 4]) / 4; } mips.push(b); }
const tap = (l: number, [u, v]: number[]) => { const n = 256 >> l, x = u * n - 0.5, y = v * n - 0.5, i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j, at = (a: number, b: number, c: number) => mips[l][((b & (n - 1)) * n + (a & (n - 1))) * 4 + c]; return [0, 1, 2, 3].map((c) => (at(i, j, c) * (1 - p) + at(i + 1, j, c) * p) * (1 - q) + (at(i, j + 1, c) * (1 - p) + at(i + 1, j + 1, c) * p) * q); };
let calls = 0; const notes: number[][][] = [[], [], [], []];
/** two lawns nobody wants, to see whether the measure below knows them: every noise twice as strong, or all of it washed out to what is metres wide */
let flaw: 'none' | 'rug' | 'paint' = 'none';
const noise = (uv: number[], lod?: number) => (flaw === 'rug' ? sample(uv, lod).map((v) => 0.5 + (v - 0.5) * 2) : sample(uv, lod)), sample = (uv: number[], lod?: number) => {
  const i = calls++; if (f.quad.rec) notes[f.quad.k][i] = uv; if (f.quad.rec || lod !== undefined) return tap(0, uv); const [o, x, y] = notes.map((n) => n[i]), X = [x[0] - o[0], x[1] - o[1]], Y = [y[0] - o[0], y[1] - o[1]], a = Math.hypot(...X) * 256, b = Math.hypot(...Y) * 256;
  const long = Math.max(a, b), short = Math.max(Math.min(a, b), long / 4, 1e-6), l = Math.min(6.99, Math.max(0, Math.log2(short)) + (flaw === 'paint' ? 5 : 0)), L = Math.floor(l), n = Math.ceil(long / short), way = a > b ? X : Y, all = Array.from({ length: n }, (_, k) => { const e = (k + 0.5) / n - 0.5, q = [uv[0] + way[0] * e, uv[1] + way[1] * e], A = tap(L, q), B = tap(L + 1, q); return A.map((v, c) => v + (B[c] - v) * (l - L)); }); return [0, 1, 2, 3].map((c) => mean(all.map((v) => v[c])));      // as fine as its short side, along the long one up to four looks: anisotropy 4
};

// ---- the camera of open play, follow.ts: 0 = near, 1 = medium, 2 = wide
const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 900), aim = (eye: V3, to: V3) => { cam.position.set(...eye); cam.lookAt(...to); cam.updateMatrixWorld(); light(); };
const play = (x: number, z: number, wide: number) => { const D = 16 * (1 + wide * 0.4 + wide * wide * 0.09), t = 0.355 + wide * 0.055; aim([x, 0.9 + Math.sin(t) * D, z + Math.cos(t) * D], [x, 0.9, z]); };
/** which lamps somebody hides from the turf */
let hidden: number[] = [], hour: Time = 'night';
/** a clear sky as World.relight() sets it */
function light() {
  sun.set(hour, 0); const L = sun.look, V = cam.matrixWorldInverse, turn = (v: THREE.Vector3) => v.clone().transformDirection(V).toArray(), k = (c: THREE.Color, i: number) => c.toArray().map((v) => v * i), up = turn(new THREE.Vector3(0, 1, 0)), sky = [0, 1, 2].map((c) => L.env * (0.13 + 1.5 * L.amb[c]));
  const u = { ...pitch.u, uDay: { value: L.bands }, uDim: { value: 1 - L.lamp }, uBack: { value: L.back }, uBall: { value: [0, -9, 0] } }, all: Record<string, any> = { viewMatrix: [...V.elements], cameraPosition: cam.position.toArray(), isOrthographic: false, diffuse: [1, 1, 1], emissive: [0, 0, 0], roughness: 1, metalness: 0, opacity: 1, ambientLightColor: [0, 0, 0], receiveShadow: true, vNormal: up, dfgLUT: () => [0.9, 0.02, 0, 1], directionalLights: sun.lights.map((d) => ({ direction: turn(d.userData.dir), color: k(d.color, d.intensity) })), hemisphereLights: [{ direction: up, skyColor: k(dome.color, dome.intensity), groundColor: k(dome.groundColor, dome.intensity) }], directionalLightShadows: sun.lights.map((d) => ({ shadowIntensity: d.shadow.intensity, shadowBias: 0, shadowNormalBias: 0, shadowRadius: 1, shadowMapSize: [2048, 2048] })), directionalShadowMap: [0, 0, 0, 0], vDirectionalShadowCoord: [0, 1, 2, 3].map((i) => [i, 0, 0, 1]) };
  const TEX: Record<string, unknown> = { uNoise: noise, uAlb: () => [0.08, 0.22, 0.03, 1], uNrm: () => [0.5, 0.5, 1, 1], uMark: () => [0, 0, 0, 0] }; for (const [n, { value: v }] of Object.entries(u) as [string, any][]) all[n] = TEX[n] ?? (n === 'uShade' ? [[...v.slice(0, 3)], [...v.slice(3)]] : v?.toArray ? v.toArray() : v);
  for (const { n, q } of f.io) if (n in all && q !== 'gl') f.set(n, all[n]); f.stub('getIBLIrradiance', () => sky); f.stub('getIBLRadiance', () => sky.map((v) => v / 2)); f.stub('getShadow', (_m: unknown, _s: unknown, dark: number, _b: number, _r: number, c: number[]) => (hidden.includes(c[0]) ? 1 - dark : 1));
}
/** the light in one pixel of a picture with that many lines; (u, v) = where it is on the lens, -1..1 */
function pixel(u: number, v: number, lines = 1080) {
  const run = (k: number) => { const p = new THREE.Vector3(u + ((k & 1) * 1.125) / lines, v - ((k >> 1) * 2) / lines, 0.5).unproject(cam).sub(cam.position); p.multiplyScalar(-cam.position.y / p.y).add(cam.position); f.quad.k = k; f.set('vW', p.toArray()); f.set('vViewPosition', p.applyMatrix4(cam.matrixWorldInverse).negate().toArray()); calls = 0; f.run(); };
  f.quad.rec = true; for (let k = 0; k < 4; k++) run(k); f.quad.rec = false; run(0); return f.get('gl_FragColor').slice(0, 3) as number[];
}
/** the light that comes from (x, z), one pixel of a picture of 1080 lines */
function look(x: number, z: number) { const n = new THREE.Vector3(x, 0, z).project(cam); return lum(pixel(n.x, n.y)); }
/** what the eye gets of it behind the grading of post.ts, 0..255 */
const grade = compile('uniform sampler2D inputBuffer; uniform float aspect; uniform vec4 src; uniform vec2 at;\n' + /const GRADE = [^`]*`([\s\S]*?)`;/.exec(readFileSync(new URL('../src/render/post.ts', import.meta.url), 'utf8'))![1] + '\nvoid main(){ vec4 o; mainImage(src, at, o); gl_FragColor = o; }');
const seen = (lin: number[]) => { for (const [k, v] of Object.entries({ src: [...lin, 1], at: [0.5, 0.5], aspect: 1.78, uExpo: 1.14, uSat: 1.12, uCon: 0.34, uCen: [0.5, 0.5] })) grade.set(k, v); grade.set('gl_FragCoord', [400, 300, 0, 1]); grade.run(); return (grade.get('gl_FragColor').slice(0, 3) as number[]).map((v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
/** How rough the turf looks around (x, z): a cut of n by n pixels out of a picture of 604 lines, and how far a pixel of it is from the mean of the 15 by 15 around it, in steps of 0..255. Bands and wide patches do not count, they are in both */
function rough(x: number, z: number, n = 32, box = 15, lines = 604) {
  const m = new THREE.Vector3(x, 0, z).project(cam), y = Array.from({ length: n * n }, (_, i) => lum(seen(pixel(m.x + (((i % n) - n / 2) * 1.125) / lines, m.y - ((Math.floor(i / n) - n / 2) * 2) / lines, lines)))), w = n - box + 1, h = box >> 1;
  return Math.sqrt(mean(Array.from({ length: w * w }, (_, i) => { const at = Math.floor(i / w) * n + (i % w); return (y[at + h * n + h] - mean(Array.from({ length: box * box }, (_, j) => y[at + Math.floor(j / box) * n + (j % box)]))) ** 2; })));
}
/** the middle of a band where the evening is gold, of one where it belongs to the lamps, and of one at night */
const SPOTS: [Time, number][] = [['evening', 11.1], ['evening', -27.8], ['night', 11.1]];

console.log('\n1. DOKU');
{
  const grain = (x: number) => sd(Array.from({ length: 300 }, (_, i) => look(x - 0.8 + (i % 20) * 0.08, Math.floor(i / 20) * 0.17 - 1.3))), zooms = [0, 1, 2];
  // The leaves of the tile are one plain green here, the noise of the shader is all there is: a picture of the game has a little more of it. From FLAT to RUG is where the calm lawn lies; tufts of a quarter up and down, as they once were, are beyond it
  const FLAT = 1.6, RUG = 4.2, fine = (t: Time, x: number, wide: number) => { hour = t; play(x, 1, wide); return rough(x, 1); }, txt = (a: number[]) => a.map((v) => v.toFixed(1)).join('/');
  const day = zooms.map((wide) => [11.1, 16.7].map((x) => fine('day', x, wide))); check('gündüz çimin ince dokusu var, ama halı değil', Math.min(...day.flat()) > FLAT && Math.max(...day.flat()) < RUG, 'açık/koyu şerit, 255 basamakta ' + day.map((r, i) => `${['yakın', 'orta', 'geniş'][i]} ${txt(r)}`).join(', '));
  const late = SPOTS.map(([t, x]) => fine(t, x, 1)); check('akşam güneşinde, projektörde ve gece de öyle', Math.min(...late) > FLAT / 2 && Math.max(...late) < RUG, txt(late));      // where it is darker the same grain is fewer steps
  flaw = 'rug'; const rug = fine('day', 11.1, 1); flaw = 'paint'; const paint = fine('day', 11.1, 1); flaw = 'none'; check('ölçü kaba halıyı da bulanık boyayı da yakalar', rug > RUG && paint < FLAT, `${rug.toFixed(1)} ve ${paint.toFixed(1)}`);
  hour = 'evening'; const side = zooms.map((wide) => { play(11.1, 1, wide); const open = grain(11.1); hidden = [0]; const shade = grain(11.1); hidden = []; return open / shade; }); check('alçak güneş tutamları yandan belli eder ama kabartma yapmaz', Math.min(...side) > 1.02 && Math.max(...side) < 1.2, side.map((v) => v.toFixed(2)).join(' / '));
  // the lens stays, a point of the turf is read a quarter of a pixel further each time: that much a slow pan changes it
  const calm = SPOTS.flatMap(([t, x]) => [0, -30].map((z) => { hour = t; play(x, 1, 2); const px = (cam.position.distanceTo(new THREE.Vector3(x, 0, z)) * 2 * Math.tan(Math.PI / 9)) / 1080; return mean(Array.from({ length: 24 }, (_, i) => sd([0, 1, 2, 3].map((k) => look(x + ((i * 0.37) % 2) - 1 + (k * px) / 4, z + ((i * 0.61) % 2) - 1))))); })); check('kamera kayarken pırıldamaz, uzak çizgide de', Math.max(...calm) < 0.02, `bir piksel içinde en çok yüzde ${(100 * Math.max(...calm)).toFixed(1)}`);
}

console.log('\n2. GÖLGE');
{
  /** how much of its light the turf keeps where these lamps are hidden: from the match camera and from close by */
  const kept = (t: Time, x: number, lamps: number[]) => { const spots = Array.from({ length: 8 }, (_, i) => [x + (i % 4) * 0.2, (i >> 2) * 0.3]), all = () => mean(spots.map(([a, b]) => look(a, b))); hour = t; return [() => play(x, 1, 1), () => aim([x, 2, 3.4], [x, 0, 0])].map((go) => { hidden = []; go(); const open = all(); hidden = lamps; const dark = all(); hidden = []; return dark / open; }); }, txt = (p: number[]) => `ışığın yüzde ${p.map((v) => (100 * v).toFixed(0)).join(' / ')}'i kalır`;
  const one = kept('night', 11.1, [0]), feet = kept('night', 11.1, [0, 1, 2, 3]), lamp = kept('evening', -27.8, [1]), day = kept('day', 11.1, [0]);
  check('gece tek projektörün gölgesi maç kamerasından da okunur', one[0] < 0.75 && one[0] < 0.92 * one[1], `maç / yakın: ${txt(one)}`); check('dördünün kesiştiği ayak dibi en koyu, ama kör değil', feet[0] < 0.6 * one[0] && feet[0] > 0.15, txt(feet));
  check('akşam güneşin ulaşmadığı uçta herkesin belirgin bir gölgesi var', lamp[0] < 0.68, txt(lamp)); check('gündüz gölgesi iki kamerada da aynı', Math.abs(day[0] / day[1] - 1) < 0.06, txt(day));
  hour = 'evening'; light(); check('akşam yine iki gölge haritası çizilir', sun.lights.filter((l) => l.castShadow && l.shadow.autoUpdate).length === 2);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi doğru'); if (bad) process.exitCode = 1;
