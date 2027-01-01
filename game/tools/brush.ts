// node tools/brush.ts [matches] - a ball in the air and a man who can do nothing about it: he has just lost it, has just struck, swings at where it was, has gone in for it or has thrown himself in front of it
// 1. laboratory: a rival sends it at him from a step or two away, climbing, level or falling. It does not go through his trunk or his head, and it does not come off him like a shot
// 2. what must stay as it is: his own side ducks, whoever sees it coming gets out of the way, a ball at his legs runs past them, a taker does not touch it twice. Both sides alike, computer or keys
// 3. matches: the computer alone, one person, two against each other
// Every limit is measured here on purpose, not imported from the game; the exit code is 1 when one of them is broken.
import { Sim } from '../src/game/sim.ts';
import type { Swing } from '../src/game/contest.ts';
import { BTNS, newInput, type BtnName, type Input } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 24), DT = 1 / 60, G = 11.5, DEG = 180 / Math.PI, hyp = Math.hypot;
/** steps: up to there nobody has seen it, that much later he is out of its way */ const BLIND = 9, LATE = 14;
let bad = 0; const ok = (name: string, good: boolean, note: string) => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(54)} ${note}`); }, top = <T>(a: T[], f: (x: T) => number) => a.reduce((m, x) => (f(x) > f(m) ? x : m));
/** on its way from there to here the ball has gone straight through his chest or his head */
function inside(X: number, Y: number, Z: number, b: Sim['ball'], p: { x: number; z: number }) { for (let u = 0; u <= 1; u += 0.125) { const y = Y + (b.y - Y) * u; if (y > 1 && y < 1.85 && hyp(X + (b.x - X) * u - p.x, Z + (b.z - Z) * u - p.z) < 0.15) return true; } return false; }

// ------------------------------------------------------------------ 1. from a step or two away
const STUCK = ['topu kaptırmış', 'vurmuş', 'başka yere vuruyor', 'topa girmiş', 'siperde'] as const;
/** `d` = metres from him to where it is sent, `v` = its pace over the grass, `y` = how high it would be in the middle of him, `up` = how fast it climbs there, `off` = past the middle of him, `look` = he looks that far away from it, `run` = towards it */
interface Case { how: (typeof STUCK)[number] | 'hazır'; d: number; v: number; y: number; up: number; off: number; look: number; run: number }
interface End { through: boolean; hit: boolean; /** how high it was then */ y: number; /** how fast he ran at it, m/s */ pace: number; /** its speed before and after */ in: number; out: number; /** m/s over the grass it still goes the way it came */ on: number; got: boolean; /** where it is and how it goes, as his side sees it */ ball: number[]; phase: string }
const say = (c: Case) => `${c.how}: ${c.d} m öteden ${c.v} m/s, ortasında ${c.y} m ve ${c.up} m/s dikey, ${c.off} yana, bakış ${(c.look * DEG).toFixed(0)}°, koşu ${c.run}`;
/** `team` = his side, `mate` = his own side sends it, `law` = he may not touch it a second time, `late` = steps it has been on its way already */
function play(c: Case, { team = 1, human = false, mate = false, law = false, late = 0 } = {}): End | null {
  const T = c.d / c.v, y = c.y - c.up * T - 0.5 * G * T * T, vy = c.up + G * T; if (y < 0.125 || y > 3.2) return null;      // it would have to come out of the turf, or out of the sky
  const s = new Sim({ half: 600, difficulty: 0.76, seed: 5, human }, [0.8, 0.8]), d = s.dir[team], b = s.ball, p = s.ps[team * 11 + 5], by = s.ps[(mate ? team : 1 - team) * 11 + 9], I = newInput(); s.phase = 'play'; s.set = null;
  for (const q of s.ps) { q.x = s.dir[q.team] * (q.idx ? -34 : -49); q.z = d * (q.idx ? (q.idx - 5.5) * 5 : 0); q.vx = q.vz = 0; } p.x = p.z = 0; p.face = Math.atan2(d, 0) + c.look * d; p.vx = p.wx = d * c.run; by.x = d * (c.d + 0.5); by.z = -d * 8;
  s.tick = 4 /* everybody reads the ball in the first step */; s.now = 1; s.turnedAt = 1 - late * DT; s.sinceKick = late * DT; p.cool = c.how === 'hazır' ? 0 : 0.4;
  if (c.how === 'vurmuş') { b.owner = p; s.startKick(p, 'pass', 0.4, d, 0, null); p.kick!.done = true; p.t = p.kick!.at; }
  else if (c.how === 'başka yere vuruyor') { b.owner = null; s.startKick(p, 'header', 0.6, d, 0, null); Object.assign(p.kick as Swing, { at: 0.5, planned: 0.8, cx: -d * 2, cy: 1.8, cz: d * 2, bx: d * c.run * 0.5, bz: 0 }); p.t = 0.2; p.jx = d * c.run; p.jz = 0; }
  else if (c.how === 'topa girmiş') { s.setState(p, 'charge', 'poke'); p.t = 0.05; } else if (c.how === 'siperde') { s.setState(p, 'block', 'block'); p.t = 0.1; p.lock = 1.02; p.aim = p.face; p.jx = d * c.run; p.jz = 0; }
  Object.assign(b, { x: d * c.d, y, z: d * c.off, vx: -d * c.v, vy, vz: 0, owner: null, last: by, lastTeam: by.team, target: null, shot: null }); if (law) s.rules.second = p; const r: End = { through: false, hit: false, y: 0, pace: 0, in: 0, out: 0, on: 0, got: false, ball: [], phase: '' };
  for (let i = 0; i < BLIND; i++) {
    const X = b.x, Y = b.y, Z = b.z, was = hyp(b.vx, b.vy, b.vz), pace = Math.max(0, d * p.vx), at = s.turnedAt; s.step(DT, I); if (b.owner) { Object.assign(r, { got: true, y: Y }); break; }
    if (s.turnedAt !== at) { Object.assign(r, { hit: true, y: Math.max(Y, b.y), pace, in: was, out: hyp(b.vx, b.vy, b.vz), on: -d * b.vx }); break; } if (inside(X, Y, Z, b, p)) r.through = true;
  }
  r.ball = [b.x * d, b.y, b.z * d, b.vx * d, b.vy, b.vz * d]; r.phase = s.phase; return r;
}
const all: Case[] = []; for (const how of [...STUCK, 'hazır'] as const) for (const d of [0.6, 1.1, 1.6]) for (const v of [5, 9, 15, 24]) for (const y of [0.96, 1.15, 1.4, 1.7]) for (const up of [13, 8, 4, 0, -4, -8]) for (const off of [0, 0.1, -0.2]) for (const look of [0, 1.5, Math.PI]) for (const run of [0, 4]) if (d / v < 0.14) all.push({ how, d, v, y, up, off, look, run });
const got = all.flatMap((c) => { const e = play(c); return e ? [{ c, e }] : []; }), hit = got.filter((x) => x.e.hit); console.log(`1. Çaresiz adama gelen top (laboratuvar)\n  ${got.length} top, ${hit.length} tanesi değdi`);
{
  const group = (how: string) => { const q = got.filter((x) => x.c.how === how), t = q.filter((x) => x.e.through); ok(`${how}: içinden geçmez`, !t.length, `${t.length}/${q.length} ${t.slice(0, 2).map((x) => say(x.c)).join('; ')}`); }; for (const h of [...STUCK, 'hazır']) group(h);
  // lower than that it is a matter for boots. Somebody who runs at it gives it some of his own pace, but never makes a shot of it
  const body = hit.filter((x) => x.e.y > 0.75), held = got.filter((x) => x.e.got && x.e.y > 0.75), still = top(body.filter((x) => x.e.pace < 0.1), (x) => x.e.out - x.e.in), run = top(body, (x) => x.e.out - x.e.in), on = top(body.filter((x) => !x.c.off && x.c.y < 1.5), (x) => x.e.on), share = (x: (typeof hit)[number]) => -x.e.on / (x.e.in + x.e.pace), back = top(body.filter((x) => x.e.pace < 0.1), share), hard = top(body, (x) => -x.e.on), how = (x: (typeof hit)[number]) => `${x.e.in.toFixed(1)} → ${x.e.out.toFixed(1)} m/s (${say(x.c)})`;
  ok('görmediği topu gövdesiyle öldüremez', !held.length, `${held.length} ${held.slice(0, 2).map((x) => say(x.c)).join('; ')}`); ok('durandan geldiğinden yavaş gider', still.e.out < still.e.in, how(still)); ok('koşandan da hız kazanmaz', run.e.out < run.e.in + 1, how(run));
  ok('gövdesinin ortasına gelen arkasına geçmez', on.e.on < 1.5, `en çok ${on.e.on.toFixed(1)} m/s ileri (${say(on.c)})`); ok('şut gibi geri dönmez', hard.e.on > -15 && share(back) < 0.5, `en çok ${(-hard.e.on).toFixed(1)} m/s (${say(hard.c)}), durandan gelişinin en çok %${(share(back) * 100).toFixed(0)}'i`);
}

// ------------------------------------------------------------------ 2. what stays as it is
console.log('\n2. Değişmemesi gerekenler');
{
  const some = all.filter((c, i) => c.how !== 'hazır' && i % 7 === 0), count = (o: Parameters<typeof play>[1], a = some, low = 0.75 /* a boot that goes in for it may touch it */) => { const r = a.flatMap((c) => play(c, o) ?? []); return { n: r.length, touched: r.filter((e) => (e.hit || e.got) && e.y > low).length, stopped: r.filter((e) => e.phase !== 'play').length }; };
  const mate = count({ mate: true }), late = count({ late: LATE }), law = count({ law: true }), legs = count({}, some.filter((c) => c.how !== 'topa girmiş' && c.y === 0.96 && c.up === 0).map((c) => ({ ...c, y: 0.6 })), 0);
  ok('kendi takımının topuna eğilir', !mate.touched, `${mate.touched}/${mate.n} değdi`); ok('geldiğini gören yolundan çekilir', !late.touched, `${late.touched}/${late.n} değdi`); ok('bacak boyundaki top yanından geçer', legs.n > 20 && !legs.touched, `${legs.touched}/${legs.n} değdi`); ok('ikinci dokunuş yazılmaz', !law.touched && !law.stopped, `${law.touched}/${law.n} değdi, ${law.stopped} düdük`);
  // only those who cannot choose where they run meanwhile, and no boots: a toe sends it anywhere
  let far = 0; for (const c of some) if (c.how === 'vurmuş' || c.how === 'başka yere vuruyor' || c.how === 'siperde') { const a = play(c); if (a) for (const [team, human] of [[0, false], [0, true], [1, true]] as const) play(c, { team, human })!.ball.forEach((x, i) => { far = Math.max(far, Math.abs(x - a.ball[i])); }); } ok('iki tarafa da, tuşta da aynı', far < 1e-9, `en çok ${far.toExponential(0)} fark`);
}

// ------------------------------------------------------------------ 3. matches
const ghosts: string[] = [], hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.down = on; q.t = on ? q.t + DT : 0; };
/** `people` = how many sit at the keys: they run after the ball and press whatever comes to their mind */
function match(k: number, people: number) {
  const s = new Sim({ half: 110, difficulty: [0.45, 0.76, 0.95][k % 3], seed: 9000 + k, human: people > 0, ...(people > 1 ? { seats: [0, 1] as const } : {}) }, [0.8, 0.8]), b = s.ball, hands = Array.from({ length: Math.max(1, people) }, (_, i) => ({ I: newInput(), key: 'pass' as BtnName, left: 0, r: 77 + k * 2 + i })); let t = 0; s.setPhase('kickoff');  while (s.phase !== 'full' && !s.so && t++ < 40000) {
    if (people) hands.forEach((h, i) => {
      const c = s.people.all[i].man, I = h.I, rnd = () => (h.r = (h.r * 16807) % 2147483647) / 2147483647; if (t % 20 === 0) { const a = b.owner === c ? Math.atan2(s.dir[c.team], -c.z * 0.03) : Math.atan2(b.x - c.x, b.z - c.z); I.mx = Math.sin(a); I.mz = Math.cos(a); I.sprint = rnd() < 0.7; }
      if (h.left <= 0 && rnd() < 0.03) { h.key = (['pass', 'lob', 'shoot', 'through'] as const)[Math.floor(rnd() * 4)]; h.left = 4 + Math.floor(rnd() * 24); } for (const q of BTNS) hold(I, q, q === h.key && h.left > 0); h.left--;
    });
    const { x, y, z } = b, free = !b.owner && s.phase === 'play', at = s.turnedAt; s.step(DT, hands.map((h) => h.I)); for (const h of hands) for (const q of BTNS) h.I[q].pressed = h.I[q].released = false;
    // the first step does not count: two men in a duel stand in each other's arms. Neither does a ball that goes along with him
    const age = Math.round((s.now - s.turnedAt) * 60); if (free && !b.owner && at === s.turnedAt && age > 1 && age <= BLIND && s.phase === 'play') for (const p of s.mates(1 - b.lastTeam)) if ((p.state === 'move' || p.state === 'kick' || p.state === 'charge' || p.state === 'block') && !s.rules.flagged(p) && hyp(b.vx - p.vx, b.vz - p.vz) > 3 && inside(x, y, z, b, p)) ghosts.push(`maç ${k}, adım ${t}, no ${p.id}, ${p.state}`);
    s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  }
}
for (let k = 0; k < MATCHES; k++) match(k, k % 3); console.log(`\n3. Maçlar (${MATCHES}: bilgisayar, tek kişi, iki kişi)`); ok('rakibin içinden geçmez', !ghosts.length, `${ghosts.length} ${ghosts.slice(0, 4).join('; ')}`);
console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
