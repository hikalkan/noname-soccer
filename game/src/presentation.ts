// How much television there is around the football: the teams walking out, the goal shown again, the close-ups and ceremonies. Three switches that know nothing of each other, all of them on by default.
//   const presentation = new Presentation(store, location.search);
//   presentation.now.replay                          what counts at the moment; whoever tells a scene asks right before it begins, so a change counts from the next one on
//   presentation.set('cinema', false)                one switch, the other two stay as they are
//   presentation.toggle('intro')                     for a button
//   const off = presentation.onChange((part) => redraw());
// Kept as sd.intro, sd.replay and sd.cinema, '1' or '0'. ?intro=1|0 &replay=1|0 &cinema=1|0 go before what is stored, but like everything in the address they are only visitors: never written down, and gone as soon as somebody uses the switch himself
import type { Lang } from './core/lang.ts';

/** intro = the teams come out before the first whistle; replay = a goal is shown again; cinema = close-ups, cuts to fouls and referees, reactions, the second angle, the salute after the match. What a player has to know (score, cards, whistles, the offside line) is no part of any of them */
export type Part = 'intro' | 'replay' | 'cinema';
export const PARTS: readonly Part[] = ['intro', 'replay', 'cinema'];
/** reads, or writes when there is a second argument; null = nothing there, or no storage at all */
type Store = (key: string, value?: string) => string | null;
const flag = (s: string | null | undefined) => (s === '1' ? true : s === '0' ? false : undefined);

export class Presentation {
  /** what counts at the moment */ now: Readonly<Record<Part, boolean>>;
  private kept: Record<Part, boolean>; private asked: Partial<Record<Part, boolean>> = {}; private store: Store; private ears = new Set<(part: Part) => void>();
  constructor(store: Store, query = '') {
    this.store = (k, v) => { try { return store(k, v); } catch { return null; } }; const q = new URLSearchParams(query), all = (f: (p: Part) => boolean) => Object.fromEntries(PARTS.map((p) => [p, f(p)])) as Record<Part, boolean>;
    this.kept = all((p) => flag(this.store('sd.' + p)) ?? true); for (const p of PARTS) { const v = flag(q.get(p)); if (v !== undefined) this.asked[p] = v; }
    if (q.has('auto')) this.asked.intro ??= false;      // a match the computer plays against itself begins with the whistle, unless the address asks for the walk
    this.now = { ...this.kept, ...this.asked };
  }
  /** what the next visit will find */ get saved(): Readonly<Record<Part, boolean>> { return this.kept; }
  /** true = something is different now */
  set(part: Part, on: boolean): boolean {
    const was = this.now[part]; delete this.asked[part]; this.kept[part] = on; this.store('sd.' + part, on ? '1' : '0'); this.now = { ...this.kept, ...this.asked }; if (was === on) return false; for (const f of [...this.ears]) f(part); return true;
  }
  toggle(part: Part) { return this.set(part, !this.now[part]); }
  /** `f` hears which switch has moved. Returns the way to stop it */
  onChange(f: (part: Part) => void): () => void { this.ears.add(f); return () => { this.ears.delete(f); }; }
}

const TR = { intro: 'SAHAYA ÇIKIŞ', replay: 'GOL TEKRARI', cinema: 'SİNEMATİKLER', on: 'AÇIK', off: 'KAPALI', skip: 'Geç' };
export type Text = typeof TR;
const EN: Text = { intro: 'WALK-OUT', replay: 'GOAL REPLAY', cinema: 'CINEMATICS', on: 'ON', off: 'OFF', skip: 'Skip' };
/** the names of the switches for any screen that shows them, and the word beside the key that ends a scene */
export const texts = (l: Lang): Text => (l === 'en' ? EN : TR);
