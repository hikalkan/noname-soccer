// node --experimental-transform-types tools/longcross.ts [n] - a hard low cross from far out to a man who runs in at 7 m/s with the arrow and E held: is he there with it, or past the place long before it comes?
// Every scene is played twice from the same seed, once without `stutter` (its AHEAD is put to 0, that is the game as it was) and once with it. Arrows and buttons alone, the real Sim, 1/60 s.
// 1. how often he gets to it, 30 to 45 m, E held and let go after 0.25 s; 2. the right moment: who comes too early, in time, too late; 3. the wrong angle and his own will: when nothing may help him; 4. two people, rivals; 5. what it may not touch; 6. one run, step by step
// Every limit is checked; the exit code is 1 when one of them is broken.
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STUTTER, stutter } from '../src/game/touch.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, N = +(process.argv[2] ?? 48), hyp = Math.hypot, mid = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? NaN, pct = (u: number) => `%${Math.round(100 * u)}`;
/** measured here on purpose, not imported from the game */
const LIMIT = { /** of all runs that can get to it */ met: 0.9, /** the old game misses at least so many of the long ones, or this is not the scene it is about */ weak: 0.5, /** m/s that legs change a man's run by in one step */ legs: 0.52, /** m to the side of him: further off nobody has a leg on it */ leg: 0.9, /** m/s flat out and jogging, for a man of speed 1 */ run: 8.6, jog: 6.1 };
let bad = 0; const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const tally = (a: string[]) => { const o: Record<string, number> = {}; for (const k of a) o[k] = (o[k] ?? 0) + 1; return Object.entries(o).sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k} ${n}`).join(', '); };
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** the game as it was: nobody times his last steps */
const without = <T>(run: () => T): T => { const { AHEAD } = STUTTER; STUTTER.AHEAD = 0; try { return run(); } finally { STUTTER.AHEAD = AHEAD; } };

// ---------------------------------------------------------------- the scene
const SEATS: Record<string, readonly Side[]> = { 'tek kişi': [0], 'karşılıklı': [0, 1], 'aynı takım': [0, 0] };
interface Cross {
  /** m from the crosser to where it is meant to meet him, as in launchspeed.ts */ D: number; end: 1 | -1; wing: 1 | -1; seed: number; /** he crosses from the touchline, otherwise from as far out as in launchspeed.ts */ line?: boolean; /** the runner begins so many metres before the goal line */ x?: number;
  /** so many seconds after the strike E comes up: 9 = never, 0 = it has never been down */ E?: number; /** the arrow: 1 = at goal, -1 = back out, 0 = none */ way?: 1 | 0 | -1; /** D goes down half a second before the ball is there */ press?: boolean;
  seats?: string; /** a rival at his shoulder, one who waits in the lane in front of goal, or their keeper; nobody else is near */ foe?: 'omuzda' | 'yolda' | 'kaleci'; /** two on one side: the man of the other person waits in that lane, the ball is plainly his */ mate?: boolean; eye?: (s: Sim, p: Pl, since: number, due: number) => void;
}
interface Film {
  sent: string; /** whom the game means it for */ to: string; /** steps from the strike: a person plays him, he has it or strikes it; -1 = never */ his: number; met: number; /** what became of it within 0.75 s */ kick: string; /** m it is in front of him when it goes by, below 0 he has run past it; null = it never went by */ gap: number | null; /** the man of the other person has had it first */ mate: boolean;
  /** the shortest step he was told to make, 1 = none was shorter. Asked along the way he really runs: the arrow and what the help with the angle in control.ts makes of it. The bare arrow is another way, on that one a man who gets a shorter step looks as if he had all of it */ least: number; /** the most his run changes in one step, and he ran faster than arrow and E ask for, m/s */ jolt: number; fast: number; /** every step until then: the ball, and him with his pace */ ball: number[]; run: number[]; v: number[];
}
/** how often `stutter` has touched anything but his pace, see `ask` */ let odd = 0;
/** What `stutter` makes of him in this very moment if he points along (dx, dz), a way of length 1: the share of his pace that it leaves him. Nothing else may be any different afterwards: neither his way nor E, the ball or the dice */
function ask(s: Sim, p: Pl, dx: number, dz: number, E: boolean): number {
  const { wx, wz, run } = p, b = s.ball, all = () => JSON.stringify([b.x, b.y, b.z, b.vx, b.vy, b.vz, b.curl, b.lift, s.rng.s, p.x, p.z, p.vx, p.vz, p.face, p.run, p.state, p.shuffle]); p.wx = dx; p.wz = dz; p.run = E; const was = all(); stutter(s, p);
  const k = p.wx * dx + p.wz * dz; if (was !== all() || Math.abs(p.wx * dz - p.wz * dx) > 1e-9 || k < 0 || k > 1 + 1e-9) odd++; Object.assign(p, { wx, wz, run }); return k > 1 - 1e-9 ? 1 : k;
}

/** a short tap on A out there, and the man in the middle runs */
function cross(c: Cross): Film {
  const seats = SEATS[c.seats ?? 'tek kişi'], team = seats.at(-1)!, s = new Sim({ half: 6000, difficulty: 0.76, seed: c.seed, human: true, seats }, [0.8, 0.8]), d = c.end, w = c.wing, by = s.ps[team * 11 + 8], p = s.ps[team * 11 + 9], foe = s.ps[(1 - team) * 11 + 3], b = s.ball, way = c.way ?? 1, E = c.E ?? 9;
  const over = Math.sqrt(c.D ** 2 - 5.4 ** 2), wide = c.line ? 30 : Math.min(30, Math.max(12, over * 0.65)), spot = { x: d * (F.HX - (c.x ?? 16)), z: w * (wide - over), vx: d * 7, vz: 0, face: (d * Math.PI) / 2 }; s.dir = team ? [-d, d] : [d, -d]; s.set = null; s.setPhase('play');
  for (const q of s.ps) { s.resetTo(q); q.x = s.dir[q.team] * (!q.idx ? -49 : q.team === team ? -30 : -12); q.z = q.idx ? (q.idx - 5.5) * 5 : 0; } s.gk(1 - team).off = c.foe !== 'kaleci'; s.sinceKick = s.now = 1; s.tick = 4;
  Object.assign(by, { x: d * (F.HX - 6), z: w * wide, face: Math.atan2(-d * 4, -w * over) }); s.putBall(by.x + Math.sin(by.face) * 0.5, by.z + Math.cos(by.face) * 0.5); s.gain(by);
  const I = seats.map(() => newInput()), J = I.at(-1)!, K = seats.length > 1 && !team ? I[0] : J, me = s.people.all.at(-1)!, third = s.ps[team * 11 + 7]; me.man = by; if (K !== J) { me.man = p; s.people.all[0].man = by; for (const h of s.people.all) h.auto = false; /* the setting for it: both keep the man they have. Otherwise the game takes the runner away from the second person while the ball is 40 m off and gives him to the one who has crossed it, and that one holds no arrow */ }
  const out: Film = { sent: '', to: '', his: -1, met: -1, kick: '', gap: null, mate: false, least: 1, jolt: 0, fast: 0, ball: [], run: [], v: [] }, emit = s.emit.bind(s); let j = 0, left = -1, due = 9;
  s.emit = (e) => { emit(e); if (e.e !== 'kick') return; if (e.p === by && left < 0) { left = j; out.sent = e.kind; } else if (e.p === p && left >= 0 && !out.kick) out.kick = e.kind; };
  for (; j < 400; j++) {
    const since = left < 0 ? -1 : j - left; if (left < 0) Object.assign(p, spot);      // he comes in at that pace when the ball is struck
    J.mx = since > 0 ? d * way : 0; J.mz = 0; J.sprint = since > 0 && since * DT <= E; hold(K, 'lob', j >= 4 && j < 8); const D = Math.round((due - 0.5) * 60); hold(J, 'shoot', c.press !== false && since >= D && since < D + 15);
    if (c.foe === 'omuzda' && since > 0 && since < due * 60 - 12) Object.assign(foe, { x: p.x - d * 0.35, z: p.z - w * 0.72, vx: p.vx, vz: p.vz, face: p.face, state: 'move' }); if (c.foe === 'yolda' && since === 1) Object.assign(foe, { x: d * (F.HX - 7.5), z: 0, vx: 0, vz: 0, face: w > 0 ? 0 : Math.PI, state: 'move' });
    if (c.mate && since === 1) { Object.assign(third, { x: d * (F.HX - 7.5), z: 0, vx: 0, vz: 0, face: w > 0 ? 0 : Math.PI, state: 'move' }); s.people.all[0].man = third; }
    const { vx, vz, state } = p, told = !!s.who(p); s.step(DT, I); for (const q of I) for (const k of BTNS) q[k].pressed = q[k].released = false; s.events.length = 0; if (left < 0) continue;
    if (left === j) { out.to = b.target === p ? 'ona' : b.target ? 'başkasına' : 'kimseye'; const g = s.ghost(); for (let i = 1; i <= 240; i++) { s.fly(g, DT, false); if ((g.z - spot.z) * w <= 0) { due = i * DT; break; } } }
    if (out.met < 0 && b.last === third) out.mate = true; if (out.met < 0 && (b.owner === p || b.last === p)) out.met = j - left; if (out.met >= 0) { if (j - left > out.met + 45) break; continue; } if (s.phase !== 'play' || b.last !== by /* somebody else has had it first */ || j - left > 180) break;
    out.ball.push(b.x, b.y, b.z); out.run.push(p.x, p.z); out.v.push(hyp(p.vx, p.vz)); if (out.his < 0 && s.who(p)) out.his = j - left; if (out.gap === null && (b.z - p.z) * w <= 0) out.gap = (b.x - p.x) * d;
    if (since > 0 && state === 'move' && p.state === 'move') { out.jolt = Math.max(out.jolt, hyp(p.vx - vx, p.vz - vz)); if (told && s.who(p) && out.to === 'kimseye' /* to a ball that is his the game itself leads him, E or not */) out.fast = Math.max(out.fast, hyp(p.vx, p.vz) - Math.max(hyp(vx, vz), (J.sprint ? LIMIT.run : LIMIT.jog) * p.speed)); }
    if (way && !b.owner && s.who(p) && p.state === 'move') { const m = hyp(p.wx, p.wz), on = m > 1e-6; out.least = Math.min(out.least, ask(s, p, on ? p.wx / m : d * way, on ? p.wz / m : 0, J.sprint)); } c.eye?.(s, p, j - left, due);
  }
  return out;
}
/** both goals, both wings, another seed every time */ const four = (n: number) => Array.from({ length: n }, (_, i) => ({ seed: 100 + i, end: (i % 2 ? 1 : -1) as 1 | -1, wing: (i % 4 < 2 ? 1 : -1) as 1 | -1 }));
const many = (c: Partial<Cross> & { D: number }, n = N) => four(n).map((q) => cross({ ...q, ...c })), both = (c: Partial<Cross> & { D: number }, n = N) => ({ was: without(() => many(c, n)), now: many(c, n) });
const met = (a: Film[]) => a.filter((f) => f.met >= 0).length, share = (a: Film[]) => met(a) / (a.length || 1), same = (a: Film, b: Film) => JSON.stringify([a.met, a.ball, a.run]) === JSON.stringify([b.met, b.ball, b.run]);
/** why he has not got it: the moment, not the angle */ const why = (f: Film) => (f.met >= 0 ? 'değdi' : f.gap === null ? 'top gelmedi' : f.gap < -LIMIT.leg ? 'erken geçti' : f.gap > LIMIT.leg ? 'geç kaldı' : 'yanından geçti');

// ---------------------------------------------------------------- 1.
console.log(`1. UZUN ALÇAK ORTA  (${N} orta: iki kale, iki kanat; alıcı 16 m'den 7 m/s ile, ok öne, D toptan yarım saniye önce; önce > şimdi)\n                 kime gider             E hep basılı   E 0.25 s sonra bırakılmış   kişi onu s sonra oynar   en kısa adım   önce kaçıranlar`);
const cells = [false, true].flatMap((line) => [30, 35, 40, 45].map((D) => ({ name: `${line ? 'taçtan' : 'kanattan'} ${D} m`, D, held: both({ D, line }), free: both({ D, line, E: 0.25 }) }))), long = cells.filter(({ D }) => D >= 40); {
  for (const { name, held: h, free: f } of cells) console.log(`  ${name.padEnd(14)} ${tally(h.now.map((q) => q.to)).padEnd(22)} ${`${met(h.was)} > ${met(h.now)}`.padEnd(14)} ${`${met(f.was)} > ${met(f.now)}`.padEnd(26)}  ${(mid(h.now.map((q) => q.his)) * DT).toFixed(2).padEnd(23)}  ${pct(Math.min(...h.now.map((q) => q.least))).padEnd(13)}  ${tally(h.was.filter((q) => q.met < 0).map(why)) || 'yok'}`);
  const films = cells.flatMap(({ held: h, free: f }) => [h, f]), loose = long.flatMap(({ held: h }) => h.was.filter((q) => q.to === 'kimseye')), his = films.flatMap(({ was, now }) => now.map((q, i) => [was[i], q])).filter(([, q]) => q.to === 'ona'), list = (a: typeof cells) => a.map(({ name }) => name).join(', ') || 'hepsi';
  check('her deneme bir orta olur', films.every(({ was, now }) => [...was, ...now].every((q) => q.sent === 'cross')), `${films.length * 2 * N} orta`); check('ölçüm zayıflığı gerçekten kurar: eskiden E basılı kalınca uzun ortayı çoğunlukla kaçırır', loose.length >= N / 2 && share(loose) < LIMIT.weak, `kimseye atılmamış ${loose.length} uzun ortada ${met(loose)} temas; ${tally(loose.filter((q) => q.met < 0).map(why))}`);
  const no = cells.filter(({ held: h }) => share(h.now) < LIMIT.met), slack = cells.filter(({ free: f }) => share(f.now) < LIMIT.met), less = cells.filter(({ held: h, free: f }) => met(h.now) < met(h.was) || met(f.now) < met(f.was)); check('E basılı koşan her uzaklıkta topla buluşur', !no.length, list(no)); check('E bırakan da', !slack.length, list(slack)); check('hiçbir uzaklıkta eskisinden az değil', !less.length, list(less));
  check('ona atılan ortada tek adım bile değişmez', his.length > N && his.every(([a, b]) => same(a, b)), `${his.length} orta adım adım aynı`); const H = long.flatMap(({ held: h }) => h.now), sides = [(q: { end: number }) => q.end > 0, (q: { end: number }) => q.end < 0, (q: { wing: number }) => q.wing > 0, (q: { wing: number }) => q.wing < 0].map((is) => share(H.filter((_, i) => is(four(N)[i % N])))); check('iki kale ve iki kanat aynı', sides.every((u) => u >= LIMIT.met), sides.map(pct).join('/'));
  console.log(`  uzun ortada ne yapar: önce ${tally(long.flatMap(({ held: h }) => h.was).map((q) => q.kick || (q.met >= 0 ? 'kontrol' : why(q))))}  >  şimdi ${tally(H.map((q) => q.kick || (q.met >= 0 ? 'kontrol' : why(q))))}`);
}

// ---------------------------------------------------------------- 2.
console.log('\n2. DOĞRU AN  (kanattan 45 m, E basılı; alıcı çizgiye ne kadar uzaktan başlar)'); {
  const FROM = [15, 16, 18, 20, 22, 24, 27], rows = FROM.map((x) => ({ x, ...both({ D: 45, x }, 24) })); for (const { x, was, now } of rows) console.log(`  ${x} m'den:  ${met(was)} > ${met(now)} / ${now.length}   en kısa adım ${pct(Math.min(...now.map((q) => q.least))).padEnd(5)}  önce ${tally(was.map(why))}  >  şimdi ${tally(now.map(why))}`);
  check('yetişebilen adım ayarlayıp yetişir', rows.filter(({ x }) => x <= 18).every(({ now }) => share(now) >= LIMIT.met), rows.filter(({ x }) => x <= 18).map(({ x, now }) => `${x} m ${pct(share(now))}`).join(', ')); const late = rows.at(-1)!; check('geç kalanın E\'sine dokunulmaz, koşusu adım adım eskisi', late.now.every((q, i) => q.least === 1 && same(q, late.was[i])), `${late.x} m'den ${tally(late.now.map(why))}; adımı kısalan ${late.now.filter((q) => q.least < 1).length}, koşusu değişen ${late.now.filter((q, i) => !same(q, late.was[i])).length}, en kısa adım %${(100 * Math.min(...late.now.map((q) => q.least))).toFixed(2)}`);
  check('hiçbir yerden eskisinden kötü değil', rows.every(({ was, now }) => met(now) >= met(was)), rows.map(({ was, now }) => `${met(was)}>${met(now)}`).join(' '));
}

// ---------------------------------------------------------------- 3.
console.log('\n3. YANLIŞ AÇI VE KENDİ İRADESİ  (top 0.7 s sonra orada; adam aynı anda aynı topa göre bir yere konur: adımının ne kadarı kalır)'); {
  interface Ask { name: string; /** he may shorten his steps */ helps: boolean; k: number[] } const asks: Ask[] = []; /** scenes in which that person does not play him, or the other one has no man of his own: then every answer below is about somebody else */ let mixed = 0;
  for (const q of four(4)) cross({ ...q, D: 45, seats: 'aynı takım', press: false, eye: (s, p, since, due) => {
    if (since !== Math.round((due - 0.7) * 60)) return; const b = s.ball, me = s.people.all.at(-1)!, mate = s.people.all[0].man; if (s.who(p) !== me || mate === p) mixed++; const foe = s.ps[(1 - p.team) * 11 + 3], g = s.ghost(), d = q.end, keep = { x: p.x, z: p.z, vx: p.vx, vz: p.vz, up: p.up }, { target, lastTeam, owner } = b, inter = s.inter[p.team], { charging, buf } = me; for (let i = 0; i < 42; i++) s.fly(g, DT, false); const v = hyp(g.vx, g.vz), along: [number, number] = [g.vx / v, g.vz / v];
    /* he runs along `way` and has `far` metres to the place where it crosses that way */ const put = (name: string, helps: boolean, way: [number, number], far: number, o: { E?: boolean; shoots?: boolean; change?: () => void } = {}) => {
      const E = o.E ?? true, pace = (E ? LIMIT.run : LIMIT.jog) * p.speed; Object.assign(p, { x: g.x - way[0] * far, z: g.z - way[1] * far, vx: way[0] * pace, vz: way[1] * pace, up: false }); s.inter[p.team] = me.man = p; me.buf = null; me.charging = o.shoots ? 'shoot' : ''; o.change?.(); const k = ask(s, p, way[0], way[1], E); (asks.find((a) => a.name === name) ?? asks[asks.push({ name, helps, k: [] }) - 1]).k.push(k); Object.assign(b, { target, lastTeam, owner }); s.inter[p.team] = inter; Object.assign(me, { charging, buf });
    };
    put('kaleye koşar, E ve D basılı', true, [d, 0], 3, { shoots: true }); put('kaleye koşar, E basılı, düğme yok', true, [d, 0], 3); put('kaleye koşar, E yok', true, [d, 0], 3, { E: false }); put('kaleden uzağa koşar, düğme yok', false, [-d, 0], 3); put('kaleden uzağa koşar ama D ile vurmak ister', false, [-d, 0], 3, { shoots: true });
    put('top arkasından, koştuğu yöne geliyor', false, along, 3); put('top tam yüzüne geliyor', false, [-along[0], -along[1]], 3); put('geç kalıyor', false, [d, 0], 9); put('yerini çoktan geçmiş', false, [d, 0], -1); put('artık duramaz', false, [d, 0], 0.5); put('top başkasına atılmış', false, [d, 0], 3, { change: () => { b.target = s.ps[p.team * 11 + 7]; } });
    put('aynı takımdaki öteki kişi topa daha önce varır', false, [d, 0], 3, { change: () => { s.inter[p.team] = mate; } }); put('ortayı rakip yapmış', false, [d, 0], 3, { change: () => { b.lastTeam = (1 - p.team) as Side; } }); put('topu rakip almış', false, [d, 0], 3, { change: () => { b.owner = foe; } }); Object.assign(p, keep);
  } });
  for (const { name, helps, k } of asks) check(name, k.length === 4 && k.every((u) => (helps ? u < 0.95 && u > 0.1 : u === 1)), `${k.map(pct).join(' ')}, ${helps ? 'adımını kısaltır' : 'olduğu gibi koşar'}`); check('bütün sorular soruldu', asks.length === 14, `${asks.length}`); check('ve onu oynayan kişiye: arkadaşının ayrı bir adamı var', !mixed, `${mixed} karışık sahne`);
  for (const [name, way, press] of [['oku geri çeken', -1, false], ['oku geri çekip D\'ye basan', -1, true], ['oku bırakan', 0, false]] as const) { const { was, now } = both({ D: 45, way, press }, 24); check(`${name} adım adım eskisi gibi koşar`, now.every((q, i) => same(q, was[i])), `${met(was)} > ${met(now)} temas / ${now.length}`); }
}

// ---------------------------------------------------------------- 4.
console.log('\n4. İKİ KİŞİ VE RAKİP  (kanattan 40 ve 45 m, E basılı; önce > şimdi)'); {
  const at = (c: Partial<Cross>) => [40, 45].map((D) => both({ D, ...c }, 24)).reduce((a, b) => ({ was: [...a.was, ...b.was], now: [...a.now, ...b.now] })), tell = (name: string, { was, now }: { was: Film[]; now: Film[] }) => console.log(`  ${name.padEnd(28)} ${`${met(was)} > ${met(now)}`.padEnd(9)} / ${now.length}   şimdi ${tally(now.map((q) => q.kick || (q.met >= 0 ? 'kontrol' : why(q))))}`);
  const seats = Object.keys(SEATS).map((k) => ({ k, r: at({ seats: k }) })); for (const { k, r } of seats) tell(k, r); check('tek kişi, karşılıklı ve aynı takım: herkes buluşur', seats.every(({ r }) => share(r.now) >= LIMIT.met), seats.map(({ k, r }) => `${k} ${pct(share(r.now))}`).join(', '));
  const foes = (['omuzda', 'yolda', 'kaleci'] as const).flatMap((foe) => ['tek kişi', 'aynı takım'].map((k) => ({ name: `rakip ${foe}, ${k}`, r: at({ foe, seats: k }) }))); for (const { name, r } of foes) tell(name, r); check('rakip varken de eskisinden az topa değmez', foes.every(({ r }) => met(r.now) >= met(r.was)), foes.map(({ r }) => `${met(r.was)}>${met(r.now)}`).join(' '));
  const theirs = at({ seats: 'aynı takım', mate: true }), got = theirs.now.filter((q) => q.mate).length; console.log(`  ${'arkadaşı yolda, aynı takım'.padEnd(28)} topu arkadaşı alır ${theirs.was.filter((q) => q.mate).length} > ${got} / ${theirs.now.length}`); check('top açıkça arkadaşınınsa koşusu adım adım eskisi', got >= theirs.now.length * LIMIT.met && theirs.now.every((q, i) => q.least === 1 && same(q, theirs.was[i])), `koşusu değişen ${theirs.now.filter((q, i) => !same(q, theirs.was[i])).length}, adımı kısalan ${theirs.now.filter((q) => q.least < 1).length}`);
}

// ---------------------------------------------------------------- 5.
console.log('\n5. DOKUNMAMASI GEREKENLER'); {
  const pairs = cells.flatMap(({ held: h, free: f }) => [h, f]).flatMap(({ was, now }) => now.map((q, i) => [was[i], q] as const)), all = pairs.map(([, q]) => q), way = pairs.filter(([a, b]) => { const n = Math.min(a.ball.length, b.ball.length); for (let i = 0; i < n; i++) if (a.ball[i] !== b.ball[i]) return true; return false; });
  check('top ona değene kadar aynı yoldan gider, son basamağına kadar', !way.length, `${way.length} / ${pairs.length} başka`); check('kural yalnız adımın boyuna dokunur: yöne, E\'ye, topa ve zara değil', !odd, `${odd} kez`); const jolt = Math.max(...all.map((q) => q.jolt)), was = Math.max(...pairs.map(([a]) => a.jolt)), fast = Math.max(...all.map((q) => q.fast)); check('yavaşlatan yalnız bacakları, ışınlanma yok', jolt <= LIMIT.legs, `bir karede en çok ${was.toFixed(2)} > ${jolt.toFixed(2)} m/s`); check('kimse okun ve E\'nin istediğinden hızlı koşmaz', fast < 0.02, `en çok ${fast.toFixed(3)} m/s fazla`);
  const one: Cross = { ...four(1)[0], D: 45 }, twice = [0, 1].map(() => JSON.stringify(cross(one))); check('aynı tohum aynı film', twice[0] === twice[1], `${twice[0].length} harf`);
  const alone = () => { let h = 2166136261; for (const seed of [71, 72]) { const s = new Sim({ half: 40, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), I = newInput(); s.setPhase('kickoff'); for (let i = 0; i < 60 * 100 && s.phase !== 'full' && !s.so; i++) { s.step(DT, I); s.events.length = 0; for (const x of [s.ball.x, s.ball.z, s.rng.s]) h = Math.imul(h ^ (Math.round(x * 1e6) | 0), 16777619) >>> 0; if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); } } return h.toString(36); }, a = without(alone), b = alone(); check('bilgisayarın kendi maçları adım adım aynı', a === b, `${a} / ${b}`);
}

// ---------------------------------------------------------------- 6.
console.log('\n6. ADIM ADIM  (kanattan 45 m, tek kişi, E basılı; top = alıcının koştuğu yere kalan yol)'); {
  const c: Cross = { ...four(1)[0], D: 45 }, a = without(() => cross(c)), b = cross(c), far = (f: Film, i: number) => (f.run[i * 2] === undefined ? '      -       -' : `${(F.HX - Math.abs(f.run[i * 2])).toFixed(2).padStart(7)} ${f.v[i].toFixed(1).padStart(7)}`); console.log('       s    top m   önce: çizgiye     hız   şimdi: çizgiye    hız');
  for (let i = 0; i < Math.max(a.v.length, b.v.length); i += 6) { const f = a.v.length > i ? a : b; console.log(`  ${(i * DT).toFixed(2).padStart(6)}  ${Math.abs(f.ball[i * 3 + 2] - f.run[i * 2 + 1]).toFixed(1).padStart(7)}      ${far(a, i)}      ${far(b, i)}`); } console.log(`  önce ${why(a)}${a.met < 0 && a.gap !== null ? ` (${Math.abs(a.gap).toFixed(1)} m)` : ''}, şimdi ${why(b)}${b.met >= 0 ? ` (${(b.met * DT).toFixed(2)} s, ${b.kick || 'kontrol'})` : ''}`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
