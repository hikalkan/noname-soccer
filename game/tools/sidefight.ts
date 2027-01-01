// node tools/sidefight.ts [matches per row] - side by side at full speed: when does a shoulder win the ball, and what can the man with the ball do about it?
// Short scenes with real arrows, E and D, both men are played by people unless a line says otherwise; then whole matches.
// 1. pace, muscle and the foot he stands on: all three count, none of them decides alone
// 2. the same heavy shoulder on the wrong foot, and every way out of it: cut away first, let go of E, turn into it in time
// 3. he closes the angle, chest towards the runner: a shoulder; where the ball is nearer than the man it stays a matter for the boot, and a standing man is left alone
// 4. after wrestling: who is already giving way loses the ball to a push, nobody falls over it; a light forward or midfielder can shield the ball
// 5. mirrored, teams swapped, the other way up the pitch: all the same
// 6. matches: shoulders, balls won, staggers, falls, fouls, cards, time in play
// "önce" is measured in the same run: with the numbers of `OLD` everything is as it was before this round. Every limit is checked; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { SWING, read } from '../src/game/ai.ts';
import type { Side } from '../src/game/people.ts';
import { RUB } from '../src/game/shoulder.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 24), DT = 1 / 60, hyp = Math.hypot, started = Date.now(), SIDES = [1, -1] as const, PH = [0.02, 0.14, 0.27, 0.39, 0.52, 0.64, 0.77, 0.89];
const NOW = { rub: { ...RUB }, swing: { ...SWING } }, OLD = { rub: { ...RUB, ANGLE: RUB.BESIDE, SQUARES: 0, TURNED: 0, TIPS: 0, SHOVE: 0, DRAGS: 1, HIDDEN: 0 }, swing: { ...SWING, OFTEN: 0 } };
const use = (k: typeof NOW) => { Object.assign(RUB, k.rub); Object.assign(SWING, k.swing); };
/** the same thing as it was before and now */
const both = <T>(f: () => T): { old: T; now: T } => { use(OLD); const old = f(); use(NOW); return { old, now: f() }; };
let broken = 0; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(64)} ${value}`); };
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1), share = <T>(a: T[], f: (x: T) => boolean) => a.filter(f).length / (a.length || 1), pc = (x: number) => `%${(100 * x).toFixed(x && x < 0.1 ? 1 : 0)}`;

// ------------------------------------------------------------------ a stage for two
/** what one of them holds down in step t: arrows along the pitch and towards the other one, E, D */
type Keys = (t: number) => { x: number; z: number; e?: boolean; d?: boolean };
interface Plot {
  /** m/s of the runner */ v?: number; /** m between them, and m the other one is in front */ gap?: number; lead?: number; side?: 1 | -1; ph?: number; seed?: number;
  /** muscle of the runner and of the other one; without it both are what the squad says */ power?: [number, number];
  /** m/s of the other one along the pitch and towards the runner */ come?: [number, number];
  /** who they are, shirt by shirt */ men?: [number, number];
  /** the runner plays for the second team; up the pitch the other way; nobody has the ball; the dice always fall in the middle; boots may go for the ball too */ swap?: boolean; turn?: boolean; loose?: boolean; even?: boolean; feet?: boolean;
}
/** one shoulder that has landed: `foot` = he stood on the wrong one, 0..1; `lost` = the ball was gone in that very step or two; `won` = the one who has thrown it had it within 1.2 s */
interface Hit { foot: number; clean: boolean; trips: boolean; lies: boolean; foul: boolean; lost: boolean; won: boolean }
const runs: Keys = () => ({ x: 1, z: 0, e: true }), leans: Keys = () => ({ x: 1, z: 1, e: true });
/** D is tapped in step `at` */
const taps = (at: number, k: Keys = runs): Keys => (t) => ({ ...k(t), d: t >= at && t < at + 4 });

/** `a` runs up the pitch with the ball, `b` is beside him */
function stage(o: Plot) {
  const s = new Sim({ half: 600, difficulty: 0.76, seed: o.seed ?? 7, human: true, seats: [0, 1] }, [0.8, 0.8]), u = o.turn ? -1 : 1, side = o.side ?? 1, v = o.v ?? 8, [i, j] = o.men ?? [7, 7], a = s.ps[o.swap ? 11 + i : i], b = s.ps[o.swap ? j : 11 + j], I = [newInput(), newInput()], K = s.clinch as any;
  s.phase = 'play'; s.set = null; s.now = 20; s.dir = (a.team ? -u : u) > 0 ? [1, -1] : [-1, 1]; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; }
  for (const p of [a, b]) Object.assign(p, { vx: v * u, vz: 0, face: (Math.PI / 2) * u, think: 9, ph: ((o.ph ?? 0.3) + (side > 0 ? 0 : 0.5)) % 1 }); b.ph = (b.ph + 0.25) % 1; if (!o.men) for (const p of [a, b]) Object.assign(p, { power: 1, speed: 1, skill: 0.8 }); if (o.power) [a.power, b.power] = o.power;
  a.x = -25 * u; a.z = 0; b.x = (-25 + (o.lead ?? 0)) * u; b.z = -(o.gap ?? 1.35) * side * u; if (o.come) { b.vx = o.come[0] * u; b.vz = o.come[1] * side * u; b.face = Math.atan2(b.vx, b.vz); }
  for (const c of s.people.all) c.man = c.team === a.team ? a : b; if (o.loose) { s.putBall(a.x + 4 * u, b.z / 2); s.ball.vx = 11 * u; } else { s.putBall(a.x + 0.6 * u, 0); s.gain(a); a.ownT = 1; } s.sinceKick = 2; read(s);
  if (o.even) { s.rng.range = (x, y) => (x + y) / 2; s.rng.chance = (p) => p >= 0.5; s.rng.next = () => 0.5; } const tackle = s.tackle.bind(s); if (!o.feet) s.tackle = (p, shoulder = true) => { if (shoulder) tackle(p); };
  const hits: (Hit & { t: number; p: Pl })[] = [], barge = K.barge.bind(K); let t = 0; K.barge = (p: Pl, q: Pl) => {
    const d = hyp(q.x - p.x, q.z - p.z), foot = K.foot(q, (q.x - p.x) / d, (q.z - p.z) / d), n = s.events.length; barge(p, q); const E = s.events.slice(n), down = q.state === 'down', trips = down && /^(stumble|trip)/.test(q.clip);
    hits.push({ t, p, foot, clean: E.some((e) => e.e === 'tackle' && e.s > 0.3), trips, lies: down && !trips, foul: E.some((e) => e.e === 'foul'), lost: false, won: false });
  };
  return { s, a, b, hits, get t() { return t; }, step(ka: Keys, kb: Keys) {
    for (const [p, keys, to] of [[a, ka, -1], [b, kb, 1]] as const) { const k = keys(t), l = Math.max(1, hyp(k.x, k.z)), J = I[p.team], q = J.tackle, d = !!k.d; J.mx = (k.x / l) * u; J.mz = (k.z / l) * to * side * u; J.sprint = !!k.e; q.pressed = d && !q.down; q.released = !d && q.down; q.t = d ? (q.down ? q.t + DT : 0) : q.t; q.down = d; }
    s.events.length = 0; s.step(DT, I); t++;
  } };
}
/** both sides, every step of the run, other dice */
const cases = (n: number) => SIDES.flatMap((side) => PH.flatMap((ph, k) => Array.from({ length: n }, (_, i) => ({ side, ph, seed: 1000 + i * 977 + k * 131 + (side > 0 ? 0 : 57) }))));
/** the first shoulder of every scene; `lands` = share of the scenes in which there was one, `taken` = share of them in which the other man has got the ball, by a shoulder or not. A ball that runs loose they both go for */
function blows(o: Plot, ka: Keys, kb: Keys, n = 12) {
  let taken = 0; const all = cases(n), hits = all.flatMap((c): Hit[] => {
    const g = stage({ ...o, ...c }), b = g.s.ball, after = (p: Pl, k: Keys, to: 1 | -1): Keys => (t) => (b.owner ? k(t) : { x: b.x + b.vx * 0.3 - p.x, z: (b.z + b.vz * 0.3 - p.z) * to * c.side, e: true }); let has = false;
    while (g.t < 80 || (g.hits[0] && g.t < g.hits[0].t + 72)) { g.step(after(g.a, ka, -1), after(g.b, kb, 1)); if (b.owner === g.b) has = true; const h = g.hits[0]; if (!h) continue; if (b.owner !== g.a && g.t <= h.t + 3) h.lost = true; if (b.owner === g.b) h.won = true; }
    if (has) taken++; return g.hits.slice(0, 1);
  }); return Object.assign(hits, { lands: hits.length / all.length, taken: taken / all.length });
}
const clean = (a: Hit[]) => share(a, (h) => h.clean), lost = (a: Hit[]) => share(a, (h) => h.lost), won = (a: Hit[]) => share(a, (h) => h.won), lies = (a: Hit[]) => share(a, (h) => h.lies), down = (a: Hit[]) => share(a, (h) => h.trips || h.lies), wrong = (a: Hit[]) => a.filter((h) => h.foot > 0.5), free = (a: Hit[]) => a.filter((h) => h.foot < 0.15);
const say = (name: string, { old, now }: { old: Hit[]; now: Hit[] }) => console.log(`       ${name.padEnd(36)} ${String(now.length).padStart(3)} omuz  ${([['temiz', clean], ['top gider', lost], ['topu alır', won], ['ayağını yitirir', down], ['düşer', lies]] as const).map(([k, f]) => `${k} ${pc(f(old))} → ${pc(f(now))}`.padEnd(k.length + 14)).join(' ')}`);

console.log('1. Hız, ağırlık, ayak (iki kişi, yarım adımdan D)');
{
  const MEN: [string, [number, number]][] = [['hafif ağıra', [1.1, 0.95]], ['eşit', [1, 1]], ['ağır hafife', [0.95, 1.1]]], row = (v: number) => MEN.map(([name, power]) => { const r = both(() => blows({ v, power }, runs, taps(6), 24)); say(`${v} m/s, ${name}, ters ayağında`, { old: wrong(r.old), now: wrong(r.now) }); say(`${v} m/s, ${name}, ayağı boşta`, { old: free(r.old), now: free(r.now) }); return r; }), slow = row(5), mid = row(6.5), fast = row(8), [light, even, heavy] = fast;
  check('ters ayak belirgin üstünlüktür', down(wrong(even.now)) > 0.25 && down(wrong(even.now)) > 4 * down(free(even.now)), `ayağını yitiren ${pc(down(wrong(even.old)))} → ${pc(down(wrong(even.now)))}, ayağı boşta ${pc(down(free(even.now)))}`);
  check('iri ve hızlı yüklenen daha çok kazanır', down(heavy.now) > down(even.now) + 0.1 && down(light.now) < 0.5 * down(even.now), `ayağını yitiren: ağır ${pc(down(heavy.now))}, eşit ${pc(down(even.now))}, hafif ${pc(down(light.now))}`);
  check('nadirdir: eşitler çoğunlukla ayakta kalır', down(even.now) > 0.06 && down(even.now) < 0.2, `${pc(down(even.old))} → ${pc(down(even.now))}`);
  check('ağır olan her zaman kazanmaz', won(wrong(light.now)) > 0.4 && won(free(heavy.now)) < 0.85, `ters ayağındaki ağırdan top alan hafif ${pc(won(wrong(light.now)))}, ayağı boştaki hafiften alan ağır ${pc(won(free(heavy.now)))}`);
  check('yavaş koşan çime pek düşmez', lies(slow[1].now) < 0.03 && [slow, mid, fast].every((r, i) => !i || lies(r[2].now) > lies(slow[2].now)), `eşit 5 m/s ${pc(lies(slow[1].now))}; ağır hafife 5 m/s ${pc(lies(slow[2].now))}, 6.5 m/s ${pc(lies(mid[2].now))}, 8 m/s ${pc(lies(heavy.now))}`);
  check('savrulanın topu yolunda kalır, vuran alır', won(even.now) > won(even.old) + 0.2 && won(even.now) < 0.8, `eşitlerde top gider ${pc(lost(even.old))} → ${pc(lost(even.now))}, topu alır ${pc(won(even.old))} → ${pc(won(even.now))}`);
}

console.log('\n2. Kurtulmak (ağır olan hafife, 8 m/s, D 0.1 s sonra)');
{
  const HEAVY: Plot = { power: [0.95, 1.1] }, ways: [string, Keys][] = [['düz koşar', runs], ['önceden ters yana keser', () => ({ x: 1, z: -1, e: true })], ["E'yi bırakır, durur", () => ({ x: 0, z: 0 })], ["E'yi bırakır, koşar", () => ({ x: 1, z: 0 })], ['zamanında ona döner', (t) => ({ x: 1, z: t < 18 ? 1 : 0, e: true })], ['geç döner', (t) => ({ x: 1, z: t >= 18 && t < 30 ? 1 : 0, e: true })]];
  const [plain, cut, stop, ease, meets, late] = ways.map(([name, keys]) => { const r = both(() => blows(HEAVY, keys, taps(6))); say(name, r); return r.now; }), costs = (a: typeof plain) => lost(a) * a.lands, hurts = (a: typeof plain) => down(a) * a.lands;
  for (const [name, a] of [['önceden kesmek', cut], ['durmak', stop], ['zamanında dönmek', meets]] as const) check(`${name} kurtarır`, costs(a) < 0.6 * costs(plain) && hurts(a) < 0.1 * hurts(plain), `omuz isabet ${pc(a.lands)}, top gider ${pc(costs(plain))} → ${pc(costs(a))}, ayağını yitirir ${pc(hurts(plain))} → ${pc(hurts(a))}`);
  check("E'yi bırakmak ayakta tutar", costs(ease) < costs(plain) && hurts(ease) < 0.3 * hurts(plain), `top gider ${pc(costs(plain))} → ${pc(costs(ease))}, ayağını yitirir ${pc(hurts(plain))} → ${pc(hurts(ease))}`); check('geç dönmek kurtarmaz', clean(late) > 0.9, `temiz ${pc(clean(late))}`);
}

console.log('\n3. Açı kapatan (göğsü koşana dönük)');
{
  /** he comes at him with 7 m/s and that many degrees; when he taps D he is `gap` m beside him, `lead` m in front of the place from which he gets there level with him */
  const shut = (deg: number, { lead = 0, gap = 1.35, v = 7, ka = runs } = {}) => { const w = (deg * Math.PI) / 180, come: [number, number] = [7 * Math.cos(w), 7 * Math.sin(w)], T = 11 * DT; return blows({ v, come, lead: lead - (come[0] - v) * T, gap: gap + come[1] * 6 * DT, feet: true }, ka, taps(6, (t) => (t < 14 ? { x: come[0], z: come[1], e: true } : runs(t)))); };
  const rows = [45, 60, 67, 75, 85].map((deg) => { const r = both(() => shut(deg)); say(`${deg}°`, r); return r; }), old = rows.flatMap((r) => r.old), now = rows.flatMap((r) => r.now), lands = (k: 'old' | 'now') => mean(rows.map((r) => r[k].lands)), taken = (k: 'old' | 'now') => mean(rows.map((r) => r[k].taken));
  check('açı kapatan da omuz atabilir', rows.every((r) => r.now.lands > 0.8) && lands('now') > 1.3 * lands('old') && clean(now) > 0.6 && won(now) > 0.45 && Math.abs(taken('now') - taken('old')) < 0.1, `isabet ${pc(lands('old'))} → ${pc(lands('now'))}, temiz ${pc(clean(now))}, topu alır ${pc(won(old))} → ${pc(won(now))}, ayakla ya da omuzla sonunda onda ${pc(taken('old'))} → ${pc(taken('now'))}`); check('açılı omuz yere sermez, faul de değildir', down(now) < 0.15 && share(now, (h) => h.foul) < 0.05, `ayağını yitirir ${pc(down(old))} → ${pc(down(now))}, faul ${pc(share(now, (h) => h.foul))}`);
  const ball = shut(85, { lead: 0.4, gap: 0.95 }), still = both(() => shut(85, { v: 0, ka: () => ({ x: 0, z: 0 }) })); say('durana, 85°', still);
  check('top daha yakınsa omuz değil ayak', ball.lands < 0.1 && ball.taken > 0.4, `omuz ${pc(ball.lands)}, ayakla alınan ${pc(ball.taken)}`); check('duran adama karşı bir şey kazandırmaz', still.now.lands <= still.old.lands && won(still.now) <= won(still.old) + 0.05 && down(still.now) === 0, `topu alır ${pc(won(still.old))} → ${pc(won(still.now))}`);
}

console.log('\n4. İtişmeden sonra, topu saklamak');
{
  /** they lean on each other for 0.4 s, then D. `glued` = without any of that */
  const push = (power: [number, number], ka: Keys, at = 26) => both(() => blows({ gap: 0.95, power }, ka, taps(at, at > 6 ? leans : runs))), strong = push([0.96, 1.06], runs), equal = push([1, 1], runs), weak = push([1.06, 0.96], runs), held = push([1, 1], leans), glued = push([1, 1], runs, 6); for (const [name, r] of [['güçlü yaslanıp dürter', strong], ['eşit yaslanıp dürter', equal], ['zayıf yaslanıp dürter', weak], ['karşı yaslanana', held], ['yaslanmadan, yapışık', glued]] as const) say(name, r);
  check('itişmeyi kazanan dürtüp topu alır', lost(strong.now) > lost(strong.old) && lost(strong.now) > lost(weak.now) + 0.1, `top gider ${pc(lost(strong.old))} → ${pc(lost(strong.now))}, zayıf ${pc(lost(weak.old))} → ${pc(lost(weak.now))}`); check('dürtmek ayağından etmez', [strong, equal, weak].every((r) => down(r.now) <= down(r.old) + 0.01), `${pc(down(strong.old))} → ${pc(down(strong.now))}`);
  check('karşı yaslanan dayanır, asılmak yetmez', lost(held.now) < 0.5 * lost(equal.now) && lost(glued.now) < lost(equal.now), `karşı yaslanan ${pc(lost(held.now))}, yapışık ${pc(lost(glued.now))}, yaslanıp dürten ${pc(lost(equal.now))}`);
  // men of the squad as they are: who has the ball, how long does he keep it against a back who leans on him and taps D again and again?
  const squad = new Sim({ half: 60, difficulty: 0.76, seed: 1, human: true }, [0.8, 0.8]).ps.slice(0, 11), who = (role: string) => squad.filter((p) => p.role === role).map((p) => p.idx), backs = who('DF'), nags: Keys = (t) => ({ x: 1, z: 1, e: true, d: t > 20 && t % 45 < 4 });
  for (const [name, role] of [['orta oyuncu', 'MF'], ['forvet', 'FW']] as const) {
    const keeps = (ka: Keys) => mean(who(role).flatMap((i, k) => cases(12).map((c) => { const g = stage({ gap: 1.1, v: 7.5, men: [i, backs[k % backs.length]], ...c }); while (g.t < 150 && g.s.ball.owner === g.a) g.step(ka, nags); return +(g.t >= 150); }))), run = both(() => keeps(runs)), lean = both(() => keeps(leans)); check(`${name} yaslanınca topu saklar`, lean.now > run.now + 0.15 && lean.now >= lean.old, `2.5 s sonra hâlâ onda: düz koşan ${pc(run.old)} → ${pc(run.now)}, yaslanan ${pc(lean.old)} → ${pc(lean.now)}`);
  }
}

console.log('\n5. Ayna, iki takım, iki yön');
{
  const angled = taps(6, (t) => (t < 14 ? { x: 2.4, z: 6.6, e: true } : runs(t))), plots: [string, Plot, Keys, Keys][] = [['yarım adımdan', { power: [0.95, 1.1] }, runs, taps(8)], ['ters ayağına', { ph: 0.02 }, runs, taps(8)], ['açılı', { v: 7, come: [2.4, 6.6], lead: 0.84, gap: 2 }, runs, angled], ['itişmeden sonra', { gap: 0.95, power: [0.96, 1.06] }, runs, taps(26, leans)]];
  /** nobody has the ball: at a man's feet it lies on one side of him, and left would not be like right */
  const path = (o: Plot, ka: Keys, kb: Keys) => { const u = o.turn ? -1 : 1, k = o.side ?? 1, g = stage({ even: true, loose: true, ...o }), out: number[] = []; for (let i = 0; i < 80 && !g.s.ball.owner; i++) { g.step(ka, kb); for (const p of [g.a, g.b]) out.push(p.x * u, p.z * u * k, p.rub.poise, p.rub.grip, p.state === 'move' ? 0 : 1); } return { out, landed: g.hits.length > 0 }; };
  let worst = 0, first = '', landed = 0; for (const [name, o, ka, kb] of plots) { const x = path(o, ka, kb); landed += +x.landed; for (const q of [{}, { side: -1 }, { swap: true }, { turn: true }, { side: -1, swap: true, turn: true }] as Plot[]) { const y = path({ ...o, ...q }, ka, kb).out, d = x.out.length === y.length ? Math.max(...x.out.map((n, i) => Math.abs(n - y[i]))) : 9; if (d > worst) { worst = d; first = `${name} ${JSON.stringify(q)}`; } } }
  check('aynı oklar aynı biter', worst < 1e-6 && landed === plots.length, `${plots.length * 5} deneme, ${landed} omuz indi, sapma ${worst.toExponential(0)} ${worst < 1e-6 ? '' : first}`);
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
/** all of them in one match, or per match: shoulders, at an angle, clean, ball won within 1.2 s, he staggers, he falls, the same man again within ten seconds; fouls by a shoulder, all fouls, cards; s in play, s somebody lies on the grass; goals */
const COUNTS = ['omuz', 'açılı', 'temiz', 'topu alan', 'sendeler', 'düşer', 'yine düşer', 'omuz faulü', 'faul', 'kart', 'aktif s', 'yerde s', 'gol'] as const; type Tally = Record<(typeof COUNTS)[number], number>;
function matches(difficulty: number, seats: readonly Side[] | null): Tally {
  const T = Object.fromEntries(COUNTS.map((k) => [k, 0])) as Tally; for (let i = 0; i < MATCHES; i++) {
    const s = new Sim({ half: 110, difficulty, seed: 52000 + i, human: !!seats, style: STYLES[1 + (i % 4)], seats: seats ?? undefined }, [0.8, 0.82]), H = [hand(270 + i), hand(370 + i)], none = newInput(), K = s.clinch as any, barge = K.barge.bind(K), charge = K.charge.bind(K), angled = new Set<Pl>(), fell = new Map<Pl, number>(); let open: { team: Side; until: number }[] = [];
    K.charge = (p: Pl, o: Pl) => { const wide = Math.cos(p.face - o.face) < OLD.rub.BESIDE, ok = charge(p, o); if (ok) { if (wide) angled.add(p); else angled.delete(p); } return ok; };
    K.barge = (p: Pl, o: Pl) => {
      const had = s.ball.owner === o, n = s.events.length; barge(p, o); const E = s.events.slice(n); T.omuz++; if (angled.has(p)) T['açılı']++; if (E.some((e) => e.e === 'foul')) T['omuz faulü']++;
      if (E.some((e) => e.e === 'tackle' && e.s > 0.3)) { T.temiz++; if (had) open.push({ team: p.team, until: s.now + 1.2 }); } if (o.state === 'down') { T[/^(stumble|trip)/.test(o.clip) ? 'sendeler' : 'düşer']++; if (s.now - (fell.get(o) ?? -99) < 10) T['yine düşer']++; fell.set(o, s.now); }
    };
    s.setPhase('kickoff'); for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) {
      s.step(DT, seats ? s.people.all.map((c, k) => H[k](s, c.man, c.team)) : none); for (const e of s.events) if (e.e === 'foul') T.faul++; s.events.length = 0; const live = s.phase === 'play', o = s.ball.owner;
      if (live) { T['aktif s'] += DT; T['yerde s'] += DT * s.ps.filter((p) => !p.off && p.state === 'down').length; } open = open.filter((w) => { if (o?.team === w.team) T['topu alan']++; return live && o?.team !== w.team && s.now < w.until; });
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    } T.gol += s.score[0] + s.score[1]; T.kart += s.stats.cards[0] + s.stats.cards[1];
  } for (const k of COUNTS) T[k] /= MATCHES; return T;
}
{
  console.log(`\n6. Maçlar (${MATCHES}'er, maç başına, iki takım birlikte, önce → şimdi)`); const rows: [string, number, readonly Side[] | null][] = [['KOLAY', 0.45, [0]], ['ORTA', 0.76, [0]], ['ZOR', 0.95, [0]], ['2 KİŞİ', 0.76, [0, 1]], ['CPU', 0.76, null]];
  const all = rows.map(([name, level, seats]) => { const r = both(() => matches(level, seats)); console.log(`  ${name.padEnd(7)} ${COUNTS.map((k) => `${k} ${r.old[k].toFixed(k.endsWith(' s') ? 0 : 2)} → ${r.now[k].toFixed(k.endsWith(' s') ? 0 : 2)}`).join(', ')}`); return r; });
  const sum = (k: keyof Tally, a = all) => ({ old: mean(a.map((r) => r.old[k])), now: mean(a.map((r) => r.now[k])) }), text = ({ old, now }: { old: number; now: number }) => `${old.toFixed(2)} → ${now.toFixed(2)}`, solo = all.slice(0, 3), [hits, balls, falls, fouls, cards, live, lying, again] = [sum('temiz', solo), sum('topu alan', solo), sum('düşer'), sum('faul'), sum('kart'), sum('aktif s'), sum('yerde s'), sum('yine düşer')];
  check('tek kişi: temiz omuz ve onunla kazanılan top artar', hits.now > hits.old && balls.now > balls.old, `temiz ${text(hits)}, topu alan ${text(balls)}`); check('omuzla düşen olur, sıradanlaşmaz', falls.now > falls.old && all.every((r) => r.now['düşer'] < 1.3) && again.now < 0.1, `${text(falls)}, on saniyede yine ${text(again)}`);
  check('faul ve kart artmaz', fouls.now < 1.1 * fouls.old && cards.now < 1.2 * cards.old, `faul ${text(fouls)}, kart ${text(cards)}`); check('oyun akar', live.now > 0.98 * live.old && lying.now < 1.15 * lying.old, `aktif ${text(live)} s, yerde ${text(lying)} s`); check('KOLAY yumuşak kalır', all[0].now['düşer'] < 0.35, `düşen ${all[0].now['düşer'].toFixed(2)}`);
}
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken) process.exit(1);
