// node tools/stories.ts - do the commentators find the words this very moment asks for? Up to the last minute one goal can change everything, or nothing any more; the third goal in a row; the ball off the frame that goes in a second later; two cards at one whistle
// 1. the clock  2. goals, one after the other and each sort of them  3. a second ball  4. two cards, a crowd in front of the goal  5. whole matches
import { readFileSync } from 'node:fs';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev, type KickKind, type Pl } from '../src/game/types.ts';
import { BREATH, Commentator, eventCalls, type Index } from '../src/audio/commentator.ts';

type Lang = 'tr' | 'en'; const LANG: Lang[] = ['tr', 'en'], read = (f: string) => JSON.parse(readFileSync(new URL(`../public/assets/${f}.json`, import.meta.url), 'utf8')) as Index, IDX: Record<Lang, Index> = { tr: read('voice'), en: read('voice-en') };
const DT = 1 / 60, T0 = Date.now(), SIDES = ['red', 'white'] as const, TIMES = 24, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length), some = (l: string[], n = 4) => (l.length ? `${l.length}: ${l.slice(0, n).join(' | ')}` : '');
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

// ---------------------------------------------------------------- by ear: it knows nothing of lines.ts
/** time is running out: only while it matters */
const HURRY = ['Zaman daralıyor!', 'Şimdi her saniye değerli!', 'Time is running out!', 'Every second counts now!'];
/** a goal cried out, and the longest cries */
const CRY = /^(Ve |And it's a )?GOO+A?L!$/, LONGEST = /GOOOOO/;
const CALL = ['goal', 'goal_long'], SCORE = ['equaliser', 'go_ahead', 'extends_lead', 'pull_back'], STANDS = ['goalless', 'level', 'team_lead'], CLOCK = ['final_minutes', 'added_time', 'near_half_time'], line = (k: string) => (k.startsWith('team_') ? k.slice(0, k.lastIndexOf('_')) : k);

interface Said { t: number; e: number; kind: string; text: string }
/** a commentator with a clock */
class Ear {
  t = 0; said: Said[] = []; torn = 0; private spk: Commentator; private l: Lang;
  constructor(l: Lang, seed: number, memory: string | null = null, sides: typeof SIDES | null = SIDES) { this.l = l; this.spk = new Commentator(IDX[l], memory, dice(seed)); this.spk.sides = sides; }
  get memory() { return this.spk.memory; } get kinds() { return this.said.map((s) => line(s.kind)); } get words() { return this.said.map((s) => s.text).join(' '); }
  hear(news: ReturnType<typeof eventCalls>) { for (const n of news) this.spk.say(n); }
  tick() { this.t += DT; const q = this.spk.step(DT); if (!q) return null; const { d, t: text } = IDX[this.l][q.kind][q.i], last = this.said.at(-1); if (last && this.t < last.e + BREATH - 0.02) this.torn++; const s = { t: this.t, e: this.t + d, kind: q.kind, text }; this.said.push(s); return s; }
  /** what he calls the goal that fell at t, and all he adds */
  goal(t: number) { const i = this.said.findIndex((s) => s.t > t && CALL.includes(s.kind)); if (i < 0) return []; let n = i + 1; while (n < this.said.length && this.said[n].t - this.said[n - 1].e < 1) n++; return this.said.slice(i, n); }
}
/** a match that stands still in the middle of the pitch, and the one who tells it */
class Scene {
  S = new Sim({ half: 145, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]); ear: Ear;
  constructor(l: Lang, seed: number, o: { score?: [number, number]; period?: number; time?: number; sides?: typeof SIDES | null } = {}) {
    const S = this.S; this.ear = new Ear(l, seed, null, o.sides === undefined ? SIDES : o.sides); S.period = o.period ?? 2; S.time = o.time ?? 60; S.score = o.score ?? [0, 0]; S.phase = 'play'; S.phaseT = 5; S.set = null; for (const p of S.ps) { p.x = p.idx ? 0 : -S.dir[p.team] * (F.HX - 0.6); p.z = p.idx ? p.idx * 2 - 10 : 0; } S.events.length = 0; this.give(6, 0);
  }
  tell(e: object) { this.ear.hear(eventCalls(e as Ev, this.S)); return this; }
  wait(s: number) { for (let i = 0; i < s - 1e-9; i += DT) { this.S.now += DT; this.S.phaseT += DT; this.ear.tick(); } return this; }
  man(id: number, x: number, z = 1) { const p = this.S.ps[id]; p.x = x * this.S.dir[p.team]; p.z = z; return p; }
  /** the ball lies at his feet, x m towards the goal he attacks */
  give(id: number, x: number) { const p = this.man(id, x), b = this.S.ball; Object.assign(b, { x: p.x, y: F.BALL, z: 1, vx: 0, vy: 0, vz: 0, owner: p, last: p, lastTeam: p.team, target: null, shot: null }); return p; }
  /** nobody has it */
  loose(x: number, z: number) { Object.assign(this.S.ball, { x, y: F.BALL, z, vx: 0, vy: 0, vz: 0, owner: null, target: null, shot: null }); return this; }
  minute(last: boolean) { const S = this.S; S.time = S.len * (last ? 0.97 : 1); S.lastMinute = S.period === 2; return this.tell({ e: last ? 'lastminute' : 'added', n: 2 }); }
  shoot(id: number, from: number, how: KickKind = 'shot', hot = false) { const S = this.S, p = this.give(id, F.HX - from), d = S.dir[p.team], shot = { by: p, t: 0, on: true, fine: false, dist: from, pen: false }; S.shotFrom = from; S.shotHow = how; S.lastShot = { by: p, t: S.now }; Object.assign(S.ball, { owner: null, vx: d * 25, vy: 2, shot }); this.tell({ e: 'kick', kind: how, p, power: 0.5, hot }); return p; }
  /** the ball at the frame again, on its way back or off to the side */
  back(e: object) { const b = this.S.ball; Object.assign(b, { x: Math.sign(b.x) * (F.HX - 0.4), y: 1, z: 3.7, vx: -Math.sign(b.x) * 9, vy: 1, vz: -3, shot: null }); return this.tell(e); }
  score(by: Pl, how: KickKind = 'shot', hot = false) { const S = this.S, t = by.team as Side; Object.assign(S.ball, { x: S.dir[t] * (F.HX + 0.5), y: 0.5, z: 0.5, shot: null }); S.score[t]++; S.phase = 'goal'; S.phaseT = 0; return this.tell({ e: 'goal', team: t, by, own: false, hot, dist: S.shotFrom, how, pen: false }); }
  kickoff() { const S = this.S; S.phase = 'kickoff'; this.tell({ e: 'phase', p: 'kickoff' }); S.phase = 'play'; S.phaseT = 5; this.give(6, 0); return this; }
}
/** the same scene over and over, by another roll of the dice: what went wrong, in his words */
const often = (l: Lang, act: (seed: number) => [ok: boolean, scene: Scene]) => Array.from({ length: TIMES }, (_, i) => act(i * 97 + 5)).flatMap(([ok, s]) => (ok && !s.ear.torn ? [] : [s.ear.words || 'sessiz']));

for (const l of LANG) {
  const c = (name: string, wrong: string[], got: unknown = '') => check(`${l}: ${name}`, !wrong.length, wrong.length ? some(wrong) : got), clock = (s: Scene) => s.ear.kinds.filter((k) => CLOCK.includes(k)).join(' ');
  // ---------------------------------------------------------------- 1. the clock
  for (const score of [[0, 0], [1, 1], [2, 1], [0, 1]] as [number, number][]) c(`son dakika ${score.join('-')}: zaman baskısı, skor, sonra uzatma`, [SIDES, null].flatMap((sides) => often(l, (n) => { const s = new Scene(l, n, { score, sides }).minute(true).wait(9).minute(false).wait(6), [a, b] = s.ear.kinds, first = s.ear.said[0]; return [HURRY.includes(first?.text) && first.t < 1 && a === 'final_minutes' && (STANDS.includes(b) || (!sides && score[0] !== score[1])) && clock(s) === 'final_minutes added_time', s]; })));
  for (const score of [[5, 2], [0, 2], [3, 1]] as [number, number][]) c(`son dakika ${score.join('-')}: tek sakin söz, uzatma yok`, often(l, (n) => { const s = new Scene(l, n, { score }).minute(true).wait(4).minute(false).wait(8); return [s.ear.kinds.join() === 'final_minutes' && !HURRY.includes(s.ear.said[0].text), s]; }));
  c('karar verilmiş maçta gol olduysa uzatma yine haber', often(l, (n) => { const s = new Scene(l, n, { score: [3, 1] }).minute(true).wait(4); s.score(s.shoot(9, 10)).wait(9).kickoff().minute(false).wait(5); return [clock(s) === 'final_minutes added_time', s]; }));
  c('son dakikada kale önü yanıyor: durulunca söylüyor', often(l, (n) => { const s = new Scene(l, n, { score: [1, 1] }).loose(40, 6).minute(true).wait(2), calm = !s.ear.said.length; s.give(6, 0); s.wait(3); return [calm && HURRY.includes(s.ear.said[0]?.text) && s.ear.said[0].t < 2.1, s]; }));
  c('uzatma ilan edildikten sonra devre yaklaşmıyor', often(l, (n) => { const s = new Scene(l, n, { period: 1, time: 145 }).minute(false).wait(9), p = s.S.ball.owner; s.tell({ e: 'touch', p, v: 3 }).wait(4); return [clock(s) === 'added_time', s]; }));
  c('devre yaklaşıyor dedikten sonra uzatmayı bir daha haber vermiyor', often(l, (n) => { const s = new Scene(l, n, { period: 1, time: 141 }); s.tell({ e: 'touch', p: s.S.ball.owner, v: 3 }).wait(4).minute(false).wait(5); return [clock(s) === 'near_half_time', s]; }));
  c('devre sözü ağzındayken uzatma başlıyor: yalnız uzatma', often(l, (n) => { const s = new Scene(l, n, { period: 1, time: 141 }); s.tell({ e: 'touch', p: s.S.ball.owner, v: 3 }).wait(0.1).minute(false).wait(6); return [clock(s) === 'added_time', s]; }));

  // ---------------------------------------------------------------- 2. goals: the match somebody heard, 1-0 1-1 2-1 3-1 4-1 5-1, all from close in
  { const shapes: string[][] = [], wrong = often(l, (n) => { const s = new Scene(l, n), row = [0, 1, 0, 0, 0, 0].map((t) => { const p = s.shoot(t * 11 + 9, 10); s.wait(0.4); const at = s.ear.t; s.score(p).wait(12); const g = s.ear.goal(at); s.kickoff().wait(40); return { at, g, shape: g.slice(1).map((x) => (SCORE.includes(x.kind) ? 'skor' : 'vuruş')).join('+') }; }); shapes.push(row.map((r) => r.shape)); return [row.every(({ at, g }) => g.length > 1 && g.length < 4 && g[0].t - at < 1 && g.some((x) => SCORE.includes(x.kind))), s]; });
    c('altı golün altısı da vaktinde, skorun anlamıyla, en çok üç cümleyle', wrong); c('ne ilk üç gol ne sonraki üçü aynı kalıpta', shapes.filter((r) => [r.slice(0, 3), r.slice(3)].some((x) => new Set(x).size < 3)).map((r) => r.join(', ')), shapes[0].join(', ')); }
  c('çok geriden art arda üç gol: tek skor sözü dinlenirken çığlık çıplak kalmıyor', often(l, (n) => { const s = new Scene(l, n, { score: [0, 6] }), row = [0, 1, 2].map(() => { const p = s.shoot(9, 10); s.wait(0.4); const at = s.ear.t; s.score(p).wait(12).kickoff().wait(12); return s.ear.goal(at); }); return [row.every((g) => g.length > 1), s]; }));
  /** one goal: its words behind the call */
  const one = (n: number, from: number, how: KickKind = 'shot', hot = false, o: ConstructorParameters<typeof Scene>[2] = {}, last = false) => { const s = new Scene(l, n, o); s.S.lastMinute = last; const p = s.shoot(9, from, how, hot); s.wait(0.4).score(p, how, hot).wait(10); const g = s.ear.goal(0.4); return { s, call: g[0]?.text ?? '', more: g.slice(1).map((x) => line(x.kind)), text: g.map((x) => x.text) }; };
  for (const [name, from, how, hot] of [['uzaktan', 27, 'shot', false], ['röveşata', 9, 'bicycle', false], ['fırtına şutu', 18, 'shot', true], ['uzaktan vole', 18, 'volley', false]] as const) c(`özel gol, ${name}: haykırıyor, güzelliğini anlatıyor`, often(l, (n) => { const g = one(n, from, how, hot); return [CRY.test(g.call) && g.more.includes('what_a_goal') && !g.more.includes('goal_finish'), g.s]; }));
  c('yakından vole bitiriş, güzellik değil', often(l, (n) => { const g = one(n, 8, 'volley'); return [g.more.includes('goal_finish') && !g.more.includes('what_a_goal'), g.s]; })); c('uzaktan aşırtma sert şut değil', often(l, (n) => { const g = one(n, 26, 'chip'); return [g.more.includes('what_a_goal') && !g.text.includes('What a strike!'), g.s]; }));
  c('sade golde en uzun çığlık yok', often(l, (n) => { const g = one(n, 16); return [!LONGEST.test(g.call) && !g.more.includes('what_a_goal'), g.s]; }));
  c('son dakikada maçı çeviren gol: çığlık, zamanı, skoru', often(l, (n) => { const g = one(n, 16, 'shot', false, { score: [1, 1], time: 146 }, true); return [CRY.test(g.call) && g.more.join() === 'late_goal,go_ahead', g.s]; })); c('sonucu belli maçın son dakika golü: ne geç gol ne uzun çığlık', often(l, (n) => { const g = one(n, 16, 'shot', false, { score: [4, 1], time: 146 }, true); return [!LONGEST.test(g.call) && !g.more.includes('late_goal') && g.more.includes('extends_lead'), g.s]; }));

  // ---------------------------------------------------------------- 3. a second ball
  const post = { e: 'post', hot: false }, saved = (s: Scene, by: Pl) => ({ e: 'save', gk: s.S.gk(1), caught: false, hot: false, by, kind: 'mid' });
  for (const [name, frame] of [['direkten', true], ['kaleciden', false]] as const) {
    c(`${name} dönen top yeni bir fırsat`, often(l, (n) => { const s = new Scene(l, n); s.tell({ e: 'trap', p: s.give(9, 32) }).wait(2); const first = s.ear.said.length, p = s.shoot(9, 12); s.wait(0.4).back(frame ? post : saved(s, p)).wait(2.2); s.tell({ e: 'trap', p: s.give(10, 38) }).wait(1.5); const k = s.ear.kinds; return [first === 1 && ['chance', 'one_on_one'].includes(k.at(-1)!) && k.length > 2, s]; }));
    const late: number[] = []; c(`${name} dönen topa yeni şut, iki saniyede gol: vaktinde, eski topu anlatmadan`, [0.1, 0.4, 0.8, 1.2, 1.6].flatMap((gap) => often(l, (n) => { // from the frame to the next leg
      const s = new Scene(l, n), p = s.shoot(9, 16); s.wait(0.4).back(frame ? post : saved(s, p)).wait(gap); const again = s.ear.t, q = s.shoot(10, 10); s.wait(0.3); const at = s.ear.t, busy = s.ear.said.at(-1)?.e ?? 0; s.score(q).wait(8); const g = s.ear.goal(at), due = Math.max(at + 0.95, busy + BREATH), old = s.ear.said.filter((x) => x.t > again && x.t < (g[0]?.t ?? Infinity) && !['shoots'].includes(x.kind)); if (g.length) late.push(g[0].t - at);
      return [g.length > 1 && g[0].t < due + 0.05 && !old.length && g.some((x) => x.kind === 'goal_finish') && g.some((x) => SCORE.includes(x.kind)), s];
    })), `en geç ${Math.max(...late).toFixed(2)} s`);
  }

  // ---------------------------------------------------------------- 4. two cards at one whistle, a crowd in front of the goal
  c('aynı düdükte iki sarı: iki ayrı cümle', often(l, (n) => { const s = new Scene(l, n); s.S.phase = 'dead'; for (const id of [17, 6]) s.tell({ e: 'card', p: s.S.ps[id], card: 1, second: false }); s.wait(9); return [s.ear.kinds.join() === 'yellow_card,yellow_card' && s.ear.said[0].text !== s.ear.said[1].text, s]; }));
  for (const wet of [0, 1]) c(`${wet ? 'yağmurda' : 'kuruda'} kale önü karambolü duyuluyor`, often(l, (n) => { const s = new Scene(l, n).loose(44, 1); s.S.wet = wet; for (const id of [14, 9, 15]) s.wait(0.4).tell({ e: 'clash', p: s.S.ps[id], on: s.S.ps[9], s: 0.5 }); s.wait(2); return [s.ear.kinds.some((k) => k === 'scramble' || k === 'chance'), s]; }));
}

// ---------------------------------------------------------------- 5. whole matches, with the slow motion of app.ts, every other one in the rain
const blow = (e: Ev): [number, number, number] | null => (e.e === 'post' ? [0.07, 0.5, 0.4] : e.e === 'save' && e.by ? [e.hot ? 0.12 : 0.05, 0, 0] : e.e === 'kick' && e.hot ? [0.11, 0.42, 0.32] : e.e === 'goal' ? [0.13, 1.1, 0.3] : null);
const GAMES = 14, VOICES = 1, memory: Record<string, string> = {}, book = Object.fromEntries(LANG.map((l) => [l, { words: [] as number[], long: [] as number[], shapes: [] as string[], late: [] as string[], bare: [] as string[], clock: [] as string[], twice: [] as string[], tight: 0, torn: 0 }]));
for (let m = 0; m < GAMES; m++) {
  const seed = 640000 + m, S = new Sim({ half: 145, difficulty: 0.76, seed, human: false, draw: true, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), none = newInput(), E = LANG.flatMap((l, i) => Array.from({ length: VOICES }, (_, v) => ({ l, id: l + v, ear: new Ear(l, seed * 3 + v * 131 + i, memory[l + v] ?? null), goals: [] as { at: number; lead: number; own: boolean }[], since: '' }))); S.wet = m % 2; let t = 0, stop = 0, slow = 0, want = 1, pace = 1, acc = 0;
  const tick = () => { t += DT; for (const q of E) { const s = q.ear.tick(); if (!s) continue; const B = book[q.l], k = line(s.kind), where = `${s.text} (tohum ${seed}, ${S.score.join('-')})`; if (HURRY.includes(s.text)) { B.tight++; if (Math.abs(S.score[0] - S.score[1]) > 1) B.clock.push(where); } if (!CLOCK.includes(k)) continue; if (q.since && (k === 'near_half_time' || Math.abs(S.score[0] - S.score[1]) > 1)) B.clock.push(`${q.since} ... ${where}`); q.since = s.text; } }, wait = (s: number) => { for (let i = 0; i < s; i += DT) tick(); };
  S.setPhase('kickoff'); while (t < 1500 && S.phase !== 'full') {
    if (stop > 0) { stop -= DT; pace = 0.03; } else { slow -= DT; pace += ((slow > 0 ? want : 1) - pace) * (1 - Math.exp(-DT * (slow > 0 ? 24 : 7))); }
    for (acc += pace; acc >= 1; acc--) { S.step(DT, none); for (const e of S.events.splice(0)) { const news = eventCalls(e, S), b = blow(e); for (const q of E) { if (e.e === 'goal') q.goals.push({ at: q.ear.t, lead: S.score[e.team] - S.score[1 - e.team], own: e.own }); if (e.e === 'phase' && e.p === 'kickoff') q.since = ''; q.ear.hear(news); } if (b) [stop, slow, want] = b; } }
    tick(); if (S.phase === 'goal' && S.phaseT > 1) { wait(12); S.afterGoal((1 - S.lastGoal) as Side); } if (S.phase === 'half') { wait(5); S.nextHalf(); }
  }
  wait(6); for (const q of E) {
    const B = book[q.l]; memory[q.id] = q.ear.memory; B.words.push(q.ear.said.length); B.torn += q.ear.torn; for (const { at, lead, own } of q.goals) { const g = q.ear.goal(at), name = `${g.map((x) => x.text).join(' ')} (tohum ${seed}, ${at.toFixed(1)} s, fark ${lead})`, busy = q.ear.said.findLast((x) => x.t <= at)?.e ?? 0; if (!g.length || g[0].t > Math.max(at + 0.95, busy + BREATH) + 0.05) B.late.push(name); if ((g.length < 2 && !own /* there are no words for how that happened */) || (Math.abs(lead) < 2 && !g.some((x) => SCORE.includes(x.kind)))) B.bare.push(name); B.long.push(g.length); }
    for (const [i, x] of q.ear.said.entries()) if (x.kind === 'yellow_card' && q.ear.said[i - 1]?.kind === 'yellow_card' && x.t - q.ear.said[i - 1].e < 3 && x.text === q.ear.said[i - 1].text) B.twice.push(x.text);
  }
}
for (const l of LANG) {
  const B = book[l], c = (name: string, ok: boolean, got: unknown = '') => check(`${l}: ${GAMES} maç: ${name}`, ok, got);
  c('her gol vaktinde ve anlamıyla, maçı değiştireni skoruyla',!B.late.length && !B.bare.length && B.long.length > 0, B.late.length + B.bare.length ? `${some(B.late)} / ${some(B.bare)}` : `${B.long.length} gol, gol başına ${mean(B.long).toFixed(2)} cümle`); c('zaman yalnız maç ortadayken daralıyor, saat bir kez haber', !B.clock.length && B.tight > 0, B.clock.length ? some(B.clock) : `${B.tight} kez daraldı`); c('cümle binmiyor, kart sözü kopyalanmıyor', !B.torn && !B.twice.length, some(B.twice)); console.log(`    ${l}: maç başına ${mean(B.words).toFixed(1)} söz`);
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
