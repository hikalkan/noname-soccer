// node tools/contest.ts [matches] - one ball and several men who strike at it in the same moment: one of them gets it, and he has earned it
// 1. the moment out of a real match that started this: a header and an overhead kick in one step, and the second one was a goal
// 2. every pair of strikes, at both goals, with teams and numbers swapped: one strike, never two, never none, and nobody has it for his place in the list
// 3. what decides: the cleaner contact, the stronger man, the earlier one. Whoever cannot get to the ball takes it from nobody
// 4. a strike some steps after the ball was sent another way: no full swing at a ball he has not seen, but whoever stands in its way still gets it on his body
// 5. nobody else there: headers, volleys and overhead kicks are what they were
// 6. the men decide themselves: a cross, a forward with his back to goal and a defender. How they come down
// 7. whole matches
// Everything is read off the events and the steps of the real simulation. Every limit is checked; the exit code is 1 when one of them is broken.
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { stance } from '../src/game/strike.ts';
import { BTNS, newInput, type BtnName, type Input, type KickKind, type KickPlan, type Pl } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 16), DT = 1 / 60, hyp = Math.hypot, started = Date.now();
/** steps: nobody sees, decides and moves in less */ const BLIND = 9;
/** m/s: nobody gets that much out of a ball he has not seen */ const FULL = 20;
let bad = 0; const check = (what: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(66)} ${info}`); }, head = (t: string) => console.log(`\n${t}`);
const pct = (n: number, of = 1) => `%${Math.round((100 * n) / (of || 1))}`, mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1), most = (a: number[]) => a.reduce((m, x) => Math.max(m, x), 0), spread = (a: number[]) => Math.max(...a) - Math.min(...a);

// ------------------------------------------------------------------ watching
/** a boot or a forehead has met the ball: `own` = he has struck it, otherwise it has only come off him */
interface Hit { tick: number; p: Pl; kind: KickKind; own: boolean; power: number; /** speed of the ball before and after */ was: number; v: number; /** steps since it was last sent another way, and whether that was after he had made up his mind */ age: number; blind: boolean }
class Watch {
  hits: Hit[] = []; /** swings that found no ball */ air: { tick: number; p: Pl; kind: KickKind }[] = []; clash: { tick: number; p: Pl; on: Pl; /** the whistle went for it */ foul: boolean; /** not two of the same kind */ mixed: boolean }[] = []; goals: { how: KickKind; tick: number }[] = []; /** comes off somebody without a swing */ body: { tick: number; p: Pl }[] = [];
  private mind = new WeakMap<KickPlan, number>(); private met = new WeakSet<KickPlan>(); private over = new WeakSet<KickPlan>(); private s: Sim;
  constructor(s: Sim) {
    this.s = s; const X = s as any, b = s.ball, release = X.release.bind(s), meet = X.meet.bind(s), emit = s.emit.bind(s); let now: Hit | null = null;
    X.meet = (p: Pl, T: number) => { this.mind.set(p.kick!, s.now); meet(p, T); };
    X.release = (p: Pl) => { const k = p.kick!; now = { tick: s.tick, p, kind: k.kind, own: false, power: k.power, was: hyp(b.vx, b.vy, b.vz), v: 0, age: Math.round((s.now - X.turnedAt) / DT), blind: X.turnedAt > (this.mind.get(k) ?? 1e9) }; release(p); now = null; };
    s.emit = (e) => {
      emit(e); if ((e.e === 'kick' || e.e === 'touch') && now && e.p === now.p) { this.hits.push({ ...now, own: e.e === 'kick', v: hyp(b.vx, b.vy, b.vz) }); this.met.add(e.p.kick!); } else if (e.e === 'touch' && !b.owner) this.body.push({ tick: s.tick, p: e.p });
      if (e.e === 'clash' && e.p.kick && e.on.kick?.done /* he has lost it; two men who only run into each other up there both go on */) this.clash.push({ tick: s.tick, p: e.p, on: e.on, foul: false, mixed: e.p.kick.kind !== e.on.kick.kind }); if (e.e === 'goal') this.goals.push({ how: e.how, tick: s.tick });
    };
  }
  /** after every step */
  look() { const c = this.clash.at(-1); if (c?.tick === this.s.tick) c.foul = this.s.phase !== 'play'; for (const p of this.s.ps) { const k = p.kick; if (p.state === 'kick' && k?.done && !this.over.has(k)) { this.over.add(k); if (!this.met.has(k)) this.air.push({ tick: this.s.tick, p, kind: k.kind }); } } }
  /** two different men in one step */
  twice() { const n: [Hit, Hit][] = []; for (let i = 1; i < this.hits.length; i++) if (this.hits[i].tick === this.hits[i - 1].tick) n.push([this.hits[i - 1], this.hits[i]]); return n; }
}

// ------------------------------------------------------------------ a stage in front of a goal
/** metres in the attack's own frame: x = towards the goal, from the place where the ball is met */
interface Man { kind: KickKind; /** he attacks this goal, or he keeps the ball away from it */ att: boolean; idx: number; /** steps after the others */ late?: number; /** metres he is short of the place from which he would strike it cleanly */ off?: number; power?: number; /** degrees between his way to the ball and the goal */ way?: number }
interface Plot { men: Man[]; /** the first team attacks */ first?: boolean; /** the goal on the right */ right?: boolean; seed: number; /** where the ball is met: metres from the goal line, height, from the middle */ at?: [number, number, number]; /** steps until then */ T?: number; steps?: number; /** nothing left to chance */ fixed?: boolean; each?: (g: Scene, i: number) => void }
interface Scene { s: Sim; W: Watch; men: Pl[]; due: number; /** the furthest anybody, and the ball, has gone beyond its own speed in one step, m */ leap: number; jump: number; goal: boolean }
function empty(first: boolean, right: boolean, seed: number, on: (p: Pl) => boolean) {
  const s = new Sim({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), u = right ? 1 : -1; s.phase = 'play'; s.set = null; s.dir = first === right ? [1, -1] : [-1, 1]; s.now = 20; s.sinceKick = 9;
  for (const p of s.ps) { s.resetPl(p); p.off = !on(p); Object.assign(p, { power: 1, skill: 0.8, speed: 1, think: 9, x: -30 * u, z: p.idx * 2 - 11 }); } return { s, u };
}
/** one step, and how far somebody has got without running or flying there */
function step(g: { s: Sim; W: Watch; leap: number; jump: number }) {
  const { s, W } = g, was = s.ps.map((p) => [p.x, p.z]), b = s.ball, x = b.x, y = b.y, z = b.z, v = hyp(b.vx, b.vy, b.vz), n = W.hits.length + W.body.length; s.step(DT, newInput()); W.look();
  for (const p of s.ps) if (!p.off && s.phase === 'play') g.leap = Math.max(g.leap, hyp(p.x - was[p.id][0], p.z - was[p.id][1]) - hyp(p.vx, p.vz) * DT); if (s.phase === 'play') g.jump = Math.max(g.jump, hyp(b.x - x, b.y - y, b.z - z) - Math.max(v, W.hits.length + W.body.length > n ? hyp(b.vx, b.vy, b.vz) : 0) * DT - 0.02); s.events.length = 0;
}
/** everybody goes up for the same ball, just as the game sends them there (Sim.aerials, Sim.traps) */
function play(o: Plot): Scene {
  const first = o.first ?? true, right = o.right ?? true, T = o.T ?? 20, [gap, y, across] = o.at ?? [6, 1.95, -1.5], ids = o.men.map((m) => ((m.att === first ? 0 : 11) + m.idx)), { s, u } = empty(first, right, o.seed, (p) => ids.includes(p.id)), b = s.ball, W = new Watch(s), X = s as any, men = ids.map((i) => s.ps[i]);
  if (o.fixed) { s.rng.next = () => 0.5; s.rng.chance = () => false; } const hx = u * (F.HX - gap), hz = u * across, low = y < 0.6; s.putBall(hx - u * 3, hz + u * (low ? 5 : 9)); b.y = low ? 0.4 : 1; b.last = null; b.lastTeam = first ? 0 : 1; X.launch(hx, y, hz, T * DT);
  const late = Math.max(0, ...o.men.map((m) => m.late ?? 0)), q = s.ghost(), path = Array.from({ length: T + late + 1 }, (_, i) => { if (i) { s.fly(q, DT / 2, false); s.fly(q, DT / 2, false); } return [q.x, q.y, q.z]; });
  o.men.forEach((m, i) => {
    const p = men[i], n = T + (m.late ?? 0), [cx, cy, cz] = path[n], d = s.dir[p.team], plain = !m.att, foot = m.kind === 'shot' || m.kind === 'pass', turn = ((m.way ?? 0) / 180) * Math.PI; if (m.power) p.power = m.power; p.x = cx; p.z = cz; p.face = (Math.PI / 2) * d; if (m.kind === 'bicycle') p.face *= -1;
    s.startKick(p, m.kind, 0.8, plain ? d * Math.cos(turn) : 0, plain ? d * Math.sin(turn) : 0, null); const k: KickPlan & { lead?: number; near?: boolean } = p.kick!; if (plain && !foot) p.aim = Math.atan2(k.ax, k.az); p.face = p.aim; k.fine = 0; k.cx = cx; k.cy = cy; k.cz = cz; const dive = m.kind === 'header' && y < 1.2; if (dive) { p.clip = p.clip.replace('header', 'diveheader'); k.tot = 1.95; k.at = 0.26; } X.meet(p, n * DT); const e = m.off ?? 0; let bx = cx, bz = cz;
    if (foot) { k.first = true; const [gx, gz] = stance(p, k); bx -= gx; bz -= gz; } else {
      k.plain = plain; k.lead = 0; k.near = false; const ax = Math.sin(p.aim), az = Math.cos(p.aim), on = m.kind === 'bicycle' ? -0.15 : m.kind === 'volley' ? 0.57 : dive ? 0.7 : 0.22, side = m.kind === 'volley' ? (p.clip.endsWith('_M') ? 0.55 : -0.55) : 0; bx -= ax * on + az * side; bz -= az * on - ax * side; k.bx = bx; k.bz = bz; p.jx = p.jz = 0;
    }
    /* pushed off his way while he was up: he hangs there and does not get any nearer */ p.x = bx - Math.sin(p.aim) * e; p.z = bz - Math.cos(p.aim) * e; if (e && !foot) { k.bx = p.x; k.bz = p.z; k.cx = cx - Math.sin(p.aim) * e; k.cz = cz - Math.cos(p.aim) * e; }
  });
  const g: Scene = { s, W, men, due: s.tick + T + 1, leap: 0, jump: 0, goal: false }; for (let i = 0; i < (o.steps ?? T + late + 6); i++) { o.each?.(g, i); step(g); if (W.goals.length) g.goal = true; } return g;
}
const WORLDS = [[true, true], [true, false], [false, true], [false, false]] as const;
/** the same plot many times over, in all four worlds: who has struck it, as shares of all */
function many(men: Man[], n: number, o: Partial<Plot> = {}) {
  const r = { n: 0, none: 0, twice: 0, foul: 0, won: men.map(() => 0), share: [] as number[], jump: 0, v: [] as number[], goals: 0 };
  for (const [first, right] of WORLDS) { let mine = 0, all = 0; for (let i = 0; i < n; i++) {
    const g = play({ men, first, right, seed: 1000 + r.n, ...o }), own = g.W.hits.filter((h) => h.own), who = own.length ? g.men.indexOf(own[0].p) : -1; r.n++; r.jump = Math.max(r.jump, g.jump); if (g.goal) r.goals++; if (own.length > 1 || g.W.twice().length) r.twice++; if (who < 0) { if (g.s.phase !== 'play') r.foul++; else r.none++; continue; } r.won[who]++; r.v.push(own[0].v); all++; if (!who) mine++;
  } r.share.push(mine / (all || 1)); } return r;
}

// ------------------------------------------------------------------ 1. the report
head('1. O an  (59., korner: top x 46.29 z -3.58, 4 numara kafa, 16 numara röveşata, aynı adım)');
{
  const men: Man[] = [{ kind: 'header', att: false, idx: 4, way: 20 }, { kind: 'bicycle', att: true, idx: 5 }], N = 400; let two = 0, none = 0, foul = 0, later = 0, headed = 0, struck = 0, goals = 0, stolen = 0, away = 0; const gaps: number[] = [];
  for (let i = 0; i < N; i++) {
    const g = play({ men, first: false, right: true, seed: 300 + i, at: [50 - 46.29, 1.98, -3.58], steps: 60 }), own = g.W.hits.filter((h) => h.own), h = own[0]; if (g.W.twice().length) two++; if (own.length > 1 && own[1].tick - own[0].tick < BLIND) later++; if (!h) { if (g.s.phase !== 'play') foul++; else none++; continue; }
    gaps.push(h.tick - g.due); if (h.p === g.men[0]) { headed++; if (own.length === 1) away++; if (g.goal) stolen++; } else { struck++; if (g.goal) goals++; }
  }
  console.log(`       ${N} kez: kafa ${pct(headed, N)}, röveşata ${pct(struck, N)} (${pct(goals, struck)} gol), faul ${pct(foul, N)}, kimse ${pct(none, N)}`);
  check('aynı topa aynı adımda iki vuruş yok', !two, `${two}`); check('hemen ardından ikinci tam vuruş da yok', !later, `${later}`); check('savunmacı kafayı vurduysa röveşata golü yok', !stolen, `${stolen} gol, uzaklaşan ${away}/${headed}`); check('ikisi de kazanabiliyor, kimse iptal olmuyor', headed > N * 0.25 && struck > N * 0.25 && !none, `${headed} / ${struck}`); check('vuruş topun geldiği adımda', gaps.every((x) => x === 0), `${gaps.length} vuruş`);
}

// ------------------------------------------------------------------ 2. pairs
head('2. Vuruş çiftleri  (iki kale, takımlar ve numaralar yer değiştirir; pay = birincinin)');
{
  const A = (kind: KickKind, o: Partial<Man> = {}): Man => ({ kind, att: true, idx: 9, ...o }), D = (kind: KickKind, o: Partial<Man> = {}): Man => ({ kind, att: false, idx: 4, ...o }), high: Plot['at'] = [6, 1.95, -1.5], knee: Plot['at'] = [8, 0.8, -1], turf: Plot['at'] = [11, 0.2, -1];
  const PAIRS: [string, Man[], Plot['at']][] = [['kafa - kafa', [A('header'), D('header')], high], ['röveşata - kafa', [A('bicycle'), D('header')], high], ['röveşata - röveşata', [A('bicycle'), D('bicycle')], high], ['vole - uçan kafa', [A('volley'), D('header')], knee], ['vole - vole', [A('volley'), D('volley')], knee], ['gelişine şut - gelişine pas', [A('shot'), D('pass')], turf],
    ['gelişine şut - vole', [A('shot'), D('volley')], [9, 0.5, -1]], ['aynı takım: röveşata - kafa', [A('bicycle'), A('header', { idx: 8 })], high], ['üç kişi: röveşata - kafa - kafa', [A('bicycle'), D('header', { way: 50 }), D('header', { idx: 3, way: -50 })], high]];
  for (const [name, men, at] of PAIRS) { const r = many(men, 90, { at }); check(name, !r.twice && !r.none && spread(r.share) < 0.24 && r.won.every((w) => w > r.n * 0.08) && r.jump < 0.02, `${r.n} an, çift ${r.twice}, kimse ${r.none}, faul ${r.foul}, pay ${r.share.map((x) => pct(x)).join(' ')}${men.length > 2 ? ` (${r.won.join(' / ')})` : ''}, ${mean(r.v).toFixed(1)} m/s`); }
  { // the dice always the same: the better one has to get it in every world, whoever stands first in the list
    let odd = 0, n = 0; for (const strong of [0, 1]) for (const [, men, at] of PAIRS.slice(0, 7)) for (const flip of [false, true]) { const pair = men.map((m, i) => ({ ...m, idx: flip ? [4, 9][i] : m.idx, power: i === strong ? 1.15 : 0.9 })), who = WORLDS.map(([first, right]) => { const g = play({ men: pair, first, right, at, seed: 5, fixed: true }), h = g.W.hits.filter((q) => q.own); return h.length === 1 ? g.men.indexOf(h[0].p) : -1; }); n++; if (who.some((w) => w !== who[0] || w < 0)) odd++; }
    check('zar sabitken sonuç kaleye, takıma ve numaraya bağlı değil', !odd, `${n} çift x 4 dünya, ${odd} farklı`);
  }
}

// ------------------------------------------------------------------ 3. what decides
head('3. Kim alır');
{
  const N = 90, H = (o: Partial<Man> = {}): Man => ({ kind: 'header', att: false, idx: 4, ...o }), B = (o: Partial<Man> = {}): Man => ({ kind: 'bicycle', att: true, idx: 9, ...o }), J = (o: Partial<Man> = {}): Man => ({ kind: 'header', att: true, idx: 9, ...o }), of = (a: Man, b: Man) => { const r = many([a, b], N); return { ...r, p: r.won[0] / (r.won[0] + r.won[1] || 1) }; };
  const even = of(B(), H()), short = of(B({ off: 0.35 }), H()), clean = of(B(), H({ off: 0.35 })), big = of(B({ power: 1.15 }), H({ power: 0.92 })), small = of(B({ power: 0.92 }), H({ power: 1.15 }));
  check('temiz temas, uzanana üstün gelir', clean.p > even.p + 0.08 && short.p < even.p - 0.08, `röveşata: uzanan ${pct(short.p)}, eşit ${pct(even.p)}, rakibi uzanan ${pct(clean.p)}`); check('güçlü olan üstün gelir', big.p > small.p + 0.25, `${pct(big.p)} / ${pct(small.p)}`);
  const same = of(J(), H()), early = of(J(), H({ late: 3 })), behind = of(J({ late: 3 }), H()); check('iki kafa: önce çıkan önde, geç kalan da bozabilir', early.p > same.p + 0.05 && behind.p < same.p - 0.05 && early.p < 0.95 && behind.p > 0.05 && !(early.twice + behind.twice + early.none + behind.none), `önce ${pct(early.p)}, aynı an ${pct(same.p)}, 3 adım geç ${pct(behind.p)}, çift ${early.twice + behind.twice}, kimse ${early.none + behind.none}`);
  const first = of(B(), H({ late: 3 })); check('topa önce varan röveşatayı, geç gelen kafa durdurmaz', first.p === 1 && !first.twice && !first.none, `${pct(first.p)}, ${mean(first.v).toFixed(1)} m/s`);
  // a giant who is there but cannot reach it: he must not win a ball he then does not play
  let lost = 0, n = 0; for (const [a, b] of [[B(), H({ off: 0.8, power: 3 })], [H(), B({ off: 0.8, power: 3 })], [J(), H({ off: 0.8, power: 3 })], [H(), J({ off: 0.8, power: 3, late: 2 })]]) { const r = many([a, b], 40); n += r.n; lost += r.n - r.won[0] - r.foul; } check('topa yetişemeyen kimsenin vuruşunu elinden alamaz', !lost, `${n} an, ${lost} boşa giden`);
}

// ------------------------------------------------------------------ 4. a moment later
head('4. Yönü değişen topa vuruş  (biri vurur, öteki kararını önceden vermiş; adım = aradaki süre)');
{
  const row = (kind: KickKind, late: number, at: Plot['at'], first: KickKind) => { const r = { full: 0, own: 0, body: 0, same: 0, v: 0, n: 0 }; for (const [one, right] of WORLDS) for (let i = 0; i < 24; i++) {
    const g = play({ men: [{ kind: first, att: false, idx: 4, way: i * 15 - 180 }, { kind, att: true, idx: 9, late }], first: one, right, at, seed: 70 + i, steps: 20 + late + 12 }), [a, b] = g.men, x = g.W.hits.find((h) => h.p === a && h.own); if (!x) continue;
    r.n++; const y = g.W.hits.find((h) => h.p === b && h.tick >= x.tick); if (y?.own) { r.own++; r.v = Math.max(r.v, y.v); if (y.v > FULL && y.age <= BLIND) r.full++; } if (y && !y.own) r.body++; if (g.W.body.some((h) => h.p === b)) r.body++; if (g.W.twice().length) r.same++; } return r; };
  const high: Plot['at'] = [6, 1.95, -1.5], rows: string[] = []; let full = 0, body = 0, n = 0, same = 0;
  for (const [name, kind, first, at] of [['kafadan sonra röveşata', 'bicycle', 'header', high], ['kafadan sonra kafa', 'header', 'header', high], ['pastan sonra gelişine şut', 'shot', 'pass', [11, 0.2, -1]], ['voleden sonra vole', 'volley', 'volley', [8, 0.8, -1]]] as [string, KickKind, KickKind, Plot['at']][]) {
    rows.push(`       ${name.padEnd(28)} ${[1, 2, 3, 5, 8].map((late) => { const r = row(kind, late, at, first); full += r.full; body += r.body; n += r.n; same += r.same; return `${late}: vuruş ${r.own} beden ${r.body}`.padEnd(26); }).join('')}`);
  }
  console.log(rows.join('\n')); check('görmediği topa tam güçle vuran yok', !full && !same, `${n} an, ${full} tam vuruş`); check('ama yolunda duranın bedeninden seker', body > 0, `${body} sekme`);
  { // the ball comes off somebody long before: he sees where it goes and plays it as he likes
    const AGE = [6, 11, 13, 15, 17, 20], of = (kind: KickKind, at: Plot['at']) => AGE.map((age) => { let own = 0, v = 0; for (let i = 0; i < 60; i++) { const h = play({ men: [{ kind, att: true, idx: 9 }], seed: 40 + i, T: 24, at, each: (q, k) => { if (k === 25 - age) q.s.emit({ e: 'touch', p: q.s.ps[0], v: 5 }); } }).W.hits.find((q) => q.own); if (h) { own++; v += h.v; } } return [own / 60, v / (own || 1)]; });
    for (const [name, kind, at] of [['röveşata', 'bicycle', high], ['gelişine şut', 'shot', [11, 0.2, -1]]] as [string, KickKind, Plot['at']][]) { const r = of(kind, at), v = r.map(([n, x]) => n * x); check(`${name}: ne kadar gördüyse o kadar kendi vuruşu`, r[0][0] === 0 && r[5][0] === 1 && r[5][1] > 26 && v.every((x, i) => !i || x >= v[i - 1] - 0.5), AGE.map((a, i) => `${a}: ${pct(r[i][0])} ${r[i][1].toFixed(0)} m/s`).join(', ')); }
  }
}

// ------------------------------------------------------------------ 5. alone
head('5. Tek başına');
for (const [name, kind, at, least] of [['röveşata', 'bicycle', [6, 1.95, -1.5], 29], ['kafa şutu', 'header', [6, 1.95, -1.5], 20], ['vole', 'volley', [8, 0.8, -1], 29], ['gelişine şut', 'shot', [11, 0.2, -1], 26]] as [string, KickKind, Plot['at'], number][]) { const r = many([{ kind, att: true, idx: 9 }], 60, { at, steps: 60 }); check(name, r.won[0] === r.n && !r.twice && mean(r.v) > least, `${r.won[0]}/${r.n}, ${mean(r.v).toFixed(1)} m/s, gol ${pct(r.goals, r.n)}`); }
{ const r = many([{ kind: 'header', att: false, idx: 4, way: 15 }], 60, { steps: 60 }); check('savunmacının kafayla uzaklaştırması', r.won[0] === r.n && !r.goals && mean(r.v) > 14, `${r.won[0]}/${r.n}, ${mean(r.v).toFixed(1)} m/s`); }

// ------------------------------------------------------------------ 6. they decide themselves
head('6. Ortaya kendi kararlarıyla çıkanlar  (sırtı kaleye dönük forvet, arkasında savunmacı)');
{
  const r = { n: 0, bike: 0, head: 0, rest: 0, twice: 0, met: 0, goals: 0, leap: 0, jump: 0, cut: 0, stuck: 0, alone: 0, tried: 0, lost: 0 };
  for (const marked of [true, false]) for (const [first, right] of WORLDS) for (let i = 0; i < 50; i++) {
    const A = first ? 9 : 20, D = first ? 15 : 4, { s, u } = empty(first, right, 7000 + i, (p) => p.id === A || (marked && p.id === D)), a = s.ps[A], d = s.ps[D], b = s.ball, W = new Watch(s), g = { s, W, leap: 0, jump: 0 }, hx = u * (F.HX - 5 - (i % 4)), hz = u * ((i % 5) - 2), side = i % 2 ? 1 : -1, X = s as any;
    s.putBall(hx - u * 2, hz + side * 15); b.y = 0.4; b.lastTeam = first ? 0 : 1; X.launch(hx, 1.95, hz, 1); s.now = 20 + (i % 2); s.sinceKick = 0; for (let k = 0; k < 10 && !X.airy(a); k++) s.now++; const stand = () => { if (a.state === 'move') Object.assign(a, { x: hx - u * (0.1 + (i % 3) * 0.1), z: hz, vx: 0, vz: 0, face: (-Math.PI / 2) * u }); if (marked && d.state === 'move') Object.assign(d, { x: hx + u * (0.45 + (i % 4) * 0.1), z: hz + 0.2 * side, vx: 0, vz: 0, face: (-Math.PI / 2) * u }); };
    let bike: KickPlan | null = null, out = false; for (let k = 0; k < 230 && (k < 64 || a.state !== 'move' || (marked && d.state !== 'move')); k++) { if (k < 60 && !W.hits.length) stand(); step(g); if (a.kick?.kind === 'bicycle') bike = a.kick; if (bike && !out && a.kick !== bike) { out = true; if (a.state === 'down') r.cut++; } if (s.phase !== 'play') break; }
    const h = W.hits.find((q) => q.own); if (!marked) { r.tried++; if (h?.kind === 'bicycle' && h.v > FULL) r.alone++; continue; } r.n++; r.leap = Math.max(r.leap, g.leap); r.jump = Math.max(r.jump, g.jump); if (W.twice().length) r.twice++; if (bike && out && W.hits.some((q) => q.p === d) && !W.hits.some((q) => q.p === a)) r.lost++; if (W.clash.length) r.met++; if (W.goals.length) r.goals++; if (!h) r.rest++; else if (h.p === a) r.bike++; else r.head++; if (s.phase === 'play' && a.state !== 'move') r.stuck++;
  }
  console.log(`       ${r.n} orta: forvet ${pct(r.bike, r.n)}, savunmacı ${pct(r.head, r.n)}, kimse ${pct(r.rest, r.n)}, çarpışma ${pct(r.met, r.n)}, gol ${pct(r.goals, r.n)}`);
  check('çift vuruş yok, ikisi de alabiliyor', !r.twice && r.bike > r.n * 0.2 && r.head > r.n * 0.2, `çift ${r.twice}`); check('kimse yoksa röveşata her zamanki gibi', r.alone > r.tried * 0.9, `${r.alone}/${r.tried}`); check('topu kaptıran röveşatasını bitirip kendi iniyor', r.lost > 10 && !r.cut && !r.stuck, `${r.lost} iniş, yarıda kesilen ${r.cut}`); check('kimse ve top sıçramıyor', r.leap < 0.09 && r.jump < 0.02, `hızının ötesinde adam en çok ${r.leap.toFixed(3)}, top ${r.jump.toFixed(3)} m`);
}

// ------------------------------------------------------------------ 7. matches
head(`7. Maçlar  (${MATCHES}: yarısı rastgele tuşlu bir kişiyle)`);
{
  const T = { twice: 0, blind: 0, next: 0, hits: 0, clash: 0, mixed: 0, foul: 0, void: 0, air: 0, goals: 0, steps: 0 }, kinds: Record<string, number> = {}, how: Record<string, number> = {}, list: string[] = [], AIR = ['header', 'volley', 'bicycle']; const t0 = performance.now();
  for (let m = 0; m < MATCHES; m++) {
    const human = m % 2 === 1, s = new Sim({ half: 110, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 5200 + m, human }, [0.8, 0.8]), W = new Watch(s), I = newInput(); let r = 77 + m, key: BtnName = 'pass', left = 0; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647), hold = (J: Input, k: BtnName, on: boolean) => { const q = J[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.down = on; q.t = on ? q.t + DT : 0; }; s.setPhase('kickoff');
    for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) {
      if (human) { const c = s.ctrl, b = s.ball; if (t % 20 === 0) { const a = b.owner === c ? Math.atan2(s.dir[0], -c.z * 0.03) : Math.atan2(b.x - c.x, b.z - c.z); I.mx = Math.sin(a); I.mz = Math.cos(a); I.sprint = rnd() < 0.7; } if (left <= 0 && rnd() < 0.03) { key = (['pass', 'lob', 'shoot', 'through'] as const)[Math.floor(rnd() * 4)]; left = 4 + Math.floor(rnd() * 24); } for (const q of BTNS) hold(I, q, q === key && left > 0); left--; }
      s.step(DT, I); W.look(); T.steps++; for (const k of BTNS) I[k].pressed = I[k].released = false; s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    const at = (h: Hit) => `maç ${m} adım ${h.tick}: ${h.p.id} ${h.kind} ${h.was.toFixed(0)}→${h.v.toFixed(0)} m/s`; for (const [a, b] of W.twice()) { T.twice++; list.push(`çift ${at(a)} + ${at(b)}`); }
    W.hits.forEach((h, i) => { T.hits++; if (h.own) kinds[h.kind] = (kinds[h.kind] ?? 0) + 1; const l = W.hits[i - 1]; if (h.own && h.blind && h.age <= BLIND && h.v > FULL) { T.blind++; if (!l || l.tick !== h.tick) list.push(`görmeden (${h.age}) ${at(h)}`); } if (l && h.tick - l.tick === 1 && h.own && l.p !== h.p) T.next++; }); T.clash += W.clash.length; T.mixed += W.clash.filter((c) => c.mixed).length; for (const c of W.clash) if (c.foul) T.foul++; else if (!W.hits.some((h) => h.p === c.p && h.tick >= c.tick && h.tick < c.tick + 8)) { T.void++; list.push(`kazanan vuramadı: maç ${m} adım ${c.tick}: ${c.p.id} üstüne ${c.on.id}`); } T.air += W.air.filter((q) => AIR.includes(q.kind)).length; for (const g of W.goals) { T.goals++; how[g.how] = (how[g.how] ?? 0) + 1; }
  }
  const per = (x: number) => (x / MATCHES).toFixed(2), show = (o: Record<string, number>, only?: string[]) => Object.entries(o).filter(([k]) => !only || only.includes(k)).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${per(v)}`).join(', ');
  console.log(`       maç başına: ${show(kinds, AIR)}, havada boşa ${per(T.air)}, hava düellosu ${per(T.clash)} (kafa - röveşata gibi karışık ${per(T.mixed)}, düdük ${per(T.foul)}, kazananı vuramayan ${per(T.void)}), gol ${per(T.goals)} (${show(how)}), adım ${((performance.now() - t0) / T.steps).toFixed(4)} ms`); for (const l of list.slice(0, 12)) console.log(`       ${l}`);
  check('aynı adımda iki vuruş yok', !T.twice, `${T.twice} (${T.hits} temas)`); check('bir önceki adımda vurulmuş topa vuran yok', !T.next, `${T.next}`); check('yönü değişen topa görmeden tam vuruş yok', !T.blind, `${T.blind}`); check('düelloyu kazanan topu da oynuyor', T.void <= MATCHES * 0.1, `${T.void}/${T.clash}`); check('kafa, vole ve röveşata yaşıyor', (kinds.header ?? 0) / MATCHES > 6 && (kinds.volley ?? 0) + (kinds.bicycle ?? 0) > MATCHES * 0.5, show(kinds, AIR));
}
console.log(bad ? `\n${bad} HATA, ${((Date.now() - started) / 1000).toFixed(0)} s` : `\nhepsi sınırların içinde, ${((Date.now() - started) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
