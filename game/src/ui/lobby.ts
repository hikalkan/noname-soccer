// The title screen: the next match as television shows it before the kick-off, over the real stadium. Both clubs, who plays them with what, the road to the cup or the settings of a quick match, and one yellow button.
//
// It decides nothing. Whatever is chosen goes to QuickMatch (match.ts) or Tactics (formations.ts); the game hears of it there, prepares that match and calls show() with what has come of it. The page is built once, paint() only changes what is different.
// The focus is ours, not the browser's: `cur` is where Enter counts, rows() is the map the arrows walk on. Everything that takes keys or clicks is an Item (menu.ts).
//
// Another page needs a name in `Page`, a sheet() made of Choices, its rows in rows(), its words in paint() and something that calls place('name'). What has nothing to do with the match belongs beside the language, at the top right.
import './lobby.css';
import type { Dev } from '../core/binds.ts';
import type { From } from '../core/input.ts';
import { lang, onLang, setLang } from '../core/lang.ts';
import type { CupState } from '../cup.ts';
import { FORMATIONS, type Tactics } from '../formations.ts';
import { CHOICES, type Fixture, type QuickMatch, type Settings, type Spot } from '../match.ts';
import { TEAMS, type Team } from '../player/kit.ts';
import { desktop } from '../core/platform.ts';
import { Board } from './board.ts';
import { NAME } from './brand.ts';
import { crest, PERSON } from './hud.ts';
import { icon, type Icon } from './icons.ts';
import { art, attrs, button, Cell, Choice, h, has, item, put, reveal, step, still, type Help, type Item, type Line } from './menu.ts';
import { CupInfo, Player, Road, Side } from './stage.ts';
import { WORDS, type Tab, type Words } from './words.ts';

/** what somebody holds in his hands; pad = the browser's number of it, -1 = none */
export interface Holder { pad: number; ready: boolean }
/** what has come of the choices: everything on the screen that it cannot ask for itself */
export interface View {
  tie: Fixture; /** the weather on the pitch, also when it was left to chance */ sky: 0 | 1 | 2; /** as they are dressed today */ teams: readonly [Team, Team];
  cup: Readonly<CupState>; /** points of the best match */ best: number; /** cups won */ titles: number;
  seats: readonly Holder[]; /** pads that can be played with */ pads: number; /** there is one the browser does not know the buttons of */ strange: boolean;
}
export interface Io {
  match: QuickMatch; tactics: Tactics; /** the button of the key editor: it gets its place at the top */ launch: HTMLElement; /** opens the editor */ keys(dev: Dev): void; /** the settings, beside it */ settings?: { launch: HTMLElement; open(dev: Dev): void }; /** a friend on another device */ online?: { launch: HTMLElement; open(dev: Dev): void }; /** and the training */ training?: { launch: HTMLElement; open(dev: Dev): void };
  /** may anything be chosen right now? Not under the curtain, not while the key editor or the settings are open */ can(): boolean; start(): void; /** something has been chosen: a small sound */ tick(): void;
}

/** the pages that open over the right half of the screen */
type Page = 'match' | 'tactics'; type Place = 'home' | Page; type Setting = keyof Words['line']; type Pair = 'versus' | 'coop';
/** another screen has come up: the press that did it, or a second one in a hurry, must not choose anything there, ms */
const CALM = 320;
const TABS: readonly Tab[] = ['cup', 'quick', 'duo'], PAGES: readonly Page[] = ['match', 'tactics'], PAIRS: readonly Pair[] = ['versus', 'coop'], SKY = ['clear', 'rain', 'snow'] as const;
const WAY: Readonly<Record<string, readonly [x: number, y: number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], Pad14: [-1, 0], Pad15: [1, 0], Pad12: [0, -1], Pad13: [0, 1] };
/** the shoulders of a pad go through the clubs: above the rival, the triggers below our own */
const SHOULDER: Readonly<Record<string, readonly [Spot, 1 | -1]>> = { Pad4: ['rival', -1], Pad5: ['rival', 1], Pad6: ['home', -1], Pad7: ['home', 1] };
/** the match settings from top to bottom */
const SETTINGS: readonly { key: Setting; head: Icon; faces?: Record<string, Icon> }[] = [
  { key: 'level', head: 'level' }, { key: 'half', head: 'clock' }, { key: 'time', head: 'day', faces: { day: 'day', evening: 'evening', night: 'night' } },
  { key: 'sky', head: 'rain', faces: { random: 'random', clear: 'clear', rain: 'rain', snow: 'snow' } }, { key: 'draw', head: 'draw' }, { key: 'layout', head: 'pad' },
];
const minutes = (sec: number) => { const s = Math.round(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const each = <K extends string, V>(keys: readonly K[], f: (k: K) => V) => Object.fromEntries(keys.map((k) => [k, f(k)])) as Record<K, V>;
const help = () => { const e = h('p', 'lb-help'); e.setAttribute('aria-hidden', 'true'); return e; };

interface Sheet { e: HTMLElement; title: HTMLElement; sub: HTMLElement; /** the part that scrolls */ body: HTMLElement; ok: Item }

export class Lobby {
  private io: Io; private root: HTMLElement; private view: View | null = null; private W: Words = WORDS[lang()]; /** the kind of match for two that was played last */ private pairing: Pair = 'versus';
  private at: Place = 'home'; private cur: Item; /** where the focus goes when a page closes */ private back: Item; private until = 0; /** what somebody has touched last */ private hand: Dev = 'kb'; private told = '';
  // ---- everything that can be chosen
  private tabs: Record<Tab, Item>; private tongue: Item; private exit?: Item; /** the buttons of other screens: key editor, settings */ private doors: Item[]; private clubs: Record<Spot, Item>; private swap: Item; private pairs: Record<Pair, Item>; private strip: Item[]; private go: Item; private lines: Record<Setting, Choice>; private lineup: Choice[];
  // ---- and everything that is only shown
  private main: HTMLElement; private pages: Record<Page, Sheet>; private sides: Record<Spot, Side>; private people = [new Player('seat'), new Player('seat two')]; private cpu = new Player('lb-cpu'); private road = new Road(); private cup = new CupInfo(); private board = new Board();
  private cells = { layout: new Cell('layout', 'pad'), level: new Cell('level', 'level'), match: new Cell('match', 'tune'), tactics: new Cell('tactics', 'board') }; private crests = [h('span', 'lb-dot'), h('span', 'lb-dot')];
  private note = h('p', 'lb-note'); private helps: Record<Place, HTMLElement> = { home: help(), match: help(), tactics: help() }; private label = h('span', 'an'); private cap = h('kbd'); private scene = [h('b', 'an'), h('b', 'an')];

  constructor(root: HTMLElement, io: Io) {
    this.root = root; this.io = io; const { match, tactics } = io, { cells } = this;
    this.tabs = each(TABS, (t) => this.press(button('lb-tab an', t), () => this.mode(t)));
    this.tongue = this.press(button('lb-lang', 'lang', h('span', '', 'TR'), h('span', '', 'EN')), () => { setLang(lang() === 'tr' ? 'en' : 'tr'); io.tick(); });
    this.doors = [item(io.launch, 'press', (dev) => io.keys(dev)), ...[io.settings, io.online, io.training].flatMap((o) => (o ? [item(o.launch, 'press', (dev) => o.open(dev))] : []))];      // they take their own clicks
    if (desktop) {
      this.exit = this.press(button('lb-set lb-exit', 'quit', h('span', 'an')), () => window.close());
      this.doors.push(this.exit);
    }
    const hit = (at: Spot, f: () => boolean, e: MouseEvent) => { if (!this.awake) return; this.choose(f); this.settle(e, this.clubs[at]); };
    this.sides = each(['home', 'rival'], (at) => new Side(at, (club, e) => hit(at, () => match.pick(at, club), e), (by, e) => hit(at, () => match.turn(at, by), e)));
    this.clubs = each(['home', 'rival'], (at) => this.club(at)); this.swap = this.press(button('lb-vs an', 'swap', h('span', '', 'VS'), art('lb-ic', icon('swap'))), () => this.choose(() => match.swap()));
    this.pairs = each(PAIRS, (p) => this.press(button('lb-cell lb-pair', p, art('lb-ic', icon(p)), h('b', 'an')), () => this.choose(() => match.set({ people: p }))));
    this.strip = [this.pairs.versus, this.pairs.coop, this.press(cells.layout.e, () => this.choose(() => match.step('layout'))), this.press(cells.level.e, () => this.choose(() => match.step('level'))), this.press(cells.match.e, () => this.place('match')), this.press(cells.tactics.e, () => this.place('tactics'))];
    this.go = this.press(button('go', 'start', this.label, this.cap), () => this.start(), 'start', (by) => { const t = TABS[TABS.indexOf(this.tab) + by]; if (t) this.mode(t); });
    this.lines = each(SETTINGS.map((s) => s.key), (key) => this.choice({ ...SETTINGS.find((s) => s.key === key)!, values: CHOICES[key] as readonly (string | number)[] }, (v) => match.set({ [key]: v } as Partial<Settings>)));
    this.lineup = ([0, 1] as const).map((side) => this.choice({ key: `lineup${side}`, head: this.crests[side], values: FORMATIONS }, (f) => tactics.set(side, f)));
    this.pages = { match: this.sheet('match', ...SETTINGS.map((s) => this.lines[s.key].box)), tactics: this.sheet('tactics', ...this.lineup.map((c) => c.box), this.board.e) }; this.main = this.build(); this.cur = this.back = this.go;
    const scene = h('div', 'lb-scene', ...this.scene); scene.setAttribute('aria-hidden', 'true'); root.append(this.main, scene, this.pages.match.e, this.pages.tactics.e); Object.assign(root.dataset, { at: 'home', nav: 'keys', hand: 'kb' });
    this.listen(); onLang(() => { this.W = WORDS[lang()]; this.told = ''; this.paint(); }); tactics.onChange(() => this.paint());
  }

  // ------------------------------------------------------------------ how it is put together
  /** a button the focus can stand on */
  private press(e: HTMLElement, go: Item['go'], kind: Help = 'press', turn?: Item['turn']): Item {
    const it = item(e, kind, go, turn); e.onclick = (x) => { if (!this.awake) return; const was = this.at; this.cur = x.detail && was === 'home' ? this.go : it; it.go(this.hand); if (this.at === was) this.focus(); }; return it;
  }
  /** a side of the pitch: ← → and a click bring the next club, Enter is content with this one */
  private club(at: Spot): Item {
    const it = item(this.sides[at].club, 'club', () => this.rest(), (by) => this.choose(() => this.io.match.turn(at, by))); it.el.onclick = (e) => { if (!this.awake || this.tab === 'cup') return; it.turn!(1); this.settle(e, it); }; return it;
  }
  private choice<T extends string | number>(line: Omit<Line<T>, 'pick' | 'done'>, set: (v: T) => boolean): Choice {
    const c: Choice<T> = new Choice<T>({ ...line, done: () => this.place('home'), pick: (v, e) => { if (e && !this.awake) return; this.cur = c as Item; this.choose(() => set(v)); this.focus(); } }); return c as unknown as Choice;
  }
  private sheet(key: Page, ...parts: HTMLElement[]): Sheet {
    const title = h('h2', 'an'), sub = h('p', 'lb-sub'), body = h('div', 'lb-body', ...parts), ok = this.press(button('lb-ok an', 'done'), () => this.place('home')); title.id = `lb-${key}-title`;
    const e = h('section', 'lb-sheet', h('header', '', title, sub), body, h('footer', '', this.helps[key], ok.el)); attrs(e, { role: 'dialog', 'aria-modal': true, 'aria-labelledby': title.id }); e.dataset.page = key; e.inert = true; this.cells[key].e.setAttribute('aria-haspopup', 'dialog'); return { e, title, sub, body, ok };
  }
  private build() {
    const doors = this.doors.map((d) => d.el), more = h('div', 'lb-more', ...doors.splice(2)); /* two ways to play stand under the keys and the settings */ const logo = h('h1', 'lb-logo brand'); logo.setAttribute('aria-label', NAME); this.note.setAttribute('role', 'status'); const { home, rival } = this.sides;
    home.who.append(this.people[0].e); rival.who.append(this.cpu.e); home.info.append(...this.cup.home); rival.info.append(...this.cup.rival);
    return h('div', 'lb-main', h('div', 'lb-page',
      h('header', 'lb-top', logo, h('nav', 'lb-tabs', ...TABS.map((t) => this.tabs[t].el)), h('div', 'lb-util', this.tongue.el, ...doors, more)),
      h('section', 'lb-stage', home.e, this.swap.el, rival.e),
      h('div', 'lb-strip', this.road.e, ...this.strip.map((i) => i.el)),
      h('footer', 'lb-foot', h('div', 'lb-say', this.note, this.helps.home), this.go.el)));
  }
  /** The keys come from Controls. This is the mouse: it leaves the focus on the yellow button, so that Enter starts the match after any click. And Tab, or a screen reader, which take the focus along */
  private listen() {
    const { root } = this, on = root.addEventListener.bind(root) as HTMLElement['addEventListener'];
    on('pointermove', (e) => { if (e.movementX || e.movementY) this.nav('mouse'); }); on('pointerdown', () => this.nav('mouse')); on('mousedown', (e) => e.preventDefault());      // the browser leaves the focus where it is
    on('click', (e) => { const t = e.target as Node; if (this.at === 'home') { if (e.detail && this.doors.some((d) => d.el.contains(t))) this.cur = this.go; } else if (this.awake && !this.pages[this.at].e.contains(t)) { this.back = this.go; this.place('home'); } }, true);      // before the button itself hears of it: the key editor writes its launcher anew when it opens, and what was hit is no longer in there
    on('focusin', (e) => { const it = this.rows().flat().find((i) => i.box.contains(e.target as Node)); if (it) { this.cur = it; this.tell(); } }); on('keyup', (e) => { if (e.code === 'Space') e.preventDefault(); });      // some browsers click whatever has the focus when Space goes up
  }

  // ------------------------------------------------------------------ for the game
  /** comes up with the focus on the yellow button; everything slides in again. `calm` = somebody has just been pressing keys on another screen */
  open(calm = false) { const { root } = this; root.hidden = true; root.classList.remove('off'); void root.offsetWidth; root.hidden = false; this.at = 'home'; this.arrange(); this.cur = this.back = this.go; this.nav('keys'); this.until = calm ? performance.now() + CALM : 0; this.focus(); }
  /** gone: nothing of it is laid out, painted or animated any more. `off` like every other part of the HUD, the messages of the goal video wait for it (video.css) */
  close() { this.root.hidden = true; this.root.classList.add('off'); }
  /** back to where it was, after the key editor or the settings have had the focus */
  refocus() { if (this.root.hidden) return; this.keep(); this.focus(); }
  /** the match that comes of the choices */
  show(v: View) { this.view = v; this.paint(); }
  /** everything Controls hears while the title is on, apart from what the key editor takes */
  key(code: string, from: From) {
    if (!this.io.can()) return; const pad = from !== 'kb', way = WAY[code], away = this.at !== 'home'; this.nav('keys'); this.hold(pad ? 'pad' : 'kb'); if (way) { this.walk(...way); return; }
    if (code === 'Pad1' || (code === 'Escape' && (away || !pad))) { if (away) this.place('home'); else this.rest(); return; } if (!this.awake) return;      // the way back is never closed
    if (code === 'Enter' || code === 'Space') this.cur.go(this.hand); else if (code === 'Escape') this.start(); /* START on a pad */ else if (!away) this.short(code);
  }

  // ------------------------------------------------------------------ what can be done
  private get awake() { return performance.now() >= this.until && this.io.can(); }
  private get tab(): Tab { const { mode, people } = this.io.match.now; return mode === 'cup' ? 'cup' : people === 'single' ? 'quick' : 'duo'; }
  private choose(f: () => boolean) { if (f()) this.io.tick(); }
  private mode(t: Tab) { this.choose(() => this.io.match.set(t === 'cup' ? { mode: 'cup' } : { mode: 'quick', people: t === 'quick' ? 'single' : this.pairing })); }
  /** everything is as it should be: on to the yellow button */
  private rest() { this.cur = this.go; this.focus(); }
  private start() { if (this.view?.seats.every((s) => s.ready)) this.io.start(); else if (!still()) for (const e of [this.go.el, this.note]) e.animate?.([0, -7, 6, -4, 2, 0].map((x) => ({ translate: `${x}px 0` })), 320); }
  /** keys that do the same from anywhere on the screen: O and Y how many play, the digits under the small crests and the shoulders the clubs, C and X who has what */
  private short(code: string) {
    const { match } = this.io, cup = this.tab === 'cup', shoulder = SHOULDER[code], digit = /^Digit([1-9])$/.exec(code), rival = digit ? TEAMS.map((_, i) => i).filter((i) => i !== match.now.home)[+digit[1] - 1] : undefined;
    if (code === 'KeyO' || code === 'Pad3') { const P = CHOICES.people, now = cup ? 'single' : match.now.people; this.choose(() => match.set({ mode: 'quick', people: P[(P.indexOf(now) + 1) % P.length] })); } else if (cup) return;
    else if (rival !== undefined) this.choose(() => match.pick('rival', rival)); else if (shoulder) this.choose(() => match.turn(...shoulder));
    else if (this.tab === 'duo' && (code === 'KeyC' || code === 'Pad2')) this.choose(() => match.step('layout'));
  }
  private place(to: Place) {
    if (to === this.at) return; if (this.at === 'home') this.back = this.cur; this.at = to; this.arrange(); this.cur = to === 'home' ? this.back : this.rows()[0][0]; this.until = performance.now() + CALM; this.keep(); this.focus();
  }
  private arrange() { this.root.dataset.at = this.at; this.main.inert = this.at !== 'home'; for (const p of PAGES) this.pages[p].e.inert = this.at !== p; }

  // ------------------------------------------------------------------ the focus
  private rows(): Item[][] {
    if (this.at !== 'home') return [...(this.at === 'match' ? SETTINGS.map((s) => this.lines[s.key]) : this.lineup).filter((c) => !c.box.hidden).map((c) => [c]), [this.pages[this.at].ok]];
    const clubs = this.tab === 'cup' ? [] : [[this.clubs.home], [this.swap], [this.clubs.rival]]; return [[...TABS.map((t) => this.tabs[t]), this.tongue, ...this.doors], ...clubs, this.strip.filter((i) => !i.el.hidden), [this.go]];
  }
  private walk(x: number, y: number) { if (x && this.cur.turn) this.cur.turn(x > 0 ? 1 : -1); else this.cur = step(this.rows(), this.cur, x, y) ?? this.cur; this.focus(); }
  private focus() {
    const { el, box } = this.cur, page = this.at === 'home' ? this.main : this.pages[this.at].body; if (document.activeElement !== el) el.focus({ preventScroll: true });
    if (this.root.dataset.nav === 'keys' && page.contains(box)) reveal(page, box); /* who clicks sees it already */ this.tell();
  }
  /** what had the focus may be gone by now */
  private keep() { const R = this.rows(); if (!has(R, this.cur)) this.cur = this.at === 'home' ? this.go : R[0][0]; }
  private settle(e: MouseEvent, it: Item) { this.cur = e.detail ? this.go : it; this.focus(); }
  /** the ring around what has the focus is for keys, not for the mouse */
  private nav(how: 'keys' | 'mouse') { if (this.root.dataset.nav !== how) this.root.dataset.nav = how; }
  private hold(dev: Dev) { if (this.hand === dev) return; this.hand = dev; this.root.dataset.hand = dev; this.paint(); }
  /** the line of keys: only what they do right here */
  private tell() {
    const H = this.W.help, pad = this.hand === 'pad', what = [this.at, this.cur.help, this.hand].join(); if (what === this.told) return; this.told = what;
    type Key = [keys: string[], does: string]; const ok = pad ? 'A' : 'Enter', back = pad ? 'B' : 'Esc', side = ['←', '→'], up = ['↑', '↓'], walk: Key = [up, H.walk];
    const L: Record<Help, Key[]> = {
      start: [[side, H.mode], walk, [[pad ? 'Y' : 'O'], H.people], [[ok], H.start]], club: [[side, H.club], walk, [[ok], H.ok]], row: [[side, H.change], [up, H.line], [[ok], H.ok]],
      press: this.at === 'home' ? [[[...side, ...up], H.walk], [[ok], H.pick], [[back], H.back]] : [walk, [[ok], H.ok]],
    }; this.helps[this.at].replaceChildren(...L[this.cur.help].map(([keys, does]) => h('span', '', ...keys.map((k) => h('kbd', /^[ABY]$/.test(k) && pad ? 'round' : '', k)), does)));
  }

  // ------------------------------------------------------------------ what it looks like
  private paint() {
    const v = this.view; if (!v) return; const { W, tab } = this, { now } = this.io.match, { tie } = v, cup = tab === 'cup', { root } = this; root.lang = lang(); root.dataset.tab = tab; if (now.people !== 'single') this.pairing = now.people;
    if (this.exit) put(this.exit.el.firstElementChild as HTMLElement, W.exit);
    for (const t of TABS) { const { el } = this.tabs[t]; put(el, W.tab[t]); el.classList.toggle('on', t === tab); attrs(el, { 'aria-pressed': t === tab }); } attrs(this.tongue.el, { 'aria-label': W.language }); [...this.tongue.el.children].forEach((e) => e.classList.toggle('on', e.textContent === lang().toUpperCase()));
    this.sides.home.show(tie.home, tie.away, cup, W); this.sides.rival.show(tie.away, tie.home, cup, W); (this.swap.el as HTMLButtonElement).disabled = cup; attrs(this.swap.el, { 'aria-label': cup ? 'VS' : W.swap });
    this.road.e.hidden = !cup; this.road.show(v.cup.r, W); this.cup.show(v.cup, SKY[v.sky], W.line.sky.of[SKY[v.sky]], W); this.who(v); this.offer(v); this.say(v); this.settings(v);
    this.keep(); const here = document.activeElement; if (!root.hidden && (!here || here === document.body || root.contains(here))) this.focus(); else this.tell();
  }
  /** who plays, with what: the second person stands under the club he plays for */
  private who({ tie, seats, pads, strange }: View) {
    const { W, people: [one, two] } = this, versus = tie.people === 'versus', his = this.sides[versus ? 'rival' : 'home'].who; if (two.e.parentElement !== his) his.append(two.e); two.e.hidden = tie.people === 'single'; this.cpu.e.hidden = versus;
    this.cpu.show('', 'cpu', `${W.computer} · ${W.line.level.of[tie.level]}`, null); if (tie.people === 'single') { one.show(W.you, this.hand, pads ? W.dev.any : W.dev.kb, W.ready); return; }
    seats.forEach(({ ready, pad }, i) => this.people[i].show(PERSON[i].tag, ready && pad < 0 ? 'kb' : 'pad', !ready ? (strange ? W.dev.strange : W.dev.plug) : pad < 0 ? W.dev.kb : W.dev.pad(pad + 1), ready ? W.ready : ''));
  }
  /** what can be changed, and how it stands: the names of the pages say what is in them */
  private offer({ tie, sky }: View) {
    const { W, tab, cells: { layout, level, match, tactics } } = this, { now } = this.io.match, cup = tab === 'cup', of = (k: Setting) => W.line[k].of[now[k]], shapes = this.io.tactics.formations(cup), weather = W.line.sky.of[SKY[sky]], air = now.sky === 'random' ? W.random(weather) : weather;
    for (const p of PAIRS) { const { el } = this.pairs[p], on = tie.people === p; el.hidden = tab !== 'duo'; put(el.lastElementChild!, W.people[p]); el.classList.toggle('on', on); attrs(el, { 'aria-pressed': on }); }
    layout.e.hidden = tab !== 'duo'; layout.say(W.line.layout.name, of('layout')); level.e.hidden = tie.people === 'versus'; level.say(W.line.level.name, of('level')); match.e.hidden = cup; match.say(W.match, [minutes(now.half), of('time'), air, of('draw')].join(' · '));
    tactics.say(W.tactics, cup ? shapes[0] : shapes.join(' / ')); put(this.scene[0], of('time')); put(this.scene[1], air);
  }
  /** one sentence that fits the moment, and the yellow button */
  private say({ tie, cup, best, titles, seats, strange }: View) {
    const { W, hand } = this, n = (x: number) => x.toLocaleString(lang() === 'tr' ? 'tr-TR' : 'en-GB'), missing = seats.flatMap((s, i) => (s.ready ? [] : [PERSON[i].tag])).join(', '), pad = hand === 'pad';
    const record = [tie.cup && titles && W.note.titles(n(titles)), tie.cup && cup.pts && W.note.points(n(cup.pts)), best && W.note.best(n(best))].filter(Boolean).join(' · ');
    put(this.note, missing ? (strange ? W.note.strange : W.note.plug(missing)) : tie.people === 'single' ? record || (tie.cup ? W.note.cup : W.note.quick) : W.note[tie.people]); this.note.classList.toggle('no', !!missing);
    put(this.label, missing ? W.wait : W.start); attrs(this.go.el, { 'aria-disabled': !!missing }); put(this.cap, pad ? 'A' : 'Enter'); this.cap.className = pad ? 'round' : ''; this.cap.hidden = !!missing;
  }
  private settings({ tie, teams }: View) {
    const { W, lines, lineup, pages } = this, { now } = this.io.match, cup = this.tab === 'cup', shapes = this.io.tactics.formations(cup);
    for (const { key } of SETTINGS) { const { name, of } = W.line[key]; lines[key].label(name, (v) => (key === 'half' ? `${of[v]} ${minutes(+v)}` : of[v])); lines[key].mark(now[key]); } lines.level.box.hidden = tie.people === 'versus'; lines.layout.box.hidden = tie.people === 'single';
    lineup.forEach((c, i) => { const t = teams[i], e = this.crests[i]; c.label(tie.people === 'versus' ? `${t.name} · ${PERSON[i].tag}` : t.name, String); c.mark(shapes[i]); if (e.dataset.i !== t.name) { e.dataset.i = t.name; e.innerHTML = crest(t); } }); lineup[1].box.hidden = cup; this.board.show(teams, shapes, W.post);
    put(pages.match.title, W.match); put(pages.match.sub, W.matchNote); put(pages.tactics.title, W.tactics); put(pages.tactics.sub, cup ? W.tacticsCup : W.tacticsNote); for (const p of PAGES) put(pages[p].ok.el, W.done);
  }
}
