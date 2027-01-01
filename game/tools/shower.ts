// node --experimental-transform-types tools/shower.ts - sağanak, kar ve ıslak sahada topun suyu, tarayıcısız: gölgelendiriciler derlenir ve gerçekten çalışır, her damla ekrana çizilir; yağmurun derinliği var mı, maça kadar iner mi, topun önünü açar mı, top ıslak çimde nerede olduğunu suyla söyler mi. Aynı tohumla hep aynı sonuç
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput } from '../src/game/types.ts';
import { Fx } from '../src/render/fx.ts';
import type { Quality } from '../src/render/post.ts';
import { assemble, compile, type Program } from './glsl.ts';

const dice = new Rng(5); Math.random = () => dice.next(); const T0 = Date.now(), DT = 1 / 60, V = THREE.Vector3; type V = THREE.Vector3; let bad = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, r2 = (x: number) => +x.toFixed(2), r3 = (x: number) => +x.toFixed(3), mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1);

// ------------------------------------------------------------------ a lens, the real effects and a screen
const W = 1920, H = 1080, C = THREE.ShaderChunk as any, VERT = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform vec3 cameraPosition; attribute vec3 position; attribute vec2 uv; varying float ptSize;\n', FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform vec2 ptCoord; vec4 linearToOutputTexel(vec4 v){ return v; }\n';
const build = (m: THREE.ShaderMaterial) => ({ v: compile(assemble(VERT + m.vertexShader.replaceAll('gl_PointSize', 'ptSize'), C, {}), {}, 'vertex'), f: compile(assemble(FRAG + m.fragmentShader.replaceAll('gl_PointCoord', 'ptCoord'), C, {})) }), plain = (x: any): any => (typeof x === 'number' ? x : x.toArray ? x.toArray() : x);
const lum = (c: number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
/** match camera at zoom 0, 1, 2, as follow.ts puts it, the low one behind a free kick, and one that looks up at the stands and their lamps */
const eyes: Record<string, [V, V, number]> = Object.fromEntries([0, 1, 2].map((z) => { const d = 16 * (1 + z * 0.4 + z * z * 0.09), a = 0.355 + z * 0.055; return ['yakın orta geniş'.split(' ')[z], [new V(0, 0.9 + Math.sin(a) * d, Math.cos(a) * d), new V(0, 0.9, 0), 40]]; })); eyes.alçak = [new V(28, 2, 4), new V(52, 3.2, 0), 37]; eyes.tribün = [new V(-38, 2.2, 20), new V(-46, 5.5, -10), 50];
interface Bit { by: string; at: V; v: V; size: number; life: number; born: number }
class Lab {
  scene = new THREE.Scene(); fx: any; cam = new THREE.PerspectiveCamera(40, W / H, 0.12, 900); t = 100; bits: Bit[] = [];
  constructor(sky: 0 | 1 | 2 = 1, q: Quality = 'high') {
    this.fx = new Fx(this.scene, q); this.fx.setRain(sky === 1 ? 1 : 0); this.fx.setSnow(sky === 2 ? 1 : 0); this.look('yakın');
    for (const by of ['smoke', 'spark', 'clod']) { const s = this.fx[by], emit = s.emit.bind(s); s.emit = (...e: any[]) => { this.bits.push({ by, at: new V(e[0], e[1], e[2]), v: new V(e[3], e[4], e[5]), size: e[8], life: e[10], born: this.t }); emit(...e); }; }
  }
  look(name: string, ball = new V(0, F.BALL, 0)) { const [p, to, fov] = eyes[name]; this.cam.fov = fov; this.cam.updateProjectionMatrix(); this.eye(p, to); this.fx.feedTrail(ball, F.BALL, null, 'plain', DT, this.cam); return this; }
  eye(p: V, to: V) { this.cam.position.copy(p); this.cam.lookAt(to); this.cam.updateMatrixWorld(); this.fx.update(DT, this.t, this.cam); }
  feed(at: V, v: V | null, dt = DT, size = F.BALL) { this.fx.feedTrail(at, size, v, 'plain', dt, this.cam); this.t += dt; this.fx.update(dt, this.t, this.cam); }
  /** hands the uniforms of a material to its shaders */
  load(m: THREE.ShaderMaterial, ...ps: Program[]) { for (const p of ps) { for (const k in m.uniforms) p.set(k, plain(m.uniforms[k].value)); p.set('viewMatrix', this.cam.matrixWorldInverse.toArray()); p.set('projectionMatrix', this.cam.projectionMatrix.toArray()); p.set('cameraPosition', this.cam.position.toArray()); } }
}
interface Streak { d: number; peak: number; wide: number; y: number }
/** draws every streak the way a graphics card does: the light it adds to a black screen, and what each of them looks like */
function shower(L: Lab): { pic: Float32Array; all: Streak[] } {
  const mesh = L.fx.rain as THREE.Mesh, m = mesh.material as THREE.ShaderMaterial, { v, f } = rain; L.load(m, v, f); const g = mesh.geometry as THREE.InstancedBufferGeometry, pic = new Float32Array(W * H), all: Streak[] = [], names = v.io.filter((o) => o.q === 'varying' && o.n !== 'ptSize').map((o) => o.n), pos = g.attributes.position, ix = g.index!.array;
  for (let i = 0; i < g.instanceCount; i++) {
    v.set('s', [0, 1, 2].map((c) => g.attributes.s.getComponent(i, c))); const P: { x: number; y: number; w: number; a: number[][] }[] = []; for (let j = 0; j < 4; j++) { v.set('position', [pos.getX(j), pos.getY(j), 0]); v.run(); const [x, y, , w] = v.get('gl_Position'); if (w < 0.2) break; P.push({ x: (x / w / 2 + 0.5) * W, y: (0.5 - y / w / 2) * H, w, a: names.map((k) => [v.get(k)].flat()) }); } if (P.length < 4) continue;
    const s: Streak = { d: P[0].w, peak: 0, wide: Math.hypot(P[0].x - P[1].x, P[0].y - P[1].y), y: P[0].y / H }; let seen = false;
    for (let t = 0; t < ix.length; t += 3) {
      const [a, b, c] = [P[ix[t]], P[ix[t + 1]], P[ix[t + 2]]], D = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y); if (D > -1e-9) continue; /* a back face, the card does not draw it either */ const X0 = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x))), X1 = Math.min(W - 1, Math.max(a.x, b.x, c.x)), Y0 = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y))), Y1 = Math.min(H - 1, Math.max(a.y, b.y, c.y));
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const px = x + 0.5, py = y + 0.5, k = ((px - a.x) * (c.y - a.y) - (c.x - a.x) * (py - a.y)) / D, l = ((b.x - a.x) * (py - a.y) - (px - a.x) * (b.y - a.y)) / D; if (k < 0 || l < 0 || k + l >= 1) continue; names.forEach((n, i) => { const q = a.a[i].map((u, j) => u + (b.a[i][j] - u) * k + (c.a[i][j] - u) * l); f.set(n, q.length > 1 ? q : q[0]); }); f.run(); const e = lum(f.get('gl_FragColor')); pic[y * W + x] += e; s.peak = Math.max(s.peak, e); seen = true; }
    }
    if (seen) all.push(s);
  }
  return { pic, all };
}

// ------------------------------------------------------------------
console.log('\n1. GÖLGELENDİRİCİLER');
let rain!: ReturnType<typeof build>, snow!: ReturnType<typeof build>;
try { const L = new Lab(); L.scene.traverse((o: any) => { if (o.material?.isShaderMaterial) { const p = build(o.material); if (o === L.fx.rain) rain = p; if (o === L.fx.snow) snow = p; } }); check('hepsi derlenir', !!rain && !!snow); } catch (e: any) { check('hepsi derlenir', false, e.message); process.exit(1); }

console.log('\n2. SAĞANAK');
{
  const BANDS = [[1, 4], [4, 8], [8, 13], [13, 18], [18, 24], [24, 32], [32, 45]], ball: Record<string, number> = { yakın: 16, orta: 23.8, geniş: 34.5, alçak: 24, tribün: 24 };
  for (const name of Object.keys(eyes)) {
    const pic: number[] = [], all: Streak[] = [], times = [100, 104, 109, 115]; for (const t of times) { const L = new Lab(); L.t = t; const s = shower(L.look(name)); for (const p of s.pic) pic.push(p); all.push(...s.all); } const of = ([a, b]: number[]) => all.filter((s) => s.d >= a && s.d < b), light = BANDS.map((b) => mean(of(b).map((s) => s.peak))), wide = BANDS.map((b) => mean(of(b).map((s) => s.wide))); let sum = 0, busy = 0; for (const p of pic) { sum += p; if (p > 0.05) busy++; } busy /= pic.length / 100; const beyond = all.filter((s) => s.d > ball[name]).length / all.length;
    console.log(`  ${name}: ${Math.round(all.length / times.length)} damla; ışık ${light.map(r3).join(' / ')}; en ${wide.map(r2).join(' / ')} piksel (${BANDS.map((b) => b.join('-')).join(' / ')} m)`);
    check('  uzaklaştıkça söner', light.slice(3).every((v, i) => v < light[i + 2]) && light[2] > light[6] * 2.5, `8-13 m, 32-45 metrenin ${r2(light[2] / light[6])} katı`); check('  merceğin önündeki geniş ve yumuşak', wide[0] > 4 && wide[1] > 1.5 && wide[1] < wide[0] && light[0] < 0.12); check('  maça ve ötesine iner', beyond > 0.15, `yüzde ${Math.round(100 * beyond)} topun arkasında`);
    if (name !== 'tribün') /* there it is meant to shine, and there is no match in the picture */ check('  perde olmaz', sum / pic.length < 0.0014 && busy < 1, `ekranın yüzde ${r2(busy)}'inde belirgin, ortalama ışık ${(sum / pic.length).toFixed(5)}`);
  }
  { const L = new Lab().look('geniş'), m = L.fx.rain.material, at = (r: number) => { const b = new V(0, F.BALL, 0).applyMatrix4(L.cam.matrixWorldInverse); b.x += r * F.BALL; L.load(m, rain.f); for (const [k, v] of Object.entries({ vA: 1, vX: 0, vV: b.multiplyScalar(0.5).toArray() })) rain.f.set(k, v); rain.f.run(); return lum(rain.f.get('gl_FragColor')); }, k = at(0) / at(9); check('topun önünden geçen damla geri çekilir', k < 0.3 && at(2) < at(3) && at(5) === at(9), `yüzde ${Math.round(100 * k)}'ine`); }
  { const lit = (name: string, top: boolean) => { const L = new Lab().look(name), u = L.fx.rain.material.uniforms.uLamp, keep = u.value, see = (v: number) => { u.value = v; return mean(shower(L).all.filter((s) => (s.y < 0.35) === top).map((s) => s.peak)); }, k = see(1) / see(0); u.value = keep; return k; }, [low, grass] = [lit('tribün', true), lit('yakın', false)]; check('projektörlerin önünde parlar, çimin önünde değil', low > 1.6 && grass < 1.05, `${r2(low)} ve ${r2(grass)} katı`); }
  { // the block of rain goes with the lens, no drop does: it stays in its place, or it is far out where nothing shows
    let most = 0, jumps = 0, n = 0; const L = new Lab(), heads = () => { const g = L.fx.rain.geometry, out: [V, number][] = []; L.load(L.fx.rain.material, rain.v); rain.v.set('position', [0, 0, 0]); for (let i = 0; i < g.instanceCount; i++) { rain.v.set('s', [0, 1, 2].map((c) => g.attributes.s.getComponent(i, c))); rain.v.run(); const [x, y, , w] = rain.v.get('gl_Position'); out.push([new V(...(rain.v.get('vV') as [number, number, number])).applyMatrix4(L.cam.matrixWorld), w > 0 && Math.abs(x) < w && Math.abs(y) < w * 1.1 ? rain.v.get('vA') : 0]); } return out; };
    const [p, to] = eyes.orta; L.eye(p, to); const a = heads(); L.eye(p.clone().add(new V(0.4, 0, 0.1)), to.clone().add(new V(0.7, 0, 0))); const b = heads(); a.forEach(([q, k], i) => { if (!k || !b[i][1]) { n += +!!k; return; } n++; if (q.distanceTo(b[i][0]) > 0.01) { jumps++; most = Math.max(most, k, b[i][1]); } }); check('kamera yürürken göz önünde damla yer değiştirmez', n > 800 && most < 0.06, `${n} damladan ${jumps} tanesi yer değiştirir, en parlağı ${r3(most)}`);
  }
  const count = (['low', 'medium', 'high'] as const).map((q) => new Lab(1, q).fx.rain.geometry.instanceCount), draws = (sky: 0 | 1 | 2) => { const L = new Lab(sky); return [L.fx.rain, L.fx.drops, L.fx.snow].filter((m) => m.visible).length; }; check('kaliteye göre, çizim sayısı eskisi gibi, kuruda hiç', count[0] < count[2] * 0.4 && count[1] < count[2] && count[2] <= 7400 && [0, 1, 2].map((s) => draws(s as 0)).join() === '0,2,1', count.join(' / ') + ' damla');
}

console.log('\n3. KAR');
{
  const flakes = (ball: V, name = 'orta') => { dice.s = 9; /* the same flakes every time */ const L = new Lab(2).look(name, ball), g = L.fx.snow.geometry.attributes.position, out: { a: number; l: number; s: number; y: number }[] = []; L.load(L.fx.snow.material, snow.v); for (let i = 0; i < g.count; i++) { snow.v.set('position', [g.getX(i), g.getY(i), g.getZ(i)]); snow.v.run(); const [x, y, , w] = snow.v.get('gl_Position'); if (w > 0.3 && Math.abs(x) < w && Math.abs(y) < w) out.push({ a: snow.v.get('vA'), l: snow.v.get('vL'), s: snow.v.get('ptSize'), y: y / w }); } return out; }, all = (f: ReturnType<typeof flakes>) => f.reduce((s, q) => s + q.a * q.s * q.s, 0);
  const spots = [-9, -6, -3, 0, 3, 6, 9].map((x) => new V(x, F.BALL, 0)), off = flakes(new V(0, -900, 0)), on = spots.map((b) => flakes(b)), kept = mean(on.map((f) => all(f) / all(off))); check('yoğunluk aynı kalır', on.every((f) => f.length === off.length) && off.length > 300 && kept > 0.98, `ekranda ${off.length} tane, örtünün yüzde ${r2(100 * kept)}'i`);
  { // the flake nearest to the middle of the picture, and a ball three times as far away on the same line, or a step beside it
    const L = new Lab(2).look('orta'), g = L.fx.snow.geometry.attributes.position, eye = L.cam.position, a = (i: number, ball: V) => { snow.v.set('position', [g.getX(i), g.getY(i), g.getZ(i)]); snow.v.set('uBall', ball.toArray()); snow.v.run(); return snow.v.get('vA') as number; }, away = new V(0, -900, 0); L.load(L.fx.snow.material, snow.v); let best = 0, near = 9, line = new V();
    for (let i = 0; i < g.count; i++) { if (a(i, away) < 0.5) continue; const [x, y, z, w] = snow.v.get('gl_Position') as number[]; if (w > 4 && Math.hypot(x, y) / w < near) { near = Math.hypot(x, y) / w; best = i; line = new V(x / w, y / w, z / w).unproject(L.cam).sub(eye).multiplyScalar(3); } }
    const share = (side: number) => a(best, line.clone().add(eye).add(new V(side, 0, 0))) / a(best, away), front = share(0), beside = share(0.6); check('topun tam önündeki tane onu örtmez, yanındaki durur', Math.abs(front - 0.3) < 0.02 && beside > 0.99, `örtüsü yüzde ${Math.round(100 * front)} ve ${Math.round(100 * beside)}`);
  }
  const low = flakes(new V(0, F.BALL, 0), 'tribün').filter((q) => q.y > 0.3), play = flakes(new V(0, F.BALL, 0), 'yakın'); check('projektörlerin önünde ışır, maç kamerasında aynı kalır', mean(low.map((q) => q.l)) > 1.08 && Math.max(...low.map((q) => q.l)) <= 1.3 && mean(play.map((q) => q.l)) < 1.02, `${r2(mean(low.map((q) => q.l)))} ve ${r2(mean(play.map((q) => q.l)))} katı`);
}

console.log('\n4. ISLAK ÇİMDE TOP');
{
  /** rolls for so many metres; null = in somebody's hands or at his feet */
  const roll = (speed: number, o: { sky?: 0 | 1 | 2; q?: Quality; fps?: number; y?: number; held?: boolean; caught?: boolean; metres?: number; size?: number } = {}) => { const L = new Lab(o.sky ?? 1, o.q), p = new V(0, F.BALL + (o.y ?? 0), 0), dt = 1 / (o.fps ?? 60), size = o.size ?? F.BALL; p.y += size - F.BALL; L.feed(p, null, dt, size); if (o.caught) L.fx.impact(p, 24, 'glove'); L.bits.length = 0; const bits: (Bit & { behind: number })[] = []; for (let m = 0; m < (o.metres ?? 12); m += speed * dt) { p.x += speed * dt; L.feed(p, o.held ? null : new V(speed, 0, 0), dt, size); for (const b of L.bits) bits.push({ ...b, behind: p.x - b.at.x }); L.bits.length = 0; } return bits; };
  const N = [4, 9, 14, 20].map((v) => roll(v).length); check('hızla artan ince su, yavaş topta yok', N[0] === 0 && N[1] < N[2] && N[2] < N[3] && N[3] > 25, [4, 9, 14, 20].map((v, i) => `${v} m/sn: ${N[i]}`).join(', ') + ' damla / 12 m'); const b = roll(14); check('topun ardında, ince ve kısa', b.every((q) => q.behind > -F.BALL && q.behind < 1.4 && q.size < 0.03 && q.life < 0.4 && q.v.x > 0), `en çok ${r2(Math.max(...b.map((q) => q.behind)))} m geride`);
  const dry = roll(14, { sky: 0 }).length, white = roll(14, { sky: 2 }).length, air = roll(14, { y: 0.4 }).length; check('kuruda, karda ve havada yok', !dry && !white && !air); const few = roll(20, { q: 'low' }).length; check('düşük kalitede az', few < N[3] * 0.6 && few > 0, `${few} / ${N[3]}`); const fps = [30, 60, 144].map((f) => roll(14, { fps: f, metres: 60 }).length); check('kare hızından bağımsız', Math.max(...fps) / Math.min(...fps) < 1.15, fps.join(' / ')); const far = roll(14, { size: F.BALL * 2 }); check('uzaktan büyütülen topun damlası da büyür', Math.abs(far[0].size / b[0].size - 2) < 0.01);
  const slide = roll(5, { held: true, caught: true, y: 0.1, metres: 3 }).length, feet = roll(6, { held: true, metres: 3 }).length, late = roll(5, { held: true, caught: true, y: 0.1, metres: 12 }).length; check('topu tutup kayan kalecide su, ayağında topla koşanda yok, kayış bitince kesilir', slide > 5 && !feet && late < slide * 3, `${slide} / ${feet} damla`);
  { const L = new Lab(), p = new V(), v = new V(26, 1, 6); for (let i = 0; i < 20; i++) { p.addScaledVector(v, DT).setY(0.5); L.feed(p, v); } L.bits.length = 0; L.fx.impact(p, 26, 'glove'); const w = L.bits.filter((q) => q.by === 'spark'), on = mean(w.map((q) => q.v.dot(v) / v.length())); check('eldivene çarpan topun suyu geldiği yönde sürer', w.length > 20 && on > 2, `${w.length} damla, ${r2(on)} m/sn`); }
}

console.log('\n5. YAĞMURDA GERÇEK MAÇLAR');
{
  const L = new Lab(), I = newInput(), M = { fast: 0, told: 0, saves: 0, slides: 0, frames: 0 }; let alive: Bit[] = [], most = 0, spent = 0;
  for (let g = 0; g < 6; g++) {
    const S = new Sim({ half: 60, difficulty: 0.8, seed: 7100 + g * 13, human: false, style: STYLES[1 + (g % 4)] }, [0.84, 0.84]), b = S.ball; S.wet = 1; S.setPhase('kickoff'); L.fx.resetTrail(); let goal = -1, caught = false;
    for (let t = 0; t < 60 * 300 && (S.phase as string) !== 'full' && !S.so; t++) {
      const came = L.fx.pace; S.step(DT, I); const at = new V(b.x, b.y, b.z), t0 = performance.now(); for (const e of S.events) { if (e.e === 'save') { L.fx.impact(at, came, 'glove', e.hot); if (e.caught) { M.saves++; caught = true; } } if (e.e === 'goal') goal = 70; } S.events.length = 0; L.bits.length = 0; const free = !b.owner; L.feed(at, free ? new V(b.vx, b.vy, b.vz) : null); spent += performance.now() - t0; M.frames++;
      if (free) caught = false; else if (caught && L.bits.length) { M.slides++; caught = false; }
      alive = alive.filter((q) => L.t - q.born < q.life); alive.push(...L.bits.filter((q) => q.by === 'spark')); most = Math.max(most, alive.length); if (free && b.y < 0.16 && Math.hypot(b.vx, b.vz) > 12 && L.fx.wake.n > 12) { M.fast++; if (alive.some((q) => q.at.distanceTo(at) < 2.5)) M.told++; }
      if (goal > 0 && !--goal) { S.afterGoal((1 - S.lastGoal) as 0 | 1); L.fx.resetTrail(); goal = -1; } if ((S.phase as string) === 'half') { if (S.next === 'shootout') break; S.nextHalf(); L.fx.resetTrail(); }
    }
  }
  check('yerde hızla giden topun yanında hep su var', M.fast > 300 && M.told / M.fast > 0.85, `${M.fast} karenin yüzde ${Math.round((100 * M.told) / M.fast)}'i`); check('parçacıklar birbirini silmez', most < 350, `aynı anda en çok ${most} / 700`); check('kareye yük olmaz', spent / M.frames < 0.1, `ortalama ${((1000 * spent) / M.frames).toFixed(0)} µs; ${M.saves} yakalamanın ${M.slides} tanesinde kaleci suda kayar`);
}
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
