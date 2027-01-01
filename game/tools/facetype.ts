// node --experimental-transform-types tools/facetype.ts - does everybody have a face of his own, hair, beard and skin aside? The real shader bends the real head for every club and the referees:
// 1. how far brows, nose, mouth and chin differ, in millimetres, and who are the nearest twins  2. what must not change: hair line, outline, lids, lips, left and right  3. a sheet of bald clay heads for the eye, art/cache/portrait/kimlik.png
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import * as THREE from 'three';
import { assemble, compile, type Program } from './glsl.ts';

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, T0 = Date.now(), f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2);
const ROOT = fileURLToPath(new URL('..', import.meta.url)), G = globalThis as any;
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx);
  return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
const pen: any = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 1 }) : /Gradient$|Pattern$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
G.document = { createElement: () => ({ width: 1, height: 1, getContext: () => pen }) }; THREE.TextureLoader.prototype.loadAsync = (async () => new THREE.Texture()) as any;
G.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { HAIRS, loadPlayers, PlayerView } = await import('../src/player/view.ts'), { persona } = await import('../src/player/visage.ts'), { TEAMS } = await import('../src/player/kit.ts'), { LOOKS, shape } = await import('../src/player/face.ts'), { faceDice } = await import('../src/game/identity.ts'); await loadPlayers();

// ---- everybody who can be on the pitch, with the faces actors.ts gives them
type V = [number, number, number]; type Man = InstanceType<typeof PlayerView>; interface One { who: string; man: Man }
const own = (i: number, n: number) => { const x = Math.sin(i * 12.9898 + n * 78.233 + 4.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; }, face = (i: number): [number, number, number, number] => [own(i, 1), own(i, 2), own(i, 3), own(i, 4)];
const view = (skin: number, keeper: boolean, f?: [number, number, number, number]) => new PlayerView(TEAMS[0].kit, { face: f, skin, hair: HAIRS[0], hairColor: '#15100c', beard: 0, fade: 0.9, boots: '#222222', height: 1, bulk: 1, num: 9, name: '', keeper });
const ALL: One[] = [...TEAMS.flatMap((t) => t.players.map((who, i) => ({ who, man: view(t.skin[i], i === 0, face(faceDice(t, i))) }))), ...[1, 3, 0].map((skin, i) => ({ who: `hakem ${i + 1}`, man: view(skin, false, face(i + 60)) }))], NOBODY = view(1, false);

// ---- the programs of the game
const NUMS: Record<string, number> = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }; for (const k of 'NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ')) NUMS[k] = 0;
const VERT = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; attribute vec3 position, normal; attribute vec2 uv; attribute vec4 tangent;\n', FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; vec4 linearToOutputTexel(vec4 v){ return v; }\n';
const DEFS = { USE_NORMALMAP: '', USE_NORMALMAP_TANGENTSPACE: '', NORMALMAP_UV: 'uv', USE_TANGENT: '', USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '', OPAQUE: '' };
const build = (mat: THREE.Material) => { const s: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }, C = THREE.ShaderChunk as any; mat.onBeforeCompile(s, null as any); const d = { ...DEFS, ...mat.defines }; return { v: compile(assemble(VERT + s.vertexShader, C, NUMS), d, 'vertex'), f: compile(assemble(FRAG + s.fragmentShader, C, NUMS), d) }; };
const skin = build(NOBODY.mat), eyes = build(NOBODY.eyes.material as THREE.Material), PARTS: Program[] = [skin.v, skin.f, eyes.v, eyes.f]; for (const p of PARTS) try { p.run(); } catch { /* only its constants are needed */ }
const plain = (v: any): any => (Array.isArray(v) ? v.map(plain) : v?.toArray ? v.toArray() : v), dress = (m: Man, ch: ArrayLike<number> = shape({})) => { m.show(ch); for (const p of PARTS) for (const [k, u] of Object.entries(m.u)) if (!(u.value as any)?.isTexture) p.set(k, plain(u.value)); };
/** where a point of the resting head goes, both seen from the middle between the eyes, metres */
const warp = skin.v.fn('headWarp'), bend = ([x, y, z]: V): V => { const w = warp([x, y + 1.705, z + 0.004], 0); return [x + w[0], y + w[1], z + w[2]]; };

// ---- the resting head: its triangles, and the skin a straight look at (x, y) meets
interface Head { at: V[]; ix: number[]; reg: number[] }
const heads = new Map<THREE.BufferGeometry, Head>(), headOf = (m: Man): Head => {
  const g = m.mesh.geometry; let h = heads.get(g); if (h) return h; const P = g.attributes.position, R = g.attributes.region, I = g.index!.array, no = new Map<number, number>(); h = { at: [], ix: [], reg: [] };
  for (let i = 0; i < I.length; i += 3) { const t = [I[i], I[i + 1], I[i + 2]], r = R.getX(t[2]); if ((r > 0.5 && r !== 5) || t.some((v) => P.getY(v) < 1.56)) continue; for (const v of t) { let n = no.get(v); if (n === undefined) { no.set(v, (n = h.at.length)); h.at.push([P.getX(v), P.getY(v) - 1.705, P.getZ(v) - 0.004]); h.reg.push(r); } h.ix.push(n); } }
  heads.set(g, h); return h;
};
const part = (a: number[], b: number[], c: number[], x: number, y: number) => { const A = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), u = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / A, v = ((a[0] - x) * (b[1] - y) - (a[1] - y) * (b[0] - x)) / A; return [1 - u - v, u, v]; };
const REST = headOf(NOBODY), rays = new Map<string, V>(), on = (x: number, y: number): V => { const key = `${x.toFixed(5)},${y.toFixed(5)}`; let p = rays.get(key); if (p) return p; let z = -9; const { at, ix, reg } = REST; for (let i = 0; i < ix.length; i += 3) { if (reg[ix[i]]) continue; const [a, b, c] = [at[ix[i]], at[ix[i + 1]], at[ix[i + 2]]], w = part(a, b, c, x, y); if (w.every((v) => v >= -1e-6)) z = Math.max(z, w[0] * a[2] + w[1] * b[2] + w[2] * c[2]); } rays.set(key, (p = [x, y, z])); return p; };

// ---- a face in numbers
/** how dark the brow is at (x, y): 0..1. A pixel is 1.3 mm wide, so its single hairs have melted into their average */
const paint = skin.f.fn('headSkin'), SKIN = [0.55, 0.33, 0.24], HAIR = [0.012, 0.008, 0.006], tint = (p: V, px: number, mk: number[]) => paint([p[0], p[1] + 1.705, p[2] + 0.004], p, px, mk, [0, 0], HAIR, 0, 0.9, 0.3, SKIN)[1] as number[];
const column = (x: number) => { const ys = Array.from({ length: 73 }, (_, i) => 0.002 + i * 0.0005), g = ys.map((y) => tint(on(-x, y), 0.0013, [1, 0, 0, 1])[1]), bare = g.at(-1)!, d = g.map((v) => Math.max(0, 1 - v / bare)).map((v, i) => (ys[i] < 0.0075 ? 0 : v)), sum = d.reduce((s, v) => s + v, 0), low = d.findIndex((v) => v > 0.35); return { y: sum ? d.reduce((s, v, i) => s + v * ys[i], 0) / sum : 0.018, wide: sum * 0.0005, top: Math.max(...d), low: low < 0 ? 9 : ys[low] }; };
const GROUPS = { kaş: ['kaş içte', 'kaş ortada', 'kaş dışta', 'kaş kalınlığı', 'kaş kuyruğu', 'kaş arası'], burun: ['burun ucu yükseklik', 'burun ucu öne', 'burun kemeri', 'burun kökü', 'burun kanadı', 'burun ucu eni'], ağız: ['ağız eni', 'ağız köşesi', 'dudak ortası', 'üst dudak', 'alt dudak'], çene: ['çene boyu', 'çene öne', 'çene ucu eni', 'çene ucu biçimi', 'dudak altı kıvrımı'] } as const;
interface Sheet { mm: Record<string, number>; /** brow above the lid, m */ lid: number; cheek: number; jaw: number; low: number }
function measure(m: Man): Sheet {
  dress(m); const at = (x: number, y: number) => bend(on(x, y)), tip = at(0, -0.036), root = at(0, 0.002), end = at(0, -0.029), mid = at(0, -0.017), t = (mid[1] - root[1]) / (end[1] - root[1]);
  const cols = [0.016, 0.032, 0.047].map((x) => ({ x, ...column(x) })), high = (c: { x: number; y: number }) => at(-c.x, c.y)[1], start = (() => { let was = 0; for (let x = 0.002; x < 0.024; x += 0.001) { const d = column(x).top; if (d > 0.35) return x - 0.001 * ((d - 0.35) / Math.max(d - was, 1e-6)); was = d; } return 0.024; })();
  const H = headOf(m).at, wide = (y0: number, y1: number, z0: number) => Math.max(...H.filter((p) => p[1] > y0 && p[1] < y1 && p[2] > z0 && Math.abs(p[0]) < 0.0745).map((p) => bend(p)[0])), /* the lips are sculpted apart: the line is halfway between their rims */ line = (x: number) => (at(x, -0.0690)[1] + at(x, -0.0755)[1]) / 2, lip = (y: number) => at(0, y)[1], chin = at(0, -0.116), side = at(0.02, -0.114), corner = at(0.0255, -0.0718);
  const mm: Record<string, number> = { 'kaş içte': high(cols[0]), 'kaş ortada': high(cols[1]), 'kaş dışta': high(cols[2]), 'kaş kalınlığı': cols[1].wide, 'kaş kuyruğu': cols[2].wide, 'kaş arası': 2 * start, 'burun ucu yükseklik': tip[1], 'burun ucu öne': tip[2], 'burun kemeri': mid[2] - root[2] - (end[2] - root[2]) * t, 'burun kökü': root[2], 'burun kanadı': 2 * at(0.0165, -0.042)[0], 'burun ucu eni': 2 * at(0.0075, -0.038)[0],
    'ağız eni': 2 * corner[0], 'ağız köşesi': corner[1] - line(0.012), 'dudak ortası': line(0) - line(0.012), 'üst dudak': lip(-0.0625) - lip(-0.0690), 'alt dudak': lip(-0.0755) - lip(-0.0825), 'çene boyu': chin[1], 'çene öne': at(0, -0.108)[2], 'çene ucu eni': 2 * side[0], 'çene ucu biçimi': side[1] - chin[1], 'dudak altı kıvrımı': at(0, -0.0925)[2] - (at(0, -0.082)[2] + at(0, -0.104)[2]) / 2 };
  for (const k in mm) mm[k] *= 1000; return { mm, lid: Math.min(...[0.022, 0.028, 0.034, 0.040].map((x) => { const low = column(x).low; return low > 1 ? 9 : at(-x, low)[1] - at(-x, 0.006)[1]; })), cheek: wide(-0.024, -0.006, 0.02), jaw: wide(-0.082, -0.066, -0.02), low: -chin[1] };
}
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length, off = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };

console.log('\n1. KİMLİK  saç, sakal ve ten hariç, milimetre');
const S = ALL.map((o) => measure(o.man)), PLAIN = measure(NOBODY), KEYS = Object.values(GROUPS).flat();
for (const [g, keys] of Object.entries(GROUPS)) for (const k of keys) { const a = S.map((s) => s.mm[k]); console.log(`    ${g.padEnd(6)}${k.padEnd(22)} ${f1(Math.min(...a)).padStart(7)} … ${f1(Math.max(...a)).padStart(6)}   sapma ${f2(off(a))}`); }
{
  const gap = (a: Sheet, b: Sheet, keys: readonly string[]) => Math.sqrt(mean(keys.map((k) => (a.mm[k] - b.mm[k]) ** 2))), pairs = (keys: readonly string[]) => S.flatMap((a, i) => S.slice(i + 1).map((b, j) => ({ d: gap(a, b, keys), n: `${ALL[i].who} / ${ALL[i + 1 + j].who}` }))).sort((a, b) => a.d - b.d);
  for (const [g, keys] of Object.entries(GROUPS)) { const p = pairs(keys), spread = mean(keys.map((k) => off(S.map((s) => s.mm[k])))); check(`${g} kişiden kişiye değişir`, spread > 1,`ortalama sapma ${f2(spread)} mm, sıradan iki oyuncu arasında ${f2(p[p.length >> 1].d)} mm`); }
  const same = KEYS.map((k) => ({ k, d: off(S.map((s) => s.mm[k])) })).sort((a, b) => a.d - b.d); check('hiçbir ölçü herkeste aynı değil', same[0].d > 0.6, `en az değişenler ${same.slice(0, 3).map((x) => `${x.k} ${f2(x.d)}`).join(', ')}`);
  const all = pairs(KEYS); check('kimse bir başkasının ikizi değil', all[0].d > 0.8,`sıradan çift ${f2(all[all.length >> 1].d)} mm, en benzerler ${all.slice(0, 3).map((x) => `${x.n} ${f2(x.d)}`).join(', ')}`);
  const bones = [0, 2, 5].map((skin1) => JSON.stringify(plain(persona({ skin: skin1, beard: 0, num: 9, face: face(200) }).uBuild.value))); check('kemikler ten rengine bakmaz', new Set(bones).size === 1);
}

console.log('\n2. SINIRLAR');
{
  const range = (a: number[]) => `${f1(Math.min(...a))} … ${f1(Math.max(...a))}`, of = (f: (s: Sheet) => number) => S.map((s) => 100 * (f(s) / f(PLAIN) - 1)), cheek = of((s) => s.cheek), jaw = of((s) => s.jaw), low = of((s) => s.low), lid = S.map((s) => s.lid * 1000), thick = S.map((s) => s.mm['kaş kalınlığı']), apart = S.map((s) => s.mm['kaş arası']);
  check('yüz ne dar ne geniş: elmacık, çene köşesi ve boy', cheek.every((x) => Math.abs(x) < 4) && jaw.every((x) => Math.abs(x) < 13) && low.every((x) => Math.abs(x) < 13), `sıradan başa göre yüzde ${range(cheek)}, ${range(jaw)}, ${range(low)}`);
  check('kaş kapağa inmez, kalınlaşmaz ve ortada birleşmez', Math.min(...lid) > 4 && Math.max(...thick) < 7.5 && Math.min(...apart) > 15, `kapaktan ${range(lid)} mm yukarıda, ${range(thick)} mm kalın, arası ${range(apart)} mm`);
  // hair sits on the skull, hands hold it there: whatever is under a shell of hair must stay where it was
  let seat = 0, turn = 0, tilt = 0, nan = false, who = ''; const cross = (a: V, b: V, c: V): V => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; }, MOODS = [LOOKS.calm[0], LOOKS.joy[0], LOOKS.joy[1], LOOKS.angry[0], LOOKS.pain[0]];
  const under = (p: V) => Math.abs(p[0]) < 0.0745 && (p[1] > 0.060 || (p[2] < 0.005 && p[1] > -0.02)); dress(NOBODY); const bare = new Map([...new Set(ALL.map((o) => headOf(o.man)))].map((h) => [h, h.at.map(bend)]));
  for (const { man, who: name } of ALL) { const h = headOf(man), was = bare.get(h)!; for (const [k, L] of MOODS.entries()) {
    dress(man, k ? L.v : shape({})); const q = h.at.map(bend); if (!k) { h.at.forEach((p, i) => { if (!h.reg[i] && under(p)) seat = Math.max(seat, Math.hypot(...q[i].map((v, c) => v - was[i][c]))); }); for (const [x, y] of [[0.013, 0.02], [0.012, -0.04], [0.025, -0.0715], [0.02, -0.11], [0.05, -0.04]]) { const [a, b] = [bend(on(x, y)), bend([-x, y, on(x, y)[2]])]; tilt = Math.max(tilt, Math.abs(a[0] + b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])); } }
    let area = 0, back = 0; for (let i = 0; i < h.ix.length; i += 3) { const [a, b, c] = [h.ix[i], h.ix[i + 1], h.ix[i + 2]]; if (h.reg[a]) continue; const n0 = cross(h.at[a], h.at[b], h.at[c]), n1 = cross(q[a], q[b], q[c]), s = Math.hypot(...n0); area += s; if (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < 0) back += s; if (n1.some(Number.isNaN)) nan = true; } if (back / area > turn) { turn = back / area; who = name; }
  } }
  check('saçın ve ellerin oturduğu yer kıpırdamaz', seat < 0.00075 /* the cheekbones have always reached that far back */,`en çok ${f2(seat * 1000)} mm`); check('iki yarı birbirinin aynası', tilt < 1e-6); check('kimsenin derisi ters dönmez', turn < 0.004 && !nan, `en çok binde ${f1(turn * 1000)} (${who})`);
  // lids and lips of everybody, as tools/expressions.ts measures them on nine men
  const gap = (pts: { x: number; up: boolean; y: number }[], w: number) => [-1, 0, 1].map((k) => { const at = pts.filter((q) => Math.abs(q.x - k * w * 0.67) < w * 0.45); return Math.min(...at.filter((q) => q.up).map((q) => q.y)) - Math.max(...at.filter((q) => !q.up).map((q) => q.y)); });
  const eye = (h: Head, s: number) => gap(h.at.flatMap((p, i) => { const x = p[0] * s - 0.0318, z = p[2] - 0.0672; return !h.reg[i] && z > 0.003 && Math.abs(x) < 0.0095 && Math.hypot(x, p[1], z) < 0.0143 ? [{ x, up: p[1] > 0, y: bend(p)[1] }] : []; }), 0.0095), mouth = (h: Head) => gap(h.at.flatMap((p, i) => { const m = p[1] + 0.0702 + 0.0228 * (p[2] + 0.004); return !h.reg[i] && p[2] > 0.078 && Math.abs(p[0]) < 0.014 && Math.abs(m) < 0.0045 ? [{ x: p[0], up: m > 0, y: bend(p)[1] }] : []; }), 0.014);
  const each = (ch: Float32Array, f: (h: Head) => number[]) => ALL.flatMap(({ man }) => { dress(man, ch); return f(headOf(man)).map((x) => x * 1000); }), both = (h: Head) => [...eye(h, 1), ...eye(h, -1)], open = each(shape({}), both), shut = each(shape({ lid: 0.59, low: 0.10 }), both), lips = each(shape({}), mouth);
  check('herkesin gözü açılır, kapanır, susan ağzı kapalıdır', Math.min(...open) > 4 && Math.max(...open) < 20 && Math.max(...shut) < 1.2 && Math.max(...lips) < 1.2, `göz açık ${range(open)}, kapalı en çok ${f1(Math.max(...shut))}, dudak en çok ${f1(Math.max(...lips))} mm`);
}

// ---- two clubs in clay: one skin for all, no hair, no beard. A club per pair of rows, from the front and half from the side
const W = 128, H = 176, TALL = 0.27, LIPS = (p: V) => { const arch = 1 - (p[0] / 0.0262) ** 2, d = p[1] + 0.0712, t = Math.min(1, Math.max(0, (d > 0 ? d * 1.05 : -d * 0.86) / (0.0112 * arch + 0.0008))); return p[2] > 0.055 && arch > 0 ? (t < 0.9 ? 1 : 0) : 0; };
function clay(m: Man, yaw: number): Uint8Array {
  dress(m); const h = headOf(m), c = Math.cos(yaw), s = Math.sin(yaw), q = h.at.map((p, i) => { const [x, y, z] = h.reg[i] ? p : bend(p); return [x * c + z * s, y, z * c - x * s]; }), sum = new Map<string, number[]>(), key = h.at.map((p, i) => h.reg[i] + p.map((v) => v.toFixed(5)).join()), out = new Uint8Array(W * H * 3).fill(96), deep = new Float32Array(W * H).fill(-9), ball = eyes.f.fn('eyeball'), V0 = [-s, 0, c], k = TALL / H, L = [-0.42, 0.52, 0.74];
  for (let i = 0; i < h.ix.length; i += 3) { const t = [h.ix[i], h.ix[i + 1], h.ix[i + 2]], [a, b, e] = t.map((v) => q[v]), u = b.map((v, j) => v - a[j]), v = e.map((w, j) => w - a[j]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const w of t) { const o = sum.get(key[w]) ?? [0, 0, 0]; sum.set(key[w], o.map((x, j) => x + n[j])); } }
  const hit = new Int32Array(W * H).fill(-1), px = (p: number[]) => [p[0] / k + W / 2 - s * 0.03 / k, (0.115 - p[1]) / k]; for (let i = 0; i < h.ix.length; i += 3) { const T = [h.ix[i], h.ix[i + 1], h.ix[i + 2]].map((v) => q[v]), [a, b, e] = T.map(px); if ((b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]) >= 0) continue; const lo = (j: number) => Math.max(0, Math.ceil(Math.min(a[j], b[j], e[j]) - 0.5)), hi = (j: number, n: number) => Math.min(n - 1, Math.floor(Math.max(a[j], b[j], e[j]) - 0.5)); for (let y = lo(1); y <= hi(1, H); y++) for (let x = lo(0); x <= hi(0, W); x++) { const w = part(a, b, e, x + 0.5, y + 0.5); if (w.some((v) => v < 0)) continue; const z = w[0] * T[0][2] + w[1] * T[1][2] + w[2] * T[2][2]; if (z > deep[y * W + x]) { deep[y * W + x] = z; hit[y * W + x] = i; } } }
  hit.forEach((i, n) => {
    if (i < 0) return; const t = [h.ix[i], h.ix[i + 1], h.ix[i + 2]], [a, b, e] = t.map((v) => px(q[v])), w = part(a, b, e, (n % W) + 0.5, Math.floor(n / W) + 0.5), mix = (l: number[][]) => [0, 1, 2].map((j) => w[0] * l[0][j] + w[1] * l[1][j] + w[2] * l[2][j]), p = mix(t.map((v) => h.at[v])) as V, N = mix(t.map((v) => sum.get(key[v])!)), l = Math.hypot(...N) || 1, d = (N[0] * L[0] + N[1] * L[1] + N[2] * L[2]) / l;
    const col = h.reg[t[2]] ? (ball(p, 0.0008, SKIN, V0) as any) : tint(p, 0.0008, [1, 0, LIPS(p), 1]), rgb: number[] = Array.isArray(col[0]) ? col[0] : col, light = 0.16 + 0.95 * Math.max(0, d) ** 1.2; for (let j = 0; j < 3; j++) out[n * 3 + j] = Math.max(0, Math.min(255, 255 * (rgb[j] * light) ** (1 / 2.2)));
  }); return out;
}
{
  const clubs = [ALL.slice(0, 11), ALL.slice(33, 44)], tiles = clubs.flatMap((c) => [0, -0.62].flatMap((yaw) => c.map((o) => clay(o.man, yaw)))), cols = 11, w = cols * W, h = (tiles.length / cols) * H, raw = Buffer.alloc((w * 3 + 1) * h); tiles.forEach((t, n) => { for (let y = 0; y < H; y++) raw.set(t.subarray(y * W * 3, (y + 1) * W * 3), (Math.floor(n / cols) * H + y) * (w * 3 + 1) + 1 + (n % cols) * W * 3); });
  const chunk = (t: string, d: Buffer) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b) >>> 0, b.length + 4); return o; }, I = Buffer.alloc(13); I.writeUInt32BE(w, 0); I.writeUInt32BE(h, 4); I.set([8, 2, 0, 0, 0], 8);
  const dir = new URL('../art/cache/portrait/', import.meta.url); mkdirSync(dir, { recursive: true }); writeFileSync(new URL('kimlik.png', dir), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', I), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
console.log(`${bad ? `\n${bad} HATA` : '\nhepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} sn`); if (bad) process.exitCode = 1;
