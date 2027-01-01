// node tools/rubcards.ts [matches per row] [first seed] - where do the fouls and cards of a match come from, and has the shoulder anything to do with them?
// The rows and hands of shoulderplay.ts, chapter 6, on seeds of their own, two series unless one is asked for: what chance has done there it does not do here again. Every look of the referee is booked under what brought it about: the D shoulder, a man who gives way under a weight, two who crash, a boot, a slide, a jump.
// Luck is taken out: the same referee (rules.ts itself) judges the same contact with all of his dice, so `beklenen` is what these contacts are worth and `verilen` what he happened to give.
// temastan sonra = the two had been body to body less than two seconds before. Nothing is judged here, it only counts; the match does not notice that anybody looks.
// "önce" is the code before the rounds on the shoulder as far as numbers can bring it back, with the OLD of shoulderplay.ts; the first line shows whether it does, on a shoulder with a run-up.
import { Rng } from '../src/core/math.ts';
import { read } from '../src/game/ai.ts';
import type { Side } from '../src/game/people.ts';
import { Rules, type Contact } from '../src/game/rules.ts';
import { RUB } from '../src/game/shoulder.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 4), DT = 1 / 60, hyp = Math.hypot, started = Date.now(), DICE = Array.from({ length: 20 }, (_, i) => (i + 0.5) / 20);
const NOW = { ...RUB }, OLD = { ...RUB, PAST: 2, BACK: 3, ROUND: 0, STRAIN: 0, STANCE: 0, MUSCLE: 0, SKID: 0, CARRY: 0, READY: 0, CAUGHT: 0, FOOTING: 0 };
const CODES: [string, typeof NOW][] = [['önce', OLD], ['şimdi', NOW]], SEEDS = process.argv[3] ? [+process.argv[3]] : [61000, 62000], ROWS: [string, number, readonly Side[] | null][] = [['KOLAY', 0.45, [0]], ['ORTA', 0.76, [0]], ['ZOR', 0.95, [0]], ['2 KİŞİ', 0.76, [0, 1]], ['CPU', 0.76, null]];
const WAYS = ['D omzu', 'yaslanma', 'çarpışma', 'ayak', 'kayma', 'hava'] as const; type Way = (typeof WAYS)[number];

/** The first scene of hardhit.ts, step by step: two equal people, one runs straight on with the ball, the other one throws his shoulder in from half a step away. How often that costs him his feet, and how often he lies on the grass; hardhit.ts has written down 8.6 % for the code before CAUGHT. FOOTING only tells below a full sprint: for that one a heavier man throws it at a slower one, `power` = muscle of the runner and of the other one */
function floored(numbers: typeof NOW, v = 8, power = [1, 1]) {
  Object.assign(RUB, numbers); let hits = 0, down = 0, lies = 0; for (const side of [1, -1]) for (const [k, ph] of [0.02, 0.14, 0.27, 0.39, 0.52, 0.64, 0.77, 0.89].entries()) for (let i = 0; i < 24; i++) {
    const s = new Sim({ half: 600, difficulty: 0.76, seed: 1000 + i * 977 + k * 131, human: true, seats: [0, 1] }, [0.8, 0.8]), a = s.ps[7], b = s.ps[18], K = s.clinch, barge = K.barge.bind(K), tackle = s.tackle.bind(s); let hit = false; s.phase = 'play'; s.set = null; s.now = 20; s.dir = [1, -1]; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; }
    for (const p of [a, b]) Object.assign(p, { power: 1, speed: 1, skill: 0.8, vx: v, face: Math.PI / 2, think: 9, ph: (ph + (side > 0 ? 0 : 0.5)) % 1 }); [a.power, b.power] = power; b.ph = (b.ph + 0.25) % 1; a.x = b.x = -20; a.z = 0; b.z = -1.35 * side; for (const c of s.people.all) c.man = c.team ? b : a; s.putBall(a.x + 0.6, 0); s.gain(a); a.ownT = 1; s.sinceKick = 2; read(s);
    s.tackle = (p, shoulder = true) => { if (p === b && shoulder) tackle(p); }; K.barge = (p, o) => { barge(p, o); if (!hit && o.state === 'down') { down++; if (!/^(stumble|trip)/.test(o.clip)) lies++; } if (!hit) hits++; hit = true; };
    for (let t = 0; t < 42 && !hit; t++) { if (t < 6) a.rub.poise = 1; s.step(DT, s.people.all.map((c) => { const I = newInput(); I.mx = 1; I.sprint = v > 6; if (c.man === b && t >= 6 && t < 10) Object.assign(I.tackle, { down: true, pressed: t === 6, t: (t - 6) * DT }); return I; })); s.events.length = 0; }
  } Object.assign(RUB, NOW); return `%${((100 * down) / hits).toFixed(1)} (çimde %${((100 * lies) / hits).toFixed(1)})`;
}
console.log(`Hızla gelen omuz düz koşanı ayağından eder, 8 m/s: önce ${floored(OLD)}, şimdi ${floored(NOW)}; hardhit.ts'nin eski kodda ölçtüğü %8.6`);
{ const slow = (numbers: typeof NOW) => floored(numbers, 6, [0.95, 1.1]); console.log(`Ağır olan hafife, 6 m/s: önce ${slow(OLD)}, OLD'da FOOTING açık kalsa ${slow({ ...OLD, FOOTING: NOW.FOOTING })}, şimdi ${slow(NOW)}\n`); }

/** somebody at the keyboard, as in shoulderplay.ts */
function hand(seed: number) {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 30, n = 0; return (s: Sim, p: Pl, team: Side) => {
    const b = s.ball, own = b.owner === p, set = s.set?.taker === p, d = s.dir[team], dg = hyp(s.goalX(team) - p.x, p.z), o = b.owner && b.owner.team !== team ? b.owner : null, near = o ? hyp(o.x - p.x, o.z - p.z) : 9; wait--;
    if (n++ % 12 === 0) { let x = own || set ? d * 8 : (o ? o.x + o.vx * 0.3 : b.x + b.vx * 0.3) - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.15) + (R.next() - 0.5) * 6 : (o ? o.z + o.vz * 0.3 : b.z + b.vz * 0.3) - p.z; if (o && near < 1.9) { x = o.vx + (o.x - p.x) * 1.5; z = o.vz + (o.z - p.z) * 1.5; } const a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4), go = hyp(x, z) > 0.4; I.mx = go ? Math.cos(a) : 0; I.mz = go ? Math.sin(a) : 0; I.sprint = R.chance(0.85); }
    if (!key && wait < 0) { const press = (k: BtnName, t: number) => { key = k; left = t; wait = t + 14; }; if (set) press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(5, 22)); else if (own && dg < 22) press('shoot', R.int(16, 38)); else if (own && s.space(p.x, p.z, 1 - team) < 2.4 && R.chance(0.03)) press(R.pick(['pass', 'pass', 'through']), R.int(4, 16)); else if (o && near < 1.55 && R.chance(0.16)) press('tackle', R.chance(0.75) ? 5 : 40); else if (o && near < 3 && R.chance(0.01)) press('tackle', 34); }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], on = key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; } return I;
  };
}
/** what this contact is worth on all dice, fouls and cards 0..1: the real referee, but nothing he says gets into the match */
function worth(s: Sim, by: Pl, on: Pl, c: Contact): [number, number] {
  const was = [by.fouls, by.yellow, on.hurt]; let fouls = 0, cards = 0; for (const u of DICE) for (const v of DICE) {
    let foul = false, asked = false; const look = Object.assign(Object.create(s) as Sim, { rng: { next: () => u, chance: (p: number) => { asked = true; return v < p; } }, stats: { fouls: [0, 0] }, shown: 0, foul: null, emit: (e: { e: string }) => { if (e.e === 'foul') foul = true; }, dead() {} }); new Rules(look).contact(by, on, c); [by.fouls, by.yellow, on.hurt] = was;
    const n = asked ? 1 : DICE.length; if (foul) fouls += n; if (look.shown) cards += n; if (!asked) break;      // he has not needed the second die
  } return [fouls / DICE.length ** 2, cards / DICE.length ** 2];
}
/** one look of the referee. foul and card = on all dice, given and shown = what he did */
interface Look { code: number; match: string; row: string; how: Way; human: boolean; tail: boolean; foul: number; card: number; given: boolean; shown: boolean; text: string }
const looks: Look[] = [];
/** the legs of the computer's men, all matches: s somebody runs with the ball, s the first man is behind him and near enough to slide, slides at him, those right after body to body, slides at a loose ball */
const legs = CODES.map(() => [0, 0, 0, 0, 0]);
function play(code: number, row: number, seed: number) {
  const [name, difficulty, seats] = ROWS[row], i = seed % 1000, s = new Sim({ half: 110, difficulty, seed, human: !!seats, style: STYLES[1 + (i % 4)], seats: seats ?? undefined }, [0.8, 0.82]), H = [hand(seed + 70), hand(seed + 170)], none = newInput(), K = s.clinch as any, S = s as any, L = legs[code], rub = new Map<number, number>(), since = (p: Pl, q: Pl) => s.now - Math.max(rub.get(p.id * 22 + q.id) ?? -9, rub.get(q.id * 22 + p.id) ?? -9); let how: Way | '' = '', I: Input[] = [];
  for (const [o, f, w] of [[K, 'barge', 'D omzu'], [K, 'give', 'yaslanma'], [K, 'bump', 'çarpışma'], [S, 'chargeContact', 'ayak'], [S, 'slideContact', 'kayma']] as [any, string, Way][]) { const real = o[f].bind(o); o[f] = (...a: unknown[]) => { how = w; const r = real(...a); how = ''; return r; }; }
  const slide = s.slide.bind(s), contact = s.rules.contact.bind(s.rules); s.slide = (p) => { const o = s.ball.owner; slide(p); if (p.state !== 'slide' || (seats && s.who(p))) return; L[o ? 2 : 4]++; if (o && since(p, o) < 2) L[3]++; };
  s.rules.contact = (by, on, c) => {
    if (s.phase !== 'play') return; const [foul, card] = worth(s, by, on, c), n = s.events.length, b = s.ball, back = ((on.x - by.x) * Math.sin(on.face) + (on.z - by.z) * Math.cos(on.face)) / (hyp(on.x - by.x, on.z - by.z) || 1), last = since(by, on), me = seats ? s.people.all.findIndex((q) => q.man === by) : -1, D = me < 0 ? null : I[me].tackle, away = hyp(b.x - by.x, b.z - by.z), whose = b.owner === on ? 'onda' : `${away.toFixed(1)} m, ${b.last === on ? 'ondan' : 'başkasından'} ${s.sinceKick.toFixed(2)} s önce çıktı`;
    contact(by, on, c); const e = s.events.slice(n).find((q) => q.e === 'foul'), sev = e?.e === 'foul' ? e.sev : 0, shown = !!e && s.shown > 0;
    looks.push({ code, match: `${row} ${seed}`, row: name, how: how || 'hava', human: me >= 0, tail: last < 2, foul, card, given: !!e, shown, text: `${name} ${seed}, ${s.now.toFixed(1)} s: ${how || 'hava'}, ${D ? `insan${D.down ? ` (D ${D.t.toFixed(2)} s basılı)` : ''}` : 'bilgisayar'}, ${back > 0.5 ? 'arkadan' : back < -0.5 ? 'önden' : 'yandan'} ${back.toFixed(2)}, ${c.ball ? 'top yakın' : 'topsuz'}${c.late ? ', geç' : ''}, hız ${c.speed.toFixed(1)}, top ${whose}, son temas ${last > 9 ? 'yok' : `${last.toFixed(1)} s önce`}, ağırlık ${sev.toFixed(2)}${shown ? (s.shown > 1 ? ' KIRMIZI' : ' sarı') : ''}` });
  };
  s.setPhase('kickoff'); for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) {
    if (seats) I = s.people.all.map((c, k) => H[k](s, c.man, c.team)); s.step(DT, seats ? I : none); s.events.length = 0; for (const p of s.ps) if (p.rub.foe && p.rub.press > 0.3) rub.set(p.id * 22 + p.rub.foe.id, s.now);
    const o = s.ball.owner, v = o ? hyp(o.vx, o.vz) : 0, p = o && s.press[1 - o.team]; if (s.phase === 'play' && o?.idx && v > 4.5) { L[0] += DT; if (p && p.state === 'move' && !(seats && s.who(p))) { const x = o.x - p.x, z = o.z - p.z, d = hyp(x, z); if (d > 1.4 && d < 3.3 && x * o.vx + z * o.vz > 0.5 * d * v) L[1] += DT; } }
    if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  }
}
CODES.forEach(([, numbers], code) => { Object.assign(RUB, numbers); for (const seed of SEEDS) ROWS.forEach((_, row) => { for (let i = 0; i < MATCHES; i++) play(code, row, seed + i); }); }); Object.assign(RUB, NOW);

const N = MATCHES * ROWS.length * SEEDS.length, sum = (a: Look[], f: (l: Look) => number) => a.reduce((x, l) => x + f(l), 0), per = (x: number, n = N) => (x / n).toFixed(2), of = (code: number, f: (l: Look) => boolean = () => true) => looks.filter((l) => l.code === code && f(l));
/** per match, and the share of chance in it: one standard error over n matches */
const mean = (a: Look[], f: (l: Look) => number, n = N) => { const m = new Map<string, number>(); for (const l of a) m.set(l.match, (m.get(l.match) ?? 0) + f(l)); const x = sum(a, f) / n; return { x, e: Math.sqrt([...m.values()].reduce((y, k) => y + (k - x) ** 2, (n - m.size) * x * x) / Math.max(1, n - 1) / n) }; };
const both = (f: (l: Look) => number, g: (l: Look) => boolean = () => true, n = N) => { const [o, w] = [0, 1].map((c) => mean(of(c, g), f, n)), e = hyp(o.e, w.e); return `${o.x.toFixed(2)} → ${w.x.toFixed(2)} (fark ${(w.x - o.x).toFixed(2)} ±${e.toFixed(2)})`; }, FOUL = (l: Look) => l.foul, CARD = (l: Look) => l.card, GIVEN = (l: Look) => +l.given, SHOWN = (l: Look) => +l.shown;
console.log(`${N} maç, maç başına, önce → şimdi; ± = rastlantının payı (1 standart hata)\n  faul beklenen ${both(FOUL)}, verilen ${both(GIVEN)}\n  kart beklenen ${both(CARD)}, verilen ${both(SHOWN)}`);
for (const seed of SEEDS) console.log(`  tohum ${seed}: kart beklenen ${both(CARD, (l) => l.match.includes(` ${seed / 1000}`), N / SEEDS.length)}`);
for (const [r] of ROWS) console.log(`  ${r.padEnd(8)} kart beklenen ${both(CARD, (l) => l.row === r, N / ROWS.length)}, faul ${both(FOUL, (l) => l.row === r, N / ROWS.length)}`);
console.log('Neden:'); for (const w of WAYS) { const g = (l: Look) => l.how === w, tail = (c: number, f: (l: Look) => number) => per(sum(of(c, (l) => g(l) && l.tail), f)), men = (c: number, f: (l: Look) => number) => per(sum(of(c, (l) => g(l) && l.human), f)); console.log(`  ${w.padEnd(9)} bakılan ${per(of(0, g).length)} → ${per(of(1, g).length)}, faul ${both(FOUL, g)}, kart ${both(CARD, g)}; temastan sonra faul ${tail(0, FOUL)} → ${tail(1, FOUL)} kart ${tail(0, CARD)} → ${tail(1, CARD)}; insandan faul ${men(0, FOUL)} → ${men(1, FOUL)}`); }
console.log(`Bilgisayarın bacakları: ${['topla koşulan süre', 'arkasında kayma mesafesinde', 'topu olana kayma', 'temastan sonra kayma', 'boş topa kayma'].map((w, i) => `${w} ${per(legs[0][i])} → ${per(legs[1][i])}`).join(', ')}`);
console.log('\nOmuzdan çalınan fauller, şimdi:'); for (const l of of(1, (l) => l.given && WAYS.indexOf(l.how) < 3)) console.log(`  ${l.text}`);
console.log('\nKartlar, şimdi:'); for (const l of of(1, (l) => l.shown)) console.log(`  ${l.text}`);
console.log(`\n${((Date.now() - started) / 1000).toFixed(0)} s`);
