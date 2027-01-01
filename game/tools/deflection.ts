// node tools/deflection.ts [matches] - what becomes of a hard shot when somebody of the other side is in its way
// 1. laboratory: one ball, one man, thousands of times. Where it meets him decides which way it goes and what is left of its pace
// 2. both goals, both sides: the same contact turned round is the same contact
// 3. what follows: the corner, the goal and whose it is, a second man, the shooter who gets it back
// 4. real shots past a real defender at a real keeper: how much danger there is in it
// 5. the picture: is there a leg or a body where the ball turns?
// 6. matches
// Every limit is measured here on purpose, not imported from the game; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Ledger } from '../src/game/ledger.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Ev, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const MATCHES = +(process.argv[2] ?? 48), DT = 1 / 60, DEG = 180 / Math.PI, IDLE = newInput(), hyp = Math.hypot, W: any = globalThis, T0 = performance.now();
let bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };
const pc = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) : '0') + '%', mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const at = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

type V = [number, number, number];

// ------------------------------------------------------------------ one ball, one man
/** Everything is seen along the shot: `off` = metres the ball passes beside the middle of him, + = on the left of the shot. `turned` = degrees he is turned away from facing it, `run` = m/s he runs towards the left of the shot.
 *  `lunge` = he has thrown himself in front of it, with the leg on that side: 1 = left of the shot, -1 = right */
interface Case { n: number; off: number; y: number; v: number; turned?: number; run?: number; lunge?: 1 | -1; team?: 0 | 1; room?: number; hot?: boolean }
interface Lab { S: Sim; me: Pl; man: Pl; gk: Pl; d: number }
/** `turn` = degrees, + = towards the side of him the ball has met; `keep` = share of its pace; `up` = m/s; `jump` = metres it has moved in that step beyond what its pace allows */
interface Hit extends Lab { c: Case; /** `Case.off` as it really was: he has moved meanwhile */ off: number; turn: number; keep: number; up: number; alive: boolean; from: V; to: V; at: V; jump: number }

function stage(c: Case): Lab {
  const team = c.team ?? 0, S = new Sim({ half: 600, difficulty: 0.76, seed: 100 + c.n, human: false }, [0.8, 0.8]), me = S.mates(team)[9], man = S.ps[(1 - team) * 11 + 3], gk = S.gk(1 - team), d = S.dir[team], b = S.ball;
  for (const p of S.ps) p.off = p !== me && p !== man;
  S.setPhase('play'); S.set = null; S.now = 3; S.tick = 4;
  const X = d * (F.HX - (c.room ?? 12)), left = -d, back = Math.atan2(-d, 0);      // seen along the shot, left is -z when it goes towards +x
  Object.assign(man, { x: X, z: 0, face: back + (c.turned ?? 0) / DEG, vx: 0, vz: left * (c.run ?? 0), wx: 0, wz: 0, ph: 0 });
  if (c.lunge) { const own = -c.lunge; /* face to face with it his left is its right */ S.setState(man, 'block', own > 0 ? 'block' : 'block_M'); man.t = 0.12; Object.assign(man, { lock: 1.02, aim: back, face: back, jx: 0, jz: left * (c.run ?? 0), slideHit: false }); }
  Object.assign(me, { x: X - d * 5.6, z: left * c.off, face: Math.atan2(d, 0), cool: 0.42 });
  const T = 3.2 / c.v; man.z -= man.vz * T; S.putBall(X - d * 3.2, left * c.off); (S as any).launch(X, c.y, left * c.off, T); b.curl = b.lift = 0;
  b.last = me; b.lastTeam = me.team; b.hot = c.hot ? 1 : 0; b.shot = { by: me, t: 0.1, on: false, fine: false, dist: 20, pen: false }; S.lastShot = { by: me, t: S.now }; S.sinceKick = 0.2; S.events.length = 0;
  return { S, me, man, gk, d };
}
/** the step in which it meets him */
function meet(c: Case): Hit | null {
  const L = stage(c), { S, man, d } = L, b = S.ball;
  for (let i = 0; i < 20; i++) {
    const was = { ...b }; S.step(DT, IDLE);
    if (!S.events.some((e) => e.e === 'block' && e.p === man)) { S.events.length = 0; continue; }
    const from: V = [was.vx, was.vy, was.vz], to: V = [b.vx, b.vy, b.vz], v0 = hyp(...from), off = -d * (b.z - man.z), side = Math.sign(off) || 1, a = wrap(Math.atan2(to[0], to[2]) - Math.atan2(from[0], from[2]));
    return { ...L, c, off, from, to, at: [b.x, b.y, b.z], turn: a * DEG * side, keep: hyp(...to) / v0, up: b.vy, alive: !!b.shot, jump: hyp(b.x - was.x, b.y - was.y, b.z - was.z) - v0 * DT };
  }
  return null;
}
const D = new Rng(31), many = (n: number, f: (i: number) => Case) => Array.from({ length: n }, (_, i) => meet(f(i))).filter((h): h is Hit => !!h);

console.log('1. Temas laboratuvarı');
const BANDS: [number, number][] = [[0, 0.1], [0.1, 0.2], [0.2, 0.3], [0.3, 0.4], [0.4, 0.5], [0.5, 0.65], [0.65, 0.85]], band = (H: Hit[], [a, b]: [number, number]) => H.filter((h) => Math.abs(h.off) >= a && Math.abs(h.off) < b);
const show = (name: string, H: Hit[]) => console.log(`  ${name.padEnd(24)} ${BANDS.map((r) => { const h = band(H, r); return h.length < 8 ? '      -       ' : `${mean(h.map((x) => Math.abs(x.turn))).toFixed(0).padStart(4)}° ${mean(h.map((x) => x.keep)).toFixed(2)}x${pc(h.filter((x) => x.alive).length, h.length).replace(/\.\d/, '').padStart(4)}`; }).join(' |')}`);
{
  const N = 1500, any = () => ({ off: D.range(-0.62, 0.62), y: D.next() < 0.6 ? D.range(0.125, 0.55) : D.range(0.55, 1.4), v: D.range(17, 32) });
  const front = many(N, (n) => ({ n, ...any(), turned: D.range(-20, 20) })), flank = many(N, (n) => ({ n: n + N, ...any(), turned: (n & 1 ? 1 : -1) * D.range(70, 110) })), lunge = many(N, (n) => ({ n: n + 2 * N, ...any(), off: D.range(-0.85, 0.85), lunge: n & 1 ? 1 : -1 })), all = [...front, ...flank, ...lunge];
  console.log(`  topun geçtiği yer         ${BANDS.map(([a, b]) => `${(a * 100).toFixed(0)}-${(b * 100).toFixed(0)} cm`.padStart(15)).join(' |')}   (ortalama dönüş, kalan hız, hâlâ şut)`);
  show('önden', front); show('yandan', flank); show('siper, bacağın olduğu yan', lunge.filter((h) => h.off * h.c.lunge! > 0)); show('siper, öteki yan', lunge.filter((h) => h.off * h.c.lunge! < 0));
  const full = band(front, [0, 0.1]), edge = band(front, [0.38, 0.66]), most = Math.max(...all.map((h) => h.keep)), jump = Math.max(...all.map((h) => h.jump)), sided = [...front, ...flank].filter((h) => Math.abs(h.off) > 0.3);
  ok('ortasına gelen geri döner, ileri geçmez', mean(full.map((h) => Math.abs(h.turn))) > 130 && full.filter((h) => Math.abs(h.turn) < 60).length < full.length * 0.02, `ortalama ${mean(full.map((h) => Math.abs(h.turn))).toFixed(0)}°, ${full.length} temas`);
  ok('kıyısından geçen yoluna devam eder, az döner', mean(edge.map((h) => Math.abs(h.turn))) < 40, `ortalama ${mean(edge.map((h) => Math.abs(h.turn))).toFixed(0)}°, ${edge.length} temas`);
  ok('çarptığı yana gider, vücudun içinden geçmez', sided.filter((h) => h.turn > 0).length > sided.length * 0.97, pc(sided.filter((h) => h.turn > 0).length, sided.length));
  const link = [...BANDS.slice(0, 5)].map((r) => mean(band(front, r).map((h) => Math.abs(h.turn)))), pace = [...BANDS.slice(0, 5)].map((r) => mean(band(front, r).map((h) => h.keep)));
  ok('dıştan geçtikçe daha az döner, daha az yavaşlar', link.every((x, i) => !i || x < link[i - 1]) && pace.every((x, i) => i < 2 || x > pace[i - 1]), `${link.map((x) => x.toFixed(0) + '°').join(' > ')}; ${pace.map((x) => x.toFixed(2)).join(' < ')}`);
  ok('hiçbiri geldiğinden hızlı gitmez', most < 0.92, `en çok ${most.toFixed(2)} kat`); ok('ters dönen top hızının çoğunu bırakır', Math.max(...all.filter((h) => Math.abs(h.turn) > 100).map((h) => h.keep)) < 0.62, `en çok ${Math.max(...all.filter((h) => Math.abs(h.turn) > 100).map((h) => h.keep)).toFixed(2)} kat`);
  ok('top temasta yer değiştirmez', jump < 0.02, `yolundan en çok ${(jump * 100).toFixed(1)} cm fazla`); ok('göğe fırlamaz', Math.max(...all.map((h) => h.up)) < 10.6, `yukarı en çok ${Math.max(...all.map((h) => h.up)).toFixed(1)} m/s`);
  const leg = lunge.filter((h) => h.off * h.c.lunge! > 0.15), low = leg.filter((h) => h.c.y < 0.25), tip = low.filter((h) => Math.abs(h.off) > 0.76), shin = low.filter((h) => Math.abs(h.off) < 0.6), over = leg.filter((h) => h.c.y > 0.3 && h.c.y < 0.5 && Math.abs(h.off) > 0.4 && Math.abs(h.off) < 0.7);
  ok('uzanan bacağın kavalı keser, ucu yalnız sıyırır', mean(shin.map((h) => Math.abs(h.turn))) > 120 && mean(tip.map((h) => Math.abs(h.turn))) < 45, `kaval ${mean(shin.map((h) => Math.abs(h.turn))).toFixed(0)}° (${shin.length}), uç ${mean(tip.map((h) => Math.abs(h.turn))).toFixed(0)}° (${tip.length})`);
  ok('ayağın üstünden seken top havalanır, yerden gelen o kadar değil', mean(over.map((h) => h.up)) > 7 && mean(shin.map((h) => h.up)) < 6, `yukarı ${mean(over.map((h) => h.up)).toFixed(1)} ve ${mean(shin.map((h) => h.up)).toFixed(1)} m/s`);
  const near = (H: Hit[]) => H.filter((h) => h.c.y > 0.8 && Math.abs(h.off) > 0.15 && Math.abs(h.off) < 0.35), wide = near(front), slim = near(flank); ok('yan duran gövde dar, önü dönük gövde geniştir', mean(slim.map((h) => Math.abs(h.turn))) < mean(wide.map((h) => Math.abs(h.turn))) - 15, `aynı yerden: önden ${mean(wide.map((h) => Math.abs(h.turn))).toFixed(0)}°, yandan ${mean(slim.map((h) => Math.abs(h.turn))).toFixed(0)}°`);
  const runs = [-6, 0, 6].map((run) => many(500, (n) => ({ n: n + 9000, off: D.range(-0.25, 0.25), y: D.range(0.2, 1.2), v: 24, run }))), drift = runs.map((H) => mean(H.map((h) => -h.to[2] * h.d)));
  ok('koştuğu yana sürükler', drift[2] > drift[1] + 1.5 && drift[0] < drift[1] - 1.5 && drift[2] < 9, `yana ${drift.map((x) => x.toFixed(1)).join(' / ')} m/s (sağa koşarken, dururken, sola koşarken)`);
  const same = many(300, () => ({ n: 77, off: 0.12, y: 0.3, v: 24 })), spread = many(300, (n) => ({ n: 20000 + n, off: 0.12, y: 0.3, v: 24 })).map((h) => Math.abs(h.turn)); ok('aynı tohum aynı sekmedir, başka tohum biraz başka', same.every((h) => h.turn === same[0].turn && h.keep === same[0].keep) && at(spread, 0.9) - at(spread, 0.1) > 4 && at(spread, 0.9) - at(spread, 0.1) < 60, `%10-%90 arası ${(at(spread, 0.9) - at(spread, 0.1)).toFixed(0)}°`);
}

// ------------------------------------------------------------------ 2. both goals, both sides
console.log('\n2. İki kale, iki takım, iki yan');
{
  let far = 0, n = 0; const L: number[] = [], R: number[] = [];
  for (let i = 0; i < 600; i++) {
    const c: Case = { n: 500 + i, off: D.range(-0.45, 0.45), y: D.range(0.125, 1.3), v: D.range(17, 31), turned: i % 3 ? D.range(-90, 90) : undefined, lunge: i % 3 ? undefined : i & 1 ? 1 : -1 }, a = meet({ ...c, team: 0 }), b = meet({ ...c, team: 1 }); if (!a !== !b) { far = 99; continue; } if (!a || !b) continue; n++;
    far = Math.max(far, Math.abs(a.to[0] + b.to[0]), Math.abs(a.to[1] - b.to[1]), Math.abs(a.to[2] + b.to[2]));
    const m = meet({ ...c, n: c.n + 4000, off: -c.off, turned: c.turned === undefined ? undefined : -c.turned, lunge: c.lunge && (-c.lunge as 1 | -1) }); if (m) { L.push(a.turn); R.push(m.turn); }
  }
  ok('öteki kalede ve öteki takımla aynı sekme', far < 1e-6 && n > 500, `${n} çift, en çok ${far.toExponential(1)} m/s fark`); ok('sağı solu da aynıdır', Math.abs(mean(L) - mean(R)) < 5, `ortalama ${mean(L).toFixed(1)}° ve ${mean(R).toFixed(1)}°`);
}

// ------------------------------------------------------------------ 3. what follows
console.log('\n3. Sonrası');
{
  /** 'faul' = a whistle for two men, seconds later and with the ball on the pitch: it has not gone out */ type End = 'gol' | 'korner' | 'aut' | 'taç' | 'faul' | 'oyunda'; /** until somebody has it, plays it on or it is dead; `last` = who has touched it last, `late` = seconds from the shot to the goal */
  const run = (c: Case) => {
    const L = stage(c), { S } = L, blocks: number[] = [], from = S.now; let end: End = 'oyunda', goal: Extract<Ev, { e: 'goal' }> | null = null, last: Pl = L.me, team = -1, late = 0; const gain = S.gain.bind(S); S.gain = (p, force) => { last = p; gain(p, force); };      // he may take it on the very line and be over it in the same step: nobody has it then, but it was his
    for (let i = 0; i < 240 && end === 'oyunda' && !S.ball.owner; i++) {
      S.step(DT, IDLE); let played = false; for (const e of S.events) {
        if (e.e === 'block') blocks.push(S.now); if (e.e === 'block' || e.e === 'touch') last = e.p; if (e.e === 'kick') played = true;
        if (e.e === 'goal') { goal = e; end = 'gol'; late = S.now - from; } if (e.e === 'set') { team = e.team; end = ({ corner: 'korner', goalkick: 'aut', throwin: 'taç' } as Partial<Record<typeof e.kind, End>>)[e.kind] ?? 'faul'; }
      } S.events.length = 0; if (played) break;
    }
    return { ...L, c, blocks, end, goal, last, team, late };
  };
  const all = Array.from({ length: 2400 }, (_, i) => run({ n: 30000 + i, team: (i & 1) as 0 | 1, off: D.range(-0.62, 0.62), y: D.next() < 0.6 ? D.range(0.125, 0.55) : D.range(0.55, 1.4), v: D.range(17, 32), turned: D.range(-100, 100), lunge: i % 3 ? undefined : i % 2 ? 1 : -1, room: D.range(5, 16) })).filter((r) => r.blocks.length), ends = (k: End) => all.filter((r) => r.end === k);
  console.log(`  ${all.length} temas: ${(['gol', 'korner', 'aut', 'taç', 'faul', 'oyunda'] as End[]).map((k) => `${k} ${pc(ends(k).length, all.length)}`).join(', ')}`);
  const out = all.filter((r) => r.end === 'korner' || r.end === 'aut' || r.end === 'taç'), his = out.filter((r) => r.last === r.man), quick = ends('gol').filter((r) => r.late < 1.6);
  ok('savunmacıdan çizgiyi geçen top kornerdir, aut değil', his.length > 100 && his.every((r) => r.end !== 'aut' && r.team === r.me.team), `${his.length} dışarı giden, ${his.filter((r) => r.end === 'korner').length} korner, ${his.filter((r) => r.end === 'taç').length} taç, ${his.filter((r) => r.end === 'aut').length} aut; ters verilen ${his.filter((r) => r.team !== r.me.team).length}`); ok('en son vurana değdiyse aut ya da rakibin tacıdır', out.filter((r) => r.last === r.me).every((r) => r.end !== 'korner' && r.team === r.man.team), `${out.length - his.length} top`);
  ok('giren top vuranın golüdür', quick.length > 20 && quick.every((r) => !r.goal!.own && r.goal!.by === r.me && r.S.stats.on[r.me.team] === 1), `${quick.length} gol`); const twice = all.filter((r) => r.blocks.length > 1), soon = Math.min(9, ...twice.map((r) => r.blocks[1] - r.blocks[0])); ok('aynı adama hemen ikinci kez çarpmaz', soon > 0.35 && twice.length < all.length * 0.005, twice.length ? `${twice.length} kez, en erken ${soon.toFixed(2)} sn sonra (direkten dönen)` : 'hiç');
}

// ------------------------------------------------------------------ 4. real shots, a real defender and a real keeper
/** One of them, until it is over. `alone` = the same shot without the defender. `eye` looks at every step, before and after it */
function shoot(n: number, alone = false, eye?: (S: Sim) => { prev(): void; look(): void }) {
  const R = new Rng(n + 1), team = (n & 1) as 0 | 1, S = new Sim({ half: 600, difficulty: 0.76, seed: 7000 + n, human: false }, [0.8, 0.8]), d = S.dir[team], me = S.mates(team)[9], man = S.ps[(1 - team) * 11 + 3], gk = S.gk(1 - team), b = S.ball, far = R.range(9, 19), z = R.range(-6, 6), near = R.range(1.6, 5), put = (p: Pl, l: number, s: number, f: number) => Object.assign(p, { x: d * (F.HX - l), z: s, face: (f * Math.PI) / 2 });
  for (const p of S.ps) p.off = p !== me && p !== gk && (alone || p !== man); put(me, far + 0.5, z, d); put(man, far - near, z * (1 - near / far) + R.range(-0.5, 0.5), -d); put(gk, 1.5, z * 0.12, -d); S.setPhase('play'); S.set = null; S.now = 3; S.putBall(d * (F.HX - far), z); S.gain(me); S.startKick(me, 'shot', R.range(0.45, 0.95), d, R.range(-1, 1), null); S.events.length = 0;
  const E = eye?.(S), r = { blocks: 0, lunge: false, y: 0, /** degrees, and m/s after it */ turn: 0, pace: 0, goal: false, save: false, corner: false, alive: false, /** it has come back to the shooter, he has played it, or it has gone through him as if he were not there */ back: false, played: false, through: false };
  for (let i = 0; i < 260 && S.phase === 'play' && !(S.lastShot && b.owner) && S.stats.shots[team] < 2; i++) {
    const guard = man.state === 'block', way = Math.atan2(b.vx, b.vz); E?.prev(); S.step(DT, IDLE); E?.look(); for (const e of S.events) { if (e.e === 'block') { r.blocks++; r.alive ||= !!b.shot; r.lunge = guard; r.y = b.y; r.turn = Math.abs(wrap(Math.atan2(b.vx, b.vz) - way)) * DEG; r.pace = hyp(b.vx, b.vz); } if (e.e === 'goal') r.goal = true; if (e.e === 'save') r.save = true; if (e.e === 'set' && e.kind === 'corner') r.corner = true; if (r.blocks && (e.e === 'touch' || e.e === 'kick') && e.p === me) r.played = true; } S.events.length = 0;
    if (!r.blocks) continue; if (b.owner === me) r.played = true; const l = hyp(b.x - me.x, b.z - me.z); if (l < 1 && b.y < 1.2) r.back = true; if (l < 0.2 && b.y < 1.2 && !r.played) r.through = true;
  } r.through &&= !r.played; return r;
}
/** The same shot with nobody in its way, but when the keeper has set off for it already a calf brushes it: hardly off its way and a fifth slower. `left` = seconds it still flies to where his hands will be, `beside` = metres it comes past them */
function brushed(n: number, eye?: (S: Sim) => { prev(): void; look(): void }) {
  let left = 0, beside = 9; const r = shoot(n, true, (S) => {
    const E = eye?.(S), b = S.ball, own = (1 - (n & 1)) as 0 | 1, g = S.gk(own); return { prev: () => E?.prev(), look: () => {
      const s = g.save; if (!left && b.shot && g.state === 'dive' && s && !s.done && s.out !== 'miss' && g.t >= 0.05) {
        const a = Math.atan2(b.vx, b.vz) + ((n % 7) - 3) * 0.01, v = hyp(b.vx, b.vz) * 0.78; Object.assign(b, { vx: Math.sin(a) * v, vy: b.vy * 0.78, vz: Math.cos(a) * v, curl: 0, lift: 0, wob: 0, hot: 0, last: S.ps[own * 11 + 3], lastTeam: own, shot: { ...b.shot, t: 0 } }); S.turnedAt = S.now;
        const q = S.ghost(); for (let i = 1; i < 60; i++) { S.fly(q, DT, false); const l = hyp(q.x - s.x, q.y - s.y, q.z - s.z); if (l >= beside) break; beside = l; left = i * DT; }
      } E?.look();
    } };
  }); return { ...r, left, beside };
}
console.log('\n4. Gerçek şut, gerçek savunmacı, gerçek kaleci');
{
  const N = 2400, met = Array.from({ length: N }, (_, n) => shoot(n, false)), free = Array.from({ length: N }, (_, n) => shoot(n, true)), hit = met.filter((r) => r.blocks), G = (a: { goal: boolean }[]) => a.filter((r) => r.goal).length, bare = free.filter((_, n) => met[n].blocks), live = hit.filter((r) => r.alive);
  console.log(`  ${N} şut: ${hit.length} tanesi savunmacıya çarptı (${pc(hit.length, N)}), hâlâ şut ${live.length}; toplam gol ${G(met)} (${pc(G(met), N)}), savunmacısız ${G(free)} (${pc(G(free), N)})\n  çarpanlardan: gol ${G(hit)} (${pc(G(hit), hit.length)}), kurtarış ${hit.filter((r) => r.save).length}, korner ${hit.filter((r) => r.corner).length}; aynı şutlar savunmacısız: gol ${G(bare)} (${pc(G(bare), bare.length)})`);
  ok('sekip giren gol olur, ama kural değildir', G(hit) > hit.length * 0.02 && G(hit) < hit.length * 0.14, pc(G(hit), hit.length)); ok('araya giren adam kaleye hep yarar', G(hit) < G(bare) * 0.45, `${G(hit)} gol, onsuz ${G(bare)}`);
  ok('kaleci yönü değişen şuta da yetişir', live.filter((r) => r.save).length > G(live) * 0.3, `hâlâ şut olan ${live.length} toptan ${G(live)} gol, ${live.filter((r) => r.save).length} kurtarış`);
  const slow = Array.from({ length: N }, (_, n) => brushed(n)).filter((r) => r.left), right = slow.filter((r) => r.left >= 0.25 && r.beside <= 0.5), kept = right.filter((r) => r.save); console.log(`  kaleci yoldayken sıyrılıp yavaşlayan ${slow.length} şut: kurtarış ${slow.filter((r) => r.save).length}, gol ${G(slow)}`);
  ok('elleri doğru yerdeyse yavaşlayan topu bekler', right.length > 100 && kept.length > right.length * 0.8, `ellerine gelen ve gördüğü ${right.length} toptan ${kept.length} kurtarış, ${G(right)} gol`);
  const back = hit.filter((r) => r.back), low = hit.filter((r) => r.y < 0.6); console.log(`  siperden ${hit.filter((r) => r.lunge).length}, ayakta duran ${hit.filter((r) => !r.lunge).length}; dizden aşağı ${low.length}, yukarı ${hit.length - low.length}`);
  const ins = hit.filter((r) => r.goal), q = (f: (r: (typeof ins)[0]) => number) => [0, 0.1, 0.5, 0.9, 1].map((u) => f([...ins].sort((a, b) => f(a) - f(b))[Math.min(ins.length - 1, Math.floor(u * ins.length))]).toFixed(0)).join(' '); console.log(`  sekip girenler: dönüş ${q((r) => r.turn)}°, hız ${q((r) => r.pace)} m/s (en az, %10, orta, %90, en çok); artık şut sayılmayan ${ins.filter((r) => !r.alive).length}`);
  ok('vurana dönen top içinden geçmez, ona kalır', back.length > 20 && back.filter((r) => r.through).length < back.length * 0.1, `${back.length} top ona döndü, ${back.filter((r) => r.played).length} tanesini oynadı, ${back.filter((r) => r.through).length} içinden geçti`);
}

// ------------------------------------------------------------------ 5. the picture
console.log('\n5. Resim: top nerede dönüyor, orada bacak ya da gövde var mı');
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
let dice = new Rng(1); Math.random = () => dice.next(); W.window = W;
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new THREE.Vector3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();
/** bone to bone and how thick he is there, metres */
const LIMBS: [string, string, number][] = [['footL', 'toeL', 0.05], ['footR', 'toeR', 0.05], ['shinL', 'footL', 0.055], ['shinR', 'footR', 0.055], ['thighL', 'shinL', 0.08], ['thighR', 'shinR', 0.08], ['hips', 'chest', 0.14], ['chest', 'head', 0.14], ['armL', 'foreL', 0.05], ['armR', 'foreR', 0.05], ['foreL', 'handL', 0.04], ['foreR', 'handR', 0.04]];
const gap = (A: any, p: Pl, q: V) => { const a = A.a[p.id], v = new THREE.Vector3(), P = (n: string): V => { A.joint(a, a.view.rig.idx[n], v); return [v.x, v.y, v.z]; }; return Math.min(...LIMBS.map(([m, n, r]) => { const s = P(m), e = P(n), u = e.map((x, i) => x - s[i]), w = q.map((x, i) => x - s[i]), k = Math.max(0, Math.min(1, (w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) / (hyp(...u) ** 2 || 1))); return hyp(...w.map((x, i) => x - u[i] * k)) - r - F.BALL; })); };

{
  const seen: { gap: number; lunge: boolean; y: number; n: number }[] = [], boots: number[][] = Array.from({ length: 8 }, () => []);
  for (let n = 0; n < 320; n++) shoot(n, false, (S) => {
    const A = new Actors(S, TEAM, TEAM), man = S.ps.find((p) => p.team !== (n & 1) && p.idx === 3)!, v = new THREE.Vector3(); let i = 0, lunge = false; A.sync(true);
    return { prev: () => { A.prev(); lunge = man.state === 'block'; }, look: () => {
      A.update(DT, 1, CAM, ++i * DT, 900); if (S.events.some((e) => e.e === 'block')) seen.push({ gap: gap(A, man, [S.ball.x, S.ball.y, S.ball.z]), lunge, y: S.ball.y, n });
      if (man.state === 'block' && man.t >= 0 && man.t < 0.4) { const a = A.a[man.id] as any, lead = man.clip.endsWith('_M') ? -1 : 1; for (const [k, bone] of [[0, lead > 0 ? 'toeL' : 'toeR'], [1, lead > 0 ? 'shinR' : 'shinL']] as const) { A.joint(a, a.view.rig.idx[bone], v); const c = Math.cos(man.face), s = Math.sin(man.face), dx = v.x - man.x, dz = v.z - man.z; boots[Math.floor(man.t / 0.1) + 4 * k].push(lead * (dx * c - dz * s)); } }
    } };
  });
  const g = seen.map((x) => x.gap), worst = [...seen].sort((a, b) => b.gap - a.gap).slice(0, 4).map((x) => `${(x.gap * 100).toFixed(0)} cm (şut ${x.n}, ${x.lunge ? 'siper' : 'ayakta'}, ${x.y.toFixed(2)} m)`), say = (a: typeof seen) => `${(at(a.map((x) => x.gap), 0.5) * 100).toFixed(0)} / ${(at(a.map((x) => x.gap), 0.9) * 100).toFixed(0)} cm`;
  console.log(`  siperde ayak ucu bacağın yanına doğru ${boots.slice(0, 4).map((x) => mean(x).toFixed(2)).join(', ')} m, öteki diz ${boots.slice(4).map((x) => mean(x).toFixed(2)).join(', ')} m (her 0.1 sn); siper ${say(seen.filter((x) => x.lunge))}, ayakta ${say(seen.filter((x) => !x.lunge))} (orta / %90)`);
  ok('topun döndüğü yerde bir uzvu vardır', g.length > 60 && at(g, 0.5) < 0.1 && at(g, 0.9) < 0.22, `orta ${(at(g, 0.5) * 100).toFixed(0)} cm, %90 ${(at(g, 0.9) * 100).toFixed(0)} cm, ${g.length} temas; en açık ${worst.join(', ')}`);
}
{
  /** metres from the middle of the ball to the nearer wrist when it is saved, and the furthest a wrist moves within a step, seen from him, while he is on his way to it */
  const hands = (S: Sim, n: number, G: number[], J: number[]) => {
    const A = new Actors(S, TEAM, TEAM), g = S.gk(1 - (n & 1)), v = new THREE.Vector3(); let i = 0, was: V[] | null = null; A.sync(true);
    return { prev: () => A.prev(), look: () => {
      A.update(DT, 1, CAM, ++i * DT, 900); const a = A.a[g.id] as any, at = ['handL', 'handR'].map((b): V => { A.joint(a, a.view.rig.idx[b], v); return [v.x - g.x, v.y, v.z - g.z]; }), b = S.ball, e = S.events.find((e) => e.e === 'save');
      if (e && g.save && ['low', 'mid', 'top', 'basket', 'high', 'scoop'].includes(g.save.kind)) G.push(Math.min(...at.map((h) => hyp(h[0] + g.x - b.x, h[1] - b.y, h[2] + g.z - b.z)))); if (was && g.state === 'dive' && g.save && !g.save.done) J.push(Math.max(...at.map((h, k) => hyp(...h.map((x, j) => x - was![k][j]))))); was = at;
    } };
  };
  const plain: number[] = [], late: number[] = [], jp: number[] = [], jl: number[] = []; for (let n = 0; n < 320; n++) { shoot(n, true, (S) => hands(S, n, plain, jp)); brushed(n, (S) => hands(S, n, late, jl)); }
  const cm = (a: number[]) => `${(at(a, 0.5) * 100).toFixed(0)} / ${(at(a, 0.9) * 100).toFixed(0)} cm`; ok('beklediği top da eldivenindedir, kolu sıçramaz', late.length > 40 && at(late, 0.5) < at(plain, 0.5) + 0.05 && at(late, 0.9) < at(plain, 0.9) + 0.1 && at(jl, 0.99) < at(jp, 0.99) + 0.05, `bilekten topa ${cm(late)}, düz şutta ${cm(plain)}; bir karede en çok ${(at(jl, 0.99) * 100).toFixed(0)} ve ${(at(jp, 0.99) * 100).toFixed(0)} cm (%99), ${late.length} ve ${plain.length} kurtarış`);
}

// ------------------------------------------------------------------ off the woodwork
/** A shot comes back out off the woodwork, hits a defender on its way and he sends it into his own net. That is not a man in front of a shot who turns it in himself, so the matches count it apart.
 *  Only ever shot > woodwork > defender > goal, with the ball really turned round twice: whatever else happens to it in between, it is an own goal like any other */
class Rebound {
  private stage: '' | 'shot' | 'wood' | 'man' = ''; private by: Pl | null = null; private man: Pl | null = null;
  /** after every step, `vx` = the ball's before it. True in the step in which such a goal is given */
  step(S: Sim, vx: number): boolean {
    const b = S.ball, by = this.by, end = by ? S.dir[by.team] : 0, into = vx * end > 0 && b.vx * end < 0, back = vx * end < 0 && b.vx * end > 0; let given = false;
    for (const e of S.events) switch (e.e) {
      case 'kick': this.stage = b.shot?.by === e.p ? 'shot' : ''; this.by = e.p; break;
      case 'post': this.stage = this.stage === 'shot' && into && b.x * end > 0 ? 'wood' : ''; break;
      case 'block': this.stage = this.stage === 'wood' && back && e.by === by && e.p.team !== by.team ? 'man' : ''; this.man = e.p; break;
      case 'goal': given = this.stage === 'man' && e.own && e.by === this.man && e.team === by!.team; this.stage = ''; break;
      case 'touch': case 'trap': case 'save': case 'steal': case 'tackle': case 'set': case 'nogoal': case 'whistle': case 'phase': this.stage = '';
    }
    if (b.owner || S.rules.refHit >= 0) this.stage = ''; return given;
  }
}
console.log('\nDirekten dönen topun ayrımı');
{
  /** along the shot: where the ball is, its pace before and after the step, what happens in it, and whose shot it becomes */
  interface Step { x: number; was: number; vx: number; ev: Ev[]; shot?: Pl; owner?: Pl }
  const told = (team: 0 | 1, story: (me: Pl, man: Pl, mate: Pl) => Step[]) => {
    const S = new Sim({ half: 600, difficulty: 0.76, seed: 1, human: false }, [0.8, 0.8]), b = S.ball, d = S.dir[team], me = S.mates(team)[9], man = S.mates(1 - team)[3], R = new Rebound(); let given = false;
    for (const s of story(me, man, S.mates(team)[8])) { Object.assign(b, { x: d * s.x, vx: d * s.vx, owner: s.owner ?? null, shot: s.shot ? { by: s.shot, t: 0, on: false, fine: false, dist: 20, pen: false } : null }); S.events = s.ev; given = R.step(S, d * s.was) || given; }
    return given;
  };
  const kick = (p: Pl, shot = true): Step => ({ x: 35, was: 0, vx: 25, shot: shot ? p : undefined, ev: [{ e: 'kick', kind: shot ? 'shot' : 'pass', p, power: 0.8, hot: false }] }), post = (vx = -18): Step => ({ x: 49.5, was: 25, vx, ev: [{ e: 'post', hot: false }] }), bounce: Step = { x: 45, was: -18, vx: -15, ev: [{ e: 'bounce', v: 2 }] };
  const block = (p: Pl, by: Pl, was = -15, vx = 7): Step => ({ x: 43, was, vx, ev: [{ e: 'block', p, by, v: Math.abs(was), hot: false }] }), goal = (by: Pl, team: 0 | 1, own = true): Step => ({ x: 52.6, was: 6, vx: 6, ev: [{ e: 'goal', team, by, own, hot: false, dist: 0, how: 'shot', pen: false }] }), some = (ev: Ev[], vx: number, owner?: Pl): Step => ({ x: 44, was: vx, vx, ev, owner });
  const both = (f: (t: 0 | 1) => boolean) => ([0, 1] as const).map(f), never = (name: string, story: (t: 0 | 1) => (me: Pl, man: Pl, mate: Pl) => Step[]) => ok(name, both((t) => told(t, story(t))).every((x) => !x));
  ok('şut, direk, dönen top savunmacıdan kendi kalesine: ayrı sayılır', both((t) => told(t, (me, man) => [kick(me), post(), bounce, block(man, me), goal(man, t)])).every(Boolean));
  never('direksiz, şutun önünde duran: sayılmaz', (t) => (me, man) => [kick(me), block(man, me, 25, 7), goal(man, t)]);
  never('önce savunmacı, sonra direk: sayılmaz', (t) => (me, man) => [kick(me), block(man, me, 25, 16), post(-9), goal(man, t)]);
  never('direği sıyırıp yoluna giden topu çeviren: sayılmaz', (t) => (me, man) => [kick(me), post(20), block(man, me, 20, 7), goal(man, t)]);
  never('savunmacıda yönü ters dönmeyen: sayılmaz', (t) => (me, man) => [kick(me), post(), bounce, block(man, me, -15, -6), goal(man, t)]);
  never('direğe giden pas: sayılmaz', (t) => (me, man) => [kick(me, false), post(), bounce, block(man, me), goal(man, t)]);
  never('vuranın golü: sayılmaz', (t) => (me, man) => [kick(me), post(), bounce, block(man, me), goal(me, t, false)]);
  // whatever comes between, before he is hit and after it
  const between: [string, (me: Pl, man: Pl, mate: Pl, vx: number) => Step][] = [
    ['başka şut', (_, __, mate) => kick(mate)], ['pas', (_, __, mate) => kick(mate, false)], ['başka oyuncu', (_, __, mate, vx) => some([{ e: 'touch', p: mate, v: 9 }], vx)], ['topu alan', (_, __, mate, vx) => some([], vx, mate)],
    ['kaleci', (me, man, _, vx) => some([{ e: 'save', gk: man, caught: false, hot: false, by: me, kind: 'low' }], vx)], ['duraklama', (me, _, __, vx) => some([{ e: 'set', kind: 'freekick', team: me.team, why: 'foul' }], vx)]];
  for (const [name, f] of between) {
    never(`direkle savunmacı arasında ${name}: sayılmaz`, (t) => (me, man, mate) => [kick(me), post(), f(me, man, mate, -15), block(man, me), goal(man, t)]);
    never(`savunmacıyla gol arasında ${name}: sayılmaz`, (t) => (me, man, mate) => [kick(me), post(), bounce, block(man, me), f(me, man, mate, 6), goal(man, t)]);
  }
}

// ------------------------------------------------------------------ 6. matches
{
  interface Seen { turn: number; keep: number; alive: boolean; lunge: boolean; end: string; again: boolean } const seen: Seen[] = [], own: string[] = [], /** own goals too, but off the woodwork first */ wood: string[] = [], sum = { shots: 0, goals: 0, xg: 0, off: 0, corners: 0, saves: 0, broken: 0 }; let slow = 0, steps = 0;
  for (let m = 0; m < MATCHES; m++) {
    dice = new Rng(500 + m); const human = m % 2 === 0, S = new Sim({ half: 110, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 2600 + m, human, style: STYLES[1 + (m % 4)] }, [0.8, 0.8]), I = newInput(), b = S.ball, book = new Ledger(), game: any = (W.__game = { S, ctl: {} }); (0, eval)(BOT); S.setPhase('kickoff'); const rebound = new Rebound(); let last: Seen | null = null, t = 9;
    for (let i = 0; i < 40000 && S.phase !== 'full' && !S.so; i++) {
      if (human) game.ctl.bot(I); const was = { ...b }, guards = S.ps.filter((p) => p.state === 'block'), t0 = performance.now(); S.step(DT, I); slow += performance.now() - t0; steps++; for (const k of BTNS) I[k].pressed = I[k].released = false; t += DT; book.step(S); const offWood = rebound.step(S, was.vx);
      if (!Number.isFinite(b.x + b.y + b.z + b.vx + b.vy + b.vz)) sum.broken++;
      for (const e of S.events as Ev[]) {
        if (e.e === 'block' && e.p.state !== 'slide') { const v = hyp(was.vx, was.vy, was.vz), again = !!last && t < 0.35; last = { turn: Math.abs(wrap(Math.atan2(b.vx, b.vz) - Math.atan2(was.vx, was.vz))) * DEG, keep: hyp(b.vx, b.vy, b.vz) / v, alive: !!b.shot, lunge: guards.includes(e.p), end: 'oyunda', again }; t = 0; seen.push(last); }
        if (last && t < 1.6 && last.end === 'oyunda') { if (e.e === 'goal') { last.end = 'gol'; if (e.own) (offWood ? wood : own).push(`maç ${m}, ${S.time.toFixed(1)}. sn: şuttan ${(S.now - (S.lastShot?.t ?? 0)).toFixed(2)}, sekmeden ${t.toFixed(2)} sn sonra, ${S.sinceKick < t ? 'arada vuruldu' : 'kimse dokunmadı'}, dönüş ${last.turn.toFixed(0)}°, top ${was.y.toFixed(1)} m`); sum.off++; } else if (e.e === 'save') last.end = 'kaleci'; else if (e.e === 'set') last.end = e.kind; else if (e.e === 'post') last.end = 'direk'; else if (e.e === 'kick' || e.e === 'trap') last.end = 'oynandı'; } if (e.e === 'save') sum.saves++; if (e.e === 'set' && e.kind === 'corner') sum.corners++;
      }
      S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    }
    sum.shots += S.stats.shots[0] + S.stats.shots[1]; sum.goals += S.score[0] + S.score[1]; sum.xg += book.xg(0) + book.xg(1);
  }
  const n = seen.length, ends = seen.reduce<Record<string, number>>((m, x) => ((m[x.end] = (m[x.end] ?? 0) + 1), m), {}), bins = [30, 60, 100, 181].map((x, i, a) => seen.filter((s) => s.turn < x && s.turn >= (a[i - 1] ?? 0)).length);
  console.log(`\n6. Maçlar (${MATCHES}, yarısı klavye botu)\n  ${sum.shots} şut, ${sum.goals} gol, beklenen ${sum.xg.toFixed(1)} (gol / xG ${(sum.goals / sum.xg).toFixed(2)}), ${sum.saves} kurtarış, ${sum.corners} korner\n  ${n} sekme (şutların ${pc(n, sum.shots)}), siperden ${seen.filter((x) => x.lunge).length}, hâlâ şut ${seen.filter((x) => x.alive).length}; dönüş 30° altı ${bins[0]}, 60° altı ${bins[1]}, 100° altı ${bins[2]}, geri ${bins[3]}; kalan hız orta ${at(seen.map((x) => x.keep), 0.5).toFixed(2)}\n  sonu: ${Object.entries(ends).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ')}\n  direkten dönüp savunmacıdan kendi kalesine ${wood.length}${wood.length ? ': ' + wood.join('; ') : ''}`);
  ok('maçta da hızlanma yok', Math.max(...seen.map((x) => x.keep)) < 0.92, `en çok ${Math.max(...seen.map((x) => x.keep)).toFixed(2)} kat`); ok('sıyırma da geri dönen top da olur', bins[0] + bins[1] > n * 0.08 && bins[3] > n * 0.25, `60° altı ${pc(bins[0] + bins[1], n)}, 100° üstü ${pc(bins[3], n)}`);
  ok('üst üste çarpmalar seyrektir', seen.filter((x) => x.again).length <= Math.max(2, n * 0.06), `${seen.filter((x) => x.again).length}/${n}`); ok('sekip giren gol ara sıra olur', sum.off <= sum.goals * 0.15 && !own.length, `${sum.off}/${sum.goals}, kendi kalesine ${own.length}${own.length ? ': ' + own.join('; ') : ''}`); ok('sayılar sağlam, kareye yük olmaz', !sum.broken && slow / steps < 1, `adım başına ${((1000 * slow) / steps).toFixed(0)} µs`);
}
console.log(`\n${bad ? `${bad} HATA` : 'hepsi sınırların içinde'}, ${((performance.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
