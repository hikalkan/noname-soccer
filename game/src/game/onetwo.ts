import { clamp, lerp, smooth, wrapPi } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import { hypot } from './metric.ts';
import { aisle, bound, free, gap, inside, room, type Room, type Run } from './runs.ts';
import type { Slot } from './shape.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * The second half of a one-two next to a person: where somebody goes who has just played the ball. Who may go at all and how many stay at home is settled in runs.ts, and a side of the computer has its own way there.
 * It is decided as the ball leaves his boot, in two steps. First the plain run: near the man on the ball, in the open, from the wing up the outside. It is a good one, so it stays unless there is something plainly better.
 * That is asked in metres: nobody knows whether the return comes at once, after a look or after a longer one, so both ways are run through for all three. How far has he really got by then, where do he and the ball meet,
 * does it go to him and get there, and does he still have it a moment later? Metres only count with the ball, and a ball that is lost costs some. He only takes another way when the two passes win clearly more on it and it is no riskier at any of the three.
 * Up to the return he stays level with the last line, see offer() in ai.ts.
 * It is only an offer: who gets the ball is up to the person. No dice, nobody runs faster or sees more than anybody else. Metres, seconds, radians.
 */
export const ON = {
  /** as long as he goes on offering himself */ TIME: 2.5, /** at least so much of a way leads up the pitch */ UP: 3, /** so wide he runs past the man on the ball */ ASIDE: 2.4, /** nobody else is off to within this of the same place */ ROOM: 5,
  /** on the way: that one comes towards him, and when the two of them would be nearer to each other than WIDE within so many seconds he goes past in a bow. The end of his run moves no further across the pitch for it than OVER at a time */ WIDE: 4, SOON: 1.6, OVER: 3,
  // the plain run
  /** the ways he looks at: how far, and how far off straight ahead */ WAYS: [5.5, 8, 11, 14, 17], TURNS: [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05], /** what one has to be worth, and the return gets through to him with so much to spare */ WORTH: 0.5, SPARE: 0.1,
  /** from out here on the outside is worth that much more a metre, up to SIDE of them */ WING: 9, OUT: 0.1, SIDE: 6, /** when the return comes he is no further from the ball than this, every metre more costs so much */ CLOSE: 8, FAR: 0.12,
  // the better way
  LONG: [8, 12, 16], FINE: [0, 0.2, -0.2, 0.4, -0.4, 0.65, -0.65, 0.9, -0.9],
  /** the first pass is that quick, m/s, and so long after it the return leaves the boot: as it comes, after a look, after a longer one */ PACE: 13, LOOKS: [0.05, 0.45, 0.85],
  /** seconds until the leg he has passed with is down, as in Sim.eta, and m/s he makes towards the return when he has had to wait for it */ LEG: 0.15, STARTS: 1.5, /** the return is no shorter and no longer than this */ SHORT: [4, 22],
  /** so many metres more than the plain run it has to win, or so many when there is no plain run, and the return is as sure as on that one, or as sure as this: 0..1 */ MORE: 0.7, ALONE: 3, SURE: 0.75,
  /** A moment after he has got it he is up to CARRY metres further up the pitch. A rival as near to that way as the first of GRASS leaves him only the share HELD of his chances to keep the ball, one further off than the second is in nobody's way. A lost one costs as much as so many metres */ CARRY: 7, GRASS: [1, 3.5], HELD: 0.6, LOST: 5,
  /** A tap is for the nearest man on the arrow (passing.ts). From the first of TAP on, and for good from the second, somebody nearer to the ball takes up to HIDES of it away from him when the two are in the same direction: less than the second of SAME apart as seen from the ball, radians, and not at all from the first on. Up to then that one has gone on at JOG m/s */ TAP: [10.5, 15], SAME: [0.7, 0.3], HIDES: 0.6, JOG: 5,
  /** a man left behind is worth so many metres, up to two of them, no further to the side than BY */ BEATS: 1.5, BY: 8, /** nearer than this to a rival it leads into him */ BODY: 1.3, /** no nearer to a corridor somebody else runs in, and to somebody of his own who waits */ LANE: 4.5, PAST: 2.2,
  /** so far in front of the last man he waits, as in offer(). From NEAR it on he may be off to a place BEHIND it, but not any more when it stands as DEEP as that in front of their goal */ LEVEL: 0.4, NEAR: 11, BEHIND: 6.5, DEEP: 12,
  /** a pocket he comes back into is no further away than this, seconds */ POCKET: 1.2,
};

/** how near (x, z) is to his way to (X, Z). What he has at his back already is not in it */
function beside(p: Pl, X: number, Z: number, x: number, z: number) {
  const dx = X - p.x, dz = Z - p.z, k = ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1), on = Math.min(k, 1); return k <= 0 ? 99 : hypot(x - p.x - dx * on, z - p.z - dz * on);
}
/** Metres he has made on his way to (X, Z) after T seconds, with the legs Sim.eta gives him: first the one he has passed with comes down, then he gets up to speed. In the first second that is a lot less than at a sprint */
function ran(p: Pl, X: number, Z: number, T: number) {
  const dx = X - p.x, dz = Z - p.z, t = T - (p.state === 'move' ? 0 : ON.LEG), top = 8.3 * p.speed, v = (p.vx * dx + p.vz * dz) / (hypot(dx, dz) || 1), up = (top - v) / 14; if (t <= 0) return 0;
  return Math.max(0, t < up ? v * t + 7 * t * t : v * up + 7 * up * up + top * (t - up));
}
/** the corridor to (X, Z) is his alone: nobody else is off to there or runs next to it, and nobody waits in it */
const clear = (S: Sim, p: Pl, o: Pl, X: number, Z: number) => S.mates(p.team).every((q) => {
  if (q === p || q === o || !q.idx) return true; const to = bound(S, q), dx = Math.abs(to.x - X), dz = Math.abs(to.z - Z);
  return hypot(dx, dz) > ON.ROOM && !(S.slot[q.id]?.run && dz < ON.LANE && dx < 2 * ON.ROOM) && beside(p, X, Z, to.x, to.z) > ON.PAST;
});

/** The plain run: in the open where he is when the other one looks up and where he gets to, near enough for a short pass, and from the wing up the outside. `at` = where he is off to already */
function plain(S: Sim, p: Pl, o: Pl, x: number, z: number, line: number, at: Slot | null): Room | null {
  const d = S.dir[p.team], foe = 1 - p.team, u = p.x * d, middle = 0.01 * smooth(18, 32, u), side = Math.abs(p.z) > ON.WING ? ON.OUT : 0, up = hypot(x - S.ball.x, z - S.ball.z) / 14 + 0.4;
  const open = (X: number, Z: number) => Math.min(aisle(S, x, z, X, Z, foe), 3) * 0.07 + Math.min(S.space(X, Z, foe), 5) * 0.04; let best: Room | null = null, bs = ON.WORTH;
  for (const l of ON.WAYS) for (const a of ON.TURNS) {
    const X = Math.min(u + Math.cos(a) * l, line - ON.LEVEL, F.HX - 4) * d, Z = p.z + Math.sin(a) * l * d /* the pitch turned round is the same pitch */, D = hypot(X - x, Z - z);
    if (!inside(X, Z) || X * d - u < ON.UP || D < 5.5 || D > 24 || beside(p, X, Z, x, z) < ON.ASIDE || !free(S, p, X, Z, o, ON.ROOM)) continue;
    const k = Math.min(1, up / (S.eta(p, X, Z) + 0.01)), mx = lerp(p.x, X, k), mz = lerp(p.z, Z, k), cut = S.cut(x, z, mx, mz, S.ground(x, z, mx, mz).v, foe); if (cut < ON.SPARE) continue;
    const v = Math.min(room(S, p, x, z, X, Z), 0.5) + open(X, Z) + open(mx, mz) + Math.min(cut, 0.3) * 0.8 + clamp((X - x) * d, -6, 10) * 0.04 - Math.abs(Z) * middle + clamp(Math.abs(Z) - Math.abs(p.z), -ON.SIDE, ON.SIDE) * side
      - Math.max(0, hypot(mx - x, mz - z) - ON.CLOSE) * ON.FAR - (at ? Math.min(hypot(X - at.x, Z - at.z), 5) * 0.04 : 0); if (v > bs) { bs = v; best = { p, x: X, z: Z, v }; }
  }
  return best;
}

/** How much of the return a team-mate takes away from him, 0..1, when it is struck from (x, z) in T seconds and he is at (mx, mz) by then: he has run a long way, and somebody nearer to the ball is in the same direction */
function hidden(S: Sim, mates: Pl[], x: number, z: number, mx: number, mz: number, T: number) {
  const D = hypot(mx - x, mz - z), far = smooth(ON.TAP[0], ON.TAP[1], D), a = Math.atan2(mx - x, mz - z); let most = 0; if (!far) return 0;
  for (const q of mates) { const to = bound(S, q), k = Math.min(1, (ON.JOG * T) / (hypot(to.x - q.x, to.z - q.z) || 1)), dx = lerp(q.x, to.x, k) - x, dz = lerp(q.z, to.z, k) - z; if (hypot(dx, dz) < D) most = Math.max(most, smooth(ON.SAME[0], ON.SAME[1], Math.abs(wrapPi(Math.atan2(dx, dz) - a)))); }
  return most * far * ON.HIDES;
}
/** what comes of a way: metres the two passes win on it, and for each of ON.LOOKS how sure it is that he gets the return and still has it a moment later, 0..1 */
interface Yield { won: number; sure: number[] }
/** He runs to (X, Z), up to the return no further than `wait`, and it is played to him from (x, z), where the ball is in `comes` seconds. `mates` = the others of his side, without the man on the ball */
function run(S: Sim, p: Pl, x: number, z: number, X: number, Z: number, wait: number, comes: number, foes: Pl[], mates: Pl[]): Yield {
  const d = S.dir[p.team], foe = 1 - p.team, u = p.x * d, way = hypot(wait - p.x, Z - p.z), there = S.eta(p, wait, Z), sure: number[] = []; let won = 0;
  for (const look of ON.LOOKS) {
    // (mx, mz) = where he is when it is struck, (qx, qz) = where it gets to him: he runs on while it is on its way, and out of a stand that is not far
    const T = comes + look, made = ran(p, wait, Z, T), k = Math.min(1, made / (way || 1)), mx = lerp(p.x, wait, k), mz = lerp(p.z, Z, k), left = hypot(X - mx, Z - mz), t = S.ground(x, z, mx, mz).t;
    const on = left > 0.01 ? Math.min(1, (T > there ? ON.STARTS * t : ran(p, wait, Z, T + t) - made) / left) : 0, qx = lerp(mx, X, on), qz = lerp(mz, Z, on), D = hypot(qx - x, qz - z);
    // does the ball get through, does it look open, and is he near enough to be the one a short press finds?
    const seen = Math.min(aisle(S, x, z, mx, mz, foe), S.space(qx, qz, foe)), s = D < ON.SHORT[0] || D > ON.SHORT[1] ? 0 : smooth(-0.2, 0.4, S.cut(x, z, qx, qz, S.ground(x, z, qx, qz).v, foe)) * lerp(0.6, 1, smooth(0.8, 2.6, seen)) * lerp(0.5, 1, smooth(20, 10, D));
    // is it him it goes to, and is there grass in front of him to take it into? Whoever gets it with a man right ahead of him has won nothing
    const has = s * (1 - hidden(S, mates, x, z, mx, mz, T)) * lerp(ON.HELD, 1, smooth(ON.GRASS[0], ON.GRASS[1], aisle(S, qx, qz, qx + ON.CARRY * d, qz, foe)));
    const past = foes.filter((f) => f.x * d > u && f.x * d < qx * d - 0.5 && Math.abs(f.z - p.z) < ON.BY).length; sure.push(has); won += (has * ((qx - p.x) * d + Math.min(past, 2) * ON.BEATS) - (1 - has) * ON.LOST) / ON.LOOKS.length;
  }
  return { won, sure };
}

/** Where he goes, null = nowhere that is worth it. (x, z) = where `o` has the ball or gets it, `line` = the offside line, `at` = where he is off to already */
export function setsOff(S: Sim, p: Pl, o: Pl, x: number, z: number, line: number, at: Slot | null = null): Room | null {
  const d = S.dir[p.team], u = p.x * d, level = Math.max(line - ON.LEVEL, 0), end = Math.min(line - u < ON.NEAR && line < F.HX - ON.DEEP ? line + ON.BEHIND : level, F.HX - 4), comes = hypot(x - S.ball.x, z - S.ball.z) / ON.PACE, foes = S.mates(1 - p.team).filter((f) => f.idx && f.state !== 'down'), mates = S.mates(p.team).filter((q) => q.idx && q !== p && q !== o && q.state !== 'down');
  const upTo = (X: number) => Math.min(X * d, level) * d, yields = (X: number, Z: number) => run(S, p, x, z, X, Z, upTo(X), comes, foes, mates);
  const old = plain(S, p, o, x, z, line, at), was = old && yields(old.x, old.z), outside = !!old && Math.abs(p.z) > ON.WING && Math.abs(old.z) > Math.abs(p.z) /* the way round the outside is his best one, and it keeps the pitch wide: that he only leaves for another one out there */;
  let best = old, bs = was ? was.won + ON.MORE : ON.ALONE;
  for (const l of ON.LONG) for (const a of ON.FINE) {
    const X = Math.min(u + Math.cos(a) * l, end) * d, Z = p.z + Math.sin(a) * l * d, wait = upTo(X); if (X * d - u < ON.UP || !inside(X, Z) || (outside && Math.abs(Z) < Math.abs(p.z)) || beside(p, wait, Z, x, z) < ON.ASIDE) continue;
    if (foes.some((f) => beside(p, wait, Z, f.x + f.vx * 0.3, f.z + f.vz * 0.3) < ON.BODY) || !clear(S, p, o, X, Z)) continue;
    const y = yields(X, Z); if (y.won > bs && y.sure.every((s, i) => s >= Math.min(was ? was.sure[i] : 1, ON.SURE))) { bs = y.won; best = { p, x: X, z: Z, v: y.won }; }
  }
  return best;
}
/** The way past the man on the ball was clear of the place where he gets it. But he does not stay there: he comes to meet the ball, and with the arrow on the runner he walks up to him. So the runner looks once more on the way, only at how the two of them are moving.
 *  When they would get too near he goes past on the side he is on already. It stays the same run and leads as far up the pitch: this is the z of its end from now on. (X, z) = where it leads up to the return */
function bow(p: Pl, o: Pl, X: number, z: number): number {
  const dx = X - p.x, dz = z - p.z, l = hypot(dx, dz) || 1, v = lerp(Math.max(0, (p.vx * dx + p.vz * dz) / l), 8.3 * p.speed, 0.5) /* he is still getting faster, see goaround.ts */, rx = (dx / l) * v - o.vx, rz = (dz / l) * v - o.vz, c = hypot(rx, rz) || 1;
  // t = when they are nearest, off = how far apart they are then, below 0 on the other side
  const ox = o.x - p.x, oz = o.z - p.z, t = (ox * rx + oz * rz) / (c * c), nz = -rx / c, off = (ox * rz) / c + oz * nz, need = ON.WIDE - Math.abs(off); if (need <= 0 || t <= 0 || t > Math.min(ON.SOON, l / v) || Math.abs(nz) < 0.35 /* he runs across the pitch: more of that does not get him past */) return z;
  return clamp(z + clamp(((off > 0 ? -need : need) * l) / (t * nz * v), -ON.OVER, ON.OVER), 2 - F.HZ, F.HZ - 2);
}
/** Is he still on it? As long as the other one has the ball he keeps running where he can be found, on the way or behind the line. At the end of it, or with somebody in the way, he goes on into the next room. When there is none he stays if he stands
 *  in the open, and comes back into a pocket if he does not. When the ball has gone on to somebody else, or is loose, he runs to the end of this one: it may still come to him */
export function keepsOn(S: Sim, p: Pl, s: Slot, r: Run, o: Pl | null, x: number, z: number): boolean {
  const d = S.dir[p.team], foe = 1 - p.team, line = S.rules.line(p.team), X = Math.min(s.x * d, Math.max(line - ON.LEVEL, 0)) * d /* where he shows himself up to the return */, way = hypot(X - p.x, s.z - p.z); if (!o || o !== r.by) return way > 1.2;
  const found = (at: number, Z = s.z) => S.space(at, Z, foe) > 2.4 && aisle(S, x, z, at, Z, foe) > 1.7, open = found(X), goes = hypot(s.x - p.x, s.z - p.z) > 3 /* there is still some of it left, if only behind the line */;
  if (goes && (open || found(s.x))) { const Z = bow(p, o, X, s.z); if (Z !== s.z && (found(X, Z) || found(s.x, Z)) && free(S, p, s.x, Z, o, ON.ROOM)) s.z = Z; return true; }
  const m = setsOff(S, p, o, x, z, line, goes ? s : null) ?? (way > 3 || open ? null : gap(S, [p], o, x, z, line, () => ON.POCKET, s)); if (!m) return open || way > 1.2; s.x = m.x; s.z = m.z; return true;
}
