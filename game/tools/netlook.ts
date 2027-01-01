// node tools/netlook.ts - ağın görünüşü, tarayıcısız: ekran kartına giden gölgelendiricinin kendisi piksel piksel çalışır. Hareketi tools/netfeel.ts ölçer. Bir sınır aşılırsa çıkış kodu 1
// 1. yakında ip ince ve gerçek kalınlığında, düğümden düğüme hafif sarkar, gerilince düzleşir
// 2. uzakta kaybolmaz, duvara dönmez, hare yapmaz; yandan bakınca da
// 3. hiçbir ışıkta patlamaz, topun değdiği yer koyulaşır
// 4. gerilme yalnız topla gelir, sert şut yavaş toptan çok gerer
// 5. çimdeki gölgesi çerçeveninkiyle aynı yöne düşer, yükseldikçe yumuşar, titremez, ışığı olmayanın gölgesi de olmaz
// Kalenin kendisini, halatlarını ve borularını tools/woodwork.ts ölçer
import * as THREE from 'three';
import { F } from '../src/game/field.ts';
import { airU, castU, Daylight, TIMES } from '../src/render/daylight.ts';
import { Goal } from '../src/render/goal.ts';
import { assemble, compile, type Program } from './glsl.ts';

let bad = 0; const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(52)} ${note}`); }, mm = (x: number) => `${(x * 1000).toFixed(1)} mm`, pc = (x: number) => `%${(x * 100).toFixed(1)}`;
const goal = new Goal(1), net = goal.group.children.find((o) => o.renderOrder === 2) as THREE.Mesh, mat = net.material as THREE.Material, C = THREE.ShaderChunk as any;

console.log('Gölgelendirici');
{
  const NUMS: Record<string, number> = { NUM_DIR_LIGHTS: 4, NUM_HEMI_LIGHTS: 1 }; for (const k of 'NUM_SUN_LIGHTS NUM_SPOT_LIGHTS NUM_SPOT_LIGHT_MAPS NUM_SPOT_LIGHT_COORDS NUM_RECT_AREA_LIGHTS NUM_POINT_LIGHTS NUM_LIGHT_PROBE_GRIDS NUM_DIR_LIGHT_SHADOWS NUM_SUN_LIGHT_SHADOWS NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS NUM_SPOT_LIGHT_SHADOWS NUM_POINT_LIGHT_SHADOWS NUM_CLIPPING_PLANES UNION_CLIPPING_PLANES'.split(' ')) NUMS[k] = 0;
  const s: any = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader }, defs = { USE_ENVMAP: '', ENVMAP_TYPE_PMREM: '', ENVMAP_MAX_LOD: '7.0', ENVMAP_MODE_REFLECTION: '', DOUBLE_SIDED: '' }; mat.onBeforeCompile(s, null as any); let error = '';
  try {
    compile(assemble('uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform mat3 normalMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; attribute vec3 position, normal; attribute vec2 uv;\n' + s.vertexShader, C, NUMS), defs, 'vertex');
    compile(assemble('uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic; vec4 linearToOutputTexel(vec4 v){ return v; }\n' + s.fragmentShader, C, NUMS), defs);
  } catch (e: any) { error = e.message; }
  ok('three.js ışığıyla birlikte derlenir', !error, error); if (error) process.exit(1);
}

// ------------------------------------------------------------------ our own part of it alone, under a light of the given strength
const own: any = { uniforms: {}, vertexShader: '', fragmentShader: `varying vec3 vViewPosition; uniform mat4 viewMatrix; uniform float uLight;
#include <common>
void main() { vec4 diffuseColor = vec4(1.); vec3 normal = vec3(0., 0., 1.);
#include <map_fragment>
#include <normal_fragment_maps>
vec3 outgoingLight = uLight * diffuseColor.rgb;
#include <opaque_fragment>
}` };
mat.onBeforeCompile(own, null as any); const f: Program = compile(assemble(own.fragmentShader, C, {}));
/** a mesh of the cloth, metres, and what a pixel sees one metre away: 1080 lines, 30 degrees */
const HOLE = (2 * F.GW) / 62, PIXEL = (2 * Math.tan(Math.PI / 12)) / 1080, FAR = [0, -99, 0];
const set = (o: Record<string, unknown>) => { for (const k in o) f.set(k, o[k]); }; set({ viewMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], uLight: 0.5, vRim: [9, 9], vTaut: 0, vAt: [0, 0, 0], uBall: FAR });
/** Colour and opacity of pixel (i, j), counted from the middle of the picture. The netting stands `D` metres away, turned by `turn` to the side, and in the middle one sees the place `at` of it, in holes */
function pixel(i: number, j: number, D: number, at = [0, 0.5], turn = 0): number[] {
  const c = Math.cos(turn), s = Math.sin(turn), Q = f.quad, look = (k: number) => { const x = (i + (k & 1)) * PIXEL, y = (j + (k >> 1)) * PIXEL, l = (D * c) / (c - s * x), p = [x * l, y * l, -l]; Q.k = k; set({ vViewPosition: p.map((v) => -v), vN: [(p[0] * c - (p[2] + D) * s) / HOLE + at[0], -p[1] / HOLE + at[1]] }); try { f.run(); return f.get('gl_FragColor') as number[]; } catch (e: any) { if (!e.discard) throw e; return [0, 0, 0, 0]; } };
  Q.rec = true; for (let k = 0; k < 4; k++) look(k); Q.rec = false; return look(0);
}
/** from how far a hole is n pixels wide */
const away = (n: number) => HOLE / (n * PIXEL), sum = (a: number[]) => a.reduce((s, x) => s + x, 0), row = (n: number, count: number, turn = 0) => Array.from({ length: count }, (_, i) => pixel(i - (count >> 1), 0, away(n), [0.37, 0.5], turn)[3]);

console.log('\n1. Yakından');
{
  const n = 60, thick = (sum(row(n, n * 2)) / 2) * (HOLE / n); ok('ip, çit teli değil', thick > 0.004 && thick < 0.008, `${mm(thick)}, ${away(n).toFixed(1)} m uzaktan`);
  /** how far below its knots a thread hangs in the middle between them */
  const hangs = (taut: number) => { set({ vTaut: taut }); const a = Array.from({ length: 61 }, (_, j) => pixel(0, j - 30, away(n), [0.5, 0])[3]); set({ vTaut: 0 }); return ((-sum(a.map((x, j) => x * (j - 30))) / sum(a)) * HOLE) / n; }, loose = hangs(0), tight = hangs(1);
  ok('boştayken sarkar, gerilince düzleşir', loose > 0.0008 && loose < 0.004 && Math.abs(tight) < 0.0005, `${mm(loose)} → ${mm(tight)}`);
  const solid = Math.max(...row(215, 130, (75 * Math.PI) / 180)); ok('yandan bakınca da ip dolu, cam gibi değil', solid > 0.9, pc(solid));
  /** the brightest place along a thread against the darkest, away from its knots */
  const along = (n: number, count: number) => { const a = Array.from({ length: count }, (_, j) => pixel(0, j, away(n), [0, 0.3])[0]); return Math.max(...a) / Math.min(...a); }, twist = along(300, 45), calm = along(30, 8);
  ok('bükümü yalnız çok yakından okunur, uzakta pırıldamaz', twist > 1.2 && calm < 1.01, `${twist.toFixed(2)} ve ${calm.toFixed(2)} kat`);
  // the cord along the seams, in the middle of the picture and running down it: thicker than a thread, and found by either of its two distances
  const cord = (k: 0 | 1) => { const a = Array.from({ length: 21 }, (_, i) => { const rim = (j: number) => { const v = [9, 9]; v[k] = (j * HOLE) / n; return v; }, Q = f.quad, look = (q: number) => { Q.k = q; set({ vRim: rim(i + (q & 1)), vN: [0.5 + (q & 1) / n, 0.5 + (q >> 1) / n], vViewPosition: [(q & 1) * PIXEL * away(n), (q >> 1) * PIXEL * away(n), away(n)] }); try { f.run(); return f.get('gl_FragColor')[3] as number; } catch (e: any) { if (!e.discard) throw e; return 0; } }; Q.rec = true; for (let q = 0; q < 4; q++) look(q); Q.rec = false; return look(0); }); set({ vRim: [9, 9] }); return (sum(a) * HOLE) / n; }, side = cord(0), fold = cord(1); ok('dikişlerdeki halat ipten kalın, iki yönde de aynı', side > 0.004 && side < 0.01 && Math.abs(side - fold) < 1e-9, `yarısı ${mm(side)}`);
}

console.log('\n2. Uzaktan ve yandan');
{
  const dense = [60, 30, 15, 7.5, 5, 3.3, 2.2, 1.5, 1].map((n) => { const w = Math.round(n * Math.ceil(24 / n)); let s = 0; for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) s += pixel(i, j, away(n), [0.37, 0.21])[3]; return s / (w * w); }), steps = dense.slice(1).map((d, i) => d - dense[i]);
  ok('her uzaklıkta görünür, hiçbirinde beyaz perde değil', Math.min(...dense) > 0.06 && Math.max(...dense) < 0.26, dense.map(pc).join(' ')); ok('uzaklaştıkça yalnız sıklaşır, sıçramaz', steps.every((d) => d > -0.01 && d < 0.1));
  // a smooth window over six holes: what still goes up and down in it is not the net but its beat against the pixels
  const beat = [9.7, 6.3, 4.6, 3.4, 2.7, 2.3, 2.1, 1.7, 1.1].map((n) => { const L = Math.round(n * 6), a = row(n, L + 40), w = Array.from({ length: L }, (_, i) => 1 - Math.cos((2 * Math.PI * (i + 0.5)) / L)), m = Array.from({ length: 40 }, (_, k) => sum(w.map((v, i) => v * a[i + k])) / L); return (Math.max(...m) - Math.min(...m)) / (sum(m) / m.length); }); ok('hare yapmaz', Math.max(...beat) < 0.05, `en çok ${pc(Math.max(...beat))}`);
  const flat = [60, 70, 80, 85].map((d) => { const a = row(60, 80, (d * Math.PI) / 180); return sum(a) / a.length; }); ok('yan file kenardan bakınca beyaz duvar olmaz', flat.every((x) => x > 0.05 && x < 0.3), flat.map(pc).join(' '));
}

console.log('\n3. Işık ve top');
{
  const lit = [0.3, 0.7, 1, 2.5, 6].map((uLight) => { set({ uLight }); return pixel(0, 0, away(60), [0, 0.5])[0]; }); set({ uLight: 0.5 }); ok('ışıkla parlar, hiç patlamaz', lit.every((x, i) => x < 1 && (!i || x > lit[i - 1])), lit.map((x) => x.toFixed(2)).join(' < '));
  const at = (gap: number) => { set({ uBall: [0, 0, F.BALL + gap] }); const c = pixel(0, 0, away(60), [0, 0.5])[0]; set({ uBall: FAR }); return c; }; ok('topun dayandığı yer koyu, 20 cm ötesi değil', at(0.012) < 0.7 * at(0.2) && at(0.2) === at(3), `${pc(at(0.012) / at(3))}`);
  const lum = (o: Record<string, unknown>) => { set(o); const c = pixel(0, 0, away(60), [0, 0.5])[0]; set({ vAt: [0, 0, 0], viewMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }); return c; }, open = lum({ vAt: [0.8, 2.6, 0] }), nook = lum({ vAt: [0.09, 2.6, 0] }), below = lum({ vAt: [0.8, 2.6, 0], viewMatrix: [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1] }), grass = lum({ vAt: [2.3, 0.01, 0] });
  ok('direğin arkası, çimin dibi ve tavanın altı gölgeli', [nook, below, grass].every((c) => c < 0.9 * open && c > 0.5 * open), `açıktakinin ${[nook, grass, below].map((c) => pc(c / open)).join(', ')} kadarı`);
}

console.log('\n4. Gerilme');
{
  const taut = net.geometry.attributes.taut.array as Float32Array, all = () => taut.reduce((s, x) => s + Math.min(1, x), 0), ball = new THREE.Vector3(), vel = new THREE.Vector3(), dt = 1 / 240;
  /** straight into the back at v m/s, to where the match stops it: how much is pulled at most, and how much of that before it is there */
  const shot = (v: number) => { let most = 0, early = 0; goal.update(0, ball.set(0, F.BALL, 0), vel.set(0, 0, 0)); for (let t = 0; t < 0.6; t += dt) { const x = Math.min(F.GD - F.BALL, 0.3 + v * t); goal.update(dt, ball.set(F.HX + x, 1.1, 0.4), vel.set(x < F.GD - F.BALL ? v : 0, 0, 0)); if (x < F.GD - F.BALL - 0.25) early = Math.max(early, all()); most = Math.max(most, all()); } return { most, early }; }, slow = shot(9), hard = shot(32);
  ok('top değmeden ip gerilmez', Math.max(slow.early, hard.early) < 0.01); ok('sert şut daha çok gerer', slow.most > 1 && hard.most > slow.most * 1.2, `${slow.most.toFixed(0)} < ${hard.most.toFixed(0)} köşe`);
  goal.update(0, ball.set(0, F.BALL, 0), vel.set(0, 0, 0)); ok('kesmede gevşer', all() < 0.01);
}

console.log('\n5. Çimdeki gölge');
{
  const shade = goal.group.children.find((o) => o.name === 'shade') as THREE.Mesh, m = shade.material as THREE.ShaderMaterial, ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], v = compile('uniform mat4 modelMatrix, viewMatrix, projectionMatrix; attribute vec3 position; attribute vec2 uv;\n' + m.vertexShader, {}, 'vertex'), g = compile(m.fragmentShader), sun = new Daylight(new THREE.Scene(), 'high');
  for (const k of ['modelMatrix', 'viewMatrix', 'projectionMatrix']) v.set(k, ONE); v.set('uv', [0, 0]);
  /** where a thread at q, in the world, darkens the grass in the light of lamp i, how soft that is there and how dark */
  const lands = (i: number, q: number[]) => { const s = airU.uShade.value; v.set('uCast', castU.uCast.value.map((c) => c.toArray())); v.set('uShade', [[...s.slice(0, 3)], [...s.slice(3)]]); v.set('lamp', i); v.set('position', q); v.run(); return { p: v.get('gl_Position') as number[], soft: v.get('vSoft') as number, dark: v.get('vDark') as number }; };
  let off = 0, wrong = 0, most = 0, drawn = 0; for (const t of TIMES) for (const w of [0, 1, 2] as const) { sun.set(t, w); sun.lights.forEach((l, i) => {
    const d = l.userData.dir as THREE.Vector3, k = castU.uCast.value[i].w; if (k > 0 !== l.shadow.intensity > 0) wrong++; most = Math.max(most, k); if (k <= 0) return; drawn++; for (const q of [[52, 1.4, 2], [-51, 2.6, -4]]) { const { p } = lands(i, q); off = Math.max(off, Math.abs(p[0] - q[0] + (d.x * q[1]) / d.y), Math.abs(p[2] - q[2] + (d.z * q[1]) / d.y), Math.abs(p[1] - 0.02)); } }); }
  ok('ışığın tersine düşer, iki kalede ve her saatte', off < 1e-5 && drawn >= 9, `${drawn} ışık, en çok ${mm(off)} sapma`); ok('yalnız çerçevesi de gölge atan ışıklarda, ölçülü', !wrong && most > 0.3 && most < 0.8, `en koyusu ışığın ${pc(most)} kadarını alır`);
  sun.set('evening', 0); const gold = lands(0, [52, 1, 0]).dark, cold = lands(0, [-52, 1, 0]).dark; ok('çatının gölgesinde güneşin ağ gölgesi yok', gold > 0.2 && cold < 0.1 * gold, `${pc(gold)} ve ${pc(cold)}`);
  sun.set('night', 0); const low = lands(0, [52, 0.05, 0]).soft, high = lands(0, [52, 2.6, 0]).soft; sun.lights[1].castShadow = false; sun.focus(new THREE.Vector3(), 20, 15); const gone = lands(1, [52, 1, 0]); ok('yükseldikçe yumuşar, haritası kapanan ışık gölge atmaz', high > 20 * low && gone.dark === 0 && gone.p[2] === 2);
  /** the share of its light a point of the grass loses, u and w in holes, with so many holes in a pixel */
  const dark = (u: number, w: number, px: number, soft: number) => { const Q = g.quad, look = (k: number) => { Q.k = k; g.set('vN', [u + (k & 1) * px, w + (k >> 1) * px]); g.set('vSoft', soft); g.set('vDark', 1); g.run(); return g.get('gl_FragColor')[3] as number; }; Q.rec = true; for (let k = 0; k < 4; k++) look(k); Q.rec = false; return look(0); };
  const cloth = [0, 0.03, 0.08, 0.2, 0.4, 1].map((soft) => Array.from({ length: 48 * 48 }, (_, i) => dark((i % 48) / 48, Math.floor(i / 48) / 48, 1 / 48, soft))), mean = cloth.map((a) => sum(a) / a.length), edge = cloth.map((a) => Math.max(...a) - Math.min(...a));
  ok('yumuşayan ip aynı gölgeyi yayar, çoğaltmaz', Math.max(...mean) < 0.13 && Math.min(...mean) > 0.9 * Math.max(...mean), mean.map(pc).join(' ')); ok('dipte ip ip, yukarıda düz', edge[0] > 0.8 && edge.every((e, i) => !i || e < edge[i - 1] + 1e-9) && edge[5] < 1e-6, edge.map(pc).join(' '));
  const waves = [9.7, 6.3, 4.6, 3.4, 2.7, 2.1, 1.3].map((n) => { const L = Math.round(n * 6), a = Array.from({ length: L + 40 }, (_, i) => dark(0.13 + i / n, 0.5, 1 / n, 0)), w = Array.from({ length: L }, (_, i) => 1 - Math.cos((2 * Math.PI * (i + 0.5)) / L)), all = Array.from({ length: 40 }, (_, k) => sum(w.map((x, i) => x * a[i + k])) / L); return Math.max(...all) - Math.min(...all); }); ok('uzaktan hare yapmaz', Math.max(...waves) < 0.01, `en çok ışığın ${pc(Math.max(...waves))} kadarı`);
  ok('ağın kendi köşelerini kullanır, ek yük taşımaz', shade.geometry.attributes.position === net.geometry.attributes.position && shade.geometry.index === net.geometry.index);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
