// node tools/keepershare.ts - a defender makes way for his own keeper who flies at a shot: does he then get into that shot himself? (Rescue.makeWay and Rescue.inShot in src/game/rescue.ts)
// The scenes are those of tools/goaltraffic.ts, number by number, but without skeletons: only who gets to the ball. Each of them is played up to three times:
//   free = nobody makes way, old = he does, but does not mind the shot any further (as it was before `inShot`), now = the game as it is. The game knows no switch for it, it is taken out from here
// 1. what the keeper has stays his  2. a real block, a rival and a beaten keeper: nothing is taken from anybody  3. legs, not magnets, and one mind for the whole save
// 4. looking ahead: is it right, does it know a block when there is one, and does it leave the match alone, with a person in it as well?
// Limits are written here on purpose. The exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl } from '../src/game/types.ts';

type Mode = 'free' | 'old' | 'now';
const DT = 1 / 60, IDLE = newInput(), hyp = Math.hypot, N = 1500; let bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); };
const flies = (g: Pl) => g.state === 'dive' && !!g.save && ['low', 'mid', 'top'].includes(g.save.kind) && g.t < g.save.land;

interface Told {
  own: boolean; /** what comes of his first dive, as he sets off */ out: string; near: number; /** the first thing that happens to the shot, by whom, when, and the ball then */ first: string; by: 'gloves' | 'man' | ''; step: number; ball: string; caught: boolean; goal: boolean;
  /** man and ball after every step, and how many of these belong to the time until that dive is over */ way: number[]; until: number;
  /** what `inShot` says of him as the keeper sets off beside him; null = nobody has asked */ said: boolean | null;
  /** while the keeper is in the air and nobody has touched the ball: the most his pace changes in one step, m/s, and how much further he gets in one than his pace takes him, m */ push: number; jump: number;
  /** how often he has changed his mind within one save about whose ball it is */ flips: number;
}
/** how often it was asked, how often anything in the match was another one afterwards, and what the looks have cost, all together and the dearest, ms: with the computer alone, and with a person in the match */
const LOOKS = { alone: { asked: 0, changed: 0, ms: 0, most: 0 }, person: { asked: 0, changed: 0, ms: 0, most: 0 } };
const ids = (men: readonly (Pl | null)[]) => men.map((p) => p?.id ?? -1);
/** all that a look ahead works with: the ball, its way as everybody has read it, the men and what they are after, the clocks and the dice */
const state = (s: Sim) => [s.rng.s, s.tick, s.now, s.sinceKick, s.turnedAt, s.readAt, s.events.length, s.ball.x, s.ball.y, s.ball.z, s.ball.vx, s.ball.vy, s.ball.vz, s.ball.curl, s.ball.lift, ...s.pred, ...s.interT, ...[s.inter, s.press, s.cover, s.sweep].flatMap(ids),
  ...s.ps.flatMap((p) => [p.x, p.z, p.vx, p.vz, p.face, p.ph, p.wx, p.wz, p.tx, p.tz, p.t, p.cool, p.think, p.juke, p.leap, p.run, p.shuffle, p.up, p.off, p.state, p.trap && Object.values(p.trap).join('/')])].join();

/** Three men: the keeper, whoever has shot, and one on the run. Every throw of the dice as in tools/goaltraffic.ts. `human` = the same with a person on the first side who touches nothing. null = nobody dives */
function play(n: number, mode: Mode, human = false): Told | null {
  const R = new Rng(70000 + n * 3), t = n & 1, s = new Sim({ half: 600, difficulty: [0.45, 0.76, 0.95][n % 3], seed: 41000 + n, human }, [0.8, 0.8]), res = s.rescue as any, look = human ? LOOKS.person : LOOKS.alone; s.dir = (n & 2) > 0 === (t === 0) ? [1, -1] : [-1, 1];
  const d = s.dir[t], b = s.ball, g = s.gk(t), rival = n % 4 === 3, by = s.mates(1 - t)[9], p = rival ? s.mates(1 - t)[10] : s.mates(t)[1 + (n % 7)]; s.setPhase('play'); s.set = null; s.now = 9; for (const q of s.ps) q.off = q !== g && q !== by && q !== p;
  const from = R.range(9, 24), z0 = R.range(-10, 10), L = hyp(from, z0), out = 1 / L + 0.09, to = R.range(-3.5, 3.5), pace = R.range(18, 31), put = (q: Pl, u: number, z: number, vu = 0, vz = 0) => Object.assign(q, { x: d * (u - F.HX), z, vx: d * vu, vz, face: Math.atan2(vu || vz ? d * vu : d * (q === by ? -1 : 1), vz) });
  put(by, from + 0.5, z0); by.cool = 1; put(g, from * out, z0 * out); const a = R.range(-1.9, 1.9), far = R.range(0.8, 3.2), v = R.range(0, 6.5), off = R.range(-0.7, 0.7); put(p, from * out + Math.cos(a) * far, z0 * out + Math.sin(a) * far, -Math.cos(a + off) * v, -Math.sin(a + off) * v); if (p.x * d < 0.3 - F.HX) return null;
  s.putBall(d * (from - F.HX), z0); (s as any).launch(-d * F.HX, R.range(0.15, 2.35), to, hyp(from, to - z0) / pace); b.last = by; b.lastTeam = by.team; s.sinceKick = 0; s.turnedAt = s.now; g.react = R.range(0.1, 0.19); b.shot = { by, t: 0, on: false, fine: false, dist: from, pen: false }; s.lastShot = { by, t: s.now }; b.y += 0.01; s.events.length = 0;
  const r: Told = { own: !rival, out: '', near: 9, first: '', by: '', step: -1, ball: '', caught: false, goal: false, way: [], until: 0, said: null, push: 0, jump: 0, flips: 0 }, sees = res.inShot, men = s.ps; let dive: Pl['save'] = null, mind: { s: Pl['save']; past: boolean } | null = null;
  if (mode === 'free') res.makeWay = (k: Pl, q: Pl) => { if (r.said === null && r.step < 0 && k === g && q === p && r.own && flies(k) && !k.save!.done && k.save!.shot && k.save!.out !== 'miss' && b.shot) r.said = sees.call(res, k, q); };
  else if (mode === 'old') res.inShot = () => false; else res.inShot = function (...x: unknown[]) { const was = state(s), from = performance.now(), hit = sees.apply(this, x), ms = performance.now() - from; look.asked++; look.ms += ms; look.most = Math.max(look.most, ms); if (s.ball !== b || s.ps !== men || state(s) !== was) look.changed++; return hit; };
  for (let i = 0; i < 110; i++) {
    const { x, z, vx, vz } = p, air = flies(g) && p.state === 'move'; s.step(DT, IDLE); r.way.push(p.x, p.z, p.vx, p.vz, b.x, b.y, b.z); const now = res.aside[p.id]; if (now) { if (mind && mind.s === now.s && mind.past !== now.past) r.flips++; mind = now; }
    if (flies(g)) { if (!dive) { dive = g.save; r.out = dive!.out; } r.near = Math.min(r.near, hyp(p.x - g.x, p.z - g.z)); } if (!r.until && dive && (dive.done || g.save !== dive)) r.until = r.way.length;
    for (const e of s.events) {
      if (r.step < 0 && ['save', 'block', 'touch', 'kick', 'goal', 'miss', 'post'].includes(e.e)) { r.step = i; r.first = e.e; r.by = e.e === 'save' ? 'gloves' : 'p' in e && e.p === p ? 'man' : ''; r.caught = e.e === 'save' && e.caught; r.ball = [i, b.x, b.y, b.z, b.vx, b.vy, b.vz].join(); } if (e.e === 'goal') r.goal = true;
    }
    s.events.length = 0; if (air && flies(g) && p.state === 'move' && r.step < 0) { r.push = Math.max(r.push, hyp(p.vx - vx, p.vz - vz)); r.jump = Math.max(r.jump, hyp(p.x - x, p.z - z) - hyp(p.vx, p.vz) * DT); }
  }
  r.until ||= r.way.length; return dive ? r : null;
}

const all: { n: number; free: Told; old: Told; now: Told }[] = []; for (let n = 0; n < N; n++) { const free = play(n, 'free'); if (free) all.push({ n, free, old: play(n, 'old')!, now: play(n, 'now')! }); }
type Scene = (typeof all)[number]; const count = (a: Scene[], f: (r: Scene) => boolean) => a.filter(f).length, saved = (r: Told) => r.by === 'gloves', blocks = (r: Told) => r.own && r.by === 'man' && r.first === 'block', three = (a: Scene[], f: (r: Told) => boolean) => `${count(a, (r) => f(r.free))} → ${count(a, (r) => f(r.old))} → ${count(a, (r) => f(r.now))}`;
const same = (a: Told, b: Told, steps = Infinity) => { const m = Math.min(steps, Math.max(a.way.length, b.way.length)); for (let i = 0; i < m; i++) if (a.way[i] !== b.way[i]) return false; return true; }, tell = (r: Told) => `${r.step} ${r.first}${r.by === 'man' ? ' koşan' : ''}${r.caught ? ' tuttu' : ''}${r.goal ? ' gol' : ''}`;
const close = all.filter((r) => r.free.near < 1.1 || r.now.near < 1.1); console.log(`${all.length} dalış, yakınından geçilen ${close.length} (kimse kaçmazsa → kaçar ama şuta bakmaz → oyun)`);

console.log('1. Kalecinin alacağı top onda kalır');
{
  const his = all.filter((r) => r.free.own && saved(r.free)), was = his.filter((r) => blocks(r.old)), left = his.filter((r) => blocks(r.now)); for (const r of new Set([...was, ...left])) console.log(`    #${r.n}: ${tell(r.free)} → ${tell(r.old)} → ${tell(r.now)}`);
  ok('sahneler eski hatayı gösterir', was.length >= 5, `kaçarken kendi kalecisinin topunu kesen ${was.length}/${his.length}`); ok('yol verirken kimse o şutun önüne girmez', left.length === 0, `${was.length} → ${left.length}`);
  const r = all.find((q) => q.n === 604); ok('#604: kaleci tutar, gol olmaz', !!r && r.old.goal && blocks(r.old) && saved(r.now) && r.now.caught && !r.now.goal && r.now.ball === r.free.ball, r ? `${tell(r.free)} → ${tell(r.old)} → ${tell(r.now)}` : 'sahne yok');
  const kept = count(close, (q) => saved(q.free) && q.free.ball === q.now.ball), saves = count(close, (q) => saved(q.free)); ok('eski kurtarışlar bit bit aynı kalır', kept >= saves * 0.95 && count(close, (q) => saved(q.now)) >= saves, `${kept}/${saves}, eldiven ${three(close, saved)}`);
  ok('gol artmaz', count(all, (q) => q.now.goal) <= count(all, (q) => q.old.goal), three(all, (q) => q.goal));
  for (const q of close) if (saved(q.free) && !saved(q.now) && !blocks(q.now)) console.log(`    başka türlü değişen #${q.n} ${q.free.own ? 'kendi' : 'rakip'}: ${tell(q.free)} → ${tell(q.old)} → ${tell(q.now)}`);
}
console.log('2. Kimseden bir şey alınmaz');
{
  const real = all.filter((r) => blocks(r.free)), was = count(real, (r) => blocks(r.old)), now = count(real, (r) => blocks(r.now)); for (const r of real) if (blocks(r.old) && !blocks(r.now)) console.log(`    bırakılan blok #${r.n}: ${tell(r.free)} → ${tell(r.old)} → ${tell(r.now)}`); ok('kendi koşusuyla şutun önünde olan yine gövdesini koyar', real.length > 30 && now >= was * 0.97, `${real.length} blok: ${was} → ${now}`);
  const foes = all.filter((r) => !r.free.own); ok('rakip hiçbir şey fark etmez: bit bit aynı', foes.length > 100 && foes.every((r) => same(r.old, r.now)), `${foes.length} sahne`);
  const lost = all.filter((r) => r.free.own && r.old.out === 'miss'); ok('kaleci yetişemeyecekse savunmacı serbest: bit bit aynı', lost.length > 50 && lost.every((r) => same(r.old, r.now, r.old.until)), `${lost.length} sahne`);
  const wide = all.filter((r) => r.free.near > 2.8 /* he looks up at 2.5 m, and in one step the two of them get 0.3 m nearer at most */); ok('uzaktan geçen de', wide.length > 10 && wide.every((r) => same(r.free, r.now)), `${wide.length} sahne`);
}
console.log('3. Bacakların verdiği kadar');
{
  const own = all.filter((r) => r.free.own), most = (f: (r: Scene) => number) => own.reduce((m, r) => Math.max(m, f(r)), 0), push = most((r) => r.now.push); ok('hızı bir adımda bacakların verdiğinden çok değişmez' /* 24 m/s2, a cut at a run */, push <= 24 * DT + 1e-6, `en çok ${push.toFixed(3)} m/s`);
  const jump = most((r) => r.now.jump); ok('kimse sıçramaz, itilmez' /* the goal frame moves a man 5 cm */, jump <= 0.0501, `koşusundan en çok ${(jump * 100).toFixed(1)} cm fazla`); const turned = own.filter((r) => !same(r.old, r.now)); ok('nadiren başka bir yol seçer', turned.length > 0 && turned.length < own.length * 0.15, `${turned.length}/${own.length} sahne: ${turned.slice(0, 40).map((r) => `#${r.n}`).join(' ')}`);
  ok('topun kimin olduğuna bir kez karar verir, kurtarış boyunca dönmez', own.every((r) => !r.now.flips), `${count(own, (r) => r.now.flips > 0)} sahnede döndü`);
}
console.log('4. İleriye bakış');
{
  const asked = all.filter((r) => r.free.said !== null && (r.free.by !== 'man' || r.free.first === 'block')), wrong = asked.filter((r) => r.free.said !== blocks(r.free)), right = asked.length - wrong.length;
  /** the gloves were there and have missed it before he got in its way: it is counted all the same, but no look ahead that ends at the gloves can know it */ const after = (r: Told) => r.by === 'man' && (r.step + 1) * 7 >= r.until;
  for (const r of wrong) console.log(`    yanılan #${r.n}: ${r.free.said ? 'keser' : 'geçer'} dedi, olan ${tell(r.free)}${after(r.free) ? ' (eldiven ıskaladıktan sonra)' : ''}`); ok('söylediği olur', asked.length > 200 && right >= asked.length * 0.95, `${right}/${asked.length}`);
  // most shots go by: whoever always says so is right most of the time and still gives every block away. So the blocks once more by themselves
  const real = asked.filter((r) => blocks(r.free)), known = count(real, (r) => !!r.free.said); ok('gerçek bloğu önceden bilir', real.length > 30 && known >= real.length * 0.9, `${known}/${real.length}`);
  const { alone, person } = LOOKS, told = (k: typeof alone) => `${k.asked} bakış, değişen ${k.changed}, ortalama ${((k.ms / k.asked) * 1000).toFixed(0)} µs, en pahalısı ${k.most.toFixed(2)} ms`; ok('bakmak maçta hiçbir şeyi değiştirmez', alone.asked > 100 && alone.changed === 0, told(alone));
  for (let n = 0; n < 600; n++) play(n, 'now', true); ok('kişi oynarken de', person.asked > 20 && person.changed === 0, told(person)); const twice = close.slice(0, 60); ok('aynı sahne, aynı sonuç', twice.every((r) => same(r.now, play(r.n, 'now')!)), `${twice.length} sahne iki kez`);
}
console.log(bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'); process.exitCode = bad ? 1 : 0;
