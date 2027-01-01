// node tools/returnball.ts [hizli|genis] [adet=<tohum sayısı>] [tohum=<ilk tohum>] [eski=<klasör>] - the ball back to the man who has played it and runs on: whom is it for, how does it get there, and who has it a second later?
// The same picture is played twice with the same dice and the same hand, by the game as it was and as it is now. Up to the moment the button comes up the two are the same game, step by step; what differs after that comes from the pass.
// 0. the rules by themselves (WALL in src/game/passing.ts) on hundreds of pictures drawn by lot: who is meant by an arrow on the grass in front of the runner, which way a tap takes to him, and does the ring stay on him while the button is down
// 1. eleven against eleven with real buttons: S first time, after a look, after a long look, with the arrow on the grass in front of him, W, W in front of him, and S to somebody else on purpose. After the strike he holds an arrow straight on, towards the middle or towards the line
// 2. why it went wrong: no strike, the wrong man, cut out, taken by another one, out, lost off the first touch or later. Who was the wrong man, and how much time was in hand over the rivals when one of them cut it out?
// 3. by the way he runs when it is asked for, whether that is a run for the return at all, and by the arrow he holds when he gets it
// 4. what must not change: two people on one side, and the computer against itself
// "önce" = this game with the numbers of WALL that undo the change, see tools/returnrule.ts: step by step what it was before any of it. With eski=<klasör>, the folder of an earlier copy of the whole game with its packages, it is that one instead, and then it also says whether the two are the same.
// Nothing in the game knows about this test. The same numbers every time. HATA is only for what has become worse or must never happen; whether it is worth keeping is said under KARAR. The exit code is 1 when a check fails.
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { Sim as Match } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';
import { changed, undo } from './returnrule.ts';

type Side = 0 | 1; type Way = 1 | -1;
/** first time, after 0.2 s, after 0.6 s, with the arrow on the grass where he is 0.8 s later, the same two with W, and S to somebody else */
type How = 'first' | 'look' | 'late' | 'ahead' | 'through' | 'deep' | 'other';
/** the arrow once the ball has left: up the pitch, or a diagonal towards the middle or the near line */
type Then = 'straight' | 'in' | 'out';
/** alone = one person against the computer, duel = two against each other, pair = two on the same side */
interface Scene { how: How; then: Then; seed: number; d: Way; u: number; w: number; side: Side; who: 'alone' | 'duel' | 'pair' }
const ENDS = ['vurulamadı', 'başka adama', 'boşa', 'rakip kesti', 'arkadaş aldı', 'ofsayt', 'oyun durdu', 'kimse almadı', 'ilk açılışta kaptırdı', 'ayağından kaptırdı', 'faul yaptılar', 'boşta kaldı', 'bizde'] as const;
type End = (typeof ENDS)[number];
/** who got it instead of the runner: he was not on a run for the return at all, or somebody on the arrow who was about as near or further away, or somebody who was not even on it */
const LOST = ['koşuda değildi', 'okta, o kadar yakın', 'okta, daha uzak', 'okta değil'] as const;
/** one picture as it went. Metres, seconds, m/s, degrees */
interface Deed {
  /** he runs on for the return when it is asked for */ on: boolean; /** somebody else stands on the arrow, no further away than he is */ near: boolean; /** every man the ring has shown up to the button: the same number = the same ring */ rings: number; /** how often it has changed its man while the button was down */ wavers: number;
  /** seconds in hand over the rivals on the way the boot takes, as if he faced it: turned away he strikes softer and has less */ spare: number; /** it was struck for somebody else: for whom? */ lost: (typeof LOST)[number] | '';
  /** every step and every key until the button comes up, and every step of it all: the same number = the same game */ root: number; print: number;
  /** the first pass got there and the second one is asked for: from here on it counts */ asked: boolean; /** his way then, off straight up the pitch; -1 = he stands */ entry: number;
  /** how often the ring has changed its man while the other one had the ball */ flips: number; /** the man it was struck for, -1 = nobody, -2 = no strike */ gets: number; right: boolean; got: boolean; kept: boolean; end: End;
  /** the strike: how far off where he faces, how fast, in the air, with the heel, and into the run */ turn: number; ball: number; lifted: boolean; heel: boolean; led: boolean;
  /** the runner from the strike to his first touch: his pace at both ends and the least in between, how far he has turned off his way at most, metres he has made along it, seconds */ speed: number; least: number; touch: number; bend: number; made: number; flight: number;
  /** the first touch: nearest rival, he has played it into space, and how far off his arrow the ball goes 0.1 s later; -1 = nothing to see */ space: number; opened: boolean; error: number; /** seconds until a rival had it, -1 = none */ lostAt: number;
  /** metres from where he passed to where he has it again, rivals he has left behind, and the most he has run as a share of what his legs give */ net: number; beat: number; pace: number;
}
interface Cpu { level: number; seed: number }
type Job = { scenes: Scene[] } | { cpu: Cpu };
/** which copy of the game, and with the numbers that undo the change? */
interface Setup { root: string; undo: boolean }

const DT = 1 / 60, TAP = 5, LEAD = 0.8, DEG = 180 / Math.PI, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), key = (a: number) => (Math.round(a / (Math.PI / 4)) * Math.PI) / 4, /** a key that is up is exactly 0 */ clean = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x);
const HOWS: How[] = ['first', 'look', 'late', 'ahead', 'through', 'deep', 'other'], THENS: Then[] = ['straight', 'in', 'out'], HERE = new URL('../', import.meta.url).href;

if (!isMainThread) {
  const setup = workerData as Setup, file = (name: string) => new URL(name, setup.root).href;
  const { Sim } = await import(file('src/game/sim.ts')) as typeof import('../src/game/sim.ts'), { aisle } = await import(file('src/game/runs.ts')) as typeof import('../src/game/runs.ts'), { course, PASS, WALL } = await import(file('src/game/passing.ts')) as typeof import('../src/game/passing.ts');
  if (setup.undo) undo(WALL);
  const mix = (h: number, s: Match) => Math.imul(h ^ s.rng.s ^ Math.round(s.ball.x * 1e4) ^ Math.imul(Math.round(s.ball.z * 1e4), 31), 0x01000193);
  const dist = (p: Pl, q: Pl) => hyp(q.x - p.x, q.z - p.z), way = (p: Pl, q: Pl, s = 0) => Math.atan2(q.z + q.vz * s - p.z, q.x + q.vx * s - p.x), pace = (p: Pl) => hyp(p.vx, p.vz), heading = (p: Pl) => Math.atan2(p.vz, p.vx);
  const press = (I: Input, k: BtnName | '') => { for (const b of BTNS) { const q = I[b], on = b === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : 0; q.down = on; } };
  const point = (I: Input, a: number | null) => { I.mx = a === null ? 0 : clean(Math.cos(key(a))); I.mz = a === null ? 0 : clean(Math.sin(key(a))); };

  /** the picture of tools/onetwo.ts: both sides in their places, somebody has the ball and is about to play it */
  function field(c: Scene): Match {
    const S = new Sim({ half: 6000, difficulty: [0.45, 0.76, 0.95][c.seed % 3], seed: c.seed, human: true, style: STYLES[c.seed % 5], seats: c.who === 'alone' ? [0] : c.who === 'duel' ? [0, 1] : [0, 0] }, [0.8, 0.8]), x = c.u * c.d, z = c.w * c.d, back = -c.d as Way; S.dir = c.side ? [back, c.d] : [c.d, back]; S.set = null; S.setPhase('play'); S.sinceKick = 9;
    for (const p of S.ps) { const own = p.team === c.side; S.resetTo(p); [p.x, p.z] = S.anchor(p, x, z, own); const X = p.x - x, Z = p.z - z, l = hyp(X, Z) || 1; if (!own && p.idx && l < 6) { p.x = x + (X / l) * 6; p.z = z + (Z / l) * 6; } p.face = Math.atan2(x - p.x, z - p.z); S.plan[p.id].x = p.x; S.plan[p.id].z = p.z; }
    const a = S.nearest(c.side, x, z, 1); Object.assign(a, { x: x - c.d * 0.5, z, face: (c.d * Math.PI) / 2 }); S.putBall(x, z); S.ball.lastTeam = c.side; S.people.give(S.people.of(c.side)[0], a); S.gain(a, true); S.events.length = 0; return S;
  }
  /** somebody he would play it to as things look from the stands, as in tools/onetwo.ts: on the arrow, in the open, onside. The one furthest up */
  function free(S: Match, p: Pl, not: Pl | null = null): Pl | null {
    const d = S.dir[p.team], foe = 1 - p.team, men = S.mates(p.team).filter((q) => q !== p && q !== not && q.idx && q.state === 'move' && !S.rules.beyond(q) && dist(p, q) > 5 && dist(p, q) < 16 && Math.abs(wrap(way(p, q) - key(way(p, q)))) < 0.3 && S.space(q.x, q.z, foe) > 2 && aisle(S, S.ball.x, S.ball.z, q.x, q.z, foe) > 1.5);
    return men.filter((q) => S.mates(p.team).every((o) => o === q || o === p || dist(p, o) > dist(p, q) * 1.6 || Math.abs(wrap(way(p, o) - key(way(p, q)))) > 0.6)).sort((q, o) => (o.x - q.x) * d)[0] ?? null;
  }
  const inFront = (S: Match, p: Pl) => S.mates(1 - p.team).filter((f) => f.idx && (f.x - p.x) * S.dir[p.team] > 0.5 && Math.abs(f.z - p.z) < 10), beaten = (S: Match, p: Pl, L: Pl[]) => L.filter((f) => (p.x - f.x) * S.dir[p.team] > 0.5).length;

  /** A taps it to B near by and runs on. B has the arrow on him, or on the grass in front of him, presses, and holds another arrow from the strike on. Null = there was nobody to play it to, or nothing to see */
  function play(c: Scene): Deed | null {
    const WAIT: Record<How, number> = { first: 0, look: 0.2, late: 0.6, ahead: 0.2, through: 0.2, deep: 0.2, other: 0.2 }, button: BtnName = c.how === 'through' || c.how === 'deep' ? 'through' : 'pass', lead = c.how === 'ahead' || c.how === 'deep' ? LEAD : 0;
    const S = field(c), all = S.people.all, [C, mate] = S.people.of(c.side), I = all.map(() => newInput()), a = C.man, { d } = c, foe = 1 - c.side, up = d > 0 ? 0 : Math.PI; let gone = -1, print = 1, keys = 1;
    const go = (angle: number | null, k: BtnName | '' = '') => {
      const by = all.indexOf(gone >= 0 && c.who === 'pair' ? mate : C); I.forEach((J, i) => { point(J, i === by ? angle : null); press(J, i === by ? k : ''); }); S.events.length = 0; S.step(DT, I.length > 1 ? I : I[0]);
      print = mix(print, S); keys = Math.imul(keys ^ (angle === null ? 99 : Math.round((key(angle) * 4) / Math.PI) & 7) ^ (k ? 16 : 0), 0x01000193);
    };
    let b: Pl | null = null; for (let i = 0; i < 120 && S.ball.owner === a && !b; i++) { go(i < 24 ? null : up); if (i >= 24 && i % 6 === 0) b = free(S, a); } if (!b || S.ball.owner !== a) return null;
    const D: Deed = { on: false, near: false, rings: 1, wavers: 0, spare: 0, lost: '', root: 0, print: 0, asked: false, entry: -1, flips: 0, gets: -2, right: false, got: false, kept: false, end: 'vurulamadı', turn: 0, ball: 0, lifted: false, heel: false, led: false, speed: 0, least: 0, touch: 0, bend: 0, made: 0, flight: 0, space: 0, opened: false, error: -1, lostAt: -1, net: 0, beat: 0, pace: 0 };
    /** `held` = steps since the button went down, `after` = the arrow he holds from the strike on, (x1, z1) and h1 = where the runner was at the strike and which way he went */
    let to: Pl = a, x0 = 0, held = 0, sent = -1, arrow = 0, after = up, x1 = 0, z1 = 0, h1 = 0, offside = false, ring: Pl | null = null, foes: Pl[] = [];
    const watch = () => { const v = pace(to); D.least = Math.min(D.least, v); if (v > 1 && D.speed > 1) D.bend = Math.max(D.bend, Math.abs(wrap(heading(to) - h1)) * DEG); };
    for (let i = 0; i < 300; i++) {
      const near = S.ball.owner === b ? b.ownT >= WAIT[c.how] : c.how === 'first' && gone >= 0 && S.ball.target === b && hyp(S.ball.x - b.x, S.ball.z - b.z) < 3;
      const leg = D.asked && sent < 0 ? b.kick : null; if (leg && !leg.done && leg.target) D.spare = course(S, b, leg.target, c.how === 'through' || c.how === 'deep' ? 'through' : 'pass', leg.power, PASS.LIGHT).m;      // the last time he looks is a step before the ball leaves
      if (gone < 0) go(way(a, b), i < TAP ? 'pass' : ''); else if (sent >= 0) go(after); else if (!D.asked && !near) go(way(b, a, lead));
      else {
        if (!D.asked) {
          const q = c.how === 'other' ? free(S, b, a) : a; if (!q || (lead && key(way(b, a, lead)) === key(way(b, a)))) return null; /* the same arrow: nothing to see */ to = q; D.asked = true; D.entry = pace(a) > 2 ? Math.abs(wrap(heading(a) - up)) * DEG : -1;
          const at = key(way(b, to, lead)), line = Math.sign(to.z) || d; after = c.then === 'straight' ? up : Math.atan2(c.then === 'in' ? -line : line, d);
          const there = S.mates(c.side).filter((m) => m !== a && m !== b && !!m.idx && m.state === 'move' && !S.rules.beyond(m) && dist(b!, m) > 4 && dist(b!, m) < 16 && Math.abs(wrap(way(b!, m) - at)) < 0.28), run = S.slot[a.id]?.run;
          D.near = there.some((m) => dist(b!, m) <= dist(b!, a)); D.on = run?.way === 'on' && run.by === b && !S.rules.beyond(a);
        }
        if (held <= TAP) arrow = way(b, to, lead); /* with the button up it stays where it was: nothing he does from here on depends on what has become of the pass */ go(arrow, held < TAP ? button : ''); if (++held <= TAP) D.root = Math.imul(print, 31) ^ keys;
      }
      if (gone >= 0 && sent < 0 && S.ball.owner === b) { const r = S.who(b)?.aimAt ?? null; if (held <= TAP) D.rings = Math.imul(D.rings, 31) + (r ? r.id + 1 : 0) | 0; if (r) { if (ring && r !== ring) { D.flips++; if (held > 1) D.wavers++; /* the step it goes down in is the one in which a new arrow may find a new man */ } ring = r; } }
      for (const e of S.events) {
        if (e.e === 'offside' && e.team === c.side) offside = true; if (e.e !== 'kick') continue;
        if (e.p === a && gone < 0) { gone = i; x0 = a.x; foes = inFront(S, a); }
        else if (e.p === b && D.asked && sent < 0) {
          const t = S.ball.target; sent = i; D.gets = t ? t.idx : -1; D.right = t === to; D.ball = e.v ?? 0; D.lifted = S.ball.vy > 1; D.heel = !!b.kick?.heel; D.led = !!t && S.led?.to === t; D.turn = Math.abs(wrap(Math.atan2(S.ball.vx, S.ball.vz) - b.face)) * DEG;
          D.speed = D.least = pace(to); h1 = heading(to); x1 = to.x; z1 = to.z;
          if (t && t !== to) D.lost = !D.on ? 'koşuda değildi' : Math.abs(wrap(way(b, t) - key(arrow))) > 0.4 ? 'okta değil' : dist(b, t) > dist(b, to) * 1.25 ? 'okta, daha uzak' : 'okta, o kadar yakın';
        }
      }
      if (sent >= 0) watch(); if (gone >= 0 && a.state === 'move' && i > gone + 24 && S.ps.every((q) => q === a || q.off || dist(q, a) > 1.3 /* nobody has given him a push */)) D.pace = Math.max(D.pace, pace(a) / (8.6 * a.speed));
      const h = S.ball.owner; if (gone < 0 && i > 60) return null; if (gone >= 0 && !D.asked && h && h !== b && h !== a) break;
      if (S.phase === 'play' && h?.team !== foe && !(sent >= 0 && h) && i < 299) continue;
      // it is over, one way or the other
      D.got = sent >= 0 && S.phase === 'play' && h === to;
      if (!D.got) { D.end = sent < 0 ? 'vurulamadı' : !D.right ? (D.gets < 0 ? 'boşa' : 'başka adama') : offside ? 'ofsayt' : S.phase !== 'play' ? 'oyun durdu' : !h ? 'kimse almadı' : h.team === foe ? 'rakip kesti' : 'arkadaş aldı'; break; }
      D.flight = (i - sent) * DT; D.touch = pace(to); D.made = (to.x - x1) * Math.cos(h1) + (to.z - z1) * Math.sin(h1); D.space = S.space(to.x, to.z, foe); D.opened = S.opening?.by === to; D.net = (to.x - x0) * d; D.beat = beaten(S, to, foes);
      let rolls = D.opened, fouled = false; for (let n = 1; n <= 60 && S.phase === 'play'; n++) {
        if (S.ball.owner === to) rolls = S.opening?.by === to; go(after); if (n === 6 && S.ball.owner === to && hyp(S.ball.vx, S.ball.vz) > 1) D.error = Math.abs(wrap(Math.atan2(S.ball.vz, S.ball.vx) - after)) * DEG;
        for (const e of S.events) { if (e.e === 'offside' && e.team === c.side) offside = true; if (e.e === 'foul' && e.on.team === c.side) fouled = true; } if (D.lostAt < 0 && S.ball.owner?.team === foe) D.lostAt = n * DT;
      }
      D.kept = S.phase === 'play' && (S.ball.owner ?? S.ball.target)?.team === c.side;
      D.end = D.kept ? 'bizde' : offside ? 'ofsayt' : fouled ? 'faul yaptılar' : D.lostAt >= 0 ? (rolls ? 'ilk açılışta kaptırdı' : 'ayağından kaptırdı') : S.phase !== 'play' ? 'oyun durdu' : 'boşta kaldı'; break;
    }
    D.print = print; return gone < 0 ? null : D;
  }
  /** the computer against itself, every step of it in one number */
  function match({ level, seed }: Cpu): number {
    const S = new Sim({ half: 45, difficulty: level, seed, human: false, style: STYLES[seed % 5] }, [0.8, 0.8]), I = newInput(); let print = 1; S.setPhase('kickoff');
    for (let t = 0; t < 12000 && S.phase !== 'full' && !S.so; t++) { S.step(DT, I); S.events.length = 0; print = mix(print, S); if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf(); } return print;
  }
  parentPort!.on('message', (j: Job) => parentPort!.postMessage('scenes' in j ? j.scenes.map(play) : match(j.cpu)));
} else {
  const started = Date.now(), args = process.argv.slice(2), value = (name: string) => args.find((a) => a.startsWith(`${name}=`))?.slice(name.length + 1), odd = args.filter((a) => a !== 'hizli' && a !== 'genis' && !/^(adet|tohum)=[1-9]\d*$/.test(a) && !/^eski=.+/.test(a)), broken: string[] = [];
  if (odd.length) { console.log(`bilinmeyen: ${odd.join(' ')}\nnode tools/returnball.ts [hizli|genis] [adet=<tohum sayısı>] [tohum=<ilk tohum>] [eski=<klasör>]`); process.exit(1); }
  const N = Number(value('adet') ?? (args.includes('genis') ? 20 : 5)), FIRST = Number(value('tohum') ?? 951000), folder = value('eski'), NOW: Setup = { root: HERE, undo: false }, UNDONE: Setup = { root: HERE, undo: true }, OLD: Setup = folder ? { root: pathToFileURL(`${resolve(folder)}/`).href, undo: false } : UNDONE;
  const check = (what: string, ok: boolean, text: string) => { if (!ok) broken.push(what); console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(68)} ${text}`); };
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1), se = (v: number[]) => { const m = mean(v); return v.length < 2 ? 0 : Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1) / v.length); }, pc = (x: number) => `%${(100 * x).toFixed(1)}`, sg = (x: number, n = 1) => (x < 0 ? '' : '+') + x.toFixed(n);
  /** every job to the next worker that has nothing to do */
  const pool = async <R>(jobs: Job[], setup: Setup) => {
    const out: R[] = Array(jobs.length); let n = 0; await Promise.all(Array.from({ length: Math.max(1, Math.min(6, jobs.length, availableParallelism() - 2)) }, () => new Promise<void>((done, fail) => {
      const w = new Worker(new URL(import.meta.url), { workerData: setup }); let i = 0; const go = () => { if (n >= jobs.length) { void w.terminate(); done(); } else w.postMessage(jobs[(i = n++)]); }; w.on('error', fail); w.on('message', (r: R) => { out[i] = r; go(); }); go();
    }))); return out;
  };

  // ------------------------------------------------------------------ 0. the rules by themselves
  const { Sim } = await import('../src/game/sim.ts'), { course, PASS, receiver, WALL } = await import('../src/game/passing.ts');
  if (!changed(WALL)) console.log(`0. Bu kopyada WALL.SURE ve WALL.ALONE yok: ${folder ? 'yalnız verilen klasörle karşılaştırılır' : 'önce ve sonra aynı oyundur, sayılar yalnız durumu gösterir'}`);
  else {
    const { Rng } = await import('../src/core/math.ts'), RULES = { ...WALL }, asOld = <T>(run: () => T): T => { undo(WALL); try { return run(); } finally { Object.assign(WALL, RULES); } };
    type At = readonly [x: number, z: number, vx?: number, vz?: number];
    /** metres as seen by a side that attacks to the right: B has the ball and the arrow, A runs on to `to`, C is one more of theirs. All the others are far behind, and the last rivals deep in their own half */
    interface Picture { a: At; b: At; c: At; to: At; arrow: number; foes: At[] }
    const ALL: [Side, Way][] = [[0, 1], [1, 1], [0, -1], [1, -1]], stages = ALL.map(([side, d]) => {
      const S = new Sim({ half: 6000, difficulty: 0.76, seed: 11, human: true, seats: [0, 1] }, [0.8, 0.8]), back = -d as Way; S.dir = side ? [back, d] : [d, back]; S.set = null; S.setPhase('play'); S.sinceKick = 9; const own = S.mates(side), foes = S.mates(1 - side), A = own[7], B = own[8], C = own[6]; S.people.give(S.people.of(side)[0], B);
      const put = (p: Pl, [x, z, vx = 0, vz = 0]: At) => { Object.assign(p, { state: 'move', x: x * d, z: z * d, vx: vx * d, vz: vz * d, face: (d * Math.PI) / 2 }); Object.assign(S.plan[p.id], { x: p.x, z: p.z }); };
      const lay = (q: Picture) => {
        own.forEach((p, i) => put(p, i ? [-30 - i, 4 * i - 22] : [-48, 0])); foes.forEach((p, i) => put(p, i ? [44, 5 * i - 27] : [48, 0])); put(A, q.a); put(B, q.b); put(C, q.c); q.foes.forEach((f, i) => put(foes[i + 1], f)); S.putBall(B.x, B.z); const mx = clean(Math.cos(q.arrow)) * d, mz = clean(Math.sin(q.arrow)) * d; B.face = Math.atan2(mx, mz);
        S.slot.fill(null); S.slot[A.id] = { x: q.to[0] * d, z: q.to[1] * d, k: '', run: { way: 'on', at: S.now, until: S.now + 2, by: B } }; return [mx, mz] as const;
      };
      return {
        /** whom a tap is for, and the way the boot gives it to the runner; `late` = seconds he would be there after the ball */
        ask: (q: Picture) => { const keys = lay(q), who = receiver(S, B, ...keys, 'pass', 0.1), r = course(S, B, A, 'pass', 0.1, PASS.LIGHT); return { who: who === A ? 'koşan' : who === C ? 'öteki' : 'başkası', x: r.x * d, z: r.z * d, v: r.v, m: r.m, air: r.air, into: !!r.into, late: r.into ? S.eta(A, r.x, r.z, 0.4) - r.t : 0 }; },
        /** the runner has the ring, the button is down for a tap, and from the third step on a rival stands in the way to him: is it still on him, step by step? */
        tap: (q: Picture, foe: At) => { S.now += 1; /* another press */ const keys = lay(q), on: boolean[] = []; let ring: Pl | null = A; for (let i = 1; i <= TAP; i++) { S.now += DT; if (i === 3) put(foes[6], foe); ring = receiver(S, B, ...keys, 'pass', (i * DT) / 0.55, ring); on.push(ring === A); } return on; },
      };
    });
    /** He crosses in front of B, and the arrow is on where he will be and not on him. C is on it as well: `far` = a good deal further along it, and the runner is next to it already (FARTHER and NEXT in WALL), `there` = anywhere else on it.
     *  `lone` = C is the next one beside it: nearly as good, but the arrow is not on him */
    type Kind = 'there' | 'far' | 'lone';
    const draw = (R: InstanceType<typeof Rng>, kind: Kind): Picture | null => {
      const b: At = [R.range(-12, 8), R.range(-12, 12)], t = R.range(-Math.PI, Math.PI), D = R.range(5, 14), run = R.range(-0.9, 0.9), v = R.range(6, 8), x = b[0] + Math.cos(t) * D, z = b[1] + Math.sin(t) * D, vx = Math.cos(run) * v, vz = Math.sin(run) * v, to: At = [x + Math.cos(run) * 9, z + Math.sin(run) * 9], at = (s: number) => Math.atan2(z + vz * s - b[1], x + vx * s - b[0]), arrow = key(at(LEAD)), off = (s: number) => Math.abs(wrap(at(s) - arrow));
      if (off(0) < 0.35 || off(0.3) < 0.35 || off(LEAD) > 0.28 || Math.cos(arrow) < -0.3 || Math.abs(to[1]) > 30) return null; const lone = kind === 'lone', u = arrow + (lone ? R.range(0.46, 0.7) * (R.chance(0.5) ? 1 : -1) : R.range(-0.25, 0.25)), l = lone ? R.range(7, 13) : R.range(5, 15), c: At = [b[0] + Math.cos(u) * l, b[1] + Math.sin(u) * l]; if (Math.abs(c[1]) > 30) return null;
      const past = l - WALL.FARTHER * D, next = WALL.NEXT - off(0); if (!lone && ((past > 0 && next > 0) !== (kind === 'far') || Math.abs(past) < 0.1 || Math.abs(next) < 0.01)) return null;
      const foes: At[] = Array.from({ length: 5 }, () => [b[0] + R.range(-6, 22), R.range(-26, 26)] as const); return foes.some((f) => hyp(f[0] - b[0], f[1] - b[1]) < 2.5 || hyp(f[0] - x, f[1] - z) < 1.5) ? null : { a: [x, z, vx, vz], b, c, to, arrow, foes };
    };
    const R = new Rng(FIRST), many = (kind: Kind) => { const L: Picture[] = []; for (let i = 0; i < 400000 && L.length < 400; i++) { const q = draw(R, kind); if (q) L.push(q); } return L.map((q) => ({ was: asOld(() => stages.map((s) => s.ask(q))), is: stages.map((s) => s.ask(q)) })); }, there = many('there'), far = many('far'), lone = many('lone'), every = [...there, ...far, ...lone];
    const his = (L: typeof every, k: 'was' | 'is') => L.filter((p) => p[k][0].who === 'koşan').length, more = (what: string, L: typeof every) => check(what, L.length === 400 && his(L, 'is') > his(L, 'was'), `${his(L, 'was')} > ${his(L, 'is')} / ${L.length}`), same = there.filter((p) => p.was[0].who === p.is[0].who).length;
    console.log('0. KURALLAR TEK BAŞINA, kurayla dizilmiş resimler, ok koşanın önündeki çimde'); check('okta yerinde duran biri varsa kimin kastedildiği hiç değişmez', there.length === 400 && same === there.length, `${same} / ${there.length}`);
    more('okta başka kimse yoksa daha sık koşana', lone); more('okta yalnız çok daha uzaktaki varsa daha sık koşana', far); const turned = [...lone, ...far].filter((p) => p.was[0].who === 'koşan' && p.is[0].who !== 'koşan').length; check('ona giden pas başkasına dönmez', turned <= (lone.length + far.length) * 0.01, `${turned}`);
    // one that was lifted over a leg and now goes along the grass is another kind of pass: how much time each of them has in hand does not compare
    const moved = every.filter(({ was: [o], is: [r] }) => hyp(o.x - r.x, o.z - r.z, o.v - r.v) > 1e-6), held = every.filter(({ was: [o] }) => o.into && o.m >= WALL.SURE), rolled = moved.filter((p) => !p.was[0].air), hand = (k: 'was' | 'is') => mean(rolled.map((p) => p[k][0].m));
    check('pas başka yoldan yalnız rakipten uzaklaşmak için gider', rolled.length > 0 && hand('was') < hand('is') && rolled.every(({ was: [o], is: [r] }) => r.m >= Math.min(o.m, WALL.SURE) - 1e-9), `${moved.length} pas, ${moved.length - rolled.length} havadan yere, yerdekilerin payı ${hand('was').toFixed(2)} > ${hand('is').toFixed(2)} sn`);
    check('zaten güvenli olan pas aynen kalır', held.length > 0 && held.every((p) => !moved.includes(p)), `${held.length} pas`); check('koşan oraya toptan geç kalmaz', moved.every(({ is: [r] }) => r.late <= 1e-9), `en geç ${Math.max(...moved.map((p) => p.is[0].late)).toFixed(2)} sn`);
    const taps = Array.from({ length: 200 }, (): [Picture, At] => {
      const b: At = [R.range(-12, 8), R.range(-12, 12)], t = R.range(-0.9, 0.9), D = R.range(6, 12), run = R.range(-0.6, 0.6), v = R.range(6, 8), arrow = key(t), u = arrow + R.range(-0.25, 0.25), l = R.range(6, 14), k = R.range(0.4, 0.7) * D, by = (a: number, m: number, [x, z]: At) => [x + Math.cos(a) * m, z + Math.sin(a) * m] as const, a = by(t, D, b);
      return [{ a: [...a, Math.cos(run) * v, Math.sin(run) * v], b, c: by(u, l, b), to: by(run, 9, a), arrow, foes: [] }, by(t, k, b)];
    }), rings = () => taps.map(([q, foe]) => stages[0].tap(q, foe)).filter(([first]) => first), gone = (L: boolean[][]) => L.filter((on) => on.includes(false)).length, before = asOld(rings), after = rings();
    check('kısa basışta araya giren rakip halkayı koşandan almaz', after.length > 100 && !gone(after), `${gone(before)} / ${before.length} > ${gone(after)} / ${after.length}`);
    check('kısa S hiçbirinde daha sert değil', every.every(({ is }) => is.every((r) => r.v <= PASS.LIGHT + 1e-9)), `en çok ${Math.max(...every.map((p) => p.is[0].v)).toFixed(1)} m/sn`); check('iki taraf, iki yön: aynı adam, aynı yer', every.every(({ is }) => is.every((r) => r.who === is[0].who && hyp(r.x - is[0].x, r.z - is[0].z) < 1e-3)), `${every.length} resim x 4`);
  }

  // ------------------------------------------------------------------ 1. the pictures
  const CELLS = [-22, -8, 6, 18].flatMap((u) => [-20, -7, 7, 20].map((w) => ({ u, w }))), pictures = (n: number, how: How, who: Scene['who'], side: Side = 0): Scene[] => Array.from({ length: n }, (_, i) => CELLS.flatMap(({ u, w }, k) => ([1, -1] as const).map((d) => ({ how, then: THENS[(i + k) % 3], seed: FIRST + i * 101 + k, d, u, w, side, who })))).flat();
  const half = Math.ceil(N / 2), alone = HOWS.flatMap((h) => pictures(N, h, 'alone')), duel = ([0, 1] as const).flatMap((s) => (['late', 'ahead'] as const).flatMap((h) => pictures(half, h, 'duel', s))), pair = (['late', 'ahead'] as const).flatMap((h) => pictures(Math.ceil(N / 5), h, 'pair')), again = alone.filter((c) => c.how === 'late').slice(0, 24);
  const scenes = [...alone, ...duel, ...pair, ...again], jobs: Job[] = []; for (let i = 0; i < scenes.length; i += 8) jobs.push({ scenes: scenes.slice(i, i + 8) }); const was = (await pool<(Deed | null)[]>(jobs, OLD)).flat(), is = (await pool<(Deed | null)[]>(jobs, NOW)).flat();
  interface Two { c: Scene; old: Deed; now: Deed } type When = 'old' | 'now'; type Num = (p: Deed) => number; type Yes = (p: Deed) => boolean;
  const main = scenes.slice(0, scenes.length - again.length).map((c, i) => ({ c, old: was[i], now: is[i] })), both = main.filter((t): t is Two => !!t.old && !!t.now), asked = both.filter((t) => t.old.asked && t.now.asked), of = (...hows: How[]) => asked.filter((t) => t.c.who === 'alone' && hows.includes(t.c.how));
  const NAME: Record<How, string> = { first: 'S, ilk dokunuşta', look: 'S, 0,2 sn bakıp', late: 'S, 0,6 sn bakıp', ahead: 'S, ok önündeki çimde', through: 'W, bakıp', deep: 'W, ok önündeki çimde', other: 'S, ok başkasında' }, S_HOWS: How[] = ['first', 'look', 'late', 'ahead'];
  const two = (show: (k: When) => string) => `${show('old')} > ${show('now')}`, share = (f: Yes, when: Yes = () => true) => (L: Two[]) => two((k) => pc(mean(L.map((t) => t[k]).filter(when).map((p) => +f(p))))), avg = (f: Num, when: Yes = () => true, n = 1) => (L: Two[]) => two((k) => mean(L.map((t) => t[k]).filter(when).map(f)).toFixed(n)), got: Yes = (p) => p.got, right: Yes = (p) => p.right;
  type Col = [string, (L: Two[]) => string]; const RESULT: Col[] = [['n', (L) => `${L.length}`], ['ok kimdeyse', share(right)], ['halka oynadı', share((p) => p.flips > 0)], ['tuş basılıyken', share((p) => p.wavers > 0)], ['aldı', share(got)], ['1 sn sonra bizde', share((p) => p.kept)], ['alınca bizde', share((p) => p.kept, got)], ['net m', avg((p) => p.net)], ['adam geçti', share((p) => p.beat > 0)]];
  const PLAY: Col[] = [['koşusuna', share((p) => p.led, right)], ['payı, sn', avg((p) => p.spare, right, 2)], ['dönüş °', avg((p) => p.turn, right, 0)], ['top m/sn', avg((p) => p.ball, right)], ['uçuş sn', avg((p) => p.flight, got, 2)], ['yolunda m', avg((p) => p.made, got)], ['hızı, vuruşta', avg((p) => p.speed, got)], ['en az', avg((p) => p.least, got)], ['ilk dokunuşta', avg((p) => p.touch, got)], ['yol kırma °', avg((p) => p.bend, got, 0)], ['rakip m', avg((p) => p.space, got)], ['topu açtı', share((p) => p.opened, got)], ['oktan sapma °', avg((p) => p.error, (p) => p.error >= 0, 0)]];
  const grid = (title: string, heads: string[], rows: [string, string[]][]) => { const line = (name: string, cells: string[]) => `  ${name.padEnd(26)}${cells.map((s, i) => s.padStart(Math.max(17, heads[i].length + 2))).join('')}`; console.log(`\n${title}\n${line('', heads)}`); for (const [name, cells] of rows) console.log(line(name, cells)); };
  const table = (title: string, cols: Col[], rows: [string, Two[]][]) => grid(title, cols.map(([h]) => h), rows.map(([name, L]) => [name, cols.map(([, f]) => f(L))]));
  const hands = HOWS.map((h): [string, Two[]] => [NAME[h], of(h)]), facing = [...hands, ['iki kişi karşılıklı, 1.', asked.filter((t) => t.c.who === 'duel' && !t.c.side)], ['iki kişi karşılıklı, 2.', asked.filter((t) => t.c.who === 'duel' && t.c.side)]] as [string, Two[]][];
  table(`1. SAHNE, 11'e 11, aynı top aynı el, ${N} tohum x 16 yer x 2 yön, ilk tohum ${FIRST}, önce (${folder ? folder : 'geri alınmış kural'}) > sonra`, RESULT, facing); table('   PASIN VE KOŞUNUN KENDİSİ (pas ona çıkınca / topu alınca)', PLAY, facing);

  // ------------------------------------------------------------------ 2. why, 3. by the way he runs
  grid('2. NEDEN, kaç kez', HOWS.map((h) => NAME[h]), ENDS.map((end) => [end, hands.map(([, L]) => two((k) => String(L.filter((t) => t[k].end === end).length)))]));
  // whether the wrong man was one the arrow could have been for, and whether a ball that was cut out had been shut off already when it left: the first is the choice, the second the way the boot has found. An open one that is cut out all the same is neither, there the rival was good
  const returns = hands.filter(([name]) => name !== NAME.other), SPARES: [string, Yes][] = [['kapalıydı (pay 0 altı)', (p) => p.spare < 0], ['dardı (0 - 0,35 sn)', (p) => p.spare >= 0 && p.spare < 0.35], ['açıktı (0,35 sn üstü)', (p) => p.spare >= 0.35]], heads = returns.map(([name]) => name), cells = (f: (L: Deed[]) => string) => returns.map(([, L]) => two((k) => f(L.map((t) => t[k]))));
  grid('   BAŞKA ADAMA GİDEN DÖNÜŞ PASI, kime, kaç kez', heads, LOST.map((who) => [who, cells((L) => String(L.filter((p) => p.lost === who).length))])); grid('   ONA ÇIKAN PAS, rakip kesti / çıkan, vuruştaki payına göre', heads, SPARES.map(([name, f]) => [name, cells((L) => { const sent = L.filter((p) => p.right && f(p)); return `${sent.filter((p) => p.end === 'rakip kesti').length}/${sent.length}`; })]));
  const short = of(...S_HOWS), entries: [string, Yes][] = [['dönüş koşusunda', (p) => p.on], ['o koşuda değil', (p) => !p.on], ['koşusu düz (25° altı)', (p) => p.entry >= 0 && p.entry < 25], ['koşusu çapraz (25-65°)', (p) => p.entry >= 25 && p.entry < 65], ['koşusu yana ya da geri', (p) => p.entry >= 65], ['duruyor', (p) => p.entry < 0]], ways: [string, Then][] = [['sonra ok düz', 'straight'], ['sonra ok içe çapraz', 'in'], ['sonra ok dışa çapraz', 'out']];
  const byWay = [...entries.map(([name, f]): [string, Two[]] => [name, short.filter((t) => f(t.old))]), ...ways.map(([name, w]): [string, Two[]] => [name, short.filter((t) => t.c.then === w)])]; table('3. KOŞTUĞU YÖNE VE SONRA TUTULAN OKA GÖRE, dört S birlikte', RESULT, byWay); table('   PASIN VE KOŞUNUN KENDİSİ', PLAY, byWay);

  // ------------------------------------------------------------------ what it comes to
  /** a picture, the one turned round and its other hands are one number: they are no different games, and the error must not look smaller than it is */
  const change = (L: Two[], f: Num) => { const M = new Map<string, number[]>(); for (const t of L) { const k = [t.c.seed, t.c.u, t.c.w, t.c.side].join(); M.set(k, [...(M.get(k) ?? []), f(t.now) - f(t.old)]); } const v = [...M.values()].map(mean); return { n: v.length, m: mean(v), e: se(v) }; };
  const told = (L: Two[], f: Yes) => { const { m, e } = change(L, (p) => +f(p)); return `${share(f)(L)}, fark ${sg(100 * m)} ± ${(100 * e).toFixed(1)}`; }, kept: Yes = (p) => p.kept;
  const runners = (...hows: How[]) => of(...hows).filter((t) => t.old.on && t.now.on), AIMS: [string, Two[], Yes][] = [[`${NAME.late}: aldı`, of('late'), got], [`${NAME.late}: 1 sn sonra bizde`, of('late'), kept], [`${NAME.ahead}: pas ona`, of('ahead'), right], [`${NAME.ahead}: aldı`, of('ahead'), got], [`${NAME.ahead}: 1 sn sonra bizde`, of('ahead'), kept],
    // the same for whoever is on a run for the return: nothing has changed for anybody else, and those only make the number smaller
    [`${NAME.ahead}, koşan: pas ona`, runners('ahead'), right], [`${NAME.late}, koşan: aldı`, runners('late'), got], ['dört S, koşan: pas ona', runners(...S_HOWS), right], ['dört S, koşan: aldı', runners(...S_HOWS), got], ['dört S, koşan: 1 sn sonra bizde', runners(...S_HOWS), kept], ['dört S, koşan: halka basarken yerinde', runners(...S_HOWS), (p) => !p.wavers]];
  console.log('\nKARAR, hedeflenen iki el ve dört S birlikte (fark iki hata payını aşarsa bir şey söylenir)'); for (const [what, L, f] of AIMS) { const { m, e } = change(L, (p) => +f(p)); console.log(`  ${(m > 2 * e && m > 0 ? 'İYİLEŞTİ' : m < -2 * e ? 'KÖTÜLEŞTİ' : 'ÖLÇÜLEMEDİ').padEnd(12)}${what.padEnd(44)}${told(L, f)}`); }

  // The ring is the one thing before the button comes up that may differ. Hardly anybody looks at it: only a man who would step out for him keeps out of the way to whoever is ringed (`shuts` in outlet.ts). So where two games part too soon the ring must have shown another man, and that is rare
  const parted = both.filter((t) => t.old.asked !== t.now.asked || t.old.root !== t.now.root), single = main.filter((t) => !t.old !== !t.now).length;
  console.log('\nDENETİM'); check('tuş bırakılana kadar iki oyun aynı, eller de', parted.every((t) => t.old.rings !== t.now.rings) && parted.length + single <= main.length * 0.005, `${both.length - parted.length} / ${both.length} çift, ${asked.length} dönüş pası, halkası başka olduğu için ayrılan ${parted.length + single}`);
  const holds = (what: string, L: Two[], f: Yes) => { const { n, m, e } = change(L, (p) => +f(p)); check(what, n > 0 && m >= -2 * e - 1e-9, told(L, f)); }; for (const [what, L, f] of AIMS) holds(`${what}, azalmaz`, L, f);
  const rest = of('first', 'look'), W = of('through', 'deep'), others = of('other'); holds('S, ilk dokunuşta ve bakıp: aldı, azalmaz', rest, got); holds('S, ilk dokunuşta ve bakıp: 1 sn sonra bizde, azalmaz', rest, kept); holds('W: aldı, azalmaz', W, got); holds('W: 1 sn sonra bizde, azalmaz', W, kept); holds('ok başkasındaysa pas başkasına, azalmaz', others, right);
  // Whoever stands on the arrow no further away than the runner keeps what was his. Behind him the runner may win, but nobody loses a pass that was right: neither the runner nor the man the arrow was put on instead of him
  const beside = [...short, ...others].filter((t) => t.old.near), same = beside.filter((t) => t.old.gets === t.now.gets).length, turned = (L: Two[]) => L.filter((t) => t.old.right && !t.now.right).length; check('okta koşandan uzak olmayan biri varken pasın adamı değişmez', beside.length > 0 && same >= beside.length * 0.99, `${same} / ${beside.length}`);
  check('doğru adama giden pas başkasına dönmez', turned(short) <= short.length * 0.01 && turned(others) <= others.length * 0.01, `koşana ${turned(short)} / ${short.length}, ok başkasındayken ${turned(others)} / ${others.length}`);
  const rolled = (k: When) => [...short, ...others].map((t) => t[k]).filter((p) => p.gets >= 0 && !p.lifted), top = (k: When) => Math.max(0, ...rolled(k).map((p) => p.ball)); check('kısa S 17 m/sn’yi geçmez', top('now') <= Math.max(17.1, top('old') + 1e-6), two((k) => top(k).toFixed(1)));
  const round = (k: When) => rolled(k).filter((p) => p.turn > 100 && !p.heel).map((p) => p.ball); check('ters yöne bakarken daha sert vurulmaz', !round('now').length || !round('old').length || mean(round('now')) <= mean(round('old')) + 0.5, `${two((k) => mean(round(k)).toFixed(1))} m/sn, ${two((k) => String(round(k).length))} pas`);
  const pace = change(short.filter((t) => t.old.got && t.now.got), (p) => p.touch), off = change(short.filter((t) => t.old.error >= 0 && t.now.error >= 0), (p) => p.error); check('koşan hızını kaybetmez', pace.m >= -Math.max(0.3, 2 * pace.e), `ilk dokunuşta ${sg(pace.m, 2)} ± ${pace.e.toFixed(2)} m/sn`); check('ilk dokunuş oktan daha çok sapmaz', off.m <= Math.max(2, 2 * off.e), `${sg(off.m)} ± ${off.e.toFixed(1)}°`);
  check('kimse bacaklarından hızlı koşmaz', Math.max(...both.map((t) => t.now.pace)) < 1.03, pc(Math.max(...both.map((t) => t.now.pace)))); const stolen = (k: When) => short.filter((t) => t[k].end === 'rakip kesti' || t[k].lostAt >= 0).length; check('savunma yine araya girer ve kapar', stolen('now') > 0, two((k) => String(stolen(k))));
  const even = (what: string, A: Two[], B: Two[]) => { const v = [A, B].map((L) => change(L, (p) => p.net)), most = 3 * hyp(v[0].e, v[1].e); check(what, v.every((x) => x.n > 0) && Math.abs(v[0].m - v[1].m) <= most + 1e-9, `net m farkı ${v.map((x) => sg(x.m, 2)).join(' / ')}, en çok ${most.toFixed(2)} ayrı`); }, duels = asked.filter((t) => t.c.who === 'duel');
  even('değişiklik iki yöne de aynı gelir', short.filter((t) => t.c.d > 0), short.filter((t) => t.c.d < 0)); even('iki kişi karşılıklı: iki tarafa da aynı gelir', duels.filter((t) => !t.c.side), duels.filter((t) => t.c.side)); holds('iki kişi karşılıklı: 1 sn sonra bizde, azalmaz', duels, kept);

  // ------------------------------------------------------------------ 4. what must not change
  const pals = both.filter((t) => t.c.who === 'pair'), cpu = [0.45, 0.76, 0.95].map((level, i): Job => ({ cpu: { level, seed: FIRST + 7 * i } })), [old, now] = [await pool<number>(cpu, OLD), await pool<number>(cpu, NOW)], twins = pals.filter((t) => t.old.print === t.now.print).length; check('iki kişi aynı takımda: adım adım aynı', pals.length > 0 && twins === pals.length, `${twins} / ${pals.length}`);
  check('bilgisayar kendi arasında: adım adım aynı', old.every((p, i) => p === now[i]), `${old.filter((p, i) => p === now[i]).length} / ${old.length} maç`); const first = alone.findIndex((c) => c.how === 'late'), start = scenes.length - again.length; check('aynı tohum aynı oyun', again.every((_, i) => JSON.stringify(is[start + i]) === JSON.stringify(is[first + i]) && JSON.stringify(was[start + i]) === JSON.stringify(was[first + i])), `${again.length} sahne iki kez`);
  if (folder) { const some = jobs.slice(0, 40), undone = (await pool<(Deed | null)[]>(some, UNDONE)).flat(), alike = undone.filter((p, i) => p?.print === was[i]?.print).length; console.log(`  bilgi: geri alınmış kural ${folder} ile ${alike} / ${undone.length} sahnede adım adım aynı`); }
  console.log(`\n${broken.length ? `${broken.length} HATA: ${broken.join('; ')}` : 'HEPSİ GEÇTİ'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); process.exitCode = broken.length ? 1 : 0;
}
