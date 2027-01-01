import { clamp, hypot, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { F } from './field.ts';
import { isDive, reachTime } from './keeper.ts';
import { G, type Sim } from './sim.ts';
import type { Ball, Pl, Save } from './types.ts';

/*
 * What a keeper's hands make of a ball they do not hold.
 * The ball turns where it has met them, and only its velocity changes. The palm decides how much of its pace is left: hardly any goes when it is only led
 * past the post, most of it when it is sent back where it came from. The keeper picks a way out that his arms are still strong enough for: over the bar,
 * round a post, out to the side or in front of him, and rather not to where a rival waits. One he can nearly hold may only drop off his hands. At full stretch he is less exact, and then the frame may be in the way.
 * And there it matters how much of the hand is behind it, and whether it was there in time (HAND). A palm that waits for the ball slaps it out to the side, off one that is still flying it springs up and comes down near him, fingertips only show it on
 * for a corner. How far he had to go, how hard it came, from where, and the spin it brings along (SPIN) make the difference. The dice only spread it a little.
 * He meets it two to four metres in front of his line, and from there the way past the post is hardly a turn at all. That is a way for fingertips: a palm that stands behind the ball does not let it by (`skims`).
 */
/** from the middle of post or bar to the middle of a ball that touches it */
const TOUCH = F.BALL + F.POST;
/** the keeper himself, for a ball that has just left his hands or his boot: metres either side of the middle of him, and the top of his head. On his feet he bends over it, his CHEST is so far in front of his hips. In a dive his trunk is stretched out behind his ARMS, from his hips to so many metres short of the ball */
const BODY = { WIDE: 0.22, TALL: 1.92, CHEST: 0.2, ARMS: 0.25 };
/** One hand at full stretch. All of its palm gets behind a ball up to PALM metres from where he took off and up to HEAD metres above the turf, from TIPS and from TOP on it is only the fingertips: what they and what the palm are worth against the pace of the ball (WEAK, FIRM).
 *  A hand that is there SET seconds before the ball has come to rest, one that is so much too LATE is still flying: only that share of its strength is left (FLIES), and its fingers give way (GRIP).
 *  With more than a sixth of a second in hand he does not leave the ground yet, he takes another step (`facing` in keeper.ts): SET has to be well below that */
const HAND = { PALM: 2.05, TIPS: 3.15, HEAD: 2.05, TOP: 2.55, WEAK: 15, FIRM: 31, SET: 0.12, LATE: -0.08, FLIES: 0.55, GRIP: 0.5 };
/** What one hand minds about a way past the frame, in the measure of `Way.cost`. To let the ball by with hardly a turn a whole palm has to be held EDGE-on to it: all of that counts for a turn with a cosine of TURN[1], nothing for one of TURN[0],
 *  and a soft ball can still be led like that, a hard one can not (PACE, m/s). A hand that is still flying aims at nothing (BLIND). And an arm that is stretched out to the side, FAR metres from where he took off, gets hardly under the ball to lift it over the bar (BESIDE) */
const SKIM = { EDGE: 0.36, TURN: [0.5, 0.9], PACE: [14, 32], BLIND: 0.5, BESIDE: 0.3, FAR: [1, 2.2] } as const;
/** off one hand it skids on to the side it was going to anyway: the share of the angle at which it has come across that it keeps */
const SKID = 0.4;
/** A ball that turns about its own axis bites into the palm and jumps off it against the way it was bending: radians for every m/s² of its bend (`Ball.curl`), and the most that can be. KEPT = the share of the bend it takes along when it goes back up the pitch,
 *  no more than so many m/s² for every m/s: AWAY from his goal, and back towards it (HOME), where hardly any is left: no ball he has beaten away finds its way in by itself */
const SPIN = { TURN: 0.035, MOST: 0.25, KEPT: 0.35, AWAY: 0.25, HOME: 0.08 };
/** What he turns back into play always goes at least a little up the pitch, never along his own line. Radians from the straight way in; at the mark further, there the referee stands beside the goal */
const UPFIELD = 1.62, MARK = 2;
/** a ball on its new way: unit vector and pace, m/s. `cost` = how little he likes it, and WALL = it would have to go through him */
interface Way { x: number; y: number; z: number; v: number; cost: number }
const WALL = 99;

/** The share of its pace a ball keeps when a palm turns it by the angle with cosine `c`: what runs along the palm loses to `slip`, what runs into it comes back with `give` */
function keeps(c: number, give: number, slip: number) {
  const s = Math.sqrt(Math.max(1e-6, 1 - c * c)), k = (give + slip) * c, D = Math.sqrt(k * k + 4 * s * s * give * slip);
  const t = c > 0 ? (k + D) / (2 * s * slip) : (2 * s * give) / (D - k);      // how far the palm is tilted out of the way of the ball
  return hypot(slip * t, give) / hypot(1, t);
}
/**
 * How far his arms can give with it, 0..1: then it drops in front of him instead of flying off. For that both hands have to be behind it, he needs a moment to set them, and it must not come too hard:
 * the longer his arms are already, the sooner it is too hard for them. In front of his chest they have the most way to give, over his head hardly any, and what comes across his palms slides off them.
 * In a dive his chest is as high as the ball, whatever height that is, and his palms run along his arms, from his hips to it
 */
function cushion(b: Ball, p: Pl, s: Save, V: number, far: number, hot: boolean) {
  const dive = isDive(s.kind), dx = b.x - p.x, dz = b.z - p.z, D = hypot(dx, dz) || 1, px = dive ? dx / D : Math.cos(p.face), pz = dive ? dz / D : -Math.sin(p.face);
  const most = lerp(30, 26, far), across = Math.abs(b.vx * px + b.vz * pz) / V, chest = dive ? 1 : lerp(0.65, 1, smooth(0.2, 0.8, s.y)) * lerp(1, 0.25, smooth(1.4, 2.1, s.y));
  return smooth(most, most - 10, V) * lerp(1, 0.6, far) * smooth(0.02, 0.18, s.hit) * chest * lerp(1, 0.3, smooth(0.3, 0.8, across)) * (hot ? 0.35 : 1);
}
/** the angle that leads past something `side` metres beside the straight way and `room` metres ahead, with `gap` metres between the middles */
const past = (room: number, side: number, gap: number) => Math.atan2(side, room) + Math.asin(clamp(gap / Math.max(hypot(room, side), 1e-3), -1, 1));

/** he gets something to the shot and cannot hold it. Where it is and where it came from stay as they are. `spin` = the bend it had when it got to him, see `Ball.curl` */
export function beat(S: Sim, p: Pl, s: Save, hot: boolean, pen: boolean, spin = 0) {
  const b = S.ball, R = S.rng, goal = -S.dir[p.team], V = Math.max(0.1, hypot(b.vx, b.vy, b.vz)), room = F.HX - s.x * goal, atGoal = b.vx * goal > 0.5 * V;
  const need = s.z - s.z0, out = Math.sign(Math.abs(need) > 0.3 ? need : s.z) || 1, one = s.out === 'tip', limb = s.kind === 'leg' || s.kind === 'block';
  // how much of his hand gets there, 0 = the palm .. 1 = fingertips, and whether it has come to rest by then, 0..1. That goes by the way he had to fly for it and by the time he had, so a shot from far away is another one than the same shot from close up
  const reach = hypot(s.x - s.x0, need), tips = one ? Math.max(smooth(HAND.PALM, HAND.TIPS, reach), smooth(HAND.HEAD, HAND.TOP, s.y)) : 0, set = smooth(HAND.LATE, HAND.SET, s.hit - reachTime(reach, s.y)), palm = one ? (1 - tips) * lerp(HAND.FLIES, 1, set) : 1;
  // how far he had to stretch, and what his arms are worth out there: behind the ball he can stop it dead, fingertips only show it another way
  const far = smooth(0.4, 1.25, hypot(s.x - p.x, s.z - p.z, Math.max(0, s.y - 1.5))), arms = lerp(46, lerp(HAND.WEAK, HAND.FIRM, palm), far) * lerp(0.75, 1, smooth(0.1, 0.35, s.hit)) * (hot ? 0.75 : 1) * (0.8 + 0.25 * p.skill);
  const soft = limb || one ? 0 : cushion(b, p, s, V, far, hot), spilt = R.chance(soft * (0.95 - 0.5 * p.skill)) /* the better he is the more often he leads it away */, firm = () => R.range(0.17, 0.38);
  let give = limb ? R.range(0.28, 0.48) : spilt ? lerp(0.17, 0.07, soft) + R.range(-0.03, 0.03) /* the less they can give the nearer to a firm palm */ : firm(); const slide = lerp(0.55, 0.76, far) + R.range(-0.06, 0.06); let slip = spilt ? slide * lerp(1, 0.6, soft) /* palms that go with it have hold of it longer: they take from what runs along them as well */ : slide;
  /** how exactly he finds the way past the frame */
  const gap = TOUCH + (pen ? 0.3 : clamp(0.3 + R.gauss() * (0.07 + 0.14 * far + (hot ? 0.05 : 0)), -0.13, 0.8));

  /** `turn` = from the straight way to the goal line, 0, to the straight way back up the pitch, pi, on that `side`; `rise` = above the turf; `grip` = how much of what runs along his hand it leaves the ball, 1 = as ever */
  const way = (turn: number, side: number, rise: number, risk: number, grip = 1): Way => {
    const h = Math.cos(rise), x = goal * Math.cos(turn) * h, y = Math.sin(rise), z = side * Math.sin(turn) * h, c = clamp((b.vx * x + b.vy * y + b.vz * z) / V, -1, 1), k = keeps(c, give, slip * grip);
    return { x, y, z, v: Math.min(V * 0.95, V * k + 0.3 * Math.max(0, p.vz * z)), cost: (V * Math.sqrt(Math.max(0, 1 + k * k - 2 * k * c))) / arms + risk };
  };
  const against = (side: number) => (side === out ? 0 : 0.5 * Math.min(1, Math.abs(need)));      // his own weight goes the other way
  /** how far it goes across to that `side` as it comes, radians from the straight way in */
  const lead = (side: number) => Math.atan2(side * b.vz, Math.abs(b.vx));
  /** What it takes one hand to lead it past the frame like that, see SKIM. It is the palm that cannot do it: fingertips bend back, they do nothing else */
  const skims = ({ x, y, z }: Way) => (one ? (1 - tips) * (SKIM.EDGE * smooth(...SKIM.PACE, V) * smooth(...SKIM.TURN, (b.vx * x + b.vy * y + b.vz * z) / V) + SKIM.BLIND * (1 - set)) : 0);
  const over = (): Way => {
    const h = Math.atan2(b.vz, Math.abs(b.vx)) + out * R.range(0.04, 0.25), ahead = room / Math.cos(h); let w = way(0, 1, 0, 0), rise = 0;
    const fall = () => 0.5 * G * Math.pow(ahead / Math.max(2, w.v * Math.cos(rise)), 2);      // what its weight takes off it on the way there
    for (let i = 0; i < 5; i++) { rise = clamp(past(ahead, F.GH - s.y + fall(), gap), 0, 1.4); w = way(Math.abs(h), Math.sign(h) || 1, rise, Math.max(0, 1.9 - s.y) * 0.9 + (one ? 0.3 * palm : 0.2)); }
    w.cost += skims(w) + (one ? SKIM.BESIDE * smooth(...SKIM.FAR, Math.abs(need)) : 0);
    return room < 0.2 || rise > 1.1 || s.y + ahead * Math.tan(rise) - fall() < F.GH + 0.06 ? { ...w, cost: Infinity } : w;      // from too close under the bar, or too soft: that would not get over it
  };
  const round = (side: number): Way => {
    const wide = F.GW - side * s.z, w = way(Math.max(past(room, wide, gap), lead(side) + 0.05), side, Math.max(s.y < 0.4 ? 0.02 : -0.3, Math.atan2(b.vy, hypot(b.vx, b.vz)) * 0.5 + R.range(-0.05, 0.13)), Math.max(0, wide) * 0.12 + (one ? 0.3 * palm : 0.35) + against(side));      // with both hands there, or all of one, he rather keeps it in play than gives a corner away
    w.cost += skims(w); return w;
  };
  /** The way back into play between two angles, and what the spin of the ball adds to it on that side: one that was bending outwards jumps back up the pitch, one that was bending in goes off further to the side.
   *  Off one hand it also matters where it has come from: across to the far post it goes on to the side, on the near post it comes back up the pitch */
  const bend = pen ? 0 : clamp(SPIN.TURN * spin * goal, -SPIN.MOST, SPIN.MOST), back = (from: number, to: number, side: number) => clamp(R.range(from, to) + bend * side - (one ? SKID * lead(side) : 0), pen ? MARK : UPFIELD, Math.PI);
  /** back on the pitch: a high ball he beats down, a low one jumps up off his gloves */
  const hop = () => (s.y > 1.05 ? R.range(-0.6, 0.1) : s.y > 0.55 ? R.range(-0.3, 0.25) : R.range(0.03, 0.42));
  const across = (side: number) => clamp(-side * s.z, 0, 2) * 0.25;      // not across the mouth of his own goal
  /** with one hand he slaps it further out to the side than with two */
  const aside = (side: number) => way(back(pen ? MARK : 1.7, one ? 2.1 : 2.35, side), side, hop(), against(side) + across(side));
  /** right back in front of his goal is where he wants it least when he lies there stretched out */
  const front = () => way(back(2.45, Math.PI, out), out, hop(), one ? 0.5 : 0.1);
  /** Nobody has aimed this one: his hand was still on its way when the ball got there, and it springs up off his fingers. They give way, so it does not go far, but a hard one flies further than a soft one. Off the turf it does not climb over anybody's head.
   *  It is not his strength that decides here but how late he was, and how much of his hand there was for it to hit */
  const springs = () => { const up = smooth(0.3, 1.2, s.y); return way(back(UPFIELD, 2.1, out), out, lerp(0.15, 0.4, up) + R.range(0, lerp(0.3, 0.5, up)), 0, HAND.GRIP); }, loath = 0.6 + tips + 0.8 * set + (one ? 0 : 0.25) + across(out);
  /** let drop: half the way back to where it came from, half to the side his palms lean to. In front of him that is a little either way, beside him they face outwards and it gets away from him */
  const drop = (side: number) => { const lean = R.range(0.05, 0.7) + (side === out ? 0.6 * Math.min(1, Math.abs(need)) : 0), a = clamp(0.5 * Math.atan2(-b.vz, Math.abs(b.vx)) + side * lean, -1.1, 1.1); return way(Math.PI - Math.abs(a), Math.sign(a) || 1, hop(), against(side)); };
  /** a rival near the place where it comes down, or where it is a moment later: the better he is the more he minds. But only with the ball in front of him and a moment to look: whoever flies for it is glad to get it away at all, and does not pick a man for it */
  const looks = lerp(1, one ? 0.2 : 0.5, far) * smooth(0.02, 0.2, s.hit), crowd = ({ x, y, z, v }: Way) => { const T = Math.max(0.6, (y * v + Math.sqrt(Math.pow(y * v, 2) + 2 * G * b.y)) / G); return 0.6 * p.skill * looks * smooth(4.5, 1, S.space(b.x + x * v * T, b.z + z * v * T, 1 - p.team)); };

  /** He has himself in the way, up to the top of his head: a way that leads through him is none. `ahead` = metres from the middle of him to the part that is asked for, along the way he looks */
  const dives = isDive(s.kind), bends = !dives && s.kind !== 'tip' && s.kind !== 'leg', through =({ x, y, z, v }: Way, ahead: number) => {
    const dx = p.x + Math.sin(p.face) * ahead - b.x, dz = p.z + Math.cos(p.face) * ahead - b.z, first = dives ? Math.min(1, BODY.ARMS / (hypot(dx, dz) || 1)) : 1 /* the share of the way to there that is free */, h = hypot(x, z) || 1, T = (dx * x + dz * z) / (h * h * v);
    const under = (t: number) => b.y + (y * v - 0.5 * G * t) * t < BODY.TALL; return T > 0 && (Math.abs(dx * z - dz * x) / h) * first < BODY.WIDE && (under(T) || under(T * first));
  }, blocked = (w: Way) => through(w, 0) || (bends && through(w, BODY.CHEST));
  let best: Way = { x: -goal, y: 0, z: 0, v: 0, cost: Infinity }; const like = (w: Way) => { w.cost += R.range(0, 0.4) + (blocked(w) ? WALL : 0) + (limb || w.x * goal > 0 ? 0 : crowd(w)); if (w.cost < best.cost) best = w; };
  if (spilt) { like(drop(out)); like(drop(-out)); }
  if (best.cost >= WALL) {
    if (spilt) { give = firm(); slip = slide; } /* it cannot drop through him: then his palms are firm after all */ like(front()); like(aside(1)); like(aside(-1)); if ((one || dives) && !limb && !pen) like({ ...springs(), cost: loath }); if (atGoal && !limb) { like(over()); like(round(1)); like(round(-1)); } else if (atGoal && s.kind === 'leg') like(round(out));      // a boot shows it on past the near post, no more
  }
  const { x, y, z, v } = best; b.vx = x * v; b.vy = y * v; b.vz = z * v;
  // over the bar or round the post it goes on straight, that way he has measured. Back in play it still turns, and that takes it a little further round
  const kept = x * goal < 0 ? spin * SPIN.KEPT : 0, most = v * (z * kept * goal < 0 ? SPIN.HOME : SPIN.AWAY); b.curl = clamp(kept, -most, most);
}
