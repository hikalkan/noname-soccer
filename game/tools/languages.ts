// node tools/languages.ts - the two languages of the screen without a browser: how one is chosen and kept, that the commentator has his own, that both say the same things and neither borrows from the other, that nothing is written past the dictionaries, what the scoreboard, the key strip and the panels read, and whether the big words fit. The same in Chrome, with pictures: tools/languages.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { inflateSync } from 'node:zlib';
import { parseSync } from 'vite';
import { loadLang, saveLang } from '../src/audio/settings.ts';
import { lang, LANGS, LOCALE, onLang, setLang, type Lang } from '../src/core/lang.ts';
import { CUP } from '../src/cup.ts';
import { Sim } from '../src/game/sim.ts';
import { renamed } from '../src/marks/format.ts';
import { texts as marks } from '../src/marks/words.ts';
import { ROOM_WORDS } from '../src/net/words.ts';
import { texts as shows } from '../src/presentation.ts';
import { words } from '../src/ui/match-words.ts';
import { SETTING_WORDS } from '../src/ui/settingwords.ts';
import { loading, WORDS } from '../src/ui/words.ts';
import { texts as video } from '../src/video/words.ts';

let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);
const TURKISH = /[çğışöüÇĞİŞÖÜ]/, some = (L: string[], n = 6) => L.slice(0, n).join(' | ') + (L.length > n ? ` … ${L.length}` : '');

// ------------------------------------------------------------------ what a browser remembers, and one that remembers nothing
const page = { search: '' }, kept = new Map<string, string>(); let shut = false, asked = 0;
const keep = <T>(f: () => T) => { if (shut) throw new Error('depolama kapalı'); return f(); };
Object.assign(globalThis, { location: page, localStorage: { getItem: (k: string) => keep(() => { asked++; return kept.get(k) ?? null; }), setItem: (k: string, v: string) => keep(() => void kept.set(k, v)) } });
/** the browser is Turkish unless a test says otherwise. Only its first language counts, never the others it lists */ const browser: { language: string | undefined; languages: string[] } = { language: 'tr-TR', languages: ['de-DE', 'tr-TR', 'en-US'] }, surf = (value: object | undefined) => Object.defineProperty(globalThis, 'navigator', { value, configurable: true }); surf(browser);
/** somebody opens the page: nothing is left of the visit before but what the browser has kept */
let visits = 0; const visit = async (search = '', store: Record<string, string> = {}) => { page.search = search; kept.clear(); for (const [k, v] of Object.entries(store)) kept.set(k, v); return (await import(`../src/core/lang.ts?${++visits}`)) as typeof import('../src/core/lang.ts'); };

head('1. SEÇİM  ekranın dili ve spikerin dili');
{
  const first = async (search: string, store?: Record<string, string>) => (await visit(search, store)).lang();
  check('Türkçe tarayıcıda ilk açılış Türkçe, kayıtlı seçim sürer, adres ondan önce gelir', (await first('')) === 'tr' && (await first('', { 'sd.lang': 'en' })) === 'en' && (await first('?lang=tr', { 'sd.lang': 'en' })) === 'tr' && (await first('?lang=EN')) === 'en'); check('tanınmayan dilde tarayıcınınki geçerlidir', (await first('?lang=de', { 'sd.lang': 'fr' })) === 'tr');
  { // the first visit in other browsers, and what goes before it: the menu and the commentator each have their own address and their own memory
    const wrong: string[] = [], both = async (want: string, search = '', store: Record<string, string> = {}) => { const l = await first(search, store), got = `${l} ${loadLang()}`; if (got !== want || JSON.stringify(Object.fromEntries(kept)) !== JSON.stringify(store)) wrong.push(`${browser.language} ${search} ${JSON.stringify(store)}: ${got}, beklenen ${want}`); };
    for (const [language, l] of [['tr', 'tr'], ['tr-TR', 'tr'], ['tr-CY', 'tr'], ['TR-tr', 'tr'], ['en', 'en'], ['en-US', 'en'], ['de', 'en'], ['de-DE', 'en'], ['trv', 'en'], ['', 'en'], [undefined, 'en']] as const) {
      browser.language = language; await both(`${l} ${l}`); await both(`${l} ${l}`, '?lang=de&voice=xx', { 'sd.lang': 'off', 'sd.voice': 'fr' });
      for (const x of LANGS) { await both(`${x} ${l}`, `?lang=${x}`); await both(`${l} ${x}`, `?voice=${x}`); await both(`${x} ${l}`, '', { 'sd.lang': x }); await both(`${l} ${x}`, '', { 'sd.voice': x }); } await both(`${l} off`, '?voice=off', { 'sd.voice': 'tr' }); await both(`${l} off`, '', { 'sd.voice': 'off' }); await both('tr en', '?lang=tr&voice=en', { 'sd.lang': 'en', 'sd.voice': 'off' });
    }
    surf(undefined); await both('en en'); surf(browser); browser.language = 'tr-TR'; check('ilk açılışta ikisi de tarayıcının birinci diline bakar, adres ve kayıt ayrı ayrı önce gelir, kendiliğinden bir şey saklanmaz', !wrong.length, some(wrong));
  }
  const L = await visit('', { 'sd.lang': 'tr' }); asked = 0; for (let i = 0; i < 1000; i++) L.lang(); check('bin kez sorulunca depoya bir kez bakar', asked === 1, asked); kept.set('sd.lang', 'en'); check('başka sekmede değişen dil bu sayfayı ortasından bölmez', L.lang() === 'tr');
  const heard: Lang[] = [], stop = L.onLang(() => heard.push(L.lang())); L.setLang('en'); L.setLang('tr'); stop(); L.setLang('en'); check('değişince yeni dille haber verir, bırakan duymaz', heard.join() === 'en,tr' && kept.get('sd.lang') === 'en', heard.join());
  const A = await visit('?lang=en'); A.setLang('tr'); check('ekranda seçilen, adrestekinden önce gelir', A.lang() === 'tr');
  shut = true; const S = await visit(''); const before = S.lang(); S.setLang('en'); check('depolama kapalıyken de seçilir ve sayfa boyunca kalır', before === 'tr' && S.lang() === 'en' && S.lang() === 'en'); shut = false;
  const V = await visit('?lang=en'); check('?lang=en spikeri değiştirmez', V.lang() === 'en' && loadLang() === 'tr'); const W = await visit('?voice=en'); check('?voice=en ekranı değiştirmez', W.lang() === 'tr' && loadLang() === 'en');
  const B = await visit('', { 'sd.lang': 'tr', 'sd.voice': 'en' }); check('Türkçe ekran, İngilizce spiker', B.lang() === 'tr' && loadLang() === 'en'); B.setLang('en'); saveLang('off'); check('biri seçilince ötekinin kaydına dokunulmaz', kept.get('sd.lang') === 'en' && kept.get('sd.voice') === 'off' && B.lang() === 'en'); page.search = ''; kept.clear();
}

// ------------------------------------------------------------------ dictionaries, seen as a flat list. What is asked with a number or a name is asked with a number
const leaves = (o: unknown, at = ''): [string, string][] => (typeof o === 'function' ? leaves(o(...Array<number>(o.length).fill(7)), at + '()') : o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => leaves(v, at ? `${at}.${k}` : k)) : [[at, String(o)]]);
const BOOKS: Record<string, (l: Lang) => unknown> = { maç: words, menü: (l) => WORDS[l], sahne: shows, işaret: marks, video, ayar: (l) => SETTING_WORDS[l], oda: (l) => ROOM_WORDS[l] }, whole = (l: Lang) => new Map(Object.entries(BOOKS).flatMap(([n, f]) => leaves(f(l)).map(([k, v]) => [`${n}.${k}`, v] as const)));
/** where the language of the screen is chosen each one is called what it calls itself, or nobody would find his way back: these two are the same in both halves, and looked at on their own */ const SELF = { 'ayar.line.language.of.tr': 'Türkçe', 'ayar.line.language.of.en': 'English' }, flat = (l: Lang) => new Map([...whole(l)].filter(([k]) => !(k in SELF)));
const TR = flat('tr'), EN = flat('en'), split = (s: string) => s.toLocaleLowerCase('tr').match(/\p{L}{2,}/gu) ?? [];

head('2. SÖZLÜKLER  ikisi de aynı şeyi, kendi dilinde söyler');
{
  check('iki dilde aynı girdiler', [...TR.keys()].join() === [...EN.keys()].join(), `${TR.size} metin`); const holes = [...TR].filter(([k, v]) => !v.trim() !== !EN.get(k)!.trim() || /undefined|NaN|\[object/.test(v + EN.get(k))).map(([k]) => k); check('birinde boş olan ötekinde de boş', !holes.length, some(holes));
  const letters = [...EN].filter(([, v]) => TURKISH.test(v)).map(([k, v]) => `${k}: ${v}`); check('İngilizcede Türkçe harf yok', !letters.length, some(letters));
  /** the same in both on purpose: places, the length of a half, units, the pieces of a number */ const SAME = /^(RIO|TOKYO|BERLIN|NAIROBI|AMSTERDAM|MANCHESTER|Normal|CM|GK|DM|7|)$/, same = [...EN].filter(([k, v]) => TR.get(k) === v && !SAME.test(v)).map(([k, v]) => `${k}: ${v}`); check('çevrilmeden kalan yok', !same.length, some(same));
  // a Turkish word without a Turkish letter: "GOL", "KORNER", "Faul". What both languages have is listed: names, loans, and words that only look the same (at, en, not)
  const BOTH = new Set('noname soccer normal rıo tokyo berlın naırobı amsterdam manchester webm mb http https ıp stun turn vpn internet bluetooth shift video at en not'.split(' ')), own = new Set([...EN.values()].flatMap(split)), theirs = new Set([...TR.values()].flatMap(split)), mixed = [...own].filter((w) => theirs.has(w) && !BOTH.has(w)); check('İngilizcede Türkçe sözcük yok', !mixed.length, some(mixed, 20));
  /** a machine makes DIREK out of direk. An I without its dot never follows E, İ, Ö, Ü in a Turkish word, and never opens a word that goes on with them */ const wrong = [...TR].flatMap(([k, v]) => (v.match(/\p{Lu}{2,}/gu) ?? []).filter((w) => /[EİÖÜ]I|^I[EİÖÜ]/.test(w.replace(/[^AEIİOÖUÜ]/g, '')) && w !== 'BERLIN').map((w) => `${k}: ${w}`)); check('Türkçe büyük harflerde noktalar yerinde', !wrong.length, some(wrong));
  check('sayılar: %54 ve 54%, tekil ve çoğul', words('tr').pct(54) === '%54' && words('en').pct(54) === '54%' && words('en').atLeast(1) === 'At least 1 minute' && words('en').atLeast(3) === 'At least 3 minutes' && /1 chance left/.test(words('en').retryLeft(1)) && /2 chances left/.test(words('en').retryLeft(2)) && (1500.5).toLocaleString(LOCALE.tr) === '1.500,5' && (1500.5).toLocaleString(LOCALE.en) === '1,500.5');
  check('ayarlarda her dil kendi adıyla durur', LANGS.every((l) => Object.entries(SELF).every(([k, v]) => whole(l).get(k) === v)));
  { // F7 and F8: what is downloaded is called in the language of the screen, also when the moment was saved in the other one
    const film = (l: Lang) => video(l).file('simsek-ronin', '2-1', 63), NAMES: [string, string][] = [['pozisyon_simsek-ronin_2-1_63dk_2026-12-25_21-30-05.json', 'moment_simsek-ronin_2-1_63min_2026-12-25_21-30-05.json'], ['pozisyon_simsek-ronin_0-0_45+2dk_2026-12-25_21-30-05.json', 'moment_simsek-ronin_0-0_45+2min_2026-12-25_21-30-05.json'], ['pozisyon_simba-city-falken_1-1_penalti_2026-12-25_21-30-05.json', 'moment_simba-city-falken_1-1_penalties_2026-12-25_21-30-05.json']];
    check('F7 videosunun adı iki dilde', film('tr') === 'noname-soccer_gol_simsek-ronin_2-1_63dk.webm' && film('en') === 'noname-soccer_goal_simsek-ronin_2-1_63min.webm', film('en')); const wrong = NAMES.flatMap(([tr, en]) => [tr, en].flatMap((n) => [[n, 'tr', tr], [n, 'en', en]] as const)).filter(([n, l, to]) => renamed(n, l) !== to).map(([n, l]) => `${n} → ${l}: ${renamed(n, l)}`); check('F8 kaydı ekranın diliyle iner, hangi dilde saklanmış olursa olsun', !wrong.length && renamed('n1.json', 'en') === 'n1.json', some(wrong));
  }
  check('kupanın her turunun iki dilde de adı var', LANGS.every((l) => WORDS[l].round.length === CUP.length && WORDS[l].round.every((r) => r.every(Boolean)))); const load = ['Hazırlanıyor', 'Formalar ütüleniyor', 'Çim biçiliyor', 'Tribünler kuruluyor', 'Taraftarlar geliyor', 'Projektörler yanıyor', 'Tribünler ısınıyor', 'Hazır', 'Bu oyun WebGL 2 gerektiriyor. Tarayıcında donanım hızlandırmayı aç ve sayfayı yenile.', 'Yüklenemedi: x'], en = load.map((s) => loading(s, 'en')); check('yükleme ve hata iki dilde', load.every((s) => loading(s, 'tr') === s) && en.every((s) => s && !TURKISH.test(s)), some(en, 3));
}

head('3. KAYNAK  sözlüklerin dışında yazı yok');
{
  const src = new URL('../src/', import.meta.url), files = (readdirSync(src, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.ts'));
  /** every piece of text a file has, comments are none, and what it stands in */
  type Node = { type?: string; value?: unknown; key?: { name?: string; value?: unknown }; id?: { name?: string } };
  const read = (f: string) => { const L: { text: string; path: string }[] = [], { program, errors } = parseSync(f, readFileSync(new URL(f, src), 'utf8')); if (errors.length) throw new Error(`${f}: ${errors[0].message}`); const walk = (n: Node, path: string) => { const name = n.type === 'Property' ? n.key?.name ?? n.key?.value : n.type === 'VariableDeclarator' ? n.id?.name : undefined, at = name === undefined ? path : `${path}.${name}`, text = n.type === 'Literal' ? n.value : n.type === 'TemplateElement' ? (n.value as { cooked: string }).cooked : null; if (typeof text === 'string') L.push({ text, path: at }); for (const k of Object.values(n)) if (k && typeof k === 'object') walk(k as Node, at); }; walk(program as unknown as Node, ''); return L; };
  const all = new Map(files.map((f) => [f, read(f)])), literals = (f: string) => all.get(f)!;
  /** where Turkish is at home: the Turkish half of a dictionary, what the commentator says, names, the slogans on the boards and banners */
  const HOME: [RegExp, RegExp][] = [[/^(ui|marks|video|training)\/|^net\/words\.ts$|^presentation\.ts$|^main\.ts$/,/\.(TR|tr|LOADING)\b/], [/^audio\//, /^/], [/^player\/kit\.ts$/, /\.(name|short|city|cheer|players)$|\.motto\.tr$/], [/^render\/stadium\.ts$/, /\.SLOGANS$/], [/^render\/crowd\.ts$/, /^/]];
  /** reports for loading() and for whoever reads the console, a sample for the fonts */ const FREE = /^(AĞŞİ|.* (hazırlanamadı|saklanamadı|okunamadı|durdu|yazılamadı)|Yüklenemedi: )$/s, SIGN = /^[ıİ]$/, known = (s: string) => loading(s, 'en') !== s;
  /** the pitch looks up how a club mows its ground by the name of the club: a key, never shown. Only a name that kit.ts really has */ const CLUBS = new Set(literals('player/kit.ts').filter(({ path }) => path === '.TEAMS.name').map(({ text }) => text)), club = (f: string, path: string, text: string) => f === 'render/pitch.ts' && path === '.SQUARES' && CLUBS.has(text);
  const stray = files.flatMap((f) => literals(f).filter(({ text, path }) => TURKISH.test(text) && !FREE.test(text) && !SIGN.test(text) && !known(text) && !club(f, path, text) && !HOME.some(([file, at]) => file.test(f) && at.test(path))).map(({ text }) => `${f}: ${text.slice(0, 40)}`)); check('Türkçe metin yalnız sözlüklerde', files.length > 60 && !stray.length, stray.length ? some(stray) : `${files.length} dosya`);
  /** which half of a dictionary this is: the outermost name says so, further in tr and en are what a sentence is about */ const english = (path: string) => /\.(TR|tr|EN|en)\b/.exec(path)?.[1].toLowerCase() === 'en', itself = (f: string, path: string, text: string) => f === 'ui/settingwords.ts' && path === '.EN.line.language.of.tr' && text === SELF['ayar.line.language.of.tr'];
  const both = files.filter((f) => /^(ui|marks|video|training)\/|^net\/words\.ts$|^presentation\.ts$|^main\.ts$/.test(f)).flatMap((f) => literals(f).filter(({ text, path }) => TURKISH.test(text) && !FREE.test(text) && english(path) && !itself(f, path, text)).map(({ text, path }) => `${f}${path}: ${text}`)); check('sözlüklerin İngilizce yarısında Türkçe harf yok', !both.length, some(both));
  const mine = new Set([...TR.values()].flatMap(split)), his = new Set([...EN.values()].flatMap(split)), bare = ['app.ts', 'ui/hud.ts', 'ui/lobby.ts', 'match.ts', 'ui/settings.ts', 'ui/knobs.ts', 'ui/menu.ts', 'ui/analysis-door.ts', 'preferences.ts', 'guides.ts', 'game/parade.ts', 'video/saver.ts', 'marks/desk.ts'].flatMap((f) => literals(f).filter(({ text }) => /^\p{Lu}/u.test(text) && !FREE.test(text) && !known(text)).flatMap(({ text }) => split(text).filter((w) => w.length > 2 && mine.has(w) && !his.has(w)).map((w) => `${f}: ${w}`))); check('harfi ele vermeyen Türkçe sözcük de kalmadı', !bare.length, some(bare));
}

// ------------------------------------------------------------------ the HUD on a page made of cardboard, as in tools/localplay.ts
registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) });
class El {
  cls = new Set<string>(); style: Record<string, unknown> = { setProperty() {} }; dataset: Record<string, string> = {}; textContent = ''; innerHTML = ''; kids: El[] = []; private found = new Map<string, El>();
  get className() { return [...this.cls].join(' '); } set className(x) { this.cls = new Set(x.split(' ').filter(Boolean)); } get classList() { const c = this.cls; return { add: (x: string) => c.add(x), remove: (x: string) => c.delete(x), contains: (x: string) => c.has(x), toggle: (x: string, on = !c.has(x)) => (on ? c.add(x) : c.delete(x)) }; }
  querySelector(s: string): El { if (!this.found.has(s)) this.found.set(s, new El()); return this.found.get(s)!; } querySelectorAll() { return [new El(), new El()]; } get firstElementChild() { return this.querySelector('>'); } get lastElementChild() { return this.querySelector('<'); } appendChild(e: El) { this.kids.push(e); return e; }
  getAnimations() { return []; } animate() { return {}; } getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0 }; } focus() {} blur() {}
}
Object.assign(globalThis, { document: { createElement: () => new El() }, innerWidth: 1600, innerHeight: 900, devicePixelRatio: 1 });
const { Hud } = await import('../src/ui/hud.ts'), { TEAMS } = await import('../src/player/kit.ts');
const plain = (h: string) => h.replace(/<\/kbd>/g, ']').replace(/<kbd>/g, '[').replace(/<\/(td|div|span|h3|small)>|<br>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/ +/g, ' ').trim();

head('4. MAÇ EKRANI  tabela, tuş şeridi, paneller');
{
  const hud = new Hud(new El() as unknown as HTMLElement), my = hud as unknown as Record<'ht' | 'pd' | 'cn' | 'rp' | 'pn' | 'sk' | 'oc', El>, S = new Sim({ half: 80, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8]), draw = () => hud.update(S, TEAMS[0], TEAMS[1], () => [800, 450, true]); hud.teams(TEAMS[0], TEAMS[1]); hud.people('single'); hud.play(true);
  type Mode = 'att' | 'def' | 'pk' | 'gk'; const strip = (pad: boolean, m: Mode) => { hud.hint(pad, m); return plain(my.ht.innerHTML); }, both = () => [false, true].map((pad) => (['att', 'def', 'pk', 'gk'] as const).map((m) => strip(pad, m)));
  const STRIP: Record<Lang, string[][]> = {
    tr: [['[S]Pas [W]Ara pası [D]Şut [A]Orta [Q]Çalım [E]Depar', '[D]Bas, omuz at [A]Kay [Q]Oyuncu değiştir [E]Depar', '[← →]Nişan, son adıma kadar [D]Basılı tut, yeşilde bırak Erken bakarsan kaleci okur', '[← →]Vuruş anında köşeye atla Erken yatarsan rakip görür'], ['[A]Pas [A uzun]Ara pası [X]Şut [Y]Orta [LB]Çalım [RB]Depar', '[A]Bas, omuz at [X]Kay [LB]Oyuncu değiştir [RB]Depar', '[Çubuk]Nişan, son adıma kadar [X]Basılı tut, yeşilde bırak Erken bakarsan kaleci okur', '[Çubuk]Vuruş anında köşeye atla Erken yatarsan rakip görür']],
    en: [['[S]Pass [W]Through ball [D]Shoot [A]Cross [Q]Trick [E]Sprint', '[D]Press, shoulder [A]Slide [Q]Switch player [E]Sprint', '[← →]Aim until the last step [D]Hold, release in the green Look early and the keeper reads you', '[← →]Dive as the ball is struck Move early and the taker sees it'], ['[A]Pass [Hold A]Through ball [X]Shoot [Y]Cross [LB]Trick [RB]Sprint', '[A]Press, shoulder [X]Slide [LB]Switch player [RB]Sprint', '[Stick]Aim until the last step [X]Hold, release in the green Look early and the keeper reads you', '[Stick]Dive as the ball is struck Move early and the taker sees it']],
  };
  /** what the small sign beside the clock says in every part of a match */ const halves = () => { const L: string[] = [], at = (period: number, late = false) => { S.period = period; S.time = late ? S.len + 1 : 1; draw(); L.push(my.pd.textContent); }; for (const p of [1, 2, 3, 4]) at(p); at(2, true); hud.added(4); at(2, true); S.so = { kicks: [[true, false, true], [true, true, false]], won: -1 } as unknown as NonNullable<Sim['so']>; at(5); S.so.kicks = [[true, true, false, true, true], [true, true, false, true, true]]; at(5); S.so = null; hud.added(0); return L.join(' · '); };
  const HALVES: Record<Lang, string> = { tr: '1. YARI · 2. YARI · UZATMA 1 · UZATMA 2 · +1 DK · +4 DK · PENALTILAR · ANİ ÖLÜM', en: '1ST HALF · 2ND HALF · EXTRA TIME 1 · EXTRA TIME 2 · +1 MIN · +4 MIN · PENALTIES · SUDDEN DEATH' };
  const table = () => { const T = words(), G = [{ team: 0, name: 'KAYA', min: 12 }, { team: 0, name: 'ONDA', min: 44, mark: 'own' }, { team: 1, name: 'RAIO', min: 71, mark: 'pen' }] as const; Object.assign(S.stats, { poss: [54, 46], pass: [10, 8], passOk: [7, 4], shots: [9, 4], on: [5, 2] }); S.score = [2, 1]; my.pn.querySelector('.bt').kids.length = 0; hud.panel(T.full, S, TEAMS[0], TEAMS[1], [...G], [[T.rematch, '', () => {}], [T.menu, 'g', () => {}]]); return { text: plain(my.pn.innerHTML), label: /aria-label="([^"]*)"/.exec(my.pn.innerHTML)?.[1], buttons: my.pn.querySelector('.bt').kids.map((b) => b.textContent).join(' | ') }; };
  const TABLE: Record<Lang, RegExp> = { tr: /^MAÇ BİTTİ ŞİMŞEK 2 - 1 TORMENTA KAYA 12' ONDA \(K\.K\.\) 44' RAIO \(P\) 71' 9 Şut 4 5 İsabetli şut 2 %54 Topla oynama %46 %70 Pas isabeti %50 0 Kurtarış 0 0 Faul 0 0 Ofsayt 0 0 Korner 0$/, en: /^FULL TIME ŞİMŞEK 2 - 1 TORMENTA KAYA 12' ONDA \(OG\) 44' RAIO \(pen\) 71' 9 Shots 4 5 Shots on target 2 54% Possession 46% 70% Pass accuracy 50% 0 Saves 0 0 Fouls 0 0 Offsides 0 0 Corners 0$/ };
  for (const l of ['tr', 'en', 'tr'] as const) { // and back again: nothing may stay behind
    const open = strip(false, 'att'); setLang(l); const next = strip(false, 'att'), lines = both(), off = lines.flat().filter((s, i) => s !== STRIP[l].flat()[i]); check(`${l}: açık duran şerit dille birlikte yenilenir, dördü de iki cihazda doğru`, next === STRIP[l][0][0] && (open === next) === (open === STRIP[l][0][0]) && !off.length, off[0] ?? next);
    hud.hints([{ pad: false, mode: 'att' }, { pad: true, mode: 'def' }]); const duo = plain(my.ht.innerHTML); check(`${l}: iki kişide herkesin satırı`, duo === `P1 ${STRIP[l][0][0]} P2 ${STRIP[l][1][1]}`, duo); const h = halves(); check(`${l}: tabelada devre, eklenen süre, penaltılar`, h === HALVES[l], h);
    const T = words(), fixed = [my.cn.querySelector('small').textContent, my.rp.querySelector('.r').textContent, my.oc.querySelector('.mt').querySelector('b').textContent]; hud.replay(true); check(`${l}: hakemin sayımı, TEKRAR ve FIRTINA yazıları`, fixed.join() === [T.count, T.replay, T.storm].join() && my.sk.innerHTML === T.skip, fixed.join()); hud.replay(false);
    const { text, label, buttons } = table(); check(`${l}: maç sonu tablosu, golcüler, düğmeler`, TABLE[l].test(text) && label === T.full && buttons === `${T.rematch} | ${T.menu}`, TABLE[l].test(text) ? buttons : text);
  }
  const cup = JSON.stringify(CUP); setLang('en'); check('kupanın turları dile bağlı değil', JSON.stringify(CUP) === cup && LANGS.every((l) => { setLang(l); return WORDS[lang()].round.length === CUP.length; })); let n = 0; const stop = onLang(() => n++); setLang('tr'); stop(); check('dil geri döner, dinleyen bir kez duyar', lang() === 'tr' && n === 1);
}

// ------------------------------------------------------------------ how wide a word is, from the font itself
/** width of a text in Anton, in em. Letters outside the Latin file come from the extended one, as in the browser */
const wide = (() => {
  const read = (part: string) => {
    const b = readFileSync(new URL(import.meta.resolve(`@fontsource/anton/files/anton-${part}-400-normal.woff`))), T = new Map<string, Buffer>(); for (let i = 0, p = 44; i < b.readUInt16BE(12); i++, p += 20) { const at = b.readUInt32BE(p + 4), packed = b.readUInt32BE(p + 8), size = b.readUInt32BE(p + 12), raw = b.subarray(at, at + packed); T.set(b.toString('latin1', p, p + 4), packed < size ? inflateSync(raw) : raw); }
    const cmap = T.get('cmap')!, em = T.get('head')!.readUInt16BE(18), n = T.get('hhea')!.readUInt16BE(34), hmtx = T.get('hmtx')!; let sub = 0; for (let i = 0; i < cmap.readUInt16BE(2); i++) { const at = cmap.readUInt32BE(8 + i * 8); if (cmap.readUInt16BE(at) === 4) sub = at; }
    const seg = cmap.readUInt16BE(sub + 6), glyph = (c: number) => { for (let i = 0; i < seg; i += 2) if (cmap.readUInt16BE(sub + 14 + i) >= c) { const from = cmap.readUInt16BE(sub + 16 + seg + i), delta = cmap.readUInt16BE(sub + 16 + seg * 2 + i), at = sub + 16 + seg * 3 + i, range = cmap.readUInt16BE(at); if (from > c) return 0; if (!range) return (c + delta) & 0xffff; const g = cmap.readUInt16BE(at + range + (c - from) * 2); return g && (g + delta) & 0xffff; } return 0; };
    return (c: string) => { const g = glyph(c.codePointAt(0)!); return g ? hmtx.readUInt16BE(Math.min(g, n - 1) * 4) / em : 0; };
  };
  const latin = read('latin'), more = read('latin-ext'); return (s: string) => [...s].reduce((w, c) => { const x = latin(c) || more(c); if (!x) throw new Error(`Anton'da yok: ${c}`); return w + x; }, 0);
})();

head('5. GENİŞLİK  büyük sözler 4:3 pencerede de sığar');
{
  /** a 4:3 window, in hundredths of its height; the slant of a word adds a fifth of its size */ const W = (100 * 4) / 3, vh = (size: number) => (s: string) => (wide(s) + 0.2) * size, px = (size: number) => (s: string) => wide(s) * size, clubs = TEAMS.map((t) => t.name);
  for (const l of LANGS) {
    const T = words(l), M = WORDS[l], halves = Object.values(T.half), fits = (name: string, L: string[], f: (s: string) => number, room: number) => { const [s, w] = L.map((s) => [s, f(s)] as const).sort((a, b) => b[1] - a[1])[0]; check(`${l}: ${name}`, w <= room, `${s} ${w.toFixed(0)} / ${room.toFixed(0)}`); };
    fits('geçiş perdesi', [...halves.map((h) => h[2]), T.start, T.full, T.rematch, T.newRival, T.newCup, T.replay, T.big.goal, M.people.versus, M.people.coop, ...M.round.map((r) => r[0]), 'NONAME SOCCER'], vh(17), W); fits('gol sözü', [T.goal, T.screamer, T.champion], vh(28), W); fits('kendi kalesine', [T.own], vh(15), W);
    fits('göz göze sahnesi', [T.wind, T.penalty, T.decider, T.red, T.yellow, T.lastMinuteCall], vh(14), W * 0.93); fits('orta bildirim', [T.saved, T.great, T.kept, T.missed, T.foul, T.red, T.yellow, T.sudden, T.decider, T.lastMinuteCall, T.champion, T.storm, ...Object.values(T.set), ...M.round.map((r) => r[0]), ...clubs], (s) => vh(5.85)(s) + 11.7, W * 0.9);
    fits('panel başlığı tek satır', [...halves.map((h) => h[0]), T.paused, T.full, T.pad.gone, T.pad.whose('P2'), ...Object.values(T.result).map((r) => (typeof r === 'string' ? r : r('P2')))], vh(6.88), W * 0.88 - 8); fits('saha kenarı tabelası', [T.big.goal, T.big.draw, T.lastMinute, T.lastMinuteCall, ...clubs.flatMap((c) => [T.go(c), T.defend(c), T.won(c)])], px(112), 1024); fits('dev ekran', Object.values(T.big), px(170), 1024);
  }
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
