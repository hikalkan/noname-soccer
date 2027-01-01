// node tools/daylight.ts - day, evening and night without a browser: every shader of the stadium compiles and runs, the night is the old night, the roof lays its shadow where the real roof is, ball and lines can be read at any hour in any weather, and the clock changes without a new shader
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assemble, compile, type Program } from './glsl.ts';

{ let s = 11; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; }
let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); };
const ROOT = fileURLToPath(new URL('..', import.meta.url)), G = globalThis as any;
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (/\/src\/.*\.json$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8') };
  if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx); return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
{ const pen: any = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 700 }) : () => {}), set: () => true }); G.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) }; }
THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
G.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { airU, askedTime, Daylight, LOOKS, ROOF, SKY, skyU, TIMES } = await import('../src/render/daylight.ts'), { Pitch } = await import('../src/render/pitch.ts'), { SD, Stadium } = await import('../src/render/stadium.ts'), { Crowd } = await import('../src/render/crowd.ts'), { Fx } = await import('../src/render/fx.ts'), { TEAMS } = await import('../src/player/kit.ts'), { F } = await import('../src/game/field.ts');
type Time = (typeof TIMES)[number]; type Sky = 0 | 1 | 2;
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length), lum = (c: ArrayLike<number>) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, mix = (a: number, b: number, t: number) => a + (b - a) * t, NAME: Record<Time, string> = { day: 'gündüz', evening: 'akşam', night: 'gece' }, SKIES = ['açık', 'yağmur', 'kar'];

console.log('\n1. GÖLGELENDİRİCİLER');
const C = THREE.ShaderChunk as any, NUMS: Record<string, number> = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }; for (const k of 'NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ')) NUMS[k] = 0;
const VERT = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; varying float ptSize;\n', FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; uniform vec2 ptCoord; vec4 linearToOutputTexel(vec4 v){ return v; }\n', ENV = { USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '', OPAQUE: '' };
interface Pair { v: Program; f: Program }
function build(mat: THREE.Material, defs: Record<string, string> = {}, nums = {}): Pair {
  const own = mat as THREE.ShaderMaterial, s: any = own.isShaderMaterial ? own : { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }, d = { ...(own.isShaderMaterial ? {} : ENV), ...mat.defines, ...(mat.vertexColors ? { USE_COLOR: '' } : {}), ...defs }, N = { ...NUMS, ...nums }; if (!own.isShaderMaterial) mat.onBeforeCompile(s, null as any);
  const vs = s.vertexShader.replaceAll('gl_PointSize', 'ptSize'), free = ['vec3 position', 'vec3 normal', 'vec2 uv', ...(own.isShaderMaterial ? ['vec3 color', 'mat4 instanceMatrix'] : [])].filter((a) => !new RegExp(`attribute[^;]*\\b${a.split(' ')[1]}\\b`).test(vs)).map((a) => `attribute ${a};`).join(' ');
  const fs = s.fragmentShader.replaceAll('gl_PointCoord', 'ptCoord').replaceAll('textureGrad(', 'graded('), extra = fs.includes('graded(') ? 'vec4 graded(sampler2D t, vec2 p, vec2 a, vec2 b){ return texture2D(t, p); }\n' : '';      // the small compiler has no textureGrad
  return { v: compile(assemble(VERT + free + '\n' + vs, C, N), d, 'vertex'), f: compile((d.USE_SHADOWMAP === '' ? 'float held(sampler2DShadow t, vec3 p){ return 1.; }\n' : '') + assemble(FRAG + extra + fs, C, N).replace(/\btexture(?=\(\s*shadowMap,)/g, 'held'), d) };      // nor can it compare depths
}
const tries = <T>(name: string, f: () => T): T => { try { const r = f(); check(name, true); return r; } catch (e: any) { check(name, false, e.message); process.exit(1); } };
const scene = new THREE.Scene(), sun = new Daylight(scene, 'high'), pitch = new Pitch(), stadium = new Stadium(), crowd = new Crowd(); await pitch.init(scene, 'high'); await stadium.init(scene); crowd.build(scene, TEAMS[0].kit, TEAMS[1].kit, 1); new Fx(scene, 'high');
const hall: Record<string, Pair> = {}, mats = new Map<THREE.Material, string>(); scene.traverse((o: any) => { if (o.material && !mats.has(o.material)) mats.set(o.material, o.type); });
tries(`sahnedeki ${mats.size} malzemenin hepsi derlenir`, () => { for (const m of mats.keys()) build(m, (m as any).isShaderMaterial ? {} : m.side === THREE.DoubleSide ? { DOUBLE_SIDED: '' } : {}); });
{ const names = ['bowl', 'glass', 'ribbon', 'roof', 'steel', 'dark']; names.forEach((n, i) => { hall[n] = build((stadium.group.children[i] as THREE.Mesh).material as THREE.Material); }); }
const ground = build(pitch.mesh.material as THREE.Material).f, white = build(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 })).f, dome = compile(assemble(FRAG + SKY.fragment, C, {}));
tries('gölge haritalarıyla da derlenir, en alt ve en üst kalitede', () => { for (const n of [1, 2, 4]) build(pitch.mesh.material as THREE.Material, { USE_SHADOWMAP: '', SHADOWMAP_TYPE_PCF: '' }, { NUM_DIR_LIGHT_SHADOWS: n }); });
{
  const parts = C.lights_fragment_begin.split('sunlight('), first = assemble('#include <lights_fragment_begin>', C, NUMS).match(/#if (\d) == 0\s+directLight\.color \*= sunlight/g) ?? []; check('çatı three.js ışığına tam bir yerden girer', parts.length === 2 && first.length === 4, `${first.length} ışıktan yalnız ilki kesilir`);
  const u = THREE.UniformsUtils.clone(THREE.ShaderLib.physical.uniforms) as any; check('kopyalanan malzeme de aynı güneşi görür', u.uShade?.value === airU.uShade.value);
}
const grade = compile('uniform sampler2D inputBuffer; uniform float aspect; uniform vec4 src; uniform vec2 at;\n' + /const GRADE = [^`]*`([\s\S]*?)`;/.exec(readFileSync(new URL('../src/render/post.ts', import.meta.url), 'utf8'))![1] + '\nvoid main(){ vec4 o; mainImage(src, at, o); gl_FragColor = o; }');
/** what the eye gets, 0..255 */
const seen = (lin: number[]) => { for (const [k, v] of Object.entries({ src: [...lin, 1], at: [0.5, 0.5], aspect: 1.78, uExpo: 1.14, uSat: 1.12, uCon: 0.34, uCen: [0.5, 0.5] })) grade.set(k, v); grade.set('gl_FragCoord', [400, 300, 0, 1]); grade.run(); return (grade.get('gl_FragColor').slice(0, 3) as number[]).map((v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };

/** hands the uniforms of the game to a program */
const plain = (v: any, t: string) => { const m = /^vec(\d)\[(\d+)\]$/.exec(t); return m && !Array.isArray(v) ? Array.from({ length: +m[2] }, (_, i) => [...v.slice(i * +m[1], (i + 1) * +m[1])]) : v?.toArray ? v.toArray() : v; }, feed = (p: Program, u: Record<string, any>) => { for (const { n, q, t } of p.io) if (q === 'uniform' && n in u) p.set(n, plain(u[n]?.value ?? u[n], t)); };
/** a clock and a sky as World.relight() sets them */
const set = (t: Time, w: Sky) => { sun.set(t, w); const L = sun.look, u = pitch.u; u.uDay.value = L.bands; u.uDim.value = 1 - L.lamp; u.uBack.value = L.back; u.uWet.value = w === 1 ? 1 : 0.35; u.uSnow.value = w === 2 ? 1 : 0; feed(dome, { ...airU, ...skyU, uTime: 20, uDisc: 0 }); for (const k in hall) feed(hall[k].f, { ...airU, uPow: 1, uTime: 20, cameraPosition: [0, 3, 0], uTeam: [0.6, 0, 0.02] }); return L; };
const heaven = (d: number[]): number[] => { dome.set('vD', d); dome.run(); return dome.get('gl_FragColor').slice(0, 3); };

console.log('\n2. GÜNEŞ VE ÇATI');
{
  const P = (stadium.group.children[3] as THREE.Mesh).geometry.attributes.position, d = (x: number, z: number) => { const q = [Math.abs(x) - ROOF.X, Math.abs(z) - ROOF.Z]; return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0)) + Math.min(Math.max(q[0], q[1]), 0) - ROOF.R; }; let rim = 99, low = 99; for (let i = 0; i < P.count; i++) { const e = d(P.getX(i), P.getZ(i)); rim = Math.min(rim, e); if (e < 1.5) low = Math.min(low, P.getY(i)); }
  check('gölgenin kenarı gerçek çatının kenarı', Math.abs(rim) < 1.6 && Math.abs(low - ROOF.Y) < 2, `çatı ${rim.toFixed(2)} m yanında başlar, ${low.toFixed(1)} m yükseklikte`); check('lambalar da aynı delikte asılı', SD.lamps.every((l) => Math.abs(d(l[0], l[2])) < 0.05 && l[1] === ROOF.Y));
}
const shade = (t: Time) => { set(t, 0); feed(ground, airU); const f = ground.fn('sunlight'), g: { x: number; z: number; s: number }[] = []; for (let x = -49.5; x < 50; x++) for (let z = -31.5; z < 32; z++) g.push({ x, z, s: f([x, 0, z]) }); return g; };
{
  const a = shade('day'), dark = a.filter((p) => p.s < 0.5), part = dark.length / a.length, goals = a.filter((p) => Math.abs(p.x) > 44 && Math.abs(p.z) < 9); check('gündüz: çatının gölgesi yakın çizgi boyunca belirgin bir şerit', part > 0.08 && part < 0.25 && dark.every((p) => p.z > 12 || p.x < -40) && a.filter((p) => p.z === 31.5 && Math.abs(p.x) < 48).every((p) => p.s < 0.5), `sahanın yüzde ${(100 * part).toFixed(0)}'i gölgede`); check('gündüz iki kale de güneşte', goals.every((p) => p.s > 0.95));
  const b = shade('evening'), gold = b.filter((p) => p.s > 0.5).length / b.length; check('akşam: bir uç altın rengi, öbür uç projektörlerin', gold > 0.3 && gold < 0.6 && b.filter((p) => p.x > 44 && Math.abs(p.z) < 9).every((p) => p.s > 0.9) && b.filter((p) => p.x < -30).every((p) => p.s < 0.1), `sahanın yüzde ${(100 * gold).toFixed(0)}'i güneşte`);
  const long = (['day', 'evening'] as const).map((t) => { set(t, 0); const s = airU.uShade.value; return (1.8 * Math.hypot(s[0], s[2])) / s[1]; }); check('gölgeler akşam uzar', long[0] < 2 && long[1] > 3 && long[1] < 5, `1,80'lik adamın gölgesi ${long.map((l) => l.toFixed(1)).join(' ve ')} m`);
  const f = ground.fn('sunlight'); set('day', 0); feed(ground, airU); const up = f([0, 0, 25]) < 0.1 && f([0, 9, 25]) > 0.9; let step = 0; for (let z = 10; z < 32; z += 0.05) step = Math.max(step, Math.abs(f([0, 0, z]) - f([0, 0, z + 0.05]))); check('yükselen top gölgeden çıkar, kenar yumuşak ama net', up && step > 0.03 && step < 0.12, `5 cm'de en çok ${step.toFixed(2)}`);
  check('gökteki güneş ışığın geldiği yerde', (['day', 'evening'] as const).every((t) => { set(t, 0); const s = [...airU.uShade.value.slice(0, 3)], l = sun.lights[0]; feed(dome, { uDisc: 1 }); const hot = lum(heaven(s)), off = lum(heaven([-s[0], s[1], -s[2]])); return hot > 8 && off < 2 && l.position.clone().sub(l.target.position).normalize().distanceTo(new THREE.Vector3(...s)) < 1e-5; }));
  // the stands across from the sun are lit, those below its side of the roof are not
  const st = hall.bowl.f.fn('sunlight'); set('day', 0); const far = st([0, 9, -55]), near = st([0, 9, 55]); set('evening', 0); const right = hall.bowl.f.fn('sunlight')([75, 16, 5]), left = hall.bowl.f.fn('sunlight')([-75, 16, 5]); check('güneşin karşısındaki tribün ışıldar, altındaki gölgede', far > 0.9 && near < 0.1 && right > 0.9 && left < 0.1);
}

console.log('\n3. GÖK, SAHA VE TOP');
/** all the light that falls on the middle of the pitch from the sky, the stands and the lamps, direction by direction: what the reflection map is baked from */
const around = () => { const l: { d: THREE.Vector3; w: number; c: number[] }[] = [], n = 700, day = hall.bowl.f.fn('daylight'), L = sun.look; for (let i = 0; i < n; i++) {
  const y = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), t = y > 0.02 ? ROOF.Y / y : 1e4, q = [Math.abs(d.x * t) - ROOF.X, Math.abs(d.z * t) - ROOF.Z], open = Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0)) + Math.min(Math.max(q[0], q[1]), 0) < ROOF.R;
  let c: number[]; if (y <= 0) c = [0.09, 0.2, 0.06].map((v) => v * (lum(L.amb) * 0.7 + (L.sun ? 0.5 : 0) + 0.4 * L.flood)); else if (open) c = heaven(d.toArray()); else { const D = 66 / Math.max(0.3, r), p = [d.x * D, Math.min(30, y * D), d.z * D], g = day(p, [-d.x, 0.5, -d.z]); c = g.map((v: number) => v * 0.16 + 0.05 * L.flood); }
  l.push({ d, w: (4 * Math.PI) / n, c }); }
  for (const [x, y, z] of SD.lamps) { const p = new THREE.Vector3(x, y, z), D = p.length(); l.push({ d: p.normalize(), w: (4.6 * 1.9) / D ** 2, c: [17, 18.5, 21].map((v) => v * 0.42 * L.lamp) }); } return l; };
const cam = new THREE.PerspectiveCamera(28, 16 / 9, 0.1, 900); cam.position.set(0, 14, 33); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); const VIEW = cam.matrixWorldInverse, turn = (v: THREE.Vector3) => v.clone().transformDirection(VIEW).toArray();
/** light the way three.js hands it over */
function light(f: Program, sky: ReturnType<typeof around>) {
  const D = sun.look, dome = scene.children.find((o) => (o as any).isHemisphereLight) as THREE.HemisphereLight, k = (c: THREE.Color, i: number) => c.toArray().map((v) => v * i), from = (n: number[]) => { const N = new THREE.Vector3(...n).transformDirection(cam.matrixWorld), s = [0, 0, 0]; for (const { d, w, c } of sky) { const a = Math.max(0, d.dot(N)) * w; for (let i = 0; i < 3; i++) s[i] += c[i] * a; } return s.map((v) => v * D.env); };
  feed(f, { ...airU, viewMatrix: [...VIEW.elements], cameraPosition: cam.position.toArray(), isOrthographic: false, diffuse: [1, 1, 1], emissive: [0, 0, 0], roughness: 1, metalness: 0, opacity: 1, ambientLightColor: [0, 0, 0], receiveShadow: true });
  f.set('directionalLights', sun.lights.map((l) => ({ direction: turn(l.userData.dir), color: k(l.color, l.intensity) }))); f.set('hemisphereLights', [{ direction: turn(new THREE.Vector3(0, 1, 0)), skyColor: k(dome.color, dome.intensity), groundColor: k(dome.groundColor, dome.intensity) }]); f.set('dfgLUT', () => [0.9, 0.02, 0, 1]);
  const memo = new Map<string, number[]>(), irr = (n: number[]) => { const key = n.map((v) => v.toFixed(2)).join(); let r = memo.get(key); if (!r) memo.set(key, (r = from(n))); return r; }; f.stub('getIBLIrradiance', irr); f.stub('getIBLRadiance', (_: number[], n: number[]) => irr(n).map((v) => v / Math.PI));
}
const tile = (pitch.u.uNoise.value!.image as { data: Uint8Array }).data, noise = (uv: number[]) => { const x = uv[0] * 256 - 0.5, y = uv[1] * 256 - 0.5, i = Math.floor(x), j = Math.floor(y), at = (a: number, b: number, c: number) => tile[(((b % 256) + 256) % 256 * 256 + (((a % 256) + 256) % 256)) * 4 + c] / 255; return [0, 1, 2, 3].map((c) => mix(mix(at(i, j, c), at(i + 1, j, c), x - i), mix(at(i, j + 1, c), at(i + 1, j + 1, c), x - i), y - j)); };
const lawn = (x: number, z: number) => {
  const f = ground, Q = f.quad; feed(f, Object.fromEntries(Object.entries(pitch.u).filter(([k]) => !['uAlb', 'uNrm', 'uMark', 'uNoise', 'uBall'].includes(k)))); f.set('uBall', [0, -9, 0]); f.set('uAlb', () => [0.08, 0.22, 0.03, 1]); f.set('uNrm', () => [0.5, 0.5, 1, 1]); f.set('uNoise', noise); f.set('uMark', () => [0, 0, 0, 0]); f.set('vNormal', turn(new THREE.Vector3(0, 1, 0)));
  const run = (k: number) => { const p = new THREE.Vector3(x + (k & 1) * 0.03, 0, z - (k >> 1) * 0.07); Q.k = k; f.set('vW', p.toArray()); f.set('vViewPosition', p.applyMatrix4(VIEW).negate().toArray()); f.run(); }; Q.rec = true; for (let k = 0; k < 4; k++) run(k); Q.rec = false; run(0); return f.get('gl_FragColor').slice(0, 3) as number[];
};
/** a painted ball of this colour at x, z as the camera has it: mean over the half that faces it */
const ball = (x: number, z: number, colour = '#e6e7e9') => { const l: number[][] = [], c = new THREE.Color(colour).toArray(), E = cam.position.clone().sub(new THREE.Vector3(x, 0.125, z)).normalize(), u = new THREE.Vector3(1, 0, 0).cross(E).negate().normalize(), r = u.clone().cross(E); for (let i = 0; i < 26; i++) { const q = Math.sqrt((i + 0.5) / 26) * 0.97, a = i * 2.39996, n = r.clone().multiplyScalar(q * Math.cos(a)).addScaledVector(u, q * Math.sin(a)).addScaledVector(E, Math.sqrt(1 - q * q)), p = new THREE.Vector3(x, 0.125, z).addScaledVector(n, 0.125).applyMatrix4(VIEW).negate().toArray(); white.set('diffuse', c); white.set('vNormal', turn(n)); white.set('vViewPosition', p); white.run(); l.push(white.get('gl_FragColor').slice(0, 3)); } return [0, 1, 2].map((k) => mean(l.map((v) => v[k]))); };
const patch = (x: number, z: number) => { const l = Array.from({ length: 12 }, () => lawn(x + (Math.random() - 0.5) * 2, z + (Math.random() - 0.5) * 2)); return [0, 1, 2].map((k) => mean(l.map((v) => v[k]))); };
interface Row { t: Time; w: Sky; lit: number[]; dim: number[]; k: number; ball: number[]; ballDim: number[]; line: number[]; sky: number[] }
const T: Row[] = [], txt = (c: number[]) => c.map((v) => v.toFixed(0).padStart(3)).join(' ');
for (const t of TIMES) for (const w of [0, 1, 2] as Sky[]) {
  set(t, w); const sky = around(); light(ground, sky); light(white, sky); const spot: [number, number] = t === 'evening' ? [11.1, 0] : [0, 0], cold: [number, number] = t === 'evening' ? [-22.2, 0] : [0, 27.5], bands = [0, 11.1, 22.2].map((x) => lum(patch(x, -3))), others = [5.55, 16.65, 27.75].map((x) => lum(patch(x, -3)));
  const cloth = w === 2 ? '#ff7d1e' : undefined, up = sky.filter((s) => s.d.y > 0.7 && s.w > 0.01); T.push({ t, w, lit: patch(...spot), dim: patch(...cold), k: Math.max(mean(bands) / mean(others), mean(others) / mean(bands)), ball: ball(...spot, cloth), ballDim: ball(...cold, cloth), line: lawn(0, -7), sky: [0, 1, 2].map((i) => mean(up.map((s) => s.c[i]))) });
  const r = T[T.length - 1]; console.log(`    ${(NAME[t] + ' ' + SKIES[w]).padEnd(14)} çim ${txt(seen(r.lit))} | gölgede ${txt(seen(r.dim))} | bant ${r.k.toFixed(2)} | top ${txt(seen(r.ball))} | gölgede ${txt(seen(r.ballDim))} | çizgi ${txt(seen(r.line))} | gök ${txt(seen(r.sky))} | ışık ${(lum(r.lit) / 0.17).toFixed(2)}`);
}
{
  const at = (t: Time, w: Sky) => T.find((r) => r.t === t && r.w === w)!, L = (c: number[]) => lum(seen(c)), hue = (c: number[]) => { const [r, g, b] = seen(c); return 60 * (2 + (b - r) / (g - Math.min(r, b))); }, green = T.filter((r) => r.w < 2), snow = T.filter((r) => r.w === 2), D = at('day', 0), E = at('evening', 0), N = at('night', 0);
  const gap = green.map((r) => Math.min(L(r.ball) - L(r.lit), L(r.ballDim) - L(r.dim))), line = green.map((r) => L(r.line) - L(r.lit)); check('beyaz top çimden her saatte, güneşte de gölgede de ayrılır', Math.min(...gap) > 55, `en az ${Math.min(...gap).toFixed(0)} basamak`); check('çizgiler her saatte okunur', Math.min(...line) > 55, `en az ${Math.min(...line).toFixed(0)} basamak`);
  check('karda turuncu top ve kırmızı çizgi durur, kar patlamaz', snow.every((r) => { const [a, , c] = seen(r.ball), [d, e] = seen(r.line), s = seen(r.lit); return a - c > 170 && d - e > 170 && Math.max(...s) < 244 && Math.max(...s) - Math.min(...s) < 30; }));
  check('biçme deseni gündüz daha belirgin, hiçbir yağmurda kaybolmaz', D.k > N.k && D.k > 1.4 && D.k < 1.8 && green.every((r) => r.k > 1.15), `gündüz ${D.k.toFixed(2)}, gece ${N.k.toFixed(2)}`);
  check('çim her ışıkta yeşil', green.every((r) => [r.lit, r.dim].every((c) => { const h = hue(c), s = seen(c); return h > 78 && h < 135 && s[1] < 200 && 1 - Math.min(...s) / s[1] < 0.88; })), green.map((r) => `${hue(r.lit).toFixed(0)}°`).join(' '));
  const under = lum(D.ball) / lum(D.ballDim); check('gölge belirgin ama kör değil', under > 1.9 && under < 4 && L(D.dim) > 60, `güneşteki top ${under.toFixed(1)} kat parlak`); check('gün ışığı en parlak, bulut onu kısar, gece en koyu', lum(D.lit) > 1.2 * lum(N.lit) && lum(D.lit) > 1.15 * lum(at('day', 1).lit) && lum(at('day', 1).lit) > 1.1 * lum(at('night', 1).lit));
  const warm = (c: number[]) => c[0] / c[2]; check('akşam güneşi sıcak, projektörün tarafı serin', warm(E.ball) > 1.25 * warm(E.ballDim) && warm(E.ball) > 1.15 * warm(D.ball)); check('gök: gündüz mavi, akşam pembe turuncu, gece karanlık, yağmurda gri', D.sky[2] > 1.4 * D.sky[0] && E.sky[0] > 1.3 * E.sky[1] && lum(N.sky) < 0.03 && Math.max(...at('day', 1).sky) < 1.15 * Math.min(...at('day', 1).sky));
}

console.log('\n4. ESKİ GECE');
{
  const L = [[-54, 42, -46, 1.75, '#eaf2ff'], [54, 42, -46, 1.75, '#f2f5ff'], [-46, 44, 50, 1.28, '#fff3e4'], [46, 44, 50, 1.28, '#fff6ea']] as const, dome0 = scene.children.find((o) => (o as any).isHemisphereLight) as THREE.HemisphereLight; set('day', 0); set('night', 0);
  check('dört projektör eskisi gibi', L.every(([x, y, z, k, c], i) => { const l = sun.lights[i]; return l.intensity === k && l.color.getHex() === new THREE.Color(c).getHex() && (l.userData.dir as THREE.Vector3).distanceTo(new THREE.Vector3(x, y, z).normalize()) < 1e-6 && l.castShadow && l.shadow.autoUpdate && l.shadow.intensity === 0.82 && l.shadow.radius === 2.2; }) && dome0.color.getHex() === 0xb9cdf5 && dome0.groundColor.getHex() === 0x33502a && dome0.intensity === 0.55 && sun.look.env === 0.75);
  const old = compile(FRAG + `varying vec3 vD; uniform float uTime;
    float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.); vec3 c = mix(vec3(.075, .060, .095), vec3(.006, .011, .035), pow(y, .42)); vec2 q = d.xz / (y + .16); float cl = n(q * 1.7 + uTime * .006) * .55 + n(q * 3.9 + 3. + uTime * .01) * .3 + n(q * 8.) * .15; c += vec3(.060, .052, .080) * smoothstep(.45, .85, cl) * smoothstep(.02, .3, y);
      vec2 sp = d.xz / (y + .3) * 90.; float st = step(.9965, h(floor(sp))) * smoothstep(.45, .1, length(fract(sp) - .5)); c += vec3(.8, .88, 1.) * st * smoothstep(.62, .35, cl) * .7; gl_FragColor = vec4(c, 1.); }`); old.set('uTime', 20);
  let off = 0; for (let i = 0; i < 4000; i++) { const y = Math.random(), a = Math.random() * 6.283, r = Math.sqrt(1 - y * y), d = [Math.cos(a) * r, y, Math.sin(a) * r]; old.set('vD', d); old.run(); const o = old.get('gl_FragColor'); off = Math.max(off, ...heaven(d).map((v, k) => Math.abs(v - o[k]))); } check('gökyüzü ve yıldızlar eskisi gibi', off < 1e-6, `en çok ${off.toExponential(1)} fark`);
  const day = hall.bowl.f.fn('daylight'), g = ground.fn('sunlight'); feed(ground, airU); check('gece tribünde gün ışığı, sahada çatı gölgesi yok', Array.from({ length: 200 }, () => [(Math.random() - 0.5) * 150, Math.random() * 34, (Math.random() - 0.5) * 110]).every((p) => day(p, [0, 1, 0]).every((v: number) => v === 0) && g(p) === 1) && airU.uFlood.value === 1 && airU.uLed.value === 1 && airU.uLamp.value === 1 && airU.uMist.value === 0);
}

console.log('\n5. AYNI SAHNEDE SAAT DEĞİŞTİRMEK');
{
  /** a renderer that agrees to everything and draws nothing */
  const yes: any = new Proxy(function () {}, { get: (t: any, k) => (k in t && k !== 'length' && k !== 'name' ? t[k] : k === Symbol.toPrimitive ? () => 1 : k === 'then' ? undefined : yes), set: (t, k, v) => ((t[k] = v), true), apply: () => yes });
  const gpu: any = new Proxy({ shadowMap: {}, getRenderTarget: () => null, getClearColor: (c: THREE.Color) => c, getClearAlpha: () => 0, getSize: (v: THREE.Vector2) => v.set(1280, 720), getDrawingBufferSize: (v: THREE.Vector2) => v.set(1280, 720), getPixelRatio: () => 1 } as any, { get: (t, k) => (k in t ? t[k] : yes), set: (t, k, v) => ((t[k] = v), true) });
  const { World } = await import('../src/render/world.ts'), w: any = new World(gpu, 'high'); await w.init(TEAMS[0], TEAMS[1], () => {});
  // the baker of the reflections is replaced by one that writes down what it would have seen
  const man = new THREE.Group(), ghost = new THREE.Group(), bakes: { man: boolean; ball: boolean; stand: boolean; beams: boolean; disc: number; own: unknown }[] = [], maps: { texture: THREE.Texture; gone: number; dispose(): void }[] = []; ghost.visible = false; w.scene.add(man, ghost);
  w.pmrem = { fromScene: (s: THREE.Scene) => { bakes.push({ man: man.visible, ball: w.ball.visible, stand: w.stadium.near.every((o: THREE.Object3D) => o.visible), beams: w.stadium.beams.visible, disc: skyU.uDisc.value, own: s.environment }); const m = { texture: new THREE.Texture(), gone: 0, dispose() { this.gone++; } }; maps.push(m); return m; } };
  const sky = (k: Sky) => { w.pitch.u.uSnow.value = k === 2 ? 1 : 0; w.pitch.u.uWet.value = k === 1 ? 1 : 0.35; }, all: THREE.Material[] = []; w.scene.traverse((o: any) => { if (o.material) all.push(o.material); });
  /** all that makes three.js build a program again */
  const mould = () => JSON.stringify([w.scene.environment !== null, w.lights.map((l: THREE.DirectionalLight) => [l.visible, l.castShadow]), all.map((m) => [m.version, m.side, m.transparent, m.defines])]);
  check('sorulmadıkça gece', w.timeOfDay === 'night' && askedTime('') === 'night' && askedTime('?time=noon') === 'night' && askedTime('?q=low&time=evening') === 'evening'); sky(0); w.update(0.016); w.update(0.016); check('yansıma ilk karede bir kez pişer, sonra durur', bakes.length === 1 && w.scene.environment === maps[0].texture);
  const first = mould(); let right = true, same = true, n = 1; w.nearCut = true;
  for (const t of ['day', 'evening', 'night', 'evening', 'day', 'night'] as Time[]) for (const k of [0, 1, 2, 0] as Sky[]) {
    w.setTimeOfDay(t); sky(k); w.update(0.016); w.update(0.016); n++; const L = LOOKS[t][k], u = w.pitch.u; same &&= mould() === first;
    right &&= w.timeOfDay === t && w.daylight.look === L && w.lights[0].intensity === L.far[0][1] && u.uDay.value === L.bands && u.uBack.value === L.back && Math.abs(u.uDim.value - 1 + L.lamp) < 1e-9 && w.scene.environmentIntensity === L.env && skyU.uDisc.value === (L.sun ? 1 : 0) && w.scene.environment === maps.at(-1)!.texture && bakes.length === n;
  }
  check('her saat ve hava bir sonraki karede yerinde, değişim başına bir pişirme', right, `${n - 1} geçiş, ${bakes.length} pişirme`); check('hiçbir geçiş yeni gölgelendirici istemez', same, `${all.length} malzeme`);
  check('yansımada oyuncu, top, huzme ve güneş yuvarlağı yok, yakın tribün var', bakes.every((b) => !b.man && !b.ball && !b.beams && b.stand && b.disc === 0 && b.own === null)); check('pişirme sahneyi bulduğu gibi bırakır', man.visible && w.ball.visible && !ghost.visible && w.stadium.near.every((o: THREE.Object3D) => !o.visible) && w.stadium.beams.visible && w.stadium.glare.visible);
  check('eski yansımalar bellekten silinir', maps.every((m, i) => m.gone === (i < maps.length - 1 ? 1 : 0))); w.setTimeOfDay('noon'); check('bilinmeyen saat yok sayılır', w.timeOfDay === 'night');
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi doğru'); if (bad) process.exitCode = 1;
