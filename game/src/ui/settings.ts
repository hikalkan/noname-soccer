// The settings: a screen over the stadium, from the title and from a match that stands still. Four topics at the top, the rows of one of them below, the footer with the way back.
//   open() / close() / on, `opened` before anything is shown (the match stops there), `closed` afterwards (and goes on there). It comes up with the topic it was closed with, on the first row of it. While it is open, and on the title a moment longer, nothing that is pressed reaches the game: hear() takes what Controls has heard, the keyboard is caught before Controls gets it. F3 opens and closes it.
// It keeps nothing itself. Every row reads and writes the module that owns the value (Io), so whatever is changed elsewhere, with M in a match or by the pause panel, only needs a refresh().
// Another setting is one more row in make() and its words in settingwords.ts. The page is built when it is opened for the first time; closed it costs nothing.
import './settings.css';
import type { Sound } from '../audio/audio.ts';
import { LANGS as VOICES, PARTS as LEVELS, type Part } from '../audio/settings.ts';
import type { Dev } from '../core/binds.ts';
import type { From } from '../core/input.ts';
import { firstLang, lang, LANGS, onLang, setLang } from '../core/lang.ts';
import { GUIDE_KEYS, GUIDES, type GuideKey, type GuideState } from '../guides.ts';
import { CAMERAS, QUALITIES, type Preferences, type Values } from '../preferences.ts';
import { PARTS as SCENES, type Part as Scene, type Presentation } from '../presentation.ts';
import type { Quality } from '../render/post.ts';
import { icon, type Icon } from './icons.ts';
import { Act, Flip, Level, Pick, type Host, type Knob } from './knobs.ts';
import { art, attrs, button, draw, h, has, item, put, reveal, still, type Item } from './menu.ts';
import { SETTING_WORDS, type Line, type SettingWords } from './settingwords.ts';

/** what helps on the pitch (guides.ts): the game changes the man by itself, and four marks and hints */
export interface Helpers { readonly now: Readonly<GuideState>; set(key: GuideKey, value: boolean): unknown }
/** the last goal as a file (video/saver.ts) */
export interface Film { readonly on: boolean; readonly able: boolean; set(on: boolean): void }
/** what has just been set and can be heard */
export type Sample = Part | 'commentator' | 'sound' | 'music';
export interface Io {
  prefs: Preferences; sound: { readonly lang: Sound['lang'] } & { [K in 'setLang' | 'level' | 'setLevel']: Sound[K] }; presentation: Presentation; video: Film; /** without them their rows are not there */ guides?: Helpers;
  /** what the stadium on the screen was built with */ quality: Quality;
  /** may it be opened right now? */ can(): boolean; /** a match is on */ playing(): boolean; /** and it goes on the moment this is closed */ live(): boolean; /** how many pads there are */ pads(): number;
  /** builds the stadium in the chosen quality, which loads the page again. Asked for on the title only */ rebuild(): void; /** a small sound */ tick(): void; /** lets it be heard, if there is anything to hear */ sample(what: Sample): void;
}

type Topic = keyof SettingWords['tab'];
const TOPICS: readonly { key: Topic; icon: Icon }[] = [{ key: 'sound', icon: 'sound' }, { key: 'picture', icon: 'screen' }, { key: 'show', icon: 'film' }, { key: 'play', icon: 'pad' }];
const WAY: Readonly<Record<string, readonly [x: number, y: number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], Pad14: [-1, 0], Pad15: [1, 0], Pad12: [0, -1], Pad13: [0, 1] };
/** the press that opened or closed it, or a second one in a hurry, must not choose anything, ms */
const CALM = 280;
/** a direction that is held on a pad: how long until it counts again, and how often from then on, ms */
const WAIT = 380, AGAIN = 95;
/** a stick inside of this has been let go. The same as in core/input.ts, where the next push counts only from there on: in between a hand that gives way a little would hold it and nothing would move */
const BACK = 0.3;

/** does this pad still hold that direction? */
function holds(n: number, [x, y]: readonly [number, number]): boolean {
  const p = [...(navigator.getGamepads?.() ?? [])].find((q, i) => q && (q.index ?? i) === n); if (!p) return false; const [side = 0, down = 0] = p.axes, along = x ? side * x : down * y;
  return !!p.buttons[x ? (x < 0 ? 14 : 15) : y < 0 ? 12 : 13]?.pressed || (along > BACK && along >= Math.abs(x ? down : side));
}

export class Settings {
  /** it is on the screen */ on = false; /** it is about to come up */ opened?: () => void; /** it has been closed */ closed?: () => void;
  /** the button that opens it. The title screen gives it its place and its looks */ readonly launch: HTMLButtonElement;
  private root: HTMLElement; private io: Io; private W: SettingWords = SETTING_WORDS[lang()]; private name = h('span', 'lb-word');
  private topic: Topic = 'sound'; private cur!: Item; /** the question before everything is reset is on the screen */ private asking = false; private hand: Dev = 'kb'; private told = ''; private lost = false;
  /** nothing counts before that, and after closing nothing reaches the game before that */ private since = 0; private until = 0; private again = 0;
  // ---- the page, from the first opening on
  private box: HTMLElement | null = null; private rows!: Record<Topic, Knob[]>; private pages!: Record<Topic, HTMLElement>; private tabs!: Record<Topic, Item>; private body!: HTMLElement; private back!: Item; private done!: Item; private yes!: Item; private no!: Item;
  private title = h('h2', 'pf-title an'); private list = h('nav', 'pf-tabs'); private about = [h('span', 'pf-big'), h('b', 'an'), h('p')] as const; private help = h('p', 'pf-help'); private say = h('p', 'pf-say'); private foot = h('footer', 'pf-foot'); private sure = h('div', 'pf-ask'); private ask = [h('b'), h('p')] as const;

  constructor(root: HTMLElement, io: Io) {
    this.root = root; this.io = io; this.launch = button('lb-set', 'settings', art('lb-ic', icon('gear')), this.name, h('kbd', '', 'F3')); this.launch.setAttribute('aria-haspopup', 'dialog'); this.launch.onclick = () => this.open(); this.words(); onLang(() => this.words());
    io.prefs.onChange(() => this.refresh()); io.presentation.onChange(() => this.refresh());
    // capturing: before anybody else. Letting go of Space would click the button that has the focus by then
    addEventListener('keydown', (e) => this.typed(e), true); addEventListener('keyup', (e) => { if (this.busy && e.code === 'Space') e.preventDefault(); }, true); addEventListener('keydown', (e) => { if (e.code === 'F3' && !e.ctrlKey && !e.altKey && !e.metaKey) e.preventDefault(); /* the browser would look for words on the page, also while the desk, the analysis or the key editor keeps all keys to itself */ }, true);
  }

  // ------------------------------------------------------------------ for the game
  /** false when it is not the time for it */
  open(dev: Dev = this.hand): boolean {
    if (this.on) return true; if (!this.io.can()) return false; this.opened?.(); this.on = true; this.hand = dev; this.asking = false; this.lost = !this.io.prefs.keeps; if (!this.box) this.build(); this.since = performance.now() + CALM;
    void this.box!.offsetWidth; /* so that it slides in the first time as well */ this.box!.classList.remove('off'); this.root.classList.add('pf-on'); this.show(); this.cur = this.lines()[1][0]; this.nav('keys'); this.tellAll(this.lost ? this.W.lost : ''); this.focus(); return true;
  }
  close() {
    if (!this.on) return; const calm = !this.io.live(); this.on = false; clearTimeout(this.again); this.until = calm ? performance.now() + CALM : 0;
    this.box!.classList.add('off'); this.root.classList.remove('pf-on'); (document.activeElement as HTMLElement | null)?.blur?.(); this.closed?.();
  }
  /** open, or closed only a moment ago: no match may start now */
  get busy() { return this.on || performance.now() < this.until; }
  /** what it is called on a button of another screen */
  get label() { return this.W.title; }
  /** something may be different now: a value, a pad, what is possible */
  refresh() {
    if (!this.on) return; for (const k of this.rows[this.topic]) k.refresh();
    if (!has(this.lines(), this.cur)) { const L: Item[] = this.rows[this.topic]; this.cur = L.slice(0, Math.max(0, L.indexOf(this.cur))).reverse().find((k) => !k.box.hidden) ?? this.lines()[1][0]; } this.tell(); if (!this.box!.contains(document.activeElement)) this.focus();
  }
  /** Everything Controls hears goes through here first; true = it is not for anybody else */
  hear(code: string, from: From): boolean {
    if (code === 'Blur') { clearTimeout(this.again); return false; } const dev = from === 'kb' ? 'kb' : 'pad'; if (!this.on) { if (this.busy) return true; this.hand = dev; return code === 'F3' && from === 'kb' && this.open(dev); }
    if (from === 'kb') return true; this.use(dev); const way = WAY[code]; clearTimeout(this.again);
    if (way) { this.walk(...way); this.repeat(from, way, WAIT); } else if (code === 'Enter') this.press(); else if (code === 'Pad1') this.leave(); else if (code === 'Escape') this.close(); /* START */ else if (code === 'Pad4' || code === 'Pad5') this.side(code === 'Pad4' ? -1 : 1);
    return true;
  }

  // ------------------------------------------------------------------ keys
  private typed(e: KeyboardEvent) {
    if (!this.busy) return; const modifier = /^(Control|Alt|Meta|OS)/.test(e.code), foreign = /^F\d/.test(e.code) && e.code !== 'F3' && e.code !== 'F7'; if ((e.ctrlKey || e.altKey || e.metaKey) && !modifier) return;      // a shortcut of the browser
    e.stopPropagation(); if (!modifier && !foreign) e.preventDefault(); if (!this.on || modifier || foreign) return; this.use('kb'); const way = WAY[e.code]; if (way) { this.walk(...way, e.repeat); return; } if (e.repeat && e.code !== 'Tab') return;
    switch (e.code) {
      case 'Tab': this.pass(e.shiftKey ? -1 : 1); break; case 'Home': case 'End': this.edge(e.code === 'End'); break; case 'PageUp': case 'PageDown': this.side(e.code === 'PageUp' ? -1 : 1); break;
      case 'Enter': case 'NumpadEnter': case 'Space': this.press(); break; case 'Escape': this.leave(); break; case 'F3': this.close(); break;
      case 'KeyM': this.short('sound', 'sound'); break; case 'KeyN': this.short('sound', 'music'); break; case 'KeyL': this.short('picture', 'camera'); break; case 'F7': this.short('show', 'video'); break;
    }
  }
  /** Controls tells a push only once: as long as it is held it counts again and again */
  private repeat(n: number, way: readonly [number, number], ms: number) { this.again = setTimeout(() => { if (!this.on || !holds(n, way)) return; this.walk(...way, true); this.repeat(n, way, AGAIN); }, ms) as unknown as number; }
  /** the keys of the match do here what they do there. The row may be on another page: then it is only said */
  private short(topic: Topic, key: Line) { if (this.asking) return; const k = this.rows[topic].find((r) => r.key === key)!, at = this.cur; k.refresh(); k.go(this.hand); this.cur = at; this.focus(); if (!k.stuck) this.tellAll(`${this.W.line[key].name}: ${k.value}`); }

  // ------------------------------------------------------------------ the focus: a line for the topics, one for every row, one for the buttons at the bottom
  private lines(): Item[][] { return this.asking ? [[this.no, this.yes]] : [[this.tabs[this.topic]], ...this.rows[this.topic].filter((k) => !k.box.hidden).map((k) => [k]), [this.back, this.done]]; }
  /** `held` = it counts again because it is still down: that moves a level and the focus, but nobody wants to rush through choices and topics */
  private walk(x: number, y: number, held = false) {
    if (held && x && !(this.cur instanceof Level)) return; const L = this.lines(), at = L.findIndex((l) => l.includes(this.cur)); if (x) { if (this.cur.turn) this.cur.turn(x > 0 ? 1 : -1); else { const to = L[at]?.[L[at].indexOf(this.cur) + x]; if (to) this.go(to); } } else { const to = L[at + y]?.at(-1); if (to) this.go(to); }
  }
  private pass(by: number) { const L = this.lines().flat(); this.go(L[(L.indexOf(this.cur) + by + L.length) % L.length]); }
  /** Home and End: the ends of a level, else of the page */
  private edge(end: boolean) { if (this.cur instanceof Level) this.cur.put(end ? 1 : 0); else this.go(this.lines().at(end ? -1 : 0)!.at(end ? -1 : 0)!); }
  private go(to: Item) { this.cur = to; this.focus(); }
  private focus() { const { el, box } = this.cur; if (document.activeElement !== el) el.focus({ preventScroll: true }); if (this.body.contains(box)) reveal(this.body, box); this.tell(); }
  /** the ring around what has the focus is for keys, not for the mouse */
  private nav(how: 'keys' | 'mouse') { const { dataset } = this.box!; if (dataset.nav !== how) dataset.nav = how; }
  private use(dev: Dev) { this.nav('keys'); if (this.hand === dev && this.box!.dataset.hand === dev) return; this.hand = this.box!.dataset.hand = dev; this.tell(); }

  // ------------------------------------------------------------------ what can be done
  private get awake() { return this.on && performance.now() >= this.since; }
  private press() { if (this.awake) this.cur.go(this.hand); }
  /** a click on one of the buttons around the rows */
  private hit(e: HTMLElement, f: () => void, turn?: Item['turn']): Item { const it = item(e, 'press', f, turn); e.onclick = () => { if (!this.awake) return; this.nav('mouse'); this.cur = it; f(); if (this.on) this.focus(); }; return it; }
  /** one step back: out of the question, or out of the screen */
  private leave() { if (this.asking) this.question(false); else this.close(); }
  private side(by: number) { if (this.asking) return; const n = TOPICS.length; this.turn(TOPICS[(TOPICS.findIndex((t) => t.key === this.topic) + by + n) % n].key); }
  private turn(to: Topic) { if (to === this.topic) return; const tab = this.cur === this.tabs[this.topic] || this.cur === this.tabs[to]; this.topic = to; this.io.tick(); this.show(); this.cur = tab ? this.tabs[to] : this.lines()[1][0]; this.tellAll(this.lost ? this.W.lost : ''); this.focus(); }
  private host: Host = { change: (row, f, e) => {
    if (!this.on || this.asking || (e && !this.awake)) return; if (e) this.nav('mouse'); this.cur = row;
    if (row.stuck) { this.tellAll(row.box.querySelector('.pf-note')?.textContent ?? ''); if (!still()) row.box.animate?.([0, -6, 5, -3, 0].map((x) => ({ translate: `${x}px 0` })), 260); } else { f(); if (!(row instanceof Level)) this.io.tick(); }
    this.refresh(); this.focus();
  } };
  private question(on: boolean) { this.asked(on); this.since = performance.now() + (on ? CALM : 0); this.cur = on ? this.no : this.back; this.focus(); }
  private asked(on: boolean) { this.asking = this.body.inert = this.list.inert = this.foot.hidden = this.say.hidden = on; this.sure.hidden = !on; this.box!.dataset.ask = String(on); }
  /** What can be set here as it is on a first visit, and nothing else: whatever is chosen elsewhere stays, the language of the menu too, or nobody would find his way back */
  private reset() {
    const { prefs, sound, presentation, video, guides } = this.io; prefs.reset(); for (const p of LEVELS) sound.setLevel(p, 1); sound.setLang(firstLang()); for (const p of SCENES) presentation.set(p, true); video.set(false); if (guides) for (const k of GUIDE_KEYS) guides.set(k, GUIDES[k]);
    this.io.tick(); this.question(false); this.refresh(); this.tellAll(this.W.fresh + (this.lost ? ' ' + this.W.lost : ''));
  }

  // ------------------------------------------------------------------ the rows
  private make(): Record<Topic, Knob[]> {
    const { io, host } = this, { prefs, sound, presentation, video, guides } = io, L = () => this.W.line, onOff = () => [this.W.on, this.W.off] as const, percent = (n: number) => this.W.percent(n), quiet = () => prefs.now.mute;
    const loud = (key: Part, ic: Icon, idle = quiet) => new Level({ key, icon: ic, text: () => L()[key], get: () => sound.level(key), set: (v) => { sound.setLevel(key, v); io.sample(key); }, percent, idle }, host);
    const scene = (key: Scene, ic: Icon) => new Flip({ key, icon: ic, text: () => L()[key], get: () => presentation.now[key], set: (v) => { presentation.set(key, v); } }, host, onOff);
    const guide = (key: GuideKey, ic: Icon, words = onOff) => new Flip({ key, icon: ic, text: () => L()[key], get: () => guides!.now[key], set: (v) => { guides!.set(key, v); } }, host, words);
    const other = () => prefs.now.quality !== io.quality;
    return {
      sound: [
        new Flip({ key: 'sound', icon: 'sound', short: 'KeyM', text: () => L().sound, get: () => !prefs.now.mute, set: (v) => { prefs.set('mute', !v); io.sample('sound'); } }, host, onOff), loud('crowd', 'crowd'), loud('sfx', 'whistle'),
        new Pick({ key: 'commentator', icon: 'mic', text: () => L().commentator, values: VOICES, of: (v) => L().commentator.of[v], get: () => sound.lang, set: (v) => { sound.setLang(v); io.sample('commentator'); }, idle: quiet }, host), loud('voice', 'speech', () => quiet() || sound.lang === 'off'),
        new Flip({ key: 'music', icon: 'music', short: 'KeyN', text: () => L().music, get: () => prefs.now.music, set: (v) => { prefs.set('music', v); io.sample('music'); }, idle: quiet }, host, onOff), loud('menu', 'bars', () => quiet() || !prefs.now.music),
      ],
      picture: [
        new Pick<Values['camera']>({ key: 'camera', icon: 'lens', short: 'KeyL', text: () => L().camera, values: CAMERAS, faces: ['near', 'middle', 'far', 'panorama'], of: (v) => L().camera.of[v], get: () => prefs.now.camera, set: (v) => { prefs.set('camera', v); } }, host),
        new Pick<Quality>({ key: 'quality', icon: 'screen', text: () => ({ name: L().quality.name, note: other() && io.playing() ? L().quality.later : L().quality.note }), values: QUALITIES, of: (v) => L().quality.of[v], get: () => prefs.now.quality, set: (v) => { prefs.set('quality', v); } }, host),
        new Act({ key: 'apply', icon: 'again', text: () => L().apply, get: () => L().apply.go, set: () => io.rebuild(), gone: () => !other() || io.playing() }, host),
        new Pick({ key: 'language', icon: 'globe', text: () => ({ name: L().language.name, note: io.playing() ? L().language.locked : L().language.note }), values: LANGS, of: (v) => L().language.of[v], get: lang, set: setLang, stuck: () => io.playing() }, host),
      ],
      show: [
        scene('intro', 'tunnel'), scene('replay', 'again'), scene('cinema', 'scene'),
        new Flip({ key: 'video', icon: 'film', short: 'F7', text: () => { const { name, note, none, unsafe } = L().video; return { name, note: video.able ? note : globalThis.isSecureContext === false ? unsafe : none }; }, get: () => video.on && video.able, set: (v) => video.set(v), stuck: () => !video.able }, host, onOff),
      ],
      play: [
        new Flip({ key: 'rumble', icon: 'buzz', text: () => ({ name: L().rumble.name, note: io.pads() ? L().rumble.note : L().rumble.none }), get: () => prefs.now.rumble, set: (v) => { prefs.set('rumble', v); }, idle: () => !io.pads() }, host, onOff),
        ...(guides ? [guide('auto', 'swap', () => [L().auto.on, L().auto.off]), guide('pass', 'target'), guide('change', 'next'), guide('land', 'landing'), guide('hints', 'kb')] : []),
      ],
    };
  }

  // ------------------------------------------------------------------ what it looks like
  private build() {
    this.rows = this.make(); const each = <V>(f: (t: Topic, ic: Icon) => V) => Object.fromEntries(TOPICS.map((t) => [t.key, f(t.key, t.icon)])) as Record<Topic, V>;
    this.pages = each((t) => { const e = h('div', 'pf-page', ...this.rows[t].map((k) => k.box)); e.id = `pf-page-${t}`; attrs(e, { role: 'tabpanel', 'aria-labelledby': `pf-tab-${t}` }); return e; });
    this.tabs = each((t) => { const e = button('pf-tab an', t); e.id = `pf-tab-${t}`; attrs(e, { role: 'tab', 'aria-controls': `pf-page-${t}` }); return this.hit(e, () => this.turn(t), (by) => this.side(by)); });
    const lb = h('kbd', 'edge', 'LB'), rb = h('kbd', 'edge', 'RB'), tabs = h('div', 'pf-list', ...TOPICS.map((t) => this.tabs[t.key].el)); for (const e of [lb, rb, this.help, this.about[0]]) e.setAttribute('aria-hidden', 'true'); tabs.setAttribute('role', 'tablist'); this.list.append(lb, tabs, rb);
    this.back = this.hit(button('pf-back', 'reset'), () => this.question(true)); this.done = this.hit(button('pf-done an', 'done'), () => this.close()); this.no = this.hit(button('pf-back', 'no'), () => this.question(false)); this.yes = this.hit(button('pf-yes', 'yes'), () => this.reset());
    this.body = h('div', 'pf-body', ...TOPICS.map((t) => this.pages[t.key])); this.title.id = 'pf-title'; this.say.setAttribute('role', 'status'); this.ask[0].id = 'pf-ask'; this.ask[1].id = 'pf-scope'; this.foot.append(this.help, this.back.el, this.done.el); this.sure.append(h('div', '', ...this.ask), h('div', 'pf-two', this.no.el, this.yes.el)); attrs(this.sure, { role: 'alertdialog', 'aria-labelledby': 'pf-ask', 'aria-describedby': 'pf-scope' });
    const heading = h('div', 'pf-heading', this.title);
    const version = import.meta.env?.GAME_VERSION;
    if (version) heading.append(h('span', 'pf-version', `v${version}`));
    const box = (this.box = h('div', 'pf off', h('div', 'pf-side', heading, h('div', 'pf-about', ...this.about)), h('section', 'pf-sheet', this.list, this.body, this.say, this.foot, this.sure))); attrs(box, { role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'pf-title' });
    Object.assign(box.dataset, { nav: 'keys', hand: this.hand, ask: 'false' }); this.cur = this.done; this.words(); this.root.append(box);
    box.addEventListener('pointerdown', (e) => e.stopPropagation()); box.addEventListener('mousedown', (e) => e.preventDefault()); /* the browser leaves the focus where it is */ box.addEventListener('pointermove', (e) => { if (e.movementX || e.movementY) this.nav('mouse'); });
    box.addEventListener('focusin', (e) => { const it = this.on && this.lines().flat().find((i) => i.box.contains(e.target as Node)); if (it && it !== this.cur) { this.cur = it; this.tell(); } });      // a screen reader takes the focus along
  }
  /** another topic: its rows, and what it is about beside them */
  private show() {
    this.box!.dataset.hand = this.hand; this.asked(false); this.body.scrollTop = 0; for (const { key, icon: ic } of TOPICS) { const on = key === this.topic, { el } = this.tabs[key]; this.pages[key].hidden = !on; el.classList.toggle('on', on); attrs(el, { 'aria-selected': on }); el.tabIndex = on ? 0 : -1; if (on) draw(this.about[0], ic); }
    put(this.about[1], this.W.tab[this.topic]); put(this.about[2], this.W.about[this.topic]); for (const k of this.rows[this.topic]) k.refresh();
  }
  /** everything that is only said once in a language */
  private words() {
    const W = (this.W = SETTING_WORDS[lang()]); put(this.name, W.title); attrs(this.launch, { 'aria-label': W.title, lang: lang() }); if (!this.box) return; this.box.lang = lang(); this.told = '';
    put(this.title, W.title); attrs(this.list, { 'aria-label': W.tabs }); for (const { key } of TOPICS) put(this.tabs[key].el, W.tab[key]); put(this.back.el, W.reset); put(this.done.el, W.done); put(this.yes.el, W.yes); put(this.no.el, W.no); put(this.ask[0], W.ask); put(this.ask[1], W.scope);
    if (this.on) { put(this.about[1], W.tab[this.topic]); put(this.about[2], W.about[this.topic]); this.tellAll(this.lost ? W.lost : ''); this.refresh(); }
  }
  /** one line for everybody, also for those who listen to the page */
  private tellAll(text: string) { put(this.say, text); }
  /** the line of keys: only what they do right here */
  private tell() {
    const H = this.W.help, pad = this.hand === 'pad', kind = this.cur.turn ? 'turn' : this.lines().some((l) => l.length > 1 && l.includes(this.cur)) ? 'beside' : 'press', what = [kind, this.hand, lang()].join(); if (what === this.told) return; this.told = what; type Key = [keys: string[], does: string];
    const does: Key = kind === 'turn' ? [['←', '→'], H.change] : [[pad ? 'A' : 'Enter'], H.press], L: Key[] = [does, [kind === 'beside' ? ['←', '→'] : ['↑', '↓'], H.walk], [[pad ? 'B' : 'Esc'], H.back]];      // beside: from the yellow button to the one that resets. There is no room for all four arrows
    this.help.replaceChildren(...L.map(([keys, does]) => h('span', '', ...keys.map((k) => h('kbd', /^[AB]$/.test(k) ? 'round' : '', k)), does)));
  }
}
