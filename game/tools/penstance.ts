// node --experimental-transform-types tools/penstance.ts - how a keeper stands on his line until a penalty is struck: the real bones, both sides, both goals, three frame rates. Do his boots carry him or skate, does one of them always stay down,
// do they get into each other, does he tremble in the middle, does his weight go where he reads the shot, and does he leave for the dive without a jerk? All of it against the game as it was; the exit code is 1 when a limit is broken
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { lens } from '../src/game/penalty.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Input } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot; let R = new Rng(7), bad = 0; Math.random = () => R.next();
// the real Actors with real bones; only skin and canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); }, head = (s: string) => console.log(`\n${s}`), pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, most = (a: number[]) => pick(a, 1), least = (a: number[]) => pick(a, 0), mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length), cm = (x: number) => (x * 100).toFixed(1);

/** what the taker shows and what the keeper does. look = the corner the taker's body points to (-1, 0, 1 in the picture) from 0.2 s on; keep = 'cpu' watches him, 'hasty' steps over early, 'man' holds the arrow `side` from 0.75 s before the strike;
 *  flip = the other goal, in the match and not in the shoot-out; wait = seconds until the run-up; hz = pictures per second */
interface Case { look: number; keep: 'cpu' | 'hasty' | 'man'; side: number; flip: boolean; wait: number; hz: number; seed: number }
/** One picture. t = seconds since the whistle, left = until the strike; at = his hips along the goal, + = the side `look` or `side` means; feet = both ankles from there; gap = how far apart they stand across the way he faces; low = air under either sole;
 *  slid = how far a sole on the turf has moved since the last picture; q = every joint */
interface Shot { t: number; left: number; state: string; mode: string; at: number; root: number; feet: [number, number]; gap: number; low: [number, number]; slid: [number, number]; lift: number; q: THREE.Quaternion[]; J: THREE.Vector3[] }
interface Film { c: Case; /** the way that counts as + along z */ way: number; shots: Shot[] }

const series = (seed: number, seats?: (0 | 1)[]) => { const S = new Sim({ half: 110, difficulty: 0.95, seed, human: true, seats, style: STYLES[2] }, [0.8, 0.78]); S.score = [3, 3]; S.period = 2; S.time = S.len; S.phase = 'half'; S.next = 'shootout'; S.nextHalf(); return S; };
/** the first kick of a shoot-out for side 0, or a penalty of the match at the other end */
function mark(c: Case): Sim {
  const seats: (0 | 1)[] | undefined = c.keep === 'man' ? [0, 1] : undefined; if (!c.flip) { let S = series(c.seed * 64, seats); for (let i = 1; S.set!.team !== 0; i++) S = series(c.seed * 64 + i, seats); return S; }
  const S = new Sim({ half: 110, difficulty: 0.95, seed: c.seed, human: true, seats }, [0.8, 0.78]), I = [newInput(), newInput()]; S.dir = [-1, 1]; S.setPhase('play'); S.set = null; S.dead('penalty', 0, S.goalX(0) - S.dir[0] * F.SPOT, 0, 'foul'); for (let i = 0; i < 300 && S.phase !== 'setpiece'; i++) S.step(DT, I); return S;
}
/** an arrow of the picture and the shot button, as in penread.ts */
function press(S: Sim, I: Input, x: number, d: boolean) { const k = S.pk!, q = lens(k.end, k.lens), h = Math.atan2(q.lx - q.x, q.lz - q.z), b = I.shoot; I.mx = -Math.cos(h) * x; I.mz = Math.sin(h) * x; b.pressed = d && !b.down; b.released = !d && b.down; b.t = b.pressed ? 0 : b.t + DT; b.down = d; }

function play(c: Case): Film {
  R = new Rng(3 + c.seed); const S = mark(c), k = S.pk!, g = k.gk, I = [newInput(), newInput()], A: any = new Actors(S, TEAM, TEAM), a = A.a[g.id], G: Rig = a.view.rig, way = (c.side || c.look || 1) * k.end, v = new V3(); A.sync(true); S.events.length = 0; k.nerve = c.keep === 'hasty' ? 0.8 : Infinity; let steps = 0, acc = 0, since = -1; const f: Film = { c, way, shots: [] };
  if (c.keep === 'hasty') { const draw = S.rng.next; S.rng.next = () => (S.phase === 'setpiece' && S.pk === k && k.side === null && S.phaseT > k.nerve ? (way * k.end > 0 ? 0.999 : 0) : draw.call(S.rng)); }      // to the side that is looked at
  for (let i = 1; i <= 6 * c.hz && since < 0.5; i++) {
    acc += 1 / c.hz; while (acc >= DT - 1e-9) {
      acc -= DT; A.prev(); const t = steps++ * DT, K = k.taker.kick, left = k.t >= 0 ? -k.t : K ? K.at - k.taker.t : 9; if (!K && t > 0.2) k.aim = c.look * k.end; press(S, I[0], 0, t >= c.wait - 0.52 && t < c.wait); if (c.keep === 'man') press(S, I[1], left < 0.75 ? c.side : 0, false); S.step(DT, I); S.events.length = 0; if (g.state === 'dive') since = Math.max(0, since) + DT;
    }
    const u = Math.min(1, acc / DT), K = k.taker.kick; A.update(1 / c.hz, u, CAM, i / c.hz, 900); if (S.pk !== k) break; const was = f.shots.at(-1), sy = a.view.root.scale.y, J = ['hips', 'head', 'handL', 'handR', 'footL', 'footR', 'toeL', 'toeR', 'shinL', 'shinR'].map((n) => A.joint(a, G.idx[n], v).clone()), low = ['L', 'R'].map((s) => Math.min(G.lowest(2, G.idx['foot' + s]), G.lowest(2, G.idx['toe' + s])) * sy) as [number, number], [L, Q] = [J[4], J[5]], side = (p: THREE.Vector3) => p.x * Math.cos(a.f) - p.z * Math.sin(a.f);
    const slid = [0, 1].map((s) => (was && low[s] < 0.012 && was.low[s] < 0.012 ? Math.min(...[4 + s, 6 + s].map((n) => hyp(J[n].x - was.J[n].x, J[n].z - was.J[n].z))) : 0)) as [number, number];
    f.shots.push({ t: i / c.hz, left: k.t >= 0 ? -k.t : K ? K.at - k.taker.t : 9, state: g.state, mode: a.legs, at: J[0].z * way, root: g.z * way, feet: [L.z * way, Q.z * way], gap: side(L) - side(Q), low, slid, lift: Math.min(...low), q: G.list.map((b) => b.quaternion.clone()), J });
  }
  return f;
}
/** he stands and waits: from the moment he has settled until he bends his knees for the split step */
const waits = (f: Film) => f.shots.filter((q) => q.t > 0.1 && q.left > 0.17 && q.state === 'move');
/** how often something turns back, once it has gone further than `least` the other way */
const turns = (a: number[], small: number) => { let n = 0, d = 0, top = a[0]; for (const x of a) { if (d * (x - top) >= 0 && x !== top) { if (!d && Math.abs(x - top) < small) continue; d = Math.sign(x - top); top = x; } else if (Math.abs(x - top) > small) { d = -d; top = x; n++; } } return n; };
const flips = (q: Shot[]) => q.filter((s, i) => i && s.mode !== q[i - 1].mode).length, skate = (q: Shot[]) => q.reduce((s, x) => s + x.slid[0] + x.slid[1], 0), secs = (f: Film) => waits(f).length / f.c.hz, hovers = (f: Film) => waits(f).filter((q) => q.lift > 0.012).length / f.c.hz, spread = (f: Film) => least(waits(f).map((q) => q.gap)), tremble = (f: Film) => turns(waits(f).map((q) => q.at), 0.01) / Math.max(0.1, secs(f));
/** boots that have come up and gone down again, and which was the first */
const steps = (f: Film) => { const o: { s: number; t: number; from: number; to: number }[] = []; for (const s of [0, 1]) { let up = -1; const q = waits(f); q.forEach((x, i) => { if (x.low[s] > 0.03 && up < 0) up = i; else if (x.low[s] < 0.012 && up >= 0) { o.push({ s, t: q[up].t, from: q[Math.max(0, up - 3)].feet[s], to: x.feet[s] }); up = -1; } }); } return o.sort((a, b) => a.t - b.t); };
/** the fastest a joint of his turns, °/s, and the largest leap of his hips' pace in one picture, m/s, from the last look before the dive until 0.15 s into it */
const leaves = (f: Film) => { const i = f.shots.findIndex((q) => q.state === 'dive'); if (i < 3) return null; const q = f.shots.slice(i - 3, i + Math.ceil(0.15 * f.c.hz)), v = q.slice(1).map((x, n) => x.J[0].clone().sub(q[n].J[0]).multiplyScalar(f.c.hz)), n = f.shots.findIndex((x) => x.state === 'dive' && x.left < -0.12); return { spin: most(q.slice(1).flatMap((x, n) => x.q.map((r, j) => r.angleTo(q[n].q[j]) * DEG * f.c.hz))), leap: most(v.slice(1).map((x, n) => x.distanceTo(v[n]))), far: n < 0 ? 0 : (f.shots.at(-1)!.at - f.shots[i].at) }; };

/** the same films of the game as it was, taken once with this very tool: the worst of them, of spin and leap 19 in 20 stay below. JOLT = he now leaves from a wider and lower stance, his hips may start that much harder */
const OLD = { flips: 5.1, skate: 46.1, hovers: 0.43, spread: -25, tremble: 0.99, spin: 2177, leap: 6.74 }, JOLT = 1.1;
const all: Case[] = []; for (const hz of [60, 30, 144]) for (const flip of [false, true]) for (const seed of [1, 2, 3, 4]) { const wait = 1.6 + seed * 0.45; for (const [look, keep, side] of [[0, 'cpu', 0], [-1, 'cpu', 0], [1, 'cpu', 0], [-1, 'hasty', 0], [1, 'hasty', 0], [0, 'man', -1], [0, 'man', 1]] as const) all.push({ look, keep, side, flip, wait, hz, seed }); }
const films = all.map(play), still = films.filter((f) => f.c.keep === 'cpu' && !f.c.look), reads = films.filter((f) => f.c.keep === 'cpu' && f.c.look), goes = films.filter((f) => f.c.keep !== 'cpu'), both = (a: Film[], g: (f: Film) => number) => [-1, 1].map((s) => mean(a.filter((f) => (f.c.side || f.c.look) === s).map(g)));

head(`1. BEKLEYİŞ  (${films.length} atış: iki kale, iki yan, 30/60/144 kare; düdükten kalecinin son küçük sıçrayışına kadar)`);
for (const [name, a] of [['kimse bir şey belli etmiyor', still], ['bilgisayar köşeyi okuyor', reads], ['karar verip adım atıyor', goes]] as const) console.log(`    ${name.padEnd(30)} koşu-duruş geçişi ${mean(a.map((f) => flips(waits(f)))).toFixed(1).padStart(5)}   kayan taban ${cm(mean(a.map((f) => skate(waits(f))))).padStart(5)} cm   iki ayak havada ${mean(a.map(hovers)).toFixed(2)} s   en dar duruş ${cm(least(a.map(spread))).padStart(5)} cm   dönüş/s ${mean(a.map(tremble)).toFixed(2)}   adım ${mean(a.map((f) => steps(f).length)).toFixed(1)}`);
{ const n = mean(films.map((f) => flips(waits(f)))), s = most(films.map((f) => skate(waits(f)))), a = most(films.map((f) => skate(waits(f)) / Math.max(1, steps(f).length))), h = most(films.map(hovers)), w = least(films.map(spread)), t = most(still.map(tremble));
  ok('bacaklar koşu ile duruş arasında gidip gelmez', n === 0, `atış başına ${n.toFixed(1)} (eski ${OLD.flips})`); ok('basan taban çimde kaymaz', a < 0.015, `adım başına en çok ${cm(a)} cm, bütün bekleyişte ${cm(s)} cm (eski ${OLD.skate})`); ok('bir ayak hep yerde', h === 0, `en çok ${h.toFixed(2)} s (eski ${OLD.hovers})`);
  ok('ayaklar birbirine girmez', w > 0.3, `en dar ${cm(w)} cm (eski ${OLD.spread})`); ok('ortada titremez', t < 0.3, `saniyede en çok ${t.toFixed(2)} dönüş (eski ${OLD.tremble})`); }

head('2. OKURKEN  (bakılan köşeye doğru +)');
{ const lean = (f: Film) => { const q = waits(f).at(-1)!; return q.at - (q.feet[0] + q.feet[1]) / 2; }, over = (f: Film) => waits(f).at(-1)!.root, early = (f: Film) => { const q = waits(f), i = q.findIndex((x) => x.low[0] > 0.03 || x.low[1] > 0.03), o = i < 0 ? q : q.slice(0, i); return most(o.map((x) => x.at - (x.feet[0] + x.feet[1]) / 2)); };
  const [l, r] = both(reads, early), half = least(reads.map((f) => waits(f)[0].gap)) / 2, [x, y] = both(reads, over); console.log(`    adımdan önce kalça ayakların ortasından ${cm(l)} / ${cm(r)} cm, vuruşta yeri ${cm(x)} / ${cm(y)} cm, o an ağırlık ${both(reads, lean).map(cm).join(' / ')} cm (sol / sağ)`);
  ok('ağırlık önce o yandaki ayağa geçer', least([l, r]) > 0.03 && most([l, r]) < half /* over that boot, not beyond it */, `${cm(l)} / ${cm(r)} cm, ayak ${cm(half)} cm`); ok('ipucu yine görünür', least([x, y]) > 0.12 && most([x, y]) < 0.3, `${cm(x)} / ${cm(y)} cm`); ok('iki yan birbirinin aynası', Math.abs(l - r) < 0.03 && Math.abs(x - y) < 0.03);
  const first = [...reads, ...goes].map((f) => ({ f, s: steps(f)[0] })).filter((q) => q.s), good = first.filter(({ f, s }) => (s.s ? -1 : 1) * Math.cos(f.shots[0].J[0].x > 0 ? 0 : Math.PI) * f.way > 0).length; ok('gittiği yandaki ayak önce açılır', first.length > 0 && good === first.length, `${good}/${first.length}`); }

head('3. DALIŞA GEÇİŞ');
{ const d = films.map(leaves).filter((x) => x !== null), spin = pick(d.map((x) => x.spin), 0.95), leap = pick(d.map((x) => x.leap), 0.95); ok('eklem ve kalça sıçramaz', d.length > 20 && Math.round(spin) <= OLD.spin && leap <= OLD.leap * JOLT, `${d.length} dalış, %95 ${spin.toFixed(0)}°/s (eski ${OLD.spin}), kalça ${leap.toFixed(2)} m/s (eski ${OLD.leap}), en çok ${most(d.map((x) => x.leap)).toFixed(2)}`);
  const man = goes.filter((f) => f.c.keep === 'man').map(leaves).filter((x) => x !== null); ok('basılan yana dalar', man.length > 10 && man.every((x) => x.far > 0.3), `${man.length} dalış, en az ${cm(least(man.map((x) => x.far)))} cm`); }
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
