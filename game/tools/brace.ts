// node --experimental-transform-types tools/brace.ts - shoulder against shoulder on the real bones and the real skin: do they touch when it counts, how does he go down, what holds him while he lies and gets up, and does the stronger one stay on his feet
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot; let R = new Rng(7), bad = 0; Math.random = () => R.next();
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
// the real Actors with real bones; only the shaders and the canvas are left out
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
const top = (a: number[]) => Math.max(-9, ...a), least = (a: number[]) => Math.min(9, ...a);

// ---------------------------------------------------------------- his skin, point by point, and the bone each of them belongs to
const BIN = readFileSync(new URL('../public/assets/player.bin', import.meta.url)), M = PACK.player, buf = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length) as ArrayBuffer, BONE: string[] = M.bones.map((b: any) => b.n), REST = M.bones.map((b: any) => new V3(...(b.j as [number, number, number])));
const at = (n: string) => M['lod0.' + n], POS = new Float32Array(buf, at('position').o, at('position').n * 3), SI = new Uint8Array(buf, at('skinIndex').o, at('skinIndex').n * 4), SW = new Uint8Array(buf, at('skinWeight').o, at('skinWeight').n * 4), N = POS.length / 3;
const OF = Array.from({ length: N }, (_, i) => { let k = 0; for (let j = 1; j < 4; j++) if (SW[i * 4 + j] > SW[i * 4 + k]) k = j; return BONE[SI[i * 4 + k]]; }), part = (re: RegExp) => OF.flatMap((n, i) => (re.test(n) ? [i] : []));
const P = { upper: part(/^(chest|clav|arm)/), reach: part(/^(chest|clav|arm|fore|hand)/), head: part(/^(head|neck)/), body: part(/^(hips|spine|chest|clav|thigh|shin|foot|toe)/), hip: part(/^(hips|thigh)/), boot: ['L', 'R'].map((s) => part(new RegExp(`^(foot|toe)${s}`))), palm: ['L', 'R'].map((s) => part(new RegExp(`^hand${s}`))) }, t1 = new V3(), t2 = new V3();
const skin = (a: any) => { const G: Rig = a.view.rig, r = a.view.root, o = new Float32Array(N * 3), c = Math.cos(r.rotation.y), s = Math.sin(r.rotation.y); for (let i = 0; i < N; i++) { t2.set(0, 0, 0); for (let k = 0; k < 4; k++) { const w = SW[i * 4 + k] / 255, b = SI[i * 4 + k]; if (w) t2.addScaledVector(t1.set(POS[i * 3], POS[i * 3 + 1], POS[i * 3 + 2]).sub(REST[b]).applyQuaternion(G.wq[b]).add(G.wp[b]), w); } t2.multiply(r.scale); o[i * 3] = r.position.x + t2.x * c + t2.z * s; o[i * 3 + 1] = t2.y; o[i * 3 + 2] = r.position.z + t2.z * c - t2.x * s; } return o; };
const low = (S: Float32Array, p: number[]) => { let m = 9; for (const i of p) m = Math.min(m, S[i * 3 + 1]); return m; }, gap = (A: Float32Array, p: number[], B: Float32Array, q: number[]) => { let m = 99; for (const i of p) for (const j of q) { const x = A[i * 3] - B[j * 3], y = A[i * 3 + 1] - B[j * 3 + 1], z = A[i * 3 + 2] - B[j * 3 + 2], d = x * x + y * y + z * z; if (d < m) m = d; } return Math.sqrt(m); };

// ---------------------------------------------------------------- two men at a sprint
interface Case { /** where the other one comes from: 1 = from his left */ side: 1 | -1; /** the step he is in */ ph: number; /** muscle of the two, and what is left of his balance */ power: [number, number]; poise: number; hz?: number }
type J3 = [number, number, number];
/** one picture. Metres, degrees, seconds since the blow */
interface Shot { t: number; state: string; clip: string; J: Record<string, J3>; /** pace the simulation gives him */ v: number; tilt: number; low: number; hip: number; head: number; palm: number[]; boot: number[]; /** while they are at each other: air between chest and upper arms of the two, and between him and the head of the one who throws the shoulder */ touch: number; brow: number }
interface Film { c: Case; s: Shot[]; foul: boolean; /** every number of the match, step by step */ sim: string }
const print = (s: Sim) => { let h = 2166136261; for (const x of [...s.ps.flatMap((p) => [p.x, p.z, p.face, p.t]), s.ball.x, s.ball.y, s.ball.z, s.ball.vx, s.rng.s]) h = Math.imul(h ^ (Math.round(x * 1e6) | 0), 16777619) >>> 0; return h.toString(36); };
function play(c: Case, drawn = true): Film {
  R = new Rng(40); const s = new Sim({ half: 600, difficulty: 0.76, seed: 7, human: false }, [0.8, 0.8]), a = s.ps[7], b = s.ps[18], hz = c.hz ?? 60, f: Film = { c, s: [], foul: false, sim: '' }, v = new V3();
  s.setPhase('play'); s.set = null; s.dir = [1, -1]; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } for (const p of [a, b]) Object.assign(p, { speed: 1, skill: 0.8, vx: 8, vz: 0, face: Math.PI / 2, think: 9, ph: c.ph }); [a.power, b.power] = c.power; a.x = b.x = -20; a.z = 0; b.z = -1.35 * c.side; s.ctrl = a; s.putBall(a.x + 0.6, 0); s.gain(a); a.ownT = 1; s.sinceKick = 2;
  // one shoulder, and nothing else that would get between them
  const K = s.clinch, charge = K.charge.bind(K), guide = K.guide.bind(K), barge = K.barge.bind(K); let n = 0, hit = -1, acc = 0; K.charge = () => false; s.tackle = s.slide = () => {}; s.skill = () => false; s.startKick = () => {}; K.barge = (p, q) => { barge(p, q); if (hit < 0) hit = n; };
  K.guide = (dt) => { for (const p of [a, b]) { p.wx = 1; p.wz = 0; p.run = true; p.shuffle = false; } if (n < 6) a.rub.poise = c.poise; guide(dt); };
  const A: any = drawn ? new Actors(s, TEAM, TEAM) : null; A?.sync(true);
  for (let i = 0; i < 2.6 * hz; i++) {
    for (acc += 1 / hz; acc >= DT - 1e-9; acc -= DT) { if (n === 6) charge(b, a); A?.prev(); s.step(DT, newInput()); for (const e of s.events) if (e.e === 'foul') f.foul = true; s.events.length = 0; n++; f.sim += print(s); }
    if (!A) continue; const k = hz === 60 ? 1 : Math.max(0, acc / DT); A.update(1 / hz, k, CAM, i / hz, 900);
    const q = A.a[a.id], S = skin(q), J = Object.fromEntries(BONE.map((m, j) => [m, A.joint(q, j, v).toArray() as J3])), t = hit < 0 ? -1 : (n - 2 - hit + k) * DT, O = t > (hz === 60 ? 0 : -DT) - 1e-6 && t < 0.06 ? skin(A.a[b.id]) : null;      // on other screens the blow falls between two pictures
    f.s.push({ t, state: a.state, clip: a.clip, J, v: hyp(a.vx, a.vz), tilt: DEG * Math.acos((J.neck[1] - J.hips[1]) / hyp(...J.neck.map((x, k) => x - J.hips[k]))), low: low(S, P.body), hip: low(S, P.hip), head: low(S, P.head), palm: P.palm.map((p) => low(S, p)), boot: P.boot.map((p) => low(S, p)), touch: O ? gap(S, P.upper, O, P.upper) : 9, brow: O ? gap(S, P.reach.concat(P.head), O, P.head) : 9 });
  }
  return f;
}
/** m/s of a joint over the grass and of the hips upwards, over about 1/60 s on every screen */
const span = (f: Film) => Math.max(1, Math.round((f.c.hz ?? 60) / 60)), slip = (f: Film, i: number, j: string) => { const n = span(f), a = f.s[i - n].J[j], b = f.s[i].J[j]; return hyp(b[0] - a[0], b[2] - a[2]) / n * (f.c.hz ?? 60); }, climb = (f: Film, i: number) => (f.s[i].J.hips[1] - f.s[i - span(f)].J.hips[1]) / span(f) * (f.c.hz ?? 60);
/** how much he moves in himself: mean pace of all joints against his hips, m/s */
const alive = (f: Film, i: number) => { const h = (n: number, j: string) => f.s[n].J[j].map((x, k) => x - f.s[n].J.hips[k]); return BONE.reduce((m, j) => { const a = h(i - 1, j), b = h(i, j); return m + hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]); }, 0) / BONE.length * (f.c.hz ?? 60); };
/** a fall in numbers. Metres, m/s, seconds since the blow */
interface Fall { touch: number; brow: number; /** most air under a man who is already going over */ hover: number; /** how fast his hips come down, when his hand and when they are there */ drop: number; hand: number; hips: number; /** longest time without a movement on the ground, and how much of it a palm is on the turf */ still: number; palms: number; /** how fast his hips go up, how much of that something carries him, and how far the boot under him slides */ up: number; held: number; slide: number; deep: number; end: number }
function judge(f: Film): Fall {
  const hz = f.c.hz ?? 60, S = f.s, down = S.map((q, i) => ({ q, i })).filter(({ q }) => q.t >= -1e-6 && q.state === 'down'), first = (g: (q: Shot) => boolean) => down.find(({ q }) => g(q))?.q.t ?? 9, lies = first((q) => q.hip < 0.02);
  const ground = down.filter(({ q }) => q.t > lies && q.J.hips[1] < 0.5), rises = down.filter(({ q }) => q.t > lies + 0.05 && q.J.hips[1] > 0.3 && q.J.hips[1] < 0.95), stands = down.filter(({ q }) => q.t > lies && q.v < 0.3 && q.J.hips[1] > 0.62), lead = f.c.side > 0 ? 'footL' : 'footR';
  const carried = (q: Shot) => Math.min(...q.palm, ...q.boot) < 0.03 || Math.min(q.J.shinL[1], q.J.shinR[1]) < 0.13; let still = 0, run = 0; for (const { q, i } of down) { if (q.t < lies || q.J.hips[1] > 0.95) continue; run = alive(f, i) < 0.6 ? run + 1 / hz : 0; still = Math.max(still, run); }
  return { touch: least(S.map((q) => q.touch)), brow: least(S.map((q) => q.brow)), hover: top(down.filter(({ q }) => q.tilt > 40).map(({ q }) => q.low)), drop: -least(down.map(({ i }) => climb(f, i))), hand: first((q) => q.palm[f.c.side > 0 ? 1 : 0] < 0.03), hips: lies, still, palms: ground.filter(({ q }) => Math.min(...q.palm) < 0.03).length / (ground.length || 1),
    up: top(rises.map(({ i }) => climb(f, i))), held: rises.filter(({ q }) => carried(q)).length / (rises.length || 1), slide: top(stands.map(({ i }) => slip(f, i, lead))), deep: -least(down.map(({ q }) => Math.min(q.low, q.head))), end: down.at(-1)?.q.J.hips[1] ?? 0 };
}

// ---------------------------------------------------------------- what has to be true of it
const FALL = { power: [0.76, 1.1] as [number, number], poise: 0.3 }, UP = { power: [1.02, 0.96] as [number, number], poise: 1 }, every = (o: Omit<Case, 'side' | 'ph'>): Case[] => ([1, -1] as const).flatMap((side) => [0.14, 0.6].map((ph) => ({ side, ph, ...o })));
/** worst of the four with the clips as they were, measured the same way at 60 Hz; touch: floored by the shoulder at 30, 60 and 144 Hz, and still on his feet */
const WAS = { touch: { 30: 0.11, 60: 0.17, 144: 0.23, up: 0.28 }, hover: 0.13, drop: 6.7, still: 0.47, palms: 0.35, up: 3.7, slide: 1.3 };
const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(48)} ${note}`); }, cm = (x: number) => (x * 100).toFixed(0) + ' cm', ms = (x: number) => x.toFixed(1) + ' m/s', sec = (x: number) => x.toFixed(2) + ' s', all = (a: Fall[], k: keyof Fall) => a.map((x) => x[k]);
function falls(F: Film[], hz: 30 | 60 | 144) {
  const J = F.map(judge), w = (k: keyof Fall) => top(all(J, k)), l = (k: keyof Fall) => least(all(J, k));
  // (on a fast screen both are a little behind in their lean: the rest of what was 23 cm there)
  ok('darbede omuzlar buluşuyor', w('touch') < (hz === 144 ? 0.12 : 0.08), `gövde ve üst kol arası en çok ${cm(w('touch'))}, önce ${cm(WAS.touch[hz])}`);
  ok('omuz atanın başı rakibe girmiyor', l('brow') > 0.02, `en yakın ${cm(l('brow'))}`);
  ok('devrilirken havada asılı kalmıyor', w('hover') < 0.04, `altındaki boşluk en çok ${cm(w('hover'))}, önce ${cm(WAS.hover)}`);
  ok('önce eli, sonra kalçası yerde', J.every((x) => (x.hand < x.hips || (hz === 30 && x.hand === x.hips) /* both in the same picture */) && x.hips < 0.6), `el ${sec(w('hand'))}, kalça ${sec(w('hips'))}`);
  ok('kalçası taş gibi inmiyor', w('drop') < 4.5, `en çok ${ms(w('drop'))}, önce ${ms(WAS.drop)}`);
  ok('yerde donuk resim yok', w('still') < 0.15, `kıpırtısız en uzun ${sec(w('still'))}, önce ${sec(WAS.still)}`);
  ok('yerdeyken avucu çimde', l('palms') > 0.9, `sürenin %${(l('palms') * 100).toFixed(0)}'i, önce %${(WAS.palms * 100).toFixed(0)}`);
  ok('kalkarken yukarı süzülmüyor', w('up') < 2.5 && l('held') === 1, `kalça en çok ${ms(w('up'))}, önce ${ms(WAS.up)}; altında hep el, diz veya krampon var`);
  ok('kalktığı ayak kaymıyor', w('slide') < 0.6, `en çok ${ms(w('slide'))}, önce ${ms(WAS.slide)}`);
  ok('çime gömülmüyor, sonunda ayakta', w('deep') < 0.08 && l('end') > 0.95, `en derin ${cm(w('deep'))}, kalça sonunda ${cm(l('end'))}`);
}
const F = every(FALL).map((c) => play(c)), U = every(UP).map((c) => play(c)), clips = new Set(F.flatMap((f) => f.s.filter((q) => q.state === 'down').map((q) => q.clip)));
console.log('omuzla yere inen: iki yön, iki adım'); falls(F, 60);
ok('iki yönün de düşüşü oynuyor, faul yok', clips.size === 2 && clips.has('fallside') && clips.has('fallside_M') && !F.some((f) => f.foul), [...clips].join(', '));
for (const hz of [30, 144] as const) { console.log(`aynı düşüş ${hz} Hz ekranda`); falls(([1, -1] as const).map((side) => play({ side, ph: 0.14, ...FALL, hz })), hz); }
console.log('güçlü olan ayakta kalır');
{ const J = U.map(judge), tilt = top(U.flatMap((f) => f.s.filter((q) => q.t >= 0 && q.t < 0.6).map((q) => q.tilt)));
  ok('düşmüyor, faul yok', U.every((f) => !f.foul && f.s.every((q) => q.state !== 'down')), `gövdesi en çok ${tilt.toFixed(0)}° yatıyor`);
  ok('darbede omuzlar buluşuyor', top(all(J, 'touch')) < 0.16, `en çok ${cm(top(all(J, 'touch')))}, önce ${cm(WAS.touch.up)}`);
  ok('omuz atanın başı rakibe girmiyor', least(all(J, 'brow')) > 0.02, `en yakın ${cm(least(all(J, 'brow')))}`); }
console.log('simülasyon'); ok('resim çizilse de çizilmese de aynı maç', [...F, ...U].every((f) => play(f.c, false).sim === f.sim), `${F.length + U.length} sahne, her adımda bütün sayılar`);
console.log(bad ? `\n${bad} HATA` : '\nhepsi tamam'); process.exitCode = bad ? 1 : 0;