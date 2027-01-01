// node tools/outlet.ts [moments, 24] - somebody at the keyboard is pressed and no short pass is on: does one team-mate step out of the shadow (src/game/outlet.ts), and does S get there?
// Every moment is played twice, once without that step and once with it: same seed, same places, same arrows.
//  MAÇ    out of whole matches against the computer: he runs at them, is pressed, lets go of the arrows and shields it. From the very step in which somebody would set off the match goes on twice
//  SAKLA  he stands with his back to a rival in midfield    ÇİZGİ  the same, shut in at the touchline    YÜRÜ  he walks with it, a rival at his side: towards either end, on both wings, in all formations, on all levels
// First nobody tackles him: what is on for S, look by look? Then the rivals do what they like, and he presses S as soon as he has seen a safe pass twice. Whether it is on is asked of the boot and the ring, not of outlet.ts.
// Every limit is checked; the exit code is 1 when one of them is broken.
import { F } from '../src/game/field.ts';
import type { Formation } from '../src/game/formation.ts';
import { aids, OUTLET } from '../src/game/outlet.ts';
import { course, receiver } from '../src/game/passing.ts';
import type { Side } from '../src/game/people.ts';
import { aisle } from '../src/game/runs.ts';
import { Sim } from '../src/game/sim.ts';
import { BODY, HEEL } from '../src/game/strike.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Btn, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), FORMS: Formation[] = ['4-4-2', '4-3-3', '3-5-2'], LEVELS = [0.45, 0.76, 0.95];
/** moments of each scene, and out of matches; steps he keeps the ball in one, a look every so many steps, and the looks after the step out in which the way has to be open, 0.6 to 1.5 s */
const MOMENTS = Math.max(12, Number(process.argv[2]) || 24), WANTED = 6 * MOMENTS, HELD = 150, EVERY = 6, OPEN = [6, 15];
/** a tap on S as a share of the bar, and in steps */
const TAP = 0.2, HOLD = 7;
const STAGED = ['sakla', 'çizgi', 'yürü'] as const;
type Scene = 'maç' | (typeof STAGED)[number];
/** the same moment without the step: nowhere on the pitch is anybody asked for it */
const UP = OUTLET.UP, allow = (on: boolean) => { OUTLET.UP = on ? UP : -Infinity; };
const cost = [[0, 0], [0, 0]];
interface Start { S: Sim; me: Pl; d: number; w: number }

/** The beginning of a moment: both sides in their shape, he has the ball, one rival is on him, and between him and the three nearest of his own stands somebody. `free` = nobody is near him */
function stage(scene: Scene, n: number, { side = 0 as Side, seats = [0] as Side[], human = true, free = false, up = 0 } = {}): Start {
  const seed = 81000 + n * 13, d: 1 | -1 = n % 2 ? 1 : -1, w = n % 4 < 2 ? 1 : -1, foe = 1 - side, r = (k: number) => { let h = Math.imul(seed * 64 + k, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca77); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae3d); return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32; };
  const S = new Sim({ half: 6000, difficulty: LEVELS[Math.floor(n / 3) % 3], seed, human, seats, formations: [FORMS[n % 3], FORMS[Math.floor(n / 2) % 3]] }, [0.8, 0.8]), x = (up || -18 + 30 * r(1)) * d, z = (scene === 'çizgi' ? F.HZ - 5 + 3 * r(2) : 14 * r(2)) * w;
  S.dir = side ? [-d as 1 | -1, d] : [d, -d as 1 | -1]; S.set = null; S.setPhase('play'); S.now = 20;
  for (const p of S.ps) { S.resetPl(p); const [a, b] = S.anchor(p, x, z, p.team === side); p.x = a + (r(p.id + 3) - 0.5) * 2; p.z = b + (r(p.id + 25) - 0.5) * 2; p.face = (Math.PI / 2) * S.dir[p.team]; p.think = r(p.id + 47) * 0.2; }
  const far = (p: Pl) => hyp(p.x - x, p.z - z), me = S.mates(side).filter((p) => p.role === 'MF').sort((a, b) => far(a) - far(b))[0]; Object.assign(me, { x, z }); if (human) S.people.all[seats.indexOf(side)].man = me;
  const men = S.mates(foe).filter((p) => p.idx && p.role !== 'DF'), put = (X: number, Z: number) => { const f = men.sort((a, b) => hyp(a.x - X, a.z - Z) - hyp(b.x - X, b.z - Z)).shift(); if (f) { f.x = X; f.z = Z; } }, a = r(80) * Math.PI * 2;
  if (free) for (const f of S.mates(foe)) { const l = far(f); if (f.idx && l < 16) { f.x = x + ((f.x - x) / l) * 16; f.z = z + ((f.z - z) / l) * 16; } }
  else { const X = x + Math.cos(a) * 1.7, Z = z + Math.sin(a) * 1.7 * (Math.sin(a) * w > 0 && scene === 'çizgi' ? -1 : 1); put(X, Z); for (const q of S.mates(side).filter((p) => p !== me && p.idx && far(p) > 5).sort((p, q) => far(p) - far(q)).slice(0, 3)) { const k = 0.5 + 0.25 * r(q.id + 90), o = r(q.id + 120) - 0.5; put(x + (q.x - x) * k + o, z + (q.z - z) * k + o); } me.face = Math.atan2(x - X, z - Z); }
  for (const p of S.mates(side)) if (p.idx && S.rules.beyond(p)) p.x = d * (S.rules.line(side) - 0.5); S.putBall(x + 0.5 * Math.sin(me.face), z + 0.5 * Math.cos(me.face)); S.gain(me); S.had = side; S.wonAt = S.now - 6; return { S, me, d, w };
}
/** Everybody he can play a safe short pass to with S and the arrows, along the grass, as the boot would play it: time in hand over the rivals, nobody at the back of the man who gets it, and he sees that the way is free */
function short(S: Sim, me: Pl) {
  const out: { q: Pl; keys: [number, number]; m: number; a: number; /** a way out: beside or behind him, and near */ way: boolean }[] = [], b = S.ball, foe = 1 - me.team; for (const q of S.mates(me.team)) {
    const D = hyp(q.x - me.x, q.z - me.z), a = Math.atan2(q.x - me.x, q.z - me.z), off = Math.abs(wrap(a - me.face)); if (q === me || !q.idx || q.state !== 'move' || D < 4 || D > 18 || S.rules.beyond(q)) continue;
    const c = course(S, me, q, 'pass', TAP), m = c.m - (off > Math.PI - HEEL.CONE && D < HEEL.FAR ? 0 : Math.max(0, off - 1.5) / BODY.SPIN); if (c.air || m < 0.15 || S.space(c.x, c.z, foe) < 2.2 || aisle(S, b.x, b.z, c.x, c.z, foe) < 1.5) continue;
    const k = Math.round(a / (Math.PI / 4)) * (Math.PI / 4), keys: [number, number] = [Math.sin(k), Math.cos(k)]; if (receiver(S, me, ...keys, 'pass', TAP) === q) out.push({ q, keys, m, a, way: D < 14 && (q.x - me.x) * S.dir[me.team] < 0.6 * D });
  }
  return out.sort((a, b) => b.m - a.m);
}
const aid = (S: Sim, t: number) => S.mates(t).filter((p) => aids(S.slot[p.id]));
const picture = (S: Sim) => S.ps.map((p) => [p.x, p.z, p.face]).concat([[S.ball.x, S.ball.z, S.rng.s]]).join();
function step(S: Sim, I: Input | Input[], on: boolean) { const c = cost[+on], t = performance.now(); S.step(DT, I); c[0] += performance.now() - t; c[1]++; const E = S.events.splice(0); return E.some((e) => e.e === 'offside'); }
const press = (B: Btn, down: boolean) => { B.pressed = down && !B.down; B.released = !down && B.down; B.down = down; B.t = down ? B.t + DT : 0; };
/** his arrows: none while he shields it, otherwise a step now and then */
function walk(I: Input, scene: Scene, i: number, { d, w, me }: Start) { const go = scene === 'yürü' ? i % 60 < 36 : scene === 'çizgi' && i % 70 < 10; I.mx = go ? d : 0; I.mz = go && scene === 'yürü' && i % 120 > 60 && Math.abs(me.z) < 20 ? w : 0; }

// ------------------------------------------------------------------ out of a match
/** the same moment once more, down to the dice: everything that hangs together stays together */
function copy<T>(x: T, seen = new Map<unknown, unknown>()): T {
  if (typeof x !== 'object' || x === null) return x; if (seen.has(x)) return seen.get(x) as T; if (ArrayBuffer.isView(x)) { const v = (x as unknown as Float64Array).slice(); seen.set(x, v); return v as T; }
  if (x instanceof Map) { const m = new Map(); seen.set(x, m); for (const [k, v] of x) m.set(copy(k, seen), copy(v, seen)); return m as T; } const c = Array.isArray(x) ? [] : Object.create(Object.getPrototypeOf(x)); seen.set(x, c); for (const k of Object.keys(x)) c[k] = copy((x as Record<string, unknown>)[k], seen); return c;
}
/** Looks at a match of somebody who runs at them, shields the ball when he is pressed and passes or shoots after that. `at` gets every moment in which somebody would step out now, `need` counts how often he is pressed and has no safe short pass */
function match(n: number, at: (s: () => Start, n: number) => void, need: [number, number, number]) {
  allow(false); const S = new Sim({ half: 70, difficulty: LEVELS[n % 3], seed: 19000 + n, human: true, style: STYLES[1 + (n % 4)], formations: [FORMS[n % 3], FORMS[Math.floor(n / 3) % 3]] }, [0.8, 0.8]), I = newInput(); S.setPhase('kickoff'); let hold = 0, key: Btn = I.pass, rest = 0, last = -9;
  for (let i = 0; i < 12000 && S.phase !== 'full' && !S.so; i++) {
    const me = S.me.man, b = S.ball, d = S.dir[0], own = b.owner === me, set = S.set?.taker === me && S.set.ready, near = S.space(me.x, me.z, 1); if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    if (own && me.idx && S.phase === 'play' && !S.me.charging && me.state === 'move' && near < OUTLET.NEAR && me.x * d < UP && (S.tick + 1) % 14 === 0 && me.ownT > 0.2) {
      need[1]++; if (!short(S, me).some((q) => q.way)) { need[0]++; const T = copy(S), J = newInput(); allow(true); T.step(DT, J); allow(false); const some = aid(T, 0).length > 0; need[2] += +some; if (some && S.now - last > 2) { last = S.now; const kept = copy(S); at(() => { const s = copy(kept); return { S: s, me: s.me.man, d, w: 1 }; }, n); } }
    }
    if (i % EVERY === 0 && hold <= 0) {
      const way = (x: number, z: number) => { const a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4); I.mx = Math.cos(a); I.mz = Math.sin(a); }; I.sprint = !own || near > 4;
      if (set) { way(-d, me.z > 0 ? -1 : 1); key = I.pass; hold = HOLD; } else if (own) {
        const gx = S.goalX(0), s = me.ownT > 1.4 ? short(S, me)[0] : null; if (hyp(gx - me.x, me.z) < 20) { way(d, me.z > 0 ? -0.5 : 0.5); key = I.shoot; hold = 28; } else if (s && (near < 4 || me.ownT > 3)) { [I.mx, I.mz] = s.keys; key = I.pass; hold = HOLD; }
        else if (near < 3 && rest-- > -12) I.mx = I.mz = 0; else { if (near >= 3) rest = 0; way(gx - me.x, -me.z * 0.4); }
      } else { const o = b.owner?.team === 1; way(b.x + b.vx * 0.3 - d * (o ? 1.2 : 0) - me.x, b.z + b.vz * 0.3 - me.z); if (o && hyp(b.x - me.x, b.z - me.z) < 4) { key = I.tackle; hold = 30; } }
    }
    hold--; for (const B of [I.pass, I.shoot, I.tackle]) press(B, B === key && hold > 0); S.step(DT, I); S.events.length = 0;
  }
}

// ------------------------------------------------------------------ one moment
type Sums = Record<string, [number, number]>;
interface Look { on: boolean[]; two: boolean[]; began: number; sums: Sums; end: string }
/** what is on while nobody tackles him */
function look(scene: Scene, start: () => Start, on: boolean): Look {
  allow(on); const s0 = start(), { S, me, d } = s0, I = newInput(), L: Look = { on: [], two: [], began: -1, sums: {}, end: '' }, add = (k: string, v: number | boolean = 1, c = 1) => { const o = (L.sums[k] ??= [0, 0]); o[0] += +v; o[1] += c; }; let run: object | null = null, who: Pl | null = null, at = 0, way = 0, x = 0, z = 0, opened = false; const seen = new Set<object>();
  const over = () => { if (!who) return; add('adım: yol 1.5 sn içinde açıldı', opened); add('adım: gidilen yol / net yol', way > 1 ? way / Math.max(1, hyp(who.x - x, who.z - z)) : 1); who = null; };
  for (let i = 0; i < HELD && S.phase === 'play' && S.ball.owner === me; i++) {
    for (const f of S.mates(1)) f.cool = 9; walk(I, scene, i, s0); step(S, I, on); if (S.ball.owner !== me) break; const A = aid(S, 0), p = A[0], r = p && S.slot[p.id]!.run!; if (A.length > 1) add('iki kişi birden', 1, 0);
    for (const q of S.mates(0)) { const s = S.slot[q.id]?.run; if (s && !aids(S.slot[q.id]) && !seen.has(s)) { seen.add(s); add('öteki koşular', 1, 0); } }
    if (r !== run) { over(); run = r ?? null; if (p) { who = p; at = i; way = 0; x = p.x; z = p.z; opened = false; add('adım', 1, 0); if (L.began < 0) L.began = Math.ceil(i / EVERY); add('adım: baskı yokken', S.space(me.x, me.z, 1) > OUTLET.NEAR + 0.5 && me.shield < 0.5); add('adım: evdeki ya da oynanan adam', (p.post === 'cb' && S.forms[0] === '3-5-2') || S.slot[p.id]?.k === 'rest' || !!S.who(p)); } }
    if (p) { way += hyp(p.vx, p.vz) * DT; add('adım: ofsaytta', S.rules.beyond(p)); }
    if (i % EVERY) continue; const s = short(S, me); L.on[i / EVERY] = s.some((q) => q.way); L.two[i / EVERY] = s.some((q) => s.some((k) => Math.abs(wrap(q.a - k.a)) > 0.6)); if (p && i - at <= 90 && s.some((q) => q.q === p)) opened = true;
    add('S: yanda ya da geride çıkış var', L.on[i / EVERY]); add('S: herhangi bir güvenli kısa pas var', s.length > 0); add('S: iki yönde', L.two[i / EVERY]); add('17 m içinde arkadaş', S.mates(0).filter((q) => q !== me && q.idx && hyp(q.x - me.x, q.z - me.z) < 17).length); add('evde kalan', S.mates(0).filter((q) => S.slot[q.id]?.k === 'rest').length); add('topun arkasında', S.mates(0).filter((q) => q.idx && q.x * d < S.ball.x * d - 3).length);
  }
  over(); L.end = picture(S); return L;
}
/** with tackles, and he presses S: where does the ball end up? */
function play(scene: Scene, start: () => Start, on: boolean) {
  allow(on); const s0 = start(), { S, me } = s0, I = newInput(); let pressed = -1, began = false, helper = false, off = false, twice: Pl | null = null, got: Pl | null = null;
  for (let i = 0; i < HELD + 60 && S.phase === 'play' && S.ball.owner?.team !== 1 && !got; i++) {
    if (pressed < 0 && S.ball.owner === me) { walk(I, scene, i, s0); if (i >= 12 && i % EVERY === 0) { const L = short(S, me), s = L.find((q) => q.way) ?? (i > 72 ? L[0] : undefined) /* he wants out of there, and after a while any way will do */; if (s && s.q === twice) { pressed = i; helper = aids(S.slot[s.q.id]); [I.mx, I.mz] = s.keys; } twice = s?.q ?? null; } }
    press(I.pass, pressed >= 0 && i < pressed + HOLD); off = step(S, I, on) || off; began ||= aid(S, 0).length > 0; const o = S.ball.owner; if (o && !o.team && o !== me) got = o;
  }
  if (got) { I.mx = I.mz = 0; for (let i = 0; i < 60 && S.phase === 'play' && S.ball.owner?.team !== 1; i++) off = step(S, I, on) || off; } return { began, pressed: pressed >= 0, got: !!got, kept: !!got && S.phase === 'play' && S.ball.owner?.team !== 1, off, helper, wait: pressed < 0 ? (HELD + 60) / 60 : pressed / 60 };
}
/** Nothing may change: the picture and the dice after so many steps with it and without it. `ball` = what else is different in this moment, `so` = as long as this is true */
function same(n: number, how: Parameters<typeof stage>[2], ball?: (S: Sim) => void, so: (S: Sim) => boolean = () => true) {
  const [a, b] = [false, true].map((on) => { allow(on); const { S } = stage('sakla', n, how), I = newInput(); ball?.(S); let begun = 0; for (let i = 0; i < 150 && so(S); i++) { step(S, I, on); begun += aid(S, 0).length + aid(S, 1).length; } return `${picture(S)} ${begun}`; }); return a === b && a.endsWith(' 0');
}
/** another way to sit at the keyboard: how often somebody steps out, and whether it is ever a man one of them plays */
function seated(n: number, side: Side, seats: Side[]) {
  allow(true); const { S, me } = stage('çizgi', n, { side, seats }), I = seats.map(() => newInput()); let began = false, wrong = false, played = 0; for (let i = 0; i < 150 && S.ball.owner === me; i++) { for (const f of S.mates(1 - side)) f.cool = 9; step(S, I, true); const A = aid(S, side); began ||= A.length > 0; played = A.some((p) => S.who(p)) ? played + 1 : 0; wrong ||= played > 14 /* taken over by the other one: the shape sees it at its next look */ || aid(S, 1 - side).length > 0; } return { began, wrong };
}

// ------------------------------------------------------------------ the whole test
const t0 = performance.now(), broken: string[] = [], check = (what: string, ok: boolean, is: string) => { console.log(`  ${ok ? 'tamam' : 'BOZUK'}  ${what.padEnd(64)} ${is}`); if (!ok) broken.push(what); }, two = (a: number, b: number) => `${a.toFixed(2)} -> ${b.toFixed(2)}`, N = [...Array(MOMENTS).keys()], share = <T>(L: T[], f: (x: T) => boolean) => L.filter(f).length / (L.length || 1);
const sum = (L: Look[]) => { const T: Sums = {}; for (const { sums } of L) for (const k in sums) { const o = (T[k] ??= [0, 0]); o[0] += sums[k][0]; o[1] += sums[k][1]; } return T; }, of = (T: Sums, k: string) => (T[k] ? T[k][0] / (T[k][1] || 1) : 0);
interface Pair { n: number; scene: Scene; d: number; was: Look; is: Look; S0: ReturnType<typeof play>; S1: ReturnType<typeof play> } const pairs: Pair[] = [], need: [number, number, number] = [0, 0, 0]; let matches = 0;
const both = (scene: Scene, start: () => Start, n: number) => { pairs.push({ n, scene, d: start().d, was: look(scene, start, false), is: look(scene, start, true), S0: play(scene, start, false), S1: play(scene, start, true) }); allow(false); };
while (pairs.length < WANTED && matches < MOMENTS) match(matches++, (s, n) => both('maç', s, n), need); for (const c of cost) c.fill(0) /* a copied match runs slower than one that has been built */; for (const scene of STAGED) for (const n of N) both(scene, () => stage(scene, n), n);
/** the looks 0.6 to 1.5 s after the step, and the very same ones without it */
function opened(L: Pair[], k: 'on' | 'two' = 'on') { let n = 0, a = 0, b = 0; for (const { was, is } of L) if (is.began >= 0) for (let j = is.began + OPEN[0]; j <= is.began + OPEN[1]; j++) if (was[k][j] !== undefined && is[k][j] !== undefined) { n++; a += +was[k][j]; b += +is[k][j]; } n ||= 1; return { was: a / n, is: b / n, n }; }
const says = (L: Pair[]) => { const o = opened(L); return `${two(o.was, o.is)} (${L.filter((p) => p.is.began >= 0).length})`; }, live = pairs.filter((p) => p.scene === 'maç'), A = sum(pairs.map((p) => p.was)), B = sum(pairs.map((p) => p.is)), ran = pairs.filter((p) => p.is.began >= 0), all = opened(ran), tri = opened(ran, 'two'), more = (L: Pair[]) => { const o = opened(L); return o.is > o.was; }, idle = pairs.filter((p) => p.is.began < 0);
console.log(`${matches} maç: baskıda yanda ya da geride çıkış yok %${((100 * need[0]) / (need[1] || 1)).toFixed(0)} (${need[1]} bakışın ${need[0]} tanesi), ${need[2]} tanesinde biri yetişir, ayrı ${live.length} an. Kurulan ${pairs.length - live.length} anın ${ran.length - live.length} tanesinde adım var\n`.padEnd(46), '\n'.padEnd(46), ' önce   sonra'); for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) console.log('  ' + k.padEnd(42), (A[k]?.[1] ? of(A, k) : (A[k]?.[0] ?? 0)).toFixed(2).padStart(7), (B[k]?.[1] ? of(B, k) : (B[k]?.[0] ?? 0)).toFixed(2).padStart(7));
const helped = pairs.filter((p) => p.S1.began), rate = (L: Pair[], k: 'pressed' | 'got' | 'kept' | 'off') => [share(L, (p) => p.S0[k]), share(L, (p) => p.S1[k])] as const, mean = (L: Pair[], f: (p: Pair) => number) => L.reduce((a, p) => a + f(p), 0) / (L.length || 1); console.log(`\n  S, adım atılan anlarda`.padEnd(45), `maç (${live.length})`.padEnd(16), `kurulan (${helped.length - live.filter((p) => p.S1.began).length})`);
for (const k of ['pressed', 'got', 'kept', 'off'] as const) console.log('  ' + { pressed: 'basıldı', got: 'arkadaşa ulaştı', kept: 'ulaştı, 1 sn sonra hâlâ bizde', off: 'ofsayt' }[k].padEnd(42), two(...rate(live, k)).padEnd(16), two(...rate(helped.filter((p) => p.scene !== 'maç'), k))); console.log('  pas görene kadar, sn'.padEnd(44), two(mean(live, (p) => p.S0.wait), mean(live, (p) => p.S1.wait)).padEnd(16), `adım atana verilen S: ${pairs.filter((p) => p.S1.helper).length}, ulaşan ${share(pairs.filter((p) => p.S1.helper), (p) => p.S1.got).toFixed(2)}`);

// every moment counts once: how much more often the way is open in it, and how sure that is
const gain = ran.map((p) => { const o = opened([p]); return o.is - o.was; }), up = gain.reduce((a, b) => a + b, 0) / (gain.length || 1), sure = Math.sqrt(gain.reduce((a, b) => a + (b - up) ** 2, 0) / Math.max(1, gain.length * (gain.length - 1)));
console.log('\nSINIRLAR'); check('0.6-1.5 sn sonra çıkış kapalı kalan bakış en az üçte bir azalır', 1 - all.is <= (1 - all.was) * (2 / 3), `açık ${two(all.was, all.is)}, iki yönde ${two(tri.was, tri.is)}, ${ran.length} an`); check('  ve bu rastlantı değil: fark iki standart hatadan büyük', up > 2 * sure, `${up.toFixed(3)} ± ${sure.toFixed(3)}`); check('  yalnız maçtan alınan anlarda da artar', more(live), says(live));
const group = (f: (p: Pair) => number, n: number) => [...Array(n).keys()].map((i) => ran.filter((p) => f(p) === i)); for (const [what, L] of [['sola ve sağa oynarken artar', group((p) => (p.d > 0 ? 1 : 0), 2)], ['üç dizilişte de artar', group((p) => p.n % 3, 3)]] as const) check(what, L.every(more), L.map(says).join('   ')); console.log('         ' + STAGED.map((s) => `${s} ${says(pairs.filter((p) => p.scene === s))}`).join('   '));
const got = rate(helped, 'got'), kept = rate(helped, 'kept'), off = rate(pairs, 'off'); check('gerçekten basılan S en az eskisi kadar ulaşır ve top kalır', got[1] >= got[0] && kept[1] >= kept[0], `${two(...got)}, kalan ${two(...kept)}, ${helped.length} an`); check('ofsayt artmaz, adım atan hiç ofsaytta değil', off[1] <= off[0] && !B['adım: ofsaytta']?.[0], two(...off));
check('adım atanın yolu 1.5 sn içinde açılır, onda yedi', of(B, 'adım: yol 1.5 sn içinde açıldı') >= 0.7, of(B, 'adım: yol 1.5 sn içinde açıldı').toFixed(2)); check('zikzak yok: gidilen yol net yolun 1.3 katını geçmez', of(B, 'adım: gidilen yol / net yol') < 1.3, of(B, 'adım: gidilen yol / net yol').toFixed(2));
check('tek kişi, yalnız baskıda, evdeki ya da oynanan adam değil', !B['iki kişi birden'] && !B['adım: baskı yokken']?.[0] && !B['adım: evdeki ya da oynanan adam']?.[0], `${B['adım']?.[0] ?? 0} adım`); const near = ['17 m içinde arkadaş', 'evde kalan', 'topun arkasında']; check('yakın arkadaş, evde kalan, topun arkasındaki 0.15 azalmaz', near.every((k) => of(B, k) > of(A, k) - 0.15), near.map((k) => two(of(A, k), of(B, k))).join('   '));
check('öteki koşular en az onda dokuzu kadar', (B['öteki koşular']?.[0] ?? 0) >= 0.9 * (A['öteki koşular']?.[0] ?? 0), `${A['öteki koşular']?.[0]} -> ${B['öteki koşular']?.[0]}`); check('adım atılmayan an, zarına kadar aynı', idle.length > 0 && idle.every((p) => p.was.end === p.is.end), `${idle.length} an`);
const few = N.slice(0, 12), none: [string, (n: number) => boolean][] = [['baskı yok', (n) => same(n, { free: true }, undefined, (S) => S.space(S.me.man.x, S.me.man.z, 1) > OUTLET.NEAR)], ['kaleye yakın', (n) => same(n, { up: 32 }, undefined, (S) => S.ball.x * S.dir[0] > UP)], ['top rakipte', (n) => same(n, {}, (S) => S.gain(S.nearest(1, S.ball.x, S.ball.z, 1), true), (S) => S.ball.owner?.team === 1)], ['bilgisayar tek başına', (n) => same(n, { human: false })]];
for (const [what, f] of none) check(`${what}: zarına kadar aynı, adım yok`, few.every(f), `${few.filter(f).length}/${few.length}`);
const co = N.map((n) => seated(n, 0, [0, 0])), versus = N.map((n) => seated(n, 1, [0, 1])); check('iki kişi aynı takımda ve karşı karşıya: adım var, oynanan adam hiç', [co, versus].every((L) => L.some((x) => x.began) && !L.some((x) => x.wrong)), `${share(co, (x) => x.began).toFixed(2)} ve ${share(versus, (x) => x.began).toFixed(2)}`);
const again = ran.find((p) => p.scene !== 'maç'); check('aynı tohum aynı an', !!again && look(again.scene, () => stage(again.scene, again.n), true).end === again.is.end, '');
console.log(`\nbir adım ${cost.map(([ms, n]) => ((1000 * ms) / n).toFixed(1)).join(' -> ')} µs, ${((performance.now() - t0) / 1000).toFixed(0)} s, ${broken.length ? `${broken.length} sınır bozuk` : 'bütün sınırlar tamam'}`); process.exitCode = broken.length ? 1 : 0;
