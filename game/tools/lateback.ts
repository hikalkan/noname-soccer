// node tools/lateback.ts [matches per level, 40] [root of the copy before, ../base] - does the winger see the man who comes late for the ball back, and does that one strike it as it comes?
// 1. pictures, at both ends and on both wings, the computer against itself, ORTA and ZOR: somebody comes late and is free, the same with his man on him and the way shut, the far post free, the goal in sight, and a ball
//    that is on its way back already, with the goal open and shut. The same picture and the same luck for the game of the other copy and for this one: old -> new
// 2. whole matches from the same seeds in both of them: what comes from the wing and what becomes of it, who stays at home, what is done with a ball over to the other wing. The lines that begin with `neden` tell why there was
//    no ball back: nobody behind the ball, his way shut all the time, or open and something else was done with it. A ball back is rare: with a dozen matches its number is mostly luck, 40 of them say more
// 3. KOLAY and two people against each other have to be the other copy step by step
// Nothing in the match is touched, it is only looked at. Everything printed is also written to art/cache/qa/lateback.log. The exit code is 1 when a limit is broken.
//
// The copy before is the game as it was without the ball back from the wing: commit 5439749. Only its src folder is read. It is taken from ../base when no other place is given. In a clean repository there is none: make it
// once by hand, from the root of the project, and say where it is. This tool never calls git itself.
//   git worktree add --detach art/cache/lateback-base 5439749
//   node tools/lateback.ts 40 art/cache/lateback-base
//   git worktree remove art/cache/lateback-base            (when it is not needed any more)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Rng } from '../src/core/math.ts';
import { look, xg } from '../src/game/chance.ts';
import { urge } from '../src/game/choices.ts';
import { F } from '../src/game/field.ts';
import type { Formation } from '../src/game/formation.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Pl } from '../src/game/types.ts';

type Game = typeof Sim;
const DT = 1 / 60, hyp = Math.hypot, KOLAY = 0.45, ORTA = 0.76, ZOR = 0.95, FORMS: Formation[] = ['4-4-2', '4-3-3', '3-5-2'];

// ------------------------------------------------------------------ 1. pictures
/** up the pitch from the middle, across it (+ = the wing with the ball), pace up the pitch and across */
type Spot = [number, number, number?, number?];
/** `mates` and `foes` go by the number of the man in 4-4-2 when the ball is on the wing of number 8; on the other wing the man of the other side takes his place. `to` = the ball is played to this one right away */
interface Picture { man: Spot; mates: Record<number, Spot>; foes: Record<number, Spot>; gk?: Spot; to?: number }
const MIRROR = [0, 4, 3, 2, 1, 8, 7, 6, 5, 10, 9], RUNNER = 7, NEAR = 10, FAR = 9;
/** enough of his own stay at home, so that somebody may go */
const HOME: Record<number, Spot> = { 1: [5, -18], 2: [0, -6], 3: [-2, 6], 6: [12, -8] };
const LATE: Picture = {
  man: [35, 20, 6.2, -0.5], mates: { ...HOME, [RUNNER]: [24, 4, 7, 0], [NEAR]: [41, 5, 2, 0], [FAR]: [40, -6, 2, 0] },
  foes: { 1: [39, 17, 4, 1], 2: [42, 3.9, 2, 0], 3: [41.2, -5.2, 2, 0], 4: [42, -11, 2, 0], 6: [36, 5, 6.5, 0], 7: [30, -7, 4, 0] },
};
const NIGH: Spot = [44.5, 15, 2, -1.5], POST: Spot = [48.6, 2.8], BACK: Picture = { man: [45, 14, 0, -2], mates: { ...HOME, [RUNNER]: [33.5, 4, 2, 0], [NEAR]: [43, 5], [FAR]: [42, -6] }, foes: { 1: [45.6, 11.6], 2: [45, 4], 3: [44, -2.4], 4: [43, -9], 7: [30, -9] }, gk: POST, to: RUNNER };
const TITLE = { late: 'geriden geç gelen boş', shut: 'aynı koşu, adamı yanında ve yol kapalı', far: 'gerideki tutulmuş, uzak direk boş', goal: 'kaleyi görüyor, ötekiler tutulmuş', open: 'geri çıkarılmış top, kale açık', closed: 'geri çıkarılmış top, önü kapalı' };
type Name = keyof typeof TITLE;
const PICTURES: Record<Name, Picture> = {
  late: LATE,
  shut: { ...LATE, foes: { ...LATE.foes, 6: [26.4, 4.3, 7, 0], 7: [33.5, 9, 2, 0], 5: [31, 6, 3, 0] } },
  far: { man: NIGH, mates: { [RUNNER]: [36, 3], [FAR]: [42.5, -7] }, foes: { 1: [45.6, 11.8], 5: [40, 9], 6: [37, 4], 2: [44.5, 2], 3: [43.5, 0.5] }, gk: POST },
  goal: { man: [40, 10, 3, -2], mates: { [RUNNER]: [37, -2], [FAR]: [42, -6] }, foes: { 6: [37.6, -1], 5: [36, 9], 3: [42.8, -5], 2: [41, 1] }, gk: [48, 2] },
  open: BACK,
  closed: { ...BACK, foes: { ...BACK.foes, 2: [41, 1.9], 6: [39.3, 2.7] } },
};
const SIDES = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const, LEVELS = [undefined, ORTA, ZOR], LUCK = 20;
/** what the winger has done with it and for whom, and what became of it. `first` = a team-mate has struck it as it came */
interface Deed { kind: string; to: number; shot: boolean; first: boolean; goal: boolean; lost: boolean }
function show(Game: Game, P: Picture, level: number | undefined, end: number, wing: number, seed: number): Deed {
  const human = level !== undefined, s = new Game({ half: 6000, difficulty: level ?? ORTA, seed, human, style: STYLES[0] }, [0.8, 0.8]), I = newInput(), at = (i: number) => (end * wing > 0 ? i : MIRROR[i]), T = (i: number) => s.ps[11 + at(i)], O = (i: number) => s.ps[at(i)], jit = () => s.rng.range(-0.5, 0.5);
  s.dir = [-end, end] as [number, number]; s.set = null; s.setPhase('play'); s.now = 20 + s.rng.next(); /* who strikes a ball as it comes goes by the moment it was played, see `traps` in sim.ts: always the same one would always give the same answer */ for (const p of s.ps) { s.resetTo(p); p.off = true; p.x = -49 * s.dir[p.team]; }
  const put = (p: Pl, [u, z, vu = 0, vz = 0]: Spot) => { Object.assign(p, { x: (u + jit()) * end, z: (z + jit()) * wing, vx: vu * end, vz: vz * wing, off: false, think: s.rng.range(0, 0.3) }); p.face = hyp(vu, vz) > 1 ? Math.atan2(p.vx, p.vz) : (s.dir[p.team] * Math.PI) / 2; Object.assign(s.plan[p.id], { x: p.x + p.vx, z: p.z + p.vz, run: hyp(vu, vz) > 5 }); };
  put(T(0), [-47, 0]); put(O(0), P.gk ?? [48.2, 1]); put(T(8), P.man); for (const [i, q] of Object.entries(P.mates)) put(T(+i), q); for (const [i, q] of Object.entries(P.foes)) put(O(+i), q);
  if (human) { put(O(10), [-20, -10]); s.ctrl = O(10); }      // somebody has to sit there: his man stands far away from all of it, with no button down
  const p = T(8), D: Deed = { kind: '', to: -1, shot: false, first: false, goal: false, lost: false }, men = Object.keys(P.mates).map(Number); s.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); s.ball.lastTeam = 1; s.gain(p); s.had = 1; s.wonAt = s.now - 9; s.events.length = 0;
  if (P.to) s.startKick(p, 'pass', 0.5, 0, 0, T(P.to)); let since = 0;
  for (let t = 0; t < 7 && since < 3.5; t += DT) {
    s.step(DT, I); const b = s.ball; if (D.kind) since += DT;
    for (const e of s.events.splice(0)) {
      if (e.e === 'goal' && e.team === 1) D.goal = true; if (e.e !== 'kick' || e.p.team !== 1) continue; const struck = b.shot?.by === e.p;
      if (e.p === p && !D.kind) { D.kind = struck ? 'şut' : e.kind; D.to = b.target ? men.find((i) => T(i) === b.target) ?? -1 : -1; } if (struck && !D.shot) { D.shot = true; D.first = e.p !== p && !!e.p.kick?.first; }
    }
    if (s.phase !== 'play' || b.owner?.team === 0) { D.lost = b.owner?.team === 0 || (!D.goal && s.set?.team === 0); break; }
  }
  return D;
}

// ------------------------------------------------------------------ 2. and 3. matches
type Sums = Record<string, [number, number]>;
interface Mode { name: string; level: number; human: boolean; seats?: [0, 1] }
const MODES: Mode[] = [{ name: 'ORTA', level: ORTA, human: true }, { name: 'ZOR', level: ZOR, human: true }, { name: 'cpu-cpu', level: ORTA, human: false }], ALIKE: Mode[] = [{ name: 'KOLAY', level: KOLAY, human: true }, { name: 'karşılıklı iki kişi', level: ZOR, human: true, seats: [0, 1] }];
/** `print` = another number as soon as one step goes another way */
interface Row { seen: Sums; goals: [number, number]; print: number; ms: number; steps: number }
/** Every ball the computer plays from the wing near their goal, as tools/choices.ts tells them apart, and what becomes of it within SOON seconds; after a ball over to the other wing within WHILE */
const SOON = 3.5, WHILE = 9;
/** One man's time on the ball out there, looked at every PEEK steps: the best there was behind the ball, and what he did with it. Only asked of what both copies have, so both are measured with the same eyes. A way is open with HAND seconds in hand, and he sees the goal from SEES on */
const BEST = ['geride kimse yok', 'adam var, yol hep kapalı', 'yol açıldı, önü kapalı', 'yol açıldı, kaleyi görüyor'], DID = ['geri çıkardı', 'ortaladı', 'vurdu', 'başka pas', 'taşıdı', 'kaybetti'] as const, PEEK = 6, HAND = 0.15, SEES = 0.5;
interface Stay { p: Pl; best: number; open: number }
class Watch {
  readonly seen: Sums = {}; private s: Sim; private teams: number[]; private ball: { k: string; team: number; t: number; goals: number; shot: boolean } | null = null; private over: { team: number; t: number; used: boolean } | null = null; private stay: Stay | null = null;
  constructor(s: Sim, teams: number[]) { this.s = s; this.teams = teams; }
  private add(k: string, v: number | boolean = 1, n = 1) { const o = (this.seen[k] ??= [0, 0]); o[0] += +v; o[1] += n; }
  /** what there is behind the ball at this moment, 0..3 as in BEST */
  private behind(o: Pl) {
    const { s } = this, b = s.ball, d = s.dir[o.team], foe = 1 - o.team, field = s.mates(foe).filter((f) => f.idx); let best = 0;
    for (const q of s.mates(o.team)) {
      if (q === o || !q.idx || q.state !== 'move' || s.rules.beyond(q)) continue; const r = s.route(o, q, true, 0.24, 12); if ((b.x - r.x) * d < 1.5 || F.HX - r.x * d > 21 || Math.abs(r.z) > Math.min(14, Math.abs(b.z) - 4)) continue;
      best = Math.max(best, r.air || r.m < HAND ? 1 : s.lane(r.x, r.z, s.goalX(o.team), 0, foe, field) < SEES ? 2 : 3);
    }
    return best;
  }
  /** his time on the ball is over */
  private ends(did: (typeof DID)[number]) {
    const V = this.stay!; this.stay = null; this.add('neden: topla kanatta/maç', 1, 0); BEST.forEach((k, i) => this.add(`neden: ${i + 1} ${k}`, V.best === i)); if (V.best < 2) return;
    this.add('neden: yol açık kaldı, sn', V.open * PEEK * DT); for (const k of DID) this.add(`neden: yol açıkken ${k}`, k === did);
  }
  /** after the kicks of this step */
  private wing() {
    const { s } = this, b = s.ball, o = b.owner, out = s.phase === 'play' && !!o?.idx && this.teams.includes(o.team) && F.HX - b.x * s.dir[o.team] < 22 && Math.abs(b.z) > 8; if (this.stay && (!out || this.stay.p !== o)) this.ends(this.stay.p === o && s.phase === 'play' ? 'taşıdı' : 'kaybetti'); if (!out) return;
    const fresh = !this.stay, V = (this.stay ??= { p: o!, best: 0, open: 0 }); if (!fresh && s.tick % PEEK) return; const k = this.behind(o!); V.best = Math.max(V.best, k); if (k > 1) V.open++;
  }
  look() {
    const { s, ball: B, over: W } = this, b = s.ball, o = b.owner, T = s.now;
    if (B) { if (b.shot?.by.team === B.team) B.shot = true; const lost = o?.team === 1 - B.team; if (lost || T - B.t > SOON || s.phase !== 'play') { this.add(`${B.k} > şut`, B.shot); this.add(`${B.k} > gol`, s.score[B.team] > B.goals); this.add(`${B.k} > rakipte`, lost); this.ball = null; } }
    if (W) { if (b.shot?.by.team === W.team) W.used = true; if (T - W.t > WHILE || s.phase !== 'play' || o?.team === 1 - W.team) { this.add('ters kanat > içeri top ya da şut', W.used); this.over = null; } }
    for (const e of s.events) {
      if (e.e !== 'kick' || !e.p.idx || !this.teams.includes(e.p.team) || s.rules.direct || e.kind === 'header') continue; const p = e.p, t = p.team, d = s.dir[t], to = b.target, away = F.HX - b.x * d, w = Math.abs(b.z), dg = hyp(away, b.z), out = away < 16 && w > 9, side = Math.sign(b.z) || 1, back = to?.team === t && (e.kind === 'pass' || e.kind === 'through') && (b.x - to.tx) * d > 1 && Math.abs(to.tz) < w - 4;
      if (this.stay?.p === p) this.ends(b.shot ? 'vurdu' : back ? 'geri çıkardı' : e.kind === 'cross' ? 'ortaladı' : 'başka pas');
      if (b.shot) { this.add('şut/maç', 1, 0); this.add('şutun değeri', xg(look(s, p))); if (out) this.add('kanat ucu: şut/maç', 1, 0); if (away / dg < 0.5 && dg > 6) this.add('dar açıdan şut/maç', 1, 0); if (p.kick?.first) this.add('gelişine şut/maç', 1, 0); continue; } if (!to || to.team !== t) continue;
      let k = ''; if (out && e.kind === 'cross') k = to.z * side > 0 ? 'yakın direğe' : 'uzak direğe'; else if (out && back) k = 'geri çıkarma'; if (back && away < 22 && w > 8) { this.add('geri çıkarma, bütün kanat/maç', 1, 0); this.add(`geri çıkarma, ${b.z * d > 0 ? 'sağdan' : 'soldan'}/maç`, 1, 0); }
      if (k) { this.add(`${k}/maç`, 1, 0); this.ball = { k, team: t, t: T, goals: s.score[t], shot: false }; if (this.over?.team === t) this.over.used = true; } else if (e.kind === 'lob' && to.z * b.z < 0 && Math.abs(to.z - b.z) > 20) { this.add('ters kanat/maç', 1, 0); this.over = { team: t, t: T, used: false }; }
    }
    this.wing(); if (s.phase !== 'play' || !o?.idx || !this.teams.includes(o.team) || s.tick % 12) return; const d = s.dir[o.team]; if (b.x * d < 28 || Math.abs(b.z) < 9) return;
    this.add('kanatta topla, dipte payı', F.HX - b.x * d < 8); this.add('evde kalan adam', s.mates(o.team).filter((q) => q.idx && q.x * d < b.x * d - 18).length);
  }
}
/** two people against each other, the same simple hands for both: at the ball, at the goal, a pass when somebody is near */
function hands(s: Sim) {
  const H = s.people.all.map((c) => ({ c, I: newInput(), key: '' as BtnName | '', left: 0, next: 0 })); let t = 0;
  return () => { t++; return H.map((h) => {
    const p = h.c.man, I = h.I, b = s.ball, own = b.owner === p || s.set?.taker === p, gx = s.goalX(p.team), dg = hyp(gx - p.x, p.z), x = own ? gx - p.x : b.x + b.vx * 0.25 - p.x, z = own ? -p.z * (dg < 28 ? 1 : 0.2) : b.z + b.vz * 0.25 - p.z, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = true;
    if (t >= h.next) { const key: BtnName | '' = s.set?.taker === p ? (s.set.kind === 'penalty' ? 'shoot' : 'pass') : own && !p.idx ? 'pass' : own ? (dg < 21 ? 'shoot' : s.space(p.x, p.z, 1 - p.team) < 3 ? 'pass' : '') : b.owner && b.owner.team !== p.team && l < 5 ? 'tackle' : ''; if (key) { h.key = key; h.left = key === 'shoot' ? 26 : 8; h.next = t + h.left + 16; } }
    for (const k of BTNS) { const q = I[k], down = h.key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } if (--h.left <= 0) h.key = ''; return I;
  }); };
}
function match(Game: Game, { level, human, seats }: Mode, seed: number): Row {
  const s = new Game({ half: 110, difficulty: level, seed, human, ...(seats ? { seats } : {}), draw: true, style: STYLES, formations: [FORMS[seed % 3], FORMS[(seed >> 1) % 3]] }, [0.8, 0.8]), W = new Watch(s, seats ? [] : human ? [1] : [0, 1]), I = newInput(), two = seats && hands(s), G = { S: s, ctl: {} as { bot?: (I: unknown) => void } }, luck = new Rng(seed); let print = 7, steps = 0;
  Math.random = () => luck.next(); Object.assign(globalThis, { window: globalThis, __game: G }); if (human && !seats) (0, eval)(BOT); s.setPhase('kickoff'); const t0 = performance.now();
  for (; steps < 60000 && s.phase !== 'full'; steps++) {
    if (two) s.step(DT, two()); else { G.ctl.bot?.(I); s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; } W.look(); s.events.length = 0;
    if (steps % 10 === 0) print = Math.imul(print ^ s.rng.s ^ Math.round(s.ball.x * 1e4) ^ Math.imul(Math.round(s.ball.z * 1e4), 31), 16777619); if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  }
  if (s.phase !== 'full') throw Error(`maç bitmedi: tohum ${seed}`); return { seen: W.seen, goals: [...s.score], print, ms: performance.now() - t0, steps };
}

// ------------------------------------------------------------------ who does the work
/** `old` = in the game of the other copy */
type Job = { old: boolean } & ({ pic: Name; level: number; cell: number } | { mode: Mode; seed: number });
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
if (!isMainThread) {
  const Old = ((await import(new URL('src/game/sim.ts', workerData as string).href)) as { Sim: Game }).Sim;
  // null = no more work. Nothing but the port keeps a worker alive, so with the port shut it ends by itself
  parentPort!.on('message', (j: Job | null) => { if (!j) { parentPort!.close(); return; } const G = j.old ? Old : Sim; parentPort!.postMessage('pic' in j ? Array.from({ length: LUCK }, (_, i) => show(G, PICTURES[j.pic], LEVELS[j.level], SIDES[j.cell][0], SIDES[j.cell][1], 900 + i * 17 + j.cell)) : match(G, j.mode, j.seed)); });
} else {
  const started = Date.now(), N = Number(process.argv[2] ?? 40), BASE = process.argv[3] ? pathToFileURL(resolve(process.argv[3]) + '/') : new URL('../../base/', import.meta.url), broken: string[] = [], text: string[] = [], say = (x = '') => { text.push(x); console.log(x); };
  if (!Number.isInteger(N) || N < 1) throw Error(`maç sayısı 1 ya da daha büyük bir tam sayı olmalı: ${process.argv[2]}`); if (!existsSync(new URL('src/game/sim.ts', BASE))) throw Error(`eski sürüm burada yok, yolunu ikinci sırada ver (örneği bu dosyanın başında): ${BASE.href}`);
  const check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(what); say(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(70)} ${value}`); }, mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1), pc = (x: number) => `%${Math.round(100 * x)}`;
  /** All the answers, in the order of the jobs, once every worker has ended by itself. When one of them fails, or ends before it was told to, the others finish what they have in hand, get no more, and the first failure is thrown */
  const pool = async (jobs: Job[]) => {
    const out: unknown[] = Array(jobs.length), wrong: Error[] = []; let n = 0;
    const worker = () => new Promise<void>((ended) => {
      const w = new Worker(new URL(import.meta.url), { workerData: BASE.href }); let i = 0, told = false, cause: unknown;
      const go = () => { if (wrong.length || n >= jobs.length) { told = true; w.postMessage(null); } else w.postMessage(jobs[(i = n++)]); };
      w.on('message', (r) => { out[i] = r; go(); }); w.on('error', (e) => { cause = e; });
      w.on('exit', (code) => { if (cause !== undefined || code || !told) wrong.push(Error(`işçi düzgün kapanmadı (kod ${code}), son işi: ${JSON.stringify(jobs[i])}`, { cause })); ended(); }); go();
    });
    await Promise.all(Array.from({ length: Math.max(1, Math.min(6, jobs.length, availableParallelism() - 2)) }, worker)); if (wrong.length) throw wrong[0]; return out;
  };

  say(`Önce: ${BASE.href}\n\n1. Sahneler: iki yöne hücum, iki kanat, ${LUCK}'şer kez; aynı sahne ve aynı tohum, önce → şimdi`);
  const NAMES = Object.keys(PICTURES) as Name[], shots: (Job & { pic: Name })[] = NAMES.flatMap((pic) => LEVELS.flatMap((_, level) => SIDES.flatMap((_, cell) => [true, false].map((old) => ({ old, pic, level, cell }))))), deeds = (await pool(shots)) as Deed[][];
  /** the share of it in every cell, at both ends and on both wings, over all levels; and all of them in one number */
  const share = (pic: Name, old: boolean, f: (d: Deed) => boolean) => SIDES.map((_, c) => mean(shots.flatMap((j, i) => (j.pic === pic && j.old === old && j.cell === c ? deeds[i].map((d) => +f(d)) : [])))), all = (pic: Name, old: boolean, f: (d: Deed) => boolean) => mean(share(pic, old, f));
  const WHO: Record<number, string> = { [RUNNER]: ' geridekine', [NEAR]: ' yakındakine', [FAR]: ' uzaktakine' }, tell = (D: Deed[]) => { const n: Record<string, number> = {}; for (const d of D) { const k = d.kind ? d.kind + (d.to < 0 ? '' : WHO[d.to] ?? ' ötekine') : 'taşıdı'; n[k] = (n[k] ?? 0) + 1; } return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pc(v / D.length)}`).join(', '); };
  for (const pic of NAMES) { say(`  ${TITLE[pic]}`); LEVELS.forEach((level, l) => { for (const old of [true, false]) { const D = shots.flatMap((j, i) => (j.pic === pic && j.old === old && j.level === l ? deeds[i] : [])), of = (f: (d: Deed) => boolean) => pc(mean(D.map((d) => +f(d)))); say(`    ${(level === ORTA ? 'ORTA' : level === ZOR ? 'ZOR' : 'cpu').padEnd(5)}${old ? 'önce ' : 'şimdi'} ${PICTURES[pic].to ? '' : `${tell(D)} | `}şut ${of((d) => d.shot)}, gelişine ${of((d) => d.first)}, gol ${of((d) => d.goal)}, rakipte ${of((d) => d.lost)}`); } }); }
  const back = (d: Deed) => d.kind === 'pass' && d.to === RUNNER, far = (d: Deed) => d.to === FAR, struck = (d: Deed) => d.kind === 'şut', first = (d: Deed) => d.first, lost = (d: Deed) => d.lost, four = (v: number[]) => v.map(pc).join(' / '), was = (pic: Name, f: (d: Deed) => boolean) => `${pc(all(pic, true, f))} → ${four(share(pic, false, f))}`;
  check('geç gelen boş adama eskisinden sık çıkarır', all('late', false, back) > all('late', true, back) + 0.05, was('late', back)); check('iki yönde ve iki kanatta da', Math.min(...share('late', false, back)) > 0.1, four(share('late', false, back))); check('ama her seferinde değil', all('late', false, back) < 0.9, pc(all('late', false, back)));
  const air = (d: Deed) => d.kind === 'cross' && d.to === RUNNER; check('ona havadan değil, daha çok yerden oynar', all('late', false, back) > all('late', false, air), `yerden ${was('late', back)} | havadan ${was('late', air)}`);
  {
    /** how likely a ball back is played at one look, nobody near him: `worth` = goals to be expected from it */
    const wish = (level: number, human: boolean, worth: number, back: boolean) => { const s = new Sim({ half: 6000, difficulty: level, seed: 7, human, style: STYLES[0] }, [0.8, 0.8]), p = s.ps[19]; Object.assign(p, { x: 36 * s.dir[1], z: 18 }); return urge(s, p, { kind: 'pass', to: s.ps[18], power: 0.5, worth, back }, 5); };
    const each = (worth: number) => [wish(ORTA, true, worth, true), wish(ZOR, true, worth, true), wish(ORTA, false, worth, true)], good = each(0.35), poor = each(0.08); check('iyi geri çıkarmada istekli, kötüsünde değil, KOLAY’da eskisi gibi', Math.min(...good) > 0.5 && Math.max(...poor) < 0.1 && wish(KOLAY, true, 0.35, true) === wish(KOLAY, true, 0.35, false), `ORTA / ZOR / cpu: ${four(good)}, kötüsü ${four(poor)}`);
  }
  check('adamı yanındaysa ve yol kapalıysa oraya oynamaz', all('shut', false, back) < 0.5 * all('late', false, back) + 0.05, was('shut', back)); check('beklerken topu eskisinden çok kaptırmaz', all('shut', false, lost) <= all('shut', true, lost) + 0.1 && all('late', false, lost) <= all('late', true, lost) + 0.1, `${was('late', lost)} | ${was('shut', lost)}`);
  check('uzak direk hâlâ oynanır', all('far', false, far) > 0.5 && all('far', false, far) > all('far', true, far) - 0.15, was('far', far)); check('kaleyi gören hâlâ kendisi vurur', all('goal', false, struck) > all('goal', true, struck) - 0.1, was('goal', struck));
  const more = (pic: Name) => all(pic, false, first) - all(pic, true, first); check('kale açıkken çıkan topa daha sık gelişine vurulur', more('open') > 0.05, was('open', first)); check('önü kapalıyken o kadar artmaz', more('closed') < 0.5 * more('open') + 0.05, was('closed', first));

  // ------------------------------------------------------------------ matches
  const SEED = 8200, games: (Job & { mode: Mode; seed: number })[] = [...MODES.flatMap((mode) => Array.from({ length: N }, (_, i) => i).flatMap((i) => [true, false].map((old) => ({ old, mode, seed: SEED + i * 7 })))), ...ALIKE.flatMap((mode) => [0, 1].flatMap((i) => [true, false].map((old) => ({ old, mode, seed: SEED + i * 7 }))))];
  const again = games.findIndex((j) => !j.old && j.mode.name === 'ZOR'), rows = (await pool([...games, games[again]])) as Row[], twin = rows.pop()!;
  /** over all matches of these levels, per side the computer plays */
  const total = (names: string[], old: boolean) => {
    const seen: Sums = {}, R = games.flatMap((j, i) => (j.old === old && names.includes(j.mode.name) ? [{ j, r: rows[i] }] : [])); for (const { r } of R) for (const k in r.seen) { const o = (seen[k] ??= [0, 0]); o[0] += r.seen[k][0]; o[1] += r.seen[k][1]; }
    const sides = R.reduce((n, { j }) => n + (j.mode.human ? 1 : 2), 0), val = (k: string) => (!seen[k] ? 0 : k.endsWith('/maç') ? seen[k][0] / sides : seen[k][0] / (seen[k][1] || 1));
    return { seen, val, goals: R.reduce((n, { j, r }) => n + (j.mode.human ? r.goals[1] : r.goals[0] + r.goals[1]), 0) / sides, against: R.reduce((n, { j, r }) => n + (j.mode.human ? r.goals[0] : 0), 0) / R.length, us: (1000 * R.reduce((n, { r }) => n + r.ms, 0)) / R.reduce((n, { r }) => n + r.steps, 0) };
  };
  const cols = MODES.flatMap(({ name }) => [true, false].map((old) => ({ head: `${name} ${old ? 'önce' : 'şimdi'}`, T: total([name], old) }))), line = (k: string, v: string[]) => say('  ' + k.padEnd(40) + v.map((x) => x.padStart(15)).join(''));
  say(`\n2. Maçlar: ${N}'er, aynı tohumlar; bilgisayarın oynadığı taraf başına`); line('', cols.map((c) => c.head)); for (const k of [...new Set(cols.flatMap(({ T }) => Object.keys(T.seen)))].sort((a, b) => a.localeCompare(b, 'tr'))) line(k, cols.map(({ T }) => T.val(k).toFixed(2)));
  line('gol', cols.map(({ T }) => T.goals.toFixed(2))); line('yediği gol (kişiden)', cols.map(({ T }) => T.against.toFixed(2))); line('bir adım, µs', cols.map(({ T }) => T.us.toFixed(0)));
  const every = MODES.map((m) => m.name), A = total(every, true), B = total(every, false), pair = (k: string) => `${A.val(k).toFixed(2)} → ${B.val(k).toFixed(2)}`, posts = (T: typeof A) => T.val('yakın direğe/maç') + T.val('uzak direğe/maç');
  const many = (k: string) => `${A.seen[k]?.[0] ?? 0} → ${B.seen[k]?.[0] ?? 0} kez`, TOOK = 'neden: yol açıkken geri çıkardı';
  check('gerçek maçta kanattan daha çok geri çıkarma', B.val('geri çıkarma/maç') > A.val('geri çıkarma/maç'), `${pair('geri çıkarma/maç')} (${many('geri çıkarma/maç')}), bütün kanat ${pair('geri çıkarma, bütün kanat/maç')} (${many('geri çıkarma, bütün kanat/maç')})`);
  check('gerçek maçta açık yolu eskisinden sık kullanır', B.val(TOOK) > A.val(TOOK), `${pc(A.val(TOOK))} → ${pc(B.val(TOOK))}, ${A.seen[TOOK]?.[1] ?? 0} ve ${B.seen[TOOK]?.[1] ?? 0} açık fırsatta`); check('iki direğe ortalar bitmedi', posts(B) > 0.6 * posts(A), `${posts(A).toFixed(2)} → ${posts(B).toFixed(2)}`); check('dar açıdan şut artmadı', B.val('dar açıdan şut/maç') <= A.val('dar açıdan şut/maç') + 0.1, pair('dar açıdan şut/maç'));
  check('evde kalan adam eksilmedi', B.val('evde kalan adam') > Math.max(2, A.val('evde kalan adam') - 0.3), pair('evde kalan adam')); check('ne gol yağmuru ne kuraklık', Math.abs(B.goals - A.goals) < Math.max(0.6, 0.4 * A.goals), `${A.goals.toFixed(2)} → ${B.goals.toFixed(2)}, yediği ${A.against.toFixed(2)} → ${B.against.toFixed(2)}`); check('aynı tohum aynı maç', twin.print === rows[again].print, 'iki kez');
  say('\n3. Değişmemesi gerekenler, adım adım'); for (const { name } of ALIKE) { const R = games.flatMap((j, i) => (j.mode.name === name ? [{ j, r: rows[i] }] : [])), pairs = R.filter(({ j }) => j.old).map(({ j, r }) => r.print === R.find((q) => !q.j.old && q.j.seed === j.seed)!.r.print); check(`${name}: eski sürümle aynı`, pairs.every(Boolean), `${pairs.filter(Boolean).length}/${pairs.length} maç`); }
  say(`\n${broken.length ? `${broken.length} SORUN: ${broken.join(', ')}` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken.length) process.exitCode = 1;
  const QA = new URL('../art/cache/qa/', import.meta.url); mkdirSync(QA, { recursive: true }); writeFileSync(new URL('lateback.log', QA), text.join('\n') + '\n');
}
