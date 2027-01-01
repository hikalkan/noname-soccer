// node tools/legsave.ts - the boot a keeper sends out beside him (gk_leg), on the real skeleton: is it at the ball, does his knee fold the way a knee does, and do his toes keep off his shin?
// The scenes are the first 420 of part 3 of scramble.ts, with the same dice: the saves it lists with that clip are found here again, picture by picture, and where the ball meets him is told as he sees it too, not only along the pitch.
// It knows nothing of the code it measures, so it runs on an older body.ts just as well. Every limit is written down here on purpose; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, IDLE = newInput(), hyp = Math.hypot, W: any = globalThis; let R = new Rng(5), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(56)} ${note}`); }, top = (a: number[]) => Math.max(-999, ...a), least = (a: number[]) => Math.min(999, ...a);
/** m of air between boot and ball, degrees his knee may be past the stretch, degrees between boot and shin at the contact, and seconds after it in which the leg still belongs to the save */
const MOST = { AIR: 0.06, PAST: -1, ANKLE: 45, AFTER: 0.2 };

// the real Actors with real bones, as in scramble.ts; only skin and canvas are left out
const V3 = THREE.Vector3, CAM = new THREE.PerspectiveCamera(), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts');

type V = [number, number, number];
const less = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** from a point to a chain of points */
const gap = (p: V, L: V[]) => { let m = 9; for (let i = 0; i + 1 < L.length; i++) { const u = less(L[i + 1], L[i]), w = less(p, L[i]), t = Math.max(0, Math.min(1, (w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2 || 1))); m = Math.min(m, hyp(w[0] - u[0] * t, w[1] - u[1] * t, w[2] - u[2] * t)); } return m; };
/** one leg in one picture: air to the ball, how far the knee is bent (less than 0 = past the stretch), and how far the boot is turned from where it sits on the shin, degrees */
interface Leg { air: number; knee: number; ankle: number }
/** `t` = seconds since the moment of contact */
interface Pic { t: number; L: Leg; R: Leg }
/** every step is a picture, drawn at the end of it */
class Eye {
  A: any; g: Pl; n = 0; pics: Pic[] = [];
  constructor(s: Sim, g: Pl) { this.g = g; this.A = new Actors(s, TEAM, TEAM); this.A.sync(true); }
  draw() {
    const A = this.A, a = A.a[this.g.id], G: Rig = a.view.rig, I = G.idx; A.update(DT, 1, CAM, ++this.n * DT, 900); const B = A.ball, b: V = [B.x, B.y, B.z], at = (n: string, x = 0, y = 0, z = 0): V => { const v = A.joint(a, I[n], new V3(), x, y, z); return [v.x, v.y, v.z]; };
    const leg = (q: string): Leg => {
      const k = G.list[I['shin' + q]].quaternion, f = G.list[I['foot' + q]].quaternion, bent = 2 * Math.atan2(k.x, k.w);
      return { air: gap(b, [at('foot' + q, 0, -0.045, -0.045), at('foot' + q, 0, -0.02, 0.03), at('toe' + q, 0, 0.012, 0), at('toe' + q, 0, 0.01, 0.065)]) - 0.05 - F.BALL, knee: Math.atan2(Math.sin(bent), Math.cos(bent)) * DEG, ankle: 2 * Math.acos(Math.min(1, Math.abs(f.w))) * DEG };
    };
    const s = this.g.state === 'dive' ? this.g.save : null; this.pics.push({ t: s ? this.g.t - s.hit : -9, L: leg('L'), R: leg('R') });
  }
}
/** one step and its picture: has he saved it? */
function step(s: Sim, g: Pl, eye: Eye) { eye.A.prev(); s.step(DT, IDLE); eye.draw(); const met = s.events.some((e) => e.e === 'save' && e.gk === g); s.events.length = 0; return met; }

interface Saved { n: number; clip: string; y: number; hit: number; pace: number; /** beside him and ahead of him, as he looks, and ahead along the pitch, m */ side: number; ahead: number; pitch: number; at: Leg; way: { t: number; leg: Leg }[] }
const all: Saved[] = []; let turned = 0; R = new Rng(41);
for (let n = 0; n < 420; n++) {
  const c = { from: [R.range(3, 8), R.range(-4, 4)], to: [R.range(0.15, 1.7), R.range(-2, 2)], v: R.range(18, 30), out: R.range(1, 2.5), off: R.range(-0.3, 0.3), react: R.range(0.09, 0.17) };
  // nobody on the pitch but one keeper and one man who shoots; first he stands there as in a match, then it is struck
  const t = (n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.95, seed: 3000 + n, human: false }, [0.8, 0.8]), g = s.gk(t), by = s.mates((1 - t) as 0 | 1)[9], d = s.dir[t], [fx, fz] = c.from, far = hyp(fx, fz), o = Math.min(c.out, far * 0.5), b = s.ball;
  for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1; s.events.length = 0; Object.assign(g, { x: d * ((fx / far) * o - F.HX), z: (fz / far) * o + c.off, face: (Math.PI / 2) * d });
  const eye = new Eye(s, g), { x, z, face } = g; s.tick = 4; for (let i = 0; i < 25; i++) { Object.assign(by, { x: d * (35 - F.HX), z: 20, vx: 0, vz: 0 }); s.putBall(d * (22 - F.HX), fz); step(s, g, eye); Object.assign(g, { x, z, face, vx: 0, vz: 0 }); }
  Object.assign(by, { x: d * (fx + 0.5 - F.HX), z: fz, cool: 2 }); s.putBall(d * (fx - F.HX), fz); (s as any).launch(-d * F.HX, c.to[0], c.to[1], hyp(fx, c.to[1] - fz) / c.v);
  Object.assign(b, { last: by, lastTeam: by.team, shot: { by, t: 0, on: false, fine: false, dist: far, pen: false } }); s.lastShot = { by, t: s.now }; s.sinceKick = 0; s.turnedAt = s.now; g.react = c.react; const from = eye.pics.length;
  for (let i = 0; i < 50 && s.phase === 'play'; i++) {
    const pace = hyp(b.vx, b.vy, b.vz); if (!step(s, g, eye)) continue; const v = g.save!, clip = g.clip, beside = /^gk_leg(_M)?$/.test(clip), dx = v.x - g.x, dz = v.z - g.z, sf = Math.sin(g.face), cf = Math.cos(g.face), q = clip.endsWith('_M') ? 'R' : 'L', at = eye.pics.at(-1)![q]; for (let j = 0; j < 24 && s.phase === 'play'; j++) step(s, g, eye); if (!beside) break;
    if (q === 'R') turned++; all.push({ n, clip, y: v.y, hit: v.hit, pace, side: (dx * cf - dz * sf) * (q === 'R' ? -1 : 1), ahead: dx * sf + dz * cf, pitch: dx * d, at, way: eye.pics.slice(from).filter((p) => p.t > -9 && p.t < MOST.AFTER).map((p) => ({ t: p.t, leg: p[q] })) }); break;
  }
}

const cm = (x: number) => (x * 100).toFixed(1).padStart(6), m = (x: number) => x.toFixed(2).padStart(6), deg = (x: number) => x.toFixed(0).padStart(5), low = (a: Saved) => least(a.way.map((p) => p.leg.knee)), wide = [...all].sort((x, y) => y.at.air - x.at.air);
console.log(`gk_leg: ${all.length} kurtarış (${all.length - turned} sol, ${turned} sağ ayak)\n  sahne  yüksek  yanda   önde  (sahaya göre)   süre   m/s | boşluk cm  diz  en az diz  bilek`);
for (const a of wide) console.log(`  ${String(a.n).padStart(5)}  ${m(a.y)} ${m(a.side)} ${m(a.ahead)}  ${m(a.pitch)}       ${m(a.hit)}  ${deg(a.pace)} |  ${cm(a.at.air)}   ${deg(a.at.knee)}  ${deg(low(a))}     ${deg(a.at.ankle)}`);
for (const a of wide.slice(0, 2)) { console.log(`\n  sahne ${a.n}, ${a.clip}, kare kare: temastan beri ms, boşluk cm, diz, bilek`); for (const p of a.way) console.log(`    ${deg(p.t * 1000)}  ${cm(p.leg.air)}  ${deg(p.leg.knee)}  ${deg(p.leg.ankle)}`); }
console.log(); ok('yeterince örnek, iki ayakla da', all.length >= 10 && turned > 0 && turned < all.length, `${all.length}`);
ok('temasta krampon toptadır', top(all.map((a) => a.at.air)) < MOST.AIR, `en açık ${cm(top(all.map((a) => a.at.air)))} cm`);
ok('diz hiçbir karede ters katlanmaz', least(all.map(low)) > MOST.PAST, `en az ${deg(least(all.map(low)))}°, ters katlanan ${all.filter((a) => low(a) <= MOST.PAST).length}/${all.length}`);
ok('temasta burun baldıra dayanmaz', top(all.map((a) => a.at.ankle)) < MOST.ANKLE, `bilek en çok ${deg(top(all.map((a) => a.at.ankle)))}°`);
console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
