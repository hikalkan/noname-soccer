// node tools/savewood.ts - a shot off the gloves, off the frame and out for a corner was the keeper's work: he gets the word, not the bar it has left behind by then. The woodwork without him stays the woodwork, a ball that is still live keeps its excitement, and a goal goes before both. In either language, for either side
// 1. moments put up by hand, the first two with the times of the matches somebody heard  2. real shots at a real keeper, in the slow motion of app.ts, until it has happened often enough
import { readFileSync } from 'node:fs';
import { F } from '../src/game/field.ts';
import type { Pl, Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Ev } from '../src/game/types.ts';
import { BREATH, Commentator, RULES, eventCalls, type Index } from '../src/audio/commentator.ts';

type Lang = 'tr' | 'en'; const LANG: Lang[] = ['tr', 'en'], read = (f: string) => JSON.parse(readFileSync(new URL(`../public/assets/${f}.json`, import.meta.url), 'utf8')) as Index, IDX: Record<Lang, Index> = { tr: read('voice'), en: read('voice-en') };
const DT = 1 / 60, T0 = Date.now(), dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[], n = 3) => `${l.length}: ${l.slice(0, n).join(' | ')}`;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };
// by ear: it knows nothing of lines.ts and story.ts
const SAVED = ['save', 'save_big', 'tip_save', 'double_save', 'pen_saved'], WOOD = ['post', 'bar', 'wood_again'], /** not true of it: it went behind off the frame, and he has not kept it from anybody by holding it */ FALSE = ['Kornere çeldi!', 'Tipped round for a corner!', 'Kaleci takımını kurtardı!', 'Takımını kurtardı!', 'The keeper to the rescue!'];

interface Said { t: number; e: number; kind: string; text: string }
class Ear {
  t = 0; said: Said[] = []; torn = 0; readonly l: Lang; readonly spk: Commentator;
  constructor(l: Lang, seed: number) { this.l = l; this.spk = new Commentator(IDX[l], null, dice(seed)); this.spk.sides = ['red', 'white']; }
  hear(e: Ev, S: Sim, news = eventCalls(e, S)) { for (const n of news) this.spk.say(n); }
  tick() { this.t += DT; const q = this.spk.step(DT); if (!q) return; const { d, t: text } = IDX[this.l][q.kind][q.i], last = this.said.at(-1); if (last && this.t < last.e + BREATH - 0.02) this.torn++; this.said.push({ t: this.t, e: this.t + d, kind: q.kind, text }); }
  of(kinds: string[], from = -1) { return this.said.filter((s) => kinds.includes(s.kind) && s.t > from); }
  /** when he could open his mouth for something that happens at `t` and has to wait `w` */
  due(t: number, w: number) { const on = this.said.findLast((s) => s.t <= t && s.e > t); return Math.max(t + w, on ? on.e + BREATH : 0) + 0.05; }
  get words() { return this.said.map((s) => `${s.t.toFixed(2)} ${s.kind} "${s.text}"`).join(' '); }
}

/** a match that stands still: the ball is where the scene wants it, and what happens is heard in the order the match has for it */
class Scene {
  readonly S: Sim; readonly ear: Ear; readonly t: Side; readonly d: number; readonly gk: Pl; /** seconds: the last save, the last time the frame rang, the corner, the goal */ at = { save: 0, rang: 0, corner: 0, goal: 0 }; private men = 0;
  constructor(l: Lang, seed: number, team: Side, minute = 60) {
    const S = (this.S = new Sim({ half: 145, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8])); this.ear = new Ear(l, seed); this.t = team; this.d = S.dir[team]; this.gk = S.gk((1 - team) as Side); S.period = 2; S.time = ((minute - 45) / 45) * 145; S.score = [1, 0]; S.phase = 'play'; S.phaseT = 5; S.set = null;
    for (const p of S.ps) { p.x = p.idx ? 0 : -S.dir[p.team] * (F.HX - 0.6); p.z = p.idx ? p.idx * 3 - 18 : 0; } S.events.length = 0;
  }
  private tell(...ev: Ev[]) { for (const e of [...this.S.events.splice(0), ...ev]) this.ear.hear(e, this.S); return this; }
  wait(s: number) { const S = this.S; for (let i = 0; i < s - 1e-9; i += DT) { S.now += DT; S.phaseT += DT; if (S.phase === 'play') S.time += DT; this.ear.tick(); } return this; }
  /** he is in the middle of "Pozisyon var!" */
  talks() { this.ear.spk.say({ as: 'danger', lines: ['chance'], best: ['Pozisyon var!', 'Big chance!'] }); return this.wait(0.15); }
  shoots(from = 16, pen = false) { const { S, t, d } = this, p = S.ps[t * 11 + 8 + (this.men++ % 3)]; p.x = d * (F.HX - from); p.z = 1; S.shotFrom = from; S.shotHow = 'shot'; S.lastShot = { by: p, t: S.now }; Object.assign(S.ball, { x: p.x, y: 1, z: 1, vx: d * 25, vy: 1, vz: 0, owner: null, last: p, lastTeam: t, target: null, shot: { by: p, t: 0, on: true, fine: false, dist: from, pen } }); return this.tell({ e: 'kick', kind: 'shot', p, power: 0.6, hot: false }); }
  /** loop = high up, to come down on the frame later: nobody waits for that with open mouth */
  saves(kind: 'top' | 'tip' | 'mid' = 'top', loop = false) { const { S, d, gk } = this; this.at.save = this.ear.t; Object.assign(S.ball, { x: d * (F.HX - 1), y: 2.1, z: 1, vx: d * (loop ? 0.5 : 5), vy: loop ? 9 : 3, vz: 0, last: gk, lastTeam: gk.team, shot: null, owner: null }); return this.tell({ e: 'save', gk, caught: false, hot: false, by: S.lastShot!.by, kind }); }
  /** the frame rings: the ball goes on over it, or comes back */
  rings(back = false, bar = true, up = 1) { const { S, d } = this; this.at.rang = this.ear.t; Object.assign(S.ball, { x: d * (back ? F.HX - 0.6 : F.HX), y: bar ? F.GH + 0.1 : 1, z: bar ? 1 : F.GW + 0.1, vx: back ? -d * 9 : d * (up > 1 ? 0.3 : 3), vy: up, vz: 0 }); return this.tell({ e: 'post', hot: false, bar }); }
  /** it runs off his gloves across the goal, and a defender is all but at it. `cleared` = afterwards he has sent it away from there, or else towards his own net */
  spills() { const { S, t, d } = this, p = S.ps[(1 - t) * 11 + 4]; Object.assign(S.ball, { x: d * (F.HX - 2.4), y: 0.8, z: -1.1, vx: -d * 3, vy: 0, vz: -17 }); Object.assign(p, { x: d * (F.HX - 2.3), z: -1.8, vx: d * 2.5, vz: 2.7, cool: 0 }); return this; }
  pokes(cleared: boolean) { const { S, t, d } = this, p = S.ps[(1 - t) * 11 + 4]; p.cool = 0.35; Object.assign(S.ball, { last: p, lastTeam: p.team, vx: d * (cleared ? -12 : 9.7), vz: cleared ? -9 : 2 }); return this.tell({ e: 'touch', p, v: 8 }); }
  /** somebody else gets a foot to it */
  turns() { const { S, t } = this, p = S.ps[(1 - t) * 11 + 4]; S.ball.last = p; S.ball.lastTeam = p.team; return this.tell({ e: 'touch', p, v: 8 }); }
  out(kind: 'corner' | 'goalkick') { const { S, t, d } = this; this.at.corner = this.ear.t; S.dead(kind, (kind === 'corner' ? t : 1 - t) as Side, kind === 'corner' ? d * (F.HX - 0.35) : d * (F.HX - 5), kind === 'corner' ? F.HZ - 0.35 : 4); return this.tell(); }
  goal() { const { S, t, d } = this; this.at.goal = this.ear.t; Object.assign(S.ball, { x: d * (F.HX + 0.5), y: 0.5, z: 0.5 }); S.score[t]++; S.phase = 'goal'; S.phaseT = 0; return this.tell({ e: 'goal', team: t, by: S.lastShot!.by, own: false, hot: false, dist: S.shotFrom, how: 'shot', pen: false }); }
  /** the others have it, far from this goal */
  away() { const { S, t } = this, p = S.ps[(1 - t) * 11 + 6]; p.x = 0; Object.assign(S.ball, { x: 0, y: F.BALL, z: 1, vx: 0, vy: 0, vz: 0, owner: p, last: p, lastTeam: p.team }); return this; }
}
/** what is wrong with it, '' = nothing */
type Judge = (s: Scene) => string;
const keeper: Judge = ({ ear, at }) => { const k = ear.of(SAVED, at.save), [w] = k; return k.length !== 1 ? `${k.length} kez kaleci` : ear.of(WOOD, at.save).length ? 'eski direk sözü' : w.t > ear.due(at.corner, RULES.post.wait) ? 'geç' : ''; };
const wood: Judge = ({ ear, at }) => (ear.of(SAVED, at.rang).length ? 'kaleciye yazıldı' : ear.of(WOOD, at.rang).length !== 1 ? 'direk yok' : ear.of(WOOD, at.rang)[0].t > ear.due(at.rang, RULES.post.wait) ? 'geç' : '');
const CASES: [name: string, act: (s: Scene, n: number) => Scene, judge: Judge, minute?: number][] = [
  ['duyulan maç: söz sürerken eldiven, üst direk, korner', (s) => s.talks().shoots().wait(0.467).saves().wait(0.157).rings().wait(0.036).out('corner').wait(5), keeper],
  ['tarayıcıdaki vuruş: üçü 175 ms içinde', (s) => s.shoots(19).wait(0.6).saves().wait(0.1).rings().wait(0.075).out('corner').wait(5), keeper],
  ['yan direkten kornere', (s) => s.shoots(20).wait(0.5).saves('tip').wait(0.12).rings(false, false).wait(0.05).out('corner').wait(5), keeper], ['86. dakika, maç ortada', (s) => s.talks().shoots().wait(0.467).saves().wait(0.157).rings().wait(0.036).out('corner').wait(6), keeper, 86],
  ['penaltı: kaleci ve üst direk', (s) => s.shoots(11, true).wait(0.4).saves().wait(0.1).rings().wait(0.05).out('corner').wait(5), (s) => keeper(s) || (s.ear.of(['pen_saved']).length ? '' : 'penaltı değil')],
  ['ikinci kurtarış direkten kornere', (s) => s.shoots(15).wait(0.4).saves('mid').wait(1.5).shoots(8).wait(0.25).saves().wait(0.1).rings().wait(0.05).out('corner').wait(5), keeper],
  ['kurtarış çoktan söylendi: bir daha yok, eski direk de', (s) => s.shoots().wait(0.5).saves('top', true).wait(0.7).rings().wait(0.04).out('corner').wait(5), ({ ear, at }) => (ear.of(SAVED, at.save).length !== 1 || ear.of(SAVED, at.rang).length ? 'kurtarış bir kez değil' : ear.of(WOOD).length ? 'eski direk sözü' : ear.of(['corner']).length !== 1 ? 'korner yok' : '')],
  ['yalnız direk, auta', (s) => s.shoots().wait(0.6).rings().wait(0.04).out('goalkick').wait(5), wood], ['yalnız direk, savunmadan kornere', (s) => s.shoots().wait(0.6).rings(true).wait(0.2).turns().wait(0.2).out('corner').wait(5), wood],
  ['eldivenden direğe, sonra savunmadan kornere', (s) => s.shoots().wait(0.5).saves().wait(0.1).rings(true).wait(0.1).turns().wait(0.1).out('corner').wait(5), wood], ['önceki şutu kurtardı, bu yalnız direk', (s) => s.shoots().wait(0.5).saves('mid').wait(2.5).shoots(12).wait(0.4).rings().wait(0.04).out('corner').wait(5), wood],
  ['eldivenden direğe, top oyunda: canlı an duruyor', (s) => s.shoots().wait(0.5).saves().wait(0.12).rings(true).wait(0.3).away().wait(5), wood],
  ['eldivenden direğe, oradan ağlara: yalnız gol', (s, n) => s.shoots().wait(0.5).saves().wait(0.1).rings().wait(0.05 + (n % 5) * 0.03).goal().wait(5), ({ ear, at }) => { const g = ear.of(['goal'], at.goal)[0]; return !g || g.t > ear.due(at.goal, RULES.goal.wait) ? 'gol geç' : ear.of([...SAVED, ...WOOD]).length ? 'golden başka söz' : ''; }],
  ['eldivenden savunmacıya, ondan kendi ağlarına: kurtarış övülmeden gol', (s) => s.shoots(8).wait(1).saves('mid').spills().wait(0.3).pokes(false).wait(0.25).goal().wait(5), ({ ear, at }) => { const g = ear.of(['goal'], at.goal)[0]; return !g || g.t > at.goal + RULES.goal.wait + 0.05 ? 'gol geç' : ear.of(SAVED).length ? 'erken övgü' : ''; }],
  ['eldivenden savunmacıya, o uzaklaştırdı: kurtarışın sözü duruyor', (s) => s.shoots(8).wait(1).saves('mid').spills().wait(0.3).pokes(true).wait(0.3).away().wait(5), ({ ear, at }) => { const k = ear.of(SAVED, at.save); return k.length !== 1 ? `${k.length} kez kurtarış` : k[0].t > at.save + 0.45 ? 'geç' : ''; }],
  ['direkten dönen topa ikinci kurtarış', (s) => s.shoots().wait(0.5).saves().wait(0.1).rings(true).wait(0.9).shoots(7).wait(0.25).saves('mid').wait(0.6).away().wait(5), ({ ear, at }) => (ear.of(SAVED, at.save).length !== 1 ? 'ikinci kurtarış sessiz' : ear.of(WOOD, at.save).length ? 'eski direk sözü' : '')],
  ['direkten dik yukarı, korner geç geldi: başlayan söz bitiyor', (s) => s.shoots().wait(0.5).saves().wait(0.1).rings(false, true, 9).wait(0.6).out('corner').wait(6), ({ ear, at }) => (ear.of(WOOD, at.save).length !== 1 || ear.of(WOOD)[0].t > at.corner ? 'direk kesildi ya da eskidi' : ear.of(SAVED, at.save).length > 1 ? 'kurtarış iki kez' : '')],
];
const TIMES = 40; for (const l of LANG) for (const [name, act, judge, minute] of CASES) {
  const wrong: string[] = [], words = new Set<string>(); for (let n = 0; n < TIMES; n++) { const s = act(new Scene(l, n * 97 + 5, (n % 2) as Side, minute), n), { ear, at } = s, lie = ear.said.find((x) => FALSE.includes(x.text) && x.t > at.corner && at.corner > 0), sin = ear.torn ? 'cümleler biniyor' : lie ? `yanlış: ${lie.text}` : judge(s); if (sin) wrong.push(`${sin}: ${ear.words}`); for (const x of ear.of([...SAVED, ...WOOD], at.save)) words.add(x.text); }
  check(`${l}: ${name}`, !wrong.length, wrong.length ? some(wrong, 2) : [...words].slice(0, 6).join(' | '));
}

// ---------------------------------------------------------------- real shots: the match itself beats them away, against the frame and out
/** a hit holds the picture for a moment and slows it down, a sentence goes on */
const blow = (e: Ev): [number, number, number] | null => (e.e === 'post' ? [0.07, 0.5, 0.4] : e.e === 'save' && e.by ? [e.hot ? 0.12 : 0.05, 0, 0] : e.e === 'kick' && e.hot ? [0.11, 0.42, 0.32] : e.e === 'goal' ? [0.13, 1.1, 0.3] : null);
{
  const book = Object.fromEntries(LANG.map((l) => [l, { wrong: [] as string[], words: [] as string[], lag: [] as number[], behind: 0 }])), WANT = 8; let shots = 0, hits = 0, alone = 0; /* one in four hundred */ for (; shots < 4000 && hits < WANT; shots++) {
    const S = new Sim({ half: 600, difficulty: 0.76, seed: 31000 + shots, human: false }, [0.8, 0.8]), R = S.rng, b = S.ball, t = (shots % 2) as Side, d = S.dir[t], by = S.ps[t * 11 + 9], none = newInput(), ears = LANG.map((l, k) => new Ear(l, shots * 3 + k)); S.phase = 'play'; S.phaseT = 5; S.time = 100; S.set = null;
    for (const p of S.ps) if (p.idx && p !== by) [p.x, p.z] = S.anchor(p, d * 35, 0, p.team === t); S.events.length = 0; by.x = d * (F.HX - R.range(13, 24)); by.z = R.range(-9, 9); by.face = Math.atan2(S.goalX(t) - by.x, -by.z); b.x = by.x + Math.sin(by.face) * 0.5; b.z = by.z + Math.cos(by.face) * 0.5; S.gain(by); S.startKick(by, 'shot', R.range(0.5, 0.98), d, (R.chance(0.5) ? 1 : -1) * R.range(0.5, 1), null);
    let stop = 0, slow = 0, want = 1, pace = 1, acc = 0, saved = -1, rang = -1, over = -1, end = 9, clean = true, hands = false;
    for (let t = 0; t < end; t += DT) {
      if (stop > 0) { stop -= DT; pace = 0.03; } else { slow -= DT; pace += ((slow > 0 ? want : 1) - pace) * (1 - Math.exp(-DT * (slow > 0 ? 24 : 7))); }
      for (acc += pace; acc >= 1; acc--) { S.step(DT, none); for (const e of S.events.splice(0)) { const news = eventCalls(e, S), w = blow(e); if (w) [stop, slow, want] = w; for (const q of ears) q.hear(e, S, news); if (e.e === 'save') hands = true; if (e.e === 'save' && e.by && !e.caught && saved < 0) saved = t; else if (e.e === 'post') { if (rang < 0) rang = t; } else if (['touch', 'trap', 'kick', 'block', 'steal', 'save'].includes(e.e) && saved >= 0 && over < 0) clean = false; if (e.e === 'set' && over < 0) { over = e.kind === 'corner' ? t : 99; end = t + 4; } if (e.e === 'goal') end = Math.min(end, t); } }
      for (const q of ears) q.tick(); if (saved < 0 && rang < 0 && t > 2.5) break; if (over < 0 && t > 5) break;
    }
    if (!hands && rang >= 0) { alone++; for (const q of ears) if (q.of(SAVED).length) book[q.l].wrong.push(`${31000 + shots}, yalnız direk: ${q.words}`); } if (saved < 0 || rang < saved || over < rang || over === 99 || !clean) continue; hits++;
    for (const q of ears) { const B = book[q.l], k = q.of(SAVED, saved), w = q.of(WOOD, saved), early = w.some((x) => x.t <= over), sin = q.torn ? 'biniyor' : w.some((x) => x.t > over) ? 'eski direk sözü' : k.length > 1 ? 'iki kez' : !k.length && !early ? 'kaleci yok' : k[0] && !early && k[0].t > q.due(over, RULES.post.wait) ? 'geç' : k.some((x) => FALSE.includes(x.text) && x.t > over) ? 'yanlış söz' : ''; if (sin) B.wrong.push(`${31000 + shots}, ${sin}: ${q.words}`); if (early) B.behind++; if (k[0]) { B.words.push(k[0].text); B.lag.push(k[0].t - over); } }
  }
  for (const l of LANG) { const B = book[l]; check(`${l}: gerçek kaleciye şut, eldiven > direk > korner: kalecinin sözü`, hits >= WANT && !B.wrong.length, B.wrong.length ? some(B.wrong) : `${shots} şutta ${hits} kez, yalnız direk ${alone}; kornerden ${Math.min(...B.lag).toFixed(2)}..${Math.max(...B.lag).toFixed(2)} s sonra, direk sözü önce başlamış ${B.behind}: ${[...new Set(B.words)].join(' | ')}`); }
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
