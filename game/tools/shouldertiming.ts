// node tools/shouldertiming.ts [seeds per scene] - one good shoulder against a hammered button and one that is held down: same ball, same pace, same angles, same arrows, only D is different. Both men are played by people, through the buttons of the match
// 1. a man runs with the ball, the other one comes from beside him: who is clean, who has the ball and still has it half a second later. Both teams, both sides
// 2. what the man on the ball can do about it: hold against it, cut away, a trick
// 3. the same single shoulder from half a step in front, level and half a step behind; the same one right after another, and right after a boot that has found nothing
// 4. what must not happen: a shoulder at a man who stands, from the front or from behind; a ball taken through a leg, one that jumps; a man in the middle of a trick hit
// 5. in a crowd: whoever has won it does not hand it straight back
// 6. the same seeds end the same way
// A win belongs to the scene and counts once. pressduel.ts books one ball under every shoulder of the last 1.2 s, and whoever hammers has several of them there.
// How clean a hand is can be asked in three ways, and all three are shown:
//   per shoulder that lands   how hard one contact is. The two hands are not held against each other by it: only a quarter of the scenes of whoever hammers ever comes to a contact, and those are the ones in which a press of his has come at the right moment.
//                             What is checked is that nobody is treated differently: two first shoulders that land in the same step, out of the same bodies and with nothing wasted before them, have to be worth the same to the last digit
//   per move of the body      shoulders and stretched boots, whether they land or not: every one of them costs him his feet for a moment. Presses are not counted, most of them do nothing at all
//   per scene                 every scene counts for both hands, nothing is left out. They are compared scene by scene: when only one of the two has got a clean one in, chance alone would give each of them half of those, give or take sqrt(n)
// What a wasted move costs is measured where nothing else is different: the very same shoulder with and without a boot stretched out at nobody before it, see `after` in 3.
// "önce" is measured in the same run: with the numbers of `OLD` shoulder.ts does what it did before this round. Every limit is checked; the exit code is 1 when one of them is broken.
import { read } from '../src/game/ai.ts';
import { RUB } from '../src/game/shoulder.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Btn, type Pl } from '../src/game/types.ts';

const SEEDS = +(process.argv[2] ?? 4), DT = 1 / 60, hyp = Math.hypot, started = Date.now(), SIDES = [1, -1] as const, PH = [0.02, 0.27, 0.52, 0.77];
const NOW = { ...RUB }, OLD = { ...RUB, HASTE: 0, PUSH: 0, SIDES: 0, TAKES: 0, SPILL: 0, THROUGH: 0, WEARY: RUB.HOLDS };
/** the same thing as it was before and now */
const both = <T>(f: () => T): { old: T; now: T } => { Object.assign(RUB, OLD); const old = f(); Object.assign(RUB, NOW); return { old, now: f() }; };
let broken = 0; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(68)} ${value}`); };
const share = <T>(a: T[], f: (x: T) => boolean) => a.filter(f).length / (a.length || 1), mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1), middle = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0, pc = (x: number) => `%${Math.round(100 * x)}`;

// ------------------------------------------------------------------ a stage for two, or for five
/** what somebody holds down: arrows on the pitch, D, the trick button. He always sprints unless he says otherwise */
interface Keys { x: number; z: number; d?: boolean; trick?: boolean; walk?: boolean }
interface Plot { /** m/s of both */ v?: number; /** m between them, m the other one is in front */ gap?: number; lead?: number; side?: 1 | -1; ph?: number; seed?: number; /** the man with the ball plays for the second team */ swap?: boolean; /** boots do not go for the ball: shoulders only */ shoulders?: boolean; /** two more of his side and one of the other are about, all three the computer's */ crowd?: boolean }
/** one shoulder that has landed. `s` = how clear it was, `leg` = how much of his leg was between boot and ball, `lost` = the ball has left him by it, `steals` = the other one had it in that very step, `rest` = s since the last shoulder or stretched boot of the one who throws it, `shaken` = the balance it has cost the other one,
 *  `tries` = what his body has done in this scene until then, this one included, `state` = both bodies, the ball and the luck in the moment before it is settled */
interface Hit { t: number; p: Pl; v: number; s: number; rest: number; tries: number; state: string; shaken: number; leg: number; trick: boolean; lost: boolean; steals: boolean; trips: boolean; lies: boolean }

/** `a` runs up the pitch with the ball, `b` comes from beside him */
function stage(o: Plot) {
  const s = new Sim({ half: 600, difficulty: 0.76, seed: o.seed ?? 7, human: true, seats: [0, 1] }, [0.8, 0.8]), side = o.side ?? 1, v = o.v ?? 8, a = s.ps[o.swap ? 18 : 7], b = s.ps[o.swap ? 7 : 18], near = o.crowd ? [s.ps[a.team * 11 + 5], s.ps[a.team * 11 + 9], s.ps[b.team * 11 + 4]] : [], I = [newInput(), newInput()], K = s.clinch, ball = s.ball;
  s.phase = 'play'; s.set = null; s.now = 20; s.dir = a.team ? [-1, 1] : [1, -1]; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b && !near.includes(p); }
  for (const p of [a, b, ...near]) Object.assign(p, { vx: v, vz: 0, face: Math.PI / 2 }); for (const p of [a, b]) Object.assign(p, { power: 1, speed: 1, skill: 0.8, think: 9, ph: ((o.ph ?? 0.3) + (side > 0 ? 0 : 0.5)) % 1 }); b.ph = (b.ph + 0.25) % 1;
  a.x = -30; a.z = 0; b.x = -30 + (o.lead ?? 0); b.z = -(o.gap ?? 1.9) * side; near.forEach((p, i) => { p.x = -30 + [-2.5, -2, 4][i]; p.z = [3.2, -3.6, 4][i] * side; });
  /** the ball at a's foot, as every scene begins. No arrow is held in that moment: it would make a first touch of it that sends the ball ahead */ const feet = () => { for (const c of s.people.all) c.mx = c.mz = 0; s.putBall(a.x + 0.6, a.z); s.gain(a); a.ownT = 1; s.sinceKick = 2; read(s); };
  for (const c of s.people.all) c.man = c.team === a.team ? a : b; feet(); const tackle = s.tackle.bind(s); if (o.shoulders) s.tackle = (p, shoulder = true) => { if (shoulder) tackle(p); };
  /** what b's body has really done, landed or not */ const moves = { shoulders: 0, boots: 0 }, charge = K.charge.bind(K), poke = s.poke.bind(s); K.charge = (p, q) => { const goes = charge(p, q); if (goes && p === b) moves.shoulders++; return goes; };
  s.poke = (p, q, x, z) => { if (o.shoulders) return; /* a tap that is no shoulder would be a boot */ if (p === b) moves.boots++; poke(p, q, x, z); };
  const hits: Hit[] = [], barge = K.barge.bind(K); let t = 0, fouls = 0, jump = 0; K.barge = (p, q) => {
    const had = ball.owner === q, poise = q.rub.poise, h: Hit = { t, p, v: hyp(q.vx, q.vz), s: 0, rest: s.now - (K as any).threw[p.id], tries: moves.shoulders + moves.boots, state: [t, s.rng.s, ball.x, ball.z, ball.vx, ball.vz, ...[p, q].flatMap((m) => [m.x, m.z, m.vx, m.vz, m.face, m.ph, m.rub.poise])].join(), shaken: 0, leg: s.legInWay(p, q), trick: q.state === 'trick', lost: false, steals: false, trips: false, lies: false }, n = s.events.length; barge(p, q);
    h.shaken = poise - q.rub.poise; const e = s.events.slice(n).find((k) => k.e === 'tackle'); h.s = e?.e === 'tackle' ? e.s : 0; h.lost = had && ball.owner !== q; h.steals = had && ball.owner === p; if (q.state === 'down') { h.trips = /^(stumble|trip)/.test(q.clip); h.lies = !h.trips; } hits.push(h);
  };
  const press = (q: Btn, on: boolean) => { q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
  return { s, a, b, ball, hits, moves, feet, get t() { return t; }, get fouls() { return fouls; }, /** m the ball has gone in one step at most */ get jump() { return jump; }, apart: () => hyp(a.x - b.x, a.z - b.z), step(keys: (p: Pl, runner: boolean) => Keys) {
    for (const c of s.people.all) { const k = keys(c.man, c.team === a.team), J = I[c.team], l = Math.max(1, hyp(k.x, k.z)); J.mx = k.x / l; J.mz = k.z / l; J.sprint = !k.walk; press(J.tackle, !!k.d); press(J.change, !!k.trick); }
    const { x, z } = ball; s.events.length = 0; s.step(DT, I); t++; jump = Math.max(jump, hyp(ball.x - x, ball.z - z)); for (const e of s.events) if (e.e === 'foul') fouls++;
  } };
}
type Stage = ReturnType<typeof stage>;

// ------------------------------------------------------------------ hands
/** arrow keys: eight ways and no more */
const arrow = (x: number, z: number): Keys => { if (hyp(x, z) < 1e-6) return { x: 0, z: 0 }; const g = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4); return { x: Math.cos(g), z: Math.sin(g) }; };
/** m p is in front of q, the way that one runs */
const ahead = (p: Pl, q: Pl) => ((p.x - q.x) * q.vx + (p.z - q.z) * q.vz) / (hyp(q.vx, q.vz) || 1);
const toBall = (g: Stage, p: Pl) => arrow(g.ball.x + g.ball.vx * 0.3 - p.x, g.ball.z + g.ball.vz * 0.3 - p.z);
/** the arrows of whoever goes after the man with the ball, the same for every hand: up to his side, a good metre from him and level with him, and then along with him */
function chases(g: Stage, p: Pl): Keys {
  const o = g.ball.owner; if (!o || o.team === p.team) return o ? arrow(1, 0) : toBall(g, p); const v = hyp(o.vx, o.vz) || 1, ux = o.vx / v, uz = o.vz / v, f = ahead(p, o), l = (p.x - o.x) * uz - (p.z - o.z) * ux, wide = Math.sign(l || 1) * 1.15 - l, on = Math.max(0.2, 1 - f);
  return arrow(ux * on + uz * wide * 2, uz * on - ux * wide * 2);
}
type Hand = 'zamanında' | 'asılan' | 'basılı'; const HANDS: Hand[] = ['zamanında', 'asılan', 'basılı'];
/** What his finger does with D. zamanında: one tap when he is level, or a little in front, with half a step between them, and then he waits for the next chance. asılan: again and again as soon as he is near. basılı: he never lets go */
function finger(how: Hand) {
  let left = 0, wait = 0; return (g: Stage, p: Pl): boolean => {
    const o = g.ball.owner; wait--; if (!o || o.team === p.team) { left = 0; return false; } if (how === 'basılı') return true; if (left > 0) { left--; return true; } if (wait > 0) return false;
    const near = hyp(p.x - o.x, p.z - o.z), f = ahead(p, o); if (how === 'asılan' ? near < 2 : near > 1.05 && near < 1.42 && f > -0.2 && f < 0.75 && hyp(o.vx, o.vz) > 4) { left = 3; wait = how === 'asılan' ? 8 : 70; return true; } return false;
  };
}
type Way = 'düz koşar' | 'karşı yaslanır' | 'keser' | 'çalım atar';
/** and what the man on the ball does as soon as somebody is there */
function carries(how: Way) {
  let since = -1; return (g: Stage, p: Pl): Keys => {
    const q = g.b, dz = Math.sign(q.z - p.z) || 1, near = g.apart(); if (how === 'karşı yaslanır') return arrow(1, p.rub.foe && p.rub.press > 0.15 ? Math.sign(p.rub.z) : 0); if (how === 'düz koşar') return arrow(1, 0);
    if (since < 0 && near < 1.7) since = g.t; const on = since >= 0 && g.t - since < 45; return { ...arrow(1, on ? -dz : 0), trick: how === 'çalım atar' && on && g.t - since < 3 };
  };
}

// ------------------------------------------------------------------ whole scenes
interface Scene { swap: boolean; hits: Hit[]; moves: Stage['moves']; /** the other side has had it; and still has it half a second later; it has gone straight back */ had: boolean; won: boolean; back: boolean; fouls: number; jump: number; /** m from his feet to the ball as a shoulder moves him off it, and a third of a second later */ at: number[]; off: number[]; end: string }
function scene(o: Plot, way: Way, how: Hand): Scene {
  const g = stage(o), run = carries(way), D = finger(how), r: Scene = { swap: !!o.swap, hits: g.hits, moves: g.moves, had: false, won: false, back: false, fouls: 0, jump: 0, at: [], off: [], end: '' }, far = () => hyp(g.ball.x - g.a.x, g.ball.z - g.a.z); let got = -1, held = 0, loose = -1;
  while (g.t < 210 && g.s.phase === 'play') {
    const n = g.hits.length; g.step((p, runner) => { const mine = g.ball.owner?.team === p.team; if (runner) return mine ? run(g, p) : chases(g, p); return { ...(mine ? arrow(1, 0) : chases(g, p)), d: D(g, p) }; });
    if (loose < 0 && g.hits.slice(n).some((h) => h.p === g.b && h.lost)) { loose = g.t; r.at.push(far()); } if (loose >= 0 && g.t === loose + 20) r.off.push(far());
    const t = g.ball.owner?.team; if (t === g.b.team) { if (got < 0) got = g.t; r.had = true; held++; } else { if (t === g.a.team && got >= 0 && g.t - got < 42) r.back = true; if (t === g.a.team) got = -1; held = 0; }
    if (held >= 30) r.won = true; if (r.won && g.t - got > 42) break;
  }
  const B = g.ball; r.fouls = g.fouls; r.jump = g.jump; r.end = [g.t, g.s.rng.s, B.x, B.z, B.vx, B.vz, ...[g.a, g.b].flatMap((p) => [p.x, p.z, p.vx, p.vz, p.rub.poise])].join(); return r;
}
const cases = (n: number) => [false, true].flatMap((swap) => SIDES.flatMap((side) => PH.flatMap((ph, k) => Array.from({ length: n }, (_, i) => ({ swap, side, ph, seed: 3000 + i * 977 + k * 131 + (side > 0 ? 0 : 57) })))));
const all = (way: Way, how: Hand, more: Plot = {}, n = SEEDS) => [7, 8].flatMap((v) => [-0.5, 0, 0.5].flatMap((lead) => cases(n).map((c) => scene({ v, lead, ...c, ...more }, way, how))));
/** a shoulder that has got through */
const good = (h: Hit) => h.s > 0.3, found = (r: Scene) => r.hits.some(good);
const shoulders = (a: Scene[]) => a.flatMap((r) => r.hits), clean = (a: Scene[]) => share(shoulders(a), good), won = (a: Scene[]) => share(a, (r) => r.won), lies = (a: Scene[]) => share(a, (r) => r.hits.some((h) => h.lies)), fouls = (a: Scene[]) => mean(a.map((r) => r.fouls));
const line = (name: string, a: Scene[]) => console.log(`       ${name.padEnd(34)} omuz ${(shoulders(a).length / a.length).toFixed(2)}, temiz ${pc(clean(a))}, duvara çarpan ${pc(share(shoulders(a), (h) => h.s === 0.24))}, omuzla topu ayağından alan ${pc(share(a, (r) => r.hits.some((h) => h.lost)))}, topu alıp tutan ${pc(won(a))}, düşen ${pc(lies(a))}, faul ${fouls(a).toFixed(2)}`);
/** clean ones out of everything his body has done to get one in, for two men on the pitch: nobody else has thrown any */
const perMove = (a: Scene[]) => shoulders(a).filter(good).length / (a.reduce((n, r) => n + r.moves.shoulders + r.moves.boots, 0) || 1);
/** the same clean shoulders over all three denominators, those that land also by whether he had both feet under him again */
const rates = (name: string, a: Scene[]) => { const H = shoulders(a), of = (h: Hit[]) => `${pc(share(h, good))} (${h.length})`; console.log(`       ${name.padEnd(18)} değen omuz başına ${of(H)}: toplanmışken ${of(H.filter((h) => h.rest >= RUB.SET))}, aceleyle ${of(H.filter((h) => h.rest < RUB.SET))}; hamle başına ${pc(perMove(a))} (sahnede ${mean(a.map((r) => r.moves.shoulders)).toFixed(2)} omuz, ${mean(a.map((r) => r.moves.boots)).toFixed(2)} ayak); sahne başına ${pc(share(a, found))}`); };

console.log(`1. Aynı top, hız, açı ve oklar, yalnız D başka (iki kişi, 3.5 s, ${6 * cases(SEEDS).length} sahne)`);
const plain = Object.fromEntries(HANDS.map((h) => { const r = both(() => all('düz koşar', h)); line(`${h}, önce`, r.old); line(`${h}, şimdi`, r.now); return [h, r]; })) as Record<Hand, { old: Scene[]; now: Scene[] }>, timed = plain['zamanında'], hammered = plain['asılan'], pressed = plain['basılı'];
{
  const lead = (k: 'old' | 'now') => won(timed[k]) - won(hammered[k]), sides = [false, true].map((swap) => ({ timed: won(timed.now.filter((r) => r.swap === swap)), hammered: won(hammered.now.filter((r) => r.swap === swap)) }));
  // out of everything both of them have tried, contact or not: clean ones altogether, and the ball won and kept with one
  const clear = (a: Scene[]) => shoulders(a).filter(good).length, keeps = (a: Scene[]) => share(a, (r) => found(r) && r.won);
  check('bütün denemelerde temiz omuzla topu alıp tutan zamanında basandır', keeps(timed.now) > keeps(hammered.now) + 0.3 && clear(timed.now) > 3 * clear(hammered.now), `${pc(keeps(timed.now))} / ${pc(keeps(hammered.now))}, toplam temiz omuz ${clear(timed.now)} / ${clear(hammered.now)}, ${timed.now.length} deneme`); check('topu da daha çok o alır ve tutar, fark eskisinden küçük değil', lead('now') > 0.05 && lead('now') > lead('old') - 0.02, `${pc(won(timed.now))} / ${pc(won(hammered.now))}, fark ${pc(lead('old'))} → ${pc(lead('now'))}`);
  check('basılı tutmak zamanında omuzdan iyi değildir, eskisinden de', won(pressed.now) <= won(timed.now) && won(pressed.now) <= won(pressed.old) + 0.02, `${pc(won(pressed.old))} → ${pc(won(pressed.now))}, zamanında ${pc(won(timed.now))}`); check('zamanında omuz kesin sonuç değildir', won(timed.now) > 0.25 && won(timed.now) < 0.92, pc(won(timed.now)));
  check('iki takımda da aynı', sides.every((x) => x.timed > x.hammered) && Math.abs(sides[0].timed - sides[1].timed) < 0.12, sides.map((x) => `${pc(x.timed)} / ${pc(x.hammered)}`).join(' ve ')); check('düşme ve faul artmaz', HANDS.every((h) => lies(plain[h].now) <= lies(plain[h].old) + 0.02 && fouls(plain[h].now) <= fouls(plain[h].old) + 0.03), HANDS.map((h) => `${h} düşen ${pc(lies(plain[h].old))} → ${pc(lies(plain[h].now))}, faul ${fouls(plain[h].old).toFixed(2)} → ${fouls(plain[h].now).toFixed(2)}`).join('; '));
  console.log('       Temiz omuz, üç ayrı paydayla'); for (const h of HANDS) { rates(`${h}, önce`, plain[h].old); rates(`${h}, şimdi`, plain[h].now); }
  // `all` plays the same scenes in the same order for every hand: number i of the one is number i of the other
  const pairs = timed.now.map((r, i) => [r, hammered.now[i]]), only = (k: number) => pairs.filter((p) => found(p[k]) && !found(p[1 - k])).length, mine = only(0), his = only(1);
  check('aynı sahnede temiz omzu bulan zamanında basandır', mine - his > 0.2 * pairs.length && mine - his > 3 * Math.sqrt(mine + his), `yalnız o ${mine}, yalnız asılan ${his}, ${pairs.length} sahne`);
  check('hamle başına da öyle', perMove(timed.now) > perMove(hammered.now) + 0.2, `${pc(perMove(timed.now))} / ${pc(perMove(hammered.now))}`); check('asılanın omzu eskisinden güçsüzdür, zamanında tek omuz hiçbir şey yitirmez', clean(hammered.now) < clean(hammered.old) && clean(timed.now) > clean(timed.old) - 0.03 && won(timed.now) > won(timed.old) - 0.02, `asılan ${pc(clean(hammered.old))} → ${pc(clean(hammered.now))}, zamanında ${pc(clean(timed.old))} → ${pc(clean(timed.now))}, topu alıp tutan ${pc(won(timed.old))} → ${pc(won(timed.now))}`);
  // The same contact is worth the same, whatever kind of finger it comes from. In the scenes above the two sometimes press in the same step; half a step apart from the beginning, level or a little in front, they always do. `alike` = the first shoulder of both of them lands out of the same state, and neither has moved for one before
  const close = (h: Hand) => all('düz koşar', h, { gap: 1.3 }), rival = close('asılan'), met = [...pairs, ...close('zamanında').map((r, i) => [r, rival[i]])].filter((p) => p.every((r) => r.hits.length > 0));
  const alike = ([x, y]: Scene[]) => x.hits[0].state === y.hits[0].state && x.hits[0].tries === 1 && y.hits[0].tries === 1, same = met.filter(alike), other = met.filter((p) => !alike(p)), once = same.filter((p) => p.every((r) => r.moves.shoulders + r.moves.boots === 1));
  const became = ({ hits: [h] }: Scene) => [h.s, h.shaken, h.lost, h.steals, h.trips, h.lies].join(), hand = (a: Scene[][], k: number) => `temiz ${pc(share(a, (p) => good(p[k].hits[0])))}, topu ayağından alan ${pc(share(a, (p) => p[k].hits[0].lost))}, sonunda tutan ${pc(share(a, (p) => p[k].won))}, omuzdan önce ${mean(a.map((p) => p[k].hits[0].tries - 1)).toFixed(2)} boş hamle`;
  console.log('       İlk omuz, ikisinin de değdiği sahneler'); for (const [name, a] of [['aynı hâlde', same], ['başka hâlde', other]] as const) console.log(`       ${`${name}, ${a.length} sahne`.padEnd(24)} zamanında: ${hand(a, 0)}; asılan: ${hand(a, 1)}`);
  check('aynı hâlde inen ilk omuz ikisinde de birebir aynıdır', same.length > 40 && same.every(([x, y]) => became(x) === became(y)), `${same.length} eş, ${same.filter(([x, y]) => became(x) !== became(y)).length} farklı, ${pairs.filter((p) => same.includes(p)).length} tanesi yukarıdaki sahnelerden`);
  check('ondan sonra ikisi de hamle yapmadıysa sahne de birebir aynı biter', once.length > 20 && once.every(([x, y]) => x.end === y.end), `${once.length} eş, ${once.filter(([x, y]) => x.end !== y.end).length} farklı`);
  const at = middle(timed.now.flatMap((r) => r.at)), off = middle(timed.now.flatMap((r) => r.off)); check('top onun ayağından gözle görülür ayrılır', off > at + 0.1, `${at.toFixed(2)} m → 0.33 s sonra ${off.toFixed(2)} m`);
}

console.log('\n2. Topu olanın karşılığı');
const answers = (['karşı yaslanır', 'keser', 'çalım atar'] as Way[]).map((way) => { const r = Object.fromEntries((['zamanında', 'asılan'] as Hand[]).map((h) => { const a = all(way, h); line(`${way}, ${h}`, a); return [h, a]; })) as Record<Hand, Scene[]>; return { way, r }; });
for (const { way, r } of answers) check(`${way}: topu düz koşandan daha çok korur`, won(r['zamanında']) < won(timed.now) && won(r['asılan']) < won(hammered.now) + 0.03, `kaptırır ${pc(won(timed.now))} → ${pc(won(r['zamanında']))}, asılana ${pc(won(hammered.now))} → ${pc(won(r['asılan']))}`);

console.log('\n3. Topa yakın taraf, art arda omuz (tek dokunuş)');
/** both run on, D is tapped once in the second step; `hurry` = he had thrown another one a moment before */
const single = (o: Plot, hurry = false) => cases(SEEDS * 2).flatMap((c): (Hit & { won: boolean })[] => {
  const g = stage({ gap: 1.3, shoulders: true, ...o, ...c }); if (hurry) (g.s.clinch as any).threw[g.b.id] = g.s.now - 0.35; let has = false; while (g.t < 110 && !(g.hits[0] && g.t > g.hits[0].t + 72)) { const on = g.ball.owner === g.a; g.step((p) => ({ ...(on || g.ball.owner === p ? arrow(1, 0) : chases(g, p)), d: p === g.b && g.t >= 2 && g.t < 6 })); if (g.hits[0] && g.ball.owner === g.b) has = true; }
  return g.hits.slice(0, 1).map((h) => ({ ...h, won: has }));
});
/** one attempt at it, undefined = it has not landed */
type Try = Hit | undefined;
/** The same shoulder every time: `wait` steps into the run both men are put side by side and level, close together or half a step apart (GAPS, m), as fast as each other, with all of their balance and the same luck, and D is tapped once. Only what b has done before is different: nothing, or he has stretched a boot out where there was nobody.
 *  Until then he is far away and nobody knows of him. The ball is put back to a's foot as well: with nobody near he pushes it well ahead of him into the open grass (`FAR` in dribble.ts), and as long as it is out there it is too far away for a tap to count (`tackle` in sim.ts) */
const GAPS = [0.95, 1.3], after = (boot: boolean, wait: number) => GAPS.flatMap((gap) => cases(SEEDS).map((c): Try => {
  const g = stage({ gap: 20, shoulders: true, ...c }), { s, a, b } = g; if (boot) Sim.prototype.poke.call(s, b, a, 1, 0); while (g.t < wait) g.step(() => arrow(1, 0));
  Object.assign(b, { x: a.x, z: a.z - gap * c.side, vx: a.vx, vz: a.vz, face: a.face, ph: (a.ph + 0.25) % 1 }); g.feet(); a.rub.poise = b.rub.poise = 1; s.rng.s = c.seed; const n = g.t; while (g.t < n + 40 && !g.hits.length) g.step((p) => ({ ...arrow(1, 0), d: p === b && g.t < n + 4 })); return g.hits[0];
}));
{
  const from = (lead: number) => both(() => single({ lead })), front = from(0.4), level = from(0), behind = from(-0.4), W = (a: { won: boolean }[]) => share(a, (h) => h.won), gap = (k: 'old' | 'now') => W(front[k]) - W(behind[k]);
  check('topa yakın taraftan giren daha çok alır, geriden giren daha az', front.now.length > 40 && behind.now.length > 40 && gap('now') > 0.1 && gap('now') > gap('old') && W(level.now) > W(behind.now), `yarım adım önden ${pc(W(front.old))} → ${pc(W(front.now))}, yan yana ${pc(W(level.old))} → ${pc(W(level.now))}, geriden ${pc(W(behind.old))} → ${pc(W(behind.now))}`);
  const rested = single({ gap: 0.95 }), hurried = single({ gap: 0.95 }, true), C = (a: Hit[]) => share(a, (h) => h.s > 0.3); check('hemen ardından atılan omuzda aynı ağırlık yoktur', rested.length > 40 && hurried.length === rested.length && C(rested) > C(hurried) + 0.1, `temiz ${pc(C(rested))} / ${pc(C(hurried))}`);
  const weak = (a: Hit[]) => a.filter((h) => h.s === 0.28), shakes = (a: Hit[]) => mean(weak(a).map((h) => h.shaken)); check('güçsüz kalan acele omuz karşısındakinin dengesini de daha az yer', weak(rested).length > 3 && weak(hurried).length > 3 && shakes(hurried) < 0.7 * shakes(rested), `denge kaybı ${shakes(rested).toFixed(2)} / ${shakes(hurried).toFixed(2)}`);
  // a boot is out for 28 steps and 18 more go by before he may do anything again: 50 is as soon as whoever hammers gets there, by 104 he has had the 1.2 s in which he gathers himself
  // Attempt i of the one is attempt i of the other. Clean ones are counted out of all attempts, and nearly all of them have to land: without contacts there is nothing to compare, and nothing passes
  const landed = (a: Try[]) => a.filter((h): h is Hit => !!h), T = (a: Try[]) => share(a, (h) => !!h && good(h)), S = (a: Try[]) => mean(landed(a).map((h) => h.s)), solid = (...x: Try[][]) => x.every((a) => a.length > 40 && landed(a).length > 0.9 * a.length);
  const fresh = after(false, 50), lunged = both(() => after(true, 50)), late = after(false, 104), patient = after(true, 104), text = (a: Try[]) => `değen ${landed(a).length}/${a.length}, temiz ${pc(T(a))}, güç ${S(a).toFixed(2)}, yediği denge ${mean(landed(a).map((h) => h.shaken)).toFixed(2)}`;
  const just = (x: Try[], y: Try[]) => x.filter((h, i) => !!h && good(h) && !(y[i] && good(y[i]))).length, since = mean(landed(lunged.now).map((h) => h.rest));
  GAPS.forEach((gap, i) => { const n = fresh.length / GAPS.length, part = (a: Try[]) => a.slice(i * n, (i + 1) * n); console.log(`       ${gap.toFixed(2)} m aradan  A, öncesinde hamle yok: ${text(part(fresh))}\n                      B, boşa uzanan ayaktan ${since.toFixed(2)} s sonra: önce ${text(part(lunged.old))}; şimdi ${text(part(lunged.now))}`); });
  check('boşa uzanan ayağın hemen ardından gelen aynı omuz 20 puan daha az temizdir', solid(fresh, lunged.old, lunged.now) && T(fresh) > T(lunged.now) + 0.2 && S(fresh) > S(lunged.now) + 0.05, `A ${pc(T(fresh))}, B ${pc(T(lunged.old))} → ${pc(T(lunged.now))}, güç ${S(fresh).toFixed(2)} / ${S(lunged.now).toFixed(2)}; yalnız A temiz ${just(fresh, lunged.now)}, yalnız B ${just(lunged.now, fresh)}, ${fresh.length} eş`);
  check('toparlanmayı bekleyen hiçbir şey yitirmez', solid(late, patient) && Math.abs(T(late) - T(patient)) < 0.03 && Math.abs(S(late) - S(patient)) < 0.02, `${text(late)} / ${text(patient)}`);
}

console.log('\n4. Olmaması gerekenler');
{
  /** D hammered at him from there, both hold these arrows */
  const hammer = (o: Plot, n: number, ka: Keys, kb: Keys, set?: (g: Stage) => void) => cases(1).map((c) => { const g = stage({ shoulders: true, ...o, ...c }); set?.(g); let down = false, kept = true; for (let i = 0; i < n; i++) { g.step((_p, runner) => (runner ? ka : { ...kb, d: i % 8 < 4 })); down ||= g.a.state === 'down'; kept &&= g.ball.owner === g.a; } return { n: g.hits.length, down, kept }; }), quiet = (a: { n: number; down: boolean; kept: boolean }[], crash = false /* two who run into each other head on may lose the ball by that, D or no D */) => a.every((r) => !r.n && !r.down && (r.kept || crash)), text = (a: { n: number; down: boolean; kept: boolean }[]) => `${a.length} deneme, ${a.reduce((x, r) => x + r.n, 0)} omuz, ${a.filter((r) => r.down).length} düşen, ${a.filter((r) => !r.kept).length} giden top`;
  const none: Keys = { x: 0, z: 0 }, still = hammer({ v: 0, gap: 0.95 }, 90, none, none), front = hammer({ v: 6 }, 24, arrow(1, 0), arrow(-1, 0), (g) => Object.assign(g.b, { x: g.a.x + 3.4, z: 0.1, vx: -6, face: -Math.PI / 2 })), back = hammer({ v: 6, gap: 0.1, lead: -1.2 }, 20, arrow(1, 0), arrow(1, 0));
  check('yan yana dururken D omuz değildir', quiet(still), text(still)); check('karşıdan gelirken D omuz değildir', quiet(front, true), text(front)); check('tam arkadan D omuz değildir', quiet(back), text(back));
  const run = [...HANDS.flatMap((h) => plain[h].now), ...answers.flatMap((x) => Object.values(x.r).flat())], H = shoulders(run); check('yavaş ya da duran kimse omuzla çime düşmez', H.every((h) => !h.lies || h.v > RUB.TROT), `${H.filter((h) => h.lies).length} düşen, ${H.length} omuz`);
  check('kimse topu rakibin bacağının içinden almaz, çalımın ortasında omuz inmez', H.every((h) => !(h.steals && h.leg === 1) && !h.trick), `${H.filter((h) => h.steals).length} hemen alınan top`); check('top sıçramaz', Math.max(...run.map((r) => r.jump)) < 0.36, `bir adımda en çok ${Math.max(...run.map((r) => r.jump)).toFixed(2)} m`);      // 0.36 = a man at full speed and the quickest a foot fetches it, see `fetch` in sim.ts
}

console.log('\n5. Kalabalıkta');
{
  const r = both(() => all('düz koşar', 'zamanında', { crowd: true })), back = (a: Scene[]) => share(a.filter((x) => x.had), (x) => x.back), n = r.now.filter((x) => x.had).length; line('zamanında, beş kişi, önce', r.old); line('zamanında, beş kişi, şimdi', r.now);
  check('topu kazanan taraf hemen geri vermez', n > 20 && back(r.now) < 0.2 && back(r.now) <= back(r.old) + 0.04, `0.7 s içinde geri ${pc(back(r.old))} → ${pc(back(r.now))}, ${n} kazanılan top`);
}

console.log('\n6. Tekrar');
{ const twice = () => HANDS.flatMap((h) => (['düz koşar', 'karşı yaslanır'] as Way[]).flatMap((w) => all(w, h, {}, 1).map((r) => r.end))), x = twice(), y = twice(); check('aynı tohumlar aynı biter', x.every((e, i) => e === y[i] && !e.includes('NaN')) && new Set(x).size > x.length / 2, `${x.length} sahne, ${x.filter((e, i) => e !== y[i]).length} farklı`); }
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken) process.exit(1);
