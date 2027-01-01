// node --experimental-transform-types tools/reachpose.ts - the last effort of a beaten keeper in single poses: the shots of tools/miss.ts, who is the worst in what, and how he gets to where the simulation has thrown him
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)); let R = new Rng(7); Math.random = () => R.next();
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

type P = [number, number, number];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a: P) => hyp(...a), angle = (a: P, b: P) => Math.acos(clamp(dot(a, b) / (len(a) * len(b) || 1), -1, 1)) * DEG;
const JOINTS = ['hips', 'chest', 'neck', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'toeL', 'toeR'];
/** `off` = metres between the drawn hips and where the simulation has him */
interface Shot { J: Record<string, P>; ball: P; eyes: P; chest: P; up: P; low: number; slip: number; clip: string; ct: number; lock: string; state: string; off: number; /** his legs still have to bring him there */ trail: boolean }
interface Film { n: number; shots: Shot[]; goal: number; pass: number; late: boolean; saves: string[] }
const D = new Rng(11), films: Film[] = []; for (let n = 10; n < 700; n++) {
  const c = { n, dist: D.range(5, 22), z0: D.range(-14, 14), y: D.next() < 0.45 ? D.range(0.13, 0.7) : D.range(0.7, 2.45), z: D.range(-3.8, 3.8), v: D.range(18, 33), hot: D.next() < 0.3, off: D.range(-0.5, 0.5), tall: D.range(0.92, 1.08) };
  R = new Rng(500 + c.n); const E = new Rng(900 + c.n), wait = E.range(0.1, 1), react = E.range(0.1, 0.19), t = (c.n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.76, seed: 4000 + c.n, human: false }, [0.8, 0.8]), g = s.gk(t), by = s.mates(1 - t)[9], d = s.dir[t], b = s.ball, I = newInput();
  for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1; s.wet = (c.n >> 1) & 1;
  const L = hyp(c.dist, c.z0), o = Math.min(3.4, 0.9 + L * 0.1), A: any = new Actors(s, TEAM, TEAM), a = A.a[g.id], G: Rig = a.view.rig, r = a.view.root, v = new V3(), q = new THREE.Quaternion();
  Object.assign(g, { x: d * ((c.dist / L) * o - F.HX), z: (c.z0 / L) * o + c.off, face: Math.atan2(d * (c.dist - (c.dist / L) * o), c.z0 * (1 - o / L)), react, vz: 0 });
  Object.assign(by, { x: d * (c.dist + 0.5 - F.HX), z: c.z0, cool: 2 }); s.putBall(d * (c.dist - F.HX), c.z0); b.last = by; b.lastTeam = by.team;
  r.scale.multiplyScalar(c.tall); A.sync(true); for (let i = 0; i < 45; i++) { s.now -= DT; A.prev(); A.update(DT, 1, CAM, i * DT, 900); s.now += DT; }
  (s as any).launch(-d * F.HX, c.y, c.z, hyp(c.dist, c.z - c.z0) / c.v); s.sinceKick = 0; b.shot = { by, t: 0, on: false, fine: false, dist: c.dist, pen: false }; s.lastShot = { by, t: s.now }; if (c.hot) b.hot = 1;
  const f: Film = { n, shots: [], goal: -1, pass: -1, late: false, saves: [] }, SAD = ['handshead', 'handship', 'despair'][n % 3]; let save: any = null, sad = 0, was: Shot | null = null;
  for (let i = 0; i < 260 && (f.goal < 0 || i < f.goal + 150); i++) {
    A.prev(); const ahead = (b.x - g.x) * d > 0; if (f.goal >= 0) { sad += DT; if (g.state === 'emote' || g.state === 'move') { if (g.state === 'move') { const { vx, vz } = g; s.resetTo(g); g.state = 'emote'; g.vx = vx; g.vz = vz; } g.wx = g.wz = 0; if (sad > wait && !g.clip) { g.clip = SAD; g.t = 0; } } }
    s.step(DT, I); for (const e of s.events) if (e.e === 'goal') f.goal = f.shots.length; s.events.length = 0; if (g.save && g.save !== save) { save = g.save; f.saves.push(`${g.clip}:${save.out}`); } if (f.pass < 0 && ahead && (b.x - g.x) * d <= 0) f.pass = f.shots.length;
    A.update(DT, 1, CAM, i * DT, 900); const at = (n: string): P => { A.joint(a, G.idx[n], v); return [v.x, v.y, v.z]; }, way = (n: string, x: number, y: number, z: number): P => { v.set(x, y, z).applyQuaternion(q.copy(G.wq[G.idx[n]])); const c = Math.cos(r.rotation.y), k = Math.sin(r.rotation.y); return [v.x * c + v.z * k, v.y, v.z * c - v.x * k]; };
    const J = Object.fromEntries(JOINTS.map((n) => [n, at(n)])), lock = a.ft.map((k: any) => (k.lock ? 'x' : '.')).join(''); let slip = 0; if (was) for (const k of [0, 1]) if (lock[k] === 'x' && was.lock[k] === 'x' && Math.abs(a.ft[k].pit) < 0.05) { const n = k ? 'footR' : 'footL'; slip = Math.max(slip, hyp(J[n][0] - was.J[n][0], J[n][2] - was.J[n][2]) / DT); }
    was = { J, ball: [A.ball.x, A.ball.y, A.ball.z], eyes: way('head', 0, 0, 1), chest: way('chest', 0, 0, 1), up: way('chest', 0, 1, 0), low: G.lowest(7) * r.scale.y, slip, clip: a.clip || a.upClip?.name || '-', ct: a.clip ? a.ct : a.upT, lock, state: g.state, off: hyp(r.position.x - g.x, r.position.z - g.z), trail: !!A.lost[t].trail }; f.late ||= was.clip.startsWith('gk_late'); f.shots.push(was);  }
  if (f.goal >= 0) films.push(f);
}

const stood = films.filter((f) => f.late), flown = films.filter((f) => !f.late), twice = films.filter((f) => f.shots.some((q) => q.trail)), at = (f: Film, t: number) => f.shots[clamp(f.goal + Math.round(t * 60), 1, f.shots.length - 1)];
const gaze = (q: Shot) => { const h = q.J.head; return angle(q.eyes, sub(q.ball, [h[0], h[1] + 0.12, h[2]])); }, bent = (q: Shot, a: string, b: string, c: string) => angle(sub(q.J[b], q.J[a]), sub(q.J[c], q.J[b]));
function cross(q: Shot) { let m = 1; for (const s of ['L', 'R']) { const up = sub(q.J['fore' + s], q.J['arm' + s]), low = sub(q.J['hand' + s], q.J['fore' + s]), lift = angle(up, [-q.up[0], -q.up[1], -q.up[2]]), side = 1 - Math.abs(dot(up, q.chest)) / len(up), bend = angle(up, low); m = Math.min(m, clamp((40 - Math.abs(lift - 85)) / 25, 0, 1) * clamp((55 - bend) / 30, 0, 1) * clamp((side - 0.1) / 0.3, 0, 1)); } return m; }
const pace = (f: Film, i: number) => Math.max(...JOINTS.map((n) => len(sub(sub(f.shots[i].J[n], f.shots[i].J.hips), sub(f.shots[i - 1].J[n], f.shots[i - 1].J.hips))) / DT));
const top = (f: Film, g: (q: Shot, i: number) => number, a = -0.15, b = 1): [number, number] => { let m: [number, number] = [-1, 0]; for (let i = Math.max(2, f.goal + Math.round(a * 60)); i < Math.min(f.shots.length, f.goal + b * 60); i++) { const v = g(f.shots[i], i); if (v > m[0]) m = [v, i]; } return m; };
const worst = (name: string, a: Film[], g: (f: Film) => [number, number], n = 4) => { console.log(name); for (const [f, [v, i]] of a.map((f) => [f, g(f)] as const).sort((x, y) => y[1][0] - x[1][0]).slice(0, n)) { const q = f.shots[i]; console.log(`   ${v.toFixed(2).padStart(7)}  #${f.n} gol${((i - f.goal) * DT).toFixed(2)} ${q.clip} ${q.ct.toFixed(2)} ${q.lock} ${q.state}  ${f.saves.join(' ')}`); } };
const when = (t: number, g: (q: Shot) => number) => (f: Film): [number, number] => { const i = clamp(f.goal + Math.round(t * 60), 1, f.shots.length - 1); return [g(f.shots[i]), i]; };

console.log(`${stood.length} gol ayakta, ${twice.length} tanesinde ikinci bir hamle, ${flown.length} uçarken`);
for (const t of [0.1, 0.3, 0.5]) worst(`ayakta: +${t} s baş topa ne kadar uzak, derece`, stood, when(t, gaze)); worst('ayakta: +0.45 s eller, m', stood, when(0.45, (q) => Math.max(q.J.handL[1], q.J.handR[1])));
worst('haç', films, (f) => top(f, (q) => cross(q))); worst('diz bükülmesi, derece', films, (f) => top(f, (q) => Math.max(bent(q, 'thighL', 'shinL', 'footL'), bent(q, 'thighR', 'shinR', 'footR')))); worst('boyun, derece', films, (f) => top(f, (q) => angle(q.eyes, q.chest)));
worst('ayakta: basan ayak kayıyor, m/s', stood, (f) => top(f, (q) => q.slip)); worst('ayakta: havada, m', stood, (f) => top(f, (q) => q.low)); worst('uçarken: çimin altında, m', flown, (f) => top(f, (q) => -q.low)); worst('ayakta: en hızlı eklem, m/s', stood, (f) => top(f, (_, i) => pace(f, i))); worst('uçarken: en hızlı eklem, m/s', flown, (f) => top(f, (_, i) => pace(f, i)), 10);

for (const f of films) { let n = 0, m = 0; for (let i = Math.max(0, f.pass - 6); i < Math.min(f.shots.length, f.goal + 40); i++) { n = cross(f.shots[i]) > 0.3 ? n + 1 : 0; m = Math.max(m, n); } if (m > 3) console.log(`   haç ${(m * DT).toFixed(2)} s #${f.n} ${f.saves.join(' ')}`); }
{ // how fast a keeper turns after a goal in real matches, with the people of highlight.ts, like part 6 of tools/miss.ts
  const H = await import('../src/game/highlight.ts'), turns: [number, string][] = []; for (let m = 0; m < 14; m++) {
    R = new Rng(170 + m); const s = new Sim({ half: 110, difficulty: 0.7, seed: 900 + m, human: false }, [0.8, 0.8]), A: any = new Actors(s, TEAM, TEAM), I = newInput(), b = s.ball; let party: any = null, gk: any = null, e: any = null, t = 0, drawn = false, yaw = 0, face = 0, cast = false; s.setPhase('kickoff');
    for (let i = 0; i < 60 * 420 && (s.phase as string) !== 'full'; i++) {
      if ((s.phase as string) === 'half') { s.nextHalf(); drawn = false; } const near = !!party || Math.abs(b.x) > 22; if (near && !drawn) A.sync(true); drawn = near; if (near) A.prev(); if (party) { t += DT; party.step(DT); if (!cast && t > 4.2) { cast = true; const p = s.gk((1 - e.team) as 0 | 1); s.resetTo(p); p.state = 'emote'; p.clip = 'handship'; p.t = 0.15; p.face = Math.atan2(-Math.sign(p.x), 0.3); party.leave(p); } }
      s.step(DT, I); for (const x of s.events) if (x.e === 'goal') { e = x; party = new H.Party(s, x.by.idx ? x.by : s.mates(x.team)[9], x.team, Math.sign(b.x), 'roar', ''); gk = s.gk((1 - x.team) as 0 | 1); t = 0; cast = false; yaw = A.a[gk.id].f; face = gk.face; } s.events.length = 0; if (!near) continue; A.update(DT, 1, CAM, i * DT, 900); if (!party) continue;
      const a = A.a[gk.id], w = (x: number) => Math.atan2(Math.sin(x), Math.cos(x)); if (t < 4) turns.push([Math.abs(w(a.f - yaw)) / DT, `maç ${m} gol+${t.toFixed(2)} ${gk.state} ${gk.clip || '-'} ${gk.save ? `${gk.save.kind}:${gk.save.out} t ${gk.t.toFixed(2)} hit ${gk.save.hit.toFixed(2)}` : ''} simülasyon ${(w(gk.face - face) / DT).toFixed(1)} rad/s, dönüş ${A.lost[gk.team].turn.toFixed(2)} hız ${A.lost[gk.team].v.toFixed(1)}, istenen ${A.lost[gk.team].to.toFixed(2)}, kalan ${(A.slack[gk.id]?.f ?? 0).toFixed(2)}`]); yaw = a.f; face = gk.face;
      if (t > 5.8) { s.afterGoal((1 - e.team) as 0 | 1); s.events.length = 0; A.sync(true); A.update(DT, 1, CAM, i * DT, 900); party = null; }
    }
  }
  console.log(`gerçek maç: kalecinin dönüşü, rad/s, ${turns.length} kare`); for (const [v, l] of turns.sort((x, y) => y[0] - x[0]).slice(0, 8)) console.log(`   ${v.toFixed(1).padStart(5)}  ${l}`);
}
// the simulation throws him along his line although all is over; in the picture his legs bring him there
const root = (f: Film, i: number) => hyp(f.shots[i].J.hips[0] - f.shots[i - 1].J.hips[0], f.shots[i].J.hips[2] - f.shots[i - 1].J.hips[2]) / DT; for (const f of twice) console.log(`#${f.n} ${f.saves.join(' ')}: simülasyondan uzaklık ${[0, 0.25, 0.5, 0.75, 1, 1.5, 2].map((t) => at(f, t).off.toFixed(2)).join(' ')} m, kalça hızı ${[0, 0.25, 0.5, 0.75, 1, 1.5, 2].map((t) => root(f, clamp(f.goal + Math.round(t * 60), 1, f.shots.length - 1)).toFixed(1)).join(' ')} m/s, dalış bitince ${(f.shots.find((q, i) => i > f.goal && q.state !== 'dive')?.off ?? -1).toFixed(2)} m, klipler ${[...new Set(f.shots.slice(f.goal - 20).map((q) => q.clip))].join(' ')}`);
let bad = 0; const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); }, most = (g: (f: Film) => number) => Math.max(...twice.map(g)); console.log('');
ok('ikinci hamle: ayakları yerde kalıyor, dalışa sıçramıyor', twice.length > 3 && twice.every((f) => !f.shots.some((q) => /^gk_(low|mid|top|tip)n/.test(q.clip))), `${twice.length} gol`);
ok('ikinci hamle: kalçası koşu hızını geçmiyor', most((f) => top(f, (_, i) => root(f, i), -0.15, 2.4)[0]) < 7, `${most((f) => top(f, (_, i) => root(f, i), -0.15, 2.4)[0]).toFixed(1)} m/s`);
ok('ikinci hamle: gol töreni başlarken simülasyonun yerinde', most((f) => f.shots.find((q, i) => i > f.goal && q.state !== 'dive')?.off ?? 0) < 0.4, `${most((f) => f.shots.find((q, i) => i > f.goal && q.state !== 'dive')?.off ?? 0).toFixed(2)} m`);
console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
