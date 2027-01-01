// node --experimental-transform-types tools/chargedown.ts [matches] - a rival gets a boot to the ball while the leg of the man who has it is already on its way: what is left of his shot?
// 1. the moment out of a real match that started this: a storm shot 20 m out, a boot goes in some steps before the strike, from every side, in both goals and with both teams
// 2. the same with a slide  3. a boot that does not get the ball takes nothing off the shot  4. who has the ball back at his feet strikes it as ever
// 5. whole matches: every ball that is taken off a foot while the leg swings, and what the attacks are worth
// Each scene is played twice with the same luck, once with nobody near him: that is what the shot would have been and where the ball would have been. All of it is read off events, steps and places of the real simulation.
// Limits are written here on purpose, not imported. The exit code is 1 when one of them is broken.
import { check as rolls } from '../src/game/dribble.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { byFoot } from '../src/game/strike.ts';
import { newInput, type KickKind, type KickPlan, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 40), DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, started = Date.now();
const LIMIT = {
  /** metres a ball lies beside the line of the swing: from here on no boot can touch it (a ball is 0.11 thick, half a boot 0.05, and some air) */ wide: 0.2, /** no further than that from where his boot goes it cannot miss the ball */ there: 0.12,
  /** share of the free shot's pace that is left at most when two boots are at the ball, on average and in a single one */ pace: 0.75, once: 0.9,
  /** a boot that has only got air may cost the shot so much of its pace on average: the two of them do bump into each other. Middle to middle, metres: further apart than that nobody has touched him, and the shot leaves him when it would have */ spared: 0.93, apart: 0.95,
  /** per match */ shots: [4, 40], goals: [1.5, 4.5],
} as const;
let bad = 0; const ok = (what: string, good: boolean, info = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${what.padEnd(62)} ${info}`); }, head = (t: string) => console.log(`\n${t}`);
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1), most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), 0), pct = (n: number, of: number) => `%${Math.round((100 * n) / (of || 1))}`, n2 = (x: number) => x.toFixed(2);

// ------------------------------------------------------------------ what happens to a ball at somebody's feet once his leg swings
/** where the ball will be when his boot gets there, as long as nobody else touches it, and the way he strikes */
interface Aim { x: number; z: number; way: number }
interface Robbed { p: Pl; k: KickPlan; tick: number; /** steps from there to the strike */ left: number; aim: Aim; /** the other one has it at his own feet, it did not just squirt away */ kept: boolean; /** at the strike: metres from there to the ball, beside the line of the swing and along it */ wide: number; along: number; /** m/s, 0 = he has struck nothing; `own` = a strike, otherwise it has only come off him */ v: number; own: boolean; hot: boolean; kind: KickKind }
/** follows every leg that swings at a ball its man has at his feet */
class Watch {
  robbed: Robbed[] = []; /** strikes that nobody has disturbed, and those of them that found no ball */ free = 0; lost = 0;
  private s: Sim; private legs = new Map<KickPlan, { p: Pl; aim: Aim; left: number; by: Robbed | null; over: boolean }>();
  constructor(s: Sim) {
    this.s = s; const b = s.ball, X = s as any, release = X.release.bind(s), emit = s.emit.bind(s); let now: Robbed | null = null;
    X.release = (p: Pl) => {
      const L = this.legs.get(p.kick!), r = L?.by; if (r && s.phase === 'play' /* after a whistle nobody strikes */) { const x = b.x - r.aim.x, z = b.z - r.aim.z, sn = Math.sin(r.aim.way), c = Math.cos(r.aim.way); r.wide = Math.abs(x * c - z * sn); r.along = x * sn + z * c; now = r; }
      const mine = !!L && !r && b.owner === p, n = s.sinceKick; release(p); if (L) L.over = true; if (mine) { this.free++; if (s.sinceKick === n && s.phase === 'play') this.lost++; } now = null;
    };
    s.emit = (e) => { emit(e); if (now && (e.e === 'kick' || e.e === 'touch') && e.p === now.p) { now.v = hyp(b.vx, b.vy, b.vz); now.own = e.e === 'kick'; now.hot = e.e === 'kick' && e.hot; } };
  }
  /** before every step: men move first, then the ball, so up to the first touch in it this is how things are */
  before() {
    const s = this.s, b = s.ball; for (const p of s.ps) { const k = p.kick; if (p.state !== 'kick' || !k || k.done || k.own || k.first || k.heel || !byFoot(k.kind) || p.t < 0 || b.owner !== p || s.set?.taker === p) continue;
      const left = Math.max(1, Math.ceil((k.at - p.t) * 60 - 1e-6)), [, w] = rolls(s, p, left * DT); this.legs.set(k, { p, aim: { x: b.x + b.vx * w, z: b.z + b.vz * w, way: p.aim }, left, by: null, over: false }); }
  }
  /** and after it */
  after() {
    const s = this.s, b = s.ball; for (const [k, L] of this.legs) {
      const gone = L.p.kick !== k; if (!gone && !L.over && !L.by && b.owner !== L.p && b.last !== L.p) this.robbed.push(L.by = { p: L.p, k, tick: s.tick, left: L.left - 1, aim: L.aim, kept: !!b.owner, wide: 9, along: 9, v: 0, own: false, hot: false, kind: k.kind });
      if (gone || L.over) this.legs.delete(k);
    }
  }
}

// ------------------------------------------------------------------ one shot and one boot
interface Case { first: boolean; right: boolean; seed: number; hot: boolean; run: number; power: number; /** degrees: where the other one comes from, 0 = from the goal, 180 = from behind him */ from: number; /** the boot is there so many steps before the strike */ left: number; slide?: boolean; /** metres he goes in too far away */ short?: number }
interface Take { v: number; hot: boolean; /** steps until the strike */ at: number; path: [number, number][]; W: Watch; /** he was off his feet before that */ down: boolean; /** a boot of the other one has been at the ball */ met: boolean; /** as near as the two of them got before the strike, m */ near: number; s: Sim; a: Pl }
/** x −30, z −6: 20 m out, at an angle, on the run */ const SPOT = [20, -6], WARM = 14, STEPS = 100;
function shoot(c: Case, twin: Take | null, more?: (t: Take) => void): Take {
  const s = new Sim({ half: 600, difficulty: 0.76, seed: c.seed, human: false }, [0.8, 0.8]), X = s as any, b = s.ball, team = c.first ? 0 : 1, u = c.right ? 1 : -1, a = s.ps[team * 11 + 10], q = s.ps[(1 - team) * 11 + 6], I = newInput(); s.dir = c.first === c.right ? [1, -1] : [-1, 1]; s.phase = 'play'; s.set = null; s.now = 20; s.sinceKick = 9;
  for (const p of s.ps) { s.resetPl(p); p.off = p !== a; Object.assign(p, { think: 9, cool: 0, x: -40 * u, z: p.idx * 2 }); }
  const gx = u * F.HX, x = gx - u * SPOT[0], z = SPOT[1], way = Math.atan2(gx - x, -z), sn = Math.sin(way), cs = Math.cos(way); Object.assign(a, { x: x - sn * c.run * WARM * DT, z: z - cs * c.run * WARM * DT, vx: sn * c.run, vz: cs * c.run, face: way }); s.putBall(a.x + sn * 0.5, a.z + cs * 0.5); b.lastTeam = team; s.gain(a); a.think = 9;
  const W = new Watch(s), out: Take = { v: 0, hot: false, at: -1, path: [], W, down: false, met: false, near: 9, s, a }, emit = s.emit.bind(s); let plan: KickPlan | null = null, i = 0;
  s.emit = (e) => { emit(e); if (e.e === 'kick' && e.p === a && out.at < 0) { out.v = hyp(b.vx, b.vy, b.vz); out.hot = e.hot; out.at = i; } if ((e.e === 'steal' || e.e === 'touch') && e.p === q) out.met = true; };
  /** a lunge gets to the ball in its fourth step, a slide needs about seven */ const lead = c.slide ? 7 : 3, go = twin ? twin.at - c.left - lead : -1;
  for (; i < STEPS; i++) {
    a.wx = sn; a.wz = cs; a.run = c.run > 6; if (i === WARM) { X.meter[team] = c.hot ? 1 : 0; s.startKick(a, 'shot', c.power, 0, 0, null); plan = a.kick; }
    if (twin && i === go) { // on his own run he comes at the place where the ball will be by then
      const [bx, bz] = twin.path[Math.min(twin.path.length - 1, go + lead)], h = way + c.from / DEG, dx = Math.sin(h), dz = Math.cos(h), far = (c.slide ? 2.1 : 1.35) + (c.short ?? 0); Object.assign(q, { off: false, x: bx + dx * far, z: bz + dz * far, vx: -dx * 5, vz: -dz * 5, face: Math.atan2(-dx, -dz), wx: -dx, wz: -dz }); if (c.slide) s.slide(q); else s.tackle(q, false);
    }
    W.before(); s.step(DT, I); W.after(); out.path.push([b.x, b.z]); if (!q.off && out.at < 0) out.near = Math.min(out.near, hyp(a.x - q.x, a.z - q.z)); if (a.state === 'down' && out.at < 0 && i <= (twin?.at ?? STEPS)) out.down = true; s.events.length = 0; if (out.at >= 0 || (twin && i > twin.at + 30) || s.phase !== 'play') break;
  }
  more?.(out); return out;
}
const WORLDS = [[true, true], [true, false], [false, true], [false, false]] as const, SIDES = [0, 45, 90, 135, 180, 225, 270, 315];
interface Sum { free: Take; cut: Take; r: Robbed | null; c: Case }
/** the same moment from every side and in all four worlds */
function many(lefts: number[], o: Partial<Case>, seeds: number): Sum[] {
  const all: Sum[] = []; let n = 0; for (const left of lefts) for (const from of SIDES) for (const [first, right] of WORLDS) for (let i = 0; i < seeds; i++) {
    const c: Case = { first, right, seed: 900 + n++, hot: true, run: 5.5, power: 0.8, from: from + (i % 3) * 12 - 12, left, ...o }, free = shoot(c, null); if (free.at < 0) continue; const cut = shoot(c, free); all.push({ free, cut, r: cut.W.robbed[0] ?? null, c });
  } return all;
}
/** what is told about the balls that were taken off him in time, and what must hold for each of them */
function tell(all: Sum[], name: string) {
  const got = all.filter((q) => q.r && !q.cut.down), loose = got.filter((q) => !q.r!.kept), hit = loose.filter((q) => q.r!.own), left = [...new Set(loose.map((q) => q.r!.left))].sort((a, b) => a - b), share = (q: Sum) => q.r!.v / q.free.v;
  console.log(`       ${all.length} an: top ayaktan alındı ${all.filter((q) => q.r).length}, müdahale edende kaldı ${got.length - loose.length}, boşa çıktı ${loose.length}, vuran düştü ya da sendeledi ${all.filter((q) => q.cut.down).length}\n       vuruşa kalan adım   boşa çıkan   yine vurdu   bacağın yoluna uzaklık m   hız m/s (serbest)   vuruşta top ne kadar yanda m`);
  for (const l of left) { const g = loose.filter((q) => q.r!.left === l), h = g.filter((q) => q.r!.own), near = g.filter((q) => q.r!.wide < 9); console.log(`       ${String(l).padStart(17)} ${String(g.length).padStart(12)} ${`${h.length} ${pct(h.length, g.length)}`.padStart(12)} ${(near.length ? n2(mean(near.map((q) => q.r!.wide))) : '-').padStart(26)} ${(h.length ? `${mean(h.map((q) => q.r!.v)).toFixed(1)} (${mean(h.map((q) => q.free.v)).toFixed(1)})` : '-').padStart(19)} ${(h.length ? `${n2(mean(h.map((q) => q.r!.wide)))}, en çok ${n2(most(h.map((q) => q.r!.wide)))}` : '-').padStart(30)}`); }
  const there = loose.filter((q) => hyp(q.r!.wide, q.r!.along) < LIMIT.there), past = hit.filter((q) => q.r!.wide > LIMIT.wide), full = hit.filter((q) => share(q) > LIMIT.once); ok(`${name}: yeterince örnek`, loose.length > 60, `${loose.length}`);
  ok(`${name}: ayağının yolundan çıkmış topa vuran yok`, !past.length, `${past.length}/${loose.filter((q) => q.r!.wide > LIMIT.wide).length}, en çok ${n2(most(past.map((q) => q.r!.wide)))} m yandaki topa, ${most(past.map((q) => q.r!.v)).toFixed(1)} m/s`);
  ok(`${name}: iki kramponun birden vurduğu top tam hızla çıkmaz`, !full.length && mean(hit.map(share)) < LIMIT.pace, `${hit.length} vuruş, serbestin ${pct(mean(hit.map(share)), 1)}, en çok ${pct(most(hit.map(share)), 1)}`);
  ok(`${name}: hâlâ kramponun önünde duran topa ıska yok`, there.length > 0 && there.every((q) => q.r!.v), `${there.filter((q) => q.r!.v).length}/${there.length}`);
  ok(`${name}: rakibin ayağındaki topa vuran yok`, got.every((q) => !q.r!.kept || !q.r!.v)); return { loose, hit };
}

// ------------------------------------------------------------------ scenes
head('1. O AN  (28., 21 numara, 20 m çaprazdan FIRTINA; müdahale vuruştan 1-11 adım önce, sekiz yönden, iki kale, iki takım)');
{
  const all = many([1, 2, 3, 4, 5, 6, 8, 11], {}, 8), { loose, hit } = tell(all, 'müdahale'), by = WORLDS.map(([f, r]) => { const g = loose.filter((q) => q.c.first === f && q.c.right === r); return g.filter((q) => q.r!.own).length / (g.length || 1); }); ok('iki kale, iki takım: aynı sonuç', most(by) - Math.min(...by) < 0.2, `yine vuran ${by.map((x) => pct(x, 1)).join(' ')}`);
  const five = loose.filter((q) => q.r!.left === 4 || q.r!.left === 5); console.log(`       bildirilen aralık (4-5 adım, 67-83 ms): ${five.length} kez boşa çıktı, ${five.filter((q) => q.r!.own).length} kez yine vuruldu, en hızlısı ${most(five.map((q) => q.r!.v)).toFixed(1)} m/s; toplam ${hit.length}`);
}
head('2. KAYARAK'); tell(many([1, 3, 5, 7, 9], { slide: true, run: 3.5, power: 0.7, hot: false }, 8), 'kayış');

head('3. ISKALAYAN MÜDAHALE');
{
  const all = many([1, 3, 5, 8, 11], { hot: false }, 6).concat(many([1, 3, 5, 8, 11], { hot: true, short: 0.5 }, 6)), air = all.filter((q) => !q.cut.met && !q.cut.down), gone = air.filter((q) => q.cut.at < 0), v = mean(air.filter((q) => q.cut.at >= 0).map((q) => q.cut.v / q.free.v)), late = (a: Sum[]) => most(a.map((q) => Math.abs(q.cut.at - q.free.at))), clear = air.filter((q) => q.cut.near > LIMIT.apart);
  ok('topa değmeyen müdahale şutu bozmaz', air.length > 100 && !gone.length, `${air.length} ıska, çıkmayan şut ${gone.length}`); ok('hızı da duruyor', v > LIMIT.spared, `serbestin ${pct(v, 1)}; bedenler değdiyse en çok ${late(air)} adım geç`); ok('bedenine de değmeyen onu bir adım bile geciktirmez', clear.length > 50 && late(clear) === 0, `${clear.length} ıska, en çok ${late(clear)} adım`);
}
head('4. TOP YENİDEN AYAĞINDA');
{
  const again: number[] = []; let n = 0; for (const { free, r, c } of many([3, 5], { hot: false }, 4)) { if (!r || r.kept || !free.at) continue; n++; shoot(c, free, ({ s, a }) => {
    if (a.state === 'down') return; const b = s.ball, I = newInput(); let v = 0; for (const p of s.ps) if (p !== a) p.off = true; for (let i = 0; i < 80 && (a.state !== 'move' || a.cool > 0); i++) s.step(DT, I); s.ball.owner = null; s.putBall(a.x + Math.sin(a.face) * 0.5, a.z + Math.cos(a.face) * 0.5); b.lastTeam = a.team; s.gain(a); a.think = 9; const emit = s.emit.bind(s); s.emit = (e) => { emit(e); if (e.e === 'kick' && e.p === a) v ||= hyp(b.vx, b.vy, b.vz); };
    a.daze = 0; s.startKick(a, 'shot', c.power, 0, 0, null); for (let i = 0; i < 70 && !v; i++) s.step(DT, I); again.push(v / free.v);
  }); }
  ok('topu geri alan her zamanki gibi vurur', again.length > 10 && again.every((x) => x > 0.75) && mean(again) > 0.88, `${again.length}/${n} şut, serbestin ${pct(mean(again), 1)}, en az ${pct(Math.min(...again), 1)}`);
}

// ------------------------------------------------------------------ whole matches
head(`5. MAÇLAR  (bilgisayar kendi kendine, ${MATCHES} maç)`);
{
  const T = { shots: 0, goals: 0, steals: 0, free: 0, lost: 0, on: 0 }, R: { r: Robbed; m: number }[] = [], play = (m: number, count: boolean) => {
    const s = new Sim({ half: 110, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 4200 + m, human: false }, [0.8, 0.8]), I = newInput(), W = new Watch(s); s.setPhase('kickoff');
    for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) { W.before(); s.step(DT, I); W.after(); if (count) for (const e of s.events) if (e.e === 'steal') T.steals++; s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); }
    if (count) { T.shots += s.stats.shots[0] + s.stats.shots[1]; T.on += s.stats.on[0] + s.stats.on[1]; T.goals += s.score[0] + s.score[1]; T.free += W.free; T.lost += W.lost; for (const r of W.robbed) R.push({ r, m }); } return [s.score, s.rng.s, s.ball.x, s.ball.z].join();
  };
  const logs = Array.from({ length: MATCHES }, (_, m) => play(m, true)), per = (x: number) => (x / MATCHES).toFixed(2), loose = R.filter(({ r }) => !r.kept), hit = loose.filter(({ r }) => r.own), past = hit.filter(({ r }) => r.wide > LIMIT.wide), kinds = [...new Set(loose.map(({ r }) => r.kind))].map((k) => `${k} ${loose.filter(({ r }) => r.kind === k).length}`).join(', ');
  console.log(`       maç başına: şut ${per(T.shots)}, isabetli ${per(T.on)}, gol ${per(T.goals)}, kapılan top ${per(T.steals)}; bacak savrulurken ayaktan alınan ${per(R.length)}, boşa çıkan ${per(loose.length)} (${kinds}), yine vurulan ${per(hit.length)}`);
  for (const { r, m } of hit.slice(0, 14)) console.log(`       maç ${m} adım ${r.tick}: ${r.p.id} ${r.kind}, ${r.left} adım kala alındı, top ${n2(r.wide)} m yanda ${n2(r.along)} m ileride, ${r.v.toFixed(1)} m/s${r.hot ? ' FIRTINA' : ''}`);
  ok('ayağının yolundan çıkmış topa vuran yok', !past.length, `${past.length}/${loose.length}`); ok('ayağındaki topa vuran hep bulur', T.free > 100 && !T.lost, `${T.lost}/${T.free} ıska`); ok('hücumlar ne ölür ne taşar', T.shots / MATCHES > LIMIT.shots[0] && T.shots / MATCHES < LIMIT.shots[1] && T.goals / MATCHES > LIMIT.goals[0] && T.goals / MATCHES < LIMIT.goals[1]);
  ok('aynı tohum aynı maç', [0, 1, 2].every((m) => play(m, false) === logs[m]));
}
console.log(bad ? `\n${bad} HATA, ${((Date.now() - started) / 1000).toFixed(0)} s` : `\nHEPSİ GEÇTİ, ${((Date.now() - started) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
