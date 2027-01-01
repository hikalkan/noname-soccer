// node --experimental-transform-types tools/portrait.ts - faces in the light of a real match without a browser: the real shaders draw real heads under the real lamps, day, evening and night, and the numbers say whether anybody can be recognised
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
const { airU, Daylight, ROOF } = await import('../src/render/daylight.ts'), { SD } = await import('../src/render/stadium.ts'), { HAIRS, loadPlayers, PlayerView } = await import('../src/player/view.ts'), { TEAMS } = await import('../src/player/kit.ts'), { LOOKS } = await import('../src/player/face.ts'); await loadPlayers();
type V = [number, number, number]; type Time = 'day' | 'evening' | 'night'; type Mood = keyof typeof LOOKS;
const lum = (c: ArrayLike<number>) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length), at = (a: number[], q: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))], step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---- the people, as actors.ts makes them
const HC = ['#15100c', '#2a1a10', '#4a2c16', '#100d0b', '#0c0a0a', '#6b4423'], own = (i: number, n: number) => { const x = Math.sin(i * 12.9898 + n * 78.233 + 4.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
const player = (name: string) => { const t = TEAMS.find((q) => q.players.includes(name))!, i = t.players.indexOf(name), k = t.cast ?? 0, f = i + k * 11 + t.name.length * 31; return new PlayerView(t.kit, { face: [own(f, 1), own(f, 2), own(f, 3), own(f, 4)], skin: t.skin[i], hair: HAIRS[(i * 3 + k * 5 + 1) % 8], hairColor: HC[(i * 5 + k * 2) % 6], beard: [0.2, 0.9, 0, 0.55, 0.1, 0.85, 0][(i + k * 3) % 7], fade: i % 3 ? 0.9 : 0.4, boots: '#222222', height: 1, bulk: 1, num: 9, name: '' }); };
type Man = ReturnType<typeof player>;

// ---- the programs of the game
const NUMS: Record<string, number> = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }; for (const k of 'NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ')) NUMS[k] = 0;
const VERT = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; attribute vec3 position, normal; attribute vec2 uv; attribute vec4 tangent;\n', FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; vec4 linearToOutputTexel(vec4 v){ return v; }\n', C = THREE.ShaderChunk as any;
const ENV = { USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '', OPAQUE: '' }, BODY = { USE_NORMALMAP: '', USE_NORMALMAP_TANGENTSPACE: '', NORMALMAP_UV: 'uv', USE_TANGENT: '' };
interface Pair { v: Program; f: Program; into: string[] }
function build(mat: THREE.Material, defs: Record<string, string>): Pair {
  const s: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; mat.onBeforeCompile(s, null as any); const d = { ...ENV, ...mat.defines, ...defs };
  const v = compile(assemble(VERT + s.vertexShader, C, NUMS), d, 'vertex'), f = compile(assemble(FRAG + s.fragmentShader, C, NUMS), d), out = new Set(v.io.filter((o) => o.q === 'varying').map((o) => o.n)); return { v, f, into: f.io.filter((o) => o.q === 'varying' && out.has(o.n)).map((o) => o.n) };
}
const RUZGAR = player('RÜZGAR'), CURLY = player('HAMMER');
const skin = build(RUZGAR.mat, BODY), eyes = build(RUZGAR.eyes.material as THREE.Material, BODY), straight = build(RUZGAR.hair!.material as THREE.Material, { DOUBLE_SIDED: '' }), curls = build(CURLY.hair!.material as THREE.Material, { DOUBLE_SIDED: '' }), ALL = [skin, eyes, straight, curls];
const plain = (v: any, t = ''): any => { const m = /^vec(\d)\[(\d+)\]$/.exec(t); return m && !Array.isArray(v) ? Array.from({ length: +m[2] }, (_, i) => [...v.slice(i * +m[1], (i + 1) * +m[1])]) : Array.isArray(v) ? v.map((x) => plain(x)) : v?.toArray ? v.toArray() : v; };
const feed = (p: Program, u: Record<string, any>) => { for (const { n, q, t } of p.io) if (q === 'uniform' && n in u) p.set(n, plain(u[n]?.value ?? u[n], t)); };

// ---- his painted masks. Node cannot read the pictures, so the same regions are drawn from where they lie on the resting head: x, y, z from between the eyes
let REST: V = [0, 0, 0];
const MASK = () => { const [x, y, z] = REST, ax = Math.abs(x), arch = 1 - (x / 0.0262) ** 2, lip = z > 0.055 && arch > 0 ? step(0.0112 * arch + 0.0008, 0.0098 * arch, y + 0.0712 > 0 ? (y + 0.0712) * 1.05 : (-y - 0.0712) * 0.86) : 0, pit = 0.42 * Math.exp(-(((ax - 0.021) / 0.013) ** 2) - ((y - 0.008) / 0.010) ** 2); return [z > 0.03 ? 1 - pit : 1, 0, lip, 1]; };
const MASK2 = () => { const [x, y, z] = REST, ax = Math.abs(x), top = ax < 0.034 ? -0.049 - 0.25 * ax : ax < 0.055 ? -0.0575 + (ax - 0.034) * 0.5 : Math.min(-0.002, -0.047 + (ax - 0.055) * 3.6), line = z > 0.012 ? 0.069 - 0.10 * Math.max(0, ax - 0.045) : z > 0.002 ? -0.004 : z > -0.03 ? 0.036 : -0.055; return [z > -0.02 ? step(top + 0.004, top - 0.004, y) * step(-0.135, -0.12, y) : 0, step(line - 0.004, line + 0.006, y) * (ax < 0.081 ? 1 : 0), 0, 1]; };

// ---- the stadium around him
const scene = new THREE.Scene(), sun = new Daylight(scene, 'high'), dome = scene.children.find((o) => (o as any).isHemisphereLight) as THREE.HemisphereLight, k3 = (c: THREE.Color, k: number) => c.toArray().map((v) => v * k);
/** what comes from the sky, the stands, the lawn and the lamps, direction by direction (as in tools/daylight.ts, the stands only roughly) */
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

// ---- a lens in front of him
interface Tri { q: Pair; s: number[][]; v: Record<string, any>[]; front: boolean; reg: number }
interface Dot { c: number[]; /** where on the resting head; hair: seen from its joint */ p: V; /** 0 skin, 1 shirt, 5 eye, 7 tooth, 9 hair */ reg: number }
interface Shot { who: Man; mood: Mood; i: number; time: Time; /** the lens is on the far side of the sun (or of the two stronger masts) */ back: boolean; /** metres from lens to face */ r: number }
/** a tile in pixels, how many metres of him it is high, the height of his eyes */
const W = 144, H = 184, TALL = 0.36, HEAD = 1.70;
const read = (g: THREE.BufferGeometry, n: string, i: number) => { const a = g.attributes[n]; return Array.from({ length: n === 'normal' ? 3 : a.itemSize }, (_, c) => a.getComponent(i, c)); };
/** `rows`: how many lines the whole picture has. The tile only shows every third or so, but each with the pixel size of the real one */
function shoot(o: Shot, rows = 1080): (Dot | null)[] {
  const away = (o.back ? -1 : 1) * (o.time === 'night' ? -1 : 1), S = o.time === 'evening' ? [-0.731, -0.508] : [-0.335, 0.579], l = Math.hypot(...S), dx = (S[0] / l) * away, dz = (S[1] / l) * away, yaw = Math.atan2(dx, dz) - 0.35, spot = o.time === 'evening' ? 20 : 0;      // in the evening he stands where the sun still gets to
  cam.fov = 31; cam.position.set(spot + dx * o.r, HEAD - 0.13, dz * o.r); cam.lookAt(spot, HEAD - 0.02, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); light(o.time);
  const px = (2 * o.r * Math.tan((31 * Math.PI) / 360)) / rows, grid = TALL / H, sub = px / grid, P = new THREE.PerspectiveCamera((Math.atan(TALL / 2 / o.r) * 360) / Math.PI, W / H, 0.1, 50); P.updateProjectionMatrix(); const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(spot, 0, 0);
  o.who.show(LOOKS[o.mood][o.i].v); const tris: Tri[] = [], RT: Record<string, any> = { uKit: () => [0.5, 0.02, 0.03, 1], uNum: () => [0, 0, 0, 1], uMask: MASK, uMask2: MASK2, uKnit: () => [0.5, 0.5, 0.5, 0.5], uFold: () => [0.5, 0.5, 0.5, 0.5], normalMap: () => [0.5, 0.5, 1, 1] }, u = { ...Object.fromEntries(Object.entries(o.who.u).filter(([k]) => !(k in RT))), diffuse: [1, 1, 1] };
  const add = (q: Pair, g: THREE.BufferGeometry, m: THREE.Matrix4, names: string[], use: (i: number) => boolean, two = false) => {
    const mv = cam.matrixWorldInverse.clone().multiply(m); feed(q.v, { modelMatrix: [...m.elements], modelViewMatrix: [...mv.elements], viewMatrix: [...cam.matrixWorldInverse.elements], projectionMatrix: [...P.projectionMatrix.elements], normalMatrix: [...new THREE.Matrix3().getNormalMatrix(mv).elements], normalMapTransform: [1, 0, 0, 0, 1, 0, 0, 0, 1], cameraPosition: cam.position.toArray(), isOrthographic: false });
    const made = new Map<number, { s: number[]; v: Record<string, any> }>(), corner = (i: number) => { let c = made.get(i); if (!c) { for (const n of names) q.v.set(n, read(g, n, i).length === 1 ? read(g, n, i)[0] : read(g, n, i)); q.v.run(); const e = q.v.get('gl_Position') as number[]; made.set(i, (c = { s: [((e[0] / e[3]) * 0.5 + 0.5) * W, (0.5 - (e[1] / e[3]) * 0.5) * H, 1 / e[3]], v: Object.fromEntries(q.into.map((n) => [n, q.v.get(n)])) })); } return c; }, ix = g.index!.array, R = g.attributes.region, d = g.drawRange;
    for (let i = d.start; i < Math.min(ix.length, d.start + d.count); i += 3) { const T = [ix[i], ix[i + 1], ix[i + 2]]; if (!T.every(use)) continue; const c = T.map(corner), [a, b, e] = c.map((x) => x.s), A = (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]); if (Math.abs(A) < 1e-9 || (A > 0 && !two)) continue; tris.push({ q, s: [a, b, e], v: c.map((x) => x.v), front: A < 0, reg: R ? R.getX(T[2]) : 9 }); }
  };
  for (const q of [skin, eyes]) { feed(q.v, u); feed(q.f, u); for (const k in RT) if (q.f.io.some((x) => x.n === k)) q.f.set(k, RT[k]); }
  const g = o.who.mesh.geometry, high = (i: number) => g.attributes.position.getY(i) > 1.42; for (const [q, x] of [[skin, g], [eyes, o.who.eyes.geometry]] as const) add(q, x, M, ['position', 'normal', 'uv', 'tangent', 'region'], high); const body = tris.length;
  const h = o.who.hair!, mat = h.material as THREE.MeshStandardMaterial, joint = o.who.rig.bones.list.find((b) => b === o.who.rig.bones.by.head)!, J = new THREE.Vector3(); { o.who.root.updateMatrixWorld(true); joint.getWorldPosition(J); J.divide(o.who.root.scale); } const hq = 'CURLS' in (mat.defines ?? {}) ? curls : straight; feed(hq.f, { diffuse: mat.color.toArray() }); add(hq, h.geometry, M.clone().multiply(new THREE.Matrix4().makeTranslation(J.x, J.y, J.z)), ['position', 'normal', 'edge'], () => true, true);
  // ---- who is in front where; hair may have holes, so all of its layers are kept
  const N = W * H, front = new Int32Array(N).fill(-1), deep = new Float32Array(N), coat: [number, number][][] = Array.from({ length: N }, () => []), part = (t: Tri, x: number, y: number) => { const [a, b, c] = t.s, A = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), u = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / A, v = ((a[0] - x) * (b[1] - y) - (a[1] - y) * (b[0] - x)) / A; return [1 - u - v, u, v]; };
  tris.forEach((t, n) => { const [a, b, c] = t.s, lo = (k: number) => Math.max(0, Math.ceil(Math.min(a[k], b[k], c[k]) - 0.5)), hi = (k: number, m: number) => Math.min(m - 1, Math.floor(Math.max(a[k], b[k], c[k]) - 0.5)); for (let y = lo(1); y <= hi(1, H); y++) for (let x = lo(0); x <= hi(0, W); x++) { const w = part(t, x + 0.5, y + 0.5); if (w[0] < 0 || w[1] < 0 || w[2] < 0) continue; const z = w[0] * a[2] + w[1] * b[2] + w[2] * c[2], i = y * W + x; if (n < body) { if (z > deep[i]) { deep[i] = z; front[i] = n; } } else if (z > deep[i]) coat[i].push([z, n]); } });
  const draw = (t: Tri, x: number, y: number): Dot | null => {
    const f = t.q.f, Q = f.quad, run = (k: number) => { const w = part(t, x + 0.5 + (k & 1) * sub, y + 0.5 - (k >> 1) * sub).map((v, i) => v * t.s[i][2]), s = w[0] + w[1] + w[2], [a, b, c] = t.v; Q.k = k; for (const n of t.q.into) { const mix = (p: number, q: number, r: number) => (p * w[0] + q * w[1] + r * w[2]) / s; f.set(n, n === 'vReg' ? c[n] : Array.isArray(a[n]) ? a[n].map((_: number, i: number) => mix(a[n][i], b[n][i], c[n][i])) : mix(a[n], b[n], c[n])); if (n === 'vRest') { const r = a[n].map((_: number, i: number) => mix(a[n][i], b[n][i], c[n][i])); REST = t.reg === 9 ? r : [r[0], r[1] - 1.705, r[2] - 0.004]; } } f.run(); };
    f.set('gl_FrontFacing', t.front); try { Q.rec = true; for (let k = 0; k < 4; k++) try { run(k); } catch (e: any) { if (!e.discard) throw e; } Q.rec = false; run(0); } catch (e: any) { if (e.discard) return null; throw e; } return { c: f.get('gl_FragColor').slice(0, 3), p: REST, reg: t.reg };
  };
  return Array.from({ length: N }, (_, i) => { const x = i % W, y = Math.floor(i / W); for (const [z, n] of coat[i].sort((a, b) => b[0] - a[0])) { if (z <= deep[i]) break; const d = draw(tris[n], x, y); if (d) return d; } return front[i] < 0 ? null : draw(tris[front[i]], x, y); });
}
/** tiles side by side, `cols` in a row */
function save(name: string, all: (Dot | null)[][], cols: number) {
  const rows = Math.ceil(all.length / cols), w = cols * W, h = rows * H, raw = Buffer.alloc((w * 3 + 1) * h, 96); for (let y = 0; y < h; y++) raw[y * (w * 3 + 1)] = 0;
  all.forEach((t, n) => t.forEach((d, i) => { if (d) raw.set(seen(d.c).map((v) => Math.max(0, Math.min(255, Math.round(v)))), (Math.floor(n / cols) * H + Math.floor(i / W)) * (w * 3 + 1) + 1 + ((n % cols) * W + (i % W)) * 3); }));
  const part = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b) >>> 0, b.length + 4); return o; }, I = Buffer.alloc(13); I.writeUInt32BE(w, 0); I.writeUInt32BE(h, 4); I.set([8, 2, 0, 0, 0], 8);
  const dir = new URL('../art/cache/portrait/', import.meta.url); mkdirSync(dir, { recursive: true }); writeFileSync(new URL(name + '.png', dir), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', I), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]));
}

for (const p of ALL) for (const x of [p.v, p.f]) try { x.run(); } catch { /* only its constants are needed */ }
const OWN = ALL.map((p) => p.f.fn('fill')), dark = <T>(f: () => T): T => { for (const p of ALL) p.f.stub('fill', () => [0, 0, 0]); const r = f(); ALL.forEach((p, i) => p.f.stub('fill', OWN[i])); return r; };      // without the lamp and the reflector
/** dots of a region inside of a box on the resting head */
const zone = (s: (Dot | null)[], reg: number, x: [number, number] = [0, 9], y: [number, number] = [-9, 9]) => s.filter((d): d is Dot => !!d && d.reg === reg && (reg > 0 || d.p[2] > 0.05) && Math.abs(d.p[0]) > x[0] && Math.abs(d.p[0]) < x[1] && d.p[1] > y[0] && d.p[1] < y[1]), light8 = (l: Dot[]) => l.map((d) => lum(seen(d.c))), cheeks = (s: (Dot | null)[]) => zone(s, 0, [0, 0.05], [-0.042, -0.008]), txt = (a: number[], n = 0) => a.map((x) => x.toFixed(n)).join(', ');

console.log('\n1. YÜZLER: güneşe karşı, güneşte ve akşam');
const CAST = [RUZGAR, player('FAÍSCA'), player('WOLKE')], close = CAST.map((who) => { const o: Shot = { who, mood: 'calm', i: 0, time: 'day', back: true, r: 1.14 }; return { bare: dark(() => shoot(o)), against: shoot(o), sunny: shoot({ ...o, back: false }), dusk: shoot({ ...o, time: 'evening' }) }; });
{
  const m = (s: (Dot | null)[]) => at(light8(cheeks(s)), 0.5), a = close.map((c) => m(c.against)), b = close.map((c) => m(c.sunny)), n = close.map((c) => m(c.bare)); check('güneşe karşı çekilen yüz okunur ama güneştekinden parlak olmaz', a.every((v, i) => v > 0.62 * b[i] && v < 0.98 * b[i] && v > 1.3 * n[i]), `ışıksız ${txt(n)}; karşıda ${txt(a)}; güneşte ${txt(b)}`);
  const brow = close.map((c) => m(c.against) - at(light8(zone(c.against, 0, [0.02, 0.042], [0.011, 0.022])), 0.2)), eye = close.map((c) => { const l = light8(zone(c.against, 5)); return at(l, 0.9) - at(l, 0.1); }); check('kaş tenden, göz akı gözbebeğinden ayrılır', brow[0] > 40 && brow[1] > 12 && brow[2] > 40 && eye.every((v) => v > 60), `kaşta ${txt(brow)}, gözde ${txt(eye)} basamak`);
  const share = (c: number[]) => c.map((v) => v / (c[0] + c[1] + c[2])), own1 = (w: Man) => share((w.u.uSkin.value as THREE.Color).toArray()), off = (w: Man, s: (Dot | null)[]) => { const l = cheeks(s), q = share([0, 1, 2].map((k) => mean(l.map((d) => d.c[k])))); return Math.max(...own1(w).map((v, k) => Math.abs(v - q[k]))); }, far = close.map((c, i) => off(CAST[i], c.against)), sun1 = close.map((c, i) => off(CAST[i], c.sunny)), top = Math.max(...close.flatMap((c) => [c.against, c.sunny, c.dusk].map((s) => at(light8(cheeks(s)), 0.98))));
  check('ten kendi renginde kalır, solmaz ve patlamaz', far.every((v, i) => v < sun1[i] + 0.03) && top < 235, `kendi renginden sapma ${txt(far, 3)}, güneşte ${txt(sun1, 3)}; en parlak ten ${txt([top])}`);
  const shine = close.map((c) => { const l = zone(c.against, 5); return l.filter((d) => lum(d.c) > 0.9).length / l.length; }); check('gözde küçük bir ışık var, gözün kendisi parlamaz', shine.every((v) => v > 0.002 && v < 0.08), `gözün yüzde ${txt(shine.map((v) => v * 100), 1)}'i`);
  const wet = close.flatMap((c) => [c.against, c.sunny, c.dusk].map((s) => { const l = zone(s, 9).map((d) => lum(d.c)); return at(l, 0.98) / at(l, 0.5); })); check('saç ıslak bir kabuk gibi parlamaz', Math.max(...wet) < 14, `en parlak tel ortancanın en çok ${txt([Math.max(...wet)], 1)} katı`);
}

console.log('\n2. İFADELER: gece, 3,2 metreden');
const MOODS = [['calm', 0], ['joy', 0], ['sad', 1], ['angry', 0]] as const, acts = MOODS.map(([mood, i]) => shoot({ who: RUZGAR, mood, i, time: 'night', back: true, r: 3.2 }));
{
  const gap = (a: (Dot | null)[], b: (Dot | null)[]) => mean(a.flatMap((d, i) => { const e = b[i]; return d && e && d.reg < 9 && e.reg < 9 && d.p[2] > 0.05 && ((d.p[1] > 0 && d.p[1] < 0.05) || (d.p[1] < -0.05 && d.p[1] > -0.1)) ? [Math.abs(lum(seen(d.c)) - lum(seen(e.c)))] : []; })), l = MOODS.flatMap(([a], i) => MOODS.slice(i + 1).map(([b], j) => ({ n: `${a}/${b}`, d: gap(acts[i], acts[i + 1 + j]) }))).sort((a, b) => a.d - b.d); check('sevinç, üzüntü ve öfke kaşta ve ağızda birbirinden ayrılır', l[0].d > 5, l.map((x) => `${x.n} ${x.d.toFixed(0)}`).join(', '));
}

console.log('\n3. MAÇ KAMERASI');
{
  const o: Shot = { who: RUZGAR, mood: 'run', i: 0, time: 'day', back: true, r: 8.6 }, a = shoot(o), b = dark(() => shoot(o)), n = a.filter((d, i) => d && d.c.some((v, k) => v !== b[i]!.c[k])).length; check('uzaktaki oyuncuya tek bir piksel ışık eklenmez', n === 0 && zone(a, 0).length > 1000 && zone(a, 9).length > 1000, `resim onun durduğu yerde 4,8 m yüksek: ${n} farklı nokta`);      // in play nobody is nearer than that, see follow.ts
}
save('yuzler', [...close.flatMap((c) => [c.bare, c.against, c.sunny, c.dusk]), ...acts], 4);      // art/cache/portrait: a row per man (without lamp and reflector, against the sun, in the sun, evening), then calm, joy, sadness and anger at night
console.log(`${bad ? `\n${bad} HATA` : '\nhepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} sn`); if (bad) process.exitCode = 1;
