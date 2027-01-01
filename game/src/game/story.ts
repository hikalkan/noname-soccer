import { clamp, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import { F } from './field.ts';
import { flight, sees, shrouded, Take, type Lost, type P3, type Tape } from './highlight.ts';
import { entered, frame, inNet, net, netRoof, type Turn } from './mouth.ts';

/*
 * What made the goal, and is the replay seen from where that can be read? highlight.ts looks for the best view of a strike. When the ball was turned on its way, came back from the keeper or was played
 * to the scorer, that view may look along the very way that explains the goal. Then the same frames, as slow as before, are seen from another place. No cut more, and a plain shot stays as it is.
 * It only reads the tape: no dice, no clock. The same goal always gets the same lens.
 */

/** turned = somebody or the post has changed the way of the shot, rebound = it came back from the keeper, a leg or the post first, assist = one of his own played it to him, shot = none of these */
export type Plot = 'shot' | 'turned' | 'rebound' | 'assist';
/** hit = the strike, line = all of the ball is in, at = the frame that explains the goal, all of them on the tape; who = the scorer, by = who turned the ball at that moment, -1 = the wood or nobody; s = which goal; x, z = how the ball came to whoever or whatever has turned it, metres in a frame */
export interface Story { plot: Plot; hit: number; line: number; at: number; who: number; by: number; s: number; x: number; z: number }

/** players on the tape, eleven and eleven, the first of each is the keeper; the officials come after them */
const MEN = 22, SIDE = 11;
/** frames before and after a touch that show which way the ball came and went */
const LEG = 4;
/** by how much of its pace a ball has to change for a turn, and for one that comes back from a leg: off that a pass may have come as well, off gloves and wood every turn counts */
const TURN = 0.35, BACK = 0.6;
/** frames: a turn sooner after the strike than SOON is one with it, and what came back longer before it than RECENT is another story */
const SOON = 4, RECENT = 49;
/** metres from the middle of him: so near to the ball is whoever has turned it, also with the boot of a slide (RESCUE in rescue.ts), a keeper with his GLOVES at full stretch (SPAN in keeper.ts), and so far has a pass come at least */
const TOUCH = 1.3, GLOVES = 1.6, PASS = 5;
/** metres in a frame, 5, 10 and 18 m/s: slower than SLOW nobody sees a turn, and slower than SHOT it was no shot: he has tackled or dribbled it, and it does not come back from him. From outside the area it has to be as fast as HARD, and no more than WIDE metres past the post: anything else may have been a pass */
const SLOW = 5 / 60, SHOT = 10 / 60, HARD = 18 / 60, WIDE = 1.5;
/** metres in a frame, 14 m/s: no foot takes a ball along as fast as that (Sim.moveBall). One that is, and was not even half as fast in the steps before, has been struck there */
const STRUCK = 14 / 60;
/** metres between ball and wood on the way that leads to it. A ball that has just left a glove is drawn up to a hand beside its way (`beaten` in actors.ts), so it is LOOSE where nobody else can have turned it */
const WOOD = 0.06, LOOSE = 0.25;
/** The last metres before the goal once more, as the match has worked them out (onward). CLOSE = metres from the line where that begins, AHEAD = so many frames each time, HEARD = m/s into the wood from which the match speaks of it (Sim.fly).
 *  BENDS = metres: weight, spin and a swimming ball change a step by less than that, turf by more. SAME = so far beside the tape, as a share of a step, it is still the same way, LIKE = and so far may one be that is only the nearer of two */
const CLOSE = 2, AHEAD = 3, HEARD = 3, BENDS = 0.02, SAME = 0.15, LIKE = 0.5;
/** A picture is taken somewhere between two steps of the match (Actors.update), and the tape does not say where: so much of the step may be left after it. 0 = right at its end */
const RESTS = [0, 0.2, 0.4, 0.6, 0.8];
/** frames: a pass longer ago than that is not looked for */
const AGO = 180;

const mates = (a: number, b: number) => a < SIDE === b < SIDE;
/** The frame of the strike: film() in highlight.ts lets the tape run slowest around it, from 5 frames before until 4 after */
export function strike(k: Take): number {
  let slow = 0, last = 0; for (let i = 1; i < k.n; i++) { const d = k.clock[i] - k.clock[i - 1]; if (d > slow * 1.001) slow = d; if (d > slow * 0.999) last = i; } return k.from + last - 4;
}
/** the man closest to the ball in this frame, and how far he is from it */
function nearest(T: Tape, f: number, may: (id: number) => boolean = () => true): [number, number] {
  const b = T.ball(f); let id = -1, least = Infinity; for (let i = 0; i < MEN; i++) if (may(i)) { const [x, z] = T.man(f, i), d = hypot(x - b.x, z - b.z); if (d < least) { least = d; id = i; } } return [id, least];
}
/** Who has touched the ball in the step into frame f, and how many metres were missing for that: above 0 nobody has got there. In one step a hard shot flies half a metre and gloves or a boot come to meet it, so it counts how near the two were to each other on the way and not where they had been before it */
function toucher(T: Tape, f: number, may: (id: number) => boolean = () => true): [number, number] {
  const a = T.ball(f - 1), b = T.ball(f); let id = -1, least = Infinity; for (let i = 0; i < MEN; i++) if (may(i)) {
    const [px, pz] = T.man(f - 1, i), [qx, qz] = T.man(f, i), x = a.x - px, z = a.z - pz, vx = b.x - qx - x, vz = b.z - qz - z, u = clamp(-(x * vx + z * vz) / (vx * vx + vz * vz || 1), 0, 1), short = hypot(x + vx * u, z + vz * u) - (i % SIDE ? TOUCH : GLOVES); if (short < least) { least = short; id = i; }
  }
  return [id, least];
}
/** Who struck it. At a volley or in a duel a rival may stand nearer to the ball than the scorer: he counts only if none of the others is anywhere near it. The side that attacks is the one whose keeper is further from this goal */
function scorer(T: Tape, hit: number, s: number): number {
  const home = s * T.man(hit, 0)[0] < s * T.man(hit, SIDE)[0], [own, d] = nearest(T, hit, (i) => i < SIDE === home); return d < 2.5 ? own : nearest(T, hit)[0];
}
/** What the step into frame f has done to the ball: turn = how much it goes another way afterwards, pace = how fast it came and x, z = which way, all of them metres in a frame; boot = the frame in which it was struck, if that was only just before it, otherwise -1; wood = it was post or bar, and nothing else */
interface Touch { f: number; turn: number; pace: number; x: number; z: number; boot: number; wood?: boolean }
/** Has somebody struck it in one of the last three steps before frame f? Boot and ball are together for one step, and before that it only rolled along with him: then the way it came begins there, and whoever asks for the last LEG frames finds a ball that stands still. The frame, or -1 */
function struck(T: Tape, f: number, since: number): number {
  if (f - LEG - 1 < since) return -1; const v: number[] = []; for (let i = f - LEG; i <= f; i++) { const a = T.ball(i - 1), b = T.ball(i); v.push(hypot(b.x - a.x, b.z - a.z)); }
  for (let i = LEG; i > 1; i--) if (Math.min(...v.slice(i)) > Math.max(STRUCK, 2 * Math.max(...v.slice(0, i)))) return f - LEG + i - 1; return -1;
}
/** The step itself belongs to neither way, so right at the touch the difference is larger than one step sooner or later. Only if the ball was struck in the step before there is no other: then it is the way it came, as far as it got.
 *  since, until = the first and the last frame that count, goal = the frame of the goal: that step ends in the middle as soon as the ball is in (Sim.goalCheck), and a picture between two steps puts some of it into the step before. A ball that seems to lose half its pace there has lost none of it */
function change(T: Tape, f: number, since: number, until: number, goal = Infinity): Touch {
  const boot = struck(T, f, since), n = boot < 0 ? Math.min(LEG, f - 1 - since) : Math.max(1, f - 1 - boot), end = boot === f - 1 ? f : f - 1; let m = Math.min(LEG, until - f), less = 0; if (n < 1 || m < 1) return { f, turn: 0, pace: 0, x: 0, z: 0, boot };
  // the short steps are left out if there are two others, otherwise nobody knows by how much they are short: what counts is the least that it may have changed
  if (f < goal && f + m >= goal - 1) { if (goal - f > 3) m = goal - 2 - f; else less = 0.5; }
  const a = T.ball(end - n), b = T.ball(end), c = T.ball(f), d = T.ball(f + m), X = d.x - c.x, Z = d.z - c.z; let x = (b.x - a.x) / n, z = (b.z - a.z) / n; const q = less ? clamp((X * x + Z * z) / (X * X + Z * Z || 1), 1 / m, 1 / (m - less)) : 1 / m;
  if (boot >= 0) { const k = Math.max(1, (hypot(X, Z) * q) / hypot(x, z)); x *= k; z *= k; } // the step that was cut short at his leg does not show all of its pace, but nobody's leg makes it faster (deflection.ts)
  return { f, turn: hypot(X * q - x, Z * q - z), pace: hypot(x, z), x, z, boot };
}
/** Does the netting hold it? Side and roof begin right behind the wood: into the corner a ball is in the net before it has flown a LEG, and that turns every ball and explains no goal */
const netted = (b: P3) => {
  const u = Math.abs(b.x) - F.HX, touch = F.BALL + 0.03;
  return u > 0 && (u + touch >= F.GD || b.y + touch >= netRoof(u, b.z) || Math.abs(b.z) + touch >= F.GW);
};
/** Does the step into frame f take it onto post or bar? It has to fly at the wood itself: right behind it is the netting, and near it goes every ball into the corner */
function wood(T: Tape, f: number, gap = WOOD): boolean {
  const a = T.ball(f - 2), b = T.ball(f - 1), side = Math.sign(b.x), post = Math.sign(b.z), x = side * b.x - F.HX, vx = side * (b.x - a.x), meets = (y: number, vy: number) => { const u = clamp(-(x * vx + y * vy) / (vx * vx + vy * vy || 1), 0, 1.1); return hypot(x + vx * u, y + vy * u) < F.BALL + F.POST + gap; };
  return (b.y < F.GH + 0.2 && meets(post * b.z - F.GW, post * (b.z - a.z))) || (post * b.z < F.GW + 0.2 && meets(b.y - F.GH, b.y - a.y));
}

const plus = (a: P3, b: P3, k = 1): P3 => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k }), size = (a: P3) => hypot(a.x, a.y, a.z);
/** metres from p to the straight way from a to b */
function beside(p: P3, a: P3, b: P3): number { const w = plus(b, a, -1), q = plus(p, a, -1); return size(plus(q, w, -clamp((q.x * w.x + q.y * w.y + q.z * w.z) / (w.x * w.x + w.y * w.y + w.z * w.z || 1), 0, 1))); }

/** How the ball comes to the step into frame f. v = its last step on the tape and bend = by how much every step changes, metres in a frame, pace = how fast it is over the grass.
 *  beat = it flies straight on, but its steps are not even: a screen with more or fewer pictures than the match has steps does that (144 Hz, 30 Hz). Such a tape knows where the ball went, but not when */
interface Lead { v: P3; bend: P3; pace: number; beat: boolean }
function lead(T: Tape, f: number): Lead {
  const a = T.ball(f - 3), b = T.ball(f - 2), c = T.ball(f - 1), v = plus(c, b, -1), bend = plus(v, plus(b, a, -1), -1); if (size(bend) <= BENDS) return { v, bend, pace: hypot(v.x, v.z), beat: false };
  const both = plus(c, a, -1), along = (bend.x * both.x + bend.y * both.y + bend.z * both.z) / (both.x * both.x + both.y * both.y + both.z * both.z || 1), beat = size(plus(bend, both, -along)) <= BENDS, w = beat ? { x: both.x / 2, y: both.y / 2, z: both.z / 2 } : v;
  return { v: w, bend: { x: 0, y: 0, z: 0 }, pace: hypot(w.x, w.z), beat };
}
/** The next steps of the ball once more, from where it was before frame f: what was left of the last one (RESTS), then each of them in two halves, off post and bar and into the netting, as in Sim.moveBall. The goal ends its step after the half that has brought the ball in. wood = false: as if only the net were there.
 *  way = where it was on the tape, and then at the end of every step; hit = the step into frame f or the next one, if it runs into the wood there */
function onward(T: Tape, f: number, { v, bend }: Lead, rest: number, wood: boolean): { way: P3[]; hit: Touch | null } {
  const c = T.ball(f - 1), b = { ...c, vx: (v.x + bend.x * rest) * 60, vy: (v.y + bend.y * rest) * 60, vz: (v.z + bend.z * rest) * 60 }, way: P3[] = [c]; let open = Math.abs(c.x) < F.HX + F.BALL, hard = 0, hit: Touch | null = null;
  const bow = (k: number) => { b.vx += bend.x * k * 60; b.vy += bend.y * k * 60; b.vz += bend.z * k * 60; }, stop = () => way.push({ x: b.x, y: b.y, z: b.z });
  /** flies so much of a step. True = that was the goal */
  const fly = (part: number): boolean => {
    const h = part / 60, from: Turn = { x: b.x, y: b.y, z: b.z, left: h }, before = Math.abs(b.x) <= F.HX, was = inNet(from); b.x += b.vx * h; b.y = Math.max(F.BALL, b.y + b.vy * h); b.z += b.vz * h;
    if (wood) hard = Math.max(hard, frame(from, b, h)); if (Math.abs(b.x) > F.HX) net(from, b, before ? entered(from, b) : was);
    if (!open || Math.abs(b.x) < F.HX + F.BALL || !inNet(b)) return false; open = false; return true;
  };
  if (rest) fly(rest); stop(); bow(0.25); for (let i = 0; i <= AHEAD; i++) {
    const x = b.vx / 60, z = b.vz / 60; hard = 0; for (let half = 0; half < 2; half++) { bow(0.5); if (fly(0.5)) break; } stop();
    if (!hit && hard > HEARD) hit = { f: f + i, turn: hypot(b.vx / 60 - x, b.vz / 60 - z), pace: hypot(x, z), x, z, boot: -1, wood: true }; if (wood && i && !hit) break;
  }
  return { way, hit };
}
/** How near such a way comes to the tape, metres in the mean, with the rest of a step that suits it best. Up to frame `free` the ball has to be there in time. From there on it only has to be on that way, a step sooner or later: the goal has cut a step short, and then its clock runs as it likes (goalbeat.ts).
 *  With wood only ways count that run into it: if the one right from the picture does not, none does */
function fits(T: Tape, f: number, L: Lead, wood: boolean, free: number): { off: number; hit: Touch | null } {
  let off = Infinity, hit: Touch | null = null; for (const rest of RESTS) {
    const { way: w, hit: h } = onward(T, f, L, rest, wood); if (wood && !h) { if (!rest) break; continue; }
    let sum = 0; for (let i = 0; i < AHEAD; i++) { const p = T.ball(f + i), a = w[i + 1], b = w[i + 2]; sum += f + i < free ? size(plus(p, plus(a, plus(b, a, -1), 1 - rest), -1)) : Math.min(beside(p, w[i], a), beside(p, a, b), beside(p, b, w[i + 3])); }
    if (sum / AHEAD < off) { off = sum / AHEAD; hit = h; }
  }
  return { off, hit };
}
/** In front of goal there is no time for a way and another one after it: off the post the ball is over the line in the same step and in the netting in the next one. But where it was and how it came says where it had to go, with the wood and without it, and the tape says which of the two it was.
 *  rings = it has run into the wood, in the step into frame f or in the next one. Only what the way before really leads to, so the net never rings. Wood always sends a ball another way, so it is the way alone that tells, however the pictures fell between the steps */
function rings(T: Tape, f: number): Touch | null { const L = lead(T, f), { off, hit } = fits(T, f, L, true, 0); return hit && off < LIKE * L.pace && off < fits(T, f, L, false, 0).off ? hit : null; }
/** it has gone the way it goes when nobody and nothing but the net has touched it, and up to frame `free` in time as well */
function clear(T: Tape, f: number, free: number): boolean { const L = lead(T, f); return fits(T, f, L, false, L.beat ? 0 : free).off < SAME * L.pace; }

/** The touches from frame a to b: the steps that have changed the ball more than the two before and after them. since, until, goal as above. A strike parts what came before it from what comes after it: the boot that sends it off does not hide the leg that stops it in the very next step */
function touches(T: Tape, a: number, b: number, since: number, until: number, goal?: number): Touch[] {
  const L: Touch[] = []; for (let f = a - 2; f <= b + 2; f++) L.push(change(T, f, since, until, goal));
  return L.slice(2, -2).filter((t, i) => t.turn > 0 && L.slice(i, i + 5).every((o) => o.turn <= t.turn || (t.boot < 0 ? o.boot >= t.f : o.boot !== t.boot)));
}

/** The last one who has played the ball before the scorer had it, if he is one of his own: the frame, or -1. A rival in between has ended it, but in a duel he may stand a hand nearer to the ball than the man who plays it */
function pass(T: Tape, hit: number, who: number): number {
  for (const { f, turn, pace } of touches(T, Math.max(T.first + LEG, hit - AGO), hit - LEG, T.first, hit - 1).reverse()) {
    if (turn < SLOW || turn < TURN * pace) continue; const [id, short] = toucher(T, f); if (short > 0 || id === who) continue;
    return toucher(T, f, (i) => i !== who && mates(i, who))[1] < short + 0.5 ? f : -1;
  }
  return -1;
}

/** what the frames of this replay tell */
export function read(T: Tape, k: Take): Story {
  const hit = strike(k), line = k.from + k.over, s = Math.sign(T.ball(line).x) || 1, who = scorer(T, hit, s), t: Story = { plot: 'shot', hit, line, at: hit, who, by: -1, s, x: 0, z: 0 };
  let free = hit; while (free < line + LEG && !netted(T.ball(free + 1))) free++; // the last frame in which the ball flies as it was sent
  /** whose boot it was that has just sent it off: one of his side, or he himself. He is still next to it, but it is not he who turns it */
  const sender = (boot: number) => (boot < 0 ? -1 : nearest(T, boot, (i) => mates(i, who))[0]);
  /** the hardest of these touches, if it was somebody else's or the wood. Nothing in the air turns by itself: what has turned with nobody near it, but close to the frame of the goal, has come off that */
  const seek = (plot: Plot, L: Touch[], may: (id: number, q: Touch) => boolean = () => true) => {
    let most = 0; for (const q of L) {
      const { f, turn, pace } = q; if (turn <= most || pace < SLOW || turn < TURN * pace) continue; const own = sender(q.boot), [id, short] = toucher(T, f, (i) => i !== own), post = q.wood || wood(T, f) || (short > 0 && wood(T, f, LOOSE)); if ((!post && (short > 0 || id === who)) || !may(post ? -1 : id, q)) continue; most = turn; Object.assign(t, { plot, at: f, by: post ? -1 : id, x: q.x, z: q.z });
    }
    return most > 0;
  };
  // on the last metres only the wood the way leads to, and what the tape does not explain without anybody
  const close = (f: number) => s * T.ball(f - 1).x > F.HX - CLOSE, rung: Touch[] = []; for (let f = hit + SOON; f <= line; f++) { const q = close(f) ? rings(T, f) : null; if (q && q.f <= line) rung.push(q); }
  /** Was there nothing in the step into frame f? A man may only take the pace off the ball, so for him the time counts as well, as long as it is not in; for the wood only its way, and nothing if it has just rung.
   *  Between two steps the goal is seen a frame late, and the step it has cut short is already part of the way that leads there: then the frame before knows better */
  const alone = (f: number, man: boolean) => { if (!close(f) || (!man && rung.some((q) => Math.abs(q.f - f) < 2))) return false; const until = man ? line - 1 : 0; return clear(T, f, until) || (f === line && clear(T, f - 1, until)); };
  if (seek('turned', [...touches(T, hit + SOON, line, hit, free, line), ...rung], (id, q) => !!q.wood || !alone(q.f, id >= 0))) return t;
  /** The scorer was not so near that it may have been his own touch, unless it was he who has just struck it. And it was a ball the wood or this keeper has sent back, from wherever it came: a cross he has fisted away as well. Off the leg of a rival it has to have been a shot at this goal.
   *  Blocked right at the boot it is known which way it was struck: if that was at the goal, it may also have slipped off the leg that was in its way */
  const gk = who < SIDE ? SIDE : 0, back = (id: number, { f, turn, pace, x, z, boot }: Touch) => {
    const b = T.ball(f - 1), [mx, mz] = T.man(f, who), near = s * b.x > F.HX - F.BOXX; if (pace < SHOT || (sender(boot) !== who && hypot(b.x - mx, b.z - mz) < TOUCH)) return false; if (id < 0 || id === gk) return near;
    const aimed = Math.abs(b.z + (z / x) * (s * F.HX - b.x)) < F.GW + WIDE, comes = turn > BACK * pace; return !mates(id, who) && s * x > 0 && (near ? (boot < 0 ? comes : aimed) : comes && aimed && pace > HARD);
  };
  if (seek('rebound', touches(T, Math.max(k.from + LEG, hit - RECENT), hit - 6, T.first, hit - 1), back)) return t;
  const from = pass(T, hit, who); if (from >= 0) { const at = Math.max(k.from, from), b = T.ball(at), [x, z] = T.man(at, who); if (hypot(b.x - x, b.z - z) > PASS) { t.plot = 'assist'; t.at = at; } } return t;
}

/** How well a lens shows it, 0..1. A turn: how far the ball ends up in the picture from where it would have gone. A pass: how far it comes across the picture instead of along the look */
export function plain(T: Tape, k: Take, t: Story, aspect: number): number {
  if (t.plot === 'shot') return 1; if (t.plot === 'assist') { const e = k.eye(t.hit - k.from), a = T.ball(t.at), b = T.ball(t.hit); return smooth(0.1, 0.9, Math.abs(wrapPi(Math.atan2(a.x - e.x, a.z - e.z) - Math.atan2(b.x - e.x, b.z - e.z)))); }
  const n = Math.min(8, t.line + LEG - t.at), i = clamp(t.at + n - k.from, 0, k.n - 1), b = T.ball(t.at - 1), see = (p: P3) => sees(k.eye(i), k.yaw[i], k.pitch[i], k.tan[i], aspect, p), [x, y] = see(T.ball(t.at + n)), [v, w] = see({ x: b.x + t.x * (n + 1), y: b.y, z: b.z + t.z * (n + 1) });
  return smooth(0.05, 0.6, hypot((x - v) * Math.min(aspect, 16 / 9), y - w));
}

// ------------------------------------------------------------------ the other place
/** the frames of a replay, taken from the tape once for all the places that are tried */
interface Reel { ball: P3[]; men: [number, number][][] }
/** post, side or roof of the goal between the lens and a ball that is in */
const barred = (e: P3, b: P3, s: number) => { if (s * b.x < F.HX + 0.06) return false; const u = (s * F.HX - e.x) / (b.x - e.x); return Math.abs(lerp(e.z, b.z, u)) > F.GW - 0.14 || lerp(e.y, b.y, u) > F.GH - 0.14; };
/** nobody comes nearer to the lens than that, metres: app.ts leaves whoever does out of the picture (1.6) */
const ROOM = 1.8;
/** rad/s on the screen: no other place makes the lens turn faster, nor change that by more than JOLT from one frame to the next */
const FAST = 1.9, JOLT = 0.12;
/** How much of the ball man m hides from a lens at e, 0..1. The tape has only where his feet are: whoever heads the ball is up there with it, and a keeper after the shot is stretched out */
function covers(t: Story, f: number, m: number, [x, z]: [number, number], e: P3, b: P3): number {
  const dx = b.x - e.x, dz = b.z - e.z, l = hypot(dx, dz), on = ((x - e.x) * dx + (z - e.z) * dz) / l, off = Math.abs((x - e.x) * dz - (z - e.z) * dx) / l; if (on < 0.3 || on > l - 0.2 || off > 1) return 0;
  // the look passes him at his legs, his trunk or his head, each as wide as it is, or goes over him
  const y = lerp(e.y, b.y, on / l), up = m === t.who && Math.abs(f - t.hit) < 4, wide = (y < 0.95 ? 0.24 : y < 1.62 ? 0.34 : 0.17) + (m % SIDE === 0 && f > t.hit ? 0.45 : 0); return y < 2.05 || up ? 1 - smooth(wide - 0.05, wide + 0.15, off) : 0;
}
/** seconds on the screen in which the ball is behind somebody, at the moments that count twice as much. Beyond `most` nobody asks how much more it is */
function hidden(R: Reel, k: Take, t: Story, most = Infinity): number {
  let sum = 0; for (let i = 0; i < k.n - 1 && k.from + i < t.line + 9 && sum <= most; i += 2) {
    const f = k.from + i, e = k.eye(i), b = R.ball[i], men = R.men[i], key = Math.min(Math.abs(f - t.at), Math.abs(f - t.hit), Math.abs(f - t.line)) < 5; let part = 0; for (let m = 0; m < men.length; m++) part = Math.max(part, covers(t, f, m, men[m], e, b));
    sum += (key ? 2 : 1) * part * (k.clock[Math.min(i + 2, k.n - 1)] - k.clock[i]);
  }
  return sum;
}
/** does somebody come so close to this rail that he would vanish? How high it is makes no difference */
function crowded(R: Reel, k: Take): boolean {
  for (let i = 0; i < k.n; i += 3) { const e = k.eye(i); for (const [x, z] of R.men[i]) { const dx = x - e.x, dz = z - e.z; if (dx * dx + dz * dz < ROOM * ROOM) return true; } } return false;
}
/** Can the ball not be seen from it, wherever the lens looks? Post or netting is in front of it, or at the strike the scorer himself */
function blind(R: Reel, k: Take, t: Story): boolean {
  for (let i = 0; i < k.n; i++) { const f = k.from + i, e = k.eye(i), b = R.ball[i]; if (barred(e, b, t.s) || (Math.abs(f - t.hit) < 4 && covers(t, f, t.who, R.men[i][t.who], e, b) > 0.5)) return true; } return false;
}
/** can the eye follow the turns of the lens? */
function steady(k: Take): boolean {
  let was = 0; for (let i = 1; i < k.n; i++) { const v = (k.yaw[i] - k.yaw[i - 1]) / (k.clock[i] - k.clock[i - 1]); if (Math.abs(v) > FAST || (i > 1 && Math.abs(v - was) > JOLT)) return false; was = v; } return true;
}
/** is the ball in the picture all the time, and at the strike the scorer from head to foot? */
function holds(R: Reel, k: Take, t: Story, aspect: number): boolean {
  for (let i = 0; i < k.n; i++) {
    const e = k.eye(i), out = (q: P3, h: number) => { const [x, y, d] = sees(e, k.yaw[i], k.pitch[i], k.tan[i], aspect, q); return d < 0.5 || Math.abs(x) > 0.93 || Math.abs(y) > h; }; if (out(R.ball[i], 0.84)) return false;
    if (Math.abs(k.from + i - t.hit) < 8) { const [x, z] = R.men[i][t.who]; if (out({ x, y: 0, z }, 0.88) || out({ x, y: 2, z }, 0.88)) return false; }
  }
  return true;
}
/** No corners in a movement: twice the mean of what is on `w` seconds before and after. Seconds on the screen, not frames of the tape: those fly by in the run-up and all but stand still at the strike, and the eye only knows the screen */
function calm(k: Take, a: Float32Array, w: number) {
  const c = k.clock, n = k.n, sum = new Float64Array(n); for (let p = 0; p < 2; p++) {
    const q = a.slice(); for (let i = 1; i < n; i++) sum[i] = sum[i - 1] + ((q[i] + q[i - 1]) / 2) * (c[i] - c[i - 1]);
    /** all of it up to second s; before the first and after the last frame it stands still */
    const upTo = (s: number) => { if (s <= 0) return q[0] * s; if (s >= k.secs) return sum[n - 1] + q[n - 1] * (s - k.secs); const u = k.frame(s), j = Math.min(Math.floor(u), n - 2); return sum[j] + (s - c[j]) * (q[j] + ((u - j) * (q[j + 1] - q[j])) / 2); };
    for (let i = 0; i < n; i++) a[i] = (upTo(c[i] + w) - upTo(c[i] - w)) / (2 * w);
  }
}
/** Seconds on the screen. HANDS = how far ahead the operator thinks: he follows as closely as the eye allows, and takes the calmer hand only if the ball shoots across too fast for that. ZOOM = the same for how far the lens opens, OPENS = that early it has to be open */
const HANDS = [0.2, 0.4], ZOOM = 0.12, OPENS = 0.3;
/** metres: so far his leg goes out to the side when he strikes it, and so far over the ball is his head when he meets it in the air */
const SWING = 0.5, HEAD = 0.35;
/** Where a lens on its rail looks, and how far it opens. False = that is no picture: something is not in it, or the eye cannot follow */
function film(R: Reel, k: Take, t: Story, aspect: number, hand: number): boolean {
  const tall = Math.max(2.1, R.ball[t.hit - k.from].y + HEAD), end = R.men[t.line - k.from], gk = t.s * end[0][0] > t.s * end[SIDE][0] ? 0 : SIDE;
  /** the ball, and with it whoever matters right now: the scorer until he has struck it, the man who turns it, at the end the goal and its keeper, if he is near */
  const cast = (i: number, e: P3): P3[] => {
    const f = k.from + i, b = R.ball[i], L = [b, R.ball[Math.min(i + 2, k.n - 1)]], add = (id: number, y0: number, y1: number, wide = 0) => { const [x, z] = R.men[i][id], l = hypot(x - e.x, z - e.z) || 1, wx = ((z - e.z) / l) * wide, wz = ((e.x - x) / l) * wide; L.push({ x: x + wx, y: y0, z: z + wz }, { x: x - wx, y: y1, z: z - wz }); };
    if (Math.abs(f - t.hit) < 8) { add(t.who, 0, tall, SWING); add(t.who, 0, tall, -SWING); } else if (f < t.hit && (t.plot !== 'rebound' || f > t.at + 4)) add(t.who, 0, 2.1);
    if (t.by >= 0 && Math.abs(f - t.at) < 12) add(t.by, 0.2, 1.8); if (f > t.line - 12) { L.push({ x: t.s * F.HX, y: 1.3, z: b.z * 0.4 }); const [x, z] = R.men[i][gk]; if (hypot(x - b.x, z - b.z) < 5) add(gk, 0.2, 1.6); } return L;
  };
  const casts: P3[][] = []; for (let i = 0; i < k.n; i++) {
    const e = k.eye(i), L = (casts[i] = cast(i, e)), y0 = Math.atan2(L[0].x - e.x, L[0].z - e.z), w = L.map((p) => wrapPi(Math.atan2(p.x - e.x, p.z - e.z) - y0)), h = L.map((p) => Math.atan2(p.y - e.y, hypot(p.x - e.x, p.z - e.z))), y = y0 + (Math.min(...w) + Math.max(...w)) / 2;
    k.yaw[i] = i ? k.yaw[i - 1] + wrapPi(y - k.yaw[i - 1]) : y; k.pitch[i] = (Math.min(...h) + Math.max(...h)) / 2; k.far[i] = hypot(L[0].x - e.x, L[0].y - e.y, L[0].z - e.z);
  }
  calm(k, k.yaw, hand); if (!steady(k)) return false; calm(k, k.pitch, hand); calm(k, k.far, hand);
  // the look is smooth now; it opens as far as it takes to keep all of them, a moment before it has to
  const open = casts.map((L, i) => { const e = k.eye(i); let m = 0.13; for (const p of L) { const [x, y, d] = sees(e, k.yaw[i], k.pitch[i], 1, aspect, p); m = Math.max(m, d > 0.5 ? Math.max(Math.abs(x) / 0.84, Math.abs(y) / 0.74) : 9); } return m; });
  for (let i = 0; i < k.n; i++) { let m = 0; for (let j = 0; j < k.n; j++) if (Math.abs(k.clock[j] - k.clock[i]) < OPENS) m = Math.max(m, open[j]); k.tan[i] = Math.min(m, 0.62); } calm(k, k.tan, ZOOM); return holds(R, k, t, aspect);
}

/** from where the ball sees the lens at the strike */
export const way = (T: Tape, k: Take, hit: number) => { const e = k.eye(hit - k.from), b = T.ball(hit); return Math.atan2(e.x - b.x, e.z - b.z); };
/** a lens less than 30 degrees from the one before is a jump in the same picture, as in highlight.ts */
export const APART = Math.PI / 6;
/** the places: so many directions around the middle of what happens, metres from there and above the grass; how much of the way in the lens comes closer */
const ROUND = 24, FAR = [7, 9, 11.5, 14.5, 18], HIGH = [1.3, 2.1, 3.1], PUSH = 0.08;
/** The view of highlight.ts has been weighed against more than is asked here: if the story can be read in it so well (plain) it stays. In another one it has to be read as well as that or better by CLEAR, and all in all that one has to be better by GAIN */
const ENOUGH = 0.6, CLEAR = 0.4, GAIN = 0.3;
/** What it costs a place if the keeper in the air is lost in himself or behind somebody (shrouded in highlight.ts): COST = half of a story at most, FROM = nothing for the little that is always behind something, FULL = all of it as soon as more is gone than his face.
 *  GRAVE = a quarter more if of his face, his glove or his length alone so much is lost that the other two do not help: between MOST and GONE.
 *  WAY = seconds: by no more than that the ball may be longer behind somebody in a second look that moves for his flight (hidden) */
const FLOWN = { COST: 0.5, FROM: 0.1, FULL: 0.45, GRAVE: 0.25, MOST: 0.4, GONE: 0.55, WAY: 0.2 };

/** The same strike from where its story can be read: k itself if that is good enough, or if no other place is clearly better. looks = which way a man looks in its first frame, not = what has been shown of this goal just before.
 *  plan() has found both looks at a goal at least 30 degrees apart (APART), and they have to stay so: the first one only goes to a place near the second (k.next) if that one can make way for it. Nothing is left out for that, no look and no second of it.
 *  The two belong together. plan() gives the second one another kind of angle than the first, and with the good side taken by that one it may be left with a lens that sees nothing of the keeper's flight. Here there are no kinds, only the 30 degrees: so a second look like that is moved as well, also if its story can be read.
 *  But then it has to be better all in all (GAIN), and a second look that shows strike and goal far better than any other place could stays where it is, flight or no flight */
export function retell(T: Tape, k: Take, aspect: number, looks: (id: number) => number, not: Take | null = null): Take {
  if (!k.over || k.from < T.first || k.from + k.n > T.total) return k;
  const t = read(T, k), was = plain(T, k, t, aspect), alike = (q: Take, o: Take) => Math.abs(wrapPi(way(T, q, t.hit) - way(T, o, t.hit))) < APART, clash = (q: Take) => !!not && alike(q, not), again = clash(k); if (was > ENOUGH && !again && !not) return k;
  const [x1, x2] = [0, SIDE].map((id) => t.s * T.man(t.line, id)[0]), air = flight(T, { hit: t.hit, line: t.line, gk: x1 > x2 ? 0 : SIDE });
  /** is so much of his face, his glove or his length lost in this picture that nobody reads his flight? */
  const lost = (q: Take) => shrouded(air, q, aspect).worst > FLOWN.GONE, sore = !!not && !again && lost(k); if (was > ENOUGH && !again && !sore) return k;
  /** With nothing else wrong it only makes way for a place where his flight is plain to see */
  const reads = ({ worst }: Lost) => !(sore && was > ENOUGH) || worst <= FLOWN.MOST;
  const R: Reel = { ball: [], men: [] }; for (let i = 0; i < k.n; i++) { const f = k.from + i; R.ball.push(T.ball(f)); R.men.push(Array.from({ length: T.men(f) }, (_, m) => T.man(f, m))); }
  /** does the lens see his face at the beginning? 1 = he looks straight at it, -1 = away from it */
  const [x0, z0] = R.men[0][t.who], eyes = looks(t.who), face = (q: Take) => { const e = q.eye(0); return Math.cos(Math.atan2(e.x - x0, e.z - z0) - eyes); };
  /** what it is worth without its story: his face, and for how long somebody hides the ball */
  const least = Math.min(again ? was : was + CLEAR, ENOUGH), base = (q: Take, hid: number) => 0.2 * face(q) - 2 * hid;
  /** what it costs that so much of his flight is lost */
  const flown = ({ all, worst }: Lost) => FLOWN.COST * smooth(FLOWN.FROM, FLOWN.FULL, all) + FLOWN.GRAVE * smooth(FLOWN.MOST, FLOWN.GONE, worst);
  /** and with it: how well it is told, and how large he is at the strike */
  const tale = (q: Take) => { const i = t.hit - k.from, e = q.eye(i), [x, z] = R.men[i][t.who], told = plain(T, q, t, aspect); return q !== k && told < least ? -Infinity : told + 0.5 * smooth(0.1, 0.32, 1.05 / (q.tan[i] * hypot(e.x - x, e.z - z))); };
  // around two points of the way that explains it: from the strike to the turn, from the save to the strike, or close to where the pass comes to him. A plain shot has no such way, only the strike.
  // told = as well as this its story is told at most: how far a pass comes across is known before the place is filmed, a turn only afterwards
  const H = T.ball(t.hit), Q = T.ball(t.plot === 'assist' ? t.line : t.at), hid = hidden(R, k, t), limit = again ? Infinity : hid + (sore ? FLOWN.WAY : 0.03), places: { q: Take; worth: number; told: number }[] = [];
  for (const u of t.plot === 'assist' ? [0, 0.35] : t.plot === 'shot' ? [0] : [0.3, 0.7]) for (let n = 0; n < ROUND; n++) for (const r of FAR) {
    const a = (n / ROUND) * Math.PI * 2, X = lerp(H.x, Q.x, u), Z = lerp(H.z, Q.z, u), rail = (y: number) => { const at = (m: number): P3 => ({ x: X + Math.sin(a) * m, y, z: Z + Math.cos(a) * m }), q = new Take('side', k.from, k.n, at(r), at(r * (1 - PUSH))); q.clock.set(k.clock); q.over = k.over; return q; }, q0 = rail(HIGH[0]), e = q0.eye(0);
    // first what is quickly asked and the same at every height. Only a look that is free to stay insists on his face: a second one comes after it has been seen
    if (t.s * e.x > F.HX - 2.4 || Math.abs(e.z) > 34 || clash(q0) || (!again && !sore && face(q0) < 0)) continue; const told = t.plot === 'assist' ? plain(T, q0, t, aspect) : 1; if (told < least || crowded(R, q0)) continue;
    for (const y of HIGH) { const q = rail(y); if (blind(R, q, t)) continue; const h = hidden(R, q, t, limit); if (h <= limit) places.push({ q, worth: base(q, h), told }); }
  }
  // the most promising first: as soon as not even the best story and the largest man (tale) could make up for what is left, it is over
  places.sort((a, b) => b.worth + b.told - a.worth - a.told); const best = (may: (q: Take) => boolean = () => true): Take => {
    let top = k, most = again ? -Infinity : base(k, hid) - flown(shrouded(air, k, aspect)) + tale(k) + GAIN; for (const { q, worth, told } of places) {
      // his flight is asked for twice: from this place at all, that is quick and never too much, and then with the picture that has been filmed there, for head and glove have to be in it
      const high = worth + told + 0.5; if (high <= most) break; if (!may(q)) continue; const bare = shrouded(air, q); if (!reads(bare) || high - flown(bare) <= most || !HANDS.some((hand) => film(R, q, t, aspect, hand))) continue;
      const seen = shrouded(air, q, aspect), w = worth - flown(seen) + tale(q); if (w > most && reads(seen)) { most = w; top = q; }
    }
    return top;
  };
  const one = best(), { next } = k; if (one === k || !next || !alike(one, next)) return one;
  // The second look would be the same picture once more. Whether it finds another place beside this one can be asked right now: that there is one does not depend on `looks`. But only a look that begins later is told what came before it (Director.tell).
  // If there is none, this one takes the best place that leaves the other where it is, or stays itself. And if the keeper's flight would be lost in that other place and is not where the second look is now, this one goes somewhere else, as long as story and flight can be read there too
  const two = next.from > k.from ? retell(T, next, aspect, looks, one) : next; if (two !== next && (!lost(two) || lost(next))) return one;
  const other = best((q) => !alike(q, next)); return two === next || (other !== k && !lost(other)) ? other : one;
}
