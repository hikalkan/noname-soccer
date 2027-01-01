// node tools/sequence.ts [tr|en] [table] - do his sentences follow from each other? A goal is called once: what he adds says something new, that is true of this very shot, and not once more that the ball is in. And a side that comes forward again and again is not told with the same two sentences each time, without him falling silent instead
// 1. every goal there can be, put up by hand, many of them in one match  2. the match somebody heard: one side comes forward seven times  3. whole matches
// table = also writes down where in those matches the pack of today takes more or less time than the one before. It changes nothing and judges nothing
import { readFileSync } from 'node:fs';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev, type KickKind } from '../src/game/types.ts';
import { BREATH, Commentator, RULES, eventCalls, type As, type Index, type News } from '../src/audio/commentator.ts';
import { COLOURS, type Colour } from '../src/audio/lines.ts';

type Lang = 'tr' | 'en'; const ARGS = process.argv.slice(2), TABLE = ARGS.includes('table'), ONLY = ARGS.find((a) => a !== 'table'), FILE: Record<Lang, string> = { tr: 'voice', en: 'voice-en' }, ALL: Lang[] = ['tr', 'en'], LANG = ALL.filter((l) => !ONLY || l === ONLY); if (!LANG.length) throw new Error(`dil yok: ${ONLY}`);
const IDX = Object.fromEntries(LANG.map((l) => [l, JSON.parse(readFileSync(new URL(`../public/assets/${FILE[l]}.json`, import.meta.url), 'utf8'))])) as Record<Lang, Index>;
const DT = 1 / 60, T0 = Date.now(), SIDES = ['red', 'white'] as const, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[], n = 5) => (l.length ? `${l.length}: ${l.slice(0, n).join(' | ')}` : ''), mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length), pc = (a: number, b: number) => `%${((a / Math.max(1, b)) * 100).toFixed(1)}`;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

// ---------------------------------------------------------------- what the sentences around a goal mean, by ear. It knows nothing of lines.ts
/** how a sentence tells that it is a goal: by the word, by the net, by the scoring. '' = it takes that for granted ("Harika bir gol!" is about how good it was) */
type Way = 'gol' | 'ağ' | 'attı' | '';
/** what it says beyond that: who, with what, how, how good, when, where from, what it means for the score. '' = nothing */
type Adds = 'kim' | 'kafa' | 'bitiriş' | 'güzellik' | 'zaman' | 'frikik' | 'penaltı' | 'skor' | '';
const MEANS: Record<Lang, [Way, Adds, string[]][]> = {
  tr: [
    ['gol', '', ['GOOOL!', 'GOL!', 'Ve GOOOL!', 'Gol, gol, gol!', 'Ve gol geldi!', 'GOOOOOOOOOOOOOL!', 'Gol!', 'Ve gol, işte bu!', 'Ağlarda, goool!', 'Gooool! Ağlara gidiyor!', 'Çizgiyi geçti, gol!']], ['ağ', '', ['Top ağlarda!', 'Ve top filelerde!', 'Ve fileler havalandı!', 'Topu ağlara gönderdi!', 'Ağlara gönderdi!', 'Top içeride!']],
    ['', 'bitiriş', ['Hata yapmadı!', 'Ne bitiriş ama!', 'Köşeye bıraktı!', 'Soğukkanlı bitirdi!', 'Kusursuz bitiriş!', 'Affetmedi!', 'Fırsatı geri çevirmedi!', 'Tam bir golcü vuruşu!', 'Bu fırsatı kaçırır mı!']], ['', 'kafa', ['Müthiş bir kafa!', 'Harika bir kafa vuruşu!', 'Alnının ortasıyla!', 'Zamanlaması harika!']], ['ağ', 'kafa', ['Kafayla ağlara gönderdi!', 'Kafayla ağlara!']], ['gol', 'kafa', ['Kafayla gol!', 'Kafayı vurdu, gol!']],
    ['', 'güzellik', ['Harika bir gol!', 'Muhteşem bir gol!', 'İnanılmaz bir gol!', 'Tablo gibi gol!', 'Bu ne gol böyle!', 'Yılın golü adayı!', 'O nasıl bir vuruş!', 'Kalecinin yapacağı bir şey yok!', 'Bunu tekrar tekrar izleriz!', 'Böylesi her gün atılmaz!', 'Şapka çıkarılır buna!']], ['', 'zaman', ['Son dakika golü!', 'Tam da son dakikada!', 'Ne zamanlama ama!', 'Ne son ama!', 'Böyle senaryo olmaz!', 'Bitime ramak kala!']], ['gol', 'zaman', ['Son anlarda gol!', 'Bitime dakikalar kala gol!']],
    ['', 'frikik', ['Ne serbest vuruş ama!', 'Serbest vuruştan harika gol!', 'Durdurulamaz bir serbest vuruş!', 'Duran topta ustalık dersi!', 'Duran toptan enfes bir gol!']], ['gol', 'frikik', ['Direkt serbest vuruştan gol!']], ['ağ', 'frikik', ['Barajın üstünden ağlara!']], ['', 'penaltı', ['Köşeye yerleştirdi!', 'Kaleciyi ters köşeye yatırdı!', 'Beyaz noktadan şaşmadı!']],
    ['', 'skor', ['Şimdi her şey yeniden başlıyor!', 'Cevabı verdiler!', 'İşte beraberlik!', 'Dengeyi bozdular!', 'Öne geçmeyi başardılar!', 'Durmaya niyetleri yok!', 'İpleri ellerine aldılar!', 'Henüz pes etmediler!', 'Geri dönüş mü başlıyor?', 'Skor eşitlendi!', 'Beraberlik golü!', 'Ve durum eşit!', 'Eşitliği yakaladılar!', 'Ve eşitlik geldi!', 'Öne geçtiler!', 'Ve artık öndeler!', 'Skorda öne geçtiler!', 'Üstünlüğü ele geçirdiler!', 'Farkı açtılar!', 'Fark büyüyor!', 'Fark açılıyor!', 'Rahat bir nefes aldılar!', 'Farkı bire indirdiler!', 'Maç yeniden başladı!', 'Farkı kapatıyorlar!', 'Umut yeniden doğdu!']], ['gol', 'skor', ['Bir gol daha!']],
  ],
  en: [
    ['gol', '', ['GOOOAL!', 'GOAL!', "And it's a GOOOAL!", 'Goal, goal, goal!', 'GOOOOOOOOOOOOOAL!', 'Goal! The net bulges!', 'And there’s the goal!']], ['ağ', '', ["It's in the back of the net!", "It's in!", 'Into the net!', 'Over the line, it’s in!', 'And in it goes!']], ['attı', '', ['He scores!', 'Scored!']], ['', '', ['What a moment!', 'They’ve done it!']],
    ['', 'bitiriş', ['He makes no mistake!', 'What a finish!', 'Slots it home!', 'Buries it!', 'Clinical!', 'Tucks it away!', 'Ice in his veins!', 'He was never missing that!', 'Takes it beautifully!', "That's how it's done!"]], ['', 'kafa', ['A thumping header!', 'Headed home!', 'What a header!', 'Met it perfectly!', 'A cracking header!', 'Right off the forehead!']], ['ağ', 'kafa', ['He nods it in!', 'Powered in with the head!']],
    ['', 'güzellik', ['What a goal!', 'A stunning goal!', 'Unbelievable goal!', 'A picture-perfect goal!', 'What a strike!', 'Goal of the season, surely!', 'Take a bow!', 'The keeper had no chance!', "You won't see many better!", 'Oh, that is special!', 'Absolutely sensational!']], ['', 'zaman', ['A late goal!', 'Right at the death!', 'So late in the game!', 'What timing!', 'Drama, pure drama!', "You couldn't script this!", 'What a time to strike!']], ['gol', 'zaman', ['A goal in the dying minutes!']],
    ['', 'frikik', ['Straight from the free kick!', 'What a free kick!', 'Unstoppable free kick!', 'A set-piece masterclass!', 'Dead ball, deadly strike!']], ['ağ', 'frikik', ['Over the wall and in!', 'Curled in from the free kick!']], ['', 'penaltı', ['Cool as you like!', 'Sends the keeper the wrong way!', 'No nerves from the spot!']],
    ['', 'skor', ["It's anybody's game now!", "They've found the answer!", 'Back to where we started!', 'That puts them in front!', 'And they take the lead!', 'Is there a reply to that?', "They're not finished yet!", "They're in full control!", "They won't lie down!", 'Is the comeback on?', "It's all square!", 'The equaliser!', 'Level again!', "They're level!", 'Back on terms!', "They're in front!", 'And now they lead!', 'They take the lead!', "Now they're ahead!", 'They extend the lead!', "Now it's a comfortable lead!", 'Another one!', 'Breathing space!', "They're pulling away!", 'They pull one back!', 'Game on!', 'Back in it!', "We've got a game!"]],
  ],
};
/** behind a call these would only be a second call. The first ones have their place in the shoot-out, where nothing stands before them */
const SECOND: Record<Lang, string[]> = { tr: ['Gol!', 'Ağlara gönderdi!', 'Topu ağlara gönderdi!', 'Kafayı vurdu, gol!'], en: ['Scored!', 'Into the net!'] };
/** a shot with everything he has, or a careful one: never the other way round */
const HARD = ['Buries it!', 'A thumping header!', 'Powered in with the head!'], SOFT = ['Slots it home!', 'Tucks it away!', 'He nods it in!'];
const CALL = ['goal', 'goal_long'], SCORE = ['equaliser', 'go_ahead', 'extends_lead', 'pull_back'], DETAIL = ['goal_finish', 'goal_header', 'goal_free_kick', 'what_a_goal', 'late_goal', 'pen_scored', 'team_goal'], line = (kind: string) => (kind.startsWith('team_') ? kind.slice(0, kind.lastIndexOf('_')) : kind);
const means = (l: Lang, kind: string, text: string): [Way, Adds] | null => { if (line(kind) === 'team_goal') return [text.endsWith(' score!') ? 'attı' : 'gol', 'kim']; const m = MEANS[l].find(([, , t]) => t.includes(text)); return m ? [m[0], m[1]] : null; };
/** what is wrong with this row of sentences, the call first */
const muddle = (l: Lang, row: { kind: string; text: string }[]) => {
  const ways = new Set<Way>(), adds = new Set<Adds>(); for (const [i, s] of row.entries()) { const m = means(l, s.kind, s.text); if (!m) return `anlamı bilinmiyor: ${s.text}`; const [way, more] = m; if (i && !more) return 'yalnız golü tekrarlıyor'; if (i && SECOND[l].includes(s.text)) return 'golü ikinci kez duyuruyor'; if (way && ways.has(way)) return 'golü aynı biçimde iki kez söylüyor'; if (more && adds.has(more)) return 'aynı ayrıntı iki kez'; ways.add(way); adds.add(more); }
  return '';
};
const RECORDED = Object.fromEntries(LANG.map((l) => [l, [...new Set([...CALL, ...SCORE, ...DETAIL.filter((k) => k !== 'team_goal')].flatMap((k) => IDX[l][k].map((c) => c.t)))]])) as Record<Lang, string[]>;
for (const l of LANG) { const lost = RECORDED[l].filter((t) => !means(l, '', t)), idle = [...MEANS[l].flatMap(([, , t]) => t), ...SECOND[l]].filter((t) => !RECORDED[l].includes(t)); check(`${l}: gol zincirindeki her kaydın anlamı biliniyor`, !lost.length && !idle.length, lost.length + idle.length ? some([...lost, ...idle]) : `${RECORDED[l].length} söz`); }
{ // the ruler itself, by what was heard and by what is fine
  const row = (...t: [string, string][]) => t.map(([kind, text]) => ({ kind, text })), heard = [row(['goal', 'Ve fileler havalandı!'], ['goal_finish', 'Topu ağlara gönderdi!'], ['go_ahead', 'Öne geçtiler!']), row(['goal', 'GOL!'], ['goal_header', 'Kafayı vurdu, gol!'], ['equaliser', 'Skor eşitlendi!']), row(['goal', 'GOL!'], ['team_goal_red', 'Kırmızılar gol attı!'])], fine = [row(['goal', 'GOL!'], ['goal_header', 'Harika bir kafa vuruşu!'], ['equaliser', 'Beraberlik golü!']), row(['goal', 'Ve fileler havalandı!'], ['goal_header', 'Kafayla gol!'], ['go_ahead', 'Öne geçtiler!'])];
  if (LANG.includes('tr')) check('ölçü: duyulan maçın zincirleri yakalanıyor, doğal olanlar geçiyor', heard.every((r) => muddle('tr', r)) && fine.every((r) => !muddle('tr', r)));
}

interface Said { t: number; e: number; kind: string; text: string }
interface Asked { as: As; t: number; told: boolean; sequel: boolean }
/** one commentator with a clock */
class Ear {
  l: Lang; spk: Commentator; t = 0; said: Said[] = []; asked: Asked[] = []; torn = 0; private sort: Record<string, As> = {}; private ix: Index;
  constructor(l: Lang, seed: number, memory: string | null = null, sides: readonly [Colour, Colour] | null = SIDES, ix = IDX[l]) { this.l = l; this.ix = ix; this.spk = new Commentator(ix, memory, dice(seed)); this.spk.sides = sides; }
  /** seconds he has talked */
  get talk() { return this.said.reduce((a, s) => a + s.e - s.t, 0); }
  hear(news: readonly News[]) { for (const n of news) { for (const x of [n, ...(n.then ?? [])]) for (const k of x.lines) this.sort[k] = x.as; this.spk.say(n); this.asked.push({ as: n.as, t: this.t, told: false, sequel: !!n.sequel }); } }
  tick() { this.t += DT; const q = this.spk.step(DT); if (!q) return null; const { d, t: text } = this.ix[q.kind][q.i], last = this.said.at(-1), a = this.asked.findLast((x) => !x.told && x.as === this.sort[line(q.kind)]); if (a) a.told = true; if (last && this.t < last.e + BREATH - 0.02) this.torn++; const s = { t: this.t, e: this.t + d, kind: q.kind, text }; this.said.push(s); return s; }
  wait(s: number) { for (let i = 0; i < s; i += DT) this.tick(); }
  /** it went by without a word, and nothing at least as big was told instead */
  mute(x: Asked) { return !x.told && !x.sequel && !this.said.some((s) => RULES[this.sort[line(s.kind)]].p >= RULES[x.as].p && s.e > x.t && s.t < x.t + 3); }
  /** the call of the goal that fell at t and all he has added to it */
  chain(t: number) { const i = this.said.findIndex((s) => s.t > t && CALL.includes(s.kind)); if (i < 0) return []; let n = i + 1; while (n < this.said.length && [...DETAIL, ...SCORE].includes(line(this.said[n].kind)) && this.said[n].t - this.said[n - 1].e < 1) n++; return this.said.slice(i, n); }
}
const show = (row: { text: string }[]) => row.map((s) => s.text).join(' ');

// ---------------------------------------------------------------- 1. every goal there can be
/** how it is scored: from = m, z = m from the middle, wrong = the keeper went the other way */
interface Shot { name: string; from: number; kind?: KickKind; hot?: boolean; pen?: boolean; wrong?: boolean; own?: boolean; free?: boolean; power?: number; z?: number; /** what may be told of it */ detail: string[] }
const SHOTS: Shot[] = [
  { name: 'yakından', from: 9, detail: ['goal_finish'] }, { name: 'yakından, sert, köşeye', from: 9, power: 0.9, z: 3, detail: ['goal_finish'] }, { name: 'sıradan', from: 18, detail: ['team_goal'] }, { name: 'sıradan, köşeye', from: 17, z: 3, detail: ['team_goal'] }, { name: 'kafa', from: 8, kind: 'header', detail: ['goal_header'] }, { name: 'sert kafa', from: 7, kind: 'header', power: 0.9, detail: ['goal_header'] },
  { name: 'uzaktan', from: 28, detail: ['what_a_goal'] }, { name: 'röveşata', from: 10, kind: 'bicycle', detail: ['what_a_goal'] }, { name: 'fırtına şutu', from: 19, hot: true, power: 1, detail: ['what_a_goal'] }, { name: 'frikik', from: 22, free: true, detail: ['goal_free_kick'] }, { name: 'penaltı', from: 11, pen: true, detail: ['pen_scored'] }, { name: 'penaltı, köşeye, kaleci ters tarafta', from: 11, pen: true, wrong: true, z: 3, detail: ['pen_scored'] }, { name: 'kendi kalesine', from: 18, own: true, detail: [] },
];
/** a match that stands still, and the next goal falls. when: 1 = the match is nearly over, 2 = the last minute has been called */
const goal = (S: Sim, t: Side, o: Shot, when: number): News[] => {
  const by = S.ps[t * 11 + 9], d = S.dir[t], b = S.ball, how = o.kind ?? 'shot'; S.period = 2; S.time = [60, S.len - 4, S.len + 2][when]; S.lastMinute = when === 2; S.phase = 'play'; S.phaseT = 5; S.set = null; by.x = d * (F.HX - o.from); S.pk = o.pen ? ({ why: o.wrong ? 'wrong' : '' } as unknown as Sim['pk']) : null;
  if (o.free) { S.phase = 'setpiece'; S.set = { kind: 'freekick', team: t, x: by.x, z: 3, taker: by, ready: true, why: 'foul', indirect: false, t: 0, wall: { x: by.x + 9 * d, z: 3, a: 0, n: 4 } }; eventCalls({ e: 'phase', p: 'setpiece' }, S); S.phase = 'play'; S.set = null; }
  S.shotFrom = o.from; S.shotHow = how; Object.assign(b, { x: by.x, y: 0.5, z: 0, vx: d * 25, vy: 2, vz: 0, owner: null, target: null, last: by, lastTeam: t, shot: { by, t: 0, on: true, fine: false, dist: o.from, pen: !!o.pen } }); S.lastShot = { by, t: S.now }; eventCalls({ e: 'kick', kind: how, p: by, power: o.power ?? 0.5, hot: !!o.hot }, S);
  S.now += 0.5; Object.assign(b, { x: d * (F.HX + 0.5), z: o.z ?? 0.5 }); S.score[t]++; S.phase = 'goal'; return eventCalls({ e: 'goal', team: t, by, own: !!o.own, hot: !!o.hot, dist: o.from, how, pen: !!o.pen }, S);
};
const REASON: Record<string, (d: number) => boolean> = { equaliser: (d) => d === 0, go_ahead: (d) => d === 1, extends_lead: (d) => d > 1, pull_back: (d) => d < 0 };
for (const l of LANG) {
  const wrong: string[] = [], alien: string[] = [], bare: string[] = [], heard = new Set<string>(), long: number[] = []; let n = 0, shout = 0, torn = 0, open = 0, memory: string | null = null; const N = 700, EACH = 6;
  for (let m = 0; m < N; m++) {
    const r = dice(m * 71 + 9), S = new Sim({ half: 145, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]), sides = m % 5 ? ([COLOURS[m % 8], COLOURS[(m + 3) % 8]] as const) : null, ear: Ear = new Ear(l, m * 13 + 1, m % 3 ? memory : null, sides); S.events.length = 0;
    for (let k = 0; k < EACH; k++) {
      const o = SHOTS[Math.floor(r() * SHOTS.length)], t = (r() < 0.5 ? 0 : 1) as Side, when = k < EACH - 1 ? 0 : Math.floor(r() * 3), at = ear.t; ear.hear(goal(S, t, o, when)); const lead = S.score[t] - S.score[1 - t]; ear.wait(10); const row = ear.chain(at), [call, ...rest] = row, name = `${o.name}, fark ${lead}: ${show(row)}`; n++; if (!call || call.t - at > 1) { wrong.push(`${name} (gol sözü geç)`); continue; }
      const sin = muddle(l, row), driven = o.hot || (o.power ?? 0.5) > 0.6; if (sin) wrong.push(`${name} (${sin})`); if (rest.some((s) => { const x = line(s.kind); return !(REASON[x]?.(lead) ?? (o.detail.includes(x) || (when && x === 'late_goal'))) || (x === 'team_goal' && !s.kind.endsWith(sides![t])) || (driven ? SOFT : HARD).includes(s.text); })) alien.push(name);
      if (!rest.some((s) => SCORE.includes(s.kind))) { if (lead > 1) open++; else bare.push(name); } for (const s of row) heard.add(s.text); if (means(l, call.kind, call.text)![0] === 'gol') shout++; long.push(row.length); ear.wait(36 + r() * 50); /* a sentence rests for 40 s, no two goals fall closer than that */
    }
    torn += ear.torn; memory = ear.spk.memory;
  }
  // What is rare needs his notebook. "Son anlarda gol!" says "gol" itself: it only goes with a late goal that he has called by the net, and there it is one of five. In all the goals above that comes up some twenty times, and a third of those matches begin with an empty notebook: so whether it is ever heard there is luck. On a player's machine the notebook is kept, and then the sentence that has rested longest is next: here every one for a late goal has to get its turn
  const late = new Set<string>(); let notes: string | null = null; for (let m = 0; m < 120; m++) {
    const S = new Sim({ half: 145, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]), ear: Ear = new Ear(l, m * 17 + 3, notes), t = (m % 2) as Side; S.events.length = 0; S.score = [1, 1]; ear.hear(goal(S, t, SHOTS[m % 4], 1 + (Math.floor(m / 2) % 2))); ear.wait(10); const row = ear.chain(0), sin = row.length ? muddle(l, row) : 'gol sözü yok'; if (sin) wrong.push(`geç gol: ${show(row)} (${sin})`); for (const s of row) { heard.add(s.text); if (s.kind === 'late_goal') late.add(s.text); } torn += ear.torn; notes = ear.spk.memory;
  }
  const idle = IDX[l].late_goal.map((c) => c.t).filter((t, i, q) => q.indexOf(t) === i && !late.has(t)); check(`${l}: son anların golü: defteri dururken her sözü sırasını buluyor`, !idle.length, idle.length ? some(idle) : `120 maçta ${late.size} ayrı söz`);
  const spare = RECORDED[l].filter((t) => !heard.has(t) && !SECOND[l].includes(t));
  check(`${l}: ${n} gol, ${SHOTS.length} çeşit: gol bir kez duyuruluyor, arkasından gelen her cümle yeni bir şey anlatıyor`, !wrong.length, some(wrong)); check(`${l}: ayrıntı o vuruşun, skor sözü o skorun, cümleler binmiyor`, !alien.length && !torn, some(alien)); check(`${l}: skor bağlamı eksik kalmıyor: eşitlik, öne geçme ve farkın inmesi hep, açılan fark neredeyse hep`, !bare.length && open < n * 0.01, `${open} farklı golde yok ${some(bare)}`);
  check(`${l}: kayıtlar kullanılıyor: ikinci bir gol çığlığı olmayan her söz sırasını buluyor`, !spare.length, spare.length ? some(spare) : `${heard.size} ayrı söz`); check(`${l}: gol coşkusu duruyor: çoğu gol adıyla haykırılıyor, arkası boş kalmıyor`, shout / n > 0.5 && mean(long) > 2.7, `${pc(shout, n)}, gol başına ${mean(long).toFixed(2)} cümle`);
}

// ---------------------------------------------------------------- 2. the match somebody heard: the same side comes forward at these seconds, by as many passes as it happens in a match
const COMES = [44, 80, 111, 141, 190, 263, 300];
for (const l of LANG) {
  const mute: string[] = [], dull: string[] = [], lies: string[] = [], kinds: number[] = [], own: number[] = []; let n = 0; for (let m = 0; m < 400; m++) {
    const r = dice(m * 37 + 5), t = (m % 2) as Side, S = new Sim({ half: 200, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]), ear = new Ear(l, m * 11 + 3), hold = (team: Side, x: number, passes: number) => { const p = S.ps[team * 11 + 8], b = S.ball; Object.assign(b, { x: x * S.dir[team], y: F.BALL, z: 20, vx: 0, vy: 0, vz: 0, owner: p, last: p, lastTeam: team, target: null, shot: null }); p.x = b.x; p.z = 20; S.chain[team] = passes; S.chain[1 - team] = 0; ear.hear(eventCalls({ e: 'trap', p }, S)); }, wait = (s: number) => { ear.wait(s); S.now += s; };
    S.period = 2; S.time = 60; S.phase = 'play'; S.phaseT = 5; S.set = null; S.score = [1, 0]; S.events.length = 0; hold((1 - t) as Side, -20, 0); const said: Said[] = [];
    for (const at of COMES) {
      const passes = Math.floor(r() * 7), fast = r() < 0.3, way = fast ? 4 : 8; wait(at - way - ear.t); hold(t, fast ? -12 : 3, 0); wait(way); const from = ear.t; hold(t, 22, passes); wait(1); const s = ear.said.find((x) => x.t > from); n++;
      if (!s) mute.push(`${m}: ${at}. s, ${passes} pas`); else { said.push(s); const k = line(s.kind); if (!(k === 'team_attack' ? s.kind.endsWith(SIDES[t]) : k === 'passing' ? passes >= 3 : k === 'counter' && fast)) lies.push(`${s.text} (${passes} pas${fast ? ', hızlı' : ''})`); } wait(3); hold((1 - t) as Side, -20, 0);
    }
    const count = new Map<string, number>(); for (const s of said) count.set(s.text, (count.get(s.text) ?? 0) + 1); kinds.push(count.size); own.push(said.filter((s) => s.kind.startsWith('team_attack')).length); if (Math.max(...count.values()) > 3 || said.some((s, i) => i && s.text === said[i - 1].text)) dull.push(show(said));
  }
  check(`${l}: yedi kez hücuma çıkan takım: hiçbiri sessiz geçmiyor, söylenen doğru`, !mute.length && !lies.length, mute.length + lies.length ? `${some(mute)} / ${some(lies)}` : `${n} atak`); check(`${l}: aynı cümle art arda gelmiyor, üçten çok dönmüyor`, !dull.length, some(dull, 2)); check(`${l}: iki cümlelik döngü yok, takım yine rengiyle anılıyor`, mean(kinds) > 4 && mean(own) > 2, `yedi atakta ${mean(kinds).toFixed(1)} ayrı cümle, ${mean(own).toFixed(1)} kez rengiyle`);
}

// ---------------------------------------------------------------- 3. whole matches, with the slow motion of app.ts
const blow = (e: Ev): [number, number, number] | null => (e.e === 'post' ? [0.07, 0.5, 0.4] : e.e === 'save' && e.by ? [e.hot ? 0.12 : 0.05, 0, 0] : e.e === 'kick' && e.hot ? [0.11, 0.42, 0.32] : e.e === 'goal' ? [0.13, 1.1, 0.3] : null);
const GAMES = 40, VOICES = 3, BIG: As[] = ['goal', 'save', 'post', 'miss', 'spot'], PULSE = ['level', 'goalless', 'team_lead'];
/** the packs as they were before they grew: what was added lies behind this byte (BASE in art/extend_commentary.py) */
const BASE: Record<Lang, number> = { tr: 10706839, en: 10114771 }, BEFORE = Object.fromEntries(LANG.map((l) => [l, Object.fromEntries(Object.entries(IDX[l] as Record<string, { o: number; d: number; t: string }[]>).map(([k, v]) => [k, v.filter((c) => c.o < BASE[l])] as const).filter(([, v]) => v.length))])) as Record<Lang, Index>;
/** How much he says depends on what happens in the match. The floor used to be 72 sentences, from a day when these forty gave 72.4; before a single sentence was added, the pack and the rules as they were came to 70.6 (tr) and 70.8 (en) in the very same matches. So a fixed number moves with the game, and says nothing about the new sentences. Instead every voice has a twin with the pack as it was, who hears the same news in the same frame and starts with the same dice: as many sentences, and as many seconds of them, within this share. The twin goes by today's rules: that these do not make both of them silent is what the seconds without a word are for, further down */
const ALIKE = 0.02;
/** by match: words, seconds of them, and both for the twin with the pack as it was (was, had), share of different ones, how often the side that comes forward was called by the same sentence at most. quiet = seconds without a word while the ball is in play */
interface Book { words: number[]; talk: number[]; was: number[]; had: number[]; fresh: number[]; attack: number[]; same: number[]; most: number[]; pulse: number[]; quiet: number[]; hush: number; play: number; mute: string[]; wrong: string[]; lies: string[]; long: number[]; bare: number; torn: number }
const book = Object.fromEntries(LANG.map((l): [Lang, Book] => [l, { words: [], talk: [], was: [], had: [], fresh: [], attack: [], same: [], most: [], pulse: [], quiet: [], hush: 0, play: 0, mute: [], wrong: [], lies: [], long: [], bare: 0, torn: 0 }])) as Record<Lang, Book>, memory: Record<string, string> = {}, notes: Record<string, string> = {}; let news = 0;
/** for the table: every sentence of these matches, by the pack as it was and by the one of today */
const tale = Object.fromEntries(LANG.map((l) => [l, { was: [], now: [] }])) as unknown as Record<Lang, Record<'was' | 'now', Said[]>>;
/** The table: sentences and seconds a match, by the line they come from, the biggest difference first. It comes from more sentences, each as long as they used to be in this line, or from longer ones. Then the new sentences that take the most time beyond what was usual for their line */
const table = (l: Lang) => {
  const { was, now } = tale[l], per = (x: number) => x / VOICES / GAMES, secs = (q: Said[]) => q.reduce((a, s) => a + s.e - s.t, 0), num = (x: number) => x.toFixed(2).padStart(6), plus = (x: number) => `${x < 0 ? '' : '+'}${x.toFixed(2)}`.padStart(6), of = (q: Said[], k: string) => q.filter((s) => line(s.kind) === k);
  const row = (name: string, a: Said[], b: Said[]) => { const usual = secs(a.length ? a : b) / Math.max(1, a.length || b.length), all = per(secs(b) - secs(a)), more = per((b.length - a.length) * usual); return { name, usual, all, text: `      ${name.padEnd(20)}${num(per(a.length))} ->${num(per(b.length))} söz ${num(per(secs(a)))} ->${num(per(secs(b)))} s  fark ${plus(all)} = sayıdan ${plus(more)}, uzunluktan ${plus(all - more)}` }; };
  const rows = [...new Set([...was, ...now].map((s) => line(s.kind)))].map((k) => row(k, of(was, k), of(now, k))).sort((a, b) => Math.abs(b.all) - Math.abs(a.all)), top = rows.slice(0, 24), rest = (q: Said[]) => q.filter((s) => !top.some((r) => r.name === line(s.kind)));
  console.log(`    ${l}: maç başına, eski paket -> bugünkü, farkı en büyük olay önce`); for (const r of [row('hepsi', was, now), ...top, row('öteki olaylar', rest(was), rest(now))]) console.log(r.text);
  const old = new Set(Object.values(BEFORE[l]).flat().map((c) => c.t)), added = new Map<string, Said[]>(); for (const s of now) if (!old.has(s.text)) added.set(s.text, [...(added.get(s.text) ?? []), s]);
  const long = [...added].map(([text, q]) => { const r = rows.find((x) => x.name === line(q[0].kind))!; return { text, r, n: per(q.length), each: secs(q) / q.length, over: per(secs(q) - q.length * r.usual) }; }).sort((a, b) => b.over - a.over);
  console.log(`    ${l}: repliğinin eski ortalamasını en çok aşan yeni sözler, maç başına`); for (const x of long.slice(0, 12)) console.log(`      ${plus(x.over)} s  ${x.r.name.padEnd(16)}${x.n.toFixed(2)} kez, ${x.each.toFixed(2)} s, repliğin eskileri ${x.r.usual.toFixed(2)} s: ${x.text}`);
};
for (let m = 0; m < GAMES; m++) {
  const seed = 640000 + m, S = new Sim({ half: 145, difficulty: 0.76, seed, human: false, draw: true, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), E = LANG.flatMap((l, i) => Array.from({ length: VOICES }, (_, v) => ({ l, v, ear: new Ear(l, seed * 3 + v * 131 + i, memory[l + v] ?? null), twin: new Ear(l, seed * 3 + v * 131 + i, notes[l + v] ?? null, SIDES, BEFORE[l]), goals: [] as number[], still: 0 }))), none = newInput(); let t = 0, stop = 0, slow = 0, want = 1, pace = 1, acc = 0, side = -1, passes = 0, giver = -1;
  const tick = () => {
    t += DT; const live = S.phase === 'play', [a, b] = S.score; for (const q of E) {
      q.twin.tick(); const s = q.ear.tick(), B = book[q.l], k = s && line(s.kind); if (live) B.play += DT; if ((q.ear.said.at(-1)?.e ?? 0) > q.ear.t) { if (q.still > 0.5) B.quiet.push(q.still); q.still = 0; } else if (live && (q.still += DT) > 12) B.hush += DT;
      if (s && ((k === 'level' && a !== b) || (k === 'goalless' && a + b > 0) || (k === 'team_lead' && !(s.kind.endsWith(SIDES[0]) ? a > b : b > a)) || (k === 'passing' && passes < 3))) B.lies.push(`${s.text} (tohum ${seed}, ${t.toFixed(1)} s, ${a}-${b}, ${passes} pas)`);
    }
  }, wait = (s: number) => { for (let i = 0; i < s; i += DT) tick(); };
  S.setPhase('kickoff'); while (t < 1500 && S.phase !== 'full') {
    if (stop > 0) { stop -= DT; pace = 0.03; } else { slow -= DT; pace += ((slow > 0 ? want : 1) - pace) * (1 - Math.exp(-DT * (slow > 0 ? 24 : 7))); }
    for (acc += pace; acc >= 1; acc--) {
      S.step(DT, none); const o = S.ball.owner; if (o && o.team !== side) { side = o.team; passes = 0; giver = o.id; } else if (o && o.id !== giver) { passes++; giver = o.id; } /* counted by who has the ball, not by the match */
      for (const e of S.events.splice(0)) { const calls = eventCalls(e, S), b = blow(e); news += calls.length; if (e.e === 'phase') side = -1; if (e.e === 'kick' && e.p.team !== side) { side = e.p.team; passes = 0; giver = e.p.id; } for (const q of E) { if (e.e === 'goal') q.goals.push(q.ear.t); q.ear.hear(calls); q.twin.hear(calls); } if (b) [stop, slow, want] = b; }
    }
    tick(); if (S.phase === 'goal' && S.phaseT > 1) { wait(12); S.afterGoal((1 - S.lastGoal) as Side); } if (S.phase === 'half') { wait(5); S.nextHalf(); }
  }
  wait(6); for (const q of E) {
    const B = book[q.l], said = q.ear.said, count = new Map<string, number>(), team = SIDES.map((c) => said.filter((s) => s.kind === `team_attack_${c}`)); for (const s of said) count.set(s.text, (count.get(s.text) ?? 0) + 1); memory[q.l + q.v] = q.ear.spk.memory; notes[q.l + q.v] = q.twin.spk.memory; if (TABLE) { tale[q.l].was.push(...q.twin.said); tale[q.l].now.push(...said); }
    B.words.push(said.length); B.talk.push(q.ear.talk); B.was.push(q.twin.said.length); B.had.push(q.twin.talk); B.fresh.push(count.size / said.length); B.attack.push(...team.map((x) => x.length)); B.same.push(Math.max(0, ...team.flat().map((s) => count.get(s.text)!))); B.most.push(Math.max(...count.values())); B.pulse.push(said.filter((s) => PULSE.includes(line(s.kind))).length); B.torn += q.ear.torn; B.mute.push(...q.ear.asked.filter((x) => BIG.includes(x.as) && q.ear.mute(x)).map((x) => `${x.as} (tohum ${seed}, ${x.t.toFixed(1)} s)`));
    for (const g of q.goals) { const row = q.ear.chain(g), sin = row.length ? muddle(q.l, row) : 'gol sözü yok'; B.long.push(row.length); if (sin) B.wrong.push(`${show(row)} (tohum ${seed}, ${sin})`); if (!row.some((s) => SCORE.includes(s.kind))) B.bare++; }
  }
}
for (const l of LANG) { // in brackets what the same matches gave when "Kırmızılar hücumda!" was all he had for it
  const B = book[l], c = (name: string, ok: boolean, got: unknown = '') => check(`${l}: ${name}`, ok, got), top = (q: number[]) => `ortalama ${mean(q).toFixed(2)}, en çok ${Math.max(...q)}`;
  c(`${GAMES} maç, ${VOICES} spiker: gol zincirleri tekrarsız`, B.long.length > 400 && !B.wrong.length, B.wrong.length ? some(B.wrong) : `${B.long.length} gol, gol başına ${mean(B.long).toFixed(2)} cümle, ${B.bare} kez skor sözü yok`); c('gol, kurtarış, direk, az farkla auta: hiçbiri sessiz geçmiyor, cümle binmiyor', !B.mute.length && !B.torn, some(B.mute)); c('skor ve paslaşma sözü söylenirken doğru', !B.lies.length, some(B.lies));
  c('aynı takımın atak sözü seyrekleşti (5.3, en çok 9)', mean(B.attack) < 4.2 && mean(B.attack) > 2, top(B.attack)); c('aynı atak cümlesi (3.4, en çok 5)', mean(B.same) < 2.7 && Math.max(...B.same) < 5, top(B.same)); c('maçın nabzı: skor sözleri (1.2)', mean(B.pulse) > 2, top(B.pulse));
  const more = [mean(B.words) / mean(B.was), mean(B.talk) / mean(B.had)], live = B.play / VOICES / GAMES; c(`aynı maçta eski paketle aynı yoğunluk: söz ve süre, ±%${ALIKE * 100}`, more.every((x) => Math.abs(x - 1) < ALIKE), `${mean(B.words).toFixed(1)} / ${mean(B.was).toFixed(1)} söz (x${more[0].toFixed(3)}), ${mean(B.talk).toFixed(1)} / ${mean(B.had).toFixed(1)} s (x${more[1].toFixed(3)}); maç başına ${live.toFixed(0)} s canlı oyun, ${(news / GAMES).toFixed(0)} haber, canlı dakikada ${((mean(B.words) / live) * 60).toFixed(1)} söz; ayrı söz payı ${mean(B.fresh).toFixed(3)}, en çok dönen söz ${top(B.most)}`); c('susmadı: oyunda sözsüz geçen süre (5.4 s, %3)', mean(B.quiet) < 5.4 && B.hush / B.play < 0.035, `ortalama ${mean(B.quiet).toFixed(2)} s, en uzun ${Math.max(...B.quiet).toFixed(1)} s, 12 s'yi aşan ${pc(B.hush, B.play)}`);
  if (TABLE) table(l);
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
