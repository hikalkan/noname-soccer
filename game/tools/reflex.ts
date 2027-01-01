// node tools/reflex.ts [matches] - what a body does with a ball it could not see coming, and what is left of the headers a man has time for
// 1. laboratory: a rival sends the ball at a man from very near, at every height, from every side, whatever he wants with it. It may come off him, he may not play it
// 2. the same men with time: crosses for the computer and for the keys, pressed early
// 3. matches: how fast the ball leaves a head against the time since it was last sent another way
// Every limit is measured here on purpose, not imported from the game; the exit code is 1 when one of them is broken.
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 24), DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot;
/** steps: nobody sees, decides and moves in less than nine, after eighteen he does what he wants */ const BLIND = 9, FREE = 18;
let bad = 0; const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(52)} ${note}`); }, n1 = (x: number, w = 0) => x.toFixed(1).padStart(w), pick = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, top = <T>(a: T[], f: (x: T) => number) => a.reduce<T | null>((m, x) => (!m || f(x) > f(m) ? x : m), null);
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.down = on; q.t = on ? q.t + DT : 0; }, clear = (I: Input) => { for (const k of BTNS) I[k].pressed = I[k].released = false; };

type V = [number, number, number];
/** something other than air and turf has changed the way of the ball: steps since the last time, speed before and after */
interface Turn { age: number; was: V; now: V }
/** steps the match and watches the ball; `age` = steps since it was last sent another way */
class Eye {
  age = 0; private s: Sim; constructor(s: Sim) { this.s = s; }
  step(I: Input): Turn | null {
    const s = this.s, b = s.ball, q = s.ghost(), free = !b.owner, was: V = [b.vx, b.vy, b.vz]; if (free) for (let i = 0; i < 2; i++) s.fly(q, DT / 2, false); s.step(DT, I); clear(I); this.age++;
    if (b.owner) { this.age = 0; return null; } if (free && hyp(b.vx - q.vx, b.vy - q.vy, b.vz - q.vz) < 0.6) return null; const t = { age: this.age, was, now: [b.vx, b.vy, b.vz] as V }; this.age = 0; return t;
  }
}
/** on its way from there to where it is now the ball has gone straight through his chest or his head */
function inside([X, Y, Z]: V, s: Sim, p: Pl) { const b = s.ball, x = b.x - X, z = b.z - Z, u = Math.max(0, Math.min(1, ((p.x - X) * x + (p.z - Z) * z) / (x * x + z * z || 1))), y = Y + (b.y - Y) * u; return y > 1 && y < 1.85 && hyp(X + x * u - p.x, Z + z * u - p.z) < 0.15; }

// ------------------------------------------------------------------ 1. from very near
interface Case { at: 'kale' | 'saha' | 'savunma'; who: 'cpu' | 'tuşsuz' | 'erken D'; d: number; v: number; y: number; off: number; look: number; run: number }
interface Hit { c: Case; age: number; in: number; out: number; /** from his middle to the ball, and how high it is, metres */ gap: number; y: number; /** m/s it still goes the way it came */ on: number; /** he has it under control */ got: boolean }
let seed = 0; const say = (c: Case) => `${c.at}, ${c.who}: ${c.d} m öteden ${c.v} m/s, ${c.y} m yüksek, ${c.off} yana, bakış ${(c.look * DEG).toFixed(0)}°, koşu ${c.run}`;
/** everybody else out of the way; a rival plays it `d` metres in front of him and it comes at his head */
function near(c: Case): Hit | 'içinden' | null {
  const human = c.who !== 'cpu', me = human ? 0 : 1, s = new Sim({ half: 600, difficulty: 0.76, seed: 40 + seed++, human }, [0.8, 0.8]), d = s.dir[me], b = s.ball, p = s.ps[me * 11 + (c.at === 'savunma' ? 3 : 9)], by = s.ps[(1 - me) * 11 + 6], I = newInput(), key = c.who === 'erken D'; s.phase = 'play'; s.set = null;
  const way = c.at === 'savunma' ? -d : d /* from the goal he attacks, or from the one he defends */, x = d * (c.at === 'kale' ? F.HX - 11 : c.at === 'saha' ? 4 : 14 - F.HX), stand = () => { p.x = x; p.z = 3; p.vx = p.vz = 0; p.face = Math.atan2(way, 0) + c.look; if (human) s.ctrl = p; };
  for (const q of s.ps) { const i = q.idx; q.x = s.dir[q.team] * (i ? -30 : -49); q.z = i ? (i - 5.5) * 5 : 0; } by.x = x + way * (c.d + 0.4); by.z = 3; by.face = Math.atan2(-way, 0); s.sinceKick = s.now = 1; b.owner = null; s.putBall(x + way * c.d, 3); s.gain(by); s.startKick(by, 'lob', 0.4, -way, 0, null);
  let sent = false; const emit = s.emit.bind(s); s.emit = (e) => { emit(e); if (e.e === 'kick' && e.p === by) sent = true; }; for (let i = 0; i < 40 && !sent; i++) { stand(); if (key) hold(I, 'shoot', true); s.step(DT, I); clear(I); } stand();
  const eye = new Eye(s); Object.assign(b, { x: x + way * c.d, y: 1.25, z: 3 + c.off, target: null, owner: null }); (s as any).launch(x, c.y, 3 + c.off, c.d / c.v); p.vx = p.jx = way * c.run; p.wx = Math.sign(p.vx); I.mx = p.wx;
  for (let i = 1; i < 15; i++) {
    if (key) hold(I, 'shoot', i < 4); const from: V = [b.x, b.y, b.z], t = eye.step(I), got = b.owner === p, gap = hyp(b.x - p.x, b.z - p.z); if (!t && !got) { if (inside(from, s, p)) return 'içinden'; continue; } if (!t) return { c, age: i, in: c.v, out: 0, gap, y: b.y, on: 0, got };
    return { c, age: i, in: hyp(...t.was), out: hyp(...t.now), gap, y: b.y, on: (t.now[0] * t.was[0] + t.now[2] * t.was[2]) / hyp(t.was[0], t.was[2]), got };
  } return null;
}
console.log('1. Çok yakından gelen top (laboratuvar)'); const quick: Hit[] = [], through: Case[] = []; let tried = 0;
for (const at of ['kale', 'saha', 'savunma'] as const) for (const who of ['cpu', 'tuşsuz', 'erken D'] as const) for (const [d, v] of [[0.9, 11], [1.2, 16], [1.6, 13], [2.2, 21]]) for (const y of [1.3, 1.55, 1.7, 1.85, 2.2]) for (const off of [0, 0.14, -0.2, 0.55]) for (const look of [0, 1.5, Math.PI]) for (const run of [0, 4]) {
  const c: Case = { at, who, d, v, y, off, look, run }, h = near(c); tried++; if (h === 'içinden') through.push(c); else if (h && h.age <= BLIND) quick.push(h);
}
{
  const f = top(quick, (h) => h.out - h.in)!, g = top(quick, (h) => h.gap)!, y = top(quick, (h) => h.y)!, held = quick.filter((h) => h.got), on = top(quick.filter((h) => !h.c.off && h.y < 1.9), (h) => h.on)!;
  console.log(`  ${tried} top, ${quick.length} tanesi ${BLIND} kare içinde değdi: gelen ${n1(pick(quick.map((h) => h.in), 0.5))}, giden orta ${n1(pick(quick.map((h) => h.out), 0.5))}, en çok ${n1(pick(quick.map((h) => h.out), 1))} m/s`);
  ok('üstüne gelen top içinden geçmez', !through.length, `${through.length} ${through.slice(0, 3).map(say).join('; ')}`); ok('görmediği topu göğsünde öldüremez', !held.length, `${held.length} kontrol ${held.slice(0, 2).map((h) => say(h.c)).join('; ')}`); ok('geldiğinden yavaş gider', f.out < f.in, `en çok ${n1(f.in)} → ${n1(f.out)} m/s (${say(f.c)})`);
  ok('tam karşıdan gelen arkasına geçmez', on.on < 1.5, `en çok ${n1(on.on)} m/s ileri (${say(on.c)})`); ok('topa uzanmaz, yolunda durduğu için değer', g.gap < 0.5, `en uzak ${g.gap.toFixed(2)} m (${say(g.c)})`); ok('sıçramaz', y.y < 2.1, `en yüksek ${y.y.toFixed(2)} m (${say(y.c)})`);
}

// ------------------------------------------------------------------ 2. with time
/** a cross from the wing, for the computer or for the keys: the shot button goes down `early` seconds before the ball is there */
function cross(k: number, early: number) {
  const human = early > 0, s = new Sim({ half: 600, difficulty: 0.76, seed: 7000 + k, human }, [0.8, 0.8]), d = s.dir[0], p = s.ps[9], by = s.ps[8], I = newInput(), b = s.ball, w = k % 2 ? 1 : -1, out = { v: 0, to: 0, shot: false, goal: false }; s.phase = 'play'; s.set = null; let sent = false;
  for (const q of s.ps) { const i = q.idx; q.x = s.dir[q.team] * (i ? -30 : -49); q.z = i ? (i - 5.5) * 5 : 0; } Object.assign(p, { x: d * (F.HX - 8 - (k % 3)), z: (k % 5) - 2, face: (Math.PI / 2) * d }); by.x = d * (F.HX - 9); by.z = w * (13 + (k % 4)); s.sinceKick = s.now = 1; b.owner = null; s.putBall(by.x, by.z); s.gain(by); s.startKick(by, 'cross', 0.6, 0, -w, p);
  const emit = s.emit.bind(s); s.emit = (e) => { emit(e); if (e.e === 'kick' && e.p === by) sent = true; if (e.e === 'kick' && e.kind === 'header' && e.p === p && !out.v) Object.assign(out, { v: hyp(b.vx, b.vz), to: (b.vx * d) / hyp(b.vx, b.vz), shot: !!b.shot }); if (e.e === 'goal' && e.team === 0 && out.v) out.goal = true; };
  for (let i = 0; i < 200; i++) { if (human) { s.ctrl = p; const left = sent && b.last === by && !b.owner ? hyp(b.x - p.x, b.z - p.z) / (hyp(b.vx, b.vz) || 1) : 9; hold(I, 'shoot', left < early && left > early - 0.2); } s.step(DT, I); clear(I); s.events.length = 0; } return out;
}
console.log('\n2. Planlı kafa (kanattan orta)'); for (const [title, early, least] of [['bilgisayar', 0, 25], ['D, top gelmeden 0.55 s önce', 0.55, 20], ['D, top gelmeden 0.75 s önce', 0.75, 20]] as const) { const r = Array.from({ length: 60 }, (_, k) => cross(k, early)), h = r.filter((x) => x.v), v = h.map((x) => x.v); ok(`${title}: tam güçle, kaleye`, h.length >= least && pick(v, 0) > 16 && h.every((x) => x.shot && x.to > 0.5), `${h.length}/60 kafa, en az ${n1(pick(v, 0))} orta ${n1(pick(v, 0.5))} m/s, ${h.filter((x) => x.goal).length} gol`); }

// ------------------------------------------------------------------ 3. matches
interface Head { age: number; in: number; out: number; /** headed, or only hit by it */ own: boolean; shot: boolean; at: string }
const all: Head[] = [], ghosts: string[] = []; let goals = 0;
function match(k: number, human: boolean) {
  const s = new Sim({ half: 110, difficulty: [0.45, 0.76, 0.95][k % 3], seed: 153 + k, human }, [0.8, 0.8]), I = newInput(), eye = new Eye(s), b = s.ball, emit = s.emit.bind(s); let r = 321 + k, t = 0, own: boolean | null = null, key: BtnName = 'pass', left = 0; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  s.emit = (e) => { emit(e); if (e.e === 'kick' && e.kind === 'header') own = true; if (e.e === 'touch' && !b.owner && b.y > 1.4) own = false; if (e.e === 'goal' && e.how === 'header' && !e.own) goals++; }; s.setPhase('kickoff');
  while (s.phase !== 'full' && !s.so && t++ < 40000) {
    if (human) { const c: Pl = s.ctrl; if (t % 20 === 0) { const a = b.owner === c ? Math.atan2(s.dir[0], -c.z * 0.03) : Math.atan2(b.x - c.x, b.z - c.z); I.mx = Math.sin(a); I.mz = Math.cos(a); I.sprint = rnd() < 0.7; } if (left <= 0 && rnd() < 0.03) { key = (['pass', 'lob', 'shoot', 'through'] as const)[Math.floor(rnd() * 4)]; left = 4 + Math.floor(rnd() * 24); } for (const q of BTNS) hold(I, q, q === key && left > 0); left--; }
    const from: V = [b.x, b.y, b.z], free = !b.owner && s.phase === 'play'; own = null; const T = eye.step(I); if (own !== null && T) all.push({ age: T.age, in: hyp(...T.was), out: hyp(...T.now), own, shot: !!b.shot, at: `maç ${k}, adım ${t}` });
    // through a rival who is on his feet, before he could have got out of its way (the first step does not count: two men in a duel stand in each other's arms)
    if (free && !b.owner && !T && eye.age > 1 && eye.age <= BLIND && s.phase === 'play') for (const p of s.mates(1 - b.lastTeam)) if ((p.state === 'move' || p.state === 'kick') && !s.rules.flagged(p) && inside(from, s, p)) ghosts.push(`maç ${k}, adım ${t}, no ${p.id}`);
    s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  }
}
for (let k = 0; k < MATCHES; k++) match(k, k % 2 === 0); console.log(`\n3. Maçlar (${MATCHES})\n  ${'topun yolu değişeli'.padEnd(20)} sekme  kafa   şut   gelen   giden  en çok m/s`);
for (const [a, z, label] of [[0, BLIND, `en çok ${BLIND} kare`], [BLIND + 1, FREE - 1, `${BLIND + 1}-${FREE - 1} kare`], [FREE, 1e9, `${FREE} kare ve üstü`]] as const) { const h = all.filter((x) => x.age >= a && x.age <= z), n = (q: Head[]) => String(q.length).padStart(5); console.log(`  ${label.padEnd(20)} ${n(h.filter((x) => !x.own))} ${n(h.filter((x) => x.own))} ${n(h.filter((x) => x.shot))} ${n1(pick(h.map((x) => x.in), 0.5), 7)} ${n1(pick(h.map((x) => x.out), 0.5), 7)} ${n1(pick(h.map((x) => x.out), 1), 9)}`); }
{
  const q = all.filter((x) => x.age <= BLIND), w = top(q, (x) => x.out - x.in), p = all.filter((x) => x.age >= FREE && x.shot).map((x) => x.out);
  ok('görmeden başına gelen top hızlanmaz, şut olmaz', !w || (w.out < w.in + 1 && !q.some((x) => x.shot)), w ? `en çok ${n1(w.in)} → ${n1(w.out)} m/s (${w.at})` : 'örnek yok'); ok('ve kimsenin içinden geçmez', !ghosts.length, `${ghosts.length} ${ghosts.slice(0, 4).join('; ')}`);
  ok('vakti olan yine sert vurur', p.length > MATCHES / 2 && pick(p, 0.5) > 18, `${p.length} kafa şutu, orta ${n1(pick(p, 0.5))} m/s, ${goals} kafa golü`);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
