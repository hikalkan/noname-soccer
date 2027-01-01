// node tools/cardtiming.ts - the word for a yellow card and its picture. Foul, quarrel and replay come before the referee, up to eight seconds of them: does the commentator wait for the card, does every card still get its word, and is he through with it when the match goes on?
// app.ts needs a graphics card. Its own events(), row(), scene clock and way to skip a scene are taken out of its text word for word, and everything they ask of picture and sound but the commentator is answered by nothing. Match, referee and commentators are the real ones
// 1. every sort of whistle with its scenes  2. the same when somebody skips them, or pauses before the card  3. without scenes and over the net nothing has changed, and training stays silent
// "before" = the same commentators with the same dice, told of the card at the whistle as they used to be
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { BREATH, Commentator, RULES, eventCalls, staged, type Index, type News, type Say } from '../src/audio/commentator.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type SetKind } from '../src/game/types.ts';
import { drawn } from '../src/player/card.ts';

type Lang = 'tr' | 'en'; const LANG: Lang[] = ['tr', 'en'], text = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8'), IDX: Record<Lang, Index> = { tr: JSON.parse(text('../public/assets/voice.json')), en: JSON.parse(text('../public/assets/voice-en.json')) };
const DT = 1 / 60, VOICES = 24, SIDES = ['red', 'white'] as const, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, span = (l: number[]) => (l.length ? `${Math.min(...l).toFixed(2)}..${Math.max(...l).toFixed(2)} s` : '-'), some = (l: string[]) => (l.length ? `${l.length}: ${l.slice(0, 3).join(' | ')} ... ` : '');
let bad = 0; const check = (name: string, ok: boolean, got = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got && '-> ' + got); };

// ---------------------------------------------------------------- app.ts
const APP = text('../src/app.ts').replaceAll('\r\n', '\n'), piece = (what: string, re: RegExp) => { const m = re.exec(APP); if (!m) throw new Error(`app.ts: ${what} bulunamadı`); return m[0]; };
const OWN = stripTypeScriptTypes(`class Game {
${piece('cinema', /get cinema\(\) \{ return .*?; \}/)}
${piece('events()', /^  events\(\) \{\n[\s\S]*?\n  \}$/m)}
${piece('row()', /^  row\(on: Pl, by: Pl\) \{\n[\s\S]*?\n  \}$/m)}
scenes(dt: number) { const { S, w, D } = this;
${piece('sahnelerin saati', /if \(this\.cuts\.length && dt > 0 && !this\.face\) \{.*$/m)}
}
skip() { const steer = false; ${piece('sahne atlama', /if \(this\.cuts\.length && this\.cuts\[0\]\.t > [\d.]+ && !steer\) this\.cuts\[0\]\.t = 1e3;/)} }
}`);
/** picture and sound: it takes everything, and whatever is asked of it is this again. As a number it is 0 */
const hole: any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () {} : hole), set: () => true, apply: () => hole, construct: () => hole });
/** these, and for everything else the hole */
const or = (own: object) => new Proxy(own, { get: (o: any, k) => (k in o ? o[k] : hole) });
/** the game around that code. `own` = the names of the module that count here */
const game = (own: object, self: object) => {
  const names = new Proxy(own, { has: (o, k) => typeof k === 'string' && (k in o || !(k in globalThis)), get: (o: any, k) => (k === Symbol.unscopables ? undefined : k in o ? o[k] : hole) });
  const Game = new Function('names', `with (names) { return ${OWN} }`)(names); Object.setPrototypeOf(Game.prototype, or({})); return Object.assign(new Game(), self);
};

// ---------------------------------------------------------------- a whistle
interface Said { t: number; e: number; kind: string; text: string }
class Ear {
  said: Said[] = []; readonly l: Lang; readonly spk: Commentator; constructor(l: Lang, seed: number) { this.l = l; this.spk = new Commentator(IDX[l], null, dice(seed)); this.spk.sides = SIDES; }
  tick(t: number) { const q = this.spk.step(DT); if (!q) return; const { d, t: words } = IDX[this.l][q.kind][q.i]; this.said.push({ t, e: t + d, kind: q.kind, text: words }); }
  get words() { return `${this.l} ${this.said.map((s) => `${s.t.toFixed(2)} ${s.text}`).join(' ')}`; }
}
/** what belongs to a whistle. The wall and the play that follows are another matter */
const WHISTLE = ['foul_hard', 'penalty', 'yellow_card', 'red_card', 'corner', 'free_kick', 'free_kick_danger'];
interface Case {
  name: string; kind: SetKind; /** metres beyond the middle where he is fouled */ x: number; /** how bad it was. 0 = no foul at this whistle: the card has waited for the end of an advantage */ sev: number; /** the dice of app.ts: below 0.45 they quarrel over a lesser one as well */ luck?: number;
  cards: [idx: number, card: 1 | 2][]; /** what has to be heard, in this order */ want: string[]; /** somebody skips every scene of it */ skip?: boolean; /** seconds he may talk on into the next position. A tenth is a matter of frames */ spill?: number;
}
const CASES: Case[] = [
  { name: 'duyulan maç: sert ve geç faul, itişme, sarı', kind: 'freekick', x: -5, sev: 0.9, cards: [[3, 1]], want: ['foul_hard', 'yellow_card'], skip: true }, { name: 'faul, itişme yok, sarı', kind: 'freekick', x: -5, sev: 0.7, cards: [[3, 1]], want: ['foul_hard', 'yellow_card'], skip: true },
  { name: 'tehlikeli yerde faul, itişme, sarı', kind: 'freekick', x: 28, sev: 0.9, cards: [[3, 1]], want: ['free_kick_danger', 'yellow_card'] }, { name: 'tehlikeli yerde faul, itişme yok, sarı', kind: 'freekick', x: 28, sev: 0.7, cards: [[3, 1]], want: ['free_kick_danger', 'yellow_card'], spill: 0.6 /* he is still talking of the free kick when the referee comes, as before */ },
  { name: 'serbest vuruş ve iki sarı', kind: 'freekick', x: -5, sev: 0.9, cards: [[7, 1], [3, 1]], want: ['yellow_card', 'yellow_card'], skip: true }, { name: 'penaltı ve sarı', kind: 'penalty', x: 40, sev: 0.9, cards: [[3, 1]], want: ['penalty', 'yellow_card'], skip: true }, { name: 'penaltı ve iki sarı: tek söz', kind: 'penalty', x: 40, sev: 0.9, cards: [[7, 1], [3, 1]], want: ['penalty', 'yellow_card'] },
  { name: 'bir sarı, bir kırmızı', kind: 'freekick', x: -5, sev: 0.9, cards: [[7, 1], [3, 2]], want: ['foul_hard', 'yellow_card', 'red_card'], skip: true }, { name: 'aynı adama sarı ve ikinci sarı: yalnız kırmızı', kind: 'freekick', x: -5, sev: 0.9, cards: [[3, 1], [3, 2]], want: ['foul_hard', 'red_card'], skip: true },
  { name: 'avantajdan sonra korner ve sarı', kind: 'corner', x: 40, sev: 0, cards: [[3, 1]], want: ['yellow_card', 'corner'] }, { name: 'avantaj geri döndü, tehlikeli serbest vuruş ve sarı', kind: 'freekick', x: 28, sev: 0, cards: [[3, 1]], want: ['yellow_card', 'free_kick_danger'] },
  { name: 'avantajdan sonra taç ve sarı', kind: 'throwin', x: 10, sev: 0, cards: [[3, 1]], want: ['yellow_card'] }, { name: 'avantajdan sonra aut ve sarı', kind: 'goalkick', x: -5, sev: 0, cards: [[3, 1]], want: ['yellow_card'] },
];
/** an attack, everybody else far away, as in tools/callorder.ts */
const pitch = (team: Side, x: number) => { const S = new Sim({ half: 145, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]), d = S.dir[team], p = S.ps[team * 11 + 9]; S.period = 2; S.time = 60; S.phase = 'play'; S.phaseT = 5; S.set = null; for (const q of S.ps) { q.x = q.idx ? -10 * d : -S.dir[q.team] * (F.HX - 0.6); q.z = q.idx * 4 - 20; } p.x = x * d; p.z = 2; Object.assign(S.ball, { x: p.x, y: F.BALL, z: 2, vx: 0, vy: 0, vz: 0, owner: p, last: p, lastTeam: team, target: null, shot: null }); S.events.length = 0; return S; };
/** the referee is the real one, only what he thinks of the foul is given */
const blow = (c: Case, S: Sim, team: Side) => {
  const foe = (1 - team) * 11, by = S.ps[foe + 3], on = S.ps[team * 11 + 9], d = S.dir[team], gx = S.goalX(team); for (const [i, k] of c.cards) S.rules.cards.push({ p: S.ps[foe + i], c: k, second: k === 2 && c.cards.some(([j, m]) => j === i && m === 1) });
  if (c.sev) { by.state = 'slide'; by.slideHit = false; S.emit({ e: 'foul', by, on, why: 'foul', sev: c.sev }); S.foul = { by, on, sev: c.sev, t: S.now }; S.shown = Math.max(...c.cards.map(([i, k]) => (i === 3 ? k : 0))) as 0 | 1 | 2; } else if (c.kind === 'freekick') S.emit({ e: 'advback' });
  if (c.kind === 'penalty') S.dead('penalty', team, gx - d * F.SPOT, 0, 'foul'); else if (c.kind === 'freekick') S.dead('freekick', team, on.x, on.z, 'foul'); else if (c.kind === 'corner') S.dead('corner', team, gx - d * 0.35, F.HZ - 0.35); else if (c.kind === 'throwin') S.dead('throwin', team, on.x, F.HZ); else S.dead('goalkick', team, -gx + d * F.SIXX, 3.6);
};
/** the scene of a card: when it begins, and from when to when the card is out of his pocket */
interface Shown { t: number; red: boolean; up: number; down: number }
interface Way { skip?: boolean; /** the game is paused for a moment, then */ pause?: number; /** no scenes: switched off, or two over the net */ off?: boolean; net?: boolean; drill?: boolean }
interface Run { shown: Shown[]; /** the next position */ set: number; ears: Ear[]; before: Ear[]; /** scenes there were, cards he has kept for one */ cuts: number; kept: number }
/** the whistle, and everything until the match goes on, picture by picture as in advance() */
function play(c: Case, team: Side, o: Way = {}): Run {
  const S = pitch(team, c.x), crew = () => LANG.flatMap((l) => Array.from({ length: VOICES }, (_, v) => new Ear(l, v * 97 + team))), ears = crew(), before = crew(), R: Run = { shown: [], set: Infinity, ears, before, cuts: 0, kept: 0 }, none = newInput(), after = o.off || o.net ? 3.2 : 1.2; let t = 0;
  const say = (...news: (News | Say)[]) => { for (const n of news) for (const q of typeof n !== 'string' && n.as === 'booked' ? ears : [...ears, ...before]) q.spk.say(n); };
  const keep: typeof staged = (news, S) => { for (const n of news) { R.kept++; const old = Object.defineProperties({}, Object.getOwnPropertyDescriptors(n)) as News; for (const q of before) q.spk.say(old); } return staged(news, S); };
  const g = game({ hypot: Math.hypot, eventCalls, staged: keep, presentation: { now: { cinema: !o.off, replay: true } }, snd: or({ say }) }, {
    S, cuts: [], later: [], still: -1, face: null, faded: null, fadeT: 0, time: 0, reactT: 0, moment: null, heat: 0, slow: 0, stop: 0, real: null, training: { session: o.drill ? {} : null }, duel: { live: !!o.net, on: !!o.net }, stops: { step() {}, take: () => null }, showCard: (red: boolean) => R.shown.push({ t, red, up: Infinity, down: -Infinity }),
  });
  const random = Math.random; Math.random = () => c.luck ?? 0.9; blow(c, S, team); g.events(); R.cuts = g.cuts.length; Math.random = random; for (const p of S.ps) if (p.state === 'slide') S.resetPl(p); /* only the word for the foul asks how he came in */
  while (t < 25 && t < R.set + after) {
    if (o.skip) g.skip(); g.scenes(DT); if (g.still < 0) { if (g.cuts.length && S.phase === 'dead') S.phaseT = 0; S.step(DT, none); g.events(); } const last = R.shown.at(-1); if (last && g.still < 0 && drawn(S.refs[0])) { last.up = Math.min(last.up, t); last.down = t; }
    t += DT; if (S.phase === 'setpiece') R.set = Math.min(R.set, t); if (o.pause && Math.abs(t - o.pause) < DT / 2) for (const q of [...ears, ...before]) q.spk.hush(); for (const q of ears) q.tick(t); for (const q of before) q.tick(t);
  }
  return R;
}
const told = (q: Ear) => q.said.filter((s) => WHISTLE.includes(s.kind)), of = (q: Ear, kind: string) => q.said.filter((s) => s.kind === kind);
/** He begins `wait` after this, or right behind the sentence he is still in. Never before, and not a frame too late */
const prompt = (q: Ear, s: Said, from: number, wait: number) => { const prev = q.said[q.said.indexOf(s) - 1], late = s.t - Math.max(from + wait, prev ? prev.e + BREATH : 0); return late > -0.002 && late < 2 * DT + 0.002; };
const torn = (q: Ear) => q.said.some((s, i) => i > 0 && s.t < q.said[i - 1].e + BREATH - 0.002);

// ---------------------------------------------------------------- 1. and 2.
for (const way of [{}, { skip: true }] as Way[]) {
  console.log(way.skip ? '\n2. Her sahne atlanınca' : '1. Sahneleriyle'); for (const c of CASES) {
    if (way.skip && !c.skip) continue; const wrong: string[] = [], early: string[] = [], red: string[] = [], lag: number[] = [], was: number[] = [], over: number[] = []; for (const team of [0, 1] as const) {
      const { shown, set, ears, before } = play(c, team, way), yellows = shown.filter((s) => !s.red), reds = shown.filter((s) => s.red); if (shown.length !== c.cards.length || set === Infinity || yellows.some((s) => s.up === Infinity && !way.skip)) wrong.push(`${shown.length} kart sahnesi, devam ${set}`);
      for (const q of ears) {
        const cards = of(q, 'yellow_card'); if (told(q).map((s) => s.kind).join() !== c.want.join() || torn(q) || new Set(cards.map((s) => s.text)).size < cards.length) wrong.push(q.words);
        for (const [i, s] of cards.entries()) { const at = yellows[i]; lag.push(s.t - at.t); over.push(s.e - set); if (!prompt(q, s, at.t, RULES.booked.wait) || (!way.skip && (s.t > at.down || s.e > set + (c.spill ?? 0.1)))) early.push(`kart ${at.t.toFixed(2)}, devam ${set.toFixed(2)}: ${q.words}`); }
        for (const [i, s] of of(q, 'red_card').entries()) if (s.t < reds[i].t + RULES.red.wait - 0.002 || s.t > reds[i].t + (way.skip ? 0.7 : 0.6)) red.push(`kart ${reds[i].t.toFixed(2)}: ${q.words}`);
      }
      for (const q of before) for (const [i, s] of of(q, 'yellow_card').entries()) if (yellows[i]) was.push(s.t - yellows[i].t);
    }
    check(`${c.name}: her söz bir kez, sırasıyla, üst üste binmeden`, !wrong.length, some(wrong) + c.want.join(', ')); if (lag.length) check(`${c.name}: söz kartla birlikte${way.skip ? '' : ', oyun sürmeden bitiyor'}`, !early.length, `${some(early)}sahnesinden ${span(lag)} sonra (önce ${span(was)}), sonraki pozisyona göre bitişi ${span(over)}`); if (c.want.includes('red_card')) check(`${c.name}: kırmızı görüntüsüyle birlikte`, !red.length, some(red));
    if (c === CASES[0] && !way.skip) check('duyulan maç: eski sırada söz karttan önce bitiyordu, bu sahne o hatayı gösteriyor', was.length > 0 && was.every((x) => x < -0.9), span(was));
  }
}
{ // the card comes out of his pocket as he begins to speak
  const { shown: [card], ears } = play(CASES[0], 0), at = ears.flatMap((q) => of(q, 'yellow_card').map((s) => s.t - card.up)); check('duyulan maç: kart cepten çıkarken söylüyor', at.length === ears.length && at.every((x) => Math.abs(x) < 0.1), span(at)); for (const l of LANG) console.log(`    sahne ${card.t.toFixed(2)}, kart ${card.up.toFixed(2)}: ${ears.find((q) => q.l === l)!.words}`);
}
{ // a pause forgets what he was about to say, but this he says only when it is there
  const { shown: [card], ears } = play(CASES[0], 0, { pause: 1 }), lost = ears.filter((q) => { const s = of(q, 'yellow_card'); return s.length !== 1 || !prompt(q, s[0], card.t, RULES.booked.wait); }); check('itişmeden önce duraklatınca kartın sözü kaybolmuyor', !lost.length, some(lost.map((q) => q.words)));
}

// ---------------------------------------------------------------- 3. no scenes: he shows it at once, from where he stands, and the word comes as it always has
console.log('\n3. Sahnesiz'); for (const [name, way] of [['sinematik kapalı', { off: true }], ['çevrimiçi', { net: true }]] as [string, Way][]) for (const c of [CASES[0], CASES.at(-1)!]) {
  const wrong: string[] = [], at: number[] = []; for (const team of [0, 1] as const) { const { ears, cuts, kept } = play(c, team, way); if (cuts || kept) wrong.push(`${cuts} sahne, ${kept} bekleyen söz`); for (const q of ears) { const s = of(q, 'yellow_card'); if (s[0]) at.push(s[0].t); if (told(q).map((x) => x.kind).join() !== c.want.join() || torn(q) || !s[0] || !prompt(q, s[0], 0, RULES.card.wait)) wrong.push(q.words); } }
  check(`${name}, ${c.name}: eskisi gibi`, !wrong.length, `${some(wrong)}düdükten ${span(at)} sonra`);
}
{ const loud = play(CASES[0], 0, { drill: true }).ears.filter((q) => q.said.length); check('antrenmanda spiker susuyor', !loud.length, some(loud.map((q) => q.words))); }
console.log(bad ? `\n${bad} HATA` : '\nhepsi doğru'); if (bad) process.exitCode = 1;
