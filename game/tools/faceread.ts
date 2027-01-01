// node --experimental-transform-types tools/faceread.ts [maç] - yüzler okunuyor mu, gözler doğru yerde mi: ağız köşeleri dinlenirken sarkıyor mu, duygular birbirinden ayrılıyor ve zamanla gelişiyor mu; oynanan maçlarda ve gol sonrasında göz baştan önce mi gider, baş dönerken hedefte kalır mı, köşede takılır mı, duran topta kime bakılır
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { DEG, hypot, Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { openers, Party } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input } from '../src/game/types.ts';
import { AT, CHANNELS, Face, type Mood, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';
import { HEAD, persona } from '../src/player/visage.ts';
import { compile } from './glsl.ts';

const DT = 1 / 60, MATCHES = +(process.argv[2] ?? 3), G = globalThis as any, V3 = THREE.Vector3; type V = THREE.Vector3;
let bad = 0; const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const at = (a: number[], k: number) => [...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * k)] ?? 0, mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1), pc = (n: number, of: number) => (100 * n) / (of || 1), f1 = (x: number) => x.toFixed(1);
let dice = new Rng(1); Math.random = () => dice.next();

// ------------------------------------------------------------------ 1. the mouth, through the very shader that draws it
console.log('\n1. DİNLENEN AĞIZ');
const sh = compile(`${HEAD.VERT}\nvoid main() { gl_Position = vec4(headWarp(vec3(0.), 0.), 1.); }`, {}, 'vertex'), warp = sh.fn('headWarp'), own = (n: number, k: number) => { const x = Math.sin(n * 12.9898 + k * 78.233 + 4.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
/** everybody has a mouth of his own */
const MEN = Array.from({ length: 24 }, (_, i) => persona({ skin: i % 6, beard: 0, num: i + 1, face: [own(i, 1), own(i, 2), own(i, 3), own(i, 4)] }));
/** mm the corners of his mouth are below the middle of his lips, and how wide it is */
function mouth(man: Record<string, THREE.IUniform>, ch: ArrayLike<number>) {
  sh.set('uBuild', (man.uBuild.value as THREE.Vector4[]).map((v) => v.toArray())); ['uMouth', 'uBrows', 'uLids', 'uMood'].forEach((n, i) => sh.set(n, [0, 1, 2, 3].map((k) => ch[i * 4 + k]))); sh.run();
  const spot = (x: number, z: number, h: number) => { const y = -0.0702 - 0.0228 * (z + 0.004) + h, p = [x, y + 1.705, z + 0.004], w = warp(p, 0); return [p[0] + w[0], p[1] + w[1]]; }, both = (x: number, z: number, h: number) => { const a = spot(x, z, h), b = spot(x, z, -h); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  const m = both(0, 0.092, 0.002), l = both(0.0262, 0.076, 0.0012), r = both(-0.0262, 0.076, 0.0012); return { sag: (m[1] - (l[1] + r[1]) / 2) * 1000, wide: (l[0] - r[0]) * 1000 };
}
const live = (i: number, mood: Mood, s: number, tired = 0.3) => { const f = new Face(i / 24); for (let k = 0; k < s * 60; k++) f.update(DT, mood, tired, 0, 0); return f; };
{
  const read = (mood: Mood) => MEN.flatMap((m, i) => [3, 7, 11, 15].map((s) => mouth(m, live(i, mood, s).ch))), show = (a: ReturnType<typeof read>) => `köşeler ortadan ${f1(mean(a.map((q) => q.sag)))} mm aşağıda, en çok ${f1(Math.max(...a.map((q) => q.sag)))}; genişlik ${f1(mean(a.map((q) => q.wide)))} mm`;
  const calm = read('calm'), run = read('run'), sad = read('sad'); console.log(`  sakin: ${show(calm)}\n  koşarken: ${show(run)}\n  bakarken: ${show(read('stare'))}\n  üzgün: ${show(sad)}`); const low = (a: ReturnType<typeof read>) => pc(a.filter((q) => q.sag > 2).length, a.length);
  check('dinlenen ağız sarkmaz', mean(calm.map((q) => q.sag)) < 1 && low(calm) < 5, `2 mm'den çok sarkan yüzde ${low(calm).toFixed(0)}`); check('koşan ağız sarkmaz', mean(run.map((q) => q.sag)) < 1.2, `yüzde ${low(run).toFixed(0)}`); check('üzgün ağız sakin olandan ayrılır', mean(sad.map((q) => q.sag)) - mean(calm.map((q) => q.sag)) > 3, `fark ${f1(mean(sad.map((q) => q.sag)) - mean(calm.map((q) => q.sag)))} mm`);
}

// ------------------------------------------------------------------ 2. what a face says, and how it goes on
console.log('\n2. DUYGULAR');
{
  const MOODS: Mood[] = ['joy', 'sad', 'angry', 'shock', 'pain', 'calm'], TIMES = [0.35, 0.7, 1.2, 2, 3, 4.5], skip = new Set<number>([AT.gx, AT.gy, AT.blood, AT.cross]), far = (a: ArrayLike<number>, b: ArrayLike<number>) => { let s = 0; for (let i = 0; i < CHANNELS.length; i++) if (!skip.has(i)) s += Math.abs(a[i] - b[i]) * (i === AT.lid || i === AT.low ? 3 : 1); return s; };
  const S = MOODS.flatMap((mood) => Array.from({ length: 24 }, (_, i) => { const f = new Face(i / 24), o: { mood: Mood; i: number; t: number; ch: Float32Array }[] = []; for (let k = 0; k < 90; k++) f.update(DT, 'calm', 0.3, 0, 0); for (let k = 1; k <= 270; k++) { f.update(DT, mood, 0.4, 0, 0); if (TIMES.some((t) => Math.round(t * 60) === k)) { const ch = Float32Array.from(f.ch); ch[AT.lid] = (f as any).raw[AT.lid]; ch[AT.low] = (f as any).raw[AT.low]; /* not the blink of that moment */ o.push({ mood, i, t: k / 60, ch }); } } return o; }).flat());
  /** a stranger's face: whose is most like it? */
  const right = (q: (typeof S)[number]) => { let best = 9e9, m = ''; for (const o of S) if (o.i !== q.i) { const d = far(o.ch, q.ch); if (d < best) { best = d; m = o.mood; } } return m === q.mood; }, told = MOODS.map((m) => { const L = S.filter((q) => q.mood === m); return [m, pc(L.filter(right).length, L.length)] as const; });
  const middle = (m: Mood, t: number) => { const L = S.filter((q) => q.mood === m && Math.abs(q.t - t) < 0.02); return CHANNELS.map((_, c) => mean(L.map((q) => q.ch[c]))); }, grown = MOODS.slice(0, 5).map((m) => [m, far(middle(m, 0.35), middle(m, 3))] as const);
  check('yüzler başka adamlarda da aynı duygu diye okunur', told.every(([, x]) => x > 85), told.map(([m, x]) => `${m} %${x.toFixed(0)}`).join(', ')); check('duygu zamanla gelişir, ilk anla üçüncü saniye bir değildir', grown.every(([, d]) => d > 0.9), grown.map(([m, d]) => `${m} ${d.toFixed(2)}`).join(', '));
}

// ------------------------------------------------------------------ 3. whole matches with real bones, without skin and canvas, as in heroface.ts
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };

/** what one pair of eyes has done so far. `t` = seconds since the thing he looks at has changed, `from`, `ex`, `ey` = where his nose and his eyes were then, `eye` and `head` = when each of the two set off for it, `edge` = seconds his eyes have been in their corner */
interface Eyes { to: V; nose: V; gx: number; gy: number; t: number; from: V; ex: number; ey: number; eye: number; head: number; edge: number }
const T = { n: 0, lead: [] as number[], first: 0, miss: [] as number[], swing: [] as number[], stuck: 0, friend: [] as number[], still: 0, ball: 0, face: 0, ref: 0, step: [] as number[] }, dir = (gx: number, gy: number) => new V3(gx, gy, 1).normalize(), deg = (a: V, b: V) => a.angleTo(b) / DEG;
function look(A: any, S: Sim, i: number, mood: Mood, dt: number, E: (Eyes | undefined)[], cut: boolean) {
  const a = A.a[i], h = a.view.rig.idx.head, q = a.view.rig.wq[h].clone().premultiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), a.view.root.rotation.y)), eye = A.joint(a, h, new V3(), 0, 0.11, 0.07) as V, C = A.cue.look as V, to = C.clone().sub(eye), dist = to.length(); if (dt <= 0 || !a.view.root.visible || dist < 0.05) { E[i] = undefined; return; }
  to.divideScalar(dist); const ch = A.faces[i].ch, gx = ch[AT.gx], gy = ch[AT.gy], nose = new V3(0, 0, 1).applyQuaternion(q), gaze = dir(gx, gy).applyQuaternion(q), local = to.clone().applyQuaternion(q.clone().invert()), was = E[i]; if (!was || cut) { E[i] = { to, nose, gx, gy, t: 9, from: nose, ex: gx, ey: gy, eye: 0, head: 0, edge: 0 }; return; }
  const away = mood === 'sad' || mood === 'pain', o = was, turned = deg(nose, o.nose) / dt; T.n++; T.step.push(turned); if (deg(to, o.to) > 15) { o.t = 0; o.eye = o.head = 0; o.from = o.nose; o.ex = o.gx; o.ey = o.gy; } else o.t += dt;
  if (o.t < 0.6 && !(o.eye && o.head)) { if (!o.eye && deg(dir(gx, gy), dir(o.ex, o.ey)) > 4) o.eye = o.t + dt; if (!o.head && deg(nose, o.from) > 4) o.head = o.t + dt; if (o.eye && o.head) { T.lead.push(o.head - o.eye); if (o.eye <= o.head) T.first++; } }
  const near = local.z > 0 && Math.abs(local.x / local.z) < 0.34 && Math.abs(local.y / local.z) < 0.22;
  if (near && !away && !(o.t < 0.25)) { const e = deg(gaze, to); T.miss.push(e); if (turned > 60) T.swing.push(e); }
  o.edge = Math.abs(gx) > 0.385 ? o.edge + dt : 0; if (o.edge > 0.7) T.stuck++; const w = A.party?.wits(i); if (w?.to && near && !away && dist < 2.5) T.friend.push(deg(gaze, to));
  if (i < 22 && S.phase === 'dead') { T.still++; if (C.distanceTo(A.ball) < 0.4) T.ball++; if (hypot(C.x - S.refs[0].x, C.z - S.refs[0].z) < 0.6) T.ref++; else if (S.ps.some((p) => p.id !== i && hypot(C.x - p.x, C.z - p.z) < 0.6)) T.face++; }
  o.to = to; o.nose = nose; o.gx = gx; o.gy = gy;
}
function match(g: number) {
  dice = new Rng(4100 + g); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), A = new Actors(S, TEAM, TEAM) as any, I = newInput(), game = (G.__game = { S, ctl: {} as { bot?: (I: Input) => void } }), CAM = new THREE.PerspectiveCamera(), E: (Eyes | undefined)[] = []; let cut = true, goals = 0;
  (0, eval)(BOT); S.setPhase('kickoff'); A.sync(true); const face = A.face; A.face = function (i: number, m: Mood, tired: number, dt: number) { face.call(this, i, m, tired, dt); look(this, S, i, m, dt, E, cut); }; const draw = (t: number) => { A.update(DT, 1, CAM, t, 900); cut = false; }; let phase = S.phase;
  for (let t = 0; t < 60 * 400 && S.phase !== 'full' && !S.so; t++) {
    A.prev(); game.ctl.bot!(I); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; const e = S.events.find((e) => e.e === 'goal'); S.events.length = 0; if (S.phase !== phase) { if (S.phase === 'setpiece' || S.phase === 'kickoff') { A.sync(true); cut = true; } phase = S.phase; } draw(t * DT);
    if (e?.e === 'goal') {
      goals++; const by = e.own ? S.mates(e.team)[9] : e.by, pal = S.mates(e.team).filter((p) => p !== by && p.idx).sort((a, b) => hypot(a.x - by.x, a.z - by.z) - hypot(b.x - by.x, b.z - by.z))[0], party = (A.party = new Party(S, by, e.team, Math.sign(S.ball.x), S.rng.pick(openers('lead', true, by.idx >= 9)), '', { pal, mood: 'lead', unlucky: null }));
      for (let i = 0; i < 6 * 60; i++) { A.prev(); party.step(DT); S.step(DT, newInput()); S.events.length = 0; draw((t + i) * DT); } A.party = null; S.afterGoal((1 - e.team) as 0 | 1); A.sync(true); cut = true; phase = S.phase;
    }
    if (S.phase === 'half') { if (S.next === 'shootout') break; S.nextHalf(); A.sync(true); cut = true; phase = S.phase; }
  }
  return goals;
}
console.log('\n3. BAKIŞ'); let goals = 0; for (let g = 0; g < MATCHES; g++) goals += match(g); console.log(`  ${MATCHES} maç, ${goals} gol, ${T.n} bakış karesi, ${T.lead.length} hedef değişimi`);
check('önce göz gider, baş arkasından gelir', pc(T.first, T.lead.length) > 85 && at(T.lead, 0.5) >= 0.03, `göz önde yüzde ${pc(T.first, T.lead.length).toFixed(0)}, ortanca ${(1000 * at(T.lead, 0.5)).toFixed(0)} ms`);
check('erişebildiği hedefin üstünde durur', at(T.miss, 0.5) < 2 && at(T.miss, 0.95) < 6, `ortanca ${f1(at(T.miss, 0.5))}°, yüzde 95'i ${f1(at(T.miss, 0.95))}°`); check('baş dönerken de hedefte kalır', at(T.swing, 0.5) < 2.5 && at(T.swing, 0.95) < 9, `ortanca ${f1(at(T.swing, 0.5))}°, yüzde 95'i ${f1(at(T.swing, 0.95))}°, ${T.swing.length} kare`);
check('göz köşesinde takılı kalmaz', pc(T.stuck, T.n) < 2, `karelerin yüzde ${f1(pc(T.stuck, T.n))}'inde 0,7 sn'den uzun`); check('gol sevincinde yanındakinin yüzüne bakar', T.friend.length > 100 && at(T.friend, 0.5) < 3, `ortanca ${f1(at(T.friend, 0.5))}°, ${T.friend.length} kare`);
check('duran topta herkes topa çakılı değildir', pc(T.ball, T.still) < 60 && pc(T.ref, T.still) > 5, `topa yüzde ${pc(T.ball, T.still).toFixed(0)}, hakeme ${pc(T.ref, T.still).toFixed(0)}, bir oyuncuya ${pc(T.face, T.still).toFixed(0)}`); console.log(`  baş hızı: ortanca ${f1(at(T.step, 0.5))}, binde 999'u ${f1(at(T.step, 0.999))} °/sn`);
console.log(bad ? `\n${bad} HATA` : '\nhepsi doğru'); if (bad) process.exitCode = 1;
