import { clamp, clamp01, lerp, smooth, TAU } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { hides } from './dribble.ts';
import { hypot, wrapPi } from './metric.ts';
import { sight } from './sight.ts';
import type { Sim } from './sim.ts';
import { inAir } from './strike.ts';
import type { Ev, Pl } from './types.ts';

/*
 * Body to body. Rivals who go for the same ball lean on each other, step by step, until one of them gives way; a shoulder thrown in at the right moment
 * settles it at once. One set of rules for both sides and for every man on the pitch: whoever steers into the man beside him puts his weight on him, the
 * arrows do it just like the computer.
 *   lean   how much weight he puts in      press   how much body there is in it
 *   edge   who moves whom                  poise   balance: pushes and blows eat it, running free brings it back
 * A push changes where his legs carry him (px, pz), a blow changes his speed and his boots need a step to grip again. Nobody is moved by hand.
 * A shoulder that gets through throws his weight beyond his feet: he goes that way until a foot comes down under it, one or two steps later. Is the foot on that side the one he
 * stands on, he has to cross his legs for it; at a sprint, or with his balance gone, that can be too late and he goes to ground.
 *
 * One fight from its beginning to its end: a hand goes out for the man he closes in on (`grope`), the two bodies meet and both feel how fast that was (`touch`), whoever has the ball digs his feet in
 * for a step or two (`digs`), then weight decides, push by push, and whose balance is gone gives way (`give`): a step off his line, a stagger, and now and then the grass.
 */
export const RUB = {
  /** metres from middle to middle: they feel each other from here .. and part there */ MEET: 1.12, PART: 1.36,
  /** shoulders touch; an outstretched arm keeps him further away; whoever lunges for the ball gets closer */ GAP: 0.80, ARM: 0.95, LUNGE: 0.70, /** from here on the palm of that arm can be on him; further away it is only held out, and nobody feels it */ PALM: 1.1,
  /** half a step of run-up for a shoulder, and where it lands: nobody is hit from further away */ REACH: 1.5, HIT: 1.02, /** s after he has thrown it: from here on it can land, and from there on it is spent */ FROM: 0.07, SPENDS: 0.32,
  /** only around the ball */ BALL: 6.5,
  /** m/s: slower than this nobody throws his weight about */ RUN: 2.4,
  /** m/s: so fast a man can be walked off his line */ DRIFT: 1.9,
  /** sine of the angle at which a way begins to count as leaning, and where it is all of his weight: a diagonal is more than that */ INTO: 0.28, FULL: 0.58,
  /** how badly he has been hit: from here on he is no longer master of his steps, and from there on nothing holds him up */ ROCK: 0.83, FLOOR: 0.88, /** so much worse it is for a runner who has set nothing against a shoulder with a swing, on the wrong foot or under a heavier man */ CAUGHT: 0.08, /** share of that which a man with all of his balance makes up for */ SURE: 0.7,
  /** m/s: slower than this he always gets a foot under himself in time, he staggers and stays up */ TROT: 4.6, /** so much more it takes to floor him just above that, with all of his balance; it fades until he is at a full sprint, m/s */ FOOTING: 0.35, SPRINTS: 8,  /** knees bent and his back to the rival, he does nothing but shield the ball: so much longer he keeps his balance */ SHIELD: 0.45,
  /** what is left of his weight beyond his feet when the foot on that side comes down, and when it is the other one that has to cross over */ CATCH: 0.35, CROSS: 0.72,
  /** m/s2: so quickly his own legs carry a man the wrong way who has fallen for a dummy, no quicker than they brake or cut */ STRAY: 24,
  /** m: from here on a hand goes out for the man he closes in on */ FEEL: 1.8,
  /** m/s of two bodies that meet: less is not felt, more is a crash (`bump`), from there on it can take one of them off his feet, and that is as hard as it gets */ SOFT: 0.5, CRASH: 3, HARD: 6.5, WRECK: 11,
  /** share of all his weight with which the man on the ball holds against the first push without an arrow from anybody, seconds until that begins to give and until it is over: one step, two steps */ DIG: 0.5, FIRM: 0.2, SPENT: 0.55,
  /** how badly a man gives way under a weight that never comes off him: from here on he staggers, from there on he lies; m/s, slower than that he does neither. All that pushing has cost him pace by then */ TRIP: 0.62, SLIP: 0.84, JOG: 4.2, /** s: so long nobody makes him give way again, whoever it is: on the run, where he also gets his balance back until then, and over a ball that is shielded */ SPARE: 1.5, AGAIN: 1.2,
  /** what a single push adds for a man whose balance is all but gone: so much more his trunk swings, and so much of their grip his boots lose until the next step */ SHAKE: 0.2, FALTER: 0.4,
  /** share of his weight a man out of breath has lost, seconds at a full sprint until he is, and seconds it takes to get it back */ TIRED: 0.1, SPRINT: 9, BREATH: 6,
  /** share of the way to the rival that lies straight ahead: from here on it is less and less his shoulder and more and more that one's back, from there on nothing but the back. m/s with which he comes out from behind it */ PAST: 0.6, BACK: 0.92, ROUND: 2.1, /** the same share when the stronger one is the man in front: from here on he only runs on there, and that costs the other one no balance */ FRONT: 0.92,
  /** balance per second that it costs both of them to hold against each other with all their weight: two equals settle it in a second or two. So much less it takes him who leans in himself off his feet when he gives way */ STRAIN: 0.55, STANCE: 0.06,
  /** how much further, at most, more muscle moves the other man, and how much less far less of it */ MUSCLE: 0.4,
  /** somebody comes at his side with pace: the grip his boots would lose if he had to take all of it, and m/s it would carry him off his line. Two of the same weight share it */ SKID: 1.2, CARRY: 2.4,
  /** a shoulder he has seen coming: what it is worth to turn into it in time, 1 = as much as all his weight on somebody he is leaning on already, and for so many seconds from the first touch it is in time */ READY: 1.4, TIMELY: 0.25,
  /** cosine between the ways two men face up to which they run side by side; and up to which he who closes the angle on a runner, chest towards him, still gets his shoulder round on the last step, so quickly, rad/s; the further he has had to turn the less it costs the other one his feet */ BESIDE: 0.45, ANGLE: 0.05, SQUARES: 8, TURNED: 0.2,
  /** so much more a shoulder with a run-up is worth when all of his weight is on the foot he is thrown over, a third of it whatever the two weigh, the rest for the heavier man; so much of it wins the ball and costs nobody his feet */ TIPS: 0.1, KEEPS: 0.2,
  /** and so much more when they have wrestled first and the other one is giving way without holding against it, 1 = as clearly as anybody can be beaten. That wins the ball, it costs nobody his feet */ SHOVE: 0.2,
  /** share of the blow that the ball takes along when it moves a man off it: the shoulder hits him and not the ball, which rolls on the way he ran */ DRAGS: 0.25,
  /** so much seldomer he loses it that way when he holds against the rival at his side and has the ball on the foot that is away from him */ HIDDEN: 0.4,
  /** a shoulder thrown right after another one, or after a boot he has stretched out for the ball, has less behind it, he has not got both feet under himself yet: so much of it, seconds from the last one until he begins to gather himself, and until all of his weight is there again */ HASTE: 0.14, GATHERS: 0.5, SET: 1.2,
  /** and until then there is one leg to push off with instead of two: he lacks so much of the swing, and so much of what a shoulder that does not get through still does to the other one */ PUSH: 0.5,
  /** whose side the ball is on when a shoulder moves a man off it, m by which it is further from the one who has thrown it than from the other: from here down he has come in on its side or half a step in front of him, from there on that one's body is in between */ NIGH: 0.3, BEYOND: 0.95,
  /** what that is worth at most, for the one as much as against him: so much oftener the ball leaves the other one's foot, so much oftener he has it at his own at once, and m/s it rolls less far away from him */ SIDES: 0.3, TAKES: 0.2, SPILL: 0.6, /** share of the rival's leg in the way that keeps his foot from it: nobody gets it through a leg, it rolls loose instead */ THROUGH: 1,
  /** D held down beside his man, without an arrow into him: share of all his weight that puts on him, what is left of it when it goes on and on, and seconds from when to when it gets less */ HOLDS: 0.6, WEARY: 0.4, WHILE: 0.6, LONG: 1.8,
};
/** how far a man has to turn into his rival for that much weight, 0..1: sine and cosine for whoever plans it instead of holding an arrow */
export const leaning = (k: number): [number, number] => { const s = k > 0.02 ? lerp(RUB.INTO, RUB.FULL, k) : 0; return [s, Math.sqrt(1 - s * s)]; };
/** how much of the arm is really out, 0..1, when he wants to hold somebody off that much: with less than that his elbow is still at his side. His body draws it by the same number (body.ts), so nobody is kept away by a hand that is not on him */
export const armOut = (hold: number) => smooth(0.12, 0.4, hold);
/** two rivals, a of the first team and b of the second; bal + = a moves b */
interface Clinch { a: Pl; b: Pl; t: number; press: number; bal: number; luck: number; seen: number; /** their bodies have met */ met: boolean; /** seconds one of them has had to hold against the other with the ball at his feet */ held: number; /** seconds until the next push is one of its own */ beat: number }

/** both feet under him and nothing else on his mind */
const upright = (p: Pl) => p.idx > 0 && !p.off && !p.leap && (p.state === 'move' || (p.state === 'charge' && p.clip.startsWith('barge')));
/** a boot stretched out for the ball */
const lunging = (p: Pl) => p.state === 'charge' && p.clip.startsWith('poke');
/** how much of the rival's back he has in front of him, 0..1, `f` = share of the way to him that lies straight ahead. Whoever runs behind somebody puts no weight on him: there is no shoulder to lean on, and he does not push him along either */
const ahead = (f: number) => smooth(RUB.PAST, RUB.BACK, f);

export class Shoulders {
  private S: Sim; private on: Clinch[] = []; private best = new Float32Array(22); private way = new Float32Array(88); private crash = -9;
  /** a word after a foul: who goes to the culprit, and how far they are */ private row: { m: Pl; by: Pl; at: number; st: number } | null = null; private seenFoul = -1;
  /** man by man: how far his weight is beyond his feet, 0 = he runs as he likes; the half of the cycle he was in and the seconds since a foot came down */ private out = new Float64Array(22); private half = new Int8Array(22); private air = new Float64Array(22);
  /** how far he has to turn into the shoulder he is throwing, 0..1; how much he steers sideways into the man he feels, 0..1: whoever only runs into somebody in front of him does not */ private turned = new Float32Array(22); private steers = new Float32Array(22);
  /** the way a dummy has sent him and he has still to go, m/s, x and z man by man */ private wrong = new Float64Array(44);
  /** the line he fights for, when he last took a shoulder, when he last threw one or had a boot stretched out, whether it found anybody or not, and when he last gave way */ private line = new Float64Array(44); private took = new Float64Array(22).fill(-9); private threw = new Float64Array(22).fill(-9); private gave = new Float64Array(22).fill(-9);
  /** contacts somebody else is about to tell (`say`), and when two rivals were last told of by a shoulder or a duel in the air */ private held: { a: Pl; q: Pl; e: Ev }[] = []; private heardAt = new Float64Array(121).fill(-9);
  /** man by man: breath, 1 = he has just come off the bench .. 0 = he has sprinted until nothing was left; and how much he wants to get hold of somebody in this step */ private wind = new Float64Array(22).fill(1); private want = new Float32Array(22);
  constructor(S: Sim) { this.S = S; }

  /** what stands behind his shoulder: muscle, balance, breath, a stance that holds; `lead` = metres he is in front of the other man */
  weight(p: Pl, lead: number) {
    const S = this.S; return p.power * (1 - RUB.TIRED * (1 - this.wind[p.id])) * (0.6 + 0.4 * p.rub.poise) * (1 - 0.1 * smooth(6.8, 8.8, hypot(p.vx, p.vz))) * (1 + 0.15 * clamp(lead / 0.6, -1, 1)) * (p.daze > 0 ? 0.75 : 1) * (S.rival(p.team) ? Math.min(1, lerp(0.9, 1.06, S.hard)) /* never more than a person's man has */ - 0.1 * S.ease : 1);
  }
  /** who keeps more of his way when two bodies meet */
  mass(p: Pl, q: Pl) { const r = p.rub; return p.power * (r.foe === q ? (0.45 + 0.55 * r.lean + 0.2 * r.hold) * (0.6 + 0.4 * r.poise) : this.S.ball.owner === p ? 1.35 : 1); }
  /** how close two rivals can get, middle to middle */
  gap(p: Pl, q: Pl) { return lunging(p) || lunging(q) ? RUB.LUNGE : lerp(RUB.GAP, RUB.ARM, Math.max(this.reach(p, q), this.reach(q, p))); }
  /** an arm holds off whoever is beside him; the man right at his back gets as close as he likes */
  private reach(p: Pl, q: Pl) { const r = p.rub; return r.foe === q ? r.hold * armOut(r.hold) * smooth(0.3, 0.75, Math.abs(r.x * Math.cos(p.face) - r.z * Math.sin(p.face))) : 0; }
  /** a blow: his speed changes at once, his boots need a step to grip again, his trunk feels it for a moment */
  blow(p: Pl, nx: number, nz: number, dv: number, s: number) {
    const r = p.rub; p.vx += nx * dv; p.vz += nz * dv; r.grip = Math.min(r.grip, 1 - 0.85 * clamp01(dv / 2)); r.jx += nx * s; r.jz += nz * s; const l = hypot(r.jx, r.jz); if (l > 1.2) { r.jx *= 1.2 / l; r.jz *= 1.2 / l; }
  }
  /** the foot on that side of him: 1 = it has just come down and he stands on it .. 0 = it is in the air. Whoever throws his weight pushes off the one, whoever is thrown is caught by the other */
  private foot(p: Pl, nx: number, nz: number) {
    const s = nx * Math.cos(p.face) - nz * Math.sin(p.face), q = (p.ph - (s > 0 ? 0 : 0.5) + 1) % 1; return smooth(0.3, 0.7, Math.abs(s)) * (1 - smooth(0.05, 0.6, q));
  }
  /** the same for a single blow: the faster he runs, the more it tells */
  private stands(p: Pl, nx: number, nz: number) { return this.foot(p, nx, nz) * smooth(3, 6.5, hypot(p.vx, p.vz)); }
  /** his weight is thrown beyond his feet, the way of the blow he has just felt */
  private reel(p: Pl, k: number) { const i = p.id; this.out[i] = Math.max(this.out[i], k); this.half[i] = Math.floor(p.ph * 2); this.air[i] = 0; }
  /** his weight is still beyond his feet: first he has to catch himself */
  reeling(p: Pl) { return this.out[p.id] > 0; }
  /** step by step he gets his feet under it again. Until then his boots hardly grip, and his trunk hangs out on that side */
  private recover(p: Pl, dt: number) {
    const i = p.id, r = p.rub, f = Math.floor(p.ph * 2), l = hypot(r.jx, r.jz) || 1, x = r.jx / l, z = r.jz / l, s = x * Math.cos(p.face) - z * Math.sin(p.face); let k = this.out[i]; this.air[i] += dt;
    const slow = f === this.half[i]; if (!slow || this.air[i] > 0.34) { k *= slow || Math.abs(s) < 0.3 || (s > 0 ? 0 : 1) === f ? RUB.CATCH : RUB.CROSS; this.half[i] = f; this.air[i] = 0; }      // a slow one does not wait for his stride: he puts down the foot he needs
    k -= dt * 0.3; if (k < 0.16 || p.leap || !(p.state === 'move' || p.state === 'charge' || p.clip.startsWith('stumble'))) k = 0; this.out[i] = k; if (k) p.think = Math.max(p.think, 1.5 * dt);      // until then the computer has nothing else on its mind
    r.grip = Math.min(r.grip, 1 - 0.8 * Math.min(1, k)); if (l < k * 0.6) { r.jx = x * k * 0.6; r.jz = z * k * 0.6; }
  }
  /** He has fallen for a dummy and his weight goes to (nx, nz) with dv m/s. Nobody has touched him, so nobody throws him either: his trunk feels it at once, his own legs take him there (`stray`) */
  lure(p: Pl, nx: number, nz: number, dv: number) { this.wrong[p.id * 2] = nx * dv; this.wrong[p.id * 2 + 1] = nz * dv; this.blow(p, nx, nz, 0, 0.5); p.rub.grip = Math.min(p.rub.grip, 1 - 0.85 * clamp01(dv / 2)); }
  /** one step of it. True as long as it lasts: until that foot is down he cannot do anything about it */
  private stray(p: Pl, dt: number): boolean {
    const W = this.wrong, i = p.id * 2, x = W[i], z = W[i + 1], l = hypot(x, z); if (!l) return false; if (this.S.phase !== 'play' || p.state !== 'move' || p.leap) { W[i] = W[i + 1] = 0; return false; }
    const k = Math.min(1, (RUB.STRAY * dt) / l); p.vx += x * k; p.vz += z * k; W[i] -= x * k; W[i + 1] -= z * k; return true;
  }

  // ------------------------------------------------------------------ before the legs move
  /** how much of his weight he wants in it: straight at the man, or on the run along (ux, uz) towards the side he is on. Half a step in front it is still the same shoulder; whoever only keeps to his line does not lean, nor does one who runs behind him */
  private into(p: Pl, ux: number, uz: number) {
    const me = this.S.who(p), r = p.rub, x = me ? me.mx : p.wx, z = me ? me.mz : p.wz, m = hypot(x, z), f = r.x * ux + r.z * uz, a = r.x - ux * f, c = r.z - uz * f, l = hypot(a, c) || 1, side = ((x * a + z * c) / l) * smooth(0.3, 0.6, l); this.steers[p.id] = m > 0.2 ? smooth(RUB.INTO, RUB.FULL, side / m) : 0; return m > 0.2 ? smooth(RUB.INTO, RUB.FULL, Math.max(x * r.x + z * r.z, side) / m) * (1 - this.trails(p, f)) : 0;
  }
  /** he runs behind his man, 0..1. A slow or a standing one he may still push from there: that is the fight for a ball that is shielded */
  private trails(p: Pl, f: number) { const o = p.rub.foe; return o ? ahead(f) * this.leaves(o) : 0; }
  /** 0..1: he runs on. Not so whoever has the ball and digs his heels in, even when the weight at his back pushes him along */
  private leaves(o: Pl) { return smooth(RUB.RUN, RUB.TROT, hypot(o.vx, o.vz)) * (this.S.ball.owner === o ? 1 - (this.S.dr.digs ?? 0) : 1); }
  /** the line they fight for as p knows it, from his own wish and from what he sees of the other one or, shoulder on shoulder, feels: the way of the one who does not lean, half way between the two when neither does.
   *  When both of them do nobody gives it a new direction, and it stays where it was. A man who gives way under his weight has not turned either: whoever took it for that would run after his own push, round and round */
  private course(p: Pl, o: Pl, dt: number) {
    const S = this.S, W = this.way, L = this.line, r = p.rub, i = o.id * 4, j = p.id * 4, n = p.id * 2, old = r.t > dt * 1.5 && L[n] * r.ux + L[n + 1] * r.uz > 0.5; if (!old) { L[n] = r.ux; L[n + 1] = r.uz; }
    const feels = 1 - smooth(0.02, 0.12, r.d - this.gap(p, o)), q = S.who(p) ? 1 : feels, e = q < 1 ? sight(S, p, o, S.rival(p.team) ? S.cfg.difficulty : p.skill) : o, f = r.x * L[n] + r.z * L[n + 1], lx = r.x - L[n] * f, lz = r.z - L[n + 1] * f;
    let a = lerp(e.vx, o.vx, q), c = lerp(e.vz, o.vz, q); const gives = (Math.max(0, a * lx + c * lz) / (lx * lx + lz * lz || 1)) * feels * r.lean; a -= lx * gives; c -= lz * gives;
    const h = W[i + 3] / (hypot(a, c) || 1), x = a * h + W[j] * W[j + 2], z = c * h + W[j + 1] * W[j + 2], l = hypot(x, z); if (l < 0.05 || x * r.ux + z * r.uz < 0.5 * l) return;
    const g = old ? 1 - Math.exp(-dt * (0.5 + 14 * (W[i + 3] + W[j + 2] - 0.16))) : 1, ux = lerp(L[n], x / l, g), uz = lerp(L[n + 1], z / l, g), m = hypot(ux, uz); L[n] = ux / m; L[n + 1] = uz / m;
  }
  /** arrows into the man at his side do not turn a runner, they put his weight on him: he goes where the other one goes, stays level and leans. Half a step in front he may cut across */
  guide(dt: number) {
    const S = this.S, W = this.way, k = 1 - Math.exp(-dt * 14); if (S.phase === 'dead') this.scuffle(); else this.row = null;
    // where everybody wants to go before anybody is turned, and how much he already leans: the order of the two must not matter. Without an arrow it is the way he is running. Only he himself knows it: the other one has his eyes and no more
    for (const p of S.ps) if (p.rub.foe) { const r = p.rub, i = p.id * 4, w = hypot(p.wx, p.wz), a = p.vx - r.px, c = p.vz - r.pz, v = hypot(a, c) || 1, n = p.state === 'move' && w > 0.2 ? Math.max(r.lean, this.into(p, r.ux, r.uz)) : 1; W[i] = lerp(p.wx / (w || 1), a / v, n); W[i + 1] = lerp(p.wz / (w || 1), c / v, n); W[i + 2] = 1.08 - n; W[i + 3] = 1.08 - r.lean; }      // an arrow into the man does not say where the two of them go: his legs do. Its last number is what the other one feels of it
    for (const p of S.ps) {
      const r = p.rub, o = r.foe; if (!o || r.press < 0.05 || p.state !== 'move') { r.lean = 0; continue; }
      this.course(p, o, dt); const me = S.who(p), v = hypot(o.vx, o.vz), ux = this.line[p.id * 2], uz = this.line[p.id * 2 + 1], f = r.x * ux + r.z * uz, l = hypot(r.x - ux * f, r.z - uz * f) || 1, lx = (r.x - ux * f) / l, lz = (r.z - uz * f) / l, to = Math.max(this.into(p, ux, uz), me?.hunts ? lerp(RUB.HOLDS, RUB.WEARY, smooth(RUB.WHILE, RUB.LONG, r.t)) * (1 - this.trails(p, f)) : 0); r.lean += (to - r.lean) * k;
      // his weight takes a moment to come off the other man, his legs do not: whoever wants to get away goes at once
      const by = Math.min(r.lean, to), w = hypot(p.wx, p.wz), al = w > 0.1 ? (p.wx * ux + p.wz * uz) / w : -1; if (by < 0.05 || v < 3 || hypot(p.vx, p.vz) < 3 || al < -0.1 || l < 0.35) continue;      // he stops or turns back: that is up to him. Right in front or right behind: no side to lean on
      // sideways as fast as the other one gives way and a little more: the last half step quicker, then hardly anything, more when the arrow points straight at the man, a real cut from half a step in front, nothing from behind
      const free = smooth(0.04, 0.3, hypot(o.x - p.x, o.z - p.z) - this.gap(p, o)), c = 0.85 * Math.max(0, o.rub.px * lx + o.rub.pz * lz) + by * (f < -0.35 ? 3 : (lerp(1.9, 0.95, smooth(0, 0.7, al)) + free) * (1 - smooth(0.35, 0.8, f))), gx = ux * v + lx * c, gz = uz * v + lz * c, g = hypot(gx, gz), t = smooth(0.05, 0.4, by); p.wx = lerp(p.wx, (gx / g) * w, t); p.wz = lerp(p.wz, (gz / g) * w, t);
    }
  }

  // ------------------------------------------------------------------ after they have moved
  step(dt: number) {
    const S = this.S, P = S.ps, b = S.ball, B = this.best, fade = Math.exp(-dt * 6.5), corner = S.phase === 'setpiece' && S.set?.kind === 'corner' && S.set.ready; B.fill(0); this.want.fill(0); if (S.phase === 'setpiece' || S.phase === 'kickoff') this.out.fill(0); if (S.phase === 'kickoff') this.wind.fill(1);
    for (const p of P) { const r = p.rub; this.breathe(p, dt); if (lunging(p)) this.threw[p.id] = S.now; /* as long as that leg is out he stands on the other one */ r.px = r.pz = 0; r.jx *= fade; r.jz *= fade; if (!this.stray(p, dt)) r.grip = Math.min(1, r.grip + dt * 3.2); r.poise = Math.min(1, r.poise + dt * (r.press > 0.25 ? 0.2 : 0.7)); if (this.out[p.id]) this.recover(p, dt); }
    // a shoulder is meant for one man: it lands on him or on nobody, whoever has the ball by then, and only now that both have made their step
    if (S.phase === 'play') for (const p of P) { const q = p.prey; if (!q || p.state !== 'charge' || !p.clip.startsWith('barge')) continue; this.squares(p, dt); if (!p.slideHit && p.t > RUB.FROM && p.t < RUB.SPENDS && !q.off && !q.leap && (q.state === 'move' || q.state === 'kick' || q.state === 'charge') && hypot(q.x - p.x, q.z - p.z) < RUB.HIT) this.barge(p, q); }
    if ((S.phase === 'play' && !S.so) || corner) for (let i = 1; i < 11; i++) {
      const a = P[i]; if (!upright(a) || (!corner && hypot(a.x - b.x, a.z - b.z) > RUB.BALL + RUB.PART)) continue;
      for (let j = 12; j < 22; j++) if (upright(P[j])) { if (corner) this.jostle(a, P[j], dt); else this.pair(a, P[j], dt); }
    }
    for (const h of this.held) if (this.told(h.a, h.q) !== 'soon') { this.heard(h.a, h.q); S.emit(h.e); }
    let n = 0; for (const c of this.on) if (c.seen === S.tick) this.on[n++] = c; this.on.length = n;
    const off = Math.exp(-dt * 8), out = 1 - Math.exp(-dt * 13); for (const p of P) { const r = p.rub; r.arm += (this.want[p.id] - r.arm) * out; if (!B[p.id]) { r.press *= off; r.edge *= off; r.hold *= off; r.far *= off; r.dig *= off; if (r.press < 0.02) { r.press = r.edge = r.t = 0; r.foe = null; } } p.shove = r.foe ? r.press * Math.sign(r.x * Math.cos(p.face) - r.z * Math.sin(p.face)) : 0; }
  }
  /** a full sprint takes it, anything slower than a run gives it back. KOLAY does not count how long the man at the keyboard holds his key down */
  private breathe(p: Pl, dt: number) {
    const v = hypot(p.vx, p.vz), i = p.id; this.wind[i] = clamp01(this.wind[i] + dt * ((1 - smooth(3.5, 6.2, v)) / RUB.BREATH - (smooth(6.2, 8, v) / RUB.SPRINT) * (this.S.manned(p.team) ? 1 - this.S.ease : 1)));
  }
  /** p closes in on the man beside him, on the run: his hand is there before his shoulder is. Once they touch the elbow is tucked in again */
  private grope(p: Pl, q: Pl, nx: number, nz: number, d: number) {
    const r = p.rub, v = hypot(p.vx, p.vz); if (p.state !== 'move' || (r.foe && r.foe !== q) || v < RUB.RUN || p.vx * q.vx + p.vz * q.vz < 0) return;
    const side = Math.abs(nx * Math.cos(p.face) - nz * Math.sin(p.face)), comes = (p.vx - q.vx) * nx + (p.vz - q.vz) * nz, w = smooth(RUB.FEEL, 1.35, d) * smooth(0.84, 1, d) * smooth(0.35, 0.7, side) * Math.max(smooth(0.2, 1.1, comes), r.foe ? 0.8 * r.lean : 0); if (w <= this.want[p.id]) return; this.want[p.id] = w; if (!r.foe) { r.x = nx; r.z = nz; r.d = d; }
  }
  /** Two bodies meet: their speeds are settled where bodies are kept apart, but both trunks feel how fast it was, the lighter one and the one who does not lean more than the other */
  private touch(a: Pl, q: Pl, nx: number, nz: number) {
    const c = (a.vx - q.vx) * nx + (a.vz - q.vz) * nz; if (c < RUB.SOFT || c > RUB.CRASH) return; const k = smooth(RUB.SOFT, RUB.CRASH, c), ma = this.mass(a, q), mb = this.mass(q, a);
    for (const [p, x, m] of [[a, -1, mb], [q, 1, ma]] as const) { const r = p.rub, s = (k * m) / (ma + mb); this.blow(p, nx * x, nz * x, 0, 0.9 * s); this.skid(p, p === a ? q : a, nx * x, nz * x, s); r.grip = Math.min(r.grip, 1 - 0.3 * s); r.poise = Math.max(0, r.poise - 0.12 * s); }
  }
  /** q has run into his side, `s` = his share of it: his boots slip and it carries him off his line, along (nx, nz). After a step he has them under him again. Whoever leans or turns into it stays where he is */
  private skid(p: Pl, q: Pl, nx: number, nz: number, s: number) {
    const r = p.rub, k = s * smooth(0.3, 0.75, Math.abs(nx * Math.cos(p.face) - nz * Math.sin(p.face))) * (1 - Math.min(1, Math.max(r.lean, this.meets(p, q, -nx, -nz)))); this.blow(p, nx, nz, RUB.CARRY * k, 0); r.grip = Math.min(r.grip, 1 - RUB.SKID * k);
  }
  /** The man on the ball does not wait for an arrow to hold against it: he gets low, sets the far foot wide and gives nothing away for a step. Then it is up to him, or he is moved. `on` = how much the other one leans */
  private digs(c: Clinch, p: Pl, on: number, dt: number) {
    c.held = on > 0.3 && c.press > 0.2 ? c.held + dt : Math.max(0, c.held - dt * 0.5); return smooth(0, 0.07, c.held) * (1 - smooth(RUB.FIRM, RUB.SPENT, c.held)) * smooth(0.3, 0.75, p.rub.poise);
  }
  private pair(a: Pl, q: Pl, dt: number) {
    const S = this.S, B = S.ball, dx = q.x - a.x, dz = q.z - a.z; if (Math.abs(dx) > RUB.FEEL || Math.abs(dz) > RUB.FEEL) return;
    const d = hypot(dx, dz); if (d > 0.05) { this.grope(a, q, dx / d, dz / d, d); this.grope(q, a, -dx / d, -dz / d, d); } if (d > RUB.PART) return; let c = this.on.find((k) => k.a === a && k.b === q); if (d > (c ? RUB.PART : RUB.MEET) || d < 0.05 || hypot(a.x + dx / 2 - B.x, a.z + dz / 2 - B.z) > RUB.BALL) return;
    // side by side for the ball, or one of them has it (or it is coming to him) and holds the other one off
    const va = hypot(a.vx, a.vz), vb = hypot(q.vx, q.vz), o = B.owner, run = va > RUB.RUN && vb > RUB.RUN && a.vx * q.vx + a.vz * q.vz > 0.55 * va * vb, h = o === a || o === q ? o : o ? null : B.target === a || B.target === q ? B.target : this.first(a, q);
    if (!run && (!h || hypot(a.vx - q.vx, a.vz - q.vz) > 4.5)) return; if (!c) this.on.push((c = { a, b: q, t: 0, press: 0, bal: 0, luck: S.rng.range(-0.07, 0.07), seen: 0, met: false, held: 0, beat: 0 })); c.seen = S.tick; c.t += dt; c.beat -= dt;
    const nx = dx / d, nz = dz / d, l = hypot(a.vx + q.vx, a.vz + q.vz) || 1, ux = run ? (a.vx + q.vx) / l : Math.sin((h ?? a).face), uz = run ? (a.vz + q.vz) / l : Math.cos((h ?? a).face), f = nx * ux + nz * uz;
    const la = a.state === 'charge' ? 1 : a.rub.lean, lb = q.state === 'charge' ? 1 : q.rub.lean, ha = h === a ? this.holds(a, nx, nz, d) : 0, hb = h === q ? this.holds(q, -nx, -nz, d) : 0, dig = run && o && o === h ? this.digs(c, o, o === a ? lb : la, dt) : 0, da = o === a ? dig : 0, db = o === q ? dig : 0;
    const palm = smooth(RUB.PALM, RUB.PALM - 0.1, d), ta = ha * palm, tb = hb * palm, pa = this.weight(a, -f * d) * (0.42 + 0.58 * Math.max(la, RUB.DIG * da) + 0.2 * ta), pb = this.weight(q, f * d) * (0.42 + 0.58 * Math.max(lb, RUB.DIG * db) + 0.2 * tb), near = this.gap(a, q);
    if (d > near + 0.3) c.met = false; else if (!c.met && d < near + 0.06) { c.met = true; if (a.state === 'move' && q.state === 'move') this.touch(a, q, nx, nz); }      // a shoulder that is thrown tells of itself when it lands
    c.press += (smooth(RUB.PART, near + 0.08, d) * clamp01(0.3 + 0.7 * Math.max(la, lb, 0.8 * ta, 0.8 * tb)) - c.press) * (1 - Math.exp(-dt * 12)); c.bal += (clamp(((pa - pb) / (pa + pb) + c.luck) * 2.8, -1, 1) - c.bal) * (1 - Math.exp(-dt * 10));
    // the stronger one pushes off the foot that is away from the rival, so it comes step by step
    const e = Math.abs(c.bal), sg = c.bal > 0 ? 1 : -1, w = sg > 0 ? a : q, y = sg > 0 ? q : a, left = (nx * Math.cos(w.face) - nz * Math.sin(w.face)) * sg > 0, beat = run ? 0.45 + 0.9 * Math.pow(Math.max(0, Math.cos((w.ph - (left ? 0.62 : 0.12)) * TAU)), 2) : 0.75;
    // muscle: more of it does not only decide who gives way, it moves him further and wears him out sooner. A weight that comes from behind does not hold him back: he is not to be kept there
    const back = run ? ahead(f * sg) : 0, muscle = clamp(w.power / y.power, 1 - RUB.MUSCLE, 1 + RUB.MUSCLE), sx = run ? nx - ux * f : nx * 0.6, sz = run ? nz - uz * f : nz * 0.6, D = RUB.DRIFT * e * c.press * beat * sg * muscle, W = w.rub, Y = y.rub, brake = run ? 0.55 * e * c.press * (1 - back) : 0; Y.px += sx * D - ux * brake; Y.pz += sz * D - uz * brake; W.px += sx * D * 0.7 * W.lean; W.pz += sz * D * 0.7 * W.lean;
    // two who hold against each other wear each other out, and the first who tires a little gives way for good. Nobody loses his balance to a man who only runs on in front of him, and whoever has just given way gets his feet under him first
    const strain = run ? RUB.STRAIN * a.rub.lean * q.rub.lean : 0, front = run ? smooth(RUB.FRONT, 1, -f * sg) * (1 - W.lean) : 0, spared = S.now - this.gave[y.id] < (run ? RUB.SPARE : RUB.AGAIN); if (!run || !spared) Y.poise = Math.max(0, Y.poise - dt * ((0.1 + 1.4 * e) * muscle * (1 - back) * (1 - front) + strain) * c.press * (y === h ? 1 - RUB.SHIELD * hides(S, y, w) : 1)); W.poise = Math.max(0, W.poise - dt * (0.1 + strain) * c.press); if (run) this.round(f > 0 ? a : q, sx, sz, f, c.press * this.leaves(f > 0 ? q : a));
    this.feel(a, q, nx, nz, d, ux, uz, c.press, c.bal, ha, c.t, dt, da); this.feel(q, a, -nx, -nz, d, ux, uz, c.press, -c.bal, hb, c.t, dt, db);
    if (run && beat > 1.2 && c.beat <= 0 && e * c.press > 0.25) { // and every single push goes through both of them. The less balance he has left, the more it shakes him and the more his step falters
      c.beat = 0.2; const k = e * c.press, m = (k * sg) / (hypot(sx, sz) || 1), frail = 1 - Y.poise; this.blow(y, sx * m, sz * m, 0, 0.16 + RUB.SHAKE * frail); this.blow(w, sx * m, sz * m, 0, 0.056); Y.grip = Math.min(Y.grip, 1 - RUB.FALTER * k * frail);
    }
    if (c.met /* an arm that is held out has never cost anybody his feet */ && Y.poise < 0.34 && c.press > 0.5 && !spared && e > 0.35 && (!run || beat > 0.9)) { this.gave[y.id] = S.now; const m = hypot(sx, sz) || 1; this.give(w, y, (sx / m) * sg, (sz / m) * sg, e); }
  }
  /** Whoever has run up on his rival's back does not stay there, chest on shirt: his legs take him out on the side he is on already, until there is a shoulder again. (sx, sz) = across the way they run, from the first man to the second, f = how far that one is in front */
  private round(p: Pl, sx: number, sz: number, f: number, press: number) {
    const l = hypot(sx, sz), k = l > 1e-6 ? (RUB.ROUND * ahead(Math.abs(f)) * smooth(0, 0.4, press) * -Math.sign(f)) / l : 0; p.rub.px += sx * k; p.rub.pz += sz * k;
  }
  /** which of the two will get to the loose ball: he puts his body in between. Nobody does when it is even */
  private first(a: Pl, q: Pl): Pl | null { const S = this.S, i = S.inter[0] === a, j = S.inter[1] === q, d = S.interT[0] - S.interT[1]; return i && j ? (d < 0 ? a : d > 0 ? q : null) : i ? a : j ? q : null; }
  /** the man with the strongest rival at his side feels that one */
  private feel(p: Pl, q: Pl, nx: number, nz: number, d: number, ux: number, uz: number, press: number, edge: number, hold: number, t: number, dt: number, dig = 0) {
    const r = p.rub, B = this.best, k = 1 - Math.exp(-dt * 10); if (press + 0.01 <= B[p.id]) return; B[p.id] = press + 0.01; r.foe = q; r.t = t; r.x = nx; r.z = nz; r.d = d; r.ux = ux; r.uz = uz; r.press = press; r.edge = edge; r.dig = dig; r.hold += (hold - r.hold) * k;
    if (this.S.ball.owner === p) { const h = this.S.dr.h, s = nx * Math.cos(h) - nz * Math.sin(h); r.far += (-Math.sign(s) * smooth(0.2, 0.6, Math.abs(s)) * clamp01(press + 0.7 * hold) - r.far) * k; } else r.far = 0;
  }
  /** the arm goes out when his body is between the ball and the rival */
  private holds(p: Pl, nx: number, nz: number, d: number) {
    const b = this.S.ball, bx = b.x - p.x, bz = b.z - p.z, l = hypot(bx, bz) || 1; return smooth(-0.15, 0.55, -(bx * nx + bz * nz) / l) * smooth(RUB.PART, 1.08, d) * (1 - 0.35 * smooth(6, 8.5, hypot(p.vx, p.vz)));
  }
  /** pushing and pulling while the corner is awaited: to be seen, nothing comes of it */
  private jostle(a: Pl, q: Pl, dt: number) {
    const dx = q.x - a.x, dz = q.z - a.z, d = hypot(dx, dz) || 1; if (d > 1.3) return; const s = Math.sin(this.S.now * 1.9 + a.id), nx = dx / d, nz = dz / d, p = 0.55 * smooth(1.3, 0.95, d), ux = Math.sin(a.face), uz = Math.cos(a.face); this.feel(a, q, nx, nz, d, ux, uz, p, s * 0.8, 0.5, 0, dt); this.feel(q, a, -nx, -nz, d, ux, uz, p, -s * 0.8, 0.3, 0, dt);
  }

  // ------------------------------------------------------------------ what comes of it
  /** One contact is heard and felt once, from whoever settles it. A shoulder one of them has thrown at the other tells of itself when it lands (`barge`), and bodies that meet or give way on it are part of it; so are two who go up for the same loose ball when one of them gets it (contest.ts). Until then the word is kept back, and it is said after all if nothing comes of it */
  private say(a: Pl, q: Pl, e: Ev) { const w = this.told(a, q); if (!w) this.S.emit(e); else if (w === 'soon') { this.drop(a, q); this.held.push({ a, q, e }); } }
  private told(a: Pl, q: Pl): 'soon' | 'done' | '' {
    const p = [a, q].find((m) => m.state === 'charge' && m.prey === (m === a ? q : a) && m.clip.startsWith('barge')); if (p) return p.slideHit ? 'done' : this.lands(p, p === a ? q : a) ? 'soon' : '';
    if (a.state !== 'kick' || q.state !== 'kick') return ''; if (this.S.now - this.heardAt[this.two(a, q)] < 0.1) return 'done';
    const up = (m: Pl) => inAir(m.kick!.kind) && !m.kick!.done && m.t < m.kick!.at; return !this.S.ball.owner && up(a) && up(q) ? 'soon' : '';      // once one of them has struck there is nothing left to win
  }
  /** The shoulder p has thrown may still get to q. Not so once it is spent, or the two are further apart than it reaches and come no nearer: then what was kept back is said there and then, and not when they have long parted */
  private lands(p: Pl, q: Pl) { const dx = q.x - p.x, dz = q.z - p.z; return p.t < RUB.SPENDS && (hypot(dx, dz) < RUB.HIT || (p.vx - q.vx) * dx + (p.vz - q.vz) * dz > 0); }
  private two(a: Pl, q: Pl) { return a.team ? q.idx * 11 + a.idx : a.idx * 11 + q.idx; }
  /** these two have just been told of: whatever was kept back about them is part of it */
  heard(a: Pl, q: Pl) { this.heardAt[this.two(a, q)] = this.S.now; this.drop(a, q); }
  /** after the ball in the air is settled (contest.ts) and before anybody moves: one of the two strikes in this step and nothing was told of them, so nothing will be. The crash on their way up comes before the kick */
  settle(dt: number) { for (const { a, q, e } of this.held) if ([a, q].every((m) => m.state === 'kick') && [a, q].some((m) => m.kick!.done || m.t + dt * m.clipRate >= m.kick!.at)) { this.heard(a, q); this.S.emit(e); } }
  private drop(a: Pl, q: Pl) { if (this.held.length) this.held = this.held.filter((h) => !(h.a === a && h.q === q) && !(h.a === q && h.q === a)); }
  /** Whether that costs him more than his line: a rival with more muscle and all of his weight in it, the foot he stands on when it comes (he has to cross his legs), his pace and his breath. No die: the same step ends the same way.
   *  Two equals mostly save it with a step, the weaker man often staggers. Pace counts once and soon tells all it has to: he has lost some of it to the pushing already, and at a full sprint the wrong foot alone does not floor him.
   *  A man who only trots gets a foot under himself, whoever has just been on the ground is left alone, and KOLAY spares the man at the keyboard */
  private slips(w: Pl, y: Pl, nx: number, nz: number, e: number) {
    const S = this.S, v = hypot(y.vx, y.vz); if (y.state !== 'move' || v < RUB.JOG || S.now - y.rub.fell < 4) return 0;
    return 0.3 * this.foot(y, nx, nz) + 0.18 * smooth(RUB.JOG - 1, RUB.JOG + 1, v) + 0.27 * smooth(-0.04, 0.14, w.power - y.power) + 0.14 * e + 0.14 * (1 - this.wind[y.id]) - RUB.STANCE * y.rub.lean - (S.manned(y.team) ? 0.4 * S.ease : 0);
  }
  /** he staggers and falls the way he was thrown: neither the same way every time nor on his back because the other one was half a step in front */
  private aside(p: Pl, nx: number, nz: number) { const s = nx * Math.cos(p.face) - nz * Math.sin(p.face), c = p.clip === 'stumble' ? 'stumble_side' : p.clip.startsWith('fall') ? 'fallside' : ''; if (c && Math.abs(s) > 0.5) p.clip = c + (s > 0 ? '' : '_M'); }
  /** his balance is gone: one more step from the stronger man and he is off his line. On the wrong foot he staggers out of it, and sometimes that foot never gets there: he lies on the grass and nobody has done anything wrong.
   *  The referee looks at it all the same, and in the back it is a push */
  private give(w: Pl, y: Pl, nx: number, nz: number, e: number) {
    const S = this.S, had = S.ball.owner === y, f = this.slips(w, y, nx, nz, e), dv = 1 + 0.8 * e; this.blow(y, nx, nz, dv, 0.65); this.reel(y, 0.4 + 0.2 * e); this.blow(w, nx, nz, 0.4, 0.15); y.vx *= 0.92; y.vz *= 0.92; y.rub.poise = 0.5; w.rub.poise = Math.min(1, w.rub.poise + 0.15);
    this.say(w, y, { e: 'tackle', p: w, on: y, hard: false, s: 0.26 + 0.1 * e }); if (f < RUB.TRIP) { if (had) this.contest(w, y, 0.5 + 0.25 * e, nx, nz, dv); return; }
    this.fell(w, y, nx, nz, f); if (had) this.onward(nx, nz, dv);
  }
  /** he has lost his feet, `f` = how badly. The ball rolls on for whoever gets there first */
  private fell(w: Pl, y: Pl, nx: number, nz: number, f: number) {
    const S = this.S, b = S.ball, near = b.owner === y || hypot(b.x - y.x, b.z - y.z) < 1.7, d = hypot(y.x - w.x, y.z - w.z) || 1, behind = ((y.x - w.x) * Math.sin(y.face) + (y.z - w.z) * Math.cos(y.face)) / d > 0.72, lies = f > RUB.SLIP;
    S.knock(y, y.vx, y.vz, lies ? clamp(0.44 + 0.3 * (f - RUB.SLIP), 0.44, 0.5) : 0.3, false, w); this.aside(y, nx, nz); y.cool = 0.6; if (lies || behind) S.rules.contact(w, y, { ball: near, speed: 3.5, behind, late: false, slide: false });
  }
  /** Two who have run into each other at full tilt: how badly y takes it, whom w throws along (nx, nz) with c m/s. Only from the side, there he has nothing to hold against it. How hard it was counts more than anything else, then the foot he stands on and muscle against muscle, whoever of them has the ball.
   *  Whoever is not at a sprint himself still gets a foot under him, and away from the fight for the ball, `far` = m to it, he has seen it coming */
  private reels(w: Pl, y: Pl, nx: number, nz: number, c: number, far: number) {
    const S = this.S, v = hypot(y.vx, y.vz); if (y.state !== 'move' || c < RUB.HARD || v < RUB.JOG || S.now - y.rub.fell < 4 || Math.abs(nx * Math.cos(y.face) - nz * Math.sin(y.face)) < 0.5) return 0;
    return 0.36 * this.stands(y, nx, nz) + 0.5 * smooth(RUB.HARD, RUB.WRECK, c) + 0.2 * smooth(0.42, 0.62, w.power / (w.power + y.power)) + 0.2 * (1 - y.rub.poise) + 0.14 * (1 - this.wind[y.id]) - 0.2 * (1 - smooth(RUB.JOG, 7.5, v)) - 0.1 * smooth(2.5, RUB.BALL, far) - (S.manned(y.team) ? 0.4 * S.ease : 0);
  }
  /** Whose side the ball is on as w moves y off it: 1 = w has come in on its side, or is half a step in front of the man, -1 = it lies behind that one's body, 0 = neither */
  private nigh(w: Pl, y: Pl) { const b = this.S.ball; return 1 - 2 * smooth(RUB.NIGH, RUB.BEYOND, hypot(b.x - w.x, b.z - w.z) - hypot(b.x - y.x, b.z - y.z)); }
  /** w's foot gets to it at once, `P` = how often it does when nothing is in its way: the rival's leg may be */
  private takes(w: Pl, y: Pl, P: number, side: number) { return this.S.rng.chance((P + RUB.TAKES * side) * (1 - RUB.THROUGH * this.S.legInWay(w, y))); }
  /** the man on the ball is off balance: he saves it with a heavy touch, the other one takes it if it is at his feet, or it runs loose for both. `dv` = m/s the blow has given him, `side` = whose side the ball is on (`nigh`), for a shoulder, `legs` = how much is behind it, 1 = all */
  private contest(w: Pl, y: Pl, P: number, nx: number, nz: number, dv = 0, side = 0, legs = 1) {
    const S = this.S, b = S.ball, R = S.rng, r = y.rub, bx = b.x - w.x, bz = b.z - w.z, hides = clamp01(Math.abs(r.far) * r.lean * this.steers[y.id]); if (!R.chance(Math.min(0.92, P * (1 - RUB.HIDDEN * hides) * (1 + RUB.SIDES * side)))) { S.dr.push = Math.min(1.1, S.dr.push + 0.4 * legs); return; }
    y.cool = 0.55; if (hypot(bx, bz) < RUB.PART * 0.85 && bx * Math.sin(w.face) + bz * Math.cos(w.face) > -0.25 && this.takes(w, y, 0.62, side)) { S.gain(w, true); if (b.owner === w) S.emit({ e: 'steal', p: w }); return; }
    const v = hypot(y.vx, y.vz), k = v > 1 ? (v + 1.4) / v : 1; S.rules.off = null; b.owner = null; b.last = y; b.lastTeam = y.team; b.target = null; b.shot = null; b.hot = 0; b.curl = b.lift = b.wob = 0; b.vx = y.vx * k + nx * 0.9; b.vz = y.vz * k + nz * 0.9; b.vy = 0.7; S.sinceKick = 0.2; S.lastPassFrom = null; this.onward(nx, nz, dv + 0.9, side);
  }
  /** a man has been thrown off the ball along (nx, nz) with dv m/s, and it has taken his pace: only a little of the blow stays in it, it rolls on where he was running. So it is there for whoever has moved him, and not at the feet of the one who was moved.
   *  `side` = whose side it was on: one at the near foot stays on the side the shoulder came from, one behind his body rolls away with him */
  private onward(nx: number, nz: number, dv: number, side = 0) { const b = this.S.ball, out = clamp(b.vx * nx + b.vz * nz, 0, dv) * (1 - RUB.DRAGS) + RUB.SPILL * side; b.vx -= nx * out; b.vz -= nz * out; }
  /** two men run into each other: whoever is lighter or not ready feels it more, and nobody dribbles through a body */
  bump(a: Pl, q: Pl, nx: number, nz: number, c: number) {
    const S = this.S, b = S.ball, o = b.owner; if (S.phase !== 'play' || S.so || !a.idx || !q.idx || a.rub.grip < 0.8 || q.rub.grip < 0.8 || lunging(a) || lunging(q)) return;
    const s = clamp((c - 3) * 0.08, 0.05, 0.5), ma = this.mass(a, q), mb = this.mass(q, a), M = ma + mb, far = hypot((a.x + q.x) / 2 - b.x, (a.z + q.z) / 2 - b.z), fa = this.reels(q, a, -nx, -nz, c, far), fb = this.reels(a, q, nx, nz, c, far); for (const [p, x, m] of [[a, -1, mb], [q, 1, ma]] as const) { const r = p.rub; this.blow(p, nx * x, nz * x, 0, (s * 2 * m) / M); this.skid(p, p === a ? q : a, nx * x, nz * x, m / M); r.grip = Math.min(r.grip, 1 - s); r.poise = Math.max(0, r.poise - (s * m) / M); }
    // near the ball it may take one of them off his feet, the one it has hit worse, never both
    if (Math.max(fa, fb) > RUB.TRIP && fa !== fb && far < RUB.BALL) { const [w, y, x, f] = fa > fb ? [q, a, -1, fa] : [a, q, 1, fb]; this.crash = S.now; this.say(w, y, { e: 'clash', p: w, on: y, s: clamp(0.1 + s * 0.8, 0.3, 0.5) }); this.reel(y, 0.5); this.fell(w, y, nx * x, nz * x, f); return; }
    // only a real crash in the fight for the ball is heard; most of the time they just get into each other's way
    if (c > 8 && S.now - this.crash > 4 && far < 1.6) { this.crash = S.now; this.say(a, q, { e: 'clash', p: ma > mb ? a : q, on: ma > mb ? q : a, s: clamp(0.1 + s * 0.8, 0.3, 0.5) }); if (o === a || o === q) { const w = o === a ? q : a, x = o === a ? -1 : 1; this.contest(w, o, s * (S.manned(o.team) ? lerp(0.35, 0.9, S.hard) : 0.8), nx * x, nz * x); } }
  }

  // ------------------------------------------------------------------ the shoulder
  /** nobody's ball: the man beside him on the way to it */
  rival(p: Pl): Pl | null { if (p.rub.foe && p.rub.press > 0.1) return p.rub.foe; let b: Pl | null = null, m = 1.4; for (const q of this.S.ps) { if (q.team === p.team || !upright(q)) continue; const d = hypot(q.x - p.x, q.z - p.z); if (d < m) { m = d; b = q; } } return b; }
  /** he has only just thrown himself at somebody or stretched a boot out: 1 = he has not begun to gather himself .. 0 = both feet are under him, and nothing is left of it. The same for everybody, whoever plays him */
  private hasty(p: Pl) { return 1 - smooth(RUB.GATHERS, RUB.SET, this.S.now - this.threw[p.id]); }
  /** throws his shoulder in: on the run, at a man who runs beside him. Anything else is no shoulder and nothing happens */
  charge(p: Pl, o: Pl): boolean {
    const S = this.S, dx = o.x - p.x, dz = o.z - p.z, d = hypot(dx, dz) || 1, nx = dx / d, nz = dz / d; if (p.state !== 'move' || p.cool > 0.1 || p.leap || this.out[p.id] > 0.3 || !p.idx || !o.idx || o.off || o.leap || (o.state !== 'move' && o.state !== 'kick') || d > RUB.REACH || hypot(p.vx, p.vz) < RUB.RUN) return false;
    const beside = Math.cos(p.face - o.face), turns = beside < RUB.BESIDE; if ((turns && !(beside > RUB.ANGLE && this.closes(p, o, nx, nz, d))) || Math.abs(nx * Math.sin(o.face) + nz * Math.cos(o.face)) > 0.78) return false;
    const to = turns ? o.face : p.face; S.setState(p, 'charge', 'barge' + (nx * Math.cos(to) - nz * Math.sin(to) > 0 ? '' : '_M')); const swing = clamp((d - 0.88) / 0.1, 1.3, 4.2) * (1 - RUB.PUSH * this.hasty(p)), add = clamp(o.vx * nx + o.vz * nz + swing - p.vx * nx - p.vz * nz, 0, 4); p.vx += nx * add; p.vz += nz * add; p.slideHit = false; p.pressT = 0; p.shuffle = false; p.prey = o; this.turned[p.id] = 1 - smooth(0.3, 0.75, beside); return true;      // half a step away he gets there with some speed, glued to him he has nothing to swing with
  }
  /** He runs at a runner from the side to shut the way. Where the ball is clearly nearer to him than the man it is a matter for his boot, and so it is with a man who only stands there */
  private closes(p: Pl, o: Pl, nx: number, nz: number, d: number) { const b = this.S.ball; return hypot(o.vx, o.vz) > RUB.RUN && (p.vx - o.vx) * nx + (p.vz - o.vz) * nz > 1 && hypot(b.x - p.x, b.z - p.z) > d - 0.25; }
  /** the last step of it: his chest was towards the man, now he turns the way that one runs and his shoulder is there first */
  private squares(p: Pl, dt: number) { const o = p.prey; if (o && !p.slideHit && Math.cos(p.face - o.face) < 0.8) p.face = wrapPi(p.face + clamp(wrapPi(o.face - p.face), -RUB.SQUARES * dt, RUB.SQUARES * dt)); }
  /** he has seen p coming from (nx, nz) and turns into his shoulder just before it lands. Once they have been leaning on each other for a while there is nothing left to time */
  private meets(o: Pl, p: Pl, nx: number, nz: number) {
    const r = o.rub, me = this.S.who(o), x = me ? me.mx : o.wx, z = me ? me.mz : o.wz, m = hypot(x, z); return o.state === 'move' && m > 0.2 && (r.foe !== p || r.t < RUB.TIMELY) ? RUB.READY * smooth(RUB.INTO, RUB.FULL, (x * nx + z * nz) / m) : 0;
  }
  /** it lands. Run-up, balance and position on one side, readiness on the other: whoever leans against it in time takes most of it away */
  barge(p: Pl, o: Pl) {
    const S = this.S, R = S.rng, b = S.ball, dx = o.x - p.x, dz = o.z - p.z, d = hypot(dx, dz) || 1, nx = dx / d, nz = dz / d, v = hypot(o.vx, o.vz), had = b.owner === o, near = had || hypot(b.x - p.x, b.z - p.z) < 1.7, late = !had && b.last === o && S.sinceKick < 0.6; p.slideHit = true; this.heard(p, o);
    const ux = v > 1 ? o.vx / v : Math.sin(o.face), uz = v > 1 ? o.vz / v : Math.cos(o.face), lead = -(nx * ux + nz * uz) * d, back = nx * Math.sin(o.face) + nz * Math.cos(o.face), come = (p.vx - o.vx) * nx + (p.vz - o.vz) * nz, close = clamp(come, 0, 4.5), square = 1 - smooth(0.3, 0.85, Math.abs(lead)), mine = S.manned(p.team), his = S.manned(o.team);
    // Between two people and between two computers the same shoulder is worth the same. Between a person and the computer two things are added:
    // nudge: the computer likes to throw it glued to him, without any swing, and that alone shall not take the ball off somebody who just runs on
    // drive: a person who is level with a running man and has more behind it than the 4.2 m/s of half a step (a run-up of his own, or he is the faster of the two) runs him off his feet
    const nudge = his && !mine ? 1 - smooth(0.3, 1.8, come) : 0, drive = mine && !his ? square * smooth(4.5, 6, v) * Math.max(smooth(4.2, 5.2, come), smooth(1.2, 2.6, hypot(p.vx, p.vz) - v) * smooth(2, 3.5, come)) : 0;
    // spare: on KOLAY the computer's shoulder seldom gets through to the side of the man at the keyboard, and from behind it only bumps into him
    // met: turned into in time it is worth less, and it is the one who has thrown it who needs a moment before he can go in again. Only a person times that. The computer's man turns into everybody in the step he feels him,
    // sooner than any eye: with him counts what weight he really has on the other one by then (`lean`)
    // tips: he runs, all of his weight is on the foot he is thrown over, and he has set nothing against a shoulder that comes from beside him with a swing. Whoever turns into it or has the other foot down is not tipped, however heavy the other one is
    // shove: they have wrestled and that one gives way already. Then there is no swing and yet something behind it, unless he puts his own weight against it
    const met = S.who(o) ? this.meets(o, p, -nx, -nz) : 0, foot = this.stands(o, nx, nz), heavy = smooth(1, 1.12, p.power / o.power), bare = 1 - Math.min(1, Math.max(o.rub.lean, met)), tips = RUB.TIPS * this.foot(o, nx, nz) * smooth(RUB.RUN, 5, v) * bare * square * smooth(1.8, 4, come) * (his && !mine ? 1 - S.ease : 1);
    // haste: he has only just thrown another one or lunged for the ball, whoever hammers the button does not get the weight of a single good one behind each. legs: what he has pushed off with, 1 = both. side: whose side the ball is on, the same for everybody
    const haste = this.hasty(p), legs = 1 - RUB.PUSH * haste, side = this.nigh(p, o); this.threw[p.id] = S.now;
    const shove = p.rub.foe === o ? RUB.SHOVE * Math.max(0, p.rub.edge) * p.rub.press * bare * (1 - nudge) : 0, spare = his && !mine ? S.ease * (0.08 + 0.25 * smooth(0.3, 0.65, back)) : 0, open = had && hypot(b.x - o.x, b.z - o.z) > 0.95 ? 0.1 : 0, x = tips * (0.3 + 0.7 * heavy) + shove + this.weight(p, lead) * (0.62 - 0.09 * nudge + 0.075 * close + 0.2 * square + 0.08 * this.stands(p, -nx, -nz) /* he pushes off the foot that is away from him */) + open - this.weight(o, -lead) * (0.64 + 0.3 * Math.max(o.rub.lean, met) + 0.16 * o.rub.hold) - (o.juke > 0 ? 0.25 : 0) - 0.2 * (1 - smooth(1, 2.6, S.now - this.took[o.id])) /* the second one in a row does not surprise him */ - RUB.HASTE * haste - spare + R.range(-0.13, 0.13);
    if (x > -0.1) this.took[o.id] = S.now; p.vx -= nx * close * 0.6; p.vz -= nz * close * 0.6; p.rub.poise = Math.max(0, p.rub.poise - 0.2); const say = (hard: boolean, s: number) => S.emit({ e: 'tackle', p, on: o, hard, s });
    if (x < -0.1) { this.blow(p, -nx, -nz, 1.3 + Math.min(1, -x), 0.7); this.reel(p, 0.6); this.blow(o, nx, nz, 0.25, 0.25); p.rub.poise = Math.max(0, p.rub.poise - 0.25); p.daze = 0.3; p.cool = 0.6; say(false, 0.24); }      // like running into a wall
    // it does not get through. What it does all the same goes by the legs behind it: a row of half ones shall not wear him out, nor shake the ball loose, as quickly as so many real ones
    else if (x < 0.16) { this.blow(o, nx, nz, 0.7 * legs, 0.4 * legs); this.blow(p, -nx, -nz, 0.4 + 0.7 * met, 0.3 + 0.2 * met); o.rub.poise = Math.max(0, o.rub.poise - 0.18 * legs); p.cool = 0.5 + 0.3 * met; say(false, 0.28); if (had) this.contest(p, o, 0.12 * legs, nx, nz, 0.7 * legs, side, legs); }
    else {
      // on which foot it catches him, how fast he runs and what is left of his balance decide what becomes of it. KOLAY spares the man at the keyboard, and whoever has just found his feet again is not sent down a second time.
      // That KOLAY makes the computer lighter and slower, so that a person runs up to it with ease, shall cost it the ball, not its feet: what would only floor it for that makes it stagger
      const soft = his ? S.ease : 0, frail = S.rival(o.team) ? S.ease * (0.12 + 0.45 * drive) : 0;
      // caught: he runs, the other one comes from beside him with a swing, and he has set nothing against it. Then the wrong foot and the heavier man tell more
      // footing: the slower he is as it lands, the sooner a foot is under him again, as far as he has the balance for it: then he staggers instead of falling. At a full sprint nothing is left of it
      const footing = RUB.FOOTING * o.rub.poise * (1 - smooth(RUB.TROT, RUB.SPRINTS, v)), caught = bare * square * smooth(2, 4, come) * smooth(RUB.TROT, 6.5, v) * Math.min(1, foot + smooth(1, 1.25, p.power / o.power)), f = x - shove - RUB.KEEPS * tips - RUB.TURNED * this.turned[p.id] + 0.2 * (1 - o.rub.poise) + 0.3 * foot + RUB.CAUGHT * caught * (1 - RUB.SURE * o.rub.poise) + 0.12 * smooth(6, 8, v) + (Math.abs(back) > 0.7 ? 0.12 : 0) + 0.45 * drive - 0.3 * soft - (S.now - o.rub.fell < 2.2 ? 0.5 : 0), down = v > RUB.TROT && f - frail - footing > RUB.FLOOR;
      // he takes over the pace the other one came with, by weight, and on top of it what that one's legs put behind it
      const dv = 0.1 + 0.62 * close * (p.power / o.power) + 1.7 * Math.min(0.9, x); p.cool = 0.35; this.blow(o, nx, nz, dv, 0.55 + 0.5 * x); this.reel(o, clamp(0.1 + 0.27 * dv + 0.15 * foot + 0.2 * drive, 0.4, 1.1)); o.rub.poise = Math.max(0, o.rub.poise - 0.35 - 0.4 * x); o.vx *= 0.9; o.vz *= 0.9; say(down, clamp(0.3 + 0.5 * x, 0.32, 0.85));
      if (f > RUB.ROCK - 0.15 * drive) { S.knock(o, o.vx, o.vz, down ? clamp(0.3 + 0.45 * x, 0.44, 0.72) : 0.3, false, p); if (had) this.onward(nx, nz, dv, side); this.aside(o, nx, nz); o.cool = 0.6; if (had && !b.owner && hypot(b.x - p.x, b.z - p.z) < 1.15 && this.takes(p, o, 0.7, side)) { S.gain(p, true); if (b.owner === p) S.emit({ e: 'steal', p }); } }
      else { o.daze = Math.max(o.daze, 0.18); if (had) this.contest(p, o, clamp(0.45 + 0.7 * (x - 0.16), 0.45, 0.85) - 0.2 * nudge, nx, nz, dv, side); }
    }
    S.rules.contact(p, o, { ball: near, speed: 3.5 + close, behind: back > 0.72, late, slide: false });
  }
  /** nobody there: he has thrown himself past him and pays with his own balance */
  whiff(p: Pl) { const r = p.rub, v = hypot(p.vx, p.vz) || 1; p.cool = 0.5; p.daze = 0.25; this.threw[p.id] = this.S.now; r.poise = Math.max(0, r.poise - 0.15); this.blow(p, p.vx / v, p.vz / v, 0, 0.35); }

  // ------------------------------------------------------------------ after the whistle
  /** a word with the culprit, sometimes two hands in his chest: all of it inside the pause the referee needs anyway. Cards have a scene of their own */
  private scuffle() {
    const S = this.S, f = S.foul, s = S.set; if (!f || !s || s.why !== 'foul' || s.kind !== 'freekick' || S.shown || !f.by.idx) return;
    if (this.seenFoul !== f.t) { this.seenFoul = f.t; let m: Pl | null = null, bd = 5.5; for (const p of S.mates(f.on.team)) { const d = hypot(p.x - f.by.x, p.z - f.by.z); if (p.idx && upright(p) && d < bd) { bd = d; m = p; } } this.row = m && S.rng.chance(0.35 + f.sev * 0.4) ? { m, by: f.by, at: f.t, st: 0 } : null; }
    const w = this.row; if (!w) return; const { m, by } = w, dx = by.x - m.x, dz = by.z - m.z, d = hypot(dx, dz) || 1, nx = dx / d, nz = dz / d;
    if (w.st === 0) { if (S.phaseT > 0.95 || m.state !== 'move') { this.row = null; return; } m.wx = d > 0.7 ? nx : 0; m.wz = d > 0.7 ? nz : 0; m.run = d > 1.6; m.shuffle = false; if (by.state !== 'move') return; by.wx = by.wz = 0; by.run = false; if (d < 0.95) { S.setState(m, 'emote', 'push'); m.t = 0.14; m.wx = m.wz = 0; m.vx = nx * 0.6; m.vz = nz * 0.6; m.face = Math.atan2(nx, nz); by.face = Math.atan2(-nx, -nz); w.st = 1; } }
    else if (w.st === 1 && m.t >= 0.31) { if (d > 1.15) { this.row = null; return; } /* he has walked on: the hands find nobody */ S.setState(by, 'emote', 'shoved'); by.vx = nx * 2.6; by.vz = nz * 2.6; by.wx = by.wz = 0; w.st = 2; S.emit({ e: 'clash', p: m, on: by, s: 0.2 }); }
  }
}
