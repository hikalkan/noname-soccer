// The rows of the settings screen (settings.ts): a switch, a few choices side by side, a level to slide, a button. Each has a drawing, a name, one sentence and the thing itself, and is an Item of menu.ts.
// A row knows nothing of what it sets. It asks its Spec how things stand whenever refresh() is called, and whoever moves it goes through the Host, which decides whether that is possible right now.
import { keyName } from './keycaps.ts';
import { art, attrs, button, h, put, type Item } from './menu.ts';
import { icon, type Icon } from './icons.ts';

export interface Spec<T> {
  key: string; icon: Icon; /** the key that does the same without the screen, a KeyboardEvent.code */ short?: string; /** asked every time: the language may be another one */ text(): { name: string; note: string }; get(): T; set(v: T): void;
  /** it cannot be changed now, the sentence says why */ stuck?(): boolean; /** it can, but another setting keeps it from being noticed */ idle?(): boolean; /** it is not there */ gone?(): boolean;
}
export interface Host {
  /** somebody has moved a row, `e` = with the mouse. `f` does it, unless the row is stuck */ change(row: Knob, f: () => void, e?: Event): void;
}
export interface Knob extends Item { readonly key: string; readonly stuck: boolean; /** what is chosen, in words */ readonly value: string; /** everything is written anew, as far as it is different */ refresh(): void }

/** what all rows have in common */
class Frame {
  readonly e: HTMLElement; readonly name = h('span'); readonly note = h('p', 'pf-note'); private cap = h('kbd'); private spec: Spec<unknown>;
  constructor(spec: Spec<unknown>, kind: string, control: HTMLElement) {
    this.spec = spec; this.name.id = `pf-${spec.key}`; this.note.id = `pf-${spec.key}-note`; this.cap.hidden = !spec.short; this.cap.setAttribute('aria-hidden', 'true');
    this.e = h('div', `pf-row ${kind}`, art('pf-ic', icon(spec.icon)), h('div', 'pf-words', h('div', 'pf-name', this.name, this.cap), this.note), h('div', 'pf-ctl', control)); this.e.dataset.row = spec.key;
  }
  get stuck() { return !!this.spec.stuck?.(); }
  /** `el` = what has the focus: a screen reader reads the row with it */
  refresh(el: HTMLElement) {
    const { spec } = this, { name, note } = spec.text(); this.e.hidden = !!spec.gone?.(); put(this.name, name); put(this.note, note); if (spec.short) put(this.cap, keyName('kb', spec.short));
    this.e.classList.toggle('stuck', this.stuck); this.e.classList.toggle('idle', !!spec.idle?.()); attrs(el, { 'aria-disabled': this.stuck || null, 'aria-describedby': this.note.id });
  }
}

/** on or off. ← is off, → is on, Enter and a click anywhere on the row turn it over */
export class Flip implements Knob {
  readonly box: HTMLElement; readonly el: HTMLElement; readonly help = 'row'; readonly key: string; private spec: Spec<boolean>; private host: Host; private frame: Frame; private word = h('b'); private words: () => readonly [on: string, off: string];
  constructor(spec: Spec<boolean>, host: Host, words: () => readonly [on: string, off: string]) {
    this.spec = spec; this.host = host; this.words = words; this.key = spec.key; this.el = button('pf-flip', spec.key, this.word, h('i', 'pf-track')); this.el.setAttribute('role', 'switch'); this.frame = new Frame(spec, 'flip', this.el); this.box = this.frame.e; this.el.setAttribute('aria-labelledby', this.frame.name.id);
    this.box.onclick = (e) => this.go(e);
  }
  get stuck() { return this.frame.stuck; } get value() { return this.words()[this.spec.get() ? 0 : 1]; }
  go(e?: unknown) { this.host.change(this, () => this.spec.set(!this.spec.get()), typeof e === 'object' ? (e as Event) : undefined); }
  turn(by: 1 | -1) { if (this.stuck || this.spec.get() !== by > 0) this.host.change(this, () => this.spec.set(by > 0)); }
  refresh() { this.frame.refresh(this.el); put(this.word, this.value); attrs(this.el, { 'aria-checked': this.spec.get() }); }
}

export interface Choices<T> extends Spec<T> { values: readonly T[]; of(v: T): string; /** a drawing for each */ faces?: readonly Icon[] }
/** one of a few. ← and → stop at the ends, Enter goes round */
export class Pick<T extends string | number> implements Knob {
  readonly box: HTMLElement; readonly help = 'row'; readonly key: string; private spec: Choices<T>; private host: Host; private frame: Frame; private opts: { v: T; e: HTMLButtonElement; text: HTMLElement }[];
  constructor(spec: Choices<T>, host: Host) {
    this.spec = spec; this.host = host; this.key = spec.key; this.opts = spec.values.map((v, i) => { const text = h('span'), e = button('pf-opt', String(v), ...(spec.faces ? [art('pf-face', icon(spec.faces[i]))] : []), text); e.setAttribute('role', 'radio'); e.onclick = (x) => this.pick(v, x); return { v, e, text }; });
    const group = h('div', spec.faces ? 'pf-opts tall' : 'pf-opts', ...this.opts.map((o) => o.e)); this.frame = new Frame(spec, 'pick', group); this.box = this.frame.e; attrs(group, { role: 'radiogroup', 'aria-labelledby': this.frame.name.id });
  }
  private get at() { return Math.max(0, this.spec.values.indexOf(this.spec.get())); }
  get el(): HTMLElement { return this.opts[this.at].e; } get stuck() { return this.frame.stuck; } get value() { return this.spec.of(this.spec.values[this.at]); }
  private pick(v: T, e?: Event) { this.host.change(this, () => { if (v !== this.spec.get()) this.spec.set(v); }, e); }
  go() { const V = this.spec.values; this.pick(V[(this.at + 1) % V.length]); }
  turn(by: 1 | -1) { const v = this.spec.values[this.at + by]; if (this.stuck || v !== undefined) this.pick(v ?? this.spec.get()); }
  refresh() { this.frame.refresh(this.el); const now = this.spec.get(); for (const { v, e, text } of this.opts) { const on = v === now; put(text, this.spec.of(v)); e.classList.toggle('on', on); attrs(e, { 'aria-checked': on }); e.tabIndex = e === this.el ? 0 : -1; } }
}

/** steps from silent to full */
const STEPS = 20;
export interface Loudness extends Spec<number> { percent(n: number): string }
/** 0 to 1 in steps of five in a hundred: keys, a click, or dragged with the mouse or a finger */
export class Level implements Knob {
  readonly box: HTMLElement; readonly el: HTMLElement; readonly help = 'row'; readonly key: string; private spec: Loudness; private host: Host; private frame: Frame; private rail = h('span', 'pf-rail', h('i'), h('b')); private num = h('span', 'pf-num'); private held = false;
  constructor(spec: Loudness, host: Host) {
    this.spec = spec; this.host = host; this.key = spec.key; this.el = h('div', 'pf-level', this.rail, this.num); this.el.dataset.k = spec.key; this.el.tabIndex = 0; this.frame = new Frame(spec, 'level', this.el); this.box = this.frame.e; attrs(this.el, { role: 'slider', tabindex: 0, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-labelledby': this.frame.name.id });
    this.el.addEventListener('pointerdown', (e) => { if (e.button) return; this.held = true; this.el.setPointerCapture?.(e.pointerId); this.slide(e, true); }); this.el.addEventListener('pointermove', (e) => { if (this.held) this.slide(e); }); for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.el.addEventListener(end, () => { this.held = false; });
  }
  get stuck() { return this.frame.stuck; } get value() { return this.spec.percent(Math.round(this.spec.get() * 100)); }
  private slide(e: PointerEvent, first = false) { const r = this.rail.getBoundingClientRect(); this.put((e.clientX - r.left) / (r.width || 1), e, first); }
  /** To the nearest step. `anyway` = the row has been touched, even if nothing changes */
  put(x: number, e?: Event, anyway = false) { const v = Math.round(Math.min(1, Math.max(0, x)) * STEPS) / STEPS, other = v !== this.spec.get(); if (other || anyway) this.host.change(this, () => { if (other) this.spec.set(v); }, e); }
  go() { /* there is nothing to press here */ }
  /** a level somebody has stored between two steps goes to the next one */
  turn(by: 1 | -1) { const s = this.spec.get() * STEPS; this.put((by > 0 ? Math.floor(s + 1e-6) + 1 : Math.ceil(s - 1e-6) - 1) / STEPS); }
  refresh() { this.frame.refresh(this.el); const v = this.spec.get(); this.el.style.setProperty('--v', String(v)); put(this.num, this.value); attrs(this.el, { 'aria-valuenow': Math.round(v * 100), 'aria-valuetext': this.value }); }
}

/** something to do instead of something to set */
export class Act implements Knob {
  readonly box: HTMLElement; readonly el: HTMLElement; readonly help = 'press'; readonly key: string; readonly stuck = false; readonly value = ''; private spec: Spec<string>; private frame: Frame;
  /** `get` = the word on the button, `set` is called when it is pressed */
  constructor(spec: Spec<string>, host: Host) { this.spec = spec; this.key = spec.key; this.el = button('pf-act an', spec.key); this.frame = new Frame(spec, 'act', this.el); this.box = this.frame.e; this.go = () => host.change(this, () => spec.set(spec.get())); this.el.onclick = (e) => host.change(this, () => spec.set(spec.get()), e); }
  readonly go: () => void;
  refresh() { this.frame.refresh(this.el); put(this.el, this.spec.get()); }
}
