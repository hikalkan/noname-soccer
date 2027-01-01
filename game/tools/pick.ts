// node tools/pick.ts - the change button around the very moment in which one of ours wins the ball: in the step of the press, just before it and just after it.
// The marked man is a promise, but whoever has really won the ball is played at once (or as soon as his lunge is over), and a finger that was on its way to the marked man does nothing with the ball: no trick out of a press for a man, and no lunge of the man it gives.
// First out of duels put together by hand, played again with the press in another step, then out of whole matches. guides.ts and selection.ts look at everything else the button promises
import { Rng } from '../src/core/math.ts';
import type { Control } from '../src/game/control.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60; let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t), some = (w: readonly string[]) => (w.length ? `, ${w.length} yanlış: ${w.slice(0, 4).join(', ')}` : '');
const SEATS: Record<string, readonly Side[]> = { 'tek kişi': [0], 'karşılıklı': [0, 1], 'aynı takım': [0, 0] };
/** in steps after the ball was won: a press up to SOON was meant for the picture before (BLIND in control.ts), one from LATER on asks for a trick. In between lies the tenth part of a second in which it is both. EYES = the longest a ball waits for the end of a lunge */
const SOON = 10, LATER = 13, EYES = 13;

const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
const run = (I: Input, x: number, z: number) => { const l = Math.max(1, Math.hypot(x, z)); I.mx = x / l; I.mz = z / l; };
/** everything `skill` asks for is there: pressed now it is a trick */
const ready = (s: Sim, p: Pl) => s.phase === 'play' && s.ball.owner === p && p.idx > 0 && p.state === 'move' && p.trickCd <= 0 && s.ball.y <= 0.4;
const tricked = (E: readonly Ev[], p: Pl) => E.some((e) => e.e === 'trick' && e.p === p);

/** Whoever of ours has the ball at his feet is played by somebody, and a man in the middle of his lunge does not wait for that for long */
class Guard {
  alone = 0; longest = 0; private wait = 0;
  look(s: Sim) { const o = s.ball.owner, free = s.phase === 'play' && !s.pk && !s.so && !!o?.idx && s.manned(o.team) && !s.who(o); if (free && o!.state !== 'charge') this.alone++; this.wait = free && o!.state === 'charge' ? this.wait + 1 : 0; this.longest = Math.max(this.longest, this.wait); }
}
/** What his own buttons make of his man, apart from what the computer has begun with that one in the same step before they were asked. A lunge without a press is one the man makes by himself, and nobody whom the change button has only just given does that */
class Lunges {
  /** men taken right beside the ball while the challenge button was still held */ held = 0; /** lunges without a press, whoever made them */ self = 0; rash: string[] = [];
  watch(s: Sim, c: Control) {
    const step = c.step; let at = -99, got: Pl | null = null; c.step = (dt, I) => {
      const was = c.man, up = s.mates(c.team).filter((p) => p.state === 'move'), b = s.ball; step.call(c, dt, I); const p = c.man; if (I.change.pressed && p !== was) { at = s.tick; got = p; if (I.tackle.down && I.tackle.t > 0.4 && b.owner && b.owner.team !== c.team && Math.hypot(b.x - p.x, b.z - p.z) < 1.7) this.held++; }
      if ((p.state !== 'charge' && p.state !== 'slide') || !up.includes(p) || I.tackle.pressed || I.slide.pressed) return; this.self++; if (p === got && s.tick - at <= SOON) this.rash.push(`${s.cfg.seed}:${s.tick}+${s.tick - at}`);
    };
  }
}

// ------------------------------------------------------------------
head('1. TOPUN KAZANILDIĞI ADIMIN ÇEVRESİNDE');
/** One of ours goes at a rival with the ball, everybody else is where he stands at a kick-off: head on, from the side or level with him, with or without the challenge button. `see` gets every step and ends the scene with false; `press` = the step in which the change button goes down.
 *  With `hunt` a second one of ours is just as near, the challenge button is held all the time and the change button goes down as soon as the marked man has the ball before his feet */
const duel = (n: number, seats: readonly Side[], press: number, see: (s: Sim, t: number, before: { man: Pl; owner: Pl | null; next: Pl | null; ready: boolean }, E: readonly Ev[]) => boolean, hunt?: Lunges) => {
  const s = new Sim({ half: 600, difficulty: [0.45, 0.76, 0.95][n % 3], seed: 1 + n, human: true, seats }, [0.8, 0.82]), R = new Rng(n + 1), c = s.me, p = s.ps[6], o = s.ps[18], b = s.ball, I = seats.map(() => newInput()), a = R.range(0, Math.PI * 2), way = R.range(-0.9, 0.9), far = R.range(2, 7); s.set = null; s.setPhase('play'); s.events.length = 0;
  Object.assign(o, { x: R.range(-14, 14), z: R.range(-10, 10), face: a, vx: Math.sin(a) * 6, vz: Math.cos(a) * 6 }); Object.assign(p, { x: o.x + Math.sin(a + way) * far, z: o.z + Math.cos(a + way) * far, face: a + Math.PI, vx: 0, vz: 0 }); s.putBall(o.x + Math.sin(a) * 0.5, o.z + Math.cos(a) * 0.5); s.gain(o); s.ctrl = p; if (seats[1] === 1) s.people.give(s.people.all[1], o); if (hunt) { Object.assign(s.ps[7], { x: o.x + Math.sin(a - way - 0.4) * far, z: o.z + Math.cos(a - way - 0.4) * far, face: a + Math.PI, vx: 0, vz: 0 }); if (c.mate) c.mate.auto = false; /* he stays out of it */ hunt.watch(s, c); } c.promise();
  const foot = R.chance(0.5), sprint = R.chance(0.7), first = R.int(4, 30), again = R.int(14, 40);
  for (let t = 0; t < 150; t++) {
    s.people.all.forEach((h, i) => { const m = h.man, J = I[i], own = b.owner === m; if (own) run(J, s.goalX(h.team) - m.x, -m.z * 0.3); else if (h.team || !i) run(J, b.x + b.vx * 0.2 - m.x, b.z + b.vz * 0.2 - m.z); else run(J, 0, 0); J.sprint = sprint; });
    hold(I[0], 'tackle', !!hunt || (foot && b.owner?.team === 1 && t >= first && (t - first) % again < 3 && Math.hypot(b.x - c.man.x, b.z - c.man.z) < 2.6)); const q = c.next; if (hunt && press < 0 && t > 26 && q && b.owner?.team === 1 && Math.hypot(b.x - q.x, b.z - q.z) < 1.7) press = t; hold(I[0], 'change', t === press); const before = { man: c.man, owner: b.owner, next: c.next, ready: ready(s, c.man) }; s.step(DT, I); if (!see(s, t, before, s.events.splice(0))) return;
  }
};
for (const [name, seats] of Object.entries(SEATS)) {
  const N = 260, wrong: Record<'step' | 'before' | 'soon' | 'later', string[]> = { step: [], before: [], soon: [], later: [] }, n = { feet: 0, lunge: 0, rival: 0, before: 0, soon: 0, could: 0, later: 0 }, G = new Guard(), L = new Lunges();
  for (let i = 0; i < N; i++) {
    duel(i, seats, -1, (s) => { G.look(s); return s.phase === 'play'; }, L);
    // the scene as it is without the button: when does his man win the ball?
    let won = -1, robbed = false; duel(i, seats, -1, (s, t, was) => { const o = s.ball.owner; if (o && o === s.me.man && o !== was.owner && was.man === o && was.next && t > 6) { won = t; robbed = was.owner?.team === 1; } return won < 0 && s.phase === 'play'; }); if (won < 0) continue; const id = `#${i}@${won}`;
    // the button in that very step or a moment before: it gives the marked man, unless one of ours has the ball now. On his feet he is played at once, out of a lunge when that is over
    for (const early of [0, 2, 6]) { let q: Pl | null = null, p: Pl | null = null; const say = early ? wrong.before : wrong.step; duel(i, seats, won - early, (s, t, was, E) => {
      G.look(s); const c = s.me, o = s.ball.owner; if (t < won - early) return true; if (s.phase !== 'play') return false; if (t === won - early) { q = was.next; p = was.man; if (!q || was.owner?.team === 0) return false; }
      if (E.some((e) => e.e === 'trick' && !e.p.team)) { say.push(`${id} çalım`); return false; } if (o !== p || !o) { if (t === won - early && c.man !== q && c.man !== o && c.man !== s.ball.target) say.push(`${id} ${q!.id}→${c.man.id}`); return t < won + 3; }
      if (o.state === 'charge' && c.man === q) { if (t === won) n.lunge++; return true; } if (c.man !== o) say.push(`${id} top ${o.id}, oynanan ${c.man.id}`); else if (early) n.before++; else { n.feet++; if (robbed) n.rival++; } return false;
    }); }
    // the button a moment after it: up to SOON steps it was meant for the man with the mark, and he has the ball now. From LATER on it is the trick again
    for (const late of [1, 2, 4, 7, SOON, LATER, 18, 30]) duel(i, seats, won + late, (s, t, was, E) => {
      G.look(s); if (t < won + late) return s.phase === 'play' && (t < won || s.ball.owner === s.me.man); if (was.owner !== was.man || !was.ready) return false; const did = tricked(E, was.man);
      if (late >= LATER) { n.could++; if (did) n.later++; else wrong.later.push(`${id}+${late}`); } else { n.soon++; if (did || (s.ball.owner === was.man && s.me.man !== was.man)) wrong.soon.push(`${id}+${late}`); } return false;
    });
  }
  check(`${name}: tam o adımda basınca topu ayakta kazanan oynanır, yoksa işaretli adam`, !wrong.step.length && n.feet > 20 && n.rival > 0, `${n.feet} kez ayakta, ${n.rival} kez rakibin ayağından; ${n.lunge} kez hamleyle${some(wrong.step)}`); check(`${name}: az önce basınca da`, !wrong.before.length && n.before > 10, `${n.before} kez${some(wrong.before)}`);
  check(`${name}: topu kazandıktan hemen sonra gelen basış çalıma dönmez, adamı da almaz`, !wrong.soon.length && n.soon > 60, `${n.soon} basış${some(wrong.soon)}`); check(`${name}: topu gördükten sonra basınca çalım yine hazır`, !wrong.later.length && n.later > 30, `${n.later}/${n.could}${some(wrong.later)}`);
  check(`${name}: müdahale tuşu basılı kalmışken alınan adam hemen dalmaz, sonra yine girer`, !L.rash.length && L.held > 20 && L.self > 20, `${L.held} kez topun yanındaki adama geçildi, ${L.self} kez adam kendi girdi${some(L.rash)}`);
  check(`${name}: top hiçbir adımda sahipsiz kalmaz`, G.alone === 0 && G.longest <= EYES, `hamlenin sonu en çok ${G.longest} adım beklendi`);
}

// ------------------------------------------------------------------
head('2. BÜTÜN MAÇLARDA');
/** Somebody at the buttons, as in selection.ts: the change button is not his */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 40;
  constructor(seed: number) { this.R = new Rng(seed); }
  step(s: Sim, c: Control): Input {
    const { I, R } = this, p = c.man, b = s.ball, gx = s.goalX(c.team), own = b.owner === p, set = s.set?.taker === p, press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 12; };
    let x = own || set ? gx - Math.sign(gx) * 5 - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * 0.3 : b.z + b.vz * 0.25 - p.z; const l = Math.hypot(x, z) || 1, dg = Math.hypot(gx - p.x, p.z); I.sprint = Math.sin(s.now * 0.9 + p.id) > -0.4; this.wait--;
    if (s.pk && s.phase !== 'play') { x = 0; z = Math.sin(s.now * 3 + p.id); if (s.pk.taker === p && !this.key && this.wait < 0 && s.phaseT > 0.7) press('shoot', 31); }
    else if (!this.key && this.wait < 0) {
      if (set && s.phase !== 'play') press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(4, 30));
      else if (own) { if (dg < 23) press('shoot', R.int(14, 40)); else if (R.chance(0.04)) press(R.pick(['pass', 'pass', 'through', 'lob']), R.int(4, 30)); }
      else if (b.owner && b.owner.team !== c.team && l < 4 && R.chance(0.06)) press(R.pick(['tackle', 'tackle', 'slide']), R.int(3, 40));
    }
    run(I, x, z); if (--this.left < 0) this.key = ''; for (const k of BTNS) if (k !== 'change') hold(I, k, this.key === k); return I;
  }
}
/** what the game does around the simulation: everybody back after a goal, on after the break */
const usher = (s: Sim) => { if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); };
for (const [name, seats] of Object.entries(SEATS)) {
  const N = 6, G = new Guard(), L = new Lunges(), soon: string[] = [], later: string[] = []; let ends = 0, early = 0, could = 0, back = 0, turn = 0;
  for (let g = 0; g < N; g++) {
    const seed = 5000 + g, s = new Sim({ half: 60, difficulty: [0.45, 0.76, 0.95][seed % 3], seed, human: true, extra: seed % 4 === 1, style: STYLES[seed % 5], seats }, [0.8, 0.82]), C = s.people.all, R = new Rng(seed), hands = seats.map((_, i) => new Hand(seed * 7 + i + 1)), due = C.map(() => ({ man: null as Pl | null, won: 0, at: -1 })), next = C.map((_, i) => 60 + i * 13); s.setPhase('kickoff');
    for (const c of C) L.watch(s, c);
    for (let t = 0; t < 60 * 700 && s.phase !== 'full'; t++) {
      // he presses for the marked man every now and then, and each time his own one wins the ball a little later than the time before
      const men = C.map((c) => c.man), marks = C.map((c) => c.next), owner = s.ball.owner, can = C.map((c) => ready(s, c.man)), mine = C.map((c, i) => t === due[i].at && owner === c.man && due[i].man === c.man), I = C.map((c, i) => { const J = hands[i].step(s, c), on = mine[i] || (!!marks[i] && t >= next[i]); if (on) next[i] = t + R.int(14, 60); hold(J, 'change', on); return J; });
      s.step(DT, I); const E = s.events.splice(0), o = s.ball.owner; G.look(s);
      C.forEach((c, i) => {
        const d = due[i]; if (mine[i] && I[i].change.pressed) { const k = t - d.won, did = tricked(E, men[i]), say = `${seed}:${s.tick}+${k}`; if (k <= SOON) { early++; if (did || (o === men[i] && s.phase === 'play' && c.man !== o)) soon.push(say); } else if (k >= LATER && can[i]) { could++; if (!did) later.push(say); } }
        // the ball is his now, and a step ago the button still meant somebody else: because it was not ours, or because it has waited for the end of a lunge
        const waited = o === owner && c.man !== men[i]; if (o && o === c.man && o.idx && s.phase === 'play' && ((o !== owner && marks[i]) || waited)) { if (waited) back++; Object.assign(d, { man: o, won: t, at: t + 1 + (turn++ * 5) % 24 }); }
      }); usher(s);
    }
    if (s.phase === 'full') ends++;
  }
  check(`${name}: topu yeni kazananın elinde erken basış çalıma dönmez, adam da değişmez`, !soon.length && early > 20, `${early} basış, ${back} kez hamleden sonra devralındı${some(soon)}`); check(`${name}: bir bakışlık süre sonra çalım hep hazır`, !later.length && could > 5, `${could - later.length}/${could}${some(later)}`);
  check(`${name}: tuşla alınan adam da müdahale tuşuna basılmadan hemen dalmaz`, !L.rash.length && L.self > 0, `${L.self} kez adam kendi girdi${some(L.rash)}`);
  check(`${name}: ayağında top olan sahipsiz kalmaz, maçlar biter`, G.alone === 0 && G.longest <= EYES && ends === N, `${N} maç, hamlenin sonu en çok ${G.longest} adım beklendi`);
}

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
