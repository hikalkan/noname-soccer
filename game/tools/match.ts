// node tools/match.ts - what is going to be played, without a page: choices that are kept and those of the address, both clubs, the cup beside them, three ways a level score can end in whole matches, shirts that can be told apart, and what the commentator says when it is over: who has won, told to the right people in both languages, or that nobody has
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { Commentator, eventCalls, type Index, type News, type Say } from '../src/audio/commentator.ts';
import { holds } from '../src/audio/lines.ts';
import { CUP, newCup } from '../src/cup.ts';
import { STANDARD } from '../src/game/ability.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev } from '../src/game/types.ts';
import { CHOICES, DEFAULTS, difficulty, QuickMatch, rules, type Fixture, type Key, type Settings, type Store } from '../src/match.ts';
import { apart, CLASH, colours, dress, light, LOST, SNOW } from '../src/player/wardrobe.ts';
import { MORE } from './samples.ts';
registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) }); const { TEAMS } = await import('../src/player/kit.ts');

const DT = 1 / 60, N = TEAMS.length; let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);
/** a browser's memory; `m` is what is in it */
const shelf = (o: Record<string, string> = {}) => { const m = new Map(Object.entries(o)), store: Store = (k, v) => { if (v !== undefined) m.set(k, v); return m.get(k) ?? null; }; return { m, store }; };
const same = (a: object, b: object) => { const flat = (o: object) => JSON.stringify(Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1))); return flat(a) === flat(b); }, like = (a: object, part: object) => Object.entries(part).every(([k, v]) => (a as Record<string, unknown>)[k] === v);
const MINE: Settings = { mode: 'quick', people: 'coop', home: 2, rival: 4, half: 180, sky: 'snow', time: 'day', draw: 'extra', level: 2, layout: 'pad+pad' };

// ------------------------------------------------------------------
head('1. KAYIT  seçilen kalır, bozuk veri kimseyi üzmez');
{
  const first = new QuickMatch(N, shelf().store); check('ilk ziyaret: bugünkü oyun', same(first.now, DEFAULTS) && first.now.draw === 'pens' && first.now.half === 110 && first.now.time === 'night', JSON.stringify(first.now));
  const s = shelf(), a = new QuickMatch(N, s.store); a.set(MINE); check('her seçim yenilemeden sonra yerinde', same(new QuickMatch(N, s.store).now, MINE));
  const broken = ['bozuk{', 'null', '7', '"x"', '[]', '[1,2]', '', '{"home":"2","rival":null,"half":1e9,"sky":4,"time":{},"draw":"x","level":3,"people":[],"mode":0,"layout":false}', `{"home":-1,"rival":${N},"level":0.5}`]; check('bozuk kayıt: varsayılanlar', broken.every((v) => same(new QuickMatch(N, shelf({ 'sd.match': v }).store).now, DEFAULTS)), `${broken.length} çeşit`);
  check('tek bozuk alan ötekileri götürmez', same(new QuickMatch(N, shelf({ 'sd.match': JSON.stringify({ ...MINE, time: 'noon', junk: 1 }) }).store).now, { ...MINE, time: DEFAULTS.time })); check('kayıtta iki taraf aynı kulüpse rakip değişir', like(new QuickMatch(N, shelf({ 'sd.match': '{"home":4,"rival":4}' }).store).now, { home: 4, rival: 5 % N }));
  check('eski anahtarlar okunur, yeni kayıt onlardan önce gelir', like(new QuickMatch(N, shelf({ 'sd.mode': 'quick', 'sd.level': '0', 'sd.vs': '3' }).store).now, { mode: 'quick', level: 0, rival: 3 }) && like(new QuickMatch(N, shelf({ 'sd.level': '0', 'sd.match': '{"level":2}' }).store).now, { level: 2 }) && same(new QuickMatch(N, shelf({ 'sd.mode': 'x', 'sd.level': '9', 'sd.vs': 'NaN' }).store).now, DEFAULTS));
  const shut: Store = () => { throw new Error('SecurityError'); }, c = new QuickMatch(N, shut, 'time=day'), full: Store = (_, v) => { if (v !== undefined) throw new Error('QuotaExceededError'); return null; }, d = new QuickMatch(N, full); check('depolama kapalı ya da dolu: sayfa açık kaldıkça çalışır', c.now.time === 'day' && c.set({ home: 3, draw: 'draw' }) && like(c.now, { home: 3, draw: 'draw' }) && d.set({ level: 0 }) && d.now.level === 0);
}

// ------------------------------------------------------------------
head('2. ADRES  önce gelir, ama misafirdir');
{
  const s = shelf({ 'sd.match': JSON.stringify(MINE) }), was = JSON.stringify([...s.m]), q = new QuickMatch(N, s.store, '?home=3&rakip=1&draw=draw&time=evening&yagmur=1&sure=25&zorluk=0&mode=versus&seed=3'), asked = { mode: 'quick', people: 'versus', home: 3, rival: 1, half: 25, sky: 'rain', time: 'evening', draw: 'draw', level: 0 };
  check('adresteki her şey geçerli', like(q.now, asked) && q.now.layout === MINE.layout); check('kayda hiçbiri yazılmaz', same(q.saved, MINE) && JSON.stringify([...s.m]) === was);
  q.set({ time: 'day' }); q.pick('home', 0); check('seçilen adrestekinin yerini alır, öteki adres değerleri ne değişir ne kaydedilir', like(q.now, { ...asked, time: 'day', home: 0 }) && same(new QuickMatch(N, s.store).now, { ...MINE, time: 'day', home: 0 }), JSON.stringify(q.saved));
  const now = (u: string, kept: Partial<Settings> = {}) => new QuickMatch(N, shelf({ 'sd.match': JSON.stringify({ ...DEFAULTS, ...kept }) }).store, u).now;
  check('takım ya da maç sonu yazmak hızlı maç demektir, süre ve hava değildir', ['home=2', 'rakip=2', 'draw=draw'].every((u) => now(u).mode === 'quick') && ['sure=30', 'yagmur=2', 'time=day', 'zorluk=2'].every((u) => now(u).mode === 'cup')); check('mode ve auto', like(now('mode=coop'), { mode: 'quick', people: 'coop' }) && like(now('mode=single', { people: 'versus' }), { mode: 'quick', people: 'single' }) && now('mode=cup&rakip=2').mode === 'cup' && like(now('auto&mode=versus', { people: 'coop' }), { mode: 'quick', people: 'single' }));
  check('tek yazılan kulüp ötekini yerinden ederse yer değişirler', like(now('home=4', { home: 1, rival: 4 }), { home: 4, rival: 1 }) && like(now('rakip=0'), { home: 1, rival: 0 })); check('ikisi de yazılınca ikisi de yerinde, kim kayıtlı olursa olsun', TEAMS.every((_, h) => TEAMS.every((_, r) => TEAMS.every((_, k) => { const n = now(`home=${h}&rakip=${r}`, { home: k, rival: (k + 1) % N }); return n.home === h && (h === r ? n.rival !== h : n.rival === r); }))));
  check('anlamsız değerler yok sayılır', like(now('home=9&rakip=abc&draw=foo&time=noon&sure=-5&zorluk=x&yagmur=y&mode=zzz'), { ...DEFAULTS, mode: 'quick' }) && like(now('home=&rakip=1.5&sure=Infinity&zorluk='), { ...DEFAULTS, mode: 'quick' })); check('eskisi gibi: ?yagmur yağmur, sınırı aşan zorluk en yakını, her süre olur', now('yagmur').sky === 'rain' && now('yagmur=0').sky === 'clear' && now('yagmur=7').sky === 'snow' && now('zorluk=9').level === 2 && now('zorluk=-1').level === 0 && now('sure=7.5').half === 7.5);
}

// ------------------------------------------------------------------
head('3. SEÇİM  iki taraf hiçbir zaman aynı kulüp değil');
{
  const m = new QuickMatch(N, shelf().store), heard: string[] = [], off = m.onChange((k) => heard.push([...k].sort().join('+')));
  check('ötekinin kulübünü seçmek yer değiştirir', m.pick('home', 1) && like(m.now, { home: 1, rival: 0 }) && m.pick('rival', 1) && like(m.now, { home: 0, rival: 1 })); check('takas', m.swap() && like(m.now, { home: 1, rival: 0 })); check('dinleyen neyin değiştiğini duyar', heard.join(' ') === 'home+rival home+rival home+rival', heard.join(' '));
  heard.length = 0; check('aynısını seçmek değişiklik değildir', !m.pick('home', 1) && !m.set({ level: 1, time: 'night' }) && !heard.length); check('anlamsız seçim yok sayılır', !m.set({ home: N + 2, rival: -1, half: 33, level: 5 as 0, sky: 'fog' as 'rain' }) && !heard.length && same(m.now, { ...DEFAULTS, home: 1, rival: 0 })); off(); m.step('time'); check('dinlemeyi bırakan duymaz', !heard.length);
  const tour = (at: 'home' | 'rival', by: number) => { const seen = [m.now[at]]; for (let i = 0; i < N - 2; i++) { m.turn(at, by); seen.push(m.now[at]); } m.turn(at, by); return new Set(seen).size === N - 1 && m.now[at] === seen[0]; }, other = m.now.rival; check('sırayla gezmek ötekini atlar ve başa döner', tour('home', 1) && tour('home', -1) && m.now.rival === other && tour('rival', 1) && tour('rival', -1));
  const met = new Set(Array.from({ length: 200 }, (_, i) => m.another(() => i / 200))); check('yeni rakip: ne şimdiki ne ben, geri kalan herkes çıkabilir', met.size === N - 2 && !met.has(m.now.rival) && !met.has(m.now.home) && m.another(() => 1) < N); check('düğmeyle dolaşmak her seçeneği gösterir', (Object.keys(CHOICES) as (keyof typeof CHOICES)[]).every((k) => { const was = m.now[k], seen = new Set<unknown>(); for (const _ of CHOICES[k]) { m.step(k); seen.add(m.now[k]); } const back = m.now[k] === was; m.step(k, -1); m.step(k); return back && m.now[k] === was && seen.size === CHOICES[k].length; }));
  { const s = shelf(), q = new QuickMatch(N, s.store, 'sure=25'); q.step('half'); check('listede olmayan süreden sonra ilk seçenek', q.now.half === 60 && new QuickMatch(N, s.store).now.half === 60); }
  // whatever is pressed in whatever order, with an address and without one
  let R = 1; const rnd = (n: number) => (R = (R * 48271) % 2147483647) % n; let twins = 0, lost = 0, leaks = 0, ops = 0; for (let g = 0; g < 60; g++) {
    const s = shelf(), url = [`home=${rnd(N + 1)}`, `rakip=${rnd(N + 1)}`, 'time=day', 'draw=draw', 'sure=9'].filter(() => rnd(2)).join('&'), q = new QuickMatch(N, s.store, url), chose = new Set<Key>(); for (let i = 0; i < 50; i++) { ops++; const at = rnd(2) ? 'home' : 'rival', k = (['half', 'time', 'draw', 'level', 'sky'] as const)[rnd(5)]; switch (rnd(4)) { case 0: q.pick(at, rnd(N)); break; case 1: q.turn(at, rnd(2) ? 1 : -1); break; case 2: q.swap(); break; default: q.step(k); chose.add(k); } if (q.now.home === q.now.rival || q.saved.home === q.saved.rival) twins++; if (!same(new QuickMatch(N, s.store).now, q.saved)) lost++; if (q.saved.half === 9 || (!chose.has('time') && q.saved.time !== DEFAULTS.time) || (!chose.has('draw') && q.saved.draw !== DEFAULTS.draw)) leaks++; }
  } check('karışık basışlarda da: ikiz yok, kayıt kaybı yok, adresten sızan yok', !twins && !lost && !leaks, `${ops} seçim`);
}

// ------------------------------------------------------------------
head('4. KUPA VE HIZLI MAÇ  yan yana, birbirine karışmadan');
{
  const m = new QuickMatch(N, shelf().store); m.set({ ...MINE, mode: 'cup', level: 0 }); const cup = newCup(), round = (r: number) => m.fixture({ ...cup, r });
  check('kupa: ŞİMŞEK, turun rakibi ve havası, gece, uzatma + seri, tek kişi', CUP.every((c, r) => same(round(r), { cup: true, home: 0, away: c.v, people: 'single', half: 110, sky: c.sky, time: 'night', draw: 'extra', level: 0, d: c.d })), CUP.map((_, r) => TEAMS[round(r).away].short).join(' ')); check('kuralları da öyle', CUP.every((_, r) => { const k = rules(round(r)); return k.extra === true && !k.draw && k.seats!.join() === '0'; }));
  m.set({ mode: 'quick' }); check('hızlı maça dönünce benim kulüplerim ve ayarlarım', same(m.fixture(cup), { cup: false, home: 2, away: 4, people: 'coop', half: 180, sky: 2, time: 'day', draw: 'extra', level: 0, d: 0 }), JSON.stringify(m.fixture(cup))); m.set({ sky: 'random' }); check('rastgele hava maç kurulurken belli olur', m.fixture(cup).sky === null);
  const u = new QuickMatch(N, shelf().store, 'yagmur=2&sure=30&time=day'); check('tanılama: adresteki hava, süre ve gün kupada da geçerli', like(u.fixture(cup), { cup: true, sky: 2, half: 30, time: 'day', draw: 'extra' })); const w = new QuickMatch(N, shelf().store, 'mode=cup&home=3&draw=draw&rakip=2'); check('kupanın takımları ve maç sonu adresle değişmez', like(w.fixture(cup), { cup: true, home: 0, away: CUP[0].v, draw: 'extra' }));
  const seats = (p: Settings['people']) => rules({ ...m.fixture(cup), people: p }).seats!.join(); check('dört mod', seats('single') === '0' && seats('versus') === '0,1' && seats('coop') === '0,0');
}

// ------------------------------------------------------------------
head('5. ZORLUK  maçtan önce seçilen, rakibin kararlarını değiştirir, kimsenin oyuncularını değil');
/** the match as app.ts puts it together */
const kick = (f: Fixture, seed: number, human = true) => new Sim({ ...rules(f), seed, human });
const quick = (o: Partial<Fixture> = {}): Fixture => ({ cup: false, home: 0, away: 1, people: 'single', half: 40, sky: 0, time: 'night', draw: 'pens', level: 1, d: 0, ...o }), /** what the eleven of a side can do, man by man */ men = (S: Sim, t: number) => S.ps.slice(t * 11, t * 11 + 11).map((p) => [p.speed, p.skill, p.power, p.left].join(' ')).join();
{
  const [a, b, c] = ([0, 1, 2] as const).map((level) => kick(quick({ level }), 5)), all = men(b, 0), tie = (level: Fixture['level'], r: number) => ({ ...quick({ level, d: CUP[r].d, away: CUP[r].v, draw: 'extra' }), cup: true }), odd: string[] = []; let n = 0;
  for (const level of CHOICES.level) for (const f of [...CHOICES.people.flatMap((people) => TEAMS.map((_, i) => quick({ level, people, home: i, away: (i + 1) % N }))), ...CUP.map((_, r) => tie(level, r))]) { n++; const S = kick(f, 5); if (men(S, 0) !== all || men(S, 1) !== all || S.ps.some((p) => p.skill !== STANDARD)) odd.push(`${f.cup ? 'kupa' : f.people} zorluk ${level} ${TEAMS[f.home].short}-${TEAMS[f.away].short}`); }
  check('zorluk, mod ve kupa turu ne olursa olsun iki takımın bütün oyuncuları birebir aynı', !odd.length, odd.slice(0, 4).join(', ') || `${n} kurulum`);
  // what is left of a level is what the computer decides: `hard` sharpens it, `room` is the time it leaves a man on the ball
  check('zorluk rakibin kararlarında: keskinleşir, topa daha az süre tanır', [[a, b], [b, c]].every(([x, y]) => x.cfg.difficulty < y.cfg.difficulty && x.hard < y.hard && x.room > y.room), [a, b, c].map((S) => `${S.cfg.difficulty}: ${S.hard.toFixed(2)}, ${S.room.toFixed(2)}`).join(' | '));
  const way = CHOICES.level.map((level) => CUP.map((_, r) => kick(tie(level, r), 5))); check('kupada tur da kararlara eklenir, sınırı aşmaz', CUP.every((r) => CHOICES.level.every((level) => { const d = difficulty({ people: 'single', level, d: r.d }); return d >= 0.35 && d <= 0.98; })) && way.every((l) => l.every((S, i) => !i || ((S.cfg.difficulty > l[i - 1].cfg.difficulty || S.cfg.difficulty === 0.98) && S.hard >= l[i - 1].hard && S.room <= l[i - 1].room)) && l.at(-1)!.hard > l[0].hard), way.map((l) => l.map((S) => S.cfg.difficulty.toFixed(2)).join(' ')).join(' | ')); const plays = kick(quick(), 1).sty(1); check('hangi kulüpler olursa olsun iki taraf aynı futbolu oynar', STYLES.includes(plays) && TEAMS.every((_, home) => TEAMS.every((_, away) => { const S = kick(quick({ home, away }), 1); return S.sty(0) === plays && S.sty(1) === plays; })));
  let unlike = 0; for (const [home] of TEAMS.entries()) for (const [away] of TEAMS.entries()) if (home !== away) for (const level of [0, 1, 2] as const) { const S = kick(quick({ home, away, level, people: 'versus' }), 9); if (men(S, 0) !== all || men(S, 1) !== all || S.sty(0) !== S.sty(1) || S.cfg.difficulty !== 0.76) unlike++; } check('karşılıklı: hangi kulüpler, hangi zorluk olursa olsun iki taraf eşit', !unlike, `${N * (N - 1) * 3} kurulum`);
}

// ------------------------------------------------------------------
head('6. MAÇ SONU  aynı maç, üç kural');
/** the lines of some news in their order, with the side a team line is about */
const talk = (n: News | Say): string[] => (typeof n === 'string' ? [n] : [...n.lines.map((l) => (n.side === undefined ? l : `${l}:${n.side}`)), ...(n.then ?? []).flatMap(talk)]);
/** none of this may be said before it is over */
const OVER = /^(full_time|draw|p[12]_wins|you_\w+|team_win:\d|team_champions:\d|won|lost)$/;
/** what has to follow the whistle: nobody has won, the home side has, the others have. cpu = nobody is playing */
const LAST = { single: ['draw', 'team_win:0 you_win', 'team_win:1 you_lose'], coop: ['draw', 'team_win:0 you_win', 'team_win:1 you_lose'], versus: ['draw', 'p1_wins', 'p2_wins'], cpu: ['draw', 'team_win:0', 'team_win:1'] };
type Who = keyof typeof LAST; const WHO = Object.keys(LAST) as Who[], due = (who: Who, won: number) => `full_time ${LAST[who][won + 1]}`, ahead = ([a, b]: number[]) => (a === b ? -1 : a > b ? 0 : 1), people = (who: Who) => (who === 'cpu' ? 'single' : who);
/** a whole match and where it stood at the end of ninety minutes. Every step of it goes into one number, as in localplay.ts. `goals` = the score it begins with, `won` is counted from goals and kicks alone; `says` is what is told before the last whistle, `on` when a level match goes on, `last` when it is over. `arrange` lays hands on it before every step */
const whole = (f: Fixture, seed: number, o: object = {}, [...goals]: readonly [number, number] = [0, 0], arrange: (S: Sim) => void = () => {}) => {
  const S = new Sim({ ...rules(f), seed, human: false, ...o }), hands = [newInput(), newInput()] /* people leave the match to their men, only at the mark they lean to one side or the other */, per = new Set<number>(), says: string[] = [], on: string[] = [], last: string[] = [], kicks = [0, 0]; let h = 2166136261, at90 = 0, n = 0; const add = (v: number) => { h = Math.imul(h ^ Math.round(v * 1e6), 16777619) >>> 0; }; S.score = [...goals]; S.setPhase('kickoff');
  for (; n < 60 * 900 && S.phase !== 'full'; n++) {
    arrange(S); for (const [i, I] of hands.entries()) I.mz = S.pk ? Math.sin(S.now * (3 + i * 2) + i) : 0; S.step(DT, hands); per.add(S.period); const b = S.ball; for (const v of [b.x, b.y, b.z, S.rng.s, S.score[0], S.score[1]]) add(v); for (const p of S.ps) { add(p.x); add(p.z); }
    for (const e of S.events.splice(0) as Ev[]) { const w = eventCalls(e, S).flatMap(talk); if (e.e === 'phase' && e.p === 'full') last.push(...w); else says.push(...w); if (e.e === 'phase' && e.p === 'half' && (S.next === 'extra' || S.next === 'shootout')) on.push(...w); if (e.e === 'goal') goals[e.team]++; if (e.e === 'so' && e.ok) kicks[e.team]++; }
    if (!at90 && S.period === 2 && (S.phase === 'half' || S.phase === 'full')) at90 = h; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
  }
  return { S, h, at90, n, periods: [...per].join(''), says, on, last, won: ahead(goals) < 0 ? ahead(kicks) : ahead(goals) };
};
/** Leaves nothing to chance that an ending hangs on, whatever the football is like: the time of every half is up as soon as it has been kicked off, with nobody's attack left to be played (`over`), so the score stays what it was, and every kick from the mark, once it has been struck,
 *  is right in front of the open corner, or past the post already, as it takes for `won` to win. Kick-offs, periods, whistles, which kick counts, when it is decided and who has won: all of that is the match's own */
const settle = (won: Side | -1) => (S: Sim) => {
  const { so } = S; if (!so) { if (S.phase === 'play' && S.time < S.len) Object.assign(S, { time: S.len, addT: 0, over: 99 }); return; }
  if (so.stage !== 'flight' || so.t) return; const ok = so.turn === won; Object.assign(S.ball, { x: so.end * (F.HX + (ok ? -0.1 : 0.7)), y: 1, z: F.GW + (ok ? -1 : 3), vx: so.end * 24, vy: 0, vz: 0, curl: 0, lift: 0, wob: 0 });
};
/** is the right thing said at its end, and nothing of it any earlier? */
const told = (r: ReturnType<typeof whole>, who: Who) => r.S.phase === 'full' && r.S.winner === r.won && r.last.join(' ') === due(who, r.won) && !r.on.length && !r.says.some((l) => OVER.test(l));
/** the periods a match may have under each rule, the fifth is the shoot-out */
const WAYS: Record<Settings['draw'], string[]> = { draw: ['12'], extra: ['12', '1234', '12345'], pens: ['12', '125'] };
/** has it been played by its rule? Only a shoot-out parts a level score, and only `draw` may leave it level */
const ruled = ({ S, periods }: ReturnType<typeof whole>, draw: Settings['draw']) => { const so = periods.endsWith('5'), side = ahead(S.score); return WAYS[draw].includes(periods) && !!S.so === so && (so ? side < 0 && S.winner >= 0 && S.winner === S.so!.won : S.winner === side && (side >= 0 || draw === 'draw')); };
{
  let level = 0, clear = 0, apart90 = 0, unlike = 0, never = 0, seed = 1; const wrong: string[] = [], how = { draw: 0, extra: 0, late: 0, pens: 0 };
  /** the endings the matches so far have not shown often enough. The 24 are always played, then MORE at the most while there are any */
  const lack = () => Object.entries({ 'galibi olan': clear > 4, berabere: level > 3, 'uzatmada biten': how.extra > 0, 'seride biten': how.late > 0 }).filter(([, ok]) => !ok).map(([k]) => k); for (; seed <= 24 || (seed <= 24 + MORE && lack().length); seed++) {
    const home = seed % N, away = (seed * 2 + 1) % N === home ? (home + 1) % N : (seed * 2 + 1) % N, [d, x, p] = (['draw', 'extra', 'pens'] as const).map((draw) => whole(quick({ home, away, draw }), seed)), all = [d, x, p]; if (new Set(all.map((r) => r.at90)).size > 1) apart90++; if (all.some((r) => r.S.phase !== 'full')) never++;
    for (const r of all) if (!told(r, 'cpu')) wrong.push(`${seed} ${r.S.score.join('-')} ${r.periods}: ${r.last.join(' ')}`);
    if (d.S.score[0] !== d.S.score[1]) { clear++; if (new Set(all.map((r) => r.h)).size > 1 || all.some((r) => r.periods !== '12' || r.S.winner !== (r.S.score[0] > r.S.score[1] ? 0 : 1) || r.S.so)) unlike++; continue; }
    level++; if (d.periods === '12' && d.S.winner === -1 && !d.S.so) how.draw++; else wrong.push(`${seed} draw ${d.periods}`);
    if (x.S.winner >= 0 && (x.S.so ? x.periods === '12345' && x.S.so.won >= 0 : x.periods === '1234' && x.S.score[0] !== x.S.score[1])) x.S.so ? how.late++ : how.extra++; else wrong.push(`${seed} extra ${x.periods}`); if (p.periods === '125' && p.S.so && p.S.winner === p.S.so.won && p.S.winner >= 0) how.pens++; else wrong.push(`${seed} pens ${p.periods}`);
  }
  check('her türlü bitiş görüldü', !lack().length, lack().length ? `${seed - 25} ek maçta da eksik: ${lack().join(', ')}` : `24 + ${seed - 25} maç`); check('90. dakikaya kadar üçü adım adım aynı maç', !apart90 && !never, `${level + clear} maç, ${level} berabere`); check('galibi olan maçı kural değiştirmez', clear > 4 && !unlike, `${clear} maç`); check('berabere: düdükle biter, kazanan yok', level > 3 && how.draw === level, `${how.draw} maç`); check('uzatma: iki devre, hâlâ eşitse seri', how.extra + how.late === level, `${how.extra} uzatmada, ${how.late} seride`); check('doğrudan penaltı: uzatmasız seri', how.pens === level); check('spiker beraberlikte kimseyi kazandırmaz, ötekilerde kazananı söyler', !wrong.length, wrong.slice(0, 4).join(' | ')); check('biten maçta “Eşitlik sürüyor” denmez', !holds('Eşitlik sürüyor.', []) && holds('Eşitlik sürüyor.', ['on']));
  const cup = { ...quick({ draw: 'extra', d: 0.1, away: 3 }), cup: true }; let open = 0; for (let seed = 40; seed < 52; seed++) { const r = whole(cup, seed); if (r.S.winner < 0 || !told(r, 'cpu') || !ruled(r, 'extra')) open++; } check('kupa maçının her zaman kazananı var', !open, '12 maç');
  check('yeni alan verilmezse Sim eskisi gibi', [3, 4].every((seed) => { const f = quick({ draw: 'pens' }); return whole(f, seed).h === whole(f, seed, { draw: undefined, extra: undefined }).h; }));
  { // people who play get told as well: alone or together they win or lose, of two rivals he calls the one who has won, and a draw is a draw for everybody. First whole matches, then every ending built on purpose, then all of them in the words of both languages
    const LEAD = [[0, 0], [2, 0], [0, 2]] as const /* nobody moves the people here, they would hardly ever win in ninety minutes */; for (const who of ['single', 'coop', 'versus'] as const) {
      const wrong: string[] = [], met: Record<string, number> = {}; let seed = 0; const play = (draw: Settings['draw'], lead: (typeof LEAD)[number], arrange?: (S: Sim) => void) => { const r = whole(quick({ people: who, draw, away: 1 + (seed % (N - 1)) }), seed, { human: true }, lead, arrange); if (!told(r, who) || !ruled(r, draw)) wrong.push(`${seed} ${draw} ${r.S.score.join('-')} ${r.periods}: ${r.last.join(' ')}`); return [`${LAST[who][r.won + 1]}${r.S.so ? ' (seri)' : ''}`, r.periods] as const; };
      while (seed < 12) { const lead = LEAD[++seed % 3]; for (const draw of CHOICES.draw) { const [end] = play(draw, lead); met[end] = (met[end] ?? 0) + 1; } }
      // Which endings the twelve have is luck, and no number of further matches makes it certain. So every one is built as well, each time: by the whistle, and by kicks right after ninety minutes and after extra time. It has to come out as it was built, and is checked like the twelve
      const built = [...LEAD.map((lead, i) => [LAST[who][i], '12', i ? 'pens' : 'draw', lead, (i - 1) as Side | -1] as const), ...([0, 1] as const).flatMap((won) => ([['125', 'pens'], ['12345', 'extra']] as const).map(([periods, draw]) => [`${LAST[who][won + 1]} (seri)`, periods, draw, LEAD[0], won] as const))];
      const lack = built.flatMap(([end, periods, draw, lead, won]) => { seed++; const [got, way] = play(draw, lead, settle(won)); return got === end && way === periods ? [] : [`${end} ${periods} kuruldu, ${got} ${way} çıktı`]; });
      check(`${who}: maçlar doğru sözle biter, düdükten önce ve uzatmaya, seriye giderken sonuç söylenmez`, !wrong.length && !lack.length, [...wrong.slice(0, 4), ...lack].join(' | ') || `${12 * CHOICES.draw.length} maç: ${Object.entries(met).map(([k, n]) => `${k} ${n}`).join(', ')}; kurulan ${built.length} bitişin hepsi çıktı`);
    }
    const moment = (who: Who, phase: 'half' | 'full', o: object) => { const S = kick(quick({ people: people(who), away: 3 }), 2, who !== 'cpu'); Object.assign(S, { period: 2, ...o }); S.events.length = 0; S.setPhase(phase); return S.events.splice(0).flatMap((e) => eventCalls(e, S)); };
    const ENDS: { score: [number, number]; so?: { won: number }; won: number }[] = [{ score: [0, 0], won: -1 }, { score: [2, 2], won: -1 }, { score: [1, 0], won: 0 }, { score: [0, 3], won: 1 }, { score: [1, 1], so: { won: 0 }, won: 0 }, { score: [1, 1], so: { won: 1 }, won: 1 }], lines = (who: Who, e: (typeof ENDS)[number]) => moment(who, 'full', e.so ? { ...e, period: 5 } : e).flatMap(talk).join(' ');
    check('beraberlik her modda aynı söz', WHO.every((w) => ENDS.filter((e) => e.won < 0).every((e) => lines(w, e) === 'full_time draw'))); check('kazanmak ve kaybetmek yerinde duruyor, seride de', WHO.every((w) => ENDS.every((e) => lines(w, e) === due(w, e.won))), WHO.map((w) => lines(w, ENDS[3])).join(' | '));
    /** the sentences only one ending may have, and what any sentence sounds like that says it is over */
    const ONLY: Record<string, Record<string, string[]>> = { voice: { draw: ['Maç berabere bitti!'], p1_wins: ['Birinci oyuncu kazandı!'], p2_wins: ['İkinci oyuncu kazandı!'] }, 'voice-en': { draw: ["It's a draw!", 'The match ends level!'], p1_wins: ['Player one wins!'], p2_wins: ['Player two wins!'] } }, DONE = /bitti|sona erdi|sona eriyor|son düd|berabere|paylaş|kazandı|full time|final whistle|the end|all over|and that is that|draw|level|wins/i;
    const sides = [TEAMS[0].kit.word!, TEAMS[3].kit.word!] as const, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296; for (const [file, only] of Object.entries(ONLY)) {
      const index = JSON.parse(readFileSync(new URL(`../public/assets/${file}.json`, import.meta.url), 'utf8')) as Index, wrong: string[] = [], early: string[] = [], heard = new Set<string>(); let n = 0;
      const hear = (news: (News | Say)[]) => { const c = new Commentator(index, null, dice(++n * 31)), said: { kind: string; text: string }[] = []; c.sides = sides; for (const x of news) c.say(x); for (let t = 0; t < 12; t += DT) { const q = c.step(DT); if (q) said.push({ kind: q.kind, text: index[q.kind][q.i].t }); } return { kinds: said.map((s) => s.kind).join(' '), texts: said.map((s) => s.text) }; };
      for (const who of WHO) for (let v = 0; v < 12; v++) {
        for (const e of ENDS) { const { kinds, texts } = hear(moment(who, 'full', e.so ? { ...e, period: 5 } : e)), want = due(who, e.won).replace(/team_win:(\d)/, (_, t) => `team_win_${sides[+t]}`); for (const t of texts) heard.add(t); if (kinds !== want || Object.entries(only).some(([k, l]) => want.split(' ').includes(k) !== texts.some((t) => l.includes(t)))) wrong.push(`${who} ${e.score.join('-')}: ${texts.join(' ')}`); }
        for (const [next, kind] of [['extra', 'extra_time'], ['shootout', 'shootout']] as const) { const { kinds, texts } = hear([...moment(who, 'half', { score: [1, 1], next }), next]); if (kinds !== kind || texts.some((t) => DONE.test(t))) early.push(`${who} ${next}: ${texts.join(' ')}`); }
      }
      check(`${file}: draw and winner calls match the result and player`, !wrong.length && Object.values(only).flat().every((t) => heard.has(t)), wrong.length ? wrong.slice(0, 4).join(' | ') : Object.values(only).flat().join(' '));
      const unrecognized = ['full_time', ...Object.keys(only)].flatMap(k => index[k].filter(c => !DONE.test(c.t)).map(c => c.t));
      check(`${file}: no full-time call before extra time or penalties`, !early.length, early.slice(0, 4).join(' | '));
      check(`${file}: all final result lines are recognized`, !unrecognized.length, [...new Set(unrecognized)].join(' | '));
    }
  }
}

// ------------------------------------------------------------------
head('7. FORMALAR  sahada ve karda ayırt edilir');
{
  const racks = TEAMS.map((t) => t.gk), clash: string[] = [], snowed: string[] = [], gloves: string[] = [], other: string[] = [], changes: string[] = []; let kept = 0, shuffled = 0;
  for (const [h, H] of TEAMS.entries()) for (const [a, A] of TEAMS.entries()) if (h !== a) for (const snow of [false, true]) {
    const [x, y] = dress(H, A, snow, racks), at = `${H.short}-${A.short}${snow ? ' kar' : ''}`; if (apart(x.kit.shirt, y.kit.shirt) < CLASH) clash.push(at); if (snow && [x, y].some((t) => apart(t.kit.shirt, SNOW) < LOST)) snowed.push(at); if (x !== H || y !== A) changes.push(`${at} ${[x, y].filter((t) => t.own && t.kit !== t.own).map((t) => t.short).join('+') || 'yalnız kaleci'}`); if (![x.gk, y.gk].every((k) => [x, y].every((t) => apart(k.shirt, t.kit.shirt) >= CLASH))) gloves.push(at);
    if ([[x, H], [y, A]].some(([t, T]) => colours(t) !== T.kit || (['name', 'short', 'city', 'players', 'squad', 'skin', 'cheer', 'cast', 'motto'] as const).some((k) => t[k] !== T[k]))) other.push(at); const again = dress(H, A, snow, racks); if (again[0] === x && again[1] === y) kept++; else shuffled++;
  }
  check(`${N * (N - 1)} eşleşmenin hiçbirinde iki forma karışmaz`, !clash.length, clash.join(' ')); check('karda beyaz forma yok', !snowed.length, snowed.join(' ')); check('forma değişse de değişmese de iki kaleci iki formadan ayrı',!gloves.length, gloves.join(' ')); check('arma, isimler, yüzler, bedenler ve tezahürat kulübünki kalır', !other.length, other.join(' ')); check('aynı eşleşme aynı formayı bulur, yenisi üretilmez', !shuffled, `${kept} kurulum`); check('gerek yoksa kimse değişmez', changes.length > 0 && changes.length < N * (N - 1) * 1.2, changes.join(', '));
  check('kupadaki eşleşmeler bugünkü formalarla', CUP.every((c) => { const [x, y] = dress(TEAMS[0], TEAMS[c.v], c.sky === 2, racks); return x === TEAMS[0] && y === TEAMS[c.v]; })); check('ikinci forma kulübün kendi renginden, numarası okunur', TEAMS.every((t) => [t.kit.shirt2, t.kit.accent].includes(t.alt.shirt) && [t.kit, t.alt].every((k) => apart(k.number, k.shirt) >= CLASH))); check('açık forma üstünde koyu yazı', light('#f4f5f7') && light('#e9eef3') && !light('#c5081c') && !light('#1b1f6e'));
}

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
