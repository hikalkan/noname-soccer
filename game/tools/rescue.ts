// node --experimental-transform-types tools/rescue.ts - the second ball in front of goal and the last boot on the line (src/game/rescue.ts)
// 1. laboratory: a ball rolls into the empty goal and one man runs back. In time, too late, too far away, all of it over the line already; at both ends, for both sides, mirrored
// 2. the picture: where boot and ball are when they meet, on the real skeleton  3. the man at the keyboard  4. no slide into his own net  5. who runs where  6. whole matches
// Limits are written here on purpose, not imported from the game. The exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { RESCUE } from '../src/game/rescue.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type BtnName, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, IDLE = newInput(), hyp = Math.hypot, T0 = Date.now(); let R = new Rng(3), bad = 0; const dice = new Rng(9); Math.random = () => dice.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); }, most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity), least = (a: number[]) => -most(a.map((x) => -x)), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

// the real Actors with real bones; only skin and canvas are left out, see plant.ts
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

// ------------------------------------------------------------------ the scenes
/** place and pace: metres in front of the goal line, metres to the side, and both per second */
type At = [number, number, number, number];
interface Scene { ball: At; man: At; /** the side that defends, its end of the pitch, and the same thing on the other side of the goal */ team?: 0 | 1; end?: 1 | -1; flip?: boolean; seed?: number; /** a person plays him: which button he presses, at which step, and how good the rival is */ button?: BtnName; when?: number; skill?: number; /** nobody asks whether he feels like it */ sure?: boolean; draw?: boolean }
interface Told { went: number; met: number; goal: boolean; /** more of it over the line than allowed when it was hit */ over: boolean; /** all of it was in, and then it was not */ back: boolean; /** m/s that going down has added, pace of the slide */ push: number; pace: number; /** where it was hit, and how it has left */ u: number; z: number; off: [number, number]; /** ball and man as they were when he went down */ from: Scene | null; /** m from the middle of the ball to the boot in the picture of the contact, one before and one after it */ boot: number[]; end: [number, number]; trail: number[] }
const own = (s: Sim, t: number, x: number) => F.HX + x * s.dir[t], within = (s: Sim, t: number) => own(s, t, s.ball.x) < -F.BALL && Math.abs(s.ball.z) < F.GW && s.ball.y < F.GH;
function play(c: Scene): Told {
  const { ball, man, team: t = 0, end = 1, flip = false, seed = 5, button, when = 0, skill = 0.76, sure, draw } = c, s = new Sim({ half: 600, difficulty: skill, seed, human: !!button }, [0.8, 0.8]), I = newInput(), b = s.ball, k = flip ? -1 : 1; s.dir = end * (t ? -1 : 1) > 0 ? [1, -1] : [-1, 1]; const d = s.dir[t], p = s.mates(t)[4], by = s.mates(1 - t)[9];
  s.setPhase('play'); s.set = null; for (const q of s.ps) if (q !== p && q !== by) q.off = true; const put = (q: Pl, [u, z, vu, vz]: At) => Object.assign(q, { x: d * (u - F.HX), z: z * k, vx: d * vu, vz: vz * k, face: Math.atan2(d * vu, vz * k) }); put(p, man); put(by, [26, 3, 1, 0]); by.cool = 9; by.daze = 9; if (button) s.ctrl = p;
  s.now = 9; s.tick = 4; s.putBall(d * (ball[0] - F.HX), ball[1] * k); b.vx = d * ball[2]; b.vz = ball[3] * k; b.last = by; b.lastTeam = by.team; s.lastShot = { by, t: 8.6 }; s.turnedAt = 8.5; s.sinceKick = 0.5; s.rules.off = null; s.rules.second = null;
  const A: any = draw ? new Actors(s, TEAM, TEAM) : null, a = A?.a[p.id], G: Rig = a?.view.rig, boot = () => { const L = s.rescue.lunge(p), n = L && L.leg > 0 ? 'L' : 'R', P = [A.joint(a, G.idx['foot' + n], new V3()), A.joint(a, G.idx['toe' + n], new V3()), A.joint(a, G.idx['toe' + n], new V3(), 0, 0, 0.065)], q = new V3(b.x, b.y, b.z), l = new THREE.Line3(), o = new V3(); return least([0, 1].map((i) => l.set(P[i], P[i + 1]).closestPointToPoint(q, true, o).distanceTo(q))); };
  A?.sync(true); const r: Told = { went: -1, met: -1, goal: false, over: false, back: false, push: 0, pace: 0, u: 0, z: 0, off: [0, 0], from: null, boot: [], end: [0, 0], trail: [] }; let was = within(s, t);
  for (let i = 0; i < 130; i++) {
    const vx = p.vx, vz = p.vz; if (button) { const q = I[button], on = i >= when && i < when + 6; q.pressed = on && !q.down; q.released = !on && q.down; q.down = on; q.t = on ? q.t + DT : 0; if (button === 'shoot') Object.assign(I.tackle, q); I.mx = -d; } if (sure && i === when) s.rescue.press(p, true);
    const from: Scene = { ball: [own(s, t, b.x), b.z * k, b.vx * d, b.vz * k], man: [own(s, t, p.x), p.z * k, p.vx * d, p.vz * k], seed };
    A?.prev(); s.step(DT, button ? I : IDLE); A?.update(DT, 1, CAM, i * DT, 900); s.events.length = 0; const L = s.rescue.lunge(p); if (L && r.went < 0) { r.went = i; r.from = from; r.pace = L.v; r.push = hyp(p.vx - vx, p.vz - vz); }
    if (L?.met && r.met < 0) { r.met = i; r.u = own(s, t, b.x); r.z = b.z * k; r.over = r.u < -F.BALL; r.off = [b.vx * d, b.vz * k]; } if (A && L && (r.met < 0 || i <= r.met + 1)) r.boot.push(boot()); if (r.met >= 0 && i === r.met + 1) r.trail.push(p.x * d, p.z * k);
    if ((s.phase as string) === 'goal') { r.goal = true; break; } const now = within(s, t); if (was && !now) r.back = true; was = now; if (s.phase !== 'play') break; if (r.met < 0 || i < r.met + 20) r.trail.push(b.x * d, b.y, b.z * k, p.x * d, p.z * k); r.end = [own(s, t, b.x), b.z * k];
  }
  return r;
}
/** a man who runs back at `v` and could just get to where the ball crosses the line, `late` seconds after it */
function chaseBack(n: number, late: number): Scene { for (;;) { const c = drawn(n, late); if (hyp(c.ball[0] - c.man[0], c.ball[1] - c.man[1]) > 4) return c; } }      // the ball does not begin at his feet
function drawn(n: number, late: number): Scene {
  const z1 = R.range(-3.3, 3.3), u = R.range(2.5, 9), v = R.range(7, 15), z0 = z1 + R.range(-3, 3), l = hyp(u, z1 - z0), T = l / v, run = R.range(5, 8), a = R.range(-1.2, 1.2), D = run * Math.max(0.1, T - 0.15 + late) + 1; return { ball: [u, z0, (-u / l) * v, ((z1 - z0) / l) * v], man: [0.3 + Math.cos(a) * D, z1 + Math.sin(a) * D, -Math.cos(a) * run, -Math.sin(a) * run], team: (n & 1) as 0 | 1, end: n & 2 ? -1 : 1, seed: 100 + n };
}
const many = (n: number, late: () => number, o: Partial<Scene> = {}) => { R = new Rng(17); return Array.from({ length: n }, (_, i): [Scene, Told] => { const c = { ...chaseBack(i, late()), ...o }; return [c, play(c)]; }); }, share = (a: unknown[], b: unknown[]) => `${a.length}/${b.length} (%${((100 * a.length) / Math.max(1, b.length)).toFixed(0)})`;

console.log('1. Laboratuvar: boş kaleye giden top, geri koşan tek adam');
const near = many(700, () => R.range(-0.25, 0.25)), went = near.filter(([, r]) => r.went >= 0), hit = went.filter(([, r]) => r.met >= 0), saved = hit.filter(([, r]) => !r.goal);
ok('yetişen adam kayar ve çizgiden çıkarır', hit.length > 60 && saved.length > hit.length * 0.9, `kaydı ${share(went, near)}, dokundu ${share(hit, went)}, çıkardı ${share(saved, hit)}`);
ok('her kayış kurtarış değildir: ıska da vardır', hit.length < went.length && hit.length > went.length * 0.5);
ok('tamamı çizgiyi geçen topa hiç dokunulmaz, hiçbiri geri gelmez', near.every(([, r]) => !r.over && !r.back), `en geç temas çizgiye ${(least(hit.map(([, r]) => r.u)) * 100).toFixed(1)} cm`);
ok('bacakların verdiğinden hızlı kimse kaymaz', went.every(([, r]) => r.push < 4.8 && r.pace < 10.3), `en çok +${most(went.map(([, r]) => r.push)).toFixed(1)} m/s, ${most(went.map(([, r]) => r.pace)).toFixed(1)} m/s`);
ok('top bir ayağın vurabileceği hızla, kaleden uzağa gider', saved.every(([, r]) => hyp(...r.off) < 13 && hyp(...r.off) > 6 && (r.off[0] > -0.1 || Math.abs(r.end[1]) > F.GW)), `${mean(saved.map(([, r]) => hyp(...r.off))).toFixed(1)} m/s`);
{ const late = many(300, () => R.range(1.3, 2)), far = many(200, () => R.range(2, 4)), none = (a: [Scene, Told][]) => a.every(([, r]) => r.met < 0); ok('geç kalanın ayağı topa değmez', none(late) && late.every(([, r]) => r.goal || r.went < 0) && late.filter(([, r]) => r.goal).length > late.length * 0.95, `kayan ${late.filter(([, r]) => r.went >= 0).length}, gol ${share(late.filter(([, r]) => r.goal), late)}, kalanına koşarak yetişti`); ok('yetişemeyecek olan hiç kaymaz', none(far) && far.every(([, r]) => r.went < 0)); }
{ const over = Array.from({ length: 40 }, (_, i): Told => play({ ball: [-0.13 - (i % 8) * 0.08, (i % 5) - 2, -3, 0], man: [1 + (i % 4) * 0.4, (i % 5) - 2, -6, 0], team: (i & 1) as 0 | 1, sure: true, seed: i + 1 })); ok('ağların önünde duran adam da golü geri alamaz', over.every((r) => r.goal && r.met < 0 && !r.back), `gol ${over.filter((r) => r.goal).length}/${over.length}`); }
{
  const base = hit.map(([, r]): Scene => ({ ...r.from!, sure: true })).filter((c) => play(c).met >= 0).slice(0, 40), off = (o: Partial<Scene>) => base.map((c) => { const a = play(c), b = play({ ...c, ...o }); return a.met === b.met && a.goal === b.goal ? most(a.trail.map((x, i) => Math.abs(x - (b.trail[i] ?? 99)))) : 99; });
  const F1 = off({ flip: true }), F2 = off({ end: -1 }), F3 = off({ team: 1 }); ok('iki yanda, iki kalede, iki takımda aynı', [F1, F2, F3].every((a) => most(a) < 0.02), [F1, F2, F3].map((a) => `${(most(a) * 100).toFixed(2)} cm`).join(', '));
}

console.log('\n2. Görüntü: krampon ve top');
{
  const shown = hit.slice(0, 60).map(([c]) => play({ ...c, draw: true })), at = (r: Told, k: number) => r.boot[r.met - r.went + k], D = shown.map((r) => at(r, 0)); ok('temas karesinde krampon topun yüzeyinde', most(D) < 0.24 && least(D) > 0.09, `top merkezine ${(least(D) * 100).toFixed(0)}-${(most(D) * 100).toFixed(0)} cm, ort ${(mean(D) * 100).toFixed(1)}`);
  const A = shown.map((r) => at(r, 1)); ok('bir kare sonra top ayaktan ayrılıyor, içinden geçmiyor', least(A) > 0.1, `en az ${(least(A) * 100).toFixed(0)} cm`); ok('çizim maçı değiştirmiyor', shown.every((r, i) => r.trail.join() === hit[i][1].trail.join()));
}
{ // where the boot of an ordinary slide is, seen from the middle of him: AHEAD and BESIDE in rescue.ts
  const apart: number[] = []; for (const clip of ['slide', 'slide_M']) { const s = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: false }), p = s.ps[4]; s.setPhase('play'); s.set = null; for (const q of s.ps) q.off = q !== p; s.putBall(0, 20); Object.assign(p, { x: 0, z: 0, vx: 0, vz: 7, face: 0 }); const A: any = new Actors(s, TEAM, TEAM), a = A.a[p.id]; A.sync(true); s.setState(p, 'slide', clip); p.vz = 9; p.slideHit = true; for (let i = 1; i <= 36; i++) { A.prev(); s.step(DT, IDLE); A.update(DT, 1, CAM, i * DT, 900); if (i % 6 === 0) { const n = clip === 'slide' ? 'R' : 'L', f = A.joint(a, a.view.rig.idx['foot' + n], new V3()); apart.push(hyp(f.z - p.z - RESCUE.AHEAD, f.x - p.x - RESCUE.BESIDE * (n === 'L' ? 1 : -1))); } } }
  ok('kayan bacak zaten topun olacağı yerde, IK onu çekip uzatmaz', most(apart) < 0.17, `ayak bileği ile top arası çizilen kayışta ${(least(apart) * 100).toFixed(0)}-${(most(apart) * 100).toFixed(0)} cm`);
}

console.log('\n3. İnsan');
{
  const c = hit.slice(0, 60).map(([, r]) => r.from!), tries = (button: BtnName, skill: number) => c.map((x) => play({ ...x, button, skill })), S = tries('slide', 0.76), C = tries('shoot', 0.76), easy = tries('slide', 0.45), idle = c.map((x) => play({ ...x, button: 'change', when: 999 }));
  const w = (a: Told[]) => a.filter((r) => r.met >= 0 && !r.goal); ok('kayma tuşu çizgiden çıkarır', w(S).length > c.length * 0.8, share(w(S), c)); ok('uzaklaştırma tuşu da', w(C).length > c.length * 0.8, share(w(C), c)); ok('basmazsa onun yerine kimse kaymaz', idle.every((r) => r.went < 0)); ok('KOLAY ayrıca yardım etmez', easy.every((r, i) => r.met === S[i].met && r.goal === S[i].goal), share(w(easy), c)); ok('onun da topu geri gelmez', [...S, ...C, ...easy].every((r) => !r.over && !r.back));
}

console.log('\n4. Kendi kalesine kayış');
{
  R = new Rng(41); let n = 0, own0 = 0, hits = 0; for (let i = 0; i < 400; i++) { const t = (i & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.76, seed: 300 + i, human: false }), d = s.dir[t], p = s.mates(t)[3], o = s.mates(1 - t)[9]; s.setPhase('play'); s.set = null; for (const q of s.ps) if (q !== p && q !== o) q.off = true; const u = R.range(1.5, 10), z = R.range(-5, 5), a = R.range(-0.9, 0.9), v = R.range(4, 7);
    Object.assign(o, { x: d * (u - F.HX), z, vx: -d * 4, vz: 0, face: Math.atan2(-d, 0) }); s.putBall(o.x - d * 0.6, z); s.gain(o); Object.assign(p, { x: o.x + d * Math.cos(a) * 2.6, z: z + Math.sin(a) * 2.6, vx: -d * Math.cos(a) * v, vz: -Math.sin(a) * v, face: Math.atan2(-d * Math.cos(a), -Math.sin(a)) }); s.now = 9; s.slide(p); let mine = false;
    for (let j = 0; j < 90; j++) { s.step(DT, IDLE); s.events.length = 0; if (s.ball.last === p && !s.ball.owner && p.slideHit) mine = true; if (mine && (s.ball.owner || s.ball.last !== p)) break; if ((s.phase as string) === 'goal') { if (mine) own0++; break; } if (s.phase !== 'play') break; } n++; if (mine) hits++; }
  ok('kale önündeki kayış topu kendi ağlarına itmez', hits > 60 && own0 === 0, `${n} kayış, ${hits} temas, kendi kalesine ${own0}`);
}

console.log('\n5. İkinci top: kim nereye');
{
  /** both sides around the goal, the keeper has just beaten it away and lies on the turf */
  const scene = (i: number) => { const t = (i & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.76, seed: 700 + i, human: false }), d = s.dir[t], D = s.mates(t), A = s.mates(1 - t), g = D[0], by = A[9]; s.setPhase('play'); s.set = null; for (const q of [...D, ...A]) if (q.idx) Object.assign(q, { x: d * ((q.role === 'MF' ? R.range(10, 21) : R.range(6, 17)) - F.HX), z: R.range(-14, 14), vx: -d * 2, vz: 0, face: Math.atan2(-d, 0) }); Object.assign(A[0], { x: d * 45 }); Object.assign(g, { x: d * (0.8 - F.HX), z: 1 }); s.setState(g, 'down', 'fall'); g.lock = 1.6; s.putBall(d * (4 - F.HX), R.range(-3, 3)); const b = s.ball; b.vx = d * R.range(2, 7); b.vz = R.range(-7, 7); b.last = g; b.lastTeam = t; s.now = 9; s.lastShot = { by, t: 8.4 }; s.sinceKick = 1; s.rescue.read(); s.turnedAt = 9; s.sinceKick = 0; return { s, t, d, D, A }; };
  R = new Rng(5); const line: number[] = [], crowd: number[] = [], back: number[] = [], first: number[] = [], follow: number[] = []; for (let i = 0; i < 120; i++) { const { s, t, D, A } = scene(i), b = s.ball, u0 = A.filter((p) => p.idx).map((p) => own(s, t, p.x)); let c = 0, n = 0, steps = 0; for (let j = 0; j < 75 && s.phase === 'play' && !b.owner; j++) { s.step(DT, IDLE); s.events.length = 0; steps++; if (s.rescue.side === t) n++; c = Math.max(c, [...D, ...A].filter((p) => p.idx && hyp(p.x - b.x, p.z - b.z) < 2).length); } line.push(D.filter((p) => p.idx && s.plan[p.id].run && own(s, t, s.plan[p.id].x) < 1 && Math.abs(s.plan[p.id].z) < F.GW).length); crowd.push(c); first.push(n / steps); if (b.owner) back.push(b.owner.team === t ? 0 : 1); follow.push(A.filter((p) => p.idx).filter((p, k) => own(s, t, p.x) < u0[k] - 1.5).length); }
  ok('tehlike top sahipsiz kaldıkça sürer', mean(first) > 0.9,`sahipsiz sürenin %${(100 * mean(first)).toFixed(0)}`); ok('savunma direklere döner, ama hepsi değil', mean(line) > 0.6 && most(line) <= 4, `çizgide ort ${mean(line).toFixed(1)}, en çok ${most(line)}`); ok('kimse topun başına üşüşmez', mean(crowd) < 3 && most(crowd) <= 5, `2 m içinde en çok ort ${mean(crowd).toFixed(1)}, tek sahnede ${most(crowd)}`); ok('hücum ikinci topu kovalar', mean(follow) > 1, `ort ${mean(follow).toFixed(1)} adam ileri`); ok('ikinci top iki tarafa da düşer', mean(back) > 0.15 && mean(back) < 0.85, `hücuma %${(100 * mean(back)).toFixed(0)}`);
  // the same crowd half a second later, and the second ball is shot low at the goal while the keeper still lies there
  let slid = 0, out = 0, goals = 0; const N = 240; for (let i = 0; i < N; i++) { const { s, t, d, A } = scene(i), b = s.ball; for (let j = 0; j < 30; j++) { s.step(DT, IDLE); s.events.length = 0; } if (s.phase !== 'play') continue; const u = R.range(7, 13), z = R.range(-6, 6), Z = R.range(-3.4, 3.4), v = R.range(9, 18), l = hyp(u, Z - z), by = A[9]; s.putBall(d * (u - F.HX), z); b.vx = (-d * u * v) / l; b.vz = ((Z - z) * v) / l; b.last = by; b.lastTeam = by.team; b.shot = { by, t: 0, on: false, fine: false, dist: l, pen: false }; s.lastShot = { by, t: s.now }; s.turnedAt = s.now; s.sinceKick = 0; by.cool = 1; let L: ReturnType<typeof s.rescue.lunge> = null;
    for (let j = 0; j < 90 && s.phase === 'play' && !b.owner; j++) { s.step(DT, IDLE); s.events.length = 0; for (const p of s.ps) L = s.rescue.lunge(p) ?? L; } if (L) slid++; if (L?.met && s.phase !== 'goal') out++; if ((s.phase as string) === 'goal') goals++; }
  ok('yirmi iki kişi arasında da ayağını koyan çıkar, çoğunlukla gol olur', slid > N * 0.02 && slid < N * 0.35 && out > 0 && goals > slid, `${N} alçak ikinci şut: ${goals} gol, ${slid} kayış, ${out} çizgiden çıkan`);
}

console.log('\n6. Maçlar');
{
  interface Sum { went: number; met: number; saved: number; goals: number; trouble: number; steps: number; second: number; wrong: number; most: number; log: string }
  const match = (seed: number): Sum => {
    const s = new Sim({ half: 100, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), q: Sum = { went: 0, met: 0, saved: 0, goals: 0, trouble: 0, steps: 0, second: 0, wrong: 0, most: 0, log: '' }, seen = new Set<object>(), met = new Set<object>(); s.setPhase('kickoff'); let in0 = false, side = -1;
    for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) {
      s.step(DT, IDLE); q.steps++; s.events.length = 0; if (s.rescue.side >= 0 && side < 0) q.second++; side = s.rescue.side; if (side >= 0) q.trouble++; let down = 0; for (const p of s.ps) { const L = s.rescue.lunge(p); if (!L) continue; down++; if (!seen.has(L)) { seen.add(L); q.went++; } if (L.met && !met.has(L)) { met.add(L); q.met++; if (own(s, p.team, s.ball.x) < -F.BALL) q.wrong++; } } q.most = Math.max(q.most, down);
      const t = s.ball.x * s.dir[0] < 0 ? 0 : 1, now = s.phase === 'play' && within(s, t); if (in0 && s.phase === 'play' && !now) q.wrong++; in0 = now; if (s.phase === 'goal' && s.phaseT > 0.6) { q.goals++; s.afterGoal(s.lastGoal === 0 ? 1 : 0); } if (s.phase === 'half') s.nextHalf();
    }
    q.log = [s.score, s.rng.s, s.ball.x, s.ball.z, q.went, q.met].join(); return q;
  };
  const M = 40, all = Array.from({ length: M }, (_, i) => match(8200 + i)), sum = (k: 'went' | 'met' | 'goals' | 'trouble' | 'steps' | 'second' | 'wrong') => all.reduce((n, x) => n + x[k], 0);
  console.log(`  ${M} maç: ${sum('goals')} gol, ${sum('second')} ikinci top (sürenin %${((100 * sum('trouble')) / sum('steps')).toFixed(1)}), çizgi kayışı ${sum('went')}, dokunan ${sum('met')}`); ok('çizgi kayışı nadirdir', sum('went') < M / 2); /* how often at all depends on shots and keepers: that he does it among 22 men is measured in 5 */ ok('çizgiyi geçen top geri gelmez', sum('wrong') === 0); ok('aynı anda iki kişi kaymaz', all.every((x) => x.most < 2)); ok('aynı tohum, aynı maç', match(8203).log === all[3].log);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
