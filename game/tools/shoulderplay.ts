// node tools/shoulderplay.ts [matches per row] - shoulder to shoulder with real buttons: do two men wrestle, or do they stick to each other? Everything goes through arrows and D, both men are played by people unless a line says otherwise
// 1. who runs behind somebody: he comes out beside him, he does not stick to his back and does not push him over
// 2. two who hold against each other settle it in a second or two; muscle and pace can be told apart
// 3. somebody comes at his side at full tilt: he is carried off his line and is back on it a step later, unless he turns into it
// 4. the shoulder button: a run-up beats hanging on to him, turning into it in time takes most of it away, too late is too late; who has lost the ball does not get it straight back
// 5. the same arrows end the same way: again, mirrored, with the teams swapped, up and down the pitch. No side has more behind it than the other, the computer never more than a person
// 6. whole matches: how long they stick, who gives way, fouls, cards, falls and what a step costs
// "önce" is measured in the same run: with the numbers of `OLD` shoulder.ts does what it did before. Every limit is checked; the exit code is 1 when one of them is broken. With fewer than JUDGED matches the rare things of a match are shown and not judged.
import { Rng } from '../src/core/math.ts';
import { read } from '../src/game/ai.ts';
import type { Side } from '../src/game/people.ts';
import { RUB } from '../src/game/shoulder.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 6), JUDGED = 6, DT = 1 / 60, hyp = Math.hypot, started = Date.now(), SIDES = [1, -1] as const, PH = [0.02, 0.14, 0.27, 0.39, 0.52, 0.64, 0.77, 0.89];
/** everything the rounds on the shoulder have added is switched off; TIMELY and SPRINTS count for nothing without READY and FOOTING. rubcards.ts has the same list */
const NOW = { ...RUB }, OLD = { ...RUB, PAST: 2, BACK: 3, ROUND: 0, STRAIN: 0, STANCE: 0, MUSCLE: 0, SKID: 0, CARRY: 0, READY: 0, CAUGHT: 0, FOOTING: 0 };
let broken = 0; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(66)} ${value}`); };
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1), share = <T>(a: T[], f: (x: T) => boolean) => a.filter(f).length / (a.length || 1), pick = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0;
const pc = (x: number) => `%${Math.round(100 * x)}`, m = (x: number) => `${x.toFixed(2)} m`, sec = (x: number) => `${x.toFixed(2)} s`, staggers = (p: Pl) => p.state === 'down' && /^(stumble|trip)/.test(p.clip);
/** the same thing on the code before and now */
const both = <T>(f: () => T): { old: T; now: T } => { Object.assign(RUB, OLD); const old = f(); Object.assign(RUB, NOW); return { old, now: f() }; };

// ------------------------------------------------------------------ a stage for two
/** arrows of one of them in step t: along the pitch, towards the side the other one was on at the beginning, and D */
type Keys = (t: number) => [number, number, boolean?];
interface Plot { v?: number; gap?: number; /** m b is in front */ lead?: number; side?: 1 | -1; ph?: number; power?: [number, number]; speed?: [number, number]; /** nobody has it, it rolls on in front of them */ loose?: boolean; /** speed of b, along and towards a */ come?: [number, number]; seed?: number; swap?: boolean; turn?: boolean; /** no die at all */ even?: boolean; /** nobody puts a foot in by himself: shoulders only */ feet?: boolean }
const along: Keys = () => [1, 0], into: Keys = () => [1, 1];
/** `a` runs up the pitch, `b` is beside him */
function stage(o: Plot) {
  const s = new Sim({ half: 600, difficulty: 0.76, seed: o.seed ?? 7, human: true, seats: [0, 1] }, [0.8, 0.8]), u = o.turn ? -1 : 1, side = o.side ?? 1, v = o.v ?? 8, a = s.ps[o.swap ? 18 : 7], b = s.ps[o.swap ? 7 : 18], K = s.clinch as any, I = [newInput(), newInput()];
  s.phase = 'play'; s.set = null; s.now = 20; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } s.dir = (a.team ? -u : u) > 0 ? [1, -1] : [-1, 1];
  for (const p of [a, b]) Object.assign(p, { power: 1, speed: 1, skill: 0.8, vx: v * u, vz: 0, face: (Math.PI / 2) * u, think: 9, ph: ((o.ph ?? 0.3) + (side > 0 ? 0 : 0.5)) % 1 }); if (o.power) [a.power, b.power] = o.power; if (o.speed) [a.speed, b.speed] = o.speed; b.ph = (b.ph + 0.25) % 1;
  a.x = -30 * u; a.z = 0; b.x = (-30 + (o.lead ?? 0)) * u; b.z = -(o.gap ?? 1) * side * u; if (o.come) { b.vx = o.come[0] * u; b.vz = o.come[1] * side * u; b.face = Math.atan2(b.vx, b.vz); }
  s.people.all[0].man = s.ps[7]; s.people.all[1].man = s.ps[18]; if (o.loose) { s.putBall(a.x + 4 * u, b.z / 2); s.ball.vx = 11 * u; } else { s.putBall(a.x + 0.6 * u, a.z); s.gain(a); a.ownT = 1; } s.sinceKick = 2; read(s);
  if (o.even) { s.rng.range = (x, y) => (x + y) / 2; s.rng.chance = (p) => p >= 0.5; s.rng.next = () => 0.5; } const tackle = s.tackle.bind(s); if (!o.feet) s.tackle = (p, shoulder = true) => { if (shoulder) tackle(p); };
  const gave: { t: number; y: Pl; down: boolean }[] = [], hits: { t: number; p: Pl; s: number; down: boolean; lies: boolean }[] = [], give = K.give.bind(K), barge = K.barge.bind(K); let t = 0;
  K.give = (w: Pl, y: Pl, ...r: number[]) => { give(w, y, ...r); gave.push({ t, y, down: y.state === 'down' }); }; K.barge = (p: Pl, q: Pl) => { const n = s.events.length; barge(p, q); const e = s.events.slice(n).find((k) => k.e === 'tackle'); hits.push({ t, p, s: e?.e === 'tackle' ? e.s : 0, down: q.state === 'down', lies: q.state === 'down' && !staggers(q) }); };
  const press = (i: Input, x: number, z: number, d: boolean) => { const l = Math.max(1, hyp(x, z)), q = i.tackle; i.mx = x / l; i.mz = z / l; i.sprint = true; q.pressed = d && !q.down; q.released = !d && q.down; q.t = d ? (q.down ? q.t + DT : 0) : q.t; q.down = d; };
  return { s, a, b, gave, hits, get t() { return t; }, air: () => hyp(a.x - b.x, a.z - b.z), /** m a has been moved off his line, away from b, and m/s */ off: () => a.z * side * u, drift: () => a.vz * side * u, step(ka: Keys, kb: Keys) { for (const [p, k, to] of [[a, ka, -1], [b, kb, 1]] as const) { const [x, z, d] = k(t); press(I[p.team], x * u, z * to * side * u, !!d); } s.events.length = 0; s.step(DT, I); t++; } };
}
type Stage = ReturnType<typeof stage>;
/** both sides, every step of the run, other dice */
const cases = (n: number) => SIDES.flatMap((side) => PH.flatMap((ph, k) => Array.from({ length: n }, (_, i) => ({ side, ph, seed: 1000 + i * 977 + k * 131 + (side > 0 ? 0 : 57) }))));
/** share of the way to his rival that lies straight ahead of p, 1 = he is right behind him */
const front = (p: Pl) => { const r = p.rub; return (r.x * r.ux + r.z * r.uz) / (hyp(r.ux, r.uz) || 1); };
interface Hug { on: number; stuck: number; gave: Stage['gave'][0] | undefined; byA: boolean; off: number }
/** they run like that for three seconds: s they are body to body, s of it one behind the other, who gives way first, m a is off his line after one second */
const hug = (o: Plot, ka: Keys, kb: Keys, n = 3) => cases(n).map((c): Hug => { const g = stage({ ...o, ...c }), r = { on: 0, stuck: 0, off: 0 }; for (let i = 0; i < 180; i++) { g.step(ka, kb); if (g.a.rub.foe && g.a.rub.press > 0.3) { r.on += DT; if (Math.abs(front(g.a)) > 0.75) r.stuck += DT; } if (i === 60) r.off = g.off(); } return { ...r, gave: g.gave[0], byA: g.gave[0]?.y === g.a }; });
const gives = (a: Hug[]) => share(a, (r) => !!r.gave), when = (a: Hug[]) => mean(a.filter((r) => r.gave).map((r) => r.gave!.t)) * DT, feet = (a: Hug[]) => share(a, (r) => !!r.gave?.down);

console.log('1. Arkasından koşan (3 s, kimse yaslanmaz)');
for (const [name, o] of [['topu olanın arkasından', {}], ['ondan hızlı', { speed: [0.97, 1.05] }], ['boş topa, hızlı', { loose: true, speed: [0.97, 1.05] }]] as [string, Plot][]) {
  const { old, now } = both(() => hug({ gap: 0.3, lead: -1, ...o }, along, along)), stuck = (a: Hug[]) => mean(a.map((r) => r.stuck));
  check(`${name}: sırtına yapışmaz, itip düşürmez`, stuck(now) < 0.75 && stuck(now) < 0.6 * stuck(old) && gives(now) === 0, `arka arkaya ${sec(stuck(old))} → ${sec(stuck(now))}, öndekinin dengesi gider ${pc(gives(old))} → ${pc(gives(now))}, ayağını yitirir ${pc(feet(old))} → ${pc(feet(now))}`);
}

console.log('\n2. Yaslanma');
{
  const even = both(() => hug({ loose: true }, into, into, 6)), E = even.now, a = E.filter((r) => r.byA).length, n = E.filter((r) => r.gave).length;
  check('iki eşit kilitlenmez: biri bir iki saniyede çizgisini verir', gives(E) > 0.8 && when(E) > 0.7 && when(E) < 2, `${pc(gives(even.old))} → ${pc(gives(E))}, ${sec(when(E))} sonra, temas ${sec(mean(even.old.map((r) => r.on)))} → ${sec(mean(E.map((r) => r.on)))}`);
  check('çoğu ayakta kurtarır, ilk yarım saniyede kimse vermez', feet(E) < 0.25 && Math.min(...E.map((r) => r.gave?.t ?? 999)) * DT > 0.5, `ayağını yitiren ${pc(feet(E))}, en erken ${sec(Math.min(...E.map((r) => r.gave?.t ?? 999)) * DT)}`); check('iki takım da aynı sıklıkta verir', Math.abs(a / n - 0.5) < 0.15, `${a} / ${n - a}`);
  const push = (o: Plot, ka = along) => both(() => mean(hug({ loose: true, ...o }, ka, into).map((r) => r.off))), equal = push({}), strong = push({ power: [0.95, 1.1] }), weak = push({ power: [1.1, 0.95] }), held = push({}, into);
  check('güçlü olan daha çok kaydırır, fark eskisinden belirgin', strong.now > equal.now + 0.15 && equal.now > weak.now + 0.15 && strong.now - weak.now > 1.3 * (strong.old - weak.old), `güçlü ${m(strong.now)}, eşit ${m(equal.now)}, zayıf ${m(weak.now)}; fark ${m(strong.old - weak.old)} → ${m(strong.now - weak.now)}`); check('karşı yaslanan çizgisini korur', Math.abs(held.now) < 0.3 * equal.now, `${m(held.now)} / ${m(equal.now)}`);
  const quick = both(() => hug({ loose: true, speed: [0.97, 1.05] }, into, into)), stay = (r: Hug[]) => mean(r.map((x) => x.on)); check('hızlı olan omuzdan sıyrılıp gider', stay(quick.now) < 0.6 * stay(quick.old) && stay(quick.now) < stay(E), `temas ${sec(stay(quick.old))} → ${sec(stay(quick.now))}, eşitler ${sec(stay(E))}`);
}

console.log('\n3. Yandan hızla gelen (D yok)');
{
  interface Met { hit: boolean; /** m off his line, s until he goes his own way again */ out: number; back: number; down: boolean }
  const met = (come: [number, number], ka: Keys, power?: [number, number]) => cases(2).map((c): Met => {
    const g = stage({ gap: 1.3, come, power, ...c }); let hit = -1, z = 0, back = -1, out = 0, down = false; for (let i = 0; i < 70; i++) { const near = g.air(); g.step(ka, (t) => [1, hit < 0 || t < hit + 3 ? 1 : 0]); if (hit < 0) { if (near < 0.9) hit = g.t; else z = g.off(); continue; } out = Math.max(out, g.off() - z); if (back < 0 && g.t > hit + 3 && Math.abs(g.drift()) < 0.3) back = (g.t - hit) * DT; if (g.a.state === 'down') down = true; } return { hit: hit >= 0, out, back, down };
  }), out = (a: Met[]) => mean(a.map((r) => r.out)), FAST: [number, number] = [7.5, 3.5], run = both(() => met(FAST, along)), slow = met([8, 2], along), turned = met(FAST, into), strong = met(FAST, along, [0.95, 1.1]), weak = met(FAST, along, [1.1, 0.95]);
  check('hızla gelen onu çizgisinden taşırır, yavaş gelen pek değil', run.now.every((r) => r.hit) && out(run.now) > 0.3 && out(run.now) < 0.8 && out(slow) < 0.5 * out(run.now), `${m(out(run.old))} → ${m(out(run.now))}, yavaşta ${m(out(slow))}`); check('bir adımda yolunu geri kazanır, düşmez', run.now.every((r) => r.back > 0 && r.back < 0.45 && !r.down), `ortada ${sec(mean(run.now.map((r) => r.back)))}, en geç ${sec(Math.max(...run.now.map((r) => r.back)))}`);
  check('omzunu ona çeviren yerinde kalır; ağırlık sayılır', out(turned) < 0.5 * out(run.now) && out(strong) > out(run.now) + 0.04 && out(weak) < out(run.now) - 0.04, `${m(out(turned))}; güçlü gelen ${m(out(strong))}, zayıf gelen ${m(out(weak))}`);
}

console.log('\n4. Omuz (D)');
{
  interface Blow { clean: boolean; down: boolean; off: number; /** the ball has gone in that very step or two */ lost: boolean; /** s until the man who has lost it has it again */ back: number }
  const blow = (o: Plot, at: number, ka: Keys, kb: Keys = along) => cases(8).flatMap((c): Blow[] => {
    const g = stage({ ...o, ...c }); let z = 0, off = 0, gone = -1, back = 9; for (let i = 0; i < 110; i++) { g.step(ka, (t) => { const [x, y] = kb(t); return [x, y, t >= at && t < at + 4]; }); const h = g.hits[0]; if (!h) { z = g.off(); continue; } if (g.t === h.t + 30) off = g.off() - z; if (gone < 0 && g.s.ball.owner !== g.a) gone = g.t; else if (gone >= 0 && back === 9 && g.s.ball.owner === g.a) back = (g.t - gone) * DT; }
    const h = g.hits[0]; return h ? [{ clean: h.s > 0.3, down: h.down, off, lost: gone >= 0 && gone <= h.t + 3, back }] : [];
  }), clean = (a: Blow[]) => share(a, (r) => r.clean), lost = (a: Blow[]) => share(a, (r) => r.lost), off = (a: Blow[]) => mean(a.map((r) => r.off)), RUN = { gap: 1.35 }, early: Keys = (t) => [1, t < 18 ? 1 : 0], late: Keys = (t) => [1, t >= 18 && t < 30 ? 1 : 0];
  const open = both(() => blow(RUN, 6, along)), timely = both(() => blow(RUN, 6, early)), slept = blow(RUN, 6, late), tight = blow({ gap: 0.9 }, 6, along), strong = blow({ ...RUN, power: [0.95, 1.1] }, 6, along), weak = blow({ ...RUN, power: [1.1, 0.95] }, 6, along), text = (a: Blow[]) => `temiz ${pc(clean(a))}, top gider ${pc(lost(a))}, savrulma ${m(off(a))}, ayağını yitirir ${pc(share(a, (r) => r.down))}`;
  for (const [n, a] of [['yarım adımdan', open.now], ['yapışıkken', tight], ['güçlü atar', strong], ['zayıf atar', weak], ['zamanında karşılanan, önce', timely.old], ['zamanında karşılanan', timely.now], ['geç karşılanan', slept]] as const) console.log(`       ${n.padEnd(28)} ${text(a)}`);
  check('temiz omuz eskisi gibi savurur, düşüren azdır', Math.abs(off(open.now) - off(open.old)) < 0.1 && clean(open.now) > 0.9 && share(open.now, (r) => r.down) < 0.2, `${m(off(open.old))} → ${m(off(open.now))}, ayağını yitiren ${pc(share(open.now, (r) => r.down))}`); check('yarım adımlık hız asılmaktan iyidir, güç de görülür', off(open.now) > off(tight) + 0.4 && off(strong) > off(weak) + 0.3, `${m(off(open.now))} / ${m(off(tight))}, güçlü ${m(off(strong))}, zayıf ${m(off(weak))}`);
  check('zamanında omuz çeviren baskıyı karşılar, geç kalan karşılayamaz', clean(timely.now) < 0.5 && lost(timely.now) < 0.6 * lost(timely.old) && !timely.now.some((r) => r.down) && clean(slept) > 0.9, `temiz ${pc(clean(timely.old))} → ${pc(clean(timely.now))}, top gider ${pc(lost(timely.old))} → ${pc(lost(timely.now))}, geç kalana temiz ${pc(clean(slept))}`);
  // the same men with their feet: whoever has just won the ball keeps it for a moment
  const poke = (lead: number, gap: number, come: [number, number]) => cases(8).flatMap((c) => { const g = stage({ v: 5, lead, gap, come, feet: true, ...c }); let won = -1, back = 9; for (let i = 0; i < 130; i++) { const x = (g.a.x - g.b.x), z = (g.b.z - g.a.z) * -c.side, l = Math.max(1, hyp(x, z)); g.step(along, (t) => [x / l, z / l, t % 12 < 3 && g.air() < 1.9]); if (won < 0 && g.s.events.some((e) => e.e === 'steal' && e.p === g.b)) won = g.t; else if (won >= 0 && back === 9 && g.s.ball.owner === g.a) back = (g.t - won) * DT; } return won < 0 ? [] : [back]; }), taken = [...poke(2.6, 0.5, [-2, 0]), ...poke(1.6, 1.6, [2, 2])], knocked = open.now.filter((r) => r.lost).map((r) => r.back);
  check('ayakla ya da omuzla kaybedilen top hemen geri gelmez', taken.length > 40 && share(taken, (t) => t < 0.5) < 0.05 && share(knocked, (t) => t < 0.5) < 0.05, `yarım saniyede geri: ayak ${pc(share(taken, (t) => t < 0.5))} (${taken.length}), omuz ${pc(share(knocked, (t) => t < 0.5))} (${knocked.length})`);
}

console.log('\n5. Ayna, tekrar, eşitlik');
{
  const tap: Keys = (t) => [1, t > 30 ? 1 : 0, t >= 8 && t < 12], plots: [string, Plot, Keys, Keys][] = [['ikisi yaslı', { power: [0.97, 1.04] }, into, into], ['b yaslı', { power: [0.95, 1.1] }, along, into], ['arkadan', { gap: 0.3, lead: -1, speed: [0.97, 1.05] }, along, along], ['hızla gelen', { gap: 1.3, come: [7.5, 3.5] }, along, into], ['omuz', { gap: 1.35 }, along, tap], ['karşılanan omuz', { gap: 1.35 }, (t) => [1, t < 18 ? 1 : 0], tap]];
  /** until somebody has the ball: a ball at his feet starts on one of them, so left is only like right without it */
  const path = (o: Plot, ka: Keys, kb: Keys) => { const u = o.turn ? -1 : 1, k = o.side ?? 1, g = stage({ even: true, loose: true, ...o }), out: number[] = []; for (let i = 0; i < 150 && !g.s.ball.owner; i++) { g.step(ka, kb); for (const p of [g.a, g.b]) out.push(p.x * u, p.z * u * k, p.rub.poise, p.rub.grip, p.state === 'move' ? 0 : 1); } return out; };
  let worst = 0, long = 999, first = ''; for (const [n, o, ka, kb] of plots) { const x = path(o, ka, kb); long = Math.min(long, x.length / 10); for (const q of [{}, { side: -1 }, { swap: true }, { turn: true }, { side: -1, swap: true, turn: true }] as Plot[]) { const y = path({ ...o, ...q }, ka, kb), d = x.length === y.length ? Math.max(...x.map((v, i) => Math.abs(v - y[i]))) : 9; if (d > worst) { worst = d; first = `${n} ${JSON.stringify(q)}`; } } }
  check('aynı oklar aynı biter: tekrar, ayna, iki takım, iki yön', worst < 1e-6 && long > 40, `${plots.length * 5} deneme, sapma ${worst.toExponential(0)}${worst < 1e-6 ? '' : ` (${first})`}, en az ${long} adım`);
  const most = [0.45, 0.62, 0.76, 0.95, 1].map((difficulty) => { const s = new Sim({ half: 60, difficulty, seed: 1, human: true }, [0.8, 0.8]), [p, q] = [s.ps[7], s.ps[18]]; for (const k of [p, q]) k.power = 1; return s.clinch.weight(q, 0) / s.clinch.weight(p, 0); }); check('bilgisayarın omzunda hiçbir zorlukta insandan fazlası yok', Math.max(...most) <= 1 && most.every((x, i) => !i || x >= most[i - 1]), most.map((x) => x.toFixed(2)).join(' ≤ '));
}

// ------------------------------------------------------------------ 6. matches
/** somebody at the keyboard: runs, passes, shoots, leans on the man with the ball and taps D beside him. Decides every fifth of a second */
function hand(seed: number) {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 30, n = 0; return (s: Sim, p: Pl, team: Side) => {
    const b = s.ball, own = b.owner === p, set = s.set?.taker === p, d = s.dir[team], dg = hyp(s.goalX(team) - p.x, p.z), o = b.owner && b.owner.team !== team ? b.owner : null, near = o ? hyp(o.x - p.x, o.z - p.z) : 9; wait--;
    if (n++ % 12 === 0) { let x = own || set ? d * 8 : (o ? o.x + o.vx * 0.3 : b.x + b.vx * 0.3) - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.15) + (R.next() - 0.5) * 6 : (o ? o.z + o.vz * 0.3 : b.z + b.vz * 0.3) - p.z; if (o && near < 1.9) { x = o.vx + (o.x - p.x) * 1.5; z = o.vz + (o.z - p.z) * 1.5; } const a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4), go = hyp(x, z) > 0.4; I.mx = go ? Math.cos(a) : 0; I.mz = go ? Math.sin(a) : 0; I.sprint = R.chance(0.85); }
    if (!key && wait < 0) { const press = (k: BtnName, t: number) => { key = k; left = t; wait = t + 14; }; if (set) press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(5, 22)); else if (own && dg < 22) press('shoot', R.int(16, 38)); else if (own && s.space(p.x, p.z, 1 - team) < 2.4 && R.chance(0.03)) press(R.pick(['pass', 'pass', 'through']), R.int(4, 16)); else if (o && near < 1.55 && R.chance(0.16)) press('tackle', R.chance(0.75) ? 5 : 40); else if (o && near < 3 && R.chance(0.01)) press('tackle', 34); }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], on = key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; } return I;
  };
}
/** s one is right behind the other, every time they did that at a stretch; s they are really shoulder to shoulder; who gives way, how many of them from behind; who loses his feet by it; the person's man on KOLAY; the ball taken man against man and back within 0.7 s */
interface Tally { stuck: number; rows: number[]; beside: number; gave: number; spine: number; feet: number; mine: number; hits: number; clean: number; taken: number; back: number; fouls: number; cards: number; downs: number; goals: number; ms: number; steps: number }
function matches(difficulty: number, seats: readonly Side[] | null): Tally {
  const T: Tally = { stuck: 0, rows: [], beside: 0, gave: 0, spine: 0, feet: 0, mine: 0, hits: 0, clean: 0, taken: 0, back: 0, fouls: 0, cards: 0, downs: 0, goals: 0, ms: 0, steps: 0 };
  for (let i = 0; i < MATCHES; i++) {
    const s = new Sim({ half: 110, difficulty, seed: 41000 + i, human: !!seats, style: STYLES[1 + (i % 4)], seats: seats ?? undefined }, [0.8, 0.82]), H = [hand(70 + i), hand(170 + i)], none = newInput(), K = s.clinch as any, give = K.give.bind(K), barge = K.barge.bind(K), row = new Map<number, number>(), state = s.ps.map((p) => p.state); let had: Pl | null = null, from: Pl | null = null, at = -9;
    K.give = (w: Pl, y: Pl, ...r: number[]) => { T.gave++; if (front(w) > 0.75) T.spine++; give(w, y, ...r); if (y.state === 'down') { T.feet++; if (s.manned(y.team)) T.mine++; } }; K.barge = (p: Pl, o: Pl) => { const n = s.events.length; barge(p, o); T.hits++; if (s.events.slice(n).some((e) => e.e === 'tackle' && e.s > 0.3)) T.clean++; };
    s.setPhase('kickoff'); for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) {
      const I = seats ? s.people.all.map((c, k) => H[k](s, c.man, c.team)) : none, t0 = performance.now(); s.step(DT, I); T.ms += performance.now() - t0; T.steps++; for (const e of s.events) if (e.e === 'foul') T.fouls++; s.events.length = 0;
      s.ps.forEach((p, k) => { if (p.state === 'down' && state[k] !== 'down') T.downs++; state[k] = p.state; if (p.team) return; const on = s.phase === 'play' && p.rub.foe && p.rub.press > 0.3 && hyp(p.vx, p.vz) > 3, line = on && Math.abs(front(p)) > 0.75; if (line) { T.stuck += DT; row.set(k, (row.get(k) ?? 0) + DT); } else { if (on) T.beside += DT; const r = row.get(k); if (r) { T.rows.push(r); row.delete(k); } } });
      const o = s.ball.owner; if (s.phase !== 'play') had = from = null; else if (o && o !== had) { if (o === from && s.now - at < 0.7) T.back++; from = null; if (had && had.team !== o.team && hyp(had.x - o.x, had.z - o.z) < 2.2) { T.taken++; from = had; at = s.now; } had = o; }
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    } T.goals += s.score[0] + s.score[1]; T.cards += s.stats.cards[0] + s.stats.cards[1];
  } return T;
}
{
  console.log(`\n6. Maçlar (${MATCHES}'er, maç başına, önce → sonra)`); const rows: [string, number, readonly Side[] | null][] = [['KOLAY', 0.45, [0]], ['ORTA', 0.76, [0]], ['ZOR', 0.95, [0]], ['2 KİŞİ', 0.76, [0, 1]], ['CPU', 0.76, null]], all = rows.map(([name, level, seats]) => {
    const T = both(() => matches(level, seats)), per = (f: (t: Tally) => number, n = 1) => `${(f(T.old) / MATCHES).toFixed(n)} → ${(f(T.now) / MATCHES).toFixed(n)}`, long = (t: Tally) => t.rows.filter((x) => x > 0.8).length;
    console.log(`  ${name.padEnd(7)} omuz omuza ${per((t) => t.beside)} s, arka arkaya ${per((t) => t.stuck)} s (0.8 s'den uzun ${per(long)}, en uzun ${pick(T.old.rows, 1).toFixed(2)} → ${pick(T.now.rows, 1).toFixed(2)}), yandan denge kaybı ${per((t) => t.gave - t.spine)}, sırttan ${per((t) => t.spine)}, itişte ayağını yitiren ${per((t) => t.feet)}, D omzu ${per((t) => t.hits)} (temiz ${per((t) => t.clean)}), ikili mücadelede el değiştiren ${per((t) => t.taken)}, 0.7 s'de geri ${per((t) => t.back)}, faul ${per((t) => t.fouls)}, kart ${per((t) => t.cards)}, düşen/sendeleyen ${per((t) => t.downs)}, gol ${per((t) => t.goals)}, adım ${((1000 * T.old.ms) / T.old.steps).toFixed(0)} → ${((1000 * T.now.ms) / T.now.steps).toFixed(0)} µs`); return T;
  }), sum = (f: (t: Tally) => number) => ({ old: all.reduce((x, t) => x + f(t.old), 0), now: all.reduce((x, t) => x + f(t.now), 0) }), n = MATCHES * rows.length, line = ({ old, now }: { old: number; now: number }) => `maç başına ${(old / n).toFixed(2)} → ${(now / n).toFixed(2)}`;
  const stuck = sum((t) => t.stuck), long = sum((t) => t.rows.filter((x) => x > 0.8).length), spine = sum((t) => t.spine), beside = sum((t) => t.beside), side = sum((t) => t.gave - t.spine), taken = sum((t) => t.taken), back = sum((t) => t.back), cost = sum((t) => t.ms / t.steps);
  check('arka arkaya yapışma azalır, uzunu kaybolur', stuck.now < 0.75 * stuck.old && long.now < 0.4 * long.old, `${line(stuck)} s, 0.8 s'den uzun ${line(long)}`); check('omuz omuza mücadele kaybolmaz', beside.now > 0.8 * beside.old, `${line(beside)} s`); check('kapılan top hemen geri gitmez', back.now / taken.now < 0.06, `0.7 s içinde ${pc(back.old / taken.old)} → ${pc(back.now / taken.now)}`); check('KOLAY itişle oyuncunun ayağını yerden kesmez', all[0].now.mine === 0, `${all[0].now.mine}`); check('adımın bedeli artmaz', cost.now < 1.35 * cost.old, `${((1000 * cost.old) / rows.length).toFixed(0)} → ${((1000 * cost.now) / rows.length).toFixed(0)} µs`);
  const judge = MATCHES >= JUDGED ? check : (what: string, _ok: boolean, value: string) => console.log(`   -   ${what.padEnd(66)} ${value} (az maç, yargılanmaz)`), fouls = sum((t) => t.fouls), cards = sum((t) => t.cards), downs = sum((t) => t.downs);
  judge('dengesini yandan yitiren eksilmez, sırttan itilen azalır', side.now > 0.8 * side.old && spine.now < 0.5 * spine.old, `yandan ${line(side)}, sırttan ${line(spine)}`); judge('faul ve kart artmaz', fouls.now < 1.1 * fouls.old && cards.now < 1.2 * cards.old, `faul ${line(fouls)}, kart ${line(cards)}`); judge('düşme ve sendeleme sıradanlaşmaz', downs.now < 1.15 * downs.old, line(downs));
}
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken) process.exit(1);
