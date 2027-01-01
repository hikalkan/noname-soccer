// node --experimental-transform-types tools/lastlight.ts - SON TOP ışığı tarayıcısız: panoların gerçek gölgelendiricisi gerçek pano geometrisinde çalışır
// 1. kapalıyken hiçbir şey değişmez, haber onun üstündedir  2. oklar statın her yerinde hücum edilen kaleye akar, yazı her yerden düz okunur  3. ne zaman gelir ve gider  4. gözü yormaz, her formada okunur
// 5. gerçek maçların son hücumları, oyunun kendi kamerasından  6. app.ts bağlantısı  7. göz için resimler: art/cache/lastlight/pano.png
// Sınırlar burada bilerek elle yazılıdır, oyundan alınmaz. Biri aşılırsa çıkış kodu 1
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import * as THREE from 'three';
import { assemble, compile, type Program } from './glsl.ts';

let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); };
const T0 = Date.now(), DT = 1 / 60, ROOT = fileURLToPath(new URL('..', import.meta.url)), G = globalThis as any, f2 = (v: number) => v.toFixed(2), pct = (v: number) => `yüzde ${(100 * v).toFixed(0)}`, mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length), lum = (c: number[]) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
registerHooks({ load(url, ctx, next) {
  if (url.endsWith('.css')) return { format: 'module', shortCircuit: true, source: '' }; if (/\/src\/.*\.json$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8') };
  if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx); return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
G.fetch = async (u: string) => { const b = readFileSync(ROOT + 'public' + u); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };

// ------------------------------------------------------------------ as much of a canvas as the boards need: rectangles, polygons, and letters out of blocks where the browser has Anton
const GLYPH: Record<string, number[]> = { S: [15, 16, 16, 14, 1, 1, 30], O: [14, 17, 17, 17, 17, 17, 14], N: [17, 25, 21, 19, 17, 17, 17], T: [31, 4, 4, 4, 4, 4, 4], P: [30, 17, 17, 30, 16, 16, 16], L: [16, 16, 16, 16, 16, 16, 31], A: [14, 17, 17, 31, 17, 17, 17], C: [14, 17, 16, 16, 16, 17, 14], H: [17, 17, 17, 31, 17, 17, 17], E: [31, 16, 16, 30, 16, 16, 31], ' ': [0, 0, 0, 0, 0, 0, 0] };
class Canvas {
  width = 0; height = 0; px = new Uint8Array(0); fillStyle = '#000'; globalAlpha = 1; font = ''; private m = [1, 1, 0, 0]; private old: number[][] = []; private path: number[][] = [];
  getContext() { return this; } save() { this.old.push([...this.m]); } restore() { this.m = this.old.pop()!; } translate(x: number, y: number) { this.m[2] += x * this.m[0]; this.m[3] += y * this.m[1]; } scale(x: number, y: number) { this.m[0] *= x; this.m[1] *= y; }
  private get size() { return parseFloat(this.font.match(/([\d.]+)px/)![1]); }
  measureText(t: string) { return { width: t.length * this.size * 0.44 }; }
  fillText(t: string, x: number, y: number) { const w = this.measureText(t).width, u = w / t.length / 6, h = (this.size * 0.86) / 7; [...t].forEach((c, i) => (GLYPH[c] ?? Array(7).fill(31)).forEach((row, r) => { for (let b = 0; b < 5; b++) if (row & (16 >> b)) this.fillRect(x - w / 2 + (i * 6 + b + 0.5) * u, y + (r - 3.5) * h, u, h); })); }
  beginPath() { this.path = []; } moveTo(x: number, y: number) { this.lineTo(x, y); } lineTo(x: number, y: number) { this.path.push([x, y]); }
  fillRect(x: number, y: number, w: number, h: number) { this.path = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; this.fill(); }
  fill() {
    const { width: W, height: H, m } = this, P = this.path.map(([x, y]) => [x * m[0] + m[2], y * m[1] + m[3]]), hex = this.fillStyle.slice(1), c = (hex.length === 3 ? [...hex].map((q) => q + q) : hex.match(/../g)!).map((q) => parseInt(q, 16)); if (this.px.length !== W * H * 4) this.px = new Uint8Array(W * H * 4);
    for (let y = Math.max(0, Math.floor(Math.min(...P.map((p) => p[1])))); y < Math.min(H, Math.max(...P.map((p) => p[1]))); y++) {
      const X = P.flatMap(([ax, ay], i) => { const [bx, by] = P[(i + 1) % P.length], q = y + 0.5; return ay <= q !== by <= q ? [ax + ((bx - ax) * (q - ay)) / (by - ay)] : []; }).sort((a, b) => a - b);
      for (let i = 0; i + 1 < X.length; i += 2) for (let x = Math.max(0, Math.round(X[i])); x < Math.min(W, Math.round(X[i + 1])); x++) for (let k = 0; k < 3; k++) { const o = (y * W + x) * 4 + k; this.px[o] += (c[k] - this.px[o]) * this.globalAlpha; }
    }
  }
}
G.document = { createElement: () => new Canvas() };
/** how much of a texture one pixel covers, both ways, 0..1 */
let foot = [0, 0]; const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const sampler = (cv: Canvas, wrap: boolean, srgb: boolean) => (uv: number[]) => {
  const o = [0, 0, 0, 1], { width: W, height: H, px } = cv; if (!px.length) return o;
  for (let i = 0; i < 12; i++) { let u = uv[0] + (((i % 4) + 0.5) / 4 - 0.5) * foot[0]; const v = uv[1] + ((Math.floor(i / 4) + 0.5) / 3 - 0.5) * foot[1]; if (wrap) u -= Math.floor(u); const x = Math.min(W - 1, Math.max(0, Math.floor(u * W))), y = Math.min(H - 1, Math.max(0, Math.floor((1 - v) * H))); for (let k = 0; k < 3; k++) { const q = px[(y * W + x) * 4 + k] / 255; o[k] += (srgb ? linear(q) : q) / 12; } } return o;
};

const { ringPoint, SD, Stadium } = await import('../src/render/stadium.ts'), { Daylight, TIMES } = await import('../src/render/daylight.ts'), { LastLight } = await import('../src/render/lastlight.ts'), { TEAMS } = await import('../src/player/kit.ts'), { words } = await import('../src/ui/match-words.ts'), { Sim } = await import('../src/game/sim.ts'), { Follow, FOV } = await import('../src/game/follow.ts'), { newInput } = await import('../src/game/types.ts');
type Call = NonNullable<Parameters<InstanceType<typeof LastLight>['step']>[1]>;

// ------------------------------------------------------------------ the boards as the GPU gets them
const stadium = new Stadium(), sun = new Daylight(new THREE.Scene(), 'low'); await stadium.init(new THREE.Scene()); const U = stadium.u as Record<string, { value: any }>, last = stadium.last, L = last.u.uLast.value, meshes = stadium.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
const FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; vec4 linearToOutputTexel(vec4 v){ return v; }\nvec4 graded(sampler2D t, vec2 p, vec2 a, vec2 b){ return texture2D(t, p); }\n', build = (m: THREE.ShaderMaterial) => compile(assemble(FRAG + m.fragmentShader.replaceAll('textureGrad(', 'graded('), THREE.ShaderChunk as any, {}));
const board = build(meshes[6].material), ribbon = build(meshes[2].material), sign = last.u.uLastT.value.image as any as Canvas, TEX: Record<string, any> = { uAds: sampler(U.uAds.value.image, true, true), uMsg: sampler(U.uMsg.value.image, true, true), uLastT: sampler(sign, false, false) };
/** everything the game tells the shader, and another picture instead of the sign if need be */
const feed = (picture: any = TEX.uLastT) => { for (const p of [board, ribbon]) { for (const { n, q, t } of p.io) if (q === 'uniform' && U[n] && !(n in TEX)) { const v = U[n].value, m = /^vec(\d)\[(\d+)\]$/.exec(t); p.set(n, m ? Array.from({ length: +m[2] }, (_, i) => [...v.slice(i * +m[1], (i + 1) * +m[1])]) : v?.toArray ? v.toArray() : v); } for (const k in TEX) p.set(k, k === 'uLastT' ? picture : TEX[k]); } };
for (const p of [board, ribbon]) p.set('cameraPosition', [0, 10, 20]);
/** something lit: s = metres along it the way people read, v = 0..1 upwards; where that is, and which way it looks */
interface Face { name: string; p: Program; len: number; at(s: number, v: number): number[]; n(s: number): number[] }
const attr = (g: THREE.BufferGeometry, k: string, i: number) => new THREE.Vector3().fromBufferAttribute(g.attributes[k] as THREE.BufferAttribute, i);
const PLANES = meshes.slice(6, 14).map(({ geometry: g }) => { const a = attr(g, 'position', 0); return { a, along: attr(g, 'position', 1).sub(a), up: attr(g, 'position', 3).sub(a), n: attr(g, 'normal', 0) }; });
const RUNS: Face[] = PLANES.map(({ a, along, up, n }) => { const len = along.length(); return { name: Math.abs(n.z) > 0.5 ? (n.z > 0 ? 'karşı kenar' : 'yakın kenar') : a.x > 0 ? 'sağ uç' : 'sol uç', p: board, len, at: (s, v) => a.clone().addScaledVector(along, s / len).addScaledVector(up, v).toArray(), n: () => n.toArray() }; });
const o = { x: 0, z: 0, nx: 0, nz: 0 }, OUT = SD.upp[0][0] - 1, BAND: Face = { name: 'üst şerit', p: ribbon, len: 4 * (SD.A + SD.B - 2 * SD.R) + 2 * Math.PI * (SD.R + OUT), at: (s, v) => { ringPoint(OUT, s, o); return [o.x, 13.55 + 1.2 * v, o.z]; }, n: (s) => { ringPoint(OUT, s, o); return [-o.nx, 0, -o.nz]; } }, FACES = [...RUNS, BAND], FAR = RUNS[0];
/** the light that comes off it there; px = how much of it one pixel covers, m */
const shade = (f: Face, s: number, v: number, px = 0.01): number[] => { const { p } = f, run = (k: number) => { const a = s + (k & 1) * px, b = v + (k >> 1) * px; p.quad.k = k; p.set('vW', f.at(a, b)); p.set('vUv', [a, b]); p.set('vN', f.n(a)); p.set('vL', [1, 1, 1]); p.run(); }; p.quad.rec = true; for (let k = 0; k < 4; k++) run(k); p.quad.rec = false; run(0); return p.get('gl_FragColor').slice(0, 3); };
const CALL: Call = { dir: 1, colour: TEAMS[0].kit.shirt, word: words('tr').lastBall, pace: 1 }, /** it has come all the way round, `flow` arrows have gone by */ lit = (c: Partial<Call> = {}, flow = 0) => { last.clear(); last.step(0, { ...CALL, ...c }); L.x = 1; L.w = flow; };

console.log('\n1. KAPALIYKEN VE HABER VARKEN');
{
  const g = meshes[2].geometry.attributes.position; let off = 0; for (let i = 0; i < g.count; i++) off = Math.max(off, Math.abs(Math.hypot(Math.max(0, Math.abs(g.getX(i)) - SD.A + SD.R), Math.max(0, Math.abs(g.getZ(i)) - SD.B + SD.R)) - SD.R - OUT)); check('üst şerit, ışığın hesabındaki halkada durur', off < 0.05, `en çok ${f2(off * 100)} cm`);
  const SPOTS = FACES.flatMap((f) => Array.from({ length: 24 }, (_, i) => [f, (f.len * (i + 0.37)) / 24, 0.15 + 0.7 * ((i * 0.618) % 1)] as const)), all = (event: number) => { U.uEvent.value = event; feed(); return SPOTS.map(([f, s, v]) => shade(f, s, v).join()); }; U.uTime.value = 33.3;
  last.clear(); const ads = all(0), news = all(1); lit(); const on = all(0), over = all(1); last.clear(); const after = all(0);
  check('son hücum yokken panolar sponsorların', ads.every((c, i) => c === after[i])); check('son hücumda bütün panolar değişir', on.every((c, i) => c !== ads[i]), `${on.length} nokta`); check('haber onun üstündedir, altından hiçbir şey sızmaz', over.every((c, i) => c === news[i]));
}

console.log('\n2. YÖN VE YAZI');
{
  // whoever walks along the boards to the goal attacked, on either side of the ground, sees the angle between him and it get smaller
  const turn = (p: number[], dir: number) => Math.abs(Math.atan2(p[2], p[0] * dir)), diff = (a: number[], b: number[]) => mean(a.map((v, i) => Math.abs(v - b[i]))); let wrong = '', tips = '', least = Infinity, n = 0;
  for (const dir of [1, -1]) for (const f of FACES) for (const part of [0.1, 0.25, 0.4, 0.6, 0.75, 0.9]) {
    const s0 = f.len * part, wide = Math.min(12, f.len * 0.4), way = (s: number) => Math.sign(turn(f.at(s, 0.5), dir) - turn(f.at(s + 0.1, 0.5), dir)), fwd = way(s0), S = Array.from({ length: 60 }, (_, i) => s0 + (i / 59 - 0.5) * wide); if (S[0] < 0 || S[59] > f.len || S.some((s) => way(s) !== fwd)) continue; n++;
    const row = (flow: number, v: number, by: number) => { lit({ dir }, flow); feed(() => [0, 0, 0, 1]); return S.map((s) => lum(shade(f, s + by, v))); }, now = row(1.2, 0.5, 0), go = diff(now, row(1.4, 0.5, 0.8 * fwd)), back = diff(now, row(1.4, 0.5, -0.8 * fwd)), tip = diff(now, row(1.2, 0.1, -0.68 * fwd)), tail = diff(now, row(1.2, 0.1, 0.68 * fwd));
    if (!(go < back * 0.4)) wrong ||= `${f.name}, yön ${dir}, ${part}: ${go.toFixed(4)} / ${back.toFixed(4)}`; if (!(tip < tail * 0.6)) tips ||= `${f.name}, yön ${dir}, ${part}: ${tip.toFixed(4)} / ${tail.toFixed(4)}`; least = Math.min(least, back / (go + 1e-9));
  }
  check('oklar statın her yerinde hücum edilen kaleye akar', !wrong && n > 40, wrong || `${n} yer, iki yön; ters yön en az ${least.toFixed(1)} kat uzak`); check('okun ucu da oraya bakar', !tips, tips);

  const SIGNS: { f: Face; from: number; to: number }[] = []; let ink = 0; lit(); feed(() => [ink, 0, 0, 1]); const covers = (f: Face, s: number) => { ink = 1; const a = shade(f, s, 0.5)[2]; ink = 0; return Math.abs(a - shade(f, s, 0.5)[2]) > 1e-6; };
  for (const f of FACES) { let from = -1; for (let s = 0.05; s < f.len + 0.1; s += 0.1) { const on = s < f.len && covers(f, s); if (on && from < 0) from = s; if (!on && from >= 0) { SIGNS.push({ f, from, to: s }); from = -1; } } }
  let mirrored = ''; for (const dir of [1, -1]) { lit({ dir }); feed((uv: number[]) => [uv[0], 1, 0, 1]); for (const { f, from, to } of SIGNS) { const at = [0.2, 0.8].map((k) => from + (to - from) * k), [A, B] = at.map((s) => f.at(s, 0.5)), [a, b] = at.map((s) => lum(shade(f, s, 0.5))), n = f.n((from + to) / 2); /* he looks against the normal, this is the way to his right */ if ((n[2] * (B[0] - A[0]) - n[0] * (B[2] - A[2])) * (b - a) <= 0) mirrored ||= `${f.name}, yön ${dir}`; } }
  const low = SIGNS.filter((q) => q.f !== BAND), far = low.filter((q) => q.f === FAR), gap = Math.min(...far.slice(1).map((q, i) => q.from - far[i].to)), goal = Math.min(...SIGNS.filter(({ f, from }) => Math.abs(f.n(from)[0]) > 0.7).flatMap(({ f, from, to }) => [from, to].map((s) => Math.abs(f.at(s, 0.5)[2]))));
  check('yazı her yerden soldan sağa okunur', !mirrored && low.length > 8, mirrored || `${low.length} yazı saha kenarında, ${SIGNS.length - low.length} üst şeritte`); check('hiçbiri pano kenarında kesilmez', low.every(({ f, from, to }) => from > 0.2 && to < f.len - 0.2 && to - from > 8.8)); check('kale arkasında yazı yok', goal > 12, `en yakını kalenin ortasından ${goal.toFixed(1)} m ötede`); check('iki yazının arasında en az iki yazı boyu yalnız ok var', gap > 17, `karşı kenarda ${far.length} yazı, araları ${gap.toFixed(1)} m`);
  for (const l of ['tr', 'en'] as const) { const word = words(l).lastBall; lit({ word }); const { px, width: W, height: H } = sign, ink = (x: number, y: number, k: number) => px[(y * W + x) * 4 + k] > 128, X = Array.from({ length: W }, (_, x) => x).filter((x) => ink(x, 64, 1)), Y = Array.from({ length: H }, (_, y) => y).filter((y) => X.some((x) => ink(x, y, 0))); check(`"${word}" iki şimşeğiyle panoya sığar`, X[0] > 20 && X.at(-1)! < W - 20 && Y[0] > 2 && Y.at(-1)! < H - 3, `${((9 * X.length) / W).toFixed(1)} m`); }
}

console.log('\n3. GELİŞİ VE GİDİŞİ');
{
  const run = (hz: number, call: (t: number) => Call | null, secs: number, see: (t: number) => void) => { for (let i = 1; i <= secs * hz; i++) { last.step(1 / hz, call(i / hz)); see(i / hz); } }, B = { dir: -1, colour: TEAMS[3].kit.shirt, word: 'B', pace: 1 };
  const times = [30, 60, 144].map((hz) => { last.clear(); let full = 0, gone = 0; run(hz, (t) => (t <= 3 ? CALL : null), 5, (t) => { if (!full && L.x === 1) full = t; if (!gone && t > 3 && L.y === 0) gone = t - 3; }); return [full, gone]; }); check('bir saniyeden kısa sürede statı dolaşır, yarım saniyede biter, her kare hızında aynı', times.every(([a, b]) => a > 0.5 && a < 0.9 && b > 0.2 && b < 0.5), times.map((t) => t.map(f2).join(' / ')).join(', '));
  // it comes from behind his own goal and has the goal attacked last
  lit(); L.x = 0.5; feed(); const [own, foe] = [-45, 45].map((x) => { const s = x + FAR.len / 2; board.set('vW', FAR.at(s, 0.5)); board.quad.rec = true; return board.fn('lastBall')([9, 9, 9], 0.5, [56.2, 37.1, 0])[0] < 5; }); check('kendi kalesinin arkasından başlar, hücum ettiği kalede toplanır', own && !foe);
  last.clear(); run(60, () => CALL, 1.2, () => {}); const still = L.toArray().join(); for (let i = 0; i < 30; i++) last.step(0, CALL); check('oyun durunca panolar da durur', L.toArray().join() === still && L.w > 0);
  let torn = 0, was = L.z, dark = false; run(60, () => B, 2, () => { if (L.y === 0 || L.x < 0.1) dark = true; if (L.z !== was) { if (!dark) torn++; was = L.z; } }); check('başka bir hücum, önceki ışık sönmeden başlamaz', !torn && L.z === -1 && L.y === 1 && L.x === 1);
  last.clear(); run(60, () => ({ ...CALL, pace: 0 }), 1, () => {}); const w = L.w; run(60, () => ({ ...CALL, pace: 0 }), 1, () => {}); check('penaltıda oklar da nefesini tutar', L.w === w && L.y === 1); last.clear(); last.step(DT, null); check('yeni maçta iz kalmaz', L.y === 0);
}

console.log('\n4. GÖZ');
{
  /** flashes in the worst second: brighter and darker again by a tenth of white, as the rules for broadcasters count them */
  const flashes = (a: number[]) => { const turns: number[] = []; let lo = a[0], hi = a[0], up = 0; a.forEach((v, i) => { lo = Math.min(lo, v); hi = Math.max(hi, v); const rise = up <= 0 && v - lo >= 0.1 && lo < 0.8, fall = up >= 0 && hi - v >= 0.1 && v < 0.8; if (rise || fall) { up = rise ? 1 : -1; lo = hi = v; turns.push(i); } else if (up > 0) lo = v; else if (up < 0) hi = v; }); return Math.max(0, ...turns.map((t) => turns.filter((q) => q >= t && q < t + 60).length)) / 2; };
  { const beat = (hz: number) => flashes(Array.from({ length: 300 }, (_, i) => +((i * hz) / 60 % 1 < 0.5))); check('sayaç kendisi doğru sayar', Math.abs(beat(2) - 2) < 0.6 && Math.abs(beat(5) - 5) < 0.6); }
  let worst = 0; for (const { kit } of TEAMS) { const P = [[FAR, 3], [FAR, 30.7], [FAR, 40.5], [FAR, 57.3], [FAR, 88.1], [FAR, 103], [RUNS[5], 7.2], [RUNS[1], 9]] as [Face, number][], film = P.map((): number[] => []); last.clear(); for (let i = 0; i < 60 * 7; i++) { last.step(DT, i < 360 ? { ...CALL, colour: kit.shirt } : null); U.uTime.value = 20 + i * DT; feed(); P.forEach(([f, s], k) => film[k].push(Math.min(1, lum(shade(f, s, 0.5, 0.05))))); } worst = Math.max(worst, ...film.map(flashes)); }
  check('en hızlı anında da yanıp sönmez', worst <= 2, `en kötü saniyede ${worst.toFixed(1)} parlama; yayıncılık sınırı 3`);
  const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), S = Array.from({ length: 160 }, (_, i) => 19 + i * 0.1) /* three arrows and their gap, between two signs */, word = [Infinity, Infinity], arrow = [Infinity, Infinity]; let bright = 0, white = 0; U.uTime.value = 33.3;      // clear and in snow: its haze lies over everything that is 60 m away
  for (const time of TIMES) for (const w of [0, 2] as const) { sun.set(time, w); last.clear(); feed(); board.set('uAds', () => [1, 1, 1, 1]); /* the letters of the sponsors are white, their ground is dark */ white = Math.max(white, ...Array.from({ length: 70 }, (_, i) => lum(shade(FAR, 1 + i * 1.5, 0.05)))); for (const t of TEAMS) for (const { shirt } of [t.kit, t.alt]) {
    lit({ colour: shirt }, 1); const at = (p: number[], s: number[]) => { feed(() => p); return s.map((q) => Math.min(1, lum(shade(FAR, q, 0.5)))); }, ground = at([0, 0, 0, 1], S), text = at([1, 1, 0, 1], [40.5])[0], plate = at([0, 1, 0, 1], [40.5])[0]; word[+!!w] = Math.min(word[+!!w], ratio(text, plate)); arrow[+!!w] = Math.min(arrow[+!!w], ratio(Math.max(...ground), Math.min(...ground))); bright = Math.max(bright, mean(ground));
  } } sun.set('night', 0);
  check('yazı her formada, gece, akşam ve gündüz okunur, kar pusunda da', word[0] > 5 && word[1] > 3, `kontrast en az ${word[0].toFixed(1)}, karda ${word[1].toFixed(1)}; iri yazı için sınır 3`); check('oklar her formada seçilir', arrow[0] > 1.8 && arrow[1] > 1.5, `kontrast en az ${arrow[0].toFixed(1)}, karda ${arrow[1].toFixed(1)}`); check('panolar sponsorların beyazından çok daha koyu', bright < white * 0.35, `ortalama ${f2(bright)}, beyaz pano ${f2(white)}`);
}

// ------------------------------------------------------------------ real matches through the lens of open play. The time is up in the first step after a while in which somebody has the ball in front of the goal; from there on the rule of the game decides, as in tools/lastattack.ts
const V = () => new THREE.Vector3(), cam = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.12, 900), aimed = (P: THREE.Vector3, to: THREE.Vector3) => { cam.position.copy(P); cam.lookAt(to); cam.updateMatrixWorld(); };
/** what app.ts makes of a match for the boards */
const callOf = (S: any): Call | null => { const t = S.lastAttack, hush = S.set?.kind === 'penalty' || (S.phase === 'play' && !!S.pk && S.pk.t >= 0 && S.pk.t < 0.9); return t < 0 ? null : { dir: S.dir[t], colour: TEAMS[t * 3].kit.shirt, word: CALL.word, pace: hush ? 0 : 0.35 + 0.65 * S.danger * (S.phase === 'play' ? 1 : 0.4) }; };
console.log('\n5. GERÇEK MAÇLARIN SON HÜCUMLARI');
{
  const GAMES = 70, none = newInput(), ends: { secs: number; seen: number; signs: number; behind: number; frames: number; first: number; goal: boolean }[] = [], spots = [-40.5, -13.5, 13.5, 40.5]; let late = 0, stray = 0, wrongWay = 0, changed = 0;
  for (let g = 0; g < GAMES; g++) {
    const S: any = new Sim({ half: 600,difficulty: 0.76, seed: 5200 + g, human: false, draw: true }, [0.8, 0.8]), eye = new Follow(), P = V(), to = V(), ball = V(), q = V(); S.dir = g & 1 ? [1, -1] : [-1, 1]; S.period = 2; S.score = [1, 1]; S.placeKickoff(g & 1); S.setPhase('kickoff'); last.clear(); let on = 0, off = 9, now: (typeof ends)[0] | null = null;
    for (let i = 0; i < 9000 && S.phase !== 'full' && S.phase !== 'half'; i++) {
      const o = S.ball.owner; if (S.addT < 0 && S.phase === 'play' && i > 400 + (g % 7) * 90 && o && Math.abs(S.goalX(o.team) - o.x) < 23) Object.assign(S, { addT: 0, over: 0, time: S.len }); S.step(DT, none); const goal = S.events.some((e: any) => e.e === 'goal'); S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 1) { S.afterGoal((1 - S.lastGoal) as 0 | 1); S.score = [1, 1]; } ball.set(S.ball.x, S.ball.y, S.ball.z); eye.update(DT, S, ball, 1, 0, 16 / 9, 1, i === 0, P, to);
      const c = callOf(S), before = c ? JSON.stringify([S.ball.x, S.rng.s, S.dir]) : ''; last.step(DT, c); if (c && before !== JSON.stringify([S.ball.x, S.rng.s, S.dir])) changed++; if (now && goal) now.goal = true; if (!c) { on = 0; off += DT; now = null; if (off > 0.45 && L.y > 0) stray++; continue; }
      off = 0; on += DT; if (!now) ends.push((now = { secs: 0, seen: 0, signs: 0, behind: 0, frames: 0, first: -1, goal: false })); now.secs = on; if (on > 0.85 && (L.x < 1 || L.y < 1)) late++; if (L.z !== S.dir[S.lastAttack]) wrongWay++; if (S.phase !== 'play') continue; aimed(P, to); now.frames++;
      const page = (x: number, y: number) => q.set(x, y, -37.25).project(cam).toArray(), whole = spots.map((x) => [page(x - 3, 0.05), page(x + 3, 1)]).filter(([a, b]) => a[0] > -1 && b[0] < 1 && a[1] > -1 && b[1] < 1), b = q.copy(ball).project(cam).toArray(); if (whole.length) { now.seen++; now.signs += whole.length; if (now.first < 0 && L.x > 0.75) now.first = on; } if (whole.some(([a, c]) => b[0] > a[0] && b[0] < c[0] && b[1] > a[1] && b[1] < c[1])) now.behind++;
    }
  }
  const long = ends.filter((e) => e.secs > 1), sum = (k: 'frames' | 'seen' | 'signs' | 'behind') => ends.reduce((s, e) => s + e[k], 0), secs = ends.map((e) => e.secs).sort((a, b) => a - b); check('yeterince son hücum', ends.length > 10, `${GAMES} maçta ${ends.length}; ortanca ${f2(secs[secs.length >> 1])} sn, en uzunu ${f2(secs.at(-1)!)} sn, ${ends.filter((e) => e.goal).length} tanesi gol`);
  check('panolar hücumla başlar, hücumla biter', !late && !stray && !wrongWay, `geç ${late}, artık ${stray}, ters ${wrongWay} kare`); check('maç bundan etkilenmez', !changed);
  check('maç kamerası yazıyı görür', long.length > 0 && sum('seen') > sum('frames') * 0.6, `açık oyunun ${pct(sum('seen') / sum('frames'))}'inde en az bir yazı bütünüyle, görüldüğünde ortalama ${(sum('signs') / Math.max(1, sum('seen'))).toFixed(1)} tane; bir saniyeyi geçenlerin ${long.filter((e) => e.first >= 0 && e.first < 1.5).length}/${long.length}'inde ilk 1,5 saniyede`); check('top nadiren bir yazının önünden geçer', sum('behind') < sum('frames') * 0.12, pct(sum('behind') / sum('frames')));
}

console.log('\n6. APP.TS');
{
  const app = readFileSync(ROOT + 'src/app.ts', 'utf8'), adv = app.slice(app.indexOf('  advance(dt: number) {')), at = (s: string) => adv.indexOf(s), clean = app.slice(app.indexOf('  clean() {'), app.indexOf('\n', app.indexOf('  clean() {')));
  check('karede bir kez, haberden ve çizimden önce', app.split('stadium.last.step(').length === 2 && at('la = S.lastAttack') > 0 && at('stadium.last.step(') < at('uEvent.value = this.news.light(') && at('uEvent.value = this.news.light(') < at('w.update(dt)')); check('sözü HUD ile aynı, rengi o günkü forma', /last\.step\(dt, la === -1 \? null : \{ dir: S\.dir\[la\], colour: \(la \? away : home\)\.kit\.shirt, word: words\(\)\.lastBall/.test(app) && words('tr').lastBall === 'SON TOP'); check('başka haber araya girmez, maç değişince silinir', app.includes('this.led > 0 && la < 0') && clean.includes('stadium.last.clear()'));
}

console.log('\n7. RESİMLER');
{
  // no stadium around them, only grass, lines and boards: it is about size, colour and place in the picture
  const W = 1280, H = 720, sheet = Buffer.alloc((W * 2 * 3 + 1) * H * 3), eye8 = (v: number) => { const x = Math.min(1, Math.max(0, v * 1.14)); return Math.round(255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055)); };
  const paint = (slot: number, near: boolean) => {
    feed(); const d = V(), e = cam.position, [ox, oy] = [(slot % 2) * W, Math.floor(slot / 2) * H]; let px = 0; cam.aspect = W / H; cam.updateProjectionMatrix(); for (const p of [board, ribbon]) p.set('cameraPosition', e.toArray());
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      d.set(((x + 0.5) / W) * 2 - 1, 1 - ((y + 0.5) / H) * 2, 0.5).unproject(cam).sub(e).normalize(); let t = d.y < 0 ? -e.y / d.y : 900, hit = -1, s = 0, v = 0; PLANES.forEach(({ a, along, up, n }, i) => { if (near && n.z < -0.5) return; const N = V().crossVectors(along, up), k = V().subVectors(a, e).dot(N) / d.dot(N); if (!(k > 0.1 && k < t) || d.dot(n) > 0) return; const q = V().copy(e).addScaledVector(d, k).sub(a), u = q.dot(along) / along.lengthSq(), w = q.dot(up) / up.lengthSq(); if (u < 0 || u > 1 || w < 0 || w > 1) return; t = k; hit = i; s = u * RUNS[i].len; v = w; });
      const X = e.x + d.x * t, Z = e.z + d.z * t, edge = Math.min(Math.abs(Math.abs(X) - 50), Math.abs(Math.abs(Z) - 32)), on = Math.abs(X) < 50.1 && Math.abs(Z) < 32.1; let c = t > 130 || (hit < 0 && Math.abs(Z) > 38) ? [0.02, 0.024, 0.036] : on && (edge < 0.07 || Math.abs(X) < 0.07) ? [0.7, 0.72, 0.7] : Math.floor((X + 50) / 5.5) % 2 ? [0.035, 0.13, 0.03] : [0.045, 0.16, 0.038];
      if (hit >= 0) { px = (t * 2 * Math.tan((cam.fov * Math.PI) / 360)) / H; foot = [px / 9, px]; c = shade(RUNS[hit], s, v, px); } const at = (oy + y) * (W * 2 * 3 + 1) + 1 + (ox + x) * 3; for (let k = 0; k < 3; k++) sheet[at + k] = eye8(c[k]);
    }
  };
  const match = (x: number, z: number) => { const S: any = new Sim({ half: 110, difficulty: 0.76, seed: 1, human: false }), P = V(), to = V(); S.phase = 'play'; Object.assign(S.ball, { x, z }); new Follow().update(DT, S, V().set(x, 0.12, z), 1, 0, 16 / 9, 1, true, P, to); aimed(P, to); };
  U.uTime.value = 33.3; last.clear(); match(33, 4); paint(0, true); lit({}, 1.3); paint(1, true); lit({ dir: -1, colour: TEAMS[3].kit.shirt }, 0.4); match(-24, -14); paint(2, true); lit({ dir: 1, colour: TEAMS[1].kit.shirt, word: words('en').lastBall }, 2.1); match(20, -22); paint(3, true); lit({}, 0.6); L.x = 0.62; match(8, 0); paint(4, true); lit({ colour: TEAMS[4].alt.shirt }, 3.2); aimed(V().set(33, 2.4, 6), V().set(52, 1, -1)); paint(5, true); last.clear(); foot = [0, 0];
  const part = (type: string, b: Buffer) => { const n = Buffer.alloc(4), t = Buffer.concat([Buffer.from(type), b]), c = Buffer.alloc(4); n.writeUInt32BE(b.length); c.writeUInt32BE(crc32(t)); return Buffer.concat([n, t, c]); }, I = Buffer.alloc(13); I.writeUInt32BE(W * 2, 0); I.writeUInt32BE(H * 3, 4); I[8] = 8; I[9] = 2;
  const dir = new URL('../art/cache/lastlight/', import.meta.url); mkdirSync(dir, { recursive: true }); writeFileSync(new URL('pano.png', dir), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', I), part('IDAT', deflateSync(sheet)), part('IEND', Buffer.alloc(0))])); console.log('  art/cache/lastlight/pano.png: önce ve sonra, iki yön, TR ve EN, ışığın gelişi, kale arkası');
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi doğru'}  [${((Date.now() - T0) / 1000).toFixed(0)} sn]`); if (bad) process.exitCode = 1;
