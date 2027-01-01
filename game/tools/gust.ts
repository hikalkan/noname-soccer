// node tools/gust.ts [matches per row] - the one gust a full FIRTINA meter is worth besides the shot (src/game/gust.ts): does it come where it belongs and nowhere else, and what does it change?
// 1. the through ball and 2. the cross, each struck twice from the same seed, once with a full and once with an empty meter: same man, same way, same dice, how much faster, how much more bend, where it comes down
// 3. one thing wrong at a time, asked in the very moment the boot meets the ball: then nothing may come of it
// 4. the shoulder and 5. the pass cut out, with real arrows and D: told when it was clean and only then, and with a full meter everybody stands, step by step, where he stands with an empty one
// 6. the meter and the buttons: it stays full, the shot still spends it, one gust until it is filled again, nobody loses his man or his button; none in training
// 7. whole matches: somebody else than gust.ts looks at every single one of them. With LIVELY and BEND at 1 a match is the same, step by step, as without any gust at all
// Both teams, both ways up the pitch, both wings. Every limit is measured here on purpose, not imported from the game; the exit code is 1 when one of them is broken.
import { read } from '../src/game/ai.ts';
import { F } from '../src/game/field.ts';
import { GUST } from '../src/game/gust.ts';
import { Sim } from '../src/game/sim.ts';
import type { Nod } from '../src/game/strike.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input, type KickKind, type Pl, type Route } from '../src/game/types.ts';
import { DRILLS, Progress } from '../src/training/progress.ts';
import { Session } from '../src/training/session.ts';

const MATCHES = Math.max(1, +(process.argv[2] ?? 6)), DT = 1 / 60, hyp = Math.hypot, t0 = Date.now(), SIDES = [1, -1] as const, TEAMS = [0, 1] as const;
const LIMIT = {
  /** times as fast as without it, and m/s that no through ball and no cross in open play goes beyond along the pitch */ lively: 1.031, through: 25, cross: 31,
  /** a cross: times as fast along the pitch, m from where it is meant to come down, m between the two, how much more it swings out and how far at most */ quick: 1.03, spot: 0.4, apart: 0.2, bend: [1.4, 2.2], out: 2,
  /** share of the good ones that have to bring it, and share of the clean shoulders and of the passes that can be cut out */ comes: 0.95, some: 0.25,
  /** a shoulder: how clear, steps until he has the ball: 21 in which nobody who has thrown one may play it, and half a second; share of the way to him along the way he looks */ clear: 0.4, soon: 51, side: 0.6, /** a pass cut out: m/s, m he has come for it */ pace: 9, steps: 2, /** m to the nearest rival of whoever strikes it */ room: 1.8,
};
let bad = 0; const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const pct = (n: number, of: number) => `%${Math.round((100 * n) / (of || 1))}`, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), most = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0), least = (a: number[]) => a.reduce((x, y) => Math.min(x, y), Infinity);
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };

// ---------------------------------------------------------------- a pitch with a handful of men
type Who = 'kişi' | 'bilgisayar'; const WHOS: Who[] = ['kişi', 'bilgisayar'];
/** the team it is about, the way it plays, and the wing */ interface Spot { team: 0 | 1; d: 1 | -1; w: 1 | -1; seed: number }
const spots = (n: number): Spot[] => TEAMS.flatMap((team) => SIDES.flatMap((d) => SIDES.flatMap((w) => Array.from({ length: n }, (_, i) => ({ team, d, w, seed: 300 + i * 17 })))));
/** Both keepers and a man of each side in front of the goal line far away, so nobody is offside by chance. Everybody else is put there by the scene and stays where he is until he is let go. Two people, one on each side, or nobody */
class Stage {
  s: Sim; o: Spot; I = [newInput(), newInput()]; /** the ball has been struck */ live = false; private pins = new Map<Pl, { x: number; z: number; v: number }>();
  constructor(o: Spot, who: Who = 'kişi') { this.o = o; this.s = new Sim({ half: 6000, difficulty: 0.76, seed: o.seed, human: who === 'kişi', ...(who === 'kişi' && { seats: [0, 1] as const }) }, [0.8, 0.8]); this.s.now = 20; this.clear(); }
  /** the next scene on the same pitch: the meter and all that belongs to it stay as they are */
  clear() {
    const { s, o } = this; s.dir = o.team ? [-o.d, o.d] : [o.d, -o.d]; s.set = null; s.setPhase('play'); s.sinceKick = 9; s.rules.off = s.rules.second = null; s.rules.direct = ''; this.live = false; this.pins.clear(); this.I = [newInput(), newInput()];
    for (const p of s.ps) { s.resetTo(p); p.off = !!p.idx; } for (const t of TEAMS) this.put(s.gk(t), -s.dir[t] * (F.HX - 1), 0); this.put(this.man(1), -45 * o.d, -28 * o.w); this.put(this.foe(1), 45 * o.d, -28 * o.w); s.people.clear(); for (const c of s.people.all) c.man = s.ps[c.team * 11 + 1]; s.events.length = 0;
  }
  man(idx: number) { return this.s.ps[this.o.team * 11 + idx]; } foe(idx: number) { return this.s.ps[(1 - this.o.team) * 11 + idx]; }
  /** `v` = m/s up the pitch: he runs at that pace when the ball is struck, until then he does not get anywhere */
  put(p: Pl, x: number, z: number, v = 0) { this.pins.set(p, { x, z, v }); return Object.assign(p, { x, z, vx: v, vz: 0, off: false, face: (this.s.dir[p.team] * Math.PI) / 2, think: 9 }); }
  free(p: Pl) { this.pins.delete(p); p.cool = 0; p.think = 0; }
  /** a person on his side plays this man now */
  play(p: Pl) { const c = this.s.people.of(p.team)[0]; if (c) c.man = p; }
  has(p: Pl) { const { s } = this; this.pins.delete(p); s.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); s.ball.lastTeam = p.team; s.gain(p); this.play(p); s.events.length = 0; }
  step(): Ev[] {
    const { s } = this; if (!this.live) for (const p of s.ps) p.think = 9; for (const [p, q] of this.pins) Object.assign(p, { x: q.x, z: q.z, vx: q.v, vz: 0, cool: 1, think: 9 });
    s.step(DT, this.I); for (const I of this.I) for (const k of BTNS) I[k].pressed = I[k].released = false; return s.events.splice(0);
  }
}

/** how the ball has left the boot */
interface Kick { kind: KickKind; x: number; z: number; v: number; a: number; up: number; curl: number; to: number; dice: number }
interface Film { kick: Kick | null; /** what has come with it, '' = nothing */ gust: string; /** it is told once, after the kick, in the same step */ told: boolean; meter: number; /** where it is meant to come down and when, and where it is then; how far it swings out from the straight way, and to which side */ aim: { x: number; z: number; T: number }; lands: { x: number; z: number }; swing: number; /** steps until the man it is for has it, -1 = he never gets it */ got: number }
/** until p has struck the ball. `press` = what happens before that, step by step */
function strike(g: Stage, p: Pl, press: (j: number) => void): Film {
  const { s } = g, b = s.ball, S = s as any, launch = S.launch.bind(s), out: Film = { kick: null, gust: '', told: true, meter: 0, aim: { x: 0, z: 0, T: 0 }, lands: { x: 0, z: 0 }, swing: 0, got: -1 };
  S.launch = (x: number, y: number, z: number, T: number, top?: number) => { out.aim = { x, z, T }; launch(x, y, z, T, top); };
  for (let j = 0; j < 150 && !out.kick; j++) {
    press(j); const E = g.step(), at = E.findIndex((e) => e.e === 'kick' && e.p === p), G = E.filter((e) => e.e === 'gust'), e = E[at]; if (at < 0 || e?.e !== 'kick') { if (G.length) out.told = false; continue; }
    out.kick = { kind: e.kind, x: b.x, z: b.z, v: hyp(b.vx, b.vz), a: Math.atan2(b.vx, b.vz), up: b.vy, curl: b.curl, to: b.target?.id ?? -1, dice: s.rng.s }; const f = G[0]; if (f?.e === 'gust') { out.gust = f.kind; out.told &&= G.length === 1 && f.p === p && E.indexOf(f) > at; }
  }
  delete S.launch; out.meter = s.meter[p.team]; g.live = true; const { aim, kick: k } = out; if (!k || !aim.T) return out;
  const q = s.ghost(), L = hyp(aim.x - k.x, aim.z - k.z) || 1; for (let i = Math.round(aim.T * 60); i > 0; i--) { s.fly(q, DT, false); const off = ((q.x - k.x) * (aim.z - k.z) - (q.z - k.z) * (aim.x - k.x)) / L; if (Math.abs(off) > Math.abs(out.swing)) out.swing = off; } out.lands = { x: q.x, z: q.z }; return out;
}

// ---------------------------------------------------------------- the two balls he plays
/** A runner ten metres further up goes at 7 m/s, two rivals stand between him and the open grass, away from the way of the ball */
function through(g: Stage, bar: number, power = 0.35, more: { keys?: boolean; run?: (s: Sim, j: number) => void } = {}): Film {
  const { s, o } = g, d = o.d, w = o.w, p = g.put(g.man(8), 0, 0), t = g.put(g.man(9), 10 * d, 5 * w, 7 * d); g.put(g.foe(3), 10.5 * d, -7 * w); g.put(g.foe(4), 11 * d, 17 * w); g.has(p); s.meter[o.team] = bar; const I = g.I[o.team];
  const f = strike(g, p, (j) => { if (more.keys) { I.mx = d; hold(I, 'through', j >= 4 && j < 15); more.run?.(s, j); } else if (j === 6) s.startKick(p, 'through', power, 0, 0, t); }); if (!f.kick) return f;
  g.free(t); I.mx = d; I.sprint = true; hold(I, 'through', false); for (let i = 1; i < 150 && f.got < 0 && s.phase === 'play'; i++) { g.step(); more.run?.(s, 1000 + i); if (s.ball.owner === t) f.got = i; else if (s.ball.owner) break; } return f;
}
interface Wing { /** m to the man in the middle */ D: number; power?: number; /** the crosser stands so far off the middle, m */ wide?: number }
/** from six metres in front of the goal line to somebody who waits further back in the box */
function layCross(g: Stage, c: Wing): [Pl, Pl] {
  const { o } = g, x = F.HX - 9.5, over = Math.sqrt(c.D ** 2 - 2.7 ** 2), wide = c.wide ?? (c.D > 36 ? 30 : Math.min(30, Math.max(16, over * 0.65))), p = g.put(g.man(8), (F.HX - 6) * o.d, wide * o.w), t = g.put(g.man(9), x * o.d, (wide - over) * o.w); p.face = Math.atan2(t.x - p.x, t.z - p.z); g.has(p); return [p, t];
}
function cross(g: Stage, bar: number, c: Wing): Film { const { s, o } = g, [p, t] = layCross(g, c); s.meter[o.team] = bar; return strike(g, p, (j) => { if (j === 6) s.startKick(p, 'cross', c.power ?? 0.7, 0, 0, t); }); }

interface Pair { o: Spot; full: Film; empty: Film; name: string }
const pairs = (list: Spot[], who: Who, name: string, run: (g: Stage, bar: number) => Film): Pair[] => list.map((o) => ({ o, name: `${name}, ${who}`, full: run(new Stage(o, who), 1), empty: run(new Stage(o, who), 0) }));
/** every number of the strike */ const same = (a: Film, b: Film) => !!a.kick && JSON.stringify([a.kick, a.aim, a.lands]) === JSON.stringify([b.kick, b.aim, b.lands]);
const turned = (P: Pair[]) => most(P.map(({ full: a, empty: b }) => (a.kick && b.kick ? Math.abs(wrap(a.kick.a - b.kick.a)) : 9))), ratio = ({ full: a, empty: b }: Pair) => (a.kick && b.kick ? a.kick.v / b.kick.v : 9);
/** The same scene turned round by half a turn, and with the other team: it brings the same, and the ball is as fast. `dice` = m/s they may make of it: a cross misses its place by a little, and that little is not turned round with the rest */
function fair(P: Pair[], dice: number) {
  let worst = 0, other = 0, n = 0; for (const a of P) for (const b of P) { if (a === b || a.name !== b.name || a.o.seed !== b.o.seed || a.o.d * a.o.w !== b.o.d * b.o.w) continue; n++; if (a.full.gust !== b.full.gust) other++; worst = Math.max(worst, Math.abs((a.full.kick?.v ?? 0) - (b.full.kick?.v ?? 99))); }
  const by = (f: (o: Spot) => number) => [1, -1].map((v) => P.filter(({ o, full }) => f(o) === v && full.gust).length), team = by((o) => (o.team ? -1 : 1)), end = by((o) => o.d), wing = by((o) => o.w), even = [team, end, wing].every(([x, y]) => x === y);
  check('iki takım, iki kale ve iki kanat aynı', !other && even && worst < dice, `${n} eş sahne, farklı sonuç ${other}, hız farkı en çok ${worst.toFixed(3)} m/s; takım ${team.join('/')}, kale ${end.join('/')}, kanat ${wing.join('/')}`);
}
function common(P: Pair[], kind: string) {
  const on = P.filter(({ full }) => full.gust === kind).length, names = [...new Set(P.map(({ name }) => name))]; for (const n of names) { const a = P.filter(({ name }) => name === n); console.log(`       ${n.padEnd(34)} ${String(a.filter(({ full }) => full.gust === kind).length).padStart(3)} / ${a.length}`); }
  check('her deneme vurulur', P.every(({ full, empty }) => full.kick && empty.kick), `${P.length} çift`); check('dolu barla iyi pozisyonda gelir', on >= P.length * LIMIT.comes, `${on} / ${P.length}`); check('boş barla hiç gelmez', P.every(({ empty }) => !empty.gust && empty.told), `${P.filter(({ empty }) => empty.gust).length}`);
  check('aynı adama, aynı zarla', P.every(({ full: a, empty: b }) => a.kick?.to === b.kick?.to && a.kick?.dice === b.kick?.dice && a.kick?.kind === b.kick?.kind), 'hedef, zar ve vuruş türü'); check('vuruştan sonra, aynı adımda ve bir kez anlatılır', P.every(({ full }) => full.told), ''); check('bar dolu kalır', P.every(({ full }) => full.meter === 1), '');
}

console.log('1. ARA PASI  (aynı tohum, dolu ve boş bar)'); {
  const P = WHOS.flatMap((who) => [0.25, 0.35, 0.5, 0.7].flatMap((power) => pairs(spots(2), who, `W ${pct(power, 1)}`, (g, bar) => through(g, bar, power)))), on = P.filter(({ full }) => full.gust), r = on.map(ratio), got = (k: 'full' | 'empty') => P.filter((q) => q[k].got >= 0).length; common(P, 'through');
  check('aynı yöne gider, top kendiliğinden dönmez', turned(P) < 1e-9, `en çok ${turned(P).toExponential(0)} radyan`); check(`en çok %3 daha diri, hiçbir zaman ${LIMIT.through} m/s üstünde değil`, r.length > 0 && most(r) <= LIMIT.lively && least(r) >= 1 && P.every(({ full }) => (full.kick?.v ?? 99) <= LIMIT.through + 1e-6), `${least(r).toFixed(3)} ile ${most(r).toFixed(3)} kat, en hızlı ${most(P.map(({ full }) => full.kick?.v ?? 0)).toFixed(1)} m/s`);
  check('koşan arkadaşı ona yine yetişir', got('full') >= got('empty') * 0.95 && got('full') > P.length / 2, `boş barla ${got('empty')}, dolu barla ${got('full')} / ${P.length}`); fair(P, 0.05);
}

console.log('\n2. ORTA  (aynı tohum, dolu ve boş bar)'); {
  const P = WHOS.flatMap((who) => [14, 20, 26, 32].flatMap((D) => pairs(spots(2), who, `${D} m`, (g, bar) => cross(g, bar, { D })))), on = P.filter(({ full }) => full.gust), r = on.map(ratio); common(P, 'cross');
  const off = (f: Film) => hyp(f.lands.x - f.aim.x, f.lands.z - f.aim.z), apart = most(on.map(({ full: a, empty: b }) => hyp(a.lands.x - b.lands.x, a.lands.z - b.lands.z))), bends = on.map(({ full: a, empty: b }) => a.swing / b.swing), out = most(on.map(({ full }) => Math.abs(full.swing)));
  check('aynı ana ve aynı noktaya nişanlanır', P.every(({ full: a, empty: b }) => JSON.stringify(a.aim) === JSON.stringify(b.aim)), 'yer ve süre'); check('oraya iner', most(P.map(({ full }) => off(full))) < LIMIT.spot && apart < LIMIT.apart, `noktadan en çok ${most(P.map(({ full }) => off(full))).toFixed(2)} m, iki yol arası ${apart.toFixed(2)} m`);
  check('aynı yana, belirgin ama ölçülü daha çok kıvrılır', bends.length > 0 && least(bends) >= LIMIT.bend[0] && most(bends) <= LIMIT.bend[1] && out <= LIMIT.out, `${least(bends).toFixed(2)} ile ${most(bends).toFixed(2)} kat, düz çizgiden en çok ${out.toFixed(2)} m`);
  check(`hız aynı kalır, ${LIMIT.cross} m/s aşılmaz`, r.length > 0 && most(r) <= LIMIT.quick && P.every(({ full }) => (full.kick?.v ?? 99) <= LIMIT.cross + 1e-6), `en çok ${most(r).toFixed(3)} kat, en hızlı ${most(P.map(({ full }) => full.kick?.v ?? 0)).toFixed(1)} m/s`); fair(P, 2.5);
  for (const [name, c] of [['40 metrelik orta', { D: 40 }], ['45 metrelik orta', { D: 45 }], ['alçak uzun orta', { D: 42, power: 0.2 }], ['alçak orta', { D: 22, power: 0.2 }], ['yumuşak orta', { D: 22, power: 0.36 }], ['kanattan olmayan orta', { D: 14, wide: 10 }]] as [string, Wing][]) {
    const Q = WHOS.flatMap((who) => pairs(spots(2), who, name, (g, bar) => cross(g, bar, c))); check(`${name}: dolu bar hiçbir şeyi değiştirmez`, Q.every(({ full, empty }) => !full.gust && same(full, empty)), `${Q.length} çift, her sayı aynı`);
  }
}

// ---------------------------------------------------------------- 3.
console.log('\n3. TEK BİR ŞEY YANLIŞKEN  (ayak topa değdiği anda sorulur; 1 = her zamanki vuruş)'); {
  interface Moment { s: Sim; p: Pl; k: Nod; t: Pl; r: Route; x: number; z: number; d: number; w: number; foes: Pl[] } type Twist = (q: Moment) => void; const DONE = Symbol('sorudan sonrası oynanmaz');
  /** what `lane` or `whip` answers when `twist` has changed something right before */
  const ask = (what: 'lane' | 'whip', o: Spot, twist: Twist, who: Who = 'kişi'): number => {
    const g = new Stage(o, who), G = g.s.gust as any, real = G[what].bind(G), foes = [g.foe(3), g.foe(4)]; let out = NaN;
    G[what] = (p: Pl, k: Nod, t: Pl, a: any, b: any) => { const lane = what === 'lane', q: Moment = { s: g.s, p, k, t, r: lane ? { ...a } : ({} as Route), x: lane ? 0 : a, z: lane ? 0 : b, d: o.d, w: o.w, foes }; twist(q); out = lane ? real(q.p, q.k, q.t, q.r) : real(q.p, q.k, q.t, q.x, q.z); if ((out === 1) !== !G.due[o.team]) out = NaN; throw DONE; };
    try { if (what === 'lane') through(g, 1); else cross(g, 1, { D: 22 }); } catch (e) { if (e !== DONE) throw e; } return out;
  };
  const near = ({ s, p, foes }: Moment, far: number) => Object.assign(s.stood[foes[0].id], { off: false, state: 'move', x: p.x + far * 0.6, z: p.z + far * 0.8 }), blow = (q: Moment, v: number) => { const { s, p, t } = q, b = s.ball, a = Math.atan2(t.x - b.x, t.z - b.z); b.vx = p.vx + Math.cos(a) * v; b.vz = p.vz - Math.sin(a) * v; };
  const BOTH: [string, Twist][] = [
    ['bar bir kıl payı boş', ({ s, p }) => { s.meter[p.team] = 0.99; }], ['bu dolumda bir kez olmuş', ({ s, p }) => { s.gust.spent[p.team] = true; }], ['seri penaltılar', ({ s }) => { s.so = {} as Sim['so']; }], ['oyun durmuş', ({ s }) => { s.phase = 'dead'; }], ['arkadaşı ofsaytta', ({ s, p, t }) => { s.rules.off = { team: p.team, ids: [t.id], line: 0, tick: s.tick }; }],
    ['kalçası bir yana dönük', ({ p }) => { p.face += 0.95; }], ['kalçası öbür yana dönük', ({ p }) => { p.face -= 0.95; }], ['zıplarken', ({ p }) => { p.leap = 0.2; }], ['sersemlemişken', ({ p }) => { p.daze = 0.2; }], ['omuz yerken', ({ p }) => { p.rub.press = 0.4; }], ['rakip dibindeyken', (q) => { near(q, 1.4); }], ['top ayağının önünden enine geçerken', (q) => blow(q, 9)], ['top öbür yandan enine geçerken', (q) => blow(q, -9)], ['top havadayken', ({ s }) => { s.ball.y = 0.9; }],
    ['ayağıyla değil başıyla', ({ k }) => { k.kind = 'header'; }],
  ], LANE: [string, Twist][] = [
    ['düz pas', ({ k }) => { k.kind = 'pass'; }], ['ayağına, boşluğa değil', ({ r }) => { r.into = false; }], ['havadan', ({ r }) => { r.air = true; }], ['rakip neredeyse yetişecekken', ({ r }) => { r.m = 0.05; }], ['kısa', ({ s, r, d }) => { r.x = s.ball.x + 6 * d; }], ['duran arkadaşa', ({ t }) => { t.vx = 0; }], ['geri dönen arkadaşa', ({ t }) => { t.vx *= -1; }], ['geç kalacak arkadaşa', ({ t, d }) => { t.x -= 16 * d; }], ['tek rakip geçilirken', ({ foes }) => { foes[1].off = true; }],
  ], WHIP: [string, Twist][] = [
    ['yumuşak', ({ k }) => { k.power = 0.4; }], ['ortadan', ({ s, w }) => { s.ball.z = 11 * w; }], ['dibindeki adama', (q) => { q.x = q.s.ball.x - 4 * q.d; q.z = q.s.ball.z - 10 * q.w; }], ['34 metreden uzağa', (q) => { q.s.ball.z = 25 * q.w; q.z = -11.5 * q.w; }], ['ceza sahasının dışına', (q) => { q.x = q.d * (F.HX - 20); }], ['öbür kanada', (q) => { q.x = q.d * (F.HX - 12); q.z = -13 * q.w; }],
  ];
  const all = spots(1), text =(a: number[]) => a.map((v) => (Number.isNaN(v) ? '?' : v.toFixed(2))).join(' ');
  for (const [what, name, own] of [['lane', 'ara pası', LANE], ['whip', 'orta', WHIP]] as const) {
    const fine = WHOS.flatMap((who) => all.map((o) => ask(what, o, () => {}, who))); check(`${name}: hiçbir şey yanlış değilse gelir`, fine.every((v) => v > 1), text(fine)); const lets = [...BOTH, ...own].filter(([, twist]) => !all.every((o) => ask(what, o, twist) === 1)).map(([n]) => n);
    check(`${name}: şunların her birinde gelmez`, !lets.length, lets.length ? `GELDİ: ${lets.join(', ')}` : [...BOTH, ...own].map(([n]) => n).join(', '));
    const his: Twist = ({ s }) => { for (const c of s.people.all) c.had = null; }; check(`${name}: kişinin takımında yalnız kendi adamı sayılır`, all.every((o) => ask(what, o, his) === 1), 'bilgisayarın onun yerine oynadığı adamdan gelmez');
  }
}

// ---------------------------------------------------------------- 4.
interface Hit { s: number; side: number; had: boolean }
interface Clash { gusts: number; told: boolean; /** it was clean and he has got the ball by it; null = right on the edge of the time he has for it */ earned: boolean | null; hit: Hit | null; whistle: boolean; /** the shoulder has not taken it off him, or somebody else has met it before the one who has thrown it: whatever he wins then he has not won with that */ kept: boolean; won: number; meter: number; path: number[] }
interface Beside { team: 0 | 1; d: 1 | -1; side: 1 | -1; ph: number; seed: number; lead: number; gap: number }
/** Two men run up the pitch beside each other, both played by people. One of them has the ball, the other one, of `team`, taps D. `gone` = whoever gets the ball in a step was nobody's man when it began */
function shoulder(o: Beside, bar: number, gone = false): Clash {
  const s = new Sim({ half: 600, difficulty: 0.76, seed: o.seed, human: true, seats: [0, 1] }, [0.8, 0.8]), a = s.ps[(1 - o.team) * 11 + 7], b = s.ps[o.team * 11 + 7], I = [newInput(), newInput()], ball = s.ball; s.phase = 'play'; s.set = null; s.now = 20; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } s.dir = a.team ? [-o.d, o.d] : [o.d, -o.d];
  for (const p of [a, b]) Object.assign(p, { vx: 8 * o.d, vz: 0, face: (Math.PI / 2) * o.d, think: 9, ph: (o.ph + (o.side > 0 ? 0 : 0.5) + (p === b ? 0.25 : 0)) % 1 }); a.x = -30 * o.d; a.z = 0; b.x = (-30 + o.lead) * o.d; b.z = -o.gap * o.side * o.d; for (const c of s.people.all) c.man = c.team === a.team ? a : b;
  s.putBall(a.x + 0.6 * o.d, 0); s.gain(a); a.ownT = 1; s.sinceKick = 2; read(s); s.meter[o.team] = bar; s.events.length = 0;
  const out: Clash = { gusts: 0, told: true, earned: false, hit: null, whistle: false, kept: false, won: -1, meter: 0, path: [] }, emit = s.emit.bind(s); let at = -1, t = 0;
  if (gone) { const G = s.gust, step = G.step.bind(G); G.step = () => { for (const c of s.people.all) c.had = null; step(); }; }      // the shoulder itself was still a person's: it lands earlier in the step
  s.emit = (e) => { if (out.hit && out.won < 0 && (e.e === 'kick' || (e.e === 'touch' && e.p !== b))) out.kept = true;
    if (e.e === 'tackle' && e.p === b && b.state === 'charge' && b.clip.startsWith('barge') && !out.hit) { const x = a.x - b.x, z = a.z - b.z; out.hit = { s: e.s, side: Math.abs(x * Math.sin(a.face) + z * Math.cos(a.face)) / hyp(x, z), had: ball.owner === a }; at = t; }
    if ((e.e === 'foul' || e.e === 'playon') && e.by === b && out.won < 0 /* what he does later has nothing to do with it */) out.whistle = true; if (e.e === 'gust') { out.gusts++; out.told &&= e.kind === 'tackle' && e.p === b && ball.owner === b && !!out.hit; } emit(e);
  };
  for (; t < 100 && s.phase === 'play'; t++) { for (const i of I) { i.mx = o.d; i.mz = 0; i.sprint = true; } hold(I[b.team], 'tackle', t >= 6 && t < 10); s.step(DT, I); s.events.length = 0; if (at >= 0 && out.won < 0) { if (ball.owner === b) out.won = t - at; else if (ball.owner) out.kept = true; } out.path.push(a.x, a.z, b.x, b.z, ball.x, ball.z, s.rng.s); }
  const h = out.hit; out.meter = s.meter[o.team]; if (h && h.had && h.s >= LIMIT.clear && h.side < LIMIT.side && !out.whistle && !out.kept && out.won >= 0) out.earned = Math.abs(out.won - LIMIT.soon) <= 1 ? null : out.won < LIMIT.soon; return out;
}
console.log('\n4. OMUZ  (yan yana koşarken D, iki kişi)'); {
  const list = TEAMS.flatMap((team) => SIDES.flatMap((d) => SIDES.flatMap((side) => [0.02, 0.27, 0.52, 0.77].flatMap((ph, k) => [0, 1, 2].flatMap((i) => [[0, 1.35], [0, 1.1], [-0.7, 1.05], [-0.9, 0.75], [0.5, 1.2]].map(([lead, gap]): Beside => ({ team, d, side, ph, lead, gap, seed: 1000 + i * 977 + k * 131 }))))))), R = list.map((o) => ({ o, full: shoulder(o, 1), empty: shoulder(o, 0) }));
  const hits = R.filter(({ full }) => full.hit), clean = R.filter(({ full }) => full.hit && full.hit.s >= LIMIT.clear && full.hit.side < LIMIT.side), on = R.filter(({ full }) => full.gusts), wrong = R.filter(({ full }) => full.earned !== null && !!full.gusts !== full.earned);
  const kept = clean.filter(({ full }) => full.kept), free = clean.filter(({ full }) => !full.kept && full.won >= 0).map(({ full }) => full.won).sort((x, y) => x - y), runs = free.filter((n) => n > 1), rolled = on.filter(({ full }) => full.won > 1);
  console.log(`       temiz omuzla sökülen top: temasta alınan ${free.length - runs.length}, boşta kalıp koşarak alınan ${runs.length}${runs.length ? ` (${runs[0]} ile ${runs.at(-1)} adım sonra, ortanca ${runs[runs.length >> 1]}; ${runs.filter((n) => n > LIMIT.soon).length} tanesi ${LIMIT.soon} adımdan geç)` : ''}`);
  check('sahne gerçekten omuz kurar', hits.length > list.length / 2 && clean.length > list.length / 4, `${list.length} denemede ${hits.length} omuz, ${clean.length} yandan ve temiz`); check('temiz omuzla topu alınca gelir, yalnız o zaman', !wrong.length && on.length >= clean.length * LIMIT.some, `${on.length} kez, yanlış ${wrong.length}`);
  check('topu alan adama ve bir kez anlatılır, bar dolu kalır', on.every(({ full }) => full.gusts === 1 && full.told && full.meter === 1), ''); check('arkadan ya da önden gelen, düdüğe bakan ve kaybedilen omuzda yok', R.every(({ full: f }) => !f.gusts || (!!f.hit && f.hit.side < LIMIT.side && f.hit.s >= LIMIT.clear && !f.whistle && f.won >= 0)), `yandan olmayan ${hits.filter(({ full }) => full.hit!.side >= LIMIT.side).length}, düdüklü ${R.filter(({ full }) => full.whistle).length}, top kazanılmayan ${hits.filter(({ full }) => full.won < 0).length}`);
  check('omuza dayanan rakibin topu sonradan alınırsa gelmez', kept.length > 0 && kept.every(({ full }) => !full.gusts), `${kept.length} temiz omuzda top onda kaldı ya da araya biri girdi, ${kept.filter(({ full }) => full.won >= 0).length} tanesi sonra alındı`); check('boşta kalan topu kişinin yönetmediği adam alırsa gelmez', rolled.length > 0 && rolled.every(({ o }) => !shoulder(o, 1, true).gusts), `${rolled.length} omuz`);
  check('boş barla hiç gelmez', R.every(({ empty }) => !empty.gusts), ''); const other = R.filter(({ full: a, empty: b }) => JSON.stringify(a.path) !== JSON.stringify(b.path)); check('dolu bar omuza güç, hız ya da şans katmaz: iki adam, top ve zar adım adım aynı', !other.length, `${R.length} çift, farklı ${other.length}`);
  const by = (f: (o: Beside) => boolean) => `${on.filter(({ o }) => f(o)).length}/${on.filter(({ o }) => !f(o)).length}`; console.log(`       takım ${by((o) => !o.team)}, kale ${by((o) => o.d > 0)}, yan ${by((o) => o.side > 0)}`);
}

// ---------------------------------------------------------------- 5.
interface Steal { gusts: number; told: boolean; earned: boolean; got: boolean; steps: number; pace: number; meter: number; path: number[] }
/** A rival passes 24 m up his way, our man stands `at` metres along it and `off` metres beside it and runs into it as soon as it is struck */
function cut(o: Spot, at: number, off: number, bar: number): Steal {
  const g = new Stage(o), { s } = g, d = o.d, b = s.ball, q = g.put(g.foe(8), 12 * d, 0), to = g.put(g.foe(9), -12 * d, 0), p = g.put(g.man(6), (12 - at) * d, off * o.w); g.has(q); g.play(p); s.meter[o.team] = bar; const I = g.I[o.team], out: Steal = { gusts: 0, told: true, earned: false, got: false, steps: 0, pace: 0, meter: 0, path: [] };
  const f = strike(g, q, (j) => { if (j === 6) s.startKick(q, 'pass', 0.5, 0, 0, to); }); if (!f.kick) return out; if (f.gust) out.told = false; g.free(p); g.free(to); const x = p.x, z = p.z;
  for (let i = 0; i < 110 && s.phase === 'play'; i++) {
    const gone = b.owner || b.last !== q, v = hyp(b.vx, b.vz), away = -p.z; I.mx = 0; I.mz = !gone && Math.abs(away) > 0.25 ? Math.sign(away) : 0; I.sprint = true; const E = g.step(), G = E.filter((e) => e.e === 'gust'); out.path.push(p.x, p.z, to.x, to.z, b.x, b.z, s.rng.s);
    if (!gone && b.owner) { out.got = b.owner === p; out.steps = hyp(p.x - x, p.z - z); out.pace = v; out.earned = out.got && p.state === 'move' && v >= LIMIT.pace && out.steps >= LIMIT.steps; if (!!G.length !== (out.earned && bar >= 1)) out.told = false; } else if (G.length) out.told = false;
    for (const e of G) { out.gusts++; if (e.e === 'gust' && (e.kind !== 'cut' || e.p !== p)) out.told = false; }
  } out.meter = s.meter[o.team]; return out;
}
console.log('\n5. PAS ARASI  (rakibin 24 metrelik ileri pası, bizimki yandan girer)'); {
  const list = spots(4).flatMap((o) => [10, 13, 16].flatMap((at) => [0.2, 4.2, 5, 6].map((off) => ({ o, at, off })))), R = list.map((q) => ({ ...q, full: cut(q.o, q.at, q.off, 1), empty: cut(q.o, q.at, q.off, 0) })), got = R.filter(({ full }) => full.got), on = R.filter(({ full }) => full.gusts), ran = got.filter(({ full }) => full.steps >= LIMIT.steps + 0.3), still = got.filter(({ full }) => full.steps < LIMIT.steps - 0.3);
  check('sahne gerçekten pası kestirir', ran.length > 10,`${list.length} pasın ${got.length} tanesi kesildi: koşarak ${ran.length}, yerinden ${still.length}`); check('okuyup koşarak kesince gelir, yalnız o zaman', on.length >= ran.length * LIMIT.some && R.every(({ full }) => full.told && full.gusts <= 1), `${on.length} kez, yanlış ${R.filter(({ full }) => !full.told).length}`);
  check('ayağına gelen pasta yok', still.every(({ full }) => !full.gusts), `${still.length} pas`); check('boş barla hiç gelmez', R.every(({ empty }) => !empty.gusts), ''); check('bar dolu kalır', R.every(({ full }) => full.meter === 1), ''); check('dolu bar daha çok pas kestirmez: herkes, top ve zar adım adım aynı', R.every(({ full: a, empty: b }) => JSON.stringify(a.path) === JSON.stringify(b.path)), `${R.length} çift`);
  const by = (f: (o: Spot) => boolean) => `${on.filter(({ o }) => f(o)).length}/${on.filter(({ o }) => !f(o)).length}`; console.log(`       takım ${by((o) => !o.team)}, kale ${by((o) => o.d > 0)}, yan ${by((o) => o.w > 0)}`);
}

// ---------------------------------------------------------------- 6.
console.log('\n6. BAR VE KOMUTLAR'); {
  /** a man in front of goal hits it with more than half of the bar */
  const shot = (g: Stage) => { const { s, o } = g; g.clear(); const p = g.put(g.man(9), 34 * o.d, 3 * o.w); g.has(p); let hot = false; for (let j = 0; j < 120; j++) { if (j === 6) s.startKick(p, 'shot', 0.75, 0, 0, null); for (const e of g.step()) if (e.e === 'kick' && e.p === p) return e.hot; } return hot; }, again = (g: Stage) => { g.clear(); return through(g, g.s.meter[g.o.team]).gust; };
  const runs = WHOS.flatMap((who) => spots(1).map((o) => { const g = new Stage(o, who), T = o.team, first = through(g, 1).gust, full = g.s.meter[T], second = again(g), third = (g.clear(), cross(g, g.s.meter[T], { D: 22 }).gust), kept = g.s.meter[T], hot = shot(g), left = g.s.meter[T]; g.s.addMeter(T, 9); const anew = g.s.meter[T], next = again(g); return { first, full, second, third, kept, hot, left, anew, next }; })), all = (f: (r: (typeof runs)[number]) => boolean) => runs.every(f);
  check('esintiden sonra bar dolu', all((r) => r.first === 'through' && r.full === 1 && r.kept === 1), `${runs.length} dizi`); check('aynı dolumda ikincisi yok, ne pasla ne ortayla', all((r) => !r.second && !r.third), ''); check('Fırtına şutu yine çıkar ve barı o harcar', all((r) => r.hot && r.left < 1), ''); check('bar yeniden dolunca bir kez daha', all((r) => r.anew === 1 && r.next === 'through'), '');
  /** W with real keys, all of both sides and whom each person plays, step by step. `lively` = 1: the ball itself is the same as well */
  const film = (o: Spot, bar: number, lively: number) => { const { LIVELY } = GUST; GUST.LIVELY = lively; try { const g = new Stage(o), men: string[] = [], all: string[] = []; const f = through(g, bar, 0, { keys: true, run: (s) => { const who = s.people.all.map((c) => `${c.man.id} ${c.charging} ${c.charge.toFixed(6)} ${c.buf?.kind ?? ''}`); men.push(who[o.team]); all.push(who.join('|') + s.ps.map((p) => `${p.x} ${p.z} ${p.state} ${p.clip}`).join() + [s.ball.x, s.ball.z, s.rng.s].join()); } }); return { f, men, all }; } finally { GUST.LIVELY = LIVELY; } };
  const K = spots(2).map((o) => ({ full: film(o, 1, GUST.LIVELY), plain: film(o, 1, 1), empty: film(o, 0, GUST.LIVELY) })), blown = K.filter(({ full }) => full.f.gust === 'through').length; check('koşarken W basılıp bırakılınca aynı pas çıkar, esinti de gelir', blown >= K.length / 2 && K.every(({ full: { f: a }, empty: { f: b } }) => a.kick?.kind === 'through' && !b.gust && a.kick.to === b.kick?.to), `gerçek tuşlarla ${K.length} çift, ${blown} esinti`);
  check('pası atan adamını ya da tuşunu yitirmez', K.every(({ full: a, empty: b }) => { const n = Math.min(a.men.length, b.men.length) - 1; return n > 20 && a.men.slice(0, n).join() === b.men.slice(0, n).join(); }), 'pas arkadaşına varana kadar adamı ve tuşları adım adım aynı'); check('yüzde üçün dışında hiçbir şey değişmez', K.every(({ plain: a, empty: b }) => a.all.join() === b.all.join()), 'LIVELY 1 iken bütün saha adım adım aynı');
  let gusts = 0, bars = 0, steps = 0; for (const d of DRILLS) for (let n = 0; n < 2; n++) { const S = new Sim({ half: 90, difficulty: 0.62, seed: 1000 + n, human: true }), T = new Session(S, new Progress(() => null)), I = newInput(); T.begin(d); for (let i = 0; i < 1500; i++) { const c = S.ctrl, b = S.ball, own = b.owner === c, x = own ? S.dir[0] * 8 : b.x - c.x, z = own ? 0 : b.z - c.z, l = hyp(x, z) || 1, u = i % 50; I.mx = x / l; I.mz = z / l; I.sprint = true; hold(I, 'through', own && u < 12); hold(I, 'tackle', !own && u < 4); T.step(DT, I); steps++; gusts += S.events.filter((e) => e.e === 'gust').length; bars = Math.max(bars, ...S.meter); S.events.length = 0; } }
  check('antrenmanda yok', !gusts && !bars, `${DRILLS.length} alıştırma, ${steps} adım`);
}

// ---------------------------------------------------------------- 7.
/** everything gust.ts knows is asked here once more, from outside: what the match has told, and where everybody stands */
interface Season { n: Record<string, number>; team: [number, number]; full: number; hot: number; /** more than one until the next storm shot, or told while the meter was not full */ twice: number; wrong: string[]; hash: string; steps: number }
function season(from: number, n: number, o: { /** the meter is full all the time and every step may bring one */ always?: boolean; /** nothing of it exists */ off?: boolean } = {}): Season {
  const T: Season = { n: { through: 0, cross: 0, tackle: 0, cut: 0 }, team: [0, 0], full: 0, hot: 0, twice: 0, wrong: [], hash: '', steps: 0 }, none = newInput(); let h = 2166136261;
  for (let m = 0; m < n; m++) {
    const s = new Sim({ half: 110, difficulty: 0.76, seed: from + m, human: false, style: STYLES[1 + (m % 4)], draw: true }, [0.8, 0.8]), b = s.ball, had = [0, 0], hit: { p: Pl; on: Pl; s: number; t: number; bad: boolean }[] = []; let pass: { by: Pl; t: number; ahead: number; clean: boolean; from: [number, number][] } | null = null, direct = '';
    if (o.off) Object.assign(s.gust, { lane: () => 1, whip: () => 1, hear() {}, step() {} }); s.setPhase('kickoff');
    for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) {
      if (o.always) for (const t of TEAMS) { s.meter[t] = 1; s.gust.spent[t] = false; } const v = hyp(b.vx, b.vz); s.step(DT, none); T.steps++; let kick: Extract<Ev, { e: 'kick' }> | null = null;
      for (const e of s.events) {
        if (e.e === 'kick' || e.e === 'touch') for (const q of hit) if (e.e === 'kick' || e.p !== q.p) q.bad = true;      // somebody else has met the ball since that shoulder
        if (e.e === 'ready') { T.full++; had[e.team] = 0; } else if (e.e === 'tackle') hit.push({ p: e.p, on: e.on, s: e.s, t: s.now, bad: false }); else if (e.e === 'foul' || e.e === 'playon') { for (const q of hit) if (q.p === e.by && s.now - q.t < 0.01) q.bad = true; }
        else if (e.e === 'kick') { kick = e; if (e.hot) T.hot++; direct = s.rules.direct; pass = b.target ? { by: e.p, t: s.now, ahead: (b.target.x - b.x) * s.dir[e.p.team], clean: true, from: s.ps.map((p) => [p.x, p.z]) } : null; } else if (e.e === 'touch' || e.e === 'save' || e.e === 'block' || e.e === 'post') { if (pass && pass.t !== s.now && !b.owner) pass.clean = false; }
        if (e.e !== 'gust') continue; const { p, kind } = e, t = p.team, no = (why: string) => T.wrong.push(`${kind} ${from + m}/${i}: ${why}`); T.n[kind]++; T.team[t]++; if (!o.always && ++had[t] > 1) T.twice++; if (s.meter[t] < 1) T.twice++; if (s.phase !== 'play' || s.so) no('oyun dışında'); if (!p.idx) no('kaleci');
        if (kind === 'through' || kind === 'cross') {
          const room = least(s.stood.filter((q) => q.team !== t && !q.off && q.state !== 'down').map((q) => hyp(q.x - s.stood[p.id].x, q.z - s.stood[p.id].z))), go = hyp(b.vx, b.vz); if (kick?.p !== p || kick.kind !== kind || kick.hot) no('vuruş başka'); if (direct) no(`duran top: ${direct}`); if (b.owner || b.last !== p || b.target?.team !== t || s.rules.flagged(b.target)) no('hedef');
          if (room < LIMIT.room - 0.2 /* stood = a step ago */) no(`rakip ${room.toFixed(2)} m`); if (go > (kind === 'cross' ? LIMIT.cross : LIMIT.through) + 1e-6) no(`${go.toFixed(1)} m/s`); if (kind === 'cross' && (Math.abs(b.z) < 13.9 || Math.abs(b.curl) > 5.5)) no('kanattan değil ya da fazla kesik'); if (kind === 'through' && b.vx * s.dir[t] <= 0) no('geriye');
        } else if (kind === 'tackle') { const q = hit.findLast((q) => q.p === p && s.now - q.t < (LIMIT.soon + 1) / 60 && q.s >= LIMIT.clear); if (b.owner !== p || !q || q.bad) no('temiz omuz değil'); } else if (b.owner !== p || !pass || !pass.clean || pass.by.team === t || pass.ahead < 3.5 || v < LIMIT.pace || direct || hyp(p.x - pass.from[p.id][0], p.z - pass.from[p.id][1]) < LIMIT.steps - 0.3) no('temiz pas arası değil');
      }
      for (const q of hit) if (b.owner && b.owner !== q.p) q.bad = true; s.events.length = 0; if (hit.length > 40) hit.splice(0, 20); for (const x of [b.x, b.y, b.z, s.rng.s, ...s.ps.flatMap((p) => [p.x, p.z])]) h = Math.imul(h ^ (Math.round(x * 1e6) | 0), 16777619) >>> 0; if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
  } T.hash = h.toString(36); return T;
}
console.log(`\n7. MAÇLAR  (bilgisayar bilgisayara, ${MATCHES} maç)`); {
  const tell = (name: string, a: Season, n: number) => console.log(`  ${name.padEnd(26)} maç başına ara pası ${(a.n.through / n).toFixed(2)}, orta ${(a.n.cross / n).toFixed(2)}, omuz ${(a.n.tackle / n).toFixed(2)}, pas arası ${(a.n.cut / n).toFixed(2)}; takım ${a.team.join('/')}`), sum = (a: Season) => a.team[0] + a.team[1];
  const real = season(7300, MATCHES), always = season(7300, MATCHES, { always: true }); tell('oyundaki gibi', real, MATCHES); console.log(`  ${''.padEnd(26)} maç başına ${(real.full / MATCHES).toFixed(2)} dolum, ${(real.hot / MATCHES).toFixed(2)} Fırtına şutu`); tell('bar hep dolu, sınırsız', always, MATCHES);
  check('dolum başına en çok bir', !real.twice && sum(real) <= real.full, `${real.full} dolumda ${sum(real)}`); check('sınır olmasa da her anı kendi hak eder', sum(always) > 0 && !always.wrong.length && !real.wrong.length, [...real.wrong, ...always.wrong].slice(0, 6).join(' | ') || `${sum(always)} an, hepsi dışarıdan da doğru`);
  const twice = season(7300, 2), once = season(7300, 2); check('aynı tohum aynı maç', twice.hash === once.hash, `${twice.hash} / ${once.hash}`); const { LIVELY, BEND } = GUST; GUST.LIVELY = GUST.BEND = 1; let shown: Season; try { shown = season(7300, MATCHES); } finally { Object.assign(GUST, { LIVELY, BEND }); }
  const off = season(7300, MATCHES, { off: true }); check('topun %3\'ü ve kıvrımı dışında yalnız anlatılır: onlar olmadan maç adım adım esintisiz maç', shown.hash === off.hash && !sum(off), `${shown.hash} / ${off.hash}, ${shown.steps} adım, ${sum(shown)} esinti`);
}
console.log(`${bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'}, ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
