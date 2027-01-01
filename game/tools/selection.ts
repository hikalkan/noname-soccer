// node tools/selection.ts [matches] - the change button gives the man who carries the mark: in every step of whole matches, for one and for two, with the game changing men or only the button, from Q and LB at any frame rate.
// guides.ts looks at the same promise from the side of the mark; here every press that goes elsewhere has to have one of two reasons: the ball has come to one of ours in that very step, or the other person has pressed for the same man
// How often the ball does that is a share of a few in a thousand, and a handful of matches cannot tell it from its limit. So for this one number every way of playing goes on after its [matches], match by match in the same order and with the same
// hands, until SAMPLE presses on a mark have been counted. Only the number of presses ends it, never what came of them, and always at the end of a match. Every press of every match counts; the share in the first [matches] is shown next to it.
// All other checks look at the first [matches], as ever; whatever breaks one of their rules in the matches after that is an error too
import { Rng } from '../src/core/math.ts';
import { Seat } from '../src/core/input.ts';
import type { Control } from '../src/game/control.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, N = Math.max(1, +(process.argv[2] ?? 6) || 6); let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t), tell = (t: string) => console.log(`    bilgi: ${t}`);
const SEATS: Record<string, readonly Side[]> = { 'tek kişi': [0], 'karşılıklı': [0, 1], 'aynı takım': [0, 0] };
/** the longest that anything waits for the eyes of a person, in steps: BLIND in control.ts, and one for the step it begins in */
const EYES = 13;
/** the ball may come in between in so many of the presses on a mark, and so many presses have to be looked at to say so: at the limit that is 30 times */
const RARE = 0.005, SAMPLE = 6000;
/** matches after which there have to be that many: 60 in each is what the first check asks for. With fewer the share is an error, not a search without end */
const MOST = SAMPLE / 60;

/** Somebody at the buttons: runs, passes, lobs, shoots and tackles. The change button is pressed by whoever looks at the mark, not by him */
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
    const m = Math.max(1, Math.hypot(x, z)); I.mx = x / m; I.mz = z / m; if (--this.left < 0) this.key = ''; for (const k of BTNS) if (k !== 'change') hold(I, k, this.key === k); return I;
  }
}
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** a tap of one step */
const tap = (I: Input, on: boolean) => { const q = I.change; q.pressed = q.down = on; q.released = false; q.t = 0; };
/** what the game does around the simulation: everybody back after a goal, on after the break */
const usher = (s: Sim) => { if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); };
const kickOff = (seed: number, seats: readonly Side[], auto = true) => { const s = new Sim({ half: 60, difficulty: [0.45, 0.76, 0.95][seed % 3], seed, human: true, extra: seed % 4 === 1, style: STYLES[seed % 5], seats }, [0.8, 0.82]); s.setPhase('kickoff'); for (const c of s.people.all) c.auto = auto; return s; };

/** Looks over everybody's shoulder: before a step at the marks, after it at who plays whom */
class Watch {
  presses = 0; right = 0; ball = 0; shared = 0; swapped = 0; tricks = 0; twins = 0; nobody = 0; lunges = 0; longest = 0; whistle = 0; hidden = 0; /** the game has given him the man with the mark, and he pressed for him a moment later */ late = 0; kept = 0; wrong: string[] = [];
  /** a mark that could be seen when he made up his mind, a fifth of a second before he pressed: still the same man? */ eyed = 0; same = 0;
  /** whose mark it is before the step, nobody's while the button would do something else */ shown: (Pl | null)[] = []; private men: Pl[] = []; /** his side has the ball or a pass is on its way: then the button is there for other things */ private mine: boolean[] = []; private gave: { n: number; man: Pl }[] = []; private since: number[]; private last: (Pl | null)[]; private seen: (Pl | null)[][]; private waiting = 0; private n = 0; private s: Sim;
  constructor(s: Sim) { this.s = s; const C = s.people.all; this.since = C.map(() => 0); this.last = C.map(() => null); this.seen = C.map(() => []); this.gave = C.map((c) => ({ n: -99, man: c.man })); }
  before() {
    const C = this.s.people.all; this.n++; this.shown = C.map((c) => c.next); this.men = C.map((c) => c.man); this.mine = C.map((c) => (this.s.ball.owner ?? this.s.ball.target)?.team === c.team);
    this.shown.forEach((q, i) => { this.since[i] = q === this.last[i] ? this.since[i] + 1 : 0; this.last[i] = q; this.seen[i].push(this.since[i] >= 11 ? q : null); if (this.seen[i].length > EYES) this.seen[i].shift(); });
  }
  /** so many steps ago the game gave him, by itself, the man who had the mark */
  ago(i: number) { const g = this.gave[i]; return g.man === this.s.people.all[i].man ? this.n - g.n : 99; }
  after(I: readonly Input[], E: readonly Ev[]) {
    const { s, n, men, shown } = this, C = s.people.all, b = s.ball, o = b.owner, live = s.phase === 'play' && !s.pk && !s.so; if (C.length > 1 && C[0].man === C[1].man) this.twins++;
    // whoever has the ball at his feet is played by somebody; only a man in the middle of his lunge waits for that, and not for long
    const alone = live && !!o?.idx && s.manned(o.team) && !s.who(o); if (alone && o!.state === 'move') this.nobody++; if (alone && o!.state === 'charge') { if (!this.waiting) this.lunges++; this.longest = Math.max(this.longest, ++this.waiting); } else this.waiting = 0;
    C.forEach((c, i) => {
      const q = shown[i], g = this.gave[i], ours = o?.team === c.team && o.state !== 'charge', sent = !o && b.target?.team === c.team && E.some((e) => e.e === 'kick' && e.p.team === c.team), m = c.mate, j = m ? C.indexOf(m) : -1;
      if (!I[i].change.pressed) { if (live && c.man !== men[i] && c.man === q && o?.team !== c.team && !(m && m.man === men[i])) this.gave[i] = { n, man: q }; return; } if (!live) { this.whistle++; return; }
      if (g.man === men[i] && n - g.n < EYES - 1 && !q && !this.mine[i]) { this.late++; if (c.man === g.man || ours || sent) this.kept++; } const eye = this.seen[i][0]; if (eye && (q || this.ago(i) < EYES)) { this.eyed++; if (c.man === eye) this.same++; }
      if (!q) { this.hidden++; return; } this.presses++; if (E.some((e) => e.e === 'trick' && e.p === c.man)) this.tricks++;
      if (c.man === q) { this.right++; if (m && m.man === men[i] && !I[j].change.pressed) this.swapped++; } else if (m && shown[j] === q && I[j].change.pressed && (m.man === q || (ours && m.man === o))) this.shared++; /* the other one had him, if only until the ball gave that one somebody else */ else if ((ours && c.man === o) || (sent && c.man === b.target) || ((ours || sent) && c.man === men[i])) this.ball++; else this.wrong.push(`${s.cfg.seed}:${s.tick} ${q.id}→${c.man.id}`);
    });
  }
}
/** the same for many matches at once */
const sum = (L: Watch[], k: { [K in keyof Watch]: Watch[K] extends number ? K : never }[keyof Watch]) => L.reduce((a, w) => a + w[k], 0);
const some = (L: Watch[]) => { const w = L.flatMap((x) => x.wrong); return w.length ? `, ${w.length} yanlış: ${w.slice(0, 4).join(', ')}` : ''; };
/** One whole match with the change button pressed all the way through. Number g is always the same match with the same hands, however many are played */
const play = (g: number, seats: readonly Side[], auto: boolean) => {
  const seed = 2000 + g, s = kickOff(seed, seats, auto), C = s.people.all, W = new Watch(s), R = new Rng(seed * 3 + 1), hands = seats.map((_, i) => new Hand(seed * 7 + i + 1)), soon = seats.map((_, i) => 60 + i * 13), late = seats.map(() => 0); let steps = 0, cost = 0, asked = 0;
  for (let n = 0; n < 60 * 700 && s.phase !== 'full'; n++) {
    W.before(); if (n % 50 === 0) { const t = performance.now(); for (let k = 0; k < 20; k++) for (const c of C) void c.next; cost += performance.now() - t; asked += 20; }
    // now and then, now and then both at once, and sometimes a moment after the game has already done what he wanted: his finger was on its way
    const both = n % 211 === 0, I = C.map((c, i) => { const J = hands[i].step(s, c), a = W.ago(i); if (a === 1) late[i] = R.chance(0.5) ? n + R.int(0, 9) : 0; const on = both || n >= soon[i] || n === late[i]; if (n >= soon[i]) soon[i] = n + R.int(14, 90); tap(J, on); return J; });
    s.step(DT, I); W.after(I, s.events.splice(0)); usher(s); steps++;
  }
  return { W, full: s.phase === 'full', steps, cost, asked };
};
/** the other rules of the first two parts that hold in every single match, and how often these matches break them */
const broken = (L: Watch[], auto: boolean) => Object.entries({
  'bir oyuncuda iki kişi': sum(L, 'twins'), 'sahipsiz top': sum(L, 'nobody'), 'çalıma dönen basış': sum(L, 'tricks'),
  'uzun bekleyiş': L.filter((w) => w.longest > EYES).length, 'geri alınan adam': auto ? sum(L, 'late') - sum(L, 'kept') : 0,
}).filter(([, n]) => n);

// ------------------------------------------------------------------
for (const [auto, title] of [[true, '1. TUŞ İŞARETLİ ADAMI VERİR, OTOMATİK SEÇİM AÇIK'], [false, '2. ELLE SEÇİMDE DE']] as const) {
  head(title); for (const [name, seats] of Object.entries(SEATS)) {
    const L: Watch[] = []; let ends = 0, steps = 0, cost = 0, asked = 0;
    for (let g = 0; g < N; g++) { const m = play(g, seats, auto); L.push(m.W); steps += m.steps; cost += m.cost; asked += m.asked; if (m.full) ends++; }
    const all = sum(L, 'presses'), right = sum(L, 'right'), ball = sum(L, 'ball'), shared = sum(L, 'shared');
    check(`${name}: işaret varken basınca hep o adam`, all > 60 * N && right + ball + shared === all && !some(L), `${right}/${all}, ${ball} kez top tam o adımda bize geçti${seats[0] === seats[1] ? `, ${shared} kez iki kişi aynı adama bastı` : ''}${some(L)}`);
    // the share alone goes on from here, see above: what has come out so far has no say in it
    const X: Watch[] = []; let total = all, open = 0; while (total < SAMPLE && N + X.length < MOST) { const m = play(N + X.length, seats, auto); X.push(m.W); total += m.W.presses; if (!m.full) open++; }
    const came = ball + sum(X, 'ball'), share = (k: number, n: number) => `%${((k / n) * 100).toFixed(2)}, ${k}/${n}`; check(`${name}: topun araya girmesi ender`, total >= SAMPLE && came <= total * RARE, `${N + X.length} maç ${share(came, total)}; ilk ${N} maç ${share(ball, all)}`);
    if (X.length) { const B = broken(X, auto); if (open) B.push(['bitmeyen maç', open]); check(`${name}: oran için eklenen ${X.length} maçta da yanlış adam yok, kurallar bozulmaz`, !some(X) && !B.length, `${total - all} basış${some(X)}${B.map(([k, n]) => `, ${n} ${k}`).join('')}`); }
    if (seats[0] === seats[1]) check(`${name}: aynı anda aynı adama basan iki kişiden biri onu, öteki başkasını alır`, shared > 0 && sum(L, 'twins') === 0, `${shared} kez; ${sum(L, 'swapped')} kez oyunun o adımda eşe verdiği adam basana geçti`);
    check(`${name}: bir oyuncuda iki kişi yok, ayağında top olan sahipsiz kalmaz, maçlar biter`, sum(L, 'twins') === 0 && sum(L, 'nobody') === 0 && ends === N, `${N} maç, ${steps} adım`); check(`${name}: adam isteyen basış çalıma dönmez`, sum(L, 'tricks') === 0);
    const longest = Math.max(...L.map((w) => w.longest)); check(`${name}: hamlesiyle topu kazanan, seçilen adamı en çok bir bakışlık bekler`, longest <= EYES, `${sum(L, 'lunges')} kez, en uzun ${longest} adım`);
    const gone = sum(L, 'late'); if (auto) check(`${name}: oyun işaretli adamı az önce verdiyse geç gelen basış onu geri almaz`, gone > 0 && sum(L, 'kept') === gone, `${sum(L, 'kept')}/${gone}`);
    tell(`görüp ${EYES - 1} adım (0,2 s) sonra basan, gördüğü adamı ${sum(L, 'same')}/${sum(L, 'eyed')} kez aldı; kalanında sıra o arada değişti. İşaret sorusu ${((cost / asked) * 1000).toFixed(1)} µs`);
  }
}

// ------------------------------------------------------------------
head('3. Q VE LB, HER EKRAN HIZINDA');
{
  type Dev = 'kb' | 'pad'; const RIGS: [string, readonly Side[], readonly Dev[]][] = [['tek kişi, Q', [0], ['kb']], ['tek kişi, LB', [0], ['pad']], ['karşılıklı, Q ve LB', [0, 1], ['kb', 'pad']], ['aynı takım, LB ve LB', [0, 0], ['pad', 'pad']]];
  for (const [name, seats, devs] of RIGS) for (const hz of [30, 60, 144]) {
    const L: Watch[] = []; let taps = 0, used = 0, twice = 0, drift = 0;
    for (let g = 0; g < Math.max(1, Math.round(N / 3)); g++) {
      const seed = 3000 + g, s = kickOff(seed, seats), C = s.people.all, W = new Watch(s), R = new Rng(seed + hz), hands = seats.map((_, i) => new Hand(seed * 5 + i + 1)), pads = seats.map(() => ({ buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] })), keys = new Set<string>(); L.push(W);
      const seat = devs.map((d) => { const q = new Seat(); q.kb = d === 'kb'; q.device = d; return q; }), soon = seats.map((_, i) => 1 + i * 0.3), up = seats.map(() => 0), open = seats.map(() => false); let time = 0, acc = 0, mark = C.map((c) => c.next);
      while (s.phase !== 'full' && time < 700) {
        time += 1 / hz; acc += 1 / hz; const edge = new Set<string>();
        seat.forEach((q, i) => { // a finger goes down for a tenth of a second, whenever it likes between two pictures
          const was = up[i] > 0; if (time >= soon[i]) { up[i] = time + 0.1; soon[i] = time + R.range(0.3, 1.6); } const on = up[i] > time; if (!on) up[i] = 0; if (devs[i] === 'kb') { if (on && !was) edge.add('KeyQ'); if (on) keys.add('KeyQ'); else keys.delete('KeyQ'); } else pads[i].buttons[4].pressed = on; if (on && !was) { taps++; open[i] = true; }
          q.read(1 / hz, keys, edge, devs[i] === 'pad' ? (pads[i] as unknown as Gamepad) : undefined, null);
        });
        for (let first = true; acc >= DT && s.phase !== 'full'; first = false) {
          acc -= DT; W.before(); if (first) W.shown.forEach((q, i) => { if (q !== mark[i]) drift++; }); const I = C.map((c, i) => ({ ...hands[i].step(s, c), change: seat[i].I.change })); s.step(DT, I); W.after(I, s.events.splice(0));
          seat.forEach((q, i) => { if (q.I.change.pressed) { if (open[i]) used++; else twice++; open[i] = false; } q.I.change.pressed = q.I.change.released = false; }); usher(s); mark = C.map((c) => c.next);      // the last of them is what the picture shows
        }
      }
    }
    const all = sum(L, 'presses'), right = sum(L, 'right'), rest = sum(L, 'ball') + sum(L, 'shared'); check(`${name}, ${hz} Hz`, all > 10 && right + rest === all && !some(L) && drift === 0 && twice === 0 && taps - used <= L.length * seats.length && sum(L, 'twins') === 0, `${right}/${all}${rest ? `, ${rest} kez top ya da eş araya girdi` : ''}, ${taps} basış bir kez sayıldı${some(L)}`);
  }
}

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
