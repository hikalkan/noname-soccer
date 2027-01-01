// node --experimental-transform-types tools/plantshot.ts - the last step before a shot: does he get his other foot down beside the ball and does it stay there, whoever strikes, with either foot and at either goal?
// 1. the same pass from either side: the strong foot is worth a little, no more, and neither goal nor side is worth anything  2. running across the goal at every angle and pace: nobody strikes it while he flies past it
// 3. running with the goal to the outer side of his strong foot he flicks it, also when he has to stop the ball first. Everything goes through the buttons; the exit code is 1 when a limit is broken.
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { bearing, BODY, stance } from '../src/game/strike.ts';
import { BTNS, newInput, type BtnName, type Input, type Part } from '../src/game/types.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, ENDS = [1, -1] as const, FEET = [false, true] as const;
/** as in tools/finishing.ts: m/s he slides across the way of the ball, metres the standing foot is out of place, m/s between any two of the same shots */
const LIMIT = { slip: 5, foot: 0.25, same: 0.4 };
let bad = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), top = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0);
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** how fast something moves across the line `a`, or back along it */
const drift = (q: { vx: number; vz: number }, a: number) => hyp(q.vx * Math.cos(a) - q.vz * Math.sin(a), Math.min(0, q.vx * Math.sin(a) + q.vz * Math.cos(a)));

/** degrees count from the way to the goal line, + = towards the side `side` points */
interface Case {
  /** his strong foot, the goal he attacks, everything the other way round */ left: boolean; end: 1 | -1; side: 1 | -1; seed: number; /** metres to the goal line and off the middle of it */ D: number; L?: number;
  /** the way he looks and runs, m/s, with the ball at his feet .. */ look?: number; run?: number; /** .. until he presses, or until he lets the button go, some steps into it */ on?: boolean; /** or the pass comes from there */ from?: number;
  /** the arrow, and how many steps the button is down */ az?: number; ticks: number;
}
interface Shot {
  part?: Part; strong: boolean; v: number; wait: number; foot: number; slip: number;
  /** as he makes up his mind to shoot: how fast the ball rolls across the line to the goal, m/s */ rolls: number;
}

function shoot(c: Case): Shot | null {
  const { end, side, look = c.from ?? 0, run = 0 } = c, s = new Sim({ half: 6000, difficulty: 0.76, seed: c.seed, human: true }, [0.8, 0.8]), I = newInput(), b = s.ball, p = s.ps[9], way = (deg: number) => [Math.cos(deg / DEG) * end, Math.sin(deg / DEG) * side] as const, [lx, lz] = way(look);
  const alone = () => { for (const q of s.ps) if (q !== p && !q.off) Object.assign(q, { x: s.dir[q.team] * -48.5, z: q.idx ? 31 : 0, vx: 0, vz: 0, state: 'move', cool: 9 }); }; s.dir = end > 0 ? [1, -1] : [-1, 1]; s.set = null; s.setPhase('play'); for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx && q !== p; q.think = 1e9; } alone();
  p.left = c.left; Object.assign(p, { x: end * (F.HX - c.D), z: side * (c.L ?? 0), face: Math.atan2(lx, lz), vx: lx * run, vz: lz * run }); s.ctrl = p; s.now = 1; s.sinceKick = 0;
  if (c.from === undefined) { s.putBall(p.x + lx * 0.5, p.z + lz * 0.5); b.lastTeam = 0; s.gain(p); } else { const v = Math.sqrt(13 ** 2 + 24 * s.fric()); s.putBall(p.x + lx * 12, p.z + lz * 12); Object.assign(b, { vx: -lx * v, vz: -lz * v, lastTeam: 0, target: p }); }
  let out: Shot | null = null, down = 0, t = 0, there = -1, rolls = 0; const emit = s.emit.bind(s);
  s.emit = (e) => { emit(e); if (out || e.e !== 'kick' || e.p !== p) return; const k = p.kick!, a = Math.atan2(b.vx, b.vz), [x, z] = stance(p, k); out = { part: k.part, strong: p.clip.endsWith('_M') === c.left, v: hyp(b.vx, b.vz), wait: there < 0 ? 0 : t - there, foot: hyp(b.x - x - p.x, b.z - z - p.z), slip: Math.abs(p.vx * Math.cos(a) - p.vz * Math.sin(a)), rolls }; };
  for (let i = 0; i < 300 && !out; i++) {
    const near = (hyp(b.x - p.x, b.z - p.z) / Math.max(4, hyp(b.vx, b.vz))) * 60; if (there < 0 && (b.owner === p || near <= 1.5)) there = t; if (down || ((!c.on || i > 8) && (b.owner === p || near <= 30))) down++;
    const runs = !!run && (c.on ? down < c.ticks : !down); I.mx = runs ? lx : 0; I.mz = runs ? lz : (c.az ?? 0) * side; I.sprint = run > 7; hold(I, 'shoot', down > 0 && down <= c.ticks);
    if (p.state !== 'kick') rolls = drift(b, bearing(s, p, 'shot', I.mx, I.mz, null)); s.step(DT, I); t += DT; alone(); for (const k of BTNS) I[k].pressed = I[k].released = false; s.events.length = 0;
  }
  return out;
}
/** the same scene with other luck */
const often = (c: Omit<Case, 'seed'>, n: number) => Array.from({ length: n }, (_, i) => shoot({ ...c, seed: 40 + i * 7 })).filter((q) => !!q);

console.log('1. AYNI PAS, İKİ YANDAN  (75°den 13 m/s, 14 m)'); {
  const rows = FEET.flatMap((left) => ENDS.flatMap((end) => ENDS.map((side) => ({ name: `${left ? 'solak ' : 'sağlak'} ${end > 0 ? 'sağ' : 'sol'} kale, ${side > 0 ? '+' : '-'} yan`, a: often({ left, end, side, D: 14, from: 75, ticks: 22 }, 40) })))), v = (a: Shot[]) => mean(a.map((q) => q.v)), of = (strong: boolean) => rows.filter((r) => r.a[0].strong === strong).map((r) => v(r.a)), gap = (a: number[]) => Math.max(...a) - Math.min(...a);
  for (const { name, a } of rows) console.log(`  ${name}: güçlü ayak ${a.filter((q) => q.strong).length}/${a.length}, ${f2(v(a))} m/s, kayma ${f1(mean(a.map((q) => q.slip)))} m/s, ayak ${f2(mean(a.map((q) => q.foot)))} m, bekleme ${f2(mean(a.map((q) => q.wait)))} s`);
  const strong = of(true), weak = of(false); check('güçlü ayak biraz daha sert, fark aynı şut sayılacak kadar', strong.length === 4 && weak.length === 4 && Math.min(...strong) > Math.max(...weak) && gap([...strong, ...weak]) < LIMIT.same, `${f2(mean(strong))} ve ${f2(mean(weak))} m/s`);
  check('hiçbir kale ya da yan kayrılmaz', gap(strong) < 0.02 && gap(weak) < 0.02, `aynı ayakla en çok ${f2(Math.max(gap(strong), gap(weak)))} m/s fark`);
}

console.log('\n2. ENİNE KOŞARKEN  (16 m; koşu yönü, hız, ok, kaleye göre yer, iki ayak, iki kale, iki yan)'); {
  const all: Shot[] = []; let asked = 0; for (const look of [60, 75, 90, 105, 120]) { const a: Shot[] = []; for (const run of [4.5, 5.8, 7, 8.2]) for (const az of [1, 0, -1]) for (const L of [-10, -4, 2]) for (const left of FEET) for (const end of ENDS) for (const side of ENDS) { a.push(...often({ left, end, side, look, run, az, L, D: 16, ticks: 22 }, 4)); asked += 4; }
    all.push(...a); const n = (w: Part) => Math.round((100 * a.filter((q) => q.part === w).length) / a.length); console.log(`  ${String(look).padStart(3)}°: ${a.length} şut, kayma orta ${f1(mean(a.map((q) => q.slip)))} en çok ${f1(top(a.map((q) => q.slip)))} m/s, ayak en çok ${f2(top(a.map((q) => q.foot)))} m, ${f1(mean(a.map((q) => q.v)))} m/s; iç %${n('inside')}, üst %${n('laces')}, dış %${n('outside')}`); }
  check('destek ayağı yerinde, topun yanından uçarak vuran yok', all.every((q) => q.slip <= LIMIT.slip && q.foot <= LIMIT.foot), `en çok ${f1(top(all.map((q) => q.slip)))} m/s, ${f2(top(all.map((q) => q.foot)))} m`); check('hiçbir şut yutulmaz', all.length === asked, `${all.length}/${asked}`);
}

console.log('\n3. KOŞARKEN DIŞA  (bootshot.ts\'teki örnek: 42° dışa bakarken, 5.8 m/s)'); {
  const a: Shot[] = []; for (let i = 0; i < 24; i++) for (const left of FEET) for (const end of ENDS) { const q = shoot({ left, end, side: left ? end : end > 0 ? -1 : 1, seed: 11 + i * 7, D: 18, L: -2, look: 42, run: 5.8, on: true, ticks: 31 }); if (q) a.push(q); }
  const n = (g: Shot[]) => `${g.filter((q) => q.part === 'outside').length}/${g.length}`, away = a.filter((q) => q.rolls > BODY.SLIDE);
  check('topu önce durdurması gerekse de kalçası açılmaz, dışla vurur', a.length === 96 && away.length > 0 && a.every((q) => q.part === 'outside'), `dış ${n(a)}; top hattan ${f1(BODY.SLIDE)} m/s'den hızlı kaçarken ${n(away)}`); check('hep güçlü ayakla ve yerinde bir destek ayağıyla', a.every((q) => q.strong && q.slip <= LIMIT.slip && q.foot <= LIMIT.foot), `kayma en çok ${f1(top(a.map((q) => q.slip)))} m/s, ${f1(mean(a.map((q) => q.v)))} m/s şut`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
