// node tools/offline.ts [matches per club and kind, 3] [clubs, 2 = RONIN; e.g. 0,1,2,3,4] - does anybody dawdle offside while his side has the ball, and does the side still get forward?
// Every way of playing (named after the club that had it once) is held against an ordinary side ("sıradan"), the legs are the same for everybody: what is left there has nothing to do with the way they spread out (src/game/spacing.ts)
// 1. one moment, the same for both: they have only just won it, the strikers stand about level with a line that comes up. How long are they offside, and what does the man on the ball see in front of him?
// 2. short whole matches, the same seeds as tools/spacing.ts: how long somebody stands offside, in which place of the shape or on which run, and what comes of the attacks. So few of them are mostly luck
// Every limit is checked; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import type { Formation } from '../src/game/formation.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Pl, type Style } from '../src/game/types.ts';

const DT = 1 / 60, CLUBS = ['ŞİMŞEK', 'TORMENTA', 'RONIN', 'FALKEN', 'SIMBA'], RONIN = 2, GAMES = Math.max(1, Math.round(Number(process.argv[2]) || 3)), WHO = (process.argv[3] ?? `${RONIN}`).split(',').map(Number);
/** offside as tools/spacing.ts counts it, metres beyond the line; a spell longer than this is dawdling, seconds */
const OVER = 0.3, LONG = 1;
const FORMS: Formation[] = ['4-4-2', '4-3-3', '3-5-2'], ENDS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const, ORTA = 0.76, ZOR = 0.95, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
let broken = 0;
const check = (what: string, ok: boolean, info: string) => { if (!ok) broken++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(66)} ${info}`); };

// ------------------------------------------------------------------ 1. one moment
/** off = seconds offside, all strikers together; back = until the last of them is onside; across = how far to the side of the ball the furthest of them is by then; open = share of the looks with a pass forward to somebody onside */
interface Seen { off: number; back: number; across: number; open: number }
function moment(style: Style, form: Formation, level: number, end: 1 | -1, wing: 1 | -1, seed: number): Seen {
  const s = new Sim({ half: 6000, difficulty: level, seed, human: true, style, formations: [form, form] }, [0.8, 0.8]), luck = new Rng(seed), I = newInput(), z = 4 * wing; let x = -16 * end;
  s.dir = [-end as 1 | -1, end]; s.tilt = [wing, wing]; s.set = null; s.setPhase('play'); s.now = 20;
  for (const p of s.ps) { s.resetPl(p); const [a, b] = s.anchor(p, x, z, p.team === 0); Object.assign(p, { x: a + luck.range(-1, 1) + (p.team === 0 && p.role === 'DF' ? 8 * end : 0) /* they have not come up yet */, z: b + luck.range(-1, 1), face: (s.dir[p.team] * Math.PI) / 2, think: luck.next() * 0.2 }); }
  const line = s.rules.line(1), men = s.mates(1).filter((p) => p.post === 'st'); for (const p of men) Object.assign(p, { x: end * (line + luck.range(-1, 2)), z: luck.range(-14, 14) });
  const me = s.mates(1).filter((p) => p.role === 'MF').sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0]; Object.assign(me, { x, z }); s.putBall(x + 0.5 * end, z); s.ball.lastTeam = 1; s.gain(me); s.had = 1; s.wonAt = s.now;
  let back = 0, off = 0; const across: number[] = [], open: number[] = [];
  for (let i = 1; i <= 270 && s.ball.owner === me; i++) {
    for (const f of s.mates(0)) f.cool = 9; Object.assign(me, { think: 9, trickCd: 9, juke: 0 }); s.step(DT, I); s.events.length = 0; x += 3 * end * DT; Object.assign(me, { x, z, vx: 3 * end, vz: 0 }); Object.assign(s.ball, { x: x + 0.5 * end, z });
    const over = men.filter((p) => p.x * end > s.rules.line(1) + OVER).length; off += over * DT; if (over) back = i * DT; if (i > 150) across.push(Math.max(...men.map((p) => Math.abs(p.z - z))));
    if (i > 30 && i % 6 === 0) open.push(+s.mates(1).some((q) => q !== me && q.idx > 0 && (q.x - x) * end > 8 && !s.rules.beyond(q) && s.route(me, q).m >= 0.1));
  }
  return { off, back, across: mean(across), open: mean(open) };
}

// ------------------------------------------------------------------ 2. the matches
class Sums {
  looks = 0; over = 0; /** seconds with the ball, and man-seconds offside of them */ time = 0; off = 0; spells: number[] = []; jobs = new Map<string, number>(); count: Record<string, number> = {};
  add(k: string) { this.count[k] = (this.count[k] ?? 0) + 1; }
  /** so many a minute with the ball */
  rate(k: string) { return ((this.count[k] ?? 0) / this.time) * 60; }
}
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
function match(style: Style, person: boolean, seed: number, m: Sums) {
  const s = new Sim({ half: 110, difficulty: ORTA, seed, human: person, draw: true, style }, [0.8, 0.8]), I = newInput(), G = { S: s, ctl: {} as { bot?: (I: unknown) => void } }, luck = new Rng(seed), since = new Map<Pl, number>(); let had: { p: Pl; x: number } | null = null;
  Math.random = () => luck.next(); Object.assign(globalThis, { window: globalThis, __game: G }); if (person) (0, eval)(BOT); s.setPhase('kickoff');
  const onside = (p: Pl) => { const at = since.get(p); if (at !== undefined) m.spells.push(s.now - at); since.delete(p); };
  for (let n = 0; n < 40000 && s.phase !== 'full'; n++) {
    if (person) G.ctl.bot!(I); s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false;
    for (const e of s.events.splice(0)) { if (e.e === 'goal' && e.team) m.add('gol'); if (e.e === 'offside' && e.team) m.add('ofsayt düdüğü'); if (e.e === 'kick' && s.ball.shot?.by === e.p && e.p.team) m.add('şut'); }
    if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    const o = s.ball.owner, d = s.dir[1], line = s.rules.line(1), look = !!o?.idx && s.tick % 12 === 0; if (s.phase !== 'play' || s.had !== 1 || (o && o.team !== 1)) { for (const p of [...since.keys()]) onside(p); had = null; continue; }
    m.time += DT; if (look) m.looks++; if (o?.idx) { if (had && had.p !== o && (o.x - had.x) * d > 8) { m.add('öne ulaşan pas'); if (o.x * d > line - 4) m.add('son çizgide top alan'); } had = { p: o, x: o.x }; }
    for (const p of s.mates(1)) {
      if (!p.idx) continue; if (p === o || p.x * d <= line + OVER) { onside(p); continue; } if (!since.has(p)) since.set(p, s.now); m.off += DT;
      if (look) { m.over++; const J = s.slot[p.id], k = J?.run ? `koşu ${J.run.way}` : `yer ${J?.k || '-'}`; m.jobs.set(k, (m.jobs.get(k) ?? 0) + 1); }
    }
  }
}

// ------------------------------------------------------------------ the whole test
const T0 = Date.now(), two = (a: number, b: number, n = 2) => `${a.toFixed(n)} → ${b.toFixed(n)}`;
for (const club of WHO) {
  console.log(`\n${CLUBS[club]}: sıradan → kulüp`);
  for (const [name, level] of [['ORTA', ORTA], ['ZOR', ZOR]] as const) {
    const [a, b] = [STYLES[0], STYLES[club]].map((style) => FORMS.map((form) => ENDS.flatMap(([end, wing]) => Array.from({ length: 10 }, (_, i) => moment(style, form, level, end, wing, 60 + i * 11))))), of = (R: Seen[][], k: keyof Seen) => mean(R.flat().map((r) => r[k])), by = (k: keyof Seen) => FORMS.map((form, i) => `${form} ${two(of([a[i]], k), of([b[i]], k))}`).join(', ');
    check(`${name}: çizgi öne çıkarken forvetler sıradan takımdan uzun ofsaytta kalmaz`, of(b, 'off') <= of(a, 'off') + 0.01, `${two(of(a, 'off'), of(b, 'off'), 3)} adam sn; ${by('off')}; son forvet ${two(of(a, 'back'), of(b, 'back'))} sn sonra döner`);
    check(`${name}: öne açık pas azalmaz`, of(b, 'open') >= of(a, 'open') - 0.02, `${two(of(a, 'open'), of(b, 'open'), 3)}; ${by('open')}`);
    if (club === RONIN) check(`${name}: sonra yine öteki koridora geçer, en az +2 m`, of(b, 'across') >= of(a, 'across') + 2, `${two(of(a, 'across'), of(b, 'across'), 1)} m; ${by('across')}`);
  }
  const [a, b] = [STYLES[0], STYLES[club]].map((style) => { const m = new Sums(); for (const person of [true, false]) for (let g = 0; g < GAMES; g++) match(style, person, 300 + g * 7, m); return m; });
  const long = (m: Sums) => (m.spells.filter((l) => l > LONG).length / m.time) * 60, jobs = (m: Sums) => [...m.jobs].sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k} ${n}`).join(', ');
  console.log(`  ${2 * GAMES} maç, topla ${two(a.time / 60, b.time / 60, 1)} dk; ofsaytta kim: ${jobs(a)}  →  ${jobs(b)}`);
  console.log(`  topla dakikada ofsaytta ${two((a.off / a.time) * 60, (b.off / b.time) * 60, 1)} adam sn, bir kez ${two(mean(a.spells), mean(b.spells))} sn, ${LONG} sn'den uzun ${two(long(a), long(b))} kez`);
  console.log(`  topla dakikada ${['öne ulaşan pas', 'son çizgide top alan', 'şut', 'gol', 'ofsayt düdüğü'].map((k) => `${k} ${two(a.rate(k), b.rate(k))}`).join(', ')}`);
  check('ofsaytta duran, en çok 0.12', b.over / b.looks <= 0.12, two(a.over / a.looks, b.over / b.looks, 3));
}
console.log(`\n${broken ? `${broken} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = broken ? 1 : 0;
