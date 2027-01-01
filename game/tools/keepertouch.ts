// node tools/keepertouch.ts [shots per case, a multiple of 8] [root of another copy] - a shot from 12-25 m that the keeper has read: does he get a hand to it, and is it a hand he can really have there?
// 1. his step: what the way his feet are going already is worth to him, never more than half of what they would have walked  2. shots with real buttons: a normal and a full strike, no arrow, a corner, a corner on the run and the
// opposite one, a narrow angle, a man in the way. Both goals, both sides, KOLAY, ORTA, ZOR and two people against each other  3. his feet: which way they went before he knew, against the way the ball really took. The run of the man who
// strikes says nothing about that. The very same shots with his feet on the wrong side, still and on the right one, and shots of the match that are alike  4. what he touches it with: arm, pace, moment
// With a second argument the very same shots are played with the game of another copy too, and the two stand below each other (`önce`, `şimdi`). Every limit is measured here on purpose; the exit code is 1 when one is broken.
// What becomes of shots from everywhere: flankshot.ts. Gloves on the real skeleton: reach.ts, divepath.ts. Alone with him: closing.ts
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BtnName, Input, Save, SaveKind } from '../src/game/types.ts';

async function load(root: URL) {
  const get = (file: string) => import(new URL(`src/game/${file}`, root).href), { Sim } = (await get('sim.ts')) as typeof import('../src/game/sim.ts'), { F } = (await get('field.ts')) as typeof import('../src/game/field.ts');
  const { BTNS, newInput } = (await get('types.ts')) as typeof import('../src/game/types.ts'), { poise } = (await get('closing.ts')) as typeof import('../src/game/closing.ts'); return { Sim, F, BTNS, newInput, poise };
}
type Game = Awaited<ReturnType<typeof load>>;

const DT = 1 / 60, hyp = Math.hypot, T0 = Date.now(), N = Math.max(8, Math.round(+(process.argv[2] || 16) / 8) * 8);
/** steps: the keeper finds his place, the arrow is down before the button is let go, the ball may be on its way, and so long after a parry somebody can still get to it */
const WAIT = 45, ARROW = 5, AFTER = 90, LOOSE = 60;
/** a run across the goal: steps before he presses, and about how fast he is with the ball, m/s, so that he strikes it where the place says */
const RUN = { STEPS: 15, PACE: 5.8 }, /** metres in front of him somebody stands in the way */ FRONT = 3;

const LEVELS = { KOLAY: { difficulty: 0.45, seats: [0] }, ORTA: { difficulty: 0.76, seats: [0] }, ZOR: { difficulty: 0.95, seats: [0] }, 'İKİ KİŞİ': { difficulty: 0.76, seats: [0, 1] } } as const;
type Level = keyof typeof LEVELS;
/** how long the button is held, steps */
const TIMING = { normal: 23, tam: 32 } as const;
type Timing = keyof typeof TIMING;
/** `run`: across the goal towards one side. `aim`: the arrow at the end, 1 = that side, -1 = the other one, 0 = none */
const WAYS = { oksuz: { run: false, aim: 0 }, köşe: { run: false, aim: 1 }, 'koşu yönü': { run: true, aim: 1 }, 'ters köşe': { run: true, aim: -1 } } as const;
type Way = keyof typeof WAYS;
type Kind = 'açık' | 'dar' | 'kapalı';
/** D = metres to the goal line, off = metres beside the middle */
interface Place { kind: Kind; D: number; off: number }
const at = (kind: Kind, ...a: [number, number][]): Place[] => a.map(([D, off]) => ({ kind, D, off }));
const PLACES = [...at('açık', [12, 0], [15, 0], [18, 0], [21, 0], [25, 0], [14, 6], [19, 9]), ...at('dar', [12, 14], [15, 17]), ...at('kapalı', [15, 0], [20, 5])];
interface Case { place: Place; timing: Timing; way: Way; seed: number }
const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];
const CASES: Case[] = PLACES.flatMap((place) => keys(TIMING).flatMap((timing) => (place.kind === 'açık' ? keys(WAYS) : (['oksuz', 'köşe'] as Way[])).map((way) => ({ place, timing, way })))).map((c, i) => ({ ...c, seed: 1 + i * 1000 }));

type End = 'gol' | 'tuttu' | 'çeldi' | 'blok' | 'direk' | 'dışarı';
interface Shot {
  level: Level; place: Place; timing: Timing; way: Way; /** which goal, which side of the pitch */ goal: number; side: number; end: End; /** between the posts as it left the boot */ on: boolean; fine: boolean; speed: number;
  /** m/s his feet carried him towards the place where it comes past him, below 0 = away from it: as it was struck, and the last moment before he knew where it goes */ lean: number; foot: number; /** in that last moment: metres it comes past beside him, seconds until then */ need: number; time: number;
  /** he had gone before it was struck; seconds from the strike to his dive, -1 = he never went */ early: boolean; went: number; /** as he goes: m/s his feet carry him towards it, seconds he still has */ step: number; left: number;
  /** metres from the middle of him to the ball, the nearest */ gap: number; /** a save: with what, metres from the middle of him to the ball and above the turf, m/s his body made on the way in a dive */ kind: SaveKind | ''; reach: number; high: number; body: number;
  /** metres in one step: his body, the ball */ leap: number; jump: number; /** beaten away, and a second later still nobody's hands are on it */ second: boolean;
}
const press = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? q.t + DT : 0; q.down = on; };
const DIVES: readonly SaveKind[] = ['low', 'mid', 'top'];

/** `push`: as it is struck his feet go that fast towards the ball, m/s, whatever they were doing. The strike itself stays the same */
function shoot({ Sim, F, BTNS, newInput }: Game, level: Level, { place, timing, way, seed }: Case, n: number, push?: number): Shot | null {
  // eight shots are every goal, side and corner once, half of them with a defender beside the man: then the keeper is not alone with him and keeps his everyday place
  const bit = (k: number) => ((n >> k) & 1 ? -1 : 1), end = bit(0), side = bit(1), to = side * bit(2), lone = end * side * bit(2) * bit(3) > 0, { difficulty, seats } = LEVELS[level], { run, aim } = WAYS[way], free = WAIT + TIMING[timing];
  const s = new Sim({ half: 600, difficulty, seed: seed + n, human: true, seats }, [0.8, 0.8]), b = s.ball, I = seats.map(() => newInput()), p = s.ps[7], g = s.gk(1), mate = s.ps[11 + 3];
  s.phase = 'play'; s.set = null; s.dir = end > 0 ? [1, -1] : [-1, 1]; for (const q of s.ps) { q.x = end * (q.idx ? -25 : q.team ? 48 : -48); q.z = q.idx ? (q.idx - 5.5) * 5 : 0; q.cool = 0; }
  p.x = end * (F.HX - place.D); p.z = side * place.off - (run ? to * RUN.PACE * (RUN.STEPS + TIMING[timing]) * DT : 0); p.face = Math.atan2(end * F.HX - p.x, -p.z); s.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); s.gain(p); s.ctrl = p;
  let shot: Shot | null = null, struck = 0, saved = -1, early = false, first: Save | null = null;
  /** his feet against the way of the ball, by where it really comes past him */
  const feet = (q: Shot) => { const P = s.reach(g.x); if (!P) return; q.foot = g.vz * Math.sign(P.z - g.z); q.need = Math.abs(P.z - g.z); q.time = P.t; };
  for (let i = 0; i < free + 60 + AFTER + LOOSE; i++) {
    if (!shot && place.kind === 'kapalı') { if (mate.state === 'move') { const dx = end * F.HX - p.x, l = hyp(dx, p.z); Object.assign(mate, { x: p.x + (dx / l) * FRONT, z: p.z - (p.z / l) * FRONT, vx: 0, vz: 0, cool: 0.19 /* no tackle, but he may throw himself in front of it */ }); } }
    else if (!shot && !lone) Object.assign(mate, { x: p.x, z: p.z + (place.off ? side : -to) * 3, vx: 0, vz: 0, cool: 1 });
    I[0].mz = shot ? 0 : aim && i >= free - ARROW ? aim * to : run && i >= WAIT - RUN.STEPS ? to : 0; press(I[0], 'shoot', i >= WAIT && i < free);
    if (shot && !first && b.shot && b.shot.t <= g.react) feet(shot);      // up to here he has not known: neither a quick step nor a dive for this ball is in it yet
    const gx = g.x, gz = g.z, bx = b.x, by = b.y, bz = b.z, held = b.owner === g; s.step(DT, I); for (const q of I) for (const k of BTNS) q[k].pressed = q[k].released = false;
    for (const e of s.events) {
      if (e.e === 'kick' && e.p === p && !shot) {
        if (e.kind !== 'shot') return null; const G = s.reach(end * F.HX); struck = i;
        shot = { level, place, timing, way, goal: end, side, end: 'dışarı', on: !!G && Math.abs(G.z) < F.GW && G.y < F.GH, fine: !!b.shot?.fine, speed: hyp(b.vx, b.vz), lean: 0, foot: 0, need: 0, time: 0, early, went: -1, step: 0, left: 0, gap: 99, kind: '', reach: 0, high: 0, body: 0, leap: 0, jump: 0, second: false };
        if (push !== undefined) { const P = s.reach(g.x); if (P) g.vz = push * Math.sign(P.z - g.z); } feet(shot); shot.lean = shot.foot;
      } else if (!shot) continue;
      else if (e.e === 'save' && saved < 0) {
        saved = i; shot.end = e.caught ? 'tuttu' : 'çeldi'; const v = g.save; if (v && !v.again) { shot.kind = e.kind; shot.reach = hyp(v.x - g.x, v.z - g.z); shot.high = v.y; if (DIVES.includes(e.kind)) shot.body = hyp(g.x - v.x0, g.z - v.z0) / Math.max(DT, v.hit); }
      } else if (e.e === 'block' && shot.end === 'dışarı') shot.end = 'blok'; else if (e.e === 'post' && shot.end === 'dışarı') shot.end = 'direk'; else if (e.e === 'goal') shot.end = 'gol';
    }
    s.events.length = 0; if (!shot) { early ||= g.state === 'dive'; continue; }
    if (!first && g.state === 'dive' && g.save) { first = g.save; shot.went = (i - struck) * DT; shot.left = first.hit; shot.step = g.jz * Math.sign(first.z - first.z0); }
    if (s.phase !== 'play') break; shot.leap = Math.max(shot.leap, hyp(g.x - gx, g.z - gz)); if (!held && b.owner !== g) shot.jump = Math.max(shot.jump, hyp(b.x - bx, b.y - by, b.z - bz)); if (saved < 0) shot.gap = Math.min(shot.gap, hyp(b.x - g.x, b.z - g.z));
    if (saved < 0 ? i - struck > AFTER : b.owner === g || i - saved >= LOOSE) { shot.second = saved >= 0 && b.owner !== g; break; }
  }
  return shot;
}
/** m/s: a shuffle, a good deal slower than he can. The same strikes with his feet on the wrong side, still and on the right one: into a corner from 14-21 m, so that he has the time to go at all */
const PUSH = [-3, 0, 3], LAB = CASES.filter(({ place, way }) => place.kind === 'açık' && place.D >= 14 && place.D <= 21 && WAYS[way].aim), HARDER: Level[] = ['ORTA', 'ZOR'];
/** always in the same order: the n-th shot of one version is the n-th of the other */
const play = (G: Game) => keys(LEVELS).flatMap((level) => CASES.flatMap((c) => Array.from({ length: N }, (_, n) => shoot(G, level, c, n))));

// ------------------------------------------------------------------ what has to hold
const LIMIT = {
  /** metres: the furthest a hand is from the middle of him, a stretched arm in a dive on average (hips to palm, as the model is built), how high */ span: 1.51, arm: 1.25, high: 3.01, /** m/s his body makes on average in a dive that gets there; metres in one step: his body, the ball */ body: 6.5, leap: 9.6 / 60, jump: 45 / 60,
  /** metres his fingertips get further than his palms, at most: 0.12 of fingers and half of a ball's radius */ tips: 0.18,
  /** m/s from which on his feet go one way. Metres beside him from which on it matters which. How much less he gets to with them on the wrong side than on the right one, the very same shots. And as many pairs of shots that are alike it takes to say something */ foot: 0.5, beside: 0.9, wrong: 0.1, alike: 40,
  /** seconds: nobody knows sooner than that where it goes */ knows: 0.025, /** share of the presses that are what they are meant to be */ timed: 0.85,
  /** ORTA and two people. Shots on target into the corner he has read, 14-19 m: share he gets a hand to, at least; goals of a full strike into it, at least. With an arrow from the middle the keeper of before got to about one in twenty (flankshot.ts) */ touch: 0.08, read: 0.4,
  /** goals of a full strike with a clear view: ORTA and two people, KOLAY; and how much more than a normal one it is worth */ full: 0.45, easy: 0.55, worth: 0.05, /** share of what he beats away that is a second ball */ second: 0.15,
  /** next to another copy: how much more he gets to (at least, at most), and by how much nothing else may move: KOLAY, narrow angles, the opposite corner */ more: [0.03, 0.25], easySame: 0.03, same: 0.08,
};
let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${info}`); };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), most = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0), rate = (a: Shot[], f: (q: Shot) => boolean) => a.filter(f).length / (a.length || 1);
const pct = (x: number, w = 0) => `%${Math.round(100 * x)}`.padStart(w), num = (x: number, w = 0, d = 2) => x.toFixed(d).padStart(w), goals = (a: Shot[]) => rate(a, (q) => q.end === 'gol'), got = (q: Shot) => q.end === 'tuttu' || q.end === 'çeldi';
/** share of those on target that he gets a hand, a boot or his body to */
const saves = (a: Shot[]) => rate(a.filter((q) => q.on), got), /** three standard deviations of a difference of two shares */ luck = (a: Shot[], b: Shot[]) => 3 * Math.sqrt(0.25 / (a.length || 1) + 0.25 / (b.length || 1));
const wide = (q: Shot) => q.place.kind === 'açık', middle = (q: Shot) => q.level === 'ORTA' || q.level === 'İKİ KİŞİ', full = (q: Shot) => q.timing === 'tam', /** into the corner the man has shown him, with the arrow or with his run. What his feet made of it: part 3 */ told = (q: Shot) => middle(q) && wide(q) && q.place.D >= 14 && q.place.D <= 19 && (q.way === 'köşe' || q.way === 'koşu yönü');

const here = await load(new URL('../', import.meta.url)), other = process.argv[3] ? await load(pathToFileURL(resolve(process.argv[3]) + '/')) : null;

console.log('1. ADIM  (kaleci topa doğru saniyede 4 m kayarken, top 0,30 s sonra yanında: adımının kazandırdığı m)');
{
  const V = [1, 2.5, 4, 5.4], TS = [0.06, 0.1, 0.2, 0.3, 0.35, 0.5], front: number[] = []; let over = 0, wing = 0, back = 0;
  for (const level of keys(LEVELS)) {
    const { difficulty, seats } = LEVELS[level], s = new here.Sim({ half: 600, difficulty, seed: 1, human: true, seats }, [0.8, 0.8]), g = s.gk(1), by = s.ps[7], hard = (difficulty - 0.45) / 0.5; s.dir = [1, -1]; Object.assign(g, { x: here.F.HX - 3, z: 0, vx: 0 }); Object.assign(by, { x: here.F.HX - 45, z: 0 });      // so far away that nothing but the step counts
    const gives = (v: number, T: number, w: number) => { g.vz = v; return here.poise(s, g, by, 3, T, w); }; front.push(gives(4, 0.3, 0).less);
    for (const v of V) for (const T of TS) { for (const w of [0, 0.5, 1]) over = Math.max(over, gives(v, T, w).less - (v * T) / 2); wing = Math.max(wing, Math.abs(gives(v, T, 1).less - Math.max(0.03, 0.3 * hard * Math.min(T, 0.35)) * v)); const wrong = gives(-v, T, 0); if (wrong.less || wrong.late < 0.045 * v - 1e-9) back++; }
    console.log(`  ${level.padEnd(9)} karşıdan ${num(front.at(-1)!)}  kanattan ${num(gives(4, 0.3, 1).less)}  (ayakları o sürede 1.20 m giderdi)`);
  }
  check('yürüyeceği yolun yarısından fazlası sayılmaz', over < 1e-9, `en çok ${num(Math.max(0, over), 0, 3)} m fazla`); check('kanattan gelen şutta adım eskisi gibi', wing < 1e-9); check('ters ayakta adım yardım etmez, geciktirir', !back);
  check('KOLAY eskisi gibi, iki kişi ORTA ile aynı, ZOR daha usta', Math.abs(front[0] - 0.12) < 1e-9 && front[1] > front[0] && front[2] > front[1] && front[3] === front[1]);
  // his fingertips: only in front of him, with his feet on their way to the ball already, and from neither too near nor too far
  const tips = keys(LEVELS).map((level) => {
    const { difficulty, seats } = LEVELS[level], s = new here.Sim({ half: 600, difficulty, seed: 1, human: true, seats }, [0.8, 0.8]), g = s.gk(1), by = s.ps[7]; s.dir = [1, -1]; Object.assign(g, { x: here.F.HX - 3, z: 0, vx: 0 });
    const gives = (v: number, away: number, wing: number, hot = 0) => { g.vz = v; Object.assign(by, { x: g.x - away, z: 0 }); s.ball.hot = hot; return here.poise(s, g, by, 3, 0.3, wing).tips; };
    return { right: gives(3, 13, 0), none: Math.max(gives(0, 13, 0), gives(-3, 13, 0), gives(3, 13, 1), gives(3, 5, 0), gives(3, 23, 0), gives(3, 13, 0, 1)) };
  });
  check('parmak ucu bir el boyunu geçmez, KOLAY kalecide yok', tips[0].right === 0 && tips[1].right > 0 && tips[2].right >= tips[1].right && tips[3].right === tips[1].right && tips.every((t) => t.right <= LIMIT.tips), tips.map((t) => num(t.right, 0, 3)).join(' '));
  check('dururken, ters ayakta, kanattan, dipten, uzaktan, FIRTINA: yok', tips.every((t) => t.none === 0));
}

const now = play(here), was = other ? play(other) : null, some = (L: (Shot | null)[], f: (q: Shot) => boolean) => L.filter((q): q is Shot => !!q && f(q)), of = (f: (q: Shot) => boolean) => some(now, f), all = of(() => true), before = (f: (q: Shot) => boolean) => some(was ?? [], f);
const ENDS: End[] = ['gol', 'tuttu', 'çeldi', 'blok', 'direk', 'dışarı'], HEAD = `${''.padEnd(34)}  şut ${ENDS.map((e) => e.padStart(6)).join(' ')} | kaleye gidende kurtarış | atladı  adım m/s  kalan s  en yakın m | el-gövde m  gövde m/s  ikinci top`;
const line = (name: string, a: Shot[]) => {
  const went = a.filter((q) => q.went >= 0), S = a.filter(got), dives = S.filter((q) => q.body > 0), beat = S.filter((q) => q.end === 'çeldi');
  return `${name.padEnd(34)}${String(a.length).padStart(5)} ${ENDS.map((e) => pct(rate(a, (q) => q.end === e), 6)).join(' ')} | ${pct(saves(a), 23)} | ${pct(went.length / (a.length || 1), 6)} ${num(mean(went.map((q) => q.step)), 9, 1)} ${num(mean(went.map((q) => q.left)), 8)} ${num(mean(a.map((q) => q.gap)), 11)} | ${num(mean(dives.map((q) => q.reach)), 10)} ${num(mean(dives.map((q) => q.body)), 10, 1)} ${pct(rate(beat, (q) => q.second), 11)}`;
};
const show = (name: string, f: (q: Shot) => boolean) => { if (was) { console.log(line(`${name}, önce`, before(f))); console.log(line(`${''.padEnd(name.length)}  şimdi`, of(f))); } else console.log(line(name, of(f))); };

console.log(`\n2. ŞUTLAR  (${now.length} şut, ${now.length - all.length} kez şut çıkmadı)\n${HEAD}`);
for (const level of keys(LEVELS)) for (const t of keys(TIMING)) show(`${level}, açık, ${t}`, (q) => q.level === level && wide(q) && q.timing === t);
console.log(`\nORTA VE İKİ KİŞİ\n${HEAD}`); for (const way of keys(WAYS)) for (const t of keys(TIMING)) show(`${way}, ${t}`, (q) => middle(q) && wide(q) && q.way === way && q.timing === t);
console.log(''); for (const c of PLACES) show(`${c.kind} ${c.D} m, ortadan ${c.off} m, tam`, (q) => middle(q) && q.place === c && full(q));

{
  console.log('\nSINIRLAR'); const M = of((q) => middle(q) && wide(q)), tam = M.filter(full), plain = M.filter((q) => !full(q)), read = of(told), hit = saves(read), easy = of((q) => q.level === 'KOLAY' && wide(q) && full(q));
  check('basışlar ölçülmek istenen basışlar', rate(all.filter(full), (q) => q.fine) > LIMIT.timed && rate(all.filter((q) => !full(q)), (q) => !q.fine) > LIMIT.timed && all.length > now.length * 0.95, `tam ${pct(rate(all.filter(full), (q) => q.fine))}, normal ${pct(rate(all.filter((q) => !full(q)), (q) => !q.fine))}`);
  check('okuduğu köşeye 14-19 m: eli değiyor', hit > LIMIT.touch, `kaleye gidenin ${pct(hit)} kadarı, en az ${pct(LIMIT.touch)}`); check('ama oraya tam vuruş hâlâ iyi bir şut', goals(read.filter(full)) > LIMIT.read, `gol ${pct(goals(read.filter(full)))}`);
  check('tam vuruş ödüllü', goals(tam) > LIMIT.full && goals(tam) > goals(plain) + LIMIT.worth, `gol ${pct(goals(tam))}, normal ${pct(goals(plain))}`); check('KOLAY ulaşılabilir', goals(easy) > LIMIT.easy, `gol ${pct(goals(easy))}`);
  const L = keys(LEVELS).map((l) => saves(of((q) => q.level === l && wide(q)))); check('iyi kaleci daha çok kurtarır: KOLAY < ORTA < ZOR', L[0] < L[1] && L[1] < L[2] + 0.03, L.map((x) => pct(x)).join(' '));
  const shut = of((q) => q.place.kind === 'kapalı'), slim = of((q) => q.place.kind === 'dar'), open = of(wide); check('önü kapalı ve dar açı açıktan iyi değil', goals(shut) < goals(open) && goals(slim) < goals(open) && shut.some((q) => q.end === 'blok'), `gol ${pct(goals(shut))} ve ${pct(goals(slim))}, açık ${pct(goals(open))}, kapalıda blok ${pct(rate(shut, (q) => q.end === 'blok'))}`);
  const beat = all.filter((q) => q.end === 'çeldi'); check('çeldiği top bazen ikinci top olur', rate(beat, (q) => q.second) > LIMIT.second, `${beat.length} çelmenin ${pct(rate(beat, (q) => q.second))} kadarı`);
  for (const [what, key] of [['iki kalede aynı', 'goal'], ['iki yanda aynı', 'side']] as const) { const a = all.filter((q) => q[key] > 0), b = all.filter((q) => q[key] < 0), d = Math.max(Math.abs(goals(a) - goals(b)), Math.abs(rate(a, got) - rate(b, got))); check(what, d < luck(a, b), `gol ${pct(goals(a))} ${pct(goals(b))}, kurtarış ${pct(rate(a, got))} ${pct(rate(b, got))}, pay ${pct(luck(a, b))}`); }
  const again = () => JSON.stringify([0, 1, 2, 3].map((n) => shoot(here, 'ORTA', CASES[n * 7], n))); check('aynı tohum aynı sonuç', again() === again());

  console.log(`\n3. AYAK  (ORTA, ZOR ve iki kişi, açık, kaleye giden ve en az ${num(LIMIT.beside, 0, 1)} m yanından geçen şutlar. Adım: topun geçeceği yere doğru m/s, eksi = ters yana)`);
  const field = of((q) => q.level !== 'KOLAY' && wide(q) && q.on && q.need > LIMIT.beside), SIDES = { 'ters adım': (q: Shot) => q.foot < -LIMIT.foot, duruyor: (q: Shot) => Math.abs(q.foot) <= LIMIT.foot, 'doğru adım': (q: Shot) => q.foot > LIMIT.foot };
  console.log(`  ${'sahada olan'.padEnd(26)} şut  kurtarış | adım: vuruşta  bilmeden önce | yanından m  geliş s  top m/s`);
  for (const way of keys(WAYS)) for (const side of keys(SIDES)) { const a = field.filter((q) => q.way === way && SIDES[side](q)); console.log(`  ${`${way}, ${side}`.padEnd(24)} ${String(a.length).padStart(5)} ${a.length ? `${pct(rate(a, got), 9)} | ${num(mean(a.map((q) => q.lean)), 13, 1)} ${num(mean(a.map((q) => q.foot)), 14, 1)} | ${num(mean(a.map((q) => q.need)), 10)} ${num(mean(a.map((q) => q.time)), 8)} ${num(mean(a.map((q) => q.speed)), 8, 1)}` : ''}`); }
  // the label only says where the man ran. It is no measure of the keeper's feet, so it has no limit: it is here to be seen
  const label = (way: Way) => { const a = field.filter((q) => q.way === way), on = of((q) => q.level !== 'KOLAY' && wide(q) && q.way === way); return `${way} ${pct(saves(on))} (ters adım ${pct(rate(a, SIDES['ters adım']))}, doğru ${pct(rate(a, SIDES['doğru adım']))})`; }; console.log(`  bilgi: şutörün koşusuna göre kurtarış, sınırsız: ${label('ters köşe')}, ${label('koşu yönü')}`);

  // the very same strikes, only his feet are different as the boot meets the ball
  const lab = HARDER.flatMap((level) => LAB.flatMap((c) => Array.from({ length: 8 }, (_, n) => PUSH.map((v) => shoot(here, level, c, n, v))))).filter((t): t is Shot[] => t.every((q) => !!q)), trios = lab.filter((t) => t[1].on && t[1].need > LIMIT.beside), hits = (a: Shot[][]) => PUSH.map((_, i) => rate(a.map((t) => t[i]), got));
  console.log(`\n  ${'aynı şut, vuruşta adımı'.padEnd(26)} şut  ${PUSH.map((v) => `${v} m/s`.padStart(8)).join(' ')}`); for (const way of keys(WAYS)) { const a = trios.filter((t) => t[0].way === way); if (a.length) console.log(`  ${way.padEnd(24)} ${String(a.length).padStart(5)}  ${hits(a).map((x) => pct(x, 8)).join(' ')}`); }
  const [wrong, still, right] = hits(trios); check('üçünde de şut birebir aynı', trios.length > 100 && lab.every((t) => t.every((q) => q.speed === t[0].speed && q.on === t[0].on)), `${trios.length} şut`);
  check('aynı şutta ters ayağa basan daha çaresiz', wrong < still && wrong < right - LIMIT.wrong, `kurtarış ters ${pct(wrong)}, duran ${pct(still)}, doğru ${pct(right)}`);

  // shots of the match that are alike: the same level and button, as far beside him to 0.4 m, as soon there to 0.06 s. Every group counts by how many pairs there are in it
  const groups = new Map<string, [Shot[], Shot[]]>(); for (const q of field) { const i = SIDES['ters adım'](q) ? 0 : SIDES['doğru adım'](q) ? 1 : -1; if (i < 0) continue; const key = [q.level, q.timing, Math.floor(q.need / 0.4), Math.floor(q.time / 0.06)].join(); let e = groups.get(key); if (!e) groups.set(key, (e = [[], []])); e[i].push(q); }
  let pairs = 0, off = 0, good = 0; for (const [a, b] of groups.values()) { const k = (a.length * b.length) / (a.length + b.length); pairs += k; off += k * rate(a, got); good += k * rate(b, got); }
  const alike = `kurtarış ters ${pct(off / (pairs || 1))}, doğru ${pct(good / (pairs || 1))}, eş ağırlığı ${num(pairs, 0, 0)}`; if (pairs >= LIMIT.alike) check('sahada benzer şutta da ters adım daha çaresiz', off < good, alike); else console.log(`  bilgi: sahada benzer şutlar, hüküm için en az ${LIMIT.alike} eş gerek: ${alike}`);

  console.log('\n4. TEMAS'); const S = all.filter((q) => got(q) && q.kind), dives = S.filter((q) => q.body > 0), went = all.filter((q) => q.went >= 0);
  check('ölçüm boş değil', dives.length > 30, `${S.length} kurtarış, ${dives.length} tanesi uçarak`); check('kolu uzamaz', most(S.map((q) => q.reach)) < LIMIT.span && most(S.map((q) => q.high)) < LIMIT.high, `en uzak ${num(most(S.map((q) => q.reach)))} m, en yüksek ${num(most(S.map((q) => q.high)))} m`);
  check('uçarken eli resimdeki kol boyunda', mean(dives.map((q) => q.reach)) < LIMIT.arm, `ortalama ${num(mean(dives.map((q) => q.reach)))} m`); check('gövdesi bir insan kadar hızlı', most(dives.map((q) => q.body)) < LIMIT.body, `dalışta ortalama ${num(mean(dives.map((q) => q.body)), 0, 1)}, en çok ${num(most(dives.map((q) => q.body)), 0, 1)} m/s`);
  check('ne o ne top sıçrar', most(all.map((q) => q.leap)) < LIMIT.leap && most(all.map((q) => q.jump)) < LIMIT.jump, `bir adımda ${num(most(all.map((q) => q.leap)))} ve ${num(most(all.map((q) => q.jump)))} m`);
  check('vuruştan önce atlamaz, görmeden bilmez', !all.some((q) => q.early) && went.every((q) => q.went > LIMIT.knows), `en erken vuruştan ${num(Math.min(...went.map((q) => q.went)), 0, 3)} s sonra`);
}

if (was) {
  console.log('\nÖNCEKİYLE'); const pair = (f: (q: Shot) => boolean) => [before(f), of(f)] as const, d =(g: (a: Shot[]) => number, [a, b]: readonly [Shot[], Shot[]]) => g(b) - g(a), text = (g: (a: Shot[]) => number, [a, b]: readonly [Shot[], Shot[]]) => `${pct(g(a))} -> ${pct(g(b))}`;
  const read = pair(told), rise = d(saves, read), easy = pair((q) => q.level === 'KOLAY'), slim = pair((q) => q.place.kind === 'dar'), turn = pair((q) => middle(q) && wide(q) && q.way === 'ters köşe'), equal = now.filter((q, i) => q?.level === 'KOLAY' && JSON.stringify(q) === JSON.stringify(was[i])).length;
  check('okuduğu köşede daha çok dokunuş, ama ölçülü', rise > LIMIT.more[0] && rise < LIMIT.more[1], `kurtarış ${text(saves, read)}, gol ${text(goals, read)}`); check('KOLAY yerinde', Math.abs(d(goals, easy)) < LIMIT.easySame, `gol ${text(goals, easy)}, ${equal}/${easy[1].length} şut birebir aynı`);
  check('dar açı yerinde', Math.abs(d(goals, slim)) < LIMIT.same, `gol ${text(goals, slim)}, kurtarış ${text(saves, slim)}`); check('ters köşe yerinde', Math.abs(d(goals, turn)) < LIMIT.same, `gol ${text(goals, turn)}, kurtarış ${text(saves, turn)}`);
  /** the same shots in both versions, by where his feet went before he knew: how many, and how many of them he got to, before and now */
  const twice = (side: number) => { const L = now.flatMap((q, i) => { const o = was[i]; return q && o && q.level !== 'KOLAY' && wide(q) && q.on && q.need > LIMIT.beside && q.foot * side > LIMIT.foot ? [[o, q]] : []; }); return [L.length, L.filter(([o]) => got(o)).length, L.filter(([, q]) => got(q)).length]; };
  const [n, a, b] = twice(-1), [N1, A, B] = twice(1); check('ters adımda parmak ucu da kurtarmaz', Math.abs(b - a) <= Math.max(1, LIMIT.same * n), `aynı ${n} şutta kurtarış ${a} -> ${b}`); console.log(`  bilgi: doğru adımda aynı ${N1} şutta kurtarış ${A} -> ${B}`);
}
console.log(`\n${bad ? `${bad} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
