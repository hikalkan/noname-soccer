// node tools/clockcheck.ts - the added time of a match that hangs on one goal: he does not begin to announce it when the goal could fall before he is through, and he does not forget it either
// 1. a match that stands still, with the ball where it burns  2. whole matches of two people, the ones in which it was heard
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Pl } from '../src/game/types.ts';
import { BREATH, Commentator, eventCalls, type Index, type News } from '../src/audio/commentator.ts';
import type { Colour } from '../src/audio/lines.ts';

type Lang = 'tr' | 'en'; const LANG: Lang[] = ['tr', 'en'], read = (f: string) => JSON.parse(readFileSync(new URL(`../public/assets/${f}.json`, import.meta.url), 'utf8')) as Index, IDX: Record<Lang, Index> = { tr: read('voice'), en: read('voice-en') };
const DT = 1 / 60, T0 = Date.now(), hyp = Math.hypot, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[]) => `${l.length}: ${l.slice(0, 4).join(' | ')}`;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

interface Said { t: number; e: number; kind: string; text: string }
/** a goal, how long he took to call it, and what he said last before it */
interface Goal { t: number; lag: number; before?: Said }
/** one commentator with a clock */
class Ear {
  t = 0; said: Said[] = []; goals: Goal[] = []; torn = 0; readonly l: Lang; readonly spk: Commentator;
  constructor(l: Lang, seed: number, sides: readonly [Colour, Colour] | null = null) { this.l = l; this.spk = new Commentator(IDX[l], null, dice(seed)); this.spk.sides = sides; }
  hear(news: readonly News[]) { for (const n of news) { if (n.as === 'goal') this.goals.push({ t: this.t, lag: Infinity, before: this.said.at(-1) }); this.spk.say(n); } }
  tick(dt: number) {
    this.t += dt; const q = this.spk.step(dt); if (!q) return null; const { d, t: text } = IDX[this.l][q.kind][q.i], last = this.said.at(-1), g = this.goals.at(-1), s = { t: this.t, e: this.t + d, kind: q.kind, text }; if (last && this.t < last.e + BREATH - 0.001) this.torn++;
    this.said.push(s); if (g?.lag === Infinity && q.kind.startsWith('goal')) g.lag = this.t - g.t; return s;
  }
  get added() { return this.said.filter((s) => s.kind === 'added_time'); }
  get words() { return this.said.map((s) => `${s.t.toFixed(1)} ${s.text}`).join(' ') || 'sessiz'; }
}

// ---------------------------------------------------------------- 1. a match that stands still
/** the added time begins now, at 1-1 */
class Scene {
  S = new Sim({ half: 145, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]); ear: Ear;
  constructor(l: Lang, seed: number) { const S = this.S; this.ear = new Ear(l, seed); S.period = 2; S.time = S.len; S.score = [1, 1]; S.lastMinute = true; S.phase = 'play'; S.phaseT = 5; S.set = null; for (const p of S.ps) { p.x = p.idx ? 0 : -S.dir[p.team] * (F.HX - 0.6); p.z = p.idx ? p.idx * 2 - 10 : 0; } S.events.length = 0; }
  tell(e: object) { this.ear.hear(eventCalls(e as Ev, this.S)); return this; }
  wait(s: number) { for (let i = 0; i < s - 1e-9; i += DT) { this.S.now += DT; this.S.phaseT += DT; this.ear.tick(DT); } return this; }
  /** he stands d metres from the goal he attacks, with the ball at his feet or loose a step in front of him */
  ball(id: number, d: number, loose = false) { const S = this.S, p = S.ps[id], e = S.dir[p.team]; p.x = (F.HX - d) * e; p.z = 1; Object.assign(S.ball, { x: p.x + (loose ? e : 0), y: F.BALL, z: 1, vx: 0, vy: 0, vz: 0, owner: loose ? null : p, last: p, lastTeam: p.team, target: null, shot: null }); return this; }
  begin() { return this.tell({ e: 'added', n: 2 }); }
  goal(id: number) { const S = this.S, by = S.ps[id]; S.score[by.team]++; S.phase = 'goal'; S.phaseT = 0; S.ball.owner = null; return this.tell({ e: 'goal', team: by.team, by, own: false, hot: false, dist: 12, how: 'shot', pen: false }); }
}
const TIMES = 24, often = (l: Lang, act: (seed: number) => [ok: boolean, scene: Scene]) => Array.from({ length: TIMES }, (_, i) => act(i * 97 + 5)).flatMap(([ok, s]) => (ok && !s.ear.torn ? [] : [s.ear.words]));
for (const l of LANG) {
  const c = (name: string, wrong: string[]) => check(`${l}: ${name}`, !wrong.length, wrong.length ? some(wrong) : ''), once = (s: Scene, from: number, till: number) => s.ear.added.length === 1 && s.ear.added[0].t >= from && s.ear.added[0].t < till;
  c('top orta sahada: hemen, bir kez', often(l, (n) => { const s = new Scene(l, n).ball(6, 50).begin().wait(12); return [once(s, 0, 1), s]; }));
  // so near that not even the shortest take is over in time. From further out a short one is, and he may say it
  for (const [name, id, d, loose] of [['top forvetin önünde boşta', 9, 10, true], ['top forvetin ayağında', 20, 12, false]] as const) {
    c(`${name}, gol ne zaman düşerse düşsün vaktinde`, [1, 2, 3, 3.4, 3.6, 3.8, 4, 4.4, 5, 6, 7].flatMap((at) => often(l, (n) => { const s = new Scene(l, n).ball(id, d, loose).begin().wait(at).goal(id).wait(8); return [s.ear.goals[0].lag < 1 && s.ear.added.every((x) => x.t < s.ear.goals[0].t), s]; })));
    c(`${name}, sonra uzaklaşıyor: uzatma unutulmuyor`, [1, 2, 3, 4, 5, 6, 7].flatMap((at) => often(l, (n) => { const s = new Scene(l, n).ball(id, d, loose).begin().wait(at).ball(6, 50).wait(6); return [once(s, at, at + 0.2), s]; })));
    c(`${name}, düdük çalıyor: uzatma artık haber değil`, [2, 4, 6].flatMap((at) => often(l, (n) => { const s = new Scene(l, n).ball(id, d, loose).begin().wait(at); s.S.phase = 'full'; s.tell({ e: 'phase', p: 'full' }).wait(8); return [!s.ear.added.length && s.ear.said[0]?.kind === 'full_time', s]; })));
  }
  c('tehlike gelip gidiyor: ilk nefeste söylüyor', often(l, (n) => { const s = new Scene(l, n).ball(9, 12).begin(); for (let i = 0; i < 4; i++) s.wait(1.5).ball(6, 50).wait(0.5).ball(9, 12); return [once(s, 1.5, 2), s]; }));
}

// ---------------------------------------------------------------- 2. whole matches, with the slow motion of app.ts
const blow = (e: Ev): [number, number, number] | null => (e.e === 'post' ? [0.07, 0.5, 0.4] : e.e === 'save' && e.by ? [e.hot ? 0.12 : 0.05, 0, 0] : e.e === 'kick' && e.hot ? [0.11, 0.42, 0.32] : e.e === 'goal' ? [0.13, 1.1, 0.3] : null);
/** somebody at the buttons, the same as in tools/latecall.ts: so these are its matches */
const hand = (seed: number) => {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 20; return (S: Sim, p: Pl, team: Side) => {
    const b = S.ball, own = b.owner === p, set = S.set?.taker === p, goal = hyp(S.goalX(team) - p.x, p.z); if (S.tick % 10 === 0) { const x = own || set ? S.dir[team] * 7 : b.x + b.vx * 0.25 - p.x, z = own || set ? (goal < 28 ? -p.z * 0.6 : 0) + R.range(-4, 4) : b.z + b.vz * 0.25 - p.z, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = R.chance(0.7); }
    const press = (k: BtnName, n: number) => { key = k; left = n; wait = n + 16; }; if (--wait < 0 && !key) { if (set) press(S.set!.kind === 'corner' ? 'lob' : goal < 26 ? 'shoot' : 'pass', R.int(6, 24)); else if (own && goal < 24) press('shoot', R.int(12, 34)); else if (own && R.chance(0.025)) press(R.pick(['pass', 'through', 'lob', 'pass']), R.int(4, 20)); else if (!own && Math.abs(b.x - S.goalX(team)) < 16 && b.y > 0.6) press('shoot', 14); else if (b.owner && b.owner.team !== team && hyp(b.x - p.x, b.z - p.z) < 2) press(R.pick(['tackle', 'tackle', 'slide']), 4); }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.t = down && q.down ? q.t + DT : 0; q.down = down; } return I;
  };
};
const MATCHES = 40, VOICES = 4, book = Object.fromEntries(LANG.map((l) => [l, { goals: 0, late: [] as string[], blocked: [] as string[], asked: 0, told: [] as number[], beaten: 0, lost: [] as string[], lies: [] as string[], torn: 0 }]));
for (let m = 0; m < MATCHES; m++) {
  const seed = 860000 + m, S = new Sim({ half: 110, difficulty: 0.76, seed, human: true, seats: [0, 1], draw: true, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), sides = ([['blue', 'yellow'], null, ['black', 'orange']] as const)[m % 3], ears = LANG.flatMap((l, i) => Array.from({ length: VOICES }, (_, v) => new Ear(l, seed * 3 + v * 131 + i, sides))), H = [hand(seed), hand(seed + 7)];
  let t = 0, stop = 0, slow = 0, want = 1, pace = 1, acc = 0, begun = -1, ended = -1, scored = false; const tick = () => { t += DT; for (const e of ears) { const s = e.tick(DT); if (s?.kind === 'added_time' && (S.time < S.len || !['play', 'dead', 'setpiece'].includes(S.phase))) book[e.l].lies.push(`${s.text} (tohum ${seed}, ${S.phase})`); } }, wait = (s: number) => { for (let i = 0; i < s; i += DT) tick(); };
  S.setPhase('kickoff'); while (t < 1500 && S.phase !== 'full') {
    if (stop > 0) { stop -= DT; pace = 0.03; } else { slow -= DT; pace += ((slow > 0 ? want : 1) - pace) * (1 - Math.exp(-DT * (slow > 0 ? 24 : 7))); }
    for (acc += pace; acc >= 1; acc--) { S.step(DT, S.people.all.map((c, k) => H[k](S, c.man, c.team))); for (const e of S.events.splice(0)) { const news = eventCalls(e, S), b = blow(e); for (const x of ears) x.hear(news); if (b) [stop, slow, want] = b; if (news.some((n) => n.as === 'crunch')) begun = t; if (begun >= 0 && ended < 0 && (e.e === 'goal' || S.phase === 'full')) { ended = t; scored = e.e === 'goal'; } } }
    tick(); if (S.phase === 'goal' && S.phaseT > 1) { wait(12); S.afterGoal((1 - S.lastGoal) as Side); } if (S.phase === 'half') { wait(5); S.nextHalf(); }
  }
  wait(4); for (const e of ears) {
    const B = book[e.l]; B.torn += e.torn; B.goals += e.goals.length; for (const g of e.goals) if (!(g.lag < 1)) { const what = `${g.lag.toFixed(2)} s, tohum ${seed}: "${g.before?.text}"`; B.late.push(what); if (g.before?.kind === 'added_time') B.blocked.push(what); }
    if (begun < 0) continue; B.asked++; const s = e.added.find((x) => x.t > begun); if (s) B.told.push(s.t - begun); else if (scored) B.beaten++; else B.lost.push(`tohum ${seed}, düdük ${(ended - begun).toFixed(1)} s sonra`);
  }
}
for (const l of LANG) {
  const B = book[l], c = (name: string, ok: boolean, got: unknown) => check(`${l}: ${MATCHES} maç, ${VOICES} spiker: ${name}`, ok, got);
  c('uzatma ilanı hiçbir golü bekletmiyor, söz kesilmiyor', B.goals > 50 && !B.blocked.length && !B.torn, B.blocked.length ? some(B.blocked) : `ilk saniyede ${B.goals - B.late.length}/${B.goals}${B.late.length ? `, başka sözden geç kalan ${some(B.late)}` : ''}`);
  c('ilan kaybolmuyor: ya söylendi ya gol geldi', B.asked > 20 && B.lost.length <= B.asked * 0.02, `${B.told.length}/${B.asked} söylendi, en geç ${Math.max(...B.told).toFixed(1)} s, ${B.beaten} kez gol önce geldi${B.lost.length ? `, düdüğe kalan ${some(B.lost)}` : ''}`); c('yalnız uzatma oynanırken', !B.lies.length, B.lies.length ? some(B.lies) : '');
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
