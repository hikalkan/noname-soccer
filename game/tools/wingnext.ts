// node tools/wingnext.ts [games per picture, 24] - the computer is shut in on a wing: what does the man in the crowd do when nobody is free on the other side, and what does the one do who gets the ball out of there?
// Staged on ORTA against somebody who runs at the ball, and for both sides of a match without people: towards either end, on both wings, with other luck every time. The limits are about decisions, not about results.
//  NEXT   the first ball is played for him, the way the game itself would. Only where the rivals stand when it gets to the second man is different
//  CROWD  the man out there decides himself: the other side is taken, and somebody behind him is free or nobody is
// Every limit is checked; the exit code is 1 when one of them is broken.
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { outlet, returns } from '../src/game/switchplay.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, N = Math.max(8, Number(process.argv[2]) || 24), hyp = Math.hypot, pc = (x: number) => `%${Math.round(100 * x)}`;
/** up the pitch from the middle, across it (+ = the wing with the ball), pace up the pitch and across */
type Spot = [number, number, number?, number?];
/** ten men each: four at the back, four in midfield, two up front, from the wing with the ball to the other one. `then` = where the rivals are once the first ball is on its way to (x, z) */
interface Scene { own: Spot[]; foes: Spot[]; then?: (x: number, z: number) => Spot[] }
/** What the man under test does first: `kick` = how he plays it, `up` and `over` = metres up the pitch and towards the open wing it is meant to go, `to` = who gets it, `t` = after so many seconds.
 *  `ran` = metres up the pitch he has carried it in the first second and a half, `low` = the furthest back he has been with it in that time, `gone` = how far up he was when it left his boot. `lost` = seconds until the others have it, `kept` = one of his own got that first ball,
 *  `high` = how far up his side has come with it, `shot` = it has ended with one. A picture that has not come about has t = -1 */
interface Deed { kick: string; up: number; over: number; to: number; t: number; ran: number; low: number; lost: number; kept: boolean; gone: number; high: number; shot: boolean; print: number }
interface Case { level: number | null; t: 0 | 1 }

const MAN = 4, own: Spot[] = [[-6, 13], [-13, 4], [-13, -8], [-3, -19], [4, 22, 2, 0], [2, 9], [3, -4], [9, -24], [15, 14], [15, 3]], foes: Spot[] = [[15, 21], [13.4, 14.4], [16.5, 3.5], [17, -8], [7.5, 22], [8.5, 17], [6, 9.5], [9, -2], [3, 16.8], [2, 1]];
const edit = (a: Spot[], q: Record<number, Spot>) => a.map((v, i) => q[i] ?? v), TAKEN: Record<number, Spot> = { 2: [5, -3.6], 3: [10.5, -22.5], 7: [0, -17], 9: [-5, -8] };
/** they have all stayed further up or behind him: nobody gets to the grass in front of him before he does */
const clear = (x: number, z: number): Spot[] => [[x + 22, z + 5], [x + 22, z - 4], [x + 23, z - 13], [x - 6, z + 8], [x - 9, z + 5], [x - 7, z - 3], [x + 21, z + 10], [x - 10, z + 1], [x - 12, z + 8], [x + 24, z + 1]];
/** two of them stand in front of him, and whoever is further up has somebody at his back */
const shut = (x: number, z: number): Spot[] => [[x + 5, z + 1], [x + 5.5, z - 4.5], [16, 14.5], [16, 3.2], [x + 3, z + 7], [x - 2, z + 8], [x + 8, z + 8], [x + 7, z + 11], [18, -6], [x + 11, z + 4]];
const SCENES = {
  'next: lane clear, other wing free': { own, foes, then: clear }, 'next: lane shut, other wing free': { own, foes, then: shut },
  'next: lane shut, other wing taken': { own, foes, then: (x, z) => edit(shut(x, z), { 8: [9.8, -22.6], 7: [-2, -17.4], 6: [3.5, -5.3], 9: [-11.6, -7.4] }) },
  'crowd: other wing taken, one free behind': { own, foes: edit(foes, TAKEN) },
  'crowd: nobody free, grass behind': { own, foes: [[-4.6, 13.4], [13.4, 14.4], [14.2, 3.2], [10.5, -22.5], [7.5, 22], [8.5, 17], [3.4, 9.6], [-1.6, -17.6], [9, 12.5], [-11.6, 4.4]] },
  'crowd: lane clear': { own, foes: edit(foes, { 4: [9, 11], 0: [22, 14], 5: [7, 8], 8: [-1, 17] }) },
} satisfies Record<string, Scene>;
type Name = keyof typeof SCENES;

function play(P: Scene, { level, t }: Case, end: 1 | -1, wing: 1 | -1, seed: number, span = 8): Deed {
  const s = new Sim({ half: 6000, difficulty: level ?? 0.95, seed, human: level !== null }, [0.8, 0.8]), I = newInput(), b = s.ball, jit = () => s.rng.range(-0.5, 0.5); s.dir = t ? [-end as 1 | -1, end] : [end, -end as 1 | -1]; s.set = null; s.setPhase('play'); s.now = 20; for (const p of s.ps) s.resetTo(p);
  const put = (p: Pl, [u, z, vu = 0, vz = 0]: Spot) => { Object.assign(p, { x: Math.min(F.HX - 2, Math.max(2 - F.HX, u + jit())) * end, z: Math.min(F.HZ - 1, z + jit()) * wing, vx: vu * end, vz: vz * wing }); p.face = hyp(vu, vz) > 1 ? Math.atan2(p.vx, p.vz) : (s.dir[p.team] * Math.PI) / 2; Object.assign(s.plan[p.id], { x: p.x, z: p.z, run: false }); };
  /** the same man of the picture has the same post in the team, whichever wing and end it is */
  const man = (team: number, i: number) => s.ps[team * 11 + (s.dir[team] * wing < 0 ? i + 1 : i < 4 ? 4 - i : i < 8 ? 12 - i : 18 - i)];
  for (const g of [t, 1 - t]) put(s.gk(g), [g === t ? -47 : 47, 0]); P.own.forEach((q, i) => put(man(t, i), q)); P.foes.forEach((q, i) => put(man(1 - t, i), q)); for (const p of s.ps) p.think = s.rng.range(0, 0.3);
  const first = man(t, MAN), mine = P.own.map((_, i) => man(t, i)); s.putBall(first.x + Math.sin(first.face) * 0.5, first.z + Math.cos(first.face) * 0.5); b.lastTeam = t; s.gain(first); s.had = t; s.wonAt = s.now - 9; s.events.length = 0;
  const D: Deed = { kick: '', up: 0, over: 0, to: -1, t: 99, ran: 0, low: 0, lost: 99, kept: false, print: 1, gone: 0, high: 0, shot: false }; if (P.then) D.t = -1; let me: Pl | null = P.then ? null : first, x0 = first.x, at = s.now, got: Pl | null = null, given = !P.then;
  for (let T = 0; T < 12; T += DT) {
    // the person on the other side: straight at the ball, and nothing else
    if (level !== null) { const c = s.ctrl, x = b.x - c.x, z = b.z - c.z, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = l > 3; }
    if (!given) first.think = 1;      // that ball is not his to choose
    if (!given && first.ownT > 0.3 && first.state === 'move') { outlet(s, first, 3); const q = mine[seed % 2 ? 0 : 5]; s.startKick(first, 'pass', 0.2, 0, 0, q); got = q; given = true; }
    s.step(DT, I); D.print = Math.imul(D.print ^ s.rng.s ^ Math.round(b.x * 1e4) ^ Math.imul(Math.round(b.z * 1e4), 31), 0x01000193); const o = b.owner;
    for (const e of s.events.splice(0)) {
      if (e.e !== 'kick' || e.p.team !== t) continue; if (!me && e.p === first) { const q = b.target ?? got!; P.then!(q.tx * end, q.tz * wing).forEach((f, i) => put(man(1 - t, i), f)); got = q; continue; }
      if (e.p === me && !D.kick) { const q = b.target; D.kick = b.shot ? 'shot' : e.kind; D.gone = (me.x - x0) * end; D.t = s.now - at; D.to = q ? mine.indexOf(q) : -1; const x = e.kind === 'lob' || !q ? q?.x ?? me.x : q.tx, z = e.kind === 'lob' || !q ? q?.z ?? me.z : q.tz; D.up = (x - me.x) * end; D.over = (me.z - z) * wing; got = q; }
    }
    if (!me && o && o !== first && o.team === t) { if (returns(s, o, first) >= 0) break; me = o; x0 = o.x; at = s.now; D.t = 99; }      // he has to know that it comes out of a crowd, or this is another picture
    if (me && o === me && s.now - at < 1.5) { D.ran = (me.x - x0) * end; D.low = Math.min(D.low, D.ran); } if (D.kick && o?.team === t && o !== me) D.kept = true; if (me && o?.team === t) D.high = Math.max(D.high, (o.x - x0) * end); if (b.shot?.by.team === t) D.shot = true;
    if (s.phase !== 'play' || (o && o.team !== t)) { if ((o?.team ?? s.set?.team) !== t) D.lost = me ? s.now - at : 0; break; } if (me && s.now - at > span) break;
  }
  return D;
}

const CASES: [string, Case][] = [['ORTA', { level: 0.76, t: 1 }], ['cpu 1', { level: null, t: 0 }], ['cpu 2', { level: null, t: 1 }]], TURNS = ([1, -1] as const).flatMap((end) => ([1, -1] as const).map((wing) => [end, wing] as const));
/** other luck for every end and wing: with the same one a picture turned by half a circle is the same game once more */
const run = (n: Name, c: Case) => TURNS.map(([end, wing], k) => Array.from({ length: N }, (_, i) => play(SCENES[n], c, end, wing, 3000 + k * 1000 + i * 17)));
/** far across to the open side, up the pitch with a ball or at his feet, and a ball he has thrown away */
const across = (d: Deed) => !!d.kick && d.kick !== 'shot' && d.over > 9 && d.up < d.over, onward = (d: Deed) => !across(d) && ((!!d.kick && d.up > 3 && d.over > -6) || d.ran > 5), wasted = (d: Deed) => !!d.kick && !d.kept && d.lost < 99, back = (d: Deed) => !!d.kick && d.up < -1;
/** he has not looked at what is in front of him */
const atOnce = (d: Deed) => across(d) && d.t < 0.8, mean = (a: Deed[], f: (d: Deed) => number) => a.reduce((v, d) => v + f(d), 0) / (a.length || 1), part = (a: Deed[], f: (d: Deed) => boolean) => mean(a, (d) => +f(d)), carried = (d: Deed) => (d.kick ? d.gone : d.ran), only = process.argv[3] ?? '';
const all = {} as Record<Name, Record<string, Deed[][]>>, broken: string[] = [], check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(what); console.log(`  ${ok ? 'ok   ' : 'ERROR'} ${what.padEnd(74)} ${value}`); };
for (const n of (Object.keys(SCENES) as Name[]).filter((n) => n.includes(only))) {
  all[n] = Object.fromEntries(CASES.map(([k, c]) => [k, run(n, c).map((a) => a.filter((d) => d.t >= 0))])); console.log(n);
  for (const [k] of CASES) {
    const a = all[n][k].flat(), kicks: Record<string, number> = {}; for (const d of a) { const w = d.kick ? d.kick + (d.to + 1 || '') : 'carries'; kicks[w] = (kicks[w] ?? 0) + 1; }
    console.log(`  ${k.padEnd(6)} across ${pc(part(a, across))} (at once ${pc(part(a, atOnce))}), onward ${pc(part(a, onward))}, back ${pc(part(a, back))}, wasted ${pc(part(a, wasted))}, carried back ${pc(part(a, (d) => d.low < -2))}, carried up ${mean(a, carried).toFixed(1)} m, lost in 3 s ${pc(part(a, (d) => d.lost < 3))}, in 8 s ${pc(part(a, (d) => d.lost < 8))}, side up ${mean(a, (d) => d.high).toFixed(1)} m, shot ${pc(part(a, (d) => d.shot))}, n ${a.length}   | ${Object.entries(kicks).sort((p, q) => q[1] - p[1]).slice(0, 6).map(([w, v]) => `${w} ${pc(v / a.length)}`).join(', ')}`);
  }
}
if (!only) {
  const S = (n: Name) => CASES.map(([k]) => all[n][k].flat()), cells = (n: Name) => CASES.flatMap(([k]) => all[n][k]), list = (v: number[], f: (x: number) => string = pc) => v.map(f).join(' / '), m = (x: number) => x.toFixed(1), every = (v: number[], f: (x: number) => boolean) => v.every(f); console.log(CASES.map(([k]) => k).join(' / '));
  const free = S('next: lane clear, other wing free'), ends = cells('next: lane clear, other wing free'), blocked = S('next: lane shut, other wing free'), taken = S('next: lane shut, other wing taken'), one = S('crowd: other wing taken, one free behind'), none = S('crowd: nobody free, grass behind'), down = S('crowd: lane clear');
  check('every picture comes about often enough, at both ends and on both wings', every([...ends, ...cells('next: lane shut, other wing free')].map((a) => a.length), (v) => v >= N / 4), `${Math.min(...ends.map((a) => a.length))} of ${N} at least`);
  check('lane clear: he does not send it across with his first look', every(free.map((a) => part(a, atOnce)), (v) => v < 0.5), list(free.map((a) => part(a, atOnce)))); check('lane clear: he goes up the pitch with it', every(free.map((a) => mean(a, carried)), (v) => v > 4), list(free.map((a) => mean(a, carried)), m) + ' m');
  check('towards either end and on both wings', every(ends.map((a) => mean(a, carried)), (v) => v > 2.5), list(ends.map((a) => mean(a, carried)), m) + ' m');
  check('lane shut: he still finds the other wing', every(blocked.map((a) => part(a, across)), (v) => v > 0.8), list(blocked.map((a) => part(a, across)))); check('and that ball gets there', every(blocked.map((a) => part(a, wasted)), (v) => v < 0.12), list(blocked.map((a) => part(a, wasted))));
  check('lane shut and the other wing taken: no blind ball', every(taken.map((a) => part(a, wasted)), (v) => v < 0.25), list(taken.map((a) => part(a, wasted))));
  check('shut in, other wing taken: he finds the man who stands free behind him', part(one.flat(), (d) => d.to === 0) > 0.15, `${pc(part(one.flat(), (d) => d.to === 0))} of all, ${list(one.map((a) => part(a, (d) => d.to === 0)))}`);
  check('shut in and nobody free: now and then he takes it out of there himself', none.flat().some((d) => d.low < -2), `${none.flat().filter((d) => d.low < -2).length} of ${none.flat().length}`);
  check('down the line when that is open', every(down.map((a) => part(a, onward)), (v) => v > 0.75), list(down.map((a) => part(a, onward)))); const [, c] = CASES[0], n: Name = 'next: lane clear, other wing free'; check('the same seed gives the same game', JSON.stringify(run(n, c).map((a) => a.filter((d) => d.t >= 0))) === JSON.stringify(all[n].ORTA), `${4 * N} games`);
  console.log(broken.length ? `${broken.length} BROKEN: ${broken.join(', ')}` : 'everything within the limits'); if (broken.length) process.exitCode = 1;
}
