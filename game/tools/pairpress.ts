// node tools/pairpress.ts [matches per row, 3] - two people on one side close the same man down together: does ORTA (and ZOR) wake up to it, only then, and does nobody notice it who must not? See hunted() in src/game/tactics.ts
// 1. the rule alone, in pictures that stand still, towards both ends: who sets it off and who does not, how far it goes (never past ZOR), and what a safe ball, the place they have left and a long ball are worth then
// 2. whole matches from the same seed, in the football of today and in the same football with paired() = 0. One person, KOLAY, two people against each other and the computer against itself have to be the same, step by step and dice and all
// How often the computer gets out of its own half and what becomes of the matches is measured by tools/twopress.ts. Every limit is checked; the exit code is 1 when one of them is broken.
import { registerHooks } from 'node:module';
import { Sim, type Config } from '../src/game/sim.ts';
import { getsOn, longWay, reads } from '../src/game/choices.ts';
import type { Side } from '../src/game/people.ts';
import { moves } from '../src/game/runs.ts';
import { STYLES } from '../src/game/styles.ts';
import { caution, doubled, feels, lurked, minded, TACTICS, vacated } from '../src/game/tactics.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, KOLAY = 0.45, ORTA = 0.76, ZOR = 0.95, hyp = Math.hypot, started = Date.now(), broken: string[] = [], N = Number(process.argv[2] ?? 3); if (!Number.isInteger(N) || N < 1) throw Error(`maç sayısı 1 ya da daha büyük bir tam sayı olmalı: ${process.argv[2]}`);
const check = (what: string, ok: boolean, value = '') => { if (!ok) broken.push(what); console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(82)} ${value}`); }, f2 = (x: number) => x.toFixed(2), show = (v: number[]) => [...new Set(v.map(f2))].join(' / ');

/** Under this name everything in src/game is loaded once more, and there nobody makes anything of two people. Whoever rewrites the beginning of that line hears of it here */
const OFF = '?paired=0', LINE = 'const paired = ';
registerHooks({
  resolve: (name, from, next) => { const r = next(name, from); return from.parentURL?.endsWith(OFF) && r.url.includes('/src/game/') ? { ...r, url: r.url + OFF } : r; },
  load: (url, from, next) => { const r = next(url, from); if (!url.endsWith(`/tactics.ts${OFF}`)) return r; const parts = String(r.source).split(LINE); if (parts.length !== 2) throw Error(`tactics.ts: bir kez bulunmalıydı: ${LINE}`); return { ...r, source: parts.join(`${LINE}() => 0;\nconst _paired = `) }; },
});
const { Sim: Old } = (await import(`../src/game/sim.ts${OFF}`)) as { Sim: typeof Sim };

// ------------------------------------------------------------------ 1. pictures
/** metres from the man with the ball and m/s towards him, below 0 = away from him: the first person comes from in front, the second one from the side */
type Comes = [number, number];
interface Picture { /** steps they go on like that */ steps?: number; end?: 1 | -1; /** where he has the ball, metres up the pitch from the middle */ up?: number; cfg?: Partial<Config>; /** their men, by the number */ men?: [number, number]; more?: (s: Sim) => void }
const ENDS = [1, -1] as const, BOTH: Comes[] = [[6, 6], [6.5, 6]], o = (s: Sim) => s.ps[17];
function press(them: Comes[], { steps = 60, end = 1, up = -20, cfg = {}, men = [9, 10], more = () => {} }: Picture = {}) {
  const s = new Sim({ half: 110, difficulty: ORTA, seed: 5, human: true, seats: [0, 0], ...cfg }); s.now = 60; s.phase = 'play'; s.dir = [-end, end]; for (const q of s.ps) Object.assign(q, { x: -45 * end, z: 25, vx: 0, vz: 0, face: (s.dir[q.team] * Math.PI) / 2 });
  Object.assign(o(s), { x: up * end, z: 0 }); s.putBall(up * end, 0); s.ball.owner = o(s); s.ball.lastTeam = 1;
  s.people.all.forEach((c, i) => { const [l, v] = them[i], m = s.ps[c.team * 11 + men[i]]; c.man = m; Object.assign(m, i ? { x: up * end, z: l, vx: 0, vz: -v } : { x: (up + l) * end, z: 0, vx: -v * end, vz: 0 }); }); more(s); wait(s, steps); return s;
}
function wait(s: Sim, steps: number) { for (let i = 0; i < steps; i++) feels(s); }
/** nobody else is on the pitch, the keepers aside */
const only = (s: Sim, men: Pl[]) => { for (const q of s.ps) q.off = q.idx > 0 && !men.includes(q); };

console.log('1. Kural: iki yön, duran örnekler');
{
  const on = [ORTA, ZOR].flatMap((difficulty) => ENDS.map((end) => doubled(press(BOTH, { end, cfg: { difficulty } }), 1))); check('ikisi birden basınca ORTA ve ZOR uyanır, iki yön aynı', on.every((k) => Math.abs(k - TACTICS.SHARE) < 1e-9) && TACTICS.SHARE <= 1, show(on));
  const other: Comes[][] = [[[2, 0], [15, 6]], [[2, 0], [9, 0]], [[2, 0], [6, -6]], [[8, 2], [8, 2]], [[6, 6], [12, 8]]], calm = other.flatMap((them) => ENDS.map((end) => doubled(press(them, { end }), 1))); check('biri basar öteki uzakta, yerinde ya da uzaklaşıyorsa ve ikisi de yürüyorsa: yok', calm.every((k) => k === 0), show(calm));
  const down = doubled(press(BOTH, { more: (s) => { s.people.all[1].man.state = 'down'; } }), 1), far = doubled(press(BOTH, { up: 24 }), 1); check('biri yerdeyse ve top karşı yarının içindeyse: yok', !down && !far, show([down, far]));
  const none: Partial<Config>[] = [{ difficulty: KOLAY }, { difficulty: 0.55 }, { difficulty: 0.62 }, { seats: [0] }, { seats: [0, 1] }, { seats: [0, 1], difficulty: ZOR }, { human: false }], zero = none.flatMap((cfg) => { const s = press(BOTH, { cfg }); return [doubled(s, 0), doubled(s, 1), lurked(s, 0), lurked(s, 1)]; }).concat(doubled(press(BOTH), 0), minded(press(BOTH), 1)); check('KOLAY, tek kişi, karşılıklı iki kişi, kişilerin takımı ve bilgisayar kendiyle: hiç yok', zero.every((k) => k === 0), show(zero));
  const first = doubled(press(BOTH, { steps: 3 }), 1), after = (n: number) => { const s = press(BOTH); for (const { man } of s.people.all) man.x = 45 * s.dir[1]; wait(s, n); return doubled(s, 1); }; check('ilk adımda inanmaz, bırakınca hemen unutmaz, sonra unutur', first > 0 && first < 0.2 && after(30) > 0.4 && after(100) === 0, [first, after(30), after(100)].map(f2).join(', '));
  const S3 = [press([[30, 0], [30, 0]]), press(BOTH), press([[30, 0], [30, 0]], { cfg: { difficulty: ZOR } })], between = ([a, b, c]: number[]) => (b - a) * (c - a) > 0 && Math.abs(b - a) <= Math.abs(c - a) + 1e-9, of = (f: (s: Sim, t: number) => number) => S3.map((s) => f(s, 1)), three = [of(reads), of(caution), of(moves)]; check('görüş, özen ve yardıma koşan ORTA ile ZOR arasında kalır', three.every(between), three.map((v) => v.map(f2).join(' < ')).join(' | '));
  const blind = (more: (s: Sim) => void) => { const s = press(BOTH, { more }), dice = s.rng.s; wait(s, 5); return [doubled(s, 1), caution(s, 1), reads(s, 1), s.rng.s === dice].join(); }, plain = blind(() => {}); check('skoru, dakikayı ve basılan tuşu bilmez, zar atmaz', plain.endsWith('true') && [(s: Sim) => { s.score = [4, 0]; }, (s: Sim) => { s.score = [0, 4]; s.period = 2; s.time = s.len * 0.9; }, (s: Sim) => { for (const c of s.people.all) Object.assign(c, { charging: 'pass', charge: 0.6, mx: 1, sprint: true }); }].every((f) => blind(f) === plain));

  // the second person has come all the way from the back line: where he belongs somebody stands free
  const left = (them: Comes[]) => ENDS.map((end) => { const s = press(them, { end, men: [9, 2] }), f = s.people.all[1].man, q = s.ps[20], [x, z] = s.anchor(f, s.ball.x, s.ball.z, false); only(s, [o(s), q, s.people.all[0].man, f]); Object.assign(q, { x, z }); return vacated(s, o(s), q); }), room = left(BOTH), shut = left([[2, 0], [15, 6]]); check('ikinci kişinin boş bıraktığı yere pas değerlenir, yalnız ikisi basarken', Math.min(...room) > 0.4 && shut.every((k) => k === 0), `${show(room)} | ${show(shut)}`);
  const next = (them: Comes[], near: number) => ENDS.map((end) => { const s = press(them, { end }), q = s.ps[18], f = s.ps[6]; only(s, [o(s), q, f, ...s.people.all.map((c) => c.man)]); Object.assign(q, { x: -10 * end, z: -14 }); Object.assign(f, { x: (-10 + near) * end, z: -14 }); return getsOn(s, o(s), q); }), goes = next(BOTH, 30), stuck = next(BOTH, 1.5), one = next([[2, 0], [15, 6]], 30); check('güvenli pasta alanın önü açıksa artısı var, dibinde rakip varsa ya da tek kişi basıyorsa yok', Math.min(...goes) > 0.4 && [...stuck, ...one].every((k) => k === 0), `${show(goes)} | ${show([...stuck, ...one])}`);
  const long = (them: Comes[], near: number) => ENDS.map((end) => { const s = press(them, { end, up: -40 }), q = s.ps[20], f = s.ps[6]; only(s, [o(s), q, f, ...s.people.all.map((c) => c.man)]); Object.assign(q, { x: -12 * end, z: -15 }); Object.assign(f, { x: (-12 + near) * end, z: -15 }); return longWay(s, o(s)) === q; }); check('kendi kalesi önünde uzun top boştaki adama; tutulmuşsa ya da tek kişi basıyorsa eskisi gibi', long(BOTH, 35).every(Boolean) && ![...long(BOTH, 1), ...long([[2, 0], [15, 6]], 35)].some(Boolean));
  const waits = (a: number, b: number) => ENDS.map((end) => { const s = press(BOTH, { end }), g = s.gk(1); Object.assign(g, { x: -46 * end, z: 0 }); [a, b].forEach((l, i) => Object.assign(s.people.all[i].man, { x: (-46 + l) * end, z: 0 })); return lurked(s, 1); }), both = waits(14, 20), alone = waits(14, 40); check('kaleci elindeyken ikisi de ceza alanının önünde bekliyorsa görür, biri uzaktaysa hayır', both.every((k) => k === 1) && alone.every((k) => k === 0), `${show(both)} | ${show(alone)}`);
}

// ------------------------------------------------------------------ 2. matches
const hold = (I: Input, key: BtnName | '') => { for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } };
/** Everybody who sits there runs at the ball with the sprint held down and challenges. With it they run at the goal, play it on when somebody is near, and shoot */
function hands(s: Sim) {
  const H = s.people.all.map((c, n) => ({ c, n, I: newInput(), key: '' as BtnName | '', left: 0, next: 0 })); let t = 0;
  return () => { t++; return H.map((h) => {
    const p = h.c.man, { n, I } = h, b = s.ball, set = s.set?.taker === p, own = b.owner === p || set, ours = b.owner?.team === p.team, gx = s.goalX(p.team), dg = hyp(gx - p.x, p.z), push = (k: BtnName, steps: number) => { if (t < h.next) return; h.key = k; h.left = steps; h.next = t + steps + 14; };
    let x = gx - p.x, z = -p.z * (dg < 28 ? 1 : 0.2); if (!own && ours) z = b.z + (n ? 9 : -9) - p.z; else if (!own) { x = b.x + b.vx * 0.25 - p.x; z = b.z + b.vz * 0.25 - p.z; } const l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = true;
    if (set || (own && !p.idx)) push(s.set?.kind === 'penalty' ? 'shoot' : 'pass', 8); else if (own) { if (dg < 21) push('shoot', 29); else if (s.space(p.x, p.z, 1 - p.team) < 3) push(n ? 'pass' : 'through', 8); } else if (b.owner && !ours && l < 5) push('tackle', 30);
    hold(I, h.key); if (--h.left <= 0) h.key = ''; return I;
  }); };
}
/** a number that is another one as soon as one step goes another way, or one throw of the dice */
function match(Game: typeof Sim, level: number, seats: Side[] | null, seed: number): number {
  const s = new Game({ half: 70, difficulty: level, seed, human: !!seats, ...(seats ? { seats } : {}), draw: true, style: STYLES }), H = hands(s), idle = newInput(); let print = 7; const mix = (v: number) => { print = Math.imul(print ^ Math.round(v * 1e5), 16777619); }; s.setPhase('kickoff');
  for (let i = 0; i < 40000 && s.phase !== 'full'; i++) {
    const I = seats ? H() : [idle]; s.step(DT, I.length > 1 ? I : I[0]); s.events.length = 0; mix(s.ball.x); mix(s.ball.z); print = Math.imul(print ^ s.rng.s, 16777619); if (i % 30 === 0) for (const p of s.ps) { mix(p.x); mix(p.z); }
    if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  }
  if (s.phase !== 'full') throw Error(`maç bitmedi: tohum ${seed}`); return print;
}
console.log(`\n2. Maçlar, ${N}'er: kural olmadan → bugün`);
const same = (level: number, seats: Side[] | null) => Array.from({ length: N }, (_, i) => +(match(Old, level, seats, 700 + i) === match(Sim, level, seats, 700 + i))).reduce((a, x) => a + x, 0);
for (const [name, level, seats] of [['ORTA, tek kişi', ORTA, [0]], ['ORTA, tek kişi, öbür takım', ORTA, [1]], ['ZOR, tek kişi', ZOR, [0]], ['KOLAY, tek kişi', KOLAY, [0]], ['KOLAY, aynı takımda iki kişi', KOLAY, [0, 0]], ['ORTA, karşılıklı iki kişi', ORTA, [0, 1]], ['ZOR, karşılıklı iki kişi', ZOR, [0, 1]], ['bilgisayar kendiyle', ORTA, null]] as [string, number, Side[] | null][]) { const n = same(level, seats); check(`${name}: adım adım ve zarıyla aynı`, n === N, `${n}/${N}`); }
for (const [name, level, seats] of [['ORTA, aynı takımda iki kişi', ORTA, [0, 0]], ['ORTA, iki kişi öbür takımda', ORTA, [1, 1]], ['ZOR, aynı takımda iki kişi', ZOR, [0, 0]]] as [string, number, Side[]][]) { const n = same(level, seats); check(`${name}: burada gerçekten ayrılır`, n < N, `${N - n}/${N} farklı`); }      // otherwise "the same" above would say nothing
check('aynı tohum aynı maç', match(Sim, ORTA, [0, 0], 700) === match(Sim, ORTA, [0, 0], 700));
console.log(`\n${broken.length ? `${broken.length} SORUN: ${broken.join(', ')}` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken.length) process.exitCode = 1;
