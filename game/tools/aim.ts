// node tools/aim.ts [matches per place] - a shot at a ball that is cut back to him: does it go where he meant it to go?
// Nobody hits the same spot twice, so one shot from one match says nothing: it may be the one in two hundred that flies wide, and seen from the middle of the goal even a goal just inside the near post is more than 20 degrees off.
// Every shot is measured from the ball to the place it was meant for: the corner of the arrow; without an arrow the usual place in the half of the goal the keeper leaves open to a person, or in the one it went for. No shot may be far off that, and all of them together have to be close to it.
// 1. with the arrow, whatever the keeper does; 2. without it, away from the keeper; 3. the computer; 4. the check itself: shots that no player may ever strike have to be found out
// Both goals, both teams, passes from both sides, three distances, in front of the goal and beside it. Everything goes through the buttons and is measured from outside, the flight up to the goal line too.
// Every limit is checked, for every place on its own; the exit code is 1 when one of them is broken. tools/kickangles.ts uses the same shot and the same limits.
import { pathToFileURL } from 'node:url';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type Ball, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** measured here on purpose, not imported from the game */
const LIMIT = {
  /** degrees between the way of the ball and the way to its target: any shot, 19 out of 20, half of them, and all of them together to one side */ off: 20, most: 15, half: 7, lean: 5,
  /** degrees between the hips and the ball, and between the hips and the target */ hips: 45,
  /** m/s: struck, not rolled; nothing is ever quicker */ speed: [18, 48],
  /** metres from the target where it really gets to the goal line, root mean square */ miss: 2.2,
  /** share of the shots on the side of the arrow; on the side the keeper leaves open, for a person and for the computer */ side: 0.9, open: [0.9, 0.75],
};
/** metres from the middle of the goal: where an arrow sends it, and where a shot without one belongs: well inside the post, well away from the middle */
const CORNER = F.GW - 0.45, USUAL = 2.4;

type Sign = 1 | -1;
export interface Place {
  keys: boolean; /** metres to the goal line, and off the middle of it */ D?: number; L?: number; /** the side the pass comes from */ from?: Sign; /** the goal he attacks, sign of x */ end?: Sign; team?: 0 | 1;
  /** the arrow, across the pitch */ az?: Sign; /** the keeper stands there until it is struck, metres off the middle; without it he does what he wants */ keeper?: number;
}
export interface Shot {
  /** degrees from the way to its target, + = towards +z */ off: number; /** the hips against the ball and against the target */ hips: number; look: number; speed: number;
  /** where it was meant to go, where it gets to the goal line and how high; null = it never does */ target: number; z: number | null; y: number;
}
/** something goes wrong with the strike, for the check of the check */
type Spoil = (b: Ball, p: Pl, end: Sign, seed: number) => void;

const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? q.t + DT : 0; q.down = on; };
/** the half of the goal a ball struck at (x, z) that way goes for */
const halfOf = (x: number, z: number, vx: number, vz: number, gx: number) => (z + (vz * Math.abs(gx - x)) / Math.max(0.01, Math.abs(vx)) < 0 ? -1 : 1);
/** degrees between the way a ball goes and the way to its target, metres off the middle of the goal */
export const stray = (x: number, z: number, vx: number, vz: number, gx: number, target = halfOf(x, z, vx, vz, gx) * USUAL) => wrap(Math.atan2(vx, vz) - Math.atan2(gx - x, target - z)) * DEG;

/** the scene of tools/kickangles.ts: a team-mate near the goal line cuts it back to him and he shoots at once. Null when he does not shoot */
export function shoot(c: Place, seed: number, spoil?: Spoil): Shot | null {
  const { keys, D = 12, L = 0, from: side = -1, end = 1, team = 0, az = 0, keeper } = c, s = new Sim({ half: 600, difficulty: 0.76, seed, human: keys, seats: team ? [0, 1] : [0] }, [0.8, 0.8]), b = s.ball, I = s.people.all.map(() => newInput()), J = I.at(-1)!, p = s.ps[team * 11 + 7], mate = s.ps[team * 11 + 6], g = s.gk(1 - team), gx = end * F.HX;
  s.phase = 'play'; s.set = null; s.dir = (team ? -end : end) > 0 ? [1, -1] : [-1, 1]; for (const q of s.ps) { q.x = q.team === team ? end * (q.idx ? -40 : -49) : end * (q.idx ? -30 : 49); q.z = q.idx ? (q.idx - 5.5) * 5 : 0; q.cool = 0; }
  p.x = end * (F.HX - D); p.z = L; mate.x = p.x + end * 5; mate.z = L + side * 12; p.face = Math.atan2(mate.x - p.x, mate.z - p.z); mate.face = p.face + Math.PI; s.now = 0.8; s.sinceKick = 0;
  s.putBall(mate.x + Math.sin(mate.face) * 0.5, mate.z + Math.cos(mate.face) * 0.5); s.gain(mate); s.people.all.at(-1)!.man = mate; s.startKick(mate, 'pass', 0.3, 0, 0, p);
  let out: Shot | null = null, other = false; const emit = s.emit.bind(s); s.emit = (e) => {
    emit(e); if (e.e !== 'kick' || e.p !== p || out) return; if (e.kind !== 'shot') { other = true; return; } spoil?.(b, p, end, seed);
    const target = az ? az * CORNER : USUAL * (keys && keeper ? -Math.sign(keeper) : halfOf(b.x, b.z, b.vx, b.vz, gx)), hips = (a: number) => Math.abs(wrap(a - p.face)) * DEG;
    out = { off: -end * stray(b.x, b.z, b.vx, b.vz, gx, target), hips: hips(Math.atan2(b.vx, b.vz)), look: hips(Math.atan2(gx - b.x, target - b.z)), speed: hyp(b.vx, b.vz), target, z: null, y: 0 };
  };
  const struck = () => out as Shot | null; for (let i = 0, after = 0; !other && after < 90 && (struck() || i < 102); i++) {
    if (struck()) { after++; Object.assign(g, { x: 0, z: 30, vx: 0, vz: 0 }); } else if (keeper !== undefined) Object.assign(g, { x: end * (F.HX - 1), z: keeper, vx: 0, vz: 0 });      // once it is on its way nobody stops it: where would it have gone?
    J.mz = az; if (keys) hold(J, 'shoot', i >= 12 && i < 34); s.step(DT, I); for (const k of BTNS) J[k].pressed = J[k].released = false;
    const q = struck(), left = F.HX - b.x * end; if (q && left < 1) { const t = left / Math.abs(b.vx); q.z = b.z + b.vz * t; q.y = b.y + b.vy * t; break; }      // from here on a post can turn it
  }
  return struck();
}

const part = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), top = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0);
const off = (a: Shot[]) => a.map((q) => Math.abs(q.off)), lean = (a: Shot[]) => Math.abs(mean(a.map((q) => q.off))), miss = (a: Shot[]) => Math.sqrt(mean(a.map((q) => (q.z === null ? 99 : q.z - q.target) ** 2))), to = (a: Shot[], side: number) => a.filter((q) => (q.z ?? 0) * side > 0).length / (a.length || 1);
/** everything that is wrong with shots from the same place; `az` = all of them were struck with that arrow */
export function faults(a: Shot[], az = 0): string[] {
  const f: string[] = [], some = (what: string, bad: (q: Shot) => boolean) => { const n = a.filter(bad).length; if (n) f.push(`${what}: ${n}/${a.length}`); }, over = (what: string, v: number, most: number, unit = '°') => { if (v > most) f.push(`${what} ${v.toFixed(1)}${unit} > ${most}${unit}`); }; if (!a.length) return ['hiç şut yok'];
  some('yanlış yöne', (q) => Math.abs(q.off) > LIMIT.off); some('gövde hedefe dönük değil', (q) => q.look > LIMIT.hips); some('gövdeye ters', (q) => q.hips > LIMIT.hips); some('hızı şut hızı değil', (q) => q.speed < LIMIT.speed[0] || q.speed > LIMIT.speed[1]); some('kale çizgisine varmadı', (q) => q.z === null);
  over('sapma ortanca', part(off(a), 0.5), LIMIT.half); over('sapma %95', part(off(a), 0.95), LIMIT.most); over('hep aynı yana', lean(a), LIMIT.lean); over('çizgide hata', miss(a), LIMIT.miss, ' m'); if (az && to(a, az) < LIMIT.side) f.push(`okun yanına yalnız %${Math.round(to(a, az) * 100)}`); return f;
}
/** `n` matches from one place, one after the other, none left out; both goals and both teams take turns */
export const volley = (c: Place, n: number, spoil?: Spoil): Shot[] => Array.from({ length: n }, (_, i) => shoot({ ...c, end: i & 1 ? -1 : 1, team: i & 2 ? 1 : 0 }, i + 1, spoil)).filter((q) => !!q);
export const summary = (a: Shot[]) => {
  const n = (x: number, w = 6) => x.toFixed(1).padStart(w), v = a.map((q) => q.speed), on = a.filter((q) => q.z !== null && Math.abs(q.z) < F.GW && q.y < F.GH).length;
  return `${String(a.length).padStart(4)} şut  sapma° 50/95/en çok ${n(part(off(a), 0.5))}${n(part(off(a), 0.95))}${n(top(off(a)))}  kalça° ${n(top(a.map((q) => Math.max(q.hips, q.look))))}  ${n(Math.min(...v), 4)}-${n(top(v), 4)} m/s  çizgide ${miss(a).toFixed(2)} m, %${((100 * on) / (a.length || 1)).toFixed(0)} kaleye`;
};

function main() {
  const N = +(process.argv[2] ?? 40), t0 = Date.now(), ALONG = [-7, 0, 7], SIDES = [-1, 1] as const, KEEPER = [-2.4, 2.4], sign = (x: number) => (x > 0 ? '+' : '-'); let bad = 0; const fail = (what: string) => { bad++; console.log('  HATA', what); };
  /** the same shot from six places: in front of the goal and beside it, the pass from either side */
  const row = (name: string, c: Place) => {
    const wrong: string[] = [], all: Shot[] = []; for (const L of ALONG) for (const from of SIDES) { const a = volley({ ...c, L, from }, N); all.push(...a); for (const f of faults(a, c.az)) wrong.push(`ortadan ${L} m, pas ${sign(from)} yandan: ${f}`); }
    if (c.keeper && !c.az) { const share = to(all, -c.keeper), least = LIMIT.open[c.keys ? 0 : 1]; if (share < least) wrong.push(`kalecinin boş bıraktığı yana yalnız %${Math.round(share * 100)}`); } if (all.length < N * 3) wrong.push(`yalnız ${all.length} şut`); console.log(`  ${name.padEnd(24)} ${summary(all)}`); wrong.forEach(fail);
  };
  console.log(`1. OKLA KÖŞEYE  (altı yerden ${N}'ar maç; + ve - sahanın iki yanı, kaleci bir birinde bir ötekinde)`); for (const D of [9, 12, 20]) for (const az of SIDES) for (const keeper of KEEPER) row(`${D} m, ok ${sign(az)}, kaleci ${sign(keeper)}`, { keys: true, D, az, keeper });
  // the computer from 12 m on: it goes for any spot between the middle of the half and the post, and nobody outside knows which. From 9 m that alone is 8 degrees, and one of 5725 shots was 21 degrees off there
  for (const keys of [true, false]) { console.log(keys ? '\n2. OKSUZ' : '\n3. BİLGİSAYAR'); for (const D of keys ? [9, 12, 20] : [12, 14, 17]) for (const keeper of [...KEEPER, undefined]) row(`${D} m, kaleci ${keeper ? sign(keeper) : 'serbest'}`, { keys, D, keeper }); }

  console.log('\n4. DENETİMİN KENDİSİ  (bozulmuş şutlar: her biri yakalanmalı)');
  const turn = (b: Ball, deg: number) => { const a = Math.atan2(b.vx, b.vz) + deg / DEG, v = hyp(b.vx, b.vz); b.vx = Math.sin(a) * v; b.vz = Math.cos(a) * v; }, pace = (b: Ball, k: number) => { b.vx *= k; b.vz *= k; }, one = (f: (b: Ball) => void): Spoil => (b, _, __, seed) => { if (seed === 3) f(b); };
  const spoilt: [string, Spoil][] = [
    ['sırtı kaleye dönük, ters yöne füze', (b, p) => { turn(b, 180); p.face += Math.PI; }], ['yüzü kalede, top ters yöne', (b) => turn(b, 180)], ['kaleye bakmadan kaleye', (_, p) => { p.face += Math.PI / 2; }], ['yalnız biri ters yöne', one((b) => turn(b, 180))], ['yalnız biri 40° yana', one((b) => turn(b, 40))],
    ['hepsi 25° yana', (b) => turn(b, 25)], ['hepsi 8° yana', (b, _, end) => turn(b, 8 * end)], ['öteki köşeye', (b, _, end) => { const t = (end * F.HX - b.x) / b.vx; b.vz -= (2 * (b.z + b.vz * t)) / t; }], ['60 m/s', (b) => pace(b, 60 / hyp(b.vx, b.vz))], ['yerde yuvarlanan', (b) => pace(b, 0.3)],
  ];
  for (const [name, spoil] of spoilt) for (const az of [1, undefined] as const) { const f = faults(volley({ keys: true, az, keeper: -2.4 }, N, spoil), az), t = `${name}, ${az ? 'okla' : 'oksuz'}`; if (f.length) console.log(`  ok   ${t.padEnd(42)} ${f.join(', ')}`); else fail(`${t}: yakalanmadı`); }
  console.log(`${bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'}, ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
