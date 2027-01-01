// node tools/breakout.ts [matches, 8] - two people run at the computer's man on the ball: does he see where they have come from, and only when there is something to see?
// 1. pictures that stand still, asked of the decision itself: for both sides, at both ends and on both wings, without any luck. A way out that is on, one with somebody on him already, and everything shut
// 2. the first of them in motion on ORTA, two people at the keys who sprint at him and press: how soon the ball goes, and whether his side still has it
// 3. whole matches of the same two people, half of them for either side: how often the computer gets the ball in their last third. KOLAY and a match of two against each other have to stay what they were, step by step
// 2 and 3 are played twice from the same seed, in the football of today and in the same football with breakout() = null. Every limit is checked; the exit code is 1 when one of them is broken.
// 2 is played a third time with the pass alone: whoever gets it knows nothing of the two who are after him, letsCome() and flees() = null. What comes of the ball in those three seconds is told for all of them, over the same passes
import { registerHooks } from 'node:module';
import { read } from '../src/game/ai.ts';
import { breakout, escapes, flees, follows, getsOut, heads, letsCome, pinch } from '../src/game/choices.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, KOLAY = 0.45, ORTA = 0.76, ZOR = 0.95, hyp = Math.hypot, started = Date.now(), broken: string[] = [], N = Number(process.argv[2] ?? 8); if (!Number.isInteger(N) || N < 1) throw Error(`maç sayısı 1 ya da daha büyük bir tam sayı olmalı: ${process.argv[2]}`);
const check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(what); console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(78)} ${value}`); }, mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1), pc = (x: number) => `%${Math.round(100 * x)}`;

/** Under each of these names everything in src/game is loaded once more, and in choices.ts these functions = null: nobody finds a way out, or whoever gets that ball plays on as always. Whoever rewrites the beginning of one of those lines hears of it here */
const BEFORE = '?breakout=0', ALONE = '?after=0', WITHOUT: Record<string, string[]> = { [BEFORE]: ['breakout'], [ALONE]: ['letsCome', 'flees'] }, tagged = (url?: string) => Object.keys(WITHOUT).find((k) => url?.endsWith(k));
registerHooks({
  resolve: (name, from, next) => { const r = next(name, from), k = tagged(from.parentURL); return k && r.url.includes('/src/game/') ? { ...r, url: r.url + k } : r; },
  load: (url, from, next) => {
    const r = next(url, from), k = tagged(url); if (!k || !url.endsWith(`/choices.ts${k}`)) return r; let source = String(r.source);
    for (const f of WITHOUT[k]) { const line = `export function ${f}(`, parts = source.split(line); if (parts.length !== 2) throw Error(`choices.ts: bir kez bulunmalıydı: ${line}`); source = parts.join(`${line}) { return null; }\nfunction _${f}(`); } return { ...r, source };
  },
});
const load = async (k: string) => ((await import(`../src/game/sim.ts${k}`)) as { Sim: typeof Sim }).Sim, Old = await load(BEFORE), Alone = await load(ALONE);

// ------------------------------------------------------------------ one picture
/** up the pitch from the middle, across it (+ = the wing with the ball), pace up the pitch and across */
type Spot = [number, number, number?, number?];
/** who has the ball, his own, the others: the first two are the ones who come at him. Nobody else is on the pitch but the keepers */
interface Picture { man: Spot; mates: Spot[]; foes: Spot[] }
/** t = the side with the ball. level = against people, on this level, otherwise the computer plays itself. seats = who sits at the keys, otherwise two people on the other side. luck = metres everybody may stand elsewhere */
interface Who { t: Side; end: 1 | -1; wing: 1 | -1; level?: number; seats?: Side[]; seed?: number; luck?: number }
function place(P: Picture, { t, end, wing, level, seats, seed = 5, luck = 0 }: Who, Game: typeof Sim = Sim) {
  const human = level !== undefined, other = (1 - t) as Side, s = new Game({ half: 6000, difficulty: level ?? ORTA, seed, human, style: STYLES[0], ...(human ? { seats: seats ?? [other, other] } : {}) }, [0.8, 0.8]), T = s.ps.slice(t * 11, t * 11 + 11), O = s.ps.slice(other * 11, other * 11 + 11);
  s.dir = t ? [-end, end] : [end, -end]; s.set = null; s.setPhase('play'); s.now = 20; for (const p of s.ps) { s.resetTo(p); p.off = true; p.x = -49 * s.dir[p.team]; p.z = 0; }
  const jit = () => (luck ? s.rng.range(-luck, luck) : 0), put = (p: Pl, [u, z, vu = 0, vz = 0]: Spot, face: number) => { Object.assign(p, { x: (u + jit()) * end, z: (z + jit()) * wing, vx: vu * end, vz: vz * wing, off: false, face, think: luck && s.rng.range(0, 0.3) }); Object.assign(s.plan[p.id], { x: p.x, z: p.z, run: false }); };
  const ahead = (end * Math.PI) / 2, p = T[6], men = P.mates.map((_, i) => T[[7, 9, 10, 8, 5][i]]), foes = P.foes.map((_, i) => O[[6, 7, 2, 3, 5, 4, 8][i]]); put(T[0], [-47, 0], ahead); put(O[0], [48.5, 0], -ahead); put(p, P.man, ahead); P.mates.forEach((q, i) => put(men[i], q, ahead)); P.foes.forEach((q, i) => put(foes[i], q, -ahead));
  if (human) s.people.all.forEach((c, i) => { if (c.team === other) c.man = foes[i]; }); s.putBall(p.x + 0.5 * end, p.z); s.ball.lastTeam = t; s.gain(p); s.had = t; s.wonAt = s.now - 9; s.events.length = 0; if (!luck) { p.ownT = 0.6; p.think = 0; } return { s, p, men, end, wing };
}
type Scene = ReturnType<typeof place>;
const EVERY: Who[] = ([0, 1] as const).flatMap((t) => ([1, -1] as const).flatMap((end) => ([1, -1] as const).map((wing): Who => ({ t, end, wing })))), LEVELS = [undefined, ORTA, ZOR];
/** how it is played and for which of his own, counted from 1 */
const says = ({ s, p, men }: Scene) => { const E = breakout(s, p); return E ? E.kind + (men.indexOf(E.to) + 1) : 'yok'; }, alike = (v: string[]) => [...new Set(v)], every = (P: Picture, more: Partial<Who> = {}) => EVERY.map((w) => says(place(P, { ...w, ...more })));
/** the same answer everywhere: the computer against itself, on ORTA and on ZOR */
const always = (what: string, P: Picture, want: string) => { const got = alike(LEVELS.flatMap((level) => every(P, { level }))); check(what, got.length === 1 && got[0] === want, `${got.join(' / ')}, beklenen ${want}`); };

console.log('1. Duran örnekler: iki takım, iki yön, iki kanat; bilgisayar kendiyle, ORTA ve ZOR');
const man: Spot = [-4, 2, 1], COME: Spot[] = [[0.8, 0.3, -6.5, 1.6], [-0.8, -3.6, -3.5, 6]], FAR: Spot[] = [[22, 3], [24, 22]], HELD: Spot = [13.2, -8.5], FREE: Picture = { man, mates: [[9, 12], [12, -9]], foes: [...COME, HELD, ...FAR] };
always('geçerli: ikisi gelmiş, ilerideki boş adamın ayağına', FREE, 'pass1');
always('geçerli: adamından kaçanın koşusuna', { man, mates: [[4, 9, 6.5]], foes: [...COME, [2.6, 10.6], [26, -6], [27, 20]] }, 'through1');
always('geçerli: yakını tutulmuş, zayıf taraftaki boş adama uzun', { man: [-2, 16, 1], mates: [[4, -15], [6, 22]], foes: [[2.5, 15.2, -6.5, 0.6], [2, 10.5, -4, 5.5], [14, 4], [12, 20], [7.2, 21]] }, 'lob1');
{
  // whoever is further up has nowhere to go with it: somebody is with him as soon as the ball, and nobody is near
  const TWO: Spot[] = [[1.5, 3.2, -6.5, -0.7], [1.5, 0.8, -6.5, 0.7]], END: Spot = [7, 13], REST: Spot[] = [[16.3, 13], [18, -14]], dead: Picture = { man, mates: [END], foes: [...TWO, ...REST] }, third: Picture = { ...dead, mates: [END, [5, 22]] };
  always('alıcının sonraki hamlesi: ilerideki çıkmaza değil, önü açık olana', { ...dead, mates: [END, [2, -9]] }, 'pass2'); always('yalnız çıkmaz varsa ona da oynamaz', dead, 'yok'); const helped = alike(LEVELS.flatMap((level) => every(third, { level }))); check('yakınına bırakacağı bir arkadaş gelince orası çıkış olur', helped.length === 1 && helped[0] !== 'yok', helped.join(' / '));
  const worth = (P: Picture, time: number) => EVERY.map((w) => { const { s, p, men } = place(P, w); return follows(s, p, men[0], men[0].x, men[0].z, time); }), alone = worth(dead, 0.2), laid = worth(third, 0.2), turns = worth(dead, 1); check('vakti yoksa üçüncü adam, vakti varsa önündeki çim sayılır', alone.every((k) => !k) && Math.min(...laid) > 0.3 && Math.min(...turns) > 0.9, [alone, laid, turns].map((v) => alike(v.map((k) => k.toFixed(2))).join(' / ')).join(' | '));
}
{
  const ON: Spot[] = [[-2.7, 3, -1.5, -1.5], [0, 6, -4.5, -4.5]], away: Spot[] = [[16, -16], [20, 8]], open: Picture = { man: [-4, 2], mates: [[3, -9]], foes: [...ON, ...away] };
  always('tehlikeli: biri dibinde, dönmeden oynayacağı boş adama', open, 'pass1'); always('tehlikeli: top ayağından çıkınca rakibin bacağına gidecekse oynamaz', { ...open, mates: [[8, 14]] }, 'yok');
  always('kapalı: herkes tutulmuş', { man, mates: [[9, 12], [9, -9], [3, -14]], foes: [...COME, [10.2, 11.2], [10, -8], [4.2, -13.2]] }, 'yok');
  always('tek kişi geliyorsa bu kural yok', { ...FREE, foes: [COME[0], HELD, ...FAR] }, 'yok'); always('ikisi uzakta durup bekliyorsa yok', { ...FREE, foes: [[1.5, 1], [1, -3], HELD, ...FAR] }, 'yok'); always('sırtından gelen ikisini görmeden bilmez', { ...FREE, foes: [[-9, 1, 6.5, 0.5], [-9.5, 4, 6.5, -1], HELD, ...FAR] }, 'yok');
  const none = EVERY.flatMap((w) => [{ ...w, level: KOLAY }, { ...w, level: ZOR, seats: [w.t, w.t] }, { ...w, level: ZOR, seats: [0, 1] as Side[] }].map((x) => says(place(FREE, x)))); check('KOLAY, kişinin takımı ve karşılıklı iki kişi: hiç yok', alike(none).join() === 'yok', alike(none).join(' / '));
  /** how often he takes it when he has only just got the ball: other luck each time, `hot` = how near they are, head = as far up as on this level */
  const takes = (level: number, hot: number) => mean(Array.from({ length: 200 }, (_, i) => { const o = place(FREE, { ...EVERY[i % 8], level, seed: 60 + i * 7 }); o.p.ownT = 0.12; return +!!escapes(o.s, o.p, heads(o.s, o.p, 50), hot); })), share = [ORTA, ZOR].map((level) => takes(level, 1)), calm = takes(ZOR, 0.2);
  check('ilk dokunuşta ancak dibine gelmişlerse; o zaman da her seferinde değil, ORTA’da daha seyrek', !calm && share[0] > 0.3 && share[0] < 0.6 && share[1] > share[0] && share[1] < 0.85, `rahatken ${pc(calm)}, ORTA ${pc(share[0])}, ZOR ${pc(share[1])}`);
  const dice = (P: Picture) => EVERY.map((w) => { const { s, p } = place(P, { ...w, level: ORTA }), at = () => s.rng.s, a = at(); breakout(s, p); const b = at(); for (let i = 0; i < 5; i++) escapes(s, p, 0.4, pinch(s, p) || 1); const c = at(), twin = place(P, { ...w, level: ORTA }).s.rng; twin.next(); return b !== a ? 'bakarken' : c === a ? 'hiç' : c === twin.s ? 'bir' : 'çok'; }), thrown = [alike(dice(FREE)).join(' / '), alike(dice(dead(FREE))).join(' / ')]; check('zar, top başına bir kez ve yalnız çıkış varken', thrown[0] === 'bir' && thrown[1] === 'hiç', thrown.join(' | '));
  const blind = (f: (s: Sim) => void) => { const o = place(FREE, { ...EVERY[4], level: ZOR }); f(o.s); const E = breakout(o.s, o.p); return `${says(o)} ${E?.worth}`; }, plain = blind(() => {}); check('tuşu, nişanı, skoru, dakikayı bilmez', [(s: Sim) => { Object.assign(s.me, { charging: 'pass', charge: 0.7, mx: 1, mz: -1, sprint: true }); }, (s: Sim) => { s.score = [4, 0]; }, (s: Sim) => { s.score = [0, 4]; s.period = 2; s.time = s.len * 0.9; }].every((f) => blind(f) === plain), plain);
}
/** the same picture without anybody he could play to */
function dead(P: Picture): Picture { return { ...P, mates: [] }; }

console.log('\n1b. Topu alan: aynı duran örnekler, pas yola çıkmış ya da ayağına yeni gelmiş');
{
  /** That ball is on its way to the first of his own, as hard as it is always played. `exit` = it is the way out from between the two of them, otherwise one like any other */
  const onWay = (P: Picture, w: Who, exit = true) => {
    const { s, p, men: [to] } = place(P, w), b = s.ball, g = s.ground(b.x, b.z, to.x, to.z), l = hyp(to.x - b.x, to.z - b.z); if (exit) getsOut(s, p, { kind: 'pass', to, worth: 1 }); else s.startKick(p, 'pass', 0.2, 0, 0, to);
    Object.assign(b, { owner: null, last: p, lastTeam: w.t, target: to, vx: ((to.x - b.x) / l) * g.v, vz: ((to.z - b.z) / l) * g.v }); s.sinceKick = 0.3; read(s); s.readAt = s.now; return { s, to, d: s.dir[w.t] };
  };
  /** He has just got it, with his face to where it has come from. `up` = how much of the way he takes it leads up the pitch, 1 = straight, null = none */
  const has = (P: Picture, w: Who, exit = true) => {
    const { s, p, men: [to] } = place(P, w), d = s.dir[w.t]; if (exit) getsOut(s, p, { kind: 'pass', to, worth: 1 }); s.putBall(to.x - 0.5 * d, to.z); s.gain(to); to.face = (-d * Math.PI) / 2; const way = flees(s, to, false); return { s, to, up: way && way[0] * d };
  };
  const AT: Spot = [9, 12], span = (v: number[]) => `${Math.min(...v).toFixed(2)} .. ${Math.max(...v).toFixed(2)}`;
  const comes = EVERY.map((w) => { const { s, to, d } = onWay(FREE, w), at = letsCome(s, to); return at ? { back: (to.x - at.x) * d, meets: (to.x - to.tx) * d } : null; });
  check('boştaki adam topun gelmesini bekler, ona doğru geri koşmaz', comes.every((c) => !!c && Math.abs(c.back) < 2.5 && c.meets > c.back + 1), comes.some((c) => !c) ? 'beklemeyen var' : `geri ${span(comes.map((c) => c!.back))} m, koşsa ${span(comes.map((c) => c!.meets))} m`);
  const near: Picture = { ...FREE, foes: [...COME, HELD, [11.5, 13.5]] }, goes = EVERY.map((w) => { const { s, to } = onWay(near, w); return letsCome(s, to); }); check('arkasında ondan önce yetişecek biri varsa beklemez, topa gider', goes.every((c) => !c), `${goes.filter((c) => c).length} kez bekledi`);
  const other = EVERY.flatMap((w) => { const a = onWay(FREE, w, false), b = has(FREE, w, false); return [letsCome(a.s, a.to), b.up]; }); check('başka her pasta eskisi gibi oynar', other.every((v) => v === null), `${other.filter((v) => v !== null).length} kez farklı`);
  const ups = (P: Picture) => EVERY.map((w) => has(P, w).up), says = (v: (number | null)[]) => (v.some((k) => k === null) ? `${v.filter((k) => k === null).length} kez yol yok` : span(v as number[]));
  const AFTER: Spot[] = [[3, 7, 6, 5], [1, 10, 8, 1]], ahead = ups({ man, mates: [AT], foes: [...AFTER, HELD] }), aside = ups({ man, mates: [AT], foes: [[14, 10], [14, 14]] }), shut = ups({ man, mates: [AT], foes: [[10.5, 12], [9, 13.5], [9, 10.5], [10.2, 13.2], [10.2, 10.8]] });
  check('ikisi arkasından geliyorsa ileri sürer', ahead.every((k) => k !== null && k > 0.6), says(ahead)); check('önü kapalıysa yana', aside.every((k) => k !== null && Math.abs(k) < 0.3), says(aside)); check('her yanı kapalıysa eskisi gibi oynar', shut.every((k) => k === null), says(shut));
  const close = ups({ man, mates: [[27, 6]], foes: [...AFTER, HELD] }); check('kaleye yaklaşınca bu kural yok', close.every((k) => k === null), says(close));
  /** what he knows of somebody who comes up at his back, `later` seconds after he has turned round with the ball */
  const knows = (exit: boolean, later: number) => EVERY.map((w) => { const { s, to } = has({ man, mates: [AT], foes: [[6.5, 12, 7, 0], [22, -16]] }, w, exit); to.face = (s.dir[w.t] * Math.PI) / 2; s.now += later; to.ownT = later; return pinch(s, to); }), fresh = knows(true, 0.3), stale = knows(true, 1), never = knows(false, 0.3);
  check('gelirken gördüğünü döner dönmez unutmaz, az sonra unutur', Math.min(...fresh) > 0.5 && [...stale, ...never].every((k) => !k), [fresh, stale, never].map(span).join(' | '));
  const dice = EVERY.map((w) => { const a = onWay(FREE, w), r = a.s.rng.s; letsCome(a.s, a.to); const b = has(FREE, w), q = b.s.rng.s; flees(b.s, b.to, true); return a.s.rng.s === r && b.s.rng.s === q; }); check('zar atmaz', dice.every(Boolean), `${dice.filter(Boolean).length}/${dice.length}`);
}

// ------------------------------------------------------------------ two people
const hold = (I: Input, key: BtnName | '') => { for (const k of BTNS) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } };
/** Both of them run at the ball with the sprint held down and press, now and then one goes to ground. With the ball they run at the goal, play it on when somebody is near, and shoot */
function pair(s: Sim) {
  const H = s.people.all.map((c, n) => ({ c, n, I: newInput(), key: '' as BtnName | '', left: 0, next: 0 })); let t = 0;
  return () => { t++; return H.map((h) => {
    const p = h.c.man, { n, I } = h, b = s.ball, set = s.set?.taker === p ? s.set : null, own = b.owner === p || !!set, ours = b.owner?.team === p.team, gx = s.goalX(p.team), dg = hyp(gx - p.x, p.z), press = (k: BtnName, ticks: number) => { if (t < h.next) return; h.key = k; h.left = ticks; h.next = t + ticks + 14; };
    let x = gx - p.x, z = -p.z * (dg < 28 ? 1 : 0.2); if (!own && ours) z = b.z + (n ? 9 : -9) - p.z; else if (!own) { x = b.x + b.vx * 0.25 - p.x; z = b.z + b.vz * 0.25 - p.z; } const l = hyp(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = true;
    if (set || (own && !p.idx)) press(set?.kind === 'penalty' ? 'shoot' : 'pass', 8); else if (own) { if (dg < 21) press('shoot', 29); else if (s.space(p.x, p.z, 1 - p.team) < 3) press(n ? 'pass' : 'through', 8); } else if (b.owner && !ours && l < 5) press(l < 2.4 && h.next % 5 === n ? 'slide' : 'tackle', 30);
    hold(I, h.key); if (--h.left <= 0) h.key = ''; return I;
  }); };
}

// ------------------------------------------------------------------ 2. in motion
{
  const LUCK = 40, SOON = 0.5, deed = (Game: typeof Sim, w: Who) => {
    const { s, p, men } = place(FREE, w, Game), hands = pair(s), to = men[0], d = s.dir[w.t], from = p.x * d; let soon = false, done = false, last = p, got = -1, room = 0, back = 0, ends = '', when = 3;
    for (let T = 0; T < 3 && s.phase === 'play'; T += DT) {
      s.step(DT, hands()); for (const e of s.events.splice(0)) if (e.e === 'kick' && e.p === p && !done) { done = true; soon = T < SOON && s.ball.target === men[0]; }
      const o = s.ball.owner; if (!o || ends) continue; if (o.team !== w.t) { ends = last === to ? 'ayağından' : last === p && done ? 'yolda' : 'başka'; when = T; } else { last = o; if (o === to && got < 0) { got = T; room = s.space(o.x, o.z, 1 - w.t); back = -o.vx * d; } }
    }
    const kept = s.phase === 'play' && (s.ball.owner?.team ?? s.ball.lastTeam) === w.t;
    /* got = when the free man had it, room = metres to the nearest of the others then, back = his pace towards his own goal. ends = how they got it first, when = and when. up = metres won up the pitch */ return { t: w.t, end: w.end, soon: +soon, kept: +kept, got, room, back, ends: ends || (s.phase === 'play' ? 'bizde' : 'düdük'), when, up: s.ball.x * d - from };
  }, often = (Game: typeof Sim) => EVERY.flatMap((w) => Array.from({ length: LUCK }, (_, i) => deed(Game, { ...w, level: ORTA, seed: 400 + i * 11, luck: 0.4 }))), [was, is] = [often(Old), often(Sim)], part = (R: typeof is, f: (d: (typeof is)[0]) => boolean) => mean(R.filter(f).map((d) => d.soon)), all = (R: typeof is, k: 'soon' | 'kept') => mean(R.map((d) => d[k]));
  const cells = [part(is, (d) => d.t === 0), part(is, (d) => d.t === 1), part(is, (d) => d.end === 1), part(is, (d) => d.end === -1)];
  console.log(`\n2. Hareketli örnek: ORTA, iki kişi depar atıp basıyor, ${was.length}'er kez (önce → sonra)`);
  check('boş adama vaktinde oynar; iki takım ve iki yön', Math.min(...cells) > all(was, 'soon') + 0.1, `${pc(all(was, 'soon'))} → ${cells.map(pc).join(' / ')}`); check('ama her seferinde kaçmaz', Math.max(...cells) < 0.7, `en çok ${pc(Math.max(...cells))}`); check('üç saniye sonra top daha sık takımında', all(is, 'kept') > all(was, 'kept'), `${pc(all(was, 'kept'))} → ${pc(all(is, 'kept'))}`);
  // the same ball in all three: up to the moment it is on its way the last two are the same football
  const alone = often(Alone), early = is.flatMap((r, i) => (r.soon && alone[i].soon ? [i] : [])), rest = is.flatMap((r, i) => (r.soon ? [] : [i])), of = (R: typeof is, I: number[]) => I.map((i) => R[i]), HOW = ['bizde', 'yolda', 'ayağından', 'başka', 'düdük'], had = (R: typeof is) => of(R, early).filter((r) => r.got >= 0);
  console.log(`  o üç saniye, aynı ${early.length} erken pas (kalan ${rest.length} örnekte 3 s sonra top: önce ${pc(all(of(was, rest), 'kept'))}, yalnız pas ${pc(all(of(alone, rest), 'kept'))}, şimdi ${pc(all(of(is, rest), 'kept'))})`);
  for (const [name, R] of [['önce', was], ['yalnız pas', alone], ['şimdi', is]] as [string, typeof is][]) {
    const E = of(R, early), G = had(R), lost = E.filter((r) => r.when < 3); console.log(`    ${name.padEnd(11)} 3 s sonra bizde ${pc(all(E, 'kept')).padEnd(4)} | alan ${String(G.length).padStart(3)}, ${mean(G.map((r) => r.got)).toFixed(2)}. s, en yakın rakip ${mean(G.map((r) => r.room)).toFixed(1)} m, geriye ${mean(G.map((r) => r.back)).toFixed(1)} m/s | ilk kayıp ${mean(lost.map((r) => r.when)).toFixed(2)}. s | kazanılan ${mean(E.map((r) => r.up)).toFixed(1)} m | ${HOW.map((h) => `${h} ${E.filter((r) => r.ends === h).length}`).join(', ')}`);
  }
  const G = [had(alone), had(is)], room = G.map((R) => mean(R.map((r) => r.room))), back = G.map((R) => mean(R.map((r) => r.back)));
  check('alan, topu aldığında yalnız pasa göre daha boştadır', room[1] > room[0], room.map((v) => `${v.toFixed(1)} m`).join(' → ')); check('ve kendi kalesine doğru daha az koşar', back[1] < back[0], back.map((v) => `${v.toFixed(1)} m/s`).join(' → '));
}

// ------------------------------------------------------------------ 3. matches
{
  interface Row { goals: number[]; shots: number; third: number; pass: number; ok: number; poss: number; print: number }
  /** the numbers are those of the computer, or of the second side when there is none. third = how often one of its men gets the ball in the last third */
  const match = (Game: typeof Sim, level: number, seed: number, seats: Side[]): Row => {
    const s = new Game({ half: 80, difficulty: level, seed, human: true, seats, draw: true, style: STYLES }, [0.8, 0.8]), hands = pair(s), c = seats[0] === seats[1] ? 1 - seats[0] : 1; let third = 0, print = 7, had: Pl | null = null; s.setPhase('kickoff');
    for (let i = 0; i < 40000 && s.phase !== 'full'; i++) {
      s.step(DT, hands()); s.events.length = 0; const b = s.ball, o = b.owner; if (o && o !== had) { had = o; if (o.team === c && o.idx && o.x * s.dir[c] > F.HX / 3) third++; } if (i % 10 === 0) print = Math.imul(print ^ s.rng.s ^ Math.round(b.x * 1e4) ^ Math.imul(Math.round(b.z * 1e4), 31), 16777619);
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
    const S = s.stats; return { goals: [s.score[1 - c], s.score[c]], shots: S.shots[c], third, pass: S.pass[c], ok: S.passOk[c], poss: S.poss[c] / (S.poss[0] + S.poss[1] || 1), print };
  };
  const both = (level: number, n: number, seats: (i: number) => Side[]) => [Old, Sim].map((Game) => Array.from({ length: n }, (_, i) => match(Game, level, 315782 + i, seats(i)))), same = ([a, b]: Row[][]) => a.every((r, i) => r.print === b[i].print), mates = (i: number): Side[] => (i % 2 ? [1, 1] : [0, 0]), [was, is] = both(ORTA, N, mates), per = (R: Row[], f: (r: Row) => number) => mean(R.map(f));
  console.log(`\n3. Maçlar: ORTA, aynı takımda iki kişi, ${N}'er maç, bilgisayarın maç başına sayıları (önce → sonra)`); for (const [k, f] of [['gol (kişiler)', (r) => r.goals[0]], ['gol (bilgisayar)', (r) => r.goals[1]], ['şut', (r) => r.shots], ['son üçte birde top', (r) => r.third], ['pas', (r) => r.pass], ['ulaşan pas', (r) => r.ok], ['topa sahip olma', (r) => r.poss]] as [string, (r: Row) => number][]) console.log(`  ${k.padEnd(24)} ${per(was, f).toFixed(2)} → ${per(is, f).toFixed(2)}`);
  check('son üçte birde topu daha çok alır', per(is, (r) => r.third) > per(was, (r) => r.third), `${per(was, (r) => r.third).toFixed(2)} → ${per(is, (r) => r.third).toFixed(2)}`); check('KOLAY adım adım eskisiyle aynı', same(both(KOLAY, 2, mates)), '2 maç'); check('karşılıklı iki kişi adım adım eskisiyle aynı', same(both(ZOR, 2, () => [0, 1])), '2 maç'); check('aynı tohum aynı maç', match(Sim, ORTA, 315782, [0, 0]).print === is[0].print, 'iki kez');
}
console.log(`\n${broken.length ? `${broken.length} SORUN: ${broken.join(', ')}` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken.length) process.exitCode = 1;
