// node --experimental-transform-types tools/skidcheck.ts - the leading leg of an ordinary slide, step by step on the real skeleton: how far its ankle is from where the simulation has the boot (AHEAD and BESIDE in src/game/rescue.ts)
// Both legs and both ways of getting up. As long as a ball can still meet that boot (RESCUE.OUT) it has to be there; afterwards it comes back under him. tools/rise.ts judges how he gets up from there
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { RESCUE } from '../src/game/rescue.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { fallen } from '../src/player/clips.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, dice = new Rng(9); Math.random = () => dice.next();
// the real Actors with real bones, as in tools/rescue.ts
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

/** one step of a slide: m from ankle to the place of the boot, ahead of it (-: behind) and further out, how high ankle and hips are */
interface Step { t: number; off: number; ahead: number; out: number; ankle: number; hips: number }
/** `who` = his number: it decides which way he gets up */
function slide(clip: 'slide' | 'slide_M', who: number): Step[] {
  const s = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: false }), p = s.ps[who], L = clip === 'slide' ? 1 : -1; s.setPhase('play'); s.set = null; for (const q of s.ps) q.off = q !== p; s.putBall(0, 20); Object.assign(p, { x: 0, z: 0, vx: 0, vz: 7, face: 0 });
  const A: any = new Actors(s, TEAM, TEAM), a = A.a[who], G: Rig = a.view.rig, v = new V3(); A.sync(true); s.setState(p, 'slide', clip); p.vz = 9; p.slideHit = true;
  return Array.from({ length: 66 }, (_, i) => { A.prev(); s.step(DT, newInput()); A.update(DT, 1, CAM, i * DT, 900); A.joint(a, G.idx[L > 0 ? 'footR' : 'footL'], v); const ahead = v.z - p.z - RESCUE.AHEAD, out = -L * (v.x - p.x) - RESCUE.BESIDE, ankle = v.y; return { t: (i + 1) * DT, off: Math.hypot(ahead, out), ahead, out, ankle, hips: A.joint(a, 0, v).y }; });
}

/** the same limits as in tools/rescue.ts: m, and s from which on his leg is out */
const MOST = 0.17, FROM = 0.1, cm = (x: number) => (100 * x).toFixed(0).padStart(4); let bad = 0;
const films = [4, 6].flatMap((who) => (['slide', 'slide_M'] as const).map((clip) => ({ name: fallen(clip, who)!.name, S: slide(clip, who) })));
console.log('Kayan ayak bileği, olması gereken yere göre cm: sapma (ileri, dışa), bilek/kalça yüksekliği\n     s' + films.map((f) => f.name.padStart(28)).join(''));
for (let i = 2; i < 66; i += 3) console.log(films[0].S[i].t.toFixed(2).padStart(6) + films.map(({ S: { [i]: q } }) => `${cm(q.off)} (${cm(q.ahead)},${cm(q.out)}) ${cm(q.ankle)}/${cm(q.hips)}`.padStart(28)).join(''));
for (const { name, S } of films) {
  const w = S.filter((q) => q.t > FROM - 1e-6 && q.t < RESCUE.OUT + 1e-6).reduce((a, b) => (b.off > a.off ? b : a)), left = S.find((q) => q.t > FROM && q.off > MOST), ok = w.off < MOST; if (!ok) bad++;
  console.log(`${ok ? '  tamam' : '✗ HATA '}  ${name}: ${RESCUE.OUT} s'ye kadar en çok ${cm(w.off).trim()} cm (${w.t.toFixed(2)}. s), bacak ${left ? left.t.toFixed(2) + '. s' : 'hiç'} çekiliyor`);
}
for (const [a, b] of [[films[0], films[1]], [films[2], films[3]]]) { const d = Math.max(...a.S.map((q, i) => Math.abs(q.off - b.S[i].off))), ok = d < 0.02; if (!ok) bad++; console.log(`${ok ? '  tamam' : '✗ HATA '}  ${a.name} ve ${b.name} aynı: en çok ${(100 * d).toFixed(1)} cm fark`); }
console.log(bad ? `\n${bad} HATA` : '\nHepsi tamam'); process.exitCode = bad ? 1 : 0;
