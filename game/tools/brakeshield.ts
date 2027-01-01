// node tools/brakeshield.ts [matches per row, 6] - the arrow is let go with a rival at hand: when is there a body between him and the ball, and what is it worth until then?
// 1. a rival level with him leans in and he lets go at full pace: no shield before his feet are planted, no ball pulled through him, and he stops as quickly as ever
// 2. a man who stands: his body is between them by the time they touch, whichever side the rival comes from, and nobody gets behind the back of it for nothing
// 3. a stop in good time sends the pursuer past; a stop too late leaves the ball open to a boot from the side it lies on
// 4. tapping the arrow or E at pace, a stick that trembles, arrows tapped on the spot: none of it is a shield for free, and none of it holds for ever
// 5. the ball has gone, or has rolled out of reach: so has the shield. A second rival on the open side does not feel the first one's back
// 6. the same fingers in either seat, towards either goal, on either side; whole matches of two people with 22 men on the pitch, twice the same
// Everything goes through arrows and buttons, both men are played by people unless a line says otherwise. The file runs on older versions as well:
// WAS = what it measured when letting go with a rival at his shoulder was a full shield in the very same step, whatever his pace. The exit code is 1 when a limit is broken.
import { Rng } from '../src/core/math.ts';
import * as carry from '../src/game/dribble.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 6), DT = 1 / 60, LATE = 12 /* steps until a person has seen something */, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(), rules = carry as { hides?: (S: Sim, o: Pl, q: Pl) => number }; let bad = 0;
const check = (what: string, ok: boolean, value: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what.padEnd(70)} ${value}`); }, head = (t: string) => console.log('\n' + t);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity), share = <T>(a: T[], f: (x: T) => boolean) => a.filter(f).length / (a.length || 1);
const pc = (x: number) => `${Math.round(100 * x)}%`, f2 = (x: number) => x.toFixed(2), f1 = (x: number) => x.toFixed(1), hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on && q.down ? q.t + DT : 0; q.down = on; };
/** the same lines on the code from before, see above */
const WAS = {
  fast: { sprint: 1, jog: 1 }, step: 1, pull: { sprint: 10, jog: 6.1 }, swing: { sprint: 71, jog: 38 }, stop: { sprint: 0.26, jog: 0.17 }, open: 1, away: [1, 1, 1, 0.67], late: [0.5, 0.5, 0.45], stood: 0.1, cpu: [[0.07, 0.88], [0, 0.63]],
  tap: { arrow: 0.81, both: 0.81, E: 0 }, hold: { rest: [0, 0], tremble: [1, 0], creeps: [0.17, 0], taps: [1, 0.92] }, gone: 0.69, out: 0.86, both: 0.96, match: 1250 / 20172, drag: 10,
};

// ------------------------------------------------------------------ two people, turned round so that the one on the ball attacks to the right and the rival is on his left (+z)
interface Do { x: number; z: number; E?: boolean; act?: BtnName | '' }
interface View { me: [number, number]; man: [number, number]; ball: [number, number]; v: number }
type Hand = (v: View, t: number) => Do;
/** where the rival starts, seen from him: metres ahead, metres to the side */
interface Plot { at: [number, number]; pace: number; T: number; hand: Hand; foe: Hand; seat?: 0 | 1; flip?: boolean; side?: 1 | -1; ph?: number; seed?: number; face?: number; sees?: number; more?: (S: Sim, p: Pl, q: Pl, k: number, out: (x: number, z: number) => [number, number]) => void; /** the rival is a computer's man, on ZOR */ cpu?: boolean; /** he stands there at the start and looks at him */ waits?: boolean }
interface Frame { t: number; x: number; z: number; v: number; /** pace of his own legs, without what the rival pushes him along */ own: number; shield: number; poise: number; press: number; gap: number; /** degrees the ball lies off the way he runs, and off the rival */ off: number; foeOff: number; /** m/s of the ball, seen from him */ pull: number; foe: number; fx: number; mine: boolean; theirs: boolean; foul: boolean; face: number }
const REST: Do = { x: 0, z: 0 }, way = (a: readonly number[], b: readonly number[]) => { const x = b[0] - a[0], z = b[1] - a[1], l = hyp(x, z); return { x: x / (l || 1), z: z / (l || 1), l }; };
function play(o: Plot): Frame[] {
  const seat = o.seat ?? 0, S = new Sim({ half: 6000, difficulty: o.cpu ? 0.95 : 0.76, seed: o.seed ?? 11, human: true, seats: o.cpu ? [seat] : [0, 1] }, [0.8, 0.8]), two = [S.ps[7], S.ps[18]], p = two[seat], q = two[1 - seat], b = S.ball, I = [newInput(), newInput()], out: Frame[] = [], past: View[] = []; if (o.flip) S.dir = [-1, 1];
  const d = S.dir[p.team], s = o.side ?? 1, to = (x: number, z: number): [number, number] => [x * d, z * s], face = (o.face ?? Math.PI / 2); S.set = null; S.phase = 'play'; S.people.all.forEach((c) => { c.man = two[c.team]; });
  for (const m of S.ps) { S.resetPl(m); m.off = m !== p && m !== q; } for (const m of two) Object.assign(m, { power: 1, speed: 1, skill: 0.8, ph: o.ph ?? 0 }); const turned = (a: number) => Math.atan2(Math.sin(a) * d, Math.cos(a) * s);
  Object.assign(p, { x: -20 * d, z: 0, vx: o.pace * d, vz: 0, face: turned(face) }); Object.assign(q, { x: (-20 + o.at[0]) * d, z: o.at[1] * s, vx: o.waits ? 0 : o.pace * d, vz: 0, face: o.pace && !o.waits ? turned(Math.PI / 2) : Math.atan2(-o.at[0] * d, -o.at[1] * s) }); S.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); S.gain(p); p.ownT = 1; S.sinceKick = 3; S.now = 1; S.events.length = 0;
  for (let k = 0; k < Math.round(o.T * 60); k++) {
    const t = k * DT, see = (a: Pl, c: Pl): View => ({ me: [a.x * d, a.z * s], man: [c.x * d, c.z * s], ball: [b.x * d, b.z * s], v: hyp(a.vx, a.vz) }); past.push(see(q, p)); const seen = past[Math.max(0, k - (o.sees ?? LATE))];
    for (const [i, h] of [[seat, o.hand(see(p, q), t)], [1 - seat, o.foe(seen, t)]] as const) { [I[i].mx, I[i].mz] = to(h.x, h.z); I[i].sprint = !!h.E; for (const n of BTNS) hold(I[i], n, n === h.act); }
    o.more?.(S, p, q, k, to); const gx = b.x - p.x, gz = b.z - p.z; S.step(DT, o.cpu ? [I[seat]] : I); const nx = b.x - p.x, nz = b.z - p.z, v = hyp(p.vx, p.vz), h = Math.atan2(nx, nz), E = S.events.splice(0);
    out.push({ t, x: p.x * d, z: p.z * s, v, own: hyp(p.vx - p.rub.px, p.vz - p.rub.pz), shield: p.shield, poise: p.rub.poise, press: p.rub.press, gap: hyp(nx, nz), off: v > 0.3 ? DEG * Math.abs(wrap(h - Math.atan2(p.vx, p.vz))) : 0, foeOff: DEG * Math.abs(wrap(h - Math.atan2(q.x - p.x, q.z - p.z))), pull: hyp(nx - gx, nz - gz) / DT, foe: hyp(q.x - p.x, q.z - p.z), fx: (q.x - p.x) * d, mine: b.owner === p, theirs: b.owner?.team === q.team, foul: E.some((e) => e.e === 'foul'), face: Math.atan2(Math.sin(p.face) * d, Math.cos(p.face) * s) });
    if (S.phase !== 'play') break;
  }
  return out;
}
const PH = [0, 1, 2, 3, 4, 5].map((i) => i / 6), SEATS = [0, 1] as const, ENDS = [false, true], SIDES = [1, -1] as const;
/** every seat, goal and side, in every phase of the stride */
const grid = (o: Plot, phases = PH): Frame[][] => SEATS.flatMap((seat) => ENDS.flatMap((flip) => SIDES.flatMap((side) => phases.map((ph, i) => play({ ...o, seat, flip, side, ph, seed: 31 + i * 17 })))));
/** he runs level with him and leans in, and does not see at once that the other one has stopped */
const level = (E: boolean, act?: (t: number) => boolean): Hand => (v, t) => { const w = way(v.me, v.man), on = act?.(t) ? 'tackle' : ''; return w.x < -0.35 || v.man[0] - v.me[0] < -0.5 ? { x: w.x, z: w.z, act: on } : { x: 1, z: -0.35, E, act: on }; };
const straight = (act: (v: View, t: number) => boolean = () => false): Hand => (v, t) => { const w = way(v.me, v.man); return { x: w.x, z: w.z, E: w.l > 3, act: act(v, t) ? 'tackle' : '' }; };

head('1. He lets go of everything with a rival leaning on him');
const GO = 0.5, stops = (E: boolean): Hand => (_, t) => (t < GO ? { x: 1, z: 0, E } : REST), since = (f: Frame[], t = GO) => f.filter((x) => x.t >= t - 1e-6), PACES = [['sprint', true, 8], ['jog', false, 5.5]] as const;
for (const [name, E, pace] of PACES) {
  const whole = grid({ at: [0, 0.95], pace, T: 1.3, hand: stops(E), foe: level(E) }), a = whole.map((f) => since(f)), alone = grid({ at: [-14, 8], pace, T: 1.3, hand: stops(E), foe: () => REST }).map((f) => since(f)), fast = (F: Frame[][]) => F.flatMap((f) => f.filter((x) => x.own > 4.5 && x.mine)), halt = (F: Frame[][]) => mean(F.map((f) => (f.find((x) => x.own < 1.5)?.t ?? 9) - GO));
  const top = most(fast(a).map((x) => x.shield)), pull = most(fast(a).map((x) => x.pull)), free = most(fast(alone).map((x) => x.pull)), swing = most(fast(a).map((x) => x.off)), up = most(whole.flatMap((f) => f.slice(1).map((x, i) => x.shield - f[i].shield)));
  check(`${name}: no shield while he still runs faster than 4.5 m/s`, top < 0.1, `${f2(top)}, was ${f2(WAS.fast[name])}`);
  check(`${name}: it grows with his feet under him, never in one step`, up < 0.25, `${f2(up)} a step at most, was ${f2(WAS.step)}`);
  check(`${name}: his foot draws the ball in no harder than without a rival`, pull < Math.max(free, 2) + 1, `${f1(pull)} m/s seen from him, alone ${f1(free)}, was ${f1(WAS.pull[name])}`);
  check(`${name}: at pace the ball stays in front of him`, swing < 35, `${swing.toFixed(0)} degrees off his way at most, was ${WAS.swing[name]}`);
  const with_ = halt(a), lone = halt(alone); check(`${name}: he stops as quickly as ever`, with_ < WAS.stop[name] + 0.03 && lone < WAS.stop[name] + 0.03, `${f2(with_)} s, alone ${f2(lone)} s, was ${f2(WAS.stop[name])} s`);
  const set = a.map((f) => f.find((x) => x.shield > 0.8)).filter((x) => !!x); check(`${name}: once he stands he shields it`, set.length >= 0.9 * a.length && mean(set.map((x) => x.t - GO)) < 0.55, `${pc(set.length / a.length)} of them, ${f2(mean(set.map((x) => x.t - GO)))} s after he let go`);
}

head('2. A man who stands with it');
for (const [name, x, z] of [['from in front', 4, 0.01], ['from the side', 0, 4], ['from behind', -4, 0.01]] as const) {
  const a = grid({ at: [x, z], pace: 0, T: 2.2, hand: () => REST, foe: straight() }), met = a.map((f) => f.find((q) => q.foe < 1.05)?.t ?? 9), set = a.map((f) => f.find((q) => q.shield > 0.8 && q.foeOff > 120)?.t ?? 9), late = set.map((x, i) => x - met[i]), on = a.map((f, i) => f.filter((q) => q.t > met[i] + 0.25 && q.t < met[i] + 0.6)), open = most(a.flatMap((f) => f.filter((q) => q.foe < 1.3 && q.foeOff < 85).map((q) => q.shield)));
  check(`${name}: his body is in between as the two touch`, most(late) < 0.2, `${f2(mean(late))} s after it, ${f2(most(late))} s at most`); check(`${name}: and no shield while the ball lies open to him`, open < 0.35, open < 0 ? 'it never does' : `${f2(open)}, was ${f2(WAS.open)}`);
  check(`${name}: then he keeps it there against a chest`, share(on, (f) => f.length > 0 && mean(f.map((q) => q.shield)) > 0.7 && f.every((q) => q.mine)) >= 0.9, `${pc(share(on, (f) => f.every((q) => q.mine)))} still have it, shield ${f2(mean(on.flatMap((f) => f.map((q) => q.shield))))}`);
}

head('3. In good time and too late');
const D = [1.2, 1.6, 2, 2.6], chase = straight((v, t) => t > GO && way(v.me, v.ball).l < 1.3 && Math.floor(t * 60) % 30 < 5), runs: Hand = (v, t) => ({ ...chase(v, t), E: true });
/** he is chased, stops, and is off to the side the other one is not on */
const wrong = D.map((d) => grid({ at: [-d, 0.35], pace: 8, T: 1.9, hand: (v, t) => (t < GO ? { x: 1, z: 0, E: true } : t < GO + 0.35 ? REST : { x: -0.5, z: v.man[1] > v.me[1] ? -0.87 : 0.87 }), foe: runs })), free = (f: Frame[]) => f.length > 100 && f.at(-1)!.mine && most(since(f, GO + 0.35).map((x) => x.foe)) > 1.5, kept = wrong.map((F) => share(F, free)), by = wrong.map((F) => mean(F.map((f) => most(since(f).map((x) => x.fx)))));
D.forEach((d, i) => console.log(`       rival ${f1(d)} m behind: ${pc(kept[i])} get away with the ball, was ${pc(WAS.away[i])}; he runs ${f1(by[i])} m past`));
check('a stop in good time sends the pursuer past', mean(by.slice(1)) > 0.5 && mean(kept.slice(1)) >= mean(WAS.away.slice(1)) - 0.05 && mean(kept.slice(1)) > 0.6, `${pc(mean(kept.slice(1)))} of those from 1.6 m on get away, was ${pc(mean(WAS.away.slice(1)))}`);
/** somebody waits in front of him, a step beside his way, and goes for it with a boot so many steps after he has let go */
const TENTHS = Array.from({ length: 10 }, (_, i) => i / 10), BOOT = [3, 6, 10], lost = (F: Frame[][], at: number, long: number) => share(F, (f) => since(f, at).some((x) => x.theirs && x.t < at + long)), boot = (n: number, hand: Hand) => grid({ at: [5.6, 0.9], pace: 8, waits: true, T: GO + 0.8, sees: 0, hand, foe: (v, t) => { const b = way(v.me, v.ball), k = Math.round((t - GO) * 60); return k < n ? REST : { x: b.x, z: b.z, act: k < n + 5 ? 'tackle' : '' }; } }, TENTHS);
const late = BOOT.map((n) => lost(boot(n, stops(true)), GO, 0.6)), stood = lost(grid({ at: [-3, 0.01], pace: 0, T: 2.1, hand: () => REST, foe: straight((_, t) => t > 1.2 && t < 1.3) }, TENTHS), 1.2, 0.6);
BOOT.forEach((n, i) => console.log(`       boot from the side of the ball, ${n} steps after he let go: ${pc(late[i])} lose it, was ${pc(WAS.late[i])}`));
check('too late at full pace is no wall: whoever is on the side of the ball gets it', mean(late) >= mean(WAS.late) && mean(late) > 0.4, `${pc(mean(late))}, was ${pc(mean(WAS.late))}`);
check('the same boot in the back of a man who stands there seldom does', stood < mean(late) - 0.2, `${pc(stood)}, was ${pc(WAS.stood)}`);
{ // the computer's man, and he only stops and stands: how long does he keep it?
  const F = ([['beside him', 0, 0.95], ['2 m behind him', -2, 0.3]] as const).map(([name, x, z], i) => { const F = grid({ at: [x, z], pace: 8, T: 4.2, cpu: true, hand: stops(true), foe: () => REST }, Array.from({ length: 30 }, (_, k) => k / 30)), q = [0.8, 3.6].map((long) => lost(F, GO, long)); console.log(`       a computer's man ${name}: ${pc(q[0])} lose it within 0.8 s, ${pc(q[1])} within 3.6 s, was ${WAS.cpu[i].map(pc).join(' and ')}`); return q; });
  check('against the computer a good stop is worth more than a late one, and none is for ever', F[1][0] < F[0][0] && F[1][1] > 0.2, `${pc(F[1][0])} against ${pc(F[0][0])}`); }

head('4. Tapping and trembling');
/** E and arrow for so many steps of each round, a rival leaning on him all the while */
const taps = (round: number, off: number, what: 'arrow' | 'both' | 'E'): Hand => (_, t) => { const up = t > 0.3 && Math.floor(t * 60) % round < off; return up && what !== 'E' ? { ...REST, E: what === 'arrow' } : { x: 1, z: 0, E: !up }; };
for (const what of ['arrow', 'both', 'E'] as const) { const a = [[6, 1], [9, 2], [14, 4], [20, 6]].flatMap(([n, k]) => grid({ at: [0, 0.95], pace: 8, T: 2.3, hand: taps(n, k, what), foe: level(true) }, [0, 0.33, 0.66])), free = a.flatMap((f) => since(f, 0.4).filter((x) => x.mine && x.own > 4.5)), v = mean(free.map((x) => x.shield)); check(`${{ arrow: 'the arrow', both: 'arrow and E', E: 'E alone' }[what]} tapped at a run is no shield`, v < 0.05 && most(free.map((x) => x.shield)) < 0.3, `${f2(v)} on average, ${f2(most(free.map((x) => x.shield)))} at most, was ${f2(WAS.tap[what])} on average`); }
{ // he only wants to stand there for ever
  const LIMIT = 14, modes: [keyof typeof WAS.hold, string, Hand][] = [['rest', 'hands off', () => REST], ['creeps', 'a stick held a little out of its rest', () => ({ x: 0.16, z: 0 })], ['tremble', 'a stick that trembles round its rest', (_, t) => { const k = Math.round(t * 60); return { x: k % 2 ? 0.16 : 0.13, z: k % 3 ? 0.02 : -0.02 }; }], ['taps', 'arrows tapped on the spot, 7 a second', (_, t) => { const k = Math.round(t * 60); return k % 9 < 3 ? { x: k % 18 < 9 ? 1 : -1, z: 0 } : REST; }]];
  let plain = 0; for (const [key, name, hand] of modes) for (const [who, foe] of [['walks round him, no button', null], ['holds D at him', straight(() => true)]] as const) {
    const round: Hand = (v) => { const b = way(v.me, v.ball), m = way(v.me, v.man), shut = b.l > m.l * 0.9 && b.x * m.x + b.z * m.z > 0.8; if (!shut || m.l > 2) return m.l > 2 ? { x: m.x, z: m.z } : { x: b.x, z: b.z }; const x = -m.z + m.x * 0.1, z = m.x + m.z * 0.1, l = hyp(x, z); return { x: x / l, z: z / l }; };
    const a = grid({ at: [-3, 0.4], pace: 0, T: LIMIT, hand, foe: foe ?? round }, [0, 0.33, 0.66]), t = a.map((f) => f.find((x) => x.theirs || x.foul)?.t ?? LIMIT), long = share(t, (x) => x > 10), said = `${f1(mean(t))} s, ${pc(long)} longer than 10 s, was ${pc(WAS.hold[key][+!!foe])}`; if (key === 'creeps' && !foe) { plain = long; console.log(`       ${name}, he ${who}: ${said}. That is only a slow walk`); } else check(`${name}, he ${who}: not for ever`, long <= (foe ? 0.05 : plain + 0.05), said);
  }
}

head('5. No ball, no shield');
{ let stale = 0, n = 0; grid({ at: [-2.5, 0.01], pace: 0, T: 2.4, hand: (_, t) => (t < 1.2 ? REST : { x: 0.3, z: -1, act: t < 1.3 ? 'pass' : '' }), foe: straight(), more: (S, p) => { if (S.ball.owner !== p && S.ball.last === p) { n++; stale = Math.max(stale, p.shield); } } }); check('he has played it: nothing is left of it', n > 0 && stale === 0, `${f2(stale)} in ${n} steps, was ${f2(WAS.gone)}`); }
{ let far = 0, n = 0; for (const seat of SEATS) for (const flip of ENDS) for (const side of SIDES) play({ at: [-1.2, 0.8], pace: 0, seat, flip, side, T: 2, hand: () => REST, foe: straight(), more: (S, p, _q, k, to) => { if (k === 70) { const [x, z] = to(1.5, -0.6); S.ball.x = p.x + x; S.ball.z = p.z + z; } /* it has come off somebody and lies out of his reach */ if (k > 71 && S.ball.owner === p && hyp(S.ball.x - p.x, S.ball.z - p.z) > 1) { n++; if (k > 92) far = Math.max(far, p.shield); } } }); check('it has rolled out of reach: a third of a second later nothing is left', far < 0.05, `${f2(far)}, ${n} steps out of reach, was ${f2(WAS.out)}`); }
{ // one rival at his back, and a second one of the same side right at the ball. Older versions know one number for both
  const R: number[][] = []; for (const seat of SEATS) for (const side of SIDES) play({ at: [-2.2, 0.01], pace: 0, seat, side, T: 1.3, hand: () => REST, foe: straight(), more: (S, p, q, k) => { if (k !== 70) return; const m = S.ps[q.id + 1], b = S.ball, l = hyp(b.x - p.x, b.z - p.z) || 1; m.x = p.x + ((b.x - p.x) / l) * 1.2; m.z = p.z + ((b.z - p.z) / l) * 1.2; R.push([q, m].map((r) => (rules.hides ? rules.hides(S, p, r) : p.shield))); } });
  check('a shield has one side: a second rival at the ball does not feel it', R.every(([a, c]) => a > 0.7 && c === 0), `${f2(mean(R.map((r) => r[0])))} for the man at his back, ${f2(mean(R.map((r) => r[1])))} for the one at the ball, was ${f2(WAS.both)}`); }

head('6. Either seat, either goal, either side, and whole matches');
{ const o: Plot = { at: [0, 0.95], pace: 8, T: 1.1, ph: 0.3, hand: stops(true), foe: level(true) }, base = play(o), gap = (a: Frame[]) => most(a.map((x, i) => Math.max(Math.abs(x.x - base[i].x), Math.abs(x.z - base[i].z), Math.abs(x.shield - base[i].shield), Math.abs(x.gap - base[i].gap)))), goal = gap(play({ ...o, flip: true, side: -1 }));
  check('turned to the other goal it is the same stop', goal < 1e-6, `${goal.toExponential(0)}`); const seat = gap(play({ ...o, seat: 1 })); check('from the other seat it is the same stop', seat < 0.12, `${f2(seat)} at most, one man steps before the other`);
  const win = (i: 0 | 1) => share(SEATS.flatMap((s) => (s === i ? wrong.flatMap((F) => F.slice(s * F.length / 2, (s + 1) * F.length / 2)) : [])), free); check('P1 and P2 get away equally often', Math.abs(win(0) - win(1)) < 0.12, `${pc(win(0))} / ${pc(win(1))}`); }
/** both people do the same: they run, now and then they let go for a moment, and they go for the ball when they have not got it */
function match(seed: number) {
  const S = new Sim({ half: 90, difficulty: 0.76, seed, human: true, seats: [0, 1] }, [0.8, 0.8]), I = [newInput(), newInput()], R = [new Rng(seed * 7 + 1), new Rng(seed * 7 + 2)], P = S.people.all, b = S.ball, r = { n: 0, steps: 0, fast: 0, still: 0, pull: 0, own: [0, 0], won: [0, 0], ms: 0, hash: 2166136261 }, rest = [0, 0], go = [0, 0], last = [0, 0], wz = [0, 0]; S.setPhase('kickoff');
  const t0 = performance.now(); for (let k = 0; k < 60 * 80; k++) {
    for (const i of SEATS) { const m = P[i].man, mine = b.owner === m, d = S.dir[i], q = I[i]; if (k >= go[i]) { go[i] = k + R[i].int(20, 70); wz[i] = R[i].range(-0.8, 0.8); rest[i] = R[i].chance(0.5) ? k + R[i].int(3, 30) : 0; } const w = way([m.x, m.z], [b.x, b.z]); let x = mine ? d : w.x, z = mine ? wz[i] : w.z; if (mine && k < rest[i]) x = z = 0; const l = Math.max(1, hyp(x, z)); q.mx = x / l; q.mz = z / l; q.sprint = !(mine && k < rest[i]); const near = !mine && w.l < 1.6, act: BtnName | '' = S.phase !== 'play' ? (k % 40 < 5 ? 'pass' : '') : mine ? (k - last[i] > 150 ? 'pass' : '') : near && k % 40 < 5 ? 'tackle' : ''; if (!mine) last[i] = k; for (const n of BTNS) hold(q, n, n === act); }
    const o = b.owner, ox = o ? b.x - o.x : 0, oz = o ? b.z - o.z : 0; S.step(DT, I); for (const e of S.events.splice(0)) if (e.e === 'steal' && e.p) r.won[e.p.team]++; r.n++; const c = b.owner; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0);
    if (c && S.phase === 'play' && c.idx && c.state === 'move') { r.steps++; r.own[c.team]++; const own = hyp(c.vx - c.rub.px, c.vz - c.rub.pz), lets = hyp(c.wx, c.wz) < 0.15; if (own > 4.5 && c.shield > 0.3) r.fast++; if (own < 1.5 && lets && c.shield > 0.7) r.still++; if (c === o && lets && own > 4.5 && c.ownT > 0.3) r.pull = Math.max(r.pull, hyp(b.x - c.x - ox, b.z - c.z - oz) / DT); }
    for (const v of [b.x, b.z, S.ps[7].x, S.ps[18].z, S.rng.s]) r.hash = Math.imul(r.hash ^ (Math.round(v * 1e6) | 0), 16777619) >>> 0;
  } r.ms = (performance.now() - t0) / r.n; return r;
}
const games = Array.from({ length: MATCHES }, (_, i) => match(900 + i * 31)), again = match(900), sum = (f: (r: (typeof games)[number]) => number) => games.reduce((n, r) => n + f(r), 0), own = sum((r) => r.own[0]) / (sum((r) => r.own[0] + r.own[1]) || 1);
check('a match is the same match twice', again.hash === games[0].hash, again.hash.toString(36));
{ const pull = most(games.map((r) => r.pull)); check('and no foot pulls the ball through him there either', pull < 7, `${f1(pull)} m/s seen from him at most, was ${f1(WAS.drag)}`); }
{ const fast = sum((r) => r.fast) / (sum((r) => r.steps) || 1); check('nobody shields at a run', fast < 0.001, `${(100 * fast).toFixed(2)}% of ${sum((r) => r.steps)} steps on the ball, was ${(100 * WAS.match).toFixed(2)}%`); } check('and men who stand still do', sum((r) => r.still) > 0, `${sum((r) => r.still)} steps`);
console.log(`       P1 has it ${pc(own)} of the time, balls won ${sum((r) => r.won[0])} / ${sum((r) => r.won[1])}, a step takes ${(mean(games.map((r) => r.ms)) * 1000).toFixed(0)} us`);
console.log(`\n${bad ? `${bad} limits broken` : 'all within the limits'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
