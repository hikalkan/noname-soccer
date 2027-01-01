// node tools/runs.ts [matches per rival] - what do the men without the ball do for the one who has it, and does a team stand the way its formation says?
// 1. whole matches of somebody at the keyboard on all three levels: open passes and how many of the eight arrows find one, runs and what becomes of them, who stays at home, what is there after winning the ball
// 2. the three formations: how they stand with and without the ball, that both sides and both ends are the same, that everybody finds his place, and that none of them is the only right one
// 3. what it costs
// Only men nobody plays are looked at. Every limit is checked; the exit code is 1 when one of them is broken.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { passTarget } from '../src/game/ai.ts';
import { F } from '../src/game/field.ts';
import { PASS } from '../src/game/passing.ts';
import { Sim, type Config } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, FORMS = ['4-4-2', '4-3-3', '3-5-2'] as const;
type Form = (typeof FORMS)[number];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// ------------------------------------------------------------------ hands
/** How many ticks somebody who knows his bar holds the button for a man D metres away: a pass has it full after 0.55 s, a throw and a keeper's hand measure their metres differently. Never shorter than a tap, never longer than the bar */
function held(k: 'pass' | 'through', D: number, by: 'foot' | 'throw' | 'hand') {
  const [near, far] = PASS.REACH[k], share = by === 'throw' ? (D - 7) / 15 : by === 'hand' ? (D - 13) / 17 : Math.log(D / near) / Math.log(far / near); return share <= 0 ? 5 : Math.min(33, Math.round((PASS.TAP + share * (1 - PASS.TAP)) * 33));
}
/** Somebody who watches the pitch: eight directions, looks up five times a second, plays the ball to whoever looks free from the stands, into the run of somebody who sprints, and shoots in front of goal. First he knows whom he means, then he presses: as long as it takes to that man, give or take two frames, and he keeps the arrow on him until he lets go. The ring that would tell him who gets it he does not ask. `calm` = he walks with the ball and waits for something to happen instead of running at them. `want` = the man he means */
function fan(s: Sim, I: Input, seed: number, side: 0 | 1 = 0, calm = false) {
  let r = seed * 7919 + 3, key: BtnName | '' = '', left = 0, next = 0, t = 0, n = 0, since = 0, off = 0; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647), out = { want: null as Pl | null, step() {
    const c = s.people.all[side === 0 ? 0 : s.people.all.length - 1], p = c.man, b = s.ball, d = s.dir[side], gx = s.goalX(side), dg = hyp(gx - p.x, p.z), set = s.set?.taker === p && s.set.ready, own = b.owner === p;
    const steer = (x: number, z: number) => { const l = hyp(x, z), a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4); I.mx = l > 0.5 ? Math.cos(a) : 0; I.mz = l > 0.5 ? Math.sin(a) : 0; }, press = (k: BtnName, ticks: number) => { key = k; left = ticks; next = t + ticks + 14; }, point = (q: Pl) => steer(q.x + q.vx * 0.3 - p.x, q.z + q.vz * 0.3 - p.z);
    const metres = (q: Pl) => hyp(q.x + q.vx * 0.3 - p.x, q.z + q.vz * 0.3 - p.z), long = (k: 'pass' | 'through', q: Pl) => held(k, metres(q), set && s.set!.kind === 'throwin' ? 'throw' : p.state === 'hold' ? 'hand' : 'foot');
    if (t % 6 === 0 && (key === 'pass' || key === 'through') && out.want && (own || set)) { point(out.want); left = Math.max(1, long(key, out.want) + off - (t - since)); }      // his eyes stay on him while he holds, and he lets go when it is enough for the distance that is left
    if (t % 12 === 0 && !key) {
      const foes = s.ps.filter((q) => q.team !== side && !q.off && q.idx), near = Math.min(...foes.map((q) => hyp(q.x - p.x, q.z - p.z))); I.sprint = own ? (!calm && near > 3) || dg < 28 : true;
      if (own || set) {
        const f = foes.sort((a, c) => hyp(a.x - p.x, a.z - p.z) - hyp(c.x - p.x, c.z - p.z))[0]; let x = (gx - d * 5 - p.x) / dg, z = (-p.z / dg) * (dg < 28 ? 1 : 0.2); if (near < 4 && (f.x - p.x) * d > -0.5) z += (p.z > f.z ? 1 : -1) * 0.8; steer(x, z);
        if (t < next || (own && p.ownT < 0.3)) { /* he has to see it first */ } else if (dg < 20) { press('shoot', 27 + (n++ % 3) * 2); steer(d * 0.4, n % 2 ? 1 : -1); }
        else {
          let best = -9, to: Pl | null = null; for (const q of s.mates(side)) { const dx = q.x - p.x, dz = q.z - p.z, D = hyp(dx, dz); if (q === p || !q.idx || D < 5 || D > 26) continue; let lane = 9, room = 9; for (const e of foes) { const u = Math.max(0.1, Math.min(1, ((e.x - p.x) * dx + (e.z - p.z) * dz) / (D * D))); lane = Math.min(lane, hyp(e.x - p.x - dx * u, e.z - p.z - dz * u) / (0.6 + u)); room = Math.min(room, hyp(e.x - q.x, e.z - q.z)); } const w = Math.min(lane, 2.4) + Math.min(room, 5) * 0.3 + dx * d * 0.07 + rnd() * 0.5; if (lane > 0.9 && w > best) { best = w; to = q; } }
          if (to && (set || best > (near < 2.4 ? 2 : near < 4 ? 3.2 : calm && p.ownT > 1.2 ? 3.6 : 4.1))) { const k = (to.x - p.x) * d > 8 && to.vx * d > 5 ? 'through' : 'pass'; point(to); out.want = to; since = t; off = Math.round(rnd() * 4 - 2); press(k, long(k, to) + off); } else if (set) { out.want = null; press('pass', 5); }
        }
      } else { const o = b.owner?.team === 1 - side ? 1.4 : 0, L = hyp(gx + b.x, b.z) || 1, x = b.x + b.vx * 0.3 - ((gx + b.x) / L) * o - p.x, z = b.z + b.vz * 0.3 - (b.z / L) * o - p.z; steer(x, z); if (o && t >= next && hyp(x, z) < 5) press('tackle', 30); }
    }
    for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } if (--left <= 0) key = ''; t++;
  } }; return out;
}
/** back after a goal, on after the break */
const usher = (s: Sim) => { if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); };

// ------------------------------------------------------------------ what is looked at
type Sums = Record<string, [number, number]>;
class Eye {
  sums: [Sums, Sums] = [{}, {}]; private s: Sim; private run: ({ t: number; x: number; z: number; end: number; asked: boolean } | null)[] = Array(22).fill(null); private way: number[][] = Array.from({ length: 22 }, () => []); private had = -1; private won = 0; private lost: { t: number; by: number; x: number } | null = null; /** `back` = it is the return of a one-two that began at `x`, `meant` = to the man he wanted */ private pass: { a: Pl; b: Pl; t: number; got: number; x: number; back: boolean; meant: boolean } | null = null;
  constructor(s: Sim) { this.s = s; }
  add(t: number, k: string, v: number | boolean = 1, n = 1) { const o = (this.sums[t][k] ??= [0, 0]); o[0] += +v; o[1] += n; }
  /** an open pass on the ground, the way boot and ball would really play it: seconds in hand over the quickest rival, less than 0.1 is a gamble */
  open(o: Pl, q: Pl) { const r = this.s.route(o, q); return r.air || r.m < 0.1 ? null : r; }
  /** what somebody sees who looks for a free man: nobody gets into the way of the ball and nobody is at his back */
  free(o: Pl, q: Pl) { const s = this.s, b = s.ball, D = hyp(q.x - b.x, q.z - b.z), f = 1 - 3 / D, foe = 1 - o.team; return D > 4.5 && D < 30 && !s.rules.beyond(q) && s.space(q.x, q.z, foe) > 2 && s.cut(b.x, b.z, b.x + (q.x + q.vx * 0.4 - b.x) * f, b.z + (q.z + q.vz * 0.4 - b.z) * f, s.ground(b.x, b.z, q.x, q.z).v, foe) > 0; }
  /** What is seen from the stands, without asking the boot: onside, 4 to 25 m away, no rival within 2.2 m of him and none within 1.65 m of the line to him */
  seen(o: Pl) {
    const s = this.s, t = o.team, d = s.dir[t], foes = s.mates(1 - t), way: number[] = []; let up = 0; if (s.tick % 12) return;
    for (const q of s.mates(t)) {
      const x = q.x - o.x, z = q.z - o.z, L = hyp(x, z); if (q === o || !q.idx || q.state !== 'move' || s.rules.beyond(q) || Math.abs(q.z) > 29 || L < 4 || L > 25) continue;
      if (foes.some((f) => { const X = f.x - o.x, Z = f.z - o.z, k = (X * x + Z * z) / (L * L); return hyp(f.x - q.x, f.z - q.z) < 2.2 || (k > 0.09 && k < 1 && hyp(X - x * k, Z - z * k) < 1.65); })) continue; way.push(Math.atan2(x, z)); if (x * d > 4.5) up++;
    }
    for (const k of ['gözle: ', ...(o.x * d > 10 ? ['gözle, rakip yarıda: '] : []), ...(o.x * d < -F.HX / 3 ? ['gözle, arkadan çıkarken: '] : []), ...(Math.abs(o.z) > 14 && o.x * d > 0 ? ['gözle, kanatta: '] : [])]) { this.add(t, k + 'öne boş adam', up > 0); this.add(t, k + 'iki ayrı yönde adam', way.some((a, i) => way.slice(i + 1).some((c) => Math.cos(a - c) < 0.71))); this.add(t, k + 'kimse yok', !way.length); }
  }
  look(E: Sim['events'], want: Pl | null) {
    const s = this.s, b = s.ball, o = b.owner, T = s.now, play = s.phase === 'play';
    for (const e of E) {
      if (e.e === 'kick' && (e.kind === 'pass' || e.kind === 'through')) { const t = e.p.team, to = b.target; if (to && to.team === t && to.idx) { const r = this.run[to.id]; if (r) r.asked = true; this.add(t, 'pas koşan adama', !!r); const P = this.pass, meant = !!t || want === to, back = !!P && !P.back /* there and back is one, to and fro is not three */ && P.b === e.p && P.a === to && T - P.t < 4; if (back) { this.add(t, 'verkaç dönüşü/maç', 1, 0); if (!t && meant) this.add(t, 'verkaç dönüşü, istenerek/maç', 1, 0); } this.pass = { a: e.p, b: to, t: T, got: -1, x: back ? P.x : e.p.x, back, meant }; if (!t && want) { const D = hyp(want.x - e.p.x, want.z - e.p.z); this.add(0, 'pas istenen adama gitti', to === want); this.add(0, `pas istenen adama gitti, ${D < 12 ? '12 m’den yakın' : D < 19 ? '12-19 m' : '19 m’den uzak'}`, to === want); } } }
      if (e.e === 'offside') this.add(e.team, 'ofsayt/maç', 1, 0); if (e.e === 'goal') this.add(e.team, 'gol/maç', 1, 0);
    }
    if (b.shot && b.shot.t < DT * 1.5) { const t = b.shot.by.team; this.add(t, 'şut/maç', 1, 0); if (this.lost && this.lost.by !== t && T - this.lost.t < 9 && this.lost.x > 0) this.add(1 - t, 'kaptırınca yenen kontra şutu/maç', 1, 0); }
    if (!play || !o) { if (!play) { this.run.fill(null); this.had = -1; this.lost = null; } }
    else {
      if (o.team !== this.had) { if (this.had >= 0) this.lost = { t: T, by: this.had, x: b.x * s.dir[this.had] }; this.had = o.team; this.won = T; }
      const P = this.pass; if (P && P.b !== o) this.pass = null;      // somebody else has it: no one-two any more
      else if (P) {
        if (P.got < 0) { P.got = T; if (P.back && P.meant) this.add(o.team, 'verkaç, kazanılan metre', (o.x - P.x) * s.dir[o.team]); }
        // The passer is looked at once, but the pass has to be remembered. It used to be thrown away here, so of the four seconds a return has only the first 0.6 on the ball counted: too few for anybody who looks up, chooses and holds the button as long as the distance takes
        if (T - P.got > 0.6) { if (P.a.idx && !s.who(P.a) && P.a.state === 'move') this.add(o.team, 'pastan sonra veren yine açık', !s.rules.beyond(P.a) && !!this.open(o, P.a)); P.got = Infinity; }
      }
    }
    const t = o?.team ?? b.lastTeam, d = s.dir[t];
    if (play) for (const p of s.ps) { // the runs
      const v = hyp(p.vx, p.vz), W = this.way[p.id]; W.push(v > 4.5 ? Math.atan2(p.vx, p.vz) : 9); if (W.length > 36) W.shift(); const free = p.team === t && p !== o && b.target !== p && p.idx && !p.off && !s.who(p) && p.state === 'move', r = this.run[p.id];
      if (free && T - this.won < 1.5) W.length = 0;      // everybody turns round when the ball has been won
      if (free && W.length === 36 && W[0] < 9 && W[35] < 9 && Math.abs(wrap(W[35] - W[0])) > 2.1) { this.add(t, 'koşarken geri dönme/dk', 1, 0); W.length = 0; }
      if (free) this.add(t, '_run', v > 6.4 && p.run); if (free && !r && v > 6.4 && p.run) this.run[p.id] = { t: T, x: p.x, z: p.z, end: T, asked: false };
      else if (r) { if (v > 5.4) r.end = T; if (!free || T - r.end > 0.35) { if (p.team === t && r.end - r.t > 0.5) { const S = s.space(p.x, p.z, 1 - p.team); this.add(t, 'koşu/dk', 1, 0); this.add(t, 'koşu pas aldı', r.asked || b.target === p || o === p); if (o && o.team === t && o !== p) { const L = this.open(o, p); this.add(t, 'koşunun sonunda pas açık ya da 4 m boşluk', !s.rules.beyond(p) && (!!L || S > 4)); } } this.run[p.id] = null; } }
    }
    if (play) for (const p of s.ps) { const r = s.slot[p.id]?.run; if (r && r.at === T) this.add(p.team, `başlayan koşu, ${r.way}/maç`, 1, 0); }
    if (!play || !o || !o.idx || o.state !== 'move') return; this.seen(o); if (s.tick % 6 === 0) this.add(t, '_dk', 0.1 / 60, 0);
    if (Math.abs(T - this.won - 1.5) < DT * 0.6) { this.add(t, 'topu kazandıktan 1.5 sn sonra açık pas', s.mates(t).filter((q) => q !== o && q.idx && !s.who(q) && !s.rules.beyond(q) && hyp(q.x - o.x, q.z - o.z) < 28 && hyp(q.x - o.x, q.z - o.z) > 4 && this.open(o, q)).length); this.add(t, 'o anda 16 m içinde arkadaş', s.mates(t).filter((q) => q !== o && q.idx && hyp(q.x - o.x, q.z - o.z) < 16).length); }
    if (s.tick % 12 || o.ownT < 0.25) return;
    const M = s.mates(t).filter((q) => q !== o && q.idx && !s.who(q) && q.state === 'move'), u = b.x * d, near = s.space(o.x, o.z, 1 - t), hot = near < 3, L = M.map((q) => ({ q, D: hyp(q.x - o.x, q.z - o.z), r: s.rules.beyond(q) ? null : this.open(o, q) })), clear = L.filter((x) => x.r && x.D > 4 && x.D < 30), good = clear.filter((x) => s.space(x.r!.x, x.r!.z, 1 - t) > 3);
    this.add(t, 'açık pas', clear.length); this.add(t, 'açık pas, alanda 3 m boşluk', good.length); this.add(t, 'öne açık pas', clear.filter((x) => (x.r!.x - o.x) * d > 4).length); if (hot) this.add(t, 'baskıda açık pas', clear.length); this.add(t, 'hiç açık pas yok', !clear.length); this.add(t, 'kısa ve uzun birlikte açık', clear.some((x) => x.D < 13) && clear.some((x) => x.D >= 13));
    const seen = M.filter((q) => this.free(o, q)); this.add(t, 'serbest adam', seen.length); this.add(t, 'serbest adam, ileride', seen.filter((q) => (q.x - o.x) * d > 4).length);
    const arrows = new Set<Pl>(); for (let k = 0; k < 8; k++) { const q = passTarget(s, o, Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4), 'pass', 14); if (q && clear.some((x) => x.q === q)) arrows.add(q); } this.add(t, 'oklarla seçilebilen açık adam', arrows.size);
    let same = 0, beyond = 0; for (let i = 0; i < M.length; i++) { if (s.rules.beyond(M[i], 0.3)) beyond++; for (let j = i + 1; j < M.length; j++) if (hyp(s.plan[M[i].id].x - s.plan[M[j].id].x, s.plan[M[i].id].z - s.plan[M[j].id].z) < 3.5) same++; } this.add(t, 'aynı noktaya giden çift', same); this.add(t, 'ofsaytta duran', beyond);
    const all = s.mates(t).filter((q) => q.idx), foe = s.mates(1 - t).filter((q) => q.idx); if (u > 5) { const back = all.filter((q) => q.x * d < u - 6).length, high = foe.filter((q) => q.x * d < u - 6).length; this.add(t, 'topun arkasında adam', back); this.add(t, 'arkada sayı üstünlüğü yok', back - high < 1); } this.add(t, 'son çizginin 3 m yakınında adam', M.filter((q) => u > 0 && q.x * d > s.rules.line(t) - 3).length);
    if (u > 33 && Math.abs(b.z) > 14) { const S = Math.sign(b.z); this.add(t, 'kanatta: ceza yayındaki adam açık', L.some((x) => x.r && s.slot[x.q.id]?.k === 'edge')); this.add(t, 'kanatta: ön direk', M.some((q) => q.x * d > Math.min(38, s.rules.line(t) - 3) && q.z * S > -1 && q.z * S < 8)); this.add(t, 'kanatta: arka direk', M.some((q) => q.x * d > Math.min(36, s.rules.line(t) - 3) && q.z * S <= -1 && q.z * S > -12)); this.add(t, 'kanatta: geriye açık çıkarma', clear.some((x) => x.r!.x * d < u - 1 && x.r!.x * d > 28 && Math.abs(x.r!.z) < 15)); }
  }
}

// ------------------------------------------------------------------ jobs for the workers
/** fan, calm = one person against the computer, shape = the computer against itself, duel = two people against each other */
interface Job { kind: 'fan' | 'calm' | 'shape' | 'duel'; level: number; rival: number; seed: number; games: number; forms?: [Form, Form] }
interface Out { sums: [Sums, Sums]; score: [number, number]; pts: [number, number]; shots: [number, number]; pass: number[]; ms: number; steps: number; games: number }
const merge = (a: Sums, b: Sums) => { for (const k in b) { const o = (a[k] ??= [0, 0]); o[0] += b[k][0]; o[1] += b[k][1]; } };
function play(j: Job): Out {
  const O: Out = { sums: [{}, {}], score: [0, 0], pts: [0, 0], shots: [0, 0], pass: [0, 0, 0, 0], ms: 0, steps: 0, games: j.games };
  for (let g = 0; g < j.games; g++) {
    const two = j.kind === 'duel', one = j.kind === 'fan' || j.kind === 'calm', cfg: Config = { half: 110, difficulty: j.level, seed: j.seed + g, human: one || two, style: STYLES[j.rival], formations: j.forms, seats: two ? [0, 1] : [0] };
    const s = new Sim(cfg, one ? [0.8, 0.8 + (j.level < 0.6 ? -0.05 : j.level > 0.85 ? 0.05 : 0)] : [0.8, 0.8]), I = [newInput(), newInput()], hands = [0, 1].map((i) => fan(s, I[i], j.seed * 3 + g * 2 + i, i as 0 | 1, j.kind === 'calm')), eye = new Eye(s); s.setPhase('kickoff');
    for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) {
      if (one || two) hands[0].step(); if (two) hands[1].step(); const a = performance.now(); s.step(DT, two ? I : I[0]); O.ms += performance.now() - a; O.steps++; const E = s.events.splice(0);
      if (one) eye.look(E, hands[0].want); else stand(s, eye); usher(s);
    }
    const [x, y] = s.score; O.score[0] += x; O.score[1] += y; O.pts[0] += x > y ? 1 : x === y ? 0.5 : 0; O.pts[1] += x < y ? 1 : x === y ? 0.5 : 0; for (const t of [0, 1]) { O.shots[t] += s.stats.shots[t]; O.pass[t] += s.stats.pass[t]; O.pass[2 + t] += s.stats.passOk[t]; merge(O.sums[t], eye.sums[t]); }
  }
  return O;
}
/** how a team stands, with the ball and without it */
function stand(s: Sim, eye: Eye) {
  const o = s.ball.owner; if (s.phase !== 'play' || s.tick % 15 || !o?.idx || s.now - s.wonAt < 4) return; for (const t of [0, 1] as const) {
    const att = o.team === t, d = s.dir[t], u = s.ball.x * d, M = s.mates(t).filter((p) => p.idx), x = M.map((p) => p.x * d).sort((a, b) => a - b), z = M.map((p) => p.z), add = (k: string, v: number) => eye.add(t, k, v); if (M.length < 10 || Math.abs(u) > 34) continue; const k = att ? 'hücum ' : 'savunma ';
    add(k + 'en', Math.max(...z) - Math.min(...z)); add(k + 'boy', x[9] - x[0]); add(k + 'son çizgide', x.filter((v) => v < (x[0] + x[1] + x[2]) / 3 + 5).length); add(k + 'göbekte', M.filter((p) => Math.abs(p.z) < 12 && p.x * d > x[2] + 4 && p.x * d < x[8] - 2).length); add(k + 'en önde üç', (x[7] + x[8] + x[9]) / 3 - u);
    if (att) { add(k + 'çizgide açık duran', M.filter((p) => Math.abs(p.z) > 20).length); add(k + 'ileride açık duran', M.filter((p) => Math.abs(p.z) > 18 && p.x * d > u + 4).length); }
    M.forEach((p) => { eye.add(t, `_${att ? 'a' : 'd'}${p.idx}x`, p.x * d - u); eye.add(t, `_${att ? 'a' : 'd'}${p.idx}z`, p.z * d); });
  }
}

// ------------------------------------------------------------------ the whole test
if (!isMainThread) parentPort!.on('message', (j: Job) => parentPort!.postMessage(play(j)));
else {
  const started = Date.now(), N = +(process.argv[2] ?? 12), broken: string[] = []; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(`${what} (${value})`); console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(70)} ${value}`); };
  const pool = async (jobs: Job[]) => { const out: Out[] = Array(jobs.length); let n = 0; await Promise.all(Array.from({ length: Math.max(1, Math.min(4, jobs.length, availableParallelism() - 2)) }, () => new Promise<void>((done, fail) => { const w = new Worker(new URL(import.meta.url)); let i = 0; const go = () => { if (n >= jobs.length) { void w.terminate(); done(); } else w.postMessage(jobs[(i = n++)]); }; w.on('error', fail); w.on('message', (r: Out) => { out[i] = r; go(); }); go(); }))); return out; };
  const total = (L: Out[]) => { const T: Out = { sums: [{}, {}], score: [0, 0], pts: [0, 0], shots: [0, 0], pass: [0, 0, 0, 0], ms: 0, steps: 0, games: 0 }; for (const o of L) { for (const t of [0, 1]) { merge(T.sums[t], o.sums[t]); T.score[t] += o.score[t]; T.pts[t] += o.pts[t]; T.shots[t] += o.shots[t]; } o.pass.forEach((v, i) => (T.pass[i] += v)); T.ms += o.ms; T.steps += o.steps; T.games += o.games; } return T; };
  const val = (T: Out, t: number, k: string) => { const o = T.sums[t][k]; return !o ? 0 : k.endsWith('/dk') ? o[0] / T.sums[t]._dk[0] : k.endsWith('/maç') ? o[0] / T.games : o[0] / (o[1] || 1); };

  const HANDS: [Job['kind'], number][] = [['fan', 0.45], ['fan', 0.76], ['fan', 0.95], ['calm', 0.76]], plain: [Form, Form] = ['4-4-2', '4-4-2'], jobs: Job[] = HANDS.flatMap(([kind, level]) => [1, 2, 3, 4].map((rival) => ({ kind, level, rival, seed: 4100 + rival * 100, games: N, forms: plain }))), res = await pool(jobs), by = HANDS.map(([k, l]) => total(res.filter((_, i) => jobs[i].level === l && jobs[i].kind === k)));
  console.log(`1. Klavyedeki biriyle maçlar (${4 * N}'er)`.padEnd(46), 'KOLAY  biz   cpu   ORTA  biz   cpu    ZOR  biz   cpu  ORTA, sabırlı'); const keys = [...new Set(by.flatMap((T) => T.sums.flatMap((o) => Object.keys(o))))].filter((k) => !k.startsWith('_')).sort((a, b) => a.localeCompare(b, 'tr'));
  for (const k of keys) console.log('  ' + k.padEnd(44), by.map((T) => [0, 1].map((t) => val(T, t, k).toFixed(2).padStart(6)).join('')).join('     '));
  console.log('  ' + 'puan payı, pas isabeti'.padEnd(44), by.map((T) => `${(T.pts[0] / T.games).toFixed(2).padStart(6)}  %${Math.round((100 * T.pass[2]) / T.pass[0])}/${Math.round((100 * T.pass[3]) / T.pass[1])}`).join('  '));
  const us = (k: string) => by.map((T) => val(T, 0, k)), low = (what: string, k: string, m: number) => check(what, Math.min(...us(k)) > m, `${us(k).map((v) => v.toFixed(2)).join(' / ')}, en az ${m}`), high = (what: string, k: string, m: number) => check(what, Math.max(...us(k)) < m, `${us(k).map((v) => v.toFixed(2)).join(' / ')}, en çok ${m}`);
  low('topu taşıyanın üçten fazla açık pası var', 'açık pas', 3.1); low('baskı altında da', 'baskıda açık pas', 3.05); high('seçeneksiz kaldığı an yok gibi', 'hiç açık pas yok', 0.03); low('oklar bu adamları bulur', 'oklarla seçilebilen açık adam', 2.7); low('öne de pas var', 'öne açık pas', 0.48); low('biri yakına gelirken biri uzakta açık', 'kısa ve uzun birlikte açık', 0.5);
  low('pas, istenen adama gider', 'pas istenen adama gitti', 0.74); low('pası veren yeniden açığa çıkar', 'pastan sonra veren yine açık', 0.75); low('verkaçın dönüşü olur, istenerek', 'verkaç dönüşü, istenerek/maç', 5); low('verkaç ileri götürür, metre', 'verkaç, kazanılan metre', 4); low('koşu boşa gitmez: sonunda pas ya da boşluk var', 'koşunun sonunda pas açık ya da 4 m boşluk', 0.7); high('iki adam aynı noktaya gitmez', 'aynı noktaya giden çift', 0.22);
  high('ofsaytta beklemezler', 'ofsaytta duran', 0.2); high('ofsayt bayrağı seyrek kalkar', 'ofsayt/maç', 0.9); low('kanattan ön direk', 'kanatta: ön direk', 0.75); low('kanattan arka direk', 'kanatta: arka direk', 0.75); low('geriden gelene çıkarma', 'kanatta: ceza yayındaki adam açık', 0.35); low('top öndeyken arkada adam kalır', 'topun arkasında adam', 3.4); high('kaptırınca yenen kontra', 'kaptırınca yenen kontra şutu/maç', 1.2); low('topu kazanınca yakında arkadaş var', 'o anda 16 m içinde arkadaş', 3.6);

  // ---- the formations
  const pairs = FORMS.flatMap((a) => FORMS.map((b) => [a, b] as [Form, Form])), J2: Job[] = pairs.flatMap((forms) => [0, 1, 2].map((i) => ({ kind: forms[0] === forms[1] && i === 2 ? 'shape' as const : 'duel' as const, level: 0.76, rival: 0, seed: 7000 + i * 50, games: forms[0] === forms[1] ? N : 2 * N, forms }))), R2 = await pool(J2);
  const T2 = FORMS.map((f) => { const T = total([]); J2.forEach((j, i) => { for (const t of [0, 1]) if (j.forms?.[t] === f) merge(T.sums[t], R2[i].sums[t]); }); return T; });
  console.log(`\n2. Dizilişler`.padEnd(32), FORMS.map((f) => (f + ' (P1 / P2)').padStart(20)).join('')); const k2 = [...new Set(T2.flatMap((T) => T.sums.flatMap((o) => Object.keys(o))))].filter((k) => !k.startsWith('_')).sort((a, b) => a.localeCompare(b, 'tr')); for (const k of k2) console.log('  ' + k.padEnd(30), T2.map((T) => `${val(T, 0, k).toFixed(1)} / ${val(T, 1, k).toFixed(1)}`.padStart(20)).join(''));
  for (const a of ['d', 'a']) FORMS.forEach((f, i) => console.log(`  ${f} ${a === 'd' ? 'savunma' : 'hücum  '} (topa göre ileri, sağa)  ` + Array.from({ length: 10 }, (_, n) => `${n + 1}:${[0, 1].map((m) => ((val(T2[i], 0, `_${a}${n + 1}${'xz'[m]}`) + val(T2[i], 1, `_${a}${n + 1}${'xz'[m]}`)) / 2).toFixed(0)).join(',')}`).join('  ')));
  const table = pairs.map((p) => total(R2.filter((_, i) => J2[i].kind === 'duel' && J2[i].forms === p))); console.log('  iki kişi karşı karşıya, P1 puan payı (gol)'); FORMS.forEach((f, i) => console.log(`    P1 ${f}  ` + FORMS.map((g, k) => { const T = table[i * 3 + k]; return `${g}: ${(T.pts[0] / T.games).toFixed(2)} (${T.score.map((v) => (v / T.games).toFixed(1)).join('-')})`; }).join('   ')));
  const [A, B, C] = T2, both = (T: Out, k: string) => (val(T, 0, k) + val(T, 1, k)) / 2, three = (k: string) => T2.map((T) => both(T, k).toFixed(1)).join(' / ');
  check('hepsi sahanın enini kullanır', T2.every((T) => both(T, 'hücum en') > 42), three('hücum en')); check('4-3-3: kanat forvetleri önde ve açıkta, önde üç kişi', both(B, 'hücum ileride açık duran') > both(A, 'hücum ileride açık duran') + 0.15 && both(B, 'hücum en önde üç') > both(A, 'hücum en önde üç') + 0.3, `${three('hücum ileride açık duran')}, ${three('hücum en önde üç')}`);
  check('3-5-2: hücumda evde üç, savunmada son çizgide beş kişi', both(C, 'hücum son çizgide') > both(A, 'hücum son çizgide') + 0.6 && both(C, 'savunma son çizgide') > both(A, 'savunma son çizgide') + 0.4, `${three('hücum son çizgide')}, ${three('savunma son çizgide')}`); check('üçlü orta saha göbekte daha kalabalık', Math.min(both(B, 'savunma göbekte'), both(C, 'savunma göbekte')) > both(A, 'savunma göbekte') + 0.15, three('savunma göbekte'));
  const off = Math.max(...T2.flatMap((T) => k2.map((k) => Math.abs(val(T, 0, k) - val(T, 1, k))))); check('iki taraf aynı durur', off < 0.8, `en büyük fark ${off.toFixed(2)}`);
  const share = (i: number, k: number) => { const a = table[i * 3 + k], b = table[k * 3 + i]; return (a.pts[0] + b.pts[1]) / (a.games + b.games); }, duel = [[0, 1], [0, 2], [1, 2]].map(([i, k]) => share(i, k)), first = table.reduce((n, T) => n + T.pts[0], 0) / table.reduce((n, T) => n + T.games, 0);
  check('hiçbir diziliş tek doğru değil', duel.every((v) => v > 0.38 && v < 0.62), `442-433 ${duel[0].toFixed(2)}, 442-352 ${duel[1].toFixed(2)}, 433-352 ${duel[2].toFixed(2)}`); check('iki kişide taraf avantajı yok', Math.abs(first - 0.5) < 0.06, `P1 puan payı ${first.toFixed(2)}`);

  // ---- where everybody stands at a restart, whatever the two formations are
  console.log('\n3. Duran toplar, tekrar ve hız'); const bad: Record<string, string[]> = { sayı: [], saha: [], 'üst üste': [], mesafe: [], santra: [], korner: [] }; let looked = 0, tight = 9;
  for (const forms of pairs) for (const team of [0, 1] as const) {
    const at = (kind: string) => `${forms.join('/')} ${kind} ${team}`, fresh = () => { const s = new Sim({ half: 110, difficulty: 0.76, seed: 5, human: false, style: STYLES[0], formations: forms }, [0.8, 0.8]); s.setPhase('kickoff'); return s; };
    const look = (s: Sim, kind: string, away: number) => { looked++; const b = s.ball, P = s.ps.filter((p) => !p.off); for (const p of P) { if (Math.abs(p.x) > F.HX + 3 || Math.abs(p.z) > F.HZ + 3) bad.saha.push(at(kind)); if (p.team !== team && p.idx && hyp(p.x - b.x, p.z - b.z) < away) bad.mesafe.push(at(kind)); for (const q of P) if (q.id > p.id && q !== s.set!.taker && p !== s.set!.taker) { const D = hyp(p.x - q.x, p.z - q.z); tight = Math.min(tight, D); if (D < 0.3) bad['üst üste'].push(`${at(kind)} ${p.team}:${p.idx}-${q.team}:${q.idx}`); } } };
    const k = fresh(); for (const t of [0, 1] as const) { const M = k.mates(t); if (M[0].role !== 'GK' || (['DF', 'MF', 'FW'] as const).some((r, i) => M.filter((p) => p.role === r).length !== +forms[t].split('-')[i])) bad.sayı.push(`${forms[t]} ${t}`); }
    k.placeKickoff(team); look(k, 'santra', 9.1); if (k.ps.some((p) => p.x * k.dir[p.team] > 0.01)) bad.santra.push(at('santra'));
    for (const [kind, x, z] of [['corner', F.HX - 0.35, F.HZ - 0.35], ['corner', F.HX - 0.35, 0.35 - F.HZ], ['freekick', 30, 9], ['freekick', 24, -3], ['freekick', -5, 20], ['goalkick', F.SIXX - F.HX, 3.6]] as const) {
      const s = fresh(); s.setPhase('play'); const d = s.dir[team]; s.dead(kind, team, x * d, z); for (let i = 0; i < 400 && !s.set?.ready; i++) s.step(DT, newInput()); if (!s.set?.ready) { bad.mesafe.push(at(kind + ' başlamadı')); continue; }
      look(s, kind, kind === 'goalkick' ? 0 : 9.05); if (kind === 'corner' && s.mates(team).filter((p) => p.idx && p.x * d < 20).length !== 3) bad.korner.push(at(kind));
    }
  }
  for (const [k, what] of [['sayı', 'kaleci kaleci, hatlar dizilişin adındaki kadar'], ['saha', 'herkes sahada'], ['üst üste', 'kimse kimsenin üstünde değil'], ['mesafe', 'rakip 9,15 m uzakta'], ['santra', 'santrada herkes kendi yarısında'], ['korner', 'kornerde üç kişi evde']] as const) check(what, !bad[k].length, bad[k].length ? `${bad[k].length}: ${bad[k].slice(0, 4).join(', ')}` : `${looked} yerleşim${k === 'üst üste' ? `, en yakın ${tight.toFixed(2)} m` : ''}`);

  // ---- the same seed gives the same match, no formation given is 4-4-2, and it stays cheap
  const twice: Job = { kind: 'fan', level: 0.76, rival: 2, seed: 99, games: 2, forms: ['3-5-2', '4-3-3'] }, print = (j: Job) => { const { ms, ...o } = play(j); return JSON.stringify(o); }; check('aynı tohum aynı maç', print(twice) === print(twice), '2 maç');
  check('diziliş verilmezse 4-4-2', print({ ...twice, forms: plain }) === print({ ...twice, forms: undefined }), '2 maç'); const cost = (1000 * total(res).ms) / total(res).steps; check('bir adım 60 Hz karesinin yüzde birinden kısa', cost < 160, `${cost.toFixed(0)} µs`);

  console.log(`\n${broken.length ? `${broken.length} sınır aşıldı: ${broken.join('; ')}` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s, ${new Date().toLocaleTimeString('tr')}`); if (broken.length) process.exitCode = 1;
}
