// node --experimental-transform-types tools/facelight.ts - the light on a scorer who is followed from the grass at night (fill() in visage.ts) without a browser: the real shaders, the real lamps and points of the real head.
// Every number stands beside the one of the light as it was before, so that it shows where it changed (two to five metres of him in the picture, lamps behind him) and that nothing else did
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assemble, compile, type Program } from './glsl.ts';

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, T0 = Date.now();
const ROOT = fileURLToPath(new URL('..', import.meta.url)), G = globalThis as any;
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (/\/src\/.*\.json$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8') };
  if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx); return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
const pen: any = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 1 }) : /Gradient$|Pattern$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
G.document = { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) }; THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
G.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { airU, Daylight, SUNLIGHT } = await import('../src/render/daylight.ts'), { loadPlayers, playerUniforms, PlayerView, SKINS } = await import('../src/player/view.ts'), { FILL } = await import('../src/player/visage.ts'), { TEAMS } = await import('../src/player/kit.ts'); await loadPlayers();
type V = [number, number, number]; type Time = 'day' | 'evening' | 'night'; type Weather = 0 | 1 | 2;
const lum = (c: ArrayLike<number>) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity), least = (a: number[]) => a.reduce((m, x) => Math.min(m, x), Infinity), middle = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? NaN, txt = (a: number[], n = 1) => a.map((x) => x.toFixed(n)).join(', ');

// ---- the programs of the game
const C = THREE.ShaderChunk as any, NUMS: Record<string, number> = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }; for (const k of 'NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ')) NUMS[k] = 0;
const VERT = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; attribute vec3 position, normal; attribute vec2 uv; attribute vec4 tangent;\n', FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; vec4 linearToOutputTexel(vec4 v){ return v; }\n';
const ENV = { USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '', OPAQUE: '' }, BODY = { USE_NORMALMAP: '', USE_NORMALMAP_TANGENTSPACE: '', NORMALMAP_UV: 'uv', USE_TANGENT: '' };
type Fill = (n: V, v: V) => V; interface Pair { v: Program; f: Program; into: string[]; /** what the material hands to the GPU */ u: Record<string, THREE.IUniform>; now: Fill; was: Fill }
/** fill() as it was before the scorer got a light of his own. Frozen: this is the measure, it does not follow visage.ts */
const OLD = compile(assemble(FRAG + `varying vec3 vViewPosition; struct DirectionalLight { vec3 direction; vec3 color; }; uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
${SUNLIGHT}
uniform mat4 projectionMatrix;
vec3 fill(vec3 n, vec3 V) {
  float near = 1. - smoothstep(2.2, 4.6, 2. * vViewPosition.z / projectionMatrix[1][1]);
  vec3 back = vec3(0.); float roof = sunlight((vec4(-vViewPosition, 0.) * viewMatrix).xyz + cameraPosition);
  #pragma unroll_loop_start
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) { back += directionalLights[i].color * max(-dot(V, directionalLights[i].direction), 0.) * (UNROLLED_LOOP_INDEX == 0 ? roof : 1.); }
  #pragma unroll_loop_end
  return near * (vec3(1.02, .98, .92) * (.165 * max((dot(n, normalize(vec3(-.42, .46, .78))) + .30) / 1.30, 0.) + .05 * max(dot(n, V), 0.)) + vec3(.135, .125, .112) * mix(back, vec3(dot(back, vec3(.33))), .4) * max((dot(n, normalize(vec3(.50, -.04, .86))) + .12) / 1.12, 0.));
}
void main() { gl_FragColor = vec4(0.); }`, C, NUMS)), OLD_FILL = OLD.fn('fill') as Fill;
function build(mat: THREE.Material, defs: Record<string, string>): Pair {
  const s: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; mat.onBeforeCompile(s, null as any); const d = { ...ENV, ...mat.defines, ...defs };
  const v = compile(assemble(VERT + s.vertexShader, C, NUMS), d, 'vertex'), f = compile(assemble(FRAG + s.fragmentShader, C, NUMS), d), out = new Set(v.io.filter((o) => o.q === 'varying').map((o) => o.n));
  return { v, f, into: f.io.filter((o) => o.q === 'varying' && out.has(o.n)).map((o) => o.n), u: s.uniforms, now: f.fn('fill') as Fill, was: (n, w) => { OLD.set('vViewPosition', f.get('vViewPosition')); return OLD_FILL(n, w); } };
}
/** the same skull for all of them, so the same points of it can be compared */
const man = (skin: number, hair: string | null = null) => new PlayerView(TEAMS[0].kit, { skin, hair, hairColor: '#15100c', beard: 0, fade: 0.9, boots: '#222222', height: 1, bulk: 1, num: 7, name: '' });
const MEN = SKINS.map((_, i) => man(i)), SHORT = man(5, 'quiff'), CURLY = man(5, 'afro'), skin = build(MEN[5].mat, BODY), eyes = build(MEN[5].eyes.material as THREE.Material, BODY), straight = build(SHORT.hair!.material as THREE.Material, { DOUBLE_SIDED: '' }), curls = build(CURLY.hair!.material as THREE.Material, { DOUBLE_SIDED: '' }), ALL = [skin, eyes, straight, curls];
const plain = (v: any, t = ''): any => { const m = /^vec(\d)\[(\d+)\]$/.exec(t); return m && !Array.isArray(v) ? Array.from({ length: +m[2] }, (_, i) => [...v.slice(i * +m[1], (i + 1) * +m[1])]) : Array.isArray(v) ? v.map((x) => plain(x)) : v?.toArray ? v.toArray() : v; };
const feed = (p: Program, u: Record<string, any>) => { for (const { n, q, t } of p.io) if (q === 'uniform' && n in u) p.set(n, plain(u[n]?.value ?? u[n], t)); };
const PICTURES: Record<string, () => number[]> = { uKit: () => [0.5, 0.5, 0.5, 1], uNum: () => [0, 0, 0, 1], uMask: () => [1, 0, 0, 1], uMask2: () => [0, 0, 0, 1], uKnit: () => [0.5, 0.5, 0.5, 0.5], uFold: () => [0.5, 0.5, 0.5, 0.5], normalMap: () => [0.5, 0.5, 1, 1], dfgLUT: () => [0.9, 0.02, 0, 1] };
const wear = (p: Pair, who: InstanceType<typeof PlayerView>) => { for (const x of [p.v, p.f]) { feed(x, who.u); for (const k in PICTURES) x.set(k, PICTURES[k]); x.set('diffuse', [1, 1, 1]); } }, dye = (p: Pair, colour: string) => p.f.set('diffuse', new THREE.Color(colour).toArray());

// ---- the lens looks along -z at a man who looks back at it, so that his axes are those of the picture. The stadium turns around the two: half a turn puts the other pair of masts behind him
const FAR = 8, UP = new THREE.Vector3(0, 1, 0), HALF = Math.PI, scene = new THREE.Scene(), sun = new Daylight(scene, 'high'), dome = scene.children.find((o) => (o as any).isHemisphereLight) as THREE.HemisphereLight, k3 = (c: THREE.Color, k: number) => c.toArray().map((v) => v * k), moved = (y: number, z: number) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, y, z, 1];
let lens = 1.2, px = 0;
/** `masts` false: no lamp stands behind him */
function hour(time: Time, weather: Weather, high = 1.2, yaw = 0, masts = true) {
  sun.set(time, weather); lens = high; playerUniforms.uWet.value = weather === 1 ? 1 : 0.35;
  const lamps = sun.lights.map((l) => { const d = (l.userData.dir as THREE.Vector3).clone().applyAxisAngle(UP, yaw); return { direction: d.toArray(), color: k3(l.color, masts || d.z > 0.1 ? l.intensity : 0) }; });
  for (const f of [...ALL.map((p) => p.f), OLD]) {
    feed(f, { ...airU, uWet: playerUniforms.uWet, viewMatrix: moved(-lens, -FAR), cameraPosition: [0, lens, FAR], isOrthographic: false, emissive: [0, 0, 0], roughness: 0.6, metalness: 0, opacity: 1, ambientLightColor: [0, 0, 0], receiveShadow: true, normalScale: [1.25, 1.25] });
    f.set('directionalLights', lamps); f.set('hemisphereLights', [{ direction: [0, 1, 0], skyColor: k3(dome.color, dome.intensity), groundColor: k3(dome.groundColor, dome.intensity) }]); f.stub('getIBLIrradiance', () => [0.25, 0.26, 0.3]); f.stub('getIBLRadiance', () => [0.08, 0.083, 0.095]);
  }
}
/** the picture is that many metres high where he stands, and has 1080 lines */
const zoom = (tall: number) => { const P = moved(0, 0); P[5] = (2 * FAR) / tall; px = tall / 1080; for (const f of [...ALL.map((p) => p.f), OLD]) f.set('projectionMatrix', P); };

// ---- points of a head: what the vertex shader makes of its corners. n: where the skin looks
interface Dot { n: V; v: Record<string, any> }
const read = (g: THREE.BufferGeometry, n: string, i: number) => { const a = g.attributes[n]; return Array.from({ length: n === 'normal' ? 3 : a.itemSize }, (_, c) => a.getComponent(i, c)); };
function dots(p: Pair, g: THREE.BufferGeometry, names: string[], many: number, keep: (i: number) => boolean, up = 0): Dot[] {
  feed(p.v, { modelMatrix: moved(up, 0), modelViewMatrix: moved(up, -FAR), viewMatrix: moved(0, -FAR), projectionMatrix: moved(0, 0), normalMatrix: [1, 0, 0, 0, 1, 0, 0, 0, 1], normalMapTransform: [1, 0, 0, 0, 1, 0, 0, 0, 1], cameraPosition: [0, 0, FAR], isOrthographic: false });
  const ix = g.index!.array, d = g.drawRange, all = [...new Set(Array.from(ix.slice(d.start, Math.min(ix.length, d.start + d.count))))].filter(keep), every = Math.max(1, Math.floor(all.length / many));
  return all.filter((_, i) => i % every === 0).map((i) => { for (const n of names) { const a = read(g, n, i); p.v.set(n, a.length === 1 ? a[0] : a); } p.v.run(); const v = Object.fromEntries(p.into.map((n) => [n, p.v.get(n)])); return { n: new THREE.Vector3(...(v.vNormal as V)).normalize().toArray() as V, v }; });
}
/** one pixel: its neighbours first, for the derivatives. They lie on the same piece of skin */
function pixel(p: Pair, { n, v }: Dot): V {
  const z = Math.max(0.2, n[2]), run = (k: number) => {
    const x = (k & 1) * px, y = (k >> 1) * px, s = [x, y, -(n[0] * x + n[1] * y) / z]; p.f.quad.k = k;
    for (const m of p.into) p.f.set(m, m === 'vRest' ? v.vRest.map((a: number, i: number) => a + s[i]) : m === 'vViewPosition' ? [v[m][0] - s[0], v[m][1] + lens - s[1], v[m][2] - s[2]] : v[m]); p.f.run();
  };
  p.f.quad.rec = true; for (let k = 0; k < 4; k++) run(k); p.f.quad.rec = false; run(0); return p.f.get('gl_FragColor').slice(0, 3);
}
/** the same points in the old light and in the new one */
function both(p: Pair, l: Dot[], tall: number): { was: V[]; now: V[] } { zoom(tall); const now = l.map((d) => pixel(p, d)); p.f.stub('fill', p.was); const was = l.map((d) => pixel(p, d)); p.f.stub('fill', p.now); return { was, now }; }
const grade = compile('uniform sampler2D inputBuffer; uniform float aspect; uniform vec4 src; uniform vec2 at;\n' + /const GRADE = [^`]*`([\s\S]*?)`;/.exec(readFileSync(new URL('../src/render/post.ts', import.meta.url), 'utf8'))![1] + '\nvoid main(){ vec4 o; mainImage(src, at, o); gl_FragColor = o; }'); feed(grade, { at: [0.5, 0.5], aspect: 1.78, uExpo: 1.14, uSat: 1.12, uCon: 0.34, uCen: [0.5, 0.5] }); grade.stub('gh', () => 0.5);      // without the grain of the film
/** how bright the eye sees it, 0..255 */
const seen = (c: number[]) => { grade.set('src', [...c, 1]); grade.set('gl_FragCoord', [400, 300, 0, 1]); grade.run(); return lum((grade.get('gl_FragColor').slice(0, 3) as number[]).map((v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))); };

for (const p of [skin, eyes]) wear(p, MEN[5]); for (const p of [straight, curls]) { for (const k in PICTURES) p.f.set(k, PICTURES[k]); dye(p, '#15100c'); }
const FACE_AT = ['position', 'normal', 'uv', 'tangent', 'region'], body = MEN[5].mesh.geometry, ball = MEN[5].eyes.geometry, at = (g: THREE.BufferGeometry, n: string, c: number, i: number) => g.attributes[n].getComponent(i, c);
/** skin of the head that the lens sees, without the sockets of the eyes and the mouth: what lies in there is hidden */
const bare = (i: number) => { const x = Math.abs(at(body, 'position', 0, i)), y = at(body, 'position', 1, i) - 1.705; return at(body, 'region', 0, i) === 0 && y > -0.105 && at(body, 'normal', 2, i) > 0.05 && !(x < 0.032 && y > -0.092 && y < -0.052) && !(Math.abs(x - 0.0318) < 0.021 && Math.abs(y) < 0.017); };
const tuft = (who: typeof SHORT) => (i: number) => at(who.hair!.geometry, 'edge', 0, i) > 6.2 && at(who.hair!.geometry, 'normal', 2, i) > 0.03;      // millimetres off the skin: nearer to it the edge is frayed and some of it is not drawn
const HEADS = dots(skin, body, FACE_AT, 260, bare), BALLS = dots(eyes, ball, FACE_AT, 300, (i) => at(ball, 'region', 0, i) === 5 && at(ball, 'normal', 2, i) > 0.25), QUIFF = dots(straight, SHORT.hair!.geometry, ['position', 'normal', 'edge'], 160, tuft(SHORT), 1.6), AFRO = dots(curls, CURLY.hair!.geometry, ['position', 'normal', 'edge'], 160, tuft(CURLY), 1.6);
const SIDE = HEADS.filter((d) => Math.abs(d.n[0]) > 0.7 && d.n[2] < 0.6), edgeOf = (l: Dot[]) => l.filter((d) => d.n[2] < 0.5);

console.log('\n1. DEĞİŞMEYENLER');
{
  check('dört program da gecenin aynı sayısını okur, yeni doku ve dallanma yok', ALL.every((p) => p.u.uFlood === airU.uFlood) && !/\bif\s*\(|texture/.test(FILL)); check('ölçülecek yer var', HEADS.length > 100 && SIDE.length > 15 && BALLS.length > 20 && edgeOf(QUIFF).length > 15 && edgeOf(AFRO).length > 15, `yüzde ${HEADS.length}, yanda ${SIDE.length}, gözde ${BALLS.length}, saç kenarında ${edgeOf(QUIFF).length} ve ${edgeOf(AFRO).length} nokta`);
  const few = ([[skin, HEADS], [eyes, BALLS], [straight, QUIFF], [curls, AFRO]] as [Pair, Dot[]][]).map(([p, l]) => [p, l.filter((_, i) => i % Math.ceil(l.length / 30) === 0)] as const);
  /** how many pixels are not exactly what they were */
  const other = (hours: [Time, Weather][], high: number, talls: number[]) => { let n = 0; for (const [t, w] of hours) { hour(t, w, high); for (const h of talls) for (const [p, l] of few) { const { was, now } = both(p, l, h); n += now.filter((c, i) => c.some((v, k) => v !== was[i][k])).length; } } return n; };
  const LIT: [Time, Weather][] = [['day', 0], ['day', 1], ['day', 2], ['evening', 0]], LAMPS: [Time, Weather][] = [['night', 0], ['night', 1], ['night', 2], ['evening', 1], ['evening', 2]], EVERY = [0.6, 1.3, 2.4, 3, 3.8, 4.5], a = other(LIT, 1.2, EVERY), b = other(LAMPS, 2.35, EVERY), c = other(LAMPS, 12, EVERY), d = other(LAMPS, 1.2, [0.6, 1.3, 1.75]), e = other(LAMPS, 1.2, [4.7, 8, 12, 25]);
  check('gündüz ve açık akşamda birebir aynı', a === 0, `${a} farklı nokta`); check('serbest vuruşun ve maçın kamerasında birebir aynı', b + c === 0, `2,35 m yükseklikte ${b}, 12 m yükseklikte ${c} farklı nokta`); check('çok yakın portrede birebir aynı', d === 0, `${d} farklı nokta`); check('resim 4,6 metreden yüksekse birebir aynı', e === 0, `${e} farklı nokta`);
}

console.log('\n2. IŞIĞIN KENDİSİ: yağmurlu gece, yerden');
{
  const at3: V = [0, 1.2 - 1.7, FAR], look = new THREE.Vector3(...at3).normalize().toArray() as V, ask = (f: 'now' | 'was', n: V, tall: number) => { zoom(tall); skin.f.set('vViewPosition', at3); return lum(skin[f](n, look)); }, RIGHT: V = [1, 0, 0], LEFT: V = [-1, 0, 0], AHEAD: V = [0, 0, 1];
  const cone = Array.from({ length: 49 }, (_, i) => [((i % 7) - 3) * 0.1, (Math.floor(i / 7) - 3) * 0.1]).filter(([x, y]) => x * x + y * y < 0.0975).map(([x, y]) => [x, y, Math.sqrt(1 - x * x - y * y)] as V), TALLS = [2.6, 3, 3.6]; let over = -Infinity, front = Infinity, side = Infinity, none = 0, jump = 0, left = 0;
  for (const yaw of [0, HALF]) {
    hour('night', 1, 1.2, yaw); for (const t of TALLS) { over = Math.max(over, ...cone.map((n) => ask('now', n, t) - ask('now', n, 0.6))); const f = ask('now', AHEAD, t) / ask('was', AHEAD, t); front = Math.min(front, f); side = Math.min(side, ...[RIGHT, LEFT].map((n) => ask('now', n, t) / ask('was', n, t) / f)); }
    for (const n of [RIGHT, LEFT, AHEAD]) { const way = Array.from({ length: 67 }, (_, i) => ask('now', n, 1.5 + i * 0.05)); jump = Math.max(jump, most(way.slice(1).map((v, i) => Math.abs(v - way[i]))) / most(way)); left = Math.max(left, ...[4.61, 5, 12].map((t) => ask('now', n, t))); }
    hour('night', 1, 1.2, yaw, false); none = Math.max(none, ...[RIGHT, LEFT].map((n) => Math.abs(ask('now', n, 3) - ask('now', n, 0.6))));
  }
  check('yüzün önü yakın portreden parlak olmaz', over < 1e-9 && front >= 1, `eskisinin en az ${front.toFixed(2)} katı`); check('iki yan önden çok kazanır: biçim düzleşmez', side > 1.4, `öne göre en az ${side.toFixed(2)} kat`); check('arkasında lamba yoksa kenar ışığı da yok', none < 1e-9);
  check('kamera yaklaşırken yumuşak gelir, 4,6 metrede biter', jump < 0.1 && left === 0, `5 santimde en çok yüzde ${(100 * jump).toFixed(1)}`);
}

console.log('\n3. TEN: altı renk, resim 3 m yüksek');
{
  const share = (l: V[]) => { const s = [0, 1, 2].map((k) => l.reduce((a, c) => a + c[k], 0)); return s.map((v) => v / (s[0] + s[1] + s[2])); }, gain: number[] = [], shift: number[] = [], add: number[] = []; let lost = 0;
  for (const who of MEN) { wear(skin, who); const g: number[] = [], h: number[] = [], m: number[] = []; for (const yaw of [0, HALF]) {
    hour('night', 1, 1.2, yaw); const { was, now } = both(skin, HEADS, 3), edge = was.flatMap((c, i) => (SIDE.includes(HEADS[i]) ? [i] : [])); lost = Math.min(lost, ...now.flatMap((c, i) => c.map((v, k) => v - was[i][k]))); m.push(...now.map((c, i) => lum(c) - lum(was[i])));
    g.push(middle(edge.map((i) => seen(now[i]) - seen(was[i])))); const [a, b] = [was, now].map((l) => share(edge.map((i) => l[i]))); h.push(...a.map((v, k) => Math.abs(v - b[k])));
  } gain.push(least(g)); shift.push(most(h)); add.push(most(m)); }
  wear(skin, MEN[5]); check('şakak, elmacık ve çene kenarı her tende seçilir', least(gain) >= 3, `açıktan koyuya ${txt(gain)} basamak`); check('hiçbir nokta kararmaz', lost > -1e-9); check('ten kendi renginde kalır', most(shift) < 0.04, `renk payı en çok ${txt(shift, 3)} kayar`); check('kenar parlayan bir çerçeve olmaz', most(add) < 0.2, `en çok eklenen ışık ${txt(add, 3)}`);
}

console.log('\n4. SAÇ VE GÖZ');
{
  const gain: number[] = [], add: number[] = []; for (const [p, l] of [[straight, edgeOf(QUIFF)], [curls, edgeOf(AFRO)]] as const) for (const colour of ['#0c0a0a', '#2a1a10', '#6b4423']) { dye(p, colour); const g: number[] = []; for (const yaw of [0, HALF]) { hour('night', 1, 1.2, yaw); const { was, now } = both(p, l, 3); g.push(middle(now.map((c, i) => seen(c) - seen(was[i])))); add.push(...now.map((c, i) => lum(c) - lum(was[i]))); } gain.push(least(g)); }
  check('siyah, kahve ve kumral saç arkadan ayrılır', least(gain) >= 1, `düz ${txt(gain.slice(0, 3))}; kıvırcık ${txt(gain.slice(3))} basamak`); check('saç parlak bir kabuk olmaz', most(add) < 0.1, `en çok eklenen ışık ${most(add).toFixed(3)}`);
  hour('night', 1); const { was, now } = both(eyes, BALLS, 3), more = now.map((c, i) => lum(c) - lum(was[i])), spot = most(more) - middle(more); check('gözde belli belirsiz bir ışık var', spot > 0.02 && most(more) < 0.3 && least(more) > -1e-9, `gözün geri kalanından ${spot.toFixed(3)}, eskisinden en çok ${most(more).toFixed(3)} fazla`);
}
console.log(`${bad ? `\n${bad} HATA` : '\nhepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} sn`); if (bad) process.exitCode = 1;
