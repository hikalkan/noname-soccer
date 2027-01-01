// node tools/clearword.ts [matches] - does his first syllable get out from under the boot, does the whistle get through, and can you hear in a groan what the match is worth? The real engine, commentators, stands and matches, without a browser
// 1. the word for a shot begins when the blow is out of the ear, and nothing else waits for anything
// 2. the attack somebody heard: "Pozisyon var! Ş..." and then the goal, or a save, the post, a ball just wide. Every sentence whole, the end of the attack as soon as before
// 3. the whistle: the stands make room for it, but not in a goal
// 4. post, save, near miss and block: early, late in an open match, and when it has long been decided
// 5. whole matches: no sentence cut, none lost and none late against the same commentator without an engine
// All levels are what the engine asks for. How it sounds takes ears, in the browser
import { readFileSync } from 'node:fs';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev } from '../src/game/types.ts';
import { BREATH, Commentator, RULES, eventCalls, type As, type Index, type Line, type News } from '../src/audio/commentator.ts';
import { Terrace } from '../src/audio/terrace.ts';

const T0 = Date.now(), DT = 1 / 60, GAMES = +(process.argv[2] ?? 6), hypot = Math.hypot, f2 = (x: number) => x.toFixed(2), dB = (a: number, b: number) => 20 * Math.log10(a / b), mean = (l: number[]) => l.reduce((s, x) => s + x, 0) / (l.length || 1), dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[], n = 4) => `${l.length}: ${l.slice(0, n).join(' | ')}`;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); }, head = (t: string) => console.log('\n' + t);
type Lang = 'tr' | 'en'; const LANG: Lang[] = ['tr', 'en'], read = (f: string) => JSON.parse(readFileSync(new URL(`../public/assets/${f}.json`, import.meta.url), 'utf8')), IDX: Record<Lang, Index> = { tr: read('voice'), en: read('voice-en') }, SOUNDS = read('sound') as Record<string, { d: number; a?: number; b?: number }[]>;
Math.random = dice(3);

// ------------------------------------------------------------------ an audio context made of cardboard, as in lastroar.ts
let clock = 0;
class Param {
  base: number; list: { t: number; v: number; k: number }[] = []; constructor(v: number) { this.base = v; } get value() { return this.at(clock); } set value(v: number) { this.base = v; }
  at(t: number) { let x = this.base, on: { t: number; v: number; k: number } | null = null; const to = (u: number) => { if (on) x = on.k ? on.v + (x - on.v) * Math.exp(-(u - on.t) / on.k) : on.v; }; for (const e of this.list) { if (e.t > t) break; to(e.t); on = e; } to(t); return x; }
  setTargetAtTime(v: number, t: number, k: number) { if (t <= clock) { this.base = this.at(clock); this.list = [{ t: clock, v, k }, ...this.list.filter((e) => e.t > clock)]; } else this.list = [...this.list, { t, v, k }].sort((a, b) => a.t - b.t); }
  setValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } linearRampToValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } exponentialRampToValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } cancelScheduledValues(t: number) { this.list = this.list.filter((e) => e.t < t || e.t <= clock); }
}
class Node { gain = new Param(1); pan = new Param(0); frequency = new Param(350); Q = new Param(1); detune = new Param(0); playbackRate = new Param(1); threshold = new Param(0); ratio = new Param(1); attack = new Param(0); release = new Param(0); buffer: unknown = null; loop = false; connect(n: Node) { return n; } disconnect() {} start() {} stop() {} }
const ctx = { sampleRate: 48000, state: 'running', destination: new Node(), get currentTime() { return clock; }, resume: async () => {}, suspend: async () => {}, ...Object.fromEntries(['Gain', 'StereoPanner', 'BiquadFilter', 'BufferSource', 'Oscillator', 'Convolver', 'DynamicsCompressor', 'WaveShaper'].map((k) => ['create' + k, () => new Node()])) };
(globalThis as any).setTimeout = () => 0; Object.assign(globalThis, { location: { search: '?voice=off' }, localStorage: { getItem: () => null, setItem: () => {} }, document: { hidden: false, addEventListener: () => {} }, AudioContext: class { constructor() { return ctx; } } });
const { Sound } = await import('../src/audio/audio.ts');

/** by ear, not from audio.ts: the words for a strike, what may be left of it when they begin, and the longest anybody waits */
const STRIKES = ['shoots', 'from_range', 'header_shot', 'volley_shot', 'diving_header_shot'], LEFT = 0.4, WAIT = 0.12;
/** a sentence: when he was given it, when it begins and ends, and how much of a blow was in the ear at both moments */
interface Word { kind: string; id: string; said: number; at: number; end: number; blow: number; left: number }
/** the real engine with a commentator who has all his recordings, and beside it the same one, by the same dice, without an engine */
class Booth {
  s = new Sound() as any; words: Word[] = []; lone: string[] = []; torn = 0; private plain: Commentator;
  constructor(l: Lang, seed: number) {
    const { s } = this, index = IDX[l]; s.ir = { sampleRate: 48000 }; s.prep = Promise.resolve(); s.attach(Object.fromEntries(Object.entries(SOUNDS).map(([k, q]) => [k, q.map((e) => ({ b: { duration: e.d }, a: e.a ?? 0, z: e.b ?? e.d, t: '' }))]))); void s.start(); s.startSong('none'); s.chantT = 1e9;
    s.tape = { index, has: () => true, ready: () => true, fetch: () => {}, take: ({ kind, i }: Line) => ({ duration: index[kind][i].d }) }; s.caller = new Commentator(index, null, dice(seed), s.tape); this.plain = new Commentator(index, null, dice(seed));
    s.onPlay = (k: string, i: number, at: number, d: number) => { if (k === 'cut') this.torn++; else if (k.startsWith('v_')) this.words.push({ kind: k.slice(2), id: k.slice(2) + i, said: clock, at, end: at + d, blow: s.room.loud(clock), left: s.room.loud(at) }); };
  }
  tell(...news: News[]) { this.s.say(...news); for (const n of news) this.plain.say(n); }
  match() { this.s.match(); this.plain.hush(); this.plain.match(); }
  /** the end of a picture: everybody has heard what happened in it */
  tick(S: Sim | null = null, party: -1 | 0 | 1 = 0) { this.s.update(DT, { S, party, hush: false, alone: 0 }, 1); const q = this.plain.step(DT); if (q) this.lone.push(q.kind + q.i); }
  frame(act?: () => void) { clock += DT; act?.(); this.tick(); }
  run(secs: number) { for (let i = 0; i < Math.round(secs * 60); i++) this.frame(); return this; }
  shoot(v: number, fit = 0.9, kind = 'shot') { this.frame(() => { this.tell({ as: 'shot', lines: ['shoots'], fit }); this.s.kick(0.8, false, 0, kind, v); }); return this; }
}
/** cut off, one into the other, or not the sentences he has without an engine */
const wrong = (b: Booth) => [...(b.torn ? [`${b.torn} kesik`] : []), ...b.words.slice(1).flatMap((w, i) => (w.at - b.words[i].end > BREATH - WAIT - 0.01 ? [] : [`${b.words[i].id} > ${w.id} ${f2(w.at - b.words[i].end)} s`])), ...(b.words.map((w) => w.id).join() === b.lone.join() ? [] : [`${b.words.length} söz, motorsuz ${b.lone.length}`])];

// ------------------------------------------------------------------ 1. the first syllable
head('1. ŞUTUN SÖZÜ VURUŞUN ALTINDAN ÇIKIYOR');
for (const l of LANG) {
  const L = [24, 30, 36, 42].map((v) => { const b = new Booth(l, v).run(1), was = b.s.crowd.gain.value; b.shoot(v); const w = b.words[0]; while (w && clock < w.at) b.frame(); return { v, w, room: b.s.crowd.gain.value / was }; });
  check(`${l}: söz başlarken vuruştan kalan en az 4 dB aşağıda, bekleme en çok ${WAIT} s`, L.every(({ w }) => w && dB(w.blow, w.left) > 4 && w.at - w.said <= WAIT + 1e-6), L.map(({ v, w }) => (w ? `${v} m/s: ${f2(w.at - w.said)} s, ${f2(w.blow)} > ${f2(w.left)}` : `${v} m/s: söz yok`)).join(', ')); check(`${l}: ilk hecede tribün çoktan geri çekilmiş`, L.every((x) => x.room < 0.8), L.map((x) => f2(x.room)).join(' '));
  const soft = new Booth(l, 5).run(1).shoot(12, 0.9, 'chip').words[0]; check(`${l}: hafif aşırtmada beklemeye gerek yok`, !!soft && soft.at === soft.said);
  const b = new Booth(l, 6), late = ['goal', 'goal_long', 'save', 'save_big', 'post', 'bar', 'near_miss', 'wide', 'pen_saved', 'penalty', 'red_card'].filter((kind) => { clock += 6; b.s.kick(1, false, 0, 'shot', 42); b.s.speak({ kind, i: 0 }); const w = b.words.at(-1)!; return w.kind !== kind || w.at !== w.said; }); check(`${l}: gol, kurtarış, direk, aut ve düdük sözü sert vuruşun üstünde bile beklemiyor`, !late.length, late.join(' '));
}

// ------------------------------------------------------------------ 2. the attack somebody heard
head('2. DUYULAN ATAK: POZİSYON, ŞUT, SONUÇ');
{
  const over = { shot: {}, open: () => false }, ENDS: News[] = [{ as: 'goal', lines: ['goal'], facts: ['scorer'], then: [{ as: 'more', lines: ['goal_finish'] }, { as: 'more', lines: ['go_ahead'] }] }, { as: 'save', lines: ['save'], about: over }, { as: 'post', lines: ['post'], about: over }, { as: 'miss', lines: ['near_miss'], about: over }], NAME: Partial<Record<As, string>> = { goal: 'gol', save: 'kurtarış', post: 'direk', miss: 'aut' };
  for (const l of LANG) for (const end of ENDS) {
    const off: string[] = [], lags: number[] = []; for (let seed = 1; seed <= 10; seed++) for (const flight of [0.1, 0.35, 0.6]) {
      const b = new Booth(l, seed * 97).run(0.5); b.frame(() => b.tell({ as: 'danger', lines: ['chance'] })); for (let i = 0; i < 300 && (!b.words.length || b.s.caller.talking); i++) b.frame();
      b.run(0.3).shoot(30).run(flight); let from = 0; b.frame(() => { from = clock; b.tell(end); }); b.run(9); const [a, s, e] = b.words, due = s && Math.max(RULES[end.as].wait, s.said + s.end - s.at + BREATH - from), lag = e ? e.said - from : Infinity; lags.push(lag);
      if (a?.kind !== 'chance' || s?.kind !== 'shoots' || e?.kind !== end.lines[0] || e.at !== e.said || lag > due + 2.5 * DT || (end.then ? b.words.length < 4 : b.words.length !== 3) || wrong(b).length) off.push(`${b.words.map((w) => `${w.id} ${f2(w.at - from)}`).join(', ')} ${wrong(b)}`);
    }
    check(`${l}: sonu ${NAME[end.as]}: bütün cümleler tam, sonucun sözü vaktinde`, !off.length, off.length ? some(off, 2) : `${lags.length} atak, sonuçtan ${f2(Math.min(...lags))} - ${f2(Math.max(...lags))} s sonra`);
  }
}

// ------------------------------------------------------------------ 3. the whistle
head('3. DÜDÜK');
{
  const { s } = new Booth('tr', 1), room = (f: () => void) => { clock += 5; f(); clock += 0.1; const low = s.give.gain.value; clock += 1.5; return [low, s.give.gain.value]; }, foul = room(() => s.whistle(1, true)), end = room(() => s.whistle(3)), goal = room(() => { s.roar(1.15); s.whistle(1); });
  check('tribün düdüğe yer açıyor, sonra tam geri geliyor', [foul, end].every(([low, back]) => dB(1, low) > 2 && dB(1, low) < 3 && back > 0.98), [foul, end].map(([low, back]) => `${f2(low)} > ${f2(back)}`).join(', ')); check('gol patlamasından bir şey almıyor', goal[0] > 0.98, f2(goal[0]));
}

// ------------------------------------------------------------------ 4. what the match is worth
head('4. TEPKİDE DAKİKA VE SKOR  (14 metreden, bir anda bağırılanın toplamı)');
{
  const WHAT = { direk: () => ({ e: 'post', hot: false }), aut: (S: Sim, t: Side) => ({ e: 'miss', by: S.ps[t * 11 + 9], close: true, pen: false }), kurtarış: (S: Sim, t: Side) => ({ e: 'save', gk: S.ps[(1 - t) * 11], caught: false, hot: false, by: S.ps[t * 11 + 9], kind: 'low' }), blok: (S: Sim, t: Side) => ({ e: 'block', p: S.ps[(1 - t) * 11 + 4], by: S.ps[t * 11 + 9], v: 20, hot: false }) } satisfies Record<string, (S: Sim, t: Side) => object>;
  const shout = (what: keyof typeof WHAT, side: Side, min: number, score: [number, number]) => {
    const S = new Sim({ half: 145, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8]), T = new Terrace(); S.phase = 'play'; S.set = null; S.events.length = 0; S.score = score; S.period = min > 45 ? 2 : 1; S.time = ((min > 45 ? min - 45 : min) / 45) * 145; S.shotFrom = 14; S.lastShot = { by: S.ps[side * 11 + 9], t: S.now }; T.match();
    T.hear(WHAT[what](S, side) as Ev, S); return hypot(...T.step(DT, { S, party: 0, hush: false, alone: 0 }).map((c) => c.g));
  };
  for (const side of [0, 1] as const) {
    const L = (Object.keys(WHAT) as (keyof typeof WHAT)[]).map((what) => ({ what, early: shout(what, side, 20, [0, 0]), late: shout(what, side, 89, [1, 1]), done: shout(what, side, 89, [5, 0]) })), name = side ? 'konuk' : 'ev sahibi'; for (const x of L) console.log(`     ${name}, ${x.what.padEnd(9)} 20' 0-0 ${f2(x.early)}   89' 1-1 ${f2(x.late)} (+${dB(x.late, x.early).toFixed(1)} dB)   89' 5-0 ${f2(x.done)} (${dB(x.done, x.early).toFixed(1)} dB)`);
    check(`${name}: son dakikada yakın skorda duyulur biçimde büyük, sonucu belli maçta küçük`, L.every((x) => dB(x.late, x.early) > 1.2 && dB(x.done, x.early) < -1.5)); check(`${name}: tavan yerinde, limitere yeni yük yok`, L.every((x) => x.late <= 0.9601), `en çok ${f2(Math.max(...L.map((x) => x.late)))}`);
  }
}

// ------------------------------------------------------------------ 5. whole matches
head(`5. ${GAMES} MAÇ, İKİ DİLDE`);
{
  /** the slow motion of app.ts */
  const blow = (e: Ev): [number, number, number] | null => (e.e === 'post' ? [0.07, 0.5, 0.4] : e.e === 'save' && e.by ? [e.hot ? 0.12 : 0.05, 0, 0] : e.e === 'kick' && e.hot ? [0.11, 0.42, 0.32] : e.e === 'goal' ? [0.13, 1.1, 0.3] : null);
  const B = LANG.map((l, i) => new Booth(l, 700 + i)), none = newInput(); let goals = 0;
  for (let m = 0; m < GAMES; m++) {
    const S = new Sim({ half: 110, difficulty: 0.76, seed: 88000 + m, human: false, draw: true, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]); let t = 0, stop = 0, slow = 0, want = 1, pace = 1, acc = 0; for (const b of B) b.match(); S.setPhase('kickoff');
    const party = () => (S.phase === 'goal' ? (S.lastGoal ? -1 : 1) : 0), wait = (secs: number) => { for (let i = 0; i < secs; i += DT) { clock += DT; t += DT; for (const b of B) b.tick(S, party()); } };
    while (t < 900 && S.phase !== 'full') {
      clock += DT; t += DT; if (stop > 0) { stop -= DT; pace = 0.03; } else { slow -= DT; pace += ((slow > 0 ? want : 1) - pace) * (1 - Math.exp(-DT * (slow > 0 ? 24 : 7))); }
      if ((acc += pace) >= 1) {      // as events() in app.ts does it: first everybody hears of it, then it sounds
        acc -= 1; S.step(DT, none); const E = S.events.splice(0), q = S.ball, v = hypot(q.vx, q.vy, q.vz); for (const e of E) { const news = eventCalls(e, S), k = blow(e); for (const b of B) { b.tell(...news); b.s.hear(e, S); } if (k) [stop, slow, want] = k; if (e.e === 'goal') goals++; }
        for (const e of E) for (const { s } of B) if (e.e === 'kick') s.kick(0.5, e.hot, 0, e.kind, e.v, e.p.kick); else if (e.e === 'save') s.glove(e.hot, 0, e.kind, e.caught, v); else if (e.e === 'post') s.post(0, v); else if (e.e === 'net') s.net(0, v); else if (e.e === 'bounce') s.bounce(e.v, 0); else if (e.e === 'whistle') s.whistle(e.n, e.n === 1 && S.phase !== 'goal'); else if (e.e === 'goal') { if (e.team) s.silence(); else s.roar(1.15); }
      }
      for (const b of B) b.tick(S, party()); if (S.phase === 'goal' && S.phaseT > 1) { wait(12); S.afterGoal((1 - S.lastGoal) as Side); } if (S.phase === 'half') { wait(5); S.nextHalf(); }
    }
    wait(12);
  }
  LANG.forEach((l, i) => {
    const b = B[i], shots = b.words.filter((w) => STRIKES.includes(w.kind)), rest = b.words.filter((w) => !STRIKES.includes(w.kind)), off = wrong(b); check(`${l}: hiçbir cümle kesilmiyor, binmiyor, eksilmiyor`, !off.length && b.words.length > GAMES * 10, off.length ? some(off) : `${b.words.length} söz, ${goals} gol`); check(`${l}: şuttan başka hiçbir söz beklemiyor`, rest.every((w) => w.at === w.said), `${rest.length} söz`);
    check(`${l}: her şut sözü vuruş sönünce başlıyor`, shots.length > 3 && shots.every((w) => w.at - w.said <= WAIT + 1e-6 && (w.left <= LEFT + 1e-6 || w.at - w.said > WAIT - 1e-6)), `${shots.length} şut sözü, ortalama ${f2(mean(shots.map((w) => w.at - w.said)))} s bekliyor, kalan vuruş ${f2(mean(shots.map((w) => w.blow)))} > ${f2(mean(shots.map((w) => w.left)))}`);
  });
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
