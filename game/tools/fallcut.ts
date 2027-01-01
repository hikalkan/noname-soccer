// node --experimental-transform-types tools/fallcut.ts [clip] [seconds into it] - a restart comes while somebody still lies there, gets up or staggers. The simulation has him on his legs at once and somewhere else; what does the picture make of it?
// Three things that must not be mixed up: nobody has said anything (he goes on with his fall where he is now, nothing leaps), a cut (`sync(true)`: behind it he simply stands), a throw-in (`ease`: no cut, he gets up where he lies and walks after it).
// Real matches up to the whistle, then the same restart every time, so it does not depend on what a match happens to bring. Limits as in tools/shoulderbeat.ts, or what the same movement does when nobody cuts it short.
// At the end that movement and the one that is cut short side by side, picture by picture: "fall 1.2" is what is shown if nothing is asked for
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

type Xyz = [number, number, number];
const W: any = globalThis, V3 = THREE.Vector3, STEP = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot; let dice = new Rng(7), bad = 0; Math.random = () => dice.next();
const say = (ok: boolean, text: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${text}`); }, head = (text: string) => console.log(`\n${text}`);

// the real Actors with real bones, as in tools/shoulderbeat.ts; only the shaders and the canvas are left out
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera(), NONE = newInput();

// ---------------------------------------------------------------- the scenes
/** nobody cuts him short; a free kick puts him somewhere else and nobody says so; the same behind a cut; a throw-in */
type How = 'doğal' | 'sessiz' | 'kesme' | 'taç';
interface Move { state: string; clip: string; lock: number; /** s into it when the restart comes */ at: number[] }
const MOVES: Move[] = [
  { state: 'down', clip: 'fall', lock: 1.6, at: [0.45, 0.9, 1.2, 1.35, 1.5] }, { state: 'down', clip: 'fallside_M', lock: 1.6, at: [0.45, 0.9, 1.2, 1.35, 1.5] }, { state: 'down', clip: 'fallback', lock: 1.6, at: [0.45, 0.9, 1.2, 1.35, 1.5] },
  { state: 'down', clip: 'tumble', lock: 1.36, at: [0.4, 0.8, 1.1, 1.25] }, { state: 'down', clip: 'rise', lock: 0.92, at: [0.2, 0.5, 0.75] }, { state: 'down', clip: 'pain', lock: 99, at: [0.7] }, { state: 'slide', clip: 'slide', lock: 0, at: [0.4, 0.7, 0.95] },
  { state: 'down', clip: 'stumble_side', lock: 0.55, at: [0.15, 0.4] }, { state: 'down', clip: 'trip_M', lock: 0.7, at: [0.2, 0.5] }, { state: 'charge', clip: 'barge', lock: 0, at: [0.1, 0.2] },
];
const JOINTS = ['hips', 'neck', 'footL', 'footR'], SEEDS = [11, 12, 13, 14];
/** one picture: his joints, where his body is and where the simulation has him, m, and the fall his skeleton plays */
interface Pic { tag: string; at: number; J: Record<string, Xyz>; x: number; z: number; sx: number; sz: number; full: string }
interface Film { P: Pic[]; /** the first picture after the restart, -1 = there was none */ cut: number; /** m he has been put away from where he was, and s he was into his movement */ far: number; at: number; sum: string; A: any }
const begin = (seed: number) => { const s = new Sim({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]); s.setPhase('kickoff'); return s; }, tick = (s: Sim) => { s.step(STEP, NONE); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); };
const sum = (s: Sim) => [s.ball.x, s.ball.y, s.ball.z, s.rng.s, ...s.ps.flatMap((p) => [p.x, p.z, p.vx, p.vz, p.face, p.state])].join();
interface Plan { /** the whistle, and the restart, steps */ D: number; B: number; id: number; x: number; z: number }
const PLANS = new Map<string, Plan>(), call = (s: Sim, how: How, x: number, z: number) => s.dead(how === 'taç' ? 'throwin' : 'freekick', 0, x, z);
/** The same match without anybody falling: when does the restart come, and who is moved furthest by it. For a throw-in: who is not moved at all, of the side that throws */
function plan(seed: number, how: How): Plan {
  const key = `${how} ${seed}`, known = PLANS.get(key); if (known) return known; const s = begin(seed); let D = -1, x = 0, z = 0;
  for (let n = 0; n < 1800; n++) {
    if (D < 0 && n >= 180 && s.phase === 'play') { D = n; const b = s.ball; [x, z] = how === 'taç' ? [b.x, (Math.sign(b.z) || 1) * F.HZ] : [b.x > 0 ? -22 : 22, b.z > 0 ? -10 : 10]; call(s, how, x, z); }
    const was = s.ps.map((p) => [p.x, p.z]); tick(s); if (D < 0 || s.phase !== 'setpiece') continue;
    const jump = (p: Pl) => hyp(p.x - was[p.id][0], p.z - was[p.id][1]), men = s.ps.filter((p) => p.idx && !p.off && p !== s.set!.taker && (how !== 'taç' || (p.team === 0 && jump(p) < 0.3))).sort((a, b) => (how === 'taç' ? hyp(b.x - x, b.z - z) - hyp(a.x - x, a.z - z) : jump(b) - jump(a)));
    const o = { D, B: n, id: men[0].id, x, z }; PLANS.set(key, o); return o;
  }
  throw new Error(`maç ${seed}: ${how} için duran top gelmedi`);
}
/** `at` s into `M` the restart comes. null = in this match he had something else to do */
function film(M: Move, at: number, how: How, fps: number, seed: number, bare = false): Film | null {
  const L = plan(seed, how === 'taç' ? 'taç' : 'sessiz'), K = L.B - Math.round(at * 60), s = begin(seed), p = s.ps[L.id], P: Pic[] = [], v = new V3(), dt = 1 / fps; let A: any = null, acc = 0, cut = -1, far = 0, into = 0, shown = 0;
  for (let n = 0; n < L.B + 170; n++) {
    if (n === Math.min(K, L.D) - 30 && !bare) { dice = new Rng(seed); A = new Actors(s, TEAM, TEAM); A.sync(true); } A?.prev();
    if (n === L.D && how !== 'doğal') { if (s.phase !== 'play') return null; call(s, how, L.x, L.z); } if (n === K) { if (p.state !== 'move' || s.ball.owner === p) return null; s.setState(p, M.state as any, M.clip); p.lock = M.lock; }
    const { x, z, t, state } = p; tick(s); if (cut < 0 && how !== 'doğal' && n > L.D && s.phase === 'setpiece') { if (state !== M.state || (p.state as string) !== 'move') return null; cut = P.length; far = hyp(p.x - x, p.z - z); into = t; if (how === 'kesme') A?.sync(true); if (how === 'taç') A?.ease(); }
    if (!A) continue; for (acc += fps / 60; acc >= 1 - 1e-6; acc -= 1) { A.update(dt, fps > 60 ? Math.min(1, 1 - (acc - 1) / (fps / 60)) : 1, CAM, shown++ / fps, 900); A.record(); const a = A.a[p.id]; P.push({ tag: `${p.state}:${p.clip}`, at: p.t, J: Object.fromEntries(JOINTS.map((j) => [j, A.joint(a, a.view.rig.idx[j], v).toArray()])), x: a.x, z: a.z, sx: p.x, sz: p.z, full: a.clip }); }
  }
  return { P, cut, far, at: into, sum: sum(s), A };
}

// ---------------------------------------------------------------- what is measured
const own = (q: Pic, n: string): Xyz => [q.J[n][0] - q.x, q.J[n][1], q.J[n][2] - q.z], pace = (P: Pic[], i: number, n: string, fps: number) => own(P[i], n).map((x, k) => (x - own(P[i - 1], n)[k]) * fps) as Xyz, tilt = ({ J: { hips, neck } }: Pic) => DEG * Math.acos(Math.min(1, (neck[1] - hips[1]) / hyp(neck[0] - hips[0], neck[1] - hips[1], neck[2] - hips[2])));
interface Leap { /** m/s by which the speed of his hips and of a boot changes from one picture to the next, and m/s his hips come up at most, seen from his own body */ hip: number; boot: number; climb: number }
function leap(P: Pic[], from: number, to: number, fps: number): Leap {
  const W: Leap = { hip: 0, boot: 0, climb: 0 }, step = (i: number, n: string) => { const a = pace(P, i - 1, n, fps), b = pace(P, i, n, fps); return hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]); };
  for (let i = Math.max(2, from); i < Math.min(to, P.length); i++) { W.hip = Math.max(W.hip, step(i, 'hips')); W.boot = Math.max(W.boot, step(i, 'footL'), step(i, 'footR')); W.climb = Math.max(W.climb, pace(P, i, 'hips', fps)[1]); } return W;
}
const WHOLE = new Map<string, { L: Leap; f: Film }>();
/** the same movement when nobody cuts it short, from the moment he is in it until the match lets him go */
function whole(M: Move, fps: number) {
  const key = `${M.clip} ${fps}`; let o = WHOLE.get(key); if (o) return o;
  for (const seed of SEEDS) { const f = film(M, 1.6, 'doğal', fps, seed); if (!f) continue; const mine = (q: Pic) => q.tag.startsWith(M.state + ':'), from = f.P.findIndex((q) => mine(q) && q.at > 0.1); if (from < 0) continue; let to = from; while (to < f.P.length && mine(f.P[to])) to++; WHOLE.set(key, (o = { L: leap(f.P, from, to, fps), f })); return o; }
  throw new Error(`${M.clip}: kesilmeyen film çekilemedi`);
}
/** the worst of several films against its limit */
class Worst { x = 0; most = 0; over = -Infinity; name = '-'; put(x: number, most: number, name: string) { if (x - most > this.over) Object.assign(this, { x, most, name, over: x - most }); } get ok() { return this.over <= 0; } toString() { return `${this.x.toFixed(2)}, sınır ${this.most.toFixed(2)}  (${this.name})`; } }
/** every movement at every moment, in as many matches as it takes to get it once */
const each = (how: How, fps: number, moves: Move[], see: (f: Film, M: Move, name: string) => void) => { let n = 0, all = 0; for (const M of moves) for (const at of M.at) { all++; for (const seed of [...SEEDS.slice(all % 4), ...SEEDS.slice(0, all % 4)]) { const f = film(M, at, how, fps, seed); if (!f || f.cut < 0) continue; n++; see(f, M, `${M.clip} ${f.at.toFixed(2)}. sn, maç ${seed}`); break; } } return [n, all]; };
const FALLS = MOVES.filter((m) => /^(fall|tumble|rise|pain|slide)/.test(m.clip)), soon = (fps: number) => Math.round(0.4 * fps);

// ----------------------------------------------------------------
head('1. HABERSİZ DURAN TOP  (oyuncu başka yere konuyor, görüntü kesilmiyor: hareketi orada sürer)');
for (const fps of [30, 60, 144]) {
  const hip = new Worst(), boot = new Worst(), climb = new Worst(); let far = 0, between = 0, off = 0, late = 0, lies = 0, falls = 0;
  const [n, all] = each('sessiz', fps, MOVES, (f, M, name) => {
    const { P, cut } = f, W = leap(P, cut, cut + soon(fps), fps), { L } = whole(M, fps); hip.put(W.hip, Math.max(2.5, L.hip * 1.1), name); boot.put(W.boot, Math.max(11, L.boot * 1.1), name); climb.put(W.climb, 1.4, name); if (f.far > 3) far++;
    if (hyp(P[cut].x - P[cut].sx, P[cut].z - P[cut].sz) > 0.3) off++; let jumps = 0; for (let i = Math.max(1, cut - 3); i < Math.min(P.length, cut + fps); i++) if (hyp(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z) > 0.5) jumps++; if (jumps > 1) between++;
    if (FALLS.includes(M)) { falls++; if (P[cut].full) lies++; } const end = P.at(-1)!; if (end.tag === 'move:' && end.J.hips[1] < 0.7) late++;
  });
  say(n >= all * 0.8 && far > n / 2, `${fps} fps: ${n}/${all} film, ${far} tanesinde 3 m'den uzağa konuyor`); say(!between && !off, `${fps} fps: tek karede yeni yerinde, arada hiçbir karede sahanın ortasında görünmüyor  (${between} filmde yolda, ${off} filmde yeri yanlış)`); say(lies === falls, `${fps} fps: düşüşünü unutmuyor, ilk karede hâlâ aynı hareketin içinde  (${lies}/${falls})`);
  say(hip.ok, `${fps} fps: kalça hızı tek karede m/s ${hip}`); say(climb.ok, `${fps} fps: kalça yükselişi m/s ${climb}`); say(boot.ok, `${fps} fps: ayak hızı tek karede m/s ${boot}`); say(!late, `${fps} fps: sonunda herkes ayakta  (${late} film yerde bitiyor)`);
}

// ----------------------------------------------------------------
head('2. HABER VERİLEN KESME  (sync(true): kesmenin arkasında ayakta durur, düşüşten iz kalmaz)');
for (const fps of [30, 60, 144]) {
  let down = 0, plays = 0; const moves = new Worst(); const [n, all] = each('kesme', fps, FALLS, (f, _M, name) => { const { P, cut } = f, y = P.slice(cut, cut + Math.round(0.3 * fps)).map((q) => q.J.hips[1]); if (y[0] < 0.75) down++; if (P[cut].full) plays++; moves.put(Math.max(...y) - Math.min(...y), 0.2, name); });
  say(n >= all * 0.8 && !down && !plays, `${fps} fps: ${n}/${all} film, ilk kare ayakta  (${down} filmde alçakta, ${plays} filmde düşüş sürüyor)`); say(moves.ok, `${fps} fps: sonraki 0.3 sn'de kalça m oynuyor ${moves}`);
}

// ----------------------------------------------------------------
head('3. TAÇ  (görüntü kesilmiyor: kayan oyuncu yattığı yerde kalkar, sonra yürür)');
for (const fps of [30, 60, 144]) {
  const hip = new Worst(), boot = new Worst(), climb = new Worst(), slides = new Worst(), jerk = new Worst(); let behind = 0, back = 0; const M = MOVES.filter((m) => m.clip === 'slide');
  const [n, all] = each('taç', fps, M, (f, M, name) => { const { P, cut } = f, W = leap(P, cut, cut + soon(fps), fps), { L } = whole(M, fps); hip.put(W.hip, Math.max(2.5, L.hip * 1.1), name); boot.put(W.boot, Math.max(11, L.boot * 1.1), name); climb.put(W.climb, 1.4, name); let v = 0; for (let i = cut; i < Math.min(P.length, cut + fps); i++) v = Math.max(v, hyp(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z) * fps); slides.put(v, 9, name);
    // up again he sets off like everybody: from the cut until he is beside the match again his body never has another speed from one picture to the next. No more than his hips may have
    let j = 0; for (let i = cut; i < Math.min(P.length, cut + 2 * fps) && P[i].tag === 'move:'; i++) { const [a, b, c] = [P[i - 2], P[i - 1], P[i]], gap = hyp(c.x - c.sx, c.z - c.sz); j = Math.max(j, hyp(c.x - 2 * b.x + a.x, c.z - 2 * b.z + a.z) * fps); behind = Math.max(behind, gap); if (gap > 0.3) back = Math.max(back, (i + 1 - cut) / fps); } jerk.put(j, 2.5, name); });
  say(n > 0, `${fps} fps: ${n}/${all} film`); say(hip.ok, `${fps} fps: kalça hızı tek karede m/s ${hip}`); say(climb.ok, `${fps} fps: kalça yükselişi m/s ${climb}`); say(boot.ok, `${fps} fps: ayak hızı tek karede m/s ${boot}`); say(slides.ok, `${fps} fps: bedenin yeri sıçramıyor, en çok m/s ${slides}`); say(jerk.ok, `${fps} fps: kalkınca koşuya tek karede geçmiyor, beden hızı tek karede m/s ${jerk}`);
  console.log(`  bilgi: ${fps} fps, maçtaki yerinin en çok ${behind.toFixed(1)} m gerisinde kalıyor, ${back < 1.99 ? `en geç ${back.toFixed(2)}. sn'de yetişiyor` : '2 sn sonra hâlâ yolda'}`);
}

// ----------------------------------------------------------------
head('4. TEKRAR VE BENZETİM');
{
  let moved = 0, smeared = 0, n = 0; each('sessiz', 60, [MOVES[0]], ({ A, cut }) => {
    n++; const at = (i: number): Xyz[] => { A.play((A.count - 1 - i) / 60 - 1e-6 /* that picture, not the end of the one before it */, CAM, 900); return A.a.map((_: unknown, k: number) => A.posOf(k).toArray()); }, a = at(cut - 1), b = at(cut), d = (p: Xyz, q: Xyz) => hyp(p[0] - q[0], p[2] - q[2]); moved += a.filter((p, k) => d(p, b[k]) > 1.5).length;
    for (const u of [0.25, 0.5, 0.75]) at(cut - 1 + u).forEach((p, k) => { if (d(a[k], b[k]) > 1.5 && Math.min(d(p, a[k]), d(p, b[k])) > 0.2) smeared++; });
  });
  say(n > 0 && moved > 0 && !smeared, `ağır çekim tekrar: yeri değişen ${moved} beden iki kare arasında sahada sürüklenmiyor  (${smeared} yanlış)`);
  let same = 0, all = 0; for (const M of [MOVES[0], MOVES[6]]) for (const how of ['sessiz', 'kesme', 'taç'] as const) for (const fps of [30, 144]) { const at = M.at[1], a = film(M, at, how, fps, SEEDS[0]), b = film(M, at, how, fps, SEEDS[0], true); if (!a || !b) continue; all++; if (a.sum === b.sum) same++; } say(all > 0 && same === all, `görüntü maçı değiştirmiyor: iskeletli ve iskeletsiz aynı sonuç  (${same}/${all})`);
}

// ----------------------------------------------------------------
head('5. KESİLMEYEN KAYIŞIN SONU  (uzanan bacak geri geliyor: 30 fps\'de hangi kareye denk gelirse gelsin)');
for (const fps of [30, 60, 144]) {
  const boot = new Worst(), M = MOVES.find((m) => m.clip === 'slide')!; let n = 0; for (const at of [1.2, 1.2 + STEP] /* one step apart: at 30 fps other moments of it are seen */) for (const seed of SEEDS) { const f = film(M, at, 'doğal', fps, seed); if (!f) continue; const mine = (q: Pic) => q.tag.startsWith('slide:'), from = f.P.findIndex((q) => mine(q) && q.at > 0.5); if (from < 0) continue; let to = from; while (to < f.P.length && mine(f.P[to])) to++; n++; boot.put(leap(f.P, from, to, fps).boot, 11, `maç ${seed}, ${at.toFixed(2)}`); }
  say(n > 1, `${fps} fps: ${n} film`); say(boot.ok, `${fps} fps: ayak hızı tek karede m/s ${boot}`);
}

// ---------------------------------------------------------------- only told: to look at
{
  const M = MOVES.find((m) => m.clip.replace('_M', '') === (process.argv[2] ?? 'fall')) ?? MOVES[0], at = +(process.argv[3] ?? M.at[Math.min(2, M.at.length - 1)]), fps = 60, a = whole(M, fps).f, how: How = M.state === 'slide' ? 'taç' : 'sessiz', b = SEEDS.map((seed) => film(M, at, how, fps, seed)).find((f) => f && f.cut >= 0);
  head(`YAN YANA: ${M.clip}, ${at.toFixed(2)}. sn  (solda kesilmeyen, sağda ${how === 'taç' ? 'taç' : 'habersiz duran top'} ile kesilen, 60 fps)`);
  if (b) {
    const i0 = a.P.findIndex((q) => q.tag.startsWith(M.state + ':') && q.at >= b.at + STEP / 2), cell = (P: Pic[], i: number) => { if (i < 1 || i >= P.length) return ''.padEnd(43); const v = Math.max(...['footL', 'footR'].map((n) => hyp(...pace(P, i, n, fps)))); return `${P[i].J.hips[1].toFixed(2).padStart(6)} ${tilt(P[i]).toFixed(0).padStart(6)} ${v.toFixed(1).padStart(6)}  ${(P[i].full || 'ayakta').padEnd(21)}`; }, title = `${'kalça'.padStart(6)} ${'gövde'.padStart(6)} ${'ayak'.padStart(6)}  ${'hareket'.padEnd(21)}`;
    console.log(`    sn ${title}|${title}\n       ${`${'m'.padStart(6)} ${'°'.padStart(6)} ${'m/s'.padStart(6)}`.padEnd(43)}|${`${'m'.padStart(6)} ${'°'.padStart(6)} ${'m/s'.padStart(6)}`}`); for (let k = -6; k <= 72; k += k < 24 ? 3 : 6) console.log(`${(k / fps).toFixed(2).padStart(6)} ${cell(a.P, i0 + k)}|${cell(b.P, b.cut + k)}`);
  } else console.log('  bu an hiçbir maçta yakalanamadı');
}
console.log(`\n${bad ? `${bad} HATA` : 'HATA YOK'}`); process.exitCode = bad ? 1 : 0;
