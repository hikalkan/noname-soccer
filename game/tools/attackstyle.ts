// node --experimental-transform-types tools/attackstyle.ts [matches per way to play, level and pair of hands, 12] - what does a rival make of the ball against somebody at the keyboard, and does every way to play (styles.ts) look like itself?
// The ways belong to no club. Each of them is held for whole matches here, and in the last column they take turns as they do in the game.
// Every match is played twice from the same seed: in the football of today, and in the same football with venture() = null, where nobody has an idea. So whatever else the game learns is on both sides of every "→", and no number of an older version is kept here.
// KOLAY, two people and the computer against itself must not notice any of it: there both matches have to end the same, down to where everybody stands. The exit code is 1 when a limit is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Rng } from '../src/core/math.ts';
import type { Venture } from '../src/game/attackstyle.ts';
import { look, xg } from '../src/game/chance.ts';
import type { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, CPU = 1, THIRD = 17, FAR = 22, /** a shot so long after an idea still comes from it, seconds, as long as it is the same attack */ SOON = 7, /** what becomes of an idea; `oyun durur` = a foul, out of play, the whistle */ ENDS = ['şut', 'top kişiye', 'oyun durur', 'süre dolar'] as const, hyp = Math.hypot, /** STYLES in their order, and all of them in turn */ NAMES = ['düz', 'çalım', 'kontra', 'pres', 'kuşatma', 'sırayla'], TURNS = STYLES.length, HANDS = ['pas', 'kos'] as const;
type Hands = (typeof HANDS)[number]; type Sums = Record<string, [number, number]>;
/** who = a person against the computer, two people, or the computer against itself; way = place in NAMES */
interface Job { who: 'human' | 'two' | 'cpu'; hands: Hands; level: number; way: number; seed: number }
/** `end` = how it has ended: score, statistics, luck, clock, and where everybody and the ball are */
interface Out { sums: Sums; stray: number; score: [number, number]; end: string }
/** one job, played in both of them */
interface Pair { off: Out; on: Out }

// ------------------------------------------------------------------ the same football without it
/** Under this name everything in src/game is loaded a second time, and in attackstyle.ts venture() says null. Not another line differs. In the football of today ventured() notes down in `acted` what somebody has gone through with, and does what it always does:
 *  from the outside a cut, a trick that costs him the ball at once and an ordinary pass after he has let an idea be cannot be told from each other. Whoever rewrites the beginning of one of these lines hears of it here */
const OFF = '?venture=null', IDEAS = '/src/game/attackstyle.ts', LINE = 'export function venture(', DONE = 'export function ventured(';
registerHooks({
  resolve: (name, from, next) => { const r = next(name, from); return from.parentURL?.endsWith(OFF) && r.url.includes('/src/game/') ? { ...r, url: r.url + OFF } : r; },
  load: (url, from, next) => {
    const r = next(url, from), off = url.endsWith(IDEAS + OFF); if (!off && !url.endsWith(IDEAS)) return r; const line = off ? LINE : DONE;
    const parts = String(r.source).split(line); if (parts.length !== 2) throw Error(`attackstyle.ts: hücum kararı bulunamadı: ${line}`); return { ...r, source: parts.join(off ? `${LINE}) { return null; }\nfunction _venture(` : `export const acted = [];\n${DONE}S, idea) { acted.push(idea); _ventured(S, idea); }\nfunction _ventured(`) };
  },
});
/** a match and the eye that looks into it have to come from the same football: what a side has in mind is kept in there */
const football = async (name: string) => { const { venture, acted = [] } = (await import(`../src/game/attackstyle.ts${name}`)) as typeof import('../src/game/attackstyle.ts') & { acted?: Venture[] }; return { Sim: ((await import(`../src/game/sim.ts${name}`)) as typeof import('../src/game/sim.ts')).Sim, venture, acted }; };
type Football = Awaited<ReturnType<typeof football>>;

// ------------------------------------------------------------------ hands
/** Somebody who watches the pitch: eight directions, looks up five times a second, plays it to whoever looks free, shoots in front of goal, and without the ball stays between man and goal */
function passer(s: Sim, I: Input, seed: number) {
  const R = new Rng(seed * 77 + 5); let key: BtnName | '' = '', left = 0, next = 0, t = 0, n = 0;
  return () => {
    const p = s.ctrl, b = s.ball, d = s.dir[0], gx = s.goalX(0), dg = hyp(gx - p.x, p.z), set = s.set?.taker === p && s.set.ready, own = b.owner === p;
    const steer = (x: number, z: number) => { const l = hyp(x, z), a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4); I.mx = l > 0.5 ? Math.cos(a) : 0; I.mz = l > 0.5 ? Math.sin(a) : 0; }, press = (k: BtnName, ticks: number) => { key = k; left = ticks; next = t + ticks + 14; };
    if (t % 12 === 0 && !key) {
      const foes = s.ps.filter((q) => q.team === CPU && !q.off && q.idx).sort((a, c) => hyp(a.x - p.x, a.z - p.z) - hyp(c.x - p.x, c.z - p.z)), f = foes[0], near = hyp(f.x - p.x, f.z - p.z); I.sprint = own ? near > 3 || dg < 28 : true;
      if (own || set) {
        let x = (gx - d * 5 - p.x) / dg, z = (-p.z / dg) * (dg < 28 ? 1 : 0.2); if (near < 4 && (f.x - p.x) * d > -0.5) z += (p.z > f.z ? 1 : -1) * 0.8; steer(x, z);
        if (t < next || (own && p.ownT < 0.3)) { /* he has to see it first */ } else if (dg < 20) { press('shoot', 27 + (n++ % 3) * 2); steer(d * 0.4, n % 2 ? 1 : -1); }
        else {
          let best = -9, to: Pl | null = null; for (const q of s.mates(0)) { const dx = q.x - p.x, dz = q.z - p.z, D = hyp(dx, dz); if (q === p || !q.idx || D < 5 || D > 26) continue; let lane = 9, room = 9; for (const e of foes) { const u = Math.max(0.1, Math.min(1, ((e.x - p.x) * dx + (e.z - p.z) * dz) / (D * D))); lane = Math.min(lane, hyp(e.x - p.x - dx * u, e.z - p.z - dz * u) / (0.6 + u)); room = Math.min(room, hyp(e.x - q.x, e.z - q.z)); } const w = Math.min(lane, 2.4) + Math.min(room, 5) * 0.3 + dx * d * 0.07 + R.next() * 0.5; if (lane > 0.9 && w > best) { best = w; to = q; } }
          if (to && (set || best > (near < 2.4 ? 2 : near < 4 ? 3.2 : 4.1))) { steer(to.x + to.vx * 0.3 - p.x, to.z + to.vz * 0.3 - p.z); press((to.x - p.x) * d > 8 && to.vx * d > 5 ? 'through' : 'pass', 6 + Math.round(hyp(to.x - p.x, to.z - p.z) * 0.7)); } else if (set) press('pass', 5);
        }
      } else { const o = b.owner?.team === CPU ? 1.4 : 0, L = hyp(gx + b.x, b.z) || 1, x = b.x + b.vx * 0.3 - ((gx + b.x) / L) * o - p.x, z = b.z + b.vz * 0.3 - (b.z / L) * o - p.z; steer(x, z); if (o && t >= next && hyp(x, z) < 5) press('tackle', 30); }
    }
    for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } if (--left <= 0) key = ''; t++;
  };
}
const G: any = globalThis, BOT = isMainThread ? '' : readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
/** tools/bot.js: runs at them with the ball and shoots */
function runner(s: Sim, I: Input, seed: number) { const R = new Rng(seed); Math.random = () => R.next(); G.window = G; G.__plan = {}; G.__game = { S: s, ctl: {} }; (0, eval)(BOT); return () => { for (const k of BTNS) I[k].pressed = I[k].released = false; G.__game.ctl.bot(I); }; }

// ------------------------------------------------------------------ what is looked at
/** Follows the computer's attacks from the outside. `stray` = steps in which somebody had an idea who must not have one */
class Watch {
  sums: Sums = {}; stray = 0; private s: Sim; private venture: Football['venture']; private had = -1; private won = -9; private far = -99; private acted: Venture[]; /** what they have gone through with in this attack and nobody knows yet what comes of it, the oldest first. `past` = he has got past his man */ private did: { kind: string; by: Pl; t: number; past: boolean }[] = []; private wall: { by: Pl; to: Pl; t: number } | null = null;
  constructor(s: Sim, { venture, acted }: Football) { this.s = s; this.venture = venture; this.acted = acted; }
  /** a sum over the matches, or with n the mean of so many of them */
  add(k: string, v: number | boolean = 1, n = 0) { const o = (this.sums[k] ??= [0, 0]); o[0] += +v; o[1] += n; }
  /** they have lost it, or it is out of play: what has become of it */
  private end(shot: boolean) { if (this.had === CPU && this.far > THIRD) this.add('son bölgeden şut', shot, 1); this.far = -99; }
  /** What becomes of everything they have gone through with in this attack, or only of what is older than `age` seconds. A shot belongs to all of it, whatever other idea has come in between */
  private came(end: (typeof ENDS)[number], age = -1) {
    while (this.did.length && this.s.now - this.did[0].t > age) { const { kind, past } = this.did.shift()!; this.add(`${kind} > şut`, end === 'şut', 1); this.add(`${kind}: ${end}`); this.add(`${kind}: adam geçer`, past); }
  }
  private kicks(p: Pl) {
    const s = this.s, b = s.ball; if (this.wall && p === this.wall.to && b.target === this.wall.by && s.now - this.wall.t < 2.5) { this.add('duvar döner'); this.wall = null; } if (s.lastShot?.by !== p || s.lastShot.t !== s.now) return;      // not b.shot: one that is stopped right at his boot is gone from there by the end of the step
    const l = look(s, p), v = xg(l); this.came('şut'); this.add('şut xG', v, 1); this.add('umutsuz şut', v < 0.04); this.add('uzaktan şut', l.dist > FAR); this.add('kapınca erken şut', s.now - this.won < 8 && s.had === CPU); this.end(true); this.had = -2;
  }
  step() {
    const s = this.s, b = s.ball, o = b.owner, T = s.now; if (o?.idx && !(s.rival(o.team) && !s.ease) && this.venture(s, o, 9, true)) this.stray++; if (!s.rival(CPU)) return;
    this.came('süre dolar', SOON);
    for (const { kind, by, to, at } of this.acted.splice(0)) { this.add(kind); if (kind !== 'duel' && kind !== 'back') this.add('gösterir, sn', T - at, 1); if (kind === 'wall') this.wall = { by, to: to!, t: T }; if (kind !== 'shot') this.did.push({ kind, by, t: T, past: false }); }
    for (const e of s.events) {
      if (e.e === 'kick' && s.phase === 'play') { if (e.p.team === CPU) this.kicks(e.p); else this.came('top kişiye'); /* he plays it as it comes: he has never been its owner, and all the same it is his ball now */ }
      if (e.e === 'beat' && e.p.team === CPU) { this.add('adam geçer'); for (const d of this.did) if (d.kind === 'duel' && d.by === e.p && T - d.t < 1) d.past = true; }
    }
    if (s.phase !== 'play') { this.end(false); this.came('oyun durur'); this.had = -1; return; }
    if (o && o.team !== this.had) { this.end(false); this.had = o.team; this.won = T; } if (o && o.team !== CPU) this.came('top kişiye'); if (o?.team === CPU && o.idx) this.far = Math.max(this.far, b.x * s.dir[CPU]);
  }
}
function play(j: Job, game: Football): Out {
  const s = new game.Sim({ half: 110, difficulty: j.level, seed: j.seed, human: j.who !== 'cpu', ...(j.who === 'two' ? { seats: [0, 1] as const } : {}), draw: true, style: j.way === TURNS ? STYLES : STYLES[j.way] }, [0.8, 0.8 + (j.level < 0.6 ? -0.05 : j.level > 0.85 ? 0.05 : 0)]), I = newInput(), hand = (j.hands === 'pas' ? passer : runner)(s, I, j.seed), W = new Watch(s, game); s.setPhase('kickoff');
  for (let i = 0; i < 40000 && s.phase !== 'full'; i++) { if (j.who !== 'cpu') hand(); s.step(DT, I); W.step(); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); }
  W.add('pas', s.stats.pass[1]); W.add('şut', s.stats.shots[1]); W.add('gol', s.score[1]); W.add('yediği gol', s.score[0]); return { sums: W.sums, stray: W.stray, score: s.score, end: JSON.stringify([s.phase, s.score, s.stats, s.rng.s, s.now, s.ball.x, s.ball.y, s.ball.z, s.ps.map((p) => [p.x, p.z])]) };
}

if (!isMainThread) { const game = await football(workerData as string); parentPort!.on('message', (j: Job) => parentPort!.postMessage(play(j, game))); }
else {
  const N = +(process.argv[2] ?? 12); if (!Number.isInteger(N) || N < 1) throw Error(`maç sayısı 1 ya da daha büyük bir tam sayı olmalı: ${process.argv[2]}`);
  const T0 = Date.now(), LEVELS: [number, string][] = [[0.45, 'KOLAY'], [0.76, 'ORTA'], [0.95, 'ZOR']]; let bad = 0; const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, f2 = (x: number) => x.toFixed(2);
  /** all the jobs in one of the two, in workers of its own. A worker that goes away without an answer is an error, not a wait without an end */
  const pool = async (jobs: Job[], name: string) => {
    const out: Out[] = Array(jobs.length), said = Math.ceil(jobs.length / 4); let n = 0, ready = 0;
    await Promise.all(Array.from({ length: Math.max(1, Math.min(8, availableParallelism() - 2)) }, () => new Promise<void>((done, fail) => { const w = new Worker(new URL(import.meta.url), { workerData: name, stderr: true }); let i = 0; const go = () => { if (n >= jobs.length) { done(); void w.terminate(); } else w.postMessage(jobs[(i = n++)]); }; w.on('error', fail); w.on('exit', (code) => fail(Error(`işçi yanıt vermeden kapandı: ${code}`))); w.on('message', (r: Out) => { out[i] = r; if (++ready % said === 0 || ready === jobs.length) console.error(`${name ? 'kapalı' : 'açık'}: ${ready}/${jobs.length} maç, ${((Date.now() - T0) / 1000).toFixed(0)} s`); go(); }); go(); }))); return out;
  };
  const jobs = LEVELS.flatMap(([level]) => HANDS.flatMap((hands) => NAMES.flatMap((_, way) => Array.from({ length: N }, (_, i): Job => ({ who: 'human', hands, level, way, seed: 5000 + way * 100 + i }))))); for (const who of ['two', 'cpu'] as const) NAMES.forEach((_, way) => { for (let i = 0; i < N; i++) jobs.push({ who, hands: 'pas', level: 0.95, way, seed: 5000 + way * 100 + i }); });
  const off = await pool(jobs, OFF), on = await pool(jobs, ''), res = jobs.map((_, i): Pair => ({ off: off[i], on: on[i] })), total = (f: (j: Job) => boolean, side: keyof Pair = 'on') => { const T: Sums = {}; let n = 0; res.forEach((r, i) => { if (jobs[i].who !== 'human' || !f(jobs[i])) return; n++; const { sums } = r[side]; for (const k in sums) { const o = (T[k] ??= [0, 0]); o[0] += sums[k][0]; o[1] += sums[k][1]; } }); return (k: string) => (!T[k] ? 0 : T[k][1] ? T[k][0] / T[k][1] : T[k][0] / n); };
  const ROWS = ['şut', 'gol', 'pas', 'yediği gol', 'son bölgeden şut', 'şut xG', 'umutsuz şut', 'uzaktan şut', 'kapınca erken şut', 'adam geçer', 'shot', 'feed', 'feed > şut', 'slip', 'slip > şut', 'duel', 'duel > şut', 'wall', 'duvar döner', 'wall > şut', 'gösterir, sn'];
  for (const [level, name] of LEVELS.slice(1)) for (const hands of HANDS) {
    const cols = [...NAMES.map((_, r) => total((j) => j.level === level && j.hands === hands && j.way === r)), total((j) => j.level === level && j.hands === hands), total((j) => j.level === level && j.hands === hands, 'off')]; console.log(`\n${`${name}, ${hands}`.padEnd(22)}${[...NAMES, 'hepsi', 'önce'].map((x) => x.padStart(9)).join('')}`); for (const k of ROWS) console.log(`  ${k.padEnd(20)}${cols.map((c) => f2(c(k)).padStart(9)).join('')}`);
  }
  // how many there have been, not how many in a match: a "> şut" of 0.00 up there may be nothing but five tries without one
  console.log(`\n${'kendi fikri, kaç kez'.padEnd(22)}${['deneme', 'adam geçer', ...ENDS].map((x) => x.padStart(12)).join('')}`);
  const OWN = [[1, 'duel'], [2, 'slip'], [3, 'wall']] as const, times = (way: number, k: string) => res.reduce((n, { on }, i) => n + (jobs[i].who === 'human' && jobs[i].level > 0.6 && jobs[i].way === way ? on.sums[k]?.[0] ?? 0 : 0), 0);
  for (const [own, kind] of OWN) for (const way of [own, TURNS]) console.log(`  ${`${NAMES[way]}, ${kind}`.padEnd(20)}${[kind, ...['adam geçer', ...ENDS].map((x) => `${kind}: ${x}`)].map((k) => String(times(way, k)).padStart(12)).join('')}`);
  console.log('\nsınırlar');
  for (const [level, name] of LEVELS.slice(1)) {
    const now = total((j) => j.level === level), was = total((j) => j.level === level, 'off'), noise = (g: number) => 2 * Math.sqrt((2 * g) / (HANDS.length * NAMES.length * N));
    check(`${name}: rakip daha çok şut çeker`, now('şut') > was('şut'), `maç başına ${f2(was('şut'))} → ${f2(now('şut'))}`); check(`${name}: goller aynı zorlukta kalır`, Math.abs(now('gol') - was('gol')) < noise(was('gol')), `${f2(was('gol'))} → ${f2(now('gol'))}, pay ±${f2(noise(was('gol')))}`); check(`${name}: saçma şut yok`, now('umutsuz şut') < 0.1, `maç başına ${f2(now('umutsuz şut'))}`);
  }
  const ways = STYLES.map((_, r) => total((j) => j.level > 0.6 && j.way === r)), top = (k: string, r: number) => check(`en çok ${k}: ${NAMES[r]}`, ways.every((c, i) => i === r || c(k) < ways[r](k)), ways.map((c) => f2(c(k))).join(' / ')); top('duel', 1); top('slip', 2); top('wall', 3); top('uzaktan şut', 4);
  check('sırayla oynarken her rakip hepsini dener', OWN.every(([, kind]) => times(TURNS, kind) > 0), OWN.map(([, kind]) => `${kind} ${times(TURNS, kind)}`).join(', '));
  const stray = (f: (j: Job) => boolean) => res.reduce((n, r, i) => n + (f(jobs[i]) ? r.on.stray : 0), 0); check('KOLAY, iki kişi, bilgisayar kendiyle ve kişinin takımı bundan hiçbir şey görmez', !stray(() => true), `${stray((j) => j.level < 0.6)} / ${stray((j) => j.who === 'two')} / ${stray((j) => j.who === 'cpu')} / ${stray((j) => j.who === 'human' && j.level > 0.6)} adım`);
  /** the matches of a kind, and those of them that have ended differently: hands, way, seed, and the score (home - rival) without it and with it */
  const ends = (f: (j: Job) => boolean) => { const all = jobs.flatMap((j, i) => (f(j) ? [{ j, r: res[i] }] : [])), odd = all.filter(({ r }) => r.off.end !== r.on.end); return { all: all.length, odd: odd.length, list: odd.slice(0, 5).map(({ j, r }) => `; ${j.hands} ${NAMES[j.way]} ${j.seed}: ${r.off.score.join('-')} → ${r.on.score.join('-')}`).join('') }; };
  const same = (name: string, f: (j: Job) => boolean) => { const { all, odd, list } = ends(f); check(name, all > 0 && !odd, `${all - odd}/${all} maç birebir aynı${list}`); };
  same('KOLAY maçları önceki gibi biter', (j) => j.level === 0.45); same('iki kişinin maçları önceki gibi biter', (j) => j.who === 'two'); same('bilgisayarın kendiyle maçları önceki gibi biter', (j) => j.who === 'cpu');
  for (const [level, name] of LEVELS.slice(1)) { const { all, odd } = ends((j) => j.who === 'human' && j.level === level); check(`${name}: kapalı ve açık oyun gerçekten ayrı`, odd > 0, `${odd}/${all} maç farklı biter`); }      // otherwise "the same" above would say nothing
  let h = 7; for (const c of JSON.stringify(res)) h = (h * 31 + c.charCodeAt(0)) | 0;      // of everything that was seen: the same N has to give the same number again
  console.log(`\n${bad ? `${bad} SINIR AŞILDI` : 'HEPSİ GEÇTİ'}  (${2 * jobs.length} maç, özet ${h}, ${((Date.now() - T0) / 1000).toFixed(0)} s)`); process.exitCode = bad ? 1 : 0;
}
