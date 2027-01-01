// node tools/fastbreak.ts [matches per club and seed] [--lab] - the ball has just been won and the others are out of their places: does the computer make something of it?
// 1. laboratory: one picture at a time, at both ends and on both wings, with other luck each time. Breaks that are on, one that is shut, one against a side that stands in its places, and the same on KOLAY
// 2. whole matches, the person of tools/runs.ts on every level and the computer against itself: how far a break gets, what the strike at its end is worth, how many are thrown away
// Everything is played twice from the same seed: in the football of today, and in the same football with surge() = 0, where nobody sees a break. So whatever else the game learns is on both sides of every "→".
// --lab = only the laboratory and its limits. Nothing is forced, the match is looked at from outside. Every limit is checked; the exit code is 1 when one of them is broken.
import { registerHooks } from 'node:module';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { look, xg } from '../src/game/chance.ts';
import { F } from '../src/game/field.ts';
import type { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, CPU = 1, NAMES = ['ŞİMŞEK', 'TORMENTA', 'RONIN', 'FALKEN', 'SIMBA'];
/** metres from the middle where their last third begins, seconds a break lasts at most, and seconds after which the ground it has made is measured */
const THIRD = 17, LASTS = 9, SOON = 4;
type Sums = Record<string, [number, number]>;
/** a match as tools/runs.ts plays it: fan = its person against the computer, shape = the computer against itself, the second side in the style of the rival */
interface Job { kind: 'fan' | 'shape'; level: number; rival: number; seed: number; games: number; forms: [string, string] }
interface Out { score: [number, number]; shots: [number, number]; games: number; ms: number; steps: number }
/** what a worker is there for: calm = the football without breaks, lab = pictures instead of matches */
interface Part { calm: boolean; lab: boolean }
const merge = (a: Sums, b: Sums) => { for (const k in b) { const o = (a[k] ??= [0, 0]); o[0] += b[k][0]; o[1] += b[k][1]; } };
const inBox = (u: number, z: number) => u > F.HX - F.BOXX && Math.abs(z) < F.BOXZ;

// ------------------------------------------------------------------ the same football without it
/** under this name everything in src/game is loaded a second time, and in choices.ts surge() says 0. Not another line differs. Whoever rewrites the beginning of that line hears of it here */
const CALM = '?surge=0', LINE = 'export const surge = ';
registerHooks({
  resolve: (name, from, next) => { const r = next(name, from); return from.parentURL?.endsWith(CALM) && r.url.includes('/src/game/') ? { ...r, url: r.url + CALM } : r; },
  load: (url, from, next) => {
    const r = next(url, from); if (!url.endsWith(`/choices.ts${CALM}`)) return r;
    const parts = String(r.source).split(LINE); if (parts.length !== 2) throw Error(`choices.ts: kontra kararı bulunamadı: ${LINE}`); return { ...r, source: parts.join(`${LINE}() => 0; const _surge = `) };
  },
});
const football = async (calm: boolean) => ((await import(`../src/game/sim.ts${calm ? CALM : ''}`)) as { Sim: typeof Sim }).Sim;

// ------------------------------------------------------------------ one picture
/** up the pitch from the middle, across it (+ = the wing with the ball), pace up the pitch and across */
type Spot = [number, number, number?, number?];
/** he has the ball, his mates (the first two are the strikers), the others. `held` = they have had it for so many seconds */
interface Picture { man: Spot; mates: Spot[]; foes: Spot[]; held?: number }
/** what he does with it first and what becomes of it within LASTS seconds. `kind` = '' when he has kept it for three seconds, `to` = which of the mates */
interface Deed { kind: string; to: number; third: number; box: boolean; shot: boolean; worth: number; lost: boolean }
/** level: 0 = the computer against itself, otherwise against somebody who does nothing */
function show(Game: typeof Sim, P: Picture, style: number, level: number, end: 1 | -1, wing: 1 | -1, seed: number): Deed {
  const s = new Game({ half: 6000, difficulty: level || 0.76, seed, human: level > 0, style: STYLES[style] }, [0.8, 0.8]), I = newInput(), T = s.ps.slice(11), O = s.ps.slice(0, 11), jit = () => s.rng.range(-0.6, 0.6); s.dir = [-end, end]; s.set = null; s.setPhase('play'); s.now = 20;
  for (const p of s.ps) { s.resetTo(p); p.off = true; p.x = -49 * s.dir[p.team]; }
  const ahead = (end * Math.PI) / 2, put = (p: Pl, [u, z, vu = 0, vz = 0]: Spot, face: number) => { Object.assign(p, { x: (u + jit()) * end, z: (z + jit()) * wing, vx: vu * end, vz: vz * wing, off: false }); p.face = Math.hypot(vu, vz) > 1 ? Math.atan2(p.vx, p.vz) : face; Object.assign(s.plan[p.id], { x: p.x + p.vx, z: p.z + p.vz, run: Math.hypot(vu, vz) > 5 }); p.think = s.rng.range(0, 0.3); };
  const same = end * wing > 0, men = (same ? [9, 10, 8, 7, 5] : [10, 9, 5, 6, 8]).map((i) => T[i]), p = T[same ? 6 : 7]; put(T[0], [-47, 0], ahead); put(O[0], [46, 0], -ahead); put(p, P.man, ahead); P.mates.forEach((q, i) => put(men[i], q, ahead)); P.foes.forEach((q, i) => put(O[same ? i + 1 : [4, 3, 2, 1, 8, 7, 6, 5, 10, 9][i]], q, -ahead));
  s.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); s.ball.lastTeam = CPU; s.gain(p); s.had = CPU; s.wonAt = s.now - (P.held ?? 0); s.ctrl = O[P.foes.length]; s.events.length = 0;
  const D: Deed = { kind: '', to: -1, third: LASTS, box: false, shot: false, worth: 0, lost: false }; for (let t = 0; t < LASTS; t += DT) {
    s.step(DT, I); const b = s.ball, u = b.x * end; for (const e of s.events.splice(0)) { if (e.e !== 'kick' || e.p.team !== CPU) continue; if (b.shot) { D.shot = true; D.worth = xg(look(s, e.p)); } if (e.p === p && !D.kind && t < 3) { D.kind = b.shot ? 'shot' : e.kind; D.to = b.target ? men.indexOf(b.target) : -1; } }
    if (b.owner?.team === CPU) { if (u > THIRD) D.third = Math.min(D.third, t); D.box ||= inBox(u, b.z); } if (b.owner?.team === 1 - CPU) D.lost = true; if (D.shot || D.lost || s.phase !== 'play') break;
  }
  return D;
}
const PICTURES: Record<string, Picture> = {
  // their line stands high, a runner is level with it, somebody comes at him, and there is always a safe ball back
  'yüksek çizgi': { man: [-14, 4, 4, 0], mates: [[7, 11, 5, 0], [4, -12, 4, 0], [-20, -7], [-23, 9]], foes: [[10, 3], [9, -8], [11, 19], [-6, 6, -4, 0], [-9, -6, -3, 0], [-22, 3]] },
  // the middle is empty: two of them run back, two of his own go along, somebody behind him calls for it
  'boş orta saha': { man: [-4, -2, 5, 0], mates: [[9, 13, 6, 0], [8, -14, 6, 0], [-13, 5], [-8, -13, 2, 0]], foes: [[21, 6, 3, 0], [22, -7, 3, 0], [-9, 3, 5, 0], [-12, -6, 5, 0], [-3, 12, 4, 0]] },
  // out on the wing on the way to the area, three against two, and the easy ball is the one back
  'kanatta üçe iki': { man: [20, 17, 5.5, -1], mates: [[23, 1, 6, 0], [21, -13, 6, 0], [9, 13, 3, 0], [6, 0, 3, 0]], foes: [[30, 11], [33, -2, 2, 0], [12, 19, 6, 0], [10, 4, 6, 0]] },
  // won just as well, but whoever is up there has his man in front of him
  'öndekiler tutulmuş': { man: [-14, 4, 4, 0], mates: [[7, 11], [4, -12], [-20, -7], [-23, 9]], foes: [[5.3, 9.8], [2.4, -10.7], [14, 0], [-6, 6, -4, 0], [-2, 1], [0, -5], [1, 5], [12, 15]] },
  // nothing of a break: they have had it for a while and everybody stands where he belongs
  'yerleşik savunma': { man: [-6, 4, 2, 0], mates: [[13, 8], [12, -10], [-11, -6], [-9, 15]], foes: [[15, 8], [15, -3], [16, -12], [15, 18], [5, 12], [4, 3], [5, -6], [6, -16], [1, 5]], held: 9 },
};
const SIDES = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const, LUCK = 25, HANDS: [string, number, number][] = [['ŞİMŞEK', 0, 0], ['RONIN', 2, 0], ['ORTA', 0, 0.76], ['ZOR', 0, 0.95], ['KOLAY', 0, 0.45]];
/** one picture for one of HANDS, answered with its deeds for each of SIDES */
interface Try { name: string; hand: number }
const deeds = (Game: typeof Sim, { name, hand }: Try) => SIDES.map(([end, wing], k) => Array.from({ length: LUCK }, (_, i) => show(Game, PICTURES[name], HANDS[hand][1], HANDS[hand][2], end, wing, 500 + i * 17 + k)));

if (!isMainThread) {
  const { calm, lab } = workerData as Part, Game = await football(calm);
  if (lab) parentPort!.on('message', (t: Try) => parentPort!.postMessage(deeds(Game, t)));
  else {
    let sums: Sums = {}; const add = (k: string, v: number | boolean) => { const o = (sums[k] ??= [0, 0]); o[0] += +v; o[1]++; };
    /** one break from the moment the ball is won: `u` = where, `on` = how far up the pitch it has come, `made` = metres after SOON seconds */
    interface Break { t: number; at: number; u: number; on: number; made: number | null; box: boolean; first: number | null }
    class Watch {
      had = -1; now: Break | null = null;
      /** they are short of men at the back: no more than five of them behind the ball, and enough of his own go along */
      short(s: Sim, o: Pl) {
        const d = s.dir[o.team], u = s.ball.x * d; let own = 1, foes = 0; for (const q of s.ps) { if (!q.idx || q.off || q === o) continue; const x = q.x * d - u; if (q.team !== o.team) foes += +(x > 1); else own += +(x > -7); } return u > -38 && u < 14 && foes <= 5 && own >= foes - 1;
      }
      end(how: 'şut' | 'kayıp' | '', worth = 0) {
        const B = this.now; if (!B) return; this.now = null; const k = `${B.t} `; add(k + 'son bölgeye giriş', B.on > THIRD); add(k + 'ceza sahasına giriş', B.box); add(k + 'şut', how === 'şut'); add(k + 'beklenen gol', worth); add(k + 'şuta dönmeden kayıp', how === 'kayıp'); add(k + 'son bölgeyi görmeden kayıp', how === 'kayıp' && B.on <= THIRD);
        if (B.made !== null) add(k + '4 sn’de kazanılan metre', B.made); if (B.first !== null) add(k + 'ilk pas yana ya da geri', B.first < 3);
      }
      look(s: Sim) {
        const b = s.ball, o = b.owner, T = s.now; if (s.phase !== 'play') { this.end(''); this.had = -1; return; } const B = this.now;
        if (B) {
          const d = s.dir[B.t], u = b.x * d, ours = (o?.team ?? b.lastTeam) === B.t; if (ours) { B.on = Math.max(B.on, u); B.box ||= !!o && inBox(u, b.z); } if (B.made === null && T - B.at >= SOON) B.made = u - B.u;
          for (const e of s.events) if (e.e === 'kick' && e.p.team === B.t && this.now) { if (b.shot) this.end('şut', xg(look(s, e.p))); else if (b.target && B.first === null) B.first = (b.target.tx - b.x) * d; }
          if (this.now && o && o.team !== B.t) this.end('kayıp'); if (this.now && T - B.at > LASTS) this.end('');
        }
        if (o && o.team !== this.had) { if (this.had >= 0 && o.idx && this.short(s, o)) { add(`${o.team} kontra/maç`, 1); this.now = { t: o.team, at: T, u: b.x * s.dir[o.team], on: -F.HX, made: null, box: false, first: null }; } this.had = o.team; }
      }
    }
    const eyes = new WeakMap<Sim, Watch>(), step = Game.prototype.step; Game.prototype.step = function (this: Sim, ...a: Parameters<typeof step>) { step.apply(this, a); let w = eyes.get(this); if (!w) eyes.set(this, (w = new Watch())); w.look(this); };
    await import(`./runs.ts${calm ? CALM : ''}`); parentPort!.on('message', () => { parentPort!.postMessage(sums); sums = {}; });      // its answer to the job goes out first, this one right behind it
  }
} else {
  const started = Date.now(), args = process.argv.slice(2), LAB = args.includes('--lab'), N = +(args.find((a) => a !== '--lab') ?? 8), broken: string[] = [], check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(what); console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(66)} ${value}`); }, pc = (x: number) => `%${Math.round(100 * x)}`, mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1);
  /** `R` = the answers to one job, a match has two of them: what tools/runs.ts has seen and what Watch has */
  const pool = async <R extends unknown[]>(jobs: object[], part: Part) => {
    const out = jobs.map((): unknown[] => []); let n = 0; await Promise.all(Array.from({ length: 6 }, () => new Promise<void>((done, fail) => {
      const w = new Worker(new URL(import.meta.url), { workerData: part }); let i = 0; const go = () => { if (n >= jobs.length) { void w.terminate(); done(); } else w.postMessage(jobs[(i = n++)]); };
      w.on('error', fail); w.on('message', (r) => { out[i].push(r); if (out[i].length === (part.lab ? 1 : 2)) go(); }); go();
    }))); return out as R[];
  };
  /** the same jobs from the same seeds, without breaks and as it is */
  const pair = async <R extends unknown[]>(jobs: object[], lab: boolean) => ({ was: await pool<R>(jobs, { calm: true, lab }), now: await pool<R>(jobs, { calm: false, lab }) });
  const both = (a: number, b: number) => `${a.toFixed(2)} → ${b.toFixed(2)}`;

  // ------------------------------------------------------------------ 1. the laboratory
  type Row = { fwd: number; back: number; third: number; box: number; shot: number; worth: number; lost: number }; const KEYS: [keyof Row, string][] = [['fwd', 'ilk top öndekine'], ['back', 'ilk top arkadakine'], ['third', 'son bölgeye, sn'], ['box', 'ceza sahası'], ['shot', 'şut'], ['worth', 'beklenen gol'], ['lost', 'kayıp']];
  const row = (D: Deed[]): Row => { const of = (f: (d: Deed) => number | boolean) => +mean(D.map((d) => +f(d))).toFixed(3); return { fwd: of((d) => d.to === 0 || d.to === 1), back: of((d) => d.to > 1), third: of((d) => d.third), box: of((d) => d.box), shot: of((d) => d.shot), worth: of((d) => d.worth), lost: of((d) => d.lost) }; };
  console.log(`1. Laboratuvar, ${4 * LUCK}'ar kez, kontrasız → bugünkü`); const TRIES: Try[] = Object.keys(PICTURES).flatMap((name) => HANDS.map((_, hand) => ({ name, hand }))), tried = await pair<[Deed[][]]>(TRIES, true), nth = (name: string, i: number) => TRIES.findIndex((t) => t.name === name && t.hand === i);
  const rows = (R: [Deed[][]][]): Record<string, Row[]> => Object.fromEntries(Object.keys(PICTURES).map((name) => [name, HANDS.map((_, i) => row(R[nth(name, i)][0].flat()))])), lab = rows(tried.now), labWas = rows(tried.was), at = (name: string, i: number, k: keyof Row) => lab[name][i][k], was = (name: string, i: number, k: keyof Row) => labWas[name][i][k];
  /** every single try the same, not only what comes out on average */
  const alike = (which: (t: Try) => boolean) => TRIES.every((t, i) => !which(t) || JSON.stringify(tried.was[i]) === JSON.stringify(tried.now[i]));
  for (const name in lab) { console.log(`  ${name.padEnd(22)}` + HANDS.map(([h]) => h.padStart(16)).join('')); for (const [k, what] of KEYS) console.log(`    ${what.padEnd(20)}` + HANDS.map((_, i) => both(was(name, i, k), at(name, i, k)).padStart(16)).join('')); }

  // ------------------------------------------------------------------ 2. matches
  const COUNTS = ['kontra/maç', 'ilk pas yana ya da geri', '4 sn’de kazanılan metre', 'son bölgeye giriş', 'ceza sahasına giriş', 'şut', 'beklenen gol', 'şuta dönmeden kayıp', 'son bölgeyi görmeden kayıp', 'şut/maç', 'gol/maç'], EASY = 0.45;
  const LEVELS: [Job['kind'], number, string, number][] = [['fan', EASY, 'KOLAY', 1], ['fan', 0.76, 'ORTA', 1], ['fan', 0.95, 'ZOR', 1], ['shape', 0.76, 'cpu-cpu', 5]], jobs: Job[] = LEVELS.flatMap(([kind, level, , more]) => NAMES.flatMap((_, rival) => Array.from({ length: more }, (_, i): Job => ({ kind, level, rival, seed: 31000 + rival * 1000 + i * 100, games: N, forms: ['4-4-2', '4-4-2'] }))));
  /** the side of the computer, against itself both of them. `t` = only this one */
  const total = (res: [Out, Sums][], which: (j: Job) => boolean, t = -1) => { const T: Sums = {}; let games = 0, goals = 0, shots = 0; res.forEach(([o, seen], i) => { const j = jobs[i]; if (!which(j)) return; for (const side of t >= 0 ? [t] : j.kind === 'fan' ? [CPU] : [0, 1]) { games += o.games; goals += o.score[side]; shots += o.shots[side]; for (const k in seen) if (k.startsWith(`${side} `)) merge(T, { [k.slice(2)]: seen[k] }); } }); return { of: (k: string) => +(k === 'gol/maç' ? goals / games : k === 'şut/maç' ? shots / games : !T[k] ? 0 : k.endsWith('/maç') ? T[k][0] / games : T[k][0] / T[k][1]).toFixed(3) }; };
  /** KOLAY, ORTA, ZOR, the computer against itself, and out of these the second side in the style of every club */
  const table = (res: [Out, Sums][]): Record<string, number[]> => { const cols = [...LEVELS.map(([kind, level]) => total(res, (j) => j.kind === kind && j.level === level)), ...NAMES.map((_, r) => total(res, (j) => j.kind === 'shape' && j.rival === r, CPU))]; return Object.fromEntries(COUNTS.map((k) => [k, cols.map((c) => c.of(k))])); };
  const played = LAB ? null : await pair<[Out, Sums]>(jobs, false), now = played ? table(played.now) : {}, before = played ? table(played.was) : {}, print = ([{ ms, ...o }, seen]: [Out, Sums]) => JSON.stringify([o, seen]);
  if (played) { console.log(`\n2. Maçlar: ${5 * N}'er, cpu-cpu ${25 * N}`.padEnd(29) + [...LEVELS.map(([, , n]) => n), ...NAMES].map((h) => h.padStart(15)).join('')); for (const k of COUNTS) console.log(`  ${k.padEnd(26)}` + now[k].map((v, i) => both(before[k][i], v).padStart(15)).join('')); }

  // ------------------------------------------------------------------ 3. what has to be true
  console.log('\n3. Sınırlar'); const say = (name: string, k: keyof Row, I = [0, 1, 2, 3]) => I.map((i) => both(was(name, i, k), at(name, i, k))).join(', '), sum = (name: string, k: keyof Row, f: typeof at) => mean([0, 1, 2, 3].map((i) => f(name, i, k)));
  const high = 'yüksek çizgi', empty = 'boş orta saha', wing = 'kanatta üçe iki', marked = 'öndekiler tutulmuş', set = 'yerleşik savunma', ends = tried.now[nth(high, 0)][0].map(row);
  check('çizgi öndeyken baskıda öndekini görür, topu geri vermez', [0, 1].every((i) => at(high, i, 'fwd') > was(high, i, 'fwd') + 0.08 && at(high, i, 'back') < was(high, i, 'back') - 0.08), say(high, 'fwd', [0, 1])); check('iki kalede ve iki kanatta da', Math.min(...ends.map((r) => r.fwd)) > was(high, 0, 'fwd'), ends.map((r) => pc(r.fwd)).join(' / '));
  check('boş orta sahadan gelen fırsat eskisi kadar değerli, kayıp artmaz', sum(empty, 'worth', at) > sum(empty, 'worth', was) - 0.02 && sum(empty, 'lost', at) < sum(empty, 'lost', was) + 0.02, `gol ${say(empty, 'worth')}`); check('kanatta geriye dönmez, fırsat korunur', [0, 1, 2, 3].every((i) => at(wing, i, 'back') <= 0.05) && sum(wing, 'worth', at) > sum(wing, 'worth', was) - 0.03, `gol ${say(wing, 'worth')}`);
  check('tutulmuş adama zorlamaz', [0, 1, 2, 3].every((i) => at(marked, i, 'fwd') <= was(marked, i, 'fwd') + 0.05), say(marked, 'fwd')); check('yerleşik savunmaya karşı hiçbir şey değişmez', alike((t) => t.name === set), say(set, 'fwd'));
  check('KOLAY hiç değişmez', alike((t) => HANDS[t.hand][0] === 'KOLAY') && (!played || jobs.every((j, i) => j.level !== EASY || print(played.was[i]) === print(played.now[i]))), played ? 'laboratuvar ve maçlar' : 'laboratuvar');
  if (played) {
    const m = (k: string, i = 3) => now[k][i], old = (k: string, i = 3) => before[k][i], tell = (k: string, I = [3]) => I.map((i) => both(old(k, i), m(k, i))).join(', '), rest = (k: string) => mean([4, 5, 7, 8].map((i) => m(k, i)));
    check('ilk pas daha seyrek yana ya da geri', m('ilk pas yana ya da geri') < old('ilk pas yana ya da geri') - 0.08, tell('ilk pas yana ya da geri')); check('kontra daha hızlı ilerler', m('4 sn’de kazanılan metre') > old('4 sn’de kazanılan metre') + 2, tell('4 sn’de kazanılan metre')); check('ve daha sık son bölgeye varır', m('son bölgeye giriş') > old('son bölgeye giriş') && m('son bölgeye giriş', 2) > old('son bölgeye giriş', 2), tell('son bölgeye giriş', [3, 2]));
    check('sonunda daha değerli bir vuruş var', m('beklenen gol') > old('beklenen gol') && m('beklenen gol', 2) > old('beklenen gol', 2), tell('beklenen gol', [3, 2])); check('sebepsiz kayıp artmaz', m('son bölgeyi görmeden kayıp') <= old('son bölgeyi görmeden kayıp') && m('şuta dönmeden kayıp') <= old('şuta dönmeden kayıp') + 0.02 && m('şuta dönmeden kayıp', 1) <= old('şuta dönmeden kayıp', 1) + 0.05, tell('son bölgeyi görmeden kayıp') + ', şutsuz ' + tell('şuta dönmeden kayıp', [3, 1]));
    check('şut yağmuru da gol makinesi de olmaz', Math.abs(m('şut/maç') / old('şut/maç') - 1) < 0.12 && [1, 2, 3].every((i) => m('gol/maç', i) < old('gol/maç', i) + 0.35), `şut ${tell('şut/maç')}, gol ${tell('gol/maç', [1, 2, 3])}`); check('RONIN kontrada ötekilerden hızlı', m('4 sn’de kazanılan metre', 6) > rest('4 sn’de kazanılan metre') + 3 && m('ilk pas yana ya da geri', 6) < rest('ilk pas yana ya da geri'), `${m('4 sn’de kazanılan metre', 6).toFixed(1)} m, ötekiler ${rest('4 sn’de kazanılan metre').toFixed(1)} m`);
  }
  { const Game = await football(false), twice = () => JSON.stringify(show(Game, PICTURES[high], 2, 0, 1, 1, 5)); check('aynı tohum aynı karar', twice() === twice(), 'iki kez'); }
  console.log(`\n${broken.length ? `${broken.length} SORUN: ${broken.join(', ')}` : 'hepsi sınırların içinde'}${LAB ? ', yalnız laboratuvar: maç sınırlarına bakılmadı' : ''}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken.length) process.exitCode = 1;
}
