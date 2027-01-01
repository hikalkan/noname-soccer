// The screen for playing a friend on another device: open a room or join one with its code, wait, connect, call it off, try again. Where there is no room service the two send each other their cards by hand. It ends with an open connection (Link) or with `cancel`; what is played over it is not its business.
//   const rooms = new Rooms(ready, cancel); rooms.open(invite());
//   ready(link)   once per connection, with the screen already gone. The channel is open that very moment: set channel.onmessage before returning, and no message is missed
//   cancel()      the player has gone back from the first page. close() does not call it
//   key(code)     what Controls.onKey hears goes through here first, true = it is not for anybody else. That is the pad: the keyboard is caught before Controls gets it
//   busy          open, or closed only a moment ago: nothing else may start now
// Short codes need a room service. Only Internet matches may use external STUN and TURN.
import './rooms.css';
import type { Dev } from '../core/binds.ts';
import { invitationBase } from '../core/platform.ts';
import { lang, onLang } from '../core/lang.ts';
import { attrs, button, h, item, put, reveal, step, type Item } from '../ui/menu.ts';
import { ALPHABET, invited, inviting, SIZE, spaced, tidy, uninvited, unpack, whole } from './code.ts';
import { Fault, type Link, type Why } from './dial.ts';
import { give, host, join, take, type Trip } from './meet.ts';
import { ROOM_WORDS, type RoomWords } from './words.ts';

export type { Link } from './dial.ts';

/** the code of the room the address of this page invites to (?join= or #join=), '' = none, or not a code. open() takes it out of the address, it counts only once */
export function invite(): string { return invited(location.href); }

/** where the two begin, with a room or by hand; the others are on the way */
type Start = 'home' | 'hand'; type Page = Start | 'wait' | 'link' | 'fail' | 'give' | 'reply';
type Part = 'net' | 'create' | 'join' | 'keys' | 'room' | 'mine' | 'his' | 'pulse' | 'next';
const PARTS: Readonly<Record<Part, readonly Page[]>> = { net: ['home', 'hand'], create: ['home', 'hand'], join: ['home'], keys: ['home'], room: ['wait'], mine: ['give', 'reply'], his: ['hand', 'give'], pulse: ['wait', 'link', 'reply'], next: ['fail'] };
const WAY: Readonly<Record<string, readonly [x: number, y: number]>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], Pad14: [-1, 0], Pad15: [1, 0], Pad12: [0, -1], Pad13: [0, 1] };
/** the press that brought a page, or a second one in a hurry, must not choose anything on it, ms */
const CALM = 280;
/** letters in a row for those who have only a pad */
const ROW = 9;
const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** navigator.clipboard is there on https and on this computer only, not under the address of a computer in the home network */
async function copied(text: string, at: HTMLElement): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* then the old way */ }
  const t = h('textarea', 'rm-ghost'); t.value = text; at.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* not that way either */ } t.remove(); return ok;
}

export class Rooms {
  private ready: (link: Link) => void; private cancel: () => void; private W: RoomWords = ROOM_WORDS[lang()];
  private on = false; private page: Page = 'home'; private hand: Dev = 'kb'; /** nothing counts before that, and after closing nothing reaches the game before that */ private since = 0; private until = 0; private told = '';
  /** the internet has been chosen. Not kept between visits: it is asked for every time */ private wide = false;
  // ---- the attempt that is on
  private trip: AbortController | null = null; private start: Start = 'home'; private code = ''; private why: Why = 'blocked'; private again = () => {}; private answer = (_: string) => {}; /** he is there already */ private met = false; /** this one goes over the internet */ private outside = false; private time = 0;
  // ---- what has the focus one after the other
  private near = this.press('rm-opt', 'near', () => this.net(false)); private far = this.press('rm-opt', 'far', () => this.net(true)); private create = this.press('rm-main an', 'create', () => (this.page === 'hand' ? this.make() : this.host()));
  private field = h('input', 'rm-code an'); private typing = item(this.field, 'press', (dev) => { if (dev === 'pad' && !whole(tidy(this.field.value))) this.go(this.letters[0]); else this.enter(); }); private goIn = this.press('rm-main an', 'join', () => this.enter());
  private letters = [...ALPHABET, ''].map((c) => this.press('rm-key an', c || 'erase', () => (c ? this.type(c) : this.rub())));
  private link = this.press('rm-main an', 'invite', () => this.copy(inviting(invitationBase(location.href), this.code))); private short = this.press('rm-side', 'copy', () => this.copy(this.page === 'wait' ? this.code : this.mine.value));
  private his = h('textarea', 'rm-text'); private pasting = item(this.his, 'press', () => this.submit()); private paste = this.press('rm-side', 'paste', () => void this.pasted()); private send = this.press('rm-main an', 'send', () => this.submit());
  private next = this.press('rm-main an', 'next', () => this.further()); private door = this.press('rm-side', 'hand', () => this.show('hand')); private back = this.press('rm-side', 'back', () => this.leave());
  private cur: Item = this.create;
  // ---- the page, from the first opening on
  private box: HTMLElement | null = null; private parts!: Record<Part, HTMLElement>; private body = h('div', 'rm-body'); private title = h('h2', 'an'); private lead = h('p', 'rm-lead'); private say = h('p', 'rm-say'); private help = h('p', 'rm-help');
  private netName = h('b'); private netNote = h('p', 'rm-note'); private address = h('p', 'rm-note'); private big = h('output', 'rm-big an'); private left = h('p', 'rm-note'); private inner = h('p', 'rm-note rm-warn'); private mine = h('textarea', 'rm-text'); private mineName = h('b'); private hisName = h('b');

  constructor(ready: (link: Link) => void, cancel: () => void) {
    this.ready = ready; this.cancel = cancel; onLang(() => { this.W = ROOM_WORDS[lang()]; this.told = ''; this.paint(); });
    // capturing: before anybody else. Letting go of Space would click the button that has the focus by then
    addEventListener('keydown', (e) => this.typed(e), true); addEventListener('keyup', (e) => { if (this.busy && e.code === 'Space') e.preventDefault(); }, true);
    addEventListener('pagehide', () => { if (this.trip) this.leave(); }); // the friend need not wait for somebody who has closed the page
  }

  // ------------------------------------------------------------------ for the game
  /** with the code of an invitation there is only one button left to press */
  open(joinCode = '') {
    const code = tidy(joinCode), ok = whole(code); if (this.on && (this.page !== 'home' || !ok)) return; if (invite()) history.replaceState(history.state, '', uninvited(location.href));
    if (!this.box) this.build(); const box = this.box!; if (!this.on) { this.on = true; box.classList.remove('off'); box.parentElement!.classList.add('rm-on'); this.nav('keys'); } if (ok) this.field.value = code; this.show('home', ok ? this.goIn : this.create);
  }
  /** Gone, and with it whatever was on its way, typed or shown. A connection that has been handed over is not touched */
  close() {
    if (!this.on) return; this.stop(); this.on = false; this.wide = false; this.until = performance.now() + CALM; this.code = this.field.value = this.his.value = this.mine.value = ''; put(this.big, ''); put(this.say, '');
    const box = this.box!; box.classList.add('off'); box.parentElement!.classList.remove('rm-on'); (document.activeElement as HTMLElement | null)?.blur?.();
  }
  get busy(): boolean { return this.on || performance.now() < this.until; }
  key(code: string): boolean {
    if (code === 'Blur') return false; if (!this.on) return this.busy; this.use('pad'); const way = WAY[code];
    if (way) this.walk(...way); else if (code === 'Enter') this.push(); else if (code === 'Escape' || code === 'Pad1') this.leave(); else if (code === 'Pad2') this.rub(); return true;
  }

  // ------------------------------------------------------------------ the ways to a connection
  private host() { this.run('home', () => this.host(), host); }
  private enter() {
    const code = tidy(this.field.value); if (!whole(code)) { this.tell(this.W.short(SIZE)); this.go(this.entry); return; }
    this.run('home', () => { if (['offline', 'many', 'none'].includes(this.why)) this.enter(); else this.show('home', this.entry); }, (t) => join(code, t));
  }
  private make() { this.run('hand', () => this.show('hand'), give); }
  /** the card of the friend is in the box: his first one, or his answer to ours */
  private submit() {
    const text = this.his.value, reply = this.page === 'give', card = unpack(reply ? 'answer' : 'offer', text); if (!card) { this.tell(this.W.wrong); this.go(this.pasting); return; }
    if (reply) { this.met = true; this.show('link'); this.answer(text); } else if (card.wide && !this.wide) { this.tell(this.W.agree); this.go(this.far); } else this.run('hand', () => this.show('hand'), (t) => { this.outside = card.wide; return take(text, { ...t, wide: card.wide }); });
  }
  /** Sets out. What somebody is told on the way counts only as long as he has not called it off */
  private run(start: Start, again: () => void, way: (t: Trip) => Promise<void>) {
    this.stop(); const trip = (this.trip = new AbortController()), { signal } = trip, still = () => this.trip === trip; this.start = start; this.again = again; this.met = false; this.outside = this.wide; this.show('link');
    way({
      signal, wide: this.wide, ready: (link) => { if (!still()) { link.close(); return; } this.trip = null; this.close(); this.ready(link); },
      room: (code) => { if (!still()) return; this.code = code; this.show('wait'); }, left: (ms) => { this.time = ms; if (still()) put(this.left, this.W.left(clock(ms))); }, met: (wide) => { if (!still()) return; this.met = true; this.outside = wide; this.show('link'); },
      card: (text) => { if (!still()) return; this.mine.value = text; this.show(way === give ? 'give' : 'reply'); }, reply: () => new Promise((go, no) => { this.answer = go; signal.addEventListener('abort', () => no(new Fault('stop'))); }),
    }).catch((e) => { if (!still()) return; this.trip = null; if (!(e instanceof Fault)) console.warn(e); this.fail(e instanceof Fault ? e.why : 'none'); });
  }
  private stop() { const { trip } = this; this.trip = null; trip?.abort(); }
  private fail(why: Why) { this.why = why; if (['used', 'left', 'blocked', 'odd'].includes(why)) this.field.value = ''; /* that code is spent. A mistyped one can still be put right */ this.show('fail'); }
  /** the yellow button of the page that says what went wrong */
  private further() { if (this.why === 'service') this.show('hand'); else if (this.why === 'wide') { this.wide = true; this.enter(); } else this.again(); }
  /** one step back: off the way, or out of the screen */
  private leave() { if (this.page === 'home') { this.close(); this.cancel(); return; } const to = this.page === 'hand' ? 'home' : this.start; this.stop(); this.show(to); }
  private net(wide: boolean) { this.wide = wide; put(this.say, ''); this.paint(); }

  // ------------------------------------------------------------------ text: typed, from the letters on the screen, copied, pasted
  /** where a code is entered with what somebody has in his hands */ private get entry() { return this.hand === 'pad' ? this.letters[0] : this.typing; }
  private type(c: string) { const code = tidy(this.field.value + c); this.field.value = code; put(this.say, ''); if (whole(code)) this.go(this.goIn); }
  private rub() { if (this.page === 'home') this.field.value = tidy(this.field.value).slice(0, -1); }
  private async copy(text: string) { const ok = await copied(text, this.box!); if (!this.on) return; this.tell(ok ? this.W.copied : this.W.select); this.focus(); }
  private async pasted() {
    const { page } = this; let text = ''; try { text = (await navigator.clipboard.readText()).trim(); } catch { /* not allowed, or not there */ } if (!this.on || this.page !== page) return;
    if (text) { this.his.value = text; this.submit(); } else { this.tell(this.W.noPaste); this.go(this.pasting); }
  }

  // ------------------------------------------------------------------ keys
  private typed(e: KeyboardEvent) {
    if (!this.busy) return; const code = e.code || e.key /* on a phone there is only that */, modifier = /^(Control|Alt|Meta|OS)/.test(code); if ((e.ctrlKey || e.altKey || e.metaKey) && !modifier) return; // a shortcut of the browser: copy and paste
    e.stopPropagation(); if (modifier || /^F\d/.test(code)) return; const field = document.activeElement === this.field ? this.field : document.activeElement === this.his ? this.his : null; if (!this.on) { e.preventDefault(); return; }
    this.use('kb'); const way = WAY[code]; if (field && (way ? !!way[0] && !(way[0] > 0 ? field.selectionStart === field.value.length : field.selectionEnd === 0) : !/^(Enter|NumpadEnter|Escape|Tab)$/.test(code))) return; // it belongs to the text
    e.preventDefault(); if (way) { this.walk(...way); return; } if (e.repeat && code !== 'Tab') return;
    if (code === 'Tab') { const L = this.rows().flat(); this.go(L[(L.indexOf(this.cur) + (e.shiftKey ? -1 : 1) + L.length) % L.length]); } else if (code === 'Escape') this.leave(); else if (/^(Enter|NumpadEnter|Space)$/.test(code)) this.push();
  }
  private rows(): Item[][] {
    const { near, far, create, letters: K, back } = this;
    switch (this.page) {
      case 'home': return [[near, far], [create], [this.typing, this.goIn], ...(this.hand === 'pad' ? [0, 1, 2].map((n) => K.slice(n * ROW, (n + 1) * ROW)) : []), [this.door, back]];
      case 'hand': return [[near, far], [create], [this.pasting], [this.paste, this.send], [back]];
      case 'wait': return [[this.link, this.short], [back]]; case 'give': return [[this.short], [this.pasting], [this.paste, this.send], [back]]; case 'reply': return [[this.short], [back]]; case 'fail': return [[this.next], [back]]; case 'link': return [[back]];
    }
  }
  private walk(x: number, y: number) { const to = step(this.rows(), this.cur, x, y); if (to) this.go(to); }
  private go(to: Item) { this.cur = to; this.focus(); }
  private focus() { const { el, box } = this.cur; if (document.activeElement !== el) el.focus({ preventScroll: true }); if (this.body.contains(box)) reveal(this.body, box); this.explain(); }
  private get awake() { return this.on && performance.now() >= this.since; }
  private push() { if (this.awake) this.cur.go(this.hand); }
  private press(cls: string, key: string, go: () => void): Item { const e = button(cls, key), it = item(e, 'press', go); e.onclick = () => { if (!this.awake) return; this.nav('mouse'); this.cur = it; go(); if (this.on) this.focus(); }; return it; }
  /** the ring around what has the focus is for keys, not for the mouse */
  private nav(how: 'keys' | 'mouse') { const { dataset } = this.box!; if (dataset.nav !== how) dataset.nav = how; }
  private use(dev: Dev) { this.nav('keys'); if (this.hand === dev) return; this.hand = dev; if (!this.rows().some((r) => r.includes(this.cur))) this.cur = this.typing; this.paint(); }

  // ------------------------------------------------------------------ what it looks like
  private build() {
    const { field: code, his, mine } = this, row = (...i: Item[]) => h('div', 'rm-row', ...i.map((x) => x.el)), opts = h('div', 'rm-opts', this.near.el, this.far.el); this.netName.id = 'rm-net'; attrs(opts, { role: 'radiogroup', 'aria-labelledby': 'rm-net' }); for (const o of [this.near, this.far]) attrs(o.el, { role: 'radio' });
    code.type = 'text'; attrs(code, { lang: 'en' /* a Turkish i would grow into İ */, autocomplete: 'off', autocapitalize: 'characters', autocorrect: 'off', spellcheck: false, enterkeyhint: 'go' }); for (const t of [his, mine]) { t.rows = 3; attrs(t, { autocomplete: 'off', autocapitalize: 'off', spellcheck: false }); } mine.readOnly = true; mine.onfocus = () => mine.select();
    code.oninput = () => { const v = tidy(code.value); if (v !== code.value.toUpperCase()) code.value = v; put(this.say, ''); }; his.oninput = () => put(this.say, '');
    const keys = h('div', 'rm-keys', ...this.letters.map((k) => k.el)), pulse = h('div', 'rm-pulse', h('i'), h('i')); pulse.setAttribute('aria-hidden', 'true'); this.big.lang = 'en';
    this.parts = { net: h('div', 'rm-net', h('div', 'rm-line', this.netName, opts), this.netNote, this.address), create: row(this.create), join: h('div', 'rm-row', code, this.goIn.el), keys, room: h('div', 'rm-room', this.big, row(this.link, this.short), this.left, this.inner), mine: h('div', 'rm-field', this.mineName, mine), his: h('div', 'rm-field', this.hisName, his, row(this.paste, this.send)), pulse, next: row(this.next) };
    const { net, create, join: enter, room, mine: ours, his: theirs, next } = this.parts; this.body.append(net, create, enter, keys, ours, room, theirs, pulse, next); this.title.id = 'rm-title'; this.say.setAttribute('role', 'status'); this.lead.setAttribute('aria-live', 'polite'); this.help.setAttribute('aria-hidden', 'true');
    const box = (this.box = h('div', 'rm off', h('section', 'rm-box', h('header', '', this.title, this.lead), this.body, this.say, h('footer', '', this.help, this.door.el, this.back.el)))); attrs(box, { role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'rm-title' }); (document.getElementById('hud') ?? document.body).append(box); void box.offsetWidth; // so that it comes in the first time as well
    const text = (e: Event) => /^(INPUT|TEXTAREA)$/.test((e.target as Element).tagName); box.addEventListener('pointerdown', (e) => e.stopPropagation()); box.addEventListener('mousedown', (e) => { if (!text(e)) e.preventDefault(); }); /* the browser leaves the focus where it is */ box.addEventListener('pointermove', (e) => { if (e.movementX || e.movementY) this.nav('mouse'); });
    box.addEventListener('focusin', (e) => { const it = this.on && this.rows().flat().find((i) => i.el === e.target); if (it && it !== this.cur) { this.cur = it; this.explain(); } }); // a click into a text, or a screen reader, takes the focus along
  }
  private show(page: Page, cur?: Item) {
    this.page = page; if (page === 'home' || page === 'hand') this.his.value = this.mine.value = ''; put(this.say, ''); this.body.scrollTop = 0; this.since = performance.now() + CALM; this.paint();
    this.go(cur ?? { home: this.create, hand: this.create, wait: this.link, give: this.short, reply: this.short, fail: this.next, link: this.back }[page]);
  }
  private paint() {
    const { W, box, page, wide, why } = this; if (!box) return; box.lang = lang(); Object.assign(box.dataset, { page, hand: this.hand }); for (const [part, pages] of Object.entries(PARTS)) this.parts[part as Part].hidden = !pages.includes(page); this.parts.keys.hidden ||= this.hand !== 'pad'; this.door.el.hidden = page !== 'home';
    put(this.title, W.title[page]); put(this.lead, page === 'link' ? (this.met ? W.linking : W.opening) : page !== 'fail' ? W.lead[page] : why === 'blocked' ? (this.outside ? W.why.far : W.why.near) : why === 'stop' ? '' : W.why[why]);
    put(this.netName, W.net); put(this.netNote, wide ? W.farNote : W.nearNote); put(this.address, W.address); for (const [it, on, name] of [[this.near, !wide, W.near], [this.far, wide, W.far]] as const) { put(it.el, name); it.el.classList.toggle('on', on); attrs(it.el, { 'aria-checked': on }); }
    put(this.create.el, page === 'hand' ? W.make : W.room); attrs(this.field, { 'aria-label': W.code, placeholder: W.code }); put(this.goIn.el, W.join); this.letters.forEach((k, i) => put(k.el, ALPHABET[i] ?? W.erase));
    put(this.big, spaced(this.code)); put(this.link.el, W.invite); put(this.short.el, W.copy); put(this.left, W.left(clock(this.time))); put(this.inner, W.inner); this.inner.hidden = !/^(localhost|127\.|\[::1\])/.test(location.hostname);
    const manual = page === 'give' || page === 'reply', at = this.short.el.parentElement; if (manual && at !== this.parts.mine) this.parts.mine.append(this.short.el); else if (page === 'wait' && at === this.parts.mine) this.link.el.after(this.short.el); // one button for both codes
    put(this.mineName, W.mine); attrs(this.mine, { 'aria-label': W.mine }); const his = W.his[page === 'give' ? 'give' : 'hand']; put(this.hisName, his); attrs(this.his, { 'aria-label': his }); put(this.paste.el, W.paste); put(this.send.el, W.send);
    put(this.next.el, why === 'service' ? W.door : why === 'wide' ? W.accept : W.again); put(this.door.el, W.door); put(this.back.el, page === 'home' || page === 'hand' || page === 'fail' ? W.back : W.cancel); this.explain();
  }
  private tell(text: string) { put(this.say, text); }
  /** the line of keys: only what they do right here */
  private explain() {
    const H = this.W.help, pad = this.hand === 'pad', erase = pad && this.page === 'home', what = [this.hand, erase, lang()].join(); if (what === this.told) return; this.told = what;
    const L: [string[], string][] = [[['←', '↑', '↓', '→'], H.walk], [[pad ? 'A' : 'Enter'], H.press], ...(erase ? [[['X'], H.erase] as [string[], string]] : []), [[pad ? 'B' : 'Esc'], H.back]];
    this.help.replaceChildren(...L.map(([keys, does]) => h('span', '', ...keys.map((k) => h('kbd', /^[ABX]$/.test(k) ? 'round' : '', k)), does)));
  }
}
