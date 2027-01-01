// node tools/releasein.ts - taç atışı elden çizginin gerisinde çıkar: sahaya girene kadar aut sayılmaz, girmeyen yine sayılır. ÖNCE = aynı sim.ts, yalnız bu kural eski haliyle. Aynı tohumla hep aynı sonuç
// 1. bildirilen an: iki kişilik oyun, x -4, S 110 ms, P2 (0, 27) çevresinde boşta; gerçek tuşla
// 2. iki çizgi, iki takım, her uzaklık ve koşu: sahadaki adama atılan her taç içeri girer
// 3. gerçekten hatalı atışlar: dışarıda yere düşen, dışarı giden, dışarıda dokunulan, girip yeniden çıkan
// 4. eşlenik maçlar: eski kuralın elden çıkar çıkmaz kestiği bir taç olmadıkça bit bit aynı
import { registerHooks } from 'node:module';
import { hypot } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const T0 = Date.now(), DT = 1 / 60, OUT = F.HZ + F.BALL, IDLE = newInput(); let bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); };
const NOW = 'if (wide && !this.thrown) {', WAS = 'if (wide) {';
registerHooks({ load: (url, c, next) => { const r = next(url, c); if (!url.endsWith('/sim.ts?before')) return r; const source = String(r.source); if (source.split(NOW).length !== 2) throw Error('sim.ts: kural bulunamadı: ' + NOW); return { ...r, source: source.replace(NOW, WAS) }; } });
const Before = ((await import('../src/game/sim.ts?before' as string)) as { Sim: typeof Sim }).Sim;

// ------------------------------------------------------------------ one throw-in
interface Spot { x: number; z: number; vx: number; vz: number }
interface Shot { /** the ball in every step from the release on, until it is dead or somebody has it */ way: { x: number; y: number; z: number; vz: number; phase: string }[]; /** steps from the release to the first one in which it is in, and to the whistle, -1 = never */ inAt: number; deadAt: number; /** who gets the next throw-in */ next: number; bounced: boolean }
/** everybody else a long way off; `q` is held where the case wants him until the ball has gone */
function stage(Game: typeof Sim, o: { team: 0 | 1; x: number; side: number; human?: boolean; seed?: number }) {
  const S = new Game({ half: 600, difficulty: 0.76, seed: o.seed ?? 11, human: !!o.human, seats: o.human ? [0, 0] : undefined }, [0.8, 0.8]); S.setPhase('play'); S.dead('throwin', o.team, o.x, o.side * F.HZ);
  for (let i = 0; i < 400 && S.phase !== 'setpiece'; i++) S.step(DT, o.human ? [IDLE, IDLE] : IDLE); if (S.phase !== 'setpiece') throw Error('taç kurulmadı'); S.events.length = 0; return { S, t: S.set!.taker };
}
const clear = (S: Sim, t: Pl, q: Pl, at: Spot) => { for (const p of S.ps) if (p !== t && p !== q && p.idx) { p.x = (t.x > 0 ? -1 : 1) * (30 + p.idx); p.z = -Math.sign(t.z) * (10 + p.team * 8); p.vx = p.vz = 0; } Object.assign(q, at); };
/** `meddle` = what happens to the ball in the step after the release */
function follow(S: Sim, t: Pl, q: Pl, at: Spot, press: (i: number) => Parameters<Sim['step']>[1], meddle?: (S: Sim) => void): Shot {
  const r: Shot = { way: [], inAt: -1, deadAt: -1, next: -1, bounced: false }; let n = -1;
  for (let i = 0; i < 260; i++) {
    if (n < 0) clear(S, t, q, at); else if (n === 0) meddle?.(S); S.step(DT, press(i)); const b = S.ball; if (n < 0 && S.events.some((e) => e.e === 'kick' && e.kind === 'throwin')) n = 0; else if (n >= 0) n++;
    if (n >= 0) { r.way.push({ x: b.x, y: b.y, z: b.z, vz: b.vz, phase: S.phase }); if (r.inAt < 0 && Math.abs(b.z) <= OUT) r.inAt = n; if (r.inAt < 0 && S.events.some((e) => e.e === 'bounce')) r.bounced = true; if (S.phase === 'dead') { r.deadAt = n; r.next = S.set!.kind === 'throwin' ? S.set!.team : -1; break; } if (b.owner) break; } S.events.length = 0;
  } return r;
}
const cast = (Game: typeof Sim, o: { team: 0 | 1; x: number; side: number }, at: (t: Pl) => Spot, meddle?: (S: Sim, q: Pl) => void) => { const { S, t } = stage(Game, o), q = S.mates(o.team).find((p) => p !== t && p.idx === (t.idx === 9 ? 8 : 9))!, p = at(t); clear(S, t, q, p); S.throwIn(t, 0, 0, q); return follow(S, t, q, p, () => IDLE, meddle && ((S) => meddle(S, q))); };
const zs = (r: Shot, n = 3) => r.way.slice(0, n).map((p) => Math.abs(p.z).toFixed(3)).join(' > ');

// ------------------------------------------------------------------ 1.
console.log('1. Bildirilen an: iki kişilik oyun, S 110 ms');
{
  const real = (Game: typeof Sim, at: Spot) => { const { S, t } = stage(Game, { team: 0, x: -4, side: 1, human: true, seed: 6888 }), [a, c] = S.people.all; if (a.man !== t && c.man !== t) throw Error('atan adam kimsede değil'); const mine = a.man === t ? a : c, q = (mine === a ? c : a).man, I = [newInput(), newInput()], B = I[mine.seat].pass, hold = 7;
    return follow(S, t, q, at, (i) => { B.pressed = i === 0; B.down = i < hold; B.released = i === hold; B.t = i < hold ? i * DT : B.t; return I; }); };
  const CASES: [string, Spot][] = [['duruyor', { x: 0, z: 27, vx: 0, vz: 0 }], ['atana koşuyor, 3 m/s', { x: 0, z: 27, vx: -1.5, vz: 3 }], ['atana koşuyor, 6 m/s', { x: 0, z: 27, vx: -2, vz: 6 }], ['iki adım yakında, koşuyor', { x: 0, z: 28.5, vx: -2, vz: 4 }]]; let caught = 0;
  for (const [name, at] of CASES) { const was = real(Before, at), now = real(Sim, at); if (was.deadAt === 1 && was.inAt < 0) caught++; ok(`P2 ${name}`, now.way.length > 0 && now.inAt > 0 && now.deadAt < 0, `|z| ${zs(now)}, ${now.inAt}. adımda içeride; önce ${was.deadAt < 0 ? 'oynanıyordu' : `${was.deadAt}. adımda aut`}`); }
  ok('eski kural bu anda yakalanır', caught > 0, `${caught} / ${CASES.length} atış elden çıktıktan bir adım sonra kesiliyordu`);
}

// ------------------------------------------------------------------ 2.
console.log('\n2. Sahadaki adama atılan her taç');
{
  let n = 0, cut = 0, never = 0, dead = 0, late = 0, differ = 0, mirror = 0, first = '';
  for (const team of [0, 1] as const) for (const x of [-38, -4, 25]) for (const dx of [-14, -6, -2, 0, 4, 9]) for (const deep of [0.6, 1.5, 3, 5, 9, 16]) for (const run of [-4, 0, 3, 6]) {
    if (hypot(dx, deep) < 2.5 || deep - run * 0.5 < 0.2) continue;      // he is on the pitch, and still will be when it gets to him
    const [a, b] = [1, -1].map((side) => { const at = () => ({ x: x + dx, z: side * (F.HZ - deep), vx: 0, vz: side * run }), o = { team, x, side }; return [cast(Before, o, at), cast(Sim, o, at)]; });
    for (const [was, now] of [a, b]) { n++; const early = was.deadAt === 1 && was.inAt < 0; if (early) cut++; if (now.inAt < 0) never++; if (now.deadAt >= 0 && now.inAt < 0) { dead++; first ||= `takım ${team} x ${x} dx ${dx} derin ${deep} koşu ${run}: ${zs(now, 6)}`; } late = Math.max(late, now.inAt); if (!early && JSON.stringify(was) !== JSON.stringify(now)) differ++; }
    if (a[1].inAt !== b[1].inAt) mirror++;
  }
  ok('eski kural bu ölçüde yakalanır', cut > 0, `${cut} / ${n} atış sahaya giremeden kesiliyordu`); ok('hepsi sahaya girer, girmeden aut olmaz', !never && !dead, `en geç ${late}. adımda ${first}`); ok('eskiden de geçerli olanların yolu bit bit aynı', !differ, `${n - cut} atış`); ok('iki çizgide aynı adımda girer', !mirror);
}

// ------------------------------------------------------------------ 3.
console.log('\n3. Gerçekten hatalı atışlar');
{
  const each = (f: (team: 0 | 1, side: number) => [boolean, string]) => { const r = ([0, 1] as const).flatMap((team) => [1, -1].map((side) => f(team, side))); return [r.every((x) => x[0]), r[0][1]] as const; }, foe = (t: number) => 1 - t;
  ok('çizgi boyunca, dışarıda yere düşen: karşı tarafın', ...each((team, side) => { const r = cast(Sim, { team, x: -4, side }, () => ({ x: 6, z: side * (F.HZ + 0.25), vx: 0, vz: 0 }), (S) => { S.ball.vz = -side * 0.02; S.ball.vx = 7; }); return [r.inAt < 0 && r.deadAt > 1 && r.next === foe(team) && r.bounced, `${r.deadAt}. adımda, ilk sekişte`]; }));
  ok('dışarı giden: hemen, karşı tarafın', ...each((team, side) => { const r = cast(Sim, { team, x: -4, side }, () => ({ x: 6, z: side * (F.HZ + 2), vx: 0, vz: 0 })); return [r.inAt < 0 && r.deadAt === 1 && r.next === foe(team), `${r.deadAt}. adımda`]; }));
  ok('girmeden rakibe değen: hemen, atan tarafın', ...each((team, side) => { const r = cast(Sim, { team, x: -4, side }, () => ({ x: 0, z: side * 27, vx: 0, vz: 0 }), (S) => { const p = S.mates(1 - team)[5]; S.ball.vz = -side * 0.5; S.rules.brush(p); S.ball.last = p; S.ball.lastTeam = p.team; }); return [r.inAt < 0 && r.deadAt === 1 && r.next === team, `${r.deadAt}. adımda`]; }));
  ok('girip aynı çizgiden çıkan: çıktığı adımda, karşı tarafın', ...each((team, side) => { const { S, t } = stage(Sim, { team, x: -4, side }), q = S.mates(team).find((p) => p !== t && p.idx === (t.idx === 9 ? 8 : 9))!, at = { x: 6, z: side * 22, vx: 0, vz: 0 }; clear(S, t, q, at); S.throwIn(t, 0, 0, q); let been = false, z = 0;
    for (let i = 0; i < 200; i++) { if (!been) clear(S, t, q, at); S.step(DT, IDLE); S.events.length = 0; if (S.phase === 'play' && !been && Math.abs(S.ball.z) < F.HZ - 0.5) { been = true; S.ball.vz = side * 6; } if (S.phase === 'dead') { z = Math.abs(S.ball.z); break; } } return [been && z > OUT && z < OUT + 0.11 && S.set?.kind === 'throwin' && S.set.team === foe(team), `|z| ${z.toFixed(3)}`]; }));
  ok('ayakla dışarı atılan top eskisi gibi hemen aut', ...each((team, side) => { const S = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8]); S.setPhase('play'); const by = S.mates(team)[7]; for (const p of S.ps) if (p.idx) { p.x = 30; p.z = -side * 10; } Object.assign(S.ball, { x: 0, y: 1, z: side * (OUT - 0.02), vx: 0, vy: 0, vz: side * 5, owner: null, last: by, lastTeam: team, target: null }); S.step(DT, IDLE); return [(S.phase as string) === 'dead' && S.set?.team === foe(team), '1. adımda']; }));
}

// ------------------------------------------------------------------ 4.
console.log('\n4. Eşlenik maçlar');
{
  const N = 24; let same = 0, cut = 0, wrong = '', stray = 0, throws = 0;
  for (let m = 0; m < N; m++) {
    const [A, B] = [Before, Sim].map((G) => { const S = new G({ half: 80, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 6888 + m * 7, human: false, style: STYLES[m % STYLES.length] }, [0.84, 0.78]); S.setPhase('kickoff'); return S; }); let split = false, since = 99;
    const end = (S: Sim) => { if (S.phase === 'goal' && S.phaseT > 3) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf(); }, print = (S: Sim) => [S.phase, S.rng.s, S.ball.x, S.ball.y, S.ball.z, ...S.ps.flatMap((p) => [p.x, p.z])].join();
    for (let i = 0; i < 60 * 400 && B.phase !== 'full'; i++) {
      B.step(DT, IDLE); since++; const kick = B.events.some((e) => e.e === 'kick' && e.kind === 'throwin'); if (kick) { since = 0; throws++; } const b = B.ball; if (since < 60 && B.phase === 'dead' && since === 1 && b.vz * b.z < 0) stray++; B.events.length = 0;
      if (!split) { A.step(DT, IDLE); A.events.length = 0; if (print(A) !== print(B)) { split = true; cut++; if (since !== 1 || A.phase !== 'dead' || B.phase !== 'play' || Math.abs(b.z) <= OUT) wrong ||= `maç ${m} adım ${i}: ${A.phase} / ${B.phase}, atıştan ${since} adım sonra`; } else end(A); } end(B);
    } if (!split) same++;
  }
  ok('yalnız eski kuralın kestiği taçta ayrılır', !wrong, `${same} / ${N} maç bit bit aynı, ${cut} maç böyle bir taçta ayrılıyor ${wrong}`); ok('elden çıkar çıkmaz kesilen taç kalmadı', !stray, `${throws} taç`);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
