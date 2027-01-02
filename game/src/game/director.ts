import * as THREE from 'three';
import { clamp, damp, DEG, hypot, lerp, smooth, V3, wrapPi } from '../core/math.ts';
import type { World } from '../render/world.ts';
import { F } from './field.ts';
import { Follow, FOV, Spring, widen } from './follow.ts';
import { MOMENTS, Party, sees, Tape, type Outlook, type P3, type Take, type Tone } from './highlight.ts';
import { type GoalBeat, HALF as BIT, onward } from './goalbeat.ts';
import type { Eye } from './parade.ts';
import { Panorama } from './panorama.ts';
import { lens } from './penalty.ts';
import type { Sim } from './sim.ts';
import { retell, strike } from './story.ts';
import type { Actors } from './actors.ts';
import type { Save, SaveKind } from './types.ts';
export type Shot = 'title' | 'play' | 'behind' | 'corner' | 'hero' | 'net' | 'ref' | 'law' | 'foul' | 'face' | 'react' | 'row' | 'replay' | 'parade' | 'end';
/** grows freely up to a, then ever slower towards a + c */
const soft = (v: number, a: number, c: number) => { const o = Math.abs(v) - a; return o > 0 ? Math.sign(v) * (a + c * (1 - Math.exp(-o / c))) : v; };
/** by how much something is larger than it may be, whichever way */
const over = (v: number, most: number) => Math.max(0, Math.abs(v) - most);
/** no lens in the boards, between the posts or behind them: how far it may go towards that end of the ground, without a step anywhere */
const room = (z: number) => lerp(F.HX - 0.6, 55, smooth(F.GW + 1.6, F.GW + 7, Math.abs(z))), clear = (p: THREE.Vector3) => { p.z = clamp(p.z, -36, 36); p.x = clamp(p.x, -room(p.z), room(p.z)); };
/** is there room for a lens r metres from x, z in the direction a? */
const fits = (x: number, z: number, a: number, r: number) => { const q = z + Math.cos(a) * r; return Math.abs(q) < 36 && Math.abs(x + Math.sin(a) * r) < room(q); };
/** from a round to the side s: how far there is room (ok) or none, in steps of STEP radians */
const STEP = 0.06, arc = (x: number, z: number, a: number, s: number, r: number, ok: boolean) => { let i = 0; while (i < 53 && fits(x, z, a + s * i * STEP, r) === ok) i++; return i * STEP; };
/** the direction closest to g in which there is room, the side s first. Right up to the edge and not to the next STEP: that would be a leap of the first picture for a centimetre of the scorer */
const nearest = (x: number, z: number, g: number, s: number, r: number) => {
  const p = arc(x, z, g, s, r, false), n = arc(x, z, g, -s, r, false), way = p <= n ? s : -s; let hi = Math.min(p, n), lo = Math.max(0, hi - STEP); if (hi) for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (fits(x, z, g + way * m, r)) hi = m; else lo = m; } return g + way * hi;
};
/** a lens on its way to that edge slows down over so many metres instead of running into it, and over BRAKE more for every m/s it comes with: beside the goal the edge comes towards it as well */
const NEAR = 1.2, BRAKE = 0.4, /** metres: that room before a scorer is his. Where the edge is near it slows down later instead, or the brake alone would push it into his face */ CLOSEST = 3.1;
/** the smaller one of the two, but from one to the other it goes over softly while they are less than a metre apart: where the brake gives way to that room all at once, the lens takes a jolt */
const sooner = (a: number, b: number) => Math.min(a, b) - Math.max(0, 1 - Math.abs(a - b)) ** 2 / 4;
/** what a celebration needs to fit in: joint, room above it, room below it */
const BODY: [string, number, number][] = [['head', 0.27, 0.1], ['handL', 0.1, 0.1], ['handR', 0.1, 0.1], ['footL', 0, 0.1], ['footR', 0, 0.1]];
/** how fast the lens answers to a scorer; the moments at which it looks where the others will be, seconds from now, and how much each of them counts */
const FOLLOW = 22, SOON = [[0, 0.25], [0.4, 0.3], [0.8, 0.25], [1.2, 0.2]] as const, /** how far round from where the scorer looks highlight.ts has the place of the man who comes to be thanked, on the side away from the lens, radians */ BESIDE = 1.34;
/** m/s: about how fast the scorer is on his run, also when he has only just set off */
const STRIDE = 6;
/** He turns round to the man he thanks faster than a lens may: it sets off before him, so far at most, radians, or it would lose his face until he does */
const AHEAD = 0.75;
/** Where it waits for him to turn round he does not look yet. Further than that beside his eyes, radians, it stands there on purpose, and nothing draws it back to them */
const WAITS = 1.2;
/** He turns his head to whoever he shouts at or thanks. From further than SEE beside his eyes, radians, a lens has only his ear: it comes round towards them, by TURN at most, for his chest has to be seen as well */
const EYES = { SEE: 0.95, TURN: 0.6 };
/** a lens at g, brought round to a man whose chest looks to f and whose eyes are so far round from there. As long as he looks straight ahead it stays where it is. It comes past his chest, never the short way round his back */
const facing = (g: number, f: number, eyes: number) => { const d = eyes - wrapPi(g - f); return g + Math.sign(d) * Math.min(over(d, EYES.SEE), EYES.TURN, Math.abs(eyes)); };
/** radians beside his chest: once he has stopped it goes no further round him, whoever is in the way, or his face would be gone */
const SEEN = 1.1;
/** radians beside his chest: from further round than that a lens has only his back. a = where it stands, f = which way he looks */
const BEHIND = 1.6, behind = (a: number, f: number) => Math.abs(wrapPi(a - f)) > BEHIND;
/** On his run the lens goes by where he runs, and nearly always he looks there as well. Only as long as the match still has him, after a header or a fall, he may lie there the other way round, and may even let go like that: then his chest counts.
 *  Radians beside it: as soon as the way would lead past FROM the lens is held back, to MOST. Further round than TURNS, straight behind his back, both sides of him are as near: there it stays on the one it has */
const HELD = { FROM: [1.4, 1.5] as const, MOST: 1.2, TURNS: 2.2 };
/** m/s²: how he comes to rest, on his boots or sliding on the turf (highlight.ts) */
const STOPS = { BOOTS: 14, TURF: 5.7 };
/** On his knees, on the turf or in the air he turns round to nobody: there that counts at once. A man on his feet may still come round to where the lens waits for him */
const WHOLE = /^(kneeslide|belly|backflip)/;
/** whoever stands before the lens is left out of the picture. For the man he thanks it steps aside so much sooner than for the others: without him a hand would lie on that shoulder out of nowhere */
const THANKED = 2;
/** Down on the turf a leg right beside him is enough to hide his face: there whoever comes near counts sooner and more */
const TURF = /^(kneeslide|belly)/;
/** The referee does not go round him. If he is about to run past him nearer than NEAR, metres, within SOON seconds, his head comes right before that face, and the lens goes round to the front, CLEAR radians from where he brushes past, with PACE rad/s */
const PASS = { NEAR: 0.8, SOON: 2.4, CLEAR: 1, PACE: 1.1 };
/** An official slows down before his place, by EACH m/s for every metre (officials.ts): his pace tells how far he still goes. Only from FULL m/s on that is open */
const HALTS = { EACH: 1.5, FULL: 6.5 };
/** And that place may be right where the scorer has stopped. The nearer he gets to him, metres, the more it costs to stand on the side he comes from */
const COMES = { NEAR: [0.5, 0.9] as const, COST: 2.5 };
/** Whoever does not go round the scorer, a rival he runs past or an official, is followed SOON seconds ahead in steps of STEP, if he gets nearer than NEAR metres to that face */
const BRUSH = { SOON: 1.2, STEP: 0.05, NEAR: 1.4 };
/** Players go round each other, an official does not. So before the lens takes its way at all it looks whether one is going to pass the scorer nearer than NEAR metres, and from where he hides that face: BITS = looks between two MOMENTS, COST = what it costs if he hides all of it.
 *  If his way leads nearer than THROUGH metres they run right through each other, and then there may be no side at all from which that face stays free. One who hides more than LEAVES of it even on the best way there is is not in this shot, from its first picture to its last */
const MEETS = { NEAR: 1.2, BITS: 6, COST: 3.5, THROUGH: 0.5, LEAVES: 0.6 };
/** rad/s: nothing turns the picture faster than that round a man, neither he nor the edge of the ground */
const SWING = 1.4;
/** A scorer who stands there for the man behind him, and only then sets off home, turns round far faster than that. LOST = what a second costs until the lens has caught up with his face */
const LOST = 4, /** the same for a lens at a while he still stands there, home = which way he is going to run */ lost = (a: number, home: number) => (LOST * over(wrapPi(a - home), SEEN)) / SWING;
/** metres from the middle of the picture to its top where the scorer is: neither a leap nor a friend makes him smaller than that. A narrow window opens further by itself, widen() */
const HALF = 2.25, /** metres from his middle to his fingers, in the first picture: where his arms really are in it depends on the screen */ ARMS = 0.95, /** metres above the grass: no lower does it look for the face of a man who lies there. The big word is at the bottom of this picture */ LIES = 0.75;
/** How the lens goes with a scorer, from his run to where he stops: radians beside his face, metres above the grass, how far away (1 = from the soles to the raised hands he just fits in), and its opening */
interface Way { side: [number, number]; high: [number, number]; far: [number, number]; fov: number }
/** From his run to his face the lens comes round like a spring of so many rad/s */
const ROUND = 2.3;
/** What it may change about a way when somebody would stand in the picture: radians further round to the end of it, or a wider lens that comes so much nearer that he is behind it and the scorer is as large as ever. No wider than WIDEST, degrees, and no further beside his face than BROAD, radians */
const SHIFTS = [0, -0.25, 0.25, -0.5, 0.5, -0.75, 0.75], NEARER = [1, 0.78, 0.6], WIDEST = 42, BROAD = 0.95;
/** What it costs if somebody is large in the foreground, or between the lens and him, all the time: a third of a second of it is worth another side or a nearer lens. ABOUT = metres from the scorer: whoever is further away is never in the way. TRAILS = seconds: so far orbit() is behind the way it is sent */
const CROWD = 6, ABOUT = 12, TRAILS = 1 / 3;
/** Who is so near to the scorer, metres, that an arm or a head of his may come before that face, how much that costs (more than anybody in the foreground: Actors.sight leaves those out anyway), and at which moments it is looked for: seconds from now, and how much each of them counts. So close together that nobody on the run gets past between two of them.
 *  PAST = metres: whoever comes that near by the last of them counts already, from however far. ARMS = metres: by so much more the arms of somebody on the run reach out */
const VEIL = { NEAR: 2.4, PAST: 1.3, ARMS: 0.12, COST: 3.5, SOON: [[0, 1], [0.12, 0.9], [0.25, 0.8], [0.37, 0.65], [0.5, 0.5]] as const };
/** A rival on the run stretches a hand before that face while he himself is still beside the strip that Actors.sight clears. FRONT = metres before the scorer from which on that one leaves people out, the same here; AWAY = metres from the skin of a joint to the look at that face: nearer than that he is left out as well, and he is not back before he is BACK metres clear of it, or a swinging arm would make him flicker */
const REACHES = { FRONT: 0.7, AWAY: 0.08, BACK: 0.3 };
/** The man he thanks gets to his place through between the two of them (crosses). WIDE, GROWS = metres beside the look to the scorer within which Actors.sight leaves people out, and how much that grows with every metre from the lens. SPARE = radians: so much clear of that the lens stays, MOST = and for him it goes no further beside that face than this */
const CROSS = { WIDE: 0.75, GROWS: 0.05, SPARE: 0.08, MOST: 0.35 };
/** a joint of somebody near the scorer, seen from his eyes: where it is, how it moves past him on the ground, and how thick he is there */
interface Limb { x: number; y: number; z: number; vx: number; vz: number; r: number }
/** Every kind of goal has a hand of its own, and the next one of the same kind is told in another way */
const WAYS: Record<Tone, readonly Way[]> = {
  // wide, close and low: round to his face, or back and up while all of them fall upon him
  late: [{ side: [1.15, 0.25], high: [0.55, 0.65], far: [1.05, 0.96], fov: 42 }, { side: [0.3, 0.7], high: [0.6, 1.9], far: [1, 1.3], fov: 38 }],
  // from afar through a long lens: a man alone on a large pitch, and slowly closer
  far: [{ side: [0.95, 0.5], high: [2.2, 1.3], far: [1.3, 1], fov: 23 }, { side: [0.15, 0.55], high: [1.5, 1.1], far: [1.45, 1.02], fov: 24 }],
  // beside him until he stops, and only then in front of him
  level: [{ side: [1.1, 0.35], high: [0.95, 0.8], far: [1.15, 1], fov: 34 }, { side: [0.7, 0.2], high: [0.6, 1.25], far: [1.2, 0.98], fov: 30 }],
  // no triumph: it goes along at his shoulder and lets him go
  behind: [{ side: [1.1, 0.85], high: [1.45, 1.35], far: [1.12, 1.2], fov: 29 }, { side: [0.65, 1.05], high: [1.15, 1.6], far: [1.05, 1.3], fov: 31 }],
  // for two: it slides over until they stand side by side
  pair: [{ side: [0.95, 0.25], high: [1.3, 1.2], far: [1.15, 1.02], fov: 31 }, { side: [0.4, 0.15], high: [2, 1.35], far: [1.35, 1.05], fov: 29 }, { side: [0.75, 0.3], high: [0.65, 0.95], far: [1.05, 1.02], fov: 36 }],
  plain: [{ side: [0.5, 0.75], high: [0.88, 1], far: [1.25, 1.02], fov: 33 }, { side: [1, 0.35], high: [1.4, 1.05], far: [1.15, 1], fov: 31 }, { side: [0.2, 0.55], high: [0.6, 0.75], far: [1.2, 1], fov: 37 }],
};

// ------------------------------------------------------------------ the ball in the net
// All of this is seen from the goal line: x metres into the goal, y up, z across
/** the lit boards, as stadium.ts puts them up: behind the goal, beside it, along the touchline, and how high they are. White in front of them nobody finds the ball */
const LED = { back: 6.8, beside: 6.2, side: F.HZ + 5.2, top: 1 };
/** the seconds in which the lens comes closer, and how much of the match goes by in one of them if nobody has said how this goal is paced (GoalBeat) */
const GLIDE = 1.5, SLOW = 0.3;
/** what a body hides: joint, metres around it */
const FLESH: [string, number][] = [['head', 0.17], ['chest', 0.26], ['hips', 0.24], ['foreL', 0.12], ['foreR', 0.12], ['handL', 0.1], ['handR', 0.1], ['shinL', 0.16], ['shinR', 0.16], ['footL', 0.12], ['footR', 0.12]], HIPS = 2;
/** The same joints of somebody who just stands there, and the eyes: metres to his left, above the grass, in front of him. What is chosen for good goes by him and not by the bones in the picture: an arm that swings is somewhere else one step of the match later, and which step the first picture shows depends on the screen */
const UPRIGHT: readonly [number, number, number][] = [[0, 1.66, 0.05], [0, 1.28, 0], [0, 0.98, 0], [0.3, 1.2, 0.05], [-0.3, 1.2, 0.05], [0.34, 1, 0.12], [-0.34, 1, 0.12], [0.1, 0.5, 0], [-0.1, 0.5, 0], [0.1, 0.08, 0], [-0.1, 0.08, 0]], EYE: readonly [number, number, number] = [0, 1.68, 0.17];
/** somebody near the goal, joint by joint, and where he is going; stops = the seconds after which he has come to a halt */
interface Man { id: number; x: number; z: number; vx: number; vz: number; stops: number; at: P3[] }
/** m/s²: so everybody comes to a halt once the ball is in. And how many seconds of his pace now a man has gone on after t of them */
const HALT = 11, goes = (m: Man, t: number) => (t < m.stops ? t - (t * t) / (2 * m.stops) : m.stops / 2);
/** the lens glides from a to b, closer to N, where the ball ends up. yaw, pitch = how far beside the ball it looks, to have the beaten man in the picture as well; tan = its opening; air = he flies beside the ball, and the picture is his as well (AIR); out = the net throws the ball out again while the lens is still there, and all of that has its place in the picture; pans = where it looks from the usual place, sideways and up */
interface Seat { a: P3; b: P3; N: P3; yaw: number; pitch: number; tan: number; air?: boolean; out?: boolean; pans?: [Pan, Pan] }
/** A look along one axis, radians: it stays where it is, or it goes over from one place to the other, once, beginning `at` real seconds after the line */
interface Pan { from: number; to: number; at: number; lasts: number }
const along = (q: Pan, t: number) => lerp(q.from, q.to, smooth(q.at, q.at + q.lasts, t));
/** Room for both the keeper and the ball on a portrait screen. */
const netDistance = (aspect: number, returns: boolean) => clamp(Math.sqrt(1.2 / aspect), 1, returns ? 1.32 : 1.18);
/** KEEP = how far out the ball may be on its way, as a share of the half picture: a little less than where the lens would have to go after it (AIR.FREE). LASTS = the least real seconds to go over in, PACE = no more rad/s than that on average */
const PAN = { KEEP: 0.7, LASTS: 0.4, PACE: 0.6 };
/** The calmest look at all that the ball is going to do: up, down, into the net and out again. To have it in the picture at the time when[i] the look has to be between lo[i] and hi[i]. If one look does for all of that it is that one, as near to `want` as possible, and nothing turns at all.
 *  If not, there is one that does from the beginning and one that does to the end. While either will do so does everything between them: that is when it goes over, and it never comes back. A ball that is out of reach only for a moment in the middle is no reason to go anywhere */
function pan(lo: number[], hi: number[], when: number[], want: number): Pan {
  const n = lo.length, stay = (x: number): Pan => ({ from: x, to: x, at: 0, lasts: 1 }), reach = (i: number, step: number) => { let a = -Infinity, b = Infinity, k = 0; for (; k < n && Math.max(a, lo[i]) <= Math.min(b, hi[i]); k++, i += step) { a = Math.max(a, lo[i]); b = Math.min(b, hi[i]); } return { a, b, k }; };
  const A = reach(0, 1), Z = reach(n - 1, -1), last = A.k - 1, first = n - Z.k; if (A.k === n) return stay(clamp(want, A.a, A.b)); if (first > last + 1) return stay((Math.max(...lo) + Math.min(...hi)) / 2);
  const up = A.b < Z.a, from = up ? A.b : A.a, to = up ? Z.a : Z.b, lasts = Math.max(PAN.LASTS, Math.abs(to - from) / PAN.PACE, when[last] - when[first]); return { from, to, at: (when[first] + when[last] - lasts) / 2, lasts };
}
const between = (a: P3, b: P3, k: number): P3 => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) }), apart = (a: P3, b: P3) => hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** seconds of the match from one step of flight() to the next */
const TICK = 0.05;
/** steps of the way of the ball that are looked at, at least and at most: 0.4 to 0.8 s of the match */
const STEPS = [8, 16] as const;
/** Where the ball is going to be, every TICK, so many steps ahead: a copy of it in the half steps of Sim.moveBall, `each` = so many of them from one place to the next. Below 0 = the net has thrown it back out onto the pitch. After `until` seconds the lens is gone, and it stays where it is */
function flight(S: Sim, s: number, steps: number, until: number, each = 6): P3[] {
  const q = S.ghost(true), L: P3[] = []; for (let i = 0; i <= steps * 6; i++) { if (i % each === 0) L.push({ x: clamp(s * q.x - F.HX, -F.HX, LED.beside - 0.3), y: q.y, z: q.z }); if (i * BIT < until) onward(S, q); } return L;
}
/** what the ball has behind it, from 0 = grass to 1 = the lit boards; the dark stand over them is nearly as good as the grass, only not as calm. It has to be clear of their edge by its own width */
const backdrop = (e: P3, b: P3) => { const dx = b.x - e.x, dz = b.z - e.z, beside = (LED.beside - e.x) / dx, k = Math.min(dx < 0.05 ? Infinity /* it has come out so far that the look goes along the line */ : Math.abs(e.z + dz * beside) > 7.3 ? beside : (LED.back - e.x) / dx, dz ? (Math.sign(dz) * LED.side - e.z) / dz : Infinity), y = lerp(e.y, b.y, k); return Math.max(y > 0 ? 0.07 : 0, 1 - smooth(0.08, 0.26, Math.max(-y, y - LED.top) / k)); };
/** how far inside posts and bar the lens sees it. In front of the line there is nothing of that in the way any more */
const inMouth = (e: P3, b: P3) => { if (b.x < F.POST) return F.GW; const k = -e.x / (b.x - e.x); return Math.min(F.GW - Math.abs(lerp(e.z, b.z, k)), F.GH - lerp(e.y, b.y, k)) - F.POST; };
/** how much of it somebody hides t seconds from now, 0..1 */
function hidden(e: P3, b: P3, men: Man[], t: number) {
  const dx = b.x - e.x, dy = b.y - e.y, dz = b.z - e.z, l = hypot(dx, dy, dz), w = hypot(dx, dz); let h = 0;
  for (const m of men) {
    const on = goes(m, t), ox = m.vx * on - e.x, oz = m.vz * on - e.z; if (Math.abs((m.x + ox) * dz - (m.z + oz) * dx) > 1.6 * w) continue;
    for (let i = 0; i < FLESH.length; i++) { const p = m.at[i], r = FLESH[i][1], x = p.x + ox, y = p.y - e.y, z = p.z + oz, a = (x * dx + y * dy + z * dz) / l; if (a > 0.3 && a < l - 0.1) h = Math.max(h, 1 - smooth(r, r + 0.2, Math.sqrt(Math.max(0, x * x + y * y + z * z - a * a)))); }
  }
  return h;
}
/** The picture around N as seen from M: `fit` opens it until a point is in with so much room around it, metres. box = how far that is to both sides, down and up, radians, and a lens that moves has one box for all of its places; y0 = which way N is */
function around(M: P3, N: P3, box = [0, 0, 0, 0]) {
  const look = (p: P3) => [Math.atan2(p.x - M.x, p.z - M.z), Math.atan2(p.y - M.y, hypot(p.x - M.x, p.z - M.z))], [y0, p0] = look(N);
  return { y0, box, fit: (p: P3, room: number) => { const [y, q] = look(p), w = room / hypot(p.x - M.x, p.y - M.y, p.z - M.z), dy = wrapPi(y - y0), dp = q - p0; box[0] = Math.min(box[0], dy - w); box[1] = Math.max(box[1], dy + w); box[2] = Math.min(box[2], dp - w); box[3] = Math.max(box[3], dp + w); } };
}

/** Joints of FLESH: head, chest and gloves, and from LEGS on his legs. SPACE = the room each of them needs in the picture, metres: his crown, his fingers and his toes are beyond the joint */
const HEAD = 0, CHEST = 1, GLOVES = [5, 6], LEGS = 7, SPACE = [0.3, 0.22, 0.2, 0.16, 0.16, 0.24, 0.24, 0.16, 0.16, 0.22, 0.22];
/** the saves in which he flies */
const LEAPS = new Set<SaveKind>(['low', 'mid', 'top', 'tip']);
/** A keeper in full flight and the ball that goes in past his glove are one picture, from the first moment until he is down on the turf and the ball is in the net. It is composed once, for all of that: the lens comes a little closer, and it looks after neither of them.
 *  SEEN = every so many steps of flight() and fall() he has to be in it, OPEN = those in which nothing may be in front of him. TURNS, FAR, HIGH = the places that are tried: radians beside the straight look into the goal, metres from the ball, metres up, and beyond UP metres that grows with the distance: the boards behind the ball are passed at the same angle. All of them are in front of him, for only from there his whole length is seen: SQUARE = how square to it at least, FRONT = how far his chest has to look to the lens.
 *  FROM = first from close up. Only if nothing is found there, for a narrow window, from further back through a longer lens. PX = the least the ball may measure, pixels, MOST = whatever costs more than that is no better picture than the usual one. TAN = no narrower than that.
 *  GO = how far the lens comes closer, as a share of its way to the ball: from far away less, it is as many metres all the same. BIG = what it costs if he is small: at most, and the shares of the picture from which on it gets cheaper and is nothing any more.
 *  OUT = he is caught LINE metres or more off his line. The ball is far behind him, and a lens that came closer as fast as ever would have to open for him alone. The usual picture loses him, so this one may cost more; there are places between the others (MORE), and from ABOVE metres up on the lens only stays NEAR metres (`trip` in seat) clear of the others: they are below its picture.
 *  LEAN = he lies in the air when his head is no higher above his hips than this share of the way between them; DOWN = seconds on the turf after which the flight is over. LIES = how high his joints are at most when he lies on his side, metres; THIN = the share of his pace he loses in a second in the air, DRY, WET = how hard the turf brakes him, m/s2 (`flight` and `drag` in keeper.ts).
 *  BALL = what the first EARLY steps of the ball may cost from there (`trip` in seat), WORSE = or so much more than from the best place without him.
 *  FREE = should the ball do what nobody could foresee: how far out it may be, as a share of the half picture, before the lens goes after it, and how much further it ever gets, as a share of that */
const AIR = {
  SEEN: 2, OPEN: [0, 1, 2], TURNS: [0, 0.08, -0.08, 0.18, -0.18, 0.34, -0.34, 0.55, -0.55], HIGH: [0.6, 1, 1.5, 2.2, 3, 3.9, 4.8], UP: 10.8, SQUARE: 0.55, FRONT: 0.1, TAN: Math.tan(13 * DEG),
  FROM: [{ FAR: [6.4, 7.6, 9, 10.8], PX: 34, MOST: 1.1, GO: 0.1, BIG: [0.3, 0.25, 0.5] }, { FAR: [10.8, 13, 15.6], PX: 27, MOST: 1.5, GO: 0.05, BIG: [0.6, 0, 0.4] }],
  OUT: { LINE: 3, MORE: [0.26, -0.26, 0.44, -0.44], ABOVE: 3.4, NEAR: 1, FROM: [{ FAR: [9, 10.8, 12.4, 14, 15.6], PX: 27, MOST: 2.4, GO: 0.05, BIG: [0.9, 0, 0.4] }] },
  LEAN: 0.8, DOWN: 0.25, LIES: 0.25, THIN: 1.2, DRY: 19, WET: 11, BALL: 0.2, WORSE: 0.04, FREE: [0.75, 0.15],
};
/** Where his joints are going to be, in the steps of flight(), when he is `t` seconds into that save. He flies on as he is, from the moment his hands were there he drops ever faster and rolls out to his full length, and once he is down the grass brakes him */
function fall(him: Man, t: number, { hit, land }: Save, wet: number, steps: number): P3[][] {
  const v = hypot(him.vx, him.vz), before = Math.max(0, hit - t), flies = Math.max(0, land - Math.max(t, hit)), left = Math.exp(-AIR.THIN * flies) /* of his pace when he comes down */, grass = lerp(AIR.DRY, AIR.WET, wet), hips = him.at[HIPS], up = (at: number) => Math.max(1e-3, 1 - clamp((at - hit) / (land - hit || 1), 0, 1) ** 2);
  return Array.from({ length: steps }, (_, j) => {
    const T = j * TICK, slides = clamp(T - before - flies, 0, (v * left) / grass), on = Math.min(T, before) + (1 - Math.exp(-AIR.THIN * clamp(T - before, 0, flies))) / AIR.THIN + left * slides - (grass * slides * slides) / (2 * v || 1) /* seconds of his pace now */, high = up(t + T) / up(t);
    return him.at.map((p) => { const flat = hypot(p.x - hips.x, p.z - hips.z), way = on + ((1 - high) * (hypot(flat, Math.max(0, p.y - hips.y)) - flat)) / (v || 1) /* what is above his hips now is ahead of them when he lies */; return { x: p.x + him.vx * way, y: lerp(Math.min(p.y, AIR.LIES), p.y, high), z: p.z + him.vz * way }; });
  });
}
/** So many steps of flight() are the ball on its way into the net, if nobody has said how this goal is paced: they count most */
const EARLY = 5;
/** What a second on the screen counts in which the ball is not to be seen, and later on. FIRST = real seconds: by then it has met the net at the latest, and that is what everybody wants to see */
const WORTH = { FIRST: 0.8, THEN: 0.96, LATE: 0.6 };
/** The usual places: beside the straight look into the goal, radians, metres from the ball, metres up. If the way of the ball costs SHUT or more from the best of them, somebody stands in it, or a post: then the lens also goes further round to either side, straight in front of it or above their heads */
const PLACES = { TURNS: [0.28, 0.52, 0.76, 1], FAR: [6.4, 7.6, 9], HIGH: [0.6, 1, 1.5, 2.2, 3, 3.9, 4.8] }, CROWDED = { SHUT: 0.45, TURNS: [0.12, 1.14], HIGH: [1, 2.2, 3.9], ABOVE: [5.7, 6.7] };
/** metres: a ball that comes out does not come nearer to the lens than that, from the second one on it costs nothing */
const SPARE = [1.8, 3] as const;
/** what seat() knows of this goal already: the way of the ball and where it ends up, how far the lens has got by each of its steps, 0..1, and how many of them are the first ones, everybody near the goal, the window, how far a box opens the lens, and what the way of the ball, or its first steps, costs from a place, asked up to `most`, near = metres from the lens within which nobody may be */
interface Goal { way: P3[]; N: P3; on: number[]; early: number; men: Man[]; aspect: number; most: number; opening: (box: number[]) => number; trip: (a: P3, b: P3, cost: number, most: number, steps?: number, near?: number) => number }
/** The best place from which his flight is seen from the side or from the front, with ball, head, gloves and trunk in one picture until he is down, and nothing before them. falls = his joints step by step, fall(), front = which way his chest looks, limit = what the first steps of the ball may cost. null = there is none */
function soar({ way, N, on, early, men, aspect, most, opening, trip }: Goal, him: Man, falls: P3[][], front: P3, limit: number): Seat | null {
  const others = men.filter((m) => m !== him), body: Man = { ...him, stops: Infinity /* he is in the air */, at: him.at.map((p, i) => (i === HEAD ? { x: 1e3, y: 0, z: 0 } /* it does not hide itself */ : p)) };
  const hips = him.at[HIPS], chest = him.at[CHEST], hand = apart(him.at[GLOVES[0]], hips) > apart(him.at[GLOVES[1]], hips) ? GLOVES[0] : GLOVES[1], glove = him.at[hand], long = apart(glove, hips), ax = (glove.x - hips.x) / long, ay = (glove.y - hips.y) / long, az = (glove.z - hips.z) / long;
  const returns = way.some((q) => q.x < 0);
  const back = netDistance(aspect, returns), arc = Math.sign(N.z - him.z) || 1 /* its look turns the way both of them go, never there and back */, { OUT } = AIR, out = him.x < -OUT.LINE, turns = out ? [...AIR.TURNS, ...OUT.MORE] : AIR.TURNS;
  for (const { FAR, PX, MOST, GO, BIG: [small, from, to] } of out ? OUT.FROM : AIR.FROM) { let best: Seat | null = null, least = MOST; for (const turn of turns) for (const far of FAR) for (const h of AIR.HIGH) {
    const R = far * back, high = h * Math.max(1, R / AIR.UP), lens = (k: number, g: number): P3 => ({ x: N.x - Math.cos(g) * R * k, y: Math.max(0.5, lerp(N.y, high, k)), z: N.z + Math.sin(g) * R * k }), a = lens(1.02 + GO, turn + (0.01 + 0.4 * GO) * arc), b = lens(1.02 - GO, turn + (0.01 - 0.4 * GO) * arc), near = out && b.y > OUT.ABOVE ? OUT.NEAR : undefined; if (b.x > -1.4) continue;
    // his whole length and not the soles of his boots or the top of his head, and his chest rather than his back
    const vx = a.x - chest.x, vy = a.y - chest.y, vz = a.z - chest.z, d = hypot(vx, vy, vz), broad = hypot(ay * vz - az * vy, az * vx - ax * vz, ax * vy - ay * vx) / d, faces = (front.x * vx + front.y * vy + front.z * vz) / d; if (broad < AIR.SQUARE || faces < AIR.FRONT) continue;
    // Keep a dive broadside, but let the depth of the net read as
    // well. A little height works when the post blocks a side view.
    const depth = hypot(Math.sin(turn), (high - N.y) / R);
    const square = returns ? 0.38 * (1 - smooth(0.2, 0.55, depth)) : 0;
    let cost = 0.1 * Math.abs(turn) + square + 0.012 * h + 0.6 * (1 - smooth(0.6, 0.92, broad)) + 0.5 * (1 - smooth(-0.25, 0.35, faces)); if (cost >= least || trip(a, b, 0, limit, early, near) >= limit) continue;
    // ball, head, arms and trunk have to fit in from the first picture until he is down, at every step from where the lens is by then; his legs if there is room for them
    const box = [0, 0, 0, 0], eyes = on.map((k) => between(a, b, k)), views = eyes.map((e) => around(e, N, box)), put = (from: number, to: number) => { for (let j = 0; j < way.length; j += AIR.SEEN) for (let i = from; i < to; i++) views[j].fit(falls[j][i], SPACE[i]); };
    way.forEach((q, j) => views[j].fit(q, 0.3)); put(0, LEGS); if (opening(box) > most) continue; let B = box.slice(); put(LEGS, FLESH.length); if (opening(box) <= most) B = box; else cost += 0.3;
    const M = eyes[2], { y0 } = views[2]; /* while he is still in the air */
    const yaw = (B[0] + B[1]) / 2, tan = clamp(opening(B), AIR.TAN, most), px = (F.BALL * 1080 * Math.max(1, 1 / aspect)) / (tan * Math.max(apart(M, N), apart(a, way[0]))); if (Math.sin(y0 + yaw) < 0.6 || px < PX) continue;
    cost += small * (1 - smooth(from, to, (long * broad) / (2 * d * tan * Math.min(1, aspect)) /* how much of the picture he fills */)) + 0.02 * Math.max(0, 46 - px);
    for (const m of others) if (hypot(m.x - M.x, m.z - M.z) < R * 0.7 && Math.abs(wrapPi(Math.atan2(m.x - M.x, m.z - M.z) - y0 - yaw)) < Math.atan(tan * aspect) + 0.1) cost += 0.15; if (cost >= least) continue;
    // nobody and no post in front of him, and as little as possible of his own arms and legs in front of his head
    let open = true; for (const j of AIR.OPEN) {
      const e = eyes[j], t = j * TICK; cost += 0.2 * hidden(e, falls[j][HEAD], [body], t);
      for (const i of [HEAD, CHEST, hand]) { const p = falls[j][i], shut = Math.max(hidden(e, p, others, t), p.x > 0 ? 1 - smooth(0.02, 0.2, inMouth(e, p)) : 0); cost += 0.3 * shut; if (shut > 0.5) open = false; }
    }
    if (!open || cost >= least) continue; const room = least - cost, sum = trip(a, b, 0, room, way.length, near); if (sum >= room) continue;
    least = cost + sum; best = { a, b, N, yaw, pitch: (B[2] + B[3]) / 2, tan, air: true, out: returns };
  } if (best) return best; }
  return null;
}

/** Arrows are meant for the picture. Behind a free kick or a corner they turn with the lens. When the match camera takes over, a direction that is still being held keeps the meaning it had, until it is changed or let go */
export class Grip {
  private x = 0; private z = 0; private h = 0;
  turn(I: { mx: number; mz: number }, relative: boolean, heading: number) {
    const m = hypot(I.mx, I.mz), x = m > 0.2 ? I.mx / m : 0, z = m > 0.2 ? I.mz / m : 0; if (relative) { this.x = x; this.z = z; this.h = heading; } else if (x * this.x + z * this.z < 0.85) this.x = this.z = 0;
    if (!m || (!relative && !this.x && !this.z)) return; const s = Math.sin(this.h), c = Math.cos(this.h), f = -I.mz, r = I.mx; I.mx = s * f - c * r; I.mz = c * f + s * r;
  }
}

/** The panorama among the match cameras: its place in `zoom`, the seconds of the way there from the others and back, how hard it may shake at the most, for both touchlines stay in the picture, and the opening of the others as a tangent */
const PANORAMA = 3, OVER = 0.8, CALM = 0.35, USUAL = Math.tan((FOV * DEG) / 2);
/** A free kick shot at goal is followed by the lens behind it. It goes ON metres forward and up to UP, from where the keeper's legs are seen over the heads of the wall, and sets off as softly as it gets there, PACE in 1/s */
const CHASE = {
  ON: 3.6, UP: 5.8, PACE: 4.5,
  /** it looks at the middle of the goal, MID metres high, and PULL of the way from there to the ball */ MID: 1.2, PULL: 0.4,
  /** at the goal the picture is that high to either side of its middle, m, from wherever the kick was taken; but both posts and the ball stay within EDGE of it, and it is never wider than before the kick */ HALF: 6, EDGE: 0.86,
  /** Off the wall, a glove or the post it may be anybody's ball again: between these shares of the length of the kick, measured from the goal, the wide picture comes back. The wall always stands beyond them */ NEAR: 0.3, FAR: 0.5,
  /** once the ball is out the look goes along with it for so many metres freely and for as many again ever less */ LET: 1.5,
};
/** metres the lens behind a free kick has gone on t seconds after the strike, and how near the ball may come to it before the match camera takes over */
const glide = (t: number) => smooth(0, 1.6, t) * 2, TIGHT = 5;
/** Off the wall, a glove or a shin a shot may come back right past that lens. If it only stood there and waited until the ball is at the edge of the picture, all of the turn would fall into the last moment before the match camera takes over. So it looks ahead: it begins to turn in time, and it gives way */
const YIELD = {
  /** seconds it looks ahead, and seconds after the strike by which the match camera is there at the latest, behindHold in app.ts */ SOON: 0.8, STAYS: 1.5,
  /** it gives way to a ball that is going to pass nearer than that, metres, all of the way from the first number on: BACK metres, with RISE of each of them up as well, PACE in 1/s. Together with what chase() takes back at the same time the lens never goes faster than TOP, m/s */ PAST: [7, 11] as const, BACK: 2.5, RISE: 0.3, PACE: 4, TOP: 9,
  /** rad/s: as soon as the look would have to turn that fast to be there in time it sets off, and it turns no faster than MOST unless the ball would leave the picture. SWAY = how softly it gets into that turn and out of it, 1/s */ TURN: 0.5, MOST: 1.3, SWAY: 14,
  /** how far out the ball may be before nothing else counts, as a share of the half picture, and how much further it ever gets */ EDGE: 0.9, GIVE: 0.05,
};

/** all cameras: broadcast, set piece, celebration, replay */
export class Director {
  mode: Shot = 'title'; t = 0; private follow = new Follow(); private P = V3(0, 20, 60); private L = V3(); private fov = 30; private trauma = 0; private punch = 0; private push = 0; private snap = true; private ease = 0;
  /** what is really on the screen: lens, the point it looks at, its angle, and how fast the first two move */ private E = V3(0, 20, 60); private G = V3(); private fovE = 30; private vE = V3(); private vG = V3(); private still = true;
  /** the camera we come from: where it was, how it moved, where it had the ball */ private e0 = V3(); private g0 = V3(); private ve = V3(); private vg = V3(); private fov0 = 30; private b0 = V3(); private stand = false;
  heroId = 0; heroSide = 1; goalX = F.HX; gz = 0; /** the angle that is being shown again, and which of its frames */ take: Take | null = null; frame = 0; /** where a scene before or after the match has its lens right now, the 'parade' shot */ eye: Eye | null = null; /** how high the man in the 'hero' shot is going to reach */ top = 0; private hi = 2; private open = 1;
  /** the official in the 'ref' shot, how far away, how high the raised hand reaches; the line, the man and the depth of the 'law' shot */
  refId = 22; refR = 3.3; refUp = 0; refA = 0.45; /** the offender in the 'foul' shot, heroId is his victim */ byId = 0; lawX = 0; lawZ = 0; lawS = 1; lawD = 1;
  /** whose eyes fill the frame, and which cheek is turned to the lens */ faceId = 0; faceSide = 1; /** 0..1: a man alone in front of the keeper */ chance = 0;
  /** the side of a man from which the far stand is behind him, the one with the sheets and the benches */
  sideOf(f: number, o: number) { return Math.cos(f + o) > Math.cos(f - o) ? 1 : -1; }
  /** 1 = leave room for a trophy above the captain's head */
  tall = 0;
  /** match camera distance: 0 close, 1 medium, 2 wide. 3 = the panorama, a camera of its own: only open play is seen through it, every other shot is the same as ever */
  zoom = 1; private hall = new Panorama(); /** it is on */ private pano = false; setDir = 1; blendTime = 0.9; private n = 0; /** seconds since a set piece was taken */ private free = 0;
  constructor(private w: World, private A: Actors) {}
  cut(m: Shot) { this.mode = m; this.t = 0; this.snap = this.still = true; this.ease = this.free = 0; this.settle(); if (m !== 'net') this.beat = null; }
  /** smooth move from what is on the screen into the new camera */
  to(m: Shot, time = 0.9) {
    if (m === this.mode) return; const y = this.leave();
    if (m === 'play') { time = Math.max(time, Math.abs(wrapPi(Math.PI - y)) / 1.7); this.snap = true; } /* the match camera is in its place at once, only the way there is soft; from the far side it is half a turn, that takes a little longer */ this.mode = m; this.t = 0; this.blendTime = this.ease = time;
  }
  /** what is on the screen now is where the next swing() begins. Returns which way the lens looks */
  private leave() { const [y, p] = this.look(this.E, this.G); this.stand = this.mode === 'corner' && this.E.z > 40; this.e0.copy(this.E); this.g0.copy(this.G); this.ve.copy(this.vE); this.vg.copy(this.vG); this.fov0 = this.fovE; this.b0.set(...sees(this.E, y, p, this.tan(this.fov0), this.w.cam.aspect, this.A.ball)); return y; }
  /** Is the match seen through the panorama? The two match cameras know nothing of each other: whichever takes over is in its place at once, and when that happens in open play the way there is soft */
  private pick() {
    const on = this.mode === 'play' && this.zoom === PANORAMA; if (on === this.pano) return; this.pano = on; if (this.mode !== 'play' && this.mode !== 'end') return;
    if (this.mode === 'play' && !this.snap) { this.leave(); this.blendTime = this.ease = OVER; } this.snap = true;
  }
  /** how much nearer the lens on the screen makes everything look than it is: the panorama stands far away behind a long one. 1 = one of the others */
  get nearer() { return this.pano ? Math.min(1, Math.tan((this.fovE * DEG) / 2) / USUAL) : 1; }
  shake(a: number) { this.trauma = Math.min(1, this.trauma + a); }
  kick(a: number) { this.punch = Math.max(this.punch, a); }
  /** yaw of the lens on the ground, for camera relative controls. A lens that gives way to the ball does not turn the arrows with it: they go by the place it has given up, yields() */
  get relative() { return this.mode === 'behind' || this.mode === 'corner'; }
  heading() { return Math.atan2(this.L.x - this.P.x, this.L.z - this.P.z) - (this.mode === 'behind' ? this.slant : 0); }
  /** on the way from one camera to another */
  get swinging() { return this.ease > 0; }
  private look(e: P3, g: P3) { return [Math.atan2(g.x - e.x, g.z - e.z), Math.atan2(g.y - e.y, hypot(g.x - e.x, g.z - e.z))]; }
  private tan(fov: number) { return Math.tan((fov * widen(this.w.cam.aspect) * DEG) / 2); }

  /** From one camera to another around the ball. Where it is in the picture, how far away it is and from which side it is seen go over softly, and the lens is wherever that takes it: so the ball stays in the picture all the way, whatever happens to it in the meantime. The old camera still follows it, and still moves the way it did */
  private swing(dt: number) {
    const { E, G, P, L, e0, g0, b0 } = this, b = this.A.ball, A = this.w.cam.aspect, T = this.blendTime; this.ease -= dt; const s = T - Math.max(0, this.ease), u = smooth(0, T, s), k = 0.3 * (1 - Math.exp(-s / 0.3)); E.copy(e0).addScaledVector(this.ve, k); G.copy(g0).addScaledVector(this.vg, k);
    const [y0, p0] = this.look(E, G), [y1, p1] = this.look(P, L), t0 = this.tan(this.fov0), t1 = this.tan(this.fov), r0 = E.distanceTo(G), [x1, h1, d1] = sees(P, y1, p1, t1, A, b); let [x0, h0, d0] = sees(E, y0, p0, t0, A, b);
    // it may fly past the old lens: that one steps back in time and does not let it out at the side either
    const lo = clamp(b0.z - 2, 1, 5), d = d0 > lo + 2 ? d0 : lo + 2 * Math.exp((d0 - lo) / 2 - 1), q = Math.max(d0, 0.2) / d, keep = (n: number, m: number) => { m = Math.abs(m); const a = m > 0.74 ? lerp(m, 0.74, smooth(0, 0.35, s)) : Math.max(0.55, m); return soft(n, a, clamp(0.92 - a, 0.02, 0.1)); }; x0 = keep(x0 * q, b0.x); h0 = keep(h0 * q, b0.y); d0 = d;
    const y = y0 + wrapPi(y1 - y0) * u, t = lerp(t0, t1, u), D = Math.pow(d0, 1 - u) * Math.pow(Math.max(d1, 0.2), u), H = lerp(h0, h1, u) * t, low = b.y - Math.min(1.9, e0.y); let p = lerp(p0, p1, u); if (D * (Math.sin(p) + H * Math.cos(p)) > low) p = Math.asin(clamp(low / D / hypot(1, H), -1, 1)) - Math.atan(H); // never down into the grass: rather look up or down at the ball from there
    const sy = Math.sin(y), cy = Math.cos(y), sp = Math.sin(p), cp = Math.cos(p), R = lerp(r0, P.distanceTo(L), u), X = lerp(x0, x1, u) * t * A * D, Y = H * D; E.set(b.x - sy * cp * D + cy * X + sy * sp * Y, b.y - sp * D - cp * Y, b.z - cy * cp * D - sy * X + cy * sp * Y); G.set(E.x + sy * cp * R, E.y + sp * R, E.z + cy * cp * R); this.fovE = (2 * Math.atan(t)) / DEG / widen(A); return u;
  }
  /** a camera beside a set piece turns with the ball when it is about to leave the picture; free = how far from the middle it may be, never less than where it lay, give = how much further it ever gets */
  private pan(live: boolean, free = 0.6, b: P3 = this.A.ball, give = 0.1) {
    const { P, L } = this, t = this.tan(this.fov), A = this.w.cam.aspect, [y, p] = this.look(P, L), [x, h] = sees(P, y, p, t, A, b); if (!live) { this.lay = [Math.min(0.8, Math.abs(x)), Math.min(0.8, Math.abs(h))]; return; }
    // the one look that has the ball at X, Y of the picture
    const X = soft(x, Math.max(free, this.lay[0]), give) * t * A, Y = soft(h, Math.max(free, this.lay[1]), give) * t, [by, bp] = this.look(P, b), q = Math.asin(clamp((Math.sin(bp) * hypot(1, X, Y)) / hypot(1, Y), -1, 1)) - Math.atan(Y), a = by + Math.atan2(X, Math.cos(q) - Y * Math.sin(q)), r = P.distanceTo(L); L.set(P.x + Math.sin(a) * Math.cos(q) * r, P.y + Math.sin(q) * r, P.z + Math.cos(a) * Math.cos(q) * r);
  }
  private lay = [0, 0];
  /** the ball comes back at the lens beside the set piece: time to go. Whether it has given way or not, that is the same moment */
  get tight() { return this.retreat(this.P.clone(), -this.back.x).distanceTo(this.A.ball) < TIGHT; }

  /** What the lens behind a free kick goes by: the ball, and once it is out the place where it went out. From there it may still roll a long way, and what has become of the kick is to be seen at the goal */
  private trail(out: boolean) { const { gone } = this, b = this.A.ball; if (!out) return gone.copy(b); const way = b.clone().sub(gone); return way.setLength(soft(way.length(), CHASE.LET, CHASE.LET)).add(gone); }
  /** The kick is a shot: from the picture behind the ball, which is in P, L and fov, one way up and after it while the lens closes in on goal and keeper. A pass or a cross leaves that picture as it is. Returns how far it is on that way, 0..1 */
  private chase(S: Sim, gx: number, q: THREE.Vector3, dt: number) {
    const { P, L } = this, b = S.ball, A = this.w.cam.aspect;
    if (S.phase === 'play') { // it is decided by the kick itself, and whatever happens later only ever takes it back; with the ball out it ends where it was going
      const flies = this.flies(S); if (flies && this.free < 0.15) { this.aim = 1; this.shot = true; } else if (!flies) this.aim = Math.min(this.aim, 1 - smooth(CHASE.NEAR, CHASE.FAR, hypot(gx - b.x, b.z) / this.long));
    }
    this.near.to(this.aim, CHASE.PACE, dt); const k = this.near.x; if (k < 1e-4) return 0;
    const eye = this.perch(), goal = V3(gx, CHASE.MID, 0), far = eye.distanceTo(goal), wide = this.tan(this.fov); P.lerp(eye, k); L.lerp(goal.lerp(q, CHASE.PULL), k);
    const [y, p] = this.look(P, L); let t = CHASE.HALF / far; for (const o of [q, ...[-F.GW, F.GW].flatMap((z) => [V3(gx, 0, z), V3(gx, F.GH, z)])]) { const [X, Y] = sees(P, y, p, 1, A, o); t = Math.max(t, Math.abs(X) / CHASE.EDGE, Math.abs(Y) / CHASE.EDGE); }
    this.fov = (2 * Math.atan(lerp(wide, Math.min(wide, t), k))) / DEG / widen(A); return k;
  }
  /** how far the lens is on its way after the shot and how far it is going, the length of the kick, and where the ball was before it went out */ private near = new Spring(); private aim = 0; private long = 1; private gone = V3();
  /** the ball is a shot on its way to that goal */ private flies(S: Sim) { const b = S.ball, u = this.u0a; return !!b.shot && b.vx * u.x + b.vz * u.z > 0; }
  /** where chase() takes the lens */ private perch() { const { p0a, u0a } = this; return V3(p0a.x + u0a.x * CHASE.ON, CHASE.UP, p0a.z + u0a.z * CHASE.ON); }

  /** A shot has come off somebody and may be about to fly past the lens, which is in P, L as pan() has it. It sees where the ball is going to be, and where it will stand itself by then. If the ball passes close by, it steps back and up; and if the look would have to hurry to be with the ball in time, it sets off now and turns evenly.
   *  That is only the picture: when the match camera takes over and where the arrows point goes by the place it would have had without all that. wish = where it looks before pan(), room = how far out the ball may be there, q = the ball, or what trail() makes of it */
  private yields(S: Sim, wish: THREE.Vector3, room: number, q: THREE.Vector3, dt: number) {
    const { P, L, p0a, u0a, near, back, lead } = this, Y = YIELD, perch = this.perch(), [course] = this.look(P, L), loose = S.phase === 'play' && !this.flies(S); let need: number | null = null; /* rad/s, null = the match camera is as good as there, and nothing is left to plan */
    if (loose) { // the same springs, ahead of time
      const g = S.ghost(), on = Object.assign(new Spring(), near), by = Object.assign(new Spring(), back), half = Math.atan((room + 0.1) * this.tan(this.fov) * this.w.cam.aspect) /* there pan() holds the ball */, e = V3();
      for (let i = 1; i * TICK <= Y.SOON && this.free + i * TICK <= Y.STAYS; i++) {
        const T = i * TICK; for (let k = 0; k < 6; k++) onward(S, g); on.to(this.aim, CHASE.PACE, TICK); by.to(this.shy * Y.BACK, Y.PACE, TICK);
        e.copy(p0a).addScaledVector(u0a, glide(this.free + T)).lerp(perch, on.x); const d = apart(e, g); this.shy = Math.max(this.shy, 1 - smooth(...Y.PAST, d)); if (d < TIGHT) break; if (i < 2) continue; /* too soon to change anything */
        this.retreat(e, by.x); const a = wrapPi(Math.atan2(g.x - e.x, g.z - e.z) - this.yaw), turn = (Math.sign(a) * over(a, half)) / T; if (need === null || Math.abs(turn) > Math.abs(need)) need = turn;
      }
    }
    back.to(this.shy * Y.BACK, Y.PACE, dt, Infinity, Math.max(1, Y.TOP - Math.abs(near.v) * p0a.distanceTo(perch))); this.retreat(P, back.x); L.copy(wish); this.pan(true, room, q); const [y, p] = this.look(P, L);
    // once it has set off it goes by what is needed, also if that is less, until the ball is out or is shot at goal again: then the look goes back to where pan() has it
    if (!loose) this.swivel = null; else if (this.swivel === null && dt > 0 && Math.abs(need ?? 0) > Y.TURN) this.swivel = clamp(wrapPi(y + lead.x - this.yaw) / dt, -Y.MOST, Y.MOST); /* it turns already, perhaps */
    if (dt > 0) {
      const was = this.swivel, x = lead.x; if (was === null) lead.to(0, CHASE.PACE, dt); else { const now = (this.swivel = damp(was, clamp(need ?? was, -Y.MOST, Y.MOST), Y.SWAY, dt)), at = wrapPi(this.yaw + ((was + now) / 2) * dt - y); lead.set(at, (at - x) / dt); }
    }
    if (lead.x) { const r = P.distanceTo(L) * Math.cos(p), g = y + lead.x; L.set(P.x + Math.sin(g) * r, L.y, P.z + Math.cos(g) * r); this.pan(true, Y.EDGE, q, Y.GIVE); } this.slant = wrapPi(this.look(P, L)[0] - course);
  }
  /** p, so many metres further back from the kick and a little higher */
  private retreat(p: THREE.Vector3, far: number) { const u = this.u0a; return p.set(p.x - u.x * far, p.y + YIELD.RISE * far, p.z - u.z * far); }
  /** the kick was a shot; how far the lens has given way, metres, and how much of that it wants to, 0..1; how fast it turns ahead of the ball, rad/s, null = it does not; how far it is turned beyond what pan() makes of it, which way it looked in the last picture, and how far that is beside where the arrows point, radians */
  private shot = false; private back = new Spring(); private shy = 0; private swivel: number | null = null; private lead = new Spring(); private yaw = 0; private slant = 0;
  private settle() { this.shot = false; this.swivel = null; this.shy = this.slant = 0; this.back.set(0); this.lead.set(0); }

  /** A camera man goes round the point he looks at, r metres away, towards g. He needs a moment to get going, and he stays where there is room for him: never through the man, never into the goal, and not past it to the other side either. calm = where there is no room for him he leaves the slower the nearer he is to the way out: at full speed he would have to brake hard right at the edge, and beside the goal its bend makes that a jerk. And that edge does not push him nearer than CLOSEST.
   *  chest = which way the man looks, now and when he has turned round: if the edge shuts the short way while the lens is behind his back, and the other way leads to his face, it goes the other way instead of waiting there */
  private orbit(g: number, r: number, dt: number, calm = false, chest?: readonly [now: number, then: number]) {
    const { P, L } = this, way = (s: number, ok: boolean) => arc(L.x, L.z, this.oa, s, r, ok);
    if (this.snap) { this.oa = nearest(L.x, L.z, g, this.heroSide, r); this.ov = 0; this.away.set(r); }
    else {
      const p = way(1, true), n = way(-1, true), to = wrapPi(g - this.oa); let d = clamp(to, STEP - n, p - STEP);
      if (!p) { const a = way(1, false), b = way(-1, false); d = (a < b ? 1 : -1) * (calm ? Math.min(1, Math.min(a, b) + STEP) : 1); }
      else if (chest && Math.abs(to - d) > STEP && chest.every((f) => behind(this.oa, f)) && behind(this.oa + d, chest[1])) {
        const s = to > 0 ? -1 : 1, round = s * Math.min(2 * Math.PI - Math.abs(to), (s > 0 ? p : n) - STEP); if (!behind(this.oa + round, chest[1])) d = round;
      }
      this.ov = damp(this.ov, soft(d * 3, 0.9, SWING - 0.9) /* a man who spins round is followed without a rush */, 6, dt); this.oa += this.ov * dt; this.away.to(r, 7, dt) /* it has weight: when a friend turns off, it does not jerk */;
    }
    const od = this.away.x, w = this.ov * od, brake = NEAR + BRAKE * hypot(this.run.x + Math.cos(this.oa) * w, this.run.z - Math.sin(this.oa) * w), near = (this.brake = this.snap ? brake : damp(this.brake, brake, 3, dt));
    const place = () => {
      P.z = soft(L.z + Math.cos(this.oa) * od, 36 - near, near); const s = Math.sin(this.oa), x = L.x + s * od, most = room(P.z), slow = calm ? Math.max(0.3, sooner(most - Math.sign(x) * L.x - CLOSEST * Math.abs(s), near)) : near;
      P.x = soft(x, most - slow, slow); clear(P); return Math.atan2(P.x - L.x, P.z - L.z);
    };
    // where the lens has to stop at the edge and he runs on, that alone turns the picture: then it goes round him by so much less
    let yaw = place(); if (!this.snap) { const d = wrapPi(yaw - this.oy), fast = Math.sign(d) * over(d, SWING * dt); if (fast) { this.oa -= fast; this.ov -= fast / dt; yaw = place(); } } this.oy = yaw;
  }
  /** round him: where the lens would be without the edge of the ground, how fast it goes there, how far away it is, from where it really sees him, and how many metres before the edge it begins to brake */
  private oa = 0; private ov = 0; private away = new Spring(); private oy = 0; private brake = NEAR; private run = V3();

  /** The scorer and his party. The lens runs along with him in the way of this goal and comes round when he stops. Whoever is on his way to him to be thanked gets into the picture as soon as there is room for two. c = the scorer, returns what is sharp */
  private cheer(party: Party, dt: number, c: THREE.Vector3): [number, number, number] {
    if (!this.snap) this.leaves();
    const { A, P, L, snap } = this, aspect = this.w.cam.aspect, h = A.a[this.heroId], pal = party.friend, q = V3(), to = V3(), body: [P3, number, number][] = [], ease = (a: number, b: number, k: number) => (snap ? b : damp(a, b, k, dt));
    A.joint(h, h.view.rig.idx.hips, c); A.joint(h, h.view.rig.idx.head, q); c.lerp(q, 0.35); const head = q.y; if (snap) this.plan(party); this.turn.to(party.settled ? 1 : 0, ROUND, dt);
    // until he stops the lens goes by where he runs, from then on by where he looks: it starts its way round him from where it is, not from beside his new face
    if (!party.settled) this.ran = party.heads; else if (this.ran !== null) { this.from = wrapPi(this.from + this.hold + this.ran - party.heads); this.ran = null; }
    // and as long as he stands there for the man behind him, by where he looks: as soon as he sets off home, it has to be on its way to the front of him
    if (this.stays && !party.stays) { this.stays = false; this.from = this.heroSide * this.way.side[1]; }
    this.run.lerp(q.set(h.vx, 0, h.vz), snap ? 0 /* as in plan() */ : 1 - Math.exp(-dt * 8)); const w = this.way, u = clamp(this.turn.x, 0, 1), at = ([a, b]: [number, number]) => lerp(a, b, u), tn = this.tan(w.fov), far = HALF / Math.tan((w.fov * DEG) / 2);
    /** what has to stay in the picture of somebody, k = how much it matters, opens = how far the lens may open for him, x, z = metres from where he is now. Returns how high he reaches */
    const keep = (id: number, k: number, opens = 1.4, most = Infinity, x = 0, z = 0) => { const m = A.a[id]; let hi = 0; for (const [n, up, down] of BODY) { A.joint(m, m.view.rig.idx[n], q); q.x += x; q.z += z; hi = Math.max(hi, q.y + up); body.push([{ x: q.x, y: Math.min(q.y + up, most), z: q.z }, k, opens], [{ x: q.x, y: Math.max(q.y - down, 0), z: q.z }, k, opens]); } return hi; };
    const hi = Math.max(2.2, this.top, keep(this.heroId, 1)); this.hi = ease(this.hi, hi, hi > this.hi ? 12 : 1.3); let r = Math.min(far, Math.max(3.4, this.span(w.fov, this.hi) * at(w.far)) + hypot(this.run.x, this.run.z) * 0.06), wide = r * tn * aspect * 0.9; this.eyes = snap ? 0 /* his head is still on its way round from the ball: where the lens begins must not hang on that */ : damp(this.eyes, this.gaze(), 6, dt);
    // out of a leap he comes down again: the grass under him counts all the time, or a lens that has just come closer would open too late for his feet
    body.push([{ x: c.x, y: 0, z: c.z }, 1, 1.4]);
    const left = snap ? party.outlook.due : party.due /* so far he still turns round */, due = clamp(left, -AHEAD, AHEAD), looks = h.f + (this.stays ? 0 : wrapPi(party.heads - h.f) * (1 - u)) + due, caught = snap || this.hold !== 0 || A.sim.ps[this.heroId].state !== 'emote' /* the match still has him, or had him a moment ago */;
    this.hold = caught && !party.settled ? this.held(wrapPi(looks + this.from - h.f), h.f) : 0;
    const wish = this.dodge(party, A.a, looks, facing(looks + lerp(this.from, this.heroSide * w.side[1], u) + this.hold + this.aside, h.f, this.eyes) - this.aside, r * this.nigh, wide * this.nigh, snap ? 0 : dt), goes = this.awaits && pal && party.settled && !snap ? this.crosses(wish, h.f + left, pal.id, r * this.nigh) : wish;
    // when he has stopped, his face has to be seen from there: before he turns round to somebody, and after it
    const sure = !party.settled ? 0 : WHOLE.test(party.clip) ? smooth(0, 0.1, u) : smooth(0.2, 0.7, u), limit = lerp(4, SEEN, sure), g = sure ? h.f + clamp(wrapPi(goes - h.f), Math.max(0, due) - limit, Math.min(0, due) + limit) : goes;
    // no room for it that far out: rather closer than round behind his back, as long as he fits in, and not when there are two of them
    const least = lerp(Math.max(3.4, this.span(w.fov, this.hi)), r, this.two); let out = r; while (out > least && !fits(c.x, c.z, g, out)) out -= 0.1; this.close = ease(this.close, out / r, 6); const full = r; r = Math.max(Math.min(r, least), r * this.close) /* that share trails behind an r that shrinks */; wide *= r / full;
    // both of them, as soon as they fit into this window: it looks half way between them, `off` = how far beside him the other one is seen
    // there is room for him where he is, and already where he is about to be, x, z: he may cross the picture faster than it opens. That is also how near he counts: a narrow window would begin too late
    // In the first picture he is where he was when the lens chose its way: he comes at a sprint, and which step of the match it shows depends on the screen
    // And it is seen from where the lens really gets to stand: beside the goal that may be the other side of him, and the second picture would tug at it
    const place = (g: number) => nearest(c.x, c.z, g, this.heroSide, r); let a = snap ? place(g) : this.oa, off = 0, x = 0, z = 0, near = Infinity; const beside = () => to.x * Math.cos(a) - to.z * Math.sin(a); if (pal) { const { men } = party.outlook, m = men[pal.id], o = men[this.heroId], { vx, vz } = snap ? m : A.a[pal.id]; if (snap) to.set(m.x - o.x, 0, m.z - o.z); else to.copy(A.a[pal.id].view.root.position).sub(c).setY(0); off = beside(); x = to.x + (vx - this.run.x) * 0.4; z = to.z + (vz - this.run.z) * 0.4; near = Math.min(to.length(), hypot(x, z)); }
    // he runs into the picture, not out of it: `give` = seconds of his run that it looks ahead of him, as much as this window has. A narrow one has none to give away: he would hang at its edge behind
    const most = clamp(2.4 * wide - 1.1, 1.2, 3.2), give = 0.1 * smooth(1.2, 2.2, wide); this.two = ease(this.two, smooth(most * 1.6, most, near), 3);
    if (pal) {
      // first it steps back, and only what is left up to HALF may it open: both at once would make the scorer too small in the picture after the cut
      r = Math.min(far, r * Math.max(1, lerp(1, (Math.abs(off) / 2 + 0.8) / wide, this.two))); if (snap) { a = place(a); off = beside(); }
      // On the turf, with his arms out, the scorer is far broader than a man who stands. What he takes up on the side away from his friend, metres, is his own: the friend gets what is left of the widest picture there is for the two of them (HALF), or the lens would have to open beyond it and he would be too small
      const all = far * tn * aspect * 0.83, side = Math.sign(off), need = Math.max(...body.slice(0, BODY.length * 2).map(([b]) => { const bx = b.x - c.x, bz = b.z - c.z; return (all * (bx * Math.sin(a) + bz * Math.cos(a))) / this.away.x /* nearer to the lens he looks larger */ - side * (bx * Math.cos(a) - bz * Math.sin(a)); })); this.broad = snap ? ARMS : damp(this.broad, need, 6, dt);
      const free = Math.max(0, Math.min((snap ? r : this.away.x * this.open) * tn * aspect * 0.9 - 0.95, all - this.broad)), run = give * (this.run.x * Math.cos(a) - this.run.z * Math.sin(a)) /* so far beside him it looks already because he runs */; off = clamp((off * this.two) / 2 + run, -free, free) - run; /* the picture opens later than he comes: the scorer never makes room at the edge for him */
    }
    this.mid = off;
    // the edge of the ground may shut the way round to his face: then it goes past there closer to him, as near as he still fits into an open lens
    // Once that edge has pushed it past his face, it does not wait until he has come to a halt right there: where he comes to rest, `rest` seconds on at this pace, counts as well. And it comes closer sooner than it goes back, or a friend who makes it step back would hold it up there
    const tight = Math.max(3.4, this.span(w.fov, this.hi) / 1.4), rest = Math.abs(wrapPi(this.oy - h.f)) > SEEN ? hypot(h.vx, h.vz) / 2 / (TURF.test(party.clip) ? STOPS.TURF : STOPS.BOOTS) : 0;
    const nigh = snap || !party.settled ? r : Math.min(...[0, rest].map((T) => this.reach(L.x + h.vx * T, L.z + h.vz * T, g, h.f, r, tight))); this.nigh = ease(this.nigh, nigh / r, nigh / r < this.nigh ? 12 : 6); r = Math.max(Math.min(r, tight), r * this.nigh);
    // The lens has weight: when somebody stops him dead it does not stop with a jerk
    const lead = (snap ? 0 : 2 / FOLLOW) + give, go = (s: Spring, to: number, v: number) => { if (snap) s.set(to, v); else s.to(to, FOLLOW, dt); return s.x; };
    L.set(go(this.sx, c.x + this.run.x * lead + Math.cos(a) * off, this.run.x), ease(L.y, TURF.test(party.clip) ? clamp(head + 0.1, LIES, this.hi / 2) : this.hi / 2, 9), go(this.sz, c.z + this.run.z * lead - Math.sin(a) * off, this.run.z));
    // HALF is about him and not about the point it looks at: that one is ahead of him while he runs at the lens, and beside him when there are two of them
    const dx = L.x - c.x, dz = L.z - c.z, by = dx * Math.cos(a) - dz * Math.sin(a), ahead = dx * Math.sin(a) + dz * Math.cos(a); r = Math.min(r, Math.max(tight, Math.sqrt(Math.max(0, far * far - by * by)) - ahead));
    P.y = at(w.high); const was = this.away.x; this.orbit(snap ? a : g, r, dt, true, [h.f, h.f + left]); const away = hypot(P.x - c.x, P.z - c.z);
    if (pal) { const k = Math.min(1, 1.1 / hypot(x, z)), opens = clamp(far / away, 1, 1.4); keep(pal.id, this.two, opens, this.hi); keep(pal.id, this.two, opens, this.hi, x * k - to.x, z * k - to.z); }
    // whatever still touches the edge opens the lens a little, never with a jerk
    let open = 1; const [y, p] = this.look(P, L); for (const [b, k, opens] of body) { const [X, Y] = sees(P, y, p, tn, aspect, b); open = Math.max(open, 1 + (Math.min(opens, Math.max(Math.abs(X) / 0.83, Math.abs(Y) / 0.86)) - 1) * k); }
    // What it had opened before it steps back it gives back on the way: both at once would make him smaller than HALF. Softly, no faster than it may open, and never more than the step back adds to the picture: nobody gets nearer to the edge by it
    const next = ease(this.open, open, open > this.open ? 7 : 2), back = Math.max(0, Math.min((next - Math.max(open, far / away)) * (1 - Math.exp(-7 * dt)), next * (1 - was / this.away.x), next - this.open + 0.7 * dt));
    this.open = Math.min(next, snap ? open : this.open + 0.7 * dt) - back; this.fov = Math.min(50, (2 * Math.atan(tn * this.open)) / DEG / widen(aspect)); this.bare(snap); c.copy(h.view.root.position); return [P.distanceTo(c), 3.4, 3.6];
  }
  /** Nobody who runs past reaches across that face (REACHES): a step later he would be in the strip of Actors.sight and out of the picture anyway, and no lens on that side of the scorer gets round his arm in so short a time. The lens itself stays on its way. His friends are not meant, for them it steps aside, and the first picture is up to plan() */
  private bare(snap: boolean) {
    const { A, P, eyesAt, out } = this, p = A.a[this.heroId].view.root.position, look = eyesAt.clone().sub(P), l = look.length(), dx = P.x - p.x, dz = P.z - p.z, flat = hypot(dx, dz) || 1, q = V3(); look.divideScalar(l || 1); if (snap) { out.clear(); return; }
    A.a.forEach((a, id) => {
      const { root, rig } = a.view, o = root.position; if (id === this.heroId || (id < 22 && id < 11 === this.heroId < 11)) return; let least = Infinity;
      if (root.visible && ((o.x - p.x) * dx + (o.z - p.z) * dz) / flat > REACHES.FRONT) for (const [n, r] of FLESH) { A.joint(a, rig.idx[n], q).sub(P); const on = q.dot(look); if (on > 0 && on < l) least = Math.min(least, q.addScaledVector(look, -on).length() - r); }
      if (least < (out.has(id) ? REACHES.BACK : REACHES.AWAY)) { out.add(id); root.visible = false; } else out.delete(id);
    });
  }
  /** the officials who are not in this shot at all (MEETS) */ private absent: number[] = []; private leaves(first = false) { this.A.a.forEach((a, id) => { if (id > 21 && (first || this.absent.includes(id))) a.view.root.visible = !this.absent.includes(id); }); }
  /** whom bare() has left out of this picture */ private out = new Set<number>();
  /** Beside the goal the edge of the ground bends in, and orbit() stops in front of that bend, even if there is room again behind it, before his face. Returns how far away, metres, from `least` to r, the lens gets round to where that face is seen: r if nothing is in its way, or if it is no use to come closer. x, z = the point it looks at, g = where it wants to go, f = which way his chest looks */
  private reach(x: number, z: number, g: number, f: number, r: number, least: number) {
    const { oa } = this, d = wrapPi(g - oa), s = d < 0 ? -1 : 1;
    for (let q = r; q >= least; q -= 0.1) { const n = arc(x, z, oa, s, q, true); if (n && Math.abs(wrapPi(oa + s * Math.min(Math.abs(d), n - STEP) - f)) < SEEN + STEP) return q < r ? Math.max(least, q - 0.2) /* not right along the edge */ : r; }
    return r;
  }
  /** how far round from his chest the scorer looks, radians. Nothing while his head is thrown back or upside down: then there is no side to it */
  private gaze() {
    const h = this.A.a[this.heroId], at = (y: number, z: number) => this.A.joint(h, h.view.rig.idx.head, V3(), 0, y, z), o = at(0, 0), up = at(1, 0).sub(o).normalize(), to = at(0, 1).sub(o);
    return wrapPi(Math.atan2(to.x, to.z) - h.f) * smooth(0.6, 0.85, up.y);
  }
  /** Where somebody is going to be in t seconds, seen from the scorer. His friends run no further than up to him. The others he runs past, but only as far as the place where he comes to rest, and an official slows down (HALTS) */
  private ahead(party: Party, men: Outlook['men'], id: number, t: number): [number, number] {
    const h = men[this.heroId], m = men[id], x = m.x - h.x, z = m.z - h.z, { run } = this;
    if (party.back || (id < 22 && id < 11 === this.heroId < 11)) { const vx = m.vx - run.x, vz = m.vz - run.z, k = Math.min(t, Math.max(0, hypot(x, z) - 1.3) / (hypot(vx, vz) || 1)); return [x + vx * k, z + vz * k]; }
    const [rx, rz] = party.outlook.rest, dx = rx - h.x, dz = rz - h.z, k = Math.min(1, (Math.max(hypot(run.x, run.z), party.settled ? 0 : STRIDE) * t) / (hypot(dx, dz) || 1)), T = id > 21 && hypot(m.vx, m.vz) < HALTS.FULL ? (1 - Math.exp(-HALTS.EACH * t)) / HALTS.EACH : t; return [x + m.vx * T - dx * k, z + m.vz * T - dz * k];
  }
  /** Somebody is about to come between the lens and him, or to stand large in the foreground: it drifts out of his way before he is there, no further than it has to, and does not go back for nothing. There is no choice between two places in it: it would be a leap, and another one at another frame rate. looks = which way he is going to look, g = where the lens would like to stand, r = metres from him, wide = half the picture at his place. Returns where it goes */
  private dodge(party: Party, men: Outlook['men'], looks: number, g: number, r: number, wide: number, dt: number, limbs = this.limbs(men)) {
    if (!dt) return g + this.aside; looks = g + clamp(looks - g, -WAITS, WAITS); const h = men[this.heroId], side = h.f - party.side * BESIDE, spots: [number, number, number][] = [], fx = this.eyesAt.x - h.x, fz = this.eyesAt.z - h.z; /** the next steps of those who brush past him, seen from his eyes; and from where an official comes right up to him, and how much that counts */ const paths: [number, number][][] = [], from: [number, number, number][] = []; /** where an official is going to brush past him, and on which side of that his face is, 0 = nobody does */ let pass = 0, to = 0;
    for (const [id, m] of men.entries()) { // where everybody is going to be, seen from him, and the one he is waiting for comes to his side
      const comes = party.settled && id === party.friend?.id, x = m.x - h.x, z = m.z - h.z, d = hypot(x, z); if (m === h || !this.A.a[id]?.view.root.visible || d > r + 5) continue;
      const vx = m.vx - this.run.x, vz = m.vz - this.run.z; for (const [t, much] of SOON) { const k = comes ? much * THANKED : much; spots.push(comes && t > 0.5 ? [Math.sin(side), Math.cos(side), k] : [...this.ahead(party, men, id, t), k]); }
      if (id > 21 && hypot(m.vx, m.vz) > 1) { const T = -(x * vx + z * vz) / (vx * vx + vz * vz || 1), nx = x + vx * T, nz = z + vz * T; if (T > 0 && T < PASS.SOON && hypot(nx, nz) < PASS.NEAR) { pass = Math.atan2(nx, nz); to = Math.sign(wrapPi(looks - pass)) || 1; } }
      if (id < 22 && id < 11 === this.heroId < 11) continue; // his friends go round him, and what their arms do limbs() sees
      const path = Array.from({ length: Math.round(BRUSH.SOON / BRUSH.STEP) + 1 }, (_, i): [number, number] => { const [px, pz] = this.ahead(party, men, id, i * BRUSH.STEP); return [px - fx, pz - fz]; }), least = Math.min(...path.map(([px, pz]) => hypot(px, pz))); if (least < BRUSH.NEAR) paths.push(path);
      const much = id > 21 && party.settled ? (1 - smooth(...COMES.NEAR, least)) * smooth(0.1, 0.4, d) /* on top of him he comes from nowhere */ : 0; if (much) from.push([x / d, z / d, much]);
    }
    const high = lerp(...this.way.high, clamp(this.turn.x, 0, 1)) - this.eyesAt.y;
    /** how much of his face is behind one of those limbs, from a lens in the direction sx, sz: 0..1 */
    const veil = (sx: number, sz: number) => {
      const l = hypot(r, high), ex = (sx * r) / l, ey = high / l, ez = (sz * r) / l; let m = 0; for (const q of limbs) for (const [t, k] of VEIL.SOON) {
        const x = q.x + q.vx * t, z = q.z + q.vz * t, on = x * ex + q.y * ey + z * ez; if (on > 0 && on < l - 0.3) m = Math.max(m, k * smooth(0, 0.15, on) * (1 - smooth(q.r, q.r + 0.3, Math.sqrt(Math.max(0, x * x + q.y * q.y + z * z - on * on)))));
      }
      return m;
    };
    /** The same for those who brush past him, 0..1: not where their arms are now, but how far arms reach, and all the way and not only at some moments of it. Further in front of him than that nobody hides anything: he is left out of the picture (Actors.sight) */
    const brush = (sx: number, sz: number) => {
      let m = 0; for (const path of paths) path.forEach(([x, z], i) => { const on = x * sx + z * sz; m = Math.max(m, (1 - (0.5 * i) / path.length) * smooth(-0.5, -0.1, on) * (1 - smooth(0.75, 1.15, on)) * (1 - smooth(0.35, 0.8, Math.abs(x * sz - z * sx)))); }); return m;
    };
    /** both of them, for a lens sent to a. It looks past him to his friend (mid), so that is not quite the direction from which it sees his face */
    const past = Math.atan2(this.mid, r), hides = (a: number) => { const sx = Math.sin(a + past), sz = Math.cos(a + past); return Math.max(veil(sx, sz), brush(sx, sz)); };
    /** what it costs to stand o radians further round: men in front of him, close to the lens or in the corner of the picture, no view of his face, no room there */
    const [near, weight] = TURF.test(party.clip) ? [0.2, 2.5] : [0.4, 1], cost = (o: number) => {
      const a = g + o, sx = Math.sin(a), sz = Math.cos(a); let n = VEIL.COST * hides(a) + COMES.COST * from.reduce((sum, [x, z, much]) => sum + much * (1 + x * sx + z * sz), 0) + 4 * Math.max(over(wrapPi(a - h.f), 1), over(a - looks, 1)) + (fits(h.x, h.z, a, r) ? 0 : 1) + (to ? 4 * Math.max(0, PASS.CLEAR - to * wrapPi(a - pass)) : 0) + (this.stays ? lost(a, party.heads) : 0);
      for (const [x, z, k] of spots) { // whoever is large in the foreground counts until all of him is out of the picture, also when its middle has moved over to the friend
        const on = x * sx + z * sz, by = x * sz - z * sx, off = Math.abs(by), beside = Math.abs(by - this.mid), d = r - on, half = (wide * d) / r; if (on < 0.2 || d < -1.7) continue;
        n += k * Math.max(d > 0 ? weight * smooth(near, near + 0.35, on) * (1 - smooth(0, 1.2, off - d * 0.05)) : 0, (1 - smooth(1.2, 2.1, hypot(d, off))) * smooth(-1, 0, d) /* whom it has already passed nobody sees */, d > 0 ? 1.4 * (1 - smooth(0.62, 0.78, hypot(d, beside) / r) /* at the side of a very wide window he is further from the lens, and not large */) * (1 - smooth(0.3 * half, 1.1 * half + 0.8, beside)) : 0);
      }
      return n;
    };
    // Towards the better side, the better it is the faster, and not at all for next to nothing. A look at what is close by finds the way past an arm, a wider one the way past somebody who fills the foreground: right in the middle of him one step is as bad as the next
    const slope = (o: number) => (cost(this.aside - o) - cost(this.aside + o)) / (2 * o), way = (slope(0.2) + slope(0.5)) / 2, hid = hides(g + this.aside), was = this.aside;
    this.aside = clamp(this.aside + Math.sign(way) * Math.min(to ? PASS.PACE : lerp(0.8, PASS.PACE, hid), 0.6 * over(way, 0.35)) * dt, -0.9, 0.9);
    // The lens is TRAILS seconds behind the way it is sent. Where somebody is about to hide his face that is too late: then it is sent so much further ahead
    this.rush = damp(this.rush, (hid * (this.aside - was)) / dt, 8, dt); return g + this.aside + this.rush * TRAILS;
  }
  /** The lens stands where the scorer is going to look from the first picture on (plan), and the man he thanks may have to pass between them to get to his place. In there he is left out of the picture, and a lens that gives way to him runs along with him and keeps him in there. So as soon as it has him before it, it goes the other way, towards the side he comes from:
   *  they pass each other, both are seen again the sooner, and it does not turn back into him afterwards. As long as it is still ahead of him nothing changes. g = where it would go, chest = which way the scorer looks when he has turned round, r = metres from him. Returns where it goes */
  private crosses(g: number, chest: number, id: number, r: number) {
    const { A, P, heroSide: s } = this, h = A.a[this.heroId].view.root.position, m = A.a[id].view.root.position, x = m.x - h.x, z = m.z - h.z, l = hypot(x, z), to = Math.atan2(x, z);
    /** so far beside him, radians, the lens sees him: he is no longer in front of the scorer, or far enough from the look to him */
    const clear = Math.min(Math.acos(Math.min(1, REACHES.FRONT / l)), Math.asin(Math.min(1, (CROSS.WIDE + CROSS.GROWS * (r - REACHES.FRONT)) / l)));
    if (s * wrapPi(Math.atan2(P.x - h.x, P.z - h.z) - to) < -clear) return g;
    const least = Math.min(CROSS.MOST, clear + CROSS.SPARE + s * wrapPi(to - chest)), past = Math.atan2(this.mid, r) /* as in dodge() */; return g + s * Math.max(0, least - s * wrapPi(g + past - chest));
  }
  /** Everybody right beside the scorer, joint by joint as his bones have him in this picture. The match only knows where feet stand, and what hides a face is seldom a whole man: a hand on its way to his shoulder is enough. upright = without the picture, only by where they stand (UPRIGHT) */
  private limbs(men: Outlook['men'], upright = false): Limb[] {
    const { A, eyesAt: o } = this, me = men[this.heroId], h = A.a[this.heroId], L: Limb[] = [], q = V3(), stand = (m: Outlook['men'][number], [x, y, z]: readonly [number, number, number], v: THREE.Vector3) => { const s = Math.sin(m.f), c = Math.cos(m.f); v.set(m.x + x * c + z * s, y, m.z - x * s + z * c); };
    if (upright) stand(me, EYE, o); else A.joint(h, h.view.rig.idx.head, o, 0, 0.08, 0.12);
    men.forEach((m, id) => {
      const a = A.a[id]; if (m === me || !a?.view.root.visible) return; const p = upright ? m : a.view.root.position, x = p.x - o.x, z = p.z - o.z, vx = m.vx - this.run.x, vz = m.vz - this.run.z, T = clamp(-(x * vx + z * vz) / (vx * vx + vz * vz || 1), 0, VEIL.SOON[VEIL.SOON.length - 1][0]); if (hypot(x, z) > VEIL.NEAR && hypot(x + vx * T, z + vz * T) > VEIL.PAST) return;
      const swing = VEIL.ARMS * smooth(2, 6, hypot(m.vx, m.vz)); FLESH.forEach(([n, r], i) => { if (upright) stand(m, UPRIGHT[i], q); else A.joint(a, a.view.rig.idx[n], q); L.push({ x: q.x - o.x, y: q.y - o.y, z: q.z - o.z, vx, vz, r: /^(fore|hand)/.test(n) ? r + swing : r }); });
    });
    return L;
  }
  /** where the scorer has his eyes in this picture */ private eyesAt = V3();
  /** Which way it goes this time: never the last one of its kind, and of the others the first in which nobody stands in front of him, his face is seen from the start and the lens has no long way round when he turns to somebody.
   *  A goal of the last minutes has only one other way to choose: so if somebody is going to stand in the picture on it, it may end a little further round (SHIFTS) or come nearer than he is (NEARER), and it is still that way */
  private plan(party: Party) {
    const { tone, friend, back } = party, { men, heads, turns, due, stays, either, rest: [x, z], ways, settles } = party.outlook, h = men[this.heroId], looks = heads + clamp(due, -AHEAD, AHEAD), W = WAYS[tone], last = this.told.get(tone) ?? -1, tall = Math.max(2.2, this.top), aspect = this.w.cam.aspect, seen = men.map((_, i) => i !== this.heroId && (i > 21 || !!this.A.a[i]?.view.root.visible));
    this.run.set(h.vx, 0, h.vz);
    /** moment by moment: who may get in the way at all, metres from the scorer, and how far round the lens has come by then */
    const about = ways.map((at) => { const [hx, hz] = at[this.heroId]; return at.flatMap(([px, pz], i) => (seen[i] && hypot(px - hx, pz - hz) < ABOUT ? [{ x: px - hx, z: pz - hz, pal: i === friend?.id }] : [])); }), came = MOMENTS.map((T) => { const q = ROUND * Math.max(0, T - settles - TRAILS); return 1 - (1 + q) * Math.exp(-q); });
    /** The whole way beforehand, from the direction a round to b: how much of the time somebody is large in the foreground, inside the picture this window has, or between the lens and him. For the man he thanks it counts twice. Beyond `most` nobody asks how much more it is */
    const crowd = (w: Way, a: number, b: number, most: number) => {
      const tn = this.tan(w.fov) * aspect, full = this.span(w.fov, tall), far = HALF / Math.tan((w.fov * DEG) / 2), share = CROWD / MOMENTS.length; let n = 0; for (let k = 0; k < MOMENTS.length && n < most; k++) {
        const [hx, hz] = ways[k][this.heroId], u = came[k], g = lerp(a, b, u), r = Math.min(far, Math.max(3.4, full * lerp(w.far[0], w.far[1], u)));
        const ez = clamp(hz + Math.cos(g) * r, -35, 35), edge = room(ez) - 1, lx = clamp(hx + Math.sin(g) * r, -edge, edge) - hx, lz = ez - hz, D = hypot(lx, lz) || 1; /* the lens, from the scorer */
        for (const { x, z, pal } of about[k]) {
          const dx = x - lx, dz = z - lz, on = -(dx * lx + dz * lz) / D, off = Math.abs(dx * lz - dz * lx) / D; if (on < 0.2 || on > D - 0.2) continue;
          n += share * (pal ? 2 * smooth(0.2, 0.5, D - on) * (1 - smooth(0.8, 1.5, off)) : Math.max(1 - smooth(0.7, 1.2, off), (1 - smooth(0.6, 0.78, hypot(dx, dz) / D)) * (1 - smooth(0.2, 1, off - on * tn))));
        }
      }
      return n;
    };
    /** the officials who are going to get that near to him: where one is, seen from there, and how far round the lens has come by then */
    const meets = men.flatMap((_, id) => {
      if (id < 22) return []; const way = ways.slice(1).flatMap((to, k) => Array.from({ length: MEETS.BITS }, (_, j): [number, number, number] => { const at = ways[k], h = this.heroId, t = j / MEETS.BITS; return [lerp(at[id][0] - at[h][0], to[id][0] - to[h][0], t), lerp(at[id][1] - at[h][1], to[id][1] - to[h][1], t), lerp(came[k], came[k + 1], t)]; }));
      const least = Math.min(...way.map(([x, z]) => hypot(x, z))); return least < MEETS.NEAR ? [{ id, way, least }] : [];
    });
    /** how much of that face they hide at the worst moment of the way from a round to b, 0..1. Further in front of him than that he is left out of the picture anyway (Actors.sight), and crowd() counts him */
    const meet = (a: number, b: number, who = meets) => { let m = 0; for (const { way } of who) for (const [x, z, u] of way) { const g = lerp(a, b, u), sx = Math.sin(g), sz = Math.cos(g), on = x * sx + z * sz; m = Math.max(m, smooth(-0.3, 0.1, on) * (1 - smooth(0.75, 1.15, on)) * (1 - smooth(0.3, 0.65, Math.abs(x * sz - z * sx)))); } return m; };
    /** how much of its way round him is no place for a lens: it would be stuck there while he turns, radians. That is where he comes to rest, and if he turns round to somebody also where he is now: he may stop for him at once */
    const shut = (a: number, b: number, r: number) => { const n = Math.ceil(Math.abs(b - a) / 0.06) || 1, part = (x: number, z: number) => { let c = 0; for (let i = 0; i <= n; i++) if (!fits(x, z, lerp(a, b, i / n), r)) c++; return c / (n + 1); }; return Math.max(part(x, z), turns ? part(h.x, h.z) : 0) * Math.max(Math.abs(b - a), 0.06); };
    let least = Infinity, goes: [number, number] = [0, 0]; const own = this.heroSide; W.forEach((told, i) => {
      if (i === last) return; for (const near of NEARER) {
        const fov = near < 1 ? Math.min(WIDEST, (2 * Math.atan(Math.tan((told.fov * DEG) / 2) / near)) / DEG) : told.fov; if (near < 1 && fov < told.fov + 2) continue; const r = this.span(fov, tall);
        for (const s of back ? [own, -own] : [own] /* there his friends leave room for the lens */) for (const shift of SHIFTS) {
          const side = told.side[1] + shift; if (shift > 0 && side > BROAD) continue; const w: Way = { ...told, fov, side: [told.side[0], side] };
          // from his one side or the other; and if he is about to turn round to somebody, it may also wait where he is going to look
          const end = turns + s * side, starts = [[s * w.side[0], 0], [-s * w.side[0], 0.3]]; if (turns) { const to = heads + end - looks; starts.push([stays ? clamp(to, -SEEN, SEEN) /* he stands there for a while: no further than his face is seen */ : to, 0.6]); }
          for (const [from, odd] of starts) {
            const a = looks + from, b = either ? a + wrapPi(heads + end - a) /* whichever way he turns, the lens takes the short one */ : heads + end;
            let cost = 0.5 * ((i - last - 1 + W.length) % W.length) + 1.4 * (1 - near) + 0.5 * Math.abs(shift) + (s === own ? 0 : 0.2) + odd + over(b - a, 1) + 2 * over(wrapPi(looks + from - h.f), 1.2) + (stays ? lost(a, heads + turns) : 0) + MEETS.COST * meet(a, b); if (cost >= least) continue;
            cost += 2 * shut(a, b, r * w.far[1]); if (cost < least) cost += crowd(w, a, b, least - cost); if (cost < least) { least = cost; goes = [a, b]; this.way = w; this.from = from; this.heroSide = s; this.told.set(tone, i); }
          }
        }
      }
    }); this.turn.set(0); this.two = this.aside = this.mid = this.hold = 0; this.nigh = 1; this.ran = heads; this.stays = party.outlook.stays; this.awaits = false;
    this.absent = meets.filter((q) => q.least < MEETS.THROUGH && meet(...goes, [q]) > MEETS.LEAVES).map((q) => q.id); this.leaves(true);
    // And in its first picture it has already stepped aside for whoever is about to come in front of him. That goes by the same moment of the match as the rest of the choice, never by the picture that happens to be the first.
    // It belongs to the beginning: the end of the way has been looked through, and a step aside for the first second would take the lens from there to somebody else
    const { way } = this, full = this.span(way.fov, tall), most = HALF / Math.tan((way.fov * DEG) / 2), far = Math.min(most, Math.max(3.4, full * way.far[0]) + hypot(h.vx, h.vz) * 0.06), wide = far * this.tan(way.fov) * aspect * 0.9, still = this.limbs(men, true);
    const begins = () => { for (let i = 0; i < 50; i++) this.dodge(party, men, looks, looks + this.from, far, wide, 0.03, still); this.from += this.aside; this.aside = this.rush = 0; }; begins();
    // He turns round to somebody, and the edge beside the goal shuts the way there for good, from afar and from close up: the lens would wait behind his back until he is done. So it does not come round with him, it stands where he is going to look from the first picture on.
    // Where that is goes by how he stands now, `due`. If only that tells of it, he stops for that man at once, and not at the end of his run
    if (!turns && !due) return; const chest = due ? h.f + due : heads + turns, ends = chest + this.heroSide * way.side[1], [tx, tz] = turns ? [x, z] : [h.x, h.z];
    const stops = (r: number) => { const a = nearest(tx, tz, looks + this.from, this.heroSide, r), s = ends < a ? -1 : 1; return a + s * Math.min(Math.abs(ends - a), Math.max(0, arc(tx, tz, a, s, r, true) - STEP)); };
    if ([Math.min(most, Math.max(3.4, full * way.far[1])), Math.max(3.4, full / 1.4)].every((r) => behind(stops(r), chest))) { this.from = ends - looks; this.awaits = true; begins(); }
  }
  /** b = how far round from his chest, f, the way would have the lens, radians. Returns by how much it is held back (HELD): by nothing as long as he is seen from there */
  private held(b: number, f: number) {
    const m = Math.abs(b), k = smooth(...HELD.FROM, m); if (!k) return 0;
    return k * ((m < HELD.TURNS ? Math.sign(b) : this.snap ? this.heroSide : Math.sign(wrapPi(this.oa - f)) || this.heroSide) * HELD.MOST - b);
  }
  /** how far away somebody of that height fits in from top to toe */
  private span(fov: number, high: number) { return high / 2 / (Math.tan((fov * DEG) / 2) * 0.85); }
  /** the way of this goal, how far beside his face it has begun, radians, how far along it the lens is, 0..1: how much of the picture belongs to two, and the last way of every kind */
  private way = WAYS.plain[0]; private from = 0; /** by how much it is held back on his run because he does not look there, radians (HELD) */ private hold = 0; /** which way he ran, radians, null = he has stopped */ private ran: number | null = null; /** he has not set off yet, Party.stays */ private stays = false; /** the edge shuts the way round with him, so it stands where he is going to look from the start, plan() */ private awaits = false; private turn = new Spring(); private two = 0; private told = new Map<Tone, number>(); /** the point on the ground it looks at, how far it has stepped aside for the others, radians, and how much closer it is than it would like to be, for want of room, 1 = not at all */ private sx = new Spring(); private sz = new Spring(); private aside = 0; /** how fast it steps aside for a hidden face, rad/s */ private rush = 0; /** how far beside him it looks because of his friend, metres, and how much room he needs himself on the other side */ private mid = 0; private broad = 0; private close = 1; /** the same where the edge shuts its way round to his face, reach() */ private nigh = 1; /** how far round from his chest he looks, radians */ private eyes = 0;

  /** How the goal that is on is paced: which moment of the match comes when (goalbeat.ts). null = nobody has said so, then it is an even slow motion */
  beat: GoalBeat | null = null;
  /** From where a goal is seen. Every sensible place on the pitch is tried on the way the ball is about to take, low against the dark stand or high against the grass, and the best one is taken: no lit board behind the ball, nobody, no post and no bar in front of it, the beaten man in the picture. What counts is how long each moment is on the screen, the net pulled tight longest of all, and a ball that comes out again until the lens leaves.
   *  If he is in the air and there is a place that shows his flight beside the ball, it is that one, soar(). Once per goal, while the flash still covers the screen */
  private seat(S: Sim, s: number): Seat {
    const { beat } = this, steps = beat ? 2 * clamp(Math.ceil(beat.shows / TICK / 2), STEPS[0] / 2, STEPS[1] / 2) : STEPS[0], until = beat ? beat.shows + 0.02 : Infinity, way = flight(S, s, steps, until), when = (i: number) => (beat ? beat.real(i * TICK) : (i * TICK) / SLOW) /* real seconds */, on = way.map((_, i) => smooth(0, GLIDE, when(i))), out = way.some((q) => q.x < 0);
    const early = beat ? Math.max(3, way.filter((_, i) => when(i) < WORTH.FIRST).length) : EARLY, worth = way.map((_, i) => { if (!beat) return i < EARLY ? 0.16 : 0.05; const late = i > STEPS[0], by = late ? 1 : 0.5; return late && i % 2 ? 0 /* nothing is in a hurry any more: every other step is enough */ : (i < early ? WORTH.THEN : WORTH.LATE) * (when(i + by) - when(Math.max(0, i - by))); });
    const N = { ...way[4], x: Math.max(way[4].x, 0.8) /* a ball that only trickles over the line still has the net behind it */ }, foe = S.gk(S.dir[0] === s ? 1 : 0), gk = foe.id, aspect = this.w.cam.aspect, most = Math.tan(24 * DEG) * widen(aspect), men: Man[] = [], v = V3(); let best!: Seat, least = Infinity;
    this.A.a.forEach((a, id) => { const r = a.view.root, x = s * r.position.x - F.HX, z = r.position.z, I = a.view.rig.idx; if (r.visible && x > -27 /* as far back as a lens may stand, and a step more */ && Math.abs(z) < 19) men.push({ id, x, z, vx: s * a.vx, vz: a.vz, stops: hypot(a.vx, a.vz) / HALT, at: FLESH.map(([n]) => { this.A.joint(a, I[n], v); return { x: s * v.x - F.HX, y: v.y, z: v.z }; }) }); });
    const portrait = clamp((1 - aspect) / 0.4, 0, 1);
    const him = men.find((m) => m.id === gk), half = (a: number, b: number) => Math.tan(Math.min(1.5, (b - a) / 2)), opening = (B: number[]) => Math.max(half(B[2], B[3]) / 0.8, half(B[0], B[1]) / ((0.84 + 0.05 * portrait) * aspect));
    /** `cost` and what the way of the ball adds to it from there, every step of it by how long it is on the screen; whoever gets too close to the lens is left out of the picture, and that must not be seen. Beyond `limit` nobody asks how much more it is */
    const trip = (a: P3, b: P3, cost: number, limit: number, steps = way.length, near = 1.8) => {
      for (let i = 0; i < steps && cost < limit; i++) {
        if (!worth[i]) continue; const t = i * TICK, e = between(a, b, on[i]), q = way[i]; cost += worth[i] * (1.6 * backdrop(e, q) + 3 * (1 - smooth(0.02, 0.2, inMouth(e, q))) + 2.5 * hidden(e, q, men, t) + (q.x < 0 ? 3 * (1 - smooth(...SPARE, apart(e, q))) : 0));
        for (const m of men) { const g = goes(m, t); cost += 0.3 * (1 - smooth(near, near + 1, hypot(m.x + m.vx * g - e.x, m.z + m.vz * g - e.z))); }
      }
      return cost;
    };
    // A square-on view hides how far the mesh stretches. Prefer an
    // oblique view on hard returns, with space for a deflection off a body.
    const kick = out ? smooth(5, 12, beat?.fate.out ?? 0) : 0;
    const look = (turns: readonly number[], highs: readonly number[]) => { for (const side of [1, -1]) for (const turn of turns) for (const r of PLACES.FAR) for (const h of highs) {
      const R = r * netDistance(aspect, out), at = (k: number, g: number): P3 => ({ x: N.x - Math.cos(g) * R * k, y: Math.max(0.5, lerp(N.y, h, k)), z: N.z + side * Math.sin(g) * R * k }), a = at(1.12, turn + 0.05), b = at(0.92, turn - 0.03); if (b.x > -1.4) continue;
      const room = kick * (0.35 * (1 - smooth(0.2, 0.65, turn)) + 0.12 * (1 - smooth(6.4, 8, r)));
      let cost = trip(a, b, room + 0.06 * Math.abs(turn - 0.6) + 0.012 * h + (side * this.gz > 0 ? 0.04 : 0), least); if (cost >= least) continue;
      // how far it has to open for the way of the ball, and for the keeper as well, if that is not too much
      const M = between(a, b, 0.5), { y0, box, fit } = around(M, N);
      way.forEach((q, i) => fit(out || i <= STEPS[0] ? q : between(N, q, 0.5) /* for the rest of that way the look may go over once, pan() */, 0.45)); let B = box.slice(), miss = 0.45; const body = (i: number, room: number) => { const p = him!.at[i]; fit({ x: p.x + him!.vx * 0.15, y: p.y, z: p.z + him!.vz * 0.15 }, room); }, fits = () => opening(box) <= most && Math.sin(y0 + (box[0] + box[1]) / 2) > 0.35 /* not for a look away from the goal */; cost += 2 * Math.max(0, opening(B) / most - 0.91);
      if (him) { body(HIPS, 0.3); if (fits()) { B = box.slice(); miss = 0.2; for (let i = 0; i < FLESH.length; i++) body(i, 0.15); if (fits()) { B = box; miss = 0; } } } const tan = clamp(opening(B), Math.tan((18 - portrait) * DEG), most);
      if (out) cost += 3 * (1 - smooth(0.15, 0.35, Math.sin(y0 + (B[0] + B[1]) / 2))); /* it still looks into the goal, wherever the ball comes to */ cost += miss + (0.025 + 0.04 * portrait) * Math.max(0, 46 - (F.BALL * 1080 * Math.max(1, 1 / aspect)) / (tan * Math.max(apart(M, N), apart(a, way[0])))); for (const m of men) if (m !== him && hypot(m.x - M.x, m.z - M.z) < R * 0.7 && Math.abs(wrapPi(Math.atan2(m.x - M.x, m.z - M.z) - y0 - (B[0] + B[1]) / 2)) < Math.atan(tan * aspect) + 0.1) cost += 0.15;
      if (cost < least) { least = cost; best = { a, b, N, yaw: (B[0] + B[1]) / 2, pitch: (B[2] + B[3]) / 2, tan, out }; }
    } };
    look(PLACES.TURNS, PLACES.HIGH); if (trip(best.a, best.b, 0, CROWDED.SHUT) >= CROWDED.SHUT) { look(CROWDED.TURNS, [...CROWDED.HIGH, ...CROWDED.ABOVE]); look(PLACES.TURNS, CROWDED.ABOVE); }
    /** and where it looks from there, step by step of the match and from where the lens is by then: also worked out only once, so that nothing of what the ball does turns it to and fro */
    const usual = (): Seat => {
      const q = best, [y0, p0] = this.look(between(q.a, q.b, 0.5), q.N);
      const yaw = y0 + q.yaw, pitch = p0 + q.pitch, T: number[] = [], lo: number[][] = [[], []], hi: number[][] = [[], []];
      // A strong return can get much closer to the moving lens than it was
      // at the line. Check the actual perspective at the ends of the glide
      // too. Set the framing once and keep the zoom fixed throughout.
      let tan = q.tan;
      const samples = flight(S, s, steps, until, 2).map((b, i) => {
        const t = when(i / 3), e = between(q.a, q.b, smooth(0, GLIDE, t)), [y, p] = this.look(e, b);
        const rim = F.BALL / apart(e, b), along = Math.cos(p) * Math.cos(y - yaw);
        const forward = along * Math.cos(pitch) + Math.sin(p) * Math.sin(pitch);
        const up = Math.sin(p) * Math.cos(pitch) - along * Math.sin(pitch);
        const side = Math.cos(p) * Math.sin(y - yaw);
        const height = (Math.abs(up) + rim) / (up > 0 ? 0.73 : 0.83);
        const width = (Math.abs(side) + rim) / (0.83 * aspect);
        tan = Math.max(tan, Math.max(height, width) / Math.max(0.1, forward));
        T.push(t); return { y: y0 + wrapPi(y - y0), p, rim };
      });
      tan = Math.min(tan, most, q.tan * 1.2);
      const wide = Math.atan(PAN.KEEP * tan * aspect);
      for (const { y, rim } of samples) {
        const w = Math.max(0.05, wide - rim); lo[0].push(y - w); hi[0].push(y + w);
      }
      const aim = pan(lo[0], hi[0], T, yaw);
      // At the sides of a wide picture the vertical angle is larger than
      // the elevation measured straight towards the ball.
      samples.forEach(({ y, p, rim }, i) => {
        const z = Math.cos(p) * Math.cos(y - along(aim, T[i])), h = Math.sin(p);
        const vertical = Math.atan2(h, z), margin = rim / Math.max(0.1, hypot(z, h));
        lo[1].push(vertical - Math.max(0.05, Math.atan(0.66 * tan) - margin));
        hi[1].push(vertical + Math.max(0.05, Math.atan(0.74 * tan) - margin));
      });
      return { ...q, tan, pans: [aim, pan(lo[1], hi[1], T, pitch)] };
    };
    // a man who stands, lies there already or only puts out a foot does not fly: for him the place above is the right one
    const save = foe.state === 'dive' ? foe.save : null; if (!him || !save || !LEAPS.has(save.kind) || foe.t > save.land + AIR.DOWN) return usual();
    const head = him.at[HEAD], hips = him.at[HIPS]; if (save.kind !== 'tip' && head.y - hips.y > AIR.LEAN * apart(head, hips)) return usual();
    const a = this.A.a[gk], I = a.view.rig.idx.chest, o = this.A.joint(a, I, V3()), front = this.A.joint(a, I, v, 0, 0, 1).sub(o).normalize();
    return soar({ way, N, on, early, men, aspect, most, opening, trip }, him, fall(him, foe.t, save, S.wet, way.length), { x: s * front.x, y: front.y, z: front.z }, Math.max(AIR.BALL, trip(best.a, best.b, 0, Infinity, early) + AIR.WORSE)) ?? usual();
  }
  private net: Seat | null = null; /** how far this lens has gone after a ball that nobody could foresee, sideways and up, radians */ private nudge = [0, 0];

  /** Where the ball and everybody were, frame by frame as in the recording of actors.ts: what a replay is about has to be known before it runs. It only goes back as far as the lens has looked on */
  private tape = new Tape(); /** the lens of the replay that is on, and the one that has been found for an angle: seen again it is the same */ private shown: Take | null = null; private views = new WeakMap<Take, Take>();
  private watch() {
    const { A, tape } = this; if (this.mode === 'replay' || !(A.total > tape.total)) return; if (A.total - tape.total > 8) { tape.total = A.total - 1; tape.cut(); } while (tape.total < A.total) tape.push(A.ball, A.a);
  }
  /** The angle as highlight.ts has it, or the same frames from where the story of this goal can be read, story.ts. By now everybody stands as in its first frame */
  private tell(k: Take | null): Take | null {
    if (!k) return null; let q = this.views.get(k); if (!q) { const was = this.shown, same = was?.over && was.from < k.from && strike(was) === strike(k); q = retell(this.tape, k, this.w.cam.aspect, (id) => this.A.a[id].view.root.rotation.y, same ? was : null); this.views.set(k, q); } return q;
  }

  /** clock: how fast the match runs right now, 1 = real time, less in slow motion */
  update(dt: number, S: Sim, time: number, clock = 1) {
    this.t += dt; this.watch(); this.pick(); const w = this.w, cam = w.cam, b = this.A.ball, P = this.P, L = this.L, t = this.t; let dof: [number, number, number] | null = null, hw = 26, hh = 20; const c = V3();
    /* a ball that has just gone out already has its restart, a corner or a goal kick: what is on the screen is still the kick before */ const set = S.phase !== 'dead' || this.snap ? S.set : null; this.free = set ? 0 : this.free + dt * clock;
    switch (this.mode) {
      case 'title': {
        const k = Math.floor(t / 7) % 3, u = (t % 7) / 7;
        if (k === 0) { const a = 0.5 + u * 0.5; P.set(Math.sin(a) * 44, 15 - u * 5, Math.cos(a) * 34); L.set(-6, 3.5, -8); this.fov = 46; }
        else if (k === 1) { P.set(9.5 - u * 5, 0.95 + u * 0.25, 7.2); L.set(-2.2 - u * 2, 1.35, -3); this.fov = 34; dof = [8.4, 6, 2.6]; }
        else { P.set(-38 + u * 8, 2.2 + u * 1.5, 20); L.set(-46, 5.5, -10); this.fov = 50; }
        c.set(L.x * 0.3, 0, 0); break;
      }
      case 'play': case 'end': {
        if (this.pano) { const { fov, half } = this.hall.update(dt, S, b, cam.aspect, clock, this.snap, P, L); this.fov = fov / widen(cam.aspect); c.set(L.x, 0, 0); hw = Math.min(44, half + 8); hh = 35; break; }
        const { wide, slim } = this.follow.update(dt, S, b, Math.min(this.zoom, 2), this.chance, cam.aspect, clock, this.snap, P, L); this.fov = FOV; c.set(L.x, 0, L.z - 4 - wide * 2); hw = (25 + wide * 8) * slim; hh = (21 + wide * 7) * slim; break;
      }
      case 'behind': {
        const k = S.pk; if (k) { // at the mark [14]: ball, taker, keeper and the whole goal side by side; after the strike one slow push in, whatever happens to the ball
          const q = lens(k.end, k.lens), u = smooth(0, 1.2, k.t), v = smooth(0, 0.5, k.t) * 0.3; P.set(q.x + k.end * u * 1.8, q.y, q.z); L.set(q.lx, lerp(q.ly, b.y, v), b.z * v); this.fov = 37; if (!S.so) this.pan(!S.set, 0.8); /* unless it comes back into play */ c.set(k.end * (F.HX - F.SPOT / 2), 0, 0); hw = 20; hh = 16; break;
        }
        const s = set, bx = s ? s.x : b.x, bz = s ? s.z : b.z, gx = this.setDir * F.HX, l = hypot(gx - bx, bz) || 1, ux = (gx - bx) / l, uz = -bz / l; if (s) { this.p0a.set(bx - ux * 7.6 - uz * 1.5, 2.35, bz - uz * 7.6 + ux * 1.5); this.l0a.set(bx + ux * l * 0.55, 0.75, bz + uz * l * 0.55); this.u0a.set(ux, 0.05, uz); this.long = l; this.aim = 0; this.near.set(0); this.settle(); }
        P.copy(this.p0a).addScaledVector(this.u0a, glide(this.free)); L.copy(this.l0a); this.fov = 37; const q = this.trail(!s && S.phase === 'dead'); let near = 0; if (!s) { L.lerp(q, 0.35 * smooth(0, 0.8, this.free)); near = this.chase(S, gx, q, dt * clock); } const wish = L.clone(), room = lerp(0.6, 0.8, near); this.pan(!s, room, q); if (this.shot) this.yields(S, wish, room, q, dt * clock); this.yaw = this.look(P, L)[0]; c.set((bx + gx) / 2, 0, bz / 2); hw = 20; hh = 16; break;
      }
      case 'corner': { // On the near side over the taker's shoulder, the whole box in front of him. A corner on the far side is looked at from this side too, the goal and the box between us: left stays left when the match camera takes over
        const s = S.set; if (s && s.kind === 'corner') { const sx = Math.sign(s.x), tx = sx * (F.HX - 7.5), tz = -Math.sign(s.z) * 1.5, l = hypot(tx - s.x, tz - s.z), ux = (tx - s.x) / l, uz = (tz - s.z) / l; if (s.z > 0) { this.p0a.set(s.x - ux * 14 + sx * 2.6, 4.7, s.z - uz * 14); this.l0a.set(tx, 0.8, tz); } else { this.p0a.set(sx * (F.HX - 25), 7.6, 17); this.l0a.set(sx * (F.HX - 3), 0.8, -5); } }
        const far = this.p0a.z < 40; P.copy(this.p0a); if (far) P.x += Math.sign(P.x) * 1.4 * smooth(0, 4, t); L.copy(this.l0a); this.fov = far ? 34 : 27; this.pan(!s); c.set(this.l0a.x, 0, far ? -4 : this.l0a.z + 6); hw = 17; hh = 20; break;
      }
      case 'law': { // frozen at the moment of the pass: along the line, the runner on the wrong side of it
        const r = 13.5 + this.lawS * 0.8 - Math.min(1.6, t * 0.8), a = 0.42; P.set(this.lawX - this.lawD * Math.sin(a) * r, 4.4, this.lawZ + Math.cos(a) * r); L.set(this.lawX + this.lawD * 0.6, 0.75, this.lawZ); this.fov = 34; c.copy(L); hw = 14; hh = 14; break;
      }
      case 'foul': { // down in the grass beside the man who was hit, the offender behind him
        const a = this.A.a[this.heroId].view.root.position, q = this.A.a[this.byId].view.root.position, dx = a.x - q.x, dz = a.z - q.z, l = hypot(dx, dz); let g = l > 0.3 ? Math.atan2(dx, dz) : 0; const s1 = Math.cos(g + 0.75), s2 = Math.cos(g - 0.75); g += s1 > s2 ? 0.75 : -0.75;      // of the two sides the one towards the main stand
        const k = this.snap ? 1 : 1 - Math.exp(-dt * 7), r = 4.9 + Math.min(1.5, l * 0.3) - Math.min(0.7, t * 0.5), m = clamp(0.5 - l * 0.06, 0.2, 0.5); P.lerp(V3(a.x + Math.sin(g) * r, 0.62, a.z + Math.cos(g) * r), k); L.lerp(V3(lerp(a.x, q.x, m), 0.72, lerp(a.z, q.z, m)), k); this.fov = 37; dof = [P.distanceTo(a), 3, 4]; c.copy(a); hw = 10; hh = 10; break;
      }
      case 'net': { // the instant after a goal: from the pitch through the open side, the ball on its way into the net and the man it beat. Its place is chosen once, seat(), and where it looks from there as well: the way of the ball has its place in that picture from the start, up, down, into the net and out again, and so has the fall of a keeper in the air, soar(). So it goes after neither of them. If a narrow window has no room for all of that its look goes over once, pan()
        const s = Math.sign(this.goalX) || 1, q = this.snap || !this.net ? (this.net = this.seat(S, s)) : this.net, e = between(q.a, q.b, smooth(0, GLIDE, t)); P.set(s * (F.HX + e.x), e.y, e.z); c.set(s * (F.HX + q.N.x), q.N.y, q.N.z);
        const r = P.distanceTo(c), [ny, np] = this.look(P, c), yaw = q.pans ? s * along(q.pans[0], t) : ny + s * q.yaw, pitch = q.pans ? along(q.pans[1], t) : np + q.pitch;
        // Off a leg or a glove the ball may still do what nobody could foresee: then the lens goes after it, softly, for it never gets near the edge, and one that comes towards the lens is large
        const [by, bp] = this.look(P, b), rim = q.air && !q.out ? 0 : F.BALL / P.distanceTo(b), [free, more] = AIR.FREE, k = this.snap ? 1 : 1 - Math.exp(-dt * 7), go = (i: number, d: number, half: number) => { const w = Math.max(0.05, Math.atan(free * half) - rim); return (this.nudge[i] = lerp(this.nudge[i], soft(d, w, w * more) - d, k)); };
        const y = yaw + go(0, wrapPi(yaw - by), q.tan * cam.aspect), p = pitch + go(1, pitch - bp, q.tan); L.set(P.x + Math.sin(y) * Math.cos(p) * r, P.y + Math.sin(p) * r, P.z + Math.cos(y) * Math.cos(p) * r); this.fov = (2 * Math.atan(q.tan)) / DEG / widen(cam.aspect); c.copy(L); hw = 14; hh = 12; break;
      }
      case 'hero': { // in front of him while he runs, closer when he stands: from the soles to the raised hands he always fits in, and whoever is going to jump has his room from the start
        const party = this.A.party instanceof Party ? this.A.party : null; if (party) { dof = this.cheer(party, dt, c); hw = 11; hh = 10; break; }
        const h = this.A.a[this.heroId], hp = h.view.root.position, I = h.view.rig.idx, q = V3(), lo = this.tall * 0.45, tn = this.tan(33), body: P3[] = []; let hi = Math.max(2.2, this.top), open = 1; for (const [n, up, down] of BODY) { this.A.joint(h, I[n], q); const a = q.y + up + this.tall * 0.75; hi = Math.max(hi, a); body.push({ x: q.x, y: a, z: q.z }, { x: q.x, y: Math.max(q.y - down, lo), z: q.z }); } this.A.joint(h, I.hips, c); this.A.joint(h, I.head, q); c.lerp(q, 0.35);
        this.hi = this.snap ? hi : damp(this.hi, hi, hi > this.hi ? 12 : 1.3, dt); const mid = (this.hi + lo) / 2, r = Math.max(3.4, (this.hi - lo) / 2 / (Math.tan(16.5 * DEG) * 0.85)) + lerp(1.2, 0.1, smooth(0, 3, t)) + hypot(h.vx, h.vz) * 0.06, k = this.snap ? 1 : 1 - Math.exp(-dt * 11), lead = this.snap ? 0 : 1 / 11; this.run.lerp(V3(h.vx, 0, h.vz), this.snap ? 1 : 1 - Math.exp(-dt * 8));
        L.set(lerp(L.x, c.x + this.run.x * lead, k), this.snap ? mid : damp(L.y, mid, 9, dt), lerp(L.z, c.z + this.run.z * lead, k)); P.y = clamp(lerp(lo, this.hi, 0.4), 0.5, 1.3) + 0.12 * smooth(0, 5, t); this.orbit(h.f + this.heroSide * (0.5 + 0.25 * Math.sin(t * 0.45)), r, dt);
        // whatever still touches the edge opens the lens a little
        const [y, p] = this.look(P, L); for (const w of body) { const [X, Y] = sees(P, y, p, tn, cam.aspect, w); open = Math.max(open, Math.abs(X) / 0.87, Math.abs(Y) / 0.87); }
        this.open = this.snap ? open : Math.max(open, damp(this.open, 1, 2, dt)); this.fov = Math.min(50, (2 * Math.atan(tn * this.open)) / DEG / widen(cam.aspect)); dof = [P.distanceTo(hp), 3.4, 3.6]; c.copy(hp); hw = 11; hh = 10; break;
      }
      case 'face': { // close enough to see what he thinks
        const a = this.A.a[this.faceId], I = a.view.rig.idx, sd = this.faceSide, g = a.f + sd * (0.52 - Math.min(0.26, t * 0.2)), R = 1.14 - Math.min(0.24, t * 0.22); this.A.joint(a, I.head, c, 0, 0.07, 0.03); P.set(c.x + Math.sin(g) * R, c.y - 0.13, c.z + Math.cos(g) * R); L.set(c.x + Math.cos(g) * sd * 0.11, c.y + 0.02, c.z - Math.sin(g) * sd * 0.11); this.fov = 31; dof = [R, 0.45, 3.4]; hw = hh = 7; break;
      }
      case 'react': { // from the belt up, wherever his head is
        const a = this.A.a[this.heroId], hp = a.view.root.position, g = a.f + this.heroSide * (0.55 - Math.min(0.2, t * 0.08));
        // Keep the tracking shot relative to the runner. Smoothing his whole
        // stride puts a sprinting winner in front of the plane of focus.
        const runner = S.so?.stage === 'after' && S.so.how === 'goal' && S.pk?.taker.id === this.heroId ? S.pk.taker : null;
        const r = 2.7 - Math.min(0.55, t * 0.28) + (runner && S.so?.won === runner.team ? 0.6 : 0);
        if (runner && !this.snap) {
          const dx = runner.vx * dt * clock, dz = runner.vz * dt * clock;
          P.x += dx; P.z += dz; L.x += dx; L.z += dz;
        }
        this.A.joint(a, a.view.rig.idx.head, c);
        const y = this.snap ? c.y : Math.max(damp(L.y + 0.16, c.y, 5, dt), c.y - 0.27), k = this.snap ? 1 : 1 - Math.exp(-dt * 8);
        P.lerp(V3(hp.x + Math.sin(g) * r, Math.max(0.45, y * 0.86), hp.z + Math.cos(g) * r), k); clear(P);
        L.x = lerp(L.x, c.x, k); L.z = lerp(L.z, c.z, k); L.y = y - 0.16;
        this.fov = 34; dof = [runner ? P.distanceTo(c) : r, 0.9, 3.4]; hw = hh = 8; break;
      }
      case 'row': { // two men chest to chest, seen from the side
        const a = this.A.a[this.heroId].view.root.position, q = this.A.a[this.byId].view.root.position, dx = q.x - a.x, dz = q.z - a.z, l = hypot(dx, dz) || 1, s = dx > 0 ? 1 : -1, k = this.snap ? 1 : 1 - Math.exp(-dt * 5), r = 3.7 - Math.min(0.5, t * 0.3); P.lerp(V3((a.x + q.x) / 2 - (dz / l) * s * r + 0.5, 1.28, (a.z + q.z) / 2 + (dx / l) * s * r), k); L.lerp(V3((a.x + q.x) / 2, 1.34, (a.z + q.z) / 2), k); this.fov = 33; dof = [r, 1.1, 3.6]; c.copy(L); hw = hh = 9; break;
      }
      case 'ref': { const q = this.A.a[this.refId], r = q.view.root.position, f = q.f, R = this.refR - Math.min(0.5, t * 0.16); P.set(r.x + Math.sin(f + this.refA) * R, 1.55 - this.refUp * 0.35, r.z + Math.cos(f + this.refA) * R); L.set(r.x, 1.62 + this.refUp * 0.42, r.z); this.fov = 32; dof = [R, 1.8, 4]; c.copy(r); hw = 9; hh = 9; break; }
      case 'replay': { // the rail and the turns were worked out beforehand, highlight.ts; sharp is what it looks at
        const k = this.snap || !this.shown ? (this.shown = this.tell(this.take)) : this.shown; if (k) { this.fov = (2 * Math.atan(k.at(this.frame, P, L))) / DEG / widen(cam.aspect); const q = P.distanceTo(L); dof = [q, 3 + q * 0.22, 3.2]; } c.copy(b); hw = 15; hh = 13; break;
      }
      case 'parade': { // parade.ts has worked it out. The stands are whole all around: on the grass there is no side the lens may not look to
        const e = this.eye; if (e) { P.set(e.p.x, e.p.y, e.p.z); L.set(e.l.x, e.l.y, e.l.z); clear(P); this.fov = e.fov; dof = e.dof; } c.set(lerp(P.x, L.x, 0.75), 0, lerp(P.z, L.z, 0.75)); hw = hh = clamp(5 + P.distanceTo(L), 11, 24); break;
      }
    }
    if (this.mode === 'end') { P.y += Math.min(t, 12) * 0.6; this.fov = 34; }
    this.snap = false; const E = this.E, G = this.G, ex = E.x, ey = E.y, ez = E.z, gx = G.x, gy = G.y, gz = G.z; let u = 1; if (this.ease > 0) { u = this.swing(dt); if (u < 0.6) dof = null; } else { E.copy(P); G.copy(L); this.fovE = this.fov; }
    if (this.still) { this.vE.set(0, 0, 0); this.vG.set(0, 0, 0); this.still = false; } else if (dt > 0) { this.vE.set(E.x - ex, E.y - ey, E.z - ez).divideScalar(dt).clampLength(0, 30); this.vG.set(G.x - gx, G.y - gy, G.z - gz).divideScalar(dt).clampLength(0, 30); }
    this.trauma = Math.max(0, this.trauma - dt * 1.7); this.punch = damp(this.punch, 0, 5, dt); this.push = this.mode === 'play' ? damp(this.push, this.punch * 0.25, 9, dt) : this.punch; /* a strike in open play is felt, but it does not take the picture away; nor does it shake a lens that is on its way */ const jolt = this.trauma * this.trauma, q = (this.pano ? Math.min(CALM, jolt) : jolt) * (1 - 2.8 * u * (1 - u)), r = E.distanceTo(G) * this.nearer * 0.012; this.n += dt * 31; const N = (o: number) => Math.sin(this.n * 1.13 + o * 9.1) * 0.6 + Math.sin(this.n * 2.31 + o * 3.7) * 0.4;
    const hand = this.mode === 'hero' || this.mode === 'foul' || this.mode === 'ref' || this.mode === 'behind' || this.mode === 'react' || this.mode === 'row' ? 0.011 : this.mode === 'face' || this.mode === 'parade' ? 0.004 : 0; cam.position.set(E.x + N(1) * q * r * 1.4 + Math.sin(time * 0.9) * hand, Math.max(0.25, E.y + N(2) * q * r * 1.4 + Math.sin(time * 1.27) * hand), E.z + N(3) * q * r); cam.up.set(N(4) * q * 0.045, 1, 0).normalize();
    cam.near = 0.12 + 10.3 * (this.mode === 'corner' ? (P.z > 40 ? 1 : 0) : Math.max(this.pano ? smooth(0.75, 1, u) : 0, u < 1 && this.stand ? smooth(0.75, 0, u) : 0));     /* a corner on the near side is filmed from inside the stand: the near plane cuts the rows in front away. The panorama has nothing within fifty metres, and so far away the lines need all the depth there is to lie still on the grass */
    cam.lookAt(G); if (this.mode === 'face') cam.rotateZ(-0.09 * this.faceSide); cam.fov = this.fovE * (1 - this.push * 0.22) * widen(cam.aspect); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    w.nearCut = cam.position.z > LED.side - 0.2; /* whatever the shot: only a lens that is behind the near boards has anything of that stand in its way */ w.focusShadows(c, hw, hh);
    if (dof) w.post.setDof(true, dof[0], dof[1], dof[2]); else w.post.setDof(false);
  }
  private p0a = V3(); private l0a = V3(); private u0a = V3();
}
