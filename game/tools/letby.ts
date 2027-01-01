// node tools/letby.ts - a pass is let run on (R): what moves the man who has done it, step by step and by its source: his own legs, a shoulder that leans on him, a body that runs into him
// 1. the 600 passes of tools/dummy.ts, the same ones over the same steps  2. the hardest knock among them, taken apart: the two bodies without R, and the same pass without the other man
// 3. whole matches, and a second longer: what he does once the ball is past him
// 4. a man at a sprint with one of his own in his way, and 5. whole matches: who runs into his own team-mates, with goaround.ts and without it, and what becomes of the attack
// The sources are told apart by looking at everybody's speed between the parts of a step; the match itself is not changed. The exit code is 1 when a limit is broken.
import { registerHooks } from 'node:module';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, DEG = Math.PI / 180, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); let bad = 0;
/** m/s2 and rad/s, as in tools/dummy.ts; metres two bodies are walked apart in one step at most, see Sim.collide; metres from which on nobody touches him */
const LEGS = 40, WHIRL = 11.2, HOP = 5 * DT + 1e-9, ALONE = 1.3;
const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const most = <T>(L: readonly T[], f: (v: T) => number) => L.reduce((m, v) => Math.max(m, f(v)), 0), num = (v: number) => v.toFixed(1);
const press = (I: Input, on: (k: BtnName) => boolean) => { for (const k of BTNS) { const b = I[k], d = on(k); b.pressed = d && !b.down; b.released = !d && b.down; if (d) b.t = b.down ? b.t + DT : DT; b.down = d; } };
const point = (I: Input, deg: number | null, keys = true) => { const c = (v: number) => (deg === null || Math.abs(v) < 1e-9 ? 0 : keys && Math.abs(v) < 0.99 ? Math.sign(v) * 0.7071 : v); I.mx = c(Math.cos((deg ?? 0) * DEG)); I.mz = c(Math.sin((deg ?? 0) * DEG)); };
/** the pass that is let through right now */
const letting = (s: Sim) => (s.dummy as unknown as { pass: { by: Pl; from: Pl; past: boolean } | null }).pass, bodies = (s: Sim) => s as unknown as { collide(dt: number): void };

interface Body { x: number; z: number; vx: number; vz: number }
/** One step of his. m/s2: all of it, and what came from his legs, from a shoulder, from a body, from anything else; rad/s; metres he was moved by hand */
interface Step { all: number; legs: number; lean: number; body: number; rest: number; whirl: number; hop: number; /** the ball is past him, and how far away */ past: boolean; ball: number; /** m/s, and whether he wants to go anywhere */ v: number; goes: boolean; /** the man nearest to him, metres, the run that one is on (runs.ts), and the two of them just before they were kept apart */ near: Pl; gap: number; way: string; two: [Body, Body]; /** what that gave the other one, m/s */ back: [number, number] }
/** looks at everybody between the parts of a step */
class Eye {
  s: Sim; private seen: Body[][] = []; /** steps of all the others on their feet in open play, and in how many of them a body has given more than legs can */ steps = 0; knocks = 0;
  constructor(s: Sim) { this.s = s; const X = bodies(s), collide = X.collide.bind(s), lean = s.clinch.step.bind(s.clinch); s.clinch.step = (dt) => { this.look(); lean(dt); }; X.collide = (dt) => { this.look(); collide(dt); this.look(); }; }
  private look() { this.seen.push(this.s.ps.map(({ x, z, vx, vz }) => ({ x, z, vx, vz }))); }
  step(I: Input, p: Pl | null): Step | null {
    const s = this.s, vx = p?.vx ?? 0, vz = p?.vz ?? 0, face = p?.face ?? 0; this.seen.length = 0; s.step(DT, I); const by = (a: { vx: number; vz: number }, b: { vx: number; vz: number }) => hyp(a.vx - b.vx, a.vz - b.vz) / DT;
    if (s.phase === 'play') for (const q of s.ps) if (q !== p && q.idx && !q.off && q.state === 'move') { this.steps++; if (by(this.seen[2][q.id], this.seen[1][q.id]) >= LEGS) this.knocks++; }
    if (!p || p.state !== 'move') return null; const [legs, lean, body] = this.seen.map((L) => L[p.id]), far = (q: Pl) => (q === p || q.off ? 1e9 : hyp(q.x - p.x, q.z - p.z)), near = s.ps.reduce((m, q) => (far(q) < far(m) ? q : m)), o = this.seen[1][near.id], n = this.seen[2][near.id];
    return { all: by(p, { vx, vz }), legs: by(legs, { vx, vz }), lean: by(lean, legs), body: by(body, lean), rest: by(p, body), whirl: Math.abs(wrap(p.face - face)) / DT, hop: hyp(body.x - lean.x, body.z - lean.z), past: letting(s)?.past ?? true, ball: hyp(s.ball.x - p.x, s.ball.z - p.z), v: hyp(p.vx, p.vz), goes: hyp(p.wx, p.wz) > 0.5, near, gap: far(near), way: s.slot[near.id]?.run?.way ?? '', two: [lean, o], back: [n.vx - o.vx, n.vz - o.vz] };
  }
}

// ------------------------------------------------------------------ 1. the passes of tools/dummy.ts, part 2: "on the run, anywhere, any moment"
interface Card { kb: boolean; seed: number; dir: 1 | -1; deg: number; at: [number, number]; gap: number; back: number; lat: number; hold: number; arrow: number | null; press: number; run: boolean }
/** drawn in the same order from the same seed */
const cards = (R: Rng): Card[] => Array.from({ length: 600 }, (_, i) => ({ kb: R.pick(['kb', 'pad']) === 'kb', seed: 100 + i, dir: R.pick([1, -1] as const), deg: R.int(0, 7) * 45, at: [R.range(-18, 18), R.range(-12, 12)], gap: R.range(10, 20), back: R.range(4, 11), lat: R.range(-2.5, 2.5), hold: R.int(3, 24), arrow: R.chance(0.6) ? R.int(0, 7) * 45 : null, press: R.int(-2, 14), run: R.chance(0.4) }));
/** 7 passes to 8, who lets it run on to 9. `without` = this man of ours is gone as soon as the ball is past 8. Null = it was not meant for 8 */
function pass(c: Card, without = -1): Step[] | null {
  const s = new Sim({ half: 6000, difficulty: 0.76, seed: c.seed, human: true, seats: [0] }, [0.8, 0.8]), b = s.ball, I = newInput(); s.dir = [c.dir, -c.dir as 1 | -1]; s.set = null; s.setPhase('play'); s.sinceKick = 1;
  const put = (id: number, x: number, z: number, a = 0) => { const p = s.ps[id], plan = s.plan[id]; Object.assign(p, { off: false, x, z, vx: 0, vz: 0, face: Math.PI / 2 - a, cool: 0 }); plan.x = x; plan.z = z; plan.run = false; return p; };
  for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx; q.x = -s.dir[q.team] * 49; q.z = 0; q.think = 1e9; } for (const t of [0, 1]) for (const i of [1, 4]) put(t * 11 + i, -s.dir[t] * 48.5, i === 1 ? -31 : 31).cool = 1e9;
  const a = c.deg * DEG, ux = Math.cos(a), uz = Math.sin(a), [x, z] = c.at, from = put(7, x - ux * c.gap, z - uz * c.gap, a), by = put(8, x, z, a + Math.PI), to = put(9, x + ux * c.back - uz * c.lat, z + uz * c.back + ux * c.lat, a + Math.PI), stays = { x: to.x, z: to.z, vx: 0, vz: 0 };
  s.putBall(from.x + ux * 0.5, from.z + uz * 0.5); b.lastTeam = 0; s.gain(from); s.me.man = from; s.now = 5; I.holdThrough = !c.kb; I.sprint = c.run;
  const eye = new Eye(s), out: Step[] = []; let first: Pl | null = null, struck = false;
  for (let t = -c.hold; t < 170 - c.hold; t++) {
    if (b.target !== to && b.owner !== to) Object.assign(to, stays); if (struck) first ??= b.target; const P = letting(s), on = P && !b.owner && b.last === P.from ? P : null; if (on?.past && without >= 0) s.ps[without].off = true;
    point(I, t <= 0 ? c.deg : c.arrow, c.kb); press(I, (k) => (k === 'pass' ? t < 0 : k === 'dummy' && t >= c.press && t < c.press + 3)); const n = eye.step(I, on?.by ?? null); if (n) out.push(n); struck ||= s.events.some((e) => e.e === 'kick'); s.events.length = 0;
  }
  return first === by ? out : null;
}
console.log('1. tools/dummy.ts\'NİN 600 PASI, HIZI KİM DEĞİŞTİRİYOR');
const all = cards(new Rng(17)), runs = all.map((card) => ({ card, L: pass(card) })).filter((r): r is { card: Card; L: Step[] } => !!r.L), lets = runs.filter((r) => r.L.length), L = lets.flatMap((r) => r.L), before = L.filter((n) => !n.past), after = L.filter((n) => n.past), touched = L.filter((n) => n.body > 0);
console.log(`  ${runs.length} pas, ${lets.length} bırakma, ${L.length} adım\n                      adım   hepsi  bacak  omuz  gövde  başka  rad/s`); for (const [name, M] of [['kenara çekilirken', before], ['top geçtikten sonra', after]] as const) console.log(`  ${name.padEnd(20)} ${String(M.length).padStart(5)} ${(['all', 'legs', 'lean', 'body', 'rest', 'whirl'] as const).map((k) => num(most(M, (n) => n[k])).padStart(6)).join(' ')}`);
check('bacakları ivme sınırında, çarpma olan adımda da', L.length > 5000 && most(L, (n) => n.legs) < LEGS, `en çok ${num(most(L, (n) => n.legs))} m/s²`); check('dönüş sınırında', most(L, (n) => n.whirl) < WHIRL, `en çok ${num(most(L, (n) => n.whirl))} rad/s`);
check('kenara çekilirken ona kimse çarpmaz, hızı yalnız bacağından', !before.some((n) => n.lean || n.body || n.rest), `${before.length} adım`); check('sınırı aşan her adımda biri ona çarpmıştır', L.every((n) => n.all < LEGS || (n.body > 0 && n.gap < ALONE)), `${L.filter((n) => n.all >= LEGS).length} adım aşar, ${touched.length} adımda temas`);
const free = L.filter((n) => n.gap > ALONE); check(`yanında ${ALONE} m içinde kimse yokken aynı ölçü`, most(free, (n) => n.all) < LEGS, `en çok ${num(most(free, (n) => n.all))} m/s², ${L.length - free.length} adım dışarıda, onlarda bacak ${num(most(L.filter((n) => n.gap <= ALONE), (n) => n.legs))} m/s²`);

// ------------------------------------------------------------------ 2. the hardest of them
console.log('\n2. EN SERT ÇARPMA');
const hit = lets.find((r) => r.L.some((n) => n.body === most(L, (m) => m.body)))!, i = hit.L.findIndex((n) => n.body === most(L, (m) => m.body)), H = hit.L[i], [me, he] = H.two;
if (H.body > 0) {
  const since = i - hit.L.findIndex((n) => n.past), d = hyp(he.x - me.x, he.z - me.z), close = -((he.vx - me.vx) * (he.x - me.x) + (he.vz - me.vz) * (he.z - me.z)) / d, got = H.body * DT;
  console.log(`  tohum ${hit.card.seed}: top geçeli ${(since * DT).toFixed(2)} s, ${num(H.ball)} m uzakta. 8 ${num(hyp(me.vx, me.vz))} m/s, ${H.near.team ? 'rakip ' : ''}${H.near.idx} ${num(hyp(he.vx, he.vz))} m/s ile gelir${H.way ? ` (koşusu: ${H.way})` : ''}, araları ${d.toFixed(2)} m, ${num(close)} m/s yaklaşma: 8 bir adımda ${got.toFixed(2)} m/s alır`);
  check('çarpan da aynısını ters yönde alır', Math.abs(hyp(...H.back) - got) < 1e-9, `${hyp(...H.back).toFixed(2)} m/s`);
  const s = new Sim({ half: 60, difficulty: 0.76, seed: 1, human: true }, [0.8, 0.8]); s.set = null; s.setPhase('play'); s.ball.owner = null; for (const p of s.ps) { s.resetTo(p); p.off = true; } const [p, q] = [s.ps[8], s.ps[H.near.id]]; Object.assign(p, me, { off: false }); Object.assign(q, he, { off: false }); bodies(s).collide(DT);
  check('R hiç kullanılmamış bir maçta aynı iki gövde aynı itmeyi verir', Math.abs(hyp(p.vx - me.vx, p.vz - me.vz) - got) < 1e-9, `${hyp(p.vx - me.vx, p.vz - me.vz).toFixed(2)} m/s`);
  const calm = pass(hit.card, H.near.team * 11 + H.near.idx)!; check('aynı pas, top geçince çarpan adam yok: aynı ölçü sınırda', calm.length > since && most(calm, (n) => n.all) < LEGS, `en çok ${num(most(calm, (n) => n.all))} m/s²`);
} else console.log('  yok: hiçbir pasta kimse ona çarpmadı');

// ------------------------------------------------------------------ 3. matches
console.log('\n3. MAÇLAR  (ona gelen paslarda R, top geçtikten sonra bir saniye daha)');
const others = { steps: 0, knocks: 0 };
/** somebody plays a whole match with arrows and buttons. Returns every let-by, from the press to a second after the ball is past him */
function match(seed: number, watch: (s: Sim) => void = () => {}, Game = Sim, human = true): Step[][] {
  const s = new Game({ half: 60, difficulty: [0.45, 0.76, 0.95][seed % 3], seed, human }, [0.8, 0.82]); watch(s); const eye = new Eye(s), I = newInput(), r = new Rng(seed * 3 + 1), out: Step[][] = []; let slot: BtnName | '' = '', left = 0, wait = 30, by: Pl | null = null, more = 0, down = false; s.setPhase('kickoff');
  for (let i = 0; i < 60 * 400 && s.phase !== 'full' && !s.so; i++) {
    const p = s.ctrl, b = s.ball, mine = b.owner === p, taker = s.set?.taker === p && s.phase !== 'play', gx = s.goalX(0), on = mine || taker, x = on ? gx - p.x : b.x + b.vx * 0.25 - p.x, z = on ? -p.z * 0.4 : b.z + b.vz * 0.25 - p.z;
    if (i % 10 === 0) { point(I, hyp(x, z) > 0.5 ? Math.round(Math.atan2(z, x) / DEG / 45) * 45 : null); I.sprint = Math.sin(i * 0.02) > 0; } if (--left < 0) slot = ''; if (!slot && --wait < 0) { slot = taker ? (s.set!.kind === 'penalty' ? 'shoot' : 'pass') : mine ? (hyp(gx - p.x, p.z) < 24 ? 'shoot' : r.pick(['pass', 'pass', 'pass', 'through'] as const)) : ''; if (slot) { left = r.int(3, 22); wait = left + r.int(12, 60); } }
    down = !down && b.target === p && r.chance(0.2); press(I, (k) => k === slot || (k === 'dummy' && down)); const n = eye.step(I, by); s.events.length = 0;
    const P = letting(s); if (P && P.by !== by) { by = P.by; more = 60; out.push([]); } else if (by) { if (n) out.at(-1)!.push(n); if (!P || P.past) more--; if (!more || s.phase !== 'play' || by.state !== 'move' || b.owner === by) by = null; }
    if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  }
  others.steps += eye.steps; others.knocks += eye.knocks; return out;
}
const M = Array.from({ length: 24 }, (_, m) => match(200 + m)).flat(), N = M.flat(), knocks = N.filter((n) => n.body > 0), worst = N.reduce((m, n) => (n.body > m.body ? n : m), N[0]);
/** seconds he has wanted to go and has not got away from where he stood */
const stuck = most(M, (T) => { let n = 0, m = 0; for (const t of T) { n = t.goes && t.v < 0.3 ? n + 1 : 0; m = Math.max(m, n); } return m * DT; });
check('bacak ve dönüş maçta da sınırında', M.length > 24 && most(N, (n) => n.legs) < LEGS && most(N, (n) => n.whirl) < WHIRL, `${M.length} bırakma, ${N.length} adım, ${num(most(N, (n) => n.legs))} m/s², ${num(most(N, (n) => n.whirl))} rad/s`);
check('sınırı aşan her adımda biri ona çarpmış ya da yaslanmıştır', N.every((n) => n.all < LEGS || n.body + n.lean > 0), `${N.filter((n) => n.all >= LEGS).length} adım aşar, ${knocks.length} adımda temas, en serti ${num(worst.body)} m/s² ${worst.near.team ? 'rakipten' : 'arkadaşından'}, ${worst.past ? 'top geçtikten sonra' : 'kenara çekilirken'}`);
const hard = (past: boolean) => M.filter((T) => T.some((n) => n.past === past && n.body >= LEGS)).length; console.log(`  bacak sınırını aşan çarpma: ${M.length} bırakmanın ${hard(false)} tanesinde kenara çekilirken, ${hard(true)} tanesinde top geçtikten sonra; aynı maçlarda bırakmayan oyuncularda ${others.knocks} kez, ${others.steps} adımda`);
check('gitmek isteyip çakılı kalmaz, iç içe giren gövdeler sıçramadan ayrılır', stuck < 0.2 && most([...L, ...N], (n) => n.hop) <= HOP, `en uzun ${stuck.toFixed(2)} s, bir adımda en çok ${(100 * most([...L, ...N], (n) => n.hop)).toFixed(1)} cm`);
// ------------------------------------------------------------------ 4. one man at a sprint, one of his own in his way: with goaround.ts and without it
/** the game of today without the bow: this line of ai.ts is left out while it is loaded, nothing on the disk is touched */
const CALL = 'if (play && att && plan.run) goAround(S, p, plan);', OFF = '?straight';
registerHooks({
  resolve(s, c, next) { const r = next(s, c); return c.parentURL?.endsWith(OFF) && r.url.includes('/src/game/') ? { ...r, url: r.url + OFF } : r; },
  load(url, c, next) { const r = next(url, c); if (!url.endsWith('/ai.ts' + OFF)) return r; const L = String(r.source).split(CALL); if (L.length !== 2) throw new Error(`ai.ts: bir kez bulunmalıydı: ${CALL}`); return { ...r, source: L.join('') }; },
});
const Straight: typeof Sim = (await import(`../src/game/sim.ts${OFF}`)).Sim;
/** The one in his way: where he stands and where he is off to, x along the run from the middle of the pitch, z to the side; `to` = how far the runner himself wants to go */
interface Mate { x: number; z: number; tx?: number; tz?: number; v?: [number, number]; run?: boolean; person?: boolean; to?: number }
/** 7 comes from x = -12 at 8 m/s, 8 is the mate, null = nobody there. Metres and m/s2 at worst, seconds until he is there, and his whole way */
function meetUp(Game: typeof Sim, d: 1 | -1, m: Mate | null) {
  const s = new Game({ half: 6000, difficulty: 0.76, seed: 1, human: true, seats: [0] }, [0.8, 0.8]), I = newInput(), eye = new Eye(s), put = (id: number, x: number, z: number) => Object.assign(s.ps[id], { off: false, x: x * d, z: z * d, vx: 0, vz: 0, face: (d * Math.PI) / 2 }); s.dir = [d, -d as 1 | -1]; s.set = null; s.setPhase('play'); s.now = 5; s.sinceKick = 1;
  for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx; } put(5, -40, 25).cool = 1e9; s.putBall(-40 * d, 28 * d); s.ball.owner = null; s.ball.lastTeam = 0; const p = put(7, -12, 0), q = put(8, m?.x ?? 0, m?.z ?? 0), man = m?.person ? q : put(1, -45, -28), end = m?.to ?? 25; p.vx = 8 * d; q.off = !m; if (m?.v) { q.vx = m.v[0] * d; q.vz = m.v[1] * d; }
  const out = { near: 99, hit: 0, legs: 0, whirl: 0, side: 0, t: 0, way: [] as number[] }, aim = (o: Pl, x: number, z: number, run: boolean) => { o.think = 1e9; Object.assign(s.plan[o.id], { x: x * d, z: z * d, run }); };
  for (let i = 0; i < 240 && p.x * d < Math.min(12, end - 0.8); i++) {
    aim(p, end, 0, true); if (m) aim(q, m.tx ?? m.x, m.tz ?? m.z, !!m.run); s.me.man = man; point(I, null); const n = eye.step(I, p)!; s.events.length = 0; out.t += DT; out.way.push(p.x * d, p.z * d); out.side = Math.max(out.side, Math.abs(p.z)); out.hit = Math.max(out.hit, n.body); out.legs = Math.max(out.legs, n.legs); out.whirl = Math.max(out.whirl, n.whirl); if (m) out.near = Math.min(out.near, hyp(q.x - p.x, q.z - p.z));
  } return out;
}
const MEET: [string, Mate][] = [['önünde durur', { x: 0, z: 0 }], ['önünde, 40 cm yanda', { x: 0, z: 0.4 }], ['oynanan adam önünde durur', { x: 0, z: 0, person: true }], ['karşıdan koşar', { x: 12, z: 0, tx: -25, v: [-8, 0], run: true }], ['önünden koşup geçer', { x: 0, z: -12, tz: 25, v: [0, 8], run: true }], ['aynı yöne yürür', { x: -5, z: 0, tx: 12, v: [3, 0] }]], CLEARWAY: [string, Mate][] = [['yolun 1,6 m yanında', { x: 0, z: 1.6 }], ['varacağı yerin ardında', { x: 0, z: 0, to: -1.6 }]];
console.log('\n4. DEPARDA, ÖNÜNDE ARKADAŞI  (8 m/s, 12 m öteden; eski -> yeni)\n                             en yakın m     çarpma m/s²      yana m   geç kalır s');
const ends = [1, -1] as const, free0 = ends.map((d) => meetUp(Sim, d, null)), met = MEET.map(([name, m]) => { const was = ends.map((d) => meetUp(Straight, d, m)), now = ends.map((d) => meetUp(Sim, d, m)), late = most(now, (n) => n.t) - free0[0].t; console.log(`  ${name.padEnd(26)} ${was[0].near.toFixed(2)} -> ${now[0].near.toFixed(2)}  ${num(was[0].hit).padStart(6)} -> ${num(now[0].hit).padStart(5)}   ${was[0].side.toFixed(2)} -> ${now[0].side.toFixed(2)}   ${late.toFixed(2)}`); return { was, now, late }; }), news = met.flatMap((r) => r.now);
check('kimseye çarpmadan geçer, iki kaleye de', most(news, (n) => n.hit) < LEGS && met.filter((r) => r.was[0].hit >= LEGS).length > 2, `en çok ${num(most(news, (n) => n.hit))} m/s², eskiden ${num(most(met, (r) => r.was[0].hit))}`); check('küçük bir yay, bacakla ve az gecikmeyle', most(news, (n) => n.side) < 2 && most(news, (n) => n.legs) < LEGS && most(news, (n) => n.whirl) < WHIRL && most(met, (r) => r.late) < 0.2, `en çok ${most(news, (n) => n.side).toFixed(2)} m yana, ${num(most(news, (n) => n.legs))} m/s², ${num(most(news, (n) => n.whirl))} rad/s, ${most(met, (r) => r.late).toFixed(2)} s`);
check('yolu açıksa her adımı eskisiyle aynı', CLEARWAY.every(([, m]) => ends.every((d) => { const a = meetUp(Straight, d, m).way, b = meetUp(Sim, d, m).way; return a.length > 60 && a.join() === b.join(); })), CLEARWAY.map(([n]) => n).join(', '));

// ------------------------------------------------------------------ 5. who runs into whom of his own, in whole matches
const TOUCH = 0.95, SHARE = 0.35, RUNNER = /^(koşu|depar)/;
/** what comes out of the matches of one game: crashes by what the one who runs is about; steps, speed and bent steps of the men at a sprint without the ball while their side has it; goals, shots, passes and those that got there, match by match */
const season = () => ({ crash: new Map<string, number>(), steps: 0, v: 0, bent: 0, rows: [] as number[][] }); type Season = ReturnType<typeof season>;
/** counts the men who run into one of their own harder than legs can push, once for each time */
function crashes(s: Sim, T: Season) {
  const seen = T.crash, X = bodies(s), collide = X.collide.bind(s), last = new Map<number, number>(), busy = (p: Pl) => p.off || p.leap > 0 || ['slide', 'down', 'dive', 'jump'].includes(p.state), about = (p: Pl) => { const b = s.ball, att = (b.owner?.team ?? b.lastTeam) === p.team; return s.who(p) ? 'oynanan adam' : b.owner === p ? 'toplu' : p.state !== 'move' ? 'vuruşta' : !b.owner && (b.target === p || s.inter[p.team] === p) ? 'topa giden' : att ? (s.slot[p.id]?.run ? (s.slot[p.id]!.run!.way === 'on' ? 'koşu, pasından sonra' : 'koşu, öteki') : s.plan[p.id].run ? 'depar, hücumda yerine' : 'hücumda yerinde') : 'savunmada'; };
  X.collide = (dt) => {
    if (s.phase === 'play') for (const p of s.ps) for (const q of s.ps) {
      if (p.id >= q.id || p.team !== q.team || !p.idx || busy(p) || busy(q)) continue; const dx = q.x - p.x, dz = q.z - p.z, d = hyp(dx, dz); if (d > TOUCH || d < 1e-4) continue;
      const a = (p.vx * dx + p.vz * dz) / d, c = -(q.vx * dx + q.vz * dz) / d, k = p.id * 22 + q.id; if (((a + c) * SHARE) / DT < LEGS) continue; const fresh = s.now - (last.get(k) ?? -9) > 0.5; last.set(k, s.now); if (!fresh) continue; const name = about(a > c ? p : q); seen.set(name, (seen.get(name) ?? 0) + 1);
    }
    if (s.phase === 'play') for (const p of s.ps) if (p.idx && !p.off && p.state === 'move' && RUNNER.test(about(p))) { const to = s.plan[p.id], x = to.x - p.x, z = to.z - p.z; T.steps++; T.v += hyp(p.vx, p.vz); if (hyp(x, z) > 1.5 && Math.abs(wrap(Math.atan2(p.wz, p.wx) - Math.atan2(z, x))) > 0.05) T.bent++; }
    collide(dt);
  };
}
const NOTE = ['gol biz', 'gol rakip', 'şut biz', 'şut rakip', 'pas biz', 'pas rakip', 'isabetli pas biz', 'isabetli pas rakip'], KINDS = [['bir kişiyle, 72 maç', 72, true], ['bilgisayar kendi kendine, 24 maç', 24, false]] as const;
console.log('\n5. MAÇLARDA ARKADAŞINA ÇARPANLAR, bacaktan sert  (eski -> yeni)');
for (const [name, n, human] of KINDS) {
  const [was, now] = [Straight, Sim].map((Game) => { const T = season(); for (let m = 0; m < n; m++) { let S!: Sim; match(200 + m, (s) => { S = s; crashes(s, T); }, Game, human); const { shots, pass, passOk } = S.stats; T.rows.push([...S.score, ...shots, ...pass, ...passOk]); } return T; }), hits = (T: Season) => [...T.crash].reduce((k, [name, v]) => (RUNNER.test(name) ? k + v : k), 0), a = hits(was), b = hits(now);
  console.log(`  ${name}`); for (const k of [...new Set([...was.crash.keys(), ...now.crash.keys()])].sort()) console.log(`    ${k.padEnd(26)} ${String(was.crash.get(k) ?? 0).padStart(5)} -> ${now.crash.get(k) ?? 0}`);
  for (const [i, what] of NOTE.entries()) { const D = was.rows.map((r, m) => now.rows[m][i] - r[i]), mid = D.reduce((x, v) => x + v, 0) / n, err = Math.sqrt(D.reduce((x, v) => x + (v - mid) ** 2, 0) / n / (n - 1)), avg = (T: Season) => T.rows.reduce((x, r) => x + r[i], 0) / n; console.log(`    ${what.padEnd(26)} ${avg(was).toFixed(2).padStart(5)} -> ${avg(now).toFixed(2)}  (fark ${mid.toFixed(2)} ± ${err.toFixed(2)})`); if (Math.abs(mid) > 3 * err + 0.05) check(`${what} aynı kalır`, false, 'fark şansla açıklanmaz'); }
  const pace = (T: Season) => T.v / T.steps, bent = (T: Season) => (100 * T.bent) / T.steps; check('hücumda koşan arkadaşına belirgin az çarpar', b < a * 0.65, `${a} -> ${b}`); check('koşu yavaşlamaz, yay seyrek', pace(now) > pace(was) * 0.985 && bent(now) < 6, `${pace(was).toFixed(2)} -> ${pace(now).toFixed(2)} m/s, eğilen adım %${bent(was).toFixed(1)} -> ${bent(now).toFixed(1)}`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
