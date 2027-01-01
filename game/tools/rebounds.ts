// node tools/rebounds.ts [matches] - what is left of a shot when a keeper has got to it, and how he stands when he takes his own goal kick
// 1. laboratory: one keeper, one shot, thousands of times. The ball turns where the gloves are, loses pace the more it is turned, and never goes in off them
// 2. shots that miss by themselves: nobody touches them, nobody has saved them
// 3. matches: where the balls he has beaten away end up, who gets to them, and what it does to the score
// 4. the picture before a goal kick, on the real skeleton
// Every limit is measured here on purpose, not imported from the game; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Ev, type Input, type Pl, type SaveKind } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const MATCHES = +(process.argv[2] ?? 48), DT = 1 / 60, hyp = Math.hypot, T0 = Date.now(), W: any = globalThis;
let R = new Rng(7), bad = 0;
Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); };
const pc = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) : '0') + '%';
const mid = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0;
const count = <T>(a: T[], f: (x: T) => string) => a.reduce<Record<string, number>>((m, x) => { const k = f(x); m[k] = (m[k] ?? 0) + 1; return m; }, {});
const table = (o: Record<string, number>, n: number) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v} (${pc(v, n)})`).join(', ');

type V = [number, number, number];
interface Way { x: number; y: number; z: number; vx: number; vy: number; vz: number }
const copy = (b: Way): Way => ({ x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz });
/** a save as the ball feels it. x runs from his goal (0) up the pitch, z from the middle of the goal outwards on the side of the contact */
interface Parry {
  kind: SaveKind; out: string; /** contact, and from the middle of his body to it */ at: V; far: number; /** how much time he had for it */ hit: number;
  in: V; off: V; /** metres between the way the ball came and the place where it turned, and from there to where the next picture has it, beyond its own pace */ aside: number; jump: number;
  /** without him it was in or on the frame */ needed: boolean; /** the way it goes now leads between the posts */ inward: boolean;
  end: 'gol' | 'korner' | 'aut' | 'oyunda' | 'kalecide'; wood: boolean; top: number; label: string;
}
const speed = (v: V) => hyp(...v), turned = (p: Parry) => Math.acos(Math.max(-1, Math.min(1, (p.in[0] * p.off[0] + p.in[1] * p.off[1] + p.in[2] * p.off[2]) / (speed(p.in) * speed(p.off) || 1)))) * 57.3;
/** how fast a fist went into the ball, m/s, along the push it has given: leather gives back half of the pace they meet with */
const arm = (p: Parry) => { const j = p.off.map((x, i) => x - p.in[i]), n = hyp(...j) || 1; return j.reduce((s, x, i) => s + x * (p.off[i] + 0.5 * p.in[i]), 0) / n / 1.5; };
/** where it goes over the goal line all by itself: metres outside the frame, below 0 it is in. 99 = never */
function misses(s: Sim, from: Way, end: number) {
  const q = Object.assign(s.ghost(), from);
  for (let i = 0; i < 90; i++) {
    const x = q.x * end, y = q.y, z = q.z;
    s.fly(q, DT, false);
    if (q.x * end < F.HX) continue;
    const u = (F.HX - x) / (q.x * end - x || 1);
    return Math.max(Math.abs(z + (q.z - z) * u) - F.GW, y + (q.y - y) * u - F.GH);
  }
  return 99;
}
/** the step in which he got to it, seen from the ball */
function look(s: Sim, g: Pl, was: Way, label: string): Parry {
  const b = s.ball, v = g.save!, d = s.dir[g.team], sg = Math.sign(v.z) || 1, V0 = hyp(was.vx, was.vy, was.vz), p: V = [v.x - was.x, v.y - was.y, v.z - was.z];
  const al = (p[0] * was.vx + p[1] * was.vy + p[2] * was.vz) / V0, q = { x: v.x, y: v.y, z: v.z, vx: b.vx, vy: b.vy, vz: b.vz };
  return {
    kind: v.kind, out: v.out, at: [F.HX + v.x * d, v.y, Math.abs(v.z)], far: hyp(v.x - g.x, v.z - g.z), hit: v.hit, in: [was.vx * d, was.vy, was.vz * sg], off: [b.vx * d, b.vy, b.vz * sg],
    aside: Math.sqrt(Math.max(0, hyp(...p) ** 2 - al * al)) + Math.max(0, -al, al - V0 * DT), jump: Math.max(0, hyp(b.x - v.x, b.y - v.y, b.z - v.z) - hyp(b.vx, b.vy, b.vz) * DT),
    needed: misses(s, was, -d) < 0.2, inward: misses(s, q, -d) < 0, end: 'oyunda', wood: false, top: b.y, label,
  };
}

// ------------------------------------------------------------------ 1. the laboratory
/** nobody on the pitch but a keeper and the man who shoots from `dist` metres; the ball would be over the line at (y, z) */
function shoot(n: number, dist: number, z0: number, y: number, z: number, v: number, off = 0) {
  const t = (n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.76, seed: 4000 + n, human: false }, [0.8, 0.8]), g = s.gk(t), by = s.mates(1 - t)[9], d = s.dir[t], b = s.ball, I = newInput();
  for (const p of s.ps) p.off = p !== g && p !== by;
  s.setPhase('play'); s.set = null; s.now = 1; s.wet = (n >> 1) & 1;
  const L = hyp(dist, z0), o = Math.min(3.4, 0.9 + L * 0.1);
  Object.assign(g, { x: d * ((dist / L) * o - F.HX), z: (z0 / L) * o + off, face: (Math.PI / 2) * d, react: R.range(0.1, 0.19) });
  Object.assign(by, { x: d * (dist + 0.5 - F.HX), z: z0, cool: 2 });
  s.putBall(d * (dist - F.HX), z0); (s as any).launch(-d * F.HX, y, z, hyp(dist, z - z0) / v); b.last = by; b.lastTeam = by.team; s.sinceKick = 0;
  b.shot = { by, t: 0, on: false, fine: false, dist, pen: false }; s.lastShot = { by, t: s.now };
  let hit: Parry | null = null, saves = 0, caught = false, wood = false, end = 'oyunda', after = 0;
  for (let i = 0; i < 240 && after < 100; i++) {
    const was = copy(b); s.step(DT, I);
    for (const e of s.events) { if (e.e === 'save') { saves++; if (e.caught) caught = true; else hit ??= look(s, g, was, `atış ${n}: ${dist.toFixed(0)} m, ${y.toFixed(2)} m yüksek, ${z.toFixed(1)} m yana, ${v.toFixed(0)} m/s`); } if (e.e === 'post') wood = true; }
    s.events.length = 0; if (hit) { after++; hit.top = Math.max(hit.top, b.y); }
    if (b.owner === g) { end = 'kalecide'; break; } if ((s.phase as string) === 'goal') { end = 'gol'; break; } if (s.phase !== 'play') { end = s.set?.kind === 'corner' ? 'korner' : 'aut'; break; } if (b.owner) break;
  }
  if (hit) Object.assign(hit, { end, wood }); return { hit, saves, caught, wood, end, on: s.stats.on[1 - t], moved: hyp(g.x - d * ((dist / L) * o - F.HX), g.z - (z0 / L) * o - off) };
}
console.log('1. Kurtarış laboratuvarı');
{
  const all: Parry[] = []; let goals = 0, caught = 0, wood = 0; const N = 4200;
  R = new Rng(11); for (let n = 0; n < N; n++) { const r = shoot(n, R.range(8, 25), R.range(-9, 9), R.next() < 0.45 ? R.range(0.15, 0.7) : R.range(0.7, 2.55), R.range(-3.85, 3.85), R.range(18, 32), R.range(-0.5, 0.5)); if (r.hit) all.push(r.hit); else if (r.end === 'gol') goals++; else if (r.wood) wood++; if (r.caught) caught++; }
  const n = all.length, tips = all.filter((p) => p.out === 'tip'), rest = all.filter((p) => p.out !== 'tip'), high = all.filter((p) => p.at[1] > 0.9), worst = (f: (p: Parry) => number) => [...all].sort((a, b) => f(b) - f(a))[0], say = (p: Parry, x: string) => `${x} (${p.kind}, ${p.label})`;
  const where = (p: Parry) => (p.wood ? 'direkten' : p.end === 'korner' ? (p.top > F.GH ? 'üstten korner' : 'yandan korner') : p.off[0] < 0 ? 'çizgiye doğru' : p.off[1] < -0.8 ? 'aşağı' : Math.abs(p.off[2]) > p.off[0] ? 'yana' : 'öne');
  console.log(`  ${N} şut: ${goals} gol, ${caught} tuttu, ${n} çeldi, ${wood} doğrudan direk\n  uzanarak  ${tips.length}: ${table(count(tips, where), tips.length)}\n  iki elle  ${rest.length}: ${table(count(rest, where), rest.length)}`);
  console.log(`  biten: ${table(count(all, (p) => p.end), n)}\n  hız: gelen ${mid(all.map((p) => speed(p.in))).toFixed(1)}, dışarı giden ${mid(tips.map((p) => speed(p.off))).toFixed(1)}, sahaya dönen ${[0.1, 0.5, 0.9].map((u) => mid(all.filter((p) => p.off[0] > 0).map((p) => speed(p.off)), u).toFixed(1)).join(' - ')} m/s (%10, orta, %90)`);
  const a = worst((p) => p.aside), j = worst((p) => Math.abs(p.jump)), f = worst((p) => p.far), q = worst((p) => speed(p.off) - speed(p.in)), hard = all.filter((p) => turned(p) > 100), w = worst((p) => (turned(p) > 100 ? speed(p.off) / speed(p.in) : 0));
  ok('top geldiği yolun üstünde döner', a.aside < 0.02, say(a, `en çok ${(a.aside * 100).toFixed(0)} cm`)); ok('oradan kendi hızıyla gider, yer değiştirmez', Math.abs(j.jump) < 0.02, say(j, `en çok ${(j.jump * 100).toFixed(0)} cm`));
  ok('eldiven oraya yetişir', f.far < 1.51 && worst((p) => p.at[1]).at[1] < 3.01, say(f, `en uzak ${f.far.toFixed(2)} m`)); ok('geldiğinden hızlı gitmez', speed(q.off) < speed(q.in), say(q, `${speed(q.in).toFixed(1)} → ${speed(q.off).toFixed(1)} m/s`));
  ok('ne kadar dönerse o kadar yavaşlar', hard.length > 100 && speed(w.off) < speed(w.in) * 0.62 && mid(all.filter((p) => turned(p) < 45).map((p) => speed(p.off) / speed(p.in))) > mid(hard.map((p) => speed(p.off) / speed(p.in))) + 0.15, `45° altı ${mid(all.filter((p) => turned(p) < 45).map((p) => speed(p.off) / speed(p.in))).toFixed(2)}, 100° üstü ${mid(hard.map((p) => speed(p.off) / speed(p.in))).toFixed(2)} kat`);
  const inw = all.filter((p) => p.inward), g = all.filter((p) => p.end === 'gol'), wd = all.filter((p) => p.wood); ok('kendi kalesinin içine çelmez', !inw.length, `${inw.length} ${inw.slice(0, 2).map((p) => p.label).join('; ')}`); ok('çeldiği top gol olmaz', g.length <= n * 0.004, `${g.length} ${g.slice(0, 2).map((p) => p.label).join('; ')}`);
  ok('direğe ara sıra çarpar, kural değildir', wd.length > 0 && wd.length < n * 0.06 && wd.filter((p) => p.out === 'tip').length < tips.length * 0.1, `${wd.length}/${n}, uzanarak ${wd.filter((p) => p.out === 'tip').length}/${tips.length}`);
  const down = high.filter((p) => p.off[1] < -0.8), over = all.filter((p) => p.end === 'korner' && p.top > F.GH), round = all.filter((p) => p.end === 'korner' && p.top <= F.GH), field = all.filter((p) => p.end === 'oyunda' && !p.wood), dead = field.filter((p) => speed(p.off) < 5);
  ok('her türlüsü olur: üstten, yandan, sahaya, aşağı, önüne', [over, round, field].every((x) => x.length > n * 0.12) && down.length > high.length * 0.1 && dead.length > n * 0.02, `üstten ${pc(over.length, n)}, yandan ${pc(round.length, n)}, sahada ${pc(field.length, n)}; göğüs üstünden aşağı ${pc(down.length, high.length)}, elinden önüne düşen ${pc(dead.length, n)}`);
  const wide = all.filter((p) => p.at[2] > 1 && p.out === 'tip' && p.off[2] < p.in[2] - 0.5 && p.off[2] < 0), lowUp = all.filter((p) => p.at[1] < 0.6 && p.top > F.GH); ok('uzanarak dokunduğunu ortaya değil dışarı çeler', wide.length < tips.length * 0.02, `${wide.length}/${tips.length}`); ok('yerden geleni üstten aşırmaz', lowUp.length < n * 0.01, `${lowUp.length}`);
  ok('dışarı gidecek topu kurtarmış sayılmaz', all.filter((p) => !p.needed).length < n * 0.01, `${all.filter((p) => !p.needed).length}/${n}`); ok('şuta ve direkten dönene yumruk atmaz, eliyle karşılar', !all.some((p) => p.kind === 'punch'), `${all.filter((p) => p.kind === 'punch').length}/${n}`);
}

// ------------------------------------------------------------------ 2. wide and over
console.log('\n2. Zaten dışarı giden şut');
{
  let n = 0, touched = 0, on = 0, kick = 0, moved = 0; R = new Rng(23);
  for (let i = 0; i < 500; i++) { const up = i % 3 === 0, sd = i % 2 ? 1 : -1, r = shoot(9000 + i, R.range(9, 24), R.range(-7, 7), up ? F.GH + R.range(0.32, 1.1) : R.range(0.15, 2.2), up ? R.range(-3, 3) : sd * (F.GW + R.range(0.32, 1.3)), R.range(18, 30)); n++; if (r.saves) touched++; on += r.on; if (r.end === 'aut') kick++; if (r.moved > 0.5) moved++; }
  ok('kimse dokunmaz, kurtarış ve isabet yazılmaz', !touched && !on, `${touched} dokunuş, ${on} isabet, ${n} şut`); ok('kale vuruşu olur', kick === n, `${kick}/${n}`); ok('kaleci yine de köşesini kapatır', moved > n * 0.1, `${moved}/${n} kez yerinden oynadı`);
}

// ------------------------------------------------------------------ 3. matches
console.log(`\n3. Maçlar (${MATCHES}, yarısı klavye botu)`);
{
  const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), all: Parry[] = [], /** no shot: turned away with open hands, or fisted out of a crowd. And fists that were up for a cross when somebody made a shot of it */ hands: Parry[] = [], fists: Parry[] = [], late: Parry[] = []; W.window = W; const sum = { shots: [0, 0], goals: [0, 0], saves: 0, caught: 0, corner: 0, second: 0, follow: 0, fol: [0, 0] };
  for (let m = 0; m < MATCHES; m++) {
    R = new Rng(500 + m); const human = m % 2 === 0, s = new Sim({ half: 110, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 2600 + m, human, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), I = newInput(), b = s.ball, game: any = (W.__game = { S: s, ctl: {} }); (0, eval)(BOT); s.setPhase('kickoff');
    let last: Parry | null = null, t = 9, by = 0, again = false;
    for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) {
      const was = copy(b); if (human) game.ctl.bot(I); s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; t += DT;
      for (const e of s.events as Ev[]) {
        if (e.e === 'save' && !e.caught) { const p = look(s, e.gk, was, `maç ${m}, adım ${i}`); (e.kind === 'punch' ? (e.by ? late : fists) : e.by ? all : hands).push(p); if (e.by) { last = p; t = 0; by = e.by.team; again = false; } } if (e.e === 'save' && e.by) { sum.saves++; if (e.caught) sum.caught++; }
        if (e.e === 'post' && last && t < 1.2 && s.phase === 'play') last.wood = true; if (e.e === 'kick' && b.shot?.by === e.p) { sum.shots[e.p.team]++; if (t < 4 && e.p.team === by && !again && s.rules.direct !== 'corner') { again = true; sum.second++; } }
        if (e.e === 'goal') { sum.goals[e.team]++; if (t < 5 && e.team === by && again) { sum.follow++; sum.fol[by]++; } if (last && t < 0.8 && !again) last.end = 'gol'; } if (e.e === 'set' && e.kind === 'corner') { sum.corner++; if (last && t < 1.5 && last.end === 'oyunda') { last.end = 'korner'; last.top = Math.max(last.top, b.y); } }
      }
      s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
  }
  const n = all.length, wood = all.filter((p) => p.wood), goals = sum.goals[0] + sum.goals[1], shots = sum.shots[0] + sum.shots[1], a = Math.max(...all.map((p) => p.aside)), j = Math.max(...all.map((p) => Math.abs(p.jump)));
  console.log(`  ${shots} şut, ${goals} gol (${sum.goals.join(' - ')}, maç başına ${(goals / MATCHES).toFixed(2)}), ${sum.saves} kurtarış, ${sum.caught} tuttu, ${n} çeldi, ${sum.corner} korner\n  çelinen: ${table(count(all, (p) => p.end), n)}; direk ${wood.length}; hücum yeniden vurdu ${sum.second}, gol ${sum.follow} (${sum.fol.join(' - ')})`);
  // a hand never gives the ball pace, whatever it was up for. A fist may, but no more than an arm has, and only up and away from his goal
  const gain = (p: Parry) => speed(p.off) - speed(p.in), most = (a: Parry[], f: (p: Parry) => number) => Math.max(-99, ...a.map(f)), open = [...all, ...hands, ...late];
  ok('maçta da ışınlanma ve hızlanma yok', a < 0.02 && j < 0.02 && most(open, gain) < 0, `yoldan ${(a * 100).toFixed(1)} cm, sıçrama ${(j * 100).toFixed(1)} cm, ${open.length} temasta hız farkı en çok ${most(open, gain).toFixed(1)} m/s`);
  ok('ortaya yumruk bir kolun gücündedir, sahaya ve yukarı gider', fists.length > 0 && most(fists, arm) < 5 && most(fists, gain) < 4 && fists.every((p) => ((p.off[0] > 1 && p.off[1] > 0.5) || gain(p) < -0.3 * speed(p.in)) && !p.inward && p.aside < 0.02 && Math.abs(p.jump) < 0.02), `${fists.length} yumruk, kol en çok ${most(fists, arm).toFixed(1)}, hız farkı en çok ${most(fists, gain).toFixed(1)} m/s; şuta dönen ortaya ${late.length}`); ok('çelinen topun direğe çarpması seyrektir', wood.length <= Math.max(2, n * 0.07), `${wood.length}/${n}`);
  ok('çelinen top kendi başına gol olmaz', !all.some((p) => p.inward) && all.filter((p) => p.end === 'gol').length <= 1, all.filter((p) => p.end === 'gol' || p.inward).map((p) => p.label).join('; ')); ok('hücum dönen topa yetişebilir ama bu gol kapısı değildir', sum.second > 0 && sum.follow < goals * 0.12, `${sum.second} ikinci vuruş, ${sum.follow}/${goals} gol`);
}

// ------------------------------------------------------------------ 4. the picture before a goal kick
console.log('\n4. Kale vuruşunu bekleyen kaleci');
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (view: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(view.height * view.bulk, view.height, view.height * view.bulk); return { look: view, root, rig: new Rig(BONES[view.keeper ? 'keeper' : 'player']), u: { uSway: { value: new THREE.Vector3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
interface Shape { /** hips and the higher hand above the turf, the further hand in front of the chest and beside the hips, metres */ hip: number; hand: number; fore: number; side: number; /** how far his head is turned, degrees */ head: number; /** the furthest hips, trunk or head have gone since the last picture, and hands or elbows; the legs belong to the strike, see contacts.ts */ step: number; arm: number }
/** team `t` has the restart, keeper `who` is looked at. `kick` = after so many pictures he goes; the rest of the time he waits */
function wait(t: 0 | 1, who: 0 | 1, kind: 'goalkick' | 'freekick', seed: number, drawn = true, frames = 420) {
  R = new Rng(seed); const s = new Sim({ half: 600, difficulty: 0.76, seed, human: true }, [0.8, 0.8]), I: Input = newInput(), out: Shape[] = [], path: number[] = []; s.setPhase('play'); s.set = null; s.tick = 4; const g = s.gk(who), d = s.dir[t]; for (let i = 0; i < 4; i++) s.step(DT, I); s.ball.owner = null;
  const A = drawn ? new Actors(s, TEAM, TEAM) : null, v = new THREE.Vector3(), at = (n: string): V => { const a = A!.a[g.id]; A!.joint(a, a.view.rig.idx[n], v); return [v.x, v.y, v.z]; }; let old: V[] = [], n = 0, ready = 0, kicked = -1;
  s.dead(kind, t, kind === 'goalkick' ? -d * (F.HX - F.SIXX) : d * (F.HX - 20), kind === 'goalkick' ? 3.6 : 2, kind === 'goalkick' ? '' : 'foul');
  for (; n < frames; n++) {
    A?.prev(); const q = I.pass; q.pressed = ready === 200; q.released = ready === 212; q.down = ready >= 200 && ready < 212; q.t = q.down ? q.t + DT : 0; s.step(DT, I); let cut = false; for (const e of s.events) { if (e.e === 'phase' && e.p === 'setpiece') cut = true; if (e.e === 'kick' && e.p === g) kicked = n; } s.events.length = 0; if (s.set?.ready) ready++; path.push(s.ball.x, s.ball.z, g.x, g.z, g.face, s.rng.s); if (!A) continue;
    if (cut) { A.sync(true); out.length = 0; old = []; } A.update(DT, 1, CAM, n * DT, 900); const a = A.a[g.id]; const c = Math.cos(a.f), z = Math.sin(a.f), body = ['hips', 'chest', 'head', 'handL', 'handR', 'foreL', 'foreR'].map(at), [hip, chest, , l, r] = body, ahead = (p: V, o: V) => (p[0] - o[0]) * z + (p[2] - o[2]) * c, beside = (p: V, o: V) => Math.abs((p[0] - o[0]) * c - (p[2] - o[2]) * z), gone = body.map((p, i) => (old.length ? hyp(p[0] - old[i][0], p[1] - old[i][1], p[2] - old[i][2]) : 0)); old = body;
    out.push({ hip: hip[1], hand: Math.max(l[1], r[1]), fore: Math.max(ahead(l, chest), ahead(r, chest)), side: Math.max(beside(l, hip), beside(r, hip)), head: a.look, step: Math.max(...gone.slice(0, 3)), arm: Math.max(...gone.slice(3)) }); if (kicked >= 0 && n > kicked + 20) break;
  }
  return { out, path, kicked, ready };
}
{
  const own = [0, 1, 2, 3, 4, 5].map((k) => wait(0, 0, 'goalkick', 60 + k)), rival = [0, 1, 2].map((k) => wait(1, 0, 'freekick', 80 + k, true, 170)), still = own.flatMap((w) => w.out.slice(30, 195)), ready = rival.flatMap((w) => w.out.slice(-40)), m = (a: Shape[], k: keyof Shape, u = 0.5) => mid(a.map((x) => x[k]), u);
  ok('dik durur, elleri kalçasının yanında', m(still, 'hip') > 0.9 && m(still, 'hand', 0.95) < 1.05 && m(still, 'fore', 0.95) < 0.3 && m(still, 'side', 0.95) < 0.42, `kalça ${m(still, 'hip').toFixed(2)} m, el ${m(still, 'hand').toFixed(2)} m yüksek, ${m(still, 'fore').toFixed(2)} m önde, ${m(still, 'side').toFixed(2)} m yanda`);
  ok('rakip duran topta yine hazırdır', ready.length > 60 && m(ready, 'hip') < m(still, 'hip') - 0.08 && m(ready, 'fore') > m(still, 'fore') + 0.15, `kalça ${m(ready, 'hip').toFixed(2)} m, el ${m(ready, 'hand').toFixed(2)} m yüksek, ${m(ready, 'fore').toFixed(2)} m önde`);
  const turns = own.map((w) => { const h = w.out.slice(30, 195).map((x) => x.head); return Math.max(...h) - Math.min(...h); }); ok('beklerken seçeneklerine bakar', turns.every((x) => x > 12) && Math.max(...still.map((x) => Math.abs(x.head))) < 79, `başı ${mid(turns).toFixed(0)}° gezer, en az ${Math.min(...turns).toFixed(0)}°`);
  const run = own.flatMap((w) => w.out.slice(195)), most = (a: Shape[], k: 'step' | 'arm') => Math.max(...a.map((x) => x[k])); ok('beklerken sıçramaz, koşusu ve vuruşu akar', own.every((w) => w.kicked > 0) && most(still, 'arm') < 0.04 && most(run, 'step') < 0.17 && most(run, 'arm') < 0.3, `beklerken en çok ${(most(still, 'arm') * 100).toFixed(1)} cm, vuruşta gövde ${(most(run, 'step') * 100).toFixed(0)}, kol ${(most(run, 'arm') * 100).toFixed(0)} cm/kare`);
  ok('görünüm maçı değiştirmez', own.every((w, k) => JSON.stringify(w.path) === JSON.stringify(wait(0, 0, 'goalkick', 60 + k, false, w.path.length / 6).path)), 'top, kaleci ve zar aynı');
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
