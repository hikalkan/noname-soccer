// node tools/keepfirst.ts [matches per way of running] - his man is on his way to a loose ball and sooner there than any rival: the game must not take him away, not even in the first moments after the ball has come loose.
// 1. the moment it was found in, built by hand with everybody shifted a little each time  2. what the game has to go on doing: whoever stands idle or comes second is relieved as before  3. whole matches, with the arrows held and let go, one and two people
import type { Control } from '../src/game/control.ts';
import '../src/game/control.ts';      // before sim.ts and for real, see handoff.ts
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, N = Math.max(1, +(process.argv[2] ?? 4) || 4), LEVELS = [0.45, 0.76, 0.95]; let bad = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info && `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
const point = (I: Input, x: number, z: number) => { const l = Math.max(1, Math.hypot(x, z)); I.mx = x / l; I.mz = z / l; };

/** what of a person's control is asked here, private there */
interface Inside { keeps?: () => boolean; relief(p: Pl): Pl | null; turn(): string; auto: boolean; switchCd: number; will: { led: boolean } }
/** One step in which the game may take his man away. `wants` = somebody else is so much better placed that it would, if he had no say in it; `first` = no rival plays the ball before his man, as everybody stands and moves in this step;
 *  `ours` = nobody of his own side does either; `held` = an arrow is held; `led` = he has led this man for a while; `taken` = it has done it */
interface Look { wants: boolean; first: boolean; ours: boolean; held: boolean; led: boolean; taken: boolean; seed: number }
/** Writes down every such step of this person. It is looked at when the game makes up its mind: the way of the ball may just have been read again, and a rival may have gone to ground since */
const watch = (S: Sim, c: Control, seed: number, L: Look[]) => {
  const x = c as unknown as Inside, step = c.step.bind(c), b = S.ball;
  c.step = (dt, I) => {
    const p = c.man, T = S.etaBall(p); let look: Look | null = null;
    if (S.phase === 'play' && !S.pk && !b.owner && p.idx && p.state === 'move' && !I.change.pressed && x.turn() === 'free') {
      x.keeps = () => false; const wants = x.auto && x.switchCd <= dt && !!x.relief(p); delete x.keeps;
      look = { wants, first: S.ps.every((q) => q.team === p.team || q.off || S.etaBall(q) > T), ours: S.inter[c.team] === p, held: Math.hypot(I.mx, I.mz) > 0.2, led: x.will.led, taken: false, seed };
    }
    step(dt, I); if (look) { look.taken = c.man !== p; L.push(look); }
  };
};

// ------------------------------------------------------------------
type Arrows = 'topa' | 'başka yöne' | 'yok';
/** A ball has just come off their keeper. One of ours and a rival run at it from two sides, a team-mate stands between it and our goal, which is at x > 0; everybody else is far away. As in sprintprobe.ts, first way, seed 2, step 5534 */
const scene = (seed: number, arrows: Arrows, moment: (S: Sim, p: Pl, foe: Pl, n: number) => void, place?: (S: Sim, R: Rng, p: Pl, mate: Pl, foe: Pl) => void) => {
  const S = new Sim({ half: 600, difficulty: LEVELS[seed % 3], seed, human: true }, [0.8, 0.8]), R = new Rng(seed * 11 + 5), c = S.me, I = newInput(), L: Look[] = [], [p, mate, foe] = [S.ps[9], S.ps[8], S.ps[17]];
  S.dir = [-1, 1]; S.set = null; S.setPhase('play'); for (const q of S.ps) { S.resetPl(q); put(q, q.idx ? -46 + (q.idx % 4) * 2 : q.team ? -50 : 50, q.idx ? (q.team ? 1 : -1) * (17 + q.idx) : 0); }
  put(p, -28.2 + R.range(-1, 1), -6.2 + R.range(-1, 1), -0.4, -8); put(foe, -23 + R.range(-1, 1), -11.8 + R.range(-1, 1), -8.6, 0.5); put(mate, -21 + R.range(-1, 1), -8 + R.range(-1, 1)); S.putBall(-27.3, -16); S.ball.vx = -1.6; S.ball.vz = 8.6; place?.(S, R, p, mate, foe);
  c.man = p; S.ball.lastTeam = 1; S.now = 5; S.sinceKick = 0.4; S.tick = R.int(0, 4); watch(S, c, seed, L);
  for (let n = 0; n < 24 && S.phase === 'play' && !S.ball.owner && c.man === p; n++) { if (arrows === 'topa') point(I, S.ball.x + S.ball.vx * 0.25 - p.x, S.ball.z + S.ball.vz * 0.25 - p.z); else if (arrows === 'başka yöne') point(I, -20, -4); I.sprint = arrows !== 'yok'; S.step(DT, I); S.events.length = 0; moment(S, p, foe, n); }
  return L;
};
const put = (p: Pl, x: number, z: number, vx = 0, vz = 0) => { Object.assign(p, { x, z, vx, vz, face: Math.hypot(vx, vz) > 0.5 ? Math.atan2(vx, vz) : Math.PI / 2 }); };
const many = (arrows: Arrows, moment: Parameters<typeof scene>[2], place?: Parameters<typeof scene>[3]) => Array.from({ length: 2400 }, (_, i) => scene(i + 1, arrows, moment, place)).flat();
const nothing = () => {};
/** the rival was a tenth of a second quicker when the ball was read last, and goes to ground for it before it is read again */
const slides = (S: Sim, p: Pl, foe: Pl, n: number) => { if (n > 10 && S.tick % 5 === 0 && S.interT[1] <= S.etaBall(p)) S.slide(foe); };

head('1. BULUNDUĞU AN  sahipsiz top, rakip okumadan hemen sonra kayıyor, adamı daha yeni koşturuyor');
for (const arrows of ['topa', 'başka yöne', 'yok'] as const) {
  const L = many(arrows, slides).filter((l) => l.wants && l.first && (l.held || l.ours)), lost = L.filter((l) => l.taken);
  check(`ok ${arrows}: topa ilk varacak adam onda kalır`, L.length > 20 && !lost.length, `${L.length} anın ${lost.length} tanesinde alındı, ${L.filter((l) => !l.led).length} tanesinde adamı daha yeni koşturuyordu`);
}

head('2. RAHATLAMA YERİNDE  oyunun yardım etmesi gereken anlar');
{
  const L = many('topa', nothing).filter((l) => l.wants && !l.first && !l.led); check('rakip topa gerçekten önce varıyorsa oyun yine değiştirir', L.length > 20 && L.every((l) => l.taken), `${L.filter((l) => l.taken).length}/${L.length}`);
  /** a slow ball, the team-mate next to it, his man a good way off and the rival further still */
  const behind = (S: Sim, R: Rng, p: Pl, mate: Pl, foe: Pl) => { S.putBall(-27, -10); S.ball.vx = R.range(-1, 1); put(p, -34 + R.range(-1, 1), 4 + R.range(-1, 1)); put(mate, -24, -8 + R.range(-1, 1)); put(foe, -8 + R.range(-2, 2), -24); };
  const idle = many('yok', nothing, behind).filter((l) => l.wants && l.first && !l.ours && !l.led); check('ok basmadan duran adamın yerine topa yakın olan yine gelir', idle.length > 20 && idle.every((l) => l.taken), `${idle.filter((l) => l.taken).length}/${idle.length}`);
  const runs = many('topa', nothing, behind).filter((l) => l.wants && l.first); check('aynı yerde topa koşan adam onda kalır', runs.length > 20 && !runs.some((l) => l.taken), `${runs.length} an`);
}

// ------------------------------------------------------------------
head(`3. BAŞTAN SONA MAÇLAR  koşu biçimi başına ${N} maç`);
/** where somebody without the ball runs to, as in sprintprobe.ts */
const WAYS: Record<string, (S: Sim, p: Pl) => [number, number]> = { 'topa doğru': (S, p) => [S.ball.x + S.ball.vx * 0.25 - p.x, S.ball.z + S.ball.vz * 0.25 - p.z], 'rakip kaleye': (S, p) => [S.goalX(0) - S.dir[0] * 12 - p.x, -p.z * 0.2], 'kendi kalesine': (S, p) => [-S.goalX(0) + S.dir[0] * 12 - p.x, -p.z * 0.2] };
/** Somebody at the buttons. `rests` = every now and then his fingers leave the arrows */
class Hand {
  I = newInput(); private R: Rng; private rests: boolean; private key: BtnName | '' = ''; private left = 0; private wait = 40; private pause = 0;
  constructor(seed: number, rests: boolean) { this.R = new Rng(seed); this.rests = rests; }
  step(S: Sim, c: Control, to: (typeof WAYS)[string]): Input {
    const { I, R } = this, p = c.man, own = S.ball.owner === p || S.set?.taker === p, press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 12; };
    point(I, ...(own ? [S.goalX(0) - S.dir[0] * 5 - p.x, -p.z * 0.3] as [number, number] : to(S, p))); I.sprint = true; if (this.rests && --this.pause < 0 && R.chance(0.015)) this.pause = R.int(10, 60); if (this.pause > 0 && !own) I.mx = I.mz = 0;
    if (!this.key && --this.wait < 0) { if (own && (S.set || R.chance(0.03))) press(Math.hypot(S.goalX(0) - p.x, p.z) < 23 ? 'shoot' : 'pass', R.int(4, 30)); else if (!own && R.chance(0.008)) press('change', 3); }
    if (--this.left < 0) this.key = ''; for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}
for (const [name, seats, rests] of [['tek kişi, ok hep basılı', [0], false], ['tek kişi, ok ara ara boşta', [0], true], ['aynı takımda iki kişi', [0, 0], true]] as const) {
  const L: Look[] = []; let ends = 0; for (const to of Object.values(WAYS)) for (let seed = 101; seed < 101 + N; seed++) {
    const S = new Sim({ half: 60, difficulty: LEVELS[seed % 3], seed, human: true, draw: true, seats }, [0.8, 0.8]), C = S.people.all, H = C.map((_, i) => new Hand(seed * 7 + i, rests)); C.forEach((c) => watch(S, c, seed, L)); S.setPhase('kickoff');
    for (let n = 0; n < 60 * 600 && S.phase !== 'full'; n++) { S.step(DT, C.map((c, i) => H[i].step(S, c, to))); S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf(); } if (S.phase === 'full') ends++;
  }
  const M = L.filter((l) => l.first && (l.held || l.ours)), lost = M.filter((l) => l.taken), given = L.filter((l) => l.taken).length;
  check(`${name}: topa ilk varacak adam hiç alınmaz, oyun gerekince yine değiştirir`, !lost.length && given > N && ends === N * 3, `sahipsiz topta ${given} değişim; ${M.length} adımda topa ilk varacaktı, oyun ${M.filter((l) => l.wants).length} kez almak isterdi, ${lost.length} kez aldı${lost.length ? `, tohum ${[...new Set(lost.map((l) => l.seed))].join(' ')}` : ''}`);
}

console.log(`\n${(performance.now() / 1000).toFixed(0)} s`); console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
