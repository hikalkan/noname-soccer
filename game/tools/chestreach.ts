// node tools/chestreach.ts - a ball drops past a man who is ready for it with his chest: he takes it on his chest as far as a chest gets, and no further because it is as low as his thigh by then
// 1. laboratory: one man, balls that fall close beside him and further off, on either side, at both goals, for a person and for the computer
// 2. whole matches, nobody draws them: the same for every ball out of the air. `lab` leaves them out
// The number before the arrow is what this tool said while the reach went by the height of the ball alone. The exit code is 1 when a limit is broken.
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import { CUSHION } from '../src/game/cushion.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Pl, type Trap } from '../src/game/types.ts';

const DT = 1 / 60, W: any = globalThis, T0 = Date.now(), FAR = CUSHION.MISSES.chest, LAB = process.argv.includes('lab'); let bad = 0, R = new Rng(1); Math.random = () => R.next();
const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'FAIL'} ${name.padEnd(62)} ${note}`); };
type Word = Trap['part'];
/** with what he has taken it, how far from the middle of him it was and how high, m, and on which side of him: 1 = his left */
interface Take { part: Word; d: number; y: number; side: number; /** steps since he was last ready for it with his chest */ since?: number }
/** tells of every ball somebody takes out of the air of his own accord. `gain` is the one place where a ball gets an owner */
const watch = (s: any, told: (p: Pl, t: Take) => void) => { const gain = s.gain.bind(s), b = s.ball; s.gain = (p: Pl, force?: boolean) => { const x = b.x - p.x, z = b.z - p.z, t = { d: Math.hypot(x, z), y: b.y, side: x * Math.cos(p.face) > z * Math.sin(p.face) ? 1 : -1 }, high = p.idx && !force && p.state === 'move' && b.y > 0.45; gain(p, force); if (high && p.trap) told(p, { ...t, part: p.trap.part }); }; };

// ------------------------------------------------------------------ 1. one man
/** The last STEPS of its way, too few for him to get behind it. `ready` = he has been waiting for it with his chest, null = it surprises him. How high it gets to him and how far beside the middle of him, m; where it comes from, degrees to his own left;
 *  how fast, m/s; m/s he runs, straight on; which goal he plays at */
interface Case { ready: 'chest' | null; y: number; off: number; from: number; v: number; run: number; human: boolean; end: 1 | -1 }
const STEPS = 8;
function drop(c: Case): Take | null {
  const s: any = new Sim({ half: 6000, difficulty: 0.76, seed: 11, human: c.human, style: STYLES[1] }, [0.8, 0.8]), b = s.ball, p: Pl = s.ps[9], f = (Math.PI / 2) * c.end, a = f + (c.from * Math.PI) / 180, T = STEPS * DT, far = c.v * T; let got: Take | null = null;
  s.dir = [c.end, -c.end]; s.setPhase('play'); s.set = null; s.tick = 4; s.now = s.sinceKick = 1; for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx && q !== p && q !== s.ps[7]; q.x = c.end * (q.team ? 44 : q.idx ? -30 : -44); q.z = 0; } for (const r of s.refs) r.z = 45;
  Object.assign(p, { x: 0, z: 0, face: f, vx: c.end * c.run, vz: 0 }); if (c.human) s.ctrl = p; const x = c.end * c.run * T + Math.cos(a) * c.off, z = -Math.sin(a) * c.off; Object.assign(b, { owner: null, x: x + Math.sin(a) * far, z: z + Math.cos(a) * far, y: c.y + 7 * T, last: s.ps[7], lastTeam: 0, target: p }); s.launch(x, c.y, z, T); s.lastPassFrom = null; if (c.ready) p.trap = { part: c.ready, left: c.off > 0, dt: T, x, y: c.y, z, done: false };
  let i = 0, chest = -99; watch(s, (q, t) => { if (q === p) got ??= { ...t, since: i - chest }; }); const I = newInput(); I.mx = c.run ? c.end : 0; for (; i < (T + 0.5) * 60 && !got && !b.owner; i++) { s.step(DT, I); s.events.length = 0; if (p.trap?.part === 'chest' && !p.trap.done) chest = i; } return got;
}
const CASES: Case[] = []; for (const ready of ['chest', null] as const) for (const y of ready ? [0.95, 1, 1.05, 1.2] : [0.55, 0.7, 0.85, 1]) for (const off of [0, 0.15, 0.3, 0.4, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75]) for (const from of [0, 50, 75, 100]) for (const v of [9, 15, 18]) for (const run of [0, 5]) CASES.push({ ready, y, off, from, v, run, human: CASES.length % 7 > 2, end: CASES.length % 5 > 2 ? 1 : -1 });
/** the same ball on the other side of him */
const turned = (c: Case): Case => ({ ...c, off: -c.off, from: -c.from }), takes = CASES.map((c) => [drop(c), drop(turned(c))] as const), all = takes.flat(), got = all.filter((t) => !!t) as Take[], of = (part: Word, a = 0, z = 9) => got.filter((t) => t.part === part && t.d > a && t.d <= z), most = (L: Take[]) => (100 * Math.max(0, ...L.map((t) => t.d))).toFixed(0);
console.log(`1. One man, ${all.length} balls that drop past him`);
const near = CASES.flatMap((c, i) => (c.off <= 0.3 ? takes[i] : [])), alike = (a: Take | null, b: Take | null, by: number) => (!a && !b) || (!!a && !!b && a.part === b.part && Math.abs(a.d - b.d) < by), same = (by: number) => takes.filter(([a, b]) => alike(a, b, by)).length, ends = CASES.filter((c, i) => alike(takes[i][0], drop({ ...c, end: -c.end as 1 | -1 }), 0.03)).length;
ok('on the chest only as far as a chest gets', !of('chest', FAR + 1e-9).length, `66 -> ${of('chest', FAR + 1e-9).length} further off than ${(100 * FAR).toFixed(0)} cm, the furthest 63 -> ${most(of('chest'))} cm`);
ok('every ball that comes close is still his', near.every((t) => t), `${near.filter((t) => t).length}/${near.length}`);
ok('a chest gets as far as it did', of('chest', 0, FAR).length >= 1500 && of('chest', 0.45, FAR).length >= 230, `1514 -> ${of('chest', 0, FAR).length} on the chest, 234 -> ${of('chest', 0.45, FAR).length} of them from 45 cm on`);
ok('thigh and boot still take theirs, and get further', of('thigh').length >= 1000 && of('foot').length >= 1000 && of('thigh', FAR).length + of('foot', FAR).length > 150, `thigh 1004 -> ${of('thigh').length}, as far as ${most(of('thigh'))} cm; boot 1100 -> ${of('foot').length}, as far as ${most(of('foot'))} cm; further than a chest 258 -> ${of('thigh', FAR).length + of('foot', FAR).length}`);
{ const L = got.filter((t) => t.part !== 'chest' && t.d > FAR && t.since! <= 3); ok('and no leg is there at once where his chest has just missed it', L.length < 30, `74 -> ${L.length}, as far as ${most(L)} cm`); }
ok('the same on his left and on his right, and at both goals', same(0.03) === takes.length && same(1e-6) > takes.length * 0.99 && ends === takes.length, `${same(0.03)}/${takes.length} with the same part of him (${same(1e-6)} to the mm, the others come straight at him), ${ends}/${takes.length}`);

// ------------------------------------------------------------------ 2. matches
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'); W.window = W; const N = 24, M = { n: 0, far: 0, kept: 0, part: { chest: 0, thigh: 0, foot: 0 } as Record<Word, number>, goals: 0 };
for (let m = 0; m < N && !LAB; m++) {
  R = new Rng(40 + m); const human = m % 2 === 0, s: any = new Sim({ half: 110, difficulty: 0.76, seed: 500 + m, human, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), I = newInput(), G: any = (W.__game = { S: s, ctl: {} }); let seen: { team: number; at: number }[] = []; (0, eval)(BOT); s.setPhase('kickoff');
  watch(s, (p, t) => { M.n++; M.part[t.part]++; if (t.part === 'chest' && t.d > FAR + 1e-9) M.far++; seen.push({ team: p.team, at: s.now + 1 }); });
  for (let i = 0; i < 60 * 260 && s.phase !== 'full' && !s.so; i++) { if (human) G.ctl.bot(I); s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; s.events.length = 0; seen = seen.filter((w) => { if (s.now < w.at) return true; if (s.phase === 'play' && (s.ball.owner?.team ?? s.ball.lastTeam) === w.team) M.kept++; return false; }); if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); }
  M.goals += s.score[0] + s.score[1];
}
if (!LAB) { console.log(`\n2. ${N} matches`); ok('on the chest only as far as a chest gets', !M.far, `2 -> ${M.far} of ${M.part.chest} further off`);
ok('as many balls are taken out of the air, and kept', M.n / N > 16 && M.kept / M.n > 0.82 && M.part.thigh > 30 && M.part.foot > 30, `18.4 -> ${(M.n / N).toFixed(1)} a match (chest ${M.part.chest}, thigh ${M.part.thigh}, boot ${M.part.foot}), 85.7 -> ${((100 * M.kept) / M.n).toFixed(1)} % a second later; ${(M.goals / N).toFixed(2)} goals`); }
console.log(bad ? `\n${bad} FAILED` : `\nall within limits, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
