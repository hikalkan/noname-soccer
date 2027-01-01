// node tools/woodwork.ts - kalenin kendisi, tarayıcısız: direkler, köşeler, yerdeki boru, arka direkler, halatlar ve kancalar. Ağın görünüşünü tools/netlook.ts, hareketini tools/netfeel.ts ölçer. Bir sınır aşılırsa çıkış kodu 1
// 1. ağız mouth.ts'nin ölçüsünde kalır, hiçbir süs içine taşmaz; köşe kaynağı iki boruyu boşluksuz birleştirir
// 2. her yüz dışarı bakar, hiçbir normal bozuk değil
// 3. ağ bir yere bağlı: borunun içinden geçmez, gergi halatı köşesinden arka direğe varır ve ağ esneyince onunla gider
// 4. halat uzakta bir pikselin altına inmez, solar; ufak parçalar uzaktan çizilmez; çimdeki dip gölgesi yumuşak biter
// 5. iki kale aynı modeli paylaşır, yükü sınırlı
import * as THREE from 'three';
import { F } from '../src/game/field.ts';
import { Goal } from '../src/render/goal.ts';
import { assemble, compile } from './glsl.ts';

let bad = 0; const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(56)} ${note}`); }, mm = (x: number) => `${(x * 1000).toFixed(1)} mm`;
const { GW, GH, GD, POST } = F, goal = new Goal(1), other = new Goal(-1), meshes = (g: Goal) => { const l: THREE.Mesh[] = []; g.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) l.push(o as THREE.Mesh); }); return l; }, all = meshes(goal), part = (name: string, l = all) => l.find((o) => o.name === name)!;
const points = (m: THREE.Mesh, attribute = 'position') => { const a = m.geometry.attributes[attribute]; return Array.from({ length: a.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(a, i)); }, SOLID = ['frame', 'steel', 'fine', 'ropes'], most = (a: number[]) => a.reduce((x, y) => Math.max(x, y), -Infinity), least = (a: number[]) => a.reduce((x, y) => Math.min(x, y), Infinity);

console.log('1. Ölçüler ve köşeler');
{
  const inside = SOLID.map((n) => points(part(n)).filter((p) => p.x > -1 && p.x < GD - 0.02 && Math.abs(p.z) < GW - POST - 1e-3 && p.y > 0.08 && p.y < GH - POST - 1e-3).length); ok('ağızda ve kalenin içinde hiçbir parça yok', inside.every((n) => !n), SOLID.map((n, i) => `${n} ${inside[i]}`).join(', '));
  const frame = points(part('frame')), axis = (p: THREE.Vector3) => Math.min(Math.hypot(p.x, p.y - Math.min(p.y, GH), Math.abs(p.z) - GW), Math.hypot(p.x, p.y - GH, Math.max(0, Math.abs(p.z) - GW))), corner = (p: THREE.Vector3) => Math.hypot(p.x, p.y - GH, Math.abs(p.z) - GW), straight = frame.filter((p) => p.y >= 0 && corner(p) > 0.12).map(axis), bent = frame.filter((p) => corner(p) <= 0.12).map(axis);
  ok('direk ve üst direk topun çarptığı kalınlıkta', Math.abs(most(straight) - POST) < 1e-5 && Math.abs(least(frame.map((p) => p.x)) + POST) < 2e-4, `yarıçap ${mm(most(straight))}`); ok('köşenin ucu ölçülü taşar', most(bent) < POST + 0.025, `en çok ${mm(most(bent) - POST)}`);
  const cut = frame.filter((p) => corner(p) < 0.12 && Math.abs(p.y - GH - Math.abs(p.z) + GW) < 1e-5), alone = cut.filter((p) => cut.filter((q) => q.distanceTo(p) < 1e-5).length < 2); ok('köşe kaynağında iki boru boşluksuz buluşur', cut.length >= 100 && !alone.length, `${cut.length} nokta, açıkta ${alone.length}`);
}

console.log('\n2. Yüzler');
for (const name of [...SOLID, 'feet']) {
  const m = part(name), p = points(m), ix = m.geometry.index!; if (name === 'feet') { ok('feet sonlu', p.every((v) => Number.isFinite(v.x + v.y + v.z))); continue; }
  const n = points(m, 'normal'), a = new THREE.Vector3(), b = new THREE.Vector3(); let turned = 0, count = 0; for (let t = 0; t < ix.count; t += 3) { const [i, j, k] = [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)]; a.subVectors(p[j], p[i]).cross(b.subVectors(p[k], p[i])); if (a.length() < 1e-10) continue; count++; if (a.dot(b.copy(n[i]).add(n[j]).add(n[k])) <= 0) turned++; }
  ok(`${name}: her yüz dışarı bakar`, !turned && n.every((v) => Math.abs(v.length() - 1) < 1e-3) && p.every((v) => Number.isFinite(v.x + v.y + v.z)), `${count} üçgen, ters ${turned}`);
}

console.log('\n3. Ağın bağları');
const ropes = part('ropes'), net = part('net'), slot: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; (ropes.material as THREE.Material).onBeforeCompile(slot, null as any);
{
  const pipe = points(part('steel')).filter((p) => p.y < 0.068 && p.x > 0.2 && p.x < GD + 0.3), gap = (p: THREE.Vector3) => Math.max(Math.abs(p.z) - GW, p.x - GD), turn = (p: THREE.Vector3) => p.x > GD - 0.12 && Math.abs(p.z) > GW - 0.12; ok('yerdeki boru ağın dışından geçer', pipe.length > 100 && pipe.every((p) => gap(p) > (turn(p) ? -0.01 : 0.015)), `düzde en az ${mm(least(pipe.filter((p) => !turn(p)).map(gap)))}`);
  const place = points(ropes), tug = ropes.geometry.attributes.tug, rest = points(net), lace = place.filter((p, i) => p.y < 0.075 && !tug.getX(i) && !tug.getY(i) && p.x > 0.4), caught = lace.filter((p) => gap(p) < 0.004).length; ok('dikiş ipi ağın alt sırasını borunun çevresine alır', caught > 60, `${caught} nokta ağa değer`);
  const nearest = (z: number) => { const c = new THREE.Vector3(GD, GH - 0.01, z); let at = 0; rest.forEach((p, i) => { if (p.distanceTo(c) < rest[at].distanceTo(c)) at = i; }); return at; }, tied = [nearest(-GW), nearest(GW)];
  tied.forEach((k, i) => { const held = place.filter((_, j) => (i ? tug.getY(j) : tug.getX(j)) > 0.999), far = most(held.map((p) => p.distanceTo(rest[k]))), pole = (p: THREE.Vector3) => Math.hypot(p.x - GD - 0.9, p.z - (i ? 1 : -1) * (GW + 0.5)), stay = place.filter((p) => p.y > 2.65 && p.x > 1 && pole(p) < 0.1); ok(`${i ? 'sağ' : 'sol'} üst köşe arka direğe halatla bağlı`, held.length > 40 && far < 0.07 && stay.length > 10, `köşeden en çok ${mm(far)}, direkte ${stay.length} nokta`); });
  // a hard ball high into the right corner: the ropes ask where the netting is right before they are drawn
  const ball = new THREE.Vector3(), vel = new THREE.Vector3(), dt = 1 / 120, lens: any = { getCurrentViewport: (v: THREE.Vector4) => v.set(0, 0, 1920, 1080) }, ask = () => (ropes.onBeforeRender as any)(lens); let moved = 0, off = 0; goal.update(0, ball.set(0, F.BALL, 0), vel.set(0, 0, 0));
  for (let t = 0; t < 0.5; t += dt) { const x = Math.min(GD + 0.1, 0.2 + 26 * t); goal.update(dt, ball.set(F.HX + x, 2.3, 3.65), vel.set(x < GD + 0.1 ? 26 : 0, 0, 0)); ask(); const now = points(net); tied.forEach((k, i) => { const way = now[k].sub(rest[k]); moved = Math.max(moved, way.length()); off = Math.max(off, way.distanceTo(slot.uniforms.uTug.value[i])); }); }
  ok('ağ esneyince halat köşesinden kopmaz', moved > 0.01 && off < 1e-5, `köşe ${mm(moved)} oynadı, halat en çok ${mm(off)} ayrı`); goal.update(0, ball.set(0, F.BALL, 0), vel.set(0, 0, 0)); ask(); ok('sahne kesilince halat da yerinde', slot.uniforms.uTug.value.every((v: THREE.Vector3) => v.length() < 1e-6) && slot.uniforms.uH.value === 1080);
}

console.log('\n4. Malzeme ve uzaklık');
{
  const C = THREE.ShaderChunk as any, NUMS: Record<string, number> = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }; for (const k of 'NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ')) NUMS[k] = 0;
  const DEFS = { USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '', USE_COLOR: '' }, VERT = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; attribute vec3 position, normal, color; attribute vec2 uv;\n', FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; vec4 linearToOutputTexel(vec4 v){ return v; }\n';
  const build = (s: any) => ({ v: compile(assemble(VERT + s.vertexShader, C, NUMS), DEFS, 'vertex'), f: compile(assemble(FRAG + s.fragmentShader, C, NUMS), DEFS) }), paint: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }; (part('frame').material as THREE.Material).onBeforeCompile(paint, null as any);
  let error = '', rope: ReturnType<typeof build> | null = null; try { build(paint); rope = build(slot); } catch (e: any) { error = e.message; } ok('boya ve halat three.js ışığıyla derlenir', !error, error); if (!rope) process.exit(1);
  // one point on the upper side of a rope 8 mm thick, seen by a lens of 30 degrees: how many pixels it is from the middle, and how opaque
  const T = 1 / Math.tan(Math.PI / 12), v = rope!.v, seen = (away: number) => { const o: Record<string, unknown> = { modelMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], viewMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], modelViewMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -away, 1], normalMatrix: [1, 0, 0, 0, 1, 0, 0, 0, 1], projectionMatrix: [T, 0, 0, 0, 0, T, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0], position: [0, 0.004, 0], normal: [0, 1, 0], color: [1, 1, 1], uv: [0, 0], thick: 0.004, tug: [0, 0], uTug: [[0, 0, 0], [0, 0, 0]], uH: 1080 }; for (const k in o) v.set(k, o[k]); v.run(); const q = v.get('gl_Position'); return { px: ((q[1] / q[3]) * 1080) / 2, pale: v.get('vPale') as number }; }, near = seen(1.5), far = [15, 30, 60, 110].map(seen);
  ok('halat yakında gerçek kalınlığında, uzakta bir piksel ve soluk', Math.abs(near.pale - 1) < 1e-6 && far.every((s, i) => s.px > 0.5 && s.pale < (i ? far[i - 1].pale : 1)), far.map((s) => `${(2 * s.px).toFixed(1)} px %${(100 * s.pale).toFixed(0)}`).join(', '));
  const lod = goal.group.children.find((o) => (o as THREE.LOD).isLOD) as THREE.LOD, cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 500), small = part('fine'), there = (d: number) => { cam.position.set(F.HX - d, 2, 0); cam.updateMatrixWorld(); lod.update(cam); return small.visible; }; goal.group.updateMatrixWorld(true); ok('kanca ve cıvatalar yalnız yakından çizilir', there(8) && !there(60) && there(8));
  const g = compile((part('feet').material as THREE.ShaderMaterial).fragmentShader), rim = (d: number) => { g.set('vFoot', [0, POST + d, 0, 0.3]); g.set('vSoft', [POST, 0.18]); g.run(); return g.get('gl_FragColor')[3] as number; }, fall = [0, 0.03, 0.06, 0.1, 0.15, 0.18, 0.2].map(rim); ok('dip gölgesi çizgisiz biter', Math.abs(fall[0] - 0.3) < 1e-6 && fall.every((x, i) => !i || x <= fall[i - 1]) && fall[4] < 0.02 && fall[6] === 0, fall.map((x) => x.toFixed(2)).join(' '));
}

console.log('\n5. Yük');
{
  const twin = meshes(other), size = (m: THREE.Mesh) => m.geometry.index!.count / 3, still = all.filter((m) => m.name !== 'net' && m.name !== 'shade'); ok('iki kale aynı modeli paylaşır', still.every((m) => part(m.name, twin).geometry === m.geometry) && part('net', twin).geometry !== net.geometry);
  ok('kale başına en çok 8 çizim, 16 bin üçgen', all.length <= 8 && still.reduce((s, m) => s + size(m), 0) < 16000, all.map((m) => `${m.name} ${size(m)}`).join(', '));
  ok('ağdan önce çizilir, gölgeyi yalnız gövde düşürür', still.every((m) => m.renderOrder < net.renderOrder) && all.filter((m) => m.castShadow).map((m) => m.name).join() === 'frame,steel'); ok('görüş dışındaki kale çizilmez, esneyen ağ da kesilmez', all.every((m) => m.frustumCulled) && [net, ropes].every((m) => { const s = m.geometry.boundingSphere; return !!s && points(m).every((p) => p.distanceTo(s.center) < s.radius - 0.7); }) && part('shade').geometry.boundingSphere!.radius > 9);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
