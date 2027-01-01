// The third page of the key editor (bindings.ts): whose buttons they are, ready-made layouts, attack and defence apart or together, what a long pass is, how the stick feels, and a picture of the device with everything that is on it. What is pressed lights up there, also while somebody only tries it out.
// It keeps nothing itself: binds.ts has the values, the editor the focus and the line of words. It is built when somebody turns to it for the first time, and moves only while it is on the screen.
import { TILT, type Binds, type Dev, type Preset } from '../core/binds.ts';
import { down, stick, type Act, type Controls } from '../core/input.ts';
import { lang, type Lang } from '../core/lang.ts';
import { keyName, keyNames } from './keycaps.ts';
import { art, attrs, button, h, put } from './menu.ts';

/** who holds which pad, and the pad itself: Controls */
export type Hands = Pick<Controls, 'look' | 'seatOf' | 'seats' | 'people'>;
export interface Host {
  /** whose keys the editor is about */ readonly dev: Dev; readonly who: number; aim(dev: Dev, who: number): void;
  say(text: string, warn?: boolean): void; /** what a man does with it, in short */ name(a: Act): string; /** something is different now */ changed(): void;
}
type Whose = 'kb' | 'p1' | 'p2'; type Together = 'whole' | 'apart'; type Long = 'through' | 'hard';
interface Words {
  whose: string; device: Record<Whose, string>; about: Record<Whose, string>; preset: string; presets: Record<Preset, string>; gives: Record<Preset, string>; none: string; halves: string; half: Record<Together, string>; parted: Record<Together, string>;
  long: string; longs: Record<Long, string>; held: Record<Long, string>; locked: string; dead: string; full: string; feels: Record<'dead' | 'full', string>; percent: (n: number) => string; tilt: (raw: string, out: string) => string;
  try: string; trying: string; tries: string; ended: string; free: string; hold: (deed: string) => string; run: string; stick: string; camera: string; pause: string; nobody: string; own: (n: number) => string; other: (n: number) => string; intro: string;
}
const SAY: Record<Lang, Words> = {
  tr: {
    whose: 'Kimin tuşları', device: { kb: 'Klavye', p1: 'Kumanda P1', p2: 'Kumanda P2' }, about: { kb: 'Klavyenin tek düzeni var, kimdeyse onundur.', p1: 'P1: tek kişide hangi kumandayı alırsan al, iki kişide birinci kumanda.', p2: 'P2: iki kişide ikinci kumanda. P1 klavyedeyse bağlı olan kumanda.' },
    preset: 'Düzen', presets: { same: 'P1 ile aynı', modern: 'Modern', classic: 'Klasik', custom: 'Özel' }, gives: { same: 'P2, P1 düzenini kullanıyor.', modern: 'Modern: hücum ve savunma tuşları birlikte.', classic: 'Klasik: A orta ve kayma, B şut ve pres, X pas, Y ara pası, RB çalım, LB oyuncu değiştir, RT depar.', custom: 'Kendi düzenin geri geldi.' }, none: 'Özel düzen, bir tuş değiştirdiğinde oluşur.',
    halves: 'Hücum ve savunma', half: { whole: 'Aynı tuşta', apart: 'Ayrı ayrı' }, parted: { whole: 'Bir tuş, top sendeyken ve değilken iki iş görür.', apart: 'Artık her işin tuşunu tek tek seçebilirsin, tuşlar kendi sekmesinde.' },
    long: 'Uzun pas', longs: { through: 'Ara pası', hard: 'Sert pas' }, held: { through: 'Pasa uzun basınca ara pası.', hard: 'Pasa uzun basınca sert ve düz pas.' }, locked: 'Sert pas için önce ara pasına ayrı bir tuş ver.', dead: 'Ölü bölge', full: 'Tam hız', feels: { dead: 'Çubuk bu kadar itilene dek oyuncu durur.', full: 'Çubuk bu kadar itilince oyuncu tam hızda koşar.' }, percent: (n) => `%${n}`, tilt: (raw, out) => `Çubuk ${raw}, hız ${out}`,
    try: 'TUŞLARI DENE', trying: 'BİTİR: START YA DA ESC', tries: 'Tuşlara bas, resimde yanar. Bitirmek için START ya da Esc.', ended: 'Deneme bitti.', free: 'boş', hold: (d) => `uzun: ${d}`, run: 'Koş, nişan al', stick: 'Sol çubuk, yön tuşları', camera: 'Kamera', pause: 'Duraklat', nobody: 'Kumanda bağlı değil', own: (n) => `${n}. kumanda`, other: (n) => `Resimde ${n}. kumanda`, intro: '← → ile değiştir. Bastığın tuş resimde yanar.',
  },
  en: {
    whose: 'Whose keys', device: { kb: 'Keyboard', p1: 'Gamepad P1', p2: 'Gamepad P2' }, about: { kb: 'The keyboard has one layout, for whoever plays on it.', p1: 'P1: any gamepad when you play alone, the first one with two players.', p2: 'P2: the second gamepad with two players. The only one if P1 has the keyboard.' },
    preset: 'Layout', presets: { same: 'Same as P1', modern: 'Modern', classic: 'Classic', custom: 'Custom' }, gives: { same: 'P2 uses the layout of P1.', modern: 'Modern uses paired attack and defense controls.', classic: 'Classic: A cross and slide, B shoot and press, X pass, Y through ball, RB trick, LB switch player, RT sprint.', custom: 'Your own layout is back.' }, none: 'A custom layout is made as soon as you change a key.',
    halves: 'Attack and defence', half: { whole: 'Same key', apart: 'Separate' }, parted: { whole: 'One key does two things, with the ball and without it.', apart: 'Now every action has a key of its own, change them on their tab.' },
    long: 'Long pass', longs: { through: 'Through ball', hard: 'Hard pass' }, held: { through: 'Hold pass for a through ball.', hard: 'Hold pass for a hard, straight pass.' }, locked: 'For a hard pass, first give the through ball a button of its own.', dead: 'Dead zone', full: 'Full speed', feels: { dead: 'The player stands still until the stick is pushed this far.', full: 'The player runs at full speed once the stick is pushed this far.' }, percent: (n) => `${n}%`, tilt: (raw, out) => `Stick ${raw}, speed ${out}`,
    try: 'TRY THE KEYS', trying: 'STOP: START OR ESC', tries: 'Press any key, it lights up in the picture. START or Esc to stop.', ended: 'Back to the settings.', free: 'free', hold: (d) => `hold: ${d}`, run: 'Run, aim', stick: 'Left stick, D-pad', camera: 'Camera', pause: 'Pause', nobody: 'No gamepad connected', own: (n) => `Gamepad ${n}`, other: (n) => `Showing gamepad ${n}`, intro: 'Change with ← →. What you press lights up in the picture.',
  },
};
const NAMES: Record<Whose, readonly [Dev, number]> = { kb: ['kb', 0], p1: ['pad', 0], p2: ['pad', 1] };
/** with the ball, without it; `change` is one of each */
const BALL: readonly Act[] = ['pass', 'through', 'shoot', 'lob', 'trick', 'change', 'dummy'], GUARD: readonly Act[] = ['tackle', 'slide', 'switch', 'change'];

/** a pad from above. Everything that can be pressed has its number of the standard mapping */
const face = (n: number, x: number, y: number, c: string) => `<g data-b="${n}"><circle cx="${x}" cy="${y}" r="11"/><text x="${x}" y="${y + 4.4}">${c}</text></g>`, way = (n: number, a: number) => `<path data-b="${n}" d="M-6-5.6V-17a2.6 2.6 0 0 1 2.6-2.6h6.8A2.6 2.6 0 0 1 6-17v11.4L0 0z" transform="translate(126 134) rotate(${a})"/>`;
const shoulder = (low: number, high: number, x: number, flip: string) => `<g data-b="${high}"><path d="M70 45q-2-31 26-36 17-2 20 12l3 20z"${flip}/><text x="${x}" y="30">${high === 6 ? 'LT' : 'RT'}</text></g><g data-b="${low}"><path d="M56 68q6-24 36-28l40-2v22l-60 14z"${flip}/><text x="${x - (low === 4 ? 2 : -2)}" y="52">${low === 4 ? 'LB' : 'RB'}</text></g>`;
const thumb = (n: number, x: number, y: number) => `<g data-b="${n}"><circle class="well" cx="${x}" cy="${y}" r="23"/><g class="thumb"><circle cx="${x}" cy="${y}" r="16"/><circle class="dip" cx="${x}" cy="${y}" r="9.5"/></g></g>`;
const PICTURE = `<svg viewBox="0 0 320 222" aria-hidden="true">${shoulder(4, 6, 96, '')}${shoulder(5, 7, 224, ' transform="matrix(-1 0 0 1 320 0)"')}<path class="body" d="M94 56q22-8 42 0h48q20-8 42 0c36 6 56 48 69 104 9 40-7 57-26 52-20-5-31-30-47-46H98c-16 16-27 41-47 46-19 5-35-12-26-52C38 104 58 62 94 56z"/><circle class="gem" cx="160" cy="74" r="8.5"/>${thumb(10, 90, 96)}${thumb(11, 194, 134)}${way(12, 0)}${way(15, 90)}${way(13, 180)}${way(14, 270)}<g data-b="8"><rect x="134" y="92" width="15" height="8.4" rx="4.2"/></g><g data-b="9"><rect x="171" y="92" width="15" height="8.4" rx="4.2"/></g>${face(3, 230, 74, 'Y')}${face(2, 208, 96, 'X')}${face(1, 252, 96, 'B')}${face(0, 230, 118, 'A')}</svg>`;
/** what stands beside it: the left hand and the right hand from top to bottom. -1 = the stick and the cross, they only run */
const SIDES = [[6, 4, -1, 10, 8], [7, 5, 3, 2, 1, 0, 11, 9]] as const;
/** the part of a keyboard where the hands are */
const KEYBOARD: readonly (readonly string[])[] = [[...'1234567890'].map((n) => 'Digit' + n), [...[...'QWERTYUIOP'].map((c) => 'Key' + c), 'BracketLeft', 'BracketRight'], [...[...'ASDFGHJKL'].map((c) => 'Key' + c), 'Semicolon', 'Quote'], ['ShiftLeft', ...[...'ZXCVBNM'].map((c) => 'Key' + c), 'Comma', 'Period', 'ShiftRight'], ['Space', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight']];

/** one line of the settings. `el` = what has the focus */
interface Row { e: HTMLElement; el(): HTMLElement; turn(by: number): void; go(): void; draw(): void }
/** a key in the picture and the words that belong to it */
interface Tag { e: HTMLElement; ball: HTMLElement; guard: HTMLElement; long: HTMLElement }

export class LayoutPage {
  readonly e: HTMLElement; /** everything that is pressed only lights up */ trying = false;
  private binds: Binds; private host: Host; private hands: Hands | null; private W: Words = SAY[lang()]; private rows: Row[]; private frame = 0; private lit = ''; private seen = '';
  private pic = art('pic', PICTURE); private spots = new Map<number, SVGElement>(); private tags = new Map<number, Tag>(); private thumbs: SVGElement[]; private pad: HTMLElement; private state = h('p', 'state');
  private kb = h('div', 'keys'); private keys = new Map<string, HTMLElement[]>(); private held = new Set<string>(); private scope: HTMLElement; private dot: SVGElement; private rings: SVGElement[]; private speed = h('span');

  constructor(binds: Binds, host: Host, hands: Hands | null) {
    this.binds = binds; this.host = host; this.hands = hands; const B = binds, on = () => [host.dev, host.who] as const, isPad = () => host.dev === 'pad';
    const whose = this.pick<Whose>('whose', () => ['kb', 'p1', 'p2'], () => (host.dev === 'kb' ? 'kb' : host.who ? 'p2' : 'p1'), (v) => { host.aim(...NAMES[v]); host.say(this.W.about[v]); }, (v) => this.W.device[v]);
    const preset = this.pick<Preset>('preset', () => (['same', 'modern', 'classic', 'custom'] as const).filter((p) => p === 'custom' || B.has(host.dev, p, host.who)), () => B.preset(...on()), (v) => { if (!B.has(host.dev, v, host.who)) { host.say(this.W.none, true); return; } B.choose(host.dev, v, host.who); this.told(this.W.gives[v]); }, (v) => this.W.presets[v], (v) => B.has(host.dev, v, host.who));
    const halves = this.pick<Together>('halves', () => ['whole', 'apart'], () => (B.split(...on()) ? 'apart' : 'whole'), (v) => { B.part(host.dev, v === 'apart', host.who); this.told(this.W.parted[v]); }, (v) => this.W.half[v]);
    const long = this.pick<Long>('long', () => ['through', 'hard'], () => (B.long(host.who) ? 'through' : 'hard'), (v) => { if (v === 'hard' && !B.direct(host.who)) { host.say(this.W.locked, true); return; } B.setLong(v === 'through', host.who); this.told(this.W.held[v]); }, (v) => this.W.longs[v], (v) => v === 'through' || B.direct(host.who), isPad);
    const go = button('main go', 'try'), test: Row = { e: h('div', 'opt one', go), el: () => go, turn: () => {}, go: () => this.test(!this.trying), draw: () => put(go, this.trying ? this.W.trying : this.W.try) }; go.onclick = () => test.go();
    this.scope = art('scope', '<svg viewBox="-1.12 -1.12 2.24 2.24" aria-hidden="true"><circle class="rim" r="1"/><circle class="full" r=".95"/><circle class="dead" r=".2"/><circle class="dot" r=".13"/></svg>'); this.rings = ['.dead', '.full'].map((s) => this.scope.querySelector<SVGElement>(s)!); this.dot = this.scope.querySelector<SVGElement>('.dot')!;
    const feel = h('div', 'opt feel', this.scope, this.speed), rows = [whose, preset, halves, long, this.level('dead', isPad), this.level('full', isPad)]; this.rows = [...rows, test];
    for (const e of this.pic.querySelectorAll<SVGElement>('[data-b]')) this.spots.set(+e.dataset.b!, e); this.thumbs = [...this.pic.querySelectorAll<SVGElement>('.thumb')];
    const sides = SIDES.map((L) => h('div', 'side', ...L.map((n) => { const cap = h('kbd', n < 0 || (n > 7 && n !== 10 && n !== 11) ? 'cap edge thin' : n < 4 ? 'cap round' : 'cap edge', n < 0 ? '✥' : keyName('pad', String(n))), t = this.tag(cap); this.tags.set(n, t); return t.e; })));
    this.pad = h('div', 'pad', sides[0], h('div', 'mid', this.pic, this.state), sides[1]); this.e = h('div', 'plan', h('div', 'opts', ...rows.map((r) => r.e), feel, test.e), h('div', 'view', this.pad, this.kb));
  }
  /** the words that belong to one key */
  private tag(...caps: HTMLElement[]): Tag { const ball = h('b'), long = h('small'), guard = h('em'); return { e: h('div', 'tag-of', h('span', 'caps', ...caps), h('span', 'does', ball, long, guard)), ball, guard, long }; }

  // ------------------------------------------------------------------ the settings
  private line(key: string, control: HTMLElement) { const name = h('span', 'what'); name.id = `bd-${key}`; const e = h('div', 'opt', name, control); e.dataset.row = key; return { e, name }; }
  private title(key: string) { const W = this.W; return { whose: W.whose, preset: W.preset, halves: W.halves, long: W.long, dead: W.dead, full: W.full }[key]!; }
  /** a few choices side by side. Those that cannot be had now are still there and say why */
  private pick<T extends string>(key: string, all: () => readonly T[], get: () => T, set: (v: T) => void, word: (v: T) => string, may: (v: T) => boolean = () => true, there = () => true): Row {
    const made = new Map<T, HTMLButtonElement>(), group = h('div', 'picks'), { e, name } = this.line(key, group); attrs(group, { role: 'radiogroup', 'aria-labelledby': name.id });
    const to = (v: T) => { if (v !== get()) set(v); this.draw(); el().focus({ preventScroll: true }); }, el = () => made.get(get())!, draw = () => {
      e.hidden = !there(); put(name, this.title(key)); const now = get(), V = all(); for (const v of V) if (!made.has(v)) { const b = button('pick', v); b.setAttribute('role', 'radio'); b.onclick = () => to(v); made.set(v, b); }
      group.replaceChildren(...V.map((v) => made.get(v)!)); for (const v of V) { const b = made.get(v)!; put(b, word(v)); b.classList.toggle('on', v === now); b.tabIndex = v === now ? 0 : -1; attrs(b, { 'aria-checked': v === now, 'aria-disabled': may(v) ? null : true }); }
    };
    return { e, el, draw, turn: (by) => { const V = all(), v = V[V.indexOf(get()) + by]; if (v !== undefined) to(v); }, go: () => { const V = all().filter(may); to(V[(V.indexOf(get()) + 1) % V.length]); } };
  }
  /** one end of the stick */
  private level(end: 'dead' | 'full', there: () => boolean): Row {
    const rail = h('span', 'rail', h('i')), num = h('span', 'num'), el = h('div', 'level', rail, num), { e, name } = this.line(end, el), [least, most] = TILT[end], { binds, host } = this; el.tabIndex = 0; attrs(el, { role: 'slider', 'aria-labelledby': name.id, 'aria-valuemin': least * 100, 'aria-valuemax': most * 100 });
    const set = (v: number) => { binds.setTilt(end, Math.round(v / TILT.STEP) * TILT.STEP, host.who); this.told(this.W.feels[end]); this.draw(); }; let held = false; const slide = (x: PointerEvent) => { const r = rail.getBoundingClientRect(); set(least + Math.min(1, Math.max(0, (x.clientX - r.left) / (r.width || 1))) * (most - least)); };
    el.addEventListener('pointerdown', (x) => { if (x.button) return; held = true; el.setPointerCapture?.(x.pointerId); slide(x); }); el.addEventListener('pointermove', (x) => { if (held) slide(x); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(t, () => { held = false; });
    return { e, el: () => el, go: () => host.say(this.W.feels[end]), turn: (by) => set(binds.tilt(end, host.who) + by * TILT.STEP), draw: () => { e.hidden = !there(); const v = binds.tilt(end, host.who), n = Math.round(v * 100); put(name, this.title(end)); put(num, this.W.percent(n)); el.style.setProperty('--v', String((v - least) / (most - least))); attrs(el, { 'aria-valuenow': n, 'aria-valuetext': this.W.percent(n) }); } };
  }
  private told(text: string) { this.host.changed(); this.host.say(text); }
  /** all keys only light up, until START or Esc */
  test(on: boolean) { if (on === this.trying) return; if (on) this.live(); /* the button that has started it is down already and not worth a word */ this.trying = on; this.e.classList.toggle('trying', on); this.host.say(on ? this.W.tries : this.W.ended); this.draw(); (on ? (this.host.dev === 'pad' ? this.pad : this.kb) : this.rows.at(-1)!.e).scrollIntoView?.({ block: 'nearest' }); /* in a small window they are not on the screen together */ }
  /** the window has lost the keyboard: nobody hears any more what is let go */
  rest() { this.test(false); for (const c of [...this.held]) this.key(c, false); }

  // ------------------------------------------------------------------ for the editor
  /** the lines the focus walks through */ lines(): HTMLElement[][] { return this.rows.filter((r) => !r.e.hidden).map((r) => [r.el()]); }
  private at(e: Element | null) { return this.rows.find((r) => r.e.contains(e)); }
  /** ← and → on what has the focus, or Enter. False = there is nothing of this page */
  turn(e: Element | null, by: number) { const r = this.at(e); r?.turn(by); return !!r; } go(e: Element | null) { const r = this.at(e); r?.go(); return !!r; }
  get intro() { return this.W.intro; }
  /** a key of the keyboard goes down or up */
  key(code: string, on: boolean) { if (on) this.held.add(code); else this.held.delete(code); for (const e of this.keys.get(code) ?? []) e.classList.toggle('on', on); if (on && this.trying && this.host.dev === 'kb') this.host.say(this.tells(keyName('kb', code), this.binds.keyMap[code])); }
  /** it is on the screen from now on, or not any more */
  show(on: boolean) { cancelAnimationFrame(this.frame); if (!on) { this.trying = false; this.e.classList.remove('trying'); for (const c of [...this.held]) this.key(c, false); return; } this.draw(); const step = () => { this.frame = requestAnimationFrame(step); this.live(); }; step(); }
  /** everything as it is now, also in another language */
  draw() { this.W = SAY[lang()]; for (const r of this.rows) r.draw(); const pad = this.host.dev === 'pad'; this.pad.hidden = this.scope.parentElement!.hidden = !pad; this.kb.hidden = pad; this.seen = ''; if (pad) this.drawPad(); else this.drawKeys(); }

  // ------------------------------------------------------------------ the picture
  private does(L: readonly Act[] = []) { const name = (a: Act, half: Act) => this.host.name(a === 'change' ? half : a), say = (H: readonly Act[], half: Act) => L.filter((a) => H.includes(a)).map((a) => name(a, half)).join(', '); return L.includes('sprint') ? { ball: this.host.name('sprint'), guard: '' } : { ball: say(BALL, 'trick'), guard: say(GUARD, 'switch') }; }
  private fill(t: Tag, L: readonly Act[] | undefined, long = '') { const { ball, guard } = this.does(L); put(t.ball, ball || (guard ? '' : this.W.free)); put(t.guard, guard); put(t.long, long); t.e.classList.toggle('none', !ball && !guard); return { ball: !!ball, guard: !!guard }; }
  private tells(key: string, L?: readonly Act[]) { const { ball, guard } = this.does(L); return `${key}: ${[ball, guard].filter(Boolean).join(' / ') || (L?.length ? this.W.run : this.W.free)}`; }
  private drawPad() {
    const { W, host, binds } = this, { map, hold, dead, full } = binds.fit(host.who); for (const [n, t] of this.tags) {
      if (n < 0 || n === 8 || n === 9) { put(t.ball, n < 0 ? W.run : n === 8 ? W.camera : W.pause); put(t.long, n < 0 ? W.stick : ''); continue; }
      const L = map[n], is = this.fill(t, L, L?.includes('pass') ? W.hold(hold ? host.name('through') : W.longs.hard) : ''); const e = this.spots.get(n); e?.classList.toggle('ball', is.ball); e?.classList.toggle('guard', is.guard);
    }
    [dead, full].forEach((r, i) => this.rings[i].setAttribute('r', String(r)));
  }
  private drawKeys() {
    const M = this.binds.keyMap, L = new Map<string, string[]>(), key = (code: string, cls: string) => { const e = h('kbd', cls, keyName('kb', code)); this.keys.set(code, [...(this.keys.get(code) ?? []), e]); return e; }; this.keys.clear(); for (const [k, a] of Object.entries(M)) if (!/^Arrow/.test(k)) L.set(a.join(), [...(L.get(a.join()) ?? []), k]);
    const board = KEYBOARD.map((R) => h('div', '', ...R.map((k) => { const is = this.does(M[k]); return key(k, `k ${k === 'Space' ? 'space' : k.startsWith('Shift') ? 'shift' : ''} ${is.ball ? 'ball' : ''} ${is.guard ? 'guard' : ''}`); }))), order = (a: readonly Act[]) => { const i = [...BALL, ...GUARD, 'sprint'].indexOf(a[0]); return i < 0 ? 99 : i; };
    const all = [...L.values()].sort((a, b) => order(M[a[0]]) - order(M[b[0]])).map((K) => { const t = this.tag(...keyNames('kb', K).map((n) => h('kbd', 'cap', n))); this.fill(t, M[K[0]]); for (const k of K) this.keys.set(k, [...(this.keys.get(k) ?? []), t.e]); return t.e; }), run = this.tag(...['←', '↑', '↓', '→'].map((k) => h('kbd', 'cap thin', k))); put(run.ball, this.W.run); this.kb.replaceChildren(h('div', 'board', ...board), h('div', 'side', ...all, run.e)); for (const c of this.held) for (const e of this.keys.get(c) ?? []) e.classList.add('on');
  }
  /** once per picture: what is pressed on the pad, and where its sticks are. Only what is different is written */
  private live() {
    if (this.host.dev === 'kb') return; const { W, host, hands } = this, who = host.who, P = hands?.look(who) ?? null, own = !!P && !!hands && who < hands.people && hands.seats[who].pad === P.index, on = P ? P.buttons.flatMap((b, i) => (down(b, i) ? [i] : [])) : [], now = on.join(), { map, dead, full } = this.binds.fit(who);
    const state = `P${who + 1} · ${!P ? W.nobody : (own ? W.own : W.other)(P.index + 1)}`; if (state !== this.seen) { this.seen = state; put(this.state, state); this.state.classList.toggle('two', !!who); }
    if (now !== this.lit) {
      const was = this.lit.split(','), fresh = on.find((i) => !was.includes(String(i))); this.lit = now; for (const [n, e] of this.spots) e.classList.toggle('on', on.includes(n)); for (const [n, t] of this.tags) if (n >= 0) t.e.classList.toggle('on', on.includes(n));
      if (this.trying && fresh !== undefined) host.say(fresh === 8 ? `SELECT: ${W.camera}` : this.tells(keyName('pad', String(fresh)), map[fresh]));
    }
    const [x = 0, z = 0, u = 0, v = 0] = P?.axes ?? [], move = (e: SVGElement, a: number, b: number) => { const t = `translate(${a.toFixed(2)} ${b.toFixed(2)})`; if (e.getAttribute('transform') !== t) e.setAttribute('transform', t); }, m = Math.hypot(x, z), k = 1 / Math.max(1, m), out = Math.hypot(...stick(x, z, dead, full)), pc = (n: number) => W.percent(Math.round(n * 100));
    move(this.thumbs[0], x * 8, z * 8); move(this.thumbs[1], u * 8, v * 8); move(this.dot, x * k, z * k); this.dot.classList.toggle('on', out > 0); this.dot.classList.toggle('max', out >= 1); put(this.speed, W.tilt(pc(m * k), pc(out))); this.tags.get(-1)!.e.classList.toggle('on', out > 0 || on.some((i) => i > 11 && i < 16));
  }
}
