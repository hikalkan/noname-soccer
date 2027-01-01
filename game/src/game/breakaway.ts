import { clamp, damp, hypot, smooth } from '../core/math.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * One man and the keeper. The picture lives on this moment: the frame tightens, a heart beats, the stands get up and a word appears over him. So it has to be
 * true: the way to the goal is open AND nobody is close enough to put a foot in. It only looks at the match, once per picture, and nothing flows back.
 */
/** what it reads of a match */
type Scene = Pick<Sim, 'ps' | 'ball' | 'phase' | 'goalX'>;
/** metres: a rival who comes this near, on whichever side, has a boot or a shoulder in it; beyond the second one he only sees his back */
const HEELS = 1.6; export const AWAY = 2.4;
/** seconds: where the two of them are about to be counts as much as where they are. Whoever flies in is there already, whoever is being left behind is not */
const SOON = 0.2;
/** seconds a man on the ground needs at least before he can get at anybody */
const RISE = 0.3;
/** from here on he is through */
const THROUGH = 0.6;
/** how sure it has to be before anybody says it, and seconds until it is worth saying again */
const SURE = 0.55, AGAIN = 12;
/** seconds the commentator may be ahead of the picture with it, and those between two looks at what is coming */
const EARLY = 0.3, LOOK = 1 / 30;

/** he lies there, and will for a while */
const floored = (q: Pl) => q.state === 'down' && (q.hurt > 0 || q.lock - q.t > RISE);
/** x, z lies on the way that leads dx, dz from here, w metres to either side of it and `more` for every metre */
const inWay = (x: number, z: number, dx: number, dz: number, w: number, more = 0) => { const l = hypot(dx, dz), ahead = (x * dx + z * dz) / l; return ahead > 0.6 && ahead < l && Math.abs(x * dz - z * dx) / l < w + ahead * more; };
/** it takes a moment to be sure of it, and a little longer to give it up */
const settle = (sure: number, c: number, dt: number) => damp(sure, c, c > sure ? 4.5 : 3, dt);

/** 0..1: how much this man has the keeper all to himself, or will have `later` seconds from now if they all run on as they do */
export function alone(S: Scene, o: Pl, later = 0): number {
  const ox = o.x + o.vx * later, oz = o.z + o.vz * later, dx = S.goalX(o.team) - ox, dz = -oz * 0.6, l = hypot(dx, dz), wide = Math.abs(oz); if (!o.idx || l > 27 || l < 4 || wide > 16 || Math.abs(dx) < wide * 0.5) return 0;
  let c = smooth(27, 21, l) * smooth(16, 11, wide); for (const q of S.ps) {
    if (q.team === o.team || !q.idx || q.off || floored(q)) continue; const x = q.x + q.vx * later - ox, z = q.z + q.vz * later - oz;
    if (inWay(x, z, dx, dz, 2.6, 0.12) || inWay(x, z, dx, -oz, HEELS)) return 0;      // he stands where the man runs, or in front of the goal he shoots at: from the wing these are two ways
    const u = q.vx - o.vx, w = q.vz - o.vz, t = clamp(-(x * u + z * w) / (u * u + w * w || 1), 0, SOON); c *= smooth(HEELS, AWAY, hypot(x + u * t, z + w * t)); if (!c) return 0;
  }
  return c;
}

/** He is through, and the picture is about to say so. The commentator begins with the first touch, the picture only when it is sure: whoever is running into the way until then makes it a chance like any other */
export function breaking(S: Scene, o: Pl): boolean {
  let c = alone(S, o), sure = settle(0, c, 1 / 60); for (let t = LOOK; c > THROUGH && t < EARLY + LOOK / 2; t += LOOK) { c = alone(S, o, t); sure = settle(sure, c, LOOK); if (c > THROUGH && sure > SURE) return true; }
  return false;
}

export class Breakaway {
  /** 0..1, softly: how tight the frame is. It belongs to the picture and may outlive the man */ level = 0;
  /** the same for this man and this time he has the ball: whoever wins it, and be it back, begins at nothing */ private sure = 0; private man: Pl | null = null; private had = 0;
  /** seconds until the next word */ private rest = 0;
  /** once per picture. `live` = nothing else is being told. True once, when it is worth a word: the man with the ball is through */
  step(S: Scene, dt: number, live = true): boolean {
    const o = live && S.phase === 'play' ? S.ball.owner : null, c = o ? alone(S, o) : 0; this.level = settle(this.level, c, dt); this.rest = Math.max(0, this.rest - dt);
    if (!o || o !== this.man || o.ownT < this.had) { this.sure = 0; if (o) dt = Math.min(dt, o.ownT + 1 / 60); /* a long picture began before he had it; the step in which he won it counts */ } this.man = o; this.had = o ? o.ownT : 0; this.sure = settle(this.sure, c, dt);
    if (c <= THROUGH || this.sure <= SURE || this.rest) return false; this.rest = AGAIN; return true;
  }
}
