import { clamp } from '../core/math.ts';
import { go, react } from './ai.ts';
import { F } from './field.ts';
import { tempo } from './glance.ts';
import { goAround } from './goaround.ts';
import { hypot } from './metric.ts';
import { notice } from './pressure.ts';
import { bound } from './runs.ts';
import type { Job } from './shape.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * The last minutes, one goal behind. A cross is headed out of a full box, and nobody has it: the side that crossed it is without the ball from that moment on, so all of its midfield runs home, and what drops at the edge of the area
 * is anybody's. Here one man stays with it. While the ball is on the wing he waits behind it with a run-up and can be played to, when it goes in he arrives at the arc a moment after it, and once he has seen where it comes out he goes
 * there, or stands behind whoever of his own is nearer, for the lay-off. What is done with the ball then is up to the one who has it (ai.ts, choices.ts), as ever: nobody shoots because of this.
 *
 * It is a risk and it is paid for: his place in the shape stays empty, and when the others win the ball he is on the wrong side of it and has to run back like anybody else. So it is one man and never two, never the keeper, never a
 * centre-back, and nobody at all when too few would be left behind him. Nobody runs, sees or plays any better for it, and there are no dice in it: a match in which it does not come up is the match it always was.
 * Only for the computer's side against a person, from ORTA on. Not in extra time, not when it is level, not two behind. After a shot it is the matter of rescue.ts, at a corner that of corner.ts, and the man who comes for the ball
 * back from the wing (`pull` in runs.ts) is left alone. Metres, seconds, minutes of the match.
 */
export const ARC = {
  /** from this minute on */ FROM: 82, /** out on the wing: so far from the goal line and so far from the middle. For somebody who is there already it is over that much later */ NEAR: 28, WIDE: 12, SLACK: 3,
  /** metres from the goal line: where he waits with a run-up, never nearer to the ball than BEHIND, and where he arrives. The arc ends at 20, and what is headed out comes down on either side of this */ RUNUP: 28.5, BEHIND: 3, OUT: 21.5,
  /** the places he looks at, metres from the middle towards the wing the ball is on, and the one he likes best with a run-up and at the arc */ ACROSS: [4, 1, -2, 7], LIKES: [4, 1],
  /** so near to another one of his own he is of no use, metres. When the man for the ball back is that near to the arc, nobody else goes there */ APART: 6,
  /** heights: a forehead gets to it, a chest or a foot does */ HEAD: 2.2, FOOT: 1.42, /** he arrives so long after the cross is down */ AFTER: 0.2,
  /** the loose ball: this far from the goal line and from the middle it is still his, metres, and for no longer than that, seconds */ ZONE: 34, SIDE: 20, LONG: 4,
  /** behind a team-mate who is nearer to it: so far back and so far inside, and no further from the goal line and no nearer to it than this */ BACK: 5, IN: 4, FAR: 30, CLOSE: 18,
  /** he has to be able to get there: seconds to his run-up, and so much later than the ball comes down */ EARLY: 4, SPARE: 0.9,
  /** at home are those who stand further from their goal line than this, metres. So many have to stay there besides the keeper, and never fewer than the others have left up */ HOME: 26, STAY: 2,
  /** seconds between two looks, and until the next one may go */ LOOK: 0.12, REST: 2,
};
/** what it costs to take somebody out of his place, seconds. Nobody is taken out of the box or off the last line, and the man at the edge of the area is asked only when the ball has come out already: up to then he has his own job */
const COST: Partial<Record<Job, number>> = { '': 0.2, rest: 0, edge: 0, between: 0.2, back: 0.2, side: 0.4, wide: 0.4 };
/** and a full-back on top of that */
const DEFENDER = 0.5;

/** wing = one of his own has it out there, or is about to; air = it is on its way into the box; loose = it has come out of there and nobody has it */
type Stage = 'wing' | 'air' | 'loose';
/** `side` = the wing it came from, (x, z) = where he goes, `at` = match time at which this part of it began */
interface Late { p: Pl; stage: Stage; side: number; x: number; z: number; at: number }
/** `rest` = match time until which nobody else goes */
interface Side { man: Late | null; rest: number }
const sides = new WeakMap<Sim, [Side, Side]>();
/** who it is at this moment, null = nobody */
export const runner = (S: Sim, t: number): Pl | null => sides.get(S)?.[t].man?.p ?? null;

/** Is there any need? With the keeper up there (lastcorner.ts) nobody else leaves as well, and a corner has a man on the arc already */
const needed = (S: Sim, t: number) => S.phase === 'play' && S.period === 2 && S.minute >= ARC.FROM && S.score[1 - t] - S.score[t] === 1 && S.rival(t) && !S.ease && !S.pk && S.raid.man?.team !== t && !S.corner['by'];
/** what is on for side t, null = nothing of all this. `on` = somebody is on his way already */
function stage(S: Sim, t: number, on: boolean): Stage | null {
  const b = S.ball, o = b.owner, d = S.dir[t], more = on ? ARC.SLACK : 0, wing = (x: number, z: number) => F.HX - x * d < ARC.NEAR + more && Math.abs(z) > ARC.WIDE - more;
  if (o) return o.team === t && o.idx > 0 && wing(b.x, b.z) ? 'wing' : null; if (S.had === 1 - t) return null;      // they have had it under control: what they play then is theirs, and no second ball
  if (b.shot) return on ? 'air' : null; const to = b.lastTeam === t && b.target?.team === t ? b.target : null;
  if (to) return F.HX - to.tx * d < F.BOXX + 1 && Math.abs(to.tz) < F.BOXZ ? 'air' : wing(to.tx, to.tz) ? 'wing' : null;
  return (on || S.had === t) && F.HX - b.x * d < ARC.ZONE ? 'loose' : null;
}
/** where the ball is down to `y` metres, and in how many seconds. One that rolls is there already */
function down(S: Sim, y: number) {
  let [x, h, z] = S.predAt(0), i = 1; for (; i < 30; i++) { const was = h; [x, h, z] = S.predAt(i); if (h <= was && h <= y) break; } return { x, z, T: Math.max(0, i * 0.1 - (S.now - S.readAt)) };
}
/** the man for the ball back is at the arc already, or on his way there */
function held(S: Sim, t: number, side: number) {
  const x = S.dir[t] * (F.HX - ARC.OUT), z = side * ARC.LIKES[1]; return S.mates(t).some((q) => { if (!q.idx || S.slot[q.id]?.k !== 'edge') return false; const to = bound(S, q); return hypot(to.x - x, to.z - z) < ARC.APART; });
}
/** enough of them stay at home when he goes */
function spared(S: Sim, p: Pl) {
  const d = S.dir[p.team]; let own = 0, foes = 0; for (const q of S.ps) { if (!q.idx || q.off || q === p || F.HX - q.x * d < ARC.HOME) continue; if (q.team !== p.team) foes++; else if (q.state !== 'down') own++; } return own >= Math.max(ARC.STAY, foes);
}
/** Who goes: the one who is there first with the breath he has left, and rather somebody whose place can be left for a moment. Null = nobody gets there in time, or nobody can be spared */
function choose(S: Sim, t: 0 | 1, now: Stage): Late | null {
  const b = S.ball, d = S.dir[t], loose = now === 'loose', side = Math.sign(now === 'wing' && !b.owner && b.target ? b.target.tz : b.z) || 1; if (!loose && held(S, t, side)) return null;
  let x = d * Math.min(F.HX - ARC.RUNUP, b.x * d - ARC.BEHIND), z = side * ARC.LIKES[0], most = ARC.EARLY;
  if (now === 'air') { x = d * (F.HX - ARC.OUT); z = side * ARC.LIKES[1]; most = down(S, ARC.HEAD).T + ARC.SPARE; }
  if (loose) { const at = down(S, ARC.FOOT); if (F.HX - at.x * d > ARC.ZONE || Math.abs(at.z) > ARC.SIDE) return null; x = d * clamp(at.x * d, F.HX - ARC.FAR, F.HX - ARC.CLOSE); z = at.z; most = at.T + ARC.SPARE; }
  let p: Pl | null = null; for (const q of S.mates(t)) {
    const J = S.slot[q.id], cost = COST[J?.k ?? '']; if (!q.idx || q.state !== 'move' || q.post === 'cb' || cost === undefined || q === b.owner || q === b.target || S.rules.flagged(q)) continue;
    if (loose ? (J?.run && J.run.way !== 'pull') || S.now - S.turnedAt < notice(S, q, react(S, t)) /* he has not seen yet that it comes out */ : J?.run || J?.k === 'edge') continue;
    const T = S.eta(q, x, z) * tempo(S, q) + cost + (q.role === 'DF' ? DEFENDER : 0); if (T < most && spared(S, q)) { most = T; p = q; }
  }
  return p && { p, stage: now, side, x, z, at: S.now };
}
/** it is too far away from him by now, or it takes too long */
const over = (S: Sim, L: Late) => L.stage === 'loose' && (S.now - L.at > ARC.LONG || (S.inter[L.p.team] !== L.p && F.HX - down(S, ARC.FOOT).x * S.dir[L.p.team] > ARC.ZONE));
/** Once a step, before anybody thinks: does somebody have to go, and how far is it? As soon as it is over he is one of the others again and thinks anew at once */
export function secondWave(S: Sim) {
  for (const t of [0, 1] as const) {
    let M = sides.get(S); const L = M?.[t].man ?? null, on = needed(S, t); if (!on && !L) continue; const now = on ? stage(S, t, !!L) : null;
    if (L) {
      const { p } = L; if (!now || p.off || p.state !== 'move' || S.ball.owner === p || (now !== 'loose' && S.slot[p.id]?.run) /* he has got another job */ || (now === 'loose' && over(S, L))) { M![t] = { man: null, rest: S.now + ARC.REST }; p.think = 0; continue; }
      if (now === 'wing' && S.ball.owner) L.side = Math.sign(S.ball.z) || 1; if (now === L.stage || (now === 'loose' && S.now - S.turnedAt < notice(S, p, react(S, t)) /* he runs on the way he was going until he has seen it */)) continue; L.stage = now; L.at = S.now; p.think = 0; continue;
    }
    if (!now || S.rescue.side >= 0 || S.now < (M?.[t].rest ?? 0)) continue; const man = choose(S, t, now); if (!man) continue;
    if (!M) sides.set(S, (M = [{ man: null, rest: 0 }, { man: null, rest: 0 }])); M[t].man = man; man.p.think = 0;
  }
}
/** where he goes from here */
function aim(S: Sim, L: Late) {
  const { p, side } = L, t = p.team, d = S.dir[t], b = S.ball, first = S.inter[t];
  if (L.stage === 'loose') { // one of his own is nearer to it: behind that one and inside of him, with the goal in front of both
    if (!first || first === p) return; const s = Math.abs(first.tz) > ARC.IN ? -Math.sign(first.tz) : Math.sign(p.z - first.tz) || side; L.x = d * clamp(first.tx * d - ARC.BACK, F.HX - ARC.FAR, F.HX - ARC.CLOSE); L.z = clamp(first.tz + s * ARC.IN, -ARC.SIDE, ARC.SIDE); return;
  }
  const air = L.stage === 'air'; if (air && held(S, t, side)) return;      // somebody is there: he stays where he is, for what comes out further
  const x = d * (air ? F.HX - ARC.OUT : Math.min(F.HX - ARC.RUNUP, b.x * d - ARC.BEHIND)), others = S.mates(t).filter((q) => q !== p && q.idx).map((q) => bound(S, q)); let best = -1e9;
  for (const w of ARC.ACROSS) {
    const z = side * w; let v = Math.min(S.space(x, z, 1 - t), 5) * 0.1 - Math.abs(w - ARC.LIKES[air ? 1 : 0]) * 0.05 - Math.abs(z - p.z) * 0.02; for (const q of others) v -= Math.max(0, ARC.APART - hypot(q.x - x, q.z - z)) * 0.15;
    if (!air) v += clamp(S.cut(b.x, b.z, x, z, S.ground(b.x, b.z, x, z).v, 1 - t), -0.2, 0.3) * 1.5 /* the ball back gets through to him */; if (v > best) { best = v; L.x = x; L.z = z; }
  }
}
/** He goes where he is needed, false = this is not the man. Whoever is first at the loose ball goes and meets it before he is ever asked here, see `field` in ai.ts */
export function arrives(S: Sim, p: Pl): boolean {
  const L = sides.get(S)?.[p.team].man; if (!L || L.p !== p) return false; const plan = S.plan[p.id], wing = L.stage === 'wing';
  if (p.think <= 0) { aim(S, L); p.think = L.stage === 'air' ? ARC.LONG /* that is settled with the cross */ : ARC.LOOK; }
  const l = hypot(L.x - p.x, L.z - p.z), early = L.stage === 'air' && S.eta(p, L.x, L.z) < down(S, ARC.HEAD).T + ARC.AFTER; plan.x = L.x; plan.z = L.z; plan.run = !wing && !early && l > 1.2;
  if (early) { p.wx = p.wz = 0; p.run = false; } else go(p, L.x, L.z, 0.6, wing ? 5 : 1.2, wing); p.shuffle = !p.run && l < 3; if (plan.run) goAround(S, p, L); return true;
}
