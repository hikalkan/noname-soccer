// node tools/passcount.ts [matches] - the two pass counters of the match against somebody who only watches it. A pass is a ball played on purpose to one of his own, with foot, head or hands, or into space with
// the pass button. It has arrived when the first one who plays it is another man of his side: he stops it, sends it on or strikes it as it comes. A rival's touch, the whistle and the passer himself end it.
// The last column is what the match has been like: it has to be the same before and after a change that only counts
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { take } from '../src/game/keeper.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type KickPlan, type Pl } from '../src/game/types.ts';

const DT = 1 / 60; let bad = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}  (${info})`); };
const press = (I: Input, key: BtnName | '') => { for (const k of BTNS) { const q = I[k], on = k === key; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on && q.down ? q.t + DT : 0; q.down = on; } };
const count = (S: Sim, t = 0) => `${S.stats.passOk[t]}/${S.stats.pass[t]}`;

/** counts for himself, from what everybody can see: who strikes it and for whom, whose the ball is and who has touched it last */
class Witness {
  tried = [0, 0]; ok = [0, 0]; /** what was struck, and how often */ kinds: Record<string, number> = {}; private open: Pl | null = null; private plans: (KickPlan | null)[] = [];
  private S: Sim; constructor(S: Sim) { this.S = S; }
  private end(p: Pl | null) { const by = this.open; this.open = null; if (by && p && p !== by && p.team === by.team) this.ok[by.team]++; }
  step(I: Input) {
    const { S } = this, b = S.ball; this.plans = S.ps.map((p) => p.kick); S.step(DT, I); const seen = S.events.splice(0);
    for (const e of seen) if (e.e === 'kick') {
      this.end(e.p); const to = (e.p.kick ?? this.plans[e.p.id])?.target, meant = e.kind === 'pass' || e.kind === 'through' || (!!to && ['lob', 'cross', 'gkthrow', 'throwin', 'header'].includes(e.kind));
      if (meant) { this.open = e.p; this.tried[e.p.team]++; this.kinds[e.kind] = (this.kinds[e.kind] ?? 0) + 1; }
    }
    if (this.open && (b.owner || b.last !== this.open)) this.end(b.owner); if (S.phase !== 'play') this.open = null; return seen;
  }
}

// ------------------------------------------------------------------ one ball at a time
/** keepers in their goals, a defender deep on either side so that nobody is offside by chance, and whoever is put on. The computer plays all of them unless `human` */
function scene(human = false) {
  const S = new Sim({ half: 600, difficulty: 0.76, seed: 5, human }, [0.8, 0.8]), W = new Witness(S), I = newInput(); S.rng.gauss = () => 0; S.set = null; S.setPhase('play');
  const put = (p: Pl, x: number, z: number) => Object.assign(p, { x, z, vx: 0, vz: 0, off: false, face: Math.atan2(S.ball.x - x, S.ball.z - z) });
  for (const p of S.ps) { S.resetTo(p); p.off = true; p.think = 99; } for (const t of [0, 1]) { put(S.gk(t), -S.dir[t] * (F.HX - 1), 0); put(S.ps[t * 11 + 5], -S.dir[t] * 44, 26); }
  const man = (i: number, x: number, z: number) => put(S.ps[i], x, z), has = (p: Pl) => { S.putBall(p.x + 0.4, p.z); S.gain(p); };
  /** until `done`, or for `most` steps. True = it has come to that */
  const until = (done: () => boolean, most = 420, key: () => BtnName | '' = () => '') => { for (let i = 0; i < most; i++) { press(I, key()); W.step(I); if (done()) return true; } return false; };
  const held = () => !!S.ball.owner, left = () => S.ball.owner === null, sent = (p: Pl) => until(() => S.ball.last === p && left() && S.sinceKick < 0.1);
  return { S, W, I, man, has, until, held, sent };
}
type Scene = ReturnType<typeof scene>;
/** `want` = arrived/tried of the first side; `play` says whether it came to what is meant to be shown */
function staged(name: string, want: string, play: (s: Scene) => boolean, human = false) { const s = scene(human), came = play(s), got = count(s.S); check(name, came && got === want, `${got}, doğrusu ${want}${came ? '' : `, sahne kurulamadı: ${s.S.phase}, top ${s.S.ball.owner?.id ?? '-'}, son dokunan ${s.S.ball.last?.id ?? '-'}, vuruşlar ${JSON.stringify(s.W.kinds)}`}`); }

console.log('Tek tek, ilk takımın ulaşan/denenen pasları');
staged('yerden pas', '1/1', ({ S, man, has, sent, until, held }) => { const a = man(9, 0, 0), b = man(10, 12, 3); has(a); S.startKick(a, 'pass', 0.3, 0, 0, b); return sent(a) && until(held) && S.ball.owner === b; });
staged('rakibin kestiği pas', '0/1', ({ S, man, has, sent, until, held }) => { const a = man(9, 0, 0), b = man(10, 16, 0); has(a); S.startKick(a, 'pass', 0.3, 0, 0, b); if (!sent(a)) return false; man(19, 6, 0); S.rng.chance = () => true; return until(held) && S.ball.owner!.team === 1; });
staged('rakipten seken pas, sonra yine arkadaşta', '0/1', ({ S, man, has, sent, until, held }) => {
  const a = man(9, 0, 0), b = man(10, 16, 0); has(a); S.startKick(a, 'pass', 0.3, 0, 0, b); if (!sent(a)) return false; const foe = man(19, 5, 0); S.rng.chance = () => false; if (!until(() => S.ball.last === foe) || S.ball.owner) return false; foe.off = true; return until(held) && S.ball.owner === b; });
staged('kendi pasına kendisi yetişir', '0/1', ({ S, man, has, sent, until, held }) => { const a = man(9, -10, 0); has(a); S.startKick(a, 'pass', 0, 1, 0, null); return sent(a) && until(held) && S.ball.owner === a; });
staged('uzaklaştırma pas değildir, arkadaşına gitse de', '0/0', ({ S, man, has, sent, until, held }) => { const a = man(9, -30, 0), b = man(10, 6, 0); has(a); S.startKick(a, 'clear', 0.4, 1, 0, null); return sent(a) && until(held) && S.ball.owner === b; });
staged('havadan pası isteyerek kafayla indirir', '2/2', ({ S, W, I, man, has, sent, until, held }) => {
  const a = man(9, -18, 0), b = man(10, 8, 0), c = man(8, 15, 6); S.ctrl = a; has(a); S.startKick(a, 'lob', 0.5, 0, 0, b); if (!sent(a)) return false;
  const q = S.ghost(); let left = 0; while (q.vy > 0 || q.y > 1.95) { S.fly(q, DT, false); left++; } S.ctrl = b;      // when it is nearly there he stands where it comes down to his forehead, and asks for it
  const gone = until(() => S.ball.last !== a, 300, () => { const now = --left < 22 && left > 0; if (left > 20) man(10, q.x, q.z); I.mx = now ? 0.75 : 0; I.mz = now ? 0.65 : 0; return now ? 'pass' : ''; }); return gone && W.kinds.header === 1 && until(held) && S.ball.owner === c; }, true);
staged('kaleci eliyle', '1/1', ({ S, man, sent, until, held }) => { const g = S.gk(0), b = man(3, -34, 4); take(S, g); S.setState(g, 'hold', 'gk_hold'); g.think = 99; S.startKick(g, 'gkthrow', 0.5, 0, 0, b); return sent(g) && until(held) && S.ball.owner === b; });
staged('kaleci degajı kimseye değil, ileriyedir', '0/0', ({ S, man, sent, until }) => { const g = S.gk(0), b = man(9, -4, 0); take(S, g); S.setState(g, 'hold', 'gk_hold'); g.think = 99; S.startKick(g, 'gkkick', 0.5, 1, 0, null); return sent(g) && until(() => S.ball.last === b); });

/** the whistle goes, everybody takes his place, and then the taker does what `play` tells him */
const restart = (s: Scene, kind: 'throwin' | 'corner' | 'freekick', x: number, z: number) => { s.S.dead(kind, 0, x, z, kind === 'freekick' ? 'foul' : ''); const ok = s.until(() => s.S.phase === 'setpiece'); s.S.aiHold = 99; return ok ? s.S.set!.taker : null; };
staged('taç atışı', '1/1', (s) => { const { S, man, sent, until, held } = s; man(8, 0, 32); const t = restart(s, 'throwin', 0, F.HZ), b = man(9, 7, 25); if (!t) return false; S.throwIn(t, 0, 0, b); return sent(t) && until(held) && S.ball.owner === b; });
staged('köşe vuruşu, gelişine kafa şutu', '1/1', (s) => { const { S, man, sent, until } = s; man(8, 40, 20); const t = restart(s, 'corner', F.HX - 0.35, F.HZ - 0.35); if (!t) return false; S.gk(1).off = S.ps[5].off = true; S.ps[16].x = 0; const b = man(9, F.HX - 9, 0); S.startKick(t, 'cross', 0.7, 0, 0, b); return sent(t) && until(() => S.stats.shots[0] === 1); });
staged('serbest vuruştan pas', '1/1', (s) => { const { S, man, sent, until, held } = s; man(8, -5, 2); const t = restart(s, 'freekick', -5, 0); if (!t) return false; const b = man(9, 8, 5); S.ps[16].x = 44; S.startKick(t, 'pass', 0.3, 0, 0, b); return sent(t) && until(held) && S.ball.owner === b; });
staged('ofsayta atılan pas', '0/1', ({ S, man, has, sent, until }) => { const a = man(9, 10, 0), b = man(10, 24, 0); S.ps[16].x = 15; has(a); S.startKick(a, 'pass', 0.3, 0, 0, b); return sent(a) && until(() => S.set?.why === 'offside'); });
staged('taca çıkan pas', '0/1', ({ S, man, has, sent, until }) => { const a = man(9, 0, 28); has(a); S.startKick(a, 'pass', 0.8, 0, 1, null); return sent(a) && until(() => S.set?.kind === 'throwin'); });
staged('düdükle ölen pas, sonraki vuruşla ulaşmış sayılmaz', '0/2', (s) => { const { S, man, has, sent } = s, a = man(9, -20, 0), b = man(10, 0, 0); has(a); S.startKick(a, 'pass', 0.3, 0, 0, b); if (!sent(a)) return false; man(8, -5, 2); const t = restart(s, 'freekick', -5, 0); if (!t || t === a) return false; S.startKick(t, 'pass', 0.3, 0, 0, a); return sent(t); });

// ------------------------------------------------------------------ whole matches
/** sprints, plays it early and asks for the ball in the air: the keys the counters were caught with */
function keys(S: Sim, I: Input, R: Rng, now: { key: BtnName | ''; left: number }) {
  const p = S.ctrl, b = S.ball, own = b.owner === p || S.set?.taker === p, gx = S.goalX(0), dg = Math.hypot(gx - p.x, p.z), x = (own ? gx : b.x) - p.x, z = (own ? 0 : b.z) - p.z, l = Math.hypot(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = true;
  if (--now.left < 0) { now.key = own ? (dg < 24 ? 'shoot' : p.ownT > 0.35 || S.set ? (R.chance(0.6) ? 'pass' : R.chance(0.5) ? 'through' : 'lob') : '') : !b.owner && b.y > 0.7 && l < 9 ? 'pass' : b.owner?.team === 1 && l < 3 ? 'tackle' : ''; now.left = now.key === 'shoot' ? 24 : R.int(4, 16); } else if (now.left < 2) now.key = '';
  press(I, now.key);
}
/** what has become of the match, everything but the two counters */
function trace(h: number, S: Sim) { const b = S.ball, mix = (v: number) => { h = Math.imul(h ^ Math.round(v * 1e6), 0x01000193) >>> 0; }; for (const v of [b.x, b.y, b.z, b.vx, b.vz, ...S.score, ...S.chain, ...S.meter, ...S.stats.shots, ...S.stats.poss, S.sinceKick, S.rng.s % 1e9 / 1e6]) mix(v); for (const p of S.ps) { mix(p.x); mix(p.z); mix(p.vx); } return h; }
const N = +(process.argv[2] ?? 14), all = { ok: 0, tried: 0 }, kinds: Record<string, number> = {}; let over = 0, wrong = 0, first = '';
console.log('\nBütün maçlar: sayaç ve seyirci, ulaşan/denenen');
for (let n = 0; n < N; n++) {
  const human = n % 7 !== 6, S = new Sim({ half: 110, difficulty: [0.76, 0.45, 0.95][n % 3], seed: 1940 + n, human, style: STYLES[(4 + n) % 5], draw: false }, [0.8, 0.82]), W = new Witness(S), I = newInput(), R = new Rng(70 + n), now = { key: '' as BtnName | '', left: 0 }; let h = 0x811c9dc5, early = '', t = 0;
  S.wet = n % 2; S.setPhase('kickoff'); for (; t < 60000 && S.phase !== 'full' && !S.so; t++) {
    if (human) keys(S, I, R, now); W.step(I); if (t % 10 === 0) h = trace(h, S);
    for (const k of [0, 1]) if (!early && (S.stats.pass[k] !== W.tried[k] || S.stats.passOk[k] !== W.ok[k])) early = `${S.minute.toFixed(0)}. dakikada takım ${k}: ${count(S, k)}, doğrusu ${W.ok[k]}/${W.tried[k]}`;
    if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
  }
  for (const k of [0, 1]) { if (S.stats.passOk[k] > S.stats.pass[k]) over++; all.ok += S.stats.passOk[k]; all.tried += S.stats.pass[k]; } for (const k in W.kinds) kinds[k] = (kinds[k] ?? 0) + W.kinds[k]; if (early) { wrong++; first ||= `maç ${1940 + n}, ${early}`; }
  console.log(`  ${1940 + n} ${human ? 'klavye    ' : 'bilgisayar'}  ${count(S).padStart(7)} ${count(S, 1).padStart(7)}   seyirci ${`${W.ok[0]}/${W.tried[0]}`.padStart(7)} ${`${W.ok[1]}/${W.tried[1]}`.padStart(7)}   ${S.score.join('-')}  ${h.toString(16).padStart(8, '0')}`);
}
check('hiçbir takımda ulaşan pas denenenden çok değil', !over, `${over} takım`);
check('sayaç her adımda seyirciyle aynı', !wrong, wrong ? `${wrong}/${N} maç ayrılıyor, ilki ${first}` : `${all.ok}/${all.tried}, %${Math.round((all.ok / all.tried) * 100)}`);
check('her çeşit pas görüldü', ['pass', 'through', 'lob', 'cross', 'header', 'throwin', 'gkthrow'].every((k) => kinds[k] > 0), Object.entries(kinds).map(([k, n]) => `${k} ${n}`).join(', '));

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
