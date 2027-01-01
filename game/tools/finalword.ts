// node tools/finalword.ts [tr|en] - the last minute and the last word. Who has won is told once and to the right people: alone, together, against each other or with nobody there, and a draw is a draw only when it is over. And while "the last minutes" wait for a quiet moment, an attack he has taken on is not left unsaid
import { readFileSync } from 'node:fs';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim, type Config } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev } from '../src/game/types.ts';
import { BREATH, Commentator, LAST, RULES, eventCalls, type Index, type News, type Say } from '../src/audio/commentator.ts';
import type { Colour, Kind } from '../src/audio/lines.ts';

type Lang = 'tr' | 'en'; const FILE: Record<Lang, string> = { tr: 'voice', en: 'voice-en' }, ALL: Lang[] = ['tr', 'en'], LANG = ALL.filter((l) => !process.argv[2] || l === process.argv[2]); if (!LANG.length) throw new Error(`dil yok: ${process.argv[2]}`);
const IDX = Object.fromEntries(LANG.map((l) => [l, JSON.parse(readFileSync(new URL(`../public/assets/${FILE[l]}.json`, import.meta.url), 'utf8'))])) as Record<Lang, Index>;
const DT = 1 / 60, SIDES = ['red', 'white'] as const, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[]) => (l.length ? `${l.length}: ${l.slice(0, 5).join(' | ')}` : '');
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

interface Said { t: number; e: number; kind: string; text: string }
/** one commentator with a clock */
class Ear {
  l: Lang; spk: Commentator; t = 0; said: Said[] = []; torn = 0;
  constructor(l: Lang, seed: number, sides: readonly [Colour, Colour] | null) { this.l = l; this.spk = new Commentator(IDX[l], null, dice(seed)); this.spk.sides = sides; }
  tick() { this.t += DT; const q = this.spk.step(DT); if (!q) return null; const { d, t: text } = IDX[this.l][q.kind][q.i], last = this.said.at(-1); if (last && this.t < last.e + BREATH - 0.02) this.torn++; const s = { t: this.t, e: this.t + d, kind: q.kind, text }; this.said.push(s); return s; }
  wait(s: number) { for (let i = 0; i < s; i += DT) this.tick(); }
}

// ---------------------------------------------------------------- the last word
/** who is there: the seats, null = the computer plays against itself */
const MODES: Record<string, readonly Side[] | null> = { 'tek kişi': [0], 'aynı takım': [0, 0], karşılıklı: [0, 1], 'karşılıklı, yerler ters': [1, 0], 'kimse yok': null };
/** what has to be heard after the whistle, from the result alone. It knows nothing of story.ts */
const due = (seats: readonly Side[] | null, won: number, sides: readonly [Colour, Colour] | null) => {
  if (won < 0) return ['full_time', 'draw']; if (seats?.includes(0) && seats.includes(1)) return ['full_time', seats[0] === won ? 'p1_wins' : 'p2_wins'];
  return ['full_time', ...(sides ? [`team_win_${sides[won]}`] : []), ...(seats ? [won ? 'you_lose' : 'you_win'] : [])];
};
const VERDICT = /^(full_time|draw|p[12]_wins|you_win|you_lose|team_win_\w+|level|goalless|team_lead_\w+)$/, FINAL = /^(full_time|draw|p[12]_wins|you_win|you_lose|team_win_\w+)$/, ENDED = /bitti|sona er(di|iyor)|the end of|ends|all over|that is that/gi;
/** what app.ts says of its own accord when a match is over: nothing after a draw or between two rivals */
const app = (seats: readonly Side[] | null, won: number): Say | null => (won < 0 || (seats?.includes(0) && seats.includes(1)) ? null : won ? 'lost' : 'won');
/** the panel with the result comes up so long after the whistle */
const PANEL = 7.6;
for (const l of LANG) {
  const wrong: string[] = [], twice: string[] = [], heard = new Set<string>(); let n = 0, late = 0;
  for (const [mode, seats] of Object.entries(MODES)) for (const sides of [SIDES, null]) for (const [score, pens] of [[[0, 0], -1], [[2, 2], -1], [[1, 0], -1], [[1, 3], -1], [[1, 1], 0], [[1, 1], 1]] as [[number, number], number][]) for (let v = 0; v < 12; v++) {
    const S = new Sim({ half: 60, difficulty: 0.76, seed: 1, human: !!seats, seats: seats ?? undefined, draw: true }, [0.8, 0.8]), ear = new Ear(l, v * 31 + n++, sides), won = pens >= 0 ? pens : score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1; S.period = pens < 0 ? 2 : 5; S.score = score; if (pens >= 0) S.so = { stage: 'over', kicks: [[], []], won: pens } as unknown as Sim['so'];
    S.events.length = 0; S.setPhase('full'); for (const e of S.events.splice(0)) for (const x of eventCalls(e, S)) ear.spk.say(x); const own = app(seats, won); if (own) ear.spk.say(own); ear.wait(12); const got = ear.said.map((s) => s.kind), text = ear.said.map((s) => s.text).join(' '), want = due(seats, won, sides);
    if (got.join() !== want.join() || ear.torn) wrong.push(`${mode} ${score.join('-')}${pens < 0 ? '' : ` seri ${pens}`}: ${got.join(' ')}`); if (won < 0) { heard.add(text); if (text.match(ENDED)?.length! > 1) twice.push(text); } if (want.length === 2) late = Math.max(late, ear.said.at(-1)!.e);
  }
  check(`${l}: bitince kime ne denecekse o, bir kez: ${Object.keys(MODES).length} mod, 6 sonuç, takım renkli ve renksiz`, !wrong.length, wrong.length ? some(wrong) : `${n} bitiş`); check(`${l}: beraberlikte bittiğini iki kez söylemiyor, puandan söz etmiyor`, !twice.length && ![...heard].some((t) => /puan|sürüyor/i.test(t)), twice.length ? some(twice) : [...heard].join(' | ')); check(`${l}: berabere ya da P1/P2 sözü sonuç panelinden önce bitiyor`, late < PANEL, `en geç ${late.toFixed(1)} s`);
  // level at a break is not a draw yet
  const early: string[] = [], KNOWN: Record<Sim['next'], string> = { second: 'half_time', extra: 'extra_time', extra2: 'extra_time_half', shootout: 'shootout' }; for (const [mode, seats] of Object.entries(MODES)) for (const next of Object.keys(KNOWN) as Sim['next'][]) for (const score of [[0, 0], [1, 1]] as [number, number][]) {
    const S = new Sim({ half: 60, difficulty: 0.76, seed: 1, human: !!seats, seats: seats ?? undefined, extra: true }, [0.8, 0.8]), ear = new Ear(l, 5, SIDES); S.score = score; S.next = next; S.events.length = 0; S.setPhase('half'); for (const e of S.events.splice(0)) for (const x of eventCalls(e, S)) ear.spk.say(x); if (next === 'extra' || next === 'shootout') ear.spk.say(next); ear.wait(8);
    const got = ear.said.map((s) => s.kind).join(' '), want = KNOWN[next] + (next === 'second' || next === 'extra2' ? (score[0] ? ' level' : ' goalless') : ''); if (got !== want) early.push(`${mode} ${next}: ${got}`);
  }
  check(`${l}: devre, uzatma ve penaltılara eşit giderken maç bitmiş sayılmıyor`, !early.length, some(early));
}

// ---------------------------------------------------------------- the last minute waits, the attack does not
/** in front of the goal of the others when the last minute is called: what this side does then, and with which words it is told */
const men = (S: Sim, foes: (i: number) => [number, number]) => { for (const q of S.ps) if (q.idx) { const [x, z] = q.team === S.ball.lastTeam ? [-20, q.idx * 3 - 15] : foes(q.idx); q.x = x * S.dir[S.ball.lastTeam]; q.z = z; } };
const ATTACKS: [string, Kind[], (S: Sim, t: Side) => Ev][] = [
  ['ceza sahasına girdi', ['in_box'], (S, t) => { const p = S.ps[t * 11 + 9]; men(S, (i) => [46, i - 5]); Object.assign(S.ball, { x: 40 * S.dir[t], z: 16, owner: p, last: p }); p.x = S.ball.x; p.z = 16; return { e: 'trap', p }; }],
  ['kaleciyle karşı karşıya', ['one_on_one', 'chance'], (S, t) => { const p = S.ps[t * 11 + 9]; men(S, (i) => [-10, i * 3 - 15]); Object.assign(S.ball, { x: 34 * S.dir[t], z: 5, owner: p, last: p }); p.x = S.ball.x; p.z = 5; return { e: 'trap', p }; }],
  ['vurdu', ['shoots'], (S, t) => { const p = S.ps[t * 11 + 9]; men(S, (i) => [46, i - 5]); S.shotFrom = 21; p.x = 29 * S.dir[t]; p.z = 2; Object.assign(S.ball, { x: p.x, z: 2, vx: 21 * S.dir[t], vy: 3, owner: null, last: p, shot: { by: p, t: 0, on: false, fine: false, dist: 21, pen: false } }); return { e: 'kick', kind: 'shot', p, power: 0.5, hot: false }; }],
];
for (const l of LANG) for (const [name, kinds, act] of ATTACKS) {
  const wrong: string[] = []; let n = 0; for (const t of [0, 1] as const) for (const end of ['sürüyor', 'kaptırdı', 'gol'] as const) for (let v = 0; v < 12; v++) {
    const S = new Sim({ half: 145, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]), ear = new Ear(l, ++n * 17, null), hear = (e: Ev) => { for (const x of eventCalls(e, S)) ear.spk.say(x); }, r = RULES.last; S.period = 2; S.time = 140; S.score = [1, 0]; S.phase = 'play'; S.phaseT = 5; S.set = null; Object.assign(S.ball, { x: 40 * S.dir[t], y: F.BALL, z: 12, vx: 0, vy: 0, vz: 0, owner: null, last: S.ps[t * 11 + 8], lastTeam: t, target: null, shot: null });
    hear({ e: 'lastminute' }); ear.wait(1.5); const quiet = !ear.said.length, at = ear.t; hear(act(S, t)); if (end === 'kaptırdı') { const d = S.ps[(1 - t) * 11 + 4]; Object.assign(S.ball, { x: -5 * S.dir[t], vx: 0, vy: 0, shot: null, owner: d, last: d, lastTeam: 1 - t }); } ear.wait(1.4); let goal = 0; if (end === 'gol') { goal = ear.t; S.score[t]++; S.phase = 'goal'; hear({ e: 'goal', team: t, by: S.ps[t * 11 + 9], own: false, hot: false, dist: 21, how: 'shot', pen: false }); } ear.wait(4);
    const own = ear.said.find((s) => (kinds as string[]).includes(s.kind)), last = ear.said.find((s) => s.kind === 'final_minutes'), called = ear.said.find((s) => s.kind.startsWith('goal')), left = r.wait + r.keep - LAST, tail = Math.max(left, own ? own.e + BREATH : 0) + 0.05;
    if (!quiet || ear.torn || (end === 'kaptırdı' ? !!own || !last : !own || own.t > at + 0.2) || (end === 'sürüyor' && (!last || last.t < own!.e || last.t > tail)) || (end === 'gol' && (!!last || !called || called.t - goal > 1))) wrong.push(`takım ${t}, ${end}: ${ear.said.map((s) => `${s.t.toFixed(2)} ${s.kind}`).join(', ') || 'sessiz'}`);
  }
  check(`${l}: son dakika sözü beklerken ${name}: hemen söylüyor, kaptırınca susuyor, golü geciktirmiyor`, !wrong.length, wrong.length ? some(wrong) : `${n} deneme`);
}

// ---------------------------------------------------------------- the end of real matches, in every mode and by every rule
/** what is only true as long as this side has the ball */
const ATTACK = new Set<Kind>(['team_attack', 'through', 'cross_in', 'corner_in', 'cutback', 'counter', 'in_box', 'chance', 'one_on_one', 'keeper_out']);
interface Task { news: News; team: number; till: number; waiting: boolean }
const N = 400, ears = Object.fromEntries(LANG.map((l) => [l, { mute: [] as string[], lies: [] as string[], wrong: [] as string[], early: [] as string[], torn: 0, meanwhile: 0 }])) as Record<Lang, { mute: string[]; lies: string[]; wrong: string[]; early: string[]; torn: number; meanwhile: number }>, ends: Record<string, number> = {}; let open = 0;
for (let m = 0; m < N; m++) {
  const [mode, seats] = Object.entries(MODES)[m % 5], rule: Partial<Config> = [{ draw: true }, { extra: true }, {}, { draw: true }][m >> 1 & 3], sides = m % 3 ? SIDES : null, goals: [number, number] = [m % 7 === 3 ? 1 : 0, m % 7 === 5 ? 1 : 0], kicks = [0, 0], S = new Sim({ half: 110, difficulty: 0.76, seed: 52000 + m, human: !!seats, seats: seats ?? undefined, style: STYLES[1 + (m % 4)], ...rule }, [0.8, 0.8]);
  const E = LANG.map((l, i) => ({ l, ear: new Ear(l, m * 97 + i, sides), task: null as Task | null })), hands = [newInput(), newInput()] /* they leave the match to their men, only at the mark they lean to one side or the other */; let t = 0, whistle = Infinity; S.period = 2; S.time = S.len * 0.9; S.score = [...goals]; S.setPhase('kickoff');
  const tick = () => {
    t += DT; const b = S.ball, has = b.owner?.team ?? b.lastTeam; for (const q of E) {
      const H = ears[q.l], x = q.task, s = q.ear.tick(), alive = !!x && S.phase === 'play' && has === x.team && (!!b.owner || (S.reach(S.goalX(x.team))?.t ?? 9) >= 1); if (s && FINAL.test(s.kind) && t < whistle) H.early.push(`${s.text} (tohum ${52000 + m})`); if (!x) continue;
      if (s) { q.task = null; const own = x.news.lines.some((k) => s.kind === k || s.kind.startsWith(k + '_')); if (own && !(S.phase === 'play' && has === x.team)) H.lies.push(`${s.text} (tohum ${52000 + m})`); if (own && x.waiting) H.meanwhile++; } else if (!alive) q.task = null; else if (t > x.till) { H.mute.push(`${x.news.lines[0]} (tohum ${52000 + m}, ${t.toFixed(1)} s)`); q.task = null; }
    }
  }, wait = (s: number) => { for (let i = 0; i < s; i += DT) tick(); };
  while (t < 1200 && S.phase !== 'full') {
    for (const [i, h] of hands.entries()) h.mz = S.pk ? Math.sin(S.now * (3 + i * 2) + i) : 0; S.step(DT, hands); for (const e of S.events.splice(0)) {
      if (e.e === 'goal') goals[e.team]++; if (e.e === 'so' && e.ok) kicks[e.team]++; if (e.e === 'phase' && e.p === 'full') whistle = t;
      for (const news of eventCalls(e, S)) for (const q of E) { const minute = q.ear.spk.next.some((x) => x.kind === 'final_minutes'); if (q.ear.spk.say(news)) q.task = 'p' in e && typeof e.p === 'object' && ATTACK.has(news.lines[0]) ? { news, team: e.p.team, till: t + RULES[news.as].wait + RULES[news.as].keep, waiting: minute } : null; }
      if (e.e === 'phase' && e.p === 'half' && (S.next === 'extra' || S.next === 'shootout')) for (const q of E) q.ear.spk.say(S.next);
    }
    tick(); if (S.phase === 'goal' && S.phaseT > 1) { wait(9); S.afterGoal((1 - S.lastGoal) as Side); } if (S.phase === 'half') { wait(5); S.nextHalf(); }
  }
  if (S.phase !== 'full') { open++; continue; } const won = goals[0] !== goals[1] ? (goals[0] > goals[1] ? 0 : 1) : kicks[0] !== kicks[1] ? (kicks[0] > kicks[1] ? 0 : 1) : -1, own = app(seats, won); if (own) for (const q of E) q.ear.spk.say(own); wait(12);
  const how = won < 0 ? 'berabere' : goals[0] !== goals[1] ? 'galip' : 'seri', key = `${mode}: ${how}`; ends[key] = (ends[key] ?? 0) + 1; for (const { l, ear } of E) { ears[l].torn += ear.torn; const got = ear.said.filter((s) => s.t >= whistle && VERDICT.test(s.kind)).map((s) => s.kind).join(' '), want = due(seats, won, sides).join(' '); if (got !== want) ears[l].wrong.push(`${mode} ${goals.join('-')} ${kicks.join('/')} (tohum ${52000 + m}): ${got || 'sessiz'}`); }
}
check(`${N} maçın son dakikaları bitiyor, her modda galip de beraberlik de var`, !open && Object.keys(MODES).every((k) => ends[`${k}: berabere`] && ends[`${k}: galip`]) && Object.keys(ends).some((k) => k.endsWith('seri')), Object.entries(ends).map(([k, n]) => `${k} ${n}`).join(', '));
for (const l of LANG) {
  const H = ears[l]; check(`${l}: son düdükten sonra doğru sonuç, doğru kişiye`, !H.wrong.length, some(H.wrong)); check(`${l}: maç bitmeden kimse kazanmıyor, berabere bitmiyor`, !H.early.length, some(H.early)); check(`${l}: süren atağın üstlendiği sözü söyleniyor, son dakika beklerken de`, !H.mute.length && H.meanwhile > 0, H.mute.length ? some(H.mute) : `${H.meanwhile} kez beklerken`); check(`${l}: atak sözü söylenirken top o takımda, cümle kesilmiyor`, !H.lies.length && !H.torn, some(H.lies));
}
console.log(bad ? bad + ' HATA' : 'hepsi doğru'); if (bad) process.exitCode = 1;
