// node tools/diagonal.ts [matches per level] - is there a shot that always goes in? The one everybody finds first: sprint, 22 metres out hold D for half a second, arrows forward and to a side, the next time to the other side
// 1. laboratory: the same run and the same press thousands of times against a keeper, with the arrows across, into the very corner and straight on; every level, both ends, both people
// 2. what the keeper does for it: when he starts, how fast he goes, how far his gloves are from him when he gets there
// 3. whole matches with nothing but that shot, and the same hand without the side arrow
// Everything goes through the buttons and is measured from outside. Every limit is checked; the exit code is 1 when one of them is broken.
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 24), DT = 1 / 60, HOLD = 28, hyp = Math.hypot, T0 = Date.now(), LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const;
/** share of the shots on target that go in: a shot like that is a good one, but no key to the goal. How much of it is luck in so many matches is on top of that */
const GOALS: Record<string, [number, number]> = { KOLAY: [0.65, 0.9], ORTA: [0.55, 0.88], ZOR: [0.4, 0.82] }, LUCK = 0.08;
let bad = 0; const check = (name: string, ok: boolean, note = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name.padEnd(64)} ${note}`); };
const pc = (x: number) => `%${Math.round(100 * x)}`, n1 = (x: number, w = 5) => x.toFixed(1).padStart(w), n2 = (x: number, w = 5) => x.toFixed(2).padStart(w), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), top = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0);
const hold = (I: Input, key: BtnName | '') => { for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } };

/** what became of a shot, and what the keeper has done about it */
interface Shot { /** m from goal, m/s, seconds to the goal line, there metres from the middle and above the turf */ dist: number; v: number; T: number; z: number; y: number; on: boolean; end: 'gol' | 'tuttu' | 'çeldi' | ''; /** m he has gone to that side before the ball was struck, his fastest on his feet, m/s */ early: number; feet: number; /** a step he was on when he took off: the share of its pace he still has one picture later, -1 = he stood */ flow: number; /** from the middle of him to the ball in his gloves, m */ reach: number }
const share = (a: Shot[]) => a.filter((q) => q.end === 'gol').length / (a.length || 1), beaten = (a: Shot[]) => a.filter((q) => q.on && q.end);
const line = (a: Shot[]) => { const q = beaten(a); return `${String(q.length).padStart(4)} isabet  gol ${pc(share(q)).padStart(4)}  tuttu ${String(q.filter((x) => x.end === 'tuttu').length).padStart(3)}  çeldi ${String(q.filter((x) => x.end === 'çeldi').length).padStart(3)}   ${n1(mean(q.map((x) => x.dist)))} m ${n1(mean(q.map((x) => x.v)))} m/s ${n2(mean(q.map((x) => x.T)))} s, yana ${n2(mean(q.map((x) => Math.abs(x.z))))} yüksek ${n2(mean(q.map((x) => x.y)))} m, erken adım ${n2(mean(q.map((x) => x.early)))} m`; };

// ------------------------------------------------------------------ 1. the laboratory
type Arrow = 'çapraz' | 'köşe' | 'düz';
/** he sprints at the goal from `D` metres, `L` beside the middle, and presses at once. A defender keeps level with him, so that the keeper stays at home */
function shoot(level: number, arrow: Arrow, D: number, L: number, m: 1 | -1, seed: number, team: Side = 0, seats: readonly Side[] = [0], end: 1 | -1 = 1): Shot | null {
  const s = new Sim({ half: 6000, difficulty: level, seed, human: true, seats }, [0.8, 0.8]), I = seats.map(() => newInput()), J = I[seats.indexOf(team)], b = s.ball, p = s.ps[team * 11 + 9], foe = (1 - team) as Side, g = s.gk(foe), guard = s.ps[foe * 11 + 6];
  s.dir = team ? [-end, end] : [end, -end]; s.set = null; s.setPhase('play'); s.now = 1; for (const q of s.ps) { s.resetTo(q); q.off = q !== p && q !== g && q !== guard && !!q.idx; q.x = s.dir[q.team] * -49; q.z = 0; } for (const c of s.people.all) if (c.team === team) c.man = p; else c.man = guard;
  const across = Math.SQRT1_2, stay = () => Object.assign(guard, { x: p.x + end * 0.3, z: p.z + (L > 0 ? -4.6 : 4.6), vx: 0, vz: 0, wx: 0, wz: 0, state: 'move', cool: 9 }); Object.assign(p, { x: end * (F.HX - D), z: L, vx: end * 7.5, face: (end * Math.PI) / 2 }); Object.assign(g, { x: end * (F.HX - 2.7), z: L * 0.15, face: (-end * Math.PI) / 2 }); s.putBall(p.x + end * 0.5, L); b.lastTeam = team; s.gain(p);
  let out: Shot | null = null, z0 = 0, was = 0, swing = false; for (let i = 0; i < 200; i++) {
    stay(); s.meter = [0, 0]; const side = arrow === 'düz' || (arrow === 'köşe' && i < HOLD - 6) ? 0 : m; [J.mx, J.mz] = arrow === 'köşe' && side ? [0, m] : side ? [end * across, m * across] : [end, 0]; J.sprint = true; hold(J, i < HOLD ? 'shoot' : ''); s.step(DT, I);
    if (!swing) { if (p.state === 'kick' && !p.kick?.done) swing = true; else z0 = g.z; }
    for (const e of s.events) {
      if (e.e === 'kick' && e.p === p && b.shot && !out) { const G = s.reach(s.goalX(team)); out = { dist: b.shot.dist, v: hyp(b.vx, b.vz), T: G?.t ?? 9, z: G?.z ?? 99, y: G?.y ?? 9, on: !!G && Math.abs(G.z) < F.GW && G.y < F.GH, end: '', early: (g.z - z0) * Math.sign(G?.z ?? 1), feet: 0, flow: -1, reach: 0 }; }
      if (out && !out.end) { if (e.e === 'goal') out.end = 'gol'; if (e.e === 'save') { out.end = e.caught ? 'tuttu' : 'çeldi'; out.reach = hyp(g.save!.x - g.x, g.save!.z - g.z); } if (e.e === 'post') return { ...out, on: false }; }
    }
    s.events.length = 0; if (out && !out.end) { if (g.state === 'move') out.feet = Math.max(out.feet, hyp(g.vx, g.vz)); if (g.state === 'dive' && g.t < 1.5 * DT && Math.abs(was) > 1.5) out.flow = Math.max(0, g.vz / was); } was = g.vz; if (out?.end || s.phase !== 'play') break;
  } return out;
}
/** the same with other luck, from every place, to both sides and at both ends */
function often(level: number, arrow: Arrow, n: number, team: Side = 0, seats?: readonly Side[]) { const a: Shot[] = []; for (const D of [16, 20, 24]) for (const L of [-8, -3, 3, 8]) for (let i = 0; i < n; i++) { const r = shoot(level, arrow, D, L, i % 2 ? 1 : -1, 300 + i * 7, team, seats, i % 4 < 2 ? 1 : -1); if (r) a.push(r); } return a; }
console.log('1. Hep aynı koşu, hep aynı basış (yakından ve uzaktan, ortadan ve yandan, iki yana, iki kalede)');
{
  const lab = new Map<string, Shot[]>(); for (const [name, level] of LEVELS) for (const arrow of ['çapraz', 'köşe', 'düz'] as const) { const a = often(level, arrow, 28); lab.set(name + arrow, a); console.log(`  ${name.padEnd(6)} ${arrow.padEnd(7)}${line(a)}`); }
  for (const [name] of LEVELS) { const u = share(beaten(lab.get(name + 'çapraz')!)), [lo, hi] = GOALS[name]; check(`${name}: çapraz şut iyi bir şuttur ama anahtar değildir`, u > lo && u < hi, `${pc(u)} (${pc(lo)}-${pc(hi)})`); }
  const all = [...lab.values()].flat(), cross = LEVELS.flatMap(([n]) => beaten(lab.get(n + 'çapraz')!)), near = share(cross.filter((q) => q.dist < 14)), far = share(cross.filter((q) => q.dist > 18)), post = beaten(LEVELS.flatMap(([n]) => lab.get(n + 'köşe')!)), tight = share(post.filter((q) => Math.abs(q.z) > 3.2));
  check('uzaktan vuranın işi yakından vurandan zordur', far < near - 0.1, `14 m içinden ${pc(near)}, 18 m dışından ${pc(far)}`); check('direğin dibine giden top daha çok girer', tight > share(cross) + 0.04, `${pc(tight)}, çapraz ${pc(share(cross))}`);
  const one = beaten(often(0.76, 'çapraz', 28, 0, [0, 1])), two = beaten(often(0.76, 'çapraz', 28, 1, [0, 1])); check('karşılıklı oyunda iki kişi için aynı kaleci', Math.abs(share(one) - share(two)) < 0.1, `${pc(share(one))} - ${pc(share(two))}, ${one.length} ve ${two.length} isabet`);

  console.log('\n2. Kaleci ne yapıyor'); const saved = all.filter((q) => q.end === 'tuttu' || q.end === 'çeldi'), feet = top(all.map((q) => q.feet)), early = all.filter((q) => q.on).map((q) => q.early);
  check('top ayaktan çıkmadan en çok bir adım atar', top(early.map(Math.abs)) < 0.9, `en çok ${n2(top(early.map(Math.abs)))} m, çapraz ortalama ${n2(mean(cross.map((q) => q.early)))} m`); check('düz vurana aldanmaz da bilmez de', Math.abs(mean(LEVELS.flatMap(([n]) => beaten(lab.get(n + 'düz')!)).map((q) => q.early))) < 0.12, `${n2(mean(LEVELS.flatMap(([n]) => beaten(lab.get(n + 'düz')!)).map((q) => q.early)))} m`);
  check('ayaktayken yana kayar, koşmaz', feet < 5.6, `en çok ${n1(feet)} m/s`); const flow = all.map((q) => q.flow).filter((x) => x >= 0); check('adımından dalışa donup kalmadan geçer', flow.length > 50 && mean(flow) > 0.6, `ilk karede hızının ${pc(mean(flow))} kadarı duruyor, ${flow.length} dalış`); check('eldiveni topa değmeden kurtarmaz', saved.length > 50 && top(saved.map((q) => q.reach)) < 1.51, `${saved.length} kurtarış, en uzak ${n2(top(saved.map((q) => q.reach)))} m`);
}

// ------------------------------------------------------------------ 3. matches
/** somebody who runs at the goal, gives the ball away in time and shoots from 22 metres, always the same way */
function match(level: number, arrow: Arrow, i: number) {
  const rival = 1 + (i % 4), s = new Sim({ half: 110, seed: 81200 + i, difficulty: level, human: true, style: STYLES[rival] }, [0.8, 0.8 + (level < 0.6 ? -0.05 : level > 0.85 ? 0.05 : 0)]), I = newInput(), b = s.ball; s.setPhase('kickoff'); let key: BtnName | '' = '', left = 0, next = 0, n = 0;
  for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) {
    const p = s.ctrl, mine = b.owner === p || (s.set?.taker === p && s.set.ready), d = s.dir[0]; if (t % 15 === 0) { // four looks a second, eight directions
      const dx = mine ? d : b.x - p.x, dz = mine ? (Math.abs(p.z) > 9 ? -p.z : 0) : b.z - p.z, x = Math.abs(dx) > 0.55 ? Math.sign(dx) : 0, z = Math.abs(dz) > 0.55 ? Math.sign(dz) : 0, l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = true;
      if (!key && t >= next) { if (mine) { if (hyp(s.goalX(0) - p.x, p.z) < 22) { key = 'shoot'; left = HOLD; n++; } else if (b.owner !== p || !p.idx || s.space(p.x, p.z, 1) < 2.4) { key = 'pass'; left = 7; } } else if (b.owner?.team && hyp(dx, dz) < 4.5) { key = 'tackle'; left = HOLD; } if (key) next = t + left + 25; }
    }
    hold(I, key); if (arrow === 'çapraz' && key === 'shoot') { I.mx = d * Math.SQRT1_2; I.mz = (n % 2 ? 1 : -1) * Math.SQRT1_2; } s.step(DT, I); if (--left <= 0) key = ''; s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  }
  if (s.phase !== 'full' && !s.so) throw Error(`bitmeyen maç: ${level} ${i}`); return s;
}
console.log(`\n3. Maçlar (${MATCHES}'er)\n  seviye ok       G  B  M   gol          kaleyi bulan  gol oldu   rakibin kaleyi bulanı  gol oldu`);
for (const [name, level] of LEVELS) for (const arrow of ['çapraz', 'düz'] as const) {
  const a = Array.from({ length: MATCHES }, (_, i) => match(level, arrow, i)), sum = (f: (s: Sim) => number) => a.reduce((x, s) => x + f(s), 0), w = a.filter((s) => s.score[0] > s.score[1]).length, l = a.filter((s) => s.score[0] < s.score[1]).length, gf = sum((s) => s.score[0]), ga = sum((s) => s.score[1]), on = sum((s) => s.stats.on[0]), his = sum((s) => s.stats.on[1]);
  console.log(`  ${name.padEnd(6)} ${arrow.padEnd(6)} ${String(w).padStart(3)}${String(MATCHES - w - l).padStart(3)}${String(l).padStart(3)}   ${`${(gf / MATCHES).toFixed(2)}-${(ga / MATCHES).toFixed(2)}`.padEnd(12)} ${String(on).padStart(5)}        ${pc(gf / on).padStart(5)}      ${String(his).padStart(5)}                ${pc(ga / his).padStart(5)}`);
  if (arrow === 'çapraz') { const [lo, hi] = GOALS[name], luck = LUCK * Math.sqrt(100 / Math.max(on, 25)); check(`${name}: maçta da her isabet gol değildir`, gf / on > lo - luck && gf / on < hi + luck, `${gf}/${on}`); } if (level < 0.6) check(`${name}, ${arrow}: yine rahat kazanılır`, w >= MATCHES * 0.8 && gf / MATCHES > 3.5, `${w}/${MATCHES}`);
}
console.log(`\n${bad ? `${bad} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
