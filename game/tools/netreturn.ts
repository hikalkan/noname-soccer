// node --experimental-transform-types tools/netreturn.ts - gol olan top ağı geriye taşır, ağ gerilir ve sert topu sahaya geri fırlatır; plase ve cılız top içeride kalır. Hepsi gerçek Sim'den ölçülür. Aynı tohumla hep aynı sonuç
// 1. aynı yere artan hızla: cebin derinliği, temasın süresi, çıkış hızı, çizgiyi geri geçme anı, nerede durduğu. Tramboline dönmez, sıçrama yapmaz: az daha hızlı ya da az daha derin top hep yalnız az daha fazlasını alır
// 2. rastgele sert, orta ve yavaş goller: kaçı bir saniyede dışarıda, birbirine ne kadar benziyor
// 3. yan ağ ve tavan: top o yüzden açısıyla döner; çapraz gol düz golden seyrek çıkar
// 4. ağdan ve direkten geçme, ışınlanma, geldiğinden hızlı çıkma yok; tek gol, tek ses; dışarıdaki top dışarıda
// 5. iki kale, tekrar, maçın kopyası (çevrimiçi) bit bit aynı
// 6. dönen top kalecinin, yatan ya da ayakta kimsenin içinden geçmez; ne kurtarış sayılır ne zar atılır; çizgideki kaleci verilmiş golü geri çevirmez
// 7. çizilen file: 30-240 kare/sn ve ağır çekimde topun içinden geçmez, top çıkınca onunla toplanır
// 8. gerçek maçlar ve penaltı serileri
// Kalenin ölçüsü burada bilerek yeniden yazılır, oyundan alınmaz; bir sınır aşılırsa çıkış kodu 1
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { clamp, hypot, lerp, Rng } from '../src/core/math.ts';
import { net } from '../src/game/mouth.ts';
import { G, Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Pl } from '../src/game/types.ts';
import { copy } from '../src/net/flow.ts';
import { Goal } from '../src/render/goal.ts';
import { BACK, POCKET, above, aside, held, pushed, within } from './boxnet.ts';

const T0 = Date.now(), DT = 1 / 60, IDLE = newInput(), W: any = globalThis; let bad = 0, dice = new Rng(1); Math.random = () => dice.next(); W.window = W;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(60)} ${note}`); }, pc = (a: number, b: number) => `%${b ? ((100 * a) / b).toFixed(1) : 0}`, cm = (x: number) => `${(x * 100).toFixed(1)} cm`;
const most = (a: number[]) => a.reduce((x, y) => Math.max(x, y), -Infinity), least = (a: number[]) => a.reduce((x, y) => Math.min(x, y), Infinity), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length, spread = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };

// ------------------------------------------------------------------ the goal, measured once more
/** the line, half the mouth, the bar, the radius of the ball, from the middle of the wood to the middle of a ball that touches it; how far the back of the net can be carried along in the tensioned box */
const LINE = 50, WIDE = 4, HIGH = 2.62, BALL = 0.125, TOUCH = 0.2;
interface Free { netStroke?: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }
const spot = (b: Free): Free => ({ netStroke: b.netStroke, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz }), pace = (b: Free) => hypot(b.vx, b.vy, b.vz), past = (b: { x: number }) => Math.abs(b.x) - LINE;
const wood = (b: Free) => { const u = past(b); return Math.min(hypot(u, Math.abs(b.z) - WIDE, Math.max(0, b.y - HIGH)), hypot(u, b.y - HIGH, Math.max(0, Math.abs(b.z) - WIDE))); };

// ------------------------------------------------------------------ one ball on an empty pitch
interface Throw { end: 1 | -1; y: number; z: number; v: number; /** to the side and up, radians */ side?: number; up?: number }
interface Trip {
  S: Sim; /** the ball after every half step, the one in which the goal was given and those in which the net was heard */ way: Free[]; given: number; nets: number[]; /** what has been given: goal, or the restart */ verdict: string; /** everything that is told after the goal */ told: Record<string, number>; /** score and statistics have changed after it */ booked: boolean;
  /** straight into the back of the net, m/s; how far it has carried it, m, how long, s, and straight out of it again, m/s */ into: number; pocket: number; hold: number; out: number; /** seconds from the goal until all of the ball is in front of the line, -1 = never; furthest in front of it, m */ back: number; front: number;
  /** half steps on the wrong side of the netting; nearest to the wood; moved beyond its own pace, m; faster than it has come, m/s */ torn: number; wood: number; jump: number; gain: number;
}
function pitch(seed: number, end: 1 | -1) { const S = new Sim({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), by = S.mates(0)[9]; for (const p of S.ps) { p.off = p !== by && p.idx > 0; p.x = 0; p.z = p.team ? 24 : -24; } S.setPhase('play'); S.set = null; S.tick = 4; S.now = S.sinceKick = 1; S.dir = [end, -end]; S.ball.last = by; S.ball.lastTeam = 0; S.events.length = 0; return { S, by }; }
/** it goes through the point (y, z) of the mouth. `each` is asked before every step once the goal is given, 0 = the first of them */
function hurl(t: Throw, seed = 5, frames = 180, each?: (S: Sim, n: number) => void): Trip {
  const { S, by } = pitch(seed, t.end), b = S.ball, up = t.up ?? 0, side = t.side ?? 0, flat = Math.cos(up) * t.v, vx = Math.cos(side) * flat, vz = Math.sin(side) * flat, vy = Math.sin(up) * t.v, T = 0.03, fly = S.fly;
  const o: Trip = { S, way: [], given: -1, nets: [], verdict: '', told: {}, booked: false, into: 0, pocket: 0, hold: 0, out: 0, back: -1, front: 0, torn: 0, wood: 9, jump: 0, gain: 0 }; let came = 0, top = 0, book = '', met = 0 /* 1 = the back has hold of it, 2 = it has let go */;
  Object.assign(b, { x: t.end * (LINE - vx * T), y: Math.max(BALL, t.y - vy * T), z: t.z - vz * T, vx: t.end * vx, vy, vz }); b.shot = { by, t: 0, on: true, fine: false, dist: 14, pen: false }; S.lastShot = { by, t: S.now }; S.shotFrom = 14;
  S.fly = (q, h, real) => {
    if (!real) return fly.call(S, q, h, false); const was = spot(q), n = S.events.length; fly.call(S, q, h, true); const now = spot(q); o.way.push(now); if (S.events.slice(n).some((e) => e.e === 'net')) o.nets.push(o.way.length - 1); if (!held(was)) { came = pace(was); top = was.y; }
    if (past(was) > 0 && past(now) > 0 && within(was) !== within(now)) o.torn++; o.wood = Math.min(o.wood, wood(now)); o.jump = Math.max(o.jump, hypot(now.x - was.x, now.y - was.y, now.z - was.z) - Math.max(pace(was), pace(now)) * h); o.gain = Math.max(o.gain, pace(now) - G * h - (held(was) || held(now) ? Math.sqrt(Math.max(0, came * came + 2 * G * (top - now.y))) : pace(was)));
    if (!within(now)) return; const q0 = pushed(now); if (!met && q0 > 0) { met = 1; o.into = t.end * was.vx; } if (met === 1) { if (q0 > 0) { o.hold += h; o.pocket = Math.max(o.pocket, q0); } else { met = 2; o.out = -t.end * now.vx; } }
  };
  for (let i = 0, n = 0; i < frames; i++) {
    if (o.given >= 0) each?.(S, n++); S.step(DT, IDLE);
    for (const e of S.events) { if (o.given >= 0 && e.e !== 'net' && e.e !== 'bounce') o.told[e.e] = (o.told[e.e] ?? 0) + 1; if (e.e === 'goal') { if (o.given < 0) { o.given = o.way.length - 1; o.verdict = 'gol'; } else o.told.goal = (o.told.goal ?? 0) + 1; } else if (e.e === 'set') o.verdict ||= e.kind; } S.events.length = 0;
    const s = JSON.stringify([S.score, S.stats]); if (o.given >= 0) { if (!book) book = s; else if (s !== book) o.booked = true; const u = past(b); if (o.back < 0 && u < -BALL) o.back = (o.way.length - 1 - o.given) / 120; o.front = Math.max(o.front, -u); } if (S.phase !== 'play' && S.phase !== 'goal') break;
  }
  return o;
}
const all: Trip[] = [], keep = (o: Trip) => (all.push(o), o), soon = (o: Trip) => o.back >= 0 && o.back <= 1, share = (L: Trip[], f: (o: Trip) => boolean) => L.filter(f).length / Math.max(1, L.length), END = (n: number) => (n & 1 ? 1 : -1) as 1 | -1;

// ------------------------------------------------------------------ 1.
console.log('1. Aynı yere, artan hızla (1,1 m yüksek, dümdüz)\n     şut    arkaya     cep    temas    çıkış   çizgide     önünde');
{
  const V = [5, 8, 12, 16, 20, 22, 25, 28, 32, 38, 45], L = V.map((v, i) => ({ v, o: keep(hurl({ end: END(i), y: 1.1, z: 0.4, v }, 5, 330 /* until it lies still */)) })); for (const { v, o } of L) console.log(`  ${`${v} m/s`.padStart(7)} ${o.into.toFixed(1).padStart(8)} ${cm(o.pocket).padStart(9)} ${`${(o.hold * 1000).toFixed(0)} ms`.padStart(8)} ${`${o.out.toFixed(1)} m/s`.padStart(9)} ${(o.back < 0 ? 'kalır' : `${o.back.toFixed(2)} s`).padStart(8)} ${`${o.front.toFixed(1)} m`.padStart(9)}`);
  const hard = L.filter((x) => x.v >= 25), slow = L.filter((x) => x.v <= 9), rise = (f: (o: Trip) => number, A = L) => A.every((x, i) => !i || f(x.o) > f(A[i - 1].o) - 0.02);
  ok('25 m/s ve üstü bir saniyede bütünüyle sahada', hard.every((x) => soon(x.o)), `en geç ${most(hard.map((x) => x.o.back)).toFixed(2)} s`); ok('8 m/s ve altı kalede kalır', slow.every((x) => x.o.back < 0 && within(x.o.way.at(-1)!)));
  ok('hız arttıkça file daha derine gider, top daha hızlı döner', rise((o) => o.pocket) && rise((o) => o.out, L.filter((x) => x.v >= 8)) /* the one with 5 m/s bounces before it is there, it comes from below */ && L.every((x) => x.o.out > -0.02), `${cm(L[0].o.pocket)} - ${cm(most(L.map((x) => x.o.pocket)))}`); ok('sert top bir an gerilir, bir adımda dönmez', hard.every((x) => x.o.hold > 0.14 && x.o.hold < 0.20), `${(1000 * least(hard.map((x) => x.o.hold))).toFixed(0)} - ${(1000 * most(hard.map((x) => x.o.hold))).toFixed(0)} ms`);
  ok('en sert top bile geliş hızının yarısından yavaş, 17 m/s altında', L.every((x) => x.o.into > 0 && x.o.out < x.o.into / 2) && most(L.map((x) => x.o.out)) < 17, `en çok ${most(L.map((x) => x.o.out)).toFixed(1)} m/s, ${pc(most(L.map((x) => x.o.out / Math.max(1, x.o.into))), 1)}`);
  const drive = L.find(x => x.v === 32)!.o;
  ok('Deeper drive with a controlled return', drive.pocket > 1.03 && drive.pocket < 1.16 && Math.abs(drive.out - 13.4) < 0.5 && drive.back < 0.46, cm(drive.pocket) + ', ' + drive.out.toFixed(2) + ' m/s');
  const fast = L.filter((x) => x.v >= 30), fair = L.filter((x) => x.v >= 24 && x.v <= 26), calm = L.filter((x) => x.v >= 12 && x.v <= 20), span = (A: typeof L, f: (o: Trip) => number) => `${least(A.map((x) => f(x.o))).toFixed(2)} - ${most(A.map((x) => f(x.o))).toFixed(2)}`;
  ok('30 m/s üstü 12 m/s’den hızlı döner, yarım saniyede dışarıdadır', fast.every((x) => x.o.out > 12 && x.o.back >= 0.25 && x.o.back <= 0.5 && x.o.front >= 12 && x.o.front <= 27), `${span(fast, (o) => o.back)} s, ${span(fast, (o) => o.front)} m`); ok('25 m/s biraz daha yavaş, ama çıkar', fair.length > 0 && fair.every((x) => x.o.out < fast[0].o.out && x.o.back <= 0.6 && x.o.front > 8 && x.o.out > 8), `${span(fair, (o) => o.out)} m/s, ${span(fair, (o) => o.back)} s, ${span(fair, (o) => o.front)} m`); ok('12 m/s içeride kalır, 20 m/s döner, sert şuta yetişmez', calm[0].o.back < 0 && soon(calm.at(-1)!.o) && calm.every((x) => x.o.out < 8), `çıkış ${span(calm, (o) => o.out)} m/s`);

  // no jumps: from one ball to the next one, and in the pull of the net itself
  const near = (A: Trip[]) => most(A.slice(1).map((o, i) => Math.abs(o.out - A[i].out))), pacey = near(Array.from({ length: 113 }, (_, i) => hurl({ end: 1, y: 1.1, z: 0.4, v: 12 + i * 0.25 }, 5, 60))), moved = most([22, 25, 28, 32].flatMap((v) => [near([0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4].map((y) => hurl({ end: 1, y, z: 0.4, v }, 5, 60))), near([0, 0.1, 0.2, 0.3, 0.4].map((z) => hurl({ end: 1, y: 1.1, z, v }, 5, 60)))]));
  ok('0,25 m/s hızlısı ya da 10 cm ötesi neredeyse aynı döner', pacey < 0.5 && moved < 0.6, `en çok ${pacey.toFixed(2)} ve ${moved.toFixed(2)} m/s fark`);
  /** m/s² with which the back holds a ball that has carried it `q` metres along and goes into it with `w` m/s, below 0 = comes out of it. Asked for so short a moment that neither of the two changes */
  // A material curve belongs to one loaded stroke. Sweep velocity at fixed extension
  // rather than giving the ball a different incident speed at every sample.
  for (const netStroke of [0.94, 1.12, POCKET]) {
    const pull = (q: number, w: number) => { const t = 1e-6, y = 1.1, x = LINE + BACK + q, b = { x, y, z: 0, vx: w, vy: 0, vz: 0, netStroke }; net({ x: x - w * t, y, z: 0, left: t }, b, true); return (w - b.vx) / t; }, Q = Array.from({ length: Math.floor(netStroke / 0.005) }, (_, i) => 0.0001 + i * 0.005), P = [-8, -5, -2, 2, 5, 10, 20, 30];
    const turn = most(Q.map((q) => Math.abs(pull(q, 0.02) - pull(q, -0.02)))), deeper = most(P.flatMap((w) => Q.slice(1).map((q, i) => Math.abs(pull(q, w) - pull(Q[i], w))))), faster = most(Q.flatMap((q) => Array.from({ length: 80 }, (_, i) => Math.abs(pull(q, i * 0.5 - 9.75) - pull(q, i * 0.5 - 10.25))))), peak = most(Q.map((q) => pull(q, 30)));
    ok('ağın çekişi hiçbir yerde sıçramaz: ilk temasta, dururken, dönerken', pull(1e-4, 40) < 5 && turn < 0.01 * peak && deeper < 0.08 * peak && faster < 0.08 * peak, `en çok ${peak.toFixed(0)} m/s²; dönüş anında ${turn.toFixed(0)}, 5 mm'de ${deeper.toFixed(0)}, 0,5 m/s'de ${faster.toFixed(0)}`);
  }
}

// ------------------------------------------------------------------ 2.
console.log('\n2. Rastgele goller');
const R = new Rng(83); let straight: Trip[] = [];
{
  const make = (N: number, lo: number, hi: number) => Array.from({ length: N }, (_, n) => keep(hurl({ end: END(n), y: R.range(BALL, 2.3), z: R.range(-3.3, 3.3), v: R.range(lo, hi), side: R.range(-0.35, 0.35), up: R.range(-0.1, 0.12) }, 100 + n))).filter((o) => o.verdict === 'gol');
  const hard = make(1200, 26, 40), mid = make(500, 14, 21), slow = make(500, 4, 9), square = hard.filter((o) => o.into >= 25), of = (L: Trip[]) => `${L.length} golün ${pc(L.filter(soon).length, L.length)} kadarı bir saniyede, ${pc(L.filter((o) => o.back >= 0).length, L.length)} kadarı sonunda dışarıda`; straight = square;
  console.log(`  sert  ${of(square)}\n  orta  ${of(mid)}\n  yavaş ${of(slow)}`); ok('arkaya 25 m/s üstüyle düzgün çarpanların çoğu bir saniyede sahada', square.length > 600 && share(square, soon) > 0.8, `${pc(square.filter(soon).length, square.length)}`); ok('yavaşların hiçbiri', slow.length > 300 && slow.every((o) => o.back < 0)); ok('orta hız arada', share(mid, soon) > 0.3 && share(mid, soon) < share(square, soon) * 0.8);
  for (const [name, lo, hi] of [['yerden', 0, 0.4], ['belden', 0.4, 1.3], ['yüksekten', 1.3, 2.62]] as const) { const L = square.filter((o) => { const y = o.way[o.nets[0] ?? 0].y; return y >= lo && y < hi; }); ok(`${name} gelen sert top da çıkar`, L.length > 40 && share(L, soon) > 0.75, `${L.length} golün ${pc(L.filter(soon).length, L.length)} kadarı, ortalama ${mean(L.map((o) => o.out)).toFixed(1)} m/s`); }
  const gone = square.filter(soon), at = gone.map((o) => o.way.find((q, i) => i > o.given && past(q) < 0)!), turn = at.map((q) => Math.atan2(q.vz, Math.abs(q.vx))); { const front = square.map((o) => o.front).sort((a, b) => a - b), brisk = (o: Trip) => o.back >= 0.3 && o.back <= 0.75; ok('sert gollerin çoğunda güçlü dönüş, sınırlı hız ve mesafe', most(square.map((o) => o.out)) < 17 && share(square, brisk) > 0.7 && share(square, (o) => o.out > 9) > 0.8 && front[front.length >> 1] > 12 && front[front.length >> 1] < 24 && front.at(-1)! < 32, `en hızlısı ${most(square.map((o) => o.out)).toFixed(1)} m/s, ${pc(square.filter(brisk).length, square.length)}, ortancası ${front[front.length >> 1].toFixed(1)} m, en uzağı ${front.at(-1)!.toFixed(1)} m`); }
  // the pace: at least a twentieth to either side of the mean, as before; it was 0.6 m/s when a hard ball came out with 12
  ok('her golde aynı sekme olmaz', spread(gone.map((o) => o.out)) > 0.05 * mean(gone.map((o) => o.out)) && spread(turn) > 0.1 && spread(at.map((q) => q.y)) > 0.15, `çıkış hızı ±${spread(gone.map((o) => o.out)).toFixed(1)} m/s, yönü ±${((spread(turn) * 180) / Math.PI).toFixed(0)} derece, çizgideki yüksekliği ±${spread(at.map((q) => q.y)).toFixed(2)} m`);
}

// ------------------------------------------------------------------ 3.
console.log('\n3. Yan ağ, tavan, çapraz');
{
  /** the first time a face takes the ball, and gives it back: its pace into that face before and after, the seconds in between, how far behind the line that was and whether the back has had a hand in it as well */
  const face = (o: Trip, on: (b: Free) => number, w: (b: Free) => number) => { const i = o.way.findIndex((q) => past(q) > 0.2 && within(q) && on(q) > 1e-6); if (i < 1) return null; let k = i; while (k < o.way.length - 1 && on(o.way[k]) > 0) k++; return { a: o.way[i - 1], b: o.way[k], before: w(o.way[i - 1]), after: w(o.way[k]), time: (k - i + 1) / 120, u: past(o.way[i]), both: most(o.way.slice(i, k + 1).map(pushed)) > 0 }; };
  const sides = Array.from({ length: 800 }, (_, n) => { const s = n & 2 ? 1 : -1; return keep(hurl({ end: END(n), y: R.range(0.2, 1.8), z: s * R.range(2.2, 3.4), v: R.range(14, 34), side: s * R.range(0.6, 1.1) }, 300 + n)); }), S = sides.map((o) => { const s = Math.sign(o.way[0].z); return face(o, aside, (q) => q.vz * s); }).filter((f) => f && f.u > 0.6 && !f.both && f.before > 8).map((f) => f!);
  ok('yan ağ topu yana geri verir, içeri gidişini sürdürür', S.length > 60 && S.every((f) => f.after < 0 && -f.after < 0.5 * f.before && f.a.vx * f.b.vx > 0 && Math.abs(f.b.vx) < Math.abs(f.a.vx)), `${S.length} top, ${mean(S.map((f) => f.before)).toFixed(1)} → ${mean(S.map((f) => -f.after)).toFixed(1)} m/s, ${(1000 * mean(S.map((f) => f.time))).toFixed(0)} ms`);
  const roofs = Array.from({ length: 400 }, (_, n) => keep(hurl({ end: END(n), y: R.range(1.5, 2.1), z: R.range(-3, 3), v: R.range(18, 34), up: R.range(0.45, 0.9) }, 700 + n))), Q = roofs.map((o) => face(o, above, (q) => q.vy)).filter((f) => f && f.u > 0.25 && f.before > 10).map((f) => f!); ok('tavan topu aşağı indirir', Q.length > 40 && Q.every((f) => f.after < 0 && -f.after < 0.75 * f.before + G * f.time), `${Q.length} top, ${mean(Q.map((f) => f.before)).toFixed(1)} → ${mean(Q.map((f) => -f.after)).toFixed(1)} m/s`);
  const cross = Array.from({ length: 400 }, (_, n) => { const s = n & 2 ? 1 : -1; return keep(hurl({ end: END(n), y: R.range(0.2, 2), z: -s * R.range(1.5, 3.4), v: R.range(26, 38), side: s * R.range(0.75, 1.1) }, 1100 + n)); }).filter((o) => o.verdict === 'gol'); ok('aynı hızda çapraz gol düz golden seyrek çıkar', cross.length > 200 && share(cross, soon) < share(straight, soon) * 0.8, `${pc(cross.filter(soon).length, cross.length)}, düz ${pc(straight.filter(soon).length, straight.length)}`);
}

// ------------------------------------------------------------------ 4.
console.log(`\n4. Kurallar (${all.length} top)`);
{
  const L = all.filter((o) => o.verdict === 'gol'), odd = L.filter((o) => Object.keys(o.told).some((k) => k !== 'whistle' && k !== 'phase' && k !== 'board')); ok('ağdan ne dışarı ne içeri geçen var', all.every((o) => !o.torn)); ok('direğin içinden geçen yok', least(all.map((o) => o.wood)) > TOUCH - 1e-6, `en yakın ${cm(least(all.map((o) => o.wood)))}`);
  ok('ışınlanma ve geldiğinden hızlı çıkma yok', most(all.map((o) => o.jump)) < 0.02 && most(all.map((o) => o.gain)) < 0.02, `${cm(most(all.map((o) => o.jump)))}, ${most(all.map((o) => o.gain)).toFixed(3)} m/s`); ok('gol bir kez verilir; sonra ne direk, ne kurtarış, ne duran top', L.every((o) => o.S.score[0] + o.S.score[1] === 1) && !odd.length, odd.slice(0, 3).map((o) => JSON.stringify(o.told)).join(' '));
  ok('golden sonra skor ve istatistik yerinde', L.every((o) => !o.booked)); const more = L.filter((o) => o.nets.length > 1); ok('bir çarpmaya bir ağ sesi', L.every((o) => o.nets.every((k, i) => !i || k - o.nets[i - 1] > 18)) && most(L.map((o) => o.nets.length)) < 4 && more.length < L.length * 0.1, `direkten dönüp ikinci kez çarpan ${more.length} / ${L.length}`);
  const OUT: [string, Omit<Throw, 'end'>][] = [['yandan dışarı', { y: 0.8, z: 4.3, v: 30 }], ['üstten dışarı', { y: 2.95, z: 0.5, v: 30 }], ['yan ağa dışarıdan', { y: 0.8, z: 4.35, v: 26, side: -0.5 }], ['ağın üstüne düşen', { y: 3, z: 1, v: 12, up: -0.5 }], ['üst direğin üstünden seken', { y: 2.8, z: 0.5, v: 26 }]]; for (const [name, t] of OUT) { const A = [1, -1].map((e) => hurl({ ...t, end: e as 1 | -1 }, 5, 90)); ok(`${name}: gol değil, içeri girmez`, A.every((o) => o.verdict === 'goalkick' && !o.torn && !o.way.some(within)), A.map((o) => o.verdict).join(' ')); }
}

// ------------------------------------------------------------------ 5.
console.log('\n5. Aynılık');
{
  const N = 160, KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz'] as const, whole = (S: Sim) => JSON.stringify([S.ball.x, S.ball.y, S.ball.z, S.ball.vx, S.ball.vy, S.ball.vz, S.rng.s, S.phase, S.score, S.stats, S.ps.map((p) => [p.x, p.z, p.state, p.t])]); let mirror = 0, twice = 0, twin = 0, caught = 0;
  for (let n = 0; n < N; n++) {
    const t: Throw = { end: 1, y: R.range(BALL, 2.3), z: R.range(-3.5, 3.5), v: R.range(8, 40), side: R.range(-0.8, 0.8), up: R.range(-0.1, 0.3) }, a = hurl(t, 40 + n), b = hurl(t, 40 + n), m = hurl({ ...t, end: -1 }, 40 + n); if (a.way.length !== b.way.length || a.way.some((q, i) => KEYS.some((k) => q[k] !== b.way[i][k]))) twice++;
    if (a.way.length !== m.way.length || a.way.some((q, i) => q.x !== -m.way[i].x || q.y !== m.way[i].y || q.z !== m.way[i].z)) mirror++;
    // the other machine, or the copy the celebration is shown with: taken while the net has hold of the ball, it needs to know nothing else
    let twinOf: Sim | null = null; const o = hurl(t, 40 + n, 180, (S) => { if (twinOf) { twinOf.step(DT, IDLE); twinOf.events.length = 0; } else if (held(S.ball)) { const fly = S.fly; delete (S as Partial<Sim>).fly; twinOf = copy(S); S.fly = fly; twinOf.step(DT, IDLE); twinOf.events.length = 0; caught++; } }); if (twinOf && whole(twinOf) !== whole(o.S)) twin++;
  }
  ok('iki kalede aynı', !mirror, `${mirror} / ${N}`); ok('ikinci kez aynı', !twice, `${twice} / ${N}`); ok('ağın içinde kopyalanan maç aynı yolu gider', !twin && caught > N / 2, `${twin} fark / ${caught} kopya`);
}

// ------------------------------------------------------------------ 6.
console.log('\n6. Dönen topun önündeki');
{
  type Kind = { name: string; /** shirt, from the middle of him to the middle of the ball, height */ who: number; thick: number; tall: number; y: [number, number]; lie: (p: Pl) => void; /** half of him along z, 0 = he stands; and where the middle of him is, seen from his hips */ half: number; mid: number };
  const KINDS: Kind[] = [
    { name: 'ayakta kaleci', who: 11, thick: 0.24, tall: 1.95, y: [BALL, 1.2], half: 0, mid: 0, lie: (p) => { Object.assign(p, { state: 'move', clip: '', save: null }); } },
    { name: 'yatan kaleci', who: 11, thick: 0.28, tall: 0.42, y: [BALL, BALL], half: 0.625, mid: 0.125, lie: (p) => { Object.assign(p, { state: 'dive', clip: 'gk_low', t: 1, lock: 9, save: { kind: 'low', side: 1, hit: 0.1, x: p.x, y: 0.3, z: p.z, x0: p.x, z0: p.z, px: p.x, pz: p.z, land: 0.2, out: 'miss', done: true, shot: true } }); } },
    { name: 'yerdeki savunmacı', who: 15, thick: 0.28, tall: 0.42, y: [BALL, BALL], half: 0.8, mid: 0, lie: (p) => { Object.assign(p, { state: 'down', clip: 'fallback', t: 0.5, lock: 9, hurt: 0, face: 0 }); } },
  ];
  for (const k of KINDS) {
    let runs = 0, met = 0, near = 9, dirty = 0; const seen: Trip[] = []; for (let n = 0; n < 120; n++) {
      const end = END(n), t: Throw = { end, y: R.range(...k.y), z: R.range(-2.6, 2.6), v: R.range(29, 38), side: R.range(-0.2, 0.2) }, D = R.range(1, 4), off = R.range(-0.15, 0.15), free = hurl(t, 60 + n, 90), at = free.way.find((q, i) => i > free.given && past(q) < -D); if (!at || at.y > k.tall - 0.12) continue; runs++;
      const face = (-end * Math.PI) / 2, along = k.half && k.who === 11 ? -Math.sin(face) : 1, x = end * (LINE - D), z = at.z + off - along * k.mid; let man: Pl, wrapped = false, close = 9;
      const see = (S: Sim) => { const b = S.ball, mz = man.z + along * k.mid, dz = b.z - clamp(b.z, mz - k.half, mz + k.half), dy = b.y - Math.min(b.y, k.tall - k.thick); close = Math.min(close, hypot(b.x - man.x, dy, dz)); };
      const o = hurl(t, 60 + n, 90, (S, i) => {
        man = S.ps[k.who]; if (!i) { man.off = false; man.face = face; } Object.assign(man, { x, z, vx: 0, vz: 0, wx: 0, wz: 0 }); if (!i) k.lie(man); if (i) see(S);
        if (!wrapped) { wrapped = true; const X = S as any, own = X.offBodies; X.offBodies = () => { const r = S.rng.s, e = S.events.length; own.call(S); if (S.rng.s !== r || S.events.length !== e) dirty++; }; }
      }); seen.push(o); near = Math.min(near, close); if (close < k.thick + 0.06) met++;
    }
    ok(`${k.name}: top içinden geçmez`, runs > 60 && met > runs * 0.8 && near > k.thick - 0.03, `${runs} toptan ${met} tanesi değdi, ortasına en yakın ${cm(near)}`); ok(`${k.name}: ne haber, ne istatistik, ne zar`, !dirty && seen.every((o) => !o.booked && !o.told.save && !o.told.touch && !o.told.block && !o.told.kick && !o.told.goal && !o.torn && o.gain < 0.02));
  }
  const line = Array.from({ length: 60 }, (_, n) => { const end = END(n), z = R.range(-2.5, 2.5); return hurl({ end, y: R.range(0.2, 1.4), z, v: R.range(10, 36) }, 90 + n, 60, (S) => { Object.assign(S.ps[11], { off: false, x: end * (LINE + 0.35), z, vx: 0, vz: 0, wx: 0, wz: 0 }); }); }); ok('çizgideki kaleci verilmiş golü geri çevirmez', line.every((o) => o.verdict === 'gol' && o.nets.length > 0 && o.S.score[0] === 1), `${line.filter((o) => o.nets.length).length} / ${line.length} top ağa vardı`);
}

// ------------------------------------------------------------------ 7.
console.log('\n7. Çizilen file');
{
  const T = new THREE.Triangle(), Q = new THREE.Vector3(), B = new THREE.Vector3(), Vel = new THREE.Vector3(), RATES: [string, number, number][] = [['240', 240, 1], ['144', 144, 1], ['60', 60, 1], ['30', 30, 1], ['60 ağır', 60, 0.3]];
  for (const [name, t] of [['sert, orta', { y: 1.1, z: 0.4, v: 32 }], ['sert, yerden', { y: BALL, z: -1.8, v: 30 }], ['sert, üstten', { y: 2, z: 2, v: 30 }], ['orta hız', { y: 1, z: -0.6, v: 22 }]] as [string, Omit<Throw, 'end'>][]) {
    const o = hurl({ ...t, end: 1 }), steps = o.way.filter((_, i) => i % 2 === 1), first = o.way.findIndex((q) => pushed(q) > 0 && within(q)), let_go = (first + o.way.slice(first).findIndex((q) => pushed(q) <= 0) + 1) / 120 + DT, /* the same one-step interpolation delay as the ball below */ tall: number[] = [], left: number[] = [], over: number[] = []; let gap = 9;
    for (const [, fps, rate] of RATES) {
      const goal = new Goal(1), mesh = goal.group.children.find((x) => x.renderOrder === 2) as THREE.Mesh, now = mesh.geometry.attributes.position.array as Float32Array, rest = now.slice(), idx = mesh.geometry.index!.array, dt = rate / fps; let peak = 0, after = -1, late = 0, acc = 0, i = 0;
      for (let n = 1; n * dt < 2.4; n++) {
        acc += dt; while (acc >= DT) { acc -= DT; i++; } const a = steps[Math.max(0, i - 1)], b = steps[i], k = acc / DT; goal.update(dt, B.set(lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k)), Vel.set(b.vx, b.vy, b.vz)); B.x -= LINE;
        const time = n * dt; let far = 0; for (let j = 0; j < now.length; j += 3) far = Math.max(far, hypot(now[j] - rest[j], now[j + 1] - rest[j + 1], now[j + 2] - rest[j + 2])); if (time < let_go) peak = Math.max(peak, far); else if (after < 0 && time >= let_go + 0.1) after = far; if (time > 2.1) late = Math.max(late, far);
        if (B.x > 0 && B.x < BACK + POCKET + BALL) for (let j = 0; j < idx.length; j += 3) { const c = idx[j] * 3; if (Math.abs(now[c] - B.x) + Math.abs(now[c + 1] - B.y) + Math.abs(now[c + 2] - B.z) > 1.2) continue; T.a.fromArray(now, c); T.b.fromArray(now, idx[j + 1] * 3); T.c.fromArray(now, idx[j + 2] * 3); gap = Math.min(gap, T.closestPointToPoint(B, Q).distanceTo(B)); }
      }
      tall.push(peak); left.push(after); over.push(late);
    }
    ok(`${name}: file topun içine girmez, geriye taşınır`, gap > BALL - 0.004 && least(tall) > (t.y === BALL ? 0.35 : t.v >= 30 ? 1 : 0.65) && most(tall) < (t.y === BALL ? 0.6 : t.v >= 30 ? 1.3 : 1), `topa en yakın ${cm(gap)}, en derini ${tall.map((x, i) => `${RATES[i][0]}: ${cm(x)}`).join(', ')}`); ok(`${name}: top çıkınca file onunla toplanır`, left.every((x, i) => x >= 0 && x < tall[i] * 0.5) && most(over) < 0.03, `0,1 sn sonra ${left.map(cm).join(', ')}; sonunda ${cm(most(over))}`); ok(`${name}: her kare hızında aynı derinlik`, tall.every((x) => Math.abs(x / tall[0] - 1) < 0.2));
  }
}

// ------------------------------------------------------------------ 8.
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), MATCHES = 60, SERIES = 16; console.log(`\n8. Gerçek maçlar (${MATCHES} maç, ${SERIES} penaltı serisi)`);
{
  // A match that ends level goes on to kicks from the mark, right behind the final whistle. What goes in there is a goal for the net, but not for the score, and no kick-off follows it: it belongs to `pens`, like those of the series that are played alone.
  // After a goal of the match there is a kick-off, or the half was over with it (Sim.afterGoal): then the whistle comes in the very next step
  interface One { into: number; back: number; bodies: number } const goals: One[] = [], pens: One[] = [], odd: string[] = [], wrong: string[] = []; let torn = 0, restarts = 0, ended = 0, level = 0;
  for (let m = 0; m < MATCHES + SERIES; m++) {
    dice = new Rng(8100 + m); const series = m >= MATCHES, human = m % 3 < 2, S = new Sim({ half: 80, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 3300 + m * 11, human, style: STYLES[1 + (m % 4)] }, [0.84, [0.8, 0.76, 0.78, 0.76][m % 4]]), I = newInput(), game: any = (W.__game = { S, ctl: {} }), fly = S.fly, b = S.ball; (0, eval)(BOT); let one: One | null = null, since = 0, over = false; /** goals of the match and kicks that went in, for either side */ const made = [0, 0], kicked = [0, 0];
    if (series) { S.score = [3, 3]; S.period = 2; S.time = S.len; S.phase = 'half'; S.next = 'shootout'; S.nextHalf(); } else S.setPhase('kickoff');
    S.fly = (q, h, real) => { if (!real) return fly.call(S, q, h, false); const was = spot(q); fly.call(S, q, h, true); if (past(was) > 0 && past(q) > 0 && within(was) !== within(spot(q))) torn++; if (one && one.into < 0 && within(spot(q)) && pushed(spot(q)) > 0) one.into = Math.sign(q.x) * was.vx; }; const X = S as any, own = X.offBodies; X.offBodies = () => { const v = b.vx; own.call(S); if (one && Math.abs(b.vx - v) > 1) one.bodies++; };
    for (let i = 0; i < 60 * 600 && S.phase !== 'full'; i++) {
      if (human) game.ctl.bot(I); S.step(DT, I); if (over) { over = false; if (S.phase === 'half' || S.phase === 'full') ended++; } for (const k of BTNS) I[k].pressed = I[k].released = false; if (one && !S.inGoal) one = null; if (one) { since += DT; if (one.back < 0 && past(b) < -BALL) one.back = since; }
      for (const e of S.events) { const again = e.e === 'goal' || (e.e === 'so' && e.ok); if (one && (again || e.e === 'save' || e.e === 'post' || e.e === 'touch' || e.e === 'block' || e.e === 'miss' || e.e === 'nogoal' || e.e === 'set')) odd.push(`maç ${m} adım ${i}: ${e.e}`); if (again) { one = { into: -1, back: -1, bodies: 0 }; since = 0; if (e.e === 'goal') { goals.push(one); made[e.team]++; } else if (e.e === 'so') { pens.push(one); kicked[e.team]++; } } } S.events.length = 0;
      if (S.phase === 'goal' && S.phaseT > 3) { S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (!S.inGoal && Math.abs(b.x) < 1 && Math.abs(b.z) < 1 && !b.vx && !b.vz) { if ((S.phase as string) === 'kickoff') restarts++; else over = true; } one = null; } if (S.phase === 'half') S.nextHalf();
    }
    const so = S.so, given = so ? so.kicks.map((k) => k.filter(Boolean).length) : [0, 0], start = series ? 3 : 0; if (!series && so) level++;
    if ([0, 1].some((t) => S.score[t] !== start + made[t] || given[t] !== kicked[t]) || (S.phase === 'full' && !!so !== (S.score[0] === S.score[1]))) wrong.push(`maç ${m} (${S.phase}): skor ${S.score}, gol ${made}, seri ${given}, giren vuruş ${kicked}`);
  }
  const hit = [...goals, ...pens].filter((g) => g.into >= 0), of = (lo: number, hi: number) => hit.filter((g) => g.into >= lo && g.into < hi), out = (L: One[]) => L.filter((g) => g.back >= 0 && g.back <= 1).length; console.log(`  ${goals.length} gol, ${pens.length} penaltı golü; dönerken birine çarpan ${hit.filter((g) => g.bodies).length}\n  arkaya m/s, gol, bir saniyede sahada: ` + [[0, 10], [10, 15], [15, 20], [20, 25], [25, 99]].map(([lo, hi]) => { const L = of(lo, hi); return `${lo}-${hi}: ${L.length}, ${pc(out(L), L.length)}`; }).join('   '));
  const hard = of(25, 99), slow = of(0, 10); ok('maçta da sert gollerin çoğu geri fırlar', hard.length > 4 && out(hard) > hard.length * 0.6, `${out(hard)} / ${hard.length}`); ok('maçta da yavaş goller içeride kalır', out(slow) <= slow.length * 0.1, `${out(slow)} / ${slow.length} çıktı`); ok('golden sonra ikinci gol, kurtarış, direk, temas haberi yok', !odd.length, odd.slice(0, 4).join('; '));
  ok('maçta da ağdan geçen yok', !torn, `${torn}`); ok('skor yalnız maçın golleri, seri penaltılar ayrı', !wrong.length && goals.length > 0, `${goals.length} gol; ${level} maç seriye kaldı ${wrong.slice(0, 3).join('; ')}`); ok('her golden sonra santra, ya da o golle devre biter', restarts + ended === goals.length, `${restarts} santra + ${ended} bitiş / ${goals.length} gol`);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
