// What the pages of the match analysis share: how a page is asked for things (analysis.ts turns the pages and hears the keys), the match it is about, and the small tools they are all built with.
import { lang } from '../core/lang.ts';
import type { Ledger } from '../game/ledger.ts';
import type { Sim } from '../game/sim.ts';
import type { Territory } from '../game/territory.ts';
import type { Team } from '../player/kit.ts';

/** what a page is about. colors = one for each club that can be read at night; pads = somebody has one, so its buttons are shown as well */
export interface Scene { S: Sim; teams: readonly [Team, Team]; colors: [string, string]; book: Ledger; field: Territory; pads: boolean }
export interface Page {
  /** everything between the tabs and the bottom of the screen */ readonly parts: HTMLElement[]; /** its list: it has the keyboard while the page is up */ readonly list: HTMLElement;
  /** all of it anew, for the room there is: once it has been put up, not before, and when the window has changed */ draw(): void;
  /** up and down */ walk(d: number): void; /** left and right */ across(d: number): void; /** to the first or the last one */ end(last: boolean): void; /** F and X: what is shown of it */ sift(): void;
}

export const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Node[]): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.append(...kids); return e; };
/** a piece of text */
export const t = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text: string) => { const e = h(tag, cls); e.textContent = text; return e; };
/** a key, and the button of a pad that does the same if there is one */
export const caps = (key: string, pad: string, pads: boolean) => [t('kbd', '', key), ...(pads ? [t('kbd', 'round', pad)] : [])];
export const num = (v: number, digits = 0) => v.toLocaleString(lang() === 'tr' ? 'tr-TR' : 'en-GB', { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** a length in a style sheet */
export const pct = (v: number) => (v * 100).toFixed(2) + '%';
/** a share as it is read, rounded like the one in the panel of the match */
export const share = (v: number) => { const n = Math.round(v * 100); return lang() === 'tr' ? `%${n}` : `${n}%`; };
/** a button that leaves the keyboard where it is */
export const press = (cls: string, act: () => void, ...kids: Node[]) => { const b = h('button', cls, ...kids); b.type = 'button'; b.tabIndex = -1; b.onclick = act; return b; };
/** a line of a list that can be selected. `said` = what is read out */
export const row = (id: string, on: boolean, said: string, act: () => void, ...kids: Node[]) => { const e = h('div', on ? 'row on' : 'row', ...kids); e.id = id; e.setAttribute('role', 'option'); e.setAttribute('aria-selected', String(on)); e.setAttribute('aria-label', said); e.onclick = act; return e; };
/** a list the keyboard can be in, filled with `row` */
export const listbox = (cls: string, name: string) => { const e = h('div', cls); e.tabIndex = 0; e.setAttribute('role', 'listbox'); e.setAttribute('aria-label', name); return e; };
