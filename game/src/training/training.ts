// Training as somebody sees it: the button on the title screen, the page with the six exercises and the goals at the top left of the pitch. What happens in an exercise is in session.ts and drills.ts, what has been reached in progress.ts.
//   open() / close() / on    the page with the exercises, over the title or over an exercise that stands still. Whoever chooses one there gets it through Io: start() from the title, resume() when one is on already
//   begin(sim, drill)        from now on `session` is there, and the game steps that instead of the match; end() and it is a match again
//   replay(sim, take)        the same with a marked moment instead of an exercise (retake.ts). The way there leads through the list of them, Io.saved()
//   hear(code, from)         everything Controls hears comes through here first, true = it is not for anybody else
import './training.css';
import type { Binds, Dev } from '../core/binds.ts';
import type { From, Seat } from '../core/input.ts';
import { lang, onLang } from '../core/lang.ts';
import type { Sim } from '../game/sim.ts';
import type { Store } from '../match.ts';
import type { Team } from '../player/kit.ts';
import { icon, type Icon } from '../ui/icons.ts';
import { esc, prompt } from '../ui/keycaps.ts';
import { words } from '../ui/match-words.ts';
import { art, attrs, button, h, has, item, put, reveal, step, type Item } from '../ui/menu.ts';
import type { Board } from '../ui/pause.ts';
import { SPOTS } from './drills.ts';
import { having, mine, type Take } from './moment.ts';
import { DRILLS, goals, need, Progress, type DrillKey, type Goal } from './progress.ts';
import { Retake, type Tell } from './retake.ts';
import { Session, type Loop, type News } from './session.ts';
import { TRAINING_WORDS, type Token, type TrainingWords } from './words.ts';

export interface Io {
  binds: Binds; store: Store; /** whoever trains: the goals name the keys of the device he has in his hands */ seat: Pick<Seat, 'device'>; /** the place of the title screen: the goals lie under it, and under the curtain */ title: HTMLElement;
  /** may the page be opened right now? */ can(): boolean; /** an exercise is on and nothing holds it up */ live(): boolean; /** from the title into this exercise */ start(d: DrillKey): void; /** on with the one that stood still */ resume(): void;
  /** from the title to the marked moments, `from` = back to the one that has just been played */ saved(from?: Take): void;
  /** a line at the top of the picture */ note(text: string, sub: string, colour: string, ms: number): void; /** something has been reached; `loud` = the ball is in the net */ cheer(loud: boolean): void; /** a small sound */ tick(): void;
}
type Button = [text: string, icon: Icon, go: () => void];

const WAY: Readonly<Record<string, readonly [x: number, y: number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], Pad14: [-1, 0], Pad15: [1, 0], Pad12: [0, -1], Pad13: [0, 1] };
/** the press that opened or closed the page, or a second one in a hurry, must not choose anything, ms */
const CALM = 280, /** until the curtain is closed and there is an exercise to pause, ms */ CURTAIN = 420;
const GOOD = '#0c8f5a', PLAIN = '#0b0e15';
/** what an exercise looks like from above: the goal, the ways of the ball, ours and the others */
const man = (x: number, y: number, cls = '') => `<circle class="${cls}" cx="${x}" cy="${y}" r="2.6"/>`, DRAWN: Record<DrillKey, string> = {
  free: '<path class="way" d="M16 36 32 28 50 32M32 28 27 6"/>' + man(16, 36) + man(32, 28) + man(50, 32) + man(32, 6, 'foe'), freekick: '<path class="way" d="M22 37C8 26 14 12 25 5"/>' + man(22, 37) + man(21, 24, 'foe') + man(27, 24, 'foe') + man(33, 24, 'foe') + man(35, 6, 'foe'),
  corner: '<path class="way" d="M60 4C54 24 40 24 30 13"/>' + man(60, 4) + man(29, 14) + man(41, 15) + man(35, 8, 'foe'), penalty: '<path class="way" d="M32 14 26 4"/>' + man(32, 15) + man(35, 5, 'foe'),
  defend: '<path class="run" d="M32 34v-9"/><path class="way" d="M18 16 29 21"/>' + man(16, 15) + man(46, 13) + man(32, 24, 'foe') + man(50, 34, 'foe'), duel: '<path class="way" d="M32 38C32 30 20 30 21 23S32 14 32 5"/>' + man(32, 38) + man(32, 24, 'foe') + man(37, 6, 'foe'),
};
const key = (k: string, does: string) => h('span', '', h('kbd', '', k), does), plan = (d: DrillKey) => `<svg viewBox="0 0 64 42" aria-hidden="true"><path d="M2 3h60M14 3v16h36V3M24 3v6h16V3"/>${DRAWN[d]}</svg>`;

interface Card extends Item { d: DrillKey; name: HTMLElement; about: HTMLElement; count: HTMLElement; bar: HTMLElement; now: HTMLElement }

export class Training {
  /** what is on, an exercise or a marked moment */ session: Loop | null = null; /** the page with all of them is on the screen */ on = false; /** it has been left without a choice; `from` = what had the focus before */ closed?: (from: HTMLElement | null) => void; private from: HTMLElement | null = null;
  /** the button that opens it. The title screen gives it its place and its looks */ readonly launch: HTMLButtonElement; readonly progress: Progress;
  private root: HTMLElement; private io: Io; private W: TrainingWords = TRAINING_WORDS[lang()]; /** what the page was walked through with, or the last key came from */ private hand: Dev = 'kb'; private word = h('span', 'tn-word');
  /** nothing counts before that, and after closing nothing reaches the game before that */ private since = 0; private until = 0;
  // ---- the page, built when it is opened for the first time
  private box: HTMLElement | null = null; private cards!: Card[]; private cur!: Item; private asking = false; private body!: HTMLElement; private clear!: Item; private saved!: Item; private back!: Item; private yes!: Item; private no!: Item;
  private heading = h('h2', 'an'); private sub = h('p', 'tn-sub'); private help = h('p', 'tn-help'); private foot = h('footer', ''); private sure = h('div', 'tn-ask'); private ask = [h('b'), h('p')] as const;
  // ---- the goals on the pitch
  private list = h('section', 'tn-goals off'); private rows = new Map<Goal, HTMLElement>(); private told: string[] = []; /** the device whose keys they name */ private dev: Dev = 'kb'; /** where the list is, in pixels; null = it has to be looked up again */ private at: DOMRect | null = null;

  constructor(root: HTMLElement, io: Io) {
    this.root = root; this.io = io; this.progress = new Progress(io.store); this.launch = button('lb-set tn-door', 'training', art('lb-ic', icon('whistle')), this.word, h('kbd', '', 'T')); this.launch.setAttribute('aria-haspopup', 'dialog'); this.launch.onclick = () => this.open();
    root.insertBefore(this.list, io.title); this.words(); onLang(() => { this.words(); this.write(); }); io.binds.watch(() => this.write()); addEventListener('resize', () => { this.at = null; });
    // capturing: before Controls. Letting go of Space would click the button that has the focus by then
    addEventListener('keydown', (e) => this.typed(e), true); addEventListener('keyup', (e) => { if (this.busy && e.code === 'Space') e.preventDefault(); }, true);
  }

  private get run() { return this.session instanceof Session ? this.session : null; }
  private get film() { return this.session instanceof Retake ? this.session : null; }

  // ------------------------------------------------------------------ for the game
  /** the page is open, or was only a moment ago */
  get busy() { return this.on || performance.now() < this.until; }
  /** false when it is not the time for it */
  open(dev: Dev = this.hand): boolean {
    if (this.on) return true; if (!this.io.can()) return false; if (!this.box) this.build(); this.on = true; this.from = document.activeElement as HTMLElement | null; this.asked(false); this.since = performance.now() + CALM; void this.box!.offsetWidth; /* so that it slides in the first time as well */ this.box!.classList.remove('off'); this.root.classList.add('tn-on');
    this.show(); this.cur = this.cards.find((c) => c.d === this.run?.drill) ?? this.cards.find((c) => !this.progress.full(c.d)) ?? this.cards[0]; this.use(dev); this.body.scrollTop = 0; this.focus(); return true;
  }
  /** left without a choice */
  close() { if (!this.on) return; this.gone(); this.until = performance.now() + CALM; this.closed?.(this.from); }
  begin(S: Sim, d: DrillKey) { const s = new Session(S, this.progress); s.hear = (n) => this.news(n); s.begin(d); this.enter(s); }
  replay(S: Sim, t: Take) { const r = new Retake(S, t); r.hear = (n) => this.retold(n); this.enter(r); }
  private enter(s: Loop) { this.session = s; this.list.classList.remove('off'); this.root.classList.add('tn-play'); this.write(); }
  end() { this.session = null; this.list.classList.add('off'); this.root.classList.remove('tn-play'); }
  hear(code: string, from: From): boolean {
    if (code === 'Blur') return false; const dev = from === 'kb' ? 'kb' : 'pad', s = this.run, r = this.film; if (this.on) { if (dev === 'pad') this.press(code, dev); return true; } if (this.busy) return true;
    this.hand = dev; if (!this.session) return code === 'KeyT' && dev === 'kb' && this.open(dev); if (r) return this.steer(r, code, dev); if (!s) return false;
    if (code === 'F7' || code === 'F8') return true; /* no goal to film and no match to go back in */ if (!this.io.live()) return false;
    if (dev === 'kb' ? code === 'Enter' || code === 'NumpadEnter' : code === 'Pad8') s.again(); else if (code === 'Tab') s.other(); else return false; return true;
  }
  /** A marked moment is on. ENTER or A begins, ENTER or SELECT goes back to the beginning: with A he plays by then. F8, or B while everybody stands, leads back to the recording */
  private steer(r: Retake, code: string, dev: Dev): boolean {
    if (!this.io.live()) return code === 'F7' || code === 'F8'; const pad = dev === 'pad', enter = code === 'Enter' || code === 'NumpadEnter';
    if (pad ? (r.waiting ? enter : code === 'Pad8') : enter) r.press(); else if (code === 'F8' || (pad && r.waiting && code === 'Pad1')) this.io.saved(r.take); else return code === 'F7' || (pad && code === 'Pad8'); return true;
  }
  /** what the pause panel offers here beside its own buttons */
  buttons(): Button[] {
    const { W, run: s, film: r } = this, then = (f: () => void) => () => { f(); this.io.resume(); }, up = (text: string) => text.toLocaleUpperCase(lang()); if (r) return [[up(W.retake.again), 'again', then(() => r.again())], [up(W.retake.back), 'film', () => this.io.saved(r.take)]]; if (!s) return [];
    return [[up(W.again), 'again', then(() => s.again())], ...(SPOTS[s.drill].length > 1 ? [[up(W.other), 'random', then(() => s.other())] as Button] : []), [W.choose, 'board', () => this.open()]];
  }
  /** What stands in the pause panel in the place of a match: the exercise and how far its goals are, or a marked moment as it stood in the recording. `home` is whoever is played */
  board(home: Team, away: Team): Board {
    const { W, run: s, film: r, progress: P } = this;
    if (r) { const { film: f, row, side } = r.take, score = [f.v(row, 'score0'), f.v(row, 'score1')], t = f.clock(row), { you, foe, title, note } = W.retake; return { what: title, home, away, score: [score[side], score[1 - side]], half: words().period[f.v(row, 'period') - 1] ?? '', clock: t === 'P' ? '' : `${t}'`, who: [you, foe], note }; }
    const d = s!.drill, all = goals(d); return { what: W.count(P.done(d), all.length).toLocaleUpperCase(lang()), plan: plan(d), ...W.drill[d], goals: all.map((g) => ({ name: this.of(d, g).name, n: P.of(d, g), of: need(d, g) })) };
  }
  get label() { return this.W.title; } get paused() { return this.film ? this.W.retake.paused : this.W.paused; }
  /** Every frame. The ball is there in the picture: the goals step back while it is behind them. Whoever has taken the other device, if only its stick, reads the keys of that one */
  shade(x: number, y: number) { if (!this.session) return; if (this.dev !== this.io.seat.device) this.write(); const r = (this.at ??= this.list.getBoundingClientRect()), air = innerHeight * 0.02; this.list.classList.toggle('tn-dim', x > r.left - air && x < r.right + air && y > r.top - air && y < r.bottom + air); }

  // ------------------------------------------------------------------ what happens in an exercise
  private news(n: News) {
    const { W, io, run } = this, d = run!.drill; if (n.e === 'place') { this.told = []; this.write(); return; }
    if (n.e === 'goal') {
      if (!n.n) return; const all = need(d, n.goal), text = `${this.of(d, n.goal).name} ${n.n}/${all}`; this.told.push(text); this.write(); const row = this.rows.get(n.goal); row?.classList.remove('hit'); void row?.offsetWidth; row?.classList.add('hit'); io.note(text, n.n === all ? W.reached : '', GOOD, 1500); io.cheer(false); return;
    }
    io.note(n.end === 'won' && !n.good ? W.team : W.end[n.end], this.told.join(' · '), n.good ? GOOD : PLAIN, 1300); if (n.end === 'goal') io.cheer(true);
  }
  /** the same for a marked moment. It says that everybody is ready one step after he has been put there: whatever was still written over the pitch is wiped away with the attempt before */
  private retold(n: Tell) {
    const { W: { retake: W, end }, io } = this; if (n.e === 'end') { io.note(end[n.end], '', n.end === 'goal' ? GOOD : PLAIN, 1300); if (n.end === 'goal') io.cheer(true); return; }
    this.write(); if (n.e === 'ready') io.note(W.ready, `${this.dev === 'pad' ? 'A' : 'Enter'}: ${W.start}`, GOOD, 36e5); else if (n.e === 'go') io.note(W.go, '', GOOD, 700);
  }
  private of(d: DrillKey, g: Goal) { return (this.W.goal[d] as Record<string, { name: string; how: string }>)[g]; }

  // ------------------------------------------------------------------ the goals on the pitch
  /** what is printed on the key for this, and whether it has to be held: a through ball is a long pass only on a pad without a button for it */
  private cap(t: Token): string {
    const { dev } = this, { strip } = words(); if (t === 'stick' || t === 'side') return dev === 'pad' ? strip.stick : t === 'side' ? '← →' : '← → ↑ ↓'; const { name, hold } = prompt(this.io.binds, dev, t); return hold ? strip.hold(name) : name;
  }
  private how(text: string) { return text.split(/\{(\w+)\}/).map((s, i) => (i % 2 ? `<kbd>${esc(this.cap(s as Token))}</kbd>` : esc(s))).join(''); }
  /** written anew whenever something in it is different: a goal, the device, a key, the language, the exercise */
  private write() {
    const s = this.run; this.dev = this.io.seat.device; if (this.film) this.sheet(this.film); if (!s) return; const { W, progress: P, list } = this, d = s.drill, all = goals(d), next = P.next(d), pad = this.dev === 'pad'; this.rows.clear(); this.at = null; attrs(list, { 'aria-label': W.drill[d].name, lang: lang() });
    const L = h('ul'); for (const g of all) { const n = P.of(d, g), of = need(d, g), row = h('li', n >= of ? 'done' : g === next ? 'now' : '', art('tn-tick', n >= of ? icon('check') : ''), h('span', '', this.of(d, g).name), h('b', '', `${n}/${of}`)); this.rows.set(g, row); L.append(row); }
    const hint = h('p'); if (next) hint.innerHTML = this.how(this.of(d, next).how); else put(hint, W.full);
    list.replaceChildren(h('header', '', h('b', 'an', W.drill[d].name), h('small', '', W.count(P.done(d), all.length))), L, hint, h('footer', '', key(pad ? 'SELECT' : 'Enter', W.again), ...(!pad && SPOTS[d].length > 1 ? [key('Tab', W.other)] : []), key(pad ? 'START' : 'Esc', W.menu)));
  }
  /** In their place, for a marked moment: who is who, where to, and the keys for what there is to do. Names come out of a file, they go in as text */
  private sheet(r: Retake) {
    const { W: { retake: W, menu }, list } = this, { film: f, row, side } = r.take, pad = this.dev === 'pad', own = having(f, row) === side, line = (s: number, who: string, man = '') => { const c = f.head.clubs[s], dot = h('i', 'tn-shirt'); dot.style.background = c.shirt; return h('li', '', dot, h('span', '', `${who}: ${c.name}`), h('b', '', man)); };
    const keys = h('p'); keys.innerHTML = this.how(own ? W.att : W.def); this.at = null; attrs(list, { 'aria-label': W.title, lang: lang() }); const you = line(side, W.you, f.name(mine(r.S.ctrl.id, side))); you.className = 'now';
    list.replaceChildren(h('header', '', h('b', 'an', W.title), h('small', '', `${f.clock(row)}' · ${f.score(row)}`)), h('ul', '', you, line(side ? 0 : 1, W.foe), h('li', '', h('span', '', W.way), h('b', '', r.S.dir[0] > 0 ? W.right : W.left))), keys, h('p', 'tn-soft', W.note),
      h('footer', '', key(pad && !r.waiting ? 'SELECT' : pad ? 'A' : 'Enter', r.waiting ? W.start : W.again), ...(pad && !r.waiting ? [] : [key(pad ? 'B' : 'F8', W.back)]), key(pad ? 'START' : 'Esc', menu)));
  }

  // ------------------------------------------------------------------ the page: keys
  private typed(e: KeyboardEvent) {
    if (!this.busy || e.ctrlKey || e.altKey || e.metaKey) return; const other = /^(Control|Alt|Meta|OS)/.test(e.code) || (/^F\d/.test(e.code) && e.code !== 'F3' && e.code !== 'F7'); e.stopPropagation(); if (!other) e.preventDefault(); if (!this.on || other || (e.repeat && !WAY[e.code])) return;
    if (e.code === 'Tab') { this.use('kb'); const L = this.lines().flat(); this.go(L[(L.indexOf(this.cur) + (e.shiftKey ? -1 : 1) + L.length) % L.length]); } else this.press(e.code, 'kb');
  }
  private press(code: string, dev: Dev) {
    this.use(dev); const way = WAY[code]; if (way) { const to = step(this.lines(), this.cur, ...way); if (to) this.go(to); return; }
    if (code === 'Pad1' || code === 'Escape') { if (this.asking) this.question(false); else this.close(); } else if ((code === 'Enter' || code === 'NumpadEnter' || code === 'Space') && this.awake) this.cur.go(dev);
  }
  private get awake() { return this.on && performance.now() >= this.since; }
  /** the cards as they lie on the screen, however many there are beside each other, and the buttons under them */
  private lines(): Item[][] {
    if (this.asking) return [[this.no, this.yes]]; const L: Item[][] = []; let y = -1; for (const c of this.cards) { if (c.el.offsetTop !== y) L.push([]); y = c.el.offsetTop; L.at(-1)!.push(c); } return [...L, [this.clear, this.saved, this.back].filter((i) => !i.el.hidden)];
  }
  private go(to: Item) { this.cur = to; this.focus(); }
  private focus() { const { el } = this.cur; if (document.activeElement !== el) el.focus({ preventScroll: true }); if (this.body.contains(el)) reveal(this.body, el); }
  private nav(how: 'keys' | 'mouse') { const { dataset } = this.box!; if (dataset.nav !== how) dataset.nav = how; }
  private use(dev: Dev) { this.nav('keys'); this.hand = dev; this.tell(); }

  // ------------------------------------------------------------------ the page: what can be done
  private gone() { this.on = false; this.box!.classList.add('off'); this.root.classList.remove('tn-on'); (document.activeElement as HTMLElement | null)?.blur?.(); }
  private choose(d: DrillKey) { this.io.tick(); this.gone(); this.io.seat.device = this.hand; /* Controls has not heard the keys of this page */ if (this.run) { this.run.begin(d); this.write(); this.io.resume(); } else { this.until = performance.now() + CURTAIN; this.io.start(d); } }
  private question(on: boolean) { this.asked(on); this.since = performance.now() + (on ? CALM : 0); this.go(on ? this.no : has(this.lines(), this.clear) ? this.clear : this.back); }
  private asked(on: boolean) { this.asking = this.body.inert = this.foot.hidden = on; this.sure.hidden = !on; }
  private reset() { this.progress.reset(); this.io.tick(); this.show(); this.write(); this.question(false); }
  private hit(e: HTMLElement, go: () => void): Item { const it = item(e, 'press', go); e.onclick = () => { if (!this.awake) return; this.nav('mouse'); this.cur = it; go(); if (this.on) this.focus(); }; return it; }

  // ------------------------------------------------------------------ the page: what it looks like
  private build() {
    this.cards = DRILLS.map((d) => { const name = h('b', 'an'), about = h('span', 'tn-about'), count = h('small'), bar = h('i'), now = h('em'), e = button('tn-card', d, art('tn-plan', plan(d)), h('span', 'tn-text', name, about), h('span', 'tn-done', count, now, h('span', 'tn-bar', bar))); return { ...this.hit(e, () => this.choose(d)), d, name, about, count, bar, now }; });
    this.clear = this.hit(button('tn-flat', 'reset'), () => this.question(true)); this.saved = this.hit(button('tn-flat', 'saved'), () => { this.io.tick(); this.gone(); this.until = performance.now() + CALM; this.io.saved(); }); this.back = this.hit(button('tn-back an', 'back'), () => this.close()); this.no = this.hit(button('tn-flat', 'no'), () => this.question(false)); this.yes = this.hit(button('tn-yes', 'yes'), () => this.reset());
    this.heading.id = 'tn-title'; this.ask[0].id = 'tn-ask'; this.ask[1].id = 'tn-scope'; this.help.setAttribute('aria-hidden', 'true'); this.body = h('div', 'tn-grid', ...this.cards.map((c) => c.el)); this.foot.append(this.help, this.clear.el, this.saved.el, this.back.el); this.sure.append(h('div', '', ...this.ask), h('div', 'tn-two', this.no.el, this.yes.el)); attrs(this.sure, { role: 'alertdialog', 'aria-labelledby': 'tn-ask', 'aria-describedby': 'tn-scope' });
    const box = (this.box = h('div', 'tn off', h('div', 'tn-page', h('header', '', this.heading, this.sub), this.body, this.foot, this.sure))); attrs(box, { role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'tn-title' }); box.dataset.nav = 'keys'; this.cur = this.back; this.words(); this.root.append(box);
    box.addEventListener('pointerdown', (e) => e.stopPropagation()); box.addEventListener('mousedown', (e) => e.preventDefault()); /* the browser leaves the focus where it is */ box.addEventListener('pointermove', (e) => { if (e.movementX || e.movementY) this.nav('mouse'); });
    box.addEventListener('focusin', (e) => { const it = this.on && this.lines().flat().find((i) => i.box.contains(e.target as Node)); if (it) this.cur = it; });      // a screen reader takes the focus along
  }
  /** what has been reached, and which one is on */
  private show() {
    const { W, progress: P } = this; for (const { d, el, count, bar, now } of this.cards) { const all = goals(d), sum = all.reduce((n, g) => n + need(d, g), 0), got = all.reduce((n, g) => n + P.of(d, g), 0), on = this.run?.drill === d; put(count, W.count(P.done(d), all.length)); bar.style.setProperty('--v', String(got / sum)); put(now, on ? W.on : ''); el.classList.toggle('on', on); el.classList.toggle('full', P.full(d)); }
    this.clear.el.hidden = P.empty; this.saved.el.hidden = !!this.session;      // the list lies over the title screen, not over an exercise
  }
  /** everything that is only said once in a language */
  private words() {
    const W = (this.W = TRAINING_WORDS[lang()]); put(this.word, W.door); attrs(this.launch, { 'aria-label': W.title, lang: lang() }); if (!this.box) return; this.box.lang = lang(); put(this.heading, W.title); put(this.sub, W.sub); for (const c of this.cards) { put(c.name, W.drill[c.d].name); put(c.about, W.drill[c.d].about); }
    put(this.clear.el, W.reset); put(this.saved.el, W.saved); put(this.back.el, W.back); put(this.yes.el, W.yes); put(this.no.el, W.no); put(this.ask[0], W.ask); put(this.ask[1], W.scope); this.tell(); if (this.on) this.show();
  }
  /** the line of keys: only those of the hand that is on them */
  private tell() { if (!this.box) return; const { help: H } = this.W, pad = this.hand === 'pad'; this.help.replaceChildren(...([['← → ↑ ↓', H.walk], [pad ? 'A' : 'Enter', H.pick], [pad ? 'B' : 'Esc', H.back]] as const).map(([k, does]) => h('span', '', h('kbd', '', k), does))); }
}
