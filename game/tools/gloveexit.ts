// node tools/gloveexit.ts [moments per scene, 40] - somebody runs at a keeper who has the ball in his hands: does it really get away from him?
// Out of a match, 88th minute: he held it two metres off his line, wound up with a striker coming at 8.8 m/s, and one step after the release that man had it and walked it in.
//  FİLM    that very moment, at both ends and mirrored, from a stand to a sprint: who gets the first touch, and how near they were
//  SAHNE   the computer's keeper against a person who runs at him, clings to him and goes for the release, or slides into it; only a dangerous man to give it to, a safe one as well, a whole side
//  SONRADAN the way is shut only when his arm has gone back already: he holds on to it, and what becomes of it when he can not
//  ELİNDE  a person's keeper with another person at his chest: what he asks for is what happens, also when it is a risk, and with nothing asked for it is a corner after eight seconds
// 'önce' is the rule he decided by until then, written down here (`old`); everything else is the same match with the same dice. Every limit is checked, the exit code is 1 when one is broken.
import { F } from '../src/game/field.ts';
import type { Throw } from '../src/game/guardthrow.ts';
import { take, throwTarget, wayOut } from '../src/game/keeper.ts';
import { Sim } from '../src/game/sim.ts';
import { best, clearest, climb } from '../src/game/throwing.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, N = Math.max(8, Number(process.argv[2]) || 40), LEVELS = [0.45, 0.76, 0.95];
const broken: string[] = [], check = (what: string, ok: boolean, is: string) => { console.log(`  ${ok ? 'tamam' : 'BOZUK'}  ${what.padEnd(80)} ${is}`); if (!ok) broken.push(what); };
/** dice of the scene, not of the match */
const dice = (seed: number) => (k: number) => { let h = Math.imul(seed * 64 + k, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca77); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae3d); return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32; };
function press(I: Input, key?: BtnName) { for (const k of BTNS) { const q = I[k], on = k === key; q.pressed = on && !q.down; q.released = !on && q.down; q.down = on; q.t = on ? q.t + DT : 0; } }

// ------------------------------------------------------------------ a moment
type Foe = 'koşar' | 'yapışır' | 'kayar';
type Mates = 'tehlikeli' | 'güvenli' | 'düzen';
interface Setup { seed: number; /** the keeper's side, and which way it plays */ team: 0 | 1; d: 1 | -1; /** the wing the danger is on */ w: 1 | -1; off: number; z: number; /** from the keeper to the striker: up the pitch, towards that wing, and how fast he comes; straight at the goal line, or at the keeper */ up: number; by: number; v: number; at?: boolean; mates: Mates; /** where the dangerous man stands */ to?: [number, number]; own: number; think: number; /** a person has the keeper as well */ human?: boolean }
/** The keeper `off` metres from his line with the ball in his hands for `own` seconds, and a striker on his way to him */
function stage(c: Setup) {
  const { d, w } = c, foe = (1 - c.team) as 0 | 1, S = new Sim({ half: 6000, difficulty: LEVELS[c.seed % 3], seed: 500 + c.seed, human: true, seats: c.human ? [foe, c.team] : [foe] }), r = dice(c.seed); S.dir = c.team ? [-d as 1 | -1, d] : [d, -d as 1 | -1]; S.set = null; S.setPhase('play'); S.now = 20; S.wet = c.seed % 2;
  const g = S.gk(c.team), f = S.mates(foe)[9]; for (const p of S.ps) { S.resetPl(p); const [a, b] = S.anchor(p, -30 * d, c.z, p.team === c.team); p.x = a + (p.idx ? r(p.id) - 0.5 : 0) * 3; p.z = b + (p.idx ? r(p.id + 25) - 0.5 : 0) * 3; p.face = (Math.PI / 2) * S.dir[p.team]; }
  Object.assign(g, { x: (c.off - F.HX) * d, z: c.z * w, face: (Math.PI / 2) * d }); f.x = g.x + c.up * d; f.z = g.z + c.by * w; const l = hyp(c.up, c.by) || 1, x = c.at ? (c.up / l) * d : d, z = c.at ? (c.by / l) * w : 0; Object.assign(f, { vx: -x * c.v, vz: -z * c.v, wx: -x, wz: -z, face: Math.atan2(-x, -z) });
  if (c.mates !== 'düzen') { // one man on the side the striker comes from, one on the other side if there is a safe way; everybody else is far away
    const men = S.mates(c.team).filter((p) => p.idx), [a, b] = c.to ?? [3 + 9 * r(60), 8 + 8 * r(61)]; men.forEach((p, i) => { p.x = (8 + i) * d; p.z = (i - 5) * 5; }); S.mates(foe).filter((p) => p.idx && p !== f).forEach((p, i) => { p.x = (11 + i) * d; p.z = (i - 5) * 5; });
    men[0].x = g.x + a * d; men[0].z = g.z + b * w; if (c.mates === 'güvenli') { men[1].x = g.x + (5 + 6 * r(62)) * d; men[1].z = g.z - (9 + 6 * r(63)) * w; }
  }
  S.putBall(g.x + 0.34 * d, g.z); take(S, g); S.setState(g, 'hold', 'gk_hold'); g.t = 1; g.ownT = c.own; g.think = c.think; S.people.all[0].man = f; if (c.human) S.people.all[1].man = g; return { S, g, f };
}
/** the rule until now: within three metres of his line he made up his mind at the very first look, and then a way with nothing in hand would do, or the least bad of those that were shut */
function old(S: Sim, g: Pl, w: { think: number }) {
  const human = S.manned(g.team), d = S.dir[g.team], R = S.rng; g.think = 99; if (human || g.state !== 'hold' || S.phase !== 'play') return; w.think -= DT; if ((S.tick + 1 + g.id) % 2) return; w.think -= (S.space(g.x, g.z, 1 - g.team) < 5 ? 3.5 : 1) / 30; if (w.think >= 0) return;
  const long = R.chance(0.3); let side = R.range(-0.5, 0.5), t: Pl | null = null; if (g.ownT < 3.8 && g.x * d > 3 - F.HX) { if (!long) t = throwTarget(S, g, 0, 0, 18, 0.12); side = clearest(S, g, side); if (!t && (!long || climb(S, g, side) < 0)) { w.think = 0.2; return; } } else [t, side] = wayOut(S, g, 0, 0, 18, side);
  if (!t) { S.startKick(g, 'gkkick', R.range(0.5, 1), d, side, null); return; } S.startKick(g, 'gkthrow', 0.5, 0, 0, t); const { way } = best(S, g, t), k = g.kick!; k.roll = way === 'roll'; k.power = way === 'high' ? 1 : 0.5; g.clip = k.roll ? 'gkroll' : 'gkthrow';
}
/** a person at the arrows, a fifth of a second behind what he sees. At the ball he goes for goal */
function hands(I: Input, S: Sim, g: Pl, f: Pl, how: Foe, wound: number) {
  const b = S.ball, own = b.owner === f, k = g.kick, sees = !!k && !k.done && wound > 0.2; let tx = g.x, tz = g.z, key: BtnName | undefined;
  if (own) { tx = S.goalX(f.team); tz = 0; } else if (!S.inHands(g)) { tx = b.x + b.vx * 0.1; tz = b.z + b.vz * 0.1; } else if (sees && k!.target && how !== 'koşar') { const q = k!.target, l = hyp(q.x - g.x, q.z - g.z), a = k!.roll ? 0.9 : 0.6; tx = g.x + ((q.x - g.x) / l) * a; tz = g.z + ((q.z - g.z) / l) * a; if (how === 'kayar' && hyp(tx - f.x, tz - f.z) < 3) key = 'slide'; }
  else if (how === 'kayar') { const l = hyp(f.x - g.x, f.z - g.z) || 1; tx = g.x + ((f.x - g.x) / l) * 2.6; tz = g.z + ((f.z - g.z) / l) * 2.6; }
  const x = tx - f.x, z = tz - f.z, l = hyp(x, z); I.mx = l > 0.15 ? x / l : 0; I.mz = l > 0.15 ? z / l : 0; I.sprint = l > 1; press(I, key);
}
/** what the person who has the keeper does: an arrow (up the pitch, towards the wing) and a key, held from `at` for `long` seconds. No key = nothing at all */
interface Ask { key?: BtnName; x: number; z: number; at: number; long: number }
interface End { /** seconds he still had it, how it left him */ kept: number; how: 'el' | 'degaj' | 'sekiz' | 'faul' | 'elinde'; /** seconds after the release until a rival was at it, 9 = never */ foe: number; first: -1 | 0 | 1; /** whose it is a second later: 1 = his side */ then: number; goal: boolean; /** what stopped the game within four seconds of the release, and who goes on from there; after the eight seconds as well */ stop: string; /** somebody stepped into the way after his arm had gone back */ shut: boolean; /** how often he has thought better of it */ back: number; /** from the middle of the rival to the ball he got, and how high it was */ touch: number; y: number; /** how far the ball goes in the step in which it leaves him */ jump: number; through: boolean; odd: string }
/** Plays it to the end. `late` = as soon as his arm goes back another rival gets up right in front of him, on the way of the throw; 'throws' = he may not think better of it */
function play(c: Setup, how: Foe, after: boolean, ask?: Ask, late?: 'holds' | 'throws'): End {
  const { S, g, f } = stage(c), I = newInput(), J = newInput(), w = { think: c.think }, b = S.ball, d = c.d, o: End = { kept: 0, how: 'elinde', foe: 9, first: -1, then: 0, goal: false, stop: '', shut: false, back: 0, touch: 9, y: 0, jump: 0, through: false, odd: '' }; let out = -1, wound = 0, was = g.state;
  for (let t = 0; t < 780; t++) {
    if (!after) old(S, g, w); if (how === 'koşar' && !c.at && S.inHands(g) && f.x * S.dir[f.team] < F.HX) { I.mx = S.dir[f.team]; I.mz = 0; I.sprint = true; press(I); } else hands(I, S, g, f, how, wound);
    if (ask) { const on = !!ask.key && t * DT >= ask.at && t * DT < ask.at + ask.long; J.mx = ask.key ? ask.x * d : 0; J.mz = ask.key ? ask.z * c.w : 0; press(J, on ? ask.key : undefined); }
    if (late && !o.shut && g.state === 'kick' && g.kick?.kind === 'gkthrow' && g.kick.target) { const q = g.kick.target, l = hyp(q.x - g.x, q.z - g.z), m = S.mates(1 - g.team)[8]; S.resetPl(m); m.x = g.x + ((q.x - g.x) / l) * 1.1; m.z = g.z + ((q.z - g.z) / l) * 1.1; m.vx = m.vz = 0; o.shut = true; if (late === 'throws') (g.kick as Throw).wary = false; }
    const fx = f.x, fz = f.z, bx = b.x, by = b.y, bz = b.z, held = S.inHands(g); S.step(DT, ask ? [I, J] : I); if (g.state === 'kick' && held) wound += DT; else wound = 0; if (was === 'kick' && g.state === 'hold') { o.back++; if (b.y < 0.9) o.odd = 'top elden düştü'; } was = g.state;
    if (hyp(f.x - fx, f.z - fz) > 0.2) o.odd = `forvet bir karede ${hyp(f.x - fx, f.z - fz).toFixed(2)} m`;
    for (const e of S.events.splice(0)) {
      if (e.e === 'kick' && e.p === g && out < 0) { out = t; o.how = e.kind === 'gkthrow' ? 'el' : 'degaj'; o.kept = t * DT; o.jump = hyp(b.x - bx, b.z - bz); for (const q of S.mates(1 - g.team)) { const x = b.x - bx, z = b.z - bz, u = Math.max(0, Math.min(1, ((q.x - bx) * x + (q.z - bz) * z) / (x * x + z * z || 1))); if (Math.min(by, b.y) < 1.7 && hyp(q.x - bx - x * u, q.z - bz - z * u) < 0.2) o.through = true; } }
      if (e.e === 'goal' && e.team !== g.team) o.goal = true; if (e.e === 'infringe') { o.how = 'sekiz'; o.kept = t * DT; } if (e.e === 'foul' && out < 0) { o.how = 'faul'; o.kept = t * DT; }
      if (e.e === 'set' && !o.stop) { o.stop = `${e.kind}${e.why ? `/${e.why}` : ''} ${e.team === g.team ? 'bizim' : 'rakibin'}`; if (out >= 0 && (t - out) * DT < 1) o.then = e.team === g.team ? 1 : 0; }
    }
    if (o.how === 'sekiz' || o.how === 'faul') break; if (out < 0) { if (held && !S.inHands(g)) o.odd = 'top elinden kayboldu'; continue; }
    const T = (t - out) * DT, p = b.last; if (o.first < 0 && p && p !== g) { o.first = p.team === g.team ? 1 : 0; if (!o.first) { o.foe = T; o.touch = hyp(b.x - p.x, b.z - p.z); o.y = b.y; } } if (Math.abs(T - 1) < DT / 2) o.then = (b.owner?.team ?? b.lastTeam) === g.team ? 1 : 0; if (T > 4 || S.phase !== 'play') break;
  }
  return o;
}
const share = <T>(L: T[], f: (x: T) => boolean) => L.filter(f).length / (L.length || 1), pc = (v: number) => `%${(100 * v).toFixed(1)}`, mean = (L: number[]) => L.reduce((a, b) => a + b, 0) / (L.length || 1);
const gone = (L: End[]) => L.filter((o) => o.how === 'el' || o.how === 'degaj'), robbed = (o: End) => o.foe <= 0.2;

// ------------------------------------------------------------------ the film
console.log('FİLM  88. dakika: kaleci çizgisinin 2.2 m önünde, forvet 3.6 m önünde ve 0.9 m yanında; iki kale, iki kanat, iki takım');
const ENDS = [[1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1], [1, 1, 0], [1, -1, 0], [-1, 1, 0], [-1, -1, 0]] as const, film: { v: number; after: boolean; L: End[] }[] = [];
for (const v of [0, 3, 6, 8.8]) for (const after of [false, true]) { const L = ENDS.map(([d, w, team]) => play({ seed: 4, team, d, w, off: 2.15, z: 2.6, up: 3.6, by: 0.89, v, mates: 'tehlikeli', to: [3, 12], own: 1.1, think: 0.02 }, 'koşar', after)); film.push({ v, after, L }); console.log(`  ${v.toFixed(1)} m/s ${after ? 'sonra' : 'önce '} `, L.map((o) => `${o.how} ${o.kept.toFixed(2)}s ${o.first === 0 ? `${robbed(o) ? 'KAPTI' : 'rakip'} ${o.foe.toFixed(2)}s (${o.touch.toFixed(2)} m, y ${o.y.toFixed(2)})` : o.first === 1 ? 'arkadaş' : '-'}${o.goal ? ' GOL' : ''}`).join(' | ')); }
const fast = (after: boolean) => film.filter((x) => x.v >= 6 && x.after === after).flatMap((x) => x.L), all = film.filter((x) => x.after).flatMap((x) => x.L);
check('film gerçekten yeniden kuruldu: eski kural koşan forvete kaptırır', share(fast(false), robbed) >= 0.5, pc(share(fast(false), robbed)));
check('kapan forvet topa gerçekten değiyordu (gövdeden en çok 0.95 m)', fast(false).filter(robbed).every((o) => o.touch <= 0.95), `en uzak ${Math.max(...fast(false).filter(robbed).map((o) => o.touch)).toFixed(2)} m`);
check('şimdi hiçbir hızda, kalede ve kanatta elden çıkar çıkmaz kaptırmaz', !all.some(robbed), pc(share(all, robbed)));
check('ve o andan gol yemez', !all.some((o) => o.goal), pc(share(all, (o) => o.goal)));

// ------------------------------------------------------------------ scenes
const HOW = ['koşar', 'yapışır', 'kayar'] as const, MATES = ['tehlikeli', 'güvenli', 'düzen'] as const;
function moment(n: number, how: Foe, mates: Mates): Setup { const r = dice(9000 + n), a = (r(4) - 0.35) * 2, gap = 1 + 6 * r(3); return { seed: n, team: n % 2 ? 1 : 0, d: n % 4 < 2 ? 1 : -1, w: n % 8 < 4 ? 1 : -1, off: 1.2 + (n % 3 ? 1.8 : 7) * r(1), z: (r(2) - 0.5) * 8, up: Math.cos(a) * gap, by: Math.sin(a) * gap, v: 8.8 * r(5), at: how !== 'koşar' || n % 4 > 1, mates, own: 0.5 + r(6), think: 0.3 * r(7) }; }
const ran: { c: Setup; how: Foe; was: End; is: End }[] = []; for (const how of HOW) for (const mates of MATES) for (let n = 0; n < N; n++) { const c = moment(n, how, mates); ran.push({ c, how, was: play(c, how, false), is: play(c, how, true) }); }
console.log(`\nSAHNE  ${ran.length} an, her biri iki kez`.padEnd(34), 'elden  degaj  sekiz   faul | 0.2 sn  1 sn içinde rakip  gol  durdu | 1 sn sonra bizde  elde kalan süre  vazgeçti');
const row = (L: End[]) => `${pc(share(L, (o) => o.how === 'el')).padStart(6)} ${pc(share(L, (o) => o.how === 'degaj')).padStart(6)} ${pc(share(L, (o) => o.how === 'sekiz')).padStart(6)} ${pc(share(L, (o) => o.how === 'faul')).padStart(6)} | ${pc(share(gone(L), robbed)).padStart(6)} ${pc(share(gone(L), (o) => o.foe <= 1)).padStart(8)} ${pc(share(L, (o) => o.goal)).padStart(14)} ${pc(share(gone(L), (o) => !!o.stop)).padStart(6)} | ${pc(share(gone(L), (o) => o.then === 1)).padStart(8)} ${mean(L.map((o) => o.kept)).toFixed(2).padStart(14)} s ${mean(L.map((o) => o.back)).toFixed(2).padStart(9)}`;
/** why the game stopped after he had let go of it, and for whom */
const stops = (L: End[]) => { const m = new Map<string, number>(); for (const o of gone(L)) if (o.stop) m.set(o.stop, (m.get(o.stop) ?? 0) + 1); return [...m].map(([k, n]) => `${n} ${k}`).join(', ') || '-'; };
for (const how of HOW) for (const mates of MATES) { const L = ran.filter((x) => x.how === how && x.c.mates === mates); console.log(`  ${how} / ${mates}`.padEnd(26), 'önce ', row(L.map((x) => x.was))); console.log(''.padEnd(26), 'sonra', row(L.map((x) => x.is))); console.log(''.padEnd(28), `duruşlar önce: ${stops(L.map((x) => x.was))}; sonra: ${stops(L.map((x) => x.is))}`); }
const was = ran.map((x) => x.was), is = ran.map((x) => x.is), safe = ran.filter((x) => x.c.mates === 'güvenli').map((x) => x.is); console.log('  hepsi'.padEnd(26), 'önce ', row(was)); console.log(''.padEnd(26), 'sonra', row(is));
for (const x of ran.filter((x) => robbed(x.is) || x.is.goal || x.is.odd || x.is.through)) console.log('    kalan:', x.how, x.c.mates, 'an', x.c.seed, x.is.how, `${x.is.kept.toFixed(2)} s, rakip ${x.is.foe.toFixed(2)} s, ${x.is.touch.toFixed(2)} m, y ${x.is.y.toFixed(2)}`, x.is.goal ? 'GOL' : '', x.is.through ? 'içinden' : '', x.is.odd);
check('elden çıktıktan sonraki 0.2 sn içinde kaptırma en çok %2, öncekinin yarısından az', share(gone(is), robbed) <= Math.min(0.02, share(gone(was), robbed) / 2), `${pc(share(gone(was), robbed))} -> ${pc(share(gone(is), robbed))}`);
check('1 sn içinde rakibe giden top azaldı', share(gone(is), (o) => o.foe <= 1) < share(gone(was), (o) => o.foe <= 1), `${pc(share(gone(was), (o) => o.foe <= 1))} -> ${pc(share(gone(is), (o) => o.foe <= 1))}`);
check('yenen gol azaldı', share(is, (o) => o.goal) < share(was, (o) => o.goal), `${pc(share(was, (o) => o.goal))} -> ${pc(share(is, (o) => o.goal))}`);
check('top hiçbir rakibin içinden geçerek çıkmaz', !is.some((o) => o.through), `${is.filter((o) => o.through).length}`);
check('çıkışta top en çok bir kol boyu ilerler (0.95 m)', Math.max(...is.map((o) => o.jump)) <= 0.95, `${Math.max(...is.map((o) => o.jump)).toFixed(2)} m`);
check('top elden düşmez, kimse ışınlanmaz', !is.some((o) => o.odd), is.find((o) => o.odd)?.odd ?? '0');
check('topu sonsuza kadar tutmaz: 8 sn içinde çıkar, faul olur ya da korner verilir', ran.every((x) => x.is.how !== 'elinde' && x.is.kept + x.c.own <= 8.05), `en uzun ${Math.max(...ran.map((x) => x.is.kept + x.c.own)).toFixed(2)} s`);
check('boşta adam varken hep uzun vurmaz: en az üçte biri elden', share(safe, (o) => o.how === 'el') >= 1 / 3, pc(share(safe, (o) => o.how === 'el')));
check('kolunu kaldırıp indirip durmaz: ortalama en çok 0.5, en çok 3 kez', mean(is.map((o) => o.back)) <= 0.5 && Math.max(...is.map((o) => o.back)) <= 3, `${mean(is.map((o) => o.back)).toFixed(2)}, en çok ${Math.max(...is.map((o) => o.back))}`);

// ------------------------------------------------------------------ shut while his arm is on its way
console.log(`\nSONRADAN  kolu geri gittiği anda atış yolunda bir rakip ayağa kalkar; ${N} an`); const later = (['throws', 'holds'] as const).map((k) => { const L = Array.from({ length: N }, (_, n) => play(moment(n, 'koşar', 'güvenli'), 'koşar', true, undefined, k)).filter((o) => o.shut); console.log(`  ${k === 'holds' ? 'vazgeçebilir' : 'vazgeçemez'}`.padEnd(32), row(L), ` (${L.length} atış)`); return L; });
check('yol kol kalkınca kapanırsa top elinde kalır, vazgeçemeyen kaptırır', share(later[1], robbed) <= 0.02 && share(later[0], robbed) > share(later[1], robbed) && share(later[1], (o) => o.back > 0) >= 0.8, `kaptırma ${pc(share(later[0], robbed))} -> ${pc(share(later[1], robbed))}, vazgeçen ${pc(share(later[1], (o) => o.back > 0))}`);
check('ve orada da titremez: en çok 3 kez', later[1].every((o) => o.back <= 3 && !o.odd), `en çok ${Math.max(...later[1].map((o) => o.back))}`);

// ------------------------------------------------------------------ a person's keeper
const ASKS: [string, Ask][] = [['S, kapalı kanada', { key: 'pass', x: 0.3, z: 1, at: 0.1, long: 0.12 }], ['S, ileri', { key: 'pass', x: 1, z: 0, at: 0.1, long: 0.12 }], ['D, uzun', { key: 'shoot', x: 1, z: 0, at: 0.1, long: 0.4 }], ['hiçbir tuş', { x: 0, z: 0, at: 0, long: 0 }]];
console.log(`\nELİNDE  kaleci insanda, karşısında yapışan bir insan; ${N} an`); const mine = ASKS.map(([name, ask]) => { const L = Array.from({ length: N }, (_, n) => play({ ...moment(n, 'yapışır', 'tehlikeli'), human: true }, 'yapışır', true, ask)); console.log(`  ${name}`.padEnd(32), row(L)); return L; });
const played = mine.slice(0, 3).flat(), idle = mine[3];
check('basılan her tuş uygulanır, kaleci kendi başına vazgeçmez', played.every((o) => (o.how === 'el' || o.how === 'degaj') && !o.back && o.kept <= 1.1), `en geç ${Math.max(...played.map((o) => o.kept)).toFixed(2)} s, vazgeçen ${played.filter((o) => o.back).length}`);
check('degaj tuşu her zaman degajdır', mine[2].every((o) => o.how === 'degaj'), pc(share(mine[2], (o) => o.how === 'degaj')));
check('riskli pas yine mümkün: elden atılan var, kaptırılan da olabilir', share([...mine[0], ...mine[1]], (o) => o.how === 'el') >= 0.3, `elden ${pc(share([...mine[0], ...mine[1]], (o) => o.how === 'el'))}, 1 sn içinde rakipte ${pc(share([...mine[0], ...mine[1]], (o) => o.foe <= 1))}`);
check('sekiz saniye tutarsa korner rakibin', idle.every((o) => o.how === 'sekiz' && o.stop === 'corner/eight rakibin'), `${idle.filter((o) => o.stop === 'corner/eight rakibin').length} / ${idle.length}`);
console.log(broken.length ? `\nBOZUK: ${broken.join('; ')}` : '\nHepsi sınır içinde.'); process.exitCode = broken.length ? 1 : 0;
