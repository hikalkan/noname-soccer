// node --experimental-transform-types tools/neckcheck.ts - how fast heads turn in more matches than tools/stride.ts plays, and whether one jumps from one picture to the next. The real Actors with real bones,
// without a browser. The limits on speed are those of stride.ts. The number before the arrow is the worst of the first six matches before the neck got its own momentum. The exit code is 1 when a limit is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, share = (a: number[], over: number) => (100 * a.filter((x) => x > over).length) / a.length;
let R = new Rng(7), bad = 0; Math.random = () => R.next(); const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(52)} ${note}`); };

// the real Actors with real bones; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, ch, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; W.window = W;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera(), BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');

/** degrees a second heads of men on their feet turn, and by how much that changes from one step to the next. `worst` = where to look for the fastest one */
interface Turns { spin: number[]; kick: number[]; worst: string }
/** the match `m` of stride.ts with another seed, drawn `parts` times a step */
function match(m: number, seed: number, parts = 1): Turns {
  R = new Rng(12345 + m); const luck = new Rng(777 + m), s: any = new Sim({ half: 110, difficulty: 0.76, seed, human: true, style: STYLES[1 + (m % 2)] }, [0.8, 0.8]), I = newInput(), idle = newInput(), A: any = new Actors(s, TEAM, TEAM), game: any = (W.__game = { S: s, ctl: {} }), o: Turns = { spin: [], kick: [], worst: '' }; s.wet = 1; (0, eval)(BOT);
  /** where each head pointed and how fast it turned; NaN = not known */ const yaw = Array(22).fill(NaN), was = Array(22).fill(NaN), cut = () => { A.sync(true); yaw.fill(NaN); was.fill(NaN); }, a = new V3(), b = new V3(); let top = 0; s.setPhase('kickoff');
  for (let i = 0; i < 60 * 245 && s.phase !== 'full' && !s.so; i++) {
    { const own = R; R = luck; game.ctl.bot(I); R = own; } A.prev(); s.step(DT, ['play', 'setpiece', 'kickoff'].includes(s.phase) ? I : idle); for (const k of BTNS) I[k].pressed = I[k].released = false; for (const e of s.events) if (e.e === 'phase' && e.p === 'setpiece') { if (s.set?.kind === 'throwin') A.ease(); else cut(); } s.events.length = 0;
    if (s.phase === 'goal' && s.phaseT > 0.6) { s.afterGoal(s.lastGoal === 0 ? 1 : 0); cut(); } if (s.phase === 'half') { s.nextHalf(); cut(); } for (let j = 1; j <= parts; j++) A.update(DT / parts, parts > 1 ? j / parts : [0, 0.5][m % 2], CAM, (i + j / parts) * DT, 900);
    for (const p of s.ps as Pl[]) {
      const n = p.id; if (!p.idx || p.state !== 'move' || p.off) { yaw[n] = was[n] = NaN; continue; }
      const H = A.a[n].view.rig.idx.head; A.joint(A.a[n], H, a, 0, 0.11, 1).sub(A.joint(A.a[n], H, b, 0, 0.11, 0)); const y = Math.atan2(a.x, a.z), v = (wrap(y - yaw[n]) * DEG) / DT; yaw[n] = y; if (Number.isNaN(v)) continue;
      o.spin.push(Math.abs(v)); if (!Number.isNaN(was[n])) o.kick.push(Math.abs(v - was[n])); was[n] = v; if (Math.abs(v) > top) { top = Math.abs(v); o.worst = `t${s.now.toFixed(2)} id${n} ${A.ges[n].n}`; }
    }
  }
  return o;
}
function judge(name: string, o: Turns) {
  const q = pick(o.spin, 0.99), fast = share(o.spin, 650), top = pick(o.spin, 1), kick = share(o.kick, 400);
  ok(name, q < 700 && fast < 0.6 && top < 1500 && kick < 0.1, `%99 629 -> ${q.toFixed(0)}, 650 üstü 0.53 -> ${fast.toFixed(2)} %, en hızlı 1685 -> ${top.toFixed(0)} derece/s (${o.worst.trim()}); karede 400'den çok değişen ${kick.toFixed(3)} %`);
}

console.log('Maçlarda baş dönüşü'); [733, 214, 91, 405, 1207, 58, 17, 3021].forEach((seed, m) => judge(`maç ${seed}`, match(m, seed))); judge('maç 733, ekran üç kat sık çizerken', match(0, 733, 3));
console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
