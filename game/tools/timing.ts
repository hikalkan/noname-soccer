// node tools/timing.ts [tr|en] - how soon is a goal called, and what was he still saying when it was not? The matches of tools/commentator.ts and others it does not know, each with several commentators, so that one lucky choice of words proves nothing
import { readFileSync } from 'node:fs';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev } from '../src/game/types.ts';
import { BREATH, Commentator, eventCalls, type Index, type News } from '../src/audio/commentator.ts';
import type { Colour } from '../src/audio/lines.ts';

type Lang = 'tr' | 'en'; const FILE: Record<Lang, string> = { tr: 'voice', en: 'voice-en' }, ALL: Lang[] = ['tr', 'en'], LANG = ALL.filter((l) => !process.argv[2] || l === process.argv[2]); if (!LANG.length) throw new Error(`dil yok: ${process.argv[2]}`);
/** [first seed, matches, commentators for each] */
const SERIES = [[4000, 40, 8], [70000, 80, 4]] as const, DT = 1 / 60, I = newInput(), dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296;
/** the slow motion of app.ts */
const blow = (e: Ev): [number, number, number] | null => (e.e === 'post' ? [0.07, 0.5, 0.4] : e.e === 'save' && e.by ? [e.hot ? 0.12 : 0.05, 0, 0] : e.e === 'kick' && e.hot ? [0.11, 0.42, 0.32] : e.e === 'goal' ? [0.13, 1.1, 0.3] : null);
interface Said { t: number; e: number; kind: string; text: string; as: string }
/** a goal: when it fell, after how long he called it, what he had said last, and how long before it the shot was */
interface Goal { t: number; lag: number; before?: Said; shot: number }
/** one commentator in one match */
class Ear {
  spk: Commentator; t = 0; said: Said[] = []; goals: Goal[] = []; torn = 0; private ix: Index; private sort: Record<string, string> = {};
  constructor(ix: Index, seed: number, sides: readonly [Colour, Colour] | null) { this.ix = ix; this.spk = new Commentator(ix, null, dice(seed)); this.spk.sides = sides; }
  hear(news: readonly News[], shot: number) { for (const n of news) { for (const x of [n, ...(n.then ?? [])]) for (const k of x.lines) this.sort[k] = x.as; if (n.as === 'goal') this.goals.push({ t: this.t, lag: Infinity, before: this.said.at(-1), shot: this.t - shot }); this.spk.say(n); } }
  tick() {
    this.t += DT; const q = this.spk.step(DT); if (!q) return; const { d, t: text } = this.ix[q.kind][q.i], last = this.said.at(-1), g = this.goals.at(-1); if (last && this.t < last.e + BREATH - 0.02) this.torn++;
    this.said.push({ t: this.t, e: this.t + d, kind: q.kind, text, as: this.sort[q.kind] ?? this.sort[q.kind.slice(0, q.kind.lastIndexOf('_'))] }); if (g?.lag === Infinity && (q.kind === 'goal' || q.kind === 'goal_long')) g.lag = this.t - g.t;
  }
}
const IX = LANG.map((l) => JSON.parse(readFileSync(new URL(`../public/assets/${FILE[l]}.json`, import.meta.url), 'utf8')) as Index), ears = LANG.map(() => [] as Ear[]);
for (const [first, matches, voices] of SERIES) for (let m = 0; m < matches; m++) {
  const S = new Sim({ half: 110, difficulty: 0.76, seed: first + m, human: false, extra: m % 2 === 0, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), sides = m % 4 === 1 ? (['red', 'white'] as const) : m % 4 === 2 ? (['red', 'green'] as const) : null, E = IX.map((x, i) => { const q = Array.from({ length: voices }, (_, v) => new Ear(x, first + m * 97 + v * 13, sides)); ears[i].push(...q); return q; }).flat();
  let t = 0, stop = 0, slow = 0, want = 1, pace = 1, acc = 0, shot = -9; const tick = () => { t += DT; for (const e of E) e.tick(); }, wait = (s: number) => { for (let i = 0; i < s; i += DT) tick(); };
  if (m % 5 === 4) { S.score = [3, 3]; S.period = 2; S.time = S.len; S.phase = 'half'; S.next = 'shootout'; } else S.setPhase('kickoff');
  while (t < 1500 && S.phase !== 'full') {
    if (stop > 0) { stop -= DT; pace = 0.03; } else { slow -= DT; pace += ((slow > 0 ? want : 1) - pace) * (1 - Math.exp(-DT * (slow > 0 ? 24 : 7))); }
    if ((acc += pace) >= 1) { acc -= 1; S.step(DT, I); for (const e of S.events.splice(0)) { if (e.e === 'kick' && S.ball.shot?.by === e.p) shot = t; const news = eventCalls(e, S), b = blow(e); for (const x of E) x.hear(news, shot); if (b) [stop, slow, want] = b; } }
    tick(); if (S.phase === 'goal' && S.phaseT > 1) { wait(14); S.afterGoal((1 - S.lastGoal) as 0 | 1); } if (S.phase === 'half') { wait(5); S.nextHalf(); }
  }
}
let bad = 0; const pc = (a: number, b: number) => `%${((a / b) * 100).toFixed(1)}`, count = (l: string[]) => { const o: Record<string, number> = {}; for (const k of l) o[k] = (o[k] ?? 0) + 1; return Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '); };
LANG.forEach((l, i) => {
  let at = 0; for (const [first, matches, voices] of SERIES) {
    const E = ears[i].slice(at, (at += matches * voices)), goals = E.flatMap((e) => e.goals), late = goals.filter((g) => g.lag >= 1).sort((a, b) => b.lag - a.lag), said = E.flatMap((e) => e.said), torn = E.reduce((s, e) => s + e.torn, 0), led = goals.filter((g) => g.before && g.t - g.before.e < 3).length, ok = late.length / goals.length < 0.01 && !torn && goals.every((g) => g.lag < 1.5); if (!ok) bad++;
    console.log(`${ok ? 'OK ' : 'BAD'} ${l}, maç ${first}+: ilk saniyede ${goals.length - late.length}/${goals.length} (${pc(goals.length - late.length, goals.length)}), en geç ${Math.max(...goals.map((g) => g.lag)).toFixed(2)} s, kesilen ya da binen ${torn}`);
    console.log(`    son üç saniyesinde söz olan goller ${pc(led, goals.length)}, maç başına ${(said.length / E.length).toFixed(1)} söz, ${new Set(said.map((s) => s.text)).size} ayrı söz, zamanın ${pc(said.reduce((s, x) => s + x.e - x.t, 0), E.reduce((s, e) => s + e.t, 0))}`); console.log(`    ${count(said.map((s) => s.as))}`);
    if (late.length) console.log(`    geciktiren: ${count(late.map((g) => g.before?.kind ?? '-'))}`); for (const g of late.slice(0, 12)) console.log(`      ${g.lag.toFixed(2)} s: "${g.before?.text}" ${g.before ? `${(g.before.e - g.before.t).toFixed(1)} s, golden ${(g.t - g.before.t).toFixed(2)} s önce` : ''}, şut ${g.shot.toFixed(2)} s önce`);
  }
});
if (bad) process.exitCode = 1;
