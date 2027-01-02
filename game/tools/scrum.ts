// node --experimental-transform-types tools/scrum.ts - the keeper lies on the turf and somebody gets to the ball right in front of him. Is he as solid in one goal as in the other?
// Men move one after the other, the keeper of the first side before every rival, that of the second side after them. Each scene is played twice, the second time with the pitch turned round by half a circle:
// the same save, the same man, the same dice. Whatever is different then comes from the place in the list and from nothing else.
// For that the two have to begin alike, and a match does not deal them the same (`alike`). So everything is played three times: as the match deals it, then both sides with what the first one has been dealt,
// and both with what the second one has. Every pair has to end alike, but for the shot (2) as the match deals it: there the ball is at the feet of a man with a stride of his own. In 1, 3 and 4 it is loose.
// 1. a rival slides into the loose ball beside him   2. a rival has it at his feet and shoots, from right there up to three metres away   3. he lies on his line or behind it: what is in is in
// Every limit is measured here on purpose, not imported from the game; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, IDLE = newInput(), hyp = Math.hypot, T0 = Date.now(), /** the keepers take turns in thinking, that many steps later it is the other one's (tools/mirror.ts) */ TURN = 105;
/** the part of him nobody can deny, metres: from his thighs to his forehead, as high as he is thick */
const BODY = { FEET: -0.45, HEAD: 0.7, TALL: 0.35 };
let bad = 0; const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(48)} ${note}`); };

type End = 0 | 1;
/** the side whose lot both are given, null = to each his own */
type Lot = End | null;
/** the keeper on the turf, the rival, and which way the keeper's side plays. `lot` = what the two of them have begun with */
interface Scene { s: Sim; g: Pl; by: Pl; d: number; lot: string }
/** which way he looks, and from his hips to his head */
const axes = (g: Pl) => { const f = Math.sin(g.face), c = Math.cos(g.face), m = g.clip.endsWith('_M') ? -1 : 1; return [f, c, c * m, -f * m]; };
/** seen from him as he lies: how far in front of him, and how far from his hips towards his head; and back */
const seen = (g: Pl, x: number, z: number): [number, number] => { const [fx, fz, hx, hz] = axes(g), X = x - g.x, Z = z - g.z; return [X * fx + Z * fz, X * hx + Z * hz]; };
const place = (g: Pl, a: number, l: number): [number, number] => { const [fx, fz, hx, hz] = axes(g); return [g.x + a * fx + l * hx, g.z + a * fz + l * hz]; };
/** the side of him the pitch is on, wherever he looks */
const front = ({ g, d }: Scene) => Math.sign(Math.sin(g.face) * d) || 1;
/** he has thrown himself, the ball is dealt with, he is down and does not get up yet */
const lies = (g: Pl) => g.state === 'dive' && !!g.save?.done && /low|mid|top/.test(g.save.kind) && g.t >= g.save.land && g.lock - g.t > 0.32;

/** They are all the same men, but each has dice of his own for where he is in his stride and when he thinks next.
 *  Here both sides get what this match has dealt to one of them: another stride in every match, and nobody's place in the list is touched */
function alike(s: Sim, side: End) { for (const p of s.ps) { const { ph, think } = s.ps[side * 11 + p.idx]; Object.assign(p, { ph, think }); } }
/** The save is over and the ball is given to him: where he has been off to until now belongs to the ball before. Gloves throw their dice for one touchline first and then for the other, which is fair to both but not the same rebound at either end,
 *  and he would begin the scene on his way to another place */
function afresh(s: Sim, p: Pl) { const r = s.rescue as any; Object.assign(s.plan[p.id], { x: p.x, z: p.z, run: false }); r.jobs[p.id] = r.after[p.team] = null; }
/** how good he is, and how he begins */
const begins = (s: Sim, p: Pl) => JSON.stringify([p.left, p.speed, p.skill, p.power, p.ph, p.think, s.cpu(p.team)]);

/** a real save, hard and wide enough that he can only turn it away. From the moment he lies there the scene is ours */
function down(n: number, end: End, R: Rng, side: Lot): Scene | null {
  const s = new Sim({ half: 600, difficulty: 0.76, seed: 5000 + n, human: false }, [0.8, 0.8]), g = s.gk(end), by = s.mates(1 - end)[9], d = s.dir[end], z = R.range(-3, 3), to = (R.chance(0.5) ? 1 : -1) * R.range(1.5, 2.3), y = R.range(0.15, 1.3), v = R.range(30.5, 33);
  s.tilt = [d, d]; /* the side a shape leans to before the ball has been anywhere is turned round with the pitch */ if (side !== null) alike(s, side); const lot = begins(s, g) + begins(s, by);
  for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1; s.tick = end * TURN; Object.assign(g, { x: d * (1.2 - F.HX), z: 0, face: (Math.PI / 2) * d, react: 0.1 }); Object.assign(by, { x: d * (17.5 - F.HX), z: d * z, cool: 2 });
  s.putBall(d * (17 - F.HX), d * z); (s as any).launch(-d * F.HX, y, d * to, hyp(17, to - z) / v); Object.assign(s.ball, { last: by, lastTeam: by.team, shot: { by, t: 0, on: false, fine: false, dist: 17, pen: false } }); s.lastShot = { by, t: s.now }; s.sinceKick = 0; s.turnedAt = s.now;
  for (let i = 0; i < 80 && s.phase === 'play'; i++) { s.step(DT, IDLE); if (lies(g)) return g.save!.out === 'miss' || s.ball.owner ? null : { s, g, by, d, lot }; } return null;
}

/** what has become of it. `through` = where the ball has come out on the other side of him, `leap` = metres it has moved in one step beyond its own pace, `at` = where it is in the end, seen from the middle of his goal line */
interface Run { lot: string; through: string; leap: number; hit: boolean; goal: boolean; at: [number, number] }
/** the next half second. A ball at somebody's feet goes where the feet go, that does not count, and what his hands do with it afterwards is another matter: tools/scramble.ts */
function watch({ s, g, d, lot }: Scene): Run {
  const r: Run = { lot, through: '', leap: 0, hit: false, goal: false, at: [0, 0] }, b = s.ball; s.events.length = 0;
  for (let i = 0; i < 36 && s.phase === 'play'; i++) {
    const { x, y, z } = b, free = !b.owner, solid = lies(g), v = hyp(b.vx, b.vy, b.vz), [a, l] = seen(g, x, z); r.at = [b.x * d + F.HX, b.z * d]; s.step(DT, IDLE); const E = s.events.splice(0); r.hit ||= E.some((e) => e.e === 'touch' && e.p === g); r.goal ||= E.some((e) => e.e === 'goal');
    if (r.goal || E.some((e) => e.e === 'save') || b.owner === g) break; if (!free || b.owner) continue;
    const [A, L] = seen(g, b.x, b.z), along = l + ((L - l) * a) / (a - A || 1); r.leap = Math.max(r.leap, hyp(b.x - x, b.y - y, b.z - z) - Math.max(v, hyp(b.vx, b.vy, b.vz)) * DT);
    if (solid && lies(g) && a * A < 0 && along > BODY.FEET && along < BODY.HEAD && Math.max(y, b.y) < BODY.TALL) r.through ||= `${a.toFixed(2)} → ${A.toFixed(2)} m, boyunca ${l.toFixed(2)} → ${L.toFixed(2)}, ${hyp(b.vx, b.vz).toFixed(1)} m/s`;
  }
  return r;
}

/** he comes sliding out of a run, the ball lies between the two of them */
function slides(c: Scene, R: Rng) {
  const { s, g, by } = c, a = R.range(0.3, 0.9), l = R.range(-0.4, 0.65), k = front(c), [x, z] = place(g, a * k, l), [X, Z] = place(g, (a + R.range(1.1, 2.2)) * k, l + R.range(-0.8, 0.8)), h = Math.atan2(x - X, z - Z), v = R.range(4, 7);
  s.putBall(x, z); Object.assign(s.ball, { last: g, lastTeam: g.team }); s.turnedAt = s.now; Object.assign(by, { x: X, z: Z, vx: Math.sin(h) * v, vz: Math.cos(h) * v, wx: Math.sin(h), wz: Math.cos(h), face: h, cool: 0 }); s.slide(by);
}
/** he has got it in front of him and puts it at the goal: over him, beside him or into him */
function shoots(c: Scene, R: Rng) {
  const { s, g, by, d } = c, a = R.chance(0.5) ? R.range(0.05, 0.9) : R.range(0.9, 3), l = R.range(-0.9, 1.2), k = front(c), [x, z] = place(g, a * k, l), [X, Z] = place(g, (a + 0.45) * k, l + R.range(-0.2, 0.2)), shot = R.chance(0.7);
  s.putBall(x, z); Object.assign(by, { x: X, z: Z, vx: 0, vz: 0, wx: 0, wz: 0, face: Math.atan2(x - X, z - Z), cool: 0 }); afresh(s, by); s.gain(by); s.startKick(by, shot ? 'shot' : 'pass', R.range(0.1, 0.5), -d, d * (R.chance(0.5) ? 1 : -1) * R.range(0.3, 0.8), null); by.kick!.fine = 0 /* only the second side is given these by the difficulty */;
  if (shot) { const luck = s.rng.gauss.bind(s.rng); let asked = 0; s.rng.gauss = () => luck() * (asked++ % 2 ? 1 : d); }      // how far it goes astray is asked for across the pitch first, and that is turned round too, then upwards
}
/** nobody but the two of them: he lies along his goal line, `deep` metres behind it, and the ball rolls in */
const rolls = (from: number, to: number) => ({ s, g, by, d }: Scene, R: Rng) => {
  Object.assign(g, { x: -d * (F.HX + R.range(from, to)), z: d * R.range(-2, 2), vx: 0, vz: 0, face: (Math.PI / 2) * d }); const [x, z] = place(g, R.range(0.8, 1.4), R.range(-0.3, 0.55)), v = R.range(4, 24);
  s.putBall(x, z); Object.assign(s.ball, { vx: -d * v, last: by, lastTeam: by.team }); s.turnedAt = s.now; by.x = d * 20;
};

/** the same scene at both ends */
function pair(n: number, side: Lot, play: (c: Scene, R: Rng) => void): [Run, Run] | null { const [p, q] = ([0, 1] as const).map((end) => { const R = new Rng(700 + n), c = down(n, end, R, side); if (!c) return null; play(c, R); return watch(c); }); return p && q && [p, q]; }
/** N such pairs and what is asked of them. `same` = each has to end alike at both ends */
function both(title: string, N: number, side: Lot, play: (c: Scene, R: Rng) => void, same = true) {
  const all: [Run, Run][] = []; for (let n = 0; n < N; n++) { const p = pair(n, side, play); if (p) all.push(p); } const runs = all.flat(), of = (f: (r: Run) => boolean) => [0, 1].map((e) => all.filter((p) => f(p[e])).length), hit = of((r) => r.hit), goal = of((r) => r.goal), thr = of((r) => !!r.through), leap = Math.max(...runs.map((r) => r.leap)), off = all.filter(([p, q]) => p.hit !== q.hit || p.goal !== q.goal || hyp(p.at[0] - q.at[0], p.at[1] - q.at[1]) > 0.001);
  console.log(`${title}: ${all.length} çift, ona çarpan ${hit.join(' - ')}, gol ${goal.join(' - ')}`); ok('iki kalede de içinden geçmez', !thr[0] && !thr[1], `${thr.join(' - ')} ${runs.find((r) => r.through)?.through ?? ''}`); ok('değdiği yerden sıçramaz', leap < 0.01, `en çok ${(leap * 100).toFixed(1)} cm`);
  if (side !== null) { const odd = all.filter(([p, q]) => p.lot !== q.lot).length, lots = new Set(runs.map((r) => r.lot)).size; ok('iki taraf aynı koşullarda başlar', !odd && lots === all.length, `${odd} çift eşit değil, ${lots} ayrı başlangıç`); }
  if (same) ok('aynı sahne iki kalede aynı biter', !off.length, `${off.length} çift ayrılıyor`); else console.log(`       koşullar eşit değil, ${off.length} çift ayrılıyor`);
  return { n: all.length, hit: Math.min(...hit), goal: Math.min(...goal) };
}

for (const [side, how] of [[null, 'Maçta nasılsa öyle'], [0, '\nİki taraf da birincinin koşullarında'], [1, '\nİki taraf da ikincinin koşullarında']] as const) {
  console.log(`${how}\n`);
  { const r = both('1. Boştaki topa kayan rakip', 3000, side, slides); ok('yeterince sahne, çoğunda top ona gelir', r.n > 1000 && r.hit > r.n / 2, `${r.n}`); }
  { const r = both('\n2. Dibinden şut', 3000, side, shoots, side !== null); ok('yeterince sahne, gol de olur', r.n > 1000 && r.hit > r.n / 4 && r.goal > r.n / 10, `${r.n}`); }
  { const r = both('\n3. Çizginin üstünde yatarken', 600, side, rolls(0, 0.38)); ok('göğsü sahadayken top ona çarpar', r.n > 200 && r.hit === r.n && !r.goal, `${r.n}`); }
  { const r = both('\n4. Çizginin arkasında yatarken', 600, side, rolls(0.42, 1)); ok('çizgiyi tümüyle geçen top goldür', r.n > 200 && r.goal === r.n && !r.hit, `${r.n}`); }
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
