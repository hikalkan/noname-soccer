// node tools/seat.ts [matches] - two people on one side: nobody jumps into the other one's place, and nobody is thrown out of his own because the other one has moved.
// handoff.ts follows every ball and looks at the steps in which nobody presses. Here it is the place itself: in every step, with and without a press, and for as long after somebody has left a man as he cannot have seen yet what has become of him
// And a press in the very step in which the game gives away the man it is for: RULES says what has to become of it. tools/seatball.ts asks the same where the ball comes in that step, with what is exported here
import { Control } from '../src/game/control.ts';      // before sim.ts and for real, see handoff.ts
import { Rng } from '../src/core/math.ts';
import { read } from '../src/game/ai.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60; let bad = 0;
export const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t), tell = (t: string) => console.log(`    bilgi: ${t}`);
export const some = (w: readonly string[]) => (w.length ? `, ${w.length} yanlış: ${w.slice(0, 3).join(' | ')}` : '');
/** the last line, and the exit code */
export const finish = () => { console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1; };
/** in steps: as long as nobody can have seen yet that a man has been left (BLIND in control.ts), and the longest somebody whose keeper has got rid of the ball stands in goal: the pause after a change by the game, and that look; and how long both are watched after a press in a match that is played again */
const EYES = 11, GLOVES = 46, TAIL = 60;

/** the hands of handoff.ts; `eager` = how often in a step he asks for another man on top of that */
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
/** He presses in this very step, whatever his hands are doing: a button that is still down from the press before is no new press (as in core/input.ts), so the finger comes off it first. Of the change button the game reads nothing but the press */
const tapOn = (I: Input, k: BtnName) => { if (I[k].down) hold(I, k, false); hold(I, k, true); };
/** what the game does around the simulation: everybody back after a goal, on after the break */
const usher = (s: Sim) => { if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); };

/** a step, and the person who is going to press in it when the match is played again */
interface Moment { n: number; seat: number }
/** in step n the game by itself gives somebody the man with the mark of the person in this seat; `down` = whose change button is still down from a press just before */
interface Clash extends Moment { down: boolean }
/** both seats before and after every step */
class Seats {
  steps = 0; /** men changed by the game itself, by a ball, by a press */ byGame = 0; byBall = 0; byPress = 0; /** steps with the ball at the feet of somebody's man, or on its way to him */ held = 0; due = 0; /** presses with a mark, and those that gave this man */ asked = 0; right = 0; /** the ball or the same mark for both came first */ first = 0;
  /** restarts that gave somebody the place the other one had just left */ dealt = 0; gloves = 0; clashes: Clash[] = []; /** the ball comes to the man this person plays, no keeper, while he has a mark on another one and nobody presses */ met: Moment[] = [];
  wrong = { twins: [] as string[], jump: [] as string[], soon: [] as string[], ball: [] as string[], due: [] as string[], promise: [] as string[], down: [] as string[] };
  men: Pl[] = []; marks: (Pl | null)[] = []; /** who has pressed the change button in the last step, and what has happened in it */ press: boolean[] = []; say = () => ''; private left = new Map<Pl, { seat: number; n: number }>(); private owner: Pl | null = null; private target: Pl | null = null; private live = false; private goal = 0; private n = -1; private s: Sim;
  constructor(s: Sim) { this.s = s; }
  before() { const { s } = this, C = s.people.all, b = s.ball; this.n++; this.men = C.map((c) => c.man); this.marks = C.map((c) => c.next); this.owner = b.owner; this.target = b.target; this.live = s.phase === 'play' && !s.pk && !s.so; }
  after(I: readonly Input[]) {
    const { s, n, men, marks, wrong } = this, C = s.people.all, b = s.ball, o = b.owner, now = C.map((c) => c.man), live = this.live && s.phase === 'play' && !s.pk && !s.so, press = I.map((J) => J.change.pressed), name = (p: Pl | null) => (p ? (p.team ? 'x' : '') + p.idx : '-'), say = () => `${s.cfg.seed}:${s.tick} ${men.map(name).join()}→${now.map(name).join()} top ${name(this.owner)}→${name(o)}`; this.steps++; this.press = press; this.say = say;
    if (now[0] === now[1]) wrong.twins.push(say()); let gloves = false;
    C.forEach((_, i) => {
      const j = 1 - i, q = now[i], x = men[i], left = this.left.get(q), ball = q === o || q === b.target || q === this.target, fresh = left?.seat === j && n - left.n <= EYES;
      if (!live) { if (q !== x && (q === men[j] || fresh)) this.dealt++; return; }
      if (q !== x) {
        if (press[i]) this.byPress++; else if (ball) this.byBall++; else { this.byGame++; if (q === marks[j] && !press[j]) { const { down } = I[j].change; this.clashes.push({ n, seat: j, down }); if (down && now[j] !== men[j]) wrong.down.push(say()); } }
        if (q === men[j]) wrong.jump.push(say()); else if (fresh && !ball && !press[i]) wrong.soon.push(`${say()} ${n - left.n} adım sonra`);      // a press asks for him, a ball decides; the game by itself does neither
      }
      if (o === x && this.owner === x) { this.held++; if (q !== x) wrong.ball.push(say()); }
      if (!o && b.target === x && this.target === x && !press[i]) { this.due++; if (q !== x) wrong.due.push(say()); }
      if (press[i] && marks[i]) { this.asked++; if (q === marks[i]) this.right++; else if (o?.team === 0 || b.target?.team === 0 || (press[j] && marks[j] === marks[i])) this.first++; else wrong.promise.push(say()); }
      if (!q.idx && o !== q && b.target !== q && q.state === 'move') gloves = true;
      if (o === x && this.owner !== x && q === x && x.idx && marks[i] && !press.includes(true)) this.met.push({ n, seat: i });
    });
    now.forEach((q, i) => { if (q !== men[i]) this.left.set(men[i], { seat: i, n }); }); this.goal = live && gloves ? this.goal + 1 : 0; this.gloves = Math.max(this.gloves, this.goal);
  }
}
/** The step in which person i presses, seen from inside. It has two halves (sim.ts): first everybody's buttons, then the ball. So the man his button has given him can be gone again at its end, and for one reason only: after that the ball has come to the one he has just let go of,
 *  and whoever stands there with it is never nobody's (People.winner). That is `back`, and then he has to play that one again. It takes all of this, every part seen where it happens: his own buttons have given him the marked man, he still played that one when the ball came, it has stayed at that man's feet or in his hands,
 *  and he was not in a lunge, or the person waits for him with the marked man (Control.waits) */
const tapped = (s: Sim, W: Seats, i: number, I: Input[]) => {
  const P = s.people, me = P.all[i], mate = P.all[1 - i], x = W.men[i], q = W.marks[i], was = W.men[1 - i], { step } = me, { got, caught } = P;
  /** whom he plays when his buttons are through; whom he and the other person play when the ball comes to his old man, before it has decided anything */ const seen: { given?: Pl; came?: Pl; his?: Pl; lunge?: boolean } = {};
  const comes = (p: Pl) => { if (p === x && !seen.came) Object.assign(seen, { came: me.man, his: mate.man, lunge: p.state === 'charge' }); };
  me.step = (dt, J) => { step.call(me, dt, J); seen.given = me.man; }; P.got = (p) => { comes(p); got.call(P, p); }; P.caught = (p) => { comes(p); caught.call(P, p); };
  tapOn(I[i], 'change'); s.step(DT, I); me.step = step; P.got = got; P.caught = caught; W.after(I);
  const { given, came, his, lunge } = seen, now = me.man, other = mate.man, back = given === q && came === q && !lunge && s.ball.owner === x;
  return {
    W, back, moved: other !== was, none: !W.press[i], deaf: given !== q || (came ?? q) !== q, lost: now !== (back ? x : q), thrown: (other !== was && (other === x || other === q)) || (back && other !== his),
    say: `${W.say()}, ${i + 1}. kişi bastı: elinde ${x.idx}, işaret ${q?.idx ?? '-'}, tuş ${given?.idx ?? '-'} verdi${came ? `, sonra top ${x.idx} numaraya geldi${lunge ? ' (hamlede)' : ''}, o an elinde ${came.idx}` : ''}`,
  };
};
export type Tapped = ReturnType<typeof tapped>;
/** A whole match, or with `tap` its beginning: up to the step in which this person presses the change button on top of what his hands do, and TAIL steps more */
export const play = (seed: number, eager: number, tap?: Moment) => {
  const g = seed % 100, s = new Sim({ half: g % 3 === 0 ? 20 : 70, difficulty: [0.45, 0.76, 0.95][g % 3], seed, human: true, extra: g % 2 === 0, style: STYLES[seed % 5], seats: [0, 0] }, [0.8, 0.86]), W = new Seats(s), hands = [0, 1].map((i) => new Hand(seed * 7 + i + 1, eager)); let hit: Tapped | null = null; s.setPhase('kickoff');
  for (let n = 0; n <= (tap ? tap.n + TAIL : 60 * 900) && s.phase !== 'full'; n++) { W.before(); const I = s.people.all.map((c, i) => hands[i].step(s, c)); if (tap?.n === n) hit = tapped(s, W, tap.seat, I); else { s.step(DT, I); W.after(I); } s.events.length = 0; usher(s); } return { s, W, hit };
};
type Count = { [K in keyof Seats]: Seats[K] extends number ? K : never }[keyof Seats];
const sum = (L: readonly Seats[], k: Count) => L.reduce((a, w) => a + w[k], 0), all = (L: readonly Seats[], k: keyof Seats['wrong']) => L.flatMap((w) => w.wrong[k]);
/** the same match again up to this moment, and now he presses */
export const retry = (seed: number, eager: number, m: Moment) => play(seed, eager, m).hit!;
/** up to four of them, from all over the match */
export const few = <T>(M: readonly T[]) => [...new Set([M[0], M[Math.floor(M.length / 3)], M[Math.floor((M.length * 2) / 3)], M.at(-1)])].filter((m) => m !== undefined);
/** what has to become of such a press, see `tapped` */
export const RULES = {
  none: 'düğme gerçekten basılıdır', deaf: 'tuş yutulmaz: işaretli adam, top gelmeden önce basanındır', lost: 'adımın sonunda da onda kalır; yalnız top o adımda bıraktığı adama geldiyse o adama dönmüştür, başkası olmaz',
  thrown: 'eşi ne bırakılan ne de işaretli adama geçer, topun gelişi eşinin adamına dokunmaz', later: `her adımda geçerli olan, basıştan sonraki ${TAIL} adımda da bozulmaz`, gloves: 'kimse topsuz kalecide bırakılmaz',
};
export type Rule = keyof typeof RULES;
/** All of these presses, rule by rule. `back` = the ball has given him back the man he had let go of, counted on their own: they never pass for one that has kept the marked man (`kept`) */
export const judge = (A: readonly Tapped[]) => {
  const say = (B: readonly Tapped[]) => B.map((a) => a.say), back = say(A.filter((a) => a.back && !a.lost)), kept = A.filter((a) => !a.back && !a.lost).length, moved = A.filter((a) => a.moved).length;
  const wrong: Record<Rule, string[]> = { none: say(A.filter((a) => a.none)), deaf: say(A.filter((a) => a.deaf)), lost: say(A.filter((a) => a.lost)), thrown: say(A.filter((a) => a.thrown)), later: A.flatMap((a) => Object.values(a.W.wrong).flat()), gloves: say(A.filter((a) => a.W.gloves > GLOVES)) };
  const broken = (Object.keys(RULES) as Rule[]).filter((k) => wrong[k].length), count = `${A.length} an: ${kept} kez işaretli adamda kaldı, ${back.length} kez DOĞAL DEVRALMA, top bıraktığı adama gelip onu geri verdi; eşi ${A.length - moved} kez kendi adamında kaldı, ${moved} kez oyun ona boş bir adam verdi`;
  return { ok: !broken.length, back, kept, wrong, count, info: count + broken.map((k) => `; BOZULDU: ${RULES[k]}${some(wrong[k])}`).join('') };
};
/** what is true in every step, whoever presses what */
const places = (L: readonly Seats[], moves: number) => {
  check('iki kişi hiçbir adımda aynı futbolcuda değil', !all(L, 'twins').length, `${sum(L, 'steps')} adım${some(all(L, 'twins'))}`); check('kimse eşinin o adımda oynadığı adama geçmez, tuşla da', !all(L, 'jump').length && sum(L, 'byGame') > moves, `oyun ${sum(L, 'byGame')}, top ${sum(L, 'byBall')}, tuş ${sum(L, 'byPress')} kez değiştirdi${some(all(L, 'jump'))}`);
  check('oyun, eşinin az önce bıraktığı adamı da vermez', !all(L, 'soon').length, `${EYES} adım boyunca${some(all(L, 'soon'))}`);
};

// ------------------------------------------------------------------
function main() {
  const N = Math.max(1, +(process.argv[2] ?? 16) || 16);
  for (const [title, eager] of [['1. BÜTÜN MAÇLARDA, ALIŞILMIŞ ELLER', 0], ['2. SIK SIK ADAM İSTEYEN ELLER', 0.05]] as const) {
    head(title); const L: Seats[] = [], again: Tapped[] = [], anew: Tapped[] = []; let ends = 0, clashes = 0;
    for (let g = 0; g < N; g++) {
      const seed = 900 + g, { s, W } = play(seed, eager); L.push(W); if (s.phase === 'full') ends++; clashes += W.clashes.length;
      for (const m of few(W.clashes)) again.push(retry(seed, eager, m));      // the game gives away the very man somebody has the mark on: the same match again, and he presses in that step
      for (const m of W.clashes) if (m.down) anew.push(retry(seed, eager, m));      // and every one in which his button is still down from the press before
    }
    places(L, 5 * N); check('topu süren sürdüğü adamda kalır', !all(L, 'ball').length && sum(L, 'held') > 500 * N, `${sum(L, 'held')} adım${some(all(L, 'ball'))}`); check('pas beklenen adam, kendisi istemedikçe alınmaz', !all(L, 'due').length && sum(L, 'due') > 50 * N, `${sum(L, 'due')} adım${some(all(L, 'due'))}`);
    check('tuş vaat edilen adamı o adımda verir', !all(L, 'promise').length && sum(L, 'right') > 5 * N, `${sum(L, 'right')}/${sum(L, 'asked')}, ${sum(L, 'first')} kez top geldi ya da eşi aynı adama bastı${some(all(L, 'promise'))}`);
    const J = judge(again), K = judge(anew); check('oyun işaretli adamı tam o adımda eşine verirken basan yine onu alır, eşi onun bıraktığı yere atılmaz', J.kept > N && J.ok, J.info); for (const t of J.back) tell(`doğal devralma: ${t}`);
    // a button that is only still down asks for nobody: he keeps the man he has just taken with it. Let go and pressed anew it is a press like any other
    check('önceki basıştan inik kalan düğme yeni basış sayılmaz, az önce aldığı adamda kalır; bırakıp yeniden basınca işaretliyi alır', !all(L, 'down').length && K.ok, `${K.info}${some(all(L, 'down'))}`); for (const t of K.back) tell(`doğal devralma: ${t}`);
    const gloves = Math.max(...L.map((w) => w.gloves)); check('beklemek kimseyi kalede bırakmaz, maçlar biter', gloves <= GLOVES && ends === N, `${N} maç, topsuz kaleci en çok ${gloves} adım`); tell(`${clashes} kez oyun birinin işaretli adamını eşine verdi; duran toplarda ${sum(L, 'dealt')} kez eşin yerine geçildi`);
  }

  // ----------------------------------------------------------------
  head('3. KALABALIKTA, KİMSE BASMADAN');
  { // where it comes from: one of them lies on the grass or slides, the ball is near and the game looks for somebody else for both of them in the same step
    const L: Seats[] = []; let both = 0, down = 0;
    for (let i = 0; i < 150 * N; i++) {
      const s = new Sim({ half: 600, difficulty: 0.76, seed: 7000 + i, human: true, seats: [0, 0] }, [0.8, 0.82]), R = new Rng(i + 1), W = new Seats(s), C = s.people.all, foe = s.ps[18], b = s.ball, I = [newInput(), newInput()], own = s.mates(0).filter((p) => p.idx); s.set = null; s.setPhase('play'); L.push(W);
      for (const p of own) { const a = R.range(0, Math.PI * 2), r = R.range(1.5, 26); Object.assign(p, { x: Math.sin(a) * r, z: Math.cos(a) * r, face: R.range(0, Math.PI * 2) }); } for (const p of s.mates(1)) if (p.idx && p !== foe) p.x = s.dir[0] * 44; Object.assign(foe, { x: 0, z: 0, face: -s.dir[0] * Math.PI / 2 }); s.putBall(-s.dir[0] * 0.5, 0); if (i % 2) s.gain(foe); else Object.assign(b, { vx: R.range(-7, 7), vz: R.range(-7, 7) }); read(s);
      const a = R.int(0, 9), c = (a + R.int(1, 9)) % 10; C[0].man = own[a]; C[1].man = own[c]; const fall = C.map(() => R.int(2, 30)), how = C.map(() => R.next());
      for (let t = 0; t < 70 && s.phase === 'play'; t++) { C.forEach(({ man: p }, n) => { if (t !== fall[n] || p.state !== 'move' || p === b.owner) return; if (how[n] < 0.45) { s.knock(p, 1, 1, 0.6); down++; } else if (how[n] < 0.7) s.slide(p); }); W.before(); const was = C.map((x) => x.man); s.step(DT, I); W.after(I); s.events.length = 0; if (C.every((x, n) => x.man !== was[n])) both++; }
    }
    places(L, 20 * N); tell(`${150 * N} sahne, ${down} kez yere düştüler, ${both} kez iki kişinin adamı aynı adımda değişti`);
  }
  finish();
}
if (import.meta.main !== false) main();      // not when seatball.ts asks for what is in here. A Node that does not know this word runs it all the same: nothing passes without having been run
