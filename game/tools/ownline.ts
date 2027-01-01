// node tools/ownline.ts [matches] - a defender who runs back to his own line and has the ball come at him there
// node tools/ownline.ts iz [ball] - it only looks and has no limits: the balls of 3. that are still carried over the line and those a rival has taken off him and put there, or that one, step by step
// 1. what was seen in a match: a parry, and in the same step it was on the chest of the man behind the keeper, who ran into his own goal with it. A parry of a match again, and that moment from many places and at both ends
// 2. any shot that a keeper beats away with one of his own men beside him  3. a ball that man has seen coming, at every height and pace, metres in front of his line
// 4. what must not change: passes, frame by frame, and a person's say over his man  5. whole matches
// The scenes are played twice, before and after: `before` takes what the game does about it out of that one match, from outside.
// Every limit is written here on purpose, not imported from the game; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';
import { copy } from '../src/net/flow.ts';

type Side = 0 | 1;
const TRACE = process.argv[2] === 'iz', MATCHES = TRACE ? 0 : +(process.argv[2] ?? 24), /** balls of 3. */ BALLS = 6000, DT = 1 / 60, IDLE = newInput(), hyp = Math.hypot, T0 = Date.now(), /** nobody has seen anything for so long, seconds */ BLIND = 0.15;
let R = new Rng(3), bad = 0; Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };
const mid = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2);

/** a man of his own takes what comes off the gloves as if it had been played to him, at once, and goes on with it the way he was running */
function before(s: Sim, old: boolean) {
  if (!old) return; Object.assign(s.rescue, { away: () => null, leave: () => {}, home: () => false }); Object.defineProperty(s, 'stray', { get: () => false, set: () => {} }); const emit = s.emit.bind(s); s.emit = (e) => { emit(e); if (e.e !== 'kick' && s.turnedAt === s.now) s.turnedAt -= 1e-9; };      // a kick keeps its moment: a free kick is known by it
}
/** One man meets the ball without having it. `gap` = from the middle of him to where they have met; speeds in m/s, `run` = his own, `up` = the way it leaves, + = away from his goal; `inward` = that way leads between the posts.
 *  `meant` = he has turned it away, otherwise it has hit him or slipped off his foot; `head` = he was up for it */
interface Knock { t: number; gap: number; y: number; in: number; out: number; run: number; up: number; inward: boolean; meant: boolean; head: boolean }
/** tells how often somebody turns it away in his stride. It only listens */
function listen(s: Sim) { const n = { times: 0 }, away = s.rescue.away.bind(s.rescue); s.rescue.away = (p) => { const w = away(p); if (w) n.times++; return w; }; return n; }
interface Told {
  /** seconds from the gloves, or from the start, until one of his own side has the ball under control; how high it is then, and metres to the line */ got: number; y: number; at: number; knocks: Knock[];
  end: 'taşıdı' | 'sekti' | 'girdi' | 'kaleci' | 'rakip' | 'savunma' | 'korner' | 'taç' | 'boşta'; /** when that was */ T: number; /** metres it moved in one step beyond its own pace */ leap: number; /** the nearest to his line he has had it under control */ near: number; log: string;
  /** a rival has got to the ball he had: how far from the middle of that one it was then, metres, -1 = nobody has */ robbed: number; /** `rival` and what there was to see do not agree: it says so and nobody was at the ball, or it was told that one was and it still counts as carried */ odd: boolean;
}
/** The rival who was the last to touch the ball, null = it was one of side t. Whoever had it before has not carried it since, wherever it goes. Not every such touch is told, a slide into a loose ball says nothing, but the game writes each of them down here.
 *  Men touch it before it flies its step and nobody does after a goal: at the end of a step this is still the one who has sent it in */
const rival = (s: Sim, t: number) => { const p = s.ball.last; return p && p.team !== t ? p : null; };
/** side t defends, `who` is the man it is about, `I` = the arrows of the person who plays him. Three seconds, or until it is over */
function watch(s: Sim, t: Side, who: Pl, I = IDLE): Told {
  const b = s.ball, d = s.dir[t], own = (x: number) => F.HX + x * d, r: Told = { got: 9, y: 0, at: 9, knocks: [], end: 'boşta', T: 3, leap: 0, near: 99, log: '', robbed: -1, odd: false }, t0 = s.now, turns = listen(s), gain = s.gain.bind(s), /** whom the game has given the ball in this step */ took: Pl[] = []; let had = false, last: Pl | null = null, /** it was told that a rival touched it since */ foe = false;
  s.gain = (p, force) => { const his = b.owner === p; gain(p, force); if (!his && b.owner === p) took.push(p); };
  for (let i = 0; i < 180; i++) {
    const { x, y, z, vx, vy, vz } = b, held = b.owner, n = turns.times; took.length = 0; s.step(DT, I); const T = s.now - t0, o = b.owner, v = hyp(vx, vy, vz);
    if (!held && !o && s.phase === 'play') r.leap = Math.max(r.leap, hyp(b.x - x, b.y - y, b.z - z) - Math.max(v, hyp(b.vx, b.vy, b.vz)) * DT);
    const told = s.events.some((e) => (e.e === 'steal' || e.e === 'touch' || e.e === 'kick') && e.p.team !== t), by = had ? rival(s, t) : null; foe ||= told;
    if (by) { had = false; last = by; r.robbed = hyp(b.x - by.x, b.z - by.z); r.odd ||= !(told || o === by || (by.state === 'slide' && by.slideHit)); }
    const won = took.pop(); if (won && won.team === t && won.idx && b.last === won) { had = true; foe = false; last = won; }      // he has won it, and may be over the line with it before this step ends: then nobody has it any more, but it was his
    for (const e of s.events) {
      if (e.e === 'touch' && !o && e.p.team === t && e.p.idx) { const q = s.ghost(); let inward = false; for (let k = 0; k < 90; k++) { s.fly(q, DT, false); if (own(q.x) < -F.BALL) { inward = Math.abs(q.z) < F.GW && q.y < F.GH; break; } } const out = hyp(b.vx, b.vy, b.vz), run = hyp(e.p.vx, e.p.vz), meant = turns.times > n; r.knocks.push({ t: T, gap: hyp(b.x - e.p.x, b.z - e.p.z) - (meant ? 0 : (out + run) * DT) /* both have gone on for what was left of the step */, y: b.y, in: v, out, run, up: b.vx * d, inward, meant, head: e.p.state === 'kick' }); had = false; last = e.p; }
      if (e.e === 'kick') { if (e.p.team === t) { r.end = 'savunma'; r.T = T; } had = false; last = e.p; } if (e.e === 'save') { had = false; last = e.gk; }
      if (e.e === 'goal') { r.end = had ? 'taşıdı' : last?.team === t && last.idx ? 'sekti' : 'girdi'; r.odd ||= had && foe; r.T = T; } if (e.e === 'set' || (e.e === 'phase' && s.phase === 'dead')) { r.end = s.set?.kind === 'corner' ? 'korner' : 'taç'; r.T = T; }
    }
    s.events.length = 0; if (o?.team === t && o.idx) { if (r.got > 8) { r.got = T; r.y = b.y; r.at = own(b.x); } had = true; foe = false; last = o; if (Math.abs(b.z) < F.GW) r.near = Math.min(r.near, own(b.x)); }
    if (r.T < 3) break; if (o && o.team !== t) { r.end = 'rakip'; r.T = T; break; } if (o && !o.idx) { r.end = 'kaleci'; r.T = T; break; } if (o && T > r.got + 1.5) { r.end = 'savunma'; r.T = T; break; }
  }
  r.log = [s.rng.s, b.x, b.y, b.z, who.x, who.z, r.got, r.end].join(); return r;
}
const count = (a: Told[], end: Told['end']) => a.filter((r) => r.end === end).length, KNOCKS = (a: Told[]) => a.flatMap((r) => r.knocks);
const line = (name: string, a: Told[]) => {
  const g = a.map((r) => r.got).filter((x) => x < 9), k = KNOCKS(a), ends = ['savunma', 'kaleci', 'korner', 'taç', 'rakip', 'boşta', 'girdi', 'sekti', 'taşıdı'] as const;
  console.log(`  ${name.padEnd(8)} ${a.length} top | kontrol ${g.length}, en erken ${f2(Math.min(9, ...g))}, orta ${f2(mid(g))} s | çarpan/çevrilen ${k.length}: ${f1(mid(k.map((x) => x.in)))} → ${f1(mid(k.map((x) => x.out)))} m/s, sahaya ${k.filter((x) => x.up > 0).length}, kaleye ${k.filter((x) => x.inward).length} | ${ends.map((e) => `${e} ${count(a, e)}`).join(', ')}`);
};
/** a pitch with nobody on it but `who`; end 1 = side t defends the left goal */
function empty(t: Side, end: number, seed: number, old: boolean, human = false) { const s = new Sim({ half: 600, difficulty: 0.76, seed, human }, [0.8, 0.8]); before(s, old); s.dir = (end > 0) === (t === 0) ? [1, -1] : [-1, 1]; s.setPhase('play'); s.set = null; s.now = 9; s.events.length = 0; for (const p of s.ps) p.off = true; return s; }
const man = (s: Sim, t: number, idx: number) => s.ps[t * 11 + idx];
/** u = metres in front of the line of side t; `pace` = m/s towards it */
const put = (s: Sim, t: Side, p: Pl, u: number, z: number, pace = 0, across = 0) => { const d = s.dir[t]; Object.assign(p, { off: false, x: d * (u - F.HX), z, vx: -d * pace, vz: across, face: pace || across ? Math.atan2(-d * pace, across) : (Math.PI / 2) * (p.team === t ? d : -d) }); const v = hyp(pace, across); if (v) Object.assign(p, { wx: p.vx / v, wz: p.vz / v, run: v > 5 }); };

if (!TRACE) {
  console.log('1. Bir maçta gerçek bir çelme, ve o an');
  // It was seen in match 105. Whatever changes in the game leads that match elsewhere, so no step is written down here: from that match on the first parry is taken that can be that moment again. The shot, the keeper and what his gloves make of it are the match's own.
  // Only one man is put somewhere, the nearest of the keeper's own: behind the gloves and on his way home, as the one it was seen with. Which parry it is and where he runs goes by the parry and by the old rule alone, never by what the game makes of it now
  /** a match, one step before the gloves are there: that step is still to come. u, z, y = where they meet it: metres in front of the line of side t, off the middle, up; out = metres to the line when that step is over; from = metres the man was away from there */
  interface Moment { m: number; i: number; t: Side; id: number; from: number; s: Sim; u: number; z: number; y: number; out: number }
  const CHEST = 1.1, HIGH = 1.45 /* no chest takes it down any higher */, FIRST = 105, LAST = FIRST + 159, TRIES = 40;
  const play = (x: Moment, old: boolean) => { const s = copy(x.s); before(s, old); return watch(s, x.t, s.ps[x.id]); };
  /** That step once, and nobody but the keeper gets to the ball in it. Null = he does not beat a shot away, or not in front of his goal, back up the pitch and at the height of a chest */
  const gloves = (s0: Sim, t: Side) => {
    const s = copy(s0), b = s.ball, d = s.dir[t], g = s.gk(t); (s as any).touches = () => {}; s.step(DT, IDLE); const v = g.save; if (!v || !s.events.some((e) => e.e === 'save' && e.gk === g && !e.caught && !!e.by)) return null;
    const r = { u: F.HX + v.x * d, z: v.z, y: v.y, out: F.HX + b.x * d }; return r.u > 0.9 && r.u < F.SIXX && Math.abs(r.z) < F.GW && b.vx * d > 0 && b.y > CHEST && b.y < HIGH ? r : null;
  };
  /** the first two tries are the run it was seen with, from either side, the others one like it. He is nearer to his line than the ball: it comes back out and he runs in */
  const behind = (s0: Sim, t: Side, m: number, i: number, dice: Rng): Moment | null => {
    const g = gloves(s0, t); if (!g) return null; const d = s0.dir[t], far = (p: Pl) => hyp(F.HX + p.x * d - g.u, p.z - g.z), p = s0.mates(t).filter((q) => q.idx && q.state === 'move' && q.cool <= 0 && !q.leap).sort((a, b) => far(a) - far(b))[0]; if (!p) return null;
    for (let n = 0; n < TRIES; n++) {
      const s = copy(s0), q = s.ps[p.id], k = n & 1 ? 1 : -1, j = n < 2 ? 0 : 1; put(s, t, q, Math.max(0.6, g.u - 0.101 - j * dice.range(0, 0.4)), g.z + k * (0.423 + j * dice.range(-0.4, 0.2)), 5.236 + j * dice.range(-1, 2), -2.692 * k + j * dice.range(-1.5, 1.5)); q.trap = null; q.think = 0.2; Object.assign(s.plan[q.id], { x: d * (0.65 - F.HX), z: Math.max(-3, Math.min(3, q.z + q.vz * 0.3)), run: true });
      const now = gloves(s, t); if (!now || F.HX + q.x * d > now.out) continue; const x = { m, i, t, id: q.id, from: far(p), s, ...now }, r = play(x, true); if (r.got < BLIND && r.y > CHEST && r.end === 'taşıdı') return x;
    } return null;
  };
  const find = (): Moment | null => {
    for (let m = FIRST; m <= LAST; m++) {
      const dice = new Rng(9000 + m), s = new Sim({ half: 110, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 2600 + m, human: false, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), b = s.ball; s.setPhase('kickoff');
      for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) {
        if (s.phase === 'play' && !s.pk && b.shot && !b.shot.pen) { const t = (1 - b.shot.by.team) as Side, g = s.gk(t), v = g.save; if (g.state === 'dive' && v && !v.done && v.out !== 'catch' && v.out !== 'miss' && g.t + DT >= v.hit - 1e-9) { const x = behind(s, t, m, i, dice); if (x) return x; } }
        s.step(DT, IDLE); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
      }
    } return null;
  };
  const x = find(); if (!x) ok('maçta gerçek bir çelme, kendi kalesinin önünde', false, `maç ${FIRST}-${LAST} arasında yok`); else {
    const A = play(x, true), B = play(x, false), tell = (r: Told) => `kontrol ${r.got < 9 ? `${f2(r.got)} s, ${f2(r.y)} m yüksek` : 'yok'}, ${f2(r.T)} s sonra ${r.end}`;
    console.log(`  maç ${x.m}, adım ${x.i}, eldiven çizgiden ${f2(x.u)} m önde, ortadan ${f2(Math.abs(x.z))} m yanda, ${f2(x.y)} m yüksekte; arkasındaki adam no ${x.id}, ${f1(x.from)} m öteden\n  önce:  ${tell(A)}\n  sonra: ${tell(B)}`);
    ok('maçta gerçek bir çelme, kendi kalesinin önünde', x.u > 0 && x.u < 5.5 && Math.abs(x.z) < 4, `çizgiden ${f1(x.u)} m`); ok('önce aynı karede göğsündeydi, kalesine taşıyordu', A.got < BLIND && A.y > CHEST && A.end === 'taşıdı', A.end);
    ok('maçtaki an: artık aynı karede göğsünde değil, kalesine taşımaz', B.got > BLIND && B.end !== 'taşıdı' && B.end !== 'sekti', B.end); ok('aynı maç, aynı an', play(x, true).log === A.log && play(x, false).log === B.log);
  }
  /** keeper, shooter and the man behind him as they were in that step, moved a little */
  const moment = (n: number, old: boolean) => {
    R = new Rng(50 + n); const t = (n & 1) as Side, end = n & 2 ? 1 : -1, k = n & 4 ? 1 : -1, s = empty(t, end, 300 + n, old), d = s.dir[t], b = s.ball, g = s.gk(t), by = man(s, 1 - t, 6), p = man(s, t, 3), j = n < 8 ? 0 : 1, m = k * d /* the pictures of the two ends are turned, not mirrored */;
    put(s, t, by, 11.961, 3.183 * k); by.cool = 0.5; put(s, t, p, 2.442 + j * R.range(-1.2, 1.2), (0.14 + j * R.range(-1.2, 1.2)) * k, 5.236 + j * R.range(-3, 2), -2.692 * k + j * R.range(-2, 2)); put(s, t, g, 2.407, 0.46 * k);
    s.setState(g, 'dive', m < 0 ? 'gk_midx_M' : 'gk_midx'); Object.assign(g, { t: 0.2833, lock: 1.461, face: Math.atan2(d * 0.985, 0.174 * k), vx: 0.65 * d, vz: -0.952 * k, jx: 0, jz: 0 }); g.save = { kind: 'mid', side: -k, hit: 0.2923, x: d * (2.543 - F.HX), y: 1.298, z: -0.283 * k, x0: d * (2.293 - F.HX), z0: 0.658 * k, px: d * (2.413 - F.HX), pz: 0.451 * k, land: 0.596, out: 'parry', done: false, shot: true };
    Object.assign(b, { x: d * (2.768 - F.HX), y: 1.289, z: -0.204 * k, vx: -26.14 * d, vy: 1.316, vz: -9.29 * k, owner: null, last: by, lastTeam: by.team, target: null, shot: { by, t: 0.35, on: false, fine: false, dist: 12.26, pen: false } }); s.lastShot = { by, t: s.now - 0.35 }; s.turnedAt = s.now - 0.35; s.sinceKick = 0.35; return watch(s, t, p);
  }, N = 1600, all = (old: boolean) => Array.from({ length: N }, (_, n) => moment(n, old)), a = all(true), c = all(false), early = (q: Told[]) => q.filter((r) => r.got < BLIND).length; line('önce', a); line('sonra', c);
  ok('aynı an yeniden: önce göğse yapışıyordu', early(a) > N * 0.1 && count(a, 'taşıdı') > 0, `${early(a)}/${N} kontrol ${BLIND} s'den önce, ${count(a, 'taşıdı')} kendi kalesine taşıma`); ok('şimdi kimse görmediği topu kontrol etmez', !early(c), `en erken ${f2(Math.min(...c.map((r) => r.got)))} s`); ok('ve kimse onu kendi kalesine taşımaz', !count(c, 'taşıdı'), `${count(c, 'taşıdı')}/${N}`);
}

/** a shot, and one of the keeper's own men on his way back past him */
function parry(n: number, old: boolean): Told | null {
  R = new Rng(7000 + n); const t = (n & 1) as Side, s = empty(t, n & 2 ? 1 : -1, 900 + n, old), d = s.dir[t], b = s.ball, g = s.gk(t), by = man(s, 1 - t, 9), p = man(s, t, 1 + ((n >> 2) % 4)), from = R.range(9, 20), z0 = R.range(-7, 7), L = hyp(from, z0), o = 0.9 + L * 0.1, to = R.range(-3.4, 3.4), v = R.range(19, 30);
  put(s, t, by, from + 0.5, z0); by.cool = 1; put(s, t, g, (from / L) * o, (z0 / L) * o); g.react = R.range(0.1, 0.19); const near = R.range(0.3, 1.8), a = R.range(-Math.PI, Math.PI), T = hyp(from, to - z0) / v, pace = R.range(0, 6.5), across = R.range(-2.5, 2.5); put(s, t, p, Math.max(0.6, (from / L) * o + Math.cos(a) * near + pace * T), (z0 / L) * o * 0.5 + to * 0.5 + Math.sin(a) * near - across * T, pace, across);
  s.putBall(d * (from - F.HX), z0); (s as any).launch(-d * F.HX, R.range(0.2, 2.2), to, T); b.last = by; b.lastTeam = by.team; s.sinceKick = 0; s.turnedAt = s.now; b.shot = { by, t: 0, on: false, fine: false, dist: from, pen: false }; s.lastShot = { by, t: s.now }; b.y += 0.01;
  for (let i = 0; i < 90; i++) { // up to the step before the gloves: that one is the first `watch` sees
    if (g.state === 'dive' && g.save && !g.save.done && g.t + DT >= g.save.hit - 1e-9) break; s.step(DT, IDLE); s.events.length = 0; if (b.owner || s.phase !== 'play' || !b.shot) return null;
  }
  return g.save && g.save.out !== 'catch' && g.save.out !== 'miss' ? watch(s, t, p) : null;
}
if (!TRACE) {
  console.log('\n2. Kaleci çeler, savunmacı yanında');
  const N = 12000, pairs = Array.from({ length: N }, (_, n) => [parry(n, true), parry(n, false)] as const).filter((x): x is [Told, Told] => !!x[0] && !!x[1]), A = pairs.map((x) => x[0]), B = pairs.map((x) => x[1]), k = KNOCKS(B).filter((x) => x.t < BLIND && !x.head), gives = (x: Knock) => x.out - x.in - 0.7 * x.run /* he runs into it: what a body gives a ball that lies still */, w = [...k].sort((x, y) => gives(y) - gives(x))[0]; line('önce', A); line('sonra', B);
  ok('eldivenden çıkan top aynı anda kimsenin değildir', B.every((r) => r.got >= BLIND - 1e-6), `${BLIND} s'den önce kontrol ${A.filter((r) => r.got < BLIND).length} → ${B.filter((r) => r.got < BLIND).length}`); ok('çarptığı adamdan seker, ona hız katan yalnız koşusudur', k.length > 20 && gives(w) < 0 && k.filter((x) => x.in > 8).every((x) => x.out < x.in), `${k.length} sekme, orta ${f1(mid(k.map((x) => x.in)))} → ${f1(mid(k.map((x) => x.out)))}, en çok ${f1(w?.in ?? 0)} → ${f1(w?.out ?? 0)} m/s, koşusu ${f1(w?.run ?? 0)}`); ok('ona gerçekten değmiştir', k.every((x) => x.gap < 0.35), `en uzak ${f2(Math.max(0, ...k.map((x) => x.gap)))} m`);
  ok('kendi kalesine taşımaz', !count(B, 'taşıdı'), `${count(A, 'taşıdı')} → ${count(B, 'taşıdı')}`); ok('top sıçramaz', B.every((r) => r.leap < 0.02), `en çok ${f1(100 * Math.max(...B.map((r) => r.leap)))} cm`); ok('ters sekme yasak değildir ama seyrektir', count(B, 'sekti') < B.length * 0.01, `${count(A, 'sekti')} → ${count(B, 'sekti')}/${B.length}`);
}

interface Run { u: number; pace: number; y: number }
/** a rival has played it half a second ago and it comes down in front of his goal, where he will be by then. No keeper. `keys` = a person plays him: 0 = no arrow, 1 = away from his goal */
function coming(n: number, old: boolean, keys?: 0 | 1) {
  const human = keys !== undefined, I = newInput();
  R = new Rng(20000 + n); const t = (human ? 0 : n & 1) as Side, s = empty(t, n & 2 ? 1 : -1, 1500 + n, old, human), d = s.dir[t], b = s.ball, p = man(s, t, 1 + ((n >> 2) % 4)), by = man(s, 1 - t, 8), T = R.range(0.5, 0.9), u = R.range(0.8, 7), pace = R.range(2, 7.5), y = R.chance(0.4) ? 0.13 : R.range(0.2, 1.35), z = R.range(-3.4, 3.4), across = R.range(-1.5, 1.5);
  put(s, t, p, u + pace * T, z - across * T, pace, across); const a = R.range(-1.2, 1.2), D = R.range(5, 9); put(s, t, by, u + Math.cos(a) * D + 4, z + Math.sin(a) * D); by.cool = 1; s.putBall(d * (u + Math.cos(a) * D - F.HX), z + Math.sin(a) * D); (s as any).launch(d * (u - F.HX), y, z, T); b.last = by; b.lastTeam = by.team; s.turnedAt = s.now - 0.5; s.sinceKick = 0.5; if (human) { s.ctrl = p; I.mx = d * keys; }
  return { s, t, p, by, I, u, pace, y };
}
function back(n: number, old: boolean, keys?: 0 | 1): Told & Run { const { s, t, p, I, u, pace, y } = coming(n, old, keys); return { ...watch(s, t, p, I), u, pace, y }; }
interface Boot extends Told { /** it was the rival's and the game has given it back to him */ again: boolean; /** the last to touch it was one of his own side */ his: boolean }
/** A ball he carries over the line as the game was before. The last steps in front of it a boot sends it there, by the game's own hand and without a word: the rival's (`rakip`), his own (`kendi`), or the rival's and in the next step he has it again (`geri`). Between the first two nothing differs but whose boot it is.
 *  For `geri` the ball is the rival's for one whole step, and then the game gives it to him where it is, as it gives it to anybody. Only his run goes on as it was before that boot: without the ball he turns for his place at once, and whoever has just won one brakes harder (`juke`), so hardly anybody would still get to the line with it and nothing would be asked here */
function boot(n: number, whose: 'rakip' | 'kendi' | 'geri'): Boot {
  const { s, t, p, by, I } = coming(n, true), b = s.ball, d = s.dir[t], step = s.step.bind(s), run = () => ({ man: { ...p }, dr: { ...s.dr }, soft: s.soft, pace: { vx: b.vx, vy: b.vy, vz: b.vz } }); let had = false, sent = 0, again = false, was = run();
  s.step = (dt, input) => {
    had ||= b.owner === p;
    if (sent === 1 && whose === 'geri') { sent = 2; const theirs = b.last === by && !b.owner, { x, z } = p; s.gain(p, true); again = theirs && b.owner === p && b.last === p; if (again) { Object.assign(p, was.man, { x, z }); Object.assign(b, was.pace); s.dr = was.dr; s.soft = was.soft; } }
    if (!sent && had && b.last === p && F.HX + b.x * d < 0.8) { sent = 1; was = run(); const q = whose === 'kendi' ? p : by, face = q.face; q.face = Math.atan2(-d, -b.z / 10) /* a little inwards, clear of the posts */; (s as any).winBall(q, 7.5, 0); q.face = face; p.cool = 0.7; }
    step(dt, input);
  }; const r = watch(s, t, p, I); return { ...r, again, his: !rival(s, t) };
}
/** What becomes of ball n, as the game is now. It plays the very same scene and changes nothing; what it counts as is what the test says. `all` = every step from the moment before he has it, otherwise only what it comes to.
 *  With a carry it tells what his legs have done since he had it: when they have only braked and turned him, his own pace has taken it in; when they have pushed him on towards his goal again, he has run in with it */
function trail(n: number, all: boolean): string {
  const r = back(n, false), { s, t, p, by } = coming(n, false), b = s.ball, d = s.dir[t], own = (x: number) => F.HX + x * d, t0 = s.now, rows: string[] = []; let from = 0, pushed = 0;
  for (let i = 0; i < 180 && s.phase === 'play'; i++) {
    const v0 = p.vx * d, had = b.owner === p; s.step(DT, IDLE); const T = s.now - t0, v = p.vx * d, news = s.events.map((e) => e.e + ('p' in e && typeof e.p === 'object' ? (e.p.team === t ? ' (o)' : ' (rakip)') : '')); s.events.length = 0;
    if (v < v0 - 0.02) pushed++; if (b.owner === p && !had) { pushed = 0; from = Math.max(0, rows.length - 6); }
    rows.push(`      ${f2(T)} s | top ${f2(own(b.x))} ${f2(b.z)}, ${f2(b.y)} yüksek, ${f1(b.vx * d)} ${f1(b.vz)} m/s | adam ${f2(own(p.x))} ${f2(p.z)}, ${f1(v)} ${f1(p.vz)} m/s, ister ${f1(p.wx * d)} ${f1(p.wz)}, ${p.state}${p.kick ? ` ${p.kick.kind} ${f2(p.t)}` : ''} | ${b.owner === p ? (s.soft ? 'göğsünde/havada' : s.dr.free ? 'önünde, serbest' : 'ayağında') : b.owner ? 'rakipte' : 'sahipsiz'} | rakip ${f1(hyp(by.x - b.x, by.z - b.z))} m${news.length ? ` | ${news.join(', ')}` : ''}`);
  }
  const why = r.end === 'taşıdı' ? (pushed > 2 ? ', YÜRÜDÜ: aldıktan sonra bacakları onu yine kalesine itti' : ', SAVRULDU: hep frenledi, topu kendi hızı içeri götürdü') : r.end === 'girdi' && r.robbed >= 0 ? `, taşıma değil: rakip ${f1(r.robbed)} m'den topu ondan aldı, son dokunan o` : '';
  return `    top ${n}: ${r.got < 9 ? `çizgiye ${f2(r.at)} m kala aldı (${f2(r.got)} s, ${f2(r.y)} m yüksek)` : 'topu hiç almadı'}, ${f2(r.T)} s ${r.end}${why}${all ? `\n      (çizgiye uzaklık ve yan; hızlar + = kaleden uzağa)\n${rows.slice(from).join('\n')}` : ''}`;
}
if (TRACE) {
  const asked = process.argv[3], balls = asked ? [] : Array.from({ length: BALLS }, (_, n) => ({ n, r: back(n, false) })), carried = balls.filter(({ r }) => r.end === 'taşıdı'), robbed = balls.filter(({ r }) => r.end === 'girdi' && r.robbed >= 0);
  console.log(`İZ: ${asked ? `top ${asked}` : `${BALLS} topta kendi kalesine taşıma ${carried.length}, rakibin ondan alıp attığı ${robbed.length}`}`); for (const n of asked ? [+asked] : [...carried, ...robbed].slice(0, 6).map((x) => x.n)) console.log(trail(n, true));
} else {
  console.log('\n3. Gördüğü top, kendi kalesine koşarken');
  const N = BALLS, A = Array.from({ length: N }, (_, n) => back(n, true)), B = Array.from({ length: N }, (_, n) => back(n, false)), k = KNOCKS(B), turned = k.filter((x) => x.meant), took = (a: Told[]) => a.filter((r) => r.got < 9).length; line('önce', A); line('sonra', B);
  for (const [lo, hi] of [[0, 2], [2, 4], [4, 7]]) { const f = (a: (Told & Run)[]) => a.filter((r) => r.u >= lo && r.u < hi), g = f(B); console.log(`    çizgiye ${lo}-${hi} m: ${g.length} top, kontrol ${took(f(A))} → ${took(g)}, kendi kalesine taşıma ${count(f(A), 'taşıdı')} → ${count(g, 'taşıdı')}, sekme ${count(f(A), 'sekti')} → ${count(g, 'sekti')}`); }
  const worst = B.filter((r) => r.end === 'taşıdı').slice(0, 4).map((r) => `${f1(r.u)} m, ${f1(r.pace)} m/s, ${f2(r.y)} yüksek`).join('; '); ok('kendi kalesine taşımaz', count(A, 'taşıdı') > 20 && count(B, 'taşıdı') === 0, `${count(A, 'taşıdı')} → ${count(B, 'taşıdı')} ${worst}`); B.flatMap((r, n) => (r.end === 'taşıdı' ? [n] : [])).slice(0, 4).forEach((n) => console.log(trail(n, false)));
  // whose ball it was at the end, from both sides: in the scenes as they come, and with every carry of the old game played again with a boot in it
  const both = [...A, ...B], robbed = both.filter((r) => r.robbed >= 0); ok('rakip ondan aldıysa gerçekten dokunmuştur, taşıdıysa dokunmamıştır', robbed.length > 0 && !both.some((r) => r.odd) && robbed.every((r) => r.robbed < 2.1 /* a sliding boot and one step */), `${robbed.length} kez aldı, en uzak ${f2(Math.max(0, ...robbed.map((r) => r.robbed)))} m, golle biten ${count(robbed, 'girdi')}; çelişen ${both.filter((r) => r.odd).length}`);
  const C = A.flatMap((r, n) => (r.end === 'taşıdı' ? [n] : [])), [X, Y, Z] = (['rakip', 'kendi', 'geri'] as const).map((w) => C.map((n) => boot(n, w))), most = C.length / 2; ok('çizgide son dokunan rakipse taşıma değil, kendisiyse taşıma', !count(X, 'taşıdı') && count(X, 'girdi') > most && count(Y, 'taşıdı') > most, `${C.length} taşımadan rakip dokununca ${count(X, 'taşıdı')} (girdi ${count(X, 'girdi')}), kendisi dokununca ${count(Y, 'taşıdı')}`);
  // `robbed` is what `watch` has seen, `again` what the game has done, `his` who was really the last at the ball: only a carry with all of that in it counts here
  const again = Z.filter((r) => r.again), kept = again.filter((r) => r.robbed >= 0 && r.end === 'taşıdı' && r.his).length, lost = Z.filter((r) => r.end === 'girdi'), amiss = [...X, ...Y, ...Z].filter((r) => (r.end === 'girdi' && r.his) || (r.end === 'taşıdı' && !r.his)).length;
  ok('rakipten geri aldıysa top yine onundur, girerse taşıma', kept > most && !amiss, `${C.length} toptan rakip dokundu ${Z.filter((r) => r.robbed >= 0).length}, geri aldı ${again.length}, sonra taşıdı ${kept}, girdi ${lost.length} (geri alamadan ${lost.filter((r) => !r.again).length}), sekti ${count(Z, 'sekti')}, girmedi ${Z.length - count(Z, 'taşıdı') - lost.length - count(Z, 'sekti')}; son dokunanla çelişen ${amiss}`);
  ok('yer varsa topu yine kontrol eder', took(B.filter((r) => r.u > 4)) > took(A.filter((r) => r.u > 4)) * 0.9, `4 m'den uzakta ${took(A.filter((r) => r.u > 4))} → ${took(B.filter((r) => r.u > 4))}`); ok('yer yoksa topu koşarken çevirir, kalesine değil', turned.length > N * 0.02 && turned.every((x) => !x.inward), `${turned.length} çevirme, ${turned.filter((x) => x.up > 0.5).length} sahaya, ${turned.filter((x) => x.up <= 0.5).length} yana, kaleye ${turned.filter((x) => x.inward).length}; topla ilk teması ${f2(mid(turned.map((x) => x.t)))} s`); ok('bir ayağın, göğsün verebileceği hızla', turned.every((x) => x.out < (x.y > 1.2 ? 6.5 : 9.5)), `orta ${f1(mid(turned.map((x) => x.out)))}, en çok ${f1(Math.max(...turned.map((x) => x.out)))} m/s`); ok('uzaktan dokunmaz, top sıçramaz', k.every((x) => x.gap < 0.95) && B.every((r) => r.leap < 0.02), `en uzak ${f2(Math.max(...k.map((x) => x.gap)))} m, sıçrama ${f1(100 * Math.max(...B.map((r) => r.leap)))} cm`);
  const share = [0, 2].map((e) => B.filter((r, n) => (n & 2) === e && r.end === 'korner').length); ok('iki kalede aynı', Math.abs(share[0] - share[1]) < 3 * Math.sqrt(share[0] + share[1] + 1), `korner ${share.join(' ve ')}`); ok('aynı tohum, aynı sahne', B.every((r, n) => n % 50 || back(n, false).log === r.log), `${N / 50} sahne`);
}

if (!TRACE) {
  console.log('\n4. Değişmeyenler');
  /** one of his own plays it to him: along the grass, in the air, into his run, anywhere on the pitch */
  const pass = (n: number, old: boolean) => { R = new Rng(40000 + n); const t = (n & 1) as Side, s = empty(t, n & 2 ? 1 : -1, 2500 + n, old, !!(n & 4) && !t), p = man(s, t, 1 + (n % 10)), by = man(s, t, n % 10 === 5 ? 7 : 6), u = R.range(12, 92), z = R.range(-24, 24), a = R.range(-3.1, 3.1), D = R.range(5, 16); put(s, t, p, u, z, R.range(-7, 7), R.range(-3, 3)); put(s, t, by, Math.max(3, Math.min(97, u + Math.cos(a) * D)), Math.max(-30, Math.min(30, z + Math.sin(a) * D))); s.putBall(by.x, by.z); s.gain(by); by.think = 9; by.face = Math.atan2(p.x - by.x, p.z - by.z); s.startKick(by, (['pass', 'lob', 'through'] as const)[n % 3], 0.4, 0, 0, p); return watch(s, t, p); };
  const N = 1500, A = Array.from({ length: N }, (_, n) => pass(n, true)), B = Array.from({ length: N }, (_, n) => pass(n, false)); ok('pasın alınışı kare kare aynı', A.every((r, n) => r.log === B[n].log), `${A.filter((r, n) => r.log !== B[n].log).length} fark, ${N} pas`);
  // a person's man: nobody turns the ball away for him, he only no longer runs after what he pushes along himself
  for (const [name, keys] of [['ok basılı değilken', 0], ['ok kaleden uzağa basılıyken', 1]] as const) { const M = 2000, H = Array.from({ length: M }, (_, n) => back(n, true, keys)), K = Array.from({ length: M }, (_, n) => back(n, false, keys)); ok(`kişinin adamı, ${name}`, count(K, 'taşıdı') <= count(H, 'taşıdı') * 0.6 && !KNOCKS(K).some((x) => x.meant) && K.filter((r) => r.got < 9).length === H.filter((r) => r.got < 9).length, `${M} top, kontrol ${H.filter((r) => r.got < 9).length} → ${K.filter((r) => r.got < 9).length}, kendi kalesine taşıma ${count(H, 'taşıdı')} → ${count(K, 'taşıdı')}, onun yerine çevrilen ${KNOCKS(K).filter((x) => x.meant).length}`); }
}

if (!TRACE) {
  console.log(`\n5. Maçlar (${MATCHES})`);
  const play = (old: boolean) => {
    const sum = { goals: 0, shots: 0, parried: 0, early: 0, stuck: 0, carried: [] as string[], own: 0, away: 0, fists: 0 }; for (let m = 0; m < MATCHES; m++) {
      R = new Rng(500 + m); const s = new Sim({ half: 110, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 2600 + m, human: false, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), b = s.ball; before(s, old); const turns = listen(s); s.setPhase('kickoff'); let had: Pl | null = null, by = -1, at = -9;
      for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) {
        s.step(DT, IDLE); const o = b.owner; if (had && rival(s, had.team)) had = null; for (const e of s.events) { if (e.e === 'save' && !e.caught) { sum.parried++; if (e.kind === 'punch') sum.fists++; by = e.gk.team; at = s.now; had = null; } else if (e.e === 'kick' || (e.e === 'touch' && !o)) { by = -1; had = null; } if (e.e === 'kick' && b.shot?.by === e.p) sum.shots++; if (e.e === 'goal') { sum.goals++; if (e.own) sum.own++; if (had && had.team !== e.team) sum.carried.push(`maç ${m}, adım ${i}, no ${had.id}`); } }
        if (o) { had = o; if (o.idx && by === o.team) { if (s.now - at < BLIND) sum.early++; if (s.now === at) sum.stuck++; } by = -1; } s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
      } sum.away += turns.times;
    } console.log(`  ${old ? 'önce ' : 'sonra'} ${sum.shots} şut, ${sum.goals} gol (${sum.own} kendi kalesine), ${sum.parried} çelme (${sum.fists} yumruk), ${BLIND} s içinde kendi adamında ${sum.early}, aynı karede ${sum.stuck}, çizgisinde çevirdiği ${sum.away}, kendi kalesine taşınan ${sum.carried.length} ${sum.carried.join('; ')}`); return sum;
  }, A = play(true), B = play(false);
  ok('çelinen top kendi adamına yapışmaz, kimse kalesine taşımaz', !B.early && !B.stuck && !B.carried.length, `${B.early} erken, ${B.carried.length} taşıma`); ok('gol ve şut sayısı aynı düzeyde', Math.abs(A.goals - B.goals) < 2.5 * Math.sqrt(A.goals + B.goals + 1) && Math.abs(A.shots - B.shots) < 2.5 * Math.sqrt(A.shots + B.shots + 1), `${A.shots} şut ${A.goals} gol → ${B.shots} şut ${B.goals} gol`);
}
if (!TRACE) console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
