// node tools/challengehold.ts - when may the game take a man away from the person who plays him, and what is a press worth that came a moment after it has done so?
// Every rule is asked in the running simulation: moments out of the hand, played on with real buttons, and whole matches of somebody who slides a lot. Who gets there in time is worked out here once more, from the legs of the men alone (`there`)
import { Control } from '../src/game/control.ts';      // before sim.ts and for real, see handoff.ts
import { Rng } from '../src/core/math.ts';
import { read } from '../src/game/ai.ts';
import { attack, stops } from '../src/game/intercept.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, LEVELS = [0.45, 0.76, 0.95]; let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t), tell = (t: string) => console.log(`    bilgi: ${t}`);
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** seconds between two looks at the attack, and how near is near enough: LOOK in intercept.ts */
const STEP = 0.2, NEAR = 0.75;
/** seconds into a challenge in which it can still win the ball: chargeContact and slideContact in sim.ts */
const REACH: Partial<Record<Pl['state'], number>> = { charge: 0.32, slide: 0.62 };
/** m/s, what a second is worth in metres, and how many of them a man he has just let go of has to be better by: SPRINT and AGAIN in control.ts */
const SPRINT = 7, COST = 4;
/** steps until anybody can have seen what the game has done, and the longest a chosen man waits for the end of a lunge: BLIND in control.ts, with the step it begins in */
const BLIND = 12, EYES = 13;

const far = (s: Sim, p: Pl) => hyp(s.ball.x - p.x, s.ball.z - p.z);
/** he gets into the way of the attack as long as it is looked at */
const there = (s: Sim, p: Pl, W = attack(s, p.team)) => W.some((w, i) => !w.up && s.eta(p, w.x, w.z, NEAR) <= i * STEP);
const put = (p: Pl, x: number, z: number, vx = 0, vz = 0) => { Object.assign(p, { x, z, vx, vz }); p.face = hyp(vx, vz) > 0.5 ? Math.atan2(vx, vz) : Math.PI / 2; };
/** A rival runs at our goal, which is on the left. Three of ours are somewhere near his way, everybody else is far upfield, and the man he plays is wherever `own` puts him */
const scene = (i: number, own: (p: Pl, foe: Pl, R: Rng) => void) => {
  const s = new Sim({ half: 600, difficulty: LEVELS[i % 3], seed: 900 + i, human: true }, [0.8, 0.82]), R = new Rng(i * 17 + 5), c = s.me, foe = s.ps[20], a = R.range(-0.5, 0.5), v = R.range(5, 8.5);
  s.dir = [1, -1]; s.set = null; s.phase = 'play'; for (const p of s.ps) if (p.idx) put(p, 24 + (p.idx % 5) * 4, (p.idx - 5) * 5.5); s.gk(0).x = -48; s.gk(1).x = 48;
  put(foe, R.range(-22, 14), R.range(-16, 16), -Math.cos(a) * v, Math.sin(a) * v); for (const k of [2, 3, 4]) put(s.ps[k], R.range(-44, foe.x + 6), R.range(-30, 30), R.range(-5, 5), R.range(-4, 4));
  s.putBall(foe.x - 0.6, foe.z); s.gain(foe); s.ball.vx = foe.vx; s.ball.vz = foe.vz; c.man = s.ps[9]; own(c.man, foe, R); read(s); c.promise(); return { s, c, R, foe };
};
/** somewhere behind the man with the ball, as after losing it there */
const behind = (p: Pl, foe: Pl, R: Rng) => put(p, foe.x + R.range(1, 20), foe.z + R.range(-12, 12), R.range(-3, 7), R.range(-3, 3));

// ------------------------------------------------------------------
head('1. YETİŞEN, GEÇ KALANIN ÖNÜNDEDİR');
{
  let men = 0, late = 0, close = 0, wrong = 0, marks = 0, missed = 0; for (let i = 0; i < 1500; i++) {
    const { s, c } = scene(i, behind), W = attack(s, 0), M = s.mates(0).filter((p) => p.idx).map((p) => ({ p, in: there(s, p, W), u: stops(s, p, W) })), last = Math.max(-1, ...M.filter((m) => m.in).map((m) => m.u)), first = Math.min(99, ...M.filter((m) => !m.in).map((m) => m.u));
    men += M.length; late += M.filter((m) => !m.in).length; if (last > 0 && first < 99) { if (first < last + 0.5) close++; if (first <= last) wrong++; } if (M.some((m) => m.in && m.p !== c.man)) { marks++; if (!M.find((m) => m.p === c.next)!.in) missed++; }
  }
  check('sıralamada geç kalan hiç kimse yetişenin önüne geçmez', !wrong && close > 20, `${wrong} yanlış sahne, ${men} adamın ${late} kadarı geç, ${close} sahnede ikisi başa baş`); check('biri yetişiyorsa işaret yetişen birindedir', !missed && marks > 500, `${marks - missed}/${marks}`);
}

// ------------------------------------------------------------------
head('2. OYUN ADAMI KENDİSİ NE ZAMAN DEĞİŞTİRİR');
{
  /** plays on without any button until the game changes his man, and says what the two were worth just before */
  const wait = (i: number, down: boolean) => {
    const { s, c } = scene(i, behind), I = newInput(), b = s.ball, p = c.man; if (down) { s.setState(p, 'down', 'fall'); p.lock = 9; }
    for (let n = 0; n < 45; n++) { const q = c.next, o = b.owner; if (!q || o?.team !== 1) return null; const r = { own: there(s, p), his: there(s, q), away: far(s, q) > far(s, p) }; s.step(DT, I); if (b.owner !== o || s.phase !== 'play') return null; if (c.man !== p) return { ...r, marked: c.man === q }; } return null;
  };
  const N = 2500, L = Array.from({ length: N }, (_, i) => wait(i, false)).filter((r) => r !== null), count = (f: (r: (typeof L)[number]) => boolean) => L.filter(f).length, off = count((r) => !r.own && !r.his && r.away);
  check('ikisi de yetişemiyorsa toptan daha uzaktaki adama atlamaz', !off, `${off} kez, ${L.length} değişimde`); check('yetişen adamı yine kendiliğinden verir', count((r) => r.his) > N / 20, `${count((r) => r.his)} kez`); check('verdiği hep işaretli adamdır', L.every((r) => r.marked));
  tell(`ikisi de geç kalırken topa daha yakın olana ${count((r) => !r.his && !r.away)} kez geçti`);
  const D = Array.from({ length: 400 }, (_, i) => wait(i, true)).filter((r) => r !== null); check('yerdeki adamdan ise uzaktakine de geçirir', D.length > 300 && D.some((r) => !r.his && r.away), `${D.length}/400, ${D.filter((r) => !r.his && r.away).length} kez geç kalan ve daha uzaktakine`);
}

// ------------------------------------------------------------------
head('3. MÜDAHALE EDEN ADAM ELDEN ALINMAZ');
{
  /** he runs after the man with the ball, a few metres off, and slides as soon as he can have seen the mark */
  const slide = (i: number) => {
    const { s, c, foe } = scene(i, (p, f, R) => { const a = R.range(-1.9, 1.9), d = R.range(3.2, 5.8); put(p, f.x + Math.cos(a) * d, f.z + Math.sin(a) * d, f.vx, f.vz); }), I = newInput(), b = s.ball, p = c.man, r = { slid: false, taken: false, later: false, won: false };
    for (let n = 0; n < 80; n++) {
      const dx = b.x + b.vx * 0.3 - p.x, dz = b.z + b.vz * 0.3 - p.z, l = hyp(dx, dz) || 1, { state, t } = p, busy = state === 'slide' && t < REACH.slide!; I.mx = dx / l; I.mz = dz / l; I.sprint = true; hold(I, 'slide', n >= 8 && n < 12); if (c.man !== p) break;
      s.step(DT, I); if (p.state === 'slide') r.slid = true; if (s.events.splice(0).some((e) => e.e === 'steal' && e.p === p)) r.won = true; if (s.phase !== 'play' || b.owner?.team === 0) break; if (c.man !== p && b.owner === foe) { if (busy) r.taken = true; else if (r.slid) r.later = true; }
    }
    return r;
  };
  const L = Array.from({ length: 1500 }, (_, i) => slide(i)).filter((r) => r.slid), n = (k: keyof (typeof L)[number]) => L.filter((r) => r[k]).length;
  check('kayarken, ayağı topu alabilecekken adamı değişmez', L.length > 300 && !n('taken'), `${L.length} kayışta ${n('taken')} kez, ${n('won')} kez topu aldı`); check('boşa kayınca bekletmez, yerine yetişeni verir', n('later') > 0, `${n('later')} kez`);

  /** whole matches of somebody who goes to ground from far away and throws his shoulder at every loose ball */
  let steps = 0, dives = 0, game = 0, taken = 0; for (let g = 0; g < 10; g++) {
    const s = new Sim({ half: 60, difficulty: LEVELS[g % 3], seed: 5200 + g, human: true, draw: true, style: STYLES[g % 5] }, [0.8, 0.82]), c = s.me, b = s.ball, I = newInput(), R = new Rng(g + 11); let key: BtnName | '' = '', left = 0; s.setPhase('kickoff');
    for (let n = 0; n < 60 * 300 && s.phase !== 'full'; n++) {
      const p = c.man, own = b.owner === p || s.set?.taker === p, foe = b.owner?.team === 1, gx = s.goalX(0), x = own ? gx - p.x : b.x + b.vx * 0.25 - p.x, z = own ? -p.z * 0.3 : b.z + b.vz * 0.25 - p.z, l = Math.max(1, hyp(x, z)); I.mx = x / l; I.mz = z / l; I.sprint = true;
      if (--left < 0) { key = ''; if (own && R.chance(0.05)) { key = hyp(gx - p.x, p.z) < 23 ? 'shoot' : 'pass'; left = R.int(6, 25); } else if (foe && l < 6 && R.chance(0.1)) { key = 'slide'; left = 4; } else if (!own && !b.owner && l < 8 && R.chance(0.1)) { key = 'tackle'; left = 4; } } for (const k of BTNS) hold(I, k, key === k);
      const { state, t } = p, live = s.phase === 'play'; s.step(DT, I); steps++; if (p.state !== state && REACH[p.state]) dives++; if (live && s.phase === 'play' && c.man !== p && b.owner?.team !== 0 && b.target?.team !== 0) { game++; if (t < (REACH[state] ?? 0)) taken++; }
      s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
  }
  check('10 maçta da müdahalenin ortasında adam değişmez', !taken && dives > 200 && game > 50, `${steps} adım, ${dives} müdahale, oyunun ${game} değişiminden ${taken} tanesi`);
}

// ------------------------------------------------------------------
head('4. OYUNDAN BİR AN SONRA GELEN Q');
{
  /** The game gives him a man by itself, `press` steps later he asks for one. Null when it never comes to that */
  const given = (i: number, press: number) => {
    const { s, c, R } = scene(i, behind), I = newInput(), b = s.ball, old = c.man, go = (on = false) => { hold(I, 'change', on); s.step(DT, I); }; let n = 0; while (c.man === old && n++ < 45 && b.owner?.team === 1) go(); const man = c.man; if (man === old) return null;
    if (press) { for (let k = 1; k < press; k++) go(); go(true); } return c.man === man && b.owner?.team === 1 && s.phase === 'play' ? { s, c, R, old, man, go } : null;
  };
  /** right after that somebody else of ours has the ball, in the middle of his lunge. Steps until he is given that one, or -1 */
  const lunge = (i: number, press: number) => {
    const r = given(i, press); if (!r) return null; const { s, c, man, go } = r, q = s.ps[8]; put(q, s.ball.x + 0.5, s.ball.z); s.setState(q, 'charge', 'poke'); q.t = 0.06; s.gain(q, true); if (s.ball.owner !== q) return null;
    for (let n = 0; n <= EYES + 1; n++) { if (c.man === q) return n; if (c.man !== man || s.ball.owner !== q) return -1; go(); } return -1;
  };
  const N = 600, runs = (press: (i: number) => number) => Array.from({ length: N }, (_, i) => lunge(i, press(i))).filter((n) => n !== null), late = runs((i) => 1 + (i % 9)), none = runs(() => 0);
  check('oyunun az önce verdiği adama basınca, topu hamleyle alan arkadaşı onu elinden almaz', late.length > 50 && late.every((n) => n > 0), `${late.filter((n) => n > 0).length}/${late.length}`); check('top yine de hamle biterken gelir', late.every((n) => n >= 0 && n <= EYES), `en geç ${Math.max(...late)} adım`); check('basmayana hemen verilir', none.length > 50 && none.every((n) => n === 0), `${none.filter((n) => n === 0).length}/${none.length}`);

  /** the first mark after that press: the man the game has taken him from only if he is clearly the best */
  let seen = 0, third = 0, back = 0; for (let i = 0; i < 2500; i++) {
    const r = given(i, 1 + (i % 9)); if (!r) continue; const { s, c, old, man, go } = r; let n = 0; while (!c.next && n++ < BLIND + 2) go(); const q = c.next; if (!q || c.man !== man || old.state !== 'move') continue;
    const W = attack(s, 0), use = (p: Pl) => stops(s, p, W) * SPRINT, rest = Math.min(...s.mates(0).filter((p) => p.idx && p !== man && p !== old && p.state === 'move').map(use)); seen++; if (use(old) < rest && use(old) + COST > rest) { third++; if (q === old) back++; }
  }
  check('ardından gelen işaret, denk bir üçüncü varken bırakılan adama dönmez', third > 5 && !back, `${third} denk anın ${back} tanesinde döndü, ${seen} an`);
}

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
