import { clamp, clamp01, hypot, lerp, smooth, TAU } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { contact, type Contact } from './deflection.ts';
import { F } from './field.ts';
import { LAW } from './rules.ts';
import { G, type Sim } from './sim.ts';
import { footed, PART, REFLEX } from './strike.ts';
import type { Ball, KickPlan, Pl, SetPiece } from './types.ts';

/*
 * A free kick from where he can score [13]. The wall takes the near post, the keeper stands a little to the other side and cannot see through it.
 * The arrows choose the corner, the time he holds the button chooses the kick: up to PART.DEAD of the bar the inside of the boot bends it over the wall and down
 * again, slow and high after a short press, quicker and closer over their heads after a longer one. Beyond that the instep drives it: past the wall it may be
 * there before the keeper, at the wall it only just clears men who stay on the grass. They do not know what comes: they jump, and what they jump into hits them.
 * Metres, seconds, radians. Beside = to the right of the straight way to the middle of the goal, for a man who looks along +x.
 */
/** from further out nobody puts up a wall, and up to VIEW the lens stands behind the ball: the arrows turn with it */
export const RANGE = 32, VIEW = 31;
/** shoulder to shoulder; as far as the last man covers the grass beside him; how far the wall is moved at most */
const SPACE = 0.6, SIDE = 0.25, SHIFT = 0.7;
/** the keeper before the kick: off his line, and away from the post the wall takes */
const KEEPER = { OUT: 1, ASIDE: 0.25 };
/** with less room than that between wall and goal they stand on the goal line instead; how far in front of it, and how far from the near post the first man, metres */
const LINE = { ROOM: 1.5, OFF: 0.3, POST: 0.35 };
/** as near as two men wait who are not in the wall, more than bodies need (0.95) and the law asks for beside a wall (1); how near to the lines of the pitch, how far beyond the last defender is still level; and who has to move looks round in rings, so far apart, as far out and in so many directions */
const PLACE = { GAP: 1.1, EDGE: 0.4, LEVEL: 0.1, STEP: 0.35, FAR: 14, WAYS: 16 };
/** as far beside the ways to both posts nobody else stands; and where a team-mate shows himself for a short one: ahead of the ball and beside it, still in the picture */
const FREE = 2.4, SHORT = { AHEAD: 5, BESIDE: 5.5 };
/** how many of the wall jump, how much later than the strike the last of them bends his knees; when boots leave the grass and are back on it, as in the clip, how high they get; and when he can run again */
const JUMP = { SHARE: 0.8, LATE: 0.12, OFF: 0.1, DOWN: 0.54, HIGH: 0.46, OVER: 0.76 };
/** as high as arms and chest stop a ball, and how far beside the middle of him his head still does */
const CHEST = 1.4, HEAD = 0.27;
/** how high a bent ball comes over the wall after the shortest and the longest press, a drive that has to get over it, and a cross after a tap and a full bar; and how much the first three dip on their way down, m/s2, from far enough away */
const OVER = { SOFT: 2.9, FIRM: 2.4, DRIVE: 2.12, CROSS: [2.9, 3.6] } as const, DIP = { SOFT: 0.5, FIRM: 4, DRIVE: 5 };
/** no longer than that in the air; and no drive is quicker: from close up he has to take pace off it to get it down again */
const HANG = 1.35, QUICK = 0.84;
/** how much it bends, m/s2: in at the post on the side it turns to, round the wall and back to the other one, and off the instep */
const BEND = { IN: [6, 8.5], BACK: [4, 6], DRIVE: [1, 2.4] } as const;
/** share of the way to the corner: the harder he strikes it the less he finds it. Without an arrow he plays safe */
const FINDS = { BENT: 0.96, DRIVEN: 0.9 }, SAFE = [0.45, 0.75] as const;
/** a corner he has named he may miss, but no clean strike of his turns up nearer to the other one than that, metres beside the middle */
const OWN = 0.3;
/** from there on a clean drive may flutter, how often and how far; the keeper needs up to that much longer for it */
const FLUTTER = { FROM: 21, OFTEN: 0.6, WIDE: 0.24, READ: 0.16 };
/** how much quicker than usual a cross comes after a tap, and how much longer it hangs after a full bar; and as near to its way a man of the wall can still get up to it */
const WHIP = [0.92, 1.12] as const, SPRING = 2.6;
/** so near to its way none of his own side stays, over the outer SOFT of that he only begins to give way, and a ball higher than HIGH flies over him, metres */
const PATH = { ROOM: 1.2, SOFT: 0.5, HIGH: 2.2 };
/** eyes, and the heads that hide the ball from them; so much of the time he needs to read a shot is left when it comes out behind them */
const SIGHT = { EYES: 1.75, HEADS: 1.85, WIDE: 0.3, READ: 0.6 };

/** the straight way to the middle of the goal, and how long it is */
function axis(S: Sim, s: SetPiece) { const x = S.goalX(s.team) - s.x, l = hypot(x, s.z); return { ux: x / l, uz: -s.z / l, l }; }
/** the post that is nearer to the ball, sign of z */
const near = (s: SetPiece) => Math.sign(s.z || 1);
/** seconds in the air for a ball that is `h` high after the share `u` of its way and comes down at `y`; `g` = how hard it falls */
const over = (h: number, from: number, y: number, u: number, g: number) => Math.sqrt((2 * Math.max(0, h - lerp(from, y, u))) / (g * u * (1 - u)));

// ------------------------------------------------------------------ before the kick
/** The wall goes up so that its last man covers the near post, and the keeper takes the rest. Returns who stands in it */
export function build(S: Sim, s: SetPiece, foes: Pl[]): Pl[] {
  const { ux, uz, l } = axis(S, s), at = LAW.AWAY + 0.1, gap = l - at, d = S.dir[s.team], gx = S.goalX(s.team), g = S.gk(1 - s.team), men = foes.filter((p) => p.idx >= 5).slice(0, l < 18 ? 5 : l < 25 ? 4 : 3), n = men.length, half = ((n - 1) / 2) * SPACE, a = Math.atan2(-ux, -uz);
  if (gap < LINE.ROOM) { // no room for a wall in front of the keeper: between the posts they may stand on their line, however near the ball is [13]
    const x = gx - d * LINE.OFF, first = F.GW - LINE.POST, last = first - 2 * half; men.forEach((p, i) => Object.assign(p, { x, z: near(s) * (first - i * SPACE) })); if (n) s.wall = { x, z: near(s) * (first - half), a, n, men };
    Object.assign(g, { x, z: n ? near(s) * (last - SPACE / 2 - F.GW) / 2 : 0 }); return men;
  }
  const post = (near(s) * F.GW * ux * at) / (l + near(s) * F.GW * uz), put = (o: number) => ({ x: s.x + ux * at - uz * o, z: s.z + uz * at + ux * o }); let mid = Math.sign(post) * clamp(Math.abs(post) - half - SIDE + 0.1, 0, SHIFT);
  const out = put(mid).x * d + Math.abs(uz) * half - F.HX + LINE.OFF; if (out > 0) mid += (d * out) / uz;      // from beside the goal the wall is square to the goal line: it moves up until the last man is on the pitch
  men.forEach((p, i) => Object.assign(p, put(mid + i * SPACE - half))); if (n) s.wall = { ...put(mid), a, n, men };
  const off = Math.min(KEEPER.OUT, gap - PLACE.GAP); Object.assign(g, { x: gx - d * off, z: (s.z / l) * off * 1.1 - near(s) * KEEPER.ASIDE }); return men;
}
/** Where somebody stands on the way to the goal: `f` = the share of it, `way` = how far beside it, `half` = as far as that nobody but the wall stands there */
function lane(S: Sim, s: SetPiece, x: number, z: number) { const f = (x - s.x) / (S.goalX(s.team) - s.x); return { f, way: z - s.z * (1 - f), half: F.GW * f + FREE }; }
/** Nobody else stands between ball and goal: whoever would goes beside the way to that post he is nearer to. So wall, keeper and corners can be seen, and no shot ends in the back of a team-mate. One of those shows himself for a short pass, away from the post the wall takes */
export function part(S: Sim, s: SetPiece) {
  const { ux, uz } = axis(S, s); for (const p of S.ps) {
    const { f, way, half } = lane(S, s, p.x, p.z); if (p.off || !p.idx || p === s.taker || s.wall?.men?.includes(p) || f < 0.05 || f > 1 || Math.abs(way) > half) continue;
    p.z = clamp(s.z * (1 - f) + (Math.sign(way) || near(s)) * half, 1 - F.HZ, F.HZ - 1);
  }
  if (s.indirect) return; const o = -near(s) * Math.sign(ux) * SHORT.BESIDE, x = s.x + ux * SHORT.AHEAD - uz * o, z = s.z + uz * SHORT.AHEAD + ux * o; let q: Pl | null = null, least = Infinity; for (const p of S.mates(s.team)) { const D = hypot(p.x - x, p.z - z); if (p !== s.taker && p.idx && D < least) { least = D; q = p; } }
  if (q) Object.assign(q, { x, z, face: Math.atan2(s.x - x, s.z - z) });
}
/** The last look round before the whistle: whoever stands on somebody, too near to the ball, in front of the goal, offside or off the pitch goes to the nearest place where he does not, rather on the side of the goal.
 *  Taker, keepers and wall stay. The side that defends goes first, for it makes the offside line, and whoever is nearer to the ball before those further away */
export function spread(S: Sim, s: SetPiece) {
  const t = s.taker, d = S.dir[s.team], gx = S.goalX(s.team), foe = (p: Pl) => p.team !== s.team, away = (x: number, z: number) => hypot(x - s.x, z - s.z), box = (x: number, z: number, by: number) => Math.abs(x + gx) < F.BOXX + by && Math.abs(z) < F.BOXZ + by, area = box(s.x, s.z, 0);
  const fixed = [t, S.gk(0), S.gk(1), ...(s.wall?.men ?? [])], taken: { x: number; z: number }[] = [...fixed, s, { x: (s.x + t.x) / 2, z: (s.z + t.z) / 2 } /* his run-up */];
  for (const p of S.ps.filter((q) => !q.off && !fixed.includes(q)).sort((a, b) => +foe(b) - +foe(a) || away(a.x, a.z) - away(b.x, b.z))) {
    const line = S.rules.line(s.team) + PLACE.LEVEL, clear = (x: number, z: number) => { const { f, way, half } = lane(S, s, x, z); return f < 0.05 || f > 1 || Math.abs(way) > half - 0.01; };
    const fits = (x: number, z: number) => Math.abs(x) < F.HX - PLACE.EDGE && Math.abs(z) < F.HZ - PLACE.EDGE && (foe(p) ? away(x, z) >= LAW.AWAY && !(area && box(x, z, 0.6)) : x * d <= line) && (!s.wall || clear(x, z)) && taken.every((q) => hypot(x - q.x, z - q.z) >= PLACE.GAP);
    const to = fits(p.x, p.z) ? null : search(p, d, near(s), fits); if (to) Object.assign(p, to, { face: Math.atan2(s.x - to.x, s.z - to.z) }); taken.push(p);
  }
}
/** the nearest place round him that fits: ring by ring, first towards (dx, 0), then to both sides of that. Null = there is none */
function search(p: Pl, dx: number, dz: number, fits: (x: number, z: number) => boolean) {
  for (let r = PLACE.STEP; r < PLACE.FAR; r += PLACE.STEP) for (let i = 0; i < PLACE.WAYS; i++) { const a = ((i & 1 ? 1 : -1) * ((i + 1) >> 1) * TAU) / PLACE.WAYS, x = p.x + dx * Math.cos(a) * r, z = p.z + dz * Math.sin(a) * r; if (fits(x, z)) return { x, z }; } return null;
}
/** the keeper has chosen his place and waits there */
export function waits(S: Sim, p: Pl): boolean { const s = S.set; if (S.phase !== 'setpiece' || !s?.wall || s.team === p.team) return false; p.wx = p.wz = 0; p.run = false; p.shuffle = p.lookBall = true; return true; }
/** How far two team-mates stand apart, `usual` = anywhere else. Nobody is pushed out of the wall; once they are down again they make room for each other step by step */
export function room(S: Sim, a: Pl, b: Pl, usual: number): number {
  const men = S.set?.wall?.men, t = Math.min(a.state === 'jump' ? a.t : Infinity, b.state === 'jump' ? b.t : Infinity); return men?.includes(a) && men.includes(b) ? 0 : lerp(SPACE, usual, clamp01((t - JUMP.DOWN) / (JUMP.OVER - JUMP.DOWN)));
}
/** what a computer's taker makes of it: power and corner. Bent over the wall, or hard to the side it leaves open */
export function pick(S: Sim, s: SetPiece): [number, number] {
  const R = S.rng, hard = R.chance(axis(S, s).l > 25 ? 0.5 : 0.35); return [hard ? R.range(0.79, 0.95) : R.range(0.45, 0.77), near(s) * (hard ? -1 : 1) * R.range(lerp(0.45, 0.75, S.hard), 1)];
}

// ------------------------------------------------------------------ the kick
/** The corner his arrow names, -1..1 along z, 0 without one. In the picture behind the ball left and right are the two corners, wherever on the pitch he stands */
function named(S: Sim, p: Pl, k: KickPlan, s: SetPiece): number {
  const { ux, uz, l } = axis(S, s), to = S.manned(p.team) && l < VIEW && !s.indirect ? (k.az * ux - k.ax * uz) * S.dir[p.team] : k.az; return Math.abs(to) > 0.25 ? clamp(to, -1, 1) : 0;
}
/** The corner he means, -1..1 along z. Without an arrow it goes where this kick is worth most, only not as near to the post */
export function corner(S: Sim, p: Pl, k: KickPlan, s: SetPiece): number {
  const bent = k.part === 'inside'; return (named(S, p, k, s) || near(s) * (bent ? 1 : -1) * S.rng.range(...SAFE)) * (bent ? FINDS.BENT : FINDS.DRIVEN);
}
/** Where it really goes along the goal line, `z` = with all that has gone wrong. On the side he has named it stays, see OWN; with too full a bar it may end up anywhere */
export function keeps(S: Sim, p: Pl, k: KickPlan, s: SetPiece, z: number): number { const side = k.fine < 0 ? 0 : Math.sign(named(S, p, k, s)); return side ? side * Math.max(side * z, OWN) : z; }
/** Gives the ball the spin of this kick on its way to (z, y) in the goal and returns how long it takes. `T` = as hard as he has struck it */
export function bend(S: Sim, p: Pl, k: KickPlan, s: SetPiece, z: number, y: number, T: number): number {
  const b = S.ball, R = S.rng, { ux, uz, l } = axis(S, s), w = s.wall, u = 0.97 * Math.min(0.9, (LAW.AWAY + 0.1) / l), to = z * ux, side = footed(p), dips = smooth(12, 26, l), rises = (h: number) => Math.min(HANG, over(h, b.y, y, u, G - b.lift * 0.9));
  if (k.part === 'inside') { const h = clamp01(k.power / PART.DEAD), [least, most] = to * side > 0 ? BEND.IN : BEND.BACK; b.curl = side * R.range(least, most) * smooth(9, 20, l); b.lift = -lerp(DIP.SOFT, DIP.FIRM, h) * dips; return rises(lerp(OVER.SOFT, OVER.FIRM, h)); }
  if (!b.wob) { b.curl = side * R.range(...BEND.DRIVE); if (l > FLUTTER.FROM && k.fine > 0 && R.chance(FLUTTER.OFTEN)) b.wob = FLUTTER.WIDE * (R.chance(0.5) ? 1 : -1); } b.lift = -DIP.DRIVE * dips; T = Math.max(T, QUICK); if (!w) return T;
  const passes = to * u - 0.4 * b.curl * T * T * u * (1 - u), mid = (w.z - s.z) * ux - (w.x - s.x) * uz; return Math.abs(passes - mid) < ((w.n - 1) / 2) * SPACE + SIDE + 0.12 ? Math.max(T, rises(OVER.DRIVE)) : T;
}
/** The cross on its way to (x, z), `T` = as long as it usually takes: a short press whips it in, a long one hangs it up. If the wall is in its way it goes over their heads */
export function whip(S: Sim, k: KickPlan, s: SetPiece, x: number, z: number, T: number): number {
  const b = S.ball, dx = x - b.x, dz = z - b.z, D = hypot(dx, dz) || 1; T *= lerp(...WHIP, k.power);
  for (const p of s.wall?.men ?? []) { const px = p.x - b.x, pz = p.z - b.z, u = (px * dx + pz * dz) / (D * D); if (u > 0.05 && u < 0.9 && Math.abs(px * dz - pz * dx) / D < SPRING) T = Math.max(T, over(lerp(...OVER.CROSS, k.power), b.y, 2, u, G)); } return T;
}

// ------------------------------------------------------------------ the answer
/** seconds until the keeper sees the ball: somebody in the wall may stand right in between */
function hidden(S: Sim, g: Pl, men: Pl[]): number {
  const q = S.ghost(); let t = 0; for (; t < 0.7; t += 1 / 60, S.fly(q, 1 / 60, false)) {
    const dx = q.x - g.x, dz = q.z - g.z, L = hypot(dx, dz) || 1; if (!men.some((p) => { const px = p.x - g.x, pz = p.z - g.z, u = (px * dx + pz * dz) / (L * L); return u < 1 && Math.abs(px * dz - pz * dx) / L < SIGHT.WIDE && lerp(SIGHT.EYES, q.y, u) < SIGHT.HEADS; })) break;
  } return t;
}
/** Boot has met ball: the wall jumps, whatever comes, and the keeper has to see it first. A person who is on his way out of the wall goes on */
export function answer(S: Sim, s: SetPiece) {
  const g = S.gk(1 - s.team), R = S.rng, men = (s.wall?.men ?? []).filter((p) => p.state === 'move' && !p.off && !(S.who(p) && hypot(p.wx, p.wz) > 0.2)), blind = hidden(S, g, men); if (blind) g.react = blind + g.react * SIGHT.READ; if (S.ball.wob) g.react += R.range(0, FLUTTER.READ);
  for (const p of men) { const up = R.chance(JUMP.SHARE); S.setState(p, 'jump', up ? 'wall' : ''); p.t = -R.range(0, JUMP.LATE); p.lock = JUMP.OVER; }
}
/** This side has struck a free kick at goal and nobody has met it yet: they let it go by. What comes back from wall, gloves or post is anybody's again, a cross is no shot, and an indirect one somebody has to touch */
export function letsBy(S: Sim, t: number): boolean { return S.ball.shot?.by.team === t && S.rules.direct === 'freekick' && !S.rules.indirect && S.turnedAt === S.lastShot?.t; }
/** He stands or runs where it comes past: the nearer to its way he would be by then, the less of what he has in mind (`wx`, `wz`) is left, and he goes off to that side of it */
export function dodge(S: Sim, p: Pl) {
  if (!letsBy(S, p.team) || S.sinceKick < REFLEX.BLIND) return; const b = S.ball, P = S.pred, v = hypot(b.vx, b.vz) || 1, when = (i: number) => hypot(P[i] - b.x, P[i + 2] - b.z) / v; let least = PATH.ROOM, x = 0, z = 0;
  for (let i = 3; i < P.length && Math.abs(P[i - 3]) < F.HX; i += 3) { // from one tenth to the next, both of them on their way
    const T = when(i - 3), dt = when(i) - T, ax = p.x + p.vx * T - P[i - 3], az = p.z + p.vz * T - P[i - 1], dx = p.vx * dt - P[i] + P[i - 3], dz = p.vz * dt - P[i + 2] + P[i - 1], u = clamp01(-(ax * dx + az * dz) / (dx * dx + dz * dz || 1)), rx = ax + dx * u, rz = az + dz * u, d = hypot(rx, rz);
    if (d < least && lerp(P[i - 2], P[i + 1], u) < PATH.HIGH) { least = d; x = rx; z = rz; }
  }
  const k = clamp01((PATH.ROOM - least) / PATH.SOFT), l = least || 1; if (!k) return; p.wx = lerp(p.wx, x / l, k); p.wz = lerp(p.wz, z / l, k); if (k > 0.5) { p.run = true; p.shuffle = false; }
}
/** how high his boots are over the grass */
export function rise(p: Pl): number { const u = (p.t - JUMP.OFF) / (JUMP.DOWN - JUMP.OFF); return p.clip === 'wall' && u > 0 && u < 1 ? 4 * JUMP.HIGH * u * (1 - u) : 0; }
/** where the ball meets a man of the wall: from the boots he has off the grass to the top of his head */
export function meets(b: Ball, p: Pl): Contact | null {
  const vx = b.vx - p.vx, vz = b.vz - p.vz, up = rise(p), y = b.y - (b.vy * ((b.x - p.x) * vx + (b.z - p.z) * vz)) / (vx * vx + vz * vz || 1) - up; if (y < 0 || y > REFLEX.CROWN) return null;
  const c = contact({ ...b, y: Math.min(y, CHEST), vy: 0 }, p); return c && !(y > CHEST && c.by > HEAD) ? { ...c, y: y + up } : null;
}
