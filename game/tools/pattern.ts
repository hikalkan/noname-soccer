// node tools/pattern.ts [matches for each kind, 6] - does the computer's side learn from attacks that come down the same wing again and again, and is it still fair?
// 1. the memory: what counts as an attack and what only looks like one, how it grows and fades, both wings, both ends, half-time, the levels, and that it knows nothing it could not have seen
// 2. pictures with everybody on the pitch and real buttons: the winger's pass to the forward, and the same ball over to the other side. Every picture is played twice, by a side that has seen five attacks and by the same side without that memory; up to the first step into the way the two are one and the same
// 3. whole matches of somebody who only knows one wing and of somebody who uses both, each of them also against the same side without a memory
// 4. what it costs. The exit code is 1 when a limit is broken.
import { F } from '../src/game/field.ts';
import { learn, step } from '../src/game/pattern.ts';
import { Sim, type Config } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, T0 = Date.now(), GAMES = +(process.argv[2] ?? 6), CLUBS = ['ŞİMŞEK', 'TORMENTA', 'RONIN', 'FALKEN', 'SIMBA'], KOLAY = 0.45, ORTA = 0.76, ZOR = 0.95;
/** the wing as the attackers see it: -1 = their left, 1 = their right. The end they attack: 1 = +x */
type Sign = 1 | -1;
let bad = 0; const check = (what: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(74)} ${info}`); };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), f2 = (x: number) => x.toFixed(2), pc = (x: number) => `%${Math.round(100 * x)}`;
/** a mean and the luck in it */
const error = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2)) / Math.max(1, a.length - 1)); }, give = (a: number[]) => `${f2(mean(a))} ±${f2(error(a))}`;
const hold = (I: Input, k: BtnName, down: boolean) => { const q = I[k]; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; };

const make = (o: Partial<Config> = {}, end: Sign = 1) => { const s = new Sim({ half: 6000, difficulty: ZOR, seed: 5, human: true, style: STYLES[3], ...o }, [0.8, 0.8]); s.dir = [end, -end]; s.set = null; s.setPhase('play'); s.now = 20; return s; };
const forget = (s: Sim) => { s.habit.seen = [0, 0]; };
// ------------------------------------------------------------------ attacks as the memory sees them: only the ball and the man who has it move
/** metres to the goal line, metres to the right of the middle */
type Spot = [number, number];
const DOWN: Spot[] = [[48, 22], [30, 23], [15, 18]];
const has = (s: Sim, p: Pl) => { s.ball.owner = p; s.ball.lastTeam = p.team; if (s.had !== p.team) { s.had = p.team; s.wonAt = s.now; } };
const tick = (s: Sim) => { s.tick++; s.now += DT; learn(s); };
/** one of them takes it along these spots, on the other wing with `wing` = -1 */
function run(s: Sim, path: Spot[], wing: Sign = 1, pace = 7) {
  const d = s.dir[0], b = s.ball; has(s, s.ps[wing > 0 ? 8 : 5]);
  for (let i = 1; i < path.length; i++) { const [a0, w0] = path[i - 1], [a1, w1] = path[i], n = Math.ceil((hyp(a1 - a0, w1 - w0) / pace) * 60); for (let k = 1; k <= n; k++) { const u = k / n; b.x = (F.HX - a0 - (a1 - a0) * u) * d; b.z = (w0 + (w1 - w0) * u) * wing * d; tick(s); } }
}
/** the others have the ball for so long */
const theirs = (s: Sim, sec = 2) => { has(s, s.ps[13]); s.ball.x = -20 * s.dir[0]; for (let t = 0; t < sec; t += DT) tick(s); };
const teach = (s: Sim, n: number, wing: Sign = 1) => { for (let i = 0; i < n; i++) { run(s, DOWN, wing); theirs(s); } };
const seen = (s: Sim) => s.habit.seen.map((x) => +x.toFixed(2)), about = (a: number[], l: number, r: number) => Math.abs(a[0] - l) < 0.35 && Math.abs(a[1] - r) < 0.35;

console.log('1. Hafıza');
{
  const after = (f: (s: Sim) => void, o: Partial<Config> = {}, end: Sign = 1) => { const s = make(o, end); f(s); return seen(s); }, say = (a: number[]) => a.map(f2).join(' / ');
  const one = after((s) => teach(s, 1)), three = after((s) => teach(s, 3)), left = after((s) => teach(s, 3, -1)); check('kanattan gelen her tehlikeli atak bir kez sayılır, doğru kanada', about(one, 0, 1) && about(three, 0, 2.8) && about(left, 2.8, 0), `${say(one)}, üçü ${say(three)}, soldan ${say(left)}`);
  const dance = after((s) => run(s, [...DOWN, [40, 24], [14, 20], [44, 24], [12, 16], [38, 20], [10, 15]])), nick = after((s) => { run(s, DOWN); theirs(s, 0.4); run(s, DOWN); }); check('aynı hücumda gidip gelmek ve kısa bir temas ikinci atak değildir', about(dance, 0, 1) && about(nick, 0, 1), `${say(dance)}, temas ${say(nick)}`);
  const fake: [string, Spot[]][] = [['orta sahada kanatta oyalanma', [[60, 25], [32, 25], [58, 25], [30, 24], [55, 24]]], ['ortadan atak', [[50, 2], [15, 3]]], ['köşede kazanılan top', [[25, 20], [8, 22]]], ['kanattan dönüp çok sonra ortadan', [[40, 20], [34, 20], [55, 0], [15, 0]]]], hits = fake.map(([, p]) => after((s) => run(s, p))); check('sahte tekrar sayılmaz', hits.every((a) => a[0] + a[1] === 0), fake.map(([n], i) => `${n} ${say(hits[i])}`).join(', '));
  const restart = (kind: 'throwin' | 'corner' | 'freekick' | 'goalkick', x: number) => after((s) => { s.dead(kind, 0, x, 30, ''); tick(s); s.set = null; s.phase = 'play'; run(s, DOWN); }), dead = [restart('corner', 49), restart('throwin', 20), restart('freekick', 12), restart('goalkick', -44)]; check('rakip yarıdaki duran topun devamı sayılmaz, kendi kalesinden başlayan sayılır', dead.slice(0, 3).every((a) => a[0] + a[1] === 0) && about(dead[3], 0, 1), dead.map(say).join(', '));

  /** how much of the step somebody makes when the next attack comes down the wing they expect it on */
  const ready = (s: Sim) => {
    const w: Sign = s.habit.seen[1] >= s.habit.seen[0] ? 1 : -1, d = s.dir[0], b = s.ball; b.x = 14 * d; b.z = 22 * d * w; for (const p of s.ps) { const [x, z] = s.anchor(p, b.x, b.z, !p.team); Object.assign(p, { x, z }); Object.assign(s.plan[p.id], { x, z, run: false }); }
    let k = 0, man = 0; has(s, s.ps[w > 0 ? 8 : 5]); for (let t = 0; t < 2; t += DT) { tick(s); if (s.habit.k > k) { k = s.habit.k; man = s.habit.man!.idx; } } return { k, man };
  };
  const grow = [0, 1, 2, 3, 4, 5].map((n) => { const s = make(); teach(s, n); return ready(s).k; }); check('kademe kademe: bir atak hiçbir şey değiştirmez, iki atak az, tekrarı çok', grow[0] === 0 && grow[1] === 0 && grow[2] < 0.35 && grow.every((k, i) => !i || k >= grow[i - 1]) && grow[3] > grow[2] + 0.15 && grow[5] > 0.9, grow.map(f2).join(' '));
  const fade = [0, 60, 120, 180, 240].map((sec) => { const s = make(); teach(s, 5); theirs(s, sec); return ready(s).k; }); check('zamanla unutur, birden değil', fade.every((k, i) => !i || k <= fade[i - 1]) && fade[1] > 0.5 && fade[3] < 0.3 && fade[4] === 0, `0/60/120/180/240 sn: ${fade.map(f2).join(' ')}`);
  const mix = make(); for (let i = 0; i < 4; i++) { teach(mix, 1, 1); teach(mix, 1, -1); } const turn = make(); teach(turn, 4, 1); const was = ready(turn); theirs(turn); teach(turn, 5, -1); const mid = seen(turn); teach(turn, 2, -1); const now = ready(turn); check('iki kanadı da kullanana karşı beklentisi yoktur', ready(mix).k === 0, say(seen(mix))); check('öbür kanada geçince geri döner ve onu öğrenir', was.k > 0.5 && was.man !== now.man && now.k > 0, `${was.man} → ${now.man}, arada ${say(mid)}`);

  /** what is left of the step half a second, one and three seconds after the ball has got there */
  const later = (away: number, w: number) => { const s = make(); teach(s, 5); ready(s); s.ball.x = (F.HX - away) * s.dir[0]; s.ball.z = w * s.dir[0]; return [0.5, 0.5, 2].map((sec) => { for (let t = 0; t < sec - DT / 2; t += DT) tick(s); return s.habit.k; }); }, goal = later(14, 18), other = later(36, -22);
  check('gol önünde hemen yerine döner, oyun öbür kanada geçince gecikir', goal[1] === 0 && other[0] > 0.6 && other[1] > 0.35 && other[2] === 0, `0.5/1/3 sn: gol önü ${goal.map(f2).join(' ')}, öbür kanat ${other.map(f2).join(' ')}`);

  const half = make(); teach(half, 5); const h1 = ready(half); half.next = 'second'; half.nextHalf(); half.set = null; half.setPhase('play'); const h2 = ready(half), side = Math.sign(half.ps[8].fz * half.dir[0]) === Math.sign(half.ball.z); check('devrede kaleler değişir, kanat ve adam aynı kalır', half.period === 2 && half.dir[0] === -1 && h1.man === h2.man && h2.k > 0.5 && side, `${h1.man} → ${h2.man}, ${f2(h1.k)} → ${f2(h2.k)}`);
  const ends = ([1, -1] as const).flatMap((end) => ([1, -1] as const).map((wing) => { const s = make({}, end); teach(s, 3, wing); const r = ready(s); return [...seen(s), r.k, r.man]; })); check('iki kalede aynı', JSON.stringify(ends[0]) === JSON.stringify(ends[2]) && JSON.stringify(ends[1]) === JSON.stringify(ends[3]) && Math.abs(ends[0][2] - ends[1][2]) < 1e-9, ends.map((e) => e.map((x) => +x.toFixed(2)).join('/')).join(' '));
  const none = (o: Partial<Config>) => { const s = make(o); teach(s, 6); return seen(s).every((x) => !x) && !ready(s).k; }; check('KOLAY öğrenmez, kupa finalinde de; bilgisayar kendine, iki kişi birbirine karşı da', [KOLAY, 0.55].every((difficulty) => none({ difficulty })) && none({ human: false }) && none({ seats: [0, 1] }) && none({ seats: [1] }));
  const size = (difficulty: number, club: number) => step(make({ difficulty, style: STYLES[club] })), all = [0.62, ORTA, ZOR].flatMap((d) => CLUBS.map((_, c) => size(d, c))); check('adım 1-2 m civarı, ZOR > ORTA, en çok planlı pres yapan kulüpte', Math.min(...all) > 0.75 && Math.max(...all) <= 2 && CLUBS.every((_, c) => size(ZOR, c) > size(ORTA, c) && (c === 3 || size(ZOR, 3) > size(ZOR, c))), CLUBS.map((n, c) => `${n} ${f2(size(ORTA, c))}/${f2(size(ZOR, c))}`).join(' '));
  const blind = (f: (s: Sim) => void) => { const s = make(); f(s); const dice = s.rng.s; teach(s, 4); const r = ready(s); return JSON.stringify([seen(s), r, s.rng.s === dice, s.ps.map((p) => [p.speed, p.skill, p.power, s.legs(p)])]); }, plain = blind(() => {}); check('skoru, dakikayı, basılan tuşu bilmez; zar atmaz, kimseyi güçlendirmez', [(s: Sim) => { s.score = [4, 0]; }, (s: Sim) => { s.score = [0, 4]; s.period = 2; s.time = s.len * 0.9; }, (s: Sim) => { Object.assign(s.me, { charging: 'pass', charge: 0.6, mx: 1, mz: -1, sprint: true }); }].every((f) => blind(f) === plain) && plain.includes('true'));
}

// ------------------------------------------------------------------ pictures
type Men = { x: number; z: number }[];
/** `men` = the eleven defenders after every step from the kick on, `kick` = its step, man = who steps into the way (0 = nobody), lane = metres from everybody to the way of the ball, ok = it has got to one of his own */
interface Take { men: Men[]; kick: number; man: number; lane: number[]; ok: boolean; got: boolean }
/** The winger comes down the line, at a jog on ORTA and at a sprint on ZOR, where he would not get far otherwise. 36 m from the goal line (ZOR 38) he plays it to the forward, or over to the other side. Null = he has lost it before */
function take(knows: boolean, level: number, club: number, end: Sign, wing: Sign, seed: number, over: boolean): Take | null {
  const s = make({ difficulty: level, style: STYLES[club], seed }, end), I = newInput(); teach(s, 5, wing); if (!knows) forget(s); const R = s.rng, p = s.ps[wing > 0 ? 8 : 5], bx = (F.HX - 60) * end, bz = 22 * wing * end;
  for (const q of s.ps) { s.resetTo(q); const [x, z] = s.anchor(q, bx, bz, !q.team); Object.assign(q, { x: x + R.range(-1, 1), z: z + R.range(-1, 1), face: (s.dir[q.team] * Math.PI) / 2, think: R.range(0, 0.3) }); Object.assign(s.plan[q.id], { x: q.x, z: q.z, run: false }); }
  Object.assign(p, { x: bx, z: bz, vx: 5 * end }); s.putBall(bx + 0.5 * end, bz); s.ball.lastTeam = 0; s.ctrl = p; s.gain(p); s.had = 0; s.wonAt = s.now - 3; s.events.length = 0; I.sprint = level > 0.9;
  let out: Take | null = null, to: Pl | null = null, at = 0; for (let i = 0; i < 700; i++) {
    if (!to) { I.mx = end; I.mz = 0; if (s.ball.owner !== p) return null; if (F.HX - p.x * end < (level > 0.9 ? 38 : 36)) { at = i; const l = (q: Pl) => hyp(q.x - p.x, q.z - p.z); to = over ? s.ps[wing > 0 ? 5 : 8] : l(s.ps[9]) < l(s.ps[10]) ? s.ps[9] : s.ps[10]; } }
    if (to && !out) { const l = hyp(to.x - p.x, to.z - p.z); I.mx = (to.x - p.x) / l; I.mz = (to.z - p.z) / l; hold(I, over ? 'lob' : 'pass', i < at + (over ? 30 : 7)); } else if (out) { I.mx = I.mz = 0; for (const k of BTNS) hold(I, k, false); }
    s.step(DT, I); const b = s.ball, men = () => s.ps.slice(11).map(({ x, z }) => ({ x, z }));
    for (const e of s.events.splice(0)) if (e.e === 'kick' && e.p === p && !out) {
      if (!b.target) return null; const vx = b.target.tx - b.x, vz = b.target.tz - b.z, L2 = vx * vx + vz * vz, lane = s.ps.slice(11).map((q) => { const u = Math.max(0.2, Math.min(0.95, ((q.x - b.x) * vx + (q.z - b.z) * vz) / L2)); return hyp(q.x - b.x - vx * u, q.z - b.z - vz * u); });
      out = { men: [], kick: i, man: s.habit.k ? s.habit.man!.idx : 0, lane, ok: false, got: false };
    }
    if (out) { out.men.push(men()); const o = b.owner; if (o && o !== p && !out.got) { out.got = true; out.ok = o.team === 0; } if ((out.got && out.men.length > 60) || s.phase !== 'play') return out; }
  } return out;
}
console.log('\n2. Sahada, gerçek tuşlarla: hafızası silinmiş takım → beş atak görmüş takım');
{
  const pairs = (level: number, club: number, over: boolean) => ([1, -1] as const).flatMap((end) => ([1, -1] as const).flatMap((wing) => Array.from({ length: level > 0.9 ? 140 : 24 }, (_, i) => [take(false, level, club, end, wing, 400 + i * 7, over), take(true, level, club, end, wing, 400 + i * 7, over)] as const))).flatMap(([a, c]) => (a && c && c.man ? [[a, c] as const] : []));
  const far = (a: Men, c: Men, i: number) => hyp(a[i].x - c[i].x, a[i].z - c[i].z), near = (a: Men, c: Men, i: number) => Math.min(...c.filter((_, j) => j).map((q) => hyp(q.x - a[i].x, q.z - a[i].z)));
  /** metres nearer to the way of the ball at the kick, metres he is somewhere else then, the same for the others, metres of free grass around his usual place a second later, and whether the ball gets there more often */
  const all: { level: number; club: number; over: boolean; lane: number[]; moved: number[]; rest: number[]; gap: number[]; ok: number[] }[] = [];
  for (const [name, level] of [['ORTA', ORTA], ['ZOR', ZOR]] as const) for (const club of [0, 3]) for (const over of [false, true]) {
    const P = pairs(level, club, over), same = P.filter(([a, c]) => a.kick === c.kick), q = { level, club, over, lane: P.map(([a, c]) => a.lane[c.man] - c.lane[c.man]), moved: same.map(([a, c]) => far(a.men[0], c.men[0], c.man)), rest: same.map(([a, c]) => mean(a.men[0].flatMap((_, i) => (i === c.man ? [] : [far(a.men[0], c.men[0], i)])))), gap: same.flatMap(([a, c]) => (a.men[60] && c.men[60] ? [near(a.men[60], c.men[60], c.man)] : [])), ok: P.map(([a, c]) => +c.ok - +a.ok) }; all.push(q);
    console.log(`  ${name.padEnd(5)}${CLUBS[club].padEnd(8)}${over ? 'öbür kanada' : 'forvete    '} ${String(P.length).padStart(3)} çift: pas hattına ${give(q.lane)} m yakın, adam ${give(q.moved)} m, ötekiler ${give(q.rest)} m kaymış, 1 sn sonra yerinde ${give(q.gap)} m boş, pas ${pc(mean(P.map(([a]) => +a.ok)))} → ${pc(mean(P.map(([, c]) => +c.ok)))} (${give(q.ok)})`);
  }
  const of = (k: 'lane' | 'moved' | 'rest' | 'gap' | 'ok', f: (q: (typeof all)[number]) => boolean) => all.filter(f).flatMap((q) => q[k]), at = (level: number) => (q: { level: number }) => q.level === level, sure = (a: number[]) => mean(a) > 3 * error(a);
  for (const [name, level] of [['ORTA', ORTA], ['ZOR', ZOR]] as const) { const lane = of('lane', (q) => at(level)(q) && !q.over); check(`${name}: forvete giden pasın hattına yaklaşır`, sure(lane) && mean(lane) > 0.15, `${give(lane)} m, ${lane.length} çift`); }
  const press = of('moved', (q) => q.club === 3 && q.level === ORTA), plain = of('moved', (q) => q.club === 0 && q.level === ORTA), rest = of('rest', () => true), gap = of('gap', (q) => q.over), ok = of('ok', () => true);
  check('planlı pres yapan kulüp daha çok yaklaşır, kimse 2 metreden fazla değil', mean(press) > mean(plain) + 0.1 && mean(press) < 2, `FALKEN ${give(press)}, ŞİMŞEK ${give(plain)} m`); check('ötekiler yerinde kalır', mean(rest) < 0.25, `${give(rest)} m`);
  check('top öbür kanada giderken onun yeri bir saniye sonra hâlâ boştur', sure(gap) && mean(gap) > 0.3, `${give(gap)} m`); check('duvar değildir: pas atmak ne imkânsızlaşır ne bedavaya gelir', Math.abs(mean(ok)) < 0.12, give(ok));
}

// ------------------------------------------------------------------ whole matches
/** Somebody at the keyboard, eight directions, a new idea five times a second. He takes the ball down his wing, plays it inside to a forward or shoots. `both` = he changes the wing with every ball he wins */
function person(s: Sim, I: Input, both: boolean) {
  let key: BtnName | '' = '', left = 0, next = 0, t = 0, n = 0, mine = false; const press = (k: BtnName, ticks: number) => { key = k; left = ticks; next = t + ticks + 14; }, steer = (x: number, z: number) => { const go = hyp(x, z) > 0.4, a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4); I.mx = go ? Math.cos(a) : 0; I.mz = go ? Math.sin(a) : 0; };
  const decide = () => {
    const p = s.ctrl, b = s.ball, d = s.dir[0], o = b.owner, set = s.set?.taker === p && s.set.ready; I.sprint = true; if (o && (o.team === 0) !== mine) { mine = o.team === 0; if (mine) n++; } const wing = both && n % 2 ? -1 : 1;
    if (o !== p && !set) { const D = hyp(s.goalX(0) + b.x, b.z) || 1, k = o ? 1.4 : 0; steer(b.x + b.vx * 0.3 - ((s.goalX(0) + b.x) / D) * k - p.x, b.z + b.vz * 0.3 - (b.z / D) * k - p.z); if (o?.team === 1 && t >= next && hyp(b.x - p.x, b.z - p.z) < 4) press('tackle', 36); return; }
    const away = F.HX - p.x * d, w = p.z * d * wing, close = s.space(p.x, p.z, 1), goal = hyp(away, p.z); if (away < 22 || (away < 34 && w < 11)) steer((away / goal) * d, -p.z / goal); else steer(d, Math.max(-1, Math.min(1, (22 - w) * 0.14)) * wing * d); if (t < next) return; if (goal < 19) { press('shoot', 28); return; }
    let to: Pl | null = null, best = 0.5; for (const q of s.mates(0)) { const D = hyp(q.x - p.x, q.z - p.z); if (q === p || !q.idx || D < 5 || D > 27 || s.rules.beyond(q)) continue; const v = s.lane(p.x, p.z, q.x, q.z, 1) * 0.8 + Math.min(5, s.space(q.x, q.z, 1)) * 0.1 + (q.x - p.x) * d * 0.03 + (away > 34 ? q.z * d * wing * 0.03 : q.role === 'FW' ? 0.6 : -0.4); if (v > best) { best = v; to = q; } }
    if (to && (set || close < 3.2 || (away < 30 && w > 11 && to.role === 'FW'))) { steer(to.x - p.x, to.z - p.z); press('pass', 7); } else if (set) press('pass', 7);
  };
  return () => { if (t % 12 === 0 && !key) decide(); for (const k of BTNS) hold(I, k, key === k); if (--left <= 0) key = ''; t++; };
}
interface Game { attacks: [number, number]; on: number; ours: number; his: number; shots: number; against: number; inside: number; found: number; steps: number; /** steps in which somebody is sent who is needed elsewhere, or further than he may go */ wrong: number; print: string }
function match(level: number, club: number, both: boolean, seed: number, knows: boolean): Game {
  const s = new Sim({ half: 180, difficulty: level, seed, human: true, style: STYLES[club], draw: true }, [0.8, 0.8]), I = newInput(), hands = person(s, I, both), G: Game = { attacks: [0, 0], on: 0, ours: 0, his: 0, shots: 0, against: 0, inside: 0, found: 0, steps: 0, wrong: 0, print: '' }; let told = false, pass = false, sum = 0; s.setPhase('kickoff'); s.events.length = 0;
  for (; G.steps < 40000 && s.phase !== 'full'; G.steps++) {
    hands(); const play = s.phase === 'play'; s.step(DT, I); const M = s.habit, b = s.ball, m = M.man; if (M.told && !told && s.phase === 'play') G.attacks[M.wing]++; told = M.told; if (!knows) forget(s); if (M.k > 0) G.on++;
    if (m && M.k && (!play || m.team !== 1 || !m.idx || m.role === 'FW' || m.post === 'cb' || [s.press[1], s.cover[1], s.sweep[1]].includes(m) || hyp(M.x, M.z) > step(s) + 1e-9)) G.wrong++; if (s.tick % 60 === 0) sum += b.x * 3 + b.z + s.ps[15].x;
    if (pass && (b.owner || s.phase !== 'play')) { if (b.owner?.team === 0) G.found++; pass = false; }
    for (const e of s.events.splice(0)) if (e.e === 'kick' && e.p.team === 0 && e.kind === 'pass' && s.phase === 'play' && b.target?.role === 'FW' && Math.abs(b.z) > 12 && F.HX - b.x * s.dir[0] < 50) { G.inside++; pass = true; }
    if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  } [G.ours, G.his] = s.score; [G.shots, G.against] = s.stats.shots; G.print = sum.toFixed(6) + s.rng.s; return G;
}
console.log(`\n3. Bütün maçlar, ${GAMES}'er: hafızası her adımda silinen takım → öğrenen takım`);
{
  const on: Record<string, number> = {}; let wrong = 0, easy = true, again = true;
  for (const [name, level] of [['KOLAY', KOLAY], ['ORTA', ORTA], ['ZOR', ZOR]] as const) for (const both of level < 0.6 ? [false] : [false, true]) {
    const [a, c] = [false, true].map((k) => Array.from({ length: level < 0.6 ? Math.min(2, GAMES) : GAMES }, (_, i) => match(level, 3, both, 700 + i * 31, k))), of = (G: Game[], f: (g: Game) => number) => mean(G.map(f)), duo = (f: (g: Game) => number) => `${f2(of(a, f))} → ${f2(of(c, f))} (${give(c.map((g, i) => f(g) - f(a[i])))})`; on[name + both] = of(c, (g) => g.on / g.steps); wrong += of(c, (g) => g.wrong); if (level < 0.6) easy = c.every((g, i) => g.print === a[i].print); else if (!both) again &&= match(level, 3, both, 700, true).print === c[0].print;
    console.log(`  ${name.padEnd(6)}${both ? 'iki kanat' : 'tek kanat'}: sayılan atak sol/sağ ${[0, 1].map((i) => f2(of(c, (g) => g.attacks[i]))).join('/')}, sürenin ${pc(on[name + both])}'inde adım; kanattan forvete ${duo((g) => g.inside)}, bulan ${pc(of(a, (g) => g.found) / (of(a, (g) => g.inside) || 1))} → ${pc(of(c, (g) => g.found) / (of(c, (g) => g.inside) || 1))}; şut ${duo((g) => g.shots)}; gol ${duo((g) => g.ours)}; yenen ${duo((g) => g.his)}`);
  }
  check('KOLAY: maç adım adım aynı', easy); check('tek kanada karşı daha çok, iki kanada karşı daha az', on.ORTAfalse + on.ZORfalse > on.ORTAtrue + on.ZORtrue, ['ORTA', 'ZOR'].map((n) => `${n} ${pc(on[n + false])} / ${pc(on[n + true])}`).join(', ')); check('ilk adam, ikinci adam, son adam, stoper, kaleci hiç gönderilmez; adım sınırı aşılmaz', wrong === 0, String(wrong)); check('aynı tohum aynı maç', again);
}

console.log('\n4. Bedeli');
{
  const s = make(); teach(s, 5); run(s, [[48, 22], [40, 22]]); const cost = (f: () => void, n: number) => { const t = performance.now(); for (let i = 0; i < n; i++) f(); return (1000 * (performance.now() - t)) / n; }; cost(() => learn(s), 2e4); const one = cost(() => learn(s), 2e5), live = new Sim({ half: 6000, difficulty: ZOR, seed: 3, human: true, style: STYLES[3] }, [0.8, 0.8]), I = newInput(); live.setPhase('kickoff'); cost(() => { live.step(DT, I); live.events.length = 0; }, 600); const step1 = cost(() => { live.step(DT, I); live.events.length = 0; }, 3000);
  check('bir adımın yüzde beşinden azı', one < 0.05 * step1, `${one.toFixed(2)} µs, bütün adım ${step1.toFixed(0)} µs`);
}
console.log(`\n${bad ? `${bad} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
