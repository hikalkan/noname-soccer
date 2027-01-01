// node tools/onball.ts [matches per rival and level, 36: about five minutes] - does the computer's man on the ball keep his head up when somebody comes at him?
// 1. laboratory: one picture at a time, at both ends and on both wings. A person runs at him, and only where the others stand is different: a free man in front of him, the same man behind his back,
//    nobody free, nobody coming. What he does has to follow from that
// 2. whole matches of somebody at the keyboard on every level, and of the computer against itself: the balls lost at his feet, the gambles he plays while somebody stands free, and what is left of his attacks
// 3. that he only knows what he can see, that both ends, both wings, both sides and both kick-offs are alike, that KOLAY has none of it, that the same seed is the same match, and what it costs
// BEFORE is what this very file measured on the code without it. Every limit is checked; the exit code is 1 when one of them is broken.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { heads, pinch, relief } from '../src/game/choices.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, CPU = 1, hyp = Math.hypot, LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const;

// ------------------------------------------------------------------ what anybody in the stands sees
const off = (p: Pl, q: Pl) => { const a = Math.atan2(q.x - p.x, q.z - p.z) - p.face; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
/** metres from the nearest rival to the line between the two */
function lane(s: Sim, p: Pl, q: Pl) {
  const x = q.x - p.x, z = q.z - p.z, L = x * x + z * z; let m = 9;
  for (const f of s.mates(1 - p.team)) { const k = ((f.x - p.x) * x + (f.z - p.z) * z) / L; if (k > 0.1 && k < 1) m = Math.min(m, hyp(f.x - p.x - x * k, f.z - p.z - z * k)); }
  return m;
}
/** he stands free in front of him: onside, a normal pass away, nobody near him and nobody near the line */
function shows(s: Sim, p: Pl, q: Pl) { const D = hyp(q.x - p.x, q.z - p.z); return q !== p && q.idx > 0 && q.state === 'move' && D > 5 && D < 25 && off(p, q) < 1.7 && !s.rules.beyond(q) && s.space(q.x, q.z, 1 - p.team) > 4 && lane(s, p, q) > 2.5; }
/** a ball that is as likely to end with one of them: somebody stands on the line or right at the man */
const gamble = (s: Sim, p: Pl, q: Pl) => lane(s, p, q) < 1.3 || s.space(q.x, q.z, 1 - p.team) < 2;

// ------------------------------------------------------------------ hands
const hold = (I: Input, key: BtnName | '') => { for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } };
/** Somebody at the keyboard: eight directions, five looks a second. He goes for the man on the ball and puts a foot in, plays the ball to whoever looks free, and shoots in front of goal */
function person(s: Sim, I: Input) {
  let key: BtnName | '' = '', left = 0, next = 0, t = 0, n = 0;
  const press = (k: BtnName, ticks: number) => { key = k; left = ticks; next = t + ticks + 14; };
  const steer = (x: number, z: number) => { const go = hyp(x, z) > 0.4, a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4); I.mx = go ? Math.cos(a) : 0; I.mz = go ? Math.sin(a) : 0; };
  const defend = (p: Pl) => {
    const b = s.ball, gx = s.goalX(0), D = hyp(gx + b.x, b.z) || 1, k = b.owner ? 1.4 : 0, x = b.x + b.vx * 0.3 - ((gx + b.x) / D) * k - p.x, z = b.z + b.vz * 0.3 - (b.z / D) * k - p.z;
    steer(x, z); I.sprint = true; if (b.owner?.team === CPU && t >= next && hyp(x, z) < 4.5) press('tackle', 30);
  };
  const attack = (p: Pl, set: boolean) => {
    const d = s.dir[0], gx = s.goalX(0), near = s.space(p.x, p.z, CPU), dg = hyp(gx - p.x, p.z);
    I.sprint = near > 3 || dg < 28; steer((gx - d * 5 - p.x) / dg, (-p.z / dg) * (dg < 28 ? 1 : 0.2)); if (t < next || (!set && p.ownT < 0.3)) return;
    if (dg < 20) { press('shoot', 27 + (n++ % 3) * 2); steer(d * 0.4, n % 2 ? 1 : -1); return; }
    let to: Pl | null = null, best = set ? -9 : near < 2.4 ? 1 : near < 4 ? 1.7 : 2.3;
    for (const q of s.mates(0)) { const D = hyp(q.x - p.x, q.z - p.z); if (q === p || !q.idx || D < 5 || D > 26 || s.rules.beyond(q)) continue; const v = s.lane(p.x, p.z, q.x, q.z, CPU) * 1.2 + Math.min(5, s.space(q.x, q.z, CPU)) * 0.2 + (q.x - p.x) * d * 0.04; if (v > best) { best = v; to = q; } }
    if (to) steer(to.x - p.x, to.z - p.z); if (to || set) press('pass', 7);
  };
  return () => { if (t % 12 === 0 && !key) { const p = s.ctrl, set = s.set?.taker === p && s.set.ready; if (set || s.ball.owner === p) attack(p, set); else defend(p); } hold(I, key); if (--left <= 0) key = ''; t++; };
}

// ------------------------------------------------------------------ whole matches
type Sums = Record<string, [number, number]>;
/** fan = somebody at the keyboard against the computer, cpu = the computer against itself; `first` = who kicks off */
interface Job { kind: 'fan' | 'cpu'; level: number; rival: number; seed: number; first: 0 | 1 }
interface Out { sums: Sums; print: string; ms: number; steps: number }
function play(j: Job): Out {
  const sums: Sums = {}, add = (k: string, v: number | boolean = 1, n = 1) => { const o = (sums[k] ??= [0, 0]); o[0] += +v; o[1] += n; }, human = j.kind === 'fan', ours = (p: Pl) => p.idx > 0 && (!human || p.team === CPU);
  const s = new Sim({ half: 110, difficulty: j.level, seed: j.seed, human, style: STYLES[human ? j.rival : 0] }, [0.8, 0.8]), I = newInput(), hands = human ? person(s, I) : null; s.placeKickoff(j.first); s.setPhase('kickoff');
  let owner: Pl | null = null, free: boolean[] = [], pass: { by: Pl; t: number; hot: boolean } | null = null, sum = 0, ms = 0, steps = 0;
  const kick = s.startKick.bind(s); s.startKick = (...a) => {
    const [p, kind, , , , to] = a; if (s.phase === 'play' && s.ball.owner === p && ours(p) && kind === 'pass' && to) {
      const hot = s.space(p.x, p.z, 1 - p.team) < 3.5, wild = gamble(s, p, to), other = s.mates(p.team).some((q) => q !== to && shows(s, p, q)); pass = { by: p, t: s.now, hot };
      add('pas/maç', 1, 0); add('öne pas/maç', (to.x - p.x) * s.dir[p.team] > 4, 0); if (hot && other) add('baskıda, önünde boş adam varken kumar pas payı', wild);
    } kick(...a);
  };
  for (; steps < 40000 && s.phase !== 'full' && !s.so; steps++) {
    hands?.(); const a = performance.now(); s.step(DT, I); ms += performance.now() - a; const b = s.ball, o = b.owner, live = s.phase === 'play'; if (steps % 30 === 0) sum = (sum * 31 + Math.round(b.x * 1e3) + Math.round(b.z * 1e3) * 7 + s.rng.s) % 1e9;
    if (owner && live && o !== owner && !b.shot && (o ? o.team !== owner.team : b.lastTeam !== owner.team)) { add('aldığı topu ayağında kaybetme payı', 1, 0); add(`kayıp payı, takım ${owner.team}`, 1, 0); add('önünde boş adam varken kaybetme payı', free[Math.max(0, free.length - 24)] ?? false, 0); }
    if (o !== owner || !live) { owner = live && o && ours(o) && o.state === 'move' ? o : null; free = []; if (owner) { add('aldığı topu ayağında kaybetme payı', 0); add(`kayıp payı, takım ${owner.team}`, 0); add('önünde boş adam varken kaybetme payı', 0); } }
    if (owner) { const p = owner; add('ayağında top, sn/maç', DT, 0); free.push(s.mates(p.team).some((q) => shows(s, p, q))); }
    if (pass && (!live || (o && o !== pass.by) || s.now - pass.t > 6)) { if (s.now - pass.t <= 6) add(pass.hot ? 'baskıda pas isabeti' : 'rahatken pas isabeti', live && o!.team === pass.by.team); pass = null; }
    for (const e of s.events.splice(0)) if (e.e === 'goal') { add(e.team === CPU ? 'gol/maç' : 'yenen/maç', 1, 0); add('başlayan takımın gol payı', e.team === j.first); }
    if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  }
  add('şut/maç', s.stats.shots[CPU], 0); return { sums, print: `${sum}:${s.score}`, ms, steps };
}

if (!isMainThread) parentPort!.on('message', (j: Job) => parentPort!.postMessage(play(j)));
else {
  const started = Date.now(), N = +(process.argv[2] ?? 36), broken: string[] = [], mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), pc = (x: number) => `%${Math.round(100 * x)}`;
  const check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(what); console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(72)} ${value}`); };

  // ------------------------------------------------------------------ before
  /** per picture: to the free man, the gamble forward, and how often his side still has the ball three seconds later; KOLAY, ORTA, ZOR */
  const LAB: Record<string, number[][]> = {
    'boş adam önünde': [[0.04, 0.67, 0.36], [0.02, 0.45, 0.32], [0, 0.88, 0.48]], 'boş adam arkasında': [[0, 0.69, 0.34], [0, 0.48, 0.31], [0, 0.88, 0.48]],
    'kimse boş değil': [[0.02, 0.68, 0.32], [0.02, 0.47, 0.35], [0.01, 0.87, 0.52]], 'kimse gelmiyor': [[0, 0.36, 1], [0, 0.36, 1], [0, 0.46, 1]],
  };
  /** KOLAY, ORTA, ZOR, the computer against itself; 180 matches each */
  const BEFORE: Record<string, number[]> = {
    'aldığı topu ayağında kaybetme payı': [0.231, 0.233, 0.151, 0.035], 'ayağında top, sn/maç': [31.164, 38.01, 37.849, 118.81], 'baskıda pas isabeti': [0.801, 0.836, 0.835, 0.885], 'baskıda, önünde boş adam varken kumar pas payı': [0.225, 0.187, 0.202, 0.183],
    'başlayan takımın gol payı': [0.513, 0.496, 0.531, 0.537], 'gol/maç': [0.156, 0.422, 0.917, 2.028], 'kayıp payı, takım 0': [0, 0, 0, 0.042], 'kayıp payı, takım 1': [0.231, 0.233, 0.151, 0.029], 'öne pas/maç': [9.606, 9.533, 11.25, 25.511],
    'önünde boş adam varken kaybetme payı': [0.109, 0.117, 0.074, 0.014], 'pas/maç': [19.294, 19.422, 24.117, 53.406], 'rahatken pas isabeti': [0.909, 0.911, 0.912, 0.934], 'şut/maç': [0.872, 1.161, 2.178, 5.35], 'yenen/maç': [3.578, 1.906, 1.533, 1.55],
  };

  // ------------------------------------------------------------------ 1. the laboratory
  /** up the pitch from the middle, across it, pace up the pitch */
  type Spot = [number, number, number?];
  /** he has the ball; mates: the free man and the one the gamble is for; the first of the others is the person who runs at him. `long` = seconds he is looked at */
  interface Picture { mates: [Spot, Spot]; foes: Spot[]; long: number }
  const COMES: Spot = [18, 3, -6.5], REST: Spot[] = [[23, 7.6], [25, -6], [27, 14]], BESIDE: Spot = [9, -12], FORWARD: Spot = [22, 9];
  const PICTURES: Record<string, Picture> = {
    'boş adam önünde': { mates: [BESIDE, FORWARD], foes: [COMES, ...REST], long: 3 }, 'boş adam arkasında': { mates: [[-6, -9], FORWARD], foes: [COMES, ...REST], long: 3 },
    'kimse boş değil': { mates: [BESIDE, FORWARD], foes: [COMES, ...REST, [10.5, -10.8]], long: 3 }, 'kimse gelmiyor': { mates: [BESIDE, FORWARD], foes: [[44, 3], [38, 12], [38, -8], [40, 18]], long: 1.2 },
  };
  /** what he does with it first: to = which of the mates; `kept` = at the end his side still has the ball */
  interface Deed { to: number; kept: boolean }
  /** the men of a picture on the pitch, everybody else off it: `t` = the side with the ball. Returns the man on the ball and his mates */
  function place(s: Sim, P: Picture, t: 0 | 1, end: 1 | -1, wing: 1 | -1, luck: number) {
    const T = s.ps.slice(t * 11, t * 11 + 11), O = s.ps.slice((1 - t) * 11, (1 - t) * 11 + 11), jit = () => (luck ? s.rng.range(-luck, luck) : 0), ahead = (end * Math.PI) / 2; s.dir = t ? [-end, end] : [end, -end]; s.set = null; s.setPhase('play'); s.now = 20;
    for (const p of s.ps) { s.resetTo(p); p.off = true; p.x = -49 * s.dir[p.team]; }
    const put = (p: Pl, [u, z, vu = 0]: Spot, face: number) => { Object.assign(p, { x: (u + jit()) * end, z: (z + jit()) * wing, vx: vu * end, vz: 0, off: false, face, think: luck && s.rng.range(0, 0.3) }); Object.assign(s.plan[p.id], { x: p.x, z: p.z, run: false }); };
    const p = T[6], men = [T[7], T[9]]; put(T[0], [-47, 0], ahead); put(O[0], [47, 0], -ahead); put(p, [6, 2, 5], ahead); P.mates.forEach((q, i) => put(men[i], q, ahead)); P.foes.forEach((q, i) => put(O[[6, 7, 2, 3, 5][i]], q, -ahead));
    s.putBall(p.x + 0.5 * end, p.z); s.ball.lastTeam = t; s.gain(p); s.had = t; s.wonAt = s.now - 9; s.events.length = 0; return { p, men, foe: O[6] };
  }
  function show(P: Picture, level: number, end: 1 | -1, wing: 1 | -1, seed: number): Deed {
    const s = new Sim({ half: 6000, difficulty: level, seed, human: true, style: STYLES[0] }, [0.8, 0.8]), I = newInput(), hands = person(s, I), { p, men, foe } = place(s, P, CPU, end, wing, 0.6), D: Deed = { to: -1, kept: true }; s.ctrl = foe; let done = false;
    for (let t = 0; t < P.long && s.phase === 'play'; t += DT) { hands(); s.step(DT, I); for (const e of s.events.splice(0)) if (e.e === 'kick' && e.p === p && !done) { done = true; D.to = s.ball.target ? men.indexOf(s.ball.target) : -1; } }
    D.kept = s.phase === 'play' && (s.ball.owner?.team ?? s.ball.lastTeam) === CPU; return D;
  }
  const SIDES = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const, LUCK = 150, lab: Record<string, { now: number[]; least: number }[]> = {};
  console.log(`1. Laboratuvar: üstüne biri koşuyor, iki yöne hücum ve iki kanat, ${LUCK}'ar kez (önce → sonra)`);
  for (const [name, P] of Object.entries(PICTURES)) {
    lab[name] = LEVELS.map(([, L]) => { const R = SIDES.map(([end, wing], k) => Array.from({ length: LUCK }, (_, i) => show(P, L, end, wing, 300 + i * 11 + k))), all = R.flat(), share = (a: Deed[], f: (d: Deed) => boolean) => mean(a.map((d) => +f(d))); return { now: [share(all, (d) => d.to === 0), share(all, (d) => d.to === 1), share(all, (d) => d.kept)], least: Math.min(...R.map((a) => share(a, (d) => d.to === 0))) }; });
    console.log(`  ${name.padEnd(20)}` + LEVELS.map(([l], i) => `${l}: ${['ona', 'kumar', 'top kaldı'].map((w, k) => `${w} ${pc(LAB[name][i][k])} → ${pc(lab[name][i].now[k])}`).join(', ')}`).join('   '));
  }

  // ------------------------------------------------------------------ 2. matches
  const HANDS: [string, Job['kind'], number][] = [...LEVELS.map(([n, l]): [string, Job['kind'], number] => [n, 'fan', l]), ['cpu-cpu', 'cpu', 0.76]], jobs: Job[] = HANDS.flatMap(([, kind, level]) => [0, 1, 2, 3, 4].flatMap((rival) => Array.from({ length: N }, (_, i): Job => ({ kind, level, rival, seed: 9100 + rival * 100 + i, first: i % 2 ? 1 : 0 })))), out: Out[] = Array(jobs.length); let n = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, availableParallelism() - 2)) }, () => new Promise<void>((done, fail) => { const w = new Worker(new URL(import.meta.url)); let i = 0; const go = () => { if (n >= jobs.length) { void w.terminate(); done(); } else w.postMessage(jobs[(i = n++)]); }; w.on('error', fail); w.on('message', (r: Out) => { out[i] = r; go(); }); go(); })));
  const by = HANDS.map(([, k, l]) => { const T: Sums = {}; let games = 0, print = 7; out.forEach((o, i) => { if (jobs[i].kind !== k || jobs[i].level !== l) return; games++; for (const c of o.print) print = (print * 31 + c.charCodeAt(0)) % 1e9; for (const x in o.sums) { const a = (T[x] ??= [0, 0]); a[0] += o.sums[x][0]; a[1] += o.sums[x][1]; } }); return { T, games, print }; });
  const now: Record<string, number[]> = {}; for (const k of [...new Set(by.flatMap((x) => Object.keys(x.T)))].sort((a, b) => a.localeCompare(b, 'tr'))) now[k] = by.map(({ T, games }) => { const o = T[k]; return !o ? 0 : +(o[0] / (k.endsWith('/maç') ? games : o[1] || 1)).toFixed(3); });
  console.log(`\n2. Maçlar, ${5 * N}'er (önce → sonra)`.padEnd(53) + HANDS.map(([k]) => k.padStart(18)).join('')); for (const k in now) console.log(`  ${k.padEnd(50)}` + now[k].map((v, i) => `${BEFORE[k][i].toFixed(2)} → ${v.toFixed(2)}`.padStart(18)).join(''));
  console.log(`  maçların izi ${by.map((x) => x.print).join(' ')}, bir adım ${(1000 * mean(out.map((o) => o.ms / o.steps))).toFixed(0)} µs`);

  // ------------------------------------------------------------------ 3. what has to stay
  console.log('\n3. Sınırlar'); const scene = (P: Picture, t: 0 | 1, end: 1 | -1, wing: 1 | -1, o = {}) => { const s = new Sim({ half: 6000, difficulty: 0.95, seed: 5, human: false, ...o }, [0.8, 0.8]), men = place(s, P, t, end, wing, 0); return { s, ...men }; };
  {
    const at = (name: string, i: number) => lab[name][i], old = (name: string, i: number, k: number) => LAB[name][i][k], two = (f: (i: number) => string) => [1, 2].map(f).join(' / ');
    check('önündeki boş adamı görür ve ona oynar, her yönde ve kanatta', at('boş adam önünde', 1).least >= 0.3 && at('boş adam önünde', 2).least >= 0.4, `ORTA / ZOR en az ${two((i) => pc(at('boş adam önünde', i).least))}`); check('o zaman top daha sık takımda kalır', [1, 2].every((i) => at('boş adam önünde', i).now[2] >= old('boş adam önünde', i, 2) + 0.06), two((i) => `${pc(old('boş adam önünde', i, 2))} → ${pc(at('boş adam önünde', i).now[2])}`));
    check('arkasındaki adamı görmeden ona oynamaz', [1, 2].every((i) => at('boş adam arkasında', i).now[0] <= old('boş adam arkasında', i, 0) + 0.05), two((i) => pc(at('boş adam arkasında', i).now[0]))); check('kimse gelmiyorken telaş yok', [1, 2].every((i) => at('kimse gelmiyor', i).now[0] + at('kimse gelmiyor', i).now[1] <= old('kimse gelmiyor', i, 0) + old('kimse gelmiyor', i, 1) + 0.1), two((i) => `1.2 sn içinde pas ${pc(at('kimse gelmiyor', i).now[0] + at('kimse gelmiyor', i).now[1])}`));
  }
  {
    const old = (k: string, i: number) => BEFORE[k][i], say = (k: string, I = [1, 2, 3]) => I.map((i) => `${old(k, i).toFixed(2)} → ${now[k][i].toFixed(2)}`).join(', '), every = (k: string, f: (now: number, old: number) => boolean, I = [1, 2, 3]) => I.every((i) => f(now[k][i], old(k, i)));
    const wild = 'baskıda, önünde boş adam varken kumar pas payı', lost = 'aldığı topu ayağında kaybetme payı'; check('boş adam varken kumar oynamak azalır', every(wild, (a, b) => a < b - 0.03), say(wild)); check('ayağında daha seyrek kaybeder', every(lost, (a, b) => a < b), say(lost)); check('ama topu yine kapabilirsin', now[lost][1] > 0.12 && now[lost][2] > 0.07, say(lost, [1, 2]));
    check('öne oynamayı bırakmaz', every('öne pas/maç', (a, b) => a > 0.85 * b), say('öne pas/maç')); check('şut da bitmez', every('şut/maç', (a, b) => a > 0.75 * b), say('şut/maç')); check('rakip gol makinesi olmaz', every('gol/maç', (a, b) => a < b + 0.35), say('gol/maç'));
    check('KOLAY kolay kalır', now['gol/maç'][0] <= old('gol/maç', 0) + 0.15 && now['yenen/maç'][0] >= old('yenen/maç', 0) - 0.5, `gol ${say('gol/maç', [0])}, yenen ${say('yenen/maç', [0])}`); const [a, b] = [0, 1].map((t) => now[`kayıp payı, takım ${t}`][3]), first = now['başlayan takımın gol payı'][3]; check('bilgisayar kendine karşı: iki takım ve iki başlama vuruşu aynı', Math.abs(a - b) < 0.02 && Math.abs(first - 0.5) < 0.12, `kayıp payı ${a.toFixed(3)} / ${b.toFixed(3)}, başlayanın gol payı ${pc(first)}`);
  }
  {
    const P: Picture = { ...PICTURES['boş adam önünde'], foes: [[11, 3, -6.5], ...REST] }, sees =([0, 1] as const).flatMap((t) => SIDES.map(([end, wing]) => { const { s, p, men } = scene(P, t, end, wing); return { k: pinch(s, p), to: relief(s, p, null) === men[0], head: heads(s, p, 40) }; })); check('iki yön, iki kanat, iki takım: aynı bakış', sees[0].k > 0.3 && sees.every((x) => x.to && x.head === sees[0].head && Math.abs(x.k - sees[0].k) < 1e-9), `${sees.filter((x) => x.to).length}/8 aynı adam, baskı ${sees[0].k.toFixed(2)}`);
    const round = [0, 30, 60, 90, 120, 150, 180].map((deg) => { const { s, p, men } = scene({ ...P, foes: [[44, 25]] }, 1, 1, 1), a = (deg * Math.PI) / 180; Object.assign(men[0], { x: p.x + 14 * Math.cos(a), z: p.z - 14 * Math.sin(a) }); men[1].off = true; return relief(s, p, null) === men[0]; }); check('takım arkadaşını önünde ve yanında görür, arkasında görmez', round.slice(0, 4).every(Boolean) && !round.slice(4).some(Boolean), `0-180°: ${round.map((x) => (x ? '+' : '-')).join('')}`);
    const from = (u: number, v: number) => { const { s, p } = scene({ ...P, foes: [[u, 2, v]] }, 1, 1, 1); return pinch(s, p); }, k = [from(10, -7), from(10, 5), from(2, 8), from(4.8, 5)]; check('geleni önden görür, durup bakanı değil; arkadan gelen ancak dibindeyken', k[0] > 0.5 && k[1] === 0 && k[2] === 0 && k[3] > 0.5, k.map((x) => x.toFixed(2)).join(' / '));
    const blind = (f: (s: Sim) => void) => { const { s, p, men } = scene(P, 1, 1, 1, { human: true }); f(s); const dice = s.rng.s, to = relief(s, p, men[1]); return `${pinch(s, p)} ${to && to.id} ${heads(s, p, 40)} ${s.rng.s === dice}`; }, plain = blind(() => {}); check('tuşu, nişanı, skoru, dakikayı bilmez; bakarken zar atmaz', plain.endsWith('true') && [(s: Sim) => { Object.assign(s.me, { charging: 'pass', charge: 0.7, mx: 1, mz: -1, sprint: true }); }, (s: Sim) => { s.score = [0, 4]; s.period = 2; s.time = s.len * 0.9; }].every((f) => blind(f) === plain), plain);
    const head = (o: object, t: 0 | 1 = 1) => { const { s, p } = scene(P, t, 1, 1, o); return heads(s, p, 40); }, none = [head({ human: true, difficulty: 0.45 }), head({ human: true, difficulty: 0.55 }), head({ human: true }, 0), head({ human: true, seats: [0, 1] })], some = [0.62, 0.76, 0.95].map((difficulty) => head({ human: true, difficulty })); check('KOLAY’da, kupa finalinde de, ve bir insanın takımında hiç yok; seviyeyle artar', none.every((x) => x === 0) && some[0] > 0 && some[0] < some[1] && some[1] < some[2] && some[2] < 1, `${none.join(' ')}, ${some.map((x) => x.toFixed(2)).join(' < ')}`);
    const twice = jobs.filter((_, i) => i % (5 * N) === 1).map((j) => play(j).print === out[jobs.indexOf(j)].print); check('aynı tohum aynı maç', twice.every(Boolean), `${twice.length} maç`);
  }
  {
    const cost = (f: () => void, n: number) => { const t = performance.now(); for (let i = 0; i < n; i++) f(); return (1000 * (performance.now() - t)) / n; }, live = new Sim({ half: 6000, difficulty: 0.95, seed: 3, human: false }, [0.8, 0.8]), I = newInput(); live.setPhase('kickoff'); const step = () => { live.step(DT, I); live.events.length = 0; }; cost(step, 1500); const one = cost(step, 4000), p = live.ball.owner ?? live.ps[17], look = () => { pinch(live, p); relief(live, p, null); }; cost(look, 3000); const a = cost(look, 20000);
    check('bir bakış bir adımdan ucuz, saniyede en çok sekiz bakış', a < one, `bakış ${a.toFixed(0)} µs, adım ${one.toFixed(0)} µs`);
  }
  console.log(`\n${broken.length ? `${broken.length} SORUN: ${broken.join(', ')}` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken.length) process.exitCode = 1;
}
