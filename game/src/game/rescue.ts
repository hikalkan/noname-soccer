import { clamp, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { go, meet, read as readBall } from './ai.ts';
import { contact } from './deflection.ts';
import { F } from './field.ts';
import { course } from './keeper.ts';
import { aisle } from './runs.ts';
import { around, laid, LYING, over } from './scramble.ts';
import type { Sim } from './sim.ts';
import type { Ball, Pl, Save } from './types.ts';

/*
 * The second ball in front of goal. A shot has come back off the keeper, a post or a shin, or the keeper is beaten and it rolls on towards the line: for a few seconds neither side has it.
 * The defenders run back to the posts, the attackers follow it up, one of them where it can be laid back to. And whoever comes just in time slides and hooks it away with his boot.
 * Such a slide is worked out from the way he runs and the way the ball goes. If his legs do not get him there, there is none; if he has misjudged it, the ball goes in past his boot.
 * Where a ball goes that has come off the keeper nobody knows before he has seen it: for that moment both sides go on where they were going, but not past the keeper who has stopped it.
 */
export const RESCUE = {
  /** the ground all this is about: metres from the goal line, and to either side of the middle */ DEEP: 24, WIDE: 17,
  /** from here a man with the ball can shoot at any moment: somebody drops back behind the keeper, m from the middle of the goal */ SHOOTS: 24,
  /** seconds after a shot in which a loose ball still is a second ball, and until anybody has seen what has become of it */ AFTER: 3, NOTICE: 0.25,
  /** the share of that time it takes when the ball goes off the keeper to the side he has thrown himself to, and from how far a jump on that tells them anything, m */ TOLD: 0.85, FLIES: 0.9,
  /** share of the usual time to react for a man who stands on his line for nothing else */ READY: 0.65,
  /** nobody sets off for a place he would only get to after so many seconds */ RUN: 1.7, /** and two of a side never go to places nearer to each other than this, m */ APART: 2,
  /** where the boot of the leading leg is while he slides, seen from the middle of him, m (tools/rescue.ts measures it on the skeleton) */ AHEAD: 0.88, BESIDE: 0.34,
  /** so far from there the leg still gets to the middle of a ball, but no further ahead than FULL, stretched as it is; and how high that may be, m */ TOUCH: 0.25, FULL: 0.13, HIGH: 0.7,
  /** steps from the moment he goes down until the boot can be there: before that his hips are still too high for the leg to get so far. And after which it is on its way back */ SOON: 10, LATE: 25, /** so many seconds after going down no ball meets it any more */ OUT: 0.6,
  /** what one push of his legs adds to the way he runs, whichever way it goes, and how fast he slides at most, m/s; slower than LEAST nobody slides at all. Any other slide of the game (`slide` in sim.ts) may take more than that */ PUSH: 4.6, TOP: 10.2, LEAST: 2.6,
  /** so far from the way he faces he can still go down, as with any other slide, and so far round from his slide a boot hooks the ball, radians */ TURN: 1.15, SWEEP: 1.75,
  /** on his feet, with the ball and his own goal ahead of him: so much room he needs to take it down, m, more for every m/s he runs at it, and still more when it has to drop off his chest first; and that near to the line he leaves with it at once */ STOP: 0.5, RUNS: 0.35, DROPS: 0.15, HOME: 9,
  /** the net behind him: he comes to a stop this far behind the line at the latest, m, braking that hard, m/s2 */ NET: 1, GRIP: 22,
};
/** a keeper in the air on his way to a shot, and whoever runs across him there (tools/divepath.ts measures it on the skeletons) */
const LEAP = {
  /** metres from the middle of him to his boots and to his gloves when he is stretched out. Up for a high one his boots are over everybody's hips: only his trunk counts, KNEES */ BOOTS: 0.65, KNEES: 0.25, GLOVES: 0.95, /** arms and trunk lean that far forward to the ball, radians */ TILT: 0.25,
  /** from here on a man on the run minds him, and so much room there has to be between the middle of the two; what is nearer than BALL to the shot is in its way, m */ SEES: 2.5, ROOM: 0.55, BALL: 0.45,
  /** he thinks that far ahead, in steps of TICK, and then sticks to it for a moment, seconds */ LOOK: 0.7, TICK: 0.05, STICKS: 0.15,
  /** what his legs give, m/s2, and how far ahead of his boots his trunk is, seconds of his way */ GO: 16, BRAKE: 23, LEAN: 0.04,
  /** what he can do instead of running on: how far he turns off, radians, and how much of his pace he keeps. The first is to hold */ WAYS: [[0, 0], [0, 0.5], [0.6, 1], [-0.6, 1], [1.2, 1], [-1.2, 1], [1.8, 1], [-1.8, 1]],
  /** what it costs him to step into a shot that would have gone past him and that his own keeper gets to: more than everything else together. And slower than that, m/s, it is no hard shot any more (`touches` in sim.ts) */ SHOT: 100, HARD: 14,
};
/** a keeper on the turf, metres from his hips towards his head: his knees, and the middle of him. And so much room whoever turns off behind his feet leaves to those knees, m: his boots are further out still, and never less than FOOT, however near to them his place is. Whoever has the ball means to go on that far at least, m */
const LEGS = { AT: -0.5, MID: 0.125, ROOM: 0.7, FOOT: 0.36, ON: 6 };
/** Nearer to the middle of him than NEAR, m, a circle round that middle leads over his knees or his head: from there it goes round one of the two, with so much ROOM, m, or KEEPS of what he has of it already, but never less than LEAST. What his legs give in a cut, m/s2, what a metre weighs that he would be short of an end,
 *  and nearer than ON, m, he is on top of him */
const ENDS = { NEAR: 1.05, ROOM: 0.5, LEAST: 0.42, KEEPS: 0.92, TURNS: 23, LATE: 10, ON: 0.3 };
/** A place on top of him nobody gets to: whoever was on his way there stops beside him, so far from the middle of his body, m, braking no harder than that, m/s2 */
const BESIDE = { ROOM: 0.55, BRAKE: 16 };
/** from the line of his body, boots to gloves, `t` seconds into the save, to a place that is (x, z) away from the middle of him, m */
function beside(g: Pl, s: Save, t: number, x: number, z: number) {
  const a = g.face + (g.clip.endsWith('_M') ? -1 : 1) * (Math.PI / 2 - LEAP.TILT), hx = Math.sin(a), hz = Math.cos(a), out = s.again ? 1 : smooth(0.2, 0.75, t / s.hit), l = clamp(x * hx + z * hz, -(s.kind === 'top' ? LEAP.KNEES : LEAP.BOOTS) * out, LEAP.GLOVES * out); return hypot(x - hx * l, z - hz * l);
}
/** the turf slows down whoever slides, m/s2. `t` = seconds since he went down */
export const brake = (t: number) => (t > 0.12 ? lerp(9, 24, smooth(0.2, 0.7, t)) : 0);
/** what that has cost him after so many steps: metres and m/s */
const LOST = [0], SLOWED = [0];
for (let i = 1; i <= RESCUE.LATE; i++) { SLOWED.push(SLOWED[i - 1] + brake(i / 60) / 60); LOST.push(LOST[i - 1] + SLOWED[i] / 60); }
/** Share of a step after which boot and ball are nearest to each other, as long as not all of the ball is over the line by then. -1 = not in this step. (rx, rz) = from the boot to the ball, (vx, vz) = what the step adds to that, `u` = metres from ball to line, `into` = how much of it the step takes */
const nearest = (rx: number, rz: number, vx: number, vz: number, u: number, into: number) => { const near = -(rx * vx + rz * vz) / (vx * vx + vz * vz || 1), over = (u + F.BALL * 0.9) / Math.max(1e-6, into); return over <= 0 || (near > 1.01 && over > 1.5) ? -1 : clamp(near, 0, Math.min(1, over)); };

interface Spot { x: number; y: number; z: number }
/** the way a boot sends the ball: unit vector, how far round from the slide that is, + = to his own left, and what it is worth */
interface Hook { dx: number; dz: number; turn: number; worth: number }
/** a slide that is meant for one ball. at = seconds from going down until boot and ball meet, there and that way it goes */
export interface Lunge { from: number; at: number; x: number; y: number; z: number; dx: number; dz: number; /** the leg that leads: 1 = left, -1 = right */ leg: 1 | -1; /** how the slide begins: which way and how fast */ a: number; v: number; worth: number; /** boot and ball have met, and how fast it has left */ met: boolean; pace: number }
type Job = { x: number; z: number } | null;
/** see `makeWay` */
interface Aside { s: Save; till: number; x: number; z: number; past: boolean }

export class Rescue {
  /** the side whose goal is in danger while nobody has the ball under control, -1 = none */ side: 0 | 1 | -1 = -1;
  private S: Sim; private jobs: Job[] = Array(22).fill(null); private lunges: (Lunge | null)[] = Array(22).fill(null);
  /** he has made up his mind about the ball that was turned at this moment, and did not go */ private stayed: number[] = Array(22).fill(-9);
  private way: { tick: number; team: number; path: Spot[] | null } = { tick: -1, team: -1, path: null };
  /** who of either side was after the ball when they last knew where it goes, and where he wanted to meet it */ private after: ({ p: Pl; x: number; z: number } | null)[] = [null, null];
  constructor(S: Sim) { this.S = S; }

  // ------------------------------------------------------------------ who has seen it?
  /** seconds side t needs to see where a ball goes that has been turned */
  private wait(t: number) { const S = this.S; return S.rival(t) ? lerp(0.42, 0.24, S.hard) : 0.3; }
  /** It has only just come off a keeper, and side t does not know yet where it goes now. What he throws or kicks away is no surprise. Until then none of the computer's men goes for it, and none of them swings at it (`aerials` and `traps` in sim.ts) */
  blind(t: number) { const S = this.S, g = S.ball.last; return !S.ball.owner && !!g && !g.idx && g.state !== 'kick' && S.now - S.turnedAt < this.wait(t) * (this.told(g) ? RESCUE.TOLD : 1); }
  /** Which way he throws himself everybody has seen before his gloves are there, and a ball that goes off them to that side is the one they have been waiting for. One that comes straight back out, or drops off him, they have to look at */
  private told(g: Pl) { const s = g.save, b = this.S.ball; return g.state === 'dive' && !!s?.done && Math.abs(s.z - s.z0) > RESCUE.FLIES && (s.z - s.z0) * b.vz > 0 && Math.abs(b.vz) > Math.abs(b.vx); }
  /** sides that did not know it a step ago */ private dark = [false, false];
  /** Once a step, before anybody thinks: has a side just seen where it goes? Then it looks at once. Its next common look (`read` in ai.ts) would come up to four steps later, and who has to wait how long would be a matter of the clock */
  wakes(): boolean { let woke = false; for (const t of [0, 1]) { const blind = this.blind(t); if (this.dark[t] && !blind) woke = true; this.dark[t] = blind; } return woke; }
  /** Whoever was after it runs on the way he was going, and nobody of the computer's men goes for it on its new way. A person's man goes where the arrows send him: only the help he gets on his way to the ball knows no more than the others do */
  private unaware(t: number) {
    const S = this.S, was = this.after[t], q = S.inter[t], to = was && this.level(was.p, was.x, was.z); if (was?.p.idx && !S.who(was.p)) this.jobs[was.p.id] = to; if (q?.idx && !S.who(q)) S.inter[t] = null;
    for (const { man } of S.people.of(t)) { const at = was?.p === man ? to! : man; man.tx = at.x; man.tz = at.z; }
  }
  /** That the shot has got no further than the keeper everybody has seen, only not where it goes from there. So on his way to (x, z), where he wanted to meet it, he runs until he is level with the gloves and holds up there:
   *  a defender does not sprint on to his own line past a ball that comes back out, nor an attacker into the net after it. He does not turn, that would be to know more than he does */
  private level(p: Pl, x: number, z: number): { x: number; z: number } {
    const g = this.S.ball.last!, at = g.save?.done ? g.save : g, dx = clamp(x, 1.5 - F.HX, F.HX - 1.5) /* not into the net */ - p.x, dz = z - p.z, k = clamp(((at.x - p.x) * dx + (at.z - p.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return { x: p.x + dx * k, z: p.z + dz * k };
  }

  // ------------------------------------------------------------------ is there any danger?
  /** metres in front of the goal line of side t; below -F.BALL all of a ball is over it */
  private front(t: number, x: number) { return F.HX + x * this.S.dir[t]; }
  /** the keeper cannot do anything about it any more: down, past his save, or the ball is behind him */
  private beaten(t: number) {
    const S = this.S, g = S.gk(t); if (g.off || g.state === 'down' || (g.state === 'dive' && !!g.save && (g.save.done || g.save.out === 'miss'))) return true;
    return S.ball.owner !== g && this.front(t, S.ball.x) < this.front(t, g.x) - 0.4;
  }
  private trouble(): 0 | 1 | -1 {
    const S = this.S, b = S.ball; if (S.phase !== 'play' || S.so || S.pk) return -1; const t = b.x * S.dir[0] < 0 ? 0 : 1; if (this.front(t, b.x) > RESCUE.DEEP || Math.abs(b.z) > RESCUE.WIDE) return -1;
    const o = b.owner, g = S.gk(t), last = S.lastShot; if (o) return o.team !== t && o.idx && (this.beaten(t) || hypot(this.front(t, b.x), b.z) < RESCUE.SHOOTS) ? t : -1;
    if (b.shot) return b.shot.by.team !== t ? t : -1; if (b.target) return -1;
    return (last && last.by.team !== t && S.now - last.t < RESCUE.AFTER) || (b.last === g && g.state === 'dive' && g.save?.done) ? t : -1;
  }
  /** The loose ball goes into the goal of side t if nobody touches it: where it is after every step until all of it is over the line. Otherwise null */
  private path(t: number): Spot[] | null {
    const S = this.S, b = S.ball, w = this.way; if (w.tick === S.tick && w.team === t) return w.path; w.tick = S.tick; w.team = t; w.path = null;
    if (b.owner || S.phase !== 'play' || S.so || this.front(t, b.x) > RESCUE.DEEP + 2 || b.vx * S.dir[t] > -1) return null;
    const q = S.ghost(), P: Spot[] = [{ x: q.x, y: q.y, z: q.z }]; for (let i = 0; i < 75; i++) { S.fly(q, 1 / 120, false); S.fly(q, 1 / 120, false); P.push({ x: q.x, y: q.y, z: q.z }); if (this.front(t, q.x) < -F.BALL) { if (Math.abs(q.z) < F.GW && q.y < F.GH) w.path = P; break; } if (q.vx * S.dir[t] >= 0) break; }
    return w.path;
  }

  // ------------------------------------------------------------------ who runs where
  /** together with the ball's path, see `read` in ai.ts: two men for the posts or the place it will go in, one for the most dangerous man; the other side follows up with two. Everybody else keeps his place in the shape */
  read() {
    const S = this.S, was = this.side, had = this.jobs, blind = [this.blind(0), this.blind(1)]; for (const t of [0, 1]) if (!blind[t]) { const p = S.inter[t]; this.after[t] = p && { p, x: p.tx, z: p.tz }; }
    this.side = this.trouble(); if (this.side >= 0 && was < 0 && S.sinceKick < RESCUE.NOTICE) this.side = -1; if (this.side < 0 && was < 0) return;
    this.jobs = Array(22).fill(null); if (this.side >= 0) { for (const p of S.ps) if (blind[p.team]) this.jobs[p.id] = had[p.id]; for (const t of [0, 1]) if (blind[t]) this.unaware(t); this.share(this.side, had, blind); } for (const p of S.ps) if (had[p.id] && !this.jobs[p.id]) this.release(p);
  }
  /** somebody else is quicker there, or nobody is needed there any more: he does not run on to the goal line behind him, he goes back to his place in the shape and thinks again at once */
  private release(p: Pl) { const S = this.S, b = S.ball, plan = S.plan[p.id]; [plan.x, plan.z] = S.anchor(p, b.x, b.z, p.team !== this.side && this.side >= 0); plan.run = false; p.think = 0; }
  /** One man for one place: somebody of that side is sent there or right beside it already, or a person has put him there and lets him stay. Whoever goes for the ball holds none: he may miss it, and the man behind him is not kept away */
  private held(team: number, x: number, z: number) {
    const S = this.S, at = (X: number, Z: number) => hypot(X - x, Z - z) < RESCUE.APART;
    return S.mates(team).some((p) => { const j = this.jobs[p.id]; return j ? at(j.x, j.z) : !!p.idx && p.state === 'move' && !!S.who(p) && at(p.x, p.z) && at(p.x + p.vx * 0.4, p.z + p.vz * 0.4); });
  }
  private share(t: number, had: Job[], blind: boolean[]) {
    const S = this.S, u = 1 - t, b = S.ball, d = S.dir[t], line = -d * F.HX, s = Math.sign(b.z) || 1;
    /** Whoever is there first goes, but nobody swaps with him for a step or two. Returns whether there is somebody for it */
    const send = (team: number, x: number, z: number, fit: (p: Pl) => boolean, most = RESCUE.RUN): boolean => {
      if (blind[team]) return false; if (this.held(team, x, z)) return true; let best: Pl | null = null, bs = most; for (const p of S.mates(team)) {
        if (!p.idx || p.state !== 'move' || this.jobs[p.id] || S.who(p) || p === S.inter[team] || (b.owner && (p === b.owner || p === S.press[team] || (p === S.cover[team] && S.manned(team)))) || !fit(p)) continue;
        const h = had[p.id], T = S.eta(p, x, z) - (h && hypot(h.x - x, h.z - z) < 2.5 ? 0.25 : 0); if (T < bs) { bs = T; best = p; }
      }
      if (best) { this.jobs[best.id] = { x, z }; const plan = S.plan[best.id]; plan.x = x; plan.z = z; plan.run = true; } return !!best;
    };
    // the way into the goal first, then the post the ball is nearer to, then the other one. A keeper on his feet covers his part of it himself
    const g = S.gk(t), open = this.beaten(t), path = this.path(t), end = path?.[path.length - 1], spots = [s * (F.GW - 0.9), -s * (F.GW - 1.1)].filter((z) => !end || Math.abs(z - end.z) > 2.4); if (end) spots.unshift(clamp(end.z, 0.4 - F.GW, F.GW - 0.4));
    if (b.owner && !open) { // the keeper still has it all in front of him. Where they have broken through one man drops back behind him to what he leaves open, everybody else marks as ever. KOLAY's rival does not think of it
      const u0 = this.front(t, b.x), home = S.mates(t).filter((p) => p.idx && this.front(t, p.x) < u0 - 1 && Math.abs(p.z) < 14).length; if (home < 5 && !(S.rival(t) && S.ease > 0.5)) send(t, line + d * 0.9, -s * 1.6, (p) => p.role !== 'FW' && p !== S.sweep[t], 2.6); return;
    }
    let left = open || !b.shot ? 2 : 1; for (const z of spots) if (left && (open || hypot(g.x - line, g.z - z) > 1.6) && send(t, line + d * 0.65, z, (p) => p.role !== 'FW')) left--;
    // goal side of the man who waits for it in front of goal
    let foe: Pl | null = null, near = 14; for (const q of S.mates(u)) { const l = hypot(q.x - line, q.z); if (q.idx && q !== b.owner && q !== S.inter[u] && l < near) { near = l; foe = q; } }
    if (foe) { const m = foe as Pl, l = hypot(m.x - line, m.z) || 1; send(t, m.x + m.vx * 0.2 + ((line - m.x) / l) * 1.1, m.z + m.vz * 0.2 - (m.z / l) * 1.1, (p) => p.role !== 'FW', 1.2); }
    // and the others: somebody at the far post, onside, and somebody in the open for the ball back. On KOLAY the rival is content with one
    const up = (p: Pl) => p.role !== 'DF' && !S.rules.flagged(p), on = (x: number) => S.dir[u] * Math.min(x * S.dir[u], S.rules.line(u) - 0.3); send(u, on(line + d * 5), -s * 2.6, up); if (S.rival(u) && S.ease > 0.5) return;
    let X = 0, Z = 0, bs = -1e9; for (const x of [9.5, 12, 14.5]) for (const z of [0.4 * b.z, 0, -s * 4, s * 4.5]) { const w = Math.min(4, S.space(line + d * x, z, t)) * 0.4 + Math.min(2.5, aisle(S, b.x, b.z, line + d * x, z, t)) * 0.5 - Math.abs(z) * 0.06 - x * 0.05; if (w > bs && hypot(line + d * x - b.x, z - b.z) > 4) { bs = w; X = line + d * x; Z = z; } }
    if (bs > -1e9) send(u, on(X), Z, up);
  }
  /** he has a place to get to: there at a sprint, the last steps with his eyes on the ball */
  runs(p: Pl): boolean { const j = this.side < 0 ? null : this.jobs[p.id]; if (!j) return false; go(p, j.x, j.z, 0.3, 1.2); p.shuffle = !p.run; return true; }
  /** where he is going just now. A keeper who has the ball in his arms is not pressed, as in `field` of ai.ts: everybody goes to his place then */
  private bound(p: Pl): { x: number; z: number } { const S = this.S, o = S.ball.owner; return !o && S.inter[p.team] === p ? { x: p.tx, z: p.tz } : o && o.team !== p.team && o.state !== 'hold' && o.state !== 'dive' && S.press[p.team] === p ? o : this.jobs[p.id] ?? S.plan[p.id]; }
  /** Nobody gets there through the netting or through a keeper on the turf: out of the goal by its mouth, and round the man who lies there. A person sees for himself */
  private detour() {
    const S = this.S; for (const p of S.ps) {
      if (!p.idx || p.off || p.state !== 'move' || S.who(p)) continue; if (p === S.ball.owner) { this.leads(p); continue; } const to = this.bound(p);
      const w = Math.abs(p.z), within = w < F.GW; if (Math.abs(p.x) > F.HX && within !== Math.abs(to.z) < F.GW) { const x = Math.sign(p.x) * (F.HX - 0.6) - p.x, z = Math.sign(p.z) * ((within ? Math.min(w, F.GW - 0.7) : Math.max(w, F.GW + 0.7)) - w), k = hypot(p.wx, p.wz) / hypot(x, z); p.wx = x * k; p.wz = z * k; }
      else for (const t of [0, 1]) if (S.ball.owner !== S.gk(t)) { if (!this.stops(S.gk(t), p, to) && !this.pastEnd(S.gk(t), p, to)) around(S.gk(t), p, to.x, to.z); this.makeWay(S.gk(t), p, to); }
    }
  }
  /** The computer's man has the ball at his foot, and his way leads over a keeper on the turf: he takes it round him, as he would run round him without it. Where he wants to go is up to him (`carry` in ai.ts), his foot and the ball follow his run as ever.
   *  A ball that rolls out of his reach comes first: he goes after it (`follow` in dribble.ts) */
  private leads(p: Pl) { const S = this.S, w = hypot(p.wx, p.wz); if (S.dr.free || w < 0.2) return; for (const t of [0, 1]) around(S.gk(t), p, p.x + (p.wx / w) * LEGS.ON, p.z + (p.wz / w) * LEGS.ON); }
  /** He is beside a keeper on the turf and already has the middle of him behind him, but his way to the other side still leads over the legs: first he goes past the feet, then across. Nearer to the middle of him it is a matter for `roundEnd`, everything else is for `around`. True when he does */
  private pastEnd(g: Pl, p: Pl, to: { x: number; z: number }): boolean {
    const s = g.save; if (g.off || g.state !== 'dive' || !s?.done || (s.kind !== 'low' && s.kind !== 'mid' && s.kind !== 'top') || g.lock - g.t < 0.3) return false; const x = g.x - p.x, z = g.z - p.z, w = hypot(p.wx, p.wz); if (!w || hypot(x, z) > 2) return false;
    const m = g.clip.endsWith('_M') ? -1 : 1, hx = Math.cos(g.face) * m, hz = -Math.sin(g.face) * m /* from his hips to his head */, wx = p.wx / w, wz = p.wz / w, mx = x + hx * LEGS.MID, mz = z + hz * LEGS.MID, D = hypot(to.x - p.x, to.z - p.z); if (mx * wx + mz * wz > 0) return this.roundEnd(g, p, to, mx, mz, hx, hz);
    const dx = x + hx * LEGS.AT, dz = z + hz * LEGS.AT, ahead = dx * wx + dz * wz; if (ahead <= 0 || ahead >= D) return this.roundEnd(g, p, to, mx, mz, hx, hz);
    const near = Math.sign(z * hx - x * hz) || 1 /* past the feet, not back over his hips */, far = hypot(dx, dz), room = clamp(hypot(to.x - p.x - dx, to.z - p.z - dz), LEGS.FOOT, LEGS.ROOM); if ((dx * wz - dz * wx) * near >= room) return false;
    const a = Math.atan2(dx, dz) - near * Math.asin(Math.min(1, room / far)); p.wx = Math.sin(a) * w; p.wz = Math.cos(a) * w; return true;
  }
  /** The place he is on his way to is right where the keeper lies now: as long as nobody knew where the ball goes he was to hold up level with the gloves (`level`), and there they are. He pulls up beside him. Only for a place: whoever goes for the ball or for the man who has it gets as near as he has to. True when it is such a place */
  private stops(g: Pl, p: Pl, to: { x: number; z: number }): boolean {
    const S = this.S, o = S.ball.owner; if (to === o || (!o && S.inter[p.team] === p)) return false; const L = laid(g); if (!L || !g.save!.done) return false;
    const ux = L[2] - L[0], uz = L[3] - L[1], off = (x: number, z: number): [number, number] => { const k = clamp(((x - L[0]) * ux + (z - L[1]) * uz) / (ux * ux + uz * uz || 1), 0, 1); return [L[0] + ux * k - x, L[1] + uz * k - z]; };
    if (hypot(...off(to.x, to.z)) >= BESIDE.ROOM) return false; const [x, z] = off(p.x, p.z), d = hypot(x, z) || 1, most = Math.sqrt(2 * BESIDE.BRAKE * Math.max(0, d - BESIDE.ROOM)) / ((p.run ? 8.6 : 6.1) * p.speed), on = (p.wx * x + p.wz * z) / d; if (on > most) { p.wx -= (x / d) * (on - most); p.wz -= (z / d) * (on - most); } return true;
  }
  /** And while he still has the middle of him, (mx, mz) away, in front of him, but is too near to get round that in a circle: along him to his knees or to his head, and round there. Whichever takes less, with the run he has, but not one he would only get to when he is on top of him. (hx, hz) = from his hips to his head */
  private roundEnd(g: Pl, p: Pl, to: { x: number; z: number }, mx: number, mz: number, hx: number, hz: number): boolean {
    const E = ENDS, w = hypot(p.wx, p.wz), tx = to.x - p.x, tz = to.z - p.z; if (hypot(mx, mz) >= E.NEAR) return false;
    // where his run still takes him along him before it goes the way he wants, m
    const vx = p.vx - g.vx, vz = p.vz - g.vz, on = vx * hx + vz * hz, back = on * (p.wx * hx + p.wz * hz) < 0 ? (on * Math.abs(on)) / (2 * E.TURNS) : 0; if (!over(mx, mz, hx, hz, p.wx / w, p.wz / w, hypot(tx, tz)) && !(back && over(mx - hx * back, mz - hz * back, hx, hz, p.wx / w, p.wz / w, hypot(tx, tz)))) return false;
    const half = (LYING.HEAD - LYING.KNEES) / 2, l = -mx * hx - mz * hz, s = mx * hz - mz * hx, off = Math.abs(s); if (hypot(l - clamp(l, -half, half), off) < E.ON) return false;      // he is on top of him already, the keeper has come to him or somebody has pushed him there: off him, not along him
    // how fast he runs at him, and the time that leaves him when he cannot stop short any more
    const at = (vx * hz - vz * hx) * Math.sign(s), T = at > 0 && (at * at) / (2 * E.TURNS) > off - LEGS.FOOT ? off / at : Infinity;
    const end = (k: number) => { const x = mx + hx * half * k, z = mz + hz * half * k, X = x + hx * E.ROOM * k, Z = z + hz * E.ROOM * k, short = T < Infinity ? Math.max(0, half + LEGS.FOOT - k * (l + on * T) - (E.TURNS / 2) * T * T) : 0; return { k, x, z, cost: hypot(X, Z) + hypot(tx - X, tz - Z) - (k * on * Math.abs(on)) / E.TURNS + short * E.LATE }; }, A = end(-1), B = end(1), e = A.cost < B.cost ? A : B;
    // past that end already he is not sent outwards any more than he has to be
    const turn = e.k * on < 0 ? (on * Math.abs(on)) / (2 * E.TURNS) : 0, into = at > 0 && Math.abs(l) < half ? (Math.sign(s) * at * at) / (2 * E.TURNS) : 0, ex = e.x - hx * turn - hz * into, ez = e.z - hz * turn + hx * into, far = hypot(ex, ez) || 1, room = Math.min(clamp(hypot(tx - e.x, tz - e.z), E.LEAST, e.k < 0 ? LEGS.ROOM : E.ROOM), Math.max(E.LEAST, far * E.KEEPS)), a = Math.atan2(ex, ez) - (Math.sign(s) * e.k || 1) * Math.asin(Math.min(1, room / far)); p.wx = Math.sin(a) * w; p.wz = Math.cos(a) * w; return true;
  }
  /** The keeper throws himself at a shot, and the way this man runs leads right through him before his gloves are there. Nobody can expect a keeper to wait: the man holds his run for a moment, or goes past him where that costs him less. Whoever gets by as he runs notices nothing, and the shot gets no more and no less in its way than before.
   *  He has lost a moment by it, and where he would have been past the shot he may now be right in front of it. So whoever has made way for his own keeper minds that shot until the gloves have it, however far away he is by then (`inShot`). Whoever was in its way from the start, or was about to get there on his own, stays with it: that is his block, and a rival goes for the ball as ever.
   *  Whose ball it is he settles once, when he first sees him fly, and that holds for the whole save: nobody changes his mind about it halfway. Only the way he takes he chooses anew every STICKS seconds */
  private makeWay(g: Pl, p: Pl, to: { x: number; z: number }) {
    const L = LEAP, s = g.save; if (g.state !== 'dive' || !s || s.done || (s.kind !== 'low' && s.kind !== 'mid' && s.kind !== 'top')) return;
    const last = this.aside[p.id], was = last?.s === s ? last : null /* he has made way in this save already */, near = hypot(g.x - p.x, g.z - p.z) <= L.SEES; if (!near && !was?.past) return; if (near && was && g.t < was.till) { p.wx = was.x; p.wz = was.z; return; }
    const free = s.hit - g.t - 1 / 60 /* in the step in which his gloves are there nobody else gets to it */, top = (p.run ? 8.6 : 6.1) * p.speed, n = Math.ceil(Math.min(L.LOOK, s.land - g.t) / L.TICK);
    const q = this.S.ghost(), shot = [{ x: q.x, z: q.z }], him = [course(g, s, g.t)]; for (let i = 1; i <= n; i++) { this.S.fly(q, L.TICK, false); shot.push({ x: q.x, z: q.z }); him.push(course(g, s, g.t + i * L.TICK)); }
    /** he wants to go that way: how much room is missing to the keeper, how far he gets into the way of the ball, and how far it still is to his place then, m */
    const run = (wx: number, wz: number) => {
      let { x, z, vx, vz } = p, body = 0, ball = 0; for (let i = 1; i <= n; i++) {
        const T = i * L.TICK, dx = wx * top - vx, dz = wz * top - vz, a = Math.min(1, ((dx * vx + dz * vz < 0 ? L.BRAKE : L.GO) * L.TICK) / (hypot(dx, dz) || 1)); vx += dx * a; vz += dz * a; x += vx * L.TICK; z += vz * L.TICK;
        body = Math.max(body, L.ROOM - beside(g, s, g.t + T, x + vx * L.LEAN - him[i][0], z + vz * L.LEAN - him[i][1]));
        // in one TICK the shot flies more than a metre: what counts is where the two are nearest to each other on the way, and only until the gloves have it
        const before = Math.min(1, (free - T) / L.TICK + 1); if (before <= 0) continue; const A = shot[i - 1], B = shot[i], rx = x - vx * L.TICK - A.x, rz = z - vz * L.TICK - A.z, ux = x - B.x - rx, uz = z - B.z - rz, k = clamp(-(rx * ux + rz * uz) / (ux * ux + uz * uz || 1), 0, before); ball = Math.max(ball, L.BALL - hypot(rx + ux * k, rz + uz * k));
      } return { body, ball, far: hypot(to.x - x, to.z - z) };
    };
    // his own keeper gets to this one. `past` = with all he had in mind when he first saw him fly it would have gone by him, `stray` = now it would not any more
    const on = run(p.wx, p.wz), own = p.team === g.team && s.shot && s.out !== 'miss' && this.S.ball.shot?.by.team === 1 - p.team, past = own && (was ? was.past : on.body > 0 && !this.inShot(g, p)), stray = !!was && past && this.inShot(g, p); if (!stray && !(near && on.body)) return;
    const a = hypot(p.wx, p.wz) > 0.2 ? Math.atan2(p.wx, p.wz) : Math.atan2(p.x - g.x, p.z - g.z), ball = stray ? 0 : on.ball; let least = on.body * 10 + on.far * 0.3 + (stray ? L.SHOT : 0), best: Aside | null = null;
    for (const [turn, pace] of L.WAYS) { const x = Math.sin(a + turn) * pace, z = Math.cos(a + turn) * pace, r = run(x, z); let c = r.body * 10 + Math.abs(r.ball - ball) * 10 + r.far * 0.3; if (c < least && past && this.inShot(g, p, { x, z })) c += L.SHOT; if (c < least) { least = c; best = { s, till: g.t + L.STICKS, x, z, past }; } }
    if (best) { this.aside[p.id] = best; p.wx = best.x; p.wz = best.z; }
  }
  /** Does the shot hit him before the gloves have it? On his own way, or when he goes `way` from here on. Played on step by step, by the match's own legs, flight and shins (`move`, `fly` and `blocked` in sim.ts): what this says is what would happen.
   *  Nobody runs on like a stone. On his own way he does what he will want by then (`wants`): a defender who goes for the ball stops where he meets it and gets his body behind it. That is a block, even when the way he runs at this very moment leads past it.
   *  For as long as it takes the match has copies of the ball and of the men in it, and whatever is worked out is written into those. Afterwards everything is as it was */
  private inShot(g: Pl, p: Pl, way?: { x: number; z: number }): boolean {
    const S = this.S, dt = 1 / 60, { ball, ps, pred, inter, interT, press, cover, sweep, tick, now, sinceKick } = S, first = inter[p.team];
    // only his own side takes part: a rival might swing at the ball, and that takes dice
    const b: Ball = { ...ball, target: null }, men = way ? ps : ps.map((o): Pl => ({ ...o, off: o.off || o.team !== p.team, trap: o.trap && { ...o.trap } })), q: Pl = way ? { ...p } : men[p.id];
    try {
      S.ball = b; if (!way) { S.ps = men; S.pred = [...pred]; S.interT = [...interT]; S.press = [...press]; S.cover = [...cover]; S.sweep = [...sweep]; S.inter = [null, null]; S.inter[p.team] = first && men[first.id]; }
      for (let t = g.t + dt, i = 0; t < g.save!.hit; t += dt, i++) {
        if (i) { S.tick++; S.now += dt; S.sinceKick += dt; }      // the step the match is in has begun already, and he knows what he wants in it
        if (way) { this.runs(q); q.wx = way.x; q.wz = way.z; } else { if (i) this.wants(q); for (const o of men) if (o !== q) { o.x += o.vx * dt; o.z += o.vz * dt; } }
        S['move'](q, dt); S.fly(b, dt / 2, false); S.fly(b, dt / 2, false); if (hypot(b.vx, b.vy, b.vz) <= LEAP.HARD) return false;
        const c = q.cool > 0 ? null : contact(b, q, S.sinceKick < 0.18); if (c && c.t <= 0 && c.out >= -dt) return true; if (!way) S['traps'](dt);
      }
      return false;
    } finally { Object.assign(S, { ball, ps, pred, inter, interT, press, cover, sweep, tick, now, sinceKick }); }
  }
  /** What he wants in one step of that look ahead, as the match would have it (`step` in sim.ts, `field` in ai.ts): whoever of his side is first at the ball goes and meets it, whoever has a place to get to runs there, anybody else goes on as he was */
  private wants(q: Pl) {
    const S = this.S; if (S.tick % 5 === 0) readBall(S); if (S.inter[q.team] !== q) { this.runs(q); return; }
    const { cool } = q; q.cool = 1; /* no shoulder on the way there: that takes dice as well */ meet(S, q); q.cool = cool;
  }
  /** where he goes instead of into that save, until when he sticks to it, seconds into it, and whether the shot would have gone past him without that */ private aside: (Aside | null)[] = Array(22).fill(null);

  // ------------------------------------------------------------------ the last boot
  /** the slide he is in, if it is one of these */
  lunge(p: Pl): Lunge | null { const L = this.lunges[p.id]; return L && p.state === 'slide' && Math.abs(this.S.now - p.t - L.from) < 0.025 /* he may have made his step already */ ? L : null; }
  /** Which way can a boot send a ball that is (u in front of the line, z) when he slides along `a`? Up the pitch or wide of the goal, never past a post by inches, never into his own net: then there is none. `leg` = only as that one swings */
  private hook(t: number, x: number, z: number, a: number, leg = 0): Hook | null {
    const S = this.S, d = S.dir[t], u = this.front(t, x); let best: Hook | null = null; for (let k = -7; k <= 7; k++) {
      const turn = (k / 7) * RESCUE.SWEEP; if (leg && turn * leg > 0.3) continue; const dx = Math.sin(a + turn), dz = Math.cos(a + turn), up = dx * d, side = Math.sign(dz) || 1, post = F.GW * side - z /* metres to the side until it is level with the post */;
      if (up < 0.03 ? Math.abs(z) < F.GW + 0.4 ? up > -1e-3 || (post / dz) * up + u < 0.4 : ((u + 0.4) / -up) * dz * Math.sign(z) + Math.abs(z) < F.GW + 0.45 : post * side > 0 && Math.abs(dz) > 0.2 && u + (post / dz) * up < 0.4) continue;
      const worth = Math.abs(dz) * 0.5 + (dz * z > 0 ? 0.25 : 0) + up * 0.35 - Math.abs(turn) * 0.2 + Math.min(5, S.space(x + dx * 6, z + dz * 6, 1 - t)) * 0.05; if (!best || worth > best.worth) best = { dx, dz, turn, worth };
    }
    return best;
  }
  /** Does he get a boot to it before it is in, the way he runs now? The best of all the places it passes, or null */
  private reach(p: Pl, path: Spot[]): Lunge | null {
    const R = RESCUE, t = p.team; let best: Lunge | null = null; for (let i = R.SOON; i <= Math.min(R.LATE, path.length - 1); i++) {
      const { x, y, z } = path[i], u = this.front(t, x); if (u < -F.BALL / 2) break; const D = hypot(x - p.x, z - p.z); if (y > R.HIGH || D < R.AHEAD + 0.1 || D > R.AHEAD + 5) continue;
      const to = Math.atan2(x - p.x, z - p.z), H = this.hook(t, x, z, to); if (!H) continue; const leg = (H.turn || z * this.S.dir[t]) > 0 ? -1 : 1, a = to - leg * Math.asin(R.BESIDE / D), T = i / 60, v = (Math.sqrt(D * D - Math.pow(R.BESIDE, 2)) - R.AHEAD + LOST[i]) / T, sx = Math.sin(a), sz = Math.cos(a), push = hypot(sx * v - p.vx, sz * v - p.vz);
      if (v < R.LEAST || v > R.TOP || v - SLOWED[i] < 0.8 || push > R.PUSH || Math.abs(wrapPi(a - p.face)) > R.TURN || this.wood(p, a, D + 0.3)) continue;
      const worth = Math.min(u, 1.5) * 0.5 - push * 0.12 - T * 1.2 + H.worth * 0.3; if (!best || worth > best.worth) best = { from: 0, at: T, x, y, z, dx: H.dx, dz: H.dz, leg, a, v, worth, met: false, pace: 0 };
    }
    return best;
  }
  /** a post stands in the way of his body, `l` metres along `a` */
  private wood(p: Pl, a: number, l: number) { const x = -this.S.dir[p.team] * F.HX - p.x; for (const w of [-F.GW, F.GW]) { const z = w - p.z, k = clamp(x * Math.sin(a) + z * Math.cos(a), 0, l); if (hypot(x - Math.sin(a) * k, z - Math.cos(a) * k) < 0.42) return true; } return false; }
  /** he gets there on his feet, where the ball still can be played */
  private walks(p: Pl, path: Spot[]) { for (let i = 0; i < path.length - 3; i += 2) if (path[i].y < 1.4 && this.S.eta(p, path[i].x, path[i].z, 0.45) < i / 60 - 0.05) return true; return false; }
  /** down he goes. `off` = metres by which he has misjudged how far the ball will be */
  private start(p: Pl, L: Lunge, off = 0) {
    const S = this.S, b = S.ball, v = hypot(b.vx, b.vz) || 1, x = L.x + (b.vx / v) * off - p.x, z = L.z + (b.vz / v) * off - p.z, i = Math.round(L.at * 60), D = hypot(x, z), a = off ? Math.atan2(x, z) - L.leg * Math.asin(Math.min(1, RESCUE.BESIDE / D)) : L.a, w = off ? clamp((D - RESCUE.AHEAD + LOST[i]) / L.at, RESCUE.LEAST, RESCUE.TOP) : L.v;
    S.setState(p, 'slide', L.leg > 0 ? 'slide_M' : 'slide'); const dx = Math.sin(a) * w - p.vx, dz = Math.cos(a) * w - p.vz, k = Math.min(1, RESCUE.PUSH / (hypot(dx, dz) || 1)); p.vx += dx * k; p.vz += dz * k; p.face = Math.atan2(p.vx, p.vz); p.slideHit = p.shuffle = false; p.pressT = 0; p.trap = null; p.lock = S.rng.next(); L.from = S.now; if (Math.abs(off) > RESCUE.TOUCH) { L.x += (b.vx / v) * off; L.z += (b.vz / v) * off; } /* his boot goes where he thinks the ball will be */ this.lunges[p.id] = L; S.emit({ e: 'slide', p });
  }
  /** Somebody at the keyboard wants it away. `sure` = he has asked for a slide; otherwise he stays on his feet when they are quick enough. False: no such ball, or he does not get there */
  press(p: Pl, sure: boolean): boolean {
    if (p.state !== 'move' || p.cool > 0.1 || !p.idx) return false; const path = this.path(p.team), L = path && (sure || !this.walks(p, path)) ? this.reach(p, path) : null; if (!L) return false; this.start(p, L); return true;
  }
  /** Every step, after the people have had their say: does one of the computer's men have to go down now? Only when keeper and running men are too late, and only one of them */
  step() {
    const S = this.S, t = this.side; if (S.phase !== 'play') { if (t >= 0) { this.side = -1; this.jobs.fill(null); } return; } this.detour(); if (t < 0 || S.ball.owner) return; const path = this.path(t); if (!path) return; const turned = S.turnedAt, rival = S.rival(t);
    const wait = this.wait(t), seen = S.now - turned; if (seen < wait * RESCUE.READY) return; const own = S.mates(t); if (own.some((p) => this.lunge(p))) return;
    const g = S.gk(t); if (!this.beaten(t) && (g.state === 'dive' || this.walks(g, path))) return;
    let best: Pl | null = null, L: Lunge | null = null; for (const p of own) { if (!p.idx || p.state !== 'move' || p.cool > 0.1 || S.who(p) || this.stayed[p.id] === turned || (seen < wait && !(this.jobs[p.id] && this.front(t, p.x) < 4))) continue; const l = this.reach(p, path); if (l && (!L || l.worth > L.worth)) { best = p; L = l; } }
    if (!best || !L || own.some((p) => p.idx && p.state === 'move' && !S.who(p) && this.walks(p, path))) return;
    if (!S.rng.chance(rival ? lerp(0.45, 0.85, S.hard) - 0.15 * S.ease : 0.7)) { this.stayed[best.id] = turned; return; }
    this.start(best, L, S.rng.gauss() * (0.1 + 0.02 * Math.max(0, hypot(S.ball.vx, S.ball.vz) - 6)) * (1.7 - best.skill));      // the quicker the ball the easier it is to be a boot's width out
  }
  /** One step of such a slide, before he and the ball make it. The boot meets the ball where the two are nearest to each other, as long as not all of it is over the line. Whatever is in the goal stays in the goal */
  slides(p: Pl, dt: number) {
    const L = this.lunge(p); if (!L) return; const S = this.S, b = S.ball, R = RESCUE, d = S.dir[p.team], into = -p.vx * d, top = Math.sqrt(2 * R.GRIP * Math.max(0, this.front(p.team, p.x) + R.NET)); if (into > top) p.vx *= top / into;
    if (L.met || S.phase !== 'play' || b.owner || S['struck'] || S.rules.second === p || p.t > R.OUT) return;
    const [fx, fz] = this.boot(p, L), rx = b.x - fx, rz = b.z - fz, vx = (b.vx - p.vx) * dt, vz = (b.vz - p.vz) * dt, k = nearest(rx, rz, vx, vz, this.front(p.team, b.x), -b.vx * d * dt); if (k < 0) { this.foresee(p, L, dt); return; }
    const x = b.x + b.vx * dt * k, y = Math.max(F.BALL, b.y + b.vy * dt * k), z = b.z + b.vz * dt * k, ex = rx + vx * k, ez = rz + vz * k; if (!this.gets(p, ex, y, ez)) return;
    const H = this.hook(p.team, x, z, p.face, L.leg), came = hypot(b.vx, b.vy, b.vz), shot = b.shot?.by ?? (S.lastShot && S.now - S.lastShot.t < R.AFTER ? S.lastShot.by : null); b.x = x; b.y = y; b.z = z; S.rules.brush(p);
    if (H) { const v = S.rng.range(8, 10.5) + came * 0.1; b.vx = H.dx * v; b.vz = H.dz * v; b.vy = S.rng.range(1.2, 3); L.dx = H.dx; L.dz = H.dz; } else { b.vx *= 0.45; b.vz *= 0.45; b.vy *= 0.45; }      // from there no boot gets it out: it only takes the pace off it
    b.last = p; b.lastTeam = p.team; b.target = b.shot = null; b.hot = b.curl = b.lift = b.wob = 0; S.lastPassFrom = null; S.sinceKick = 0; S['struck'] = true; p.slideHit = true; p.cool = 0.25; L.met = true; L.at = p.t; L.x = x; L.y = y; L.z = z; L.pace = hypot(b.vx, b.vz);
    if (shot && shot.team !== p.team) S.emit({ e: 'block', p, by: shot, v: came, hot: false }); else S.emit({ e: 'touch', p, v: came });
  }
  /** where the boot of the leading leg is just now */
  private boot(p: Pl, L: Lunge): [number, number] { const s = Math.sin(p.face), c = Math.cos(p.face); return [p.x + s * RESCUE.AHEAD + c * RESCUE.BESIDE * L.leg, p.z + c * RESCUE.AHEAD - s * RESCUE.BESIDE * L.leg]; }
  /** the leg still gets from there to a ball that is (x, z) away from it and y high */
  private gets(p: Pl, x: number, y: number, z: number) { return hypot(x, z) <= RESCUE.TOUCH && x * Math.sin(p.face) + z * Math.cos(p.face) <= RESCUE.FULL && y <= RESCUE.HIGH + 0.1; }
  /** Until the two meet, step by step: when and where that will really be, and which way the ball goes from there. The picture sends his leg there, so it is on its way in time and does not have to jump at the contact.
   *  A ball he will not get to changes nothing: his boot goes where he thinks it will be */
  private foresee(p: Pl, L: Lunge, dt: number) {
    const path = this.path(p.team); if (!path) return; const t = p.team, n = Math.round(p.t / dt), v = hypot(p.vx, p.vz) || 1, slowed = (i: number) => SLOWED[Math.min(RESCUE.LATE, i)]; let [x, z] = this.boot(p, L); x += p.vx * dt; z += p.vz * dt;
    for (let i = 1; i < path.length - 1 && p.t + i * dt <= RESCUE.OUT; i++) {
      const A = path[i], B = path[i + 1], w = Math.max(0, 1 - (slowed(n + i) - slowed(n)) / v) * dt, rx = A.x - x, rz = A.z - z, vx = B.x - A.x - p.vx * w, vz = B.z - A.z - p.vz * w, u = this.front(t, A.x), k = nearest(rx, rz, vx, vz, u, u - this.front(t, B.x)); if (k < 0) { x += p.vx * w; z += p.vz * w; continue; }
      const y = lerp(A.y, B.y, k); if (!this.gets(p, rx + vx * k, y, rz + vz * k)) return; L.at = p.t + i * dt; L.x = lerp(A.x, B.x, k); L.y = y; L.z = lerp(A.z, B.z, k); const H = this.hook(t, L.x, L.z, p.face, L.leg); if (H) { L.dx = H.dx; L.dz = H.dz; } return;
    }
  }
  /** so near to his own goal that a few steps on with the ball are too many */
  home(p: Pl) { return p.idx > 0 && this.front(p.team, p.x) < RESCUE.HOME && Math.abs(p.z) < F.SIXZ; }
  /** On his feet he gets to a ball while he runs at his own goal, and there is no room left to take it down: he would carry it over the line. He turns it away in his stride, wide of the goal or up the pitch: a boot gives it more than a chest does.
   *  Returns how it leaves him, null = he has room enough, or there is no such way */
  away(p: Pl): [number, number, number] | null {
    const S = this.S, b = S.ball, t = p.team, v = -p.vx * S.dir[t], u = this.front(t, b.x), high = smooth(0.6, 1.2, b.y); if (!p.idx || v < 1 || u > RESCUE.STOP + v * (RESCUE.RUNS + RESCUE.DROPS * high) || Math.abs(b.z + (p.vz * u) / v) > F.GW + 0.4) return null;
    const H = this.hook(t, b.x, b.z, p.face); if (!H) return null; const w = lerp(8, 5, high) + S.rng.range(-0.5, 1); return [H.dx * w, lerp(S.rng.range(1, 2.5), 0.5, high), H.dz * w];
  }
  /** He has it, near his own goal and on his way to it: he meant to get to the ball, not to go on with it. From here on he means to go out to his side and up the pitch */
  leave(p: Pl) { const d = this.S.dir[p.team]; if (p.wx * d >= 0 || !this.home(p)) return; p.wx = d * 0.6; p.wz = 0.8 * (Math.sign(p.z + p.vz * 0.3) || 1); }
  /** Any other slide has just hit the ball in front of his own goal: he does not push it into his own net. It goes where his boot can hook it, and where there is no such way it only loses its pace */
  spare(p: Pl) {
    const b = this.S.ball, t = p.team, v = hypot(b.vx, b.vz), u = this.front(t, b.x), up = b.vx * this.S.dir[t]; if (u > 14 || up >= 0 || Math.abs(b.z + (b.vz * (u + F.BALL)) / -up) > F.GW + 0.4) return;
    const H = this.hook(t, b.x, b.z, p.face); b.vx = H ? H.dx * v : b.vx * 0.3; b.vz = H ? H.dz * v : b.vz * 0.3;
  }
}
