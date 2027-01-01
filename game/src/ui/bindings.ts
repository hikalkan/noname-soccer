// The key editor: a dialog over the stadium in which the player puts the actions of the match on other keys. binds.ts decides what is possible and remembers it, this file shows it and listens. The keyboard and the pads have a page each, the third one (layout.ts) is about whole layouts, the stick, and whose pad it is.
//   open() / close() / on, `closed` is called afterwards. While it is open, and a moment longer, nothing that is pressed reaches the game: hear() takes what Controls has heard, the keyboard is caught before Controls gets it.
// Everything is written with textContent: names of keys come from outside.
import './bindings.css';
import { acts, slots, type Binds, type Dev, type Key, type Slot, type Why } from '../core/binds.ts';
import { button, type Act, type From } from '../core/input.ts';
import { lang, onLang, type Lang } from '../core/lang.ts';
import { PARTS, WHEN, type Part } from '../core/parts.ts';
import { keyName, keyNames, learn, prompt } from './keycaps.ts';
import { LayoutPage, type Hands } from './layout.ts';

/** after closing the press that did it, or a second one in a hurry, must not start a match, ms */
const CALM = 250;
type Page = Dev | 'plan'; const PAGES: readonly Page[] = ['kb', 'pad', 'plan'];
type Guard = 'tackle' | 'slide' | 'change' | 'sprint';
interface Words {
  title: string; dev: Record<Page, string>; head: [string, string, string]; /** what a man can always do */ always: string; /** with the ball; `short` in messages */ ball: Record<Slot, string>; short: Record<Slot, string>; /** without it */ guard: Record<Guard, string>;
  tap: string; hold: string; /** how a shot and a sprint are pressed, and when a pass is let through */ sweet: string; held: string; comes: string; way: string; stick: string; cross: string; now: string; reset: Record<Dev, string>; /** the pad of the second person */ resetTwo: string; done: string; /** keys that stay where they are */ fixed: string; pause: string; camera: string; sound: string; music: string;
  pick: Record<Dev, string>; /** whose pad it is, as soon as the two are not the same */ whose: { first: string; second: string; same: string }; none: string; strange: string; ask: Record<Dev, (a: string) => string>; other: Record<Dev, string>; set: (a: string, k: string) => string; same: (a: string, k: string) => string; /** the through ball is the pass again, held */ longer: (a: string, k: string) => string; /** what a pass is that is held, if not a through ball */ hard: string; swap: (b: string, old: string) => string; spare: (b: string) => string;
  kept: string; back: Record<Dev, string>; backTwo: string; already: string; lost: string; no: Record<Exclude<Why, ''>, (k: string) => string>; again: string;
}
const SAY: Record<Lang, Words> = {
  tr: {
    title: 'TUŞLAR', dev: { kb: 'KLAVYE', pad: 'KUMANDA', plan: 'DÜZEN' }, head: ['Hücum', 'Savunma', 'Tuş'], always: 'Her zaman',
    ball: { pass: 'Pas', through: 'Ara pası', shoot: 'Şut', lob: 'Orta, aşırtma', change: 'Çalım', sprint: 'Depar', dummy: 'Arkaya bırak' }, short: { pass: 'Pas', through: 'Ara pası', shoot: 'Şut', lob: 'Orta', change: 'Çalım', sprint: 'Depar', dummy: 'Arkaya bırak' }, guard: { tackle: 'Bas, omuz at', slide: 'Kayarak müdahale', change: 'Oyuncu değiştir', sprint: 'Depar' },
    tap: 'kısa bas', hold: 'uzun bas', sweet: 'basılı tut, yeşilde bırak', held: 'basılı tut', comes: 'pas gelirken bas', way: 'Koş, nişan al', stick: 'Sol çubuk', cross: 'yön tuşları', now: 'TUŞA BAS', reset: { kb: 'KLAVYEYİ SIFIRLA', pad: 'KUMANDAYI SIFIRLA' }, resetTwo: 'P2 KUMANDASINI SIFIRLA', done: 'BİTTİ', fixed: 'Sabit tuşlar:', pause: 'duraklat', camera: 'kamera', sound: 'ses', music: 'menü müziği',
    pick: { kb: 'Değiştirmek istediğin satırı seç.', pad: 'Değiştirmek istediğin satırı seç. İki kumanda da bu düzeni kullanır.' }, whose: { first: ' Bu tuşlar P1 için, P2 kendi düzenini kullanıyor.', second: ' Bu tuşlar P2 için.', same: ' P2 şimdi P1 düzeninde, burada tuş değiştirirsen kendi düzeni olur.' }, none: 'Kumanda bağlı değil. Bağla ve bir tuşuna bas.', strange: 'Takılı kumandanın tuş düzeni tanınmıyor. Başka bir kumanda dene.',
    ask: { kb: (a) => `${a} için yeni tuşa bas. Vazgeçmek için Esc.`, pad: (a) => `${a} için kumandanın yeni tuşuna bas. Vazgeçmek için START ya da Esc.` }, other: { kb: 'Klavyeden bir tuşa bas. Vazgeçmek için B.', pad: 'Kumandadan bir tuşa bas. Vazgeçmek için Esc.' },
    set: (a, k) => `${a} artık ${k}.`, same: (a, k) => `${a} zaten ${k}.`, longer: (a, k) => `${a} artık ${k}, uzun basınca.`, hard: 'sert pas', swap: (b, old) => ` ${b} için ${old} kullanılacak.`, spare: (b) => ` Bu tuş ${b} için çalışmayacak.`,
    kept: 'Değişiklik yapılmadı.', back: { kb: 'Klavye ilk ayarlarına döndü.', pad: 'Kumanda ilk ayarlarına döndü.' }, backTwo: 'P2 yeniden P1 ile aynı düzende.', already: 'Zaten ilk ayarlarda.', lost: ' Tarayıcı kaydetmeye izin vermiyor, sayfa kapanınca silinir.',
    no: { steer: (k) => `${k} yön için ayrılmış.`, pause: (k) => `${k} duraklatma için ayrılmış.`, camera: (k) => `${k} kamera için ayrılmış.`, sound: (k) => `${k} ses için ayrılmış.`, music: (k) => `${k} menü müziği için ayrılmış.`, confirm: (k) => `${k} onay için ayrılmış.`, system: (k) => `${k} tarayıcı ve oyun kısayolları için ayrılmış.`, other: (k) => `${k} kullanılamaz.` }, again: ' Başka bir tuşa bas.',
  },
  en: {
    title: 'CONTROLS', dev: { kb: 'KEYBOARD', pad: 'GAMEPAD', plan: 'LAYOUT' }, head: ['Attack', 'Defence', 'Key'], always: 'Always',
    ball: { pass: 'Pass', through: 'Through ball', shoot: 'Shoot', lob: 'Cross, chip', change: 'Trick', sprint: 'Sprint', dummy: 'Dummy' }, short: { pass: 'Pass', through: 'Through ball', shoot: 'Shoot', lob: 'Cross', change: 'Trick', sprint: 'Sprint', dummy: 'Dummy' }, guard: { tackle: 'Press, shoulder', slide: 'Slide tackle', change: 'Switch player', sprint: 'Sprint' },
    tap: 'tap', hold: 'hold', sweet: 'hold, let go in the green', held: 'keep it down', comes: 'as a pass arrives', way: 'Run, aim', stick: 'Left stick', cross: 'D-pad', now: 'PRESS A KEY', reset: { kb: 'RESET KEYBOARD', pad: 'RESET GAMEPAD' }, resetTwo: 'RESET P2 GAMEPAD', done: 'DONE', fixed: 'Fixed keys:', pause: 'pause', camera: 'camera', sound: 'sound', music: 'menu music',
    pick: { kb: 'Choose the row you want to change.', pad: 'Choose the row you want to change. Both gamepads use this layout.' }, whose: { first: ' These buttons are for P1, P2 has a separate layout.', second: ' These buttons are for P2.', same: ' P2 uses the layout of P1 now. Change a button here to make a separate one.' }, none: 'No gamepad connected. Plug one in and press a button on it.', strange: 'The layout of this gamepad is unknown. Try another one.',
    ask: { kb: (a) => `Press the new key for ${a}. Esc to cancel.`, pad: (a) => `Press the new gamepad button for ${a}. START or Esc to cancel.` }, other: { kb: 'Press a key on the keyboard. B to cancel.', pad: 'Press a button on the gamepad. Esc to cancel.' },
    set: (a, k) => `${a} is now ${k}.`, same: (a, k) => `${a} is already ${k}.`, longer: (a, k) => `${a} is now ${k}, held.`, hard: 'hard pass', swap: (b, old) => ` ${b} moves to ${old}.`, spare: (b) => ` This key no longer works for ${b}.`,
    kept: 'Nothing changed.', back: { kb: 'Keyboard is back to its defaults.', pad: 'Gamepad is back to its defaults.' }, backTwo: 'P2 has the layout of P1 again.', already: 'Already set to defaults.', lost: ' The browser does not allow saving, this lasts until the page is closed.',
    no: { steer: (k) => `${k} is reserved for directions.`, pause: (k) => `${k} is reserved for pause.`, camera: (k) => `${k} is reserved for the camera.`, sound: (k) => `${k} is reserved for sound.`, music: (k) => `${k} is reserved for menu music.`, confirm: (k) => `${k} is reserved for confirming.`, system: (k) => `${k} is reserved for browser and game shortcuts.`, other: (k) => `${k} cannot be used.` }, again: ' Press another one.',
  },
};

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); e.className = cls; e.append(...kids); return e; };
const push = (cls: string, f: () => void) => { const b = h('button', cls); b.type = 'button'; b.onclick = f; return b; };
/** a key as it looks: pad buttons are round, the ones at its shoulders are not */
const shape = (dev: Dev, key: Key) => (dev === 'kb' ? 'cap' : +key < 4 ? 'cap round' : 'cap edge');
interface Row { e: HTMLButtonElement; cap: HTMLElement; more: HTMLElement; /** what it does, for those who listen to the page */ deed: string; /** what comes of it when it is held, if that can be chosen */ long?: HTMLElement }
/** what a row is about: both meanings of a key, or one half of it */
type Line = Slot | Part;

export class Bindings {
  /** it is on the screen */ on = false; /** called when it has been closed */ closed?: () => void;
  private binds: Binds; private can: () => boolean; private hands: Hands | null; private root: HTMLElement; private box: HTMLElement; private T: Words = SAY.tr;
  private page: Page = 'kb'; /** the device it is about, on the third page as well, and whose pad it is */ private dev: Dev = 'kb'; private who = 0; /** the action that waits for its new key */ private want: Line | null = null; /** what has just changed */ private news: (Line | null)[] = []; private until = 0; private pads = 0; private strange = false; /** the button that had the focus before, if somebody walks through the page with Tab */ private from: HTMLElement | null = null;
  private title = h('h2', 'an'); private tabs: Record<Page, HTMLButtonElement>; private list = h('div', 'list'); private rows = new Map<Line, Row>(); /** attack and defence beside each other */ private halves: HTMLElement[][] = []; private plan: LayoutPage | null = null; private fixed = h('p', 'fixed'); private note = h('p', 'note'); private back = push('ghost', () => this.reset()); private done = push('main', () => this.close());
  /** the button that opens it. The title screen gives it its place and its looks */ readonly launch: HTMLButtonElement;

  /** `can` = may it be opened right now? `hands` = who holds which pad: without it everything is about the first person, until somebody turns to the other one */
  constructor(root: HTMLElement, binds: Binds, can: () => boolean, hands: Hands | null = null) {
    this.root = root; this.binds = binds; this.can = can; this.hands = hands; const tab = (p: Page) => push('tab an', () => this.turn(p)); this.tabs = { kb: tab('kb'), pad: tab('pad'), plan: tab('plan') };
    for (const t of Object.values(this.tabs)) t.setAttribute('role', 'tab'); const tabs = h('div', 'tabs', h('kbd', 'cap edge lb', 'LB'), this.tabs.kb, this.tabs.pad, this.tabs.plan, h('kbd', 'cap edge lb', 'RB')); tabs.setAttribute('role', 'tablist');
    this.title.id = 'bd-title'; this.list.id = 'bd-list'; this.list.setAttribute('role', 'tabpanel'); this.note.setAttribute('role', 'status'); const card = h('section', 'card', h('header', '', this.title, tabs), this.list, this.fixed, this.note, h('footer', '', this.back, this.done)); card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', 'bd-title');
    this.box = h('div', 'bd off', card); this.launch = push('bd-go', () => { this.launch.blur(); this.open(); }); root.append(this.launch, this.box); this.label(); onLang(() => this.label());
    // whatever is under it does not hear of a click
    this.box.addEventListener('pointerdown', (e) => e.stopPropagation()); this.box.addEventListener('click', (e) => { const t = e.target as Element; if (this.want) { if (!t.closest('.row')) this.keep(); } else if (t === this.box) this.close(); }, true);      // before the row that was hit draws itself anew
    this.launch.addEventListener('keydown', (e) => { if (e.code !== 'Enter' && e.code !== 'Space') return; e.preventDefault(); e.stopPropagation(); if (!e.repeat && this.open('kb')) this.from = this.launch; });
    addEventListener('keydown', (e) => this.typed(e), true); addEventListener('keyup', (e) => { if (this.busy && e.code === 'Space') e.preventDefault(); this.plan?.key(e.code, false); }, true);      // capturing: before anybody else. Letting go of Space would click the button that has the focus by then
  }

  /** false when it is not the time for it. `who` = the person whose pad it is about */
  open(dev: Dev = this.dev, who = 0): boolean {
    if (this.on) return true; if (!this.can()) return false; this.on = true; this.page = this.dev = dev; this.who = who; this.want = null; this.from = null; this.label(); this.build(); this.intro();
    this.box.classList.remove('off'); this.root.classList.add('bd-on'); this.focus(this.lines()[1][0]); return true;
  }
  close() {
    if (!this.on) return; this.on = false; this.want = null; this.plan?.show(false); this.until = performance.now() + CALM; this.box.classList.add('off'); this.root.classList.remove('bd-on');
    if (this.from) this.from.focus({ preventScroll: true }); else (document.activeElement as HTMLElement | null)?.blur?.(); this.closed?.();
  }
  /** open, or closed only a moment ago: no match may start now */
  get busy() { return this.on || performance.now() < this.until; }
  /** how many pads there are, `strange` = one the browser does not know the buttons of */
  plugged(pads: number, strange: boolean) { const same = pads === this.pads && strange === this.strange; this.pads = pads; this.strange = strange; this.label(); if (same || !this.on || this.page !== 'pad') return; if (this.want) this.wish(this.want); else this.intro(); }

  /** Everything Controls hears goes through here first; true = it is not for the game. F2 on the keyboard and SELECT on a pad open the editor, that one with the buttons of whoever has pressed it */
  hear(code: string, from: From): boolean {
    if (code === 'Blur') { if (this.want) this.keep(); this.plan?.rest(); return false; }
    if (!this.on) return this.busy || ((from === 'kb' ? code === 'F2' : code === 'Pad8') && this.open(from === 'kb' ? 'kb' : 'pad', from === 'kb' ? 0 : (this.hands?.seatOf(from) ?? 0)));
    if (from !== 'kb') this.pushed(button(code)); return true;
  }
  private pushed(n: number) {
    if (this.plan?.trying) { if (n === 9) this.plan.test(false); return; }
    if (this.want) { if (n === 9 || (n === 1 && this.dev === 'kb')) this.keep(); else if (this.dev === 'pad') this.take(String(n)); else this.say(this.T.other.kb, true); return; }
    if (n === 12 || n === 13) this.step(n === 12 ? -1 : 1); else if (n === 14 || n === 15) this.side(n === 14 ? -1 : 1); else if (n === 4 || n === 5) this.turn(PAGES[PAGES.indexOf(this.page) + (n === 4 ? -1 : 1)] ?? this.page); else if (n === 0) this.press(); else if (n === 1 || n === 8 || n === 9) this.close();
  }
  private typed(e: KeyboardEvent) {
    if (!this.busy) return; const modifier = /^(Control|Alt|Meta|OS)/.test(e.code), foreign = /^F\d/.test(e.code) && e.code !== 'F2'; if ((e.ctrlKey || e.altKey || e.metaKey) && !modifier) return;      // a shortcut of the browser, Controls leaves those alone as well
    e.stopPropagation(); if (!modifier && !foreign) e.preventDefault(); if (!this.on) return;
    if (this.page === 'plan' && !e.repeat) { if (!e.shiftKey) learn(e.code, e.key); if (this.plan!.trying && e.code === 'Escape') { this.plan!.test(false); return; } this.plan!.key(e.code, true); } if (this.plan?.trying) return;
    if (this.want) { if (e.repeat) return; if (e.code === 'Escape') this.keep(); else if (this.dev === 'pad') this.say(this.T.other.pad, true); else { if (!e.shiftKey) learn(e.code, e.key); this.take(e.code); } return; }
    if (e.repeat && !/^(Arrow|Tab)/.test(e.code)) return;
    switch (e.code) {
      case 'ArrowUp': this.step(-1); break; case 'ArrowDown': this.step(1); break; case 'ArrowLeft': this.side(-1); break; case 'ArrowRight': this.side(1); break; case 'Tab': this.walk(e.shiftKey ? -1 : 1); break;
      case 'Enter': case 'NumpadEnter': case 'Space': this.press(); break; case 'Escape': case 'F2': this.close(); break;
    }
  }

  // ------------------------------------------------------------------ the focus: one line for the tabs, one for every action, one for the buttons at the bottom
  private lines(): HTMLElement[][] { return [[this.tabs[this.page]], ...(this.page === 'plan' ? this.plan!.lines() : [...this.rows.values()].map((r) => [r.e])), [this.back, this.done]]; }
  private focus(e: HTMLElement) { e.focus({ preventScroll: true }); e.scrollIntoView?.({ block: 'nearest' }); }
  private get active() { return document.activeElement as HTMLElement; }
  private step(d: number) { const L = this.lines(), i = L.findIndex((l) => l.includes(this.active)); this.focus(L[i < 0 ? 1 : (i + d + L.length) % L.length].at(-1)!); }
  private side(d: number) {
    const a = this.active, col = this.halves.findIndex((H) => H.includes(a)); if (a === this.tabs[this.page]) this.turn(PAGES[(PAGES.indexOf(this.page) + d + PAGES.length) % PAGES.length]); else if (a === this.back || a === this.done) this.focus(d < 0 ? this.back : this.done);
    else if (this.page === 'plan') this.plan!.turn(a, d); else if (col >= 0 && this.halves[col + d]) { const to = this.halves[col + d]; this.focus(to[Math.min(this.halves[col].indexOf(a), to.length - 1)]); }
  }
  private walk(d: number) { const L = this.lines().flat(), i = L.indexOf(this.active); this.focus(L[i < 0 ? 1 : (i + d + L.length) % L.length]); }
  private press() { if (this.page === 'plan' && this.plan!.go(this.active)) return; const a = this.lines().flat().find((e) => e === this.active); if (a) a.click(); else this.step(0); }

  // ------------------------------------------------------------------ what can be done
  private turn(page: Page) { if (page === this.page && !this.want) return; const tab = Object.values(this.tabs).includes(this.active as HTMLButtonElement); this.want = null; this.page = page; if (page !== 'plan') this.dev = page; this.build(); this.intro(); this.focus(this.lines()[tab ? 0 : 1][0]); }
  private ask(line: Line) { this.want = line; this.news = []; this.mark(); this.focus(this.rows.get(line)!.e); this.wish(line); }
  private wish(line: Line) { if (this.dev === 'pad' && !this.pads) this.intro(); else this.say(this.T.ask[this.dev](this.named(line))); }
  /** everything stays as it was */
  private keep() { this.want = null; this.mark(); this.say(this.T.kept); }
  private take(key: Key) {
    const { T, binds, dev, who } = this, line = this.want!, a = this.named(line), k = keyName(dev, key), lost = () => (binds.kept ? '' : T.lost); if (binds.split(dev, who)) {
      const part = line as Part, m = binds.assign(dev, part, key, who), same = m.old === (m.long ? '' : key); if (m.why) { this.say(T.no[m.why](k) + T.again, true); return; }
      this.want = null; this.news = same ? [] : [part, ...m.gave.map(([p]) => p)]; this.mark(); this.say(same ? T.same(a, k) : (m.long ? T.longer : T.set)(a, k) + m.gave.map(([p, to]) => T.swap(this.named(p), keyName(dev, to))).join('') + lost()); return;
    }
    const slot = line as Slot, c = binds.put(dev, slot, key, who); if (c.why) { this.say(T.no[c.why](k) + T.again, true); return; }
    this.want = null; this.news = c.old === key ? [] : [slot, c.swap]; this.mark(); this.say(c.old === key ? T.same(a, k) : T.set(a, k) + (c.swap ? T.swap(T.short[c.swap], keyName(dev, c.old)) : c.spare ? T.spare(T.short[c.spare]) : '') + lost());
  }
  private reset() { const { T, dev, who } = this, was = this.binds.fresh(dev, who), apart = !!this.binds.split(dev, who); this.want = null; this.news = []; this.binds.reset(dev, who); if (apart !== !!this.binds.split(dev, who) || this.page === 'plan') this.build(); else this.mark(); this.say(was ? T.already : (dev === 'pad' && who ? T.backTwo : T.back[dev]) + (this.binds.kept ? '' : T.lost)); }

  // ------------------------------------------------------------------ what it looks like
  private say(text: string, warn = false) { this.note.textContent = text; this.note.classList.toggle('warn', warn); }
  private intro() {
    const { T, dev, who, binds } = this; if (this.page === 'plan') { this.say(this.plan!.intro); return; } const none = dev === 'pad' && !this.pads, both = binds.preset('pad', 1) === 'same';
    this.say(none ? (this.strange ? T.strange : T.none) : dev === 'kb' || (both && !who) ? T.pick[dev] : T.pick.kb + (who ? (both ? T.whose.same : T.whose.second) : T.whose.first), none);
  }
  /** what a man does, in short: with the ball `change` is the trick */
  private named(a: Act): string { const { short, guard } = this.T; return a === 'tackle' || a === 'slide' ? guard[a] : a === 'switch' ? guard.change : short[a === 'trick' ? 'change' : (a as Slot)] ?? ''; }
  /** the words that do not depend on the device, and the button on the title screen */
  private label() {
    const l = lang(), T = (this.T = SAY[l]); this.box.lang = this.launch.lang = l; this.title.textContent = T.title; for (const p of PAGES) this.tabs[p].textContent = T.dev[p]; this.done.textContent = T.done; this.box.classList.toggle('pads', this.pads > 0);
    this.launch.replaceChildren(T.title, h('kbd', 'cap', 'F2'), ...(this.pads ? [h('kbd', 'cap edge', 'SELECT')] : [])); this.launch.setAttribute('aria-haspopup', 'dialog');
  }
  private build() {
    const { T, page, dev } = this, pad = dev === 'pad', plan = page === 'plan', apart = !plan && !!this.binds.split(dev, this.who); for (const p of PAGES) { const t = this.tabs[p], own = p === page; t.classList.toggle('on', own); t.setAttribute('aria-selected', String(own)); t.setAttribute('aria-controls', 'bd-list'); t.tabIndex = own ? 0 : -1; }
    this.rows.clear(); this.news = []; this.halves = []; this.box.classList.toggle('wide', plan); this.list.classList.toggle('apart', apart); this.list.setAttribute('aria-label', T.dev[page]); this.list.scrollTop = 0; if (!plan) this.plan?.show(false);
    if (plan) { this.fixed.replaceChildren(); this.list.replaceChildren(this.page3().e); this.plan!.show(true); this.mark(); return; }
    const arrows = pad ? [h('b', '', T.stick), h('small', '', T.cross)] : ['↑', '←', '↓', '→'].map((k) => h('kbd', 'cap', k)), still = h('div', 'row still', h('span', 'att', T.way), h('span', 'def'), h('span', 'key', ...arrows));
    if (apart) this.parted(still); else this.whole(still);
    const own = (code: Key) => keyName('kb', code), rest: [string[], string][] = pad ? [[['START'], T.pause], [['SELECT'], T.camera]] : [[['Esc', own('KeyP')], T.pause], [[own('KeyL')], T.camera], [[own('KeyM')], T.sound], [[own('KeyN')], T.music]];
    this.fixed.replaceChildren(T.fixed, ...rest.map(([keys, t]) => h('span', '', ...keys.map((k) => h('kbd', '', k)), t))); this.mark();
  }
  private page3() {
    const own = this; return (this.plan ??= new LayoutPage(this.binds, { get dev() { return own.dev; }, get who() { return own.who; }, aim: (dev, who) => { this.dev = dev; this.who = who; this.mark(); }, say: (text, warn) => this.say(text + (this.binds.kept ? '' : this.T.lost), warn), name: (a) => this.named(a), changed: () => this.mark() }, this.hands));
  }
  private row(line: Line, deed: string, ...cells: HTMLElement[]) { const cap = h('kbd'), more = h('span', 'more'), e = push('row', () => (this.want === line ? this.keep() : this.ask(line))); e.dataset.slot = line; e.append(...cells, h('span', 'key', cap, more)); const r: Row = { e, cap, more, deed }; this.rows.set(line, r); return r; }
  /** how it is pressed, if that has to be said */
  private how(line: Line) { const { T } = this; return line === 'shoot' ? T.sweet : line === 'sprint' ? T.held : line === 'dummy' ? T.comes : ''; }
  /** a key has both meanings: one line for each */
  private whole(still: HTMLElement) {
    const { T, dev } = this, head = h('div', 'head', ...T.head.map((x) => h('span', '', x))); head.setAttribute('aria-hidden', 'true');
    for (const s of slots(dev)) {
      const act = acts(dev, s).find((a): a is Guard => a in T.guard), guard = act ? T.guard[act] : '', long = dev === 'pad' && s === 'pass', def = h('span', 'def', guard); def.dataset.h = guard && T.head[1]; const how = this.how(s);
      const att = long ? h('span', 'att', h('span', '', h('i', 'tap'), T.ball.pass, h('small', '', T.tap)), h('span', '', h('i', 'hold'), T.ball.through, h('small', '', T.hold))) : h('span', 'att', T.ball[s], ...(how ? [h('small', '', how)] : []));
      this.row(s, (long ? `${T.ball.pass} (${T.tap}), ${T.ball.through} (${T.hold})` : T.ball[s] + (how && ` (${how})`)) + (guard && ` / ${guard}`), att, def);
    }
    this.list.replaceChildren(head, ...[...this.rows.values()].map((r) => r.e), still);
  }
  /** attack and defence have keys of their own: beside each other, and what a man can always do under the defence */
  private parted(still: HTMLElement) {
    const { T } = this, lines = (when: string) => PARTS.filter((p) => WHEN[p] === when).map((p) => { const how = this.how(p), long = p === 'pass' ? h('small') : undefined, name = p === 'lob' ? T.ball.lob : this.named(p), r = this.row(p, name + (how && ` (${how})`), h('span', 'att', name, ...(long ? [long] : how ? [h('small', '', how)] : []))); r.long = long; return r.e; });
    const [ball, guard, always] = ['ball', 'guard', 'always'].map(lines); this.halves = [ball, [...guard, ...always]]; this.list.replaceChildren(h('section', '', h('h3', '', T.head[0]), ...ball), h('section', '', h('h3', '', T.head[1]), ...guard, h('h3', '', T.always), ...always, still));
  }
  /** the keys as they are now, and the row that waits for one */
  private mark() {
    const { T, dev, binds, who } = this, apart = !!binds.split(dev, who);
    for (const [s, { e, cap, more, deed, long }] of this.rows) {
      const { key, hold } = apart ? prompt(binds, dev, s, who) : { key: binds.of(dev, s as Slot, who), hold: false }, also = keyNames(dev, apart ? binds.also(dev, s as Part, who) : binds.spares(dev, s as Slot, who)), ask = this.want === s, name = keyName(dev, key); e.classList.toggle('ask', ask); e.classList.toggle('new', this.news.includes(s)); cap.className = ask ? 'cap' : shape(dev, key); cap.textContent = ask ? T.now : name; more.replaceChildren(...(ask ? [] : hold ? [h('small', '', T.hold)] : also.map((k) => h('kbd', '', k)))); e.setAttribute('aria-label', `${deed}: ${ask ? T.now : name}${hold ? `, ${T.hold}` : ''}`);
      if (long) long.textContent = dev === 'pad' ? `${T.hold}: ${binds.long(who) ? T.short.through.toLocaleLowerCase(lang()) : T.hard}` : '';
    }
    this.back.textContent = dev === 'pad' && who ? T.resetTwo : T.reset[dev]; this.back.setAttribute('aria-disabled', String(binds.fresh(dev, who)));
  }
}
