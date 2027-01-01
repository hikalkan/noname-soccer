// What a player sets once and finds again on his next visit, as far as it has no module of its own: sound, menu music, rumble, camera and the quality of the picture. Levels and commentator live in audio/settings.ts, scenes in presentation.ts, the goal video in video/saver.ts, the language in core/lang.ts.
//   const prefs = new Preferences(store, location.search);
//   prefs.now.camera                 what counts at the moment
//   prefs.set('camera', 2)           remembered at once, on whatever screen it was chosen
//   prefs.onChange((key) => …)       here the game does what has been chosen
// ?q=low|medium|high goes before the quality that is stored. Like everything in the address it is a visitor: never written down, and gone as soon as somebody chooses one himself
import type { Quality } from './render/post.ts';

export interface Values { mute: boolean; /** of the menu */ music: boolean; rumble: boolean; /** 0 close, 1 middle, 2 wide, 3 panorama */ camera: 0 | 1 | 2 | 3; quality: Quality }
export type Key = keyof Values;
export const CAMERAS = [0, 1, 2, 3] as const, QUALITIES = ['low', 'medium', 'high'] as const;
export const DEFAULTS: Readonly<Values> = { mute: false, music: true, rumble: true, camera: 2, quality: 'high' };
/** reads, or writes when there is a second argument; null = nothing there, or no storage at all */
type Store = (key: string, value?: string) => string | null;

/** where a value is kept and how it is written. Whatever reads as undefined is somebody else's data */
interface Place<T> { at: string; read(s: string | null): T | undefined; write(v: T): string }
const flag = (at: string): Place<boolean> => ({ at, read: (s) => (s === '1' ? true : s === '0' ? false : undefined), write: (v) => (v ? '1' : '0') });
const among = <T extends string | number>(at: string, all: readonly T[]): Place<T> => ({ at, read: (s) => all.find((v) => String(v) === s), write: String });
const PLACES: { readonly [K in Key]: Place<Values[K]> } = { mute: flag('sd.mute'), music: flag('sd.music'), rumble: flag('sd.rumble'), camera: among('sd.cam', CAMERAS), quality: among('sd.quality', QUALITIES) };
const KEYS = Object.keys(PLACES) as Key[];

export class Preferences {
  /** what counts at the moment */ now: Readonly<Values>;
  private kept: Values = { ...DEFAULTS }; private asked: Partial<Values> = {}; private store: Store; private ears = new Set<(key: Key) => void>();
  constructor(store: Store, query = '') {
    this.store = store; const load = <K extends Key>(k: K) => { this.kept[k] = PLACES[k].read(store(PLACES[k].at)) ?? DEFAULTS[k]; }; KEYS.forEach(load);
    const q = PLACES.quality.read(new URLSearchParams(query).get('q')); if (q) this.asked.quality = q; this.now = { ...this.kept, ...this.asked };
  }
  /** true = something is different now */
  set<K extends Key>(key: K, value: Values[K]): boolean {
    const was = this.now[key]; delete this.asked[key]; this.kept[key] = value; this.store(PLACES[key].at, PLACES[key].write(value)); this.now = { ...this.kept, ...this.asked };
    if (was === value) return false; for (const f of [...this.ears]) f(key); return true;
  }
  /** these five as they are on a first visit, and nothing else */
  reset() { for (const k of KEYS) this.set(k, DEFAULTS[k]); }
  /** does this browser keep anything? Some forbid it, then a choice lasts as long as the page */
  get keeps(): boolean { return this.store('sd.kept', '1') === '1'; }
  /** `f` hears what has changed, wherever it was done. Returns the way to stop it */
  onChange(f: (key: Key) => void): () => void { this.ears.add(f); return () => { this.ears.delete(f); }; }
}
