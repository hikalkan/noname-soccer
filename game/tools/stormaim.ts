// node tools/stormaim.ts [shots per place, 40] - a FIRTINA has to be aimed as well: what becomes of one by how far beside the keeper it comes
// A real strike with a full meter, from in front, nobody else there. As it leaves the boot it is led past him at a given distance, wherever he stands by then, so that nothing but that distance is different. Next to it the same way for a shot without the FIRTINA.
// 1. GÖĞSÜ   whoever strikes it straight at his chest has him in the way of it, on every level, for the computer and for a person
// 2. YANI    the further beside him the more it is worth, and past his arms it is what it always was
// Shares of goals. tools/stormangle.ts asks the same by how much of the goal the striker sees. The exit code is 1 when a limit is broken
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';

const N = +(process.argv[2] ?? 40), DT = 1 / 60, IDLE = newInput(), hyp = Math.hypot, T0 = Date.now(), LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const; let bad = 0;
const check = (name: string, ok: boolean, note = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); }, pc = (x: number) => `%${Math.round(100 * x)}`;

/** metres to the goal line and how far he stands in front of it then, metres beside the middle of him, and m/s with a FIRTINA and without */
const FAR = [[8, 2], [14, 3], [20, 3]] as const, CHEST = [0, 0.15], BESIDE = [...CHEST, 0.5, 1, 1.6, 2.4], PACE = { storm: 34, plain: 28 }, /** how high it is over the line, so that it is at his chest */ HIGH = 1.1;
interface Place { far: (typeof FAR)[number]; beside: number; storm: boolean; level: number; /** somebody plays the striker, and the keeper is the one of that level */ human: boolean }
interface Shot { att: Side; end: number; goal: boolean; touched: boolean; caught: boolean; /** the longest way of the ball in one step, metres */ jump: number }

/** n decides who attacks which goal and on which side of him it comes. Null: that would not be between the posts */
function shoot({ far: [D, out], beside, storm, level, human }: Place, n: number): Shot | null {
  const att = (n & 1) as Side, end = n & 2 ? 1 : -1, side = n & 4 ? 1 : -1, S = new Sim({ half: 600, difficulty: level, seed: 4000 + n * 7, human, ...(human ? { seats: [att] } : {}) }, [0.8, 0.8]), me = S.ps[att * 11 + 9], g = S.gk(1 - att), b = S.ball, gx = end * F.HX;
  S.dir = att ? [-end, end] : [end, -end]; for (const p of S.ps) p.off = p !== me && p !== g; Object.assign(me, { x: end * (F.HX - D - 0.5), z: 0, face: (end * Math.PI) / 2 }); Object.assign(g, { x: end * (F.HX - out), z: 0, face: (-end * Math.PI) / 2 }); if (human) S.people.all[0].man = me;
  S.setPhase('play'); S.set = null; S.now = 3; S.putBall(end * (F.HX - D), 0); S.gain(me); S.meter[att] = storm ? 1 : 0; S.startKick(me, 'shot', 0.8, end, 0, null); S.events.length = 0;
  const r: Shot = { att, end, goal: false, touched: false, caught: false, jump: 0 }; let struck = false, x = b.x, y = b.y, z = b.z; for (let i = 0, rest = 30; i < 240 && rest > 0 && S.phase === 'play' && S.stats.shots[att] < 2; i++) {
    S.step(DT, IDLE); if (struck) r.jump = Math.max(r.jump, hyp(b.x - x, b.y - y, b.z - z)); x = b.x; y = b.y; z = b.z; if (r.touched) rest--;
    for (const e of S.events.splice(0)) {
      if (e.e === 'kick' && e.p === me && !struck) { if (e.hot !== storm) throw Error('fırtına bekleniyordu'); struck = true; const to = b.z + ((g.z + side * beside - b.z) * (gx - b.x)) / (g.x - b.x); if (Math.abs(to) > F.GW - 0.3) return null; b.curl = b.lift = b.wob = 0; (S as unknown as { launch(x: number, y: number, z: number, T: number): void }).launch(gx, HIGH, to, hyp(gx - b.x, to - b.z) / PACE[storm ? 'storm' : 'plain']); }
      if (e.e === 'save' && e.by && !r.touched) { r.touched = true; r.caught = e.caught; } if (e.e === 'goal') r.goal = true;
    }
  } return struck ? r : null;
}
const row = (o: Place) => Array.from({ length: N }, (_, n) => shoot(o, n)).filter((q) => q !== null), share = (a: Shot[], f: (q: Shot) => boolean) => a.filter(f).length / (a.length || 1), goals = (a: Shot[]) => share(a, (q) => q.goal);

console.log('1. GÖĞSÜNE VURULAN FIRTINA');
const chest: Shot[] = []; for (const [name, level] of LEVELS) for (const human of [false, true]) {
  const a = FAR.flatMap((far) => CHEST.flatMap((beside) => row({ far, beside, storm: true, level, human }))); chest.push(...a);
  check(`${name}, ${human ? 'insana karşı' : 'bilgisayarlar arasında'}: içinden geçmez`, a.length > 3 * N && share(a, (q) => !q.touched) <= 0.01 && goals(a) <= 0.02, `${a.length} şut, dokunmadığı ${a.filter((q) => !q.touched).length}, gol ${pc(goals(a))}`);
}

console.log('\n2. KALECİNİN YANINDAN GEÇTİĞİ YERE GÖRE GOL'); const all = new Map<string, Shot[]>(), of = (storm: boolean, ...B: number[]) => B.flatMap((s) => FAR.flatMap(([D]) => all.get(`${storm} ${D} ${s}`)!));
console.log(`  ${''.padEnd(24)}${BESIDE.map((s) => `${s} m`.padStart(7)).join('')}`); for (const storm of [true, false]) for (const far of FAR) { for (const beside of BESIDE) all.set(`${storm} ${far[0]} ${beside}`, row({ far, beside, storm, level: 0.76, human: false })); console.log(`  ${`${far[0]} m, ${storm ? 'FIRTINA' : 'düz şut'}`.padEnd(24)}${BESIDE.map((s) => { const a = all.get(`${storm} ${far[0]} ${s}`)!; return (a.length ? pc(goals(a)) : '.').padStart(7); }).join('')}`); }
{
  const g = BESIDE.map((s) => goals(of(true, s))), near = goals(of(true, 0.5)), corner = goals(of(true, 1.6, 2.4)); check('ne kadar yanına, o kadar değerli', g.every((x, i) => !i || x > g[i - 1] - 0.05) && g.at(-1)! > g[0] + 0.6, g.map(pc).join(' '));
  check('kolunun dibine vurulan ne sürpriz ne garanti', near > 0.1 && near < 0.6, pc(near)); check('köşeyi bulan FIRTINA hâlâ girer', corner > 0.7 && corner > near + 0.2, pc(corner));
  const mid = [0.5, 1, 1.6], [a, b] = [true, false].map((s) => goals(of(s, ...mid))); check('aynı yere vurulan düz şuttan hâlâ iyi', a > b + 0.1, `${pc(a)}, düz şut ${pc(b)}`);
  const every = [...chest, ...of(true, ...BESIDE)]; check('hiçbirini tutamaz, çeler', every.every((q) => !q.caught) && share(chest, (q) => q.touched) > 0.98, `${every.length} FIRTINA`); check('top sıçramaz', every.every((q) => q.jump < 45 / 60), `adımda en çok ${Math.max(...every.map((q) => q.jump)).toFixed(2)} m`);
  const fire = of(true, ...BESIDE), by = (f: (q: Shot) => boolean) => [goals(fire.filter(f)), goals(fire.filter((q) => !f(q)))], k = [by((q) => q.end > 0), by((q) => !q.att)]; check('iki kalede ve iki takımda aynı', k.every(([x, y]) => Math.abs(x - y) < 0.1), k.map((q) => q.map(pc).join('/')).join(' '));
}
console.log(`\n${bad ? `${bad} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
