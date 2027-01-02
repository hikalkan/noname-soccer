import { hypot, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { course, PASS, receiver } from './passing.ts';
import { aisle, free, inside, type Run } from './runs.ts';
import type { Slot } from './shape.ts';
import type { Sim } from './sim.ts';
import { BODY, HEEL } from './strike.ts';
import type { Pl } from './types.ts';

/*
 * A short way out for a person who is pressed or shields the ball: somebody beside or behind him whom a tap on the pass button reaches. The shape and the runs bring men near him, but now and then every one of them
 * stands behind a rival. Then a single one of them takes one step out of that shadow and stays there as long as he is needed: with whoever is free in front that makes a triangle. While there is a way out,
 * or the shape brings one in a moment, nobody moves; nobody who can be played to already gives that up, and when no step gets anybody there first they all keep their places.
 * Only for a side somebody plays for, and only a man nobody plays. No dice are thrown. Metres, seconds, radians.
 */
export const OUTLET = {
  /** a rival this near to the man on the ball presses him; he lets go of the helper again when it is that much more */ NEAR: 4, RELIEF: 2,
  /** no further up than this, there everybody has his place around the goal; faster than this he runs with the ball and wants grass, not help. Whoever has stepped out for him stays while he jogs, up to the second one */ UP: 20, PACE: [5.5, 7],
  /** out here, so far from the middle, he is helped that much further up, as far as their goal line: in front of goal they wait for the high ball, and the short one back is somebody else's. Who has come for him stays until he is that much further inside */ WING: 14, INSIDE: 3, MORE: 30,
  /** the length of a way out, and the share of it that may lead up the pitch, 1 = straight ahead; a man further off than FAR does not get there with one step */ SHORT: [4.5, 14], AHEAD: 0.6, FAR: 20,
  /** so many seconds ahead he reckons with the man on the ball */ ON: 0.4, /** and where he sets off for is still a short way out so long after he has got there: whoever walks on would leave him behind */ LASTS: 0.6,
  /** so long he has had the ball before anybody sets off: until then the shape has not had a look at it, and mostly it brings somebody itself */ HAD: 0.25,
  /** a way is open with so much grass around him, so far from the nearest rival to its line, and so much time in hand; one he sets off for has to be better than that */ GRASS: 2.2, SEE: 1.5, HAND: 0.15, SPARE: 0.3,
  /** the share of GRASS and SEE he needs to set off, and to stay: the rivals move as well, and he does not turn round for half a metre */ EDGE: [1.2, 0.8],
  /** so wide the line to somebody else is left alone, and so far from his place he stays */ ASIDE: 2.2, ROOM: 5, /** radians between him and somebody else no further off than NEXT metres: any less, and the arrow may find the other one. What a whole radian of it costs */ SPLIT: 0.6, NEXT: 22, SAME: 1,
  /** one step: how far, how long it may take, for a man who has just sprinted as well, and how much sooner than any rival he is there */ STEP: [2, 3.2, 4.6, 6, 7.8], REACH: 1.5, LITTLE: 0.8, FIRST: 0.1, /** m/s over the last metres of somebody who does not run to his place */ STROLL: 2,
  /** so many seconds on the way he is going now, and he is still so far short of the offside line: whoever waits on it or beyond it has to come back first, and until then nobody can play him */ DRIFT: 0.3, SHY: 0.2, /** m: this near to his place he is there */ HERE: 0.8,
  /** Up there, when no such step gets anybody free, somebody comes late for it: from further off, a longer way, and the place he goes to only has to be open, not more than that */
  LATE: { FAR: 30, STEP: [2, 3.2, 4.6, 6, 7.8, 10, 12.5, 15], REACH: 2.4, LITTLE: 1.4, EDGE: 1, SPARE: 0.15, FIRST: -0.2 } as Ask,
  /** he shows himself for so long at most, and then has a breather */ SHOW: 3, BREATH: 0.8,
};
/** what is asked of a step, see OUTLET */
interface Ask { FAR: number; STEP: readonly number[]; REACH: number; LITTLE: number; EDGE: number; SPARE: number; FIRST: number }
/** the run of a man who has stepped out. Nobody but this file begins, moves or ends it */
interface Aid extends Run { aid: true }
export const aids = (s: Slot | null): s is Slot & { run: Aid } => !!s?.run && 'aid' in s.run;
/** the ways a step leads as seen from the ball: across the line to him, a little nearer or further off, slanting towards the ball, or straight to it */
const WAYS = [0, Math.PI, 0.6, Math.PI - 0.6, -0.55, Math.PI + 0.55, -1.05, Math.PI + 1.05, -Math.PI / 2].map((a) => [Math.cos(a), Math.sin(a)] as const);

/** Out of all the men without a run: who has stepped out for the man on the ball `o`, null = nobody has to. `line` = the offside line */
export function outlet(S: Sim, t: 0 | 1, o: Pl | null, men: Pl[], line: number): Pl | null {
  const was = men.find((p) => aids(S.slot[p.id])), needs = !!o && pressed(S, t, o, !!was);
  if (was) { if (needs && stays(S, o, was, line)) return was; S.slot[was.id] = { ...S.slot[was.id]!, run: undefined, tired: S.now + OUTLET.BREATH }; return null; }
  if (!needs || o.ownT < OUTLET.HAD) return null; const open = reached(S, o); if (open.some((q) => near(S, o, q.x, q.z))) return null;
  const m = anyStep(S, o, men.filter((p) => fit(S, p) && !open.includes(p)), line, open); if (!m || S.mates(t).some((q) => comes(S, o, q, m.T))) return null;
  const run: Aid = { way: 'gap', at: S.now, until: S.now + OUTLET.SHOW + Math.max(0, m.T - OUTLET.REACH), by: o, aid: true }; S.slot[m.p.id] = { k: '', ...S.slot[m.p.id], x: m.x, z: m.z, run }; m.p.think = 0; return m.p;
}
/** a person has it at his feet, in the open field, and a rival is on him. `helped` = somebody has stepped out for him already, and is needed until the ball has left the boot */
const pressed = (S: Sim, t: 0 | 1, o: Pl, helped: boolean) => S.ball.owner === o && !!o.idx && !!S.who(o) && (o.state === 'move' || (helped && !!o.kick)) && o.x * S.dir[t] < OUTLET.UP + (wing(o, helped) ? OUTLET.MORE : 0) && hypot(o.vx, o.vz) < OUTLET.PACE[+helped] && (o.shield > 0.5 || S.space(o.x, o.z, 1 - t) < OUTLET.NEAR + (helped ? OUTLET.RELIEF : 0));
/** he has it out on the wing, near their goal or not */
const wing = (o: Pl, helped = false) => Math.abs(o.z) > OUTLET.WING - (helped ? OUTLET.INSIDE : 0);
/** nobody who keeps the back line, the last line or a place in the box, and none of a back three, whatever he does at the moment */
function fit(S: Sim, p: Pl) { const k = S.slot[p.id]?.k; return p.state === 'move' && k !== 'rest' && k !== 'last' && k !== 'box' && k !== 'edge' && !(p.post === 'cb' && S.forms[p.team] === '3-5-2'); }
/** a short pass away from the man on the ball, beside or behind him, once he has walked on for `on` seconds */
function near(S: Sim, o: Pl, x: number, z: number, on = 0) { const X = x - o.x - o.vx * on, Z = z - o.z - o.vz * on, D = hypot(X, Z); return D > OUTLET.SHORT[0] && D < OUTLET.SHORT[1] && X * S.dir[o.team] < D * OUTLET.AHEAD; }
/** seconds the rivals see him turn before he can play it that way. Only a heel comes as a surprise */
function late(o: Pl, x: number, z: number) { const a = Math.abs(wrapPi(Math.atan2(x - o.x, z - o.z) - o.face)); return a > Math.PI - HEEL.CONE && hypot(x - o.x, z - o.z) < HEEL.FAR ? 0 : Math.max(0, a - 1.5) / BODY.SPIN; }
/** the person on the ball sees that the way from (x0, z0) is free, and there is grass around the man who gets it. `edge` = so much of both is asked for, see OUTLET.EDGE */
const clear = (S: Sim, foe: number, x0: number, z0: number, x: number, z: number, edge = 1) => S.space(x, z, foe) > OUTLET.GRASS * edge && aisle(S, x0, z0, x, z, foe) > OUTLET.SEE * edge;
/** seconds in hand of a tap along the grass to that place, below 0 = he had better not. He walks on with the ball while the other one is on his way */
function hand(S: Sim, o: Pl, x: number, z: number, edge = 1) {
  const foe = 1 - o.team, x0 = S.ball.x + o.vx * OUTLET.ON, z0 = S.ball.z + o.vz * OUTLET.ON; return near(S, o, x, z) && clear(S, foe, x0, z0, x, z, edge) ? S.cut(x0, z0, x, z, S.ground(x0, z0, x, z, PASS.SOFT, PASS.LIGHT).v, foe, 0.2 - late(o, x, z)) : -1;
}
/** a tap gets to him as he stands or runs, near or not: the boot is asked, so nobody helps where the game has a pass already */
function ready(S: Sim, o: Pl, q: Pl) {
  if (q === o || !q.idx || q.state !== 'move' || hypot(q.x - o.x, q.z - o.z) > OUTLET.FAR || S.rules.beyond(q)) return false; const c = course(S, o, q, 'pass', PASS.TAP); return !c.air && c.m - late(o, q.x, q.z) > OUTLET.HAND && clear(S, 1 - o.team, S.ball.x, S.ball.z, c.x, c.z);
}
/** the arrow that shows at him finds him and nobody else: of two behind each other a tap only ever gets to one */
function meant(S: Sim, o: Pl, q: Pl) { const a = (Math.round(Math.atan2(q.x - o.x, q.z - o.z) / (Math.PI / 4)) * Math.PI) / 4; return receiver(S, o, Math.sin(a), Math.cos(a), 'pass', PASS.TAP) === q; }
const reached = (S: Sim, o: Pl) => S.mates(o.team).filter((q) => ready(S, o, q));
/** the shape or a run already takes him to where he can be played to, and he is there within T seconds, as soon as the one who would step out for it. Who does not run slows down long before he gets there */
function comes(S: Sim, o: Pl, q: Pl, T: number) {
  if (q === o || !q.idx || q.state !== 'move' || S.who(q)) return false; const s = S.slot[q.id], plan = S.plan[q.id], to = s?.run ? s : plan;
  return (s?.run || plan.run ? S.eta(q, to.x, to.z) : hypot(to.x - q.x, to.z - q.z) / OUTLET.STROLL) <= T && hand(S, o, to.x, to.z) > OUTLET.HAND;
}
/** he would stand in the way: of the man on the ball himself, of a pass to whom the ring means or to one of the `open`, or of a run of somebody else or the man at the edge of the area */
function shuts(S: Sim, o: Pl, p: Pl, x: number, z: number, open: Pl[] = []) {
  const b = S.ball, on = (X: number, Z: number) => { const L = X * X + Z * Z || 1, k = ((x - b.x) * X + (z - b.z) * Z) / L; return k > 0 && k < 1 && hypot(x - b.x - X * k, z - b.z - Z * k) < OUTLET.ASIDE; }, to = S.who(o)?.aimAt; if (on(o.vx * 1.5, o.vz * 1.5) || (to && to !== p && on(to.x - b.x, to.z - b.z))) return true;
  return open.some((q) => q !== p && on(q.x - b.x, q.z - b.z)) || S.mates(o.team).some((q) => { const s = S.slot[q.id]; return q !== p && (!!s?.run || s?.k === 'edge') && on(s!.x - b.x, s!.z - b.z); });
}
/** how much of SPLIT is missing between that way and the next one of them */
const crossed = (others: { q: Pl; a: number }[], p: Pl, a: number) => { let m = 0; for (const o of others) if (o.q !== p) m = Math.max(m, OUTLET.SPLIT - Math.abs(wrapPi(o.a - a))); return m; };
/** a way out somebody can open: he is there in T seconds */
interface Step { p: Pl; x: number; z: number; T: number }
/** The best single step for one of these men: he is there before any rival, onside, in a room nobody else is off to, and not in front of anybody who can be played to already (`open`) */
function step(S: Sim, o: Pl, men: Pl[], line: number, open: Pl[], ask: Ask = SOON()): Step | null {
  const b = S.ball, d = S.dir[o.team], foe = 1 - o.team, foes = S.mates(foe).filter((f) => f.state !== 'down'); let best: Step | null = null, bs = -1e9; const others = S.mates(o.team).filter((q) => q !== o && q.idx && q.state !== 'down' && !S.rules.beyond(q)).map((q) => ({ q, D: hypot(q.x - b.x, q.z - b.z), a: Math.atan2(q.x - b.x, q.z - b.z) })).filter((q) => q.D < OUTLET.NEXT);
  for (const p of men) {
    const D = hypot(p.x - b.x, p.z - b.z), ux = (p.x - b.x) / D, uz = (p.z - b.z) / D, most = (S.slot[p.id]?.tired ?? 0) > S.now ? ask.LITTLE : ask.REACH; if (D < 3 || D > ask.FAR || (p.x + Math.max(0, p.vx * d) * d * OUTLET.DRIFT) * d > line - OUTLET.SHY) continue;
    for (const l of ask.STEP) for (const [across, on] of WAYS) {
      const x = p.x + (ux * on - uz * across) * l, z = p.z + (uz * on + ux * across) * l, T = S.eta(p, x, z); if (T > most ||!inside(x, z) || x * d > line - 0.4) continue;
      if (!near(S, o, x, z, T + OUTLET.LASTS)) continue; const spare = hand(S, o, x, z, ask.EDGE); if (spare < ask.SPARE || foes.some((f) => S.eta(f, x, z, 1) < T + ask.FIRST) || shuts(S, o, p, x, z, open) || !free(S, p, x, z, o, OUTLET.ROOM)) continue;
      const v = Math.min(spare, 0.8) + Math.min(aisle(S, b.x, b.z, x, z, foe), 4) * 0.15 + Math.min(S.space(x, z, foe), 6) * 0.1 - T * 0.35 - crossed(others, p, Math.atan2(x - b.x, z - b.z)) * OUTLET.SAME /* a way with something to spare stays open when the rivals come after him */; if (v > bs) { bs = v; best = { p, x, z, T }; }
    }
  }
  return best;
}
/** one step as everywhere, and up on the wing a later one when there is none */
const SOON = (): Ask => ({ ...OUTLET, EDGE: OUTLET.EDGE[0] });
const anyStep = (S: Sim, o: Pl, men: Pl[], line: number, open: Pl[]) => step(S, o, men, line, open) ?? (o.x * S.dir[o.team] >= OUTLET.UP ? step(S, o, men, line, open, OUTLET.LATE) : null);
/** He goes on to his place while that is open, stays while a tap gets to him and nobody else there, and does not turn round under a pass that is being struck. With a rival in the way again he takes another step instead of waiting in the shadow, and when there is none it is over: back in the shape he is of more use */
function stays(S: Sim, o: Pl, p: Pl, line: number) {
  const s = S.slot[p.id]!, r = s.run!; if (r.by !== o || p.state !== 'move') return false; if (o.kick) return true; if (S.now > r.until) return false; const on = ready(S, o, p) && meant(S, o, p), good = s.x * S.dir[o.team] < line - 0.2 && !shuts(S, o, p, s.x, s.z), goes = hypot(s.x - p.x, s.z - p.z) > OUTLET.HERE; if (good && (on || (goes && hand(S, o, s.x, s.z, OUTLET.EDGE[1]) > 0))) return true;
  const m = anyStep(S, o, [p], line, reached(S, o)); if (!m) return false; s.x = m.x; s.z = m.z; return true;
}
