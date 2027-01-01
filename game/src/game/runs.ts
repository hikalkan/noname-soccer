import { clamp, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import { hypot } from './metric.ts';
import { keepsOn, ON, setsOff } from './onetwo.ts';
import type { Slot } from './shape.ts';
import type { Sim } from './sim.ts';
import { doubled } from './tactics.ts';
import { eager } from './teamwork.ts';
import type { Pl } from './types.ts';

/*
 * Runs for the man on the ball. The shape (shape.ts) keeps the rooms of the pitch filled; out of it one man after the other does something for him: comes short when he needs help,
 * goes in behind when he looks up, goes round him on the wing, or moves on after his own pass. A run has a reason before it starts, one room it leads to and an end. Two never go for
 * the same room, nobody leaves who is needed at the back, and whoever has just sprinted keeps his place for a while. What a room is worth is asked the way a pass is: who is there first.
 */
export const RUN = {
  /** seconds a man stays in the shape after a run */ REST: 2.4, /** seconds between two starts of one team */ GAP: 0.45, /** so many at once, one more right after the ball has been won */ MOST: 2,
  /** rooms of two runs, or of a run and a place in the shape, are this far apart, metres */ APART: 7.5,
};
/** Short first, then round the back of a defender, see slip() */
export const SLIP = {
  /** metres: so far in front of the line he comes, for a run-up and to draw his man; so far past a defender, on the side away from the ball, he turns; and so near to that place he goes */ SHY: 6.5, WIDE: [3, 4.2, 5.5], TURN: 2,
  /** the longest way there, and the farthest from the line he sets out */ WAY: 11, BACK: 9,
  /** seconds he takes at most to come, and then to be found in behind: nobody waits on the line */ ROUND: 1.6, IN: 1.5,
  /** the man on the ball looks up the pitch: 1 = straight at their goal, 0 = at the touchline */ LOOKS: 0.3, /** and has this much room to play it, metres */ NEAR: 2.5,
  /** the ball gets past them with so much to spare, see Sim.runInto */ SPARE: 0.15,
};
/** short = towards the ball, gap = into the open between two of them in front of it, deep = in behind the last line, slip = short first and then in behind, round the back of a defender, round = past the man on the ball on the wing, on = after his own pass, for the return, far = from the other wing to the far post, pull = to the edge of the area for the ball back from the wing. Begun and ended by weave.ts: near = to the near post, dart = to the near side, to take a rival away, stretch = to where the ball can be played deep */
export type Way = 'short' | 'gap' | 'deep' | 'slip' | 'round' | 'on' | 'far' | 'pull' | 'near' | 'dart' | 'stretch';
/** the ones weave.ts looks after */
export const WOVEN: readonly Way[] = ['near', 'dart', 'stretch'];
/** these belong to the picture as a whole and do not count as one of the RUN.MOST */
const APART: readonly Way[] = ['on', 'gap', 'far', 'pull', ...WOVEN];
/** The far post is a stretch and not a point: Z metres beyond the middle of the goal, and as many as WIDE to either side of it. A winger comes into it from outside, a striker drops off into it, and neither has to cross the whole box first */
const FAR = { Z: 8.2, WIDE: 2.4 };
/** seconds in which whoever goes round the man on the ball has to be level with him */
const LEVEL = 1.9;
export interface Run { way: Way; /** match time it began and ends at the latest */ at: number; until: number; /** the man it is for */ by: Pl; /** slip: since then he is on his way in behind */ in?: number }
export interface Room { p: Pl; x: number; z: number; v: number }

/** how much a side makes of all this, 0..1: everything next to a person, for a rival the difficulty decides. Next to nothing up to ORTA, all of it on ZOR */
export const wit = (S: Sim, t: number) => (S.rival(t) ? smooth(0.5, 1, S.hard) : 1);
/** the same for the runs themselves: against one person a rival runs for the man on the ball from ORTA on, about half as much there as on ZOR, see teamwork.ts. While two people together are at the man on the ball his own come to help him as well, see hunted() in tactics.ts. How the side of that person answers and how wild a hurried ball gets (pressure.ts) still goes by wit() */
export const moves = (S: Sim, t: number) => Math.max(wit(S, t), eager(S, t), doubled(S, t));
/** seconds in hand when a ball along the ground from (bx, bz) and q meet at (x, z): over the rival who is there first and over whoever gets into its way */
export function room(S: Sim, q: Pl, bx: number, bz: number, x: number, z: number): number {
  const foe = 1 - q.team, me = S.eta(q, x, z, 0.4), them = Math.min(9, S.soonest(foe, x, z, 0.5) + 0.2);
  const g = S.ground(bx, bz, x, z, 8), win = them - Math.max(me, g.t); return win < -0.5 ? win : Math.min(win, S.cut(bx, bz, x, z, g.v, foe) + 0.1, 0.8);
}
/** enough men stay behind the ball when he goes: two, and a third one against more than two rivals. `more` = so many besides */
function covered(S: Sim, p: Pl, u: number, more = 0) {
  const d = S.dir[p.team]; let own = 0, high = 0; for (const q of S.ps) { if (!q.idx || q.off || q === p) continue; const x = q.x * d; if (q.team === p.team ? x < u - 5 && !S.slot[q.id]?.run : x < u - 9) q.team === p.team ? own++ : high++; } return own >= (high > 2 ? 3 : 2) + more;
}
/** it is out on the wing near their goal: a forward has nothing to do there any more, his way leads into the box */
const wing = (u: number, z: number) => u > 18 && Math.abs(z) > 13;
export const inside = (x: number, z: number) => Math.abs(x) < F.HX - 3 && Math.abs(z) < F.HZ - 1.6;
/** where he is off to: a run says it sooner than his legs do */
export const bound = (S: Sim, q: Pl): { x: number; z: number } => { const s = S.slot[q.id]; return s?.run ? s : S.plan[q.id]; };
/** nobody else is on his way there */
export const free = (S: Sim, p: Pl, x: number, z: number, by: Pl | null, r = RUN.APART) => S.ps.every((q) => { if (q.team !== p.team || q === p || q === by || !q.idx || q.off) return true; const to = bound(S, q); return hypot(to.x - x, to.z - z) > r; });
/** the man on the ball and two more are on the touchline already: nobody is of any use to him there as the fourth */
const crowded = (S: Sim, p: Pl, o: Pl) => { let n = 0; for (const q of S.ps) { if (q.team !== o.team || q === o || q === p || !q.idx || q.off) continue; const to = bound(S, q); if (to.z * Math.sign(o.z) > 19 && Math.abs(to.x - o.x) < 24) n++; } return n > 1; };

/** The men on a run at this moment. (x, z) = where the ball is or will be, o = whose it is or will be, line = the offside line; called ten times in two seconds, see think() */
export function runs(S: Sim, t: 0 | 1, o: Pl | null, x: number, z: number, men: Pl[], line: number): Pl[] {
  const on: Pl[] = [], d = S.dir[t], u = x * d, w = moves(S, t), got = o && S.slot[o.id]; let last = -9, ended = -9; if (got && w > 0.4) got.run = got.tired = undefined;      // the ball has come to him: that run is over, and it does not tire him for the one after his own pass. A weaker rival has to get his breath back first
  for (const p of men) { const s = S.slot[p.id], r = s?.run; ended = Math.max(ended, (s?.tired ?? -9) - RUN.REST); if (!s || !r) continue; if (WOVEN.includes(r.way)) { on.push(p); continue; } last = Math.max(last, r.at); if (goesOn(S, p, s, r, o, x, z)) on.push(p); else S.slot[p.id] = { ...s, run: undefined, tired: S.now + RUN.REST }; }
  if (!o || !o.idx || S.phase !== 'play' || S.now - ended < lerp(3, 0, w)) return on;      // a weaker rival needs a moment as a team before somebody goes again
  const start = (way: Way, m: Room | null, time: number) => { if (!m) return false; S.slot[m.p.id] = { x: m.x, z: m.z, k: way === 'pull' ? 'edge' : way === 'far' ? 'box' : '', run: { way, at: S.now, until: S.now + time, by: o } }; m.p.think = 0; on.push(m.p); return true; }, rested = (p: Pl) => !on.includes(p) && (S.slot[p.id]?.tired ?? 0) < S.now, fit = men.filter((p) => p.state === 'move' && rested(p));
  // after his own pass he does not run on for the sake of it, only where the ball can come back to him and when enough stay behind it. For a side of the computer that is one more man than usual, he is on his way for longer than the others; next to a person he goes whenever any other run would be allowed, and onetwo.ts knows where
  const own = S.manned(t), from = men.find((p) => p.runT > 0.7 && swung(p) && rested(p) && p.post !== 'cb' && !(p.role === 'FW' && wing(u, z))); if (from && covered(S, from, u, own ? 0 : 1) && start('on', (own ? setsOff : onward)(S, from, o, x, z, line), own ? ON.TIME : 2.5)) from.runT = 0;
  const has = S.ball.owner === o, ahead = Math.sin(o.face) * d > 0.1, busy = (k: Way) => on.some((p) => S.slot[p.id]!.run!.way === k), job = (p: Pl) => S.slot[p.id]?.k, tied = (p: Pl) => job(p) === 'rest' || job(p) === 'box' || job(p) === 'edge';
  // The ball goes down the wing: somebody sets off for the far post while there is still time to be there before it, and near their goal somebody comes for the ball back. Nobody is asked who is needed at home, and a weaker rival of a person leaves all this to the shape: how good he is out there is part of the difficulty
  if (w > 0.4 && u > 8 && Math.abs(z) > lerp(10, 5, smooth(8, 18, u))) {
    const early = u < 20, some = (more: number) => men.filter((p) => p.state === 'move' && !on.includes(p) && job(p) !== 'rest' && p.post !== 'cb' && !(p.role === 'DF' && more) && covered(S, p, u, more));      // with half the pitch behind them one more man stays, and no full-back goes
    if (!busy('far')) start('far', across(S, some(early ? 1 : 0), o, x, z, line), 12); if ((wing(u, z) || (u > 11 && Math.abs(z) > 14 && o.vx * d > 4 && busy('far')) /* he runs with it and somebody is off to the far post already: the way there is just as long from midfield */) && !busy('pull') && (u < 18 || busy('near') || busy('dart') || men.some((p) => job(p) === 'box' && !on.includes(p))) /* the near post is taken */) start('pull', pull(S, some(1).filter((p) => job(p) !== 'box' && (p.role !== 'FW' || job(p) === 'between' /* he links them anyway and has the shortest way */)), o, x, z), u < 18 ? 9 : 6);
  }
  // the pass forward comes before everything else, and it has to be there when he looks up: somebody goes for it while the ball is still on its way to him. In front of goal there is no room for that any more, there everybody has his place
  if ((!has || ahead) && u > -12 && u < 32 && S.now - last > lerp(2.2, 0.2, w) && !busy('gap') && !men.some((p) => forward(S, p, x, z)) && start('gap', gap(S, men.filter((p) => p.state === 'move' && !on.includes(p) && !tied(p)), o, x, z, line), 2.2)) return on;
  // One of them comes short and goes in round the back of a defender. Only for a person: he has to see it and play it, and no rival gets any better by it
  const near = S.space(o.x, o.z, 1 - t), ready = has && o.ownT > 0.25 && o.state === 'move', up = fit.filter((p) => !tied(p));
  if (S.who(o) && ready && ahead && near > SLIP.NEAR && !busy('deep') && !busy('slip') && S.now - last > RUN.GAP && start('slip', slip(S, up, o, x, z, line), SLIP.ROUND + SLIP.IN + 1)) return on;
  const fast = S.had === t && S.now - S.wonAt < 4, most = Math.round(RUN.MOST * lerp(0.5, 1, w)) + (fast && w > 0.5 ? 1 : 0); if (on.filter((p) => !APART.includes(S.slot[p.id]!.run!.way)).length >= most || S.now - last < lerp(2.2, RUN.GAP, w)) return on;
  const held = o.ownT > 1.6 && hypot(o.vx, o.vz) < 4 && w > 0.4;      // he still has it and stands there: whoever was near shows himself once more
  if (ready && (near < 3.4 || !ahead || held) && !busy('short') && start('short', short(S, up, o, x, z, line), 1.7)) return on;
  // round him on the wing: he sets off with the pass to that one, so that he goes past him when he has looked up and not when the ball has long gone. In their own half he is of more use to him behind the ball
  if (Math.abs(z) > 9 && u > -3 && u < 36 && !busy('round') && start('round', around(S, up, o, x, z, line), 2.8)) return on;
  if (!ready) return on;
  if (ahead && near > 1.5) start('deep', deep(S, up, o, x, z, line), 1.7);
  return on;
}
/** on his legs, or his pass has just left the boot: where he goes next he knows before the leg is down again */
const swung = (p: Pl) => p.state === 'move' || (p.state === 'kick' && !!p.kick?.done);
/** is it still worth it? The room moves with the ball or with the line, but it stays the same room */
function goesOn(S: Sim, p: Pl, s: Slot, r: Run, o: Pl | null, x: number, z: number) {
  if (S.now > r.until || !swung(p) || S.had !== p.team || p === o) return false; const d = S.dir[p.team], l = hypot(s.x - p.x, s.z - p.z); if (p.role === 'FW' && r.way !== 'deep' && r.way !== 'round' && r.way !== 'far' && r.way !== 'pull' && wing(x * d, z)) return false;
  switch (r.way) {
    case 'short': return o === r.by && (l > 0.8 || S.now - r.at < 0.9);
    case 'gap': { if (!o || o !== r.by || x * d > 32) return false; const foe = 1 - p.team, line = S.rules.line(p.team); if ((s.x - x) * d > 3.4 && s.x * d < line - 0.2 && S.space(s.x, s.z, foe) > 2.4 && aisle(S, x, z, s.x, s.z, foe) > 1.7) return true; const m = gap(S, [p], o, x, z, line, () => 1.5, s); if (!m) return false; s.x = m.x; s.z = m.z; return true; }
    case 'round': if (o && o !== r.by) return third(S, p, s, o); if (!o || (p.x - x) * d > 12) return false; s.x = clamp(x * d + 11, -F.HX, F.HX - 5) * d; if (Math.abs(s.z) < Math.abs(z)) s.z = Math.sign(z) * Math.max(4, Math.abs(z) - 8.5); return true;
    case 'deep': return (p.x - s.x) * d < -1;
    case 'slip': return slips(S, p, s, r, o, x, z);
    case 'far': { if (!o || x * d < 4 || Math.abs(z) < 3 || s.z * z > 0) return false; const m = across(S, [p], o, x, z, S.rules.line(p.team), s); if (m) { s.x = m.x; s.z = m.z; } return true; }
    case 'pull': { if (!o || x * d < 8 || Math.abs(z) < 9 /* he comes inside with it: that is when the ball is rolled to him */) return false; const m = pull(S, [p], o, x, z, s); if (m) { s.x = m.x; s.z = m.z; } return true; }
    default: { // as long as the other one has it he keeps running and stays in sight: nearly there, or with somebody in the way, he goes on into the next room
      if (S.manned(p.team)) return keepsOn(S, p, s, r, o, x, z); if (!o || o !== r.by) return l > 1.2; const foe = 1 - p.team, open = S.space(s.x, s.z, foe) > 2.4 && aisle(S, x, z, s.x, s.z, foe) > 1.7; if (open && l > 3) return true;
      const m = onward(S, p, o, x, z, S.rules.line(p.team), l > 3 ? s : null); if (!m) return open || l > 1.2; s.x = m.x; s.z = m.z; return true;
    }
  }
}
/** somebody shows himself: out of the shadow of his man, a clear way to him and a few metres of grass around him */
function short(S: Sim, men: Pl[], o: Pl, x: number, z: number, line: number): Room | null {
  let best: Room | null = null, bs = 0.55; const d = S.dir[o.team], foe = 1 - o.team;
  for (const p of men) {
    const D = hypot(p.x - x, p.z - z), a0 = Math.atan2(p.x - x, p.z - z); if (D < 8 || D > 25) continue;
    for (const a of [0, -0.35, 0.35, -0.7, 0.7]) {
      const r = clamp(D - 6, 7.5, 12), X = x + Math.sin(a0 + a) * r, Z = z + Math.cos(a0 + a) * r; if (!inside(X, Z) || X * d > line - 0.4 || !free(S, p, X, Z, o, 6)) continue;
      const v = Math.min(room(S, p, x, z, X, Z), 0.5) * 2 + Math.min(S.space(X, Z, foe), 5) * 0.12 - S.eta(p, X, Z) * 0.35 + (X - x) * d * 0.03 - Math.abs(a) * 0.15; if (v > bs) { bs = v; best = { p, x: X, z: Z, v }; }
    }
  }
  return best;
}
/** How far the nearest rival stands from the line of a pass, metres. What the boot can get past him is one thing (S.cut), what looks open to the man who has to play it another: he only plays what he sees */
export function aisle(S: Sim, x: number, z: number, X: number, Z: number, foe: number) {
  const dx = X - x, dz = Z - z, L = dx * dx + dz * dz || 1; let m = 9; for (const f of S.ps) { if (f.team !== foe || f.off || f.state === 'down') continue; const k = ((f.x - x) * dx + (f.z - z) * dz) / L; if (k > 0.08 && k < 1) m = Math.min(m, hypot(f.x - x - dx * k, f.z - z - dz * k)); } return m;
}
/** the ball reaches him along the grass where he is now, and it is a pass forward */
const forward = (S: Sim, p: Pl, x: number, z: number) => { const foe = 1 - p.team; return (p.x - x) * S.dir[p.team] > 5 && hypot(p.x - x, p.z - z) < 24 && !S.rules.beyond(p) && S.space(p.x, p.z, foe) > 2.4 && aisle(S, x, z, p.x, p.z, foe) > 1.7 && S.cut(x, z, p.x, p.z, S.ground(x, z, p.x, p.z).v, foe) > 0.1; };
/** nobody he could play forward to: whoever is nearest to an open gap between two of them shows himself in it, so far in front of the man on the ball that he is still in front of him two steps later. `most` = no further off than this, seconds: whoever has just sprinted has a few steps left in him, `at` = the gap he is in already, he does not leave it for one as good */
export function gap(S: Sim, men: Pl[], o: Pl, x: number, z: number, line: number, most: (p: Pl) => number = (p) => ((S.slot[p.id]?.tired ?? 0) > S.now ? 0.8 : 1.5), at: Slot | null = null): Room | null {
  const d = S.dir[o.team], foe = 1 - o.team, last = line - 0.6 - x * d /* level with their last man */; let best: Room | null = null, bs = -0.5;
  for (const f of last < 5.8 ? (last > 3.4 ? [last] : []) : [5.8, 7.5, 9.5, 12, 15]) for (const w of [0, 3, -3, 6, -6, 9, -9, 12, -12, 15, -15]) {
    const X = x + f * d, Z = z + w, room = S.space(X, Z, foe); if (!inside(X, Z) || X * d > line - 0.4 || room < 2.8) continue;
    const see = aisle(S, x, z, X, Z, foe); if (see < 1.9 || S.cut(x, z, X, Z, S.ground(x, z, X, Z).v, foe) < 0.05) continue; const worth = Math.min(see, 3) * 0.1 + Math.min(room, 5) * 0.06 - (at ? Math.min(hypot(X - at.x, Z - at.z), 5) * 0.08 : 0);
    for (const p of men) { const T = S.eta(p, X, Z), v = worth - T * 0.7 - Math.max(0, 6.5 + 4 * T - f) * 0.07 /* the ball comes on while he is on his way */; if (v > bs && T < most(p) && p.post !== 'cb' && free(S, p, X, Z, o, 4)) { bs = v; best = { p, x: X, z: Z, v }; } }
  }
  return best;
}
/** From the other wing to the far post: level with the last line and behind its back, the further inside the nearer the ball gets to their goal, and always where there is some grass around him. Whoever can be there first goes, most of all the man who has that wing */
function across(S: Sim, men: Pl[], o: Pl, x: number, z: number, line: number, at: Slot | null = null): Room | null {
  const d = S.dir[o.team], foe = 1 - o.team, side = -Math.sign(z), X = clamp(line - 0.4, 0, 42.5) * d, mid = lerp(15, FAR.Z, smooth(15, 28, x * d)); let best: Room | null = null, bs = -1e9;
  for (const k of [0, 0.33, -0.33, 0.67, -0.67, 1, -1]) {
    const Z = side * (mid + k * FAR.WIDE), worth = Math.min(S.space(X, Z, foe), 4) * 0.25 - (at ? Math.abs(at.z - Z) * 0.06 : 0); for (const p of men) { let v = worth - S.eta(p, X + 5 * d /* the line drops while he is on his way */, Z) + (p.role === 'DF' ? -1.2 : p.post === 'st' ? (o.post === 'st' ? -1.2 /* the other one is out there with the ball: he is the last in the middle */ : -0.4) : p.post === 'wb' ? -0.6 /* nobody is behind him on his wing: with two strikers one of them drops off instead */ : p.fz * d * side > 0.4 ? 0.3 : 0); if (v > bs && !free(S, p, X, Z, o, 4)) v -= 0.4 /* somebody waits there already: he comes in further out, or drops off */; if (v > bs) { bs = v; best = { p, x: 42.5 * d /* offer() keeps him onside, and it knows the line of this very moment */, z: Z, v }; } }
  }
  return best;
}
/** The ball back from the wing, see pull() */
const PULL = {
  /** the man who presses the ball only has to be got past, by so much within the first metres of the way; from there on nobody stands nearer to it than SEE */ LEG: 3.5, PAST: 0.75, SEE: 1.3,
  /** whoever is off to somewhere already does not turn round because all of it is shut for a moment: he takes the way that is nearest to being open, and what that costs */ HALF: 0.6, SHUT: 0.5,
  /** from further out than this it is no shot any more, metres. Every one of them more costs him more than the run there would */ SHOT: 20, FAR: 0.1,
  /** two ways nearer to each other than this, radians, are the same one; what a whole radian of it costs, and what it costs the one further from the ball: he is the one who gives way, to the side or to a short place */ SPLIT: 0.4, SAME: 1.2, BEHIND: 1.6,
  /** nobody sets off for a place nearer than this to where somebody else is off to, metres. When the other one comes near him on the way, every metre of that costs him so much: he gives way, but not in one leap */ APART: 4, CLOSE: 0.9,
  /** what it costs to call a man in from the wing: he keeps the pitch wide, and only comes when nobody else is as near */ LEAVES: 0.25,
};
/** what a ball that comes to him at (X, Z) is good for, 0..1: near enough to strike it as it arrives, and nobody in front of him */
const sight = (S: Sim, X: number, Z: number, d: number, foe: number) => smooth(26, 11, hypot(F.HX - X * d, Z)) * (0.4 + 0.6 * S.lane(X, Z, F.HX * d, 0, foe));
/** The ball back from the wing: behind the ball and inside of it, where it gets to along the grass and he can strike it as it comes. The defenders run towards their own goal with the ball, so that is where the room is. Only when they have shut all of that he shows himself further out, next to the man on the ball. He goes along with it and stays in the open, `at` = where he is off to already, `wide` = no further from the middle than this: whoever is in the box already does not come out to him */
export function pull(S: Sim, men: Pl[], o: Pl, x: number, z: number, at: { x: number; z: number } | null = null, wide = 18): Room | null {
  const d = S.dir[o.team], foe = 1 - o.team, side = Math.sign(z), u = x * d, line = S.rules.line(o.team); let best: Room | null = null, bs = -1e9;
  const from = S.ball.owner === o ? S.ball : { x, z };      // where it will be in a moment the presser will be as well
  // Where the others are when the ball is rolled back: a run may lead in behind, but up to the pass everybody waits level with the last line, and there he must not come upon them.
  // Whoever is on a run or waits in front of goal already has that way as seen from the ball: two of them behind each other are one man to play to, and one defender shuts both
  const level = (X: number) => Math.min(X * d, line - 0.4) * d, mates = S.mates(o.team).filter((q) => q !== o && q.idx).map((q) => { const s = S.slot[q.id], to = bound(S, q), X = level(to.x); return { q, x: X, z: to.z, D: hypot(X - x, to.z - z), way: s && (s.run || s.k === 'edge' || s.k === 'box') ? Math.atan2(X - x, to.z - z) : null }; });
  for (const f of [-5, -2, 1, 3, 5.5, 8, 10.5, 13]) for (const w of [18, 15.5, 13, 10.5, 8, 5.5, 3, 0, -3]) {
    const X = clamp(u - f, 24, 41) * d, Z = side * w, D = hypot(X - x, Z - z); if (w > wide || D < 6.5 || (f < 0 && (w > 11 || X * d > line - 0.4))) continue;
    const grass = S.space(X, Z, foe); if (grass < 2) continue; const k = PULL.LEG / D, see = aisle(S, lerp(x, X, k), lerp(z, Z, k), X, Z, foe); if (see < (at ? PULL.HALF : PULL.SEE)) continue; const cut = S.cut(x, z, X, Z, S.ground(x, z, X, Z).v, foe); if (cut < (at ? -0.1 : 0.05)) continue;
    const shut = see < PULL.SEE || cut < 0.05 || aisle(S, from.x, from.z, lerp(from.x, X, k), lerp(from.z, Z, k), foe) < PULL.PAST; if (shut && !at) continue;
    const worth = Math.min(cut, 0.35) * 1.5 /* first of all the ball has to get there */ + Math.min(see, 3) * 0.08 + Math.min(grass, 5) * 0.06 + sight(S, X, Z, d, foe) * 0.9 - (shut ? PULL.SHUT : 0) - Math.max(0, hypot(F.HX - X * d, Z) - PULL.SHOT) * PULL.FAR - (w > 13 ? 0.3 * smooth(26, 32, u) : 0) /* so near to goal what he needs is a man in front of it, not one more beside him */ - (at ? Math.min(hypot(X - at.x, Z - at.z), 5) * 0.05 : 0), way = Math.atan2(X - x, Z - z);
    for (const p of men) { let v = worth - S.eta(p, X, Z) * 0.5 - (p.role === 'DF' ? 0.4 : 0) - (S.slot[p.id]?.k === 'wide' && Math.abs(Z) < Math.abs(p.z) - 5 ? PULL.LEAVES : 0); if (v <= bs) continue;
      for (const t of mates) { if (t.q === p) continue; const close = PULL.APART - hypot(t.x - level(X), t.z - Z); if (close >= 0) { if (!at) { v = -1e9; break; } v -= close * PULL.CLOSE; } if (t.way !== null) v -= Math.max(0, PULL.SPLIT - Math.abs(wrapPi(t.way - way))) * lerp(PULL.SAME, PULL.BEHIND, smooth(-3, 3, D - t.D)); }
      if (v > bs) { bs = v; best = { p, x: X, z: Z, v }; }
    }
  }
  return best;
}
/** in behind: from an onside start into the widest gap of the last line, as long as there is grass behind it. Up to the pass he stays level with the line, see offer(). `bar` = what it has to be worth at least */
export function deep(S: Sim, men: Pl[], o: Pl, x: number, z: number, line: number, bar = -0.12): Room | null {
  if (line > F.HX - 9 || line - x * S.dir[o.team] > 34) return null; let best: Room | null = null, bs = bar; const d = S.dir[o.team], wall = S.ps.filter((q) => q.team !== o.team && q.idx && !q.off && q.x * d > line - 4);
  for (const p of men) {
    const u = p.x * d; if (p.role === 'DF' || p.post === 'dm' || u > line + 0.1 || line - u > 14 || u < x * d - 5) continue;
    for (const dz of [0, -4.5, 4.5, -8.5, 8.5]) {
      const X = (line + 6.5) * d, Z = p.z + dz; if (!inside(X, Z) || !free(S, p, X, Z, o)) continue; let gap = 6; for (const q of wall) gap = Math.min(gap, Math.abs(q.z - Z)); if (gap < 2) continue;
      const v = room(S, p, x, z, X, Z) + gap * 0.05 - Math.abs(Z) * 0.008 - hypot(X - x, Z - z) * 0.006 + (p.post === 'st' || p.post === 'wf' ? 0.12 : 0); if (v > bs) { bs = v; best = { p, x: X, z: Z, v }; }
    }
  }
  return best;
}
/** He comes a few metres towards the ball, on the side of a defender that one does not see while he watches it, and from there goes in behind with speed. For somebody a pass does not reach as he stands. Nobody is in his way there or near the lane in behind, he does not stand where a short pass goes, enough of them stay behind the ball, and the ball in behind has to get through */
function slip(S: Sim, men: Pl[], o: Pl, x: number, z: number, line: number): Room | null {
  const d = S.dir[o.team], foe = 1 - o.team, u = x * d; if (line > F.HX - 12 || line - u > 30) return null; let best: Room | null = null, bs = -1;
  const X = (line - SLIP.SHY) * d, wall = S.ps.filter((f) => f.team === foe && f.idx && !f.off && f.state !== 'down' && f.x * d > line - 8), near = S.ps.filter((q) => q.team === o.team && q !== o && q.idx && !q.off && hypot(q.x - x, q.z - z) < 18);
  for (const p of men) {
    const at = p.x * d; if (p.role === 'DF' || p.post === 'dm' || S.slot[p.id]?.run || at > line || at < line - SLIP.BACK || at < u + 4 || !covered(S, p, u) || forward(S, p, x, z)) continue;
    for (const m of wall) for (const w of SLIP.WIDE) {
      const Z = m.z + (Math.sign(m.z - z) || d) * w, way = hypot(X - p.x, Z - p.z); if (way < 2 || way > SLIP.WAY || Math.abs(Z) > 18 || Math.abs(Z - z) > 15 || !free(S, p, (line + 6.5) * d, Z, o)) continue;
      let gap = 6; for (const f of wall) gap = Math.min(gap, Math.abs(f.z - Z)); if (gap < 2.6 || wall.some((f) => beside(f, p.x, p.z, X, Z) < 1.2) || near.some((q) => q !== p && beside({ x: X, z: Z }, x, z, q.x, q.z) < 2.5)) continue;
      const v = gap * 0.1 - S.eta(p, X, Z) * 0.25 - Math.abs(Z - z) * 0.015; if (v > bs) { bs = v; best = { p, x: X, z: Z, v }; }
    }
  }
  if (!best) return null; const r = S.runInto(o, { ...best.p, x: (line - 2) * d, z: best.z, vx: 7 * d, vz: 0 }, 0.35); return r.into && r.m >= SLIP.SPARE ? best : null;      // once, for the best of them: the way he will be going when it is played
}
/** how far somebody stands from the way between two places, metres */
function beside(q: { x: number; z: number }, x: number, z: number, X: number, Z: number) { const dx = X - x, dz = Z - z, k = clamp(((q.x - x) * dx + (q.z - z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return hypot(q.x - x - dx * k, q.z - z - dz * k); }
/** First short, then in behind. When the man on the ball has turned to the wing or back by then, or has not played it, he looks along his line for an open pocket instead of standing on it */
function slips(S: Sim, p: Pl, s: Slot, r: Run, o: Pl | null, x: number, z: number) {
  if (!o || o !== r.by || S.ball.owner !== o) return false; if (o.kick) return true; const d = S.dir[p.team], line = S.rules.line(p.team);
  if (Math.sin(o.face) * d < SLIP.LOOKS || S.now > (r.in === undefined ? r.at + SLIP.ROUND : r.in + SLIP.IN)) { const m = gap(S, [p], o, x, z, line, () => 1.4); if (!m) return false; s.x = m.x; s.z = m.z; s.run = { way: 'gap', at: S.now, until: S.now + 1.8, by: o }; return true; }
  if (r.in === undefined && hypot(s.x - p.x, s.z - p.z) < SLIP.TURN) r.in = S.now; s.x = (r.in === undefined ? line - SLIP.SHY : line + 6.5) * d; return true;
}
/** Past the man on the ball, on the side he leaves open: outside him when he goes inside with it, through the inside corridor when he stays on the line. There has to be a rival in front of the two of them who can only follow one, a full-back leaves one man more behind him, and whoever would only be level with him when it is all over does not set off */
function around(S: Sim, men: Pl[], o: Pl, x: number, z: number, line: number): Room | null {
  const d = S.dir[o.team], s = Math.sign(z), u = x * d, X = Math.min(u + 11, F.HX - 5, line + 6) * d, inward = clamp(-o.vz * s * 0.07, -0.2, 0.3), pace = clamp(o.vx * d, 0, 5); let best: Room | null = null, bs = 0.4;
  if (!S.ps.some((f) => f.team !== o.team && f.idx && !f.off && (f.x - x) * d > 0 && (f.x - x) * d < 9 && Math.abs(f.z - z) < 7)) return null;
  for (const p of men) {
    const back = u - p.x * d; if (p.post === 'cb' || p.post === 'st' || p.post === 'dm' || back < -3 || back > LEVEL * (8.3 * p.speed - pace) || Math.abs(p.z - z) > 17 || !covered(S, p, u, p.role === 'DF' ? 1 : 0)) continue;
    for (const Z of [s * Math.min(F.HZ - 2.4, Math.abs(z) + 8), s * (Math.abs(z) - 8.5)]) {
      const out = (Z - z) * s > 0; if (Math.abs(Z - z) < 5 || !free(S, p, X, Z, o, 6) || (out && crowded(S, p, o))) continue; const v = clamp(room(S, p, x, z, X, Z), -0.4, 0.6) + Math.min(S.space(X, Z, 1 - o.team), 8) * 0.07 - back * 0.02 + ((p.z - z) * s > 0 === out ? 0.12 : 0) + (out ? inward : -inward); if (v > bs) { bs = v; best = { p, x: X, z: Z, v }; }
    }
  }
  return best;
}
/** He was on his way round one man and that one has played it to another: the third man. He does not stop dead, he goes on as long as the new one is near, there is grass where he is off to and enough of them are behind the ball */
function third(S: Sim, p: Pl, s: Slot, o: Pl) { const d = S.dir[p.team]; return covered(S, p, o.x * d) && (s.x - p.x) * d > 2 && (s.x - o.x) * d > 4 && hypot(o.x - p.x, o.z - p.z) < 22 && S.space(s.x, s.z, 1 - p.team) > 3; }
/** The second half of the one-two for a side of the computer, next to a person see onetwo.ts: past his man and at full speed into the grass in front of him. He is not looked for when he gets there but when the other one has the ball and looks up, so on the way (mx, mz) the pass has to be open as well. `at` = where he is off to already */
function onward(S: Sim, p: Pl, o: Pl, x: number, z: number, line: number, at: Slot | null = null): Room | null {
  const d = S.dir[p.team], foe = 1 - p.team, out = smooth(18, 32, p.x * d), up = hypot(x - S.ball.x, z - S.ball.z) / 14 + 0.4, open = (X: number, Z: number) => Math.min(aisle(S, x, z, X, Z, foe), 3) * 0.07 + Math.min(S.space(X, Z, foe), 5) * 0.04; let best: Room | null = null, bs = 0.75;
  for (const l of [8, 11, 14, 17]) for (const a of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) {
    const X = Math.min(p.x * d + Math.cos(a) * l, line - 0.4, F.HX - 4) * d, Z = p.z + Math.sin(a) * l, D = hypot(X - x, Z - z); if (!inside(X, Z) || (X - p.x) * d < 3 || D < 5.5 || D > 24 || !free(S, p, X, Z, o, 5)) continue;
    const k = Math.min(1, up / (S.eta(p, X, Z) + 0.01)), mx = lerp(p.x, X, k), mz = lerp(p.z, Z, k), cut = S.cut(x, z, mx, mz, S.ground(x, z, mx, mz).v, foe);
    const v = Math.min(room(S, p, x, z, X, Z), 0.5) + open(X, Z) + open(mx, mz) + clamp(cut, -0.2, 0.3) * 0.8 + clamp((X - x) * d, -6, 10) * 0.04 - Math.abs(Z) * 0.01 * out - (at ? Math.min(hypot(X - at.x, Z - at.z), 5) * 0.04 : 0); if (v > bs) { bs = v; best = { p, x: X, z: Z, v }; }
  }
  return best;
}
