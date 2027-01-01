// node tools/givego.ts - the one-two, played by hand: a tap to somebody near, the arrow on the man who has passed and runs on, a tap back to him. What becomes of him, and of the ball?
// 1. the free game of the training, from every one of its spots: the same Session as in the game, with what it counts itself
// 2. eleven against eleven all over the pitch, both ways up: the return first time, after a look, after a long look, with the arrow on the grass in front of him, and with W. And the arrow on somebody else, who has to get it all the same
// 3. one of them drawn: where he ran, how the ball went, where the rivals stood
// Everything goes through arrows and buttons, the keyboard's eight ways. The same numbers every time; the exit code is 1 when a limit is broken.
import { F } from '../src/game/field.ts';
import { aisle } from '../src/game/runs.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';
import { SPOTS } from '../src/training/drills.ts';
import { Progress } from '../src/training/progress.ts';
import { Session } from '../src/training/session.ts';

const DT = 1 / 60, TAP = 5, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); let bad = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), pc = (n: number, of: number) => `%${((100 * n) / (of || 1)).toFixed(0)}`.padStart(5), num = (x: number) => x.toFixed(1).padStart(6);
const dist = (p: Pl, q: Pl) => hyp(q.x - p.x, q.z - p.z), way = (p: Pl, q: Pl, s = 0) => Math.atan2(q.z + q.vz * s - p.z, q.x + q.vx * s - p.x), key = (a: number) => (Math.round(a / (Math.PI / 4)) * Math.PI) / 4;

/** back = to the man who has passed: first time, after a look, after a long one, with the arrow where he will be, into the space in front of him; other = to somebody else on purpose */
type How = 'first' | 'look' | 'late' | 'ahead' | 'through' | 'other';
/** seconds he has the ball before he presses, and seconds the arrow is in front of the runner */
const WAIT: Record<How, number> = { first: 0, look: 0.2, late: 0.6, ahead: 0.2, through: 0.2, other: 0.2 }, LEAD = 0.8;
interface Trace { /** the man who passed and the one he passed to, as they stood then */ a: number[]; b: number[]; run: number[][]; ball: number[][]; foes: number[][]; /** where he got the return */ end?: number[]; d: number }
interface Played {
  /** the first pass has reached the man it was meant for and the button for the return has been pressed: from here on the one-two counts */ asked: boolean;
  /** he was on his way forward, and the pass to him was open, when the button went down */ runs: boolean; open: boolean; /** the return left for the man the arrow was on; he has it */ right: boolean; got: boolean; offside: boolean;
  /** metres he had gained when he got it, seconds since his own pass, the fastest he has run, as a share of what his legs give */ gain: number; t: number; pace: number; /** the training has counted it */ wall: boolean; trace: Trace;
}
const press = (I: Input, k: BtnName | '') => { for (const b of BTNS) { const q = I[b], on = b === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : 0; q.down = on; } };
const point = (I: Input, a: number | null) => { const c = (x: number) => (a === null || Math.abs(x) < 1e-9 ? 0 : x); I.mx = c(Math.cos(key(a ?? 0))); I.mz = c(Math.sin(key(a ?? 0))); };
/** somebody he would play it to as things look from the stands: on the arrow, in the open, onside. The one furthest up */
function free(S: Sim, p: Pl, not: Pl | null = null): Pl | null {
  const d = S.dir[0], men = S.mates(0).filter((q) => q !== p && q !== not && q.idx && q.state === 'move' && !S.rules.beyond(q) && dist(p, q) > 5 && dist(p, q) < 16 && Math.abs(wrap(way(p, q) - key(way(p, q)))) < 0.3 && S.space(q.x, q.z, 1) > 2 && aisle(S, S.ball.x, S.ball.z, q.x, q.z, 1) > 1.5);
  const alone = men.filter((q) => S.mates(0).every((o) => o === q || o === p || dist(p, o) > dist(p, q) * 1.6 || Math.abs(wrap(way(p, o) - key(way(p, q)))) > 0.6)); return alone.sort((q, o) => (o.x - q.x) * d)[0] ?? null;
}
/** the pass to him gets through along the grass, and he is onside: asked the way tools/runs.ts asks it */
const open = (S: Sim, o: Pl, q: Pl) => { const r = S.route(o, q); return !S.rules.beyond(q) && !r.air && r.m >= 0.1; };
/** From the ball at S.ctrl's feet to the end of it. `step` = one step of the match, or of the training */
function play(S: Sim, step: (I: Input) => void, how: How, wall: () => boolean = () => false): Played | null {
  const I = newInput(), a = S.ctrl, d = S.dir[0], up = d > 0 ? 0 : Math.PI, go = (angle: number | null, k: BtnName | '' = '') => { point(I, angle); press(I, k); step(I); };
  let b: Pl | null = null; for (let i = 0; i < 120 && S.ball.owner === a && !b; i++) { go(i < 24 ? null : up); if (i >= 24 && i % 6 === 0) b = free(S, a); } if (!b || S.ball.owner !== a) return null;
  const at = (p: Pl) => [p.x, p.z], out: Played = { asked: false, runs: false, open: false, right: false, got: false, offside: false, gain: 0, t: 0, pace: 0, wall: false, trace: { a: [], b: [], run: [], ball: [], foes: [], d } };
  let gone = -1, x0 = 0, held = 0, to: Pl = a, sent = false; const k: BtnName = how === 'through' ? 'through' : 'pass', lead = how === 'ahead' ? LEAD : 0;
  for (let i = 0; i < 300; i++) {
    const near = S.ball.owner === b ? b.ownT >= WAIT[how] : how === 'first' && gone >= 0 && S.ball.target === b && hyp(S.ball.x - b.x, S.ball.z - b.z) < 3;
    if (gone < 0) go(way(a, b), i < TAP ? 'pass' : '');
    else if (sent) go(up);
    else if (!out.asked && !near) go(way(b, a, lead));
    else {
      if (!out.asked) { const c = how === 'other' ? free(S, b, a) : a; if (!c || (lead && key(way(b, a, lead)) === key(way(b, a)))) return null; /* the same arrow: nothing to see */ to = c; out.asked = true; out.runs = a.vx * d > 3; out.open = open(S, b, a); }
      go(way(b, to, lead), held++ < TAP ? k : '');
    }
    for (const e of S.events) {
      if (e.e === 'offside' && e.team === 0) out.offside = true; if (e.e !== 'kick') continue;
      if (e.p === a && gone < 0) { gone = i; x0 = a.x; out.trace.a = at(a); out.trace.b = at(b); } else if (e.p === b && out.asked && !sent) { sent = true; out.right = S.ball.target === to; out.trace.foes = S.mates(1).map(at); }
    }
    if (gone >= 0) { if (a.state === 'move' && i > gone + 24 && S.ps.every((q) => q === a || q.off || dist(q, a) > 1.3 /* nobody has given him a push */)) out.pace = Math.max(out.pace, hyp(a.vx, a.vz) / (8.6 * a.speed)); if (i % 6 === 0) { out.trace.run.push(at(a)); out.trace.ball.push([S.ball.x, S.ball.z]); } }
    if (wall()) out.wall = true; const h = S.ball.owner; if (gone < 0 && i > 60) return null; if (S.phase !== 'play' || h?.team === 1 || (gone >= 0 && !out.asked && h && h !== b && h !== a)) break;
    if (sent && h) { out.got = h === to; if (out.got) { out.gain = (h.x - x0) * d; out.t = (i - gone) * DT; out.trace.end = at(h); } break; }
  }
  return gone < 0 ? null : out;
}
interface Sum { n: number; asked: number; runs: number; open: number; right: number; got: number; gain: number; far: number; t: number; offside: number; pace: number }
const sum = (L: Played[]): Sum => { const n = (f: (p: Played) => boolean) => L.filter(f).length, got = L.filter((p) => p.got); return { n: L.length, asked: n((p) => p.asked), runs: n((p) => p.runs), open: n((p) => p.open), right: n((p) => p.right), got: got.length, gain: mean(got.map((p) => p.gain)), far: n((p) => p.got && p.gain > 4), t: mean(got.map((p) => p.t)), offside: n((p) => p.offside), pace: Math.max(...L.map((p) => p.pace)) }; };
const HEAD = `${''.padEnd(26)}    n  vardı koşuyor açıkta  ona çıktı  aldı  kazanç  4 m+    sn ofsayt`, line = (name: string, s: Sum) => console.log(`  ${name.padEnd(24)} ${String(s.n).padStart(4)}  ${pc(s.asked, s.n)}   ${pc(s.runs, s.asked)}  ${pc(s.open, s.asked)}      ${pc(s.right, s.asked)} ${pc(s.got, s.asked)}  ${num(s.gain)} ${pc(s.far, s.asked)} ${s.t.toFixed(2).padStart(5)}  ${String(s.offside).padStart(5)}`);

// ------------------------------------------------------------------ 1. the training
console.log(`1. ANTRENMAN, SERBEST OYUN\n  ${HEAD}`); const walls: Played[] = [];
for (const how of ['first', 'look'] as const) {
  const L: Played[] = []; for (let n = 0; n < 60; n++) {
    const S = new Sim({ half: 90, difficulty: 0.62, seed: 1000 + n, human: true }), s = new Session(S, new Progress(() => null)); let wall = false; s.hear = (e) => { if (e.e === 'goal' && e.goal === 'wall') wall = true; };
    s.begin('free'); s.at = n % SPOTS.free.length; if (n % 2) S.dir = [-1, 1]; s.step(DT, newInput()); const r = play(S, (I) => { S.events.length = 0; s.step(DT, I); }, how, () => wall); if (r) L.push(r);
  }
  line(how === 'first' ? 'S, ilk dokunuşta S' : 'S, bakıp S', sum(L)); walls.push(...L);
}
const counted = walls.filter((p) => p.wall).length; check('antrenman ver-kaçı sayar', counted >= walls.length * 0.7, `${counted}/${walls.length}`);

// ------------------------------------------------------------------ 2. matches
/** eleven against eleven in their places, the ball at the feet of whoever is nearest to it, nobody on top of him */
function field(seed: number, d: 1 | -1, u: number, w: number): Sim {
  const S = new Sim({ half: 6000, difficulty: [0.45, 0.76, 0.95][seed % 3], seed, human: true, style: STYLES[seed % 5] }, [0.8, 0.8]), x = u * d, z = w * d; S.dir = [d, -d as 1 | -1]; S.set = null; S.setPhase('play'); S.sinceKick = 9;
  for (const p of S.ps) { S.resetTo(p); [p.x, p.z] = S.anchor(p, x, z, !p.team); const X = p.x - x, Z = p.z - z, l = hyp(X, Z) || 1; if (p.team && p.idx && l < 6) { p.x = x + (X / l) * 6; p.z = z + (Z / l) * 6; } p.face = Math.atan2(x - p.x, z - p.z); S.plan[p.id].x = p.x; S.plan[p.id].z = p.z; }
  const a = S.nearest(0, x, z, 1); Object.assign(a, { x: x - d * 0.5, z, face: (d * Math.PI) / 2 }); S.putBall(x, z); S.ball.lastTeam = 0; S.people.give(S.me, a); S.gain(a, true); S.events.length = 0; return S;
}
console.log(`\n2. MAÇ, 11'E 11\n  ${HEAD}`); const all = {} as Record<How, Played[]>, NAME: Record<How, string> = { first: 'S, ilk dokunuşta S', look: 'S, bakıp S', late: 'S, 0,6 sn bakıp S', ahead: 'S, ok önündeki çimde S', through: 'S, bakıp W', other: 'S, ok başkasında S' };
for (const how of ['first', 'look', 'late', 'ahead', 'through', 'other'] as const) {
  const L: Played[] = (all[how] = []); for (let n = 0; n < 5; n++) for (const u of [-22, -8, 6, 18]) for (const w of [-20, -7, 7, 20]) for (const d of [1, -1] as const) { const S = field(300 + n * 16 + Math.round(u + w), d, u, w), r = play(S, (I) => { S.events.length = 0; S.step(DT, I); }, how); if (r) L.push(r); }
  line(NAME[how], sum(L));
}
const mine = sum([...all.first, ...all.look, ...all.through]), tap = sum([...all.first, ...all.look]), late = sum(all.late), ahead = sum(all.ahead), other = sum(all.other);
check('pası veren öne koşar', mine.runs >= mine.asked * 0.7, pc(mine.runs, mine.asked).trim()); check('0,6 sn sonra da açıkta', late.open >= late.asked * 0.75, pc(late.open, late.asked).trim()); check('ok ondayken dönüş ona çıkar', tap.right >= tap.asked * 0.85, pc(tap.right, tap.asked).trim()); check('ok önündeki çimdeyken de', ahead.right >= ahead.asked * 0.7, `${ahead.right}/${ahead.asked}`); check('verkaç ileri götürür', mine.gain > 5, `${mine.gain.toFixed(1)} m`);
check('ok başkasındayken başkası alır', other.right >= other.asked * 0.9, pc(other.right, other.asked).trim()); check('ofsayda düşmez', mine.offside <= mine.asked * 0.03, `${mine.offside}/${mine.asked}`); check('kimse bacaklarından hızlı koşmaz', mine.pace < 1.03, `en çok ${(100 * mine.pace).toFixed(0)}%`);

// ------------------------------------------------------------------ 3. one of them
const show = all.look.filter((p) => p.got).sort((p, q) => p.gain - q.gain), T = show[show.length >> 1]?.trace;
if (T) {
  const W = 72, H = 21, x0 = Math.min(...T.run.map(([x]) => x * T.d), T.b[0] * T.d) - 5, z0 = Math.min(...T.run.map((p) => p[1] * T.d), T.b[1] * T.d) - 5, G = Array.from({ length: H }, () => Array<string>(W).fill(' ')), put = (p: number[] | undefined, c: string) => { if (!p) return; const i = Math.round((p[0] * T.d - x0) * 2), k = Math.round(p[1] * T.d - z0); if (G[k]?.[i] !== undefined) G[k][i] = c; };
  for (const p of T.ball) put(p, '.'); for (const p of T.run) put(p, '+'); for (const p of T.foes) put(p, 'x'); put(T.a, 'A'); put(T.b, 'B'); put(T.end, 'O');
  console.log(`\n3. ORTANCA BİR ÖRNEK, hücum sağa  (A pası verir, B alır, + A'nın koşusu, . top, O A'nın topu aldığı yer, x rakip; bir harf 0,5 x 1 m, kale ${(F.HX - x0).toFixed(0)} m sağda)`); for (const r of G) console.log('  |' + r.join('') + '|');
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
