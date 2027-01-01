// node tools/evenpace.ts - does he keep his measure, however long the sentences are that have been recorded since? After a long one the busy moments get shorter words and a quiet one may take longer, and no goal hears anything of it. The next save of the same keeper has words of its own even when there is hardly any time. And a side that comes forward hears its colour again before it is forgotten, but not all the time: that takes turns with how it has got there
// 1. long and short sentences  2. saves right behind each other  3. the colours. All of it put up by hand: whole matches are in sequence.ts, savesay.ts and phrases.ts
import { readFileSync } from 'node:fs';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import type { Ev } from '../src/game/types.ts';
import { BREATH, Commentator, eventCalls, type As, type Index, type News } from '../src/audio/commentator.ts';
import { CLAIMS, holds, type Colour, type Fact, type Kind } from '../src/audio/lines.ts';

type Lang = 'tr' | 'en'; const LANG: Lang[] = ['tr', 'en'], read = (f: string) => JSON.parse(readFileSync(new URL(`../public/assets/${f}.json`, import.meta.url), 'utf8')) as Index, IDX: Record<Lang, Index> = { tr: read('voice'), en: read('voice-en') };
const DT = 1 / 60, TEAMS = [0, 1] as const, SIDES = ['red', 'white'] as const, FACTS = Object.keys(CLAIMS) as Fact[], dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, seeds = (n: number) => Array.from({ length: n }, (_, i) => i * 97 + 5), some = (l: string[]) => (l.length ? `${l.length}: ${l.slice(0, 4).join(' | ')}` : '');
let bad = 0, torn = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

interface Said { t: number; d: number; kind: string; text: string }
/** one commentator with a clock */
class Ear {
  t = 0; said: Said[] = []; readonly spk: Commentator; private ix: Index;
  constructor(ix: Index, seed: number, memory: string | null = null, sides: readonly [Colour, Colour] | null = SIDES) { this.ix = ix; this.spk = new Commentator(ix, memory, dice(seed)); this.spk.sides = sides; }
  tell(...news: News[]) { for (const n of news) this.spk.say(n); return this; }
  tick() { this.t += DT; const q = this.spk.step(DT), last = this.said.at(-1); if (!q) return; if (last && this.t < last.t + last.d + BREATH - 0.02) torn++; const { d, t: text } = this.ix[q.kind][q.i]; this.said.push({ t: this.t, d, kind: q.kind, text }); }
  wait(s: number) { for (let i = 0; i < s - 1e-9; i += DT) this.tick(); return this; }
  get words() { return this.said.map((s) => s.text).join(' ') || 'sessiz'; }
}
/** recordings that are nothing but so many seconds long */
const takes = (name: string, ...d: number[]) => d.map((d) => ({ d, t: `${name}, ${d} s.` }));

// ---------------------------------------------------------------- 1. long and short sentences
{
  const LONG = 3.4, SHORT = 0.7, ALL = [0.9, 1.3, 1.7, 2.1, 2.5], ix = (d: number): Index => ({ offside: takes('Ofsayt', d), corner: takes('Korner', ...ALL), tackle: takes('Müdahale', ...ALL), goal: takes('Gol', ...ALL) });
  /** seconds of what he says about this, behind a sentence of `d` seconds and a long silence */
  const behind = (d: number, as: As, line: Kind) => seeds(60).map((n) => { const e = new Ear(ix(d), n).tell({ as: 'offside', lines: ['offside'] }).wait(12).tell({ as, lines: [line] }).wait(5); return e.said.length === 2 ? e.said[1].d : 0; }), sorts = (l: number[]) => new Set(l).size;
  { const long = behind(LONG, 'restart', 'corner'), short = behind(SHORT, 'restart', 'corner'); check('oyunun içinde: çok uzun sözden sonra kısası, kısa sözden sonra her uzunluk', long.every((d) => d === ALL[0]) && short.every(Boolean) && sorts(short) > 2, `${[...new Set(long)]} / ${[...new Set(short)]}`); }
  { const long = behind(LONG, 'talk', 'tackle'), short = behind(SHORT, 'talk', 'tackle'); check('sakin anda: vakti varsa uzunu, uzun sözden sonra her uzunluk', short.every((d) => d === ALL.at(-1)) && long.every(Boolean) && sorts(long) > 2, `${[...new Set(short)]} / ${[...new Set(long)]}`); }
  { const long = behind(LONG, 'goal', 'goal'), short = behind(SHORT, 'goal', 'goal'); check('gol sözü bundan etkilenmiyor', long.join() === short.join() && long.every(Boolean) && sorts(long) > 2, `${[...new Set(long)]}`); }
  { // Two long ones running, as behind a goal: he owes 3.9 s, and a corner of one second pays back 0.45. That takes nine of them, behind a single long one five. Then he is free again, and none of it has been forgotten
    const many = (name: string, d: number) => Array.from({ length: 12 }, (_, i) => ({ d, t: `${name} ${i}, ${d} s.` })), pack: Index = { offside: many('Ofsayt', LONG), corner: [...many('Korner', 1), ...many('Korner', 2)] };
    const rows = (long: number) => seeds(40).map((n) => { const e = new Ear(pack, n); for (let i = 0; i < long; i++) e.tell({ as: 'offside', lines: ['offside'] }).wait(6); for (let i = 0; i < 10; i++) e.tell({ as: 'restart', lines: ['corner'] }).wait(4); return e.said.slice(long).map((s) => s.d); }), pays = (list: number[][], n: number) => list.every((r) => r.length === 10 && r.slice(0, n).every((d) => d === 1)) && list.some((r) => r[n] === 2), two = rows(2), one = rows(1);
    check('arka arkaya iki uzun sözün borcu unutulmuyor: hepsi ödeniyor, sonra her uzunluk', pays(two, 9) && pays(one, 5), `${two[0].join(' ')} / ${one[0].join(' ')}`);
  }
  { // a word by the way comes on top of what there is to tell: as long as any other, but he owes all of it
    const pack: Index = { give_go: takes('Verkaç', 1.45), corner: takes('Korner', ...ALL) }, then = (light: boolean) => seeds(60).map((n) => { const e = new Ear(pack, n).tell({ as: 'talk', lines: ['give_go'], light }).wait(6).tell({ as: 'restart', lines: ['corner'] }).wait(4); return e.said.length === 2 ? e.said[1].d : 0; }), extra = then(true), usual = then(false);
    check('araya sıkışan fazladan söz süreyi uzatmıyor: arkasından kısası, sıradan sohbetten sonra her uzunluk', extra.every((d) => d === ALL[0]) && usual.every(Boolean) && sorts(usual) > 2, `${[...new Set(extra)]} / ${[...new Set(usual)]}`);
  }
  { // Match after match with his notebook, half of what there is in each. Taken in turn the sentences would come to the average of the pool; he is to stay near his own, and still get round to every one of them
    const POOL = Array.from({ length: 12 }, (_, i) => +(0.9 + i * 0.2).toFixed(1)), heard: number[] = []; let memory: string | null = null, mute = 0; for (let m = 0; m < 40; m++) { const e: Ear = new Ear({ corner: takes('Korner', ...POOL) }, m * 13 + 1, memory); for (let i = 0; i < 6; i++) e.tell({ as: 'restart', lines: ['corner'] }).wait(14); mute += 6 - e.said.length; heard.push(...e.said.map((s) => s.d)); memory = e.spk.memory; }
    const avg = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length, idle = POOL.filter((d) => !heard.includes(d)); check('uzun kayıtlar konuşma süresini şişirmiyor, ama hepsi duyuluyor, hiçbir haber susularak geçilmiyor', !mute && !idle.length && avg(heard) > 1.3 && avg(heard) < 1.7, `söz başına ${avg(heard).toFixed(2)} s, havuzun ortalaması ${avg(POOL).toFixed(2)} s, hiç duyulmayan ${idle.length}`);
  }
  const BUSY: [As, Kind[]][] = [['restart', ['corner']], ['card', ['yellow_card']], ['block', ['blocked']], ['stop', ['tackle_big', 'great_tackle']], ['shot', ['shoots']], ['danger', ['chance']]];
  for (const l of LANG) { // the real recordings
    const wrong: string[] = []; for (const [as, lines] of BUSY) { const least = Math.min(...lines.flatMap((k) => IDX[l][k]).filter((c) => holds(c.t, FACTS)).map((c) => c.d)); for (const n of seeds(20)) { const e = new Ear({ ...IDX[l], offside: takes('Ofsayt', LONG) }, n).tell({ as: 'offside', lines: ['offside'] }).wait(12).tell({ as, lines, facts: FACTS }).wait(5); if (e.said.length !== 2 || e.said[1].d > least + 1e-6) wrong.push(`${as}: ${e.words}`); } }
    check(`${l}: gerçek kayıtlarla: uzun sözün arkasından ${BUSY.length} çeşit haberin en kısa sözü, hiçbiri susularak değil`, !wrong.length, some(wrong));
    const long = TEAMS.flatMap((side) => { const least = Math.min(...IDX[l][`team_attack_${SIDES[side]}`].map((c) => c.d)); return seeds(20).flatMap((n) => { const e = new Ear({ ...IDX[l], offside: takes('Ofsayt', LONG) }, n).tell({ as: 'offside', lines: ['offside'] }).wait(12).tell({ as: 'build', lines: ['team_attack'], side }).wait(4); return e.said.length === 2 && e.said[1].d === least ? [] : [e.words]; }); }); check(`${l}: takım rengi de buna uyuyor: uzun sözün arkasından kısa olanı`, !long.length, some(long));
  }
}

// ---------------------------------------------------------------- 2. saves right behind each other
/** by ear: it says that it was a save. Two of these in a row are one exclamation twice */
const PRAISE = /kurtar|save|stop|rescue/i, alike = (a: Said, b: Said) => a.text === b.text || (PRAISE.test(a.text) && PRAISE.test(b.text));
/** the keeper takes the ball off the feet of the same man twice, and he stays right in front of him: there is time for hardly more than a second */
const smothers = (ix: Index, t: Side, seed: number) => {
  const S = new Sim({ half: 145, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]), d = S.dir[t], gk = S.gk(1 - t), e = new Ear(ix, seed); S.period = 2; S.time = 60; S.score = [1, 0]; S.phase = 'play'; S.phaseT = 5; S.set = null; S.events.length = 0; for (const p of S.ps) { p.x = 0; p.z = p.idx * 3 - 16; } gk.x = d * (F.HX - 1); gk.z = 0; Object.assign(S.ps[t * 11 + 9], { x: gk.x - d * 1.5, z: 0 });
  for (let i = 0; i < 2; i++) { Object.assign(S.ball, { x: gk.x, y: 0.3, z: 0, vx: 0, vy: 0, vz: 0, owner: gk, last: gk, lastTeam: gk.team, target: null, shot: null }); e.tell(...eventCalls({ e: 'save', gk, caught: true, hot: false, by: null, kind: 'smother' } as Ev, S)); for (let k = 0; k < 2.6 / DT; k++) { S.now += DT; S.phaseT += DT; e.tick(); } }
  return e;
};
for (const l of LANG) {
  const c = (name: string, wrong: string[]) => check(`${l}: ${name}`, !wrong.length, some(wrong)), save = (run: object, fit: number): News => ({ as: 'save', lines: ['save_big', 'save'], run, fit });
  c('kaleci topu iki kez ayaktan alıyor, adam başında: iki söz, ikisi ayrı', TEAMS.flatMap((t) => seeds(40).map((n) => smothers(IDX[l], t, n))).filter((e) => e.said.length !== 2 || alike(e.said[0], e.said[1]) || e.said.some((s) => s.d > 1.4)).map((e) => e.words));
  c('vakti olan kurtarış en kısa sözü harcamıyor, vakti olmayana kalıyor', seeds(40).flatMap((n) => { const run = {}, e = new Ear(IDX[l], n).tell(save(run, 3)).wait(4).tell(save(run, 1.15)).wait(3); return e.said.length === 2 && e.said[0].d > 1.2 && e.said[1].d <= 1.15 && !alike(e.said[0], e.said[1]) ? [] : [e.words]; }));
  c('az önceki başka kurtarışın kalıbı da hemen dönmüyor', seeds(60).flatMap((n) => { const e = new Ear(IDX[l], n).tell(save({}, 3)).wait(15).tell(save({}, 3)).wait(4); return e.said.length === 2 && !alike(e.said[0], e.said[1]) ? [] : [e.words]; }));
}
check('elinde tek söz varsa susmuyor: zorunlu tekrar', TEAMS.every((t) => smothers({ save_big: takes('Kurtardı', 1.1) }, t, 5).said.length === 2));

// ---------------------------------------------------------------- 3. the colours
/** One side comes forward at these seconds, by so many passes: what he says each time */
const comes = (l: Lang, t: Side, seed: number, sides: readonly [Colour, Colour] | null, list: [at: number, passes: number][]) => {
  const S = new Sim({ half: 200, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]), e = new Ear(IDX[l], seed, null, sides), foe = (1 - t) as Side; S.period = 2; S.time = 60; S.score = [1, 0]; S.phase = 'play'; S.phaseT = 5; S.set = null; S.events.length = 0;
  const hold = (team: Side, x: number, passes: number) => { const p = S.ps[team * 11 + 8]; p.x = x * S.dir[team]; p.z = 20; Object.assign(S.ball, { x: p.x, y: F.BALL, z: 20, vx: 0, vy: 0, vz: 0, owner: p, last: p, lastTeam: team, target: null, shot: null }); S.chain[team] = passes; S.chain[1 - team] = 0; e.tell(...eventCalls({ e: 'trap', p }, S)); }, wait = (s: number) => { e.wait(s); S.now += s; };
  hold(foe, -20, 0); return list.map(([at, passes]) => { wait(at - 8 - e.t); hold(t, 3, 0); wait(8); const from = e.t; hold(t, 22, passes); wait(4); hold(foe, -20, 0); return e.said.find((s) => s.t > from)?.kind ?? 'sessiz'; });
};
for (const l of LANG) {
  /** both sentences there are for these shirts are used up, and there are fresh ones about the passing: he comes forward again so many seconds after he was last called by the colour */
  const row = (sides: readonly [Colour, Colour] | null, ...more: number[]) => TEAMS.flatMap((t) => seeds(12).map((n) => { let at = 85; return { own: sides ? `team_attack_${sides[t]}` : '', got: comes(l, t, n, sides, [[20, 0], [85, 0], ...more.map((s): [number, number] => [(at += s), 4])]) }; })), c = (name: string, rows: { own: string; got: string[] }[], want: (own: string) => string[]) => { const wrong = rows.filter((r) => r.got.join() !== want(r.own).join()).map((r) => r.got.join(' ')); check(`${l}: ${name}`, !wrong.length, some(wrong)); };
  // the side somebody heard seven times: called by its colour, then it comes by passes, then five times by nothing he could tell of. The second of its two sentences is still fresh when the passes come, but it is needed later
  const turns = (list: [number, number][]) => TEAMS.flatMap((t) => seeds(40).map((n) => ({ own: `team_attack_${SIDES[t]}`, got: comes(l, t, n, SIDES, list) })));
  c('renk ve paslar sırayla: az önce rengiyle anılan takım paslarla gelince paslar, sonra yine renk', turns([[20, 0], [60, 4], [100, 4]]), (own) => [own, 'passing', own]); c('yedi atakta ikinci renk sözü boşa harcanmıyor', turns([[44, 0], [80, 4], [111, 0], [141, 0], [190, 0], [263, 0], [300, 0]]), (own) => [own, 'passing', own, own, own, own, own]);
  c('uzun süredir rengiyle anılmayan takım paslarla gelse de rengiyle anılıyor, hemen arkasından değil', row(SIDES, 95, 35), (own) => [own, own, own, 'passing']); c('yakında anıldıysa pasları anlatıyor, renk boş yere dönmüyor', row(SIDES, 70), (own) => [own, own, 'passing']); c('renkler bilinmiyorsa pasları anlatıyor, susmuyor', row(null, 95), () => ['sessiz', 'sessiz', 'passing']);
}

check('hiçbir söz kesilmiyor, üst üste binmiyor', !torn, torn || ''); console.log(bad ? bad + ' HATA' : 'hepsi doğru'); if (bad) process.exitCode = 1;
