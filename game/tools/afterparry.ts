// node tools/afterparry.ts [scenes] [matches] - the first second after a keeper has beaten a shot away: who sees it when, who goes for it, and which way they take
// 1. scenes: a man runs with the ball for a second, both sides find their men, he shoots and the keeper beats it away. Both ends, keeper of the person's side and of the rival's, KOLAY, ORTA and ZOR
// 2. the way round: a keeper on the turf between a man and the ball, and a man in the net with the ball beside the goal  3. whole matches of the computer against itself
// Everything is played twice, before and after: `before` takes what rescue.ts does about it out of that one match, from outside. Until the gloves touch the ball both are the same.
// Limits are written here on purpose, not imported from the game. The exit code is 1 when one of them is broken.
import { Rng, wrapPi } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Input, type Pl } from '../src/game/types.ts';

type Side = 0 | 1; type End = 1 | -1;
const SCENES = +(process.argv[2] ?? 400), MATCHES = +(process.argv[3] ?? 16), DT = 1 / 60, IDLE = newInput(), hyp = Math.hypot, T0 = Date.now(), LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const, SIDES: readonly Side[] = [0, 1], ENDS: readonly End[] = [1, -1];
let R = new Rng(3), bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };
const mid = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), sum = (a: number[]) => a.reduce((x, y) => x + y, 0), share = (n: number, of: number) => (100 * n) / (of || 1), pc = (n: number, of: number) => `%${share(n, of).toFixed(1)}`;
const own = (s: Sim, t: number, x: number) => F.HX + x * s.dir[t], ends = (s: Sim, t: Side, end: End) => { s.dir = (end > 0) === (t === 0) ? [1, -1] : [-1, 1]; };
/** everybody knows at once where it goes, and everybody runs straight on */
function before(s: Sim, old: boolean) { if (old) Object.assign(s.rescue, { blind: () => false, detour: () => {} }); }

/** metres from the middle of a man to the keeper as he lies there, from his knees to his head */
function toKeeper(p: Pl, g: Pl) { const m = g.clip.endsWith('_M') ? -1 : 1, hx = Math.cos(g.face) * m, hz = -Math.sin(g.face) * m, l = Math.max(-0.5, Math.min(0.75, (p.x - g.x) * hx + (p.z - g.z) * hz)); return hyp(p.x - g.x - hx * l, p.z - g.z - hz * l); }
/** on the turf, but for one who has thrown himself at somebody's feet */
const lies = (g: Pl) => g.state === 'dive' && !!g.save?.done && g.t >= g.save.land && g.lock - g.t > 0.3 && ['low', 'mid', 'top'].includes(g.save.kind);
/** he is behind the line and has just gone through the side of the net, in or out */
const torn = (p: Pl, was: number) => Math.abs(p.x) > F.HX + 0.15 && Math.abs(p.x) < F.HX + F.GD && (Math.abs(p.z) - F.GW) * (Math.abs(was) - F.GW) < 0;

/** what has become of one ball that was beaten away. t = the keeper's side; times in seconds after the gloves; pairs are defence, attack */
interface Told {
  n: number; t: Side; end: number; level: number; /** the first computer's man who goes after the ball on its new way */ seen: [number, number]; /** computer's men who turn off their way within 0.2 s, whatever for; how often the person has been given another man within 0.6 s */ jumpy: number; swaps: number;
  /** 0.6 s later it is still loose in front of goal: does somebody really go for it? */ loose: boolean; goes: [boolean, boolean]; /** computer's men who have run through the keeper on the turf, and through the netting */ over: number; net: number;
  /** who had it first, 0 = defence, 1 = attack, 2 = the keeper, 3 = nobody, it went out; when; the next shot, and whether that side has scored within three seconds */ first: 0 | 1 | 2 | 3; at: number; shot: number; goal: boolean; log: string;
}
/** looks at a match from the step in which a ball has been beaten away */
class Watch {
  r: Told; private s: Sim; private t0: number; private wish: [number, number][]; private was: number[]; private man: Pl; private jumped = new Set<number>(); private crossed = new Set<number>();
  constructor(s: Sim, t: Side, level = 0, n = 0) {
    this.s = s; this.t0 = s.now; this.man = s.ctrl; this.wish = s.ps.map((p) => [p.wx, p.wz]); this.was = s.ps.map((p) => p.z);
    this.r = { n, t, end: s.dir[t], level, seen: [9, 9], jumpy: 0, swaps: 0, loose: false, goes: [false, false], over: 0, net: 0, first: 3, at: 9, shot: 9, goal: false, log: '' };
  }
  get T() { return this.s.now - this.t0; }
  /** after every step; false = there is nothing more to see */
  step(): boolean {
    const { s, r, T } = this, b = s.ball, g = s.gk(r.t), u = 1 - r.t; if (s.phase === 'goal') { if (s.lastGoal === u) r.goal = true; return false; } if (s.phase !== 'play') return false;
    if (s.ctrl !== this.man) { this.man = s.ctrl; if (T < 0.6 && !b.owner) r.swaps++; } for (const e of s.events) if (e.e === 'kick' && b.shot?.by === e.p && e.p.team === u && r.shot > 8) r.shot = T;
    if (b.owner && r.at > 8) { r.at = T; r.first = b.owner === g ? 2 : b.owner.team === r.t ? 0 : 1; }
    for (const p of s.ps) {
      if (!p.idx || p.off || p.state !== 'move' || s.who(p)) continue; const side = p.team === r.t ? 0 : 1, [x, z] = this.wish[p.id], turned = hyp(p.wx, p.wz) > 0.5 && (hyp(x, z) < 0.3 || Math.abs(wrapPi(Math.atan2(p.wx, p.wz) - Math.atan2(x, z))) > 0.6);
      if (turned && !b.owner && T < 0.2 && !this.jumped.has(p.id)) { this.jumped.add(p.id); r.jumpy++; } if (turned && !b.owner && r.at > 8 && r.seen[side] > 8 && s.inter[p.team] === p) r.seen[side] = T;
      if (lies(g) && b.owner !== g && toKeeper(p, g) < 0.3 && !this.crossed.has(p.id) && hyp(p.vx, p.vz) > 1.5) { this.crossed.add(p.id); r.over++; } if (torn(p, this.was[p.id])) r.net++; this.was[p.id] = p.z;
    }
    if (!r.loose && T >= 0.6 && T < 0.6 + DT && !b.owner && own(s, r.t, b.x) < 20 && Math.abs(b.z) < 17) {
      const X = b.x + b.vx * 0.3, Z = b.z + b.vz * 0.3, goes = (p: Pl) => { const x = X - p.x, z = Z - p.z, l = hyp(x, z) || 1; return !!p.idx && (l < 1.2 || (l < 14 && (p.vx * x + p.vz * z) / l > 3.5)); }; r.loose = true; r.goes = [s.mates(r.t).some(goes), s.mates(u).some(goes)];
    }
    return T < 3 && !(b.owner && r.at < 8 && T > r.at + 1.5);
  }
}

/** Somebody at the keyboard: he runs to where the gloves were (`at`), 0.3 s later he has seen it and runs at the ball, and when he has it he strikes it up the pitch */
function hand(s: Sim, I: Input, T: number, at: [number, number]) {
  const c = s.ctrl, b = s.ball, has = b.owner === c, q = I.shoot, on = has && q.t < 0.2, knows = T > 0.3, x = has ? s.dir[c.team] : (knows ? b.x + b.vx * 0.3 : at[0]) - c.x, z = has ? 0 : (knows ? b.z + b.vz * 0.3 : at[1]) - c.z, l = hyp(x, z) || 1;
  q.pressed = on && !q.down; q.released = !on && q.down; q.down = on; q.t = on ? q.t + DT : 0; I.mx = x / l; I.mz = z / l; I.sprint = true;
}
/** Null when it is no parry */
function scene(n: number, t: Side, end: End, level: number, old: boolean): Told | null {
  R = new Rng(9000 + n); const s = new Sim({ half: 600, difficulty: level, seed: 100 + n, human: true }, [0.8, 0.8]), b = s.ball, u = (1 - t) as Side, g = s.gk(t), by = s.mates(u)[9]; before(s, old); ends(s, t, end); const d = s.dir[t];
  s.setPhase('play'); s.set = null; s.now = 9; s.tick = n % 5; s.wet = n & 1; const X = d * (R.range(15, 26) - F.HX), Z = R.range(-10, 10), run = newInput();
  for (const p of s.ps) { const [x, z] = s.anchor(p, X, Z, p.team === u); Object.assign(p, { x: Math.max(-F.HX + 2, Math.min(F.HX - 2, x + R.range(-2, 2))), z: z + R.range(-2, 2), face: Math.atan2(X - x, Z - z) }); }
  Object.assign(by, { x: X, z: Z, face: (-d * Math.PI) / 2 }); s.ctrl = u ? s.nearest(0, X, Z, 1) : by; s.putBall(X - d * 0.5, Z); s.gain(by); run.mx = u ? 0 : -d;
  for (let i = R.range(50, 80); i > 0; i--) { by.think = 9; s.step(DT, run); s.events.length = 0; if (b.owner !== by || s.phase !== 'play') return null; } const dist = own(s, t, b.x), from = b.z; if (dist < 7) return null;
  const to = R.range(-3.6, 3.6), v = R.range(20, 31); g.react = R.range(0.1, 0.19); by.cool = 0.5; s.putBall(b.x, from); (s as any).launch(-d * F.HX, R.range(0.15, 2.3), to, hyp(dist, to - from) / v); b.last = by; b.lastTeam = u; s.sinceKick = 0; s.turnedAt = s.now; b.shot = { by, t: 0, on: false, fine: false, dist, pen: false }; s.lastShot = { by, t: s.now };
  for (let i = 0; i < 120; i++) { s.step(DT, IDLE); const e = s.events.find((e) => e.e === 'save'); s.events.length = 0; if (e?.e === 'save') { if (e.caught) return null; break; } if (b.owner || s.phase !== 'play' || i === 119) return null; }
  const w = new Watch(s, t, level, n), I = newInput(), at: [number, number] = [b.x, b.z]; for (let on = true; on; ) { hand(s, I, w.T, at); s.step(DT, I); on = w.step(); s.events.length = 0; } w.r.log = [s.rng.s, b.x, b.z, w.r.at, w.r.shot].join(); return w.r;
}
const count = (a: Told[], f: (r: Told) => boolean) => a.filter(f).length, times = (a: Told[], k: Side) => a.map((r) => r.seen[k]).filter((x) => x < 9), shots = (a: Told[]) => a.map((r) => r.shot).filter((x) => x < 9);
const line = (name: string, a: Told[]) => {
  const L = a.filter((r) => r.loose), f = (k: number) => pc(count(a, (r) => r.first === k), a.length), S = (k: Side) => `${mid(times(a, k), 0.1).toFixed(2)}/${mid(times(a, k)).toFixed(2)}`, go = (k: Side) => pc(count(L, (r) => r.goes[k]), L.length);
  console.log(`  ${name.padEnd(28)} ${String(a.length).padStart(4)} çelme | topa döner sav ${S(0)} hüc ${S(1)} s, ilk 0.2 s'de dönen ${mean(a.map((r) => r.jumpy)).toFixed(2)} | 0.6 s'de boşta ${L.length}: giden sav ${go(0)} hüc ${go(1)} | ilk alan sav ${f(0)} hüc ${f(1)} kaleci ${f(2)} dışarı ${f(3)}, ${mid(a.map((r) => r.at).filter((x) => x < 9)).toFixed(2)} s | şut ${shots(a).length}, en erken ${Math.min(9, ...shots(a)).toFixed(2)} s, gol ${count(a, (r) => r.goal)} | kaleciden geçen ${sum(a.map((r) => r.over))}, ağdan ${sum(a.map((r) => r.net))}`);
};

console.log('1. Sahneler');
{
  const play = (old: boolean) => LEVELS.flatMap(([, level], k) => SIDES.flatMap((t) => ENDS.flatMap((end) => Array.from({ length: SCENES }, (_, n) => scene(n + (2 * k + t) * SCENES, t, end, level, old)).filter((r) => r !== null)))), A = play(true), B = play(false);
  const both = (name: string, fit: (r: Told) => boolean) => { line(`${name}, önce`, A.filter(fit)); line(`${name}, sonra`, B.filter(fit)); }; both('hepsi', () => true); for (const [name, l] of LEVELS) for (const t of SIDES) both(`${name} ${t ? 'rakip' : 'insan'} kalesi`, (r) => r.level === l && r.t === t); for (const e of ENDS) both(e > 0 ? 'sol kale' : 'sağ kale', (r) => r.end === e);
  const groups = LEVELS.flatMap(([name, l]) => SIDES.flatMap((t) => SIDES.map((k) => ({ name: `${name} ${t ? 'rakip' : 'insan'} kalesi ${k ? 'hücum' : 'savunma'}`, T: times(B.filter((r) => r.level === l && r.t === t), k) })))), early = groups.reduce((m, x) => (mid(x.T, 0.1) < mid(m.T, 0.1) ? x : m)), late = groups.reduce((m, x) => (mid(x.T) > mid(m.T) ? x : m)), L = B.filter((r) => r.loose), N = A.length, first = (a: Told[], k: number) => share(count(a, (r) => r.first === k), a.length), gol = (a: Told[]) => share(count(a, (r) => r.goal), a.length);
  ok('eldivene kadar aynı maç', N === B.length && A.every((r, i) => r.n === B[i].n && r.t === B[i].t && r.end === B[i].end), `${N} çelme`);
  ok('kimse topun yolunu görmeden ona dönmez', mid(early.T, 0.1) > 0.2, `en erken onda bir ${mid(early.T, 0.1).toFixed(2)} s (${early.name}), önce ${Math.min(mid(times(A, 0), 0.1), mid(times(A, 1), 0.1)).toFixed(2)} s`); ok('ama kısa sürede döner', mid(late.T) < 0.55, `en geç grup ${mid(late.T).toFixed(2)} s (${late.name})`);
  ok('temasla birlikte dönen adam yarıdan aza iner', mean(B.map((r) => r.jumpy)) < 0.5 * mean(A.map((r) => r.jumpy)), `${mean(A.map((r) => r.jumpy)).toFixed(2)} → ${mean(B.map((r) => r.jumpy)).toFixed(2)}`);
  ok('boştaki topa iki taraftan da biri gider', SIDES.every((k) => share(count(L, (r) => r.goes[k]), L.length) > 88) && count(L, (r) => !r.goes[0] && !r.goes[1]) <= 0.01 * L.length, `savunma ${pc(count(L, (r) => r.goes[0]), L.length)}, hücum ${pc(count(L, (r) => r.goes[1]), L.length)}, kimsenin gitmediği ${count(L, (r) => !r.goes[0] && !r.goes[1])}/${L.length}`);
  ok('anında şut yok', Math.min(9, ...shots(B)) > 0.3 && count(B, (r) => r.shot < 0.5) <= count(A, (r) => r.shot < 0.5), `en erken ${Math.min(9, ...shots(A)).toFixed(2)} → ${Math.min(9, ...shots(B)).toFixed(2)} s, 0.5 s'den önce ${count(A, (r) => r.shot < 0.5)} → ${count(B, (r) => r.shot < 0.5)}`);
  ok('ne hücuma ne savunmaya avantaj', [0, 1].every((k) => Math.abs(first(A, k) - first(B, k)) < 4) && Math.abs(gol(A) - gol(B)) < 2.5, `ilk alan savunma ${first(A, 0).toFixed(1)} → ${first(B, 0).toFixed(1)}, hücum ${first(A, 1).toFixed(1)} → ${first(B, 1).toFixed(1)}; üç saniyede gol %${gol(A).toFixed(1)} → %${gol(B).toFixed(1)}`);
  ok('iki kalede aynı', Math.abs(first(B.filter((r) => r.end > 0), 1) - first(B.filter((r) => r.end < 0), 1)) < 6 && Math.abs(gol(B.filter((r) => r.end > 0)) - gol(B.filter((r) => r.end < 0))) < 6, `hücum ${first(B.filter((r) => r.end > 0), 1).toFixed(1)} ve ${first(B.filter((r) => r.end < 0), 1).toFixed(1)}, gol %${gol(B.filter((r) => r.end > 0)).toFixed(1)} ve %${gol(B.filter((r) => r.end < 0)).toFixed(1)}`);
  ok('yerdeki kalecinin ve ağın içinden geçen azalır', sum(B.map((r) => r.over)) <= 0.5 * sum(A.map((r) => r.over)) && sum(B.map((r) => r.net)) <= Math.max(2, sum(A.map((r) => r.net))), `kaleci ${sum(A.map((r) => r.over))} → ${sum(B.map((r) => r.over))}, ağ ${sum(A.map((r) => r.net))} → ${sum(B.map((r) => r.net))}`);
  ok('kişinin adamı daha sık değişmez', mean(B.map((r) => r.swaps)) < mean(A.map((r) => r.swaps)) + 0.05, `${mean(A.map((r) => r.swaps)).toFixed(2)} → ${mean(B.map((r) => r.swaps)).toFixed(2)}`);
  const some = B.filter((_, i) => i % 40 === 0); ok('aynı tohum, aynı sahne', some.every((r) => scene(r.n, r.t, r.end as End, r.level, false)?.log === r.log), `${some.length} sahne`);
}

console.log('\n2. Etrafından');
{
  /** one man, the ball on the other side of something. How near he has come to the keeper, how often he went through the net, and when he had the ball */
  const way = (net: boolean, n: number, old: boolean) => {
    R = new Rng(400 + n); const t = (n & 1) as Side, s = new Sim({ half: 600, difficulty: 0.76, seed: 50 + n, human: false }, [0.8, 0.8]), g = s.gk(t), p = s.mates(n & 4 ? t : 1 - t)[n & 4 ? 3 : 9], k = n & 8 ? 1 : -1, b = s.ball; before(s, old); ends(s, t, n & 2 ? 1 : -1); const d = s.dir[t], put = (q: Pl, u: number, z: number) => Object.assign(q, { x: d * (u - F.HX), z: z * k });
    s.setPhase('play'); s.set = null; s.now = 9; s.tick = 4; for (const q of s.ps) q.off = q !== p && (net || q !== g); if (net) { put(p, R.range(-1.6, -0.6), R.range(2, 3.3)); s.putBall(d * (R.range(0.8, 2) - F.HX), k * R.range(5.5, 7.5)); }
    else { put(g, 3, 0); g.face = 0; s.setState(g, 'dive', n & 16 ? 'gk_midx_M' : 'gk_midx'); g.t = 0.4; g.lock = 1.7; g.save = { kind: 'mid', side: 1, hit: 0.1, x: g.x, y: 1, z: g.z, x0: g.x, z0: g.z, px: g.x, pz: g.z, land: 0.3, out: 'parry', done: true, shot: true }; put(p, 3 + R.range(-0.8, 0.8), -5); p.vz = 5 * k; s.putBall(d * (3 + R.range(-0.8, 0.8) - F.HX), k * 4); }
    p.face = Math.atan2(b.x - p.x, b.z - p.z); b.last = g; b.lastTeam = t; b.vz = k; s.turnedAt = 8.4; s.sinceKick = 1; s.lastShot = { by: s.ps.find((q) => q.team !== t && q.idx === 5)!, t: 8 }; let near = 9, torn1 = 0, at = 9;
    for (let i = 0; i < 180 && at > 8 && s.phase === 'play'; i++) { const was = p.z; s.step(DT, IDLE); s.events.length = 0; if (!net && lies(g)) near = Math.min(near, toKeeper(p, g)); if (torn(p, was)) torn1++; if (b.owner === p) at = (i + 1) * DT; } return { near, torn: torn1, at };
  };
  const all = (net: boolean, old: boolean) => Array.from({ length: 64 }, (_, n) => way(net, n, old)), [K0, K1, N0, N1] = [all(false, true), all(false, false), all(true, true), all(true, false)], slow = (a: { at: number }[]) => mid(a.map((x) => x.at));
  ok('yerdeki kalecinin üzerinden değil, yanından geçer', K1.every((x) => x.near > 0.3), `en yakın ${Math.min(...K0.map((x) => x.near)).toFixed(2)} → ${Math.min(...K1.map((x) => x.near)).toFixed(2)} m; içinden geçen ${K0.filter((x) => x.near < 0.3).length} → ${K1.filter((x) => x.near < 0.3).length}/64`); ok('ve topa yine ulaşır', K1.every((x) => x.at < 3) && slow(K1) < slow(K0) + 0.4, `${slow(K0).toFixed(2)} → ${slow(K1).toFixed(2)} s`);
  ok('kaleden ağın içinden değil ağzından çıkar', N1.every((x) => !x.torn), `ağdan geçen ${N0.filter((x) => x.torn).length} → ${N1.filter((x) => x.torn).length}/64`); ok('ve topa yine ulaşır', N1.every((x) => x.at < 3), `${slow(N0).toFixed(2)} → ${slow(N1).toFixed(2)} s`);
}

console.log(`\n3. Maçlar (${MATCHES})`);
{
  const play = (old: boolean) => {
    const T: Told[] = []; let goals = 0, struck = 0; for (let m = 0; m < MATCHES; m++) {
      const s = new Sim({ half: 100, difficulty: LEVELS[m % 3][1], seed: 6100 + m, human: false }, [0.8, 0.8]); before(s, old); s.setPhase('kickoff'); let w: Watch | null = null;
      for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) {
        s.step(DT, IDLE); if (w && !w.step()) { T.push(w.r); w = null; } for (const e of s.events) { if (e.e === 'save' && !e.caught && e.by) { if (w) T.push(w.r); w = new Watch(s, e.gk.team); } if (e.e === 'kick' && s.ball.shot?.by === e.p) struck++; if (e.e === 'goal') goals++; }
        s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
      }
    } line(old ? 'önce' : 'sonra', T); return { T, goals, struck };
  }, A = play(true), B = play(false);
  ok('gol sayısı aynı düzeyde', Math.abs(A.goals - B.goals) < 2.5 * Math.sqrt(A.goals + B.goals), `${A.struck} şut ${A.goals} gol → ${B.struck} şut ${B.goals} gol`); ok('çelinen top gol kapısı değildir', count(B.T, (r) => r.goal) < 0.12 * B.goals, `${count(A.T, (r) => r.goal)} → ${count(B.T, (r) => r.goal)}`);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
