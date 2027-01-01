// node --experimental-transform-types tools/pressuremix.ts [matches] - does the ground know whether it is over? Before and after, without a browser
// 1. one save, five endings: as long as the ball lies there they hold on to it, once it is cleared they let go
// 2. the same moment late in an open match and in one that has long been decided, and what a goal leaves behind
// 3. the applause for the keeper waits until the danger is over
// 4. whole matches: nothing gets louder, nothing jumps, and the mood the commentator goes by is what it was
import { damp, hypot } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Ev } from '../src/game/types.ts';
import { Terrace, type Cry, type Moment } from '../src/audio/terrace.ts';

const T0 = Date.now(), DT = 1 / 60, GAMES = +(process.argv[2] ?? 20), f2 = (x: number) => x.toFixed(2), mean = (l: number[]) => l.reduce((s, x) => s + x, 0) / (l.length || 1), most = (l: number[]) => l.reduce((m, x) => Math.max(m, x), 0);
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); }, head = (t: string) => console.log('\n' + t);

/** Both rules on one match. Before, nobody asked whether it was over: a Terrace that is never led anywhere and has nothing open is that rule to the letter.
 *  `now` and `was` are the excited bed as the engine plays it, led to its level with a time constant of a quarter of a second */
class Ear {
  T = new Terrace(); old = new Terrace(); now = 0; was = 0; /** what the old rule shouts in this step */ before: readonly Cry[] = [];
  constructor() { (this.old as any).lead = () => {}; }
  match() { this.T.match(); this.old.match(); }
  hear(e: Ev, S: Sim) { for (const T of [this.T, this.old]) { T.hear(e, S); if (e.e === 'goal' && e.team) T.sink(0.45); } (this.old as any).open = false; }
  step(m: Moment): readonly Cry[] {
    const said = this.T.step(DT, m); this.before = this.old.step(DT, m); (this.old as any).pulled = -99; this.now = damp(this.now, this.T.beds.hot, 4, DT); this.was = damp(this.was, this.old.beds.hot, 4, DT); return said;
  }
}

interface Setting { side?: Side; min?: number; score?: [number, number] }
/** a match put up by hand: `side` attacks and has just shot from 14 metres */
class Scene {
  S: Sim; E = new Ear(); t = 0; said: { t: number; c: Cry }[] = []; side: Side; party: Moment['party'] = 0;
  constructor({ side = 0, min = 20, score = [0, 0] }: Setting = {}) {
    const S = (this.S = new Sim({ half: 145, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8])); this.side = side; S.phase = 'play'; S.set = null; S.events.length = 0; S.score = [...score]; S.period = min > 45 ? 2 : 1; S.time = ((min > 45 ? min - 45 : min) / 45) * 145; this.E.match(); this.put(14, this.side).run(2); this.shoot(14);
  }
  /** the ball m metres from the goal they attack, with a man of that side or with nobody, at that speed away from the goal */
  put(m: number, who: Side | null, v = 0, i = 9) {
    const { S, side } = this, b = S.ball, d = S.dir[side], o = who === null ? null : S.ps[who * 11 + i]; for (const q of S.ps) if (q.team !== side && q.idx) Object.assign(q, { x: q.idx <= 5 ? (F.HX - 1) * d : 0, z: q.idx * 3 - 16, state: 'move' });
    Object.assign(b, { x: (F.HX - m) * d, z: 0, vx: -v * d, vz: 0, owner: o, shot: null, lastTeam: who ?? 1 - side }); if (o) Object.assign(o, { x: b.x, z: 0, vx: b.vx, vz: 0 }); return this;
  }
  shoot(m: number) { const by = this.S.ps[this.side * 11 + 9]; this.S.shotFrom = m; this.S.lastShot = { by, t: this.S.now }; Object.assign(this.S.ball, { owner: null, shot: { by, t: 0, on: true, fine: false, dist: m, pen: false } }); return this; }
  tell(e: Ev) { this.E.hear(e, this.S); return this; }
  /** the keeper beats it away, and it lies there m metres in front of the goal */
  save(m = 8) { this.tell({ e: 'save', gk: this.S.ps[(1 - this.side) * 11], caught: false, hot: false, by: this.S.ps[this.side * 11 + 9], kind: 'low' }); return this.put(m, null); }
  goal(team: Side) { this.S.score[team]++; this.S.phase = 'goal'; this.party = team ? -1 : 1; return this.tell({ e: 'goal', team, by: this.S.ps[team * 11 + 9], own: false, hot: false, dist: 9, how: 'shot', pen: false }); }
  run(secs: number, each?: () => void) { for (let i = 0; i < Math.round(secs * 60); i++) { this.t += DT; this.S.now += DT; const b = this.S.ball; b.x += b.vx * DT; if (b.owner) b.owner.x = b.x; for (const c of this.E.step({ S: this.S, party: this.party, hush: false, alone: 0 })) this.said.push({ t: this.t, c }); each?.(); } return this; }
  claps(from: number) { return this.said.filter((s) => s.c.kind === 'clap' && s.t > from).map((s) => s.t - from); }
}

// ------------------------------------------------------------------ 1. five endings
head('1. KURTARIŞTAN SONRA  (duyulan coşku yatağı, önce > şimdi)');
const ENDS: Record<string, (P: Scene) => void> = { 'top kaleci önünde': () => {}, 'hücumcu topladı': (P) => P.put(9, P.side), 'savunma uzaklaştırdı': (P) => P.put(12, (1 - P.side) as Side, 14, 4), 'kaleci üstüne kapandı': (P) => P.put(3, (1 - P.side) as Side, 0, 0), 'korner': (P) => { P.S.phase = 'dead'; P.S.set = { kind: 'corner', team: P.side } as Sim['set']; P.tell({ e: 'set', kind: 'corner', team: P.side, why: '' }); } };
/** levels 1, 1.5, 2 and 3 seconds after a save, of which it is known after half a second how it goes on */
const after = (end: string, o: Setting = {}, show = false) => { const P = new Scene(o).run(0.3).save(), now: number[] = [], was: number[] = []; P.run(0.5); ENDS[end](P); for (const s of [0.5, 0.5, 0.5, 1]) { P.run(s); now.push(P.E.now); was.push(P.E.was); } if (show) console.log(`     ${end.padEnd(22)} ${now.map((x, i) => `${f2(was[i])} > ${f2(x)}`).join('   ')}`); return { now, was }; };
{
  console.log(`     ${''.padEnd(22)} 1.0 s         1.5 s         2.0 s         3.0 s`); const [loose, held, clear, kept, corner] = Object.keys(ENDS).map((e) => after(e, {}, true));
  check('top ortadayken gerilim sürüyor, uzaklaşınca çözülüyor', loose.now[2] > clear.now[2] * 1.8 && loose.now[1] > clear.now[1] * 1.2, `2 s sonra ${f2(loose.now[2])} / ${f2(clear.now[2])}, eskiden ${f2(loose.was[2])} / ${f2(clear.was[2])}`);
  check('fark eskisinden açık', loose.now[1] - clear.now[1] > loose.was[1] - clear.was[1] + 0.12, `1.5 s: ${f2(loose.was[1] - clear.was[1])} > ${f2(loose.now[1] - clear.now[1])}`);
  check('kaleci kapanınca da rahatlama var, hücumcu toplayınca yok', kept.now[1] < kept.was[1] * 0.85 && held.now[1] >= held.was[1], `${f2(kept.now[1])} / ${f2(held.now[1])}`); check('kornerde ne rahatlama ne taşkınlık', corner.now[2] > clear.now[2] + 0.1 && corner.now[2] < loose.now[2], f2(corner.now[2]));
  const P = new Scene().run(0.3).save(); P.run(6); check('kimse dokunmasa da gerilim sürekli uğultuya dönmüyor', P.E.now < loose.now[2] * 0.8, `2 s ${f2(loose.now[2])}, 6 s ${f2(P.E.now)}`);
}

// ------------------------------------------------------------------ 2. score and time
head('2. SKOR VE SÜRE');
{
  const AT: [string, Setting][] = [["89' 1-1", { min: 89, score: [1, 1] }], ["89' 2-1", { min: 89, score: [2, 1] }], ["20' 0-0", {}], ["89' 5-0", { min: 89, score: [5, 0] }]], L = AT.map(([name, o]) => ({ name, loose: after('top kaleci önünde', o), clear: after('savunma uzaklaştırdı', o) }));
  for (const l of L) console.log(`     ${l.name}  sürerken 2 s ${f2(l.loose.was[2])} > ${f2(l.loose.now[2])}   uzaklaşınca 1.5 s ${f2(l.clear.was[1])} > ${f2(l.clear.now[1])}, 2 s ${f2(l.clear.was[2])} > ${f2(l.clear.now[2])}`);
  const [level, lead, plain, done] = L; check('kritik dakikada zor çözülüyor, fark açıkken çabuk', level.clear.now[1] > plain.clear.now[1] && lead.clear.now[1] > plain.clear.now[1] && plain.clear.now[1] > done.clear.now[1], [level, lead, plain, done].map((l) => f2(l.clear.now[1])).join(' > ')); check('süren tehlike de öyle sıralanıyor', level.loose.now[2] >= lead.loose.now[2] && lead.loose.now[2] > plain.loose.now[2] && plain.loose.now[2] > done.loose.now[2]);
  /** a goal, seven seconds of party, and the replay. up = how far it swells once more when the party is over */
  const goal = (o: Setting, team: Side = 0) => { const P = new Scene({ ...o, side: team }).run(0.3).goal(team).run(7), { E } = P, party = E.now, old = E.was, at: number[] = [], was: number[] = []; let up = 0, wasUp = 0, low = party, wasLow = old; P.party = 0; for (let i = 0; i < 4; i++) { P.run(1, () => { low = Math.min(low, E.now); wasLow = Math.min(wasLow, E.was); up = Math.max(up, E.now - low); wasUp = Math.max(wasUp, E.was - wasLow); }); at.push(E.now); was.push(E.was); } return { party, old, at, was, up, wasUp }; };
  const equal = goal({ min: 89, score: [0, 1] }), win = goal({ min: 89, score: [1, 1] }), early = goal({}), fifth = goal({ min: 80, score: [4, 0] }), theirs = goal({}, 1), late = goal({ min: 89, score: [1, 0] }, 1); for (const [n, g] of [["89' eşitlik", equal], ["89' galibiyet", win], ["20' 1-0", early], ["80' 5-0", fifth], ["20' yenen", theirs], ["89' yenen 1-1", late]] as const) console.log(`     ${n.padEnd(14)} kutlamada ${f2(g.old)} > ${f2(g.party)}, bitince 1-4 s: ${g.at.map((x, i) => `${f2(g.was[i])} > ${f2(x)}`).join('   ')}`);
  check('son dakika golü havada kalıyor, beşinci gol değil', Math.min(equal.at[1], win.at[1]) > early.at[1] + 0.1 && early.at[1] > fifth.at[1] && fifth.party < early.party, `kutlamadan 2 s sonra ${[equal, win, early, fifth].map((g) => f2(g.at[1])).join(' / ')}`); check('ama o da birkaç saniyede iniyor', equal.at[3] < equal.party * 0.45, f2(equal.at[3]));
  check('yenen golün kutlaması bitince tribün kabarmıyor', theirs.up < 0.02 && late.up < 0.02 && theirs.wasUp > 0.1, `eskiden +${f2(theirs.wasUp)}, şimdi +${f2(theirs.up)}`); check('son dakikada yenen gol nefesi kesiyor, ses bitmiyor', late.party < theirs.party * 0.75 && late.party > 0.1, `${f2(theirs.party)} / ${f2(late.party)}`);
}

// ------------------------------------------------------------------ 3. applause
head('3. KALECİYE ALKIŞ  (konuk hücumu, eskiden her durumda 0.6 s)');
{
  const their = (end: string) => { const P = new Scene({ side: 1 }).run(0.3), from = P.t; P.save().run(0.5); ENDS[end](P); P.run(3); return P.claps(from); }, show = (l: number[]) => l.map((x) => f2(x) + ' s').join() || 'yok'; const [loose, held, clear, kept, corner] = Object.keys(ENDS).map(their);
  check('uzaklaşınca, kaleci kapanınca ve kornerde bir kez', [clear, kept, corner].every((l) => l.length === 1 && l[0] >= 0.5 && l[0] < 1.4), [clear, kept, corner].map(show).join(', ')); check('top ortadayken bekliyor', loose.length === 1 && loose[0] > 2, show(loose)); check('hücumcu topladıysa alkış yok', !held.length, show(held));
  const P = new Scene({ side: 1 }).run(0.3); P.save().run(1.9).shoot(7).run(0.6); const early = P.claps(0).length, from = P.t; P.save().run(0.4); P.put(12, 0, 14, 4).run(2); check('ikinci şut havadayken alkış yok, ikinci kurtarıştan sonra bir tane', !early && P.claps(from).length === 1, show(P.claps(from)));
  const Q = new Scene({ side: 1 }).run(0.3); Q.save().run(0.4); const { hot } = Q.E.T.beds; let said = 0; for (let i = 0; i < 300; i++) said += Q.E.T.step(0, { S: Q.S, party: 0, hush: false, alone: 0 }).length; check('duraklatınca gerilim de alkış da yerinde bekliyor', Q.E.T.beds.hot === hot && !said);
}

// ------------------------------------------------------------------ 4. whole matches
head(`4. ${GAMES} MAÇ`);
{
  /** How it stands after a ball that came back: they have it there or it lies there, it is a corner, or it is over. A ball on its way out is none of them yet. Listened to from 1.2 to 2.2 seconds, once it has stood like that for 0.6 */
  type End = 'live' | 'corner' | 'over'; const tally = () => ({ now: [] as number[], was: [] as number[], of: new Set<string>() }), R = { live: tally(), corner: tally(), over: tally() }, now: number[] = [], was: number[] = []; let jump = 0, wasJump = 0, chances = 0, claps = 0, wasClaps = 0, soon = 0, wasSoon = 0, cost = 0, steps = 0, broken = 0, apart = 0;
  for (let g = 0; g < GAMES; g++) {
    const S = new Sim({ half: 110, difficulty: 0.76, seed: 63000 + g, human: false, draw: true }, [0.8, 0.8]), E = new Ear(), none = newInput(); S.setPhase('kickoff'); E.match(); let at = -99, side: Side = 0, saved = false, stood: End | null = null, since0 = 0;
    const end = (): End | null => { const { ball: b, set } = S, o = b.owner; if (S.phase !== 'play') return set?.kind === 'corner' && set.team === side ? 'corner' : 'over'; const gx = S.goalX(side) - b.x, l = hypot(gx, b.z); return o ? (o.team === side && l < 22 ? 'live' : 'over') : l > 25 ? 'over' : (b.vx * gx - b.vz * b.z) / (l || 1) < -8 ? null : 'live'; };
    for (let i = 0; i < 40000 && S.phase !== 'full'; i++) {
      S.step(DT, none); for (const e of S.events.splice(0)) { E.hear(e, S); if ((e.e === 'save' && e.by && !e.caught) || e.e === 'block') { chances++; at = S.now; side = e.by!.team as Side; saved = e.e === 'save'; } else if (e.e === 'goal' || e.e === 'miss' || e.e === 'post' || e.e === 'save') at = -99; }
      const a = E.now, b = E.was, c = performance.now(), said = E.step({ S, party: S.phase === 'goal' && S.phaseT < 7 ? (S.lastGoal ? -1 : 1) : 0, hush: S.set?.kind === 'penalty', alone: 0 }); cost += performance.now() - c; steps++; jump = Math.max(jump, Math.abs(E.now - a)); wasJump = Math.max(wasJump, Math.abs(E.was - b)); apart = Math.max(apart, Math.abs(E.T.mood - E.old.mood)); const { calm, hot, tone } = E.T.beds; if (![calm, hot, tone].every(Number.isFinite) || hot < 0 || hot > 0.951 || calm < 0.519) broken++;
      const since = S.now - at, clap = (l: readonly Cry[]) => saved && side === 1 && since < 3 && l.some((x) => x.kind === 'clap'); if (clap(said)) { claps++; if (since < 2 && end() === 'live') soon++; } if (clap(E.before)) { wasClaps++; if (end() === 'live') wasSoon++; }
      if (since < 2.2) { const e = end(); if (e !== stood || since < DT * 1.5) { stood = e; since0 = S.now; } if (e && since > 1.2 && S.now - since0 >= 0.6) { R[e].now.push(E.now); R[e].was.push(E.was); R[e].of.add(g + ' ' + at); } } if (S.phase === 'play') { now.push(E.now); was.push(E.was); }
      if (S.phase === 'goal' && S.phaseT > 11) S.afterGoal((1 - S.lastGoal) as Side); if (S.phase === 'half' && S.phaseT > 3) S.nextHalf();
    }
  }
  const gap = (k: 'now' | 'was') => mean(R.live[k]) - mean(R.over[k]); console.log(`     ${chances} dönen top, 1.2-2.2 s sonra: ${([['tehlike sürüyor', R.live], ['korner', R.corner], ['bitmiş', R.over]] as const).map(([n, r]) => `${n} ${f2(mean(r.was))} > ${f2(mean(r.now))} (${r.of.size} kez)`).join(', ')}`);
  check('gerçek maçta da süren ile biten ayrılıyor, eskisinden çok', R.live.of.size > 3 && R.over.of.size > 3 &&gap('now') > gap('was') + 0.1, `${f2(gap('was'))} > ${f2(gap('now'))}`); check('tehlike sürerken kaleciye alkış yok', !soon && claps > 3, `eskiden ${wasClaps} alkışın ${wasSoon} tanesi erken, şimdi ${claps} alkışın ${soon} tanesi`);
  check('ortalama ve tepe yükselmiyor', mean(now) <= mean(was) * 1.02 && most(now) <= most(was) + 0.01, `ortalama ${mean(was).toFixed(3)} > ${mean(now).toFixed(3)}, tepe ${f2(most(was))} > ${f2(most(now))}`); check('hiçbir karede sıçrama ya da kesilme yok', jump <= wasJump * 1.1 && !broken, `en büyük adım ${wasJump.toFixed(3)} > ${jump.toFixed(3)}`); check('spikerin ve tezahüratın baktığı heyecan birebir aynı', !apart); check('bir karede yük', (cost * 1000) / steps < 10, `${f2((cost * 1000) / steps)} µs, iki kural birlikte`);
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
