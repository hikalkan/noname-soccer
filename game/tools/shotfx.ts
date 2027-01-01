// node --experimental-transform-types tools/shotfx.ts - şutun izi, çarpma halkası ve gol anındaki resim, tarayıcısız: gölgelendiriciler derlenir ve gerçekten çalışır, iz kısa ve ince mi, topun üstüne biner mi, kare hızından ve ağır çekimden bağımsız mı, temasla biter mi; gerçek maçların bütün şutlarında da. Aynı tohumla hep aynı sonuç
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { damp, Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Show, type Cue } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput } from '../src/game/types.ts';
import { Fx, type Flight } from '../src/render/fx.ts';
import type { Quality } from '../src/render/post.ts';
import { words } from '../src/ui/match-words.ts';
import { assemble, compile } from './glsl.ts';

const dice = new Rng(5); Math.random = () => dice.next(); const T0 = Date.now(), DT = 1 / 60, V = THREE.Vector3; type V = THREE.Vector3; let bad = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, r2 = (x: number) => +x.toFixed(2), text = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

// ------------------------------------------------------------------ a ball, a lens and the real effects
/** one ribbon as it lies in the buffers: how long, how wide at most, its middle line */
const shape = (r: any) => { const p = r.at.array as Float32Array, mid: V[] = []; let wide = 0, long = 0; for (let i = 0; i < p.length; i += 6) { const a = new V(p[i], p[i + 1], p[i + 2]), b = new V(p[i + 3], p[i + 4], p[i + 5]); wide = Math.max(wide, a.distanceTo(b) / 2); mid.push(a.add(b).multiplyScalar(0.5)); if (mid.length > 1) long += mid.at(-1)!.distanceTo(mid.at(-2)!); } return { long, wide, mid }; };
class Lab {
  scene = new THREE.Scene(); fx: Fx; cam = new THREE.PerspectiveCamera(24, 16 / 9, 0.1, 300); t = 1; wake: any; bits: { by: string; size: number; a: number; life: number }[] = [];
  constructor(q: Quality = 'high', sky: 0 | 1 | 2 = 0) {
    this.fx = new Fx(this.scene, q); this.fx.setRain(sky === 1 ? 1 : 0); this.fx.setSnow(sky === 2 ? 1 : 0); this.wake = (this.fx as any).wake; this.eye(new V(20, 9, 30), new V(20, 1, 0)); this.fx.update(DT, this.t, this.cam);
    for (const by of ['smoke', 'spark', 'clod'] as const) { const s = this.fx[by], emit = s.emit.bind(s); s.emit = (...e) => { this.bits.push({ by, size: Math.max(e[8], e[9]), a: e[7], life: e[10] }); emit(...e); }; }
  }
  eye(at: V, to: V) { this.cam.position.copy(at); this.cam.lookAt(to); this.cam.updateMatrixWorld(); }
  feed(at: V, v: V | null, kind: Flight, dt = DT, size = F.BALL, told = false) { this.fx.feedTrail(at, size, v, kind, dt, this.cam, told); this.t += dt; this.fx.update(dt, this.t, this.cam); }
  get seen(): any[] { return [this.wake.live, this.wake.gone].filter((r) => r.mesh.visible); }
}
/** a shot with a banana: where it is and how it flies after t seconds */
const way = (v: number, curl: number) => (t: number): [V, V] => { const w = v ? curl / v : 0, a = w * t; return [new V(w ? (v / w) * Math.sin(a) : v * t, 0.6 + 4 * t - 4.9 * t * t, w ? (v / w) * (1 - Math.cos(a)) : 0), new V(v * Math.cos(a), 4 - 9.8 * t, v * Math.sin(a))]; };
/** flies for `sec` seconds of the ball's own time at so many pictures a second, slow = how fast that time runs */
function fly(L: Lab, v: number, curl: number, kind: Flight, sec = 0.4, fps = 60, slow = 1) { const at = way(v, curl); let t = 0; L.feed(at(0)[0], null, kind, 1 / fps); while (t < sec - 1e-9) { t = Math.min(sec, t + slow / fps); L.feed(...at(t), kind, 1 / fps); } return { p: at(sec)[0], v: at(sec)[1], at }; }

// ------------------------------------------------------------------
console.log('\n1. GÖLGELENDİRİCİLER');
const C = THREE.ShaderChunk as any, VERT = 'uniform mat4 modelMatrix, modelViewMatrix, projectionMatrix, viewMatrix; uniform vec3 cameraPosition; attribute vec3 position; attribute vec2 uv;\n', FRAG = 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; vec4 linearToOutputTexel(vec4 v){ return v; }\n';
const build = (m: THREE.ShaderMaterial) => ({ v: compile(assemble(VERT + m.vertexShader, C, {}), {}, 'vertex'), f: compile(assemble(FRAG + m.fragmentShader, C, {})) }), plain = (x: any): any => (typeof x === 'number' ? x : x.toArray ? x.toArray() : x);
/** what one point of a mesh looks like: runs the fragment shader with the varyings given */
const shade = (m: THREE.ShaderMaterial, f: any, cam: THREE.Camera, vary: Record<string, any>): number[] => { for (const k in m.uniforms) f.set(k, plain(m.uniforms[k].value)); f.set('viewMatrix', cam.matrixWorldInverse.toArray()); for (const k in vary) f.set(k, vary[k]); try { f.run(); return f.get('gl_FragColor'); } catch (e: any) { if (e?.discard) return [0, 0, 0, 0]; throw e; } };
let ribbon: any, ring: any; try { const L = new Lab(); ribbon = build(L.wake.live.mesh.material); ring = build((L.fx as any).knock.mesh.material); check('iz ve halka derlenir', true); } catch (e: any) { check('iz ve halka derlenir', false, e.message); process.exit(1); }
{ // a lens right behind the shot is the worst place: the whole way lies over the ball
  let over = 0, most = 0, light = 0, n = 0; for (const kind of ['plain', 'fine', 'storm'] as Flight[]) for (const back of [[-6, 1.2, 0.5], [-3, 0.9, -0.3], [-9, 2.2, 3], [6, 9, 28], [3, 1.2, 7], [24, 1.5, 2]]) {
    const L = new Lab(), at = way(33, 9)(0.35)[0]; L.eye(new V(at.x + back[0], back[1], at.z + back[2]), at); fly(L, 33, 9, kind, 0.35); L.fx.impact(at, 33, 'glove', kind === 'storm'); L.fx.update(0, L.t + 0.05, L.cam);
    const r = L.wake.live, p = r.at.array, a = r.a.array, M = L.cam.matrixWorldInverse, b = at.clone().applyMatrix4(M), hides = (v: V) => v.clone().normalize().cross(b).length() < F.BALL * 1.02;
    const look = (mat: any, f: any, v: V, vary: any) => { const c = shade(mat, f, L.cam, { ...vary, vV: v.toArray() }), alpha = c[3]; n++; if (hides(v)) over = Math.max(over, alpha); most = Math.max(most, alpha); if (alpha) light = Math.max(light, (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / alpha); };
    for (let i = 0; i < p.length / 6 - 1; i++) for (const u of [0, 0.5]) for (const y of [-0.9, -0.5, -0.2, 0, 0.2, 0.5, 0.9]) { const q = (o: number, k: number) => (1 - u) * p[i * 6 + o + k] + u * p[i * 6 + 6 + o + k], s = (1 + y) / 2, v = new V(q(0, 0) * s + q(3, 0) * (1 - s), q(0, 1) * s + q(3, 1) * (1 - s), q(0, 2) * s + q(3, 2) * (1 - s)).applyMatrix4(M), k = (j: number) => (1 - u) * a[i * 8 + j] + u * a[i * 8 + 8 + j]; look(r.mesh.material, ribbon.f, v, { vA: [k(0), y, k(2), k(3)] }); }
    const K = (L.fx as any).knock, m = K.mesh.material; for (let i = 0; i < 24; i++) for (const s of [0.2, 0.5, 0.75, 0.95, 1]) { const g = i * 0.262; ring.v.set('viewMatrix', M.toArray()); for (const k in m.uniforms) ring.v.set(k, plain(m.uniforms[k].value)); ring.v.set('position', [Math.cos(g) * s * 0.8, Math.sin(g) * s * 0.8, 0]); ring.v.run(); look(m, ring.f, new V(...(ring.v.get('vV') as [number, number, number])), { vU: ring.v.get('vU') }); }
  }
  check('topun üstüne ve kenarına hiçbir ışık binmez', over === 0, `${n} nokta, 6 bakış, en çok ${over}`); check('yine de görünür', most > 0.3, `en yoğun yeri ${r2(most)}`); check('ışık değil hava: hiçbiri parlama eşiğine varmaz', light < 1, `en parlak ${r2(light)}`);
}

console.log('\n2. İZİN BİÇİMİ');
{
  const long = (v: number, kind: Flight) => { const L = new Lab(); fly(L, v, 0, kind); return L.seen.length ? shape(L.wake.live).long : 0; }, P = [14, 17, 20, 26, 32].map((v) => long(v, 'plain')), S = long(38, 'storm'); check('pasta iz yok, sert şutta kısa', P[0] === 0 && P[1] === 0 && P[4] > 1.6 && P[4] <= 2.1 && P[2] < P[3] && P[3] < P[4], [14, 17, 20, 26, 32].map((v, i) => `${v} m/sn: ${r2(P[i])} m`).join(', ')); check('fırtına şutu da kısa', S > P[4] && S <= 3, `38 m/sn: ${r2(S)} m (eskisi 60 karede 20 m)`);
  const R: { long: number; tail: V; off: number; wide: number; turn: number }[] = []; for (const [fps, slow] of [[60, 1], [30, 1], [144, 1], [60, 0.3], [144, 0.32]]) { const L = new Lab(), { at } = fly(L, 30, 14, 'storm', 0.4, fps, slow), s = shape(L.wake.live), a = L.wake.live.a.array; let off = 0; for (const m of s.mid) { let d = 9; for (let t = 0.2; t <= 0.4; t += 0.0005) d = Math.min(d, at(t)[0].distanceTo(m)); off = Math.max(off, d); } R.push({ long: s.long, tail: s.mid.at(-1)!, off, wide: s.wide, turn: a[2] - a[a.length - 2] }); }
  check('30, 60, 144 kare ve ağır çekimde aynı iz', R.every((r) => Math.abs(r.long - R[0].long) < 0.06 && r.tail.distanceTo(R[0].tail) < 0.08), R.map((r) => r2(r.long)).join(' / ') + ' m'); check('topun gerçekten geçtiği yolda, falsoda da', Math.max(...R.map((r) => r.off)) < 0.015, `en çok ${(100 * Math.max(...R.map((r) => r.off))).toFixed(1)} cm yanında`); check('toptan ince', Math.max(...R.map((r) => r.wide)) < F.BALL * 0.86, `yarı eni ${(100 * Math.max(...R.map((r) => r.wide))).toFixed(1)} cm, top ${100 * F.BALL} cm`);
  const spin = (c: number) => { const L = new Lab(); fly(L, 30, c, 'plain'); const a = L.wake.live.a.array; return a[2] - a[a.length - 2]; }, [l, o, r] = [spin(-14), spin(0), spin(14)]; check('falsoyla sarılır, ters falsoda ters yöne', l * r < 0 && Math.abs(l) > Math.abs(o) * 1.6 && Math.abs(r) > Math.abs(o) * 1.6, `${r2(l)} / düz ${r2(o)} / ${r2(r)} radyan`);
}

console.log('\n3. TEMAS');
{
  const after = (name: string, v1: V | null, limit: number, slow = 1) => { const L = new Lab(), { p, v } = fly(L, 34, 6, 'storm', 0.35), nv = v1; L.bits.length = 0; let gone = -1, late = 0; const old = L.wake.live, tail = shape(old).mid.at(-1)!.distanceTo(p); for (let i = 1; i <= 40; i++) { if (nv) p.addScaledVector(nv, DT * slow); L.feed(p, nv, 'plain'); if (i === 1 && L.wake.live === old) late = 1; if (gone < 0 && !old.mesh.visible) gone = i * DT; } check(name, gone > 0.04 && gone <= limit && !late && L.wake.kind === 'plain' && !L.bits.some((b) => b.life > 0.4) && v.length() > 30, `eski iz ${r2(gone)} sn'de söner (${r2(tail)} m)`); return L; };
  after('kaleci yumruklar, top yavaşlar: iz biter, ışık onunla gitmez', new V(-9, 5, 6), 0.25); after('kaleci tutar', null, 0.25); after('ağda durur', new V(-3, 1, 0), 0.25); after('ağır çekimde de aynı sürede', new V(-9, 5, 6), 0.25, 0.3);
  { const L = after('hızla seken topun izi yeni ve sadedir', new V(-20, 4, 16), 0.25), s = shape(L.wake.live); check('  o iz temasın gerisine uzanmaz', L.seen.length === 1 && s.long < 2.1, `${r2(s.long)} m`); }
  after('parmak ucu: az döner, az yavaşlar', new V(27.5, 3, 7), 0.25); after('ayak ucu: hiç dönmez, az yavaşlar', way(34, 6)(0.35)[1].multiplyScalar(0.85), 0.25);
  { const L = new Lab(), p = new V(0, F.BALL, 0); let over = 0, old = 0, end = 0, seen = 0; for (let i = 0; i < 60; i++) L.feed(p.setX(p.x + 6 * DT), null, 'plain'); for (let i = 0; i < 24; i++) { const d = i ? 30 * DT : 0; L.feed(p.setX(p.x + d), new V(30, 0, 0), 'plain'); end += d; if (L.wake.live.mesh.visible) { seen++; over = Math.max(over, shape(L.wake.live).long - end); } if (L.wake.gone.mesh.visible) old++; } check('şut izi ayakta başlar, topun sürüldüğü yolda değil', seen > 15 && over < 0.05 && !old, `${seen} karede görünür`); }
  { let cut = 0; for (const v of [18, 30, 40]) for (const fps of [20, 30, 60, 144]) for (const curl of [-14, 0, 14]) { const L = new Lab(), one = L.wake.live; fly(L, v, curl, 'storm', 0.8, fps); if (L.wake.live !== one || L.wake.metres < v * 0.7) cut++; } check('havada kendi kendine kopmaz: hız, falso, kare hızı', !cut, `36 uçuşta ${cut}`); }
  { // the tape: the ball as it was drawn, wherever between two steps that was, once for every step. Halfway the keeper gets fingertips to it
    const one = (fps: number, ts: number, rate: number, told: boolean) => {
      const R = new Rng(7), rec: V[] = [], a = way(28, 6), [m, u] = a(0.5), n = u.clone().multiplyScalar(0.85).applyAxisAngle(new V(0, 1, 0), 0.25), at = (i: number) => (i <= 30 ? a(i / 60)[0] : m.clone().addScaledVector(n, (i - 30) / 60)); let i = 0, acc = 0, hit = 0; while (i < 60) { acc += (ts / fps) * (1 + 0.04 * (R.next() - 0.5)); let k = 0; for (; acc >= DT; k++) { acc -= DT; i++; } const p = at(Math.max(0, i - 1)).lerp(at(i), acc * 60); if (!hit && i > 30) hit = rec.length; while (k--) rec.push(p); }
      const L = new Lab(), was = rec[0].clone(); let cuts = 0, dark = 0, late = 0, live = L.wake.live; for (let f = 0; f < rec.length - 1; f += rate) { const j = Math.floor(f), p = rec[j].clone().lerp(rec[j + 1], f - j), v = p.clone().sub(was).divideScalar(DT * rate); if (v.length() > 60) v.set(0, 0, 0); was.copy(p); L.feed(p, v, 'storm', DT, F.BALL, told); if (L.wake.live !== live) { live = L.wake.live; cuts++; if (Math.abs(f - hit) > 3) late++; } if (f > 14 && f < hit - 2 && !live.mesh.visible) dark++; } return { cuts, dark, late };
    }, all = (told: boolean) => [[60, 1, 1], [60, 1, 0.35], [60, 0.36, 0.35], [144, 1, 1], [144, 1, 0.35], [144, 0.36, 0.35]].map(([fps, ts, rate]) => one(fps, ts, rate, told)), T = all(true); check('tekrar gösterimde yalnız temasta biter, yolda parçalanmaz', T.every((r) => r.cuts >= 1 && r.cuts <= 2 /* the contact may lie across two rows of the tape */ && !r.dark && !r.late), `temasta ${T.map((r) => r.cuts - r.late).join(' / ')}, başka yerde ${T.map((r) => r.late).join(' / ')} kez biter, ${T.map((r) => r.dark).join(' / ')} karede yok; ölçülen hıza güvenilse ${all(false).map((r) => r.cuts).join(' / ')}`);
  }
  { const L = new Lab(); fly(L, 34, 0, 'storm', 0.3); L.feed(new V(-30, 0.125, 5), new V(30, 0, 0), 'plain'); check('top başka yere konunca çizgi çekilmez', L.wake.live.mesh.visible === false && L.wake.pace <= 30); L.fx.resetTrail(); check('kamera sahnesi değişince hiçbir şey kalmaz', !L.seen.length); }
  { const L = new Lab(); fly(L, 34, 0, 'storm', 0.3); const p = way(34, 0)(0.3)[0], was = shape(L.wake.live).long; for (let i = 0; i < 60; i++) L.feed(p, way(34, 0)(0.3)[1], 'storm'); check('donan resimde iz de donar', Math.abs(shape(L.wake.live).long - was) < 0.05 && L.seen.length === 1); }
  const hit = (sky: 0 | 1 | 2, pace: number, q: Quality = 'high', storm = false) => { const L = new Lab(q, sky); L.fx.impact(new V(0, 1, 0), pace, 'glove', storm); return L; }, n = (L: Lab, by: string) => L.bits.filter((b) => b.by === by).length, K = (L: Lab) => (L.fx as any).knock.u;
  const [dry, rain, snow] = ([0, 1, 2] as const).map((s) => hit(s, 30)); check('kuru, yağmur ve kar ayrı', n(dry, 'spark') === 0 && n(rain, 'spark') > 10 && n(snow, 'clod') > 8 && new Set([dry, rain, snow].map((L) => K(L).uCol.value.getHexString())).size === 3, [dry, rain, snow].map((L) => L.bits.length).join(' / ') + ' parça'); check('hıza göre', K(hit(0, 12)).uOn.value < K(hit(0, 20)).uOn.value && K(hit(0, 20)).uGrow.value < K(hit(0, 34)).uGrow.value && !hit(0, 7).bits.length); check('düşük kalitede daha az parça', hit(1, 30, 'low').bits.length < rain.bits.length * 0.6);
  const all = [dry, rain, snow, hit(0, 34, 'high', true), hit(1, 34, 'high', true)].flatMap((L) => L.bits); check('topu yutan ışık topu yok', all.every((b) => (b.size < 0.05 && b.life <= 0.5) || (b.by === 'smoke' && b.a < 0.15)), `en büyük parıltı ${100 * Math.max(...all.filter((b) => b.by !== 'smoke').map((b) => b.size))} cm`);
  { const L = hit(0, 34), M = (L.fx as any).knock.mesh; let end = 0; for (let i = 1; i < 30 && M.visible; i++) { L.fx.update(DT, (L.t += DT), L.cam); end = i * DT; } check('halka hemen söner', end < 0.2, `${r2(end)} sn`); }
}

console.log('\n4. GERÇEK MAÇLAR');
{
  const L = new Lab(), I = newInput(), M = { shot: 0, wake: 0, pass: 0, stray: 0, storm: 0, fine: 0, contact: 0 }, wrong: string[] = [], behind: string[] = [], last = new V(), /** what the ball meets: a boot, a body, gloves, wood, netting, boards, turf */ MEETS = new Set(['kick', 'touch', 'block', 'save', 'post', 'net', 'board', 'bounce']); let most = 0, wide = 0, slowest = 0, spent = 0, frames = 0, live = L.wake.live, age = 9, /** metres since the last contact, and which it was */ flown = 0, what = '';
  for (let g = 0; g < 10; g++) {
    const S = new Sim({ half: 80, difficulty: 0.8, seed: 5200 + g * 13, human: false, style: STYLES[1 + (g % 4)] }, [0.84, 0.84]), b = S.ball; S.setPhase('kickoff'); L.fx.resetTrail(); let goal = -1, kick = '', lit = false;
    for (let t = 0; t < 60 * 400 && (S.phase as string) !== 'full' && !S.so; t++) {
      S.step(DT, I); flown += Math.hypot(b.x - last.x, b.y - last.y, b.z - last.z); last.set(b.x, b.y, b.z); for (const e of S.events) { if (MEETS.has(e.e)) { flown = 0; what = e.e; } if (e.e === 'kick') { if (kick === 'shot' && lit) M.wake++; if (kick === 'pass' && lit) M.stray++; kick = e.kind === 'shot' || e.kind === 'volley' ? 'shot' : e.kind === 'pass' ? 'pass' : ''; if (kick) M[kick as 'shot' | 'pass']++; if (e.hot) M.storm++; if (b.shot?.fine) M.fine++; lit = false; } if (e.e === 'save' || e.e === 'post' || e.e === 'block' || e.e === 'net') M.contact++; if (e.e === 'goal') goal = 70; } S.events.length = 0;
      const t0 = performance.now(); L.feed(new V(b.x, b.y, b.z), b.owner ? null : new V(b.vx, b.vy, b.vz), b.hot > 0 ? 'storm' : b.shot?.fine ? 'fine' : 'plain'); const ms = performance.now() - t0; spent += ms; frames++; if (frames > 2000) slowest = Math.max(slowest, ms);
      if (L.wake.live.mesh.visible) { if (L.wake.on > 0.4) lit = true; const s = shape(L.wake.live); most = Math.max(most, s.long); wide = Math.max(wide, s.wide); if (!s.mid.every((m) => Number.isFinite(m.x + m.y + m.z))) wrong.push('sayı değil'); if (s.long > flown + 0.05) behind.push(`tohum ${5200 + g * 13}, ${what}: ${r2(s.long)} m iz, temastan beri ${r2(flown)} m`); }
      // every stretch has a clock of its own, from the contact that has ended it: a ball that comes off the post and bounces half a second later has ended two
      if (L.wake.live !== live) { live = L.wake.live; age = 0; } else age += DT; if (age > 0.25 && L.seen.includes(L.wake.gone) && L.wake.gone.on > 0.05) wrong.push(`tohum ${5200 + g * 13}, bittikten ${r2(age)} sn sonra eski iz`);
      if (goal > 0 && !--goal) { S.afterGoal((1 - S.lastGoal) as 0 | 1); L.fx.resetTrail(); goal = -1; } if ((S.phase as string) === 'half') { if (S.next === 'shootout') break; S.nextHalf(); L.fx.resetTrail(); }
    }
  }
  check('yeterince örnek', M.shot > 30 && M.contact > 20, `${M.shot} şut (${M.storm} fırtına, ${M.fine} tam isabet), ${M.pass} pas, ${M.contact} temas`); check('sert şutların izi var, pasların yok', M.wake > M.shot * 0.4 && M.stray < M.pass * 0.12, `şut yüzde ${Math.round((100 * M.wake) / M.shot)}, pas yüzde ${Math.round((100 * M.stray) / M.pass)}`); check('hiçbiri uzamaz, kalınlaşmaz', most <= 3.02 && wide < F.BALL, `en uzun ${r2(most)} m, yarı eni ${(100 * wide).toFixed(1)} cm`); check('temastan sonra eski iz kalmaz', !wrong.length, wrong.slice(0, 3).join('; ')); check('hiçbir iz son temasın gerisine uzanmaz', !behind.length, behind.length ? `${behind.length} kare; ${behind.slice(0, 3).join('; ')}` : ''); check('kareye yük olmaz', spent / frames < 0.1, `ortalama ${((1000 * spent) / frames).toFixed(0)} µs, en çok ${r2(slowest)} ms`);
}

console.log('\n5. GOL ANINDA RESİM');
{
  const src = text('../src/render/post.ts'), app = text('../src/app.ts'), css = text('../src/ui/hud.css'), num = (s: string, re: RegExp) => { const m = s.match(re); if (!m) throw Error('bulunamadı: ' + re); return +m[1]; };
  const G = compile('uniform sampler2D inputBuffer; uniform float aspect; uniform vec4 src; uniform vec2 at;\n' + /const GRADE = [^`]*`([\s\S]*?)`;/.exec(src)![1] + '\nvoid main(){ vec4 o; mainImage(src, at, o); gl_FragColor = o; }'), at = (x: number, y: number, glow: number) => { for (const [k, v] of Object.entries({ src: [0.12, 0.2, 0.08, 1], at: [0.5 + x / 1.78, 0.5 + y], aspect: 1.78, uExpo: 1, uSat: 1.12, uCon: 0.34, uCen: [0.5, 0.5], uGlowC: [1, 1, 1], uGlow: glow })) G.set(k, v); G.set('gl_FragCoord', [400, 300, 0, 1]); G.run(); return G.get('gl_FragColor')[1] as number; };
  const down = num(app, /this\.glow = damp\(this\.glow, 0, (\d+), dt\)/), up = num(app, /damp\(g\.value, this\.glow, (\d+), dt\)/), much = num(app.slice(app.indexOf('  goal(e: Goal)')), /this\.accent\(([\d.]+), tone/); let g = much, v = 0, peak = 0, step = 0, half = 0; for (let i = 0; i < 60; i++) { g = damp(g, 0, down, DT); const n = damp(v, g, up, DT); step = Math.max(step, n - v); v = n; if (v > peak) peak = v; else if (!half && v < peak / 2) half = i * DT; }
  const add = (x: number, y: number) => at(x, y, peak) - at(x, y, 0); check('golde top ve çevresi hiç aydınlanmaz', add(0, 0) === 0 && add(0.2, 0.15) === 0, `kenarda +${r2(add(0.85, 0))}, köşede +${r2(add(0.88, 0.49))}`); check('kenar da patlamaz', add(0.88, 0.49) < 0.32 && step < 0.16 && half < 0.35, `en çok ${r2(peak)}, bir karede en çok +${r2(step)}, yarısı ${r2(half)} sn'de`);
  check('şut ve golde tam ekran parlama kalmadı', (app.match(/this\.flash = 0\.\d/g) ?? []).length === 2 && !/this\.flash = 0\.\d/.test(app.slice(app.indexOf('  goal(e: Goal)'), app.indexOf('  frame = '))));
  { // The big word: the real Hud writes it, hud.css is read as a browser reads it, and the real Show runs through the lines of app.ts, so none of their numbers stands here a second time. How near it gets to his face is up to tools/heroword.ts
    registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) }); (globalThis as any).document = { createElement: () => ({}) }; const { Hud } = await import('../src/ui/hud.ts');
    type Css = Record<string, string>; type Sheet = [sel: string, body: string][]; type Side = 'up' | 'down';
    // ---- hud.css: which rules count in a window of W x H, and what they make of an element. A path leads from .gl to it, every step as its tag and classes: 'div .st .two'
    const LIST = /,(?![^()]*\))/ /* a comma that is not inside brackets */, times = (v: string) => (v.match(/[\d.]+m?s\b/g) ?? []).map((t) => parseFloat(t) * (t.endsWith('ms') ? 0.001 : 1));
    const blocks = (s: string): Sheet => { const L: Sheet = []; for (let i = 0, a = 0; (a = s.indexOf('{', i)) >= 0; ) { let b = a + 1; for (let n = 1; n; b++) { if (b >= s.length) throw Error('hud.css: kapanmayan ayraç'); n += s[b] === '{' ? 1 : s[b] === '}' ? -1 : 0; } L.push([s.slice(i, a).trim(), s.slice(a + 1, b - 1)]); i = b; } return L; };
    const holds = (media: string, W: number, H: number) => media.split(',').some((q) => q.split(' and ').every((p) => { const m = /(min|max)-(width|height|aspect-ratio):([\d.]+)(?:\/([\d.]+))?/.exec(p); if (!m) return false; const is = m[2] === 'width' ? W : m[2] === 'height' ? H : W / H, than = +m[3] / +(m[4] ?? 1); return m[1] === 'min' ? is >= than : is <= than; }));
    const sheet = (W: number, H: number): Sheet => blocks(css.replace(/\/\*[\s\S]*?\*\//g, '')).flatMap(([at, body]): Sheet => (at.startsWith('@media') ? (holds(at, W, H) ? blocks(body) : []) : at[0] === '@' ? [] : [[at, body]])).flatMap(([at, body]) => at.split(LIST).map((sel): Sheet[0] => [sel.trim().replace(/,\s+/g, ','), body]));
    const fits = (part: string, el: string): boolean => { const m = /:(is|not)\(([^()]*)\)/.exec(part); return m ? m[2].split(',').some((x) => fits(x, el)) === (m[1] === 'is') && fits(part.replace(m[0], ''), el) : (part.match(/[.#:]*[\w-]+/g) ?? []).every((k) => el.split(' ').includes(k)); };
    const meets = (sel: string, path: string[]) => { const S = sel.split(/\s*>\s*|\s+/); let i = path.length - 1; if (!fits(S.pop()!, path[i])) return false; while (S.length) { const part = S.pop()!; do i--; while (i >= 0 && !fits(part, path[i])); if (i < 0) return false; } return true; };
    const weight = (sel: string) => { const s = sel.replace(/:(?:is|not)\(([^(),]*)[^()]*\)/g, '$1'), n = (re: RegExp) => (s.match(re) ?? []).length; return n(/#/g) * 1e4 + n(/[.:[]/g) * 100 + n(/(^|[\s>])[a-z]/g); };
    const style = (R: Sheet, path: string[]) => {
      const D: Css = {}; for (const [, body] of R.filter(([sel]) => meets(sel, path)).sort((a, b) => weight(a[0]) - weight(b[0])) /* of two that weigh the same the later one wins */) for (const line of body.split(';')) {
        const i = line.indexOf(':'), key = line.slice(0, Math.max(0, i)).trim(), v = line.slice(i + 1).trim(); if (!key) continue; D[key] = v; if (key === 'animation') { const T = v.split(LIST).map(times); D['animation-duration'] = T.map(([d = 0]) => d + 's').join(); D['animation-delay'] = T.map(([, d = 0]) => d + 's').join(); }
      }
      return D;
    };
    /** a length in pixels, % = of `whole`. It knows numbers with these units, + - * /, brackets, calc, min and max; anything else turns into NaN or is left over, and that is an error */
    const px = (D: Css, key: string, W: number, H: number, whole = H): number => {
      let v = D[key] ?? '', i = 0; for (let j = 0; j < 4; j++) v = v.replace(/var\((--[\w-]+)\)/g, (_, k) => `(${D[k]})`); const unit: Record<string, number> = { vh: H / 100, vw: W / 100, '%': whole / 100, px: 1, '': 1 }, pick: Record<string, typeof Math.min> = { 'min(': Math.min, 'max(': Math.max };
      const T: string[] = v.match(/[\d.]+(?:[a-z]+|%)?|[a-z]*\(|\S/g) ?? [];
      const sum = (): number => { let n = product(); while (T[i] === '+' || T[i] === '-') n = T[i++] === '+' ? n + product() : n - product(); return n; };
      const product = (): number => { let n = value(); while (T[i] === '*' || T[i] === '/') n = T[i++] === '*' ? n * value() : n / value(); return n; };
      const value = (): number => {
        const t = T[i++] ?? '', m = /^([\d.]+)(\D*)$/.exec(t); if (m) return +m[1] * unit[m[2]]; if (t === '-') return -value(); if (!pick[t] && t !== '(' && t !== 'calc(') return NaN;
        const L = [sum()]; while (pick[t] && T[i] === ',') { i++; L.push(sum()); } return T[i++] !== ')' ? NaN : pick[t] ? pick[t](...L) : L[0];
      };
      const n = sum(); if (i !== T.length || !Number.isFinite(n)) throw Error(`hud.css: ${key} okunamadı: ${D[key]}`); return n;
    };
    // ---- what Hud puts on the page: the classes of .gl, its numbers, and when every letter sets off
    const el = (c: string) => 'div ' + c.trim().split(/\s+/).map((x) => '.' + x).join(' '), WORD = el('w an'), NAME = [el('by'), el('an')], STRIPES = [el('st'), el('st two')];
    const gl: any = { style: { setProperty: (k: string, v: string) => { gl.vars[k] = v; } }, classList: { add: (c: string) => { gl.className += ' ' + c; }, contains: (c: string) => gl.className.split(' ').includes(c) } }, hud: any = { gl, clearBanner() {} };
    const write = (word: string, side: Side) => { gl.vars = {}; Hud.prototype.goal.call(hud, word, 'RÜZGAR', "45'", '#c5081c', '#ffc531', side); const sets = [...(gl.innerHTML as string).matchAll(/<span style="animation-delay:([\d.]+)s/g)].map((m) => +m[1]); if (sets.length !== [...word].length) throw Error('harfler bulunamadı: ' + word); return { root: el(gl.className), vars: gl.vars as Css, sets }; };
    const T = (['tr', 'en'] as const).map((l) => words(l)), CALLS = T.flatMap((t) => [t.goal, t.screamer]), OWN = T.map((t) => t.own), SIDES: Side[] = ['up', 'down'];

    // ---- where it stands, in hundredths of the height on the middle line of the picture. A capital of Anton is 0.87 em high and about half an em wide, the dot of an İ stands 0.2 em over it, and the line with the name is 1.75 em with its padding
    const stand = (W: number, H: number, R: Sheet, side: Side, word: string) => {
      const { root, vars, sets } = write(word, side), all = { ...style(R, [root]), ...vars }, get = (...path: string[]): Css => ({ ...all, ...style(R, [root, ...path]) }), w = get(WORD), by = get(NAME[0]), S = STRIPES.map((s) => get(s)), size = px(w, 'font-size', W, H), mid = px(w, 'top', W, H), name = px(by, 'top', W, H), font = px(get(...NAME), 'font-size', W, H), right = px(w, 'right', W, H, W);
      const top = Math.min(mid - (/[İÖÜ]/.test(word) ? 0.68 : 0.44) * size, ...S.map((s) => px(s, 'top', W, H))), foot = Math.max(mid + 0.44 * size, ...S.map((s) => px(s, 'top', W, H) + px(s, 'height', W, H))), beside = right + px(by, 'left', W, H, W) >= W - 1 /* the word ends where the name begins */;
      return { at: `${word} ${W}x${H} ${side}`, side, size, reads: size >= 24 && font >= 12 && sets.length * 0.5 * size <= W - right + 1 && (beside || name > foot), top: (100 * top) / H, foot: (100 * foot) / H, end: (100 * (beside ? foot : name + 1.75 * font)) / H };
    };
    const PAGES = [[1920, 1080], [2560, 1080], [1024, 768], [667, 375], [375, 667]].map(([W, H]) => { const R = sheet(W, H); return SIDES.flatMap((side) => [...CALLS, ...OWN].map((word) => stand(W, H, R, side, word))); }), ALL = PAGES.flat(), names = (L: typeof ALL) => L.slice(0, 3).map((b) => b.at).join(', ');
    const small = ALL.filter((b) => !b.reads), off = ALL.filter((b) => b.top < 5 || b.end > 95), free = Math.min(...PAGES.map((L) => Math.min(...L.filter((b) => b.side === 'down').map((b) => b.top)) - Math.max(...L.filter((b) => b.side === 'up').map((b) => b.foot))));
    check('gol yazısı her pencerede okunur: harfler büyük, satıra sığar, isim üstüne binmez', !small.length, names(small) || `${PAGES.length} pencere, iki dil, en küçük harf ${Math.round(Math.min(...ALL.map((b) => b.size)))} px`);
    check('altta ya da üstte ekranın içinde durur, ortası golcüye kalır', !off.length && free > 40, names(off) || `üstte ${Math.round(Math.min(...ALL.filter((b) => b.side === 'up').map((b) => b.top)))}'den başlar, altta ${Math.round(Math.max(...ALL.map((b) => b.end)))}'de biter, arası en az yüzde ${r2(free)}`);

    // ---- and when: every cue of the real Show does what its line in app.ts says, in that order: another picture, the word, its way out, the wipe
    const method = (head: string) => { const a = app.indexOf('  ' + head), n = app.slice(a).search(/\r?\n  \}/); if (a < 0 || n < 0) throw Error('bulunamadı: ' + head); return app.slice(a, a + n); }, goal = method('goal(e: Goal) {'), order = method('sequence(dt: number) {'), puts = /const word = \(\) => \{[\s\S]*?\r?\n    \};/.exec(goal)?.[0] ?? '', rest = goal.replace(puts, '');
    const does = (c: Cue) => (c ? [...(new RegExp(`case '${c}':([\\s\\S]*?)(?=case '|$)`).exec(order)?.[1] ?? '').matchAll(/D\.cut\('(\w+)'\)|q\.(word)\(\)|hud\.(goalOff)\(\)|this\.(cover)\(/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4]) : []);
    const B = [false, true], told = B.flatMap((big) => B.flatMap((own) => B.flatMap((replay) => B.map((cinema) => {
      const show = new Show(big, own, { replay, cinema }); let shot = 'net', over = '', on = 0, leaves = 0, next = 0;
      for (let t = DT; t < 15 && !next; t += DT) for (const a of does(show.step(DT))) { if (a === 'word') { on = t; over = shot; } else if (a === 'goalOff') leaves ||= on && t; else { shot = a; if (on) next = t; } } return { own, over, on, leaves, next };
    })))), bare = Math.min(...told.map((q) => q.on));
    check('ağ kamerasında yazı yok, top ve kaleci açıkta', /hud\.goal\(/.test(puts) && /D\.cut\('net'\)/.test(rest) && !/hud\.(goal|banner|pop|cutin)\(|\bword\(\)/.test(rest) && bare > 1, `en az ${r2(bare)} sn`); check('yazı golcünün resmiyle birlikte gelir', told.every((q) => q.over === 'hero'), `${told.length} tür gösteri`);
    const HD = sheet(1920, 1080), /** seconds until stripes, letters and name are all in their place */ lands = (word: string, side: Side) => { const { root, sets } = write(word, side), move = (...path: string[]) => style(HD, [root, ...path]); return Math.max(Math.max(...sets) + times(move(WORD, 'span')['animation-duration'])[0] /* the first one brings it in, the second only lets it swing */, ...[[STRIPES[0]], [STRIPES[1]], NAME].map((path) => { const D = move(...path); return times(D['animation-duration'])[0] + times(D['animation-delay'])[0]; })); };
    const slow = (L: string[]) => Math.max(...L.flatMap((word) => SIDES.map((side) => lands(word, side)))), LAND = { own: slow(OWN), call: slow(CALLS) }, still = Math.min(...told.map((q) => q.leaves - q.on - (q.own ? LAND.own : LAND.call))); check('yerine oturduktan sonra okunacak kadar durur', still > 0.5, `en geç ${r2(Math.max(LAND.own, LAND.call))} sn'de oturur, sonra en az ${r2(still)} sn durur`);
    const outs = SIDES.map((side) => style(HD, [el(`gl ${side} out`)])), out = Math.max(...outs.flatMap((D) => D.transition.split(LIST).map((t) => times(t).reduce((a, x) => a + x, 0)))), spare = Math.min(...told.map((q) => q.next - q.leaves)), wait = globalThis.setTimeout; let kept = 0;
    write(CALLS[0], 'down'); (globalThis as any).setTimeout = (f: () => void, ms: number) => { kept = ms / 1000; f(); }; Hud.prototype.goalOff.call(hud); globalThis.setTimeout = wait;
    check('sonraki resimden önce tamamen gider', outs.every((D) => D.opacity === '0') && out > 0 && spare > out - 1.5 * DT && kept >= out && !gl.innerHTML && gl.className === 'gl off', `çıkışı ${r2(out)} sn, sonraki resme en az ${r2(spare)} sn, sayfadan ${r2(kept)} sn'de silinir`);
  }
}
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
