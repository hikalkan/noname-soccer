// node tools/latecall.ts - the goal is called on time in matches tools/timing.ts does not know: short and long halves, every difficulty, extra time, people at the buttons on one side or on both, pictures at 30, 60 and 144 Hz. And not because he has gone silent: what happens in front of a goal still gets its word
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Pl } from '../src/game/types.ts';
import { BREATH, Commentator, MOMENTS, RULES, eventCalls, type As, type Index, type News, type Say } from '../src/audio/commentator.ts';
import type { Colour } from '../src/audio/lines.ts';

type Lang = 'tr' | 'en'; const FILE: Record<Lang, string> = { tr: 'voice', en: 'voice-en' }, LANG: Lang[] = ['tr', 'en'], T0 = Date.now(), hyp = Math.hypot, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296;
const IX = Object.fromEntries(LANG.map((l) => [l, JSON.parse(readFileSync(new URL(`../public/assets/${FILE[l]}.json`, import.meta.url), 'utf8'))])) as Record<Lang, Index>;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); }, pc = (a: number, b: number) => `%${((a / Math.max(1, b)) * 100).toFixed(1)}`;
/** the slow motion of app.ts */
const blow = (e: Ev): [number, number, number] | null => (e.e === 'post' ? [0.07, 0.5, 0.4] : e.e === 'save' && e.by ? [e.hot ? 0.12 : 0.05, 0, 0] : e.e === 'kick' && e.hot ? [0.11, 0.42, 0.32] : e.e === 'goal' ? [0.13, 1.1, 0.3] : null);

interface Said { t: number; e: number; kind: string; text: string; as: As; /** how the match stood when he began */ at: string }
interface Goal { t: number; lag: number; before?: Said; seed: string }
/** something that wants a word, and whether it got it. sequel = only the end of a story, nobody misses it */
interface Asked { as: As; t: number; told: boolean; sequel: boolean }
/** one commentator in one match */
class Ear {
  spk: Commentator; t = 0; said: Said[] = []; goals: Goal[] = []; asked: Asked[] = []; torn = 0; private ix: Index; private sort: Record<string, As> = Object.fromEntries(Object.values(MOMENTS).flatMap((n) => [n, ...(n.then ?? [])]).flatMap((n) => n.lines.map((k) => [k, n.as]))); readonly seed: string;
  constructor(ix: Index, seed: number, sides: readonly [Colour, Colour] | null, name: string) { this.ix = ix; this.seed = name; this.spk = new Commentator(ix, null, dice(seed)); this.spk.sides = sides; }
  hear(news: readonly News[]) { for (const n of news) { for (const x of [n, ...(n.then ?? [])]) for (const k of x.lines) this.sort[k] = x.as; if (n.as === 'goal') this.goals.push({ t: this.t, lag: Infinity, before: this.said.at(-1), seed: this.seed }); this.spk.say(n); this.asked.push({ as: n.as, t: this.t, told: false, sequel: !!n.sequel }); } }
  /** it went by without a word, and nothing at least as big was told instead */
  mute(x: Asked) { return !x.told && !x.sequel && !this.said.some((s) => RULES[s.as].p >= RULES[x.as].p && s.e > x.t && s.t < x.t + 3); }
  tick(dt: number, look: () => string) {
    this.t += dt; const q = this.spk.step(dt); if (!q) return; const { d, t: text } = this.ix[q.kind][q.i], last = this.said.at(-1), g = this.goals.at(-1), as = this.sort[q.kind] ?? this.sort[q.kind.slice(0, q.kind.lastIndexOf('_'))]; if (last && this.t < last.e + BREATH - 0.001) this.torn++;
    this.said.push({ t: this.t, e: this.t + d, kind: q.kind, text, as, at: look() }); if (g?.lag === Infinity && (q.kind === 'goal' || q.kind === 'goal_long')) g.lag = this.t - g.t; const a = this.asked.findLast((x) => x.as === as && !x.told); if (a) a.told = true;
  }
}
/** somebody at the buttons who runs at the goal, shoots when he is near and goes in for the ball without it */
const hand = (seed: number) => {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 20; return (S: Sim, p: Pl, team: Side, dt: number) => {
    const b = S.ball, own = b.owner === p, set = S.set?.taker === p, goal = hyp(S.goalX(team) - p.x, p.z); if (S.tick % 10 === 0) { const x = own || set ? S.dir[team] * 7 : b.x + b.vx * 0.25 - p.x, z = own || set ? (goal < 28 ? -p.z * 0.6 : 0) + R.range(-4, 4) : b.z + b.vz * 0.25 - p.z, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = R.chance(0.7); }
    const press = (k: BtnName, n: number) => { key = k; left = n; wait = n + 16; }; if (--wait < 0 && !key) { if (set) press(S.set!.kind === 'corner' ? 'lob' : goal < 26 ? 'shoot' : 'pass', R.int(6, 24)); else if (own && goal < 24) press('shoot', R.int(12, 34)); else if (own && R.chance(0.025)) press(R.pick(['pass', 'through', 'lob', 'pass']), R.int(4, 20)); else if (!own && Math.abs(b.x - S.goalX(team)) < 16 && b.y > 0.6) press('shoot', 14); else if (b.owner && b.owner.team !== team && hyp(b.x - p.x, b.z - p.z) < 2) press(R.pick(['tackle', 'tackle', 'slide']), 4); }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.t = down && q.down ? q.t + dt : 0; q.down = down; } return I;
  };
};

// ---------------------------------------------------------------- the matches
interface Series { name: string; first: number; n: number; half: number; hz: number; level: number; seats: Side[] | null; extra?: boolean; pens?: boolean }
const VOICES = 4, SERIES: Series[] = [
  { name: 'uzun devre', first: 210000, n: 40, half: 145, hz: 60, level: 0.76, seats: null }, { name: 'kısa devre, uzatmalı', first: 330000, n: 70, half: 60, hz: 60, level: 0.62, seats: null, extra: true }, { name: 'hep son dakika', first: 480000, n: 70, half: 40, hz: 60, level: 0.95, seats: null, extra: true },
  { name: '30 Hz', first: 550000, n: 40, half: 110, hz: 30, level: 0.76, seats: null, extra: true }, { name: '144 Hz', first: 620000, n: 40, half: 110, hz: 144, level: 0.76, seats: null },
  { name: 'penaltılar', first: 930000, n: 40, half: 110, hz: 60, level: 0.76, seats: null, pens: true },
  { name: 'tek kişi', first: 710000, n: 40, half: 110, hz: 60, level: 0.55, seats: [0] }, { name: 'karşılıklı', first: 860000, n: 40, half: 110, hz: 60, level: 0.76, seats: [0, 1] },
], STEP = 1 / 60;
const all = Object.fromEntries(LANG.map((l) => [l, [] as Ear[]])) as Record<Lang, Ear[]>;
for (const { name, first, n, half, hz, level, seats, extra, pens } of SERIES) {
  const E = Object.fromEntries(LANG.map((l) => [l, [] as Ear[]])) as Record<Lang, Ear[]>; for (let m = 0; m < n; m++) {
    const seed = first + m, S = new Sim({ half, difficulty: level, seed, human: !!seats, seats: seats ?? undefined, extra, draw: !extra, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), sides = ([['blue', 'yellow'], null, ['black', 'orange']] as const)[m % 3], ears = LANG.flatMap((l, i) => Array.from({ length: VOICES }, (_, v) => { const e = new Ear(IX[l], seed * 3 + v * 131 + i, sides, String(seed)); E[l].push(e); return e; })), H = [hand(seed), hand(seed + 7)], none = newInput(), DT = 1 / hz;
    const look = () => { const b = S.ball, o = b.owner, near = (t: number) => Math.min(...S.ps.filter((p) => p.team === t && p.idx && !p.off).map((p) => hyp(p.x - b.x, p.z - b.z))).toFixed(1), leg = S.ps.filter((p) => p.kick && !p.kick.done && p.t < p.kick.at).map((p) => `${p.team}.${p.idx} ${p.kick!.kind} ${(p.kick!.at - p.t).toFixed(2)}`).join(); return `top ${(b.x * S.dir[0]).toFixed(0)},${b.z.toFixed(0)},${b.y.toFixed(1)} hız ${(b.vx * S.dir[0]).toFixed(0)},${b.vz.toFixed(0)}, ${o ? `ayağında ${o.team}.${o.idx}` : `boşta (son ${b.lastTeam})`}, yakın ${near(0)}/${near(1)}${leg ? `, ayak kalktı ${leg}` : ''}`; };
    let t = 0, stop = 0, slow = 0, want = 1, pace = 1, acc = 0; const tick = () => { t += DT; for (const e of ears) e.tick(DT, look); }, wait = (s: number) => { for (let i = 0; i < s; i += DT) tick(); }, say = (x: Say) => { for (const e of ears) e.spk.say(x); }; if (pens) { S.score = [2, 2]; S.period = 2; S.time = S.len; S.phase = 'half'; S.next = 'shootout'; } else S.setPhase('kickoff');
    while (t < 1500 && S.phase !== 'full') {
      if (stop > 0) { stop -= DT; pace = 0.03; } else { slow -= DT; pace += ((slow > 0 ? want : 1) - pace) * (1 - Math.exp(-DT * (slow > 0 ? 24 : 7))); }
      for (acc += pace * DT * 60; acc >= 1; acc--) { S.step(STEP, seats ? S.people.all.map((c, k) => H[k](S, c.man, c.team, STEP)) : none); for (const e of S.events.splice(0)) { const news = eventCalls(e, S), b = blow(e); for (const x of ears) x.hear(news); if (b) [stop, slow, want] = b; if (e.e === 'phase' && e.p === 'half' && (S.next === 'extra' || S.next === 'shootout')) say(S.next); } }
      tick(); if (S.phase === 'goal' && S.phaseT > 1) { wait(12); S.afterGoal((1 - S.lastGoal) as Side); } if (S.phase === 'half') { wait(5); S.nextHalf(); }
    }
    wait(4);
  }
  for (const l of LANG) {
    const goals = E[l].flatMap((e) => e.goals), late = goals.filter((g) => !(g.lag < 1)).sort((a, b) => b.lag - a.lag), torn = E[l].reduce((s, e) => s + e.torn, 0), led = goals.filter((g) => g.before && g.t - g.before.e < 3).length; all[l].push(...E[l]);
    check(`${l}, ${name} (${n} maç, ${VOICES} spiker): her gol vaktinde, kesilen ya da binen söz yok`, goals.length > 50 && !torn && late.length / goals.length < 0.01 && goals.every((g) => g.lag < 1.5), `ilk saniyede ${goals.length - late.length}/${goals.length} (${pc(goals.length - late.length, goals.length)}), en geç ${Math.max(...goals.map((g) => g.lag)).toFixed(2)} s, son üç saniyesi sözlü ${pc(led, goals.length)}`);
    for (const g of goals.filter((g) => !(g.lag < 0.975)).slice(0, 8)) console.log(`      ${g.lag.toFixed(2)} s, tohum ${g.seed}: "${g.before?.text}" (${g.before?.as}) ${g.before ? `${(g.before.e - g.before.t).toFixed(2)} s, golden ${(g.t - g.before.t).toFixed(2)} s önce; ${g.before.at}` : ''}`);
  }
}

// ---------------------------------------------------------------- and he has not bought it with silence
for (const l of LANG) {
  const E = all[l], big: As[] = ['save', 'post', 'miss', 'spot'], said = E.flatMap((e) => e.said), asked = E.flatMap((e) => e.asked), time = E.reduce((s, e) => s + e.t, 0), goals = E.flatMap((e) => e.goals), led = goals.filter((g) => g.before && g.t - g.before.e < 3).length, ends = asked.filter((x) => big.includes(x.as) && !x.sequel).length, mute = E.flatMap((e) => e.asked.filter((x) => big.includes(x.as) && e.mute(x)).map((x) => `${x.as} (tohum ${e.seed}, ${x.t.toFixed(1)} s)`));
  check(`${l}: kurtarış, direk, az farkla auta ve seri penaltı: ya sözü ya daha büyüğü`, ends > 2000 && !mute.length, mute.length ? `${mute.length}: ${mute.slice(0, 5).join(' | ')}` : `${ends} kez`); check(`${l}: gole giden anlar sessiz değil`, led / goals.length > 0.8, `gollerin ${pc(led, goals.length)} kadarının son üç saniyesinde söz var`);
  console.log(`    söylenen/olan: ${(['save', 'post', 'miss', 'spot', 'block', 'stop', 'danger', 'shot', 'build', 'last', 'added', 'restart', 'foul', 'talk'] as As[]).map((k) => { const q = asked.filter((x) => x.as === k); return `${k} ${pc(q.filter((x) => x.told).length, q.length)}`; }).join(', ')}; maç başına ${(said.length / E.length).toFixed(1)} söz, zamanın ${pc(said.reduce((s, x) => s + x.e - x.t, 0), time)}`);
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
