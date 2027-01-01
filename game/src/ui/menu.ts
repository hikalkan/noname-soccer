// What the screens of the menu are made of, without knowing what they are about. A screen is a list of rows of Items (lobby.ts). ↑ ↓ go from row to row, ← → change an Item that can `turn` and otherwise go on to its neighbour, Enter, A and a click `go`.
// Nothing here is ever built twice: a change only touches the words and marks that are different, so focus, transitions and screen readers stay where they are.
import type { Dev } from '../core/binds.ts';
import { icon, type Icon } from './icons.ts';

export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.append(...kids); return e; };
export const button = (cls: string, key: string, ...kids: (Node | string)[]) => { const b = h('button', cls, ...kids); b.type = 'button'; b.dataset.k = key; return b; };
/** for our own drawings only, icons and crests. Words go through put() or append() */
export const art = (cls: string, svg: string) => { const e = h('span', cls); e.innerHTML = svg; return e; };
/** another icon, if it is another one */
export const draw = (e: HTMLElement, name: Icon) => { if (e.dataset.i !== name) { e.dataset.i = name; e.innerHTML = icon(name); } };
export const put = (e: Element, text: string) => { if (e.textContent !== text) e.textContent = text; };
/** null = without it */
export const attrs = (e: Element, o: Readonly<Record<string, string | number | boolean | null>>) => { for (const [k, v] of Object.entries(o)) if (v === null) e.removeAttribute(k); else if (e.getAttribute(k) !== String(v)) e.setAttribute(k, String(v)); };
/** somebody has asked for less movement on the screen */
export const still = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Scrolls `page` as far as it takes to see all of `e` and the ring around it, and nothing but that page: scrollIntoView() pushes the whole picture aside, stadium and all, when `e` is still sliding in from the edge, and leaves it there */
export const reveal = (page: HTMLElement, e: HTMLElement) => { const p = page.getBoundingClientRect(), r = e.getBoundingClientRect(), air = r.height / 5, up = r.top - air - p.top, down = r.bottom + air - p.bottom; if (up < 0) page.scrollTop += up; else if (down > 0) page.scrollTop += Math.min(up, down); };

/** what the line of keys has to explain while the focus is here */
export type Help = 'start' | 'club' | 'press' | 'row';
export interface Item {
  /** all of it */ readonly box: HTMLElement; /** the part that has the focus */ readonly el: HTMLElement; readonly help: Help;
  /** Enter, A or a click; `dev` = the hand it came from */ go(dev: Dev): void; /** ← and → */ turn?(by: 1 | -1): void;
}
export type Rows = readonly (readonly Item[])[];
export const item = (el: HTMLElement, help: Help, go: Item['go'], turn?: Item['turn']): Item => ({ box: el, el, help, go, turn });
export const has = (R: Rows, it: Item) => R.some((r) => r.includes(it));
/** Where a step leads from here, null = nowhere. Up and down it is the item that is nearest on the screen */
export function step(R: Rows, from: Item, x: number, y: number): Item | null {
  const at = R.findIndex((r) => r.includes(from)), row = R[at + y]; if (at < 0 || !row?.length) return null; if (!y) return row[row.indexOf(from) + x] ?? null;
  const mid = (i: Item) => { const b = i.box.getBoundingClientRect(); return b.left + b.width / 2; }, m = mid(from), far = row.map((i) => Math.abs(mid(i) - m)); return row[far.indexOf(Math.min(...far))];
}

/** a flat button of two lines: what it is about, and what is chosen at the moment */
export class Cell {
  readonly e: HTMLButtonElement; private name = h('small'); private value = h('b');
  constructor(key: string, ic: Icon) { this.e = button('lb-cell', key, art('lb-ic', icon(ic)), h('span', 'lb-two', this.name, this.value)); }
  say(name: string, value: string) { put(this.name, name); put(this.value, value); }
}

export interface Line<T> {
  key: string; /** an icon before the name, or something of your own */ head: Icon | HTMLElement; values: readonly T[]; /** a drawing for each value */ faces?: Readonly<Record<string, Icon>>;
  /** a value has been chosen, `e` = with the mouse. Show it with mark() */ pick(v: T, e?: MouseEvent): void; /** Enter: it is good like that */ done(): void;
}
/** One line of a settings page: all its choices side by side, one of them is on. ← and → change it at once */
export class Choice<T extends string | number = string | number> implements Item {
  readonly box: HTMLElement; readonly help = 'row'; private line: Line<T>; private now: T | undefined;
  private name = h('span', 'lb-what'); private opts = new Map<T, { e: HTMLButtonElement; text: HTMLElement }>();
  constructor(line: Line<T>) {
    const { key, head, values, faces } = line, group = h('div', faces ? 'lb-opts tall' : 'lb-opts'); this.line = line; this.name.id = `lb-${key}`;
    for (const v of values) { const text = h('span'), e = button('lb-opt', String(v), ...(faces ? [art('lb-ic', icon(faces[v]))] : []), text); e.setAttribute('role', 'radio'); e.onclick = (x) => line.pick(v, x); this.opts.set(v, { e, text }); group.append(e); }
    attrs(group, { role: 'radiogroup', 'aria-labelledby': this.name.id }); this.box = h('div', 'lb-line', h('div', 'lb-title', typeof head === 'string' ? art('lb-ic', icon(head)) : head, this.name), group); this.box.dataset.row = key;
  }
  /** the choice that is on. The address may ask for something that is not on offer: then the first one */
  get el(): HTMLElement { return (this.opts.get(this.now as T) ?? [...this.opts.values()][0]).e; }
  label(name: string, of: (v: T) => string) { put(this.name, name); for (const [v, { text }] of this.opts) put(text, of(v)); }
  mark(now: T) { this.now = now; for (const [v, { e }] of this.opts) { const on = v === now; e.classList.toggle('on', on); attrs(e, { 'aria-checked': on }); e.tabIndex = e === this.el ? 0 : -1; } }
  go() { this.line.done(); }
  turn(by: 1 | -1) { const { values: V } = this.line, n = V.length, i = V.indexOf(this.now as T); this.line.pick(V[((i < 0 && by < 0 ? 0 : i) + by + n) % n]); }
}
