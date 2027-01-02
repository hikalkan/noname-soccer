// node tools/wingescape.ts [lucks per picture, 24] - what src/game/switchplay.ts changes for the computer on a wing, step by step, and the gambles it keeps out of there.
//  OPEN     the picture 'önü boş' of tools/switchplay.ts: his way is open. tools/switchplay.ts wants the whole eight seconds to be the same with the module and without it. They are not always, and this looks for the very step in
//           which the two games part: it has to be one in which five of them are round the man on the ball and one faces him, or the ball has just come out of such a crowd. As long as his way is open every step has to be the same
//  GAMBLES  the same man shut in, with a runner in front: a ball into the run with hardly anything in hand is refused, one with time in hand is not, and neither is any of them on KOLAY or for a side somebody plays for.
//           Shut in is more than a crowd: nobody in front of him stands free and his own way is closed. In the same crowd with the runner standing free he may play every one of them
// The crowd is counted here from the outside, nothing is asked of the module for it. Every limit is checked; the exit code is 1 when one of them is broken.
import { registerHooks } from 'node:module';
import type { Sim as Match } from '../src/game/sim.ts';
import type { Pl } from '../src/game/types.ts';

const DT = 1 / 60, LUCK = Math.max(4, Number(process.argv[2]) || 24), hyp = Math.hypot, G = globalThis as unknown as { wing: { on: boolean; real: typeof import('../src/game/switchplay.ts') } };
// one module that is either the real one or nothing at all, switched between two games
const OFF = 'outlet: () => null, onward: () => null, away: () => null, returns: () => 0, runsOn: () => false, opens: () => ({ side: 0, runs: false })', NAMES = ['outlet', 'onward', 'away', 'returns', 'runsOn', 'opens'];
const BOTH = 'data:text/javascript,' + encodeURIComponent(`const off = { ${OFF} }, W = (globalThis.wing = { on: true, real: null }); ${NAMES.map((k) => `export const ${k} = (...a) => (W.on ? W.real : off).${k}(...a);`).join(' ')}`);
registerHooks({ resolve: (name, from, next) => (name === './switchplay.ts' ? { url: BOTH, shortCircuit: true } : next(name, from)) });
const { Sim } = await import('../src/game/sim.ts'), { newInput } = await import('../src/game/types.ts'), { turned } = await import('../src/game/choices.ts'), { aisle } = await import('../src/game/runs.ts'); G.wing.real = await import('../src/game/switchplay.ts');

/** up the pitch from the middle, across it (+ = the wing with the ball), pace up the pitch and across */
type Spot = [number, number, number?, number?];
const MAN = 4, own: Spot[] = [[-6, 13], [-13, 4], [-13, -8], [-3, -19], [4, 22, 2, 0], [2, 9], [3, -4], [9, -24], [15, 14], [15, 3]], foes: Spot[] = [[15, 21], [13.4, 14.4], [16.5, 3.5], [17, -8], [7.5, 22], [8.5, 17], [6, 9.5], [9, -2], [3, 16.8], [2, 1]], edit = (a: Spot[], q: Record<number, Spot>) => a.map((v, i) => q[i] ?? v);
const OPEN = edit(foes, { 4: [9, 11], 0: [22, 14], 5: [7, 8], 8: [-1, 17] }), TURNS = ([1, -1] as const).flatMap((end) => ([1, -1] as const).map((wing) => [end, wing] as const)), broken: string[] = [];
const check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(what); console.log(`  ${ok ? 'ok   ' : 'ERROR'} ${what.padEnd(82)} ${value}`); };

/** ten men each where the picture has them, the ball at the feet of MAN. `level` = against a person, null = the computer against itself */
function stage(rivals: Spot[], t: 0 | 1, end: 1 | -1, wing: 1 | -1, seed: number, level: number | null, mine = own) {
  const s = new Sim({ half: 6000, difficulty: level ?? 0.95, seed, human: level !== null }, [0.8, 0.8]), jit = () => s.rng.range(-0.6, 0.6); s.dir = t ? [-end as 1 | -1, end] : [end, -end as 1 | -1]; s.set = null; s.setPhase('play'); s.now = 20; for (const p of s.ps) s.resetTo(p);
  const put = (p: Pl, [u, z, vu = 0, vz = 0]: Spot) => { Object.assign(p, { x: (u + jit()) * end, z: (z + jit()) * wing, vx: vu * end, vz: vz * wing }); p.face = hyp(vu, vz) > 1 ? Math.atan2(p.vx, p.vz) : (s.dir[p.team] * Math.PI) / 2; Object.assign(s.plan[p.id], { x: p.x, z: p.z, run: false }); };
  const man = (team: number, i: number) => s.ps[team * 11 + (s.dir[team] * wing < 0 ? i + 1 : i < 4 ? 4 - i : i < 8 ? 12 - i : 18 - i)]; for (const g of [t, 1 - t]) put(s.gk(g), [g === t ? -47 : 47, 0]); mine.forEach((q, i) => put(man(t, i), q)); rivals.forEach((q, i) => put(man(1 - t, i), q)); for (const p of s.ps) p.think = s.rng.range(0, 0.3);
  const p = man(t, MAN); s.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); s.ball.lastTeam = t; s.gain(p); s.had = t; s.wonAt = s.now - 9; s.events.length = 0; return { s, p, put, man };
}
/** out on the wing with five of them round him on his side, and one of them faces him: nobody would call that open any more */
function crowd(s: Match, p: Pl | null) {
  if (!p?.idx || Math.abs(p.z) < 11) return false; const d = s.dir[p.team], side = Math.sign(p.z), round = s.mates(1 - p.team).filter((f) => f.idx && f.z * side > Math.abs(p.z) - 17 && Math.abs(f.x - p.x) < 17); return round.length >= 5 && round.some((f) => (f.x - p.x) * d > -1.5 && hyp(f.x - p.x, f.z - p.z) < 6);
}
/** and nothing is on for him in there: nobody in front of him has grass round him and a clear way to him, and one of them stands in his own way, straight on and inside */
function closed(s: Match, p: Pl) {
  const d = s.dir[p.team], foe = 1 - p.team, way = (x: number, z: number) => aisle(s, p.x, p.z, x, z, foe); return crowd(s, p) && [0, 7].every((w) => way(p.x + d * 9, p.z - Math.sign(p.z) * w) <= 2)
    && !s.mates(p.team).some((q) => q !== p && q.idx && (q.x - p.x) * d > 3 && hyp(q.x - p.x, q.z - p.z) < 24 && !s.rules.beyond(q) && s.space(q.x, q.z, foe) > 2.4 && way(q.x, q.z) > 1.7);
}

// ------------------------------------------------------------------ 1. as long as his way is open nothing changes
const mix = (h: number, s: Match) => Math.imul(h ^ s.rng.s ^ Math.round(s.ball.x * 1e4) ^ Math.imul(Math.round(s.ball.z * 1e4), 31), 0x01000193);
/** after every step one number for all that has happened, and before it: how long ago somebody of his side was last in a crowd out there, seconds */
function game(t: 0 | 1, end: 1 | -1, wing: 1 | -1, seed: number, on: boolean) {
  G.wing.on = on; const { s } = stage(OPEN, t, end, wing, seed, null), I = newInput(), trail: number[] = [], since: number[] = []; let print = 1, last = -99;
  for (let T = 0; T < 8; T += DT) { const o = s.ball.owner; if (o?.team === t && crowd(s, o)) last = s.now; since.push(s.now - last); s.step(DT, I); s.events.length = 0; trail.push((print = mix(print, s))); if (s.phase !== 'play' || (s.ball.owner && s.ball.owner.team !== t)) break; } return { trail, since };
}
console.log(`1. His way is open: with the module and without it, two sides, two ends, two wings, ${LUCK} times each`);
let games = 0, apart = 0, early = 0, later = 0, soonest = 99; const unexplained: string[] = [];
for (const t of [0, 1] as const) for (const [end, wing] of TURNS) for (let i = 0; i < LUCK; i++) {
  const seed = 900 + i * 17, a = game(t, end, wing, seed, false), b = game(t, end, wing, seed, true), k = b.trail.findIndex((v, j) => v !== a.trail[j]); games++; if (k < 0 && a.trail.length === b.trail.length) continue;
  apart++; soonest = Math.min(soonest, k * DT); const age = b.since[k] ?? 99; if (age === 0) early++; else if (age <= 5) later++; else unexplained.push(`side ${t}, end ${end}, wing ${wing}, seed ${seed}, ${(k * DT).toFixed(2)} s`);
}
check('the two games only part with five of them round the ball, or right after that', !unexplained.length, unexplained.join('; ') || `${apart} of ${games} part: ${early} in a crowd, ${later} within 5 s of one`);
check('and never while the picture still is what it was', soonest > 0.5, apart ? `the first one after ${soonest.toFixed(2)} s` : 'none parts'); check('which stays rare', apart < 0.1 * games, `${((100 * apart) / games).toFixed(1)} %`);

// ------------------------------------------------------------------ 2. no gamble out of a crowd
/** somebody runs down the line in front of him, and the full-back who stands in there is now nearer to where he wants the ball and now further away: so it has hardly anything in hand, or plenty */
const LINE = edit(own, { 8: [13, 25] }), none = (): Record<number, Spot> => ({}), back = (i: number): Record<number, Spot> => ({ 0: [17, 23 - (i % 8) * 2], 1: [18, 12 - (i % 8)], 4: [7.5, 18.5], 5: [2, 17] });
/** the same full-back, and now he is shut in: one in front of him, one on his way inside, and the runner and the one in the middle each have a man at their back, who is only beaten once they run */
const tight = (i: number): Record<number, Spot> => ({ ...back(i), 2: [15.6, 3.3], 4: [9, 20.9], 5: [8.5, 17.8], 8: [12.2, 25.8] });
/** The man in the crowd and everybody who could be sent away: how much each ball has in hand, his turn counted, and what the module says about it */
function asked(level: number | null, t: 0 | 1, rivals: Spot[], last = tight) {
  G.wing.on = true; const out: { hand: number; air: boolean; no: boolean; crowd: boolean; closed: boolean }[] = []; for (const [end, wing] of TURNS) for (let i = 0; i < LUCK; i++) {
    const { s, p, man } = stage(edit(rivals, last(i)), t, end, wing, 4000 + i * 13, level, LINE); p.ownT = 0.6; { const q = man(t, 8); q.vx = (2 + (i % 4) * 1.5) * end; const r = s.runInto(p, q, 0.7); if (r.into) out.push({ hand: r.m - turned(p, q, 1.5), air: r.air, no: G.wing.real.returns(s, p, q, true) < 0, crowd: crowd(s, p), closed: closed(s, p) }); }
  } return out;
}
console.log('2. A ball into the run of somebody in front of him');
const four = (last: typeof back) => [...asked(null, 0, foes, last), ...asked(null, 1, foes, last), ...asked(0.76, 1, foes, last), ...asked(0.95, 1, foes, last)], all = four(tight), shut = all.filter((v) => !v.air && v.closed), hasty = shut.filter((v) => v.hand < 0.4), safe = shut.filter((v) => v.hand >= 0.4), of = (a: { no: boolean }[]) => `${a.filter((v) => v.no).length} of ${a.length} refused`;
check('the picture is what it says: he is shut in, seen from the outside', all.length > 20 && all.filter((v) => v.closed).length > 0.8 * all.length, `${all.filter((v) => v.closed).length} of ${all.length}`);
check('shut in: with hardly anything in hand nobody plays it', hasty.length > 20 && hasty.every((v) => v.no), of(hasty)); check('with time in hand it stays on', safe.length > 5 && safe.every((v) => !v.no), of(safe));
const loose = four(back).filter((v) => !v.air && v.crowd && !v.closed), dared = loose.filter((v) => v.hand < 0.4); check('in the same crowd with the runner standing free he dares every one of them', dared.length > 20 && loose.every((v) => !v.no), `${of(loose)}, ${dared.length} with hardly anything in hand`);
const free = [...asked(null, 0, OPEN, none), ...asked(null, 1, OPEN, none)].filter((v) => !v.crowd); check('with his way open nobody keeps him from any of them', free.length > 20 && free.every((v) => !v.no), of(free));
const easy = asked(0.45, 1, foes).filter((v) => v.closed), person = asked(0.95, 0, foes).filter((v) => v.closed); check('KOLAY knows nothing of it', easy.length > 20 && easy.every((v) => !v.no), of(easy)); check('and a side somebody plays for is left alone', person.length > 20 && person.every((v) => !v.no), of(person));
console.log(broken.length ? `${broken.length} BROKEN: ${broken.join(', ')}` : 'everything within the limits'); if (broken.length) process.exitCode = 1;
