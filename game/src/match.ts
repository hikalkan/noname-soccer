// What is going to be played. QuickMatch keeps what the player has chosen (clubs, length, sky, hour, what a level score means, difficulty, people, devices) and turns it into the next match, a Fixture. No page, no three.js, no simulation: every screen that wants to change something talks to it, and the game listens (app.ts).
//   const match = new QuickMatch(TEAMS.length, store, location.search);
//   match.now.home                                   what counts at the moment
//   match.pick('home', 3)  match.turn('rival', 1)    clubs; both sides never get the same one
//   match.set({ half: 180, draw: 'extra' })          anything else, several at once
//   match.step('time')                               the next choice in CHOICES, for a button that goes round
//   const off = match.onChange((keys) => redraw());  tells everybody, whoever changed it
// The address goes before what is stored, but it is only a visitor: it is never written down, and the first time somebody chooses the same thing himself his choice takes its place
import type { Layout } from './core/input.ts';
import type { Side } from './game/people.ts';
import type { Config } from './game/sim.ts';
import { STYLES } from './game/styles.ts';
import type { TimeOfDay } from './render/daylight.ts';
import type { Together } from './ui/hud.ts';
import { CUP, type CupState } from './cup.ts';

export type Mode = 'cup' | 'quick'; export type Weather = 'random' | 'clear' | 'rain' | 'snow';
/** a level score after ninety minutes: it stands, extra time and then penalties, penalties at once */
export type DrawRule = 'draw' | 'extra' | 'pens';
export type Level = 0 | 1 | 2; export type Spot = 'home' | 'rival';
export interface Settings {
  mode: Mode; people: Together; /** places in TEAMS */ home: number; rival: number;
  /** seconds a half takes; the address may ask for any number */ half: number; sky: Weather; time: TimeOfDay; draw: DrawRule; level: Level; layout: Layout;
}
export type Key = keyof Settings; type Option = Exclude<Key, Spot>;
/** what a screen can offer, in the order it goes round */
export const CHOICES: { readonly [K in Option]: readonly Settings[K][] } = {
  mode: ['cup', 'quick'], people: ['single', 'versus', 'coop'], half: [60, 110, 180], sky: ['random', 'clear', 'rain', 'snow'], time: ['day', 'evening', 'night'], draw: ['draw', 'extra', 'pens'], level: [0, 1, 2], layout: ['auto', 'kb+pad', 'pad+pad'],
};
export const DEFAULTS: Readonly<Settings> = { mode: 'cup', people: 'single', home: 0, rival: 1, half: 110, sky: 'random', time: 'night', draw: 'pens', level: 1, layout: 'auto' };
/** reads, or writes when there is a second argument; null = nothing there, or no storage at all */
export type Store = (key: string, value?: string) => string | null;
type Pair = Pick<Settings, Spot>;
const KEYS = Object.keys(DEFAULTS) as Key[], SAVE = 'sd.match', other = (s: Spot): Spot => (s === 'home' ? 'rival' : 'home');

/** a club takes a place. If it already has the other one, the two change places */
export const pair = (p: Pair, at: Spot, club: number): Pair => { const o = other(at); return { home: p.home, rival: p.rival, ...(p[o] === club ? { [o]: p[at] } : {}), [at]: club }; };
const valid = (k: Key, v: unknown, clubs: number) => (k === 'home' || k === 'rival' ? Number.isInteger(v) && (v as number) >= 0 && (v as number) < clubs : (CHOICES[k] as readonly unknown[]).includes(v));

/** What an earlier visit left behind. Every field for itself: one that is broken falls back to its default and takes no other with it. Before there was one record, difficulty, mode and the last rival had keys of their own */
export function readSettings(clubs: number, store: Store): Settings {
  let o: Partial<Record<Key, unknown>> = {}; try { o = Object(JSON.parse(store(SAVE) || '{}')); } catch { /* somebody else's data */ }
  const s: Settings = { ...DEFAULTS }, num = (k: string) => { const v = store(k); return v ? +v : undefined; }, old: typeof o = { mode: store('sd.mode'), level: num('sd.level'), rival: num('sd.vs') };
  for (const k of KEYS) { const v = [o[k], old[k]].find((v) => valid(k, v, clubs)); if (v !== undefined) Object.assign(s, { [k]: v }); }
  if (s.home === s.rival) s.rival = (s.home + 1) % clubs; return s;
}

/** What the address asks for, on top of what is stored: ?home= &rakip= <place in TEAMS, 0..7> &mode=cup|single|versus|coop &draw=draw|extra|pens &time=day|evening|night &yagmur=0|1|2 &sure=<seconds> &zorluk=0..2, and ?auto lets the computer play. Whoever names a club or an ending means a quick match */
export function readQuery(clubs: number, query: string, kept: Readonly<Settings>): Partial<Settings> {
  const q = new URLSearchParams(query), o: Partial<Settings> = {}, num = (k: string) => { const s = q.get(k)?.trim(); return s ? +s : NaN; }, round = (k: string, max: number) => Math.floor(Math.min(max, Math.max(0, num(k)))), mode = q.get('mode');
  if (['home', 'rakip', 'draw'].some((k) => q.has(k))) o.mode = 'quick'; if (mode === 'cup') o.mode = 'cup'; else if (valid('people', mode, clubs)) { o.mode = 'quick'; o.people = mode as Together; } if (q.has('auto')) { o.mode = 'quick'; o.people = 'single'; }
  for (const k of ['time', 'draw'] as const) if (valid(k, q.get(k), clubs)) Object.assign(o, { [k]: q.get(k) });
  if (num('sure') > 0 && Number.isFinite(num('sure'))) o.half = num('sure'); if (!Number.isNaN(num('zorluk'))) o.level = round('zorluk', 2) as Level;
  if (q.has('yagmur')) { const n = q.get('yagmur') ? round('yagmur', 2) : 1; if (!Number.isNaN(n)) o.sky = CHOICES.sky[n + 1]; }
  // a club that is named gets its place, whoever has it: two that are named are both there, and of the same one twice the home side is meant
  let p: Pair = kept; for (const [k, at] of [['rakip', 'rival'], ['home', 'home']] as const) if (valid(at, num(k), clubs)) p = pair(p, at, num(k)); for (const at of ['home', 'rival'] as const) if (p[at] !== kept[at]) o[at] = p[at];
  return o;
}

/** the next match, with nothing left to choose */
export interface Fixture {
  cup: boolean; home: number; away: number; people: Together; half: number; /** 0 clear, 1 rain, 2 snow, null = nobody knows yet */ sky: 0 | 1 | 2 | null; time: TimeOfDay; draw: DrawRule; level: Level; /** what the round of the cup adds to the difficulty */ d: number;
}
/** how sharp the computer's decisions are: easy, medium, hard. What its men can do is the same at all three, and the same as on the other side (ability.ts) */
const SKILL = [0.45, 0.76, 0.95];
/** the side of everybody at this computer */
export const SEATS: Readonly<Record<Together, readonly Side[]>> = { single: [0], versus: [0, 1], coop: [0, 0] };
/** Against each other it is always the same: no side gets help, and nobody can choose it */
export const difficulty = (f: Pick<Fixture, 'people' | 'level' | 'd'>) => (f.people === 'versus' ? SKILL[1] : Math.min(0.98, Math.max(0.35, SKILL[f.level] + f.d)));
/** the rules of this match for the simulation. Nothing in here knows a club: the ways the computer plays are the same for both sides, one after the other */
export const rules = (f: Fixture): Pick<Config, 'half' | 'difficulty' | 'extra' | 'draw' | 'seats' | 'style'> => ({ half: f.half, difficulty: difficulty(f), extra: f.draw === 'extra', draw: f.draw === 'draw', seats: SEATS[f.people], style: STYLES });

export class QuickMatch {
  /** what counts at the moment */ now: Readonly<Settings>;
  private kept: Settings; private asked: Partial<Settings>; private ears = new Set<(keys: ReadonlySet<Key>) => void>(); private clubs: number; private store: Store;
  constructor(clubs: number, store: Store, query = '') {
    this.clubs = clubs; this.store = (k, v) => { try { return store(k, v); } catch { return null; } }; /* no storage: it lasts as long as the page */ this.kept = readSettings(clubs, this.store); this.asked = readQuery(clubs, query, this.kept); this.now = { ...this.kept, ...this.asked };
  }
  /** what the next visit will find */ get saved(): Readonly<Settings> { return this.kept; }

  /** Somebody has chosen. Whatever makes no sense is left out. true = something is different now */
  set(want: Partial<Settings>): boolean {
    const was = this.now; for (const k of KEYS) if (k !== 'home' && k !== 'rival' && want[k] !== undefined && valid(k, want[k], this.clubs)) { delete this.asked[k]; Object.assign(this.kept, { [k]: want[k] }); }
    for (const at of ['rival', 'home'] as const) if (valid(at, want[at], this.clubs)) this.seat(at, want[at]!);
    this.now = { ...this.kept, ...this.asked }; this.store(SAVE, JSON.stringify(this.kept)); const keys = new Set(KEYS.filter((k) => was[k] !== this.now[k])); if (keys.size) for (const f of [...this.ears]) f(keys); return keys.size > 0;
  }
  /** a club for one side. On the other side it may push out one that only the address has asked for: that one moves over, but it is not written down for it */
  private seat(at: Spot, club: number) {
    const o = other(at), seen = pair({ ...this.kept, ...this.asked }, at, club); Object.assign(this.kept, pair(this.kept, at, club)); delete this.asked[at]; if (seen[o] === this.kept[o]) delete this.asked[o]; else this.asked[o] = seen[o];
  }
  pick(at: Spot, club: number) { return this.set({ [at]: club }); }
  swap() { return this.set({ home: this.now.rival, rival: this.now.home }); }
  /** the club that comes `by` places after this side's own, without the one on the other side */
  after(at: Spot, by = 1): number { const { now, clubs } = this, free = Array.from({ length: clubs }, (_, i) => i).filter((i) => i !== now[other(at)]), n = free.length; return free[(((free.indexOf(now[at]) + by) % n) + n) % n]; }
  turn(at: Spot, by = 1) { return this.pick(at, this.after(at, by)); }
  /** somebody else to play against */
  another(rnd: () => number = Math.random): number { const n = this.clubs - 2; return this.after('rival', 1 + Math.min(n - 1, Math.floor(rnd() * n))); }
  /** the next choice, round and round */
  step(k: Option, by = 1) { const l: readonly unknown[] = CHOICES[k], i = l.indexOf(this.now[k]), n = l.length; return this.set({ [k]: l[(((i < 0 && by < 0 ? 0 : i) + by) % n + n) % n] }); }
  /** `f` hears which fields have changed. Returns the way to stop it */
  onChange(f: (keys: ReadonlySet<Key>) => void): () => void { this.ears.add(f); return () => { this.ears.delete(f); }; }

  /** The match that follows from it. The cup is what it always was: ŞİMŞEK against the rival of the round under the sky of the round, by night, for one person, and a level score goes on. Of the choices only the difficulty counts there, and what the address asks for */
  fixture(cup: Readonly<CupState>): Fixture {
    const { now, asked } = this, sky = (s: Weather) => (s === 'random' ? null : ((CHOICES.sky.indexOf(s) - 1) as 0 | 1 | 2)), { level } = now;
    if (now.mode === 'cup') { const c = CUP[cup.r]; return { cup: true, home: 0, away: c.v, people: 'single', half: asked.half ?? DEFAULTS.half, sky: asked.sky ? sky(asked.sky) : c.sky, time: asked.time ?? DEFAULTS.time, draw: 'extra', level, d: c.d }; }
    return { cup: false, home: now.home, away: now.rival, people: now.people, half: now.half, sky: sky(now.sky), time: now.time, draw: now.draw, level, d: 0 };
  }
}
