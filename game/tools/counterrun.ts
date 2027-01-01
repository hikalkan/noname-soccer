// node --experimental-transform-types tools/counterrun.ts - what becomes of the ball after the computer has won it, on other seeds than tools/fastbreak.ts and with more matches
// Every match is played twice from the same seed: with surge() = 0 in choices.ts, where nobody sees a break, and as it is. Looked at from outside: how a break ends, how the ball is lost, and balls in behind that follow one another.
import { registerHooks } from 'node:module';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { Rng } from '../src/core/math.ts';
import { look, xg } from '../src/game/chance.ts';
import { F } from '../src/game/field.ts';
import type { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, CPU = 1, hyp = Math.hypot, NAMES = ['ŞİMŞEK', 'TORMENTA', 'RONIN', 'FALKEN', 'SIMBA'], CALM = '?surge=0', LINE = 'export const surge = ';
/** metres from the middle where their last third begins, seconds a break lasts at most, and in which one ball in behind follows another */
const THIRD = 17, LASTS = 9, AGAIN = 4, SEED = 88000;
/** somebody at the keyboard or the computer against itself, level, matches per club */
const LEVELS: { name: string; human: boolean; level: number; n: number }[] = [{ name: 'ORTA', human: true, level: 0.76, n: 16 }, { name: 'ZOR', human: true, level: 0.95, n: 48 }, { name: 'cpu-cpu', human: false, level: 0.76, n: 40 }];
type Sums = Record<string, [number, number]>;
interface Job { row: number; rival: number; seed: number }

/** Somebody who watches the pitch: eight directions, looks up five times a second, plays it to whoever looks free, shoots in front of goal, and without the ball stays between man and goal */
function person(s: Sim, I: Input, seed: number) {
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

if (!isMainThread) {
  const { calm } = workerData as { calm: boolean }, tag = calm ? CALM : '';
  registerHooks({
    resolve: (name, from, next) => { const r = next(name, from); return from.parentURL?.endsWith(CALM) && r.url.includes('/src/game/') ? { ...r, url: r.url + CALM } : r; },
    load: (url, from, next) => { const r = next(url, from); if (!url.endsWith(`/choices.ts${CALM}`)) return r; const parts = String(r.source).split(LINE); if (parts.length !== 2) throw Error(`choices.ts: ${LINE}`); return { ...r, source: parts.join(`${LINE}() => 0; const _surge = `) }; },
  });
  const { Sim: Game } = (await import(`../src/game/sim.ts${tag}`)) as { Sim: typeof Sim };
  const play = ({ row, rival, seed }: Job) => {
    const { human, level } = LEVELS[row], sums: Sums = {}, add = (k: string, v: number | boolean = 1, n = 0) => { const o = (sums[k] ??= [0, 0]); o[0] += +v; o[1] += n; };
    const s = new Game({ half: 110, difficulty: level, seed, human, draw: true, style: STYLES[rival] }, human ? [0.8, 0.8 + (level > 0.85 ? 0.05 : 0)] : [0.8, 0.8]), I = newInput(), hand = person(s, I, seed); s.setPhase('kickoff');
    /** from winning the ball to losing it, `far` = how far up the pitch it has come */
    interface Ball { t: number; at: number; far: number; box: boolean; kick: { kind: string; to: Pl | null; got: boolean } | null; /** the last ball in behind */ deep: { at: number; to: Pl | null } | null; /** the one after it has come from the man who had just got it */ again: boolean }
    /** B = this time on the ball, D = the same as long as it counts as a break */
    let had = -1, B: Ball | null = null, D: Ball | null = null; /** as tools/fastbreak.ts has it: they are short of men at the back */
    const short = (o: Pl) => { const d = s.dir[o.team], u = s.ball.x * d; let own = 1, foes = 0; for (const q of s.ps) { if (!q.idx || q.off || q === o) continue; const x = q.x * d - u; if (q.team !== o.team) foes += +(x > 1); else own += +(x > -7); } return u > -38 && u < 14 && foes <= 5 && own >= foes - 1; };
    const over = (how: string, v = 0) => { // the break
      if (!D) return; const { far, box } = D, lost = how !== 'şut' && how !== 'süre' && how !== 'durdu'; D = null; add('kontra: son bölge', far > THIRD, 1); add('kontra: ceza sahası', box, 1); add('kontra: şut', how === 'şut', 1); add('kontra: beklenen gol', v, 1); add('kontra: şutsuz kayıp', lost, 1); add('kontra: son bölgesiz kayıp', lost && far <= THIRD, 1);
    };
    const end = (how: string, v = 0) => { over(how, v); if (!B) return; if (how !== 'şut') add(`top gider: ${how}`); if (B.far > THIRD) { add('son bölge/maç'); add('son bölgeden şut', how === 'şut', 1); } B = null; };
    for (let i = 0; i < 40000 && s.phase !== 'full'; i++) {
      if (human) hand(); s.step(DT, I); const b = s.ball, o = b.owner, T = s.now;
      if (s.phase !== 'play') { end('durdu'); had = -1; }
      else {
        for (const M of [B, D]) if (M &&(o?.team ?? b.lastTeam) === M.t) { M.far = Math.max(M.far, b.x * s.dir[M.t]); M.box ||= !!o && b.x * s.dir[M.t] > F.HX - F.BOXX && Math.abs(b.z) < F.BOXZ; }
        if (D && T - D.at > LASTS) over('süre');
        if (B) {
          if (o && B.kick && !B.kick.got && o.team === B.t) { B.kick.got = true; if (B.kick.kind === 'through') add('ara pası alındı'); }
          for (const e of s.events) if (e.e === 'kick' && e.p.team === B?.t) {
            if (b.shot) { const l = look(s, e.p), v = xg(l); add('şut/maç'); add('xG/maç', v); add('şut xG', v, 1); add('uzak şut/maç', l.dist > 22); add('umutsuz şut/maç', v < 0.04); end('şut', v); had = -2; break; }
            if (e.kind === 'through') { const near = s.space(e.p.x, e.p.z, 1 - B.t); add('ara pası'); B.again = B.deep?.to === e.p && T - B.deep.at < AGAIN; if (B.again) { add('ara pası, alan yeniden atar'); add('ara pası, alan boşken yeniden atar', near > 3); } B.deep = { at: T, to: b.target }; }
            B.kick = { kind: e.kind, to: b.target, got: false };
          }
          if (B && o && o.team !== B.t) {
            const K = B.kick, cut = !!K && !K.got; if (cut && K!.kind === 'through') { add('ara pası kesildi'); if (B.again) add('ara pası, alan yeniden atar, kesilir'); }
            end(cut ? `${K!.kind} kesildi` : 'ayağından');
          }
        }
        if (o && had !== o.team) { B = !human || o.team === CPU ? { t: o.team, at: T, far: -F.HX, box: false, kick: null, deep: null, again: false } : null; if (B && had >= 0 && o.idx && short(o)) { D = { ...B }; add('kontra/maç'); } had = o.team; }
      }
      s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    add('gol/maç', human ? s.score[1] : s.score[0] + s.score[1]); if (human) add('yediği gol/maç', s.score[0]); return sums;
  };
  parentPort!.on('message', (j: Job) => parentPort!.postMessage(play(j)));
} else {
  const t0 = Date.now(), jobs = LEVELS.flatMap(({ n }, row) => Array.from({ length: n }, (_, i) => NAMES.map((_, rival): Job => ({ row, rival, seed: SEED + rival * 1000 + i }))).flat());
  const pool = async (calm: boolean) => { const out: Sums[] = Array(jobs.length); let n = 0; await Promise.all(Array.from({ length: Math.max(1, Math.min(12, availableParallelism() - 2)) }, () => new Promise<void>((done, fail) => { const w = new Worker(new URL(import.meta.url), { workerData: { calm }, stderr: true }); let i = 0; const go = () => { if (n >= jobs.length) { void w.terminate(); done(); } else w.postMessage(jobs[(i = n++)]); }; w.on('error', fail); w.on('message', (r: Sums) => { out[i] = r; go(); }); go(); }))); return out; };
  const was = await pool(true), now = await pool(false), cols: [string, (j: Job) => boolean][] = [...LEVELS.map(({ name }, row): [string, (j: Job) => boolean] => [name, (j) => j.row === row]), ...NAMES.map((n, r): [string, (j: Job) => boolean] => [`Z ${n}`, (j) => LEVELS[j.row].name === 'ZOR' && j.rival === r])];
  const total = (res: Sums[], f: (j: Job) => boolean) => { const T: Sums = {}; let games = 0; res.forEach((S, i) => { if (!f(jobs[i])) return; games += LEVELS[jobs[i].row].human ? 1 : 2; for (const k in S) { const o = (T[k] ??= [0, 0]); o[0] += S[k][0]; o[1] += S[k][1]; } }); return (k: string) => (!T[k] ? 0 : T[k][0] / (T[k][1] || games)); };
  const sums = cols.map(([, f]) => [total(was, f), total(now, f)]), keys = [...new Set(now.flatMap((c) => Object.keys(c)))].sort((a, b) => a.localeCompare(b, 'tr'));
  console.log(`${'kontrasız → bugünkü'.padEnd(40)}${cols.map(([n]) => n.padStart(15)).join('')}`); for (const k of keys) console.log(k.padEnd(40) + sums.map(([a, b]) => `${a(k).toFixed(2)} → ${b(k).toFixed(2)}`.padStart(15)).join('')); console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
