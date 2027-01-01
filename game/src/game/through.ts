import { clamp01, lerp, smooth } from '../core/math.ts';
import * as Math from '../core/simmath.ts';
import { hypot } from './metric.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * The rest of a tackle. A boot mostly wins the ball a good step before the two bodies are near each other, and the man behind it does not stop there: he comes through. Only when he really runs into the
 * man who had the ball does that one feel it, and whoever has got out of his way feels nothing. How hard they meet, the foot he stands on, muscle and balance decide what it costs him: his trunk swings,
 * he staggers, now and then he sits on the grass. No die, and nothing for the referee: the ball came first.
 */
export const THROUGH = {
  /** m/s of two bodies that meet: with less than this nobody feels anything */ TOUCH: 0.5,
  /** the same, and a share of the pace he had when the ball was taken off him: his legs are stopped and the rest of him runs on. Less is hardly more than a touch, and that is as hard as it gets */ SOFT: 2, HARD: 8.5, RUN: 0.4,
  /** what each of them is worth: how hard it was, all of his weight on the foot he is thrown over, all of his balance gone before, muscle the other one has more of */ BLOW: 0.4, FOOT: 0.4, POISE: 0.25, MUSCLE: 0.5,
  /** m/s: whoever stands has both feet on the ground, from there on it is one at a time */ STANDS: 0.8, WALKS: 2.4,
  /** how badly it has caught him: from here on he staggers, from there on he goes down */ TRIP: 0.55, FLOOR: 0.79,
  /** as `knock` takes it: one who staggers has his feet back after half a second, one who goes down gets up as quickly as anybody does */ STAGGER: 0.3, FALL: 0.43,
  /** 1 = right in his back: from here on it counts less and less, from there on not at all. A shoulder or a foul may floor him from there, a clean boot does not */ SIDE: 0.35, BACK: 0.75,
  /** s: nobody loses his feet again so soon */ SPARE: 2.2, /** so much better the man at the keyboard keeps them on KOLAY, where he never goes down for it either */ EASE: 0.12,
};

export class Through {
  private S: Sim; /** man by man: whose ball his boot has just won, how fast that one ran, and 1 = he has run into him and taken his feet */ private from: (Pl | null)[] = Array(22).fill(null); private pace = new Float64Array(22); private hit = new Uint8Array(22);
  constructor(S: Sim) { this.S = S; }
  /** p's boot has won it off o */
  won(p: Pl, o: Pl) { this.from[p.id] = o; this.pace[p.id] = hypot(o.vx, o.vz); this.hit[p.id] = 0; }
  /** after everybody has moved and before bodies are kept apart: they touch where `collide` stops them */
  step(dt: number) {
    const S = this.S; for (const p of S.ps) {
      const i = p.id, o = this.from[i]; if (!o) continue; if (S.phase !== 'play' || o.off || !(this.hit[i] ? this.sways(p, o) : p.state === 'charge' && !o.leap && (o.state === 'move' || o.state === 'kick'))) { this.from[i] = null; continue; }
      const dx = o.x - p.x, dz = o.z - p.z, d = hypot(dx, dz), over = S.clinch.gap(p, o) - d; if (d < 1e-4 || over < 0) continue; if (this.hit[i]) this.part(p, o, dx / d, dz / d, over, dt); else { this.meet(p, o, dx / d, dz / d); if (!this.hit[i]) this.from[i] = null; }
    }
  }
  /** he staggers, or is on his way down, and the other one is on his feet right in front of him. As soon as he lies `across` looks after them */
  private sways(p: Pl, o: Pl) { return o.state === 'down' && (o.t < 0.16 || o.clip.startsWith('stumble') || o.clip.startsWith('trip')) && p.state !== 'down' && p.state !== 'slide' && !p.leap && !p.off; }
  /** `collide` lets everybody through a man who staggers. The one who has run into him does not get through: he has to go round him */
  private part(p: Pl, o: Pl, nx: number, nz: number, over: number, dt: number) {
    const w = Math.min(over, 1.8 * dt), c = (p.vx - o.vx) * nx + (p.vz - o.vz) * nz; p.x -= nx * w * 0.5; p.z -= nz * w * 0.5; o.x += nx * w * 0.5; o.z += nz * w * 0.5; if (c > 0) { p.vx -= nx * c * 0.7; p.vz -= nz * c * 0.7; o.vx += nx * c * 0.3; o.vz += nz * c * 0.3; }
  }
  /** their bodies meet, (nx, nz) = from p to o */
  private meet(p: Pl, o: Pl, nx: number, nz: number) {
    const S = this.S, T = THROUGH, c = (p.vx - o.vx) * nx + (p.vz - o.vz) * nz; if (c < T.TOUCH) return; const hard = smooth(T.SOFT, T.HARD, c + T.RUN * this.pace[p.id]), side = nx * Math.cos(o.face) - nz * Math.sin(o.face), f = this.caught(p, o, nx, nz, side, hard);
    S.emit({ e: 'tackle', p, on: o, hard: false, s: lerp(0.2, 0.42, hard) }); S.clinch.blow(p, -nx, -nz, 0, 0.35 * hard);
    if (f < T.TRIP) { const r = o.rub; S.clinch.blow(o, nx, nz, 0, 0.3 + 0.7 * hard); r.grip = Math.min(r.grip, 1 - 0.6 * hard); r.poise = Math.max(0, r.poise - 0.3 * hard); return; }      // he keeps his feet, but his trunk swings and his boots slip
    // they share their pace, by weight: he goes with the push and not through the man
    this.hit[p.id] = 1; const mp = S.clinch.mass(p, o), k = mp / (mp + S.clinch.mass(o, p)), down = f > T.FLOOR && !(S.manned(o.team) && S.ease > 0); p.vx -= nx * c * (1 - k); p.vz -= nz * c * (1 - k);
    S.knock(o, o.vx + nx * c * k, o.vz + nz * c * k, down ? T.FALL : T.STAGGER, false, p, true); if (o.clip === 'stumble' && Math.abs(side) > 0.5) o.clip = side > 0 ? 'stumble_side' : 'stumble_side_M';
  }
  /** how badly it catches him, `side` = towards his own left, 1 = all of it */
  private caught(p: Pl, o: Pl, nx: number, nz: number, side: number, hard: number) {
    const S = this.S, T = THROUGH; if (S.now - o.rub.fell < T.SPARE) return 0; const back = nx * Math.sin(o.face) + nz * Math.cos(o.face);
    const since = Math.abs(side) > 0.5 ? (o.ph + (side > 0 ? 0 : 0.5)) % 1 : o.ph % 0.5 /* chest to chest it is the one that has come down last */, foot = (1 - smooth(0.05, 0.6, since)) * smooth(T.STANDS, T.WALKS, this.pace[p.id]);
    return (T.BLOW * hard + T.FOOT * foot + T.POISE * clamp01(1 - o.rub.poise) + T.MUSCLE * (p.power - o.power)) * (1 - smooth(T.SIDE, T.BACK, back)) - (S.manned(o.team) ? T.EASE * S.ease : 0);
  }
}
