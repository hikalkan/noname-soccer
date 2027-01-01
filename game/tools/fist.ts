// node tools/fist.ts [matches] - high crosses in front of goal: which ones does the keeper come for, what does he hold, what does he fist away, and where does it go then?
// 1. corners as the computer takes them, crosses that come down in a crowd, and the same ones with nobody near  2. whole matches, half of them with the keyboard bot
// All 22 men play on in every scene, for both sides, both goals and both wings. Every limit is measured here on purpose, not imported from the game; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Ev, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 24), N = 480, DT = 1 / 60, hyp = Math.hypot, T0 = Date.now(), W: any = globalThis;
/** where two hands get to a ball over his head, metres, and how long back, knees and arms need for it, seconds */
const HANDS = 2.75, HEAD = 1.6, JUMP = 0.12;
let R = new Rng(7), bad = 0;
Math.random = () => R.next();
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(68)} ${note}`); };
const pc = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(0) : '0') + '%';
const mid = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0;
const most = (a: number[]) => Math.max(-99, ...a), least = (a: number[]) => Math.min(99, ...a);

type V = [number, number, number];
/** a ball he has fisted. x runs from his goal up the pitch. `land` = metres from the middle of his goal to where it would come down, `fly` = from his fists to there, `high` = where he hit it, `top` = how high it goes. And whether they have shot, or scored, within three seconds */
interface Fist { in: V; off: V; land: number; fly: number; high: number; top: number; inward: boolean; shot: boolean; goal: boolean; label: string }
/** he has gone up for one that nobody else has touched since: metres between his hands and the ball when they should have met, and how far he went back towards his goal */
interface Leap { apart: number; back: number; label: string }
const FIRST = ['tuttu', 'yumruk', 'çeldi', 'hücum', 'savunma', 'kimse'] as const;
type First = (typeof FIRST)[number];
interface Cross {
  gk: 0 | 1; /** seconds he has in hand when he sets off at once, below 0 he never gets there */ spare: number; /** where he stands when it is struck: off his line, and beside the middle on the side it comes from */ out: number; side: number;
  /** who has it first, how far the next rival is from his hands then, and how high they are */ first: First; near: number; high: number; /** within three seconds */ shot: boolean; goal: boolean;
}

const speed = (v: V) => hyp(...v);
/** how fast a fist went into the ball, m/s, along the push it has given: leather gives back half of the pace they meet with */
const arm = (f: Fist) => { const j = f.off.map((x, i) => x - f.in[i]), n = hyp(...j) || 1; return j.reduce((s, x, i) => s + x * (f.off[i] + 0.5 * f.in[i]), 0) / n / 1.5; };
/** the ball has just been crossed: with how much time in hand would he have both hands on it, at the best place on its way? */
function spare(s: Sim, g: Pl): number {
  const q = s.ghost(), gx = -s.dir[g.team] * F.HX; let m = -9;
  for (let i = 1; i < 150; i++) { s.fly(q, DT, false); if (q.y > HEAD && q.y < HANDS && Math.abs(q.x) < F.HX && Math.abs(q.x - gx) < 9 && Math.abs(q.z) < 8) m = Math.max(m, i * DT - JUMP - s.eta(g, q.x, q.z)); }
  return m;
}
/** watches one keeper, step by step */
class Watch {
  fists: Fist[] = []; leaps: Leap[] = []; private s: Sim; private g: Pl; private since = 9; private up: { x: number; at: number } | null = null;
  /** the ball before the step: its way, when it was last turned, and whether it was nobody's */ private was: V = [0, 0, 0]; private turned = -9; private free = true;
  constructor(s: Sim, g: Pl) { this.s = s; this.g = g; }
  before() { const { vx, vy, vz, owner } = this.s.ball; this.was = [vx, vy, vz]; this.turned = this.s.turnedAt; this.free = !owner; }
  after(E: readonly Ev[], label: string) {
    const { s, g, was } = this, b = s.ball, d = s.dir[g.team], v = g.save, high = !!v && !v.shot && (v.kind === 'punch' || v.kind === 'claim' || v.kind === 'high'); this.since += DT;
    if (!high) this.up = null; else if (!this.up && !v.done) this.up = { x: g.x, at: s.now };
    const mine = E.find((e) => e.e === 'save' && e.gk === g), other = !this.free || this.turned >= (this.up?.at ?? 0) || E.some((e) => e.e === 'kick' || e.e === 'touch' || e.e === 'block' || e.e === 'post');      // somebody or the post was there before his hands, even in this very step: it only comes off them
    if (this.up && v?.done) { if (!other) this.leaps.push({ apart: mine ? 0 : hyp(b.x - v.x, b.y - v.y, b.z - v.z), back: (this.up.x - g.x) * d, label }); this.up = null; }
    if (mine?.e === 'save' && mine.kind === 'punch' && !mine.caught && !other) {
      const q = s.ghost(); let inward = false, top = b.y; for (let i = 0; i < 240 && (q.y > F.BALL + 0.02 || !i); i++) { s.fly(q, DT, false); top = Math.max(top, q.y); if (q.x * d < -F.HX && Math.abs(q.z) < F.GW && q.y < F.GH) inward = true; }
      this.fists.push({ in: [was[0] * d, was[1], was[2]], off: [b.vx * d, b.vy, b.vz], land: hyp(q.x + d * F.HX, q.z), fly: hyp(q.x - b.x, q.z - b.z), high: v!.y, top, inward, shot: false, goal: false, label }); this.since = 0;
    }
    const last = this.fists.at(-1); if (last && this.since < 3) for (const e of E) { if (e.e === 'kick' && b.shot?.by === e.p && e.p.team !== g.team) last.shot = true; if (e.e === 'goal' && e.team !== g.team) last.goal = true; }
  }
}
const told = (L: Fist[]) => { const land = L.map((f) => f.land); return L.length ? `hız ${mid(L.map((f) => speed(f.in))).toFixed(1)} → ${mid(L.map((f) => speed(f.off))).toFixed(1)} m/s, ${mid(L.map((f) => f.high)).toFixed(2)} m yüksekte, kaleden ${[0.1, 0.5, 0.9].map((u) => mid(land, u).toFixed(0)).join(' - ')} m uzağa; 3 sn içinde şut ${L.filter((f) => f.shot).length}, gol ${L.filter((f) => f.goal).length}` : '-'; };
/** what every fist has to keep to, in a scene or in a match */
function firm(L: Fist[]) {
  const gain = L.map((f) => speed(f.off) - speed(f.in)), land = L.map((f) => f.land); if (!L.length) return;
  ok('yumruk bir kolun gücündedir, yukarı ve kaleden uzağa gider', most(L.map(arm)) < 5 && most(gain) < 4 && L.every((f) => f.off[0] > 1 && f.off[1] > 0.5 && !f.inward), `${L.length} yumruk, kol en çok ${most(L.map(arm)).toFixed(1)}, hız farkı en çok ${most(gain).toFixed(1)} m/s`);
  ok('yumrukladığı top ne kalenin önüne düşer ne 30 metre uçar', least(land) > 8 && most(L.map((f) => f.fly)) < 30, `kaleden en az ${least(land).toFixed(1)} m; yumruktan yere en çok ${most(L.map((f) => f.fly)).toFixed(1)} m, en yüksek ${most(L.map((f) => f.top)).toFixed(1)} m`);
}
/** he never goes up for a ball he does not get, and never backwards into his goal */
const steady = (L: Leap[]) => { const miss = L.filter((l) => l.apart > 0.6), back = most(L.map((l) => l.back)); ok('boşa ve geriye sıçramaz', miss.length <= L.length * 0.03 && back < 1.2, `${L.length} sıçrayış, ${miss.length} boşa${miss.length ? ` (${miss[0].label})` : ''}${L.length ? `; geriye en çok ${Math.max(0, back).toFixed(2)} m` : ''}`); };

// ------------------------------------------------------------------ 1. the scenes
type Kind = 'köşe' | 'kalabalık' | 'açık';
/** the n-th one: side, end and wing take turns. In a crowd three men run to where the ball comes down, each with a marker; in the open they are too far away. `to` sends the ball there as soon as the boot has struck it */
function stage(kind: Kind, n: number): { s: Sim; by: 0 | 1; to?: () => void } {
  R = new Rng(900 + n); const by = (n % 2) as 0 | 1, d = (n >> 1) % 2 ? -1 : 1, sg = (n >> 2) % 2 ? -1 : 1, gx = d * F.HX, s = new Sim({ half: 6000, difficulty: 0.76, seed: 5000 + n * 31, human: false }, [0.8, 0.8]), b = s.ball;
  s.dir = by ? [-d, d] : [d, -d]; s.set = null; s.setPhase('play'); s.now = 1; s.wet = (n >> 3) % 2; const u0 = R.range(3, 14), w0 = R.range(16, 25);
  for (const p of s.ps) { s.resetPl(p); [p.x, p.z] = s.anchor(p, gx - d * u0, sg * w0, p.team === by); p.face = Math.atan2(gx - d * u0 - p.x, sg * w0 - p.z); }
  if (kind === 'köşe') { s.dead('corner', by, gx - d * 0.35, sg * (F.HZ - 0.35)); return { s, by }; }
  const u = R.range(3, 8), w = R.range(-5, 5), men = s.mates(by).filter((p) => p.idx >= 5), wing = men.shift()!, foes = s.mates(1 - by).filter((p) => p.idx), away = kind === 'açık' ? 15 : 0;
  Object.assign(wing, { x: gx - d * u0, z: sg * w0, face: Math.atan2(-d * (u - u0), sg * (w - w0)) }); Object.assign(s.gk(1 - by), { x: gx - d, z: sg * 2.2 });
  for (let i = 0; i < 3; i++) { // from so far away, and round it by so much
    const r = R.range(3, 6) + away, a = R.range(-1, 1) + (i - 1) * 1.1, m = men[i], f = foes[i], run = { vx: d * 4.5 * Math.cos(a), vz: -4.5 * Math.sin(a) }, face = Math.atan2(run.vx, run.vz), x = gx - d * (u + r * Math.cos(a)), z = sg * w + r * Math.sin(a); Object.assign(m, { x, z, face, ...run }); Object.assign(f, { x: x + d * 1.1, z, face, ...run });
  }
  if (away) for (const p of s.ps) if (p.idx && p !== wing && hyp(p.x - gx + d * u, p.z - sg * w) < 14) p.x = gx - d * (u + away);
  s.putBall(wing.x + Math.sin(wing.face) * 0.45, wing.z + Math.cos(wing.face) * 0.45); s.gain(wing); s.startKick(wing, 'cross', 0.7, 0, 0, men[1]);
  return { s, by, to: () => { b.target = null; b.curl = sg * d * 3; b.lift = 1.6; (s as any).launch(gx - d * u, 2.2, sg * w, 0.74 + hyp(gx - d * u - b.x, sg * w - b.z) * 0.021); } };
}
/** from the boot until three seconds after the first touch. Null: that corner was played short */
function play(kind: Kind, n: number): { c: Cross; w: Watch; print: string } | null {
  const { s, by, to } = stage(kind, n), g = s.gk(1 - by), b = s.ball, I = newInput(), w = new Watch(s, g), c: Cross = { gk: g.team, spare: -9, out: 0, side: 0, first: 'kimse', near: 9, high: 0, shot: false, goal: false }; let on = false, met = false, left = 180;
  for (let i = 0; i < 1200 && left > 0; i++) {
    w.before(); s.step(DT, I); const E = s.events.splice(0);
    if (!on) { const k = E.find((e) => e.e === 'kick'); if (k?.e !== 'kick') continue; if (k.kind !== 'cross') return null; to?.(); on = true; c.spare = spare(s, g); c.out = F.HX + g.x * s.dir[g.team]; c.side = g.z * Math.sign(b.z); continue; }
    w.after(E, `${kind} ${n}`); for (const e of E) if (e.e === 'goal' && e.team === by) c.goal = true; else if (e.e === 'kick' && b.shot?.by === e.p && e.p.team === by) c.shot = true; if (met) { left--; continue; }
    for (const e of E) if (e.e === 'save') { met = true; c.first = e.caught ? 'tuttu' : e.kind === 'punch' ? 'yumruk' : 'çeldi'; c.near = s.space(g.save!.x, g.save!.z, by); c.high = g.save!.y; break; } else if (e.e === 'kick' || e.e === 'touch' || e.e === 'block') { met = true; c.first = e.p.team === by ? 'hücum' : 'savunma'; break; }
    if (!met && b.owner) { met = true; c.first = b.owner.team === by ? 'hücum' : b.owner.idx ? 'savunma' : 'tuttu'; } if (s.phase !== 'play') break;
  }
  return { c, w, print: s.ps.map((p) => p.x.toFixed(4)).join() + b.x + s.rng.s };
}
console.log(`1. Ortalar (${N}'er)`);
{
  const all: Record<Kind, Cross[]> = { köşe: [], kalabalık: [], açık: [] }, KINDS = Object.keys(all) as Kind[], fists: Fist[] = [], leaps: Leap[] = [], hands = (L: Cross[]) => L.filter((c) => c.first === 'tuttu' || c.first === 'yumruk' || c.first === 'çeldi'), of = (L: Cross[], f: First) => L.filter((c) => c.first === f).length, can = (L: Cross[]) => L.filter((c) => c.spare >= 0.1);
  for (const kind of KINDS) {
    for (let n = 0; n < N; n++) { const r = play(kind, n); if (!r) continue; all[kind].push(r.c); fists.push(...r.w.fists); leaps.push(...r.w.leaps); }
    const A = all[kind]; for (const [name, L] of [['yetişebileceği', can(A)], ['geri kalan', A.filter((c) => c.spare < 0.1)]] as const) console.log(`  ${kind.padEnd(10)} ${name.padEnd(15)} ${String(L.length).padStart(3)}: ${FIRST.map((f) => `${f} ${of(L, f)}`).join(', ')}; şut ${L.filter((c) => c.shot).length}, gol ${L.filter((c) => c.goal).length}`);
  }
  const crowd = [...all.köşe, ...all.kalabalık], high = hands(crowd).filter((c) => c.high > HEAD), tight = high.filter((c) => c.near < 1.2), free = hands([...crowd, ...all.açık]).filter((c) => c.high > HEAD && c.near > 3), share = [0, 1].map((t) => { const L = can(crowd).filter((c) => c.gk === t); return hands(L).length / (L.length || 1); });
  console.log(`  kalabalıkta havada eline aldığı ${high.length}: ${mid(high.map((c) => c.high)).toFixed(2)} m yüksekte, en yakın rakip ${mid(high.map((c) => c.near)).toFixed(1)} m\n  yumruklar ${fists.length}: ${told(fists)}\n`);
  ok('köşe vuruşunu çizgide ya da direk dibinde beklemez', all.köşe.every((c) => c.out > 1.5 && c.out < 3.5 && Math.abs(c.side) < 1.5), `çizgiden ${mid(all.köşe.map((c) => c.out)).toFixed(1)} m önde, ortadan ${mid(all.köşe.map((c) => c.side)).toFixed(1)} m yanda`);
  ok('köşede ve kalabalıkta yetişebildiği topun peşine düşer', hands(can(all.köşe)).length > can(all.köşe).length * 0.25 && hands(can(all.kalabalık)).length > can(all.kalabalık).length * 0.7, `köşe ${hands(can(all.köşe)).length}/${can(all.köşe).length}, kalabalık ${hands(can(all.kalabalık)).length}/${can(all.kalabalık).length}`);
  ok('rakip omzundaysa çoğunu yumruklar', tight.length >= 10 && of(tight, 'yumruk') > tight.length * 0.7, `${of(tight, 'yumruk')}/${tight.length}`);
  ok('boşken yumruk atmaz, tutar', free.length >= 40 && of(free, 'yumruk') <= free.length * 0.01 && of(free, 'tuttu') > free.length * 0.95, `${of(free, 'tuttu')}/${free.length}`);
  ok('açıkta yetişebildiğini alır', hands(can(all.açık)).length > can(all.açık).length * 0.85, `${hands(can(all.açık)).length}/${can(all.açık).length}`);
  firm(fists); steady(leaps); ok('yumruktan sonra kale kapısı açılmaz', fists.filter((f) => f.shot).length <= fists.length * 0.35 && fists.filter((f) => f.goal).length <= fists.length * 0.1, `şut ${pc(fists.filter((f) => f.shot).length, fists.length)}, gol ${pc(fists.filter((f) => f.goal).length, fists.length)}`);
  ok('iki kaleci de aynı cesarette', Math.abs(share[0] - share[1]) < 0.15, share.map((x) => pc(x, 1)).join(' / ')); ok('aynı tohum aynı ortayı verir', KINDS.every((k) => [1, 6].every((n) => play(k, n)?.print === play(k, n)?.print)));
}

// ------------------------------------------------------------------ 2. matches
console.log(`\n2. Maçlar (${MATCHES}, yarısı klavye botu)`);
{
  const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), fists: Fist[] = [], leaps: Leap[] = [], sum = { cross: 0, can: 0, high: 0, shots: 0, goals: 0, after: 0, corners: 0 }, first: Record<First, number> = { tuttu: 0, yumruk: 0, çeldi: 0, hücum: 0, savunma: 0, kimse: 0 }; W.window = W;
  for (let m = 0; m < MATCHES; m++) {
    R = new Rng(500 + m); const human = m % 2 === 0, s = new Sim({ half: 110, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 2600 + m, human, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), I = newInput(), b = s.ball, game: any = (W.__game = { S: s, ctl: {} }), eyes = [0, 1].map((t) => new Watch(s, s.gk(t))); (0, eval)(BOT); s.setPhase('kickoff');
    /** the keeper who could have the cross that is on its way, and when the last one was struck */ let live: Pl | null = null, struck = -9;
    for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) {
      if (human) game.ctl.bot(I); for (const w of eyes) w.before(); s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; const E = s.events.splice(0); for (const w of eyes) w.after(E, `maç ${m}, adım ${i}`);
      for (const e of E) {
        if (e.e === 'goal') { sum.goals++; if (s.now - struck < 5) sum.after++; } if (e.e === 'save' && !e.by && (e.kind === 'claim' || e.kind === 'high' || e.kind === 'punch')) sum.high++;
        if (live && (e.e === 'save' || e.e === 'kick' || e.e === 'touch')) { first[e.e === 'save' ? (e.caught ? 'tuttu' : e.kind === 'punch' ? 'yumruk' : 'çeldi') : e.p.team === live.team ? 'savunma' : 'hücum']++; live = null; }
        if (e.e === 'kick' && e.kind === 'cross') { sum.cross++; struck = s.now; const g = s.gk(1 - e.p.team); if (spare(s, g) >= 0.1) { sum.can++; live = g; } }
      }
      if (live && (b.owner || s.phase !== 'play')) { first[!b.owner ? 'kimse' : b.owner === live ? 'tuttu' : b.owner.team === live.team ? 'savunma' : 'hücum']++; live = null; }
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    sum.shots += s.stats.shots[0] + s.stats.shots[1]; sum.corners += s.stats.corners[0] + s.stats.corners[1]; for (const w of eyes) { fists.push(...w.fists); leaps.push(...w.leaps); }
  }
  console.log(`  ${sum.shots} şut, ${sum.goals} gol (${sum.after} tanesi ortadan sonraki 5 sn içinde), ${sum.corners} korner, ${sum.cross} orta; yetişebileceği ${sum.can}: ${FIRST.map((f) => `${f} ${first[f]}`).join(', ')}\n  şut olmayan yüksek topa ${sum.high} kez eliyle dokundu; yumruklar ${fists.length}: ${told(fists)}${fists.length ? `\n  ${fists.slice(0, 8).map((f) => f.label).join('; ')}` : ''}`);
  firm(fists); steady(leaps);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
