// node tools/looseglove.ts - the ball a keeper gets both hands to, cannot hold and lets drop in front of him
// 1. the hands alone: the same ball a thousand times, one thing about it changed. What decides whether it drops dead or flies off
// 2. real shots: how often it happens, where the ball comes down, how far it rolls
// 3. the same with a forward running in: who gets to it
// Every limit is measured from the ball, nothing is imported from parry.ts but the touch itself; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { beat } from '../src/game/parry.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl, type Save, type SaveKind } from '../src/game/types.ts';

const DT = 1 / 60, /** slower than this off his hands it has been let drop, m/s */ SOFT = 5, hyp = Math.hypot, T0 = Date.now();
let R = new Rng(3), bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); };
const pc = (u: number) => (100 * u).toFixed(1) + '%';
const mid = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0;
const spread = (a: number[], n = 1) => [0.1, 0.5, 0.9].map((u) => mid(a, u).toFixed(n)).join(' - ');
const share = <T>(a: T[], f: (x: T) => boolean) => (a.length ? a.filter(f).length / a.length : 0);

// ------------------------------------------------------------------ 1. the hands alone
interface Touch { /** pace of the shot, m/s */ v: number; /** metres beside the middle of him, and above the turf */ side: number; y: number; /** seconds he had for it */ hit: number; /** degrees off the straight way to the goal */ from: number; skill: number; hot: boolean; tip: boolean; /** a rival that many metres to his left (-1) or right (1), 0 = nobody there */ foe: number }
interface Off { /** pace, up the pitch, up, and towards the side of the contact */ v: number; x: number; y: number; z: number; kept: number }
const EASY: Touch = { v: 20, side: 0.15, y: 1.1, hit: 0.25, from: 0, skill: 0.8, hot: false, tip: false, foe: 0 };
const lab = new Sim({ half: 600, difficulty: 0.76, seed: 77, human: false }, [0.8, 0.8]);
function touch(change: Partial<Touch>): Off {
  const c = { ...EASY, ...change }, s = lab, g = s.gk(0), foe = s.mates(1)[9] ?? s.ps[20], d = s.dir[0], b = s.ball, a = (c.from * Math.PI) / 180, sg = R.next() < 0.5 ? 1 : -1;
  for (const p of s.ps) p.off = p !== g && !(c.foe && p === foe);
  Object.assign(g, { x: d * (1.5 - F.HX), z: 0, vx: 0, vz: 0, face: (Math.PI / 2) * d, skill: c.skill }); Object.assign(foe, { x: d * (4 - F.HX), z: c.foe * 2.5 });
  const kind: SaveKind = c.side < 0.55 ? (c.y < 0.55 ? 'scoop' : c.y < 1.45 ? 'basket' : 'high') : c.y < 0.62 ? 'low' : c.y < 1.5 ? 'mid' : 'top', x = g.x + d * 0.4, z = sg * c.side;
  s.putBall(x, z); b.y = c.y; b.vx = -d * c.v * Math.cos(a); b.vy = 0; b.vz = c.v * Math.sin(a) * (R.next() < 0.5 ? 1 : -1);
  const save: Save = { kind, side: sg, hit: c.hit, x, y: c.y, z, x0: g.x, z0: 0, px: g.x, pz: 0, land: c.hit, out: c.tip ? 'tip' : 'parry', done: true, shot: true };
  beat(s, g, save, c.hot, false); const v = hyp(b.vx, b.vy, b.vz); return { v, x: b.vx * d, y: b.vy, z: b.vz * (c.foe || sg), kept: v / c.v };
}
const many = (change: Partial<Touch>, n = 2000) => Array.from({ length: n }, () => touch(change)), soft = (a: Off[]) => share(a, (o) => o.v < SOFT);
console.log('1. Yalnız eller: yumuşayıp düşen top');
{
  const row = (name: string, unit: string, key: keyof Touch, values: number[], rest: Partial<Touch> = {}) => { const all = values.map((v) => many({ ...rest, [key]: v })); console.log(`  ${name.padEnd(18)} ${values.map((v, i) => `${v}${unit} ${pc(soft(all[i]))}`).join(', ')}`); return all.map(soft); };
  const falls = (a: number[]) => a.every((x, i) => !i || x < a[i - 1] + 0.02) && a[a.length - 1] < a[0] * 0.5;
  const pace = row('hız', ' m/s', 'v', [14, 20, 25, 29, 33]), reach = row('uzanma', ' m', 'side', [0.15, 0.5, 0.8, 1.1]), time = row('süre', ' s', 'hit', [0.3, 0.2, 0.12, 0.05]), high = row('yükseklik', ' m', 'y', [0.2, 1.1, 1.7, 2.2]), angle = row('geliş açısı', '°', 'from', [0, 25, 50]), skill = row('beceri', '', 'skill', [0.6, 0.8, 1]);
  const hot = soft(many({ hot: true })), hard = many({ v: 31, side: 1.1 });
  const stretched = soft(many({ v: 26, side: 1.1 })), tips = soft(many({ v: 26, side: 1.1, tip: true }));      // hard enough that no firm hand leaves it that slow by itself
  ok('hız arttıkça yumuşatamaz', falls(pace) && pace[4] < 0.01, `33 m/s ${pc(pace[4])}`); ok('uzandıkça yumuşatamaz', falls(reach) && stretched < 0.01 && tips < 0.01, `26 m/s: 1.1 m ${pc(stretched)}, parmak ucu ${pc(tips)}`);
  ok('hazırlanacak süre ister', falls(time)); ok('en kolayı göğüs hizası', high[1] > high[0] && high[1] > high[2] && high[2] > high[3]); ok('eğik gelen eldivenden kayar', angle[0] > angle[2] * 1.3); ok('iyi kaleci daha az düşürür', skill[0] > skill[2] * 1.2); ok('ateşli şutu yumuşatamaz', hot < pace[1] * 0.6, pc(hot));
  ok('kolayda bile kural değildir', pace[1] > 0.1 && pace[1] < 0.6, `20 m/s ${pc(pace[1])}`);      // a slower one has no more than that left when it turns, however firm his hands are ok('sert ve uzaktan dokunulan gücünü korur', mid(hard.map((o) => o.kept)) > 0.45, `31 m/s, 1.1 m: hızın ${mid(hard.map((o) => o.kept)).toFixed(2)} katı`);
  const left = many({ foe: 1 }).filter((o) => o.x > 0), good = many({ foe: 1, skill: 1 }).filter((o) => o.x > 0), away = (a: Off[]) => share(a, (o) => o.z < 0); ok('rakibin olmadığı tarafa çeler', away(left) > 0.55 && away(good) >= away(left) - 0.02, `${pc(away(left))}, en iyi kaleci ${pc(away(good))}`);
  const everything = Array.from({ length: 6000 }, () => { const v = R.range(8, 34); return touch({ v, side: R.range(0, 1.3), y: R.range(0.15, 2.4), hit: R.range(0.03, 0.4), from: R.range(0, 60), skill: R.range(0.5, 1), hot: R.next() < 0.1 }); });
  ok('hiçbir temas hız kazandırmaz', everything.every((o) => o.kept < 1), `en çok ${Math.max(...everything.map((o) => o.kept)).toFixed(2)} kat`); ok('yumuşayan top kaleye dönmez', everything.every((o) => o.v >= SOFT || o.x > 0), `${everything.filter((o) => o.v < SOFT && o.x <= 0).length}`);
}

// ------------------------------------------------------------------ 2. real shots
interface Shot { end: 'gol' | 'tuttu' | 'dışarı' | 'çeldi'; /** both hands, pace in and out */ hands: boolean; v: number; off: number; /** seen from the keeper when it left his hands, metres up the pitch and beside him: where it first came down, and where it was a second later or when somebody had it */ down: [number, number]; rest: [number, number]; /** degrees off straight up the pitch */ way: number; /** who had it first within 2.5 seconds */ first: 'kaleci' | 'hücum' | 'kimse'; /** a goal from it */ goal: boolean }
function shoot(n: number, dist: number, z0: number, y: number, z: number, v: number, runner: boolean): Shot {
  const t = (n & 1) as 0 | 1, s = new Sim({ half: 600, difficulty: 0.76, seed: 90000 + n, human: false }, [0.8, 0.8]), g = s.gk(t), foes = s.mates(1 - t), by = foes[9], run = foes[8], d = s.dir[t], b = s.ball, I = newInput(), L = hyp(dist, z0), o = Math.min(3.4, 0.9 + L * 0.1);
  for (const p of s.ps) p.off = p !== g && p !== by && !(runner && p === run); s.setPhase('play'); s.set = null; s.now = 1; s.wet = (n >> 1) & 1;
  Object.assign(g, { x: d * ((dist / L) * o - F.HX), z: (z0 / L) * o, face: (Math.PI / 2) * d, react: R.range(0.1, 0.19) }); Object.assign(by, { x: d * (dist + 0.5 - F.HX), z: z0, cool: 2 });
  const side = R.next() < 0.5 ? 1 : -1, off = R.range(2, 4.5); if (runner) Object.assign(run, { x: d * (Math.min(dist, 11) - F.HX), z: z0 * 0.7 + side * off, vx: -d * 4, vz: 0, face: (-Math.PI / 2) * d });
  s.putBall(d * (dist - F.HX), z0); (s as any).launch(-d * F.HX, y, z, hyp(dist, z - z0) / v); b.last = by; b.lastTeam = by.team; s.sinceKick = 0; b.shot = { by, t: 0, on: false, fine: false, dist, pen: false }; s.lastShot = { by, t: s.now };
  const r: Shot = { end: 'dışarı', hands: false, v: 0, off: 0, down: [0, 0], rest: [0, 0], way: 0, first: 'kimse', goal: false }; let after = -1, x = 0, w = 0, landed = false, rested = false;
  for (let i = 0; i < 300 && after < 150; i++) {
    const v0 = hyp(b.vx, b.vy, b.vz), vy = b.vy; s.step(DT, I);
    for (const e of s.events) if (e.e === 'save' && after < 0) { if (e.caught) return { ...r, end: 'tuttu', v: v0 }; const k = g.save!; after = 0; x = g.x; w = g.z; Object.assign(r, { end: 'çeldi', hands: k.out === 'parry' && k.kind !== 'leg' && k.kind !== 'block', v: v0, off: hyp(b.vx, b.vy, b.vz), way: Math.atan2(Math.abs(b.vz), b.vx * d) * 57.3 }); }
    s.events.length = 0; const seen = (): [number, number] => [(b.x - x) * d, Math.abs(b.z - w)]; if ((s.phase as string) === 'goal') { if (after < 0) r.end = 'gol'; else r.goal = true; break; } if (after < 0) { if (s.phase !== 'play') break; continue; }
    after++; if (!landed && after > 1 && b.y < 0.3 && b.vy >= vy) { landed = true; r.down = seen(); } if (!rested && (after >= 60 || b.owner)) { rested = true; r.rest = seen(); }
    if (r.first === 'kimse' && b.owner) r.first = b.owner === g ? 'kaleci' : 'hücum'; if (r.first === 'kimse' && b.last && b.last !== g) r.first = 'hücum'; if (s.phase !== 'play' || r.first === 'kaleci') break;
  }
  return r;
}
const shots = (n: number, seed: number, runner: boolean) => { R = new Rng(seed); return Array.from({ length: n }, (_, i) => shoot(i + (runner ? 50000 : 0), R.range(9, 24), R.range(-8, 8), R.next() < 0.4 ? R.range(0.15, 0.7) : R.range(0.7, 2.4), R.range(-3.6, 3.6), R.range(14, 32), runner)); };
console.log('\n2. Gerçek şutlar');
{
  const all = shots(3600, 41, false), beaten = all.filter((s) => s.end === 'çeldi'), held = all.filter((s) => s.end === 'tuttu'), drop = beaten.filter((s) => s.hands && s.off < SOFT), firm = beaten.filter((s) => s.hands && s.off >= SOFT), easy = [...held, ...beaten].filter((s) => s.v < 19), wild = beaten.filter((s) => s.v > 27);
  console.log(`  ${all.length} şut: ${all.filter((s) => s.end === 'gol').length} gol, ${held.length} tuttu, ${beaten.length} çeldi; önüne düşen ${drop.length} (çelinenin ${pc(drop.length / beaten.length)}, iki elle çelinenin ${pc(share([...drop, ...firm], (s) => s.off < SOFT))})`);
  console.log(`  düşen: gelen ${spread(drop.map((s) => s.v))}, giden ${spread(drop.map((s) => s.off))} m/s; yere ${spread(drop.map((s) => s.down[0]))} m önde, 1 s sonra ${spread(drop.map((s) => hyp(...s.rest)))} m uzakta; yönü ${spread(drop.map((s) => s.way), 0)}°`);
  console.log(`  düşeni kendisi topladı ${pc(share(drop, (s) => s.first === 'kaleci'))}, 2.5 s sonra hâlâ boşta ${pc(share(drop, (s) => s.first === 'kimse'))}`);
  console.log(`  sert çelinen: gelen ${spread(firm.map((s) => s.v))}, giden ${spread(firm.map((s) => s.off))} m/s`);
  ok('olur ama seyrektir', drop.length > beaten.length * 0.03 && drop.length < beaten.length * 0.15, pc(drop.length / beaten.length)); ok('kolay şutu çoğunlukla tutar, saçma sektirmez', share(easy, (s) => s.end === 'tuttu') > 0.6 && share(easy, (s) => s.hands && s.off < SOFT) < 0.1, `19 m/s altı ${easy.length}: tuttu ${pc(share(easy, (s) => s.end === 'tuttu'))}, düşürdü ${pc(share(easy, (s) => s.hands && s.off < SOFT))}`);
  ok('en sert şutlar önüne düşmez', share(wild, (s) => s.hands && s.off < SOFT) < 0.04, `27 m/s üstü ${pc(share(wild, (s) => s.hands && s.off < SOFT))}`); ok('önüne iner, arkasına değil', drop.every((s) => s.rest[0] > -0.3), `en geride ${Math.min(...drop.map((s) => s.rest[0])).toFixed(1)} m`);
  ok('hep aynı yere düşmez', mid(drop.map((s) => s.way), 0.9) - mid(drop.map((s) => s.way), 0.1) > 25 && mid(drop.map((s) => hyp(...s.rest)), 0.9) > mid(drop.map((s) => hyp(...s.rest)), 0.1) + 0.8); ok('kendi başına gol olmaz', !beaten.some((s) => s.goal && s.first === 'kimse'), `${beaten.filter((s) => s.goal && s.first === 'kimse').length}`);
}

// ------------------------------------------------------------------ 3. somebody runs in
console.log('\n3. Bir hücumcu koşuyor');
{
  const drop = shots(3600, 57, true).filter((s) => s.end === 'çeldi' && s.hands && s.off < SOFT), keeper = share(drop, (s) => s.first === 'kaleci'), foe = share(drop, (s) => s.first === 'hücum'), goals = share(drop, (s) => s.goal);
  ok('ikinci top gerçek bir yarıştır', keeper > 0.1 && foe > 0.1, `${drop.length} top: kaleci ${pc(keeper)}, hücum ${pc(foe)}`); ok('ama hazır gol değildir', goals < 0.5, `gol ${pc(goals)}`);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
