// node tools/onetwo.ts [sahne|mac|hepsi] [hizli|genis] - the run after his own pass (src/game/onetwo.ts), the same game with it and with what was there before
// sahne: the pictures of tools/givego.ts, eleven against eleven all over the pitch and both ways up, 30 seeds for each or 60 with genis, every one of them played twice with the same luck and the same hand. What have the two passes won, does the arrow still decide,
//        which corridors does he take, who stays at home? Where has he set off another way than before, and what has that won? The same with two people against each other, on both sides, and with two on one side, where nobody touches the man the other one plays
// mac:   whole matches of somebody at the keyboard who looks for one-twos with real buttons, on all three levels, 6 on each or 135 with genis: how often, and what comes of it for both sides. And the computer against itself, which must not have changed by one step
// Before the pictures the small rules by themselves: who gets a tap when the arrow is on two men or on the grass in front of the runner, which way it takes to him when a rival is near (WALL in src/game/passing.ts), the bow round the man on the ball, and how a run is told from a push (`gauge`)
// "önce" is the run of then with the pass of then. BEFORE is frozen: it is what the game did next to a person, and there WALL.SHARED is as much as WALL.WORTH. What passing.ts has learned about the return later on is undone as well, see tools/returnrule.ts, or "önce" would get better with every change in there.
// Nothing in the game knows about this test. The same numbers every time; the exit code is 1 when a limit is broken.
import { registerHooks } from 'node:module';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { F } from '../src/game/field.ts';
import type { Sim as Match } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';
import { changed, undo } from './returnrule.ts';

/** src/game/onetwo.ts as it would have looked before: onward() for a person and the end of goesOn() in runs.ts, word for word */
const BEFORE = `
import { clamp, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import { hypot } from './metric.ts';
import { aisle, free, inside } from './runs.ts';
export const ON = { TIME: 2.5, WORTH: 0.5, SPARE: 0.1, WING: 9, OUT: 0.1, SIDE: 6, NEAR: 8, FAR: 0.12 };
function room(S, q, bx, bz, x, z) {
  const foe = 1 - q.team, me = S.eta(q, x, z, 0.4), them = Math.min(9, S.soonest(foe, x, z, 0.5) + 0.2);
  const g = S.ground(bx, bz, x, z, 8), win = them - Math.max(me, g.t); return win < -0.5 ? win : Math.min(win, S.cut(bx, bz, x, z, g.v, foe) + 0.1, 0.8);
}
export function setsOff(S, p, o, x, z, line, at = null) {
  const d = S.dir[p.team], foe = 1 - p.team, out = smooth(18, 32, p.x * d), up = hypot(x - S.ball.x, z - S.ball.z) / 14 + 0.4, open = (X, Z) => Math.min(aisle(S, x, z, X, Z, foe), 3) * 0.07 + Math.min(S.space(X, Z, foe), 5) * 0.04, side = Math.abs(p.z) > ON.WING ? ON.OUT : 0; let best = null, bs = ON.WORTH;
  for (const l of [5.5, 8, 11, 14, 17]) for (const a of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) {
    const X = Math.min(p.x * d + Math.cos(a) * l, line - 0.4, F.HX - 4) * d, Z = p.z + Math.sin(a) * l, D = hypot(X - x, Z - z); if (!inside(X, Z) || (X - p.x) * d < 3 || D < 5.5 || D > 24 || !free(S, p, X, Z, o, 5)) continue;
    const k = Math.min(1, up / (S.eta(p, X, Z) + 0.01)), mx = lerp(p.x, X, k), mz = lerp(p.z, Z, k), cut = S.cut(x, z, mx, mz, S.ground(x, z, mx, mz).v, foe); if (cut < ON.SPARE) continue;
    const far = Math.max(0, hypot(mx - x, mz - z) - ON.NEAR) * ON.FAR;
    const v = Math.min(room(S, p, x, z, X, Z), 0.5) + open(X, Z) + open(mx, mz) + clamp(cut, -0.2, 0.3) * 0.8 + clamp((X - x) * d, -6, 10) * 0.04 - Math.abs(Z) * 0.01 * out + clamp(Math.abs(Z) - Math.abs(p.z), -ON.SIDE, ON.SIDE) * side - far - (at ? Math.min(hypot(X - at.x, Z - at.z), 5) * 0.04 : 0); if (v > bs) { bs = v; best = { p, x: X, z: Z, v }; }
  }
  return best;
}
export function keepsOn(S, p, s, r, o, x, z) {
  const l = hypot(s.x - p.x, s.z - p.z), foe = 1 - p.team; if (!o || o !== r.by) return l > 1.2; const open = S.space(s.x, s.z, foe) > 2.4 && aisle(S, x, z, s.x, s.z, foe) > 1.7; if (open && l > 3) return true;
  const m = setsOff(S, p, o, x, z, S.rules.line(p.team), l > 3 ? s : null); if (!m) return open || l > 1.2; s.x = m.x; s.z = m.z; return true;
}
`;

const DT = 1 / 60, TAP = 5, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** back = to the man who has passed: first time, after a look, after a long one, with the arrow on the grass in front of him, into the space with W; other = to somebody else on purpose; idle = the arrow is on him, but no button is pressed */
type How = 'first' | 'look' | 'late' | 'ahead' | 'through' | 'other' | 'idle';
/** alone = one person against the computer, duel = two against each other, pair = two on the same side */
interface Scene { how: How; seed: number; d: 1 | -1; u: number; w: number; side: 0 | 1; who: 'alone' | 'duel' | 'pair' }
/** where he sets off to, as seen when he starts: up the outside of the wing, to the side of the ball, to the other side of it, straight on */
type Lane = 'dış' | 'topa doğru' | 'topun tersine' | 'düz';
interface Deed {
  /** every step up to the first pass, and every step of it all: the same number = the same game */ root: number; print: number;
  /** the first pass has reached the man it was meant for: from here on the one-two counts */ asked: boolean; /** he was on his way forward then, and the pass to him was open */ runs: boolean; open: boolean;
  /** the second pass left for the man the arrow was on; he has it; and his side still has it a second later */ right: boolean; got: boolean; kept: boolean; offside: boolean; /** somebody has played it without a button */ auto: boolean;
  /** metres from where he passed to where he has it again, nothing when he does not get it; rivals who were in front of him and are behind him now */ net: number; beat: number;
  /** m/s 0.8 s after his pass, or when it was over before that, and the most he has run by himself as a share of what his legs give */ speed: number; pace: number; /** what a push has made of that, see `gauge` */ flung: number; back: number; calm: number; /** he came nearer than 3 m to the man on the ball before the second pass */ bump: boolean; /** half a second and more after his pass he only stands there when it is asked for, although he had set off */ still: boolean;
  /** his run: where to, or why there is none, and the place itself: metres up the pitch from him, and across it */ lane: Lane | null; why: string; to: [number, number] | null; /** centre-backs on such a run, men behind the ball when it is asked for, and somebody else is off to the same place */ cb: number; behind: number; same: boolean; /** the game has sent off a man whom a person plays */ touched: boolean;
}
interface Game { level: number; seed: number; rival: number; /** the computer against itself */ cpu: boolean }
type Row = Record<string, number>;
/** `tap` = who gets it, `ways` = in how many pictures with a rival near it the return takes another way than the plain one, `over` = metres the end of the run moves across the pitch */
interface Rules { tap: Record<'two' | 'near' | 'one' | 'grass', string>; ways: number; over: Record<'left' | 'right' | 'aside' | 'shut' | 'line', number> }
type Job = { scenes: Scene[] } | { game: Game } | { rules: 1 | -1 };

/** as a share of what his legs give: nobody is as fast as this by himself. So many seconds after a push he is below it again. And nobody gets at him from further away, metres: a boot that slides in reaches furthest */
const TOP = 1.03, BACK = 0.5, TOUCH = 1.6;
/** One step of a man, speeds as a share of what his legs give: before his own step, after it, and when everybody has moved. `lean` = what the shoulder at his side adds to his way, `push` = somebody has changed his speed, `stands` = his boots are on the grass */
interface Stride { from: number; legs: number; end: number; lean: number; push: boolean; stands: boolean }
/** A body or a shoulder that runs into a man can make him faster than his legs are, and they only brake him when his boots grip again. That is no run, so the two are kept apart. `pace` = the most he has run by himself; whatever his own legs add counts there, pushed or not.
 *  `flung` = the most while a push still carries him, 0 = none has made him that fast, `back` = the longest that has lasted after the last push, seconds, `calm` = how often he was seen to be below TOP again. `counts` = this step is looked at: a push is remembered all the same */
function gauge() {
  const G = { pace: 0, flung: 0, back: 0, calm: 0 }; let since = -1 /* seconds since the last push, -1 = there is nothing left of one */, high = false;
  return { G, step(s: Stride, counts: boolean) {
    const v = s.end - s.lean, over = v >= TOP; if (s.push) since = 0; else if (!over) since = s.lean > 0 ? 0 : -1; else if (since >= 0 && counts && s.stands) since += DT; if (!counts) return;
    if (s.legs > s.from) G.pace = Math.max(G.pace, s.legs - s.lean);
    if (over && since >= 0) { G.flung = Math.max(G.flung, s.end); G.back = Math.max(G.back, since); high = true; } else { G.pace = Math.max(G.pace, v); if (high) G.calm++; high = false; }
  } };
}

if (!isMainThread) {
  const { old } = workerData as { old: boolean }; if (old) registerHooks({ load: (url, c, next) => (url.endsWith('/src/game/onetwo.ts') ? { ...next(url, c), source: BEFORE } : next(url, c)) });
  const { Sim } = await import('../src/game/sim.ts'), { aisle, bound } = await import('../src/game/runs.ts'), { course, PASS, receiver, WALL } = await import('../src/game/passing.ts'), { keepsOn } = await import('../src/game/onetwo.ts');
  if (old) { if (!changed(WALL)) throw new Error('WALL in src/game/passing.ts is not what tools/returnrule.ts undoes any more: "önce" would not be the game of then'); undo(WALL); WALL.SHARED = WALL.WORTH; }
  const mix = (h: number, s: Match) => Math.imul(h ^ s.rng.s ^ Math.round(s.ball.x * 1e4) ^ Math.imul(Math.round(s.ball.z * 1e4), 31), 0x01000193);
  const dist = (p: Pl, q: Pl) => hyp(q.x - p.x, q.z - p.z), way = (p: Pl, q: Pl, s = 0) => Math.atan2(q.z + q.vz * s - p.z, q.x + q.vx * s - p.x), key = (a: number) => (Math.round(a / (Math.PI / 4)) * Math.PI) / 4;
  const press = (I: Input, k: BtnName | '') => { for (const b of BTNS) { const q = I[b], on = b === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : 0; q.down = on; } };
  const point = (I: Input, a: number | null) => { const c = (x: number) => (a === null || Math.abs(x) < 1e-9 ? 0 : x); I.mx = c(Math.cos(key(a ?? 0))); I.mz = c(Math.sin(key(a ?? 0))); };
  /** the rivals he still has in front of him */
  const ahead = (S: Match, p: Pl) => S.mates(1 - p.team).filter((f) => f.idx && (f.x - p.x) * S.dir[p.team] > 0.5 && Math.abs(f.z - p.z) < 10), beaten = (S: Match, p: Pl, L: Pl[]) => L.filter((f) => (p.x - f.x) * S.dir[p.team] > 0.5).length;

  // ------------------------------------------------------------------ one picture, as in tools/givego.ts
  /** seconds he has the ball before he presses, and seconds the arrow is in front of the runner */
  const WAIT: Record<How, number> = { first: 0, look: 0.2, late: 0.6, ahead: 0.2, through: 0.2, other: 0.2, idle: 0 }, LEAD = 0.8;
  function field(c: Scene): Match {
    const S = new Sim({ half: 6000, difficulty: [0.45, 0.76, 0.95][c.seed % 3], seed: c.seed, human: true, style: STYLES[c.seed % 5], seats: c.who === 'alone' ? [0] : c.who === 'duel' ? [0, 1] : [0, 0] }, [0.8, 0.8]), x = c.u * c.d, z = c.w * c.d, back = -c.d as 1 | -1; S.dir = c.side ? [back, c.d] : [c.d, back]; S.set = null; S.setPhase('play'); S.sinceKick = 9;
    for (const p of S.ps) { const own = p.team === c.side; S.resetTo(p); [p.x, p.z] = S.anchor(p, x, z, own); const X = p.x - x, Z = p.z - z, l = hyp(X, Z) || 1; if (!own && p.idx && l < 6) { p.x = x + (X / l) * 6; p.z = z + (Z / l) * 6; } p.face = Math.atan2(x - p.x, z - p.z); S.plan[p.id].x = p.x; S.plan[p.id].z = p.z; }
    const a = S.nearest(c.side, x, z, 1); Object.assign(a, { x: x - c.d * 0.5, z, face: (c.d * Math.PI) / 2 }); S.putBall(x, z); S.ball.lastTeam = c.side; S.people.give(S.people.of(c.side)[0], a); S.gain(a, true); S.events.length = 0; return S;
  }
  /** somebody he would play it to as things look from the stands: on the arrow, in the open, onside. The one furthest up */
  function free(S: Match, p: Pl, not: Pl | null = null): Pl | null {
    const d = S.dir[p.team], foe = 1 - p.team, men = S.mates(p.team).filter((q) => q !== p && q !== not && q.idx && q.state === 'move' && !S.rules.beyond(q) && dist(p, q) > 5 && dist(p, q) < 16 && Math.abs(wrap(way(p, q) - key(way(p, q)))) < 0.3 && S.space(q.x, q.z, foe) > 2 && aisle(S, S.ball.x, S.ball.z, q.x, q.z, foe) > 1.5);
    const alone = men.filter((q) => S.mates(p.team).every((o) => o === q || o === p || dist(p, o) > dist(p, q) * 1.6 || Math.abs(wrap(way(p, o) - key(way(p, q)))) > 0.6)); return alone.sort((q, o) => (o.x - q.x) * d)[0] ?? null;
  }
  const open = (S: Match, o: Pl, q: Pl) => { const r = S.route(o, q); return !S.rules.beyond(q) && !r.air && r.m >= 0.1; };
  /** His own step and what the others do to him in the same one. `move` in sim.ts is all his legs do; when his speed is another one outside of it and somebody is near enough, that one has pushed him. With nobody there it is no push, and then it counts as his own. To be asked once after every step */
  function strides(S: Match, p: Pl): () => Stride {
    const X = S as unknown as { move(q: Pl, dt: number): void }, legs = X.move, share = (x: number, z: number) => hyp(x, z) / (8.6 * p.speed); let x = p.vx, z = p.vz, x0 = x, z0 = z, x1 = x, z1 = z, lean = 0;
    X.move = (q, dt) => { if (q === p) { x0 = p.vx; z0 = p.vz; lean = share(p.rub.px, p.rub.pz); } legs.call(S, q, dt); if (q === p) { x1 = p.vx; z1 = p.vz; } };
    return () => { const other = x0 !== x || z0 !== z || x1 !== p.vx || z1 !== p.vz; x = p.vx; z = p.vz; return { from: share(x0, z0), legs: share(x1, z1), end: share(x, z), lean, push: other && S.ps.some((q) => q !== p && !q.off && dist(p, q) < TOUCH), stands: !p.leap }; };
  }
  function play(c: Scene): Deed | null {
    const S = field(c), team = S.people.of(c.side), C = team[0], seat = S.people.all.indexOf(C), I = S.people.all.map(() => newInput()), a = C.man, d = c.d, up = d > 0 ? 0 : Math.PI, watch = strides(S, a), meter = gauge(); let gone = -1, print = 1, played: Pl[] = [], stride = watch();
    const go = (angle: number | null, k: BtnName | '' = '') => { const by = gone >= 0 && c.who === 'pair' ? S.people.all.indexOf(team[1]) : seat; I.forEach((J, i) => { point(J, i === by ? angle : null); press(J, i === by ? k : ''); }); S.events.length = 0; played = S.people.all.map((q) => q.man); S.step(DT, I.length > 1 ? I : I[0]); stride = watch(); print = mix(print, S); };
    let b: Pl | null = null; for (let i = 0; i < 120 && S.ball.owner === a && !b; i++) { go(i < 24 ? null : up); if (i >= 24 && i % 6 === 0) b = free(S, a); } if (!b || S.ball.owner !== a) return null;
    const D: Deed = { root: 0, print: 0, asked: false, runs: false, open: false, right: false, got: false, kept: false, offside: false, auto: false, net: 0, beat: 0, speed: 0, pace: 0, flung: 0, back: 0, calm: 0, bump: false, still: false, lane: null, why: '', to: null, cb: 0, behind: 0, same: false, touched: false };
    let x0 = 0, held = 0, to: Pl = a, sent = false, foes: Pl[] = []; const k: BtnName | '' = c.how === 'idle' ? '' : c.how === 'through' ? 'through' : 'pass', lead = c.how === 'ahead' ? LEAD : 0;
    for (let i = 0; i < 300; i++) {
      const near = S.ball.owner === b ? b.ownT >= WAIT[c.how] : c.how === 'first' && gone >= 0 && S.ball.target === b && hyp(S.ball.x - b.x, S.ball.z - b.z) < 3;
      if (gone < 0) go(way(a, b), i < TAP ? 'pass' : ''); else if (sent) go(up); else if (!D.asked && !near) go(way(b, a, lead));
      else {
        if (!D.asked) {
          const q = c.how === 'other' ? free(S, b, a) : a; if (!q || (lead && key(way(b, a, lead)) === key(way(b, a)))) return null; /* the same arrow: nothing to see */ to = q; D.asked = true; D.runs = a.vx * d > 3; D.open = open(S, b, a); D.still = D.lane !== null && i > gone + 30 && hyp(a.vx, a.vz) < 2;
          const own = S.mates(c.side).filter((m) => m.idx && m !== a && m !== b), at = bound(S, a); D.behind = own.filter((m) => m.x * d < b!.x * d - 5).length; D.same = own.some((m) => { const s = bound(S, m); return hyp(s.x - at.x, s.z - at.z) < 4; });
        }
        go(way(b, to, lead), held++ < TAP ? k : '');
      }
      for (const e of S.events) {
        if (e.e === 'offside' && e.team === c.side) D.offside = true; if (e.e !== 'kick') continue;
        if (e.p === a && gone < 0) { gone = i; x0 = a.x; D.root = print; foes = ahead(S, a); } else if (e.p === b && D.asked && !sent) { sent = true; D.auto = c.how === 'idle'; D.right = S.ball.target === to; }
      }
      const h = S.ball.owner; for (const p of S.mates(c.side)) { const s = S.slot[p.id], r = s?.run; if (r?.way !== 'on') continue; if (r.at === S.now && S.who(p) && played.includes(p) /* before this step and after it: the return only hands him over */) D.touched = true; if (r.at === S.now && p.post === 'cb') D.cb++;
        if (p === a && !D.lane && gone >= 0) { const X = (s.x - a.x) * d, Z = s.z - a.z, side = Z * Math.sign(b.z - a.z); D.to = [X, s.z * d]; D.lane = Math.abs(Z) < 0.2 * Math.max(X, 1) ? 'düz' : Math.abs(a.z) > 9 && Z * a.z > 0 ? 'dış' : side > 0 ? 'topa doğru' : 'topun tersine'; } }
      if (gone >= 0) {
        if (i <= gone + 48) D.speed = hyp(a.vx, a.vz); if (!sent && i > gone + 30 && dist(a, b) < 3) D.bump = true;
        meter.step(stride, a.state === 'move' && i > gone + 24);
      }
      if (gone < 0 && i > 60) return null; if (S.phase !== 'play' || h?.team === 1 - c.side || (gone >= 0 && !D.asked && h && h !== b && h !== a) || (c.how === 'idle' && (sent || b.ownT > 1.5))) break;
      if (sent && h) {
        D.got = h === to; if (D.got) { D.net = (h.x - x0) * d; D.beat = beaten(S, h, foes); for (let n = 0; n < 60 && S.phase === 'play'; n++) go(up); D.kept = S.phase === 'play' && (S.ball.owner ?? S.ball.target)?.team === c.side; } break;
      }
    }
    D.why = D.lane ? '' : a.post === 'cb' ? 'stoper' : 'yol yok'; D.print = print; Object.assign(D, meter.G); return gone < 0 ? null : D;
  }

  // ------------------------------------------------------------------ the rules by themselves
  /** A has played it to B and runs on, C is one more of theirs, everybody else is far away. Metres as seen by a side that attacks to the right */
  function rules(d: 1 | -1): Rules {
    const S = field({ how: 'look', seed: 300, d, u: 0, w: 0, side: 0, who: 'alone' }), B = S.people.of(0)[0].man, [A, C, ...rest] = S.mates(0).filter((p) => p.idx && p !== B), foes = S.mates(1); type At = [x: number, z: number, vx?: number, vz?: number];
    const put = (p: Pl, x: number, z: number, vx = 0, vz = 0) => { Object.assign(p, { state: 'move', x: x * d, z: z * d, vx: vx * d, vz: vz * d, face: (d * Math.PI) / 2 }); Object.assign(S.plan[p.id], { x: p.x, z: p.z }); };
    const set = (a: At, to: At, b: At, c: At, f?: At) => { rest.forEach((p, i) => put(p, -28 - i, 4 * i - 16)); foes.forEach((p, i) => put(p, p.idx ? 44 : 48, p.idx ? 5 * i - 25 : 0)); if (f) put(foes[1], ...f); put(A, ...a); put(B, ...b); put(C, ...c); S.putBall(B.x, B.z); S.slot.fill(null); const run = { way: 'on' as const, at: S.now, until: S.now + 2, by: B }, s = { x: to[0] * d, z: to[1] * d, k: '' as const, run }; S.slot[A.id] = s; return s; };
    const tap = (a: At, c: At, to: At = [a[0] + 9, a[1]]) => { set([a[0], a[1], a[2] ?? 7, a[3]], to, [0, 0], c); const q = receiver(S, B, d, 0, 'pass', 0.1); return q === A ? 'koşan' : q === C ? 'öteki' : 'başkası'; };
    /** one rival at a time on either side of the way to him: does the boot look for another one than the plain way? */
    const ways = () => [0.3, 0.5, 0.7].flatMap((k) => [-4, -3, -2, 2, 3, 4].map((w) => { set([8, -3, 7], [17, -3], [0, 0], [-10, 8], [17 * k, w - 3 * k]); const r = course(S, B, A, 'pass', 0.1, PASS.LIGHT), o = course(S, B, A, 'pass', 0.1, PASS.LIGHT, true); return hyp(r.x - o.x, r.z - o.z, r.v - o.v) > 1e-6; })).filter(Boolean).length;
    const over = (z: number, b: At, f?: At) => { const s = set([0, z, 7], [14, z], b, [-10, 8], f), was = s.z; keepsOn(S, A, s, s.run, B, B.x, B.z); return (s.z - was) * d; };
    return { tap: { two: tap([15, 1], [7, -1.5]), near: tap([6, 1], [13, -1]), one: tap([15, 1], [3, -9]), /* he crosses in front of B, a second later he is on the arrow; the other one stands just beside it */ grass: tap([14, -9.6, 4, 8], [8.73, 4.88], [18, -1.6]) }, ways: ways(), over: { left: over(0, [6, -3, -3, 3]), right: over(0, [6, 3, -3, -3]), aside: over(0, [6, -8]), shut: over(0, [6, -3, -3, 3], [14, 3]), line: over(29, [6, 26, -3, 3]) } };
  }

  // ------------------------------------------------------------------ whole matches
  /** how many ticks the button is down for a man D metres away, see tools/runs.ts */
  const long = (k: 'pass' | 'through', D: number) => { const [near, far] = PASS.REACH[k], share = Math.log(D / near) / Math.log(far / near); return share <= 0 ? TAP : Math.min(33, Math.round((PASS.TAP + share * (1 - PASS.TAP)) * 33)); };
  /** Somebody with eight arrows who looks up five times a second. With a rival in front of him he looks for somebody to play it off, puts the arrow on the man who has passed and gives it back if he is free by then; if he is not he goes on as if nothing had been. Where the game sends anybody he does not know */
  function hand(s: Match, I: Input, seed: number) {
    let r = seed * 7919 + 3, down: BtnName | '' = '', left = 0, next = 0, t = 0, n = 0, two: { a: Pl; b: Pl; until: number } | null = null; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    const me = { want: null as Pl | null, presses: 0, step() {
      const p = s.ctrl, b = s.ball, d = s.dir[0], gx = s.goalX(0), dg = hyp(gx - p.x, p.z), set = s.set?.taker === p && s.set.ready, own = b.owner === p;
      const steer = (x: number, z: number) => point(I, hyp(x, z) > 0.5 ? Math.atan2(z, x) : null), at = (q: Pl) => steer(q.x + q.vx * 0.3 - p.x, q.z + q.vz * 0.3 - p.z), hit = (k: BtnName, ticks: number) => { down = k; left = ticks; next = t + ticks + 14; };
      const give = (q: Pl) => { const k = (q.x - p.x) * d > 8 && q.vx * d > 5 ? 'through' : 'pass'; at(q); me.want = q; me.presses++; hit(k, long(k, dist(p, q))); };
      const sees = (q: Pl, far: number) => q !== p && !!q.idx && q.state === 'move' && !s.rules.beyond(q) && dist(p, q) > 4.5 && dist(p, q) < far && s.space(q.x, q.z, 1) > 2 && aisle(s, b.x, b.z, q.x, q.z, 1) > 1.5;
      if (t % 6 === 0 && (down === 'pass' || down === 'through') && me.want && (own || set)) at(me.want);
      if (t % 12 === 0 && !down) {
        const foes = s.mates(1).filter((q) => q.idx), near = s.space(p.x, p.z, 1); if (two && (s.now > two.until || (own && p !== two.b && p !== two.a))) two = null; I.sprint = own ? near > 3 || dg < 28 : true;
        if (own || set) {
          const f = [...foes].sort((q, o) => dist(p, q) - dist(p, o))[0]; let x = (gx - d * 5 - p.x) / dg, z = (-p.z / dg) * (dg < 28 ? 1 : 0.2); if (near < 4 && (f.x - p.x) * d > -0.5) z += (p.z > f.z ? 1 : -1) * 0.8; steer(x, z);
          const back = own && two?.b === p ? two.a : null, men = s.mates(0).filter((q) => sees(q, 26));
          if (t < next || (own && p.ownT < 0.15)) { if (back) at(back); /* he has to see it first */ }
          else if (own && dg < 20) { hit('shoot', 27 + (n++ % 3) * 2); steer(d * 0.4, n % 2 ? 1 : -1); }
          else if (back && sees(back, 20)) { give(back); two = null; } else if (back && p.ownT < 0.9 && near > 1.8) at(back);
          else {
            const wall = own && foes.some((q) => (q.x - p.x) * d > 0 && dist(p, q) < 9) ? men.filter((q) => dist(p, q) < 14 && (q.x - p.x) * d > -4).map((q) => ({ q, v: dist(p, q) + rnd() * 4 })).sort((q, o) => q.v - o.v)[0]?.q : undefined;
            if (wall) { give(wall); two = { a: p, b: wall, until: s.now + 4 }; } else if (men.length && (set || !p.idx || near < 3.2)) give(men.map((q) => ({ q, v: (q.x - p.x) * d * 0.07 + Math.min(s.space(q.x, q.z, 1), 5) * 0.3 + rnd() * 0.5 })).sort((q, o) => o.v - q.v)[0].q); else if (set || !p.idx) { me.want = null; hit('pass', TAP); }
          }
        } else if (two && b.target === p && two.b === p) at(two.a);
        else { const o = b.owner?.team === 1 ? 1.4 : 0, L = hyp(gx + b.x, b.z) || 1, x = b.x + b.vx * 0.3 - ((gx + b.x) / L) * o - p.x, z = b.z + b.vz * 0.3 - (b.z / L) * o - p.z; steer(x, z); if (o && t >= next && hyp(x, z) < 5) hit('tackle', 30); }
      }
      press(I, down); if (--left <= 0) down = ''; t++;
    } }; return me;
  }
  function match(g: Game): Row {
    const s = new Sim({ half: g.cpu ? 60 : 110, difficulty: g.level, seed: g.seed, human: !g.cpu, style: STYLES[g.rival] }, [0.8, 0.8]), I = newInput(), me = g.cpu ? null : hand(s, I, g.seed), R: Row = { basış: 0, meant: 0, right: 0, koşu: 0, stoper: 0, dönüş: 0, verkaç: 0, metre: 0, geçilen: 0, son30: 0, sonraŞut: 0, ofsayt: 0, print: 1 }; s.setPhase('kickoff');
    R.giriş = R.topla = 0; let P: { a: Pl; b: Pl; x: number; t: number; foes: Pl[]; back: boolean } | null = null, air: Pl | null = null, won = -99, high = false;
    for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) {
      me?.step(); s.step(DT, I); R.print = mix(R.print, s); const b = s.ball, o = b.owner, d = s.dir[0];
      for (const e of s.events.splice(0)) {
        if (e.e === 'offside' && !e.team) R.ofsayt++; if (e.e !== 'kick' || e.p.team) continue; if (e.kind !== 'pass' && e.kind !== 'through') { P = null; air = null; continue; }
        const to = b.target; if (me?.want) { R.meant++; if (to === me.want) R.right++; me.want = null; } air = e.p; if (P && !P.back && P.b === e.p && P.a === to && s.now - P.t < 4) { R.dönüş++; P.back = true; } else P = to && !to.team && to.idx ? { a: e.p, b: to, x: e.p.x, t: s.now, foes: ahead(s, e.p), back: false } : null;
      }
      for (const p of s.ps) { const r = s.slot[p.id]?.run; if (!p.team && r?.way === 'on' && r.at === s.now) { R.koşu++; if (p.post === 'cb') R.stoper++; } }
      if (b.shot && b.shot.t < DT * 1.5 && !b.shot.by.team && s.now - won < 8) R.sonraŞut++;
      // how often do they get into the last 30 m, and how long do they have the ball there? Fewer passes there may be fewer attacks, or shorter ones
      if (s.phase !== 'play' || o?.team) high = false; else if (o?.idx && o.x * d > F.HX - 30) { if (!high) R.giriş++; high = true; R.topla += DT; } else if (o && o.x * d < F.HX - 35) high = false;
      if (s.phase !== 'play') { P = null; air = null; } else if (o) {
        if (air && o !== air) { if (!o.team && o.idx && o.x * d > F.HX - 30) R.son30++; air = null; }
        if (P?.back && o === P.a) { R.verkaç++; R.metre += (o.x - P.x) * d; R.geçilen += beaten(s, o, P.foes); won = s.now; P = null; } else if (P && o !== P.a && o !== P.b) P = null;
      }
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    return { ...R, basış: me?.presses ?? 0, pas: s.stats.pass[0], isabet: s.stats.passOk[0], şut: s.stats.shots[0], rakipŞut: s.stats.shots[1], gol: s.score[0], rakipGol: s.score[1] };
  }
  parentPort!.on('message', (j: Job) => parentPort!.postMessage('scenes' in j ? j.scenes.map(play) : 'rules' in j ? rules(j.rules) : match(j.game)));
} else {
  const started = Date.now(), args = process.argv.slice(2), known = ['sahne', 'mac', 'hepsi', 'hizli', 'genis'], odd = args.filter((a) => !known.includes(a)), wide = args.includes('genis'), only = args.includes('sahne') ? 'sahne' : args.includes('mac') ? 'mac' : 'hepsi', broken: string[] = [];
  if (odd.length) { console.log(`bilinmeyen: ${odd.join(' ')}\nnode tools/onetwo.ts [sahne|mac|hepsi] [hizli|genis]`); process.exit(1); }
  const check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(what); console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(62)} ${value}`); };
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1), se = (v: number[]) => { const m = mean(v); return v.length < 2 ? 0 : Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1) / v.length); }, pc = (x: number) => `%${Math.round(100 * x)}`, sg = (x: number, n = 2) => (x < 0 ? '' : '+') + x.toFixed(n);
  /** every job to the next worker that has nothing to do. The long run gets more of them, as far as the machine has cores: what comes out does not depend on who has played it */
  const pool = async <R>(jobs: Job[], old: boolean) => {
    const out: R[] = Array(jobs.length); let n = 0; await Promise.all(Array.from({ length: Math.max(1, Math.min(wide ? 12 : 6, jobs.length, availableParallelism() - 2)) }, () => new Promise<void>((done, fail) => {
      const w = new Worker(new URL(import.meta.url), { workerData: { old } }); let i = 0; const go = () => { if (n >= jobs.length) { void w.terminate(); done(); } else w.postMessage(jobs[(i = n++)]); }; w.on('error', fail); w.on('message', (r: R) => { out[i] = r; go(); }); go();
    }))); return out;
  };
  /** how many standard errors a difference has to be to count: the short run only sees the big ones */
  const SURE = wide ? 2 : 1;

  if (only !== 'mac') {
    // ------------------------------------------------------------------ 0. the rules by themselves, both ways up
    const lone: Job[] = [{ rules: 1 }, { rules: -1 }], [had, has] = [await pool<Rules>(lone, true), await pool<Rules>(lone, false)], tap = (k: keyof Rules['tap'], a: string, b: string) => [had.every((r) => r.tap[k] === a) && has.every((r) => r.tap[k] === b), `${had.map((r) => r.tap[k]).join(', ')} > ${has.map((r) => r.tap[k]).join(', ')}`] as const;
    const over = (f: (o: Rules['over']) => boolean, ...K: (keyof Rules['over'])[]) => [has.every((r) => f(r.over)) && had.every((r) => K.every((k) => r.over[k] === 0)), K.map((k) => `${had.map((r) => r.over[k].toFixed(1)).join(', ')} > ${has.map((r) => r.over[k].toFixed(1)).join(', ')}`).join('; ') + ' m'] as const;
    console.log('0. KURALLAR TEK BAŞINA, sağa ve sola hücumda, önce > sonra'); check('ok iki kişinin üstünde: kısa pas uzaktaki koşana değil, yakındakine', ...tap('two', 'koşan', 'öteki')); check('koşan daha yakınsa yine ona', ...tap('near', 'koşan', 'koşan')); check('okta yalnız koşan varsa yine ona', ...tap('one', 'koşan', 'koşan'));
    // these two are not about the run: they say that "önce" passes as it did then, and "sonra" as the game does now
    check('ok koşanın önündeki çimde: önce yandakine, şimdi ona', ...tap('grass', 'öteki', 'koşan')); check('rakip yakınken dönüş pası: önce hep eski yol, şimdi açık yol da', had.every((r) => r.ways === 0) && has.every((r) => r.ways > 0), `${had.map((r) => r.ways).join(', ')} > ${has.map((r) => r.ways).join(', ')} / 18`);
    check('topu alan ona yürüyünce yanından yay çizer, iki yanda da', ...over((o) => o.left > 0.5 && o.left <= 3.01 && Math.abs(o.left + o.right) < 1e-6, 'left', 'right')); check('yolu zaten açıksa düz gider', ...over((o) => o.aside === 0, 'aside')); check('yanı kapalıysa yolunu bozmaz', ...over((o) => o.shut === 0, 'shut')); check('çizgide sahadan taşmaz', ...over((o) => o.line > 0 && 29 + o.line < F.HZ - 1.6, 'line'));
    // the gauge that tells a run from a push, on the collision of SHOVED as it was recorded and one step more: with the push, the same speeds without one, a push that never wears off, and legs that add to it. `at` = the step of the push
    const CRASH = [1, 1.141, 1.128, 1.113, 1.097, 1.081, 1.065, 1.048, 1.031, 1.014], felt = (v: number[], at: number) => { const m = gauge(); v.forEach((end, i) => { const from = v[i - 1] ?? end, push = i === at; m.step({ from, legs: push ? from : end, end, lean: 0, push, stands: true }, true); }); return m.G; };
    const pushed = felt(CRASH, 1), alone0 = felt(CRASH, -1), stuck = felt([1, ...Array<number>(40).fill(1.1)], 1), faster = felt([1, 1.1, 1.12], 1);
    check('hız ölçüsü: itilenin hızı koşusundan sayılmaz', pushed.pace < TOP && pushed.flung === 1.141 && pushed.calm === 1 && pushed.back > 0 && pushed.back <= BACK, `koşusu ${pushed.pace.toFixed(3)}, itilince ${pushed.flung.toFixed(3)}, ${pushed.back.toFixed(2)} sn`); check('hız ölçüsü: itme yoksa aynı hız hatadır', alone0.pace >= TOP && !alone0.flung, `koşusu ${alone0.pace.toFixed(3)}`);
    check('hız ölçüsü: itildikten sonra yavaşlamayan da hızlanan da hatadır', stuck.back > BACK && !stuck.calm && faster.pace >= TOP, `${stuck.back.toFixed(2)} sn, koşusu ${faster.pace.toFixed(3)}`); console.log();

    // ------------------------------------------------------------------ 1. the pictures
    const HOWS: How[] = ['first', 'look', 'late', 'ahead', 'through', 'other', 'idle'], NAME: Record<How, string> = { first: 'S, ilk dokunuşta S', look: 'S, bakıp S', late: 'S, 0,6 sn bakıp S', ahead: 'S, ok önündeki çimde S', through: 'S, bakıp W', other: 'S, ok başkasında S', idle: 'S, sonra tuş yok' };
    const all = (n: number, part: (seed: number, d: 1 | -1, u: number, w: number) => Scene) => Array.from({ length: n }, (_, i) => [-22, -8, 6, 18].flatMap((u) => [-20, -7, 7, 20].flatMap((w) => ([1, -1] as const).map((d) => part(300 + i * 16 + Math.round(u + w), d, u, w))))).flat();
    // 5 and 10 seeds were too few for the return first time, where one pass more or less decided. The seeds go on where those ended, and 15 in a row are every level against every style once in every place: whole rounds of them
    const ROUND = 15, N = (wide ? 4 : 2) * ROUND;
    const alone = HOWS.flatMap((how) => all(N, (seed, d, u, w) => ({ how, seed, d, u, w, side: 0, who: 'alone' }))), duel = ([0, 1] as const).flatMap((side) => all(N, (seed, d, u, w) => ({ how: 'look', seed, d, u, w, side, who: 'duel' }))), pair = all(4 /* these only have to be the same step by step */, (seed, d, u, w) => ({ how: 'look', seed, d, u, w, side: 0, who: 'pair' })), again = alone.filter((c) => c.how === 'look').slice(0, 24);
    const scenes = [...alone, ...duel, ...pair, ...again], jobs: Job[] = []; for (let i = 0; i < scenes.length; i += 8) jobs.push({ scenes: scenes.slice(i, i + 8) });
    const [was, is] = [(await pool<(Deed | null)[]>(jobs, true)).flat(), (await pool<(Deed | null)[]>(jobs, false)).flat()];
    interface Two { c: Scene; old: Deed; now: Deed } const twins = scenes.map((c, i) => ({ c, old: was[i], now: is[i] })), main = twins.slice(0, scenes.length - again.length), both = main.filter((t): t is Two => !!t.old && !!t.now), of = (who: Scene['who'], ...hows: How[]) => both.filter((t) => t.c.who === who && (!hows.length || hows.includes(t.c.how)));
    type Side = 'old' | 'now'; const asked = (L: Two[], k: Side) => L.map((t) => t[k]).filter((p) => p.asked), part = (L: Two[], k: Side, f: (p: Deed) => boolean) => mean(asked(L, k).map((p) => +f(p))), two = (L: Two[], f: (p: Deed) => boolean) => `${pc(part(L, 'old', f))} > ${pc(part(L, 'now', f))}`, val = (L: Two[], k: Side, f: (p: Deed) => number) => mean(asked(L, k).map(f)), twoV = (L: Two[], f: (p: Deed) => number, n = 1) => `${val(L, 'old', f).toFixed(n)} > ${val(L, 'now', f).toFixed(n)}`;
    const COLS: [string, (L: Two[]) => string][] = [['n', (L) => `${L.length}`], ['koşuyor', (L) => two(L, (p) => p.runs)], ['açıkta', (L) => two(L, (p) => p.open)], ['ok kimdeyse', (L) => two(L, (p) => p.right)], ['aldı', (L) => two(L, (p) => p.got)], ['kazanç, alınca', (L) => (['old', 'now'] as const).map((k) => mean(asked(L, k).filter((p) => p.got).map((p) => p.net)).toFixed(1)).join(' > ')], ['net m', (L) => twoV(L, (p) => p.net)], ['adam geçti', (L) => two(L, (p) => p.beat > 0)], ['1 sn sonra bizde', (L) => two(L, (p) => p.kept)], ['ofsayt', (L) => (['old', 'now'] as const).map((k) => L.filter((t) => t[k].offside).length).join(' > ')]];
    const row = (name: string, L: Two[]) => console.log('  ' + name.padEnd(24) + COLS.map(([h, f]) => f(L).padStart(Math.max(13, h.length + 2))).join(''));
    console.log(`1. SAHNE, 11'e 11, aynı top aynı el, önce > sonra (${wide ? 'geniş' : 'hızlı'})\n  ${''.padEnd(24)}${COLS.map(([h]) => h.padStart(Math.max(13, h.length + 2))).join('')}`);
    for (const h of HOWS) row(NAME[h], of('alone', h)); for (const s of [0, 1]) row(`iki kişi karşılıklı, ${s + 1}.`, of('duel').filter((t) => t.c.side === s)); row('iki kişi aynı takımda', of('pair'));

    // the same picture with another hand is not another picture: its hands are one number, so that the error is not made to look smaller than it is
    const back = of('alone', 'first', 'look', 'late', 'through'), fields = (L: Two[], f: (p: Deed) => number) => { const M = new Map<string, number[]>(); for (const t of L) { const k = [t.c.seed, t.c.d, t.c.u, t.c.w, t.c.side].join(); M.set(k, [...(M.get(k) ?? []), f(t.now) - f(t.old)]); } return [...M.values()].map(mean); };
    const net = fields(back, (p) => p.net), beat = fields(back, (p) => +(p.beat > 0)), LANES: Lane[] = ['dış', 'topa doğru', 'topun tersine', 'düz'], one = of('alone', 'look'), lanes = (k: Side) => { const L = one.map((t) => t[k].lane).filter((l) => l !== null); return LANES.map((l) => L.filter((m) => m === l).length / (L.length || 1)); }, show = (k: Side) => LANES.map((l, i) => `${l} ${pc(lanes(k)[i])}`).join(', '), why = (k: Side) => ['stoper', 'yol yok'].map((w) => `${w} ${pc(mean(one.map((t) => +(t[k].why === w))))}`).join(', ');
    console.log(`\n  koridor önce   ${show('old')}   | koşmayan: ${why('old')}\n  koridor sonra  ${show('now')}   | koşmayan: ${why('now')}`);
    console.log('  en çok kaybettiren beş çift (nasıl, tohum, u, w, yön: önce > sonra, m)  ' + [...back].sort((a, b) => a.now.net - a.old.net - (b.now.net - b.old.net)).slice(0, 5).map((t) => `${t.c.how} ${t.c.seed} ${t.c.u} ${t.c.w} ${t.c.d}: ${t.old.net.toFixed(1)} > ${t.now.net.toFixed(1)}`).join('; '));

    // where does the difference come from? He sets off before anybody knows which hand it is, so a picture has one way before and one after. Where the two are the same, only what he does later on can differ
    const moved = ({ old: a, now: b }: Two) => (a.to && b.to ? hyp(a.to[0] - b.to[0], a.to[1] - b.to[1]) > 1 : a.to !== b.to), gain = (L: Two[]) => { const v = fields(L, (p) => p.net); return v.length ? `${sg(mean(v))} ± ${se(v).toFixed(2)}` : '-'; }, wing = (t: Two) => Math.abs(t.c.w) > 9;
    const PARTS: [string, (t: Two) => boolean][] = [['hepsi', () => true], ...(['first', 'look', 'late', 'through'] as const).map((h): [string, (t: Two) => boolean] => [NAME[h], (t) => t.c.how === h]), ...[-22, -8, 6, 18].flatMap((u): [string, (t: Two) => boolean][] => [[`top ${u} m, orta`, (t) => t.c.u === u && !wing(t)], [`top ${u} m, kanat`, (t) => t.c.u === u && wing(t)]]), ...LANES.map((l): [string, (t: Two) => boolean] => [`eskiden ${l}`, (t) => t.old.lane === l]), ['eskiden koşu yok', (t) => !t.old.lane]];
    const line = (...c: string[]) => console.log('  ' + c.map((s, i) => (i ? s.padStart(18) : s.padEnd(24))).join('')); console.log(); line('net m farkı', 'çift', 'yolu değişen', 'hepsi', 'yolu değişen', 'aynı yol'); for (const [name, f] of PARTS) { const L = back.filter(f), C = L.filter(moved); line(name, `${L.length}`, pc(C.length / (L.length || 1)), gain(L), gain(C), gain(L.filter((t) => !moved(t)))); } console.log();

    check('ilk pasa kadar iki oyun aynı', main.every((t) => !t.old || !t.now || t.old.root === t.now.root), `${both.length} çift`); const plain = main.filter((t) => t.c.how !== 'ahead' && t.c.how !== 'other' /* those two look again after the first pass whether there is anything to see */); check('eşler eksilmez', plain.length > 0 && plain.every((t) => !t.old === !t.now), `${plain.filter((t) => t.old).length} / ${plain.filter((t) => t.now).length}`);
    check('pası veren daha seyrek yerinde kalmaz', part(back, 'now', (p) => p.runs) >= part(back, 'old', (p) => p.runs), two(back, (p) => p.runs)); check('koltuk değişince hızı kesilmez', val(back, 'now', (p) => p.speed) > val(back, 'old', (p) => p.speed) - 0.2, `${twoV(back, (p) => p.speed)} m/sn`);
    check('iki pas daha çok metre kazandırır, deneme başına', mean(net) > SURE * se(net) && mean(net) > 0, `${twoV(back, (p) => p.net)} m, fark ${sg(mean(net))} ± ${se(net).toFixed(2)}`); check('iki pasla daha sık adam geçilir', mean(beat) > 0 && mean(beat) > (SURE - 1) * se(beat), `${two(back, (p) => p.beat > 0)}, fark ${sg(100 * mean(beat), 1)} ± ${(100 * se(beat)).toFixed(1)}`);
    check('dönüş eskisi kadar tutar', part(back, 'now', (p) => p.got) >= part(back, 'old', (p) => p.got) - 0.03, two(back, (p) => p.got)); check('ve top bizde kalır', part(back, 'now', (p) => p.kept) >= part(back, 'old', (p) => p.kept) - 0.03, two(back, (p) => p.kept));
    // each hand for itself: what one of them loses must not hide behind what another one wins
    const holds = (what: string, how: How, f: (p: Deed) => boolean) => { const L = of('alone', how), v = fields(L, (p) => +f(p)); check(what, v.length > 0 && mean(v) >= -SURE * se(v), `${two(L, f)}, fark ${sg(100 * mean(v), 1)} ± ${(100 * se(v)).toFixed(1)}`); };
    holds('ilk dokunuşta da dönüş eskisi kadar tutar', 'first', (p) => p.got); holds('ilk dokunuşta da top bizde kalır', 'first', (p) => p.kept); holds('0,6 sn bekleyince de dönüş eskisi kadar tutar', 'late', (p) => p.got); holds('0,6 sn bekleyince de top bizde kalır', 'late', (p) => p.kept);
    for (const how of ['first', 'look'] as const) { const L = of('alone', how), v = fields(L, (p) => p.net); check(`${NAME[how]}: metre eskisinden az değil`, v.length > 0 && mean(v) >= -SURE * se(v), `${twoV(L, (p) => p.net)} m, fark ${gain(L)}`); }
    // the plain run is only left for something better
    const elsewhere = back.filter(moved); check('eski yolundan ayrılınca kazandırır', elsewhere.length > 0 && mean(fields(elsewhere, (p) => p.net)) > 0, `${pc(elsewhere.length / back.length)} başka yol, fark ${gain(elsewhere)} m`);
    const outer = one.filter((t) => t.old.lane === 'dış'), stays = outer.filter((t) => t.now.lane === 'dış' || t.now.lane === 'düz').length; check('kanadın dışı iyiyken içeri dönmez', stays >= outer.length * 0.85, `${stays} / ${outer.length}`);
    check('koşan top beklerken daha çok dikilmez', part(back, 'now', (p) => p.still) <= part(back, 'old', (p) => p.still) + 0.02, two(back, (p) => p.still));
    const right = of('alone', 'first', 'look', 'late'), other = of('alone', 'other'), R = (p: Deed) => p.right; check('ok ondayken pas ona çıkar', part(right, 'now', R) >= Math.max(0.85, part(right, 'old', R) - 0.03), two(right, R)); check('ok önündeki çimdeyken de', part(of('alone', 'ahead'), 'now', R) >= 0.7, two(of('alone', 'ahead'), R));
    check('ok başkasındaysa pas başkasına', part(other, 'now', R) >= Math.max(0.9, part(other, 'old', R) - 0.02), two(other, R)); const idle = of('alone', 'idle'); check('tuşa basılmadan pas çıkmaz', idle.length > 0 && idle.every((t) => !t.now.auto), `${idle.filter((t) => t.now.auto).length} / ${idle.length}`);
    const off = (L: Two[], k: Side) => L.filter((t) => t[k].offside).length / (L.length || 1); check('kendini ofsayda düşürmez', off(back, 'now') <= 0.02, `${pc(off(back, 'old'))} > ${pc(off(back, 'now'))}`); check('kimse bacaklarından hızlı koşmaz', Math.max(...both.map((t) => t.now.pace)) < TOP, `en çok ${pc(Math.max(...both.map((t) => t.now.pace)))}`);
    const flung = both.map((t) => t.now).filter((p) => p.flung > 0), most = (L: Deed[]) => `en çok ${pc(Math.max(...L.map((p) => p.flung)))}, en geç ${Math.max(...L.map((p) => p.back)).toFixed(2)} sn sonra`; check('itilince hızlanan yarım saniyede kendi hızına iner', flung.every((p) => p.back <= BACK), flung.length ? `${flung.length} sahne, ${most(flung)}` : 'böyle itilen yok');
    // one picture in which that is sure to happen: a rival runs into him and he is at 114 % for a moment. When another game comes of this seed some day and nobody runs into him in it, it takes another one
    const SHOVED: Scene = { how: 'idle', seed: 67727, d: -1, u: -8, w: -7, side: 0, who: 'alone' }, hit = (await pool<(Deed | null)[]>([{ scenes: [SHOVED] }], false)).flat()[0]; check(`tohum ${SHOVED.seed}: çarpan rakip hızlandırır, kendi hızına iner`, !!hit && hit.flung >= TOP && hit.calm > 0 && hit.back <= BACK && hit.pace < TOP, !hit ? 'sahne kurulamadı' : hit.flung ? `koşusu ${pc(hit.pace)}, itilince ${most([hit])}` : 'bu sahnede artık çarpışma yok, başka tohum gerekir');
    check('topu alanın üstüne koşmaz', part(back, 'now', (p) => p.bump) <= part(back, 'old', (p) => p.bump) + 0.01, two(back, (p) => p.bump)); check('iki kişi aynı yere gitmez', part(back, 'now', (p) => p.same) <= part(back, 'old', (p) => p.same) + 0.02, two(back, (p) => p.same));
    const now = lanes('now'); check('koşu yolu her seferinde aynı değil', now.filter((v) => v >= 0.08).length >= 3 && Math.max(...now) < 0.75, now.map(pc).join(' / ')); check('stoper bu koşuya çıkmaz', both.every((t) => !t.now.cb), `${both.reduce((n, t) => n + t.now.cb, 0)}`); check('topun arkasındaki adam azalmaz', val(back, 'now', (p) => p.behind) > val(back, 'old', (p) => p.behind) - 0.15, twoV(back, (p) => p.behind, 2));
    const even = (what: string, A: Two[], B: Two[]) => { const v = [A, B].map((L) => asked(L, 'now')), n = v.map((L) => L.map((p) => p.net)), r = v.map((L) => L.map((p) => +p.runs)), far = (q: number[][]) => 3 * hyp(se(q[0]), se(q[1])), near = (q: number[][]) => Math.abs(mean(q[0]) - mean(q[1])) <= far(q); check(what, v.every((L) => L.length > 20) && near(n) && near(r), `${n.map((L) => mean(L).toFixed(1)).join(' / ')} m (en çok ${far(n).toFixed(1)} fark), koşuyor ${r.map((L) => pc(mean(L))).join(' / ')} (en çok ${pc(far(r))})`); };
    even('iki yönde de aynı', one.filter((t) => t.c.d > 0), one.filter((t) => t.c.d < 0)); const d0 = of('duel').filter((t) => !t.c.side), d1 = of('duel').filter((t) => t.c.side); even('iki kişi karşılıklı: iki taraf da aynı', d0, d1); const nd = fields(of('duel'), (p) => p.net); check('iki kişi karşılıklı: orada da kaybettirmez', mean(nd) > -SURE * se(nd), `fark ${sg(mean(nd))} ± ${se(nd).toFixed(2)} m`);
    check('başka birinin oynattığı adama karışmaz', both.every((t) => !t.now.touched), `${both.length} sahne`); const pals = of('pair'); check('iki kişi aynı takımda: adım adım eskisiyle aynı', pals.length > 0 && pals.every((t) => t.old.print === t.now.print), `${pals.filter((t) => t.old.print === t.now.print).length} / ${pals.length}`);
    const twice = twins.slice(-again.length).map((t) => ({ t, first: twins.find((q) => JSON.stringify(q.c) === JSON.stringify(t.c))! })); check('aynı tohum aynı oyun', twice.every(({ t, first }) => JSON.stringify(t.now) === JSON.stringify(first.now) && JSON.stringify(t.old) === JSON.stringify(first.old)), `${twice.length} sahne iki kez`);
  }

  if (only !== 'sahne') {
    // ------------------------------------------------------------------ 2. matches
    // 40 on each level were too few: one group strayed over its limit by chance. The seeds go on where those 40 ended, and with 7 from one to the next 142 of them fit in before the next level begins
    const N = wide ? 135 : 6, LEVELS: [string, number][] = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]], games: Game[] = [...LEVELS.flatMap(([, level], l) => Array.from({ length: N }, (_, i) => ({ level, seed: 61000 + l * 1000 + i * 7, rival: i % 5, cpu: false }))), ...[0, 1, 2].map((i) => ({ level: [0.45, 0.76, 0.95][i], seed: 65000 + i, rival: i, cpu: true }))], jobs = games.map((game): Job => ({ game })), [was, is] = [await pool<Row>(jobs, true), await pool<Row>(jobs, false)];
    const at = (l: number | null) => games.flatMap((g, i) => (!g.cpu && (l === null || g.level === LEVELS[l][1]) ? [i] : [])), sum = (R: Row[], L: number[], k: string) => L.reduce((n, i) => n + R[i][k], 0), diff = (L: number[], k: string) => L.map((i) => is[i][k] - was[i][k]);
    const ROWS: [string, string, string?][] = [['pas tuşu', 'basış'], ['pas', 'pas'], ['pas isabeti', 'isabet', 'pas'], ['ok kimdeyse ona', 'right', 'meant'], ['pastan sonra koşu', 'koşu'], ['geri istenen pas', 'dönüş'], ['tamamlanan verkaç', 'verkaç'], ['verkaç, metre', 'metre', 'verkaç'], ['verkaç, geçilen adam', 'geçilen', 'verkaç'], ['son 30 m’de alınan pas', 'son30'], ['son 30 m’ye giriş', 'giriş'], ['giriş başına alınan pas', 'son30', 'giriş'], ['son 30 m’de topla, sn', 'topla'], ['şut', 'şut'], ['verkaçtan sonra 8 sn içinde şut', 'sonraŞut'], ['gol', 'gol'], ['ofsayt', 'ofsayt'], ['rakibin şutu', 'rakipŞut'], ['rakibin golü', 'rakipGol']];
    const GROUPS: [string, number[]][] = [...LEVELS.map(([name], l): [string, number[]] => [name, at(l)]), ['hepsi', at(null)]], cell = (R: Row[], L: number[], k: string, by?: string) => sum(R, L, k) / ((by ? sum(R, L, by) : L.length) || 1);
    console.log(`\n2. MAÇ, düzeyde ${N}'${wide ? 'er' : 'şar'}, maç başına, önce > sonra (${wide ? 'geniş' : 'hızlı: yalnız kaba farkı görür'})\n  ${''.padEnd(34)}${GROUPS.map(([n]) => n.padStart(16)).join('')}`); for (const [name, k, by] of ROWS) console.log('  ' + name.padEnd(34) + GROUPS.map(([, L]) => `${cell(was, L, k, by).toFixed(2)} > ${cell(is, L, k, by).toFixed(2)}`.padStart(16)).join('')); console.log();
    const every = at(null), told = (L: number[], k: string) => { const v = diff(L, k); return `${cell(was, L, k).toFixed(2)} > ${cell(is, L, k).toFixed(2)}, fark ${sg(mean(v))} ± ${se(v).toFixed(2)}`; }, notLess = (what: string, k: string, L = every) => { const v = diff(L, k); check(what, mean(v) > -2 * se(v) || mean(v) >= 0, told(L, k)); }, notMore = (what: string, k: string, L = every) => { const v = diff(L, k); check(what, mean(v) < 2 * se(v) || mean(v) <= 0, told(L, k)); }, rate = (R: Row[], k: string, by: string) => cell(R, every, k, by);
    check('el gerçekten verkaç arar', cell(was, every, 'dönüş') >= 1 && cell(is, every, 'dönüş') >= 1, `${cell(was, every, 'dönüş').toFixed(2)} > ${cell(is, every, 'dönüş').toFixed(2)} dönüş/maç`); notLess('tamamlanan verkaç azalmaz', 'verkaç'); notLess('verkaçla kazanılan metre azalmaz', 'metre'); notLess('son 30 m’de alınan pas azalmaz', 'son30'); notLess('şut azalmaz', 'şut');
    check('ok kimdeyse pas ona, eskisi gibi', rate(is, 'right', 'meant') >= Math.max(0.74, rate(was, 'right', 'meant') - 0.03), `${pc(rate(was, 'right', 'meant'))} > ${pc(rate(is, 'right', 'meant'))}`); check('pas isabeti düşmez', rate(is, 'isabet', 'pas') >= rate(was, 'isabet', 'pas') - 0.03, `${pc(rate(was, 'isabet', 'pas'))} > ${pc(rate(is, 'isabet', 'pas'))}`);
    notMore('ofsayt artmaz', 'ofsayt'); check('ofsayt seyrek', cell(is, every, 'ofsayt') < 0.9, `${cell(is, every, 'ofsayt').toFixed(2)}/maç`); LEVELS.forEach(([name], l) => notMore(`${name}: rakip daha çok şut atmaz`, 'rakipŞut', at(l))); notMore('rakip daha çok gol atmaz', 'rakipGol'); check('stoper bu koşuya çıkmaz', !sum(is, every, 'stoper'), `${sum(is, every, 'stoper')}`);
    const cpu = games.flatMap((g, i) => (g.cpu ? [i] : [])); check('bilgisayar kendi arasında: adım adım eskisiyle aynı', cpu.every((i) => JSON.stringify(was[i]) === JSON.stringify(is[i])), `${cpu.length} maç`);
  }
  console.log(`\n${broken.length ? `${broken.length} HATA: ${broken.join('; ')}` : 'HEPSİ GEÇTİ'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); process.exitCode = broken.length ? 1 : 0;
}
