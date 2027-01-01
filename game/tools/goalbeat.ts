// node --experimental-transform-types tools/goalbeat.ts - golün temposu (src/game/goalbeat.ts) ve o tempoyla çekilen "net" kamerası, tarayıcısız, gerçek Sim ve gerçek iskeletlerle. Aynı tohumla hep aynı sonuç; bir sınır aşılırsa çıkış kodu 1
// 1. tempo: topun ağdaki yolu önceden doğru okunuyor mu, golcüye geçene kadar maçtan ne kadar görülüyor, gerilme anı, kare hızları, sakin görüntü ayarı, golsüz saat
// 2. 72. dakikadaki karambol (art/cache/qa/pileup.txt): top kimsenin arkasında kalmıyor mu
// 3. geri çıkan top: ışınlanma yok, kamera peşinden dönmüyor, kutlama eskisi kadar ilerlemişken golcüye geçiliyor
// 4. tekrar: geri çıkan top görülmeden bitmiyor, süre eski sınırların içinde
// 5. app.ts'deki bağlantı
// ÖNCE = app.ts'nin bu modülden önceki gol saati: 0,13 sn durma, 1,1 sn yüzde 30 hız
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import type { Clock } from '../src/game/actors.ts';
import { clamp, damp, DEG, hypot, lerp, Rng } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';
import { F } from '../src/game/field.ts';
import { BIG } from '../src/game/gait.ts';
import { type Fate, GoalBeat, HOLD, tell } from '../src/game/goalbeat.ts';
import { COVER, Party, plan, Show, Tape } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const T0 = Date.now(), DT = 1 / 60, W = globalThis as any, IDLE = newInput(), CAM = new THREE.PerspectiveCamera(), V = THREE.Vector3; type V = THREE.Vector3; let dice = new Rng(1), bad = 0; Math.random = () => dice.next();
const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, s2 = (x: number) => (Number.isFinite(x) ? x.toFixed(2) : '-'), top = (a: number[]) => a.reduce((x, y) => Math.max(x, y), -Infinity), low = (a: number[]) => a.reduce((x, y) => Math.min(x, y), Infinity), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), spread = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); }, pc = (n: number, of: number) => `%${Math.round((100 * n) / (of || 1))}`;
type Goal = Extract<Ev, { e: 'goal' }>;

// ------------------------------------------------------------------ real bones without skin, as in netcam.ts
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; W.window = W;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors, blow, pass } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };

// ------------------------------------------------------------------ the clock of app.ts from the step in which the goal is given
/** one picture: real seconds, seconds of the match since that step as they are drawn (below 0 = the ball is still on its way to the line), and how many more than in the last one */
interface Pic { time: number; m: number; dm: number; ts: number }
function pictures(told: Partial<Clock>, fps: number, until: number, step = () => {}, draw = (_p: Pic, _sdt: number, _acc: number) => {}): Pic[] {
  const C: Clock = { acc: 0, ts: 1, tsWant: 1, stop: 0, slow: 0, due: DT, ...told }, L: Pic[] = []; let steps = 0, was = -DT;
  for (let i = 0; i / fps <= until + 1e-9; i++) {
    let sdt = i ? pass(C, 1 / fps) : 0; C.acc += sdt; while (C.acc >= DT) { C.acc -= DT; steps++; const held = C.stop; step(); sdt -= blow(C, held); }
    const m = (steps - 1) * DT + C.acc, p = { time: i / fps, m, dm: m - was, ts: C.ts }; was = m; L.push(p); draw(p, sdt, C.acc);
  }
  return L;
}
/** how much of the match has been seen after t real seconds */
const seen = (L: Pic[], t: number) => { const i = Math.max(1, L.findIndex((p) => p.time >= t - 1e-9)), a = L[i - 1], b = L[i]; return lerp(a.m, b.m, (t - a.time) / (b.time - a.time)); };
/** the picture of the scorer comes, as Show has it for most goals */
const HERO = new Show(false, false).leaves, OLD: Partial<Clock> = { stop: 0.13, slow: 1.1, tsWant: 0.3 }, WAS = seen(pictures(OLD, 60, HERO + 0.1), HERO);

// ------------------------------------------------------------------ one ball into an empty goal: through y, z of the mouth, to the side and up in radians
interface Throw { end: 1 | -1; y: number; z: number; v: number; side: number; up: number }
function pitch(seed: number, end: number) { const S = new Sim({ half: 600, difficulty: 0.76, seed, human: false, style: STYLES[1 + (seed % 4)] }, [0.8, 0.8]), by = S.ps[9]; for (const p of S.ps) { p.off = p !== by && p.idx > 0; p.x = 0; p.z = p.team ? 24 : -24; } S.setPhase('play'); S.set = null; S.tick = 4; S.now = S.sinceKick = 1; S.dir = [end, -end]; S.events.length = 0; Object.assign(S.ball, { owner: null, last: by, lastTeam: 0, curl: 0, lift: 0, wob: 0, hot: 0, target: null }); return S; }
/** the shot is on, and steps go by until it is in */
function score(S: Sim, dist: number, each = () => {}, steps = 30): Goal | null {
  const by = S.ps[9]; S.ball.shot = { by, t: 0, on: true, fine: false, dist, pen: false }; S.lastShot = { by, t: S.now }; S.shotFrom = dist;
  for (let i = 0; i < steps && S.phase === 'play'; i++) { each(); S.step(DT, IDLE); const e = S.events.find((e) => e.e === 'goal'); S.events.length = 0; if (e?.e === 'goal') return e; } return null;
}
const aim = (S: Sim, t: Throw, T = 0.03) => { const flat = Math.cos(t.up) * t.v, vx = Math.cos(t.side) * flat, vz = Math.sin(t.side) * flat, vy = Math.sin(t.up) * t.v; Object.assign(S.ball, { x: t.end * (F.HX - vx * T), y: Math.max(F.BALL, t.y - vy * T), z: t.z - vz * T, vx: t.end * vx, vy, vz }); };
const R = new Rng(72), throws = (n: number, lo: number, hi: number): Throw[] => Array.from({ length: n }, (_, i) => ({ end: i & 1 ? 1 : -1, y: R.range(F.BALL, 2.2), z: R.range(-3.2, 3.2), v: R.range(lo, hi), side: R.range(-0.25, 0.25), up: R.range(-0.08, 0.1) }));

/** fate = what was foreseen in the step of the goal; back, deep = when it really is over the line again, and when it is furthest in; now = seconds of the match seen before the scorer comes */
interface One { t: Throw; fate: Fate; shows: number; back: number; deep: number; now: number; paces: { m: number; v: number }[] }
/** real speed of the match picture by picture, once nothing is held any more */
const paces = (L: Pic[]) => L.filter((p) => p.time > HOLD + 2 * DT && p.time <= HERO + 1e-9).map((p) => ({ m: p.m, v: p.dm * 60 }));
function measure(t: Throw, i: number): One | null {
  const S = pitch(100 + i, t.end); aim(S, t); if (!score(S, 14)) return null; const told = tell(S, HERO), { fate, shows } = told.curve, L = pictures(told, 60, HERO + 0.1), inside = () => t.end * S.ball.x - F.HX; let back = Infinity, deep = 0, most = inside();
  for (let k = 1; k <= 54; k++) { S.step(DT, IDLE); S.events.length = 0; if (inside() > most) { most = inside(); deep = k * DT; } if (inside() < 0) { back = k * DT; break; } } return { t, fate, shows, back, deep, now: seen(L, HERO), paces: paces(L) };
}

console.log('\n1. TEMPO');
const HARD = throws(140, 27, 40), MID = throws(80, 13, 21), SOFT = throws(80, 4, 9), runs = (A: Throw[], n: number) => A.map((t, i) => measure(t, n + i)).filter((g): g is One => !!g), hard = runs(HARD, 0), mid = runs(MID, 200), soft = runs(SOFT, 300), all = [...hard, ...mid, ...soft];
{
  check('yeterince örnek', hard.length > 100 && mid.length > 55 && soft.length > 55, `${hard.length} sert, ${mid.length} orta, ${soft.length} yavaş gol`);
  const wrong = all.filter((g) => Number.isFinite(g.fate.back) !== Number.isFinite(g.back) || (Number.isFinite(g.back) && (g.back < g.fate.back - 1e-6 || g.back > g.fate.back + DT + 1e-6))); check('topun çizgiyi ne zaman geri geçeceği golün verildiği adımda bilinir', !wrong.length, `${all.length - wrong.length} / ${all.length}`);
  const tight = all.filter((g) => g.fate.hard > 0.6 && Number.isFinite(g.back)), off = tight.map((g) => Math.abs(g.fate.tight - g.deep)); check('ağın gerildiği an da', tight.length > 30 && off.filter((x) => x < 0.04).length >= off.length * 0.95, `${tight.length} golde topun en derin olduğu andan ortalama ${Math.round(1000 * mean(off))} ms`);
  check('golcüye geçmeden maçtan hep eskisinden çok görülür, 0,8 sn\'yi geçmeden', all.every((g) => g.now > WAS && g.now >= 0.42 && g.now < 0.81), `her golde ${s2(WAS)} → sert ${s2(mean(hard.map((g) => g.now)))}, orta ${s2(mean(mid.map((g) => g.now)))}, yavaş ${s2(mean(soft.map((g) => g.now)))} sn (${s2(low(all.map((g) => g.now)))} - ${s2(top(all.map((g) => g.now)))})`);
  const out = all.filter((g) => g.back < 0.69), then = out.filter((g) => WAS > g.back).length, now = out.filter((g) => g.now >= g.back + 0.08).length; check('geri çıkan top çizgiyi golcüye geçmeden geçer ve bir an daha görülür', out.length > 30 && now === out.length && then < now, `${out.length} goldeki dönüşün görülen payı ${pc(then, out.length)} → ${pc(now, out.length)}`);
  const flat = all.map((g) => g.paces.map((p) => p.v)); check('hiçbir kare durmaz, hiçbir an gerçekten hızlı akmaz', flat.every((a) => low(a) > 0.095 && top(a) < 1.001), `en yavaş kare yüzde ${Math.round(100 * low(flat.map(low)))}, en hızlı yüzde ${Math.round(100 * top(flat.map(top)))}`);
  const slowest = (g: One) => g.paces.reduce((a, b) => (b.v < a.v ? b : a)), storm = tight.filter((g) => g.fate.hard > 0.65 && g.back < 0.69), dips = storm.filter((g) => { const q = slowest(g); return q.m > g.fate.meets - 0.04 && q.m < g.fate.leaves + 0.1 && q.v < 0.5 * top(g.paces.filter((p) => p.m > q.m).map((p) => p.v)); }); check('sert ve geri dönen gol: en yavaş an ağın gerildiği an, sonra hızlanarak çıkar', storm.length > 20 && dips.length >= storm.length * 0.97, `${dips.length} / ${storm.length}, o an yüzde ${Math.round(100 * mean(storm.map((g) => slowest(g).v)))} hız`);
  const calm = all.filter((g) => g.fate.hard < 0.1); check('yavaş golde böyle bir an yok', calm.length > 20 && calm.every((g) => slowest(g).v > 0.68 * top(g.paces.map((p) => p.v))), `${calm.length} gol`);
  const kinds = new Set(all.map((g) => `${Math.round(g.now * 20)} ${Math.round(slowest(g).v * 10)}`)); check('goller tek kalıptan çıkmaz', spread(all.map((g) => g.now)) > 0.04 && kinds.size >= 8, `görülen süre ±${s2(spread(all.map((g) => g.now)))} sn, ${kinds.size} ayrı tempo`);
}
{ // the same second on every screen, and what the lens is told about it
  const FPS = [20, 30, 60, 144, 240], sample = [...hard.slice(0, 14), ...mid.slice(0, 6), ...soft.slice(0, 6)], fresh = (g: One, even = false, until = HERO) => ({ stop: HOLD, slow: 0, tsWant: 1, curve: new GoalBeat(g.fate, until, even) }); let apart = 0, lens = 0, late = 0; const quiet: number[] = [], same: number[] = [];
  for (const g of sample) {
    const L = FPS.map((fps) => pictures(fresh(g), fps, HERO + 0.1)); for (let t = 0.1; t < HERO; t += 0.1) { const a = L.map((l) => seen(l, t)); apart = Math.max(apart, top(a) - low(a)); }
    const told = fresh(g); for (let m = 0.02; m < g.shows; m += 0.04) lens = Math.max(lens, Math.abs(seen(L[4], told.curve.real(m)) - m)); for (const until of [1.2, 1.35, 1.4]) late = Math.max(late, Math.abs(seen(pictures(fresh(g, false, until), 60, until + 0.1), until) - g.shows));
    const even = fresh(g, true), v = paces(pictures(even, 60, HERO + 0.1)).map((p) => p.v); quiet.push(low(v) / top(v)); same.push(Math.abs(even.curve.shows - g.shows));
  }
  check('20, 30, 60, 144 ve 240 karede aynı tempo', apart < 0.006, `en çok ${(1000 * apart).toFixed(1)} ms ayrılır`); check('kamera her anın ne zaman ekranda olacağını doğru bilir', lens < 0.006, `en çok ${(1000 * lens).toFixed(1)} ms`); check('golcü hangi anlatımda ne zaman gelirse gelsin, gösterilecek kadarı o ana sığar', late < 0.006, `en çok ${(1000 * late).toFixed(1)} ms`);
  check('hareketi azalt ayarında tempo dümdüz, gösterilen kadar aynı', low(quiet) > 0.97 && top(same) === 0, `en yavaş karesi en hızlısının yüzde ${Math.round(100 * low(quiet))} kadarı`);
  const CUTS: [Show, number][] = [[new Show(false, false), 1.35], [new Show(false, true), 1.35], [new Show(true, false), 1.4], [new Show(false, false, { replay: true, cinema: false }), 1.2]]; check('golcü eskisiyle aynı anda gelir', CUTS.every(([q, t]) => { if (q.leaves !== t) return false; while (q.step(DT) !== 'hero') if (q.t > 2) return false; return q.t >= t - 1e-9 && q.t < t + DT + 1e-9; }), CUTS.map(([, t]) => t).join(', ') + ' sn');
  // the clock of everything that is no goal, as it was before there was a curve
  const before = (c: Clock, dt: number) => { if (c.stop <= 0) { if (c.slow > 0) { c.slow -= dt; c.ts = damp(c.ts, c.tsWant, 24, dt); } else c.ts = damp(c.ts, 1, 7, dt); return dt * c.ts; } const v = Math.max(c.ts, 0.35), run = Math.min(c.due, dt * v), held = dt - run / v; c.due -= run; if (held < 1e-6) return run; c.stop -= held; c.ts = 0.03; return run + held * 0.03; };
  const done = new GoalBeat(sample[0].fate, HERO); done.run(9); const zero = (): Clock => ({ acc: 0, ts: 1, tsWant: 1, stop: 0, slow: 0, due: 0 }), A = zero(), B = zero(), D: Clock = { ...zero(), curve: done }; let other = 0; for (let i = 0; i < 4000; i++) { if (R.chance(0.02)) { const q = { stop: R.range(0, 0.13), due: R.range(0, DT) }; for (const c of [A, B, D]) Object.assign(c, q); } if (R.chance(0.02)) { const q = { slow: R.range(0, 1), tsWant: R.range(0.3, 1) }; for (const c of [A, B, D]) Object.assign(c, q); } const dt = R.pick([1 / 30, 1 / 60, 1 / 144]), x = before(A, dt); if (pass(B, dt) !== x || pass(D, dt) !== x || B.ts !== A.ts || B.stop !== A.stop) other++; } check('gol yokken, ya da bittiğinde, saat eskisiyle bit bit aynı', done.over && !other, `${other} / 4000 kare`);
}

// ------------------------------------------------------------------ what stands before the ball and what shines behind it, as in netcam.ts
const SRC = readFileSync(new URL('../src/render/stadium.ts', import.meta.url), 'utf8'), LINE = (re: RegExp) => { const m = SRC.match(re); if (!m) throw Error('stadium.ts: reklam hattı bulunamadı ' + re); return m[1]; };
const TOP = +LINE(/h = ([\d.]+), tx = /), BOARDS: number[][] = new Function('F', `const ${LINE(/const (bz = [^;]+);/)}; return ${LINE(/const runs: [^=]+ = (\[\[.+\]\]);/)};`)(F);
const lit = (e: V, p: V) => { const dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z; return BOARDS.some(([x0, z0, x1, z1]) => { const tx = x1 - x0, tz = z1 - z0, n = dx * tz - dz * tx; if (Math.abs(n) < 1e-9) return false; const k = ((x0 - e.x) * tz - (z0 - e.z) * tx) / n, m = ((x0 - e.x) * dz - (z0 - e.z) * dx) / n, y = e.y + dy * k; return k > 1 && m >= 0 && m <= 1 && y > 0.05 && y < TOP; }); };
const d1 = new V(), d2 = new V(), d3 = new V();
/** how near the straight way from e to p comes to the limb a-b */
const gap = (e: V, p: V, a: V, b: V) => { d1.subVectors(p, e); d2.subVectors(b, a); d3.subVectors(e, a); const A = d1.dot(d1), E = d2.dot(d2), B = d1.dot(d2), c = d1.dot(d3), f = d2.dot(d3), n = A * E - B * B; let s = E < 1e-9 ? clamp(-c / A, 0, 1) : n > 1e-9 ? clamp((B * f - c * E) / n, 0, 1) : 0, t = E < 1e-9 ? 0 : (B * s + f) / E; if (t < 0 || t > 1) { t = clamp(t, 0, 1); s = clamp((B * t - c) / A, 0, 1); } return d3.addScaledVector(d1, s).addScaledVector(d2, -t).length(); };
const LIMB: [string, string, number][] = [['hips', 'chest', 0.15], ['chest', 'neck', 0.12], ['armL', 'armR', 0.09], ['head', 'head', 0.115], ...['L', 'R'].flatMap((s) => ([['arm', 'fore', 0.05], ['fore', 'hand', 0.04], ['thigh', 'shin', 0.085], ['shin', 'foot', 0.055], ['foot', 'toe', 0.04]] as [string, string, number][]).map(([a, b, r]): [string, string, number] => [a + s, b + s, r]))];
type Limbs = [V, V, number][];
const limbs = (A: any, a: any): Limbs => { const I = a.view.rig.idx, J = (n: string): V => A.joint(a, I[n], new V(), 0, n === 'head' ? 0.1 : 0); return LIMB.map(([p, q, r]) => [J(p), J(q), r * BIG]); };
const wood = (s: number): Limbs => { const X = s * F.HX, p = (y: number, z: number) => new V(X, y, z); return [[p(0, -F.GW), p(F.GH, -F.GW), F.POST], [p(0, F.GW), p(F.GH, F.GW), F.POST], [p(F.GH, -F.GW), p(F.GH, F.GW), F.POST]]; };
const disc = (e: V, b: V) => { const w = new V().subVectors(b, e).normalize(), x = new V(w.z, 0, -w.x).normalize(), y = new V().crossVectors(w, x); return [b.clone(), ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => b.clone().addScaledVector(x, Math.cos(i * 0.785) * 0.1).addScaledVector(y, Math.sin(i * 0.785) * 0.1))]; };

/** One goal through one window, up to the picture of the scorer. After the flash: run, hid = seconds in which nobody can see the ball, the longest and all of them; grip = seconds in which the net has hold of it, lost = those of them in which it is not to be seen; bright = seconds before a lit board */
interface Look { goal: string; view: string; fps: number; run: number; hid: number; grip: number; lost: number; bright: number; edge: number; /** the lens has left the pitch, or looks away from the goal */ astray: boolean; /** degrees it turns once the ball is out again, -1 = it never is */ after: number; place: string }
interface Reel { goal: string; looks: Look[]; /** seconds of the match before the scorer comes, and of the party by then */ shown: number; joy: number; /** metres that ball and men are drawn further than they can have come */ ball: number; men: number; party: Party }
const VIEWS: [string, number][] = [['16:9', 16 / 9], ['21:9', 21 / 9], ['4:3', 4 / 3], ['9:16', 9 / 16]], FLASH = 0.1;
function film(S: Sim, A: any, e: Goal, goal: string, fps: number): Reel {
  const luck = dice; dice = new Rng(9); const s = Math.sign(S.ball.x), b = S.ball, dt = 1 / fps, W = wood(s), told = tell(S, HERO), { fate, waits } = told.curve, party = new Party(S, e.by, e.team, s, 'roar', ''), o: Reel = { goal, looks: [], shown: 0, joy: 0, ball: 0, men: 0, party }; party.pause = waits;
  const eyes = VIEWS.map(([view, aspect]) => { const cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 300), D = new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, A), look: Look = { goal, view, fps, run: 0, hid: 0, grip: 0, lost: 0, bright: 0, edge: 0, astray: false, after: -1, place: '' }; D.goalX = s * F.HX; D.gz = b.z; D.beat = told.curve; D.cut('net'); o.looks.push(look); return { cam, D, look, run: 0, dir: new V(), left: null as V | null }; });
  let fast = [hypot(b.vx, b.vy, b.vz) * 1.05], was: V | null = null, stood: V[] = [];
  const L = pictures(told, fps, HERO, () => { const { x, y, z } = b; A.prev(); party.step(DT); S.step(DT, IDLE); S.events.length = 0; fast = [hypot(b.x - x, b.y - y, b.z - z) / DT, ...fast].slice(0, 3); }, (p, sdt, acc) => {
    A.update(sdt, acc * 60, CAM, p.time, 900); const ball: V = A.ball, at: V[] = A.a.map((a: any) => a.view.root.position.clone()), bodies = A.a.map((a: any, i: number) => ({ L: limbs(A, a), at: at[i], on: a.view.root.visible })); if (was) { o.ball = Math.max(o.ball, ball.distanceTo(was) - top(fast) * p.dm); at.forEach((q, i) => { o.men = Math.max(o.men, hypot(q.x - stood[i].x, q.z - stood[i].z) - 10 * p.dm); }); } was = ball.clone(); stood = at;
    for (const q of eyes) {
      const { cam, D, look } = q, eye = cam.position; D.update(dt, S, p.time, p.ts); cam.getWorldDirection(q.dir); if (!p.time) look.place = `x ${(s * eye.x - F.HX).toFixed(1)} y ${eye.y.toFixed(1)} z ${eye.z.toFixed(1)}`; if (s * eye.x > F.HX - 1.2 || Math.abs(eye.z) > 36.1 || eye.y < 0.35 || s * q.dir.x < 0.1) look.astray = true;
      if (s * ball.x < F.HX && p.m > 0) { q.left ??= q.dir.clone(); look.after = Math.max(look.after, Math.acos(clamp(q.dir.dot(q.left), -1, 1)) / DEG); } if (p.time < FLASH) continue;
      const k = ball.clone().project(cam), near = bodies.filter((q: any) => q.on && hypot(q.at.x - eye.x, q.at.z - eye.z) >= 1.6), ring = disc(eye, ball), share = (f: (p: V) => boolean) => ring.filter(f).length / ring.length, shut = share((p) => [...near.map((q: any) => q.L), W].some((L: Limbs) => L.some(([a, b, r]) => gap(eye, p, a, b) < r))) > 0.4, edge = k.z > 1 ? 9 : Math.max(Math.abs(k.x), Math.abs(k.y));
      look.edge = Math.max(look.edge, edge); if (share((p) => lit(eye, p)) > 0.34) look.bright += dt; q.run = shut || edge > 0.97 ? q.run + dt : 0; look.run = Math.max(look.run, q.run); if (q.run) look.hid += dt; if (p.m >= fate.meets && p.m <= fate.leaves) { look.grip += dt; if (q.run) look.lost += dt; }
    }
  });
  o.shown = L[L.length - 1].m; o.joy = party.t; dice = luck; return o;
}

// ------------------------------------------------------------------ the 72nd minute
/** What the recording has measured of it, art/cache/qa/pileup.txt, x = metres into the goal, z from the middle: the ball on the line and on its way in, the scorer and how he runs. And what was seen of it then: seconds of the match before the scorer came, and real ones in which a white shirt hid the ball */
const PILE = { ball: { x: 0.25, y: 0.81, z: 2.17, vx: 16.7, vy: 8.9, vz: -0.2 }, way: [[0.46, 0.92], [1.29, 1.34]], scorer: { x: 0.16, z: 4.39, vx: 3.2, vz: -1.4 }, SHOWN: 0.35, HIDDEN: 0.55 };
/** Where the others stood is not on that recording, only that 14 had just tackled him, that the ball came off 13, and that these two and the keeper stood in front of the line with their backs to the lens. So they are put there, [shirt, x, z]; and some more of them further out, to run and to be looked past */
const CROWD: [number, number, number][] = [[11, -0.35, 1.55], [13, -0.6, 2.55], [14, -1.15, 3.1]], REST: [number, number, number][] = [[7, -7, -3], [8, -10, 2], [10, -13, 8], [12, -4.5, -4], [16, -8, 5], [17, -9, -6]];
interface Pile { reel: Reel; way: number[]; first: V }
/** n = 0: as it was, more: everybody who is not on the recording somewhere else, up to 0.3 m. flip = -1: on the other side of the goal */
function pile(end: 1 | -1, flip: 1 | -1, n: number, fps: number): Pile {
  dice = new Rng(300 + n); const S = pitch(720 + n, end), J = new Rng(40 + n), X = end * F.HX, b = S.ball, B = PILE.ball, by = S.ps[9], into = (end * Math.PI) / 2, put = (p: Pl, x: number, z: number, vx = 0, vz = 0) => Object.assign(p, { off: false, x: X + end * x, z: z * flip, vx: end * vx, vz: vz * flip, face: into, cool: 1, react: 0.9 });
  put(by, PILE.scorer.x, PILE.scorer.z, PILE.scorer.vx, PILE.scorer.vz); for (const [id, x, z] of [...CROWD, ...REST]) { const move = n ? 0.3 : 0; put(S.ps[id], x + J.range(-move, move) * 0.5, z + J.range(-move, move), id === 13 ? 0.6 : 0); }
  // one step before the line, on the way the recording has it
  const T = 0.28 / B.vx; Object.assign(b, { last: S.ps[13], lastTeam: 1, x: X + end * (B.x - 0.28), y: B.y - B.vy * T, z: (B.z - B.vz * T) * flip, vx: end * B.vx, vy: B.vy + 11.5 * T, vz: B.vz * flip });
  const A: any = new Actors(S, TEAM, TEAM); A.sync(true); for (let i = 0; i < 20; i++) { A.prev(); A.update(DT, 1, CAM, i * DT, 900); } /* until they stand as they stand */ const e = score(S, 4, () => A.prev(), 3); if (!e) throw Error('karambol: top gol olmadı'); A.update(DT, 1, CAM, 20 * DT, 900); const first = new V(end * b.x - F.HX, b.y, b.z * flip);
  const q = S.ghost(), way: number[] = []; let last = { x: first.x, y: first.y }; for (const [x] of PILE.way) { while (last.x < x) { const was = last; S.fly(q, 1 / 480, false); last = { x: end * q.x - F.HX, y: q.y }; if (last.x >= x) way.push(lerp(was.y, last.y, (x - was.x) / (last.x - was.x))); } }
  return { reel: film(S, A, e, `${n ? `${n}. dizilim` : 'kayıttaki'}, ${end > 0 ? 'sağ' : 'sol'} kale${flip > 0 ? '' : ', öbür yanı'}`, fps), way, first };
}
console.log('\n2. 72. DAKİKA: KALEDE KARAMBOL');
{
  const piles: Pile[] = [], more: Pile[] = []; for (const end of [-1, 1] as const) for (const flip of [1, -1] as const) { for (const fps of [30, 60, 144]) piles.push(pile(end, flip, 0, fps)); for (let n = 1; n <= 5; n++) more.push(pile(end, flip, n, 60)); }
  const own = piles.flatMap((p) => p.reel.looks), rest = more.flatMap((p) => p.reel.looks), worst = (L: Look[], k: 'run' | 'bright') => [...L].sort((a, b) => b[k] - a[k])[0], name = (l: Look) => `${l.view}, ${l.fps} kare, ${l.goal}, ${l.place}`, B = PILE.ball;
  check('top kayıttaki yoldan girer', piles.every((p) => Math.abs(p.first.x - B.x) < 0.05 && Math.abs(p.first.y - B.y) < 0.05 && Math.abs(p.first.z - B.z) < 0.05 && p.way.every((y, i) => Math.abs(y - PILE.way[i][1]) < 0.05)), `çizgide ${s2(piles[0].first.x)} m içeride ${s2(piles[0].first.y)} m yüksekte, sonra ${piles[0].way.map(s2).join(' ve ')} m`);
  check('golcüye geçmeden maçtan görülen', [...piles, ...more].every((p) => p.reel.shown >= 0.5), `${PILE.SHOWN} → ${s2(low([...piles, ...more].map((p) => p.reel.shown)))} sn`);
  { const wide = own.filter((l) => l.view !== '9:16'), tall = own.filter((l) => l.view === '9:16'); check('top arka arkaya en çok bir göz kırpması kadar kapanır', worst(wide, 'run').run < 0.2 && worst(tall, 'run').run < 0.3, `${PILE.HIDDEN} → ${s2(worst(wide, 'run').run)} sn, dik pencerede ${s2(worst(tall, 'run').run)} sn (${name(worst(own, 'run'))})`); check('parlamadan golcüye kadar toplamda da', own.every((l) => l.hid < 0.6 * PILE.HIDDEN), `en çok ${s2(top(own.map((l) => l.hid)))} sn`); }
  check('fileye çarpması ve gerilmesi görülür', own.every((l) => l.grip > 0.05 && l.lost <= 0.25 * l.grip), `o an ekranda ${s2(low(own.map((l) => l.grip)))} - ${s2(top(own.map((l) => l.grip)))} sn, kapalı en çok ${s2(top(own.map((l) => l.lost)))} sn`);
  { const fine = rest.filter((l) => l.run < 0.2 && l.lost <= 0.25 * l.grip); check('başka türlü dizilseler de', fine.length >= rest.length * 0.85, `${fine.length} / ${rest.length} çekim, en uzun kapanma ${s2(worst(rest, 'run').run)} sn (${name(worst(rest, 'run'))})`); }
  check('top resimde, kamera sahada ve kaleye bakar', [...own, ...rest].every((l) => l.edge < 0.92 && !l.astray), `kenara en çok yüzde ${Math.round(100 * top([...own, ...rest].map((l) => l.edge)))}`); check('top parlak reklamın önünde kalmaz', mean([...own, ...rest].map((l) => l.bright)) < 0.05, `ortalama ${s2(mean([...own, ...rest].map((l) => l.bright)))} sn, en çok ${s2(worst([...own, ...rest], 'bright').bright)} sn`);
}

// ------------------------------------------------------------------ a ball that comes out again, with somebody there
console.log('\n3. GERİ ÇIKAN TOP');
{
  const reels: Reel[] = [], H = throws(18, 30, 38); let again = 0; H.forEach((t, i) => { for (const fps of i % 3 ? [60] : [30, 60, 144]) {
    dice = new Rng(500 + i); const S = pitch(500 + i, t.end), X = t.end * F.HX, g = S.gk(1), by = S.ps[9], side = t.z > 0 ? -1 : 1; aim(S, t); Object.assign(by, { x: X - t.end * 9, z: side * 2, face: (t.end * Math.PI) / 2, cool: 1 }); Object.assign(g, { x: X - t.end * 1.1, z: side * 2.4, face: (-t.end * Math.PI) / 2, state: 'down', clip: 'stumble', t: 0, lock: 1.6 });
    const A: any = new Actors(S, TEAM, TEAM); A.sync(true); let n = 0; const e = score(S, 9, () => { if (n++) A.update(DT, 1, CAM, n * DT, 900); A.prev(); }); if (!e) return; A.update(DT, 1, CAM, n * DT, 900); const r = film(S, A, e, `${t.y.toFixed(1)} m, ${t.z.toFixed(1)} yana, ${t.v.toFixed(0)} m/s`, fps); reels.push(r);
    // once the party has begun nothing holds it up any more
    const from = r.party.t; for (let k = 0; k < 60; k++) { r.party.step(DT); S.step(DT, IDLE); S.events.length = 0; } if (Math.abs(r.party.t - from - 60 * DT) > 1e-6) again++;
  } });
  const looks = reels.flatMap((r) => r.looks), out = looks.filter((l) => l.after >= 0), far = [...out].sort((a, b) => b.after - a.after)[0]; check('yeterince örnek', reels.length > 18 && out.length > 40, `${reels.length} golün ${out.length / VIEWS.length} tanesi golcüye geçmeden geri çıktı`);
  check('top hiçbir karede ışınlanmaz', top(reels.map((r) => r.ball)) < 0.03, `en çok ${(100 * top(reels.map((r) => r.ball))).toFixed(1)} cm fazla`); check('oyuncular da', top(reels.map((r) => r.men)) < 0.05, `en çok ${(100 * top(reels.map((r) => r.men))).toFixed(1)} cm fazla`);
  check('kamera çıkan topun peşinden dönmez, top yine de resimdedir', out.every((l) => l.after < 8 && l.edge < 0.92), far ? `en çok ${far.after.toFixed(1)} derece (${far.view}, ${far.fps} kare, ${far.goal}), kenara yüzde ${Math.round(100 * top(out.map((l) => l.edge)))}` : ''); check('golcüye geçildiğinde kutlama eskisi kadar ilerlemiştir', reels.every((r) => r.joy > 0.4 - DT - 1e-6 && r.joy < 0.4 + 2 * DT + 1e-6), `${s2(low(reels.map((r) => r.joy)))} - ${s2(top(reels.map((r) => r.joy)))} sn`); check('sonra bir daha durmaz', !again, `${again} / ${reels.length}`);
}

// ------------------------------------------------------------------ the same goals on the tape
console.log('\n4. TEKRAR');
{
  let shown = 0, asked = 0, cut = 0, stays = 0, leap = 0, long = 0, short = 9; const Q = new Rng(11), last: number[] = [];
  for (let n = 0; n < 24; n++) {
    const storm = n < 16, end = (n & 1 ? 1 : -1) as 1 | -1, S = pitch(900 + n, end), X = end * F.HX, by = S.ps[9], g = S.gk(1), z = Q.range(-2.8, 2.8), y = Q.range(0.3, 1.9), v = storm ? Q.range(29, 36) : Q.range(9, 11), dist = 14, tape = new Tape(), men = [...S.ps, ...S.refs], side = z > 0 ? -1 : 1; dice = new Rng(900 + n);
    Object.assign(by, { x: X - end * dist, z: side * 3, cool: 1 }); by.face = Math.atan2(X - by.x, z - by.z); Object.assign(g, { x: X - end * 1.2, z: side * 1.8, face: (-end * Math.PI) / 2, state: 'down', clip: 'stumble', t: 0, lock: 3 }); Object.assign(S.ball, { x: by.x + end * 0.5, y: F.BALL, z: by.z }); for (let i = 0; i < 90; i++) tape.push(S.ball, men); tape.kick(by.id); (S as any).launch(X, y, z, (dist - 0.5) / v);
    let first = true; const e = score(S, dist, () => { if (!first) tape.push(S.ball, men); first = false; }, 150); if (!e) continue; const m = tape.strike(e, end, g.id); tape.push(S.ball, men); for (let i = 0; i < 170; i++) { S.step(DT, IDLE); S.events.length = 0; tape.push(S.ball, men); }
    let back = 0; for (let f = m.line + 4; f <= m.line + 48 && !back; f++) if (end * tape.ball(f).x < F.HX) back = f;
    for (const aspect of [16 / 9, 9 / 16]) for (const big of [false, true]) {
      const takes = plan(tape, m, aspect, big), k = takes[0], sum = takes.reduce((a, q) => a + q.secs, 0), end = k.from + k.n - 1; if (!big) { long = Math.max(long, sum); short = Math.min(short, sum); } else if (sum > 6.61) cut++; last.push(sum);
      if (back) { asked++; if (end >= back + 8 && k.from + k.frame(k.secs - COVER / 2) >= back) shown++; } else if (!big && end > m.line + 32) stays++;
      for (const q of takes) for (let f = q.from + 1; f < q.from + q.n; f++) { const a = tape.ball(f - 1), b = tape.ball(f); leap = Math.max(leap, hypot(a.x - b.x, a.y - b.y, a.z - b.z)); if (!(q.clock[f - q.from] > q.clock[f - q.from - 1])) leap = 9; }
    }
  }
  check('geri çıkan top perde kapanmadan çizgiyi geçmiştir', asked > 30 && shown >= asked * 0.9, `${shown} / ${asked} tekrar`); check('içeride kalan golün tekrarı uzamaz', !stays && last.length > asked, `${last.length - asked} tekrar`); check('süreler eski sınırların içinde', long < 4.41 && short > 3.39 && !cut, `tek açı ${s2(short)} - ${s2(long)} sn, büyük gol en çok ${s2(top(last))} sn`); check('tekrarda da top ışınlanmaz, zaman hep ileri gider', leap < 0.75, `kareler arası en çok ${s2(leap)} m`);
}

// ------------------------------------------------------------------
console.log('\n5. OYUNDAKİ BAĞLANTI');
{ // only a browser can run app.ts
  const app = readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8'), from = app.indexOf('  goal(e: Goal) {'), goal = app.slice(from, app.indexOf('\n  sequence(dt: number) {', from)), net = app.split('\n').find((l) => l.trimStart().startsWith("case 'net': snd.net(")) ?? '';
  check('gol anlatımı temposunu buradan alır, kamera ve kutlama da onu bilir', from > 0 && goal.includes('Object.assign(this, tell(S, show.leaves, calm()));') && goal.includes("this.D.beat = this.curve; this.D.cut('net');") && goal.includes('this.seq.party.pause = this.curve!.waits;')); check('çizgide ne sarsıntı ne başka bir duruş', !/D\.shake\(|this\.(stop|slow|tsWant) =/.test(goal));
  check('tek vuruş hissi topun ağa ilk değdiği anda, şiddeti kadar; hareketi azalt ayarında hiç', net.includes('if (this.seq && !this.felt) { this.felt = true; if (!calm()) D.shake(0.4 * hard); }') && goal.includes('this.felt = false;')); check('golden çıkılan her yerde tempo da biter', app.split('this.ts = 1; this.curve = null;').length - 1 === 3);
}
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
