// node tools/preferences.ts - the settings on a page made of cardboard, with the real controls, title screen, key editor, goal video and everything that remembers behind them: every row with keys, pad and mouse, what is kept and what is not, a match that stands still, reset, two languages. The same in Chrome, and how it looks: tools/preferences.mjs
import { registerHooks } from 'node:module';
import { LANGS as VOICES, loadLang, loadLevels, PARTS as LEVELS, saveLang, saveLevels, toLevel, type Lang as Tongue, type Part } from '../src/audio/settings.ts';
import { Binds } from '../src/core/binds.ts';
import { Controls, type From } from '../src/core/input.ts';
import { lang, setLang, type Lang } from '../src/core/lang.ts';
import { Rng } from '../src/core/math.ts';
import { newCup } from '../src/cup.ts';
import { Tactics } from '../src/formations.ts';
import { QuickMatch } from '../src/match.ts';
import { dress } from '../src/player/wardrobe.ts';
import { CAMERAS, DEFAULTS, Preferences, QUALITIES, type Key, type Values } from '../src/preferences.ts';
import { PARTS as SCENES, Presentation } from '../src/presentation.ts';

let bad = 0; const DT = 1 / 60;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);

// ------------------------------------------------------------------ a page made of cardboard: order of events, focus only on what can be seen and used, and a clock that only runs when it is told to
type Hear = { type: string; f: (e: any) => void; first: boolean };
class Target { ears: Hear[] = []; addEventListener(type: string, f: (e: any) => void, first = false) { this.ears.push({ type, f, first }); } }
class Leaf { parent: Card | null = null; data: string; constructor(data: string) { this.data = data; } get textContent() { return this.data; } }
class Card extends Target {
  parent: Card | null = null; kids: (Card | Leaf)[] = []; cls = new Set<string>(); dataset: Record<string, string> = {}; attrs: Record<string, string> = {}; id = ''; lang = ''; type = ''; tabIndex = 0; scrollTop = 0; hidden = false; inert = false; disabled = false; markup = ''; onclick: ((e: any) => void) | null = null; tag: string;
  style: Record<string, unknown> = { setProperty: (k: string, v: string) => { this.style[k] = v; } }; offsetWidth = 9;
  constructor(tag: string) { super(); this.tag = tag; made++; }
  get className() { return [...this.cls].join(' '); } set className(x: string) { this.cls = new Set(x.split(' ').filter(Boolean)); }
  get classList() { const c = this.cls; return { add: (x: string) => c.add(x), remove: (x: string) => c.delete(x), contains: (x: string) => c.has(x), toggle: (x: string, on = !c.has(x)) => (on ? c.add(x) : c.delete(x)) }; }
  get textContent(): string { return this.kids.map((k) => k.textContent).join(''); } set textContent(x: string) { this.replaceChildren(x); }
  /** drawings only: words that arrive as markup would be a mistake */ set innerHTML(x: string) { if (!x.startsWith('<svg')) throw new Error('innerHTML: ' + x); this.replaceChildren(); this.markup = x; }
  append(...K: (Card | Leaf | string)[]) { for (const k of K) { const n = typeof k === 'string' ? new Leaf(k) : k; if (n.parent) n.parent.kids = n.parent.kids.filter((x) => x !== n); n.parent = this; this.kids.push(n); } }
  insertBefore(k: Card, at: Card) { this.append(k); this.kids.pop(); this.kids.splice(this.kids.indexOf(at), 0, k); return k; }
  replaceChildren(...K: (Card | Leaf | string)[]) { for (const k of this.kids) k.parent = null; this.kids = []; this.append(...K); settle(); }
  get children() { return this.kids.filter((k): k is Card => k instanceof Card); } get lastElementChild() { return this.children.at(-1) ?? null; } get parentElement() { return this.parent; }
  setAttribute(k: string, v: string) { this.attrs[k] = v; if (k === 'tabindex') this.tabIndex = +v; } getAttribute(k: string) { return this.attrs[k] ?? null; } removeAttribute(k: string) { delete this.attrs[k]; }
  get path(): Card[] { return [this, ...(this.parent?.path ?? [])]; } get all(): Card[] { return this.children.flatMap((k) => [k, ...k.all]); } contains(x: unknown) { return x instanceof Card && x.path.includes(this); }
  get shown() { return this.path.at(-1) === body && !this.path.some((e) => e.hidden || e.cls.has('off')); } get usable() { return this.shown && !this.disabled && !this.path.some((e) => e.inert); } get takes() { return this.tag === 'button' || 'tabindex' in this.attrs; }
  closest(s: string) { return this.path.find((e) => e.cls.has(s.slice(1))) ?? null; } find(s: string) { return this.all.filter((e) => (s[0] === '.' ? e.cls.has(s.slice(1)) : e.dataset.k === s)); } querySelector(s: string) { return this.find(s)[0] ?? null; }
  focus() { if (this.usable && this.takes && doc.activeElement !== this) { doc.activeElement = this; fire(this, 'focusin'); } } blur() { if (doc.activeElement === this) doc.activeElement = body; } click() { press(this); }
  /** a rail from 100 to 300, everything else is of no size */ getBoundingClientRect() { return this.cls.has('pf-rail') ? { left: 100, width: 200, top: 0, bottom: 0, height: 0 } : { left: 0, width: 0, top: 0, bottom: 0, height: 0 }; }
}
let made = 0, ms = 1000, plugged: object[] = [], query = '', kept = new Map<string, string>(), shut = false, writes = 0, clocks: { at: number; f: () => void; id: number }[] = [], ids = 0;
const win = new Target(), body = new Card('body'), doc = { activeElement: body, body, createElement: (t: string) => new Card(t) };
/** what had the focus is gone: the browser gives it to the page */ const settle = () => { if (doc.activeElement !== body && !doc.activeElement.usable) doc.activeElement = body; };
const fire = (to: Card, type: string, o: object = {}) => { // window, then down to the target, then up again
  const e = { type, target: to, stopped: false, kept: false, repeat: false, key: '', shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, detail: 0, movementX: 0, movementY: 0, button: 0, pointerId: 1, clientX: 0, stopPropagation() { this.stopped = true; }, preventDefault() { this.kept = true; }, ...o }, up: Target[] = [...to.path, win];
  for (const [L, first] of [[[...up].reverse(), true], [up, false]] as const) for (const t of L) { if (e.stopped) return e; if (!first && type === 'click') (t as Card).onclick?.(e); for (const h of t.ears) if (h.type === type && h.first === first) h.f(e); } return e;
};
const pad = (index: number) => { const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes = [0, 0, 0, 0]; return { index, connected: true, mapping: 'standard', axes, buttons, set(i: number, on: boolean) { buttons[i].pressed = on; buttons[i].value = +on; } }; }; type Pad = ReturnType<typeof pad>;
Object.assign(globalThis, {
  document: doc, addEventListener: win.addEventListener.bind(win), innerWidth: 1600, innerHeight: 900, setTimeout: (f: () => void, t = 0) => { clocks.push({ at: ms + t, f, id: ++ids }); return ids; }, clearTimeout: (id: number) => { clocks = clocks.filter((c) => c.id !== id); }, /** only the match with a friend has one, and none is played here */ setInterval: () => 0,
  localStorage: { getItem: (k: string) => { if (shut) throw new Error('kapalı'); return kept.get(k) ?? null; }, setItem: (k: string, v: string) => { if (shut) throw new Error('kapalı'); writes++; kept.set(k, v); } }, location: { get search() { return query; } },
});
const browser = { language: 'tr-TR', getGamepads: () => plugged }; Object.defineProperty(globalThis, 'navigator', { value: browser, configurable: true }); performance.now = () => ms;
/** time goes by */ const wait = (t: number) => { const end = ms + t; for (;;) { const c = clocks.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0]; if (!c) break; ms = Math.max(ms, c.at); clocks = clocks.filter((x) => x !== c); c.f(); } ms = end; };
/** can this browser make a goal video? */ const movies = (on: boolean, secure = true) => { for (const k of ['VideoEncoder', 'VideoFrame', 'AudioEncoder', 'AudioData', 'AudioWorkletNode']) if (on) (globalThis as any)[k] = class {}; else delete (globalThis as any)[k]; (globalThis as any).isSecureContext = secure; };
/** the browser clicks the button that has the focus on Enter and Space, unless somebody has prevented it */
const press = (e: Card, detail = 0) => fire(e, 'click', { detail }), key = (code: string, o: object = {}) => { const e = fire(doc.activeElement, 'keydown', { code, ...o }); if (code === 'Enter' && !e.kept && doc.activeElement.tag === 'button') press(doc.activeElement); return e; }, lift = (code: string) => { const e = fire(doc.activeElement, 'keyup', { code }); if (code === 'Space' && !e.kept && doc.activeElement.tag === 'button') press(doc.activeElement); }, tap = (...codes: string[]) => { for (const c of codes) { key(c); lift(c); } };
/** the mouse: whatever is hidden cannot be hit */
const click = (e: Card) => { if (!e.usable) { fire(e.path.find((x) => x.usable) ?? body, 'click', { detail: 1 }); return; } fire(e, 'pointermove', { movementX: 3 }); fire(e, 'pointerdown'); if (!fire(e, 'mousedown').kept) (e.path.find((x) => x.takes) ?? body).focus(); fire(e, 'pointerup'); press(e, 1); };

registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) }); const { TEAMS } = await import('../src/player/kit.ts'), { Bindings } = await import('../src/ui/bindings.ts'), { Lobby } = await import('../src/ui/lobby.ts'), { Settings } = await import('../src/ui/settings.ts'), { SETTING_WORDS } = await import('../src/ui/settingwords.ts'), { Saver } = await import('../src/video/saver.ts'), { Duel } = await import('../src/net/duel.ts'), { Training } = await import('../src/training/training.ts');
const store = (k: string, v?: string) => { try { if (v !== undefined) localStorage.setItem(k, v); return localStorage.getItem(k); } catch { return null; } };
type Helper = 'auto' | 'pass' | 'change' | 'land' | 'hints'; const HELPERS: readonly Helper[] = ['auto', 'pass', 'change', 'land', 'hints'];
/** something that keeps to the contract of `Game.guides` */
const helpers = () => { const g = { now: Object.fromEntries(HELPERS.map((k) => [k, kept.get('sd.' + k) !== '0'])) as Record<Helper, boolean>, set(k: Helper, v: boolean) { g.now = { ...g.now, [k]: v }; store('sd.' + k, v ? '1' : '0'); }, toggle(k: Helper) { g.set(k, !g.now[k]); } }; return g; };

/** the game as far as the settings know it, wired like app.ts. A visit: `kept` is what the browser remembers, `ways` = with the real buttons of the friend and the training, which nobody opens here */
const visit = (o: { query?: string; store?: Record<string, string>; pads?: Pad[]; guides?: boolean; ways?: boolean; lang?: Lang; quality?: Values['quality'] } = {}) => {
  win.ears.length = 0; clocks = []; body.replaceChildren(); doc.activeElement = body; query = o.query ?? ''; if (o.store) kept = new Map(Object.entries(o.store)); setLang(o.lang ?? 'tr'); plugged = o.pads ?? []; ms += 5000;
  const root = new Card('div'), tt = new Card('div'); tt.cls.add('tt'); tt.hidden = true; root.append(tt); body.append(root); const el = root as unknown as HTMLElement;
  const g = { started: 0, busy: false, paused: false, held: null as { paused: boolean } | null, heard: [] as string[], samples: [] as string[], ticks: 0, rebuilt: 0, opened: 0, closed: 0 };
  const vol = loadLevels(), sound = { lang: loadLang(), level: (p: Part) => vol[p], setLang(l: Tongue) { saveLang(l); sound.lang = l; }, setLevel(p: Part, v: number) { vol[p] = toLevel(v, vol[p]); saveLevels(vol); } };
  const prefs = new Preferences(store, query), presentation = new Presentation(store, query), video = new Saver(el, () => null, store, query), guides = o.guides ? helpers() : undefined, match = new QuickMatch(TEAMS.length, store, query), tactics = new Tactics(store), B = new Binds((v) => store('sd.keys', v)), C = new Controls(), free = () => !g.started && !g.busy;
  const E: InstanceType<typeof Bindings> = new Bindings(el, B, () => free() && !S.busy), S: InstanceType<typeof Settings> = new Settings(el, {
    prefs, sound, presentation, guides, quality: o.quality ?? prefs.now.quality, video: { get on() { return video.on; }, get able() { return video.able; }, set: (on) => { store('sd.video', on ? '1' : '0'); video.set(on); } },
    can: () => (g.started ? !g.held && !g.busy : free() && !E.busy), playing: () => !!g.started, live: () => !!g.started && !g.held?.paused, pads: () => C.count, rebuild: () => g.rebuilt++, tick: () => g.ticks++, sample: (w) => g.samples.push(w),
  });
  const never = { can: () => false }, open = () => {}, ways = o.ways ? { online: { launch: new Duel(el, never as any).launch, open }, training: { launch: new Training(el, { ...never, binds: B, store, seat: C.seats[0], title: tt } as any).launch, open } } : {};
  const L = new Lobby(tt as unknown as HTMLElement, { match, tactics, launch: E.launch, keys: (d) => E.open(d), settings: { launch: S.launch, open: (d) => S.open(d) }, ...ways, can: () => free() && !E.busy && !S.busy, start: () => { if (C.ready && !E.busy && !S.busy) { g.started++; L.close(); } }, tick: () => g.ticks++ });
  const show = () => { const tie = match.fixture(newCup()); C.people = tie.people === 'single' ? 1 : 2; E.plugged(C.count, C.strange); L.show({ tie, sky: 1, teams: dress(TEAMS[tie.home], TEAMS[tie.away], false, TEAMS.map((t) => t.gk)), cup: newCup(), best: 0, titles: 0, seats: C.playing.map(({ pad, ready }) => ({ pad, ready })), pads: C.count, strange: C.strange }); S.refresh(); };
  video.changed = () => S.refresh(); E.closed = () => L.refocus(); S.opened = () => { g.opened++; if (g.started) { g.held = { paused: g.paused }; g.paused = true; } }; S.closed = () => { g.closed++; if (!g.started) { L.refocus(); return; } C.wear(B.keyMap, B.padMap); g.paused = g.held!.paused; g.held = null; };
  match.onChange(show); C.onKey = (c: string, from: From) => { if (S.hear(c, from) || E.hear(c, from)) return; if (g.started) g.heard.push(c); else if (c !== 'Blur') L.key(c, from); }; C.onSeats = show; C.wear(B.keyMap, B.padMap); show(); L.open(); C.poll(DT);
  const all = () => root.find('.pf')[0], one = (s: string) => all().find(s)[0], row = (k: string) => all().find('.pf-row').find((e) => e.dataset.row === k)!, step = () => { C.poll(DT); wait(1000 * DT); };
  const at = () => { const e = doc.activeElement; return e === body ? '-' : e.cls.has('lb-club') ? (e.closest('.rival') ? 'rival' : 'home') : e.cls.has('bd-go') ? 'keys' : e.closest('.pf-row')?.dataset.row ?? e.dataset.k ?? '?'; }, topic = () => all().find('.pf-tab').find((e) => e.cls.has('on'))!.dataset.k;
  const P = {
    g, root, tt, S, E, L, C, B, prefs, presentation, sound, video, guides, match, tactics, one, row, at, topic, step, all, calm: () => wait(400), opt: (k: string, v: string | number) => row(k).find('.pf-opt').find((e) => e.dataset.k === String(v))!, rows: () => all().find('.pf-row').filter((e) => e.shown).map((e) => e.dataset.row), note: (k: string) => row(k).find('.pf-note')[0].textContent, say: () => one('.pf-say').textContent,
    /** a button of the first pad goes down and up */ push: (...N: number[]) => { const p = plugged[0] as Pad; for (const i of N) { p.set(i, true); C.poll(DT); p.set(i, false); C.poll(DT); } }, open: () => { tap('F3'); wait(400); },
    /** to a topic and a row of it, with the keys */ go: (t: string, k: string) => { for (let i = 0; i < 4 && topic() !== t; i++) tap('PageDown'); for (let i = 0; i < 12 && at() !== t; i++) tap('ArrowUp'); for (let i = 0; i < 12 && at() !== k; i++) tap('ArrowDown'); return at() === k; },
  }; return P;
};
/** the keys of the browser's memory that are ours, as they are now */ const memory = () => Object.fromEntries([...kept].sort()), of = (k: string) => kept.get(k);
movies(true);

// ------------------------------------------------------------------
head('1. TERCİHLER VE KAYIT');
{
  kept = new Map(); writes = 0; const p = new Preferences(store, ''); check('ilk ziyaret: varsayılanlar, hiçbir şey yazılmaz', JSON.stringify(p.now) === JSON.stringify(DEFAULTS) && !writes);
  const all: { [K in Key]: readonly Values[K][] } = { mute: [true, false], music: [false, true], rumble: [false, true], camera: CAMERAS, quality: QUALITIES }; let wrong = ''; for (const k of Object.keys(all) as Key[]) for (const v of all[k]) { new Preferences(store, '').set(k, v as never); if (new Preferences(store, '').now[k] !== v) wrong += ` ${k}=${v}`; } check('her değer sonraki ziyarette yerinde', !wrong, wrong || [...kept.keys()].join());
  kept = new Map([['sd.mute', '1'], ['sd.rumble', '0'], ['sd.cam', '1']]); const old = new Preferences(store, '').now; check('eski kayıtlar olduğu gibi okunur', old.mute && !old.rumble && old.camera === 1 && old.music && old.quality === 'high');
}
{
  let wrong = ''; for (const junk of ['', ' ', 'true', '2 ', '-1', '7', 'NaN', 'null', '{}', 'HIGH', 'ultra', '\u0000']) { kept = new Map(['sd.mute', 'sd.music', 'sd.rumble', 'sd.cam', 'sd.quality'].map((k) => [k, junk])); if (JSON.stringify(new Preferences(store, '').now) !== JSON.stringify(DEFAULTS)) wrong += ` ${JSON.stringify(junk)}`; } check('bozuk kayıt varsayılana döner', !wrong, wrong);
  kept = new Map([['sd.quality', 'medium'], ['sd.cam', '9'], ['sd.mute', '1']]); const p = new Preferences(store, ''); check('yanındaki sağlam kayıt korunur', p.now.quality === 'medium' && p.now.mute && p.now.camera === 2);
}
{
  kept = new Map([['sd.quality', 'medium']]); const p = new Preferences(store, '?q=low'); check('?q kayıttan önce gelir, yazılmaz', p.now.quality === 'low' && of('sd.quality') === 'medium'); p.set('camera', 1); check('başka bir ayar onu saklatmaz', p.now.quality === 'low' && of('sd.quality') === 'medium'); check('aynısı seçilince artık kullanıcınındır', !p.set('quality', 'low') && of('sd.quality') === 'low'); check('?q=ultra yok sayılır', new Preferences(store, '?q=ultra').now.quality === 'low');
  const heard: string[] = [], off = p.onChange((k) => heard.push(k)); p.set('mute', true); p.set('mute', true); p.set('camera', 0); off(); p.set('mute', false); check('yalnız gerçek değişiklik duyurulur', heard.join() === 'mute,camera', heard.join());
}
{
  shut = true; const p = new Preferences(store, ''); p.set('mute', true); p.set('camera', 1); check('hiçbir şey saklamayan tarayıcıda sayfa boyunca geçerli', p.now.mute && p.now.camera === 1 && !p.keeps); shut = false; check('saklayan tarayıcı tanınır', p.keeps);
  const mine = { 'sd.keys': 'x', 'sd.cup': 'y', 'sd.best': '9', 'sd.lang': 'en', 'sd.match': 'z' }; kept = new Map(Object.entries({ ...mine, 'sd.mute': '1', 'sd.cam': '1' })); const q = new Preferences(store, ''); q.reset(); check('sıfırlama yalnız kendi beşini yazar', JSON.stringify(q.now) === JSON.stringify(DEFAULTS) && Object.entries(mine).every(([k, v]) => of(k) === v));
}

// ------------------------------------------------------------------
head('2. AÇILIŞ VE KAPANIŞ');
{
  kept = new Map(); const P = visit({ ways: true }), b = P.tt.find('settings')[0]; check('sağ üstte çark, AYARLAR ve F3', b.shown && !!b.closest('.lb-util') && b.find('.lb-ic')[0].markup.startsWith('<svg') && b.textContent === 'AYARLARF3' && b.attrs['aria-label'] === 'AYARLAR' && b.attrs['aria-haspopup'] === 'dialog', b.textContent);
  const bar = P.tt.find('.lb-util')[0], under = bar.lastElementChild!, names = (L: Card[]) => L.filter((e) => e.tag === 'button' && e.usable).map((e) => e.textContent).join(' | '), beside = names(bar.children), below = names(under.children); check('Tuşlar düğmesi yanında durur', beside === 'TREN | TUŞLARF2 | AYARLARF3' && P.tt.find('.bd-go')[0] === bar.children[1] && b === bar.children[2], beside);
  check('altlarında arkadaşla oyun ve antrenman', under.cls.has('lb-more') && below === 'ÇEVRİMİÇİF | ANTRENMANT', below); check('sağ üstte bu beş düğmeden başkası yok', bar.children.length === 4 && under.children.length === 2 && bar.all.filter((e) => e.takes).length === 5, bar.all.filter((e) => e.takes).length);
  check('açılmadan sayfada yok', !P.root.find('.pf').length); const e = key('F3'); lift('F3'); check('F3 açar, tarayıcının araması çıkmaz', P.S.on && e.kept && P.root.cls.has('pf-on') && P.g.opened === 1); check('odak ilk ayarda, halka görünür', P.at() === 'sound' && P.all().dataset.nav === 'keys' && doc.activeElement.usable); tap('Enter'); check('hemen gelen ENTER bir şeyi değiştirmez', !P.prefs.now.mute); P.calm(); tap('F3'); check('F3 kapatır, odak MAÇA BAŞLA’da', !P.S.on && P.at() === 'start' && P.g.closed === 1); tap('Enter', 'ArrowRight'); check('hemen ardından gelen tuşlar menüye geçmez', !P.g.started && P.match.now.mode === 'cup'); P.calm(); tap('Enter'); check('sonraki ENTER maçı başlatır', P.g.started === 1);
}
{
  const P = visit({ store: {} }); tap('ArrowUp'); for (let i = 0; i < 9 && P.at() !== 'cup'; i++) tap(P.at() === 'level' || P.at() === 'tactics' ? 'ArrowUp' : 'ArrowLeft'); const way: string[] = []; for (let i = 0; i < 6; i++) { way.push(P.at()); tap('ArrowRight'); } check('ok tuşlarıyla en üst satırın sonunda', P.at() === 'settings', way.join(' > ')); tap('Enter'); check('ENTER açar', P.S.on); P.calm(); tap('Escape'); check('Esc kapatır, odak çarkta', !P.S.on && P.at() === 'settings'); P.calm(); click(P.tt.find('settings')[0]); check('tıklama açar', P.S.on); P.calm(); click(P.one('done')); check('TAMAM kapatır, ENTER sırası MAÇA BAŞLA’da', !P.S.on && P.at() === 'start');
}
{
  const P = visit({ store: { 'sd.match': JSON.stringify({ mode: 'quick', people: 'single' }) }, pads: [pad(0)] }); for (let i = 0; i < 4 && !P.tt.find('match')[0].usable; i++) tap('ArrowRight'); click(P.tt.find('match')[0]); P.calm(); tap('ArrowDown', 'ArrowDown'); const here = doc.activeElement; P.open(); check('maç ayarları sayfasından da açılır', P.S.on && P.tt.dataset.at === 'match'); tap('Escape'); check('aynı sayfada aynı satıra döner', P.tt.dataset.at === 'match' && doc.activeElement === here); P.calm(); tap('Escape'); P.calm();
  P.push(12); for (let i = 0; i < 9 && P.at() !== 'settings'; i++) P.push(['match', 'tactics', 'home', 'swap', 'rival', 'level'].includes(P.at()) ? 12 : 15); check('kumandayla çarka varılır', P.at() === 'settings'); P.push(0); check('A açar', P.S.on && P.all().dataset.hand === 'pad'); P.push(0); check('hemen gelen ikinci A bir şeyi değiştirmez', !P.prefs.now.mute); P.calm(); P.push(1); check('B kapatır, odak çarkta', !P.S.on && P.at() === 'settings'); P.calm(); P.push(0); P.calm(); P.push(9); P.push(0); check('START da kapatır, ardından gelen A maçı başlatmaz', !P.S.on && !P.g.started);
}
{
  const P = visit({ store: {} }); tap('F2'); tap('F3'); check('tuş editörü açıkken F3 bir şey yapmaz', P.E.on && !P.S.on); tap('Escape'); P.calm(); P.open(); tap('F2', 'F8'); check('ayarlar açıkken F2 ve F8 bir şey yapmaz', P.S.on && !P.E.on && !P.g.heard.length); tap('Escape'); P.calm(); P.g.busy = true; tap('F3'); check('perde inerken açılmaz', !P.S.on); P.g.busy = false; const e = key('KeyR', { ctrlKey: true }); check('tarayıcı kısayolları serbest', !e.kept);
}

// ------------------------------------------------------------------
head('3. BÜTÜN AYARLAR, KLAVYEYLE, HEMEN VE KALICI');
/** topic, row, how it is moved, what is stored then */
const ROWS: [topic: string, row: string, keys: string[], at: string, value: string][] = [
  ['sound', 'crowd', ['ArrowLeft', 'ArrowLeft'], 'sd.vol', '"crowd":0.9'], ['sound', 'sfx', ['ArrowLeft'], 'sd.vol', '"sfx":0.95'], ['sound', 'commentator', ['ArrowRight'], 'sd.voice', 'en'], ['sound', 'voice', ['ArrowLeft', 'ArrowLeft', 'ArrowLeft'], 'sd.vol', '"voice":0.85'], ['sound', 'menu', ['Home'], 'sd.vol', '"menu":0'], ['sound', 'music', ['ArrowLeft'], 'sd.music', '0'], ['sound', 'sound', ['Enter'], 'sd.mute', '1'],
  ['picture', 'camera', ['ArrowRight'], 'sd.cam', '3'], ['picture', 'quality', ['ArrowLeft'], 'sd.quality', 'medium'], ['picture', 'language', ['ArrowRight'], 'sd.lang', 'en'], ['show', 'intro', ['Enter'], 'sd.intro', '0'], ['show', 'replay', ['Space'], 'sd.replay', '0'], ['show', 'cinema', ['ArrowLeft'], 'sd.cinema', '0'], ['show', 'video', ['ArrowRight'], 'sd.video', '1'],
  ['play', 'rumble', ['Enter'], 'sd.rumble', '0'], ...HELPERS.map((k): [string, string, string[], string, string] => ['play', k, ['Enter'], 'sd.' + k, '0']),
];
{
  const P = visit({ store: {}, guides: true }); P.open(); let wrong = ''; for (const [t, k, K, s, v] of ROWS) { const there = P.go(t, k); tap(...K); if (!there || !of(s)?.includes(v) || P.at() !== k || !doc.activeElement.usable) wrong += ` ${k}: ${of(s)} odak ${P.at()}`; } check(`${ROWS.length} ayarın hepsine varılır, hepsi hemen saklanır, odak yerinde kalır`, !wrong, wrong);
  check('oyun hemen duyar', P.prefs.now.mute && !P.prefs.now.music && P.prefs.now.camera === 3 && P.sound.lang === 'en' && P.sound.level('menu') === 0 && !P.presentation.now.cinema && P.video.on && !P.guides!.now.land); check('menü İngilizce, spiker ayrı ayar', lang() === 'en' && P.one('.pf-title').textContent === 'SETTINGS'); const was = memory();
  const N = visit({ guides: true, lang: 'en' }); N.open(); check('yeni ziyarette hepsi yerinde ve ekranda', JSON.stringify(memory()) === JSON.stringify({ ...was, 'sd.kept': '1' }) && N.row('sound').find('.pf-flip')[0].attrs['aria-checked'] === 'false' && N.opt('commentator', 'en').cls.has('on') && N.row('voice').find('.pf-num')[0].textContent === '85%'); tap('PageDown'); check('kalite ve kamera da', N.opt('camera', 3).cls.has('on') && N.opt('quality', 'medium').cls.has('on'));
}
{
  const P = visit({ store: {}, query: '?intro=0&video=1&voice=off&q=low' }); P.open(); check('adresten gelenler ekranda, kayıtta değil', !P.presentation.now.intro && P.video.on && P.sound.lang === 'off' && ['sd.intro', 'sd.video', 'sd.voice', 'sd.quality'].every((k) => !of(k))); P.go('show', 'video'); tap('ArrowLeft'); P.go('sound', 'commentator'); tap('ArrowLeft'); check('seçilince saklanır', of('sd.video') === '0' && of('sd.voice') === 'en' && !of('sd.intro'));
}
{ const P = visit({ store: {} }); P.open(); P.go('sound', 'sfx'); tap('ArrowLeft'); P.go('sound', 'commentator'); tap('ArrowRight'); check('ses ayarı duyurulur', P.g.samples.join() === 'sfx,commentator', P.g.samples.join()); tap('ArrowRight', 'ArrowRight'); check('seçenekler uçta durur', P.sound.lang === 'off'); check('spiker kapalıyken sesi soluk ama ayarlanabilir', P.row('voice').cls.has('idle') && !P.row('voice').cls.has('stuck')); tap('Enter'); check('ENTER başa döner', P.sound.lang === VOICES[0]); }

// ------------------------------------------------------------------
head('4. SES ÇUBUKLARI  klavye, kumanda, sürükleme');
{
  const P = visit({ store: {}, pads: [pad(0)] }), v = () => P.sound.level('crowd'), bar = () => P.row('crowd').find('.pf-level')[0]; P.open(); P.go('sound', 'crowd'); key('ArrowLeft'); for (let i = 0; i < 7; i++) key('ArrowLeft', { repeat: true }); lift('ArrowLeft'); check('basılı tutulan ok tekrarlar', v() === 0.6, v()); tap('Home'); const low = v(); tap('ArrowLeft'); check('Home ve sınır', low === 0 && v() === 0); tap('End', 'ArrowRight'); check('End ve sınır', v() === 1); check('ekran okuyucu değeri duyar', bar().attrs.role === 'slider' && bar().attrs['aria-valuenow'] === '100' && bar().attrs['aria-valuetext'] === '%100');
  const p = plugged[0] as Pad; p.set(14, true); P.step(); const once = v(); for (let i = 0; i < 18; i++) P.step(); const still = v(); for (let i = 0; i < 42; i++) P.step(); const more = v(); p.set(14, false); for (let i = 0; i < 30; i++) P.step(); check('kumandada basılı tutulan yön önce bekler, sonra tekrarlar, bırakınca durur', once === 0.95 && still === 0.95 && more < 0.75 && more > 0.4 && Math.abs(v() - more) < 0.051, `${once} ${still} ${more} ${v()}`); p.axes[0] = 1; for (let i = 0; i < 60; i++) P.step(); p.axes[0] = 0; const s = v(); for (let i = 0; i < 30; i++) P.step(); check('çubuk da', s > more + 0.15 && Math.abs(v() - s) < 0.051, s); check('bekleyen zamanlayıcı kalmaz', !clocks.length);
}
{
  const P = visit({ store: { 'sd.vol': '{"crowd":0.33,"sfx":"x"}' } }), v = () => P.sound.level('crowd'), bar = () => P.row('crowd').find('.pf-level')[0]; P.open(); P.go('sound', 'crowd'); tap('ArrowRight'); const up = v(); P.sound.setLevel('crowd', 0.33); tap('ArrowLeft'); check('ara değerden en yakın basamağa', up === 0.35 && v() === 0.3, `${up} ${v()}`); check('bozuk seviye tam ses olur', P.sound.level('sfx') === 1);
  const seen: number[] = []; fire(bar(), 'pointerdown', { clientX: 200 }); seen.push(v()); for (const x of [230, 262, 299, 420]) { fire(bar(), 'pointermove', { clientX: x, movementX: 9 }); seen.push(v()); } fire(bar(), 'pointerup'); fire(bar(), 'pointermove', { clientX: 120, movementX: -9 }); seen.push(v()); check('tıklama ve sürükleme, taşınca sınırda, bırakınca durur', seen.join() === '0.5,0.65,0.8,1,1,1', seen.join()); check('görünen de aynı', bar().style['--v'] === '1' && bar().find('.pf-num')[0].textContent === '%100'); fire(bar(), 'pointerdown', { clientX: 150, button: 2 }); fire(bar(), 'pointermove', { clientX: 150 }); check('sağ tuş oynatmaz', v() === 1); check('fareyle halka gizli', P.all().dataset.nav === 'mouse'); tap('ArrowLeft'); check('ok tuşu aynı çubuktan sürer, halka görünür', v() === 0.95 && P.all().dataset.nav === 'keys');
}
{ const P = visit({ store: {} }); P.open(); key('Enter'); for (let i = 0; i < 5; i++) key('Enter', { repeat: true }); lift('Enter'); check('basılı tutulan ENTER anahtarı bir kez çevirir', P.prefs.now.mute); P.go('picture', 'camera'); key('ArrowLeft'); for (let i = 0; i < 5; i++) key('ArrowLeft', { repeat: true }); check('basılı ok seçeneklerde koşmaz', P.prefs.now.camera === 1); for (let i = 0; i < 4; i++) tap('ArrowUp'); key('ArrowRight'); for (let i = 0; i < 5; i++) key('ArrowRight', { repeat: true }); check('konularda da', P.topic() === 'show', P.topic()); }

// ------------------------------------------------------------------
head('5. KISAYOLLAR, KONULAR, ODAK');
{
  const P = visit({ store: {} }); P.open(); P.go('play', 'rumble'); tap('KeyM'); check('M her konudan sesi kapatır, söylenir, odak kalır', P.prefs.now.mute && P.at() === 'rumble' && P.say() === 'Ses: Kapalı', P.say()); tap('KeyN', 'KeyL', 'F7'); check('N müzik, L kamera, F7 gol videosu', !P.prefs.now.music && P.prefs.now.camera === 3 && P.video.on && P.say() === 'Gol videosu: Açık'); check('satırda tuşu yazar', (() => { P.go('sound', 'sound'); return P.row('sound').find('kbd').length === 0 && P.row('sound').all.some((e) => e.tag === 'kbd' && e.textContent === 'M'); })());
  const order: Card[] = [], names: string[] = []; for (let i = 0; i < 11; i++) { order.push(doc.activeElement); names.push(P.at()); tap('Tab'); } check('Tab panelin içinde döner', new Set(order).size === 10 && order[10] === order[0], names.join(' > ')); key('Tab', { shiftKey: true }); check('Shift+Tab geri', doc.activeElement === order[0], P.at());
}
{
  const P = visit({ store: {}, pads: [pad(0)] }); P.open(); P.push(5); check('RB sonraki konu, ilk satır', P.topic() === 'picture' && P.at() === 'camera'); P.push(4, 4); check('LB önceki, baştan sona döner', P.topic() === 'play' && P.at() === 'rumble'); const tab = (k: string) => P.all().find('.pf-tab').find((e) => e.dataset.k === k)!; click(tab('show')); check('sekmeye tıklamak', P.topic() === 'show' && tab('show').attrs['aria-selected'] === 'true' && tab('play').attrs['aria-selected'] === 'false' && P.all().find('.pf-page').filter((e) => e.shown).length === 1); check('solda konunun adı ve cümlesi', P.one('.pf-about').textContent.startsWith('SUNUM') && P.one('.pf-about').textContent.length > 20 && P.one('.pf-big').markup.startsWith('<svg'));
  tap('ArrowUp'); for (let i = 0; i < 5; i++) tap('ArrowUp'); check('yukarısı sekme, orada ← → konu değiştirir', P.at() === 'show' && (tap('ArrowRight'), P.at() === 'play' && P.topic() === 'play')); click(P.row('rumble')); check('satırın her yerine tıklanır', !P.prefs.now.rumble); check('ENTER ve A yazıları elindekine göre', (P.push(13), /B/.test(P.one('.pf-help').textContent)) && (tap('ArrowUp'), /Esc/.test(P.one('.pf-help').textContent)));
}

// ------------------------------------------------------------------
head('6. MAÇTA');
{
  const P = visit({ store: {}, pads: [pad(0)] }); tap('Enter'); check('maç başladı', P.g.started === 1); key('ArrowRight'); key('KeyD'); P.C.poll(DT); const before = P.C.I.mx > 0.9 && P.C.I.shoot.down; tap('F3'); check('maç sürerken F3: maç durur', P.S.on && P.g.paused && before); P.calm(); tap('ArrowDown', 'ArrowLeft', 'KeyS'); key('KeyW'); check('panelde basılan oyuna gitmez', !P.g.heard.some((c) => c !== 'ArrowRight' && c !== 'KeyD'), P.g.heard.join()); tap('Escape'); P.C.poll(DT); const I = P.C.I; check('kapanınca sürer, basılı kalan yön, şut ve panelde basılan taşınmaz', !P.g.paused && !I.mx && !I.shoot.down && !I.shoot.released && !I.through.down && !I.pass.down); lift('KeyD'); lift('ArrowRight'); P.C.poll(DT); key('KeyD'); P.C.poll(DT); check('yeniden basınca hemen çalışır', I.shoot.down && I.shoot.pressed);
  lift('KeyD'); P.C.poll(DT); P.C.used(); tap('F3'); P.calm(); const p = plugged[0] as Pad; p.set(1, true); P.C.poll(DT); check('B kapatır ama şut olmaz', !P.S.on && !P.C.I.shoot.down && !P.C.I.slide.down); P.C.poll(DT); check('basılı kaldıkça da olmaz', !P.C.I.shoot.down); p.set(1, false); P.C.poll(DT); p.set(1, true); P.C.poll(DT); check('sonraki basış şuttur', P.C.I.shoot.pressed); p.set(1, false); P.C.poll(DT);
  P.g.paused = true; tap('F3'); P.calm(); tap('Escape'); check('duraklatılmıştan açılınca duraklatılmışa döner', P.g.paused && !P.S.on); const n = P.g.heard.length; tap('Enter'); check('hemen gelen ENTER duraklatma paneline geçmez', P.g.heard.length === n); P.calm(); tap('Enter'); check('sonraki geçer', P.g.heard.length === n + 1);
}
{
  const P = visit({ store: {} }); tap('Enter'); tap('F3'); P.calm(); P.go('picture', 'language'); tap('ArrowRight', 'Enter'); check('maçta menü dili değişmez, nedeni yazılı ve söylenir', lang() === 'tr' && P.row('language').cls.has('stuck') && /ana menüde/.test(P.note('language')) && P.say() === P.note('language') && P.opt('language', 'tr').attrs['aria-disabled'] === 'true', P.say()); click(P.opt('language', 'en')); check('tıklamayla da', lang() === 'tr'); P.go('picture', 'quality'); tap('ArrowLeft'); check('kalite saklanır, maç bölünmez, uygulama ana menüde', of('sd.quality') === 'medium' && !P.rows().includes('apply') && /ana menüde/.test(P.note('quality')) && !P.g.rebuilt, P.note('quality')); tap('Escape'); P.g.started = 0; P.L.open(); P.open(); check('ana menüde uygulama düğmesi bekler, dil değişir', P.go('picture', 'apply') && !P.row('language').cls.has('stuck'));
}

// ------------------------------------------------------------------
head('7. KALİTE, GOL VİDEOSU, TİTREŞİM, OYUN YARDIMLARI');
{
  const P = visit({ store: {} }); P.open(); P.go('picture', 'quality'); check('değişmeden uygulama düğmesi yok', !P.rows().includes('apply')); tap('ArrowLeft', 'ArrowLeft'); check('seçince düğme gelir, kendiliğinden yenilenmez', P.rows().includes('apply') && !P.g.rebuilt && of('sd.quality') === 'low'); tap('ArrowDown'); check('altındaki satırda', P.at() === 'apply'); tap('Enter'); check('tek basışla uygular', P.g.rebuilt === 1); P.go('picture', 'quality'); tap('ArrowRight', 'ArrowRight'); check('eskisine dönünce düğme gider', !P.rows().includes('apply')); P.go('picture', 'quality'); tap('ArrowLeft', 'ArrowDown'); P.prefs.set('quality', 'high'); check('odak giden satırdan bir üsttekine geçer', P.at() === 'quality' && doc.activeElement.usable, P.at());
}
{
  movies(false); const P = visit({ store: { 'sd.video': '1' } }); P.open(); P.go('show', 'video'); check('desteklemeyen tarayıcıda kapalı görünür, nedeni yazılı', P.row('video').cls.has('stuck') && P.row('video').find('.pf-flip')[0].attrs['aria-checked'] === 'false' && /kaydedemiyor/.test(P.note('video')), P.note('video')); tap('Enter', 'ArrowRight', 'F7'); click(P.row('video')); check('açılmaz, kayıt bozulmaz', of('sd.video') === '1' && P.S.on); movies(false, false); P.S.refresh(); check('güvenli olmayan bağlantı ayrıca söylenir', /https/.test(P.note('video')), P.note('video')); movies(true);
  const N = visit({ store: {} }); N.open(); N.go('show', 'video'); check('ilk ziyarette kapalı', N.row('video').find('.pf-flip')[0].attrs['aria-checked'] === 'false' && !N.video.on);
}
{
  const P = visit({ store: {} }); P.open(); tap('PageUp'); check('yardımlar bağlı değilken yalnız titreşim var', P.rows().join() === 'rumble', P.rows().join()); check('kumanda yokken nedeni yazılı, yine de seçilir', P.row('rumble').cls.has('idle') && /bağlanınca/.test(P.note('rumble')) && (tap('Enter'), !P.prefs.now.rumble)); plugged = [pad(0)]; P.C.poll(DT); check('takılınca satır kendini yeniler', !P.row('rumble').cls.has('idle') && P.at() === 'rumble');
  const G = visit({ store: { 'sd.land': '0' }, guides: true }); G.open(); tap('PageUp'); check('bağlanınca beş yardım da ekranda', G.rows().join() === 'rumble,' + HELPERS.join(), G.rows().join()); check('değerleri kendi yerinden okunur', G.row('land').find('.pf-flip')[0].attrs['aria-checked'] === 'false' && G.row('auto').find('.pf-flip')[0].textContent === 'Otomatik'); G.go('play', 'auto'); tap('Enter'); check('oyuncu değişimi Otomatik ya da Elle', !G.guides!.now.auto && G.row('auto').find('.pf-flip')[0].textContent === 'Elle');
}

// ------------------------------------------------------------------
head('8. VARSAYILANA DÖN');
{
  const others = { 'sd.keys': 'null', 'sd.cup': '{"r":2,"lives":1,"pts":900}', 'sd.best': '4200', 'sd.titles': '3', 'sd.games': '8', 'sd.match': '{"mode":"quick","home":3,"rival":1}', 'sd.formations': '["4-3-3","3-5-2"]', 'sd.spk': '[1]' }, P = visit({ store: { ...others }, guides: true, lang: 'en' }); P.B.put('kb', 'shoot', 'KeyJ'); const binds = of('sd.keys'), before = { ...others, 'sd.keys': binds, 'sd.lang': 'en' };
  P.open(); for (const [t, k, K] of ROWS) if (k !== 'language') { P.go(t, k); tap(...K); } P.go('play', 'done'); tap('ArrowLeft'); check('düğmesi altta', P.at() === 'reset'); tap('Enter'); check('önce sorar, odak VAZGEÇ’te, ne olacağı yazılı', P.all().dataset.ask === 'true' && P.at() === 'no' && P.one('.pf-ask').attrs.role === 'alertdialog' && /cup, records/.test(P.one('.pf-ask').textContent) && P.prefs.now.mute); tap('ArrowRight', 'Enter'); check('hemen gelen onay sayılmaz', P.prefs.now.mute && P.all().dataset.ask === 'true'); check('soru dururken ayarlara dokunulmaz', !P.row('rumble').usable && (click(P.row('rumble')), tap('KeyM', 'PageDown'), P.prefs.now.mute && P.topic() === 'play')); P.calm(); tap('Escape'); check('Esc yalnız soruyu kapatır', P.S.on && P.all().dataset.ask === 'false' && P.at() === 'reset' && P.prefs.now.mute); tap('Enter'); P.calm(); tap('Enter'); check('VAZGEÇ hiçbir şey değiştirmez', P.prefs.now.mute && P.at() === 'reset'); tap('Enter'); P.calm(); tap('ArrowRight', 'Enter');
  check('onaylayınca hepsi ilk halinde', JSON.stringify(P.prefs.now) === JSON.stringify(DEFAULTS) && LEVELS.every((p) => P.sound.level(p) === 1) && P.sound.lang === 'tr' && SCENES.every((s) => P.presentation.now[s]) && !P.video.on && HELPERS.every((k) => P.guides!.now[k]) && P.at() === 'reset' && P.say() === SETTING_WORDS.en.fresh, P.say()); check('tuşlar, kupa, rekorlar, kulüpler, dizilişler ve dil yerinde', Object.entries(before).every(([k, v]) => of(k) === v) && P.B.of('kb', 'shoot') === 'KeyJ' && lang() === 'en');
  const N = visit({ guides: true, lang: 'en' }); check('yeni ziyarette de', JSON.stringify(N.prefs.now) === JSON.stringify(DEFAULTS) && N.sound.lang === 'tr' && !N.video.on && N.match.now.home === 3);
}
{ // where the browser is not Turkish the commentator goes back to English, and the menu stays as it was chosen
  browser.language = 'de-DE'; const P = visit({ store: {} }); check('Almanca tarayıcıda ilk ziyarette spiker İngilizce, saklanmaz', P.sound.lang === 'en' && !of('sd.voice')); P.sound.setLang('tr'); P.open(); P.go('play', 'done'); tap('ArrowLeft', 'Enter'); P.calm(); tap('ArrowRight', 'Enter'); check('sıfırlayınca yine İngilizce, menü Türkçe kalır', P.sound.lang === 'en' && lang() === 'tr' && of('sd.lang') === 'tr' && P.at() === 'reset', `${P.sound.lang} ${lang()} ${P.at()}`); browser.language = 'tr-TR';
}
{
  shut = true; const P = visit(); P.open(); check('saklamayan tarayıcıda söylenir', P.say() === SETTING_WORDS.tr.lost, P.say()); P.go('sound', 'crowd'); tap('ArrowLeft'); tap('KeyM'); P.go('picture', 'camera'); tap('ArrowRight'); tap('Escape'); P.calm(); P.open(); check('yine de sayfa boyunca geçerli', P.prefs.now.mute && P.sound.level('crowd') === 0.95 && P.prefs.now.camera === 3); shut = false;
}

// ------------------------------------------------------------------
head('9. YAZILAR, İKİ DİL');
{
  const flat = (o: any, at = ''): [string, string][] => (typeof o === 'string' ? [[at, o]] : typeof o === 'function' ? [[at, o(40)]] : Object.entries(o).flatMap(([k, v]) => flat(v, at ? `${at}.${k}` : k))), tr = flat(SETTING_WORDS.tr), en = flat(SETTING_WORDS.en); check('iki dilde aynı sözler, hiçbiri boş değil', tr.map(([k]) => k).join() === en.map(([k]) => k).join() && [...tr, ...en].every(([, v]) => v.trim().length > 1), `${tr.length} söz`); check('İngilizcede Türkçe harf yok (dilin kendi adı dışında)', en.every(([k, v]) => k === 'line.language.of.tr' || !/[çğışöüÇĞİŞÖÜ]/.test(v))); check('çevrilmemiş söz yok', tr.every(([k, v], i) => v !== en[i][1] || k.startsWith('line.language.of')), tr.filter(([, v], i) => v === en[i][1]).map(([, v]) => v).join()); check('uzun tire yok, büyük harfler doğru', [...tr, ...en].every(([, v]) => !/[–—]/.test(v)) && SETTING_WORDS.tr.tab.picture === 'GÖRÜNTÜ' && SETTING_WORDS.tr.no === 'VAZGEÇ');
  const P = visit({ store: {}, guides: true }); P.open(); P.go('picture', 'language'); const el = doc.activeElement.closest('.pf-row'); tap('ArrowRight'); const left: string[] = []; for (const t of ['picture', 'show', 'play', 'sound']) { if (P.topic() !== t) tap('PageDown'); for (const e of P.all().all) if (e.shown && !e.children.length && /[çğışöüÇĞİŞÖÜ]/.test(e.textContent) && e.textContent !== 'Türkçe') left.push(e.textContent); } check('dil panelde anında döner, Türkçe kalmaz, odak yerinde', !left.length && el?.dataset.row === 'language' && P.all().lang === 'en', left.join(' | ')); tap('Escape'); check('arkadaki menü ve çark da', P.tt.find('settings')[0].textContent === 'SETTINGSF3' && P.tt.find('start')[0].textContent.startsWith('KICK OFF') && P.S.label === 'SETTINGS'); setLang('tr');
}
{
  const P = visit({ store: {}, guides: true }); P.open(); const nameless: string[] = [], ids = new Set(P.all().all.map((e) => e.id).filter(Boolean)); for (const t of ['sound', 'picture', 'show', 'play']) { if (P.topic() !== t) tap('PageDown'); for (const e of P.all().all) if (e.shown && (e.takes || e.attrs.role)) { const by = e.attrs['aria-labelledby']; if (by ? !ids.has(by) : !(e.attrs['aria-label'] || e.textContent).trim() && e.attrs.role !== 'status') nameless.push(e.className); const d = e.attrs['aria-describedby']; if (d && !ids.has(d)) nameless.push(`${e.className} ${d}`); } } check('odaklanan her şeyin ekran okuyucu için adı var', !nameless.length, nameless.join()); check('pencere: dialog, adı, modal', P.all().attrs.role === 'dialog' && P.all().attrs['aria-modal'] === 'true' && P.all().attrs['aria-labelledby'] === 'pf-title');
}

// ------------------------------------------------------------------
head('10. RASTGELE KULLANIM VE YÜK');
{
  const R = new Rng(23), P = visit({ store: {}, guides: true, pads: [pad(0)] }), K = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Space', 'Tab', 'PageDown', 'PageUp', 'Home', 'End', 'KeyM', 'KeyN', 'KeyL', 'F7', 'F2', 'KeyX', 'Escape', 'F3']; let lost = '', opens = 0; const rows = new Set<string>(); P.open(); const parts = P.all().all.filter((e) => e.cls.has('pf-row') || e.takes);
  for (let i = 0; i < 9000 && !lost; i++) {
    if (!P.S.on) { opens++; P.calm(); tap('F3'); if (!P.S.on) { lost = `${i}: açılmadı`; break; } } const x = R.next(), what = x < 0.6 ? K[Math.floor(R.next() * K.length)] : x < 0.8 ? `kumanda ${[0, 1, 4, 5, 9, 12, 13, 14, 15][Math.floor(R.next() * 9)]}` : 'fare';
    if (what === 'fare') { const L = P.all().all.filter((e) => e.usable && (e.takes || e.cls.has('pf-row'))); click(L[Math.floor(R.next() * L.length)]); } else if (what.startsWith('kumanda')) P.push(+what.slice(8)); else tap(what); wait(R.next() * 400); if (!P.S.on) continue; const e = doc.activeElement; rows.add(P.at()); if (!e.usable || !P.all().contains(e)) lost = `${i}: ${what} sonrası odak ${P.at()}`; if (P.g.started) lost = `${i}: ${what} maçı başlattı`;
  }
  check('9000 adımda odak hep panelde, görünür bir yerde, maç kendiliğinden başlamaz', !lost, lost || `${rows.size} ayrı yer, ${opens} kez yeniden açıldı`); const now = P.all().all.filter((e) => e.cls.has('pf-row') || e.takes); check('hiçbir satır ve düğme yeniden yaratılmadı', now.length === parts.length && now.every((e, i) => e === parts[i]) && P.root.find('.pf').length === 1, `${P.all().find('.pf-row').length} satır, ${now.length - P.all().find('.pf-row').length} düğme`); check('kayıtlar hep geçerli', JSON.stringify(new Preferences(store, '').now) === JSON.stringify(P.prefs.now) && LEVELS.every((p) => { const v = P.sound.level(p); return v >= 0 && v <= 1 && Math.abs(v * 20 - Math.round(v * 20)) < 1e-9; }));
}
{ const P = visit({ store: {} }); P.open(); tap('Escape'); P.calm(); tap('Enter'); const n = made, w = writes; for (let i = 0; i < 600; i++) { P.C.poll(DT); if (i % 7 === 0) tap('KeyS', 'ArrowLeft'); } check('kapalıyken maçta hiçbir iş yapmaz: ne parça, ne kayıt, ne zamanlayıcı', made === n && writes === w && !clocks.length && P.one('.pf-row') !== undefined && !P.one('.pf-row').shown); }

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
