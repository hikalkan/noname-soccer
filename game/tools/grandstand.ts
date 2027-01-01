// node --experimental-transform-types tools/grandstand.ts - tribün her açıda bütün mü: gerçek stat geometrisine gerçek yönetmenin kameralarından ışın atılır, neyin silindiğine gölgelendiricinin kendisi karar verir. Çatının açıklığı dışında hiçbir yerden gök görünmemeli, tribündeki kameranın önü açık kalmalı, içeri girip çıkarken resim sıçramamalı
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assemble, compile, type Program } from './glsl.ts';

const T0 = Date.now(), DT = 1 / 60, G = globalThis as any, ROOT = fileURLToPath(new URL('..', import.meta.url)); let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, pct = (v: number) => `yüzde ${(100 * v).toFixed(1)}`;
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (/\/src\/.*\.json$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8') };
  if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx); return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
{ const pen: any = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 700 }) : () => {}), set: () => true }); G.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) }; }
G.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { FRONT, SD, Stadium } = await import('../src/render/stadium.ts'), { ROOF } = await import('../src/render/daylight.ts'), { Crowd, BLOCKS } = await import('../src/render/crowd.ts'), { cards, FLAG, PERSON } = await import('../src/render/supporters.ts'), { TEAMS } = await import('../src/player/kit.ts'), { Director } = await import('../src/game/director.ts'), { Sim } = await import('../src/game/sim.ts'), { F } = await import('../src/game/field.ts');
type V = THREE.Vector3; const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------------ the stadium as the GPU gets it
const stadium = new Stadium(); await stadium.init(new THREE.Scene()); const shells = stadium.group.children.slice(0, 6) as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
const C = THREE.ShaderChunk as any, VERT = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform vec3 cameraPosition; attribute vec3 position; attribute vec3 normal; attribute vec2 uv;\n', FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; vec4 linearToOutputTexel(vec4 v){ return v; }\nvec4 graded(sampler2D t, vec2 p, vec2 a, vec2 b){ return texture2D(t, p); }\n';
const wall = compile(assemble(FRAG + shells[0].material.fragmentShader.replaceAll('textureGrad(', 'graded('), C, {})), cut = wall.fn('cut'), folk = [cards(BLOCKS), PERSON, FLAG].map((s) => compile(assemble(VERT + s.vertex, C, {}), {}, 'vertex'));
/** what the shaders know about the lens */
const tell = (eye: V, near: boolean) => { for (const p of [wall, ...folk] as Program[]) { p.set('cameraPosition', eye.toArray()); p.set('uNearCut', near ? 1 : 0); } };
const gone = (x: number, y: number, z: number) => { if (z < 0) return false; /* over there only the dugouts are let in, bench.ts fills them */ wall.set('vW', [x, y, z]); try { cut(); return false; } catch (e: any) { if (!e.discard) throw e; return true; } };
/** what it was before: all of the near stand, whenever a shot asked for it */
const before = (_: number, y: number, z: number) => z > FRONT && y > 0.2;

/** triangles in small heaps, each with its box: a, two edges */
const HEAP = 32, tri: number[] = [], box: number[] = []; for (const m of shells) { const p = m.geometry.attributes.position.array, ix = m.geometry.index!.array; for (let i = 0; i < ix.length; i += 3) { const [a, b, c] = [ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3]; tri.push(p[a], p[a + 1], p[a + 2], p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2], p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]); } }
const T = new Float64Array(tri), COUNT = T.length / 9; for (let h = 0; h < COUNT; h += HEAP) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = h; i < Math.min(COUNT, h + HEAP); i++) for (let k = 0; k < 3; k++) { const a = T[i * 9 + k], b = a + T[i * 9 + 3 + k], c = a + T[i * 9 + 6 + k]; lo[k] = Math.min(lo[k], a, b, c); hi[k] = Math.max(hi[k], a, b, c); } box.push(...lo, ...hi); }
const B = new Float64Array(box);
/** metres to the first thing that is there along the way d from o, not nearer than `from`; Infinity = sky */
function meet(o: V, d: V, from: number, off: ((x: number, y: number, z: number) => boolean) | null): number {
  const ix = 1 / d.x, iy = 1 / d.y, iz = 1 / d.z; let best = Infinity; const g = -o.y * iy; if (g > from && Math.abs(o.x + d.x * g) < 66 && Math.abs(o.z + d.z * g) < 48) best = g;      // the lawn, pitch.ts
  for (let h = 0, n = 0; h < B.length; h += 6, n += HEAP) {
    const x0 = (B[h] - o.x) * ix, x1 = (B[h + 3] - o.x) * ix, y0 = (B[h + 1] - o.y) * iy, y1 = (B[h + 4] - o.y) * iy, z0 = (B[h + 2] - o.z) * iz, z1 = (B[h + 5] - o.z) * iz; if (Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), from) > Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), best) + 1e-6) continue;
    for (let i = n * 9; i < Math.min(COUNT, n + HEAP) * 9; i += 9) {
      const ax = T[i + 3], ay = T[i + 4], az = T[i + 5], bx = T[i + 6], by = T[i + 7], bz = T[i + 8], px = d.y * bz - d.z * by, py = d.z * bx - d.x * bz, pz = d.x * by - d.y * bx, det = ax * px + ay * py + az * pz; if (Math.abs(det) < 1e-12) continue;
      const sx = o.x - T[i], sy = o.y - T[i + 1], sz = o.z - T[i + 2], u = (sx * px + sy * py + sz * pz) / det; if (u < -1e-6 || u > 1 + 1e-6) continue; const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, v = (d.x * qx + d.y * qy + d.z * qz) / det; if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const t = (bx * qx + by * qy + bz * qz) / det; if (t > from && t < best && !off?.(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t)) best = t;
    }
  }
  return best;
}
/** out through the hole in the roof, where the sky belongs; its rim is drawn within 1.6 m of that line, tools/daylight.ts */
const open = (o: V, d: V) => { const t = (ROOF.Y - o.y) / d.y; if (!(t > 0)) return false; const x = Math.abs(o.x + d.x * t) - ROOF.X, z = Math.abs(o.z + d.z * t) - ROOF.Z; return Math.hypot(Math.max(x, 0), Math.max(z, 0)) + Math.min(Math.max(x, z), 0) < ROOF.R + 1.6; };

const W = 32, H = 18, cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.12, 900), way = V(), front = V();
/** the lines of sight of a picture, W x H of them */
function* rays(n = 1) { cam.getWorldDirection(front); for (let j = 0; j < H; j += n) for (let i = 0; i < W; i += n) { way.set(((i + 0.5) / W) * 2 - 1, 1 - ((j + 0.5) / H) * 2, 0.5).unproject(cam).sub(cam.position).normalize(); yield cam.near / way.dot(front); } }
/** shares of the picture: sky where the whole stadium has none, unless it is that in the roof; the near stand; `rest` = the near stand between the lens and the lawn */
function picture(off: typeof gone, n = 1) { let hole = 0, near = 0, rest = 0, all = 0; const e = cam.position; for (const from of rays(n)) { all++; const t = meet(e, way, from, off); if (t === Infinity) { if (!open(e, way) && meet(e, way, from, null) < Infinity) hole++; continue; } if (e.z + way.z * t <= FRONT) continue; near++; const g = -e.y / way.y; if (g > 0 && Math.abs(e.x + way.x * g) < F.HX && Math.abs(e.z + way.z * g) < F.HZ) rest++; } return { hole: hole / all, near: near / all, rest: rest / all }; }

console.log('\n1. ÇANAK');
{
  // behind the last row is a wall, and between its top and the roof a slit one metre high lets the light in: over that wall is sky, under its top there is none
  const back = shells[5].geometry.attributes.position, far = SD.A + 20; let top = 0, out = 0; for (let i = 0; i < back.count; i++) if (Math.abs(back.getX(i)) > far) { top = Math.max(top, back.getY(i)); out = Math.max(out, Math.abs(back.getX(i)) - SD.A + SD.R); }
  /** how high the way d from o is where it reaches that wall */
  const over = (o: V, d: V) => { let a = 0, b = 400; for (let i = 0; i < 30; i++) { const t = (a + b) / 2, x = Math.max(0, Math.abs(o.x + d.x * t) - SD.A + SD.R), z = Math.max(0, Math.abs(o.z + d.z * t) - SD.B + SD.R); if (Math.hypot(x, z) < out) a = t; else b = t; } return o.y + d.y * a; };
  /** a seam between two parts, far finer than a pixel: two centimetres higher or lower there is something */
  const seam = (o: V, d: V) => [0.02, -0.02].some((h) => meet(V(o.x, o.y + h, o.z), d, 0.12, null) < Infinity);
  let holes = 0, sky = 0, all = 0, where = ''; for (const x of [-48, -24, 0, 24, 48]) for (const z of [-32, -12, 12, 32]) for (const y of [0.6, 2.35, 5]) for (let a = 0; a < 6.28; a += 0.13) for (const up of [-0.05, 0.02, 0.06, 0.1, 0.15, 0.2, 0.26, 0.33, 0.42, 0.55, 0.8, 1.2]) { all++; const o = V(x, y, z); way.set(Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)); if (meet(o, way, 0.12, null) < Infinity) continue; if (over(o, way) > top - 0.3) sky++; else if (!seam(o, way)) { holes++; where ||= ` (${x}, ${y}, ${z}) yön ${a.toFixed(2)}, yukarı ${up}`; } }
  check('stat kapalı bir çanak: gök yalnız çatının açıklığında ve arka duvarın üstünde', !holes && sky > all * 0.05, `${all} bakış, ${sky} gök, ${holes} delik${where}; duvar ${top.toFixed(1)} m`);
}

// ------------------------------------------------------------------ the real cameras
const world: any = { cam, nearCut: false, post: { setDof() {} }, focusShadows() {} }, cast: any = { ball: V(), a: [] };
const stage = (kind: string, x: number, z: number, team = 0) => { const S: any = new Sim({ half: 110, difficulty: 0.76, seed: 3, human: false }); S.phase = 'setpiece'; Object.assign(S.ball, { x, z, y: F.BALL, vx: 0, vy: 0, vz: 0, owner: null }); S.set = { kind, team, x, z, taker: S.nearest(team, x, z, 1), ready: true, why: '', indirect: false, t: 0 }; cast.ball.set(x, F.BALL, z); const D: any = new Director(world, cast); D.setDir = S.dir[team]; return { S, D }; };
interface Scene { name: string; mode: 'behind' | 'corner'; S: any; D: any }
const scenes: Scene[] = []; for (const team of [0, 1]) { for (const x of [20, 33, 45]) for (const z of [-30, -23, -8, 8, 23, 30]) { const s = new Sim({ half: 110, difficulty: 0.76, seed: 3, human: false }).dir[team]; scenes.push({ name: `serbest vuruş ${s * x}, ${z}`, mode: 'behind', ...stage('freekick', s * x, z, team) }); } }
for (const end of [1, -1]) { for (const side of [1, -1]) { const q = stage('penalty', end * (F.HX - F.SPOT), 0); q.S.pk = { end, lens: side, t: 0 }; scenes.push({ name: `penaltı ${end}`, mode: 'behind', ...q }); scenes.push({ name: `korner ${end}, ${side}`, mode: 'corner', ...stage('corner', end * F.HX, side * F.HZ, new Sim({ half: 110, difficulty: 0.76, seed: 3, human: false }).dir[0] === end ? 0 : 1) }); } }

const crowd = new Crowd(); crowd.build(new THREE.Scene(), TEAMS[0].kit, TEAMS[3].kit, 1); const inWay = folk.map((p) => p.fn('inWay')), list = (m: THREE.Mesh) => { const g = m.geometry as THREE.InstancedBufferGeometry, P = g.attributes.iP as THREE.BufferAttribute; return Array.from({ length: g.instanceCount }, (_, i) => V().fromBufferAttribute(P, i)).filter((p) => p.z > FRONT); }, men = list(crowd.mesh), flags = list(crowd.flags);
/** how many people and flags of the near stand are in the picture */
const heads = () => { let n = 0; const s = V(); for (const [i, l, tall] of [[0, men, 2.4], [2, flags, 4.3]] as const) for (const q of l) if ([0, tall / 2, tall].some((h) => { s.set(q.x, q.y + h, q.z).applyMatrix4(cam.matrixWorldInverse); if (s.z > -cam.near) return false; s.applyMatrix4(cam.projectionMatrix); return Math.abs(s.x) < 1 && Math.abs(s.y) < 1; }) && !inWay[i]([q.x, q.y + tall, q.z])) n++; return n; };

console.log('\n2. DURAN TOP VE MAÇ KAMERASINA DÖNÜŞ');
{
  let hole = 0, old = 0, worst = '', seen = 0, frames = 0, wrong = 0, blocked = 0, inside = 0, people = 0; const told: string[] = [];
  for (const q of scenes) {
    const { S, D } = q; cast.ball.copy(S.ball); D.cut(q.mode); D.update(DT, S, 0); tell(cam.position, world.nearCut); const now = picture(gone), was = picture(before); if (now.hole > hole) { hole = now.hole; worst = q.name; } old = Math.max(old, was.hole); if (/-23$/.test(q.name) && /33,/.test(q.name)) { seen = Math.max(seen, now.near); told.push(`${q.name}: boş gök ${pct(was.hole)} → ${pct(now.hole)}, yakın tribün ${pct(now.near)}`); } if (now.rest) blocked++;
    // it is taken, and the match camera comes: the ball is on its way into the box meanwhile
    S.set = null; S.pk = null; S.phase = 'play'; D.to('play', 0.95); for (let i = 1; i < 130; i++) {
      cast.ball.x += (Math.sign(cast.ball.x) * 48 - cast.ball.x) * 0.02; cast.ball.z *= 0.98; Object.assign(S.ball, { x: cast.ball.x, z: cast.ball.z }); D.update(DT, S, i * DT); const e = cam.position; if (world.nearCut !== (e.z > F.HZ + 5)) wrong++;
      if (i % 4 === 0) { frames++; tell(e, world.nearCut); if (e.z > FRONT) { inside++; people = Math.max(people, heads()); } const p = picture(gone, 2); if (p.hole > hole) { hole = p.hole; worst = `${q.name}, dönüşün ${i}. karesi`; } if (p.rest) blocked++; }
    }
  }
  console.log(told.map((s) => '    ' + s).join('\n')); check('bildirilen yerde boş gök yerine tribün var', seen > 0.1); check('hiçbir duran topta ve dönüşte tribünde delik yok', hole === 0, `${scenes.length} yer, ${frames} dönüş karesi, en kötüsü ${pct(hole)} ${worst}; eski kural ${pct(old)}`);
  check('sahanın önünde yakın tribün durmaz', !blocked, `${blocked} resim`); check('kesme yalnız panoların arkasındaki kamera için açılır', !wrong && inside > 40, `${inside} kare tribünün içinde`); check('oradaki kameranın önünde seyirci ve bayrak yok', !people, `en çok ${people}`);
}
{
  // close-ups on the near side of the pitch, whichever way the man looks
  const body = (x: number, z: number, f: number) => ({ f, view: { root: { position: V(x, 0, z) }, rig: { idx: {} } } }); cast.joint = (a: any, _: number, to: V) => to.copy(a.view.root.position).setY(1.65); let hole = 0, n = 0, worst = '';
  for (const mode of ['ref', 'foul', 'face', 'react', 'row', 'law']) for (const x of [-46, -20, 10, 38]) for (const z of [26, 33]) for (let f = 0; f < 6.28; f += 0.7) { const { S, D } = stage('freekick', x, z); cast.a = Array.from({ length: 25 }, (_, i) => body(x + (i === 1 ? Math.sin(f) : 0), z + (i === 1 ? Math.cos(f) : 0), f)); Object.assign(D, { heroId: 0, byId: 1, faceId: 0, refId: 22, lawX: x, lawZ: 26, lawD: f < 3 ? 1 : -1 }); D.cut(mode); D.update(DT, S, 0); n++; tell(cam.position, world.nearCut); const p = picture(gone, 2).hole; if (p > hole) { hole = p; worst = ` ${mode} ${x}, ${z}`; } }
  check('yakın çizgideki yakın çekimlerde de delik yok', hole === 0, `${n} resim, ${pct(hole)}${worst}`);
}
{
  // a lens that goes back into the stand with 30 m/s, whichever way it looks: how much of a picture is another one only because it has moved on since the last. What is left out, not what is seen
  const was = V(), depth = (from: number, off: typeof gone | null) => Math.min(999, meet(cam.position, way, from, off)), both = (x: number, y: number, z: number) => z >= was.z || gone(x, y, z) /* what the lens has just passed is no news */; let now = 0, old = 0, at = ''; cam.fov = 40; cam.near = 0.12; cam.updateProjectionMatrix();
  for (const x of [-20, 45]) for (const y of [3, 6, 10]) for (const a of [0, 0.7, 1.2, 1.6, 2.2, -0.9, -1.5]) for (let z = FRONT - 0.7; z < FRONT + 8; z += 0.5) {
    if (y < 1.4 + 0.488 * (z - SD.B)) break; /* no lens is ever under the seats */ was.copy(cam.position); cam.position.set(x, y, z); cam.lookAt(x + Math.sin(a) * 20, y - 2, z - Math.cos(a) * 20); cam.updateMatrixWorld(); if (z < FRONT - 0.5) continue; const hits: number[] = [], first = z < FRONT; let k = 0, n = 0, m = 0; tell(was, true); for (const from of rays(2)) hits.push(depth(from, both)); tell(cam.position, true); for (const from of rays(2)) { if (Math.abs(hits[k++] - depth(from, both)) > 0.05) n++; if (first && Math.abs(depth(from, null) - depth(from, before)) > 0.05) m++; }
    if (n / k > now) { now = n / k; at = `x ${x}, y ${y}, z ${z.toFixed(1)}, yön ${a}`; } old = Math.max(old, m / k);
  }
  check('kamera tribüne girip çıkarken resim sıçramaz', now < 0.1 && now < old / 4, `bir karede en çok ${pct(now)} (${at}); eski anahtar ${pct(old)}`);
}

console.log('\n3. MAÇ KAMERASI');
{
  let hole = 0, near = 0, rest = 0, n = 0, inside = 0, people = 0, low = 99, place = ''; for (const zoom of [0, 1, 2]) for (const x of [-48, -24, 0, 24, 48]) for (const z of [-31, -10, 10, 31]) for (const end of [false, true]) {
    const { S, D } = stage('freekick', x, z); S.set = null; S.phase = 'play'; D.zoom = zoom; D.chance = zoom ? 0 : 1; D.cut(end ? 'end' : 'play'); D.t = end ? 12 : 0; D.update(DT, S, 0); n++; low = Math.min(low, cam.position.y); tell(cam.position, world.nearCut); const p = picture(gone, 2); hole = Math.max(hole, p.hole); rest = Math.max(rest, p.rest); if (p.near > near) { near = p.near; place = `${x}, ${z}, uzaklık ${zoom}${end ? ', son' : ''}`; }
    if (cam.position.z > FRONT) { inside++; people = Math.max(people, heads()); }
  }
  check('açık oyunda ve bitişte ne delik ne engel var', !hole && !rest, `${n} yer, delik ${pct(hole)}, engel ${pct(rest)}`); check('resim eskisi gibi: yakın tribünden, seyirciden, bayraktan iz yok', !near && !people && inside > 20, `tribünün içinden ${inside} resim, ${pct(near)}${place && ` (${place})`}, ${people} kişi`); check('gerçek seyirciler için fazla yüksekte: onlara bedel ödemez', low - 0.25 > 4.3, `en alçak ${low.toFixed(2)} m, sarsıntı payı 0.25`);
  tell(V(0, 2.35, 38), true); check('sahadaki kamera için herkes yerinde', [...men, ...flags].every((q) => !inWay.some((f) => f([q.x, q.y + 2.4, q.z]))), `${men.length} kişi, ${flags.length} bayrak`);
  // the near side costs a lens on the grass no more than the other three do; limits of tools/supporters.ts
  const TRIS = (crowd as any).body.index.count / 3, eye = new THREE.PerspectiveCamera(37, 16 / 9, 0.12, 900), cost = (['low', 'medium', 'high'] as const).map((q) => { crowd.detail(q); let top = 0; for (let x = -48; x <= 48; x += 12) for (let z = -32; z <= 32; z += 8) for (let a = 0; a < 6.28; a += 0.35) { eye.position.set(x, 0.62, z); eye.lookAt(x + Math.sin(a) * 5, 0.72, z + Math.cos(a) * 5); eye.updateMatrixWorld(); const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)); let k = 0; for (const b of crowd.blocks) { b.lod.updateMatrixWorld(); b.lod.update(eye); const m = b.lod.levels[0].object as THREE.Mesh; if (m.visible && fr.intersectsObject(m)) k += b.geo.instanceCount; } top = Math.max(top, k); } return top * TRIS; });
  check('çimdeki kamera gerçek seyirci bütçesini aşmaz', cost[0] < 2.5e5 && cost[1] < 5e5 && cost[2] < 8e5, cost.map((v) => `${Math.round(v / 1000)} bin üçgen`).join(', '));
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi doğru'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
