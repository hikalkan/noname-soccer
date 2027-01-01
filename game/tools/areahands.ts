// node --experimental-transform-types tools/areahands.ts [matches, 24] - a keeper has hands in his own area and nowhere else [12]. What counts is where the ball is when he touches it, not where his boots are
// 1. KENAR  a loose ball rolls out of his area and he is after it at a run: what he takes in his hands stays inside until he has got rid of it, what he cannot keep in he plays with his feet
// 2. ŞUT    he has come out and somebody shoots: a boot or his body may stop it, gloves may not. With him at home every shot is step by step the one it always was
// 3. MAÇ    whole matches, machine against machine and with a person who shoots as soon as the keeper has come out
// 'önce' is the same game with the old lines in it (OLD). Metres beyond the edge, seconds. The exit code is 1 when a limit is broken
import { registerHooks } from 'node:module';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl, type SaveKind } from '../src/game/types.ts';
import { digest } from '../src/net/frames.ts';

const DT = 1 / 60, IDLE = newInput(), LEVELS = [0.45, 0.76, 0.95], MATCHES = +(process.argv[2] ?? 24), hyp = Math.hypot, T0 = Date.now(); let bad = 0;
const check = (name: string, ok: boolean, note = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); }, head = (t: string) => console.log(`\n${t}  [${((Date.now() - T0) / 1000).toFixed(0)} s]`);

// ------------------------------------------------------------------ the old rule: [file, as it is, as it was]. Whoever rewrites one of these lines hears of it here
const RULES: readonly (readonly [string, string, string])[] = [
  ['keeper.ts', 'mayUseHands(S, p, { x, z }) && mayUseHands(S, p, { x: X + Math.sin(face) * 0.34, z: Z + Math.cos(face) * 0.34 })', 'mayUseHands(S, p)'],
  ['keeper.ts', 'if (inOwnBox(S, p) && restsIn(', 'if (restsIn('],
  ['keeper.ts', 'hands = !outside(S, p, e.x, e.z)', 'hands = true'],
  ['keeper.ts', 'if (!want && outside(S, p, x, z)) return chase(S, p, sh);', ''],
  ['sim.ts', '[wx, wz] = walks(this, p)', '[wx, wz] = me ? walks(this, p) : [p.wx, p.wz]'],
];
const OLD = '?before'; registerHooks({
  resolve: (s, c, next) => { const r = next(s, c); return c.parentURL?.endsWith(OLD) && r.url.includes('/src/game/') ? { ...r, url: r.url + OLD } : r; },
  load: (url, c, next) => { const r = next(url, c); if (!url.endsWith(OLD)) return r; let source = String(r.source); for (const [file, now, was] of RULES) { if (!url.endsWith(`/${file}${OLD}`)) continue; const parts = source.split(now); if (parts.length !== 2) throw Error(`${file}: kural bulunamadı: ${now}`); source = parts.join(was); } return { ...r, source }; },
});
type Game = typeof Sim;
const NOW: Game = Sim, BEFORE = ((await import('../src/game/sim.ts' + OLD)) as { Sim: Game }).Sim;

// ------------------------------------------------------------------ what counts
/** how far (x, z) is outside the area side t defends, below 0 = inside */
const beyond = (S: Sim, t: number, x: number, z: number) => Math.max(Math.abs(x + S.dir[t] * F.HX) - F.BOXX, Math.abs(z) - F.BOXZ);
const byHand = (k: SaveKind) => k !== 'leg' && k !== 'block', /** s after which he has dropped the ball for a punt, as it is drawn (actors.ts) */ DROPS = 0.16;
/** what his hands do in this step, and how far outside */
function hands(S: Sim, g: Pl): [string, number][] {
  const b = S.ball, s = g.state === 'dive' ? g.save : null, L: [string, number][] = []; if (S.phase === 'play' && S.inHands(g) && !(g.kick?.kind === 'gkkick' && g.t >= DROPS)) L.push(['elinde', beyond(S, g.team, b.x, b.z)]); if (s && byHand(s.kind)) L.push(['uzanış', beyond(S, g.team, s.x, s.z)]);
  for (const e of S.events) if (e.e === 'save' && e.gk === g && byHand(e.kind)) L.push(['kurtarış', beyond(S, g.team, g.save!.x, g.save!.z)]); else if (e.e === 'kick' && e.p === g && e.kind === 'gkthrow') L.push(['atış', beyond(S, g.team, b.x, b.z)]); return L;
}
/** the worst of each kind */
class Worst { m = new Map<string, number>(); add(L: [string, number][]) { for (const [k, d] of L) if (d > 0) this.m.set(k, Math.max(this.m.get(k) ?? 0, d)); } get none() { return !this.m.size; } }
const tell = (W: Worst[]) => { const m = new Map<string, number[]>(); for (const w of W) for (const [k, d] of w.m) m.set(k, [...(m.get(k) ?? []), d]); return [...m].map(([k, a]) => `${k} ${a.length} kez, en çok ${Math.max(...a).toFixed(2)} m`).join('; ') || 'yok'; };
const count = <T>(a: readonly T[], f: (x: T) => unknown) => a.reduce((n, x) => n + (f(x) ? 1 : 0), 0);
const press = (I: Input, key?: BtnName) => { for (const k of BTNS) { const q = I[k], on = k === key; q.pressed = on && !q.down; q.released = !on && q.down; q.down = on; q.t = on ? q.t + DT : 0; } };

/** what has become of a scene. `path` = the match itself, step by step */
interface End { w: Worst; path: string[]; /** he had it in his hands, at his feet; he has stopped it with a boot or with his body */ held: boolean; feet: boolean; limb: boolean; goal: boolean; /** steps until he has it in his hands, and how near the edge his hands have come, below 0 = inside */ got: number; most: number }
function run(S: Sim, g: Pl, T: number, I: Input = IDLE, act?: () => void): End {
  const o: End = { w: new Worst(), path: [], held: false, feet: false, limb: false, goal: false, got: 0, most: -99 }; for (let i = 0; i < T * 60 && S.phase === 'play'; i++) {
    act?.(); S.step(DT, I); const L = hands(S, g); o.w.add(L); for (const [, m] of L) o.most = Math.max(o.most, m); o.path.push(digest(S)); if (S.ball.owner === g) if (S.inHands(g)) { o.held = true; o.got ||= i + 1; } else o.feet = true; for (const e of S.events.splice(0)) { if ((e.e === 'save' && e.gk === g && !byHand(e.kind)) || (e.e === 'block' && e.p === g)) o.limb = true; if (e.e === 'goal' && e.team !== g.team) o.goal = true; }
  } return o;
}
/** step by step the same match, to its end or for the first `n` steps */
const same = (a: End, b: End, n = Math.max(a.path.length, b.path.length)) => { for (let i = 0; i < n; i++) if (a.path[i] !== b.path[i]) return false; return true; };
/** an empty moment of play: side `team` defends the goal at x = -HX * d. `at` = metres from that goal line */
function moment(Game: Game, n: number, human: boolean) {
  const team = (n % 2) as Side, foe = (1 - team) as Side, d = n % 4 < 2 ? 1 : -1, S = new Game({ half: 6000, difficulty: LEVELS[n % 3], seed: 900 + n, human, style: STYLES[n % 5], ...(human ? { seats: [team] } : {}) }, [0.8, 0.8]); S.dir = team ? [-d, d] : [d, -d]; S.set = null; S.setPhase('play'); S.wet = (n >> 1) % 2; S.now = 5;
  for (const p of S.ps) { S.resetPl(p); [p.x, p.z] = S.anchor(p, -8 * d, 0, p.team === foe); p.face = (Math.PI / 2) * S.dir[p.team]; } S.events.length = 0; return { S, team, foe, d, g: S.gk(team), f: S.mates(foe)[9], at: (off: number) => (off - F.HX) * d };
}

// ------------------------------------------------------------------ 1. the edge
head('1. KENAR  sahipsiz top alandan dışarı yuvarlanıyor, kaleci peşinde');
{
  const N = 360, roll = (Game: Game, n: number, human: boolean) => {
    const { S, foe, d, g, f, at } = moment(Game, n, human), R = new Rng(40 + n), b = S.ball, side = n % 3 === 2 /* over the side of the area, not its front */, s = n % 8 < 4 ? 1 : -1, off = side ? R.range(3, 12) : R.range(9, 14), z = side ? s * R.range(12, 17) : R.range(-12, 12), v = R.range(3, 9), behind = R.range(2, 6), I = newInput();
    S.putBall(at(off), z); b.vx = side ? 0 : v * d; b.vz = side ? s * v : R.range(-1, 1); b.last = f; b.lastTeam = foe; g.x = at(side ? off : off - behind); g.z = side ? z - s * behind : z; f.x = at(off + 14); f.z = z * 0.6; S.sinceKick = 0.2;
    return run(S, g, 5, I, () => { I.mx = side ? 0 : d; I.mz = side ? s : 0; I.sprint = true; });      // a person holds the arrow out of the area all the time
  };
  const alike = (x: { was: End; is: End }) => x.was.got === x.is.got && same(x.was, x.is, x.was.got - 1);      // he takes it in the same step. After that the computer's keeper no longer walks up to the edge with it
  for (const human of [false, true]) {
    const L = Array.from({ length: N }, (_, n) => ({ was: roll(BEFORE, n, human), is: roll(NOW, n, human) })), was = L.map((x) => x.was), is = L.map((x) => x.is), clean = L.filter((x) => x.was.w.none && x.was.held), well = clean.filter((x) => x.was.most < -0.4);
    console.log(`  ${human ? 'kaleci insanda' : 'bilgisayar'}: elinde ${count(was, (o) => o.held)} → ${count(is, (o) => o.held)}, ayağıyla ${count(was, (o) => o.feet)} → ${count(is, (o) => o.feet)}, yediği gol ${count(was, (o) => o.goal)} → ${count(is, (o) => o.goal)} | önce dışarıda: ${tell(was.map((o) => o.w))}`);
    check('alan dışında eldiven yok', is.every((o) => o.w.none), tell(is.map((o) => o.w))); check('eski kural burada yakalanıyor', count(was, (o) => !o.w.none) > N / 20, `${count(was, (o) => !o.w.none)}/${N}`); check('top yine onun: elinde ya da ayağında', count(is, (o) => o.held || o.feet) >= count(was, (o) => o.held || o.feet) * 0.97, `${count(is, (o) => o.held || o.feet)}/${N}`);
    check('eskiden de içeride tuttuğu topu yine tutuyor', clean.length > N / 10 && clean.every((x) => x.is.held), `${count(clean, (x) => x.is.held)}/${clean.length}`); check('kenara 0.4 m kalmadan aldığı top, eline gelene dek adım adım aynı', well.length > N / 20 && well.every(alike), `${count(well, alike)}/${well.length}`);
  }
}

// ------------------------------------------------------------------ 2. the shot
head('2. ŞUT  kaleci alanının dışında, sonra evinde');
{
  const N = 600, shoot = (Game: Game, n: number, out: boolean) => {
    const { S, foe, d, g, f, at } = moment(Game, n, false), R = new Rng(70 + n), wing = !out && n % 2 > 0 /* from out there he may throw himself over his own goal line */, off = out ? R.range(16.5, 26) : wing ? R.range(0.4, 3) : R.range(1, 12), far = wing ? R.range(2, 14) : off + R.range(3, 16), z = wing ? R.range(9, 24) * (n % 4 < 2 ? 1 : -1) : R.range(-9, 9), to = wing ? R.range(-3, 3) : z * (off / far) + R.range(-2, 2) /* more or less in the way */; for (const p of S.ps) p.off = p !== g && p !== f;
    Object.assign(g, { x: at(off), z: to }); Object.assign(f, { x: at(far + 0.5), z, face: (-Math.PI / 2) * d }); S.putBall(at(far), z); S.gain(f); S.meter[foe] = n % 7 ? 0 : 1; S.startKick(f, 'shot', R.range(0.1, 1), -d, R.range(-1, 1), null); return run(S, g, 4);
  };
  for (const out of [true, false]) {
    const L = Array.from({ length: N }, (_, n) => ({ was: shoot(BEFORE, n, out), is: shoot(NOW, n, out) })), was = L.map((x) => x.was), is = L.map((x) => x.is);
    console.log(`  ${out ? 'dışarıda' : 'evinde'}: gövde ya da ayakla durdurdu ${count(was, (o) => o.limb)} → ${count(is, (o) => o.limb)}, gol ${count(was, (o) => o.goal)} → ${count(is, (o) => o.goal)} | önce dışarıda: ${tell(was.map((o) => o.w))}`);
    if (out) { check('alan dışında eldiven yok', is.every((o) => o.w.none), tell(is.map((o) => o.w))); check('eski kural burada yakalanıyor', count(was, (o) => !o.w.none) > N / 20, `${count(was, (o) => !o.w.none)}/${N}`); check('gövdesi ve ayağı serbest', count(is, (o) => o.limb) >= count(was, (o) => o.limb), `${count(is, (o) => o.limb)}`); }
    else { const clean = L.filter((x) => x.was.w.none); check('evindeki kurtarışlar adım adım aynı', clean.length > N * 0.9 && clean.every((x) => same(x.was, x.is)), `${count(clean, (x) => same(x.was, x.is))}/${clean.length}`); }
  }
}

// ------------------------------------------------------------------ 3. matches
head(`3. MAÇ  ${MATCHES} tam maç, yarısında bir insan var`);
{
  /** he runs at goal, plays it long and shoots from anywhere once the keeper has come out */
  const person = (S: Sim, I: Input, n: number, m: { key?: BtnName; left: number }) => {
    const p = S.me.man, b = S.ball, own = b.owner === p || S.set?.taker === p, gx = S.goalX(p.team), x = (own ? gx : b.x) - p.x, z = (own ? 0 : b.z) - p.z, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = l > 2;
    if (--m.left < 0) { m.key = undefined; m.left = 4; if (own && !p.idx) m.key = p.ownT > 1 + (n % 3) ? 'pass' : undefined; else if (own && (l < 24 || S.set || (l < 50 && Math.abs(gx - S.gk(1 - p.team).x) > 12))) { m.key = 'shoot'; m.left = 14 + ((n * 7) % 18); } else if (own && p.ownT > 0.4) { m.key = (['through', 'lob', 'pass'] as const)[(S.tick >> 4) % 3]; m.left = 8; } else if (!own && b.owner && b.owner.team !== p.team && l < 2.5) m.key = 'tackle'; } else if (m.left < 2) m.key = undefined; press(I, m.key);
  };
  const W: Worst[] = []; let out = 0, held = 0; for (let n = 0; n < MATCHES; n++) {
    const human = n % 2 > 0, S = new Sim({ half: 90, difficulty: LEVELS[n % 3], seed: 7336 + n, human, style: STYLES[n % 5] }, [0.8, 0.8]), I = newInput(), m = { left: 0 }, w = new Worst(); S.wet = n % 2; S.setPhase('kickoff'); W.push(w);
    for (let i = 0; i < 30000 && S.phase !== 'full' && !S.so; i++) { if (human) person(S, I, n, m); S.step(DT, I); for (const t of [0, 1]) { const g = S.gk(t); w.add(hands(S, g)); if (S.phase === 'play') { if (beyond(S, t, g.x, g.z) > 0) out++; if (S.inHands(g)) held++; } } S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal((1 - S.lastGoal) as Side); if (S.phase === 'half') S.nextHalf(); }
  }
  check('alan dışında eldiven yok', W.every((w) => w.none), tell(W)); check('kaleciler hem dışarı çıktı hem topu tuttu', MATCHES < 12 || (out > 300 && held > 1000), `dışarıda ${(out / 60).toFixed(0)} s, elinde ${(held / 60).toFixed(0)} s`);
}
console.log(`${bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
