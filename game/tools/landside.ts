// node --experimental-transform-types tools/landside.ts - shoulder against shoulder in many more scenes than tools/brace.ts: every step of the run, men of every size, glued to him or with a swing, on screens of 30, 60 and 144 Hz
// Do the two really touch, does anything of one go through the other, does a hand fly or end up in his own belly, how do the hips of the one who is thrown go down, and does the boot of the one who throws stay where it is.
// "önce" is what the same skin measured in most of these scenes before a shoulder went to where the other one's really is. Every limit is checked; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, hyp = Math.hypot; let R = new Rng(7), bad = 0; Math.random = () => R.next();
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
// the real Actors with real bones, as in tools/brace.ts; only the shaders and the canvas are left out
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

// ---------------------------------------------------------------- the skin of a man, where it looks, and what part of him it is
const BIN = readFileSync(new URL('../public/assets/player.bin', import.meta.url)), M = PACK.player, buf = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length) as ArrayBuffer, BONE: string[] = M.bones.map((b: any) => b.n), REST = M.bones.map((b: any) => b.j as number[]);
const at = (n: string) => M['lod0.' + n], POS = new Float32Array(buf, at('position').o, at('position').n * 3), NOR = new Int16Array(buf, at('normal').o, at('normal').n * 4), SI = new Uint8Array(buf, at('skinIndex').o, at('skinIndex').n * 4), SW = new Uint8Array(buf, at('skinWeight').o, at('skinWeight').n * 4), N = POS.length / 3;
const OF = Array.from({ length: N }, (_, i) => { let k = 0; for (let j = 1; j < 4; j++) if (SW[i * 4 + j] > SW[i * 4 + k]) k = j; return BONE[SI[i * 4 + k]]; }), UPPER = OF.map((n) => /^(chest|clav|arm)/.test(n)), PART = OF.map((n) => (/^(head|neck)/.test(n) ? 'head' : /^(fore|hand)/.test(n) ? 'hand' : /^(thigh|shin|foot|toe)/.test(n) ? 'leg' : 'trunk')), _m = new THREE.Matrix4();
interface Skin { P: Float32Array; Q: Float32Array }
function skin(a: any): Skin {
  const rig: Rig = a.view.rig, { position: r, scale, rotation } = a.view.root, P = new Float32Array(N * 3), Q = new Float32Array(N * 3), c = Math.cos(rotation.y), s = Math.sin(rotation.y), E = BONE.map((_, b) => _m.makeRotationFromQuaternion(rig.wq[b]).elements.slice());
  for (let i = 0; i < N; i++) {
    let x = 0, y = 0, z = 0, u = 0, v = 0, w = 0; const A = NOR[i * 4], B = NOR[i * 4 + 1], C = NOR[i * 4 + 2];
    for (let k = 0; k < 4; k++) { const g = SW[i * 4 + k] / 255; if (!g) continue; const b = SI[i * 4 + k], e = E[b], j = REST[b], p = rig.wp[b], X = POS[i * 3] - j[0], Y = POS[i * 3 + 1] - j[1], Z = POS[i * 3 + 2] - j[2]; x += g * (e[0] * X + e[4] * Y + e[8] * Z + p.x); y += g * (e[1] * X + e[5] * Y + e[9] * Z + p.y); z += g * (e[2] * X + e[6] * Y + e[10] * Z + p.z); u += g * (e[0] * A + e[4] * B + e[8] * C); v += g * (e[1] * A + e[5] * B + e[9] * C); w += g * (e[2] * A + e[6] * B + e[10] * C); }
    x *= scale.x; z *= scale.z; P[i * 3] = r.x + x * c + z * s; P[i * 3 + 1] = y * scale.y; P[i * 3 + 2] = r.z + z * c - x * s; Q[i * 3] = (u * c + w * s) / 32767; Q[i * 3 + 1] = v / 32767; Q[i * 3 + 2] = (w * c - u * s) / 32767;
  } return { P, Q };
}
const CELL = 0.06, FAR = 2 * CELL;
/** A inside B: how deep, m, by the two parts. And the air between their chests and upper arms, FAR = that much or more */
function meet({ P: A }: Skin, { P: B, Q }: Skin) {
  const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9], cell = (x: number, k: number) => Math.floor((x - lo[k]) / CELL), H = new Map<number, number[]>(), deep: Record<string, number> = {}; let gap = FAR;
  for (let i = 0; i < N * 3; i++) { const k = i % 3; lo[k] = Math.min(lo[k], B[i]); hi[k] = Math.max(hi[k], B[i]); } for (let i = 0; i < N; i++) { const q = cell(B[i * 3], 0) + 64 * (cell(B[i * 3 + 1], 1) + 64 * cell(B[i * 3 + 2], 2)); H.get(q)?.push(i) ?? H.set(q, [i]); }
  for (let i = 0; i < N; i++) {
    const p = [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]]; if (p.some((x, k) => x < lo[k] - FAR || x > hi[k] + FAR)) continue; const [a, b, c] = p.map(cell); let near = FAR * FAR, n = -1;
    for (let x = Math.max(0, a - 2); x <= a + 2; x++) for (let y = Math.max(0, b - 2); y <= b + 2; y++) for (let z = Math.max(0, c - 2); z <= c + 2; z++) for (const j of H.get(x + 64 * (y + 64 * z)) ?? []) { const d = (p[0] - B[j * 3]) ** 2 + (p[1] - B[j * 3 + 1]) ** 2 + (p[2] - B[j * 3 + 2]) ** 2; if (d < near) { near = d; n = j; } if (UPPER[i] && UPPER[j] && d < gap * gap) gap = Math.sqrt(d); }
    if (n < 0) continue; const d = -p.reduce((m, x, k) => m + (x - B[n * 3 + k]) * Q[n * 3 + k], 0), k = [PART[i], PART[n]].sort().join('-'); if (d > (deep[k] ?? 0)) deep[k] = d;
  } return { deep, gap };
}

// ---------------------------------------------------------------- the scenes
interface Case { /** the other one comes from: 1 = his left */ side: 1 | -1; ph: number; hz: number; /** who takes it, and who throws it */ who: number; by: number; /** m between them as he sets off */ from: number; /** the one who takes it is weak and off balance */ weak: boolean }
/** m, m/s, s since the blow */
interface Film { c: Case; down: boolean; air: number; /** the deepest overlap by the two parts */ deep: Record<string, number>; /** hips of the one who is thrown */ up: number; drop: number; /** a hand against his own hips */ hand: number; /** a hand in his own trunk */ belly: number; /** boot of the one who throws: on the run before, and while he is out of his place */ ran: number; slid: number }
const top = (a: number[]) => Math.max(0, ...a);
function play(c: Case): Film {
  R = new Rng(40); const s = new Sim({ half: 600, difficulty: 0.76, seed: 7, human: false }, [0.8, 0.8]), a = s.ps[c.who], b = s.ps[c.by], f: Film = { c, down: false, air: 9, deep: {}, up: 0, drop: 0, hand: 0, belly: 0, ran: 0, slid: 0 }, v = new V3(), w = new V3();
  s.setPhase('play'); s.set = null; s.dir = [1, -1]; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } for (const p of [a, b]) Object.assign(p, { speed: 1, skill: 0.8, vx: 8, vz: 0, face: Math.PI / 2, think: 9, ph: c.ph }); [a.power, b.power] = c.weak ? [0.76, 1.1] : [1.02, 0.96]; a.x = b.x = -20; a.z = 0; b.z = -c.from * c.side; s.ctrl = a; s.putBall(a.x + 0.6, 0); s.gain(a); a.ownT = 1; s.sinceKick = 2;
  // one shoulder, and nothing else that would get between them
  const K = s.clinch, charge = K.charge.bind(K), guide = K.guide.bind(K), barge = K.barge.bind(K); let n = 0, hit = -1, acc = 0, hips = 0; K.charge = () => false; s.tackle = s.slide = () => {}; s.skill = () => false; s.startKick = () => {}; K.barge = (p, q) => { barge(p, q); if (hit < 0) hit = n; };
  K.guide = (dt) => { for (const p of [a, b]) { p.wx = 1; p.wz = 0; p.run = true; p.shuffle = false; } if (n < 6) a.rub.poise = c.weak ? 0.3 : 1; guide(dt); };
  const A: any = new Actors(s, TEAM, TEAM), men = [A.a[a.id], A.a[b.id]], I = men[0].view.rig.idx, hands: (number[] | null)[] = [null, null, null, null], boots: (number[] | null)[] = [null, null]; A.sync(true);
  for (let i = 0; i < 0.9 * c.hz; i++) {
    for (acc += 1 / c.hz; acc >= DT - 1e-9; acc -= DT) { if (n === 6) charge(b, a); A.prev(); s.step(DT, newInput()); s.events.length = 0; n++; }
    const k = c.hz === 60 ? 1 : Math.max(0, acc / DT); A.update(1 / c.hz, k, CAM, i / c.hz, 900); const t = hit < 0 ? -1 : (n - 2 - hit + k) * DT, high = A.joint(men[0], I.hips, v).y, rise = (high - hips) * c.hz; hips = high;
    men.forEach((q, m) => ['L', 'R'].forEach((e, h) => { const o = m * 2 + h, p = A.joint(q, I['hand' + e], v), old = hands[o], hip = A.joint(q, I.hips, w), now = [p.x - hip.x, p.y - hip.y, p.z - hip.z]; if (old && n > 7 && t < 0.4) f.hand = Math.max(f.hand, hyp(...now.map((x, j) => x - old[j])) * c.hz); hands[o] = now; if (n > 7 && t < 0.25) for (const [j, r] of [['hips', 0.13], ['spine', 0.12], ['chest', 0.12]] as const) f.belly = Math.max(f.belly, r + 0.03 - p.distanceTo(A.joint(q, I[j], w))); }));
    men[1].ft.forEach((F: any, e: number) => { const old = boots[e]; if (!F.lock || Math.abs(F.pit) > 0.1) { boots[e] = null; return; } if (old && t < 0.4) { const x = hyp(F.hx - old[0], F.hz - old[1]) * c.hz; if (hyp(A.throws[b.id].x, A.throws[b.id].z) > 0.01) f.slid = Math.max(f.slid, x); else f.ran = Math.max(f.ran, x); } boots[e] = [F.hx, F.hz]; });
    if (hit < 0 || t > 0.6) continue; if (t >= -1e-6 && a.state === 'down' && a.clip.startsWith('fallside')) { f.down = true; f.up = Math.max(f.up, t < 0.4 ? rise : 0); f.drop = Math.max(f.drop, -rise); } if (t > 0.25) continue;
    const S = men.map(skin), x = meet(S[0], S[1]), y = meet(S[1], S[0]); if (t > (c.hz === 60 ? 0 : -DT) - 1e-6 && t < 0.06) f.air = Math.min(f.air, x.gap); for (const d of [x.deep, y.deep]) for (const j in d) f.deep[j] = Math.max(f.deep[j] ?? 0, d[j]);
  } return f;
}

// ---------------------------------------------------------------- what has to be true of it
const SIDES = [1, -1] as const, STEPS = [0.14, 0.37, 0.6, 0.85], ME = { who: 7, by: 18, from: 1.35, weak: true }, started = Date.now(), every = (hz: number, ph: number[], o: Partial<Case> = {}) => SIDES.flatMap((side) => ph.map((p) => play({ ...ME, side, ph: p, hz, ...o })));
const GROUPS: [string, Film[]][] = [...[60, 30, 144].map((hz): [string, Film[]] => [`devrilen, ${hz} Hz`, every(hz, STEPS)]), ['başka boylar', [[5, 20], [9, 16], [4, 14], [10, 13]].flatMap(([who, by]) => every(60, [0.14, 0.6], { who, by }))], ['yakından atılan', every(60, STEPS, { from: 1.2 })], ...[60, 30, 144].map((hz): [string, Film[]] => [`ayakta kalan, ${hz} Hz`, every(hz, [0.14, 0.6], { weak: false })])];
const cm = (x: number) => (x * 100).toFixed(1) + ' cm', ms = (x: number) => x.toFixed(1) + ' m/s', where = (f: Film) => `${f.c.side > 0 ? 'soldan' : 'sağdan'}, adım ${f.c.ph}, ${f.c.who}/${f.c.by}, ${f.c.hz} Hz`;
const ok = (name: string, F: Film[], of: (f: Film) => number, most: number, say: (x: number) => string, was = '') => { const f = F.reduce((a, b) => (of(b) > of(a) ? b : a)), good = of(f) < most; if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(44)} en çok ${say(of(f))}, sınır ${say(most)}${was && `, önce ${was}`} (${where(f)})`); }, into = (re: RegExp) => (f: Film) => top(Object.entries(f.deep).filter(([k]) => re.test(k)).map(([, x]) => x));
for (const [name, F] of GROUPS) console.log(`${name.padEnd(22)} ${F.length} sahne, ${F.filter((f) => f.down).length} yana düşen; boşluk ${F.map((f) => (f.air * 100).toFixed(1)).join(' ')} cm`);
const ALL = GROUPS.flatMap(([, F]) => F), DOWN = ALL.filter((f) => f.down);
console.log('\nTemas'); ok('darbede omuzlar buluşuyor', ALL, (f) => f.air, 0.08, cm, '12 cm ve üstü');
ok('eli ötekinin gövdesinden geçmiyor', ALL, into(/^hand-trunk/), 0.06, cm, '11.9 cm'); ok('gövdeler ve üst kollar iç içe girmiyor', ALL, into(/^trunk-trunk/), 0.06, cm); ok('baş ötekine girmiyor', ALL, into(/head/), 0.04, cm, '5.1 cm');
console.log('Kollar ve ayaklar'); ok('eli savrulmuyor', ALL, (f) => f.hand, 15 /* his run and his fall alone, with no one to give way to, are 14.4 */, ms); ok('eli kendi gövdesine girmiyor', ALL, (f) => f.belly, 0.05, cm); ok('omuz atanın bastığı ayak koşudaki kadar yerinde', ALL, (f) => f.slid - f.ran, 0.3, ms);
console.log('Düşüş'); ok('kalça darbede yukarı zıplamıyor', DOWN, (f) => f.up, 0.6, ms, '2.6 m/s'); ok('kalça taş gibi inmiyor', DOWN, (f) => f.drop, 4.2, ms, '4.9 m/s');
if (DOWN.length < 30) { bad++; console.log(`  HATA yalnız ${DOWN.length} düşüş`); }
console.log(`\n${bad ? `${bad} HATA` : 'hepsi tamam'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
