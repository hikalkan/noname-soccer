// node tools/clubs.ts - every club there is, however many: a name, a crest, a shirt and faces of its own, words that promise nothing about how it plays, colours that can be told apart on grass and in snow with keepers and referees, the right word from the commentator, and a way into every kind of match. The shirts of both sides against each other: tools/match.ts. How they are drawn on a flag: tools/supporters.ts
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { TEAM_LINES } from '../src/audio/lines.ts';
import { LANGS } from '../src/core/lang.ts';
import { CUP, newCup, readCup } from '../src/cup.ts';
import { faceDice } from '../src/game/identity.ts';
import { CHOICES, QuickMatch, type Settings } from '../src/match.ts';
import { readTerms } from '../src/net/pact.ts';
import type { Kit, Team } from '../src/player/kit.ts';
import { apart, CLASH, dress, LOST, neutral, REFS, SNOW } from '../src/player/wardrobe.ts';
import { ground, type Take } from '../src/training/moment.ts';
import { WORDS } from '../src/ui/words.ts';

let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);

// ------------------------------------------------------------------ a page made of cardboard. Its pen writes down what it is asked to draw
const drawn: string[] = []; let odd = 0;
const pen = new Proxy({}, { get: (_, k) => (...a: unknown[]) => { if (a.some((x) => x === undefined || (typeof x === 'number' && !Number.isFinite(x)))) odd++; drawn.push(`${String(k)}(${a.join()})`); return { width: 700, addColorStop() {} }; }, set: (_, _k, v) => { if (v === undefined || Number.isNaN(v)) odd++; return true; } });
Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) }, location: { search: '' }, localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, innerWidth: 1600, innerHeight: 900, devicePixelRatio: 1 });
registerHooks({
  resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)),
  // Vite fills in the address of the game, Node knows none
  load: (url, c, next) => { const r = next(url, c); return url.endsWith('/src/core/assets.ts') ? { ...r, source: String(r.source).replaceAll('import.meta.env.BASE_URL', "'./'") } : r; },
});
const { shirtTexture, TEAMS } = await import('../src/player/kit.ts'), { crest } = await import('../src/ui/hud.ts'), source = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');

const N = TEAMS.length, unlike = (L: readonly unknown[]) => new Set(L).size === L.length, shorts = (L: Team[]) => L.map((t) => t.short).join(' ');
/** every club against every other one */ const PAIRS = TEAMS.flatMap((_, h) => TEAMS.flatMap((_, a) => (h === a ? [] : [[h, a] as const])));
/** what somebody may have on his disk: a cup, a quick match, a film. These clubs had these places before the others came, and nobody may lose his because of them */ const FIRST = ['ŞİMŞEK', 'TORMENTA', 'RONIN', 'FALKEN', 'SIMBA CITY'];

// ------------------------------------------------------------------
head('1. KİMLİK  her kulüp kendisidir');
{
  check('eski kulüpler eski yerinde', TEAMS.slice(0, FIRST.length).map((t) => t.name).join() === FIRST.join(), `${N} kulüp: ${shorts(TEAMS)}`);
  check('ad, kısa ad, şehir, slogan ve pankart kimseyle ortak değil', (['name', 'short', 'city', 'cheer'] as const).every((k) => unlike(TEAMS.map((t) => t[k]))) && LANGS.every((l) => unlike(TEAMS.map((t) => t.motto[l]))) && TEAMS.every((t) => [...t.short].length === 3 && t.name && t.cheer));
  const men = TEAMS.flatMap((t) => t.players), tones = /SKINS = \[([^\]]+)\]/.exec(source('player/view.ts'))?.[1].split(',').length ?? 0; check('on birer oyuncu, hiçbir isim iki kez yok', TEAMS.every((t) => t.players.length === 11 && t.squad.length === 11 && t.skin.length === 11) && unlike(men), `${men.length} isim`); check('ten renkleri var olanlardan, kimsenin takımı tek tip değil', TEAMS.every((t) => t.skin.every((s) => Number.isInteger(s) && s >= 0 && s < tones) && new Set(t.skin).size > 1));
  // the dice of a face, as actors.ts throws them; the referees have 60 to 62
  const dice = TEAMS.flatMap((t) => t.players.map((_, i) => faceDice(t, i))); check('hiçbir yüz iki kulüpte ya da hakemlerde yinelenmez', unlike([...dice, 60, 61, 62]) && TEAMS.every((t) => t.cast !== undefined), `${dice.length} yüz`);
  /** a crest without its colours */ const bare = (t: Team) => crest(t).replace(/ id="\w+"|url\(#\w+\)/g, '').replace(/#[\da-f]{3,6}/gi, ''), art = TEAMS.map(bare), blank = bare({ ...TEAMS[0], kit: { ...TEAMS[0].kit, pattern: 'claw' } }); check('armalar renksiz de ayırt edilir, hiçbiri boş değil', unlike(art) && art.every((s) => s !== blank && !/undefined|NaN/.test(s)));
  /** the lines and areas of a shirt without their colours */ const cut = (k: Kit) => { drawn.length = 0; shirtTexture(k); return drawn.join(' '); }, first = TEAMS.map((t) => cut(t.kit)); check('formaların deseni de öyle, ikinci forma aynı deseni taşır', unlike(first) && TEAMS.every((t, i) => t.alt.pattern === t.kit.pattern && cut(t.alt) === first[i]) && !odd, odd ? `${odd} bozuk sayı` : '');
}

// ------------------------------------------------------------------
head('2. SÖZLER  kimseye özel bir yetenek ya da oyun tarzı yazılmaz');
{
  check('menüde her kulübün şehri ve sözü iki dilde var', LANGS.every((l) => WORDS[l].city.length === N && WORDS[l].about.length === N && unlike(WORDS[l].city) && unlike(WORDS[l].about)) && TEAMS.every((t, i) => t.city === WORDS.tr.city[i]));
  // all of them play alike (tools/identity.ts, tools/fairclubs.ts): a line that says otherwise is wrong, however well it sounds
  const CLAIM = { tr: /çalım|pres|baskı|kontra|füze|güç|hız|çevik|şut|vuruş|pas\b|usta|yetenek|teknik|yıldız|yenilmez|savun|defans|hücum|atak|saldır|en iyi|uzaktan|kanat/, en: /\b(tricks?|skill\w*|dribbl\w*|press\w*|counter\w*|rockets?|power\w*|speed\w*|fast\w*|quick\w*|pace|strong\w*|strength|beat\w*|unbeat\w*|masters?|attack\w*|defen\w*|shots?|shoot\w*|strik\w*|stars?|best|techni\w*|pass\w*|wings?|long range)\b/ };
  const said = { tr: TEAMS.flatMap((t, i) => [t.motto.tr, t.cheer, WORDS.tr.about[i]]).map((s) => s.toLocaleLowerCase('tr')), en: TEAMS.flatMap((t, i) => [t.motto.en, WORDS.en.about[i]]).map((s) => s.toLowerCase()) }, wrong = LANGS.flatMap((l) => said[l].filter((s) => CLAIM[l].test(s))); check('slogan, pankart ve şehir sözünde vaat yok', !wrong.length, wrong.join(' | ') || `${said.tr.length + said.en.length} söz`);
  check('ölçü eski vaatleri yakalar', CLAIM.tr.test('uzaktan füzeler') && CLAIM.tr.test('hızlı kontra') && CLAIM.en.test('high press, quick counters') && !CLAIM.en.test('city of the bee'));
}

// ------------------------------------------------------------------
head('3. RENKLER  çimde ve karda, kaleciler ve hakemlerle');
{
  /** the two greens of the pitch out of its own shader, as the screen shows them */
  const turf = /mix\(vec3\(([^)]+)\), vec3\(([^)]+)\)/.exec(source('render/pitch.ts').match(/vec3 c = mix\(vec3.*/)?.[0] ?? '')?.slice(1).map((s) => '#' + s.split(',').map((v) => Math.round(255 * (1.055 * (+v) ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('')) ?? [];
  check('çimin iki yeşili bulundu', turf.length === 2 && turf.every((c) => /^#[\da-f]{6}$/.test(c)), turf.join(' '));
  /** a shirt of two halves is seen by either of them */ const seen = (k: Kit, on: string[]) => on.every((g) => apart(k.shirt, g) >= LOST || (k.pattern === 'halves' && apart(k.shirt2, g) >= LOST));
  const racks = TEAMS.map((t) => t.gk), lost: string[] = [], judged: string[] = [], close: string[] = [], bags = new Set<string>(); let least = 999; for (const [h, a] of PAIRS) for (const snow of [false, true]) {
    const on = snow ? [SNOW] : turf, D = dress(TEAMS[h], TEAMS[a], snow, racks), ref = neutral(D[0].kit, D[1].kit), at = `${shorts([TEAMS[h], TEAMS[a]])}${snow ? ' kar' : ''}`; bags.add(ref.shirt);
    for (const t of D) { if (!seen(t.kit, on)) lost.push(`${at}: ${t.short}`); if (!seen(t.gk, on)) lost.push(`${at}: ${t.short} kalecisi`); const near = apart(ref.shirt, t.kit.shirt); least = Math.min(least, near); if (near < CLASH) judged.push(`${at}: ${t.short} ${near.toFixed(0)}`); if (D.some((q) => apart(t.gk.shirt, q.kit.shirt) < CLASH)) close.push(`${at}: ${t.short}`); } if (!seen(ref, on)) lost.push(`${at}: hakem`);
  }
  check('formalar, kaleciler ve hakem zeminde kaybolmaz', !lost.length, lost.slice(0, 6).join(', ') || `${PAIRS.length * 2} kurulum`); check('kaleci ne kendi takımına ne rakibe benzer', !close.length, close.slice(0, 6).join(', ')); check('hakem iki formadan da ayrı', !judged.length, judged.slice(0, 6).join(', ') || `en yakını ${least.toFixed(0)}, sınır ${CLASH}`); check('hakem gerekmedikçe sarısını giyer', bags.size <= REFS.length && neutral(TEAMS[0].kit, TEAMS[1].kit) === REFS[0], [...bags].join(' '));
  const faint = TEAMS.flatMap((t) => [t.kit, t.alt, t.gk].filter((k) => apart(k.number, k.shirt) < CLASH).map((k) => `${t.short} ${k.shirt}`)); check('kalecininki dahil her formada numara okunur', !faint.length, faint.join(', '));
}

// ------------------------------------------------------------------
head('4. SPİKER  yanlış takım söylenmez');
{
  const racks = TEAMS.map((t) => t.gk), twice: string[] = []; for (const [h, a] of PAIRS) for (const snow of [false, true]) { const [x, y] = dress(TEAMS[h], TEAMS[a], snow, racks); if (x.kit.word && x.kit.word === y.kit.word) twice.push(`${shorts([x, y])} ${x.kit.word}`); } check('sahadaki iki takım aynı renk adını almaz', !twice.length, twice.join(', '));
  const words = [...new Set(TEAMS.flatMap((t) => [t.kit.word, t.alt.word]).filter((w) => w !== undefined))]; for (const file of ['voice', 'voice-en']) { const index = JSON.parse(readFileSync(new URL(`../public/assets/${file}.json`, import.meta.url), 'utf8')) as Record<string, unknown[]>, none = words.flatMap((w) => TEAM_LINES.map((l) => `${l}_${w}`)).filter((k) => !index[k]?.length); check(`${file}: söylenen her rengin kaydı var`, !none.length, none.join(' ') || words.join(' ')); }
}

// ------------------------------------------------------------------
head('5. MAÇ TÜRLERİ  her kulüp her yerde oynar, eski kayıtlar yerinde');
{
  const shelf = (o: Record<string, string> = {}) => { const m = new Map(Object.entries(o)); return (k: string, v?: string) => { if (v !== undefined) m.set(k, v); return m.get(k) ?? null; }; }, is = (x: { home: number; away: number }, h: number, a: number) => x.home === h && x.away === a;
  const wrong = PAIRS.flatMap(([home, rival]) => CHOICES.people.flatMap((people) => { const store = shelf(), q = new QuickMatch(N, store); q.set({ mode: 'quick', people, home, rival }); return is(q.fixture(newCup()), home, rival) && is(new QuickMatch(N, store).fixture(newCup()), home, rival) && is(new QuickMatch(N, shelf(), `home=${home}&rakip=${rival}`).fixture(newCup()), home, rival) ? [] : [`${home}-${rival} ${people}`]; })); check('tek kişi, karşılıklı ve aynı takım: seçilince, sonraki açılışta ve adresten', !wrong.length, wrong.slice(0, 6).join(', ') || `${PAIRS.length} eşleşme`);
  const terms = (home: number, away: number) => readTerms({ id: 1, seed: 7, delay: 3, home, away, lines: ['4-4-2', '4-3-3'], half: 110, sky: 0, time: 'night', draw: 'pens' }); check('çevrimiçi: her eşleşme kabul edilir, olmayan kulüp ve aynı kulüp edilmez', PAIRS.every(([h, a]) => { const t = terms(h, a); return !!t && is(t, h, a); }) && [[N, 0], [0, N], [-1, 0], [0, 0.5], [N - 1, N - 1]].every(([h, a]) => terms(h, a) === null));
  /** as much of a film as the choice of the clubs looks at. It knows them by their names */ const film = (h: string, a: string, side: 0 | 1 = 0) => ({ film: { head: { clubs: [h, a].map((name) => ({ name, men: [] })), match: { difficulty: 0.76, sky: 0, time: 'night' } } }, row: 0, side }) as unknown as Take, names = TEAMS.map((t) => t.name);
  check('F8 pozisyonu sahada kendi kulüpleriyle açılır, iki taraftan da', PAIRS.every(([h, a]) => ([0, 1] as const).every((side) => ground(film(names[h], names[a], side), names).clubs.join() === `${h},${a}`))); check('beş kulüplü oyunun kayıtları aynı kulüpleri bulur', FIRST.every((x, h) => FIRST.every((y, a) => h === a || ground(film(x, y), names).clubs.join() === `${h},${a}`)));
  const old = FIRST.every((_, home) => FIRST.every((_, rival) => { if (home === rival) return true; const kept: Partial<Settings> = { mode: 'quick', home, rival }; return is(new QuickMatch(N, shelf({ 'sd.match': JSON.stringify(kept) })).fixture(newCup()), home, rival); })); check('eski maç seçimi aynı kulüplerle gelir', old && new QuickMatch(N, shelf({ 'sd.vs': '3' })).now.rival === 3);
  const mid = readCup('{"r":2,"lives":1,"pts":4200}'), q = new QuickMatch(N, shelf()); check('kupa: ŞİMŞEK, dört tur, aynı rakipler, yarıda kalan sürer', CUP.map((c) => names[c.v]).join() === ['SIMBA CITY', 'TORMENTA', 'RONIN', 'FALKEN'].join() && CUP.every((c, r) => is(q.fixture({ ...newCup(), r }), 0, c.v)) && mid.r === 2 && mid.lives === 1 && mid.pts === 4200 && newCup().lives === 3);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
