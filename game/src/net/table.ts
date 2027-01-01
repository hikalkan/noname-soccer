// The card two players sit at: before the match who meets whom, during it why it stands still. It looks like the screen that has brought them together (rooms.ts, rooms.css) and takes keys, pad and mouse in the same way.
// It knows nothing of matches: show(sheet) as often as you like, only what is different is written, and the button that has the focus keeps it. show(null) and it is gone.
import './rooms.css';
import './table.css';
import type { Dev } from '../core/binds.ts';
import { art, attrs, button, h, item, put, reveal, step, type Item } from '../ui/menu.ts';

export interface Choice { key: string; text: string; /** the yellow one, it has the focus first */ main?: boolean; go(): void }
/** one of the two sides */
export interface Side { crest: string; club: string; tag: string; who: string; sub: string; state: string; ok: boolean }
export interface Sheet {
  /** another key is another card: it starts with a moment of calm */ key: string; title: string; lead: string; note?: string; sides?: readonly [Side, Side]; facts?: readonly (readonly [name: string, value: string])[];
  /** something is going on */ busy?: boolean; /** over the title screen, which steps aside for it */ alone?: boolean; buttons: readonly Choice[]; /** Esc, B: one step back, as on every other screen */ back(): void; /** the line of keys: walk, press, back */ help: readonly [string, string, string]; lang: string;
}
const WAY: Readonly<Record<string, readonly [x: number, y: number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [-1, 0], ArrowDown: [1, 0], Pad14: [-1, 0], Pad15: [1, 0], Pad12: [-1, 0], Pad13: [1, 0] };
/** the press that brought a card, or a second one in a hurry, must not choose anything on it, ms */
const CALM = 280;

export class Table {
  private root: HTMLElement; private sheet: Sheet | null = null; private hand: Dev = 'kb'; private since = 0; private until = 0; private cur: Item | null = null; private items = new Map<string, Item>(); private row: Item[] = []; private told = '';
  private title = h('h2', 'an'); private lead = h('p', 'rm-lead'); private note = h('p', 'rm-say'); private sides = h('div', 'tb-sides'); private facts = h('dl', 'tb-facts'); private pulse = h('div', 'rm-pulse', h('i'), h('i')); private buttons = h('div', 'rm-row tb-row'); private help = h('p', 'rm-help'); private body = h('div', 'rm-body', this.sides, this.facts, this.pulse); private box: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root; this.title.id = 'tb-title'; this.note.setAttribute('role', 'status'); for (const e of [this.pulse, this.help]) e.setAttribute('aria-hidden', 'true');
    const box = (this.box = h('div', 'rm tb off', h('section', 'rm-box', h('header', '', this.title, this.lead), this.body, this.note, this.buttons, h('footer', '', this.help)))); attrs(box, { role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'tb-title' }); box.dataset.nav = 'keys'; root.append(box);
    // capturing: before Controls. Letting go of Space would click the button that has the focus by then
    addEventListener('keydown', (e) => this.typed(e), true); addEventListener('keyup', (e) => { if (this.busy && e.code === 'Space') e.preventDefault(); }, true);
    box.addEventListener('pointerdown', (e) => e.stopPropagation()); box.addEventListener('mousedown', (e) => e.preventDefault()); /* the browser leaves the focus where it is */ box.addEventListener('pointermove', (e) => { if (e.movementX || e.movementY) this.nav('mouse'); });
    box.addEventListener('focusin', (e) => { const it = this.row.find((i) => i.el === e.target); if (it) this.cur = it; });      // a screen reader takes the focus along
  }
  get on() { return !!this.sheet; }
  /** it is there, or was only a moment ago: nothing else may take a key */
  get busy() { return this.on || performance.now() < this.until; }

  show(s: Sheet | null) {
    const was = this.sheet; this.sheet = s; if (!s) { if (!was) return; this.until = was.alone ? performance.now() + CALM : 0; /* in a match every key counts at once */ this.box.classList.add('off'); if (was.alone) this.root.classList.remove('rm-on'); (document.activeElement as HTMLElement | null)?.blur?.(); return; }
    const other = was?.key !== s.key; if (other) this.since = performance.now() + CALM; if (!was) this.box.classList.remove('off'); if (!!s.alone !== !!was?.alone) this.root.classList.toggle('rm-on', !!s.alone);
    this.write(s, other);
  }
  /** what Controls.onKey hears goes through here, true = it is not for anybody else. That is the pad: the keyboard is caught before Controls gets it */
  hear(code: string): boolean { if (code === 'Blur') return false; if (this.on) this.press(code, 'pad'); return this.busy; }

  // ------------------------------------------------------------------ keys
  private typed(e: KeyboardEvent) {
    if (!this.busy || e.ctrlKey || e.altKey || e.metaKey || /^(Control|Alt|Meta|OS)/.test(e.code)) return; e.stopPropagation(); if (/^F\d/.test(e.code) && e.code !== 'F3' && e.code !== 'F7') return; e.preventDefault(); if (!this.on || (e.repeat && !WAY[e.code])) return;
    this.press(e.code === 'Tab' ? (e.shiftKey ? 'ArrowLeft' : 'ArrowRight') : e.code, 'kb');
  }
  private press(code: string, dev: Dev) {
    this.nav('keys'); if (this.hand !== dev) { this.hand = dev; this.tell(); } const way = WAY[code], { row, cur } = this; if (way) { const to = cur && step([row], cur, ...way); if (to) this.go(to); return; } if (performance.now() < this.since) return;
    if (code === 'F3') this.sheet!.buttons.find((b) => b.key === 'settings')?.go(); else if (code === 'Escape' || code === 'Pad1') this.sheet!.back(); else if (/^(Enter|NumpadEnter|Space)$/.test(code)) cur?.go(dev);
  }
  private go(to: Item) { this.cur = to; if (document.activeElement !== to.el) to.el.focus({ preventScroll: true }); }
  private nav(how: 'keys' | 'mouse') { const { dataset } = this.box; if (dataset.nav !== how) dataset.nav = how; }

  // ------------------------------------------------------------------ what it looks like
  private write(s: Sheet, other: boolean) {
    const { items } = this; this.box.lang = s.lang; if (this.box.dataset.page !== s.key) this.box.dataset.page = s.key; put(this.title, s.title); put(this.lead, s.lead); put(this.note, s.note ?? ''); this.pulse.hidden = !s.busy; this.sides.hidden = !s.sides; this.facts.hidden = !s.facts; this.body.hidden = !s.busy && !s.sides && !s.facts;
    const said = JSON.stringify([s.sides, s.facts]); if (said !== this.told) {
      this.told = said; this.sides.replaceChildren(...(s.sides ?? []).map((x, i) => h('div', `tb-side${i ? ' two' : ''}${x.ok ? ' ok' : ''}`, art('tb-crest', x.crest), h('div', '', h('small', '', h('i', 'an', x.tag), x.who), h('b', 'an', x.club), h('span', '', x.sub), h('em', '', x.state)))));
      this.facts.replaceChildren(...(s.facts ?? []).map(([name, value]) => h('div', '', h('dt', '', name), h('dd', '', value))));
    }
    const keys = s.buttons.map((b) => b.key), row = s.buttons.map((b) => { let it = items.get(b.key); if (!it) { const e = button('', b.key); it = item(e, 'press', () => this.sheet?.buttons.find((x) => x.key === b.key)?.go()); const mine = it; e.onclick = () => { if (!this.on || performance.now() < this.since) return; this.nav('mouse'); this.cur = mine; mine.go(this.hand); }; items.set(b.key, it); } put(it.el, b.text); it.el.className = b.main ? 'rm-main an' : 'rm-side'; return it; });
    if (keys.join() !== this.row.map((i) => i.el.dataset.k).join()) this.buttons.replaceChildren(...row.map((i) => i.el)); this.row = row; if (other) this.body.scrollTop = 0;
    if (other || !this.cur || !row.includes(this.cur)) this.cur = row[Math.max(0, s.buttons.findIndex((b) => b.main))] ?? null; if (this.cur) { this.go(this.cur); if (this.body.contains(this.cur.el)) reveal(this.body, this.cur.el); } this.tell();
  }
  /** the line of keys */
  private tell() { const s = this.sheet; if (!s) return; const pad = this.hand === 'pad', [walk, press, back] = s.help, L = [['← →', walk], [pad ? 'A' : 'Enter', press], [pad ? 'B' : 'Esc', back]], t = JSON.stringify(L); if (this.help.dataset.t === t) return; this.help.dataset.t = t; this.help.replaceChildren(...L.map(([k, does]) => h('span', '', h('kbd', /^[AB]$/.test(k) ? 'round' : '', k), does))); }
}
