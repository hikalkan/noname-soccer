// node tools/rally.ts [how many, 10] - does every club play its own football, and does a side know the score and the clock?
// 1. the rules: who decides like this at all, that nobody runs or shoots any better for it, that both sides and both ends get the same, that no button is looked at
// 2. one picture at a time: the same men in the same places, only the club, the score or the level is another one, and what is done with the ball or against it has to follow from that
// 3. the clubs in whole matches, computer against computer and against somebody at the keyboard
// 4. the last twenty minutes, behind, level and ahead, for either side. They are compared with the same minutes of the first half (25-45): there the score does not count yet
// 5. the same against somebody at the keyboard on every level: KOLAY may not shut him in, and nobody may waste his time
// 6. the limits for 3, 4 and 5. The exit code is 1 when one of them is broken. Before ai.ts knew of rally.ts this very file measured no difference at all between behind, level and ahead.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { alone } from '../src/game/choices.ts';
import { F } from '../src/game/field.ts';
import { counter, commit, daring, early, gamble, need, open, second, stand, taste, together, wave } from '../src/game/rally.ts';
import { Sim, type Config } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, HALF = 110, hyp = Math.hypot, CLUBS = ['ŞİMŞEK', 'TORMENTA', 'RONIN', 'FALKEN', 'SIMBA'], LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const;
type Side = 0 | 1; type Sums = Record<string, [number, number]>;

// ------------------------------------------------------------------ somebody at the keyboard, as in room.ts: eight directions, one button at a time, and what he sees is already over
function person(s: Sim, I: Input) {
  type Man = { x: number; z: number; vx: number; vz: number; off: boolean }; const film: { men: Man[]; b: Man; own: number }[] = []; let key: BtnName | '' = '', left = 0, next = 0, n = 0, t = 0; const press = (k: BtnName, ticks: number) => { key = k; left = ticks; next = t + ticks + 12; };
  const steer = (x: number, z: number) => { const go = hyp(x, z) > 0.5, a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4); I.mx = go ? Math.cos(a) : 0; I.mz = go ? Math.sin(a) : 0; };
  const decide = () => {
    const v = film[0], id = s.ctrl.id, p = v.men[id], d = s.dir[0], gx = s.goalX(0), dg = hyp(gx - p.x, p.z), set = s.set?.taker === s.ctrl && s.set.ready, foes = v.men.slice(12).filter((q) => !q.off).map((q) => ({ q, l: hyp(q.x - p.x, q.z - p.z) })).sort((x, y) => x.l - y.l), f = foes[0]; I.sprint = true;
    if (s.ball.owner !== s.ctrl && !set) { const o = v.own > 10, D = hyp(gx + v.b.x, v.b.z) || 1, k = o ? 1.4 : 0, x = v.b.x + v.b.vx * 0.3 - ((gx + v.b.x) / D) * k - p.x, z = v.b.z + v.b.vz * 0.3 - (v.b.z / D) * k - p.z; steer(x, z); if (o && t >= next && hyp(x, z) < 5.5) press('tackle', 40); return; }
    let x = (gx - d * 5 - p.x) / dg, z = (-p.z / dg) * (dg < 30 ? 1 : 0.2); if (f.l < 4 && (f.q.x - p.x) * d > -0.5) z += (p.z > f.q.z ? 1 : -1) * 0.8; steer(x, z); if (t < next || (v.own !== id && !set)) return; if (dg < 20) { press('shoot', 27 + (n++ % 3) * 2); steer(d * 0.4, n % 2 ? 1 : -1); return; }
    let best = -9, to: Man | null = null; for (let i = 1; i < 11; i++) { const q = v.men[i], D = hyp(q.x - p.x, q.z - p.z); if (i === id || q.off || D < 5 || D > 26) continue; let lane = 9, room = 9; for (const { q: e } of foes) { const u = Math.max(0.1, Math.min(1, ((e.x - p.x) * (q.x - p.x) + (e.z - p.z) * (q.z - p.z)) / (D * D))); lane = Math.min(lane, hyp(e.x - p.x - (q.x - p.x) * u, e.z - p.z - (q.z - p.z) * u) / (0.6 + u)); room = Math.min(room, hyp(e.x - q.x, e.z - q.z)); } const w = Math.min(lane, 2.4) + Math.min(room, 5) * 0.3 + (q.x - p.x) * d * 0.07; if (lane > 0.9 && w > best) { best = w; to = q; } }
    if (to && (set || best > (f.l < 2.4 ? 1.8 : f.l < 4 ? 3 : 4.1))) { steer(to.x + to.vx * 0.3 - p.x, to.z + to.vz * 0.3 - p.z); press((to.x - p.x) * d > 9 && n++ % 2 ? 'through' : 'pass', 5); } else if (set) press('pass', 5);
  };
  return () => { const b = s.ball; film.push({ men: s.ps.map(({ x, z, vx, vz, off }) => ({ x, z, vx, vz, off })), b: { x: b.x, z: b.z, vx: b.vx, vz: b.vz, off: false }, own: b.owner?.id ?? -1 }); if (film.length > 13) film.shift(); if (t % 12 === 0 && !key) decide(); for (const k of BTNS) hold(I, k, key === k); if (--left <= 0) key = ''; t++; };
}
const hold = (I: Input, k: BtnName, down: boolean) => { const q = I[k]; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; };

// ------------------------------------------------------------------ what a side does, seen from outside
class Eye {
  sums: Sums = {}; private had = -1; private won = -9; private from = 0; private counting = false; private calm = -1; private ok = 0; private s: Sim; private t: Side;
  constructor(s: Sim, t: Side) { this.s = s; this.t = t; }
  add(k: string, v: number | boolean, n = 1) { const o = (this.sums[k] ??= [0, 0]); o[0] += +v; o[1] += n; }
  look() {
    const { s, t } = this, b = s.ball, o = b.owner, d = s.dir[t], T = s.now, u = b.x * d, foe = (1 - t) as Side, play = s.phase === 'play';
    for (const e of s.events) {
      if (e.e === 'goal') this.add(e.team === t ? 'gol/maç' : 'yenen/maç', 1, 0); if (e.e === 'foul' && e.by.team === t) this.add('faul/maç', 1, 0); if ((e.e === 'trick' || e.e === 'beat') && e.p.team === t) this.add(e.e === 'beat' ? 'adam geçti/maç' : 'çalım/maç', 1, 0);
      if (e.e !== 'kick' || !e.p.idx) continue; if (e.p.team !== t) { if (b.shot?.by === e.p) this.add('yenen şut/maç', 1, 0); continue; }
      if (b.shot?.by === e.p && !b.shot.pen) { this.add('şut/maç', 1, 0); this.add('şut mesafesi', b.shot.dist); this.add('uzaktan şut payı', b.shot.dist > 20); if (b.shot.dist > 20) this.add('uzaktan şut/maç', 1, 0); if (this.counting && T - this.won < 9) this.add('kontradan şut/maç', 1, 0); }
      else if (!s.rules.direct && !b.shot && e.kind !== 'header') { if (e.kind === 'cross') this.add(F.HX - u > 21 ? 'erken orta/maç' : 'orta/maç', 1, 0); if (e.kind === 'through') this.add('derin top/maç', 1, 0); if (b.target) { this.add('geri pas payı', (b.target.tx - b.x) * d < -3); this.add('pas/dk', 1, 0); } }
    }
    if (!play) { this.had = -1; this.counting = false; this.calm = -1; return; } this.add('_dk', DT / 60, 0);
    if (o && o.team !== this.had) { if (this.had === foe && o.idx) this.add(u > 0 ? 'önde kazanılan top/maç' : 'geride kazanılan top/maç', 1, 0); this.counting = o.team === t && this.had === foe && u < 15; this.had = o.team; this.won = T; this.from = u; }
    if (o && o.team === t) { this.add('_topla dk', DT / 60, 0); if (Math.abs(b.z) > F.HZ - 6 && F.HX - u < 7) this.add('köşede sn/maç', DT, 0); if (o.ownT > 4) this.add('4 sn üstü tek adamda, sn/maç', DT, 0); }
    if (this.counting && Math.abs(T - this.won - 4) < DT * 0.6) this.add('kazandıktan 4 sn sonra ileride, m', this.had === t ? u - this.from : -5);
    // a pass has come to somebody of the others: how long until the first of these is there
    if (this.calm >= 0 && (o?.team !== foe || s.space(o.x, o.z, t) < 2.2)) { this.add('rakibin rahatı, sn', this.calm); this.calm = -1; } if (s.stats.passOk[foe] > this.ok) { this.ok = s.stats.passOk[foe]; this.calm = o?.team === foe ? 0 : -1; } else if (this.calm >= 0) this.calm += DT;
    if (s.tick % 6 || !o?.idx) return; const men = s.mates(t).filter((p) => p.idx), x = men.map((p) => p.x * d).sort((a, b) => a - b), last = (x[0] + x[1] + x[2] + x[3]) / 4, near = (r: number) => men.filter((p) => hyp(p.x - o.x, p.z - o.z) < r).length;
    if (o.team !== t) {
      if (F.HX + u > 50) { this.add('önde: son çizgi, topa uzaklık', u - last); this.add('önde: 10 m içinde adam', near(10)); this.add('önde: iki kişi 4 m içinde', near(4) > 1); if (T - this.won < 4) this.add('kayıptan sonra 12 m içinde adam', near(12)); } if (F.HX + u < 45) this.add('geride: en öndeki adam, topun önünde', x.at(-1)! - u);
    } else {
      if (u > -5 && u < 35) this.add('hücumda evde kalan üç, topa uzaklık', u - (x[0] + x[1] + x[2]) / 3); let m = 7, who: Pl | null = null; for (const q of s.mates(foe)) { const l = hyp(q.x - o.x, q.z - o.z); if (q.idx && l < m) { m = l; who = q; } }
      if (who && m > 2.6 && alone(s, o, who) > 0.6) this.add('teke tekte üstüne gider', ((who.x - o.x) * o.vx + (who.z - o.z) * o.vz) / m > 2.5);
    }
  }
}
const merge = (a: Sums, b: Sums) => { for (const k in b) { const o = (a[k] ??= [0, 0]); o[0] += b[k][0]; o[1] += b[k][1]; } };

// ------------------------------------------------------------------ jobs
/** level 0 = computer against computer; lead = goals the second side, the one with the style of the club, is ahead, late = in the second half; without a lead it is a whole match */
interface Job { level: number; club: number; seed: number; games: number; lead?: number; late?: boolean }
interface Out { sums: [Sums, Sums]; games: number }
interface Total { sums: Sums; games: number }
/** a match that is seventy minutes old, or twenty-five in the control: everything else is the same */
function late(s: Sim, lead: number, on: boolean, turn: boolean) { s.period = on ? 2 : 1; s.time = s.len * (25 / 45); s.score = [Math.max(0, -lead), Math.max(0, lead)]; if (turn) s.dir = [-1, 1]; s.placeKickoff(turn ? 1 : 0); }
function play({ level, club, seed, games, lead, late: on }: Job): Out {
  const O: Out = { sums: [{}, {}], games }; for (let g = 0; g < games; g++) {
    const human = level > 0, cfg: Config = { half: HALF, difficulty: level || 0.76, seed: seed + g, human, style: STYLES[club], draw: true }, s = new Sim(cfg, human ? [0.8, 0.8 + (level < 0.6 ? -0.05 : level > 0.85 ? 0.05 : 0)] : [0.8, 0.8]), I = newInput(), hands = human ? person(s, I) : null; if (lead !== undefined) late(s, lead, !!on, g % 2 > 0); const eyes = [new Eye(s, 0), new Eye(s, 1)], was = s.score[0] + s.score[1]; s.setPhase('kickoff'); s.events.length = 0;
    for (let n = 0; n < 40000 && s.phase !== 'full'; n++) { hands?.(); s.step(DT, I); for (const e of eyes) e.look(); s.events.length = 0; if (lead !== undefined && (s.phase === 'half' || s.score[0] + s.score[1] > was)) break; /* another score is another story */ if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); } eyes.forEach((e, t) => merge(O.sums[t], e.sums));
  } return O;
}

// ------------------------------------------------------------------ one picture at a time, at both ends and on both wings, with other luck each time
/** metres up the pitch from the middle, across it, pace up the pitch and across */
type Spot = [number, number, number?, number?];
/** the man with the ball, his mates, the others; fresh = they have only just won it, long = seconds he is looked at */
interface Picture { man: Spot; mates: Spot[]; foes: Spot[]; fresh?: boolean; long: number }
/** whose football it is, and how it stands: goals ahead in the 88th minute, none = the first half */
interface State { style?: number; lead?: number; level?: number }
const setup = ({ style = 0, lead, level = 0 }: State, end: number, seed: number) => { const s = new Sim({ half: 6000, difficulty: level || 0.95, seed, human: level > 0, style: STYLES[style] }, [0.8, 0.8]); s.dir = [-end, end]; s.set = null; s.period = lead === undefined ? 1 : 2; s.time = s.len * (lead === undefined ? 0.4 : 43 / 45); s.score = [Math.max(0, -(lead ?? 0)), Math.max(0, lead ?? 0)]; s.setPhase('play'); s.now = 20; return s; };
/** what the second side does with the ball: how it is played, which of the mates it is for, and whether there has been a shot from far out by anybody */
function deed(P: Picture, state: State, end: number, wing: number, seed: number) {
  const s = setup({ level: 0.95, ...state } /* the others are somebody's: they do not mind the score, only his own side does */, end, seed), I = newInput(), T = s.ps.slice(11), O = s.ps.slice(0, 11), order = end * wing > 0 ? [9, 10, 8, 7, 6, 5] : [10, 9, 5, 6, 7, 8], back = end * wing > 0 ? [1, 2, 3, 4, 5, 6, 7] : [4, 3, 2, 1, 8, 7, 6], ahead = (end * Math.PI) / 2, jit = () => s.rng.range(-0.5, 0.5); for (const p of s.ps) { s.resetTo(p); p.off = true; p.x = -49 * s.dir[p.team]; }
  const put = (p: Pl, [u, z, vu = 0, vz = 0]: Spot, face: number) => { Object.assign(p, { x: (u + jit()) * end, z: (z + jit()) * wing, vx: vu * end, vz: vz * wing, off: false, think: s.rng.range(0, 0.3) }); p.face = hyp(vu, vz) > 1 ? Math.atan2(p.vx, p.vz) : face; Object.assign(s.plan[p.id], { x: p.x + p.vx * 2, z: p.z + p.vz * 2, run: hyp(vu, vz) > 5 }); };
  const p = T[order[0]], men = P.mates.map((_, i) => T[order[i + 1]]); put(T[0], [-47, 0], ahead); put(O[0], [48, 0], -ahead); put(p, P.man, ahead); P.mates.forEach((q, i) => put(men[i], q, ahead)); P.foes.forEach((q, i) => put(O[back[i]], q, -ahead)); s.putBall(p.x + end * 0.5, p.z); s.ball.lastTeam = 1; s.ctrl = O[0]; s.gain(p); s.had = 1; s.wonAt = P.fresh ? s.now : s.now - 9; s.events.length = 0;
  const D = { kind: '', on: 0, far: false, away: 0 }; for (let t = 0; t < P.long; t += DT) { s.step(DT, I); for (const e of s.events.splice(0)) if (e.e === 'kick' && e.p.team === 1) { if (s.ball.shot && s.ball.shot.dist > 20) D.far = true; if (e.p === p && !D.kind) { D.kind = s.ball.shot ? 'shot' : e.kind; D.away = F.HX - p.x * end; D.on = s.ball.target ? (s.ball.target.tx - p.x) * end : 0; } } if (s.phase !== 'play' || s.ball.owner?.team === 0) break; } return D;
}
/** the others have just won the ball in their own half, everybody stands in his place: how the second side goes about it in the next seconds */
function hunt(state: State, end: number, wing: number, seed: number) {
  const s = setup(state, end, seed), I = newInput(), o = s.ps[6], bx = end * 22, bz = wing * 8; for (const p of s.ps) { s.resetTo(p); const [x, z] = s.anchor(p, bx, bz, p.team === 0); Object.assign(p, { x: x + s.rng.range(-1, 1), z: z + s.rng.range(-1, 1), face: s.dir[p.team] * Math.PI / 2 }); } Object.assign(o, { x: bx, z: bz }); s.putBall(bx - end * 0.5, bz); s.ball.lastTeam = 0; s.ctrl = s.ps[2]; s.gain(o); s.had = 0; s.wonAt = s.now; s.events.length = 0;
  let n = 0, near = 0, line = 0, open = 0; for (let t = 0; t < 3.2; t += DT) { s.step(DT, I); s.events.length = 0; const b = s.ball; if (s.phase !== 'play' || b.owner?.team === 1) break; if (t < 1.2) continue; const men = s.ps.slice(12), x = men.map((p) => p.x * end).sort((a, c) => a - c); n++; near += men.filter((p) => hyp(p.x - b.x, p.z - b.z) < 12).length; line += b.x * end - (x[0] + x[1] + x[2] + x[3]) / 4; open += s.ps.slice(1, 11).filter((q) => q !== b.owner && hyp(q.x - b.x, q.z - b.z) < 24 && s.space(q.x, q.z, 1) > 4.5).length; }
  return n ? { near: near / n, line: line / n, open: open / n } : null;
}

if (!isMainThread) parentPort!.on('message', (j: Job) => parentPort!.postMessage(play(j)));
else {
  const T0 = Date.now(), N = +(process.argv[2] ?? 10), pc = (x: number) => `%${Math.round(100 * x)}`; let bad = 0; const check = (what: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(76)} ${info}`); };
  const pool = async (jobs: Job[]) => { const out: Out[] = Array(jobs.length); let n = 0; await Promise.all(Array.from({ length: Math.max(1, Math.min(8, jobs.length, availableParallelism() - 2)) }, () => new Promise<void>((done, fail) => { const w = new Worker(new URL(import.meta.url)); let i = 0; const go = () => { if (n >= jobs.length) { void w.terminate(); done(); } else w.postMessage(jobs[(i = n++)]); }; w.on('error', fail); w.on('message', (r: Out) => { out[i] = r; go(); }); go(); }))); return out; };
  const val = (T: Total, k: string) => { const o = T.sums[k]; return !o ? 0 : k.endsWith('/dk') ? o[0] / (T.sums['_topla dk']?.[0] || 1) : k.endsWith('/maç') ? o[0] / T.games : o[0] / (o[1] || 1); };
  const table = (title: string, heads: string[], cols: Total[]) => { console.log(`\n${title.padEnd(42)}${heads.map((h) => h.padStart(9)).join('')}`); for (const k of [...new Set(cols.flatMap((T) => Object.keys(T.sums)))].filter((k) => k[0] !== '_').sort((a, b) => a.localeCompare(b, 'tr'))) console.log('  ' + k.padEnd(40) + cols.map((T) => val(T, k).toFixed(2).padStart(9)).join('')); };

  // ------------------------------------------------------------------ 1. the rules
  console.log('1. Kurallar');
  {
    const make = (o: Partial<Config> = {}, period = 2, minute = 88, score: [number, number] = [0, 1]) => { const s = new Sim({ half: HALF, difficulty: 0.76, seed: 4, human: false, draw: true, ...o }, [0.8, 0.8]); s.period = period; s.time = s.len * ((minute - (period > 2 ? 90 : 45 * (period - 1))) / 45); s.score = [...score]; s.set = null; s.setPhase('play'); return s; }, both = (s: Sim) => [need(s, 0), need(s, 1)], is = (a: number[], ...b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
    check('ilk yarıda ve ikinci yarının başında skor sayılmaz', [1, 30, 45].every((m) => is(both(make({}, 1, m)), 0, 0)) && [46, 55, 62].every((m) => is(both(make({}, 2, m)), 0, 0))); check('sonra yavaş yavaş, sıçramadan', Array.from({ length: 60 }, (_, i) => need(make({}, 2, 60 + i / 2), 0)).every((v, i, a) => !i || (v >= a[i - 1] && v - a[i - 1] < 0.06)));
    check('gerideki +1, öndeki -1, beraberlikte ikisi de biraz ileri', is(both(make()), 1, -1) && is(both(make({}, 2, 88, [2, 1])), -1, 1) && is(both(make({}, 2, 88, [1, 1])), 0.25, 0.25)); check('uzatmada da, penaltılarda değil', is(both(make({}, 4, 119)), 1, -1) && is(both(make({}, 5, 119)), 0, 0));
    const seats = (q: Side[], hum = true) => both(make({ human: hum, seats: q })); check('yalnız bilgisayarın takımı: tek kişi, birlikte, karşılıklı, ikinci tarafta biri', is(seats([0]), 0, -1) && is(seats([0, 0]), 0, -1) && is(seats([0, 1]), 0, 0) && is(seats([1]), 1, 0)); const lift = (s: Sim, t: Side) => { s.gain(s.ps[(1 - t) * 11 + 6]); return s.ps.filter((p) => p.team === t && p.idx).every((p) => stand(s, p, p.x) === p.x) && !together(s, t) && s.ps.every((p) => p.team !== t || !p.idx || !taste(s, p, s.ps[t * 11 + 9])); };
    check('insanın takım arkadaşlarına dokunmaz, iki kişide kimseye', lift(make({ human: true, seats: [0], style: STYLES[3] }), 0) && [0, 1].every((t) => lift(make({ human: true, seats: [0, 1], style: STYLES[3] }), t as Side))); const easy = make({ human: true, difficulty: 0.45, style: STYLES[3] }, 2, 88, [1, 0]), hard = make({ human: true, style: STYLES[3] }, 2, 88, [1, 0]); for (const s of [easy, hard]) { s.putBall(-32, 27); s.ps[6].x = -32; s.ps[6].z = 27; s.gain(s.ps[6]); }
    check('KOLAY: gerideyken de topluca basmaz, bloğu öne çıkarmaz', !together(easy, 1) && !wave(easy, 1) && easy.ps.slice(12).every((p) => stand(easy, p, p.x) * easy.dir[1] <= p.x * easy.dir[1] + 1e-9) && together(hard, 1) > 0.9, `KOLAY 0, ORTA ${together(hard, 1).toFixed(2)}`);
    // legs, boots, eyes and patience: what the difficulty has given them is what they have, whatever the score
    const body = (s: Sim) => JSON.stringify([s.hard, s.ease, s.room, s.care, s.aid, ...s.ps.map((p) => [p.speed, p.skill, p.power, s.legs(p), s.eta(p, 3, 4)])]); check('kimse daha hızlı, becerikli, güçlü ya da çabuk değil', [[0, 3], [1, 1], [3, 0]].every((q) => body(make({ human: true }, 2, 89, q as [number, number])) === body(make({ human: true }, 1, 20, [0, 0]))));
    /** everything rally.ts has to say about one picture */
    const say = (s: Sim, t: Side) => { const M = s.ps.filter((p) => p.team === t && p.idx), d = s.dir[t]; return [need(s, t), wave(s, t), together(s, t), second(s, t, 5), ...M.flatMap((p) => { const plan = { x: p.x }; s.slot[p.id] = { x: 0, z: 0, k: 'rest' }; commit(s, p, plan); return [stand(s, p, p.x) * d, plan.x * d, open(s, p), counter(s, p), gamble(s, t, counter(s, p)), daring(s, t, 24, 0.6), (early(s, p)?.idx ?? 0), ...M.map((q) => taste(s, p, q))]; })]; };
    let apart = 0, n = 0; for (let k = 0; k < 40; k++) for (const lead of [-1, 0, 2]) for (const ours of [true, false]) { // the same picture for the other side and at the other end: turned by half a circle, everybody has changed shirts
      const two = ([0, 1] as const).map((t) => { const s = make({ seed: 90 + k }, 2, 80, t ? [Math.max(0, -lead), Math.max(0, lead)] : [Math.max(0, lead), Math.max(0, -lead)]), m = t ? -1 : 1; for (const p of s.ps) { const e = Math.sin(k * 7 + (p.team === t ? 0 : 11) + p.idx) * 1000, f = Math.sin(k * 3 + (p.team === t ? 5 : 17) + p.idx) * 1000; Object.assign(p, { x: m * ((e - Math.floor(e)) * 90 - 45), z: m * ((f - Math.floor(f)) * 56 - 28), vx: m * 3, vz: m }); } const o = s.ps[(ours ? t : 1 - t) * 11 + 5 + (k % 6)]; o.face = 0.4 + (t ? Math.PI : 0); s.putBall(o.x, o.z); s.gain(o); s.had = o.team; s.wonAt = s.now; return say(s, t); }); n += two[0].length; apart = Math.max(apart, ...two[0].map((v, i) => Math.abs(v - two[1][i])));
    } check('iki takım ve iki yön için aynı karar', apart < 1e-9, `${n} karar, en büyük fark ${apart.toExponential(1)}`);
    const keys = (down: boolean) => { const s = make({ human: true, style: STYLES[2] }, 2, 88, [1, 0]), I = newInput(); s.gain(s.ps[14]); if (down) { for (const k of BTNS) hold(I, k, true); I.mx = 1; I.sprint = true; Object.assign(s.me, { charging: 'shoot', charge: 0.7 }); } return JSON.stringify(say(s, 1)); }; check('basılan tuşu bilmez', keys(false) === keys(true)); const once = () => JSON.stringify(play({ level: 0.76, club: 3, seed: 7, games: 1, lead: -1, late: true })); check('aynı tohum aynı maç', once() === once());
  }

  // ------------------------------------------------------------------ 2. pictures
  console.log('\n2. Tek tek anlar, iki kale ve iki kanat');
  {
    const ALL = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const, many = <R>(f: (end: number, wing: number, seed: number) => R) => ALL.flatMap(([end, wing], k) => Array.from({ length: 20 }, (_, i) => f(end, wing, 300 + i * 13 + k))), share = (P: Picture, s: State, f: (d: ReturnType<typeof deed>) => boolean) => { const a = many((e, w, n) => deed(P, s, e, w, n)); return a.filter(f).length / a.length; };
    const counter: Picture = { man: [-6, 3, 4, 0], mates: [[12, 10, 6, 0], [11, -10, 6, 0], [-9, -6]], foes: [[16, 0], [17.5, 18], [17, -18], [1, 9], [3, -6]], fresh: true, long: 2.4 }, slow: Picture = { ...counter, fresh: false }, wide: Picture = { man: [25, 20, 3, 0], mates: [[36, 4], [35, -6], [17, 6]], foes: [[30, 19], [37, 1], [38, -3], [31, 8], [24, 9]], long: 2.5 }, edge: Picture = { man: [16, 8, 2, 0], mates: [[24, -4], [14, 20], [30, 12]], foes: [[20, 8], [33, -2], [34, 5], [32, 13], [17, 1]], long: 3.5 };
    const deep = (d: ReturnType<typeof deed>) => d.kind === 'through' || (d.kind === 'pass' && d.on > 12), cross = (d: ReturnType<typeof deed>) => d.kind === 'cross' && d.away > 21, far = (d: ReturnType<typeof deed>) => d.far, duo = (P: Picture, a: State, b: State, f: (d: ReturnType<typeof deed>) => boolean) => [share(P, a, f), share(P, b, f)], to = (a: number[]) => a.map(pc).join(' → ');
    const A = duo(counter, {}, { lead: 1 }, deep), B = duo(slow, {}, { lead: 1 }, deep), C = duo(wide, {}, { lead: -1 }, cross), D = duo(wide, {}, { lead: 1 }, cross), E = duo(counter, {}, { style: 2 }, deep), M = duo(counter, { level: 0.76 }, { style: 2, level: 0.76 }, deep), H = duo(edge, {}, { style: 4 }, far);
    check('öndeyken açık kontrayı kaçırmaz', A[1] > A[0] - 0.05, `derine ${to(A)}`); check('kontra yoksa öndeyken zorlamaz', B[1] < B[0] + 0.03 && A[1] - B[1] > A[0] - B[0], `derine ${to(B)}`); check('gerideyken köşeye inmeden ortalar, öndeyken hayır', C[1] > C[0] + 0.2 && D[1] < C[1] - 0.2, `${to(C)}, öndeyken ${pc(D[1])}`);
    check('RONIN açık kontrada hemen derine oynar', E[1] > E[0] + 0.2 && M[1] > M[0] + 0.05, `ŞİMŞEK → RONIN, ZOR ${to(E)}, ORTA ${to(M)}`); check('SIMBA ceza sahasının önünden vurur', H[1] > H[0] + 0.08, `ŞİMŞEK → SIMBA ${to(H)}`);
    const pack = (s: State) => { const a = many((e, w, n) => hunt(s, e, w, n)).flatMap((x) => (x ? [x] : [])), m = (k: 'near' | 'line' | 'open') => a.reduce((x, q) => x + q[k], 0) / a.length; return { near: m('near'), line: m('line'), open: m('open') }; }, P = { olağan: pack({}), FALKEN: pack({ style: 3 }), geride: pack({ lead: -1 }), önde: pack({ lead: 1 }), 'ORTA olağan': pack({ level: 0.76 }), 'ORTA FALKEN': pack({ level: 0.76, style: 3 }), 'KOLAY olağan': pack({ level: 0.45 }), 'KOLAY FALKEN geride': pack({ level: 0.45, style: 3, lead: -1 }) }; for (const [k, v] of Object.entries(P)) console.log(`  top kaybından sonra, ${k.padEnd(20)} 12 m içinde ${v.near.toFixed(2)} kişi, son çizgi ${v.line.toFixed(1)} m geride, yakındaki boş rakip ${v.open.toFixed(2)}`);
    check('FALKEN topu kaybedince birlikte basar', P.FALKEN.near > P.olağan.near + 0.8 && P.FALKEN.line < P.olağan.line - 3 && P['ORTA FALKEN'].line < P['ORTA olağan'].line - 2); check('geride kalan önde basar, öndeki yerinde kalır', P.geride.near > P.olağan.near + 0.4 && P.geride.line < P.olağan.line - 2 && P.önde.line > P.olağan.line - 0.5); check('KOLAY: ikisi bir arada bile kimsenin üstüne gelmez', Math.abs(P['KOLAY FALKEN geride'].near - P['KOLAY olağan'].near) < 0.15 && Math.abs(P['KOLAY FALKEN geride'].line - P['KOLAY olağan'].line) < 0.8);
  }

  // ------------------------------------------------------------------ jobs of 3, 4 and 5
  const jobs: Job[] = [], G = Math.ceil(N / 2), WINDOWS: [number, boolean][] = [[0, false], [-1, true], [0, true], [1, true]];
  for (const level of [0, 0.76]) CLUBS.forEach((_, club) => { for (let i = 0; i < 3; i++) jobs.push({ level, club, seed: 5000 + i * 100, games: G }); });
  for (const [lead, on] of WINDOWS) { for (let i = 0; i < 4; i++) jobs.push({ level: 0, club: 0, seed: 8000 + i * 100, games: 2 * N, lead, late: on }); for (const [, level] of LEVELS) for (const club of [1, 2, 3, 4]) jobs.push({ level, club, seed: 9000 + club * 100, games: N, lead, late: on }); }
  const res = await pool(jobs), of = (f: (j: Job, t: Side) => boolean) => { const T: Total = { sums: {}, games: 0 }; res.forEach((r, i) => { for (const t of [0, 1] as const) if (f(jobs[i], t)) { merge(T.sums, r.sums[t]); T.games += r.games; } }); return T; };

  const clubs = (level: number) => CLUBS.map((_, c) => of((j, t) => t === 1 && j.lead === undefined && j.level === level && j.club === c)), cpu = clubs(0), hand = clubs(0.76); table(`3. Kulüpler, cpu-cpu (${3 * G}'er maç)`, CLUBS, cpu); table(`   ORTA'da klavyedeki birine karşı (${3 * G}'er)`, CLUBS, hand);
  /** the control, behind, level, ahead: seen from the computer's side, and in a match without people from both */
  const window = (level: number, side?: Side) => WINDOWS.map(([lead, on]) => of((j, t) => (level ? t === 1 : side === undefined || t === side) && j.level === level && j.late === on && j.lead === (t ? lead : 0 - lead))), heads = ['25-45', 'geride', 'berabere', 'önde'];
  const end = window(0), sides = ([0, 1] as const).map((t) => window(0, t)); table(`4. 70. dakikadan sonra, cpu-cpu (${end[0].games}'er)`, heads, end); const by = LEVELS.map(([name, level]) => { const w = window(level); table(`5. Aynısı ${name}, klavyedeki birine karşı (${w[0].games}'er)`, heads, w); return w; });

  // ------------------------------------------------------------------ the limits: as wide as the luck of so few matches, not as narrow as today's numbers
  console.log('\n6. Sınırlar'); const f2 = (x: number) => x.toFixed(2), rest = (T: Total[], c: number, k: string) => T.reduce((x, q, i) => x + (i === c ? 0 : val(q, k)), 0) / (T.length - 1), own = (c: number, k: string) => [cpu, hand].map((T) => [val(T[c], k), rest(T, c, k)]), pair = (a: number[][]) => a.map(([x, y]) => `${f2(x)} / ötekiler ${f2(y)}`).join(', ORTA ');
  { const a = own(1, 'teke tekte üstüne gider'), b = own(1, 'adam geçti/maç'); check('TORMENTA yalnız kalan adamın üstüne gider ve onu geçer', a.every(([x, y]) => x > y + 0.1) && b.every(([x, y]) => x > 1.5 * y), `${pair(a)}; geçti ${pair(b)}`); }
  { const a = own(2, 'derin top/maç'), b = own(2, 'geride: en öndeki adam, topun önünde'); check('RONIN hemen derine oynar, biri önde bekler', a.every(([x, y]) => x > 1.4 * y) && b.every(([x, y]) => x > y + 1), `${pair(a)}; öndeki ${pair(b)}`); }
  { const a = own(3, 'önde: son çizgi, topa uzaklık'), b = own(3, 'hücumda evde kalan üç, topa uzaklık'); check('FALKEN birlikte öne çıkar', a.every(([x, y]) => x < y - 0.5) && b.every(([x, y]) => x < y - 0.5), `${pair(a)}; evdekiler ${pair(b)}`); }
  { const a = own(4, 'şut mesafesi'), b = own(4, 'uzaktan şut payı'); check('SIMBA uzaktan vurur', a.every(([x, y]) => x > y + 1.5) && b.every(([x, y]) => x > y + 0.08), `${pair(a)}; payı ${pair(b)}`); }
  check('hiçbiri duvar değil, hepsi gol atar', cpu.every((T) => val(T, 'gol/maç') > 0.8 && val(T, 'gol/maç') < 5 && val(T, 'yenen/maç') > 0.4) && hand.every((T) => val(T, 'yenen şut/maç') > 1.8), `cpu-cpu ${cpu.map((T) => `${val(T, 'gol/maç').toFixed(1)}-${val(T, 'yenen/maç').toFixed(1)}`).join(' ')}, ORTA ${hand.map((T) => `${val(T, 'gol/maç').toFixed(1)}-${val(T, 'yenen/maç').toFixed(1)}`).join(' ')}`);
  const [was, down, level, up] = end, four = (k: string) => end.map((T) => f2(val(T, k))).join(' / '), HOME = 'hücumda evde kalan üç, topa uzaklık', LAST = 'önde: son çizgi, topa uzaklık';
  check('gerideyken takım öne çıkar', val(down, HOME) < val(was, HOME) - 2 && val(down, LAST) < val(was, LAST) - 0.6, `evdekiler ${four(HOME)}, son çizgi ${four(LAST)}`); check('ve acele eder: erken orta, derin top', val(down, 'erken orta/maç') > val(was, 'erken orta/maç') + 0.08 && val(down, 'derin top/maç') > 1.12 * val(was, 'derin top/maç'), `${four('erken orta/maç')}, ${four('derin top/maç')}`);
  check('öndeyken evde kalan geride durur, umutsuz uzak şut azalır', val(up, HOME) > val(was, HOME) + 0.4 && val(up, 'uzaktan şut/maç') <= val(was, 'uzaktan şut/maç') + 0.02, `uzaktan ${four('uzaktan şut/maç')}`); check('ama oynar: pas, şut ve kontra bitmez', val(up, 'pas/dk') > 0.85 * val(was, 'pas/dk') && val(up, 'şut/maç') > 0.6 * val(was, 'şut/maç') && val(up, 'kontradan şut/maç') / val(up, 'şut/maç') > 0.75 * val(was, 'kontradan şut/maç') / val(was, 'şut/maç'), `pas ${four('pas/dk')}, şut ${four('şut/maç')}, kontradan ${four('kontradan şut/maç')}`);
  const idle = ['köşede sn/maç', '4 sn üstü tek adamda, sn/maç'], late3 = [...end.slice(1), ...by.flatMap((w) => w.slice(1))]; check('kimse köşede saklanmaz, topu ayağında bekletmez', late3.every((T) => idle.every((k) => val(T, k) < 0.25)), idle.map((k) => f2(Math.max(...late3.map((T) => val(T, k))))).join(' ve ') + ' sn en çok'); check('beraberlikte pas kilidi yok', val(level, 'pas/dk') > 0.88 * val(was, 'pas/dk') && val(level, 'şut/maç') > 0.75 * val(was, 'şut/maç') && val(level, 'geri pas payı') < val(was, 'geri pas payı') + 0.04, `geri pas ${four('geri pas payı')}`);
  check('gerideyken alınan riskin bedeli var, geride olmak avantaj değil', val(down, 'yenen/maç') > 0.55 * val(was, 'yenen/maç') && val(down, 'gol/maç') < 1.7 * val(was, 'gol/maç'), `attığı ${four('gol/maç')}, yediği ${four('yenen/maç')}`); check('iki takım aynı', [HOME, LAST].every((k) => sides[0].every((T, i) => Math.abs(val(T, k) - val(sides[1][i], k)) < 1.3)), [HOME, LAST].map((k) => sides.map((w) => w.map((T) => val(T, k).toFixed(1)).join(' ')).join(' | ')).join(', ')); check('faul patlamaz', end.every((T) => val(T, 'faul/maç') < 0.35), four('faul/maç'));
  const [K, O, Z] = by, calm = 'rakibin rahatı, sn', two = 'önde: iki kişi 4 m içinde'; check('KOLAY: bilgisayar gerideyken de kullanıcı aynı rahatlıkta', val(K[1], calm) > val(K[0], calm) - 0.06 && val(K[1], two) < val(K[0], two) + 0.03 && val(K[1], 'yenen şut/maç') > 0.6 * val(K[0], 'yenen şut/maç') && val(K[1], 'gol/maç') < 0.3, `rahat ${K.map((T) => f2(val(T, calm))).join(' / ')} sn, ikişer ${K.map((T) => f2(val(T, two))).join(' / ')}, bizim şut ${K.map((T) => f2(val(T, 'yenen şut/maç'))).join(' / ')}`); check('ORTA ve ZOR: son dakikada da topu alana vakit kalır', [O, Z].every((w) => w.slice(1).every((T) => val(T, calm) > val(w[0], calm) - 0.07)), [O, Z].map((w) => w.map((T) => f2(val(T, calm))).join(' / ')).join(', ZOR '));

  console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); console.log(`\n${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
}
