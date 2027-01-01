// node tools/pullback.ts - the ball is at their goal line or at the corner of the area: whom can he roll it back to, and what comes of it?
// 1. attacks from the same start again and again, at both ends and on both wings, for a person on ORTA and ZOR and for the computer on ZOR. Only the man on the ball follows a script, everybody else plays
// 2. at the end of each of them the ball is rolled to whoever is open behind it, and the match goes on: who gets it, is it a shot, who is there for the second ball
// 3. whole matches, the computer against itself and against a scripted person: the same questions, and what it costs: offside, balls lost and shots on the break, left and right
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import { look, xg } from '../src/game/chance.ts';
import { F } from '../src/game/field.ts';
import type { Formation } from '../src/game/formation.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, FORMS: Formation[] = ['4-4-2', '4-3-3', '3-5-2'], T0 = Date.now();
type Sums = Record<string, [number, number]>;
const add = (S: Sums, k: string, v: number | boolean, n = 1) => { const o = (S[k] ??= [0, 0]); o[0] += +v; o[1] += n; }, val = (S: Sums, k: string) => { const o = S[k]; return o ? o[0] / (o[1] || 1) : 0; };
let bad = 0;
const check = (what: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(66)} ${info}`); };

// ------------------------------------------------------------------ what the man on the ball has
/** goals to be expected from a first-time strike of his at (x, z), everybody where he is now */
const worth = (s: Sim, by: Pl, x: number, z: number) => xg({ ...look(Object.create(s, { ball: { value: { ...s.ball, x, z, shot: null } } }) as Sim, by), how: 'first' });
interface Back { q: Pl; x: number; z: number; v: number; /** seconds in hand */ m: number }
/** the way looks open from the stands: what tools/runs.ts asks before its person plays a pass */
const clear = (s: Sim, x: number, z: number, foe: number) => { const b = s.ball, X = x - b.x, Z = z - b.z, L = X * X + Z * Z || 1; return s.mates(foe).every((f) => { const u = Math.max(0.1, Math.min(1, ((f.x - b.x) * X + (f.z - b.z) * Z) / L)); return hyp(f.x - b.x - X * u, f.z - b.z - Z * u) / (0.6 + u) > 0.9; }); };
/** everybody the ball can be rolled back to: behind it, in front of goal, and the way is open for boot and eye */
function backs(s: Sim, o: Pl): Back[] {
  const b = s.ball, d = s.dir[o.team], out: Back[] = []; for (const q of s.mates(o.team)) {
    if (q === o || !q.idx || q.state !== 'move' || s.rules.beyond(q)) continue; const r = s.route(o, q); if (r.air || r.m < 0.1 || (b.x - r.x) * d < 1.5 || F.HX - r.x * d > 24 || Math.abs(r.z) > 14 || !clear(s, r.x, r.z, 1 - o.team)) continue; out.push({ q, x: r.x, z: r.z, v: worth(s, q, r.x, r.z), m: r.m });
  }
  return out.sort((a, c) => c.v - a.v);
}
/** one look at the men without the ball */
function scan(S: Sums, s: Sim, o: Pl) {
  const b = s.ball, t = o.team, d = s.dir[t], side = Math.sign(b.z) || 1, line = s.rules.line(t), foes = s.mates(1 - t).filter((f) => f.idx), men = s.mates(t).filter((q) => q !== o && q.idx && !s.who(q) && q.state === 'move'), B = backs(s, o), front = men.filter((q) => q.x * d > 26 && Math.abs(q.z) < 20), behind = (q: Pl) => q.x * d < b.x * d - 1.5 && F.HX - q.x * d < 24 && Math.abs(q.z) < 14;
  const near = men.some((q) => q.x * d > Math.min(38, line - 3) && q.z * side > -1 && q.z * side < 8), far = men.some((q) => q.x * d > Math.min(36, line - 3) && q.z * side <= -1 && q.z * side > -12);
  add(S, 'geri çıkarma açık', B.length > 0); add(S, 'iki ayrı geri çıkarma açık', B.some((p, i) => B.slice(i + 1).some((c) => hyp(p.x - c.x, p.z - c.z) > 5))); add(S, 'en iyisinin gol değeri', B[0]?.v ?? 0); add(S, 'iyi şut veren çıkarma', (B[0]?.v ?? 0) > 0.15);
  add(S, 'ön direk', near); add(S, 'arka direk', far); add(S, 'üç şerit birden', near && far && B.length > 0); add(S, 'topun gerisinde, ceza yayı çevresinde adam', front.filter(behind).length);
  let close = 0, shade = 0, both = 0; for (let i = 0; i < front.length; i++) for (let j = i + 1; j < front.length; j++) {
    const p = front[i], q = front[j]; if (hyp(p.x - q.x, p.z - q.z) < 4) close++; if (foes.some((f) => [p, q].every((m) => { const x = m.x - b.x, z = m.z - b.z, L = x * x + z * z || 1, k = ((f.x - b.x) * x + (f.z - b.z) * z) / L; return k > 0.08 && k < 1 && hyp(f.x - b.x - x * k, f.z - b.z - z * k) < 1; }))) { shade++; if (behind(p) && behind(q)) both++; }
  }
  add(S, 'çıkarma bekleyen ikisi aynı savunmacının arkasında', both > 0);
  add(S, '4 m’den yakın çift', close); add(S, 'aynı savunmacının arkasında çift', shade); add(S, 'ofsaytta duran', men.filter((q) => s.rules.beyond(q, 0.3)).length); add(S, 'evde kalan adam', men.filter((q) => q.x * d < b.x * d - 18).length);
  const R = men.find((q) => s.slot[q.id]?.run?.way === 'pull'); if (R) { const P = s.plan[R.id]; add(S, 'çıkarmaya koşan: kaleye m', hyp(F.HX - R.x * d, R.z)); add(S, 'çıkarmaya koşan: hedefi kaleye m', hyp(F.HX - P.x * d, P.z)); }
  return B;
}
/** runs that lead nowhere: at a run, and within a second and a half at a run the other way */
class Fro {
  private ran = new Map<Pl, { x: number; z: number; t: number }>(); private plan = new Map<Pl, { x: number; z: number }>();
  look(S: Sums, s: Sim, men: Pl[]) { add(S, 'git gel', 0, DT); add(S, 'hedef sıçraması', 0, DT); for (const p of men) { const to = s.plan[p.id], was = this.plan.get(p); if (was && p.x * s.dir[p.team] > 20 && hyp(to.x - was.x, to.z - was.z) > 5) add(S, 'hedef sıçraması', 1, 0); this.plan.set(p, { x: to.x, z: to.z }); const v = hyp(p.vx, p.vz); if (v <= 3) continue; const x = p.vx / v, z = p.vz / v, l = this.ran.get(p), same = l && s.now - l.t < 1.5 ? l.x * x + l.z * z : 1; if (same < -0.5) { add(S, 'git gel', 1, 0); this.ran.delete(p); } else if (same > 0.5) this.ran.set(p, { x, z, t: s.now }); } }
}

// ------------------------------------------------------------------ 1. and 2. the attacks
/** to the goal line, or to the corner of the area and inside: metres up the pitch and off the middle, and when he is there, seconds */
const PATHS = { dip: [[20, 23, 0], [43, 19, 3.6], [45.5, 15, 5]], köşe: [[14, 23, 0], [31, 21, 2.9], [33, 14, 5]] } as const;
type Path = keyof typeof PATHS;
interface Who { name: string; side: 0 | 1; level: number }
const WHO: Who[] = [{ name: 'ORTA biz', side: 0, level: 0.76 }, { name: 'ZOR biz', side: 0, level: 0.95 }, { name: 'ZOR cpu', side: 1, level: 0.95 }];
function attack(S: Sums, { side, level }: Who, path: Path, form: Formation, end: number, wing: number, seed: number) {
  const s = new Sim({ half: 6000, difficulty: level, seed, human: true, style: STYLES[0], formations: [form, form] }, [0.8, 0.8]), luck = new Rng(seed), I = newInput(), P = PATHS[path], foe = (1 - side) as 0 | 1;
  s.dir = side ? [-end, end] : [end, -end]; s.tilt = [wing, wing]; s.set = null; s.setPhase('play'); s.now = 20; let [x, z] = [P[0][0] * end, P[0][1] * wing];
  for (const p of s.ps) { s.resetPl(p); const [a, b] = s.anchor(p, x, z, p.team === side); Object.assign(p, { x: a + luck.range(-1.5, 1.5) * end, z: b + luck.range(-1.5, 1.5) * wing, face: (s.dir[p.team] * Math.PI) / 2, think: luck.next() * 0.2 }); }
  for (const p of s.mates(side)) if (p.idx && s.rules.beyond(p)) p.x = end * (s.rules.line(side) - 0.5);
  const me = s.mates(side).filter((p) => p.idx && Math.abs(p.fz) > 0.6 && p.role !== 'DF').sort((p, q) => hyp(p.x - x, p.z - z) - hyp(q.x - x, q.z - z))[0]; Object.assign(me, { x, z }); s.putBall(x + 0.5 * end, z); s.ball.lastTeam = side; if (!side) s.ctrl = me; s.gain(me, true); s.had = side; s.wonAt = s.now - 9; s.events.length = 0;
  const fro = new Fro(), pace = luck.range(0.9, 1.1), last = P.at(-1)![2]; let B: Back[] = [];
  for (let i = 1; i * DT * pace < last; i++) {
    for (const f of s.mates(foe)) f.cool = 9; Object.assign(me, { think: 9, trickCd: 9, juke: 0 }); s.step(DT, I); s.events.length = 0; if (s.phase !== 'play' || s.ball.owner !== me) { add(S, 'yarım kalan', 1); return; }
    const T = i * DT * pace, k = P.findIndex((p) => p[2] > T), a = P[k - 1], c = P[k], u = (T - a[2]) / (c[2] - a[2]), X = (a[0] + (c[0] - a[0]) * u) * end, Z = (a[1] + (c[1] - a[1]) * u) * wing; Object.assign(me, { x: X, z: Z, vx: (X - x) / DT, vz: (Z - z) / DT, face: Math.atan2(X - x, Z - z) }); x = X; z = Z; Object.assign(s.ball, { x: x + 0.5 * end, z });
    if (T < 1) continue; fro.look(S, s, s.mates(side).filter((q) => q.idx && q !== me)); if (T > last - 1.8 && i % 6 === 0) B = scan(S, s, me);
  }
  add(S, 'yarım kalan', 0); const to = B[0]; add(S, 'sonunda çıkaracak biri var', !!to); if (!to) return;
  // the pass, and whatever comes of it in four seconds. A person strikes it as it comes
  s.startKick(me, 'pass', 0.4, 0, 0, to.q); let got = -1, shot = 0, lost = -1; for (let i = 0; i < 240 && s.phase === 'play'; i++) {
    if (!side) { const q = I.shoot, down = i > 14 && i < 34; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; I.mx = end; I.mz = 0; } s.step(DT, I);
    for (const e of s.events.splice(0)) if (e.e === 'kick' && e.p !== me) { if (got < 0) got = e.p.team; if (e.p.team === side && s.ball.shot?.by === e.p) shot = Math.max(shot, xg(look(s, e.p))); } const o = s.ball.owner; if (o && o !== me && got < 0) got = o.team; if (o && o.team === foe && o.idx && lost < 0) lost = i; if (lost >= 0) break;
  }
  add(S, 'çıkan top arkadaşta', got === side); add(S, 'çıkarma şut oldu', shot > 0); add(S, 'çıkarmanın xG’si', shot);
}
/** six goes for every formation, end and wing */
const EACH = 6, seen: Record<Path, Sums[]> = { dip: [], köşe: [] }, wings: Sums[] = [{}, {}], ends: Sums[] = [{}, {}];
for (const path of Object.keys(PATHS) as Path[]) for (const who of WHO) {
  const all: Sums = {}; seen[path].push(all); for (const form of FORMS) for (const end of [1, -1]) for (const wing of [1, -1]) for (let n = 0; n < EACH; n++) { const one: Sums = {}; attack(one, who, path, form, end, wing, 500 + n * 31); for (const S of [all, wings[+(wing * end > 0)], ends[+(end > 0)]]) for (const k in one) add(S, k, ...one[k]); }
}
const table = (cols: [string, Sums][]) => { console.log(''.padEnd(48) + cols.map(([n]) => n.padStart(11)).join('')); for (const k of [...new Set(cols.flatMap(([, S]) => Object.keys(S)))]) console.log('  ' + k.padEnd(46) + cols.map(([, S]) => val(S, k).toFixed(2).padStart(11)).join('')); };
console.log(`1. Aynı hücumlar, ${FORMS.length * 4 * EACH}’er kez: dip çizgide ve ceza sahası köşesinde`); table([...WHO.map((w, i) => [`dip ${w.name}`.slice(0, 11), seen.dip[i]] as [string, Sums]), ...WHO.map((w, i) => [`kş ${w.name}`.slice(0, 11), seen.köşe[i]] as [string, Sums]), ['sol', wings[0]], ['sağ', wings[1]], ['kale -', ends[0]], ['kale +', ends[1]]]);
// what each limit was before the men who wait for the ball back shared its ways: 0.51, 2.76, 0.23
const mean = (L: Sums[], k: string) => L.reduce((n, S) => n + val(S, k), 0) / L.length, every = [...seen.dip, ...seen.köşe], least = (L: Sums[], k: string) => Math.min(...L.map((S) => val(S, k)));
const atLeast = (what: string, v: number, m: number) => check(what, v >= m, `${v.toFixed(2)}, en az ${m}`), atMost = (what: string, v: number, m: number) => check(what, v <= m, `${v.toFixed(2)}, en çok ${m}`);
atLeast('dip çizgide geri çıkarma açık', mean(seen.dip, 'geri çıkarma açık'), 0.56); atMost('hedefler yer değiştirip durmaz, saniyede', mean(every, 'hedef sıçraması'), 2.6); atMost('iki adam yan yana beklemez', mean(every, '4 m’den yakın çift'), 0.21);
atLeast('ön direk', least(every, 'ön direk'), 0.9); atLeast('arka direk', least(every, 'arka direk'), 0.9); atLeast('çıkan top arkadaşa gider', least(every, 'çıkan top arkadaşta'), 0.95); atMost('ofsaytta duran', Math.max(...every.map((S) => val(S, 'ofsaytta duran'))), 0.12); atLeast('evde adam kalır', least(every, 'evde kalan adam'), 2);
for (const [what, [a, b]] of [['iki kanat aynı', wings], ['iki kale aynı', ends]] as const) atMost(what, Math.abs(val(a, 'geri çıkarma açık') - val(b, 'geri çıkarma açık')), 0.08);

// ------------------------------------------------------------------ 3. matches
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8');
function match(S: [Sums, Sums], person: boolean, seed: number, level: number): string {
  const s = new Sim({ half: 110, difficulty: level, seed, human: person, draw: true, style: STYLES[seed % 5], formations: [FORMS[seed % 3], FORMS[(seed >> 1) % 3]] }, [0.8, 0.8]), I = newInput(), G = { S: s, ctl: {} as { bot?: (I: unknown) => void } }, luck = new Rng(seed), many = (t: number, k: string, v = 1) => add(S[t], k, v, 0);
  Math.random = () => luck.next(); Object.assign(globalThis, { window: globalThis, __game: G }); if (person) (0, eval)(BOT); s.setPhase('kickoff'); const fro = new Fro(); let had = -1, lost: { t: number; by: number } | null = null, back: { t: number; team: number } | null = null, loose: { t: number; team: number } | null = null;
  for (const t of [0, 1]) for (const k of ['ofsayt/maç', 'şut/maç', 'xG/maç', 'gol/maç', 'geri çıkarma/maç', 'geri çıkarmadan şut/maç', 'kaptırınca yenen kontra şutu/maç']) add(S[t], k, 0, 1);
  for (let n = 0; n < 40000 && s.phase !== 'full'; n++) {
    if (person) G.ctl.bot!(I); s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; const b = s.ball, o = b.owner;
    for (const e of s.events.splice(0)) {
      if (e.e === 'goal') many(e.team, 'gol/maç'); if (e.e === 'offside') many(e.team, 'ofsayt/maç'); if (e.e === 'save' && !e.caught) loose = { t: s.now, team: 1 - e.gk.team }; if (e.e === 'block' && Math.abs(b.x) > 28) loose = { t: s.now, team: 1 - e.p.team };
      if (e.e === 'kick') { const t = e.p.team, d = s.dir[t], to = b.target; if (b.shot?.by === e.p) { many(t, 'şut/maç'); many(t, 'xG/maç', xg(look(s, e.p))); if (back?.team === t && s.now - back.t < 3) many(t, 'geri çıkarmadan şut/maç'); if (lost && lost.by !== t && s.now - lost.t < 9) many(lost.by, 'kaptırınca yenen kontra şutu/maç'); back = null; } else if (to?.team === t && b.x * d > 31 && Math.abs(b.z) > 9 && b.vy < 2 && (b.x - to.tx) * d > 1 && Math.abs(to.tz) < Math.abs(b.z) - 4) { many(t, 'geri çıkarma/maç'); back = { t: s.now, team: t }; } }
    }
    if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); if (s.phase !== 'play') { had = -1; lost = back = loose = null; continue; }
    if (o && o.team !== had) { if (had >= 0) lost = { t: s.now, by: had }; had = o.team; } if (loose && o) { if (o.idx) add(S[loose.team], 'ikinci topu hücum aldı', o.team === loose.team); loose = null; }
    if (s.had >= 0) { const t = s.had, men = s.mates(t).filter((q) => q.idx && q !== o && !s.who(q)); fro.look(S[t], s, men); }
    if (!o?.idx || o.state !== 'move' || s.tick % 12 || o.ownT < 0.25) continue; const t = o.team, u = b.x * s.dir[t], w = Math.abs(b.z); if (u > 28 && w > 9) { const B = scan(S[t], s, o), right = b.z * s.dir[t] > 0; add(S[t], 'kanat payı, sağ', right); add(S[t], `geri çıkarma açık, ${right ? 'sağdan' : 'soldan'}`, B.length > 0); }
  }
  return s.ps.map((p) => p.x.toFixed(6)).join() + s.score;
}
const KINDS: [string, boolean, number, number][] = [['cpu-cpu', false, 0.76, 12], ['kişi ORTA', true, 0.76, 6], ['kişi ZOR', true, 0.95, 6]], games = KINDS.map(([, person, level, N]) => { const S: [Sums, Sums] = [{}, {}]; for (let m = 0; m < N; m++) match(S, person, 6100 + m * 7, level); return S; });
console.log(`\n3. Maçlar: ${KINDS.map(([n, , , N]) => `${n} ${N}`).join(', ')}`); table(KINDS.flatMap(([n], i) => [0, 1].map((t) => [`${n.replace('kişi ', '')} ${t ? 'P2' : 'P1'}`.slice(0, 10), games[i][t]] as [string, Sums])));
atMost('maçta ofsayt bayrağı seyrek', Math.max(...games.flat().map((S) => val(S, 'ofsayt/maç'))), 0.9); atMost('maçta ofsaytta duran', Math.max(...games.flat().map((S) => val(S, 'ofsaytta duran'))), 0.2); check('aynı tohum aynı maç', match([{}, {}], true, 9, 0.95) === match([{}, {}], true, 9, 0.95), '2 maç');
console.log(`\n${bad ? `${bad} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
