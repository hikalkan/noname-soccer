import type { Vector3 } from 'three';
import { clamp, hypot, lerp, smooth, wrapPi } from '../core/math.ts';
import type { Sim } from './sim.ts';
import type { Pl } from './types.ts';

/*
 * Where somebody looks who has not got the ball. Mostly at the ball. But he wants to know what is around him before it gets to him: while it is played about, and once more when it is on its
 * way, he looks for the man who is near him or over his other shoulder, and is back on it in time. Whoever runs away from it looks where he runs and turns his head for it now and then. A picture
 * of the match and no more: nothing flows back, and no dice of the match are thrown.
 */
export const HEED = {
  /** m: a ball as near as that has his eyes */ NEAR: 7, /** s before it gets to him from which they do not leave it again */ LAST: 0.6, /** m from him it is at his feet, and m beside him it would go past and still has his eyes */ FOOT: 0.9, PAST: 2.5,
  /** s until somebody who looks elsewhere has noticed that it is played to him */ CALLED: 0.12,
  /** s a look round takes, the shortest and the longest */ GLANCE: [0.34, 0.6],
  /** s between two of them for somebody who may be given the ball next, and for everybody else */ SOON: [0.9, 2.1], LATER: [1.8, 4.4],
  /** s he looks where he runs with the ball behind him, and s at the ball in between */ AHEAD: [0.7, 1.4], BACK: [0.5, 0.8],
  /** m a man matters to him, and m from the ball from which he may well be the next */ MAN: 15, NEXT: 26,
  /** radians from where he faces: further round he does not get, and less than that beside the ball he sees anyway. From BEHIND on the ball is behind him */ ROUND: 1.9, BESIDE: 0.6, BEHIND: 2,
  /** One behind him he sees over a shoulder, and that far round. It is the shoulder he will have it on when he has turned for TURNS seconds more, unless it is further round than SIDE then: straight behind him he keeps the one he has */ OVER: 2.1, TURNS: 0.2, SIDE: 2.6,
  /** It is nearly his: from LAST on, until it is further away again than HOLD seconds, and no higher than LOW m. As soon as he has it in sight, radians beside his nose, his chin goes down with it to his feet, that quickly, 1/s */ HOLD: 0.9, LOW: 1.3, SIGHT: 0.6, HEAD: 12,
  /** One that is further round than his neck gets alone: his shoulders open to it, up to TRUNK, while his legs run on. How soon they do, and how soon they are back, 1/s */ NECK: 1.2, TRUNK: 0.7, OPEN: 9, CLOSE: 14,
};

export class Heed {
  /** match time until which he looks there, how many looks he has had */ private until = -9; private n = 0;
  /** what he looks at instead of the ball: a man, or a direction on the pitch */ private at: Pl | null = null; private way = 0; private off = false;
  /** the ball was on its way to him already, and match time at which his eyes came back to it */ private due = false; private seen = -9;
  /** it is nearly his, and the shoulder he sees it over, 1 = his left */ private mine = false; private side = 1;
  clear() { this.until = this.seen = -9; this.off = this.due = this.mine = false; this.at = null; }

  /** `o` = where the picture has the ball, `t` = match time of the picture, `face` = where his shoulders point and `spin` = how fast he turns, rad/s. Leaves in `o` what he looks at. True = the ball is nearly his */
  read(S: Sim, p: Pl, o: Vector3, t: number, face: number, spin: number): boolean {
    const b = S.ball, dx = o.x - p.x, dz = o.z - p.z, d = hypot(dx, dz), to = Math.atan2(dx, dz), v = hypot(p.vx, p.vz), mine = !b.owner && (b.target === p || S.inter[p.team] === p), was = this.off, a = wrapPi(to - face);
    const T = b.owner ? 9 : this.comes(p, b, dx, dz, d, mine); if (this.until > t + 6) this.clear(); if (Math.abs(a) < HEED.BEHIND) this.side = Math.sign(a) || 1;
    this.mine = (mine || this.mine) && T < (this.mine ? HEED.HOLD : HEED.LAST) && o.y < HEED.LOW;
    if (this.mine || d < HEED.NEAR || T < HEED.LAST) { this.off = false; this.due = mine; this.until = Math.max(this.until, t + 0.6); if (was) this.seen = t; this.over(p, o, d, a, face, spin); return this.mine; }
    if (mine && !this.due) { if (was) this.until = Math.min(this.until, t + HEED.CALLED); else if (t - this.seen > HEED.SOON[0]) this.until = t; }      // it has just been played to him: his eyes come to it from wherever they are, or he takes a last look round
    this.due = mine;
    if (t >= this.until) {
      const back = v > 3.5 && Math.abs(wrapPi(to - Math.atan2(p.vx, p.vz))) > HEED.BEHIND, next = mine || (b.owner?.team === p.team && d < HEED.NEXT); this.n++; this.off = !was && T > HEED.LAST + HEED.GLANCE[0] && this.find(S, p, to, v, back && !mine); if (was) this.seen = t;
      this.until = t + this.between(this.off ? (back && !mine && !this.at ? HEED.AHEAD : HEED.GLANCE) : back && !mine ? HEED.BACK : next ? HEED.SOON : HEED.LATER, p.id);
    }
    if (!this.off) return false; const m = this.at; if (m) o.set(m.x, 1.5, m.z); else o.set(p.x + Math.sin(this.way) * 12, 1.3, p.z + Math.cos(this.way) * 12); return false;
  }
  /** The ball `o`, `a` radians to his own left: when it is behind him his eyes go as far as they get over one shoulder. When he turns to it they are there before it comes round on that side, he does not wait for it on the wrong one */
  private over(p: Pl, o: Vector3, d: number, a: number, face: number, spin: number) {
    if (Math.abs(a) >= HEED.BEHIND) { const soon = wrapPi(a - clamp(spin * HEED.TURNS, -1, 1)); if (Math.abs(soon) < HEED.SIDE) this.side = Math.sign(soon); }
    if (Math.abs(a) <= HEED.OVER && a * this.side >= 0) return; const f = face + this.side * HEED.OVER; o.set(p.x + Math.sin(f) * d, o.y, p.z + Math.cos(f) * d);
  }
  /** seconds until the ball is at his feet, 9 = it goes somewhere else. One that comes straight at him needs no name on it */
  private comes(p: Pl, b: Sim['ball'], dx: number, dz: number, d: number, mine: boolean) {
    const vx = b.vx - p.vx, vz = b.vz - p.vz; return mine || Math.abs(vx * dz - vz * dx) < HEED.PAST * hypot(vx, vz) ? (d - HEED.FOOT) / Math.max(1, -(vx * dx + vz * dz) / (d || 1)) : 9;
  }
  /** something worth a look. `run` = the ball is behind him, he has to see where he goes */
  private find(S: Sim, p: Pl, to: number, v: number, run: boolean) {
    this.at = null; if (run) { this.way = Math.atan2(p.vx, p.vz); return true; }
    let best = HEED.MAN; const seen = (a: number) => Math.abs(wrapPi(a - p.face)) < HEED.ROUND && Math.abs(wrapPi(a - to)) > HEED.BESIDE;
    for (const q of S.ps) { if (q.team === p.team || !q.idx || q.off || q === S.ball.owner) continue; const d = hypot(q.x - p.x, q.z - p.z); if (d < best && seen(Math.atan2(q.x - p.x, q.z - p.z))) { best = d; this.at = q; } }
    if (this.at && this.dice(p.id, 2) < lerp(0.95, 0.6, smooth(6, HEED.MAN, best))) return true;
    this.at = null; const side = Math.sign(wrapPi(p.face - to)) || 1; this.way = v > 2 && seen(Math.atan2(p.vx, p.vz)) ? Math.atan2(p.vx, p.vz) : p.face + side * lerp(0.7, 1.5, this.dice(p.id, 3)); return seen(this.way);
  }
  private between([a, b]: number[], id: number) { return lerp(a, b, this.dice(id, 1)); }
  /** the same man looks round at the same moments in the same match */
  private dice(id: number, k: number) { const x = Math.sin(id * 12.9898 + this.n * 78.233 + k * 37.719) * 43758.5453; return x - Math.floor(x); }
}
