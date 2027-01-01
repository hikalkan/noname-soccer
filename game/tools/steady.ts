// node tools/steady.ts [matches] - the ball goes where a foot or its own pace takes it: it is never suddenly somewhere else
// 0. the measure itself: a runner takes a slower ball along, and the same step tampered with, which it has to notice
// 1. tricks out of every moment of a run, by the buttons alone: with the ball close to him, a long step ahead, or still rolling away from his first touch. With nobody there the ball is never lost.
//    With rivals about it may be, more often at a bad moment, but only to one who is really there: an umpire of its own looks where everybody was. Nor does it ever go through anybody
//    1b. against a man on his way in: who presses in good time gets past him, who presses too late or all the time does not
// 2. one man and random keys: sharp turns, sprints, stops, passes and shots that he takes round with him
// 3. whole matches of people who press everything, the trick button too: duels, blocks, steals. In the last ones they also run at people and try every trick where it belongs
// Every limit is checked; the exit code is 1 when one of them is broken.
import { clamp01, Rng, wrapPi } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim, TRICK } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl, type Trick } from '../src/game/types.ts';

const DT = 1 / 60, MATCHES = +(process.argv[2] ?? 12), hyp = Math.hypot, KINDS = Object.keys(TRICK) as Trick[];
/** what is possible in one step (measured here on purpose, not imported from the game), metres */
const LIMIT = {
  /** 12 m/s, seen from the man: a foot, and the bit a shoulder moves him by */ foot: 0.2,
  /** the same limit as in touch.ts, seen from the pitch */ world: 0.42,
  /** what may be added to the pace the two of them were closing or parting with already, and to that of a free ball */ more: 0.03,
  /** up or down with a man on the grass, and off a heel */ y: 0.16, heel: 0.38,
  /** from the middle of him to a ball his boot has just met, and how high a boot gets */ boot: 0.6, hip: 1.1,
};
let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);
const n2 = (x: number, w = 6) => x.toFixed(2).padStart(w), part = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, most = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0);
const add = (o: Record<string, number>, k: string) => { o[k] = (o[k] ?? 0) + 1; }, list = (o: Record<string, number>) => Object.entries(o).map(([k, n]) => `${k} ${n}`).join(', ');
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; }, point = (I: Input, a: number | null) => { I.mx = a === null ? 0 : Math.sin(a); I.mz = a === null ? 0 : Math.cos(a); };

interface Spot { x: number; z: number }
interface Flight extends Spot { y: number; vx: number; vz: number }
/** Somebody has the ball who did not have it a step ago: it was at `b` and is at `c`, he was at `p` and is at `q`. A man who runs faster than it flies takes it further than its own pace does, but only like this:
 *  seen from him it has come its own way until his boot met it, and from there on it has gone with him. Not from out of his reach, no nearer, not aside, not with a pace against his run */
function carried(b: Flight, c: Flight, p: Spot, q: Spot) {
  const mx = q.x - p.x, mz = q.z - p.z, /** its way in this step seen from him, and the one its own pace had in store for it */ x = c.x - b.x - mx, z = c.z - b.z - mz, fx = b.vx * DT - mx, fz = b.vz * DT - mz, /** the share of the step until they met */ u = clamp01((x * fx + z * fz) / (fx * fx + fz * fz || 1));
  return hyp(x - fx * u, z - fz * u) <= LIMIT.more && hyp(c.x - q.x, c.z - q.z) <= LIMIT.boot && Math.max(b.y, c.y) <= LIMIT.hip && hyp(mx, mz) <= LIMIT.foot && c.vx * mx + c.vz * mz > 0;
}

/** the largest steps of the ball: with the same man before and after it, and with somebody else or nobody */
class Watch {
  held = 0; other = 0; foot = 0; world = 0; y = 0; loose = 0; /** how often it was faster than its own pace because the man who took it ran with it */ taken = 0; readonly wrong: string[] = [];
  private s: Sim | null = null; /** the pace the free ball has had in this step, m/s: a boot can send it off and somebody else stop it before the step is over */ private pace = 0;
  /** the same step: his foot has still led it, and it has come off somebody's leg before the step was over. Nobody but a rival who is really there does that */ private leg = false;
  private fail(what: string, at: string) { this.wrong.push(`${what} ${at}`); }
  private follow(s: Sim) {
    if (this.s === s) return; this.s = s; const fly = s.fly.bind(s), toe = s.toe.bind(s); s.fly = (b, h, real) => { if (real) this.pace = Math.max(this.pace, hyp(b.vx, b.vz)); fly(b, h, real); };
    s.toe = (q, sp, way) => { const b = s.ball; if (hyp(b.x - q.x, b.z - q.z) < TOUCH.shin) { this.leg = true; this.pace = Math.max(this.pace, hyp(b.vx, b.vz)); } toe(q, sp, way); };
  }
  /** one step of the match. Balls in a keeper's hands are left out: the picture puts those between his gloves */
  step(s: Sim, I: Input[], at: string) {
    const b = s.ball, o = b.owner, { x, y, z, vx, vz } = b, ox = o?.x ?? 0, oz = o?.z ?? 0, pace = o ? hyp(vx - o.vx, vz - o.vz) * DT : 0, was = o?.state, live = s.phase === 'play', gloves = !!o && s.inHands(o), stood = s.ps.map((q): Spot => ({ x: q.x, z: q.z })); this.follow(s); this.pace = 0; this.leg = false; s.step(DT, I); for (const J of I) for (const k of BTNS) J[k].pressed = J[k].released = false;
    const p = b.owner; if (!live || s.phase !== 'play' || gloves || (p && s.inHands(p))) return; const D = hyp(b.x - x, b.z - z), Y = Math.abs(b.y - y), R = o ? hyp(b.x - x - o.x + ox, b.z - z - o.z + oz) : 0;
    if (o && o === p) {
      const own = R <= pace + LIMIT.more, flick = o.state === 'trick' && o.trick === 'flick', say = `${at} ${was}>${o.state}${o.state === 'trick' ? ` ${o.trick}` : ''} ${D.toFixed(2)}/${R.toFixed(2)}/${Y.toFixed(2)} m`; this.held++; this.world = Math.max(this.world, D); if (!own) this.foot = Math.max(this.foot, R); if (!flick) this.y = Math.max(this.y, Y);
      if (D > LIMIT.world) this.fail('sıçradı', say); else if (R > LIMIT.foot && !own) this.fail('ayaktan hızlı', say); if (Y > (flick ? LIMIT.heel : LIMIT.y)) this.fail('yükseklik', say);
    } else { const off = D - Math.max(hyp(vx, vz), hyp(b.vx, b.vz), this.pace) * DT, ran = off > LIMIT.more && !!p && carried({ x, y, z, vx, vz }, b, stood[s.ps.indexOf(p)], p); this.other++; if (ran) this.taken++; else this.loose = Math.max(this.loose, off); if (o && this.leg && (D > LIMIT.world || (R > LIMIT.foot && D > hyp(vx, vz) * DT + LIMIT.more /* not only on its own way */))) this.fail('bacağa çarparken sıçradı', `${at} ${D.toFixed(2)}/${R.toFixed(2)} m`); if (off > LIMIT.more && !ran) this.fail('hızından fazla', `${at} ${o ? `${was} bırakırken` : p ? 'alırken' : 'boştayken'} ${D.toFixed(2)} m, +${off.toFixed(2)}${o ? `, adama göre ${R.toFixed(2)}` : ''}`); }
  }
  report() { check('top hep ayağın ya da kendi hızının götürdüğü yerde', !this.wrong.length, `${this.held} adım ayakta: sahada en çok ${this.world.toFixed(2)} m, adama göre ${this.foot.toFixed(2)} m, yükseklik ${this.y.toFixed(2)} m; ${this.other} adım el değiştirirken ve boşta: hızından en çok ${this.loose.toFixed(3)} m fazla${this.taken ? `, ${this.taken} kez de alanın koşusuyla` : ''}${this.wrong.length ? `; ${this.wrong.length} hata: ${this.wrong.slice(0, 6).join(' | ')}` : ''}`); }
}
/** one man on an empty pitch with both keepers, the ball at his feet or on its way to him */
function alone(seed: number, pass = 0) {
  const s = new Sim({ half: 6000, difficulty: 0.76, seed, human: true }, [0.8, 0.8]), p = s.ps[9], b = s.ball; s.dir = [1, -1]; s.set = null; s.setPhase('play'); for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx && q !== p; q.x = q.team ? 49 : -49; q.z = 0; q.think = 1e9; }
  p.x = p.z = 0; p.face = Math.PI / 2; s.ctrl = p; s.now = 1; b.owner = null; if (pass) { s.putBall(9, 0); Object.assign(b, { vx: -pass, target: p, lastTeam: 0 }); s.sinceKick = 0; } else { s.putBall(0.5, 0); s.gain(p); s.sinceKick = 1; } return { s, p, I: newInput() };
}

/** a rival at the ball, metres: from the middle of him to one his leg still gets to, or the boot he lunges with, to one that comes off his leg, to one that is inside him; from man to man when they touch; and how high there is something of him */
const TOUCH = { leg: 0.95, lunge: 1.25, shin: 0.46, inside: 0.22, body: 1.16, head: 1.7 };
/** Whose doing is it that he has lost the ball? The game is not asked: where everybody was before the step and where they are after it says who was there */
class Umpire {
  private x = 0; private z = 0; private heard = 0; private was = new Map<Pl, { x: number; z: number; ready: boolean; lunge: boolean }>();
  before(s: Sim) { this.x = s.ball.x; this.z = s.ball.z; this.heard = s.events.length; this.was = new Map(s.ps.filter((q) => !q.off).map((q) => { const lunge = q.state === 'charge' || q.state === 'slide'; return [q, { x: q.x, z: q.z, lunge, ready: lunge || (q.state === 'move' && q.cool <= DT && q.daze <= DT) }]; })); }
  /** how near the ball has come to the middle of him on its way through this step, both of them on the move */
  near(s: Sim, q: Pl) { const w = this.was.get(q); if (!w || q.off) return 9; const x = this.x - w.x, z = this.z - w.z, dx = s.ball.x - q.x - x, dz = s.ball.z - q.z - z, u = Math.max(0, Math.min(1, -(x * dx + z * dz) / (dx * dx + dz * dz || 1))); return hyp(x + dx * u, z + dz * u); }
  /** through whom it has gone. Between the legs it is meant for there is room, but only when they are apart */
  through(s: Sim, p: Pl) { return s.ball.y > TOUCH.head ? '' : s.ps.filter((q) => q.team !== p.team && !(p.trick === 'nutmeg' && q.clip === 'stumble_wide') && this.near(s, q) < TOUCH.inside).map((q) => `${this.near(s, q).toFixed(2)} m ${q.state}`).join(); }
  /** a foot that was free to play it, a leg in its way or a shoulder in him; '' = nobody was there */
  reason(s: Sim, p: Pl) {
    const b = s.ball, foes = s.ps.filter((q) => q.team !== p.team && !q.off), hit = foes.some((q) => hyp(q.x - p.x, q.z - p.z) < TOUCH.body) /* his shoulder is in him */ && (p.state === 'down' || s.events.slice(this.heard).some((e) => (e.e === 'tackle' || e.e === 'clash') && (e.p === p || e.on === p)));
    const boot = (q: Pl, else_: number) => (this.was.get(q)!.lunge ? TOUCH.lunge : else_); if (b.owner) return foes.includes(b.owner) && (hit ? this.near(s, b.owner) < TOUCH.body : this.near(s, b.owner) < boot(b.owner, TOUCH.leg) && this.was.get(b.owner)!.ready) ? 'kapıldı' : ''; if (b.last !== p) return foes.some((q) => q === b.last && this.near(s, q) < boot(q, TOUCH.shin)) ? 'bacağa çarptı' : '';
    return foes.some((q) => this.near(s, q) < TOUCH.shin && this.was.get(q)!.ready) ? 'rakip önce yetişti' : hit ? 'omuz yedi' : '';
  }
}

/** a rival: metres from the man along his arrows and to the left of them, how fast he comes at him, m/s (below 0 = he gives ground), or in the middle of a lunge */
interface Foe { al: number; la?: number; v?: number; lunge?: boolean }
/** Which trick it is depends on who is there when the button goes down. `foes`: `lie` = how far the ball lies to the left of the arrows. `arrows`: eighths of a turn off the way he looks. `shot`: the shot button goes down first.
 *  Whoever stands keeps his foot to himself, but he goes along like any defender: `still` = he does not even do that, `awake` = he plays on by himself, like everybody who is on the move. `most` = that is no bad moment for it: no larger share of the balls may be lost, twice as many at full tilt */
interface Scene { name: string; foes?: (R: Rng, lie: number) => Foe[]; arrows?: (R: Rng) => number; shot?: boolean; awake?: boolean; still?: boolean; most?: number }
const /** roulette, step-over, drag-back */ OPEN: Scene = { name: 'önü boş', arrows: (R) => R.int(-4, 4) }, /** a dropped shoulder: there is a way round him */ STILL: Scene = { name: 'önünde kıpırdamadan duran adam', foes: () => [{ al: 2.3 }], still: true, most: 0.002 }, ONE: Scene = { name: 'önünde bekleyip onunla kayan adam', foes: () => [{ al: 2.3 }], most: 0.03 };
const /** the rainbow: no way round on either side, and they stand */ WALL: Scene = { name: 'iki yan da kapalı', foes: (R) => { const al = R.range(1.8, 3.1); return [{ al }, { al: al - 0.1, la: 1.3 }, { al: al - 0.1, la: -1.3 }]; } };
const /** past him on one side and round him on the other */ COMING: Scene = { name: 'üstüne koşan adam', foes: (R) => [{ al: R.range(2.6, 4.1), la: R.range(-0.7, 0.7), v: R.range(2.5, 5) }], most: 0.06 };
const /** between his legs: he walks at him or lunges, the ball right in front of the middle of him */ LEGS: Scene = { name: 'topun tam karşısında', foes: (R, lie) => [{ al: R.range(1.6, 2.4), la: lie + R.range(-0.12, 0.12), v: R.range(0.8, 2.6), lunge: R.chance(0.25) }] };
const SHAM: Scene = { name: 'sahte şut, önü boş', shot: true }, SHAM_AT: Scene = { name: 'sahte şut, önünde adam', shot: true, foes: (R) => [{ al: 3.2, la: R.range(-0.5, 0.5) }], most: 0.03 };
/** out of the way of the trick, and near enough to a ball that comes off somebody */
const HELP = (R: Rng): Foe => ({ al: R.range(1, 3), la: R.pick([-1, 1]) * R.range(2, 3.2), v: R.range(1, 4) });
/** the same buttons at a bad moment: the man is right in front of him, gives ground, waits where he takes the ball, or has somebody with him */
const LATE: Scene[] = [
  { name: 'geç, dibindeki adama', awake: true, foes: (R) => [{ al: R.range(0.95, 1.6), la: R.range(-0.3, 0.3) }] },
  { name: 'geri çekilen adama', foes: (R) => [{ al: R.range(1.2, 2.2), la: R.range(-0.5, 0.5), v: -R.range(3, 5) }] },
  { name: 'yanda bekleyen adama', awake: true, arrows: (R) => R.pick([-2, 2]), foes: (R) => [{ al: R.range(0.95, 1.8), la: R.range(-0.4, 0.4) }] },
  { name: 'arkada bekleyen adama', awake: true, arrows: () => 4, foes: (R) => [{ al: R.range(0.95, 1.8), la: R.range(-0.4, 0.4) }] },
  { name: 'geç, üç uyanık adama', awake: true, foes: (R) => { const al = R.range(1.5, 2.2); return [{ al }, { al: al - 0.1, la: 1.3 }, { al: al - 0.1, la: -1.3 }]; } },
  { name: 'koşan adama, arkasında biri daha', foes: (R) => { const al = R.range(2.2, 3.4), la = R.range(-0.7, 0.7); return [{ al, la, v: R.range(2.5, 5) }, { al: al + R.range(0.8, 2.5), la: la + R.range(-2, 2), v: R.range(1, 4) }]; } },
  { name: 'geç, hızla üstüne gelen adama, yanda biri daha', foes: (R) => [{ al: R.range(2.4, 3.2), la: R.range(-0.6, 0.6), v: R.range(3.5, 6) }, HELP(R)] },
  { name: 'geç, topun dibindeki bacaklara, yanda biri daha', foes: (R, lie) => [{ al: R.range(1.3, 1.9), la: lie + R.range(-0.12, 0.12), v: R.range(0.8, 2.6), lunge: R.chance(0.25) }, HELP(R)] },
  { name: 'sahte şut, dibindeki adama', shot: true, awake: true, foes: (R) => [{ al: R.range(1, 1.9), la: R.range(-0.5, 0.5) }] },
];
/** puts them there, all of them with their eyes on him and nobody on top of the ball, `a` = where his arrows point, `cool` = seconds whoever stands keeps his foot to himself */
function meet(s: Sim, p: Pl, a: number, S: Scene, R: Rng, men: Pl[], cool: number) {
  const sin = Math.sin(a), cos = Math.cos(a), b = s.ball, far = sin * (b.x - p.x) + cos * (b.z - p.z), lie = cos * (b.x - p.x) - sin * (b.z - p.z); S.foes?.(R, lie).forEach(({ al: want, la = 0, v, lunge }, n) => {
    const q = men[n], al = hyp(want - far, la - lie) < 0.6 ? far + 0.6 : want; s.resetTo(q); if (S.still) q.speed = 0; Object.assign(q, { off: false, x: p.x + sin * al + cos * la, z: p.z + cos * al - sin * la, face: a + Math.PI, cool }); if (v || S.awake) Object.assign(q, { vx: -sin * (v ?? 0), vz: -cos * (v ?? 0), cool: 0, think: 0 }); if (lunge) { s.setState(q, 'charge', 'poke'); q.prey = p; }
  });
}

// ------------------------------------------------------------------
head('0. ÖLÇÜMÜN KENDİSİ  (koşan adam kendinden yavaş bir topu havadan alır)');
{
  /** One step of the game: he runs at `run` m/s, the ball is `far` metres in front of him, `y` high, and flies at `vx` m/s, below 0 = at him. `spoil` puts it somewhere else before the watch looks, `x` = where it was, `on` = how far he has got */
  const take = (far: number, spoil?: (b: Sim['ball'], p: Pl, x: number, on: number) => void, { run = 8.8, y = 0.74, vx = -3 } = {}) => {
    const { s, p, I } = alone(1, 3), b = s.ball, W = new Watch(), step = s.step.bind(s); s.putBall(far, 0); Object.assign(b, { y, vx, target: p, lastTeam: 0 }); p.vx = run;
    s.step = (dt, J) => { step(dt, J); if (spoil) { b.owner = p; spoil(b, p, far, p.x); } }; W.step(s, [I], `${far} m`); return { W, mine: b.owner === p, info: `${W.taken} kez koşusuyla${W.wrong.length ? `; ${W.wrong.join()}` : ''}` };
  };
  /** it goes with him to the millimetre, a little slower than he is */
  const glued = (b: Sim['ball'], _: Pl, x: number, on: number) => Object.assign(b, { x: x + on, z: 0, vx: 5, vz: 0 });
  const real = take(0.5); check('oyunda ayağının dibinden aldığı top onunla gider', real.mine && real.W.taken === 1 && !real.W.wrong.length, real.info);
  const late = take(0.61, (b, _, x, on) => Object.assign(b, { x: x + 0.25 * 3 * DT + 0.75 * on, z: 0, vx: 4, vz: 0 }), { vx: 3 }); check('adımın ilk çeyreğinde ayağına varan top oradan sonra onunla gider', late.W.taken === 1 && !late.W.wrong.length, late.info);
  const BAD: [string, ReturnType<typeof take>][] = [
    ['yalnız temas: adam duruyor, top sıçrıyor', take(0.5, (b, _, x) => Object.assign(b, { x: x + 0.1, z: 0, vx: 0, vz: 0 }), { run: 0 })],
    ['ters yön: koşusu kadar, ama geriye', take(0.5, (b, _, x, on) => Object.assign(b, { x: x - on, z: 0, vx: -3, vz: 0 }))],
    ['yeri doğru, hızı koşusuna karşı', take(0.5, (...a) => { glued(...a).vx = -3; })],
    ['uzaktan ayağına çekilen top', take(1, (b, p) => Object.assign(b, { x: p.x + 0.5, z: 0, vx: 5, vz: 0 }))],
    ['uzakta ona yapışık giden top', take(1, glued)],
    ['ayağının dibinde yana kayan top', take(0.5, (...a) => { glued(...a).z = 0.05; })],
    ['ayağın çıkmadığı yükseklikte yapışık top', take(0.5, glued, { y: 1.4 })],
    ['adamla birlikte ışınlanan top', take(0.5, (b, p, x, on) => { p.x += 0.3; glued(b, p, x, on + 0.3); })],
  ];
  for (const [name, { W, info }] of BAD) check(`yakalanır: ${name}`, !W.taken && W.wrong.length === 1, info);
}

// ------------------------------------------------------------------
head('1. ÇALIMLAR  (koşunun rastgele bir anında çalım düğmesi)');
{
  interface Row { gap: number[]; foot: number[]; end: number[]; at: number[]; top: number[]; tried: number; lost: number; won: number } const rows = Object.fromEntries(KINDS.map((k) => [k, { gap: [], foot: [], end: [], at: [], top: [], tried: 0, lost: 0, won: 0 }])) as unknown as Record<Trick, Row>; let ahead = 0, low = 0;
  /** 4000 runs, the scenes in turn. With a rival about a trick may fail, but then he has to be the one who has done it */
  const runs = (scenes: Scene[], dice: number, seed: number) => {
    const R = new Rng(dice), U = new Umpire(), sums = scenes.map(() => ({ W: new Watch(), kinds: {} as Record<string, number>, why: {} as Record<string, number>, fast: [0, 0], slow: [0, 0], asked: 0, done: 0, lost: 0, won: 0, late: 0, kicks: 0, odd: [] as string[], through: [] as string[] }));
    for (let i = 0; i < 4000; i++) {
      const { s, p, I } = alone(seed + i, i % 3 ? 0 : R.range(9, 18)), b = s.ball, S = scenes[i % scenes.length], T = sums[i % scenes.length], when = R.int(i % 3 ? 8 : 0, 60), turn = when - R.int(0, 14); let way: number | null = R.int(0, 7) * (Math.PI / 4), had = 0, kind: Trick | null = null, pace = T.slow, gone = 0; I.sprint = R.chance(0.7);
      const early = S.shot ? R.int(0, Math.min(16, when)) : 0, up = when - early + (S.shot ? R.int(Math.max(2, early - 8), 40) : 0);      // the shot button goes down that long before the other one, and is let go up to eight steps before it or long after
      for (let t = 0; t < 200; t++) {
        const now = b.owner === p && had++ === when; if (had === turn) way = R.int(0, 7) * (Math.PI / 4); else if (R.chance(0.01)) way = R.chance(0.3) ? null : R.int(0, 7) * (Math.PI / 4); let a = way;
        if (now) { a = p.face + (S.arrows?.(R) ?? 0) * (Math.PI / 4); meet(s, p, a, S, R, s.ps.slice(14), 9); s.events.length = 0; if (p.vx * Math.sin(a) + p.vz * Math.cos(a) > 7) pace = T.fast; }
        point(I, a); hold(I, 'change', now); if (S.shot) hold(I, 'shoot', b.owner === p && had > when - early && had <= up); const gap = hyp(b.x - p.x, b.z - p.z);
        if (now && b.y <= 0.4 && p.trickCd <= 0 && (p.state === 'move' || (S.shot && p.state === 'kick' && !p.kick!.done)) && (!S.shot || gap <= 1.3)) T.asked++;      // a ball that far away: he simply does not shoot
        const x = b.x - p.x, z = b.z - p.z, y = b.y; U.before(s); T.W.step(s, [I], `#${i}@${t}`);
        if (gone) { if (b.owner?.team === 1) { T.won++; rows[kind!].won++; break; } if (b.owner === p || t > gone + 90) break; continue; }      // who gets a ball that has come off somebody
        if (now) { for (const e of s.events) if (e.e === 'trick' && e.p === p) kind = e.kind; if (!kind) break; T.done++; pace[0]++; add(T.kinds, kind); rows[kind].gap.push(gap); rows[kind].foot.push(0); rows[kind].top.push(0); rows[kind].tried++; }
        if (!kind) { if (b.owner && b.owner !== p) break; continue; } if (s.events.some((e) => e.e === 'kick' && e.p === p)) T.kicks++; const r = rows[kind], n = r.foot.length - 1, hole = U.through(s, p); if (hole) T.through.push(`#${i}@${t} ${kind} ${hole}`);
        if (b.owner !== p) {
          const why = U.reason(s, p); T.lost++; r.lost++; pace[1]++; add(T.why, `${kind} ${why || 'nedensiz'}`); if (!why) T.odd.push(`#${i}@${t} ${kind} ${hyp(b.x - p.x, b.z - p.z).toFixed(2)} m`); if (b.owner) { T.won++; r.won++; break; } gone = t; continue;
        }
        r.foot[n] = Math.max(r.foot[n], hyp(b.x - p.x - x, b.z - p.z - z)); r.top[n] = Math.max(r.top[n], b.y);
        if (kind === 'flick' && p.state === 'trick' && r.at.length <= n && b.y > y + 0.1) { r.at.push(p.t); if (x * Math.sin(p.trickH) + z * Math.cos(p.trickH) > 0) ahead++; }      // it leaves the grass behind him and nowhere else
        if (p.state !== 'trick') { const g = hyp(b.x - p.x, b.z - p.z); r.end.push(g); if (g > 1.25) { T.late++; add(T.why, `${kind} uzakta kaldı`); } if (kind === 'flick' && (r.top[n] < 1.9 || b.y > 0.5)) low++; break; }
      }
    }
    scenes.forEach((S, n) => {
      const T = sums[n], info = `${T.lost} kaçan${T.won ? `, ${T.won} rakibin` : ''}, ${T.late} uzakta kalan${T.lost + T.late ? `: ${list(T.why)}; 7 m/s üstünde ${T.fast[1]}/${T.fast[0]} kaçan, altında ${T.slow[1]}/${T.slow[0]}` : ''}`; console.log(`  ${S.name}: ${list(T.kinds)}`); T.W.report(); check('düğme yutulmaz, ardından vuruş çıkmaz', T.done === T.asked && !T.kicks, `${T.done}/${T.asked}, ${T.kicks} vuruş`);
      if (!S.foes) { check('top çalım boyunca onda kalır, sonunda ayağının önünde', !T.lost && !T.late, info); return; }
      check('topu ancak ona yetişen bir rakip alır, yoksa top onda ve ayağının önünde', !T.odd.length && !T.late, `${info}${T.odd.length ? `; nedensiz: ${T.odd.slice(0, 5).join(' | ')}` : ''}`); check('top kimsenin içinden geçmez', !T.through.length, T.through.slice(0, 5).join(' | '));
      if (S.most) check('zamanında basan geçer, deparda da', T.lost <= S.most * T.done && T.fast[1] <= 2 * S.most * T.fast[0], `en çok %${100 * S.most}, deparda %${200 * S.most}`);
    });
  };
  runs([ONE, OPEN], 77, 100); runs([STILL], 80, 40000); runs([WALL, COMING, LEGS, SHAM, SHAM_AT], 78, 5000);
  console.log('  çalım     adet   top önde m: orta  en çok | bir adımda adama göre m: orta  en çok | sonunda m: orta  en çok | kaçan'); for (const k of KINDS) { const r = rows[k]; console.log(`  ${k.padEnd(6)} ${String(r.gap.length).padStart(7)} ${n2(part(r.gap, 0.5), 18)} ${n2(most(r.gap), 7)} | ${n2(part(r.foot, 0.5), 29)} ${n2(most(r.foot), 7)} | ${n2(part(r.end, 0.5), 15)} ${n2(most(r.end), 7)} | ${String(r.lost).padStart(5)}`); }
  /** The game sends the ball past a man or through his legs only from closer than 0.95 m, from further away the same press is a dropped shoulder: for those two that is as far as it gets */
  const far = (k: Trick) => (k === 'push' || k === 'nutmeg' ? 0.9 : 1.2), f = rows.flick; check('her türü ve uzaktaki top görüldü', KINDS.every((k) => rows[k].gap.length > 150 && most(rows[k].gap) > far(k)), KINDS.map((k) => `${k} ${rows[k].gap.length}`).join(', '));
  check('gökkuşağı topuğun arkasından kalkar, başın üstünden geçer, önüne düşer', f.at.length === f.gap.length && !ahead && !low, `kalkış orta ${part(f.at, 0.5).toFixed(2)} en geç ${most(f.at).toFixed(2)} s, tepe ${Math.min(...f.top).toFixed(2)}-${most(f.top).toFixed(2)} m, önden kalkan ${ahead}, alçak ${low}`);
  for (const k of KINDS) Object.assign(rows[k], { tried: 0, lost: 0, won: 0 }); runs(LATE, 79, 20000); check('kötü anda her türünde top gerçekten kaybedilir, rakibin de olur', KINDS.every((k) => rows[k].won > 0), KINDS.map((k) => `${k} ${rows[k].tried} denemede ${rows[k].lost} kayıp, ${rows[k].won} rakibin`).join(', '));
}

// ------------------------------------------------------------------
head('1b. ANINI SEÇMEK  (uyanık bir savunmacı üstüne geliyor; depar, oklar hep ona)');
{
  /** when he presses: d = metres to the man, `in_` = that one has committed himself, he lunges or comes at him at more than a walk. Everybody can see that much. Only the runs in which he has pressed count */
  const WAYS: [string, (d: number, in_: boolean) => boolean, boolean][] = [['zamanında', (d, in_) => in_ && d < 3.4, false], ['geç', (d, in_) => !in_ && d < 1.3, false], ['sürekli', () => true, true]], past: number[] = [], lost: number[] = [], N = 400;
  for (const [name, now, again] of WAYS) {
    const R = new Rng(41), U = new Umpire(), S: Scene = { name, foes: (R) => [{ al: 8, la: R.range(-0.8, 0.8), v: R.range(2.5, 4.5) }] }, odd: string[] = []; let ok = 0, took = 0, tried = 0, runs = 0;
    for (let i = 0; i < N; i++) {
      const { s, p, I } = alone(30000 + i), b = s.ball, q = s.ps[14], h = Math.PI / 2; I.sprint = true; let n = 0;
      for (let t = 0; t < 240; t++) {
        if (t === 40) meet(s, p, h, S, R, [q], 0); const go = t >= 40 && q.x > p.x && (again || !n) && b.owner === p && p.state === 'move' && p.trickCd <= 0 && now(hyp(q.x - p.x, q.z - p.z), q.state === 'charge' || -q.vx > 1); if (go) n++; point(I, h); hold(I, 'change', go); const had = b.owner === p && p.state === 'trick';
        U.before(s); s.step(DT, [I]); for (const k of BTNS) I[k].pressed = I[k].released = false; if (had && b.owner !== p && !U.reason(s, p)) odd.push(`#${i}@${t}`); if (b.owner?.team === 1) { if (n) took++; break; } if (t > 40 && b.owner === p && p.x > q.x + 1) { if (n) ok++; break; }
      } tried += n; if (n) runs++;
    }
    past.push(ok / runs); lost.push(took / runs); console.log(`  ${name.padEnd(10)} ${runs} atak: geçti %${(100 * ok / runs).toFixed(0)}, kaptırdı %${(100 * took / runs).toFixed(0)}, atak başına ${(tried / runs).toFixed(1)} çalım`); check('topu ancak ona yetişen bir rakip alır', !odd.length, odd.slice(0, 5).join());
  }
  check('zamanında basan geçer, geç ya da sürekli basan geçemez ve topu kaptırır', past[0] > 0.85 && past[0] > past[1] + 0.25 && past[0] > past[2] + 0.25 && lost[1] > lost[0] + 0.1 && lost[2] > lost[0] + 0.1);
}
// ------------------------------------------------------------------
head('2. TEK BAŞINA  (rastgele oklar, depar, duruş, pas ve şut)');
{
  const W = new Watch(), R = new Rng(5); let kicks = 0, open = 0, turns = 0; for (let i = 0; i < 300; i++) {
    const { s, p, I } = alone(9000 + i, i % 2 ? R.range(8, 20) : 0), b = s.ball; let key: BtnName | '' = '', left = 0, way: number | null = 0;
    for (let t = 0; t < 600 && s.phase === 'play'; t++) {
      if (R.chance(0.05)) { const a = R.chance(0.15) ? null : R.int(0, 7) * (Math.PI / 4); if (a !== null && way !== null && Math.cos(a - way) < -0.5) turns++; way = a; } if (R.chance(0.02)) I.sprint = !I.sprint; point(I, way); if (--left < 0) key = ''; if (!key && b.owner === p && R.chance(0.012)) { key = R.pick(['pass', 'through', 'lob', 'shoot'] as const); left = R.int(2, 40); } for (const k of BTNS) hold(I, k, k === key);
      W.step(s, [I], `#${i}@${t}`); if (s.opening) open++; for (const e of s.events.splice(0)) if (e.e === 'kick' && e.p === p) kicks++; if (Math.abs(p.x) > 40 || Math.abs(p.z) > 24 || (!b.owner && s.sinceKick > 0.6 && !b.target)) { p.x = p.z = 0; p.vx = p.vz = 0; s.putBall(R.range(-0.6, 0.6), R.range(-0.6, 0.6)); b.lastTeam = 0; s.gain(p); }
    }
  }
  W.report(); check('dönüş, ilk dokunuş ve vuruş görüldü', kicks > 300 && open > 1000 && turns > 1000, `${kicks} vuruş, ${turns} ani dönüş, ${open} adım kendi açtığı topun peşinde`);
}

// ------------------------------------------------------------------
/** the last kind of match has to show every trick, and the seats change from one to the next: never less than all three */
const CHOSEN = Math.max(3, MATCHES);
head(`3. MAÇLAR  (${MATCHES} maç: tek kişi, karşılıklı, aynı takım; çalım da deneyen rastgele tuşlar; ${CHOSEN} maç da çalımı yerinde deneyen)`);
{
  const away = (p: Pl, q: Pl) => hyp(q.x - p.x, q.z - p.z), /** whom he has to meet, and what he hopes for then */ GOALS: [Scene, Trick][] = [[LEGS, 'nutmeg'], [WALL, 'flick'], [COMING, 'push'], [SHAM, 'sham'], [OPEN, 'drag']];
  /** `bold` = how often a man on the ball tries a trick instead of a pass or a shot. `picks` = he also runs at the man in front of him and tries it there, and now and then he meets just the man the game wants for a trick. Returns where everything is in the end */
  const play = (m: number, bold: number, W: Watch, seen: Record<string, number>, picks = false) => {
    const seats = ([[0], [0, 1], [0, 0]] as const)[m % 3], s = new Sim({ half: 60, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 640 + m, human: true, seats, style: STYLES[m % 5] }, [0.8, 0.82]), R = new Rng(m + 9), I = seats.map(() => newInput()), key: (BtnName | '')[] = seats.map(() => ''), left = seats.map(() => 0), wait = seats.map(() => 30), b = s.ball; s.wet = m % 2; s.setPhase('kickoff');
    const /** steps until the trick button follows the shot button */ sham = seats.map(() => -1), /** and until he meets somebody again */ rest = seats.map(() => 0);
    /** the trick button now, or the shot button and then that one */
    const press = (n: number, shot = false) => { key[n] = shot ? 'shoot' : 'change'; sham[n] = shot ? R.int(1, 14) : -1; left[n] = R.int(3, 34); wait[n] = left[n] + R.int(10, 70); };
    const dare = (p: Pl, J: Input, n: number) => {
      J.sprint = true; if (--rest[n] < 0) wait[n] = Math.max(wait[n], 9); /* he keeps it until he has tried */ if (p.trickCd > 0) return; const run = p.vx * Math.sin(p.face) + p.vz * Math.cos(p.face), foes = s.ps.filter((q) => q.team !== p.team && !q.off && q.idx && q.state === 'move').sort((x, y) => away(p, y) - away(p, x)), spare = foes.filter((q) => !s.who(q));
      if (rest[n] < 0 && run > 6.3 && b.y < 0.25 && hyp(b.x - p.x, b.z - p.z) < 0.95 && Math.abs(p.x) < F.HX - 10 && Math.abs(p.z) < F.HZ - 5 && spare.length > 2) { // the trick that has been seen least: through his legs only as long as nobody expects anything of the kind, over his head only with the feet for it
        const [S] = GOALS.filter(([S]) => S !== LEGS || s.heat[p.team] < 0.7).reduce((x, y) => ((seen[y[1]] ?? 0) < (seen[x[1]] ?? 0) ? y : x)), a = p.face + (S.arrows?.(R) ?? 0) * (Math.PI / 4); meet(s, p, a, S, R, spare, 0); point(J, a); press(n, S.shot); rest[n] = R.int(30, 90); return;
      }
      const q = foes.findLast((q) => Math.abs(wrapPi(Math.atan2(q.x - p.x, q.z - p.z) - p.face)) < 0.9); if (!q || away(p, q) > 8) return; const at = Math.atan2(q.x - p.x, q.z - p.z); point(J, at); if (away(p, q) < 4.2 && R.chance(0.03)) { const u = R.next(); point(J, at + (u < 0.1 ? Math.PI / 2 : u < 0.2 ? Math.PI : 0)); press(n, u > 0.8); }
    };
    for (let i = 0; i < 60 * 400 && s.phase !== 'full' && !s.so; i++) {
      s.people.all.forEach((c, n) => {
        const J = I[n], p: Pl = c.man, own = b.owner === p || s.set?.taker === p, gx = s.goalX(c.team), x = own ? gx - p.x : b.x + b.vx * 0.2 - p.x, z = own ? -p.z * 0.4 : b.z + b.vz * 0.2 - p.z; J.holdThrough = !!n || m % 2 === 1; J.sprint = Math.sin(i * 0.02 + n) > 0;
        if (i % 12 === n) point(J, own || hyp(x, z) > 0.5 ? (Math.round(Math.atan2(x, z) / (Math.PI / 4)) + (own && R.chance(0.3) ? R.pick([-1, 1]) : 0)) * (Math.PI / 4) : null);
        if (--left[n] < 0) key[n] = ''; if (picks && !key[n] && b.owner === p && p.idx && p.state === 'move' && s.phase === 'play') dare(p, J, n);
        if (!key[n] && --wait[n] < 0 && (own || (b.target === p && R.chance(0.1)) || R.chance(0.004))) { key[n] = own ? (R.chance(bold) ? 'change' : hyp(gx - p.x, p.z) < 20 ? 'shoot' : R.pick(['pass', 'pass', 'pass', 'through', 'lob'] as const)) : b.owner && b.owner.team !== c.team ? 'tackle' : 'pass'; left[n] = R.int(3, 34); wait[n] = left[n] + R.int(10, 70); } for (const k of BTNS) hold(J, k, key[n] === k || (k === 'change' && sham[n] === 0)); sham[n]--;
      });
      W.step(s, I, `maç ${m}@${i}`); for (const e of s.events.splice(0)) add(seen, e.e === 'trick' ? e.kind : e.e); if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    return [b.x, b.y, b.z, s.rng.s, ...s.ps.flatMap((p) => [p.x, p.z])].join();
  };
  const all: Record<string, number> = {}; for (const [name, bold, picks] of [['yalnız bilgisayar çalım atar', 0, false], ['çalım düğmesiyle', 0.6, false], ['çalımı yerinde deneyen', 0, true]] as const) {
    const W = new Watch(), seen: Record<string, number> = {}; for (let m = 0; m < (picks ? CHOSEN : MATCHES); m++) play(m, bold, W, seen, picks); if (bold || picks) for (const k of KINDS) all[k] = (all[k] ?? 0) + (seen[k] ?? 0);
    console.log(`  ${name}: ${seen.kick} vuruş, ${seen.steal ?? 0} top kapma, ${seen.tackle ?? 0} temas, ${KINDS.map((k) => `${k} ${seen[k] ?? 0}`).join(', ')}`); W.report();
  }
  check('maçta da her çalım görüldü', KINDS.every((k) => all[k] > (MATCHES + CHOSEN) / 4), KINDS.map((k) => all[k]).join(' / '));
  const twice = [false, true].map((picks) => [0, 1].map(() => play(1, 0.6, new Watch(), {}, picks))); check('aynı tohum ve tuşlar aynı maçı verir', twice.every(([a, b]) => a === b));
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
