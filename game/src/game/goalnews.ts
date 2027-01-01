import { damp } from '../core/math.ts';
import type { Show } from './highlight.ts';

/*
 * What the stadium itself makes of a goal: the boards round the pitch, the big screens, flares, flash bulbs and the people in the stands. Live they have it at once.
 * In the replay the stadium is back in the time of the picture and knows of nothing until the ball is in, in every angle anew. The score at the top of the picture (hud.ts) belongs to the viewer and has no part in this.
 */
export class GoalNews {
  /** a goal is being shown again */ replay = false; /** the stadium knows of every goal there has been */ known = true; /** moments of the match that are shown again at its end (reel.ts), null = none is on */ film: Pick<Show, 'takes' | 'known'> | null = null;
  /** Once a frame, after the running order; show = that of the goal that is being told. Says what has changed: 'before' = a cut to the time before the goal, 'in' = the ball is in, 'live' = back to the match */
  step(goal?: Show | null): '' | 'before' | 'in' | 'live' {
    const { replay, known } = this, show = goal ?? this.film; this.replay = !!show?.takes.length; this.known = !show || show.known;
    return this.replay === replay && this.known === known ? '' : !this.replay ? 'live' : this.known ? 'in' : 'before';
  }
  /** the score in the picture that is on. team = who has scored the goal that is being told */
  score(now: readonly number[], team?: number) { return now.map((n, t) => (!this.known && t === team ? n - 1 : n)); }
  /** Light that goes up with a goal, from `was` on: full while it is `on` and as long as an angle of the replay shows the ball in, otherwise at `rest`. A cut to the time before the goal has no afterglow */
  light(was: number, on: boolean, rest: number, rate: number, dt: number) { return this.known ? damp(was, on || this.replay ? 1 : rest, rate, dt) : rest; }
}
