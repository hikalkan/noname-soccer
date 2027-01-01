// How far somebody has come in training: how often each goal of each exercise has been reached, up to as often as it asks for. It is kept between visits under a key of its own and has nothing to do with matches, the cup or their records.
//   const progress = new Progress(store);
//   progress.add('corner', 'near')     it has been done once more; returns how often by now, 0 = that was enough long ago
//   progress.reset('corner')           this exercise from the beginning, without a name all of them
import type { Store } from '../match.ts';

export const DRILLS = ['free', 'freekick', 'corner', 'penalty', 'defend', 'duel'] as const;
export type DrillKey = (typeof DRILLS)[number];
/** what there is to do in each of them, in the order in which it is taught, and how often */
export const GOALS = {
  free: { pass: 5, wall: 2, through: 2, goal: 3 },
  freekick: { bend: 2, drive: 2, goal: 2 },
  corner: { near: 2, far: 2, short: 2, goal: 1 },
  penalty: { green: 3, left: 2, right: 2 },
  defend: { press: 2, tackle: 2, slide: 2, win: 3 },
  duel: { feint: 2, step: 2, sham: 1, goal: 2 },
} as const satisfies Record<DrillKey, Record<string, number>>;
export type GoalOf<D extends DrillKey> = Extract<keyof (typeof GOALS)[D], string>;
/** a goal of any exercise */
export type Goal = { [D in DrillKey]: GoalOf<D> }[DrillKey];
type Counts = Record<DrillKey, Record<string, number>>;
const SAVE = 'sd.training';

export const goals = (d: DrillKey) => Object.keys(GOALS[d]) as Goal[];
export const need = (d: DrillKey, g: Goal): number => (GOALS[d] as Record<string, number>)[g] ?? 0;
const none = (): Counts => Object.fromEntries(DRILLS.map((d) => [d, Object.fromEntries(goals(d).map((g) => [g, 0]))])) as Counts;
/** What an earlier visit left behind. Every number for itself: whatever is none counts as nothing, and none is more than what is asked for */
function read(text: string | null): Counts {
  const C = none(); let o: Record<string, Record<string, unknown> | undefined> = {}; try { o = Object(JSON.parse(text || '{}')); } catch { /* somebody else's data */ }
  for (const d of DRILLS) for (const g of goals(d)) { const v = Object(o[d])[g]; if (typeof v === 'number' && v > 0) C[d][g] = Math.min(Math.floor(v), need(d, g)); } return C;
}

export class Progress {
  private counts: Counts; private store: Store;
  constructor(store: Store) { this.store = (k, v) => { try { return store(k, v); } catch { return null; } }; /* no storage: it lasts as long as the page */ this.counts = read(this.store(SAVE)); }
  of(d: DrillKey, g: Goal) { return this.counts[d][g] ?? 0; }
  add(d: DrillKey, g: Goal): number { const n = this.of(d, g); if (n >= need(d, g)) return 0; this.counts[d][g] = n + 1; this.save(); return n + 1; }
  /** goals of this exercise that have been reached as often as they ask for */ done(d: DrillKey) { return goals(d).filter((g) => this.of(d, g) >= need(d, g)).length; }
  full(d: DrillKey) { return this.done(d) === goals(d).length; }
  /** the one that is explained: the first that is not reached yet */ next(d: DrillKey): Goal | null { return goals(d).find((g) => this.of(d, g) < need(d, g)) ?? null; }
  /** nothing has been reached anywhere */ get empty() { return DRILLS.every((d) => goals(d).every((g) => !this.of(d, g))); }
  reset(d?: DrillKey) { const C = none(); if (d) this.counts[d] = C[d]; else this.counts = C; this.save(); }
  private save() { this.store(SAVE, JSON.stringify(this.counts)); }
}
