// node --experimental-transform-types tools/haircut.ts - hair up close without a browser: the real shaders draw real heads from every side, and the numbers say whether skin shows through, how hard the hairline is and what rain does to it
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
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
const { airU, Daylight, ROOF } = await import('../src/render/daylight.ts'), { SD } = await import('../src/render/stadium.ts'), { HAIRS, loadPlayers, PlayerView, playerUniforms } = await import('../src/player/view.ts'), { TEAMS } = await import('../src/player/kit.ts'), { LOOKS } = await import('../src/player/face.ts'), { loadPack, packGeometry } = await import('../src/core/assets.ts');
const T1 = performance.now(); await loadPlayers(); const LOAD = performance.now() - T1;
type V = [number, number, number]; type Time = 'day' | 'night';
const lum = (c: ArrayLike<number>) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, at = (a: number[], q: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))], step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, pc = (x: number) => 'yüzde ' + (100 * x).toFixed(1);

// ---- the people, as actors.ts makes them: one for each kind of hair
const HC = ['#15100c', '#2a1a10', '#4a2c16', '#100d0b', '#0c0a0a', '#6b4423'], own = (i: number, n: number) => { const x = Math.sin(i * 12.9898 + n * 78.233 + 4.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
const player = (name: string) => { const t = TEAMS.find((q) => q.players.includes(name))!, i = t.players.indexOf(name), k = t.cast ?? 0, f = i + k * 11 + t.name.length * 31; return new PlayerView(t.kit, { face: [own(f, 1), own(f, 2), own(f, 3), own(f, 4)], skin: t.skin[i], hair: HAIRS[(i * 3 + k * 5 + 1) % 8], hairColor: HC[(i * 5 + k * 2) % 6], beard: [0.2, 0.9, 0, 0.55, 0.1, 0.85, 0][(i + k * 3) % 7], fade: i % 3 ? 0.9 : 0.4, boots: '#222222', height: 1, bulk: 1, num: 9, name: '' }); };
type Man = ReturnType<typeof player>;
const CREW = ['DORUK', 'ATEŞ', 'RÜZGAR', 'TUNA', 'YAMAN', 'KAYA', 'POYRAZ', 'BORA'].map(player), [DORUK, , RUZGAR, , YAMAN] = CREW, kind = (m: Man) => m.look.hair!;

// ---- the programs of the game, as in tools/portrait.ts. Only what is not opaque keeps its alpha, as three.js does it
const NUMS: Record<string, number> = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }; for (const k of 'NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ')) NUMS[k] = 0;
const VERT = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; attribute vec3 position, normal; attribute vec2 uv; attribute vec4 tangent;\n', FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; vec4 linearToOutputTexel(vec4 v){ return v; }\n', C = THREE.ShaderChunk as any;
const ENV = { USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '' }, BODY = { USE_NORMALMAP: '', USE_NORMALMAP_TANGENTSPACE: '', NORMALMAP_UV: 'uv', USE_TANGENT: '' };
interface Pair { v: Program; f: Program; into: string[] }
function build(mat: THREE.Material, defs: Record<string, string>): Pair {
  const s: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; mat.onBeforeCompile(s, null as any); const d = { ...ENV, ...(mat.alphaToCoverage ? {} : { OPAQUE: '' }), ...mat.defines, ...defs };
  const v = compile(assemble(VERT + s.vertexShader, C, NUMS), d, 'vertex'), f = compile(assemble(FRAG + s.fragmentShader, C, NUMS), d), out = new Set(v.io.filter((o) => o.q === 'varying').map((o) => o.n)); return { v, f, into: f.io.filter((o) => o.q === 'varying' && out.has(o.n)).map((o) => o.n) };
}
const skin = build(DORUK.mat, BODY), eyes = build(DORUK.eyes.material as THREE.Material, BODY), straight = build(RUZGAR.hair!.material as THREE.Material, { DOUBLE_SIDED: '' }), curls = build(DORUK.hair!.material as THREE.Material, { DOUBLE_SIDED: '' }), ALL = [skin, eyes, straight, curls];
const plain = (v: any, t = ''): any => { const m = /^vec(\d)\[(\d+)\]$/.exec(t); return m && !Array.isArray(v) ? Array.from({ length: +m[2] }, (_, i) => [...v.slice(i * +m[1], (i + 1) * +m[1])]) : Array.isArray(v) ? v.map((x) => plain(x)) : v?.toArray ? v.toArray() : v; };
const feed = (p: Program, u: Record<string, any>) => { for (const { n, q, t } of p.io) if (q === 'uniform' && n in u) p.set(n, plain(u[n]?.value ?? u[n], t)); };

// ---- his painted masks. Node cannot read the pictures, so the same regions are drawn from where they lie on the resting head (as in tools/portrait.ts)
let REST: V = [0, 0, 0];
const MASK = () => { const [x, y, z] = REST, ax = Math.abs(x), arch = 1 - (x / 0.0262) ** 2, lip = z > 0.055 && arch > 0 ? step(0.0112 * arch + 0.0008, 0.0098 * arch, y + 0.0712 > 0 ? (y + 0.0712) * 1.05 : (-y - 0.0712) * 0.86) : 0, pit = 0.42 * Math.exp(-(((ax - 0.021) / 0.013) ** 2) - ((y - 0.008) / 0.010) ** 2); return [z > 0.03 ? 1 - pit : 1, 0, lip, 1]; };
const MASK2 = () => { const [x, y, z] = REST, ax = Math.abs(x), top = ax < 0.034 ? -0.049 - 0.25 * ax : ax < 0.055 ? -0.0575 + (ax - 0.034) * 0.5 : Math.min(-0.002, -0.047 + (ax - 0.055) * 3.6), line = z > 0.012 ? 0.069 - 0.10 * Math.max(0, ax - 0.045) : z > 0.002 ? -0.004 : z > -0.03 ? 0.036 : -0.055; return [z > -0.02 ? step(top + 0.004, top - 0.004, y) * step(-0.135, -0.12, y) : 0, step(line - 0.004, line + 0.006, y) * (ax < 0.081 ? 1 : 0), 0, 1]; };

// ---- the stadium around him, as in tools/portrait.ts
const scene = new THREE.Scene(), sun = new Daylight(scene, 'high'), dome = scene.children.find((o) => (o as any).isHemisphereLight) as THREE.HemisphereLight, k3 = (c: THREE.Color, k: number) => c.toArray().map((v) => v * k);
function around() {
  const L = sun.look, l: { d: THREE.Vector3; w: number; c: number[] }[] = [], n = 500, S = [...airU.uShade.value.slice(0, 3)]; for (let i = 0; i < n; i++) {
    const y = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), t = y > 0.02 ? ROOF.Y / y : 1e4, q = [Math.abs(d.x * t) - ROOF.X, Math.abs(d.z * t) - ROOF.Z], open = Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0)) + Math.min(Math.max(q[0], q[1]), 0) < ROOF.R, m = Math.max(0, d.x * S[0] + d.y * S[1] + d.z * S[2]);
    l.push({ d, w: (4 * Math.PI) / n, c: y <= 0 ? [0.09, 0.2, 0.06].map((v) => v * (lum(L.amb) * 0.7 + (L.sun ? 0.5 : 0) + 0.4 * L.flood)) : open ? L.horizon.map((h, j) => h + (L.zenith[j] - h) * y ** L.rise + L.glow[j] * 0.34 * m ** 3) : L.amb.map((v) => v * 0.09 + 0.05 * L.flood) });
  }
  for (const [x, y, z] of SD.lamps) { const p = new THREE.Vector3(x, y, z), D = p.length(); l.push({ d: p.normalize(), w: (4.6 * 1.9) / D ** 2, c: [17, 18.5, 21].map((v) => v * 0.42 * L.lamp) }); } return l;
}
const cam = new THREE.PerspectiveCamera(31, 1, 0.1, 900);
function light(t: Time) {
  sun.set(t, 0); const sky = around(), VIEW = cam.matrixWorldInverse, turn = (v: THREE.Vector3) => v.clone().transformDirection(VIEW).toArray(), memo = new Map<string, number[]>();
  const irr = (n: number[]) => { const key = n.map((v) => v.toFixed(1)).join(); let s = memo.get(key); if (!s) { const N = new THREE.Vector3(...(n as V)).transformDirection(cam.matrixWorld); s = [0, 0, 0]; for (const { d, w, c } of sky) { const a = Math.max(0, d.dot(N)) * w * sun.look.env; for (let i = 0; i < 3; i++) s[i] += c[i] * a; } memo.set(key, s); } return s; };
  for (const { f } of ALL) {
    feed(f, { ...airU, viewMatrix: [...VIEW.elements], projectionMatrix: [...cam.projectionMatrix.elements], cameraPosition: cam.position.toArray(), isOrthographic: false, emissive: [0, 0, 0], roughness: 0.6, metalness: 0, opacity: 1, ambientLightColor: [0, 0, 0], receiveShadow: true, normalScale: [1.25, 1.25] }); f.set('dfgLUT', () => [0.9, 0.02, 0, 1]);
    f.set('directionalLights', sun.lights.map((l) => ({ direction: turn(l.userData.dir), color: k3(l.color, l.intensity) }))); f.set('hemisphereLights', [{ direction: turn(new THREE.Vector3(0, 1, 0)), skyColor: k3(dome.color, dome.intensity), groundColor: k3(dome.groundColor, dome.intensity) }]);
    f.stub('getIBLIrradiance', irr); f.stub('getIBLRadiance', (v: number[], n: number[]) => { const d = 2 * (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]); return irr([n[0] * d - v[0], n[1] * d - v[1], n[2] * d - v[2]]).map((x) => x / Math.PI); });
  }
}
const grade = compile('uniform sampler2D inputBuffer; uniform float aspect; uniform vec4 src; uniform vec2 at;\n' + /const GRADE = [^`]*`([\s\S]*?)`;/.exec(readFileSync(new URL('../src/render/post.ts', import.meta.url), 'utf8'))![1] + '\nvoid main(){ vec4 o; mainImage(src, at, o); gl_FragColor = o; }'); feed(grade, { at: [0.5, 0.5], aspect: 1.78, uExpo: 1.14, uSat: 1.12, uCon: 0.34, uCen: [0.5, 0.5] });
/** what the eye gets, 0..255 */
const seen = (c: number[]) => { grade.set('src', [...c, 1]); grade.set('gl_FragCoord', [400, 300, 0, 1]); grade.run(); return (grade.get('gl_FragColor').slice(0, 3) as number[]).map((v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };

// ---- a lens beside him
interface Tri { q: Pair; s: number[][]; v: Record<string, any>[]; front: boolean; hair: boolean; reg: number }
/** a: how much of the pixel is hair, p: where on the resting head, from between the eyes, shell: millimetres of hair that could be here */
interface Dot { c: number[]; a: number; p: V; shell: number }
interface Shot { /** degrees his face is turned from the lens */ turn: number; time?: Time; wet?: number; /** pixels per metre of him */ fine?: number; /** size in pixels */ size?: [number, number]; /** what lies in the middle: pixels to the right of his eyes and below them */ aim?: [number, number] }
interface Tile { W: number; H: number; d: (Dot | null)[] }
const read = (g: THREE.BufferGeometry, n: string, i: number) => { const a = g.attributes[n]; return Array.from({ length: n === 'normal' ? 3 : a.itemSize }, (_, c) => a.getComponent(i, c)); };
function shoot(who: Man, o: Shot): Tile {
  const { turn, time = 'day', wet = 0.35, fine = 900, size: [W, H] = [250, 290], aim = [0, 0] } = o, r = 1.6, eye = 1.705, a0 = Math.atan2(-0.335, 0.579) + 0.6, dx = Math.sin(a0), dz = Math.cos(a0);
  cam.position.set(dx * r, eye - 0.05, dz * r); cam.lookAt(0, eye + 0.012, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); light(time); playerUniforms.uWet.value = wet;
  const P = new THREE.PerspectiveCamera((Math.atan(H / fine / 2 / r) * 360) / Math.PI, W / H, 0.1, 50); P.setViewOffset(W, H, aim[0], aim[1], W, H); const M = new THREE.Matrix4().makeRotationY(a0 - (turn * Math.PI) / 180);
  who.show(LOOKS.calm[0].v); const tris: Tri[] = [], RT: Record<string, any> = { uKit: () => [0.5, 0.02, 0.03, 1], uNum: () => [0, 0, 0, 1], uMask: MASK, uMask2: MASK2, uKnit: () => [0.5, 0.5, 0.5, 0.5], uFold: () => [0.5, 0.5, 0.5, 0.5], normalMap: () => [0.5, 0.5, 1, 1] }, u = { ...Object.fromEntries(Object.entries(who.u).filter(([k]) => !(k in RT))), diffuse: [1, 1, 1] };
  const add = (q: Pair, g: THREE.BufferGeometry, m: THREE.Matrix4, names: string[], hair = false) => {
    const mv = cam.matrixWorldInverse.clone().multiply(m); feed(q.v, { modelMatrix: [...m.elements], modelViewMatrix: [...mv.elements], viewMatrix: [...cam.matrixWorldInverse.elements], projectionMatrix: [...P.projectionMatrix.elements], normalMatrix: [...new THREE.Matrix3().getNormalMatrix(mv).elements], normalMapTransform: [1, 0, 0, 0, 1, 0, 0, 0, 1], cameraPosition: cam.position.toArray(), isOrthographic: false });
    const made = new Map<number, { s: number[]; v: Record<string, any> }>(), ix = g.index!.array, Y = g.attributes.position, R = g.attributes.region, d = g.drawRange;
    const corner = (i: number) => { let c = made.get(i); if (!c) { for (const n of names) { const v = read(g, n, i); q.v.set(n, v.length === 1 ? v[0] : v); } q.v.run(); const e = q.v.get('gl_Position') as number[]; made.set(i, (c = { s: [((e[0] / e[3]) * 0.5 + 0.5) * W, (0.5 - (e[1] / e[3]) * 0.5) * H, 1 / e[3]], v: Object.fromEntries(q.into.map((n) => [n, q.v.get(n)])) })); } return c; };
    for (let i = d.start; i < Math.min(ix.length, d.start + d.count); i += 3) {
      const T = [ix[i], ix[i + 1], ix[i + 2]]; if (!hair && !T.every((v) => Y.getY(v) > 1.42)) continue; const c = T.map(corner), [a, b, e] = c.map((x) => x.s), A = (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]);
      if (Math.abs(A) > 1e-9 && (A < 0 || hair)) tris.push({ q, s: [a, b, e], v: c.map((x) => x.v), front: A < 0, hair, reg: hair ? 0 : R.getX(T[2]) });
    }
  };
  for (const [q, g] of [[skin, who.mesh.geometry], [eyes, who.eyes.geometry]] as const) { feed(q.v, u); feed(q.f, u); for (const k in RT) if (q.f.io.some((x) => x.n === k)) q.f.set(k, RT[k]); add(q, g, M, ['position', 'normal', 'uv', 'tangent', 'region']); }
  const body = tris.length, mat = who.hair!.material as THREE.MeshStandardMaterial, J = new THREE.Vector3(), hq = 'CURLS' in (mat.defines ?? {}) ? curls : straight; who.root.updateMatrixWorld(true); who.rig.bones.by.head.getWorldPosition(J).divide(who.root.scale);
  feed(hq.f, { uWet: wet, diffuse: mat.color.toArray() }); add(hq, who.hair!.geometry, M.clone().multiply(new THREE.Matrix4().makeTranslation(J.x, J.y, J.z)), ['position', 'normal', 'edge'], true);
  // who is in front where; hair may end within a pixel, so all of its layers are kept
  const N = W * H, front = new Int32Array(N).fill(-1), deep = new Float32Array(N), coat: [number, number][][] = Array.from({ length: N }, () => []);
  const part = (t: Tri, x: number, y: number) => { const [a, b, c] = t.s, A = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), u = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / A, v = ((a[0] - x) * (b[1] - y) - (a[1] - y) * (b[0] - x)) / A; return [1 - u - v, u, v]; };
  tris.forEach((t, n) => {
    const [a, b, c] = t.s, lo = (k: number) => Math.max(0, Math.ceil(Math.min(a[k], b[k], c[k]) - 0.5)), hi = (k: number, m: number) => Math.min(m - 1, Math.floor(Math.max(a[k], b[k], c[k]) - 0.5));
    for (let y = lo(1); y <= hi(1, H); y++) for (let x = lo(0); x <= hi(0, W); x++) { const w = part(t, x + 0.5, y + 0.5); if (Math.min(...w) < 0) continue; const z = w[0] * a[2] + w[1] * b[2] + w[2] * c[2], i = y * W + x; if (z <= deep[i]) continue; if (n < body) { deep[i] = z; front[i] = n; } else coat[i].push([z, n]); }
  });
  let shell = 0; const draw = (t: Tri, x: number, y: number): Dot | null => {
    const f = t.q.f, Q = f.quad, run = (k: number) => {
      const w = part(t, x + 0.5 + (k & 1), y + 0.5 - (k >> 1)).map((v, i) => v * t.s[i][2]), s = w[0] + w[1] + w[2], [a, b, c] = t.v, mix = (p: number, q: number, r: number) => (p * w[0] + q * w[1] + r * w[2]) / s, of = (n: string) => (Array.isArray(a[n]) ? a[n].map((_: number, i: number) => mix(a[n][i], b[n][i], c[n][i])) : mix(a[n], b[n], c[n]));
      Q.k = k; for (const n of t.q.into) f.set(n, n === 'vReg' ? c[n] : of(n)); const p = of('vRest'); REST = t.hair ? [p[0] + J.x, p[1] + J.y - 1.705, p[2] + J.z - 0.004] : [p[0], p[1] - 1.705, p[2] - 0.004]; if (t.hair) shell = of('vEdge'); f.run();
    };
    f.set('gl_FrontFacing', t.front); try { Q.rec = true; for (let k = 0; k < 4; k++) try { run(k); } catch (e: any) { if (!e.discard) throw e; } Q.rec = false; run(0); } catch (e: any) { if (e.discard) return null; throw e; } const c = f.get('gl_FragColor') as number[]; return { c: c.slice(0, 3), a: t.hair ? Math.round(c[3] * 4) / 4 : 1, p: REST, shell: 0 };
  };
  // a pixel has four samples, and the edge of the hair may take some of them
  return { W, H, d: Array.from({ length: N }, (_, i) => {
    const x = i % W, y = Math.floor(i / W), c = [0, 0, 0]; let left = 1, most = 0, top: Dot | null = null; const lay = (d: Dot) => { for (let k = 0; k < 3; k++) c[k] += d.c[k] * d.a * left; left *= 1 - d.a; };
    for (const [z, n] of coat[i].sort((a, b) => b[0] - a[0])) { if (z <= deep[i] || !left) break; const d = draw(tris[n], x, y); if (tris[n].front) most = Math.max(most, shell); if (d) { top = d; lay(d); } }
    const a = 1 - left; if (left && front[i] >= 0) { top = draw(tris[front[i]], x, y)!; lay(top); } return top && { c, a, p: (top as Dot).p, shell: most };
  }) };
}
/** tiles side by side, `cols` in a row */
function save(name: string, all: Tile[], cols: number) {
  const { W, H } = all[0], rows = Math.ceil(all.length / cols), w = cols * W, h = rows * H, raw = Buffer.alloc((w * 3 + 1) * h, 96); for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  all.forEach((t, n) => t.d.forEach((d, i) => { if (d) raw.set(seen(d.c).map((v) => Math.max(0, Math.min(255, Math.round(v)))), (Math.floor(n / cols) * H + Math.floor(i / W)) * (w * 3 + 1) + 1 + ((n % cols) * W + (i % W)) * 3); }));
  const part = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b) >>> 0, b.length + 4); return o; }, I = Buffer.alloc(13); I.writeUInt32BE(w, 0); I.writeUInt32BE(h, 4); I.set([8, 2, 0, 0, 0], 8);
  const dir = new URL('../art/cache/portrait/', import.meta.url); mkdirSync(dir, { recursive: true }); writeFileSync(new URL(name + '.png', dir), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', I), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]));
}
for (const p of ALL) for (const x of [p.v, p.f]) try { x.run(); } catch { /* only its constants are needed */ }
const l8 = (d: Dot) => lum(seen(d.c)), dots = (t: Tile) => t.d.filter((d): d is Dot => !!d), hairOf = (t: Tile) => dots(t).filter((d) => d.a === 1).map((d) => lum(d.c)), cheek = (t: Tile) => at(dots(t).filter((d) => !d.a && !d.shell && d.p[2] > 0.02 && d.p[1] < -0.012 && d.p[1] > -0.045).map(l8), 0.5);

console.log('\n1. KABUĞUN ALTI: gündüz, dört yandan');
const sides = CREW.map((m) => (m === DORUK ? [10, 48, 95, 150] : [48, 100]).map((turn) => shoot(m, { turn })));
{
  // where there is room for more than a millimetre of hair, no patch may be nearer to the brightness of his cheek than to that of his hair. Beside a crest he is shaved, there only bare skin counts
  const holes = sides.map((l, i) => { let n = 0, all = 0; for (const t of l) { const dark = at(dots(t).filter((d) => d.a === 1).map(l8), 0.5), top = dark + (cheek(t) - dark) * (kind(CREW[i]) === 'mohawk' ? 0.85 : 0.5); for (const d of dots(t)) if (d.shell > 1) { all++; if (d.a < 0.75 && l8(d) > top) n++; } } return n / all; }); check('saçın içinden çıplak ten görünmez', Math.max(...holes) < 0.004, CREW.map((m, i) => `${kind(m)} ${pc(holes[i])}`).join(', '));
  check('her nokta geçerli bir renktir', sides.flat().every((t) => dots(t).every((d) => d.c.every((v) => Number.isFinite(v) && v >= 0))));
}

console.log('\n2. SAÇ ÇİZGİSİ: 0,5 mm\'lik noktalarla alın ve şakak');
const near = { fine: 2000, size: [250, 290] as [number, number] }, MEN = [DORUK, RUZGAR, YAMAN], brows = MEN.map((m) => shoot(m, { ...near, turn: 0, aim: [0, -150] })), temples = MEN.map((m) => shoot(m, { ...near, turn: 80, aim: [-10, -50] }));
{
  // from skin to hair, one line of pixels after the other: over how many millimetres, and does the next line do the same?
  const edge = (t: Tile, across: boolean) => { const mm: number[] = [], where: number[] = [], [n, len] = across ? [t.H, t.W] : [t.W, t.H]; for (let i = 0; i < n; i++) { const l = Array.from({ length: len }, (_, k) => t.d[across ? i * t.W + k : (len - 1 - k) * t.W + i]).filter((d): d is Dot => !!d && (across ? d.p[1] > 0.012 && d.p[1] < 0.055 && d.p[2] > 0.012 : d.p[1] > 0.045 && d.p[1] < 0.085)).map(l8); if (l.length < 20) continue; const lo = at(l, 0.05), hi = at(l, 0.8), k = l.map((v) => (v - lo) / (hi - lo)), a = k.findIndex((v) => v < 0.75), b = k.findLastIndex((v) => v > 0.25); if (a < 0 || hi < 2 * lo) continue; mm.push((Math.max(0, b - a) + 1) / 2); where.push(a / 2); } const jump = where.slice(4).map((v, i) => Math.abs(v - where[i])); return [at(mm, 0.5), jump.reduce((s, v) => s + v, 0) / jump.length]; };
  const A = brows.map((t) => edge(t, false)), B = temples.map((t) => edge(t, true)), txt = (l: number[][]) => l.map(([w, j], i) => `${kind(MEN[i])} ${w.toFixed(1)} mm (±${j.toFixed(1)})`).join(', '); check('alında tek bir kesik çizgi yok, kıl kıl biter', A.every(([w, j]) => w >= 2.5 && j > 0.4), txt(A)); check('şakakta da öyle', B.every(([w, j]) => w >= 2 && j > 0.4), txt(B));
}
{ // the paint under it: only where hair grows, and not on the ears
  const paint = (m: Man, [x, y, z]: V, roots = true) => { feed(skin.f, m.u); if (!roots) skin.f.set('uRoots', [0, 0.067]); return lum(skin.f.fn('headSkin')([x, y + 1.705, z + 0.004], [x, y, z], 0.0004, [1, 0, 0, 1], [0, 0], [0.01, 0.007, 0.005], 0, 0.4, 0.3, [0.6, 0.35, 0.24])[1]); }, spot = (m: Man, c: V, roots = true) => at(Array.from({ length: 60 }, (_, i) => paint(m, [c[0], c[1] + ((i % 10) - 5) * 0.0004, c[2] + (Math.floor(i / 10) - 3) * 0.0004], roots)), 0.5);
  const bare: V[] = [[0.084, 0.005, -0.010], [0.082, 0.020, -0.008], [0, 0.050, 0.090], [0.050, -0.030, 0.060], [0.030, 0.017, 0.080], [0, -0.075, -0.060]], under: V[] = [[0.072, 0.022, 0.012], [0.066, 0.050, 0.024], [0, 0.076, 0.092], [0.030, -0.030, -0.080]], w = (m: Man, l: V[]) => l.map((c) => spot(m, c) / spot(m, c, false));
  const free = w(DORUK, bare), dark = w(DORUK, under); check('dipteki kısa saç kulağa, alına ve yanağa taşmaz', free.every((v) => v > 0.97), free.map((v) => v.toFixed(2)).join(', ')); check('saçın altında deri koyudur', dark.every((v) => v < 0.35), dark.map((v) => v.toFixed(2)).join(', ')); check('yanları kazınmış saça dokunmaz', w(CREW[3], under).every((v) => v === 1));
}

console.log('\n3. BİÇİM VE MALİYET');
{
  const pack = await loadPack('hair'); const rim: number[] = [], was: number[] = []; let same = true, tall = 0; const LINE = 0.3;
  /** how thick the hair is within 3 mm of its line, measured along the skin */
  const ledge = (g: THREE.BufferGeometry, e: (i: number) => number) => { const p = g.attributes.position, ix = g.index!.array, l: number[] = []; for (let i = 0; i < ix.length; i++) { const a = ix[i], b = ix[i % 3 === 2 ? i - 2 : i + 1]; if (e(a) > LINE || e(b) <= LINE) continue; const way = Math.sqrt(Math.max(0, ((p.getX(a) - p.getX(b)) ** 2 + (p.getY(a) - p.getY(b)) ** 2 + (p.getZ(a) - p.getZ(b)) ** 2) * 1e6 - (e(b) - e(a)) ** 2)); if ((way * (e(b) - LINE)) / (e(b) - e(a)) < 3) l.push(e(b)); } return Math.max(...l); };
  for (const m of CREW) for (const l of [0, 1] as const) { m.setLod(l); const g = m.hair!.geometry, raw = packGeometry(pack, kind(m) + l), top = (q: THREE.BufferGeometry) => Math.max(...Array.from({ length: q.attributes.position.count }, (_, i) => q.attributes.position.getY(i))); rim.push(ledge(g, (i) => g.attributes.edge.getX(i))); was.push(ledge(raw, (i) => raw.attributes.normal.getW(i) * 12)); same &&= g.index!.count === raw.index!.count && g.attributes.position.count === raw.attributes.position.count; tall = Math.max(tall, Math.abs(top(g) - top(raw))); m.setLod(0); }
  check('saç alında kep gibi kabarmadan başlar', Math.max(...rim) < 2.6 && Math.max(...rim) < 0.4 * Math.max(...was), `çizgiye 3 mm kala en çok ${CREW.map((m, i) => `${kind(m)} ${was[i * 2].toFixed(1)} → ${rim[i * 2].toFixed(1)} (${rim[i * 2 + 1].toFixed(1)})`).join(', ')} mm`); check('modelin boyu ve üçgen sayısı aynı kalır', same && tall < 1e-4);
  const mats = CREW.map((m) => m.hair!.material as THREE.Material); check('saç tek çizimdir, iki program bütün saçlara yeter', new Set(mats.map((m) => m.customProgramCacheKey())).size === 2 && mats.every((m) => !m.transparent && m.alphaToCoverage) && player('DORUK').hair!.material === mats[0], `bütün oyuncu modelleri ${LOAD.toFixed(0)} ms'de hazır`);
  // where the mesh changes for the simple one, 210 pixels a man, his hair must not jump
  const area = (m: Man, l: 0 | 1) => { m.setLod(l); const n = dots(shoot(m, { turn: 48, fine: 117, size: [44, 44] })).reduce((s, d) => s + d.a, 0); m.setLod(0); return n; }, jump = CREW.map((m) => area(m, 1) / area(m, 0)); check('uzaktaki sade modele geçerken saç büyümez, küçülmez', jump.every((v) => Math.abs(v - 1) < 0.08), jump.map((v) => v.toFixed(2)).join(', '));
}

console.log('\n4. KURU VE ISLAK: gece, ışıkların altında');
const rain = [RUZGAR, DORUK].map((m) => [0.35, 0.85].map((wet) => shoot(m, { turn: 48, time: 'night', wet })));
{
  const m = rain.map((l) => l.map(hairOf)), mid = m.map((l) => l.map((a) => at(a, 0.5))), shine = m.map((l) => l.map((a) => at(a, 0.98) / at(a, 0.5))); check('ıslak saç koyulaşır ve parlar, kurusu mattır', mid.every(([d, w]) => w < 0.92 * d) && shine.every(([d, w]) => w > 1.1 * d), shine.map(([d, w], i) => `${kind([RUZGAR, DORUK][i])} parlaklık ${d.toFixed(1)} → ${w.toFixed(1)}, koyuluk ${(mid[i][1] / mid[i][0]).toFixed(2)}`).join(', '));
}
save('saclar', [...brows.slice(0, 2), ...temples.slice(0, 2), ...sides[0], ...sides.slice(1).flat(), ...rain.flat()], 4);      // art/cache/portrait: forehead and temple up close, DORUK from four sides, the others from two, then dry and wet at night
console.log(`${bad ? `\n${bad} HATA` : '\nhepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} sn`); if (bad) process.exitCode = 1;
