// node tools/blockcarry.ts [matches] - a man with the ball at his foot comes to a rival who has thrown himself in front of a shot (state 'block') and has not got his legs together yet: does the ball go round them or through them?
// 1. staged: both teams, both directions, one person and two, jog and sprint, near and far, left and right of him, straight on and with a turn, early and late in his lunge
// 2. whole matches of the computer: the same as before to the last bit until somebody really comes to such a man with the ball, and what it does to the match from there on
// "Before" is the source as it is, only that the foot takes the ball to where it wants it whoever stands there (WAS): nothing is written to disk. The exit code is 1 when something is wrong.
import { registerHooks } from 'node:module';
import type { Config, Sim } from '../src/game/sim.ts';
import type { Input, Pl } from '../src/game/types.ts';

/** in src/game/dribble.ts: what stands there now, and what stood there before */
const WAS = ['const [x, z] = spot(S, o, ahead, lat); S.fetch(o, x, z, ', 'const s = Math.sin(D.h), c = Math.cos(D.h); S.fetch(o, o.x + s * ahead + c * lat, o.z + c * ahead - s * lat, '] as const, OLD = '?before';
registerHooks({
  resolve(what, ctx, next) { const r = next(what, ctx); return what.startsWith('.') && ctx.parentURL?.endsWith(OLD) && !r.url.endsWith(OLD) ? { ...r, url: r.url + OLD } : r; },
  load(url, ctx, next) {
    const r = next(url, ctx); if (!url.endsWith(`/dribble.ts${OLD}`)) return r; const source = String(r.source).replaceAll('\r\n', '\n');
    if (source.split(WAS[0]).length !== 2) throw new Error(`${url}: bir kez bulunmalıydı: ${WAS[0]}`); return { ...r, source: source.replace(WAS[0], () => WAS[1]) };
  },
});
interface World { Sim: typeof Sim; newInput: () => Input; STYLES: Config['style'][] }
const world = async (tag: string): Promise<World> => ({ ...(await import(`../src/game/sim.ts${tag}`)), ...(await import(`../src/game/types.ts${tag}`)), ...(await import(`../src/game/styles.ts${tag}`)) });
const before = await world(OLD), now = await world('');

const DT = 1 / 60, hyp = Math.hypot;
/** measured here on purpose and not taken from the game */
const LIMIT = {
  /** m, middle to middle: a ball this near is in him, not beside him */ BODY: 0.24, /** no foot moves the ball further in one step, seen from the man */ FOOT: 0.2,
  /** share of the scenes in which the ball may be lost more often than before, and of those that cannot be set up */ LOST: 0.01, SPOILT: 0.05,
};
interface Spot { x: number; z: number }
const at = ({ x, z }: Spot): Spot => ({ x, z }), minus = (a: Spot, b: Spot): Spot => ({ x: a.x - b.x, z: a.z - b.z }), size = (a: Spot) => hyp(a.x, a.z);
/** how near the way from a to b comes to the origin */
function nearest(a: Spot, b: Spot) { const d = minus(b, a), l = d.x * d.x + d.z * d.z, u = l ? Math.max(0, Math.min(1, -(a.x * d.x + a.z * d.z) / l)) : 0; return hyp(a.x + d.x * u, a.z + d.z * u); }
let bad = 0; const check = (ok: boolean, text: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${text}`); };

// ------------------------------------------------------------------ staged
/** The rival lies `gap` metres in front of the ball and `aside` beside its way, `age` seconds into his lunge; `turn` = eighths of a circle by which the arrow goes over in that moment. All of it as seen by the man who runs */
interface Scene { seed: number; team: 0 | 1; way: 1 | -1; two: boolean; sprint: boolean; gap: number; aside: number; turn: number; age: number; clip: 'block' | 'block_M' }
const label = (c: Scene) => `takım ${c.team + 1} ${c.way > 0 ? '→' : '←'} ${c.two ? 'iki kişi' : 'tek kişi'} ${c.sprint ? 'depar' : 'koşu'}, rakip topun ${c.gap} m önünde ${c.aside} yanında, ${c.clip} ${c.age}. sn, dönüş ${c.turn * 45}°, tohum ${c.seed}`;
interface Seen { /** the ball to the middle of him: led by the foot, and while it rolls by itself */ led: number; loose: number; /** the furthest a foot has moved it in one step */ foot: number; lost: '' | 'fair' | 'odd'; /** every number that counts, step by step */ film: number[] }

/** null = the ball was not at his foot when the rival was to be put there */
function play(w: World, c: Scene): Seen | null {
  const k = c.way, s = new w.Sim({ half: 6000, difficulty: 0.76, seed: c.seed, human: true, seats: c.two ? [0, 1] : [c.team] }), b = s.ball, I = s.people.all.map(() => w.newInput()), me = I[s.people.all.findIndex((h) => h.team === c.team)];
  s.dir = c.team ? [-k, k] : [k, -k]; s.set = null; s.setPhase('play'); s.now = 10; for (const p of s.ps) { s.resetTo(p); p.off = !!p.idx; p.x = s.dir[p.team] * -49; p.z = 0; }
  const put = (p: Pl, x: number, z: number, vx: number): Pl => Object.assign(p, { off: false, x: x * k, z: z * k, vx: vx * k, face: Math.atan2(k, 0), juke: -2 }), arrow = (a: number) => { me.mx = Math.cos(a) * k; me.mz = Math.sin(a) * k; };
  const p = put(s.ps[c.team * 11 + 9], -22, 4, 6), q = put(s.ps[(1 - c.team) * 11 + 3], -44, -10, 0) /* far behind him until he is needed */; for (const h of s.people.all) h.man = h.team === c.team ? p : q;
  s.putBall(p.x + 0.55 * k, p.z); b.vx = p.vx; s.gain(p); s.sinceKick = 1; p.ownT = 1; me.sprint = c.sprint; arrow(0);
  for (let n = 0; n < 24 || (s.dr.free && n < 180); n++) s.step(DT, I); s.events.length = 0; if (b.owner !== p || p.state !== 'move' || s.dr.free) return null;

  s.resetTo(q); Object.assign(q, { x: b.x + c.gap * k, z: b.z + c.aside * k, face: Math.atan2(-k, 0) }); s.setState(q, 'block', c.clip); Object.assign(q, { t: c.age, lock: 1.02, aim: q.face, jx: 0, jz: 0, slideHit: false }); arrow((c.turn * Math.PI) / 4);
  const r: Seen = { led: 9, loose: 9, foot: 0, lost: '', film: [] };
  for (let t = 0; t < 60; t++) {
    const B = at(b), P = at(p), Q = at(q), lies = q.state === 'block'; s.step(DT, I); const ev = s.events.splice(0); r.film.push(b.x, b.y, b.z, p.x, p.z, q.x, q.z, s.rng.s);
    if (b.owner !== p) { r.lost = b.owner === q || p.state === 'down' || ev.some((e) => e.e === 'clash' || e.e === 'tackle' || e.e === 'foul' || ((e.e === 'steal' || e.e === 'touch') && e.p === q)) ? 'fair' : 'odd'; break; }
    if (!lies || q.state !== 'block') continue; const d = nearest(minus(B, Q), minus(b, q)); if (s.dr.free) { r.loose = Math.min(r.loose, d); continue; } r.led = Math.min(r.led, d); r.foot = Math.max(r.foot, size(minus(minus(b, B), minus(p, P))));
  }
  return r;
}

const scenes: Scene[] = [];
for (const team of [0, 1] as const) for (const way of [1, -1] as const) { let i = 0 /* the same scenes for all four */; for (const sprint of [false, true]) for (const gap of [0.6, 1.2, 2]) for (const aside of [-0.5, -0.2, 0.05, 0.2, 0.5]) for (const turn of [0, 1, -1]) for (const age of [0.02, 0.2, 0.45]) { scenes.push({ seed: 7000 + i, team, way, two: !!(i & 1), sprint, gap, aside, turn, age, clip: i & 2 ? 'block' : 'block_M' }); i++; } }
const all = scenes.flatMap((c) => { const a = play(before, c), b = play(now, c); return a && b ? [{ c, a, b, twice: play(now, c)! }] : []; }), n = all.length;
const count = (f: (r: Seen) => boolean) => [all.filter(({ a }) => f(a)).length, all.filter(({ b }) => f(b)).length] as const, far = (f: (r: Seen) => number) => all.reduce((m, { b }) => Math.max(m, f(b)), 0);
const through = count((r) => r.led < LIMIT.BODY), loose = count((r) => r.loose < LIMIT.BODY), lost = count((r) => !!r.lost), odd = count((r) => r.lost === 'odd'), foot = far((r) => r.foot);
console.log(`1. AYAKTAKİ TOP, ŞUTUN ÖNÜNE ATLAMIŞ RAKİP  (${n} sahne, önce → şimdi)`);
check(scenes.length - n <= scenes.length * LIMIT.SPOILT, `kurulamayan sahne ${scenes.length - n}/${scenes.length}`);
check(through[0] > 0, `sahneler sorunu gerçekten kuruyor: önceki kodda ayağın sürdüğü top ${through[0]} sahnede rakibin içinden geçiyor`);
check(!through[1], `ayağın sürdüğü top rakibin içinden geçti: ${through[0]} → ${through[1]}`); for (const { c, b } of all.filter(({ b }) => b.led < LIMIT.BODY).slice(0, 12)) console.log(`         ortasına ${b.led.toFixed(2)} m | ${label(c)}`);
check(loose[1] <= loose[0], `kendi yuvarlanan top rakibin içinden geçti: ${loose[0]} → ${loose[1]}`);
check(foot <= LIMIT.FOOT, `ayak topu bir adımda en çok ${foot.toFixed(3)} m taşıdı`);
check(lost[1] <= lost[0] + n * LIMIT.LOST, `ilk saniyede kaybedilen top: ${lost[0]} → ${lost[1]}`);
check(odd[1] <= odd[0], `kimse dokunmadan kaybedilen top: ${odd[0]} → ${odd[1]}`); for (const { c } of all.filter(({ a, b }) => b.lost === 'odd' && a.lost !== 'odd').slice(0, 12)) console.log(`         ${label(c)}`);
check(all.every(({ b, twice }) => b.film.length === twice.film.length && b.film.every((v, i) => Object.is(v, twice.film[i]))), 'aynı sahne iki kez: son bitine kadar aynı');
const share = (name: string, f: (c: Scene) => boolean) => { const own = all.filter(({ c }) => f(c)); return `${name} ${own.filter(({ a }) => a.lost).length} → ${own.filter(({ b }) => b.lost).length} / ${own.length}`; };
console.log(`       kayıplar: ${[share('takım 1', (c) => !c.team), share('takım 2', (c) => !!c.team), share('sağa', (c) => c.way > 0), share('sola', (c) => c.way < 0), share('tek kişi', (c) => !c.two), share('iki kişi', (c) => c.two)].join(', ')}`);

// ------------------------------------------------------------------ whole matches
const N = Math.max(1, +(process.argv[2] ?? 12)), MOST = 60000, KINDS = ['topla blokçunun içinden', 'topla ayak uzatanın içinden', 'topla başkasının içinden', 'yuvarlanan top birinin içinden', 'top kapma', 'gol', 'şut'] as const;
function match(w: World, m: number) {
  const s = new w.Sim({ half: 90, difficulty: 0.76, seed: 700 + m, human: false, style: w.STYLES[m % w.STYLES.length] }), I = w.newInput(), seen = KINDS.map(() => 0); s.setPhase('kickoff');
  return { s, seen, step() {
    if (s.phase === 'full') return; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    const b = s.ball, o = b.owner, B = at(b), Q = s.ps.map(at); s.step(DT, I); for (const e of s.events.splice(0)) if (e.e === 'steal') seen[4]++; else if (e.e === 'goal') seen[5]++; seen[6] = s.stats.shots[0] + s.stats.shots[1];
    if (!o || b.owner !== o || o.state !== 'move' || s.phase !== 'play' || b.y >= 1.2) return;
    for (const q of s.ps) { if (q.team === o.team || q.off || q.state === 'down') continue; const from = minus(B, Q[q.id]); if (size(from) >= LIMIT.BODY && nearest(from, minus(b, q)) < LIMIT.BODY) seen[s.dr.free ? 3 : q.state === 'block' ? 0 : q.state === 'charge' ? 1 : 2]++; }
  } };
}
/** a man on the ball with such a rival within reach of it */
const meets = (s: Sim) => { const o = s.ball.owner; return !!o && s.ps.some((q) => q.team !== o.team && !q.off && q.state === 'block' && size(minus(q, o)) < 3.2); };
const twins = (a: Sim, b: Sim) => a.rng.s === b.rng.s && Object.is(a.ball.x, b.ball.x) && Object.is(a.ball.y, b.ball.y) && Object.is(a.ball.z, b.ball.z) && a.ps.every((p, i) => Object.is(p.x, b.ps[i].x) && Object.is(p.z, b.ps[i].z) && p.state === b.ps[i].state);
const sums = [KINDS.map(() => 0), KINDS.map(() => 0)]; let same = 0, strange = 0;
for (let m = 0; m < N; m++) {
  const a = match(before, m), b = match(now, m); let one = true; for (let t = 0; t < MOST && (a.s.phase !== 'full' || b.s.phase !== 'full'); t++) { const met = one && meets(b.s); a.step(); b.step(); if (one && !twins(a.s, b.s)) { one = false; if (!met && !meets(b.s)) { strange++; console.log(`         maç ${700 + m}, ${t}. adım: yakında blokçu yokken ayrıldı`); } } }
  if (one) same++; a.seen.forEach((v, i) => { sums[0][i] += v; }); b.seen.forEach((v, i) => { sums[1][i] += v; });
}
console.log(`\n2. BÜTÜN MAÇLAR  (${N} maç, bilgisayar kendi kendine)`); check(!strange, `topla koşanın yanında blokçu yokken her şey eskisiyle son bitine kadar aynı; baştan sona aynı kalan maç ${same}/${N}`);
console.log(`       önce → şimdi (bilgi, sınır yok): ${KINDS.map((k, i) => `${k} ${sums[0][i]} → ${sums[1][i]}`).join(', ')}`);
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ TAMAM'); process.exitCode = bad ? 1 : 0;
