// node tools/flowcall.ts [tr|en] - does he see good passing in midfield? Three or four quick passes in a row get one word when nothing else is going on: a true one, once for each move, and it costs no attack, no shot, no save and no goal its own word
// 1. moves put up by hand, both teams, both ways  2. whole matches, each heard twice: with this word and without it
import { readFileSync } from 'node:fs';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev, type Pl } from '../src/game/types.ts';
import { BREATH, Commentator, RULES, eventCalls, type Index, type News } from '../src/audio/commentator.ts';

type Lang = 'tr' | 'en'; const FILE: Record<Lang, string> = { tr: 'voice', en: 'voice-en' }, ALL: Lang[] = ['tr', 'en'], LANG = ALL.filter((l) => !process.argv[2] || l === process.argv[2]); if (!LANG.length) throw new Error(`dil yok: ${process.argv[2]}`);
const IDX = Object.fromEntries(LANG.map((l) => [l, JSON.parse(readFileSync(new URL(`../public/assets/${FILE[l]}.json`, import.meta.url), 'utf8'))])) as Record<Lang, Index>;
const DT = 1 / 60, T0 = Date.now(), SIDES = ['red', 'white'] as const, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[], n = 4) => (l.length ? `${l.length}: ${l.slice(0, n).join(' | ')}` : ''), per = (n: number, of: number) => (n / Math.max(1, of)).toFixed(2);
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

// ---------------------------------------------------------------- by ear: it knows nothing of lines.ts and story.ts
/** what may be said of three or four passes. Everything else about passing is for a side that has kept the ball for long */
const FLOW: Record<Lang, string[]> = { tr: ['Güzel pas trafiği.', 'Paslaşarak ilerliyorlar.', 'Paslar yerini buluyor.', 'Takım oyunu dediğin bu.'], en: ['Lovely passing.', 'Moving it around well.', 'They’re moving it nicely.', 'Proper team football, this.'] }, ADVANCE = 'Paslaşarak ilerliyorlar.', THIRD = 17.5;
const line = (k: string) => (k.startsWith('team_') ? k.slice(0, k.lastIndexOf('_')) : k), power = (n: News) => RULES[n.as].p;
/** the word this is all about */
const isFlow = (n: News) => n.as === 'talk' && n.lines.join() === 'passing' && !n.facts?.includes('kept');

interface Said { t: number; e: number; kind: string; text: string; news: News | null }
interface Asked { n: News; t: number; ok: boolean; /** when he said it */ at: number }
/** one commentator with a clock. deaf = he never hears of the new word */
class Ear {
  l: Lang; t = 0; said: Said[] = []; asked: Asked[] = []; torn = 0; private spk: Commentator; private deaf: boolean;
  constructor(l: Lang, seed: number, memory: string | null = null, deaf = false) { this.l = l; this.deaf = deaf; this.spk = new Commentator(IDX[l], memory, dice(seed)); this.spk.sides = SIDES; }
  get memory() { return this.spk.memory; } get kinds() { return this.said.map((s) => line(s.kind)); } get words() { return this.said.map((s) => s.text).join(' ') || 'sessiz'; }
  hear(news: readonly News[]) { for (const n of news) if (!this.deaf || !isFlow(n)) this.asked.push({ n, t: this.t, ok: this.spk.say(n), at: Infinity }); }
  tick(): Said | null {
    this.t += DT; const q = this.spk.step(DT); if (!q) return null; const { d, t: text } = IDX[this.l][q.kind][q.i], last = this.said.at(-1), a = this.asked.findLast((x) => x.ok && x.at === Infinity && (x.n.lines as readonly string[]).includes(line(q.kind)));
    if (a) a.at = this.t; if (last && this.t < last.e + BREATH - 0.02) this.torn++; const s = { t: this.t, e: this.t + d, kind: q.kind, text, news: a?.n ?? null }; this.said.push(s); return s;
  }
}

// ---------------------------------------------------------------- 1. put up by hand
/** A match that stands still, with the ball where the test wants it. x = metres from the middle towards the goal the side on the ball attacks. home = how many of the others are back in their own third */
class Pitch {
  S = new Sim({ half: 145, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]); ears: Ear[]; t: Side; d: number; /** when the last pass came */ at = 0; private n = 0;
  constructor(t: Side, turned: boolean, o: { home?: number; now?: number } = {}) {
    const S = this.S; this.t = t; S.dir = turned ? [-1, 1] : [1, -1]; this.d = S.dir[t]; S.period = 1; S.time = 60; S.now = o.now ?? 100; S.phase = 'play'; S.phaseT = 5; S.set = null;
    for (const p of S.ps) { S.resetPl(p); p.x = p.idx ? (p.team === t ? -20 : p.idx <= (o.home ?? 4) ? 30 : 5) * this.d : -S.dir[p.team] * (F.HX - 1); p.z = p.idx ? p.idx * 5 - 28 : 0; } S.events.length = 0; this.ears = LANG.flatMap((l) => Array.from({ length: 10 }, (_, i) => new Ear(l, i * 37 + 5)));
  }
  man(idx: number, foe = false) { return this.S.ps[(foe ? 1 - this.t : this.t) * 11 + idx]; }
  tell(e: object) { const news = eventCalls(e as Ev, this.S); for (const q of this.ears) q.hear(news); return this; }
  wait(s: number) { for (let i = 0; i < s - 1e-9; i += DT) { this.S.now += DT; this.S.phaseT += DT; for (const q of this.ears) q.tick(); } return this; }
  give(p: Pl, x: number) { p.x = x * this.d; Object.assign(this.S.ball, { x: p.x, y: F.BALL, z: p.z, vx: 0, vy: 0, vz: 0, owner: p, last: p, lastTeam: p.team, target: null, shot: null }); return p; }
  /** he keeps it, and touches it as soon after he has got it as in a match */
  hold(s: number) { this.wait(0.13); const p = this.S.ball.owner; if (p) this.tell({ e: 'touch', p, v: 4 }); return this.wait(s - 0.13); }
  start(x: number) { return this.tell({ e: 'trap', p: this.give(this.man(4), x) }); }
  /** `every` seconds after the last one the next pass finds its man. cut = one of the others gets a foot to it on its way */
  pass(x: number, every = 2.2, cut = false) {
    const { S } = this, b = S.ball, p = b.owner!; this.hold(every - 0.7); b.owner = null; this.tell({ e: 'kick', kind: 'pass', p, power: 0.3, hot: false, v: 14 }).wait(0.35); if (cut) { b.last = this.man(5, true); b.lastTeam = b.last.team; this.tell({ e: 'touch', p: b.last, v: 8 }); }
    this.wait(0.35); const q = this.give(this.man(this.n++ % 2 ? 8 : 6), x), n = ++S.chain[this.t]; this.at = this.ears[0].t; this.tell({ e: 'trap', p: q }); return n > 1 ? this.tell({ e: 'chain', p: q, n }) : this;
  }
  /** three quick ones out of their own third. The first two come too deep for a word about the score, the third where there would be one */
  move() { return this.start(-30).pass(-28).pass(-27).pass(-8); }
}
const count = (q: Ear) => q.kinds.filter((k) => k === 'passing').length, silent = (q: Ear) => !count(q), praised = (q: Ear) => q.said.filter((s) => s.kind === 'passing' && FLOW[q.l].includes(s.text)).length === 1 && count(q) === 1;
const CASES: [string, (t: Side, turned: boolean) => Pitch, (q: Ear, P: Pitch) => boolean][] = [
  ['üç tempolu pas: skor değil pas dizisi, hemen ve bir kez', (t, u) => new Pitch(t, u).move().hold(3), (q, P) => praised(q) && q.kinds[0] === 'passing' && q.said[0].t - P.at < 0.2],
  ['dördüncü pas aynı diziyi yeniden övmüyor', (t, u) => new Pitch(t, u).move().pass(-6).hold(3), praised],
  ['kırk saniye süren dizi de bir kez övülüyor', (t, u) => { const P = new Pitch(t, u).move(); for (let i = 0; i < 10; i++) P.pass(i % 2 ? -6 : -10, 4); return P.hold(3); }, praised],
  ['arkasından gelen atak hemen anılıyor', (t, u) => new Pitch(t, u).move().pass(20).hold(3), (q, P) => q.kinds.slice(0, 2).join() === 'passing,team_attack' && q.said[1].t - P.at < 0.15 && q.said[1].kind.endsWith(SIDES[P.t])],
  ['iki pas yetmiyor', (t, u) => new Pitch(t, u).start(-30).pass(-28).pass(-8).hold(3), silent],
  ['temposuz üç pas: skor sözü yerinde duruyor', (t, u) => new Pitch(t, u).start(-30).pass(-28, 5).pass(-27, 5).pass(-8, 5).hold(3), (q) => silent(q) && q.kinds.includes('goalless')],
  ['araya rakip ayağı girince dizi baştan başlıyor', (t, u) => new Pitch(t, u).start(-30).pass(-28).pass(-27).pass(-8, 2.2, true).hold(3), silent],
  ['kontra hızıyla gidiyorlar: pas övgüsü yok', (t, u) => new Pitch(t, u).start(-30).pass(-20, 1).pass(-10, 1).pass(0, 1).hold(3), silent],
  ['topu alanın dibinde rakip var: susuyor', (t, u) => { const P = new Pitch(t, u), q = P.man(6, true); q.x = -7 * P.d; return P.move().hold(3); }, silent],
  ['savunma yerinde değil: tehlike kokuyor, susuyor', (t, u) => new Pitch(t, u, { home: 2 }).move().hold(3), silent],
  ['son bölgenin eşiğinde susuyor: atağın sözü önce', (t, u) => new Pitch(t, u, { now: 20 }).start(4).pass(6).pass(8).pass(12).hold(3), silent],
  ['kendi üçte birinde susuyor', (t, u) => new Pitch(t, u).start(-34).pass(-32).pass(-30).pass(-28).hold(3), silent],
  ['ağzını açmadan top kaybedildi', (t, u) => { const P = new Pitch(t, u).move().wait(0.05); P.give(P.man(5, true), -8); return P.wait(3); }, silent],
  ['ağzını açmadan oyun durdu', (t, u) => { const P = new Pitch(t, u).move().wait(0.05); P.S.phase = 'dead'; return P.wait(3); }, silent],
  ['o anda kaleciyle baş başa kalan: yalnız pozisyon, vaktinde', (t, u) => { const P = new Pitch(t, u).move().wait(0.1), p = P.man(9); for (const q of P.S.ps) if (q.idx && q.team !== t) q.x = -20 * P.d; p.z = 2; return P.tell({ e: 'trap', p: P.give(p, 30) }).wait(3); }, (q, P) => silent(q) && ['one_on_one', 'chance'].includes(q.kinds[0]) && q.said[0].t - P.at < 0.2],
  ['beş sabırlı pas: eskisi gibi', (t, u) => new Pitch(t, u).start(-34).pass(-32, 5).pass(-30, 5).pass(-29, 5).pass(-28, 5).pass(-27, 5).hold(3), (q) => count(q) === 1],
];
for (const [name, act, ok] of CASES) { const wrong = ([0, 1] as const).flatMap((t) => [false, true].flatMap((u) => { const P = act(t, u); return P.ears.filter((q) => q.torn || !ok(q, P)).map((q) => `${q.l}, takım ${t}${u ? ', ters yön' : ''}: ${q.said.map((s) => `${(s.t - P.at).toFixed(2)} ${s.text}`).join(' ') || 'sessiz'}`); })); check(name, !wrong.length, some(wrong)); }

// ---------------------------------------------------------------- 2. whole matches, the same ones as in sequence.ts, with the slow motion of app.ts
const blow = (e: Ev): [number, number, number] | null => (e.e === 'post' ? [0.07, 0.5, 0.4] : e.e === 'save' && e.by ? [e.hot ? 0.12 : 0.05, 0, 0] : e.e === 'kick' && e.hot ? [0.11, 0.42, 0.32] : e.e === 'goal' ? [0.13, 1.1, 0.3] : null);
/** seconds behind his sentence for which news of an attack may still be shut out by it */
const AFTER = RULES.build.gap;
const GAMES = 40, VOICES = 3, memory: Record<string, string> = {}, book = Object.fromEntries(LANG.map((l) => [l, { asked: 0, taken: 0, said: 0, most: 0, words: [0, 0], pulse: [0, 0], lies: [] as string[], twice: [] as string[], later: [] as string[], big: [] as string[], small: [] as string[], sample: [] as string[], torn: 0 }]));
for (let m = 0; m < GAMES; m++) {
  const seed = 640000 + m, S = new Sim({ half: 145, difficulty: 0.76, seed, human: false, draw: true, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), none = newInput(); let t = 0, stop = 0, slow = 0, want = 1, pace = 1, acc = 0;
  const E = LANG.flatMap((l, i) => Array.from({ length: VOICES }, (_, v) => { const ear = (deaf: boolean) => new Ear(l, seed * 3 + v * 131 + i, memory[l + v] ?? null, deaf); return { l, id: l + v, a: ear(false), b: ear(true), /** the moves he has praised, and with a word of their own */ told: new Map<number, boolean>() }; }));
  /** The move as the test sees it, by who has the ball: passes since one of the others has last touched it, and since when. no = which one it is. home = where they have won it */
  let side = -1, passes = 0, giver = -1, since = 0, no = 0; const home = { team: -1, x: 0 };
  const fresh = (team: number, id: number) => { side = team; passes = 0; giver = id; since = S.now; no++; }, wins = (team: number) => { if (home.team !== team) { home.team = team; home.x = S.ball.x * S.dir[team as Side]; } };
  const look = () => { const b = S.ball, o = b.owner; if (S.phase === 'play' && b.lastTeam !== side) fresh(b.lastTeam, o?.id ?? -1); if (!o) return; wins(o.team); if (o.id !== giver) { if (giver >= 0) passes++; giver = o.id; } };
  const tick = () => {
    t += DT; for (const q of E) {
      q.b.tick(); const s = q.a.tick(); if (s?.kind !== 'passing') continue; const B = book[q.l], b = S.ball, own = !!s.news && isFlow(s.news), x = side < 0 ? 0 : b.x * S.dir[side as Side], where = `${s.text} (tohum ${seed}, ${t.toFixed(1)} s, ${passes} pas ${(S.now - since).toFixed(1)} s'de, ${x.toFixed(0)} m)`;
      if (q.told.has(no) && (own || q.told.get(no))) (s.news?.as === 'build' ? B.later : B.twice).push(where); q.told.set(no, own || !!q.told.get(no)); if (!own) continue;
      const back = S.ps.filter((p) => p.team !== side && p.idx && !p.off && p.x * S.dir[side as Side] > THIRD).length; B.said++; if (B.sample.length < 6) B.sample.push(where);
      if (S.phase !== 'play' || passes < 3 || (b.owner?.team ?? b.lastTeam) !== side || b.shot || Math.abs(x) > THIRD || back < 3 || !FLOW[q.l].includes(s.text) || (s.text === ADVANCE && x <= home.x)) B.lies.push(where);
    }
  }, wait = (s: number) => { for (let i = 0; i < s; i += DT) tick(); };
  S.setPhase('kickoff'); while (t < 1500 && S.phase !== 'full') {
    if (stop > 0) { stop -= DT; pace = 0.03; } else { slow -= DT; pace += ((slow > 0 ? want : 1) - pace) * (1 - Math.exp(-DT * (slow > 0 ? 24 : 7))); }
    for (acc += pace; acc >= 1; acc--) {
      S.step(DT, none); look(); for (const e of S.events.splice(0)) { const news = eventCalls(e, S), b = blow(e); if (e.e === 'phase') side = home.team = giver = -1; if (e.e === 'kick') { if (e.p.team !== side) fresh(e.p.team, e.p.id); wins(e.p.team); giver = e.p.id; } for (const q of E) { q.a.hear(news); q.b.hear(news); } if (b) [stop, slow, want] = b; }
    }
    tick(); if (S.phase === 'goal' && S.phaseT > 1) { wait(12); S.afterGoal((1 - S.lastGoal) as Side); } if (S.phase === 'half') { wait(5); S.nextHalf(); }
  }
  wait(6); for (const q of E) {
    const B = book[q.l], mine = q.a.asked.filter((x) => isFlow(x.n)), rest = q.a.asked.filter((x) => !isFlow(x.n)), flows = q.a.said.filter((s) => s.news && isFlow(s.news)); memory[q.id] = q.a.memory; B.asked += mine.length; B.taken += mine.filter((x) => x.ok).length; B.most = Math.max(B.most, flows.length); B.torn += q.a.torn;
    for (const [i, r] of [q.a, q.b].entries()) { B.words[i] += r.said.length; B.pulse[i] += r.kinds.filter((k) => ['goalless', 'level', 'team_lead'].includes(k)).length; }
    // the one who has not heard of it tells the same news: whatever he has said, and said earlier, is what the word has cost. The clock and the whistle wait for their turn behind any sentence
    for (const f of flows) for (const [i, x] of rest.entries()) if (x.t > f.t - RULES.talk.wait && x.t < f.e + AFTER && power(x.n) >= 1 && !RULES[x.n.as].patient && q.b.asked[i].at < x.at - 0.05) (power(x.n) >= 2 ? B.big : B.small).push(`${x.n.as} ${x.n.lines[0]} (tohum ${seed}, ${x.t.toFixed(1)} s, "${f.text}" ${f.t.toFixed(1)} s, ${x.at === Infinity ? 'söylenmedi' : `${(x.at - q.b.asked[i].at).toFixed(2)} s geç`})`);
  }
}
for (const l of LANG) {
  const B = book[l], n = GAMES * VOICES, c = (name: string, ok: boolean, got: unknown = '') => check(`${l}: ${name}`, ok, got);
  c(`${GAMES} maç, ${VOICES} spiker: söylenirken doğru, topun sahibi hâlâ onlar`, !B.lies.length && !B.torn, some(B.lies)); c('var ama nadir: maç başına ikiden az', B.said > 0 && B.said / n < 2, `maç başına ${per(B.said, n)}, bir maçta en çok ${B.most}; haber ${per(B.asked, n)}, kabul ${per(B.taken, n)}`);
  c('aynı dizi iki kez övülmüyor', !B.twice.length, some(B.twice)); c('hiçbir fırsat, şut, kurtarış, direk, aut ya da gol sözü kaybolmuyor, gecikmiyor', !B.big.length, some(B.big)); c('atak sözleri de yerinde: en çok yirmi övgüde bir', B.small.length <= B.said * 0.05, `${B.said} övgüde ${some(B.small) || 0}`);
  console.log(`    ${l}: maç başına söz ${per(B.words[1], n)} -> ${per(B.words[0], n)}, skor sözü ${per(B.pulse[1], n)} -> ${per(B.pulse[0], n)}; son bölgeye girerken yeniden anılan dizi ${some(B.later) || 0}`); for (const s of B.sample) console.log(`      ${s}`);
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
