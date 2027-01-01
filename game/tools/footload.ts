// node --experimental-transform-types tools/footload.ts - his weight and his boots, on the real bones and the real skin, at 30, 60 and 144 pictures a second
// 1. out of a roll (`tumble`) back on his feet: the palm lets go only when a boot carries him, and in between something always does. tools/rise.ts looks at all the falls, but only at 60 pictures
// 2. the leg that has taken a ball out of the air, from the contact until it is down again: nothing throws its joints round, and the skin of its boot really lies on the turf again in time, or has stood there all along.
//    Whether body.ts has locked that boot to a spot is another matter, that is only told. tools/footpose.ts counts the way up to the ball as well
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput } from '../src/game/types.ts';
import { CLIPS } from '../src/player/clips.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI; let R = new Rng(7), bad = 0; Math.random = () => R.next();
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
// the real Actors with real bones, as in tools/rise.ts; only the shaders and the canvas are left out
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); }, pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, most = (a: number[]) => pick(a, 1);
/** `pictures` a second of a match that goes on in its own steps: `step` before each of them, `see` for every picture, `u` = s the picture is behind the last step. `see` returns whether that is enough */
function film(A: any, hz: number, long: number, step: () => void, see: (u: number) => boolean) { let acc = 0; for (let i = 1; i <= long * hz; i++) { acc += 1 / hz; while (acc >= DT - 1e-9) { acc -= DT; A.prev(); step(); } const k = Math.min(1, acc / DT); A.update(1 / hz, k, CAM, i / hz, 900); if (see((1 - k) * DT)) return; } }

// ---------------------------------------------------------------- his skin: how low his palms, his boots and all the rest of him are
const BIN = readFileSync(new URL('../public/assets/player.bin', import.meta.url)), M = PACK.player, buf = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length) as ArrayBuffer, BONE: string[] = M.bones.map((b: any) => b.n), REST = M.bones.map((b: any) => b.j as [number, number, number]);
const at = (n: string) => M['lod0.' + n], POS = new Float32Array(buf, at('position').o, at('position').n * 3), SI = new Uint8Array(buf, at('skinIndex').o, at('skinIndex').n * 4), SW = new Uint8Array(buf, at('skinWeight').o, at('skinWeight').n * 4), N = POS.length / 3;
interface Low { palm: number; bootL: number; bootR: number; rest: number }
const OF = Array.from({ length: N }, (_, i): keyof Low => { let k = 0; for (let j = 1; j < 4; j++) if (SW[i * 4 + j] > SW[i * 4 + k]) k = j; const n = BONE[SI[i * 4 + k]]; return /^hand/.test(n) ? 'palm' : /^(foot|toe)/.test(n) ? (n.endsWith('L') ? 'bootL' : 'bootR') : 'rest'; }), ROW = new Float64Array(BONE.length * 4), _m = new THREE.Matrix4();
function lows(a: any): Low {
  const G: Rig = a.view.rig, sy = a.view.root.scale.y, o: Low = { palm: 9, bootL: 9, bootR: 9, rest: 9 };
  BONE.forEach((_, b) => { const e = _m.makeRotationFromQuaternion(G.wq[b]).elements, r = REST[b]; ROW[b * 4] = e[1]; ROW[b * 4 + 1] = e[5]; ROW[b * 4 + 2] = e[9]; ROW[b * 4 + 3] = G.wp[b].y - e[1] * r[0] - e[5] * r[1] - e[9] * r[2]; });
  for (let i = 0; i < N; i++) { let y = 0; for (let k = 0; k < 4; k++) { const w = SW[i * 4 + k]; if (w) { const b = SI[i * 4 + k] * 4; y += (w / 255) * (ROW[b] * POS[i * 3] + ROW[b + 1] * POS[i * 3 + 1] + ROW[b + 2] * POS[i * 3 + 2] + ROW[b + 3]); } } y *= sy; if (y < o[OF[i]]) o[OF[i]] = y; } return o;
}

// ---------------------------------------------------------------- 1
/** m under which skin lies on the turf, and under which it still carries him, as in tools/rise.ts; s from which on he gets up */
const TOUCH = 0.03, CARRIES = 0.04, RISES = 0.5;
interface Fall { name: string; hz: number; clip: string; /** when the simulation lets him go again */ lock: number; s: { t: number; low: Low }[] }
/** at a sprint a man is caught from behind, or he runs into a slide: scenes `sert` and `önden` of tools/rise.ts */
function fall(kind: 'sert' | 'önden', side: number, u: number, hz: number, i: number): Fall {
  R = new Rng(47 + (i % 4)); const s: any = new Sim({ half: 600, difficulty: 0.76, seed: 3 + i, human: false }, [0.8, 0.8]), a = s.ps[7 + (i % 4)], b = s.ps[17 + (i % 4)], v = 7.5, sd = side * u; s.setPhase('play'); s.set = null; s.dir = u > 0 ? [1, -1] : [-1, 1];
  for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } for (const p of [a, b]) Object.assign(p, { speed: 1, skill: 0.8, vx: v * u, vz: 0, face: (Math.PI / 2) * u, think: 9, ph: 0.14 }); a.x = -10 * u; a.z = 0; b.z = -0.15 * sd;
  if (kind === 'sert') { b.x = a.x - 2.4 * u; b.vx = (v + 1) * u; } else { b.x = a.x + (2.6 + v * 0.25) * u; b.vx = -5 * u; b.face = (-Math.PI / 2) * u; } s.ctrl = a; s.putBall(a.x + 0.6 * u, 0); s.gain(a); a.ownT = 1; s.sinceKick = 2; s.rules.contact = () => {};
  const K = s.clinch, guide = K.guide.bind(K), slide = s.slide.bind(s); let n = 0, since = -1; K.charge = () => false; s.tackle = s.slide = s.startKick = s.leap = () => {}; s.skill = () => false;
  K.guide = (dt: number) => { for (const p of [a, b]) { p.wx = u; p.wz = 0; if (p === b && n <= 14 && kind === 'önden') { p.wx = Math.sin(p.face); p.wz = Math.cos(p.face); } p.run = true; p.shuffle = false; } if (n < 6) a.rub.poise = 0.3; guide(dt); };
  const A: any = new Actors(s, TEAM, TEAM), f: Fall = { name: `${kind} ${side > 0 ? 'sol' : 'sağ'} ${hz} kare`, hz, clip: '', lock: 0, s: [] }; A.sync(true);
  film(A, hz, 3.3, () => {
    if (n === 6) { if (kind === 'sert') s.knock(a, a.vx * 0.8 + b.vx * 0.2, a.vz, 0.8, true, b, false); else slide(b); } s.step(DT, newInput()); s.events.length = 0; n++;
    if (since >= 0) since += DT; else if (a.state === 'down') { since = 0; f.clip = a.clip; } if (a.state === 'down') f.lock = since;
  }, (behind) => { const t = since - behind; if (since >= 0 && t > RISES) f.s.push({ t, low: lows(A.a[a.id]) }); return since > f.lock + 0.1; }); return f;
}
console.log('1. TAKLADAN KALKIŞ  (tam hızda çelme ve kayan rakip; iki yan, iki kale, 30, 60 ve 144 kare)');
{ const L: Fall[] = []; let i = 0; for (const kind of ['sert', 'önden'] as const) for (const side of [1, -1]) for (const u of [1, -1]) { for (const hz of [30, 60, 144]) L.push(fall(kind, side, u, hz, i)); i++; } const F = L.filter((f) => /^tumble/.test(f.clip) && f.s.length > 5);
  const J = F.map((f) => {
    const S = f.s.filter((q) => q.t <= f.lock + 1e-6), boot = (q: { low: Low }, k: 'bootL' | 'bootR') => q.low[k] < TOUCH; let run = 0, air = 0, when = 0; for (const q of S) { run = Math.min(...Object.values(q.low)) < CARRIES ? 0 : run + 1 / f.hz; if (run > air) { air = run; when = q.t; } }
    /** the boot on which he runs off, and since when it has been down without a break */ const last = S.length - 1, k = (['bootL', 'bootR'] as const).find((n) => boot(S[last], n)); let from = last; while (k && from > 0 && boot(S[from - 1], k)) from--; const palm = S.filter((q) => q.low.palm < TOUCH).at(-1);
    return { f, air, when, palm: palm?.t, boot: k ? S[from].t : Infinity };
  }), worst = (g: (j: (typeof J)[0]) => number) => J.reduce((a, b) => (g(b) > g(a) ? b : a), J[0]), late = (j: (typeof J)[0]) => j.boot - (j.palm ?? RISES);
  ok('iki sahnede de takla görülür', (['sert', 'önden'] as const).every((k) => [30, 60, 144].every((hz) => F.some((f) => f.name.startsWith(k) && f.hz === hz))), `${F.length}/${L.length} film; ne kadar sert düştüğü benzetimin işi`);
  if (J.length) {
    const a = worst((j) => j.air), b = worst(late); ok('kalkarken onu hep bir şey taşır', a.air <= 0.07, `en çok ${a.air.toFixed(2)} s boşta (${a.f.name}, ${a.when.toFixed(2)}. s)`);
    ok('avuç yere basar', J.every((j) => j.palm !== undefined), `${J.filter((j) => j.palm !== undefined).length}/${J.length} filmde`); ok('taban basmadan avuç bırakmaz', late(b) <= 0.07, `taban avuçtan en çok ${late(b).toFixed(2)} s sonra yerde ve bir daha kalkmaz (${b.f.name})`);
  }
  const T = CLIPS.tumble, stands = T.plant![0][1], lets = T.press![0][2]; ok('ağırlık çizimde de elden ayağa geçer', stands <= lets, `taban ${stands.toFixed(2)}, avuç ${lets.toFixed(2)}. s`); }

// ---------------------------------------------------------------- 2
/** a ball that gets to him `y` high, `side` m beside him, from `from` degrees to his left; he runs with `run` m/s. As in tools/footpose.ts */
interface Case { y: number; side: number; from: number; T: number; run: number; left: boolean; end: number; hz: number }
/** t = s since the contact; down = body.ts has that boot locked to its spot, soon = it is about to */
interface Shot { t: number; q: THREE.Quaternion[]; down: boolean; soon: boolean }
/** the same boot as it is seen, locked or not: how low its skin is and that of the other one, m, and how fast it goes over the pitch, heel or toes, whichever is slower, m/s */
interface Sole { t: number; low: number; other: number; slides: number; lock: boolean }
/** leg: 0 = his left, part = what of it has met the ball. S ends 0.8 s after the contact, B goes on up to WATCHED: when does a boot come down that is late? */
interface Take { leg: number; part: string; S: Shot[]; B: Sole[] }
/** A boot that stands slides no faster than that, m/s, and is no deeper in the turf, m, both as in tools/rise.ts. One that brushes over the grass does not carry anybody: it lies there for LASTS s at least. s after the contact: up to EARLY a landing is told apart, BY then it has to be down */
const SLIDES = 0.6, DEEP = 0.08, LASTS = 0.05, EARLY = 0.15, BY = 0.8, WATCHED = 1.2;
function take(c: Case): Take {
  R = new Rng(3); const s: any = new Sim({ half: 6000, difficulty: 0.76, seed: 11, human: true, style: STYLES[1] }, [0.8, 0.8]), p = s.ps[9], b = s.ball, I = newInput(); s.dir = [c.end, -c.end]; s.setPhase('play'); s.set = null; s.tick = 4; s.now = s.sinceKick = 1; for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx && q !== p; q.x = c.end * (q.team ? 44 : -44); q.z = 0; }
  const f = (Math.PI / 2) * c.end, a = f + c.from / DEG, X = c.end * c.run * c.T * 0.5, x = X + Math.cos(a) * c.side, z = -Math.sin(a) * c.side; p.left = c.left; Object.assign(p, { x: X - c.end * c.run * c.T, z: 0, vx: c.end * c.run, vz: 0, face: f }); s.ctrl = p; I.mx = c.run ? c.end : 0;
  Object.assign(b, { owner: null, x: x + Math.sin(a) * 6, y: 0.6, z: z + Math.cos(a) * 6, last: s.ps[7], lastTeam: 0, target: p }); s.launch(x, c.y, z, c.T); s.lastPassFrom = null; const A: any = new Actors(s, TEAM, TEAM), body = A.a[p.id], G: Rig = body.view.rig, S: Shot[] = [], B: Sole[] = [], [at, was] = [0, 1].map(() => [0, 1].map(() => [new V3(), new V3()])); A.sync(true); let since = -1, leg = -1, part = '', over = false;
  film(A, c.hz, 1.8, () => { s.step(DT, I); s.events.length = 0; if (since >= 0) since += DT; else if (p.trap?.done && p.trap.part !== 'chest') { since = 0; leg = p.trap.left ? 0 : 1; part = p.trap.part; } }, (behind) => {
    [0, 1].forEach((l) => ['foot', 'toe'].forEach((m, i) => { was[l][i].copy(at[l][i]); A.joint(body, G.idx[m + 'LR'[l]], at[l][i]); }));      // before the contact as well: a boot may already stand when the ball gets there
    if (since < 0) return false; const F = body.ft[leg], n = 'LR'[leg], t = since - behind; if (!over) { S.push({ t, q: ['thigh', 'shin', 'foot'].map((m) => G.list[G.idx[m + n]].quaternion.clone()), down: F.lock, soon: F.aim }); over = since > BY; }
    const o = lows(body), low = [o.bootL, o.bootR];
    B.push({ t, low: low[leg], other: low[1 - leg], slides: Math.min(...at[leg].map((p, i) => Math.hypot(p.x - was[leg][i].x, p.z - was[leg][i].z))) * c.hz, lock: F.lock }); return since > WATCHED;
  }); return { leg, part, S, B };
}
/** How a boot gets to stand after the contact. air = it has been up since and comes down; turf = it has not been up, only slid or brushed over the grass before; stood = it stood there already when the ball came and goes on standing */
type Kind = 'air' | 'turf' | 'stood';
const KIND: Record<Kind, string> = { air: 'havadan iner', turf: 'çimden kalkmadan basar', stood: 'temastan beri basılı' };
/** What that boot does from the contact on, s after it, Infinity = not while it is watched. A boot stands when it rests for LASTS s. The first time it does counts; but one that has not been up yet and stands no longer than up to EARLY is still there from before the ball, that is no return.
 *  touch = its skin is on the turf for the first time, boot = it stands there, to = until then without a break, up = it has left the turf again since, next = it stands there after that, a step later. lock = body.ts holds it to a spot. least = as low as it gets in time, m. For one that comes down from the air touch and least count from when it was up */
function lands(hz: number, all: Sole[]) {
  const B = all.filter((q) => q.t > -1e-9), n = Math.ceil(LASTS * hz - 1e-9), on = (q: Sole) => q.low < TOUCH && q.low > -DEEP, high = (q: Sole) => q.low >= CARRIES, s = (i: number) => (B[i] ? Math.max(0, B[i].t) : Infinity);
  /** first and last picture of every time it rests */ const runs: [number, number][] = []; B.forEach((q, i) => { if (!on(q) || q.slides >= SLIDES) return; const r = runs.at(-1); if (r && r[1] === i - 1) r[1] = i; else runs.push([i, i]); });
  const off = B.findIndex(high), stands = runs.filter(([a, b]) => b - a + 1 >= n), flown = (a: number) => off >= 0 && a > off, first = stands.find(([a, b]) => flown(a) || B[b].t > EARLY), [boot, to] = first ?? [-1, -1], kind: Kind = first ? (flown(boot) ? 'air' : boot ? 'turf' : 'stood') : off < 0 ? 'turf' : 'air';
  const up = first ? B.findIndex((q, i) => i > to && high(q)) : -1, next = up < 0 ? -1 : stands.find(([a]) => a > up)?.[0] ?? -1, from = kind === 'air' && s(off) <= BY ? off : 0;
  return { kind, touch: s(B.findIndex((q, i) => i >= from && on(q))), boot: s(boot), to: s(to), up: s(up), next: s(next), lock: s(B.findIndex((q) => q.t > EARLY && q.lock)), least: Math.min(...B.filter((q, i) => i >= from && q.t <= BY + 1e-6).map((q) => q.low)) };
}
/** `lands` itself, on boots made up after real ones: how each of them has to count, down between which two times, and what it does, [until s, low, slides] one after the other */
const MADE: [string, Kind, number, number, [number, number, number][]][] = [
  ['koşarken yalnız sıyırır, geç basar', 'air', 0.82, 0.86, [[0.23, 0.4, 3], [0.34, -0.003, 2], [0.82, 0.1, 8], [0.97, 0, 0], [9, 0.1, 5]]],
  ['kalkmadan basar, sonra adım atar', 'turf', 0.25, 0.29, [[0.25, 0, 2], [0.74, 0, 0.1], [0.78, 0.018, 1], [0.92, 0.05, 1.2], [9, 0, 0]]],
  ['temastan beri basar, sonra adım atar', 'stood', 0, 0.034, [[0.74, 0, 0], [0.92, 0.05, 1.2], [9, 0, 0]]],
  ['temasta basar ama hemen kalkar, geç döner', 'air', 0.85, 0.89, [[0.1, 0, 0], [0.85, 0.2, 4], [9, 0, 0]]],
  ['çimde hep kayar', 'turf', Infinity, Infinity, [[9, 0, 2]]],
], WRONG = MADE.flatMap(([name, kind, from, to, parts]) => [30, 60, 144].filter((hz) => {
  const l = lands(hz, Array.from({ length: Math.floor(WATCHED * hz) + 1 }, (_, i) => { const t = i / hz - 0.01, [, low, slides] = parts.find(([until]) => t < until)!; return { t, low, other: 0, slides, lock: false }; })); return l.kind !== kind || l.boot < from || l.boot > to || !Number.isFinite(l.least);
}).map((hz) => `${name} (${hz} kare)`));
{ const C: Case[] = []; for (const y of [0.3, 0.48, 0.7, 0.85]) for (const side of [-0.12, 0.04, 0.35]) for (const [from, run, T] of [[0, 0, 0.5], [0, 4, 0.5], [20, 6, 0.45], [-75, 0, 0.5]]) for (const left of [false, true]) { const n = C.length >> 1; C.push({ y, side: left ? -side : side, from: left ? -from : from, T, run, left, end: n % 2 ? 1 : -1, hz: [60, 30, 144][n % 3] }); }
  const L = C.map((c) => ({ c, ...take(c) })).filter((f) => f.S.length); console.log(`\n2. TOPU ALAN BACAK İNERKEN  (${C.length} havadan top: iki ayak, dururken ve koşarken, 30, 60 ve 144 kare)`); ok('basma ölçüsü bilinen izleri doğru okur', !WRONG.length, WRONG.join('; ') || `${MADE.length} iz, üç kare hızı`); ok('toplar ayakla ya da dizle alınır', L.length > C.length * 0.9, `${L.length}/${C.length}`);
  /** degrees a second its quickest joint turns between two pictures. free = in both of them it neither carries him nor is about to */
  const P = L.flatMap(({ c, S }) => S.slice(1).map((q, i) => { const o = S[i]; return { t: o.t, free: !o.down && !o.soon && !q.down && !q.soon, v: most(q.q.map((x, n) => x.angleTo(o.q[n]))) * DEG * c.hz, c }; })), all = P.filter((x) => x.t > 0.05), free = P.filter((x) => x.t > 0.1 && x.free).map((x) => x.v), top = all.reduce((a, b) => (b.v > a.v ? b : a), all[0]), fast = free.filter((v) => v > 1300).length;
  ok('havadayken hiçbir eklem savrulmaz', free.length > 0 && pick(free, 0.99) <= 1200 && fast <= free.length * 0.005, `%99 ${pick(free, 0.99).toFixed(0)}, en çok ${most(free).toFixed(0)}°/s, 1300 üstü ${fast}/${free.length} kare`);
  ok('top düşerken ve ayak basarken de sıçramaz', !!top && top.v <= 2258, top ? `en çok ${top.v.toFixed(0)}°/s (temastan ${top.t.toFixed(2)} s sonra, ${top.c.y} m, ${top.c.run} m/s, ${top.c.hz} kare; düzeltmeden önce 3417)` : '');
  // the boot itself, by its skin. `held` is what was counted here before: a boot that is locked while he stands or runs. One that waits on the turf for the other one to come down is not
  const T = L.map((f) => ({ ...f, ...lands(f.c.hz, f.B), held: f.S.some((q) => q.t > EARLY && q.down) })), inTime = (f: (typeof T)[0]) => f.boot <= BY + 1e-6, D = T.filter(inTime), late = T.filter((f) => !inTime(f)), sec = (t: number) => (t < Infinity ? t.toFixed(2) : 'yok'), who = ({ c, leg, part }: (typeof T)[0]) => `${c.y} m, ${c.side} m yanda, ${c.from}°, ${c.run} m/s, ${leg ? 'sağ' : 'sol'} ${part === 'thigh' ? 'diz' : 'ayak'}, ${c.hz} kare`, tell = (s: string) => console.log(`       ${s}`);
  ok('o ayak yeniden yere basar', D.length >= L.length * 0.95, `${D.length}/${L.length} topta taban ${BY} s içinde çimde ve en az ${LASTS} s durur, en geç ${most(D.map((f) => f.boot)).toFixed(2)}. s; geç kalan ${late.filter((f) => f.boot < Infinity).length}, ${WATCHED} s içinde hiç basmayan ${late.filter((f) => f.boot === Infinity).length}`);
  for (const [name, G] of [[`ilk ${EARLY} s içinde`, D.filter((f) => f.boot <= EARLY)], [`${EARLY} s'den sonra`, D.filter((f) => f.boot > EARLY)]] as const) { const up = G.filter((f) => f.up < Infinity), runs = up.filter((f) => f.c.run).length; tell(`${name} basan ${G.length}: ${G.length - up.length} yerde kalır, ${up.length} yeniden kalkar (${runs} koşusunu sürdürür, ${up.length - runs} dururken bir adım daha atar)`); }
  tell(`bilgi, sınanmıyor: önceki ölçü (F.lock) ${T.filter((f) => f.held).length}/${L.length}; kilitlenmeden basan ${D.filter((f) => !f.held).length}, kilitli sayılıp basmayan ${late.filter((f) => f.held).length}`);
  for (const k of ['air', 'turf', 'stood'] as const) { const G = D.filter((f) => f.kind === k); if (G.length) tell(`${KIND[k]}: ${G.length} top, ${sec(pick(G.map((f) => f.boot), 0))} ile ${sec(most(G.map((f) => f.boot)))}. s arasında, en kısa duruş ${pick(G.map((f) => f.to - f.boot + 1 / f.c.hz), 0).toFixed(2)} s`); }
  /** in time only because its boot was on the turf all along: the step after that comes down too late to count */ const stays = (f: (typeof T)[0]) => inTime(f) && f.kind !== 'air' && f.next > BY + 1e-6;
  for (const f of T) if (!f.held || !inTime(f) || stays(f)) tell(`${inTime(f) ? (stays(f) ? 'YERDE   ' : 'kilitsiz') : f.boot < Infinity ? 'GEÇ     ' : 'BASMADI '} ${who(f)}: ${KIND[f.kind]}; ilk değme ${sec(f.touch)}, basma ${f.boot < Infinity ? `${sec(f.boot)}-${sec(f.to)}` : 'yok'}, yeniden kalkma ${sec(f.up)}, sonraki basma ${sec(f.next)}, kilit ${sec(f.lock)}. s; ${BY} s içinde en alçak ${(f.least * 100).toFixed(1)} cm`);
  const hang = T.filter((f) => !f.c.run).map((f) => { let run = 0, x = 0, t = 0; for (const q of f.B) { if (q.t > BY) break; run = Math.min(q.low, q.other) < CARRIES ? 0 : run + 1 / f.c.hz; if (run > x) { x = run; t = q.t; } } return { x, t, f }; }).reduce((a, b) => (b.x > a.x ? b : a), { x: 0, t: 0, f: T[0] }); if (hang.f) tell(`bilgi, sınanmıyor: duran adamın iki tabanı birden en çok ${hang.x.toFixed(2)} s havada (${hang.t.toFixed(2)}. s; ${who(hang.f)})`); }
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exit(bad ? 1 : 0);
