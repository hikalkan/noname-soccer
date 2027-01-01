// node --experimental-transform-types tools/playersphere.ts - nobody is drawn for a picture he is not in, and nobody is missing in one: the real players, skins and shaders, the real renderer of three.js on a graphics card that only counts
// 1. the ball around a man holds every corner of him   2. in every clip and with every joint turned at random   3. each camera and each lamp decides for itself   4. a match: who is seen is drawn, and what is saved
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assemble, compile } from './glsl.ts';

let bad = 0; const T0 = performance.now(), ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); }, V3 = THREE.Vector3, DT = 1 / 60, m2 = (x: number) => x.toFixed(2) + ' m', pc = (x: number) => `yüzde ${(100 * x).toFixed(0)}`;

// ------------------------------------------------------------------ the real player code, with just enough of a browser around it
const ROOT = fileURLToPath(new URL('..', import.meta.url)), G = globalThis as any;
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx);
  return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 1 }) : /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
G.document = { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) }; G.window = G; THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
G.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { Rng } = await import('../src/core/math.ts'), dice = new Rng(11); Math.random = () => dice.next();
const { HAIRS, loadPlayers, PlayerView } = await import('../src/player/view.ts'), { TEAMS } = await import('../src/player/kit.ts'), { SQUADS } = await import('../src/game/identity.ts'), { BIG } = await import('../src/game/gait.ts'), { CLIPS, sampleClip } = await import('../src/player/clips.ts'), { newPose } = await import('../src/player/pose.ts'), { CHANNELS, LOOKS, PACKED, unpack } = await import('../src/player/face.ts'), { Daylight } = await import('../src/render/daylight.ts');
await loadPlayers(); type Man = InstanceType<typeof PlayerView>;
const man = (keeper = false, size = 1, bulk = 1, hair: string | null = 'afro'): Man => { const v = new PlayerView(TEAMS[0].kit, { face: [1, 1, 1, 1], skin: 2, hair, hairColor: '#2a1a10', beard: 0.3, fade: 0.9, boots: '#f0e22c', height: size, bulk, num: 7, name: 'X', keeper }); v.root.scale.multiplyScalar(BIG); return v; };

/** where the graphics card puts the corners of his skin: x, y, z one after the other, in the world. His matrices have to be up to date */
const bones = new Float32Array(64 * 12), _m = new THREE.Matrix4(); let out = new Float32Array(0);
function skin(v: Man) {
  const g = v.mesh.geometry, P = g.attributes.position.array, I = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array, n = P.length / 3; if (out.length < n * 3) out = new Float32Array(n * 3);
  v.mesh.skeleton.bones.forEach((b, i) => { const e = _m.multiplyMatrices(b.matrixWorld, v.mesh.skeleton.boneInverses[i]).elements; for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) bones[i * 12 + c * 3 + r] = e[c * 4 + r]; });
  for (let i = 0; i < n; i++) { let X = 0, Y = 0, Z = 0; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; for (let j = i * 4; j < i * 4 + 4; j++) { const w = W[j] / 255; if (!w) continue; const o = I[j] * 12; X += w * (bones[o] * x + bones[o + 3] * y + bones[o + 6] * z + bones[o + 9]); Y += w * (bones[o + 1] * x + bones[o + 4] * y + bones[o + 7] * z + bones[o + 10]); Z += w * (bones[o + 2] * x + bones[o + 5] * y + bones[o + 8] * z + bones[o + 11]); } out[i * 3] = X; out[i * 3 + 1] = Y; out[i * 3 + 2] = Z; }
  return out.subarray(0, n * 3);
}
/** the ball three.js tests, in the world */
const ball = (v: Man) => v.mesh.boundingSphere!.clone().applyMatrix4(v.mesh.matrixWorld);
/** 1 = his outermost corner lies on it. `slack`: m the shader may still move a corner, before he is scaled */
const fill = (v: Man, slack = 0) => { v.root.updateMatrixWorld(true); const b = ball(v), Q = skin(v), c = b.center; let far = 0; for (let i = 0; i < Q.length; i += 3) far = Math.max(far, (Q[i] - c.x) ** 2 + (Q[i + 1] - c.y) ** 2 + (Q[i + 2] - c.z) ** 2); return (Math.sqrt(far) + slack * v.root.matrixWorld.getMaxScaleOnAxis()) / b.radius; };
/** is any of these corners inside of what this camera sees? */
const inside = (Q: ArrayLike<number>, cam: THREE.Camera) => { const e = _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements; for (let i = 0; i < Q.length; i += 3) { const x = Q[i], y = Q[i + 1], z = Q[i + 2], w = e[3] * x + e[7] * y + e[11] * z + e[15]; if (Math.abs(e[0] * x + e[4] * y + e[8] * z + e[12]) <= w && Math.abs(e[1] * x + e[5] * y + e[9] * z + e[13]) <= w && Math.abs(e[2] * x + e[6] * y + e[10] * z + e[14]) <= w) return true; } return false; };
const MEN = [man(false), man(true)], LODS = [0, 1] as const, REACH = MEN[0].mesh.boundingSphere!.radius;

// ------------------------------------------------------------------ 1. a sum of lengths, for any pose there is
console.log('\n1. KÜRE: kemikler uzamaz, en uzak köşe hesapla bulunur');
let moved = 0;
{ // what the shader adds to the bones: cloth in the wind, the face he was born with and everything it can do. The vertex shaders themselves say so
  const NUMS: Record<string, number> = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }; for (const k of 'NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ')) NUMS[k] = 0;
  const HEAD = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; attribute vec3 position, normal; attribute vec2 uv; attribute vec4 tangent, skinIndex, skinWeight;\n', DEFS = { USE_NORMALMAP: '', USE_NORMALMAP_TANGENTSPACE: '', NORMALMAP_UV: 'uv', USE_TANGENT: '' };
  const build = (m: THREE.Material) => { const s: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; m.onBeforeCompile(s, null as never); const p = compile(assemble(HEAD + s.vertexShader, THREE.ShaderChunk as any, NUMS), DEFS, 'vertex'); for (const k of ['modelMatrix', 'modelViewMatrix', 'viewMatrix', 'projectionMatrix']) p.set(k, [...new THREE.Matrix4().elements]); for (const k of ['normalMatrix', 'normalMapTransform']) p.set(k, [1, 0, 0, 0, 1, 0, 0, 0, 1]); return p; };
  const plain = (v: any): any => (Array.isArray(v) ? v.map(plain) : v?.toArray ? v.toArray() : v), edge = (v: number) => { const c = new Float32Array(CHANNELS.length); unpack(new Array(PACKED).fill(v), 0, c); return c; }, faces = [edge(0), edge(0xffffff), LOOKS.joy[0].v, LOOKS.pain[1].v, LOOKS.shock[0].v];
  let runs = 0; for (const v of MEN) { v.setLod(1); const g = v.mesh.geometry, body = build(v.mat), eyes = build(v.eyes.material as THREE.Material), at = (n: string, i: number) => Array.from({ length: n === 'normal' ? 3 : g.attributes[n].itemSize }, (_, c) => g.attributes[n].getComponent(i, c)); faces.forEach((f, k) => {
    v.show(f); for (const p of [body, eyes]) { for (const [n, u] of Object.entries(v.u)) if (!(u.value as any)?.isTexture) p.set(n, plain(u.value)); p.set('uFlap', 1); p.set('uTime', 0.37 + k * 0.113); p.set('uSway', [k % 2 ? 0.03 : -0.03, 0, k % 4 < 2 ? -0.035 : 0.03]); /* the limits in Body.cloth() */ }
    for (let i = k; i < g.attributes.position.count; i += 3) { const r = g.attributes.region.getX(i), p = r === 5 || r === 7 ? eyes : body; for (const n of ['position', 'normal', 'uv', 'tangent', 'region']) p.set(n, at(n, i)); p.run(); const o = p.get('gl_Position') as number[]; moved = Math.max(moved, Math.hypot(...at('position', i).map((x, c) => o[c] - x))); runs++; }
  }); } ok('kumaşın dalgası ve yüzün oyunu küçük kalır', moved > 0.02 && moved < 0.09, `gölgelendirici bir köşeyi en çok ${(moved * 100).toFixed(1)} cm kaydırır, ${runs} köşede`);
}
{
  // from his hips joint by joint to the last bone, then to the corner; his skull is scaled, that stretches what hangs on it. Skin between two bones is a mixture of what each would do, so its limit is the same mixture
  let most = 0, whose = ''; const size = SQUADS.flat().map((p) => ({ face: [1, 1, 1, 1], height: p.height, bulk: p.bulk })); for (const v of MEN) for (const l of LODS) {
    v.setLod(l); const { bones: B, boneInverses: inv } = v.mesh.skeleton, head = 1.1 /* no skull is wider, see skull() */, way = B.map((b) => { let s = 0; for (let x: THREE.Object3D = b; x !== v.rig.bones.root; x = x.parent!) s += x.position.length(); return s; }), J = inv.map((m) => new V3().setFromMatrixPosition(m).negate()), g = v.mesh.geometry, A = g.attributes, p = new V3();
    for (let i = 0; i < A.position.count; i++) { let s = 0, sum = 0, top = 0, on = ''; p.fromBufferAttribute(A.position, i); for (let c = 0; c < 4; c++) { const w = A.skinWeight.array[i * 4 + c] / 255, b = A.skinIndex.array[i * 4 + c]; sum += w; s += w * (way[b] + (p.distanceTo(J[b]) + moved) * (B[b].name === 'head' ? head : 1)); if (w > top) { top = w; on = B[b].name || 'parmak'; } } if (Math.abs(sum - 1) > 1e-6) s = 99; if (s > most) { most = s; whose = `${v.look.keeper ? 'kaleci' : 'oyuncu'}, ${on}`; } }
  }
  ok('hiçbir duruşta hiçbir köşe dışarı çıkamaz', most <= REACH, `kalçadan en çok ${m2(most)} (${whose}), küre ${m2(REACH)}`); ok('ama küre boşuna büyük değildir', REACH - most < 0.12, `${size.length} oyuncunun en irisinde yarıçap ${m2(REACH * BIG * Math.max(...size.map((p) => p.height * Math.max(1, p.bulk))))}`);
  ok('kürenin ortası kalçanın kendisidir, onu kimse taşımaz', MEN.every((v) => v.mesh.boundingSphere!.center === v.rig.bones.root.position && v.eyes.boundingSphere === v.mesh.boundingSphere));
}

// ------------------------------------------------------------------ 2. as they really move
console.log('\n2. HAREKETLER');
{
  let most = 0, clip = '', away = 0, n = 0; const p = newPose(); for (const v of MEN) for (const c of Object.values(CLIPS)) for (let t = 0; t <= c.dur; t += 0.12) { v.setLod(n % 8 ? 1 : 0); v.rig.apply(sampleClip(c, t, p)); v.root.position.set(n % 90, 0, n % 50); v.root.rotation.y = n; const f = fill(v, moved); if (f > most) { most = f; clip = c.name; } away = Math.max(away, Math.hypot(v.rig.bones.root.position.x, v.rig.bones.root.position.z)); n++; }
  ok('bütün kliplerde deri kürenin içinde', most < 1, `${Object.keys(CLIPS).length} klip, ${n} duruş, iki gövde; en dolusu ${pc(most)} (${clip}); kalça kökten ${m2(away)} uzaklaşır`);
  most = 0; for (let i = 0; i < 1500; i++) { const v = MEN[i & 1]; v.setLod(i % 6 ? 1 : 0); for (const b of v.rig.list) b.quaternion.random(); v.rig.bones.root.position.set(dice.next() * 6 - 3, dice.next() * 4, dice.next() * 6 - 3); v.rig.grasp(dice.next() * 130 - 30, dice.next() * 130 - 30); most = Math.max(most, fill(v, moved)); }
  // straight out as far as bones go: both arms in one line with the back, once with open hands
  for (const v of MEN) { for (const b of v.rig.list) b.quaternion.identity(); const B = v.rig.bones.by, up = new V3(0, 1, 0); for (const s of ['L', 'R']) for (const [a, b] of [['clav' + s, 'arm' + s], ['arm' + s, 'fore' + s], ['fore' + s, 'hand' + s]]) { v.root.updateMatrixWorld(true); const from = B[b].position.clone().applyQuaternion(B[a].getWorldQuaternion(new THREE.Quaternion())).normalize(), q = B[a].parent!.getWorldQuaternion(new THREE.Quaternion()); B[a].quaternion.premultiply(q.clone().invert().multiply(new THREE.Quaternion().setFromUnitVectors(from, up)).multiply(q)); } v.rig.grasp(-30, -30); for (const l of LODS) { v.setLod(l); most = Math.max(most, fill(v, moved)); } }
  ok('eklemler rastgele dönse, kollar sonuna kadar uzansa da', most < 1 && most > 0.85, `1500 duruş ve tam uzanış; en dolusu ${pc(most)}`);
}

// ------------------------------------------------------------------ 3. the real renderer. Its graphics card draws nothing and counts everything: `pic` into pictures, `dark` into shadow maps
const gl = { pic: 0, dark: 0, corners: 0 }, zero = () => { gl.pic = gl.dark = gl.corners = 0; };
const card = (() => {
  const no: Record<string, number> = {}, id = (k: string) => (no[k] ??= 1e5 + Object.keys(no).length * 64), name = (n: number) => Object.keys(no).find((k) => no[k] === n) ?? ''; let shadow = false, own: Record<string, unknown> = {};
  const draw = (count: number, men = 1) => { gl[shadow ? 'dark' : 'pic']++; gl.corners += count * men; };
  own = {
    canvas: { width: 1920, height: 1080, style: {}, addEventListener() {}, removeEventListener() {} }, getContextAttributes: () => ({ alpha: false, depth: true, stencil: false, antialias: true }), isContextLost: () => false, getExtension: () => null, getSupportedExtensions: () => [], getError: () => id('NO_ERROR'),
    getParameter: (p: number) => { const k = name(p); return k === 'VERSION' ? 'WebGL 2.0' : k === 'SHADING_LANGUAGE_VERSION' ? 'WebGL GLSL ES 3.00' : k === 'VIEWPORT' || k === 'SCISSOR_BOX' ? [0, 0, 1920, 1080] : /IMAGE_UNITS|ATTRIBS/.test(k) ? 16 : /^MAX/.test(k) ? 4096 : 0; }, getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
    getProgramParameter: (_: unknown, p: number) => (/^ACTIVE/.test(name(p)) ? 0 : true), getShaderParameter: () => true, getProgramInfoLog: () => '', getShaderInfoLog: () => '', checkFramebufferStatus: () => id('FRAMEBUFFER_COMPLETE'), getAttribLocation: () => -1, getUniformLocation: () => null,
    bindFramebuffer: (_: number, f: any) => { shadow = !!f?.shadow; }, drawElements: (_: number, n: number) => draw(n), drawArrays: (_: number, _a: number, n: number) => draw(n), drawElementsInstanced: (_: number, n: number, _t: number, _o: number, k: number) => draw(n, k), drawArraysInstanced: (_: number, _a: number, n: number, k: number) => draw(n, k),
    createFramebuffer: () => ({ shadow: lamps }),
  };
  return new Proxy(own, { get: (o, k: string) => (k in o ? o[k] : /^[A-Z][A-Z\d_]*$/.test(k) ? id(k) : k.startsWith('create') ? () => ({}) : () => undefined) });
})();
/** while a shadow map is being drawn, whatever gets a frame buffer is one */ let lamps = false;
const quiet = console.warn; console.warn = () => {}; const r = new THREE.WebGLRenderer({ canvas: (card as any).canvas, context: card as never }); console.warn = quiet; r.setSize(1920, 1080, false); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
{ const draw = r.shadowMap.render; r.shadowMap.render = (...a) => { lamps = true; draw.apply(r.shadowMap, a); lamps = false; }; }
let sums = 0; for (const [o, k] of [[THREE.SkinnedMesh, 'computeBoundingSphere'], [THREE.SkinnedMesh, 'computeBoundingBox']] as const) { const was = o.prototype[k]; o.prototype[k] = function (this: THREE.SkinnedMesh) { sums++; was.call(this); }; }

/** who was drawn since the last wipe(), and into the map of which lamp */
class Eye {
  pic = new Set<THREE.Object3D>(); dark = new Map<THREE.Object3D, Set<THREE.Camera>>();
  constructor(private men: Man[]) { for (const v of men) { for (const m of this.parts(v)) m.onBeforeRender = () => { this.pic.add(m); }; for (const m of [v.mesh, v.hair]) if (m) { const was = m.onBeforeShadow; this.dark.set(m, new Set()); m.onBeforeShadow = (...a) => { this.dark.get(m)!.add(a[3]); was.apply(m, a); }; } } }
  parts(v: Man) { return [v.mesh, v.eyes, v.hair].filter((m): m is THREE.Mesh => !!m); }
  wipe() { this.pic.clear(); for (const s of this.dark.values()) s.clear(); }
  /** corners of him that are in the picture or in the light although he was not drawn there. Matrices as the renderer left them */
  missed(cam: THREE.Camera, lights: THREE.DirectionalLight[] = []) {
    const L: string[] = []; for (const [i, v] of this.men.entries()) { if (!v.root.visible) continue; const Q = skin(v); if (inside(Q, cam) && !(this.pic.has(v.mesh) && this.pic.has(v.eyes))) L.push(`${i} resimde yok`); for (const l of lights) if (inside(Q, l.shadow.camera) && !this.dark.get(v.mesh)!.has(l.shadow.camera)) L.push(`${i} gölgesiz`); if (!v.hair) continue;
      const P = v.hair.geometry.attributes.position, h = new Float32Array(P.count * 3), p = new V3(); for (let k = 0; k < P.count; k++) p.fromBufferAttribute(P, k).applyMatrix4(v.hair.matrixWorld).toArray(h, k * 3); if (inside(h, cam) && !this.pic.has(v.hair)) L.push(`${i} saçsız`); for (const l of lights) if (inside(h, l.shadow.camera) && !this.dark.get(v.hair)!.has(l.shadow.camera)) L.push(`${i} saçının gölgesi yok`); } return L;
  }
}
const lens = (fov = 40, near = 0.12) => new THREE.PerspectiveCamera(fov, 16 / 9, near, 900), shoot = (s: THREE.Scene, cam: THREE.Camera) => { cam.updateMatrixWorld(); r.render(s, cam); };

console.log('\n3. HER KAMERA VE HER LAMBA KENDİ KARAR VERİR');
{
  const s = new THREE.Scene(), v = man(false), eye = new Eye([v]), cam = lens(31); s.add(v.root); cam.position.set(0, 1.4, 0); cam.lookAt(0, 1.4, 9); v.root.position.set(0, 0, -5); v.rig.apply(newPose());
  shoot(s, cam); const first = eye.pic.size; eye.wipe(); shoot(s, cam); ok('ilk resimde nerede olursa olsun çizilir, sonra yalnız görünürse', first >= 2 && !eye.pic.size, `arkadaki oyuncu: önce ${first}, sonra ${eye.pic.size} parça`);
  // a lens in the middle of the pitch turns once around itself, in steps of a quarter of a degree, past men in the widest poses there are: sideways, and then head over heels, for most of them reach upwards
  const POSES: [string, number][] = Object.values(CLIPS).filter((c) => !c.name.endsWith('_M')).map((c) => [c.name, c.dur * 0.55]); let lost = 0, seen = 0, drawn = 0, all = 0; const p = newPose(), wide = POSES.map(([n, t]) => { v.rig.apply(sampleClip(CLIPS[n], t, p)); return { n, t, f: fill(v) }; }).sort((a, b) => b.f - a.f).slice(0, 8);
  for (const [k, { n, t }] of wide.entries()) { v.rig.apply(sampleClip(CLIPS[n], t, p)); v.root.position.set(0, 0, [2, 3.5, 6, 14][k % 4]); v.root.rotation.y = k; cam.position.y = k % 2 ? 1.4 : 0.6; for (let a = 0; a < 720; a += 0.25) { const q = (a * Math.PI) / 180; cam.rotation.set(a < 360 ? 0 : q, a < 360 ? q : 0, 0); eye.wipe(); shoot(s, cam); const inIt = inside(skin(v), cam), did = eye.pic.has(v.mesh) && eye.pic.has(v.eyes); all++; if (inIt) seen++; if (did) drawn++; if (eye.missed(cam).length) lost++; } }
  ok('dönen kameranın kenarında kimse kaybolmaz', !lost && seen > 300, `${wide.map((w) => w.n).join(', ')}: ${all} resmin ${seen} tanesinde görünür, ${drawn} tanesinde çizilir`); ok('görünmediği yönlerin çoğunda çizilmez', drawn < all * 0.55, `${pc(1 - drawn / all)} boş geçer`);
  // hips far from where he stands, as at the end of a dive or in a replay of one
  v.root.position.set(0, 0, -5); v.rig.apply(newPose()); v.rig.shift(0, 0.5, 11); v.root.rotation.y = 0; cam.rotation.set(0, Math.PI, 0); eye.wipe(); shoot(s, cam); ok('küre kalçayla gider, durduğu yerle değil', inside(skin(v), cam) && eye.pic.has(v.mesh) && !eye.missed(cam).length);
}
{
  const s = new THREE.Scene(), a = man(false), b = man(true), eye = new Eye([a, b]), one = lens(), two = lens(), sun = new THREE.DirectionalLight(); s.add(a.root, b.root, sun, sun.target); a.root.position.set(0, 0, 8); b.root.position.set(0, 0, -8); for (const c of [one, two]) c.position.set(0, 1.5, 0); one.lookAt(0, 1, 9); two.lookAt(0, 1, -9); for (const v of [a, b]) v.rig.apply(newPose()); shoot(s, one);
  eye.wipe(); shoot(s, one); const A = [eye.pic.has(a.mesh), eye.pic.has(b.mesh)]; eye.wipe(); shoot(s, two); const B = [eye.pic.has(a.mesh), eye.pic.has(b.mesh)]; ok('iki kamera aynı karede başka adamı görür, bayrak değişmez', A[0] && !A[1] && !B[0] && B[1] && [a, b].every((v) => v.mesh.visible && v.eyes.visible && v.root.visible));
  // he stands behind the lens, his shadow lies in front of it
  sun.position.set(0, 20, -30); sun.target.position.set(0, 0, 0); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 90 }); eye.wipe(); b.rig.apply(sampleClip(CLIPS.roar, 0.5, newPose())); b.rig.shift(0.3, 0, 0); shoot(s, one); const cast = eye.dark.get(b.mesh)!.size, M = b.mesh.skeleton.boneMatrices as Float32Array, h = b.rig.idx.handL, want = new THREE.Matrix4().multiplyMatrices(b.rig.list[h].matrixWorld, b.mesh.skeleton.boneInverses[h]).elements;
  ok('resimde olmayanın gölgesi düşer, bugünkü duruşuyla', cast === 1 && !eye.pic.has(b.mesh) && !eye.missed(one, [sun]).length && want.every((x, i) => Math.abs(x - M[h * 16 + i]) < 1e-5)); const g = b.mesh.geometry; ok('gölge gövdeyi yine gözsüz bırakır', g.drawRange.count === b.eyes.geometry.drawRange.start);
  // its middle passes 3.6 m above the hips of the one and 5 m below the other: a map 2 m wide has neither of them
  Object.assign(sun.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1 }); sun.shadow.camera.updateProjectionMatrix(); eye.wipe(); shoot(s, one); ok('lambanın haritası dışında kalan ona çizilmez', !eye.dark.get(b.mesh)!.size && !eye.dark.get(a.mesh)!.size && eye.pic.has(a.mesh) && !eye.missed(one, [sun]).length);
  a.root.visible = false; eye.wipe(); shoot(s, one); ok('gizlenen adam gizli kalır', !eye.pic.size); a.root.visible = true; eye.wipe(); shoot(s, one); ok('geri gelince hemen görünür', eye.pic.has(a.mesh) && eye.pic.has(a.eyes) && eye.pic.has(a.hair!));
}

// ------------------------------------------------------------------ 4. a match with both teams and the referees, the camera of the game, four lamps, the big screen
console.log('\n4. MAÇ: 25 kişi, oyunun kamerası, dört projektör');
{
  const { Actors } = await import('../src/game/actors.ts'), { Director } = await import('../src/game/director.ts'), { Sim } = await import('../src/game/sim.ts'), { STYLES } = await import('../src/game/styles.ts'), { newInput } = await import('../src/game/types.ts');
  const S = new Sim({ half: 110, difficulty: 0.76, seed: 137, human: false, style: STYLES[1] }, [0.8, 0.8]), I = newInput(), s = new THREE.Scene(), cam = lens(), day = new Daylight(s, 'high'), feed = new THREE.PerspectiveCamera(16, 768 / 372, 0.5, 400), feedRT = new THREE.WebGLRenderTarget(768, 372); S.setPhase('kickoff');
  const A = new Actors(S, TEAMS[0], TEAMS[1]), D = new Director({ cam, post: { setDof() {} }, focusShadows: (c: THREE.Vector3, w: number, h: number) => day.focus(c, w, h) } as never, A), men = A.a.map((b) => b.view as Man), eye = new Eye(men), lost: string[] = []; s.add(A.group); D.cut('play');
  type Sum = { n: number; pic: number; dark: number; corners: number; ms: number }; const none = (): Sum => ({ n: 0, pic: 0, dark: 0, corners: 0, ms: 0 }), sums4: Record<string, [Sum, Sum]> = {}; let full = 0;
  /** the same picture twice: everybody drawn as before (0), and as it is now (1). They take turns in who goes first, the second one always has it easier */
  const both = (what: string, c: THREE.PerspectiveCamera, lit: boolean) => {
    const q = (sums4[what] ??= [none(), none()]); r.shadowMap.autoUpdate = lit; r.setRenderTarget(lit ? null : feedRT); for (const k of q[0].n % 2 ? [1, 0] : [0, 1]) {
      const u = q[k]; for (const v of men) v.mesh.frustumCulled = v.eyes.frustumCulled = !!k; eye.wipe(); zero(); const t = performance.now(); shoot(s, c); u.ms += performance.now() - t; u.n++; u.pic += gl.pic; u.dark += gl.dark; u.corners += gl.corners;
      if (k) for (const e of eye.missed(c, lit ? day.lights : [])) lost.push(`${what}: ${e}`);
    }
    for (const v of men) v.mesh.frustumCulled = v.eyes.frustumCulled = true; r.setRenderTarget(null); r.shadowMap.autoUpdate = true; for (const v of men) if (v.root.visible) full = Math.max(full, fill(v, moved));
  };
  const step = () => { A.prev(); S.step(DT, I); S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) { S.afterGoal(S.lastGoal === 0 ? 1 : 0); A.sync(true); } if (S.phase === 'half') { S.nextHalf(); A.sync(true); } };
  A.sync(true); A.update(DT, 1, cam, 0, 1080); D.update(DT, S, 0); shoot(s, cam); const SECS = 100; let n = 0; for (let i = 0; i < SECS * 60 && S.phase !== 'full'; i++) {
    const t = i * DT; step(); A.update(DT, 1, cam, t, 1080); A.record(); D.update(DT, S, t); if (i % 12) continue; n++; both('maç kamerası', cam, true); if (n % 3 === 0) { const b = A.ball; feed.position.set(b.x * 0.75, 7, b.z + 25); feed.lookAt(b.x, 1.1, b.z); both('dev ekran', feed, false); }
    if (n % 25 === 0) { for (const m of ['hero', 'face', 'react', 'behind', 'net'] as const) { D.heroId = D.faceId = D.byId = 1 + (n % 21); D.cut(m); D.update(DT, S, t); both('yakın plan', cam, true); } for (const back of [0.4, 1.1]) { A.play(back, cam, 1080); D.cut('hero'); D.update(DT, S, t); both('tekrar', cam, true); } D.cut('play'); D.update(DT, S, t); }
  }
  console.log('   resim          adet   çizim            gölgeye          bin köşe          hazırlık, ms (kart hariç)'); for (const [k, [a, b]] of Object.entries(sums4)) { const f = (g: (x: Sum) => number, d = 0) => `${(g(a) / a.n).toFixed(d).padStart(5)} → ${(g(b) / b.n).toFixed(d).padEnd(5)}`; console.log(`   ${k.padEnd(13)} ${String(a.n).padStart(5)}   ${f((x) => x.pic)}   ${f((x) => x.dark)}   ${f((x) => x.corners / 1000)}   ${f((x) => x.ms, 2)}`); }
  ok('resimde ya da ışıkta olan herkes çizilir', !lost.length, lost.length ? lost.slice(0, 5).join(', ') : `${Object.values(sums4).reduce((x, q) => x + q[1].n, 0)} resimde kimse eksik değil`); ok('gerçek gövdeler, dalışlar ve düşüşler de kürenin içinde', full < 1, `en dolusu ${pc(full)}`);
  const [a, b] = sums4['maç kamerası'], [c, d] = sums4['yakın plan']; /* its shadow maps reach further than the picture, there is little to leave out of them */ ok('maç kamerasının resminde belirgin, gölgesinde biraz daha az çizim', b.pic < 0.8 * a.pic && b.dark < a.dark, `eksilen resimde ${pc(1 - b.pic / a.pic)}, gölgede ${pc(1 - b.dark / a.dark)}, toplamda ${pc(1 - (b.pic + b.dark) / (a.pic + a.dark))}`); ok('yakın planda çok daha az', d.pic + d.dark < 0.6 * (c.pic + c.dark), `eksilen ${pc(1 - (d.pic + d.dark) / (c.pic + c.dark))}`); ok('hiçbir karede deri işlemcide ölçülmez', !sums, `${sums} kez`);
}
console.log(bad ? `\n${bad} HATA, ${((performance.now() - T0) / 1000).toFixed(0)} sn` : `\nhepsi tamam, ${((performance.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
