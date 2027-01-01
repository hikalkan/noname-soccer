// node --experimental-transform-types tools/receive.ts - the first touch of a ball that comes after a man who runs: does it get in front of his step, or does it stay at his heels until a foot drags it round him?
// The game as it was plays the same balls and the same matches: for that its numbers and its `rollOn` are put back (`past`). UNTOUCHED and, without a single number from touch.ts, `plain` prove that this is really the old game.
// Every limit is checked; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { FIRST } from '../src/game/touch.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), pct = (n: number, of: number) => (100 * n) / (of || 1);
let bad = 0; const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); }, head = (s: string) => console.log(`\n${s}`);
/** A sample of these balls as `past` plays them. It was '6sstx4' when all 3525 of them had gone step by step as in the game before a line of it was changed. Then everybody was made equal on purpose (ability.ts): other legs, other skill, so every ball came to another man, and with the very same first touch it is this one.
 *  A number like that says nothing about why it has changed. Whether `past` still is the old touch is therefore asked once more, without it and without touch.ts: see `plain` */
const UNTOUCHED = 'uskxu2';

/** the old game: no ball runs past him, and one on its own is his again as soon as it comes nearer, on whichever side of him it is */
const past = <T>(run: () => T): T => {
  const front = FIRST.FRONT, P: any = Sim.prototype, rollOn = P.rollOn; FIRST.FRONT = -9;
  P.rollOn = function (this: any, o: Pl, T: any, dt: number) {
    const b = this.ball, D = this.dr; T.t += dt; if (b.y <= F.BALL + 0.02) { const v = hyp(b.vx, b.vz), k = v > 0 ? Math.max(0, 1 - (this.fric() * dt) / v) : 0; b.vx *= k; b.vz *= k; } b.x += b.vx * dt; b.z += b.vz * dt; this.drop(dt);
    const dx = b.x - o.x, dz = b.z - o.z, gap = hyp(dx, dz), v = hyp(o.vx, o.vz); if (gap > 0.1) D.h = Math.atan2(dx, dz); if ((T.t < FIRST.LEAVES || gap > FIRST.NEAR || ((b.vx - o.vx) * dx + (b.vz - o.vz) * dz > 0 && !this.who(o)?.charging)) && T.t < FIRST.LONG) return;
    this.opening = null; D.first = false; D.u = 0.6; D.T = 0.3; D.push = Math.min(0.9, Math.max(0, (gap - 0.46 - v * 0.014) / 0.85));
  };
  try { return run(); } finally { P.rollOn = rollOn; FIRST.FRONT = front; }
};
/** The first touch as it was before any ball ran past him, written down again with numbers of its own: the ball's way after it, m/s. (vx, vz) = how it came, `luck` = the one die that is thrown for it. Whoever changes touch.ts changes nothing in here, and a man with other legs or another skill is still the same sum */
function plain(S: Sim, p: Pl, vx: number, vz: number, luck: number): [number, number] {
  const b = S.ball, c = S.who(p)!, cut = (x: number, a: number, z: number) => Math.min(z, Math.max(a, x)), mix = (a: number, z: number, u: number) => a + (z - a) * u, ease = (a: number, z: number, x: number) => { const u = cut((x - a) / (z - a), 0, 1); return u * u * (3 - 2 * u); }, dx = b.x - p.x, dz = b.z - p.z, way = Math.atan2(c.mx, c.mz) - p.face, near = Math.atan2(Math.sin(way), Math.cos(way)), lean = dx * Math.cos(p.face) - dz * Math.sin(p.face);
  const turn = Math.abs(near) < 2.8 ? near : Math.abs(near) * (Math.abs(lean) > 0.05 ? Math.sign(lean) : p.left ? 1 : -1), far = Math.abs(turn), hard = ease(10, 21, hyp(vx - p.vx, vz - p.vz)), q = cut(1 + (p.skill - 0.8) * 0.4 - 0.4 * hard - ease(1.2, 2.7, far) * (0.12 + 0.45 * hard) - 0.25 * ease(0.6, 1.1, hyp(dx, dz)) - 0.35 * p.rub.press - 0.5 * (1 - p.rub.poise) - (p.daze > 0 ? 0.3 : 0), 0, 1), cone = mix(1.15, 2, q);
  const a = p.face + cut(turn, -cone, cone) + luck * mix(0.16, 0.015, q), ux = Math.sin(a), uz = Math.cos(a), along = p.vx * ux + p.vz * uz, foe = 1 - p.team, free = ease(1.5, 4.5, Math.min(S.space(p.x, p.z, foe) + 1.2, S.space(b.x + ux * 1.8, b.z + uz * 1.8, foe)));
  let v = Math.max((c.sprint ? 6 : 4.4) * mix(0.55, 1, free), along + (c.sprint ? 1.6 : 0.7) * free) * (1 - 0.45 * cut((far - cone) / 1.2, 0, 1)); if (b.y > 0.5) v = Math.min(v, Math.max(3.4, along + 0.4));
  const room = Math.min(ux ? (F.HX - Math.sign(ux) * b.x) / Math.abs(ux) : 99, uz ? (F.HZ - Math.sign(uz) * b.z) / Math.abs(uz) : 99); v = Math.min(v, Math.max(2.4, along, Math.sqrt(2 * S.fric() * Math.max(0, room - 0.6)))); const slip = mix(0.2, 0.02, q);
  return [ux * v + (p.vx - ux * along) * 0.35 + (vx - p.vx) * slip, uz * v + (p.vz - uz * along) * 0.35 + (vz - p.vz) * slip];
}
/** every first touch into space of a run, held against `plain`: m/s between the two, and whether the game says that it let the ball run past him */
const against = (run: () => void): { off: number; past: boolean }[] => {
  const P: any = Sim.prototype, gain = P.gain, out: { off: number; past: boolean }[] = []; P.gain = function (this: any, p: Pl, force?: boolean) {
    const b = this.ball, { vx, vz } = b, had = b.owner, R = this.rng, throws = R.gauss; let luck = 0; R.gauss = () => (luck = throws.call(R)); try { gain.call(this, p, force); } finally { delete R.gauss; }
    if (this.opening && had !== p && b.owner === p) { const [x, z] = plain(this, p, vx, vz, luck); out.push({ off: hyp(b.vx - x, b.vz - z), past: this.opening.past }); }
  }; try { run(); } finally { P.gain = gain; } return out;
};
class Print { h = 2166136261; add(...X: number[]) { for (const x of X) this.h = Math.imul(this.h ^ (Math.round(x * 1e6) | 0), 16777619) >>> 0; } get text() { return this.h.toString(36); } }
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };

// ---------------------------------------------------------------- one ball, one man
interface Case { /** where it comes from, degrees off his run to his left, 180 = after him */ from: number; /** m/s when it is there, and his own */ v: number; run: number; /** his arrow, degrees off his run */ way: number; end: 1 | -1; man: number; y: number; seed: number; /** where he starts: along his run, and off the middle of the pitch */ x?: number; z?: number; /** a rival: metres from him, degrees off his run */ foe?: [number, number]; /** a button: goes down so many steps after the contact, for so many */ key?: [BtnName, number, number]; /** and the trick button so many steps after that */ sham?: number }
interface Taken { got: boolean; /** seconds from the contact until it is a foot ahead of him on the way he points */ front: number; /** and how long it is behind him in the first second */ behind: number; /** the nearest it gets to the middle of him while it is his */ core: number; /** m/s by which its way is changed while it is still behind or under him, where no foot of a runner is */ tug: number; /** the furthest it gets from him */ gap: number; kept: boolean; /** 1.5 s later his side still has it */ ours: boolean; /** seconds from the button to the kick, 9 = none */ kick: number; tricks: number }
let print = new Print();
function take(c: Case): Taken {
  const s: any = new Sim({ half: 6000, difficulty: 0.76, seed: c.seed, human: true }, [0.8, 0.8]), S: Sim = s, I = newInput(), b = S.ball, p = S.ps[c.man]; s.dir = [c.end, -c.end]; S.set = null; S.setPhase('play'); S.now = S.sinceKick = 1; S.tick = 4; S.refs.forEach((r) => { r.z = 45; });
  for (const q of S.ps) { S.resetTo(q); const stays = !q.idx || q === p || q.idx === 2 || q.idx === 6; Object.assign(q, { off: !stays, x: c.end * (q.team ? 48 : -48), z: q.idx ? (q.idx === 2 ? 30 : -30) : 0, think: 1e9 }); }
  const f0 = (Math.PI / 2) * c.end, ux = c.end, a = f0 + c.from / DEG, far = 12, slows = S.fric(), v0 = Math.sqrt(c.v * c.v + 2 * slows * far), T = c.y ? far / c.v : (v0 - c.v) / slows; Object.assign(p, { off: false, x: ux * (c.x ?? -14), z: c.z ?? 0, face: c.run ? f0 : a, vx: ux * c.run, vz: 0 }); S.ctrl = p;
  const X = p.x + ux * c.run * T; Object.assign(b, { owner: null, x: X + Math.sin(a) * far, z: p.z + Math.cos(a) * far, y: F.BALL, vx: -Math.sin(a) * v0, vz: -Math.cos(a) * v0, vy: 0, last: S.ps[6], lastTeam: 0, target: p }); if (c.y) { b.y = 0.6; s.launch(X, c.y, 0, T); }
  if (c.key) Object.assign(S.ps[8], { off: false, x: X + ux * 16, z: 5, face: -f0 }); if (c.foe) { const h = f0 + c.foe[1] / DEG; Object.assign(S.ps[14], { off: false, x: p.x + Math.sin(h) * c.foe[0], z: p.z + Math.cos(h) * c.foe[0], vx: p.vx, face: f0, think: 0, cool: 0 }); }
  const w = f0 + c.way / DEG, wx = Math.sin(w), wz = Math.cos(w), out: Taken = { got: false, front: 9, behind: 0, core: 9, tug: 0, gap: 0, kept: true, ours: false, kick: 9, tricks: 0 }; let t = -1, down = 9;
  for (let i = 0; i < 260 && t < 90; i++) {
    const { vx, vz } = b, rx = b.x - p.x, rz = b.z - p.z, own = b.owner === p; I.mx = wx; I.mz = wz; I.sprint = c.run > 7; if (c.key) { const [k, from, long] = c.key, on = t >= from && t < from + long; if (on && !I[k].down) down = t; hold(I, k, on); if (c.sham !== undefined) hold(I, 'change', t === from + c.sham); } S.step(DT, I);
    for (const e of S.events.splice(0)) { if (e.e === 'kick' && e.p === p && out.kick > 8) out.kick = (t + 1 - down) * DT; if (e.e === 'trick') out.tricks++; } print.add(b.x, b.y, b.z, b.vx, b.vz, p.x, p.z, p.face); const x = b.x - p.x, z = b.z - p.z, on = x * wx + z * wz;
    if (t < 0) { if (b.owner === p) { t = 0; out.got = true; } continue; } t++; if (b.owner !== p) { if (out.kick > 8 && t <= 60) out.kept = false; continue; } if (t > 60) continue;
    if (own && b.y < 0.6 && p.state === 'move') { const ex = x - rx, ez = z - rz, u = Math.max(0, Math.min(1, -(rx * ex + rz * ez) / (ex * ex + ez * ez || 1))); if (t < 40) out.core = Math.min(out.core, hyp(rx + ex * u, rz + ez * u)); if (rx * wx + rz * wz < 0.1) out.tug += Math.max(0, hyp(b.vx - vx, b.vz - vz) - 0.06 /* the turf */); }
    if (on < 0) out.behind += DT; if (on > 0.25 && out.front > 8) out.front = t * DT; out.gap = Math.max(out.gap, hyp(x, z));
  }
  out.ours = (b.owner?.team ?? b.lastTeam) === 0; return out;
}
type Pair = { c: Case; a: Taken; b: Taken }; const both = (C: Case[]): Pair[] => { const a = past(() => C.map(take)), b = C.map(take); return C.map((c, i) => ({ c, a: a[i], b: b[i] })).filter((q) => q.a.got && q.b.got); };
const balls = (from: number[], run: number[], y = [0], pace = [10, 14, 18, 22]): Case[] => { const L: Case[] = []; for (const f of from) for (const r of run) for (const v of pace) for (const way of [0, 45, -45]) for (const man of [7, 9, 10]) for (const end of [1, -1] as const) for (const h of y) { if (Math.abs(f) > 100 && v < r + 2.5) continue; L.push({ from: f, v, run: r, way, man, end, y: h, seed: 50 + L.length }); } return L; };
const count = (L: Pair[], g: (t: Taken) => boolean) => [L.filter((q) => g(q.a)).length, L.filter((q) => g(q.b)).length] as const, mid = (L: Pair[], g: (t: Taken) => number, u = 0.5) => [at(L.map((q) => g(q.a)), u), at(L.map((q) => g(q.b)), u)] as const, two = ([a, b]: readonly [number, number], d = 2) => `${a.toFixed(d)} -> ${b.toFixed(d)}`;

const RUNS = [5.8, 8.2]; {
  const sample = balls([180, 135, -45, 0], [0, ...RUNS], [0, 0.9], [14, 22]), after = balls([180], RUNS, [0], [14, 22]); print = new Print(); const was = against(() => past(() => sample.forEach(take))), text = print.text, now = against(() => after.forEach(take)), worst = Math.max(...was.map((q) => q.off)), other = now.filter((q) => q.past && q.off > 0.5).length;
  ok('karşılaştırılan eski oyun gerçekten eskisi', text === UNTOUCHED, text); ok('eski ilk dokunuş, touch.ts dışında yazılmış eski formülün aynısı', was.length > sample.length * 0.5 && worst < 1e-6 && was.every((q) => !q.past), `${was.length} açış / ${sample.length} top, en büyük fark ${worst.toExponential(1)} m/s`);
  ok('ve bu formül yenisini eskisinden ayırır', other > after.length * 0.8, `arkadan gelen ${after.length} topun ${other} tanesi başka gider`);
}
head('1. YERDEN VE HAVADAN  (10-22 m/s; oklar koşu yönünde ve 45° iki yana; üç adam, iki kale; eski -> yeni)');
{
  const row = (name: string, L: Pair[]) => { console.log(`  ${name.padEnd(28)} ${String(L.length).padStart(4)}   ${two(mid(L, (t) => t.front))}   ${two(mid(L, (t) => t.behind))}   ${two(mid(L, (t) => t.behind, 0.95))}   ${two(mid(L, (t) => t.tug), 1).padEnd(12)}   ${two(mid(L, (t) => t.core, 0.05))}   ${two(mid(L, (t) => t.gap, 0.95))}`); return L; };
  console.log('                                  n   öne geçer s    arkada s       arkada %95 s   çekilir m/s    gövdeye %5 m   en uzak %95 m');
  const jog = row('arkadan, koşarken', both(balls([180, 165, -165], [5.8]))), dash = row('arkadan, deparda', both(balls([180, 165, -165], [8.2]))), cross = row('çapraz arkadan', both(balls([135, -135], RUNS))), side = row('yandan', both(balls([90, -90], RUNS))), front = row('önden ve çapraz önden', both(balls([0, 45, -45], RUNS))), stands = row('dururken, her yönden', both(balls([0, 45, -45, 90, -90, 135, -135, 180], [0]))), high = row('havadan (0.9 ve 1.3 m)', both(balls([180, 135, -135, 0], [0, ...RUNS], [0.9, 1.3])));
  const after = [...jog, ...dash], L = [...after, ...cross], rest = [...side, ...front, ...stands], late = count(L, (t) => t.behind > 0.45), thru = count(after, (t) => t.core < 0.145), lost = count([...L, ...rest, ...high], (t) => !t.kept), tug = mid(after, (t) => t.tug, 0.75), left = count(rest, (t) => t.behind > 0.45);
  ok('koşu yoluna gelen top topuğunda kalmaz', late[1] <= L.length * 0.01 && late[0] > L.length * 0.1, `yarım saniye arkada: ${late.join(' -> ')} / ${L.length}`); ok('yandan, önden ve dururken de geride bırakıp gitmez', left[1] < left[0] * 0.35, `${left.join(' -> ')} / ${rest.length}`);
  ok('ayak yetişmezken top çekilmez', tug[1] < tug[0] * 0.5, `arkadan gelenlerin dörtte üçünde en çok ${two(tug, 1)} m/s`); ok('top gövdesinin içinden geçmez', thru[1] <= thru[0] * 0.25, `15 cm'den yakın ${thru.join(' -> ')} / ${after.length} (20 cm: ${count(after, (t) => t.core < 0.2).join(' -> ')})`);
  ok('öne geçmesi eskisinden geç değil', mid(after, (t) => t.front)[1] <= mid(after, (t) => t.front)[0], `${two(mid(after, (t) => t.front))} s`); ok('kopan top artmaz', lost[1] <= lost[0], `bir saniye içinde ${lost.join(' -> ')} / ${L.length + rest.length + high.length} (${([['arkadan', after], ['çapraz', cross], ['yandan', side], ['önden', front], ['dururken', stands], ['havadan', high]] as [string, Pair[]][]).map(([name, M]) => `${name} ${count(M, (t) => !t.kept).join('->')}`).join(', ')})`);
  ok('koşarken ayağında, deparda bir adım önünde', mid(jog, (t) => t.gap, 0.95)[1] < 0.9 && mid(dash, (t) => t.gap, 0.95)[1] < 2, `en uzak %95: ${mid(jog, (t) => t.gap, 0.95)[1].toFixed(2)} / ${mid(dash, (t) => t.gap, 0.95)[1].toFixed(2)} m`);
  const wing = both([0.5, 0.9, 1.5].flatMap((d) => [1, -1].flatMap((s) => balls([180], RUNS).filter((c) => !c.way).map((c) => ({ ...c, z: s * (F.HZ - d) }))))), out = count(wing, (t) => !t.kept); ok('çizgi boyunca koşarken top dışarı kaçmaz', out[1] <= out[0], `çizgiye 0.5-1.5 m: ${out.join(' -> ')} / ${wing.length}`);
  const ends = [1, -1].map((e) => after.filter((q) => q.c.end === e).map((q) => q.b)), hands = [1, -1].map((h) => cross.filter((q) => Math.sign(q.c.from) === h).map((q) => q.b)), off = (P: Taken[][]) => Math.max(Math.abs(at(P[0].map((t) => t.front), 0.5) - at(P[1].map((t) => t.front), 0.5)), Math.abs(at(P[0].map((t) => t.gap), 0.5) - at(P[1].map((t) => t.gap), 0.5))); ok('iki kaleye ve iki yana aynı', off(ends) < 0.05 && off(hands) < 0.05, `fark en çok ${off(ends).toFixed(3)} / ${off(hands).toFixed(3)}`);
}

head('2. RAKİP PRESİ VE DÜĞMELER  (top arkadan gelirken; rakip oyunun kendi bilgisayarı)');
{
  const near: Case[] = []; for (const foe of [[1.5, 90], [2.5, -90], [4, 30], [5, 0], [6, -20]] as [number, number][]) for (const c of balls([180, 165, -165], RUNS, [0], [14, 18])) near.push({ ...c, foe, seed: 900 + near.length }); const P = both(near), ours = count(P, (t) => t.ours); ok('rakip varken top eskisi kadar bizde', Math.abs(pct(ours[1] - ours[0], P.length)) < 6, `1.5 s sonra %${two([pct(ours[0], P.length), pct(ours[1], P.length)], 0)}, ${P.length} top`);
  const tight = [10, 20].map((v) => [7, 9, 10].flatMap((man) => [0, 30, -30].map((from, i) => take({ from, v, run: 0, way: 90, man, end: 1, y: 0, seed: 70 + i, foe: [1.2, 180] })))); console.log(`       rakip dibindeyken 10 ve 20 m/s'lik pas ayaktan en çok ${tight.map((T) => at(T.map((t) => t.gap), 0.5).toFixed(2)).join(' / ')} m açılır`);
  const keys: Case[] = []; for (const [k, long] of [['pass', 3], ['through', 3], ['lob', 4]] as [BtnName, number][]) for (const from of [0, 3, 6, 10, 16]) for (const c of balls([180, 165, -165], RUNS, [0], [14, 18]).filter((q) => q.way === 0)) keys.push({ ...c, key: [k, from, long], seed: 300 + keys.length }); const K = both(keys), none = count(K, (t) => t.kick > 8), wait = mid(K, (t) => t.kick), worst = mid(K, (t) => t.kick, 0.95);
  ok('seri tek pas: hiçbir basış yutulmaz', none[1] === 0, `${none.join(' -> ')} / ${K.length}`); ok('ve pas eskisinden geç çıkmaz', wait[1] <= wait[0] + DT + 1e-6 && worst[1] <= worst[0] + 2 * DT, `orta ${two(wait)} s, %95 ${two(worst)} s`);
  const shams: Case[] = []; for (const from of [0, 4, 8, 14]) for (const sham of [3, 8]) for (const c of balls([180, 165, -165], RUNS, [0], [14, 18]).filter((q) => q.way === 0)) shams.push({ ...c, x: 12, key: ['shoot', from, 12], sham, seed: 600 + shams.length }); const Q = both(shams), done = count(Q, (t) => t.tricks > 0 && t.kick > 8), shot = count(Q, (t) => t.kick < 9); ok('D sonra Q: şut iptal olur, sahte şut çıkar', done[1] >= done[0] - Q.length * 0.02 && shot[1] <= shot[0], `${done.join(' -> ')} / ${Q.length}, kaçan şut ${shot.join(' -> ')}`);
}

const N = 36; head(`3. MAÇLAR  (${N} maç: tek kişi ve karşılıklı, aynı tohumlar ve aynı tuş mantığı; ${N / 3} bilgisayar maçı)`);
{
  interface Sum { score: number[]; shots: number[]; pass: number[]; hit: number[]; opens: number; /** those of a ball that came after a man on the run, and how many of them were still behind him a third of a second later */ after: number; late: number; lost: number; leaps: number; ms: number; print: string }
  const season = (human: boolean, n: number): Sum => {
    const out: Sum = { score: [], shots: [], pass: [], hit: [], opens: 0, after: 0, late: 0, lost: 0, leaps: 0, ms: 0, print: '' }, P = new Print(); let steps = 0; const t0 = performance.now();
    for (let m = 0; m < n; m++) {
      const seats = (m % 2 ? [0, 1] : [0]) as Side[], s: any = new Sim({ half: 75, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 1200 + m, human, seats: human ? seats : undefined, style: STYLES[m % 5] }, [0.8, 0.82]), S: Sim = s, R = new Rng(m + 9), I = seats.map(() => newInput()), key: (BtnName | '')[] = seats.map(() => ''), left = seats.map(() => 0), wait = seats.map(() => 30); s.wet = m % 2; S.setPhase('kickoff'); let open: { p: Pl; n: number } | null = null, watch: { p: Pl; at: number }[] = [];
      for (let i = 0; i < 60 * 400 && S.phase !== 'full' && !S.so; i++) {
        if (human) S.people.all.forEach((c, k) => { // the same man at the keys as in tools/touch.ts
          const J = I[k], p = c.man, b = S.ball, own = b.owner === p || S.set?.taker === p, gx = S.goalX(c.team), x = own ? gx - p.x : b.x + b.vx * 0.2 - p.x, z = own ? -p.z * 0.4 : b.z + b.vz * 0.2 - p.z; J.sprint = Math.sin(i * 0.02 + k) > 0; const goes = b.target === p && !b.owner;      // while a pass is on its way to him he points where he wants to go with it
          if (i % 12 === k) { const a = Math.round(Math.atan2(goes ? -p.z * 0.4 : z, goes ? gx - p.x : x) / (Math.PI / 4) + (own && R.chance(0.3) ? R.pick([-1, 1]) : 0)) * 45, on = own || goes || hyp(x, z) > 0.5; J.mx = on ? Math.cos(a / DEG) : 0; J.mz = on ? Math.sin(a / DEG) : 0; }
          if (--left[k] < 0) key[k] = ''; if (!key[k] && --wait[k] < 0 && (own || R.chance(0.004))) { key[k] = own ? (hyp(gx - p.x, p.z) < 20 ? 'shoot' : R.pick(['pass', 'pass', 'through', 'through', 'lob'] as const)) : b.owner && b.owner.team !== c.team ? 'tackle' : 'pass'; left[k] = R.int(3, 34); wait[k] = left[k] + R.int(10, 70); } for (const q of BTNS) hold(J, q, key[k] === q);
        });
        const o = S.ball.owner, { x, z } = S.ball; S.step(DT, I); steps++; S.events.length = 0; const b = S.ball, T = S.opening; if (o && b.owner === o && S.phase === 'play' && hyp(b.x - x, b.z - z) > 0.42) out.leaps++; if (i % 10 === 0) { P.add(b.x, b.z, s.rng.s); for (const p of S.ps) P.add(p.x, p.z); }
        const behind = (p: Pl) => hyp(p.vx, p.vz) > 3 && (b.x - p.x) * p.vx + (b.z - p.z) * p.vz < 0, turns = (p: Pl) => { const c = S.who(p); return !c || c.mx * p.vx + c.mz * p.vz < 0.5 * hyp(c.mx, c.mz) * hyp(p.vx, p.vz); };
        if (T?.t === 0) { out.opens++; watch.push({ p: T.by, at: S.now + 1 }); open = behind(T.by) && !turns(T.by) ? { p: T.by, n: 0 } : null; if (open) out.after++; } else if (open) { if (b.owner !== open.p || !behind(open.p) || turns(open.p)) open = null; else if (++open.n === 20) out.late++; }      // one who turns back on it has it behind him because he wants to
        watch = watch.filter((w) => { if (S.now < w.at) return true; if (S.phase === 'play' && (b.owner?.team ?? b.lastTeam) !== w.p.team) out.lost++; return false; });
        if (S.phase === 'goal' && S.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') s.nextHalf();
      }
      const t = (a: readonly number[]) => a[0] + a[1], Q = t(S.stats.pass); out.score.push(t(S.score)); out.shots.push(t(S.stats.shots)); out.pass.push(Q); out.hit.push(pct(t(S.stats.passOk), Q));
    }
    out.ms = (performance.now() - t0) / steps; out.print = P.text; return out;
  };
  const a = past(() => season(true, N)), b = season(true, N); for (const [k, name, most] of [['score', 'gol', 1], ['shots', 'şut', 2], ['pass', 'pas', 6], ['hit', 'isabet %', 5]] as const) { const d = b[k].map((x, i) => x - a[k][i]), e = Math.sqrt(mean(d.map((q) => (q - mean(d)) ** 2)) / (N - 1)); ok(`${name}: en çok ${most} kayar`, Math.abs(mean(d)) < most, `${mean(a[k]).toFixed(2)} -> ${mean(b[k]).toFixed(2)}, fark ${mean(d).toFixed(2)} ± ${e.toFixed(2)}`); }
  ok('maçta da top topuğunda kalmaz', b.late <= a.late * 0.5, `üçte bir saniye arkada: ${a.late} / ${a.after} -> ${b.late} / ${b.after}; bütün açışlar ${a.opens} -> ${b.opens}`); ok('ilk dokunuştan sonra top kaybı artmaz', pct(b.lost, b.opens) <= pct(a.lost, a.opens) + 3, `bir saniye sonra rakipte %${pct(a.lost, a.opens).toFixed(1)} -> %${pct(b.lost, b.opens).toFixed(1)}`); ok('top sıçramaz', b.leaps === 0, `${b.leaps}`);
  const c = past(() => season(false, N / 3)), d = season(false, N / 3); ok('bilgisayar maçları adım adım aynı (xG ayarı yerinde)', c.print === d.print, `${c.print} / ${d.print}`); console.log(`       adım başına ${a.ms.toFixed(3)} -> ${b.ms.toFixed(3)} ms`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
