// node tools/breakaway.ts [matches] - "one on one" is said when it is true: the way to the goal is open and nobody has a foot or a shoulder in it. And then it comes as fast as it always did
// 1. moments put up by hand: towards both goals, for both teams, on both wings, at six frame rates
// 2. the ball changes hands: whoever wins it begins at nothing
// 3. whole matches, against the rule as it was before, which only looked ahead of him: what becomes of the man in the second after the word
import { readFileSync } from 'node:fs';
import { damp, smooth } from '../src/core/math.ts';
import { Breakaway } from '../src/game/breakaway.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const T0 = Date.now(), hyp = Math.hypot, DT = 1 / 60, GAMES = +(process.argv[2] ?? 150), ms = (t: number) => (t === Infinity ? 'yok' : `${Math.round(t * 1000)} ms`), pct = (n: number, of: number) => `${n}/${of} (%${Math.round((100 * n) / (of || 1))})`;
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); };

/** the rule as it was: only the lane in front of him counts, and what has built up belongs to nobody */
class Before {
  level = 0; private rest = 0;
  step(S: Sim, dt: number): boolean {
    const o = S.ball.owner; let c = 0; if (o && o.idx && S.phase === 'play') { const dx = S.goalX(o.team) - o.x, dz = -o.z * 0.6, l = hyp(dx, dz); if (l < 27 && l > 4 && Math.abs(o.z) < 16 && Math.abs(dx) > Math.abs(o.z) * 0.5) { c = smooth(27, 21, l) * smooth(16, 11, Math.abs(o.z)); for (const q of S.ps) if (q.team !== o.team && q.idx && !q.off && q.state !== 'down') { const a = ((q.x - o.x) * dx + (q.z - o.z) * dz) / l, s = Math.abs((q.x - o.x) * dz - (q.z - o.z) * dx) / l; if (a > 0.6 && a < l && s < 2.6 + a * 0.12) { c = 0; break; } } } }
    this.level = damp(this.level, c, c > this.level ? 4.5 : 3, dt); this.rest = Math.max(0, this.rest - dt); if (!o || c <= 0.6 || this.level <= 0.55 || this.rest) return false; this.rest = 12; return true;
  }
}

// ---------------------------------------------------------------- 1. put up by hand
/** a rival: metres ahead of the man with the ball (- = behind him) and to his side, his speed ahead and sideways, and what he is doing */
interface Foe { a: number; s: number; v?: number; w?: number; is?: Partial<Pl> }
/** the lengths of the pictures: steady ones, and one that stutters */
const RATES: Record<string, (i: number) => number> = { 30: () => 1 / 30, 45: () => 1 / 45, 60: () => 1 / 60, 75: () => 1 / 75, 144: () => 1 / 144, dalgalı: (i) => [1 / 144, 1 / 60, 1 / 25, 1 / 90, 1 / 40][i % 5] };
/** everybody runs on as he does. The pictures come between the steps of the match, as in the game */
class Pitch {
  S: Sim; d: number; w: number; team: Side; t = 0; private acc = 0; private men = 9; private foes = 1;
  constructor(team: Side, d: number, w: number) {
    const S = (this.S = new Sim({ half: 145, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8])); this.team = team; this.d = d; this.w = w; S.dir = team ? [-d, d] as [number, number] : [d, -d]; S.phase = 'play'; S.set = null; S.ball.owner = null;
    for (const p of S.ps) { S.resetPl(p); p.z = 25 * w; p.x = p.idx ? -30 * d : S.dir[p.team] * -(F.HX - 3); if (!p.idx) p.z = 0; }
  }
  /** one of ours, m from the goal line, z to the side */
  man(m: number, z = 0, v = 7.5) { const p = this.S.ps[this.team * 11 + this.men++]; Object.assign(p, { x: (F.HX - m) * this.d, z: z * this.w, vx: v * this.d, vz: 0 }); return p; }
  foe(o: Pl, f: Foe) { const p = this.S.ps[(1 - this.team) * 11 + this.foes++]; Object.assign(p, { x: o.x + f.a * this.d, z: o.z + f.s * this.w, vx: (f.v ?? 7.5) * this.d, vz: (f.w ?? 0) * this.w }, f.is); return p; }
  give(p: Pl | null) { this.S.ball.owner = p; if (p) { p.ownT = 0; this.S.ball.lastTeam = p.team; } }
  run(dt: number, each?: (t: number) => void) { this.acc += dt; for (; this.acc >= DT - 1e-9; this.acc -= DT) { this.t += DT; const o = this.S.ball.owner; if (o) o.ownT += DT; for (const p of this.S.ps) { p.x += p.vx * DT; p.z += p.vz * DT; p.t += DT; } each?.(this.t); } }
}
const EVERY: { name: string; team: Side; d: number; w: number; rate: (i: number) => number }[] = []; for (const team of [0, 1] as const) for (const d of [1, -1]) for (const w of [1, -1]) for (const [k, rate] of Object.entries(RATES)) EVERY.push({ name: `takım ${team}, ${d > 0 ? 'sağ' : 'sol'} kale, ${w > 0 ? '+z' : '-z'}, ${k} fps`, team, d, w, rate });
interface Moment { name: string; m: number; z?: number; v?: number; foes: Foe[]; /** seconds of the clock */ len?: number; /** a word, and it is no later than before; without it nothing at all, and no frame that tightens */ word: boolean }
const down = (left: number): Partial<Pl> => ({ state: 'down', t: 0.5, lock: 0.5 + left }), far: Foe[] = [{ a: -9, s: 2 }, { a: -7, s: -4 }];
const MOMENTS: Moment[] = [
  ...[12, 15, 18, 22].map((m) => ({ name: `kaleciyle baş başa, ${m} m`, m, foes: far, word: true })),
  { name: 'boş koşu, kimse yok, 15 m', m: 15, z: 5, foes: [], word: true },
  { name: 'kovalayan 3,2 m geride, aynı hızda', m: 18, foes: [{ a: -3.2, s: 0.4 }], word: true },
  { name: 'savunmacı 7 m yanda, hizada', m: 18, foes: [{ a: 0, s: 7 }], word: true },
  { name: 'yanından geçilen savunmacı duruyor, 2 m geride kaldı', m: 18, foes: [{ a: -2, s: 0.8, v: 0 }], word: true },
  { name: 'dibinde yerde yatan, kalkmasına 1,2 s var', m: 18, foes: [{ a: 0.9, s: 0.6, v: 0, is: down(1.2) }], word: true },
  { name: 'bacağını tutup yerde kalan', m: 18, foes: [{ a: 1, s: -0.6, v: 0, is: { ...down(0.1), hurt: 2 } }], word: true },
  { name: 'QA kaydı: iki omzunda ve hemen arkasında üç rakip', m: 17, z: 3, foes: [{ a: -0.1, s: 0.95 }, { a: -0.3, s: -1 }, { a: -1.4, s: 0.2 }], word: false },
  { name: 'omuz omuza tek rakip', m: 15, foes: [{ a: 0, s: 0.9 }], word: false },
  { name: 'arka omzunda', m: 15, foes: [{ a: -1.1, s: 0.7 }], word: false },
  { name: 'tam arkasında, 1,5 m', m: 15, foes: [{ a: -1.5, s: 0 }], word: false },
  { name: 'arkadan hızla yetişen, 2,5 m', m: 15, len: 0.6, foes: [{ a: -2.5, s: 0.3, v: 11 }], word: false },
  { name: 'yandan kayarak gelen, 3,4 m', m: 15, len: 0.35, foes: [{ a: 0, s: 3.4, w: -9.2, is: { state: 'slide' } }], word: false },
  { name: 'sendeleyen, 0,1 s sonra ayakta', m: 15, foes: [{ a: -0.8, s: 0.6, is: down(0.1) }], word: false },
  { name: 'önünde savunmacı var', m: 18, foes: [{ a: 5, s: 1 }], word: false },
  { name: 'boş koşu ama kale 36 m uzakta', m: 36, len: 0.8, foes: [], word: false },
];
/** seconds until each of the two rules says it, and how tight the frame gets with the new one */
const play = (m: Moment, e: (typeof EVERY)[number]) => { const P = new Pitch(e.team, e.d, e.w), o = P.man(m.m, m.z, m.v), A = new Breakaway(), B = new Before(); let now = Infinity, was = Infinity, tight = 0; for (const f of m.foes) P.foe(o, f); P.give(o); let t = 0; for (let i = 0; t < (m.len ?? 1); i++) { const dt = e.rate(i); t += dt; P.run(dt); if (A.step(P.S, dt)) now = Math.min(now, t); if (B.step(P.S, dt)) was = Math.min(was, t); tight = Math.max(tight, A.level); } return { now, was, tight }; };
for (const m of MOMENTS) {
  const all = EVERY.map((e) => ({ e, ...play(m, e) })), first = Math.min(...all.map((r) => r.now)), last = Math.max(...all.map((r) => r.now));
  if (m.word) { const late = all.filter((r) => r.now > 0.3 || r.now > r.was + 1 / 24); check(`${m.name}: söz ve yakın plan, eskisi kadar hızlı`, !late.length && last - first <= 1 / 24, late.length ? `${late[0].e.name}: ${ms(late[0].now)}, önce ${ms(late[0].was)}` : `${ms(first)}..${ms(last)}, önce ${ms(Math.min(...all.map((r) => r.was)))}..${ms(Math.max(...all.map((r) => r.was)))}`); }
  else { const wrong = all.filter((r) => r.now < Infinity || r.tight > 0.3); check(`${m.name}: sessiz, kadraj yerinde`, !wrong.length, wrong.length ? `${wrong[0].e.name}: ${ms(wrong[0].now)}, kadraj ${wrong[0].tight.toFixed(2)}` : `kadraj en çok ${Math.max(...all.map((r) => r.tight)).toFixed(2)}, eski kural ${pct(all.filter((r) => r.was < Infinity).length, all.length)} kez söylerdi`); }
}

// ---------------------------------------------------------------- 2. the ball changes hands
/** Somebody just not free enough for a word has had it for a second, then `then` happens. Seconds from the last time the ball was won until the word */
const change = (e: (typeof EVERY)[number], rule: { step(S: Sim, dt: number): boolean }, then: (P: Pitch, a: Pl, b: Pl, t: number) => void) => {
  const P = new Pitch(e.team, e.d, e.w), a = P.man(23.6, 0, 0), b = P.man(17, 4, 0); P.give(a); let won = 0, t = 0, said = Infinity, early = false; const give = P.give.bind(P); P.give = (p) => { give(p); if (p) won = P.t; };
  for (let i = 0; t < 2.4; i++) { const dt = e.rate(i); t += dt; P.run(dt, (now) => then(P, a, b, now)); if (rule.step(P.S, dt)) { if (P.t < 1) early = true; said = Math.min(said, P.t - won); } } return early ? -1 : said;
};
const at = (t: number, x: number) => Math.abs(t - x) < DT / 2, CHANGES: [string, (P: Pitch, a: Pl, b: Pl, t: number) => void, boolean][] = [
  ['arkadaşına geçti', (P, _a, b, t) => { if (at(t, 1)) P.give(b); }, true],
  ['çarpıp sekti, 0,1 s sonra başkasında', (P, _a, b, t) => { if (at(t, 1)) P.give(null); if (at(t, 1.1)) P.give(b); }, true],
  ['kendinden sekti, aynı anda yine onda, artık daha yakın', (P, a, _b, t) => { if (at(t, 1)) { a.x += 5 * P.d; P.give(a); } }, true],
  ['kapışma: 0,1 saniyede bir el değiştiriyor', (P, a, b, t) => { if (at(t, 1)) a.x = b.x; if (t > 1 - DT / 2 && Math.round(t * 60) % 6 === 0) P.give(Math.round(t * 10) % 2 ? a : b); }, false],
];
for (const [name, then, word] of CHANGES) {
  const now = EVERY.map((e) => change(e, new Breakaway(), then)), was = EVERY.map((e) => change(e, new Before(), then)), lo = Math.min(...now), hi = Math.max(...now); check(`${name}: ${word ? 'söz yeni adamın kendi koşusundan sonra' : 'söz yok'}`, word ? lo >= 0.15 && hi <= 0.3 : lo === Infinity, `${ms(lo)}..${ms(hi)}, eski kural en erken ${ms(Math.min(...was))}`);
}
{
  const P = new Pitch(0, 1, 1), o = P.man(18), one = (A: Breakaway) => { for (let t = 0; t < 0.4; t += DT) if (A.step(P.S, DT)) return true; return false; }, A = new Breakaway(); P.give(o); o.ownT = 1; const first = one(A), again = one(A); check('aynı maçta 12 saniye içinde ikinci kez söylenmiyor', first && !again);
  const app = readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8'), deal = app.split('\n').find((l) => l.includes('private deal(')) ?? ''; check('her yeni maç kendi uyarısıyla başlıyor', deal.includes('this.breakaway = new Breakaway()') && one(new Breakaway()));
  const B = new Breakaway(); let said = false; for (let i = 0; i < 60; i++) said ||= B.step(P.S, 0) || B.step(P.S, DT, false); check('duraklatılmışken ve gol anlatılırken sessiz', !said && B.level === 0);
}

// ---------------------------------------------------------------- 3. whole matches
/** One word. near = the closest rival on his feet, soon = and in the 0.3 s after it, as they were really played, lost = a field player took it, blocked it or brought him down within a second, shot = he got his shot away */
interface Word { t: number; p: Pl; x: number; near: number; soon: number; lost: boolean; shot: boolean }
const nearest = (S: Sim, p: Pl) => { let d = Infinity; for (const q of S.ps) if (q.team !== p.team && q.idx && !q.off && q.state !== 'down') d = Math.min(d, hyp(q.x - p.x, q.z - p.z)); return d; };
{
  const now: Word[] = [], was: Word[] = [], keep: { gone: string[]; late: number[] } = { gone: [], late: [] };
  for (let g = 0; g < GAMES; g++) {
    const S = new Sim({ half: 110, difficulty: 0.76, seed: 88000 + g, human: false, style: STYLES[1 + (g % 4)], draw: true }, [0.8, 0.8]), A = new Breakaway(), B = new Before(), a: Word[] = [], b: Word[] = [], none = newInput(); S.setPhase('kickoff');
    for (let i = 0; i < 40000 && S.phase !== 'full'; i++) {
      S.step(DT, none); const o = S.ball.owner; for (const e of S.events.splice(0)) for (const w of [...a, ...b]) if (S.now - w.t < 1) { if ((e.e === 'steal' && e.p.team !== w.p.team && e.p.idx) || (e.e === 'block' && e.by === w.p && e.p.team !== w.p.team && e.p.idx) || (e.e === 'tackle' && e.on === w.p && e.p.idx) || (e.e === 'foul' && e.on === w.p && e.by.idx)) w.lost = true; if (e.e === 'kick' && e.p === w.p && (e.kind === 'shot' || e.kind === 'chip')) w.shot = true; } for (const w of [...a, ...b]) if (S.now - w.t < 0.3) w.soon = Math.min(w.soon, nearest(S, w.p));
      const word = (): Word => ({ t: S.now, p: o!, x: Math.sign(o!.x), near: nearest(S, o!), soon: nearest(S, o!), lost: false, shot: false }); if (A.step(S, DT)) a.push(word()); if (B.step(S, DT)) b.push(word());
      if (S.phase === 'goal' && S.phaseT > 6) S.afterGoal((1 - S.lastGoal) as Side); if (S.phase === 'half' && S.phaseT > 3) S.nextHalf();
    }
    now.push(...a); was.push(...b);
    // the real ones of before: nobody came within 3 m of him, then or right after. They have to be there still. Nearer than that somebody may be flying in
    for (const w of b) if (w.soon > 3) { const n = a.find((n) => n.p === w.p && Math.abs(n.t - w.t) < 1); if (n) keep.late.push(n.t - w.t); else if (!a.some((n) => w.t - n.t > 0 && w.t - n.t < 12)) keep.gone.push(`maç ${g}, ${w.t.toFixed(2)} s, ${w.p.id} numaralı: rakip ${w.near.toFixed(1)}, sonra ${w.soon.toFixed(1)} m`); }
  }
  const lost = (l: Word[]) => l.filter((w) => w.lost).length, close = (l: Word[]) => l.filter((w) => w.near < 1.6).length, soon = (l: Word[]) => l.filter((w) => w.soon < 1.6).length, tell = (l: Word[]) => `${l.length} söz (maç başına ${(l.length / GAMES).toFixed(1)}), dibinde rakip ${pct(close(l), l.length)}, bir saniyede savunmaya takılan ${pct(lost(l), l.length)}, şuta giden ${pct(l.filter((w) => w.shot).length, l.length)}`;
  console.log(`    önce : ${tell(was)}\n    şimdi: ${tell(now)}`);
  const late = keep.late.sort((x, y) => x - y), sides = [-1, 1].map((x) => now.filter((w) => w.x === x).length), teams = [0, 1].map((t) => now.filter((w) => w.p.team === t).length);
  check('maçlarda kimse dibindeyken söylenmiyor', !close(now) && now.length > GAMES / 4, `${close(now)} kez, önce ${close(was)}`);
  check('0,3 saniye sonra da dibinde kimse yok', soon(now) <= now.length * 0.05, `${pct(soon(now), now.length)}, önce ${pct(soon(was), was.length)}`);
  check('gerçekten kopanların hepsi duruyor, aynı hızda', late.length > 10 && !keep.gone.length && late[Math.floor(late.length * 0.95)] <= 0.05, `${late.length} var, ${keep.gone.length} eksik${keep.gone.map((x) => ` [${x}]`).join('')}, gecikme ortanca ${ms(late[late.length >> 1])}, %95 ${ms(late[Math.floor(late.length * 0.95)])}, en çok ${ms(late.at(-1)!)}`);
  check('iki kale ve iki takım', Math.min(...sides) > now.length * 0.3 && Math.min(...teams) > now.length * 0.2, `sol/sağ ${sides.join('/')}, takımlar ${teams.join('/')}`);
  { const S = new Sim({ half: 110, difficulty: 0.76, seed: 3, human: false }), A = new Breakaway(), o = S.ps[9]; Object.assign(o, { x: 32, z: 0 }); S.phase = 'play'; S.ball.owner = o; for (const p of S.ps) if (p.team && p.idx) p.x = 20; const t = performance.now(); for (let i = 0; i < 1e5; i++) A.step(S, DT); const us = (performance.now() - t) / 100; check('bir karede yük', us < 20, `${us.toFixed(2)} µs`); }
}
console.log(`${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
