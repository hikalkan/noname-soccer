// node tools/passspeed.ts - does a pass leave the boot as hard as the button was held, and does it still get there?
// 1. one man 4-40 m away, every length of press; 2. a rival in the line: along the turf, over him, or down in front of the man
// 3. directions: turned round, first time, hard passes that come in at an angle; 4. several men on offer; 5. the pass from the recorded match
// 6. whole matches: one person, two against each other, two together, somebody who only taps, the computer alone - pace, who gets it, what comes of it
//    - each of them played twice: as it is, and as it was when a lifted pass did not have to obey the bar
// Every limit is checked; the exit code is 1 when one of them is broken. Takes a few minutes
import { Rng } from '../src/core/math.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type KickKind, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** measured here on purpose, not imported from the game. Pace over the grass as it leaves the foot, m/s; a run-up at a dead ball gives a little more */
const LIMIT = { tap: 0.2, light: 17, hard: 25, runUp: 6, slack: 0.3, heel: 11, /** degrees between hips and ball, and what is hard */ turned: 60, strong: 12, /** metres */ sky: 4 };
const most = (power: number) => LIMIT.light + (LIMIT.hard - LIMIT.light) * Math.min(1, Math.max(0, (power - LIMIT.tap) / (1 - LIMIT.tap)));

let bad = 0;
const head = (t: string) => console.log('\n' + t), n1 = (x: number, w = 6) => x.toFixed(1).padStart(w);
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}${info === '' ? '' : `  (${info})`}`); };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), part = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, top = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0);
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };

// ------------------------------------------------------------------ one kick
interface Kick { p: Pl; to: Pl | null; kind: KickKind; power: number; v: number; air: boolean; /** degrees between his hips and the way it goes */ hips: number; heel: boolean; first: boolean; /** metres to the man it is for */ D: number }
const seen = (s: Sim, p: Pl, kind: KickKind, power: number): Kick => {
  const b = s.ball, t = b.target, k = p.kick;
  return { p, to: t, kind, power, v: hyp(b.vx, b.vz), air: b.vy > 1, hips: Math.abs(wrap(Math.atan2(b.vx, b.vz) - p.face)) * DEG, heel: !!k?.heel, first: !!k?.first, D: t ? hyp(t.x - b.x, t.z - b.z) : 0 };
};
const over = (k: Kick) => k.v > most(k.power) + LIMIT.slack, twisted = (k: Kick) => !k.heel && k.hips > LIMIT.turned && k.v > LIMIT.strong, heavy = (k: Kick) => k.heel && (k.v > LIMIT.heel + 0.01 || k.D > 10);

/** an empty pitch: everybody out of the way until he is put somewhere; our side attacks to the right */
class Pitch {
  s: Sim; I = newInput(); kicks: Kick[] = []; private used = new Set<Pl>();
  constructor(seed = 11) {
    const s = (this.s = new Sim({ half: 6000, difficulty: 0.76, seed, human: true }, [0.8, 0.8])); s.dir = [1, -1]; s.set = null; s.setPhase('play'); s.sinceKick = 1;
    for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx; q.x = q.team ? 49 : -49; q.z = 0; q.think = 1e9; } this.guard();
    const emit = s.emit.bind(s); s.emit = (e) => { emit(e); if (e.e === 'kick') this.kicks.push(seen(s, e.p, e.kind, e.power)); };
  }
  /** two of either side at their own corner flags: nobody is offside */
  private guard() { for (const t of [0, 1]) for (const i of [1, 4]) { const q = this.s.ps[t * 11 + i]; if (!this.used.has(q)) Object.assign(q, { off: false, x: t ? 48.5 : -48.5, z: i === 1 ? -31 : 31, vx: 0, vz: 0, state: 'move', cool: 9 }); } }
  /** man `idx` of side `t` at (x, z), looking `deg` degrees off the way to the right */
  put(t: Side, idx: number, x: number, z: number, deg = 0) { const p = this.s.ps[t * 11 + idx]; p.off = false; this.used.add(p); return Object.assign(p, { x, z, vx: 0, vz: 0, face: Math.PI / 2 - deg / DEG, cool: 0 }); }
  give(p: Pl) { const s = this.s; s.ball.owner = null; s.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); s.ball.lastTeam = p.team; s.gain(p); s.now += 1; s.ctrl = p; }
  /** it comes to him from `deg` degrees and still has `v` m/s when it is there */
  send(p: Pl, deg: number, v: number, from = 11) {
    const s = this.s, x = Math.cos(deg / DEG), z = Math.sin(deg / DEG), v0 = Math.sqrt(v * v + 2 * s.fric() * from);
    s.putBall(p.x + x * from, p.z + z * from); Object.assign(s.ball, { vx: -x * v0, vz: -z * v0, lastTeam: p.team, target: p }); s.sinceKick = 0; s.now += 1; s.ctrl = p;
  }
  /** `still` stay where they are until the ball is theirs */
  step(still: Pl[]) {
    const { s, I } = this; for (const q of still) if (s.ball.target !== q && s.ball.owner !== q) { q.state = 'move'; q.vx = q.vz = q.wx = q.wz = 0; }
    s.step(DT, I); this.guard(); for (const k of BTNS) I[k].pressed = I[k].released = false; s.events.length = 0;
  }
}
interface Played { K?: Kick; /** whom the ring showed */ ring: Pl | null; by: Pl | null; /** pace it has left when somebody has it */ end: number; /** highest point */ top: number }
/** hold the pass button for `ticks` steps with the arrow at `deg`, and wait until somebody has the ball or it lies still */
function press(P: Pitch, ticks: number, deg: number, still: Pl[] = []): Played {
  const { s, I } = P, p = s.ctrl, b = s.ball, out: Played = { ring: null, by: null, end: 0, top: 0 };
  for (let i = 0; i < 600; i++) {
    const on = !out.K; I.mx = on ? Math.cos(deg / DEG) : 0; I.mz = on ? Math.sin(deg / DEG) : 0; hold(I, 'pass', i < ticks); const v = hyp(b.vx, b.vz); P.step(still); if (i === ticks) out.ring = s.aimAt;
    if (!out.K) { out.K = P.kicks.find((q) => q.p === p); continue; }
    out.top = Math.max(out.top, b.y); if (b.owner || hyp(b.vx, b.vz) < 0.2) { out.by = b.owner; out.end = v; break; }
  }
  return out;
}
const who = (p: Pl | null | undefined) => (p ? (p.team ? 'r' : '') + p.idx : '-');

// ------------------------------------------------------------------
head('1. MESAFE VE BASIŞ  (tek arkadaş, yol açık; çıkış m/s, varış m/s, kimde)');
{
  const TICKS = [3, 6, 14, 22, 33]; let fast = 0, n = 0; const rise: boolean[] = [], lost: string[] = []; console.log('  uzaklık ' + TICKS.map((t) => `${(t * DT).toFixed(2)} s`.padStart(16)).join(''));
  for (const D of [4, 8, 12, 16, 20, 24, 28, 32, 36, 40]) {
    const row = TICKS.map((ticks) => { const P = new Pitch(), p = P.put(0, 7, -20, 0), q = P.put(0, 9, -20 + D, 0, 180); P.give(p); const r = press(P, ticks, 0, [q]); n++; if (!r.K || over(r.K)) fast++; if (r.by !== q) lost.push(`${D} m`); return r; });
    console.log(`  ${String(D).padStart(5)} m ` + row.map((r) => `${n1(r.K?.v ?? 0)} ${n1(r.end, 5)} ${who(r.by).padStart(3)}`.padStart(16)).join('')); rise.push(row.at(-1)!.K!.v > row[0].K!.v + 1.5);
  }
  check('basıştan hızlı pas yok', !fast, `${fast}/${n}`); check('uzun basış her uzaklıkta daha sert', rise.every(Boolean)); check('yol açıkken 40 metreye kadar arkadaş alır', !lost.length, `${n - lost.length}/${n} ${lost.join(' ')}`);
}

head('2. ARADA RAKİP  (çizgide ya da yarım metre yanında, yolun %30, %50 ve %70\'inde; oklar yalnız vuruşa kadar)');
{
  console.log('  uzaklık  basış   m/s orta / en çok   yerden / havadan   tepe m   bizde / rakipte / boşta'); let fast = 0, n = 0, aloft = 0, full = 0, kept = 0, sky = 0;
  for (const D of [10, 15, 20, 25, 30, 35]) for (const ticks of [4, 16, 33]) {
    const R: Played[] = []; for (const u of [0.3, 0.5, 0.7]) for (const side of [0, 0.5, -0.5]) { const P = new Pitch(20 + D), p = P.put(0, 7, -20, 0), q = P.put(0, 9, -20 + D, 0, 180); P.put(1, 6, -20 + D * u, side, 180); P.give(p); R.push(press(P, ticks, 0, [q])); }
    const v = R.map((r) => r.K?.v ?? 99), A = R.filter((r) => r.K?.air), ours = R.filter((r) => r.by?.team === 0).length, foe = R.filter((r) => r.by?.team).length;
    n += R.length; fast += R.filter((r) => !r.K || over(r.K)).length; aloft += A.length; sky = Math.max(sky, top(A.map((r) => r.top))); if (ticks === 33 && D >= 25) { full += R.length; kept += ours; }
    console.log(`  ${String(D).padStart(5)} m  ${(ticks * DT).toFixed(2)} s ${n1(mean(v), 8)} / ${n1(top(v), 4)} ${String(R.length - A.length).padStart(12)} / ${A.length} ${n1(mean(A.map((r) => r.top)), 14)} ${`${ours} / ${foe} / ${R.length - ours - foe}`.padStart(16)}`);
  }
  check('aşırtma da basıştan hızlı değil', !fast, `${fast}/${n}`); check('gerekince aşırtır, top gökte asılı kalmaz', aloft > n * 0.3 && sky < LIMIT.sky, `${aloft}/${n} havadan, en yüksek ${sky.toFixed(1)} m`);
  // a tap at a man far behind a rival is a poor idea and may be lost; who wants it over him holds the button
  check('uzağa, rakibin üstünden: dolu çubuk yeter', kept >= full * 0.6, `${kept}/${full} bizde`);
}

head('3. YÖN  (kısa basış, araya biri girmiş; çıkış m/s, kalça ile top arası)');
{
  const all: Kick[] = [], cell = ({ K }: Played) => { if (K) all.push(K); return `${n1(K?.v ?? 0)}${K?.heel ? 't' : K?.first ? '*' : K?.air ? 'a' : ' '}${(K?.hips ?? 0).toFixed(0).padStart(4)}°`.padStart(14); };
  const line = (from: number, v: number, deg: number, D: number) => { const P = new Pitch(30 + deg + v), x = Math.cos(deg / DEG), z = Math.sin(deg / DEG), p = P.put(0, 7, 0, 0, from), q = P.put(0, 9, x * D, z * D, deg + 180); P.put(1, 6, x * D * 0.55, z * D * 0.55, deg + 180); if (v) P.send(p, from, v); else P.give(p); return cell(press(P, 5, deg, [q])); };
  console.log('  topu ayağında: hedef 6 / 16 / 30 m, baktığı yönden'); for (const deg of [0, 45, 90, 120, 150, 180]) console.log(`  ${String(deg).padStart(13)}°` + [6, 16, 30].map((D) => line(0, 0, deg, D)).join(''));
  console.log('  top yolda, tuş önceden basılı (* = ilk dokunuş): hedef topun geldiği yönden 35 / 90 / 145 / 180° ötede, 16 ve 30 m'); for (const v of [9, 15, 21]) for (const from of [0, 90, 150]) console.log(`  ${v} m/s, ${String(from).padStart(3)}°`.padEnd(16) + [35, 90, 145, 180].flatMap((a) => [16, 30].map((D) => line(from, v, from + a, D))).join(''));
  check('hangi yöne olursa olsun basıştan hızlı değil', !all.some(over), `${all.filter(over).length}/${all.length}`); check('kalça dönmeden sert pas yok, topuk yakına ve yumuşak', !all.some(twisted) && !all.some(heavy), `kalça en çok ${top(all.filter((k) => !k.heel).map((k) => k.hips)).toFixed(0)}°`);
}

head('4. BİRDEN ÇOK ARKADAŞ');
{
  const ask = (ticks: number, men: [number, number, number][], foes: [number, number][] = []) => { const P = new Pitch(7), p = P.put(0, 7, 0, 0), q = men.map(([i, x, z]) => P.put(0, i, x, z, 180)); foes.forEach(([x, z], i) => P.put(1, 5 + i, x, z, 180)); P.give(p); const r = press(P, ticks, 0, q); return { ...r, i: r.K?.to?.idx ?? -1 }; };
  const near = ask(4, [[9, 10, 0], [8, 28, 1]]), far = ask(33, [[9, 10, 0], [8, 28, 1]]), only = ask(4, [[8, 30, 0]]), side = ask(4, [[9, 10, 4], [8, 30, 0]]), shut = ask(4, [[9, 13, 5], [8, 31, 0]], [[6, 0], [15, 0], [27, 0.5]]);
  check('kısa basış yakına, uzun basış uzağa', near.i === 9 && far.i === 8, `${near.i} / ${far.i}`); check('uzakta tek adam varsa o, ama kısa basışın gücüyle', only.i === 8 && !over(only.K!), `${only.K?.v.toFixed(1)} m/s`); check('yakındaki biraz yanda da olsa kısa basışta o', side.i === 9);
  check('uzaktakinin yolu kapalıysa yakındaki', shut.i === 9, shut.i); check('halka = topun gittiği', [near, far, only, side, shut].every((r) => r.ring === r.K?.to));
}

head('5. KAYITTAKİ PAS  (10 numara (8.5, 2.0) -> 5 numara (14.5, -29), basış 0.18; maçta 28.4 m/s çıkmıştı)');
{
  const R: Played[] = [], [x0, z0, x1, z1] = [8.48, 1.98, 14.45, -29], dx = x1 - x0, dz = z1 - z0, L = hyp(dx, dz);
  for (const u of [0.25, 0.45, 0.65, 0.85]) for (const side of [-1.5, 0, 1.5]) for (const face of [0, 90, 180]) { const P = new Pitch(60), p = P.put(0, 10, x0, z0, face), q = P.put(0, 5, x1, z1, 90); P.put(1, 6, x0 + dx * u + (dz / L) * side, z0 + dz * u - (dx / L) * side, 100); P.give(p); R.push(press(P, 6, Math.atan2(dz, dx) * DEG, [q])); }
  check('aynı basış artık şut gibi çıkmaz', R.every((r) => r.K && !over(r.K)), `${R.length} denemede en çok ${top(R.map((r) => r.K?.v ?? 0)).toFixed(1)} m/s, ${R.filter((r) => r.K?.air).length} aşırtma, ${R.filter((r) => r.by?.idx === 5 && !r.by.team).length} kez 5 numara aldı`);
}

// ------------------------------------------------------------------ whole matches
/** Somebody who looks up, picks a man and holds the button about as long as he is far away; now and then he only taps it. `taps` = he never does anything else, and only points forward. Everything goes through the buttons */
class Hand {
  I = newInput(); private R: Rng; private taps: boolean; private key: BtnName | '' = ''; private left = 0; private wait = 20; private way: [number, number] = [1, 0];
  constructor(seed: number, pad: boolean, taps: boolean) { this.R = new Rng(seed); this.I.holdThrough = pad; this.taps = taps; }
  step(s: Sim, team: Side, p: Pl) {
    const { I, R } = this, b = s.ball, d = s.dir[team], gx = s.goalX(team), own = b.owner === p || (s.set?.taker === p && s.set.ready), dg = hyp(gx - p.x, p.z), foe = s.space(p.x, p.z, 1 - team);
    const x = own ? gx - d * 4 - p.x : b.x + b.vx * 0.2 - p.x, z = own ? -p.z * (dg < 30 ? 1 : 0.2) : b.z + b.vz * 0.2 - p.z, on = hyp(x, z) > 0.5 ? 1 : 0, a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4), run: [number, number] = [Math.cos(a) * on, Math.sin(a) * on];
    this.wait--; if (--this.left < 0) this.key = '';
    if (!this.key && this.wait < 0) {
      if (own && dg < 21 && b.owner === p) this.go('shoot', R.int(14, 34));
      else if (own ? foe < (this.taps ? 2.4 : 4.5) || !!s.set || R.chance(0.02) : b.target === p && R.chance(0.03)) this.pass(s, team, p, run);
      else if (!own && b.owner && b.owner.team !== team && hyp(b.x - p.x, b.z - p.z) < 3.5 && R.chance(0.04)) this.go('tackle', R.int(3, 25));
    }
    [I.mx, I.mz] = this.key && this.key !== 'tackle' && this.key !== 'shoot' ? this.way : run; I.sprint = !own || foe > 3; for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
  /** to a man he can see, in one of the eight directions of the arrows */
  private pass(s: Sim, team: Side, p: Pl, run: [number, number]) {
    const R = this.R; if (this.taps) { this.way = run; this.go('pass', 7); return; } let best: Pl | null = null, bs = -1e9;
    for (const q of s.mates(team)) { const x = q.x - p.x, D = hyp(x, q.z - p.z); if (q === p || !q.idx || q.state !== 'move' || D < 4 || D > 36 || s.rules.beyond(q)) continue; const v = Math.min(6, s.space(q.x, q.z, 1 - team)) + ((x * s.dir[team]) / D) * 1.8 - Math.abs(D - 13) * 0.08 + R.range(0, 2.5); if (v > bs) { bs = v; best = q; } }
    if (!best) return; const D = hyp(best.x - p.x, best.z - p.z), a = Math.round(Math.atan2(best.z - p.z, best.x - p.x) / (Math.PI / 4)) * (Math.PI / 4), k = Math.min(1, Math.max(0, Math.log(D / 10) / 1.13));
    this.way = [Math.cos(a), Math.sin(a)]; this.go(R.pick(['pass', 'pass', 'pass', 'through', 'lob'] as const), R.chance(0.3) ? R.int(3, 7) : Math.max(3, Math.round((0.2 + 0.8 * k) * 33 + R.range(-4, 4))));
  }
  private go(k: BtnName, n: number) { this.key = k; this.left = n; this.wait = n + this.R.int(14, 40); }
}
interface Seen extends Kick { human: boolean; /** a restart */ dead: boolean; /** hips against the way it goes when he made up his mind */ turn: number; out: '' | 'ours' | 'theirs' | 'dead'; /** a person has asked for it, but when it was struck nobody played this man any more, or the other way about */ orphan: boolean }
interface Kind { name: string; seats: readonly Side[]; games: number; seed: number; taps?: boolean }
/** all passes of these matches; sum = shots, goals, passes, passes that arrived and moves of three passes of the sides that are looked at, shots = in each match */
function matches({ seats, games, seed, taps = false }: Kind) {
  const kicks: Seen[] = [], shots: number[] = [], sum = [0, 0, 0, 0, 0], human = seats.length > 0, sides = human ? [...new Set(seats)] : [0, 1];
  for (let g = 0; g < games; g++) {
    const s = new Sim({ half: 70, difficulty: [0.45, 0.62, 0.76, 0.95][g % 4], seed: seed + g, human, style: STYLES[g % 5], ...(human && { seats }) }, [0.8, 0.82]), hands = seats.map((_, i) => new Hand(seed * 3 + g * 7 + i, i === 1 || g % 2 === 1, taps)), idle = newInput(); s.wet = g % 3 === 2 ? 1 : 0;
    /** how he stood and whether a person played him when he began */ const began = new Map<Pl, { face: number; man: boolean }>(); let last: Seen | null = null, taker: Pl | null = null, held = false;
    const sent = s.people.sent.bind(s.people); s.people.sent = (p, to) => { held = !!s.who(p); sent(p, to); };      // the last moment before the next man takes over
    const emit = s.emit.bind(s); s.emit = (e) => {
      emit(e); if (e.e === 'chain' && e.n === 3) sum[4]++; if (e.e !== 'kick') return; if (last && !last.out) last.out = e.p.team === last.p.team ? 'ours' : 'theirs'; last = null; if (e.kind !== 'pass' && e.kind !== 'through') return;
      const B = began.get(e.p), b = s.ball; last = { ...seen(s, e.p, e.kind, e.power), human: !!B?.man, dead: taker === e.p, turn: Math.abs(wrap(Math.atan2(b.vx, b.vz) - (B?.face ?? e.p.face))) * DEG, out: '', orphan: !!B?.man !== held }; kicks.push(last);
    };
    s.setPhase('kickoff');
    for (let i = 0; i < 60 * 500 && s.phase !== 'full' && !s.so; i++) {
      taker = s.set?.taker ?? null; const face = s.ps.map((p) => p.face), men = s.people.all.map((c) => c.man); s.step(DT, human ? s.people.all.map((c, n) => hands[n].step(s, c.team, c.man)) : idle); s.events.length = 0;
      for (const p of s.ps) if (p.state !== 'kick' || p.kick?.done) began.delete(p); else if (!began.has(p)) began.set(p, { face: face[p.id], man: human && (men.includes(p) || !!s.who(p)) });
      const L = last as Seen | null, o = s.ball.owner; if (L && !L.out) L.out = o ? (o.team === L.p.team ? 'ours' : 'theirs') : s.phase !== 'play' && s.phase !== 'kickoff' ? 'dead' : '';
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    const one = sides.map((t) => s.stats.shots[t]).reduce((a, b) => a + b, 0); shots.push(one); sum[0] += one; for (const t of sides) [s.score[t], s.stats.pass[t], s.stats.passOk[t]].forEach((v, i) => (sum[i + 1] += v));
  }
  return { kicks, sum, shots };
}
/** the same matches as they were before: a lifted pass does not ask how long the button was held. Only in here, the game has no such switch */
function unbound<T>(run: () => T): T {
  const S = Sim.prototype as unknown as { carry(D: number, T: number, most: number): unknown; launch(x: number, y: number, z: number, T: number, most?: number): void }, { carry, launch } = S;
  S.carry = (D, T) => ({ t: T, d: D, by: T, v: 0 }); S.launch = function (x, y, z, T) { launch.call(this, x, y, z, T); };
  try { return run(); } finally { S.carry = carry; S.launch = launch; }
}
head('6. MAÇLAR  (oyunun içinden, yalnız tuşlarla; "önce" = aynı maçlar, havadan pasa sınır yokken)');
{
  /** the computer has no bar: nothing it passes leaves harder than a full one */
  const limit = (k: Seen) => (k.human && !k.heel ? most(k.power) : LIMIT.hard) + (k.dead ? LIMIT.runUp : 0) + LIMIT.slack, fast = (k: Seen) => k.v > limit(k), all: Seen[] = [], old: Seen[] = [], pc = (a: number, b: number) => (100 * a) / (b || 1);
  const line = (a: Seen[]) => { const v = a.map((k) => k.v); return `${String(a.length).padStart(5)} pas ${n1(mean(a.map((k) => k.D)), 5)} m   m/s orta ${n1(part(v, 0.5), 4)}  %95 ${n1(part(v, 0.95), 4)}  en çok ${n1(top(v), 4)}   havadan %${pc(a.filter((k) => k.air).length, a.length).toFixed(0).padEnd(3)} yerini bulan %${pc(a.filter((k) => k.out === 'ours').length, a.length).toFixed(0).padEnd(3)} fazla hızlı ${a.filter(fast).length}`; };
  const both = (name: string, now: string, was: string) => console.log(`  ${name.padEnd(29)} ${now}\n  ${'önce'.padStart(29)} ${was}`), passes = (name: string, a: Seen[], b: Seen[], of: (k: Seen) => boolean) => { const x = a.filter(of), y = b.filter(of); if (x.length || y.length) both(name, line(x), line(y)); };
  const spread = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2)) / (a.length || 1)); };
  let shots = 0, before = 0; const KINDS: Kind[] = [{ name: 'tek kişi', seats: [0], games: 144, seed: 100 }, { name: 'yalnız kısa basan', seats: [0], games: 96, seed: 900, taps: true }, { name: 'karşılıklı', seats: [0, 1], games: 72, seed: 300 }, { name: 'aynı takım', seats: [0, 0], games: 120, seed: 700 }, { name: 'bilgisayar', seats: [], games: 48, seed: 1100 }];
  for (const K of KINDS) {
    const N = matches(K), W = unbound(() => matches(K)), g = K.games, press = (lo: number, hi: number) => (k: Seen) => !k.dead && k.human && k.power > lo && k.power <= hi; all.push(...N.kicks); old.push(...W.kicks);
    passes(`${K.name}, kısa`, N.kicks, W.kicks, press(-1, 0.25)); passes(`${K.name}, orta`, N.kicks, W.kicks, press(0.25, 0.6)); passes(`${K.name}, uzun`, N.kicks, W.kicks, press(0.6, 2)); passes(`${K.name}, bilgisayar`, N.kicks, W.kicks, (k) => !k.dead && !k.human);
    const each = ({ sum, shots }: typeof N) => `${(sum[0] / g).toFixed(2)} ±${spread(shots).toFixed(2)} şut, ${(sum[1] / g).toFixed(2)} gol, ${(sum[2] / g).toFixed(1)} pas, %${pc(sum[3], sum[2]).toFixed(0)} isabet, ${(sum[4] / g).toFixed(1)} üçlü pas`; both(`${K.name}: maç başına`, each(N), each(W)); if (K.seats.length) { shots += N.sum[0]; before += W.sum[0]; }
  }
  passes('arkasına dönerek', all, old, (k) => !k.heel && k.turn > 120); passes('gelişine', all, old, (k) => k.first); passes('duran top', all, old, (k) => k.dead);
  const quick = all.filter(fast), heels = all.filter((k) => k.heel); check('hiçbir pas basıştan hızlı çıkmaz', !quick.length, `${quick.length}/${all.length}, havadan ${quick.filter((k) => k.air).length} ${quick.sort((a, b) => b.v - a.v).slice(0, 4).map((k) => `${k.kind} ${k.power.toFixed(2)} -> ${k.D.toFixed(0)} m ${k.v.toFixed(1)}`).join(', ')}`);
  const odd = all.filter((k) => !k.dead && twisted(k)).length, lost = all.filter((k) => k.orphan); check('kalça dönmeden sert pas yok', !odd, odd); check('topuk yakına ve yumuşak', !heels.some(heavy), `${heels.length} topuk, en çok ${top(heels.map((k) => k.v)).toFixed(1)} m/s, ${top(heels.map((k) => k.D)).toFixed(1)} m`);
  check('vuruş anında gücü hâlâ basan kişinin çubuğu belirler', !lost.length, `${lost.length} pas sahipsiz ${lost.slice(0, 4).map((k) => `${k.human ? 'kişi' : 'bilgisayar'} başladı, ${k.kind} ${k.power.toFixed(2)} ${k.v.toFixed(1)}${k.first ? ' gelişine' : ''}`).join(', ')}`); check('ataklar ölmez: kişilerin şutu öncekinin en az %80\'i', shots >= before * 0.8, `${shots} / ${before.toFixed(0)}`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
