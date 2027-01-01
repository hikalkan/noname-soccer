// node --experimental-transform-types tools/sharedspace.ts - both sides change their way of playing at the same moment, in the middle of a running attack. Do the men without the ball go on helping?
// 1. one picture a moment before and a moment after the change: the places the shape gives out. A person's side keeps every one of them, both people get the same ones, a computer's side takes up new ones
// 2. the same attacks played through all eight changes of a match, for every club, both sides, both halves and so both ends, against each other and against the computer: is there a pass on, does somebody come near,
//    does somebody run away up the pitch, do the others close him down, and does nobody jump  3. one attack of every kind with all the clubs: step by step the same
// The rules are those of match.ts. The man on the ball goes the same way every time and nobody tackles him: this is about everybody else. Whole matches with other clubs are tools/fairclubs.ts, what single runs are worth is
// tools/weave.ts and tools/runs.ts. The exit code is 1 when a limit is broken.
import { registerHooks } from 'node:module';
import { Rng } from '../src/core/math.ts';
import type { Formation } from '../src/game/formation.ts';
import { assign } from '../src/game/shape.ts';
import { Sim } from '../src/game/sim.ts';
import { SPELL, STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';
import { rules, type Fixture } from '../src/match.ts';
registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) });
const { TEAMS } = await import('../src/player/kit.ts');

const DT = 1 / 60, N = TEAMS.length, T0 = Date.now();
/** steps of an attack: until everybody has found his place, until the change, and to the end. What is seen before and after the change is equally long */
const SETTLE = 90, CHANGE = 240, END = 390, LOOKS = (CHANGE - SETTLE) / 10;
/** metres in one step, 15 m/s: nobody runs that fast, not even with a shoulder that pushes him */
const JUMP = 0.25;

let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); };
const head = (t: string) => console.log('\n' + t);
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
interface Spot { x: number; z: number }
const far = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

// ------------------------------------------------------------------ one attack
/** who has the ball: `side` 0 is at home, and in single there is nobody but the computer on side 1 */
interface Kind { name: string; people: 'versus' | 'single'; side: 0 | 1 }
const KINDS: Kind[] = [
  { name: '1. kişi', people: 'versus', side: 0 }, { name: '2. kişi', people: 'versus', side: 1 },
  { name: 'tek kişi', people: 'single', side: 0 }, { name: 'bilgisayar', people: 'single', side: 1 },
];
/** `club` has the ball, `spell` = the change it is about, 1..4 in every half. Everything else comes from the seed */
interface Scene extends Kind { club: number; half: number; spell: number; seed: number }
const clubs = ({ side, club }: Scene) => (side ? [(club + 3) % N, club] : [club, (club + 3) % N]);
const say = (c: Scene) => `${clubs(c).map((i) => TEAMS[i].short).join('-')} ${45 * (c.half - 1) + SPELL * c.spell}. dk, top ${c.name}`;

const FORMS: Formation[] = ['4-4-2', '4-3-3', '3-5-2'];
/** where the ball is, metres up the pitch and off the middle, how fast it is carried, and seconds since it was won: just won in midfield, on the wing, on the wing near their goal */
const PICTURES = [{ u: -8, z: 4, pace: 2.5, since: 1 }, { u: -6, z: 20, pace: 2.5, since: 6 }, { u: 23, z: 20, pace: 1.5, since: 6 }];

/** A match as match.ts makes it, `ahead` seconds before the change. The other side gets the same picture turned round, down to the last man */
function stage(c: Scene, ahead: number) {
  const [home, away] = clubs(c), f: Fixture = { cup: false, home, away, people: c.people, half: 110, sky: 0, time: 'night', draw: 'draw', level: 1, d: 0 };
  const form = FORMS[Math.floor(c.seed / 3) % 3], P = PICTURES[c.seed % 3], luck = new Rng(c.seed + 1);
  const S = new Sim({ ...rules(f), seed: c.seed, human: true, formations: [form, form] }); if (c.half === 2) S.nextHalf();
  const t = c.side, foe = 1 - t, d = S.dir[t], wing = luck.chance(0.5) ? d : -d, x = P.u * d, z = (P.z + luck.range(-1.5, 1.5)) * wing;
  S.set = null; S.setPhase('play'); S.now = 20; S.tick = luck.int(0, 13) + t * 7 /* the two sides think seven steps apart */; S.tilt = [wing, wing]; S.time = ((c.spell * SPELL) / 45) * S.len - ahead;
  for (const p of [...S.mates(t), ...S.mates(foe)]) {
    S.resetPl(p); const [a, b] = S.anchor(p, x, z, p.team === t);
    Object.assign(p, { x: a + luck.range(-1, 1) * d, z: b + luck.range(-1, 1) * d, face: (Math.PI / 2) * S.dir[p.team], think: luck.next() * 0.2, ph: luck.next() });
  }
  for (const p of S.mates(t)) if (p.idx && S.rules.beyond(p)) p.x = d * (S.rules.line(t) - 0.5);
  const fit = S.mates(t).filter((p) => p.idx && p.role !== 'DF' && (P.z < 14 || Math.abs(p.fz) > 0.6)), me = fit.sort((p, q) => far(p, { x, z }) - far(q, { x, z }))[0];
  Object.assign(me, { x, z, vx: P.pace * d }); for (const h of S.people.all) h.man = h.team === t ? me : S.nearest(foe, x, z, 1);
  S.putBall(x + 0.5 * d, z); S.ball.lastTeam = t; S.gain(me); S.had = t; S.wonAt = S.now - P.since; S.events.length = 0;
  return { S, me, d, pace: P.pace };
}

// ------------------------------------------------------------------ 1. the places
/** where the side with the ball is sent, x along its attack */
function places(c: Scene, ahead: number) {
  const { S, d } = stage(c, ahead); assign(S, c.side);
  return S.mates(c.side).map((p) => { const s = S.slot[p.id]; return s && { x: s.x * d, z: s.z * d, job: s.run?.way ?? s.k }; });
}
type Places = ReturnType<typeof places>;
/** man by man, metres between the two places; 20 when only one of them has got one */
const shifts = (a: Places, b: Places) => a.map((p, i) => { const q = b[i]; return p && q ? far(p, q) : p === q ? 0 : 20; });

head('1. YERLER  taktik değişmeden hemen önce ve hemen sonra, aynı an');
{
  const PICS = 180; let kept = 0, bent = 0, same = 0; const apart: number[] = [];
  for (let n = 0; n < PICS; n++) {
    const at = (kind: Kind, ahead: number) => places({ ...kind, club: n % N, half: 1 + (Math.floor(n / 4) % 2), spell: 1 + (n % 4), seed: n }, ahead), [one, two, , cpu] = KINDS, a = at(one, 0.1), b = at(two, 0.1);
    if (JSON.stringify(a) === JSON.stringify(at(one, -0.1)) && JSON.stringify(b) === JSON.stringify(at(two, -0.1))) kept++;
    const m = shifts(a, b); apart.push(mean(m)); if (Math.max(...m) < 0.01) same++;
    if (Math.max(...shifts(at(cpu, 0.1), at(cpu, -0.1))) > 0.5) bent++;
  }
  check('kişinin takımında taktik değişince kimsenin yeri oynamaz', kept === PICS, `${kept}/${PICS} an, iki taraf`);
  check('karşılıklı iki kişi aynı anda aynı yerleri alır', mean(apart) <= 0.05, `adam başına ortalama fark ${mean(apart).toFixed(3)} m, en çok 0.05; ${same}/${PICS} an birebir`);
  check('sağlama: bilgisayarın takımında değişim gerçekten görülür', bent >= 0.4 * PICS, `${bent}/${PICS} an, en az ${0.4 * PICS}`);
}

// ------------------------------------------------------------------ 2. the attacks
/** what is looked for, and in how many of the looks or of the attacks at least. The limits are wide: they say that there is support, not how good it is */
const SIGNS = {
  open: ['yerden açık pas var', 0.7], came: ['biri topa yaklaşır', 0.15], went: ['biri toptan ileri kaçar', 0.15],
  shut: ['bir savunmacı 6 m içinde', 0.7], cover: ['ikincisi 12 m içinde', 0.6],
} as const;
type Sign = keyof typeof SIGNS;
const ALL = Object.keys(SIGNS) as Sign[];
/** he can be played to along the grass, neither right beside the ball nor at the other end */
function reachable(S: Sim, o: Pl, q: Pl) { const l = far(o, q); if (l < 4 || l > 25 || S.rules.beyond(q)) return false; const r = S.route(o, q); return !r.air && r.m >= 0.1; }
/** where everybody is, and how fast each of them has been since then */
const spots = (S: Sim) => ({ men: S.ps.map(({ x, z }): Spot => ({ x, z })), ball: { x: S.ball.x, z: S.ball.z }, top: S.ps.map(() => 0) });

function play(c: Scene) {
  const { S, me, d, pace } = stage(c, CHANGE * DT), foe = 1 - c.side, idle = newInput(), men = S.mates(c.side).filter((p) => p.idx && p !== me), z = me.z;
  const R = { c, d, style: STYLES.indexOf(S.sty(0)), done: false, even: true, changes: [] as number[], jump: 0, atChange: 0, log: [] as number[], seen: { open: [0, 0], came: [0, 0], went: [0, 0], shut: [0, 0], cover: [0, 0] } as Record<Sign, [number, number]> };
  let x = me.x, was = spots(S), from = was;
  for (let i = 0; i < END; i++) {
    const k = i < CHANGE ? 0 : 1, sty = S.sty(0); if (i === SETTLE || i === CHANGE) from = spots(S);
    for (const f of S.mates(foe)) f.cool = 9; me.rub.poise = 1;      // nobody goes in for the ball, and no shoulder moves him off it
    Object.assign(me, { think: 9, trickCd: 9, juke: 0 }); S.step(DT, [idle, idle]); S.events.length = 0;
    if (S.sty(0) !== S.sty(1)) R.even = false; if (S.sty(0) !== sty) R.changes.push(i);
    if (S.phase !== 'play' || S.ball.owner !== me) return R;
    for (const p of S.ps) { if (p === me) continue; const l = far(p, was.men[p.id]); from.top[p.id] = Math.max(from.top[p.id], l / DT); R.jump = Math.max(R.jump, l); if (Math.abs(i - CHANGE) < 6) R.atChange = Math.max(R.atChange, l); }
    x += pace * d * DT; Object.assign(me, { x, z, vx: pace * d, vz: 0 }); Object.assign(S.ball, { x: x + 0.5 * d, z }); was = spots(S);
    if (i < SETTLE) continue;
    if (i % 10 === 9) {
      const near = S.mates(foe).filter((q) => q.idx && !S.who(q)).map((q) => far(q, me)).sort((a, b) => a - b);      // the man of the person who defends stands still: the others have to help him
      if (men.some((q) => reachable(S, me, q))) R.seen.open[k] += 1 / LOOKS; if (near[0] < 6) R.seen.shut[k] += 1 / LOOKS; if (near[1] < 12) R.seen.cover[k] += 1 / LOOKS;
      for (const p of S.ps) R.log.push(p.x, p.z);
    }
    if (i === CHANGE - 1 || i === END - 1) for (const p of men) { // what his own legs have made of it, not what the ball has
      const q = from.men[p.id], now = far(p, S.ball); if (now < 20 && far(q, from.ball) - now > 2 && far(q, S.ball) - now > 2) R.seen.came[k] = 1;
      if ((p.x - S.ball.x) * d > 2 && (p.x - q.x - S.ball.x + from.ball.x) * d > 2 && from.top[p.id] > 5) R.seen.went[k] = 1;
    }
  }
  R.done = true; return R;
}

/** the two people get the same attacks; next to the computer every club has half of the changes */
const SCENES = KINDS.flatMap((kind) => TEAMS.flatMap((_, club) => [1, 2].flatMap((half) => [1, 2, 3, 4].map((spell): Scene => ({ ...kind, club, half, spell, seed: 8 * club + 4 * (half - 1) + spell - 1 }))))).filter((c) => c.people === 'versus' || (c.club + c.spell) % 2 === 0);
head(`2. ATAKLAR  ${SCENES.length} atak, değişimden önce ve sonra ${((CHANGE - SETTLE) * DT).toFixed(1)}'er saniye`);
{
  const runs = SCENES.map(play), done = runs.filter((r) => r.done), of = (kind: Kind) => done.filter((r) => r.c.name === kind.name), kinds = (f: (r: (typeof runs)[number]) => unknown) => new Set(done.map(f)).size;
  const share = (L: typeof runs, s: Sign, k: 0 | 1) => mean(L.map((r) => r.seen[s][k])), show = (v: number) => v.toFixed(2);
  console.log('  ' + 'önce → sonra'.padEnd(28) + KINDS.map((q) => q.name.padStart(16)).join(''));
  for (const s of ALL) console.log('  ' + SIGNS[s][0].padEnd(28) + KINDS.map((q) => `${show(share(of(q), s, 0))} → ${show(share(of(q), s, 1))}`.padStart(16)).join(''));

  check('ataklar yarıda kalmadı', KINDS.every((q) => of(q).length >= 0.8 * SCENES.filter((c) => c.name === q.name).length), KINDS.map((q) => `${q.name} ${of(q).length}`).join(', '));
  const cover = [kinds((r) => `${r.c.club} ${r.c.side}`), kinds((r) => `${r.c.half} ${r.c.spell}`), kinds((r) => `${r.d} ${r.c.side}`), kinds((r) => r.style)];
  check('her kulüp iki tarafta da topla oynadı; bütün geçişler, iki kale ve bütün taktikler görüldü', cover.join() === [2 * N, 8, 4, STYLES.length].join(), `${N} kulüp, ${cover[1]} geçiş, ${cover[3]} taktik`);
  const late = done.filter((r) => !r.even || r.changes.length !== 1 || Math.abs(r.changes[0] - CHANGE) > 1); check('taktik iki tarafta aynı adımda, bir kez değişir', !late.length, late.slice(0, 3).map((r) => say(r.c)).join('; '));
  const top = runs.reduce((a, b) => (b.jump > a.jump ? b : a)); check('kimse ışınlanmaz', top.jump <= JUMP, `bir adımda en çok ${top.jump.toFixed(3)} m, geçiş anında ${Math.max(...runs.map((r) => r.atChange)).toFixed(3)} m, sınır ${JUMP}; ${say(top.c)}`);
  for (const s of ALL) {
    const [name, least] = SIGNS[s], low = Math.min(...KINDS.flatMap((q) => [share(of(q), s, 0), share(of(q), s, 1)])), before = share(done, s, 0), after = share(done, s, 1);
    check(`${name}: herkeste, önce de sonra da`, low >= least && after >= before / 2, `en düşük ${show(low)}, en az ${least}; hepsi ${show(before)} → ${show(after)}`);
  }
  const both = (s: Sign) => KINDS.slice(0, 2).map((q) => (share(of(q), s, 0) + share(of(q), s, 1)) / 2), uneven = ALL.filter((s) => { const [a, b] = both(s); return Math.abs(a - b) > 0.15; });
  check('karşılıklı iki kişiye aynı destek', !uneven.length, `${ALL.map((s) => both(s).map(show).join('/')).join(', ')}; fark en çok 0.15`);
}

// ------------------------------------------------------------------ 3. the clubs
head(`3. KULÜPLER  aynı atak, topla sırayla ${N} kulüp`);
for (const [k, kind] of KINDS.entries()) {
  const c = SCENES.find((q) => q.name === kind.name && q.half === 1 + (k % 2) && q.spell === k + 1)!, all = TEAMS.map((_, club) => play({ ...c, club })), logs = all.map((r) => r.log.join()), other = all.filter((_, i) => logs[i] !== logs[0]);
  check(`top ${kind.name}: 22 adam da aynı yerlerden geçer`, !other.length && all[0].log.length > 0, other.map((r) => say(r.c)).join('; ') || `${45 * (c.half - 1) + SPELL * c.spell}. dakika`);
}

console.log(`\n${bad ? `${bad} HATA` : 'HEPSİ GEÇTİ'}  (${((Date.now() - T0) / 1000).toFixed(1)} s)`); process.exitCode = bad ? 1 : 0;
