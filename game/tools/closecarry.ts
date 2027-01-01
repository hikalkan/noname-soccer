// node tools/closecarry.ts - the ball where there is no room: what it is worth to let go of E, to brake for a moment and to change his mind, played with arrows and buttons alone
// 1. a cut and a stop in open grass, by what the fingers did just before it  2. a rival at his side, one cut after the other  3. the line  4. a straight sprint is left alone
// 5. a boot goes in at the very moment he cuts, two people  6. boots and ball on the skeleton  7. matches: a person who carries it, and the computer against itself
// WAS = what these same scenes measured when a ball he had pushed ahead of him ran on although E was no longer down, and a short touch knew neither rival nor line nor cut. The exit code is 1 when a limit is broken.
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';
import { Body, newCue } from '../src/player/body.ts';
import { Rig } from '../src/player/pose.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, GAMES = 24, hyp = Math.hypot, T0 = Date.now(), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); let bad = 0, habit = 4711; Math.random = () => (habit = (habit * 16807) % 2147483647) / 2147483647;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity), part = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN;
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on && q.down ? q.t + DT : 0; q.down = on; };

// ------------------------------------------------------------------ one man, his arrows and perhaps a rival
/** what the fingers do: degrees off the way to goal (null = no arrow), E, a button */
type Hand = [deg: number | null, sprint: boolean, button?: BtnName];
/** a step, turned round so that he always attacks to the right. gap = middle of him to the ball, foe = to the rival */
interface Frame { t: number; x: number; z: number; vx: number; vz: number; v: number; face: number; bx: number; bz: number; bvx: number; bvz: number; gap: number; foe: number; mine: boolean; felt: boolean; out: boolean; kick: boolean }
interface Scene {
  T: number; hand: (t: number, last: Frame | null) => Hand; /** cycle of his legs at the start */ ph?: number; side?: number; end?: number; z?: number; seed?: number;
  /** a rival who sticks to him: metres towards the goal and to the side */ at?: [number, number]; /** or a second person: his arrows on the pitch and the challenge button */ foe?: (t: number, q: Pl, p: Pl) => [number, number, boolean]; seen?: (S: Sim, p: Pl) => void;
}
function play(o: Scene): Frame[] {
  const S = new Sim({ half: 6000, difficulty: 0.76, seed: o.seed ?? 11, human: true, seats: o.foe ? [0, 1] : [0] }, [0.8, 0.8]), I = [newInput(), newInput()], end = o.end ?? 1, side = o.side ?? 1, p = S.ps[9], q = S.ps[14], b = S.ball, out: Frame[] = []; S.dir = end > 0 ? [1, -1] : [-1, 1]; S.set = null; S.setPhase('play');
  for (const m of S.ps) { S.resetTo(m); m.off = m.idx > 0 && m !== p && !(m === q && (o.at || o.foe)); m.x = (m.team ? 49 : -49) * end; m.z = 0; m.think = 1e9; }
  Object.assign(p, { x: -25 * end, z: (o.z ?? 0) * side, face: (Math.PI / 2) * end, ph: o.ph ?? 0, speed: 1 }); S.ctrl = p; if (o.foe) { S.people.all[1].man = q; Object.assign(q, { x: -9 * end, z: 0, face: (-Math.PI / 2) * end }); }
  S.putBall(p.x + 0.5 * end, p.z); S.sinceKick = 1; S.gain(p); S.now = 1; let last: Frame | null = null;
  for (let i = 0; i < Math.round(o.T * 60) && !last?.out; i++) {
    const t = i * DT, [deg, sprint, button] = o.hand(t, last), a = (deg ?? 0) / DEG; I[0].mx = deg === null ? 0 : Math.cos(a) * end; I[0].mz = deg === null ? 0 : Math.sin(a) * side; I[0].sprint = sprint; for (const n of BTNS) hold(I[0], n, n === button);
    if (o.at) Object.assign(q, { x: p.x + o.at[0] * end, z: p.z + o.at[1] * side, vx: p.vx, vz: p.vz, state: 'move', cool: 9, face: Math.atan2(-o.at[0] * end, -o.at[1] * side) }); if (o.foe) { const [x, z, on] = o.foe(t, q, p); I[1].mx = x; I[1].mz = z; hold(I[1], 'tackle', on); }
    S.step(DT, o.foe ? I : I[0]); o.seen?.(S, p); const E = S.events.splice(0);
    out.push(last = { t, x: p.x * end, z: p.z * side, vx: p.vx * end, vz: p.vz * side, v: hyp(p.vx, p.vz), face: Math.atan2(Math.cos(p.face) * side, Math.sin(p.face) * end), bx: b.x * end, bz: b.z * side, bvx: b.vx * end, bvz: b.vz * side, gap: hyp(b.x - p.x, b.z - p.z), foe: hyp(q.x - p.x, q.z - p.z), mine: b.owner === p, felt: E.some((e) => e.e === 'touch' && e.p === p), out: S.phase !== 'play', kick: E.some((e) => e.e === 'kick') });
  }
  return out;
}
const PH = Array.from({ length: 12 }, (_, i) => i / 12), WAYS = [45, 90, 135, 180], from = (f: Frame[], t: number) => f.filter((x) => x.t >= t - 1e-6);
/** the fingers before the cut at t0: no E at all, E let go 0.3 s before it, arrow and E let go for 0.12 s, E let go together with the cut, E never let go */
const KINDS = ['jog', 'early', 'brake', 'late', 'held'] as const; type Kind = (typeof KINDS)[number]; const LEAD = 0.3, DAB = 0.12;
const before = (kind: Kind, left: number, way = 0): Hand => (kind === 'brake' && left < DAB ? [null, false] : [way, kind !== 'jog' && !(kind === 'early' && left < LEAD)]), cut = (kind: Kind, t0: number, deg: number | null) => (t: number): Hand => (t >= t0 - 1e-6 ? [deg, kind === 'held'] : before(kind, t0 - t));

// ------------------------------------------------------------------ measures
const M: Record<string, number> = {}, pulls: Record<string, number[]> = {}, turns: Record<string, number> = {}; let lost = 0;
/** m/s2 the ball is given while it is further from the middle of him than any leg gets: turf only ever slows it down */
const pull = (f: Frame[]) => f.slice(1).flatMap((x, i) => { const y = f[i], v = hyp(y.bvx, y.bvz) || 1, al = (x.bvx * y.bvx + x.bvz * y.bvz) / v; return x.gap > 1 ? [hyp(Math.max(0, al - v), (x.bvx * y.bvz - x.bvz * y.bvx) / v) / DT] : []; });
/** One cut in every phase of the stride. gap = where the ball is when the key goes down, over = metres it still runs the old way from where he was then, go = seconds until he is 3 m on the new way (without an arrow: until he stands),
 *  react = steps until he does something about it: slower the old way or faster the new one than with the fingers left where they were, or his body turns */
function cuts(name: string, kind: Kind, deg: number | null, at?: [number, number]) {
  const gap: number[] = [], over: number[] = [], go: number[] = [], react: number[] = [], still: number[] = [], end: number[] = [], back: number[] = []; for (const ph of PH) for (const side of [1, -1]) for (const d of [0, 0.23]) {
    const t0 = 1.6 + d + ph * 0.5, o: Scene = { T: t0 + 1.6, ph, side, at, hand: cut(kind, t0, deg) }, f = from(play(o), t0), old = from(play({ ...o, T: t0 + 0.5, hand: cut(kind, 99, 0) }), t0), a = (deg ?? 0) / DEG, c = Math.cos(a), s = Math.sin(a), k = f[0], wx = deg === null ? -1 : c - 1, wz = deg === null ? 0 : s, l = hyp(wx, wz); if (f.some((x) => !x.mine)) lost++; if (!at && deg !== null) { (pulls[kind] ??= []).push(...pull(f)); turns[kind] = (turns[kind] ?? 0) + 1; }
    if (deg === null) { still.push((f.find((x) => x.v < 0.4 && hyp(x.bvx, x.bvz) < 0.4)?.t ?? t0 + 9) - t0); end.push(f.at(-1)!.gap); back.push(most(f.map((x) => -x.bvx))); M[name + 'Still'] = mean(still); M[name + 'End'] = most(end); M[name + 'Back'] = most(back); }
    gap.push(k.gap); over.push(most(f.filter((x) => x.t < t0 + 0.8).map((x) => x.bx)) - k.x); go.push((f.find((x) => (deg === null ? x.v < 0.4 : (x.x - k.x) * c + (x.z - k.z) * s > 3))?.t ?? t0 + 9) - t0);
    const n = old.findIndex((y, i) => ((f[i].vx - y.vx) * wx + (f[i].vz - y.vz) * wz) / l > 0.4 || Math.abs(wrap(f[i].face - y.face)) * DEG > 4); react.push(n < 0 ? old.length : n + 1);
  }
  Object.assign(M, { [name + 'Gap']: mean(gap), [name + 'GapTop']: most(gap), [name + 'Over']: mean(over), [name + 'OverTop']: most(over), [name + 'Go']: mean(go), [name + 'React']: mean(react), [name + 'ReactTop']: most(react) });
}
const BESIDE: [number, number] = [0.3, 1.45];
for (const kind of KINDS) for (const deg of [...WAYS, null]) { cuts(`${kind}${deg ?? 0}`, kind, deg); if (kind === 'early' || kind === 'jog' || kind === 'held') cuts(`${kind}${deg ?? 0}by`, kind, deg, BESIDE); }
for (const k of KINDS) { M['pull_' + k] = Math.max(0, most(pulls[k])); M['magnet_' + k] = pulls[k].filter((x) => x > 4).length / turns[k]; }
{ // the whole pitch turned round: the same fingers towards the other goal
  const hand = (t: number): Hand => (t < 1.9 ? [0, true] : t < 2.2 ? [0, false] : t < 2.6 ? [90, false] : t < 2.9 ? [-45, false] : t < 4 ? [0, true] : t < 4.4 ? [135, true] : [null, false]), a = play({ T: 5, hand, z: 12 }), b = play({ T: 5, hand, z: 12, end: -1, side: -1 }); M.mirror = most(a.map((x, i) => hyp(x.bx - b[i].bx, x.bz - b[i].bz, x.x - b[i].x, x.z - b[i].z)));
}
{ // straight on beside a rival, and one cut after the other
  const run = (at?: [number, number]) => mean(PH.map((ph) => most(from(play({ T: 4, ph, at, hand: () => [0, false] }), 1.5).map((x) => x.gap)))); M.jogFree = run(); M.jogBy = run(BESIDE);
  for (const kind of ['jog', 'early', 'held'] as const) for (const deg of [45, 90]) { const gap: number[] = [], way: number[] = []; for (const ph of PH) for (const side of [1, -1]) for (const every of [0.25, 0.4]) { const t0 = 1.6 + ph * 0.73, f = from(play({ T: t0 + 2.4, ph, side, hand: (t) => (t < t0 ? before(kind, t0 - t) : [Math.floor((t - t0) / every) % 2 ? -deg : deg, kind === 'held']) }), t0); if (f.some((x) => !x.mine)) lost++; gap.push(...f.map((x) => x.gap)); way.push(hyp(f.at(-1)!.x - f[0].x, f.at(-1)!.z - f[0].z)); } M[`zig_${kind}${deg}`] = part(gap, 0.95); M[`zigWay_${kind}${deg}`] = mean(way); }
}
{ // he runs at the line and changes his mind D metres before it: along it, back, back the way he came, or he stops
  for (const kind of KINDS) for (const way of [45, 90]) { let out = 0, n = 0; for (const deg of [0, 180, way + 180, null]) for (const D of [1.8, 1.5, 1.2]) for (const ph of PH) { let at = -1; const f = play({ T: 3.2, ph, side: ph < 0.5 ? 1 : -1, z: F.HZ - 11, hand: (t, l) => { const left = F.HZ - (l?.z ?? 0) - D; if (at < 0 && left < 0) at = t; return at >= 0 ? [deg, kind === 'held'] : before(kind, left / Math.max(1, l?.vz ?? 0), way); } }); n++; if (f.at(-1)!.out) out++; } M[`line_${kind}${way}`] = out / n; }
}
{ // the straight sprint, and buttons with the ball a good step ahead
  const E = PH.map((ph) => from(play({ T: 6, ph, hand: () => [0, true] }), 1)); M.sprintWay = mean(E.map((f) => f.at(-1)!.x - f[0].x)); M.sprintGap = mean(E.map((f) => most(f.map((x) => x.gap)))); M.sprintPull = most(E.flatMap(pull)); M.jogWay = mean(PH.map((ph) => { const f = from(play({ T: 6, ph, hand: () => [0, false] }), 1); return f.at(-1)!.x - f[0].x; }));
  for (const deg of [0, 90]) for (const kind of ['early', 'held'] as const) M[`pass_${kind}${deg}`] = mean(PH.flatMap((ph) => [0, 0.27].map((d) => { const t0 = 1.6 + d + ph * 0.5, f = play({ T: t0 + 1.5, ph, hand: (t) => (t < t0 ? before(kind, t0 - t) : [deg, kind === 'held', t < t0 + 0.08 ? 'pass' : undefined]) }); return (f.find((x) => x.kick && x.t >= t0)?.t ?? t0 + 9) - t0 - 0.08; })));
}
{ // Two people. The other one waits in his way and presses when the one on the ball cuts, a few steps sooner or later. `on` = he does not cut at all
  for (const kind of ['on', 'early', 'held'] as const) { let n = 0, gone = 0; for (const ph of PH) for (const side of [1, -1]) for (const deg of [45, 90]) for (const late of [-4, 0, 4, 8]) {
    let at = -1; const D = 2.9, f = play({ T: 3.6, ph, side, seed: 40 + n, hand: (t, l) => { const d = l?.foe ?? 99; if (at < 0 && d < D) at = t; return at >= 0 ? [kind === 'on' ? 0 : deg, kind !== 'early'] : [0, kind !== 'early' || d > D + 2.4]; }, foe: (t, q, p) => { const x = p.x - q.x, z = p.z - q.z, l = hyp(x, z) || 1, near = l < 5, due = at >= 0 ? t - at >= late * DT && t - at < (late + 4) * DT : late < 0 && l < D + 0.55; return [near ? (0.5 * x) / l : 0, near ? (0.5 * z) / l : 0, due]; } }); n++; if (at >= 0 && from(f, at).some((x) => x.t < at + 1.1 && !x.mine)) gone++;
  } M['tackle_' + kind] = gone / n; }
}
{ // the boot that is nearest to the ball around a touch, air between the two, and the share of pictures with a boot in the ball: the scenes of tools/handling.ts and the new ones
  const BONES = JSON.parse(readFileSync(new URL('../public/assets/player.json', import.meta.url), 'utf8')).bones;
  const film = (hand: Scene['hand'], T: number, ph: number, side = 1, at?: [number, number]) => {
    habit = 4711 + Math.round(ph * 1200); const rig = new Rig(BONES), a = new Body({ rig, root: { scale: { x: 1.1, y: 1.1, z: 1.1 } }, nod: 0, tilt: 0 } as never), C = newCue(), air: number[] = [];
    const f = play({ hand, T, ph, side, at, seen: (S, p) => { const b = S.ball; Object.assign(C, { x: p.x, z: p.z, f: p.face, vx: p.vx, vz: p.vz, wish: hyp(p.wx, p.wz), ph: p.ph, own: b.owner === p, ball: b, rub: p.rub, clip: '', t: 0, guard: 0 }); C.look.set(b.x, b.y, b.z); a.update(DT, C, S.now);
      const c = Math.cos(p.face), s = Math.sin(p.face), joint = (j: string, dz = 0) => { const v = rig.wp[rig.idx[j]].clone(); if (dz) v.add(v.clone().set(0, 0.01, dz).applyQuaternion(rig.wq[rig.idx[j]])); v.multiplyScalar(1.1); return [p.x + v.x * c + v.z * s, v.y, p.z - v.x * s + v.z * c]; };
      air.push(Math.min(...['L', 'R'].map((q) => { const A = joint('foot' + q), B = joint('toe' + q, 0.065), u = B.map((x, i) => x - A[i]), w = [b.x - A[0], b.y - A[1], b.z - A[2]], k = Math.max(0, Math.min(1, u.reduce((n, x, i) => n + x * w[i], 0) / u.reduce((n, x) => n + x * x, 0))); return hyp(...w.map((x, i) => x - u[i] * k)) - 0.05 - F.BALL; }))); } });
    return { air: f.flatMap((x, i) => (x.felt && x.t > 0.8 && x.v > 2.5 ? [Math.min(...air.slice(Math.max(0, i - 1), i + 2))] : [])), deep: air.filter((x) => x < -0.09).length / air.length };
  };
  const sets: Record<string, ReturnType<typeof film>[]> = {
    turn: PH.flatMap((ph) => [90, 180].map((deg) => film((t) => [t < 1.4 + ph * 0.5 ? 0 : deg, false], 3.4, ph, ph > 0.5 ? -1 : 1))), by: PH.map((ph) => film(() => [0, false], 4, ph, 1, BESIDE)), early: PH.flatMap((ph) => [45, 90, 180].map((deg) => film(cut('early', 1.6 + ph * 0.73, deg), 3.6, ph, ph > 0.5 ? -1 : 1))),
    zig: PH.map((ph) => film((t) => [t < 1 ? 0 : Math.floor(t / 0.3) % 2 ? 90 : -90, false], 4, ph)),
  }; for (const [k, a] of Object.entries(sets)) { M['boot_' + k] = mean(a.flatMap((q) => q.air)); M['deep_' + k] = mean(a.map((q) => q.deep)); }
}
/** A person who carries it to goal against the computer: E while the way is free, let go before he goes round whoever is in it. How long he keeps it, and how far the ball is from him meanwhile */
function person(m: number, sums: Record<string, number>, gaps: number[]) {
  const S = new Sim({ half: 60, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 9100 + m, human: true, style: STYLES[m % 5] }, [0.8, 0.8]), I = newInput(), R = new Rng(m + 5), b = S.ball; let turn = 0, side = 1, had: Pl | null = null; S.setPhase('kickoff');
  for (let i = 0; i < 60 * 300 && S.phase !== 'full' && !S.so; i++) {
    const p = S.ctrl, d = S.dir[0], own = b.owner === p, set = S.set?.taker === p, foe = S.ps.reduce((q, r) => (r.team && !r.off && r.idx && r.state !== 'down' && (r.x - p.x) * d > -0.5 && hyp(r.x - p.x, r.z - p.z) < hyp(q.x - p.x, q.z - p.z) ? r : q), S.gk(1)), near = hyp(foe.x - p.x, foe.z - p.z); turn -= DT;
    if (own && near < 3 && turn < 0) { turn = 0.55; side = Math.abs(p.z) > F.HZ - 6 ? -Math.sign(p.z) : Math.sign(p.z - foe.z) || (R.chance(0.5) ? 1 : -1); } const x = own ? (turn > 0 ? 0.35 * d : S.goalX(0) - p.x) : b.x + b.vx * 0.2 - p.x, z = own ? (turn > 0 ? side : -p.z * 0.6) : b.z + b.vz * 0.2 - p.z, a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4);
    I.mx = Math.cos(a); I.mz = Math.sin(a); I.sprint = own ? near > 5.5 : hyp(x, z) > 3; const shoot = own && hyp(S.goalX(0) - p.x, p.z) < 17, tick = i % 60; hold(I, 'shoot', shoot && tick % 30 < 22); hold(I, 'pass', !!set && tick < 6); hold(I, 'tackle', !!b.owner?.team && near < 1.8 && tick % 20 < 3);
    S.step(DT, I); for (const e of S.events.splice(0)) if (e.e === 'goal') sums[e.team ? 'pAgainst' : 'pGoals']++; const o = b.owner; if (S.phase === 'play' && own && p.state === 'move') { sums.pOwn += DT; if (o === p) { const g = hyp(b.x - p.x, b.z - p.z); if (!I.sprint) gaps.push(g); if (g > 2.6) sums.pWide++; } } if (had && o && o !== had && o.team) sums.pLost++; had = o === p ? p : o ? null : had; if (S.phase !== 'play') had = null;
    if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
  }
}
{ // the computer against itself: the matches and the counts of tools/handling.ts
  const sums: Record<string, number> = { pOwn: 0, pLost: 0, pGoals: 0, pAgainst: 0, pWide: 0 }, gaps: number[] = []; for (let m = 0; m < GAMES; m++) person(m, sums, gaps); M.pLost = (60 * sums.pLost) / sums.pOwn; M.pGap = part(gaps, 0.95); M.pGoals = sums.pGoals / GAMES; M.pAgainst = sums.pAgainst / GAMES; M.pWide = sums.pWide; M.pOwn = sums.pOwn / GAMES;
  let goals = 0, shots = 0, gone = 0, loose = 0, jump = 0, wide = 0, outs = 0; for (let m = 0; m < GAMES; m++) {
    const S = new Sim({ half: 90, difficulty: 0.76, seed: 5200 + m, human: false, style: STYLES[m % 5] }, [0.8, 0.8]), I = newInput(), b = S.ball; S.setPhase('kickoff'); for (let i = 0; i < 60 * 400 && S.phase !== 'full' && !S.so; i++) {
      const o = b.owner, st = o?.state, x = b.x, z = b.z; S.step(DT, I); const E = S.events.splice(0); for (const e of E) if (e.e === 'goal') goals++; else if (e.e === 'set' && e.kind === 'throwin' && o) outs++;
      if (S.phase === 'play' && o?.idx && st === 'move') { if (b.owner === o && o.state === 'move') { if (hyp(b.x - o.x, b.z - o.z) > 2.6) wide++; if (hyp(b.x - x, b.z - z) > 0.42) jump++; } if (!b.owner && o.state === 'move' && !E.length) loose++; if (b.owner && b.owner.team !== o.team) gone++; }
      if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    } shots += S.stats.shots[0] + S.stats.shots[1];
  }
  Object.assign(M, { mGoals: goals / GAMES, mShots: shots / GAMES, mLost: gone / GAMES, mLoose: loose / GAMES, mOuts: outs / GAMES, mJump: jump, mWide: wide });
}
M.lost = lost;

// ------------------------------------------------------------------ before and after
const WAS: Record<string, number> = {
  jog90Gap: 0.658, early90Gap: 1.455, brake90Gap: 0.978, late90Gap: 1.248, held90Gap: 1.248, jog90GapTop: 0.73, early90GapTop: 2.368, brake90GapTop: 1.398, late90GapTop: 1.7, held90GapTop: 1.7,
  brake45Over: 3.852, jog90Over: 0.859, early90Over: 1.999, brake90Over: 1.179, late90Over: 2.001, held90Over: 2.056, jog135Over: 0.737, early135Over: 1.955, brake135Over: 1.152, late135Over: 1.934, held135Over: 1.933, jog180Over: 0.683, early180Over: 1.938, brake180Over: 1.137, late180Over: 1.933, held180Over: 1.933,
  jog45Go: 0.539, early45Go: 0.553, brake45Go: 0.546, late45Go: 0.532, held45Go: 0.413, jog90Go: 0.623, early90Go: 0.746, brake90Go: 0.637, late90Go: 0.716, held90Go: 0.606, jog135Go: 0.772, early135Go: 1.034, brake135Go: 0.82, late135Go: 1.009, held135Go: 0.882, jog180Go: 0.872, early180Go: 2.114, brake180Go: 0.934, late180Go: 1.185, held180Go: 1.057,
  jog45ReactTop: 1, early45ReactTop: 1, brake45ReactTop: 1, late45ReactTop: 5, held45ReactTop: 5, jog90ReactTop: 1, early90ReactTop: 1, brake90ReactTop: 1, late90ReactTop: 5, held90ReactTop: 5, jog135ReactTop: 1, early135ReactTop: 1, brake135ReactTop: 1, late135ReactTop: 5, held135ReactTop: 5, jog180ReactTop: 1, early180ReactTop: 1, brake180ReactTop: 1, late180ReactTop: 5, held180ReactTop: 5, jog0ReactTop: 1, early0ReactTop: 1, brake0ReactTop: 1, late0ReactTop: 5, held0ReactTop: 5,
  jog0Still: 0.307, early0Still: 0.468, brake0Still: 0.334, late0Still: 0.456, held0Still: 0.452, jogBy: 0.755, jog90byOver: 0.98, jog135byOver: 0.815, jog180byOver: 0.758, early90byOver: 0.978, early135byOver: 0.81, early180byOver: 0.756, held45byOver: 5.571, held90byOver: 1.529, held135byOver: 1.134, held180byOver: 1.037, held45byGo: 0.406, held90byGo: 0.522, held135byGo: 0.756, held180byGo: 0.922,
  zig_jog45: 0.717, zig_jog90: 0.679, zig_early45: 1.191, zig_early90: 1.215, zigWay_jog45: 9.978, zigWay_jog90: 2.284, line_jog45: 0, line_early45: 0, line_brake45: 0.014, line_late45: 0.34, line_held45: 0.326, line_jog90: 0, line_early90: 0.056, line_brake90: 0.111, line_late90: 0.681, line_held90: 0.736,
  sprintWay: 41.129, sprintGap: 1.795, jogWay: 29.182, pass_early0: 0.232, pass_early90: 0.279, pass_held0: 0.111, pass_held90: 0.215, tackle_early: 0.464, tackle_held: 0.266, deep_turn: 0.021, deep_by: 0, deep_early: 0.008, deep_zig: 0.015, boot_zig: 0.133,
  pGap: 0.752, pLost: 0.994, mGoals: 3.458, mShots: 7.667, mLost: 1.458, mLoose: 0.708, mOuts: 1.5,
};
const used = new Set<string>(), was = (k: string) => (used.add(k), WAS[k] ?? NaN), f2 = (x: number) => x.toFixed(2), pc = (x: number) => `%${(100 * x).toFixed(0)}`, head = (t: string) => console.log('\n' + t);
const row = (what: string, keys: string[], show = f2) => console.log(`  ${what.padEnd(46)} ${keys.map((k) => `${show(was(k))} -> ${show(M[k])}`.padStart(16)).join('')}`), check = (what: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(70)} ${info}`); };
const each = (kinds: readonly Kind[], degs: readonly number[], what: string, tail = '') => kinds.flatMap((k) => degs.map((d) => `${k}${d}${tail}${what}`)), never = (keys: string[], more: number) => keys.every((k) => M[k] <= was(k) + more), top = (keys: string[]) => Math.max(...keys.map((k) => M[k]));

head(`${'önce -> şimdi'.padEnd(48)} ${["E'siz", "E 0.3 s önce", 'kısa fren', "E o anda", "E hep basılı"].map((s) => s.padStart(16)).join('')}`); row('90° ok basılınca top adamdan ne kadar uzakta, m', each(KINDS, [90], 'Gap')); row('  en kötüsü, m', each(KINDS, [90], 'GapTop'));
for (const d of WAYS.slice(1)) row(`${d}°: top eski yönde ne kadar daha gider, m`, each(KINDS, [d], 'Over')); for (const d of WAYS) row(`${d}°: yeni yönde 3 m, s`, each(KINDS, [d], 'Go')); for (const d of WAYS) row(`${d}°: adamın ilk tepkisi, en geç kare`, each(KINDS, [d], 'ReactTop'), (x) => x.toFixed(0)); row('ok bırakıldı: adam da top da durdu, s', each(KINDS, [0], 'Still'));
row('çizgiye 45° giderken döner: top dışarıda', KINDS.map((k) => `line_${k}45`), pc); row('çizgiye dik giderken döner: top dışarıda', KINDS.map((k) => `line_${k}90`), pc);

head('1. Açık alanda kırma'); check("E'yi önceden bırakınca top ayağa gelir", M.early90Gap < 0.8 && M.early90GapTop < 0.85, `${f2(was('early90Gap'))} -> ${f2(M.early90Gap)} m, en çok ${f2(M.early90GapTop)}`);
check('ve kırınca top eski yöne taşmaz', [90, 135, 180].every((d) => M[`early${d}Over`] < was(`early${d}Over`) * 0.6 && M[`early${d}Over`] < M[`late${d}Over`] * 0.6 && M[`early${d}Over`] < M[`jog${d}Over`] + 0.1), [90, 135, 180].map((d) => f2(M[`early${d}Over`])).join(' / ')); check('kısa fren de son ana kadar tutmaktan az taşırır', [90, 135, 180].every((d) => M[`brake${d}Over`] < M[`late${d}Over`] * 0.7) && never(each(['brake'], WAYS, 'Over'), 0.02), [90, 135, 180].map((d) => f2(M[`brake${d}Over`])).join(' / '));
check('hiçbir dönüş eskisinden yavaş değil', never(each(KINDS, WAYS, 'Go'), 0.01)); check('yana kırınca adam en geç ikinci karede yanıt verir', top(each(KINDS, [45, 90, 135], 'ReactTop')) <= 2, `${top(each(KINDS, [45, 90, 135], 'ReactTop'))} kare`); check('geri dönüş ve duruş: önündeki topa yetişmesi gerektiği kadar, daha geç değil', top(each(KINDS, [180, 0], 'ReactTop')) <= 5 && never(each(KINDS, [180, 0], 'ReactTop'), 0), `${top(each(KINDS, [180, 0], 'ReactTop'))} kare`);
check('top ışınlanmaz: ayak yetişmezken yalnız çim', Math.max(...KINDS.map((k) => M['pull_' + k])) < 25 && M.magnet_held < 1 && M.sprintPull < 15, `${f2(M.pull_held)} m/s², düz deparda ${f2(M.sprintPull)}`); check('durunca top tabanın altında, geri fırlamaz', top(each(KINDS, [0], 'End')) < 0.42 && M.jog0Back < 1.5 && top(each(KINDS, [0], 'Back')) < 4 && never(each(KINDS, [0], 'Still'), 0.03), `${f2(top(each(KINDS, [0], 'End')))} m, ${f2(top(each(KINDS, [0], 'Back')))} m/s`); check('hiçbirinde top kaybolmaz, iki kaleye de aynı', !M.lost && M.mirror < 1e-6);
head('2. Yanında rakip, peş peşe kırma'); check('yanında rakip varken koşuda da kısa dokunur', M.jogBy < was('jogBy') - 0.08 && M.jogBy < M.jogFree - 0.08, `${f2(was('jogBy'))} -> ${f2(M.jogBy)} m, rakipsiz ${f2(M.jogFree)}`); check('ve kırarken top daha az taşar', each(['jog', 'early'], [90, 135, 180], 'Over', 'by').every((k) => M[k] < was(k) - 0.03), each(['jog'], [90, 135, 180], 'Over', 'by').map((k) => `${f2(was(k))} -> ${f2(M[k])}`).join(', ')); check('E basılıyken yanındaki rakibe karşı eskisi gibi', never(each(['held'], WAYS, 'Go', 'by'), 0.01) && never(each(['held'], WAYS, 'Over', 'by'), 0.03));
check('peş peşe kırmada top ayağın dibinde kalır, yol kısalmaz', ['jog45', 'jog90', 'early45', 'early90'].every((k) => M['zig_' + k] < was('zig_' + k) - 0.05 && M['zig_' + k] < 0.68) && ['jog45', 'jog90'].every((k) => M['zigWay_' + k] > was('zigWay_' + k) - 0.05), ['jog45', 'jog90', 'early45', 'early90'].map((k) => `${f2(was('zig_' + k))} -> ${f2(M['zig_' + k])}`).join(', '));
head('3. Çizgi ve düz depar'); check('E önceden bırakıldıysa ya da kısa frende top içeride kalır', M.line_early45 + M.line_early90 + M.line_brake45 + M.line_brake90 < 0.02); check('son ana kadar tutan yine kaptırabilir, ama daha seyrek', [45, 90].every((w) => M[`line_late${w}`] < was(`line_late${w}`) * 0.7 && M[`line_held${w}`] < was(`line_held${w}`) * 0.8) && M.line_late90 > 0.1);
check('açık alanda depar aynı: yol ve açılan top', M.sprintWay > was('sprintWay') - 0.05 && M.sprintGap > was('sprintGap') - 0.05 && M.jogWay > was('jogWay') - 0.05 && M.sprintWay > M.jogWay * 1.35, `5 s içinde ${f2(M.sprintWay)} m, E'siz ${f2(M.jogWay)}; top ${f2(M.sprintGap)} m`); check('E bırakıldıktan sonra pas beklemez, E basılıyken eskisi gibi', M.pass_early0 < 0.13 && M.pass_early90 < 0.13 && never(['pass_held0', 'pass_held90'], 0.01), ['pass_early0', 'pass_early90', 'pass_held0', 'pass_held90'].map((k) => `${f2(was(k))} -> ${f2(M[k])}`).join(', '));
head('4. Tam o anda ayak uzatan ikinci kişi'); check("E'yi bırakıp kıran topu daha az kaptırır", M.tackle_early < was('tackle_early') * 0.75 && M.tackle_early < M.tackle_on * 0.5, `düz giden ${pc(M.tackle_on)}, E'yi bırakan ${pc(was('tackle_early'))} -> ${pc(M.tackle_early)}, basılı tutan ${pc(was('tackle_held'))} -> ${pc(M.tackle_held)}`); check('müdahale hâlâ sonuç alır', M.tackle_early > 0.1 && M.tackle_on > 0.6);
head('5. Ayakkabı ve top'); check('ayakkabı topun içine girmez', ['turn', 'by', 'early', 'zig'].every((k) => M['deep_' + k] < 0.05), ['turn', 'by', 'early', 'zig'].map((k) => `%${(100 * was('deep_' + k)).toFixed(1)} -> %${(100 * M['deep_' + k]).toFixed(1)}`).join(', ')); check('dokunuşta ayak topta: arada en çok birkaç santim', ['turn', 'by', 'early'].every((k) => Math.abs(M['boot_' + k]) < 0.06) && M.boot_zig < was('boot_zig') + 0.01, ['turn', 'by', 'early', 'zig'].map((k) => f2(M['boot_' + k])).join(' / '));
head(`6. Maçlar (${GAMES} + ${GAMES})`); check("oynayan kişi: E'siz sürerken top daha yakında", M.pGap < was('pGap') - 0.03 && !M.pWide, `%95 ${f2(was('pGap'))} -> ${f2(M.pGap)} m; dakikada ${f2(was('pLost'))} -> ${f2(M.pLost)} kayıp, topla ${M.pOwn.toFixed(0)} s`); check('bilgisayarlar arasında denge: gol, şut, kaptırma', Math.abs(M.mGoals / was('mGoals') - 1) < 0.3 && Math.abs(M.mShots / was('mShots') - 1) < 0.2 && M.mLost < was('mLost') * 1.4 && M.mLoose < 1.5, ['mGoals', 'mShots', 'mLost', 'mLoose', 'mOuts'].map((k) => `${f2(was(k))} -> ${f2(M[k])}`).join(', ')); check('top ne sıçrar ne de adamından kopar', !M.mJump && !M.mWide);
const gone = [...used].filter((k) => !(k in WAS)); if (gone.length) { bad++; console.log(`\nWAS eksik: ${gone.map((k) => `${k}: ${+M[k].toFixed(3)}`).join(', ')}`); }
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
