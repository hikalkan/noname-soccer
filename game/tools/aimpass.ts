// node tools/aimpass.ts - does the pass go to the man the person means?
// 1. scenes anybody would agree on, played through the arrows and the buttons alone: keyboard and stick, both ways up and both ways along the pitch, everybody
//    a step off his place, the button a moment shorter or longer, the stick never quite still. Whom does the ball leave for? Man 0 is the one who is meant
// 2. the ring: whom it shows when the button is let go gets the ball, and it does not wander there and back
// 3. eight directions with eight men and rivals all over the place
// 4. moments out of whole matches of the computer: every man there is, asked for with the key that points at him and the press that suits his distance
// "önce" = the same thing with the choice as it was before, kept in here only: the game has no such switch. Every limit is checked; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { Control, type Want } from '../src/game/control.ts';
import { course, distance, lead, receiver, weight, type Mode } from '../src/game/passing.ts';
import { Sim } from '../src/game/sim.ts';
import { ahead, BODY, HEEL } from '../src/game/strike.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
let bad = 0;
const head = (t: string) => console.log('\n' + t), check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}${info === '' ? '' : `  (${info})`}`); };
const pc = (a: number, b: number) => (100 * a) / (b || 1), p0 = (a: number, b: number) => `%${pc(a, b).toFixed(0)}`.padStart(5);
/** a key that is up is 0, not nearly 0 */ const key = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x);
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };

// ------------------------------------------------------------------ the choice as it was before
/** passing.ts of 5018313, word for word apart from the names of the constants */
function old(S: Sim, p: Pl, mx: number, mz: number, mode: Mode, charge: number, was: Pl | null = null, keep = 0.2): Pl | null {
  const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const late = (q: Pl) => { const a = Math.abs(wrap(Math.atan2(q.x - p.x, q.z - p.z) - p.face)); return a > Math.PI - HEEL.CONE && hyp(q.x - p.x, q.z - p.z) < HEEL.FAR ? 0 : Math.max(0, a - 1.5) / BODY.SPIN; };
  const off = (D: number, want: number, k: number) => { const e = Math.log(D / want) / 0.75, held = smooth(0, 0.3, k), c = lerp(0.9, 1.2, held) * e * e; return e > 0 ? Math.min(3, c) : Math.min(1.25, c * lerp(0.3, 1, held)); };
  const set = S.set?.taker === p ? S.set : null, from = set ? S.ball : p, aimed = hyp(mx, mz) > 0.2, way = aimed ? Math.atan2(mx, mz) : ahead(S, p), d = S.dir[p.team], foe = 1 - p.team;
  const k = weight(charge), want = distance(mode, k), front = mode === 'through' ? lead(k) * 0.7 : 0, onside = set?.kind === 'throwin' || set?.kind === 'goalkick' || set?.kind === 'corner', near: { q: Pl; c: number }[] = []; let beside: Pl | null = null, least = 1e9;
  for (const q of S.mates(p.team)) {
    const D = hyp(q.x - from.x, q.z - from.z); if (q === p || q.state === 'down' || D < 1.8 || D > 52) continue; const a = Math.abs(wrap(Math.atan2(q.x + q.vx * 0.3 + d * front - from.x, q.z + q.vz * 0.3 - from.z) - way)); if (!q.idx && (!aimed || a > 0.5 || D > 42 || mode === 'through')) continue;
    let c = 4.5 * Math.max(0, a - 0.2) ** 2 * (aimed ? 1 : 0.5) + off(D, want, k) - (q === was ? keep - (k > 0 && D < want ? 0.15 : 0) : 0); if (mode === 'through') c += (q.role === 'DF' ? 0.4 : 0) - clamp((q.x - p.x) * d, -10, 14) * 0.02; else c -= Math.min(S.space(q.x, q.z, foe), 6) * 0.075; if (!onside && S.rules.beyond(q)) c += 6;
    const deep = (q.x - p.x) * d < -4 && q.x * d < -15; if (a <= (aimed ? 1.2 : deep ? 1.6 : 2)) near.push({ q, c }); else if (!deep && a < 2.3 && c < least) { least = c; beside = q; }
  }
  near.sort((x, y) => x.c - y.c); let best: Pl | null = null, bs = 1e9;
  for (const { q, c } of near.slice(0, 4)) { if (c > bs) break; const m = mode === 'lob' ? 1 : course(S, p, q, mode, charge).m - (set ? 0 : late(q)), s = c + clamp(0.25 - m, 0, 1.1) * (aimed ? 1.5 : 3); if (s < bs) { bs = s; best = q; } }
  return best ?? (mode === 'lob' ? null : beside);
}
/** runs it with that choice behind ring and boot */
function before<T>(run: () => T): T {
  const C = Control.prototype as unknown as { S: Sim; forWhom(p: Pl, k: Want, charge: number, mx: number, mz: number, keep?: number): Pl | null; lofted(p: Pl, set: boolean): string }, now = C.forWhom;
  C.forWhom = function (this: typeof C & Control, p, k, charge, mx, mz, keep) { const S = this.S; return k === 'shoot' || S.set || p.state === 'hold' || (k === 'lob' && this.lofted(p, false) !== 'lob') ? now.call(this, p, k, charge, mx, mz, keep) : old(S, p, mx, mz, k, charge, this.aimAt, keep); };
  try { return run(); } finally { C.forWhom = now; }
}

// ------------------------------------------------------------------ 1. scenes
/** x = towards the goal, z = across, metres from the man on the ball; vx, vz = as he runs, m/s. Where he is when the button goes down */
type Man = readonly [x: number, z: number, vx?: number, vz?: number];
/** degrees off the way to the goal, null = no arrow; `i` = steps since the button went down, `n` = steps it is held */
type Arrow = number | null | ((i: number, n: number) => number | null);
interface Scene { name: string; k: 'pass' | 'through' | 'lob'; ticks: number; arrow: Arrow; men: Man[]; foes?: Man[]; /** where the ball is */ at?: readonly [number, number]; /** the way he looks */ face?: number; /** only on this device */ on?: 'kb' | 'pad'; /** the one who is meant is the one who had the ring when the button had just gone down */ ring?: true }
const S = 'pass', W = 'through', A = 'lob';
const SCENES: { title: string; list: Scene[] }[] = [
  { title: 'AYNI DOĞRULTUDA BİRKAÇ KİŞİ', list: [
    { name: 'kısa S: yakındaki', k: S, ticks: 5, arrow: 0, men: [[10, 0], [24, 1]] },
    { name: 'orta S: ortadaki', k: S, ticks: 17, arrow: 0, men: [[17, 0], [33, 1], [7, -1.5]] },
    { name: 'uzun S: uzaktaki', k: S, ticks: 31, arrow: 0, men: [[26, 1], [10, -0.5]] },
    { name: 'uzun S: uzaktaki, araya rakip girmiş', k: S, ticks: 31, arrow: 0, men: [[27, 1], [10, -0.5]], foes: [[19, 0.6]] },
    { name: 'uzun S: uzaktaki, sırtında rakip', k: S, ticks: 31, arrow: 0, men: [[27, 1], [10, -0.5]], foes: [[25.6, 1.4], [28, 2]] },
    { name: 'kısa W: yakındaki', k: W, ticks: 5, arrow: 0, men: [[10, 0], [25, 1]] },
    { name: 'uzun W: uzaktaki', k: W, ticks: 31, arrow: 0, men: [[25, 1, 3], [9, -0.5]] },
    { name: 'kısa A: yakındaki', k: A, ticks: 5, arrow: 0, men: [[14, 0], [32, 1]] },
    { name: 'uzun A: uzaktaki', k: A, ticks: 41, arrow: 0, men: [[33, 1], [14, 0]] },
  ] },
  { title: 'OK BİRİNİ GÖSTERİRKEN BAŞKASI DAHA BOŞ YA DA DAHA UZAK', list: [
    { name: 'kısa S: oktaki marke, çaprazdaki boş', k: S, ticks: 5, arrow: 0, men: [[12, 0], [11, 7.5]], foes: [[12.8, 1.3], [11, -1.2]] },
    { name: 'orta S: oktakinin yolu kapalı, çaprazdaki boş', k: S, ticks: 15, arrow: 0, men: [[16, 0], [13, 9.5]], foes: [[8.5, 0.3]] },
    { name: 'orta W: oktakinin yolu kapalı, çaprazdaki boş', k: W, ticks: 15, arrow: 0, men: [[16, 0, 4], [13, 9.5]], foes: [[9.5, 0.3], [21, 1]] },
    { name: 'orta S çapraz ok: yolu kapalı, düz yanda boş', k: S, ticks: 13, arrow: 45, men: [[10, 10], [14.5, 1.5]], foes: [[5.8, 6.2]] },
    { name: 'uzun S: oktaki yakın, çaprazdaki çok uzak', k: S, ticks: 31, arrow: 0, men: [[12, 0], [27, 18]] },
    { name: 'uzun W: oktaki yakın, çaprazdaki çok uzak', k: W, ticks: 31, arrow: 0, men: [[12, 0], [27, 18]] },
    { name: 'uzun A: oktaki yakın, çaprazdaki çok uzak', k: A, ticks: 41, arrow: 0, men: [[14, 0], [28, 19]] },
    { name: 'orta S: savunmacının arkasındaki değil, yanındaki boş', k: S, ticks: 15, arrow: 0, men: [[15, 3.2], [15.5, -0.8]], foes: [[13.6, -0.8], [9, -1.6]] },
  ] },
  { title: 'KALEYE PARALEL', list: [
    { name: 'kısa S: ortadaki boş adam, uzak direkteki değil', k: S, ticks: 5, arrow: 90, at: [34, -17], men: [[-1, 12], [-2, 33]], foes: [[2, 6.5], [1.5, 14]] },
    { name: 'orta S: ortadaki boş adam, uzak direkteki değil', k: S, ticks: 14, arrow: 90, at: [34, -17], men: [[-1, 13], [-2, 34]], foes: [[1.5, 7], [1, 14.5]] },
    { name: 'orta S: ortadakinin önünden rakip geçiyor', k: S, ticks: 14, arrow: 90, at: [32, -17], men: [[0, 13], [1, 34], [9, 12]], foes: [[1.5, 7.5, -4]] },
    { name: 'orta W: ayakta bekleyen, arkadan gelen değil', k: W, ticks: 14, arrow: 90, at: [28, -15], men: [[0, 13], [-10, 14], [3, 32]] },
    { name: 'uzun W: ayakta bekleyen, arkadan gelen değil', k: W, ticks: 31, arrow: 90, at: [28, -15], men: [[0, 20], [-14, 21]] },
    { name: 'geri çıkarma: penaltı noktasındaki', k: S, ticks: 7, arrow: 135, face: 45, at: [44, -13], men: [[-9, 10], [-3, 27], [-24, 12]], foes: [[-3, 8], [-1, 14]] },
  ] },
  { title: 'KOŞANLAR VE VERKAÇ', list: [
    { name: 'S: halkadaki koşup hat değiştirir', k: S, ticks: 24, arrow: 0, ring: true, men: [[14, 0, 0, 6.5], [15, -4.5]] },
    { name: 'S: ikisi yer değiştirir', k: S, ticks: 22, arrow: 0, ring: true, men: [[14, -1, 0, -6], [14.5, 6.5, 0, -6]] },
    { name: 'W: halkadaki koşup hat değiştirir', k: W, ticks: 22, arrow: 0, ring: true, men: [[13, 0, 4, 5.5], [15, -4.5, 3]] },
    { name: 'S: basarken yola rakip girer', k: S, ticks: 22, arrow: 0, ring: true, men: [[14, 0], [12.5, 6]], foes: [[7.5, -3.6, 0, 9]] },
    { name: 'verkaç, kısa W: yanından geçen', k: W, ticks: 6, arrow: -45, face: 180, men: [[-2, -5, 7.5], [21, -20]] },
    { name: 'verkaç, kısa S: yanından geçen', k: S, ticks: 5, arrow: -45, face: -120, men: [[3.5, -6, 7], [21, -19]], foes: [[8, -4]] },
    { name: 'verkaç, uzun W: arkaya koşan', k: W, ticks: 20, arrow: 0, men: [[9, -4, 6.5], [8, 6], [-6, 3]], foes: [[14, 2], [13, -9]] },
  ] },
  { title: 'TUŞLAR VE ÇUBUK', list: [
    { name: 'çapraz okun biri tuştan 2 adım önce kalkar', k: S, ticks: 13, arrow: (i, n) => (i < n - 2 ? -45 : 0), on: 'kb', men: [[10, -10], [14, 0]] },
    { name: 'çapraz okun biri tuştan 4 adım önce kalkar', k: W, ticks: 13, arrow: (i, n) => (i < n - 4 ? -45 : -90), on: 'kb', men: [[10, -10], [0, -14]] },
    { name: 'ok tuştan önce kalkar', k: S, ticks: 9, arrow: (i, n) => (i < n - 4 ? 90 : null), face: 0, men: [[0, 12], [13, 0]] },
    { name: 'ok tuştan sonra gelir', k: S, ticks: 14, arrow: (i) => (i < 5 ? null : 90), face: 0, men: [[0, 12], [13, 4]] },
    { name: 'basarken yön değişir: yeni yöndeki', k: S, ticks: 24, arrow: (i, n) => (i < n / 2 ? 0 : -45), men: [[11, -11], [15, 0]] },
    { name: 'basarken çubuk yandakine kayar', k: S, ticks: 24, arrow: (i, n) => (i < n / 2 ? 0 : 28), on: 'pad', men: [[14, 7.4], [15, 0]] },
    { name: 'çubuk: 26° aralıkla iki kişi, üstteki', k: S, ticks: 12, arrow: -26, on: 'pad', men: [[13, -6.3], [14, 0]] },
    { name: 'çubuk: 26° aralıkla iki kişi, üstteki marke', k: S, ticks: 12, arrow: -26, on: 'pad', men: [[13, -6.3], [14, 0]], foes: [[13.6, -7.6]] },
    { name: 'oksuz: baktığı yerdeki', k: S, ticks: 5, arrow: null, men: [[12, 0], [9, 9]] },
  ] },
];
const FOLK = [6, 8, 10, 9], FOES = [6, 7, 3], WARM = 8;
interface Played { to: number; /** in the ring when the button had just gone down, and on the last step before it was let go */ first: number; last: number; /** a man got the ring back who had lost it while the arrow stayed the same */ back: boolean; got: boolean }
/** one scene; `m` = which way up and along, `pad` = a stick instead of the keys */
function play(c: Scene, seed: number, m: readonly [number, number], pad: boolean): Played {
  const R = new Rng(seed), s = new Sim({ half: 6000, difficulty: 0.76, seed: 11, human: true }, [0.8, 0.8]), [sx, sz] = m, I = newInput(), n = c.ticks + (c.ticks > 6 ? R.int(-1, 1) : R.int(-2, 1)); s.dir = [sx, -sx]; s.set = null; s.setPhase('play'); s.sinceKick = 1;
  for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx; q.x = (q.team ? 49 : -49) * sx; q.z = 0; q.think = 1e9; }
  const [x0, z0] = c.at ?? [-8, 0], angle = (deg: number) => Math.atan2(Math.cos(deg / DEG) * sx, Math.sin(deg / DEG) * sz), first = typeof c.arrow === 'function' ? c.arrow(0, n) : c.arrow;
  const put = (t: number, idx: number, x: number, z: number) => Object.assign(s.ps[t * 11 + idx], { off: false, x: x * sx, z: z * sz, vx: 0, vz: 0, state: 'move', cool: 0 }), p = put(0, 7, x0, z0); p.face = angle(c.face ?? first ?? 0);
  /** they go their way whatever happens, until the ball has been struck */
  const cast = [...c.men.map((q, i) => [q, put(0, FOLK[i], 0, 0)] as const), ...(c.foes ?? []).map((q, i) => [q, put(1, FOES[i], 0, 0)] as const)].map(([[x, z, vx = 0, vz = 0], q]) => ({ q, x: x0 + x + R.range(-0.5, 0.5), z: z0 + z + R.range(-0.5, 0.5), vx: vx + (vx ? R.range(-0.5, 0.5) : 0), vz: vz + (vz ? R.range(-0.5, 0.5) : 0) }));
  const go = (i: number) => { for (const { q, x, z, vx, vz } of cast) { const t = i * DT, v = hyp(vx, vz); Object.assign(q, { x: (x + vx * t) * sx, z: (z + vz * t) * sz, vx: vx * sx, vz: vz * sz, wx: v ? (vx * sx) / v : 0, wz: v ? (vz * sz) / v : 0, state: 'move' }); if (v) q.face = Math.atan2(vx * sx, vz * sz); } };
  /** two of either side at their own corner flags: nobody is offside */
  const guard = () => { for (const t of [0, 1]) for (const i of [1, 4]) put(t, i, t ? 48.5 : -48.5, i === 1 ? -31 : 31).cool = 9; };
  s.ball.owner = null; s.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); s.ball.lastTeam = 0; s.gain(p); s.now += 1; s.ctrl = p; const who = (q: Pl | null) => (q ? c.men.findIndex((_, i) => s.ps[FOLK[i]] === q) : -1), out: Played = { to: -2, first: -1, last: -1, back: false, got: false };
  const lean = pad ? R.range(-6, 6) : 0, push = pad ? R.range(0.6, 1) : 1; let struck = false, prev = -1, lost = -1, was: number | null = null; const emit = s.emit.bind(s); s.emit = (e) => { if (e.e === 'kick' && e.p === p && !struck) { struck = true; out.to = who(p.kick?.target ?? null); } emit(e); };
  for (let i = -WARM; i < n + 200; i++) {
    const deg = struck ? null : typeof c.arrow === 'function' ? c.arrow(clamp(i, 0, n), n) : c.arrow, a = deg === null ? 0 : angle(deg + lean + (pad ? R.range(-2.5, 2.5) : 0)); I.mx = deg === null ? 0 : key(Math.sin(a) * push); I.mz = deg === null ? 0 : key(Math.cos(a) * push);
    if (!struck) go(i); hold(I, c.k, i >= 0 && i < n); s.step(DT, I); guard(); for (const k of BTNS) I[k].pressed = I[k].released = false; s.events.length = 0;
    if (i >= 0 && i < n) { const r = who(s.aimAt); if (i === Math.min(2, n - 1)) out.first = r; if (deg !== was) lost = -1; else if (i && r !== prev) { if (r === lost) out.back = true; lost = prev; } out.last = prev = r; was = deg; }
    if (struck && s.ball.owner) { out.got = who(s.ball.owner) === out.to; break; }
  }
  return out;
}
const WAYS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const, TRIES = 12;
interface Sum { n: number; hit: number; got: number; stays: number; back: number; mirror: number }
const run = (c: Scene, i: number): Sum => {
  const o: Sum = { n: 0, hit: 0, got: 0, stays: 0, back: 0, mirror: 0 };
  for (const pad of [false, true]) if (!c.on || (c.on === 'pad') === pad) for (let t = 0; t < TRIES; t++) { const all = WAYS.map((m) => play(c, 1000 * i + t, m, pad)); for (const r of all) { o.n++; if (r.to === (c.ring ? r.first : 0) && r.to >= 0) o.hit++; if (r.got) o.got++; if (r.to === r.last) o.stays++; if (r.back) o.back++; if (r.to === all[0].to) o.mirror++; } }
  return o;
};
const total = { was: 0, now: 0, n: 0, stays: 0, back: 0, wasBack: 0, mirror: 0, got: 0, wasGot: 0 }, weak: string[] = [], worse: string[] = [], lost: string[] = []; let id = 0;
console.log('1. SAHNELER  (kastedilen adama giden pas; klavye ve çubuk, dört ayna yönü, ufak oynamalarla)');
for (const { title, list } of SCENES) {
  console.log(`  ${title.padEnd(62)} önce sonra   alan`);
  for (const c of list) {
    id++; const w = before(() => run(c, id)), r = run(c, id); console.log(`    ${`${c.name}`.padEnd(58)} ${p0(w.hit, w.n)} ${p0(r.hit, r.n)}  ${p0(r.got, r.n)}`);
    total.n += r.n; total.was += w.hit; total.now += r.hit; total.stays += r.stays; total.back += r.back; total.wasBack += w.back; total.mirror += r.mirror; total.got += r.got; total.wasGot += w.got; if (!c.foes && (r.got < w.got || r.got < r.n * 0.95)) lost.push(c.name); if (pc(r.hit, r.n) < 90) weak.push(`${c.name} ${p0(r.hit, r.n).trim()}`); if (pc(r.hit, r.n) < pc(w.hit, w.n) - 3) worse.push(c.name);
  }
}
check('her sahnede en az %90 kastedilen adam', !weak.length, weak.join('; ')); check('hiçbir sahne öncekinden kötü değil', !worse.length, worse.join('; ')); check('toplam', total.now >= total.n * 0.97 && total.now > total.was, `önce ${p0(total.was, total.n).trim()}, sonra ${p0(total.now, total.n).trim()}, ${total.n} pas`);

head('2. HALKA');
check('tuş bırakılınca top halkadaki adama', total.stays === total.n, `${total.stays}/${total.n}`); check('aynı okla halka gidip geri gelmez', total.back <= total.n * 0.01, `önce ${total.wasBack}, sonra ${total.back} kez`); check('dört ayna yönünde aynı adam', total.mirror >= total.n * 0.98, `${total.mirror}/${total.n}`); /* with a rival in the way the pass that was asked for is a risk, that is his own business: what it costs over whole matches is up to touch.ts and passspeed.ts */ check('rakip yoksa hedef topu alır, öncekinden az değil', !lost.length, `${lost.join('; ')}${lost.length ? '; ' : ''}rakipli sahnelerle birlikte önce ${p0(total.wasGot, total.n).trim()}, sonra ${p0(total.got, total.n).trim()}`);

// ------------------------------------------------------------------ 3. eight ways
head('3. SEKİZ YÖN  (her yönde biri, 9-19 m; araya ve yanlarına dağılmış altı rakip)');
{
  /** every man stands up to 14 degrees off his key; nothing else tells who is meant */
  const eight = () => {
    let n = 0, hit = 0; for (let t = 0; t < 60; t++) for (const k of ['pass', 'through', 'lob'] as const) {
      const R = new Rng(500 + t), s = new Sim({ half: 6000, difficulty: 0.76, seed: 5, human: true }, [0.8, 0.8]); s.dir = t % 2 ? [-1, 1] : [1, -1]; s.set = null; s.setPhase('play'); for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx; }
      const p = s.ps[7]; Object.assign(p, { off: false, x: 0, z: 0, vx: 0, vz: 0, face: R.range(-3, 3), state: 'move' }); const men = Array.from({ length: 8 }, (_, i) => { const a = (i * 45 + R.range(-14, 14)) / DEG, D = R.range(9, 19); return Object.assign(s.ps[i + (i < 6 ? 1 : 2)], { off: false, x: Math.cos(a) * D, z: Math.sin(a) * D, vx: 0, vz: 0, state: 'move' }); });
      for (let i = 0; i < 6; i++) { const a = R.range(0, 6.28), D = R.range(4, 17); Object.assign(s.ps[13 + i], { off: false, x: Math.cos(a) * D, z: Math.sin(a) * D, vx: 0, vz: 0, state: 'move' }); } for (const i of [1, 2]) Object.assign(s.ps[10 + i * 5 + (i === 1 ? 4 : 1)], { off: false, x: 48 * s.dir[0], z: 0 });
      s.putBall(p.x, p.z); s.gain(p); for (let w = 0; w < 8; w++) for (const D of [0.12, 0.45]) { n++; const x = key(Math.cos((w * 45) / DEG)), z = key(Math.sin((w * 45) / DEG)); if (choice(s, p, x, z, k, D) === men[w]) hit++; }
    } return { n, hit };
  };
  let choice = old; const w = eight(); choice = receiver; const r = eight(); check('ok kimi gösterirse o', r.hit >= r.n * 0.95 && r.hit > w.hit, `önce ${p0(w.hit, w.n).trim()}, sonra ${p0(r.hit, r.n).trim()}, ${r.n} karar`);
}

// ------------------------------------------------------------------ 4. out of matches
head('4. MAÇTAN ANLAR  (bilgisayar oynar; topu taşıyanın her arkadaşı, onu gösteren ok ve mesafesine uygun basışla istenir)');
{
  interface Row { n: number; was: number; now: number; wasFar: number; far: number; wasOff: number; off: number } const row = (): Row => ({ n: 0, was: 0, now: 0, wasFar: 0, far: 0, wasOff: 0, off: 0 }), rows: Record<string, Row> = {}, NAME = { pass: 'S', through: 'W', lob: 'A' }, reach = { pass: [10, 31], through: [10, 29], lob: [14, 40] }; const free = { pass: 0, through: 0, lob: 0 }, same = { pass: 0, through: 0, lob: 0 };
  for (let g = 0; g < 10; g++) {
    const s = new Sim({ half: 70, difficulty: [0.45, 0.76, 0.95][g % 3], seed: 70 + g, human: false, style: STYLES[g % 5] }, [0.8, 0.8]), I = newInput(); s.setPhase('kickoff');
    for (let i = 0; i < 60 * 300 && s.phase !== 'full' && !s.so; i++) {
      s.step(DT, I); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); const p = s.ball.owner; if (i % 40 || s.phase !== 'play' || !p?.idx || p.state !== 'move') continue;
      const men = s.mates(p.team).filter((q) => q !== p && q.idx && q.state === 'move' && !s.rules.beyond(q)).map((q) => ({ q, D: hyp(q.x - p.x, q.z - p.z), a: Math.atan2(q.z - p.z, q.x - p.x) }));
      for (const c of [0.1, 0.5, 1]) for (const k of ['pass', 'through', 'lob'] as const) { free[k]++; if (receiver(s, p, 0, 0, k, c) === old(s, p, 0, 0, k, c)) same[k]++; }      // without an arrow nothing new is read into it
      for (const { q, D, a } of men) for (const pad of [false, true]) for (const k of ['pass', 'through', 'lob'] as const) {
        const [lo, hi] = reach[k]; if (D < 5 || D > hi + 5) continue; const way = pad ? a : (Math.round(a / (Math.PI / 4)) * Math.PI) / 4, off = Math.abs(wrap(a - way)); if (off > 0.35) continue;
        // clear to everybody: nobody else that way at about the same distance
        if (men.some((o) => o.q !== q && Math.abs(wrap(o.a - way)) < 0.45 && Math.abs(Math.log(o.D / D)) < 0.5)) continue; const u = clamp(Math.log(D / lo) / Math.log(hi / lo), 0, 1), charge = u < 0.05 ? 0.12 : 0.2 + 0.8 * u, x = key(Math.cos(way)), z = key(Math.sin(way));
        const o = (rows[`${NAME[k]} ${pad ? 'çubuk' : 'klavye'}`] ??= row()), W = old(s, p, x, z, k, charge), N = receiver(s, p, x, z, k, charge), far = (r: Pl | null) => !!r && r !== q && hyp(r.x - p.x, r.z - p.z) > D * 1.5, wide = (r: Pl | null) => !!r && r !== q && Math.abs(wrap(Math.atan2(r.z - p.z, r.x - p.x) - way)) > 0.5; o.n++; if (W === q) o.was++; if (N === q) o.now++; if (far(W)) o.wasFar++; if (far(N)) o.far++; if (wide(W)) o.wasOff++; if (wide(N)) o.off++;
      }
    }
  }
  console.log('                 an   o adam: önce sonra   çok daha uzaktaki: önce sonra   oktan 30° fazla sapan: önce sonra'); const sum = row();
  for (const [name, o] of Object.entries(rows)) { console.log(`  ${name.padEnd(10)} ${String(o.n).padStart(6)} ${p0(o.was, o.n).padStart(15)} ${p0(o.now, o.n)} ${p0(o.wasFar, o.n).padStart(24)} ${p0(o.far, o.n)} ${p0(o.wasOff, o.n).padStart(29)} ${p0(o.off, o.n)}`); for (const k of Object.keys(sum) as (keyof Row)[]) sum[k] += o[k]; }
  check('her tuş ve her aygıtta öncekinden iyi', Object.values(rows).every((o) => o.now > o.was && o.off < o.wasOff && o.far <= o.wasFar)); check('kastedilen adam', sum.now >= sum.n * 0.9, `önce ${pc(sum.was, sum.n).toFixed(1)}, sonra ${pc(sum.now, sum.n).toFixed(1)}, ${sum.n} an`); check('oksuz S ve A aynen eskisi, W yalnız duran adamda değişir', same.pass === free.pass && same.lob === free.lob && same.through >= free.through * 0.85, `S ${same.pass}/${free.pass}, A ${same.lob}/${free.lob}, W ${same.through}/${free.through}`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
