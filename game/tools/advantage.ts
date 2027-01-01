// node tools/advantage.ts [tr|en] - a ball won by a foul is no good tackle. The referee waits for the advantage, so nothing but the foul tells the two apart: whoever takes the man and in the same lunge the ball gets no praise, and a fair tackle loses none
// 1. the moments one by one, with the real referee: the one that was heard (chance, foul, advantage, the same slide wins the ball, back to the free kick) and its neighbours, fair and foul
// 2. real slides at two attackers next to each other: whatever comes of them is judged by the test's own eyes
// 3. whole matches: the computer alone, one person, two against each other
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import { read } from '../src/game/ai.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import type { Contact } from '../src/game/rules.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input, type Pl } from '../src/game/types.ts';
import { BREATH, Commentator, eventCalls, type Index } from '../src/audio/commentator.ts';
import { CLAIMS } from '../src/audio/lines.ts';

type Lang = 'tr' | 'en'; const FILE: Record<Lang, string> = { tr: 'voice', en: 'voice-en' }, ALL: Lang[] = ['tr', 'en'], LANG = ALL.filter((l) => !process.argv[2] || l === process.argv[2]); if (!LANG.length) throw new Error(`dil yok: ${process.argv[2]}`);
const IDX = Object.fromEntries(LANG.map((l) => [l, JSON.parse(readFileSync(new URL(`../public/assets/${FILE[l]}.json`, import.meta.url), 'utf8'))])) as Record<Lang, Index>;
const DT = 1 / 60, T0 = Date.now(), hyp = Math.hypot, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[]) => (l.length ? `${l.length}: ${l.slice(0, 5).join(' | ')}` : '');
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };
/** who sits there, null = the computer plays against itself */
const MODES: Record<string, Side[] | null> = { 'kimse yok': null, 'tek kişi': [0], karşılıklı: [0, 1] };
/** every line a won ball is told with, and what is told when somebody has only the keeper in front of him */
const TACKLE = ['tackle_big', 'great_tackle', 'tackle', 'slide'], ALONE = ['one_on_one', 'chance'];

interface Said { t: number; e: number; kind: string; text: string }
/** one commentator with a clock */
class Ear {
  l: Lang; spk: Commentator; t = 0; said: Said[] = []; torn = 0;
  constructor(l: Lang, seed: number) { this.l = l; this.spk = new Commentator(IDX[l], null, dice(seed)); }
  tick() { this.t += DT; const q = this.spk.step(DT); if (!q) return null; const { d, t: text } = IDX[this.l][q.kind][q.i], last = this.said.at(-1); if (last && this.t < last.e + BREATH - 0.02) this.torn++; const s = { t: this.t, e: this.t + d, kind: q.kind, text }; this.said.push(s); return s; }
}

// ---------------------------------------------------------------- 1. one by one
/** An attack 18 m in front of the goal, outside the area. Nobody moves unless he is told to, but the clock runs and the referee is the real one: he decides what a contact is and when he goes back to it */
class Scene {
  S: Sim; on: Pl; mate: Pl; by: Pl; other: Pl; private d: number;
  constructor(team: Side, seats: Side[] | null, seed: number) {
    const S = (this.S = new Sim({ half: 145, difficulty: 0.76, seed, human: !!seats, seats: seats ?? undefined }, [0.8, 0.8])), d = (this.d = S.dir[team]), man = (t: number, i: number) => S.ps[t * 11 + i]; S.period = 1; S.time = 60; S.phase = 'play'; S.phaseT = 5; S.set = null;
    [this.on, this.mate, this.by, this.other] = [man(team, 10), man(team, 9), man(1 - team, 2), man(1 - team, 4)]; for (const p of S.ps) if (p.idx) { p.x = -12 * d; p.z = p.idx * 4 - 22; } else p.x = -S.dir[p.team] * (F.HX - 0.6);
    Object.assign(this.on, { x: 32.3 * d, z: 3 }); Object.assign(this.mate, { x: 32.8 * d, z: 4.2 }); Object.assign(this.by, { x: 31.8 * d, z: 3.6 }); Object.assign(this.other, { x: 31.6 * d, z: 5.4 }); this.give(this.on); S.events.length = 0;
  }
  private give(p: Pl) { Object.assign(this.S.ball, { x: p.x, y: F.BALL, z: p.z, vx: 0, vy: 0, vz: 0, owner: p, last: p, lastTeam: p.team, target: null, shot: null }); }
  /** he has it at his feet, x m towards the goal */
  has(p: Pl, x = p.x * this.d) { p.x = x * this.d; this.give(p); this.S.events.push({ e: 'trap', p }); }
  lunge(p: Pl, how: 'slide' | 'charge' = 'slide') { this.S.setState(p, how, how === 'slide' ? 'slide' : 'poke'); }
  up(p: Pl) { this.S.setState(p, 'move', ''); }
  /** he goes through the man while the ball is with the other one */
  trip(c: Partial<Contact> = {}) { this.give(this.mate); this.S.rules.contact(this.by, this.on, { ball: false, speed: 7, behind: false, late: true, slide: true, ...c }); }
  /** he takes the ball off him and it runs loose */
  win(p: Pl) { Object.assign(this.S.ball, { owner: null, last: p, lastTeam: p.team }); this.S.events.push({ e: 'steal', p }); }
  tick() { const S = this.S; S.now += DT; S.phaseT += DT; for (const p of [this.by, this.other]) p.t += DT; S.rules.step(DT); return S.events.splice(0); }
}
interface Moment { name: string; steps: [number, (s: Scene) => void][]; /** has the referee seen it as it is meant? */ is: (seen: Set<string>) => boolean; want: string[]; never: string[]; /** seconds after the whistle within which the free kick has to be told */ back?: number }
const on = (e: Set<string>) => e.has('advantage'), back = (e: Set<string>) => on(e) && e.has('advback'), fair = (e: Set<string>) => !e.has('foul'), T = 1 / 30;
const MOMENTS: Moment[] = [
  { name: 'duyulan maç: fırsat, faul, avantaj, aynı kaymada top, geriye serbest vuruş', steps: [[0, (s) => s.has(s.on)], [2.5, (s) => s.lunge(s.by)], [2.6, (s) => s.trip()], [2.76, (s) => s.win(s.by)], [3.6, (s) => s.has(s.other)]], is: back, want: ['free_kick_danger'], never: TACKLE, back: 0.45 },
  { name: 'aynısı ayakta, arkadan', steps: [[0, (s) => s.lunge(s.by, 'charge')], [0.1, (s) => s.trip({ slide: false, behind: true })], [0.2, (s) => s.win(s.by)], [1, (s) => s.has(s.other)]], is: back, want: ['free_kick_danger'], never: TACKLE, back: 0.45 },
  { name: 'faul ve top aynı anda', steps: [[0, (s) => s.lunge(s.by)], [0.1, (s) => { s.trip(); s.win(s.by); }], [1, (s) => s.has(s.other)]], is: back, want: ['free_kick_danger'], never: TACKLE, back: 0.45 },
  { name: 'önce top, aynı kaymada arkadan adam', steps: [[0, (s) => s.lunge(s.by)], [0.1, (s) => s.win(s.by)], [0.18, (s) => s.trip({ ball: true, behind: true, late: false, speed: 9 })], [1, (s) => s.has(s.other)]], is: back, want: ['free_kick_danger'], never: TACKLE, back: 0.45 },
  { name: 'haksız kaptı, arkadaşı geri aldı, kaleciyle baş başa: yeni atak anlatılıyor', steps: [[0, (s) => s.lunge(s.by)], [0.1, (s) => s.trip()], [0.24, (s) => s.win(s.by)], [0.5, (s) => s.has(s.mate, 35)]], is: (e) => on(e) && !e.has('advback'), want: ALONE, never: TACKLE },
  { name: 'temiz kayma', steps: [[0, (s) => s.lunge(s.by)], [0.1, (s) => s.win(s.by)]], is: fair, want: TACKLE, never: [] },
  { name: 'temiz kayma, topu da aldı', steps: [[0, (s) => s.lunge(s.by)], [0.1, (s) => s.win(s.by)], [0.1 + T, (s) => s.has(s.by)]], is: fair, want: TACKLE, never: [] },
  { name: 'temiz kayma, adama da değdi, hakem devam dedi', steps: [[0, (s) => s.lunge(s.by)], [0.1, (s) => { s.win(s.by); s.S.rules.contact(s.by, s.on, { ball: true, speed: 7, behind: false, late: false, slide: true }); }]], is: (e) => fair(e) && e.has('playon'), want: TACKLE, never: [] },
  { name: 'temiz kayma, top bir an sonra yine rakipte', steps: [[0, (s) => s.lunge(s.by)], [0.1, (s) => s.win(s.by)], [0.6, (s) => s.has(s.mate)]], is: fair, want: TACKLE, never: [] },
  { name: 'avantaj sürerken başka biri temiz kaydı', steps: [[0, (s) => s.lunge(s.by)], [0.1, (s) => s.trip()], [0.5, (s) => s.lunge(s.other)], [0.6, (s) => s.win(s.other)]], is: on, want: TACKLE, never: [] },
  { name: 'faul yapan kalktı, sonra temiz kaydı', steps: [[0, (s) => s.lunge(s.by)], [0.1, (s) => s.trip()], [0.9, (s) => s.up(s.by)], [1.3, (s) => s.lunge(s.by)], [1.4, (s) => s.win(s.by)]], is: on, want: TACKLE, never: [] },
];
for (const l of LANG) for (const m of MOMENTS) {
  const wrong: string[] = []; let n = 0, tries = 0; for (const [mode, seats] of Object.entries(MODES)) for (const team of [0, 1] as const) for (let v = 0; v < 12 && tries < 2000; ) {
    const s = new Scene(team, seats, ++tries), ear = new Ear(l, tries * 31), seen = new Set<string>(); let i = 0, whistle = Infinity; while (ear.t < 5.5) { while (i < m.steps.length && m.steps[i][0] <= ear.t + 1e-9) m.steps[i++][1](s); for (const e of s.tick()) { seen.add(e.e); if (e.e === 'advback') whistle = ear.t; for (const x of eventCalls(e, s.S)) ear.spk.say(x); } ear.tick(); }
    if (!m.is(seen)) continue; /* the referee saw it otherwise */ v++; n++; const kick = ear.said.find((x) => x.kind === 'free_kick_danger'), told = ear.said.some((x) => m.want.includes(x.kind)), late = m.back !== undefined && (!kick || kick.t - whistle > m.back); if (!told || late || ear.torn || ear.said.some((x) => m.never.includes(x.kind))) wrong.push(`${mode}, takım ${team}: ${ear.said.map((x) => `${x.t.toFixed(2)} ${x.text}`).join(' ') || 'sessiz'}`);
  }
  check(`${l}: ${m.name}`, n === 72 && !wrong.length, wrong.length ? some(wrong) : `${n} deneme`);
}

// ---------------------------------------------------------------- the test's own eyes
/** A ball won in a duel. foul = when he fouled somebody in the same lunge, before it or after it, Infinity = he did not; back = the referee went back to it; deep = within 19 m of his own goal; live = the match went on; big = it was news and no small talk. The rest is by language: has the commentator taken it on, what did he say and when, and had the others the ball back by then */
interface Won { t: number; p: Pl; foul: number; back: boolean; deep: boolean; live: boolean; big: boolean; took: boolean[]; said: { t: number; text: string; lost: boolean }[] }
/** Follows the lunges of a match from the outside, from the men and the events alone, and what every commentator makes of the balls that are won in them. It knows nothing of story.ts */
class Eyes {
  all: Won[] = []; /** how long every man has been in what he does, and for this lunge: when he fouled, what he won */ private at = new Map<Pl, number>(); private guilty = new Map<Pl, number>(); private won = new Map<Pl, Won>(); private S: Sim; private ears: Ear[];
  constructor(S: Sim, ears: Ear[]) { this.S = S; this.ears = ears; }
  /** right after every step of the match */
  step() {
    const S = this.S, b = S.ball, ev = S.events.splice(0); for (const p of S.ps) { if ((p.state !== 'slide' && p.state !== 'charge') || p.t < (this.at.get(p) ?? 0)) { this.guilty.delete(p); this.won.delete(p); } this.at.set(p, p.t); }
    for (const e of ev) if (e.e === 'foul') { this.guilty.set(e.by, S.now); const w = this.won.get(e.by); if (w) w.foul = S.now; } else if (e.e === 'advback') for (const w of this.all) if (w.foul < Infinity && S.now - w.t < 3) w.back = true;
    for (const e of ev) {
      const news = eventCalls(e, S), took = this.ears.map((q) => news.map((n) => q.spk.say(n)).some(Boolean)); if (e.e !== 'steal') continue;
      const w: Won = { t: S.now, p: e.p, foul: this.guilty.get(e.p) ?? Infinity, back: false, deep: hyp(S.goalX(1 - e.p.team) - b.x, b.z) < 19, live: S.phase === 'play', big: news.some((n) => n.as === 'stop'), took, said: [] }; this.all.push(w); this.won.set(e.p, w);
    }
    for (const [k, q] of this.ears.entries()) { const x = q.tick(), w = x && TACKLE.includes(x.kind) ? this.all.findLast((w) => w.took[k] && !w.said[k] && S.now - w.t < 4) : null; if (w) w.said[k] = { t: S.now, text: x!.text, lost: !!b.owner && b.owner.team !== w.p.team }; }
  }
}
/** the same questions to every pile of won balls: no word of praise once it is a foul, and none missing for the others. He never breaks off, so a man who is only hit when the word is out already does not count */
const judge = (name: string, all: Won[], fouls: number, least: number) => {
  const dirty = all.filter((w) => w.foul < Infinity && w.live), clean = all.filter((w) => w.foul === Infinity), near = clean.filter((w) => w.deep && w.live), dumb = near.filter((w) => !w.big); check(`${name}: önemli yerde temiz kapılan her top haber`, near.length >= least && !dumb.length, `${near.length} kez, ${dumb.length} eksik`);
  LANG.forEach((l, k) => {
    const words = dirty.filter((w) => w.said[k]), praised = words.filter((w) => w.said[k].t >= w.foul), big = clean.filter((w) => w.big && w.took[k]), told = big.filter((w) => w.said[k]), lost = told.filter((w) => w.said[k].lost), lies = lost.filter((w) => (CLAIMS.won as string[]).includes(w.said[k].text));
    check(`${l}, ${name}: faulle kapılan top övülmüyor`, dirty.length >= fouls && !praised.length, praised.length ? some(praised.map((w) => w.said[k].text)) : `${dirty.length} kez, ${dirty.filter((w) => w.back).length} kez geri dönüldü, ${words.length} kez adama söz başladıktan sonra değdi`);
    check(`${l}, ${name}: üstlendiği temiz müdahaleyi söylüyor`, told.length >= big.length * 0.85, `${told.length}/${big.length}, ${lost.length} kez top o sırada yine rakipte; ayrıca orta sahada ${clean.filter((w) => !w.big && w.said[k]).length}`); check(`${l}, ${name}: “kaptı” dediğinde top yine rakibin ayağında değil`, !lies.length, some(lies.map((w) => w.said[k].text)));
  });
};

// ---------------------------------------------------------------- 2. real slides
/** the buttons of somebody who runs towards (x, z), and slides now if he is told to */
const keys = (x: number, z: number, slide = false): Input => { const I = newInput(), l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = true; I.slide.pressed = I.slide.down = slide; return I; };
{
  const all: Won[] = []; for (const [k, seats] of Object.values(MODES).entries()) for (let i = 0; i < 800; i++) {
    const S = new Sim({ half: 600, difficulty: 0.76, seed: 7000 + i, human: !!seats, seats: seats ?? undefined }, [0.8, 0.8]), R = new Rng(i * 13 + k), t = (i % 2) as Side, d = S.dir[t], [a, m] = [10, 9].map((n) => S.ps[t * 11 + n]), b = S.ps[(1 - t) * 11 + 2], eyes = new Eyes(S, LANG.map((l, j) => new Ear(l, i * 7 + j))); S.phase = 'play'; S.phaseT = 5; S.set = null; S.time = 100;
    const x = R.range(27, 32) * d, z = R.range(-6, 6), turn = R.range(0, Math.PI * 2), far = R.range(1.6, 3); for (const p of S.ps) [p.x, p.z] = S.anchor(p, x, z, p.team === t); Object.assign(a, { x, z, vx: 5 * d, face: (Math.PI / 2) * d }); Object.assign(m, { x: x + R.range(-0.5, 3) * d, z: z + R.range(1, 3) * R.pick([1, -1]), vx: 5 * d }); Object.assign(b, { x: x + Math.cos(turn) * far, z: z + Math.sin(turn) * far, vx: 4 * d, face: Math.atan2(-Math.cos(turn), -Math.sin(turn)) });
    S.putBall(x + 0.6 * d, z); S.gain(a); a.ownT = 1; S.sinceKick = 2; for (const c of S.people.all) c.man = c.team === t ? a : b; const played = !!S.who(b); if (!played) S.slide(b); S.events.length = 0; read(S);
    for (let n = 0; n < 200 && !(S.phase !== 'play' && S.phaseT > 1); n++) { S.step(DT, seats ? S.people.all.map((c) => (c.team === t ? keys(d, 0) : keys(S.ball.x - c.man.x, S.ball.z - c.man.z, !n))) : newInput()); eyes.step(); } all.push(...eyes.all);
  }
  judge('gerçek kaymalar', all, 30, 30);
}

// ---------------------------------------------------------------- 3. whole matches
/** somebody who goes for the ball, slides in more often than is good for him and shoots when he is near */
const hand = (seed: number) => {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 30; return (S: Sim, p: Pl, team: Side) => {
    const b = S.ball, own = b.owner === p, set = S.set?.taker === p, o = b.owner && b.owner.team !== team ? b.owner : null, near = o ? hyp(o.x - p.x, o.z - p.z) : 9, goal = hyp(S.goalX(team) - p.x, p.z); if (S.tick % 12 === 0) { const x = own || set ? S.dir[team] * 8 : (o ?? b).x + (o ?? b).vx * 0.3 - p.x, z = own || set ? (goal < 30 ? -p.z : 0) + R.range(-3, 3) : (o ?? b).z + (o ?? b).vz * 0.3 - p.z, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = R.chance(0.85); }
    if (--wait < 0 && !key) { const press = (k: BtnName, n: number) => { key = k; left = n; wait = n + 14; }; if (set) press(S.set!.kind === 'corner' ? 'lob' : 'pass', R.int(5, 22)); else if (own && goal < 22) press('shoot', R.int(16, 38)); else if (own && S.space(p.x, p.z, 1 - team) < 2.4 && R.chance(0.03)) press(R.pick(['pass', 'pass', 'through']), R.int(4, 16)); else if (near < 1.55 && R.chance(0.1)) press('tackle', 5); else if (near < 3 && R.chance(0.05)) press('slide', 3); }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.t = down && q.down ? q.t + DT : 0; q.down = down; } return I;
  };
};
{
  const all: Won[] = []; for (const [mode, seats] of Object.entries(MODES)) { const these: Won[] = []; for (let m = 0; m < 40; m++) {
    const S = new Sim({ half: 110, difficulty: 0.76, seed: 61000 + m, human: !!seats, seats: seats ?? undefined, style: STYLES[1 + (m % 4)], draw: true }, [0.8, 0.8]), eyes = new Eyes(S, LANG.map((l, i) => new Ear(l, m * 97 + i))), H = [hand(300 + m), hand(900 + m)], none = newInput(); S.setPhase('kickoff');
    for (let i = 0; i < 40000 && S.phase !== 'full'; i++) { S.step(DT, seats ? S.people.all.map((c, k) => H[k](S, c.man, c.team)) : none); eyes.step(); if (S.phase === 'goal' && S.phaseT > 6) S.afterGoal((1 - S.lastGoal) as Side); if (S.phase === 'half' && S.phaseT > 3) S.nextHalf(); } these.push(...eyes.all);
  } console.log(`    ${mode}: 40 maçta ${these.length} top kapma, ${these.filter((w) => w.foul < Infinity).length} faullü, ${these.filter((w) => w.big).length} önemli`); all.push(...these); }
  judge('maçlar', all, 20, 50);
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
