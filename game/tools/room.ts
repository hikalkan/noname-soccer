// node tools/room.ts [matches per rival] - how much room does the rival leave a person, and what do a good pass and a good dribble bring?
// levels.ts asks who wins. This one asks why: whole matches with the same kind of hands but other seeds, all four rivals and other formations, and it writes down
// 1. what becomes of the ball at his feet: how long he has it in peace, what takes it off him, how many come at him at once
// 2. what he gets for playing well: a ball past the first line, a man beaten
// 3. where the goals against him come from, and whether he wins the ball back himself
// 4. rival by rival and formation by formation: nobody of them may be a wall or a present
// BEFORE is what this very file measured (with 16) before src/game/pressure.ts. Every limit is checked; the exit code is 1 when one of them is broken.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import type { Formation } from '../src/game/formation.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot;
const LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const, RIVALS = ['', 'TORMENTA', 'RONIN', 'FALKEN', 'SIMBA'];
/** both sides, ours first: the usual one twice, then what the board offers */
const FORMS: [Formation, Formation][] = [['4-4-2', '4-4-2'], ['4-4-2', '4-3-3'], ['4-4-2', '4-4-2'], ['4-3-3', '3-5-2']];

// ------------------------------------------------------------------ hands
/** ticks between two decisions, how old the picture is he decides on, sprint held, looks for the free man and goes round people, uses the dribble at the right moment */
interface Hand { every: number; lag: number; run: boolean; wise: boolean; trick: boolean }
const HANDS: Record<string, Hand> = {
  'ilk akşam': { every: 18, lag: 15, run: false, wise: false, trick: false }, 'ilk akşam, E': { every: 18, lag: 15, run: true, wise: false, trick: false },
  'alışmış': { every: 12, lag: 12, run: true, wise: true, trick: false }, 'usta pas': { every: 6, lag: 9, run: true, wise: true, trick: false }, 'usta çalım': { every: 6, lag: 9, run: true, wise: true, trick: true },
};
interface Man { x: number; z: number; vx: number; vz: number; s: string; off: boolean }
/** somebody at the keyboard, as in levels.ts: eight directions, one button at a time, and everything he sees has already happened */
function person(s: Sim, I: Input, h: Hand) {
  const film: { men: Man[]; b: { x: number; z: number; vx: number; vz: number }; own: number }[] = []; let key: BtnName | '' = '', left = 0, next = 0, n = 0, t = 0;
  const press = (k: BtnName, ticks: number) => { key = k; left = ticks; next = t + ticks + (h.wise ? 12 : 25); };
  const steer = (x: number, z: number) => { const go = hyp(x, z) > 0.5, a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4); I.mx = go ? Math.cos(a) : 0; I.mz = go ? Math.sin(a) : 0; };
  const decide = () => {
    const b = s.ball, v = film[0], id = s.ctrl.id, p = v.men[id], d = s.dir[0], gx = s.goalX(0), dg = hyp(gx - p.x, p.z), set = s.set?.taker === s.ctrl && s.set.ready, foes = v.men.slice(12).filter((q) => !q.off && q.s !== 'down').map((q) => ({ q, l: hyp(q.x - p.x, q.z - p.z) })).sort((x, y) => x.l - y.l), f = foes[0]; I.sprint = h.run;
    if (b.owner !== s.ctrl && !set) { // the beginner runs to where the ball is, the others to where it will be and a step towards their own goal
      const o = v.own > 10, k = o && h.wise ? 1.4 : 0, T = h.wise ? 0.3 : 0, D = hyp(gx + v.b.x, v.b.z) || 1, x = v.b.x + v.b.vx * T - ((gx + v.b.x) / D) * k - p.x, z = v.b.z + v.b.vz * T - (v.b.z / D) * k - p.z; steer(x, z);
      if (o && t >= next && hyp(x, z) < (h.wise ? 5.5 : 4.5)) press('tackle', h.wise ? 40 : 28); return;
    }
    let x = d, z = Math.abs(p.z) > 9 ? -Math.sign(p.z) : 0; if (h.wise) { x = (gx - d * 5 - p.x) / dg; z = (-p.z / dg) * (dg < 30 ? 1 : 0.2); if (f.l < 4 && (f.q.x - p.x) * d > -0.5) z += (p.z > f.q.z ? 1 : -1) * 0.8; } steer(x, z);
    if (t < next || (v.own !== id && !set)) return;      // he has not seen yet that it is his
    if (dg < (h.wise ? 20 : 22)) { press('shoot', h.wise ? 27 + (n++ % 3) * 2 : [16, 24, 31, 38][n++ % 4]); if (h.wise) steer(d * 0.4, n % 2 ? 1 : -1); return; }
    if (h.trick && f.l < 2.5) { // past him on the side he is not running to
      const way = [[1, 0], [1, 1], [1, -1], [0, 1], [0, -1]].map(([x, z]) => ({ x: x * d, z, w: f.q.s === 'charge' ? 20 : hyp((x * d * 7.5) / hyp(x, z) - f.q.vx, (z * 7.5) / hyp(x, z) - f.q.vz) })).sort((x, y) => y.w - x.w)[0]; if (way.w > 9) { steer(way.x, way.z); press('change', 3); return; }
    }
    if (!h.wise) { if (set || !s.ctrl.idx || f.l < 2.4) press('pass', 7); return; }
    let best = -9, to: Man | null = null; for (let i = 1; i < 11; i++) { // the free man: room around him, a clear way, further up the pitch
      const q = v.men[i], D = hyp(q.x - p.x, q.z - p.z); if (i === id || q.off || D < 5 || D > 26) continue; let lane = 9, room = 9;
      for (const { q: e } of foes) { const u = Math.max(0.1, Math.min(1, ((e.x - p.x) * (q.x - p.x) + (e.z - p.z) * (q.z - p.z)) / (D * D))); lane = Math.min(lane, hyp(e.x - p.x - (q.x - p.x) * u, e.z - p.z - (q.z - p.z) * u) / (0.6 + u)); room = Math.min(room, hyp(e.x - q.x, e.z - q.z)); }
      const w = Math.min(lane, 2.4) + Math.min(room, 5) * 0.3 + (q.x - p.x) * d * 0.07; if (lane > 0.9 && w > best) { best = w; to = q; }
    }
    if (to && (set || best > (f.l < 2.4 ? 1.8 : f.l < 4 ? 3 : 4.1))) { steer(to.x + to.vx * 0.3 - p.x, to.z + to.vz * 0.3 - p.z); press((to.x - p.x) * d > 9 && n++ % 2 ? 'through' : 'pass', 5); } else if (set) press('pass', 5);
  };
  return () => {
    const b = s.ball; film.push({ men: s.ps.map((q) => ({ x: q.x, z: q.z, vx: q.vx, vz: q.vz, s: q.state, off: q.off })), b: { x: b.x, z: b.z, vx: b.vx, vz: b.vz }, own: b.owner?.id ?? -1 }); if (film.length > h.lag + 1) film.shift();
    if (t % h.every === 0 && !key) decide();
    for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } if (--left <= 0) key = ''; t++;
  };
}

// ------------------------------------------------------------------ matches
interface Job { who: string; level: number; rival: number; form: number; games: number }
/** `sum` = counted over all matches, `calm` = seconds in peace after a pass */
interface Row { job: Job; n: number; w: number; d: number; l: number; sum: Record<string, number>; calm: number[] }
const LOST = ['ayak', 'omuz', 'kayma', 'yaslanma', 'pas', 'şut', 'gevşek'] as const, FAR = ['<12', '12-18', '18-24', '>24'], far = (m: number) => FAR[m < 12 ? 0 : m < 18 ? 1 : m < 24 ? 2 : 3];
function matches(job: Job): Row {
  const { who, level, rival, form, games } = job, R: Row = { job, n: games, w: 0, d: 0, l: 0, sum: {}, calm: [] }, add = (k: string, v = 1) => { R.sum[k] = (R.sum[k] ?? 0) + v; };
  for (let i = 0; i < games; i++) {
    const s = new Sim({ half: 110, difficulty: level, seed: 42000 + form * 1000 + rival * 100 + i, human: true, style: STYLES[rival], formations: FORMS[form] }, [0.8, 0.8 + (level < 0.6 ? -0.05 : level > 0.85 ? 0.05 : 0)]), I = newInput(), play = person(s, I, HANDS[who]); s.setPhase('kickoff');
    let had = -1, by: (typeof LOST)[number] = 'gevşek', byAt = -9, tackled = -9, calm = 0, found = -1, ok = 0, deep = false, wonHigh = false; const prizes: { kind: 'beat' | 'line'; t: number; from: number; shot: boolean }[] = [], was = s.ps.map((p) => p.state), foe = (o: Pl, r: number) => { let n = 0; for (let k = 12; k < 22; k++) { const q = s.ps[k]; if (!q.off && q.state !== 'down' && hyp(q.x - o.x, q.z - o.z) < r) n++; } return n; };
    for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) {
      play(); s.step(DT, I); const o = s.ball.owner, d = s.dir[0], live = s.phase === 'play';
      for (const e of s.events) {
        if (e.e === 'steal') { if (e.p.team) { by = e.p.state === 'slide' ? 'kayma' : e.p.clip.startsWith('barge') ? 'omuz' : e.p.clip.startsWith('poke') ? 'ayak' : 'yaslanma'; byAt = s.now; } else if (s.who(e.p)) add('mine'); }
        if (e.e === 'kick' && !e.p.team) { by = e.kind === 'shot' || e.kind === 'volley' || e.kind === 'header' ? 'şut' : 'pas'; byAt = s.now; if (e.kind === 'shot') for (const q of prizes) q.shot = true; }
        if (e.e === 'beat' && !e.p.team) { add('beat'); prizes.push({ kind: 'beat', t: 0, from: e.p.x * d, shot: false }); }
        if (e.e === 'kick' && e.p.team && (e.kind === 'shot' || e.kind === 'volley' || e.kind === 'header') && s.ball.shot) { add('hisShot'); if (s.now - s.wonAt < 7) add('hisBreak'); if (wonHigh) add('hisHigh'); }
        if (e.e === 'kick' && s.ball.shot?.by === e.p && !s.ball.shot.pen) add(`${e.p.team ? 'his' : 'our'} from ${far(s.ball.shot.dist)}`);
        if (e.e === 'goal') { add(e.team ? 'ga' : 'gf'); if (!e.pen && !e.own) add(`${e.team ? 'his' : 'our'} goal ${far(e.dist)}`); }
      } s.events.length = 0;
      if (live && o && o.team !== had) { // the ball changes sides
        if (had === 0) { add('lost'); add('lost ' + (s.now - byAt < 2.5 ? by : 'gevşek')); wonHigh = o.x * d < 0; } if (o.team === 0) { add('spells'); deep = false; } had = o.team; by = 'gevşek';
      } if (!live) had = -1;
      if (live && o?.team === 0 && o.idx && s.who(o)) { const n3 = foe(o, 3); add('ball', DT); if (n3 > 1) add('two', DT); if (!deep && hyp(s.goalX(0) - o.x, o.z) < 22) { deep = true; add('deep'); } }
      for (let k = 12; k < 22; k++) { const q = s.ps[k]; if (q.state !== was[k] && (q.state === 'charge' || q.state === 'slide') && o?.team === 0) { add('goes'); if (s.now - tackled < 0.7) add('both'); tackled = s.now; } was[k] = q.state; }
      if (live && o?.team === 0) for (let k = 12; k < 22; k++) { const q = s.ps[k], D = hyp(q.x - o.x, q.z - o.z); if (q.state !== 'move' || q.off || D < 5 || D > 20) continue; add('near'); if (Math.cos(Math.atan2(s.ball.x - q.x, s.ball.z - q.z) - q.face) > 0.25) add('sees'); }
      // a pass has come to him: how long until the first of them is there, and has it gone past the men in front of him?
      if (found >= 0 && (o?.id !== found || foe(o, 2.2))) { R.calm.push(calm); found = -1; } if (s.stats.passOk[0] > ok) { ok = s.stats.passOk[0]; found = o?.team === 0 ? o.id : -1; calm = 0; const f = s.ball.last; if (o && f) { let past = 0; for (let k = 12; k < 22; k++) if ((o.x - s.ps[k].x) * d > 1) past++; if (past > 3 && o.x * d > -5) { add('line'); prizes.push({ kind: 'line', t: 0, from: o.x * d, shot: false }); } } } else if (found >= 0) calm += DT;
      for (let k = prizes.length - 1; k >= 0; k--) { const q = prizes[k]; q.t += DT; if (q.shot) { add(q.kind + ' shot'); prizes.splice(k, 1); } else if (q.t > 6 || (o && o.team)) prizes.splice(k, 1); }
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    if (s.phase !== 'full' && !s.so) throw Error(`bitmeyen maç: ${who} ${level} ${i}`); const [a, b] = s.score, S = s.stats; if (a > b) R.w++; else if (a < b) R.l++; else R.d++; add('sf', S.shots[0]); add('sa', S.shots[1]); add('pass', S.pass[0]); add('ok', S.passOk[0]); add('poss', S.poss[0] / (S.poss[0] + S.poss[1])); add('fouls', S.fouls[0] + S.fouls[1]);
  }
  return R;
}

// ------------------------------------------------------------------ the whole test
/** share of the points, our goals, their goals */
const BEFORE: Record<string, [number, number, number]> = {
  'KOLAY ilk akşam': [0.66, 2.16, 1.53], 'KOLAY ilk akşam, E': [0.84, 3.22, 1.41], 'KOLAY alışmış': [0.95, 3.41, 0.28], 'KOLAY usta pas': [1, 3.75, 0.28], 'KOLAY usta çalım': [0.98, 3.44, 0.13],
  'ORTA ilk akşam': [0.03, 0.89, 4.11], 'ORTA ilk akşam, E': [0.06, 0.86, 3.61], 'ORTA alışmış': [0.66, 1.83, 1.30], 'ORTA usta pas': [0.55, 1.28, 0.98], 'ORTA usta çalım': [0.64, 1.83, 1.09],
  'ZOR ilk akşam': [0, 0.33, 7.28], 'ZOR ilk akşam, E': [0, 0.59, 6.53], 'ZOR alışmış': [0.21, 0.92, 2.56], 'ZOR usta pas': [0.23, 0.91, 2.23], 'ZOR usta çalım': [0.23, 1.17, 2.39],
};
if (!isMainThread) parentPort!.on('message', (j: Job) => parentPort!.postMessage(matches(j)));
else {
  let bad = 0; const check = (good: boolean, what: string) => { if (!good) bad++; console.log(`   ${good ? 'ok  ' : 'HATA'} ${what}`); };
  const started = Date.now(), games = +(process.argv[2] ?? 8), pc = (x: number) => `%${Math.round(100 * x)}`, rows: Row[] = [], jobs: Job[] = [];
  for (const [, level] of LEVELS) for (const who in HANDS) for (const rival of [1, 2, 3, 4]) FORMS.forEach((_, form) => jobs.push({ who, level, rival, form, games: Math.ceil(games / (level < 0.6 ? 8 : 4)) /* on KOLAY nothing is close: half of them are enough */ }));
  const crew = Math.max(1, Math.min(8, availableParallelism() - 2)); await Promise.all(Array.from({ length: crew }, () => new Promise<void>((done, fail) => {
    const w = new Worker(new URL(import.meta.url)), go = () => { const j = jobs.shift(); if (j) w.postMessage(j); else { void w.terminate(); done(); } }; w.on('error', fail); w.on('message', (r: Row) => { rows.push(r); go(); }); go();
  })));
  /** everything that has been played like this, in one row */
  const of = (f: (j: Job) => boolean) => { const T = { n: 0, w: 0, d: 0, l: 0, sum: {} as Record<string, number>, calm: [] as number[] }; for (const r of rows) if (f(r.job)) { T.n += r.n; T.w += r.w; T.d += r.d; T.l += r.l; T.calm.push(...r.calm); for (const k in r.sum) T.sum[k] = (T.sum[k] ?? 0) + r.sum[k]; } const per = (k: string) => (T.sum[k] ?? 0) / T.n; return { ...T, per, rate: (a: string, b: string) => (T.sum[a] ?? 0) / (T.sum[b] || 1), points: (T.w + T.d / 2) / T.n, peace: T.calm.sort((x, y) => x - y)[T.calm.length >> 1] ?? 0 }; };
  console.log(`1. Maçlar (${of((j) => j.level === 0.76 && j.who === 'alışmış').n}'er, ${crew} iş parçacığı)\nseviye el             G  B  M   puan  gol         şut         pas  top   rahat   ikişer  üst üste  dönük  menzile  kaybeder: ${LOST.join('/')}`);
  for (const [name, level] of LEVELS) for (const who in HANDS) { const c = of((j) => j.level === level && j.who === who), a = (k: string, f = 1) => c.per(k).toFixed(f); console.log(`${name.padEnd(6)} ${who.padEnd(13)}${String(c.w).padStart(3)}${String(c.d).padStart(3)}${String(c.l).padStart(3)}   ${pc(c.points).padEnd(5)} ${`${a('gf', 2)}-${a('ga', 2)}`.padEnd(11)} ${`${a('sf')}-${a('sa')}`.padEnd(11)} ${pc(c.rate('ok', 'pass')).padEnd(4)} ${pc(c.per('poss')).padEnd(5)} ${c.peace.toFixed(2)} s  ${pc(c.rate('two', 'ball')).padEnd(7)} ${pc(c.rate('both', 'goes')).padEnd(9)} ${pc(c.rate('sees', 'near')).padEnd(6)} ${pc(c.rate('deep', 'spells')).padEnd(8)} ${LOST.map((k) => a('lost ' + k)).join('/')}`); }
  console.log(`\n2. Ödül (6 s içinde şut) ve top kazanma\nseviye el            çizgi geçen pas → şut   geçilen adam → şut   rakip şutu: hepsi, kontradan, bizim yarıda kaptığından   bizim kaptığımız   faul`);
  for (const [name, level] of LEVELS) for (const who in HANDS) { const c = of((j) => j.level === level && j.who === who); console.log(`${name.padEnd(6)} ${who.padEnd(14)}${c.per('line').toFixed(1).padStart(5)} → ${pc(c.rate('line shot', 'line')).padEnd(14)} ${c.per('beat').toFixed(1).padStart(5)} → ${pc(c.rate('beat shot', 'beat')).padEnd(12)} ${c.per('hisShot').toFixed(1)}, ${c.per('hisBreak').toFixed(1)}, ${c.per('hisHigh').toFixed(1)}`.padEnd(120), `${c.per('mine').toFixed(1)}`.padEnd(8), c.per('fouls').toFixed(1)); }
  console.log(`\n   şutlar uzaklığa göre, maç başına ve gol oranı (${FAR.join(', ')} m)`);
  for (const [name, level] of LEVELS) for (const who in HANDS) { const c = of((j) => j.level === level && j.who === who), side = (t: string) => FAR.map((f) => `${c.per(`${t} from ${f}`).toFixed(1)} ${pc(c.rate(`${t} goal ${f}`, `${t} from ${f}`))}`.padEnd(9)).join(' '); console.log(`${name.padEnd(6)} ${who.padEnd(14)} biz ${side('our')}   rakip ${side('his')}`); }
  console.log('\n3. Rakip rakip, diziliş diziliş (puan payı, gol)');
  for (const [name, level] of LEVELS) for (const who of ['ilk akşam, E', 'alışmış', 'usta çalım']) console.log(`${name.padEnd(6)} ${who.padEnd(13)} ${[1, 2, 3, 4].map((r) => { const c = of((j) => j.level === level && j.who === who && j.rival === r); return `${RIVALS[r]} ${pc(c.points)} ${c.per('gf').toFixed(1)}-${c.per('ga').toFixed(1)}`.padEnd(22); }).join('')} | ${[1, 3].map((f) => { const c = of((j) => j.level === level && j.who === who && j.form === f); return `${FORMS[f].join(' / ')} ${pc(c.points)}`; }).join('   ')}`);
  console.log('\n4. Önce → şimdi (önceki sayılar 16 ile ölçüldü)');
  for (const [name, level] of LEVELS) for (const who in HANDS) { const c = of((j) => j.level === level && j.who === who), [p, a, b] = BEFORE[`${name} ${who}`]; console.log(`${name.padEnd(6)} ${who.padEnd(13)} puan ${pc(p).padStart(4)} → ${pc(c.points).padEnd(5)} gol ${a.toFixed(2)}-${b.toFixed(2)} → ${c.per('gf').toFixed(2)}-${c.per('ga').toFixed(2)}`); }
  // the limits are as wide as the luck of 32 matches, not as narrow as today's numbers
  console.log('\n5. Sınırlar'); const at = (level: number, hands: string[], rival = 0) => of((j) => j.level === level && hands.includes(j.who) && (!rival || j.rival === rival)), NEW = ['ilk akşam', 'ilk akşam, E'], ACE = ['usta pas', 'usta çalım'], four = [1, 2, 3, 4];
  const first = at(0.76, NEW), used = at(0.76, ['alışmış']), ace = at(0.95, ACE), lost = at(0.95, NEW), walls = four.map((r) => at(0.95, ACE, r).points), duels = four.map((r) => at(0.76, ['alışmış'], r).points);
  check(at(0.45, NEW).points > 0.6, `KOLAY: ilk akşam çoğu maçı alır, puan ${pc(at(0.45, NEW).points)}`);
  check(first.points > 0.1 && first.points < 0.4 && first.per('gf') > 0.9, `ORTA: ilk akşam oyunda kalır ama ezmez, puan ${pc(first.points)}, attığı ${first.per('gf').toFixed(2)}`);
  check(used.points > 0.45 && used.points < 0.88, `ORTA: alışmış önde ama rahat değil, puan ${pc(used.points)}`);
  check(ace.points > 0.3 && ace.points < 0.65, `ZOR: iyi oyuncu yenebilir ama hep değil, puan ${pc(ace.points)}`);
  check(lost.points < 0.12, `ZOR: ilk akşamın işi değil, puan ${pc(lost.points)}`);
  check(Math.min(...duels) > 0.35 && Math.min(...walls) > 0.15, `hiçbir rakip duvar değil, en zoru ORTA ${pc(Math.min(...duels))}, ZOR ${pc(Math.min(...walls))}`);
  check(used.rate('sees', 'near') > 0.55 && ace.rate('sees', 'near') > 0.55, `yakındaki savunmacının göğsü topa dönük, ORTA ${pc(used.rate('sees', 'near'))}, ZOR ${pc(ace.rate('sees', 'near'))}`);
  check(ace.rate('deep', 'spells') > 0.15, `ZOR: iyi oyuncu topla şut menziline girebilir, ${pc(ace.rate('deep', 'spells'))}`);
  console.log(`\n${bad ? `${bad} sınır bozuk` : 'Hepsi sınırda'}, ${((Date.now() - started) / 1000).toFixed(0)} s, ${new Date().toTimeString().slice(0, 8)}`); process.exitCode = bad ? 1 : 0;
}
