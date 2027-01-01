// What the game does for the people who play it: changing men by itself, and what it draws on the grass. Guides keeps what has been chosen, nothing else: no page, no three.js, no simulation. The game listens (app.ts), any screen may ask and change it.
//   const guides = new Guides(store, location.search);
//   guides.now.land                                  what counts at the moment
//   guides.set('auto', false)  guides.toggle('pass') somebody has chosen: it counts at once, also in a match that is on, and is remembered
//   const off = guides.onChange((key) => redraw());  tells everybody, whoever changed it
// The address goes before what is stored, but it is only a visitor, as in match.ts: it is never written down, and the first time somebody chooses the same thing himself his choice takes its place
import type { Store } from './match.ts';

export interface GuideState {
  /** without the ball the game gives him a better placed man by itself. Off: only the change button does. Nothing to do with ?auto, where the computer plays */ auto: boolean;
  /** the ring under the man a pass goes to */ pass: boolean;
  /** the mark under the man the change button would take, while the others have the ball */ change: boolean;
  /** the ring where a high ball comes down */ land: boolean;
  /** which button does what, in open play. Penalties are always explained */ hints: boolean;
}
export type GuideKey = keyof GuideState;
export const GUIDES: Readonly<GuideState> = Object.freeze({ auto: true, pass: true, change: true, land: true, hints: true });
export const GUIDE_KEYS = Object.keys(GUIDES) as readonly GuideKey[];
const SAVE = 'sd.guides', known = (k: unknown): k is GuideKey => GUIDE_KEYS.includes(k as GuideKey);
/** what the address calls them, and its words for on and off */
const ASK: Readonly<Record<GuideKey, readonly [name: string, on: string, off: string]>> = { auto: ['switch', 'auto', 'manual'], pass: ['showPass', '1', '0'], change: ['showChange', '1', '0'], land: ['showLand', '1', '0'], hints: ['showHints', '1', '0'] };

/** What an earlier visit left behind. Every field for itself: one that is broken falls back to its default and takes no other with it */
function readGuides(store: Store): GuideState {
  let o: Partial<Record<GuideKey, unknown>> = {}; try { o = Object(JSON.parse(store(SAVE) || '{}')); } catch { /* somebody else's data */ }
  const s: GuideState = { ...GUIDES }; for (const k of GUIDE_KEYS) { const v = o[k]; if (typeof v === 'boolean') s[k] = v; } return s;
}
/** ?switch=manual|auto &showPass=0|1 &showChange=0|1 &showLand=0|1 &showHints=0|1, anything else is not a wish */
function askedGuides(search: string): Partial<GuideState> {
  const q = new URLSearchParams(search), o: Partial<GuideState> = {}; for (const k of GUIDE_KEYS) { const [name, on, off] = ASK[k], v = q.get(name); if (v === on || v === off) o[k] = v === on; } return o;
}

export class Guides {
  /** what counts at the moment, read only: a change makes a new one */ now: Readonly<GuideState>;
  private kept: GuideState; private asked: Partial<GuideState>; private ears = new Set<(key: GuideKey) => void>(); private store: Store;
  constructor(store: Store, search = '') {
    this.store = (k, v) => { try { return store(k, v); } catch { return null; } }; /* no storage: it lasts as long as the page */ this.kept = readGuides(this.store); this.asked = askedGuides(search); this.now = this.sum();
  }
  private sum(): Readonly<GuideState> { return Object.freeze({ ...this.kept, ...this.asked }); }
  /** what the next visit will find */ get saved(): Readonly<GuideState> { return { ...this.kept }; }
  /** Somebody has chosen. Whatever makes no sense is left out. true = something is different now */
  set(key: GuideKey, value: boolean): boolean {
    if (!known(key) || typeof value !== 'boolean') return false; const was = this.now[key]; delete this.asked[key]; this.kept[key] = value; this.now = this.sum(); this.store(SAVE, JSON.stringify(this.kept));
    if (was === value) return false; for (const f of [...this.ears]) f(key); return true;
  }
  /** the other way round; returns what counts now */
  toggle(key: GuideKey): boolean { this.set(key, !this.now[key]); return this.now[key]; }
  /** `f` hears which one has changed. Returns the way to stop it */
  onChange(f: (key: GuideKey) => void): () => void { this.ears.add(f); return () => { this.ears.delete(f); }; }
}
