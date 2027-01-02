// node tools/crossduel.ts [crosses] - an overhead kick and a header go for the same cross: does the earlier and the cleaner one get it, whoever he is?
// 1. laboratory: one of them so many steps before the other, both ends, both teams: a defender who heads it away from an overhead kick, and a striker who heads it in over a defender who clears it that way
// 2. free crosses nobody has tuned anything to: other places, heights and flights than in contest.ts. A defender on the side the ball comes from, one behind the striker, none at all; every cross also in the mirror
// 3. a person at either end of it, as player one and as player two, against the computer and against each other
// 4. the real skeletons: whoever gets it has his boot or his forehead at the ball, and how near the other one is who comes one step later
// Everything is read off the events and the steps of the real simulation. Every limit is checked; the exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type KickKind, type KickPlan, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const N = +(process.argv[2] ?? 240), DT = 1 / 60, hyp = Math.hypot, T0 = Date.now(), G = globalThis as any;
let bad = 0; const check = (what: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok ' : 'BAD'} ${what.padEnd(70)} ${info}`); }, pct = (n: number, of: number) => `${Math.round((100 * n) / (of || 1))}%`;
type Who = 'boot' | 'head' | 'none';

// ------------------------------------------------------------------ the pitch
/** the attack goes to the right or to the left, and the first or the second team has it */
const WORLDS = [[true, true], [true, false], [false, true], [false, false]] as const;
function pitch(first: boolean, right: boolean, seed: number, people: readonly (0 | 1)[] = [], luck = 0.76) {
  const s = new Sim({ half: 600, difficulty: luck, seed, human: !!people.length, ...(people.length ? { seats: people } : {}) }, [0.8, 0.8]), u = right ? 1 : -1, a = s.ps[first ? 9 : 20], d = s.ps[first ? 15 : 4]; s.phase = 'play'; s.set = null; s.dir = first === right ? [1, -1] : [-1, 1]; s.now = 20; s.sinceKick = 9;
  for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== d; Object.assign(p, { power: 1, skill: 0.8, speed: 1, think: 9, x: -30 * u, z: p.idx * 2 - 11 }); } return { s, X: s as any, u, a, d, b: s.ball };
}
/** who has struck it, and how often somebody has */
function watch(s: Sim, a: Pl) {
  const w = { first: 'none' as Who, kicks: [] as { p: Pl; kind: KickKind; tick: number; v: number }[], clash: 0, goal: false }, b = s.ball, emit = s.emit.bind(s);
  s.emit = (e) => { emit(e); if (e.e === 'kick') { w.kicks.push({ p: e.p, kind: e.kind, tick: s.tick, v: hyp(b.vx, b.vy, b.vz) }); if (w.first === 'none') w.first = e.p === a ? 'boot' : 'head'; } if (e.e === 'clash') w.clash++; if (e.e === 'goal') w.goal = true; }; return w;
}

// ------------------------------------------------------------------ 1. so many steps before the other
/** both have gone up and will be there; `late` = steps the header comes after the boot, below 0 = before it; `short` = metres the header is short of it, `power` = how strong he is; `turned` = the striker heads it, the defender clears it overhead */
interface Lab { y?: number; short?: number; power?: number; turned?: boolean }
function lab(late: number, first: boolean, right: boolean, seed: number, { y = 1.95, short = 0, power = 1, turned = false }: Lab) {
  const { s, X, u, a, d, b } = pitch(first, right, seed), T = 20, hx = u * (F.HX - 6), hz = -1.5 * u, [boot, head] = turned ? [d, a] : [a, d]; head.power = power; s.putBall(hx - 3 * u, hz + 9 * u); b.y = 1; b.last = null; b.lastTeam = first ? 0 : 1; X.launch(hx, y, hz, T * DT); const w = watch(s, boot), q = s.ghost(), path: number[][] = [[q.x, q.y, q.z]]; for (let i = 0; i < T + 9; i++) { s.fly(q, DT / 2, false); s.fly(q, DT / 2, false); path.push([q.x, q.y, q.z]); }
  for (const [p, kind, n] of [[boot, 'bicycle', T + Math.max(0, -late)], [head, 'header', T + Math.max(0, late)]] as [Pl, KickKind, number][]) {
    const [cx, cy, cz] = path[n], plain = p === d, off = p === head ? short : 0; p.x = cx; p.z = cz; p.face = (Math.PI / 2) * (p === boot ? -s.dir[p.team] : s.dir[p.team]); s.startKick(p, kind, 0.8, plain ? -u : 0, 0, null); const k: KickPlan & { lead?: number; near?: boolean } = p.kick!; if (plain && p === head) p.aim = Math.atan2(-u, 0); p.face = p.aim; X.meet(p, n * DT);
    const on = (p === head ? 0.22 : -0.15) + off, ax = Math.sin(p.aim), az = Math.cos(p.aim); Object.assign(k, { fine: 0, plain, lead: 0, near: false, cx: cx - ax * off, cy, cz: cz - az * off, bx: cx - ax * on, bz: cz - az * on }); p.x = k.bx!; p.z = k.bz!; p.jx = p.jz = 0;
  }
  let whistle = false; for (let i = 0; i < T + 12 && s.phase === 'play'; i++) { s.step(DT, newInput()); s.events.length = 0; if (s.phase !== 'play') whistle = true; } return { ...w, whistle };
}
console.log('1. One before the other  (share of the header by the steps it comes after the boot, without the fouls)');
{
  const share = (late: number, o: Lab = {}) => { const r = { head: 0, n: 0, twice: 0, lost: 0, ends: [0, 0] }; for (const [first, right] of WORLDS) for (let i = 0; i < 90; i++) { const w = lab(late, first, right, 4000 + i, o); if (w.kicks.length > 1 && w.kicks[1].tick - w.kicks[0].tick < 9) r.twice++; if (w.first === 'none') { if (!w.whistle) r.lost++; continue; } r.n++; if (w.first === 'head') { r.head++; r.ends[+right]++; } } return { ...r, p: r.head / r.n }; }, L = [-3, -2, -1, 0, 1, 2, 3];
  for (const [name, o] of [['the defender heads it, 1.95 m', {}], ['the same, 2.25 m', { y: 2.25 }], ['the striker heads it, 1.95 m', { turned: true }]] as [string, Lab][]) {
    const r = L.map((l) => share(l, o)), at = (l: number) => r[L.indexOf(l)].p, sum = (g: (x: (typeof r)[0]) => number) => r.reduce((n, x) => n + g(x), 0); console.log(`      ${name.padEnd(30)} ${L.map((l, i) => `${l > 0 ? '+' : ''}${l}: ${pct(r[i].head, r[i].n)}`).join('  ')}`);
    check('first is first: two steps behind a boot, one behind a forehead is too late', [-3, -2, -1].every((l) => at(l) === 1) && at(2) === 0 && at(3) === 0, `${pct(at(-1), 1)} / ${pct(at(2), 1)}`); check('a forehead right behind a boot has some of it, less than one in time', at(1) > 0.1 && at(1) < at(0) - 0.05 && at(0) < 0.7, `${pct(at(1), 1)} < ${pct(at(0), 1)}`);
    check('one strike, never two and never none, and the same at both ends', !sum((x) => x.twice) && !sum((x) => x.lost) && r.every((x) => Math.abs(x.ends[0] - x.ends[1]) < 0.12 * x.n), `${sum((x) => x.n)} duels, ${sum((x) => x.twice)} double, ${sum((x) => x.lost)} lost, ${r.map((x) => x.ends.join('/')).join(' ')}`);
  }
  const clean = share(1), far = share(1, { short: 0.35 }), giant = share(1, { short: 0.8, power: 3 }); check('who only just gets a forehead there has less of it', far.p < clean.p - 0.08, `clean ${pct(clean.p, 1)}, stretched ${pct(far.p, 1)}`); check('who does not get there takes it from nobody, however strong', !giant.head && !giant.lost, `${giant.n} duels, ${giant.head + giant.lost} taken`);
}

// ------------------------------------------------------------------ 2. free crosses
/** metres in the attack's own frame: x = towards the goal, z = towards the wing the ball comes from */
interface Cross { seed: number; gap: number; wide: number; far: number; y: number; T: number; /** the striker and the defender, from where it would come down */ a: [number, number]; d: [number, number] | null; side: number; mid: number }
const dice = new Rng(90210), cross = (i: number, d: Cross['d'] | 'near' | 'behind'): Cross => { const R = dice, side = i % 2 ? 1 : -1; return { seed: 52000 + i, side, gap: R.range(4.5, 9), wide: R.range(11, 18), far: R.range(0, 4), y: R.range(1.7, 2.15), T: R.range(0.85, 1.2), mid: R.range(-2.5, 2.5), a: [R.range(-0.4, 0), R.range(-0.25, 0.25)], d: d === 'near' ? [R.range(0.1, 0.5), R.range(0.35, 0.75)] : d === 'behind' ? [R.range(0.5, 0.9), R.range(-0.35, 0.1)] : d }; };
interface Play { first?: boolean; right?: boolean; /** who is a person: the striker, the defender */ hands?: [boolean, boolean]; /** the dice know left and right on the pitch: for the same duel at the other end they fall the other way round */ turn?: boolean; each?: (s: Sim, a: Pl, d: Pl, w: ReturnType<typeof watch>) => void }
function free(c: Cross, o: Play = {}) {
  const first = o.first ?? true, right = o.right ?? true, [ha, hd] = o.hands ?? [false, false], t = first ? 0 : 1, seats = ([0, 1] as const).filter((q) => (q === t ? ha : hd)), { s, X, u, a, d, b } = pitch(first, right, c.seed, seats), hx = u * (F.HX - c.gap), hz = c.mid * u, sd = c.side * u; if (!c.d) d.off = true; if (o.turn) { const range = s.rng.range.bind(s.rng); s.rng.range = (lo, hi) => (lo === -hi ? -range(lo, hi) : range(lo, hi)); }
  s.putBall(hx - u * c.far, hz + sd * c.wide); b.y = 0.4; b.lastTeam = t; X.launch(hx, c.y, hz, c.T); s.now = 20 + (c.seed % 2); s.sinceKick = 0; for (let k = 0; k < 10 && !X.airy(a); k++) s.now++;      // one of the four in ten who try it
  const I = seats.length ? seats.map(() => newInput()) : [newInput()], w = watch(s, a), men: [Pl, [number, number] | null][] = [[a, c.a], [d, c.d]], plan = new Map<Pl, { kind: KickKind; due: number }>(), hold = (J: Input, k: BtnName, on: boolean) => { const q = J[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; }; let cut = false, steps = 0, leap = 0;
  for (; steps < 260; steps++) {
    for (const [p, at] of men) if (at && p.state === 'move' && !w.kicks.length && steps < c.T * 60 + 6) Object.assign(p, { x: hx + u * at[0], z: hz + sd * at[1], vx: 0, vz: 0, face: (-Math.PI / 2) * u });
    seats.forEach((q, i) => { const p = q === t ? a : d, J = I[i]; if (!w.kicks.length) s.people.all.find((h) => h.team === q)!.man = p; hold(J, p === a ? 'shoot' : 'lob', steps > c.T * 60 - 32 && !p.kick && !w.kicks.length); J.mx = p === a || w.kicks.length ? 0 : -u; J.mz = 0; });
    const was = men.map(([p]) => [p.x, p.z]); s.step(DT, seats.length ? I : I[0]); o.each?.(s, a, d, w); for (const J of I) for (const k of BTNS) J[k].pressed = J[k].released = false; s.events.length = 0; if (s.phase !== 'play') break; men.forEach(([p], i) => { if (!p.off) leap = Math.max(leap, hyp(p.x - was[i][0], p.z - was[i][1]) - hyp(p.vx, p.vz) * DT); });
    for (const [p] of men) if (p.kick && !plan.has(p)) plan.set(p, { kind: p.kick.kind, due: s.tick + Math.ceil((p.kick.at - p.t) * 60) }); if (a.state === 'down' && plan.get(a)?.kind === 'bicycle') cut = true; if (w.kicks.length && a.state === 'move' && d.state === 'move' && steps > c.T * 60 + 20) break;
  }
  const A = plan.get(a), D = plan.get(d); return { ...w, both: A?.kind === 'bicycle' && D?.kind === 'header', after: A && D ? D.due - A.due : 0, over: A?.kind === 'bicycle', cut, leap, up: s.phase === 'play' && a.state !== 'move' };
}
type Run = ReturnType<typeof free>; const tell = (a: Run[]) => { const n = a.length, h = a.filter((r) => r.first === 'head').length, k = a.filter((r) => r.first === 'boot').length; return { n, h, k, goals: a.filter((r) => r.goal).length, text: `${n} duels: header ${pct(h, n)}, overhead kick ${pct(k, n)}, goal ${pct(a.filter((r) => r.goal).length, n)}` }; };
console.log(`\n2. Free crosses  (${N} each, other ones than in contest.ts)`); const near = Array.from({ length: N }, (_, i) => cross(i, 'near')), behind = Array.from({ length: N }, (_, i) => cross(i, 'behind'));
{
  const all = (cs: Cross[]) => cs.map((c, i) => free(c, { first: i % 4 < 2, right: i % 8 < 4 })), a = all(near), b = all(behind), both = [...a, ...b].filter((r) => r.both), na = tell(a.filter((r) => r.both)), nb = tell(b.filter((r) => r.both)); console.log(`      on the side it comes from  ${na.text}\n      behind the striker         ${nb.text}`);
  const by = [[-99, -2], [-1, -1], [0, 0], [1, 1], [2, 99]].map(([lo, hi]) => tell(both.filter((r) => r.after >= lo && r.after <= hi))), name = ['2 or more before', '1 before', 'together', '1 after', '2 or more after']; console.log(`      the header's step: ${by.map((x, i) => `${name[i]} ${x.h}/${x.n}`).join(', ')}`);
  check('both of them get some', tell(both).h > both.length * 0.2 && tell(both).k > both.length * 0.2, tell(both).text); check('the place he has taken counts', na.h / na.n > nb.h / nb.n + 0.1, `${pct(na.h, na.n)} > ${pct(nb.h, nb.n)}`); check('whoever is there two steps before has it', by[0].h === by[0].n && !by[4].h, `${by[0].n} and ${by[4].n}`);
  check('one strike, and a cleared ball is no goal', ![...a, ...b].some((r) => (r.kicks.length > 1 && r.kicks[1].tick - r.kicks[0].tick < 9) || (r.first === 'head' && r.goal)), `${a.length + b.length} crosses`); const lost = both.filter((r) => r.first === 'head'); check('who loses it comes down the way he went up', lost.length > 20 && !both.some((r) => r.cut) && !lost.some((r) => r.up) && Math.max(...both.map((r) => r.leap)) < 0.09, `${lost.length} landings, ${both.filter((r) => r.cut).length} cut short, nobody jumps more than ${Math.max(...both.map((r) => r.leap)).toFixed(3)} m`);
  const odd = [...near, ...behind].filter((c, i) => free(c, { first: i % 2 > 0, right: true }).first !== free(c, { first: i % 2 > 0, right: false, turn: true }).first).length; check('the same cross in the mirror, the same man', !odd, `${2 * N} crosses, ${odd} differ`);
  const alone = near.map((c, i) => free({ ...c, d: null }, { first: i % 4 < 2, right: i % 8 < 4 })).filter((r) => r.over), hit = alone.filter((r) => r.kicks[0]?.kind === 'bicycle' && r.kicks[0].v > 20); check('unmarked it is the overhead kick it always was', alone.length > N * 0.5 && hit.length > alone.length * 0.97, `${hit.length}/${alone.length}, goal ${pct(alone.filter((r) => r.goal).length, alone.length)}`);
}

// ------------------------------------------------------------------ 3. people
console.log('\n3. A person, and the computer');
{
  const cs = [...near, ...behind], run = (hands: [boolean, boolean], first: boolean) => tell(cs.map((c, i) => free(c, { first, right: i % 4 < 2, hands })).filter((r) => r.both)), rows = ([['two people', [true, true]], ['a person overhead', [true, false]], ['a person heads it', [false, true]], ['two computers', [false, false]]] as [string, [boolean, boolean]][]).map(([name, hands]) => ({ name, p: [true, false].map((first) => run(hands, first)) }));
  for (const { name, p } of rows) { console.log(`      ${name.padEnd(18)} attack by the first team  ${p[0].text}\n      ${''.padEnd(18)} attack by the second     ${p[1].text}`); check(`${name}: both can win it`, p.every((x) => x.n > cs.length * 0.3 && x.h > x.n * 0.1 && x.k > x.n * 0.1), p.map((x) => `${pct(x.h, x.n)} / ${pct(x.k, x.n)}`).join(', ')); }
  const [one, two] = rows[0].p; check('player one and player two: the same duel', Math.abs(one.h / one.n - two.h / two.n) < 0.1, `header ${pct(one.h, one.n)} / ${pct(two.h, two.n)}`);
}

// ------------------------------------------------------------------ 4. real skeletons
console.log('\n4. Skeletons  (air between boot or forehead and the ball at the strike)');
{
  const V3 = THREE.Vector3, BONES = JSON.parse(readFileSync(new URL('../public/assets/player.json', import.meta.url), 'utf8')).bones, KEEPER = JSON.parse(readFileSync(new URL('../public/assets/keeper.json', import.meta.url), 'utf8')).bones, R = new Rng(7); Math.random = () => R.next();
  // the real Actors with real bones, as in contacts.ts; only skin and canvas are left out
  G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(look.keeper ? KEEPER : BONES), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; }; G.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; G.window = G;
  registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
  const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera(), mid = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 9;
  const line = (q: number[], L: number[][]) => { let m = 9; for (let i = 0; i + 1 < L.length; i++) { const u = L[i + 1].map((x, j) => x - L[i][j]), w = q.map((x, j) => x - L[i][j]), t = Math.max(0, Math.min(1, (w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) / (u[0] * u[0] + u[1] * u[1] + u[2] * u[2] || 1))); m = Math.min(m, hyp(w[0] - u[0] * t, w[1] - u[1] * t, w[2] - u[2] * t)); } return m; };
  /** from his boot or his forehead to a ball at `q` */
  const air = (A: any, p: Pl, boot: boolean, q: number[]) => { const o = A.a[p.id], at = (b: string, x = 0, y = 0, z = 0) => { const v = A.joint(o, o.view.rig.idx[b], new V3(), x, y, z); return [v.x, v.y, v.z]; }, e = p.clip.endsWith('_M') ? 'L' : 'R'; return (boot ? line(q, [at('foot' + e, 0, -0.045, -0.045), at('foot' + e, 0, -0.02, 0.03), at('toe' + e, 0, 0.012, 0), at('toe' + e, 0, 0.01, 0.065)]) - 0.05 : line(q, [at('head', 0, 0.02), at('head', 0, 0.15, 0.01)]) - 0.11) - F.BALL; };
  /** in the picture of the strike: whoever has struck it, and the other one when he would be there one step later */ const own: Record<Who, number[]> = { head: [], boot: [], none: [] }, next: Record<Who, number[]> = { head: [], boot: [], none: [] };
  for (const [i, c] of [...near, ...behind].entries()) {
    if (i % 2) continue; let A: any = null, n = 0, seen = false; free(c, { first: i % 4 < 2, right: i % 8 < 4, each: (s, a, d, w) => {
      if (!A) { A = new Actors(s, TEAM, TEAM); A.sync(true); } if (seen) return; A.prev(); A.update(DT, 1, CAM, ++n * DT, 900); const h = w.kicks[0]; if (!h) return; seen = true; const k = h.p.kick!, o = h.p === a ? d : a, l = o.kick, q = [k.cx!, k.cy!, k.cz!]; if (!/^(header|bicycle)$/.test(k.kind)) return;
      own[h.p === a ? 'boot' : 'head'].push(air(A, h.p, h.p === a, q)); if (l && !l.done && o.state === 'kick' && (l.kind === 'header' || l.kind === 'bicycle') && l.at - o.t < 0.02) next[o === a ? 'boot' : 'head'].push(air(A, o, o === a, q));
    } });
  }
  const cm = (a: number[]) => `${(mid(a) * 100).toFixed(1)} cm (${a.length})`; for (const k of ['head', 'boot'] as const) check(`whoever has it: ${k === 'head' ? 'forehead' : 'boot'} at the ball`, own[k].length > 5 && Math.max(...own[k]) < 0.08, `${own[k].length} strikes, at most ${(Math.max(...own[k]) * 100).toFixed(1)} cm of air`);
  check('one step behind, a forehead is nearer to the ball than a boot', next.head.length > 5 && next.boot.length > 5 && mid(next.head) < mid(next.boot) - 0.05, `in the middle of all: forehead ${cm(next.head)}, boot ${cm(next.boot)}`);
}
console.log(bad ? `\n${bad} BAD, ${((Date.now() - T0) / 1000).toFixed(0)} s` : `\nall within the limits, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
