import { BTNS, newInput, type Btn, type BtnName, type Input } from '../game/types.ts';

/** What a key or a pad button can mean: a button of the game, the sprint, for keys also a direction. The button `change` is two things in one, a trick with the ball and another man without it: whoever wants them on two keys has `trick` and `switch` there, see Seat.meant */
export type Act = BtnName | 'trick' | 'switch' | 'sprint' | 'u' | 'd' | 'l' | 'r';
export type KeyMap = Readonly<Record<string, readonly Act[]>>; export type PadMap = Readonly<Record<number, readonly Act[]>>;
export const KEYS: KeyMap = {
  ArrowUp: ['u'], ArrowDown: ['d'], ArrowLeft: ['l'], ArrowRight: ['r'], KeyE: ['sprint'], ShiftLeft: ['sprint'], ShiftRight: ['sprint'], Space: ['sprint'],
  KeyD: ['shoot', 'tackle'], KeyS: ['pass'], KeyW: ['through'], KeyA: ['lob', 'slide'], KeyQ: ['change'], KeyR: ['dummy'],
};
/** by the numbers of the standard mapping: A pass, X and B shot, Y lob, LB trick or change, RB and both triggers sprint, the right stick pressed in lets a pass run on, 12..15 the cross */
export const PAD: PadMap = { 0: ['pass', 'tackle'], 1: ['shoot', 'slide'], 2: ['shoot', 'slide'], 3: ['lob'], 4: ['change'], 5: ['sprint'], 6: ['sprint'], 7: ['sprint'], 11: ['dummy'], 12: ['u'], 13: ['d'], 14: ['l'], 15: ['r'] };
/** The stick: nothing inside DEAD, everything from FULL on (a worn one never gets to 1), in between as far as it is pushed, in exactly the direction it is pushed. A trigger counts from TRIGGER on. In menus a push past PUSH is one step, the next one needs it back inside BACK */
export const DEAD = 0.2, FULL = 0.95; const TRIGGER = 0.3, PUSH = 0.55, BACK = 0.3;
export const down = (b: GamepadButton, i: number) => b.pressed && ((i !== 6 && i !== 7) || (b.value ?? 1) > TRIGGER);
export function stick(x = 0, z = 0, dead = DEAD, full = FULL): [number, number] { const m = Math.hypot(x, z), k = m > dead ? Math.min(1, (m - dead) / (full - dead)) / m : 0; return [x * k, z * k]; }

/** How a pad is set for the one who holds it. `hold` = a pass that is held becomes a through ball; without it that is a hard pass, and the through ball needs a button of its own. DEAD and FULL are his own as well: `dead` and `full` */
export interface Fit { readonly map: PadMap; readonly hold: boolean; readonly dead: number; readonly full: number }
const fitted = (p: PadMap | Fit): Fit => ('map' in p ? (p as Fit) : { map: p, hold: true, dead: DEAD, full: FULL });
/** the button of the match behind something a key can mean */
const btn = (a: Act): BtnName | null => (a === 'trick' || a === 'switch' ? 'change' : (BTNS as readonly string[]).includes(a) ? (a as BtnName) : null);

/** One person: what he holds in his hands, what his buttons mean, and what the match gets to see of it. For other keys give him another `keyMap` or `padMap` */
export class Seat {
  I: Input = newInput(); keyMap: KeyMap = KEYS; padMap: PadMap = PAD; /** see Fit */ hold = true; dead = DEAD; full = FULL;
  /** he has the keyboard */ kb = false; /** the browser's number of his pad, -1 = none */ pad = -1; /** the one he had before it went away */ was = -1;
  /** what he touched last */ device: 'kb' | 'pad' = 'kb';
  /** held since before it could count: has to be let go first */ private mute = new Set<BtnName>();
  /** what the keys that are down and mean one thing with the ball and another one without it have been pressed for: now, and in the frame before */ private meanings = new Map<string | number, readonly Act[]>(); private before = new Map<string | number, readonly Act[]>(); /** one of them has just gone down for `change` */ private anew = false;
  /** he has got something to play with */ get ready() { return this.kb || this.pad >= 0; }
  /** A key with a trick or another man on it. What it was pressed for is settled when it goes down and stays so until it is let go, whatever becomes of the ball meanwhile: one press never plays the ball and changes the man as well, and one that is held does not turn into something else.
   *  With the ball it is the trick and whatever else he does with the ball there; without it another man and nothing else, or, if there is none on it, what he does to win the ball */
  private meant(key: string | number, L: readonly Act[] | undefined, ball: boolean, tapped = false): readonly Act[] | undefined {
    if (!L || !(L.includes('trick') || L.includes('switch'))) return L; let m = tapped ? undefined : (this.meanings.get(key) ?? this.before.get(key));
    if (!m) { m = ball ? L.filter((a) => a !== 'switch').map((a) => (a === 'trick' ? 'change' : a)) : L.includes('switch') ? ['change'] : L.filter((a) => a !== 'trick'); if (m.includes('change')) this.anew = true; } this.meanings.set(key, m); return m;
  }
  /** `ball` = his man has the ball, or it is on its way to him */
  read(dt: number, held: ReadonlySet<string>, edge: ReadonlySet<string>, pad: Gamepad | undefined, bot: ((i: Input) => void) | null, ball = false) {
    [this.before, this.meanings] = [this.meanings, this.before]; this.meanings.clear(); this.anew = false; const I = this.I, K = new Set<Act>(), add = (L?: readonly Act[]) => { for (const a of L ?? []) K.add(a); }; if (this.kb) for (const c of held) add(this.meant(c, this.keyMap[c], ball, edge.has(c)));
    let x = 0, z = 0, sprint = K.has('sprint'); const way = () => { x = +K.has('r') - +K.has('l'); z = +K.has('d') - +K.has('u'); if (x && z) { x *= 0.7071; z *= 0.7071; } }; way();
    if (this.kb) for (const c of edge) add(this.meant(c, this.keyMap[c], ball, !held.has(c)));      // tapped between two frames: a button counts, a direction does not
    if (pad) {
      const at = [x, z]; for (const a of ['u', 'd', 'l', 'r'] as const) K.delete(a); pad.buttons.forEach((b, i) => { if (down(b, i)) { const L = this.meant(i, this.padMap[i], ball); add(L); if (L?.includes('sprint')) sprint = true; } });
      way(); if (!x && !z) [x, z] = stick(pad.axes[0], pad.axes[1], this.dead, this.full); if (Math.hypot(x, z) > 0.05) this.device = 'pad'; else [x, z] = at;
    }
    I.mx = x; I.mz = z; I.sprint = sprint; I.holdThrough = this.device === 'pad' && this.hold; if (bot) { bot(I); return; }
    for (const k of BTNS) {
      const b: Btn = I[k]; let d = K.has(k); if (this.mute.has(k)) { if (d) d = false; else this.mute.delete(k); }
      if (d && (!b.down || (this.anew && k === 'change') /* the other one of his two keys for it is still down */)) { b.pressed = true; b.t = 0; } if (!d && b.down) b.released = true; b.down = d; if (d) b.t += dt;
    }
  }
  /** What was pressed and never got to the match (in a menu, during a pause) does not count, and is let go before it counts again. A button the match knows about stays down */
  rest(edge: Iterable<string> = []) {
    for (const k of BTNS) { const b = this.I[k]; if (b.pressed) { this.mute.add(k); b.down = false; b.t = 0; } b.pressed = b.released = false; }
    if (this.kb) for (const c of edge) for (const a of this.keyMap[c] ?? []) { const k = btn(a); if (k) this.mute.add(k); }
  }
  /** other keys: whatever he holds belonged to the old ones and has to be let go first */
  wear(keys: KeyMap, pad: PadMap | Fit) { const { map, hold, dead, full } = fitted(pad); Object.assign(this, { hold, dead, full }); this.keyMap = keys; this.padMap = map; this.meanings.clear(); this.I.sprint = false; for (const k of BTNS) { const b = this.I[k]; b.down = b.pressed = b.released = false; b.t = 0; this.mute.add(k); } }
  /** this pad is his from now on. With two people the press that said so is not a pass */
  take(n: number, quiet: boolean) { this.pad = this.was = n; if (quiet) for (const k of BTNS) this.mute.add(k); }
}

/** who has what when two people play: 'auto' = two pads if there are two, else the first person has the keyboard */
export type Layout = 'auto' | 'kb+pad' | 'pad+pad';
/** where a key press came from: the keyboard, or the number of a pad */
export type From = 'kb' | number;
/** how a pad button is called in `Controls.onKey`, and the way back: -1 = no button */
const called = (n: number) => (n === 9 ? 'Escape' : n === 0 ? 'Enter' : 'Pad' + n);
export const button = (code: string) => (code === 'Escape' ? 9 : code === 'Enter' ? 0 : /^Pad\d+$/.test(code) ? +code.slice(3) : -1);

/**
 * Keyboard and pads, and which of them belongs to whom. One person has the keyboard and a pad at the same time, two people have one thing each.
 * Whoever loses his pad gets it back as soon as it returns, or takes any free one by pressing a button on it; nobody else's ever changes hands during a match.
 */
export class Controls {
  readonly seats: readonly [Seat, Seat] = [new Seat(), new Seat()]; people: 1 | 2 = 1; layout: Layout = 'auto';
  /** a match is on: the places are taken */ locked = false; /** a pad the browser does not know the buttons of */ strange = false;
  /** menu key of whatever device: codes of the keyboard, 'Enter' and 'Escape' for A and START, 'Pad' + number for the rest. 'Blur' = the window has lost the keyboard */ onKey?: (code: string, from: From) => void;
  /** somebody has got or lost his device; `gone` = the one whose pad has just disappeared while he played with it */ onSeats?: (gone: Seat | null) => void;
  any = false; /** plays for the first person */ bot: ((i: Input) => void) | null = null; /** Has this person's man got the ball, or is he about to? The match knows (Control.onBall). Only keys that mean two things ask for it, see Seat.meant */ ball: (seat: number) => boolean = () => false;
  private held = new Set<string>(); private edge = new Set<string>(); private pads = new Map<number, Gamepad>(); private prev = new Map<number, { b: boolean[]; tilt: number }>(); private told = '';
  constructor() {
    this.seats[0].kb = true;
    addEventListener('keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; const m = this.seats.some((s) => s.keyMap[e.code]); if (m || e.code === 'Enter') e.preventDefault(); if (e.repeat) return; this.any = true; for (const s of this.seats) if (s.kb) s.device = 'kb'; if (m) { this.held.add(e.code); this.edge.add(e.code); } this.onKey?.(e.code, 'kb'); });
    addEventListener('keyup', (e) => { this.held.delete(e.code); if (/^Meta/.test(e.code)) this.held.clear(); /* macOS never tells about keys that go up while it is down */ });
    addEventListener('blur', () => { this.held.clear(); this.edge.clear(); this.onKey?.('Blur', 'kb'); }); addEventListener('pointerdown', () => { this.any = true; });
  }
  /** what the first person does, all there is with only one */ get I() { return this.seats[0].I; } get device() { return this.seats[0].device; }
  /** the people who play */ get playing() { return this.seats.slice(0, this.people); }
  /** everybody has something to play with */ get ready() { return this.playing.every((s) => s.ready); }
  /** pads that can be played with */ get count() { return this.pads.size; }
  /** the pad somebody plays with right now, if he does */ padOf(seat: number): Gamepad | null { const s = this.seats[seat]; return (s?.device === 'pad' && this.pads.get(s.pad)) || null; }
  /** who plays with this pad. One that is nobody's belongs to the first person */ seatOf(from: From) { return Math.max(0, this.playing.findIndex((s) => (from === 'kb' ? s.kb : s.pad === from))); }
  /** The pad to show somebody his buttons on: his own one, or as long as he has none the one he would get, or any */ look(seat: number): Gamepad | null { const P = [...this.pads.values()]; return this.pads.get(seat < this.people ? this.seats[seat].pad : -1) ?? P[seat] ?? P[0] ?? null; }
  /** the keyboard for somebody whose pad is gone, if nobody has it */ free(seat: number) { return !this.playing.some((s, i) => i !== seat && s.kb); }
  keyboard(seat: number) { if (!this.free(seat)) return; const s = this.seats[seat]; s.kb = true; s.device = 'kb'; }

  /** Other keys for everybody, see binds.ts: only one of them has the keyboard, so it has one layout. The pad is set for the person and not for the device: whoever gets another one plays on with his own buttons. Without a `second` both have the same. Nothing that is held right now gets a new meaning */
  wear(keys: KeyMap, first: PadMap | Fit, second = first) { this.held.clear(); this.edge.clear(); this.seats.forEach((s, i) => s.wear(keys, i ? second : first)); }

  /** once per rendered frame; edges stay latched until a simulation step used them */
  poll(dt: number) {
    const hit: [number, number][] = [], P = this.pads; P.clear(); this.strange = false; [...(navigator.getGamepads?.() ?? [])].forEach((p, i) => { if (!p?.connected) return; if (p.mapping === 'standard') P.set(p.index ?? i, p); else this.strange = true; });
    for (const n of this.prev.keys()) if (!P.has(n)) this.prev.delete(n);
    for (const [n, p] of P) {
      const q = this.prev.get(n) ?? { b: [], tilt: 0 }, b = p.buttons.map(down); b.forEach((v, i) => { if (v && !q.b[i]) hit.push([n, i]); }); q.b = b; this.prev.set(n, q);
      const x = p.axes[0] ?? 0, z = p.axes[1] ?? 0, m = Math.max(Math.abs(x), Math.abs(z)); if (m < BACK) q.tilt = 0; else if (m > PUSH && !q.tilt) { q.tilt = Math.abs(x) > Math.abs(z) ? (x < 0 ? 14 : 15) : z < 0 ? 12 : 13; hit.push([n, q.tilt]); }
    }
    const gone = this.deal(hit); for (const [n] of hit) for (const s of this.playing) if (s.pad === n) s.device = 'pad';
    this.seats.forEach((s, i) => { if (i < this.people) s.read(dt, this.held, this.edge, P.get(s.pad), i ? null : this.bot, this.ball(i)); }); this.edge.clear();
    const now = this.playing.map((s) => `${+s.kb}${s.pad}`).join() + P.size + this.strange; if (now !== this.told) { this.told = now; this.onSeats?.(gone); }
    for (const [n, i] of hit) { this.any = true; this.onKey?.(called(i), n); }
    return this.I;
  }
  /** everybody gets his device; returns who has just lost the one he was playing with */
  private deal(hit: readonly [number, number][]): Seat | null {
    const P = this.pads, [a, b] = this.seats, two = this.people === 2; let gone: Seat | null = null; for (const s of this.seats) if (s.pad >= 0 && !P.has(s.pad)) { if (s.device === 'pad') gone = s; s.pad = -1; if (s.kb) s.device = 'kb'; }
    if (!two) { a.kb = true; b.pad = b.was = -1; const n = hit.at(-1)?.[0] ?? (a.pad >= 0 ? a.pad : P.keys().next().value); if (n !== undefined && n !== a.pad) a.take(n, false); return gone; }
    if (!this.locked) { a.kb = this.layout === 'kb+pad' || (this.layout === 'auto' && P.size < 2); b.kb = false; if (a.kb) { a.pad = a.was = -1; const n = hit.at(-1)?.[0]; if (n !== undefined && n !== b.pad) b.take(n, true); } }
    const free = (n: number) => P.has(n) && a.pad !== n && b.pad !== n; for (const s of this.seats) if (!s.kb) {
      if (s.pad < 0) { const n = free(s.was) ? s.was : s.was < 0 || !this.locked ? [...P.keys()].find(free) : hit.find(([n]) => free(n))?.[0]; if (n !== undefined) s.take(n, true); } s.device = 'pad';
    }
    return gone;
  }
  /** a simulation step consumed the edges */
  used() { for (const s of this.seats) for (const k of BTNS) { s.I[k].pressed = false; s.I[k].released = false; } }
  /** the match goes on after a menu: see Seat.rest */
  rest() { for (const s of this.seats) s.rest(this.edge); this.edge.clear(); }
}
