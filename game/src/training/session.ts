// Training as a loop around the match: an attempt begins, runs on the real Sim, ends, and a moment later the next one begins. It has no page and no three.js, tools/drills.ts plays it as it is.
//   const s = new Session(sim, progress); s.hear = (n) => ...;  s.begin('corner');
//   s.step(dt, input)      instead of sim.step(): one step of the match, whoever watches sees nothing of what belongs to a match only
//   s.again()  s.other()   the same place once more, or the next one, with the next step
// `left` tells how long it is until the next attempt, `placed` that everybody has been put in his place in this very step: a picture has to jump then.
import type { Sim } from '../game/sim.ts';
import { newInput, type Ev, type Input } from '../game/types.ts';
import { place, SETS, SPOTS, WATCH, type Watch } from './drills.ts';
import type { DrillKey, Goal, Progress } from './progress.ts';

/** how an attempt ends */
export type End = 'goal' | 'conceded' | 'saved' | 'out' | 'foul' | 'offside' | 'lost' | 'won' | 'time';
/** What there is to tell. goal: it has been reached once more, n = how often by now, 0 = it had been reached often enough before */
export type News = { e: 'goal'; goal: Goal; n: number } | { e: 'end'; end: End; /** it was a good one */ good: boolean } | { e: 'place' };

/** Seconds. REST: from the end of an attempt to the next one. HOLD: so long somebody has to have the ball before it is his, HANDS: a keeper in his. PARRY: what may still become of a penalty the keeper has got to, SECOND: and of any other dead ball.
 *  TIME: longer than that no attempt lasts, counted from the kick at a dead ball; a free game takes as long as it likes */
export const LOOP = { REST: 1.1, HOLD: 0.6, HANDS: 0.7, PARRY: 0.7, SECOND: 2, TIME: { free: Infinity, freekick: 5, corner: 7, penalty: 2.2, defend: 25, duel: 18 } as Readonly<Record<DrillKey, number>>, /** so often without luck in one place, then it goes on to the next one all the same */ TRIES: 3 };
/** what is news in a match and has no meaning here: the goal with its replay, cards, the clock, the storm */
const MATCH: ReadonlySet<Ev['e']> = new Set(['goal', 'set', 'foul', 'card', 'offside', 'infringe', 'nogoal', 'miss', 'count', 'added', 'lastminute', 'advantage', 'advback', 'ready', 'wind', 'chain']);
const IDLE = newInput();

/** what the game steps instead of the match. `left` and `placed` as above */
export interface Loop { readonly left: number; readonly placed: boolean; step(dt: number, input: Input): void }
/** What belongs to a match only: the clock, the score, the storm, the last seconds of a restart. None of it runs in training, and nobody hears of it. The match does not go on by itself after a whistle either. `whistle` = this one may be heard */
export function quiet(S: Sim, whistle: boolean, time = 0, score: readonly [number, number] = [0, 0]) {
  const s = S.set; S.time = time; [S.score[0], S.score[1]] = score; S.meter[0] = S.meter[1] = 0; S.rules.lost = 0; if (s) s.t = 0; if (S.phase === 'dead') S.phaseT = Math.min(S.phaseT, 0.5);
  if (S.phase === 'setpiece' && S.phaseT > 13) { S.phaseT -= 8; if (S.pk) S.pk.nerve -= 8; }      // a person takes as long as he likes, and nobody takes it for him
  S.events = S.events.filter((e) => !MATCH.has(e.e) && (e.e !== 'phase' || e.p === 'setpiece') && (e.e !== 'whistle' || S.phase === 'setpiece' || whistle));
}

export class Session implements Loop {
  readonly S: Sim; drill: DrillKey = 'free'; /** what there is to tell, right when it happens */ hear: (n: News) => void = () => {};
  /** which place of the exercise */ at = 0; /** how this attempt has ended, null = it is on */ end: End | null = null; /** seconds until the next one, Infinity as long as this one is on */ left = Infinity; placed = false;
  private progress: Progress; private watch: Watch = () => {}; private n = 0; private tries = 0; private good = false; private due = false;
  /** seconds the ball has been in play */ private live = 0; /** who has it, and for how long already */ private side = -1; private held = 0; /** the keeper has got to it */ private saved = false; /** the person had a hand in it: a goal of the exercise, or he was the first to get to the ball */ private part = false;
  constructor(S: Sim, progress: Progress) { this.S = S; this.progress = progress; }

  begin(d: DrillKey) { this.drill = d; this.at = this.tries = 0; this.due = true; }
  /** the same place once more, right now */
  again() { this.due = true; }
  /** the next place, right now */
  other() { this.at = (this.at + 1) % SPOTS[this.drill].length; this.tries = 0; this.due = true; }

  step(dt: number, input: Input) {
    const S = this.S; this.placed = false; if (this.end && !this.due && (this.left -= dt) <= 0) { if (this.good || ++this.tries >= LOOP.TRIES) this.other(); else this.due = true; }
    if (this.due) { this.start(); if (SETS[this.drill]) input = IDLE; } const man = S.ctrl, was = S.ball.owner; S.step(dt, input);
    if (!this.end) { this.watch(man, dt, input); if (S.ball.owner === man && was !== man && (input.mx || input.mz)) this.part = true; const end = this.over(dt); if (end) this.finish(end); } quiet(S, this.end === 'foul' || this.end === 'offside');
  }
  private start() {
    const S = this.S, d = this.drill; place(S, d, SPOTS[d][this.at], this.n++); S.events.length = 0; this.due = this.good = this.part = this.saved = false; this.end = null; this.left = Infinity; this.live = this.held = 0; this.side = -1; this.placed = true;
    this.watch = WATCH[d](S, (g) => this.reach(g)); this.hear({ e: 'place' });
  }
  private reach(goal: Goal) { this.good = this.part = true; this.hear({ e: 'goal', goal, n: this.progress.add(this.drill, goal) }); }
  private finish(end: End) { if (end === 'won' && this.part) this.reach('win'); if (end === 'goal') this.good = true; this.end = end; this.left = LOOP.REST; this.hear({ e: 'end', end, good: this.good }); }
  /** Is it over, and how? */
  private over(dt: number): End | null {
    const S = this.S, d = this.drill, o = S.ball.owner, side = o ? o.team : -1, own = d === 'defend' ? 0 : 1; if (S.phase === 'goal') return S.lastGoal === 0 ? 'goal' : 'conceded';
    if (S.phase === 'dead') { const why = S.set?.why; return why === 'offside' ? 'offside' : why === 'foul' || why === 'handball' ? 'foul' : this.saved ? 'saved' : 'out'; } if (S.phase !== 'play') return null;
    this.live += dt; if (!this.saved && S.events.some((e) => e.e === 'save' && e.gk.team === own)) { this.saved = true; if (SETS[d]) this.live = Math.max(this.live, LOOP.TIME[d] - (d === 'penalty' ? LOOP.PARRY : LOOP.SECOND)); } this.held = side === this.side ? this.held + dt : 0; this.side = side;
    if (o && side === own && this.held > (o.idx ? LOOP.HOLD : LOOP.HANDS)) return !own ? 'won' : o.idx && !(this.saved && SETS[d]) ? 'lost' : 'saved'; return this.live > LOOP.TIME[d] ? (this.saved ? 'saved' : 'time') : null;
  }
}
