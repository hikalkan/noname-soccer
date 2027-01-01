// node tools/parryways.ts [matches] - one hand at full stretch: what becomes of the ball, and who knows it when
// 1. the hand alone: the same ball a thousand times, one thing about it changed. The palm in time slaps it out, a hand that is late lets it spring up, fingertips only show it on, however far in front of his line he is. And what its spin and its way across do to that
// 2. spin and turf: which way a ball that bends breaks where it comes down
// 3. real shots at both ends: all three of them happen, each where the hand explains it, none goes in by itself. With a table of how far, how high, how late and how hard they were
// 4. nobody of the computer's swings at the second ball before he has seen it, and how long that takes does not go by the clock of the match
// 5. whole matches: the same table, how many of these balls end as a corner, and the same seed twice
// Every limit is measured from the ball, nothing is imported from parry.ts but the touch itself; the exit code is 1 when one of them is broken.
import { lerp, Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { reachTime } from '../src/game/keeper.ts';
import { beat } from '../src/game/parry.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl, type Save, type SaveKind } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 30), DT = 1 / 60, DEG = 180 / Math.PI, IDLE = newInput(), hyp = Math.hypot, T0 = Date.now();
let R = new Rng(3), bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };
const pc = (u: number) => `%${(100 * u).toFixed(1)}`, share = <T>(a: T[], f: (x: T) => boolean) => (a.length ? a.filter(f).length / a.length : 0);
const mid = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0;

// ------------------------------------------------------------------ what a match asks of that hand
/** one hand at full stretch, as it has really come to it: metres he has flown, how high the ball was, the seconds he had to spare (below 0 his hand was still on its way), metres to his line, the pace it came with, m/s, and how it left him: up the pitch, up, and to the side he has thrown himself to */
interface Contact { need: number; y: number; spare: number; room: number; v: number; way: [number, number, number] }
/** `d` = the way up the pitch for him, `v` = the pace one step before */
const contact = (k: Save, b: { vx: number; vy: number; vz: number }, d: number, v: number): Contact => { const need = hyp(k.x - k.x0, k.z - k.z0), sg = Math.sign(Math.abs(k.z - k.z0) > 0.3 ? k.z - k.z0 : k.z) || 1; return { need, y: k.y, spare: k.hit - reachTime(need, k.y), room: F.HX + k.x * d, v, way: [b.vx * d, b.vy, b.vz * sg] }; };
const up = (c: Contact) => c.way[0] > 0 && Math.atan2(c.way[1], hyp(c.way[0], c.way[2])) > 0.3, flat = (c: Contact) => c.way[0] > 0 && !up(c), gone = (c: Contact) => c.way[0] <= 0;
/** how many there were of each kind, and what has become of them: slapped / sprung up / shown on past the frame, in per cent. Off the turf a slap jumps up as well */
const table = (a: Contact[]) => {
  const cell = (q: Contact[]) => (q.length ? `${q.length} (${[flat, up, gone].map((f) => (100 * share(q, f)).toFixed(0)).join('/')})` : '-'), cut = (at: number[]) => [-Infinity, ...at].map((lo, i) => ({ lo, hi: at[i] ?? Infinity, name: i === 0 ? `<${at[0]}` : i === at.length ? `${lo}+` : `${lo}-${at[i]}` }));
  const FAR = [1, 2.1, 2.4, 2.7, 3], HIGH = [0.9, 1.5, 2.05, 2.3, 2.55], rows: [string, 'need' | 'y' | 'spare' | 'room' | 'v', number[]][] = [['uzanma m', 'need', FAR], ['yükseklik m', 'y', HIGH], ['yedek süre s', 'spare', [0, 0.04, 0.08, 0.12]], ['çizgiye m', 'room', [2, 2.5, 3, 3.5]], ['hız m/s', 'v', [18, 21, 24, 27]]];
  console.log('  adet (tokat/sekme/dışa %)'); for (const [name, key, at] of rows) console.log(`    ${name.padEnd(13)} ${cut(at).map((c) => `${c.name}: ${cell(a.filter((x) => x[key] >= c.lo && x[key] < c.hi))}`).join(' | ')}`);
  for (const f of cut(FAR)) console.log(`    uzanma ${f.name.padEnd(8)} yükseklik ${cut(HIGH).map((h) => `${h.name}: ${cell(a.filter((x) => x.need >= f.lo && x.need < f.hi && x.y >= h.lo && x.y < h.hi))}`).join(' | ')}`);
};

// ------------------------------------------------------------------ 1. the hand alone
interface Touch { /** pace of the shot, m/s */ v: number; /** metres he had to fly for it, how high it is, and the seconds he had */ need: number; y: number; hit: number; /** metres from there to his line */ room: number; /** degrees off the straight way in, + = it goes across to the side he flies to */ from: number; /** m/s² it bends, + = out to that side */ spin: number; /** which keeper, which side of him, and the dice */ team: 0 | 1; side: 1 | -1; seed: number }
interface Off { /** up the pitch, up, and out to his side, m/s */ way: [number, number, number]; kept: number; /** what is left of the bend, + as above */ spin: number; how: 'dışa' | 'tokat' | 'sekme'; /** degrees up the pitch from straight out to the side */ back: number; /** the highest it gets, and how far away it is a second later, m */ top: number; far: number; /** all by itself it goes in */ inward: boolean }
const LAB = new Sim({ half: 600, difficulty: 0.76, seed: 77, human: false }, [0.8, 0.8]);
/** in good time for a ball a good two metres away */ const READY: Touch = { v: 24, need: 2.2, y: 1.2, hit: 0.55, room: 1.75, from: 0, spin: 0, team: 0, side: 1, seed: 1 }, /** the same one, and his hand is still on its way */ LATE = { hit: 0.34 }, /** further away than any palm gets, with time enough */ TIPS = { need: 3.25, hit: 0.68 };
function touch(change: Partial<Touch>): Off {
  const c = { ...READY, seed: 1 + Math.floor(R.next() * 1e9), ...change }, s = LAB, g = s.gk(c.team), d = s.dir[c.team], b = s.ball, a = c.from / DEG, x = d * (c.room - F.HX), z = c.side * c.need, kind: SaveKind = c.y < 0.62 ? 'low' : c.y < 1.5 ? 'mid' : 'top'; s.wet = 0; s.rng.s = c.seed; for (const p of s.ps) p.off = p !== g;
  Object.assign(g, { x: d * (c.room - 0.13 - F.HX), z: c.side * Math.max(c.need * 0.22, c.need - 1.12), vx: 0, vz: c.side * 5, face: (Math.PI / 2) * d, skill: 0.8 }); s.putBall(x, z); b.y = c.y; b.vx = -d * c.v * Math.cos(a); b.vy = 0; b.vz = c.side * c.v * Math.sin(a);
  const save: Save = { kind, side: c.side, hit: c.hit, x, y: c.y, z, x0: d * (c.room - 0.25 - F.HX), z0: 0, px: g.x, pz: g.z, land: c.hit, out: 'tip', done: true, shot: true }; beat(s, g, save, false, false, -d * c.side * c.spin);
  const way: Off['way'] = [b.vx * d, b.vy, b.vz * c.side], r: Off = { way, kept: hyp(...way) / c.v, spin: -d * c.side * b.curl, how: way[0] <= 0 ? 'dışa' : way[1] > 1.5 ? 'sekme' : 'tokat', back: Math.atan2(way[0], way[2]) * DEG, top: b.y, far: 0, inward: false }, q = s.ghost();
  for (let i = 1; i <= 180; i++) {
    const u0 = F.HX + q.x * d, y0 = q.y, z0 = q.z; s.fly(q, DT, false); r.top = Math.max(r.top, q.y); if (i <= 60) r.far = hyp(q.x - x, q.z - z);
    const u = F.HX + q.x * d; if (u < 0) { const k = u0 / (u0 - u); r.inward = Math.abs(lerp(z0, q.z, k)) < F.GW && lerp(y0, q.y, k) < F.GH; break; }      // where it crosses the line, not where the step after that has it
  } return r;
}
const many = (change: Partial<Touch>, n = 1500) => Array.from({ length: n }, () => touch(change)), of = (a: Off[], how: Off['how']) => a.filter((o) => o.how === how), part = (a: Off[], how: Off['how']) => share(a, (o) => o.how === how);
console.log('1. Yalnız el, tam uzanışta');
{
  const row = (name: string, unit: string, key: keyof Touch, values: number[], rest: Partial<Touch> = {}) => { const all = values.map((v) => many({ ...rest, [key]: v })); console.log(`  ${name.padEnd(12)} ${values.map((v, i) => `${v}${unit}: tokat ${pc(part(all[i], 'tokat'))} sekme ${pc(part(all[i], 'sekme'))} dışa ${pc(part(all[i], 'dışa'))}`).join(' | ')}`); return all; };
  const falls = (a: number[]) => a.every((x, i) => !i || x < a[i - 1] + 0.03) && a[a.length - 1] < a[0] - 0.2;
  const time = row('süre', ' s', 'hit', [0.34, 0.42, 0.5, 0.58]), way = row('uzanma', ' m', 'need', [2.1, 2.4, 2.7, 3, 3.3], { hit: 0.68 }), high = row('yükseklik', ' m', 'y', [1.2, 2, 2.2, 2.45]), pace = row('hız', ' m/s', 'v', [18, 24, 30], LATE);
  const ready = many({}), late = many(LATE), tips = many(TIPS), slaps = of(ready, 'tokat'), springs = of(late, 'sekme');
  ok('avucu vaktinde orada olan yana, sahanın içine tokatlar', slaps.length > ready.length * 0.45 && part(ready, 'sekme') < 0.05, `tokat ${pc(slaps.length / ready.length)}, sekme ${pc(part(ready, 'sekme'))}`); ok('eli henüz yoldaysa top elinden yukarı seker', springs.length > late.length * 0.6, pc(springs.length / late.length));
  ok('yalnız parmak ucuyla yetişen kornere çeler', part(tips, 'dışa') > 0.95, pc(part(tips, 'dışa'))); ok('geç kaldıkça sektirir', falls(time.map((a) => part(a, 'sekme')))); ok('uzandıkça sahada tutamaz', falls(way.map((a) => 1 - part(a, 'dışa')))); ok('başının üstünde de öyle', falls(high.map((a) => 1 - part(a, 'dışa'))));
  const med = (a: Off[], f: (o: Off) => number) => mid(a.map(f)); ok('seken yükselir ve yakında kalır, tokat alçak ve uzağa gider', med(springs, (o) => o.top) > med(slaps, (o) => o.top) + 0.4 && med(springs, (o) => o.far) < med(slaps, (o) => o.far) - 0.8, `tepe ${med(springs, (o) => o.top).toFixed(1)} ve ${med(slaps, (o) => o.top).toFixed(1)} m, 1 s sonra ${med(springs, (o) => o.far).toFixed(1)} ve ${med(slaps, (o) => o.far).toFixed(1)} m`);
  const flies = pace.map((a) => med(of(a, 'sekme'), (o) => o.far)); ok('sert gelen daha uzağa patlar', flies.every((x, i) => !i || x > flies[i - 1] + 0.3), flies.map((x) => x.toFixed(1)).join(' < ') + ' m');

  // in a match he meets it further in front of his line than up here, and it comes across to the far post: from there past the frame is hardly a turn, and still a whole palm does not let it by
  const REAL = { from: 10, v: 27 }, ROOMS = [1.75, 2.5, 3.25, 4], open = row('açıklık', ' m', 'room', ROOMS, REAL), edge = row('uzanma, 3.2 m', ' m', 'need', [2.1, 2.4, 2.7, 3, 3.3], { ...REAL, room: 3.2, hit: 0.68 }), stays = (a: Off[]) => 1 - part(a, 'dışa');
  ok('çizgisinden açıkken de avucuyla sahada tutar', open.every((a) => stays(a) > 0.6), open.map((a) => pc(stays(a))).join(', ')); ok('orada da parmak ucuyla yetiştiğini dışarı çeler', part(edge[4], 'dışa') > 0.95 && part(edge[3], 'dışa') > 0.85, `${pc(part(edge[3], 'dışa'))}, ${pc(part(edge[4], 'dışa'))}`); ok('arada hiçbiri kural değildir', stays(edge[1]) > 0.2 && stays(edge[1]) < 0.85 && falls(edge.map(stays)), `2.4 m'de sahada ${pc(stays(edge[1]))}`);
  const blind = many({ ...REAL, room: 3.2, hit: 0.34 }); ok('orada da geç kalan el nişan alamaz, sektirir', part(blind, 'sekme') > 0.6, pc(part(blind, 'sekme')));
  const cross = [-15, 0, 15].map((from) => med(of(many({ from }), 'tokat'), (o) => o.back)); ok('uzak direğe gelen yana, yakın direğe gelen geri çıkar', cross[0] > cross[1] + 3 && cross[1] > cross[2] + 3, cross.map((x) => x.toFixed(0) + '°').join(' > '));

  // spin: out to the side of the dive, none, in to the middle
  const bent = [6, 0, -6].map((spin) => of(many({ spin }), 'tokat')), to = bent.map((a) => med(a, (o) => o.back)); ok('falso eldivende tersine tutunur: dışa kıvrılan geri, içe kıvrılan yana gider', to[0] > to[1] + 6 && to[2] < to[1] - 6, to.map((x) => x.toFixed(0) + '°').join(' > '));
  ok('dönüşünün azını yanında götürür, falsosuz top falso almaz', bent[0].every((o) => o.spin > 0 && o.spin < 3) && bent[2].every((o) => o.spin < 0 && o.spin > -3) && bent[1].every((o) => o.spin === 0), bent.map((a) => med(a, (o) => o.spin).toFixed(1)).join(', ') + ' m/s²');

  const any = (): Partial<Touch> => ({ v: R.range(12, 34), need: R.range(2.1, 3.6), y: R.range(0.13, 2.5), hit: R.range(0.3, 0.7), from: R.range(-20, 35), spin: R.range(-12, 12), team: R.next() < 0.5 ? 0 : 1, side: R.next() < 0.5 ? 1 : -1 });
  /** a shot, and a keeper as far in front of his line as in a match */ const real = (): Partial<Touch> => ({ ...any(), v: R.range(21, 33), room: R.range(1.9, 3.6) });
  const out = Array.from({ length: 4000 }, () => touch(real())); ok('çizgisinden açıkken de öyle: hız katmaz, kendi kalesine ve ortaya çelmez', out.every((o) => o.kept < 1 && !o.inward && (o.how === 'dışa' || o.way[2] > -0.01)), `kaleye ${out.filter((o) => o.inward).length}/${out.length}`);
  const all = Array.from({ length: 6000 }, () => touch(any())), field = all.filter((o) => o.how !== 'dışa'); ok('hiçbir temas hız kazandırmaz', all.every((o) => o.kept < 1), `en çok ${Math.max(...all.map((o) => o.kept)).toFixed(2)} kat`); ok('hiçbiri kendi kalesine gitmez, falsoyla ve sekerek de', !all.some((o) => o.inward), `${all.filter((o) => o.inward).length}/${all.length}`);
  ok('sahaya döneni ortaya değil kendi yanına çeler', field.every((o) => o.way[2] > -0.01), `${field.filter((o) => o.way[2] <= -0.01).length}/${field.length}`); ok('aynı yöne sekip durmaz', mid(field.map((o) => o.back), 0.9) - mid(field.map((o) => o.back), 0.1) > 18, [0.1, 0.5, 0.9].map((u) => mid(field.map((o) => o.back), u).toFixed(0) + '°').join(' - '));
  let off = 0; for (let i = 0; i < 400; i++) { const c = { ...(i % 2 ? real() : any()), seed: 1 + i * 977 }, a = touch({ ...c, team: 0 }), z = touch({ ...c, team: 1 }); off = Math.max(off, ...a.way.map((x, k) => Math.abs(x - z.way[k])), Math.abs(a.spin - z.spin), Math.abs(a.far - z.far)); } ok('iki kalede, iki takımda aynı zarla aynı top', off < 1e-9, `en çok ${off.toExponential(1)}`);
}

// ------------------------------------------------------------------ 2. spin and turf
console.log('\n2. Falso ve çim');
{
  /** a ball comes down at `v` m/s; `end` = which way it goes. Degrees it turns in the step in which it touches the turf, + = to the side it is bending to, and the share of its pace that is left */
  const bounce = (v: number, spin: number, wet: number, end = 1) => { LAB.wet = wet; const q = { x: 0, y: 0.8, z: 0, vx: end * v, vy: -4, vz: 0, curl: end * spin, lift: 0 }; for (let i = 0; i < 60; i++) { const { vx, vy, vz } = q; LAB.fly(q, DT, false); if (vy < 0 && q.vy > 0) return { turn: (Math.atan2(q.vz, q.vx * end) - Math.atan2(vz, vx * end)) * DEG * (Math.sign(spin) || 1), kept: hyp(q.vx, q.vz) / hyp(vx, vz), left: q.curl * end }; } throw new Error('sahne bozuk: top yere düşmedi'); };
  const dry = bounce(16, 6, 0), wet = bounce(16, 6, 1), slow = bounce(8, 6, 0), none = bounce(16, 0, 0), other = bounce(16, -6, 0), far = bounce(16, 6, 0, -1), wild = bounce(3, 13, 0); LAB.wet = 0;
  ok('sekerken kıvrıldığı yana biraz daha kırılır', dry.turn > 1.2 && dry.turn < 5, `${dry.turn.toFixed(1)}°`); ok('ıslakta daha az, yavaş topta daha çok', wet.turn < dry.turn - 0.4 && slow.turn > dry.turn + 1, `ıslak ${wet.turn.toFixed(1)}°, yavaş ${slow.turn.toFixed(1)}°`); ok('falsosuz top düz seker', none.turn === 0 && none.left === 0);
  ok('iki yana ve iki kaleye aynı', Math.abs(other.turn - dry.turn) < 1e-9 && Math.abs(far.turn - dry.turn) < 1e-9); ok('hız kazanmaz, dönüşünün çoğu çimde kalır', [dry, wet, slow, none, wild].every((q) => q.kept < 0.98) && dry.left < 3, `hızın ${dry.kept.toFixed(2)} katı, falso 6 → ${dry.left.toFixed(1)}`); ok('en falsolu yavaş top da savrulmaz', wild.turn < 14, `${wild.turn.toFixed(1)}°`);
}

// ------------------------------------------------------------------ 3. real shots
interface Shot extends Contact { end: 0 | 1; dist: number; result: 'korner' | 'gol' | 'oyunda' }
/** nobody on the pitch but a keeper and the man who shoots, as in tools/rebounds.ts, but the ball bends. Null when it is no save at full stretch */
function shoot(n: number): Shot | null {
  const t = (n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.76, seed: 60000 + n, human: false }, [0.8, 0.8]), g = s.gk(t), by = s.mates(1 - t)[9], d = s.dir[t], b = s.ball, dist = R.range(8, 25), z0 = R.range(-9, 9), y = R.next() < 0.35 ? R.range(0.15, 0.7) : R.range(0.7, 2.55), z = R.range(-3.85, 3.85), v = R.range(18, 32), L = hyp(dist, z0), o = Math.min(3.4, 0.9 + L * 0.1);
  for (const p of s.ps) p.off = p !== g && p !== by; s.setPhase('play'); s.set = null; s.now = 1; s.wet = (n >> 1) & 1; Object.assign(g, { x: d * ((dist / L) * o - F.HX), z: (z0 / L) * o + R.range(-0.5, 0.5), face: (Math.PI / 2) * d, react: R.range(0.1, 0.19) }); Object.assign(by, { x: d * (dist + 0.5 - F.HX), z: z0, cool: 2 });
  s.putBall(d * (dist - F.HX), z0); b.curl = R.range(-7, 7); (s as any).launch(-d * F.HX, y, z, hyp(dist, z - z0) / v); b.last = by; b.lastTeam = by.team; s.sinceKick = 0; b.shot = { by, t: 0, on: false, fine: false, dist, pen: false }; s.lastShot = { by, t: s.now };
  let r: Shot | null = null; for (let i = 0, after = 0; i < 260 && after < 110; i++) {
    const came = hyp(b.vx, b.vy, b.vz); s.step(DT, IDLE); if (!r && s.events.some((e) => e.e === 'save')) { const k = g.save!; if (k.out !== 'tip') return null; r = { ...contact(k, b, d, came), end: t, dist, result: 'oyunda' }; } s.events.length = 0; if (r) after++;
    if ((s.phase as string) === 'goal') { if (r) r.result = 'gol'; break; } if (s.phase !== 'play') { if (r && s.set?.kind === 'corner') r.result = 'korner'; break; } if (b.owner) break;
  } return r;
}
console.log('\n3. Gerçek şutlar, falsolu');
{
  R = new Rng(29); const N = 4000, all = Array.from({ length: N }, (_, n) => shoot(n)).filter((r) => r !== null), clear = all.filter((r) => r.y > 0.9) /* off the turf a slap jumps up as well: there the two look alike */, back = all.filter((r) => r.way[0] > 0), corner = share(all, (r) => r.result === 'korner');
  console.log(`  ${N} şut, uzanarak ${all.length} kurtarış: korner ${pc(corner)}, sahaya dönen ${pc(back.length / all.length)}; bel üstünde tokat ${pc(share(clear, flat))}, sekme ${pc(share(clear, up))}`);
  table(all); ok('tokat da sekme de korner de olur', share(clear, flat) > 0.15 && share(clear, up) > 0.04 && corner > 0.4, `${clear.length} temas`); ok('uzanınca hep korner değildir', corner < 0.72, pc(corner));
  // each of them has its reason: how much of the hand was there, and when
  const last = all.filter((r) => r.need > 3 || r.y > 2.5), palm = all.filter((r) => r.need < 2.4 && r.y < 2.05 && r.spare > 0.05), hands = clear.filter((r) => r.need < 2.6 && r.y < 2.2), late = hands.filter((r) => r.spare < 0), calm = hands.filter((r) => r.spare > 0.08);
  ok('gerçekten son parmak ucuyla yetiştiği dışarı gider', last.length > 10 && share(last, gone) > 0.9, `${pc(share(last, gone))} (${last.length})`); ok('avucu vaktinde arkasındaysa çoğu sahada kalır', palm.length > 20 && share(palm, gone) < 0.5, `dışa ${pc(share(palm, gone))} (${palm.length})`); ok('sektiren geç kalan eldir', late.length > 5 && share(late, up) > share(calm, up) + 0.2, `geç ${pc(share(late, up))} (${late.length}), vaktinde ${pc(share(calm, up))} (${calm.length})`);
  ok('çeldiği top kendi başına gol olmaz', all.filter((r) => r.result === 'gol').length <= all.length * 0.01, `${all.filter((r) => r.result === 'gol').length}/${all.length}`);
  const near = back.filter((r) => r.y > 0.9 && r.dist < 14), wide = back.filter((r) => r.y > 0.9 && r.dist > 18); ok('yakından gelen daha çok sektirir, uzaktan gelen tokatlanır', near.length > 5 && wide.length > 5 && share(near, up) > share(wide, up), `14 m içinden ${pc(share(near, up))} (${near.length}), 18 m dışından ${pc(share(wide, up))} (${wide.length})`);
  const a = back.map((r) => Math.atan2(r.way[0], r.way[2]) * DEG); ok('aynı yöne sekip durmaz', mid(a, 0.9) - mid(a, 0.1) > 18, [0.1, 0.5, 0.9].map((u) => mid(a, u).toFixed(0) + '°').join(' - ')); const in0 = [0, 1].map((t) => share(all.filter((r) => r.end === t), (r) => r.way[0] > 0)); ok('iki kalede aynı', Math.abs(in0[0] - in0[1]) < 0.12, in0.map(pc).join(' ve '));
}

// ------------------------------------------------------------------ 4. who knows it when
/** a keeper on the turf, the ball that has just come off him, and one of the computer's men in front of goal. `eyes` = false: he knows at once where it goes, as a match without that rule. `after` = m/s of the ball up the pitch, up, and to the side the keeper lies on; `person` = somebody plays that man, then the keeper is of side 1 */
function second(t: 0 | 1, end: 1 | -1, tick: number, eyes: boolean, away: number, from: [number, number], after: [number, number, number], person = false) {
  const s = new Sim({ half: 600, difficulty: 0.95, seed: 900, human: person }, [0.8, 0.8]), g = s.gk(t), p = s.mates(1 - t)[9], b = s.ball; s.dir = (end > 0) === (t === 0) ? [1, -1] : [-1, 1]; const d = s.dir[t]; if (!eyes) s.rescue.blind = () => false; for (const q of s.ps) q.off = q !== g && q !== p; s.setPhase('play'); s.set = null; s.now = 9; s.tick = tick;
  Object.assign(p, { x: d * (away - F.HX), z: 0, vx: 0, vz: 0, face: Math.atan2(-d, 0) }); Object.assign(g, { x: d * (1.2 - F.HX), z: 1.4, face: (Math.PI / 2) * d }); s.setState(g, 'dive', 'gk_midx'); g.t = 0.4; g.lock = 1.7; g.cool = 0.5; g.save = { kind: 'mid', side: 1, hit: 0.4, x: d * (1.3 - F.HX), y: 1, z: 2.5, x0: g.x, z0: 0, px: g.x, pz: g.z, land: 0.7, out: 'parry', done: true, shot: true };
  s.putBall(d * (from[0] - F.HX), 0); b.y = from[1]; b.vx = d * after[0]; b.vy = after[1]; b.vz = after[2]; b.last = g; b.lastTeam = t; s.turnedAt = s.now; s.stray = true; s.sinceKick = 1; s.lastShot = { by: p, t: 8.5 }; if (person) s.ctrl = p; return { s, p, b };
}
console.log('\n4. İkinci topu kim ne zaman görür');
{
  /** seconds after which each of 240 such men strikes at goal, for those who do: two in three get it at the height of a volley, the others along the turf. A person has the shot button tapped as soon as the ball is off the keeper */
  const strikes = (eyes: boolean, person = false) => {
    R = new Rng(31); const at: number[] = []; for (let n = 0; n < 240; n++) {
      const T = R.range(0.17, 0.29) /* until it is with him */, v = R.range(7, 11), air = n % 3 > 0, y = air ? R.range(0.75, 1) : F.BALL, I = newInput(), { s, p, b } = second(person ? 1 : ((n & 1) as 0 | 1), n & 2 ? 1 : -1, n % 5, eyes, R.range(8, 12), [0, y], [v, air ? 0.5 * 11.5 * T + R.range(-0.4, 0.2) : 0, 0], person); b.x = p.x - Math.sign(b.vx) * v * T;
      for (let i = 0; i < 45 && s.phase === 'play'; i++) { I.shoot.pressed = I.shoot.down = person && i === 0; I.shoot.released = person && i === 1; s.step(DT, I); if (s.events.some((e) => e.e === 'kick' && e.p === p && b.shot?.by === p)) { at.push(s.now - 9); break; } s.events.length = 0; }
    } return at;
  };
  const was = strikes(false), now = strikes(true), hand = strikes(true, true), soon = (a: number[]) => a.filter((x) => x < 0.3).length; ok('tuşa basan kişi bekletilmez, vuruşu hemen çıkar', soon(hand) > 5, `0.3 s'den önce ${soon(hand)}/240`); ok('kimse görmediği ikinci topa vurmaz', !soon(now), `0.3 s'den önce ${soon(was)} → ${soon(now)}, en erken ${Math.min(9, ...was).toFixed(2)} → ${Math.min(9, ...now).toFixed(2)} s`); ok('ölçüm boş değil: hemen bilen vururdu', soon(was) > 5, `${soon(was)}/240`);
  /** steps until his side sends him after the ball */ const sees = (tick: number, after: [number, number, number], t: 0 | 1 = 0, end: 1 | -1 = 1) => { const { s, p } = second(t, end, tick, true, 14, [4, F.BALL], after); for (let i = 1; i < 60; i++) { s.step(DT, IDLE); s.events.length = 0; if (i > 6 && s.inter[p.team] === p) return i; } return 60; };
  const each = (after: [number, number, number]) => [0, 1, 2, 3, 4].flatMap((k) => ([0, 1] as const).flatMap((t) => ([1, -1] as const).map((end) => sees(k, after, t, end)))), out = each([2, 0, 6]), other = each([2, 0, -6]), span = (a: number[]) => [Math.min(...a), Math.max(...a)].map((x) => (x * DT).toFixed(2)).join('-'); ok('gördüğü an maçın saatine, kaleye ve takıma göre değişmez', new Set(out).size === 1 && new Set(other).size === 1, `yattığı yana ${span(out)} s, öbür yana ${span(other)} s`);
  ok('yattığı yana gideni daha çabuk okur, ama yine de görmesi gerekir', out[0] < other[0] && out[0] * DT > 0.2 && other[0] * DT < 0.4, `${(out[0] * DT).toFixed(2)} ve ${(other[0] * DT).toFixed(2)} s`);
}

// ------------------------------------------------------------------ 5. matches
console.log(`\n5. Maçlar (${MATCHES}, bilgisayar bilgisayara karşı)`);
{
  interface Parry { tip: boolean; /** how it came to that hand and how it left it */ hand: Contact | null; /** seconds since, the side that has shot, and what has become of it */ t: number; by: number; end: 'oyunda' | 'korner' | 'gol'; /** seconds until that side shoots again, 9 = it does not */ shot: number; /** who had a leg or a head on its way already when the ball got to the keeper: that one meets it by accident */ up: Pl[]; blind: boolean }
  const match = (m: number) => {
    const s = new Sim({ half: 100, difficulty: 0.76, seed: 7300 + m, human: false, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), list: Parry[] = []; let last: Parry | null = null, goals = 0, log = ''; s.setPhase('kickoff');
    for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) {
      const came = hyp(s.ball.vx, s.ball.vy, s.ball.vz); s.step(DT, IDLE); if (last) last.t += DT; for (const e of s.events) {
        if (e.e === 'save') { last = null; if (!e.caught && e.by) list.push((last = { tip: e.gk.save?.out === 'tip', hand: e.gk.save ? contact(e.gk.save, s.ball, s.dir[e.gk.team], came) : null, t: 0, by: e.by.team, end: 'oyunda', shot: 9, up: s.ps.filter((p) => p.state === 'kick' && !p.kick?.done), blind: false })); } if (e.e === 'kick' && last && last.shot > 8 && s.ball.shot?.by === e.p && e.p.team === last.by) { last.shot = last.t; last.blind = last.t < 0.2 && !last.up.includes(e.p); }
        if (e.e === 'set' && e.kind === 'corner' && last && last.t < 1.5 && last.shot > 8) last.end = 'korner'; if (e.e === 'goal') { goals++; if (last && last.t < 0.8 && last.shot > 8) last.end = 'gol'; }
      }
      s.events.length = 0; if (i % 600 === 0) log += [s.ball.x, s.ball.z, s.rng.s].join() + ';'; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    } return { list, goals, log: log + [s.score, s.rng.s, s.ball.x, s.ball.z].join() };
  };
  const all = Array.from({ length: MATCHES }, (_, m) => match(m)), P = all.flatMap((x) => x.list), tips = P.filter((p) => p.tip), hands = tips.map((p) => p.hand).filter((c) => c !== null), corner = share(P, (p) => p.end === 'korner'), wide = share(tips, (p) => p.end === 'korner'), shot = P.filter((p) => p.shot < 4);
  console.log(`  ${all.reduce((n, x) => n + x.goals, 0)} gol, ${P.length} çelme: korner ${pc(corner)}; uzanarak ${tips.length}, korner ${pc(wide)}, tokat ${pc(share(hands, flat))}, sekme ${pc(share(hands, up))}; hücumun dört saniye içindeki ikinci şutu ${shot.length}, en erken ${Math.min(9, ...shot.map((p) => p.shot)).toFixed(2)} s`);
  table(hands); ok('köşe üstüne köşe değildir', P.length < 20 || corner < 0.65, `${pc(corner)}, ${P.length} çelme`); ok('uzanınca da her seferinde korner değildir', tips.length < 20 || (wide < 0.8 && share(hands, (c) => !gone(c)) > 0.15), `${pc(wide)}, ${tips.length} uzanış`); ok('çelinen top kendi başına gol olmaz', P.filter((p) => p.end === 'gol').length <= 1, `${P.filter((p) => p.end === 'gol').length}`); ok('hiçbir ikinci şut görülmeden gelmez', !P.some((p) => p.blind), `${P.filter((p) => p.blind).length}/${shot.length}`); ok('aynı tohum, aynı maç', [0, 1, 2].every((m) => m >= MATCHES || match(m).log === all[m].log));
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
