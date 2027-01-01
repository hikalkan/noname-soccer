// node tools/voicecase.ts - two announcements that came at the wrong moment. "The last minutes" fell into an attack, because a defender had touched the ball, because he had only just finished another sentence or because a shot had gone wide before, and the added time could overtake them; and the red card came long after its picture, because a long word for the penalty stood before it
// 1. the moments, put up by hand  2. the matches of tools/callorder.ts in which it was heard, and others nobody has heard, with more voices
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Pl } from '../src/game/types.ts';
import { BREATH, Commentator, OLD, RULES, eventCalls, type Index, type News } from '../src/audio/commentator.ts';

type Lang = 'tr' | 'en'; const LANG: Lang[] = ['tr', 'en'], read = (f: string) => JSON.parse(readFileSync(new URL(`../public/assets/${f}.json`, import.meta.url), 'utf8')) as Index, IDX: Record<Lang, Index> = { tr: read('voice'), en: read('voice-en') };
const DT = 1 / 60, SLACK = 0.05, T0 = Date.now(), hyp = Math.hypot, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[]) => `${l.length}: ${l.slice(0, 4).join(' | ')}`;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };
/** it burns in front of a goal, by the ball alone */
const hot = (S: Sim) => S.phase === 'play' && S.ball.owner?.idx !== 0 && Math.abs(S.ball.x) > F.HX - 24 && Math.abs(S.ball.z) < F.BOXZ;
/** the longest word for a penalty he comes to late, with a red card behind it */
const SHORT = 1.2;

interface Said { t: number; e: number; kind: string; text: string; hot: boolean }
/** one commentator with a clock */
class Ear {
  t = 0; said: Said[] = []; torn = 0; readonly l: Lang; readonly spk: Commentator;
  constructor(l: Lang, seed: number) { this.l = l; this.spk = new Commentator(IDX[l], null, dice(seed)); this.spk.sides = ['red', 'white']; }
  hear(news: readonly News[]) { for (const n of news) this.spk.say(n); }
  tick(S: Sim) { this.t += DT; const q = this.spk.step(DT); if (!q) return; const { d, t: text } = IDX[this.l][q.kind][q.i], last = this.said.at(-1); if (last && this.t < last.e + BREATH - 0.02) this.torn++; this.said.push({ t: this.t, e: this.t + d, kind: q.kind, text, hot: hot(S) }); }
  first(kind: string, from: number, till = Infinity) { return this.said.find((s) => s.kind === kind && s.t > from && s.t < till); }
  /** the latest a red card may come whose picture is there at `at`: behind what he is saying, and behind the penalty */
  due(at: number) { const cur = this.said.find((s) => s.t <= at && s.e > at), pen = this.first('penalty', at, at + 9), red = this.first('red_card', at, at + 9), free = cur ? cur.e + BREATH : 0; return pen && red && pen.t < red.t ? Math.max(cur ? free + SHORT : pen.e, 0) + BREATH + SLACK : Math.max(at + RULES.red.wait, free) + SLACK; }
  get words() { return this.said.map((s) => `${s.t.toFixed(1)} ${s.text}`).join(' ') || 'sessiz'; }
}

// ---------------------------------------------------------------- 1. the moments
/** the second half at 1-1. The ball is at the feet of number 9 in front of the goal of the others, everybody else far away */
class Scene {
  S = new Sim({ half: 145, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]); ear: Ear;
  constructor(l: Lang, seed: number) { const S = this.S; this.ear = new Ear(l, seed); S.period = 2; S.time = 138; S.score = [1, 1]; S.phase = 'play'; S.phaseT = 5; S.set = null; for (const p of S.ps) { p.x = p.idx ? -10 * S.dir[0] : -S.dir[p.team] * (F.HX - 0.6); p.z = p.idx * 4 - 20; } this.ball(9, 40); S.events.length = 0; }
  /** x m towards the goal the first team attacks: at his feet, or nobody has it */
  ball(id: number | null, x: number, z = 2) { const S = this.S, p = id === null ? null : S.ps[id], d = S.dir[0]; if (p) { p.x = x * d; p.z = z; } Object.assign(S.ball, { x: x * d, y: F.BALL, z, vx: 0, vy: 0, vz: 0, owner: p, target: null, shot: null }, p ? { last: p, lastTeam: p.team } : {}); return this; }
  tell(e: object) { this.ear.hear(eventCalls(e as Ev, this.S)); return this; }
  wait(s: number) { for (let i = 0; i < s - 1e-9; i += DT) { this.S.now += DT; this.S.phaseT += DT; this.ear.tick(this.S); } return this; }
  /** the last minute begins */
  minute() { this.S.lastMinute = true; return this.tell({ e: 'lastminute' }); }
  /** a penalty and a red card at one whistle. Without the scenes of app.ts it names both at once */
  whistle() { const S = this.S, by = S.ps[14], on = S.ps[9]; S.rules.cards.push({ p: by, c: 2, second: false }); S.foul = { by, on, sev: 0.9, t: S.now }; S.shown = 2; S.emit({ e: 'foul', by, on, why: 'foul', sev: 0.9 }); S.dead('penalty', 0, S.goalX(0) - S.dir[0] * F.SPOT, 0, 'foul'); for (const e of S.events.splice(0)) this.tell(e); this.ear.spk.say('penalty'); this.ear.spk.say('red'); return this; }
}
const TIMES = 40, often = (l: Lang, act: (seed: number) => [ok: boolean, scene: Scene]) => Array.from({ length: TIMES }, (_, i) => act(i * 97 + 5)).flatMap(([ok, s]) => (ok && !s.ear.torn ? [] : [s.ear.words]));
for (const l of LANG) {
  const c = (name: string, wrong: string[], got: unknown = '') => check(`${l}: ${name}`, !wrong.length, wrong.length ? some(wrong) : got), once = (s: Scene, from: number, till: number) => { const k = s.ear.said.filter((x) => x.kind === 'final_minutes'); return k.length === 1 && k[0].t >= from && k[0].t < till; };
  const late: number[] = [], pens = new Set<string>();
  c('penaltı ve kırmızı, sözü ağzındayken: penaltı kısa, kart hemen arkasından', often(l, (n) => { const s = new Scene(l, n); s.tell({ e: 'trap', p: s.S.ps[9] }).wait(0.2); const at = s.ear.t; s.whistle().wait(9); const [a, b, r] = s.ear.said; if (r) late.push(r.t - at); return [s.ear.said.length === 3 && a.t < at && a.e > at && b.kind === 'penalty' && r.kind === 'red_card' && r.t <= s.ear.due(at), s]; }), `kart en geç ${Math.max(...late).toFixed(2)} s`);
  c('penaltı ve kırmızı, sessizken: sırayla ve vaktinde', often(l, (n) => { const s = new Scene(l, n).whistle().wait(9), [a, b] = s.ear.said; pens.add(a?.text); return [s.ear.said.map((x) => x.kind).join() === 'penalty,red_card' && a.t < 0.6 && b.t < 2.6, s]; })); check(`${l}: sessizken penaltının sözü değişiyor`, pens.size > 1, [...pens].join(' | '));
  c('son dakika, savunmacı topu alıp yine kaptırıyor: top uzaklaşınca', often(l, (n) => { const s = new Scene(l, n).ball(null, 40).minute().wait(4.2).ball(14, 36).wait(0.7).ball(null, 38).wait(0.7).ball(6, 0).wait(5); return [once(s, 5.6, 5.8), s]; }));
  c('son dakika, sabrı başka söz sürerken bitiyor: yine top uzaklaşınca', often(l, (n) => { const s = new Scene(l, n).ball(null, 34, 6).minute().wait(5.2).tell({ e: 'post', hot: false }).wait(2.3), busy = s.ear.said.map((x) => x.kind).join(); s.ball(6, 0).wait(5); return [/^(post|bar)$/.test(busy) && once(s, 7.5, 7.5 + 0.4), s]; }));
  c('son dakika beklerken uzatma başlıyor: ikisi de, sırayla', often(l, (n) => { const s = new Scene(l, n).ball(null, 34, 6).minute().wait(3); s.S.time = s.S.len; s.tell({ e: 'added', n: 2 }).wait(3.6).ball(6, 0).wait(8); return [once(s, 6.6, 6.8) && s.ear.said.map((x) => x.kind).filter((k) => /^(final_minutes|added_time)$/.test(k)).join() === 'final_minutes,added_time', s]; }));
  c('son dakika beklerken şut auta gidiyor, oyun hemen sürüyor: yine top uzaklaşınca', often(l, (n) => { const s = new Scene(l, n).ball(null, 34, 6).minute().wait(1.5); s.ear.spk.say({ as: 'miss', lines: ['near_miss'] }); s.wait(3.5).ball(6, 0).wait(5); return [s.ear.said[0].kind === 'near_miss' && once(s, 5, 5.2), s]; }));
  c('son dakika, süresi başka söz ağzındayken doluyor: hemen arkasından', often(l, (n) => { const s = new Scene(l, n).ball(null, 34, 6).minute().wait(5.2).tell({ e: 'post', hot: false }).wait(2.8).tell({ e: 'post', hot: false }).wait(8), ring = s.ear.said.filter((x) => /^(post|bar)$/.test(x.kind)).at(-1)!; return [ring.t > 8 && ring.e > RULES.last.wait + OLD && once(s, ring.e, ring.e + BREATH + SLACK), s]; }));
  c('son dakika, tehlike hiç bitmiyor: yine de bir kez söylüyor', often(l, (n) => { const s = new Scene(l, n).ball(null, 34, 6).minute().wait(14); return [once(s, 5, OLD), s]; }));
}

// ---------------------------------------------------------------- 2. whole matches
/** the hands of tools/callorder.ts: so these are its matches */
const hand = (seed: number) => {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 30; return (S: Sim, p: Pl, team: Side) => {
    const b = S.ball, own = b.owner === p, set = S.set?.taker === p, o = b.owner && b.owner.team !== team ? b.owner : null, near = o ? hyp(o.x - p.x, o.z - p.z) : 9, goal = hyp(S.goalX(team) - p.x, p.z); if (S.tick % 12 === 0) { const x = own || set ? S.dir[team] * 8 : (o ?? b).x - p.x, z = own || set ? (goal < 30 ? -p.z : 0) + R.range(-3, 3) : (o ?? b).z - p.z, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = R.chance(0.85); }
    if (--wait < 0 && !key) { const press = (k: BtnName, n: number) => { key = k; left = n; wait = n + 14; }; if (set) press(S.set!.kind === 'corner' ? 'lob' : 'pass', R.int(5, 22)); else if (own && goal < 22) press('shoot', R.int(16, 38)); else if (own && R.chance(0.02)) press(R.pick(['pass', 'pass', 'through']), R.int(4, 16)); else if (near < 3.2 && R.chance(0.12)) press('slide', 3); }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.t = down && q.down ? q.t + DT : 0; q.down = down; } return I;
  };
};
/** the scenes of app.ts between a whistle and the restart, as tools/callorder.ts has them: the match waits for them, so without them it would be another one. `cinema` off: there are none, and the red card is named at once */
class Scenes {
  private cuts: { d: number; t: number; red: boolean }[] = []; private S: Sim; private cinema: boolean; private rnd: () => number; private show: () => void;
  constructor(S: Sim, cinema: boolean, rnd: () => number, show: () => void) { this.S = S; this.cinema = cinema; this.rnd = rnd; this.show = show; }
  private cut(d: number, red = false) { if (this.cinema) this.cuts.push({ d, t: 0, red }); else if (red) this.show(); }
  see(e: Ev) {
    const S = this.S, pen = S.set?.kind === 'penalty'; if (S.so) return;
    if (e.e === 'foul' && S.phase === 'dead' && (e.sev > 0.62 || pen || S.shown)) { this.cut(1.55); if (S.shown && (e.sev > 0.72 || this.rnd() < 0.45)) this.cut(2.3); if (pen || S.shown === 2) this.cut(2.7); }
    if (e.e === 'set' && e.kind === 'penalty') this.cut(1.9); if (e.e === 'card') this.cut(e.card === 2 ? 3.1 : 2.2, e.card === 2); if (e.e === 'offside') this.cut(3.1);
  }
  step() { const S = this.S, c = this.cuts[0]; if (!c) return; if (S.phase !== 'dead') { this.cuts.length = 0; return; } S.phaseT = 0; if (!c.t && c.red) this.show(); c.t += DT; if (c.t >= c.d) { this.cuts.shift(); if (!this.cuts.length) S.phaseT = 1.05; } }
}
/** two who slide in too often, or the computer alone; m = the place of the match in its row, that is where the style and the scenes come from */
interface Match { seed: number; m: number; people: boolean }
const VOICES = 24, HEARD: Match[] = [[88023, false], [88034, false], [93000, true], [93029, true], [93034, true], [93037, true]].map(([seed, people]) => ({ seed, people, m: (seed as number) % 1000 })) as Match[], OTHERS: Match[] = Array.from({ length: 24 }, (_, m) => ({ seed: 97000 + m, m, people: m % 3 > 0 }));
for (const [name, list, least] of [['duyulan maçlar', HEARD, 6], ['başka maçlar', OTHERS, 15]] as [string, Match[], number][]) {
  const book = Object.fromEntries(LANG.map((l) => [l, { clock: [] as number[], /** the one that came latest, with all he said meanwhile */ last: '', /** the added time came before it */ turned: [] as string[], inside: [] as string[], lost: [] as string[], red: [] as number[], late: [] as string[], torn: 0 }]));
  for (const { seed, m, people } of list) {
    const S = new Sim({ half: people ? 80 : 145, difficulty: 0.76, seed, human: people, seats: people ? [0, 1] : undefined, draw: true, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), ears = LANG.flatMap((l, i) => Array.from({ length: VOICES }, (_, v) => new Ear(l, seed * 3 + v * 131 + i))), H = [hand(seed), hand(seed + 7)], none = newInput(), clocks: number[] = [], reds: number[] = [], show = new Scenes(S, m % 5 !== 4, dice(seed), () => { reds.push(t); for (const q of ears) q.spk.say('red'); }); let t = 0;
    const tick = () => { t += DT; for (const q of ears) q.tick(S); }, wait = (s: number) => { for (let i = 0; i < s; i += DT) tick(); };
    S.setPhase('kickoff'); while (t < 1500 && S.phase !== 'full') {
      show.step(); S.step(DT, people ? S.people.all.map((c, k) => H[k](S, c.man, c.team)) : none); const ev = S.events.splice(0); for (const e of ev) { const news = eventCalls(e, S); for (const q of ears) q.hear(news); if (e.e === 'lastminute') clocks.push(t); }
      for (const e of ev) show.see(e); tick(); if (S.phase === 'goal' && S.phaseT > 1) { wait(9); S.afterGoal((1 - S.lastGoal) as Side); } if (S.phase === 'half') { wait(5); S.nextHalf(); }
    }
    wait(3); for (const q of ears) {
      const B = book[q.l]; B.torn += q.torn; for (const at of clocks) { const s = q.first('final_minutes', at, at + 12); if (s) { if (s.t - at > Math.max(...B.clock)) B.last = `tohum ${seed}: ${q.said.filter((x) => x.e > at && x.t <= s.t).map((x) => `${(x.t - at).toFixed(1)} ${x.text}`).join(' ')}`; B.clock.push(s.t - at); if (q.first('added_time', at, s.t)) B.turned.push(`tohum ${seed}`); if (s.hot) B.inside.push(`tohum ${seed}, ${(s.t - at).toFixed(2)} s`); } else if (!q.said.some((x) => x.t > at && x.t < at + OLD + 2 && /^(goal|full_time|penalty)/.test(x.kind))) B.lost.push(`tohum ${seed}`); }
      for (const at of reds) { const s = q.first('red_card', at, at + 9); if (s) B.red.push(s.t - at); if (!s || s.t > q.due(at)) B.late.push(`tohum ${seed}, ${s ? (s.t - at).toFixed(2) + ' s' : 'yok'}`); }
    }
  }
  for (const l of LANG) {
    const B = book[l], c = (what: string, ok: boolean, got: unknown) => check(`${l}: ${name}, ${VOICES} spiker: ${what}`, ok, got);
    c('son dakika yanan atağın içinde değil, unutulmuyor', B.clock.length >= least && B.inside.length <= B.clock.length * 0.03 && !B.lost.length, `${B.clock.length} kez, en geç ${Math.max(...B.clock).toFixed(2)} s (${B.last}), atağın içinde ${some(B.inside)}, unutulan ${some(B.lost)}`);
    c('uzatma son dakikanın önüne geçmiyor', !B.turned.length, some(B.turned)); c('kırmızı kaybolmuyor, sırası gelir gelmez', B.red.length >= least && !B.late.length, `${B.red.length} kez, en geç ${Math.max(...B.red).toFixed(2)} s, geç kalan ${some(B.late)}`); c('cümle binmiyor', !B.torn, B.torn);
  }
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
