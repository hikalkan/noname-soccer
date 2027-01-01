// node --experimental-transform-types tools/slidechance.ts [matches per row] - does the computer go to ground for a ball it cannot get, and what does it do instead?
// 1. scenes: one of the computer's men and somebody at the keyboard who runs with the ball or goes for a loose one. Nobody tells the computer to slide, ai.ts decides: does he, and what does his boot find first, the ball or the man?
// 2. whole matches on the seeds and with the hands of shoulderplay.ts, chapter 6: every slide of the computer's, at a man with the ball and at a loose one, what it found and what that is worth to the referee on all of his dice
// "önce" is the code before, as far as numbers can bring it back: every loose ball was worth a slide, the ball lay straight in front of the runner, nobody but him was in the way, and with two men left behind him he counted as through. The exit code is 1 when a limit is broken. With fewer than JUDGED matches chapter 2 only counts
import { Rng } from '../src/core/math.ts';
import { read, SLIDE } from '../src/game/ai.ts';
import type { Side } from '../src/game/people.ts';
import { Rules, type Contact } from '../src/game/rules.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 6), JUDGED = 6, SCENES = 400, DT = 1 / 60, hyp = Math.hypot, started = Date.now(), DICE = Array.from({ length: 20 }, (_, i) => (i + 0.5) / 20);
const NOW = { ...SLIDE }, OLD = { ...SLIDE, SHORT: Infinity, LATE: Infinity, HIDES: 0, AHEAD: 0, ABOUT: 0, COVER: 2 };
/** the same work with the code before and with the one of today */
const both = <T>(f: () => T): [T, T] => { Object.assign(SLIDE, OLD); const old = f(); Object.assign(SLIDE, NOW); return [old, f()]; };
let broken = 0; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(62)} ${value}`); };

/** one slide: at a man with the ball (`held`) or at a loose one; end = what his boot found first; tail = the two had been body to body less than two seconds before */
interface Slide { p: Pl; at: number; held: boolean; tail: boolean; end: '' | 'top' | 'adam' | 'çim'; foul: number; card: number }
const sum = (a: Slide[], f: (n: Slide) => number) => a.reduce((x, n) => x + f(n), 0), found = (a: Slide[], end: Slide['end']) => a.filter((n) => n.end === end).length;
/** what this contact is worth on all dice, as in rubcards.ts: the real referee, but nothing he says gets into the match */
function worth(s: Sim, by: Pl, on: Pl, c: Contact): [number, number] {
  const was = [by.fouls, by.yellow, on.hurt]; let fouls = 0, cards = 0; for (const u of DICE) for (const v of DICE) {
    let foul = false, asked = false; const look = Object.assign(Object.create(s) as Sim, { rng: { next: () => u, chance: (p: number) => { asked = true; return v < p; } }, stats: { fouls: [0, 0] }, shown: 0, foul: null, emit: (e: { e: string }) => { if (e.e === 'foul') foul = true; }, dead() {} }); new Rules(look).contact(by, on, c); [by.fouls, by.yellow, on.hurt] = was;
    const n = asked ? 1 : DICE.length; if (foul) fouls += n; if (look.shown) cards += n; if (!asked) break;      // he has not needed the second die
  } return [fouls / DICE.length ** 2, cards / DICE.length ** 2];
}
/** books every slide the computer decides on in this match. What comes back has to be called after every step, before the events are gone */
function book(s: Sim, out: Slide[]) {
  let on: Slide[] = []; const slide = s.slide.bind(s), contact = s.rules.contact.bind(s.rules), rub = new Map<number, number>();
  s.slide = (p) => { const o = s.ball.owner, q = o ?? s.inter[1 - p.team], went = p.state === 'move'; slide(p); if (!went || p.state !== 'slide' || (s.cfg.human && s.who(p))) return; const n: Slide = { p, at: s.now, held: !!o, tail: !!q && s.now - Math.max(rub.get(p.id * 22 + q.id) ?? -9, rub.get(q.id * 22 + p.id) ?? -9) < 2, end: '', foul: 0, card: 0 }; on.push(n); out.push(n); };
  s.rules.contact = (by, q, c) => { const n = c.slide && s.phase === 'play' ? on.find((k) => k.p === by && by.state === 'slide') : null; if (n) { const [foul, card] = worth(s, by, q, c); n.foul += foul; n.card += card; } contact(by, q, c); };
  return () => {
    for (const n of on) if (!n.end) n.end = n.p.state !== 'slide' ? 'çim' : n.p.slideHit ? 'top' : s.events.some((e) => e.e === 'tackle' && e.p === n.p) ? 'adam' : '';      // the ball is asked for before the man in the same step, as in slideContact
    on = on.filter((n) => s.now - n.at < 1.2); for (const p of s.ps) if (p.rub.foe && p.rub.press > 0.3) rub.set(p.id * 22 + p.rub.foe.id, s.now);
  };
}

// ------------------------------------------------------------------ 1
/** where the two are, seen from the runner who goes up the pitch: metres and m/s. `ball` = it is loose, there and that fast; `cover` = three more of the computer's men wait in front of their goal */
interface Plot { x: number; z: number; vx: number; vz: number; run: number; ball?: { x: number; z: number; vx: number }; cover?: boolean }
interface Take { slides: Slide[]; /** he has gone in with shoulder or boot, on his feet */ stood: boolean; /** two seconds later he has the ball, it is loose or he is still on the runner's heels */ there: boolean }
function scene(plot: (R: Rng) => Plot, seed: number): Take {
  const R = new Rng(seed * 31 + 5), o = plot(R), s = new Sim({ half: 600, difficulty: [0.45, 0.76, 0.95][seed % 3], seed, human: true, seats: [0], style: STYLES[1 + (seed % 4)] }, [0.8, 0.82]), a = s.ps[9], p = s.ps[15], back = o.cover ? [12, 13, 14].map((i) => s.ps[i]) : [], side = R.chance(0.5) ? 1 : -1, x0 = -12, I = newInput(), slides: Slide[] = [], after = book(s, slides);
  s.phase = 'play'; s.set = null; s.now = 20; s.dir = [1, -1]; for (const q of s.ps) { s.resetPl(q); q.off = q !== a; } s.ctrl = a; Object.assign(a, { x: x0, z: 0, vx: o.run, face: Math.PI / 2, ph: R.next() });
  if (o.ball) { s.putBall(x0 + o.ball.x, o.ball.z * side); s.ball.vx = o.ball.vx; s.ball.last = a; s.ball.lastTeam = 0; } else { s.putBall(x0 + 0.6, 0); s.gain(a); I.mx = 1; I.sprint = o.run > 6; for (let t = R.int(30, 50); t > 0; t--) s.step(DT, I); }      // he is on his way with it before anybody else is there
  p.off = false; Object.assign(p, { x: a.x + o.x, z: a.z + o.z * side, vx: o.vx, vz: o.vz * side, face: Math.atan2(o.vx, o.vz * side), ph: R.next() }); { const l = hyp(o.vx, o.vz) || 1; p.wx = o.vx / l; p.wz = (o.vz * side) / l; } back.forEach((q, i) => { q.off = false; q.x = a.x + 20 + i * 2; q.z = (i - 1) * 7; }); s.sinceKick = 2; s.events.length = 0; read(s);
  const tackle = s.tackle.bind(s); let stood = false; s.tackle = (q, shoulder) => { tackle(q, shoulder); if (q === p && q.state === 'charge') stood = true; };
  for (let t = 0; t < 120 && s.phase === 'play'; t++) { const own = s.ball.owner === a, dx = own ? 1 : s.ball.x - a.x, dz = own ? 0 : s.ball.z - a.z, l = hyp(dx, dz) || 1; I.mx = dx / l; I.mz = dz / l; I.sprint = o.run > 6; s.step(DT, I); after(); s.events.length = 0; }
  return { slides: slides.filter((n) => n.p === p), stood, there: s.ball.owner !== a || hyp(p.x - a.x, p.z - a.z) < 4 };
}
console.log(`1. Sahneler (${SCENES}'er, KOLAY, ORTA, ZOR sırayla; iki saniye, önce → şimdi)`);
{
  const film = (name: string, plot: (R: Rng) => Plot) => {
    const runs = both(() => Array.from({ length: SCENES }, (_, i) => scene(plot, 500 + i))), [old, now] = runs.map((r) => r.flatMap((t) => t.slides)), say = (f: (a: Slide[]) => number, k = 0) => `${f(old).toFixed(k)} → ${f(now).toFixed(k)}`, of = (f: (t: Take) => boolean) => runs.map((r) => `%${Math.round((100 * r.filter(f).length) / SCENES)}`).join(' → ');
    console.log(`  ${name.padEnd(36)} kayma ${say((a) => a.length)}: önce top ${say((a) => found(a, 'top'))}, önce adam ${say((a) => found(a, 'adam'))}, çim ${say((a) => found(a, 'çim'))}; kart ${say((a) => sum(a, (n) => n.card), 1)}; ayakta giren ${of((t) => t.stood)}, sonunda topta ya da peşinde ${of((t) => t.there)}`); return { old, now, there: runs.map((r) => r.filter((t) => t.there).length) };
  };
  const chased = film('koşanın sırtında, önünde adamları var', (R) => ({ x: -R.range(1.6, 2.8), z: R.range(0, 1), vx: 8.4, vz: 0, run: 7.5, cover: true })), level = film('çapraz arkasında, önünde adamları var', (R) => ({ x: -R.range(0.6, 1.6), z: R.range(1.4, 2.6), vx: 8.2, vz: 0, run: 7.5, cover: true })), last = film('koşanın sırtında, arkası boş', (R) => ({ x: -R.range(1.2, 2.4), z: R.range(0, 1.4), vx: 8.4, vz: 0, run: 7.8 }));
  const cuts = film('yandan yolunu kesiyor', (R) => ({ x: R.range(3, 8), z: R.range(4, 7), vx: 1, vz: -5, run: 7, cover: true })), between = film('boş top, rakip arada', (R) => ({ x: -R.range(1.3, 1.6), z: R.range(0, 0.4), vx: 6.5, vz: 0, run: 5.8, ball: { x: R.range(1.2, 2), z: 0, vx: R.range(5, 7) } })), fifty = film('boş top, iki yandan', (R) => ({ x: R.range(7, 9), z: R.range(0, 1), vx: -5.5, vz: 0, run: 5.5, ball: { x: R.range(3.6, 4.2), z: 0, vx: 0 } }));
  const vain = [chased, level, between].map(({ old, now }) => [old, now].map((a) => a.length - found(a, 'top'))), balls = [cuts, fifty].map(({ old, now }) => [found(old, 'top'), found(now, 'top')]);
  check('topu bulmayan, adama ya da çime giden kayma seyrekleşir', vain.every(([o, n]) => o > 20 && n < 0.25 * o), vain.map((l) => l.join(' → ')).join(', ')); check('yetişeceği topa yine kayar', balls.every(([o, n]) => o > 20 && n > 0.85 * o), balls.map((l) => l.join(' → ')).join(', '));
  check('kaymayınca adamı bırakmaz', chased.there[1] > 0.95 * chased.there[0] && level.there[1] > 0.95 * level.there[0], [chased, level].map((r) => r.there.join(' → ')).join(', ')); check('arkası boşken göze alınan faul durur', found(last.now, 'adam') > 0.4 * found(last.old, 'adam'), `${found(last.old, 'adam')} → ${found(last.now, 'adam')}`);
}

// ------------------------------------------------------------------ 2
/** somebody at the keyboard, as in shoulderplay.ts */
function hand(seed: number) {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 30, n = 0; return (s: Sim, p: Pl, team: Side) => {
    const b = s.ball, own = b.owner === p, set = s.set?.taker === p, d = s.dir[team], dg = hyp(s.goalX(team) - p.x, p.z), o = b.owner && b.owner.team !== team ? b.owner : null, near = o ? hyp(o.x - p.x, o.z - p.z) : 9; wait--;
    if (n++ % 12 === 0) { let x = own || set ? d * 8 : (o ? o.x + o.vx * 0.3 : b.x + b.vx * 0.3) - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.15) + (R.next() - 0.5) * 6 : (o ? o.z + o.vz * 0.3 : b.z + b.vz * 0.3) - p.z; if (o && near < 1.9) { x = o.vx + (o.x - p.x) * 1.5; z = o.vz + (o.z - p.z) * 1.5; } const a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4), go = hyp(x, z) > 0.4; I.mx = go ? Math.cos(a) : 0; I.mz = go ? Math.sin(a) : 0; I.sprint = R.chance(0.85); }
    if (!key && wait < 0) { const press = (k: BtnName, t: number) => { key = k; left = t; wait = t + 14; }; if (set) press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(5, 22)); else if (own && dg < 22) press('shoot', R.int(16, 38)); else if (own && s.space(p.x, p.z, 1 - team) < 2.4 && R.chance(0.03)) press(R.pick(['pass', 'pass', 'through']), R.int(4, 16)); else if (o && near < 1.55 && R.chance(0.16)) press('tackle', R.chance(0.75) ? 5 : 40); else if (o && near < 3 && R.chance(0.01)) press('tackle', 34); }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], on = key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; } return I;
  };
}
interface Tally { slides: Slide[]; fouls: number; cards: number; steals: number; goals: number; ms: number; steps: number }
function matches(difficulty: number, seats: readonly Side[] | null): Tally {
  const T: Tally = { slides: [], fouls: 0, cards: 0, steals: 0, goals: 0, ms: 0, steps: 0 };
  for (let i = 0; i < MATCHES; i++) {
    const s = new Sim({ half: 110, difficulty, seed: 41000 + i, human: !!seats, style: STYLES[1 + (i % 4)], seats: seats ?? undefined }, [0.8, 0.82]), H = [hand(70 + i), hand(170 + i)], none = newInput(), after = book(s, T.slides);
    s.setPhase('kickoff'); for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) { const I = seats ? s.people.all.map((c, k) => H[k](s, c.man, c.team)) : none, t0 = performance.now(); s.step(DT, I); T.ms += performance.now() - t0; T.steps++; after(); for (const e of s.events) if (e.e === 'foul') T.fouls++; else if (e.e === 'steal') T.steals++; s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); }
    T.goals += s.score[0] + s.score[1]; T.cards += s.stats.cards[0] + s.stats.cards[1];
  } return T;
}
console.log(`\n2. Maçlar (${MATCHES}'er, maç başına, önce → şimdi)`);
{
  const rows: [string, number, readonly Side[] | null][] = [['KOLAY', 0.45, [0]], ['ORTA', 0.76, [0]], ['ZOR', 0.95, [0]], ['2 KİŞİ', 0.76, [0, 1]], ['CPU', 0.76, null]], all = rows.map(([name, level, seats]) => { const T = both(() => matches(level, seats)), per = (f: (t: Tally) => number, k = 2) => T.map((t) => (f(t) / MATCHES).toFixed(k)).join(' → '); console.log(`  ${name.padEnd(7)} kayma ${per((t) => t.slides.length, 1)} (önce top ${per((t) => found(t.slides, 'top'), 1)}, önce adam ${per((t) => found(t.slides, 'adam'))}), kaymadan faul ${per((t) => sum(t.slides, (n) => n.foul))} kart ${per((t) => sum(t.slides, (n) => n.card))}; bütün faul ${per((t) => t.fouls, 1)}, verilen kart ${per((t) => t.cards)}, kapılan top ${per((t) => t.steals, 1)}, gol ${per((t) => t.goals, 1)}, adım ${T.map((t) => ((1000 * t.ms) / t.steps).toFixed(0)).join(' → ')} µs`); return T; });
  const N = MATCHES * rows.length, S = [0, 1].map((k) => all.flatMap((T) => T[k].slides)), per = (f: (a: Slide[]) => number) => S.map((a) => (f(a) / N).toFixed(2)).join(' → '), total = (f: (t: Tally) => number) => [0, 1].map((k) => all.reduce((x, T) => x + f(T[k]), 0));
  for (const [name, g] of [['topu olana', (n: Slide) => n.held], ['boş topa', (n: Slide) => !n.held], ['temastan sonra', (n: Slide) => n.tail]] as const) console.log(`  ${name.padEnd(15)} kayma ${per((a) => a.filter(g).length)}, önce top ${per((a) => found(a.filter(g), 'top'))}, önce adam ${per((a) => found(a.filter(g), 'adam'))}, çim ${per((a) => found(a.filter(g), 'çim'))}, faul ${per((a) => sum(a.filter(g), (n) => n.foul))}, kart ${per((a) => sum(a.filter(g), (n) => n.card))}`);
  const judge = MATCHES >= JUDGED ? check : (what: string, _ok: boolean, value: string) => console.log(`   -   ${what.padEnd(62)} ${value} (az maç, yargılanmaz)`), [men, balls] = [(a: Slide[]) => found(a, 'adam'), (a: Slide[]) => found(a, 'top')], cards = total((t) => t.cards), cost = total((t) => t.ms / t.steps);
  judge('topu bulmadan adama giden kayma yarıya iner', men(S[1]) < 0.55 * men(S[0]), `${men(S[0])} → ${men(S[1])}`); judge('topu alan kaymalar durur', balls(S[1]) > 0.75 * balls(S[0]), `${balls(S[0])} → ${balls(S[1])}`); judge('kaymadan beklenen kart azalır, sert faul yine çıkar', sum(S[1], (n) => n.card) < 0.7 * sum(S[0], (n) => n.card) && men(S[1]) > 0, per((a) => sum(a, (n) => n.card)));
  judge('verilen kart azalır', cards[1] < cards[0], cards.map((x) => (x / N).toFixed(2)).join(' → ')); judge('adımın bedeli artmaz', cost[1] < 1.2 * cost[0], cost.map((x) => ((1000 * x) / rows.length).toFixed(0)).join(' → ') + ' µs');
}
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken) process.exit(1);
