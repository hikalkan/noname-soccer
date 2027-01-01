// node tools/decisions.ts [--matches [n]] - what the computer's man on the ball makes of a moment: small examples, a few seconds for all of them
// 1. pictures that stand still, asked of the decisions themselves: for both sides, at both ends and on both wings, without any luck. Only where the others stand is different, and the answer has to follow from that
// 2. one of them in motion, a second or two each with other luck: what he has decided is also what he does
// 3. only with --matches: n whole matches of the computer against itself (24). A sample to look at, not an example: it says how much comes of it and from where, and no number in there is a limit
// Shares, whole levels and the balance are the business of onball.ts, choices.ts, fastbreak.ts, switchplay.ts and attackstyle.ts. The exit code is 1 when one of the limits is broken.
import { behind, faith, fleeting, goesFor, heads, lays, pinch, service, surge, upfield } from '../src/game/choices.ts';
import { Sim } from '../src/game/sim.ts';
import { bestPass } from '../src/game/ai.ts';
import { goesOn, venture, ventured } from '../src/game/attackstyle.ts';
import { look, xg } from '../src/game/chance.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { STYLES } from '../src/game/styles.ts';
import { outlet } from '../src/game/switchplay.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, started = Date.now(), ORTA = 0.76, ZOR = 0.95, KOLAY = 0.45, broken: string[] = [];
const check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(what); console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(78)} ${value}`); }, mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1), pc = (x: number) => `%${Math.round(100 * x)}`;

// ------------------------------------------------------------------ one picture
/** up the pitch from the middle, across it (+ = the wing with the ball), pace up the pitch and across */
type Spot = [number, number, number?, number?];
/** who has the ball, his own, the others and their keeper; `since` = they have had it for so many seconds. Nobody else is on the pitch */
interface Picture { man: Spot; mates: Spot[]; foes: Spot[]; gk?: Spot; since?: number }
/** t = the side with the ball. level = against a person, on this level, otherwise the computer plays itself. seats = who sits at the keys, otherwise one person on the other side. luck = metres everybody may stand elsewhere */
interface Who { t: Side; end: 1 | -1; wing: 1 | -1; level?: number; seats?: Side[]; seed?: number; luck?: number }
function place(P: Picture, { t, end, wing, level, seats, seed = 5, luck = 0 }: Who) {
  const human = level !== undefined, other = (1 - t) as Side, s = new Sim({ half: 6000, difficulty: level ?? ORTA, seed, human, style: STYLES[0], ...(human ? { seats: seats ?? [other] } : {}) }, [0.8, 0.8]), T = s.ps.slice(t * 11, t * 11 + 11), O = s.ps.slice(other * 11, other * 11 + 11);
  s.dir = t ? [-end, end] : [end, -end]; s.set = null; s.setPhase('play'); s.now = 20; for (const p of s.ps) { s.resetTo(p); p.off = true; p.x = -49 * s.dir[p.team]; p.z = 0; }
  const jit = () => (luck ? s.rng.range(-luck, luck) : 0), put = (p: Pl, [u, z, vu = 0, vz = 0]: Spot, face: number) => { Object.assign(p, { x: (u + jit()) * end, z: (z + jit()) * wing, vx: vu * end, vz: vz * wing, off: false, face, think: luck && s.rng.range(0, 0.3) }); Object.assign(s.plan[p.id], { x: p.x, z: p.z, run: false }); };
  const ahead = (end * Math.PI) / 2, p = T[6], men = P.mates.map((_, i) => T[[7, 9, 10, 8, 5][i]]), foes = P.foes.map((_, i) => O[[6, 7, 2, 3, 5, 4, 8][i]]); put(T[0], [-47, 0], ahead); put(O[0], P.gk ?? [48.5, 0], -ahead); put(p, P.man, ahead); P.mates.forEach((q, i) => put(men[i], q, ahead)); P.foes.forEach((q, i) => put(foes[i], q, -ahead));
  if (human && !seats) s.ctrl = foes[0]; s.putBall(p.x + 0.5 * end, p.z); s.ball.lastTeam = t; s.gain(p); s.had = t; s.wonAt = s.now - (P.since ?? 9); s.events.length = 0; if (!luck) { p.ownT = 0.6; p.think = 0; } /* he has had it for a while and looks up in this very step: gain() has just told him to wait for a moment first */ return { s, p, men, foes, end };
}
type Scene = ReturnType<typeof place>;
const EVERY: Who[] = ([0, 1] as const).flatMap((t) => ([1, -1] as const).flatMap((end) => ([1, -1] as const).map((wing): Who => ({ t, end, wing })))), near = ({ s, p }: Scene) => s.space(p.x, p.z, 1 - p.team), dist = ({ s, p }: Scene) => hyp(s.goalX(p.team) - p.x, p.z);
/** what he has in mind, and for which of his own (counted from 1) */
const idea = (o: Scene) => { const I = venture(o.s, o.p, near(o), true); return I ? I.kind + (I.to && o.men.includes(I.to) ? o.men.indexOf(I.to) + 1 : '') : 'yok'; };
const alike = (v: (string | number)[]) => [...new Set(v.map((x) => (typeof x === 'number' ? x.toFixed(6) : x)))];
/** the same answer everywhere, on ORTA and on ZOR */
const always = (what: string, P: Picture, want: string) => { const got = alike([ORTA, ZOR].flatMap((level) => EVERY.map((w) => idea(place(P, { ...w, level }))))); check(what, got.length === 1 && got[0] === want, `${got.join(' / ')}, beklenen ${want}`); };

// ------------------------------------------------------------------ 1. pictures that stand still
console.log('1. Duran örnekler: iki takım, iki yön, iki kanat; ORTA ve ZOR');
const BESIDE: Spot = [9, -12], RUNS: Spot = [6, 2, 5], REST: Spot[] = [[23, 7.6], [25, -6], [27, 14]], PRESSED: Picture = { man: RUNS, mates: [BESIDE, [22, 9]], foes: [[11, 3, -6.5], ...REST] };
{
  always('kimse gelmiyor, önü çim: ilerideki adama telaşla oynamaz, kendisi götürür', { man: RUNS, mates: [BESIDE, [18, 9]], foes: [[44, 3], [38, 12], [38, -8], [40, 18]] }, 'drive');
  always('ama açıkça daha iyi yerde duran adama hemen verir', { man: RUNS, mates: [BESIDE, [30, 4]], foes: [[40, 16], [40, -14], [42, 20], [38, -20]] }, 'feed2');
  always('üstüne geliyorlar, önü kapalı: yarı tutulmuş ilerideki adam değil, yandaki boş adam', PRESSED, 'wall1');
  always('boş adam arkasındaysa ve ilerideki tutulmuşsa kumar oynamaz', { ...PRESSED, mates: [[-6, -9], [22, 9]] }, 'yok');
  const runs = EVERY.map((w) => { const o = place(PRESSED, { ...w, level: ZOR }), I = venture(o.s, o.p, near(o), true), plan = { x: o.p.x, z: o.p.z, run: false }; if (I) ventured(o.s, I); goesOn(o.s, o.p, plan); return plan.run ? (plan.x - o.p.x) * o.end : 0; }); check('duvarı oynayan adamının arkasına koşar', Math.min(...runs) > 4, `${alike(runs).join(' / ')} m`);
}
{
  /** seconds from the idea to the boot, nobody moves meanwhile. `wrong` = the ball lies at his left foot */
  const waits = (P: Picture, w: Who, wrong = false) => {
    const o = place(P, w), { s, p, end } = o; if (wrong) { const f = (end * Math.PI) / 2; s.ball.x = p.x + 0.35 * (Math.sin(f) + Math.cos(f)); s.ball.z = p.z + 0.35 * (Math.cos(f) - Math.sin(f)); }
    let I = venture(s, p, near(o), true); const at = s.now; for (let i = 0; I && !I.now && i < 60; i++) { s.now += DT; I = venture(s, p, near(o), false); } return I?.kind === 'shot' && I.now ? s.now - at : 99;
  };
  const shot = (foe: Spot): Picture => ({ man: [36, 0, 3], mates: [], foes: [foe, [40, 12]] }), all = (P: Picture, wrong = false) => [ORTA, ZOR].flatMap((level) => EVERY.map((w) => waits(P, { ...w, level }, wrong))), calm = all(shot([39, 3])), hot = all(shot([39, 3, -5, -2])), left = all(shot([39, 3]), true), say = (v: number[]) => `${Math.min(...v).toFixed(2)}-${Math.max(...v).toFixed(2)} s`;
  check('kale önünde üstüne gelen varken daha erken vurur', Math.max(...hot) < Math.min(...calm) - 0.05, `${say(calm)} → ${say(hot)}`); check('ama o zaman da vuracağını gösterir', Math.min(...hot) > 0.15, say(hot)); check('top ters ayağındayken ve yanında kimse yokken bir dokunuş daha alır, sonsuza dek beklemez', Math.min(...left) > Math.max(...calm) + 0.1 && Math.max(...left) < 0.6, `${say(calm)} → ${say(left)}`);
}
{
  const at = (P: Picture, more: Partial<Who> = {}) => EVERY.map((w) => { const o = place(P, { ...w, ...more }), L = lays(o.s, o.p, dist(o)); return L ? L.k * (o.men.indexOf(L.to) === 0 ? 1 : -1) : 0; }), same = (v: number[]) => alike(v).length === 1;
  const free: Picture = { man: [30, 0, 3], mates: [[36, -7]], foes: [[34, 0], [41, 6]] }, open = at(free), shut = at({ ...free, foes: [...free.foes, [36.8, -6]] }), sees = at({ ...free, foes: [[34, 8], [41, 6]] }), close = at({ man: [42.5, 0, 2], mates: [[43, -7]], foes: [[44.5, 0], [46, 6]] });
  check('kaleye yolu kapalı, yanındaki kaleyi görüyor: ona bırakır', same(open) && open[0] > 0.5, open[0].toFixed(2)); check('o da tutulmuşsa bırakmaz', shut.every((k) => !k), alike(shut).join(' / ')); check('kaleyi kendisi görüyorsa bırakmaz', sees.every((k) => !k), alike(sees).join(' / ')); check('kalenin dibinde bırakmaz, vurur', close.every((k) => !k), alike(close).join(' / '));
  const levels = [ORTA, ZOR].map((level) => at(free, { level })[0]), none = [...at(free, { level: KOLAY }), ...EVERY.map((w) => { const o = place(free, { ...w, level: ZOR, seats: [w.t] }); return lays(o.s, o.p, dist(o))?.k ?? 0; }), ...EVERY.map((w) => { const o = place(free, { ...w, level: ZOR, seats: [0, 1] }); return lays(o.s, o.p, dist(o))?.k ?? 0; })];
  check('ORTA ZOR’dan seyrek görür, ZOR da her seferinde değil; KOLAY ve kişinin takımı hiç', levels[0] > 0 && levels[0] < levels[1] && levels[1] < 1 && none.every((k) => !k), `${levels.map((k) => k.toFixed(2)).join(' < ')}, ötekiler ${alike(none).join(' / ')}`);
}
{
  const trust = (P: Picture, more: Partial<Who> = {}) => EVERY.map((w) => { const { s, p } = place(P, { ...w, ...more }); return faith(s, p, null, 1); }), say = (v: number[]) => alike(v).map((x) => (+x).toFixed(2)).join(' / '), REACHED: Spot[] = [[45, 3], [44.5, 0], [40, 6]];
  const SHUT: Picture = { man: [44.5, 15], mates: [], foes: [[45.6, 11.8], ...REACHED], gk: [48.6, 2.8] }, OPEN: Picture = { man: [44.5, 15], mates: [], foes: [[44, 12], ...REACHED], gk: [47, -6] }, blind = trust(SHUT), empty = trust(OPEN), front = trust({ man: [40, 10], mates: [], foes: [[37.6, -1], [36, 9], [42.8, -5], [41, 1]], gk: [48, 2] });
  check('çizgide, önü kapalı: körlemesine vurmaya güvenmez', Math.max(...blind) < 0.1, say(blind)); check('aynı yerde kale gerçekten boşsa vurur', Math.min(...empty) > 0.9, say(empty)); check('daha önden, kaleyi görüyor: eskisi gibi vurur', Math.min(...front) > 0.9, say(front));
  const rivals = (P: Picture) => [ORTA, ZOR].flatMap((level) => trust(P, { level })), easy = trust(SHUT, { level: KOLAY }); check('ORTA ve ZOR da o dar açıyı tekrar tekrar denemez, kale boşsa vurur', Math.max(...rivals(SHUT)) < 0.1 && Math.min(...rivals(OPEN)) > 0.9, `${say(rivals(SHUT))} | ${say(rivals(OPEN))}`); check('KOLAY eskisi gibi dener', Math.min(...easy) > 0.59, say(easy));
}
{
  // a chance that does not last: the same place and the same man, and somebody closes him down or nobody does
  const at = (P: Picture, more: Partial<Who> = {}) => EVERY.map((w) => { const o = place(P, { ...w, ...more }); return fleeting(o.s, o.p, dist(o)); }), say = (v: number[]) => alike(v).map((x) => (+x).toFixed(2)).join(' / ');
  const AWAY: Spot[] = [[30, -14], [28, 12]], calm: Picture = { man: [36, 3, 4], mates: [], foes: AWAY }, foe: Picture = { ...calm, foes: [[38.4, 5, -5, -3], ...AWAY] }, out: Picture = { ...calm, gk: [42, 1.5, -5.5, 0.5] };
  check('gerçek fırsat kapanıyor, adam ya da kaleci geliyor: şimdi', Math.min(...at(foe), ...at(out)) > 0.9, `${say(at(foe))} | ${say(at(out))}`); check('kimse gelmiyorsa telaş yok', at(calm).every((k) => !k), say(at(calm)));
  const wide = at({ man: [30, 12, 4], mates: [], foes: [[32.4, 12.2, -5], [36, 8], [38, 9]] }), thin = at({ man: [47.5, 8], mates: [], foes: [[47, 9.6, 0, -2]], gk: [48.6, 3] }); check('baskı var diye umutsuz yerden ve dar açıdan vurmaz', [...wide, ...thin].every((k) => !k), `${say(wide)} | ${say(thin)}`);
  const levels = [ORTA, ZOR].map((level) => at(foe, { level })[0]), none = [foe, out].flatMap((P) => [...at(P, { level: KOLAY }), ...EVERY.flatMap((w) => [[w.t], [0, 1] as Side[]].map((seats) => { const o = place(P, { ...w, level: ZOR, seats }); return fleeting(o.s, o.p, dist(o)); }))]);
  check('ORTA ZOR’dan seyrek görür; KOLAY ve kişinin takımı hiç', levels[0] > 0 && levels[0] < levels[1] && levels[1] < 1 && none.every((k) => !k), `${levels.map((k) => k.toFixed(2)).join(' < ')}, ötekiler ${say(none)}`);
  /** what he has begun after his very first look */
  const first = (P: Picture) => EVERY.map((w) => { const { s, p } = place(P, w); s.step(DT, newInput()); return p.kick?.kind ?? 'yok'; }), shots = [...first({ ...foe, mates: [[34, -9]] }), ...first(out)]; check('o zaman ilk bakışta vurur, bir pas daha aramaz', shots.every((k) => k === 'shot'), alike(shots).join(' / '));
  const two = (gk?: Spot) => EVERY.map((w) => { const o = place({ man: [36, 4, 4], mates: [[35.5, -6, 3]], foes: AWAY, gk }, w); return lays(o.s, o.p, dist(o))?.k ?? 0; }), comes = two([42, 3, -5]), stays = two(); check('kaleci üstüne çıkınca yanındaki boş arkadaşına bırakır, çizgide kalınca bırakmaz', Math.min(...comes) > 0.4 && stays.every((k) => !k), `${say(comes)} | ${say(stays)}`);
}
{
  /** a cross for a man who stands free at the far post. Somebody stands beside its way, right in front of him, and he stays there or steps into it at so many m/s */
  const cross = (v: number, more: Partial<Who>) => EVERY.map((w) => { const { s, p } = place({ man: [42, 14], mates: [[42, -9]], foes: [[43.7, 12.6, -v], [42, 3]] }, { ...w, ...more }); return service(s, p)?.kind ?? 'yok'; }), HANDS: Partial<Who>[] = [{}, { level: ORTA }, { level: ZOR }], still = HANDS.flatMap((h) => cross(0, h)), into = HANDS.flatMap((h) => cross(4.5, h));
  check('dibindeki adam yolda değilken ortalar', still.every((k) => k === 'cross'), alike(still).join(' / ')); check('yola giren adamın bacağına ortalamaz', into.every((k) => k === 'yok'), alike(into).join(' / ')); check('KOLAY bunu görmez', cross(4.5, { level: KOLAY }).every((k) => k === 'cross'), alike(cross(4.5, { level: KOLAY })).join(' / '));
}
{
  /** A runner on the shoulder of their last man, and their keeper stands anywhere between his line and the edge of the area on that man's way: how many balls in behind he sees as on, and how many of those the keeper has first. So long a ball gets there over their heads, along the grass the keeper would have it anyway */
  const PLACES: [number, number, number][] = [30.5, 31.25, 32].flatMap((u) => [2, 5, 8].flatMap((z) => Array.from({ length: 15 }, (_, i): [number, number, number] => [u, z, 42 + i / 2]))), balls = (w: Who) => {
    let n = 0, his = 0; for (const [u, z, out] of PLACES) {
      const { s, p, end } = place({ man: [16, 0], mates: [[u, z, 6]], foes: [[33, -14], [33, 22]], gk: [out, z] }, w), q = behind(s, p, 1, true); if (!q) continue; n++; const r = s.runInto(p, q, 0.7); if (F.HX - r.x * end < F.BOXX && Math.abs(r.z) < F.BOXZ && s.eta(s.gk(1 - p.team), r.x, r.z, 0.9) < Math.max(s.eta(q, r.x, r.z, 0.4), r.t)) his++;
    } return [n, his];
    // the side of a person has the same legs and none of this: that is how many there would be without it. On KOLAY they are slower, that would be another run
  }, plain = EVERY.map((w) => balls({ ...w, level: ZOR, seats: [w.t] })), read = [ORTA, ZOR].flatMap((level) => EVERY.map((w) => balls({ ...w, level })));
  check('ceza sahasında kalecinin önce alacağı topu arkaya atmaz', read.every(([, his]) => !his) && read.every(([n], i) => n < plain[i % EVERY.length][0]), `${alike(plain.map(([n]) => n)).map(Number).join(' / ')} → ${alike(read.map(([n]) => n)).map(Number).join(' / ')}, ${PLACES.length} yerden`); check('ama arkaya oynamayı bırakmaz', read.every(([n], i) => n > 0.4 * plain[i % EVERY.length][0]), `en az ${Math.min(...read.map(([n]) => n))}`);
}
{
  /** The only one he could play to stands free. Somebody comes at him from the front, right on the way of that ball or beside it; or he has to turn for it first, and somebody beside its way stays there or steps into it meanwhile */
  const plays = (P: Picture, more: Partial<Who> = {}) => EVERY.map((w) => { const { s, p, men } = place(P, { ...w, ...more }), dice = s.rng.s, q = bestPass(s, p)?.[0]; return s.rng.s !== dice ? 'zar' : q === men[0] ? 'ona' : 'yok'; }), HANDS: Partial<Who>[] = [{}, { level: ORTA }, { level: ZOR }], all = (P: Picture) => HANDS.flatMap((h) => plays(P, h)), say = (v: string[]) => alike(v).join(' / ');
  const front = (z: number): Picture => ({ man: [6, 2, 3], mates: [[20, 2]], foes: [[7.6, z, -4], [30, -20], [30, 20]] }), turns = (vu: number, vz: number): Picture => ({ man: [6, 2], mates: [[0, -6]], foes: [[6.9, 0.12, vu, vz]] }), into = [all(front(2.3)), all(turns(-4.3, 3.5))], past = [all(front(4.2)), all(turns(0, 0))];
  check('ayağının dibindeki ya da vuruşa kadar yola giren adamın üstüne pas atmaz', into.flat().every((k) => k === 'yok'), into.map(say).join(' | ')); check('aynı adam yolun yanındaysa pas durur', past.flat().every((k) => k === 'ona'), past.map(say).join(' | '));
  const none = [plays(front(2.3), { level: KOLAY }), ([0, 1] as Side[]).flatMap((t) => plays(front(2.3), { t, level: ZOR, seats: [t] }))]; check('KOLAY ve kişinin takımı eskisi gibi oynar', none.flat().every((k) => k === 'ona'), none.map(say).join(' | '));
}
{
  // a break: grass in front of him, and the same rival beside him or eight metres away
  const wish = (z: number, direct: number) => EVERY.map((w) => { const { s, p } = place({ man: [-10, 4, 4], mates: [[4, 10, 5], [2, -12, 5]], foes: [[-10.3, z, 4], [12, 3], [11, -9]], since: 0 }, w); return goesFor(s, p, surge(s, p), pinch(s, p), direct); }), free = wish(12, 1), held = wish(5.6, 1), ronin = wish(5.6, STYLES[2].direct), say = (v: number[]) => alike(v).map((x) => (+x).toFixed(2)).join(' / ');
  check('kontrada adam dibine girince güvenli topa da bakar, önü boşken geri dönmez', Math.max(...held) < 0.5 * Math.min(...free), `${say(free)} → ${say(held)}`); check('kontrayla yaşayan takım yine öne gider', Math.min(...ronin) > 0.7 * Math.max(...free), say(ronin));
}
{
  /** shut in on the wing: how often the man behind him gets it. `v` = his pace up the pitch */
  const out = (v: number) => EVERY.flatMap((w) => [5, 6, 7].map((seed) => { const o = place({ man: [4, 22], mates: [[2, 9, v], [-3.5, -18]], foes: [[7.5, 22], [8.5, 17], [10, 10], [12, 18], [13.4, 14.4], [15, 21]] }, { ...w, seed }); return +(outlet(o.s, o.p, near(o)) === o.men[0]); })), stands = out(0), comes = out(5);
  check('sıkışınca arkadaki boş adama döner, yanına kadar çıkmış olana değil', mean(stands) > 0.3 && !mean(comes), `${pc(mean(stands))} > ${pc(mean(comes))}`);
}
{
  /** somebody runs at a high line, wherever he may be just then, and the ball into his run has to go over a rival: how many of these he sees as on */
  const chances = (foe: Spot, w: Who) => { let n = 0; for (let u = 0; u <= 10; u += 0.5) for (const z of [9, 11, 13]) { const { s, p } = place({ man: [-8, 4, 4], mates: [[u, z, 5]], foes: [foe, [10, 3], [9, -8], [11, 19]], since: 0 }, w); if (upfield(s, p, 1)?.kind === 'through') n++; } return n; }, calm = EVERY.map((w) => chances([-3.5, 5], w)), hot = EVERY.map((w) => chances([-3.5, 5, -5], w));
  check('yeni kazanılmış top, çizgi önde: üstüne gelen varken arkaya koşuyu daha çok görür', hot.every((n, i) => n > calm[i]), `${alike(calm).map(Number).join(' / ')} → ${alike(hot).map(Number).join(' / ')}, 63 yerden`); check('ama her koşuya oynamaz', Math.max(...hot) < 63, `${Math.max(...hot)}/63`);
}
{
  // everything he asks himself in these pictures, and what he must not know: keys, score, clock. Looking takes no dice
  const all = (w: Who, f: (s: Sim) => void = () => {}) => { const v = [PRESSED, { man: [30, 0, 3], mates: [[36, -7]], foes: [[34, 0], [41, 6]] } as Picture].map((P) => { const o = place(P, w); f(o.s); const dice = o.s.rng.s, L = lays(o.s, o.p, dist(o)); return [idea(o), L && [o.men.indexOf(L.to), L.k.toFixed(6)], faith(o.s, o.p, null, 1).toFixed(6), upfield(o.s, o.p, 1)?.kind ?? '', fleeting(o.s, o.p, dist(o)).toFixed(6), o.s.rng.s === dice]; }); return JSON.stringify(v); };
  const w: Who = { t: 1, end: 1, wing: 1, level: ZOR }, plain = all(w); check('tuşu, nişanı, skoru, dakikayı bilmez; bakarken zar atmaz', !plain.includes('false') && [(s: Sim) => { Object.assign(s.me, { charging: 'pass', charge: 0.7, mx: 1, mz: -1, sprint: true }); }, (s: Sim) => { s.score = [0, 4]; s.period = 2; s.time = s.len * 0.9; }].every((f) => all(w, f) === plain), plain);
  const none = EVERY.flatMap((e) => [{ ...e, level: KOLAY }, { ...e, level: ZOR, seats: [e.t] }, { ...e, level: ZOR, seats: [0, 1] as Side[] }].map((x) => { const o = place(PRESSED, x); return `${idea(o)} ${heads(o.s, o.p, 40)} ${surge(o.s, o.p)}`; })); check('KOLAY, kişinin takımı ve karşılıklı iki kişi: bunların hiçbiri yok', alike(none).join() === 'yok 0 0', alike(none).join(' / '));
}

// ------------------------------------------------------------------ 2. in motion
console.log('\n2. Hareketli örnek: bilgisayar kendiyle, iki yön, iki kanat, başka başka şanslarla');
{
  const free: Picture = { man: [30, 0, 3], mates: [[36, -7]], foes: [[34, 0], [41, 6]] }, covered: Picture = { ...free, foes: [...free.foes, [36.8, -6]] }, LUCK = 15;
  /** the first ball he plays: to him, at goal, or something else */
  const deed = (P: Picture, w: Who) => { const { s, p, men } = place(P, w), I = newInput(); for (let t = 0; t < 2 && s.phase === 'play'; t += DT) { s.step(DT, I); for (const e of s.events.splice(0)) if (e.e === 'kick' && e.p === p) return s.ball.shot ? 'şut' : s.ball.target === men[0] ? 'ona' : 'başka'; if (s.ball.owner && s.ball.owner.team !== p.team) break; } return 'hiç'; };
  const often = (P: Picture) => EVERY.filter((w) => w.t === 1).flatMap((w) => Array.from({ length: LUCK }, (_, i) => deed(P, { ...w, seed: 40 + i * 7, luck: 0.4 }))), share = (v: string[], k: string) => mean(v.map((x) => +(x === k))), a = often(free), b = often(covered), say = (v: string[]) => ['ona', 'şut', 'başka', 'hiç'].map((k) => `${k} ${pc(share(v, k))}`).join(', ');
  check('yolu kapalıyken boş arkadaşına bırakır, o tutulmuşken çok daha seyrek', share(a, 'ona') > 0.35 && share(a, 'ona') > share(b, 'ona') + 0.2, `${say(a)}  |  tutulmuş: ${say(b)}`); check('aynı tohum aynı karar', JSON.stringify(often(free)) === JSON.stringify(a), `${a.length} örnek iki kez`);
}
console.log(`\n${broken.length ? `${broken.length} SORUN: ${broken.join(', ')}` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(1)} s`); if (broken.length) process.exitCode = 1;

// ------------------------------------------------------------------ 3. whole matches, only when somebody asks for them
const args = process.argv.slice(2), asked = args.indexOf('--matches');
if (asked >= 0) {
  const N = Number(args[asked + 1] ?? 24); if (!Number.isInteger(N) || N < 1) throw Error(`maç sayısı 1 ya da daha büyük bir tam sayı olmalı: ${args[asked + 1]}`); const T: Record<string, number> = {}, add = (k: string, v = 1) => { T[k] = (T[k] ?? 0) + v; }, worth: number[] = [], far: number[] = [];
  for (let m = 0; m < N; m++) {
    const s = new Sim({ half: 90, difficulty: ORTA, seed: 5200 + m, human: false, style: STYLES }, [0.8, 0.8]), I = newInput(); s.setPhase('kickoff');
    for (let i = 0; i < 60 * 400 && s.phase !== 'full' && !s.so; i++) {
      s.step(DT, I); const b = s.ball; for (const e of s.events.splice(0)) {
        if (e.e === 'goal') add('gol'); if (e.e !== 'kick' || !e.p.idx || s.rules.direct) continue; const d = s.dir[e.p.team], away = F.HX - b.x * d, D = hyp(away, b.z);
        if (b.shot) { add('şut'); worth.push(xg(look(s, e.p))); far.push(D); add(D > 20 ? 'şut: uzaktan' : away / D < 0.5 ? 'şut: dar açıdan' : Math.abs(b.z) < 7 ? 'şut: ortadan' : 'şut: yandan'); } else if (b.target) { add('pas'); if ((b.target.tx - b.x) * d > 4) add('pas: öne'); if (e.kind === 'through') add('pas: derine'); }
      }
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    add('kaleyi bulan', s.stats.on[0] + s.stats.on[1]);
  }
  console.log(`\n3. ${N} tam maç, bilgisayar kendiyle, maç başına (örneklem, sınır yok)`); for (const k of Object.keys(T).sort((a, b) => a.localeCompare(b, 'tr'))) console.log(`  ${k.padEnd(20)} ${(T[k] / N).toFixed(2)}`); console.log(`  şutun değeri ${mean(worth).toFixed(2)}, mesafesi ${mean(far).toFixed(1)} m; ${((Date.now() - started) / 1000).toFixed(0)} s`);
}
