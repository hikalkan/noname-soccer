// node --experimental-transform-types tools/layback.ts [moments, 120: with a lot fewer it is chance that decides] - a person is pressed out on the wing near their goal: is there somebody for the short ball back, and not only for the high one into the middle? (src/game/outlet.ts)
// 1. WING 22 to 34 m up the pitch and BYLINE 38 to 47 m: a rival is on him and three more stand in the way of the nearest of his own. Every moment is played twice from the same seed, without anybody stepping out there and with it:
//    what can he play along the grass with S and an arrow, look by look, while nobody tackles him? Then the rivals do what they like, he presses S as soon as he has seen a safe one twice, and it goes on for five seconds: who has the ball, and does it cost a counter?
// 2. the offside line: whoever stands beyond it is never the one who steps out, and nobody who has stepped out is beyond it while they push up
// 3. what may not change: the men in front of goal and at the edge of the area keep their places and the way to them, both seats and both directions get the same, a side of the computer gets nothing
// Whether a pass is on is asked of the boot and the ring, not of outlet.ts. Always the same numbers; exit code 1 when a limit is broken
import type { Formation } from '../src/game/formation.ts';
import { aids, OUTLET } from '../src/game/outlet.ts';
import { course, receiver } from '../src/game/passing.ts';
import { aisle } from '../src/game/runs.ts';
import { assign } from '../src/game/shape.ts';
import { Sim } from '../src/game/sim.ts';
import { BODY, HEEL } from '../src/game/strike.ts';
import { newInput, type Btn, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), FORMS: Formation[] = ['4-4-2', '4-3-3', '3-5-2'], LEVELS = [0.45, 0.76, 0.95], MOMENTS = Math.max(12, Number(process.argv[2]) || 120);
/** steps he keeps the ball in a look, a look every so many of them, and the looks that count: 0.6 to 2 s, so long a person waits for help */
const HELD = 126, EVERY = 6, COUNT = [6, 20];
/** a tap on S as a share of the bar, and in steps */
const TAP = 0.2, HOLD = 7;
type Side = 0 | 1; type Place = 'wing' | 'byline'; const PLACES: Place[] = ['wing', 'byline'];
let broken = 0; const check = (what: string, ok: boolean, is: string) => { if (!ok) broken++; console.log(`  ${ok ? 'ok   ' : 'ERROR'} ${what.padEnd(78)} ${is}`); };
/** the same moment without it: out on the wing nobody steps out */
const MORE = OUTLET.MORE, allow = (on: boolean) => { OUTLET.MORE = on ? MORE : 0; };
interface Start { S: Sim; me: Pl; d: 1 | -1; w: 1 | -1; side: Side; I: Input[]; hand: Input }

/** Everybody is in his place, he has the ball out there, one rival is on him, and between him and the three nearest who are not in front of goal stands somebody */
function stage(place: Place, n: number, side: Side = 0, seats: Side[] = [side], human = true): Start {
  const seed = 52000 + n * 17, d: 1 | -1 = n % 2 ? 1 : -1, w = n % 4 < 2 ? 1 : -1, foe = 1 - side, r = (k: number) => { let h = Math.imul(seed * 64 + k, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca77); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae3d); return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32; };
  const S = new Sim({ half: 6000, difficulty: LEVELS[Math.floor(n / 3) % 3], seed, human, seats, formations: side ? [FORMS[Math.floor(n / 2) % 3], FORMS[n % 3]] : [FORMS[n % 3], FORMS[Math.floor(n / 2) % 3]] }, [0.8, 0.8]), [u, z] = place === 'wing' ? [22 + 12 * r(1), (17 + 11 * r(2)) * w] : [38 + 9 * r(1), (16 + 12 * r(2)) * w], x = u * d, far = (p: Pl) => hyp(p.x - x, p.z - z);
  S.dir = side ? [-d as 1 | -1, d] : [d, -d as 1 | -1]; S.set = null; S.setPhase('play'); S.now = 20; for (const p of S.ps) { S.resetPl(p); const [a, b] = S.anchor(p, x, z, p.team === side); p.x = a; p.z = b; p.face = (Math.PI / 2) * S.dir[p.team]; p.think = r(p.id + 47) * 0.2; }
  const me = S.mates(side).filter((p) => p.idx && p.role !== 'FW' && p.post !== 'cb').sort((a, b) => far(a) - far(b))[0]; Object.assign(me, { x, z }); if (human) S.people.all[seats.indexOf(side)].man = me; S.putBall(x, z); S.gain(me); S.had = side; S.wonAt = S.now - 6; allow(false); assign(S, side);
  for (const p of S.mates(side)) { const s = S.slot[p.id]; if (p !== me && s) { p.x = s.x + (r(p.id + 3) - 0.5) * 2; p.z = s.z + (r(p.id + 25) - 0.5) * 2; } S.plan[p.id].x = p.x; S.plan[p.id].z = p.z; }
  const men = S.mates(foe).filter((p) => p.idx), put = (X: number, Z: number) => { const f = men.sort((a, b) => hyp(a.x - X, a.z - Z) - hyp(b.x - X, b.z - Z)).shift(); if (f) { f.x = X; f.z = Z; } }, a = (r(80) - 0.5) * 2.4, X = x + Math.cos(a) * 1.7 * d, Z = z - Math.abs(Math.sin(a)) * 1.7 * w; put(X, Z);
  for (const q of S.mates(side).filter((p) => p !== me && p.idx && S.slot[p.id]?.k !== 'box' && far(p) > 5).sort((p, q) => far(p) - far(q)).slice(0, 3)) { const k = 0.5 + 0.25 * r(q.id + 90); put(x + (q.x - x) * k + r(q.id + 120) - 0.5, z + (q.z - z) * k + r(q.id + 150) - 0.5); }
  me.face = Math.atan2(x - X, z - Z); for (const p of S.mates(side)) if (p.idx && S.rules.beyond(p)) p.x = d * (S.rules.line(side) - 0.5); S.putBall(x + 0.5 * Math.sin(me.face), z + 0.5 * Math.cos(me.face)); S.gain(me); me.ownT = 0.3; const I = seats.map(() => newInput()); return { S, me, d, w, side, I, hand: I[Math.max(0, seats.indexOf(side))] };
}
/** In midfield, near the offside line: the only one of his own who is near stands a step beyond it and is on his way back, a rival between the two of them */
function caught(n: number, side: Side): Start {
  const s = stage('wing', n, side, [0, 1]), { S, me, d, w } = s, foe = 1 - side, line = 16.3, x = (13.2 + (n % 4) * 0.3) * d, z = (n % 3) * 3 * w, q = S.mates(side).find((p) => p.post === 'st')!, lie = (p: Pl, u: number, v: number) => { p.x = u * d; p.z = v; p.vx = p.vz = 0; S.slot[p.id] = null; Object.assign(S.plan[p.id], { x: p.x, z: p.z, run: false }); };
  S.mates(side).filter((p) => p.idx && p !== me && p !== q).forEach((p, i) => lie(p, -14 - i, (i % 2 ? -1 : 1) * 2.5 * i)); S.mates(foe).filter((p) => p.idx).forEach((p, i) => lie(p, i < 2 ? line : i === 2 ? 0 : 15 - i * 3, i === 0 ? z - 15 * w : i === 1 ? z + 21 * w : z - (18 - i) * w)); lie(q, line + 0.35 + 0.1 * (n % 5), z + (6.5 + (n % 3)) * w); q.vx = -1.8 * d;
  const [a, b] = S.mates(foe).filter((p) => p.idx).slice(2, 4); a.x = x + 1.2 * d; a.z = z - 1.2 * w; b.x = (x + q.x) / 2; b.z = (z + q.z) / 2; Object.assign(me, { x, z, vx: 0, vz: 0, face: Math.atan2(-d, w) }); S.putBall(x - 0.35 * d, z + 0.35 * w); S.gain(me); me.ownT = 0.3; return s;
}
interface Way { q: Pl; keys: [number, number]; m: number; /** near, and beside or behind him: the ball back */ back: boolean }
/** everybody S and an arrow find along the grass, onside, with time in hand and some grass around him when it gets there */
function ways(S: Sim, me: Pl): Way[] {
  const out: Way[] = [], b = S.ball, foe = 1 - me.team; for (const q of S.mates(me.team)) {
    const D = hyp(q.x - me.x, q.z - me.z), a = Math.atan2(q.x - me.x, q.z - me.z), off = Math.abs(wrap(a - me.face)); if (q === me || !q.idx || q.state !== 'move' || D < 4 || D > 24 || S.rules.beyond(q)) continue; const c = course(S, me, q, 'pass', TAP), m = c.m - (off > Math.PI - HEEL.CONE && D < HEEL.FAR ? 0 : Math.max(0, off - 1.5) / BODY.SPIN); if (c.air || m < 0.15 || S.space(c.x, c.z, foe) < 2.2 || aisle(S, b.x, b.z, c.x, c.z, foe) < 1.5) continue;
    const k = Math.round(a / (Math.PI / 4)) * (Math.PI / 4), keys: [number, number] = [Math.sin(k), Math.cos(k)]; if (receiver(S, me, ...keys, 'pass', TAP) === q) out.push({ q, keys, m, back: D < 15 && (q.x - me.x) * S.dir[me.team] < 0.6 * D });
  } return out.sort((a, b) => b.m - a.m);
}
const out = (S: Sim, t: number) => S.mates(t).filter((p) => aids(S.slot[p.id])), jobs = (S: Sim, t: number, k: string) => S.mates(t).filter((p) => S.slot[p.id]?.k === k).length;
const press = (B: Btn, down: boolean) => { B.pressed = down && !B.down; B.released = !down && B.down; B.down = down; B.t = down ? B.t + DT : 0; };

/** what is on while nobody tackles him */
interface Look { any: number; back: number; looks: number; began: boolean; beyond: number; two: boolean; wrong: string[]; posts: number; edge: number; end: string }
function look(s0: Start, on: boolean, push = 0): Look {
  allow(on); const { S, me, d, side } = s0, foe = 1 - side, L: Look = { any: 0, back: 0, looks: 0, began: false, beyond: 0, two: false, wrong: [], posts: 0, edge: 0, end: '' }; let was: Pl | null = null;
  for (let i = 0; i < HELD && S.phase === 'play' && S.ball.owner === me; i++) {
    for (const f of S.mates(foe)) { f.cool = 9; if (push && f.idx && i > 24 && f.x * d > S.ball.x * d && f.x * d < 46) f.x -= push * DT * d; } const kind = new Map(S.mates(side).map((p) => [p, S.slot[p.id]?.k])), stood = new Map(S.mates(side).map((p) => [p, S.rules.beyond(p)])); S.step(DT, s0.I); S.events.length = 0; if (S.ball.owner !== me) break;
    const A = out(S, side), p = A[0]; if (A.length > 1) L.two = true; if (p && p !== was) { L.began = true; const k = kind.get(p); if (k === 'box' || k === 'edge' || k === 'rest' || k === 'last' || S.who(p)) L.wrong.push(`${p.post} ${k}`); if (stood.get(p)) L.wrong.push(`${p.post} from beyond the line`); } was = p ?? null; if (p && S.rules.beyond(p)) L.beyond++;
    if (i % EVERY || i / EVERY < COUNT[0] || i / EVERY > COUNT[1]) continue; const W = ways(S, me); L.looks++; L.any += +(W.length > 0); L.back += +W.some((q) => q.back); L.posts += jobs(S, side, 'box'); L.edge += +W.some((q) => S.slot[q.q.id]?.k === 'edge');
  } L.end = S.ps.map((p) => [p.x, p.z]).concat([[S.ball.x, S.ball.z, S.rng.s]]).join(); return L;
}
/** with tackles, and he presses S. `kept` = his side has it a second after it has arrived, `shot` = they have had one within five seconds of losing it */
function play(s0: Start, on: boolean) {
  allow(on); const { S, me, side, hand } = s0, R = { pressed: false, got: false, kept: false, off: false, back: false, wait: 0, shot: false }; let at = -1, twice: Pl | null = null, got = -1, since = 0;
  for (let i = 0; i < 480; i++) {
    if (at < 0 && S.ball.owner === me && i >= 12 && i % EVERY === 0) { const W = ways(S, me), s = W.find((q) => q.back) ?? W[0]; if (s && s.q === twice) { at = i; R.pressed = true; R.back = s.back; [hand.mx, hand.mz] = s.keys; } twice = s?.q ?? null; } if (at < 0) R.wait = (i + 1) * DT;
    press(hand.pass, at >= 0 && i < at + HOLD); S.step(DT, s0.I); for (const e of S.events.splice(0)) { if (e.e === 'offside' && e.team === side) R.off = true; if (e.e === 'kick' && e.kind === 'shot' && e.p.team !== side) R.shot = true; }
    const o = S.ball.owner; if (got < 0 && at >= 0 && o && o !== me && o.team === side) { got = i; R.got = true; hand.mx = hand.mz = 0; } if (got >= 0 && i === got + 60) R.kept = S.phase === 'play' && o?.team !== 1 - side; if (o?.team === 1 - side) { if (++since > 300) break; } if (S.phase !== 'play' || (got >= 0 && i > got + 60 && o?.team === side) || (at < 0 && i > 210)) break;
  } return R;
}

// ------------------------------------------------------------------
const N = [...Array(MOMENTS).keys()], pc = (x: number) => x.toFixed(2), two = (a: number, b: number) => `${pc(a)} -> ${pc(b)}`; interface Pair { n: number; place: Place; side: Side; d: number; was: Look; is: Look; P0: ReturnType<typeof play>; P1: ReturnType<typeof play> }
const pairs: Pair[] = PLACES.flatMap((place) => N.flatMap((n) => ([0, 1] as Side[]).map((side) => { const s = () => stage(place, n, side, [0, 1]); return { n, place, side, d: n % 2 ? 1 : -1, was: look(s(), false), is: look(s(), true), P0: play(s(), false), P1: play(s(), true) }; })));
const rate = (L: Pair[], k: 'any' | 'back' | 'posts' | 'edge', of: 'was' | 'is') => L.reduce((a, p) => a + p[of][k], 0) / Math.max(1, L.reduce((a, p) => a + p[of].looks, 0)), gain = (L: Pair[], k: 'any' | 'back') => two(rate(L, k, 'was'), rate(L, k, 'is')), more = (L: Pair[]) => rate(L, 'back', 'is') > rate(L, 'back', 'was'), share = (L: Pair[], f: (p: Pair) => boolean) => L.filter(f).length / (L.length || 1);
const ran = pairs.filter((p) => p.is.began), diff = ran.map((p) => (p.is.back - p.was.back) / Math.max(1, p.is.looks)), up = diff.reduce((a, b) => a + b, 0) / (diff.length || 1), sure = Math.sqrt(diff.reduce((a, b) => a + (b - up) ** 2, 0) / Math.max(1, diff.length * (diff.length - 1)));
console.log(`1. PRESSED ON THE WING NEAR THEIR GOAL: ${pairs.length} moments, somebody steps out in ${ran.length}`);
for (const place of PLACES) { const L = pairs.filter((p) => p.place === place); console.log(`         ${place.padEnd(8)} a short ball back is on ${gain(L, 'back')}, any pass along the grass ${gain(L, 'any')}; where somebody steps out ${gain(L.filter((p) => p.is.began), 'back')} (${L.filter((p) => p.is.began).length})`); }
check('where somebody steps out the ball back is missing a third less often', 1 - rate(ran, 'back', 'is') <= (1 - rate(ran, 'back', 'was')) * (2 / 3), gain(ran, 'back')); check('  and that is no accident: more than two standard errors', up > 2 * sure, `${up.toFixed(3)} +- ${sure.toFixed(3)}`);
check('in both places', PLACES.every((k) => more(ran.filter((p) => p.place === k))), PLACES.map((k) => gain(ran.filter((p) => p.place === k), 'back')).join('   ')); check('to the left and to the right', [-1, 1].every((d) => more(ran.filter((p) => p.d === d))), [-1, 1].map((d) => gain(ran.filter((p) => p.d === d), 'back')).join('   '));
check('for both seats', [0, 1].every((s) => more(ran.filter((p) => p.side === s))), [0, 1].map((s) => gain(ran.filter((p) => p.side === s), 'back')).join('   ')); check('in all three formations', [0, 1, 2].every((f) => more(ran.filter((p) => p.n % 3 === f))), [0, 1, 2].map((f) => `${gain(ran.filter((p) => p.n % 3 === f), 'back')} (${ran.filter((p) => p.n % 3 === f).length})`).join('   '));
const S0 = (f: (r: ReturnType<typeof play>) => boolean) => two(share(ran, (p) => f(p.P0)), share(ran, (p) => f(p.P1))), least = (f: (r: ReturnType<typeof play>) => boolean) => share(ran, (p) => f(p.P1)) >= share(ran, (p) => f(p.P0));
check('S really pressed gets there and is kept at least as often', least((r) => r.got) && least((r) => r.kept), `got ${S0((r) => r.got)}, kept ${S0((r) => r.kept)}, as a ball back ${S0((r) => r.pressed && r.back)}, seen after ${two(...([ran.reduce((a, p) => a + p.P0.wait, 0), ran.reduce((a, p) => a + p.P1.wait, 0)].map((x) => x / (ran.length || 1)) as [number, number]))} s`);
check('no more offsides and no more shots against', !pairs.some((p) => p.P1.off && !p.P0.off) && pairs.filter((p) => p.P1.shot).length <= pairs.filter((p) => p.P0.shot).length, `${pairs.filter((p) => p.P0.off).length} -> ${pairs.filter((p) => p.P1.off).length} whistles, ${pairs.filter((p) => p.P0.shot).length} -> ${pairs.filter((p) => p.P1.shot).length} shots`);

console.log('2. THE OFFSIDE LINE');
check('nobody who has stepped out is beyond it', !pairs.some((p) => p.is.beyond), `${pairs.filter((p) => p.is.beyond).length} of ${ran.length}`);
const pushed = PLACES.flatMap((place) => N.map((n) => look(stage(place, n), true, 2.5))), went = pushed.filter((L) => L.began); check('nor while they push up at 2.5 m/s', went.length > 0 && !went.some((L) => L.beyond), `${went.filter((L) => L.beyond).length} of ${went.length}`);

const scenes = N.slice(0, 24).flatMap((n) => [0, 1].map((side) => () => caught(n, side as Side))), { SHY } = OUTLET, back = scenes.map((s) => look(s(), true)); OUTLET.SHY = -99; const old = scenes.map((s) => look(s(), true)); OUTLET.SHY = SHY; const bad = (L: Look) => L.beyond > 0 || L.wrong.some((w) => w.includes('beyond'));
check('a man who stands beyond it is left out, and without that rule he is not', !back.some(bad) && old.some(bad), `${old.filter(bad).length} -> ${back.filter(bad).length} of ${scenes.length}`);

console.log('3. WHAT MAY NOT CHANGE');
const wrong = [...pairs.map((p) => p.is), ...pushed].flatMap((L) => L.wrong); check('one at a time, none from goal, the edge, the back line or beyond the line, none a person plays', !wrong.length && !pairs.some((p) => p.is.two), wrong.slice(0, 3).join(', ') || `${ran.length} moments`);
check('as many men in front of goal, the edge of the area as free as before', rate(ran, 'posts', 'is') > rate(ran, 'posts', 'was') - 0.1 && rate(ran, 'edge', 'is') > rate(ran, 'edge', 'was') - 0.05, `${two(rate(ran, 'posts', 'was'), rate(ran, 'posts', 'is'))} men, free ${two(rate(ran, 'edge', 'was'), rate(ran, 'edge', 'is'))}`);
const idle = pairs.filter((p) => !p.is.began); check('where nobody steps out the moment is the same down to the dice', idle.length > 0 && idle.every((p) => p.was.end === p.is.end), `${idle.length}`); check('a side of the computer: the same, and nobody', N.slice(0, 12).every((n) => { const [a, b] = [false, true].map((on) => look(stage('byline', n, 0, [0], false), on)); return !b.began && a.end === b.end; }), '12');
const first = pairs[0]; check('the same moment twice', !!first && look(stage(first.place, first.n, first.side, [0, 1]), true).end === first.is.end, ''); console.log(broken ? `\n${broken} limits broken` : '\nall limits hold'); process.exitCode = broken ? 1 : 0;
