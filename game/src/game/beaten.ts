import { clamp, hypot, smooth, wrapPi } from '../core/math.ts';
import type { Cue } from '../player/body.ts';
import { CLIPS } from '../player/clips.ts';
import { F } from './field.ts';
import type { Sim } from './sim.ts';
import type { Pl, Save } from './types.ts';

/*
 * What the picture makes of a keeper who does not get there. The simulation only knows that his hands are not where the ball is ('miss') and leaves him
 * standing until his time is up. A man is late instead: the glove comes and is short, he looks after the ball, turns after it with a step, and when it is in
 * everything he has held up drops. All of it is read from the match and nothing flows back: where he is, when he is ready again and who has scored stay as they were.
 */
/** seconds his movement goes on after the ball has gone by, before his legs are free to turn him; how late the glove is, and the boot */
const FOLLOW = 0.1, LATE = 0.05, BOOT = 0.07;
/** how far he turns after it, radians: neck and eyes do the rest */
const ROUND = 1.9;
/** no faster than this he comes round into a dive that is too late, and to whatever the simulation has him do while he still looks after the ball, rad/s */
const TURNS = 8;
/** metres that are missing between glove and ball */
const SHORT = 0.16;
/** beyond this angle it is behind him, and he keeps looking over the shoulder it went past */
const BEHIND = 1.28;
/** A ball that comes back out of the net and goes on round him, the way he has turned after it already: he goes on turning with it, back round the other way he would lose it altogether. HAS = radians he has turned at least, EASE = radians off his chest his neck does for him,
 *  OTHER = so far on his other side the way on is still the shorter one for his head, BY = seconds after the goal until which that can begin, WISH = he is sent round to the ball no faster than that (TELLS in highlight.ts), and is on his way there already */
const GOES = { HAS: 0.3, EASE: 0.75, OTHER: 2.1, BY: 1, WISH: 0.2 };
/** Left standing by a shot that is behind him now and in within so many seconds, he turns round for it and does not throw himself after it as well. So many seconds later it has to be in: if it is not, down he goes */
const GONE = { SOON: 0.1, IN: 0.12 };
/** Sent into a dive with less time than PUSH, seconds, he still has to get off the ground first. By what is missing the picture is behind, and it catches up with that share of it, 1/s */
const RUSH = { PUSH: 0.13, CATCH: 2 };
/** how soon his legs have brought him to where the simulation has thrown him, 1/s, and seconds until he goes there with all of that: first he looks after the ball */
const WALKS = { SOON: 2.2, FROM: 0.5 };
/** seconds after a goal in which what he has held up drops. Only then he takes his hands to his head, and what he is late with that he makes up for, 1/s */
const DROPS = { FOR: 0.5, CATCH: 1 };
/** dives and jumps that end with nothing in his hands: the same movement until they were there, then they let go of it */
const NOTHING: Record<string, string> = {}; for (const M of ['', '_M']) { for (const n of ['low', 'mid', 'top', 'again']) NOTHING[`gk_${n}x${M}`] = `gk_${n}n${M}`; NOTHING['gk_tip' + M] = 'gk_tipn' + M; }
/** Dives in which one glove alone turns the ball away: the other arm does not reach along with it, it balances him and sees to his landing. Along the turf he goes down as ever */
const LONE: Record<string, string> = {}; for (const M of ['', '_M']) for (const n of ['mid', 'top']) LONE[`gk_${n}x${M}`] = `gk_${n}t${M}`;
/** is it one of those? `clip` = as it is drawn */
export const lone = (clip: string) => /^gk_(mid|top)t(_M)?$/.test(clip);
/** The clip a save is drawn with. `was` = that of the last picture: what he has begun with one glove he finishes with it, also when the ball has turned at the last moment. A second arm would have to leap up to it then */
export const drawn = (p: Pl, s: Save, was = '') => { const one = LONE[p.clip]; return one && (s.out === 'tip' || was === one) ? one : (s.out === 'miss' && NOTHING[p.clip]) || p.clip; };
/** One glove alone goes for a ball he flies after and does not get: the lower one, over his head the upper one. 0 = his left, 1 = his right, null = that is not such a flight (`clip` = as it is drawn) */
export const alone = (clip: string): 0 | 1 | null => { const m = /^gk_(low|mid|top)n(_M)?$/.exec(clip); return m ? ((m[1] === 'top') !== !!m[2] ? 1 : 0) : null; };
/** Seconds before and after the ball is by him between which his eyes come round to it. Up to there a dive has its own way with his head; in one that was in vain from the start he has nothing else to look at */
const EYES = { FROM: -0.06, TO: 0.1 }, STARES = { FROM: -0.2, TO: 0.02 };

export class Beaten {
  /** how far he has turned beyond what the simulation says */ turn = 0; private v = 0; private to = 0;
  /** the side it goes by: 1 = his own left, 0 = not known yet, how far from his middle and how high */ private side = 0; private wide = 0; private high = 0;
  private save: Save | null = null; /** it was a miss from the start */ private late = false; /** he goes on round after it, and which way: 1 = to his left, 0 = he does not */ private on = 0; private face = 0; private at = 0;
  /** match time at which one has last left him standing, and whether he stays on his feet although the simulation has him dive */ private stood = -9; private stays = false;
  /** seconds the picture of his dive is behind, and since when, in seconds of that dive */ private rush = 0; private since = 0;
  /** While his legs still bring him to where the simulation has thrown him: how far off he is, m, how much slower or faster that makes him, and how fast it moves him, m/s. null = he is there, as nearly always */
  trail: { x: number; z: number; vx: number; vz: number; sx: number; sz: number; /** seconds since then */ t: number } | null = null;
  /** he has been put somewhere else */
  clear() { this.turn = this.v = this.to = this.side = this.on = this.rush = 0; this.save = this.trail = null; this.late = this.stays = false; this.stood = -9; }

  /** the same moment goes on in another match (Actors.moves): that is still the save he is in */
  moves(was: Save | null, now: Save | null) { if (this.save === was) this.save = now; }

  /** true when this is all his body has to do, false when the state he is in is drawn as always. `t` = seconds into that state, `ago` = seconds from the last step to the picture (0 or less) */
  read(S: Sim, p: Pl, C: Cue, t: number, ago: number): boolean {
    const s = p.state === 'dive' ? p.save : null, goal = S.phase === 'goal' && S.lastGoal !== p.team, look = C.look;
    if (s && s !== this.save) this.begins(S, p, s); this.save = s; if (this.stays && (!s || (S.phase === 'play' && t > s.hit + GONE.IN))) { this.stays = false; if (s) { this.rush = RUSH.PUSH + t - s.hit; this.since = t; } }      // off the post, or off somebody on the line
    const T = this.trail; if (T) { T.vx += T.sx - p.vx; T.vz += T.sz - p.vz; T.sx = p.vx; T.sz = p.vz; } const x = p.x + (T?.x ?? 0), z = p.z + (T?.z ?? 0);
    const wish = hypot(p.wx, p.wz); if (goal && p.state === 'emote' && p.face !== this.face && wish < 0.1 && !(this.on && !p.clip) /* a slow screen sees the end of his way round only now */) this.clear(); this.face = p.face;     // somebody has turned him to the lens: a new scene
    this.to = 0; if (s ? s.out !== 'miss' && !this.late : !goal || (p.state !== 'move' && p.state !== 'emote')) { if (!s) this.side = 0; this.on = 0; return false; }
    if (s && !this.stays && CLIPS[p.clip]?.free) { const E = this.late && (s.again || alone(drawn(p, s)) !== null) ? STARES : EYES; C.gaze = smooth(E.FROM, E.TO, t - s.hit); C.vain = this.late; C.behind = this.rush * Math.exp(-RUSH.CATCH * (t - this.since)); return false; }      // in the air or on the turf only his head can turn
    const w = S.phaseT + ago; if (p.state === 'emote' && p.clip) { const late = goal ? DROPS.FOR - w + t : 0; if (late <= 0 || w >= DROPS.FOR) { this.to = this.turn; this.on = 0; C.behind = Math.max(0, late) * Math.exp(DROPS.CATCH * (DROPS.FOR - w)); return false; } }      // hands on his head: that is a movement of its own, he does it where he stands

    const dx = look.x - x, dz = look.z - z, at = Math.atan2(dx, dz), a = wrapPi(at - p.face); let r = wrapPi(a - this.turn), over = (this.side ||= Math.sign(a) || 1); C.gaze = 1;
    if (goal && w < GOES.BY && !this.stays && this.turn * over > GOES.HAS && a * over < 0 && (r * over > 0 || (Math.abs(a) > BEHIND && Math.abs(r) > GOES.OTHER))) this.on ||= over; if (wish >= 0.1 && (wish > GOES.WISH || p.wx * dx + p.wz * dz < 0.9 * wish * hypot(dx, dz))) this.on = 0;      // he is sent somewhere else
    if (this.on) { r = wrapPi(at - this.at - this.turn) /* from where the last picture had him */; if (r * this.on < -GOES.OTHER) r += this.on * 2 * Math.PI; over = Math.sign(r); this.to = this.turn + over * Math.max(0, Math.abs(r) - GOES.EASE); }
    else if (this.stays || ((!s || t > s.hit) && wish < 0.1)) this.to = a * this.side < 0 && Math.abs(a) > BEHIND ? this.side * ROUND : clamp(a, -ROUND, ROUND);
    if (s && !this.stays && t < s.hit + FOLLOW + (this.late && this.foot(s) ? BOOT : 0)) { if (this.late) this.reach(p, s, C, t); return this.late; }      // a ball that has turned away from hands that were right: they finish what they began
    if (Math.abs(r) > BEHIND) { const f = (this.on ? this.at : p.face) + this.turn + over * BEHIND, l = hypot(look.x - x, look.z - z); look.x = x + Math.sin(f) * l; look.z = z + Math.cos(f) * l; }

    const c = ((S.score[0] + S.score[1]) % 3 ? 'gk_let' : 'gk_curse') + (this.side < 0 ? '_M' : ''); C.guard = goal ? 0.1 + 0.75 * (1 - smooth(0.05, 0.5, w)) : 1;
    if (goal && w < CLIPS[c].dur) { C.clip = c; C.t = Math.max(0, w); } return true;
  }
  /** the simulation sends him after a ball: on which side of him it goes by, and how much of it a man in his position still does */
  private begins(S: Sim, p: Pl, s: Save) {
    const b = S.ball, T = s.hit - p.t, l = (b.x + b.vx * T - p.x) * Math.cos(p.face) - (b.z + b.vz * T - p.z) * Math.sin(p.face), free = !!CLIPS[p.clip]?.free, line = free ? null : S.reach(-S.dir[p.team] * (F.HX + F.BALL)); this.late = s.out === 'miss' || (!!line && line.t < T /* all of it is in before his boot is there */); this.wide = Math.abs(l); this.high = b.y + b.vy * T - 4.9 * T * T;
    this.stays = this.late && free && S.now - this.stood < 1 && this.gone(S, p); this.side = this.stays && this.turn ? Math.sign(this.turn) : l > 0 ? 1 : -1; this.rush = this.late && free && s.kind !== 'low' /* he only has to let himself fall */ && !this.stays ? Math.max(0, RUSH.PUSH - s.hit) : 0; this.since = 0;
    if (this.stays) this.trail ??= { x: 0, z: 0, vx: 0, vz: 0, sx: p.jx, sz: p.jz, t: 0 }; if (!free) this.stood = this.late ? S.now : -9;
  }
  /** past him already, and nothing between it and the net */
  private gone(S: Sim, p: Pl) { if (S.phase === 'goal') return true; const d = S.dir[p.team], at = S.so || (S.ball.x - p.x) * d > 0 ? null : S.reach(-d * F.HX) ?? S.reach(-d * (F.HX + 2 * F.BALL)) /* on the line already */; return !!at && at.t < GONE.SOON && Math.abs(at.z) < F.GW - F.BALL && at.y < F.GH - F.BALL; }
  /** a leg only goes out for a ball that comes past beside it */
  private foot(s: Save) { return s.kind === 'leg' && this.wide > 0.42; }
  /** on his feet: ready until the last moment, then the near glove, or the foot, goes for it and does not get there */
  private reach(p: Pl, s: Save, C: Cue, t: number) {
    const leg = this.foot(s), h = this.high, low = h < 0.65 || s.kind === 'leg', duck = h > 1.4 && h < 2 && this.wide < 0.3, n = leg ? 'leg' : low ? (this.wide < 0.2 ? 'open' : 'low') : duck ? 'duck' : h < 1.75 ? 'mid' : 'high'; C.clip = `gk_late_${n}${this.side < 0 ? '_M' : ''}`; C.t = Math.max(0, CLIPS[C.clip].hit + t - s.hit - (leg ? BOOT : 0)); if (leg || duck) return;
    const z = this.side * 0.2, x = p.x + Math.cos(p.face) * z, y = low ? 1.15 : 1.35, w = p.z - Math.sin(p.face) * z, b = C.look, dx = b.x - x, dy = b.y - y, dz = b.z - w, l = hypot(dx, dy, dz) || 1, k = Math.min(l - SHORT, 0.62) / l;
    if (l < 1.4) C.hit = { part: 'hands', one: this.side > 0 ? 0 : 1, x: x + dx * k, y: y + dy * k, z: w + dz * k, dt: s.hit + LATE - t, dx: 0, dz: 0 };
  }
  /** a turn begins and ends softly, whatever he is asked to do in between. `face` = the way the simulation has him face in this picture: where it turns him into a dive he does not make he stays as he is */
  step(dt: number, face: number): number {
    const from = this.turn, d = from || (this.save && this.late) ? wrapPi(face - this.at) : 0; this.at = face; if (this.stays || this.on) this.turn -= d; if (this.on) { const n = Math.abs(this.turn) > Math.PI ? Math.sign(this.turn) * 2 * Math.PI : 0; this.turn -= n; this.to -= d + n; }      // the way he goes on is his own, and once round is no turn
    const T = this.trail; if (T) { const w = WALKS.SOON * smooth(0, WALKS.FROM, T.t += dt), q = Math.exp(-w * dt), cx = T.vx + w * T.x, cz = T.vz + w * T.z; T.x = (T.x + cx * dt) * q; T.z = (T.z + cz * dt) * q; T.vx = (T.vx - w * cx * dt) * q; T.vz = (T.vz - w * cz * dt) * q; if (!this.save && hypot(T.x, T.z) + hypot(T.vx, T.vz) < 0.02) this.trail = null; }
    const om = this.to && !this.stays ? 6 : 7, e = Math.exp(-om * dt), x = this.turn - this.to, c = this.v + om * x; this.turn = this.to + (x + c * dt) * e; this.v = (this.v - om * c * dt) * e; if (d && !this.stays && !this.on) { const all = d + this.turn - from, most = TURNS * dt; this.turn += clamp(all, -most, most) - all; }
    if (!this.to && Math.abs(this.turn) + Math.abs(this.v) < 1e-3) this.turn = this.v = 0; return this.turn;
  }
}
