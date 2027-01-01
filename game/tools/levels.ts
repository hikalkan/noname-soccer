// node tools/levels.ts [matches per rival] - is every level right for the hands that play it?
// 1. the dribble on its own: the right moment beats a man, the wrong one does not, and the same trick over and over is expected; the same for both teams
// 2. whole matches against four rivals: a first evening, a regular, a good passer, a good dribbler, somebody who only hammers Q, and tools/bot.js, which never hesitates
// 3. the way from the first round of the easy cup to the final of the hard one, without a wall in it. In all of these matches the men of both sides are the same: a level is what the computer decides, not what they can do
// Every limit is checked; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { STANDARD } from '../src/game/ability.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, G = globalThis as any;

// ------------------------------------------------------------------ hands
/** ticks between two decisions, how old the picture is he decides on, sprint key held, goes round people and looks for the free man, Q: 0 never, 1 against the way the rival is running, 2 whenever one is near */
interface Hand { every: number; lag: number; run: boolean; wise: boolean; q: 0 | 1 | 2 }
const HANDS: Record<string, Hand | number> = {
  'ilk akşam': { every: 18, lag: 15, run: false, wise: false, q: 0 }, 'ilk akşam, E': { every: 18, lag: 15, run: true, wise: false, q: 0 }, 'alışmış': { every: 12, lag: 12, run: true, wise: true, q: 0 },
  'usta pas': { every: 6, lag: 9, run: true, wise: true, q: 0 }, 'usta çalım': { every: 6, lag: 9, run: true, wise: true, q: 1 }, 'Q asılan': { every: 6, lag: 9, run: true, wise: true, q: 2 },
  'bot Q yok': 0, 'bot Q .04': 0.04, 'bot Q .12': 0.12,      // tools/bot.js: no delay, no mistakes; the number is its Q per tick beside a rival
};
interface Man { x: number; z: number; vx: number; vz: number; s: string; off: boolean }
/** somebody at the keyboard: eight directions, one button at a time, and everything he sees has already happened */
function person(s: Sim, I: Input, h: Hand) {
  const film: { men: Man[]; b: Man; own: number }[] = []; let key: BtnName | '' = '', left = 0, next = 0, n = 0, t = 0;
  const press = (k: BtnName, ticks: number) => { key = k; left = ticks; next = t + ticks + (h.wise ? 12 : 25); }, steer = (x: number, z: number) => { const l = hyp(x, z), a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4); I.mx = l > 0.5 ? Math.cos(a) : 0; I.mz = l > 0.5 ? Math.sin(a) : 0; };
  return () => {
    const b = s.ball; film.push({ men: s.ps.map((q) => ({ x: q.x, z: q.z, vx: q.vx, vz: q.vz, s: q.state, off: q.off })), b: { x: b.x, z: b.z, vx: b.vx, vz: b.vz, s: '', off: false }, own: b.owner?.id ?? -1 }); if (film.length > h.lag + 1) film.shift();
    if (t % h.every === 0 && !key) {
      const v = film[0], id = s.ctrl.id, p = v.men[id], d = s.dir[0], gx = s.goalX(0), dg = hyp(gx - p.x, p.z), set = s.set?.taker === s.ctrl && s.set.ready, foes = v.men.slice(12).filter((q) => !q.off && q.s !== 'down').map((q) => ({ q, l: hyp(q.x - p.x, q.z - p.z) })).sort((x, y) => x.l - y.l), f = foes[0]; I.sprint = h.run;
      if (b.owner === s.ctrl || set) {
        let go = { x: 0, z: 0, w: 0 }, x = d, z = Math.abs(p.z) > 9 ? -Math.sign(p.z) : 0; if (h.wise) { x = (gx - d * 5 - p.x) / dg; z = (-p.z / dg) * (dg < 30 ? 1 : 0.2); if (f.l < 4 && (f.q.x - p.x) * d > -0.5) z += (p.z > f.q.z ? 1 : -1) * 0.8; } steer(x, z);
        if (t < next || (v.own !== id && !set)) { /* he has not seen yet that it is his */ }
        else if (dg < (h.wise ? 20 : 22)) { press('shoot', h.wise ? 27 + (n++ % 3) * 2 : [16, 24, 31, 38][n++ % 4]); if (h.wise) steer(d * 0.4, n % 2 ? 1 : -1); }
        else if (h.q === 2 && f.l < 2.6) press('change', 3);
        else if (h.q === 1 && f.l < 2.5 && (go = [[1, 0], [1, 1], [1, -1], [0, 1], [0, -1]].map(([x, z]) => ({ x: x * d, z, w: f.q.s === 'charge' ? 20 : hyp((x * d * 7.5) / hyp(x, z) - f.q.vx, (z * 7.5) / hyp(x, z) - f.q.vz) })).sort((x, y) => y.w - x.w)[0]).w > 9) { steer(go.x, go.z); press('change', 3); }
        else if (!h.wise) { if (set || !s.ctrl.idx || f.l < 2.4) press('pass', 7); }
        else { // the free man: room around him, a clear way, further up the pitch
          let best = -9, to: Man | null = null; for (let i = 1; i < 11; i++) { const q = v.men[i], D = hyp(q.x - p.x, q.z - p.z); if (i === id || q.off || D < 5 || D > 26) continue; let lane = 9, room = 9; for (const { q: e } of foes) { const u = Math.max(0.1, Math.min(1, ((e.x - p.x) * (q.x - p.x) + (e.z - p.z) * (q.z - p.z)) / (D * D))); lane = Math.min(lane, hyp(e.x - p.x - (q.x - p.x) * u, e.z - p.z - (q.z - p.z) * u) / (0.6 + u)); room = Math.min(room, hyp(e.x - q.x, e.z - q.z)); } const w = Math.min(lane, 2.4) + Math.min(room, 5) * 0.3 + (q.x - p.x) * d * 0.07; if (lane > 0.9 && w > best) { best = w; to = q; } }
          if (to && (set || best > (f.l < 2.4 ? 1.8 : f.l < 4 ? 3 : 4.1))) { steer(to.x + to.vx * 0.3 - p.x, to.z + to.vz * 0.3 - p.z); press((to.x - p.x) * d > 9 && n++ % 2 ? 'through' : 'pass', 5); } else if (set) press('pass', 5);
        }
      } else { // the beginner runs to where the ball is, the others to where it will be and a step towards their own goal
        const o = v.own > 10, k = o && h.wise ? 1.4 : 0, T = h.wise ? 0.3 : 0, D = hyp(gx + v.b.x, v.b.z) || 1, x = v.b.x + v.b.vx * T - ((gx + v.b.x) / D) * k - p.x, z = v.b.z + v.b.vz * T - (v.b.z / D) * k - p.z; steer(x, z);
        if (o && t >= next && hyp(x, z) < (h.wise ? 5.5 : 4.5)) press('tackle', h.wise ? 40 : 28);
      }
    }
    for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } if (--left <= 0) key = ''; t++;
  };
}

// ------------------------------------------------------------------ matches
interface Job { who: string; level: number; rival: number; games: number }
interface Row { n: number; w: number; d: number; l: number; sum: Record<string, number>; calm: number[] }
const BOT =readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
function matches({ who, level, rival, games }: Job): Row {
  let habit = 1771 + rival; Math.random = () => (habit = (habit * 16807) % 2147483647) / 2147483647; const R: Row = { n: games, w: 0, d: 0, l: 0, sum: {}, calm: [] }, add = (k: string, v = 1) => { R.sum[k] = (R.sum[k] ?? 0) + v; }, h = HANDS[who];
  for (let i = 0; i < games; i++) {
    const s = new Sim({ half: 110, difficulty: level, seed: 900 + i, human: true, style: STYLES[rival] }), I = newInput(); s.setPhase('kickoff'); let play: () => void, found = -1, calm = 0, ok = 0;
    if (typeof h === 'number') { G.window = G; G.__plan = { skill: h }; G.__game = { S: s, ctl: {} }; (0, eval)(BOT); play = () => { for (const k of BTNS) I[k].pressed = I[k].released = false; G.__game.ctl.bot(I); }; } else play = person(s, I, h);
    for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) {
      play(); s.step(DT, I); const o = s.ball.owner;
      if (found >= 0 && (o?.id !== found || s.space(o.x, o.z, 1) < 2.2)) { R.calm.push(calm); found = -1; } if (s.stats.passOk[0] > ok) { ok = s.stats.passOk[0]; found = o?.team === 0 ? o.id : -1; calm = 0; } else if (found >= 0) calm += DT;      // a pass has come to him: how long until the first rival is there
      if (o?.team && o.idx && s.phase === 'play') { add('his'); if (hyp(o.vx, o.vz) > 7.2) add('rush'); }
      for (const e of s.events) if (e.e === 'beat' || e.e === 'trick' || e.e === 'steal') add(e.e + e.p.team); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    if (s.phase !== 'full' && !s.so) throw Error(`bitmeyen maç: ${who} ${level} ${i}`); if (s.ps.some((p, k) => { const q = s.ps[(k + 11) % 22]; return p.skill !== STANDARD || p.speed !== q.speed || p.power !== q.power || p.left !== q.left; })) add('uneven'); const [a, b] = s.score, S = s.stats; if (a > b) R.w++; else if (a < b) R.l++; else R.d++; add('gf', a); add('ga', b); add('sf', S.shots[0]); add('sa', S.shots[1]); add('pass', S.pass[0]); add('ok', S.passOk[0]); add('poss', S.poss[0] / (S.poss[0] + S.poss[1]));
  }
  return R;
}

// ------------------------------------------------------------------ the dribble on its own
interface Duel { /** where the rival is, along the way of the man on the ball and to his left */ at: [number, number]; /** how he moves */ v: [number, number]; /** eyes on the ball, giving ground */ set?: boolean; lunge?: boolean; /** the way out */ out?: [number, number]; heat?: number }
/** share of rivals beaten and of balls lost, many times over; `swap` = the second team has the ball, `turn` = the pitch turned round */
function dribble(o: Duel, swap = false, turn = false) {
  let beat = 0, lost = 0; const N = 300, u = turn ? -1 : 1; for (let i = 0; i < N; i++) {
    const s = new Sim({ half: 600, difficulty: 0.76, seed: 40 + i, human: false }, [0.8, 0.8]), p = s.ps[swap ? 18 : 7], q = s.ps[swap ? 7 : 18], side = i % 2 ? 1 : -1, [ox, oz] = o.out ?? [1, 0]; s.phase = 'play'; s.set = null; for (const m of s.ps) { s.resetPl(m); m.off = m !== p && m !== q; }
    p.x = p.z = 0; p.vx = 7 * u; p.face = (Math.PI / 2) * u; q.x = o.at[0] * u; q.z = o.at[1] * side * u; q.vx = o.v[0] * u; q.vz = o.v[1] * side * u; q.face = Math.atan2(-q.x, -q.z); q.shuffle = !!o.set; s.putBall(0.5 * u, 0); s.gain(p); s.heat[p.team] = o.heat ?? 0; if (o.lunge) s.setState(q, 'charge', 'poke');
    s.events.length = 0; s.skill(p, ox * u, oz * side * u); if (s.events.some((e) => e.e === 'beat')) beat++; if (s.ball.owner !== p) lost++;
  }
  return { beat: beat / N, lost: lost / N };
}

// ------------------------------------------------------------------ the whole test
if (!isMainThread) parentPort!.on('message', (j: Job) => parentPort!.postMessage(matches(j)));
else {
  const started = Date.now(), games = +(process.argv[2] ?? 14), pc = (x: number) => `%${Math.round(100 * x)}`; let broken = 0; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(66)} ${value}`); };
  console.log('1. Çalım'); {
    const all = (o: Duel) => [dribble(o), dribble(o, true), dribble(o, true, true)], show = (a: ReturnType<typeof all>, k: 'beat' | 'lost' = 'beat') => a.map((x) => pc(x[k])).join(' / '), min = (a: ReturnType<typeof all>) => Math.min(...a.map((x) => x.beat)), max = (a: ReturnType<typeof all>) => Math.max(...a.map((x) => x.beat));
    const rush = all({ at: [1.9, 0.3], v: [-5, 0] }), lunge = all({ at: [1.5, 0.3], v: [-2, 0], lunge: true }), past = all({ at: [0.4, 1.1], v: [8, 0], out: [-1, 0] }), stand = all({ at: [1.5, 0.3], v: [4.3, 0], set: true }), along = all({ at: [0.2, 1.1], v: [8, 0] }), half = { at: [1.7, 0.4], v: [-2, 0] } as Duel, cold = all(half), hot = all({ ...half, heat: 1.4 }), late = all({ at: [1.9, 0.3], v: [-5, 0], heat: 1.4 }), sure = all({ at: [1.5, 0.3], v: [-2, 0], lunge: true, heat: 1.4 }), wait = all({ at: [1.5, 0.3], v: [4.3, 0], set: true, heat: 1.4 });
    check('üstüne koşanı, ayak uzatanı ve yanından hızla geçeni geçer', min(rush) > 0.95 && min(lunge) > 0.95 && min(past) > 0.95, `${show(rush)}, ${show(lunge)}, ${show(past)}`); check('dengeli geri çekileni ve omuz omuza koşanı düz çalımla geçemez', max(stand) < 0.02 && max(along) < 0.02, `${show(stand)}, ${show(along)}`);
    check('üst üste gelen çalımı beklerler: yarım hata artık yetmez', min(cold) > 0.9 && max(hot) < 0.05, `ilk ${show(cold)}, beklenen ${show(hot)}`); check('gerçek hata her zaman cezalanır', min(late) > 0.9 && min(sure) > 0.95, `${show(late)}, ${show(sure)}`);
    check('yanlış anda denemek topa mal olabilir, asılmak daha çok', stand.every((x) => x.lost > 0.1 && x.lost < 0.35) && wait.every((x) => x.lost > 0.5), `ilk ${show(stand, 'lost')}, beklenen ${show(wait, 'lost')}`);
    check('iki takım ve iki yön için aynı kural', [rush, lunge, past, stand, along, cold, hot].every((a) => Math.max(...a.map((x) => x.beat)) - Math.min(...a.map((x) => x.beat)) < 0.05), 'fark < %5');
  }

  // 56 matches are good for about 6 points either way. The good hands on ZOR play twice as many and are counted together: 3 points
  const LEVELS = [0.45, 0.76, 0.95], WAY = [0.35, 0.55, 0.62, 0.71, 0.79, 0.86, 0.98], GOOD = ['usta pas', 'usta çalım'], cells = new Map<string, Row>(), jobs: Job[] = []; for (const rival of [1, 2, 3, 4]) { for (const level of LEVELS) for (const who in HANDS) jobs.push({ who, level, rival, games: level === 0.95 && GOOD.includes(who) ? 2 * games : games }); for (const level of WAY) for (const who of ['ilk akşam', 'alışmış']) jobs.push({ who, level, rival, games: Math.ceil(games / 2) }); }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, jobs.length, availableParallelism() - 2)) }, () => new Promise<void>((done, fail) => {
    const w = new Worker(new URL(import.meta.url)); let j: Job; const go = () => { const q = jobs.shift(); if (!q) { void w.terminate(); done(); } else w.postMessage((j = q)); }; w.on('error', fail);
    w.on('message', (r: Row) => { const k = j.level + j.who, c = cells.get(k); if (!c) cells.set(k, r); else { c.n += r.n; c.w += r.w; c.d += r.d; c.l += r.l; c.calm.push(...r.calm); for (const q in r.sum) c.sum[q] = (c.sum[q] ?? 0) + r.sum[q]; } go(); }); go();
  })));
  const cell = (level: number, who: string) => cells.get(level + who)!, per = (c: Row, k: string) => (c.sum[k] ?? 0) / c.n, win = (level: number, who: string) => cell(level, who).w / cell(level, who).n, points = (level: number, who: string) => { const c = cell(level, who); return (c.w + c.d / 2) / c.n; };
  console.log(`\n2. Maçlar (${4 * games}'şar, ZOR'da ustalar ${8 * games}'şer)\nseviye el              G  B  M    gol          şut          pas   top  pastan sonra rahat  bizim çalım  onların  hızlı koşan rakip`);
  for (const level of LEVELS) for (const who in HANDS) { const c = cell(level, who), a = (k: string, f = 1) => per(c, k).toFixed(f), q = c.calm.sort((x, y) => x - y)[c.calm.length >> 1] ?? 0; console.log(`${level.toFixed(2)}  ${who.padEnd(13)}${String(c.w).padStart(4)}${String(c.d).padStart(3)}${String(c.l).padStart(3)}   ${`${a('gf', 2)}-${a('ga', 2)}`.padEnd(12)} ${`${a('sf')}-${a('sa')}`.padEnd(12)} ${pc((c.sum.ok ?? 0) / (c.sum.pass || 1)).padEnd(5)} ${pc(per(c, 'poss')).padEnd(8)} ${q.toFixed(2)} s`.padEnd(80), `${a('beat0')}/${a('trick0')}`.padEnd(12), `${a('beat1')}/${a('trick1')}`.padEnd(9), pc((c.sum.rush ?? 0) / (c.sum.his || 1))); }
  const every = [...cells.values()], uneven = every.reduce((n, c) => n + (c.sum.uneven ?? 0), 0); check('her zorlukta ve kupa yolunda iki takımın oyuncuları birebir aynı', !uneven, `${every.reduce((n, c) => n + c.n, 0)} maç${uneven ? `, ${uneven} eşitsiz` : ''}`);
  const [E, M, H] = LEVELS, first = ['ilk akşam', 'ilk akşam, E'], rate = (level: number, who: string) => per(cell(level, who), 'beat0') / (per(cell(level, who), 'trick0') || 1), row = (level: number, who: string[]) => who.map((w) => pc(win(level, w))).join(' / ');
  check('KOLAY: ilk akşam bile çoğu kez kazandırır', first.every((w) => win(E, w) > 0.4), row(E, first)); check('ORTA: ilk akşam oyunda kalır, tek tük kazanır', points(M, first[0]) > 0.12 && points(M, first[1]) > 0.04 && first.some((w) => win(M, w) > 0.05) && first.every((w) => win(M, w) < 0.4 && per(cell(M, w), 'gf') > 0.9 && per(cell(M, w), 'ga') < 4), `${row(M, first)}, gol ${first.map((w) => `${per(cell(M, w), 'gf').toFixed(1)}-${per(cell(M, w), 'ga').toFixed(1)}`).join(', ')}`);
  check('ORTA: alışmış oyuncuyla çekişmeli', points(M, 'alışmış') > 0.45 && points(M, 'alışmış') < 0.8, `${row(M, ['alışmış'])} galibiyet, ${pc(cell(M, 'alışmış').l / cell(M, 'alışmış').n)} yenilgi`); const good = (points(H, GOOD[0]) + points(H, GOOD[1])) / 2; check('ZOR: acemiye geçit yok, iyi pas ve çalım maça ortak olur', first.every((w) => win(H, w) < 0.1) && good > 0.35, `${row(H, first)}, ustalar ${row(H, GOOD)} galibiyet, puan payı ${pc(good)}`);
  check("Q'ya asılmak seçerek oynamaktan iyi değil", [M, H].every((l) => win(l, 'bot Q .12') < Math.max(win(l, 'bot Q yok'), win(l, 'bot Q .04')) + 0.12 && points(l, 'Q asılan') < points(l, 'usta çalım') + 0.05), [M, H].map((l) => row(l, ['bot Q yok', 'bot Q .04', 'bot Q .12'])).join(', ')); check('asılan az, doğru anı bekleyen çok adam geçer', [M, H].every((l) => rate(l, 'usta çalım') > 0.5 && rate(l, 'Q asılan') < 0.3 && per(cell(l, 'bot Q .12'), 'beat0') < 10), [M, H].map((l) => `${pc(rate(l, 'usta çalım'))} / ${pc(rate(l, 'Q asılan'))}`).join(', '));
  check('her el için ZOR, ORTA ve KOLAY sırasıyla kolaylaşır', Object.keys(HANDS).every((w) => points(H, w) <= points(M, w) + 0.06 && points(M, w) <= points(E, w) + 0.06), 'puan sırası');

  console.log(`\n3. Kupa yolu (${4 * Math.ceil(games / 2)}'er maç, puan payı)`); const way = [...LEVELS, ...WAY].sort((a, b) => a - b), line = (who: string) => way.map((l) => points(l, who)); for (const who of ['ilk akşam', 'alışmış']) console.log(`       ${who.padEnd(10)}`, way.map((l, i) => `${l.toFixed(2)} ${pc(line(who)[i])}`.padEnd(10)).join(' '));
  const steps = line('alışmış').slice(1).map((x, i) => (line('alışmış')[i] - x) / Math.max(0.04, way[i + 1] - way[i])); check('zorluk artarken alışmış oyuncunun önüne duvar çıkmaz', Math.max(...steps) < 8 && line('ilk akşam').at(-1)! <= line('ilk akşam')[0], `en dik yer ${pc(Math.max(...steps) * 0.01)} / 0.01`);
  console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken) process.exitCode = 1;
}
