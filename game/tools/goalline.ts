// node --experimental-transform-types tools/goalline.ts - çerçevenin içinden geçen top gol mü, dışından geçen dışarıda mı. ÖNCE = aynı sim.ts, yalnız kale kuralı eski haliyle. Aynı tohumla hep aynı sonuç
// 1. adı konmuş durumlar: her biri iki kalede, iki takımla ve iki yanda; duran top, düdük, penaltı ve kendi kalesi dahil
// 2. rastgele toplar: beklenen sonuç oyunun kale kodundan değil, topun kalesiz uçuşundan ve burada yeniden yazılan geometriden gelir
// 3. ağın dışına yandan, üstten ve arkadan gelen top; aut olduktan sonra reklamdan dönen top
// 4. eşlenik maçlar ve penaltı serileri: kaç gol geri geldi, ilk fark hep kale çerçevesinde mi
// 5. tarayıcıda denemek için boş sahadan üç top
// Kalenin ölçüsü burada bilerek yeniden yazılır, oyundan alınmaz; bir sınır aşılırsa çıkış kodu 1
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { clamp, hypot, lerp, Rng } from '../src/core/math.ts';
import { G, Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Ev } from '../src/game/types.ts';
import { beyond, held, within } from './boxnet.ts';

const T0 = Date.now(), DT = 1 / 60, W: any = globalThis, IDLE = newInput(); let dice = new Rng(1), bad = 0; Math.random = () => dice.next(); W.window = W;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(60)} ${note}`); };
const cm = (x: number) => `${(x * 100).toFixed(1)} cm`, sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

// ------------------------------------------------------------------ the game as it was
/** the places of the rule in sim.ts, new and old: nothing else is different, and whoever rewrites them hears of it here */
const RULE: [string, string][] = [
  [`    if (Math.abs(b.x) > F.HX - 1) { // the goal: a ball behind the line stays on the side of the netting it was on, any other one has come through the mouth or past it. Whether it counts makes no difference to it
      const from: Turn = { x: x0, y: y0, z: z0 }, was = inNet(from); if (frame(from, b, h) > 3) this.offWood(from.bar);
      if (Math.abs(b.x) > F.HX) { const within = Math.abs(x0) > F.HX ? was : entered(from, b); if (net(from, b, within)) this.emit({ e: 'net' }); }
    }
    const ax = Math.abs(b.x), s = Math.sign(b.x); if (b.y < 1.05) {`, `
    const ax = Math.abs(b.x), s = Math.sign(b.x), hit = (nx, ny, nz, e) => { const d = b.vx * nx + b.vy * ny + b.vz * nz; if (d < 0) { b.vx -= (1 + e) * d * nx; b.vy -= (1 + e) * d * ny; b.vz -= (1 + e) * d * nz; return -d; } return 0; }, post = () => { this.emit({ e: 'post', hot: this.ball.hot > 0 }); this.ball.hot = 0; const so = this.so; if (so && !so.how) { so.how = 'post'; so.since = so.t; } };
    if (ax > F.HX - 1 && ax < F.HX + F.GD + 1.2) {
      const r = R + F.POST;
      for (const pz of [-F.GW, F.GW]) if (b.y < F.GH + 0.1) { const dx = b.x - s * F.HX, dz = b.z - pz, d = hypot(dx, dz); if (d < r && d > 0) { b.x = s * F.HX + (dx / d) * r; b.z = pz + (dz / d) * r; if (hit(dx / d, 0, dz / d, 0.72) > 3) post(); } }
      if (Math.abs(b.z) < F.GW + 0.1) { const dx = b.x - s * F.HX, dy = b.y - F.GH, d = hypot(dx, dy); if (d < r && d > 0) { b.x = s * F.HX + (dx / d) * r; b.y = F.GH + (dy / d) * r; if (hit(dx / d, dy / d, 0, 0.72) > 3) post(); } }
      const u = ax - F.HX;
      if (u > 0.12) {
        const behind = Math.abs(x0) > F.HX, inside = this.inGoal && Math.abs(behind ? z0 : b.z) < F.GW + 0.02 && (behind ? y0 : b.y) <= F.GH, depth = lerp(F.GD, 1.05, clamp01(b.y / F.GH)) + 0.28, soft = () => { this.emit({ e: 'net' }); };
        if (inside) { if (u > depth) { const v = hypot(b.vx, b.vy, b.vz); b.x = s * (F.HX + depth); if (v > 3) soft(); b.vx *= -0.10; b.vz *= 0.35; b.vy *= 0.5; } if (Math.abs(b.z) > F.GW - R) { b.z = Math.sign(b.z) * (F.GW - R); b.vz *= -0.2; b.vx *= 0.6; } if (b.y > F.GH - R - u * 0.05) { b.y = F.GH - R - u * 0.05; b.vy *= -0.2; } }
        else if (this.ball.shot?.pen && Math.abs(b.z) < F.GW && b.y < F.GH) { }
        else if (u < F.GD && b.y < F.GH + R && Math.abs(b.z) < F.GW + R + 0.05) { if (Math.abs(b.z) > F.GW - 0.4) { b.z = Math.sign(b.z) * (F.GW + R + 0.06); b.vz *= -0.25; b.vx *= 0.5; soft(); } else if (b.y > F.GH - 0.5) { b.y = F.GH + R; b.vy = Math.abs(b.vy) * 0.2; b.vx *= 0.6; } }
      }
    }
    if (b.y < 1.05) {`],
  [`Math.abs(b.x) < F.HX + F.BALL || !inNet(b)) return false;`, `Math.abs(b.x) < F.HX + F.BALL || Math.abs(b.z) > F.GW || b.y > F.GH || Math.abs(b.x) > F.HX + 1.6) return false;`],
  [`if (Math.abs(b.x) > F.HX + F.BALL && !inNet(b)) {`, `if (Math.abs(b.x) > F.HX + F.BALL && !(Math.abs(b.z) < F.GW && b.y < F.GH && Math.abs(b.x) < F.HX + 1.6)) {`],
];
registerHooks({ load: (url, c, next) => { const r = next(url, c); if (!url.endsWith('/sim.ts?before')) return r; let source = String(r.source).replaceAll('\r\n', '\n'); for (const [now, was] of RULE) { if (source.split(now).length !== 2) throw Error('sim.ts: kale kuralı bulunamadı: ' + now.slice(0, 120)); source = source.replace(now, () => was); } return { ...r, source }; } });
const Before = ((await import('../src/game/sim.ts' + '?before')) as { Sim: typeof Sim }).Sim, GAMES = [Before, Sim];

// ------------------------------------------------------------------ the goal, measured once more
/** half the pitch, half the mouth, height of the bar, from the middle of a post to the middle of a ball that touches it */
const LINE = 50, WIDE = 4, HIGH = 2.62, BALL = 0.125, TOUCH = 0.2;
interface Free { netStroke?: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }
const copy = (b: Free): Free => ({ netStroke: b.netStroke, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz }), pace = (b: Free) => hypot(b.vx, b.vy, b.vz), past = (b: { x: number }) => Math.abs(b.x) - LINE;
/** from the middle of the ball to the middle of the nearest piece of wood */
const wood = (u: number, y: number, z: number) => Math.min(hypot(u, Math.abs(z) - WIDE, Math.max(0, y - HIGH)), hypot(u, y - HIGH, Math.max(0, Math.abs(z) - WIDE)));
type Way = 'temiz içeri' | 'temiz dışarı' | 'direğe' | 'varmaz';
/** what becomes of a ball if there were no goal at all: the same flight, looked at in forty places of every step. `near` = how near it comes to the wood; it has got there when all of it is over the line */
function foresee(S: Sim): { way: Way; near: number; y: number; z: number } {
  const q = S.ghost(); let near = 9, y = 0, z = 0, over = false, whole = false;
  for (let i = 0; i < 400 && past(q) < 0.6; i++) { const a = { ...q }; S.fly(q, DT / 2, false); for (let k = 1; k <= 40; k++) { const f = k / 40, u = lerp(past(a), past(q), f), Y = lerp(a.y, q.y, f), Z = lerp(a.z, q.z, f); if (!over && u >= 0) { over = true; y = Y; z = Z; } near = Math.min(near, wood(u, Y, Z)); } if (past(q) >= BALL) whole = true; if (hypot(q.vx, q.vz) < 0.05) break; }
  return { near, y, z, way: near < TOUCH ? 'direğe' : !whole ? 'varmaz' : Math.abs(z) < WIDE && y < HIGH ? 'temiz içeri' : 'temiz dışarı' };
}
/** every real step of the ball */
function watch(S: Sim, see: (was: Free, now: Free, h: number, heard: Ev[]) => void) { const fly = S.fly; S.fly = (b, h, real) => { if (!real) return fly.call(S, b, h, false); const was = copy(b), n = S.events.length; fly.call(S, b, h, true); see(was, copy(b), h, S.events.slice(n)); }; }

// ------------------------------------------------------------------ one ball on an empty pitch
interface Set { /** goal used, sign of x, and the side that attacks it */ end: number; att: 0 | 1; b: Partial<Sim['ball']>; prepare?: (S: Sim, att: 0 | 1) => void; during?: (S: Sim, i: number) => void; frames?: number }
interface Out { S: Sim; verdict: string; way: Free[]; /** off the wood before it was decided */ posts: number; nets: number; /** the same as `jump`, but at the boards round the pitch, which are no part of the goal */ board: number; goals: Extract<Ev, { e: 'goal' }>[]; refused: number; /** furthest a step has put it from where its own pace could have taken it, and what it has gained, in the netting beyond the pace it has come with */ jump: number; gain: number; /** nearest to the wood at the end of a step */ near: number; /** it was in the goal, and it has gone through the netting: out of it, or in from outside */ in: boolean; torn: boolean }
function run(Game: typeof Sim, t: Set, seed = 5): Out {
  const S = new Game({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), by = S.mates(t.att)[9], b = S.ball; S.dir = t.att === 0 ? [t.end, -t.end] : [-t.end, t.end]; for (const p of S.ps) { p.off = p !== by && p.idx > 0; p.x = 0; p.z = p.team ? 22 : -22; }
  S.setPhase('play'); S.set = null; S.tick = 4; S.now = 3; S.sinceKick = 1; S.events.length = 0; Object.assign(b, { owner: null, last: by, lastTeam: t.att, target: null, curl: 0, lift: 0, wob: 0, hot: 0 }, t.b); b.shot = { by, t: 0, on: true, fine: false, dist: 11, pen: false }; S.lastShot = { by, t: S.now }; S.shotFrom = 11; t.prepare?.(S, t.att);
  const o: Out = { S, verdict: '', way: [], posts: 0, nets: 0, board: 0, goals: [], refused: 0, jump: 0, gain: 0, near: 9, in: false, torn: false }; let came = 0, top = 0;
  watch(S, (was, now, h) => { o.way.push(now); if (!held(was)) { came = pace(was); top = was.y; } if (S.ball.owner) return; const net = held(was) || held(now), j = hypot(now.x - was.x, now.y - was.y, now.z - was.z) - (net ? Math.max(pace(was), pace(now)) : pace(was)) * h - 0.001; if (past(was) > 5.5 || Math.abs(was.z) > 36.5) o.board = Math.max(o.board, j); else o.jump = Math.max(o.jump, j); o.gain = Math.max(o.gain, pace(now) - (net ? Math.sqrt(Math.max(0, came * came + 2 * G * (top - now.y))) : pace(was)) - G * h); o.near = Math.min(o.near, wood(past(now), now.y, now.z)); if (past(was) > 0 && past(now) > 0 && within(was) !== within(now)) o.torn = true; if (within(now)) o.in = true; });
  for (let i = 0; i < (t.frames ?? 150); i++) { t.during?.(S, i); S.step(DT, IDLE); for (const e of S.events) { if (e.e === 'post' && !o.verdict) o.posts++; if (e.e === 'net') o.nets++; if (e.e === 'goal') o.goals.push(e); if (e.e === 'nogoal') o.refused++; if (!o.verdict && (e.e === 'goal' || e.e === 'set' || e.e === 'nogoal')) o.verdict = e.e === 'goal' ? 'gol' : e.e === 'nogoal' ? 'sayılmaz' : { corner: 'korner', goalkick: 'aut' }[e.kind as string] ?? e.kind; } S.events.length = 0; if (S.phase === 'setpiece') break; }
  o.verdict ||= 'oyunda'; return o;
}
/** a ball that is at (y, z) after `T` seconds, over the line by then, with pace v; `side` = away from the middle, `up`, radians */
function to(end: number, y: number, z: number, v: number, side = 0, up = 0, T = 0.12) { const h = Math.cos(up) * v, sg = Math.sign(z) || 1, vx = Math.cos(side) * h, vz = Math.sin(side) * h * sg, vy = Math.sin(up) * v + G * T; return { x: end * (LINE - vx * T), y: Math.max(BALL, y - vy * T + 0.5 * G * T * T), z: z - vz * T, vx: vx * end, vy: y <= BALL ? 0 : vy, vz }; }

// ------------------------------------------------------------------ 1.
console.log('1. Adı konmuş durumlar (iki kale x iki takım x iki yan)');
{
  type Make = (end: number, sg: number) => Omit<Set, 'end' | 'att'>;
  const at = (y: number, z: number, v: number, side = 0, up = 0): Make => (e, s) => ({ b: to(e, y, z * s, v, side, up) }), also = (m: Make, prepare: Set['prepare'], more: Partial<Set> = {}): Make => (e, s) => ({ ...m(e, s), prepare, ...more });
  const roll = (stop: number, z = 1): Make => (e, s) => { const d = 0.7 + stop; return { b: { x: e * (LINE - 0.7), y: BALL, z: z * s, vx: e * Math.sqrt(2 * 3.2 * d), vy: 0, vz: 0 }, frames: 90 }; }, foe = (S: Sim, att: 0 | 1, idx: number) => { const p = S.ps[(1 - att) * 11 + idx]; S.ball.last = p; S.ball.lastTeam = p.team; S.ball.shot = null; return p; }, own = (o: Out) => o.goals.length === 1 && o.goals[0].own, his = (o: Out) => o.goals.length === 1 && !o.goals[0].own;
  const CASES: [string, Make, string, ((o: Out, att: 0 | 1) => boolean)?][] = [
    ['ortadan', at(1, 0.5, 24), 'gol', (o) => !o.posts], ['üst direğin altından, 2.15 m', at(2.15, 0.5, 24), 'gol', (o) => !o.posts], ['üst direğin altından, 2.40 m', at(2.4, 0.5, 26), 'gol', (o) => !o.posts], ['yan direğin dibinden, 3.70 m', at(0.4, 3.7, 24), 'gol', (o) => !o.posts], ['köşeden', at(2.35, 3.7, 26), 'gol', (o) => !o.posts],
    ['yerden yavaş, direğin dibinden', at(BALL, 3.72, 4), 'gol', (o) => !o.posts], ['çapraz, içeriden dışarıya', at(1, 3.3, 28, 0.9), 'gol', (o) => !o.posts], ['çapraz, dışarıdan içeriye', at(1, 3.4, 28, -0.9), 'gol', (o) => !o.posts], ['yükselerek tavana', at(2.1, 1, 30, 0, 0.35), 'gol', (o) => !o.posts], ['60 m/s, köşeden', at(2.3, 3.7, 60), 'gol', (o) => !o.posts],
    ['iç direkten içeri', at(0.8, 3.835, 24), 'gol', (o) => o.posts > 0], ['üst direğin altından sekerek içeri', at(2.455, 0.5, 24), 'gol', (o) => o.posts > 0], ['yan direkten dönen', at(0.8, 3.95, 24), 'oyunda', (o) => o.posts > 0], ['üst direkten dönen', at(2.6, 0.5, 24), 'oyunda', (o) => o.posts > 0], ['iki direğin birleştiği yerden dönen', at(2.6, 3.98, 26), 'oyunda', (o) => o.posts > 0],
    ['dış direkten dışarı', at(0.8, 4.18, 24), 'aut', (o) => o.posts > 0], ['üst direğin üstünden sekerek', at(2.8, 0.5, 24), 'aut', (o) => o.posts > 0], ['yandan dışarı', at(0.8, 4.3, 24), 'aut'], ['üstten dışarı', at(2.95, 0.5, 24), 'aut'], ['yandan dışarı, 60 m/s', at(0.8, 4.3, 60), 'aut'], ['yandan, savunmadan', also(at(0.8, 4.3, 20), (S, a) => { foe(S, a, 4); }), 'korner'], ['üstten, kaleciden', also(at(2.95, 1, 20), (S, a) => { foe(S, a, 0); }), 'korner'],
    ['yan ağa dışarıdan', at(0.8, 4.35, 24, -0.5), 'aut'], ['çizginin üstünde duran', roll(0.05), 'oyunda', (o) => past(o.S.ball) > 0 && past(o.S.ball) < BALL], ['çizginin üstünde duran, direğin dibinde', roll(0.05, 3.7), 'oyunda', (o) => past(o.S.ball) > 0 && past(o.S.ball) < BALL], ['çizgiyi ancak geçen', roll(0.19), 'gol'], ['çizgiyi ancak geçen, direğin dibinde', roll(0.19, 3.7), 'gol'],
    ['şut kaleciden dönüp içeri', also(at(BALL, 3.72, 6), (S, a) => { foe(S, a, 0); }), 'gol', his], ['şut savunmadan dönüp içeri', also(at(2.3, 1, 20), (S, a) => { foe(S, a, 4); }), 'gol', his], ['kendi kalesine itilen', also(at(0.5, 3.7, 9), (S, a) => { foe(S, a, 4); S.lastShot = null; }), 'gol', own], ['kaleci kendi kalesine yuvarlar', also(at(BALL, 3.7, 5), (S, a) => { foe(S, a, 0); S.lastShot = null; }), 'gol', own],
    ['taçtan doğrudan', also(at(2.3, 1, 18), (S) => { S.rules.indirect = true; S.rules.direct = 'throwin'; }), 'sayılmaz', (o) => o.in], ['endirekt vuruştan doğrudan', also(at(0.5, 3.7, 24), (S) => { S.rules.indirect = true; S.rules.direct = 'freekick'; }), 'sayılmaz', (o) => o.in], ['serbest vuruştan doğrudan', also(at(2.3, 3.6, 26), (S) => { S.rules.direct = 'freekick'; }), 'gol', his], ['kornerden doğrudan', also(at(2.2, 3, 18, -1.1), (S) => { S.rules.direct = 'corner'; }), 'gol', his], ['kendi serbest vuruşundan kendi kalesine', also(at(0.5, 3.7, 12), (S, a) => { foe(S, a, 4); S.lastShot = null; S.rules.direct = 'freekick'; }), 'sayılmaz', (o) => o.in], ['hakemden dönüp içeri', also(at(2.3, 1, 18), (S, a) => { S.rules.refHit = a; }), 'sayılmaz', (o) => o.in],
    ['avantaj sürerken', also(at(2.3, 1, 22), (S, a) => { S.rules.adv = { team: a, x: 0, z: 0, t: 0, by: S.ps[(1 - a) * 11 + 4], on: S.ps[a * 11 + 9] }; }), 'gol', (o) => his(o) && !o.S.rules.adv], ['ofsayttaki arkadaşı dokunmadan', also(at(0.4, 3.7, 22), (S, a) => { S.rules.off = { team: a, line: 30, tick: 0, ids: [a * 11 + 10] }; }), 'gol', his],
    ['düdükten sonra içeri', also(at(2.3, 3.6, 24), (S, a) => { S.dead('freekick', (1 - a) as 0 | 1, 20, 5, 'offside'); S.events.length = 0; }), 'oyunda', (o) => o.in && !o.S.score[0] && !o.S.score[1]], ['aut olan top yeniden içeri vurulursa', also(at(0.8, 4.4, 24), () => {}, { during: (S, i) => { if (i === 14) Object.assign(S.ball, { x: Math.sign(S.ball.x) * 49, y: 0.5, z: 1, vx: Math.sign(S.ball.x) * 20, vy: 0, vz: 0 }); } }), 'aut', (o) => o.in && !o.goals.length],
    ['penaltı, köşeden', also(at(2.3, 3.7, 26), (S) => { S.ball.shot!.pen = true; }), 'gol', (o) => his(o) && o.goals[0].pen], ['penaltı, üstten', also(at(2.95, 1, 26), (S) => { S.ball.shot!.pen = true; }), 'aut'], ['ağdan çıkıp yeniden giren', also(at(2.3, 1, 24), () => {}, { during: (S, i) => { if (i === 40) Object.assign(S.ball, { x: Math.sign(S.ball.x) * 48.5, y: 0.5, z: 1, vx: Math.sign(S.ball.x) * 20, vy: 0, vz: 0 }); } }), 'gol', (o) => o.goals.length === 1 && o.S.score[0] + o.S.score[1] === 1],
  ];
  let first = ''; for (const [name, make, want, extra] of CASES) {
    const seen: string[][] = [[], []]; let good = true; for (const end of [1, -1]) for (const att of [0, 1] as const) for (const sg of [1, -1]) GAMES.forEach((g, i) => {
      const o = run(g, { end, att, ...make(end, sg) }), S = o.S; seen[i].push(o.verdict); if (!i) return; const fair = o.verdict === want && !o.torn && o.jump < 0.16 && o.gain < 0.01 && o.near > TOUCH - 1e-6 && (want === 'gol' ? S.lastGoal === att && S.score[att] === 1 && !S.score[1 - att] : !S.score[0] && !S.score[1]) && (!extra || extra(o, att)); if (!fair) { good = false; first ||= `${name}: kale ${end}, takım ${att}, yan ${sg}: ${o.verdict}, skor ${S.score}, direk ${o.posts}, ağdan geçti ${o.torn}, sıçrama ${cm(o.jump)}, direğe ${cm(o.near)}, hız artışı ${o.gain.toFixed(2)}, ağda ${o.in}`; }
    }); const say = (a: string[]) => [...new Set(a)].map((v) => (a.every((x) => x === v) ? v : `${v} ${a.filter((x) => x === v).length}/8`)).join(' '); ok(name, good, `${say(seen[0]) === say(seen[1]) ? '' : say(seen[0]) + ' → '}${say(seen[1])}`);
  } if (first) console.log('    ilk hata: ' + first);
}

// ------------------------------------------------------------------ 2.
console.log('\n2. Rastgele toplar');
{
  const R = new Rng(71), N = 14000, turned = (a: Free, b: Free) => hypot(b.vx - a.vx, b.vz - a.vz) > 0.012 * pace(a) + 0.15 || Math.abs(b.vy - a.vy) > 0.012 * pace(a) + 0.4 /* its way has a kink that weight, air and turf do not explain */, tally: Record<Way, number[]> = { 'temiz içeri': [0, 0, 0], 'temiz dışarı': [0, 0, 0], direğe: [0, 0, 0], varmaz: [0, 0, 0] }, errs: string[][] = [[], []], ghost = [0, 0], torn = [0, 0]; let jump = 0, gain = 0, near = 9, mirror = 0, still = 0, goals = 0, top = 0, foot = 0; const back = [0, 0];
  for (let n = 0; n < N; n++) {
    const end = n & 1 ? 1 : -1, att = (n >> 1) & 1 ? 1 : 0, s = R.chance(0.5) ? 1 : -1, k = n % 7, v = R.range(3, k === 6 ? 60 : 38), y = k === 1 ? R.range(2, 3) : k === 3 ? R.range(2.2, 2.9) : R.range(BALL, 2.6), z = (k === 2 ? R.range(3.4, 4.6) : k === 3 ? R.range(3.5, 4.4) : R.range(0, 4.4)) * s, side = k === 4 ? R.range(-1.3, 1.3) : k === 5 ? R.range(-0.9, 0.9) : R.range(-0.4, 0.4), up = k === 5 ? R.range(-0.7, 0.7) : R.range(-0.15, 0.2), b = { ...to(end, y, z, v, side, up, R.range(0.03, 0.12)), curl: R.chance(0.3) ? R.range(-9, 9) : 0, lift: R.chance(0.2) ? R.range(-4, 2) : 0 }, t: Set = { end, att, b, frames: 110 };
    let plan: ReturnType<typeof foresee> | null = null; const [old, now] = GAMES.map((g) => run(g, { ...t, prepare: (S) => { plan ??= foresee(S); } }, 100 + n)), p = plan!; if (Math.abs(p.near - TOUCH) < 0.002) continue;      // on the hair's breadth between touching and not
    const c = tally[p.way]; c[0]++; [old, now].forEach((o, i) => { if (o.verdict === 'gol') c[1 + i]++; const wrong = p.way === 'temiz içeri' ? o.verdict !== 'gol' || o.posts > 0 : p.way === 'temiz dışarı' ? o.verdict === 'gol' || o.in : p.way === 'varmaz' && o.verdict === 'gol'; if (wrong) { errs[i].push(`${p.way} (y ${p.y.toFixed(2)} z ${p.z.toFixed(2)}, ${v.toFixed(0)} m/s): ${o.verdict}${o.posts ? ', direk' : ''}`); if (!i && p.way === 'temiz içeri') { if (p.y > 2.1) top++; else foot++; } }
      if (o.torn) torn[i]++; if (p.way === 'direğe' && p.near < TOUCH - 0.01) { back[i]++; if (Math.min(...o.way.filter((q) => past(q) > -1).map((q) => wood(past(q), q.y, q.z))) < TOUCH - 1e-6 || !o.way.some((q, j) => j > 0 && turned(o.way[j - 1], q))) ghost[i]++; } });
    jump = Math.max(jump, now.jump); gain = Math.max(gain, now.gain); near = Math.min(near, now.near); if (now.verdict === 'gol') { goals++; if (within(now.S.ball) ? pace(now.S.ball) < 6 : past(now.S.ball) <= 0) still++; }
    if (n % 4 === 0) { const m = run(Sim, { ...t, end: -end, b: { ...b, x: -b.x, vx: -b.vx, curl: -b.curl } }, 100 + n), far = now.way.findIndex((q) => past(q) < -8), l = far < 0 ? now.way.length : far; if (m.verdict !== now.verdict || now.way.slice(0, l).some((q, i) => m.way[i]?.x !== -q.x || m.way[i].y !== q.y || m.way[i].z !== q.z)) mirror++; }      // further out somebody may play it
  }
  console.log(`  ${N} top; gol olan, önce → şimdi: ${Object.entries(tally).map(([w, c]) => `${w} ${c[1]} → ${c[2]} / ${c[0]}`).join(', ')}`);
  ok('eski kural bu ölçüde yakalanır', errs[0].length > 500, `${errs[0].length} yanlış karar: üst şerit ${top}, direk dibi ${foot}`); ok('direğe değmeden içeri giren her top gol, dışarı giden hiçbiri değil', errs[1].length === 0, `${errs[1].length} yanlış ${errs[1].slice(0, 3).join('; ')}`);
  ok('direğin içinden geçen yok', ghost[1] === 0 && near > TOUCH - 1e-6, `${ghost[1]} / ${back[1]} (önce ${ghost[0]}), en yakın ${cm(near)}`); ok('ağdan ne dışarı ne içeri geçen var', torn[1] === 0, `${torn[1]} (önce ${torn[0]})`);
  ok('ışınlanma ve hızlanma yok', jump < 0.16 && gain < 0.01, `en çok ${cm(jump)}, hız artışı ${gain.toFixed(3)} m/s`); ok('gol olan top 1,8 sn içinde söner ya da ağızdan döner', still === goals, `${still} / ${goals}`); ok('iki kalede ve iki takımla aynı', mirror === 0, `${mirror} fark / ${Math.ceil(N / 4)}`);
}

// ------------------------------------------------------------------ 3.
console.log('\n3. Ağın dışından');
{
  const R = new Rng(19), N = 4000, FROM: Record<string, (e: number, s: number) => Partial<Free>> = {
    yandan: (e, s) => ({ x: e * (LINE + R.range(0.3, 1.2)), y: R.range(BALL, 1.2), z: s * R.range(4.3, 6), vx: e * R.range(-4, 4), vy: 0, vz: -s * R.range(1, 40) }), üstten: (e) => ({ x: e * (LINE + R.range(0.2, 1.2)), y: R.range(2.9, 5), z: R.range(-3.8, 3.8), vx: e * R.range(-1, 4), vy: R.range(-30, 0), vz: R.range(-3, 3) }),
    arkadan: (e) => ({ x: e * (LINE + R.range(2.8, 5.8)), y: R.range(BALL, 2.4), z: R.range(-3.8, 3.8), vx: -e * R.range(1, 30), vy: R.range(0, 3), vz: R.range(-3, 3) }), reklamdan: (e, s) => ({ x: e * (LINE + 0.3), y: R.range(2.9, 3.6), z: s * R.range(0, 3.5), vx: e * R.range(18, 34), vy: R.range(-6, -2), vz: R.range(-2, 2) }),
  };
  for (const [name, f] of Object.entries(FROM)) { const got = [0, 0]; let goals = 0, jump = 0, gain = 0, board = 0; for (let n = 0; n < N / 4; n++) { const end = n & 1 ? 1 : -1, b = f(end, n & 2 ? 1 : -1); GAMES.forEach((g, i) => { const o = run(g, { end, att: 0, b, prepare: (S) => S.dead('goalkick', 1, end * 44.5, 3.6), frames: 80 }, 300 + n); if (o.torn || o.in) got[i]++; if (i) { goals += o.goals.length + o.S.score[0] + o.S.score[1]; jump = Math.max(jump, o.jump); gain = Math.max(gain, o.gain); board = Math.max(board, o.board); } }); } ok(`${name} gelen top dışarıda kalır`, !got[1] && !goals && jump < 0.16 && gain < 0.01, `içine geçen ${got[0]} → ${got[1]} / ${N / 4}, sıçrama en çok ${cm(jump)}${board > 0.16 ? `; bilgi: reklam panosunun arkasına düşen top öne sıçrıyor, ${cm(board)}, kale değil Sim.fly'ın pano satırı, değiştirilmedi` : ''}`); }
}

// ------------------------------------------------------------------ 4.
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), MATCHES = 72, SERIES = 24;
interface Shot extends Free { curl: number; lift: number; wob: number }
interface Lost { m: number; /** step of the match */ i: number; y: number; z: number; to: string; b: Shot }
/** `path` = for every step the ball, the dice and whether it is in play; `wood` = the steps in which post or bar was hit */
interface Played { path: number[]; wood: number[]; score: string; goals: number; shots: number; posts: number; /** off the wood on its way back out of the net, the goal long given */ late: number; lost: Lost[]; wide: Lost[]; /** goals that did not come through the mouth */ false: string[]; pens: boolean[] }
function play(Game: typeof Sim, m: number): Played {
  dice = new Rng(4100 + m); const human = m % 3 < 2, S = new Game({ half: 80, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 910 + m * 7, human, style: STYLES[1 + (m % 4)] }, [0.84, [0.8, 0.76, 0.78, 0.76][m % 4]]), I = newInput(), game: any = (W.__game = { S, ctl: {} }), P: Played = { path: [], wood: [], score: '', goals: 0, shots: 0, posts: 0, late: 0, lost: [], wide: [], false: [], pens: [] }; (0, eval)(BOT);
  if (m >= MATCHES) { S.score = [3, 3]; S.period = 2; S.time = S.len; S.phase = 'half'; S.next = 'shootout'; S.nextHalf(); } else S.setPhase('kickoff');
  let over: { y: number; z: number; clean: boolean } | null = null, shot: Shot | null = null, of: unknown = null;
  watch(S, (was, end, h, heard) => { // where it would be without the goal, unless it has come off the wood: the netting may already have put it somewhere else in this very step
    const now = heard.some((e) => e.e === 'post') ? end : { ...end, x: was.x + was.vx * h, y: Math.max(BALL, was.y + was.vy * h), z: was.z + was.vz * h };
    if (S.phase !== 'play' || S.inGoal) return; const b = S.ball; if (b.shot && b.shot !== of) { of = b.shot; shot = { ...was, curl: b.curl, lift: b.lift, wob: b.wob }; } const a = past(was), c = past(now); if (c <= 0) { over = null; return; }
    if (a <= 0) { const k = -a / (c - a); over = { y: lerp(was.y, now.y, k), z: lerp(was.z, now.z, k), clean: true }; for (let i = 0; i <= 40; i++) { const f = i / 40; if (wood(lerp(a, c, f), lerp(was.y, now.y, f), lerp(was.z, now.z, f)) < TOUCH - 1e-6) over.clean = false; } }
  });
  for (let i = 0; i < 60 * 600 && S.phase !== 'full'; i++) {
    if (human) game.ctl.bot(I); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; const w = over as { y: number; z: number; clean: boolean } | null, fair = w && Math.abs(w.z) < WIDE && w.y < HIGH;
    for (const e of S.events) {
      if (e.e === 'post') { P.wood.push(i); if (S.phase === 'goal' && S.phaseT > 0.05) P.late++; else P.posts++; } if (e.e === 'so') P.pens.push(e.ok); if (e.e === 'goal' || (e.e === 'so' && e.ok)) { P.goals++; if (!fair && w) P.false.push(`maç ${m}: y ${w.y.toFixed(2)} z ${w.z.toFixed(2)}`); }
      if (e.e === 'set' && (e.kind === 'corner' || e.kind === 'goalkick') && !e.why && w?.clean && shot) { const L = { m, i, y: w.y, z: w.z, to: e.kind === 'corner' ? 'korner' : 'aut', b: shot }; if (fair && !S.events.some((q) => q.e === 'nogoal')) P.lost.push(L); else if (!fair && S.events.some((q) => q.e === 'miss')) P.wide.push(L); }
    } S.events.length = 0; P.path.push(S.ball.x, S.ball.y, S.ball.z, S.rng.s, S.phase === 'play' ? 1 : 0); if (S.phase === 'goal' && S.phaseT > 3) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
  }
  P.shots = S.stats.shots[0] + S.stats.shots[1]; P.score = `${S.score[0]}-${S.score[1]}`; return P;
}
console.log(`\n4. Eşlenik maçlar (${MATCHES} maç, ${SERIES} penaltı serisi)`);
const old: Played[] = [], now: Played[] = [];
{
  const away: string[] = [], why: Record<string, number> = {}; let same = 0; for (let m = 0; m < MATCHES + SERIES; m++) {
    const [a, b] = GAMES.map((g) => play(g, m)); old.push(a); now.push(b); const n = Math.min(a.path.length, b.path.length); let i = 0; while (i < n && a.path[i] === b.path[i]) i++; if (i === n && a.path.length === b.path.length) { same++; continue; }
    const j = i - (i % 5), at = j / 5, w = a.lost.some((l) => Math.abs(l.i - at) < 3) ? 'dışarı atılmış gol' : [...a.wood, ...b.wood].some((l) => Math.abs(l - at) < 3) ? 'direğe çarpma' : !a.path[j + 4] || !b.path[j + 4] ? 'ölü topun ağa ya da direğe değmesi' : 'oyundaki topun ağa ya da direğe değmesi'; why[w] = (why[w] ?? 0) + 1; const near = [a, b].some(({ path: p }) => { const u = Math.abs(p[j]) - LINE; return u > -1.2 && u < 4 && Math.abs(p[j + 2]) < 5.2 && p[j + 1] < 3.4; }); if (!near) away.push(`maç ${m}, adım ${at}: ${a.path.slice(j, j + 3).map((x) => x.toFixed(2))}`);
  }
  const all = (P: Played[], f: (p: Played) => number) => sum(P.map(f)), M = (P: Played[]) => P.slice(0, MATCHES), per = (P: Played[]) => `${all(M(P), (p) => p.goals)} gol / ${all(M(P), (p) => p.shots)} şut (maç başına ${(all(M(P), (p) => p.goals) / MATCHES).toFixed(2)}, şut başına %${((100 * all(M(P), (p) => p.goals)) / all(M(P), (p) => p.shots)).toFixed(1)}), direk ${all(M(P), (p) => p.posts)}, golden sonra ağdan dönerken direk ${all(M(P), (p) => p.late)}`, lost = old.flatMap((p) => p.lost), pens = (P: Played[]) => { const a = P.slice(MATCHES).flatMap((p) => p.pens); return `${a.filter(Boolean).length} / ${a.length}`; };
  console.log(`  önce  ${per(old)}\n  şimdi ${per(now)}\n  seri penaltı, gol: ${pens(old)} → ${pens(now)}`);
  ok('eski kural bu maçlarda yakalanır', lost.length > 10, `${lost.length} temiz gol dışarı atılmış: üst şerit ${lost.filter((l) => l.y > 2).length}, direk dibi ${lost.filter((l) => l.y <= 2).length}`); ok('çerçeveden temiz geçen top dışarı atılmaz', !now.some((p) => p.lost.length), `${sum(now.map((p) => p.lost.length))}`);
  ok('çerçevenin dışından gol yok', !now.some((p) => p.false.length), now.flatMap((p) => p.false).slice(0, 3).join('; ')); ok('maçlar ilk kez hep kalede ayrılır, başka hiçbir yerde', !away.length, `${same} / ${MATCHES + SERIES} sonuna kadar aynı, ${MATCHES + SERIES - same} maçta ilk fark kalede: ${Object.entries(why).map(([k, v]) => `${k} ${v}`).join(', ')} ${away.slice(0, 3).join('; ')}`);
}

// ------------------------------------------------------------------ 5.
console.log('\n5. Tarayıcı için: şutun ayaktan çıktığı an, boş sahada');
{
  const round = (b: Shot) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, +v.toFixed(3)])) as unknown as Shot, show = (what: string, list: Lost[], want: string) => {
    for (const l of list) { const b = round(l.b), end = Math.sign(b.vx); if (b.wob || LINE - Math.abs(b.x) < 9) continue; let p: ReturnType<typeof foresee> | null = null; const [o, n] = GAMES.map((g) => run(g, { end, att: 0, b, prepare: (S) => { p ??= foresee(S); } })); if (o.verdict !== 'aut' || n.verdict !== want || o.posts || n.posts || p!.way === 'direğe') continue;
      console.log(`  ${what}: ${o.verdict} → ${n.verdict}  (maç ${l.m})\n    top (${b.x}, ${b.y}, ${b.z})  hız (${b.vx}, ${b.vy}, ${b.vz}) = ${pace(b).toFixed(1)} m/s  curl ${b.curl}  lift ${b.lift}  wob 0\n    yatay açı ${((Math.atan2(b.vz, Math.abs(b.vx)) * 180) / Math.PI).toFixed(1)}°, yükseliş ${((Math.atan2(b.vy, hypot(b.vx, b.vz)) * 180) / Math.PI).toFixed(1)}°, çizgide y ${p!.y.toFixed(2)} z ${p!.z.toFixed(2)}`); return true; } return false; };
  const lost = old.slice(0, MATCHES).flatMap((p) => p.lost), wide = now.slice(0, MATCHES).flatMap((p) => p.wide); const found = [show('üst direğin altı', lost.filter((l) => l.y > 2 && Math.abs(l.z) < 3.4), 'gol'), show('yan direğin dibi', lost.filter((l) => l.y < 2), 'gol'), show('temiz aut', wide.filter((l) => Math.abs(l.z) < 6), 'aut')]; ok('üç örnek de bulundu ve boş sahada aynı', found.every(Boolean));
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
