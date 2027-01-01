// node tools/stormangle.ts [shots per cell and wing] [root of another copy] - what a FIRTINA is worth by how much of the goal he sees
// tools/flankshot.ts asks what becomes of shots from a few places. This one goes along rows (metres to the goal line) and columns (metres off the middle) and sorts them by the angle between the posts, next to the same strike without the FIRTINA.
// The same scene: the ball at his feet, the keeper in his place, half of the time a defender beside him, real buttons, both wings, both goals. Nothing is set by hand after that.
// With a second argument the same shots are played with the game of another copy, to compare before and after. The exit code is 1 when a limit in LIMIT is broken.
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BtnName, Input } from '../src/game/types.ts';

const ROOT = process.argv[3] ? pathToFileURL(resolve(process.argv[3]) + '/') : new URL('../', import.meta.url), load = (file: string) => import(new URL(`src/game/${file}`, ROOT).href);
const { Sim } = (await load('sim.ts')) as typeof import('../src/game/sim.ts'), { F } = (await load('field.ts')) as typeof import('../src/game/field.ts');
const { BTNS, newInput } = (await load('types.ts')) as typeof import('../src/game/types.ts');

const DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot;
/** steps: the keeper finds his place, the button is held (a clean strike), the arrow is down before it is let go, and the ball may be on its way */
const WAIT = 45, HOLD = 32, ARROW = 5, AFTER = 150;
const ROWS = [5, 8, 11, 14, 18, 22], COLUMNS = [0, 7, 13, 18, 22, 26, 28.5, 31];
/** out by the touchline, where one arrow could become a trick that always works: metres to the goal line and off the middle. So many shots from each wing, enough to tell */
const TRICKS = [[14, 26], [14, 28.5], [18, 26], [22, 26], [22, 28.5], [22, 31]] as const, MANY = 80;
const AIMS = ['oksuz', 'uzak', 'yakın'] as const;
type Aim = (typeof AIMS)[number];
interface Shot {
  D: number; off: number; aim: Aim; storm: boolean; /** between the posts, degrees */ angle: number; goal: boolean; saved: boolean;
  /** between the posts as it left the boot */ on: boolean; /** where it gets to the goal line, degrees from the middle of the goal as he sees it, + = towards the far post */ way: number; speed: number;
}

const press = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? q.t + DT : 0; q.down = on; };

function shoot(D: number, off: number, aim: Aim, storm: boolean, side: number, seed: number): Shot | null {
  const end = seed & 1 ? -1 : 1, lone = !!(seed & 2), gx = end * F.HX, x = gx - end * D, z = side * off, az = aim === 'oksuz' ? 0 : (aim === 'yakın' ? 1 : -1) * side;
  const s = new Sim({ half: 600, difficulty: 0.76, seed, human: true, seats: [0] }, [0.8, 0.8]), b = s.ball, I = newInput(), p = s.ps[7], mate = s.ps[11 + 3];
  s.phase = 'play'; s.set = null; s.dir = end > 0 ? [1, -1] : [-1, 1]; s.meter[0] = storm ? 1 : 0;
  for (const q of s.ps) { q.x = end * (q.idx ? -25 : q.team ? 48 : -48); q.z = q.idx ? (q.idx - 5.5) * 5 : 0; q.cool = 0; }
  p.x = x; p.z = z; p.face = Math.atan2(gx - x, -z); s.putBall(x + Math.sin(p.face) * 0.5, z + Math.cos(p.face) * 0.5); s.gain(p); s.ctrl = p;
  let shot: Shot | null = null;
  for (let i = 0, after = 0; i < WAIT + HOLD + 60 + AFTER && after < AFTER; i++) {
    if (!lone && !shot) Object.assign(mate, { x, z: z + side * 3, vx: 0, vz: 0, cool: 1 });
    I.mz = az && i >= WAIT + HOLD - ARROW && !shot ? az : 0; press(I, 'shoot', i >= WAIT && i < WAIT + HOLD); s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false;
    for (const e of s.events) {
      if (e.e === 'kick' && e.p === p && !shot) {
        if (e.kind !== 'shot') return null; const G = s.reach(gx), away = Math.abs(gx - b.x), near = Math.atan2(F.GW - b.z * side, away), far = Math.atan2(-F.GW - b.z * side, away);
        shot = { D, off, aim, storm, angle: (near - far) * DEG, goal: false, saved: false, on: !!G && Math.abs(G.z) < F.GW && G.y < F.GH, way: ((near + far) / 2 - (G ? Math.atan2((G.z - b.z) * side, away) : Math.atan2(b.vz * side, b.vx * end))) * DEG, speed: hyp(b.vx, b.vz) };
      } else if (shot && e.e === 'save') shot.saved = true; else if (shot && e.e === 'goal') { shot.goal = true; after = AFTER; }
    }
    s.events.length = 0; if (shot) after++; if (shot && s.phase !== 'play') break;
  }
  return shot;
}

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), share = (a: Shot[], f: (q: Shot) => boolean) => a.filter(f).length / (a.length || 1), goals = (a: Shot[]) => share(a, (q) => q.goal), on = (a: Shot[]) => share(a, (q) => q.on);
const pct = (x: number, w = 6) => `%${Math.round(x * 100)}`.padStart(w), num = (x: number, w = 7) => x.toFixed(1).padStart(w);
/** how far they scatter around their own mean, degrees: every cell and arrow on its own, then all of them together */
const scatter = (a: Shot[]) => { const cells = new Map<string, number[]>(); for (const q of a) { const k = `${q.D} ${q.off} ${q.aim}`; cells.set(k, [...(cells.get(k) ?? []), q.way]); } let sum = 0, n = 0; for (const c of cells.values()) { const m = mean(c); for (const w of c) sum += (w - m) ** 2; n += c.length - 1; } return Math.sqrt(sum / Math.max(1, n)); };

/** degrees between the posts, from .. to */
const BANDS: [number, number][] = [[0, 4], [4, 6], [6, 8], [8, 11], [11, 15], [15, 20], [20, 30], [30, 90]];
/** Shares of goals and of shots between the posts. In a slit the FIRTINA is no sure thing, but still worth more than the same strike without it, and in front of the goal it is what it was */
const LIMIT = { SLIT: 9, slit: 0.3, some: 0.05, /** one place of TRICKS with one arrow */ trick: 0.4, OPEN: 20, open: 0.6, on: 0.85 };

function main() {
  const N = +(process.argv[2] ?? 6), t0 = Date.now(), all: Shot[] = []; let lost = 0, bad = 0, seed = 0;
  /** `n` shots from either wing, none left out */
  const volley = (D: number, off: number, aim: Aim, storm: boolean, n: number) => { const a: Shot[] = []; for (const side of [-1, 1]) for (let i = 0; i < n; i++) { const q = shoot(D, off, aim, storm, side, ++seed); if (q) a.push(q); else lost++; } return a; };
  for (const D of ROWS) for (const off of COLUMNS) for (const aim of AIMS) for (const storm of [true, false]) all.push(...volley(D, off, aim, storm, N));
  const tricks = TRICKS.flatMap(([D, off]) => AIMS.map((aim) => ({ name: `${D} m, taçtan ${F.HZ - off} m, ${aim}`, a: volley(D, off, aim, true, Math.max(N, MANY)) })));
  const fire = all.filter((q) => q.storm), plain = all.filter((q) => !q.storm), within = (a: Shot[], lo: number, hi: number) => a.filter((q) => q.angle >= lo && q.angle < hi), fail = (what: string) => { bad++; console.log('  HATA', what); };
  console.log(`${all.length} şut, ${lost} kez şut çıkmadı\n\nKALENİN GÖRÜNEN AÇISINA GÖRE  (FIRTINA | aynı vuruş FIRTINA'sız)\n${'açı°'.padEnd(8)}${'şut  gol isabet  kurtarış  saçılma°   m/s'.padStart(48)}  |${'şut  gol isabet  kurtarış  saçılma°   m/s'.padStart(48)}`);
  const half = (a: Shot[]) => `${String(a.length).padStart(9)}${pct(goals(a))}${pct(on(a), 7)}${pct(share(a.filter((q) => q.on), (q) => q.saved), 10)}${scatter(a).toFixed(2).padStart(10)}${num(mean(a.map((q) => q.speed)), 6)}`;
  for (const [lo, hi] of BANDS) if (within(all, lo, hi).length) console.log(`${`${lo}-${hi}`.padEnd(8)}${half(within(fire, lo, hi))}  |${half(within(plain, lo, hi))}`);
  for (const aim of AIMS) {
    console.log(`\nFIRTINA, ${aim}: gol/isabet  (satır: kale çizgisine m, sütun: ortadan m)\n${''.padEnd(6)}${COLUMNS.map((o) => String(o).padStart(10)).join('')}`);
    for (const D of ROWS) console.log(`${String(D).padStart(3)} m ${COLUMNS.map((o) => { const a = fire.filter((q) => q.D === D && q.off === o && q.aim === aim); return (a.length ? `${pct(goals(a), 0)}/${pct(on(a), 0)}` : '.').padStart(10); }).join('')}`);
  }

  console.log(`\nTAÇTAN FIRTINA\n${''.padEnd(28)}${'şut  gol isabet  kurtarış  saçılma°   m/s'.padStart(48)}`); for (const { name, a } of tricks) console.log(`${name.padEnd(35)}${half(a)}`);

  console.log('\nSINIRLAR'); const slit = within(fire, 0, LIMIT.SLIT), open = within(fire, LIMIT.OPEN, 360), above = (what: string, v: number, most: number) => { if (v > most) fail(`${what}: ${pct(v, 0)} > ${pct(most, 0)}`); }, below = (what: string, v: number, least: number) => { if (v < least) fail(`${what}: ${pct(v, 0)} < ${pct(least, 0)}`); };
  above('dar açıdan FIRTINA', goals(slit), LIMIT.slit); below('dar açıdan FIRTINA', goals(slit), LIMIT.some); below('dar açıda FIRTINA, aynı vuruşa göre', goals(slit), goals(within(plain, 0, LIMIT.SLIT)));
  below('karşıdan FIRTINA', goals(open), LIMIT.open); below('karşıdan FIRTINA, isabet', on(open), LIMIT.on);
  for (const { name, a } of tricks) above(name, goals(a), LIMIT.trick);
  console.log(`${bad ? `${bad} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
}
main();
