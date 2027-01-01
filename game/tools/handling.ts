// node tools/handling.ts - running with the ball: who touches it, with which foot, how far it goes and what it does when he changes his mind
// One man and his arrows, a real step of the simulation at a time; every measure is taken from where man and ball are, nothing is asked of the code that moves them.
// 1. the run: touches and feet, a sprint into open grass, a rival nearby  2. a turn and a stop in every phase of the stride  3. a man at his back  4. how soon a pass or a shot leaves
// 5. the picture: boot and ball on the skeleton  6. the computer on the ball, either goal, either side, the same numbers every time
// WAS = what these same scenes measured before the ball rolled by itself (src/game/dribble.ts). The exit code is 1 when a limit is broken.
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Pl } from '../src/game/types.ts';
import { Body, newCue } from '../src/player/body.ts';
import { Rig } from '../src/player/pose.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now(), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); let bad = 0, habit = 4711; Math.random = () => (habit = (habit * 16807) % 2147483647) / 2147483647;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), -Infinity), least = (a: number[]) => a.reduce((m, x) => Math.min(m, x), Infinity), part = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN;
const check = (what: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(66)} ${info}`); }, head = (t: string) => console.log('\n' + t), f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2);
/** no leg is longer: further from the middle of him nothing but turf and air is at the ball, m */
const LEG = 1, /** whole matches: enough for the share of anything, too few for a goal more or less */ GAMES = 48;

// ------------------------------------------------------------------ one man, his arrows and perhaps a rival
/** from `t` seconds on: degrees off the way to goal (null = no arrow), sprint, button */
type Key = [t: number, deg: number | null, sprint?: boolean, button?: BtnName];
interface Rival { /** where he is seen from the man on the ball, in every step: metres towards the goal and to the side */ at: (t: number) => [number, number] }
interface Scene { keys: Key[]; T: number; rival?: Rival; /** +1 or -1: which goal, which side */ end?: number; side?: number; /** cycle of his legs at the start */ ph?: number; speed?: number; seed?: number; x?: number; seen?: (s: Sim, p: Pl) => void }
/** what a step has shown, turned round so that he always attacks to the right. gap = middle of him to the ball, pull = m/s2 the ball was given that turf and air do not explain, felt = the step has told of a touch */
interface Frame { t: number; x: number; z: number; vx: number; vz: number; v: number; face: number; ph: number; bx: number; bz: number; bvx: number; bvz: number; gap: number; pull: number; mine: boolean; felt: boolean; kick: string }
function play(o: Scene): Frame[] {
  const s = new Sim({ half: 6000, difficulty: 0.76, seed: o.seed ?? 11, human: true }, [0.8, 0.8]), I = newInput(), end = o.end ?? 1, side = o.side ?? 1, p = s.ps[9], q = s.ps[14], b = s.ball, out: Frame[] = []; s.dir = end > 0 ? [1, -1] : [-1, 1]; s.set = null; s.setPhase('play');
  for (const m of s.ps) { s.resetTo(m); m.off = m.idx > 0 && m !== p && !(m === q && o.rival); m.x = (m.team ? 49 : -49) * end; m.z = 0; m.think = 1e9; } Object.assign(p, { x: (o.x ?? -25) * end, z: 0, face: (Math.PI / 2) * end, ph: o.ph ?? 0, vx: (o.speed ?? 0) * end, speed: 1 }); s.ctrl = p; s.putBall(p.x + 0.5 * end, 0); s.sinceKick = 1; s.gain(p); s.now = 1;
  let wx = 0, wz = 0; for (let i = 0; i < Math.round(o.T * 60); i++) {
    const t = i * DT, k = o.keys.findLast((c) => t >= c[0] - 1e-6)!, a = (k[1] ?? 0) / DEG; I.mx = k[1] === null ? 0 : Math.cos(a) * end; I.mz = k[1] === null ? 0 : Math.sin(a) * side; I.sprint = !!k[2]; for (const n of BTNS) { const e = I[n], on = k[3] === n; e.pressed = on && !e.down; e.released = !on && e.down; e.t = on && e.down ? e.t + DT : 0; e.down = on; }
    if (o.rival) { const [rx, rz] = o.rival.at(t); Object.assign(q, { x: p.x + rx * end, z: p.z + rz * side, vx: p.vx, vz: p.vz, state: 'move', cool: 9, face: Math.atan2(-rx * end, -rz * side) }); }
    s.step(DT, I); o.seen?.(s, p); const E = s.events.splice(0), v0 = hyp(wx, wz) || 1, along = (b.vx * wx + b.vz * wz) / v0, across = (b.vx * wz - b.vz * wx) / v0, pull = i ? hyp(Math.max(0, along - v0), across) / DT : 0; wx = b.vx; wz = b.vz;
    out.push({ t, x: p.x * end, z: p.z * side, vx: p.vx * end, vz: p.vz * side, v: hyp(p.vx, p.vz), face: Math.atan2(Math.cos(p.face) * side, Math.sin(p.face) * end) * DEG, ph: p.ph, bx: b.x * end, bz: b.z * side, bvx: b.vx * end, bvz: b.vz * side, gap: hyp(b.x - p.x, b.z - p.z), pull, mine: b.owner === p, felt: E.some((e) => e.e === 'touch'), kick: (E.find((e) => e.e === 'kick') as { kind?: string } | undefined)?.kind ?? '' });
  }
  return out;
}
const PH = Array.from({ length: 12 }, (_, i) => i / 12), after = (f: Frame[], t: number) => f.filter((x) => x.t >= t - 1e-6), RUN = [false, true];
/** the steps in which a foot has touched it */
const beats = (f: Frame[]) => f.slice(1).filter((x) => x.felt);
/** which foot is in front of him in this moment of the cycle: 1 = left, -1 = right, and how far that is from the moment it comes down, in cycles */
const foot = (ph: number): [number, number] => { const l = Math.abs(wrap((ph - 0.93) * 2 * Math.PI)) / (2 * Math.PI), r = Math.abs(wrap((ph - 0.43) * 2 * Math.PI)) / (2 * Math.PI); return l < r ? [1, l] : [-1, r]; };

// ------------------------------------------------------------------ measures
const M: Record<string, number> = {};
{ // 1. straight on
  const run = PH.map((ph) => after(play({ keys: [[0, 0]], T: 5, ph }), 1)), fast = PH.map((ph) => after(play({ keys: [[0, 0, true]], T: 6, ph }), 1)), pace = (F: Frame[][]) => mean(F.map((f) => beats(f).length / (f.at(-1)!.t - f[0].t)));
  const swap = (F: Frame[][]) => { let n = 0, k = 0; for (const f of F) { const b = beats(f).map((x) => foot(x.ph)[0]); for (let i = 1; i < b.length; i++) { n++; if (b[i] !== b[i - 1]) k++; } } return k / (n || 1); }, near = (F: Frame[][]) => mean(F.flatMap(beats).map((x) => foot(x.ph)[1])) / 1;
  /** the ball lies on the side of the foot that has it: share of the touches */
  const own = (F: Frame[][]) => { const a = F.flatMap(beats).map((x) => (Math.sign(x.vz * (x.bx - x.x) - x.vx * (x.bz - x.z)) === foot(x.ph)[0] ? 1 : 0)); return mean(a); };
  M.runBeat = pace(run); M.runGap = mean(run.map((f) => most(f.map((x) => x.gap)))); M.runLow = mean(run.map((f) => least(f.map((x) => x.gap)))); M.runSwap = swap(run); M.runStep = near(run); M.runSide = own(run); M.fastBeat = pace(fast); M.fastGap = mean(fast.map((f) => most(f.map((x) => x.gap)))); M.fastStep = near(fast); M.fastWay = mean(fast.map((f) => f.at(-1)!.x - f[0].x)); M.fastLost = fast.filter((f) => f.some((x) => !x.mine)).length;
  M.fastPull = most([...run, ...fast].flat().filter((x) => x.gap > LEG).map((x) => x.pull));
  const guard = (at: [number, number], sprint = true) => PH.flatMap((ph) => [1, -1].map((side) => after(play({ keys: [[0, 0, sprint]], T: 4, ph, side, rival: { at: () => at } }), 1))), beside = guard([0.4, 2]), front = guard([4, 0.6]), far = guard([-7, 2]);
  M.nearGap = mean(beside.map((f) => most(f.map((x) => x.gap)))); M.frontGap = mean(front.map((f) => most(f.map((x) => x.gap)))); M.chaseGap = mean(far.map((f) => most(f.map((x) => x.gap)))); M.nearSide = mean(beside.flat().map((x) => x.z - x.bz)); M.nearWay = mean(beside.map((f) => f.at(-1)!.x - f[0].x));
}
{ // 2. a turn, a stop: in every phase of the stride, long after the start and soon after it
  const at = 1.6, pulls: number[] = [], jerk: number[] = []; let lost = 0, n = 0;
  for (const deg of [45, 90, 135, 180]) for (const fast of RUN) {
    const go: number[] = [], back: number[] = [], gap: number[] = [], near: number[] = []; for (const ph of PH) for (const side of [1, -1]) for (const d of [0, 0.23]) {
      const t0 = at + d + ph * 0.5, f = after(play({ keys: [[0, 0, fast], [t0, deg, fast]], T: t0 + 1.8, ph, side }), t0), c = Math.cos(deg / DEG), s = Math.sin(deg / DEG), o = f[0]; n++; if (f.some((x) => !x.mine)) lost++;
      go.push((f.find((x) => (x.x - o.x) * c + (x.z - o.z) * s > 3)?.t ?? t0 + 9) - t0); back.push((f.find((x) => (x.bvx * c + x.bvz * s) > 0.8 * (x.v || 1) && (x.vx * c + x.vz * s) > 3)?.t ?? t0 + 9) - t0); gap.push(most(f.map((x) => x.gap))); near.push(least(f.map((x) => x.gap))); pulls.push(...f.filter((x) => x.gap > LEG).map((x) => x.pull)); jerk.push(...f.map((x) => hyp(x.bvx - x.vx, x.bvz - x.vz)));
    }
    const k = `${fast ? 'E' : 'k'}${deg}`; M['go' + k] = mean(go); M['top' + k] = most(go); M['with' + k] = mean(back); M['gap' + k] = most(gap); M['low' + k] = least(near);
  }
  M.turnLost = lost / n; M.turnPull = most(pulls); M.turnMagnet = pulls.filter((x) => x > 4).length / n; M.jerk = part(jerk, 0.99);
  for (const fast of RUN) {
    const still: number[] = [], way: number[] = [], end: number[] = [], roll: number[] = [], stop: number[] = []; for (const ph of PH) for (const d of [0, 0.31]) { const t0 = at + d + ph * 0.5, f = after(play({ keys: [[0, 0, fast], [t0, null]], T: t0 + 1.8, ph }), t0), o = f[0], z = f.at(-1)!; if (f.some((x) => !x.mine)) lost++; const h = f.find((x) => x.v < 0.4 && hyp(x.bvx, x.bvz) < 0.4); still.push((h?.t ?? t0 + 9) - t0); stop.push((f.find((x) => x.v < 0.4)?.t ?? t0 + 9) - t0); way.push(z.x - o.x); end.push(z.gap); roll.push(most(f.map((x) => -x.bvx))); }
    const k = fast ? 'E' : 'k'; M['still' + k] = mean(still); M['stillTop' + k] = most(still); M['stop' + k] = mean(stop); M['way' + k] = mean(way); M['end' + k] = mean(end); M['endTop' + k] = most(end); M['roll' + k] = most(roll);
  }
  M.stopLost = lost - M.turnLost * n;
}
{ // 3. a man at his back while he stands, and one who comes round
  const f = [1, -1].map((side) => after(play({ keys: [[0, 0], [0.4, null]], T: 3, side, rival: { at: () => [-1.05, 0.1] } }), 1.5)).flat(); M.hideBall = mean(f.map((x) => hyp(x.bx - x.x + 1.05, x.bz - x.z - 0.1))); const g = [1, -1].map((side) => after(play({ keys: [[0, 0], [0.4, null]], T: 4, side, rival: { at: (t) => [-1.25 * Math.cos(t * 1.4), 1.25 * Math.sin(t * 1.4)] } }), 1)).flat(); M.hideRound = mean(g.map((x) => { const a = x.t * 1.4; return hyp(x.bx - x.x + 1.25 * Math.cos(a), x.bz - x.z - 1.25 * Math.sin(a)); })); M.hideLost = [...f, ...g].filter((x) => !x.mine).length;}
{ // 4. a tap for a pass, a full bar for a shot
  const wait = (k: BtnName, hold: number, deg: number, fast: boolean, x: number) => PH.flatMap((ph) => [0, 0.27, 0.51].map((d) => { const t0 = 1.5 + d + ph * 0.5, f = play({ keys: [[0, 0, fast], [t0, deg, fast, k], [t0 + hold, deg, fast]], T: t0 + hold + 1.5, ph, x }); return (f.find((q) => q.kick && q.t >= t0)?.t ?? t0 + 9) - t0 - hold; }));
  for (const fast of RUN) { const k = fast ? 'E' : 'k', a = wait('pass', 0.08, 0, fast, -25), c = wait('pass', 0.08, 90, fast, -25), d = wait('shoot', 0.5, 0, fast, 8); M['pass' + k] = mean(a); M['passTop' + k] = most(a); M['side' + k] = mean(c); M['sideTop' + k] = most(c); M['shot' + k] = mean(d); M['shotTop' + k] = most(d); }
}
/** the joints of public/assets/player.json, as in tools/duels.ts: this check needs no assets */
const SKELETON: [string, string | null, number, number, number][] = [
  ['hips', null, 0, 0.97, 0], ['spine', 'hips', 0, 1.09, 0], ['chest', 'spine', 0, 1.25, -0.008], ['neck', 'chest', 0, 1.505, -0.022], ['head', 'neck', 0, 1.595, -0.004], ['clavL', 'chest', 0.03, 1.45, -0.005], ['armL', 'clavL', 0.187, 1.438, -0.015], ['foreL', 'armL', 0.3885, 1.2365, -0.015], ['handL', 'foreL', 0.5688, 1.0562, -0.015],
  ['clavR', 'chest', -0.03, 1.45, -0.005], ['armR', 'clavR', -0.187, 1.438, -0.015], ['foreR', 'armR', -0.3885, 1.2365, -0.015], ['handR', 'foreR', -0.5688, 1.0562, -0.015], ['thighL', 'hips', 0.094, 0.945, 0], ['shinL', 'thighL', 0.108, 0.515, 0.006], ['footL', 'shinL', 0.112, 0.088, -0.022], ['toeL', 'footL', 0.122, 0.022, 0.105],
  ['thighR', 'hips', -0.094, 0.945, 0], ['shinR', 'thighR', -0.108, 0.515, 0.006], ['footR', 'shinR', -0.112, 0.088, -0.022], ['toeR', 'footR', -0.122, 0.022, 0.105]];
{ // 5. the boot that is nearest to the ball around a touch, air between the two; a boot in the ball is as wrong as one beside it
  const film = (keys: Key[], T: number, ph: number, side = 1) => {
    habit = 4711 + Math.round(ph * 1200); const rig = new Rig(SKELETON.map(([n, p, x, y, z]) => ({ n, p, j: [x, y, z] as [number, number, number] }))), a = new Body({ rig, root: { scale: { x: 1.1, y: 1.1, z: 1.1 } }, nod: 0, tilt: 0 } as never), C = newCue(), air: number[] = [], slip: number[] = [];
    const f = play({ keys, T, ph, side, seen: (s, p) => { const b = s.ball, own = b.owner === p; Object.assign(C, { x: p.x, z: p.z, f: p.face, vx: p.vx, vz: p.vz, wish: hyp(p.wx, p.wz), ph: p.ph, own, rub: p.rub, clip: '', t: 0, guard: 0 }); C.look.set(b.x, b.y, b.z); const was = a.ft.map((q) => [q.lock, q.x, q.z] as const); a.update(DT, C, s.now); a.ft.forEach((q, i) => { if (q.lock && was[i][0] && Math.abs(q.pit) < 0.05) slip.push(hyp(q.x - was[i][1], q.z - was[i][2]) / DT); });
      const c = Math.cos(p.face), n = Math.sin(p.face), at = (j: string, dz = 0) => { const v = rig.wp[rig.idx[j]].clone(); if (dz) { const w = v.clone().set(0, 0.01, dz).applyQuaternion(rig.wq[rig.idx[j]]); v.add(w); } v.multiplyScalar(1.1); return [p.x + v.x * c + v.z * n, v.y, p.z - v.x * n + v.z * c]; }; let m = 9; for (const q of ['L', 'R']) { const A = at('foot' + q), B = at('toe' + q, 0.065), u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [b.x - A[0], b.y - A[1], b.z - A[2]], k = Math.max(0, Math.min(1, (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / (u[0] ** 2 + u[1] ** 2 + u[2] ** 2))); m = Math.min(m, hyp(w[0] - u[0] * k, w[1] - u[1] * k, w[2] - u[2] * k) - 0.05 - F.BALL); } air.push(m); } });
    return { air: f.flatMap((x, i) => (x.felt && x.t > 0.8 && x.v > 2.5 ? [least(air.slice(Math.max(0, i - 1), i + 2))] : [])), deep: air.filter((x) => x < -0.09).length / air.length, slip };
  };
  const sets = { run: PH.map((ph) => film([[0, 0]], 4, ph)), fast: PH.map((ph) => film([[0, 0, true]], 5, ph)), turn: PH.flatMap((ph) => [90, 180].map((d) => film([[0, 0], [1.4 + ph * 0.5, d]], 3.4, ph, ph > 0.5 ? -1 : 1))) }; for (const [k, a] of Object.entries(sets)) { M['boot_' + k] = mean(a.flatMap((q) => q.air)); M['bootTop_' + k] = part(a.flatMap((q) => q.air), 0.95); M['deep_' + k] = mean(a.map((q) => q.deep)); M['slip_' + k] = mean(a.flatMap((q) => q.slip)); }
}
{ // 6. whole matches between computers: how the ball is carried and how it is lost
  let own = 0, open = 0, loose = 0, kicks = 0, goals = 0, wide = 0, jump = 0, far = 0, steals = 0, shots = 0, deep = 0, lost = 0; const gaps: number[] = []; for (let m = 0; m < GAMES; m++) {
    const s = new Sim({ half: 90, difficulty: 0.76, seed: 5200 + m, human: false, style: STYLES[m % 5] }, [0.8, 0.8]), I = newInput(), b = s.ball; s.setPhase('kickoff'); for (let i = 0; i < 60 * 400 && s.phase !== 'full' && !s.so; i++) {
      const o = b.owner, st = o?.state, x = b.x, z = b.z; s.step(DT, I); const E = s.events.splice(0); for (const e of E) if (e.e === 'kick') kicks++; else if (e.e === 'goal') goals++; else if (e.e === 'steal') steals++;
      if (s.phase === 'play' && o?.idx && st === 'move') { own++; const g = hyp(b.x - o.x, b.z - o.z); if (b.owner === o && o.state === 'move') { gaps.push(g); if (g > 1.6) far++; if (g > 2.6) wide++; if (hyp(b.x - x, b.z - z) > 0.42) jump++; } if (!b.owner && o.state === 'move' && !E.length) loose++; if (b.owner !== o && b.owner && b.owner.team !== o.team) lost++; if (s.space(o.x, o.z, 1 - o.team) > 6) open++; if (o.x * s.dir[o.team] > F.HX - 26) deep++; }
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    shots += s.stats.shots[0] + s.stats.shots[1];
  }
  Object.assign(M, { mGoals: goals / GAMES, mShots: shots / GAMES, mKicks: kicks / GAMES, mSteals: steals / GAMES, mLost: lost / GAMES, mGap: part(gaps, 0.95), mFar: (100 * far) / own, mLoose: loose / GAMES, mJump: jump, mWide: wide, mOwn: own / GAMES / 60, mOpen: (100 * open) / own, mDeep: (100 * deep) / own });
}

// ------------------------------------------------------------------ before and after
const WAS: Record<string, number> = {
  runBeat: 3.389, fastBeat: 1.89, runGap: 0.742, fastGap: 1.422, runSide: 0.5, fastWay: 41.142, nearGap: 1.422, nearSide: 0, nearWay: 24.63, gok45: 0.539, goE45: 0.406, gok90: 0.623, goE90: 0.522, gok135: 0.772, goE135: 0.756, gok180: 0.872, goE180: 0.922, turnPull: 599.9, turnMagnet: 2.578,
  stillk: 0.262, stillE: 0.434, endk: 0.469, endE: 0.469, rollk: 2, rollE: 4.511, hideBall: 1.651, hideLost: 76, passk: 0.106, passE: 0.106, passTopk: 0.112, passTopE: 0.112, sidek: 0.106, sideE: 0.106, shotk: 0.191, shotE: 0.191, deep_run: 0.164, deep_fast: 0.02, deep_turn: 0.16,
  mGoals: 3.792, mShots: 8.083, mSteals: 3.875, mLost: 1.396, mLoose: 0.021, mFar: 0.006,
};
const row = (what: string, keys: string[], d = 2, by = 1) => console.log(`  ${what.padEnd(58)} ${keys.map((k) => `${(WAS[k] * by).toFixed(d)} -> ${(M[k] * by).toFixed(d)}`.padStart(17)).join('')}`), slower = (k: string, by: number) => M[k] <= WAS[k] + by;
head(`${'önce -> şimdi'.padEnd(60)} ${'koşu'.padStart(17)}${'E'.padStart(17)}`); row('dokunuş / s', ['runBeat', 'fastBeat']); row('topun adamdan en uzak olduğu yer, m', ['runGap', 'fastGap']); for (const d of [45, 90, 135, 180]) row(`${d}° dönüş: yeni yönde 3 m, s`, ['gok' + d, 'goE' + d]); row('ok bırakıldı: adam da top da durdu, s', ['stillk', 'stillE']); row('durduğunda top nerede, m', ['endk', 'endE']); row('dururken top en çok bu hızla geri gelir, m/s', ['rollk', 'rollE']); row('pas, ok ileri: ayaktan çıkar, s', ['passk', 'passE']); row('pas, ok yana: ayaktan çıkar, s', ['sidek', 'sideE']); row('şut ayaktan çıkar, s', ['shotk', 'shotE']); row('ayakkabı topun içinde, karelerin %', ['deep_run', 'deep_fast'], 1, 100);
head('önce -> şimdi'); row('top basan ayağın yanında, dokunuşların %', ['runSide'], 0, 100); row('dönüşte ayak yetişmezken topu çeken adım, dönüş başına', ['turnMagnet']); row('ve o adımların en serti, m/s²', ['turnPull'], 0); row('yanında rakip, E: topun en uzak olduğu yer, m', ['nearGap']); row('yanında rakip, E: top öteki yana, m', ['nearSide']); row('sırtında rakip: top rakibin ne kadar uzağında, m', ['hideBall']); row('sırtında rakip: topu kaybettiği adım', ['hideLost'], 0); row(`${GAMES} maç, maç başına: gol`, ['mGoals'], 1); row('  şut', ['mShots'], 1); row('  topu rakibe kaptırma', ['mLost'], 1); row('  boşta kalan top', ['mLoose'], 1); row('  top 1.6 m ötede, sürülen sürenin %', ['mFar']);

head('1. Koşu'); check('iki ayak sırayla dokunur, top dokunan ayağın yanında', M.runSwap > 0.95 && M.runSide > 0.9 && M.runStep < 0.05, `%${f1(100 * M.runSide)}`); check('koşarken top ayakta kalır', M.runGap < 0.85, `${f2(M.runGap)} m`); check('E ve boş alan: belirgin daha uzağa açar, yine yetişir', M.fastGap > WAS.fastGap * 1.2 && M.fastGap < 2.2 && !M.fastLost && M.fastPull < 15 /* a hand's breadth a second to the side, no more */, `${f2(M.fastGap)} m, ${M.fastLost} kayıp, ${f1(M.fastPull)} m/s²`); check("yalnız E'yi tutan yavaşlamaz", M.fastWay > WAS.fastWay - 0.1 && M.nearWay > WAS.nearWay - 0.1, `${f1(M.fastWay)} m`); check('arkada kalan rakip açmasını engellemez', M.chaseGap > 1.6, `${f2(M.chaseGap)} m`); check('yanında rakip varken kısa tutar, öteki ayağa alır', M.nearGap < 1.2 && M.nearSide > 0.08, `${f2(M.nearGap)} m, ${f2(M.nearSide)} m`);
head('2. Dönüş ve duruş'); check('hiçbir dönüşte ve duruşta top kaybolmaz', !M.turnLost && !M.stopLost, ''); check('koşarken dönüş eskisi kadar çevik', [45, 90, 135, 180].every((d) => slower('gok' + d, 0.01)), ''); check('uzağa açılmış topla dönüş az gecikir', slower('goE45', 0.05) && slower('goE90', 0.12) && slower('goE135', 0.16) && slower('goE180', 0.17), [45, 90, 135, 180].map((d) => f2(M['goE' + d])).join(' / ')); check('mıknatıs yok: yetişemediği topu çekmez', M.turnMagnet < 0.5 && M.turnPull < 25, `${f2(M.turnMagnet)} adım, ${f1(M.turnPull)} m/s²`); check('durunca topu tabanının altına alır, top geriye fırlamaz', Math.max(M.endTopk, M.endTopE) < 0.42 && M.rollk < 1.5 && M.rollE < 4 && slower('stillE', 0.08), `${f2(M.endTopE)} m, ${f1(M.rollE)} m/s`);
{ // the whole pitch turned round: the same arrows towards the other goal
  const keys: Key[] = [[0, 0, true], [2.1, 90, true], [3.2, 200, false], [4.1, null]], a = play({ keys, T: 5 }), gap = most(play({ keys, T: 5, end: -1, side: -1 }).map((x, i) => hyp(x.bx - a[i].bx, x.bz - a[i].bz, x.x - a[i].x, x.z - a[i].z))); check('iki kaleye de aynı', gap < 1e-6, gap.toExponential(0));
}
head('3. Saklama, pas ve şut'); check('sırtındaki rakibe karşı top onda kalır', !M.hideLost && M.hideBall > 1.45, `${f2(M.hideBall)} m`); check('koşarken pas ve şut hiç gecikmez', slower('passk', 0.01) && slower('sidek', 0.01) && slower('shotk', 0.01) && slower('shotE', 0.01), ''); check('top önündeyken de pas bekletmez', M.passE < 0.13 && M.passTopE < 0.2 && M.sideE < 0.24, `ileri ${f2(M.passE)} / ${f2(M.passTopE)} s, yana ${f2(M.sideE)} / ${f2(M.sideTopE)} s`);
head('4. Resim ve maçlar'); check('ayakkabı topa değer, içine girmez', M.deep_run < 0.05 && M.deep_fast < 0.03 && M.deep_turn < 0.05 && M.boot_run > -0.09 && M.bootTop_run < 0.05, `%${f1(100 * M.deep_run)} / %${f1(100 * M.deep_fast)} / %${f1(100 * M.deep_turn)}`); check('maçta top ne sıçrar ne de adamından kopar', !M.mJump && !M.mWide, `${GAMES} maç`); check('denge korunur: gol, şut, kaptırma', Math.abs(M.mGoals / WAS.mGoals - 1) < 0.3 && Math.abs(M.mShots / WAS.mShots - 1) < 0.2 && M.mLost < WAS.mLost * 1.4 && M.mLoose < 1.5, `${f1(M.mGoals)} gol, ${f1(M.mShots)} şut`);
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
