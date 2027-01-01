// node tools/callorder.ts - the biggest news first, and what is old by then not at all. Several things happen at one whistle (a penalty, two cards, a red one that the picture shows seconds later), or an attack goes on and on while the last minutes begin: what does he say, in which order, how soon, and how often the same?
// 1. whistles put up by hand, given by the real referee  2. the attack somebody heard, with the clock in the middle of it  3. whole matches with the scenes of app.ts, the computer alone and two who like to slide in. Before he put them in order the penalty came up to 7.1 s after its whistle there, and he was through with it after up to 9.2 s
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type KickKind, type Pl } from '../src/game/types.ts';
import { BREATH, Commentator, OLD, RULES, eventCalls, type Index, type Say } from '../src/audio/commentator.ts';

type Lang = 'tr' | 'en'; const LANG: Lang[] = ['tr', 'en'], read = (f: string) => JSON.parse(readFileSync(new URL(`../public/assets/${f}.json`, import.meta.url), 'utf8')) as Index, IDX: Record<Lang, Index> = { tr: read('voice'), en: read('voice-en') };
const DT = 1 / 60, T0 = Date.now(), SIDES = ['red', 'white'] as const, hyp = Math.hypot, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length), some = (l: string[]) => (l.length ? `${l.length}: ${l.slice(0, 4).join(' | ')}` : ''), pc = (a: number, b: number) => `%${((a / Math.max(1, b)) * 100).toFixed(0)}`;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

// ---------------------------------------------------------------- by ear: it knows nothing of lines.ts and story.ts
const CLOCK = ['final_minutes', 'added_time'], CARDS = ['yellow_card', 'red_card'], CHANCE = ['chance', 'one_on_one', 'scramble'], SAVED = ['save', 'save_big', 'tip_save', 'double_save'];
/** they are only setting out: nobody says that of a side whose shot has just come back. And he has saved the day: not while the ball is still loose in front of him */
const SETTING = /atağa kalkıyor|push forward/, RESCUED = ['Kaleci takımını kurtardı!', 'Takımını kurtardı!', 'The keeper to the rescue!'];
/** it burns in front of a goal, by the ball alone */
const hot = (S: Sim) => S.phase === 'play' && S.ball.owner?.idx !== 0 && Math.abs(S.ball.x) > F.HX - 24 && Math.abs(S.ball.z) < F.BOXZ;

interface Said { t: number; e: number; kind: string; text: string; /** the ball burned */ hot: boolean; /** seconds the match had been going on again */ on: number }
/** one commentator with a clock */
class Ear {
  t = 0; said: Said[] = []; torn = 0; readonly l: Lang; readonly spk: Commentator;
  constructor(l: Lang, seed: number, memory: string | null = null) { this.l = l; this.spk = new Commentator(IDX[l], memory, dice(seed)); this.spk.sides = SIDES; }
  hear(e: Ev, S: Sim, news = eventCalls(e, S)) { for (const n of news) this.spk.say(n); }
  tick(S: Sim) { this.t += DT; const q = this.spk.step(DT); if (!q) return null; const { d, t: text } = IDX[this.l][q.kind][q.i], last = this.said.at(-1); if (last && this.t < last.e + BREATH - 0.02) this.torn++; const s = { t: this.t, e: this.t + d, kind: q.kind, text, hot: hot(S), on: S.phase === 'play' ? S.phaseT : 0 }; this.said.push(s); return s; }
  after(t: number, till = Infinity) { return this.said.filter((s) => s.t > t && s.t < till); }
  get words() { return this.said.map((s) => `${s.t.toFixed(1)} ${s.text}`).join(' '); }
}

/** the scenes app.ts puts between a whistle and the restart, as long as they are there, and what the game says by itself when one begins. `cinema` off: there are none, it says so at once */
class Scenes {
  private cuts: { d: number; t: number; say?: Say }[] = []; private S: Sim; private say: (s: Say) => void; private cinema: boolean; private rnd: () => number;
  constructor(S: Sim, cinema: boolean, rnd: () => number, say: (s: Say) => void) { this.S = S; this.cinema = cinema; this.rnd = rnd; this.say = say; }
  private cut(d: number, say?: Say) { if (this.cinema) this.cuts.push({ d, t: 0, say }); else if (say) this.say(say); }
  see(e: Ev) {
    const S = this.S, pen = S.set?.kind === 'penalty'; if (S.so) return;
    if (e.e === 'foul' && S.phase === 'dead' && (e.sev > 0.62 || pen || S.shown)) { this.cut(1.55); if (S.shown && (e.sev > 0.72 || this.rnd() < 0.45)) this.cut(2.3); if (pen || S.shown === 2) this.cut(2.7); }
    if (e.e === 'set' && e.kind === 'penalty') this.cut(1.9, 'penalty'); if (e.e === 'card') this.cut(e.card === 2 ? 3.1 : 2.2, e.card === 2 ? 'red' : undefined); if (e.e === 'offside') this.cut(3.1);
  }
  /** before a step of the match: it waits for them */
  step() { const S = this.S, c = this.cuts[0]; if (!c) return; if (S.phase !== 'dead') { this.cuts.length = 0; return; } S.phaseT = 0; if (!c.t && c.say) this.say(c.say); c.t += DT; if (c.t >= c.d) { this.cuts.shift(); if (!this.cuts.length) S.phaseT = 1.05; } }
}

// ---------------------------------------------------------------- 1. whistles
/** an attack in front of the goal of the others, everybody else far away. The referee is the real one, only what he thinks of a foul is given */
const pitch = (seed: number, team: Side, x: number) => { const S = new Sim({ half: 145, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), d = S.dir[team], p = S.ps[team * 11 + 9]; S.period = 2; S.time = 60; S.phase = 'play'; S.phaseT = 5; S.set = null; for (const q of S.ps) { q.x = q.idx ? -10 * d : -S.dir[q.team] * (F.HX - 0.6); q.z = q.idx * 4 - 20; } p.x = x * d; p.z = 2; Object.assign(S.ball, { x: p.x, y: F.BALL, z: 2, vx: 0, vy: 0, vz: 0, owner: p, last: p, lastTeam: team, target: null, shot: null }); S.events.length = 0; return S; };
type Booking = [idx: number, card: 1 | 2];
interface Whistle { name: string; pen: boolean; cards: Booking[]; /** what has to be heard, in this order */ want: string[]; /** without the scenes, if that is another order */ plain?: string[]; /** seconds from the whistle to the first of them, and until he has finished with all but the red card, which waits for its picture */ first: number; done: number }
const WHISTLES: Whistle[] = [
  { name: 'duyulan maç: avantaj, sonra penaltı ve iki sarı', pen: true, cards: [[7, 1], [3, 1]], want: ['penalty', 'yellow_card'], first: 0.6, done: 5.1 }, { name: 'penaltı ve bir sarı', pen: true, cards: [[3, 1]], want: ['penalty', 'yellow_card'], first: 0.6, done: 5.1 }, { name: 'yalnız penaltı', pen: true, cards: [], want: ['penalty'], first: 0.6, done: 2.8 },
  { name: 'penaltı ve kırmızı', pen: true, cards: [[3, 2]], want: ['penalty', 'red_card'], first: 0.6, done: 5.1 }, { name: 'penaltı, bir sarı, bir kırmızı', pen: true, cards: [[7, 1], [3, 2]], want: ['penalty', 'yellow_card', 'red_card'], plain: ['penalty', 'red_card', 'yellow_card'], first: 0.6, done: 7.4 },
  { name: 'penaltı, ikinci sarıdan kırmızı ve bir sarı', pen: true, cards: [[3, 1], [3, 2], [7, 1]], want: ['penalty', 'yellow_card', 'red_card'], plain: ['penalty', 'red_card', 'yellow_card'], first: 0.6, done: 7.4 }, { name: 'serbest vuruş ve iki sarı', pen: false, cards: [[7, 1], [3, 1]], want: ['yellow_card', 'yellow_card'], first: 1.8, done: 6.5 },
  { name: 'serbest vuruş, sert faul, bir sarı', pen: false, cards: [[3, 1]], want: ['foul_hard', 'yellow_card'], first: 0.6, done: 5.1 },
];
for (const l of LANG) for (const w of WHISTLES) for (const cinema of [true, false]) {
  const wrong: string[] = [], lag: number[] = [], all: number[] = [], words: number[] = []; for (const team of [0, 1] as const) for (let v = 0; v < 40; v++) {
    const S = pitch(1, team, w.pen ? 40 : -5), ear = new Ear(l, v * 97 + team), want = cinema ? w.want : w.plain ?? w.want, foe = (1 - team) * 11, pic: number[] = [], show = new Scenes(S, cinema, dice(v * 31), (s) => { if (s === 'red') pic.push(ear.t); ear.spk.say(s); }), by = S.ps[foe + 3], on = S.ps[team * 11 + 9];
    for (const [i, c] of w.cards) S.rules.cards.push({ p: S.ps[foe + i], c, second: c === 2 && w.cards.some(([j, k]) => j === i && k === 1) }); S.emit({ e: 'foul', by, on, why: 'foul', sev: 0.9 }); S.foul = { by, on, sev: 0.9, t: S.now }; S.shown = (w.cards.find(([i]) => i === 3)?.[1] ?? 0) as 0 | 1 | 2; if (w.pen) S.dead('penalty', team, S.goalX(team) - S.dir[team] * F.SPOT, 0, 'foul'); else S.dead('freekick', team, on.x, on.z, 'foul');
    for (const e of S.events.splice(0)) { ear.hear(e, S); show.see(e); } while (ear.t < 16) { show.step(); ear.tick(S); }
    const got = ear.said.map((s) => s.kind), red = ear.said.find((s) => s.kind === 'red_card'), rest = ear.said.filter((s) => s !== red), first = ear.said[0]; lag.push(first?.t ?? 99); all.push(rest.at(-1)?.e ?? 99); words.push(got.length);
    if (got.join() !== want.join() || ear.torn || !first || first.t > w.first || rest.at(-1)!.e > w.done || (red && red.t - pic[0] > (cinema ? 0.6 : 2.7)) || new Set(ear.said.map((s) => s.text)).size < got.length) wrong.push(ear.words || 'sessiz');
  }
  check(`${l}: ${w.name}${cinema ? '' : ', sahnesiz'}: ${w.want.length > 1 ? 'büyüğü önce, her biri bir kez' : 'hemen, bir kez'}`, !wrong.length, `${wrong.length ? some(wrong) + ' ... ' : ''}ilk söz ${Math.min(...lag).toFixed(2)}..${Math.max(...lag).toFixed(2)} s, en geç ${Math.max(...all).toFixed(1)} s'de bitiyor, ${mean(words).toFixed(1)} söz`);
}
{ // two penalties are two pieces of news, however soon the second one comes: only the picture of the first is none
  for (const l of LANG) { const wrong: string[] = []; for (let v = 0; v < 40; v++) { const ear = new Ear(l, v * 7), S = pitch(1, 0, 40), give = () => { S.phase = 'play'; S.dead('penalty', 0, S.goalX(0) - S.dir[0] * F.SPOT, 0, 'foul'); for (const e of S.events.splice(0)) ear.hear(e, S); }; give(); for (let i = 0; i < 90; i++) ear.tick(S); ear.spk.say('penalty'); for (let i = 0; i < 270; i++) ear.tick(S); give(); for (let i = 0; i < 200; i++) ear.tick(S); if (ear.said.map((s) => s.kind).join() !== 'penalty,penalty' || ear.said[0].text === ear.said[1].text) wrong.push(ear.words); } check(`${l}: altı saniye arayla iki penaltı: ikisi de haber, görüntüsü değil`, !wrong.length, some(wrong)); }
}

// ---------------------------------------------------------------- 2. the attack somebody heard: a cross, off the post, another chance at once, and the last minutes begin while it goes on
{
  /** seconds, and until when the ball stays in front of the goal */
  const AT = { chance: 0.5, cross: 2.4, post: 4.2, again: 5.6, clock: 3.2 }, ENDS = [6.6, 7.6, 8.4];
  const scene = (l: Lang, seed: number, score: [number, number], calm: number) => {
    const S = pitch(1, 0, 34), ear = new Ear(l, seed), d = S.dir[0], b = S.ball, men = S.ps, at = (o: Partial<Sim['ball']>) => Object.assign(b, { y: F.BALL, vx: 0, vy: 0, vz: 0, owner: null, target: null, shot: null }, o), has = (p: Pl, x: number, z: number) => { p.x = x * d; p.z = z; at({ x: x * d, z, owner: p, last: p, lastTeam: p.team }); ear.hear({ e: 'trap', p }, S); }; S.time = 138; S.score = score; for (const [i, x, z] of [[13, 47, -5], [14, 46, -8], [15, 44, 11], [16, 40, 13]]) { men[i].x = x * d; men[i].z = z; }
    const steps: [number, () => void][] = ([
      [AT.chance, () => has(men[9], 36, 3)], [AT.cross, () => { const p = men[8], q = men[9]; q.x = 43 * d; q.z = 0; p.x = 41 * d; p.z = 20; at({ x: p.x, z: 20, vx: 2 * d, vy: 7, vz: -14, last: p, lastTeam: 0, target: q }); ear.hear({ e: 'kick', kind: 'cross', p, power: 0.6, hot: false }, S); }], [AT.clock, () => { S.lastMinute = true; ear.hear({ e: 'lastminute' }, S); }],
      [AT.post - 0.3, () => { const p = men[9]; S.shotFrom = 8; S.shotHow = 'header'; S.lastShot = { by: p, t: S.now }; at({ x: 43 * d, y: 1.8, z: 0, vx: 20 * d, vz: 8, last: p, lastTeam: 0, shot: { by: p, t: 0, on: false, fine: false, dist: 8, pen: false } }); ear.hear({ e: 'kick', kind: 'header' as KickKind, p, power: 0.5, hot: false }, S); }],
      [AT.post, () => { at({ x: 49.6 * d, y: 1, z: 3.7, vx: -11 * d, vy: 1, vz: 3, last: men[9], lastTeam: 0 }); ear.hear({ e: 'post', hot: false }, S); }], [AT.again, () => has(men[10], 41, 5)], [calm, () => { const p = men[14]; p.x = 0; p.z = 0; at({ x: 0, z: 0, owner: p, last: p, lastTeam: 1 }); }],
    ] as [number, () => void][]).sort((x, y) => x[0] - y[0]); while (ear.t < 20) { while (steps[0]?.[0] <= ear.t) steps.shift()![1](); S.now += DT; S.phaseT += DT; if (!b.owner) { b.x += b.vx * DT * 0.6; b.z += b.vz * DT * 0.6; } ear.tick(S); } return ear;
  };
  for (const l of LANG) for (const [name, score] of [['0-0', [0, 0]], ['bir geride', [0, 1]], ['üç önde', [4, 1]]] as [string, [number, number]][]) {
    const wrong: string[] = [], late: number[] = []; for (const calm of ENDS) for (let v = 0; v < 40; v++) {
      const ear = scene(l, v * 53 + 5, score, calm), kinds = ear.said.map((s) => s.kind), clock = ear.said.filter((s) => s.kind === 'final_minutes'), post = ear.said.find((s) => s.kind === 'post'), again = ear.said.find((s) => s.t > AT.again && CHANCE.includes(s.kind)), over = !!post && !again && post.e + BREATH > calm - 2 * DT; /* the ball was away before he had finished with the post: then that chance is an old one */ if (clock[0]) late.push(clock[0].t - calm);
      if (ear.torn || clock.length !== 1 || clock[0].hot || clock[0].t - calm > 1.6 || clock[0].t - AT.clock > OLD + 0.1 || !post || post.t - AT.post > 0.7 || (!over && (!again || again.t - AT.again > 1.1)) || !kinds.includes('cross_in')) wrong.push(`${calm} s: ${ear.words}`); if (v === 1 && calm === ENDS[1] && !score[1]) console.log(`    ${l}: ${ear.words}`);
    }
    check(`${l}: duyulan atak, ${name}: orta, direk ve dönen top vaktinde, saat atak bitince`, !wrong.length, `${wrong.length ? some(wrong) + ' ... ' : ''}top uzaklaştıktan ${Math.min(...late).toFixed(2)}..${Math.max(...late).toFixed(2)} s sonra`);
  }
}

// ---------------------------------------------------------------- 3. whole matches
/** somebody who runs for the ball, slides in far too often and shoots when he is near */
const hand = (seed: number) => {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 30; return (S: Sim, p: Pl, team: Side) => {
    const b = S.ball, own = b.owner === p, set = S.set?.taker === p, o = b.owner && b.owner.team !== team ? b.owner : null, near = o ? hyp(o.x - p.x, o.z - p.z) : 9, goal = hyp(S.goalX(team) - p.x, p.z); if (S.tick % 12 === 0) { const x = own || set ? S.dir[team] * 8 : (o ?? b).x - p.x, z = own || set ? (goal < 30 ? -p.z : 0) + R.range(-3, 3) : (o ?? b).z - p.z, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = R.chance(0.85); }
    if (--wait < 0 && !key) { const press = (k: BtnName, n: number) => { key = k; left = n; wait = n + 14; }; if (set) press(S.set!.kind === 'corner' ? 'lob' : 'pass', R.int(5, 22)); else if (own && goal < 22) press('shoot', R.int(16, 38)); else if (own && R.chance(0.02)) press(R.pick(['pass', 'pass', 'through']), R.int(4, 16)); else if (near < 3.2 && R.chance(0.12)) press('slide', 3); }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.t = down && q.down ? q.t + DT : 0; q.down = down; } return I;
  };
};
/** what happened, and when: heard by everybody at the same time */
interface Log { pens: number[]; reds: number[]; yellows: number[]; clocks: number[]; /** a shot of this side has come back and they have it again */ again: { t: number; team: Side }[]; /** it burned from here to there */ fires: [number, number][] }
const book = Object.fromEntries(LANG.map((l) => [l, { words: 0, talk: 0, time: 0, torn: 0, pen: [] as number[], twice: 0, red: [] as number[], card: [] as number[], stale: [] as string[], chain: [] as number[], clock: [] as number[], inside: 0, lostClock: 0, old: [] as string[], rescue: [] as string[], /** the same sentence within a minute: the computer alone, those who slide in */ same: [0, 0], said: [0, 0], fires: 0, mute: 0, again: 0, told: 0 }])), memory: Partial<Record<Lang, string>> = {};
for (const [name, games, first, seats, half] of [['bilgisayar', 40, 88000, null, 145], ['iki kayan oyuncu', 50, 93000, [0, 1], 80]] as [string, number, number, Side[] | null, number][]) {
  let fouls = 0, pens = 0, cards = 0; for (let m = 0; m < games; m++) {
    const seed = first + m, S = new Sim({ half, difficulty: 0.76, seed, human: !!seats, seats: seats ?? undefined, draw: true, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), ears = LANG.map((l, k) => new Ear(l, seed * 3 + k, memory[l])), H = [hand(seed), hand(seed + 7)], none = newInput(), log: Log = { pens: [], reds: [], yellows: [], clocks: [], again: [], fires: [] }, show = new Scenes(S, m % 5 !== 4, dice(seed), (s) => { if (s === 'red') log.reds.push(t); for (const q of ears) q.spk.say(s); }); let t = 0, back = -9, side = -1;
    const tick = () => { t += DT; for (const q of ears) { const s = q.tick(S), B = book[q.l]; if (!s) continue; const where = `${s.text} (tohum ${seed}, ${t.toFixed(1)} s)`; if (t - back < 5 && SETTING.test(s.text) && s.kind.endsWith(SIDES[side])) B.old.push(where); if (RESCUED.includes(s.text) && s.hot && !S.ball.owner) B.rescue.push(where); if (CARDS.includes(s.kind) && s.on > 2) B.stale.push(where); } const f = log.fires.at(-1); if (hot(S)) { if (f && t - f[1] < 0.5) f[1] = t; else log.fires.push([t, t]); } }, wait = (s: number) => { for (let i = 0; i < s; i += DT) tick(); };
    S.setPhase('kickoff'); while (t < 1500 && S.phase !== 'full') {
      show.step(); S.step(DT, seats ? S.people.all.map((c, k) => H[k](S, c.man, c.team)) : none); const ev = S.events.splice(0); for (const e of ev) {
        const news = eventCalls(e, S); for (const q of ears) q.hear(e, S, news); if (e.e === 'foul') fouls++; if (e.e === 'set' && e.kind === 'penalty' && !S.so) { log.pens.push(t); pens++; } if (e.e === 'card') { cards++; if (e.card === 1 && !e.p.off && log.yellows.at(-1) !== t) log.yellows.push(t); } if (e.e === 'lastminute') log.clocks.push(t);
        if ((e.e === 'save' && e.by && !e.caught && S.phase === 'play') || (e.e === 'post' && S.phase === 'play')) { back = t; side = e.e === 'save' ? 1 - e.gk.team : S.lastShot?.by.team ?? -1; } if ((e.e === 'trap' || e.e === 'touch') && S.ball.owner === e.p && e.p.team === side && t - back < 3 && hot(S) && log.again.at(-1)?.t !== back) log.again.push({ t: back, team: side as Side });
      }
      if (S.ball.owner?.idx && S.ball.owner.team !== side) back = -9; /* a defender has it at his feet: whoever wins it back sets out anew */ for (const e of ev) show.see(e); tick(); if (S.phase === 'goal' && S.phaseT > 1) { wait(9); S.afterGoal((1 - S.lastGoal) as Side); back = -9; } if (S.phase === 'half') { wait(5); S.nextHalf(); back = -9; }
    }
    wait(3); for (const q of ears) {
      const B = book[q.l], said = q.said, rough = seats ? 1 : 0; memory[q.l] = q.spk.memory; B.words += said.length; B.said[rough] += said.length; B.talk += said.reduce((s, x) => s + x.e - x.t, 0); B.time += t; B.torn += q.torn;
      for (const at of log.pens) { const calls = q.after(at, at + 14).filter((s) => s.kind === 'penalty'), cut = q.said.findLast((s) => s.t <= at && s.e > at); B.pen.push((calls[0]?.t ?? Infinity) - Math.max(at, cut ? cut.e + BREATH - RULES.penalty.wait : 0)); if (calls.length > 1) B.twice++; const row = q.after(at, at + 14).filter((s) => s.kind === 'penalty' || s.kind === 'foul_hard' || s.kind === 'yellow_card'); if (row.length) B.chain.push(row.at(-1)!.e - at); }
      for (const at of log.reds) B.red.push((q.after(at, at + 9).find((s) => s.kind === 'red_card')?.t ?? Infinity) - at); for (const at of log.yellows) { const s = q.after(at, at + 12).find((s) => s.kind === 'yellow_card'); if (s) B.card.push(s.t - at); }
      for (const at of log.clocks) { const s = q.after(at, at + 12).find((s) => s.kind === 'final_minutes'); if (!s) { if (!q.after(at, at + 9).some((x) => x.kind.startsWith('goal') || x.kind === 'full_time' || x.kind === 'penalty')) B.lostClock++; continue; } B.clock.push(s.t - at); if (s.hot) B.inside++; }
      for (const [i, s] of said.entries()) if (said.slice(0, i).some((x) => x.text === s.text && s.t - x.t < 60 && !SAVED.includes(s.kind))) B.same[rough]++; for (const [a, b] of log.fires) if (b - a > 4) { B.fires++; if (!said.some((s) => s.e > a && s.t < b)) B.mute++; } for (const x of log.again) { B.again++; if (q.after(x.t, x.t + 4).length) B.told++; }
    }
  }
  console.log(`    ${name}: ${games} maç, ${fouls} faul, ${pens} penaltı, ${cards} kart`);
}
for (const l of LANG) {
  const B = book[l], c = (name: string, ok: boolean, got: unknown = '') => check(`${l}: maçlar: ${name}`, ok, got), top = (q: number[]) => `${q.length} kez, ortalama ${mean(q).toFixed(2)} s, en geç ${Math.max(0, ...q).toFixed(2)} s`;
  c('penaltı ağzı boşalır boşalmaz, bir kez', B.pen.length > 10 && B.pen.every((x) => x < 0.6) && !B.twice, `${top(B.pen)}, ${B.twice} kez ikinci kez`); c('penaltı düdüğünün bütün sözleri', B.chain.every((x) => x < 6.5), top(B.chain)); c('kırmızı kaybolmuyor, görüntüsüyle birlikte', B.red.length > 3 && B.red.every((x) => x < 3), top(B.red)); c('sarı kart sözü oyun başlayınca eskiyor', B.card.length > 20 && !B.stale.length, `${top(B.card)}, ${some(B.stale)}`);
  c('son dakika sözü yanan atağın içinde değil, ama unutulmuyor', B.clock.length > 20 && B.inside <= B.clock.length * 0.03 && !B.lostClock, `${top(B.clock)}, atağın içinde ${B.inside}, unutulan ${B.lostClock}`); c('dönen topla süren atağa "atağa kalkıyor" demiyor, top boştayken takım kurtulmuş olmuyor', !B.old.length && !B.rescue.length, `${some(B.old)} / ${some(B.rescue)}`);
  c('sessizlikle ödenmiyor', B.mute <= B.fires * 0.12 && B.told >= B.again * 0.95, `dört saniyeden uzun ${B.fires} tehlikenin ${B.mute} tanesi sözsüz, dönen top ${B.told}/${B.again}, maç başına ${(B.words / 90).toFixed(1)} söz, zamanın ${pc(B.talk, B.time)}`); c('cümle binmiyor, aynı söz bir dakikada dönmüyor', !B.torn && B.same[0] < B.said[0] * 0.02 /* 29 fouls a match are more than there are sentences for: that is only shown */, `bilgisayar ${B.same[0]} tekrar, ${B.said[0]} söz; kayan oyuncular ${B.same[1]}, ${B.said[1]} söz`);
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
