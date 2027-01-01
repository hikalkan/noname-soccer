// node tools/grass.ts - the lawn as a groundsman would judge it, without a browser: mown in one direction by a man and not by a ruler, alive but not blotchy, worn only where football is played, chalk that lies on grass, and no quality reads more textures than it may. Then the same lawn in squares: both cuts can be seen from everywhere, it is no chessboard, and only the home side decides about it
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assemble, compile, type Program } from './glsl.ts';

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); };
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (/\/src\/.*\.json$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8') };
  if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx); return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
const { Daylight } = await import('../src/render/daylight.ts'), { Pitch } = await import('../src/render/pitch.ts');
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length, sd = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))) / m; }, lum = (c: number[]) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, row = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => f(i)), pc = (x: number) => `yüzde ${(100 * x).toFixed(1)}`;

// ---- the ground of every quality, with textures that count how often they are read
const NUMS: Record<string, number> = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }, C = THREE.ShaderChunk as any; for (const k of 'NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ')) NUMS[k] = 0;
const FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; vec4 linearToOutputTexel(vec4 v){ return v; }\n', ENV = { USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '', OPAQUE: '' };
const lawn = async (q: 'low' | 'medium' | 'high', scene = new THREE.Scene()) => { const p = new Pitch(); await p.init(scene, q); const m = p.mesh.material as THREE.Material, s: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; m.onBeforeCompile(s, null as any); return { p, f: compile(assemble(FRAG + s.fragmentShader, C, NUMS), { ...ENV, ...m.defines }) as Program }; };
const scene = new THREE.Scene(), sun = new Daylight(scene, 'high'), dome = scene.children.find((o) => (o as any).isHemisphereLight) as THREE.HemisphereLight, high = await lawn('high', scene), tile = high.p.u.uNoise.value!.image as { data: Uint8Array }; let reads = 0;
const noise = (uv: number[]) => { const x = uv[0] * 256 - 0.5, y = uv[1] * 256 - 0.5, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, at = (a: number, b: number, c: number) => tile.data[((b & 255) * 256 + (a & 255)) * 4 + c] / 255; return [0, 1, 2, 3].map((c) => (at(i, j, c) * (1 - u) + at(i + 1, j, c) * u) * (1 - v) + (at(i, j + 1, c) * (1 - u) + at(i + 1, j + 1, c) * u) * v); };
const TEX: Record<string, (uv: number[]) => number[]> = { uNoise: noise, uMark: () => [0, 0, 0, 0], uNrm: () => [0.5, 0.5, 1, 1], uAlb: () => [0.08, 0.22, 0.03, 1] }, /** leaves and the gaps between them */ leaves = (uv: number[]) => { const k = 0.4 + 1.2 * noise([uv[0] * 0.31, uv[1] * 0.31])[2]; return [0.08 * k, 0.22 * k, 0.03 * k, 1]; };

const cam = new THREE.PerspectiveCamera(28, 16 / 9, 0.1, 900); let f = high.f, near = false;
/** a camera, an hour and a sky as World.relight() sets them */
function stand(eye: number[], to: number[], time: 'day' | 'evening' | 'night', rain = false, l = high, snow = false) {
  f = l.f; sun.set(time, snow ? 2 : rain ? 1 : 0); const L = sun.look, u = { ...l.p.u }; u.uSnow = { value: snow ? 1 : 0 }; u.uDay = { value: L.bands }; u.uDim = { value: 1 - L.lamp }; u.uBack = { value: L.back }; u.uWet = { value: rain ? 1 : 0.35 }; u.uBall = { value: new THREE.Vector3(0, -9, 0) };
  cam.position.fromArray(eye); cam.lookAt(to[0], to[1], to[2]); cam.updateMatrixWorld(); const V = cam.matrixWorldInverse, turn = (v: THREE.Vector3) => v.clone().transformDirection(V).toArray(), k = (c: THREE.Color, i: number) => c.toArray().map((v) => v * i), up = new THREE.Vector3(0, 1, 0), sky = [0, 1, 2].map((c) => L.env * (0.13 + 1.5 * L.amb[c]));
  const all: Record<string, any> = { viewMatrix: [...V.elements], cameraPosition: eye, isOrthographic: false, diffuse: [1, 1, 1], emissive: [0, 0, 0], roughness: 1, metalness: 0, opacity: 1, ambientLightColor: [0, 0, 0], receiveShadow: true, vNormal: turn(up), dfgLUT: () => [0.9, 0.02, 0, 1], directionalLights: sun.lights.map((d) => ({ direction: turn(d.userData.dir), color: k(d.color, d.intensity) })), hemisphereLights: [{ direction: turn(up), skyColor: k(dome.color, dome.intensity), groundColor: k(dome.groundColor, dome.intensity) }] };
  for (const [n, { value: v }] of Object.entries(u) as [string, any][]) all[n] = n in TEX ? (uv: number[]) => { reads++; return n === 'uAlb' && near ? leaves(uv) : TEX[n](uv); } : n === 'uShade' ? [[...v.slice(0, 3)], [...v.slice(3)]] : v?.toArray ? v.toArray() : v;
  for (const { n, q } of f.io) if (n in all && q !== 'gl') f.set(n, all[n]); f.stub('getIBLIrradiance', () => sky); f.stub('getIBLRadiance', () => sky.map((v) => v / 2));
}
/** the light that comes from (x, z), one pixel of a picture of 1080 lines */
function look(x: number, z: number) {
  const n = new THREE.Vector3(x, 0, z).project(cam), run = (k: number) => { const p = new THREE.Vector3(n.x + (k & 1) / 960, n.y - (k >> 1) / 540, 0.5).unproject(cam).sub(cam.position); p.multiplyScalar(-cam.position.y / p.y).add(cam.position); f.quad.k = k; f.set('vW', p.toArray()); f.set('vViewPosition', p.applyMatrix4(cam.matrixWorldInverse).negate().toArray()); reads = 0; f.run(); };
  f.quad.rec = true; for (let k = 0; k < 4; k++) run(k); f.quad.rec = false; run(0); return f.get('gl_FragColor').slice(0, 3) as number[];
}
const TV = [[0, 14, 33], [0, 0, 0]] as const, EVEN = [0.5, 0.5, 0.5, 0.5];

console.log('\n1. BÜTÇE');
{
  const n: number[] = []; for (const q of ['low', 'medium', 'high'] as const) { stand([...TV[0]], [...TV[1]], 'day', false, q === 'high' ? high : await lawn(q)); look(3, 4); n.push(reads); }
  check('düşük ve orta kalite eskisinden fazla doku okumaz, yüksek yalnız bir fazla', n[0] <= 8 && n[1] <= 9 && n[2] <= 10, n.join(' / '));
}

console.log('\n2. BİÇİM');
{
  stand([...TV[0]], [...TV[1]], 'night'); const turf = f.fn('turf'), bands = f.fn('bands') as (p: number[]) => number[], V = [0, 0.4, 0.92], y = (x: number, z: number, a = EVEN, b = EVEN) => lum(turf([x, z], a, b, V, 0.03, 0)[0]);
  const along = row(6, (i) => { const x = 11.111 * (i - 2.5) + 5.5555, z = 20; return Math.abs(y(x, z) / y(x + 5.5555, z) - 1); }), across = row(6, (i) => { const x = 11.111 * (i - 2.5), z = 21.3333; return Math.abs(y(x, z) / y(x, z + 5.3333) - 1); }); check('şeritlerin tek bir yönü var, kare kare değil', mean(along) > 0.25 && mean(across) < 0.3 * mean(along), `yan yana ${pc(mean(along))}, boyuna ${pc(mean(across))}`);
  const edge = (k: number, z: number) => { let lo = (k - 0.9) * 5.5555, hi = (k - 0.1) * 5.5555; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (bands([m, z])[0] < k) lo = m; else hi = m; } return lo; }, runs = row(9, (i) => i - 4).map((k) => row(121, (j) => edge(k, j * 0.5 - 30))), off = runs.map((r) => Math.max(...r) - Math.min(...r)), bend = Math.max(...runs.flatMap((r) => r.slice(1).map((v, i) => Math.abs(v - r[i])))); check('kenarlar elle biçilmiş gibi: birkaç santim gezer, dişli değil', Math.min(...off) > 0.04 && Math.max(...off) < 0.2 && bend < 0.02, `${(100 * Math.min(...off)).toFixed(0)}–${(100 * Math.max(...off)).toFixed(0)} cm, yarım metrede en çok ${(100 * bend).toFixed(1)} cm`);
  const strip = (x: number) => row(220, (i) => { const p = [x, i * 0.1 - 30 + 8]; return y(p[0], p[1], noise(p.map((v) => v / 41)), noise([(0.8 * p[0] - 0.6 * p[1]) / 6.7, (0.6 * p[0] + 0.8 * p[1]) / 6.7])); }), lanes = [-27.8, -16.7, 16.7, 27.8].map(strip), live = lanes.map(sd), step = Math.max(...lanes.map((l) => mean(l.slice(1).map((v, i) => Math.abs(v / l[i] - 1))))); check('bir şeridin içi canlı ama lekeli değil', Math.min(...live) > 0.02 && Math.max(...live) < 0.10 && step < 0.02, `${pc(Math.min(...live))}–${(100 * Math.max(...live)).toFixed(1)} oynar, 10 cm'de ortalama ${pc(step)}`);
}

console.log('\n3. AŞINMA');
{
  const used = f.fn('used') as (p: number[]) => number, turf = f.fn('turf'), at = { kale: used([48.4, 0]), penaltı: used([39, 0]), orta: used([0, 0]), kanat: used([25, 28]) }; check('en çok kale önü, sonra orta ve penaltı noktası, kanat dokunulmamış', at.kale > at.orta && at.kale > at.penaltı && Math.min(at.orta, at.penaltı) > 0.4 && at.kanat < 0.01 && used([-48.4, 0]) === at.kale, Object.entries(at).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', '));
  const c = (x: number, z: number) => turf([x, z], EVEN, EVEN, [0, 0.4, 0.92], 0.03, 0)[0] as number[], old = c(48.4, 0), fresh = c(48.4, 28); check('aşınan çim solar ama yeşil kalır', old[0] / old[1] > 1.1 * (fresh[0] / fresh[1]) && old[1] > 1.4 * old[0] && old[1] > 2.5 * old[2] && Math.abs(lum(old) / lum(fresh) - 1) < 0.35, `kırmızı/yeşil ${(fresh[0] / fresh[1]).toFixed(2)} → ${(old[0] / old[1]).toFixed(2)}`);
}

console.log('\n4. KİREÇ');
{
  const skies = (['day', 'evening', 'night'] as const).flatMap((t) => [false, true].map((r) => { stand([...TV[0]], [...TV[1]], t, r); return { line: lum(look(0, -7)), grass: lum(look(1.5, -7)) }; })), least = Math.min(...skies.map((s) => s.line / s.grass)); check('çizgi her saatte ve yağmurda çimden ayrılır', least > 2, `en az ${least.toFixed(1)} kat parlak`);
  stand([...TV[0]], [...TV[1]], 'day'); const far = sd(row(60, (i) => lum(look(0, -24 + i * 0.25)))); check('uzaktan çizgi düzgündür, kırpışmaz', far < 0.05, pc(far));
  near = true; stand([42.6, 0.9, 5.2], [44.5, 0, 2.6], 'day'); const run = (dx: number) => row(240, (i) => lum(look(44.5 + dx, 1.6 + i * 0.0083))), mid = run(0), rim = run(0.058), out = run(0.4); near = false; check('yakında kenarı yaprak yaprak biter, ortası dolu kalır', sd(rim) > 1.5 * sd(mid) && mean(mid) > 2 * mean(out) && mean(rim) < mean(mid) && mean(rim) > mean(out), `ortası ${mean(mid).toFixed(2)}, kenarı ${mean(rim).toFixed(2)}, çim ${mean(out).toFixed(2)}`);
}

console.log('\n5. KARELİ BİÇİM');
{
  const mow = (squares: boolean) => { high.p.u.uCheck.value = squares ? 1 : 0; }, grade = compile('uniform sampler2D inputBuffer; uniform float aspect; uniform vec4 src; uniform vec2 at;\n' + /const GRADE = [^`]*`([\s\S]*?)`;/.exec(readFileSync(new URL('../src/render/post.ts', import.meta.url), 'utf8'))![1] + '\nvoid main(){ vec4 o; mainImage(src, at, o); gl_FragColor = o; }');
  /** how bright the eye gets it behind the grading of post.ts, 0..255 */
  const steps = (lin: number[]) => { for (const [k, v] of Object.entries({ src: [...lin, 1], at: [0.5, 0.5], aspect: 1.78, uExpo: 1.14, uSat: 1.12, uCon: 0.34, uCen: [0.5, 0.5] })) grade.set(k, v); grade.set('gl_FragCoord', [400, 300, 0, 1]); grade.run(); return lum((grade.get('gl_FragColor').slice(0, 3) as number[]).map((v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055))); };
  /** 32 squares by day without a line in them, as the match camera has them. t = the mean of those that are light both ways, light along, light across, dark both ways. along = what a band differs from the one beside it, across = from the one behind it, span = the brightest from the deepest */
  const tones = (squares: boolean, snow = false) => {
    mow(squares); stand([...TV[0]], [...TV[1]], 'day', false, high, snow); const l: number[][] = [[], [], [], []];
    for (const i of [-5, -4, -3, -2, 2, 3, 4, 5]) for (const j of [-4, -3, -2, -1]) for (let k = 0; k < 12; k++) l[(i & 1) * 2 + (j & 1)].push(steps(look(i * 5.5555 + (((k * 0.37) % 1) - 0.5) * 2.4, j * 5.3333 + (((k * 0.61) % 1) - 0.5) * 2.4)));
    const t = l.map(mean), [a, b, c, d] = t; return { t, along: (a + b - c - d) / 2, across: (a + c - b - d) / 2, span: a - d, reads };
  };
  const S = tones(false), Q = tones(true), snow = tones(true, true), [ll, la, lx, dd] = Q.t, n1 = (v: number) => v.toFixed(1), say = (q: typeof S) => `yan yana ${n1(q.along)}, boyuna ${n1(q.across)}`;
  check('şeritli zemin maç kamerasından tek yönlü kalır', S.along > 15 && Math.abs(S.across) < 0.3 * S.along, `255 basamakta ${say(S)}`);
  check('kareli zemin iki yönde de okunur, ikisi birbirine yakın', Q.along > 0.4 * S.along && Q.across > 0.35 * S.along && Q.across > 0.5 * Q.along && Q.across < 1.4 * Q.along, say(Q));
  check('kesişimler açık, ara ve koyu', Math.min(ll - Math.max(la, lx), Math.min(la, lx) - dd) > 0.25 * Q.span, [ll, la, lx, dd].map((v) => v.toFixed(0)).join(' / '));
  check('satranç tahtası değil: şeritliden çok kontrastlı olmaz, ortalama parlaklık aynı', Q.span > 0.85 * S.along && Q.span < 1.35 * S.along && Math.abs(mean(Q.t) / mean(S.t) - 1) < 0.04, `en açıkla en koyu arası ${n1(Q.span)}, şeritlide ${n1(S.along)}, ortalama ${mean(Q.t).toFixed(0)} ve ${mean(S.t).toFixed(0)}`);
  check('karda geri planda kalır', Math.abs(snow.span) < 0.5 * Q.span, `en açıkla en koyu arası ${n1(snow.span)}`); check('fazladan doku okumaz', Q.reads === S.reads, `${S.reads} / ${Q.reads}`);

  mow(true); stand([...TV[0]], [...TV[1]], 'night'); const turf = f.fn('turf'), views = { ana: [0, 0.4, 0.92], karşı: [0, 0.4, -0.92], 'sol kale': [0.92, 0.4, 0], 'sağ kale': [-0.92, 0.4, 0] }, both = Object.entries(views).map(([name, V]) => {
    const y = (x: number, z: number) => lum(turf([x, z], EVEN, EVEN, V, 0.03, 0)[0]), x = (i: number) => 11.111 * (i - 2.5); return { name, along: mean(row(6, (i) => Math.abs(y(x(i) + 5.5555, 20) / y(x(i) + 11.111, 20) - 1))), across: mean(row(6, (i) => Math.abs(y(x(i), 21.3333) / y(x(i), 26.6666) - 1))) };
  });
  check('kareler her yandan kare', both[0].along > 0.12 && both[0].across > 0.1 && both.every((b) => Math.min(b.along, b.across) > 0.045), both.map((b) => `${b.name} ${pc(b.along)} ve ${(100 * b.across).toFixed(1)}`).join(', '));

  // the real blades: how far their tips lie from their roots, along and across, in the middle of four squares
  const s: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: '' }; (high.p.blades.material as THREE.Material).onBeforeCompile(s, null as any);
  const v = compile(assemble('uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; attribute vec3 position, normal; attribute vec2 uv;\n' + s.vertexShader, C, NUMS), ENV, 'vertex');
  const lay = (squares: boolean) => {
    const along: number[] = [], across: number[] = []; let seed = 7; const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const i of [2, 3]) for (const j of [-3, -2]) {
      const at = [i * 5.5555, 0, j * 5.3333]; for (const [k, x] of Object.entries({ uCheck: squares ? 1 : 0, uFocus: at, uBladeAmt: 1, uBall: [0, -9, 0], uBallR: 0.125, uMark: () => [0, 0, 0, 0], cameraPosition: [at[0], 1.5, at[2] + 2], cell: 2 })) v.set(k, x);
      for (let n = 0; n < 500; n++) { v.set('ofs', [dice(), dice(), dice() * 6.283, dice()]); const [root, tip] = [0, 1].map((t) => { v.set('position', [0, t, 0]); v.run(); return v.get('vW') as number[]; }); along.push((root[2] - tip[2]) * (i & 1 ? -1000 : 1000)); across.push((tip[0] - root[0]) * (j & 1 ? -1000 : 1000)); }
    }
    return [mean(along), mean(across)];
  }, one = lay(false), two = lay(true);
  check('yakındaki teller de biçime göre yatar: şeritte tek yöne, karede iki yöne, boyları aynı', one[1] < 0.35 * one[0] && two[0] > 0.6 * one[0] && two[1] > 0.6 * two[0] && Math.abs(Math.hypot(...two) / Math.hypot(...one) - 1) < 0.1, `boyuna ve enine ${one.map(n1).join(' / ')} mm, karede ${two.map(n1).join(' / ')} mm`);
}

console.log('\n6. EV SAHİBİ');
{
  const pen: any = new Proxy({}, { get: () => () => {}, set: () => true }); (globalThis as any).document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };
  const { World } = await import('../src/render/world.ts'), { TEAMS } = await import('../src/player/kit.ts'), { dress } = await import('../src/player/wardrobe.ts'), SQUARES = ['ŞİMŞEK', 'ARNO', 'FALKEN', 'MOLEN'];
  // the very clubs() of the game, on a world of which only the lawn is real
  const seat = () => ({ value: new THREE.Color() }), w: any = { pitch: high.p, stadium: { u: { uTeam: seat(), uTeam2: seat() } }, crowd: { host() {}, recolor() {} }, bench: { dress() {} } }, mat = high.p.mesh.material as THREE.Material, was = JSON.stringify([mat.version, mat.defines]); let wrong = 0, other = 0, n = 0;
  for (const snow of [false, true]) for (const home of TEAMS) for (const away of TEAMS) { if (home === away) continue; const [h, a] = dress(home, away, snow, TEAMS.map((t) => t.gk)); World.prototype.clubs.call(w, h, a); n++; if (h.kit !== home.kit) other++; if (high.p.u.uCheck.value !== (SQUARES.includes(home.name) ? 1 : 0)) wrong++; }
  check('biçim yalnız ev sahibinden gelir: rakip, ikinci forma ve kar değiştirmez', !wrong && other > 0 && SQUARES.every((s) => TEAMS.some((t) => t.name === s)), `${n} maç, ${other} kez ev sahibi ikinci formada`); check('takım değişince yeni gölgelendirici istenmez', JSON.stringify([mat.version, mat.defines]) === was);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi doğru'); if (bad) process.exitCode = 1;
