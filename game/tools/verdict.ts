// node tools/verdict.ts [tr|en] - the three sentences after the whistle: it is over, these have won, and what that makes of you. They come in one breath, so no word comes back in them in another form: "Galibiyet Kırmızıların! Galibiyet senin!" It compares the words themselves and knows nothing of how he chooses. And he would rather repeat a word than leave a sentence out
import { readFileSync } from 'node:fs';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { Commentator, RULES, eventCalls, type Index, type News, type Say, type Shelf } from '../src/audio/commentator.ts';
import { COLOURS, holds, type Colour } from '../src/audio/lines.ts';

type Lang = 'tr' | 'en'; const FILE: Record<Lang, string> = { tr: 'voice', en: 'voice-en' }, ALL: Lang[] = ['tr', 'en'], LANG = ALL.filter((l) => !process.argv[2] || l === process.argv[2]); if (!LANG.length) throw new Error(`dil yok: ${process.argv[2]}`);
const DT = 1 / 60, SLACK = 0.05, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[]) => (l.length ? `${l.length}: ${l.slice(0, 5).join(' | ')}` : '');
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

// ---------------------------------------------------------------- words
/** what every sentence is full of */
const SMALL = new Set(['the', 'and', 'for', 'you', 'that', 'all', 'not']);
const words = (l: Lang, t: string) => (t.toLocaleLowerCase(l).match(/\p{L}+/gu) ?? []).filter((w) => w.length > 2 && !SMALL.has(w));
/** the same word in another form: one begins with the other, or both with the same five letters */
const kin = (a: string, b: string) => { const n = Math.min(a.length, b.length, 5); return a.slice(0, n) === b.slice(0, n); };
/** the words that come back in a later sentence */
const again = (l: Lang, texts: readonly string[]) => texts.flatMap((t, i) => words(l, t).filter((w) => texts.slice(0, i).some((s) => words(l, s).some((x) => kin(x, w)))));
{
  const twice: [Lang, string[]][] = [['tr', ['Son düdük!', 'Galibiyet Kırmızıların!', 'Galibiyet senin!']], ['tr', ['Maçı Morlar kazandı!', 'Kazandın!']], ['tr', ['Ve maç bitti!', 'Maçı Maviler kazandı!']], ['en', ['Victory for the Reds!', 'Victory is yours!']], ['en', ['The Reds win it!', 'You win!']], ['en', ['Full time!', 'The Blues win it!', 'Not this time!']]];
  const once: [Lang, string[]][] = [['tr', ['Son düdük!', 'Galibiyet Kırmızıların!', 'Kazandın!']], ['tr', ['Son düdük!', 'Maçı Sarılar kazandı!', 'Galibiyet senin!']], ['en', ['The final whistle!', 'The Whites win it!', 'Victory is yours!']], ['en', ["It's all over!", 'Victory for the Reds!', 'You win!']]];
  check('denetim tekrarı tanıyor, benzer sözcüğe takılmıyor', twice.every(([l, t]) => again(l, t).length === 1) && once.every(([l, t]) => !again(l, t).length));
}

// ---------------------------------------------------------------- a match that is over, and somebody who tells it
/** who is there: the seats, null = the computer plays against itself */
const MODES: Record<string, readonly Side[] | null> = { 'tek kişi': [0], 'aynı takım': [0, 0], 'kimse yok': null };
/** what the game tells him when this side has won, by its own rules */
const over = (seats: readonly Side[] | null, won: Side) => { const S = new Sim({ half: 60, difficulty: 0.76, seed: 1, human: !!seats, seats: seats ?? undefined }, [0.8, 0.8]); S.period = 2; S.score = won ? [1, 2] : [2, 1]; S.events.length = 0; S.setPhase('full'); return S.events.splice(0).flatMap((e) => eventCalls(e, S)); };
const due = (seats: readonly Side[] | null, won: Side, sides: readonly [Colour, Colour] | null) => ['full_time', ...(sides ? [`team_win_${sides[won]}`] : []), ...(seats ? [won ? 'you_lose' : 'you_win'] : [])];
interface Said { t: number; e: number; kind: string; text: string }
class Ear {
  spk: Commentator; private ix: Index;
  constructor(ix: Index, seed: number, sides: readonly [Colour, Colour] | null, memory: string | null = null, shelf?: Shelf) { this.ix = ix; this.spk = new Commentator(ix, memory, dice(seed), shelf); this.spk.sides = sides; }
  /** another match is over: everything he says to that */
  end(news: readonly (News | Say)[]) { const said: Said[] = []; this.spk.match(); for (const n of news) this.spk.say(n); for (let t = DT; t < 11; t += DT) { const q = this.spk.step(DT); if (q) { const { d, t: text } = this.ix[q.kind][q.i]; said.push({ t, e: t + d, kind: q.kind, text }); } } return said; }
}
const texts = (s: readonly Said[]) => s.map((x) => x.text), kinds = (s: readonly Said[]) => s.map((x) => x.kind).join(' ');
/** each of them on time, right behind the one before */
const flows = (s: readonly Said[]) => s.every((x, i) => Math.abs(x.t - (i ? s[i - 1].e + RULES.more.wait : RULES.end.wait)) < SLACK);

for (const l of LANG) {
  const ix = JSON.parse(readFileSync(new URL(`../public/assets/${FILE[l]}.json`, import.meta.url), 'utf8')) as Index, c = (name: string, ok: boolean, got: unknown = '') => check(`${l}: ${name}`, ok, got);
  { // everybody against everybody, and shirts nobody has a word for
    const wrong: string[] = [], twice: string[] = [], reds = new Set<string>(), pairs: (readonly [Colour, Colour] | null)[] = [null, ...COLOURS.flatMap((a) => COLOURS.filter((b) => b !== a).map((b) => [a, b] as const))]; let n = 0;
    for (const seats of Object.values(MODES)) for (const won of [0, 1] as const) { const news = [...over(seats, won), won ? 'lost' : 'won'] as const; for (const sides of pairs) for (let v = 0; v < 8; v++) { const s = new Ear(ix, ++n * 13, sides).end(seats ? news : news.slice(0, -1)); if (kinds(s) !== due(seats, won, sides).join(' ') || !flows(s)) wrong.push(texts(s).join(' ') || 'sessiz'); if (again(l, texts(s)).length) twice.push(texts(s).join(' ')); if (seats && sides?.[won] === 'red') reds.add(texts(s).join(' ')); } }
    c('önce düdük, sonra takımın rengi, sonra oyuncu; hepsi vaktinde', !wrong.length, wrong.length ? some(wrong) : `${n} bitiş, ${COLOURS.length} renk`); c('hiçbir sözcük aynı sonuçta başka kılıkta dönmüyor', !twice.length, twice.length ? some(twice) : [...reds].join(' | '));
  }
  { // one match after the other in the same shirt, now by the same man and now after a new visit: no sentence is lost to the rule
    const twice: string[] = [], rare: string[] = []; let least = 1; const N = 48; for (const won of [0, 1] as const) { const news = over([0], won); for (const colour of COLOURS) {
      const sides = [colour, colour === 'red' ? 'white' : 'red'] as [Colour, Colour]; if (won) sides.reverse(); const heard = new Map<string, number>(); let ear = new Ear(ix, won * 100 + colour.length, sides); for (let k = 0; k < N; k++) { if (k % 3 === 2) ear = new Ear(ix, k * 7 + colour.length, sides, ear.spk.memory); const t = texts(ear.end(news)); if (again(l, t).length) twice.push(t.join(' ')); for (const x of t) heard.set(x, (heard.get(x) ?? 0) + 1); }
      for (const kind of due([0], won, sides)) { const all = new Set(ix[kind].filter((x) => holds(x.t, ['decided'])).map((x) => x.t)); for (const t of all) { const p = (heard.get(t) ?? 0) / N; least = Math.min(least, p); if (p < Math.min(0.2, 0.8 / all.size) /* more than four share the matches between them */) rare.push(`${t} ${p.toFixed(2)}`); } }
    } }
    c(`${N} maçlık sezonlarda tekrar yok, her söz yine duyuluyor`, !twice.length && !rare.length, some([...twice, ...rare]) || `en seyreği bitişlerin %${(least * 100).toFixed(0)}'inde`);
  }
  { // the season above is short, and how his notebook happens to begin decides it. The whistles come round in the order they have in there, for good, so here is every order there can be, and only what comes of it once it has settled: each whistle as often as the others, and "Maçı ... kazandı!", which goes with two of the five, after both of them. Two such whistles in a row used to leave it one match in five
    const news = [0, 1].map((won) => over([0], won as Side)), all = [...new Set(ix.full_time.filter((x) => holds(x.t, ['decided'])).map((x) => x.t))], orders = (left: string[]): string[][] => (left.length ? left.flatMap((t) => orders(left.filter((x) => x !== t)).map((o) => [t, ...o])) : [[]]), SETTLE = 2 * all.length, N = 4 * all.length;
    const wrong: string[] = []; let least = N; for (const [k, order] of orders(all).entries()) {
      const won = k % 2, team = won ? 'team_win_white' : 'team_win_red', notes = JSON.stringify(Object.fromEntries(ix.full_time.flatMap((x, i) => (order.includes(x.t) ? [[`full_time${i}`, order.indexOf(x.t) + 1]] : [])))), ear = new Ear(ix, k * 17 + 1, ['red', 'white'], notes), count = new Map<string, number>();
      for (let m = 0; m < SETTLE + N; m++) { const t = texts(ear.end(news[won])); if (again(l, t).length) wrong.push(t.join(' ')); if (m >= SETTLE) for (const x of t) count.set(x, (count.get(x) ?? 0) + 1); }
      const odd = all.filter((t) => count.get(t) !== N / all.length), low = Math.min(...ix[team].map((x) => count.get(x.t) ?? 0)); least = Math.min(least, low); if (odd.length || low < N * 0.4) wrong.push(`${order.join(' ')} -> ${[...count].map(([t, n]) => `${t} ${n}`).join(', ')}`);
    }
    c('düdük sözleri hangi sırayla dönerse dönsün hepsi eşit, takımın iki sözü de sık', !wrong.length, some(wrong) || `${orders(all).length} sıra, ${N} maçta takımın en seyrek sözü ${least} kez`);
  }
  { // only one sentence of each is there: in the pack, or loaded so far
    const wrong: string[] = [], news = over([0], 0), K = ['full_time', 'team_win_red', 'you_win'], one = (k: string) => [...new Set(ix[k].map((x) => x.t))]; let n = 0, same = 0; for (const a of one(K[0])) for (const b of one(K[1])) for (const d of one(K[2])) {
      const left = [a, b, d], has = (kind: string, i: number) => left[K.indexOf(kind)] === ix[kind][i].t, pack = Object.fromEntries(K.map((k) => [k, ix[k].filter((_, i) => has(k, i))])); if (again(l, left).length) same++;
      for (const ear of [new Ear(pack, ++n, ['red', 'white']), new Ear(ix, n, ['red', 'white'], null, { has: (q) => has(q.kind, q.i), ready: () => true })]) { const s = ear.end(news); if (texts(s).join() !== left.join() || !flows(s)) wrong.push(`${left.join(' ')} -> ${texts(s).join(' ')}`); }
    }
    c('başka söz yoksa susmuyor, tekrar ediyor', !wrong.length && same > 0, wrong.length ? some(wrong) : `${n} eksik paket, ${same} tanesinde tekrar kaçınılmaz`);
  }
  { // the rule is the verdict's alone: the very same sentences behind other news come as they always did
    const then: News[] = [{ as: 'more', lines: ['team_win'], side: 0 }, { as: 'more', lines: ['you_win'] }], N = 400, free = Array.from({ length: N }, (_, k) => texts(new Ear(ix, k * 31, ['red', 'white']).end([{ as: 'goal', lines: ['full_time'], facts: ['decided'], then }]))), p = free.filter((t) => again(l, t.slice(1)).length).length / N, cups = new Set(Array.from({ length: 60 }, (_, k) => texts(new Ear(ix, k * 31, ['red', 'white']).end(['cup']))[1]));
    c('kural yalnız maç sonucunda: gol zinciri ve kupa sözü serbest', free.every((t) => t.length === 3) && p > 0.35 && p < 0.65 && cups.size === new Set(ix.team_champions_red.map((x) => x.t)).size, `gol zincirinde %${(p * 100).toFixed(0)} aynı kök, kupada ${[...cups].join(' | ')}`);
  }
}
console.log(bad ? bad + ' HATA' : 'hepsi doğru'); if (bad) process.exitCode = 1;
