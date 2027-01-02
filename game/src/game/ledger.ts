// The book of one match: every shot with its place, its worth and its end, every goal, and minute by minute who has pressed whom. It reads the match after each step and never touches it, not even its dice.
// Places are kept the way the side of the man attacks: the goal he shoots at is always at x = +F.HX, whichever end that was. The shoot-out is not in it, it has lamps of its own.
import { hypot, smooth } from '../core/math.ts';
import { look, xg, type Look } from './chance.ts';
import { F } from './field.ts';
import type { Sim } from './sim.ts';
import type { Ev, Pl } from './types.ts';

/** How a shot ends. save = it was going in and the keeper gets a hand or a foot to it, block = anybody else of the other side is in its way or takes it, lost = it comes to nothing among his own, void = in, but it does not count */
export type End = 'goal' | 'save' | 'post' | 'block' | 'off' | 'lost' | 'void';
/** what counts when more than one thing happens to the same ball */
const RANK: Record<End, number> = { lost: 0, off: 1, block: 2, post: 3, save: 4, void: 5, goal: 6 };
/** when: the period, 1..4, and the minutes played in it, on beyond its last one in added time */
export interface Moment { period: number; m: number }
export interface Shot {
  team: 0 | 1; /** place in his team, 0 = keeper */ by: number; at: Moment; x: number; z: number; look: Look; xg: number;
  end: End; /** where that was */ to: { x: number; z: number }; /** on target, as the match counts it */ on: boolean; /** off the frame on its way */ post: boolean; /** off somebody on its way */ turned: boolean; /** who of the other side has stopped it, -1 = nobody */ foe: number;
}
/** team = who it counts for. shot = null: an own goal, or a ball that got over the line without a shot, `x`, `z` = where it was played last */
export interface Goal { team: 0 | 1; by: number; own: boolean; pen: boolean; at: Moment; shot: Shot | null; x: number; z: number }
/** One period, in minutes of the match: how many have been played, how much of each was with a running ball, and the pressure of both sides in it */
export interface Spell { period: number; m: number; ran: number[]; push: [number[], number[]] }

const BASE = [0, 45, 90, 105], FULL = [45, 45, 15, 15];
/** minutes of a period without what is added */
export const minutes = (period: number) => FULL[period - 1];
/** how late it is in a match right now. Not for the shoot-out: no clock runs there */
export const moment = ({ period, time, len }: Pick<Sim, 'period' | 'time' | 'len'>): Moment => ({ period, m: (time / len) * FULL[period - 1] });
/** the minute as it is written, everywhere but on the running clock: 45+2 */
export const stamp = ({ period, m }: Moment) => { const p = period - 1, n = Math.max(1, Math.ceil(m)); return n > FULL[p] ? `${BASE[p] + FULL[p]}+${n - FULL[p]}` : String(BASE[p] + n); };
/** when a shot is told to have been: one that went in has the minute of its goal, like the score, also if it was struck just before that minute began */
export const dated = (s: Shot, goals: readonly Goal[]): Moment => (s.end === 'goal' ? goals.find((g) => g.shot === s)?.at : null) ?? s.at;

/** Pressure, 0..1: how near to the goal it attacks a side has the ball. Nothing further away than FAR metres, all of it from NEAR on */
const FAR = 46, NEAR = 15;
/** a shot presses as well: one that is as good as in counts like this many minutes in front of the goal */
const SHOT = 0.8;
/** a shot is over after this many seconds, whatever has become of the ball */
const LONG = 4;

export class Ledger {
  shots: Shot[] = []; goals: Goal[] = []; spells: Spell[] = [];
  private S: Sim | null = null; private seen: Sim['lastShot'] = null; /** the shot that is on its way */ private live: { shot: Shot; t: number; end: End | null } | null = null;
  private time = 0; private on = [0, 0]; /** where the ball was played last, on the pitch */ private last = { x: 0, z: 0 };

  /** after every step of the match, before its events are thrown away. Another match opens a new book */
  step(S: Sim) {
    if (S !== this.S) { this.S = S; this.seen = S.lastShot; this.live = null; this.time = 0; this.on = [0, 0]; this.shots = []; this.goals = []; this.spells = []; }
    if (S.so) return; this.flow(S); for (const e of S.events) this.hear(e, S); this.follow(S);
    for (const t of [0, 1] as const) if (S.stats.on[t] !== this.on[t]) { this.on[t] = S.stats.on[t]; const s = this.shots.at(-1); if (s?.team === t) s.on = true; }
  }
  /** goals to be expected from everything this side has shot */
  xg(team: number) { return this.shots.reduce((s, q) => s + (q.team === team ? q.xg : 0), 0); }

  // ------------------------------------------------------------------ shots
  private place(S: Sim, team: number, at = S.ball) { const d = S.dir[team]; return { x: at.x * d, z: at.z * d }; }

  private hear(e: Ev, S: Sim) {
    const L = this.live, s = L?.shot; switch (e.e) {
      case 'kick': if (S.lastShot && S.lastShot !== this.seen && S.lastShot.by === e.p) { this.close(S, e.p); this.open(S, e.p); } else this.close(S, e.p); this.last = { x: S.ball.x, z: S.ball.z }; break;
      case 'touch': this.last = { x: S.ball.x, z: S.ball.z }; if (!s) break; s.turned = true; if (e.p.team !== s.team) this.mark(S, 'block', e.p); break;
      case 'block': if (s) { s.turned = true; this.mark(S, 'block', e.p); } this.last = { x: S.ball.x, z: S.ball.z }; break;
      case 'save': if (!e.by) this.close(S, e.gk); else if (S.stats.on[e.by.team] !== this.on[e.by.team]) this.mark(S, 'save', e.gk); else { if (s && !e.caught) s.turned = true; this.mark(S, 'block', e.gk); } break;      // the match knows whether it was going in: if not he has only been in its way
      case 'post': if (s) { s.post = true; this.mark(S, 'post'); } break;
      case 'miss': this.mark(S, 'off'); break;
      case 'nogoal': this.mark(S, 'void'); break;
      case 'infringe': if (e.why === 'handball' && e.p.team !== s?.team) this.mark(S, 'block', e.p); break;
      case 'goal': this.goal(e, S); break;
    }
  }
  private open(S: Sim, by: Pl) {
    this.seen = S.lastShot; const l = look(S, by), p = this.place(S, by.team), shot: Shot = { team: by.team, by: by.idx, at: moment(S), ...p, look: l, xg: xg(l), end: 'lost', to: p, on: false, post: false, turned: false, foe: -1 };
    this.shots.push(shot); this.live = { shot, t: S.now, end: null }; const w = this.spells.at(-1); if (w) w.push[by.team][w.ran.length - 1] += SHOT * shot.xg;
  }
  /** something has happened to the ball that is on its way */
  private mark(S: Sim, end: End, foe: Pl | null = null) { const L = this.live; if (!L || (L.end && RANK[L.end] >= RANK[end])) return; L.end = L.shot.end = end; L.shot.to = this.place(S, L.shot.team); L.shot.foe = foe?.idx ?? -1; }
  /** nothing more can come of it. `p` = who has the ball now: with the other side it was stopped, on a dead ball it went out */
  private close(S: Sim, p: Pl | null) { const L = this.live; if (!L) return; if (!L.end) { const k = S.phase === 'dead' ? S.set?.kind : ''; this.mark(S, p && p.team !== L.shot.team ? 'block' : k === 'goalkick' || k === 'corner' || k === 'throwin' ? 'off' : 'lost', p && p.team !== L.shot.team ? p : null); } this.live = null; }
  private follow(S: Sim) { const L = this.live; if (L && (S.phase !== 'play' || S.ball.owner || S.now - L.t > LONG)) this.close(S, S.phase === 'play' ? S.ball.owner : null); }
  /** The match says whose goal it is. It is the end of his shot if that ball was still on its way, or went in off somebody who tried to stop it */
  private goal(e: Extract<Ev, { e: 'goal' }>, S: Sim) {
    const b = S.ball, s = this.shots.at(-1), his = !e.own && s?.team === e.team && s.by === e.by.idx && (!!b.shot || b.last?.team !== e.team), at = moment(S), from = this.place(S, e.team, { ...b, ...this.last }); this.goals.push({ team: e.team, by: e.by.idx, own: e.own, pen: e.pen && !e.own, at, shot: his ? s : null, ...from });
    if (his) { s.end = 'goal'; s.to = this.place(S, e.team); s.foe = -1; this.live = null; }
  }

  // ------------------------------------------------------------------ pressure
  private flow(S: Sim) {
    let w = this.spells.at(-1); if (w?.period !== S.period) { this.spells.push((w = { period: S.period, m: 0, ran: [], push: [[], []] })); this.time = 0; }
    const dt = ((S.time - this.time) / S.len) * FULL[S.period - 1]; this.time = S.time; if (!(dt > 0) && w.ran.length) return; w.m += Math.max(0, dt); const i = Math.floor(w.m); while (w.ran.length <= i) { w.ran.push(0); w.push[0].push(0); w.push[1].push(0); }
    const b = S.ball, t = b.owner?.team ?? b.lastTeam; w.ran[i] += dt; w.push[t][i] += dt * smooth(FAR, NEAR, hypot(S.goalX(t) - b.x, b.z));
  }
}

/** how far a minute reaches into its neighbours */
const SOFT = 1.7;
/** The pressure of a period as two smooth lines, a point every half minute: [minute, first side, second side]. Every point is the mean of the minutes around it, near ones count more */
export function wave(w: Spell): [number, number, number][] {
  const n = Math.max(2, Math.ceil(w.m * 2) + 1), L: [number, number, number][] = [];
  for (let k = 0; k < n; k++) {
    const m = (w.m * k) / (n - 1); let a = 0, b = 0, sum = 0.02; for (let i = Math.max(0, Math.floor(m - 5)); i < Math.min(w.ran.length, m + 5); i++) { const g = Math.exp(-(((Math.min(i + 0.5, w.m) - m) / SOFT) ** 2) / 2); a += g * w.push[0][i]; b += g * w.push[1][i]; sum += g * w.ran[i]; }
    L.push([m, a / sum, b / sum]);
  } return L;
}
