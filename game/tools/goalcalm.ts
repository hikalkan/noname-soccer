// node --experimental-transform-types tools/goalcalm.ts - gol yazısı kale ağının arkasında susar mı: panoların gerçek gölgelendiricisi, gerçek pano geometrisinde, iki sahanın üst şeridiyle birlikte
// 1. başka haberler eskisi gibi  2. ağdan bakılan her yerde harf ve flaş yok, yanda yazı bütün  3. her formada koyu, düşük kontrastlı, takımın renginde  4. app.ts bağlantısı
// Kalenin ölçüleri ve sınırlar burada bilerek elle yazılıdır, oyundan alınmaz. Biri aşılırsa çıkış kodu 1
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assemble, compile } from './glsl.ts';

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); };
const ROOT = fileURLToPath(new URL('..', import.meta.url)), G = globalThis as any, lum = (c: number[]) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (/\/src\/.*\.json$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8') };
  if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx); return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
G.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
{ const pen: any = new Proxy({}, { get: (_, k) => (k === 'measureText' ? (t: string) => ({ width: t.length * 47 }) : () => {}), set: () => true }); G.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) }; }
const { Stadium } = await import('../src/render/stadium.ts'), { TEAMS } = await import('../src/player/kit.ts'), { words } = await import('../src/ui/match-words.ts');

const stadium = new Stadium(); await stadium.init(new THREE.Scene()); const meshes = stadium.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
const FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; vec4 linearToOutputTexel(vec4 v){ return v; }\nvec4 graded(sampler2D t, vec2 p, vec2 a, vec2 b){ return texture2D(t, p); }\n';
const board = compile(assemble(FRAG + meshes[6].material.fragmentShader.replaceAll('textureGrad(', 'graded('), THREE.ShaderChunk as any, {})), news = board.fn('news') as (s: number, v: number, rep: number) => number[];

/** something lit and straight: s = metres along it the way people read, off = what its texture begins with, rep = metres to a picture */
interface Strip { name: string; len: number; off: number; rep: number; n: number[]; at(s: number, v: number): number[] }
const attr = (g: THREE.BufferGeometry, k: string, i: number) => new THREE.Vector3().fromBufferAttribute(g.attributes[k] as THREE.BufferAttribute, i);
const RUNS = meshes.slice(6, 14).map(({ geometry: g }): Strip => { const a = attr(g, 'position', 0), along = attr(g, 'position', 1).sub(a), up = attr(g, 'position', 3).sub(a), len = along.length(); return { name: 'pano', len, off: g.attributes.uv.getX(0), rep: 9, n: attr(g, 'normal', 0).toArray(), at: (s, v) => a.clone().addScaledVector(along, s / len).addScaledVector(up, v).toArray() }; });
/** the straight middle of the ribbons behind the goals: the big ground, the compact one (measured in the Blender scene: 154.8 and 137.2 m from one to the other) */
const BANDS = [[77.4, 13.55, 14.75], [68.6, 5.35, 6.35]].flatMap(([x, y0, y1], i) => [1, -1].map((side): Strip => ({ name: i ? 'küçük şerit' : 'büyük şerit', len: 40, off: 0, rep: 11, n: [-side, 0, 0], at: (s, v) => [side * x, y0 + (y1 - y0) * v, side * (s - 20)] })));
const STRIPS = [...RUNS, ...BANDS];

/** The picture of the message as a sampler: the ground and, if `ink`, a white block for every word. What it was last asked for: which word, whether that was ink, and where in the picture */
let ink = false, times = 2, ground = [0, 0, 0], cell = 0, wet = false, where = 0;
board.set('uMsg', ([u]: number[]) => { const q = u * times; where = u; cell = Math.floor(q); wet = q - cell > 0.1 && q - cell < 0.9; return ink && wet ? [1, 1, 1, 1] : [...ground, 1]; });
const say = (msg: string, bg: string, scorers?: string) => { stadium.message(msg, bg, '#ffffff', scorers); ground = new THREE.Color(bg).toArray(); const { uGoal, uGoalC } = stadium.u; times = uGoal.value.w || 2; board.set('uGoal', uGoal.value.toArray()); board.set('uGoalC', uGoalC.value.toArray()); };
const see = (f: Strip, s: number, eye: number[], t: number, white: boolean, v = 0.5) => { ink = white; board.set('vW', f.at(s, v)); board.set('vN', f.n); board.set('cameraPosition', eye); board.set('uTime', t); return news(f.off + s, v, f.rep); };
/** does the look from e to p go through one of the two nets, or pass it by less than `room` metres? */
const through = (e: number[], p: number[], room: number) => [50, -52.3].some((x) => { let a = 0, b = 1; for (const [k, lo, hi] of [[0, x, x + 2.3], [1, 0, 2.62], [2, -4, 4]]) { const d = p[k] - e[k], q = (lo - room - e[k]) / d, r = (hi + room - e[k]) / d; a = Math.max(a, Math.min(q, r)); b = Math.min(b, Math.max(q, r)); } return a < b; });
/** lenses at the right goal: low and close after a goal, over the shoulder, from the goal line, from a crane, straight along the line, from beyond it, from the stand. And the same at the left one */
const EYES = [[44.6, 0.6, 3.5], [42, 1.5, -6], [40, 4.8, 5], [46.8, 1.15, 7.4], [43.6, 1.4, -10.2], [35, 1.2, 0.3], [49, 1.6, 12], [51.2, 2, -24], [30, 9, 45], [20, 1.8, 1]].flatMap(([x, y, z]) => [[x, y, z], [-x, y, z]]);
/** the two halves of the old flash */
const BEATS = [[40.1, 0.75], [40.3, 1.25]];

console.log('\n1. BAŞKA HABERLER');
{
  say('SON DAKİKA', '#d10f1c'); let off = 0, n = 0; for (const eye of EYES) for (const f of STRIPS) for (let s = 0.1; s < f.len; s += 1.7) for (const [t, beat] of BEATS) for (const white of [false, true]) { const c = see(f, s, eye, t, white), was = white && wet ? [1, 1, 1] : ground; n++; if (c.some((v, i) => v !== was[i] * beat) || Math.abs(where - ((f.off + s) / f.rep + t * 0.35)) > 1e-9) off++; }
  check('yazı, hız ve flaş her açıdan eskisiyle aynı', !off, `${n} nokta`);
}

console.log('\n2. GOL HABERİ');
for (const lang of ['tr', 'en'] as const) {
  const RED = '#c5081c', msg = words(lang).big.goal; say(msg, RED, RED); const hits: Record<string, number> = {}; let brightest = 0, seep = 0, torn = 0, step = 0, dim = 1, whole = 0, all = 0, poorest = 1;
  for (const eye of EYES) { let full = 0, count = 0; for (const f of STRIPS) for (const [t, beat] of BEATS) {
    const W: { cell: number; lo: number; hi: number; free: boolean }[] = []; let was = -1;
    for (let s = 0.05; s < f.len; s += 0.1) {
      const plain = see(f, s, eye, t, false), c = see(f, s, eye, t, true), p = f.at(s, 0.5), here = lum(plain); if (was >= 0) step = Math.max(step, Math.abs(here - was)); was = here;
      if (through(eye, p, 0.2)) { hits[f.name] = (hits[f.name] ?? 0) + 1; brightest = Math.max(brightest, lum(c)); seep = Math.max(seep, lum(c) - here); }
      let w = W.at(-1); if (w?.cell !== cell) W.push((w = { cell, lo: 1, hi: 0, free: true })); if (through(eye, p, 2.6)) w!.free = false; if (wet) { const a = (c[1] - plain[1]) / (beat * (1 - ground[1])); w!.lo = Math.min(w!.lo, a); w!.hi = Math.max(w!.hi, a); }
    }
    // the first and the last one end with the board
    for (const w of W.slice(1, -1)) { torn = Math.max(torn, w.hi - w.lo); if (w.free) dim = Math.min(dim, w.lo); if (f.name === 'pano') { count++; full += +(w.lo > 0.98); } }
  } whole += full; all += count; poorest = Math.min(poorest, full / count); }
  console.log(`  "${msg}", resimde ${times} kez`);
  check('ağın arkasında panolar da küçük sahanın şeridi de sınandı', hits.pano > 500 && hits['küçük şerit'] > 50, Object.entries(hits).map(([k, v]) => `${k} ${v}`).join(', '));
  check('orada harf yok, ışık topun yanında koyu', seep < 0.03 && brightest < 0.09, `harften sızan en çok ${seep.toFixed(3)}, en parlak yeri ${brightest.toFixed(3)}; beyaz harf 0.75-1.25`);
  check('hiçbir sözcük ortasından kesilmez, sözcük bütün olarak söner', torn < 0.05, `bir sözcüğün içinde en çok ${torn.toFixed(3)}`); check('zemin ağın iki yanında yumuşak geçer', step < 0.03, `10 cm'de en çok ${step.toFixed(3)}`);
  check('ağdan uzaktaki her sözcük tam parlak', dim > 0.98 && poorest > 0.6, `panolardaki sözcüklerin yüzde ${Math.round((100 * whole) / all)}'i, en az gösteren açıda yüzde ${Math.round(100 * poorest)}`);
}
{ // the boards behind a goal are three, the middle one stands 60 cm further back
  let gap = 0; for (const side of [1, -1]) { const L = RUNS.filter((f) => f.n[0] * side < -0.5).sort((a, b) => side * (a.at(0, 0)[2] - b.at(0, 0)[2])); for (let i = 1; i < L.length; i++) { see(L[i - 1], L[i - 1].len, EYES[5], 40.1, false); const end = where; see(L[i], 0, EYES[5], 40.1, false); gap = Math.max(gap, Math.abs(where - end) * 9); } if (L.length !== 3) gap = 99; }
  check('yazı bir panodan ötekine kesilmeden akar', gap < 0.25, `en çok ${gap.toFixed(2)} m, panoların arası kadar`);
}
{ // from the crane behind it the board along the near side comes before both nets: nothing of it is behind them, however exactly one looks towards a goal
  const NEAR = RUNS.find((f) => f.n[2] < -0.5)!, z = NEAR.at(0, 0)[2], cranes = EYES.filter((e) => e[2] > z); let off = 0, n = 0;
  for (const eye of cranes) for (let s = 0.05; s < NEAR.len; s += 0.1) for (const [t, beat] of BEATS) for (const white of [false, true]) { const c = see(NEAR, s, eye, t, white), full = white && wet ? [1, 1, 1] : ground; n++; if (c.some((v, i) => Math.abs(v - full[i] * beat) > 1e-9)) off++; }
  check('ağdan önce duran pano hiç susmaz', cranes.length === 2 && !off, `${n} noktada ${off} sapma`);
}

console.log('\n3. AĞIN ARKASINDAKİ IŞIK');
{
  const MID = RUNS.find((f) => f.n[0] < -0.5 && f.len < 20)!, EYE = [35, 1.2, 0.3]; let lo = 9, hi = 0, contrast = 0, jump = 0, alien = '';
  for (const team of TEAMS) for (const { shirt, shirt2 } of [team.kit, team.alt]) for (const bg of [shirt, shirt2]) {
    say('GOOOL!', bg, shirt); const sum = [0, 0, 0]; let a = 9, b = 0; for (const s of [3.5, 5.3, 7.2, 9.1, 10.9]) for (const v of [0.05, 0.5, 0.95]) { let was = -1; for (let i = 0; i < 240; i++) { const c = see(MID, s, EYE, 40 + i / 60, true, v), l = lum(c); a = Math.min(a, l); b = Math.max(b, l); if (was >= 0) jump = Math.max(jump, Math.abs(l - was)); was = l; c.forEach((q, k) => { sum[k] += q; }); } }
    lo = Math.min(lo, a); hi = Math.max(hi, b); contrast = Math.max(contrast, b / a); const his = new THREE.Color(shirt).toArray(), top = Math.max(...his); if ((top - Math.min(...his)) / top > 0.3 && sum.indexOf(Math.max(...sum)) !== his.indexOf(top)) alien ||= shirt;
  }
  check('her formada koyu, hiçbirinde siyah değil', lo > 0.025 && hi < 0.07, `${lo.toFixed(3)}-${hi.toFixed(3)}, beyaz 1`); check('düşük kontrast', contrast < 2, `en çok ${contrast.toFixed(2)} kat`); check('canlı ama yanıp sönmez', jump > 0 && jump < 0.002, `bir karede en çok ${jump.toFixed(4)}`); check('golü atanın renginde', !alien, alien);
}

console.log('\n4. APP.TS');
check('yalnız gol haberi, golü atanın formasıyla', readFileSync(ROOT + 'src/app.ts', 'utf8').includes("this.w.stadium.message(m, bg, fg, m === words().big.goal ? (bg === tone(away) ? away : home).kit.shirt : '')"));
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'}`); process.exitCode = bad ? 1 : 0;
