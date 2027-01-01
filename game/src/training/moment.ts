// A frame of a marked moment (marks/film.ts) as the beginning of something that can be played: which frames are fit for it, which one is nearest, whose man is whose. No page and no Sim here; retake.ts puts the chosen frame on the pitch.
// A film may come from anywhere. Only the numbers of football are taken out of it, each of them is looked at first, and nothing is ever written into it.
import { FORMATIONS } from '../formations.ts';
import { F } from '../game/field.ts';
import { lineup, type Formation } from '../game/formation.ts';
import type { Side } from '../game/people.ts';
import type { Film } from '../marks/film.ts';

/** what keeps a frame from being played: the ball is dead, a shot is on its way, a keeper has it, somebody goes in for it right now, the numbers make no sense */
export type Why = 'dead' | 'shot' | 'keeper' | 'clash' | 'data';
/** this frame, played for that side of the film */
export interface Take { readonly film: Film; readonly row: number; readonly side: Side }
/** what the ground needs to know. The clubs are places in the list of names, in the order of the film; the formations in that of the new match, where the person is always the first side */
export interface Ground { clubs: [number, number]; sky: 0 | 1 | 2; time: Hour; level: 0 | 1 | 2; config: { difficulty: number; formations: [Formation, Formation] } }
type Hour = (typeof HOURS)[number];

const HOURS = ['day', 'evening', 'night'] as const, SHOTS: readonly string[] = ['shot', 'header', 'volley', 'bicycle', 'chip'];
/** Seconds. LEAD: so long before a shot there is still time to do something else. NEAR: if nothing can be played so close to that, there was nothing before this shot but a dead ball */
const LEAD = 0.6, NEAR = 1;
/** Nobody in play is further out of the pitch than that, metres, nobody and no ball is faster, m/s, or higher; and a side has at least so many men in front of its keeper */
const MOST = { OUT: 4, RUN: 16, BALL: 70, HIGH: 45, SPIN: 100 }, LEAST = 5;
/** so near to the ball whoever lunges or lies there has to do with it, and further from it nobody has it, metres */
const REACH = 1.6, HAS = 3; const LUNGE: readonly string[] = ['slide', 'charge', 'block', 'down', 'dive', 'jump'];

/** false for NaN as well */
const within = (x: number, most: number) => Math.abs(x) <= most, whole = (x: number, a: number, b: number) => Number.isInteger(x) && x >= a && x <= b, team = (id: number): Side => (id < 11 ? 0 : 1);
/** the same man in the new match, or back in the film: the side that is played changes places with the first one */
export const mine = (id: number, side: Side) => (side ? (id + 11) % 22 : id);

export class Moments {
  /** nothing in the film contradicts the game it is to be played in */ readonly fit: boolean; /** where to begin for each of the shots, the first one first */ readonly shots: readonly number[];
  private f: Film; private why: (Why | '')[];
  constructor(film: Film) {
    const { rows, fps, pitch, events } = (this.f = film).head; this.why = Array.from({ length: rows }, (_, r) => this.look(r)); this.fit = (Object.keys(pitch) as (keyof typeof pitch)[]).every((k) => pitch[k] === F[k]) && (!this.why.includes('data') || this.why.some((w) => w !== 'data' && w !== 'dead'));      // nobody looks at the numbers of a dead ball
    const at = events.filter(([r, e, q]) => e === 'kick' && (q.kind === 'shot' || (SHOTS.includes(String(q.kind)) && film.v(r, 'shot') >= 0))).map(([r, , q]) => { const want = Math.max(0, r - Math.round(LEAD * fps)), s = this.near(want); return s < r && Math.abs(s - want) <= NEAR * fps ? this.won(s, r, q.p) : -1; });
    this.shots = [...new Set(at)].filter((s) => s >= 0).sort((a, b) => a - b);
  }
  /** what is wrong with this frame, '' = nothing */
  at(row: number): Why | '' { return this.fit ? this.why[row] ?? 'data' : 'data'; }
  /** The nearest frame that can be played, -1 = there is none. Whoever looks at a whistle wants to see what led to it: a way forward counts twice */
  near(row: number): number {
    if (!this.fit) return -1; const { why } = this, n = why.length; for (let d = 0; d < 2 * n; d++) { if (why[row - d] === '') return row - d; if (!(d % 2) && why[row + d / 2] === '') return row + d / 2; } return -1;
  }
  /** the beginning of the last shot before this frame, and from the first one round to the last. -1 = nobody shoots */
  before(row: number): number { return this.shots.filter((s) => s < row).at(-1) ?? this.shots.at(-1) ?? -1; }

  /** From this frame on, the first one before the kick in which the side of whoever struck it has the ball: while the others still have it there is no shot to try again. A ball met at once, a volley, a header, a rebound, has no such frame and keeps this one */
  private won(row: number, kick: number, by: unknown): number {
    if (typeof by !== 'number' || !whole(by, 0, 21)) return row; for (let r = row; r < kick; r++) if (!this.at(r) && having(this.f, r) === team(by)) return r; return row;
  }
  private look(r: number): Why | '' {
    const f = this.f, v = (c: string) => f.v(r, c); if (f.word(r, 'phase') !== 'play' || f.word(r, 'set') || v('pens0') >= 0) return 'dead'; if (!this.sound(r)) return 'data'; if (v('period') > 4 || !within(v('bx'), F.HX) || !within(v('bz'), F.HZ)) return 'dead';
    const o = v('owner'), near = (i: number) => Math.hypot(v(`p${i}.x`) - v('bx'), v(`p${i}.z`) - v('bz')); if (v('shot') >= 0) return 'shot'; if (o >= 0 && !(o % 11)) return 'keeper';
    if (o >= 0) { if (v(`p${o}.out`) || near(o) > HAS) return 'data'; if (f.word(r, `p${o}.state`) !== 'move') return SHOTS.includes(f.word(r, `p${o}.kick`)) ? 'shot' : 'clash'; }
    for (let i = 0; i < 22; i++) { const s = f.word(r, `p${i}.state`); if (!v(`p${i}.out`) && near(i) < REACH) { if (s === 'hold') return 'keeper'; if (LUNGE.includes(s) || (s === 'kick' && !v(`p${i}.done`))) return 'clash'; } } return '';
  }
  /** every number the pitch will get from this frame */
  private sound(r: number): boolean {
    const v = (c: string) => this.f.v(r, c); if (Math.abs(v('dir')) !== 1 || !whole(v('period'), 1, 5) || !within(v('minute'), 200) || !whole(v('score0'), 0, 99) || !whole(v('score1'), 0, 99) || !['owner', 'last', 'target', 'shot'].every((c) => whole(v(c), -1, 21))) return false;
    if (!within(v('bx'), F.HX + 12) || !within(v('bz'), F.HZ + 12) || !within(v('by'), MOST.HIGH) || !['bvx', 'bvy', 'bvz'].every((c) => within(v(c), MOST.BALL)) || !['curl', 'lift', 'wob'].every((c) => within(v(c), MOST.SPIN))) return false;
    const men = [0, 0]; for (let i = 0; i < 22; i++) { const p = `p${i}.`, out = v(p + 'out'); if (!whole(out, 0, 2)) return false; if (out) continue; men[team(i)]++; if (!within(v(p + 'x'), F.HX + MOST.OUT) || !within(v(p + 'z'), F.HZ + MOST.OUT) || !within(Math.hypot(v(p + 'vx'), v(p + 'vz')), MOST.RUN) || !within(v(p + 'face'), 1e3)) return false; }
    return !v('p0.out') && !v('p11.out') && men[0] > LEAST && men[1] > LEAST;
  }
}

/** whom somebody who plays this side gets, as the film counts them: the man on the ball, the one he had then, the one the ball is meant for, the nearest one */
export function man({ film: f, row, side }: Take): number {
  const v = (c: string) => f.v(row, c), far = (i: number) => Math.hypot(v(`p${i}.x`) - v('bx'), v(`p${i}.z`) - v('bz')), by = (a: number, b: number) => far(a) - far(b), men = Array.from({ length: 10 }, (_, i) => side * 11 + 1 + i).filter((i) => !v(`p${i}.out`)).sort(by);
  const had = f.head.seats.flatMap((s, i) => (s === side ? [v(`s${i}.man`)] : [])).filter((i) => men.includes(i)).sort(by); return [v('owner'), ...had, v('target')].find((i) => men.includes(i)) ?? men[0];
}
/** the side of the film that has the ball, or had it last */
export const having = (f: Film, row: number): Side => team(['owner', 'last'].map((c) => f.v(row, c)).find((i) => i >= 0) ?? 0);

/** Which formation has men of these roles in this order; the film only keeps the roles. One this game does not know is played as a 4-4-2 */
const shape = (f: Film, s: Side): Formation => { const roles = f.head.clubs[s].men.map((m) => m.role).join(); return FORMATIONS.find((k) => lineup(k).map((m) => m.role).join() === roles) ?? '4-4-2'; };
/** Both clubs, the sky, the hour and the level of the film. A club that is not in the game any more leaves its place to another one */
export function ground({ film, side }: Take, names: readonly string[]): Ground {
  const { clubs, match: M } = film.head, [a, b] = clubs.map((c) => names.indexOf(c.name)), other = (n: number) => names.findIndex((_, i) => i !== n), one = a < 0 ? other(b) : a, two = b < 0 || b === one ? other(one) : b, d = Number.isFinite(M.difficulty) ? Math.min(0.98, Math.max(0.35, M.difficulty)) : 0.76;
  return { clubs: [one, two], sky: M.sky === 1 || M.sky === 2 ? M.sky : 0, time: HOURS.find((h) => h === M.time) ?? 'night', level: d < 0.6 ? 0 : d < 0.86 ? 1 : 2, config: { difficulty: d, formations: [shape(film, side), shape(film, side ? 0 : 1)] } };
}
