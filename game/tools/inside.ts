// node tools/inside.ts - gol olduktan sonra top ağın içinde kalıyor mu. ÖNCE = aynı sim.ts, yalnız ağ kuralı eski haliyle; ikisi de aynı topları ve aynı maçları oynar. Aynı tohumla hep aynı sonuç
// 1. atılan toplar: çizgiyi her yerden, her açı ve hızla geçen goller, penaltılar, direkten dönenler, dışarı gidenler
// 2. ağın içinden her yöne: yan, üst, arka ve üst köşe, oyundakinden de hızlı
// 3. ağın dışından gelen top içeri giremez; ağızdan çıkıp kalenin yanından geçen top delik sayılmaz
// 4. eşlenik maçlar ve penaltı serileri: skor, düdük, duran top, istatistik ve zar aynı, yalnız goldeki top değişir
// 5. çerçevenin içinden geçen şut dışarı konmaz; kararın kendisi, önce ve sonra: goalline.ts
// Ağın yeri burada bilerek yeniden ölçülür, oyundan alınmaz; bir sınır aşılırsa çıkış kodu 1
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { clamp, hypot, lerp, Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Ev } from '../src/game/types.ts';
import { BACK, above, aside, beyond, held, pushed, within } from './boxnet.ts';

const T0 = Date.now(), DT = 1 / 60, W: any = globalThis, IDLE = newInput(); let dice = new Rng(1), bad = 0; Math.random = () => dice.next(); W.window = W;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };
const cm = (x: number) => `${(x * 100).toFixed(1)} cm`, ms = (t: number) => `${(t * 1000).toFixed(0)} ms`, pc = (a: number, b: number) => `%${b ? ((100 * a) / b).toFixed(1) : 0}`;

// ------------------------------------------------------------------ the game as it was
/** the place of the rule in sim.ts, new and old: once a goal was given only the place where the ball is now said whether it is in the net, and outside there was none. Nothing else is different, both decide alike what a goal is (goalline.ts), and whoever rewrites it hears of it here */
const RULE = [
  ["const within = Math.abs(x0) > F.HX ? was : entered(from, b); if (net(from, b, within)) this.emit({ e: 'net' });", "const within = this.inGoal ? Math.abs(b.z) < F.GW + 0.02 && b.y < F.GH : Math.abs(x0) > F.HX ? was : entered(from, b); if ((within || !this.inGoal) && net(from, b, within)) this.emit({ e: 'net' });"],
];
registerHooks({ load: (url, c, next) => { const r = next(url, c); if (!url.endsWith('/sim.ts?before')) return r; let source = String(r.source); for (const [now, was] of RULE) { if (source.split(now).length !== 2) throw Error('sim.ts: ağ kuralı bulunamadı: ' + now); source = source.replace(now, was); } return { ...r, source }; } });
const Before = ((await import('../src/game/sim.ts' + '?before')) as { Sim: typeof Sim }).Sim, GAMES = [Before, Sim];

// ------------------------------------------------------------------ the net, and a ball watched in every step of its flight
interface Free { netStroke?: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }
const copy = (b: Free): Free => ({ netStroke: b.netStroke, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz }), pace = (b: Free) => hypot(b.vx, b.vy, b.vz), past = (b: Free) => Math.abs(b.x) - F.HX;
/** side and roof: how far the ball is in them, metres, and its pace straight into them, m/s */
const FACES: { gap: (b: Free) => number; into: (b: Free) => number }[] = [{ gap: aside, into: (b) => b.vz * Math.sign(b.z) }, { gap: above, into: (b) => b.vy }];
/** A ball that runs into side or roof with INTO m/s or more is off them again within STUCK seconds. One that only brushes along them goes into the slack cloth a finger deep, and that needs half a swing to bring it back, SWING, however softly it has come: 12 cm and 1.8 m/s, see WEB in mouth.ts.
 *  How fast it runs along the net meanwhile says nothing about that: one that goes up and down there with 8 m/s is not stuck */
const INTO = 2, STUCK = 0.18, SWING = (Math.PI * 0.12) / 1.8;

/** which side of the netting it is on: 1 = in the goal, -1 = behind the line but outside, 0 = in front of the line */
const lies = (b: Free) => (past(b) <= 0 ? 0 : within(b) ? 1 : -1);
/** has it gone over the line, this way or that, between the posts and under the bar? */
const mouth = (was: Free, now: Free) => { const k = past(was) / (past(was) - past(now)); return Math.abs(lerp(was.z, now.z, k)) < 4 && lerp(was.y, now.y, k) < 2.62; };
/** Where the ball has gone through the netting in this step, '' = nowhere. Behind the line nobody changes sides, and over the line the mouth is the only way into the goal and out of it. So one that comes back out there and rolls past the post is outside, metres from the net, and has still gone through nothing */
function through(was: Free, now: Free): string {
  const a = lies(was), c = lies(now); if (a === c || (!(a && c) && ((a || c) === 1) === mouth(was, now))) return '';
  return a < 0 || c > 0 ? 'içeri' : now.y > 2.62 ? (Math.abs(now.z) > 4 ? 'üst köşe' : 'üst') : Math.abs(now.z) > 4 ? 'yan' : 'arka';
}

/** Is there anything to be heard in this step? In the goal the ball has flown free until now, and on its way it runs into the back where that hangs, with more than 3 m/s; a little less is asked for here, air, weight and spin have had a hand in it. Where it is at the end of the step does not tell: roof and slope may have sent it down and off again by then.
 *  Outside it has been turned by side or back, and is still out there */
function sounds(was: Free, now: Free, h: number): boolean {
  const u = was.vx * Math.sign(now.x); if (!within(was) && !within(now)) return (Math.abs(Math.abs(now.z) - 4.185) < 1e-6 && -was.vz * Math.sign(now.z) > 0.8) || (Math.abs(past(now) - 2.3 - F.BALL) < 1e-6 && -u > 0.8);
  if (!within(was) || !within(now) || pushed(was) > 1e-9 || u < 2.8) return false; if (pushed(now) > -0.01) return true;
  for (let i = 1; i <= 24; i++) { const t = (h * i) / 24; if (past(was) + u * t - BACK > -0.005) return true; } return false;
}
/** and is there a touch in it that must be heard? Only one that leaves no doubt: straight from the open into the back, hard enough, with no side, roof or turf in between */
const loud = (was: Free, now: Free, heard: Ev[]) => within(was) && within(now) && pushed(was) <= 1e-9 && pushed(now) > 0.001 && was.vx * Math.sign(was.x) >= 3.5 && FACES.every((f) => f.gap(was) < -1e-6 && f.gap(now) < -1e-6) && !heard.some((e) => e.e === 'bounce');
const tell = (b: Free) => `u ${past(b).toFixed(2)} y ${b.y.toFixed(2)} z ${b.z.toFixed(2)}, hız ${(b.vx * Math.sign(b.x)).toFixed(1)} ${b.vy.toFixed(1)} ${b.vz.toFixed(1)}`;

type See = (was: Free, now: Free, h: number, heard: Ev[]) => void;
/** every real step of the ball; what somebody only foresees is left alone */
function watch(S: Sim, see: See) { const fly = S.fly; S.fly = (b, h, real) => { if (!real) return fly.call(S, b, h, false); const was = copy(b), n = S.events.length; fly.call(S, b, h, true); see(was, copy(b), h, S.events.slice(n)); }; }

/** what the ball does behind the line once the goal is given */
interface Stay {
  way: Free[]; /** step in which it went through the netting, -1 = never, and where */ torn: number; where: string; /** furthest outside, metres, of a ball that has come in through the mouth and not gone out there again */ far: number; /** furthest a step has put it from where its own pace could have taken it */ jump: number;
  /** more pace after a step than before it, in the netting more than it has come with, weight aside */ gain: number; /** longest time in side or roof while still on the move, seconds: run into it, see INTO, or only brushing it, and the way made along it in that time, metres */ stuck: number; lean: number; slid: number;
  /** the net was heard; how often with nothing to be heard, how often it was silent when it had to be heard, how often the ball was off it again by the end of the step; and the first one that was wrong */ net: number; ghost: number; mute: number; skim: number; odd: string;
}
const stay = (): Stay => ({ way: [], torn: -1, where: '', far: 0, jump: 0, gain: 0, stuck: 0, lean: 0, slid: 0, net: 0, ghost: 0, mute: 0, skim: 0, odd: '' });
/** what holds for many balls together */
const add = (s: Stay, x: Stay) => { for (const k of ['far', 'jump', 'gain'] as const) s[k] = Math.max(s[k], x[k]); for (const k of ['net', 'ghost', 'mute', 'skim'] as const) s[k] += x[k]; s.odd ||= x.odd; };
function follow(S: Sim, s: Stay): See {
  let came = 0, top = 0, home: boolean | null = null; const on = FACES.map(() => ({ time: 0, into: 0, way: 0 }));
  return (was, now, h, heard) => {
    if (!held(was)) { came = pace(was); top = was.y; } if (!S.inGoal) return; const v = pace(was), hole = through(was, now); s.way.push(now); if (hole && s.torn < 0) { s.torn = s.way.length - 1; s.where = hole; }
    home ??= within(was); if (past(now) <= 0) home = false; else if (past(was) <= 0) home = mouth(was, now); if (home) s.far = Math.max(s.far, beyond(now));
    s.jump = Math.max(s.jump, hypot(now.x - was.x, now.y - was.y, now.z - was.z) - Math.max(v, pace(now)) * h - 0.001); s.gain = Math.max(s.gain, pace(now) - 11.5 * h - (held(was) || held(now) ? Math.sqrt(Math.max(0, came * came + 23 * (top - now.y))) : v));
    FACES.forEach((f, i) => {
      const o = on[i]; if (!within(now) || past(now) <= 0.2 || f.gap(now) < -1e-6 || pace(now) <= 2) { o.time = 0; return; } if (!o.time) { o.into = f.into(was); o.way = 0; }
      o.time += h; o.way += hypot(now.x - was.x, now.y - was.y, now.z - was.z); if (o.into >= INTO) s.stuck = Math.max(s.stuck, o.time); else if (o.time > s.lean) { s.lean = o.time; s.slid = o.way; }
    });
    const nets = heard.filter((e) => e.e === 'net').length; s.net += nets; if (nets && !sounds(was, now, h)) { s.ghost++; s.odd ||= `boşa: ${tell(was)}`; } else if (nets && within(now) && pushed(now) <= -0.01) s.skim++; if (!nets && loud(was, now, heard)) { s.mute++; s.odd ||= `sessiz: ${tell(was)}`; }
  };
}
const same = (a: Free[], b: Free[], n = Math.max(a.length, b.length)) => { for (let i = 0; i < n; i++) { const p = a[i], q = b[i]; if (!p || !q || p.x !== q.x || p.y !== q.y || p.z !== q.z || p.vx !== q.vx || p.vy !== q.vy || p.vz !== q.vz) return false; } return true; };
/** a pitch with nobody near the ball */
function empty(Game: typeof Sim, seed: number) { const S = new Game({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), by = S.mates(0)[9]; for (const p of S.ps) { p.off = p !== by && p.idx > 0; p.x = 0; p.z = p.team ? 20 : -20; } S.setPhase('play'); S.set = null; S.tick = 4; S.now = S.sinceKick = 1; S.events.length = 0; S.ball.last = by; S.ball.lastTeam = 0; return { S, by }; }

// ------------------------------------------------------------------ 1. thrown from in front of the line
interface Throw { end: number; y: number; z: number; v: number; /** to the side and up, radians */ side: number; up: number; early: number; curl: number; wob: number; pen: boolean }
interface Flight extends Stay { goal: boolean; verdict: string; whole: Free[]; calls: string }
function hurl(Game: typeof Sim, t: Throw, seed: number): Flight {
  const { S, by } = empty(Game, seed), b = S.ball, c = Math.cos(t.up) * t.v, s = stay(), whole: Free[] = [], calls: string[] = []; const vx = Math.cos(t.side) * c * t.end, vz = Math.sin(t.side) * c, vy = Math.sin(t.up) * t.v, T = t.early;
  if (S.dir[0] !== t.end) S.dir = [t.end, -t.end]; Object.assign(b, { x: t.end * F.HX - vx * T, y: Math.max(F.BALL, t.y - vy * T), z: t.z - vz * T, vx, vy, vz, curl: t.curl * t.end, wob: t.wob * t.end }); b.shot = { by, t: 0, on: true, fine: false, dist: 11, pen: t.pen }; S.shotFrom = 11;
  const see = follow(S, s); watch(S, (was, now, h, heard) => { whole.push(now); see(was, now, h, heard); }); for (let i = 0; i < 150; i++) { S.step(DT, IDLE); for (const e of S.events) if (e.e !== 'net' && e.e !== 'bounce' && e.e !== 'board' && e.e !== 'post') calls.push(`${i} ${e.e} ${'kind' in e ? e.kind : ''}${'team' in e ? e.team : ''}`); S.events.length = 0; if (S.phase !== 'play' && S.phase !== 'goal') break; }
  return { ...s, whole, goal: S.phase === 'goal', verdict: S.phase === 'goal' ? 'gol' : S.set?.kind === 'corner' ? 'korner' : S.set ? 'aut' : 'oyunda', calls: calls.join('|') + JSON.stringify([S.score, S.stats, S.rng.s]) };
}
console.log('1. Atılan toplar');
{
  const R = new Rng(41), N = 9000, sum: Record<string, number[]> = {}, wheres: Record<string, number> = {}; let goals = 0, calls = 0, calm = 0, changed = 0, kept = 0, mirror = 0; const A = stay(), B = stay(), saved: Stay[] = []; let rest = 0;
  const KINDS: [string, () => Partial<Throw>][] = [
    ['düz', () => ({ side: R.range(-0.4, 0.4), up: R.range(-0.1, 0.1) })], ['yandan', () => ({ side: R.range(0.75, 1.3) * (R.chance(0.5) ? 1 : -1) })], ['yükselen', () => ({ y: R.range(0.3, 2.1), up: R.range(0.3, 1) })],
    ['üst köşeye', () => { const s = R.chance(0.5) ? 1 : -1; return { y: R.range(1.6, 2.12), z: s * R.range(2.4, 3.5), side: s * R.range(0.5, 1.1), up: R.range(0.1, 0.7) }; }], ['direğe', () => { const s = R.chance(0.5) ? 1 : -1; return { z: s * R.range(3.7, 4.2), side: s * R.range(-0.9, 1) }; }],
    ['penaltı', () => ({ pen: true, y: R.range(0.13, 2.6), z: R.range(-3.99, 3.99), side: R.range(-0.4, 0.4), up: R.range(-0.05, 0.25) })], ['dışarı', () => (R.chance(0.5) ? { z: (R.chance(0.5) ? 1 : -1) * R.range(4.1, 6) } : { y: R.range(2.65, 4) })],
  ];
  for (let n = 0; n < N; n++) {
    const [kind, f] = KINDS[n % KINDS.length], t: Throw = { end: n & 1 ? 1 : -1, y: R.range(0.13, 2.1), z: R.range(-3.5, 3.5), v: R.range(5, 45), side: R.range(-1, 1), up: R.range(-0.15, 0.3), early: R.range(0.012, 0.05), curl: R.chance(0.3) ? R.range(-9, 9) : 0, wob: R.chance(0.2) ? R.range(-0.5, 0.5) : 0, pen: false, ...f() }, [a, b] = GAMES.map((g) => hurl(g, t, 100 + n)), k = (sum[kind] ??= [0, 0, 0, 0]);
    k[0]++; if (b.goal) { goals++; k[1]++; } if (a.torn >= 0) { k[2]++; wheres[a.where] = (wheres[a.where] ?? 0) + 1; } if (b.torn >= 0) k[3]++; if (a.calls !== b.calls || a.verdict !== b.verdict) calls++;
    if (a.torn < 0) { calm++; if (!same(a.whole, b.whole)) changed++; } else { saved.push(b); if (same(a.way, b.way, a.torn)) kept++; }
    add(A, a); add(B, b);
    if (b.goal) { const e = b.way.at(-1)!; if (within(e) ? pace(e) < 1.6 : past(e) <= 0) rest++; }      // it used to lie still in there, now the hard ones have come back out: either of them is the end of it
    if (n % 5 === 0) { const m = hurl(Sim, { ...t, end: -t.end }, 100 + n); if (m.verdict !== b.verdict || m.way.some((p, i) => p.x !== -b.way[i].x || p.y !== b.way[i].y || p.z !== b.way[i].z)) mirror++; }
  }
  const torn = [2, 3].map((i) => Object.values(sum).reduce((x, k) => x + k[i], 0));
  console.log(`  ${N} top, ${goals} gol. Ağdan çıkan, önce → şimdi: ${Object.entries(sum).map(([k, v]) => `${k} ${v[2]} → ${v[3]} / ${v[1]}`).join(', ')}\n  önce çıktığı yer: ${Object.entries(wheres).map(([k, v]) => `${k} ${v}`).join(', ')}; en uzağa ${A.far.toFixed(1)} m`);
  ok('eski kural bu ölçüde yakalanır', torn[0] > goals * 0.02, `${torn[0]} / ${goals} gol`); ok('gol olan top yan, üst ve arka ağdan çıkmaz', torn[1] === 0 && B.far <= 1e-9, `${torn[1]} / ${goals}`);
  ok('gol, korner, aut, düdük, istatistik ve zar değişmez', calls === 0, `${calls} fark / ${N}`); ok('ağdan çıkmayan topların yolu bit bit aynı', changed === 0, `${changed} fark / ${calm}`); ok('çıkanların yolu ağa kadar bit bit aynı', kept === torn[0], `${kept} / ${torn[0]}`);
  ok('hiçbir adımda ışınlanma ve hızlanma yok', B.jump <= A.jump + 0.01 && B.jump < 0.16 && B.gain < 0.01, `en çok ${cm(B.jump)} (önce ${cm(A.jump)}), geldiğinden hızlı ${B.gain.toFixed(3)} m/s`); { const long = Math.max(...saved.map((s) => s.stuck)), lean = Math.max(...saved.map((s) => s.lean)); ok('eskiden çıkan top yan ağa ve tavana yapışmaz', long < STUCK && lean < SWING + DT, `çarpan en çok ${ms(long)}, sürtünen ${ms(lean)}`); }
  ok('arka ağa her sert değişe bir ses, boşuna hiç', B.ghost === 0 && B.mute === 0, `${B.net} ses (önce ${A.net}), boşa ${B.ghost}, sessiz ${B.mute} ${B.odd}`); ok('gol olan top ağda söner ya da ağızdan döner', rest > goals * 0.95, `2,5 sn'de ${pc(rest, goals)}`);
  { // How far it gets in front of the line is no matter of metres any more, a hard one is meant to come back out. What still holds for every one of them, off the post or not: it goes no further than the pace it has crossed the line with takes it, and that is none a net can not have given it
    const e = saved.map((s) => s.way.at(-1)!), still = e.filter(within).length, home = saved.map((s) => ({ s, i: s.way.findIndex((q) => past(q) <= 0) })).filter((x) => x.i >= 0), over = home.map(({ s, i }) => hypot(s.way[i].vx, s.way[i].vz));
    ok('eskiden çıkan top ya ağda durur ya ağızdan sahaya döner', e.every((p) => within(p) || past(p) <= 0), `${still} ağda, ${e.length - still} kalenin önünde, çizgiden en çok ${Math.max(0, ...e.map((p) => -past(p))).toFixed(1)} m`);
    ok('dönen top yalnız çizgideki hızıyla gider', Math.max(0, ...over) < 16 && home.every(({ s, i }, k) => { const a = s.way[i], b = s.way.at(-1)!; return hypot(b.x - a.x, b.z - a.z) <= (over[k] * (s.way.length - 1 - i)) / 120 + 1e-6; }), `${home.length} / ${saved.length} top, çizgide en çok ${Math.max(0, ...over).toFixed(1)} m/s`);
  } ok('iki kalede aynı', mirror === 0, `${mirror} fark / ${Math.ceil(N / 5)}`);
}

// ------------------------------------------------------------------ 2. from anywhere in the net to everywhere
/** a ball behind the line while the goal is being celebrated */
function loose(Game: typeof Sim, p: Free, frames = 90): Stay { const { S } = empty(Game, 7), s = stay(); S.inGoal = true; S.setPhase('goal'); S.events.length = 0; Object.assign(S.ball, p); watch(S, follow(S, s)); for (let i = 0; i < frames; i++) { S.step(DT, IDLE); S.events.length = 0; } return s; }
console.log('\n2. Ağın içinden her yöne');
{
  const R = new Rng(97), dirs: [string, () => number[]][] = [['yana', () => [R.range(-0.3, 1), R.range(-0.3, 0.3), 1.2]], ['üste', () => [R.range(-0.3, 1), 1.2, R.range(-0.4, 0.4)]], ['arkaya', () => [1, R.range(-0.2, 0.2), R.range(-0.3, 0.3)]], ['üst köşeye', () => [R.range(0, 1), R.range(0.6, 1.2), R.range(0.6, 1.2)]]], N = 2500, out: string[] = [], all = stay(); let torn = 0, was = 0, changed = 0, first = '', hard = '', soft = '';
  for (const [name, f] of dirs) {
    let a = 0, b = 0; for (let n = 0; n < N; n++) {
      const e = n & 1 ? 1 : -1, s = n & 2 ? 1 : -1, y = R.range(F.BALL, 2.62 - F.BALL - 0.1), [dx, dy, dz] = f(), v = R.range(3, 60) / hypot(dx, dy, dz), [kx, ky, kz] = dx < 0 ? [0.9, 0.5, 0.5] : [1, 1, 1] /* on its way out it has met the back of the net, and that is what the net leaves of its pace at most */, p: Free = { x: e * (F.HX + R.range(0.2, BACK - 0.02)) /* into the pocket it has to fly by itself: a ball put down in a stretched net would be shot out of it with a pace nobody has brought */, y, z: s * R.range(0, 4 - F.BALL), vx: dx * v * kx * e, vy: dy * v * ky, vz: dz * v * kz * s }, [o, w] = GAMES.map((g) => loose(g, p));
      if (o.torn >= 0) { a++; if (w.stuck > all.stuck) { all.stuck = w.stuck; hard = `${name}: ${tell(p)}`; } if (w.lean > all.lean) { all.lean = w.lean; all.slid = w.slid; soft = `${name}: ${tell(p)}`; } } else if (!same(o.way, w.way)) changed++; if (w.torn >= 0) { b++; first ||= `${name}: ${tell(p)}, ${w.where}`; } add(all, w);
    } was += a; torn += b; out.push(`${name} ${a} → ${b}`);
  }
  ok('3-60 m/s, iki kale, iki yan: hiçbiri çıkmaz', torn === 0 && all.far <= 1e-9 && was > 0, `çıkan, önce → şimdi: ${out.join(', ')} / ${N} ${first}`); ok('eskiden de içeride kalanlar aynı', changed === 0, `${changed} fark / ${N * dirs.length - was}`); ok('ağ topa geldiğinden fazla hız vermez', all.gain < 0.01, `hız artışı ${all.gain.toFixed(3)} m/s`);
  ok('arka ağa her sert değişe bir ses, boşuna hiç', all.net > 0 && all.ghost === 0 && all.mute === 0, `${all.net} ses, ${all.skim} tanesi aynı adımda geri dönen sıyırma; boşa ${all.ghost}, sessiz ${all.mute} ${all.odd}`);
  ok('yan ağ ve tavan içine çarpan topu tutmaz', all.stuck > 0 && all.stuck < STUCK, `en çok ${ms(all.stuck)}, ${hard}`); ok('sürtünen top ağın kendi salınımından uzun kalmaz', all.lean < SWING + DT, `en çok ${ms(all.lean)} (yarım salınım ${ms(SWING)}), o sırada ağ boyunca ${all.slid.toFixed(1)} m gider; ${soft}`);
}

// ------------------------------------------------------------------ 3. from outside
console.log('\n3. Gol verilmişken ağın dışındaki top');
{
  const R = new Rng(131), N = 3000, got = [0, 0], most = [0, 0]; for (let n = 0; n < N; n++) { const e = n & 1 ? 1 : -1, s = n & 2 ? 1 : -1, top = n % 3 === 0, p: Free = top ? { x: e * (F.HX + R.range(0.3, 0.9)), y: R.range(2.76, 4), z: R.range(-3.4, 3.4), vx: R.range(-1, 1), vy: R.range(-12, 0), vz: R.range(-1, 1) } : { x: e * (F.HX + R.range(0.4, 1.8)), y: R.range(F.BALL, 1.4), z: s * R.range(4.13, 5), vx: R.range(-1, 1), vy: 0, vz: -s * R.range(1, 25) }; GAMES.forEach((g, i) => { const w = loose(g, p, 40).way, k = w.findIndex((q, j) => past(q) > 0 && beyond(q) < -0.05 && (j ? past(w[j - 1]) > 0 : true)); if (k >= 0) { got[i]++; most[i] = Math.max(most[i], -beyond(w[k])); } }); }
  ok('yandan ve üstten ağın içine geçmez', got[1] === 0, `${got[1]} / ${N} (önce ${got[0]})`);
  // It has come back out of the mouth, somebody has turned it, and now it runs on past the post and against the net from outside: the goal has no hole, and what one hears there is right. A few of them meet the post or roll in again, that is fair as well
  const all = stay(), M = 900; let torn = 0, away = 0; for (let n = 0; n < M; n++) { const e = n & 1 ? 1 : -1, s = n & 2 ? 1 : -1, w = loose(Sim, { x: e * (F.HX - R.range(0.2, 1)), y: F.BALL, z: s * R.range(4.6, 6), vx: e * R.range(6, 14), vy: 0, vz: -s * R.range(2, 9) }, 60); if (w.torn >= 0) torn++; if (w.way.some((q) => past(q) > 0 && beyond(q) > 0.1)) away++; add(all, w); }
  ok('ağızdan çıkıp direğin yanından geçen top delik sayılmaz', !torn && all.far <= 1e-9 && away > M / 2, `${torn} delik, ${away} / ${M} top ağın dışında`); ok('dışarıdan yan ve arka ağa vuran topun sesi gerçek', all.net > 50 && all.ghost === 0, `${all.net} ses, boşa ${all.ghost} ${all.odd}`);
  // and the measure itself, on steps written down by hand: it must see every hole, and only those
  const at = (u: number, y: number, z: number): Free => ({ x: F.HX + u, y, z, vx: 0, vy: 0, vz: 0 }), STEPS: [Free, Free, string][] = [
    [at(1, 1, 3.9), at(1.1, 1, 4.1), 'yan'], [at(0.6, 2.5, 0), at(0.6, 2.7, 0), 'üst'], [at(0.6, 2.5, 3.9), at(0.6, 2.7, 4.1), 'üst köşe'], [at(2, 0.5, 0), at(2.5, 0.5, 0), 'arka'], [at(-0.2, 1, 3.6), at(0.1, 1, 4.1), 'yan'], [at(0.1, 1, 3.8), at(-0.1, 1, 4.6), 'yan'], [at(1, 1, 4.2), at(1, 1, 3.8), 'içeri'], [at(2.6, 0.5, 0), at(2.2, 0.5, 0), 'içeri'], [at(-0.1, 1, 4.3), at(0.3, 1, 3.9), 'içeri'],
    [at(-0.1, 1, 3), at(0.2, 1, 3.1), ''], [at(0.1, 1, 3), at(-0.2, 1, 3.2), ''], [at(-0.1, 1, 4.5), at(0.2, 1, 4.4), ''], [at(0.1, 1, 4.4), at(-0.1, 1, 4.3), ''], [at(1, 1, 4.6), at(1.1, 1, 4.2), ''], [at(1, 1, 3), at(1.2, 1, 3.2), ''],
  ], wrong = STEPS.filter(([a, b, w]) => through(a, b) !== w); ok('ölçü her deliği görür, yalnız delikleri', !wrong.length, `${wrong.length} yanlış / ${STEPS.length} ${wrong.map(([a, b, w]) => `${w || 'yok'}: ${through(a, b) || 'yok'}`).join(', ')}`);
}

// ------------------------------------------------------------------ 4. whole matches, played twice
const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), MATCHES = 72, SERIES = 24;
interface Played { log: string[]; /** length of the log at the first restart after a ball has gone through the net, -1 = never */ mark: number; score: string; goals: number; torn: string[]; far: number; jump: number; ghost: number; mute: number; odd: string; /** went over the line inside the frame and was put outside: where, and what was given */ refused: { y: number; z: number; to: string }[]; penalties: number }
function play(Game: typeof Sim, m: number, series = false): Played {
  dice = new Rng(4100 + m); const human = m % 3 < 2, S = new Game({ half: 80, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 910 + m * 7, human, style: STYLES[1 + (m % 4)] }, [0.84, [0.8, 0.76, 0.78, 0.76][m % 4]]), I = newInput(), game: any = (W.__game = { S, ctl: {} }), P: Played = { log: [], mark: -1, score: '', goals: 0, torn: [], far: 0, jump: 0, ghost: 0, mute: 0, odd: '', refused: [], penalties: 0 }; (0, eval)(BOT);
  if (series) { S.score = [3, 3]; S.period = 2; S.time = S.len; S.phase = 'half'; S.next = 'shootout'; S.nextHalf(); } else S.setPhase('kickoff');
  let s = stay(), see = follow(S, s), given = false; const close = () => { if (s.torn >= 0) { P.torn.push(`maç ${m} gol ${P.goals} (${s.where})`); if (P.mark < 0) P.mark = P.log.length; } P.far = Math.max(P.far, s.far); P.jump = Math.max(P.jump, s.jump); P.ghost += s.ghost; P.mute += s.mute; if (s.odd) P.odd ||= `maç ${m} gol ${P.goals}, ${s.odd}`; s = stay(); see = follow(S, s); };
  watch(S, (was, now, h, heard) => { see(was, now, h, heard); if (S.inGoal || S.phase !== 'play') return; const a = past(was), c = past(now), k = -a / (c - a), y = lerp(was.y, now.y, k), z = lerp(was.z, now.z, k); if (a <= 0 && c > 0) seen = { y, z }; if (seen && c > 0.12 && Math.abs(seen.z) < 3.8 && seen.y < 2.42 && beyond(now) > 0) { P.refused.push({ ...seen, to: '' }); seen = null; } else if (c <= 0) seen = null; });
  let seen: { y: number; z: number } | null = null;
  for (let i = 0; i < 60 * 600 && S.phase !== 'full'; i++) {
    if (human) game.ctl.bot(I); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false;
    for (const e of S.events) { if (e.e === 'goal' || (e.e === 'so' && e.ok)) P.goals++; if (e.e === 'so') P.penalties++; if (e.e === 'set' && P.refused.length && !P.refused.at(-1)!.to) P.refused.at(-1)!.to = e.kind; if (e.e !== 'net' && e.e !== 'post' && e.e !== 'bounce' && e.e !== 'board') P.log.push(`${i} ${e.e} ${'kind' in e ? e.kind : ''}${'p' in e && typeof e.p === 'object' ? e.p.id : ''}${'team' in e ? e.team : ''}`); else if (!S.inGoal) P.log.push(`${i} ${e.e}`); } S.events.length = 0;
    if (i % 60 === 0) P.log.push(JSON.stringify([i, S.rng.s, S.time, S.score, S.inGoal ? 0 : [S.ball.x, S.ball.y, S.ball.z], S.ps.map((p) => [p.x, p.z, p.state])])); if (given && !S.inGoal) close(); given = S.inGoal; if (S.phase === 'goal' && S.phaseT > 3) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
  }
  close(); P.score = `${S.score[0]}-${S.score[1]}`; P.log.push(JSON.stringify([S.score, S.stats, S.minute, S.rng.s, S.so?.kicks, S.so?.won])); return P;
}
console.log(`\n4. Eşlenik maçlar (${MATCHES} maç, ${SERIES} penaltı serisi)`);
const all: Played[] = [];
{
  // where the ball lies during the celebration also decides whom the computer has in mind at the kick-off: from there on a match with a ball that used to get out may go another way
  let differ = 0, whole = 0; const was: Played[] = [], where: string[] = [], later: string[] = []; for (let m = 0; m < MATCHES + SERIES; m++) { const [a, b] = GAMES.map((g) => play(g, m, m >= MATCHES)), n = Math.max(a.log.length, b.log.length); let i = 0; while (i < n && a.log[i] === b.log[i]) i++; if (i === n) whole++; else if (a.mark >= 0 && i >= a.mark) later.push(`maç ${m} (${a.score} → ${b.score})`); else { differ++; where.push(`maç ${m}: ${a.log[i]?.slice(0, 60)} | ${b.log[i]?.slice(0, 60)}`); } was.push(a); all.push(b); }
  const of = (P: Played[]) => P.flatMap((p) => p.torn), goals = all.reduce((s, p) => s + p.goals, 0), old = of(was), now = of(all);
  ok('maçta gol olan top ağdan çıkmaz', now.length === 0 && old.length > 0 && Math.max(...all.map((p) => p.far)) <= 1e-9, `${goals} golde önce ${old.length} (${pc(old.length, goals)}), şimdi ${now.length}; önce: ${old.slice(0, 4).join(', ')}`); ok('maç aynı: skor, düdük, duran top, istatistik, oyuncular, zar', differ === 0, `${differ} fark, ${whole} / ${MATCHES + SERIES} sonuna kadar aynı${later.length ? `; düzelen golün santrasından sonra ayrılan ${later.join(', ')}` : ''} ${where.slice(0, 2).join('; ')}`);
  ok('maçta ışınlanma, boşa ya da eksik ağ sesi yok', Math.max(...all.map((p) => p.jump)) < 0.16 && all.every((p) => !p.ghost && !p.mute), `en çok ${cm(Math.max(...all.map((p) => p.jump)))} (önce ${cm(Math.max(...was.map((p) => p.jump)))}) ${all.map((p) => p.odd).filter(Boolean).slice(0, 3).join('; ')}`);
}

// ------------------------------------------------------------------ 5. between the posts and under the bar
console.log('\n5. Çerçevenin içinden geçen şutlar');
{
  const lost = all.slice(0, MATCHES).flatMap((p) => p.refused), goals = all.slice(0, MATCHES).reduce((s, p) => s + p.goals, 0), n = (f: (r: Played['refused'][0]) => boolean) => lost.filter(f).length; ok('direğe değmeden içeri giren top dışarı konmaz', lost.length === 0, `${lost.length}`); console.log(`  ${MATCHES} maçta ${goals} golün yanında ${lost.length} top direğe değmeden içeri girip dışarı konuyor: kale vuruşu ${n((r) => r.to === 'goalkick')}, korner ${n((r) => r.to === 'corner')}, üst şerit ${n((r) => r.y > 2)}, direk dibi ${n((r) => r.y <= 2)}`);
  for (const y of [0.3, 1.2, 2.0, 2.15, 2.3, 2.4]) console.log(`  ${y.toFixed(2)} m yüksek, gol yüzdesi  ` + [0, 2, 3, 3.4, 3.5, 3.6, 3.7, 3.79].map((z) => { let g = 0; for (let k = 0; k < 20; k++) if (hurl(Sim, { end: 1, y, z, v: 24, side: 0, up: 0, early: 0.02 + k * 0.0007, curl: 0, wob: 0, pen: false }, 5).goal) g++; return `${z} yana: ${g * 5}`; }).join('   '));
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
