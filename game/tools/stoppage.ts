// node --experimental-transform-types tools/stoppage.ts - the minute of a goal as people write it: 45+3' before the break and 48' after it, on every page that tells one, without a browser
// 1. the formatter at every edge of the four periods   2. single moments: goal, own goal, save, assist, a strike in one minute and the goal in the next   3. the panel, the film and the caption in both languages   4. whole matches: every page says the same, in the order of the goals
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { LANGS, setLang } from '../src/core/lang.ts';
import { Tape } from '../src/game/highlight.ts';
import { dated, Ledger, minutes, moment, stamp, type Moment } from '../src/game/ledger.ts';
import { standouts } from '../src/game/merits.ts';
import { Reel, type Source } from '../src/game/reel.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { Territory } from '../src/game/territory.ts';
import { newInput, type Ev, type Pl } from '../src/game/types.ts';
import { texts } from '../src/video/words.ts';

const DT = 1 / 60; let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ FAIL'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);
const BLANK: Source = { take: (from, n) => ({ from, n, rec: new Float32Array(0), ball: new Float32Array(0) }) };
/** the same minute once more, from the clock of the match and not from the book. On the very whistle that starts a period its first minute has begun */
const plain = (S: Sim) => (S.minute > S.cap ? `${S.cap}+${Math.ceil(S.minute - S.cap)}` : String(Math.max([1, 46, 91, 106][S.period - 1], Math.ceil(S.minute)))), SHAPE = /^(?:[1-9]\d?|1[01]\d|120|(?:45|90|105|120)\+[1-9]\d?)$/;
const later = (a: Moment, b: Moment) => a.period < b.period || (a.period === b.period && a.m <= b.m);

// ------------------------------------------------------------------
head('1. THE FORMATTER');
{
  const E = 1e-6, CASES: [number, number, string][] = [
    [1, 0, '1'], [1, 0.2, '1'], [1, 1 + E, '2'], [1, 44.2, '45'], [1, 45, '45'], [1, 45 + E, '45+1'], [1, 46, '45+1'], [1, 47.4, '45+3'], [2, 0, '46'], [2, 0.5, '46'], [2, 2.4, '48'], [2, 14.9, '60'], [2, 45, '90'], [2, 45 + E, '90+1'], [2, 46.1, '90+2'], [2, 50.5, '90+6'],
    [3, 0, '91'], [3, 0.5, '91'], [3, 14.9, '105'], [3, 15, '105'], [3, 15 + E, '105+1'], [4, 0, '106'], [4, 0.5, '106'], [4, 15, '120'], [4, 15 + E, '120+1'], [4, 16.2, '120+2'],
  ], wrong = CASES.filter(([period, m, want]) => stamp({ period, m }) !== want); check('both sides of 45, 90, 105 and 120, and the first minute after every break', !wrong.length, wrong.map(([p, m, w]) => `${p}/${m}: ${stamp({ period: p, m })}, not ${w}`).join(' | ') || `${CASES.length} cases`);
  const S = new Sim({ half: 73, difficulty: 0.76, seed: 1, human: true }), off: string[] = []; let n = 0; for (const period of [1, 2, 3, 4]) { S.period = period; let was = 0; for (S.time = 0; S.time < S.len * 1.2; S.time += DT) { const s = stamp(moment(S)), v = s.split('+').reduce((a, b) => a + +b, 0); n++; if (s !== plain(S) || !SHAPE.test(s) || v < was) off.push(`${period}/${S.time.toFixed(2)} ${s}, clock ${plain(S)}`); was = v; } }
  check('every step of four periods: the minute of the match clock, never back, no +0', !off.length, off.slice(0, 4).join(' | ') || `${n} steps`);
}

// ------------------------------------------------------------------
head('2. SINGLE MOMENTS');
/** a pitch on which only happens what the test says, at the minute it says */
const lab = () => {
  const S = new Sim({ half: 70, difficulty: 0.76, seed: 1, human: true }), book = new Ledger(), field = new Territory(), T = new Tape(), b = S.ball, it = { reel: new Reel() }; S.setPhase('kickoff'); S.phase = 'play'; S.set = null; S.events.length = 0;
  const tick = (n: number, ...E: Ev[]) => { for (let i = 0; i < n; i++) { S.now += DT; if (!i) S.events.push(...E); book.step(S); field.step(S, book); it.reel.step(S, T, BLANK); S.events.length = 0; T.push(b, S.ps); } };
  const at = (period: number, m: number) => { S.period = period; S.time = (m / minutes(period)) * S.len; }, place = (p: Pl, x: number, z: number) => { b.x = x * S.dir[p.team]; b.z = z * S.dir[p.team]; b.owner = null; b.last = p; b.lastTeam = p.team; };
  /** another scene, with a highlight reel of its own: that one only keeps the best few */ const scene = (period: number, m: number) => { it.reel = new Reel(); T.cut(); S.score = [0, 0]; b.shot = null; b.owner = null; at(period, m); tick(90); };
  const shoot = (p: Pl, pen = false) => { place(p, 40, 0); b.vx = 24 * S.dir[p.team]; p.kick = { kind: 'shot', at: 0, tot: 1, done: true, power: 0.7, ax: 0, az: 0, target: null, hot: false, fine: 0 }; b.shot = { by: p, t: 0, on: false, fine: false, dist: 0, pen }; S.lastShot = { by: p, t: S.now }; S.stats.shots[p.team]++; tick(20, { e: 'kick', kind: 'shot', p, power: 0.7, hot: false }); return book.shots.at(-1)!; };
  const goal = (by: Pl, team = by.team) => { S.score[team]++; S.phase = 'goal'; b.x = 50.6 * S.dir[team]; b.z = 1; b.vx = 0; tick(1, { e: 'goal', team, by, own: by.team !== team, hot: false, dist: 10, how: 'shot', pen: false }); S.phase = 'play'; b.shot = null; tick(40); return book.goals.at(-1)!; };
  const save = (by: Pl) => { const g = S.gk((1 - by.team) as 0 | 1), s = S.dir[by.team]; S.stats.on[by.team]++; g.save = { kind: 'low', side: 1, x: b.x, y: 1, z: 0, x0: b.x, z0: -3, shot: true, out: 'parry', done: true } as unknown as Pl['save']; b.shot = null; b.last = g; b.lastTeam = g.team; b.vx = -5 * s; b.vz = 9; tick(1, { e: 'save', gk: g, caught: false, hot: false, by, kind: 'low' }); b.vz = 0; tick(40); g.save = null; };
  /** the last pass before the next shot */ const feed = (p: Pl, to: Pl) => { place(p, 20, -20); S.stats.pass[p.team]++; tick(1, { e: 'kick', kind: 'pass', p, power: 0.4, hot: false }); place(to, 36, 0); b.owner = to; S.stats.passOk[p.team]++; tick(1); b.owner = null; };
  return { S, book, field, tick, at, scene, shoot, goal, save, feed, it, nine: S.ps[9], ten: S.ps[10], foe: S.ps[13] };
};
{
  const L = lab(), { S, book, it } = L, wrong: string[] = []; let order = '';
  // when it was struck, and when it was in
  const CASES: [number, number, number, string][] = [[1, 47.2, 47.4, '45+3'], [2, 2.2, 2.4, '48'], [2, 45.9, 46.1, '90+2'], [3, 14.8, 15, '105'], [3, 14.9, 15.1, '105+1'], [4, 0.1, 0.3, '106'], [4, 14.8, 15, '120'], [4, 15.3, 15.5, '120+1']];
  for (const [period, m0, m1, want] of CASES) { L.scene(period, m0); const shot = L.shoot(L.nine); L.at(period, m1); const g = L.goal(L.nine), clip = it.reel.pool[0], said = [stamp(g.at), stamp(dated(shot, book.goals)), clip?.when]; order += said[0] + ' '; if (said.some((s) => s !== want) || g.shot !== shot || Math.abs(shot.at.m - m0) > 1e-9 || Math.abs(g.at.m - m1) > 1e-9 || clip.min !== Math.max(1, Math.ceil(S.minute))) wrong.push(`${want}: ${said}`); }
  check('book, shot list and highlight say the same minute, the time of the strike stays in the book', !wrong.length && book.goals.length === CASES.length, wrong.join(' | ') || order.trim()); check('in the order they fell, two different minutes around the break', order.startsWith('45+3 48 ') && book.goals.every((g, i, G) => !i || later(G[i - 1].at, g.at)));
  const shots = book.shots.map((s) => dated(s, book.goals)); check('no shot changes places in the list', shots.every((m, i) => !i || later(shots[i - 1], m)));
}
{
  const L = lab(), { it, book } = L; L.scene(1, 46.5); L.shoot(L.ten); L.goal(L.foe, 0); const own = it.reel.pool[0], g = book.goals[0]; check('own goal in added time', g.own && !g.shot && stamp(g.at) === '45+2' && own?.ev?.own === true && own.when === '45+2', own?.when);
  L.scene(2, 46.5); const s = L.shoot(L.ten, true); L.save(L.ten); const c = it.reel.pool[0]; check('save in added time', s.end === 'save' && c?.kind === 'save' && c.when === '90+2' && stamp(dated(s, book.goals)) === '90+2', c?.when);
}
{
  const L = lab(); L.scene(2, 45.9); L.feed(L.ten, L.nine); L.shoot(L.nine); L.at(2, 46.1); L.goal(L.nine); const deed = (by: number, kind: string) => standouts(L.S.ps, L.book, L.field).find((q) => !q.team && q.by === by)?.deeds.find((d) => d.kind === kind)?.at.map(stamp).join(), said = [deed(9, 'goal'), deed(10, 'assist')]; check('the pass to a goal has the minute of that goal', said.join() === '90+2,90+2', said.join());
}
{
  const L = lab(), { S, it, nine } = L; L.scene(4, 15.5); S.period = 5; S.time = 0; S.so = { end: 1, kicks: [[], []] } as unknown as Sim['so']; L.shoot(nine, true); L.tick(1, { e: 'so', team: 0, by: nine, gk: S.gk(1), ok: true, how: 'goal', why: '', fine: false, last: true } as unknown as Ev); L.tick(40); const c = it.reel.pool[0]; check('the kick that ends a shoot-out has no minute', !!c && c.so && c.when === '' && !L.book.goals.length);
}

// ------------------------------------------------------------------ the HUD on a page made of cardboard, as in tools/languages.ts
registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) });
class El {
  cls = new Set<string>(); style: Record<string, unknown> = { setProperty() {} }; dataset: Record<string, string> = {}; textContent = ''; innerHTML = ''; kids: El[] = []; private found = new Map<string, El>();
  get className() { return [...this.cls].join(' '); } set className(x) { this.cls = new Set(x.split(' ').filter(Boolean)); } get classList() { const c = this.cls; return { add: (x: string) => c.add(x), remove: (x: string) => c.delete(x), contains: (x: string) => c.has(x), toggle: (x: string, on = !c.has(x)) => (on ? c.add(x) : c.delete(x)) }; }
  querySelector(s: string): El { if (!this.found.has(s)) this.found.set(s, new El()); return this.found.get(s)!; } querySelectorAll() { return [new El(), new El()]; } get firstElementChild() { return this.querySelector('>'); } get lastElementChild() { return this.querySelector('<'); } appendChild(e: El) { this.kids.push(e); return e; }
  getAnimations() { return []; } animate() { return {}; } getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0 }; } focus() {} blur() {}
}
Object.assign(globalThis, { document: { createElement: () => new El() }, innerWidth: 1600, innerHeight: 900, devicePixelRatio: 1, location: { search: '' } });
const { Hud } = await import('../src/ui/hud.ts'), { TEAMS } = await import('../src/player/kit.ts'), { words } = await import('../src/ui/match-words.ts');

head('3. ON THE SCREEN');
{
  const hud = new Hud(new El() as unknown as HTMLElement), pn = (hud as unknown as { pn: El }).pn, S = new Sim({ half: 70, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8]); S.score = [2, 2]; hud.teams(TEAMS[0], TEAMS[1]);
  const at = (period: number, m: number) => { S.period = period; S.time = (m / minutes(period)) * S.len; return stamp(moment(S)); }, goals = [{ team: 1, name: 'SHUN', min: at(1, 47.4) }, { team: 1, name: 'SHUN', min: at(2, 2.4) }, { team: 0, name: 'KAYA', min: at(2, 46.1), mark: 'own' as const }, { team: 0, name: 'ONDA', min: at(4, 15.5), mark: 'pen' as const }];
  for (const l of LANGS) {
    setLang(l); const T = words(), V = texts(l); hud.panel(T.full, S, TEAMS[0], TEAMS[1], goals, []); const lists = /<div class="sc2"><div>(.*?)<\/div><div>(.*?)<\/div><\/div>/.exec(pn.innerHTML)?.slice(1) ?? []; check(`${l}: the two goals of SHUN in the panel, own goal and penalty beside them`, lists[1] === "SHUN 45+3'<br>SHUN 48'" && lists[0] === `KAYA ${T.mark.own} 90+2'<br>ONDA ${T.mark.pen} 120+1'`, lists.join(' | '));
    const file = V.file('a-b', '2-1', '45+3'), line = V.line.ready('A 2-1 B', '45+3', 12, '5'); check(`${l}: name and line of the goal film`, file.includes('_2-1_45+3') && !/[\\/:*?"<>|]/.test(file) && line.includes('45+3'), `${file} | ${line}`);
    S.period = 1; S.time = S.len * 1.04; hud.added(3); const late = hud.clock(S); S.time = S.len * 0.5; const mid = hud.clock(S); check(`${l}: the running clock is what it was`, late.time === '45:00' && late.plus === T.plus(3) && mid.time === '22:30' && mid.plus === '' && mid.half === T.period[0], `${late.time} ${late.plus}`);
  }
  const app = readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8'); check('app.ts has one minute for celebration, panel and film, and the caption has that of the moment', app.includes('min = stamp(moment(S));') && app.includes('this.goals.push({ team: e.team, name, min,') && app.includes("info = [`${min}'`,") && /this\.video\.scored\(\{[^}]*, min \}\)/.test(app) && app.includes("c.so ? T.period[4] : `${c.when}'`") && !/Math\.ceil\(S\.minute\)/.test(app));
}

// ------------------------------------------------------------------
head('4. WHOLE MATCHES');
{
  const N = 18, wrong: string[] = [], seen = { goals: 0, added: 0, extra: 0, clips: 0, crossed: 0 }, samples: string[] = [];
  for (let i = 0; i < N; i++) {
    const seed = 830000 + i, S = new Sim({ half: 50, difficulty: [0.45, 0.76, 0.95, 0.62][i % 4], seed, human: false, style: STYLES[1 + (i % 4)], extra: true }, [0.8, 0.8]), book = new Ledger(), T = new Tape(), reel = new Reel(), none = newInput(), told: string[] = [], evs = new Map<Ev, string>(), fail = (what: string) => wrong.push(`${seed}: ${what}`); S.setPhase('kickoff');
    for (let n = 0; n < 60 * 900 && S.phase !== 'full'; n++) {
      S.step(DT, none); book.step(S); reel.step(S, T, BLANK); for (const e of S.events) { if (e.e === 'goal') { const s = stamp(moment(S)); told.push(s); evs.set(e, s); if (s !== plain(S) || !SHAPE.test(s)) fail(`${s}, clock ${plain(S)}`); } if (e.e === 'phase' && (e.p === 'kickoff' || (e.p === 'setpiece' && S.set?.kind !== 'throwin'))) T.cut(); } S.events.length = 0; T.push(S.ball, S.ps);
      if (S.phase === 'goal' && S.phaseT > 0.6) { reel.flush(T, BLANK); S.afterGoal(S.lastGoal === 0 ? 1 : 0); T.cut(); } if (S.phase === 'half') S.nextHalf();
    }
    reel.flush(T, BLANK); if (S.phase !== 'full') fail('no final whistle'); if (book.goals.map((g) => stamp(g.at)).join() !== told.join()) fail(`book ${book.goals.map((g) => stamp(g.at))}, panel ${told}`); if (book.goals.some((g, k, G) => k && !later(G[k - 1].at, g.at))) fail('goals out of order'); const list = book.shots.map((s) => dated(s, book.goals)); if (list.some((m, k) => k && !later(list[k - 1], m))) fail('shots out of order');
    for (const g of book.goals) { seen.goals++; seen.added += +stamp(g.at).includes('+'); seen.extra += +(g.at.period > 2); if (g.shot) { if (stamp(dated(g.shot, book.goals)) !== stamp(g.at)) fail('shot list and goal'); seen.crossed += +(stamp(g.shot.at) !== stamp(g.at)); } } for (const s of book.shots) if (s.end !== 'goal' && dated(s, book.goals) !== s.at) fail('a shot that was no goal has moved');
    for (const c of reel.pool) { seen.clips++; if (c.so ? c.when !== '' : !SHAPE.test(c.when)) fail(`clip ${c.when}`); if (c.ev && evs.get(c.ev) !== c.when) fail(`clip ${c.when}, goal ${evs.get(c.ev)}`); } if (told.some((s) => s.includes('+')) && samples.length < 5) samples.push(told.join(' '));
  }
  check(`${N} matches: celebration, panel, book, shot list and highlights agree on every goal`, !wrong.length, wrong.slice(0, 5).join(' | ') || JSON.stringify(seen)); check('goals in added time and in extra time were among them', seen.added > 0 && seen.extra > 0, samples.join(' | '));
}
console.log(bad ? `\n${bad} FAILED` : '\nALL PASSED'); if (bad) process.exitCode = 1;
