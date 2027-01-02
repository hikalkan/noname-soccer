// node --experimental-transform-types tools/besidekeeper.ts - a keeper is on the turf after a parry and somebody is right beside him: does he get to the other side without going over him?
// 1. beside him his place changes to the other side, behind the knees, the middle or the head of him: round the end he can still get to, and there in good time
// 2. a place that is right where the keeper lies now: he pulls up beside him, and goes on as soon as there is something to go for. A ball that lies against the keeper is still his to get
// 3. the keeper has come to him or he has been pushed there: he gets off him by his own legs, without a jump and without a kick
// 4. nobody but the computer's men: a person's man keeps the arrows, in every seat; both sides and both ends of the pitch are the same
// Everybody runs with the match's own legs (`move` in sim.ts). No dice, always the same numbers; exit code 1 when a limit is broken
import { go } from '../src/game/ai.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import type { Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot; type Side = 0 | 1; type Pt = { x: number; z: number };
let broken = 0; const check = (what: string, ok: boolean, is: string) => { if (!ok) broken++; console.log(`  ${ok ? 'ok   ' : 'ERROR'} ${what.padEnd(72)} ${is}`); };
/** metres from the hips of a man who lies there to his knees and to the top of his head, and so near to the line between them, m, nobody gets at a run */
const KNEES = -0.5, HEAD = 0.75, ON = 0.3, RUNS = 1.5;
/** what no pair of legs gives in one step, m/s2 (`steer` in sim.ts) */
const LEGS = 24.5;

/** One match with two men in it: the keeper of side `t` on the turf in front of his goal and somebody of side `u`. (l, a) = metres towards the keeper's head and to the side he looks to, `M` = he lies the other way round */
class Turf {
  s: Sim; g: Pl; p: Pl; private h: Pt; private n: Pt; private at: Pt;
  constructor(t: Side, u: Side, end: 1 | -1, M: boolean, seats: Side[] = []) {
    const s = this.s = new Sim({ half: 600, difficulty: 0.76, seed: 7, human: seats.length > 0, seats: seats.length ? seats : undefined }, [0.8, 0.8]); s.dir = end > 0 ? [1, -1] : [-1, 1]; s.setPhase('play'); s.set = null;
    const g = this.g = s.gk(t), p = this.p = s.mates(u)[6], d = s.dir[t]; for (const q of s.ps) q.off = q !== p && q !== g; s.resetPl(g); s.resetPl(p); this.at = { x: -d * (F.HX - 4), z: 1 };
    const face = (d * Math.PI) / 2, m = M ? -1 : 1; Object.assign(g, { ...this.at, face, vx: 0, vz: 0 }); s.setState(g, 'dive', M ? 'gk_midx_M' : 'gk_midx'); g.lock = 1.5; g.t = 0.5;
    g.save = { kind: 'mid', side: 1, hit: 0.1, x: g.x, y: 1, z: g.z, x0: g.x, z0: g.z, px: g.x, pz: g.z, land: 0.3, out: 'parry', done: true, shot: true }; this.h = { x: Math.cos(face) * m, z: -Math.sin(face) * m }; this.n = { x: Math.sin(face), z: Math.cos(face) }; s.ball.owner = null; s.putBall(0, F.HZ - 2); s.inter = [null, null];
  }
  world(l: number, a: number): Pt { return { x: this.h.x * l + this.n.x * a, z: this.h.z * l + this.n.z * a }; }
  put(l: number, a: number, vl: number, va: number) { const w = this.world(l, a), v = this.world(vl, va); Object.assign(this.p, { x: this.at.x + w.x, z: this.at.z + w.z, vx: v.x, vz: v.z, face: Math.atan2(v.x || -w.x, v.z || -w.z) }); }
  place(l: number, a: number): Pt { const w = this.world(l, a), to = { x: this.at.x + w.x, z: this.at.z + w.z }; Object.assign(this.s.plan[this.p.id], to); return to; }
  seen(): [number, number] { const x = this.p.x - this.at.x, z = this.p.z - this.at.z; return [x * this.h.x + z * this.h.z, x * this.n.x + z * this.n.z]; }
  gap() { const [l, a] = this.seen(); return hyp(l - Math.max(KNEES, Math.min(HEAD, l)), a); }
  /** one step on his way to `to`, as the match does it: what he wants, the way round, his legs. Returns how much his run has changed, m/s */
  step(to: Pt) { const { p, s } = this, vx = p.vx, vz = p.vz; this.g.t = 0.5; go(p, to.x, to.z, 0.3, 1.2); (s.rescue as any).detour(); (s as any).move(p, DT); return hyp(p.vx - vx, p.vz - vz); }
}
const SIDES: Side[] = [0, 1], ENDS = [1, -1] as const, WAYS = SIDES.flatMap((t) => ENDS.flatMap((end) => [false, true].map((M) => ({ t, end, M }))));

console.log('1. The place is on the other side of him');
{
  interface Run { near: number; at: number; l: number }
  const run = (t: Side, end: 1 | -1, M: boolean, l: number, a: number, v: number, at: number, x: number, z: number): Run => {
    const T = new Turf(t, (1 - t) as Side, end, M), side = Math.sign(a); T.put(l, a, v, -side * at); const to = T.place(x, -side * z); let near = 9, when = 9, cross = 9;
    for (let i = 0; i < 150 && when > 8; i++) { T.step(to); if (hyp(T.p.vx, T.p.vz) > RUNS) near = Math.min(near, T.gap()); const [L, A] = T.seen(); if (cross > 8 && A * side < 0) cross = L; if (hyp(T.p.x - to.x, T.p.z - to.z) < 0.5) when = (i + 1) * DT; } return { near, at: when, l: cross };
  };
  const all = WAYS.map(({ t, end, M }) => [-0.6, -0.2, 0.2, 0.6, 0.9].flatMap((l) => [0.6, -0.6, 0.85, -0.85].flatMap((a) => [-4, 0, 4].flatMap((v) => [0, 1].flatMap((at) => [-2, 0, 2].flatMap((x) => [0.7, 2, 3.5].map((z) => run(t, end, M, l, a, v, at, x, z)))))))), one = all[0], on = (r: Run[]) => r.filter((q) => q.near < ON).length;
  check('nobody runs over him', all.every((r) => on(r) === 0), `${all.map(on).join(' ')} of ${one.length} each, nearest ${Math.min(...one.map((r) => r.near)).toFixed(2)} m`);
  check('and everybody gets there', one.every((r) => r.at < 1.6), `${(one.reduce((n, r) => n + r.at, 0) / one.length).toFixed(2)} s on average, the last one after ${Math.max(...one.map((r) => r.at)).toFixed(2)} s`);
  const feet = one.filter((r) => r.l < KNEES).length, head = one.filter((r) => r.l > HEAD && r.l < 8).length; check('round his feet and round his head, as it comes', feet > one.length * 0.2 && head > one.length * 0.2, `${feet} and ${head}`);
  check('the same on both sides, at both ends and however he lies', all.every((r) => r.every((q, i) => Math.abs(q.near - one[i].near) < 1e-6 && q.at === one[i].at)), `${WAYS.length} ways round`);
  // one he could only get to when he is on top of him is no way out: he is level with the knees and runs at them, the place is on the side of the head
  const late = WAYS.map(({ t, end, M }) => run(t, end, M, -0.68, 0.58, -1.2, 4.6, 2.5, 2.5)); check('at a run the end he can still get to, not the shorter way', late.every((r) => r.near >= ON && r.l < KNEES), `${Math.min(...late.map((r) => r.near)).toFixed(2)} m, past the feet`);
}

console.log('2. The place is where he lies');
{
  const stop = WAYS.flatMap(({ t, end, M }) => [-0.3, 0.3, 0.75].flatMap((l) => [0, 0.3].flatMap((a) => [5, 7].map((v) => {
    const T = new Turf(t, t, end, M); T.put(l, 3.6, 0, -v); const to = T.place(l, a); let near = 9, most = 0; for (let i = 0; i < 90; i++) { most = Math.max(most, T.step(to)); near = Math.min(near, T.gap()); } const rest = T.gap(), slow = hyp(T.p.vx, T.p.vz);
    // and then the place is somewhere else, behind him
    const on = T.place(l, -3); let after = 9, at = 9; for (let i = 0; i < 150 && at > 8; i++) { T.step(on); if (hyp(T.p.vx, T.p.vz) > RUNS) after = Math.min(after, T.gap()); if (hyp(T.p.x - on.x, T.p.z - on.z) < 0.5) at = (i + 1) * DT; } return { near, rest, slow, most, after, at };
  }))));
  const low = (k: 'near' | 'after') => Math.min(...stop.map((r) => r[k])), high = (k: 'rest' | 'slow' | 'most' | 'at') => Math.max(...stop.map((r) => r[k]));
  check('he pulls up beside him', low('near') > ON + 0.1 && high('rest') < 1 && high('slow') < 0.3, `never nearer than ${low('near').toFixed(2)} m, and stands ${high('rest').toFixed(2)} m from him at most`);
  check('braking with his legs, nothing stops him', high('most') <= LEGS * DT, `${(high('most') / DT).toFixed(1)} m/s2 at most`);
  check('from there he still gets to the other side, round him', low('after') >= ON && high('at') < 1.9, `never nearer than ${low('after').toFixed(2)} m, after ${high('at').toFixed(2)} s at most`);
  const ball = WAYS.map(({ t, end, M }) => { const T = new Turf(t, (1 - t) as Side, end, M), b = T.world(0.2, 0.33); T.put(0.2, 3, 0, -6); T.place(0.2, 0); const to = { x: T.g.x + b.x, z: T.g.z + b.z }; T.s.putBall(to.x, to.z); T.s.inter[T.p.team] = T.p; T.p.tx = to.x; T.p.tz = to.z; let at = 9; for (let i = 0; i < 90 && at > 8; i++) { T.step(to); if (hyp(T.p.x - to.x, T.p.z - to.z) < 0.35) at = (i + 1) * DT; } return at; });
  check('a ball that lies against the keeper he goes and gets', Math.max(...ball) < 1, `after ${Math.max(...ball).toFixed(2)} s at most`);
}

console.log('3. He is on top of him already');
{
  const off = WAYS.flatMap(({ t, end, M }) => [-0.4, 0.1, 0.68].flatMap((l) => [0.02, 0.15].flatMap((a) => [[-4, 3], [-4, -3], [3, 3], [3, -3], [0, -3]].map(([x, z]) => { const T = new Turf(t, (1 - t) as Side, end, M); T.put(l, a, 0, 0); const to = T.place(x, z); let free = 9, most = 0; for (let i = 0; i < 60; i++) { most = Math.max(most, T.step(to)); if (free > 8 && T.gap() > ON) free = (i + 1) * DT; } return { free, most }; }))));
  check('he gets off him at once', Math.max(...off.map((r) => r.free)) < 0.5, `clear of him after ${Math.max(...off.map((r) => r.free)).toFixed(2)} s at most`);
  check('by his own legs', Math.max(...off.map((r) => r.most)) <= LEGS * DT, `${(Math.max(...off.map((r) => r.most)) / DT).toFixed(1)} m/s2 at most`);
}

console.log('4. A person goes where he likes');
{
  const kept = ([[0], [1], [0, 1], [0, 0]] as Side[][]).flatMap((seats) => seats.map((u, i) => { const T = new Turf((1 - u) as Side, u, 1, false, seats), { s, p } = T; s.people.all[i].man = p; T.put(0, 0.6, 0, 0); T.place(0, -2); const w = T.world(0, -1); p.wx = w.x; p.wz = w.z; (s.rescue as any).detour(); return !!s.who(p) && p.wx === w.x && p.wz === w.z; }));
  check('the arrows are never bent, one person, rivals or partners', kept.every(Boolean), `${kept.filter(Boolean).length}/${kept.length} seats`);
}
console.log(broken ? `\n${broken} broken` : '\nall within the limits'); process.exitCode = broken ? 1 : 0;
