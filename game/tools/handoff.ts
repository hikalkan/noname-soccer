// node tools/handoff.ts [matches] - two people on one side: whose man is it when a ball is sent, on its way and there? And does everybody feel what has happened to the man he played?
// Every pass is followed from the boot to the first touch, with the men of both before and after every step. localplay.ts asks the same in passing, here every case has a name and a number
import { Control } from '../src/game/control.ts';      // before sim.ts and for real, not only its type: control.ts and people.ts lead to each other, and whichever is asked for first has to load
import { Rng } from '../src/core/math.ts';
import { BEATS, felt, type Beat } from '../src/core/rumble.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, N = Math.max(1, +(process.argv[2] ?? 24) || 24); let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t), tell = (t: string) => console.log(`    bilgi: ${t}`);
const some = (w: string[]) => (w.length ? `, ${w.length} yanlış: ${w.slice(0, 3).join(' | ')}` : ''), name = (p: Pl | null) => (p ? (p.team ? 'x' : '') + p.idx : '-');
/** further away from the ball than this the game may give somebody who is only waiting another man: LOST in control.ts */
const LOST = 27;
/** in steps: how long after his press nobody can know yet what has become of the man he let go of (BLIND in control.ts), and the longest anybody waits for the end of a lunge, with the step it begins in */
const BLIND = 12, EYES = 13;

/** the hands of localplay.ts, so the matches are the same; `eager` = how often in a step he asks for another man on top of that */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 40; private eager: number;
  constructor(seed: number, eager: number) { this.R = new Rng(seed); this.eager = eager; }
  step(s: Sim, me: Control): Input {
    const { I, R } = this, p = me.man, b = s.ball, d = s.dir[me.team], gx = s.goalX(me.team), own = b.owner === p, set = s.set?.taker === p, dg = Math.hypot(gx - p.x, p.z), press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 12; };
    let x = own || set ? gx - d * 5 - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.2) : b.z + b.vz * 0.25 - p.z; const l = Math.hypot(x, z) || 1; x /= l; z /= l;
    if (own && Math.sin(s.now * 1.7 + p.id) > 0.6) z += 0.6; I.sprint = Math.sin(s.now * 0.9 + p.id) > -0.4; this.wait--;
    if (s.pk && s.phase !== 'play') { x = 0; z = Math.sin(s.now * 3 + p.id); if (s.pk.taker === p && !this.key && this.wait < 0 && s.phaseT > 0.7) press('shoot', 31); }
    else if (s.pk && s.pk.t < 0.1 && s.pk.gk === p) z = Math.sin(s.now * 5);
    else if (!this.key && this.wait < 0) {
      if (this.eager && !own && !set && R.chance(this.eager)) press('change', 3);
      else if (set && s.phase !== 'play') press(s.set!.kind === 'corner' ? 'lob' : s.set!.kind === 'freekick' && dg < 28 ? 'shoot' : 'pass', R.int(4, 30));
      else if (own && !p.idx) press(R.pick(['pass', 'lob', 'shoot']), R.int(4, 25)); else if (own && dg < 23) press('shoot', R.int(14, 40)); else if (own && R.chance(0.03)) press(R.pick(['pass', 'pass', 'through', 'lob', 'change']), R.int(4, 24));
      else if (!own && b.owner && b.owner.team !== me.team && l < 5 && R.chance(0.08)) press(R.pick(['tackle', 'tackle', 'slide']), R.int(3, 40)); else if (!own && !b.owner && b.target === p && R.chance(0.04)) press(R.pick(['pass', 'shoot', 'through']), R.int(4, 24)); else if (!own && R.chance(0.004)) press('change', 3);
    }
    const m = Math.max(1, Math.hypot(x, z)); I.mx = x / m; I.mz = z / m; if (--this.left < 0) this.key = '';
    for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** what the game does around the simulation: everybody back after a goal, on after the break */
const usher = (s: Sim) => { if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); };

interface Watch { before(): void; after(I: readonly Input[], E: readonly Ev[]): void }
/** the change button on top of what the hands do: who presses it in which steps, and the last step that is played */
interface Taps { seats: readonly number[]; at: readonly number[]; till: number }
/** A whole match, or with `taps` the beginning of one */
const play = (seed: number, seats: readonly Side[], eager: number, look: (s: Sim) => Watch[], taps?: Taps) => {
  const g = seed % 100, s = new Sim({ half: g % 3 === 0 ? 20 : 70, difficulty: [0.45, 0.76, 0.95][g % 3], seed, human: true, extra: g % 2 === 0, style: STYLES[seed % 5], seats }, [0.8, 0.86]), W = look(s), hands = seats.map((_, i) => new Hand(seed * 7 + i + 1, eager)); s.setPhase('kickoff');
  for (let n = 0; n <= (taps?.till ?? 60 * 900) && s.phase !== 'full'; n++) { for (const w of W) w.before(); const I = s.people.all.map((c, i) => hands[i].step(s, c)); if (taps?.at.includes(n)) for (const i of taps.seats) hold(I[i], 'change', true); s.step(DT, I); const E = s.events.splice(0); for (const w of W) w.after(I, E); usher(s); } return s;
};

/** who has whom, from the boot to the first touch */
class Relay implements Watch {
  steps = 0; twins = 0; /** passes and other balls meant for one of us: to a man somebody plays, to a free one, and the ones a computer's man of ours has sent */ toHeld = 0; toFree = 0; toAny = 0; /** what became of them */ there = 0; cut = 0; other = 0;
  /** a ball that was nobody's or a rival's has come to a man somebody plays, and how often that one had pressed for somebody else in that very step */ loose = 0; back = 0; /** the passer: he stays, or moves on because he asked for it or is out of the game */ stays = 0; asked = 0; idle = 0;
  wrong = { sent: [] as string[], way: [] as string[], there: [] as string[], loose: [] as string[], passer: [] as string[], robbed: [] as string[] };
  /** where such a ball has come to somebody who had a mark on another man and did not press */ met: Met[] = [];
  private men: Pl[] = []; private marks: (Pl | null)[] = []; private useless: boolean[] = []; private owner: Pl | null = null; private target: Pl | null = null; private live = false; private way: { to: Pl; his: Control | null; by: Pl; from: Control | null } | null = null; private n = -1; private s: Sim;
  constructor(s: Sim) { this.s = s; }
  before() {
    const s = this.s, C = s.people.all, b = s.ball; this.n++; this.men = C.map((c) => c.man); this.marks = C.map((c) => c.next); this.owner = b.owner; this.target = b.target; this.live = s.phase === 'play'; this.useless = this.men.map((p) => !p.idx || p.state === 'down' || Math.hypot(p.x - b.x, p.z - b.z) > LOST);
  }
  after(I: readonly Input[], E: readonly Ev[]) {
    const { s, men, wrong } = this, C = s.people.all, b = s.ball, o = b.owner, his = (p: Pl) => C[men.indexOf(p)] ?? null, pressed = I.some((J) => J.change.pressed), say = () => `${s.cfg.seed}:${s.tick} ${men.map(name).join()}→${C.map((c) => name(c.man)).join()} top ${name(this.owner)}→${name(o)}`; this.steps++;
    if (C[0].man === C[1].man) this.twins++; if (s.phase !== 'play' || s.pk || s.so) { this.way = null; return; }
    if (this.live && !pressed && C.some((c, i) => c.man !== men[i] && men[1 - i] === c.man)) wrong.robbed.push(say());
    const kick = E.find((e) => e.e === 'kick'), to = b.target;
    if (kick?.e === 'kick' && !kick.p.team) {
      const from = his(kick.p); if (from) { if (from.man === kick.p) this.stays++; else wrong.passer.push(say()); }
      if (to && !to.team) { // meant for one of us: whoever plays him, else the one who has not sent it
        const held = his(to), heir = held ?? from?.mate ?? s.who(to); if (held) this.toHeld++; else if (from) this.toFree++; else this.toAny++; if (!heir || s.who(to) !== heir) wrong.sent.push(say()); this.way = { to, his: heir, by: kick.p, from }; return;
      }
    }
    const w = this.way;
    if (w && !o && to === w.to) {
      if (s.who(w.to) !== w.his) wrong.way.push(say());
      if (w.from && w.from.man !== w.by) { const i = w.from.seat; if (I[i].change.pressed) this.asked++; else if (this.useless[i]) this.idle++; else wrong.passer.push(say()); w.from = null; } return;
    }
    if (w) { if (o === w.to) { this.there++; if (s.who(o) !== w.his) wrong.there.push(say()); } else if (o && !o.team) this.other++; else this.cut++; this.way = null; if (o === w.to) return; }
    if (o && o !== this.owner && !o.team) {
      const h = his(o); if (!h) return; this.loose++; const i = h.seat, who = s.who(o); if (I[i].change.pressed && o.state === 'charge' && !who) this.back++; /* he waits for the end of the lunge, see Regain */ else if (who !== h) wrong.loose.push(say()); else if (I[i].change.pressed) this.back++; else if (this.marks[i] && !pressed) this.met.push({ n: this.n, seat: i, id: o.id });
    }
  }
}
/** a ball that was nobody's or a rival's comes in step n to this man, whom the person in this seat plays */
interface Met { n: number; seat: number; id: number }

/** The same match again, and now he has pressed for somebody else, just then or a moment before. The man he let go of wins the ball all the same: he gets him back, at once if that one is on his feet, else when the lunge is over.
 *  The other person has nothing to do with it: he never gets that man, and he stays who he is unless he presses himself or the game moves him on to where he is of use */
class Regain implements Watch {
  /** how it ended. '' = the ball did not come, again = he plays that man when it comes, because a press has given him back or has done nothing, mate = by then the other person played him: his he stays */ end: '' | 'again' | 'mate' | 'feet' | 'lunge' = '';
  /** steps he has waited for a lunge */ wait = 0; wrong: string[] = []; private over = false; private n = -1; private men: Pl[] = []; private marks: (Pl | null)[] = []; private useless: boolean[] = []; private s: Sim; private m: Met; private from: number;
  /** who plays that man, or was the last one who did; and the step in which he has let go of him, -1 = he has not */ private seat: number; private gone = -1;
  /** `from` = the step of the first press that counts */
  constructor(s: Sim, m: Met, from: number) { this.s = s; this.m = m; this.from = from; this.seat = m.seat; }
  before() { const C = this.s.people.all, b = this.s.ball; this.n++; this.men = C.map((c) => c.man); this.marks = C.map((c) => c.next); this.useless = this.men.map((p) => !p.idx || p.state === 'down' || Math.hypot(p.x - b.x, p.z - b.z) > LOST); }
  after(I: readonly Input[]) {
    if (this.over || this.n < this.from) return; const { s, m, men, n, seat: i } = this, j = 1 - i, now = s.people.all.map((c) => c.man), x = s.ps[m.id], has = s.ball.owner === x, bad = (what: string) => { this.wrong.push(`${s.cfg.seed}:${s.tick} ${what}: ${men.map(name).join()}→${now.map(name).join()}, top ${name(x)}`); this.over = true; };
    if (s.phase !== 'play') { this.over = true; return; }
    if (!this.end) { // the ball has not come yet, or comes in this step
      if (men[i] === x && I[i].change.pressed && (this.marks[i] || now[i] !== x)) this.gone = n;
      if (now[j] === x) { // the other person has him now: because he has pressed for him or a pass is meant for him, and never if he was let go in the very step the ball comes
        if ((this.gone >= 0 || men[i] === x) && ((!I[j].change.pressed && s.ball.target !== x) || (has && this.gone === n))) return bad('eşi yerinden oldu'); this.seat = j; this.gone = -1; if (has) { this.end = 'mate'; this.over = true; } return;
      }
      if (!has) { if (now[i] === x) this.gone = -1; this.over = n >= m.n + BLIND || (this.gone >= 0 && n - this.gone >= BLIND - 1); return; }
      if (this.gone < 0) { if (men[i] === x) { this.end = i === m.seat ? 'again' : 'mate'; if (now[i] !== x) return bad('elindeki adam alındı'); } this.over = true; return; }
      this.end = x.state === 'charge' ? 'lunge' : 'feet'; if (now[j] !== men[j] && now[j] === men[i] && !I[j].change.pressed) return bad('yer değiştirdiler'); if (now[i] !== x && this.end === 'feet') return bad('geri almadı'); if (now[i] === x) this.over = true; else this.wait++; return;
    }
    if (!has) { this.over = true; return; } if (now[j] === x) return bad('eşi yerinden oldu'); if (now[j] !== men[j] && !I[j].change.pressed && !this.useless[j]) return bad('eşinin adamı değişti');
    if (now[i] === x) this.over = true; else if (now[i] !== men[i]) bad('seçtiği adam onda kalmadı'); else if (++this.wait > EYES) bad('beklemesi bitmedi');
  }
}
/** when he presses, in steps before the ball is there, and who does */
const PRESSES: readonly [title: string, at: readonly number[], both: boolean][] = [['tam o adımda', [0], false], ['az önce', [-5], false], ['art arda', [-9, -6, -3, 0], false], ['iki kişi birden, art arda', [-6, -3, 0], true]];

/** who has to feel what: worked out from the men before and after the step and the event alone */
class Feel implements Watch {
  seen = new Map<Beat, number>(); wrong: string[] = []; /** he felt it although he had been moved on to another man in that step */ late = 0; private men: Pl[] = []; private s: Sim;
  constructor(s: Sim) { this.s = s; }
  before() { this.men = this.s.people.all.map((c) => c.man); }
  after(_: readonly Input[], E: readonly Ev[]) {
    const { s, men } = this, C = s.people.all;
    for (const e of E) {
      const his = (p: Pl, b: Beat) => { const i = men.indexOf(p), c = i < 0 ? s.who(p) : C[i]; if (c && c.man !== p) this.late++; return c ? [c.seat + b] : []; }, all = (f: (team: number) => Beat | null) => C.flatMap((c) => { const b = f(c.team); return b ? [c.seat + b] : []; });
      const due = e.e === 'kick' ? (['shot', 'volley', 'bicycle', 'header'].includes(e.kind) ? his(e.p, 'shot') : []) : e.e === 'clash' || e.e === 'tackle' ? [...his(e.p, 'bump'), ...his(e.on, 'bump')] : e.e === 'foul' ? [...his(e.by, 'foul'), ...his(e.on, 'foul')] : e.e === 'post' ? all(() => 'post') : e.e === 'save' ? all((t) => (t === e.gk.team ? 'save' : null)) : e.e === 'goal' ? all((t) => (t === e.team ? 'goal' : 'against')) : [];
      const F = felt(e, s), got = F.map(([seat, b]) => seat + b); for (const [, b] of F) this.seen.set(b, (this.seen.get(b) ?? 0) + 1); if (got.sort().join() !== due.sort().join()) this.wrong.push(`${s.cfg.seed}:${s.tick} ${e.e} [${due}] yerine [${got}]`);
    }
  }
}
const feelings = (L: Feel[], title: string) => {
  const seen = new Map<Beat, number>(); for (const f of L) for (const [b, n] of f.seen) seen.set(b, (seen.get(b) ?? 0) + n); const wrong = L.flatMap((f) => f.wrong), all = Object.keys(BEATS) as Beat[], missing = all.filter((b) => !seen.has(b));
  check(`${title}: her olay doğru elde, eksik de fazla da yok`, !wrong.length && !missing.length, `${all.map((b) => `${b} ${seen.get(b) ?? 0}`).join(', ')}; ${L.reduce((a, f) => a + f.late, 0)} kez adamı o adımda değişmişti${missing.length ? `, HİÇ GÖRÜLMEDİ: ${missing.join(', ')}` : ''}${some(wrong)}`);
};

// ------------------------------------------------------------------
const shaken: Feel[] = [];
for (const [title, eager] of [['1. PAS VE TOP KİMDE, ALIŞILMIŞ ELLER', 0], ['2. SIK SIK ADAM İSTEYEN ELLER', 0.05]] as const) {
  head(title); const L: Relay[] = [], back = PRESSES.map((): Regain[] => []); let ends = 0;
  for (let g = 0; g < N; g++) {
    const r: Relay[] = [], s = play(500 + g, [0, 0], eager, (S) => { r.push(new Relay(S)); shaken.push(new Feel(S)); return [r[0], shaken.at(-1)!]; }); L.push(r[0]); if (s.phase === 'full') ends++;
    // up to three moments of every match, from its beginning, middle and end
    const M = r[0].met; for (const m of new Set([M[0], M[M.length >> 1], M.at(-1)])) if (m) PRESSES.forEach(([, at, both], k) => play(500 + g, [0, 0], eager, (S) => { const w = new Regain(S, m, m.n + at[0]); back[k].push(w); return [w]; }, { seats: both ? [0, 1] : [m.seat], at: at.map((d) => m.n + d), till: m.n + BLIND + EYES + 2 }));
  }
  const sum = (k: { [K in keyof Relay]: Relay[K] extends number ? K : never }[keyof Relay]) => L.reduce((a, r) => a + r[k], 0), wrong = (k: keyof Relay['wrong']) => L.flatMap((r) => r.wrong[k]);
  check(`${N} maç biter, iki kişi hiçbir adımda aynı futbolcuda değil`, ends === N && sum('twins') === 0, `${sum('steps')} adım`);
  check('vuruşta: yönetilen alıcı kimdeyse onda kalır, serbest alıcıyı pası vermeyen alır', !wrong('sent').length && sum('toHeld') > 3 * N && sum('toFree') > 10 * N, `${sum('toHeld')} yönetilen, ${sum('toFree')} serbest alıcı, ${sum('toAny')} kez vuran bilgisayarın adamıydı${some(wrong('sent'))}`);
  check('yolda: top varana kadar alıcı el değiştirmez', !wrong('way').length); check('varınca: hâlâ aynı kişide', !wrong('there').length && sum('there') > 8 * N, `${sum('there')} pas ulaştı, ${sum('cut')} kesildi, ${sum('other')} kez başka arkadaş aldı${some([...wrong('way'), ...wrong('there')])}`);
  check('pası veren kendi adamında: ancak isterse ya da oyunun dışında kalırsa değişir', !wrong('passer').length && sum('stays') > 15 * N, `${sum('stays')} vuruş, top yoldayken ${sum('asked')} kez tuşla, ${sum('idle')} kez kaleci, yerde ya da ${LOST} m'den uzak olduğu için${some(wrong('passer'))}`);
  check('boştaki ya da rakipten alınan top yönetilen adama gelince de kimdeyse onda kalır', !wrong('loose').length && sum('loose') > 5 * N, `${sum('loose')} top, ${sum('back')} kez tam o adımda başkasını istemişti${some(wrong('loose'))}`);
  PRESSES.forEach(([when], k) => {
    const T = back[k], n = (e: Regain['end']) => T.filter((w) => w.end === e).length, bad = T.flatMap((w) => w.wrong); check(`değiştir tuşuna ${when} basınca da bıraktığı adam topu kazanırsa basana döner, öteki yerinden olmaz`, !bad.length && n('feet') > (k ? N / 2 : N) && (k > 0 || n('lunge') > 0), `${n('feet')} kez ayakta, hemen; ${n('lunge')} kez hamleyle, en çok ${Math.max(0, ...T.map((w) => w.wait))} adım sonra${some(bad)}`);
    tell(`${T.length} an denendi: ${n('again')} kez top gelirken basan yine ondaydı, ${n('mate')} kez o arada eşi almıştı ve onda kaldı, ${n('')} kez top gelmedi`);
  });
  check('kimse basmadan iki kişi yer değiştirmez', !wrong('robbed').length, some(wrong('robbed')).slice(2));
}

head('3. TİTREŞİM');
feelings(shaken, 'aynı takım'); for (const [title, seats] of [['karşılıklı', [0, 1]], ['tek kişi', [0]]] as const) { const L: Feel[] = []; for (let g = 0; g < N; g++) play(700 + g, seats, 0, (S) => { L.push(new Feel(S)); return [L.at(-1)!]; }); feelings(L, title); }

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
