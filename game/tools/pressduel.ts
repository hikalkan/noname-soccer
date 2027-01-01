// node tools/pressduel.ts [matches per row] - what does it cost to simply run on, and what does a shoulder bring to him who uses his body well?
// 1. the man at the keyboard runs straight on beside a computer's defender: how often he loses the ball and to what, and the same for him who leans against the other one
// 2. whole matches with three hands on the keys: one that taps at random, one that waits until he is level and half a step away, one that hammers the button whenever somebody is near; and two people against each other
// Not the same scenes and seeds as in reaction.ts and clash.ts: what holds there has to hold here as well.
// The numbers in front of the arrow are what this very file measured on the code in which the computer's shoulder was worth nearly as much glued to the other one as with a run-up, and a person's own run-up counted for little. Two people play by the same rule as then. Every limit is checked; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 60), DT = 1 / 60, hyp = Math.hypot, started = Date.now();
let broken = 0; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(66)} ${value}`); };
const pc = (x: number) => `%${Math.round(100 * x)}`, share = <T>(a: T[], f: (x: T) => boolean) => a.filter(f).length / (a.length || 1);
const LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const;

// ------------------------------------------------------------------ 1. straight on
/** metres from the middle towards the goal he attacks, and to the side */
const PLACES: [number, number][] = [[-22, -8], [-6, 6], [4, -18], [20, 9]];
/** where the defender comes from and how fast, how fast the other one runs, and after how many steps it counts */
const CLOSING = { 'koşup gelen': { at: [10, 1.2], v: -6.2, run: 7.5, sprint: true, after: 48 }, 'karşılayan': { at: [2.8, 0.7], v: 4, run: 5, sprint: false, after: 36 }, 'yan yana': { at: [0.2, 1.6], v: 8, run: 8, sprint: true, after: 27 } } as const;
type Closing = keyof typeof CLOSING;
interface Run { closing: Closing; /** what took the ball off him, '' = he still has it */ by: string }
/** `leans` = shoulder on shoulder he turns the arrow into the other man instead of holding it straight on */
function straight(difficulty: number, place: number, closing: Closing, side: 1 | -1, seed: number, leans: boolean): Run {
  const s = new Sim({ half: 600, difficulty, seed, human: true }, [0.8, 0.8]), R = new Rng(seed * 17 + 3), c = CLOSING[closing], a = s.ps[7], b = s.ps[18], I = newInput(), r: Run = { closing, by: '' }, x = PLACES[place][0] + R.range(-2, 2), z = PLACES[place][1] * side + R.range(-1, 1); s.phase = 'play'; s.set = null; s.dir = [1, -1];
  for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } const put = (p: Pl, px: number, pz: number, v: number, way: number) => Object.assign(p, { x: px, z: pz, vx: v, vz: 0, face: (way * Math.PI) / 2 - 0.05, power: 1, speed: 1, skill: 0.8, think: 0.1, ph: R.next() });
  put(a, x, z, c.run, 1); put(b, x + c.at[0], z + c.at[1] * R.range(0.4, 1) * (R.chance(0.5) ? 1 : -1), c.v, closing === 'yan yana' ? 1 : -1); s.putBall(a.x + 0.6, a.z); s.gain(a); a.ownT = 1; s.ctrl = a; s.sinceKick = 2;
  // whoever is at work in the step in which he loses it has taken it
  let at = ''; const K = s.clinch, S = s as unknown as Record<'chargeContact' | 'slideContact', (p: Pl) => void>, barge = K.barge.bind(K), charge = S.chargeContact.bind(s), slide = S.slideContact.bind(s); K.barge = (p, o) => { at = 'omuz'; barge(p, o); }; S.chargeContact = (p) => { at = 'ayak'; charge(p); }; S.slideContact = (p) => { at = 'kayma'; slide(p); };
  for (let k = 0; k < c.after + 144; k++) {
    const lean = leans && a.rub.foe && a.rub.press > 0.15 ? Math.sign(a.rub.z) : 0, l = hyp(1, lean); I.mx = 1 / l; I.mz = lean / l; I.sprint = c.sprint || k > c.after; at = ''; s.step(DT, I); s.events.length = 0; if (s.phase !== 'play') return r; if (s.ball.owner !== a) { r.by = at || 'yaslanma'; return r; }
  } return r;
}

// ------------------------------------------------------------------ 2. matches
type Hand = 'rastgele' | 'doğru an' | 'asılan';
/** somebody at the keyboard as in clash.ts: runs, passes and shoots alike, but has his own idea of when to throw his shoulder in */
function hand(seed: number, how: Hand) {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 30, n = 0; return (s: Sim, p: Pl, team: Side) => {
    const b = s.ball, own = b.owner === p, set = s.set?.taker === p, d = s.dir[team], dg = hyp(s.goalX(team) - p.x, p.z), o = b.owner && b.owner.team !== team ? b.owner : null, near = o ? hyp(o.x - p.x, o.z - p.z) : 9; wait--;
    if (n++ % 12 === 0) { let x = own || set ? d * 8 : (o ? o.x + o.vx * 0.3 : b.x + b.vx * 0.3) - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.15) + (R.next() - 0.5) * 6 : (o ? o.z + o.vz * 0.3 : b.z + b.vz * 0.3) - p.z; if (o && near < 1.9) { x = o.vx + (o.x - p.x) * 1.5; z = o.vz + (o.z - p.z) * 1.5; } const a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4), go = hyp(x, z) > 0.4; I.mx = go ? Math.cos(a) : 0; I.mz = go ? Math.sin(a) : 0; I.sprint = R.chance(0.85); }
    const press = (k: BtnName, t: number, rest = 14) => { key = k; left = t; wait = t + rest; };
    if (!key && wait < 0) {
      if (set) press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(5, 22)); else if (own && dg < 22) press('shoot', R.int(16, 38)); else if (own && s.space(p.x, p.z, 1 - team) < 2.4 && R.chance(0.03)) press(R.pick(['pass', 'pass', 'through']), R.int(4, 16));
      else if (o && how === 'rastgele') { if (near < 1.55 && R.chance(0.16)) press('tackle', R.chance(0.75) ? 5 : 40); else if (near < 3 && R.chance(0.01)) press('tackle', 34); }
      else if (o && how === 'asılan') { if (near < 2) press('tackle', 4, 4); }
      else if (o) { const v = hyp(o.vx, o.vz) || 1, ahead = ((o.x - p.x) * o.vx + (o.z - p.z) * o.vz) / v, along = p.vx * o.vx + p.vz * o.vz > 0.6 * v * hyp(p.vx, p.vz); if (along && v > 4 && Math.abs(ahead) < 0.55 && near > 1.05 && near < 1.45 && R.chance(0.3)) press('tackle', 5, 55); else if (near < 3 && near > 1.5 && R.chance(0.02)) press('tackle', 34); }
    }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], on = key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; } return I;
  };
}
/** one shoulder that has landed */
interface Hit { team: Side; /** the pace of the man it hit */ v: number; clean: boolean; back: boolean; trips: boolean; lies: boolean; /** he had the ball, and a second later the other side had it */ had: boolean; won: boolean }
interface Tally { hits: Hit[]; fouls: number; byShoulder: number; goals: [number, number] }
function matches(difficulty: number, seats: readonly Side[], how: Hand): Tally {
  const T: Tally = { hits: [], fouls: 0, byShoulder: 0, goals: [0, 0] };
  for (let i = 0; i < MATCHES; i++) {
    const s = new Sim({ half: 110, difficulty, seed: 31000 + i, human: true, style: STYLES[1 + (i % 4)], seats }, [0.8, 0.82]), H = [hand(500 + i, how), hand(900 + i, how)], K = s.clinch, barge = K.barge.bind(K); let open: { h: Hit; t: number }[] = [];
    K.barge = (p, o) => {
      const h: Hit = { team: p.team, v: hyp(o.vx, o.vz), clean: false, back: false, trips: false, lies: false, had: s.ball.owner === o, won: false }, k = s.events.length; barge(p, o); const E = s.events.slice(k), e = E.find((q) => q.e === 'tackle'), S = e?.e === 'tackle' ? e.s : 0; h.clean = S > 0.3; h.back = S === 0.24;
      if (o.state === 'down') { if (o.clip.startsWith('stumble') || o.clip.startsWith('trip')) h.trips = true; else h.lies = true; } if (E.some((q) => q.e === 'foul')) T.byShoulder++; T.hits.push(h); open.push({ h, t: 0 });
    };
    s.setPhase('kickoff'); for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) {
      s.step(DT, s.people.all.map((c, k) => H[k](s, c.man, c.team))); for (const e of s.events) if (e.e === 'foul') T.fouls++; s.events.length = 0; open = open.filter((w) => { if (s.ball.owner?.team === w.h.team) w.h.won = true; return !w.h.won && (w.t += DT) < 1.2; });
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    } T.goals[0] += s.score[0]; T.goals[1] += s.score[1];
  } return T;
}

// ------------------------------------------------------------------ before and now
/** ball lost by the man who runs straight on: at all, and to a man beside him; the same two for the one who leans against him */
const RUN: Record<string, number[]> = { KOLAY: [0.28, 0, 0.26, 0], ORTA: [0.75, 0.82, 0.47, 0.25], ZOR: [0.93, 0.95, 0.76, 0.48] };
/** 60 matches each, per match: shoulders of the first side, clean, staggered, floored, bounced off, ball won; floored by the other side; all fouls */
const MATCH: Record<string, number[]> = { 'KOLAY rastgele': [4.13, 2.72, 0.13, 0.27, 0.42, 1.63, 0, 2.68], 'ORTA rastgele': [4.33, 1.95, 0.03, 0.05, 1.22, 1.07, 0.05, 3.48], 'ORTA doğru an': [1.53, 1.05, 0.02, 0.07, 0.18, 0.53, 0.02, 2.12], 'ORTA asılan': [3.93, 1.22, 0.03, 0.05, 1.73, 0.82, 0.08, 3.18], 'ZOR rastgele': [4.57, 1.53, 0.05, 0.02, 1.8, 0.87, 0.08, 4.27], '2 KİŞİ': [12.08, 4.7, 0.1, 0.52, 4.02, 3.97, 0.4, 6.15] };

console.log('1. Düz koşan ve yaslanan (insan topla koşar, bilgisayar basar, 2.4 s)');
const run: Record<string, number[]> = {};
for (const [name, level] of LEVELS) {
  const both = [false, true].map((leans) => (Object.keys(CLOSING) as Closing[]).flatMap((c) => PLACES.flatMap((_, p) => ([1, -1] as const).flatMap((side) => Array.from({ length: 40 }, (_, i) => straight(level, p, c, side, 7000 + i * 8 + p * 2 + (side > 0 ? 0 : 1), leans)))))); run[name] = both.flatMap((a) => [share(a, (r) => !!r.by), share(a.filter((r) => r.closing === 'yan yana'), (r) => !!r.by)]);
  both.forEach((a, i) => console.log(`  ${name.padEnd(6)} ${(i ? 'karşı yaslanan' : 'düz koşan').padEnd(15)} kaptırır ${pc(RUN[name][i * 2])} → ${pc(run[name][i * 2]).padEnd(4)} (${['ayak', 'omuz', 'yaslanma', 'kayma'].map((k) => `${k} ${pc(share(a, (r) => r.by === k))}`).join(', ')}), yan yanayken ${pc(RUN[name][i * 2 + 1])} → ${pc(run[name][i * 2 + 1])}`));
}
check('düz koşan ORTA maçta biraz daha az kaptırır, ama güvende değil', run.ORTA[0] < RUN.ORTA[0] - 0.02 && run.ORTA[0] > 0.6, `${pc(RUN.ORTA[0])} → ${pc(run.ORTA[0])}`); check('zorluk sırası korunur', run.KOLAY[0] < run.ORTA[0] - 0.2 && run.ORTA[0] < run.ZOR[0] - 0.1, LEVELS.map(([k]) => pc(run[k][0])).join(' < '));
check('yan yanayken karşı yaslanmak topu korur', run.ORTA[3] < run.ORTA[1] - 0.3 && run.ZOR[3] < run.ZOR[1] - 0.3, `ORTA ${pc(run.ORTA[1])} / ${pc(run.ORTA[3])}, ZOR ${pc(run.ZOR[1])} / ${pc(run.ZOR[3])}`);

console.log(`\n2. Maçlar (${MATCHES}'er, maç başına, önce → sonra)`);
const rows: [string, number, readonly Side[], Hand][] = [['KOLAY rastgele', 0.45, [0], 'rastgele'], ['ORTA rastgele', 0.76, [0], 'rastgele'], ['ORTA doğru an', 0.76, [0], 'doğru an'], ['ORTA asılan', 0.76, [0], 'asılan'], ['ZOR rastgele', 0.95, [0], 'rastgele'], ['2 KİŞİ', 0.76, [0, 1], 'rastgele']], all: Record<string, Tally> = {}, now: Record<string, number[]> = {};
for (const [name, level, seats, how] of rows) {
  const T = (all[name] = matches(level, seats, how)), n = (f: (h: Hit) => boolean, t: Side = 0) => T.hits.filter((h) => h.team === t && f(h)).length / MATCHES, a = (now[name] = [n(() => true), n((h) => h.clean), n((h) => h.trips), n((h) => h.lies), n((h) => h.back), n((h) => h.had && h.won), n((h) => h.lies, 1), T.fouls / MATCHES]);
  console.log(`  ${name.padEnd(15)} ${['omuz', 'temiz', 'sendeleten', 'düşüren', 'çarpıp seken', 'topu alan', 'karşıdan düşüren', 'bütün faul'].map((w, i) => `${w} ${MATCH[name][i].toFixed(2)} → ${a[i].toFixed(2)}`).join(', ')}; omuz faulü ${(T.byShoulder / MATCHES).toFixed(2)}, karşı omuz ${n(() => true, 1).toFixed(2)} (temiz ${n((h) => h.clean, 1).toFixed(2)}, sendeleten ${n((h) => h.trips, 1).toFixed(2)}, seken ${n((h) => h.back, 1).toFixed(2)}, topu alan ${n((h) => h.had && h.won, 1).toFixed(2)}), gol ${T.goals.map((g) => (g / MATCHES).toFixed(2)).join('-')}`);
}
{
  const mine = (k: string) => all[k].hits.filter((h) => h.team === 0), won = (k: string) => { const a = mine(k).filter((h) => h.had); return share(a, (h) => h.won); }, good = (k: string) => share(mine(k), (h) => h.clean), O = now['ORTA rastgele'], sum = (a: Record<string, number[]>) => rows.reduce((x, [k]) => x + a[k][7], 0), duo = all['2 KİŞİ'].hits, side = ([0, 1] as const).map((t) => duo.filter((h) => h.team === t)), feet = O[2] + O[3];
  check('doğru anda atılan omuz asılmaktan iyidir: temizi ve topu alanı', good('ORTA doğru an') > good('ORTA asılan') + 0.2 && won('ORTA doğru an') > won('ORTA asılan') + 0.05, `temiz ${pc(good('ORTA doğru an'))} / ${pc(good('ORTA asılan'))}, top ${pc(won('ORTA doğru an'))} / ${pc(won('ORTA asılan'))}`);
  check('ORTA rakibi ayağından eden omuz eskisinden sık, yine seyrek', feet > MATCH['ORTA rastgele'][2] + MATCH['ORTA rastgele'][3] + 0.05 && feet < 0.8, `maç başına ${(MATCH['ORTA rastgele'][2] + MATCH['ORTA rastgele'][3]).toFixed(2)} → ${feet.toFixed(2)}, çime düşen ${O[3].toFixed(2)}`);
  // the run-up counts against a running man only. A weak one of KOLAY and a man out of balance between two people could be floored at a trot before, and still can: shown, not judged
  const lies = (k: string) => all[k].hits.filter((h) => h.lies), slow = (k: string) => lies(k).filter((h) => h.v < 4.5).length, judged = rows.map(([k]) => k).filter((k) => /ORTA|ZOR/.test(k));
  check('ORTA ve ZOR maçta yavaş ya da duran kimse omuzla çime düşmez', !judged.some(slow), `en yavaşı ${Math.min(...judged.flatMap(lies).map((h) => h.v)).toFixed(1)} m/s; 4.5 altında KOLAY ${slow('KOLAY rastgele')}/${lies('KOLAY rastgele').length}, 2 KİŞİ ${slow('2 KİŞİ')}/${lies('2 KİŞİ').length}`); check('faul artmaz', sum(now) < sum(MATCH) * 1.06, `altı sırada maç başına ${(sum(MATCH) / rows.length).toFixed(2)} → ${(sum(now) / rows.length).toFixed(2)}`);
  check('iki kişi aynı kuralla oynar', Math.abs(share(side[0], (h) => h.clean) - share(side[1], (h) => h.clean)) < 0.07 && Math.abs(share(side[0], (h) => h.lies) - share(side[1], (h) => h.lies)) < 0.035, `temiz ${side.map((a) => pc(share(a, (h) => h.clean))).join(' / ')}, düşüren ${side.map((a) => (100 * share(a, (h) => h.lies)).toFixed(1)).join(' / ')} yüzde`);
}
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`);
if (broken) process.exit(1);
