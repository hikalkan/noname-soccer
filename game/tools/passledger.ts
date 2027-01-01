// node tools/passledger.ts - three who count the same passes, compared after every single step: the match itself (`Sim.stats`), the book of places and passes (territory.ts) and somebody who only watches.
// tools/territory.ts compares the first two at the whistle; this one says in which step they part, and over whom. The counters of the match alone, one kind of pass at a time: tools/passcount.ts
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Ledger } from '../src/game/ledger.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { Territory } from '../src/game/territory.ts';
import { BTNS, newInput, type BtnName, type KickPlan, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, SIDES = [0, 1] as const; let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); };

/** He goes by what everybody can see: who has struck it and for whom, whose it is now and who has touched it last. The whistle ends every pass, and the shoot-out has none */
class Witness {
  sent = [0, 0]; good = [0, 0]; /** what was struck for somebody, and how often */ kinds: Record<string, number> = {}; private open: Pl | null = null;
  private end(p: Pl | null) { const by = this.open; this.open = null; if (by && p && p !== by && p.team === by.team) this.good[by.team]++; }
  /** `plans` = what every man was about to do when the step began */
  step(S: Sim, plans: readonly (KickPlan | null)[]) {
    if (S.so) return; const b = S.ball;
    for (const e of S.events) if (e.e === 'kick') { this.end(e.p); if (e.kind !== 'pass' && e.kind !== 'through' && !plans[e.p.id]?.target) continue; this.open = e.p; this.sent[e.p.team]++; this.kinds[e.kind] = (this.kinds[e.kind] ?? 0) + 1; }
    if (this.open && (b.owner || b.last !== this.open)) this.end(b.owner); if (S.phase !== 'play') this.open = null;
  }
}
/** the men whose leg was on its way to a pass when the ball, knocked another way a moment before, hit it: that is a touch, only then is a pass `plain` */
const hit = (S: Sim, plans: readonly (KickPlan | null)[]) => S.events.flatMap((e) => { const k = e.e === 'touch' ? plans[e.p.id] : null; return e.e === 'touch' && k?.plain && k.done && (k.kind === 'pass' || k.kind === 'through') ? [e.p] : []; });

// ------------------------------------------------------------------ one ball
console.log('Bacağı pasa giderken rakip topu ayağından çeler');
/** A rival's boot sends the ball away at `pace`, `turn` radians off the way it was meant to go, two steps before he strikes it: by then it lies beside the place his boot goes to. What has become of the strike, and what the match and the book have counted */
function knocked(pace: number, turn: number) {
  const S = new Sim({ half: 600, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8]), ledger = new Ledger(), field = new Territory(), put = (p: Pl, x: number, z: number) => Object.assign(p, { x, z, off: false, face: Math.atan2(S.ball.x - x, S.ball.z - z) }), a = S.ps[9], mate = S.ps[10], foe = S.ps[19];
  S.set = null; S.setPhase('play'); for (const p of S.ps) { S.resetTo(p); p.off = true; p.think = 99; } for (const t of SIDES) put(S.gk(t), -S.dir[t] * (F.HX - 1), 0); put(a, 0, 0); put(mate, 12, 3); put(foe, 2, -2); S.putBall(0.4, 0); S.gain(a); S.startKick(a, 'pass', 0.3, 0, 0, mate); const k = a.kick!;
  for (let n = 0, gone = false; n < 120 && !k.done; n++) { if (!gone && a.t + 2 * DT >= k.at) { gone = true; foe.face = Math.atan2(mate.x, mate.z) + turn; S['winBall'](foe, pace, 0); } S.events.length = 0; S.step(DT, newInput()); ledger.step(S); field.step(S, ledger); }
  const how = S.events.find((e) => (e.e === 'kick' || e.e === 'touch') && e.p === a)?.e ?? 'air'; return { how, sent: S.stats.pass[0], book: field.all(field.sent, 0) };
}
{
  const all = [3, 5, 7, 9].flatMap((pace) => Array.from({ length: 8 }, (_, i) => ({ pace, i, ...knocked(pace, (i * Math.PI) / 4) }))), of = (how: string) => all.filter((q) => q.how === how), wrong = (L: typeof all, n: number) => L.filter((q) => q.sent !== n || q.book !== n), say = (L: typeof all) => L.map((q) => `${q.pace} m/s ${q.i * 45}°: ${q.sent}, defterde ${q.book}`).join(' | ');
  for (const [name, how, n] of [['top bacağına çarparsa pas değildir', 'touch', 0], ['yine de kendisi vurursa pastır', 'kick', 1]] as const) check(name, of(how).length > 0 && !wrong(of(how), n).length, say(wrong(of(how), n)) || `${of(how).length} / ${all.length}`);
}

// ------------------------------------------------------------------ whole matches
/** the buttons of tools/territory.ts, press for press: the same seed is the same match in both */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 30; constructor(seed: number) { this.R = new Rng(seed); }
  step(s: Sim, team: Side, p: Pl) {
    const { I, R } = this, b = s.ball, gx = s.goalX(team), own = b.owner === p, set = s.set?.taker === p, dg = Math.hypot(gx - p.x, p.z), press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 14; }; let x = own || set ? gx - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * 0.3 : b.z + b.vz * 0.25 - p.z; const l = Math.hypot(x, z) || 1; x /= l; z /= l; I.sprint = Math.sin(s.now + p.id) > -0.3;
    if (!this.key && --this.wait < 0) { if (set && s.phase !== 'play') press(s.set!.kind === 'corner' ? 'lob' : s.set!.kind === 'penalty' ? 'shoot' : 'pass', R.int(6, 28)); else if (own && dg < 22 && R.chance(0.1)) press('shoot', R.int(20, 34)); else if (own && R.chance(0.05)) press(R.pick(['pass', 'pass', 'through', 'lob']), R.int(4, 22)); else if (!own && b.owner && b.owner.team !== team && l < 5 && R.chance(0.08)) press(R.pick(['tackle', 'slide']), R.int(3, 30)); }
    I.mx = x; I.mz = z; if (--this.left < 0) this.key = ''; for (const k of BTNS) { const q = I[k], on = this.key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; } return I;
  }
}
const SEATS = { hand: [0], cpu: [0], versus: [0, 1], coop: [0, 0] } as const satisfies Record<string, readonly Side[]>;
const seen = { sent: 0, good: 0, ends: 0, extra: 0, so: 0, hits: [] as string[], kinds: new Map<string, number>() }, wrong = { match: [] as string[], book: [] as string[], time: [] as string[], so: [] as string[] };
/** a match of tools/territory.ts from kick-off to the last whistle. Of everything that goes wrong only the first step of each side is told: from then on the count is off anyway */
function watch(seed: number, who: keyof typeof SEATS, extra: boolean) {
  const seats = SEATS[who], S = new Sim({ half: 70, difficulty: [0.45, 0.76, 0.95, 0.62][seed % 4], seed, human: who !== 'cpu', style: STYLES[1 + (seed % 4)], extra, seats }, [0.8, 0.8]), hands = seats.map((_, i) => new Hand(seed * 7 + i + 1)), none = newInput(), ledger = new Ledger(), field = new Territory(), W = new Witness(), told = new Set<string>();
  const at = () => `${seed} ${S.minute.toFixed(0)}'`, count = () => [...S.stats.pass, ...S.stats.passOk].join(), tell = (L: string[], id: string, what: string) => { if (told.has(id)) return; told.add(id); L.push(`${at()} ${what} [${S.events.flatMap((e) => (e.e === 'kick' || e.e === 'touch' ? `${e.e} ${e.p.id}` : [])).join(', ')}]`); };
  S.setPhase('kickoff'); for (let n = 0; n < 60 * 4000 && S.phase !== 'full'; n++) {
    const plans = S.ps.map((p) => p.kick), before = count(); S.step(DT, who === 'cpu' ? none : S.people.all.map((c, i) => hands[i].step(S, c.team, c.man))); ledger.step(S); field.step(S, ledger); W.step(S, plans);
    for (const p of hit(S, plans)) seen.hits.push(`${at()} ${p.id}`); if (S.so && count() !== before) tell(wrong.so, 'so', 'seri penaltı');
    for (const t of SIDES) { const is = `${W.good[t]}/${W.sent[t]}`, match = `${S.stats.passOk[t]}/${S.stats.pass[t]}`, book = `${field.all(field.good, t)}/${field.all(field.sent, t)}`; if (match !== is) tell(wrong.match, `match${t}`, `takım ${t} ${match}, doğrusu ${is}`); if (book !== is) tell(wrong.book, `book${t}`, `takım ${t} ${book}, doğrusu ${is}`); }
    if (S.phase === 'half' || S.phase === 'full') { seen.ends++; for (const t of SIDES) { const sum = field.where(t).reduce((a, v) => a + v, 0); if (Math.abs(sum - S.stats.poss[t]) > 1e-6) tell(wrong.time, `time${t}`, `takım ${t} ${sum.toFixed(3)} / ${S.stats.poss[t].toFixed(3)} sn`); } }
    S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
  }
  if (S.phase !== 'full') wrong.match.push(`${seed} bitmedi`); seen.so += +!!S.so; seen.extra += +(S.period > 2); for (const t of SIDES) { seen.sent += W.sent[t]; seen.good += W.good[t]; } for (const [k, n] of Object.entries(W.kinds)) seen.kinds.set(k, (seen.kinds.get(k) ?? 0) + n);}

console.log('\nBütün maçlar, adım adım: maçın sayacı, defter ve seyirci');
for (const [seed, who, extra] of [[530008, 'versus', false], [530014, 'coop', false], [530024, 'coop', true] /* in these three it hits a leg */, [530013, 'versus', false] /* shoot-out */, [530021, 'hand', true], [530027, 'cpu', true] /* extra time */] as const) watch(seed, who, extra);
check('maçın saydığı pas ve isabet her adımda seyircininkiyle aynı', !wrong.match.length, wrong.match.join(' | ') || `${seen.good}/${seen.sent}, bacağa çarpan ${seen.hits.length}: ${seen.hits.join(', ')}`);
check('defterdeki de, hiçbir vuruş yanlışlıkla pas yazılmaz', !wrong.book.length, wrong.book.join(' | '));
check('topla oynama süresi her devrenin sonunda aynı', !wrong.time.length, wrong.time.join(' | ') || `${seen.ends} devre sonu`);
check('seri penaltılarda hiçbir pas sayılmaz', seen.so > 0 && !wrong.so.length, wrong.so.join(' | ') || `${seen.so} seri, ${seen.extra} uzatma`);
check('her çeşit pas görüldü, taç ve kalecinin eliyle verdiği de', ['pass', 'through', 'lob', 'cross', 'header', 'throwin', 'gkthrow'].every((k) => seen.kinds.has(k)), [...seen.kinds].map(([k, n]) => `${k} ${n}`).join(', '));

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
