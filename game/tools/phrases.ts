// node tools/phrases.ts [tr|en] - is it still true when he says it? Between the event and the word the ball changes hands: made-up turnovers for both sides in every pair of shirts, then whole matches, one for each pair. And the other way round: nothing he has taken on about an attack that goes on is left unsaid
import { readFileSync } from 'node:fs';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev, type KickKind, type Pl } from '../src/game/types.ts';
import { Commentator, RULES, eventCalls, type Index, type News } from '../src/audio/commentator.ts';
import { COLOURS, type Colour } from '../src/audio/lines.ts';

type Lang = 'tr' | 'en'; type Pair = readonly [Colour, Colour];
const FILE: Record<Lang, string> = { tr: 'voice', en: 'voice-en' }, ALL: Lang[] = ['tr', 'en'], LANG = ALL.filter((l) => !process.argv[2] || l === process.argv[2]); if (!LANG.length) throw new Error(`dil yok: ${process.argv[2]}`);
const IDX = Object.fromEntries(LANG.map((l) => [l, JSON.parse(readFileSync(new URL(`../public/assets/${FILE[l]}.json`, import.meta.url), 'utf8'))])) as Record<Lang, Index>, PAIRS: Pair[] = COLOURS.flatMap((a) => COLOURS.filter((b) => b !== a).map((b) => [a, b] as const));
const DT = 1 / 60, I = newInput(), dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296, some = (l: string[]) => (l.length ? `${l.length}: ${l.slice(0, 6).join(' | ')}` : '');
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };
/** the side that has the ball, or touched the loose one last */
const has = (S: Sim) => S.ball.owner?.team ?? S.ball.lastTeam;

// ---------------------------------------------------------------- made-up turnovers
/** an attack of `team` on a pitch that stands still: what happens to the ball, and when */
class Scene {
  S = new Sim({ half: 145, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]); team: 0 | 1; foe: 0 | 1;
  constructor(team: 0 | 1) { const S = this.S; this.team = team; this.foe = (1 - team) as 0 | 1; S.period = 2; S.time = 60; S.phase = 'play'; S.phaseT = 5; S.set = null; S.events.length = 0; }
  private put(p: Pl, x: number, z: number, own: boolean) { const b = this.S.ball; Object.assign(b, { x: x * this.S.dir[p.team], z, y: F.BALL, vx: 0, vy: 0, vz: 0, owner: own ? p : null, last: p, lastTeam: p.team, target: null, shot: null }); p.x = b.x; p.z = z; }
  private man(team: 0 | 1, idx: number) { return this.S.ps[team * 11 + idx]; }
  /** he has it at his feet, x m towards the goal he attacks */
  hold(team: 0 | 1, x = 24): Ev { const p = this.man(team, 8); this.put(p, x, 20, true); return { e: 'trap', p }; }
  /** a rival's foot gets in between and it runs loose, by a tackle or just off his leg */
  poke(how: 'steal' | 'touch'): Ev { const b = this.S.ball, p = this.man(this.foe, 4); b.owner = null; b.last = p; b.lastTeam = this.foe; b.target = null; return how === 'steal' ? { e: 'steal', p } : { e: 'touch', p, v: 9 }; }
  /** it has only run too far ahead of him */
  slip(): Ev { const p = this.S.ball.last!; this.S.ball.owner = null; return { e: 'touch', p, v: 6 }; }
  pass(kind: KickKind, from: [number, number], to: [number, number]): Ev {
    const p = this.man(this.team, 8), q = this.man(this.team, 9), d = this.S.dir[this.team]; this.put(p, from[0], from[1], false); for (let i = 1; i < 11; i++) this.man(this.foe, i).x = -10 * d; q.x = to[0] * d; q.z = to[1]; q.tx = q.x; q.tz = q.z; this.S.ball.target = q; this.S.ball.vy = kind === 'cross' ? 7 : 0; return { e: 'kick', kind, p, power: 0.5, hot: false };
  }
  /** the other side's keeper beats a cross away, and somebody shoots before anybody has said a word */
  punch(): Ev { const gk = this.S.gk(this.foe), b = this.S.ball; Object.assign(b, { x: 40 * this.S.dir[this.team], z: 4, y: 2, owner: null, last: gk, lastTeam: this.foe, shot: null, target: null }); return { e: 'save', gk, caught: false, hot: false, by: null, kind: 'punch' }; }
  shoot(): Ev { const p = this.man(this.team, 9), b = this.S.ball; this.S.shotFrom = 10; Object.assign(b, { vx: 25 * this.S.dir[this.team], vy: 2, last: p, lastTeam: this.team, shot: { by: p, t: 0, on: false, fine: false, dist: 10, pen: false } }); return { e: 'kick', kind: 'shot', p, power: 0.7, hot: false }; }
  goal(): Ev { const S = this.S; S.score[this.team]++; S.phase = 'goal'; return { e: 'goal', team: this.team, by: this.man(this.team, 9), own: false, hot: false, dist: 10, how: 'shot', pen: false }; }
}
/** [what it is, what happens, which lines have to be heard ('+' = of the attackers, '-' = of the others), which must not] */
const T = 1 / 30, SCENES: [string, [number, (s: Scene) => Ev][], string, string[]][] = [
  ['atak sürüyor', [[0, (s) => s.hold(s.team)]], '+team_attack', ['-team_attack']],
  ['top ayağından biraz açıldı', [[0, (s) => s.hold(s.team)], [T, (s) => s.slip()]], '+team_attack', ['-team_attack']],
  ['hemen arkadaşına verdi', [[0, (s) => s.hold(s.team)], [T, (s) => s.pass('pass', [24, 20], [26, 12])]], '+team_attack', ['-team_attack']],
  ['ayağından söküldü, top boşta', [[0, (s) => s.hold(s.team)], [T, (s) => s.poke('steal')]], '', ['+team_attack', '-team_attack']],
  ['araya bir ayak girdi, top boşta', [[0, (s) => s.hold(s.team)], [T, (s) => s.poke('touch')]], '', ['+team_attack', '-team_attack']],
  ['araya ayak girdi, geri aldılar', [[0, (s) => s.hold(s.team)], [T, (s) => s.poke('touch')], [0.3, (s) => s.hold(s.team)]], '+team_attack', ['-team_attack']],
  ['söküldü, söz söylenmeden geri aldılar', [[0, (s) => s.hold(s.team)], [T, (s) => s.poke('steal')], [3 * T, (s) => s.hold(s.team)]], '+team_attack', ['-team_attack', '-tackle']],
  ['söküldü, müdahale anlatıldı, sonra geri aldılar', [[0, (s) => s.hold(s.team)], [T, (s) => s.poke('steal')], [0.3, (s) => s.hold(s.team)]], '-tackle', ['-team_attack']],
  ['el değiştirdi, öbür taraf atakta', [[0, (s) => s.hold(s.team)], [T, (s) => s.poke('steal')], [2 * T, (s) => s.hold(s.foe)]], '-team_attack', ['+team_attack']],
  ['ara pası', [[0, (s) => s.pass('through', [10, 4], [30, 2])]], '+through', []], ['ara pası kesildi', [[0, (s) => s.pass('through', [10, 4], [30, 2])], [T, (s) => s.poke('touch')]], '', ['+through']],
  ['orta', [[0, (s) => s.pass('cross', [42, 20], [43, 1])]], '+cross_in', []], ['orta ilk adamdan döndü', [[0, (s) => s.pass('cross', [42, 20], [43, 1])], [T, (s) => s.poke('touch')]], '', ['+cross_in']],
  ['yumrukladı', [[0, (s) => s.punch()]], '+punched', []], ['yumrukladı, dönen top hemen ağlarda: gol ilk saniyede', [[0, (s) => s.punch()], [T, (s) => s.shoot()], [0.25, (s) => s.goal()]], '+goal', ['+punched']],
];
for (const l of LANG) {
  const wrong: string[] = []; let n = 0; for (const [name, steps, want, never] of SCENES) for (const [k, pair] of PAIRS.entries()) for (const team of [0, 1] as const) {
    const s = new Scene(team), spk = new Commentator(IDX[l], null, dice(k * 31 + team)), said: string[] = []; spk.sides = pair; n++; let i = 0;
    for (let t = 0; t < 1.25; t += DT) { while (i < steps.length && steps[i][0] <= t + 1e-9) for (const x of eventCalls(steps[i++][1](s), s.S)) spk.say(x); const q = spk.step(DT); if (q) said.push(q.kind); }
    const full = (w: string) => { const line = w.slice(1); return line === 'team_attack' ? `${line}_${pair[w[0] === '+' ? team : 1 - team]}` : line; };
    if ((want && !said.includes(full(want))) || never.some((w) => said.includes(full(w))) || said.some((x) => x.startsWith('team_') && x !== (want && full(want)))) wrong.push(`${name}, ${pair.join('-')}, takım ${team}: ${said.join(' ') || 'sessiz'}`);
  }
  check(`${l}: top el değiştirirken doğru takım, doğru söz: ${SCENES.length} durum, ${PAIRS.length} forma çifti, iki taraf`, !wrong.length, wrong.length ? some(wrong) : `${n} deneme`);
}

// ---------------------------------------------------------------- whole matches, one for every pair of shirts
/** what is only true as long as this side has the ball */
const ATTACK = new Set(['team_attack', 'through', 'cross_in', 'corner_in', 'cutback', 'counter', 'in_box', 'chance', 'one_on_one', 'keeper_out', 'skill_beat', 'what_a_turn', 'passing', 'give_go', 'intercept', 'tackle', 'slide']);
/** the packs as they were before they grew: what was added lies behind this byte (BASE in art/extend_commentary.py) */
const BASE: Record<Lang, number> = { tr: 10706839, en: 10114771 }, BEFORE = Object.fromEntries(LANG.map((l) => [l, Object.fromEntries(Object.entries(IDX[l] as Record<string, { o: number; d: number; t: string }[]>).map(([k, v]) => [k, v.filter((c) => c.o < BASE[l])] as const).filter(([, v]) => v.length))])) as Record<Lang, Index>;
/** how often each side is called by its colour, by the pack before and by the one of today: in the same matches, by the same rules and dice, three voices of each. More ways to tell how an attack came about may not crowd the shirts out */
const VOICES = 3, shirts = Object.fromEntries(LANG.map((l) => [l, { was: [0, 0], now: [0, 0] }])) as Record<Lang, Record<'was' | 'now', [number, number]>>;
/** something about an attack he has taken on. over = the attack is, or there was something else to say */
interface Task { news: News; team: number; t: number; till: number; over: boolean; said: boolean }
const heard = Object.fromEntries(LANG.map((l) => [l, { lies: [] as string[], mute: [] as string[], colours: new Map<string, number>(), attack: 0, ours: 0 }])) as Record<Lang, { lies: string[]; mute: string[]; colours: Map<string, number>; attack: number; ours: number }>;
for (const [m, pair] of PAIRS.entries()) {
  const S = new Sim({ half: 110, difficulty: 0.76, seed: 31000 + m, human: false, extra: m % 2 === 0, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), E = LANG.map((l, i) => { const spk = new Commentator(IDX[l], null, dice(m * 97 + i)); spk.sides = pair; return { l, spk, tasks: [] as Task[] }; }); let t = 0;
  const twins = LANG.flatMap((l, i) => Array.from({ length: VOICES }, (_, v) => (['was', 'now'] as const).map((pack) => { const spk = new Commentator((pack === 'was' ? BEFORE : IDX)[l], null, dice(m * 97 + i + v * 7919)); spk.sides = pair; return { spk, own: shirts[l][pack] }; })).flat());
  const tick = () => {
    t += DT; for (const { spk, own } of twins) { const kind = spk.step(DT)?.kind; if (kind?.startsWith('team_attack')) own[pair.indexOf(kind.slice('team_attack_'.length) as Colour)]++; }
    for (const { l, spk, tasks } of E) {
      const H = heard[l], b = S.ball, line = spk.step(DT); let now: Task | undefined;
      if (line) { const cut = line.kind.lastIndexOf('_'), team = line.kind.startsWith('team_'), kind = team ? line.kind.slice(0, cut) : line.kind, text = `${IDX[l][line.kind][line.i].t} (tohum ${31000 + m}, ${t.toFixed(1)} s, ${S.phase})`; now = tasks.findLast((x) => !x.said && x.news.lines.some((k) => k === kind)); if (now) { now.said = true; if (S.phase !== 'play' || has(S) !== now.team) H.lies.push(text); } if (kind === 'team_attack') { const side = pair.indexOf(line.kind.slice(cut + 1) as Colour); H.attack++; H.colours.set(line.kind, (H.colours.get(line.kind) ?? 0) + 1); if (side === 0) H.ours++; if (side !== has(S) || b.x * S.dir[side as 0 | 1] < 10) H.lies.push(text); } }
      for (const x of tasks) { if (line && x !== now) x.over = true; if (!x.said && !x.over && (S.phase !== 'play' || has(S) !== x.team || (!b.owner && (S.reach(S.goalX(x.team))?.t ?? 9) < 1))) x.over = true; if (!x.said && !x.over && t > x.till) H.mute.push(`${x.news.lines[0]} (tohum ${31000 + m}, ${x.t.toFixed(1)} s)`); }
      for (let i = tasks.length; i--;) if (tasks[i].said || tasks[i].over || t > tasks[i].till) tasks.splice(i, 1);
    }
  }, wait = (s: number) => { for (let i = 0; i < s; i += DT) tick(); };
  S.setPhase('kickoff'); while (t < 1500 && S.phase !== 'full') {
    S.step(DT, I); for (const e of S.events.splice(0)) for (const news of eventCalls(e, S)) { for (const { spk } of twins) spk.say(news); for (const { spk, tasks } of E) { if (!spk.say(news)) continue; for (const x of tasks) x.over = true; if ('p' in e && !news.lines.includes('scramble') && ATTACK.has(news.lines[0])) { const r = RULES[news.as]; tasks.push({ news, team: e.p.team, t, till: t + r.wait + r.keep, over: false, said: false }); } } }
    tick(); if (S.phase === 'goal' && S.phaseT > 1) { wait(14); S.afterGoal((1 - S.lastGoal) as 0 | 1); } if (S.phase === 'half') { wait(5); S.nextHalf(); }
  }
}
for (const l of LANG) {
  const H = heard[l], c = [...H.colours.values()]; check(`${l}: ${PAIRS.length} maçta atak sözü söylenirken top hâlâ o takımda`, !H.lies.length, some(H.lies)); check(`${l}: süren atağın üstlendiği sözü söylenmeden kalmıyor`, !H.mute.length, some(H.mute));
  check(`${l}: sekiz forma da, iki taraf da rengiyle anılıyor`, H.colours.size === COLOURS.length && Math.min(...c) > 20 && Math.abs(H.ours / H.attack - 0.5) < 0.12, `${H.attack} atak sözü, maç başına ${(H.attack / PAIRS.length).toFixed(1)}, renk başına ${Math.min(...c)} - ${Math.max(...c)}, bizim taraf ${H.ours}`);
  const { was, now } = shirts[l], per = (q: readonly number[]) => ((q[0] + q[1]) / PAIRS.length / VOICES).toFixed(2), share = (now[0] + now[1]) / (was[0] + was[1]); check(`${l}: eklenen kalıplar forma renklerini bastırmıyor, iki taraf adil`, share > 0.9 && share < 1.1 && Math.abs(now[0] / (now[0] + now[1]) - 0.5) < 0.12, `aynı maçlarda maç başına ${per(now)}, ek sözler olmadan ${per(was)} (x${share.toFixed(2)}), bizim taraf ${now[0]} / ${now[0] + now[1]}`);
}
console.log(bad ? bad + ' HATA' : 'hepsi doğru'); if (bad) process.exitCode = 1;
