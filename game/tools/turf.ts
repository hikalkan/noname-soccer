// node tools/turf.ts - the turf without a browser: its shaders compile and really run, the green is green, wet is not dry, a boot leaves one print per step and the weather keeps to its budget
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assemble, compile, type Program } from './glsl.ts';

{ let s = 11; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; }      // the same patches of grass every time
let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); };
registerHooks({ load(url, ctx, next) {
  if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx); return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
const { Pitch } = await import('../src/render/pitch.ts'), { Marks, MAP } = await import('../src/render/marks.ts'), { Fx } = await import('../src/render/fx.ts'), { stride, duty, BIG } = await import('../src/game/gait.ts');
const mix = (a: number, b: number, t: number) => a + (b - a) * t, smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

console.log('\n1. GÖLGELENDİRİCİLER');
const NUMS: Record<string, number> = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }, C = THREE.ShaderChunk as any; for (const k of 'NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ')) NUMS[k] = 0;
const VERT = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; varying float ptSize;\n', FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; uniform vec2 ptCoord; vec4 linearToOutputTexel(vec4 v){ return v; }\n', ENV = { USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '', OPAQUE: '' };
function build(mat: THREE.Material, defs: Record<string, string> = {}) {
  const own = mat as THREE.ShaderMaterial, s: any = own.isShaderMaterial ? own : { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }, d = { ...ENV, ...mat.defines, ...defs }; if (!own.isShaderMaterial) mat.onBeforeCompile(s, null as any);
  const vs = s.vertexShader.replaceAll('gl_PointSize', 'ptSize'), inputs = ['vec3 position', 'vec3 normal', 'vec2 uv'].filter((a) => !new RegExp(`attribute[^;]*\\b${a.split(' ')[1]}\\b`).test(vs)).map((a) => `attribute ${a};`).join(' ');
  return { v: compile(assemble(VERT + inputs + '\n' + vs, C, NUMS), d, 'vertex'), f: compile(assemble(FRAG + s.fragmentShader.replaceAll('gl_PointCoord', 'ptCoord'), C, NUMS), d) };
}
const tries = <T>(name: string, f: () => T): T => { try { const r = f(); check(name, true); return r; } catch (e: any) { check(name, false, e.message); process.exit(1); } };
const scenes = await Promise.all((['high', 'low'] as const).map(async (q) => { const p = new Pitch(); await p.init(new THREE.Scene(), q); return p; })), pitch = scenes[0], ground = tries('zemin derlenir (tam ve sade)', () => { build(scenes[1].mesh.material as THREE.Material); return build(pitch.mesh.material as THREE.Material).f; });
tries('bıçaklar derlenir', () => build(pitch.blades.material as THREE.Material, { DOUBLE_SIDED: '' })); const stamps = (pitch.marks as any).scene.children.map((m: THREE.Mesh) => m.material) as THREE.ShaderMaterial[];
const press = tries('izler, yağmur, kar ve parçacıklar derlenir', () => { const s = new THREE.Scene(); new Fx(s, 'high'); s.traverse((o: any) => { if (o.material?.isShaderMaterial) build(o.material); }); return stamps.map((m) => build(m))[1]; });
const grade = compile('uniform sampler2D inputBuffer; uniform float aspect; uniform vec4 src; uniform vec2 at;\n' + /const GRADE = [^`]*`([\s\S]*?)`;/.exec(readFileSync(new URL('../src/render/post.ts', import.meta.url), 'utf8'))![1] + '\nvoid main(){ vec4 o; mainImage(src, at, o); gl_FragColor = o; }');

// ---- the memory of the turf, printed by its own shader
const W = 3072, H = 1968, map = new Float32Array(W * H * 2);
/** prints what waits in `m` */
function flush(m: InstanceType<typeof Marks>) {
  for (let i = 0; i < m.n; i++) {
    const P: any[] = []; press.v.set('a', [...m.a.array.slice(i * 4, i * 4 + 4)]); press.v.set('b', [...m.b.array.slice(i * 4, i * 4 + 4)]); for (const q of [[-1, -1, 0], [1, -1, 0], [-1, 1, 0]]) { press.v.set('position', q); press.v.run(); const g = press.v.get('gl_Position'); P.push([(g[0] * 0.5 + 0.5) * W, (g[1] * 0.5 + 0.5) * H, press.v.get('vQ')]); } for (const k of ['vH', 'vK', 'vR']) press.f.set(k, press.v.get(k));
    const [o, a, b] = P, ux = a[0] - o[0], uy = a[1] - o[1], vx = b[0] - o[0], vy = b[1] - o[1], D = ux * vy - uy * vx, box = (c: number, n: number) => { const e = [o[c], a[c], b[c], a[c] + b[c] - o[c]]; return [Math.max(0, Math.floor(Math.min(...e))), Math.min(n - 1, Math.max(...e))]; }, [x0, x1] = box(0, W), [y0, y1] = box(1, H);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const X = x + 0.5 - o[0], Y = y + 0.5 - o[1], s = (X * vy - Y * vx) / D, t = (Y * ux - X * uy) / D; if (s < 0 || t < 0 || s >= 1 || t >= 1) continue; press.f.set('vQ', [0, 1].map((c) => o[2][c] + (a[2][c] - o[2][c]) * s + (b[2][c] - o[2][c]) * t)); press.f.run(); const c = press.f.get('gl_FragColor'), j = (y * W + x) * 2; map[j] = Math.min(1, map[j] + c[0]); map[j + 1] = Math.max(map[j + 1], c[3]); }
  } m.n = 0;
}
const lerp2 = (d: ArrayLike<number>, w: number, h: number, n: number, uv: number[], loop: boolean, k = 1) => { const x = uv[0] * w - 0.5, y = uv[1] * h - 0.5, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, at = (a: number, b: number, c: number) => (loop || (a >= 0 && b >= 0 && a < w && b < h) ? d[((((b % h) + h) % h) * w + (((a % w) + w) % w)) * n + c] * k : 0); return Array.from({ length: n }, (_, c) => mix(mix(at(i, j, c), at(i + 1, j, c), fx), mix(at(i, j + 1, c), at(i + 1, j + 1, c), fx), fy)); };
const mark = (uv: number[]) => { const [r, a] = lerp2(map, W, H, 2, uv, false); return [r, 0, 0, a]; }, tile = pitch.u.uNoise.value!.image as { data: Uint8Array };

// ---- the ground as a camera sees it, with the real grading on top
const L4 = ([[-54, 42, -46, 1.75, '#eaf2ff'], [54, 42, -46, 1.75, '#f2f5ff'], [-46, 44, 50, 1.28, '#fff3e4'], [46, 44, 50, 1.28, '#fff6ea']] as const).map(([x, y, z, k, c]) => ({ d: new THREE.Vector3(x, y, z).normalize(), c: new THREE.Color(c).multiplyScalar(k).toArray() }));
interface Sky { wet?: number; snow?: number; ball?: number[]; rough?: boolean; h?: number }
/** the colour of the turf at (x, z), linear and as the eye gets it; h = lines on the screen */
function look(eye: number[], to: number[], fov: number, x: number, z: number, s: Sky = {}) {
  const cam = new THREE.PerspectiveCamera(fov, 16 / 9, 0.1, 900); cam.position.set(eye[0], eye[1], eye[2]); cam.lookAt(to[0], to[1], to[2]); cam.updateMatrixWorld(); const V = cam.matrixWorldInverse, n = new THREE.Vector3(x, 0, z).project(cam), h = s.h ?? 810, up = new THREE.Vector3(0, 1, 0).transformDirection(V).toArray(), f = ground, Q = f.quad;
  const U: Record<string, any> = { viewMatrix: [...V.elements], cameraPosition: eye, isOrthographic: false, diffuse: [1, 1, 1], emissive: [0, 0, 0], roughness: 1, metalness: 0, opacity: 1, directionalLights: L4.map((l) => ({ direction: l.d.clone().transformDirection(V).toArray(), color: l.c })), hemisphereLights: [{ direction: up, skyColor: [0.26, 0.34, 0.5], groundColor: [0.02, 0.05, 0.01] }], ambientLightColor: [0, 0, 0], receiveShadow: true, uWet: s.wet ?? 0.35, uSnow: s.snow ?? 0, uSoak: 0.5, uBladeAmt: 0, uFocus: [0, 0, 0], uBall: s.ball ?? [0, 0.1, 60],
    uAlb: () => [0.08, 0.22, 0.03, 1], uNrm: () => (s.rough ? [0.95, 0.5, 0.6, 1] : [0.5, 0.5, 1, 1]), uNoise: (uv: number[]) => lerp2(tile.data, 256, 256, 4, uv, true, 1 / 255), uMark: mark, dfgLUT: () => [0.9, 0.02, 0, 1] };
  for (const { n: k, q } of f.io) if (k in U && q !== 'gl') f.set(k, U[k]); f.stub('getIBLIrradiance', () => [0.1, 0.12, 0.15]); f.stub('getIBLRadiance', () => [0.2, 0.22, 0.26]); f.set('vNormal', up);
  const run = (k: number) => { const p = new THREE.Vector3(n.x + ((k & 1) * 2) / (h * 16 / 9), n.y - ((k >> 1) * 2) / h, 0.5).unproject(cam).sub(cam.position); p.multiplyScalar(-cam.position.y / p.y).add(cam.position); Q.k = k; f.set('vW', p.toArray()); f.set('vViewPosition', p.applyMatrix4(V).negate().toArray()); f.run(); }; Q.rec = true; for (let k = 0; k < 4; k++) run(k); Q.rec = false; run(0);
  const lin = f.get('gl_FragColor').slice(0, 3) as number[]; for (const [k, v] of Object.entries({ src: [...lin, 1], at: [0.5, 0.5], aspect: 1.78, uExpo: 1.14, uSat: 1.12, uCon: 0.34, uCen: [0.5, 0.5] })) grade.set(k, v); grade.set('gl_FragCoord', [400, 300, 0, 1]); grade.run(); return { lin, rgb: (grade.get('gl_FragColor').slice(0, 3) as number[]).map((v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)) };
}
const TV: [number[], number[], number] = [[6, 17, 36], [6, 0, -3], 28], R = (() => { let s = 5; return () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5; })(), lum = (c: number[]) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
/** a patch of a band, in the middle of the picture */
const patch = (x: number, z: number, s: Sky = {}, w = 1.6) => { const a = Array.from({ length: 24 }, () => look(...TV, x + R() * w, z + R() * w, s)); return { rgb: [0, 1, 2].map((c) => mean(a.map((q) => q.rgb[c]))), y: mean(a.map((q) => lum(q.lin))) }; }, hue = ([r, g, b]: number[]) => 60 * (2 + (b - r) / (g - Math.min(r, b)));

console.log('\n2. RENK VE IŞIK');
{
  const band = (x: number) => { const l = [-22, -14, -3, 5, 14].map((z) => patch(x, z)); return { rgb: [0, 1, 2].map((c) => mean(l.map((p) => p.rgb[c]))), y: mean(l.map((p) => p.y)) }; }, light = [-22.2, -11.1, 11.1, 22.2].map(band), dark = [-16.7, -5.5, 5.5, 16.7].map(band), all = [...light, ...dark], hs = all.map((p) => hue(p.rgb)), sat = all.map((p) => 1 - Math.min(...p.rgb) / p.rgb[1]), k = mean(light.map((p) => p.y)) / mean(dark.map((p) => p.y)), own = (l: typeof light) => { const y = l.map((p) => p.y); return (Math.max(...y) - Math.min(...y)) / mean(y); };
  check('kuru çim ne sarı ne camgöbeği', Math.min(...hs) > 102 && Math.max(...hs) < 132 && Math.max(...sat) < 0.78, `ton ${Math.min(...hs).toFixed(0)}–${Math.max(...hs).toFixed(0)}°, doygunluk en çok yüzde ${(100 * Math.max(...sat)).toFixed(0)}`); check('bantlar okunur, ama hiçbiri ötekinin aynısı değil', k > 1.2 && k < 1.7 && own(light) > 0.02 && own(dark) > 0.02 && Math.max(own(light), own(dark)) < 0.25, `açık/koyu ${k.toFixed(2)}, kendi aralarında yüzde ${(100 * own(light)).toFixed(0)} ve ${(100 * own(dark)).toFixed(0)}`);
  // a camera behind the goal looks along the bands: their contrast must turn over gently, not at a line down the middle of the picture
  const turf = ground.fn('turf'), even = [0.5, 0.5, 0.5, 0.5], row = Array.from({ length: 481 }, (_, i) => { const z = (i - 240) * 0.05, at = (x: number) => turf([x, z], even, even, new THREE.Vector3(27 - x, 2, 1.5 - z).normalize().toArray(), 0.01, 0)[0][1] as number; return at(33.3) / at(38.9); }), jump = Math.max(...row.slice(1).map((v, i) => Math.abs(v - row[i]))); check('kaleye bakarken bantlar çizgiyle ters dönmez', jump < 0.03 && Math.max(...row) - Math.min(...row) > 0.1, `5 cm'de en çok ${jump.toFixed(3)}, 24 metrede ${(Math.max(...row) - Math.min(...row)).toFixed(2)}`);
  const sand = Math.max(...Array.from({ length: 30 }, () => { const x = R() * 40, z = R() * 30, a = look(...TV, x, z).lin[1], b = look(...TV, x, z, { rough: true }).lin[1]; return Math.abs(a - b) / a; })); check('uzaktan tek tek bıçaklar parlamaz (kum yok)', sand < 0.01, `en çok yüzde ${(100 * sand).toFixed(2)}`);
  const px = 65 * (28 / 810) * (Math.PI / 180), thin = [[0, -20], [20, -32], [-9.15, 0]].map(([x, z]) => Math.max(...Array.from({ length: 9 }, (_, i) => { const d = ((i - 4) / 8) * px * (z === -32 ? 3.8 : 1); return lum(look(...TV, x + (z === -32 ? 0 : d), z + (z === -32 ? d : 0)).lin); }))); check('tebeşir en uzak köşede bile kopmaz', Math.min(...thin) > 0.45, `en sönük ${Math.min(...thin).toFixed(2)}`);
}
{
  const at = [-11.1, -5.5, 5.5, 11.1], dry = at.map((x) => patch(x, -16)), wet = at.map((x) => patch(x, -16, { wet: 1 })), k = mean(wet.map((p) => p.y)) / mean(dry.map((p) => p.y)), cool = mean(wet.map((p) => hue(p.rgb))) - mean(dry.map((p) => hue(p.rgb))); check('ıslak saha daha koyu ve serin', k > 0.5 && k < 0.9 && cool > 3, `ışığın yüzde ${(100 * k).toFixed(0)}'i, ton +${cool.toFixed(0)}°`);
  const lamps = ground.fn('lamps') as (p: number[], n: number) => number; look(...TV, 0, 0, { wet: 1 }); const col = Array.from({ length: 160 }, (_, i) => mean([0, 1, 2, 3].map((j) => lamps([-8 + i * 0.1, 8 + j * 0.3], 0.5)))), box = col.map((_, i) => mean(col.slice(Math.max(0, i - 6), i + 7))).slice(8, -8), tops = box.filter((v, i) => i > 9 && i < box.length - 10 && v === Math.max(...box.slice(i - 9, i + 10)) && v > 1.6 * Math.min(...box)).length; check('her lambanın altında bir ışık sütunu var', tops >= 3 && tops <= 6, `16 metrede ${tops}`);
  const add = (ball: number[]) => Array.from({ length: 60 }, (_, i) => { const x = (i - 30) * 0.02; return lum(look(...TV, 2 + x, 8, { wet: 1, ball }).lin) - lum(look(...TV, 2 + x, 8, { wet: 1, ball: [2, 0.1, 8] }).lin); }), far = Math.max(...add([0, 0.1, 60])); check('yansıma hafiftir ve topun dibinde söner', far > 0.004 && far < 0.10, `en çok +${far.toFixed(3)}`);
}

console.log('\n3. İZLER');
/** two legs in the rhythm and with the ankle heights of player/body.ts */
function run(m: InstanceType<typeof Marks>, v: number, fps: number, sec: number) {
  const M = new Float32Array(76 * 16), K = new Float32Array(76), L = stride(v) * BIG, D = duty(v), st: any[] = [{}, {}]; let steps = 0, n = 0, drags = 0;
  for (let t = 0; t < sec; t += 1 / fps) {
    for (const s of [0, 1]) {
      const q = ((t * v) / L + s * 0.5) % 1, F = st[s]; let x: number, y: number;
      if (q < D) { if (!F.on) { F.on = true; F.x = t * v + 0.42 * D * L; steps++; } const u = q / D, u0 = mix(0.52, 0.4, smooth(2, 5, v)), pit = mix(-0.2, 0.06, smooth(3, 8, v)) * (1 - smooth(0, 0.22, u)) + mix(0.8, 0.95, smooth(2, 7, v)) * Math.min(1, Math.max(0, (u - u0) / (1 - u0))) ** 1.5, [a, b] = pit > 0 ? [-0.066, 0.127] : [-0.07, -0.05]; x = F.a = F.x + (b - a * Math.sin(pit) - b * Math.cos(pit)) * BIG; y = ((pit > 0 ? 0.022 : 0.018) - a * Math.cos(pit) + b * Math.sin(pit)) * BIG; }
      else { F.on = false; const u = (q - D) / (1 - D); x = (F.a ?? 0) + (L - 0.11) * (smooth(0, 1, u) + u) * 0.5; y = Math.max(mix(0.1 + 0.07 * Math.sin(Math.PI * u), 0.088, smooth(0.8, 1.02, u)), 0.088 + 0.12 * Math.sin(Math.PI * Math.min(1, u * 1.08)) * smooth(0.6, 4, v)) * BIG; }
      const i = 1 + s; M[i * 16 + 12] = x; M[i * 16 + 14] = s * 0.2; M[i * 16 + 8] = 1; K[i] = 0.95 * Math.min(1, Math.max(0, 1 - Math.max(0, y - 0.1) * 2.1));
    }
    const a = m.n; m.walk(M, K, 1 / fps); for (let i = a; i < m.n; i++) if (m.b.getZ(i) > 0.09) drags++; else n++;
  }
  return { steps, n, drags };
}
{
  let off = 0, drags = 0; for (const v of [0.9, 1.4, 3.5, 6, 8.8]) for (const fps of [30, 60, 144]) { const r = run(new Marks('low'), v, fps, 20 / v); off = Math.max(off, Math.abs(r.steps - r.n)); drags += r.drags; } check('yürürken de depar atarken de adım başına bir iz', off <= 1 && !drags, `en çok ${off} fark, ${drags} sahte sürtme`);
  const M = new Float32Array(76 * 16), K = new Float32Array(76).fill(0), m = new Marks('high'); K[1] = 0.95; let x = 0; for (let i = 0; i < 40; i++) { x += i < 10 ? 0 : 0.1; M[28] = x; M[30] = -10; M[24] = 1; m.walk(M, K, 1 / 60); } const slide = m.n; M[28] = 30; m.walk(M, K, 1 / 60); check('kayan ayak iz çeker, ışınlanan çekmez', slide > 20 && m.n === slide, `${slide} parça`); flush(m);
  // the groove of a rolling ball has no gaps, a ball in the air leaves nothing, and north stays north
  for (let i = 0; i < 90; i++) m.roll({ x: -20 + i * 0.31, y: i < 60 ? 0.125 : 1, z: 20 + 2 * Math.sin(i / 14) }, 0.125); flush(m); const down = (X: number, Z: number) => mark([X / MAP.W + 0.5, Z / MAP.H + 0.5])[3], path = Array.from({ length: 400 }, (_, k) => { const i = 2 + (k / 400) * 56, a = Math.floor(i), z = (j: number) => 20 + 2 * Math.sin(j / 14); return down(-20 + i * 0.31, mix(z(a), z(a + 1), i - a)); }); check('topun yolu kesiksiz, havadayken boş', Math.min(...path) > 0.3 && down(4, 20 + 2 * Math.sin(77 / 14)) === 0, `en silik yeri ${Math.min(...path).toFixed(2)}`); check('izler yapıldıkları yerde durur (ayna yok)', down(-16.9, 20 + 2 * Math.sin(10 / 14)) > 0.3 && down(-16.9, -20 - 2 * Math.sin(10 / 14)) === 0);
  m.stamp(10, -6.1, 10, -5.9, 0.06, 0.02, 1); flush(m); const print = (dz: number) => lum(look([10, 6, 4], [10, 0, -6], 28, 10, -6 + dz, { snow: 1 }).lin), mid = print(0), side = [print(-0.19), print(0.19)], flat = print(0.6); check('kardaki ayak izi çukur gibi okunur', mid < 0.82 * flat && Math.abs(side[0] - side[1]) > 0.04 * flat, `ortası karın yüzde ${(100 * mid / flat).toFixed(0)}'i, kenarları ${side.map((v) => (100 * v / flat).toFixed(0)).join(' ve ')}`);
}
{ // a renderer that only counts
  const m = new Marks('high'); let draws = 0, alpha = 0, red = 0, most = 0; const G: any = m, r: any = { autoClear: true, getRenderTarget: () => null, setRenderTarget() {}, render() { draws++; most = Math.max(most, G.geo.instanceCount); if (G.healer.visible) { alpha += G.uSub.value.w; red += G.uSub.value.x; } } };
  m.fresh(); const seed = m.n; m.update(r, 1 / 60, 26); const clean = alpha === 1 && red === 1; alpha = red = draws = most = 0; m.stamp(0, 0, 1, 0, 0.1, 0.5, 1); for (let t = 0; t < 30; t += 1 / 60) m.update(r, 1 / 60, 26); check('çim doğrulur, sökülen yer kalır, sonra harita dinlenir', clean && seed < 1500 && alpha > 0.97 && red === 0 && (() => { const a = draws; for (let i = 0; i < 600; i++) m.update(r, 1 / 60, 26); return draws === a; })(), `${(alpha * 100).toFixed(0)}% / 26 sn`);
  draws = most = 0; for (let t = 0; t < 4; t += 1 / 60) { for (let i = 0; i < 2; i++) m.stamp(i, 0, i, 1, 0.1, 0, 1); m.update(r, 1 / 60, 26); } check('harita saniyede en çok 17 kez yazılır', draws / 4 <= 17 && most < 64, `${(draws / 4).toFixed(0)} kez, en çok ${most} damga`);
}

console.log('\n4. HAVA VE PARÇACIKLAR');
{
  /** how many drops or flakes are really drawn: none while hidden, and of an instanced shape no more than it has data for */
  const drawn = (m: THREE.Mesh | THREE.Points) => {
    const g = m.geometry as THREE.InstancedBufferGeometry, { start, count } = g.drawRange, all = (g.index ?? g.attributes.position).count, n = m.visible ? Math.max(0, Math.min(all, start + count) - start) : 0; if (!g.isInstancedBufferGeometry) return n;
    const data = Object.values(g.attributes).filter((a): a is THREE.InstancedBufferAttribute => a instanceof THREE.InstancedBufferAttribute).map((a) => a.count * a.meshPerAttribute); return (n / all) * Math.min(g.instanceCount, ...data);
  };
  const n = (['low', 'medium', 'high'] as const).map((q) => { const f: any = new Fx(new THREE.Scene(), q); f.setRain(1); f.setSnow(1); return ['rain', 'drops', 'snow'].map((k) => drawn(f[k])); }), f: any = new Fx(new THREE.Scene(), 'high'); check('yağış kaliteyle seyrelir', [0, 1, 2].every((k) => n[0][k] > 0 && n[0][k] < n[1][k] && n[1][k] < n[2][k]), n.map((a) => a.join('/')).join('  '));
  const got = (o: string) => { const l: THREE.Color[] = []; f[o].emit = (...a: any[]) => l.push(a[6]); return l; }, clod = got('clod'), water = got('spark'), air = got('smoke'); let torn = 0; f.tear = () => torn++; const clear = () => { clod.length = water.length = air.length = 0; };
  f.setSnow(1); for (let i = 0; i < 60; i++) f.step(0, 0, 7, 0, false); const white = clod.every((c) => c.b >= c.g) && air.length === 60 && !water.length; clear(); f.setSnow(0); f.setRain(1); for (let i = 0; i < 60; i++) f.step(0, 0, 7, 0, true); const splash = water.length === 240 && !air.length; clear(); f.setRain(0); for (let i = 0; i < 60; i++) f.step(0, 0, 7, 0, false); check('karda toz, yağmurda su, kuruda az toz kalkar', white && splash && !water.length && air.length > 4 && air.length < 40, `60 adımda ${air.length} kuru toz`); f.divot(0, 0, 1, 0, 9); check('sökülen çim sahada da iz bırakır', torn === 1);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi doğru'); if (bad) process.exitCode = 1;
