// node tools/finishing.ts [CPU matches] - does a strike go where the body, the ball and the arrows allow, and no better than that?
// 1. first time: passes from every side, every pace, every press, both feet, both goals, one person, two against each other, two together
// 2. the ball at his feet: every way round, standing, running, running across the goal; 3. pushed while he strikes: weaker and wilder
// 4. the shot of kickangles.ts with many seeds instead of one, measured from the place he meant; 5. passes and chips keep to the bar whatever comes in and wherever he looks
// 6. the frame: what crosses the line inside it is a goal; 7. the computer's matches
// Everything goes through the buttons and is measured from outside. Every limit is checked; the exit code is 1 when one of them is broken.
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { stance } from '../src/game/strike.ts';
import { BTNS, newInput, type BtnName, type Input, type KickKind } from '../src/game/types.ts';
import { faults, summary, volley } from './aim.ts';

const MATCHES = +(process.argv[2] ?? 96), DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** measured here on purpose, not imported from the game */
const LIMIT = {
  /** metres from the middle of the goal: where an arrow sends it */ corner: F.GW - 0.45,
  /** at contact: degrees between hips and ball, metres the standing foot is out of place, m/s the body slides across the strike, rad/s */ hips: 45, foot: 0.25, slip: 5, spin: 11,
  /** seconds from the ball's arrival to the strike when the button had been let go by then; running across the goal, from the moment it is let go */ wait: 0.55, across: 0.5,
  /** metres, root mean square, at 14-16 m with a normal press: nobody is a machine, nobody shoots blind */ spread: [0.55, 1],
  /** share of the shots without an arrow that are meant for the side the keeper leaves open, for a person and for the computer: as in tools/aim.ts */ open: [0.9, 0.75],
  /** a pass, m/s over the grass: a tap, a full bar, what a tap is; hard is what needs the hips behind it */ light: 17, full: 25, tap: 0.2, slack: 0.3, strong: 12, turned: 60,
};
let bad = 0;
const head = (t: string) => console.log('\n' + t), n1 = (x: number, w = 6) => x.toFixed(1).padStart(w), n2 = (x: number, w = 6) => x.toFixed(2).padStart(w), pc = (a: number, b: number) => Math.round((100 * a) / (b || 1));
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}${info === '' ? '' : `  (${info})`}`); };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), rms = (a: number[]) => Math.sqrt(mean(a.map((x) => x * x))), top = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0), part = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0;
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; }, tick = (I: Input) => { for (const k of BTNS) I[k].pressed = I[k].released = false; };

// ------------------------------------------------------------------ one strike
/** who sits where: the man who strikes belongs to the last seat */
const SEATS: Record<string, readonly Side[]> = { 'tek kişi': [0], 'karşılıklı': [0, 1], 'aynı takım': [0, 0] };
/** degrees count from the way to the goal line, + = towards the side `mirror` points */
interface Case {
  seats?: string; /** the goal he attacks, sign of x */ end?: 1 | -1; /** everything the other way round: the other foot */ mirror?: 1 | -1; seed?: number;
  /** metres to the goal line, and off the middle of it */ D?: number; L?: number; /** the way he looks at first; towards the ball without it */ look?: number; /** he is running that way, m/s, and goes on until he presses */ run?: number;
  /** where the pass comes from, and how fast it still is when it gets to him; without them he has the ball at his feet */ from?: number; v?: number;
  key?: BtnName; /** the arrow for a shot, -1..1 across the pitch, and for anything else in degrees */ az?: number; way?: number; /** pressed so many steps before the ball is there, held for so many */ early?: number; ticks?: number;
  /** a team-mate that many metres away, the way the arrow points, and a rival half way to him */ mate?: number; foe?: boolean; /** somebody shoves him across, m/s, just before he strikes */ push?: number;
}
interface Strike {
  kind: KickKind; first: boolean; heel: boolean; left: boolean; power: number; v: number; air: boolean; /** hips against the ball's way */ hips: number; /** metres the standing foot is from where it belongs */ foot: number; /** m/s his body slides across the way he strikes */ slip: number;
  /** where it crosses the goal line, metres from the middle, and whether that is inside the frame */ z: number; on: boolean; /** from the ball's arrival, and from letting the button go, to the strike */ wait: number; late: number; spin: number;
}
let asked = 0, swallowed = 0;
function strike(c: Case): Strike | null {
  const seats = SEATS[c.seats ?? 'tek kişi'], team = seats.at(-1)!, end = c.end ?? 1, m = c.mirror ?? 1, D = c.D ?? 14, key = c.key ?? 'shoot', shot = key === 'shoot', run = c.run ?? 0, ticks = c.ticks ?? 22, s = new Sim({ half: 6000, difficulty: 0.76, seed: c.seed ?? 1, human: true, seats }, [0.8, 0.8]), b = s.ball, I = seats.map(() => newInput()), J = I.at(-1)!;
  const way = (deg: number) => [Math.cos(deg / DEG) * end, Math.sin(deg / DEG) * m] as const, p = s.ps[team * 11 + 9], mate = s.ps[team * 11 + 8], foe = s.ps[(1 - team) * 11 + 6], rest = [1, 4, 12, 15].map((i) => s.ps[i]); s.dir = team ? [-end, end] : [end, -end]; s.set = null; s.setPhase('play');
  // two of either side at their own corner flags: nobody is offside, nobody else is there
  const guard = () => rest.forEach((q, i) => Object.assign(q, { off: false, x: s.dir[q.team] * -48.5, z: i % 2 ? 31 : -31, vx: 0, vz: 0, state: 'move', cool: 9 })); for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx; q.x = s.dir[q.team] * -49; q.z = 0; q.think = 1e9; } guard();
  const look = way(c.look ?? c.from ?? 0), arrow = way(c.way ?? 0); Object.assign(p, { off: false, x: end * (F.HX - D), z: m * (c.L ?? 0), face: Math.atan2(look[0], look[1]), vx: look[0] * run, vz: look[1] * run }); s.people.all.at(-1)!.man = p; if (seats.length > 1 && !team) s.people.all[0].man = rest[0];
  if (c.mate) Object.assign(mate, { off: false, x: p.x + arrow[0] * c.mate, z: p.z + arrow[1] * c.mate, face: Math.atan2(-arrow[0], -arrow[1]) }); if (c.mate && c.foe) Object.assign(foe, { off: false, x: p.x + arrow[0] * c.mate * 0.5, z: p.z + arrow[1] * c.mate * 0.5, face: Math.atan2(-arrow[0], -arrow[1]) }); s.now = 1; s.sinceKick = 0;
  if (c.from === undefined) { s.putBall(p.x + look[0] * 0.5, p.z + look[1] * 0.5); b.lastTeam = team; s.gain(p); } else { const [x, z] = way(c.from), far = 12, v0 = Math.sqrt((c.v ?? 13) ** 2 + 2 * s.fric() * far); s.putBall(p.x + x * far, p.z + z * far); Object.assign(b, { vx: -x * v0, vz: -z * v0, lastTeam: team, target: p }); }
  let out: Strike | null = null, t = 0, there = -1, gone = 0, on = 0, spin = 0, pushed = false; const emit = s.emit.bind(s); s.emit = (e) => {
    emit(e); if (out || e.e !== 'kick' || e.p !== p) return; const k = p.kick!, a = Math.atan2(b.vx, b.vz), G = s.reach(s.goalX(team)), [x, z] = stance(p, k);
    out = { kind: e.kind, first: !!k.first, heel: !!k.heel, left: p.clip.endsWith('_M'), power: e.power, v: hyp(b.vx, b.vz), air: b.vy > 1, hips: Math.abs(wrap(a - p.face)) * DEG, foot: hyp(b.x - x - p.x, b.z - z - p.z), slip: Math.abs(p.vx * Math.cos(a) - p.vz * Math.sin(a)), z: G ? G.z * m : 99, on: !!G && Math.abs(G.z) < F.GW && G.y < F.GH, wait: there < 0 ? 0 : t - there, late: gone ? t - gone : 0, spin };
  };
  for (let i = 0; i < 300 && !out; i++) {
    const near = (hyp(b.x - p.x, b.z - p.z) / Math.max(4, hyp(b.vx, b.vz))) * 60, face = p.face; if (there < 0 && (b.owner === p || near <= 1.5)) there = t; if (on || b.owner === p || near <= (c.early ?? 30)) on++; if (on === ticks + 1) gone = t;
    [J.mx, J.mz] = !shot ? arrow : c.az ? [0, c.az * m] : run && !on ? look : [0, 0]; J.sprint = run > 7; hold(J, key, on > 0 && on <= ticks); for (const q of [mate, foe]) if (!q.off) Object.assign(q, { state: 'move', vx: 0, vz: 0, wx: 0, wz: 0, cool: 9 });      // they stand there and take nothing off him: what counts is how he strikes it
    if (c.push && !pushed && p.kick && p.t > 0 && p.kick.at - p.t < 2.5 * DT) { pushed = true; p.vx += Math.cos(p.aim) * c.push; p.vz -= Math.sin(p.aim) * c.push; }
    s.step(DT, I); t += DT; guard(); I.forEach(tick); s.events.length = 0; if (p.state === 'kick') spin = Math.max(spin, Math.abs(wrap(p.face - face)) / DT);
  }
  asked++; if (!out) swallowed++; return out;
}
/** the same with other luck, to the left and to the right */
const often = (c: Case, n: number) => { const a: Strike[] = []; for (let i = 0; i < n; i++) { const r = strike({ mirror: i % 2 ? 1 : -1, ...c, seed: 40 + i * 7 }); if (r) a.push(r); } return a; };
const get = (a: Strike[], g: (q: Strike) => number) => a.map(g);
/** how far from where it was meant to go: without an arrow the corner is his own choice, then each side has its own middle */
const spread = (a: Strike[], aim?: number) => { const z = get(a, (q) => q.z).filter((x) => Math.abs(x) < 30), side = (k: number) => z.filter((x) => Math.sign(x) === k), l = mean(side(-1)), r = mean(side(1)); return rms(z.map((x) => x - (aim ?? (x < 0 ? l : r)))); };
const TITLE = '  ilk dokunuş  m/s orta/en çok  kalça° orta/%95  ayak m orta/%95  kayma m/s  bekleme s  kaleye  yan hata m', row = (a: Strike[], aim?: number) => `${String(pc(a.filter((q) => q.first).length, a.length)).padStart(12)}% ${n1(mean(get(a, (q) => q.v)), 8)} /${n1(top(get(a, (q) => q.v)), 5)} ${n1(mean(get(a, (q) => q.hips)), 9)} /${n1(part(get(a, (q) => q.hips), 0.95), 5)} ${n2(mean(get(a, (q) => q.foot)), 10)} /${n2(part(get(a, (q) => q.foot), 0.95), 5)} ${n1(mean(get(a, (q) => q.slip)), 10)} ${n2(mean(get(a, (q) => q.wait)), 10)} ${`%${pc(a.filter((q) => q.on).length, a.length)}`.padStart(7)} ${n2(spread(a, aim), 11)}`;
/** nothing that no body can do */
const sound = (name: string, a: Strike[]) => { const worst = (g: (q: Strike) => number, w = 1) => top(get(a, g)).toFixed(w); check(`${name}: kalça dönük, dayanak ayağı yerinde, kayarak vuruş yok`, a.every((q) => q.hips <= LIMIT.hips && q.foot <= LIMIT.foot && q.slip <= LIMIT.slip && q.spin <= LIMIT.spin), `${a.length} şut, en çok ${worst((q) => q.hips, 0)}°, ${worst((q) => q.foot, 2)} m, ${worst((q) => q.slip)} m/s, ${worst((q) => q.spin)} rad/s`); };

// ------------------------------------------------------------------
head('1. GELİŞİNE ŞUT  (pasın geldiği yön: 0 = kaleden, 90 = yandan, 180 = arkadan; 14 m, ok yok)'); console.log('  yön   pas m/s' + TITLE);
{
  const all: Strike[] = [], by = new Map<string, Strike[]>(); for (const from of [0, 30, 60, 90, 120, 150, 180]) for (const v of [8, 13, 19]) { const a = often({ from, v }, 48); all.push(...a); by.set(`${from} ${v}`, a); console.log(`  ${String(from).padStart(3)}° ${n1(v, 8)}` + row(a)); }
  sound('her yönden', all); const waits = [...by.values()].map((a) => mean(get(a, (q) => q.wait))); check('beklemeden: top gelince en geç yarım saniyede', top(waits) <= LIMIT.wait, `${top(waits).toFixed(2)} s`); const err = [...by.values()].map((a) => spread(a)); check('ne kusursuz ne kör', err.every((x) => x > LIMIT.spread[0] && x < LIMIT.spread[1]), `yan hata ${Math.min(...err).toFixed(2)}-${top(err).toFixed(2)} m`);
  console.log('\n  okla köşeye  (75°den 13 m/s; + = topun geldiği yan)\n  uzaklık  yan   ok ' + TITLE); const corners: Strike[] = [], side: number[] = [], off: number[] = [];
  for (const D of [9, 14, 22]) for (const L of [-7, 0, 7]) for (const az of [-1, 1]) { const a = often({ from: 75, D, L, az }, 40), z = get(a, (q) => q.z).filter((x) => Math.abs(x) < 30); corners.push(...a); off.push(Math.abs(mean(z) - az * LIMIT.corner)); side.push(z.filter((x) => x * az > 0).length / a.length); console.log(`  ${String(D).padStart(5)} m ${String(L).padStart(4)}  ${String(az).padStart(3)}` + row(a, az * LIMIT.corner)); }
  sound('köşeye', corners); check('top okun gösterdiği köşeye gider, hep içeri değil', Math.min(...side) > 0.97 && top(off) < 0.4 && corners.filter((q) => q.on).length < corners.length * 0.9, `doğru yan %${pc(Math.min(...side), 1)}, köşeden ortalama sapma en çok ${top(off).toFixed(2)} m, %${pc(corners.filter((q) => q.on).length, corners.length)} kaleye`);
  console.log('\n  basış  (75°den 13 m/s)\n  erken  süre' + TITLE); const presses: Strike[] = []; for (const early of [45, 30, 16, 8, 0]) for (const ticks of [8, 22, 30, 42]) { const a = often({ from: 75, early, ticks }, 32); presses.push(...a); console.log(`  ${n2(early * DT, 5)} ${n2(ticks * DT, 5)}` + row(a)); } sound('her basışta', presses);
  console.log('\n  kim, hangi kale, hangi ayak  (75°den 13 m/s)' + TITLE); const same: Strike[][] = []; for (const seats of Object.keys(SEATS)) for (const end of [1, -1] as const) for (const mirror of [1, -1] as const) { const a = often({ from: 75, seats, end, mirror }, 80); same.push(a); console.log(`  ${seats.padEnd(10)} ${end > 0 ? 'sağ' : 'sol'} kale, ${a.filter((q) => q.left).length > a.length / 2 ? 'sol' : 'sağ'} ayak         ` + row(a)); }
  const range = (g: (a: Strike[]) => number) => { const x = same.map(g); return Math.max(...x) - Math.min(...x); }, dv = range((a) => mean(get(a, (q) => q.v))), dh = range((a) => mean(get(a, (q) => q.hips))), dw = range((a) => mean(get(a, (q) => q.wait))), de = range((a) => spread(a)); check('iki ayak, iki kale, bir ve iki kişi: aynı şut', dv < 0.4 && dh < 2 && dw < 0.02 && de < 0.15 && new Set(same.flat().map((q) => q.left)).size === 2, `fark ${dv.toFixed(2)} m/s, ${dh.toFixed(1)}°, ${dw.toFixed(3)} s, ${de.toFixed(2)} m`);
}

head('2. AYAĞINDAKİ TOP  (baktığı yön: 0 = kale, 180 = kendi kalesi; 16 m)'); console.log('  yön  koşu m/s' + TITLE);
{
  const all: Strike[] = []; let still = 0; for (const look of [0, 45, 90, 135, 180]) for (const run of [0, 5.8, 8.2]) { const a = often({ look, run, D: 16 }, 40); if (!look && !run) still = spread(a); all.push(...a); console.log(`  ${String(look).padStart(3)}° ${n1(run, 8)}` + row(a)); }
  console.log('  kalenin önünden enine koşarken, ok koştuğu yöne ya da geriye'); const over: Strike[] = [], late: number[] = []; for (const run of [5.8, 8.2]) for (const az of [1, -1]) for (const L of [-10, -4]) { const a = often({ look: 90, run, az, L, D: 16 }, 40); over.push(...a); late.push(mean(get(a, (q) => q.late))); console.log(`  ${az > 0 ? 'öne ' : 'geri'} ${n1(run, 8)}` + row(a, az * LIMIT.corner) + `   tuştan ${late.at(-1)!.toFixed(2)} s`); }
  sound('ayaktan', all); sound('enine koşarken', over); check('enine koşan kısa bir adımda dayanır', top(late) <= LIMIT.across, `tuşu bıraktıktan ${top(late).toFixed(2)} s sonra`); check('temiz vuruşun payı duruyor', still > LIMIT.spread[0] && still < LIMIT.spread[1], `${still.toFixed(2)} m`);

  head('3. VURURKEN İTİLEN  (son iki adımda yana)'); console.log('  itiş m/s' + TITLE); const shoved = [0, 4, 8].map((push) => { const a = often({ look: 0, push, D: 16 }, 160); console.log(`  ${n1(push, 8)}` + row(a)); return a; }), v = shoved.map((a) => mean(get(a, (q) => q.v))), e = shoved.map((a) => spread(a));
  check('dayanağı bozulan daha zayıf ve daha dağınık vurur, orantılı', v[0] > v[1] && v[1] > v[2] + 0.5 && e[1] > e[0] && e[2] > e[1] + 0.05, `${v.map((x) => x.toFixed(1)).join(' > ')} m/s, ${e.map((x) => x.toFixed(2)).join(' < ')} m`);
}

head('4. KICKANGLES ÖRNEĞİ, 400 TOHUM');
{
  // Nobody aims at the middle of the goal, and from the 11 m he strikes it at the post itself is 20 degrees off it: that angle only tells who shot wide. It is printed; the limit is for the way to the place he meant.
  // That place is measured too. The same match is played once more, without any luck in the step of the strike: same man, ball, keeper and choice, and it goes where he wants it. What lies between the two is his error.
  interface Hit { step: number; /** radians, the way it leaves */ way: number; /** degrees off the middle of the goal, and off the hips */ mid: number; hips: number; /** where it gets to the goal line, and where the keeper stands, metres off the middle */ z: number; gk: number; out: boolean }
  const one = (seed: number, human: boolean, steady = -1) => {
    const s = new Sim({ half: 600, difficulty: 0.76, seed, human }, [0.8, 0.8]), I = newInput(), b = s.ball, p = s.ps[7], from = s.ps[6], d = s.dir[0]; s.phase = 'play'; s.set = null; for (const q of s.ps) { const i = q.idx; q.x = q.team ? (i ? -30 : d * 49) : d * (i ? -40 : -49); q.z = i ? (i - 5.5) * 5 : 0; q.cool = 0; }
    p.x = F.HX - 12; p.z = 0; from.x = p.x + 5; from.z = -12; p.face = Math.atan2(from.x - p.x, from.z - p.z); from.face = p.face + Math.PI; s.now = 0.8; s.sinceKick = 0; s.putBall(from.x + Math.sin(from.face) * 0.5, from.z + Math.cos(from.face) * 0.5); s.gain(from); s.ctrl = from; s.startKick(from, 'pass', 0.3, 0, 0, p);
    let out: Hit | null = null, i = 0; const emit = s.emit.bind(s); s.emit = (e) => { emit(e); if (e.e !== 'kick' || e.p !== p || out) return; const a = Math.atan2(b.vx, b.vz), G = s.reach(s.goalX(0)); out = { step: i, way: a, mid: Math.abs(wrap(a - Math.atan2(s.goalX(0) - p.x, -p.z))) * DEG, hips: Math.abs(wrap(a - p.face)) * DEG, z: G ? G.z : 99, gk: s.gk(1).z, out: !G || Math.abs(G.z) > F.GW || G.y > F.GH }; };
    for (; i < 102 && !out; i++) {
      if (i === steady) { const luck = s.rng.gauss.bind(s.rng); s.rng.gauss = () => luck() * 0; }      // drawn all the same: everything else falls as it did
      if (human) hold(I, 'shoot', i >= 12 && i < 34); s.step(DT, I); tick(I);
    }
    return out as Hit | null;
  };
  for (const human of [true, false]) {
    const a = Array.from({ length: 400 }, (_, i) => { const hit = one(i + 1, human), meant = hit && one(i + 1, human, hit.step); return hit && meant && { ...hit, meant, off: Math.abs(wrap(hit.way - meant.way)) * DEG }; }).filter((q) => !!q), least = human ? 395 : 100, name = human ? 'tuş' : 'bilgisayar';
    const off = a.map((q) => q.off), mid = a.map((q) => q.mid), hips = a.map((q) => q.hips), over = (x: number[]) => x.filter((v) => v > 20).length, wide = over(off), angles = (x: number[]) => `orta ${mean(x).toFixed(1)}° %95 ${part(x, 0.95).toFixed(1)}° en çok ${top(x).toFixed(1)}°, 20° üstü ${over(x)}`;
    const miss = rms(a.map((q) => q.z - q.meant.z)), far = top(a.map((q) => Math.abs(q.meant.z))), astray = a.filter((q) => q.meant.out).length, open = a.filter((q) => q.meant.z * q.gk < 0).length / a.length, both = volley({ keys: human }, 400), wrong = faults(both);
    console.log(`  ${name}: ${a.length} şut, hedeften sapma ${angles(off)}; kalça orta ${mean(hips).toFixed(1)}° %95 ${part(hips, 0.95).toFixed(1)}°; ${a.filter((q) => q.out).length} dışarı\n    bilgi, kale ortasından açı: ${angles(mid)}`);
    check(`${name}: gövde vurduğu yöne dönük, 20° sınırı tohum şansına kalmıyor`, a.length > least && part(hips, 0.95) < 21 && wide <= a.length * 0.02, `kalça %95 ${part(hips, 0.95).toFixed(1)}°, %${((100 * wide) / a.length).toFixed(1)} sınır dışı`);
    check(`${name}: hedef iki köşenin arasında, kalecinin boş bıraktığı yanda; dışarı giden yalnız şanstan`, !astray && far <= LIMIT.corner && open >= LIMIT.open[human ? 0 : 1], `en uzak hedef ${far.toFixed(2)} m, %${pc(open, 1)} boş yana, ${astray} hedef dışarıda`);
    check(`${name}: hedefe göre ne kusursuz ne kör`, miss > LIMIT.spread[0] && miss < LIMIT.spread[1], `yan hata ${miss.toFixed(2)} m`);
    check(`${name}: iki kale, iki takım, aim.ts'in sınırları`, both.length > least && !wrong.length, wrong.join(', ') || summary(both).trim());
  }
}

head('5. PASLAR  (top gelirken ya da ayağında, her yöne, araya biri girmiş ya da yol açık)');
{
  const most = (power: number) => LIMIT.light + (LIMIT.full - LIMIT.light) * Math.min(1, Math.max(0, (power - LIMIT.tap) / (1 - LIMIT.tap)));
  for (const key of ['pass', 'through', 'lob'] as const) {
    const a: Strike[] = []; for (const from of [undefined, 0, 60, 120, 180]) for (const way of [0, 60, 120, 180]) for (const ticks of [5, 18, 34]) for (const mate of [9, 18, 28]) for (const foe of [false, true]) { const r = strike({ key, from, way: way + (from ?? 0), look: from ?? 0, v: 15, ticks, mate, foe, D: 50, seed: 3 + ticks + mate, mirror: ticks % 2 ? 1 : -1 }); if (r) a.push(r); }
    const g = a.filter((q) => q.kind === 'pass' || q.kind === 'through'), fast = g.filter((q) => q.v > most(q.power) + LIMIT.slack), odd = a.filter((q) => !q.heel && q.v > LIMIT.strong && q.hips > LIMIT.turned), v = get(a, (q) => q.v), tap = get(a.filter((q) => q.power <= LIMIT.tap), (q) => q.v);
    console.log(`  ${key.padEnd(8)} ${a.length} vuruş, ${a.filter((q) => q.first).length} gelişine, ${a.filter((q) => q.air).length} havadan: orta ${mean(v).toFixed(1)}, en çok ${top(v).toFixed(1)} m/s, kısa basış en çok ${top(tap).toFixed(1)} m/s, kalça en çok ${top(get(a.filter((q) => !q.heel), (q) => q.hips)).toFixed(0)}°`);
    check(`${key}: şut hızında değil, gövdeye ters sert vuruş yok`, !fast.length && !odd.length && top(v) <= LIMIT.full + LIMIT.slack, `${fast.length} hızlı, ${odd.length} ters`);
  }
}

head('6. KALE AĞZI  (boş kaleye, direğe ve üst direğe değmeden)');
{
  let n = 0, goals = 0, jump = 0; const lost: string[] = []; for (const vx of [6, 14, 22, 31]) for (const vz of [-6, 0, 6]) for (const y of [0.3, 1.3, 2.3]) for (const z of [-3.7, -3.5, -2, 0, 2, 3.5, 3.7]) for (let j = 0; j < 6; j++) {
    const s = new Sim({ half: 6000, difficulty: 0.76, seed: 1, human: true }, [0.8, 0.8]), I = newInput(), b = s.ball, x = 1.2 + j * 0.031, T = x / vx; s.dir = [1, -1]; s.set = null; s.setPhase('play'); for (const q of s.ps) { s.resetTo(q); q.x = -40 + q.id; q.z = 25; } s.putBall(F.HX - x, z - vz * T); Object.assign(b, { y, vx, vz, vy: 5.75 * T, last: s.ps[9], lastTeam: 0 }); s.sinceKick = 1; n++;
    for (let i = 0; i < 40 && !s.score[0]; i++) { const bx = b.x, bz = b.z, v = hyp(b.vx, b.vz); s.step(DT, I); if (hyp(b.x - bx, b.z - bz) / DT > v + 2) jump++; } if (s.score[0]) goals++; else lost.push(`${vx}/${vz} m/s z ${z} y ${y}`);
  }
  check('çerçevenin içinden geçen top goldür, dışarı sıçramaz', goals === n && !jump, `${goals}/${n} gol, ${jump} sıçrama ${lost.slice(0, 4).join(', ')}`);
}

head(`7. BİLGİSAYAR MAÇLARI  (${MATCHES} maç)`);
{
  let shots = 0, on = 0, goals = 0, first = 0; const hips: number[] = [], slip: number[] = [], speed: number[] = []; for (let g = 0; g < MATCHES; g++) {
    const s = new Sim({ half: 110, difficulty: 0.76, seed: 50 + g, human: false }, [0.8, 0.8]), I = newInput(), b = s.ball, emit = s.emit.bind(s); s.emit = (e) => { emit(e); if (e.e !== 'kick' || e.kind !== 'shot' || s.rules.direct) return; const p = e.p, a = Math.atan2(b.vx, b.vz), G = s.reach(s.goalX(p.team)); shots++; if (G && Math.abs(G.z) < F.GW && G.y < F.GH) on++; if (p.kick!.first) first++; hips.push(Math.abs(wrap(a - p.face)) * DEG); slip.push(Math.abs(p.vx * Math.cos(a) - p.vz * Math.sin(a))); speed.push(hyp(b.vx, b.vz)); };
    s.setPhase('kickoff'); for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) { s.step(DT, I); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); } goals += s.score[0] + s.score[1];
  }
  console.log(`  maç başına ${(shots / MATCHES).toFixed(2)} şut (${first} tanesi gelişine), %${pc(on, shots)} kaleye, ${(goals / MATCHES).toFixed(2)} gol; ${mean(speed).toFixed(1)} m/s, kalça %95 ${part(hips, 0.95).toFixed(0)}°, yana kayma orta ${mean(slip).toFixed(1)} %95 ${part(slip, 0.95).toFixed(1)} m/s`);
  check('hücumlar ne ölür ne taşar', shots / MATCHES > 4 && goals / MATCHES > 1.5 && goals / MATCHES < 4.5); check('kayarak tam güç vuran yok', part(slip, 0.95) < LIMIT.slip, `${part(slip, 0.95).toFixed(1)} m/s`);
}
head('KOMUTLAR'); check('hiçbir şut ya da pas yutulmaz', !swallowed, `${asked - swallowed}/${asked}`);
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
