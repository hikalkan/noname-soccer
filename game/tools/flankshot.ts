// node tools/flankshot.ts [shots per case] [root of another copy] - what becomes of shots from out on the wing, next to the same shots from the edge of the area and from the middle
// One person, real buttons: he has the ball at his feet, the keeper has had time to take up his place, the shot button goes down and is let go, an arrow (or none) names the post. Nothing is set by hand after that.
// Every case is played from both wings and at both goals, half of the time with a defender beside the man, so that the keeper is not alone with him and keeps his everyday place.
// With a second argument the same shots are played with the game of another copy, to compare before and after. The exit code is 1 when a limit in LIMIT is broken.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Look } from '../src/game/chance.ts';
import type { BtnName, Input } from '../src/game/types.ts';

const ROOT = process.argv[3] ? pathToFileURL(resolve(process.argv[3]) + '/') : new URL('../', import.meta.url), load = (file: string) => import(new URL(`src/game/${file}`, ROOT).href);
const { Sim } = (await load('sim.ts')) as typeof import('../src/game/sim.ts'), { F } = (await load('field.ts')) as typeof import('../src/game/field.ts');
const { BTNS, newInput } = (await load('types.ts')) as typeof import('../src/game/types.ts'), { look, xg } = (await load('chance.ts')) as typeof import('../src/game/chance.ts');

const DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot;
/** steps: the keeper finds his place, the button is held, the arrow is down before it is let go, and the ball may be on its way */
const WAIT = 45, ARROW = 5, AFTER = 150;
type Zone = 'taç' | 'ceza' | 'orta';
interface Place { zone: Zone; /** metres to the goal line */ D: number; /** metres off the middle of the pitch */ off: number }
const PLACES: Place[] = [
  ...[1, 3.5, 6].flatMap((line) => [3, 8, 14, 22].map((D) => ({ zone: 'taç' as const, D, off: F.HZ - line }))),
  ...[[4, 13], [10, 18], [16, 12]].map(([D, off]) => ({ zone: 'ceza' as const, D, off })),
  ...[[9, 0], [14, 0], [20, 0], [14, 6]].map(([D, off]) => ({ zone: 'orta' as const, D, off })),
];
/** how long the button is held, steps, and what is in the FIRTINA meter */
const TIMING = { normal: { hold: 23, meter: 0 }, iyi: { hold: 32, meter: 0 }, FIRTINA: { hold: 32, meter: 1 } } as const;
type Timing = keyof typeof TIMING;
const TIMINGS = Object.keys(TIMING) as Timing[];
/** the arrow: to the near post, to the far one, or none */
const AIMS = ['yakın', 'uzak', 'oksuz'] as const;
type Aim = (typeof AIMS)[number];
type End = 'gol' | 'tuttu' | 'çeldi' | 'direk' | 'dışarı';
interface Shot {
  place: Place; timing: Timing; aim: Aim; side: number; end: End; look: Look; xg: number; speed: number;
  /** between the posts as it left the boot, whatever the keeper did */ on: boolean; /** metres from the middle of the keeper to the ball, the nearest before the line */ gap: number; /** he went for it */ went: boolean;
  /** where the keeper stood when it was struck: metres off his line, and off the middle, + = towards the near post */ out: number; near: number; /** it went in off his gloves */ slip: boolean; /** parried, and a second later it still lies in front of his goal */ loose: boolean;
}

const press = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? q.t + DT : 0; q.down = on; };

function shoot(place: Place, timing: Timing, aim: Aim, side: number, seed: number): Shot | null {
  const end = seed & 1 ? -1 : 1, lone = !!(seed & 2), { hold, meter } = TIMING[timing], z = side * place.off, x = end * (F.HX - place.D);
  const s = new Sim({ half: 600, difficulty: 0.76, seed, human: true, seats: [0] }, [0.8, 0.8]), b = s.ball, I = newInput(), p = s.ps[7], g = s.gk(1), mate = s.ps[11 + 3];
  s.phase = 'play'; s.set = null; s.dir = end > 0 ? [1, -1] : [-1, 1]; s.meter[0] = meter;
  for (const q of s.ps) { q.x = end * (q.idx ? -25 : q.team ? 48 : -48); q.z = q.idx ? (q.idx - 5.5) * 5 : 0; q.cool = 0; }
  p.x = x; p.z = z; p.face = Math.atan2(end * F.HX - x, -z); s.putBall(x + Math.sin(p.face) * 0.5, z + Math.cos(p.face) * 0.5); s.gain(p); s.ctrl = p;
  const az = aim === 'oksuz' ? 0 : (aim === 'yakın' ? 1 : -1) * side; let shot: Shot | null = null, other = false, saved = -1, loose = false;
  for (let i = 0, after = 0; i < WAIT + hold + 60 + AFTER && after < AFTER && !other; i++) {
    if (!lone && !shot) Object.assign(mate, { x, z: z + side * 3, vx: 0, vz: 0, cool: 1 });
    I.mz = az && i >= WAIT + hold - ARROW && !shot ? az : 0; press(I, 'shoot', i >= WAIT && i < WAIT + hold); s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false;
    for (const e of s.events) {
      if (e.e === 'kick' && e.p === p && !shot) {
        if (e.kind !== 'shot') { other = true; break; }
        const l = look(s, p), G = s.reach(end * F.HX);
        shot = { place, timing, aim, side, end: 'dışarı', look: l, xg: xg(l), speed: hyp(b.vx, b.vz), on: !!G && Math.abs(G.z) < F.GW && G.y < F.GH, gap: 99, went: false, out: F.HX - g.x * end, near: g.z * side, slip: false, loose: false };
      } else if (shot && e.e === 'save' && saved < 0) { saved = after; shot.end = e.caught ? 'tuttu' : 'çeldi'; }
      else if (shot && e.e === 'post' && shot.end === 'dışarı') shot.end = 'direk';
      else if (shot && e.e === 'goal') { shot.slip = shot.end === 'çeldi'; shot.end = 'gol'; after = AFTER; }
    }
    s.events.length = 0; if (!shot) continue; after++;
    if (saved < 0 && Math.abs(b.x) < F.HX) shot.gap = Math.min(shot.gap, hyp(b.x - g.x, b.z - g.z)); if (g.state === 'dive') shot.went = true;
    if (saved >= 0 && after === saved + 60) loose = s.phase === 'play' && b.owner !== g && F.HX - b.x * end < 11 && Math.abs(b.z) < 9;
    if (s.phase !== 'play') break;
  }
  if (shot) shot.loose = shot.end === 'çeldi' && loose; return shot;
}

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), rate = (a: Shot[], f: (q: Shot) => boolean) => a.filter(f).length / (a.length || 1);
const pct = (x: number, w = 5) => `%${Math.round(x * 100)}`.padStart(w), num = (x: number, w = 6, d = 1) => x.toFixed(d).padStart(w), goals = (a: Shot[]) => rate(a, (q) => q.end === 'gol');
const HEAD = `${''.padEnd(26)}   şut   gol    xG  isabet  tuttu çeldi direk dışarı   açı°    m/s  kaleci: çizgiden  yakın direğe  en yakın m  gitti  eldivenden  seken`;
const line = (name: string, a: Shot[]) =>
  `${name.padEnd(26)}${String(a.length).padStart(6)} ${pct(goals(a))} ${num(mean(a.map((q) => q.xg)), 5, 2)}  ${pct(rate(a, (q) => q.on))}  ${(['tuttu', 'çeldi', 'direk', 'dışarı'] as End[]).map((e) => pct(rate(a, (q) => q.end === e))).join(' ')}  ${num(mean(a.map((q) => q.look.angle)) * DEG)} ${num(mean(a.map((q) => q.speed)))}  ${num(mean(a.map((q) => q.out)), 16)}  ${num(mean(a.map((q) => q.near)), 12)}  ${num(mean(a.map((q) => q.gap)), 10, 2)}  ${pct(rate(a, (q) => q.went))}  ${pct(rate(a, (q) => q.slip), 10)}  ${pct(rate(a, (q) => q.loose))}`;

/** What has to hold with every version of the game, shares of goals. A shot from out by the touchline is worth less than one from the middle, however well it is struck, but it is no lost cause; and in front of the goal nothing gets harder */
const LIMIT = {
  /** all of them, and all with the same timing, from out by the touchline */ wing: 0.2, storm: 0.4, /** from the middle without the FIRTINA: at least */ middle: 0.25,
  /** one place on the wing with one timing and one arrow is a trick that always works, from so many shots on */ trick: 0.6, few: 20,
  /** a wing on one side against the same wing on the other */ sides: 0.1,
};

function main() {
  const N = +(process.argv[2] ?? 12), t0 = Date.now(), all: Shot[] = []; let lost = 0, bad = 0;
  PLACES.forEach((place, i) => TIMINGS.forEach((timing, j) => AIMS.forEach((aim, k) => { for (const side of [-1, 1]) for (let n = 0; n < N; n++) { const q = shoot(place, timing, aim, side, 1 + n + (side > 0 ? 500 : 0) + 1000 * (i * 9 + j * 3 + k)) /* other dice on the other wing: a mirror image of the same shot would tell nothing new */; if (q) all.push(q); else lost++; } })));
  const of = (f: (q: Shot) => boolean) => all.filter(f), fail = (what: string) => { bad++; console.log('  HATA', what); }, ZONES: Zone[] = ['taç', 'ceza', 'orta'];
  console.log(`${all.length} şut, ${lost} kez şut çıkmadı\n\nBÖLGE VE ZAMANLAMA\n${HEAD}`); for (const zone of ZONES) { console.log(line(zone, of((q) => q.place.zone === zone))); for (const t of TIMINGS) console.log(line(`  ${t}`, of((q) => q.place.zone === zone && q.timing === t))); }
  console.log(`\nDİREK\n${HEAD}`); for (const zone of ZONES) for (const aim of AIMS) console.log(line(`${zone}, ${aim}`, of((q) => q.place.zone === zone && q.aim === aim)));
  console.log(`\nYER\n${HEAD}`); for (const c of PLACES) console.log(line(`${c.zone} ${c.D} m, ortadan ${c.off} m`, of((q) => q.place === c)));
  console.log('\nATIŞ HARİTASI: FIRTINA\'sız gol / FIRTINA gol  (satır: kale çizgisine m, sütun: ortadan m; - ve + sahanın iki yanı)');
  const offs = [...new Set(PLACES.flatMap((c) => [-c.off, c.off]))].sort((a, b) => a - b), depths = [...new Set(PLACES.map((c) => c.D))].sort((a, b) => a - b); console.log(`${''.padEnd(5)}${offs.map((o) => String(o || 0).padStart(9)).join('')}`);
  for (const D of depths) console.log(`${String(D).padStart(3)} m${offs.map((o) => { const a = of((q) => q.place.D === D && q.place.off === Math.abs(o) && (!o || q.side === Math.sign(o))); return (a.length ? `${pct(goals(a.filter((q) => q.timing !== 'FIRTINA')), 0)}/${pct(goals(a.filter((q) => q.timing === 'FIRTINA')), 0)}` : '.').padStart(9); }).join('')}`);
  const cases = PLACES.filter((c) => c.zone === 'taç').flatMap((c) => TIMINGS.flatMap((t) => AIMS.map((aim) => ({ name: `${c.D} m, taçtan ${F.HZ - c.off} m, ${t}, ${aim}`, a: of((q) => q.place === c && q.timing === t && q.aim === aim) })))).sort((a, b) => goals(b.a) - goals(a.a));
  console.log(`\nEN UÇ RİSKLER (taç)\n${HEAD}`); for (const { name, a } of cases.slice(0, 6)) console.log(line(name, a));

  console.log('\nSINIRLAR'); const wing = of((q) => q.place.zone === 'taç'), plain = (q: Shot) => q.timing !== 'FIRTINA', most = (what: string, v: number, limit: number) => { if (v > limit) fail(`${what}: ${pct(v, 0)} > ${pct(limit, 0)}`); };
  most('taçtan gol', goals(wing.filter(plain)), LIMIT.wing); most('taçtan FIRTINA', goals(wing.filter((q) => !plain(q))), LIMIT.storm); const middle = goals(of((q) => q.place.zone === 'orta' && plain(q))); if (middle < LIMIT.middle) fail(`ortadan gol: ${pct(middle, 0)} < ${pct(LIMIT.middle, 0)}`);
  if (!wing.some((q) => q.end === 'gol')) fail('taçtan hiç gol yok'); most('iki kanat arasındaki fark', Math.abs(goals(wing.filter((q) => q.side > 0)) - goals(wing.filter((q) => q.side < 0))), LIMIT.sides); for (const { name, a } of cases) if (a.length >= LIMIT.few) most(name, goals(a), LIMIT.trick);
  console.log(`${bad ? `${bad} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
}
main();
