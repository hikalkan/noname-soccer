// node tools/stillalive.ts [tr|en] - a foot in between is not yet the end of an attack. Somebody heard "Dangerous! Snuffed out! A whisker away!": the tackle had left the ball loose, the leg was on its way already, and 35 ms later the shot went out. So: no word of praise once they have struck it, played it on or have it again, none that says "it is over" while nobody has the ball, and still the same word in the same moment for a man who has really stopped them
// 1. that match and its neighbours, put up by hand: while he is talking and while he is silent, one and three steps of the match in a picture, with all recordings and with the old ones alone  2. every sentence still gets its turn
// 3. real boots that go in while a leg is on its way  4. whole matches: the computer alone, one person, two against each other. These two are judged by the ball and the events alone, it knows nothing of story.ts
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import { read } from '../src/game/ai.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type KickKind, type Pl } from '../src/game/types.ts';
import { digest } from '../src/net/frames.ts';
import { BREATH, Commentator, RULES, eventCalls, type Index } from '../src/audio/commentator.ts';
import { CLAIMS } from '../src/audio/lines.ts';

type Lang = 'tr' | 'en'; type Clip = { o: number; d: number; t: string }; type Pack = Record<string, Clip[]>;
const ALL: Lang[] = ['tr', 'en'], LANG = ALL.filter((l) => !process.argv[2] || l === process.argv[2]); if (!LANG.length) throw new Error(`dil yok: ${process.argv[2]}`);
const load = (f: string) => JSON.parse(readFileSync(new URL(`../public/assets/${f}.json`, import.meta.url), 'utf8')) as Pack, IDX: Record<Lang, Pack> = { tr: load('voice'), en: load('voice-en') };
/** where the later recordings begin in a pack, bytes (BASE in art/extend_commentary.py), and the packs without them */
const LATER: Record<Lang, number> = { tr: 10706839, en: 10114771 }, before = (l: Lang): Pack => Object.fromEntries(Object.entries(IDX[l]).map(([k, q]) => [k, q.filter((c) => c.o < LATER[l])])), OLD: Record<Lang, Pack> = { tr: before('tr'), en: before('en') };
const DT = 1 / 60, EPS = 1e-6, T0 = Date.now(), hyp = Math.hypot, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[]) => (l.length ? `${l.length}: ${l.slice(0, 4).join(' | ')}` : ''), part = (a: number, b: number) => `${a}/${b}`;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

// ---------------------------------------------------------------- by ear
/** the praise for a tackle in front of a goal, and those of its sentences that say the danger is over */
const PRAISE = ['tackle_big', 'great_tackle', 'slide'], ENDED = ['Snuffed out!', 'Gave him nothing!', 'Son anda kesti!', 'İmdada yetişti!'];
const SHOTS = ['shoots', 'from_range'], NEAR = ['near_miss', 'wide', 'wide_big', 'miss_big'], FAR = ['wide_far'], SAVED = ['save', 'save_big', 'tip_save', 'catch_save'], GOAL = ['goal', 'goal_long'];
const STRIKES: KickKind[] = ['shot', 'volley', 'bicycle', 'header', 'chip'];
interface Said { t: number; e: number; kind: string; i: number; text: string }
/** one commentator with a clock. k = steps of the match in one of his pictures */
class Ear {
  readonly l: Lang; readonly pack: Pack; readonly k: number; readonly spk: Commentator; said: Said[] = []; torn = 0;
  constructor(l: Lang, seed: number, pack: Pack = IDX[l], k = 1) { this.l = l; this.pack = pack; this.k = k; this.spk = new Commentator(pack as Index, null, dice(seed)); }
  /** after step n of the match, at t */
  tick(t: number, n: number): Said | null { if (n % this.k) return null; const q = this.spk.step(DT * this.k); if (!q) return null; const c = this.pack[q.kind][q.i], last = this.said.at(-1); if (last && t < last.e + BREATH - 0.02) this.torn++; const s = { t, e: t + c.d, kind: q.kind, i: q.i, text: c.t }; this.said.push(s); return s; }
  words(from: number) { return this.said.map((s) => `${(s.t - from).toFixed(2)} ${s.text}`).join(' ') || 'sessiz'; }
}

// ---------------------------------------------------------------- 1. one by one
type Step = [at: number, what: (s: Scene) => void];
/** An attack 24 m in front of the goal, as it was in that match, everybody else far away. Nobody moves unless he is told to, but the clock runs, a leg takes its time and a loose ball flies as it really does */
class Scene {
  readonly S: Sim; readonly on: Pl; readonly mate: Pl; readonly by: Pl; readonly other: Pl; readonly ears: Ear[]; t = 0; private n = 0; private d: number; private ev: Ev[] = []; private shooter: Pl;
  /** when the ball was won and whether he has it, when the leg that was on its way had gone past it, when they next had it or struck it, when they shot, and when that was over */ won = Infinity; kept = false; through = 0; lost = Infinity; shot = Infinity; end = Infinity;
  constructor(team: Side, ears: Ear[], x = 27) {
    const S = (this.S = new Sim({ half: 145, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8])), d = (this.d = S.dir[team]), man = (t: number, i: number) => S.ps[t * 11 + i]; this.ears = ears; S.period = 2; S.time = 60; S.phase = 'play'; S.phaseT = 5; S.set = null;
    for (const q of S.ps) { q.x = q.idx ? -10 * d : -S.dir[q.team] * (F.HX - 0.6); q.z = q.idx ? q.idx * 4 - 20 : 0; } [this.on, this.mate, this.by, this.other] = [man(team, 9), man(team, 10), man(1 - team, 2), man(1 - team, 4)]; this.shooter = this.on;
    Object.assign(this.on, { x: x * d, z: -7 }); Object.assign(this.mate, { x: (x - 7) * d, z: 3 }); Object.assign(this.by, { x: (x - 0.9) * d, z: -6.3 }); this.ball({ x: x * d, z: -7, owner: this.on, last: this.on, lastTeam: team }); S.events.length = 0;
  }
  private ball(o: Partial<Sim['ball']>) { Object.assign(this.S.ball, { y: F.BALL, vx: 0, vy: 0, vz: 0, curl: 0, lift: 0, hot: 0, owner: null, target: null, shot: null }, o); }
  /** they have a say in it again */
  private theirs(p: Pl) { if (this.won <= this.t && p.team !== this.by.team) this.lost = Math.min(this.lost, this.t); }
  /** he has it at his feet */
  has(p: Pl) { const b = this.S.ball; p.state = 'move'; p.kick = null; p.x = b.x; p.z = b.z; this.ball({ x: b.x, z: b.z, owner: p, last: p, lastTeam: p.team }); this.theirs(p); this.ev.push({ e: 'trap', p }); }
  /** his leg goes back */
  leg(p: Pl, kind: KickKind = 'shot') { p.state = 'kick'; p.t = 0; p.clip = 'shoot'; p.kick = { kind, at: 0.19, tot: 0.78, done: false, power: 0.7, ax: 0, az: 0, target: null, hot: false, fine: 0 }; }
  /** and meets nothing but air */
  air(p: Pl) { p.kick!.done = true; this.through = this.t; }
  /** he is next to the ball */
  near(p: Pl) { p.x = this.S.ball.x + 0.4 * this.d; p.z = this.S.ball.z - 0.4; }
  /** and this far from it, to where he has come from */
  away(p: Pl, m: number) { p.x = this.S.ball.x - m * this.d; }
  /** a foot in between: he has it, or it runs loose */
  win(keeps: boolean, p = this.by, o = this.on) { const b = this.S.ball; p.state = 'charge'; p.clip = 'poke'; p.t = 0.1; o.cool = 0.7; this.ball({ x: b.x, z: b.z, owner: keeps ? p : null, last: p, lastTeam: p.team, ...(keeps ? {} : { vx: -4 * this.d, vz: -2 }) }); this.theirs(p); if (p === this.by) { this.won = this.t; this.kept = keeps; } this.ev.push({ e: 'steal', p }); }
  shoot(p = this.on) {
    const S = this.S, b = S.ball, from = hyp(S.goalX(p.team) - b.x, b.z); if (p.kick) p.kick.done = true; this.shooter = p; S.shotFrom = from; S.shotHow = 'shot'; S.lastShot = { by: p, t: S.now }; this.theirs(p); this.shot = Math.min(this.shot, this.t);
    this.ball({ x: b.x, z: b.z, vx: 21 * this.d, vy: 2.4, vz: 10, last: p, lastTeam: p.team, shot: { by: p, t: 0, on: false, fine: false, dist: from, pen: false } }); this.ev.push({ e: 'kick', kind: 'shot', p, power: 0.7, hot: false });
  }
  pass(p: Pl, to: Pl) { const b = this.S.ball; this.ball({ x: b.x, z: b.z, vx: -9 * this.d, vz: 6, last: p, lastTeam: p.team, target: to }); this.theirs(p); this.ev.push({ e: 'kick', kind: 'pass', p, power: 0.3, hot: false }); }
  beat() { this.ev.push({ e: 'beat', p: this.on, on: this.other, kind: 'step' }); }
  // ---- what becomes of the shot
  miss(close: boolean, z: number) { const p = this.shooter; this.end = this.t; this.ball({ x: 50.3 * this.d, y: 0.6, z, vx: 8 * this.d, last: p, lastTeam: p.team }); this.S.phase = 'dead'; this.S.phaseT = 0; this.ev.push({ e: 'miss', by: p, close, pen: false }); }
  save(caught: boolean) { const p = this.shooter, gk = this.S.gk(1 - p.team); this.end = this.t; if (caught) gk.state = 'hold'; this.ball({ x: caught ? gk.x : 48 * this.d, y: 1, z: gk.z, last: gk, lastTeam: gk.team, ...(caught ? { owner: gk } : { vx: -5 * this.d, vz: 14 }) }); this.ev.push({ e: 'save', gk, caught, hot: false, by: p, kind: caught ? 'low' : 'mid' }); }
  block() { const b = this.S.ball, p = this.other; this.end = this.t; this.ball({ x: b.x, y: 0.4, z: b.z, vx: -3 * this.d, vz: -12, last: p, lastTeam: p.team }); this.ev.push({ e: 'block', p, by: this.shooter, v: 20, hot: false }); }
  post() { const p = this.shooter; this.end = this.t; this.ball({ x: 49.4 * this.d, y: 1, z: 3.7, vx: -9 * this.d, vz: 2, last: p, lastTeam: p.team }); this.ev.push({ e: 'post', hot: false, bar: false }); }
  goal() { const S = this.S, by = this.shooter; this.end = this.t; this.ball({ x: 51 * this.d, z: 1, last: by, lastTeam: by.team }); S.score[by.team]++; S.phase = 'goal'; S.phaseT = 0; this.ev.push({ e: 'goal', team: by.team, by, own: false, hot: false, dist: S.shotFrom, how: 'shot', pen: false }); }
  run(steps: Step[], till: number) {
    const { S } = this, b = S.ball, q = [...steps].sort((x, y) => x[0] - y[0]); while (this.t < till) {
      this.t += DT; this.n++; S.now += DT; S.phaseT += DT; for (const p of S.ps) { p.cool -= DT; if (p.state === 'kick' || p.state === 'charge') p.t += DT; } if (!b.owner && S.phase === 'play') S.fly(b, DT, false);
      while (q.length && q[0][0] <= this.t + EPS) q.shift()![1](this); for (const e of this.ev.splice(0)) for (const n of eventCalls(e, S)) for (const x of this.ears) x.spk.say(n); for (const x of this.ears) x.tick(this.t, this.n);
    } return this;
  }
}
interface Case {
  name: string; /** seconds from the tackle on */ steps: Step[]; /** what has to be heard when it is over */ want?: string[]; /** so many seconds after the tackle it is true that he has stopped them, 0 = it never was. Left out = for good */ till?: number; /** metres from the middle */ x?: number;
}
const leg = (s: Scene) => s.leg(s.on), air = (s: Scene) => s.air(s.on), loose = (s: Scene) => s.win(false), keeps = (s: Scene) => s.win(true), shoot = (s: Scene) => s.shoot(), close = (s: Scene) => s.miss(true, 4.3);
/** the times of that match: the leg goes back, the boot gets in, the shot goes out all the same, and 1.77 s later it is over */
const HEARD: Step[] = [[-0.158, leg], [0, loose], [0.035, shoot]], OVER = 1.805;
const CASES: Case[] = [
  // ---- it was not over
  { name: 'duyulan maç: ayak girdi, şut yine de çıktı, direğin dibinden dışarı', steps: [...HEARD, [OVER, close]], till: 0, want: NEAR },
  { name: 'ayak ve şut aynı karede', steps: [[-0.19, leg], [0, loose], [0, shoot], [1.77, close]], till: 0, want: NEAR },
  { name: 'çalım, ayak ve şut bir saniyede', steps: [[-0.5, (s) => s.beat()], ...HEARD, [OVER, close]], till: 0, want: NEAR },
  { name: 'ayak girdi, şut çıktı, kaleci tuttu', steps: [...HEARD, [OVER, (s) => s.save(true)]], till: 0, want: SAVED },
  { name: 'ayak girdi, şut çıktı, kaleci çeldi', steps: [...HEARD, [OVER, (s) => s.save(false)]], till: 0, want: SAVED },
  { name: 'ayak girdi, şut çıktı, bloke', steps: [...HEARD, [0.285, (s) => s.block()]], till: 0, want: ['blocked'] },
  { name: 'ayak girdi, şut çıktı, direk', steps: [...HEARD, [OVER, (s) => s.post()]], till: 0, want: ['post'] },
  { name: 'ayak girdi, şut çıktı, gol', steps: [...HEARD, [OVER, (s) => s.goal()]], till: 0, want: GOAL },
  { name: 'ayak girdi, şut çok dışarı: başlattığı atağın sonu da geliyor', steps: [...HEARD, [OVER, (s) => s.miss(false, 13)]], till: 0, want: FAR },
  { name: 'boşta kalan topa arkadaşı vurdu', steps: [[-0.05, (s) => { s.near(s.mate); s.leg(s.mate); }], [0, loose], [0.14, (s) => s.shoot(s.mate)], [1.91, close]], till: 0, want: NEAR },
  { name: 'topu geri alıp vurdular', steps: [[0, loose], [0.08, (s) => s.has(s.on)], [0.2, leg], [0.39, shoot], [2.16, close]], till: 0, want: NEAR },
  { name: 'top hemen yine rakipte', steps: [[0, loose], [0.08, (s) => s.has(s.on)]], till: 0 },
  { name: 'boşta kalan topu pasla sürdürdüler', steps: [[0, loose], [0.1, (s) => s.pass(s.on, s.mate)]], till: 0 },
  { name: 'savunmacı aldı, hemen geri kaptırdı', steps: [[0, keeps], [0.1, (s) => s.win(false, s.on, s.by)]], till: 0 },
  // ---- and here it was: the same words as ever, and at once
  { name: 'savunmacı topu aldı', steps: [[0, keeps]] },
  { name: 'savunmacı topu aldı, rakibin bacağı boşa gitti', steps: [[-0.158, leg], [0, keeps], [0.035, air]] },
  { name: 'aynısı kalenin dibinde', steps: [[-0.158, leg], [0, keeps], [0.035, air]], x: 36 },
  { name: 'top boşta, vuran yok', steps: [[0, loose]] },
  { name: 'aynısı kalenin dibinde, vuran yok', steps: [[0, loose]], x: 36 },
  { name: 'top boşta, şut bacağı boşa gitti: söz bacak inince', steps: [[-0.02, leg], [0, loose], [0.17, air]] },
  { name: 'top boşta, pas bacağı boşa gitti: söz bacak inince', steps: [[-0.02, (s) => s.leg(s.on, 'pass')], [0, loose], [0.17, air]] },
  { name: 'boş topa çok sonra yetişip vurdular: söz yerinde, şutun sonu da', steps: [[0, loose], [0.6, leg], [0.79, shoot], [2.56, close]], till: 0.6, want: NEAR },
];
/** what is wrong with what he has said, '' = nothing */
const amiss = (c: Case, s: Scene, e: Ear): string => {
  const step = DT * e.k, late = step + 1.5 * DT, { wait, keep } = RULES.stop, word = e.said.find((x) => x.t > s.won - EPS && PRAISE.includes(x.kind)), cur = e.said.find((x) => x.t < s.won && x.e > s.won);
  /** the first moment at which he can say it, and the last at which it is still worth it */ const due = Math.max(s.won + wait, s.through, cur ? cur.e + BREATH : 0), last = s.won + Math.min(c.till ?? Infinity, wait + keep);
  if (!e.said.some((x) => x.t < s.won)) return 'atağın başı söylenmedi'; if (e.torn) return 'cümle bindi';
  if (word && (c.till === 0 || word.t >= s.lost - EPS)) return 'bitmeyen atağa müdahale sözü'; if (word && !s.kept && ENDED.includes(word.text)) return 'top boştayken "bitti"'; if (word && word.t < s.through - EPS) return 'bacak inmeden konuştu';
  if (due < last - 2 * step && !(word && word.t < due + late)) return 'müdahale sözü yok ya da geç';
  if (s.shot < Infinity && !e.said.some((x) => x.t < s.shot - EPS && x.e + BREATH > s.shot) && !e.said.some((x) => x.t >= s.shot - EPS && x.t < s.shot + late && SHOTS.includes(x.kind))) return 'ağzı boştu, şutu söylemedi';
  return c.want && !e.said.some((x) => x.t >= s.end - EPS && x.t < s.end + 1.8 && c.want!.includes(x.kind)) ? 'sonu söylenmedi' : '';
};
/** seconds from the word about the chance to the tackle: he is still saying it, as he was in that match, or has long finished */
const GAPS = [0.67, 3.2], SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
for (const c of CASES) {
  const wrong: Record<Lang, string[]> = { tr: [], en: [] }, lag: Record<Lang, number[]> = { tr: [], en: [] }; let n = 0; for (const gap of GAPS) for (const team of [0, 1] as const) {
    const ears = LANG.flatMap((l) => [IDX[l], OLD[l]].flatMap((pack) => [1, 3].flatMap((k) => SEEDS.map((v) => new Ear(l, v * 97 + team, pack, k))))), at = 0.3 + gap, s = new Scene(team, ears, c.x).run([[0.3, (s) => s.has(s.on)], ...c.steps.map(([t, f]): Step => [at + t, f])], at + c.steps.at(-1)![0] + 3.5); n += ears.length / LANG.length;
    for (const e of ears) { const no = amiss(c, s, e), word = e.said.find((x) => x.t > s.won && PRAISE.includes(x.kind)); if (no) wrong[e.l].push(`${no}, ${gap} s, ${e.k} adım, ${e.pack === IDX[e.l] ? 'bütün' : 'eski'} sesler: ${e.words(s.won)}`); if (word && gap > 1) lag[e.l].push(word.t - s.won); }
    if (c === CASES[0] && !team && gap < 1) for (const l of LANG) console.log(`    ${l}: ${ears.find((e) => e.l === l)!.words(s.won)}`);
  }
  for (const l of LANG) check(`${l}: ${c.name}`, !wrong[l].length, wrong[l].length ? some(wrong[l]) : `${n} deneme${lag[l].length ? `, susarken ${Math.min(...lag[l]).toFixed(2)}..${Math.max(...lag[l]).toFixed(2)} s sonra` : ''}`);
}

// ---------------------------------------------------------------- 2. nothing of what has been recorded is lost
{
  const astray = ENDED.filter((t) => ALL.filter((l) => PRAISE.some((k) => IDX[l][k].some((c) => c.t === t))).length !== 1); check('"bitti" diyen her söz gerçekten kayıtlı, tek dilde', !astray.length, some(astray));
  for (const l of LANG) for (const keeps of [true, false]) {
    const ear = new Ear(l, 5), id = (k: string, i: number) => `${IDX[l][k][i].t} (${k} ${i})`; for (let i = 0; i < 90; i++) { const s = new Scene((i % 2) as Side, [ear], 34); ear.spk.match(); s.away(s.on, 6); s.run([[0.1, (s) => s.win(keeps)]], 2.4); }
    const want = ['tackle_big', 'great_tackle'].flatMap((k) => IDX[l][k].map((c, i) => ({ ...c, id: id(k, i) }))).filter((c) => c.d <= 1.7 && (keeps || !(ENDED.includes(c.t) || (CLAIMS.won as string[]).includes(c.t)))), got = new Set(ear.said.map((s) => id(s.kind, s.i))), lost = want.filter((c) => !got.has(c.id)), odd = [...got].filter((t) => !want.some((c) => c.id === t));
    check(`${l}: ${keeps ? 'top kazanılınca' : 'top boştayken'} eski ve yeni her kaydın sırası geliyor, yalnız onların`, ear.said.length === 90 && !lost.length && !odd.length, lost.length || odd.length || ear.said.length !== 90 ? `${ear.said.length} söz, eksik ${some(lost.map((c) => c.id))}, fazla ${some(odd)}` : `${want.length} kayıt, ${want.filter((c) => c.o >= LATER[l]).length} tanesi yeni`);
  }
}

// ---------------------------------------------------------------- the test's own eyes
/** A ball won off somebody in front of his own goal. own = metres to it, has = it was at his side's feet then, and kept = it stayed there for the next moment, leg = one of the others was about to strike it. Then the first time the others struck it, won it back or had it, their shot, and the end of that if it is news by itself: in, off the frame, just past it, or the keeper had to throw himself at it. A foul of his, and when the match stopped. He has a commentator of every language to himself who has said nothing before, so it shows what he says and how soon */
interface Won { t: number; p: Pl; own: number; has: boolean; kept: boolean; leg: boolean; lost: number; shot: number; end: number; foul: boolean; over: number; ears: Ear[]; /** by language, all they have said */ said: Said[][] }
interface Report { all: Won[]; lies: string[]; claims: string[]; words: number; torn: number }
const DIVES = ['low', 'mid', 'top', 'tip'], telling = (e: Ev) => e.e === 'goal' || e.e === 'post' || (e.e === 'miss' && e.close) || (e.e === 'save' && !!e.by && DIVES.includes(e.kind));
/** who sits there, null = the computer plays against itself */
const MODES: [string, Side[] | null][] = [['kimse yok', null], ['tek kişi', [0]], ['karşılıklı', [0, 1]]];
class Eyes {
  all: Won[] = []; lies: string[] = []; claims: string[] = []; words = 0; private S: Sim; readonly ears: Ear[]; private n = 0; private open: Won[] = []; /** the last ball that was won, if it was one of these */ private last: Won | null = null;
  constructor(S: Sim, seed: number) { this.S = S; this.ears = LANG.map((l, i) => new Ear(l, seed * 97 + i)); }
  /** right after every step of the match */
  step() {
    const S = this.S, b = S.ball, t = S.now; this.n++; for (const e of S.events.splice(0)) {
      if (e.e === 'kick' || e.e === 'steal') for (const w of this.open) if (e.p.team !== w.p.team) { w.lost = Math.min(w.lost, t); if (e.e === 'kick' && STRIKES.includes(e.kind) && S.lastShot?.by === e.p && t - S.lastShot.t < DT / 2) w.shot = Math.min(w.shot, t); } if (e.e === 'foul') for (const w of this.open) if (e.by === w.p) w.foul = true; if (telling(e)) for (const w of this.open) if (w.shot < Infinity) w.end = Math.min(w.end, t);
      const news = eventCalls(e, S); if (e.e === 'steal') {
        const { p } = e, foe = 1 - p.team; this.last = null; if (S.phase === 'play' && news.some((n) => n.as === 'stop')) { const has = b.owner?.team === p.team, ears = LANG.map((l, i) => new Ear(l, this.all.length * 7 + i)); this.last = { t, p, own: hyp(S.goalX(foe) - b.x, b.z), has, kept: has, leg: S.ps.some((q) => q.team === foe && q.state === 'kick' && !!q.kick && !q.kick.done), lost: Infinity, shot: Infinity, end: Infinity, foul: false, over: Infinity, ears, said: ears.map((q) => q.said) }; this.all.push(this.last); this.open.push(this.last); }
      }
      for (const q of this.everybody()) for (const n of news) q.spk.say(n);
    }
    for (const w of this.open) { const o = b.owner; if (o && o.team !== w.p.team) w.lost = Math.min(w.lost, t); if (o?.team !== w.p.team && t - w.t < 0.2) w.kept = false; if (S.phase !== 'play') w.over = Math.min(w.over, t); }
    for (const q of this.everybody()) { const s = q.tick(t, this.n), w = this.last ?? (s?.kind !== 'slide' ? this.open.at(-1) : null) /* "Slides in!" is said in midfield as well, the others only of these */; if (!s || !w || !PRAISE.includes(s.kind)) continue; this.words++; const where = `${s.text} ${(t - w.t).toFixed(2)} s sonra`; if (t >= w.lost) this.lies.push(where); if (!w.has && ENDED.includes(s.text)) this.claims.push(where); }
    this.open = this.open.filter((w) => t - w.t < 4.5);
  }
  private everybody() { return [...this.ears, ...this.open.flatMap((w) => w.ears)]; }
  /** what is left of it when it is over: without the commentators, what they still wanted to say would keep the whole match in memory */
  report(): Report { return { all: this.all.map((w) => ({ ...w, ears: [] })), lies: this.lies, claims: this.claims, words: this.words, torn: this.ears.reduce((n, q) => n + q.torn, 0) }; }
}
/** the same questions to every pile of matches. least = how many there have to be of each sort, 0 = it is not asked */
const judge = (name: string, pile: Report[], least: { soon: number; shots: number; won: number; loose: number; leg: number }) => {
  const all = pile.flatMap((r) => r.all), lies = pile.flatMap((r) => r.lies), claims = pile.flatMap((r) => r.claims), words = pile.reduce((n, r) => n + r.words, 0), torn = pile.reduce((n, r) => n + r.torn, 0), soon = all.filter((w) => w.lost - w.t < 0.6), calm = all.filter((w) => !w.foul && w.over - w.t > 0.5 && w.lost - w.t > 0.5);
  check(`${name}: vurdular, sürdürdüler ya da geri aldılarsa müdahale övülmüyor`, soon.length >= least.soon && !lies.length, `${all.length} müdahalenin ${soon.length} tanesinde 0.6 s içinde, ${words} söz${lies.length ? ', yanlış ' + some(lies) : ''}`); check(`${name}: top boştayken "bitti" demiyor, cümle binmiyor`, !claims.length && !torn, some(claims) || `${all.filter((w) => !w.has).length} kez top boşta kaldı`);
  LANG.forEach((l, k) => {
    const within = (w: Won, s: number) => w.said[k].some((x) => PRAISE.includes(x.kind) && x.t - w.t < s), ask = (what: string, q: Won[], n: number, share: number, ok: (w: Won) => boolean) => { if (!n) return; const yes = q.filter(ok).length; check(`${l}, ${name}: ${what}`, q.length >= n && yes >= q.length * share, part(yes, q.length)); };
    ask('savunmacıda kalan top: sözü hemen', calm.filter((w) => w.kept && !w.leg && w.own > 14), least.won, 0.9, (w) => within(w, RULES.stop.wait + 2.5 * DT)); ask('boşta kalıp rakibe geçmeyen top: sözü kaybolmuyor', calm.filter((w) => !w.has && !w.leg && w.own > 19 /* nearer than that there may be no time for any sentence */), least.loose, 0.8, (w) => within(w, 0.5));
    ask('rakibin bacağı boşa gitti: sözü kaybolmuyor', calm.filter((w) => w.leg && (w.has ? w.kept : w.own > 14)), least.leg, 0.8, (w) => within(w, 0.6)); ask('müdahaleye rağmen çıkan şutta susmuyor', all.filter((w) => w.shot - w.t < 0.7 && w.end - w.shot < 2), least.shots, 0.85, (w) => w.said[k].some((x) => x.t >= w.shot && x.t < w.end + 2.5 && !PRAISE.includes(x.kind)));
  });
};

// ---------------------------------------------------------------- 3. a boot goes in while the leg is on its way
{
  const pile: Report[] = []; for (const [k, [, seats]] of MODES.entries()) for (let i = 0; i < 1000; i++) {
    const S = new Sim({ half: 600, difficulty: 0.76, seed: 5000 + i, human: !!seats, seats: seats ?? undefined }, [0.8, 0.8]), R = new Rng(i * 17 + k), t = (i % 2) as Side, a = S.ps[t * 11 + 9], q = S.ps[(1 - t) * 11 + 2], b = S.ball, look = new Eyes(S, i), x = R.range(31, 39) * S.dir[t], z = R.range(-8, 8), at = R.int(2, 9), slides = R.chance(0.2); S.phase = 'play'; S.phaseT = 5; S.set = null; S.time = 100;
    for (const p of S.ps) [p.x, p.z] = S.anchor(p, x, z, p.team === t); Object.assign(a, { x, z, face: Math.atan2(S.goalX(t) - x, -z) }); S.putBall(x + Math.sin(a.face) * 0.5, z + Math.cos(a.face) * 0.5); S.gain(a); a.ownT = 1; S.sinceKick = 2;
    const from = a.face + R.range(1.1, 2.5) * R.pick([1, -1]), far = R.range(0.9, 1.6); Object.assign(q, { x: b.x + Math.sin(from) * far, z: b.z + Math.cos(from) * far, face: from + Math.PI }); for (const c of S.people.all) c.man = c.team === t ? a : q; S.events.length = 0; read(S); S.startKick(a, 'shot', R.range(0.45, 0.95), S.dir[t], R.range(0.5, 1) * R.pick([1, -1]), null); S.events.unshift({ e: 'trap', p: a });
    for (let n = 0; n < 330 && (n < 45 || look.all.length) && !(S.phase !== 'play' && S.phaseT > 2.5); n++) { if (n === at) { if (slides) S.slide(q); else S.poke(q, a, b.x - q.x, b.z - q.z); } S.step(DT, seats ? S.people.all.map(() => newInput()) : newInput()); look.step(); } pile.push(look.report());
  }
  judge('bacak havadayken', pile, { soon: 20, shots: 10, won: 0, loose: 0, leg: 20 });
}

// ---------------------------------------------------------------- 4. whole matches
/** somebody who goes for the ball, slides in more often than is good for him and shoots when he is near */
const hand = (seed: number) => {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 30; return (S: Sim, p: Pl, team: Side) => {
    const b = S.ball, own = b.owner === p, set = S.set?.taker === p, o = b.owner && b.owner.team !== team ? b.owner : null, near = o ? hyp(o.x - p.x, o.z - p.z) : 9, goal = hyp(S.goalX(team) - p.x, p.z); if (S.tick % 12 === 0) { const x = own || set ? S.dir[team] * 8 : (o ?? b).x + (o ?? b).vx * 0.3 - p.x, z = own || set ? (goal < 30 ? -p.z : 0) + R.range(-3, 3) : (o ?? b).z + (o ?? b).vz * 0.3 - p.z, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = R.chance(0.85); }
    if (--wait < 0 && !key) { const press = (k: BtnName, n: number) => { key = k; left = n; wait = n + 14; }; if (set) press(S.set!.kind === 'corner' ? 'lob' : 'pass', R.int(5, 22)); else if (own && goal < 25) press('shoot', R.int(10, 38)); else if (own && S.space(p.x, p.z, 1 - team) < 2.4 && R.chance(0.03)) press(R.pick(['pass', 'pass', 'through']), R.int(4, 16)); else if (near < 1.55 && R.chance(0.15)) press('tackle', 5); else if (near < 3 && R.chance(0.05)) press('slide', 3); }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.t = down && q.down ? q.t + DT : 0; q.down = down; } return I;
  };
};
/** one match from the first whistle to the last. told = the commentators listen */
const play = (seed: number, seats: Side[] | null, half: number, told = true) => {
  const S = new Sim({ half, difficulty: 0.76, seed, human: !!seats, seats: seats ?? undefined, style: STYLES[1 + (seed % 4)], draw: true }, [0.8, 0.8]), eyes = new Eyes(S, seed), H = [hand(seed + 300), hand(seed + 900)], none = newInput(); S.setPhase('kickoff');
  for (let i = 0; i < 40000 && S.phase !== 'full'; i++) { S.step(DT, seats ? S.people.all.map((c, k) => H[k](S, c.man, c.team)) : none); if (told) eyes.step(); else S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 6) S.afterGoal((1 - S.lastGoal) as Side); if (S.phase === 'half' && S.phaseT > 3) S.nextHalf(); } return { report: eyes.report(), end: digest(S) };
};
{
  /** of every sort. A ball that stays with the man who has won it is rare in front of a goal: 14 of each gave 8 of them, and judge() wants 15 */ const MATCHES = 72;
  const all: Report[] = []; for (const [mode, seats] of MODES) { const these = Array.from({ length: MATCHES }, (_, m) => play(47000 + m, seats, 110).report), won = these.flatMap((r) => r.all); console.log(`    ${mode}: ${these.length} maçta kale önünde ${won.length} müdahale, ${won.filter((w) => !w.has).length} kez top boşta, ${won.filter((w) => w.shot - w.t < 0.7).length} kez yine de şut`); all.push(...these); }
  judge('maçlar', all, { soon: 3, shots: 0, won: 15, loose: 4, leg: 0 }); const other = MODES.filter(([, seats]) => play(47100, seats, 60).end !== play(47100, seats, 60, false).end).map(([mode]) => mode); check('spiker dinlerken maç bit bit aynı', !other.length, other.join(', '));
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
