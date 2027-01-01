// node --experimental-transform-types tools/farkit.ts - dark kits from the wide camera without a browser: kit.ts paints the real shirts, the real shaders put the packed bodies and the lawn on the pixels of a 1152 x 648 screen under the real
// lamps, and the numbers say whether a dark green shirt leaves the grass, whether trims survive a pixel, and that skin, gloves, boots, white, yellow and every close picture stay exactly what they were
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assemble, compile, type Program } from './glsl.ts';
import type { Kit } from '../src/player/kit.ts';

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, T0 = Date.now();
type V = [number, number, number]; type Time = 'day' | 'evening' | 'night';
const most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity), least = (a: number[]) => a.reduce((m, x) => Math.min(m, x), Infinity), mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length), middle = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? NaN, within = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const lum = (c: ArrayLike<number>) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, apart = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), mid3 = (l: number[][]) => [0, 1, 2].map((k) => mean(l.map((c) => c[k]))) as V, n0 = (a: number[]) => a.map((x) => x.toFixed(0)).join(', '), n1 = (a: number[]) => a.map((x) => x.toFixed(1)).join(', ');

// ---- as much of a canvas as kit.ts needs to paint a shirt: filled shapes, see-through ones too, one dot for CUT by CUT texels. Letters and strokes are left out
const CUT = 4; interface Paper { width: number; height: number; w: number; h: number; ink: Float32Array; getContext(): any }
type Ink = (x: number, y: number) => number[];
/** red, green, blue as they stand in the picture, and how much of it covers */
const ink = (s: any): Ink => { if (typeof s !== 'string') return s.at; const m = s[0] === '#' ? (s.length < 5 ? [...s.slice(1)].map((c) => c + c) : [1, 3, 5].map((i) => s.slice(i, i + 2))).map((c) => parseInt(c, 16)) : (s.match(/[\d.]+/g) ?? []).map(Number), c = [m[0] / 255, m[1] / 255, m[2] / 255, m[3] ?? 1]; return () => c; };
function paper(): Paper {
  const cv: Paper = { width: 1, height: 1, w: 0, h: 0, ink: new Float32Array(0), getContext: () => {
    const w = (cv.w = Math.ceil(cv.width / CUT)), h = (cv.h = Math.ceil(cv.height / CUT)), d = (cv.ink = new Float32Array(w * h * 3)), kept: any[] = []; let m = [1, 0, 0, 1, 0, 0], path: number[][][] = [], lo = 0, hi = w;
    const at = (x: number, y: number) => [(m[0] * x + m[2] * y + m[4]) / CUT, (m[1] * x + m[3] * y + m[5]) / CUT], box = (x: number, y: number, a: number, b: number) => [at(x, y), at(x + a, y), at(x + a, y + b), at(x, y + b)];
    const turn = (a: number, b: number, c: number, e: number, x: number, y: number) => { m = [m[0] * a + m[2] * b, m[1] * a + m[3] * b, m[0] * c + m[2] * e, m[1] * c + m[3] * e, m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; };
    const paint = (shapes: number[][][]) => {
      const tall = shapes.flat().map((p) => p[1]), of = ink(own.fillStyle), end = Math.min(h - 1, Math.floor(most(tall) - 0.5));
      for (let y = Math.max(0, Math.ceil(least(tall) - 0.5)); y <= end; y++) {
        const cuts: number[] = []; for (const s of shapes) s.forEach(([x0, y0], i) => { const [x1, y1] = s[(i + 1) % s.length]; if (y0 > y + 0.5 !== y1 > y + 0.5) cuts.push(x0 + ((x1 - x0) * (y + 0.5 - y0)) / (y1 - y0)); }); cuts.sort((a, b) => a - b);
        for (let i = 0; i + 1 < cuts.length; i += 2) for (let x = Math.max(lo, Math.floor(cuts[i])); x < Math.min(hi, Math.ceil(cuts[i + 1])); x++) { const c = of(x, y), k = c[3] * own.globalAlpha * (Math.min(x + 1, cuts[i + 1]) - Math.max(x, cuts[i])), o = (y * w + x) * 3; for (let j = 0; j < 3; j++) d[o + j] += (c[j] - d[o + j]) * k; }
      }
    };
    const own: any = {
      fillStyle: '#000', globalAlpha: 1, measureText: () => ({ width: 1 }), save: () => { kept.push([m, lo, hi, own.fillStyle, own.globalAlpha]); }, restore: () => { [m, lo, hi, own.fillStyle, own.globalAlpha] = kept.pop(); },
      translate: (x: number, y: number) => turn(1, 0, 0, 1, x, y), rotate: (a: number) => turn(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0), scale: (x: number, y: number) => turn(x, 0, 0, y, 0, 0),
      beginPath: () => { path = []; }, moveTo: (x: number, y: number) => { path.push([at(x, y)]); }, lineTo: (x: number, y: number) => { if (path.length) path[path.length - 1].push(at(x, y)); else path.push([at(x, y)]); }, rect: (x: number, y: number, a: number, b: number) => { path.push(box(x, y, a, b)); },
      clip: () => { const x = path.flat().map((p) => p[0]); lo = Math.max(lo, Math.round(least(x))); hi = Math.min(hi, Math.round(most(x))); }, fill: () => paint(path), fillRect: (x: number, y: number, a: number, b: number) => paint([box(x, y, a, b)]),
      createLinearGradient: (x0: number, y0: number, x1: number, y1: number) => { const [a, b] = [at(x0, y0), at(x1, y1)], u = [b[0] - a[0], b[1] - a[1]], stops: number[][] = []; return { addColorStop: (_: number, s: string) => { stops.push(ink(s)(0, 0)); }, at: (x: number, y: number) => { const t = within(((x + 0.5 - a[0]) * u[0] + (y + 0.5 - a[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2), 0, 1), q = stops[stops.length - 1]; return stops[0].map((v, i) => v + (q[i] - v) * t); } }; },
    };
    return new Proxy(own, { get: (t, k) => (k in t ? t[k] : () => {}) });
  } }; return cv;
}

// ---- the game, with just enough of a browser around it
const ROOT = fileURLToPath(new URL('..', import.meta.url)), G = globalThis as any;
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx);
  return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
G.document = { createElement: () => paper() }; THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
G.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { airU, Daylight } = await import('../src/render/daylight.ts'), { Pitch } = await import('../src/render/pitch.ts'), { loadPlayers, PlayerView, playerUniforms } = await import('../src/player/view.ts'), { TEAMS } = await import('../src/player/kit.ts'); await loadPlayers();
const club = (name: string) => TEAMS.find((t) => t.name === name)!, man = (kit: Kit, keeper = false) => new PlayerView(kit, { skin: 2, hair: null, hairColor: '#2a1a10', beard: 0.3, fade: 0.9, boots: '#10131a', height: 1, bulk: 1, num: 7, name: '', keeper }); type Man = ReturnType<typeof man>;
/** shirt, sleeves, shorts, socks and trims all in one colour */
const plainKit = (c: string): Kit => ({ shirt: c, shirt2: c, accent: c, shorts: c, socks: c, sockBand: c, number: c, pattern: 'dome' });
const SIMBA = man(club('SIMBA CITY').kit), GREEN = man(plainKit(club('SIMBA CITY').kit.shirt)), BLACK = man(plainKit(club('SIMBA CITY').kit.shirt2)), KEEPER = man(plainKit(club('SIMBA CITY').kit.shirt), true);

// ---- the programs of the game
const CHUNK = THREE.ShaderChunk as any, NUMS: Record<string, number> = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }; for (const k of 'NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ')) NUMS[k] = 0;
const VERT = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; attribute vec3 position, normal; attribute vec2 uv; attribute vec4 tangent;\n', FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; vec4 linearToOutputTexel(vec4 v){ return v; }\n';
const ENV = { USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '', OPAQUE: '' }, BODY = { ...ENV, USE_NORMALMAP: '', USE_NORMALMAP_TANGENTSPACE: '', NORMALMAP_UV: 'uv', USE_TANGENT: '' };
const source = (m: THREE.Material): { vertexShader: string; fragmentShader: string } => { const s: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; m.onBeforeCompile(s, null as any); return s; };
const scene = new THREE.Scene(), sun = new Daylight(scene, 'high'), dome = scene.children.find((o) => (o as any).isHemisphereLight) as THREE.HemisphereLight, pitch = new Pitch(); await pitch.init(scene, 'high'); const lawnMat = pitch.mesh.material as THREE.Material;
const CORNER = compile(assemble(VERT + source(SIMBA.mat).vertexShader, CHUNK, NUMS), { ...SIMBA.mat.defines, ...BODY }, 'vertex'), CLOTH = compile(assemble(FRAG + source(SIMBA.mat).fragmentShader, CHUNK, NUMS), { ...SIMBA.mat.defines, ...BODY }), GRASS = compile(assemble(FRAG + source(lawnMat).fragmentShader, CHUNK, NUMS), { ...ENV, ...lawnMat.defines });
/** what the vertex shader hands to the pixels */
const INTO = CLOTH.io.filter((o) => o.q === 'varying' && CORNER.io.some((x) => x.q === 'varying' && x.n === o.n)).map((o) => o.n);
const plain = (v: any, t = ''): any => { const m = /^vec(\d)\[(\d+)\]$/.exec(t); return m && !Array.isArray(v) ? Array.from({ length: +m[2] }, (_, i) => [...v.slice(i * +m[1], (i + 1) * +m[1])]) : Array.isArray(v) ? v.map((x) => plain(x)) : v?.toArray ? v.toArray() : v; };
const feed = (p: Program, u: Record<string, any>, but: Record<string, any> = {}) => { for (const { n, q, t } of p.io) if (q === 'uniform' && n in u && !(n in but)) p.set(n, plain(u[n]?.value ?? u[n], t)); };
for (const p of [CORNER, CLOTH, GRASS]) try { p.run(); } catch { /* only its constants are needed */ }
CLOTH.stub('fill', () => [0, 0, 0]);      // the photographer's lamp goes by the same measure: without it nothing but the cloth depends on how much of the ground the picture shows

// ---- the wide camera of follow.ts, 34.6 m away and 27 degrees above him, and the lamps of the match. An even dim sky stands for the rest of the stadium
const W = 1152, H = 648, cam = new THREE.PerspectiveCamera(40, W / H, 0.1, 900), k3 = (c: THREE.Color, k: number) => c.toArray().map((v) => v * k); cam.position.set(0, 16.4, 30.9); cam.lookAt(0, 0.9, 0); cam.updateMatrixWorld();
const VIEW = cam.matrixWorldInverse, turned = (v: THREE.Vector3) => v.clone().transformDirection(VIEW).toArray();
/** power: how much of the masts gets here, .5 = in the shadow of two of them, man and grass alike */
function light(time: Time, rain: 0 | 1, power = 1) {
  sun.set(time, rain); const L = sun.look, u = pitch.u; playerUniforms.uWet.value = u.uWet.value = rain ? 1 : 0.35; u.uDay.value = L.bands; u.uDim.value = 1 - L.lamp; u.uBack.value = L.back;
  for (const p of [CLOTH, GRASS]) {
    feed(p, { ...airU, viewMatrix: [...VIEW.elements], cameraPosition: cam.position.toArray(), isOrthographic: false, diffuse: [1, 1, 1], emissive: [0, 0, 0], roughness: 1, metalness: 0, opacity: 1, ambientLightColor: [0, 0, 0], receiveShadow: true, normalScale: [1.25, 1.25] }); p.set('dfgLUT', () => [0.9, 0.02, 0, 1]);
    p.set('directionalLights', sun.lights.map((l) => ({ direction: turned(l.userData.dir), color: k3(l.color, l.intensity * power) }))); p.set('hemisphereLights', [{ direction: turned(new THREE.Vector3(0, 1, 0)), skyColor: k3(dome.color, dome.intensity), groundColor: k3(dome.groundColor, dome.intensity) }]);
    p.stub('getIBLIrradiance', () => [0.5, 0.5, 0.5]); p.stub('getIBLRadiance', () => [0.16, 0.16, 0.16]);
  }
}
const grade = compile('uniform sampler2D inputBuffer; uniform float aspect; uniform vec4 src; uniform vec2 at;\n' + /const GRADE = [^`]*`([\s\S]*?)`;/.exec(readFileSync(new URL('../src/render/post.ts', import.meta.url), 'utf8'))![1] + '\nvoid main(){ vec4 o; mainImage(src, at, o); gl_FragColor = o; }'); feed(grade, { at: [0.5, 0.5], aspect: 1.78, uExpo: 1.14, uSat: 1.12, uCon: 0.34, uCen: [0.5, 0.5] }); grade.stub('gh', () => 0.5);      // without the grain of the film, which would be the same speck on every pixel here
/** what the eye gets, 0..255 */
const seen = (c: number[]) => { grade.set('src', [...c, 1]); grade.set('gl_FragCoord', [400, 300, 0, 1]); grade.run(); return (grade.get('gl_FragColor').slice(0, 3) as number[]).map((v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)) as V; };
/** one pixel of a program: its four neighbours first, for the derivatives */
const pixel = (p: Program, put: (k: number) => void): V => { const run = (k: number) => { p.quad.k = k; put(k); p.run(); }; p.quad.rec = true; for (let k = 0; k < 4; k++) run(k); p.quad.rec = false; run(0); return p.get('gl_FragColor').slice(0, 3); };

// ---- the grass beside him: the middle of a light and of a dark band of the mower
const tile = (pitch.u.uNoise.value!.image as unknown as { data: Uint8Array }).data, noise = (uv: number[]) => { const x = uv[0] * 256 - 0.5, y = uv[1] * 256 - 0.5, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, at = (a: number, b: number, c: number) => tile[((((b % 256) + 256) % 256) * 256 + (((a % 256) + 256) % 256)) * 4 + c] / 255; return [0, 1, 2, 3].map((c) => (at(i, j, c) * (1 - f) + at(i + 1, j, c) * f) * (1 - g) + (at(i, j + 1, c) * (1 - f) + at(i + 1, j + 1, c) * f) * g); };
function lawn(): V[] {
  const held: Record<string, any> = { uAlb: () => [0.08, 0.22, 0.03, 1], uNrm: () => [0.5, 0.5, 1, 1], uNoise: noise, uMark: () => [0, 0, 0, 0], uBall: [0, -9, 0] }; feed(GRASS, pitch.u, held); for (const k in held) GRASS.set(k, held[k]); GRASS.set('vNormal', turned(new THREE.Vector3(0, 1, 0)));
  const spot = (x: number, z: number) => seen(pixel(GRASS, (k) => { const p = new THREE.Vector3(x + (k & 1) * 0.039, 0, z - (k >> 1) * 0.086); GRASS.set('vW', p.toArray()); GRASS.set('vViewPosition', p.applyMatrix4(VIEW).negate().toArray()); }));
  return [11.11, 16.67].map((x) => mid3(Array.from({ length: 30 }, (_, i) => spot(x + ((i % 6) - 2.5) * 0.6, -8 + (Math.floor(i / 6) - 2) * 0.7))));
}

// ---- a man on the screen
interface Corner { /** pixels to the right and down, then one over the distance */ s: V; v: Record<string, any> }
/** one pixel of him. p, n: where that is on the resting body and what it faces, y the line of the screen, arm: metres along it (a glove begins at .505), lod: which copy of the shirt the GPU reads, q: all of it for the four pixels of a quad */
interface Dot { reg: number; p: V; n: THREE.Vector3; y: number; arm: number; lod: number; q: Record<string, any>[] }
const read = (g: THREE.BufferGeometry, n: string, i: number) => { const a = g.attributes[n]; return Array.from({ length: n === 'normal' ? 3 : a.itemSize }, (_, c) => a.getComponent(i, c)); };
/** every triangle that faces the lens, as the vertex shader hands it over. yaw: how far he has turned away from the lens */
function pose(who: Man, lod: 0 | 1, yaw: number): Corner[][] {
  who.setLod(lod); const g = who.mesh.geometry, ix = g.index!.array, M = new THREE.Matrix4().makeRotationY(yaw), mv = VIEW.clone().multiply(M), made = new Map<number, Corner>(), out: Corner[][] = [];
  feed(CORNER, { ...who.u, modelMatrix: [...M.elements], modelViewMatrix: [...mv.elements], viewMatrix: [...VIEW.elements], projectionMatrix: [...cam.projectionMatrix.elements], normalMatrix: [...new THREE.Matrix3().getNormalMatrix(mv).elements], normalMapTransform: [1, 0, 0, 0, 1, 0, 0, 0, 1], cameraPosition: cam.position.toArray(), isOrthographic: false });
  const corner = (i: number): Corner => { let c = made.get(i); if (!c) { for (const n of ['position', 'normal', 'uv', 'tangent', 'region']) CORNER.set(n, read(g, n, i)); CORNER.run(); const e = CORNER.get('gl_Position') as number[]; made.set(i, (c = { s: [((e[0] / e[3]) * 0.5 + 0.5) * W, (0.5 - (e[1] / e[3]) * 0.5) * H, 1 / e[3]], v: Object.fromEntries(INTO.map((n) => [n, CORNER.get(n)])) })); } return c; };
  for (let i = 0; i < g.drawRange.count; i += 3) { const t = [corner(ix[i]), corner(ix[i + 1]), corner(ix[i + 2])], [a, b, c] = t.map((x) => x.s); if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < -1e-9) out.push(t); }
  who.setLod(0); return out;
}
/** how much of a point belongs to each corner */
const shares = (t: Corner[], x: number, y: number) => { const [a, b, c] = t.map((q) => q.s), A = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), u = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / A, v = ((a[0] - x) * (b[1] - y) - (a[1] - y) * (b[0] - x)) / A; return [1 - u - v, u, v]; };
const carried = (t: Corner[], x: number, y: number): Record<string, any> => { const w = shares(t, x, y).map((v, i) => v * t[i].s[2]), s = w[0] + w[1] + w[2], mix = (a: number, b: number, c: number) => (a * w[0] + b * w[1] + c * w[2]) / s; return Object.fromEntries(INTO.map((n) => { const [a, b, c] = t.map((q) => q.v[n]); return [n, n === 'vReg' ? c : Array.isArray(a) ? a.map((_: number, i: number) => mix(a[i], b[i], c[i])) : mix(a, b, c)]; })); };
/** The pixels he covers when he stands `dx` and `dy` of one further left and up. `fine`: how far the neighbours are, 1 = the pixels of this screen, .15 = those of one with nearly seven times as many lines */
function dots(tris: Corner[][], dx = 0, dy = 0, fine = 1): Dot[] {
  const front = new Map<number, { z: number; t: Corner[] }>();
  for (const t of tris) {
    const s = t.map((q) => q.s), from = (k: number, o: number) => Math.ceil(Math.min(s[0][k], s[1][k], s[2][k]) - 0.5 - o), to = (k: number, o: number) => Math.floor(Math.max(s[0][k], s[1][k], s[2][k]) - 0.5 - o);
    for (let y = from(1, dy); y <= to(1, dy); y++) for (let x = from(0, dx); x <= to(0, dx); x++) { const w = shares(t, x + 0.5 + dx, y + 0.5 + dy); if (least(w) < 0) continue; const z = w[0] * s[0][2] + w[1] * s[1][2] + w[2] * s[2][2], i = y * W + x, f = front.get(i); if (!f || z > f.z) front.set(i, { z, t }); }
  }
  return [...front].map(([i, { t }]) => {
    const x = (i % W) + 0.5 + dx, y = Math.floor(i / W), q = [0, 1, 2, 3].map((k) => carried(t, x + (k & 1) * fine, y + 0.5 + dy - (k >> 1) * fine)), at = q.map((o) => o.vRest as V), p = at[0], step = (k: number) => Math.hypot(at[k][0] - p[0], at[k][1] - p[1]);
    return { reg: Math.floor(q[0].vReg + 0.5), p, n: new THREE.Vector3(...(q[0].vRestN as V)).normalize(), y, arm: (Math.abs(p[0]) - 0.187 - p[1] + 1.438) * Math.SQRT1_2, lod: Math.log2(Math.max(step(1), step(2)) * 1138), q };
  });
}

/** the shirt as the GPU reads it: linear colours and ever smaller copies, 0 is the full size */
let LOD = 0; const shirts = new Map<unknown, (uv: number[], lod?: number) => number[]>();
function shirt(who: Man) {
  const cv = (who.u.uKit.value as THREE.Texture).image as unknown as Paper, old = shirts.get(cv); if (old) return old;
  let l = { w: cv.w, h: cv.h, d: cv.ink.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) }; const all = [l];
  while (l.w > 1 || l.h > 1) { const a = l, w = Math.max(1, a.w >> 1), h = Math.max(1, a.h >> 1), d = new Float32Array(w * h * 3), at = (x: number, y: number, c: number) => a.d[(Math.min(y, a.h - 1) * a.w + Math.min(x, a.w - 1)) * 3 + c]; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) d[(y * w + x) * 3 + c] = (at(2 * x, 2 * y, c) + at(2 * x + 1, 2 * y, c) + at(2 * x, 2 * y + 1, c) + at(2 * x + 1, 2 * y + 1, c)) / 4; all.push((l = { w, h, d })); }
  const pick = ({ w, h, d }: typeof l, uv: number[]) => { const x = uv[0] * w - 0.5, y = uv[1] * h - 0.5, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, at = (a: number, b: number, c: number) => d[(within(b, 0, h - 1) * w + within(a, 0, w - 1)) * 3 + c]; return [0, 1, 2].map((c) => (at(i, j, c) * (1 - f) + at(i + 1, j, c) * f) * (1 - g) + (at(i, j + 1, c) * (1 - f) + at(i + 1, j + 1, c) * f) * g); };
  const get = (uv: number[], lod = LOD) => { const k = within(lod - Math.log2(CUT), 0, all.length - 1), i = Math.floor(k), a = pick(all[i], uv), b = pick(all[Math.min(i + 1, all.length - 1)], uv); return [...a.map((v, c) => v + (b[c] - v) * (k - i)), 1]; }; shirts.set(cv, get); return get;
}
/** metres the picture is high where he stands: in the wide camera, and in one that is near enough to be left alone */
const WIDE = 25.2, OFF = 11.6;
/** The light that comes from these pixels of him in the clothes of `who` when the picture is `tall` metres high there. How fine the pixels are stays the same: so two of these differ in nothing but what the distance does */
function shade(who: Man, l: Dot[], tall = WIDE): V[] {
  const held: Record<string, any> = { uKit: shirt(who), uNum: () => [0, 0, 0, 1], uMask: () => [1, 0, 0, 1], uMask2: () => [0, 0, 0, 1], uKnit: () => [0.5, 0.5, 0.5, 0.5], uFold: () => [0.5, 0.5, 0.5, 0.5], normalMap: () => [0.5, 0.5, 1, 1] }, P = [...cam.projectionMatrix.elements]; feed(CLOTH, who.u, held); for (const k in held) CLOTH.set(k, held[k]);
  return l.map((d) => { P[5] = (2 * d.q[0].vViewPosition[2]) / tall; CLOTH.set('projectionMatrix', P); LOD = d.lod; return pixel(CLOTH, (k) => { for (const n of INTO) CLOTH.set(n, d.q[k][n]); }); });
}
const look = (who: Man, l: Dot[], tall = WIDE) => shade(who, l, tall).map(seen), same = (a: V, b: V) => a.every((v, i) => v === b[i]);

// ---- he stands there from the front and from behind, each time in four places half a pixel apart
const SHIFTS = [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]] as const, FACE = pose(SIMBA, 1, 0.5), TAIL = pose(SIMBA, 1, 0.5 + Math.PI), PLACES = SHIFTS.map(([x, y]) => [...dots(FACE, x, y), ...dots(TAIL, x, y)]), ALL = PLACES.flat(), GLOVES = dots(pose(KEEPER, 1, 0.5));
const trunk = (d: Dot) => d.reg === 1 && Math.abs(d.p[0]) < 0.17 && d.p[1] > 1 && d.p[1] < 1.4, /** the green half of a Simba shirt, without its line and its crest */ field = (d: Dot) => trunk(d) && d.p[0] > 0.05 && d.p[1] < 1.28, shoulder = (d: Dot) => d.reg === 1 && d.p[1] > 1.35 && d.n.y > 0.6 && Math.abs(d.p[0]) > 0.145 && d.arm < 0.12;
const CHEST = ALL.filter(trunk), HALF = ALL.filter(field), TOP = ALL.filter(shoulder), LINE = ALL.filter((d) => trunk(d) && Math.abs(d.p[0]) < 0.02);

console.log('\n1. ÇİMDEN AYRILMA: 1152 x 648 ekranda geniş kamera');
{
  const lines = dots(FACE).map((d) => d.y), tall = most(lines) - least(lines) + 1; check('oyuncu ekrandaki boyunda ve ölçülecek yer çok', tall > 34 && tall < 50 && HALF.length > 80 && CHEST.length > 200 && TOP.length > 12 && LINE.length > 25, `boyu ${tall} piksel; yeşil yarıda ${HALF.length}, gövdede ${CHEST.length}, omuzda ${TOP.length}, çizgide ${LINE.length} nokta`);
  for (const [name, rain, power] of [['kuru gece', 0, 1], ['yağmurlu gece', 1, 1], ['yağmurda iki direğin gölgesi', 1, 0.5]] as const) {
    light('night', rain, power); const grass = lawn(), gap = (l: V[]) => mean(l.map((c) => mean(grass.map((g) => apart(c, g))))), of = (l: Dot[]) => [OFF, WIDE].map((t) => look(SIMBA, l, t)), half = of(HALF), [a, b] = half.map(gap), [c, d] = of(CHEST).map(gap);
    check(`koyu yeşil forma çimden uzaklaşır: ${name}`, b >= 1.08 * a && b - a >= 3, `renk farkı ${a.toFixed(1)} → ${b.toFixed(1)}; çim ${grass.map(n0).join(' | ')}, forma ${half.map((l) => n0(mid3(l))).join(' → ')}`); check('  siyah yarısı ve çizgisiyle bütün gövde de', d >= 1.03 * c, `${c.toFixed(1)} → ${d.toFixed(1)}`);
  }
  light('night', 0); const grass = lawn(), gap = (l: V[]) => mean(l.map((c) => mean(grass.map((g) => apart(c, g)))));
  const others = ([['Falken siyahı', club('FALKEN').alt], ['Ronin laciverti', club('RONIN').kit], ['Arno moru', club('ARNO').kit], ['Millbee siyahı', club('MILLBEE').alt], ['Şimşek kırmızısı', club('ŞİMŞEK').kit], ['Molen mavisi', club('MOLEN').alt]] as [string, Kit][]).map(([name, kit]) => { const who = man(kit), [a, b] = [OFF, WIDE].map((t) => look(who, CHEST, t)); return { name, a: gap(a), b: gap(b), deep: middle(b.map(lum)) / middle(a.map(lum)) }; });
  check('öbür koyu formalar da çime yaklaşmaz', others.every((o) => o.b >= 0.95 * o.a), others.map((o) => `${o.name} ${o.a.toFixed(0)} → ${o.b.toFixed(0)}`).join(', '));
  const form = [GREEN, BLACK].map((who) => { const [top, front] = [TOP, HALF].map((l) => { const [a, b] = [OFF, WIDE].map((t) => look(who, l, t).map(lum)); return { by: mean(b) - mean(a), of: middle(b) / middle(a), max: most(b) }; }); return { top, front }; });
  check('omuz ile gövde arası açılır, siyah omuz beyazlaşmaz', form[0].top.by - form[0].front.by >= 8 && form[1].top.by >= 3 && form[1].top.max < 175, `yeşilde omuz ${n1([form[0].top.by])}, gövde ${n1([form[0].front.by])}; siyahta omuz ${n1([form[1].top.by])}, en parlak ${n0([form[1].top.max])} basamak`);
  check('hiçbir ton siyaha boğulmaz', form[0].front.of > 0.75 && form[1].front.by >= -1 && others.every((o) => o.deep > 0.8), `yeşil gövde parlaklığının ${form[0].front.of.toFixed(2)} katı, öbürleri ${others.map((o) => o.deep.toFixed(2)).join(', ')}`);
  const near = dots(pose(SIMBA, 0, 0.5)).filter(field), sink = [near, HALF].map((l) => { const [a, b] = [OFF, WIDE].map((t) => look(GREEN, l, t).map(lum)); return middle(b.map((v, i) => v - a[i])); }); check('sade modele geçerken gövde sıçramaz', Math.abs(sink[0] - sink[1]) < 4, n1(sink));
  const arm = GLOVES.filter((d) => d.reg === 6 && d.arm < 0.5 && d.n.y < 0.15), [x, y] = [OFF, WIDE].map((t) => look(KEEPER, arm, t).map(lum)), by = middle(y.map((v, i) => v - x[i])); check('kalecinin kolu da gövdesi gibi', arm.length >= 5 && by <= -4, `${arm.length} noktada ${by.toFixed(1)} basamak`);
}

console.log('\n2. FORMANIN KENDİ ÇİZGİLERİ');
light('night', 0);
{
  const [a, b] = [OFF, WIDE].map((t) => { const l = look(SIMBA, LINE, t); return [0, 1, 2].map((k) => middle(l.map((c) => c[k]))); }); check('göğüsteki ince turuncu çizgi kahverengi bir iz değil, turuncu', b[0] - a[0] >= 30 && b[0] > 1.25 * b[1], `${n0(a)} → ${n0(b)}`);
  /** pixels that show the orange of collar, cuffs and shorts; n: how many of them in each place, wob: how much their orange changes from one place to the next */
  const trim = (l: Dot[], t: number) => look(SIMBA, l.filter((d) => d.reg === 2 || (d.reg === 1 && (d.arm > 0.12 || d.p[1] > 1.42))), t).filter((c) => c[0] > 60 && c[0] > 1.25 * c[1]), found = [OFF, WIDE].map((t) => PLACES.map((l) => trim(l, t))), n = found.map((p) => p.map((l) => l.length)), wob = found.map((p) => { const much = p.map((l) => l.reduce((s, c) => s + c[0], 0)); return (most(much) - least(much)) / mean(much); });
  check('yaka, kol ucu ve şort şeridi bir pikselde kaybolmaz', mean(n[1]) >= 1.35 * mean(n[0]), `önden ve arkadan ${n1([mean(n[0])])} → ${n1([mean(n[1])])} piksel`); check('yarım piksel kayınca titremez', wob[1] <= Math.max(wob[0], 0.2), `turuncunun oynaması yüzde ${n0(wob.map((v) => v * 100))}`);
  const sharp = [...dots(FACE, 0, 0, 0.15), ...dots(TAIL, 0, 0, 0.15)], [x, y] = [OFF, WIDE].map((t) => trim(sharp, t).length); check('pikselleri ince bir ekranda şeritler olduğu gibi', y <= 1.25 * x && y >= 0.9 * x, `${x} → ${y}`);
}

console.log('\n3. RENK VE IŞIK: her saatte');
const HOURS: [Time, 0 | 1][] = [['night', 1], ['night', 0], ['evening', 0], ['day', 0]];
{
  const share = (c: number[]) => c.map((v) => v / (c[0] + c[1] + c[2])), CLOTHED = PLACES[0].filter((d) => d.reg > 0 && d.reg < 4), DARK = { yeşil: GREEN, siyah: BLACK, lacivert: man(plainKit(club('RONIN').kit.shirt)), mor: man(plainKit(club('ARNO').kit.shirt)) }; let shift = 0, room = Infinity, valid = true;
  for (const [time, rain] of HOURS) { light(time, rain); for (const [name, who] of Object.entries(DARK)) {
    const [a, b] = [OFF, WIDE].map((t) => shade(who, CLOTHED, t)), A = share(mid3(a)), B = share(mid3(b)); valid &&= b.flat().every((v) => Number.isFinite(v) && v >= 0); room = Math.min(room, sun.look.bloom[0] - most(b.map(lum)));
    if (time === 'night' || name !== 'siyah') shift = Math.max(shift, ...A.map((v, i) => Math.abs(v - B[i])));      // black has no colour of its own: by day and in the evening it takes on that of the sun, as it should
  } }
  check('kulübün rengi kendi tonunda kalır', shift < 0.06, `renk payı en çok ${shift.toFixed(3)} kayar`); check('hiçbir kenar ışıma eşiğine varmaz', valid && room > 0, `eşiğe en az ${room.toFixed(2)} kalır`);
}

console.log('\n4. DOKUNULMAYANLAR');
{
  const BARE = PLACES[0].filter((d) => d.reg === 0 || d.reg === 4), HANDS = GLOVES.filter((d) => d.reg === 0 || d.reg === 4 || (d.reg === 6 && d.arm > 0.51)), WORN = PLACES[0].filter((d) => d.reg === 1 || d.reg === 3), other = (who: Man, l: Dot[]) => { const a = shade(who, l, OFF), b = shade(who, l); return a.filter((c, i) => !same(c, b[i])).length; };
  const pale = [club('FALKEN').kit, club('ŞİMŞEK').alt, club('ARNO').alt, club('MILLBEE').kit, club('MOLEN').kit].map((k) => man(k)), skin: number[] = [], light1: number[] = []; for (const [time, rain] of HOURS) { light(time, rain); skin.push(other(SIMBA, BARE), other(KEEPER, HANDS)); light1.push(...pale.map((who) => other(who, WORN))); }
  check('ten, baş, kol, el, eldiven ve krampon birebir aynı', BARE.length > 60 && HANDS.length > 40 && most(skin) === 0, `${BARE.length} ve ${HANDS.length} noktada fark ${n0(skin)}`); check('beyaz, krem, sarı ve turuncu forma birebir aynı', WORN.length > 150 && most(light1) === 0, `${WORN.length} noktada fark ${n0(light1)}`);
  // a white or yellow line on a dark shirt comes back to its own colour, and never beyond it
  light('night', 0); const over = [club('FALKEN').alt, club('MILLBEE').alt].map((k) => { const pure = look(man({ ...plainKit(k.shirt2) }), CHEST, OFF); return most(look(man(k), CHEST).map((c, i) => lum(c) - lum(pure[i]))); }); check('koyu formadaki beyaz ve sarı kendi renginden parlak olmaz', most(over) <= 1, `en çok ${n1(over)} basamak`);
}

console.log('\n5. UZAKLIK');
light('night', 1);
{
  const few = [...TOP.slice(0, 15), ...HALF.slice(0, 25), ...LINE.slice(0, 10)], base = shade(SIMBA, few, OFF), near = [0.6, 2.4, 4.5, 6.7, 9, 14].every((h) => shade(SIMBA, few, h).every((c, i) => same(c, base[i]))); check('yüz, sevinç, kaleci ve yakın kamera birebir aynı', near, '0,6 ile 14 m yüksekliğinde resimlerde');
  const flat = [...TOP.slice(0, 15), ...HALF.slice(0, 25)], zero = shade(GREEN, flat, OFF), sum = (h: number) => shade(GREEN, flat, h).reduce((s, c, i) => s + apart(c, zero[i]), 0), way = [14, 15, 16, 17, 18, 19, 20, 21].map(sum), full = way[7], steps = way.slice(1).map((v, i) => v - way[i]);
  check('uzaklaştıkça yumuşak gelir, bir anda değişmez', full > 0 && least(steps) >= 0 && most(steps) < 0.3 * full, `metre başına en çok yüzde ${((100 * most(steps)) / full).toFixed(0)}`); const on = [20.7, 25.2, 29.2, 38].map((h) => sum(h) / full); check('geniş kamerada ve panoramada tam açık', least(on) > 0.95 && most(on) < 1.0001, on.map((v) => v.toFixed(2)).join(', '));
}
{ const eyes = source(SIMBA.eyes.material as THREE.Material).fragmentShader, body = source(SIMBA.mat).fragmentShader; check('göz ve diş gölgelendiricisine girmez', !/\b(dusky|grow|kitSoft)\b/.test(eyes) && body.split('float dusky(').length === 2); check('bütün formalar aynı programı paylaşır', source(KEEPER.mat).fragmentShader === body && KEEPER.mat.customProgramCacheKey() === SIMBA.mat.customProgramCacheKey()); }
console.log(`${bad ? `\n${bad} HATA` : '\nhepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} sn`); if (bad) process.exitCode = 1;
