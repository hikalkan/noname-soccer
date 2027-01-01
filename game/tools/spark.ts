// node tools/spark.ts [matches per row] - what fills the FIRTINA meter, now and with the old rule (every pass was worth something, and more of it the longer they passed it about)
// 1. scenes, one move at a time: the good ones are worth about the same, whichever way, and passing it about at the back is worth nothing, however long it goes on
// 2. whole matches: a beginner, a good player, somebody who only passes it about at the back, two computers. How often a meter is full, for whom, and out of what
// Both games are the same code but for the lines in RULES. The same numbers every time; the exit code is 1 when a limit is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const N = +(process.argv[2] ?? 8), DT = 1 / 60, hyp = Math.hypot, W: any = globalThis; let bad = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const pct = (x: number, w = 6) => `%${(100 * x).toFixed(0)}`.padStart(w), num = (x: number, w = 7, n = 2) => x.toFixed(n).padStart(w);

// ------------------------------------------------------------------ the old rule: [as it is, as it was]. Whoever rewrites one of these lines hears of it here
const RULES: readonly (readonly [string, string])[] = [
  ['this.spark.came(p);', 'const d = this.dir[p.team], past = this.ps.filter((q) => q.team !== p.team && q.idx && !q.off && (q.x - f.x) * d > 1 && (p.x - q.x) * d > 1).length; this.addMeter(p.team, 0.035 + Math.min(n, 6) * 0.012 + Math.min(past, 4) * 0.02);'],
  ['if (force) p.juke = 0.35;', 'if (force) { this.addMeter(p.team, 0.09); p.juke = 0.35; }'], ['this.spark.hear(e);', ''], ['this.spark.step();', ''],
];
const OLD = '?before'; registerHooks({
  resolve: (s, c, next) => { const r = next(s, c); return c.parentURL?.endsWith(OLD) && r.url.includes('/src/game/') ? { ...r, url: r.url + OLD } : r; },
  load: (url, c, next) => { const r = next(url, c); if (!url.endsWith('/sim.ts' + OLD)) return r; let source = String(r.source); for (const [now, was] of RULES) { const parts = source.split(now); if (parts.length !== 2) throw Error(`sim.ts: kural bulunamadı: ${now}`); source = parts.join(was); } return { ...r, source }; },
});
type Game = typeof Sim;
const GAMES: readonly [Game, Game] = [((await import('../src/game/sim.ts' + OLD)) as { Sim: Game }).Sim, Sim];

const press = (I: Input, key: BtnName | '') => { for (const k of BTNS) { const q = I[k], on = k === key; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on && q.down ? q.t + DT : 0; q.down = on; } };

// ------------------------------------------------------------------ 1. scenes
/** An attack to the right, a person on our side. Rivals stand where they are put and only watch; so do our men, unless they `run` */
class Scene {
  S: Sim; I = newInput(); /** m/s along the pitch */ run = new Map<Pl, number>(); private spots = new Map<Pl, [number, number]>();
  constructor(Game: Game) {
    const S = (this.S = new Game({ half: 6000, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8])); S.rng.gauss = () => 0; S.rng.chance = () => true; S.dir = [1, -1]; S.set = null; S.setPhase('play');
    for (const p of S.ps) { S.resetTo(p); p.off = !!p.idx; } for (const t of [0, 1]) this.put(S.gk(t), -S.dir[t] * (F.HX - 1), 0); this.man(1, -45, 28); this.foe(1, 45, 28);      // nobody is offside by chance
  }
  put(p: Pl, x: number, z: number) { this.spots.set(p, [x, z]); return Object.assign(p, { x, z, vx: 0, vz: 0, off: false, face: p.team ? -Math.PI / 2 : Math.PI / 2 }); }
  man(idx: number, x: number, z: number) { return this.put(this.S.ps[idx], x, z); }
  /** nobody holds him any more */ free(p: Pl) { this.spots.delete(p); }
  foe(idx: number, x: number, z: number) { return this.put(this.S.ps[11 + idx], x, z); }
  has(p: Pl) { const { S } = this; S.putBall(p.x + (p.team ? -0.4 : 0.4), p.z); S.ball.lastTeam = p.team; S.gain(p); if (!p.team) S.ctrl = p; }
  /** `carry` = the one who is played runs with the ball. Whoever has it or gets it moves by himself, everybody else is held */
  step(carry = false) {
    const { S, I } = this; I.mx = +carry; I.sprint = carry; press(I, ''); for (const [p, at] of this.spots) {
      p.think = 9; if (!p.idx || p.state === 'kick' || p === S.ball.owner || p === S.ball.target) { at[0] = p.x; at[1] = p.z; continue; }
      const v = this.run.get(p) ?? 0; at[0] += v * DT; p.x = at[0]; p.z = at[1]; p.vx = v; p.vz = 0; if (p.team) p.cool = 1;
    } S.step(DT, I); S.events.length = 0;
  }
  until(done: () => boolean, carry = false) { for (let i = 0; i < 300; i++) { if (done()) return; this.step(carry); } const b = this.S.ball; throw Error(`sahne kurulamadı: ${this.S.phase}, top ${b.x.toFixed(1)} ${b.z.toFixed(1)}, sahip ${b.owner?.id}, hedef ${b.target?.id}`); }
  /** from one to the other, as soon as he has it. `wait` = he looks up first, s */
  pass(from: Pl, to: Pl, wait = 0, kind: 'pass' | 'lob' = 'pass') { const { S } = this; this.until(() => S.ball.owner === from && from.state === 'move' && from.ownT >= wait); S.ctrl = from; S.startKick(from, kind, 0.3, 0, 0, to); this.until(() => S.ball.last === from && !S.ball.owner && S.sinceKick < 0.1); this.until(() => S.ball.owner === to); }
  get fill() { return this.S.meter[0]; }
}
/** what is in the meter after it, with the old rule and with the new one */
const play = (move: (s: Scene) => void) => GAMES.map((G) => { const s = new Scene(G); move(s); return s.fill; });

const GOOD: [string, (s: Scene) => void][] = [
  ['ver-kaçla iki adamı geçme', (s) => { const a = s.man(9, 0, 0), b = s.man(10, 4, 9); s.foe(3, 5, -2); s.foe(4, 5.5, 4.5); s.has(a); s.run.set(a, 8); s.pass(a, b); s.pass(b, a, 0.15); }],
  ['tek dokunuşla çapraz', (s) => { const a = s.man(6, 8, -22), b = s.man(8, 10, -13), c = s.man(7, 13, 17); s.foe(3, 17, -12); s.foe(6, 15, -18); s.foe(8, 16, -7); s.has(a); s.pass(a, b, 1); s.pass(b, c, 0, 'lob'); }],
  ['adam eksiltip asist', (s) => { const a = s.man(7, 14, 14), c = s.man(9, 34, 2), q = s.foe(2, 19, 15.2); s.foe(3, 27, 3); s.has(a); s.until(() => a.x > q.x + 2.5, true); s.pass(a, c); s.S.ctrl = c; s.S.startKick(c, 'shot', 0.6, 1, 0.5, null); s.until(() => !!s.S.ball.shot); }],
  ['pası kesip hızlı çıkma', (s) => { const q = s.foe(8, -4, 0), to = s.foe(9, -22, 0), a = s.man(6, -14, 9), c = s.man(10, 14, 6); s.foe(6, 2, -6); s.foe(7, 6, 9); s.has(q); s.S.startKick(q, 'pass', 0.3, 0, 0, to); s.until(() => s.S.ball.last === q && !s.S.ball.owner && s.S.sinceKick < 0.1); s.man(6, -14, 0); s.free(a); s.until(() => s.S.ball.owner === a); s.pass(a, c); }],
];
const EMPTY: [string, (s: Scene) => void][] = [
  ['kendi sahasında 24 yan pas', (s) => { const a = s.man(3, -30, -8), b = s.man(4, -30, 8); s.foe(9, -18, 0); s.has(a); for (let i = 0; i < 12; i++) { s.pass(a, b); s.pass(b, a); } }],
  ['kaleciyle 16 pas', (s) => { const a = s.man(3, -32, 6); s.foe(9, -20, 0); s.has(a); const g = s.S.gk(0); for (let i = 0; i < 8; i++) { s.pass(a, g); s.pass(g, a); } }],
];
/** forwards past two men and back again, time after time: only the first one counts */
const AGAIN = (n: number) => (s: Scene) => { const a = s.man(4, -30, 0), b = s.man(6, -14, 5); s.foe(9, -22, -6); s.foe(10, -20, 9); s.has(a); for (let i = 0; i < n; i++) { s.pass(a, b, 0.6); s.pass(b, a, 0.6); } };

/** the same once more after a rival has had the ball: another attack, so both men count again, and nothing of the first one makes it worth more */
const ANEW = (s: Scene) => { AGAIN(1)(s); s.has(s.foe(8, 20, 0)); for (let i = 0; i < 30; i++) s.step(); s.S.ball.owner = null; s.has(s.man(4, -30, 0)); s.pass(s.S.ps[4], s.man(6, -14, 5), 0.6); };
/** the whistle right after it */
const WHISTLE = (s: Scene) => { AGAIN(1)(s); s.S.dead('throwin', 1, 0, F.HZ); for (let i = 0; i < 20; i++) s.step(); };

console.log('1. SAHNELER  bir aksiyondan sonra barda ne var, eski → yeni'); const show = (name: string, [was, now]: number[]) => console.log(`  ${name.padEnd(30)}${pct(was)} → ${pct(now)}`);
const good = GOOD.map(([name, move]) => { const r = play(move); show(name, r); return r[1]; }), empty = EMPTY.map(([name, move]) => { const r = play(move); show(name, r); return r[1]; }), once = play(AGAIN(1)), often = play(AGAIN(12)); show('iki adamın arkasına ve geri', once); show('aynısı 12 kez', often);
check('her iyi yol barda görülür', Math.min(...good) > 0.06, good.map((v) => pct(v, 0)).join(' ')); check('hiçbiri ötekinden iki kat değerli değil', Math.max(...good) < 2 * Math.min(...good), `${(Math.max(...good) / Math.min(...good)).toFixed(2)} kat`);
check('geride çevirmek boş', Math.max(...empty) === 0, empty.map((v) => pct(v, 0)).join(' ')); check('aynı adamları yeniden geçmek boş', often[1] === once[1], `${pct(once[1], 0)}, 12 kez ${pct(often[1], 0)}`);
const [, anew] = play(ANEW), [, whistle] = play(WHISTLE); check('top rakibe geçince yeni atak, seri taşınmaz, bar kalır', Math.abs(anew - 2 * once[1]) < 1e-9, `${pct(once[1], 0)} → ${pct(anew, 0)}`); check('düdükte bar kalır', whistle === once[1], pct(whistle, 0));

// ------------------------------------------------------------------ 2. matches
type Hands = (S: Sim, I: Input) => void;
/** eight directions, looks up four times a second, passes when somebody is on him (tools/beginner.ts) */
function beginner(): Hands {
  let key: BtnName | '' = '', left = 0, next = 0, n = 0, tick = -1; return (S, I) => {
    tick++; const p = S.ctrl, b = S.ball, own = b.owner === p, set = S.set?.taker === p && S.set.ready; if (tick % 15 === 0) {
      const near = S.space(p.x, p.z, 1), dx = own || set ? S.dir[0] : b.x - p.x, dz = own || set ? (Math.abs(p.z) > 9 ? -p.z : 0) : b.z - p.z, x = Math.abs(dx) > 0.55 ? Math.sign(dx) : 0, z = Math.abs(dz) > 0.55 ? Math.sign(dz) : 0, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = true;
      if (!key && tick >= next) { if (own || set) { if (hyp(S.goalX(0) - p.x, p.z) < 22) { key = 'shoot'; left = [16, 24, 31, 38][n++ % 4]; } else if (set || !p.idx || near < 2.4) { key = 'pass'; left = 7; } } else if (b.owner?.team && hyp(dx, dz) < 4.5) { key = 'tackle'; left = 28; } if (key) next = tick + left + 25; }
    } press(I, key); if (--left <= 0) key = '';
  };
}
/** Keeps it at the back: to whoever is free and not in front of him, again and again. Without the ball he plays like the beginner */
function keeper(seed: number): Hands {
  const chase = beginner(), R = new Rng(seed); let left = 0, to: Pl | null = null; return (S, I) => {
    const p = S.ctrl, d = S.dir[0]; if (S.ball.owner !== p || !p.idx) { to = null; chase(S, I); return; }
    if (!to && p.ownT > 0.3) { to = S.mates(0).filter((q) => q !== p && q.idx && (q.x - p.x) * d < 1.5 && hyp(q.x - p.x, q.z - p.z) < 24 && S.lane(p.x, p.z, q.x, q.z, 1) > 0.6).sort((q, o) => S.space(o.x, o.z, 1) - S.space(q.x, q.z, 1))[R.int(0, 1)] ?? null; left = 7; }
    const x = to ? to.x - p.x : -d, z = to ? to.z - p.z : 0, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = false; press(I, to && left > 1 ? 'pass' : ''); if (to && --left < -20) to = null;
  };
}
/** tools/bot.js: runs at men, tricks, shoots in the green */
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
function skilled(S: Sim, seed: number): Hands { W.window = W; const dice = new Rng(seed), game: any = (W.__game = { S, ctl: {} }); Math.random = () => dice.next(); (0, eval)(BOT); return (_, I) => { game.ctl.bot(I); for (const k of BTNS) if (I[k].t === 0 && I[k].down) I[k].pressed = true; }; }

const SOURCES = ['oyun', 'çalım', 'kapma', 'kurtarış', 'yenen gol'] as const, source = (v: number) => (v === 0.16 || v === 0.17 || v === 0.12 ? 1 : v === 0.09 ? 2 : v === 0.08 || v === 0.06 ? 3 : v === 0.3 ? 4 : 0);
interface Sum { /** by side: full meters, storm shots, goals, and what has gone into the meter from where */ full: number[]; hot: number[]; goals: number[]; from: number[][]; /** the share of the time with a full one */ on: number[]; steps: number }
type Who = 'acemi' | 'usta' | 'çeviren' | 'bilgisayar';
function season(Game: Game, who: Who, difficulty: number, n: number): Sum {
  const T: Sum = { full: [0, 0], hot: [0, 0], goals: [0, 0], from: [0, 1].map(() => SOURCES.map(() => 0)), on: [0, 0], steps: 0 }; for (let m = 0; m < n; m++) {
    const S = new Game({ half: 110, difficulty, seed: 4200 + m, human: who !== 'bilgisayar', style: STYLES[1 + (m % 4)], draw: true }, [0.8, 0.8]), I = newInput(), hands = who === 'acemi' ? beginner() : who === 'çeviren' ? keeper(m) : who === 'usta' ? skilled(S, m) : null;
    const add = S.addMeter.bind(S), earn = S.spark['earn'].bind(S.spark); let of = -1; S.spark['earn'] = (men, quick) => { of = men === 1 && !quick && !S.spark['gone'] ? 2 : 0; earn(men, quick); of = -1; }; S.addMeter = (t, v) => { T.from[t][of < 0 ? source(v) : of] += v; add(t, v); }; S.setPhase('kickoff');
    for (let i = 0; i < 60 * 700 && S.phase !== 'full'; i++) {
      hands?.(S, I); S.step(DT, I); if (who === 'usta') for (const k of BTNS) I[k].pressed = I[k].released = false; T.steps++; for (const t of [0, 1]) if (S.meter[t] >= 1) T.on[t]++;
      for (const e of S.events) if (e.e === 'ready') T.full[e.team]++; else if (e.e === 'kick' && e.hot) T.hot[e.p.team]++; S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    } for (const t of [0, 1]) T.goals[t] += S.score[t];
  }
  for (const L of [T.full, T.hot, T.goals, ...T.from]) L.forEach((v, i) => { L[i] = v / n; }); T.on = T.on.map((v) => v / T.steps); return T;
}
console.log(`\n2. MAÇLAR  satır başına ${N}, maç başına ortalama, eski → yeni (biz | rakip)\n  ${''.padEnd(18)}${'dolu bar'.padStart(26)}${'fırtına şutu'.padStart(34)}${'gol'.padStart(30)}      biz: ${SOURCES.join(', ')}`);
const duo = (a: number, b: number) => `${num(a, 6)} →${num(b, 6)}`, rows = {} as Record<string, [Sum, Sum]>, t0 = performance.now();
for (const [who, level] of [['acemi', 0.45], ['acemi', 0.76], ['usta', 0.45], ['usta', 0.76], ['usta', 0.95], ['çeviren', 0.45], ['çeviren', 0.76], ['bilgisayar', 0.76]] as const) {
  const [a, b] = GAMES.map((G) => season(G, who, level, N)), name = `${who} ${level === 0.45 ? 'KOLAY' : level === 0.95 ? 'ZOR' : 'ORTA'}`; rows[name] = [a, b]; const both = (k: 'full' | 'hot' | 'goals') => `${duo(a[k][0], b[k][0])} |${duo(a[k][1], b[k][1])}`;
  console.log(`  ${name.padEnd(18)} ${both('full')}  ${both('hot')}  ${both('goals')}      ${a.from[0].map((v, i) => `${v.toFixed(2)}→${b.from[0][i].toFixed(2)}`).join('  ')}`);
}
console.log(`  ${((performance.now() - t0) / 1000).toFixed(0)} s`);
const all = (f: (s: Sum) => number, names = Object.keys(rows).filter((k) => !k.startsWith('çeviren'))) => [0, 1].map((k) => names.reduce((s, n) => s + f(rows[n][k]), 0) / names.length), both = (s: Sum) => s.full[0] + s.full[1];
const [was, now] = all(both), easy = all((s) => s.full[0], ['acemi KOLAY']), rival = all((s) => s.full[1], ['acemi KOLAY']), back = all((s) => s.from[0][0], ['çeviren KOLAY', 'çeviren ORTA']);
check('normal akışta bar seyrelmez', now >= was * 0.95, `maç başına ${was.toFixed(2)} → ${now.toFixed(2)}`); check('ve bollaşmaz', now <= was * 1.4, `${(now / was).toFixed(2)} kat`); check('KOLAY: yeni oyuncunun barı seyrelmez', easy[1] >= easy[0] * 0.95, easy.map((v) => v.toFixed(2)).join(' → ')); check('KOLAY: rakibin barı ondan çok artmaz', rival[1] - rival[0] <= Math.max(0.25, easy[1] - easy[0]), rival.map((v) => v.toFixed(2)).join(' → '));
check('geride çeviren artık pasla doldurmaz', back[1] < back[0] * 0.5, `pastan gelen ${back.map((v) => v.toFixed(2)).join(' → ')}`);
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
