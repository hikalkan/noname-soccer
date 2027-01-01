// node tools/lastcorner.ts [scenes] [matches] - the last corner of a match that is one goal short: the keeper goes up for it (src/game/lastcorner.ts)
// 1. when he goes and when he stays: period, score, clock, restart, side, end, who plays  2. real corners from the flag to the end of the move, by the computer and with the real buttons, with the rule and without it from the same picture
// 2b. the time runs out with the cross in the air: nobody whistles before the keeper it is for has got to it
// 3. the empty goal: from the moment a rival has the ball, with so many seconds left, what becomes of every shot at it; the computer's man and a person; and the keeper's way home  3b. scenes worth a look, with the buttons that go with them  4. whole matches: how often it happens, and that nothing else has changed
// Limits are written here on purpose, not imported from the game. The exit code is 1 when one of them is broken.
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type BtnName, type Input, type Pl, type SetKind } from '../src/game/types.ts';
import { digest } from '../src/net/frames.ts';

const SCENES = +(process.argv[2] ?? 48), MATCHES = +(process.argv[3] ?? 24), DT = 1 / 60, IDLE = newInput(), hyp = Math.hypot, T0 = Date.now(), SIDES: readonly Side[] = [0, 1], LEVELS = [0.55, 0.76, 0.95];
let bad = 0; const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? '✓' : '✗ HATA'} ${name.padEnd(70)} ${note}`); }, head = (text: string) => console.log(`\n${text}  [${((Date.now() - T0) / 1000).toFixed(0)} s]`);
const count = <T>(a: readonly T[], f: (x: T) => unknown) => a.reduce((n, x) => n + (f(x) ? 1 : 0), 0), mid = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0, top = (a: number[]) => a.reduce((x, y) => Math.max(x, y), 0);
/** (x, z) is in the area side t defends */
const area = (S: Sim, t: Side, { x, z }: { x: number; z: number }) => Math.abs(x + S.dir[t] * F.HX) < F.BOXX && Math.abs(z) < F.BOXZ, home = (S: Sim, p: Pl) => area(S, p.team, p);
/** What this keeper does with his hands where he may not, '' = nothing. The ball counts, not his boots: with it in his arms it has to be in his own area, and when he goes for it so has the place where his hands get to it, in vain or not.
 *  His trunk and his boot he may put in its way anywhere, like everybody. Only a keeper who is up there as one more man does not throw himself about at all */
function handles(S: Sim, g: Pl): string {
  const v = g.save, kind = v?.kind ?? g.state; if (g.state === 'hold' || S.inHands(g)) return area(S, g.team, S.ball) ? '' : kind;
  return g.state === 'dive' && (S.raid.plays(g) || (!!v && kind !== 'block' && kind !== 'leg' && !area(S, g.team, v))) ? kind : '';
}
/** the same match as if there were no such rule */
const without = (S: Sim) => { S.raid.joins = () => null; };
/** the same match once more from this picture on, down to its dice */
function twin(s: Sim): Sim {
  const seen = new Map<object, object>(), copy = (v: any): any => {
    if (typeof v !== 'object' || v === null) return v; const had = seen.get(v); if (had) return had; if (ArrayBuffer.isView(v)) { const c = (v as Float64Array).slice(); seen.set(v, c); return c; }
    if (v instanceof Map) { const c = new Map(); seen.set(v, c); for (const [a, b] of v) c.set(copy(a), copy(b)); return c; } if (v instanceof Set) { const c = new Set(); seen.set(v, c); for (const a of v) c.add(copy(a)); return c; }
    const c = Array.isArray(v) ? [] : Object.create(Object.getPrototypeOf(v)); seen.set(v, c); for (const k of Object.keys(v)) c[k] = copy(v[k]); return c;
  }; return copy(s);
}
/** so many seconds are left to play. null = the board with the added time is not up yet */
const clock = (S: any, left: number | null) => { S.addT = left === null ? -1 : 12; S.time = left === null ? S.len - 3 : S.len + 12 - left; };

/** who sits at the keys: nobody, somebody of the side that has the corner, of the other one, or two against each other */
type Who = 'bilgisayar' | 'atan' | 'savunan' | 'karşılıklı';
interface Scene { by: Side; end?: 1 | -1; flag?: 1 | -1; period?: number; lead?: number; left: number | null; kind?: SetKind; who?: Who; seed: number; level?: number }
/** open play, and the referee gives it: everything after that is the match itself */
function stage({ by, end = 1, flag = 1, period = 2, lead = -1, left, kind = 'corner', who = 'bilgisayar', seed, level = 0.76 }: Scene): Sim {
  const person = who === 'atan' ? by : ((1 - by) as Side), S = new Sim({ half: 110, difficulty: level, seed, human: who !== 'bilgisayar', draw: true, seats: who === 'karşılıklı' ? [0, 1] : [person] }, [0.8, 0.8]), gx = end * F.HX;
  S.dir = by ? [-end, end] : [end, -end]; S.period = period; S.score = by ? [3, 3 + lead] : [3 + lead, 3]; S.lastMinute = true; S.set = null; S.setPhase('play'); clock(S, left);
  for (const p of S.ps) { S.resetPl(p); [p.x, p.z] = S.anchor(p, gx * 0.8, flag * 20, p.team === by); }
  S.dead(kind, by, kind === 'goalkick' ? -gx * 0.89 : kind === 'corner' ? gx - end * 0.35 : gx * 0.6, flag * (kind === 'corner' ? F.HZ - 0.35 : kind === 'throwin' ? F.HZ : kind === 'goalkick' ? 3.6 : 8), kind === 'freekick' ? 'foul' : ''); S.events.length = 0; return S;
}
const press = (I: Input, k: BtnName, down: boolean) => { const b = I[k]; b.pressed = down && !b.down; b.released = !down && b.down; b.t = down ? b.t + DT : 0; b.down = down; };

// ------------------------------------------------------------------ 1. when
console.log('1. Kaleci ne zaman çıkar');
{
  /** he stands in front of their goal when everybody has found his place */
  const goes = (c: Scene) => { const S = stage(c); for (let i = 0; i < 200 && S.phase === 'dead'; i++) S.step(DT, IDLE); const g = S.gk(c.by), other = S.gk(1 - c.by); return { up: S.phase === 'setpiece' && !home(S, g) && g.x * S.dir[c.by] > 20, other: home(S, other), S }; };
  let n = 0; const wrong: string[] = []; for (const period of [1, 2, 3, 4]) for (const lead of [-2, -1, 0, 1]) for (const left of [null, 30, 11, 9, 2]) for (const by of SIDES) for (const end of [1, -1] as const) {
    const want = (period === 2 || period === 4) && lead === -1 && left !== null && left < 10, r = goes({ by, end, flag: (n % 3 ? 1 : -1), period, lead, left, seed: 40 + n }); n++; if (r.up !== want || !r.other) wrong.push(`devre ${period} fark ${lead} kalan ${left} takım ${by}`);
  }
  ok('yalnız son devre, bir fark, tabela kalkmış, on saniyeden az', !wrong.length, `${n} korner${wrong.length ? `: ${wrong.slice(0, 3).join(' | ')}` : ''}`);
  const others = (['freekick', 'throwin', 'goalkick', 'penalty', 'drop'] as const).flatMap((kind) => SIDES.map((by) => goes({ by, left: 5, kind, seed: 7 }))); ok('öteki duran toplarda yerinde', others.every((r) => !r.up && !r.S.raid.man), `${others.length} duran top`);
  const seats = (['bilgisayar', 'atan', 'savunan', 'karşılıklı'] as const).flatMap((who) => SIDES.flatMap((by) => ([1, -1] as const).map((end) => goes({ by, end, left: 5, who, seed: 9 })))); ok('kim oynarsa oynasın, iki takım, iki kale', seats.every((r) => r.up && r.other), `${seats.length} korner`);
}

// ------------------------------------------------------------------ 2. the corner
/** what a person does with the ball at the flag, and from there on: the arrow, the cross, and D in good time. The rival goes for the goal and shoots as soon as the button does */
interface Plan { hold: number; back: boolean; late: number; post: number; /** the rival's keeper sends a ball he has caught up the pitch at once, he does not run with it */ punts?: boolean }
type Fate = 'gol' | 'dışarı' | 'direk' | 'savunmacı' | 'dönen kaleci' | 'düdük' | 'sürüyor';
interface Try { from: number; left: number; person: boolean; fate: Fate; /** the keeper was so far from his goal, m */ keeper: number }
interface Told { up: boolean; /** whom the cross was for, and who got to it first */ to: Pl | null; first: string; /** the keeper has got his head or his boot to it, and it was a shot */ met: boolean; shot: boolean; how: string; shots: number; goal: Side | -1; by: Pl | null; /** seconds left when a rival first had it at his foot, below 0 = never */ lost: number; tries: Try[]; /** seconds he needed to get home, -1 = he did not before the whistle */ back: number; jump: number; /** what one of the two keepers did with his hands outside his area, see `handles` */ hands: string[]; /** a keeper counted as a man of the field who is none: the other one, or he himself at home or with the ball at a rival's foot */ mixed: boolean; /** so far from his own line he was when the corner was struck, m */ from: number;
  /** the time ran out with the cross on its way to him: the picture of that moment */ sky: Sim | null; /** after that he has still got to it */ after: boolean; /** the whistle came while the ball was on its way to him, and nobody would have been there before him */ cut: boolean; t: number; end: string; pic: Sim | null }
function play(S: Sim, by: Side, who: Who, P: Plan = { hold: 14, back: true, late: 0.28, post: 1 }, most = 1500): Told {
  const g = S.gk(by), r: Told = { up: S.raid.man === g, to: null, first: '-', met: false, shot: false, how: '', shots: 0, goal: -1, by: null, lost: -1, tries: [], back: -1, jump: 0, hands: [], mixed: false, from: -1, sky: null, after: false, cut: false, t: 0, end: '', pic: null }, foe = (1 - by) as Side, K = [g, S.gk(foe)], I = S.people.all.map(() => newInput()), d = S.dir[by], sg = Math.sign(S.set?.z ?? S.ball.z) || 1; let waited = 0, kicked = !S.set, left = 0, was = K.map(({ x, z }) => ({ x, z })), live: Try | null = null;
  const settle = (f: Fate) => { if (live && live.fate === 'sürüyor') live.fate = f; };
  for (let i = 0; i < most; i++) {
    const s = S.set, b = S.ball, ready = S.phase === 'setpiece' && !!s?.ready; S.people.all.forEach((c, j) => {
      const q = I[j], p = c.man, own = b.owner === p; if (who === 'bilgisayar') return; q.mx = q.mz = 0; q.sprint = false; if (c.team === by) {
        if (ready && !kicked) { waited++; q.mx = P.back ? -d : 0; press(q, 'lob', waited >= 30 && waited < 30 + P.hold); return; } press(q, 'lob', false);
        q.mz = P.post; press(q, 'shoot', q.shoot.down ? q.shoot.t < (own ? 0.3 : 0.12) : (c.cue >= 0 && c.cue < P.late) || (own && hyp(d * F.HX - p.x, p.z) < 21 && p.ownT > 0.15)); if (own) q.mx = d * 0.5;
      } else { // he runs for the empty goal and shoots as soon as he likes
        const far = hyp(S.goalX(c.team) - p.x, p.z), at = 26 + (P.hold % 5) * 4.5; q.sprint = true; if (own) { q.mx = S.dir[c.team]; q.mz = -p.z / 40; } else if (kicked && !b.owner) { q.mx = Math.sign(b.x - p.x); q.mz = Math.sign(b.z - p.z); } press(q, 'shoot', q.shoot.down ? q.shoot.t < 0.36 : own && (p.state === 'hold' ? !!P.punts : far < at && p.state === 'move'));
      }
    });
    const blink = S.phase === 'dead', was0 = S.left, had = b.owner; S.step(DT, I.length > 1 ? I : I[0]); if (S.phase === 'setpiece' && S.raid.man === g) r.up = true; if (kicked && S.phase === 'play') r.t += DT;
    K.forEach((q, j) => { if (!blink || S.phase === 'dead') r.jump = Math.max(r.jump, hyp(q.x - was[j].x, q.z - was[j].z)); was[j] = { x: q.x, z: q.z }; const how = handles(S, q); if (how && !r.hands.includes(how)) r.hands.push(how); });
    if (S.raid.plays(K[1]) || (S.raid.plays(g) && (S.raid.man !== g || had?.team === foe || g.x * d < 0))) r.mixed = true; if (!r.sky && kicked && S.phase === 'play' && S.left < DT * 1.5 /* a step before it is decided whether it goes on: a step after it there would only be those that do */ && !b.owner && b.target === g) r.sky = twin(S);
    for (const e of S.events.splice(0)) {
      if (e.e === 'kick') {
        if (!kicked && e.p.team === by) { kicked = true; r.to = b.target; r.from = g.x * d + F.HX; continue; } if (e.p === g && !home(S, g)) { r.met = true; r.after ||= !!r.sky; if (b.shot?.by === g) { r.shot = true; r.how = e.kind; } } if (b.shot?.by === e.p && e.p.team === by) r.shots++;
        if (b.shot?.by === e.p && e.p.team === foe && S.raid.open(e.p)) { settle('sürüyor'); live = { from: b.shot.dist, left: was0, person: !!S.who(e.p), fate: 'sürüyor', keeper: hyp(g.x + S.dir[by] * F.HX, g.z) }; r.tries.push(live); }
      }
      if (e.e === 'goal') { r.goal = e.team; r.by = e.by; if (e.team === foe) settle('gol'); } if (e.e === 'post') settle('direk'); if (e.e === 'save' && e.gk === g) settle('dönen kaleci'); if (e.e === 'block' && e.p.team === by) settle(e.p === g ? 'dönen kaleci' : 'savunmacı');
    }
    if (!kicked) continue; if (r.first === '-' && r.t > 0.05 && (b.owner || S.sinceKick < DT * 1.5) && hyp(b.x - d * F.HX, b.z - sg * F.HZ) > 3) { const p = b.owner ?? b.last!; r.first = p === g ? 'çıkan kaleci' : p.team === by ? 'biz' : p.idx ? 'rakip' : 'rakip kaleci'; }
    if (b.owner?.team === foe && r.lost < 0 && S.phase === 'play') { r.lost = S.left; left = r.t; r.pic = twin(S); } if (r.back < 0 && r.up && left && !S.raid.man && S.phase === 'play' && home(S, g)) r.back = r.t - left;
    if (live && live.fate === 'sürüyor' && b.owner) settle(b.owner === g ? 'dönen kaleci' : 'dışarı'); if (S.phase === 'full' || S.phase === 'half') { const T = S.etaBall(g); r.cut = !b.owner && b.target === g && T <= 2.6 && S.ps.every((q) => q.team === by || q.off || S.etaBall(q) >= T - 0.3); settle('düdük'); }
    if (S.phase !== 'play') { if (S.phase === 'dead') settle('dışarı'); r.end = S.phase === 'dead' ? `${S.set!.kind} ${S.set!.team === by ? 'biz' : 'rakip'}` : S.phase; break; }
  } return r;
}
const list = (a: string[]) => { const m = new Map<string, number>(); for (const k of a) m.set(k, (m.get(k) ?? 0) + 1); return [...m].sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k} ${n}`).join(', '); };
const scene = (n: number, who: Who, left: number): Scene => ({ by: (n % 2) as Side, end: (n >> 1) % 2 ? -1 : 1, flag: (n >> 2) % 2 ? -1 : 1, period: n % 5 ? 2 : 4, left, who, seed: 9100 + n * 37, level: LEVELS[n % 3] }), plan = (n: number, back = true): Plan => ({ hold: 6 + (n * 5) % 30, back, late: 0.2 + (n % 4) * 0.04, post: n % 3 ? 1 : -1 });
head(`2. Kornerin kendisi (her satır ${SCENES} korner, aynı tohumla kuralsız eşi yanında)`);
const ALL: Told[] = [], PICS: { S: Sim; by: Side; n: number }[] = [];
{
  const LEFT = [2.5, 5, 7.5, 9.8], run = (who: Who, back: boolean, off: boolean) => Array.from({ length: SCENES }, (_, n) => { const c = scene(n, who, LEFT[(n >> 1) % 4]), S = stage(c); if (off) without(S); return { by: c.by, r: play(S, c.by, who, plan(n, back)) }; });
  for (const [name, who, back] of [['bilgisayar kullanıyor', 'bilgisayar', true], ['A + geri ok, sonra D', 'atan', true], ['A oksuz, sonra D', 'atan', false], ['karşılıklı, A + geri', 'karşılıklı', true]] as const) {
    const A = run(who, back, false), O = run(who, back, true); ALL.push(...A.map((x) => x.r)); A.forEach((x, n) => { if (x.r.pic) PICS.push({ S: x.r.pic, by: x.by, n }); }); const f = (a: typeof A, k: (r: Told, by: Side) => unknown) => count(a, (x) => k(x.r, x.by));
    console.log(`  ${name.padEnd(22)} orta kaleciye ${f(A, (r) => r.to && !r.to.idx)}, topa değen kaleci ${f(A, (r) => r.met)}, şutu ${f(A, (r) => r.shot)}, golü ${f(A, (r, by) => r.goal === by && r.by && !r.by.idx)} | takımın şutu ${f(O, (r) => r.shots)} → ${f(A, (r) => r.shots)}, golü ${f(O, (r, by) => r.goal === by)} → ${f(A, (r, by) => r.goal === by)}, yediği ${f(O, (r, by) => r.goal === 1 - by)} → ${f(A, (r, by) => r.goal === 1 - by)}\n  ${''.padEnd(22)} ilk değen: ${list(A.map((x) => x.r.first))} (kuralsız: ${list(O.map((x) => x.r.first))}) | biter: ${list(A.map((x) => x.r.end))}`);
  }
  console.log(`  top rakibin ayağına geçince: ${count(ALL, (r) => r.lost >= 0)}/${ALL.length}, o an kalan orta ${mid(ALL.filter((r) => r.lost >= 0).map((r) => r.lost)).toFixed(1)} s | boş kaleye şut ${ALL.flatMap((r) => r.tries).length}: ${list(ALL.flatMap((r) => r.tries.map((x) => x.fate)))}`);
  ok('her biri için kaleci çıktı', ALL.every((r) => r.up), `${ALL.length}`); ok('kaleci topa gerçekten değiyor', count(ALL, (r) => r.met) > ALL.length * 0.08, `${count(ALL, (r) => r.met)}, şut ${count(ALL, (r) => r.shot)}: ${list(ALL.filter((r) => r.shot).map((r) => r.how))}`);
  ok('orada elini kullanmıyor', ALL.every((r) => !r.hands.length)); ok('sıçrama yok: adımda en çok 0.24 m', ALL.every((r) => r.jump < 0.24), `${top(ALL.map((r) => r.jump)).toFixed(3)} m`); ok('garanti yok: kornerlerin üçte birinden azı gol', count(ALL, (r) => r.goal >= 0) < ALL.length / 3, `${count(ALL, (r) => r.goal >= 0)}/${ALL.length}`);
  ok('iki kaleci de sahaya karışmıyor: yalnız çıkan, yalnız yukarıdayken', ALL.every((r) => !r.mixed)); ok('düdük top ona yoldayken çalmıyor', ALL.every((r) => !r.cut), `${count(ALL, (r) => r.cut)}/${ALL.length}`);
}

// ------------------------------------------------------------------ 2b. the time runs out with the cross in the air
head('2b. Süre orta havadayken doluyor');
{
  const LATE = [0.2, 0.5, 0.8, 1.1], R = (['atan', 'karşılıklı', 'bilgisayar'] as const).flatMap((who) => Array.from({ length: SCENES }, (_, n) => { const c = scene(n, who, LATE[(n >> 1) % 4]); return { c, who, n, r: play(stage(c), c.by, who, plan(n)) }; })), up = R.filter((x) => x.r.sky);
  console.log(`  ${R.length} korner, süre dolduğunda orta çıkan kaleciye yolda: ${up.length} | ona rağmen değdiği ${count(up, (x) => x.r.after)}, golü ${count(up, (x) => x.r.goal === x.c.by && x.r.by?.idx === 0)} | biter: ${list(up.map((x) => x.r.end))}`);
  ok('çıkan kaleciye düdük, top ona yoldayken çalmıyor', up.length > SCENES && R.every((x) => !x.r.cut), `${count(R, (x) => x.r.cut)}/${up.length}`); ok('son topa süre dolduktan sonra da değebiliyor', count(up, (x) => x.r.after) > up.length * 0.2, `${count(up, (x) => x.r.after)}/${up.length}`);
  ok('orada eli yok, sıçrama yok, öteki kaleciyle karışmıyor', R.every((x) => !x.r.hands.length && !x.r.mixed && x.r.jump < 0.24), `${top(R.map((x) => x.r.jump)).toFixed(3)} m`);
  // the same pictures before he has gone up for it, with his team-mates back at the halfway line: nobody but him can get to it, and the whistle has to wait for him alone. And as if he were a keeper like any other who happens to stand there: then nobody waits, and he does not head it
  const alone = (x: (typeof up)[number], keeper: boolean) => { const S = twin(x.r.sky!), d = S.dir[x.c.by]; for (const p of S.mates(x.c.by)) if (p.idx) { S.resetPl(p); p.x = -d * 5; } if (keeper) S.raid.man = null; return play(S, x.c.by, x.who, plan(x.n)); }, L = up.filter((x) => x.r.sky!.gk(x.c.by).state === 'move'), his = L.map((x) => alone(x, false)), none = L.map((x) => alone(x, true));
  ok('yalnız o yetişebiliyorken de düdük onu bekliyor', his.every((r) => !r.cut) && count(his, (r) => r.met) > his.length * 0.2, `${his.length} resim, erken düdük ${count(his, (r) => r.cut)}, değdiği ${count(his, (r) => r.met)}`); ok('sıradan bir kaleci olsa son top onun sayılmazdı', none.every((r) => !r.met && !r.mixed), `${none.length} resim, değdiği ${count(none, (r) => r.met)}`);
}

// ------------------------------------------------------------------ 3. the empty goal
head(`3. Boş kale: top rakibin ayağına geçtiği andan, ${PICS.length} gerçek sahne`);
{
  const T: Try[] = []; for (const left of [3, 5, 7, 12]) for (const off of [false, true]) {
    const R = PICS.map(({ S, by, n }) => { const c = twin(S); clock(c, left); if (off) { c.raid.man = null; const g = c.gk(by); c.resetPl(g); /* he stands there, without the sprint and the header he had up there */ g.x = -c.dir[by] * F.HX * 0.96; g.z = 0; } return { by, r: play(c, by, c.cfg.human ? (c.people.all.length > 1 ? 'karşılıklı' : 'atan') : 'bilgisayar', plan(n), 1500) }; }), tries = R.flatMap((x) => x.r.tries); if (!off && left < 10) T.push(...tries); /* with twelve nobody would have gone up: that row only shows a longer way home */
    console.log(`  ${String(left).padStart(2)} s kala, kaleci ${off ? 'evinde ' : 'yukarıda'} | yenen gol ${count(R, (x) => x.r.goal === 1 - x.by)}/${R.length}${off ? '' : ` | boş kaleye şut ${tries.length}: ${list(tries.map((x) => x.fate)) || '-'} | uzaklık orta ${mid(tries.map((x) => x.from)).toFixed(0)} en çok ${top(tries.map((x) => x.from)).toFixed(0)} m | eve dönen kaleci ${count(R, (x) => x.r.back >= 0)}, orta ${mid(R.filter((x) => x.r.back >= 0).map((x) => x.r.back)).toFixed(1)} s`}`);
    const hands = R.flatMap((x) => x.r.hands), jump = top(R.map((x) => x.r.jump)), mixed = count(R, (x) => x.r.mixed); ok(`  ${off ? 'evdeki' : 'dönen'} kaleci: alan dışında el yok, sıçrama yok, kaleci kaleci kalıyor`, !hands.length && jump < 0.24 && !mixed, `${jump.toFixed(3)} m${hands.length ? `, ${list(hands)}` : ''}${mixed ? `, karışan ${mixed}` : ''}`);
  }
  for (const person of [false, true]) { const a = T.filter((x) => x.person === person); console.log(`  ${person ? 'insan' : 'bilgisayar'}: ${a.length} şut | ${list(a.map((x) => x.fate)) || '-'}`); }
  ok('risk gerçek: boş kaleye şut da gol de geliyor', count(T, (x) => x.fate === 'gol') > 2 && T.length > 8, `${T.length} şut, ${count(T, (x) => x.fate === 'gol')} gol`); ok('ama bedava değil', count(T, (x) => x.fate !== 'gol') > 0);
  // twelve seconds left when the corner is given: there is no such rule, he is at home from the first moment on, and it is the match it would have been without it
  const early = Array.from({ length: SCENES }, (_, n) => { const who = (['bilgisayar', 'atan', 'savunan', 'karşılıklı'] as const)[n % 4], c = scene(n >> 2, who, 12), a = stage(c), b = stage(c); without(b); const r = play(a, c.by, who, plan(n)); play(b, c.by, who, plan(n)); return { r, same: digest(a) === digest(b) && !a.raid.man }; });
  ok('12 s kala verilen kornerde kural uyuyor: kaleci baştan evinde', early.every(({ r }) => !r.up && !r.mixed && r.from >= 0 && r.from < F.BOXX),`${early.length} korner, çizgisinden en çok ${top(early.map(({ r }) => r.from)).toFixed(1)} m`); ok('ve maç kuralsız eşiyle aynı', early.every((x) => x.same), `${count(early, (x) => x.same)}/${early.length}`);
  // on his own legs until he is there, whatever the ball does meanwhile, throw-ins included. Only a goal, or the blink of another restart, may get in between
  const ways = PICS.map(({ S: pic, by }) => {
    const S = twin(pic), g = S.gk(by); clock(S, 40); let t = 0, jump = 0, end = ''; while (!end && t < 20) { const cut = S.phase === 'dead' && S.set?.kind !== 'throwin', { x, z } = g; S.step(DT, IDLE); S.events.length = 0; t += DT; if (cut && S.phase === 'setpiece') end = 'duran top'; else { jump = Math.max(jump, hyp(g.x - x, g.z - z)); if (S.phase === 'goal') end = 'gol'; else if (home(S, g) && !S.raid.man) end = 'evinde'; } } return { t, jump, end: end || 'yolda kaldı' };
  }), ran = ways.filter((w) => w.end === 'evinde');
  ok('dönen kaleci kendi ayağıyla kalesine varıyor', ways.every((w) => w.end !== 'yolda kaldı' && w.jump < 0.24) && ran.length > ways.length / 2 && top(ran.map((w) => w.t)) < 13, `${list(ways.map((w) => w.end))} | orta ${mid(ran.map((w) => w.t)).toFixed(1)}, en geç ${top(ran.map((w) => w.t)).toFixed(1)} s`);
}

// ------------------------------------------------------------------ 3b. what is worth looking at: one person, side 0, in the scenes of `stage`
head('3b. İzlemelik: tek kişi, takım 0');
{
  const film = (who: 'atan' | 'savunan', LEFT: number[]) => Array.from({ length: SCENES * 2 }, (_, n) => { const c: Scene = { ...scene(n, who, LEFT[n % LEFT.length]), by: who === 'atan' ? 0 : 1 }, P = { ...plan(n), punts: true }, r = play(stage(c), c.by, who, P); return { c, P, r }; }), at = ({ c, P }: { c: Scene; P: Plan }) => `tohum ${c.seed}, zorluk ${c.level}, ${c.end! > 0 ? 'sağ' : 'sol'} kale, ${c.flag! > 0 ? 'yakın' : 'uzak'} bayrak, ${c.period === 4 ? 'uzatma, ' : ''}${c.left} s kala`;
  const far = (x: { r: Told }) => top(x.r.tries.filter((t) => t.fate === 'gol').map((t) => t.from)), heads = film('atan', [1.1, 2.5, 5, 7.5, 9.8]), runs = film('savunan', [8, 9, 9.8]), G = heads.filter((x) => x.r.goal === 0 && x.r.by?.idx === 0).sort((a, b) => a.c.left! - b.c.left!), E = runs.filter((x) => x.r.goal === 0 && far(x)).sort((a, b) => far(b) - far(a)), L = heads.filter((x) => x.r.goal === 1 && far(x)).sort((a, b) => far(b) - far(a));
  console.log(`  kaleci kafası gol: ${G.length}/${heads.length}, savunurken boş kaleye gol: ${E.length}/${runs.length} (şut ${count(runs, (x) => x.r.tries.some((t) => t.person))}), atarken boş kaleye yenen: ${L.length}/${heads.length}`);
  for (const x of G.slice(0, 2)) console.log(`    kafa  | ${at(x)} | A ${(x.P.hold / 60).toFixed(2)} s + geri ok, top gelmeden ${x.P.late.toFixed(2)} s önce D 0.12 s + ${x.P.post > 0 ? 'aşağı' : 'yukarı'} ok | kornerden ${x.r.t.toFixed(1)} s sonra gol, ${x.r.how}`);
  for (const x of [...E, ...L].slice(0, 2)) { const t = x.r.tries.find((t) => t.fate === 'gol')!, mine = x.c.by === 1; console.log(`    kontra | ${at(x)} | ${mine ? 'korner rakibin, top' : `A ${(x.P.hold / 60).toFixed(2)} s + geri ok, top`} kalan ${x.r.lost.toFixed(1)} s'de ${mine ? 'sende, E + ileri ok, D 0.36 s' : 'rakipte'}: ${t.from.toFixed(0)} m'den gol, kalan ${t.left.toFixed(1)} s, kaleci kalesinden ${t.keeper.toFixed(0)} m uzakta`); }
  ok('orada da el, karışma, erken düdük yok', [...heads, ...runs].every(({ r }) => !r.hands.length && !r.mixed && !r.cut && r.jump < 0.24));
}

// ------------------------------------------------------------------ 4. the same scene twice, whole matches
head(`4. İki makine ve ${MATCHES} tam maç`);
{
  const same = count(Array.from({ length: 12 }, (_, n) => n), (n) => { const c = scene(n, n % 2 ? 'karşılıklı' : 'bilgisayar', 7.5), a = stage(c), b = stage(c); for (let i = 0; i < 900; i++) { a.step(DT, IDLE); b.step(DT, IDLE); if (digest(a) !== digest(b) || a.raid.man?.id !== b.raid.man?.id) return false; } return true; }); ok('aynı girdiyle iki makine her adımda aynı', same === 12, `${same}/12 korner, 900 adım`);
  let raids = 0, corners = 0, equal = 0, close = 0, till = 0; for (let m = 0; m < MATCHES; m++) {
    const make = () => { const S = new Sim({ half: 60, difficulty: LEVELS[m % 3], seed: 5600 + m, human: false, draw: m % 3 > 0, extra: m % 3 === 0 }, [0.8, 0.8]); S.setPhase('kickoff'); return S; }, a = make(), b = make(); without(b); let seen = false, good = true;
    for (let i = 0; i < 60000 && a.phase !== 'full' && !a.so; i++) {
      for (const S of seen ? [a] : [a, b]) { S.step(DT, IDLE); if (S === a) for (const e of S.events) if (e.e === 'set' && e.kind === 'corner') corners++; S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal((1 - S.lastGoal) as Side); if (S.phase === 'half') S.nextHalf(); }
      if (a.raid.man && !seen) { seen = true; raids++; } if (!seen) { till++; if (i % 10 === 0) good &&= digest(a) === digest(b); }
    } if (good) equal++; if (Math.abs(a.score[0] - a.score[1]) === 1) close++;
  }
  ok('kaleci çıkana kadar her maç kuralsız eşiyle aynı', equal === MATCHES, `${equal}/${MATCHES} maç, ${till} adım`); ok('nadir: beş maçta birden seyrek', raids <= MATCHES / 5, `${MATCHES} maçta ${raids} kez, ${corners} korner, ${close} maç bir farkla bitti`);
}
console.log(`${bad ? `\n${bad} HATA` : '\nhepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
