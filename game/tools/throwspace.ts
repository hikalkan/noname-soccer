// node tools/throwspace.ts - taç atanın yeri: top elinden çıkana dek kimse onu itemez, koşan içinden değil yanından geçer, sonra herkes gibi itilir. ÖNCE = aynı sim.ts, yalnız bu kural olmadan. Aynı tohumla hep aynı sonuç
// 1. bildirilen maç, tohum 530029: takım arkadaşı elinde top olan atıcıya koşuyor. Oyun değişince o çarpışma bu maçta doğmayabilir, o zaman YOK yazar
// 1b. aynı çarpışma her sürümde: herkes dizilişte, rakipten çıkan top, kuralın verdiği taç, kişinin ve bilgisayarın kendi koşusu, 1. ile aynı sınırlar
// 2. iki çizgi, iki takım; kişinin oynadığı arkadaş, bilgisayarın arkadaşı, rakip; beş yönden, tam üstüne ve biraz yanına
// 3. top çıkınca kural biter, yanından geçeni hiç ilgilendirmez
// 4. eşlenik maçlar: elinde top olan atıcıya kimse dayanmadıkça bit bit aynı
// Three rules, so four builds of the same sim.ts: BEFORE has none, STANDS only keeps the thrower where he is, in ARROWS a computer's man whose way leads through him walks round him as well (roundThrower in goaround.ts), and in the game so does the other person's man at a sprint (sprintPast).
// Whoever walks round him does not touch him any more, so what happens at his chest is measured in STANDS, and everything else in STANDS and in the game.
// CHANGED SPECIFICATION: at first no arrow of a person was ever bent, and whoever sprinted straight at the thrower ran on the spot at his chest until the ball was gone. ARROWS is that game, and the old check still runs against it. Now it holds for everybody who does not sprint, to the bit, and 2b to 2d measure the sprint
import { registerHooks } from 'node:module';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const T0 = Date.now(), DT = 1 / 60, hyp = Math.hypot; let bad = 0;
/** he stands that far behind the line, and the ball is that far in front of him; as near as two of one side and two rivals get to each other. Metres */
const HEELS = 0.32, HANDS = 0.1, MATES = 0.95, FOES = 0.8;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); }, cm = (m: number) => `${(m * 100).toFixed(1)} cm`, most = (L: number[]) => Math.max(...L), least = (L: number[]) => Math.min(...L);
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
const RULE = 'if (T && (a === T || b === T)) { this.pullUp(a === T ? b : a, T, rr, dt); continue; }';
const ROUND = 'if (this.thrower) roundThrower(this, this.thrower);', SPRINT = 'if (this.thrower) sprintPast(this, this.thrower);', WITHOUT: Record<string, string[]> = { before: [RULE, ROUND, SPRINT], stands: [ROUND, SPRINT], arrows: [SPRINT] };
registerHooks({ load: (url, c, next) => { const r = next(url, c), cut = WITHOUT[url.split('/sim.ts?')[1]]; if (!cut) return r; let source = String(r.source); for (const rule of cut) { if (source.split(rule).length !== 2) throw Error('sim.ts: kural bulunamadı: ' + rule); source = source.replace(rule, ''); } return { ...r, source }; } });
const Before = ((await import('../src/game/sim.ts?before' as string)) as { Sim: typeof Sim }).Sim, Stands = ((await import('../src/game/sim.ts?stands' as string)) as { Sim: typeof Sim }).Sim, Arrows = ((await import('../src/game/sim.ts?arrows' as string)) as { Sim: typeof Sim }).Sim;

/** one throw-in, from the step in which he has the ball until it leaves him. Metres */
interface Throw {
  by: Pl; /** his place */ x: number; z: number; /** how far he was moved from it, across the line and along it, and how far off it the ball has left him */ out: number; along: number; off: number; /** thrown, and after how many steps */ done: boolean; steps: number;
  /** how near anybody came to him, who, and for how many steps they touched */ near: number; who: Pl | null; touched: number; /** the most somebody beside him moved in one step, and by how much that changed his speed, m/s */ step: number; jolt: number;
  /** for how many steps a computer's man was held up by him: within HELD metres, his legs still want to go on, and they get him less than a quarter of a walk */ held: number;
}
const HELD = 1.2, WALK = 6.1 * 0.8;
/** `step` after every step of the match, while its events are still there. In the step of the release he is free again, so the man himself is looked at up to the one before */
function watch(S: Sim) {
  const all: Throw[] = [], copy = () => S.ps.map(({ x, z, vx, vz, state }) => ({ x, z, vx, vz, state })); let t: Throw | null = null, was = copy();
  return { all, step() {
    const s = S.set, on = S.phase === 'setpiece' && s?.kind === 'throwin', first = !t; if (t && !on) { t.done = S.events.some((e) => e.e === 'kick' && e.kind === 'throwin'); if (t.done) t.off = hyp(S.ball.x - t.x, S.ball.z - t.z + Math.sign(t.z) * HANDS); t = null; }
    if (on && first) all.push((t = { by: s.taker, x: s.x, z: s.z + Math.sign(s.z) * HEELS, out: 0, along: 0, off: 0, done: false, steps: 0, near: 99, who: null, touched: 0, step: 0, jolt: 0, held: 0 }));
    if (t) {
      t.steps++; t.out = Math.max(t.out, Math.abs(t.by.z - t.z)); t.along = Math.max(t.along, Math.abs(t.by.x - t.x)); let near = 99;
      for (const p of S.ps) if (p !== t.by && !p.off) { const d = hyp(p.x - t.by.x, p.z - t.by.z), q = was[p.id]; near = Math.min(near, d); if (d < t.near) { t.near = d; t.who = p; } if (first || d > 2.4) continue; t.step = Math.max(t.step, hyp(p.x - q.x, p.z - q.z)); if (p.state === 'move' && q.state === 'move') t.jolt = Math.max(t.jolt, hyp(p.vx - q.vx, p.vz - q.vz)); }
      if (near < MATES + 0.02) t.touched++; if (S.ps.some((p) => { const w = hyp(p.wx, p.wz); return p !== t!.by && !p.off && p.state === 'move' && !S.who(p) && hyp(p.x - t!.by.x, p.z - t!.by.z) < HELD && w > 0.2 && hyp(p.vx, p.vz) < 0.25 * w * WALK; })) t.held++;
    }
    was = copy();
  } };
}
/** he has stood where he belongs, and the ball has left him there */
const firm = (t: Throw) => !t.out && !t.along && t.off < 1e-9;
/** as far as he was dragged in the reported match, and what has become of it: somebody leans on him and he stands */
const dragged = (t?: Throw) => !!t && t.touched > 0 && t.out > 0.7 && t.along > 0.5 && t.off > 0.8, stood = (t?: Throw) => !!t && t.touched > 5 && firm(t);

// ------------------------------------------------------------------ whole matches
/** the hands of tools/territory.ts, so that a seed is the same match here */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 30; constructor(seed: number) { this.R = new Rng(seed); }
  step(s: Sim, team: Side, p: Pl) {
    const { I, R } = this, b = s.ball, gx = s.goalX(team), own = b.owner === p, set = s.set?.taker === p, dg = Math.hypot(gx - p.x, p.z), press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 14; }; let x = own || set ? gx - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * 0.3 : b.z + b.vz * 0.25 - p.z; const l = Math.hypot(x, z) || 1; x /= l; z /= l; I.sprint = Math.sin(s.now + p.id) > -0.3;
    if (!this.key && --this.wait < 0) { if (set && s.phase !== 'play') press(s.set!.kind === 'corner' ? 'lob' : s.set!.kind === 'penalty' ? 'shoot' : 'pass', R.int(6, 28)); else if (own && dg < 22 && R.chance(0.1)) press('shoot', R.int(20, 34)); else if (own && R.chance(0.05)) press(R.pick(['pass', 'pass', 'through', 'lob']), R.int(4, 22)); else if (!own && b.owner && b.owner.team !== team && l < 5 && R.chance(0.08)) press(R.pick(['tackle', 'slide']), R.int(3, 30)); }
    I.mx = x; I.mz = z; if (--this.left < 0) this.key = ''; for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}
interface Match { seed: number; seats: readonly Side[] | null }
/** from kick-off to the last whistle, yielded after every step while its events are still there */
function* match(Game: typeof Sim, { seed, seats }: Match) {
  const all = seats ?? [0], S = new Game({ half: 70, difficulty: [0.45, 0.76, 0.95, 0.62][seed % 4], seed, human: !!seats, style: STYLES[1 + (seed % 4)], seats: all }, [0.8, 0.8]), hands = all.map((_, i) => new Hand(seed * 7 + i + 1)), none = newInput(); S.setPhase('kickoff');
  for (let n = 0; n < 60 * 4000 && S.phase !== 'full'; n++) { S.step(DT, seats ? S.people.all.map((c, i) => hands[i].step(S, c.team, c.man)) : none); yield S; S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf(); }
}
const throws = (Game: typeof Sim, m: Match) => { let W: ReturnType<typeof watch> | null = null; for (const S of match(Game, m)) (W ??= watch(S)).step(); return W!.all; };

console.log('1. Bildirilen maç, tohum 530029');
{
  const m: Match = { seed: 530029, seats: [0, 0] }, hit = (t: Throw) => t.by.id === 6 && t.who?.id === 5 && t.touched > 0, was = throws(Before, m).find(hit), L = throws(Sim, m), now = throws(Stands, m).find(hit) /* at a sprint he walks round him in the game */, say = (t?: Throw) => (t ? `${cm(t.out)} dışa, ${cm(t.along)} yana, top ${cm(t.off)} öteden` : 'çarpışma yok');
  if (was || now) { ok('eski hata: id5 elinde top olan id6’yı sürükler', dragged(was), say(was)); ok('şimdi aynı çarpışmada kıpırdamaz', stood(now), `${say(now)}; id5 ${now?.touched} adım dibinde, en yakın ${now?.near.toFixed(2)} m`); }
  else console.log('  YOK  id5 ile id6 bugünkü oyunda bu maçta çarpışmıyor, burada ölçülmedi: aynı sınırlarla 1b ölçer');
  ok('bu maçın bütün taçları yerinden atılır', L.length > 0 && L.every(firm), `${L.length} taç`);
}

// ------------------------------------------------------------------ the reported collision, built by hand
/** A match changes with the football, and then a seed no longer leads to the collision. This throw-in does not need one: everybody has his place in the shape, a rival's ball rolls over the line, the rules do the rest and nobody is steered or cleared away.
 *  A person's man runs with the `Hand` of the matches, a computer's man walks back to his place, and the way there leads through the thrower */
type Spot = readonly [number, number];
const PAIRS: { name: string; people: 0 | 1 | 2; /** where the one who runs is when the ball goes out: metres up the pitch from there, and over the line */ from: Spot[] }[] = [
  { name: 'iki kişi', people: 2, from: [[4, -4], [-4, -4], [-7, -2]] },
  { name: 'kişi atar, bilgisayar yürür', people: 1, from: [[-4, 3]] },
  { name: 'ikisi de bilgisayar', people: 0, from: [[-4, 3]] },
];
/** metres from the halfway line, in his own half: from here a computer's man has his place further up, before the throw-in and during it. A person throws after so many steps */
const DEEP = 24, WAITS = 120;
interface Case { people: 0 | 1 | 2; team: Side; side: 1 | -1; half: 1 | 2; seed: number; from: Spot }
interface Meeting { t: Throw; /** the right two have met */ right: boolean; /** how far apart they are when the throw-in begins, and how near anybody else gets to the thrower */ gap: number; third: number }
function meeting(Game: typeof Sim, { people, team, side, half, seed, from }: Case): Meeting {
  const S = new Game({ half: 70, difficulty: 0.76, seed, human: people > 0, style: STYLES[2], seats: people ? Array<Side>(people).fill(team) : undefined }, [0.8, 0.8]);
  if (half === 2) S.nextHalf(); else S.setPhase('kickoff'); for (let i = 0; i < 10; i++) S.step(DT, newInput()); S.setPhase('play');
  // the reported two, id5 and id6. A computer's man has his place on his own wing only: on the other one it is their mirror image
  const d = S.dir[team], x = -DEEP * d, z = side * F.HZ, man = (idx: number) => S.ps[team * 11 + idx], [runner, thrower] = people === 2 || side === -d ? [man(5), man(6)] : [man(8), man(7)], foe = S.ps[(1 - team) * 11 + 6];
  for (const p of S.ps) if (p.idx) [p.x, p.z] = S.anchor(p, x, z, p.team === team);
  Object.assign(thrower, { x: x + 0.9 * d, z: z - side * 0.4 }); Object.assign(runner, { x: x + from[0] * d, z: z + side * from[1] }); [thrower, runner].slice(0, people).forEach((p, i) => S.people.take(S.people.all[i], p));
  Object.assign(S.ball, { x, z: z - side * 0.05, vz: side * 9, last: foe, lastTeam: foe.team }); S.events.length = 0;
  const W = watch(S), I = [newInput(), newInput()], legs = new Hand(seed); let held = 0, gap = 0, third = 99;
  for (let i = 0; i < 600 && !W.all[0]?.done; i++) {
    const { x, z } = runner; /* before this step: in the first one of the throw-in he may already be on his way round him */ if (people) hold(I[0], 'pass', held >= WAITS && held < WAITS + 10); if (people === 2) I[1] = legs.step(S, team, runner); S.step(DT, I); W.step(); S.events.length = 0; if (S.phase !== 'setpiece') continue;
    if (!held++) gap = hyp(x - thrower.x, z - thrower.z); for (const p of S.ps) if (p !== thrower && p !== runner) third = Math.min(third, hyp(p.x - thrower.x, p.z - thrower.z));
  }
  const t = W.all[0]; if (!t?.done) throw Error(`taç atılmadı: ${JSON.stringify({ people, team, side, half, seed, from })}`); return { t, right: t.by === thrower && t.who === runner, gap, third };
}
console.log('\n1b. Aynı çarpışma, maçtan bağımsız kurulmuş: iki çizgi, iki takım, iki devre, dört tohum');
for (const { name, people, from } of PAIRS) {
  const L = from.flatMap((from) => ([0, 1] as const).flatMap((team) => ([1, -1] as const).flatMap((side) => ([1, 2] as const).flatMap((half) => [530029, 1, 2, 3].map((seed) => { const c: Case = { people, team, side, half, seed, from }; return { was: meeting(Before, c), stands: meeting(Stands, c), now: meeting(Sim, c) }; }))))), both = L.flatMap((s) => [s.was, s.stands, s.now]), W = L.map((s) => s.was.t), T = L.map((s) => s.stands.t), N = L.map((s) => s.now.t), sum = (L: Throw[]) => L.reduce((n, t) => n + t.touched, 0);
  console.log(`  ${name}, ${L.length} taç`);
  ok('koşan uzaktan gelir, başka kimse karışmaz', both.every((m) => m.right && m.gap > 1.5 && m.third > 2.4) && L.every((s) => s.was.gap === s.now.gap && s.was.gap === s.stands.gap), `en az ${least(both.map((m) => m.gap)).toFixed(2)} m öteden başlar, üçüncü adam en yakın ${least(both.map((m) => m.third)).toFixed(2)} m`);
  ok('eski hata: her birinde atıcıyı sürükler', W.every(dragged), `en az ${cm(least(W.map((t) => t.out)))} enine, ${cm(least(W.map((t) => t.along)))} boyuna, top ${cm(least(W.map((t) => t.off)))} öteden; en çok ${most(W.map((t) => t.off)).toFixed(2)} m`);
  ok('şimdi aynı çarpışmada kıpırdamaz', T.every(stood) && least(T.map((t) => t.near)) > MATES - 0.01, `en az ${least(T.map((t) => t.touched))} adım dibinde, en yakın ${least(T.map((t) => t.near)).toFixed(2)} m; kayma en çok ${cm(most(T.map((t) => Math.max(t.out, t.along, t.off))))}`);
  if (people < 2) { const H = T.filter((t) => t.held > 10).map((t) => t.held); ok('he only stood: many a man who walks is held up by him', H.length > T.length / 4, `${H.length} of ${T.length} for more than 10 steps, the longest for ${most(H)}`); }
  if (people === 2) ok('now a sprint takes him round, and nobody leans on him longer', N.every(firm) && least(N.map((t) => t.near)) > MATES - 0.01 && L.every((s) => s.now.t.touched <= s.stands.t.touched) && sum(N) < sum(T) / 2, `${N.filter((t) => !t.touched).length} of ${N.length} do not touch him at all; at his chest for ${sum(N)} steps in all, before ${sum(T)}; the thrower moves ${cm(most(N.map((t) => Math.max(t.out, t.along, t.off))))}`);
  if (people < 2) ok('now he walks round him and is never held up', N.every((t) => firm(t) && !t.held) && least(N.map((t) => t.near)) > MATES, `nearest ${least(N.map((t) => t.near)).toFixed(2)} m, and the thrower moves ${cm(most(N.map((t) => Math.max(t.out, t.along, t.off))))}`);
}

// ------------------------------------------------------------------ somebody runs at him
type Who = 'kişi' | 'arkadaş' | 'rakip'; interface Scene { team: Side; side: 1 | -1; who: Who; /** where he comes from: along the line, into the pitch; and how far beside the man he wants to pass */ from: readonly [number, number]; by: number; /** a person who holds his arrow only */ jogs?: boolean }
interface Run { t: Throw; /** seconds until he is past the ball in those hands, Infinity = not even half a second after it has left them. The computer throws when it likes, and that may be the very moment he comes past: the clock runs on, and from then on the place the ball has left counts */ past: number; /** how far the man is moved in the half second after the release, and the most either of the two moves in one step of it */ after: number; hop: number; /** as far as the one who runs gets in one step at a full sprint, `move` in sim.ts */ sprint: number; /** the way of both, step by step */ way: string }
/** A throw-in with nobody near but the one who runs: a person holds his arrow and sprints, a computer's man has his place behind him and goes there as he always does */
function run(Game: typeof Sim, c: Scene): Run {
  const human = c.who === 'kişi', S = new Game({ half: 600, difficulty: 0.76, seed: 11, human, seats: human ? [c.team, c.team] : undefined }, [0.8, 0.8]), I = [newInput(), newInput()]; S.setPhase('play'); S.dead('throwin', c.team, -4, c.side * F.HZ); for (let i = 0; i < 400 && S.phase !== 'setpiece'; i++) S.step(DT, I);
  const t = S.set!.taker, his = S.people.who(t), q = human ? his!.mate!.man : S.mates(c.who === 'rakip' ? 1 - c.team : c.team).find((p) => p !== t && p.idx > 5)!, x = c.from[0], z = -c.side * c.from[1], l = hyp(x, z), ux = -x / l, uz = -z / l, two = [t, q], spots = () => two.map((p) => ({ x: p.x, z: p.z }));
  const clear = () => { for (const p of S.ps) if (!two.includes(p) && p.idx) { p.x = 30 + p.idx; p.z = -c.side * (10 + p.team * 8); p.vx = p.vz = 0; } }; clear(); Object.assign(q, { x: t.x + x - uz * c.by, z: t.z + z + ux * c.by, vx: ux * 5, vz: uz * 5, state: 'move', kick: null }); S.events.length = 0;
  const W = watch(S), way: number[] = []; W.step(); const r: Run = { t: W.all[0], past: Infinity, after: 0, hop: 0, sprint: 8.6 * 1.05 * q.speed * DT, way: '' }; let gone = -1, last = spots(), left = last[0], at = last[0];
  for (let i = 0; i < 260 && gone < 30; i++) {
    clear(); if (human) { const me = I[his!.mate!.seat]; me.mx = ux; me.mz = uz; me.sprint = !c.jogs; hold(I[his!.seat], 'pass', i >= 80 && i < 90); } else { q.think = 9; Object.assign(S.plan[q.id], { x: t.x + ux * 6 - uz * c.by, z: t.z + uz * 6 + ux * c.by, run: true }); }
    S.step(DT, I); W.step(); S.events.length = 0; way.push(t.x, t.z, q.x, q.z); if (r.t.done) { if (++gone === 0) left = spots()[0]; r.after = Math.max(r.after, hyp(t.x - left.x, t.z - left.z)); two.forEach((p, j) => { r.hop = Math.max(r.hop, hyp(p.x - last[j].x, p.z - last[j].z)); }); }
    else at = spots()[0]; if (r.past === Infinity && (q.x - at.x) * ux + (q.z - at.z) * uz > MATES) r.past = (i + 1) * DT; last = spots();
  } r.way = way.join(); return r;
}
const FROM = [[-4, 0], [4, 0], [0, 4], [-3, 3], [2.5, -2.5]] as const /* along the line from either end, straight and across from the pitch, and from behind */, WHO = ['kişi', 'arkadaş', 'rakip'] as const;
const scenes = (by: number) => WHO.flatMap((who) => ([0, 1] as const).flatMap((team) => ([1, -1] as const).flatMap((side) => FROM.map((from) => ({ c: { team, side, who, from, by }, was: run(Before, { team, side, who, from, by }), stands: run(Stands, { team, side, who, from, by }), arrows: run(Arrows, { team, side, who, from, by }), now: run(Sim, { team, side, who, from, by }) })))));
const straight = scenes(0), brush = [0.15, 0.4, 0.7, -0.15, -0.4, -0.7].flatMap(scenes), all = [...straight, ...brush], beside = [1.3, -1.6].flatMap(scenes);
console.log(`\n2. Üstüne koşulan ${all.length} taç: iki çizgi, iki takım, beş yön`);
for (const who of WHO) { const L = all.filter((s) => s.c.who === who), T = L.map((s) => s.was.t); ok(`eski hata: ${who} her birinde onu iter`, L.every((s) => s.was.t.off > 0.05), `topun çıktığı yer en az ${cm(least(T.map((t) => t.off)))}, en çok ${(most(T.map((t) => t.off))).toFixed(2)} m kayar`); ok('şimdi ayağı çizgide, top elinde', L.every((s) => [s.stands, s.now].every((r) => r.t.done && firm(r.t))), `${L.length} taç, ${cm(most(L.flatMap((s) => [s.stands.t.off, s.now.t.off])))}`); }
{ const L = all.map((s) => ({ ...s, lap: (s.c.who === 'rakip' ? FOES : MATES) - Math.min(s.stands.t.near, s.now.t.near) })), hit = L.filter((s) => s.lap > -0.02); ok('kimse içinden geçmez, dibine kadar gelebilir', most(L.map((s) => s.lap)) < 0.01 && hit.length > all.length / 2, `iki gövde en çok ${cm(Math.max(0, most(L.map((s) => s.lap))))} iç içe; ${hit.length} taçta değerler`); }
{ const T = all.flatMap((s) => [s.stands.t, s.now.t]), W = all.map((s) => s.was.t); ok('koşan ışınlanmaz, duvara çarpmış gibi de durmaz', all.every((s) => Math.max(s.stands.t.step, s.now.t.step) <= s.now.sprint + 1e-9) && most(T.map((t) => t.jolt)) < 1.2, `adımda en çok ${cm(most(T.map((t) => t.step)))}, kendi deparından hızlı değil; hızı adımda en çok ${most(T.map((t) => t.jolt)).toFixed(2)} m/s değişir, önce ${most(W.map((t) => t.jolt)).toFixed(2)}`); }
{ const L = brush.filter((s) => Math.abs(s.c.by) >= 0.4), R = L.flatMap((s) => [s.stands, s.now]), slow = most(L.flatMap((s) => [s.stands.past - s.was.past, s.now.past - s.was.past])); ok('omzuna gelen takılmaz, yanından geçip gider', R.every((r) => r.past < 1.4) && slow < 0.1, `en geç ${most(R.map((r) => r.past)).toFixed(2)} s, öncekinden en çok ${Math.max(0, slow).toFixed(2)} s geç`); }
{ const L = straight.filter((s) => s.c.who !== 'kişi'), P = L.map((s) => s.stands), H = P.map((r) => r.t.held * DT); ok('he only stood: whoever comes straight at him is stuck', P.every((r) => r.t.held > 20 && !(r.past < 1.4)), `held up for ${least(H).toFixed(2)} to ${most(H).toFixed(2)} s at his chest; ${P.filter((r) => r.past === Infinity).length} of ${P.length} are not past him half a second after the ball has gone either`); }
{ const L = all.filter((s) => s.c.who !== 'kişi'), R = L.map((s) => s.now), slow = most(L.map((s) => (s.was.past < Infinity ? s.now.past - s.was.past : 0))); ok('now every man of the computer walks round him', R.every((r) => !r.t.held && r.past < 1.4) && slow < 0.1, `${R.length} throw-ins, straight at him and off either shoulder: nobody is held up, past him after ${most(R.map((r) => r.past)).toFixed(2)} s at the latest, never nearer than ${least(R.map((r) => r.t.near)).toFixed(2)} m`);
  const key = ({ c }: (typeof L)[number]) => [c.who, c.from, c.by].join(), odd = L.filter((s) => s.now.past !== L.find((q) => key(q) === key(s))!.now.past); ok('the same for both sides, on both lines', !odd.length, odd.length ? odd.slice(0, 3).map((s) => JSON.stringify(s.c)).join(' | ') : `${L.length / 4} ways to come, each of them four times to the step`); }
ok('a person who holds his arrow is not steered by that walk', all.every((s) => s.c.who !== 'kişi' || s.arrows.way === s.stands.way), `${all.filter((s) => s.c.who === 'kişi').length} runs are the same bit for bit with and without the walk round him`);
const jogs = [...straight, ...brush, ...beside].filter((s) => s.c.who === 'kişi').map(({ c }) => { const j = { ...c, jogs: true }; return { c, stands: run(Stands, j), arrows: run(Arrows, j), now: run(Sim, j) }; });
ok('and a person who does not sprint is steered by nothing', jogs.every((s) => s.now.way === s.stands.way && s.now.way === s.arrows.way) && jogs.some((s) => s.now.past === Infinity), `${jogs.length} runs at a jog are the same bit for bit in the game as with the arrows alone, ${jogs.filter((s) => s.now.past === Infinity).length} of them stay at his chest as they did`);
ok('the sprint of a person means nothing to the computer', [...all, ...beside].every((s) => s.c.who === 'kişi' || s.now.way === s.arrows.way), `${[...all, ...beside].filter((s) => s.c.who !== 'kişi').length} runs of team-mates and rivals are the same bit for bit`);
{ const L = all.filter((s) => s.c.who === 'kişi'), R = L.map((s) => s.now), P = straight.filter((s) => s.c.who === 'kişi'), lag = most(L.map((s) => (s.arrows.past < Infinity ? s.now.past - s.arrows.past : 0)));
  ok('a person at a sprint: from every side he was stuck', P.every((s) => s.arrows.past === Infinity && s.arrows.t.touched > 50), `${P.length} runs straight at him, at his chest for ${least(P.map((s) => s.arrows.t.touched))} to ${most(P.map((s) => s.arrows.t.touched))} steps`);
  ok('now he slips past his shoulder, from every side', R.every((r) => !r.t.touched && firm(r.t) && r.past < 0.75) && lag <= 1e-9, `${R.length} runs, past him after ${most(R.map((r) => r.past)).toFixed(2)} s at the latest and never later than before, never nearer than ${least(R.map((r) => r.t.near)).toFixed(2)} m`); }
ok('taç gecikmez', all.every((s) => s.now.t.steps === s.was.t.steps && s.stands.t.steps === s.was.t.steps), `${least(all.map((s) => s.now.t.steps))} ile ${most(all.map((s) => s.now.t.steps))} adım, hepsi önceki kadar`);

// ------------------------------------------------------------------ a person at a sprint
/** Two people on one side. One of them has the throw-in at `at` on the line and throws after 80 steps, the other one runs along the line at him: `seat` = which of them runs, `along` = which way, `by` = so far beside the thrower he aims, towards the pitch */
interface Drill { team: Side; side: 1 | -1; seat: 0 | 1; along: 1 | -1; at: number; by: number; /** metres before him, and how fast he already runs, m/s: 4 and 5 */ from?: number; v?: number; /** how far he pushes the arrow, and with the sprint or not: 1, true */ push?: number; sprint?: boolean; /** it is a rival's person who runs */ foe?: boolean; /** it is a free kick further in */ kick?: boolean }
interface Drilled { /** step by step: how far he is past him, how far beside him towards the pitch, how fast; whether his legs are sent anywhere but where the arrow points, whether that arrow leads through the thrower from where he stood before the step, whether the ball is still awaited, and how fast he was leaving the thrower */ steps: { on: number; off: number; v: number; side: number; bent: boolean; through: boolean; set: boolean; leaves: number }[]; way: string; /** the thrower and his ball until it is gone. Whom he turns to with the throw is up to where everybody is by then */ thrower: string; /** the first step in which it is */ out: number; /** arrows, sprint and both men stay with the person they belong to */ kept: boolean }
/** `does` = what the runner changes with his hands in step i. `old` = from this step on ARROWS plays the same match on, -1 = from the one after the throw */
function drill(Game: typeof Sim, c: Drill, does: (i: number, I: Input) => void = () => {}, old = Infinity): Drilled {
  const foe = (1 - c.team) as Side, S = new Game({ half: 600, difficulty: 0.76, seed: 11, human: true, seats: !c.foe ? [c.team, c.team] : c.seat ? [c.team, foe] : [foe, c.team] }, [0.8, 0.8]), I = [newInput(), newInput()], R = S.people.all[c.seat], O = S.people.all[1 - c.seat]; S.setPhase('play'); S.dead(c.kick ? 'freekick' : 'throwin', c.team, c.at, c.side * (c.kick ? 15 : F.HZ)); for (let i = 0; i < 400 && S.phase !== 'setpiece'; i++) S.step(DT, I);
  const t = S.set!.taker; if (S.people.who(t) !== O) { const q = O.man; S.people.take(O, t); S.people.take(R, q); } const q = R.man, { x, z } = t, D: Drilled = { steps: [], way: '', thrower: '', out: -1, kept: true }, way: number[] = [], his: unknown[] = []; if (O.man !== t || q === t || q.team !== (c.foe ? foe : c.team)) throw Error('the two people are not where they belong');
  Object.assign(q, { x: x - c.along * (c.from ?? 4), z: z - c.side * c.by, vx: c.along * (c.v ?? 5), vz: 0, face: (c.along * Math.PI) / 2, state: 'move', kick: null });
  for (let i = 0; i < 150; i++) {
    for (const p of S.ps) if (p !== t && p !== q && p.idx) { p.x = 30 + p.idx; p.z = -c.side * (10 + p.team * 8); p.vx = p.vz = 0; } if (i === old || (old < 0 && D.out >= 0)) Object.setPrototypeOf(S, Arrows.prototype);
    const me = I[c.seat]; me.mx = c.along * (c.push ?? 1); me.mz = 0; me.sprint = c.sprint ?? true; does(i, me); hold(I[1 - c.seat], 'pass', i >= 80 && i < 90); const { mx, mz, sprint } = me, leaves = (q.x - x) * q.vx + (q.z - z) * q.vz, l = hyp(mx, mz) || 1, through = ((x - q.x) * mx + (z - q.z) * mz) / l > 0 && Math.abs((x - q.x) * mz - (z - q.z) * mx) / l < MATES; S.step(DT, I); S.events.length = 0; const set = S.phase === 'setpiece';
    if (!set && D.out < 0) D.out = i; D.steps.push({ on: (q.x - x) * c.along, off: (z - q.z) * c.side, v: hyp(q.vx, q.vz), side: -q.vz * c.side, bent: q.wx !== mx || q.wz !== mz, through, set, leaves: leaves / hyp(q.x - x, q.z - z) }); way.push(q.x, q.z, q.vx, q.vz, q.face, t.x, t.z, S.ball.x, S.ball.y, S.ball.z, S.rng.s); if (!set) continue;
    his.push(t.x, t.z, t.kick ? '' : t.face, t.state, t.t, t.kick?.ax, t.kick?.az, S.ball.x, S.ball.y, S.ball.z); D.kept &&= R.man === q && O.man === t && R.mx === mx && R.mz === mz && R.sprint === sprint && me.mx === mx && me.mz === mz && me.sprint === sprint;
  } D.way = way.join(); D.thrower = his.join(); return D;
}
/** the first step in which he is past him, and for how many he stands there while the ball is awaited */
const passed = (d: Drilled) => { const i = d.steps.findIndex((s) => s.on > MATES); return i < 0 ? Infinity : i; }, stuck = (d: Drilled) => d.steps.filter((s) => s.set && s.v < 1).length, close = (d: Drilled) => least(d.steps.filter((s) => s.set).map((s) => hyp(s.on, s.off)));
/** both lines, both sides, either person, both ways along it; in the middle and near either end */
const grid = (at: number[], more: Partial<Drill> = {}): Drill[] => at.flatMap((at) => ([0, 1] as const).flatMap((team) => ([1, -1] as const).flatMap((side) => ([0, 1] as const).flatMap((seat) => ([1, -1] as const).map((along) => ({ team, side, seat, along, at, by: 0, ...more }))))));
const ENDS = [-44, -4, 44];
console.log('\n2b. Two people: one has the throw-in, the other one sprints along the line straight at him');
{
  const L = grid(ENDS).map((c) => ({ c, was: drill(Arrows, c), now: drill(Sim, c), free: drill(Sim, { ...c, by: 1.3 }) })), W = L.map((s) => s.was), N = L.map((s) => s.now), pair = (s: (typeof L)[number], k: number) => s.now.steps[k].v - s.free.steps[k].v, K = [...Array(60).keys()];
  ok('the old error: his legs run on the spot until it is gone', W.every((d) => stuck(d) > 80 && passed(d) > d.out), `${L.length} throw-ins, for ${least(W.map(stuck))} to ${most(W.map(stuck))} steps, and the ball leaves in step ${[...new Set(W.map((d) => d.out + 1))]}`);
  ok('now he runs past him and never stands', N.every((d) => !stuck(d) && close(d) > MATES + 0.02), `past him after ${least(N.map((d) => passed(d) + 1))} to ${most(N.map((d) => passed(d) + 1))} steps, never nearer than ${least(N.map(close)).toFixed(2)} m`);
  ok('it costs him next to nothing, and it gives him nothing', L.every((s) => passed(s.now) - passed(s.free) <= 3 && K.every((k) => pair(s, k) < 1e-9 && pair(s, k) > -0.8)), `${most(L.map((s) => passed(s.now) - passed(s.free)))} steps later than with a clear way, at most ${(-least(L.flatMap((s) => K.map((k) => pair(s, k))))).toFixed(2)} m/s slower in any step and never faster`);
  ok('one bow on the side of the pitch, then his own way again', N.every((d) => { const B = d.steps.flatMap((s, i) => (s.set && s.bent ? [i] : [])), e = d.steps[d.out - 1]; return B.length > 5 && B.at(-1)! - B[0] === B.length - 1 && e.off > MATES && e.off < 1.5 && Math.abs(e.side) < 1e-6; }), `his legs are led for ${least(N.map((d) => d.steps.filter((s) => s.set && s.bent).length))} to ${most(N.map((d) => d.steps.filter((s) => s.set && s.bent).length))} steps, and he runs on ${least(N.map((d) => d.steps[d.out - 1].off)).toFixed(2)} to ${most(N.map((d) => d.steps[d.out - 1].off)).toFixed(2)} m beside his line`);
  ok('a mirror image on both lines, both ways, at both ends', N.every((d) => K.every((k) => Math.abs(d.steps[k].on - N[0].steps[k].on) + Math.abs(d.steps[k].off - N[0].steps[k].off) < 1e-6)), `${N.length} runs, 60 steps each`);
  ok('the first and the second person: the same to the bit', L.every((s) => !s.c.seat || L.some((o) => !o.c.seat && o.now.way === s.now.way && o.c.at === s.c.at && o.c.team === s.c.team && o.c.side === s.c.side && o.c.along === s.c.along)) && L.every((s) => drill(Sim, s.c).way === s.now.way), 'and every run once more');
  ok('the thrower, his ball, arrows and men are left alone', L.every((s) => s.now.thrower === s.was.thrower && s.now.out === s.was.out && s.now.kept), 'until it leaves his hands, to the bit');
  const near = [0.4, -0.4, 0.9, -0.9].flatMap((by) => grid([-4], { by })).map((c) => ({ c, was: drill(Arrows, c), now: drill(Sim, c) })); ok('off a shoulder he takes that one', near.every((s) => s.now.steps.every((e) => !e.set || e.off * s.c.by > 0) && !stuck(s.now) && passed(s.now) <= passed(s.was) && close(s.now) > MATES + 0.02), `${near.length} runs 0.4 and 0.9 m beside him, up to ${most(near.map((s) => passed(s.was) - passed(s.now)))} steps sooner than before`);
}
console.log('\n2c. He lets go');
{
  const N = [8, 14, 20], does: Record<string, (I: Input, along: number) => void> = { 'lets the sprint go': (I) => { I.sprint = false; }, 'lets the arrow go': (I) => { I.mx = 0; }, 'turns back': (I, a) => { I.mx = -a; }, 'turns away up': (I) => { I.mx = 0; I.mz = -1; }, 'turns away down': (I) => { I.mx = 0; I.mz = 1; } };
  for (const [name, act] of Object.entries(does)) { const L = grid([-4]).flatMap((c) => N.map((n) => { const hands = (i: number, I: Input) => { if (i >= n) act(I, c.along); }; return { n, now: drill(Sim, c, hands), old: drill(Sim, c, hands, n) }; })), again = L.filter((s) => s.now.steps.some((e, i) => i >= s.n && e.set && e.bent)), out = (d: Drilled, n: number) => { const i = d.steps.findIndex((e, i) => i > n && Math.abs(e.off) > MATES && e.off < 0); return i < 0 ? Infinity : i; };
    ok(`${name}: it is over in that very step`, L.every((s) => s.now.steps[s.n - 1].bent && !s.now.steps[s.n].bent && s.now.steps.every((e, i) => i < s.n || !e.set || !e.bent || e.through) && s.now.kept) && (!again.length || name.startsWith('turns away')) && L.every((s) => again.includes(s) || s.now.way === s.old.way), `${L.length - again.length} of ${L.length} runs, in step ${N.map((n) => n + 1).join(', ')}: from there on the same bit for bit as with the arrows alone`);
    if (again.length) ok('  the others: the new arrow leads through him as well', again.length < L.length / 4 && again.every((s) => s.now.steps.findIndex((e, i) => i >= s.n && e.bent) > s.n && out(s.now, s.n) <= out(s.old, s.n)), `${again.length} runs, led from ${least(again.map((s) => s.now.steps.findIndex((e, i) => i >= s.n && e.bent) - s.n))} steps later on, and across the line ${least(again.map((s) => out(s.old, s.n) - out(s.now, s.n)))} steps sooner than with the arrows alone`); }
  { const L = grid([-4]).map((c) => drill(Sim, c, (i, I) => { if (i >= 10 && i < 13) I.sprint = false; })); ok('and it is back as soon as he sprints again', L.every((d) => d.steps[9].bent && [10, 11, 12].every((i) => !d.steps[i].bent) && d.steps[13].bent && !stuck(d)), `${L.length} runs, three steps without`); }
  { const L = [16, 16.5, 17, 17.5, 18, 18.5].flatMap((from) => grid([-4], { from })).map((c) => ({ now: drill(Sim, c), old: drill(Sim, c, undefined, -1) })), B = L.filter((s) => { const e = s.now.steps[s.now.out - 1]; return e.bent && e.on < 0; }); ok('the ball leaves while he is on his way round: over as well', B.length >= 32 && L.every((s) => s.now.way === s.old.way), `${B.length} of ${L.length} runs are in the bow then, and from the next step on all are the same bit for bit as with the arrows alone`); }
}
console.log('\n2d. Nobody else is led anywhere');
{
  const cases: Record<string, Partial<Drill>> = { 'without the sprint': { sprint: false }, 'without the sprint, from a stand': { sprint: false, from: 1.2, v: 0 }, 'the arrow half way, with the sprint': { push: 0.5 }, 'no arrow, only the sprint': { push: 0 }, 'he stands beside him with the sprint down': { push: 0, from: 1, v: 0 }, 'he would just not touch him': { by: 0.97 }, 'the same on the other side': { by: -0.97 }, 'past him already': { from: -0.3, by: 1 }, 'away from him': { from: -1, v: 5 }, 'a rival’s person': { foe: true }, 'a free kick': { kick: true } };
  for (const [name, more] of Object.entries(cases)) { const L = grid([-4], more).map((c) => ({ c, was: drill(Arrows, c), now: drill(Sim, c) })); ok(name, L.every((s) => s.now.way === s.was.way && s.now.kept && (s.c.foe || s.c.kick || s.now.steps.every((e) => !e.set || !e.bent))), `${L.length} runs are the same bit for bit`); }
  const L = grid([-4], { from: 1.5, v: -7 }).map((c) => drill(Sim, c)); ok('still on his way from him: first he has to turn round', L.every((d) => d.steps.every((e) => !e.set || !(e.bent && e.leaves > 2)) && d.steps[0].leaves > 2 && passed(d) < d.out && !d.steps.some((e, i) => i > passed(d) && e.set && e.bent)), `${L.length} runs, led from step ${least(L.map((d) => d.steps.findIndex((e) => e.bent) + 1))} on and past him after ${most(L.map((d) => passed(d) + 1))}`);
  const S = grid([-4], { from: 1, v: 0 }).map((c) => ({ was: drill(Arrows, c), now: drill(Sim, c) })); ok('from a stand at his chest the sprint takes him past', S.every((s) => stuck(s.was) > 100 && stuck(s.now) < 5 && passed(s.now) < 45 && close(s.now) > MATES - 0.01), `${S.length} runs, past him after ${most(S.map((s) => passed(s.now) + 1))} steps, before he stood there for ${least(S.map((s) => stuck(s.was)))}`);
}

console.log('\n3. Kuralın sınırı');
{ const at = (c: Scene) => c.who === 'kişi' && !c.by, L = [...straight.filter((s) => at(s.c)).map((s) => s.arrows) /* at a sprint he is past him by then, in the game */, ...jogs.filter((s) => at(s.c)).map((s) => s.now)]; ok('top çıkınca atıcı yine itilir', L.every((r) => r.after > 0.05), `üstüne yürüyen kişi yarım saniyede en az ${cm(least(L.map((r) => r.after)))} iter`); ok('bırakış anında kimse sıçramaz', all.every((s) => Math.max(s.stands.hop, s.now.hop) <= s.now.sprint + 1e-9), `adımda en çok ${cm(most(all.flatMap((s) => [s.stands.hop, s.now.hop])))}`); }
ok('yanından geçene karışmaz', beside.every((s) => s.now.way === s.was.way && s.stands.way === s.was.way), `1,3 ve 1,6 m öteden ${beside.length} koşu bit bit aynı`);

// ------------------------------------------------------------------ the rest of the football
console.log('\n4. Eşlenik maçlar');
{
  const print = (S: Sim) => [S.phase, S.rng.s, S.ball.x, S.ball.y, S.ball.z, ...S.ps.flatMap((p) => [p.x, p.z, p.vx, p.vz, p.face, p.t])].join(), sets = new Map<string, number>(), wrong: string[] = []; let same = 0, split = 0, held = 0, soft = 0, round = 0, odd = 0, slips = 0, lost = 0;
  for (const seats of [null, [0], [0, 1], [0, 0]] as const) for (let i = 0; i < 6; i++) {
    { // the walk round him by itself: nothing changes before a man of the computer is near somebody who waits with the ball in his hands
      const m: Match = { seed: 530000 + i, seats }, A = match(Stands, m), B = match(Arrows, m); for (;;) { const a = A.next(), b = B.next(); if (a.done || b.done) { if (a.done !== b.done) odd++; break; } const S = b.value, s = S.set; if (print(a.value) === print(S)) continue; round++; if (S.phase !== 'setpiece' || s?.kind !== 'throwin' || !S.ps.some((p) => p !== s.taker && !p.off && !S.who(p) && hyp(p.x - s.taker.x, p.z - s.taker.z) < 3.6)) odd++; break; }
    }
    { // the sprint past him by itself: nothing changes before the other person on the thrower's side is near him with the sprint and a firm arrow
      const m: Match = { seed: 530000 + i, seats }, A = match(Arrows, m), B = match(Sim, m); for (;;) { const a = A.next(), b = B.next(); if (a.done || b.done) { if (a.done !== b.done) lost++; break; } const S = b.value, s = S.set; if (print(a.value) === print(S)) continue; slips++; if (seats?.length !== 2 || seats[1] || S.phase !== 'setpiece' || s?.kind !== 'throwin' || !S.people.all.some((c) => c.man !== s.taker && c.team === s.team && c.sprint && hyp(c.mx, c.mz) >= 0.7 && hyp(c.man.x - s.taker.x, c.man.z - s.taker.z) < 3.6)) lost++; break; }
    }
    const m: Match = { seed: 530000 + i, seats }, A = match(Before, m), B = match(Stands, m); let parted = false; for (;;) {
      const a = A.next(), b = B.next(); if (a.done || b.done) { if (a.done !== b.done) wrong.push(`${m.seed} biri önce biter`); break; } const S = b.value; for (const e of S.events) if (e.e === 'kick' && S.sinceKick === 0 && S.rules.direct) sets.set(S.rules.direct, (sets.get(S.rules.direct) ?? 0) + 1); if (S.ball.owner && S.inHands(S.ball.owner)) held++;
      if (print(a.value) === print(S)) continue; parted = true; const s = S.set, t = s?.taker; if (S.phase !== 'setpiece' || s?.kind !== 'throwin' || !S.ps.some((p) => p !== t && Math.hypot(p.x - t!.x, p.z - t!.z) < 2)) wrong.push(`${m.seed} ${S.phase} ${s?.kind}`); break;
    } if (parted) split++; else same++;
  }
  for (let i = 0; i < 12; i++) soft += +throws(Sim, { seed: 530000 + i, seats: [0, 0] }).some((t) => t.done && !firm(t));
  ok('yalnız elinde top olan atıcıya dayanılan taçta ayrılır', !wrong.length && same > split, wrong.slice(0, 4).join(' | ') || `${same} maç bit bit aynı, ${split} maç böyle bir taçta ayrılır`); ok('aynı kalanlarda öteki duran toplar ve kaleci de vardı', ['corner', 'goalkick', 'freekick', 'penalty'].every((k) => sets.has(k)) && held > 600, `${[...sets].map(([k, n]) => `${k} ${n}`).join(', ')}; top ${(held * DT).toFixed(0)} s kalecinin elinde`); ok('iki kişinin aynı takımda oynadığı maçlarda hiçbir taç kaymaz', !soft, '12 maç');
  ok('the walk round him changes nothing anywhere else', !odd && round < 12, `24 matches, ${24 - round} of them the same bit for bit with and without it, ${round} part while a man of the computer is near such a thrower`);
  ok('nor does the sprint past him', !lost && slips <= 6, `24 matches, ${24 - slips} of them the same bit for bit with and without it, ${slips} of the 6 with two people on one side part while the other one sprints at the thrower`);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
