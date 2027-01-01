// node tools/variety.ts [tr|en] - does he find other words when the same thing happens again before he has said it once? The referee shows every card he has kept at one stoppage, so two yellows are news in the same step. First that, by the real rules, then storms of news of every sort, which know nothing of how he chooses: they only look at what he has taken on and what he says
import { readFileSync } from 'node:fs';
import { Sim } from '../src/game/sim.ts';
import type { Pl } from '../src/game/types.ts';
import { BREATH, Commentator, MOMENTS, REST, RULES, eventCalls, type Index, type News } from '../src/audio/commentator.ts';
import { CLAIMS, holds, type Fact } from '../src/audio/lines.ts';

type Lang = 'tr' | 'en'; const FILE: Record<Lang, string> = { tr: 'voice', en: 'voice-en' }, ALL: Lang[] = ['tr', 'en'], LANG = ALL.filter((l) => !process.argv[2] || l === process.argv[2]); if (!LANG.length) throw new Error(`dil yok: ${process.argv[2]}`);
const DT = 1 / 60, SLACK = 0.05, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[]) => (l.length ? `${l.length}: ${l.slice(0, 5).join(' | ')}` : '');
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

interface Said { t: number; e: number; kind: string; text: string; news: News }
/** one commentator, and a notebook on what he had to choose from */
class Ear {
  spk: Commentator; t = 0; said: Said[] = []; /** he has taken these on */ due: { news: News; t: number }[] = [];
  /** the same words planned twice, old words while there were others, words that had no rest, sentences that ran into each other, words that belong to nothing he was told */
  twin: string[] = []; stale: string[] = []; tired: string[] = []; torn = 0; lost: string[] = []; private ix: Index;
  constructor(ix: Index, rnd: () => number, memory: string | null = null) { this.ix = ix; this.spk = new Commentator(ix, memory, rnd); }
  /** every sentence that would be right for this */
  words(n: News) { return new Set(n.lines.flatMap((k) => (this.ix[k] ?? []).filter((c) => c.d <= (n.fit ?? Infinity) && holds(c.t, n.facts ?? [])).map((c) => c.t))); }
  tell(news: readonly News[]) { return news.map((n) => { const ok = this.spk.say(n); if (ok) this.due.push({ news: n, t: this.t }); this.look(); return ok; }); }
  private get planned() { return this.spk.next.map((l) => this.ix[l.kind][l.i].t); }
  private look() { const p = this.planned; if (new Set(p).size < p.length) this.twin.push(p.join(' + ')); }
  tick() {
    this.t += DT; const q = this.spk.step(DT); this.look(); if (!q) return; const { d, t: text } = this.ix[q.kind][q.i], last = this.said.at(-1), at = this.due.findLastIndex((x) => x.news.lines.some((k) => k === q.kind) && this.words(x.news).has(text)), news = this.due[at]?.news; if (last && this.t < last.e + BREATH - 0.02) this.torn++;
    if (!news) { this.lost.push(text); return; } this.due.splice(at, 1); for (const n of news.then ?? []) this.due.push({ news: n, t: this.t });
    const old = this.said.findLast((s) => s.text === text), planned = this.planned, rest = (RULES[news.as] as { rest?: number }).rest ?? REST, fresh = [...this.words(news)].filter((w) => !planned.includes(w) && !this.said.some((s) => s.text === w));
    if (old && fresh.length) this.stale.push(`${text} (${this.t.toFixed(1)} s, boşta: ${fresh[0]})`); if (old && this.t - old.t < rest) this.tired.push(`${text} ${(this.t - old.t).toFixed(1)} s sonra`); this.said.push({ t: this.t, e: this.t + d, kind: q.kind, text, news });
  }
  wait(s: number) { for (let i = 0; i < s; i += DT) this.tick(); return this; }
  get texts() { return this.said.map((s) => s.text); }
  get clean() { return !this.torn && !this.lost.length && !this.twin.length && !this.stale.length && !this.tired.length; }
}

/** the referee has kept n yellows and the ball goes dead: what the commentator is told about it */
const booked = (n: number) => { const S = new Sim({ half: 145, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]); S.period = 2; S.time = 60; S.phase = 'dead'; S.events.length = 0; for (let i = 0; i < n; i++) S.rules.cards.push({ p: S.ps[(i % 2) * 11 + 4 + i] as Pl, c: 1, second: false }); S.rules.show(); return S.events.splice(0).flatMap((e) => eventCalls(e, S)); };
const YELLOW: News = { as: 'card', lines: ['yellow_card'] }, FACTS = Object.keys(CLAIMS) as Fact[], none = () => false, ball = () => ({ shot: {}, open: none });

for (const l of LANG) {
  const ix = JSON.parse(readFileSync(new URL(`../public/assets/${FILE[l]}.json`, import.meta.url), 'utf8')) as Index, c = (name: string, ok: boolean, got: unknown = '') => check(`${l}: ${name}`, ok, got), kinds = new Set(ix.yellow_card.map((x) => x.t)).size, TRIES = 300;
  // ---- the cards
  for (const n of [2, 3]) {
    const wrong: string[] = []; let memory: string | null = null, last = 0; for (let k = 0; k < TRIES; k++) { const e: Ear = new Ear(ix, dice(k), k % 2 ? memory : null), news = booked(n), took = e.tell(news); e.wait(14); memory = e.spk.memory; const ok = news.length === n && took.every(Boolean) && e.said.length === n && new Set(e.texts).size === n && e.clean && Math.abs(e.said[0].t - RULES.card.wait) < SLACK && e.said.every((s, i) => s.kind === 'yellow_card' && (!i || s.t - e.said[i - 1].e < BREATH + SLACK)); if (!ok) wrong.push(e.texts.join(' ')); last = Math.max(last, e.said.at(-1)!.e); }
    c(`bir düdükte ${n} sarı kart: hepsi söyleniyor, ${n} ayrı söz, ilki vaktinde, ötekiler hemen arkasından`, !wrong.length, wrong.length ? some(wrong) : `${TRIES} deneme, en geç ${last.toFixed(1)} s'de bitiyor`);
  }
  { const wrong: string[] = []; for (let k = 0; k < TRIES; k++) { const r = dice(k + 5000), e = new Ear(ix, r); e.tell([YELLOW]); e.wait(r() * 6); e.tell([YELLOW]); e.wait(12); if (e.said.length !== 2 || e.texts[0] === e.texts[1] || !e.clean) wrong.push(e.texts.join(' ')); } c('ikinci kart ilki söylenmeden, söylenirken ya da az sonra: iki ayrı söz', !wrong.length, some(wrong)); }
  { const wrong: string[] = []; for (let k = 0; k < TRIES; k++) { const e = new Ear(ix, dice(k + 7000)); e.tell(booked(kinds + 2)); e.wait(20); if (e.said.length !== kinds || !e.clean) wrong.push(e.texts.join(' ')); } c('sözden çok kart: her söz bir kez, hemen tekrar yok', !wrong.length, wrong.length ? some(wrong) : `${kinds} söz`); }
  { const wrong: string[] = []; for (let k = 0; k < 60; k++) { const e = new Ear(ix, dice(k + 8000)); for (let i = 0; i < 9; i++) { e.tell(booked(1 + (i % 2))); e.wait(REST + 12); } const t = e.texts; if (t.length !== 13 || !e.clean || t.some((x, i) => (i < kinds ? t.slice(0, i).includes(x) : t[i - kinds] !== x))) wrong.push(t.join(' ')); } c('uzun maçta tekli ve ikili kartlar: sırayla, en uzun dinlenen dönüyor', !wrong.length, some(wrong)); }
  { // a quick free kick and a goal: it waits for nothing but the sentence he is in the middle of
    const wrong: string[] = []; let most = 0; for (let k = 0; k < TRIES; k++) { const e = new Ear(ix, dice(k + 9000)); e.tell(booked(2)); e.wait(0.5 + (k % 30) * 0.25); const t = e.t, now = e.said.at(-1), free = now && now.e > t ? now.e + BREATH : 0; e.tell([{ as: 'goal', lines: ['goal'] }]); e.wait(8); const i = e.said.findIndex((s) => s.news.as === 'goal'), g = e.said[i], lag = g ? g.t - t : 99; most = Math.max(most, lag); if (!g || g.t > Math.max(t + RULES.goal.wait, free) + SLACK || i < e.said.length - 1 || !e.clean) wrong.push(`${e.texts.join(' ')} ${lag.toFixed(2)}`); }
    c('kartların üstüne gol: yalnız süren cümle bitiyor, gol hemen, kart sonradan gelmiyor', !wrong.length, wrong.length ? some(wrong) : `en geç ${most.toFixed(2)} s`);
  }
  // ---- everything at once
  const N = (as: News['as'], lines: News['lines'], more: Partial<News> = {}): (() => News) => () => ({ as, lines, facts: FACTS, about: ball(), ...more }), more = (...lines: News['lines']): News => ({ as: 'more', lines, facts: FACTS });
  const SORTS = [
    N('card', ['yellow_card']), N('card', ['yellow_card']), N('offside', ['offside']), N('foul', ['foul_hard']), N('restart', ['corner']), N('restart', ['free_kick_danger']), () => MOMENTS.red, () => MOMENTS.penalty, N('last', ['final_minutes'], { then: [{ as: 'aside', lines: ['level'], facts: FACTS }] }), N('half', ['half_time'], { then: [more('level')] }), N('added', ['added_time']),
    N('save', ['save']), N('save', ['save_big', 'save']), N('save', ['tip_save', 'save'], { fit: 1.32 }), N('post', ['post']), N('post', ['bar']), N('miss', ['near_miss']), N('miss', ['wide_big', 'miss_big']), N('spot', ['pen_scored']), N('spot', ['pen_missed']), N('block', ['blocked']), N('stop', ['tackle_big', 'great_tackle']), N('stop', ['punched']),
    N('shot', ['shoots'], { fit: 1.1 }), N('danger', ['one_on_one', 'chance']), N('danger', ['chance'], { fit: 1.5 }), N('build', ['through']), N('build', ['cross_in']), N('flair', ['skill_beat', 'what_a_turn']), N('talk', ['tackle']), N('talk', ['passing']),
  ], GOAL = N('goal', ['goal', 'goal_long'], { then: [more('goal_finish'), more('go_ahead')] });
  const sum = { said: 0, goals: 0, late: 0, torn: 0, burst: 0 }, twin: string[] = [], stale: string[] = [], tired: string[] = [], lost: string[] = [], STORMS = 400;
  for (let m = 0; m < STORMS; m++) {
    const r = dice(m * 131 + 17), e = new Ear(ix, dice(m)), calm = m % 4 === 3 ? 9 : 2.6, goals: { t: number; free: number }[] = []; let scored = -9; while (e.t < 150) {
      if (r() < 0.07 && e.t - scored > 5) { scored = e.t; const s = e.said.at(-1); goals.push({ t: e.t, free: s && s.e > e.t ? s.e + BREATH : 0 }); e.tell([GOAL()]); } else { const sort = SORTS[Math.floor(r() * SORTS.length)], n = r() < 0.35 ? 2 + Math.floor(r() * 2) : 1; if (n > 1) sum.burst++; for (let i = 0; i < n; i++) { e.tell([sort()]); if (r() < 0.5) e.wait(r() * 0.8); } }
      e.wait(0.03 + r() * calm); if (r() < 0.01) { e.spk.hush(); e.due.length = 0; const s = e.said.at(-1); if (s) s.e = Math.min(s.e, e.t); if (goals.length && !e.said.some((x) => x.news.as === 'goal' && x.t > goals.at(-1)!.t)) goals.pop(); /* he was told to be quiet */ }
    }
    e.wait(12); sum.said += e.said.length; sum.goals += goals.length; sum.torn += e.torn; twin.push(...e.twin); stale.push(...e.stale); tired.push(...e.tired); lost.push(...e.lost); const calls = e.said.filter((s) => s.news.as === 'goal'); for (const g of goals) { const s = calls.find((x) => x.t > g.t); if (!s || s.t > Math.max(g.t + RULES.goal.wait, g.free) + SLACK) sum.late++; }
  }
  c(`${STORMS} fırtına, her türden haber: aynı söz iki kez sıraya girmiyor`, !twin.length && sum.burst > 1000, twin.length ? some(twin) : `${sum.said} söz, ${sum.burst} kez üst üste aynı haber`); c('boşta yeni söz varken eskisi dönmüyor', !stale.length, some(stale)); c('dinlenmemiş söz dönmüyor', !tired.length, some(tired)); c('cümle kesilmiyor, üst üste binmiyor, ait olmadığı habere söz yok', !sum.torn && !lost.length, sum.torn ? sum.torn : some(lost)); c('gol sırası gelir gelmez', !sum.late && sum.goals > 500, `${sum.goals} gol, ${sum.late} geç`);
}
console.log(bad ? bad + ' HATA' : 'hepsi doğru'); if (bad) process.exitCode = 1;
