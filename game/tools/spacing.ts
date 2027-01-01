// node tools/spacing.ts [matches per club and kind, 1 to 3] - can a club be told by the men who do not have the ball?
// 1. the places alone: nothing on KOLAY, for a person's side or for two people, the men at home stay where they are, both ends and both wings the same, less of it when they are ahead and it is nearly over
// 2. one picture for each club, played for a few seconds: the same men in the same places and the same way with the ball, only the club is another one. ŞİMŞEK is the ordinary side they are held against
// 3. short whole matches, against a scripted person on ORTA and the computer against itself: is it still there, does anybody run to and fro for it, does anybody stand offside or in the same place
// Every limit is checked; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import type { Formation } from '../src/game/formation.ts';
import type { Side } from '../src/game/people.ts';
import { assign, type Slot } from '../src/game/shape.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Pl, type Style } from '../src/game/types.ts';

const DT = 1 / 60, HALF = 110, GAMES = Math.min(3, Math.max(1, Math.round(+(process.argv[2] ?? 1)) || 1));
const CLUBS = ['ŞİMŞEK', 'TORMENTA', 'RONIN', 'FALKEN', 'SIMBA'], [SIMSEK, TORMENTA, RONIN, FALKEN, SIMBA] = [0, 1, 2, 3, 4];
const FORMS: Formation[] = ['4-4-2', '4-3-3', '3-5-2'], ENDS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const, KOLAY = 0.45, ORTA = 0.76, ZOR = 0.95;
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
let broken = 0;
const check = (what: string, ok: boolean, info = '') => { if (!ok) broken++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(70)} ${info}`); };

// ------------------------------------------------------------------ one picture
/** where the ball is: metres up the pitch and off the middle, and how fast it is carried. fresh = the second side has only just won it, and everybody still stands the way he did without it */
interface Picture { u: number; z: number; pace: number; fresh: boolean }
interface Setting { club: number; /** nothing of that way of playing but the legs, and those everybody has: an ordinary side to hold it against */ legs?: boolean; form: Formation; level: number; end: number; wing: number; seed: number; lead?: number; side?: Side; seats?: Side[] }
function stage(P: Picture, { club, legs, form, level, end, wing, seed, lead, side = 1, seats = [0] }: Setting) {
  const s = new Sim({ half: 6000, difficulty: level, seed, human: true, seats, style: STYLES[legs ? SIMSEK : club], formations: [form, form] }, [0.8, 0.8]), luck = new Rng(seed), x = P.u * end, z = P.z * wing;
  s.dir = side ? [-end, end] : [end, -end]; s.tilt = [wing, wing]; s.set = null; if (lead !== undefined) { s.period = 2; s.time = (s.len * 43) / 45; s.score = [Math.max(0, -lead), Math.max(0, lead)]; } s.setPhase('play'); s.now = 20;
  for (const p of s.ps) {
    s.resetPl(p); const [a, b] = s.anchor(p, x, z, (p.team === side) !== P.fresh);
    Object.assign(p, { x: a + luck.range(-1, 1) * end, z: b + luck.range(-1, 1) * wing, face: (s.dir[p.team] * Math.PI) / 2, think: luck.next() * 0.2 });
  }
  for (const p of s.mates(side)) if (p.idx && s.rules.beyond(p)) p.x = end * (s.rules.line(side) - 0.5);
  const me = s.mates(side).filter((p) => p.idx && p.role !== 'DF' && (P.z < 14 || Math.abs(p.fz) > 0.6) /* out there it is a man of the wing */).sort((p, q) => dist(p, { x, z }) - dist(q, { x, z }))[0]; Object.assign(me, { x, z, vx: P.pace * end });
  s.putBall(x + 0.5 * end, z); s.ball.lastTeam = side; s.gain(me); s.had = side; s.wonAt = P.fresh ? s.now : s.now - 9; s.events.length = 0; return { s, me };
}
/** the places the shape gives out in it */
function places(P: Picture, o: Setting) { const { s } = stage(P, o), t = o.side ?? 1; assign(s, t); return { line: s.rules.line(t), d: s.dir[t], men: s.mates(t).map((p) => s.slot[p.id]) }; }

// ------------------------------------------------------------------ what can be seen of it
type Look = Record<string, number>;
const SEEN = { deep: 'en öndeki üçü, topun önünde m', across: 'forvet, topa çapraz m', free: 'topun yanında ve önünde en yakın arkadaş, m', second: 'ikinci rakip topa, m', behind: 'hemen arkasında destek, adam', arc: 'yayda adam', drop: 'yayın öteki yanında adam', box: 'ceza sahasında adam', near: '15 m içinde arkadaş', open: '15 m içinde açık pas' };
function look(s: Sim, me: Pl): Look {
  const t = me.team, d = s.dir[t], men = s.mates(t).filter((q) => q.idx && q !== me), up = (q: Pl) => (q.x - me.x) * d, foes = s.mates(1 - t).filter((q) => q.idx).map((q) => dist(q, me)).sort((a, b) => a - b), goal = { x: d * F.HX, z: 0 };
  return {
    [SEEN.deep]: mean(men.map(up).sort((a, b) => b - a).slice(0, 3)), [SEEN.across]: Math.max(0, ...men.filter((q) => q.post === 'st' && up(q) > 3).map((q) => Math.abs(q.z - me.z))), [SEEN.drop]: men.filter((q) => dist(q, goal) > 17 && dist(q, goal) < 28 && q.z * me.z < 0 && Math.abs(q.z) < 14).length,
    [SEEN.free]: Math.min(30, ...men.filter((q) => up(q) > -3).map((q) => dist(q, me))), [SEEN.second]: foes[1], [SEEN.behind]: men.filter((q) => up(q) <= -3 && dist(q, me) < 12).length,
    [SEEN.arc]: men.filter((q) => dist(q, goal) > 17 && dist(q, goal) < 28 && Math.abs(q.z) < 12).length, [SEEN.box]: men.filter((q) => q.x * d > F.HX - F.BOXX && Math.abs(q.z) < F.BOXZ).length,
    [SEEN.near]: men.filter((q) => dist(q, me) < 15).length, [SEEN.open]: men.filter((q) => dist(q, me) < 15 && !s.rules.beyond(q) && s.route(me, q).m >= 0.1).length,
  };
}
/** Runs that lead nowhere: at a run, and within a second and a half at a run the other way. And places that jump: somebody who stays in the shape is sent more than ten metres away from where he was sent before */
class Fro {
  back = 0; jumps = 0; private ran = new Map<Pl, { x: number; z: number; t: number }>(); private was = new Map<Pl, Slot | null>();
  look(s: Sim, men: Pl[]) {
    for (const p of men) {
      const v = Math.hypot(p.vx, p.vz), l = this.ran.get(p), a = this.was.get(p), b = s.slot[p.id]; if (a && b && a !== b && !a.run && !b.run && dist(a, b) > 10) this.jumps++; this.was.set(p, b); if (v <= 3) continue;
      const x = p.vx / v, z = p.vz / v, same = l && s.now - l.t < 1.5 ? l.x * x + l.z * z : 1; if (same < -0.5) { this.back++; this.ran.delete(p); } else if (same > 0.5) this.ran.set(p, { x, z, t: s.now });
    }
  }
  clear() { this.ran.clear(); this.was.clear(); }
}
/** The man on the ball goes the same way whatever his club is, and nobody tackles him: this is about the others. `sway` = metres he goes to either side on his way */
function watch(P: Picture, o: Setting, from: number, to: number, sway = 0) {
  const { s, me } = stage(P, o), I = newInput(), looks: Look[] = [], fro = new Fro(), z0 = me.z; let { x, z } = me, i = 1;
  for (; i <= to * 60; i++) {
    for (const f of s.mates(0)) f.cool = 9; Object.assign(me, { think: 9, trickCd: 9, juke: 0 }); s.step(DT, I); s.events.length = 0; if (s.phase !== 'play' || s.ball.owner !== me) break;
    const was = z; x += P.pace * o.end * DT; z = z0 + sway * o.wing * Math.sin((i * DT * Math.PI) / 5); Object.assign(me, { x, z, vx: P.pace * o.end, vz: (z - was) / DT }); Object.assign(s.ball, { x: x + 0.5 * o.end, z }); fro.look(s, s.mates(1).filter((q) => q.idx && q !== me)); if (i >= from * 60 && i % 6 === 0) looks.push(look(s, me));
  }
  return { looks, fro, time: i * DT };
}

// ------------------------------------------------------------------ whole matches
type Sums = Record<string, [number, number]>;
/** At this very moment of a match: how many men the club sends to another place, two metres off or more, than an ordinary side would send them to. Asked of a copy, the match knows nothing of it */
function bent(s: Sim, club: number): number {
  const men = s.ps.map((p) => ({ p, think: p.think, runT: p.runT })), sent = (style: Style) => {
    const slot = s.slot.map((m) => m && { ...m, run: m.run && { ...m.run } }), there = Object.create(s, { slot: { value: slot }, tilt: { value: [...s.tilt] }, cfg: { value: { ...s.cfg, style } } }) as Sim;
    assign(there, 1); for (const { p, think, runT } of men) Object.assign(p, { think, runT }); return slot;
  }, a = sent(STYLES[SIMSEK]), b = sent(STYLES[club]); return a.filter((m, i) => m && b[i] && dist(m, b[i]!) > 2).length;
}
/** computer against computer, or a scripted person against it. The second side is the club */
function match(club: number, person: boolean, seed: number, sums: Sums, level = ORTA): string {
  const s = new Sim({ half: HALF, difficulty: level, seed, human: person, draw: true, style: STYLES[club] }, [0.8, 0.8]), I = newInput(), G = { S: s, ctl: {} as { bot?: (I: unknown) => void } }, luck = new Rng(seed), add = (k: string, v: number | boolean, n = 1) => { const o = (sums[k] ??= [0, 0]); o[0] += +v; o[1] += n; };
  Math.random = () => luck.next(); Object.assign(globalThis, { window: globalThis, __game: G }); if (person) (0, eval)(BOT); s.setPhase('kickoff');
  const fro = new Fro();
  for (let n = 0; n < 40000 && s.phase !== 'full'; n++) {
    if (person) G.ctl.bot!(I); s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false;
    for (const e of s.events.splice(0)) { if (e.e === 'goal') add(e.team ? 'gol' : 'yenen gol', 1, 0); if (e.e === 'offside') add('ofsayt', e.team === 1, 0); if (e.e === 'kick' && s.ball.shot?.by === e.p) add(e.p.team ? 'şut' : 'yenen şut', 1, 0); }
    if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    const o = s.ball.owner, d = s.dir[1], since = s.now - s.wonAt; if (s.phase !== 'play' || s.had !== 1 || (o && o.team !== 1)) { fro.clear(); continue; } add('dakika', DT / 60, 0); const men = s.mates(1).filter((p) => p.idx && p !== o); fro.look(s, men);
    if (!o?.idx || s.tick % 12) continue; const u = o.x * d, L = look(s, o), wide = Math.abs(o.z) > 14, line = s.rules.line(1); let pairs = 0; for (let i = 0; i < men.length; i++) for (let j = i + 1; j < men.length; j++) if (dist(men[i], men[j]) < 3.5) pairs++;
    add('üst üste çift', pairs); add('ofsaytta duran', men.filter((q) => q.x * d > line + 0.3).length); if (u > 5) add('arkada üçten az', men.filter((q) => q.x * d < u - 6).length < 3);
    const now = [false, wide, since < 5, since < 3 && u > 0, wide && u > 22][club], over = [true, false, since > 8.5, since > 5.5, u < 12][club]; if (now || over) add(now ? 'anında yeri değişen adam' : 'başka zaman yeri değişen adam', bent(s, club));
    if (since > 2.5 && since < 7 && u < 20) for (const k of [SEEN.deep, SEEN.across]) add(`kontrada: ${k}`, L[k]); if (since > 1 && since < 4 && u > -8) for (const k of [SEEN.near, SEEN.open]) add(`önde kazanınca: ${k}`, L[k]);
    if (wide && u > -10 && since > 2) for (const k of [SEEN.free, SEEN.second, SEEN.behind]) add(`kanatta: ${k}`, L[k]); if (wide && u > 22) for (const k of [SEEN.arc, SEEN.box]) add(`son bölgede: ${k}`, L[k]);
  }
  add('git gel', fro.back, 0); add('yer değiştirme', fro.jumps, 0); return s.ps.map((p) => p.x.toFixed(6)).join() + s.score;
}
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), T0 = Date.now();

// ------------------------------------------------------------------ 1. the places
console.log('1. Yerler');
{
  const grid: Picture[] = [-30, -20, -10, 0, 8, 16, 24, 32, 42].flatMap((u) => [2, 9, 13, 18, 24, 29].flatMap((z) => [true, false].map((fresh) => ({ u, z, pace: 3, fresh }))));
  const all = (o: Partial<Setting>) => grid.flatMap((P, i) => FORMS.map((form) => places(P, { club: SIMSEK, form, level: ORTA, end: 1, wing: 1, seed: 40 + i, ...o }))), text = (o: Partial<Setting>) => JSON.stringify(all(o));
  const others = [TORMENTA, RONIN, FALKEN, SIMBA], plain = (o: Partial<Setting>) => others.every((club) => text({ ...o, club }) === text({ ...o, club, legs: true }));
  check('KOLAY ve kolay kupa finali: hiçbir kulübün yeri değişmez', plain({ level: KOLAY }) && plain({ level: 0.55 }), `${grid.length * FORMS.length} an, 4 kulüp`);
  check('insanın takımı ve karşılıklı iki kişi: hiçbir yer değişmez', plain({ side: 0 }) && plain({ seats: [0, 1] }) && plain({ side: 0, level: ZOR }));
  const at = (q: ReturnType<typeof places>, rest: boolean) => q.men.flatMap((m) => (m && !m.run && (m.k === 'rest') === rest ? [`${(m.x * q.d).toFixed(6)} ${(m.z * q.d).toFixed(6)}`] : [])).sort().join('|');
  const bend = (club: number, o: Partial<Setting> = {}) => { const a = all({ ...o, club }), b = all({ ...o, club, legs: true }); let moved = 0, most = 0, n = 0; a.forEach((q, i) => q.men.forEach((m, j) => { const w = b[i].men[j]; if (!m || !w || m.k !== w.k) return; const l = dist(m, w); n++; moved += l; most = Math.max(most, l); })); return { mean: moved / n, most }; };
  for (const level of [ORTA, ZOR]) {
    const pairs = others.map((club) => [all({ level, club, legs: true }), all({ level, club })]), idle = (a: ReturnType<typeof places>[]) => a.reduce((n, q) => n + q.men.filter((m, i) => i && !m).length - 1 /* the man on the ball */, 0) / a.length, name = level === ORTA ? 'ORTA' : 'ZOR';
    check(`${name}: evde kalanların yeri aynı`, pairs.every(([a, b]) => b.every((q, i) => at(q, true) === at(a[i], true)))); check(`${name}: işsiz kalan adam çoğalmaz`, pairs.every(([a, b]) => idle(b) <= idle(a) + 0.1), pairs.map(([a, b]) => `${idle(a).toFixed(2)} → ${idle(b).toFixed(2)}`).join(', '));
  }
  const beyond = (o: Partial<Setting>) => mean(all(o).map((q) => q.men.filter((m) => m && m.k !== 'box' && !m.run && m.x * q.d > q.line).length)), over = others.map((club) => [beyond({ club, legs: true }), beyond({ club })]); check('son çizginin arkasına düşen yerler çoğalmaz', over.every(([a, b]) => b <= a + 0.02), `an başına ${over.map((x) => x.map((v) => v.toFixed(2)).join(' → ')).join(', ')}`);
  const tight = (o: Partial<Setting>) => mean(all(o).map((q) => q.men.reduce((n, a, i) => n + q.men.filter((b, j) => j > i && a && b && dist(a, b) < 5).length, 0))), pairs = others.map((club) => [tight({ club, legs: true }), tight({ club })]); check('birbirine 5 metreden yakın yerler çoğalmaz', pairs.every(([a, b]) => b <= a + 0.1), `an başına çift ${pairs.map((x) => x.map((v) => v.toFixed(2)).join(' → ')).join(', ')}`);
  const turn = others.every((club) => [1, -1].every((wing) => { const a = all({ club, wing, end: 1 }), b = all({ club, wing: -wing, end: -1 }); return a.every((q, i) => at(q, false) === at(b[i], false) && at(q, true) === at(b[i], true)); })); check('iki kale için aynı', turn);
  const level = others.map((club) => bend(club, { lead: 0 })), up = others.map((club) => bend(club, { lead: 1 })), down = others.map((club) => bend(club, { lead: -1 })), show = (a: { mean: number }[]) => a.map((x) => x.mean.toFixed(2)).join(' '); check('88. dakikada öndeyken daha az, gerideyken aynı', others.every((_, i) => level[i].mean > 0.05 && up[i].mean < 0.8 * level[i].mean && Math.abs(down[i].mean - level[i].mean) < 1e-9), `ortalama metre: berabere ${show(level)}, önde ${show(up)}, geride ${show(down)}`);
}

// ------------------------------------------------------------------ 2. the pictures
console.log('\n2. Aynı oyuncular, aynı yerler, aynı top: ŞİMŞEK → kulüp');
/** what has to become more, and by how much at least on ORTA and on ZOR. There the men have runs of their own as well (runs.ts, weave.ts), a side without a style stretches the pitch and finds the edge of the area more often, and less of the difference is left */
type Aim = [keyof typeof SEEN, number, number];
const VIEW: { name: string; club: number; P: Picture; from: number; to: number; aims: Aim[]; keep: (keyof typeof SEEN)[] }[] = [
  { name: 'topu kendi yarısında yeni kazandı', club: RONIN, P: { u: -14, z: 4, pace: 3.5, fresh: true }, from: 2.5, to: 4.5, aims: [['deep', 1, 0.7], ['across', 3, 1]], keep: ['near', 'open'] },
  { name: 'kanat oyuncusu topla kanatta', club: TORMENTA, P: { u: 6, z: 22, pace: 1.5, fresh: false }, from: 2.5, to: 4, aims: [['free', 1.5, 1.5], ['behind', 0.4, 0.4]], keep: ['second'] },
  { name: 'topu önde yeni kazandı', club: FALKEN, P: { u: 10, z: 4, pace: 2, fresh: true }, from: 1.5, to: 3, aims: [['near', 0.5, 0.5]], keep: ['open'] },
  { name: 'top son bölgede kanatta', club: SIMBA, P: { u: 31, z: 21, pace: 1, fresh: false }, from: 2.5, to: 4, aims: [['arc', 0.6, 0.2], ['drop', 0.4, 0.4]], keep: ['box'] },
];
for (const { name, club, P, from, to, aims, keep } of VIEW) for (const [label, level] of [['ORTA', ORTA], ['ZOR', ZOR]] as const) {
  const runs = (legs: boolean) => FORMS.flatMap((form) => ENDS.flatMap(([end, wing]) => Array.from({ length: 6 }, (_, i) => ({ form, end, looks: watch({ ...P, z: P.z + (i % 3) - 1 }, { club, legs, form, level, end, wing, seed: 70 + i * 17 }, from, to).looks })))), plain = runs(true), own = runs(false);
  const pick = (f: (r: (typeof own)[number]) => boolean) => [plain, own].map((R) => R.filter(f).flatMap((r) => r.looks)), val = (a: Look[], k: keyof typeof SEEN) => mean(a.map((x) => x[SEEN[k]]));
  const [a, b] = pick(() => true), sides = [1, -1].map((end) => pick((r) => r.end === end)), forms = FORMS.map((form) => pick((r) => r.form === form)); console.log(`  ${label}, ${CLUBS[club]}, ${name}: ${keep.map((k) => `${SEEN[k]} ${val(a, k).toFixed(2)} → ${val(b, k).toFixed(2)}`).join(', ')}`);
  for (const [k, orta, zor] of aims) { const least = level === ORTA ? orta : zor; check(`${CLUBS[club]}: ${SEEN[k]}`, val(b, k) - val(a, k) >= least && sides.every(([x, y]) => val(y, k) - val(x, k) >= least / 2), `${val(a, k).toFixed(2)} → ${val(b, k).toFixed(2)}, en az +${least}; iki kale ${sides.map(([x, y]) => (val(y, k) - val(x, k)).toFixed(2)).join(' ')}; ${FORMS.map((f, i) => `${f} ${forms[i].map((x) => val(x, k).toFixed(1)).join(' → ')}`).join(', ')}`); }
}
// from the moment they have won it through midfield into their half, from one side to the other and back: every one of these places comes and goes on the way
for (const [label, level] of [['ORTA', ORTA], ['ZOR', ZOR]] as const) {
  const long = (club: number, legs: boolean) => { let back = 0, jumps = 0, time = 0; for (const form of FORMS) for (const [end, wing] of ENDS) for (let i = 0; i < 2; i++) { const w = watch({ u: -16, z: 2, pace: 4, fresh: true }, { club, legs, form, level, end, wing, seed: 900 + i * 13 }, 99, 11, 19); back += w.fro.back; jumps += w.fro.jumps; time += w.time / 60; } return [back / time, jumps / time]; };
  for (const club of [TORMENTA, RONIN, FALKEN, SIMBA]) { const a = long(club, true), b = long(club, false); check(`${label}, ${CLUBS[club]}: kimse boşuna gidip gelmez, yerler zıplamaz`, b[0] <= a[0] * 1.15 + 1 && b[1] <= a[1] * 1.15 + 1, `takımda dakikada git gel ${a[0].toFixed(1)} → ${b[0].toFixed(1)}, zıplayan yer ${a[1].toFixed(1)} → ${b[1].toFixed(1)}`); }
}

// ------------------------------------------------------------------ 3. the matches
{
  // So few matches are mostly luck, no two of them have the same moments: the table is there to be read. What is checked is asked of one and the same moment, once for the club and once for an ordinary side, and the limits for order are those of tools/weave.ts
  const TIMES = ['git gel', 'yer değiştirme'], TOTAL = ['dakika', 'gol', 'yenen gol', 'şut', 'yenen şut', 'ofsayt'], games = 2 * GAMES, all = CLUBS.map((_, club) => { const sums: Sums = {}; for (const person of [true, false]) for (let g = 0; g < GAMES; g++) match(club, person, 300 + g * 7, sums); return sums; });
  const val = (S: Sums, k: string) => { const v = S[k]; return !v ? 0 : TIMES.includes(k) ? v[0] / S.dakika[0] : TOTAL.includes(k) ? v[0] / games : v[0] / v[1]; }, row = (k: string) => all.map((S) => val(S, k)), clubs = (k: string) => row(k).slice(1), show = (k: string) => row(k).map((x) => x.toFixed(2)).join(' / ');
  console.log(`\n3. Maçlar: kulüp başına ORTA'da betikle oynayan birine karşı ${GAMES}, bilgisayar bilgisayara karşı ${GAMES}\n${''.padEnd(66)}${CLUBS.map((c) => c.padStart(9)).join('')}`);
  for (const k of [...new Set(all.flatMap((S) => Object.keys(S)))].sort((a, b) => a.localeCompare(b, 'tr'))) console.log('  ' + (k + (TIMES.includes(k) ? ', topla dakikada' : TOTAL.includes(k) ? ', maçta' : '')).padEnd(64) + row(k).map((x) => x.toFixed(2).padStart(9)).join(''));
  check('maçta da: her kulüp kendi anında en az bir adamı başka yere yollar', Math.min(...clubs('anında yeri değişen adam')) >= 1, show('anında yeri değişen adam')); check('o an geçince ŞİMŞEK gibi durur', Math.max(...row('başka zaman yeri değişen adam')) === 0, show('başka zaman yeri değişen adam'));
  const easy: Sums = {}; match(FALKEN, true, 300, easy, KOLAY); match(TORMENTA, true, 300, easy, KOLAY); check('KOLAY maçta hiçbir an', easy['anında yeri değişen adam'][1] > 0 && !easy['anında yeri değişen adam'][0], `${easy['anında yeri değişen adam'][1]} an`);
  for (const k of TIMES) check(`${k}: kulüplerde ŞİMŞEK'ten belirgin çok değil`, mean(clubs(k)) <= row(k)[SIMSEK] * 1.35, show(k));
  for (const [k, most] of [['ofsaytta duran', 0.12], ['üst üste çift', 0.45], ['arkada üçten az', 0.25]] as const) check(`${k}, en çok ${most}`, Math.max(...clubs(k)) <= most, show(k));
}
check('aynı tohum aynı maç', match(RONIN, true, 9, {}) === match(RONIN, true, 9, {}));
console.log(`\n${broken ? `${broken} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = broken ? 1 : 0;
