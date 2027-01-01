// node tools/feetfirst.ts [matches per row] - does the computer go to ground for a ball it can see it will not get?
// 1. the map: one man runs with the ball, the other one goes down from every place around him. What does the slide itself (sim.ts) make of it, and does `slides` in ai.ts, by which the computer decides, know that?
// 2. the runaway: somebody at the keyboard runs with the ball, one of the computer's men is after him, by himself. Thousands of short scenes: how often does he go down, what does he get, and does the runner lose the ball any more often than before?
// 3. whole matches with the hands of rubcards.ts: every slide at a man with the ball, where from, what became of it, and what it was worth to the referee on all of his dice.
// "önce" is the code that went down for everything within reach: the same numbers with 1 for how readily he does that. 1 and 2 are checked, the exit code is 1 when a limit is broken; 3 only counts.
import { Rng } from '../src/core/math.ts';
import { read, SLIDE, slides } from '../src/game/ai.ts';
import type { Side } from '../src/game/people.ts';
import { mate } from '../src/game/pressure.ts';
import { Rules, type Contact } from '../src/game/rules.ts';
import { sight } from '../src/game/sight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 12), DT = 1 / 60, hyp = Math.hypot, started = Date.now(), DICE = Array.from({ length: 20 }, (_, i) => (i + 0.5) / 20);
const NOW = { ...SLIDE }, OLD = { ...SLIDE, BLUNT: 1, SHARP: 1, TAKES: 1 }, CODES = [OLD, NOW], ROWS: [string, number, readonly Side[] | null][] = [['KOLAY', 0.45, [0]], ['ORTA', 0.76, [0]], ['ZOR', 0.95, [0]], ['2 KİŞİ', 0.76, [0, 1]], ['CPU', 0.76, null]];
let broken = 0; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(62)} ${value}`); };
const share = <T>(a: T[], f: (x: T) => boolean) => a.filter(f).length / (a.length || 1), pc = (x: number) => `%${(100 * x).toFixed(x && x < 0.1 ? 1 : 0)}`, sum = <T>(a: T[], f: (x: T) => number) => a.reduce((x, n) => x + f(n), 0);

/** one slide of the computer's at a man with the ball. says = what he expected of it (`slides`), back = cosine between his way to the man and the way that one runs, end = what he got first, won = his side had the ball next */
interface Slide { p: Pl; at: number; row: string; says: number; back: number; far: number; end: '' | 'top' | 'adam' | 'boş'; won: -1 | 0 | 1; foul: number; card: number }
const tail = (n: Slide) => n.back > 0.5, vain = (n: Slide) => n.end !== 'top';
/** what this contact is worth on all dice, as in rubcards.ts: the real referee, but nothing he says gets into the match */
function worth(s: Sim, by: Pl, on: Pl, c: Contact): [number, number] {
  const was = [by.fouls, by.yellow, on.hurt]; let fouls = 0, cards = 0; for (const u of DICE) for (const v of DICE) {
    let foul = false, asked = false; const look = Object.assign(Object.create(s) as Sim, { rng: { next: () => u, chance: (p: number) => { asked = true; return v < p; } }, stats: { fouls: [0, 0] }, shown: 0, foul: null, emit: (e: { e: string }) => { if (e.e === 'foul') foul = true; }, dead() {} }); new Rules(look).contact(by, on, c); [by.fouls, by.yellow, on.hurt] = was;
    const n = asked ? 1 : DICE.length; if (foul) fouls += n; if (look.shown) cards += n; if (!asked) break;      // he has not needed the second die
  } return [fouls / DICE.length ** 2, cards / DICE.length ** 2];
}
/** notes every such slide of this match. What comes back has to be called after every step, before the events are gone */
function watch(s: Sim, row: string, out: Slide[]) {
  let on: Slide[] = []; const slide = s.slide.bind(s), contact = s.rules.contact.bind(s.rules);
  s.slide = (p) => {
    const o = s.ball.owner, e = o && sight(s, p, o, s.cpu(p.team) ? s.cfg.difficulty : s.cfg.human ? mate(s, p.team) : 0.62) /* the same eyes as in ai.ts, or looking would change the match */, says = e ? slides(p, e) : 0, went = p.state === 'move'; slide(p); if (!e || !went || p.state !== 'slide' || (s.cfg.human && s.who(p))) return;
    const x = e.x - p.x, z = e.z - p.z, n: Slide = { p, at: s.now, row, says, back: (x * e.vx + z * e.vz) / (hyp(x, z) * hyp(e.vx, e.vz) || 1), far: hyp(x, z), end: '', won: 0, foul: 0, card: 0 }; on.push(n); out.push(n);
  };
  s.rules.contact = (by, q, c) => { const n = c.slide && s.phase === 'play' ? on.find((k) => k.p === by && k.p.state === 'slide') : null; if (n) { const [foul, card] = worth(s, by, q, c); n.foul += foul; n.card += card; } contact(by, q, c); };
  return () => {
    for (const n of on) {
      if (!n.end) n.end = n.p.state !== 'slide' ? 'boş' : n.p.slideHit ? 'top' : s.events.some((e) => e.e === 'tackle' && e.p === n.p) ? 'adam' : '';      // the ball is asked for before the man in the same step, as in slideContact
      if (!n.won) { const o = s.ball.owner; if (s.phase !== 'play') n.won = -1; else if (o && s.now - n.at > 0.3) n.won = o.team === n.p.team ? 1 : -1; }
    } on = on.filter((n) => !(n.end && n.won) && s.now - n.at < 3);
  };
}
const button = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** a pitch with nobody on it but the runner and the man after him */
function two(level: number, seed: number): [Sim, Pl, Pl] {
  const s = new Sim({ half: 600, difficulty: level, seed, human: true, seats: [0], style: STYLES[1 + (seed % 4)] }, [0.8, 0.82]), a = s.ps[9], b = s.ps[15]; s.phase = 'play'; s.set = null; s.now = 20; s.dir = [1, -1]; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } s.ctrl = a; return [s, a, b];
}

// ------------------------------------------------------------------ 1
console.log('1. Nereden kayınca ne alınır? T top, A adam (top gelmeden), . hiçbiri; küçük harf ve virgül: bilgisayarın öngörüsü tutmuyor');
{
  const CELL: Record<number, string> = { 1: 'T', [-1]: 'A', 0: '.' }, LA = [0, 0.4, 0.8, 1.2, 1.6, 2, 2.4], n = [0, 0]; let same = 0, all = 0, behind = 0, beside = 0;
  for (const v of [5.5, 7, 8.2]) { console.log(`  ${v} m/s koşana, satır: kaç m geriden, sütun: kaç m yandan (${LA.join(' ')})`); for (const al of [2.8, 2.4, 2, 1.6, 1.2, 0.8, 0.4, 0, -0.8, -1.6]) { let text = ''; for (const la of LA) {
    const got = [0, 0, 0]; let fit = 0; for (const ph of [0.1, 0.35, 0.6, 0.85]) for (const side of [1, -1]) {
      const [s, a, b] = two(0.76, 7), I = newInput(); Object.assign(a, { x: -30, z: 0, vx: v, face: Math.PI / 2, ph, speed: v / (0.96 * (v > 6 ? 8.6 : 6.1)) }); Object.assign(b, { x: 40, z: 20 }); s.putBall(a.x + 0.6, 0); s.gain(a); s.sinceKick = 2; read(s); I.mx = 1; I.sprint = v > 6;
      for (let t = 0; t < 30; t++) s.step(DT, I); s.resetPl(b); Object.assign(b, { x: a.x - al, z: la * side, vx: Math.min(8.2, a.vx + 0.4), face: Math.PI / 2 }); if (al < 1) { const x = s.ball.x + 1 - b.x, z = s.ball.z - b.z, l = hyp(x, z); Object.assign(b, { vx: (6 * x) / l, vz: (6 * z) / l, face: Math.atan2(x, z), wx: x / l, wz: z / l }); } else b.wx = 1;
      const out: Slide[] = [], after = watch(s, '', out), says = slides(b, { x: a.x, z: a.z, vx: a.vx, vz: a.vz, cut: 0, ball: hyp(s.ball.x - a.x, s.ball.z - a.z) }); s.slide(b); b.lock = 1 /* he does not see him in time to jump */; s.events.length = 0; for (let t = 0; t < 72 && !out[0].end; t++) { s.step(DT, I); after(); s.events.length = 0; }
      const is = out[0].end === 'top' ? 1 : out[0].end === 'adam' ? -1 : 0; got[is + 1]++; if (is === says) fit++; if (al >= 1.2 && la <= 0.4) { n[0]++; behind += +(is > 0); } if (al <= 0 && la >= 1.2) { n[1]++; beside += +(is > 0); }
    }
    all += 8; same += fit; const k = got.indexOf(Math.max(...got)) - 1; text += ` ${fit > 4 ? CELL[k] : CELL[k].toLowerCase().replace('.', ',')}  `;
  } console.log(`    ${al.toFixed(1).padStart(4)} ${text}`); } }
  check('öngörü ile gerçek kayma aynı', same / all > 0.85, pc(same / all)); check('sırtından topa ulaşılmaz, yandan ulaşılır', behind / n[0] < 0.1 && beside / n[1] > 0.5, `sırtından ${pc(behind / n[0])}, yandan ${pc(beside / n[1])}`);
}

// ------------------------------------------------------------------ 2
/** lost = the ball is not his any more and nobody has fouled him, way = metres up the pitch until then */
interface Run { lost: boolean; way: number; slides: Slide[] }
/** three seconds or until the ball is gone: he sprints up the pitch, now and then the arrow goes to another of the eight ways. The other one starts behind him, every second time beside or in front of him */
function runaway(level: number, seed: number): Run {
  const [s, a, b] = two(level, seed), R = new Rng(seed * 31 + 5), I = newInput(), out: Slide[] = [], after = watch(s, '', out), v = R.range(5.5, 8.2), x0 = -22; let turn = 0, foul = false;
  const step = () => { s.step(DT, I); after(); foul ||= s.events.some((e) => e.e === 'foul'); s.events.length = 0; };
  Object.assign(a, { x: x0, z: R.range(-12, 12), vx: v, face: Math.PI / 2, ph: R.next() }); Object.assign(b, { face: Math.PI / 2, ph: R.next() }, seed % 8 < 4 ? { x: x0 - R.range(1, 4), z: a.z + R.range(-2.5, 2.5), vx: Math.min(8, v + R.range(-0.5, 1)) } : { x: x0 + R.range(0, 9), z: a.z + R.range(3, 8) * (R.chance(0.5) ? 1 : -1), vx: R.range(0, 5) }); s.putBall(x0 + 0.6, a.z); s.gain(a); a.ownT = 1; s.sinceKick = 2; read(s);
  I.sprint = true; for (let t = 0; t < 180 && s.phase === 'play' && s.ball.owner === a; t++) { if (t % 30 === 29 && R.chance(0.4)) turn = R.pick([0, 0, 1, -1]); I.mx = Math.cos((turn * Math.PI) / 4); I.mz = Math.sin((turn * Math.PI) / 4); step(); }
  const lost = s.ball.owner !== a, way = a.x - x0; for (let t = 0; t < 90 && out.some((n) => !n.end); t++) step(); return { lost: lost && !foul, way, slides: out };
}
const RUNS = 2000; console.log(`\n2. Topla kaçan ve peşindeki tek adam, ${RUNS} sahne, önce → şimdi`);
for (const [name, level] of ROWS.slice(0, 3)) {
  const runs = CODES.map((c) => { Object.assign(SLIDE, c); return Array.from({ length: RUNS }, (_, i) => runaway(level, 3000 + i)); }), S = runs.map((r) => r.flatMap((x) => x.slides)), both = (f: (c: number) => string) => `${f(0)} → ${f(1)}`, count = (f: (n: Slide) => boolean) => S.map((a) => a.filter(f).length), lost = runs.map((r) => share(r, (x) => x.lost)), err = Math.sqrt(sum(lost, (p) => p * (1 - p)) / RUNS);
  console.log(`  ${name.padEnd(6)} kayma ${both((c) =>`${S[c].length}`)}, topu bulan ${both((c) =>pc(share(S[c], (n) => !vain(n))))}, faul ${both((c) =>sum(S[c], (n) => n.foul).toFixed(0))}, kart ${both((c) =>sum(S[c], (n) => n.card).toFixed(0))}, alınan yol ${both((c) =>(sum(runs[c], (x) => x.way) / RUNS).toFixed(1))} m`);
  const air = count((n) => tail(n) && n.says === 0), legs = count((n) => tail(n) && n.says < 0), ball = count((n) => !vain(n));
  check(`${name}: arkadan, göre göre boşluğa kayma yarıdan aza iner`, air[1] < 0.5 * air[0] && air[1] > 0, air.join(' → ')); check(`${name}: arkasında kimse yokken bacağa giden taktik kayma durur`, legs[1] < legs[0] && legs[1] > 0.4 * legs[0], legs.join(' → '));
  check(`${name}: topu alan kaymalar durur`, ball[1] > 0.8 * ball[0], ball.join(' → ')); check(`${name}: koşan topu daha sık yitirmez`, lost[1] < lost[0] + 2 * err, `${both((c) =>pc(lost[c]))} ±${(100 * err).toFixed(1)}`);
}
Object.assign(SLIDE, NOW);

// ------------------------------------------------------------------ 3
/** somebody at the keyboard, as in rubcards.ts */
function hand(seed: number) {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 30, n = 0; return (s: Sim, p: Pl, team: Side) => {
    const b = s.ball, own = b.owner === p, set = s.set?.taker === p, d = s.dir[team], dg = hyp(s.goalX(team) - p.x, p.z), o = b.owner && b.owner.team !== team ? b.owner : null, near = o ? hyp(o.x - p.x, o.z - p.z) : 9; wait--;
    if (n++ % 12 === 0) { let x = own || set ? d * 8 : (o ? o.x + o.vx * 0.3 : b.x + b.vx * 0.3) - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.15) + (R.next() - 0.5) * 6 : (o ? o.z + o.vz * 0.3 : b.z + b.vz * 0.3) - p.z; if (o && near < 1.9) { x = o.vx + (o.x - p.x) * 1.5; z = o.vz + (o.z - p.z) * 1.5; } const a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4), go = hyp(x, z) > 0.4; I.mx = go ? Math.cos(a) : 0; I.mz = go ? Math.sin(a) : 0; I.sprint = R.chance(0.85); }
    if (!key && wait < 0) { const press = (k: BtnName, t: number) => { key = k; left = t; wait = t + 14; }; if (set) press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(5, 22)); else if (own && dg < 22) press('shoot', R.int(16, 38)); else if (own && s.space(p.x, p.z, 1 - team) < 2.4 && R.chance(0.03)) press(R.pick(['pass', 'pass', 'through']), R.int(4, 16)); else if (o && near < 1.55 && R.chance(0.16)) press('tackle', R.chance(0.75) ? 5 : 40); else if (o && near < 3 && R.chance(0.01)) press('tackle', 34); }
    if (--left < 0) key = ''; for (const k of BTNS) button(I, k, key === k); return I;
  };
}
interface Match { row: string; slides: Slide[]; cards: number; goals: [number, number]; shots: [number, number]; poss: number; steals: number }
function play(row: number, i: number): Match {
  const [name, difficulty, seats] = ROWS[row], seed = 71000 + i, s = new Sim({ half: 110, difficulty, seed, human: !!seats, style: STYLES[1 + (i % 4)], seats: seats ?? undefined }, [0.8, 0.82]), H = [hand(seed + 70), hand(seed + 170)], none = newInput(), out: Slide[] = [], after = watch(s, name, out); let steals = 0;
  s.setPhase('kickoff'); for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) { s.step(DT, seats ? s.people.all.map((c, k) => H[k](s, c.man, c.team)) : none); after(); for (const e of s.events) if (e.e === 'steal' && e.p.team) steals++; s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); }
  const [a, b] = s.stats.poss; return { row: name, slides: out, cards: s.stats.cards[0] + s.stats.cards[1], goals: s.score, shots: [s.stats.shots[0], s.stats.shots[1]], poss: a / (a + b), steals };
}
const games = CODES.map((c) => { Object.assign(SLIDE, c); return ROWS.flatMap((_, row) => Array.from({ length: MATCHES }, (_, i) => play(row, i))); }); Object.assign(SLIDE, NOW);
/** mean per match, before and now, and the share of chance in the difference: one standard error */
function pair(row: string, f: (g: Match) => number, k = 2) {
  const [o, w] = games.map((g) => { const a = g.filter((m) => !row || m.row === row), x = sum(a, f) / a.length; return { x, e: sum(a, (m) => (f(m) - x) ** 2) / Math.max(1, a.length - 1) / a.length }; }); return `${o.x.toFixed(k)} → ${w.x.toFixed(k)} ±${Math.sqrt(o.e + w.e).toFixed(k)}`;
}
console.log(`\n3. Bütün maçlar, satır başına ${MATCHES}, maç başına önce → şimdi, ± = farkta rastlantının payı`);
for (const [name, g] of [['arkadan', tail], ['yandan, önden', (n: Slide) => !tail(n)]] as [string, (n: Slide) => boolean][]) { const f = (h: (n: Slide) => number) => pair('', (m) => sum(m.slides.filter(g), h)); console.log(`  ${name.padEnd(13)} kayma ${f(() => 1)}; önce top ${f((n) => +!vain(n))}, önce adam ${f((n) => +(n.end === 'adam'))}, boş ${f((n) => +(n.end === 'boş'))}; top takımda kaldı ${f((n) => +(n.won > 0))}; faul ${f((n) => n.foul)}, kart ${f((n) => n.card)}`); }
for (const [name] of ROWS) console.log(`  ${name.padEnd(6)} kayma ${pair(name, (m) => m.slides.length, 1)}, arkadan boşuna ${pair(name, (m) => m.slides.filter((n) => tail(n) && vain(n)).length)}; kaymadan faul ${pair(name, (m) => sum(m.slides, (n) => n.foul))}, kart ${pair(name, (m) => sum(m.slides, (n) => n.card))}, bütün kartlar ${pair(name, (m) => m.cards)}\n         gol ${pair(name, (m) => m.goals[0], 1)} / ${pair(name, (m) => m.goals[1], 1)}, şut ${pair(name, (m) => m.shots[0], 1)} / ${pair(name, (m) => m.shots[1], 1)}, topa sahip olma ${pair(name, (m) => 100 * m.poss, 0)}, ikinci takımın kaptığı top ${pair(name, (m) => m.steals, 1)}`);
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken) process.exit(1);
