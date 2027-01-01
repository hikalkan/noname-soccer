// node tools/guides.ts - help on the pitch and how men are changed: what is chosen is kept, the mark shows the man the button really gives, the ring lies where the ball really comes down, and none of it moves a blade of grass in the match
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import type { Control } from '../src/game/control.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input, type Pl } from '../src/game/types.ts';
import { GUIDE_KEYS, GUIDES, Guides, type GuideState } from '../src/guides.ts';
import { Landing, Pointers, type Fall } from '../src/render/pointers.ts';

const DT = 1 / 60, COLORS = ['#ffd21f', '#2fc0ff']; let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);

/** Somebody at the buttons: runs, passes, lobs, shoots, tackles and changes men, everything through the input and nothing else */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 40;
  constructor(seed: number) { this.R = new Rng(seed); }
  step(s: Sim, c: Control): Input {
    const { I, R } = this, p = c.man, b = s.ball, gx = s.goalX(c.team), own = b.owner === p, set = s.set?.taker === p, press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 12; };
    let x = own || set ? gx - Math.sign(gx) * 5 - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * 0.3 : b.z + b.vz * 0.25 - p.z; const l = Math.hypot(x, z) || 1, dg = Math.hypot(gx - p.x, p.z); I.sprint = Math.sin(s.now * 0.9 + p.id) > -0.4; this.wait--;
    if (s.pk && s.phase !== 'play') { x = 0; z = Math.sin(s.now * 3 + p.id); if (s.pk.taker === p && !this.key && this.wait < 0 && s.phaseT > 0.7) press('shoot', 31); }
    else if (!this.key && this.wait < 0) {
      if (set && s.phase !== 'play') press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(4, 30));
      else if (own) { if (dg < 23) press('shoot', R.int(14, 40)); else if (R.chance(0.04)) press(R.pick(['pass', 'pass', 'through', 'lob', 'lob', 'change']), R.int(4, 30)); }
      else if (b.owner && b.owner.team !== c.team && l < 4 && R.chance(0.06)) press(R.pick(['tackle', 'tackle', 'slide']), R.int(3, 40)); else if (R.chance(0.012)) press('change', 3);
    }
    const m = Math.max(1, Math.hypot(x, z)); I.mx = x / m; I.mz = z / m; if (--this.left < 0) this.key = ''; for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** what the game does around the simulation: everybody back after a goal, on after the break */
const usher = (s: Sim) => { if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); };
/** a whole match, every step of it in one number */
class Print {
  h = 2166136261; private add(v: number) { this.h = Math.imul(this.h ^ Math.round(v * 1e6), 16777619) >>> 0; } get hex() { return this.h.toString(16).padStart(8, '0'); }
  mark(s: Sim) { const b = s.ball; for (const v of [b.x, b.y, b.z, b.vx, b.vy, b.vz, s.score[0], s.score[1], s.meter[0], s.rng.s]) this.add(v); for (const c of s.people.all) for (const v of [c.man.id, c.aimAt?.id ?? -1, c.charge, c.cue]) this.add(v); for (const p of s.ps) { this.add(p.x); this.add(p.z); this.add(p.face); this.add(p.t); } }
}
const SEATS: Record<string, readonly Side[]> = { 'tek kişi': [0], 'karşılıklı': [0, 1], 'aynı takım': [0, 0] };
/** one match with a hand in every seat, or its beginning up to the step with the number `till`; `before` and `after` see every step */
const play = (seed: number, seats: readonly Side[], o: { half?: number; auto?: boolean; till?: number; before?: (s: Sim, I: Input[]) => void; after?: (s: Sim, E: readonly Ev[]) => void } = {}) => {
  const s = new Sim({ half: o.half ?? 60, difficulty: [0.45, 0.76, 0.95][seed % 3], seed, human: true, extra: seed % 4 === 1, style: STYLES[seed % 5], seats }, [0.8, 0.82]), hands = seats.map((_, i) => new Hand(seed * 7 + i + 1)), H = new Print(); s.setPhase('kickoff'); if (o.auto === false) for (const c of s.people.all) c.auto = false; let n = 0;
  for (; n < 60 * 700 && s.phase !== 'full' && s.tick < (o.till ?? Infinity); n++) { const I = s.people.all.map((c, i) => hands[i].step(s, c)); o.before?.(s, I); s.step(DT, I); const E = s.events.splice(0); H.mark(s); o.after?.(s, E); usher(s); }
  return { s, n, print: `${H.hex} ${n} ${s.score.join('-')}` };
};

/** a drawer that remembers, and how often it was written to */
const drawer = (first: Record<string, string> = {}) => { const d = { ...first }; let writes = 0; return { d, get writes() { return writes; }, store: (k: string, v?: string) => { if (v !== undefined) { d[k] = v; writes++; } return d[k] ?? null; } }; };
const say = (g: { now: Readonly<GuideState> }) => GUIDE_KEYS.map((k) => +g.now[k]).join('');

// ------------------------------------------------------------------
head('1. TERCİHLER');
{
  { const c = drawer(), g = new Guides(c.store); check('hepsi açık başlar, bakmak depoya yazmaz', say(g) === '11111' && c.writes === 0); }
  { const c = drawer(), g = new Guides(c.store), heard: string[] = [], off = g.onChange((k) => heard.push(k)); const a = g.set('auto', false), same = g.set('auto', false), t = g.toggle('land'), u = g.toggle('land'); g.set('pass', false); off(); g.set('hints', false);
    check('seçilen hemen geçerli, duyurulur ve bir sonraki ziyarette durur', a && !same && !t && u && heard.join() === 'auto,land,land,pass' && say(g) === '00110' && say(new Guides(c.store)) === '00110', c.d['sd.guides']); }
  { const c = drawer(), g = new Guides(c.store), odd = [g.set('auto', 0 as never), g.set('auto', 'manual' as never), g.set('nothing' as never, false), g.set('__proto__' as never, true)]; let kept = false; try { (g.now as GuideState).auto = false; } catch { kept = true; } check('anlamsız istek yok sayılır, now dışarıdan değişmez', !odd.some(Boolean) && kept && say(g) === '11111' && c.writes === 0); }
  { const c = drawer({ 'sd.guides': '{"auto":true,"pass":false,"change":true,"land":true,"hints":true}' }), was = c.d['sd.guides'], q = '?switch=manual&showPass=1&showChange=0&showLand=0&showHints=0', g = new Guides(c.store, q), first = say(g), quiet = c.writes === 0 && c.d['sd.guides'] === was; g.set('land', true); const mine = say(g), next = say(new Guides(c.store));
    check('adres önce gelir ama yalnız misafirdir: depoyu ezmez', first === '01000' && quiet && next === '10111', `adresle ${first}, sonraki ziyaret ${next}`); check('kişi seçince o ayarda adresin sözü biter, ötekilerde sürer', mine === '01010' && !g.toggle('land') && g.now.land === false && g.now.change === false && g.saved.change === true); }
  { const c = drawer(), g = new Guides(c.store, '?showPass=0'); check('adresin dediği seçilirse o da saklanır', !g.set('pass', false) && say(new Guides(c.store)) === '10111'); }
  check('?auto (kendi kendine izleme) ve anlamsız adres değerleri hiçbir ayara dokunmaz', ['?auto', '?auto=0&switch=', '?switch=1&showPass=evet&showLand=&showHints=2', '?SWITCH=manual', '?switch=auto&showPass=1'].every((q) => say(new Guides(drawer().store, q)) === '11111'));
  const junk = ['', '{', 'null', '5', '"x"', '[]', '[false,false]', '{"auto":"no","pass":0,"change":null,"land":[],"hints":{}}', 'undefined', '{"__proto__":{"auto":false}}']; check('bozuk kayıt varsayılana döner', junk.every((v) => say(new Guides(drawer({ 'sd.guides': v }).store)) === '11111'), `${junk.length} çeşit`);
  check('bozuk alan yalnız kendini bozar', say(new Guides(drawer({ 'sd.guides': '{"auto":false,"pass":"bozuk","land":false,"yeni":true}' }).store)) === '01101');
  { const g = new Guides(() => { throw new Error('kapalı'); }, '?showLand=0'), h = new Guides(() => null); g.set('auto', false); h.toggle('pass'); check('depo yoksa ya da hata verirse sayfa boyunca çalışır', say(g) === '01101' && say(h) === '10111'); }
}

// ------------------------------------------------------------------
head('2. İŞARETLER MAÇA DOKUNMAZ');
const plain: Record<string, string[]> = {}, ON: GuideState = { ...GUIDES };
{
  let same = 0, n = 0, steps = 0, ms = 0; for (const [name, seats] of Object.entries(SEATS)) {
    plain[name] = [0, 1, 2, 3].map((i) => play(400 + i, seats).print); console.log(`  ${name}: ${plain[name].join(' | ')}`);
    plain[name].forEach((was, i) => { const P = new Pointers(new THREE.Scene(), COLORS); n++; if (play(400 + i, seats, { after: (s) => { const t = performance.now(); P.update(DT, s, s.ps, ON, s.phase === 'play'); ms += performance.now() - t; steps++; } }).print === was) same++; });
  }
  check('her adımda bakılan maç, hiç bakılmayanla adım adım aynı', same === n, `${same}/${n} maç, ${steps} adım`); check('ucuz', ms / steps < 0.1, `kare başına ${((ms / steps) * 1000).toFixed(0)} µs`);
}

// ------------------------------------------------------------------
head('3. SIRADAKİ ADAM');
/** Whose ball is it? Told from what happens on the pitch: the side that had it last or took the restart, and the one that has struck it last */
class Whose {
  private had = -1; private struck = -1;
  see(s: Sim, E: readonly Ev[]) { for (const e of E) if (e.e === 'set') { this.had = e.team; this.struck = -1; } else if (e.e === 'kick') { if (this.had < 0) this.had = e.p.team; this.struck = e.p.team; } if (s.phase === 'goal' || s.phase === 'half') this.had = this.struck = -1; const o = s.ball.owner; if (o) { this.had = o.team; if (this.struck !== o.team) this.struck = -1; } }
  /** this side has to defend: the others have the ball, or touched it last, or had it until it came off one of this side */
  against(s: Sim, team: Side) { const { owner: o, lastTeam } = s.ball; return o ? o.team !== team : lastTeam !== team || (this.had !== team && this.struck !== team); }
}
/** Where can this attack be stopped, a fifth of a second after the other for 3.2 s? Worked out here from the design, not asked from the game: the man on the ball runs on as he does for 0.6 s and then straight at the goal, at least 4.5 m/s. A loose ball goes its way (known in tenths)
 *  until the first rival has it, and he runs with it from there. Whoever runs is stopped 0.8 m on the goal side of him, and a ball higher than 1.95 m by nobody */
const course = (s: Sim, team: Side) => {
  const { owner: o } = s.ball, gx = -s.dir[team] * F.HX, r = o ?? s.inter[1 - team], from = o ? 0 : s.interT[1 - team], on = o ? 0.6 : 0, way = (k: number) => s.pred.slice(Math.min(k, 29) * 3, Math.min(k, 29) * 3 + 3), [bx, , bz] = way(Math.round(from * 10)), pace = Math.max(4.5, r ? Math.hypot(r.vx, r.vz) : 0);
  return Array.from({ length: 17 }, (_, i) => {
    const t = i * 0.2; if (t < from) { const [x, y, z] = way(i * 2); return { t, x, z, up: y > 1.95 }; }
    let x = o ? o.x + o.vx * Math.min(t, on) : bx, z = o ? o.z + o.vz * Math.min(t, on) : bz; const go = (m: number) => { const l = Math.hypot(gx - x, z), k = l ? Math.min(m, l) / l : 0; x += (gx - x) * k; z -= z * k; }; go(Math.max(0, t - from - on) * pace); go(0.8);
    return { t, x: Math.max(-F.HX, Math.min(F.HX, x)), z: Math.max(-F.HZ, Math.min(F.HZ, z)), up: false };
  });
};
/** Seconds until his legs get him in its way (0.75 m is near enough), between two of those places in proportion, and 0.15 s for every second he has to run. Whoever is always too late comes after all the others, the later the worse */
const delay = (s: Sim, p: Pl, way: ReturnType<typeof course>) => { let short = 0; for (const { t, x, z, up } of way) { const need = s.eta(p, x, z, 0.75), late = need - t; if (!up && late <= 0) return (t && t - (0.2 * late) / (late - short)) + need * 0.15; short = Math.max(late, 0.01); } return 3.2 * 1.15 + short; };
/** What the promise of the change button may cost, worked out from the outside: seconds until he can stop the attack, in metres of a sprint (7 m/s), and 4 m more for the man he has let go of with the button less than 0.8 s ago.
 *  Whoever is promised newly is the best there is. He keeps his place until somebody else is better by the margin: FRESH in the first tenths of a second, in front of the own goal and once the ball is past him, else SEEN, and never more than half of what the best one costs */
class Word {
  steps = 0; /** kept although somebody else was a little better */ kept = 0; hops = 0; /** the dearest one that was kept */ most = 0; /** dearer than allowed */ dear = 0; /** given up although he was still good enough */ fickle = 0; /** promised while his own side has the ball at its feet */ ours = 0;
  private man: Pl | null = null; /** the step in which he was promised */ private since = 0;
  /** whom he played before the last step, whom he let go of last, when that was his own choice and when the game's; and what he pressed in that step */ private had: Pl | null = null; private left: Pl | null = null; private picked = -9; private given = -9; private asked = false; private plays = false;
  /** What has the last step done with him? He has another man because he has pressed for him, or the game has given him the promised one and not the ball has. If he presses for that one a moment later, it was his choice all the same. Whoever wants to play the ball wants whoever has it */
  private follow(s: Sim, c: Control, I: Input) {
    const b = s.ball, live = s.phase === 'play' && !s.pk, game = !this.asked && c.man === this.man && c.man !== b.owner && c.man !== b.target; if (this.plays) this.picked = -9;
    if (this.had && c.man !== this.had) { if (this.asked || game) this.left = this.had; if (this.asked) this.picked = s.now; else if (game) this.given = s.now; } else if (this.asked && s.now - this.given < 0.2) this.picked = s.now;
    this.had = c.man; this.asked = live && I.change.pressed && (b.owner ?? b.target)?.team !== c.team; this.plays = live && (I.shoot.pressed || I.pass.pressed || I.through.pressed || I.lob.pressed);
  }
  /** before every step: what the button would do now */
  look(s: Sim, c: Control, I: Input) {
    this.follow(s, c, I); const FRESH = 3, SEEN = 7, YOUNG = 11 /* steps */, NEAR = 25 /* metres to the own goal */, EPS = 1e-9, q = c.next, was = this.man, young = s.tick - this.since < YOUNG, b = s.ball, d = s.dir[c.team]; if (q !== was) { this.man = q; this.since = s.tick; } if (!q) return;
    const way = course(s, c.team), use = (p: Pl) => delay(s, p, way) * 7 + (p === this.left && s.now - this.picked < 0.8 ? 4 : 0), free = s.mates(c.team).filter((p) => p !== c.man && p !== c.mate?.man && p.idx > 0 && p.state === 'move'), best = Math.min(...free.map(use)), over = use(q) - best;
    const margin = (p: Pl) => Math.min(young || Math.hypot(b.x + d * F.HX, b.z) < NEAR || (b.owner && (p.x - b.x) * d > 1) ? FRESH : SEEN, best / 2); this.steps++; if (b.owner?.team === c.team) this.ours++;
    if (over > EPS) { this.kept++; this.most = Math.max(this.most, over); } if (over > (q === was ? margin(q) : 0) + EPS) this.dear++; if (was && q !== was) { this.hops++; if (free.includes(was) && use(was) - best < margin(was) - EPS) this.fickle++; }
  }
}
/** a ball that was nobody's or a rival's comes in this step to the feet of the man somebody plays, who had a mark on another one: who plays whom before and after it */
interface Won { tick: number; seat: number; id: number; was: number[]; then: number[] }
for (const [name, seats] of Object.entries(SEATS)) {
  let held = 0, right = 0, loose = 0, fine = 0, silly = 0, shown = 0, hops = 0, fell = 0, reread = 0, took = 0, alone = 0; const wrong: string[] = [], words: Word[] = [];
  for (let g = 0; g < 6; g++) {
    let next: (Pl | null)[] = [], men: Pl[] = [], was: (Pl | null)[] = [], owner: Pl | null = null, pressed: boolean[] = []; const word = seats.map(() => new Word()), whose = new Whose(); words.push(...word);
    play(500 + g, seats, {
      before: (s, I) => { // now and then a finger on the change button, besides what the hands do
        s.people.all.forEach((c, i) => hold(I[i], 'change', (s.tick + i * 9) % 41 < 2)); men = s.people.all.map((c) => c.man); owner = s.ball.owner; pressed = I.map((x) => x.change.pressed); s.people.all.forEach((c, i) => word[i].look(s, c, I[i]));
        next = s.people.all.map((c) => (whose.against(s, c.team) ? c.next : null)); next.forEach((q, i) => { if (!q) return; shown++; if (was[i] && was[i] !== q) hops++; const c = s.people.all[i]; if (q.team !== c.team || !q.idx || q.off || q.state !== 'move' || s.people.all.some((d) => d.man === q)) silly++; }); was = next;
      },
      after: (s, E) => (whose.see(s, E), s.people.all).forEach((c, i) => { const q = next[i]; if (!pressed[i] || !q || s.phase !== 'play' || (c.mate && c.mate.man !== men[s.people.all.indexOf(c.mate)])) return; const ok = c.man === q, o = s.ball.owner; if (owner) {
        // One of his own has taken the ball off the rival in this very step and is not in the middle of a lunge (then it waits, and the marked man stays): somebody has to play him. If that is who has pressed, the ball counts for more than the mark; anybody else but the marked man is still wrong
        if (o && o !== owner && o.team === c.team && o.state !== 'charge') { if (!s.who(o)) alone++; if (!ok && c.man === o) { took++; return; } }
        if (!ok && q.state !== 'move') { fell++; return; } /* he has gone into a tackle in this very step, before the button was asked */ held++; if (ok) right++; else if (wrong.length < 3) wrong.push(`${s.tick}: ${q.id}→${c.man.id}, top ${o ? `${o.id} ${o.state}` : 'boşta'}`); } else { loose++; if (ok) fine++; else if (s.tick % 5 === 0 || s.sinceKick < DT * 1.5 || q.state !== 'move') reread++; else if (s.ball.owner === c.man) { loose--; return; } /* one of his own has just won it: he plays that one */ } /* the way of a loose ball is worked out anew every fifth step and after a kick, before the buttons are asked (Sim.step) */ }),
    });
  }
  check(`${name}: rakip topu sürerken tuş tam işaretli adamı verir`, held > 100 && right === held && fell <= held * 0.01 && took <= held * 0.01 && alone === 0, `${right}/${held}${wrong.length ? ' ' + wrong.join(', ') : ''}, ${fell} kez adam aynı adımda müdahaleye girdi, ${took} kez kendi adamı topu tam o adımda rakibin ayağından aldı ve onda kalındı${alone ? `, ${alone} KEZ TOP SAHİPSİZ` : ''}`); check(`${name}: top boştayken de`, loose > 100 && fine + reread === loose && reread < loose * 0.05, `${fine}/${loose}, kalan ${reread} kez topun yolu tam o adımda yeniden okundu`);
  check(`${name}: işaret hep ayakta, kaleci olmayan, kimsenin oynamadığı bir takım arkadaşında`, silly === 0 && shown > 5000, `${shown} adım, saniyede ${((hops / shown) * 60).toFixed(1)} kez yer değiştirir`);
  const sum = (k: 'steps' | 'kept' | 'hops' | 'dear' | 'fickle' | 'ours') => words.reduce((a, w) => a + w[k], 0), most = Math.max(...words.map((w) => w.most));
  check(`${name}: yeni söz o anın en iyisine verilir, tutulan söz payından pahalıya gelmez`, sum('dear') === 0 && sum('kept') > 500, `${sum('steps')} adımın ${sum('kept')} kadarında bir başkası biraz daha iyiydi, en çok ${most.toFixed(2)}`); check(`${name}: söz payı aşılmadan el değiştirmez`, sum('fickle') === 0 && sum('hops') > 500, `${sum('hops')} değişim`); check(`${name}: top kendi takımının ayağındayken söz yok`, sum('ours') === 0);
  // His own man wins the ball on his feet in the very step in which he presses for somebody else. First where that happens, then the same match again with the press
  let came = 0, back = 0, calm = 0, tricks = 0, stayed = 0, tried = 0; for (let g = 0; g < 6; g++) {
    const all: Won[] = []; { let men: Pl[] = [], marks: (Pl | null)[] = [], owner: Pl | null = null, quiet = false; play(500 + g, seats, { before: (s, I) => { const C = s.people.all; men = C.map((c) => c.man); marks = C.map((c) => c.next); owner = s.ball.owner; quiet = !I.some((x) => x.change.pressed); },
      after: (s) => { const o = s.ball.owner, seat = o ? men.indexOf(o) : -1; if (o && o !== owner && o.state === 'move' && s.phase === 'play' && quiet && seat >= 0 && marks[seat]) all.push({ tick: s.tick, seat, id: o.id, was: men.map((p) => p.id), then: s.people.all.map((c) => c.man.id) }); } }); }
    for (const w of all.filter((_, i) => i % Math.ceil(all.length / 8) === 0)) {
      let won = false, his = true, still = true; tried++; play(500 + g, seats, { till: w.tick + 12, before: (s, I) => { if (s.tick === w.tick - 1) hold(I[w.seat], 'change', true); }, after: (s, E) => {
        const C = s.people.all, o = s.ball.owner, x = s.ps[w.id]; if (s.tick === w.tick) { if (o !== x || x.state !== 'move') return; won = true; came++; if (C[w.seat].man === x) back++; if (C.every((c, i) => i === w.seat || c.man.id === w.was[i] || c.man.id === w.then[i])) calm++; if (E.some((e) => e.e === 'trick' && e.p === x)) tricks++; }
        else if (won && s.phase === 'play') { if (o !== x) won = false; else { if (C[w.seat].man !== x) his = false; if (C.some((c, i) => i !== w.seat && c.man === x)) still = false; } }
      } }); if (his && still) stayed++;
    }
  }
  check(`${name}: bıraktığı adam topu tam o adımda ayakta kazanırsa kontrol basana döner, top ondayken onda kalır`, came > 10 && back === came && stayed === tried && tricks === 0, `${back}/${came}, ${tried - came} kez basınca top o adımda gelmedi`); if (seats[0] === seats[1]) check(`${name}: o sırada eşinin adamı değişmez`, calm === came, `${calm}/${came}`);
  // what is really seen of it: the mark on the grass, with nobody pressing more than he would. A choice that is over may still be read (more than 0.4) while it goes out
  let seen = 0, stale = 0, spells = 0, jumps = 0, defend = 0; for (let g = 0; g < 6; g++) {
    const scene = new THREE.Scene(), P = new Pointers(scene, COLORS), whose = new Whose(), eye = seats.map(() => ({ a: 0, n: 0, old: 0, x: 0, z: 0 })); play(500 + g, seats, { after: (s, E) => {
      whose.see(s, E); P.update(DT, s, s.ps, ON, s.phase === 'play'); s.people.all.forEach((c, i) => {
        const m = scene.children[i] as THREE.Mesh, a = m.visible ? (m.material as THREE.ShaderMaterial).uniforms.uA.value : 0, e = eye[i], { x, z } = m.position, q = c.next, on = a > 0.4; if (s.phase === 'play' && whose.against(s, c.team)) defend++;
        if (on) { seen++; e.n++; e.old = q && q.x === x && q.z === z ? 0 : e.old + 1; stale = Math.max(stale, e.old); } else { if (e.n) spells++; e.n = e.old = 0; } if (e.a && a && Math.hypot(x - e.x, z - e.z) > 0.6) jumps++; e.a = a; e.x = x; e.z = z;
      });
    } });
  }
  check(`${name}: görünen işaret eskiyen seçimde en çok iki kare kalır, adamdan adama sıçramaz`, stale <= 2 && jumps === 0 && seen > defend * 0.4, `en çok ${stale} kare, ${jumps} sıçrama; savunma süresinin %${((seen / defend) * 100).toFixed(0)} kadarında görünür, savunmada saniyede ${((spells / defend) * 60).toFixed(1)} kez belirir, her biri ortalama ${(seen / spells / 60).toFixed(2)} s`);
}

// ------------------------------------------------------------------
head('4. ELLE SEÇİM');
for (const [name, seats] of Object.entries(SEATS)) {
  const T = [true, false].map((auto) => {
    let byGame = 0, byButton = 0, byPass = 0, nobody = 0, twin = 0, gloves = 0, longest = 0, lost = 0, ends = 0; const N = 8;
    for (let g = 0; g < N; g++) {
      let men: Pl[] = [], pressed: boolean[] = [], play0 = false, target: Pl | null = null, idle = 0;
      const { s } = play(600 + g, seats, {
        auto, before: (s, I) => { men = s.people.all.map((c) => c.man); pressed = I.map((x) => x.change.pressed); play0 = s.phase === 'play' && !s.pk; target = s.ball.target; },
        after: (s, E) => {
          const all = s.people.all, o = s.ball.owner, live = play0 && s.phase === 'play' && !s.pk; if (all.some((c) => c.auto !== auto)) lost++; if (all.length > 1 && all[0].man === all[1].man) twin++; if (live && o?.idx && o.state === 'move' && s.manned(o.team) && !s.who(o)) nobody++;
          if (live) all.forEach((c, i) => { const p = men[i]; if (c.man === p) return; if (pressed[i]) byButton++; else if (c.man === o || c.man === s.ball.target || c.man === target || p.off || (c.mate && men.includes(c.man)) || E.some((e) => e.e === 'kick' && e.p.team === c.team) /* a pass that a rival has cut out in the same step */) byPass++; else if (!p.idx) gloves++; else byGame++; });
          // a man in goal although the ball has left him: how long?
          idle = live && all.some((c) => !c.man.idx && c.man.state === 'move' && o !== c.man) ? idle + 1 : 0; longest = Math.max(longest, idle);
        },
      }); if (s.phase === 'full') ends++;
    }
    return { byGame, byButton, byPass, nobody, twin, gloves, longest, lost, ends, N };
  }), [A, M] = T;
  check(`${name}: elle seçimde oyun kimseyi kendiliğinden değiştirmez, otomatikte değiştirir`, M.byGame === 0 && A.byGame > 100, `elle ${M.byGame}, otomatik ${A.byGame} kez`); check(`${name}: tuş, pas ve topu alan adam elle seçimde de çalışır`, M.byButton > 40 && M.byPass > 100 && M.nobody === 0 && A.nobody === 0, `tuş ${M.byButton}, top ${M.byPass}`);
  check(`${name}: top gidince kalede kalan yok, iki kişi aynı adamda değil, maçlar biter`, M.longest < 90 && M.twin + A.twin === 0 && M.lost + A.lost === 0 && M.ends === M.N && A.ends === A.N, `kaleciden sahaya ${M.gloves} kez, en uzun ${(M.longest / 60).toFixed(1)} s (otomatik ${(A.longest / 60).toFixed(1)} s)`);
}

// ------------------------------------------------------------------
head('5. YÜKSEK TOPUN YERİ');
{
  let shown = 0, landed = 0, worst = 0, taken = 0, out = 0, never = 0, drift = 0, grows = 0, again = 0, high = 0, missed = 0, time = 0, brief = 0, first = 0; const TOUCH = new Set(['kick', 'touch', 'save', 'block', 'post', 'land']);
  for (const [k, seats] of Object.values(SEATS).entries()) for (let g = 0; g < 18; g++) {
    const L = new Landing(); let spot: Fall | null = null, age = 0, down: { x: number; z: number } | null = null, up = 0, clean = false, wired = false;
    play(700 + g * 3 + k, seats, {
      before: (s) => { if (wired) return; wired = true; const tell = s.emit; s.emit = function (e: Ev) { if (e.e === 'bounce') down ??= { x: s.ball.x, z: s.ball.z }; tell.call(s, e); }; },      // where it is at that very moment, not at the end of the step
      after: (s, E) => {
        const b = s.ball, touched = E.some((e) => TOUCH.has(e.e)) || !!b.owner, was = spot; spot = L.at(s); if (touched) { clean = true; up = 0; }
        if (spot && (b.owner || b.shot || s.pk || s.so || s.phase !== 'play' || Math.abs(spot.x) > F.HX + F.BALL || Math.abs(spot.z) > F.HZ + F.BALL)) never++;
        if (down && !touched && clean && !b.shot && s.phase === 'play' && up > F.GH + 0.05 && Math.abs(down.x) < F.HX - 1 && Math.abs(down.z) < F.HZ) { high++; if (!was) missed++; }
        if (was) { if (down && !touched) { landed++; worst = Math.max(worst, Math.hypot(down.x - was.x, down.z - was.z)); if (spot) again++; } else if (touched) taken++; else if (s.phase === 'goal' || (s.phase === 'dead' && !s.set?.why)) out++; /* over a line after all; a whistle for a foul or for offside can come at any time */ else if (spot) { drift = Math.max(drift, Math.hypot(spot.x - was.x, spot.z - was.z)); if (spot.left >= was.left) grows++; } }
        else if (spot && !touched && !clean) again++; if (spot && (!was || touched)) { shown++; first += spot.left; if (age && age < 9) brief++; age = 0; } if (spot) { age++; time++; }
        if (down) { clean = false; up = 0; } down = null; up = Math.max(up, b.y);
      },
    });
  }
  check('halka topun gerçekten ilk değdiği yerde', landed > 60 && worst < 0.02, `${landed} iniş, en çok ${(worst * 100).toFixed(2)} cm; ${taken} kez daha önce biri aldı`); check('havadayken yerinden oynamaz, kalan süre yalnız azalır', drift < 0.02 && grows === 0, `en çok ${(drift * 100).toFixed(2)} cm`);
  check('sekince söner ve ikinci sekmede dönmez', again === 0); check('üst direkten yüksek her serbest topu gösterir', high > 60 && missed <= high * 0.05, `${high} inişten ${missed} eksik`);
  check('şutta, topa sahipken, penaltıda, düdükten sonra ve dışarıda hiç yok', never === 0 && out === 0, `${shown} uçuş, ${time} adım`); check('okunacak kadar kalır', first / shown > 0.9, `ortalama ${(first / shown).toFixed(2)} s önceden`);
}
{ // by hand: what must not get a ring
  const ball = (x: number, y: number, z: number, vx: number, vy: number, vz: number, more: Partial<Sim['ball']> = {}) => { const s = new Sim({ half: 60, difficulty: 0.76, seed: 3, human: true }, [0.8, 0.8]); s.phase = 'play'; s.set = null; Object.assign(s.ball, { x, y, z, vx, vy, vz, owner: null, target: null, shot: null, ...more }); return s; }, at = (s: Sim) => new Landing().at(s);
  const lob = at(ball(-10, 0.2, 0, 14, 11, 2)); check('uzun top gösterilir', !!lob && lob.x > 5 && lob.left > 1.5, lob ? `${lob.left.toFixed(2)} s, ${lob.top.toFixed(1)} m yüksek` : '');
  const no: Record<string, Fall | null> = { 'taca giden': at(ball(0, 0.2, 20, 4, 11, 12)), 'auta giden': at(ball(40, 0.2, 15, 14, 10, 0)), 'ağa düşen': at(ball(36, 0.2, 0, 11, 9.5, 0)), 'alçak top': at(ball(0, 0.2, 0, 16, 4, 0)), 'yerdeki top': at(ball(0, 0.125, 0, 12, 0, 0)), 'şut': at(ball(0, 0.2, 0, 14, 11, 0, { shot: { by: ball(0, 0, 0, 0, 0, 0).ps[9], t: 0 } as never })), 'yalpalayan': at(ball(0, 0.2, 0, 14, 11, 0, { wob: 0.3 })) }, s = ball(0, 0.2, 0, 14, 11, 0); s.ball.owner = s.ps[5]; no['ayaktaki top'] = at(s); const d = ball(0, 0.2, 0, 14, 11, 0); d.phase = 'dead'; no['düdükten sonra'] = at(d);
  const bad = Object.entries(no).filter(([, f]) => f).map(([k]) => k); check(`gösterilmez: ${Object.keys(no).join(', ')}`, !bad.length, bad.join(', '));
}

// ------------------------------------------------------------------
head('6. ÇİZİM');
{
  const scene = new THREE.Scene(), P = new Pointers(scene, COLORS), marks = scene.children as THREE.Mesh[], lit = () => marks.map((m) => +m.visible).join(''), u = (i: number) => (marks[i].material as THREE.ShaderMaterial).uniforms, off = (o: Partial<GuideState>) => ({ ...ON, ...o });
  const s = new Sim({ half: 60, difficulty: 0.76, seed: 9, human: true, seats: [0, 1] }, [0.8, 0.8]), [a, b] = s.people.all; s.phase = 'play'; s.set = null; s.gain(s.ps[19]); const at = s.ps.map((p) => ({ x: p.x, z: p.z })), draw = (now: GuideState, open = true, n = 30) => { for (let i = 0; i < n; i++) { s.tick++; P.update(DT, s, at, now, open); } };
  check('boş sahada hiçbir çizim yok', lit() === '000'); draw(ON); const one = lit(); check('savunan görür, hücum eden görmez', one === '100' && marks[0].position.x === at[a.next!.id].x && marks[0].position.z === at[a.next!.id].z && b.next === null); s.gain(s.ps[8]); draw(ON); check('top el değiştirince karşı tarafa geçer', lit() === '010' && marks[1].position.x === at[b.next!.id].x);
  check('P1 sarı yuvarlak, P2 mavi baklava, düşüş yeri beyaz', u(0).uShape.value === 0 && u(1).uShape.value === 1 && u(0).uCol.value.getHexString() === 'ffd21f' && u(1).uCol.value.getHexString() === '2fc0ff' && u(2).uCol.value.getHexString() === 'ffffff');
  draw(ON, false, 1); check('duraklatma, panel, tekrar: aynı karede kaybolur', lit() === '000'); let wait = 0; while (lit() === '000' && wait < 60) { draw(ON, true, 1); wait++; } const soft = u(1).uA.value; draw(ON, true, 1); check('seçim oturunca yumuşak belirir', wait > 6 && wait < 18 && soft > 0 && soft < 0.4 && u(1).uA.value > soft, `${wait} adım sonra`); draw(ON); draw(off({ change: false })); check('ayarı kapanınca söner', lit() === '000');
  s.ball.owner = null; Object.assign(s.ball, { x: 0, y: 0.2, z: 0, vx: 12, vy: 11, vz: 3 }); const r: number[] = []; for (let i = 0; i < 90; i++) { s.tick++; s.fly(s.ball, DT / 2, true); s.fly(s.ball, DT / 2, true); s.sinceKick += DT; P.update(DT, s, at, off({ change: false }), true); if (i > 1) r.push(u(2).uR.value); } check('halka top indikçe küçülür', lit() === '001' && r.every((v, i) => !i || v <= r[i - 1] + 1e-9) && r[0] > 0.65 && r.at(-1)! < 0.35, `${r[0].toFixed(2)} → ${r.at(-1)!.toFixed(2)} m`);
  { const t = new THREE.Scene(), Q = new Pointers(t, COLORS), S = new Sim({ half: 60, difficulty: 0.76, seed: 9, human: true }, [0.8, 0.8]), seen: number[] = []; S.phase = 'play'; S.set = null; S.gain(S.ps[19]); for (const hz of [30, 60, 144, 360]) { Q.update(1 / hz, S, S.ps, ON, false); for (let i = 0; i < hz; i++) Q.update(1 / hz, S, S.ps, ON, true); seen.push((((t.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uA.value)); } check('her ekran hızında aynı sürede belirir', seen.every((v) => v > 0.8 && v < 0.86), seen.map((v) => v.toFixed(2)).join(', ') + ' (30, 60, 144, 360 Hz)'); }
  const shut = () => { throw new Error('hesaplandı'); }; s.ghost = shut; for (const c of [a, b]) Object.defineProperty(c, 'next', { get: shut, configurable: true }); let lazy = true; try { draw(off({ change: false, land: false })); draw(ON, false); } catch { lazy = false; } check('kapalıyken ve ekranda maç yokken hesap da yapılmaz', lazy && lit() === '000');
}

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
