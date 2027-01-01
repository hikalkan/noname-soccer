// node --experimental-transform-types tools/turnfirst.ts - he has played his first touch into space and then changes his mind: how long until he and the ball go the new way?
// Arrows and buttons alone, the real game (Sim, 1/60 s). The game as it was plays the same balls: for that its number is put back (`old`), and `against` proves that this is really the old game: `plain` has the old rule once more, on its own, and every step is held against it.
// 1. one man, one ball, two arrows  2. what may not have changed  3. how it is done: foot, body, turf  4. a rival, the line, a button  5. matches of somebody who changes his mind a lot
// Every limit is checked; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { FIRST, type Opening } from '../src/game/touch.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, NEVER = 90, LEG = 0.95, hyp = Math.hypot, at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), 0), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), pct = (n: number, of: number) => (100 * n) / (of || 1);
let bad = 0; const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); }, head = (s: string) => console.log(`\n${s}`);
/** the old game: once he had played it he did not change his mind before he had caught up with it */
const old = <T>(run: () => T): T => { const mind = FIRST.MIND; FIRST.MIND = 9; try { return run(); } finally { FIRST.MIND = mind; } };
class Print { h = 2166136261; add(...X: number[]) { for (const x of X) this.h = Math.imul(this.h ^ (Math.round(x * 1e6) | 0), 16777619) >>> 0; } get text() { return this.h.toString(36); } }
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };

// ---------------------------------------------------------------- one man, one ball, two arrows
interface Case {
  /** where it comes from, degrees to the left of his way to goal, and m/s when it is there */ from: number; v: number; /** m/s he runs to goal meanwhile */ run: number;
  /** his arrow, degrees to the left of the way to goal, and how far he turns it so many steps after the contact; -9 = he has held the new one all along */ way: number; turn: number; after: number; E?: boolean;
  end: 1 | -1; man: number; seed: number; /** height, and metres off the middle of the pitch */ y?: number; z?: number; /** a rival the computer leads: metres from him, degrees */ foe?: [number, number]; /** a button goes down so many steps after the arrow has turned */ key?: [BtnName, number];
}
interface Turned {
  got: boolean; /** steps from the new arrow, or from the contact when that is later, until he runs the new way and has the ball with him */ go: number; /** steps meanwhile in which it rolls within a leg's length, nobody touches it and he does not get away */ idle: number;
  /** metres it still goes the old way, and the furthest it gets from him */ over: number; gap: number; /** m/s2 it is given where no leg gets, slowing down does not count */ pull: number; /** the most one step changes its way at his foot, and his own, m/s */ foot: number; body: number; /** metres it goes in one step */ leap: number;
  kept: boolean; out: boolean; /** 1.5 s later his side still has it */ ours: boolean; /** steps from the button to the kick */ kick: number;
}
let print = new Print();
function take(c: Case): Turned {
  const S = new Sim({ half: 6000, difficulty: 0.76, seed: c.seed, human: true }, [0.8, 0.8]), I = newInput(), b = S.ball, p = S.ps[c.man]; S.dir = [c.end, c.end > 0 ? -1 : 1]; S.set = null; S.setPhase('play'); S.now = S.sinceKick = 1; S.tick = 4; S.refs.forEach((r) => { r.z = 45; });
  for (const q of S.ps) { S.resetTo(q); const stays = !q.idx || q === p || q.idx === 2 || q.idx === 6; Object.assign(q, { off: !stays, x: c.end * (q.team ? 48 : -48), z: q.idx ? (q.idx === 2 ? 30 : -30) : 0, think: 1e9 }); }
  const goal = (Math.PI / 2) * c.end, a = goal + c.from / DEG, far = 12, slows = S.fric(), v0 = Math.sqrt(c.v * c.v + 2 * slows * far), T = c.y ? far / c.v : (v0 - c.v) / slows; Object.assign(p, { off: false, x: -14 * c.end, z: c.z ?? 0, face: c.run ? goal : a, vx: c.end * c.run, vz: 0 }); S.ctrl = p;
  const X = p.x + c.end * c.run * T; Object.assign(b, { owner: null, x: X + Math.sin(a) * far, z: p.z + Math.cos(a) * far, y: F.BALL, vx: -Math.sin(a) * v0, vz: -Math.cos(a) * v0, vy: 0, last: S.ps[6], lastTeam: 0, target: p }); if (c.y) { b.y = 0.6; (S as any).launch(X, c.y, p.z, T); }
  if (c.key) Object.assign(S.ps[8], { off: false, x: X - c.end * 14, z: p.z + 3, face: goal }); if (c.foe) { const h = goal + c.foe[1] / DEG; Object.assign(S.ps[14], { off: false, x: X + Math.sin(h) * c.foe[0], z: p.z + Math.cos(h) * c.foe[0], face: h + Math.PI, think: 0, cool: 0 }); }
  const first = goal + c.way / DEG, next = first + c.turn / DEG, ox = Math.sin(first), oz = Math.cos(first), nx = Math.sin(next), nz = Math.cos(next), out: Turned = { got: false, go: NEVER, idle: 0, over: 0, gap: 0, pull: 0, foot: 0, body: 0, leap: 0, kept: true, out: false, ours: false, kick: NEVER }; let t = -1, x0 = 0, z0 = 0, begun = false;
  for (let i = 0; i < 260 && t < 90 + Math.max(0, c.after) && !out.out; i++) {
    const { x, z, vx, vz } = b, ux = p.vx, uz = p.vz, up = !!S.soft, since = t - Math.max(0, c.after), on = c.after < 0 || (t >= 0 && since >= 0); I.mx = on ? nx : ox; I.mz = on ? nz : oz; I.sprint = !!c.E; if (c.key) hold(I, c.key[0], on && since >= c.key[1] && since < c.key[1] + 4); if (on && t >= 0 && !begun) { begun = true; x0 = b.x; z0 = b.z; }
    S.step(DT, I); for (const e of S.events.splice(0)) if (e.e === 'kick' && e.p === p && out.kick === NEVER && c.key) out.kick = since - c.key[1] + 1; print.add(b.x, b.z, b.vx, b.vz, p.x, p.z, p.face); if (S.phase !== 'play') out.out = true;
    if (t < 0) { if (b.owner === p) { t = 0; out.got = true; } continue; } t++; if (!begun) continue; if (b.owner !== p) { if (out.kick === NEVER) out.kept = false; continue; } if (p.state !== 'move') continue;
    const dx = b.x - p.x, dz = b.z - p.z, gap = hyp(dx, dz), along = p.vx * nx + p.vz * nz, v = hyp(vx, vz) || 1, al = (b.vx * vx + b.vz * vz) / v; if (gap > 1) out.pull = Math.max(out.pull, hyp(Math.max(0, al - v), (b.vx * vz - b.vz * vx) / v) / DT); else out.foot = Math.max(out.foot, hyp(b.vx - vx, b.vz - vz));
    out.body = Math.max(out.body, hyp(p.vx - ux, p.vz - uz)); out.leap = Math.max(out.leap, hyp(b.x - x, b.z - z)); out.gap = Math.max(out.gap, gap); out.over = Math.max(out.over, (b.x - x0) * ox + (b.z - z0) * oz);
    if (out.go < NEVER) continue; if (S.opening && !up && S.opening.t > FIRST.LEAVES + DT && gap < LEG && along < 1) out.idle++; if (along > 2.5 && along > 0.82 * hyp(p.vx, p.vz) && gap < 1.6) out.go = since + 1;
  }
  out.ours = (b.owner?.team ?? b.lastTeam) === 0; return out;
}
/** the same turn out of an ordinary run with the ball, `wait` steps old: the most a foot does to it in one step, m/s */
function ordinary(turn: number, E: boolean, wait: number): number {
  const S = new Sim({ half: 6000, difficulty: 0.76, seed: 11, human: true }, [0.8, 0.8]), I = newInput(), b = S.ball, p = S.ps[9]; S.dir = [1, -1]; S.set = null; S.setPhase('play'); for (const q of S.ps) { S.resetTo(q); Object.assign(q, { off: !!q.idx && q !== p, x: q.team ? 48 : -48, z: 0, think: 1e9 }); }
  Object.assign(p, { x: -25, z: 0, face: Math.PI / 2 }); S.ctrl = p; S.putBall(-24.5, 0); S.sinceKick = 1; S.gain(p); S.now = 1; let m = 0;
  for (let i = 0; i < wait + 60; i++) { const a = i < wait ? 0 : turn / DEG, { vx, vz } = b, near = hyp(b.x - p.x, b.z - p.z) < 1; I.mx = Math.cos(a); I.mz = Math.sin(a); I.sprint = E; S.step(DT, I); if (i >= wait && near) m = Math.max(m, hyp(b.vx - vx, b.vz - vz)); } return m;
}

/** What the old game makes of one step between his first touch and the second, before it has made it: the way he is told to run, the ball, and whether that is still on its own. Written down here on purpose and with numbers of its own, nothing of it comes from touch.ts: whoever changes something there does not change it here.
 *  He never asks where the arrow points by now: that is all the old game was. How the first touch itself sends the ball off is not its affair, both games have that in common (see receive.ts), and so is `beside`: a ball that rolls beside him or behind him within a leg's length and does not get away is his after 0.7 s. That rule is younger than the old game, so it is counted */
function plain(S: Sim, o: Pl, T: Opening, dt: number) {
  const b = S.ball, c = S.who(o)!, s = S.stood[o.id] /* he has made his step by now, the arrows were asked before it */, t = T.t + dt, part = (from: number, to: number, x: number) => { const u = Math.min(1, Math.max(0, (x - from) / (to - from))); return u * u * (3 - 2 * u); };
  const dx = b.x + b.vx * 0.12 - s.x, dz = b.z + b.vz * 0.12 - s.z, l = hyp(dx, dz) || 1, w = hyp(c.mx, c.mz) < 0.2 ? 1 : part(0.5, 1.05, hyp(b.x - s.x, b.z - s.z));
  const v0 = hyp(b.vx, b.vz), left = b.y <= 0.145 && v0 > 0 ? Math.max(0, 1 - (3.2 * dt) / v0) : 1 /* dry turf, and none of it in the air */, vx = b.vx * left, vz = b.vz * left, x = b.x + vx * dt, z = b.z + vz * dt;
  const rx = x - o.x, rz = z - o.z, ux = vx - o.vx, uz = vz - o.vz, sp = hyp(vx, vz) || 1, gap = hyp(rx, rz), ahead = (rx * vx + rz * vz) / sp, gains = (ux * vx + uz * vz) / sp > 1, lets = T.past && !o.run /* it came after him and he does not sprint: he lets it run on */;
  const beside = t >= 0.7 && t < 1.1 && gap > 0.7 && gap <= 0.95 && ahead < 0 && !gains, free = t < 1.1 && !beside && (t < 0.1 || gap > 0.7 || (!c.charging && (ahead < (lets ? 0.3 : 0) ? gains : !lets && ux * rx + uz * rz > 0)));
  return { to: [c.mx + (dx / l - c.mx) * w, c.mz + (dz / l - c.mz) * w, x, z, vx, vz], free, beside };
}
/** Plays these balls and holds every such step of the game against `plain`: how many steps, in how many balls it does something else, by how much at most, and how many balls the younger rule has ended. Every step begins where the game is, so nothing adds up and nothing makes up for anything */
function against(C: Case[]) {
  const game = Sim.prototype as any, { rollOn } = game, out = { steps: 0, other: 0, off: 0, beside: 0 }; let other = false, beside = false;
  game.rollOn = function (this: Sim, o: Pl, T: Opening, dt: number) {
    const q = plain(this, o, T, dt), b = this.ball; rollOn.call(this, o, T, dt); const off = most([o.wx, o.wz, b.x, b.z, b.vx, b.vz].map((x, i) => Math.abs(x - q.to[i])));
    out.steps++; out.off = Math.max(out.off, off); if (!(off < 1e-9) || !!this.opening !== q.free || this.dr.sole /* nobody put his sole on it then */) other = true; if (q.beside) beside = true;
  };
  try { for (const c of C) { other = beside = false; take(c); if (other) out.other++; if (beside) out.beside++; } } finally { game.rollOn = rollOn; } return out;
}

type Pair = { c: Case; a: Turned; b: Turned }; const both = (C: Case[]): Pair[] => { const a = old(() => C.map(take)), b = C.map(take); return C.map((c, i) => ({ c, a: a[i], b: b[i] })).filter((q) => q.a.got && q.b.got); };
/** the same thing for three men, both goals and both hands */
const each = (o: Partial<Case>, after: number[], v = [10, 14]): Case[] => { const L: Case[] = []; for (const n of after) for (const w of v) for (const man of [7, 9, 10]) for (const end of [1, -1] as const) for (const hand of [1, -1]) { const c = { from: 180, run: 0, way: 90, turn: 180, ...o }, z = (o.z ?? 0) * hand * end; L.push({ ...c, v: w, after: n, man, end, z, from: c.from * hand, way: c.way * hand, turn: c.turn * hand, seed: 40 + (L.length >> 2) }); } return L; };
const two = (L: Pair[], g: (t: Turned) => number, u = 0.5, d = 0) => `${at(L.map((q) => g(q.a)), u).toFixed(d)} -> ${at(L.map((q) => g(q.b)), u).toFixed(d)}`.padStart(d ? 14 : 9), top = (L: Pair[], g: (t: Turned) => number) => most(L.map((q) => g(q.b))), mid = (L: Pair[], g: (t: Turned) => number) => at(L.map((q) => g(q.b)), 0.5);
const row = (name: string, L: Pair[]) => { console.log(`  ${name.padEnd(30)} ${String(L.length).padStart(4)}  ${two(L, (t) => t.go)}  ${two(L, (t) => t.go, 1)}  ${two(L, (t) => t.idle, 1)}  ${two(L, (t) => t.over, 0.5, 2)}  ${two(L, (t) => t.gap, 0.95, 2)}  ${two(L, (t) => t.foot, 1, 1)}  ${two(L, (t) => t.pull, 1, 1)}`); return L; };

head('1. OK, TOPA DOKUNDUKTAN SONRA DÖNER  (kare, 60 Hz; iki kale, iki yan, üç adam; eski -> yeni)'); console.log(`  ${''.padEnd(30)}    n  yeni yola  en geç     kilitli    taşar m         uzak %95 m      ayak m/s        uzaktan m/s²`);
const before = row('ters ok baştan basılı', both(each({}, [-9]))), back = [1, 2, 4, 6, 9, 12, 18, 24].map((n) => row(`180°, ${n} kare sonra`, both(each({}, [n])))), LATE = [2, 4, 6, 9];
const bend = [false, true].map((E) => row(`45°${E ? ', E' : ''}`, both(each({ turn: 45, E }, LATE)))), side = [90, 135].map((turn) => row(`${turn}°`, both(each({ turn }, LATE)))), dash = [90, 135, 180].map((turn) => row(`${turn}°, E`, both(each({ turn, E: true }, LATE))));
const jog = row('koşarken 180°', both(each({ from: 0, way: 0, run: 5.8 }, [2, 6]))), fast = row('deparda 180°, E', both(each({ from: 0, way: 0, run: 8.2, E: true }, [2, 6]))), after = [5.8, 8.2].map((run) => row(`arkadan akan top, ${run} m/s${run > 7 ? ', E' : ''}`, both(each({ from: 170, way: 0, run, E: run > 7 }, [2, 6], [14, 18]))));
const hard = row('sert pas, 21 m/s', both(each({}, LATE, [21]))), high = row('göğüsten, 180°', both(each({ y: 0.9 }, LATE, [10])));
{
  const early = back.slice(0, 6).flat(), all = [...early, ...side.flat(), ...dash.flat(), ...jog, ...fast, ...after.flat(), ...hard];
  ok('dokunuştan sonra dönen, baştan dönmüş olandan en çok 10 kare geç', top(early, (t) => t.go) <= top(before, (t) => t.go) + 10, `${top(before, (t) => t.go)} / ${top(early, (t) => t.go)} kare`); ok('top bacak boyundayken kimse takılı kalmaz', top([...all, ...high], (t) => t.idle) === 0 && most(early.map((q) => q.a.idle)) > 25, `en uzun ${most([...all, ...high].map((q) => q.a.idle))} -> ${top([...all, ...high], (t) => t.idle)} kare`);
  ok('E ile de, sert ya da arkadan gelen topla da yarım saniyede yeni yolda', top(all, (t) => t.go) <= 30, `en geç ${top(all, (t) => t.go)} kare`); ok('top eski yöne en çok bir adım taşar', at(early.map((q) => q.b.over), 1) < 0.6 && top([...side.flat(), ...dash.flat()], (t) => t.over) < 0.8, `${top(early, (t) => t.over).toFixed(2)} m, E ile ${top(dash.flat(), (t) => t.over).toFixed(2)} m`);
  ok('bedava değil: koşan durandan, depardaki koşandan geç döner', mid(jog, (t) => t.go) >= mid(early, (t) => t.go) + 4 && mid(after[1], (t) => t.go) > mid(after[0], (t) => t.go), `${mid(early, (t) => t.go)} / ${mid(jog, (t) => t.go)}, arkadan ${mid(after[0], (t) => t.go)} / ${mid(after[1], (t) => t.go)} kare`); ok('havadaki top beklenir, inince döner', mid(high, (t) => t.go) < 50 && at(high.map((q) => q.a.go), 0.5) > 60, `${two(high, (t) => t.go)} kare`); ok('hiç kopan yok', [...all, ...high].every((q) => q.b.kept), `${[...all, ...high].filter((q) => !q.a.kept).length} -> ${[...all, ...high].filter((q) => !q.b.kept).length}`);
  const flip = (L: Pair[], g: (c: Case) => boolean) => [L.filter((q) => g(q.c)), L.filter((q) => !g(q.c))].map((M) => mean(M.map((q) => q.b.go + q.b.over))), ends = flip(all, (c) => c.end > 0), hands = flip(all, (c) => c.way > 0 || (!c.way && c.turn > 0)); ok('iki kaleye ve iki yana aynı', Math.abs(ends[0] - ends[1]) < 0.02 && Math.abs(hands[0] - hands[1]) < 0.6, `${(ends[0] - ends[1]).toFixed(3)} / ${(hands[0] - hands[1]).toFixed(3)}`);
}

head('2. DEĞİŞMEMESİ GEREKEN');
{
  const played = (C: Case[], run: <T>(f: () => T) => T = (f) => f()) => { print = new Print(); run(() => C.forEach(take)); return print.text; }, sample = [...each({}, [2, 6, 12]), ...each({ turn: 90, E: true }, [4]), ...each({ from: 170, way: 0, run: 8.2, E: true }, [2], [14])], was = played(sample, old), now = played(sample), then = old(() => against(sample)), today = against(sample);
  ok('karşılaştırılan eski oyun gerçekten eskisi', then.other === 0 && then.off < 1e-9 && then.steps > sample.length * 10, `bağımsız eski kuraldan ayrılan ${then.other} / ${sample.length} top, ${then.steps} adımda en çok ${then.off.toExponential(1)}; yandaki topu 0.7 s sonra alan ${then.beside}`);
  ok('ve bu yöntem yenisini eskisinden ayırır', today.other > sample.length * 0.5, `ayrılan ${today.other} / ${sample.length} top`); ok('ve yenisi ondan başka', now !== was, `${was} / ${now}`);
  const steady = [0, 45, 90, 180].flatMap((way) => [...each({ way, turn: 0 }, [0]), ...each({ way, turn: 0, E: true, run: 8.2, from: 170 }, [0], [14, 18]), ...each({ way, turn: 0, y: 0.9 }, [0], [10])]), bent = [45, -45].flatMap((turn) => [...each({ turn }, [2, 6]), ...each({ turn, E: true }, [2, 6])]); ok('oku dönmeyenin ilk dokunuşu adım adım eskisi', played(steady) === played(steady, old), `${steady.length} top`); ok('45° yalnız koşuyu büker, top açıldığı yere gider', played(bent) === played(bent, old), `${bent.length} top`);
}

head('3. NASIL DÖNÜYOR');
{
  const near = [...back.flat(), ...side.flat(), ...hard, ...jog, ...after[0]], quick = [...dash.flat(), ...fast, ...after[1]], all = [...near, ...quick, ...high], usual = [false, true].map((E) => most([90, 135, 180].flatMap((turn) => Array.from({ length: 20 }, (_, i) => ordinary(turn, E, 20 + i * 4)))));
  ok('ayak topu olağan dönüştekinden sert çekmez', top(near, (t) => t.foot) <= usual[0] && top(quick, (t) => t.foot) <= usual[1], `bir karede ${top(near, (t) => t.foot).toFixed(1)} m/s (sürerken ${usual[0].toFixed(1)}), E ile ${top(quick, (t) => t.foot).toFixed(1)} (${usual[1].toFixed(1)}); eskiden ${most(near.map((q) => q.a.foot)).toFixed(1)}`); ok('ayak yetişmezken top çekilmez', top(all, (t) => t.pull) < 25, `${most(all.map((q) => q.a.pull)).toFixed(1)} -> ${top(all, (t) => t.pull).toFixed(1)} m/s²`);
  ok('adam eskisinden sert hızlanmaz', top(all, (t) => t.body) <= most(all.map((q) => q.a.body)) + 1e-6, `bir karede ${most(all.map((q) => q.a.body)).toFixed(2)} -> ${top(all, (t) => t.body).toFixed(2)} m/s`); ok('top sıçramaz', top(all, (t) => t.leap) < 0.42, `bir karede en çok ${top(all, (t) => t.leap).toFixed(2)} m`);
}

head('4. DAR ALAN VE DÜĞME');
{
  const foes = ([[1.6, 90], [2.2, 30], [3, -60], [4, 90], [5, 180]] as [number, number][]).map((foe) => both(each({ foe }, [2, 4, 6, 9]))), P = foes.flat(), ours = [P.filter((q) => q.a.ours).length, P.filter((q) => q.b.ours).length]; ok('rakip yakınken dönen topu eskisinden çok kaptırmaz', ours[1] >= ours[0], `1.5 s sonra bizde ${ours.join(' -> ')} / ${P.length}`); ok('ve çabuk döner', mid(P, (t) => t.go) <= 15, `${two(P, (t) => t.go)}, %90 ${two(P, (t) => t.go, 0.9)} kare`);
  const line = [2.6, 2, 1.5].flatMap((d) => [false, true].flatMap((E) => both(each({ z: -(F.HZ - d), E }, [2, 4, 6])))), gone = [line.filter((q) => q.a.out).length, line.filter((q) => q.b.out).length]; ok('çizgiye doğru açıp dönen topu içeride tutar', gone[1] <= gone[0] && gone[1] === 0, `dışarı ${gone.join(' -> ')} / ${line.length}`);
  const keys = (['pass', 'through', 'lob'] as BtnName[]).flatMap((k) => [0, 3, 8, 14].flatMap((n) => both(each({ key: [k, n] }, [2, 6], [12])))), none = [keys.filter((q) => q.a.kick === NEVER).length, keys.filter((q) => q.b.kick === NEVER).length]; ok('dönerken basılan pas yutulmaz ve gecikmez', none[1] === 0 && mid(keys, (t) => t.kick) <= at(keys.map((q) => q.a.kick), 0.5) && top(keys, (t) => t.kick) <= most(keys.map((q) => q.a.kick)), `yutulan ${none.join(' -> ')} / ${keys.length}, orta ${two(keys, (t) => t.kick)}, en geç ${two(keys, (t) => t.kick, 1)} kare`);
}

const N = 18; head(`5. MAÇLAR  (${N} maç; topu alınca her ikinci seferde 2-9 kare sonra geri döner)`);
{
  interface Sum { opens: number; turns: number; /** steps until he is on the new way, off the grass and out of the air */ go: number[]; up: number[]; lost: number; leaps: number; goals: number; shots: number; ms: number }
  const season = (): Sum => {
    const out: Sum = { opens: 0, turns: 0, go: [], up: [], lost: 0, leaps: 0, goals: 0, shots: 0, ms: 0 }; let steps = 0; const t0 = performance.now();
    for (let m = 0; m < N; m++) {
      const S = new Sim({ half: 60, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 3300 + m, human: true, style: STYLES[m % 5] }, [0.8, 0.8]), I = newInput(), R = new Rng(m + 21), b = S.ball; S.setPhase('kickoff'); let key: BtnName | '' = '', left = 0, wait = 30; /** the man who turns, since when, the way he wants then, and whether it came to him in the air */ let T: { p: Pl; t: number; after: number; x: number; z: number; high: boolean; done: boolean } | null = null;
      for (let i = 0; i < 60 * 300 && S.phase !== 'full' && !S.so; i++) {
        const p = S.ctrl, own = b.owner === p || S.set?.taker === p, goes = b.target === p && !b.owner, gx = S.goalX(0) - p.x, x = own || goes ? gx : b.x + b.vx * 0.2 - p.x, z = own || goes ? -p.z * 0.4 : b.z + b.vz * 0.2 - p.z; I.sprint = Math.sin(i * 0.02) > 0.3;
        if (i % 12 === 0) { const a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4); I.mx = Math.cos(a); I.mz = Math.sin(a); } if (T && T.t >= T.after) { I.mx = T.x; I.mz = T.z; }
        if (--left < 0) key = ''; if (!key && !T && --wait < 0 && own) { key = hyp(gx, p.z) < 20 ? 'shoot' : R.pick(['pass', 'pass', 'through'] as const); left = R.int(3, 20); wait = left + R.int(30, 90); } for (const q of BTNS) hold(I, q, key === q);
        const o = b.owner, bx = b.x, bz = b.z; S.step(DT, I); steps++; for (const e of S.events.splice(0)) if (e.e === 'goal') out.goals++; if (o && b.owner === o && S.phase === 'play' && hyp(b.x - bx, b.z - bz) > 0.42) out.leaps++;
        if (S.opening?.t === 0) { out.opens++; if (!T && R.chance(0.5)) { out.turns++; T = { p: S.opening.by, t: 0, after: R.int(2, 9), x: -I.mx, z: -I.mz, high: !!S.soft, done: false }; } }
        else if (T) { T.t++; const q = T.p, on = T.t - T.after, along = q.vx * T.x + q.vz * T.z; if (!T.done && on > 0 && b.owner === q && along > 2.5 && along > 0.82 * hyp(q.vx, q.vz) && hyp(b.x - q.x, b.z - q.z) < 1.6) { T.done = true; (T.high ? out.up : out.go).push(on); } if (on > 60 || S.phase !== 'play' || (b.owner && b.owner !== q)) { if (!T.done && on > 60 && b.owner === q) (T.high ? out.up : out.go).push(NEVER); if (S.phase === 'play' && b.owner?.team === 1) out.lost++; T = null; } }
        if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
      }
      out.shots += S.stats.shots[0] + S.stats.shots[1];
    }
    out.ms = (performance.now() - t0) / steps; return out;
  };
  const a = old(season), b = season(), late = (s: Sum) => pct(s.go.filter((n) => n > 40).length, s.go.length); console.log(`       ${a.opens} -> ${b.opens} açış, ${a.turns} -> ${b.turns} dönüş, gol ${a.goals} -> ${b.goals}, şut ${a.shots} -> ${b.shots}, adım başına ${a.ms.toFixed(3)} -> ${b.ms.toFixed(3)} ms`);
  ok('maçta da takılı kalmaz', at(b.go, 0.5) <= 20 && late(b) < 3 && late(a) > 15, `yerden gelen ${a.go.length} -> ${b.go.length} top: orta ${at(a.go, 0.5)} -> ${at(b.go, 0.5)} kare, 40 kareyi aşan %${late(a).toFixed(0)} -> %${late(b).toFixed(0)}; havadan gelen ${a.up.length} -> ${b.up.length}: orta ${at(a.up, 0.5)} -> ${at(b.up, 0.5)}`); ok('dönünce topu eskisinden çok kaptırmaz', pct(b.lost, b.turns) <= pct(a.lost, a.turns) + 3, `bir saniye içinde %${pct(a.lost, a.turns).toFixed(1)} -> %${pct(b.lost, b.turns).toFixed(1)}`); ok('top sıçramaz', b.leaps === 0, `${b.leaps}`);
  const cpu = () => { const P = new Print(); for (let m = 0; m < 4; m++) { const S = new Sim({ half: 45, difficulty: 0.76, seed: 5200 + m, human: false, style: STYLES[m % 5] }, [0.8, 0.8]), I = newInput(); S.setPhase('kickoff'); for (let i = 0; i < 60 * 240 && S.phase !== 'full' && !S.so; i++) { S.step(DT, I); S.events.length = 0; if (i % 10 === 0) P.add(S.ball.x, S.ball.z, ...S.ps.flatMap((p) => [p.x, p.z])); if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf(); } } return P.text; }, c = old(cpu), d = cpu(); ok('bilgisayar maçları adım adım aynı (xG ayarı yerinde)', c === d, `${c} / ${d}`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
