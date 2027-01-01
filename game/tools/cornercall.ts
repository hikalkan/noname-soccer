// node tools/cornercall.ts - does the commentator see what the keeper does in front of his goal? A corner or a cross he plucks out of the air gets its word, a ball that only rolls into his arms does not. A save, the corner behind it and what becomes of that are three pieces of news, and none is told twice. Late in a close match they weigh more. And nobody is sent the wrong way by a penalty down the middle
// 1. the match somebody heard, by its own clock, and the whistle right behind a cross he holds  2. corners in the real match  3. penalties in the real duel  4. whole matches
import { readFileSync } from 'node:fs';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev, type Pl } from '../src/game/types.ts';
import { BREATH, Commentator, eventCalls, type Index, type News } from '../src/audio/commentator.ts';
import { CORNERED, HEROIC, PALMED } from '../src/audio/lines.ts';

type Lang = 'tr' | 'en'; type Save = Extract<Ev, { e: 'save' }>; type Score = [number, number];
const LANG: Lang[] = ['tr', 'en'], read = (f: string) => JSON.parse(readFileSync(new URL(`../public/assets/${f}.json`, import.meta.url), 'utf8')) as Index, IDX: Record<Lang, Index> = { tr: read('voice'), en: read('voice-en') };
const DT = 1 / 60, HALF = 145, NONE = newInput(), dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[]) => (l.length ? `${l.length}: ${l.slice(0, 5).join(' | ')}` : ''), pc = (k: number) => `%${(k * 100).toFixed(0)}`;
const byLang = <T>(make: () => T) => Object.fromEntries(LANG.map((l) => [l, make()])) as Record<Lang, T>;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

// ---------------------------------------------------------------- by ear: it knows nothing of lines.ts and story.ts
/** he holds it; that was no trouble; it was in the air; a save; a corner is named */
const HELD = ['claimed', 'catch_save'], EASY = /rahat|comfortable|easy/i, AIR = /havada/, SAVED = ['save', 'save_big', 'tip_save', 'double_save'], NAMED = /korner|köşe vuruşu|corner/i;
/** up for it or down to it with his whole body. A corner or a cross is still the same attack for so many seconds, and what he holds is told no later than that. After so much silence even an easy ball may be told */
const LEAP = ['claim', 'high'], DIVE = ['low', 'mid', 'top'], FLIGHT = 3.5, SOON = 1.6, SILENCE = 8;
/** the word for the whistle that ends a half or the match, how many seconds after it that is due, and how much later at the most when he has first told of the keeper */
const CALLS = { half: ['half_time', 1.5], full: ['full_time', 1.7] } as const, SLIP = 0.2;
/** Is it true that a keeper holds it, at the moment he says so? The last one who has caught a ball may, as long as it is still in his hands. Which goal the corner was at says nothing of that: the others break away, and then it is the keeper of those who have taken it who ends the attack */
class Hands {
  gk: Pl | null = null; hear(e: Ev) { if (e.e === 'save') this.gk = e.caught ? e.gk : null; }
  /** what is wrong with it, '' = nothing */
  lie(S: Sim) { const { gk } = this, { owner, lastTeam } = S.ball; return !gk ? 'kimse tutmadı' : (owner?.team ?? lastTeam) !== gk.team ? 'top ondaydı' : owner !== gk || !S.inHands(gk) ? 'elinden çıkmıştı' : ''; }
}
/** when the last cross was struck. A header sends it on, anything else ends it */
class Cross { t = -9; hear(e: Ev, t: number) { if (e.e === 'kick' && e.kind !== 'header') this.t = e.kind === 'cross' ? t : -9; } on(t: number) { return t - this.t < FLIGHT; } }

interface Said { t: number; e: number; kind: string; text: string; news?: News; /** silence before it */ gap: number }
/** a commentator with a clock */
class Ear {
  t = 0; said: Said[] = []; torn = 0; readonly l: Lang; readonly spk: Commentator; private due: News[] = [];
  constructor(l: Lang, seed: number, memory?: string) { this.l = l; this.spk = new Commentator(IDX[l], memory, dice(seed)); this.spk.sides = ['red', 'white']; }
  hear(news: readonly News[]) { for (const n of news) if (this.spk.say(n)) this.due.push(n, ...(n.then ?? [])); }
  tick(): Said | null {
    this.t += DT; const q = this.spk.step(DT); if (!q) return null; const { d, t: text } = IDX[this.l][q.kind][q.i], end = this.said.at(-1)?.e ?? this.t - 1; if (this.t < end + BREATH - 0.02) this.torn++;
    const s = { t: this.t, e: this.t + d, kind: q.kind, text, news: this.due.findLast((n) => n.lines.some((k) => q.kind.startsWith(k))), gap: this.t - end }; this.said.push(s); return s;
  }
  since(t: number, till = Infinity) { return this.said.filter((s) => s.t > t && s.t < till); }
  /** what he has said about a ball the keeper holds since this moment */
  held(at: number) { return this.since(at, at + SOON).filter((s) => HELD.includes(s.kind)); }
  /** he had told something of this attack before: only then the old rule let him tell its end */
  begun(s: Said) { return this.said.some((x) => x.t < s.t && !!x.news?.story && x.news.story === s.news?.story); }
  get words() { return this.said.map((s) => `${s.t.toFixed(1)} ${s.text}`).join(' '); }
}

/** The whistle has gone at `at`: its word comes when it is due, or right behind the sentence he was in the middle of. One about the keeper that he has only begun after the whistle holds it up by SLIP at the most */
const called = (q: Ear, end: keyof typeof CALLS, at: number) => { const [kind, wait] = CALLS[end], i = q.said.findIndex((s) => s.t > at && s.kind === kind), p = q.said[i - 1]; return i > 0 && q.said[i].t < (p.t > at && HELD.includes(p.kind) ? at + wait + SLIP : Math.max(at + wait, p.e + BREATH)) + 2 * DT; };

/** a match in this minute of its second half, everybody where he stood at the kick-off */
const match = (seed: number, minute: number, score: Score) => { const S = new Sim({ half: HALF, difficulty: 0.76, seed, human: false }, [0.8, 0.8]); S.period = 2; S.time = ((minute - 45) / 45) * HALF; S.score = [...score]; S.phase = 'play'; S.phaseT = 5; S.set = null; S.events.length = 0; S.sinceKick = 0; /* the ball has just been touched: that makes them look where it goes, without it they run after a place that does not exist */ return S; };
/** a match with a NaN in it goes on without a word and proves nothing */
const sound = (S: Sim) => [S.ball, ...S.ps].every((q) => Number.isFinite(q.x + q.z + q.vx + q.vz));
/** a shot of this side comes off the gloves and goes behind beside the goal */
const parried = (S: Sim, team: Side, side: number): Ev => { const gk = S.gk(1 - team), d = S.dir[team], by = S.ps[team * 11 + 9]; S.shotFrom = 16; S.lastShot = { by, t: S.now - 0.5 }; Object.assign(S.ball, { x: d * (F.HX - 1), y: 1, z: side * 4.6, vx: d * 4, vy: 1, vz: side * 8, owner: null, last: gk, lastTeam: gk.team, target: null, shot: null }); return { e: 'save', gk, caught: false, hot: false, by, kind: 'mid' }; };

// ---------------------------------------------------------------- 1. the match somebody heard: a save, the corner, out of the air, the next attack, the keeper again, the goal. Between the first and the last of them not a word for 21 seconds
{
  const AT = { save: 234.818, set: 235.18, placed: 237.3, kick: 239, claim: 240.22, thrown: 241.37, scoop: 251.87, away: 252.93, goal: 255.57 }, SCENES: [string, number, Score][] = [['80. dakika, 1-0', 81, [1, 0]], ['60. dakika, 1-0', 60, [1, 0]], ['80. dakika, 4-0', 81, [4, 0]]];
  /** the same steps for this commentator */
  const replay = (ear: Ear, minute: number, score: Score) => {
    const S = match(1, minute, score), d = S.dir[0], gk = S.gk(1), us = S.ps[9], tell = (...ev: Ev[]) => { for (const e of [...S.events.splice(0), ...ev]) ear.hear(eventCalls(e, S)); }, ball = (o: Partial<Sim['ball']>) => Object.assign(S.ball, { vx: 0, vy: 0, vz: 0, owner: null, target: null, shot: null }, o);
    const caught = (kind: Save['kind']) => { ball({ x: d * (F.HX - 4), y: 1, z: 1, owner: gk, last: gk, lastTeam: 1 }); tell({ e: 'save', gk, caught: true, hot: false, by: null, kind }); }, thrown = () => { ball({ x: 10 * d }); tell({ e: 'kick', kind: 'gkthrow', p: gk, power: 0.5, hot: false }); };
    const steps: [number, () => void][] = [
      [AT.save, () => tell(parried(S, 0, 1))], [AT.set, () => { S.dead('corner', 0, d * (F.HX - 0.35), F.HZ - 0.35); tell(); }], [AT.placed, () => { S.setPhase('setpiece'); tell(); }],
      [AT.kick, () => { const p = S.ps[7]; S.phase = 'play'; us.x = d * (F.HX - 8); us.z = 0; ball({ x: d * (F.HX - 0.35), y: 0.3, z: F.HZ - 0.4, vx: -d * 5, vy: 8, vz: -24, last: p, lastTeam: 0, target: us }); tell({ e: 'kick', kind: 'cross', p, power: 0.6, hot: false }); }],
      [AT.claim, () => caught('claim')], [AT.thrown, thrown], [AT.scoop, () => caught('scoop')], [AT.away, thrown], [AT.goal, () => { S.score[0]++; S.phase = 'goal'; S.shotFrom = 18; tell({ e: 'goal', team: 0, by: us, own: false, hot: false, dist: 18, how: 'shot', pen: false }); }],
    ];
    for (ear.t = AT.save - 1; ear.t < AT.goal + 6; ear.tick()) { S.now += DT; S.phaseT += DT; while (steps[0]?.[0] <= ear.t) steps.shift()![1](); }
  };
  for (const l of LANG) for (const [name, minute, score] of SCENES) {
    const wrong: string[] = []; let still = 0; for (let n = 0; n < 60; n++) {
      const ear = new Ear(l, n * 37 + 5); replay(ear, minute, score); const [first] = ear.said, held = ear.held(AT.claim), goal = ear.said.find((s) => s.kind.startsWith('goal')), corner = ear.said.some((s) => s.kind === 'corner'), named = ear.since(0, AT.kick).filter((s) => NAMED.test(s.text)).length;
      const sins = [
        !(SAVED.includes(first.kind) && first.t < AT.save + 1) && 'kurtarış sessiz', ear.since(first.t).some((s) => SAVED.includes(s.kind)) && 'eski kurtarış yine', named > 1 && 'korner iki kez', minute > 80 && score[0] === 1 && !named && !corner && 'son dakikaların korneri sessiz',
        held.length !== 1 && 'havadan alış sessiz', held.some((s) => EASY.test(s.text)) && 'rahat değildi', !(goal && goal.t < AT.goal + 1) && 'gol geç', ear.torn && 'cümleler biniyor', new Set(ear.said.map((s) => s.text)).size < ear.said.length && 'aynı söz iki kez',
      ].filter(Boolean); if (sins.length) wrong.push(`${sins.join(', ')}: ${ear.words}`); still = Math.max(still, ...ear.since(first.t, AT.goal + 1).map((s) => s.gap)); if (!n) console.log(`    ${l}, ${name}: ${ear.words}`);
    }
    check(`${l}: duyulan maç, ${name}: kurtarış, havadan alış, gol: her biri bir kez, vaktinde, doğru sözle`, !wrong.length, some(wrong)); check(`${l}: duyulan maç, ${name}: 21 saniyelik sessizlik yok, ama boşluk var`, still > 5 && still < 12, `en uzun ${still.toFixed(1)} s`);
  }
  // the whistle right behind a cross he holds, while the commentator is still talking about the cross: the catch gets a word that is over in time if there is one, and none if there is not. Half-time and the end are called on time either way
  /** he holds it `busy` seconds before that sentence is over, and `gap` seconds later the whistle goes */
  const whistled = (ear: Ear, end: keyof typeof CALLS, busy: number, gap: number) => {
    const S = match(1, 60, [1, 0]), d = S.dir[0], gk = S.gk(1), p = S.ps[7], us = S.ps[9], at = { claim: Infinity, whistle: Infinity }, tell = (...ev: Ev[]) => { for (const e of [...S.events.splice(0), ...ev]) ear.hear(eventCalls(e, S)); }; if (end === 'half') { S.period = 1; S.next = 'second'; }
    us.x = d * (F.HX - 8); us.z = 0; Object.assign(S.ball, { x: d * (F.HX - 0.35), y: 0.3, z: F.HZ - 0.4, vx: -d * 5, vy: 8, vz: -24, owner: null, last: p, lastTeam: 0, target: us, shot: null }); eventCalls({ e: 'kick', kind: 'cross', p, power: 0.6, hot: false }, S); ear.hear([{ as: 'build', lines: ['cross_in'] }]);
    for (let i = 0; i < 9 / DT; i++) {
      if (at.claim === Infinity && ear.said.length && ear.t >= ear.said[0].e - busy) { at.claim = ear.t; S.setState(gk, 'hold', 'gk_hold'); Object.assign(S.ball, { x: d * (F.HX - 4), y: 1, z: 1, vx: 0, vy: 0, vz: 0, owner: gk, last: gk, lastTeam: 1, target: null }); tell({ e: 'save', gk, caught: true, hot: false, by: null, kind: 'claim' }); }
      if (at.whistle === Infinity && ear.t >= at.claim + gap) { at.whistle = ear.t; S.setPhase(end); tell(); } S.now += DT; S.phaseT += DT; ear.tick();
    }
    return at;
  };
  for (const l of LANG) for (const end of ['half', 'full'] as const) {
    const wait = CALLS[end][1], least = Math.min(...HELD.flatMap((k) => IDX[l][k]).filter((c) => !EASY.test(c.t)).map((c) => c.d)), wrong: string[] = []; let behind = 0, none = 0;
    for (let n = 0; n < 20; n++) for (const busy of [-0.4, 0.15, 0.6]) for (const gap of [0.05, 0.25, 0.45]) {
      const ear = new Ear(l, n * 37 + 5), at = whistled(ear, end, busy, gap), held = ear.said.filter((s) => HELD.includes(s.kind)), from = Math.max(at.claim + 0.15, ear.said[0].e + BREATH), fits = from + least + BREATH < at.whistle + wait + SLIP - 2 * DT; if (!held.length) none++; else if (held[0].t > at.whistle) behind++;
      const sins = [fits && !held.length && 'havadan alış sessiz', held.length > 1 && 'aynı alış iki kez', held.some((s) => EASY.test(s.text)) && 'rahat değildi', !called(ear, end, at.whistle) && 'düdüğün sözü geç', ear.torn && 'cümleler biniyor'].filter(Boolean); if (sins.length) wrong.push(`${sins.join(', ')} (${busy}, ${gap}): ${ear.words}`);
    }
    check(`${l}: havadan alışın hemen ardından ${end === 'half' ? 'devre' : 'bitiş'} düdüğü: yetişen söz var, yetişmeyen yok, düdüğün sözü vaktinde`, !wrong.length && behind > 30 && none > 0, wrong.length ? some(wrong) : `düdükten sonra ${behind} kez yetişti, ${none} kez yetişmeyecekti, en kısa söz ${least.toFixed(2)} s`);
  }
  { // the measure for all that follows: a true word passes, for the keeper of either side, and a false one does not
    const off: string[] = []; for (const t of [0, 1] as const) {
      const S = match(1, 60, [1, 0]), gk = S.gk(t), other = S.gk(1 - t), foe = S.ps[(1 - t) * 11 + 9], h = new Hands(), save = (caught: boolean) => h.hear({ e: 'save', gk, caught, hot: false, by: null, kind: 'scoop' }), is = (want: string, owner: Pl | null, state: 'hold' | 'move', lastTeam = owner?.team ?? t) => { if (owner) S.setState(owner, state, ''); Object.assign(S.ball, { owner, lastTeam }); const got = h.lie(S); if (got !== want) off.push(`${t}: ${got || 'doğru'}, beklenen ${want || 'doğru'}`); };
      is('kimse tutmadı', gk, 'hold'); save(true); is('', gk, 'hold'); is('elinden çıkmıştı', gk, 'move'); is('elinden çıkmıştı', null, 'move'); is('elinden çıkmıştı', S.ps[t * 11 + 4], 'move'); is('top ondaydı', foe, 'move'); is('top ondaydı', other, 'hold'); is('top ondaydı', null, 'move', (1 - t) as Side); save(false); is('kimse tutmadı', gk, 'hold');
    }
    check('ölçü: "top kalecide" yalnız son tutan kaleci onu hâlâ elinde tutuyorsa doğru', !off.length, some(off));
  }
  // what no whole match shows often enough
  const news = (minute: number, score: Score, o: Partial<Save>) => { const S = match(1, minute, score), e = { ...(parried(S, 0, 1) as Save), ...o }; Object.assign(S.ball, { vx: -6 * S.dir[0], z: 1, vz: 1 }); return eventCalls(e, S); };
  check('elinden kaçan topa "aldı" demiyor, uçup çeldiğine kurtarış diyor', !news(60, [1, 0], { by: null, kind: 'claim' }).length && news(60, [1, 0], { by: null, kind: 'low' }).every((n) => n.lines.join() === 'save' && n.best === PALMED)); check('maçı ayakta tutan kurtarış yalnız sonuç ortadayken ve sonda öne çıkıyor', news(83, [1, 0], {})[0].best === HEROIC && !news(60, [1, 0], {})[0].best && !news(83, [4, 0], {})[0].best);
  for (const l of LANG) { const known = new Set(Object.values(IDX[l]).flat().map((c) => c.t)); check(`${l}: öne çıkan her söz eldeki kayıtlarda`, [HEROIC, PALMED, CORNERED].every((q) => q.filter((t) => known.has(t)).length === q.length / 2)); }
}

// ---------------------------------------------------------------- 2. corners: the save is put up by hand, from there on it is the real match that gives the corner, takes it and lets the keeper come for it
{
  const KICKS = 420, book = () => ({ corners: 0, called: 0, asked: 0, told: 0, fresh: 0, easy: 0, chat: 0, wrong: [] as string[], words: new Set<string>() });
  const run = (name: string, minute: number, score: Score) => {
    const books = byLang(book), memory: Partial<Record<Lang, string>> = {}; let lost = 0;
    for (let i = 0; i < KICKS; i++) {
      const seed = 9100 + i, team = (i % 2) as Side, S = match(seed, minute, score), ears = LANG.map((l, k) => new Ear(l, seed * 3 + k, memory[l])), cross = new Cross(), hands = new Hands(), tell = (e: Ev) => { const n = eventCalls(e, S); for (const q of ears) q.hear(n); };
      /** when the corner was given and when it was taken, the next time the keeper has a hand on the ball, and the end of the story */
      let given = 0, taken = 0, save: Save | null = null, at = Infinity, high = 0, swung = false, over = 14; tell(parried(S, team, i % 4 < 2 ? 1 : -1));
      for (let t = DT; t < over; t += DT) {
        S.step(DT, NONE); if (!sound(S)) lost++; for (const e of S.events.splice(0)) {
          cross.hear(e, t); hands.hear(e); if (e.e === 'set') { if (!given && e.kind === 'corner') given = t; else over = Math.min(over, t); } if (e.e === 'kick' && given) { if (!taken) taken = t; else if (S.ball.shot) over = Math.min(over, t); } if (e.e === 'save' && taken && !save) { save = e; at = t; high = S.ball.y; swung = cross.on(t); /* now: his throw is the next kick */ over = Math.min(over, t + 2.6); } tell(e);
        }
        for (const q of ears) { const s = q.tick(), lie = s && HELD.includes(s.kind) ? hands.lie(S) : ''; if (s && lie) books[q.l].wrong.push(`${seed}: ${s.text} (${lie})`); }
      }
      for (const q of ears) {
        const B = books[q.l], sin = (what: string) => B.wrong.push(`${seed}: ${what}: ${q.words}`), [first] = q.said, call = q.said.find((s) => s.kind === 'corner'); memory[q.l] = q.spk.memory; if (!given) continue; B.corners++; if (call || NAMED.test(first?.text ?? '')) B.called++;
        if (q.torn) sin('cümleler biniyor'); if (!SAVED.includes(first?.kind)) sin('kurtarış sessiz'); if (call && NAMED.test(first.text)) sin('korner iki kez'); if (taken && q.since(taken, at).some((s) => SAVED.includes(s.kind))) sin('korner kullanıldı, eski kurtarış yine');
        if (!save?.caught || save.by || save.kind === 'smother' || !swung) continue; const held = q.held(at), [s] = held;
        if (LEAP.includes(save.kind) || DIVE.includes(save.kind)) { B.asked++; if (held.length !== 1) { sin(`${save.kind} sessiz`); continue; } B.told++; B.words.add(s.text); if (!q.begun(s)) B.fresh++; if (EASY.test(s.text) || (AIR.test(s.text) && high < 1.3)) sin(`${high.toFixed(1)} m'de ${save.kind}`); }
        else { B.easy++; if (s) B.chat++; if (s && !q.begun(s) && s.gap < SILENCE) sin('kolay top anlatıldı'); }
      }
    }
    for (const l of LANG) { const B = books[l]; check(`${l}: ${name}: havada ya da uçarak aldığı her korner bir söz alıyor, söylenen doğru, kurtarış ve korner tekrarlanmıyor`, B.asked > 30 && B.told === B.asked && !B.wrong.length && !lost, lost ? `${lost} adım bozuk` : B.wrong.length ? some(B.wrong) : `${B.corners} korner, ${B.told}/${B.asked} alış, ${B.fresh} tanesi eski kuralla sessizdi, kolay toplarda ${B.chat}/${B.easy}`); check(`${l}: ${name}: alış hep aynı sözle anlatılmıyor`, B.words.size > 4, [...B.words].join(' | ')); }
    return books;
  };
  const calm = run('60. dakika, 1-0', 60, [1, 0]), late = run('83. dakika, 1-0', 83, [1, 0]), won = run('83. dakika, 4-0', 83, [4, 0]);
  for (const l of LANG) { const [a, b, c] = [calm, late, won].map((x) => x[l].called / x[l].corners); check(`${l}: korner, sonuç ortadayken son dakikalarda hep haber`, b > 0.97 && b > a && b > c, `60' 1-0 ${pc(a)}, 83' 1-0 ${pc(b)}, 83' 4-0 ${pc(c)}`); }
}

// ---------------------------------------------------------------- 3. penalties by the real duel, in the shoot-out and in the match: the body of the keeper and the ball say who was sent where
{
  const seen = { goals: 0, wrong: 0, middle: 0, right: 0 }, lies: string[] = [], missed: string[] = []; let lost = 0;
  for (let m = 0; m < 400; m++) {
    const series = m < 80, S = match(5200 + m, 60, [3, 3]), t = (m % 2) as Side; if (series) { S.phase = 'half'; S.next = 'shootout'; S.nextHalf(); } else S.dead('penalty', t, S.goalX(t) - S.dir[t] * F.SPOT, 0, 'foul'); let from = 0, over = false;
    for (let i = 0; i < 120 * 60 && !over; i++) {
      S.step(DT, NONE); if (!sound(S)) lost++; const k = S.pk; if (k && k.t < 0) from = k.gk.z; for (const e of S.events.splice(0)) {
        const news = eventCalls(e, S); if (S.phase === 'full' || (!series && (e.e === 'goal' || e.e === 'save' || e.e === 'miss' || e.e === 'post'))) over = true; if (!k || !((e.e === 'so' && e.ok && !e.last) || (e.e === 'goal' && e.pen))) continue;
        const z = S.ball.z, way = (x: number, least: number) => (Math.abs(x) > least ? Math.sign(x) : 0), body = way(k.gk.z - from, 0.6), ball = way(z, F.GW / 3), says = news.flatMap((n) => [n, ...(n.then ?? [])]).some((n) => n.lines.includes('pen_scored') && n.facts?.includes('wrong')), fooled = !!body && ball === -body, name = `${5200 + m}: kaleci ${(k.gk.z - from).toFixed(1)}, top ${z.toFixed(1)}`;
        seen.goals++; if (body && !ball) seen.middle++; if (body && ball === body) seen.right++; if (says) seen.wrong++; if (says && !fooled) lies.push(name); if (!says && fooled) missed.push(name);
      }
    }
  }
  check('ters köşe yalnız kaleci bir yana, top öbür yana gittiyse', seen.wrong > 30 && seen.middle > 10 && !lies.length && !lost, lies.length ? some(lies) : `${seen.goals} gol: ${seen.wrong} ters köşe, ${seen.middle} kez uçtu ve top ortadan girdi, ${seen.right} kez doğru yana uçtu`); check('gerçekten ters köşeye yatan kaleci kaçmıyor', !missed.length, some(missed));
}

// ---------------------------------------------------------------- 4. whole matches: every ball he plucks out of a cross, and he has not become a chatterbox
{
  const GAMES = 24, books = byLang(() => ({ words: 0, talk: 0, late: 0, asked: 0, fresh: 0, lull: 0, torn: 0, top: 0, wrong: [] as string[] })), memory: Partial<Record<Lang, string>> = {}; let time = 0, end = 0, lost = 0;
  for (let m = 0; m < GAMES; m++) {
    const seed = 7100 + m, S = new Sim({ half: HALF, difficulty: 0.76, seed, human: false, draw: true, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), ears = LANG.map((l, k) => new Ear(l, seed * 3 + k, memory[l])), cross = new Cross(), hands = new Hands(), due: { t: number; kind: string }[] = [], halves: number[] = []; let t = 0, stop = 0, top = LANG.map(() => 0);
    const tick = () => {
      t += DT; time += DT; const close = S.period === 2 && S.minute > 80 && Math.abs(S.score[0] - S.score[1]) < 2 && S.phase === 'play'; if (close) end += DT; if (S.phase === 'goal' || S.phase === 'half') stop = t;
      for (const [i, q] of ears.entries()) { const s = q.tick(), B = books[q.l]; if (close && (q.said.at(-1)?.e ?? 0) > t) B.late += DT; if (!s) continue; B.words++; B.talk += s.e - s.t; top[i] = Math.max(top[i], Math.min(s.gap, t - stop)); if (s.news?.lull && !q.begun(s)) B.lull++; const lie = HELD.includes(s.kind) ? hands.lie(S) : ''; if (lie) B.wrong.push(`${seed}, ${t.toFixed(1)} s: ${s.text} (${lie})`); }
    }, wait = (s: number) => { for (let i = 0; i < s; i += DT) tick(); };
    S.setPhase('kickoff'); while (t < 1500 && S.phase !== 'full') {
      S.step(DT, NONE); if (!sound(S)) lost++; for (const e of S.events.splice(0)) { cross.hear(e, t); hands.hear(e); if (e.e === 'save' && !e.by && e.caught && LEAP.includes(e.kind) && cross.on(t)) due.push({ t, kind: e.kind }); if (e.e === 'phase' && e.p === 'half') halves.push(t); const news = eventCalls(e, S); for (const q of ears) q.hear(news); }
      tick(); if (S.phase === 'goal' && S.phaseT > 1) { wait(9); S.afterGoal((1 - S.lastGoal) as Side); } if (S.phase === 'half') { wait(5); S.nextHalf(); }
    }
    for (const [i, q] of ears.entries()) { const B = books[q.l]; memory[q.l] = q.spk.memory; B.torn += q.torn; B.top += top[i] / GAMES; for (const w of halves) if (due.some((x) => x.t <= w && w < x.t + SOON) && !called(q, 'half', w)) B.wrong.push(`${seed}, ${w.toFixed(1)} s: devre arasının sözü geç`); for (const x of due) { const [s] = q.held(x.t); B.asked++; if (!s) B.wrong.push(`${seed}, ${x.t.toFixed(1)} s: ${x.kind} sessiz`); else if (!q.begun(s)) B.fresh++; } }
  }
  for (const l of LANG) {
    const B = books[l], n = B.words / GAMES, talk = B.talk / time; check(`${l}: ${GAMES} maç: ortadan havada aldığı her topun sözü var, söylenen doğru, cümleler binmiyor`, B.asked > 4 && !B.wrong.length && !B.torn && !lost, B.wrong.length ? some(B.wrong) : `${B.asked} alış, ${B.fresh} tanesi eski kuralla sessizdi`);
    check(`${l}: geveze olmadı: zamanın dörtte üçü tribünün, uzun sessizliği bozan kolay top seyrek`, talk > 0.2 && talk < 0.28 && B.lull / GAMES < 0.5, `maç başına ${n.toFixed(1)} söz, zamanın ${pc(talk)}, ${B.lull} kez kolay top, maçın en uzun sessizliği ortalama ${B.top.toFixed(1)} s`); check(`${l}: yakın maçın son on dakikasında da boşluk kalıyor`, B.late / end < 0.5, `sözlü geçen ${pc(B.late / end)}`);
  }
}
console.log(bad ? `${bad} HATA` : 'hepsi doğru'); if (bad) process.exitCode = 1;
