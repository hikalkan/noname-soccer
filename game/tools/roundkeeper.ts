// node tools/roundkeeper.ts - round the keeper: does a sham at the right moment put him on the wrong foot, does he see through one that comes too early, and is there no way through him?
// A man runs at him alone, played with real buttons, at both goals and by both teams. The tables stand for goals of a hundred.
// What a sham is worth is never asked of old numbers: every run is played once more, same seed, same equal men, same grass, against the same keeper without misstep.ts, who takes no notice of a shot that is none ('görmezse').
import { registerHooks } from 'node:module';
import { F } from '../src/game/field.ts';
import { believes, brace, carry } from '../src/game/misstep.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, T0 = Date.now(), LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), pc = (x: number) => `%${Math.round(100 * x)}`, n2 = (x: number) => x.toFixed(2);
let bad = 0; const check = (name: string, ok: boolean, note = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); };
const hold = (I: Input, keys: BtnName[]) => { for (const k of BTNS) { const q = I[k], down = keys.includes(k); q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } };

/** the whole game a second time, and only this one module empty in it. Whoever gives misstep.ts something new to do hears of it here: the import fails */
const BLIND = '?blind', EMPTY = 'export const believes = () => 0; export function brace() {} export const stuck = () => false; export function carry() {}'; registerHooks({
  resolve: (s, c, next) => { const r = next(s, c); return c.parentURL?.endsWith(BLIND) && r.url.includes('/src/game/') ? { ...r, url: r.url + BLIND } : r; },
  load: (url, c, next) => { const r = next(url, c); return url.endsWith(`/misstep.ts${BLIND}`) ? { ...r, source: EMPTY } : r; },
});
type Game = typeof Sim;
const NOW: Game = Sim, CONTROL = ((await import('../src/game/sim.ts' + BLIND)) as { Sim: Game }).Sim;

/** düz: no feint, at once to the other side. kırma: the arrows one way, then the other. fren: off the sprint button, then to the side. sahte: D, and Q while it is held. son an: D let go, Q when the leg is on its way already */
type Way = 'düz' | 'kırma' | 'fren' | 'sahte' | 'son an';
/** frames after which he turns off to the other side */
const CUT: Record<Way, number> = { düz: 0, kırma: 20, fren: 14, sahte: 22, 'son an': 30 }, WAYS = Object.keys(CUT) as Way[];
/** begins that far from the keeper, metres: far too early, early, in time, in time, too late */
const AT = [16, 11, 9, 6, 3];
/** coming from L metres beside the middle. vur: a shot as soon as he has turned off. geç: round him, and only then */
interface Run { way: Way; at: number; L: number; then: 'vur' | 'geç'; /** the same leg, but he means it: no Q, and D let go when it would have come */ real?: boolean; /** write down where he and the ball are, x and z, until it is struck */ path?: boolean; /** against the keeper who takes no notice of a sham */ blind?: boolean }
interface Out { end: 'gol' | 'aldı' | 'kaçtı' | ''; /** metres he goes along with the feint */ lean: number; /** frames until he goes the other way, 0 = he never did */ turn: number; /** as it is struck: metres from him to the way of the ball, + = he stands on the side of the feint. NaN = no shot */ gap: number; through: boolean; feet: number; /** the furthest his own legs, or his dive, have brought him in one step, the furthest the frame of the goal has moved him aside in one, and the furthest somebody has pushed him */ step: number; aside: number; shove: number; ball: number; trust: number; path: number[] }

function world(level: number, seed: number, team: Side, end: 1 | -1, Game = NOW) {
  const s = new Game({ half: 6000, difficulty: level, seed, human: true, seats: [team] }, [0.8, 0.8]), foe = (1 - team) as Side, p = s.ps[team * 11 + 9], g = s.gk(foe);
  s.dir = team ? [-end, end] : [end, -end]; s.set = null; s.setPhase('play'); s.now = 1; for (const q of s.ps) { s.resetTo(q); q.off = q !== p && !!q.idx; q.x = s.dir[q.team] * -49; q.z = 0; } s.people.all[0].man = p; return { s, p, g };
}
/** metres from the middle of the ball to the middle of him, or to the line from his knees to his head when he lies there */
function body(g: Pl, x: number, z: number) {
  const s = g.save, lies = g.state === 'dive' && !!s && s.done && (s.kind === 'low' || s.kind === 'mid' || s.kind === 'top' || s.kind === 'smother') && g.t > s.land && g.lock - g.t > 0.4; if (!lies) return hyp(x - g.x, z - g.z);
  const c = g.clip.endsWith('_M') ? -1 : 1, ux = Math.cos(g.face) * c, uz = -Math.sin(g.face) * c, l = Math.max(-0.5, Math.min(0.75, (x - g.x) * ux + (z - g.z) * uz)); return hyp(x - g.x - ux * l, z - g.z - uz * l);
}
function play(level: number, r: Run, m: 1 | -1, seed: number, team: Side, end: 1 | -1): Out {
  const { s, p, g } = world(level, seed, team, end, r.blind ? CONTROL : NOW), I = newInput(), b = s.ball, x0 = 30; Object.assign(p, { x: end * (F.HX - x0), z: r.L * end, vx: end * 7, face: (end * Math.PI) / 2 }); Object.assign(g, { x: end * (F.HX - 4.2), z: r.L * 0.1 * end, face: (-end * Math.PI) / 2 }); s.putBall(p.x + end * 0.5, p.z); b.lastTeam = team; s.gain(p);
  const out: Out = { end: '', lean: 0, turn: 0, gap: NaN, through: false, feet: 0, step: 0, aside: 0, shove: 0, ball: 0, trust: believes(s, g, 0), path: [] }, sd = m * end, cut = CUT[r.way]; let t = 0, z0 = 0, shoot = 0, x1 = b.x, z1 = b.z, gx = g.x, gz = g.z, hit = false;
  // His own doing is what his legs or his dive give him in his step (`move` in sim.ts): the pace he makes it with. What else he has got further by the time two men in one place push each other apart (`collide`) somebody or something has done to him,
  // like the post he slides against, which moves him aside; and the rest is those two men. Nothing gets lost in between: the three of them together are all of his way
  const X = s as unknown as { collide(dt: number): void; move(q: Pl, dt: number): void }, crowd = X.collide, legs = X.move; let vx = 0, vz = 0; X.move = (q, dt) => { legs.call(s, q, dt); if (q === g) { vx = g.vx; vz = g.vz; } };
  X.collide = (dt) => { const x = g.x, z = g.z; crowd.call(s, dt); if (s.phase !== 'play') return; out.step = Math.max(out.step, hyp(vx, vz) * dt); out.aside = Math.max(out.aside, hyp(x - gx - vx * dt, z - gz - vz * dt)); out.shove = Math.max(out.shove, hyp(g.x - x, g.z - z)); };
  for (let i = 0; i < 480 && !out.end; i++) {
    const ahead = (g.x - b.x) * end, near = hyp(p.x - g.x, p.z - g.z); if (!t && near < r.at) z0 = g.z; if (t || near < r.at) t++; const keys: BtnName[] = []; let x = end, z = 0; I.sprint = true;
    if (t && t <= cut) { // what he shows him
      if (r.way === 'fren') I.sprint = false; else { x = end * 0.8; z = sd * 0.6; } const Q = r.way === 'sahte' ? 12 : r.way === 'son an' ? 21 : 0; if (Q && t <= (r.real && Q === 12 ? 11 : 12)) keys.push('shoot'); if (t === Q && !r.real) keys.push('change');
    } else if (t && r.then === 'vur') { x = end * 0.7; z = -sd * 0.7; if (t > cut + 2 && t <= cut + 16) keys.push('shoot'); }
    else if (t && !shoot && ahead > 0.2 && Math.abs(b.z - g.z) < 2.3 && F.HX - end * b.x > 3.5) { x = Math.max(1, (g.x - p.x) * end) * end; z = g.z - sd * 3.2 - p.z; }      // round him, on the other side
    else if (t) { x = end * F.HX - b.x; z = -b.z; if (shoot++ < 14) keys.push('shoot'); if (shoot > 45) shoot = 0; }      // and in with it
    const l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; hold(I, keys); s.step(DT, I); if (r.path && t && !b.shot) out.path.push(end * g.x, end * g.z, end * b.x, end * b.z);
    if (t && t <= cut + 18) out.lean = Math.max(out.lean, (g.z - z0) * sd); if (t > cut && !out.turn && g.vz * sd < -0.5) out.turn = t - cut;
    if (g.state === 'move') out.feet = Math.max(out.feet, hyp(g.vx, g.vz)); if (s.phase === 'play' && b.owner !== g) out.ball = Math.max(out.ball, hyp(b.x - x1, b.z - z1));
    // right through him and still at his foot on the other side
    if (b.owner !== p) hit = false; else for (let j = 0; j <= 6; j++) { const u = j / 6; if (body({ ...g, x: gx + (g.x - gx) * u, z: gz + (g.z - gz) * u }, x1 + (b.x - x1) * u, z1 + (b.z - z1) * u) < 0.25) hit = true; } if (hit && (g.x - b.x) * end < -0.4) out.through = true; x1 = b.x; z1 = b.z; gx = g.x; gz = g.z;
    for (const e of s.events) { if (e.e === 'kick' && e.p === p && b.shot && Number.isNaN(out.gap)) out.gap = (((g.z - b.z) * b.vx - (g.x - b.x) * b.vz) / hyp(b.vx, b.vz)) * end * sd; if (e.e === 'goal') out.end = 'gol'; if (e.e === 'save' && e.caught) out.end = 'aldı'; if (e.e === 'miss') out.end = 'kaçtı'; } s.events.length = 0; if (!out.end && (b.owner === g || s.phase !== 'play')) out.end = b.owner === g ? 'aldı' : 'kaçtı';
  } out.trust = believes(s, g, 0) / out.trust; return out;
}
/** sixteen of them from the left, the middle and the right: both sides, both goals and both teams come equally often */
const often = (level: number, r: Omit<Run, 'L'>) => { const a: Out[] = []; for (const L of [-4, 0, 4]) for (let i = 0; i < 16; i++) a.push(play(level, { ...r, L }, i % 2 ? 1 : -1, 700 + i * 13, ((i >> 2) % 2) as Side, i % 4 < 2 ? 1 : -1)); return a; };
const goals = (a: Out[]) => a.filter((q) => q.end === 'gol').length / a.length;

/** the ways without a sham in them */
const PLAIN: Way[] = ['düz', 'kırma', 'fren'], THEN = ['vur', 'geç'] as const;
/** `turned` = the runs in which he has gone the other way at all: the others are no zero */
const turned = (a: Out[]) => a.filter((q) => q.turn).map((q) => q.turn), line = (name: string, row: Out[][]) => console.log(`  ${name.padEnd(9)}`, row.map((a) => String(Math.round(100 * goals(a))).padStart(3)).join(' '), '|', row.map((a) => n2(mean(a.map((q) => q.lean)))).join(' '), '|', row.map((a) => mean(turned(a)).toFixed(0).padStart(2)).join(' '), '|', row.map((a) => a.filter((q) => q.through).length).join(' '));
/** `all` = as he is, `ctl` = the same runs one by one against the keeper who takes no notice of a sham */
const all: Record<string, Out[]> = {}, ctl: Record<string, Out[]> = {}; console.log(`gol %, başladığı uzaklık ${AT.join(' / ')} m | feinte uyduğu yol m | dönene kadar kare | içinden geçen`);
for (const [n, level] of LEVELS) for (const then of THEN) { console.log(`${n} ${then}`); for (const way of WAYS) { const row = (to: typeof all, blind: boolean) => AT.map((at) => (to[`${n} ${then} ${way} ${at}`] = often(level, { way, at, then, blind }))); line(way, row(all, false)); if (way === 'son an') continue; const other = row(ctl, true); if (way === 'sahte') line('görmezse', other); } }
const pick = (from: typeof all) => (n: string, way: Way, at: number, then: Run['then'] = 'vur') => from[`${n} ${then} ${way} ${at}`], of = pick(all), off = pick(ctl), now = (...q: Parameters<typeof of>) => goals(of(...q)), was = (...q: Parameters<typeof of>) => goals(off(...q)), arrow = (a: number, b: number) => `${pc(a)}>${pc(b)}`;

console.log('\nzamanlama, sahteyi görmeyen kaleci>gören kaleci');
for (const [n] of LEVELS) {
  /** so much more than against the one who does not see it, or every time, where there is no room for more */ const gains = (a: number, b: number, by: number) => b > a + by || (b === 1 && a < 1);
  const mid = (f: typeof now) => (f(n, 'sahte', 11) + f(n, 'sahte', 9)) / 2, plain = (now(n, 'düz', 11) + now(n, 'düz', 9)) / 2; check(`${n}: zamanında sahte şut ters ayakta yakalar`, gains(mid(was), mid(now), 0.04) && mid(now) > plain + 0.12, `${arrow(mid(was), mid(now))}, düz ${pc(plain)}`);
  { // not by the goals, which end at a hundred, but by where he stands when it is struck: on the side he was shown, and the ball goes past the other one
    const [a, b] = [off, of].map((f) => mean(f(n, 'sahte', 9).map((q) => q.gap).filter(Number.isFinite))); check(`${n}: vuruş anında topun yoluna daha uzakta kalmıştır`, b > a + 0.15, `${n2(a)}>${n2(b)} m`); }
  check(`${n}: zamanında sahte şutla yanından geçilir`, now(n, 'sahte', 6, 'geç') > was(n, 'sahte', 6, 'geç') + 0.1 && now(n, 'sahte', 6, 'geç') > now(n, 'düz', 6, 'geç') + 0.2, `${arrow(was(n, 'sahte', 6, 'geç'), now(n, 'sahte', 6, 'geç'))}, düz ${pc(now(n, 'düz', 6, 'geç'))}`);
  const early = THEN.map((t) => [was(n, 'sahte', 16, t), now(n, 'sahte', 16, t)]); check(`${n}: erken sahte şut hiçbir şey kazandırmaz`, early.every(([a, b]) => b < a + 0.05) && now(n, 'sahte', 16) < mid(now) - 0.2, early.map(([a, b]) => arrow(a, b)).join(', '));
  // too late is measured against the same sham in time, by the same keeper: at his toes neither of the two is taken in by it
  const late = [[mid(now), now(n, 'sahte', 3)], [now(n, 'sahte', 6, 'geç'), now(n, 'sahte', 3, 'geç')]]; check(`${n}: geç kalan topu kaptırır`, late.every(([a, b]) => b < 0.5 && b < a - 0.15), `zamanında>geç ${late.map(([a, b]) => arrow(a, b)).join(', ')}`);
  const every = AT.flatMap((at) => [now(n, 'sahte', at), now(n, 'sahte', at, 'geç')]); check(`${n}: her yerden geçen bir hile değil`, mean(every) < 0.75, `ortalama ${pc(mean(every))}`);
  // without a sham the two are one and the same keeper: not about as many goals, every single run is the same to the last digit
  const pairs = PLAIN.flatMap((w) => THEN.flatMap((t) => AT.flatMap((at) => of(n, w, at, t).map((q, i) => [q, off(n, w, at, t)[i]])))), other = pairs.filter(([a, b]) => JSON.stringify(a) !== JSON.stringify(b)).length; check(`${n}: sahtesiz şutlar aynı kaldı`, pairs.length > 1000 && !other, `${pairs.length} koşuda ${other} fark`);
}
{ const k = LEVELS.map(([n]) => mean(AT.flatMap((at) => WAYS.flatMap((w) => [now(n, w, at), now(n, w, at, 'geç')])))); check('KOLAY > ORTA > ZOR', k[0] > k[1] && k[1] > k[2], k.map(pc).join(' ')); }

console.log('\nkaleci');
{ // his weight on one leg, all of it or half, and from the next moment on he knows better and wants to go the other way: seconds until his legs let him. No man and no ball, so nothing else can be the reason
  const back = (level: number, load: number) => { const { s, g } = world(level, 5, 0, 1); let k = 0; brace(g, load); for (const side = Math.sign(load); k < 600; k++, s.now += 1 / 600) { g.wz = -side; carry(s, g); if (g.wz === -side) break; } return k / 600; };
  const a = LEVELS.map(([, l]) => back(l, 1)); check('ağırlığını toplaması zaman alır, ama donmaz; iyisi daha çabuk', a.every((x) => x > 0.08 && x < 0.5) && a[0] > a[1] && a[1] > a[2], `${a.map(n2).join(' ')} sn`);
  check('ne kadar kandıysa o kadar sürer, iki yana da aynı', LEVELS.every(([, l], i) => back(l, -1) === a[i] && Math.abs(back(l, 0.5) - a[i] / 2) < 0.005 && back(l, 0.1) === 0), `yarım ${LEVELS.map(([, l]) => n2(back(l, 0.5))).join(' ')} sn`);
}
{ // and the same in the run: how much later he goes the other way than the one who has not looked at the sham. Only runs in which both of them go there: one who never does is not one who does at once
  const a = LEVELS.map(([n]) => [9, 6].flatMap((at) => of(n, 'sahte', at, 'geç').flatMap((q, i) => { const o = off(n, 'sahte', at, 'geç')[i]; return q.turn && o.turn ? [(q.turn - o.turn) / 60] : []; }))), t = a.map(mean); check('koşuda da: sahteyi gören öbür yana daha geç gider', a.every((x) => x.length > 30) && t.every((x) => x > 0.03 && x < 0.5) && t[0] > t[2], `${t.map(n2).join(' ')} sn, ${a.map((x) => x.length).join('/')} koşu`);
}
{ const lean = LEVELS.map(([n]) => [of(n, 'sahte', 9), of(n, 'sahte', 16)].map((a) => mean(a.map((q) => q.lean)))); check('gördüğü yöne en çok bir adım gider', lean.every(([x]) => x > 0.2 && x < 1), lean.map((q) => q.map(n2).join('/')).join(' ') + ' m, 9/16 metreden'); }
{ const sold = of('ORTA', 'sahte', 6), calm = of('ORTA', 'düz', 6); check('bir kez kanan ikincisine daha az inanır', mean(sold.map((q) => q.trust)) < 0.75 && calm.every((q) => q.trust === 1), `${n2(mean(sold.map((q) => q.trust)))}, kanmamış olan ${n2(mean(calm.map((q) => q.trust)))}`); }
for (const [way, Q] of [['sahte', 12], ['son an', 21]] as const) { // the same run, once a sham and once meant: for as long as his eyes need after the Q he cannot know the difference, but by the ball. So only as long as that lies in the same place, too
  let gap = 0, k = 0; for (const [, level] of LEVELS) for (const L of [-4, -3, -2, -1, 0, 1, 2, 3, 4]) for (const end of [1, -1] as const) for (const m of [1, -1] as const) { const [a, b] = [false, true].map((real) => play(level, { way, at: 9, L, then: 'vur', real, path: true }, m, 77, 0, end).path); for (let i = 4 * (Q - 1); i < 4 * (Q + 3) && hyp(a[i + 2] - b[i + 2], a[i + 3] - b[i + 3]) < 0.15; i += 4) { k++; gap = Math.max(gap, hyp(a[i] - b[i], a[i + 1] - b[i + 1])); } } check(`Q'yu bilmez: gözünün gördüğünden önce tepki yok (${way})`, k > 100 && gap < 0.02, `${k} karede en çok ${(100 * gap).toFixed(1)} cm`);
}
{ // turned round by half a circle it is the same match, up to the shot: that scatters
  let gap = 0, k = 0; for (const [, level] of LEVELS) for (const way of ['sahte', 'düz'] as const) for (const L of [-4, 4]) for (const m of [1, -1] as const) { const [a, b] = ([1, -1] as const).map((end) => play(level, { way, at: 7, L, then: 'geç', path: true }, m, 91, 0, end).path); for (let i = 0; i < Math.min(a.length, b.length, 4 * 45); i++) { k++; gap = Math.max(gap, Math.abs(a[i] - b[i])); } } check('iki kalede şuta kadar adım adım aynı', k > 2000 && gap < 1e-6, `${k / 4} karede en çok ${gap.toExponential(1)} m`);
}
{ // the same seeds for each of the eight: in the tables above every goal has its own
  const a: { q: Out; way: Way; i: number }[] = []; for (const way of ['düz', 'sahte'] as const) for (const L of [-4, 0, 4]) for (let n = 0; n < 48; n++) for (let i = 0; i < 8; i++) a.push({ i, way, q: play(0.76, { way, at: AT[1 + (n % 3)], L, then: n % 2 ? 'vur' : 'geç' }, i & 1 ? 1 : -1, 300 + n * 7, (i & 2 ? 1 : 0) as Side, i & 4 ? 1 : -1) });
  const half = (bit: number, e = a) => [goals(e.filter((r) => r.i & bit).map((r) => r.q)), goals(e.filter((r) => !(r.i & bit)).map((r) => r.q))], k = [half(4), half(2)]; check('iki kalede ve iki takımda aynı', k.every(([x, y]) => Math.abs(x - y) < 0.05), k.map((q) => q.map(pc).join('/')).join(' '));
  // to one side he strikes it with his strong foot (ability.ts). That is so without any sham, and a sham must not add to it
  const [plain, sham] = (['düz', 'sahte'] as const).map((way) => half(1, a.filter((r) => r.way === way))), by = ([x, y]: number[]) => Math.abs(x - y); check('sahte şut bir yana ötekinden daha çok yaramaz', by(sham) < by(plain) + 0.05, `${sham.map(pc).join('/')}, düz ${plain.map(pc).join('/')}`);
}

console.log('\ntemas');
{ const a = Object.values(all).flat(), t = a.filter((q) => q.through).length / a.length, top = (f: (q: Out) => number) => Math.max(...a.map(f)); check('top içinden geçip ayakta kalmaz', t < 0.006, `binde ${(1000 * t).toFixed(1)}, ${a.length} koşu`);
  check('ışınlanma yok, koşusu insan işi', top((q) => q.step) < 9.6 / 60 && top((q) => q.feet) < 8.7, `kendi ayağıyla adımda ${top((q) => q.step).toFixed(3)} m, ${n2(top((q) => q.feet))} m/s`); check('direk onu yalnız kenara iter, fırlatmaz', top((q) => q.aside) < 3 / 60 + 1e-9, `kendi adımı dışında ${top((q) => q.aside).toFixed(3)} m, ${a.filter((q) => q.aside > 1e-6).length} koşuda`); check('iç içe giren iki adam ayrılır, fırlamaz', top((q) => q.shove) < 5 / 60 + 1e-9, `itilince adımda ${top((q) => q.shove).toFixed(3)} m`); check('top sıçramaz', top((q) => q.ball) < 45 / 60, `adımda ${n2(top((q) => q.ball))} m`);
  const again = () => JSON.stringify(([1, -1] as const).map((end) => play(0.95, { way: 'sahte', at: 7, L: 2, then: 'geç', path: true }, 1, 9, 1, end))); check('aynı tohum aynı sonuç', again() === again()); }
console.log(`\n${bad ? `${bad} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
