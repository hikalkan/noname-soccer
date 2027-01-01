import type { Vector3 } from 'three';
import { clamp, damp, DEG, hypot, lerp, smooth } from '../core/math.ts';
import { F } from './field.ts';
import { goal, Spring } from './follow.ts';
import type { Sim } from './sim.ts';

/** Where the lens stands, metres: how high, and how far from the middle of the pitch. That is behind the near stand, which makes way for it (IN_WAY in stadium.ts). From so far away through a long lens the men over there are hardly smaller than those over here, and the near half of the pitch takes so little of the picture that there is room for high balls over the far one. Any further back and the way there from the close camera would be a leap */
const HIGH = 27, BACK = 108;
/** Where the touchlines lie in the picture, as shares of the way from its middle to the edge: the near one just over the lower edge, with room for the feet of a man who throws in. All that is left over the far one belongs to the high balls, for the lens never looks up after them: 15 m over the middle of the pitch and 11 m over the far line are still in the picture. Any more of it and the men would get too small */
const NEAR = 0.935, OVER = 0.305;
/** From there on a narrower window has a higher lens, and by so much at the most: any further and the men would get too small. From up there the pitch is deeper, so the lens is open further and shows more to the left and right, and the lines stay where they are */
const NARROW = 4 / 3, TALL = 1.07;
/** half the opening of a lens at that height that puts both lines there, as its tangent, and how far down it looks, radians */
const lens = (high: number) => { const far = Math.atan(high / (BACK + F.HZ)), q = Math.tan(Math.atan(high / (BACK - F.HZ)) - far), a = 2 * NEAR * OVER * q, b = NEAR + OVER, open = (Math.sqrt(b * b + 2 * a * q) - b) / a; return { open, tilt: far + Math.atan(OVER * open) }; };
/** how fast the lens answers, how much faster when the ball is about to get to the edge, a little of that for one of our men, and the seconds it therefore trails behind: so far ahead it has to look. The m/s2 at which it sets off, and how far it may stand beside its place before it does, as a share of half the picture and in metres at the least */
const PACE = 4, PULL = 4, LAG = 2 / PACE, START = 85, REST = 0.11, STEP = 1.7;
/** and it sets off with no more than so many halves of the picture per s2 while nothing is about to get lost: with the ball on the near side of a narrow window the picture is only some twenty metres wide, and what is a soft start elsewhere is a jerk in it */
const SOFT = 6;
/** a lens that has just gone the other way, m/s, lets that much more than REST pass before it goes back, and until then it does not even creep there: whoever only checks his step does not swing the picture. And how fast it forgets that way, 1/s */
const TURN = 1.2, STAY = 1.6, FADE = 2;
/** Shares of half the picture where the ball is: the room in front of whoever runs with it, how far out the goal may be when the lens stops in front of it, and how far out the ball itself, by composition and in the very last resort */
const AHEAD = 0.36, GOAL = 0.68, KEEP = 0.76, EDGE = 0.84;
/** m/s that count as a full run, with the ball and of the ball alone */
const RUN = 6.5, ROLL = 14;

/** The camera of the arcade halls: both touchlines are always in the picture, so it only ever goes along the pitch. How high it is, how far away, where it looks and how far it is open does not change during a match.
 *  Where the ball is going to be it knows like Follow does, and like that one it takes the same way at any frame rate */
export class Panorama {
  private x = new Spring(); private tx = 0; private flow = 1; private side = 0; private shot = 0; private lean = 0; /** the way the lens has gone lately, m/s: what is long past fades */ private run = 0;

  /** moves the lens P and the point L it looks at. clock = speed of the match, 1 = real time. Returns its opening from top to bottom, degrees, and half the width of the picture at the far line, metres */
  update(dt: number, S: Sim, ball: Vector3, aspect: number, clock: number, snap: boolean, P: Vector3, L: Vector3) {
    const n = Math.max(1, Math.round(dt * 120)), h = dt / n, ease = (a: number, b: number, k: number) => (snap ? b : damp(a, b, k, dt)); this.flow = ease(this.flow, clock, 6);
    const high = HIGH * clamp(NARROW / aspect, 1, TALL), { open, tilt } = lens(high), half = (z: number) => open * aspect * ((BACK - z) * Math.cos(tilt) + high * Math.sin(tilt));
    // a whistle: look at the place, not at the ball that rolled away. Once everybody stands there that goes for any set piece: the picture may be cut one step of the match before the ball in it lies on its place
    const B = S.ball, s = S.set, play = S.phase === 'play', at = s && (S.phase === 'setpiece' || (S.phase === 'dead' && (s.why || s.kind === 'throwin' || s.kind === 'penalty'))) ? s : null, bx = at ? at.x : ball.x, bz = at ? at.z : ball.z, vx = at ? 0 : B.vx, o = at ? null : B.owner, wide = half(bz);

    // ---- where the ball will be once the lens is there: S.pred is its path in tenths of a second, S.interT when somebody gets to it
    const wait = snap ? 0 : LAG * this.flow, free = play && !o && S.pred.length > 88; let a = bx;
    if (o) a = lerp(bx, o.x, 0.5) + o.vx * wait * 0.85; else if (free) { const k = clamp(Math.min(wait, S.interT[0], S.interT[1]) * 10, 0, 28.9), i = Math.floor(k); a += lerp(S.pred[i * 3], S.pred[i * 3 + 3], k - i) - S.pred[0]; }

    // ---- room in front of the one who runs, or of the ball, and a little of it on the way of the side that has it. When that changes the picture swings over slowly
    const team = at ? at.team : (o ?? B.target)?.team ?? B.lastTeam; this.side = ease(this.side, clamp(0.35 * S.dir[team] + (o ? o.vx / RUN : free ? vx / ROLL : 0), -1, 1), 1.6); let tx = a + this.side * AHEAD * wide;
    // a shot is brewing or flying: the goal comes in before the ball is there. And no further than the goal the lens never goes, there is nothing more to be seen
    const [aim, much] = goal(S), sx = Math.sign(bx), end = Math.max(0, F.HX - GOAL * half(Math.max(bz, F.GW))), sk = Math.sign(aim) === sx ? much * smooth(42, 28, hypot(aim - bx, bz)) : 0; this.shot = ease(this.shot, sk, sk > this.shot ? 5 : 1.6); tx = clamp(lerp(tx, sx * end, this.shot * 0.8), -end, end);

    // ---- Everybody at this computer wants to see himself as well. The lens leans over to those without the ball as long as they and the ball fit into one picture; of two on either side none has the better seat
    let most = 0, least = 0; const led: [x: number, vx: number, w: number, k: number][] = []; if (play && S.cfg.human) for (const { man } of S.people.all) if (man !== o && !man.off) {
      const x = man.x + man.vx * wait * 0.85, w = half(man.z), by = x - tx, k = 1 - smooth(1, 1.3, Math.abs(x - a) / (KEEP * wide + 0.88 * w)), go = Math.sign(by) * Math.max(0, Math.abs(by) - 0.88 * w) * k; most = Math.max(most, go); least = Math.min(least, go); led.push([man.x, man.vx, w, k]);
    }
    this.lean = ease(this.lean, most + least, 5); tx = clamp(tx + this.lean, a - KEEP * wide, a + KEEP * wide);

    // ---- fly there in small steps, each with the ball and the place where they were at that moment. A place close by is no reason to set off: touches and feints end there
    const f = this.x; if (snap) { f.set(tx, o ? o.vx : free ? vx : 0); this.run = 0; }
    else for (let i = 1; i <= n; i++) {
      const ago = (n - i) * h * clock, t = lerp(this.tx, tx, i / n), e = t - f.x; let hurry = smooth(0.55, EDGE, Math.abs(bx - vx * ago - f.x) / wide); for (const [x, v, w, k] of led) hurry = Math.max(hurry, 0.35 * k * smooth(0.85, 1.05, Math.abs(x - v * ago - f.x) / w));
      const held = smooth(0, TURN, -this.run * Math.sign(e)) * (1 - hurry), rest = Math.max(STEP, REST * half(0)) * (1 + STAY * held); f.to(t - lerp(0.85, 1, held) * clamp(e, -rest, rest), PACE + PULL * hurry, h, lerp(Math.min(START, SOFT * wide), START, hurry)); this.run = damp(this.run, f.v, FADE, h);
    }
    this.tx = tx; const off = bx - f.x; if (Math.abs(off) > EDGE * wide) { const v = vx * this.flow; f.set(bx - Math.sign(off) * EDGE * wide, off > 0 ? Math.max(f.v, v) : Math.min(f.v, v)); }

    P.set(f.x, high, BACK); L.set(f.x, 0.9, BACK - (high - 0.9) / Math.tan(tilt)); return { fov: (2 * Math.atan(open)) / DEG, half: half(-F.HZ) };
  }
}
