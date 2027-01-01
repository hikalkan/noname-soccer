// Which key does what, chosen by the player and kept between visits: one layout for the keyboard, one for the pad of each of the two people. Whose device it is stays the business of Seat and Controls.
//
// Every action has exactly one main key at any time, so nothing can become unreachable: whoever takes the main key of another action gives his old one for it.
// The game comes with more than one key for some actions (Shift and Space sprint as well). Those are spares: they work until somebody wants them for something else, and come back when he lets go of them.
// A key means one thing with the ball and another one without it. Whoever wants the two on different keys has a Split instead (`free`, see parts.ts): the same rules, but for each half on its own.
import { button, DEAD, FULL, KEYS, PAD, type Act, type Fit, type From, type KeyMap, type PadMap } from './input.ts';
import { CLASSIC, equal, meanings, mend, PARTS, place, spareKeys, type Part, type Split } from './parts.ts';

export type Dev = 'kb' | 'pad';
/** the code of a key on the keyboard, or the number of a pad button in the standard mapping, as text */
export type Key = string;
export const SLOTS = ['pass', 'through', 'shoot', 'lob', 'change', 'sprint', 'dummy'] as const;
/** what can be put on another key. One key keeps its meaning with and without the ball: see acts() */
export type Slot = (typeof SLOTS)[number];
/** why a key cannot be had, '' = it can */
export type Why = '' | 'steer' | 'pause' | 'camera' | 'sound' | 'music' | 'confirm' | 'system' | 'other';
/** What has become of a wish. `swap` had this key and got `old` for it, `spare` had it as an additional one and does without it now. With a `why` nothing has changed */
export interface Change { why: Why; old: Key; swap: Slot | null; spare: Slot | null }
/** The same for one half of a key. `gave` = who has another key because of it, and which. `long` = the through ball has given up its own button: it is the pass, held */
export interface Move { why: Why; old: Key; gave: [Part, Key][]; long: boolean }
/** P2 can follow P1. Each player can also pick a built-in layout or use custom keys. */
export type Preset = 'same' | 'modern' | 'classic' | 'custom';
/** where it is kept: takes the new text, if there is one, and returns what is there afterwards, null = nothing or not allowed */
export type Memory = (text?: string) => string | null;
/** the stick: how far each of its two ends may be moved, and in which steps. See input.ts for what they mean */
export const TILT = { dead: [0.05, 0.45], full: [0.6, 1], STEP: 0.05 } as const;

type Layout = Readonly<Record<Key, readonly Act[]>>;
const BASE: Record<Dev, Layout> = { kb: KEYS, pad: PAD as Layout };
/** Combined bindings for Modern. Classic uses separate attack and defense actions instead. */
const HOME: Record<Dev, Partial<Record<Slot, Key>>> = {
  kb: { pass: 'KeyS', through: 'KeyW', shoot: 'KeyD', lob: 'KeyA', change: 'KeyQ', sprint: 'KeyE', dummy: 'KeyR' },
  pad: { pass: '0', shoot: '2', lob: '3', change: '4', sprint: '5', dummy: '11' },
};
const LIST: Record<Dev, readonly Slot[]> = { kb: SLOTS.filter((s) => HOME.kb[s]), pad: SLOTS.filter((s) => HOME.pad[s]) };
/** keys the game itself needs, in a match or in its menus */
const GAME: Record<Dev, Readonly<Record<Key, Why>>> = {
  kb: { Escape: 'pause', KeyP: 'pause', KeyL: 'camera', KeyM: 'sound', KeyN: 'music', Enter: 'confirm', NumpadEnter: 'confirm' },
  pad: { 8: 'camera', 9: 'pause', 16: 'system' },
};
/** Everything a hand can rest on. The function keys, Ctrl, Alt and the like belong to the browser and to the game, Caps Lock does not tell when it is let go */
const PLAYABLE: Record<Dev, RegExp> = {
  kb: /^(Key[A-Z]|Digit\d|Numpad(\d|Add|Subtract|Multiply|Divide|Decimal)|Space|Shift(Left|Right)|Comma|Period|Slash|Semicolon|Quote|Bracket(Left|Right)|(Intl)?Backslash|IntlRo|IntlYen|Backquote|Minus|Equal|Home|End|Page(Up|Down)|Insert|Delete)$/,
  pad: /^([0-7]|1[01])$/,
};
const SYSTEM = /^(F\d+|Control|Alt|Meta|OS|Tab|ContextMenu)/;
const isWay = (a: Act) => a === 'u' || a === 'd' || a === 'l' || a === 'r';

/** the actions of a device, in the order they are shown */
export const slots = (dev: Dev) => LIST[dev];
/** what the key of a slot means to the match, with and without the ball */
export const acts = (dev: Dev, slot: Slot): readonly Act[] => BASE[dev][HOME[dev][slot] ?? ''] ?? [];
/** the other keys of the first layout that mean the same as a main key */
const extras = (dev: Dev) => Object.keys(BASE[dev]).flatMap((key): [Key, Slot][] => { const slot = LIST[dev].find((s) => HOME[dev][s] !== key && acts(dev, s).join() === BASE[dev][key].join()); return slot ? [[key, slot]] : []; });
const SPARE: Record<Dev, readonly [Key, Slot][]> = { kb: extras('kb'), pad: extras('pad') };

/** may a player put something on this key? The text can come from anywhere, also from a damaged memory */
export function refusal(dev: Dev, key: Key): Why {
  const taken = Object.hasOwn(GAME[dev], key) ? GAME[dev][key] : ''; if (taken) return taken;
  if (PLAYABLE[dev].test(key)) return ''; return Object.hasOwn(BASE[dev], key) ? 'steer' : dev === 'kb' && SYSTEM.test(key) ? 'system' : 'other';
}

type Main = Record<Slot, Key>;
function savedKey(dev: Dev, stored: unknown, slot: Slot): Key {
  const v = stored && typeof stored === 'object' && Object.hasOwn(stored, slot) ? (stored as Record<string, unknown>)[slot] : null;
  const key = typeof v === 'string' || typeof v === 'number' ? String(v) : '';
  return key && !refusal(dev, key) ? key : '';
}
/** The main keys out of whatever was stored. What makes sense is kept; an action without a usable key gets its first one back or, if somebody else has it by now, the first one of that somebody */
function restore(dev: Dev, stored: unknown): Main {
  const main = {} as Main, holder = (key: Key) => LIST[dev].find((s) => main[s] === key);
  for (const s of LIST[dev]) {
    const key = savedKey(dev, stored, s); if (key && !holder(key)) main[s] = key;
  }
  for (const s of LIST[dev]) if (!main[s]) { let key = HOME[dev][s]!; for (let h = holder(key); h; h = holder(key)) key = HOME[dev][h]!; main[s] = key; }      // ends: no two have the same key, and s has none
  return main;
}
function parse(text: string | null): Record<string, unknown> {
  try {
    const data = JSON.parse(text ?? '');
    if (data?.v === 2) return data;
    if (data?.v !== 1) return {};
    // v1 stored the Classic buttons instead of the preset name. Leave custom bindings alone.
    const previous: Split = { ...CLASSIC, pass: '0', lob: '2', slide: '2' };
    for (const pad of [data.set?.pad, data.set?.pad2]) {
      if (pad?.hold === false && pad.free && equal(pad.free, previous)) pad.free = CLASSIC;
    }
    return data;
  } catch { return {}; }
}
const bag = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

// ------------------------------------------------------------------ attack and defence apart
/** what a part is called where a key has both meanings */
const whole = (a: Act): Act => (a === 'trick' || a === 'switch' ? 'change' : a), holds = (dev: Dev, a: Act) => LIST[dev].find((s) => acts(dev, s).includes(whole(a)));
/** both halves on the keys this layout has them together on: that is where it begins when they are parted, and nothing is different yet */
const parted = (dev: Dev, main: Main) => Object.fromEntries(PARTS.map((p) => { const s = holds(dev, p); return [p, s ? main[s] : '']; })) as Split;
const LOOSE: Record<Dev, readonly [Key, Part][]> = { kb: [], pad: [] }; for (const dev of ['kb', 'pad'] as const) LOOSE[dev] = SPARE[dev].flatMap(([k, s]) => PARTS.filter((p) => holds(dev, p) === s).map((p): [Key, Part] => [k, p]));
/** where somebody goes who has to leave his key and gets none for it */
const FREE: Record<Dev, readonly Key[]> = { kb: [...Object.values(HOME.kb), ...[...'FGTHJKUI'].map((c) => 'Key' + c)], pad: ['10', '6', '7', '5', '1', '3', '2', '4', '11', '0'] };

/** Which key does what: the main keys, or both halves apart. `hold` = a pass that is held becomes a through ball, see Fit in input.ts */
interface Plan { main: Main; free: Split | null; hold: boolean }
/** all of it for one device. `own` = the last layout he has made himself, as long as a ready-made one is on */
interface Kit extends Plan { dead: number; full: number; own: Plan | null }
const plan = ({ main, free, hold }: Plan): Plan => ({ main: { ...main }, free, hold });
const DEFAULT: Record<Dev, 'modern' | 'classic'> = { kb: 'modern', pad: 'classic' };
const builtIn = (dev: Dev, preset = DEFAULT[dev]): Plan => ({ main: restore(dev, null), free: preset === 'classic' ? CLASSIC : null, hold: preset !== 'classic' });
const first = (dev: Dev): Kit => ({ ...builtIn(dev), dead: DEAD, full: FULL, own: null });
const near = (v: number, [least, most]: readonly [number, number]) => Math.round(Math.min(most, Math.max(least, v)) * 100) / 100;
/** The stored main keys describe the combined layout. Separate bindings and stick settings go beside them. */
const packed = (K: Kit) => ({ ...(K.free && { free: K.free }), ...(!K.hold && { hold: false }), ...(K.dead !== DEAD && { dead: K.dead }), ...(K.full !== FULL && { full: K.full }), ...(K.own && { own: K.own }) });
function unpackPlan(dev: Dev, main: unknown, o: Record<string, unknown>): Plan {
  const free = o.free && typeof o.free === 'object' ? mend(bag(o.free), parted(dev, restore(dev, null)), FREE[dev], (k) => !refusal(dev, k)) : null;
  const hold = !(dev === 'pad' && free?.through && o.hold === false);
  return { main: restore(dev, main), free, hold };
}
function unpack(dev: Dev, main: unknown, stored: unknown): Kit {
  const o = bag(stored);
  const saved = (o.free && typeof o.free === 'object') || LIST[dev].some((s) => savedKey(dev, main, s));
  const end = (k: 'dead' | 'full', home: number) => (typeof o[k] === 'number' && Number.isFinite(o[k]) ? near(o[k] as number, TILT[k]) : home);
  return { ...(saved ? unpackPlan(dev, main, o) : builtIn(dev)), dead: end('dead', DEAD), full: end('full', FULL), own: o.own && typeof o.own === 'object' ? unpackPlan(dev, bag(o.own).main, bag(o.own)) : null };
}

export class Binds {
  /** the last change is in the memory; false = the browser keeps nothing, it lasts as long as the page */ kept = true;
  private memory: Memory; private kits: { kb: Kit; pad: Kit; pad2: Kit }; /** the second person has the pad settings of the first one, and whatever becomes of them */ private same: boolean; private maps!: { kb: Layout; pad: [Fit, Fit] }; private told: (() => void)[] = [];
  constructor(memory: Memory = () => null) {
    const o = parse(memory()), set = bag(o.set), two = bag(set.pad2); this.memory = memory; this.kits = { kb: unpack('kb', o.kb, set.kb), pad: unpack('pad', o.pad, set.pad), pad2: unpack('pad', two.main, two) }; this.same = !set.pad2 || typeof set.pad2 !== 'object' || two.same === true; this.draw();
  }
  /** for Controls.wear */ get keyMap(): KeyMap { return this.maps.kb; } get padMap(): PadMap { return this.maps.pad[0].map; }
  /** the pad of each of the two, with everything that belongs to it: for Controls.wear as well */ fit(who: number): Fit { return this.maps.pad[who ? 1 : 0]; }
  private kit(dev: Dev, who: number): Kit { const { kb, pad, pad2 } = this.kits; return dev === 'kb' ? kb : who && !this.same ? pad2 : pad; }
  /** the same, to be changed: from now on the second person has his own. What he had made himself some time ago he can still go back to */
  private edit(dev: Dev, who: number): Kit {
    const { kits } = this; if (dev === 'pad' && who && this.same) { const { pad, pad2 } = kits, own = this.kind('pad', pad2) === 'custom' ? plan(pad2) : (pad2.own ?? pad.own); kits.pad2 = { ...pad, ...plan(pad), own }; this.same = false; } return this.kit(dev, who);
  }
  /** the main key of an action */ of(dev: Dev, slot: Slot, who = 0): Key { return this.kit(dev, who).main[slot]; }
  /** its additional ones */ spares(dev: Dev, slot: Slot, who = 0): Key[] { return this.loose(dev, this.kit(dev, who).main, slot); }
  /** the keys of both halves, null = a key has both meanings */ split(dev: Dev, who = 0): Split | null { return this.kit(dev, who).free; }
  /** the additional ones of one half */ also(dev: Dev, part: Part, who = 0): Key[] { const S = this.split(dev, who); return S ? spareKeys(S, part, LOOSE[dev]) : []; }
  /** The key to show for something a man can do. `hold` = that is what it does when it is held: a through ball on a pad without a button for it is a long pass. Of `change` the trick is meant, whoever wants the other half asks for `switch` */
  find(dev: Dev, act: Act, who = 0): { key: Key; hold: boolean } {
    const { main, free } = this.kit(dev, who), slot = holds(dev, act), key = free ? free[(act === 'change' ? 'trick' : act) as Part] : slot && main[slot]; return key ? { key, hold: false } : { key: free ? free.pass : main.pass, hold: act === 'through' };
  }
  key(dev: Dev, act: Act, who = 0): Key { return this.find(dev, act, who).key; }
  /** does this key, as Controls.onKey tells it, only run and sprint? `who` has the pad it comes from */ steers(code: string, from: From, who = 0) { const a = from === 'kb' ? this.maps.kb[code] : this.fit(who).map[button(code)]; return !!a?.every((x) => x === 'sprint' || isWay(x)); }
  /** is everything as the game came? */ fresh(dev: Dev, who = 0) { if (dev === 'pad' && who) return this.same; const K = this.kit(dev, who); return this.kind(dev, K) === DEFAULT[dev] && K.dead === DEAD && K.full === FULL; }

  /** this key for this action, from now on */
  put(dev: Dev, slot: Slot, key: Key, who = 0): Change {
    const main = this.kit(dev, who).main, old = main[slot], why = old ? refusal(dev, key) : 'other';      // no `old`: this device has no such action
    if (why || old === key) return { why, old, swap: null, spare: null };
    const swap = LIST[dev].find((s) => main[s] === key) ?? null, extra = SPARE[dev].find(([k]) => k === key)?.[1], to = this.edit(dev, who).main;
    if (swap) to[swap] = old; to[slot] = key; this.changed();
    return { why, old, swap, spare: !swap && extra && extra !== slot ? extra : null };
  }
  /** the same for one half, as long as the two are apart. The through ball of a pad may also go to the button of the pass: then it is a long pass again */
  assign(dev: Dev, part: Part, key: Key, who = 0): Move {
    const S = this.split(dev, who), old = S?.[part] ?? '', why = S ? refusal(dev, key) : 'other', long = dev === 'pad' && part === 'through' && key === S?.pass; if (why || !S || old === (long ? '' : key)) return { why, old, gave: [], long };
    const N = long ? { ...S, through: '' } : place(S, part, key, FREE[dev]), K = this.edit(dev, who); K.free = N; if (!N.through) K.hold = true; this.changed(); return { why, old, gave: PARTS.filter((p) => p !== part && N[p] !== S[p]).map((p) => [p, N[p]]), long };
  }
  /** attack and defence on keys of their own, or together again: then it is the layout from before that counts. His own keys for the two halves are still there under 'custom' */
  part(dev: Dev, on: boolean, who = 0) {
    const was = this.kit(dev, who); if (!!was.free === on) return; const mine = this.kind(dev, was) === 'custom' && !!was.free && !equal(was.free, parted(dev, was.main)), K = this.edit(dev, who); if (!on && mine) K.own = plan(K); K.free = on ? parted(dev, K.main) : null; K.hold = true; this.changed();
  }

  // ------------------------------------------------------------------ whole layouts, and how a pad feels
  private kind(dev: Dev, { main, free, hold }: Plan): Exclude<Preset, 'same'> { return !free ? (LIST[dev].every((s) => main[s] === HOME[dev][s]) ? 'modern' : 'custom') : dev === 'pad' && !hold && equal(free, CLASSIC) ? 'classic' : 'custom'; }
  /** the one that is on */ preset(dev: Dev, who = 0): Preset { return dev === 'pad' && who && this.same ? 'same' : this.kind(dev, this.kit(dev, who)); }
  /** can this one be chosen? His own one is there as soon as he has changed a key. Somebody who has the settings of the other one can begin with what that one has made */
  has(dev: Dev, to: Preset, who = 0): boolean {
    const two = dev === 'pad' && !!who, { pad, pad2 } = this.kits; if (to === 'same') return two; if (to === 'classic') return dev === 'pad'; return to === 'modern' || this.preset(dev, who) === to || (two && this.same ? [pad2, pad].some((K) => !!K.own || this.kind(dev, K) === 'custom') : !!this.kit(dev, who).own);
  }
  /** another layout. The one he has made himself is not lost by that */
  choose(dev: Dev, to: Preset, who = 0) {
    const was = this.preset(dev, who); if (!this.has(dev, to, who) || was === to) return; if (to === 'same') { this.same = true; this.changed(); return; }
    const K = this.edit(dev, who); if (to === 'custom') { if (K.own) { Object.assign(K, K.own); K.own = null; } } else { if (was === 'custom') K.own = plan(K); Object.assign(K, builtIn(dev, to)); } this.changed();
  }
  /** A pass that is held is a through ball. Without a button for that one it has to be, or nobody could play it */
  long(who = 0) { return this.kit('pad', who).hold; } /** can it be something else? */ direct(who = 0) { return !!this.split('pad', who)?.through; }
  setLong(on: boolean, who = 0) { if (!this.direct(who) || this.long(who) === on) return; this.edit('pad', who).hold = on; this.changed(); }
  /** the two ends of the stick */ tilt(end: 'dead' | 'full', who = 0): number { return this.kit('pad', who)[end]; }
  setTilt(end: 'dead' | 'full', v: number, who = 0) { const to = near(v, TILT[end]); if (!Number.isFinite(to) || to === this.tilt(end, who)) return; this.edit('pad', who)[end] = to; this.changed(); }

  /** back to the layout the game came with. For the second person that is the one of the first */
  reset(dev: Dev, who = 0) { if (this.fresh(dev, who)) return; const two = dev === 'pad' && !!who; this.kits[two ? 'pad2' : dev] = first(dev); if (two) this.same = true; this.changed(); }
  /** `f` is called after every change */
  watch(f: () => void) { this.told.push(f); }

  private changed() { this.draw(); const text = this.text(); this.kept = this.memory(text) === text; for (const f of this.told) f(); }
  private text() {
    const { kb, pad, pad2 } = this.kits, set: Record<string, object> = {}, more = (k: string, o: object) => { if (Object.keys(o).length) set[k] = o; }; more('kb', packed(kb)); more('pad', packed(pad));
    if (!this.same) set.pad2 = { main: pad2.main, ...packed(pad2) }; else if (this.kind('pad', pad2) === 'custom' || pad2.own) set.pad2 = { same: true, main: pad2.main, ...packed(pad2) }; return JSON.stringify({ v: 2, kb: kb.main, pad: pad.main, ...(Object.keys(set).length && { set }) });
  }
  private draw() { const fit = (who: number): Fit => { const K = this.kit('pad', who), { hold, dead, full } = K; return { map: this.map('pad', K) as PadMap, hold, dead, full }; }; this.maps = { kb: this.map('kb', this.kits.kb), pad: [fit(0), fit(1)] }; }
  private loose(dev: Dev, main: Main, slot: Slot): Key[] { const used = Object.values(main); return SPARE[dev].filter(([k, s]) => s === slot && !used.includes(k)).map(([k]) => k); }
  private map(dev: Dev, { main, free }: Plan): Layout { const M: Record<Key, readonly Act[]> = {}; for (const [k, a] of Object.entries(BASE[dev])) if (a.every(isWay)) M[k] = a; if (free) return Object.assign(M, meanings(free, LOOSE[dev])); for (const s of LIST[dev]) for (const k of [main[s], ...this.loose(dev, main, s)]) M[k] = acts(dev, s); return M; }
}
