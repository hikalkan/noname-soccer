import { clamp, lerp, smooth } from '../core/math.ts';
import { F } from './field.ts';
import { hypot } from './metric.ts';
import { aids, outlet } from './outlet.ts';
import { RUN, type Run } from './runs.ts';
import type { Sim } from './sim.ts';
import { comeBack, spacing } from './spacing.ts';
import type { Pl, Post } from './types.ts';
import { weave } from './weave.ts';

/** what a place in the attacking shape is for */
export type Job = '' | 'rest' | 'back' | 'side' | 'between' | 'wide' | 'last' | 'box' | 'edge';
export interface Slot { x: number; z: number; k: Job; /** he has left his place to do something for the man on the ball: (x, z) is where that leads to */ run?: Run; /** match time until which he does not start another one */ tired?: number }

/** the places a team fills when it has the ball, the important ones first. x along the attack, z across, both relative to where the ball is or is going. `o` = who has it or gets it */
function places(S: Sim, t: 0 | 1, u: number, z: number, o: Pl | null): Slot[] {
  const L: Slot[] = [], add = (x: number, w: number, k: Job) => L.push({ x, z: clamp(w, -F.HZ + 2, F.HZ - 2), k }), line = S.rules.line(t), wide = Math.abs(z) > (S.mates(t).some((p) => S.slot[p.id]?.k === 'box') ? 10.5 : 13);      // on their way into the box they do not turn round for every step he makes
  const s = Math.abs(z) > 7 ? Math.sign(z) : (S.tilt[t] ||= 1), form = S.forms[t]; S.tilt[t] = s;
  // who stays at home: the two centre-backs, or the three of them across the whole width
  if (form === '3-5-2') { add(Math.min(u - 15, 4), z * 0.3, 'rest'); add(Math.min(u - 13, 8), z * 0.3 + s * 12, 'rest'); add(Math.min(u - 13, 8), z * 0.3 - s * 12, 'rest'); }
  else { add(Math.min(u - 14, 5), z * 0.32 - s * 6, 'rest'); add(Math.min(u - 15, 4), z * 0.32 + s * 7, 'rest'); if (S.cpu(t) && S.care > 0.3) add(Math.min(u - 9, 12), z * 0.3, 'rest'); }      // a careful rival leaves a third man in front of them
  if (u > 20 && wide) { // the ball is out wide near the goal: near post, far post, the ball back to the edge of the area, somebody beside him and behind him
    add(43.8, s * 2.8, 'box'); add(42.5, -s * 6.2, 'box'); add(clamp(u - 4, 32, 37), z * 0.45, 'edge'); if (Math.abs(z) < 23) add(Math.min(u + 8, 45), s * 28, 'wide'); else add(Math.min(u - 1, 38), s * 14, 'side'); add(Math.min(u - 8, 31), z - s * 5, 'back'); add(38.5, -s * 2.4, 'box'); add(Math.min(u - 3, 34), -s * 18, 'wide'); add(Math.min(u - 11, 26), -s * 3, 'back');
  } else if (u > 20) { // in front of goal: runners on both sides of him, a man wide, one behind
    const w = form === '4-3-3' ? 21 : 24; add(line - 0.3, z + s * 7, 'last'); add(line - 0.3, z - s * 7.5, 'last'); add(u + 1.5, z - s * 11, 'side'); add(u - 7, z - s * 2, 'back'); add(Math.min(u + 5, 44), s * w, 'wide'); add(Math.min(u + 3, 42), -s * w, 'wide'); add(u + 0.5, z + s * 10, 'side'); add(u - 9, z + s * 9, 'back');
  } else { // on the way up. All of them: a man between the lines, one beside him and one behind him, both wings. What the front looks like is a matter of the formation
    // `f` = how far out the ball is: the places slide with it from the middle to the wing instead of jumping
    const f = smooth(8, 17, Math.abs(z)), mix = (a: number, b: number) => lerp(a, b, f), between = () => add(clamp(line - 4, u + 4, u + 9), z - s * mix(4, 9) * clamp(1 + (u + 13 - line) / 9, 1, 1.6), 'between'), side = () => add(u + 0.5, z - s * mix(10.5, 12), 'side'), back = () => add(u - 7, z + s * mix(3, -4.5), 'back'), other = () => (f > 0.5 ? add(u + 10, z - s * 21, 'between') : add(u + 4, z + s * 11.5, 'side'));
    // a man from the middle has gone out there with it: whoever has that wing comes inside and takes his place, instead of waiting for him on the line
    const strays = !!o && f > 0.5 && o.role !== 'DF' && Math.abs(o.fz) < 0.5, flank = (x: number, w: number) => (strays ? add(clamp(line - 1, u + 5, u + 14), s * 9, 'last') : add(x, s * w, 'wide'));
    if (form === '4-3-3') { // the wingers stay up on the last line and stretch it, one striker, two men beside the ball
      const x = clamp(line - 1.5, u + 9, u + 19); between(); side(); flank(x, 28); back(); add(line - 0.3, z * mix(0.3, 0.1), 'last'); add(x, -s * mix(27.5, 24), 'wide'); other(); add(u - 8, -s * 15, 'back');
    } else if (form === '3-5-2') { // the whole width belongs to the wing-backs, two strikers side by side
      between(); back(); flank(u + 7, 28.5); add(line - 0.3, mix(z * 0.3 + s * 5, s * 2.5), 'last'); add(u + 5, -s * mix(27.5, 23), 'wide'); add(line - 0.3, mix(z * 0.3 - s * 7, -s * 6), 'last'); side(); other();
    } else { // one striker stays up, the other one links
      between(); side(); flank(u + mix(9, 14), 27); back(); add(line - 0.3, mix(z * 0.4 + s * 6, s * 2.5), 'last'); add(u + mix(8, 5), -s * mix(26, 22), 'wide'); other(); add(u - 8, z - s * 18, 'back');
    }
  }
  return spacing(S, t, L, u, z, line);
}
/** how little a job suits his post (metres of running it is worth). That is a matter of where he belongs on the pitch and of nothing else: whoever gets there does it as well as anybody */
const DISLIKE: Record<Exclude<Job, ''>, Partial<Record<Post, number>>> = {
  rest: { cb: -14, fb: -6, wb: 12, dm: 5, wm: 14, cm: 14, wf: 45, st: 45 }, back: { cb: -1, fb: -1, wb: 2, dm: -7, wm: -2, cm: -2, wf: 14, st: 16 }, side: { cb: 5, fb: 3, wb: 1, dm: -1, wm: -3, cm: -4, wf: 4, st: 7 },
  between: { cb: 14, fb: 9, wb: 6, dm: 4, wm: -2, cm: -3, wf: 0, st: -5 }, wide: { cb: 14, fb: -6, wb: -11, dm: 9, wm: -6, cm: 4, wf: -11, st: 5 }, last: { cb: 32, fb: 28, wb: 14, dm: 16, wm: 5, cm: 6, wf: -1, st: -10 },
  box: { cb: 20, fb: 16, wb: 5, dm: 9, wm: 0, cm: 0, wf: -7, st: -10 }, edge: { cb: 12, fb: 8, wb: 3, dm: -3, wm: -4, cm: -5, wf: 3, st: 4 },
};
const dislike = (p: Pl, k: Job) => (k ? DISLIKE[k][p.post] ?? 0 : 0);
/** who does what: some are on a run, everybody else takes the job that costs the team the least running, and does not swap for nothing */
export function assign(S: Sim, t: 0 | 1) {
  const b = S.ball, o = b.owner ?? b.target, d = S.dir[t], bx = o && !b.owner ? o.tx : b.x + (o ? o.vx * 0.55 : 0), bz = o && !b.owner ? o.tz : b.z + (o ? o.vz * 0.55 : 0), all = S.mates(t).filter((p) => p.idx && p !== o && p.state !== 'down' && !S.who(p));
  for (const { man } of S.people.of(t)) { const s = S.slot[man.id]; if (s?.run) s.run = undefined; }      // a person has taken him over: where he was off to before is nobody's room any more
  const mine = o?.team === t ? o : null, line = S.rules.line(t), on = weave(S, t, mine, bx, bz, all.filter((p) => !aids(S.slot[p.id])), line), aid = outlet(S, t, mine, all.filter((p) => !on.includes(p)), line); if (aid) on.push(aid);      // the runs come first: whoever is left may step out for a short pass
  const busy =(way: Run['way']) => on.some((p) => S.slot[p.id]!.run!.way === way), far = busy('far'), near = busy('near') || busy('dart'), men = all.filter((p) => !on.includes(p)), rooms = places(S, t, clamp(bx * d, -F.HX, F.HX), clamp(bz, -F.HZ, F.HZ), mine).filter((s) => s.k === 'rest' || (s.k === 'box' ? !(s.x > 40 && (s.z * bz < 0 ? far : near)) /* a cross needs both posts, whoever else runs there. One of them is only taken when somebody is on his way to it */ : !on.some((p) => hypot(S.slot[p.id]!.x - s.x * d, S.slot[p.id]!.z - s.z) < RUN.APART)));
  // two of them on a run, and nearly every run leads to the ball or into the middle: then the far wing comes before the place beside the ball, and both wings keep their man
  const kinds = rooms.map((s) => s.k), beside = kinds.indexOf('side'), wing = kinds.lastIndexOf('wide'); if (on.length > 1 && beside >= 0 && beside < wing) rooms.splice(wing, 0, ...rooms.splice(beside, 1)); const L = rooms.slice(0, men.length);
  const cost = (p: Pl, s: Slot) => { const c = S.slot[p.id], same = c && c.k === s.k && hypot(c.x - s.x * d, c.z - s.z) < 8, soon = s.k !== 'box' || s.x < 40 ? 1 : s.z * bz > 0 ? 1.7 : 1.4 /* first the near post, then the far one: whoever can be there first goes there, the last one of the three has time */; return hypot(s.x * d - p.x - p.vx * 0.5, s.z - p.z - p.vz * 0.5) * soon + dislike(p, s.k) + (Math.abs(p.fz) > 0.4 && Math.abs(s.z) > 9 && p.fz * d * s.z < 0 ? 9 : 0) - (same ? 5 : 0); };
  // every man is asked for every job once, and no job, -1, costs as much for all of them. Then the jobs go round by their numbers in L
  const costs = men.map((p) => L.map((s) => cost(p, s))), pays = (i: number, k: number) => (k < 0 ? 6 : costs[i][k]);
  const jobs = men.map(() => -1), free = new Set(men.keys()); for (let k = 0; k < L.length; k++) { let bi = -1, bc = 1e9; for (const i of free) { const c = costs[i][k]; if (c < bc) { bc = c; bi = i; } } if (bi < 0) break; jobs[bi] = k; free.delete(bi); }
  for (let n = 0; n < 4; n++) { let ch = false; for (let i = 0; i < men.length; i++) for (let j = i + 1; j < men.length; j++) if (pays(i, jobs[j]) + pays(j, jobs[i]) < pays(i, jobs[i]) + pays(j, jobs[j]) - 0.5) { const q = jobs[i]; jobs[i] = jobs[j]; jobs[j] = q; ch = true; } if (!ch) break; }
  men.forEach((p, i) => { const s = jobs[i] < 0 ? null : L[jobs[i]]; S.slot[p.id] = s ? { x: clamp(s.x, -F.HX + 3, F.HX - 2) * d, z: s.z, k: s.k, tired: S.slot[p.id]?.tired } : null; if (s?.k === 'box' && !S.rival(t)) p.think = 0; });      // the line drops with the ball: who runs into the box looks along it all the time, or he is always two steps behind it
  comeBack(S, t, men, line);
}
/** the widest gap in the opponents' last line near z, and not far from where he is already (`at`): two of the same width are not worth running to and fro */
export function gapIn(S: Sim, t: number, z: number, reach: number, at: number): number {
  const d = S.dir[t], line = S.rules.line(t), zs = S.ps.filter((q) => q.team !== t && q.idx && !q.off && q.x * d > line - 5).map((q) => q.z); let best = z, bs = -1e9;
  for (let c = z - reach; c <= z + reach; c += 1.5) { let m = 5; for (const w of zs) m = Math.min(m, Math.abs(w - c)); const s = m - Math.abs(c - z) * 0.18 - Math.abs(c - at) * 0.12; if (s > bs) { bs = s; best = c; } } return clamp(best, -F.HZ + 3, F.HZ - 3);
}
