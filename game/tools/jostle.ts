// node --experimental-transform-types tools/jostle.ts - shoulder on shoulder without anybody throwing his: the hand that goes out, the first touch, the step or two the man on the ball holds, and what becomes of whoever gives way
// 1. two men side by side: how far he is moved, how he holds against it, what muscle, position, breath and a slow pace make of it
// 2. whoever has lost his balance: a step, a stagger or the grass, by the foot he stands on, his pace and the other man's weight. The same step ends the same way, left and right, in either team, up and down the pitch
// 3. two men who run into each other, from the side, at an angle, head on: nobody is catapulted, nobody ends up inside the other, and only a hard one takes one of them, never both, off his feet
// 4. the bodies: the hand is out before they touch, he leans in, is thrown the right way, and his boots stay where he has put them
// 5. a few short matches: how often it happens, and that hardly any of it is a foul
// Every limit is checked; the exit code is 1 when one of them is broken.
import { RUB } from '../src/game/shoulder.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';
import { read } from '../src/game/ai.ts';
import { Body, newCue } from '../src/player/body.ts';
import { CLIPS } from '../src/player/clips.ts';
import { Rig } from '../src/player/pose.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, started = Date.now(), SIDES = [1, -1] as const, PH = [0.02, 0.14, 0.27, 0.39, 0.52, 0.64, 0.77, 0.89];
let habit = 4711; Math.random = () => (habit = (habit * 16807) % 2147483647) / 2147483647;      // the bodies have personal habits: the same ones every time
let broken = 0; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(66)} ${value}`); };
const top = (a: number[]) => Math.max(-99, ...a), low = (a: number[]) => Math.min(99, ...a), mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1), share = <T>(a: T[], f: (x: T) => boolean) => a.filter(f).length / (a.length || 1), pc = (x: number) => `%${Math.round(100 * x)}`, m = (x: number) => `${x.toFixed(2)} m`, sec = (x: number) => `${x.toFixed(2)} s`;
const staggers = (p: Pl) => p.state === 'down' && /^(stumble|trip)/.test(p.clip), lies = (p: Pl) => p.state === 'down' && !staggers(p);

// ------------------------------------------------------------------ a stage for two
type Drive = (me: Pl, he: Pl) => [number, number];
interface Plot { /** m/s */ v?: number; gap?: number; lead?: number; side?: 1 | -1; ph?: number; /** the step of the other man, seen from his */ off?: number; power?: [number, number]; ball?: 'a' | 'none'; /** what is left of their breath */ wind?: [number, number]; swap?: boolean; turn?: boolean; human?: boolean; difficulty?: number; /** speeds of the other man, along and towards the first one */ come?: [number, number] }
const straight: Drive = () => [1, 0], into: Drive = (me, he) => [1, Math.sign(he.z - me.z) * Math.sign(me.vx || 1) || 1], nowhere: Drive = () => [0, 0];
/** `a` runs up the pitch, `b` is beside him; nothing is left to chance, and nobody does anything but run and lean */
function stage(o: Plot = {}) {
  const s = new Sim({ half: 600, difficulty: o.difficulty ?? 0.76, seed: 7, human: o.human ?? false }, [0.8, 0.8]), u = o.turn ? -1 : 1, side = o.side ?? 1, v = o.v ?? 8, a = s.ps[o.swap ? 18 : 7], b = s.ps[o.swap ? 7 : 18], K = s.clinch as any;
  s.phase = 'play'; s.set = null; s.now = 20; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } s.dir = (a.team ? -u : u) > 0 ? [1, -1] : [-1, 1];
  for (const p of [a, b]) Object.assign(p, { power: 1, speed: v / 8.2, skill: 0.8, vx: v * u, vz: 0, face: (Math.PI / 2) * u, think: 9, ph: ((o.ph ?? 0.3) + (side > 0 ? 0 : 0.5)) % 1 }); if (o.power) [a.power, b.power] = o.power; b.ph = (b.ph + (o.off ?? 0)) % 1; if (o.wind) [K.wind[a.id], K.wind[b.id]] = o.wind;
  a.x = -20 * u; a.z = 0; b.x = (-20 + (o.lead ?? 0)) * u; b.z = -(o.gap ?? 1) * side * u; if (o.come) { b.vx = o.come[0] * u; b.vz = o.come[1] * side * u; b.face = Math.atan2(b.vx, b.vz); } s.ctrl = a.team ? b : a;
  if (o.ball === 'none') { s.putBall(-15.5 * u, b.z / 2); s.ball.vx = 12 * u; } else { s.putBall(a.x + 0.6 * u, a.z); s.gain(a); a.ownT = 1; } s.sinceKick = 2; read(s);
  s.rng.range = (x, y) => (x + y) / 2; s.rng.chance = (p) => p >= 0.5; s.rng.next = () => 0.5; s.tackle = s.slide = s.startKick = () => {}; s.skill = () => false; K.charge = () => false;
  let A: Drive = straight, B: Drive = straight, t = 0; const guide = K.guide.bind(K), give = K.give.bind(K), gave: { t: number; /** who has given way, and who has made him */ y: Pl; w: Pl; /** he is thrown to his own left */ left: boolean; /** and that is away from where the other one was at the beginning: they may have changed sides by then */ out: boolean; end: 'adım' | 'sendeler' | 'düşer'; foul: boolean; clip: string }[] = [], steer = (p: Pl, [x, z]: [number, number]) => { const l = Math.max(1, hyp(x, z)); p.wx = (x / l) * u; p.wz = (z / l) * u; p.run = true; p.shuffle = false; };
  K.guide = (dt: number) => { steer(a, A(a, b)); steer(b, B(b, a)); guide(dt); };
  K.give = (w: Pl, y: Pl, nx: number, nz: number, e: number) => { const n = s.events.length, left = nx * Math.cos(y.face) - nz * Math.sin(y.face) > 0; give(w, y, nx, nz, e); gave.push({ t, y, w, left, out: nz * side * u > 0 === (y === a), end: lies(y) ? 'düşer' : staggers(y) ? 'sendeler' : 'adım', foul: s.events.slice(n).some((q) => q.e === 'foul'), clip: y.clip }); };
  const g = { s, a, b, u, side, gave, air: () => hyp(a.x - b.x, a.z - b.z), run(n: number, da: Drive, db: Drive, each?: (t: number) => void) { A = da; B = db; for (let i = 0; i < n; i++, t++) { s.events.length = 0; s.step(DT, newInput()); each?.(t); } return g; } }; return g;
}
/** m a has been moved off his line, away from b */
const moved = (g: ReturnType<typeof stage>) => g.a.z * g.side * g.u;

console.log('1. Yan yana');
{
  const push = (o: Plot, da: Drive, db: Drive, n = 60) => { const g = stage(o), line: number[] = [], dig: number[] = []; let near = 9, pushed = 0, up = true; g.run(n, da, db, () => { near = Math.min(near, g.air()); if (hyp(g.a.rub.px, g.a.rub.pz) > 0.25) pushed++; if (g.a.state !== 'move' || g.b.state !== 'move') up = false; line.push(moved(g)); dig.push(g.a.rub.dig); }); return { g, line, dig, near, pushed, up, away: moved(g) }; };
  const dig = RUB.DIG, one = push({}, straight, into), both = push({}, into, into), none = push({}, straight, straight); RUB.DIG = 0; const limp = push({}, straight, into); RUB.DIG = dig;
  const on = one.dig.findIndex((x) => x > 0.2), off = one.dig.findIndex((x, i) => i > on && x < 0.05), at = Math.min(on + 24, off), firm = one.line[at] / limp.line[at];
  check('topu olan ilk yükü bir iki adım karşılar', on >= 0 && (off - on) * DT > 0.25 && (off - on) * DT < 0.75 && firm < 0.8, `${sec((off - on) * DT)}, o sırada ${m(one.line[at])} kayar, karşı koymasa ${m(limp.line[at])}`);
  check('sonunda yine yerinden oynatılır (1 s)', one.away > 0.6 && one.away < 2.4 && one.pushed > 30, `${m(one.away)} (karşı koymasa ${m(limp.away)}), ${sec(one.pushed * DT)} itiş`);
  check('karşı yaslanan çizgisini korur, yan yana koşan itilmez', Math.abs(both.away) < one.away * 0.45 && Math.abs(none.away) < 0.05, `${m(both.away)} / ${m(none.away)}`); check('bir saniyede kimse düşmez, gövdeler dışarıda', [one, both, none].every((x) => x.up && x.near > 0.72), m(low([one, both, none].map((x) => x.near))));
  const far = (o: Plot, da = into) => push(o, da, into, 45).away, big = far({ power: [1.12, 0.94] }), small = far({ power: [0.94, 1.12] }), ahead = far({ lead: -0.35 }), behind = far({ lead: 0.35 }), fresh = far({ wind: [1, 0] }), spent = far({ wind: [0, 1] });
  check('güç, yarım adım ve nefes tartıya girer', big < small - 0.15 && ahead < behind - 0.1 && fresh < spent - 0.05, `güç ${m(big)} / ${m(small)}, önde ${m(ahead)} / ${m(behind)}, dinç ${m(fresh)} / ${m(spent)}`);
  { const g = stage({ gap: 9 }), K = g.s.clinch as any, v: number[] = []; g.run(480, straight, straight, () => v.push(K.wind[g.a.id])); const gone = v.at(-1)!; g.run(480, nowhere, nowhere); check('uzun depar nefes keser, durunca geri gelir', gone < 0.35 && v[60] > 0.8 && K.wind[g.a.id] > 0.95, `8 s sonra ${pc(gone)}, 8 s dinlenince ${pc(K.wind[g.a.id])}`);
    const easy = stage({ gap: 9, human: true, difficulty: 0.45 }); easy.run(300, straight, straight); check('KOLAY oyuncunun deparını saymaz', (easy.s.clinch as any).wind[easy.a.id] === 1, 'nefesi tam'); }
}

console.log('\n2. Dengesi giden');
const POWER: [number, number][] = [[1.1, 0.95], [1, 1], [0.95, 1.1]], SPEEDS = [4, 6, 7, 8];
interface End { v: number; /** how much more muscle the one who gives way has than the other */ more: number; /** he is thrown to his own left */ left: boolean; end: 'adım' | 'sendeler' | 'düşer' | ''; at: number; foul: boolean; clip: string; both: boolean; jump: number }
/** b leans on him for as long as it takes, and he never leans back. That is about whoever loses his balance first: against a strong man with the ball it may be b himself */
function wear(o: Plot): End {
  const g = stage(o); let jump = 0, both = false, x = g.a.x, z = g.a.z; g.run(170, straight, into, () => { jump = Math.max(jump, hyp(g.a.x - x, g.a.z - z) / DT - hyp(g.a.vx, g.a.vz)); x = g.a.x; z = g.a.z; if (g.a.state === 'down' && g.b.state === 'down') both = true; }); const e = g.gave[0];
  return { v: o.v ?? 8, more: e ? e.y.power - e.w.power : 0, left: !!e?.left, end: e?.end ?? '', at: e ? e.t * DT : 9, foul: g.gave.some((q) => q.foul), clip: e?.clip ?? '', both, jump };
}
{
  const all = SPEEDS.flatMap((v) => POWER.flatMap((power) => [0, 0.25, 0.5, 0.75].flatMap((off) => PH.filter((_, i) => i % 2 === 0).flatMap((ph) => SIDES.map((side) => wear({ v, power, off, ph, side }))))));
  const of = (f: (e: End) => boolean) => all.filter((e) => e.end && f(e)), line = (n: string, a: End[]) => console.log(`       ${n.padEnd(20)} ${String(a.length).padStart(3)}: adım ${pc(share(a, (e) => e.end === 'adım'))}, sendeler ${pc(share(a, (e) => e.end === 'sendeler'))}, düşer ${pc(share(a, (e) => e.end === 'düşer'))}, ${sec(mean(a.map((e) => e.at)))} sonra`);
  for (const v of SPEEDS) line(`${v} m/s`, of((e) => e.v === v)); for (const [n, k] of [['güçlü olan', 1], ['eşit', 0], ['zayıf olan', -1]] as const) line(n, of((e) => Math.sign(e.more) === k));
  const fast = of((e) => e.v >= 7), slow = of((e) => e.v === 4), weak = fast.filter((e) => e.more < 0), strong = fast.filter((e) => e.more >= 0), down = (a: End[]) => share(a, (e) => e.end === 'düşer'), rocks = (a: End[]) => share(a, (e) => e.end !== 'adım');
  check('çoğu bir adımla kurtarır, bir kısmı sendeler, azı düşer', share(fast, (e) => e.end === 'adım') > 0.45 && rocks(fast) > 0.12 && down(fast) > 0.01 && down(fast) < 0.15, `${pc(share(fast, (e) => e.end === 'adım'))} / ${pc(rocks(fast) - down(fast))} / ${pc(down(fast))}`);
  check('zayıf olan daha çok ayağını yitirir, düşen odur', rocks(weak) > rocks(strong) + 0.15 && down(strong) === 0, `${pc(rocks(weak))} / eşit ve güçlü ${pc(rocks(strong))}`); check('yavaş koşuda kimse ayağını yitirmez', slow.length > 10 && rocks(slow) === 0, `${slow.length} deneme`);
  check('yan yana itiş faul değildir, ikisi birden düşmez', all.every((e) => !e.foul && !e.both), `${all.length} deneme`); check('kimse yerinden sıçramaz', top(all.map((e) => e.jump)) < 2.2, `en çok ${top(all.map((e) => e.jump)).toFixed(1)} m/s fark`);
  const thrown = of((e) => e.end === 'sendeler'); check('atıldığı yana sendeler', thrown.length > 5 && thrown.every((e) => e.clip === (e.left ? 'stumble_side' : 'stumble_side_M')), `${thrown.length} sendeleme: ${[...new Set(thrown.map((e) => `${e.left ? 'sola' : 'sağa'} ${e.clip}`))].join(', ')}`);
  // the same fight turned round, mirrored and with the teams swapped, up to the end of a fall. Nobody's ball: until somebody has it
  const path = (o: Plot, z = 1) => { const g = stage(o), out: number[] = []; let over = false; g.run(170, straight, into, () => { if (o.ball === 'none' && g.s.ball.owner) over = true; if (!over) for (const p of [g.a, g.b]) out.push(p.x * g.u, p.z * g.u * z, p.rub.poise, p.rub.dig, p.rub.arm); }); return { out, n: g.gave.map((e) => e.end).join() }; };
  let worst = 0, same = true, long = 999, ends = new Set<string>(); for (const o of [{ power: POWER[2], off: 0.5 }, { power: POWER[1], off: 0.25 }, { power: POWER[2], off: 0.5, ph: 0.52 }, { gap: 1.5, power: POWER[2], off: 0.75 }] as Plot[]) { const p = path(o); ends.add(p.n); for (const [q, z] of [[{}, 1], [{ turn: true }, 1], [{ swap: true }, 1], [{ swap: true, turn: true }, 1], [{ side: -1, ball: 'none' }, -1]] as [Plot, number][]) { const x = z > 0 ? p : path({ ...o, ball: 'none' }) /* a ball at his feet starts on one of them: only without it left is like right */, y = path({ ...o, ...q }, z); worst = Math.max(worst, ...x.out.map((v, i) => Math.abs(v - y.out[i]))); if (z > 0 && y.n !== x.n) same = false; else if (z < 0) { long = Math.min(long, x.out.length / 10); if (x.out.length !== y.out.length) same = false; } } }
  check('aynı an aynı biter: sol-sağ, iki takım, iki yön', same && worst < 1e-6 && long > 45, `sapma ${worst.toExponential(0)}, sonlar: ${[...ends].join(' | ')}, aynada en az ${long} adım`);
  const easy = PH.flatMap((ph) => [0, 0.25, 0.5, 0.75].map((off) => wear({ human: true, difficulty: 0.45, v: 8, power: [0.9, 1.15], ph, off }))); check('KOLAY oyuncuyu itişle yere düşürmez', easy.every((e) => e.end !== 'düşer' && e.end !== 'sendeler'), `${easy.length} denemede dengesini yitiren ${easy.filter((e) => e.end).length}`);
}

console.log('\n3. Birbirine giren');
{
  interface Hit { /** the biggest change of speed in one step, m/s */ kick: number; near: number; /** who has staggered or gone down, and whether he lies */ down: string; lies: boolean; foul: boolean; sway: [number, number] }
  /** b comes at him with that speed; what the step in which they meet does to both */
  const meet = (o: Plot, da: Drive, db: Drive): Hit => { const g = stage({ ball: 'none', ...o }), r: Hit = { kick: 0, near: 9, down: '', lies: false, foul: false, sway: [0, 0] }; let va = [g.a.vx, g.a.vz], vb = [g.b.vx, g.b.vz]; g.run(50, da, db, () => { const { a, b } = g; r.near = Math.min(r.near, g.air()); r.kick = Math.max(r.kick, hyp(a.vx - va[0], a.vz - va[1]), hyp(b.vx - vb[0], b.vz - vb[1])); va = [a.vx, a.vz]; vb = [b.vx, b.vz]; for (const [p, n] of [[a, 'a'], [b, 'b']] as const) if (p.state === 'down') { if (!r.down.includes(n)) r.down += n; if (lies(p)) r.lies = true; } if (g.s.events.some((e) => e.e === 'foul')) r.foul = true; r.sway = [Math.max(r.sway[0], hyp(a.rub.jx, a.rub.jz)), Math.max(r.sway[1], hyp(b.rub.jx, b.rub.jz))]; }); return r; };
  const soft = meet({ gap: 0.88, come: [8, 1.4] }, straight, straight), firm = meet({ gap: 0.88, come: [7.6, 2.8] }, straight, straight), light = meet({ gap: 0.88, come: [7.6, 2.4], power: [0.9, 1.15] }, straight, straight), heavy = meet({ gap: 0.88, come: [7.6, 2.4], power: [1.15, 0.9] }, straight, straight);
  check('ilk temas duyulur, hızlı gelen daha çok', soft.sway[0] < firm.sway[0] - 0.1 && firm.sway[0] > 0.2 && firm.sway[0] < 0.9, `${soft.sway[0].toFixed(2)} / ${firm.sway[0].toFixed(2)}`); check('hafif olan daha çok sarsılır', light.sway[0] > heavy.sway[0] + 0.03 && light.sway[0] > light.sway[1], `${light.sway[0].toFixed(2)} / ${heavy.sway[0].toFixed(2)}`);
  const wild = [meet({ gap: 1.6, come: [6, 4] }, straight, into), meet({ gap: 1.4, lead: 1.4, come: [2, 5] }, straight, into), meet({ gap: 0.15, lead: 4, come: [-6, 0] }, straight, () => [-1, 0]), meet({ gap: 0.5, lead: 3, come: [-7, 0.5] }, straight, () => [-1, 0]), meet({ gap: 0.1, lead: -1.6, v: 6, come: [8.5, 0] }, straight, straight), soft, firm, light, heavy];
  check('yandan, çapraz, karşıdan, arkadan: kimse fırlamaz, iç içe girmez', wild.every((h) => h.near > 0.55 && h.down.length < 2 && h.kick < 8), `en yakın ${m(low(wild.map((h) => h.near)))}, bir adımda en çok ${top(wild.map((h) => h.kick)).toFixed(1)} m/s`);
  // somebody comes across: every step of the run, both sides, the lighter and the heavier one
  const across = (come: [number, number], drive: Drive, lead = 0, who: Plot = {}) => SIDES.flatMap((side) => PH.flatMap((ph) => [0.1, 0.4, 0.8].flatMap((off) => POWER.map((power) => ({ power, h: meet({ side, ph, off, power, gap: 1.6, lead, come, ...who }, straight, drive) }))))), square: Drive = (me, he) => [0, into(me, he)[1]], gentle = across([6, 5], into), hard = across([0, 9], square, 0.9), easy = across([0, 9], square, 0.9, { human: true, difficulty: 0.45 }), rocked = hard.filter(({ h }) => h.down), fell = hard.filter(({ h }) => h.lies);
  check('sert çarpışma bazen birini ayağından eder, hafifi kimseyi', gentle.every(({ h }) => !h.down) && share(hard, ({ h }) => !!h.down) > 0.05 && share(hard, ({ h }) => !!h.down) < 0.5 && fell.length < rocked.length * 0.5, `çapraz gelen ${pc(share(gentle, ({ h }) => !!h.down))}, dik kesen: sendeler ${pc((rocked.length - fell.length) / hard.length)}, düşer ${pc(fell.length / hard.length)} (${hard.length})`);
  const [lighter, even, heavier] = [-1, 0, 1].map((k) => rocked.filter(({ h, power: [p, q] }) => Math.sign(h.down === 'a' ? p - q : q - p) === k).length); check('hiçbir zaman ikisi birden, faul da değil, hafif olan daha sık', lighter > heavier && hard.every(({ h }) => h.down.length < 2 && !h.foul && h.near > 0.55), `${lighter} hafif, ${even} eşit, ${heavier} ağır`);
  check('KOLAY oyuncuyu çarpışmada da ayakta tutar', easy.every(({ h }) => !h.down.includes('a')), `${easy.length} deneme`);
}

console.log('\n4. Gövde');
type P3 = [number, number, number];
/** the joints of public/assets/player.json, written down as in tools/duels.ts */
const SKELETON: [string, string | null, number, number, number][] = [['hips', null, 0, 0.97, 0], ['spine', 'hips', 0, 1.09, 0], ['chest', 'spine', 0, 1.25, -0.008], ['neck', 'chest', 0, 1.505, -0.022], ['head', 'neck', 0, 1.595, -0.004], ['clavL', 'chest', 0.03, 1.45, -0.005], ['armL', 'clavL', 0.187, 1.438, -0.015], ['foreL', 'armL', 0.3885, 1.2365, -0.015], ['handL', 'foreL', 0.5688, 1.0562, -0.015], ['clavR', 'chest', -0.03, 1.45, -0.005], ['armR', 'clavR', -0.187, 1.438, -0.015], ['foreR', 'armR', -0.3885, 1.2365, -0.015], ['handR', 'foreR', -0.5688, 1.0562, -0.015], ['thighL', 'hips', 0.094, 0.945, 0], ['shinL', 'thighL', 0.108, 0.515, 0.006], ['footL', 'shinL', 0.112, 0.088, -0.022], ['toeL', 'footL', 0.122, 0.022, 0.105], ['thighR', 'hips', -0.094, 0.945, 0], ['shinR', 'thighR', -0.108, 0.515, 0.006], ['footR', 'shinR', -0.112, 0.088, -0.022], ['toeR', 'footR', -0.122, 0.022, 0.105]];
/** a player without skin, fed like actors.ts does it */
class Doll {
  rig = new Rig(SKELETON.map(([n, p, x, y, z]) => ({ n, p, j: [x, y, z] as P3 }))); C = newCue(); b: Body; /** m/s of a boot that has been standing for a while */ slip = 0; private held = [0, 0];
  constructor(who: number) { habit = 4711 + who * 977; this.b = new Body({ rig: this.rig, root: { scale: { x: 1.1, y: 1.1, z: 1.1 } }, nod: 0, tilt: 0 } as never); }
  pose(p: Pl, s: Sim) {
    const C = this.C, B = s.ball; Object.assign(C, { x: p.x, z: p.z, f: p.face, vx: p.vx, vz: p.vz, wish: hyp(p.wx, p.wz), ph: p.ph, own: B.owner === p, ball: B, rub: p.rub, clip: '', t: 0, guard: 0 }); C.look.set(B.x, B.y, B.z); if (p.state === 'down') { const c = CLIPS[p.clip]; C.clip = p.clip; C.t = staggers(p) ? (p.t * c.dur) / p.lock : p.t; }
    const was = this.b.ft.map((f) => [f.x, f.z]); this.b.update(DT, C, s.now); this.slip = 0; this.b.ft.forEach((f, i) => { this.held[i] = f.lock ? this.held[i] + 1 : 0; if (this.held[i] > 4 && Math.abs(f.pit) < 0.1) this.slip = Math.max(this.slip, hyp(f.x - was[i][0], f.z - was[i][1]) / DT); });
  }
  at(n: string): P3 { const v = this.rig.wp[this.rig.idx[n]], c = Math.cos(this.C.f), s = Math.sin(this.C.f); return [this.C.x + (v.x * c + v.z * s) * 1.1, v.y * 1.1, this.C.z + (v.z * c - v.x * s) * 1.1]; }
  /** degrees his trunk leans towards (x, z) */
  tilt(x: number, z: number) { const h = this.at('hips'), n = this.at('neck'); return Math.atan2((n[0] - h[0]) * x + (n[2] - h[2]) * z, n[1] - h[1]) * DEG; }
  /** m his higher hand is over his head */
  over() { return Math.max(this.at('handL')[1], this.at('handR')[1]) - this.at('head')[1]; }
}
{
  /** `ta`, `tb` = degrees each of them leans towards the other one; `hand` = m b's nearer hand is out towards a */
  interface Shot { t: number; d: number; ta: number; tb: number; hand: number; over: number; hop: number; slip: number; down: boolean }
  const film = (o: Plot, who: number, da: Drive, db: Drive, n: number) => { const A = new Doll(who), B = new Doll(who + 1), g = stage(o), out: Shot[] = []; let la = 0, lb = 0; g.run(n, da, db, (t) => {
    A.pose(g.a, g.s); B.pose(g.b, g.s); const d = g.air(), x = (g.b.x - g.a.x) / d, z = (g.b.z - g.a.z) / d, to = -g.side * g.u /* across the pitch: that they bend forwards on the run has nothing to do with it */, ta = A.tilt(0, to), tb = B.tilt(0, -to), near = B.at(g.side * g.u > 0 === (Math.sin(g.b.face) * g.u > 0) ? 'handR' : 'handL'), hop = t ? Math.max(Math.abs(ta - la), Math.abs(tb - lb)) : 0; la = ta; lb = tb;
    out.push({ t, d, ta, tb, hand: (near[0] - g.b.x) * -x + (near[2] - g.b.z) * -z, over: Math.max(A.over(), B.over()), hop, slip: Math.max(A.slip, B.slip), down: g.a.state === 'down' || g.b.state === 'down' }); }); return { g, out }; };
  /** he comes nearer at an angle and puts his weight on him once he is there */
  const closes: Drive = (me, he) => { const [x, z] = into(me, he); return [x, z * (hyp(me.x - he.x, me.z - he.z) > 1 ? 0.35 : 1)]; };
  const come = SIDES.flatMap((side) => PH.map((ph, i) => film({ gap: 2, lead: 0.2, side, ph, off: 0.25 }, i * 2 + 1, straight, closes, 90))), free = SIDES.flatMap((side) => PH.map((ph, i) => film({ gap: 9, side, ph, off: 0.25 }, i * 2 + 1, straight, straight, 60)));
  const before = come.map(({ out }) => { const k = out.findIndex((q) => q.d < 1); return top(out.slice(Math.max(0, k - 8), k).map((q) => q.hand)); }), plain = free.map(({ out }) => top(out.slice(10).map((q) => q.hand)));
  check('yanaşırken eli omzundan önce rakibe uzanır', mean(before) > mean(plain) + 0.08, `gövdesinden ${m(mean(before))}, serbest koşuda ${m(mean(plain))}`);
  const lean = (f: (typeof come)[0], a: number, b: number, k: 'ta' | 'tb') => { const i = f.out.findIndex((q) => q.d < 0.98); return mean(f.out.slice(i + a, i + b).map((q) => q[k])); }, now = ([[5, 12, 'ta'], [17, 27, 'ta'], [38, 48, 'ta'], [17, 45, 'tb']] as const).map(([a, b, k]) => mean(come.map((f) => lean(f, a, b, k))));
  check('topu olan önce karşı koyar, sonra ondan açılır; yüklenen yaslanır', now[0] < -2 && now[1] > 4 && now[2] < now[1] - 3 && now[3] > 9, `darbede ${now[0].toFixed(0)}°, tutarken ${now[1].toFixed(0)}°, sonra ${now[2].toFixed(0)}°, yüklenen ${now[3].toFixed(0)}°`);
  { const side = SIDES.map((k) => film({ side: k }, 31, straight, into, 56).out.filter((q) => q.t >= 26 && q.t <= 50)), a = side.map((f) => mean(f.map((q) => q.ta))), b = side.map((f) => mean(f.map((q) => q.tb))); check('basılan rakibine doğru yatmaz, iki yanda da', a.every((x) => x < 3) && b.every((x, i) => x > 9 && x - a[i] > 14), `${a.map((x) => x.toFixed(0)).join('° / ')}°, yüklenen ${b.map((x) => x.toFixed(0)).join('° / ')}°`); }
  const worn = SIDES.flatMap((side) => PH.flatMap((ph, i) => [0.25, 0.5].map((off) => film({ side, ph, off, power: POWER[2] }, i * 2 + 1, straight, into, 150)))), thrown = worn.filter(({ g }) => g.gave[0]?.y === g.a), stag = thrown.filter(({ g }) => g.gave[0].end === 'sendeler'), /** degrees he hangs over on the side he is thrown to */ hang = (f: (typeof worn)[0]) => { const e = f.g.gave[0]; return top(f.out.slice(e.t, e.t + 24).map((q) => (e.out ? -q.ta : q.ta))); }, every = [...come, ...worn].flatMap((f) => f.out);
  check('dengesi giden omuzdan uzağa savrulur, sonra yine diktir', thrown.length > 8 && thrown.every((f) => hang(f) > 8) && stag.length > 1 && stag.every((f) => hang(f) < 58), `en az ${low(thrown.map(hang)).toFixed(0)}°, sendeleyen en çok ${top(stag.map(hang)).toFixed(0)}° (${thrown.length} / ${stag.length})`);
  check('gövde bir karede sıçramaz, kol başın üstüne fırlamaz', top(every.filter((q) => !q.down).map((q) => q.hop)) < 14 && share(every, (q) => q.over > 0.12) < 0.03, `en çok ${top(every.filter((q) => !q.down).map((q) => q.hop)).toFixed(1)}° / kare, ${pc(share(every, (q) => q.over > 0.12))}`);
  const slip = (a: { out: Shot[] }[]) => mean(a.flatMap((f) => f.out.filter((q) => q.slip && !q.down).map((q) => q.slip))); check('basan ayak kaymaz', slip([...come, ...worn]) < Math.max(0.35, slip(free) * 1.5), `${slip([...come, ...worn]).toFixed(2)} m/s, serbest koşuda ${slip(free).toFixed(2)}`);
}

console.log('\n5. Kısa maçlar (bilgisayar bilgisayara)');
{
  const N = 6, n = { touch: 0, give: 0, stag: 0, fall: 0, foul: 0, all: 0, downs: 0, near: 9, dig: 0 }; for (let i = 0; i < N; i++) {
    const s = new Sim({ half: 60, difficulty: 0.76, seed: 5200 + i, human: false, style: STYLES[1 + (i % 4)] }, [0.8, 0.8]), K = s.clinch as any, give = K.give.bind(K), touch = K.touch.bind(K), fell = K.fell.bind(K), knock = s.knock.bind(s), I = newInput();
    K.touch = (...a: unknown[]) => { n.touch++; touch(...a); }; K.give = (...a: unknown[]) => { n.give++; give(...a); }; s.knock = (...a) => { n.downs++; knock(...a); };
    K.fell = (w: Pl, y: Pl, x: number, z: number, f: number) => { const k = s.events.length; fell(w, y, x, z, f); if (lies(y)) n.fall++; else n.stag++; if (s.events.slice(k).some((q) => q.e === 'foul')) n.foul++; };
    s.setPhase('kickoff'); for (let t = 0; t < 14000 && s.phase !== 'full' && !s.so; t++) { s.step(DT, I); for (const e of s.events) if (e.e === 'foul') n.all++; s.events.length = 0; if (s.ps.some((p) => p.rub.dig > 0.3)) n.dig += DT; if (!s.ps.every((p) => Number.isFinite(p.x + p.z + p.vx + p.vz + p.rub.arm))) n.near = -1; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); }
  }
  const k = (x: number) => (x / N).toFixed(1); console.log(`       2 dakikalık maç başına: ilk temas ${k(n.touch)}, karşı koyma ${k(n.dig)} s, denge kaybı ${k(n.give)}, itiş ve çarpışmadan sendeleyen ${k(n.stag)}, düşen ${k(n.fall)} (faul ${k(n.foul)}); bütün sendeleme ve düşme ${k(n.downs)}, bütün faul ${k(n.all)}`);
  check('sayılar sonlu; ayağını yitiren olur ama seyrektir, faulü daha da seyrek', n.near > 0 && n.stag + n.fall > 0 && n.fall <= N * 1.5 && n.stag + n.fall < N * 4 && n.foul <= N * 0.5, `${n.stag} sendeleme, ${n.fall} düşme, ${n.foul} faul, ${N} maç`);
}
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken) process.exit(1);
