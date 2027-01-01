// node tools/goaltraffic.ts - a shot, a keeper in the air and somebody who runs across him: does the save stay his, and does it look like one?
// Every scene is played twice, as the game is and without Rescue.makeWay (taken out from here, the game knows no switch for it). The dice are others than those of tools/divepath.ts: what holds there has to hold here as well.
// 1. who gets to the ball: gloves, the man on the run, nobody  2. what becomes of a save  3. the picture, on the skeletons: gloves at the ball, bodies that do not jump, nobody in the way of the hands
// A ball that is caught or palmed is measured from the wrist. At the fingertips the wrist says nothing, a hand is as long as the limit: there it is the real skin of the glove against the ball that is drawn, in the step they meet, in mm.
// Limits are written here on purpose. The exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Fingers, handOver, SMALL } from '../src/player/fingers.ts';
import { Rig } from '../src/player/pose.ts';

const G = globalThis as any, V3 = THREE.Vector3, DT = 1 / 60, IDLE = newInput(), hyp = Math.hypot; let R = new Rng(7), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };

// ------------------------------------------------------------------ the skeletons, without a browser (as in tools/divepath.ts)
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
G.__view = (look: any) => {
  const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length), bones = PACK[look.keeper ? 'keeper' : 'player'].bones, rig = new Rig(bones); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk);
  if (look.keeper) draw(() => { root.add(rig.bones.root); rig.fingers = new Fingers([rig.bones.by.handL, rig.bones.by.handR], bones); });      // as in player/view.ts. A new bone throws dice for its name, and those of the picture have to stay as they were without them
  return { look, root, rig, u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } };
};
G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
registerHooks({
  resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)),
  load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)),
});
const { Actors } = await import('../src/game/actors.ts'), { drawn } = await import('../src/game/beaten.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
/** the picture has dice of its own: whoever looks on does not change the match */
const draw = (f: () => void) => { const own = R; R = new Rng(9); f(); R = own; };
const joint = (A: any, id: number, n: string) => { const a = A.a[id]; return A.joint(a, a.view.rig.idx[n], new V3(), 0, n === 'head' ? 0.1 : 0, 0) as THREE.Vector3; };
/** metres from a point to the line between two joints */
const apart = (o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) => { const d = b.clone().sub(a), k = Math.max(0, Math.min(1, o.clone().sub(a).dot(d) / (d.lengthSq() || 1))); return o.distanceTo(a.clone().addScaledVector(d, k)); };
/** a body as the ball and a hand meet it: from joint to joint, and how thick it is there, m */
const PARTS: [string, string, number][] = [['hips', 'neck', 0.14], ['head', 'head', 0.11], ['thighL', 'shinL', 0.075], ['thighR', 'shinR', 0.075]];
const inside = (A: any, id: number, o: THREE.Vector3, r: number) => Math.max(...PARTS.map(([a, b, w]) => w + r - apart(o, joint(A, id, a), joint(A, id, b))));

// ------------------------------------------------------------------ the skin of his gloves, on the small bones of his fingers too, the way the graphics card draws it (as in tools/joyhands.ts)
const KEEPER = PACK.keeper, BIN = readFileSync(new URL('../public/assets/keeper.bin', import.meta.url)), BUF = BIN.buffer.slice(BIN.byteOffset, BIN.byteOffset + BIN.length) as ArrayBuffer;
const NB: number = KEEPER.bones.length, INV = Rig.inverses(KEEPER.bones), HANDS: number[] = ['handL', 'handR'].map((n) => KEEPER.bones.findIndex((b: any) => b.n === n)), TRI = new THREE.Triangle(), SPOT = new V3();
/** both gloves in the mesh for near by and replays, and in the one for far away. T = their triangles, `most` = the bone with the largest share in a corner */
const GLOVES = ['lod0', 'lod1'].map((lod) => {
  const of = (n: string) => KEEPER[`${lod}.${n}`], P = new Float32Array(BUF, of('position').o, of('position').n * 3), I = new Uint8Array(BUF, of('skinIndex').o, of('skinIndex').n * 4), W = new Uint8Array(BUF, of('skinWeight').o, of('skinWeight').n * 4), ix = new Uint32Array(BUF, of('index').o, of('index').n);
  const most = (i: number) => { let m = i * 4; for (let j = m + 1; j < i * 4 + 4; j++) if (W[j] > W[m]) m = j; return I[m]; }, T: number[][] = []; for (let t = 0; t < ix.length; t += 3) { const c = [ix[t], ix[t + 1], ix[t + 2]]; if (c.every((i) => HANDS.includes(most(i)))) T.push(c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4, true)); handOver(g, KEEPER.bones); return { P, I, W, T, most };
});
/** the small bones of one hand, in the order of fingers.ts */
const PART = ['parmak kökü', 'parmak ortası', 'parmak ucu', 'başparmak', 'başparmak ucu'];
interface Touch {
  /** m of air between the ball and the nearest skin of his gloves, less than nothing = so deep are they in it: all of both, only their fingers, and all of both in the mesh for far away */ air: number; fingers: number; far: number;
  /** where that is, and how far from the wrist along the sculpted hand, m */ glove: string; part: string; along: number; /** how far these hands are from the ones `joint` looks at, m */ off: number;
}
function touch(A: any, id: number): Touch {
  const a = A.a[id], { root, rig } = a.view, inv = [...INV, ...rig.fingers.inverses]; root.updateMatrixWorld(true); const M: THREE.Matrix4[] = [...rig.list, ...rig.fingers.list].map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, inv[i]));
  const [near, far] = GLOVES.map(({ P, I, W, T, most }) => {
    const done = new Map<number, THREE.Vector3>(), skin = (i: number) => { let o = done.get(i); if (!o) { done.set(i, (o = new V3())); for (let j = i * 4; j < i * 4 + 4; j++) if (W[j]) o.addScaledVector(SPOT.fromArray(P, i * 3).applyMatrix4(M[I[j]]), W[j] / 255); } return o; };
    let air = Infinity, fingers = Infinity, at = 0; for (const c of T) {
      const [p, q, r] = c.map(skin); TRI.set(p, q, r).closestPointToPoint(A.ball, SPOT); const d = SPOT.distanceTo(A.ball) - F.BALL; if (d < fingers && c.some((i) => most(i) >= NB)) fingers = d; if (d < air) { air = d; at = c.reduce((m, i) => (skin(i).distanceTo(SPOT) < skin(m).distanceTo(SPOT) ? i : m)); }
    }
    // from the resting body into the hand, as `handOver` does it: along it, and out of its palm
    const small = most(at) - NB, s = small < 0 ? HANDS.indexOf(most(at)) : Math.floor(small / (SMALL / 2)), J = KEEPER.bones[HANDS[s]].j, x = (s ? -1 : 1) * (P[at * 3] - J[0]), y = P[at * 3 + 1] - J[1];
    return { air, fingers, glove: s ? 'sağ' : 'sol', part: small >= 0 ? PART[small % (SMALL / 2)] : x + y < 0 ? 'avuç' : 'el sırtı', along: Math.SQRT1_2 * (x - y) };
  });
  return { ...near, far: far.air, off: Math.max(...HANDS.map((h) => A.joint(a, h, new V3(), 0, -0.1, 0).distanceTo(new V3(0, -0.1, 0).applyMatrix4(rig.list[h].matrixWorld)))) };
}

// ------------------------------------------------------------------ scenes
const flies = (g: Pl) => g.state === 'dive' && !!g.save && ['low', 'mid', 'top'].includes(g.save.kind) && g.t < g.save.land;
interface Told {
  n: number; own: boolean; kind: string; near: number; /** the first thing that happens to the shot, by whom, and the ball then */ first: string; by: 'eldiven' | 'koşan' | ''; ball: string; step: number;
  /** what he did: held, palmed, fingertips; and where it was a moment later */ how: string; end: string; goal: boolean;
  /** metres in front of the place where the gloves would have been that the man on the run has got to it, when the keeper would have had it */ stolen: number;
  /** the picture: gloves to the ball at the save, how deep his hands, or the ball before the save, are in the other one, and how far a joint gets in one step, m */ gap: number; hand: number; through: number; jump: number; part: string;
  /** the movement he has saved it with (`kind` is the dive he began with), and at the fingertips: the clip that is drawn, his skin at the ball, and how far the ball that is drawn is from where they have met, m */ met: string; clip: string; touch: Touch | null; astray: number;
}
let CAST: any = null;
/** Three men: the keeper, whoever has shot, and one on the run. null = nobody dives */
function scene(n: number, was: boolean): Told | null {
  R = new Rng(70000 + n * 3); const t = n & 1, s = new Sim({ half: 600, difficulty: [0.45, 0.76, 0.95][n % 3], seed: 41000 + n, human: false }, [0.8, 0.8]); if (was) (s.rescue as any).makeWay = () => {}; s.dir = (n & 2) > 0 === (t === 0) ? [1, -1] : [-1, 1];
  const d = s.dir[t], b = s.ball, g = s.gk(t), rival = n % 4 === 3, by = s.mates(1 - t)[9], p = rival ? s.mates(1 - t)[10] : s.mates(t)[1 + (n % 7)]; s.setPhase('play'); s.set = null; s.now = 9; for (const q of s.ps) q.off = q !== g && q !== by && q !== p;
  const from = R.range(9, 24), z0 = R.range(-10, 10), L = hyp(from, z0), out = 1 / L + 0.09, to = R.range(-3.5, 3.5), pace = R.range(18, 31), put = (q: Pl, u: number, z: number, vu = 0, vz = 0) => Object.assign(q, { x: d * (u - F.HX), z, vx: d * vu, vz, face: Math.atan2(vu || vz ? d * vu : d * (q === by ? -1 : 1), vz) });
  put(by, from + 0.5, z0); by.cool = 1; put(g, from * out, z0 * out); const a = R.range(-1.9, 1.9), far = R.range(0.8, 3.2), v = R.range(0, 6.5), off = R.range(-0.7, 0.7); put(p, from * out + Math.cos(a) * far, z0 * out + Math.sin(a) * far, -Math.cos(a + off) * v, -Math.sin(a + off) * v); if (p.x * d < 0.3 - F.HX) return null;
  s.putBall(d * (from - F.HX), z0); (s as any).launch(-d * F.HX, R.range(0.15, 2.35), to, hyp(from, to - z0) / pace); b.last = by; b.lastTeam = by.team; s.sinceKick = 0; s.turnedAt = s.now; g.react = R.range(0.1, 0.19); b.shot = { by, t: 0, on: false, fine: false, dist: from, pen: false }; s.lastShot = { by, t: s.now }; b.y += 0.01; s.events.length = 0;
  const r: Told = { n, own: !rival, kind: '', near: 9, first: '', by: '', ball: '', step: -1, how: '', end: 'oyunda', goal: false, stolen: -1, gap: -1, hand: -9, through: -9, jump: 0, part: '', met: '', clip: '', touch: null, astray: 0 }; let A: any = null, wants: Pl['save'] = null, last: Record<string, THREE.Vector3> = {}, saved = -1; draw(() => { A = CAST ??= new Actors(s, TEAM, TEAM); A.sim = s; A.sync(true); for (let k = 20; k; k--) A.update(DT, 1, CAM, -k * DT, 900); /* nothing is left of the scene before */ });
  for (let i = 0; i < 110; i++) {
    A.prev(); const X = b.x, Y = b.y, Z = b.z; s.step(DT, IDLE); draw(() => A.update(DT, 1, CAM, i * DT, 900)); if (flies(g)) { r.kind ||= g.save!.kind; r.near = Math.min(r.near, hyp(p.x - g.x, p.z - g.z)); if (!g.save!.done && g.save!.out !== 'miss') wants = g.save; }
    for (const e of s.events) {
      const who = 'p' in e ? e.p : null; if (r.step < 0 && ['save', 'block', 'touch', 'kick', 'goal', 'miss', 'post'].includes(e.e)) { r.step = i; r.first = e.e; r.by = e.e === 'save' ? 'eldiven' : who === p ? 'koşan' : ''; r.ball = [i, b.x, b.y, b.z, b.vx, b.vy, b.vz].join(); if (r.by === 'koşan' && r.own && wants && !wants.done) r.stolen = hyp(X - wants.x, Y - wants.y, Z - wants.z); }
      if (e.e === 'save' && saved < 0) { saved = i; r.how = e.caught ? 'tuttu' : g.save!.out === 'tip' ? 'parmak ucu' : 'avuç'; const c = new V3(g.save!.x, g.save!.y, g.save!.z), H = ['handL', 'handR'].map((h) => joint(A, g.id, h)); r.gap = Math.min(...H.map((h) => h.distanceTo(c))); r.hand = Math.max(...H.map((h) => inside(A, p.id, h, 0.045))); r.met = e.kind; if (r.how === 'parmak ucu') { r.clip = drawn(g, g.save!); r.touch = touch(A, g.id); r.astray = A.ball.distanceTo(c); } }
      if (e.e === 'goal') { r.goal = true; r.end = 'gol'; }
    }
    s.events.length = 0; if (r.kind && r.step < 0 && hyp(b.x - p.x, b.z - p.z) < 1) r.through = Math.max(r.through, inside(A, p.id, new V3(b.x, b.y, b.z), F.BALL));
    if (r.kind && s.phase === 'play' && hyp(p.x - g.x, p.z - g.z) < 2.5) { const now: typeof last = {}; for (const q of [g, p]) for (const j of ['hips', 'footL', 'footR', 'handL', 'handR']) { const k = `${q === g ? 'kaleci' : 'koşan'} ${j}`; now[k] = joint(A, q.id, j); const m = last[k] ? now[k].distanceTo(last[k]) : 0; if (m > r.jump) { r.jump = m; r.part = `${k}, ${q.state} ${q.clip}, adım ${i}`; } } last = now; } else last = {};
    if (saved >= 0 && s.phase !== 'play' && r.end === 'oyunda') r.end = s.set?.kind === 'corner' ? 'korner' : s.phase; if (saved >= 0 && i > saved + 3 && r.end === 'oyunda' && b.last !== g && b.owner?.idx) r.end = 'ikinci temas';
  }
  return r.kind ? r : null;
}

const N = 1500, pairs = Array.from({ length: N }, (_, n) => ({ n, a: scene(n, true), b: scene(n, false) })).filter((r): r is { n: number; a: Told; b: Told } => !!r.a && !!r.b), close = pairs.filter((r) => r.a.near < 1.1 || r.b.near < 1.1), A = close.map((r) => r.a), B = close.map((r) => r.b);
const count = (x: Told[], f: (r: Told) => boolean) => x.filter(f).length, both = (f: (r: Told) => boolean) => `${count(A, f)} → ${count(B, f)}`, saves = (r: Told) => r.by === 'eldiven';
console.log(`${pairs.length} dalış, yakınından geçilen ${close.length} (önce = kaçma hamlesi olmadan → şimdi)\n1. Topa kim değiyor`);
console.log(`  eldiven ${both(saves)}, koşan ${both((r) => r.by === 'koşan')} (kendi adamı ${both((r) => r.by === 'koşan' && r.own)}), gol ${both((r) => r.goal)}`);
const steals = (m: number) => (r: Told) => r.stolen >= 0 && r.stolen < m, goals = (r: Told) => r.goal; ok('kendi adamı kalecinin alacağı topa eldivenlerin dibinde girmez', count(B, steals(1)) <= count(A, steals(1)) * 0.6, `1 m içinde ${both(steals(1))}, 2 m içinde ${both(steals(2))}`); ok('gol sayısı oynamaz', Math.abs(count(B, goals) - count(A, goals)) <= count(A, goals) * 0.05, both(goals));
const kept = close.filter((r) => saves(r.a) && r.a.ball === r.b.ball).length; ok('eski kurtarışlar aynı kalır', kept >= count(A, saves) * 0.95 && count(B, saves) >= count(A, saves), `${kept}/${count(A, saves)}`);
for (const r of close) if (saves(r.a) && r.a.ball !== r.b.ball) console.log(`    #${r.n} ${r.a.kind} ${r.a.own ? 'kendi' : 'rakip'}: ${r.a.step} ${r.a.how} ${r.a.end} → ${r.b.step} ${r.b.first} ${r.b.by} ${r.b.how} ${r.b.end} ${r.b.stolen.toFixed(2)}`);
console.log('2. Kurtarış ne oluyor'); for (const k of ['tuttu', 'avuç', 'parmak ucu']) { const x = B.filter((r) => r.how === k), e: Record<string, number> = {}; for (const r of x) e[r.end] = (e[r.end] ?? 0) + 1; console.log(`  ${k.padEnd(12)} ${String(x.length).padStart(4)}: ${Object.entries(e).map(([q, m]) => `${q} ${m}`).join(', ')}`); }
console.log('3. Resim'); const part = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, cm = (m: number) => `${(m * 100).toFixed(0)} cm`, S = B.filter(saves);
/** every save is in one of the two: fingertips by the skin, all others by the wrist. A leg or a body in the way is none of the fingers' business, whatever it is called */
const tips = S.filter((r) => r.how === 'parmak ucu' && !['leg', 'block'].includes(r.met)), others = S.filter((r) => !tips.includes(r)), tally = (x: string[]) => Object.entries(x.reduce((e: Record<string, number>, k) => ({ ...e, [k]: (e[k] ?? 0) + 1 }), {})).map(([k, m]) => `${k} ${m}`).join(', ') || 'yok';
const gap = others.map((r) => r.gap), jump = B.map((r) => r.jump), hand = (r: Told) => r.hand > 0.05, through = (r: Told) => r.through > 0.08;
console.log(`  ölçülen kurtarışlar: bilekten ${others.length} (${tally(others.map((r) => r.met))}), parmak ucunda deriden ${tips.length} (${tally(tips.map((r) => r.met))})`);
ok('kurtarışta eldiven topun yanında' /* wrist to the middle of the ball */, part(gap, 1) < 0.22, `avuç ve yakalama: ortanca ${cm(part(gap, 0.5))}, en çok ${cm(part(gap, 1))}`);
{
  /** m. Air nobody sees between a glove and a ball with seams; and half as thick as a finger of the glove is (art/body.py): deeper than that the middle of the finger is in the ball */ const AIR = 0.005, DEEP = 0.012;
  const mm = (m: number) => `${(m * 1000).toFixed(1)} mm`, air = (r: Told) => r.touch!.air, wide = [...tips].sort((x, y) => air(y) - air(x)), at = (r?: Told) => (r ? `${mm(Math.abs(air(r)))} ${air(r) < 0 ? 'gömülü' : 'boşluk'} (#${r.n} adım ${r.step})` : 'örnek yok'), most = (f: (r: Told) => number) => mm(Math.max(...tips.map(f))), good = (r: Told) => air(r) <= AIR && air(r) >= -DEEP;
  ok('ölçülen eldiven ve top, çizilenin kendisi', tips.length > 0 && tips.every((r) => r.touch!.off < 5e-4 && r.astray < 1e-3), tips.length ? `el ${most((r) => r.touch!.off)}, top ${most((r) => r.astray)}` : 'örnek yok');
  ok('parmak ucunda eldivenin derisi topa değer', tips.length > 0 && tips.every((r) => air(r) <= AIR), `en açık ${at(wide[0])}, sınır ${mm(AIR)}`); ok('ama topun içine girmez', tips.length > 0 && tips.every((r) => air(r) >= -DEEP), `en derin ${at(wide.at(-1))}, sınır ${mm(DEEP)}`);
  if (tips.length) console.log(`    ortanca ${at(wide[wide.length >> 1])}, sınırların dışında ${tips.filter((r) => !good(r)).length}/${tips.length}; topa en yakın yer: ${tally(tips.map((r) => r.touch!.part))}; bilekten topun ortasına en çok ${most((r) => r.gap)}`);
  for (const r of wide) if (!good(r)) { const t = r.touch!; console.log(`    #${r.n} adım ${r.step} ${r.clip}: ${mm(Math.abs(t.air))} ${t.air < 0 ? 'gömülü' : 'boşluk'}, ${t.glove} ${t.part} (bilekten ${mm(t.along)}); yalnız parmaklar ${mm(t.fingers)}, uzak model ${mm(t.far)}, bilek–top ortası ${mm(r.gap)}`); }
}
ok('elleri koşanın gövdesinden geçmez', count(B, hand) <= count(A, hand), `>5 cm ${both(hand)}`);
console.log(`  top koşanın içinden geçer, >8 cm: ${both(through)}`); console.log(`  bir eklemin bir adımda en uzun yolu: ortanca ${cm(part(jump, 0.5))}, %95 ${cm(part(jump, 0.95))}, en uzunları:`); for (const r of [...close].sort((x, y) => y.b.jump - x.b.jump).slice(0, 8)) console.log(`    #${r.n} ${cm(r.b.jump)} ${r.b.part} (önce ${cm(r.a.jump)} ${r.a.part})`);
console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
