// node tools/keeperpath.ts [scenes] [show] - who runs through a keeper on the turf, and why? `show` = 1 prints the last steps of every one of them
// 1. grid: one man on the run, a keeper on the turf in front of him and a place behind him to get to, further off and right behind his back: every pace, angle and offset. And one who is beside him already when his place changes to the other side, behind the feet
// 2. the scenes of tools/afterparry.ts, and as many again that nothing has been tuned on. `before` is the way round as it was: the side the place is on, however he runs. It is written down here, not imported
// Limits are written here on purpose. The exit code is 1 when one of them is broken.
import { Rng, wrapPi } from '../src/core/math.ts';
import { go } from '../src/game/ai.ts';
import { F } from '../src/game/field.ts';
import { around } from '../src/game/scramble.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Input, type Pl } from '../src/game/types.ts';

type Side = 0 | 1; type End = 1 | -1; type Way = typeof around;
const SCENES = +(process.argv[2] ?? 400), SHOW = process.argv[3] === '1', DT = 1 / 60, IDLE = newInput(), hyp = Math.hypot, LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const, SIDES: readonly Side[] = [0, 1], ENDS: readonly End[] = [1, -1];
let R = new Rng(3), bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); };
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0), mean = (a: number[]) => sum(a) / (a.length || 1);

/** seen from the keeper's hips: metres towards his head, and to the side he looks to */
function seen(g: Pl, x: number, z: number): [number, number] { const m = g.clip.endsWith('_M') ? -1 : 1, f = Math.sin(g.face), c = Math.cos(g.face); return [(x * c - z * f) * m, x * f + z * c]; }
/** metres from the middle of a man to the keeper as he lies there, from his knees to his head */
function gap(p: Pl, g: Pl) { const [l, a] = seen(g, p.x - g.x, p.z - g.z); return hyp(l - Math.max(-0.5, Math.min(0.75, l)), a); }
const lies = (g: Pl) => g.state === 'dive' && !!g.save?.done && g.t >= g.save.land && g.lock - g.t > 0.3 && ['low', 'mid', 'top'].includes(g.save.kind);
const before: Way = (g, p, x, z) => {
  const s = g.save; if (g.off || g.state !== 'dive' || !s?.done || !['low', 'mid', 'top', 'smother'].includes(s.kind) || g.lock - g.t < 0.3) return; const m = g.clip.endsWith('_M') ? -1 : 1, mx = g.x + Math.cos(g.face) * m * 0.125, mz = g.z - Math.sin(g.face) * m * 0.125, dx = mx - p.x, dz = mz - p.z, far = hyp(dx, dz); if (far > 4) return;
  const tx = x - p.x, tz = z - p.z, D = hyp(tx, tz) || 1, ahead = (dx * tx + dz * tz) / D, side = (dx * tz - dz * tx) / D, room = Math.min(1.05, hyp(x - mx, z - mz)); if (ahead <= 0 || ahead >= D || Math.abs(side) >= room) return;
  const a = Math.atan2(dx, dz) - (side < 0 ? -1 : 1) * Math.asin(Math.min(1, room / far)), v = hyp(p.wx, p.wz); p.wx = Math.sin(a) * v; p.wz = Math.cos(a) * v;
};
/** how often what he wants jumps from one side of his way to the other: more than once is a zigzag */
class Weave { n = 0; private last = 0; add(p: Pl) { const v = hyp(p.vx, p.vz), w = hyp(p.wx, p.wz); if (v < 2 || w < 0.3) return; const a = wrapPi(Math.atan2(p.wx, p.wz) - Math.atan2(p.vx, p.vz)), k = Math.abs(a) > 0.35 ? Math.sign(a) : 0; if (k && this.last && k !== this.last) this.n++; if (k) this.last = k; } }

console.log('1. Tek koşucu');
{
  const s = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8]), g = s.gk(0), p = s.mates(0)[3]; for (const q of s.ps) q.off = q !== p && q !== g; s.setPhase('play'); s.set = null;
  /** v = pace, turn = how far his way is off the straight one to the keeper, x = the place, from the keeper's hips to his head */
  const run = (way: Way, v: number, turn: number, x: number, u: number, m: string) => {
    s.resetPl(p); s.resetPl(g); Object.assign(g, { x: 0, z: 0, face: 0, t: 0.4 }); s.setState(g, 'dive', 'gk_midx' + m); g.t = 0.4; g.lock = 1.5; g.save = { kind: 'mid', side: 1, hit: 0.1, x: 0, y: 1, z: 0, x0: 0, z0: 0, px: 0, pz: 0, land: 0.3, out: 'parry', done: true, shot: true };
    Object.assign(p, { x: 0, z: 3.2, vx: Math.sin(turn) * v, vz: -Math.cos(turn) * v, face: Math.atan2(Math.sin(turn), -Math.cos(turn)) }); const w = new Weave(); let near = 9, at = 9; for (let i = 0; i < 180 && at > 8; i++) { g.t = 0.5; go(p, x, u, 0.3, 1.2); way(g, p, x, u); w.add(p); (s as any).move(p, DT); if (hyp(p.vx, p.vz) > 1.5) near = Math.min(near, gap(p, g)); if (hyp(p.x - x, p.z - u) < 0.5) at = (i + 1) * DT; }
    return { near, at, n: w.n };
  };
  const all = (way: Way) => [0, 3, 5, 7, 8.6].flatMap((v) => [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].flatMap((t) => [-2.5, -1.5, -0.7, 0, 0.7, 1.5, 2.5].flatMap((x) => [-1.2, -2, -3].flatMap((u) => ['', '_M'].map((m) => run(way, v, t, x, u, m)))))), A = all(before), B = all(around), thru = (a: typeof A) => a.filter((r) => r.near < 0.3).length, at = (a: typeof A) => mean(a.map((r) => r.at)), zig = (a: typeof A) => a.filter((r) => r.n > 1).length;
  ok('hiçbir hızda ve açıda içinden geçmez', !thru(B), `${thru(A)} → ${thru(B)}/${B.length}, en yakın ${Math.min(...A.map((r) => r.near)).toFixed(2)} → ${Math.min(...B.map((r) => r.near)).toFixed(2)} m`);
  ok('yerine geç kalmaz', at(B) < at(A) + 0.03 && B.every((r) => r.at < 2), `ortalama ${at(A).toFixed(3)} → ${at(B).toFixed(3)} s, en geç ${Math.max(...A.map((r) => r.at)).toFixed(2)} → ${Math.max(...B.map((r) => r.at)).toFixed(2)} s, en çok kaybeden ${Math.max(...B.map((r, i) => r.at - A[i].at)).toFixed(2)} s`);
  ok('zikzak yapmaz', zig(B) <= zig(A), `${zig(A)} → ${zig(B)}`);
  { // the ball lies right behind him, nearer to the middle of him than his head and his knees are: only round one of them, and it is still to be had
    const close = (way: Way) => [0, 3, 5, 7, 8.6].flatMap((v) => [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6].flatMap((t) => [-0.4, 0.1, 0.6].flatMap((x) => [-0.45, -0.7, -0.9].flatMap((u) => ['', '_M'].map((m) => run(way, v, t, m ? -x : x, u, m)))))), A = close(before), B = close(around);
    ok('yeri hemen ardındayken de üstünden atlamaz, oraya yine varır', thru(B) <= thru(A) / 2 && B.every((r) => r.at < 3), `${thru(A)} → ${thru(B)}/${B.length}, en yakın ${Math.min(...A.map((r) => r.near)).toFixed(2)} → ${Math.min(...B.map((r) => r.near)).toFixed(2)} m; ortalama ${at(A).toFixed(3)} → ${at(B).toFixed(3)} s, en geç ${Math.max(...B.map((r) => r.at)).toFixed(2)} s`);
  }

  /** he is beside the keeper, `l` towards his head and `a` to the side, running at `v` along him, and all of a sudden his place is on the other side, behind the feet. `legs` = as the match does it, otherwise only with `around` */
  const turn = (legs: boolean, l: number, a: number, v: number, x: number, u: number, k: number) => {
    s.resetPl(p); s.resetPl(g); s.setState(g, 'dive', k < 0 ? 'gk_midx_M' : 'gk_midx'); Object.assign(g, { x: 0, z: 0, face: 0, t: 0.5, lock: 1.5 }); g.save = { kind: 'mid', side: 1, hit: 0.1, x: 0, y: 1, z: 0, x0: 0, z0: 0, px: 0, pz: 0, land: 0.3, out: 'parry', done: true, shot: true };
    const X = x * k; Object.assign(p, { x: l * k, z: a, vx: v * k, vz: 0, face: (Math.sign(v || 1) * k * Math.PI) / 2 }); Object.assign(s.plan[p.id], { x: X, z: u }); let near = 9, at = 9;
    for (let i = 0; i < 180 && at > 8; i++) { g.t = 0.5; go(p, X, u, 0.3, 1.2); if (legs) (s.rescue as any).detour(); else around(g, p, X, u); (s as any).move(p, DT); if (hyp(p.vx, p.vz) > 1.5) near = Math.min(near, gap(p, g)); if (hyp(p.x - X, p.z - u) < 0.5) at = (i + 1) * DT; }
    return { near, at, n: 0 };
  };
  const turns = (legs: boolean) => [-0.9, -0.6, -0.3, 0].flatMap((l) => [0.5, 0.7, 0.9].flatMap((a) => [1, -1].flatMap((side) => [-4, 0, 2.5, 5].flatMap((v) => [-1.5, -2.4, -4].flatMap((x) => [-0.3, -0.7, -1.5].flatMap((u) => [1, -1].map((k) => turn(legs, l, a * side, v, x, u * side, k)))))))), C = turns(false), E = turns(true);
  ok('yanındayken yeri ayaklarının ardına geçince de', thru(E) < thru(C) / 2, `bacaklarından geçen ${thru(C)} → ${thru(E)}/${E.length}, en yakın ${Math.min(...C.map((r) => r.near)).toFixed(2)} → ${Math.min(...E.map((r) => r.near)).toFixed(2)} m; ortalama ${at(C).toFixed(3)} → ${at(E).toFixed(3)} s, en çok kaybeden ${Math.max(...E.map((r, i) => r.at - C[i].at)).toFixed(2)} s`);
  ok('ve bununla hiç kimse ona daha çok yaklaşmaz', E.every((r, i) => r.near > Math.min(0.3, C[i].near) - 0.01), `en çok yaklaşan ${Math.max(...E.map((r, i) => Math.min(0.3, C[i].near) - r.near)).toFixed(2)} m`);
}

/** the way through the net as in rescue.ts, and round the keeper as it was */
function old(s: Sim) {
  const r = s.rescue as any; r.detour = () => {
    for (const p of s.ps) { if (!p.idx || p.off || p.state !== 'move' || p === s.ball.owner || s.who(p)) continue; const to = r.bound(p), w = Math.abs(p.z), within = w < F.GW;
      if (Math.abs(p.x) > F.HX && within !== Math.abs(to.z) < F.GW) { const x = Math.sign(p.x) * (F.HX - 0.6) - p.x, z = Math.sign(p.z) * ((within ? Math.min(w, F.GW - 0.7) : Math.max(w, F.GW + 0.7)) - w), k = hyp(p.wx, p.wz) / hyp(x, z); p.wx = x * k; p.wz = z * k; } else for (const t of SIDES) if (s.ball.owner !== s.gk(t)) before(s.gk(t), p, to.x, to.z); }
  };
}
/** the person of tools/afterparry.ts */
function hand(s: Sim, I: Input, T: number, at: [number, number]) {
  const c = s.ctrl, b = s.ball, has = b.owner === c, q = I.shoot, on = has && q.t < 0.2, knows = T > 0.3, x = has ? s.dir[c.team] : (knows ? b.x + b.vx * 0.3 : at[0]) - c.x, z = has ? 0 : (knows ? b.z + b.vz * 0.3 : at[1]) - c.z, l = hyp(x, z) || 1;
  q.pressed = on && !q.down; q.released = !on && q.down; q.down = on; q.t = on ? q.t + DT : 0; I.mx = x / l; I.mz = z / l; I.sprint = true;
}
interface Told { /** men of the computer who have run through him, those of them on a second dive that began less than half a second before, and those with the ball at their feet */ over: number; late: number; led: number; /** men who had to go round him, how near they came at a run, and how many of them went to and fro */ round: number; near: number[]; zig: number; first: number; goal: boolean }
function scene(n: number, t: Side, end: End, k: number, was: boolean): Told | null {
  R = new Rng(9000 + n); const s = new Sim({ half: 600, difficulty: LEVELS[k][1], seed: 100 + n, human: true }, [0.8, 0.8]), b = s.ball, u = (1 - t) as Side, g = s.gk(t), by = s.mates(u)[9]; if (was) old(s); s.dir = (end > 0) === (t === 0) ? [1, -1] : [-1, 1]; const d = s.dir[t], own = (x: number) => F.HX + x * d;
  s.setPhase('play'); s.set = null; s.now = 9; s.tick = n % 5; s.wet = n & 1; const X = d * (R.range(15, 26) - F.HX), Z = R.range(-10, 10), run = newInput();
  for (const p of s.ps) { const [x, z] = s.anchor(p, X, Z, p.team === u); Object.assign(p, { x: Math.max(-F.HX + 2, Math.min(F.HX - 2, x + R.range(-2, 2))), z: z + R.range(-2, 2), face: Math.atan2(X - x, Z - z) }); }
  Object.assign(by, { x: X, z: Z, face: (-d * Math.PI) / 2 }); s.ctrl = u ? s.nearest(0, X, Z, 1) : by; s.putBall(X - d * 0.5, Z); s.gain(by); run.mx = u ? 0 : -d;
  for (let i = R.range(50, 80); i > 0; i--) { by.think = 9; s.step(DT, run); s.events.length = 0; if (b.owner !== by || s.phase !== 'play') return null; } const dist = own(b.x), from = b.z; if (dist < 7) return null;
  const to = R.range(-3.6, 3.6), v = R.range(20, 31); g.react = R.range(0.1, 0.19); by.cool = 0.5; s.putBall(b.x, from); (s as any).launch(-d * F.HX, R.range(0.15, 2.3), to, hyp(dist, to - from) / v); b.last = by; b.lastTeam = u; s.sinceKick = 0; s.turnedAt = s.now; b.shot = { by, t: 0, on: false, fine: false, dist, pen: false }; s.lastShot = { by, t: s.now };
  for (let i = 0; i < 120; i++) { s.step(DT, IDLE); const e = s.events.find((e) => e.e === 'save'); s.events.length = 0; if (e?.e === 'save') { if (e.caught) return null; break; } if (b.owner || s.phase !== 'play' || i === 119) return null; }
  const r: Told = { over: 0, late: 0, led: 0, round: 0, near: [], zig: 0, first: 3, goal: false }, I = newInput(), at: [number, number] = [b.x, b.z], t0 = s.now, log: string[][] = s.ps.map(() => []), hit = new Set<number>(), men = new Map<number, { near: number; w: Weave }>(); let got = 9, T = 0;
  while (T < 3 && !(b.owner && got < 8 && T > got + 1.5)) {
    hand(s, I, T, at); s.step(DT, I); s.events.length = 0; T = s.now - t0; if (s.phase !== 'play') { r.goal = s.phase === 'goal' && s.lastGoal === u; break; } if (b.owner && got > 8) { got = T; r.first = b.owner === g ? 2 : b.owner.team === t ? 0 : 1; }
    for (const p of s.ps) {
      if (!p.idx || p.off || p.state !== 'move' || s.who(p)) continue; const o = (s.rescue as any).bound(p), D = gap(p, g), v = hyp(p.vx, p.vz);
      if (SHOW && !was) { const [l, a] = seen(g, p.x - g.x, p.z - g.z), [vl, va] = seen(g, p.vx, p.vz), [wl, wa] = seen(g, p.wx, p.wz), [ol, oa] = seen(g, o.x - g.x, o.z - g.z); log[p.id].push(`    ${T.toFixed(2)} s, ${b.owner === p ? 'toplu' : !b.owner && s.inter[p.team] === p ? 'topa' : b.owner && b.owner.team !== p.team && s.press[p.team] === p ? 'baskıya' : 'yerine'}${p.leap ? ' havada' : ''}: uzak ${D.toFixed(2)}, yer ${l.toFixed(2)} ${a.toFixed(2)}, hız ${vl.toFixed(1)} ${va.toFixed(1)}, ister ${wl.toFixed(2)} ${wa.toFixed(2)}, hedef ${ol.toFixed(2)} ${oa.toFixed(2)} | kaleci ${g.state} ${g.t.toFixed(2)}/${g.lock.toFixed(2)} ${g.save?.done ? 'yerde' : 'uçar'}${g.save?.again ? ' ikinci' : ''} ${hyp(g.vx, g.vz).toFixed(1)}`); }
      if (!lies(g) || b.owner === g) continue; const tx = o.x - p.x, tz = o.z - p.z, L = hyp(tx, tz) || 1, dx = g.x - p.x, dz = g.z - p.z, f = (dx * tx + dz * tz) / L; if (b.owner !== p && f > 0 && f < L && Math.abs(dx * tz - dz * tx) / L < 1 && f < 4 && !men.has(p.id)) men.set(p.id, { near: 9, w: new Weave() });
      const m = men.get(p.id); if (m) { if (v > 1.5) m.near = Math.min(m.near, D); if (D < 4) m.w.add(p); }
      if (D < 0.3 && v > 1.5 && !hit.has(p.id)) { hit.add(p.id); r.over++; if (b.owner === p) r.led++; if (g.save!.again && g.t < 0.5) r.late++; if (SHOW && !was) console.log(`  ${LEVELS[k][0]} ${t ? 'rakip' : 'insan'} kalesi, sahne ${n}, uç ${end}, ${p.team === t ? 'savunma' : 'hücum'} ${p.role} ${p.id}\n${log[p.id].slice(-40).filter((_, i, a) => (a.length - 1 - i) % 4 === 0).join('\n')}`); }
    }
  }
  r.round = men.size; for (const m of men.values()) { r.near.push(m.near); if (m.w.n > 1) r.zig++; } return r;
}
console.log(`\n2. Sahneler`);
for (const [name, base] of [['afterparry sahneleri', 0], ['yeni sahneler', 6 * SCENES]] as const) {
  const play = (was: boolean) => LEVELS.flatMap((_, k) => SIDES.flatMap((t) => ENDS.flatMap((end) => Array.from({ length: SCENES }, (_, n) => scene(base + n + (2 * k + t) * SCENES, t, end, k, was)).filter((r) => r !== null)))), A = play(true), B = play(false), over = (a: Told[]) => sum(a.map((r) => r.over)), near = (a: Told[]) => { const x = a.flatMap((r) => r.near).filter((v) => v < 9).sort((p, q) => p - q); return x[Math.floor(x.length * 0.05)] ?? 9; }, zig = (a: Told[]) => sum(a.map((r) => r.zig)), pc = (a: Told[], f: (r: Told) => boolean) => ((100 * a.filter(f).length) / a.length).toFixed(1);
  console.log(`  ${name}: ${A.length} çelme, etrafından geçmesi gereken ${sum(A.map((r) => r.round))} → ${sum(B.map((r) => r.round))} | ilk alan savunma %${pc(A, (r) => !r.first)} → %${pc(B, (r) => !r.first)}, hücum %${pc(A, (r) => r.first === 1)} → %${pc(B, (r) => r.first === 1)}, gol %${pc(A, (r) => r.goal)} → %${pc(B, (r) => r.goal)}`);
  ok('içinden geçen azalır', over(B) <= over(A) / 2, `${over(A)} → ${over(B)}, ikinci uzanışta üstüne düştüğü ${sum(A.map((r) => r.late))} → ${sum(B.map((r) => r.late))}, topla ${sum(A.map((r) => r.led))} → ${sum(B.map((r) => r.led))}; en yakın yirmide bir ${near(A).toFixed(2)} → ${near(B).toFixed(2)} m`); ok('zikzak artmaz', zig(B) <= zig(A) * 1.05 + 1, `${zig(A)} → ${zig(B)}`);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
