// node tools/staywith.ts [matches per way of running] - somebody leads his man somewhere: when does the game still give him another one, and is he better off for it? The rule from before against the one from now, with real buttons only.
// 1. moments out of whole matches in which the old rule takes his man away: the same moment is copied and played on with either rule  2. when a change is due it comes as early as before  3. whole matches with one and two people
import { Control } from '../src/game/control.ts';      // before sim.ts and for real, see handoff.ts
import { Rng } from '../src/core/math.ts';
import { look, xg } from '../src/game/chance.ts';
import { F } from '../src/game/field.ts';
import { attack, LATE, stops } from '../src/game/intercept.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, N = Math.max(1, +(process.argv[2] ?? 4) || 4), LEVELS = [0.45, 0.76, 0.95], STRIKES = ['shot', 'volley', 'header', 'bicycle', 'chip'], hyp = Math.hypot, began = performance.now(); let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t), tell = (t: string) => console.log(`    bilgi: ${t}`);
const part = (a: number, n: number) => a / (n || 1), pc = (a: number, n: number) => `%${(part(a, n) * 100).toFixed(0)}`, sum = (v: readonly number[]) => v.reduce((a, x) => a + x, 0), mean = (v: readonly number[]) => part(sum(v), v.length), f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2);
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
const usher = (s: Sim) => { if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); };
const match = (seed: number, seats: readonly Side[] = [0]) => { const s = new Sim({ half: 60, difficulty: LEVELS[seed % 3], seed, human: true, draw: true, style: STYLES[seed % 5], seats }, [0.8, 0.82]); s.setPhase('kickoff'); return s; };
/** the whole match as it is now, on its own from here on */
const copy = <T>(root: T): T => {
  const seen = new Map<object, unknown>(), go = (v: any): any => {
    if (typeof v !== 'object' || v === null) return v; const had = seen.get(v); if (had) return had; if (ArrayBuffer.isView(v)) { const c = (v as Float64Array).slice(); seen.set(v, c); return c; }
    if (v instanceof Map) { const c = new Map(); seen.set(v, c); for (const [k, w] of v) c.set(go(k), go(w)); return c; }
    const c: any = Array.isArray(v) ? [] : Object.create(Object.getPrototypeOf(v)); seen.set(v, c); for (const k of Object.keys(v)) c[k] = go(v[k]); return c;
  }; return go(root);
};

/** what of a person's control is asked or replaced here, private there */
interface Inside { keeps?: () => boolean; relief(p: Pl): Pl | null; turn(): string; auto: boolean; switchCd: number }
/** this person's men are changed as before: that he leads one of them somewhere counts for nothing */
const before = (c: Control) => { (c as unknown as Inside).keeps = () => false; };
/** the old rule would take his man away in the next step */
const took = (c: Control) => { const x = c as unknown as Inside; if (!x.auto || x.switchCd > DT || x.turn() !== 'free') return false; before(c); const q = x.relief(c.man); delete x.keeps; return !!q; };

/** where somebody runs whose side defends */
type Way = 'topa' | 'ileri' | 'geri' | 'hatta';
const WAYS: Record<Way, (s: Sim, p: Pl) => [number, number]> = {
  topa: (s, p) => { const b = s.ball, o = b.owner, gx = -s.dir[p.team] * F.HX, D = hyp(b.x - p.x, b.z - p.z), T = Math.min(1, D / 9), x = b.x + (o ?? b).vx * T, z = b.z + (o ?? b).vz * T, l = hyp(gx - x, z) || 1, off = o ? Math.min(1.4, D * 0.4) : 0; return [x + ((gx - x) / l) * off - p.x, z - (z / l) * off - p.z]; },
  ileri: (s, p) => [s.goalX(p.team) - s.dir[p.team] * 12 - p.x, -p.z * 0.2],
  geri: (s, p) => [-s.goalX(p.team) + s.dir[p.team] * 12 - p.x, -p.z * 0.2],
  hatta: (s, p) => { // between the man on the ball and the team-mate of his who is nearest to him of all those in front
    const o = s.ball.owner; if (!o || o.team === p.team) return WAYS.topa(s, p); let q: Pl | null = null, best = 1e9; for (const m of s.mates(o.team)) { const d = hyp(m.x - o.x, m.z - o.z); if (m !== o && m.idx && d > 7 && (m.x - o.x) * s.dir[p.team] < 0 && d < best) { best = d; q = m; } }
    return q ? [o.x + (q.x - o.x) * 0.55 - p.x, o.z + (q.z - o.z) * 0.55 - p.z] : WAYS.geri(s, p);
  },
};
/** a rival has the ball, or it is nobody's and not meant for one of his */
const defends = (s: Sim, c: Control) => s.phase === 'play' && !s.pk && (s.ball.owner ?? s.ball.target)?.team !== c.team;
/** steps until anybody has seen that he has another man */
const EYE = 15;
/** Somebody at the buttons who plays the whole match. `blind` = so many steps his fingers still do what they did for the man before */
class Hand {
  I = newInput(); way: Way; asks = true; blind = 0; private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 40; private had: Pl | null = null;
  constructor(seed: number, way: Way) { this.R = new Rng(seed); this.way = way; }
  step(s: Sim, c: Control): Input {
    const { I, R } = this, p = c.man, b = s.ball, gx = s.goalX(c.team), own = b.owner === p, set = s.set?.taker === p, press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 12; };
    if (this.had && p !== this.had && !I.change.pressed) this.blind = EYE; this.had = p; if (this.blind-- > 0) { for (const k of BTNS) hold(I, k, k !== 'change' && I[k].down); return I; }
    let [x, z] = own || set ? [gx - Math.sign(gx) * 5 - p.x, -p.z * 0.3] : WAYS[defends(s, c) ? this.way : 'topa'](s, p); I.sprint = true; this.wait--;
    if (s.pk && s.phase !== 'play') { x = 0; z = Math.sin(s.now * 3 + p.id); if (s.pk.taker === p && !this.key && this.wait < 0 && s.phaseT > 0.7) press('shoot', 31); }
    else if (!this.key && this.wait < 0) {
      if (set && s.phase !== 'play') press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(4, 30)); else if (own) { if (hyp(gx - p.x, p.z) < 23) press('shoot', R.int(14, 40)); else if (R.chance(0.04)) press(R.pick(['pass', 'pass', 'through', 'lob']), R.int(4, 30)); }
      else if (this.way === 'topa' && b.owner && b.owner.team !== c.team && hyp(b.x - p.x, b.z - p.z) < 3 && R.chance(0.08)) press('tackle', R.int(3, 40)); else if (this.asks && R.chance(0.003)) press('change', 3);
    }
    const m = Math.max(1, hyp(x, z)); I.mx = x / m; I.mz = z / m; if (--this.left < 0) this.key = ''; for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}
/** how good the rivals' strikes of this step were */
const threat = (s: Sim, team: number) => { let v = 0; for (const e of s.events) if (e.e === 'kick' && e.p.team !== team && s.ball.shot && STRIKES.includes(e.kind)) v += xg(look(s, e.p)); return v; };

// ------------------------------------------------------------------
head(`1. AYNI AN, İKİ KURAL  eski kuralın adamı aldığı anlar, koşu biçimi başına ${N} maç`);
/** won = his side has the ball again, xg and goal = what it has cost until then; more = men the game has given him after that. stray = metres his new man has run while he could not have seen him yet, off = degrees between that way and the one he needs */
interface End { won: boolean; xg: number; goal: boolean; more: number; stray: number; off: number }
const SECS = 4;
/** the moment is played on by the same person, who goes on as he meant to with whichever man he has */
const trial = (s: Sim, hand: Hand, old: boolean): End => {
  const c = s.me, r: End = { won: false, xg: 0, goal: false, more: 0, stray: 0, off: 0 }, p = c.man, { x, z } = p; hand.asks = false; if (old) { const [a, e] = WAYS.topa(s, p), d = Math.abs(Math.atan2(a, e) - Math.atan2(hand.I.mx, hand.I.mz)); r.off = (Math.min(d, Math.PI * 2 - d) * 180) / Math.PI; }
  for (let n = 0; n < SECS * 60 && s.phase === 'play'; n++) {
    const man = c.man, free = defends(s, c); s.step(DT, hand.step(s, c)); if (c.man !== man && free && defends(s, c)) r.more++; if (old && n === EYE - 1) r.stray = hyp(p.x - x, p.z - z); r.xg += threat(s, 0); if (s.events.some((e) => e.e === 'goal' && e.team === 1)) r.goal = true; s.events.length = 0; if (s.ball.owner?.team === 0) { r.won = true; break; }
  }
  return r;
};
/** What he is about in that moment, worked out here from the pitch, the first that fits. Whoever runs after the ball gets to it when he needs no more than 2 s, whoever runs elsewhere as long as the attack is looked at (LATE) */
type Why = 'ikili mücadele' | 'kale önü' | 'pas hattı' | 'Q ile seçilmiş' | 'oyunun az önce verdiği' | 'yetişebilir' | 'uzakta' | 'yakındaki boş top' | 'elenmiş, topun peşinde' | 'başka yere koşu';
interface Moment { way: Way; why: Why; kept: boolean; own: number; his: number; was: End | null; now: End | null; /** seconds until he had another man after all, and from whom */ wait: number; by: '' | 'oyun' | 'Q' | 'top' }
const inLane = (s: Sim, p: Pl) => { const o = s.ball.owner; return !!o && hyp(o.x - p.x, o.z - p.z) < 15 && s.mates(o.team).some((q) => { const dx = q.x - o.x, dz = q.z - o.z, L = hyp(dx, dz), t = ((p.x - o.x) * dx + (p.z - o.z) * dz) / (L * L); return q !== o && q.idx > 0 && dx * s.dir[p.team] < 0 && L > 5 && L < 28 && t > 0.1 && t < 0.95 && Math.abs((p.x - o.x) * dz - (p.z - o.z) * dx) / L < 0.6; }); };
const L: Moment[] = [], rows: Record<string, { secs: number; old: number; now: number }> = {};
for (const way of Object.keys(WAYS) as Way[]) {
  const row = (rows[way] = { secs: 0, old: 0, now: 0 }); for (let g = 0; g < N; g++) for (const old of [true, false]) {
    const s = match(8100 + g), c = s.me, hand = new Hand(g * 7 + 1, way), b = s.ball; if (old) before(c); let open: Moment | null = null, from = 0, chose = -9, gave = -9;
    for (let n = 0; n < 60 * 400 && s.phase !== 'full'; n++) {
      const p = c.man, free = defends(s, c), I = hand.step(s, c), due = !old && !open && free && p.idx > 0 && p.state === 'move' && !I.change.pressed && took(c), A = due ? copy({ s, hand }) : null, q = c.next; if (free && !old) row.secs += DT;
      if (A) before(A.s.me); const W = due ? attack(s, 0) : null, own = W ? stops(s, p, W) : 0, his = W && q ? stops(s, q, W) : 0, far = hyp(b.x - p.x, b.z - p.z), to = (I.mx * (b.x - p.x) + I.mz * (b.z - p.z)) / (far || 1) > 0.75, near = hyp(b.x + s.dir[0] * F.HX, b.z) < 25;
      const why: Why = p.rub.foe && p.rub.press > 0.12 && far < 10 ? 'ikili mücadele' : !to && s.now - gave < 1.9 ? 'oyunun az önce verdiği' : near && own > 2 && his <= LATE ? 'kale önü' : inLane(s, p) ? 'pas hattı' : s.now - chose < 1.9 ? 'Q ile seçilmiş' : own <= (to ? 2 : LATE) ? 'yetişebilir' : to && !b.owner && !b.target && far < 10 ? 'yakındaki boş top' : to ? 'elenmiş, topun peşinde' : far > 27 ? 'uzakta' : 'başka yere koşu';
      s.step(DT, I); const other = c.man !== p, game = other && !I.change.pressed && free && defends(s, c) && c.man === q; if (game) { if (old) row.old++; else row.now++; gave = s.now; } if (other && I.change.pressed) chose = s.now;
      if (A) { A.s.step(DT, A.hand.I); if (A.s.me.man.id !== p.id && defends(A.s, A.s.me) && s.phase === 'play') { const m: Moment = { way, why, kept: !game, own, his, was: null, now: null, wait: 0, by: '' }; L.push(m); if (!other) { const B = copy({ s, hand }); A.s.events.length = B.s.events.length = 0; m.was = trial(A.s, A.hand, true); m.now = trial(B.s, B.hand, false); open = m; from = s.now; } } }
      else if (open && (other || s.phase !== 'play' || !defends(s, c))) { open.wait = s.now - from; open.by = other ? (I.change.pressed ? 'Q' : game ? 'oyun' : 'top') : ''; open = null; }
      s.events.length = 0; usher(s);
    }
  }
  const per = (n: number) => f1(part(n * 60, row.secs)); tell(`${way.padEnd(5)} savunmanın dakikasında oyunun değiştirdiği ${per(row.old)} → ${per(row.now)}  (${row.old} → ${row.now} kez)`);
}
{
  const kinds = [...new Set(L.map((m) => m.why))].sort(); for (const why of kinds) { const M = L.filter((m) => m.why === why), K = M.filter((m) => m.kept); tell(`${why.padEnd(24)} ${String(M.length).padStart(3)} an, onda kalan ${pc(K.length, M.length).padStart(4)}; yetişme ortalama ${f2(mean(M.map((m) => m.own)))} s, verilecek olan ${f2(mean(M.map((m) => m.his)))} s`); }
  const DUE: Why[] = ['kale önü', 'uzakta', 'elenmiş, topun peşinde'], due = L.filter((m) => DUE.includes(m.why)), mine = L.filter((m) => !DUE.includes(m.why)), kept = mine.filter((m) => m.kept).length, gone = due.filter((m) => !m.kept || (m.by && m.wait < 0.5)).length;
  check('mücadeledeki, pas hattındaki, seçilen, yetişebilecek ve bilerek götürülen adam onda kalır', mine.length > 10 * N && kept >= mine.length * 0.9, `${kept}/${mine.length}`); check('kale önünde, uzakta ve elenmişken inat etmez', due.length > 3 * N && gone >= due.length * 0.8, `${gone}/${due.length} yarım saniye içinde değişir, ${due.filter((m) => !m.kept).length} tanesi o anda`);
  const total = Object.values(rows), a = sum(total.map((r) => r.old)), b = sum(total.map((r) => r.now)); check('oyunun kendiliğinden değiştirmesi en az yarıya iner', b < a * 0.5, `${a} → ${b}`);
  const E = L.filter((m) => m.was && m.now), was = E.map((m) => m.was!), now = E.map((m) => m.now!), line = (v: End[]) => `top geri ${pc(v.filter((e) => e.won).length, v.length)}, yenen xG ${mean(v.map((e) => e.xg)).toFixed(3)}, gol ${v.filter((e) => e.goal).length}, ardından ${f2(mean(v.map((e) => e.more)))} değişim`;
  tell(`onda kalan ${E.length} an ${SECS} saniye oynandı`); tell(`önce   ${line(was)}`); tell(`sonra  ${line(now)}`); for (const way of Object.keys(WAYS) as Way[]) { const M = E.filter((m) => m.way === way); tell(`  ${way.padEnd(5)} ${M.length} an: ${line(M.map((m) => m.was!))}  →  ${line(M.map((m) => m.now!))}`); }
  tell(`savrulma, eskiden: yeni adam o görmeden ${f2(mean(was.map((e) => e.stray)))} m koşuyor, ${pc(was.filter((e) => e.off > 60).length, was.length)} kadarında gereken yönden 60 dereceden fazla sapmış`);
  const W = E.filter((m) => m.by === 'oyun'); tell(`geç seçme: ${E.length} anın ${W.length} kadarında oyun sonra yine verdi, ortalama ${f2(mean(W.map((m) => m.wait)))} s sonra; ${E.filter((m) => m.by === 'Q').length} kez Q, ${E.filter((m) => m.by === 'top').length} kez top`);
  const cost = mean(now.map((e) => e.xg)) - mean(was.map((e) => e.xg)); check('adamında kalmak savunmayı bozmaz', cost < 0.012 && part(now.filter((e) => e.won).length, now.length) > part(was.filter((e) => e.won).length, was.length) - 0.06, `an başına xG ${cost < 0 ? '' : '+'}${cost.toFixed(4)}`);
}

// ------------------------------------------------------------------
head('2. GEREKİNCE ESKİSİ KADAR ERKEN  her sahne iki kuralla da oynanır, ok hep basılı');
{
  const put = (p: Pl, x: number, z: number, vx = 0, vz = 0) => { Object.assign(p, { x, z, vx, vz }); p.face = hyp(vx, vz) > 0.5 ? Math.atan2(vx, vz) : Math.PI / 2; };
  /** A rival runs at our goal, which is on the left. Three of ours are near his way, everybody else is far upfield */
  const place = (s: Sim, R: Rng, x: number) => {
    const foe = s.ps[20], a = R.range(-0.4, 0.4), v = R.range(5, 8); s.set = null; for (const p of s.ps) if (p.idx) { s.resetPl(p); put(p, 26 + (p.idx % 5) * 4, (p.idx - 5) * 5.5); } s.gk(0).x = -48; s.gk(1).x = 48;
    put(foe, x, R.range(-12, 12), -Math.cos(a) * v, Math.sin(a) * v); for (const k of [2, 3, 4]) put(s.ps[k], R.range(x - 18, x - 6), R.range(-18, 18)); s.putBall(foe.x - 0.6, foe.z); s.gain(foe); s.ball.vx = foe.vx; s.ball.vz = foe.vz;
  };
  /** He has led his man for two thirds of a second, choosing by hand, then comes the moment: steps until the game has given him another one, 99 = never. Null when it is not his man any more by then */
  const wait = (i: number, old: boolean, arrows: boolean, moment: (s: Sim, c: Control, R: Rng, I: Input) => void) => {
    const s = new Sim({ half: 600, difficulty: LEVELS[i % 3], seed: 300 + i, human: true }, [0.8, 0.82]), R = new Rng(i * 13 + 3), c = s.me, I = newInput(), p = (c.man = s.ps[9]); if (old) before(c); s.dir = [1, -1]; s.phase = 'play'; place(s, R, 20); I.mx = arrows ? 1 : 0; I.sprint = arrows; c.auto = false;
    for (let n = 0; n < 40; n++) s.step(DT, I); if (c.man !== p || s.phase !== 'play') return null; c.auto = true; moment(s, c, R, I); const man = c.man; for (let n = 0; n < 90; n++) { s.step(DT, I); if (s.phase !== 'play') return null; if (c.man !== man) return s.ball.owner === c.man ? null : n; } return 99;
  };
  const SCENES: [name: string, arrows: boolean, moment: (s: Sim, c: Control, R: Rng, I: Input) => void, share: number][] = [
    ['yere düşen adam', true, (s, c, R) => { place(s, R, 5); put(c.man, 12, 5); s.setState(c.man, 'down', 'fall'); c.man.lock = 9; }, 1],
    ['topu gitmiş kaleci', true, (s, c, R) => { place(s, R, 10); c.man = s.gk(0); }, 1],
    ['ok basmayan, geride kalmış', false, (s, c, R) => { place(s, R, 0); put(c.man, R.range(8, 18), R.range(-10, 10)); }, 1],
    ['uzakta kalıp elenen', true, (s, c, R) => { place(s, R, -10); put(c.man, R.range(22, 32), R.range(-10, 10), 6); }, 1],
    ['kale önü, adam başka yerde', true, (s, c, R) => { place(s, R, -28); put(c.man, R.range(-16, -8), R.range(-10, 10), 6); }, 1],
    ['topu kaptırdığı an, ok hücumdan kalma', true, (s, c, R, I) => { put(c.man, 0, 0, 6); s.putBall(0.6, 0); s.gain(c.man); for (let n = 0; n < 10; n++) s.step(DT, I); const p = c.man; place(s, R, -4); put(p, R.range(6, 14), R.range(-6, 6), 6); }, 0.9],
  ];
  for (const [name, arrows, moment, share] of SCENES) {
    const M = Array.from({ length: 120 }, (_, i) => [wait(i, true, arrows, moment), wait(i, false, arrows, moment)]).filter((m): m is [number, number] => m[0] !== null && m[1] !== null && m[0] < 99), same = M.filter(([a, b]) => b <= a).length, late = M.filter(([a, b]) => b > a);
    check(`${name}: oyun eskisi kadar erken verir`, M.length > 20 && same >= M.length * share, `${same}/${M.length}, eskiden ortalama ${f2(mean(M.map((m) => m[0])) * DT)} s${late.length ? `, kalanında ${f2(mean(late.map(([a, b]) => b - a)) * DT)} s geç` : ''}`);
  }
  /** two people on one side: the other one has the ball and a rival at his back, this one runs away from it, out of the picture. Steps until he plays somebody who can help, and how far that one is from the ball */
  const alone = (i: number, old: boolean) => {
    const s = new Sim({ half: 600, difficulty: LEVELS[i % 3], seed: 700 + i, human: true, seats: [0, 0] }, [0.8, 0.82]), R = new Rng(i + 5), [a, c] = s.people.all, I = [newInput(), newInput()]; if (old) s.people.all.forEach(before); s.dir = [1, -1]; s.phase = 'play'; place(s, R, 40); a.man = s.ps[9]; c.man = s.ps[7]; put(a.man, -20, 0); put(c.man, R.range(4, 7), 22, 5); put(s.ps[21], -21.2, 0.8); put(s.ps[6], -12, R.range(-9, 9)); s.putBall(-19.4, 0); s.gain(a.man); I[1].mx = 1; I[1].sprint = true; const man = c.man;
    for (let n = 0; n < 60; n++) { s.step(DT, I); if (c.man !== man) return { n, far: hyp(c.man.x - s.ball.x, c.man.z - s.ball.z) }; if (s.ball.owner !== a.man) return null; } return { n: 99, far: 99 };
  };
  const T = Array.from({ length: 60 }, (_, i) => [alone(i, true), alone(i, false)]).filter((t) => t[0] && t[1]); check('eşi topla sıkışınca uzaktaki kişi hemen yardıma yakın adama geçer', T.length > 30 && T.every(([a, b]) => b!.n <= a!.n && b!.n < 60 && b!.far < 27), `${T.length} sahne, en geç ${Math.max(...T.map((t) => t[1]!.n))} adım, topa ortalama ${f1(mean(T.map((t) => t[1]!.far)))} m`);
}

// ------------------------------------------------------------------
head('3. BAŞTAN SONA MAÇLAR  kişi iki üç saniyede bir başka şey ister');
{
  const TURNS: Way[] = ['topa', 'topa', 'topa', 'geri', 'hatta', 'ileri'], run = (seed: number, seats: readonly Side[], old: boolean) => {
    const s = match(seed, seats), C = s.people.all, b = s.ball, H = C.map((_, i) => new Hand(seed * 5 + i, 'topa')), R = new Rng(seed), t = { secs: 0, game: 0, asked: 0, passes: 0, lost: 0, twins: 0, against: 0, own: 0, goals: 0, sign: 0 }; if (old) C.forEach(before);
    for (let n = 0; n < 60 * 400 && s.phase !== 'full'; n++) {
      if (n % 150 === 0) H.forEach((h) => { h.way = R.pick(TURNS); }); const I = C.map((c, i) => H[i].step(s, c)), men = C.map((c) => c.man), marks = C.map((c) => c.next), free = C.map((c) => defends(s, c)); s.step(DT, I);
      C.forEach((c, i) => { if (!free[i]) return; t.secs += DT; if (I[i].change.pressed) t.asked++; else if (c.man !== men[i] && c.man === marks[i] && defends(s, c)) t.game++; }); if (C.length > 1 && C[0].man === C[1].man) t.twins++;
      for (const e of s.events) if (e.e === 'kick' && b.target && b.target.team === e.p.team && s.manned(e.p.team)) { t.passes++; if (!s.who(b.target)) t.lost++; } const o = b.owner; if (s.phase === 'play' && !s.pk && o?.idx && o.state === 'move' && s.manned(o.team) && !s.who(o)) t.lost++;
      t.against += threat(s, 0); t.own += threat(s, 1); t.goals += s.events.filter((e) => e.e === 'goal' && e.team === 1).length; s.events.length = 0; usher(s);
    }
    t.sign = sum(s.ps.map((p) => p.x * 3 + p.z)); return t;
  };
  for (const [name, seats] of [['tek kişi', [0]], ['karşılıklı', [0, 1]], ['aynı takım', [0, 0]]] as const) {
    const [a, b] = [true, false].map((old) => Array.from({ length: N + 2 }, (_, g) => run(9200 + g, seats, old))), all = (v: typeof a, k: keyof (typeof a)[number]) => sum(v.map((t) => t[k])), per = (v: typeof a, k: 'game' | 'asked') => f1(part(all(v, k) * 60, all(v, 'secs')));
    check(`${name}: oyun belirgin seyrek değiştirir ama yine yardım eder`, all(b, 'game') < all(a, 'game') * 0.75 && all(b, 'game') > N, `savunmanın dakikasında ${per(a, 'game')} → ${per(b, 'game')}, Q ${per(a, 'asked')} → ${per(b, 'asked')}`);
    check(`${name}: pas verilen ve topu kazanan adam hemen onun, iki kişi aynı adamda değil`, all(b, 'passes') > 20 * N && all(b, 'lost') === 0 && all(b, 'twins') === 0, `${all(b, 'passes')} pas`); tell(`yenen xG ${f2(all(a, 'against'))} → ${f2(all(b, 'against'))}, bulunan ${f2(all(a, 'own'))} → ${f2(all(b, 'own'))}, yenen gol ${all(a, 'goals')} → ${all(b, 'goals')}`);
    if (name === 'tek kişi') check('aynı tohum aynı maçı verir', run(9200, seats, false).sign === b[0].sign);
  }
}

console.log(`\n${((performance.now() - began) / 1000).toFixed(0)} s`); console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
