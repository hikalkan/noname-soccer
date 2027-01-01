// node --experimental-transform-types tools/prelaunch.ts - ŞUTTAN ÖNCE hangi kareye götürür, oradan şut yeniden denenebilir mi. Gerçek maçlar oynanır, oyunun kendi kaydedicisiyle kaydedilir, dosyadan okunur.
// 0,6 sn öncesinde top rakipteyse başlangıç, vuranın takımının topu aldığı karedir. Eski ve yeni kare gerçek Retake ile aynı tuşlarla oynanıp karşılaştırılır. Aynı sayılar hep aynı sonucu verir
import { Rng } from '../src/core/math.ts';
import type { Formation } from '../src/game/formation.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';
import { Film, type Head } from '../src/marks/film.ts';
import { pack, unpack } from '../src/marks/format.ts';
import { Recorder, type Extra } from '../src/marks/recorder.ts';
import type { Kit, Team } from '../src/player/kit.ts';
import { ground, having, Moments } from '../src/training/moment.ts';
import { Retake } from '../src/training/retake.ts';
import { seeds } from './samples.ts';

const DT = 1 / 60, ROWS = 1200, LEAD = 36, NEAR = 60, T0 = Date.now(), SHOTS = ['shot', 'header', 'volley', 'bicycle', 'chip'];
let bad = 0; const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); };
const press = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? q.t + DT : 0; q.down = on; };

// ------------------------------------------------------------------ real matches, as in tools/retake.ts
const kit = (shirt: string): Kit => ({ shirt, shirt2: '#ffffff', accent: '#ffffff', shorts: '#ffffff', socks: '#ffffff', sockBand: '#ffffff', number: '#ffffff', pattern: 'claw' });
const club = (name: string, shirt: string): Team => ({ name, short: name.slice(0, 3), city: '', cheer: '', kit: kit(shirt), alt: kit('#f6f3ee'), gk: kit('#17c37b'), players: Array.from({ length: 11 }, (_, i) => `${name[0]}${i + 1}`), skin: [], motto: '', boots: [] });
const NAMES = ['KUZEY', 'GÜNEY', 'DOĞU'], EXTRA: Extra = { teams: [club('GÜNEY', '#c5081c'), club('DOĞU', '#0f7a4c')], nums: [1, 2, 4, 5, 3, 7, 8, 6, 11, 9, 10], mode: 'quick', together: 'single', sky: 1, time: 'evening', scene: 'live' };
/** somebody who plays through the buttons and nothing else */
class Hand {
  private I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 40;
  constructor(seed: number) { this.R = new Rng(seed); }
  step(S: Sim, p: Pl) {
    const { I, R } = this, b = S.ball, gx = S.goalX(p.team), own = b.owner === p, set = S.set?.taker === p, far = Math.hypot(gx - p.x, p.z), hold = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 12; };
    const x = own || set ? gx - S.dir[p.team] * 5 - p.x : b.x - p.x, z = own || set ? -p.z * 0.5 : b.z - p.z, l = Math.hypot(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = R.chance(0.7); this.wait--;
    if (!this.key && this.wait < 0) {
      if (set && S.phase !== 'play') hold(S.pk || far < 28 ? 'shoot' : 'pass', R.int(6, 32)); else if (own && far < 26) hold('shoot', R.int(14, 36));
      else if (own && R.chance(0.05)) hold(R.pick(['pass', 'through', 'lob', 'change']), R.int(4, 24)); else if (!own && l < 5 && R.chance(0.08)) hold(R.pick(['tackle', 'slide', 'change']), R.int(3, 30));
    }
    if (--this.left < 0) this.key = ''; for (const k of BTNS) press(I, k, this.key === k); return I;
  }
}
interface Kind { seats: Side[]; half: number; seed: number; forms: [Formation, Formation] }
const KINDS: Kind[] = [{ seats: [0], half: 60, seed: 901, forms: ['4-3-3', '3-5-2'] }, { seats: [0, 1], half: 45, seed: 301, forms: ['4-4-2', '4-3-3'] }, { seats: [0, 0], half: 45, seed: 505, forms: ['3-5-2', '4-4-2'] }];
/** a whole match, marked whenever twenty more seconds have gone by. Each film comes back out of its file */
async function films(k: Kind, seed: number) {
  const S = new Sim({ half: k.half, difficulty: 0.76, seed, human: true, style: STYLES[seed % 5], seats: k.seats, formations: k.forms }, [0.8, 0.82]), hands = [1, 2].map((n) => new Hand(seed * 7 + n)), idle = [newInput(), newInput()], rec = new Recorder(), L: Film[] = []; S.setPhase('kickoff');
  for (let n = 1; n < 60 * 600 && S.phase !== 'full'; n++) {
    const live = S.phase === 'play' || S.phase === 'setpiece' || S.phase === 'kickoff', I = S.people.all.map((c, i) => (live ? hands[i].step(S, c.man) : idle[i])), given = I.length > 1 ? I : I[0]; S.step(DT, given); rec.step(S, given); if (!(n % ROWS)) L.push(rec.take(S, 0, EXTRA)!);
    S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 3) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
  }
  return Promise.all(L.map(async (f) => unpack(await pack(f))));
}

// ------------------------------------------------------------------ which frame
/** `plain` = the nearest frame to 0.6 s before the kick, `start` = where ŞUTTAN ÖNCE has to begin: worked out from the film alone */
interface Shot { f: Film; M: Moments; kick: number; by: number; kind: string; side: Side; plain: number; start: number }
function shots(f: Film): Shot[] {
  const M = new Moments(f); return f.head.events.flatMap(([kick, e, q]) => {
    const kind = String(q.kind), by = Number(q.p), side: Side = by < 11 ? 0 : 1, want = Math.max(0, kick - LEAD), plain = M.near(want); if (e !== 'kick' || !SHOTS.includes(kind) || (kind !== 'shot' && f.v(kick, 'shot') < 0) || plain < 0 || plain >= kick || Math.abs(plain - want) > NEAR) return [];
    const ours = Array.from({ length: kick - plain }, (_, i) => plain + i).find((r) => !M.at(r) && having(f, r) === side); return [{ f, M, kick, by, kind, side, plain, start: ours ?? plain }];
  });
}
/** the same scene over and over: to the ball, D into either corner, let go early, in the green and late */
function tries(s: Shot, row: number) {
  const take = { film: s.f, row, side: s.side }, sum = { n: 0, shot: 0, goal: 0, lost: 0 };
  for (const bar of [0.5, 0.7, 0.9]) for (const z of [-1, 1]) for (const seed of [1, 2, 3]) {
    const S = new Sim({ half: 90, seed, human: true, ...ground(take, NAMES).config }), r = new Retake(S, take), I = newInput(); let shot = false, lost = false, done = false;
    const step = () => { S.events.length = 0; r.step(DT, I); shot ||= S.events.some((e) => e.e === 'kick' && e.p.team === 0 && SHOTS.includes(e.kind)); }; step(); r.press(); step();
    for (let n = 0; n < 270 && !r.end; n++) {
      const c = S.ctrl, b = S.ball, mine = b.owner === c || (!!c.kick && !c.kick.done), x = b.x - c.x, y = b.z - c.z, l = Math.hypot(x, y) || 1, after = b.owner?.team !== 0; done ||= !!c.kick || S.people.all[0].charge > bar || n >= 90;
      I.mx = done || mine || !after ? 0 : x / l; I.mz = done ? 0 : mine ? z : after ? y / l : 0; press(I, 'shoot', mine && !done); step(); lost ||= n < 30 && S.ball.owner?.team === 1;
    }
    sum.n++; sum.shot += +shot; sum.goal += +(r.end === 'goal'); sum.lost += +lost;
  }
  return sum;
}
const pct = (n: number, of: number) => `%${((100 * n) / (of || 1)).toFixed(0)}`, total = (L: ReturnType<typeof tries>[]) => L.reduce((a, b) => ({ n: a.n + b.n, shot: a.shot + b.shot, goal: a.goal + b.goal, lost: a.lost + b.lost }), { n: 0, shot: 0, goal: 0, lost: 0 });

console.log('\nŞUTTAN ÖNCE');
const ALL: Shot[] = [], moved: Shot[] = [], WANTED = 8; // a ball won within the last 0.6 s is rare: more matches as long as there are too few
for (const more of seeds(0)) { for (const k of KINDS) for (const f of await films(k, k.seed + more)) ALL.push(...shots(f)); moved.splice(0, Infinity, ...ALL.filter((s) => s.start !== s.plain)); if (moved.length >= WANTED) break; }
const theirs = ALL.filter((s) => s.start === s.plain && having(s.f, s.plain) !== s.side), once = theirs.filter((s) => s.f.v(s.plain, 'owner') < 0);
{
  const by = new Map<Film, Shot[]>(); for (const s of ALL) by.set(s.f, [...(by.get(s.f) ?? []), s]); const wrong = [...by.values()].filter((L) => L[0].M.shots.join() !== [...new Set(L.map((s) => s.start))].sort((a, b) => a - b).join());
  check('her şut, top rakipteyse vuranın takımının topu aldığı kareden, değilse 0,6 sn öncesinden başlar', !wrong.length && ALL.length > 50, `${ALL.length} şut, ${moved.length} tanesi ileri alındı`);
  check('ileri alınan sahne uygun karedir, vuruştan önce hâlâ vakit vardır, iki takımda da olur', moved.length >= WANTED && moved.every((s) => !s.M.at(s.start) && s.kick - s.start >= 6) && new Set(moved.map((s) => s.side)).size === 2, `vuruştan ${Math.min(...moved.map((s) => s.kick - s.start))}..${Math.max(...moved.map((s) => s.kick - s.start))} adım önce`);
  check('gelişine vole, kafa ve seken top doğal karesinde kalır', once.length > 0 && once.every((s) => s.M.shots.includes(s.plain)), `${once.length} sahne; ayrıca ${theirs.length - once.length} şutta top vuruşa kadar rakibin ayağında ya da mücadelede`);
  const old = total(moved.map((s) => tries(s, s.plain))), now = total(moved.map((s) => tries(s, s.start))), say = (t: typeof old) => `şut ${pct(t.shot, t.n)}, gol ${pct(t.goal, t.n)}, yarım saniyede rakipte ${pct(t.lost, t.n)}`;
  check('ileri alınan sahnede aynı tuşlarla daha çok şut atılır, top daha az kaptırılır', now.shot > old.shot && now.shot > now.n * 0.8 && now.lost < old.lost, `eski kare: ${say(old)}; yeni kare: ${say(now)}`);
}
{ // recordings from anywhere: who struck it may be missing or nonsense
  const s = moved[0], change = (how: (h: Head) => void) => { const h = structuredClone(s.f.head); how(h); return new Moments(new Film(h, s.f.data)).shots; }, only = (p: unknown) => change((h) => { h.events = [[s.kick, 'kick', { kind: 'shot', p }]] as Head['events']; }).join();
  check('vuranı bilinmeyen kayıt doğal karesinde kalır', [undefined, null, 99, -1, 1.5, '5', NaN].every((p) => only(p) === String(s.plain))); check('aynı vuruş öteki takımınsa doğal kare kalır', only(s.by) === String(s.start) && only((s.by + 11) % 22) === String(s.plain));
  check('oyuna uymayan kayıtta şut yok', !change((h) => { h.pitch.HX += 3; }).length);
}
console.log(`\n${bad ? `${bad} HATA` : 'hepsi tamam'}, ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exit(bad ? 1 : 0);
