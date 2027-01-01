// node tools/duelprobe.ts - the first part of tools/levels.ts on its own, with the same limits, and what becomes of such a duel afterwards
// 1. a copy of "1. Çalım" from levels.ts: who is beaten and who loses the ball at the press itself
// 2. the same against the computer, step by step: a ball that is lost has really been at the foot or the leg of the man who has it then
// 3. every level: what it costs to press Q once, and again and again, against a man who gives ground and holds the way
// Every limit is checked; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, pc = (x: number) => `%${Math.round(100 * x)}`; let broken = 0;
const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(66)} ${value}`); };

// ------------------------------------------------------------------ 1. as in levels.ts
interface Duel { at: [number, number]; v: [number, number]; set?: boolean; lunge?: boolean; out?: [number, number]; heat?: number }
function dribble(o: Duel, swap = false, turn = false) {
  let beat = 0, lost = 0; const N = 300, u = turn ? -1 : 1; for (let i = 0; i < N; i++) {
    const s = new Sim({ half: 600, difficulty: 0.76, seed: 40 + i, human: false }, [0.8, 0.8]), p = s.ps[swap ? 18 : 7], q = s.ps[swap ? 7 : 18], side = i % 2 ? 1 : -1, [ox, oz] = o.out ?? [1, 0]; s.phase = 'play'; s.set = null; for (const m of s.ps) { s.resetPl(m); m.off = m !== p && m !== q; }
    p.x = p.z = 0; p.vx = 7 * u; p.face = (Math.PI / 2) * u; q.x = o.at[0] * u; q.z = o.at[1] * side * u; q.vx = o.v[0] * u; q.vz = o.v[1] * side * u; q.face = Math.atan2(-q.x, -q.z); q.shuffle = !!o.set; s.putBall(0.5 * u, 0); s.gain(p); s.heat[p.team] = o.heat ?? 0; if (o.lunge) s.setState(q, 'charge', 'poke');
    s.events.length = 0; s.skill(p, ox * u, oz * side * u); if (s.events.some((e) => e.e === 'beat')) beat++; if (s.ball.owner !== p) lost++;
  }
  return { beat: beat / N, lost: lost / N };
}
console.log('1. Çalım (levels.ts ile aynı)'); {
  const all = (o: Duel) => [dribble(o), dribble(o, true), dribble(o, true, true)], show = (a: ReturnType<typeof all>, k: 'beat' | 'lost' = 'beat') => a.map((x) => pc(x[k])).join(' / '), min = (a: ReturnType<typeof all>) => Math.min(...a.map((x) => x.beat)), max = (a: ReturnType<typeof all>) => Math.max(...a.map((x) => x.beat));
  const rush = all({ at: [1.9, 0.3], v: [-5, 0] }), lunge = all({ at: [1.5, 0.3], v: [-2, 0], lunge: true }), past = all({ at: [0.4, 1.1], v: [8, 0], out: [-1, 0] }), stand = all({ at: [1.5, 0.3], v: [4.3, 0], set: true }), along = all({ at: [0.2, 1.1], v: [8, 0] }), half = { at: [1.7, 0.4], v: [-2, 0] } as Duel, cold = all(half), hot = all({ ...half, heat: 1.4 }), late = all({ at: [1.9, 0.3], v: [-5, 0], heat: 1.4 }), sure = all({ at: [1.5, 0.3], v: [-2, 0], lunge: true, heat: 1.4 }), wait = all({ at: [1.5, 0.3], v: [4.3, 0], set: true, heat: 1.4 });
  check('üstüne koşanı, ayak uzatanı ve yanından hızla geçeni geçer', min(rush) > 0.95 && min(lunge) > 0.95 && min(past) > 0.95, `${show(rush)}, ${show(lunge)}, ${show(past)}`); check('dengeli geri çekileni ve omuz omuza koşanı düz çalımla geçemez', max(stand) < 0.02 && max(along) < 0.02, `${show(stand)}, ${show(along)}`);
  check('üst üste gelen çalımı beklerler: yarım hata artık yetmez', min(cold) > 0.9 && max(hot) < 0.05, `ilk ${show(cold)}, beklenen ${show(hot)}`); check('gerçek hata her zaman cezalanır', min(late) > 0.9 && min(sure) > 0.95, `${show(late)}, ${show(sure)}`);
  check('yanlış anda denemek topa mal olabilir, asılmak daha çok', stand.every((x) => x.lost > 0.1 && x.lost < 0.35) && wait.every((x) => x.lost > 0.5), `ilk ${show(stand, 'lost')}, beklenen ${show(wait, 'lost')}`);
  check('iki takım ve iki yön için aynı kural', [rush, lunge, past, stand, along, cold, hot].every((a) => Math.max(...a.map((x) => x.beat)) - Math.min(...a.map((x) => x.beat)) < 0.05), 'fark < %5');
}

// ------------------------------------------------------------------ 2. and 3.
/** measured here on purpose, not imported from the game: from the middle of a man to a ball his leg gets to, one that comes off his leg, and man to man when they touch, m */
const TOUCH = { leg: 0.95, shin: 0.46, body: 1.16 };
interface Run { lost: boolean; past: boolean; odd: string; first: boolean; n: number }
/** he runs at a man who gives ground, with the game's own computer in both, and presses once or whenever he can again. `gap` = metres between them, `v` = how fast that one goes back */
function run(seed: number, gap: number, la: number, v: number, o: { level: number; heat: number; again: boolean }): Run {
  const s = new Sim({ half: 6000, difficulty: o.level, seed, human: true }, [0.8, 0.8]), p = s.ps[9], q = s.ps[14], b = s.ball; s.dir = [1, -1]; s.set = null; s.setPhase('play'); for (const m of s.ps) { s.resetPl(m); m.off = !!m.idx && m !== p && m !== q; m.x = m.team ? 49 : -49; m.z = 0; }
  Object.assign(p, { x: -5, z: 0, vx: 6.5, face: Math.PI / 2 }); Object.assign(q, { x: -5 + gap, z: la, vx: v, face: -Math.PI / 2, shuffle: true }); s.now = 10; s.putBall(-4.45, 0); s.ball.vx = 6.5; s.gain(p); p.ownT = 1; s.sinceKick = 1; s.heat[0] = o.heat; s.ctrl = p;
  const R: Run = { lost: false, past: false, odd: '', first: false, n: 0 }, input = newInput(); input.mx = 1;
  for (let t = 0; t < 150; t++) {
    const go = b.owner === p && p.state === 'move' && p.trickCd <= 0 && (o.again || !R.n); input.change.pressed = input.change.down = go; if (go) R.n++;
    const men = [p, q].map((m: Pl) => ({ x: m.x, z: m.z })), x = b.x, z = b.z, ready = q.state === 'charge' || (q.cool <= DT && q.daze <= DT), lunge = q.state === 'charge', trick = p.state === 'trick' || go; s.events.length = 0; s.step(DT, input);
    if (b.owner !== p && !R.lost) { // where has the ball been in this step, seen from him?
      const ax = x - men[1].x, az = z - men[1].z, dx = b.x - q.x - ax, dz = b.z - q.z - az, k = Math.max(0, Math.min(1, -(ax * dx + az * dz) / (dx * dx + dz * dz || 1))), near = hyp(ax + dx * k, az + dz * k), body = hyp(q.x - p.x, q.z - p.z) < TOUCH.body;
      if (trick && !(b.owner === q ? (ready && near < (lunge ? 1.25 : TOUCH.leg)) || body : near < (lunge ? 1.25 : TOUCH.shin) || body)) R.odd = `#${seed}@${t} ${near.toFixed(2)} m`; R.first = R.n === 1 && t < 3; R.lost = b.owner === q || b.last === q || !b.owner; if (R.lost) break;
    }
    if (p.x > q.x + 0.6) { R.past = true; break; } if (!o.again && t > 72) break;
  }
  return R;
}
const LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const, N = 400, odd: string[] = [];
const many = (level: number, heat: number, again: boolean, lo = 1.3, hi = 2.4) => { const D = new Rng(7); let lost = 0, past = 0, first = 0, n = 0; for (let i = 0; i < N; i++) { const r = run(500 + i, D.range(lo, hi), D.range(-0.5, 0.5), D.range(3, 5), { level, heat, again }); if (r.lost) lost++; if (r.past) past++; if (r.first) first++; n += r.n; if (r.odd) odd.push(r.odd); } return { lost: lost / N, past: past / N, first: first / N, n: n / N }; };
console.log('\n2. Geri çekilip yolu tutan adama Q  (kaptırma, geçme, ilk anda kaptırma, deneme sayısı)'); {
  const say = (r: ReturnType<typeof many>) => `${pc(r.lost)} ${pc(r.past)} ${pc(r.first)} ${r.n.toFixed(1)}`; for (const [name, level] of LEVELS) { const once = many(level, 0, false), known = many(level, 1.4, false), press = many(level, 0, true); console.log(`  ${name.padEnd(6)} ilk ${say(once).padEnd(18)} ezberlenmiş ${say(known).padEnd(18)} asılan ${say(press)}`); }
  for (const [lo, hi] of [[1.2, 1.5], [1.5, 1.8], [1.8, 2.1], [2.1, 2.6], [2.6, 3.2]]) console.log(`  ORTA ${lo}-${hi} m: ilk ${say(many(0.76, 0, false, lo, hi)).padEnd(18)} ezberlenmiş ${say(many(0.76, 1.4, false, lo, hi))}`);
  // every moment of a touch, sprint or not: the ball lies nearer to him or further ahead each time
  for (const heat of [0.9, 1.4]) for (const again of [false, true]) many(0.76, heat, again, 1.2, 4);
  check('topu ancak ayağı ya da gövdesi topa yetişen alır', !odd.length, odd.slice(0, 5).join(' | '));
}
console.log(broken ? `\n${broken} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = broken ? 1 : 0;
