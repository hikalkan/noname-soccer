// node --experimental-transform-types tools/slideturf.ts [matches] [first seed] [duels 0|1] - a leg of a slide is in the turf: which part of it, and what has put it there? tools/tackleboot.ts only says how deep. The same duels and the same matches
// The leg is measured after each hand that is laid on it: the pose of src/player/body.ts, then `unfold`, `lay` and `weigh` of src/game/slideleg.ts. Nothing of the match is changed or judged
// Part 4 looks into that pose: how deep his leg was before `legsUp` of body.ts has lifted it out of the turf, and what was left of that afterwards
// One match again, without the duels: tools/slideturf.ts 1 502 0. Limits are written here on purpose, not imported. The exit code is 1 when one is broken
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';

const W: any = globalThis, V3 = THREE.Vector3, DT = 1 / 60, DEG = 180 / Math.PI, MATCHES = +(process.argv[2] ?? 32), FIRST = +(process.argv[3] ?? 500), DUELS = process.argv[4] !== '0'; let bad = 0, dice = new Rng(7); Math.random = () => dice.next();
/** metres: the ball, a boot, and as deep as a leg may be in the turf (tools/tackleboot.ts has the same); steps he runs before a duel; degrees the toes of a boot come up towards the shin at most (GOES in body.ts) */
const BALL = 0.11, BOOT = 0.05, TURF = 0.02, RUN = 18, TOES_UP = -37;
/** so many slides are shown picture by picture, from so many pictures before the worst one until so many after it */
const SHOWN = 4, FROM = 4, TO = 3;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(56)} ${note}`); };

// the real Actors with real bones; only skin and canvas are left out, see slidefoot.ts
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8')).bones]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
W.document = { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} }, CAM = new THREE.PerspectiveCamera();

// ---------------------------------------------------------------- what is measured
const SIDES = ['L', 'R'], PARTS = ['shin', 'foot', 'toe'], NAMES = ['diz', 'topuk', 'burun'], HINGE = new V3(1, 0, 0), HANDS = ['gövde', 'unfold', 'lay', 'weigh', 'resim'];
/** both legs after one of HANDS. high = [left, right][knee, heel, toes], m above the turf; toes = [left, right], degrees they point down, seen from the shin, less than 0 = up */
interface Look { by: string; high: number[][]; toes: number[] }
const measure = (G: Rig, sy: number, by: string): Look => ({ by, high: SIDES.map((n) => PARTS.map((b) => G.lowest(2, G.idx[b + n]) * sy)), toes: SIDES.map((n) => new THREE.Euler().setFromQuaternion(G.list[G.idx['foot' + n]].quaternion, 'XZY').x * DEG) });
/** How many cm the lowest point of a boot comes up when its ankle comes up by one: while the boot goes round with the shin, and while it is held as it was. Near 0 = the boot turns into the turf as fast as it is lifted. The skeleton is left as it was */
function lifts(G: Rig, n: string): [number, number] {
  const [a, b, c, e] = ['thigh', ...PARTS].map((j) => G.idx[j + n]), kept = G.list.map((q) => q.quaternion.clone()), held = G.wq[c].clone(), low = () => Math.min(G.lowest(2, c), G.lowest(2, e)), was = low(), to = G.wp[c].clone(); to.y += 0.01;
  G.reach(a, b, c, to, HINGE); G.fk(e); const turns = (low() - was) / 0.01; G.wq[c].copy(held); G.local(c); G.fk(e); const stays = (low() - was) / 0.01; G.list.forEach((q, i) => q.quaternion.copy(kept[i])); G.fk(); return [turns, stays];
}
/** One leg as `legsUp` of body.ts finds and leaves it: m its boot is in the turf before and after that, less than 0 = above it, and degrees its knee is bent afterwards */
interface Fold { raw: number; left: number; knee: number }
const sunkBy = (G: Rig, n: string, sy: number) => -Math.min(G.lowest(2, G.idx['foot' + n]), G.lowest(2, G.idx['toe' + n])) * sy, kneeOf = (G: Rig, n: string) => { const q = G.list[G.idx['shin' + n]].quaternion; return 2 * DEG * Math.atan2(q.w < 0 ? -q.x : q.x, Math.abs(q.w)); };
/** One picture of a slide. lead = the leg that leads, 0 left, 1 right; w = how far it is on its way from the clip to the ball; firm = `weigh` has a say in it; hip, ankle = m above the turf, ahead = m the ankle is in front of the hip, all [left, right];
 *  air = from that boot to the ball, m; lifts = see there, only for a leg that is in the turf; folds = [left, right], see Fold */
interface Shot { folds?: Fold[]; t: number; lead: number; w: number; firm: boolean; looks: Look[]; hip: number[]; ankle: number[]; ahead: number[]; air: number; lifts: ([number, number] | null)[] }
/** one slide, and the last picture before he has the ball, or -1 */
interface Film { name: string; S: Shot[]; at: number; over: boolean }
const film = (name: string): Film => ({ name, S: [], at: -1, over: false }), line = new THREE.Line3(), spot = new V3();

class Eye {
  A: any; own: Rng; private looks: Look[][] = []; private firm: boolean[] = []; private folds: Fold[][] = [];
  constructor(s: Sim, seed: number) {
    this.own = dice = new Rng(seed); const A: any = (this.A = new Actors(s, TEAM, TEAM)), lead = A.lead; let id = 0, sy = 1;
    for (const by of ['unfold', 'lay', 'weigh']) { const does = lead[by]; lead[by] = (G: Rig, ...rest: any[]) => { does.call(lead, G, ...rest); this.looks[id].push(measure(G, sy, by)); if (by === 'weigh') this.firm[id] = rest[4]; }; }
    const reach = lead.reach; lead.reach = (S: Sim, p: Pl, ball: THREE.Vector3, a: any, ...rest: any[]) => { id = p.id; sy = a.view.root.scale.y; this.firm[id] = false; this.looks[id] = [measure(a.view.rig, sy, 'gövde')]; reach.call(lead, S, p, ball, a, ...rest); };
    s.ps.forEach((p) => { const a = A.a[p.id], up = a.legsUp; a.legsUp = (...rest: any[]) => { const G: Rig = a.view.rig, y = a.view.root.scale.y, raw = SIDES.map((n) => sunkBy(G, n, y)); up.apply(a, rest); this.folds[p.id] = SIDES.map((n, i) => ({ raw: raw[i], left: sunkBy(G, n, y), knee: kneeOf(G, n) })); }; }); A.sync(true);
  }
  draw(time: number) { this.folds.length = 0; dice = this.own; this.A.update(DT, 1, CAM, time, 900); }
  /** he is seen until his slide is over */
  take(f: Film, p: Pl) { if (p.state !== 'slide') f.over = true; if (!f.over) f.S.push(this.shot(p)); }
  private shot(p: Pl): Shot {
    const A = this.A, a = A.a[p.id], G: Rig = a.view.rig, I = G.idx, { x: sx, y: sy } = a.view.root.scale, lead = a.clip.endsWith('_M') ? 0 : 1, n = SIDES[lead], at = (j: string, y = 0, z = 0): THREE.Vector3 => A.joint(a, I[j], new V3(), 0, y, z), sole = at('foot' + n, -0.02, 0.03), bars = [[at('toe' + n, 0.01, 0.065), sole], [at('foot' + n, -0.045, -0.045), sole]];
    const looks = [...this.looks[p.id], measure(G, sy, 'resim')], hips = SIDES.map((m) => G.wp[I['thigh' + m]]), ankles = SIDES.map((m) => G.wp[I['foot' + m]]);
    return {
      folds: this.folds[p.id], t: p.t, lead, w: A.lead.of[p.id]?.w ?? 0, firm: this.firm[p.id], looks, hip: hips.map((v) => v.y * sy), ankle: ankles.map((v) => v.y * sy), ahead: ankles.map((v, i) => (v.z - hips[i].z) * sx),
      air: Math.min(...bars.map(([x, y]) => line.set(x, y).closestPointToPoint(A.ball, true, spot).distanceTo(A.ball))) - BOOT - BALL, lifts: SIDES.map((m, i) => (deep(looks.at(-1)!, i) > TURF ? lifts(G, m) : null)),
    };
  }
}
/** m a leg is in the turf with its lowest part, less than 0 = it is above it */
const deep = (l: Look, s: number) => -Math.min(...l.high[s]);

// ---------------------------------------------------------------- the same slides as in tackleboot.ts
const FILMS: Film[] = [];
if (DUELS) {
  const button = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on && q.down ? q.t + DT : 0; q.down = on; };
  /** the man with the ball runs up the pitch at `v` m/s; the other one goes down `far` m from him, `from` = radians off the way he runs. `off` = how far his arrow points past the ball, radians */
  const duel = (c: { team: 0 | 1; way: 1 | -1; v: number; from: number; far: number; off: number; seed: number }) => {
    const { team, way: k, v } = c, s = new Sim({ half: 600, difficulty: 0.76, seed: c.seed, human: true, seats: [0, 1], style: STYLES[1] }, [0.8, 0.8]), o = s.ps[team * 11 + 9], p = s.ps[(1 - team) * 11 + 3 + (c.seed % 6)], b = s.ball, I = [newInput(), newInput()], his = I[team], my = I[1 - team];
    s.dir = (team ? -k : k) > 0 ? [1, -1] : [-1, 1]; s.setPhase('play'); s.set = null; s.now = 20; for (const q of s.ps) { s.resetPl(q); q.off = q !== o && q !== p; } s.people.all[team].man = o; s.people.all[1 - team].man = p;
    Object.assign(o, { x: -20 * k, z: 0, vx: v * k, face: (Math.PI / 2) * k, ph: (c.seed % 7) / 7 }); Object.assign(p, { x: -40 * k, z: 25 * k }); s.putBall(o.x + 0.6 * k, 0); s.gain(o); s.sinceKick = 2; his.mx = k * Math.min(1, v / 5.8); his.sprint = v > 6; for (let t = 0; t < 30; t++) s.step(DT, I); if (b.owner !== o) return;
    const x = o.x + (v * 0.2 + Math.cos(c.from) * c.far) * k, z = o.z + Math.sin(c.from) * c.far * k, g = Math.atan2(b.x - x, b.z - z) + c.off * k, ux = Math.sin(g), uz = Math.cos(g), T = RUN * DT; s.resetPl(p); Object.assign(p, { x: x + (v * k - ux * 6) * T, z: z - uz * 6 * T, vx: ux * 6, vz: uz * 6, face: g, ph: ((c.seed * 3) % 11) / 11 }); my.mx = ux; my.mz = uz; s.events.length = 0;
    const E = new Eye(s, c.seed), f = film(`ikili ${JSON.stringify(c)}`); let went = false;
    for (let t = 0; t < 100 + RUN && s.phase === 'play' && !f.over; t++) { button(my, 'slide', t >= RUN && t < RUN + 3); const was = p.slideHit; E.A.prev(); s.step(DT, I); E.draw((t + 1) * DT); s.events.length = 0; if (p.state === 'slide') went = true; if (!went) continue; if (p.slideHit && !was && f.at < 0 && f.S.length) f.at = f.S.length - 1; E.take(f, p); }
    if (went) FILMS.push(f);
  };
  let i = 0; for (const v of [2.5, 5, 8]) for (let a = 0; a < 12; a++) for (const far of [1.6, 2.2, 2.8, 3.4]) for (const off of [0, 1.05, -1.05, 1.35, -1.35]) { duel({ seed: 31000 + i, v, from: (a / 12) * Math.PI * 2 + 0.1, far, off, team: (i & 1) as 0 | 1, way: i & 2 ? 1 : -1 }); i++; }
}
const duels = FILMS.length;
{
  const run = (seed: number, each: (s: Sim, i: number, go: () => void) => void) => { const s = new Sim({ half: 100, difficulty: [0.45, 0.62, 0.76, 0.95][seed % 4], seed, human: false, style: STYLES[seed % 5] }, [0.8, 0.8]), I = newInput(); s.setPhase('kickoff'); for (let i = 0; i < 60 * 260 && s.phase !== 'full' && !s.so; i++) { each(s, i, () => s.step(DT, I)); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); } };
  for (let seed = FIRST; seed < FIRST + MATCHES; seed++) {
    const downs: number[] = []; run(seed, (s, i, go) => { go(); if (s.events.some((e) => e.e === 'slide')) downs.push(i); }); let E: Eye | null = null, on: { p: Pl; f: Film }[] = [];
    run(seed, (s, i, go) => {
      if (!downs.some((d) => i > d - 60 && i < d + 90)) { E = null; on = []; go(); return; } E ??= new Eye(s, seed); const had = on.map(({ p }) => p.slideHit); E.A.prev(); go(); E.draw(i * DT);
      on.forEach(({ p, f }, j) => { if (p.slideHit && !had[j] && !f.over && f.at < 0) f.at = f.S.length - 1; });
      for (const e of s.events) if (e.e === 'slide' && !s.rescue.lunge(e.p)) { const f = film(`maç ${seed}, adım ${i}, oyuncu ${e.p.id}`); on.push({ p: e.p, f }); FILMS.push(f); } for (const { p, f } of on) E.take(f, p);
    });
  }
}

// ---------------------------------------------------------------- what is told
const cm = (x: number, n = 5) => (Number.isFinite(x) ? (100 * x).toFixed(1) : '-').padStart(n), num = (x: number, d = 2, n = 6) => (Number.isFinite(x) ? x.toFixed(d) : '-').padStart(n), most = (a: number[]) => a.reduce((x, y) => Math.max(x, y), -Infinity), least = (a: number[]) => -most(a.map((x) => -x));
/** the picture of a slide in which one of its legs is deepest in the turf after hand `by`: the leg that leads, or the other one */
interface Worst { f: Film; i: number; s: number; deep: number }
const worst = (f: Film, leads: boolean, by = 'resim') => f.S.reduce((w: Worst, q, i) => { const l = q.looks.find((x) => x.by === by), s = leads ? q.lead : 1 - q.lead, d = l ? deep(l, s) : -Infinity; return d > w.deep ? { f, i, s, deep: d } : w; }, { f, i: -1, s: 0, deep: -Infinity });
const part = (l: Look, s: number) => NAMES[l.high[s].indexOf(Math.min(...l.high[s]))];

console.log(`${FILMS.length} kayış: ${duels} ikili mücadelede, ${FILMS.length - duels} maçlarda (tohum ${FIRST}-${FIRST + MATCHES - 1})\n\n1. BACAĞI ÇİME NE SOKUYOR  (en çok cm, ve ${100 * TURF} cm'den derin olan kayış; eksi = çimin üstünde)`);
console.log('    kimden sonra      öndeki bacak        arkadaki bacak'); for (const by of HANDS) console.log(`    ${by.padEnd(14)}${[true, false].map((leads) => { const a = FILMS.map((f) => worst(f, leads, by).deep); return `${cm(most(a), 7)} cm ${String(a.filter((x) => x > TURF).length).padStart(5)}`; }).join('       ')}`);

console.log(`\n2. EN DERİN ÖRNEKLER`);
const sunk = FILMS.flatMap((f) => [worst(f, true), worst(f, false)]).filter((w) => w.deep > TURF).sort((a, b) => b.deep - a.deep); if (!sunk.length) console.log('    yok');
sunk.slice(0, SHOWN).forEach(({ f, i, s, deep: d }, k) => {
  const q = f.S[i], last = q.looks.at(-1)!, up = q.lifts[s]; console.log(`    ${k + 1}. ${cm(d, 0)} cm, ${part(last, s)}, ${s === q.lead ? 'öndeki' : 'arkadaki'} (${s ? 'sağ' : 'sol'}) bacak, bilek kalçanın ${Math.abs(q.ahead[s]).toFixed(2)} m ${q.ahead[s] < 0 ? 'gerisinde' : 'önünde'}${up ? `; bilek 1 cm kalkınca krampon ${up[0].toFixed(2)} cm kalkıyor, tutulursa ${up[1].toFixed(2)} cm` : ''}\n       ${f.name}`);
  console.log('         kare     t     w  tartar   kalça  bilek: yükseklik / öne    parmak ucu     derinlik: gövde → unfold → lay → weigh → resim          hava'); for (let j = Math.max(0, i - FROM); j <= Math.min(f.S.length - 1, i + TO); j++) {
    const r = f.S[j]; console.log(`       ${j === i ? '>' : ' '} ${num(j, 0, 4)} ${num(r.t, 3)} ${num(r.w)}  ${r.firm ? 'evet ' : 'hayır'}  ${num(r.hip[s])}  ${num(r.ankle[s], 2, 12)} / ${num(r.ahead[s])}  ${num(r.looks.at(-1)!.toes[s], 0, 10)}°  ${' '.repeat(14)}${HANDS.map((by) => { const l = r.looks.find((x) => x.by === by); return l ? cm(deep(l, s)) : '    -'; }).join(' → ')} cm  ${num(r.air)} m${j === f.at ? '  temastan önceki kare' : ''}`);
  }
});

console.log('\n3. SINIRLAR');
{
  const by = (hand: string, leads: boolean) => most(FILMS.map((f) => worst(f, leads, hand).deep)), body = Math.max(by('gövde', true), by('gövde', false)); ok('gövdenin çizdiği bacak çimin üstünde', body < TURF, `en çok ${cm(body, 0)} cm`);
  for (const leads of [true, false]) { const d = by('resim', leads); ok(`${leads ? 'topa giden' : 'altında kalan'} bacak çimin altına girmez`, d < TURF, `en çok ${cm(d, 0)} cm, ${FILMS.filter((f) => worst(f, leads).deep > TURF).length}/${FILMS.length} kayışta`); }
  const met = FILMS.filter((f) => f.at >= 0).map((f) => { const q = f.S[f.at]; return deep(q.looks.at(-1)!, q.lead); }); ok('temastan önceki karede krampon çimin altında değil', most(met) < TURF, `en çok ${cm(most(met), 0)} cm, ${met.length} temas`);
  const toes = (first: boolean) => least(FILMS.flatMap((f) => f.S.map((q) => q.looks.at(first ? 0 : -1)!.toes[q.lead]))), was = toes(true), now = toes(false); ok('kramponu çimden bilek sınırını aşarak kaldırmaz', now > Math.min(TOES_UP, was - 1), `parmak ucu yukarı en çok ${(-now).toFixed(0)}° (gövdenin çizdiği ${(-was).toFixed(0)}°)`);
}
/** m: rows of the table, a leg that was at least so deep before it was lifted; from the last but one on it takes more than body.ts lifts anybody else in one picture (MOST). Degrees a knee folds at most (GOES in body.ts) */
const ROWS = [0.02, 0.08, 0.14, 0.2, 0.24, 0.28], DEEP = 0.24, KNEE = 144;
console.log('\n4. GÖVDE BACAĞI ÇİMDEN NE KADAR KALDIRIYOR  (legsUp, body.ts)\n    kaldırmadan önce     kare   kayış   kaldırdıktan sonra kalan   diz en çok');
{
  const all = FILMS.flatMap((f) => f.S.flatMap((q, i) => (q.folds ?? []).map((l, s) => ({ f, i, s, ...l })))), told = (a: typeof all) => `${String(a.length).padStart(8)} ${String(new Set(a.map((x) => x.f)).size).padStart(7)} ${cm(most(a.map((x) => x.left)), 23)} cm ${num(most(a.map((x) => x.knee)), 0, 11)}°`;
  ROWS.forEach((from, i) => { const to = ROWS[i + 1] ?? Infinity; console.log(`    ${`${cm(from, 0)}${to < Infinity ? `-${cm(to, 0)}` : '+'} cm`.padEnd(16)}${told(all.filter((x) => x.raw >= from && x.raw < to))}`); });
  const low = all.filter((x) => x.raw >= DEEP), w = all.reduce((x, y) => (y.raw > x.raw ? y : x), all[0]); if (w) {
    console.log(`    en derinden kalkan: ${w.s ? 'sağ' : 'sol'} bacak, ${w.f.name}\n         kare     t   kalça   bilek   önce → sonra       diz`);
    for (let j = Math.max(0, w.i - FROM); j <= Math.min(w.f.S.length - 1, w.i + TO); j++) { const q = w.f.S[j], l = q.folds?.[w.s]; if (l) console.log(`       ${j === w.i ? '>' : ' '} ${num(j, 0, 4)} ${num(q.t, 3)}  ${num(q.hip[w.s])}  ${num(q.ankle[w.s])}  ${cm(l.raw)} → ${cm(l.left)} cm ${num(l.knee, 0, 6)}°`); }
  }
  ok('ne kadar derinden gelirse gelsin krampon çimden çıkar', all.length > 0 && most(all.map((x) => x.left)) < TURF, `en çok ${cm(most(all.map((x) => x.left)), 0)} cm kalır, önce en çok ${cm(most(all.map((x) => x.raw)), 0)} cm`);
  ok('derinden kalkan bacakta diz sınırında katlanır', (low.length > 0 || !DUELS) && low.every((x) => x.knee > 0 && x.knee < KNEE), `${low.length} kare, en çok ${num(most(low.map((x) => x.knee)), 0, 0)}°`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
