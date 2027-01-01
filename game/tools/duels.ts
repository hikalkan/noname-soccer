// node tools/duels.ts [matches per level] - body to body: who moves whom, who wins the ball, and nothing without a real touch
// 1. two men on an empty pitch: leaning and resisting, strength and position, a shoulder in time, a race for a loose ball, one against one
// 2. what must not happen: a hit while standing, from afar or after the ball has gone, one knock after the other, hammering the button
// 3. the same duel turned round, mirrored and with the teams swapped; the real keyboard
// 4. the bodies: headless skeletons that lean the right way, touch, and never go through each other
// 5. whole matches: every fall has a cause beside it, the ball never jumps, restarts stay clean
// 6. the gloves: the step in which a ball is turned away is one step long, not nearly two; a ball beyond him flies on as if nobody were there
// Every limit is checked; the exit code is 1 when one of them is broken.
import { Controls } from '../src/core/input.ts';
import { read } from '../src/game/ai.ts';
import { F } from '../src/game/field.ts';
import { plan, reachTime } from '../src/game/keeper.ts';
import { RUB } from '../src/game/shoulder.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input, type Pl, type SaveKind } from '../src/game/types.ts';
import { Body, newCue } from '../src/player/body.ts';
import { CLIPS } from '../src/player/clips.ts';
import { Rig } from '../src/player/pose.ts';

const MATCHES = +(process.argv[2] ?? 4), DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, started = Date.now();
let habit = 4711; Math.random = () => (habit = (habit * 16807) % 2147483647) / 2147483647;      // the bodies have personal habits: the same ones every time
let broken = 0, nan = 0;
const title = (t: string) => { nan = 0; console.log(`\n${t}`); };
/** NaN loses every comparison, so a check that only counts bad frames would pass on it. What gets measured comes by here first: one value that is no number, and no check of that chapter passes any more */
const finite = (...v: number[]) => { if (!v.every(Number.isFinite)) nan++; };
const check = (what: string, ok: boolean, value: string) => { if (nan) { ok = false; value += `, ${nan} kez sonlu olmayan sayı`; } if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(68)} ${value}`); };
const pct = (n: number, of = 1) => `%${Math.round((100 * n) / (of || 1))}`, m = (v: number) => `${v.toFixed(2)} m`, sec = (v: number) => `${v.toFixed(2)} s`;
const between = (v: number, a: number, b: number) => v >= a && v <= b, mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1);

// ------------------------------------------------------------------ a stage for two
type Way = [number, number];
/** where a man wants to go, in the runner's own frame: x = up the pitch, whichever way that is */
type Drive = (me: Pl, he: Pl, t: number) => Way;
interface Plot {
  human?: boolean; difficulty?: number; seed?: number;
  /** the runner plays for the second team */ swap?: boolean; /** the whole world turned by 180 degrees */ turn?: boolean;
  /** where the other man is: 1 = on the runner's left */ side?: 1 | -1;
  gap?: number; lead?: number; speed?: number; ball?: 'a' | 'b' | 'loose' | 'none';
  /** nothing is left to chance */ fixed?: boolean; /** this one does as he likes: the keyboard moves him */ free?: 'a' | 'b';
}
const straight: Drive = () => [1, 0], stop: Drive = () => [0, 0];
/** along the run and towards (or, with a minus, away from) the other man */
const into = (k = 1): Drive => (me, he) => [1, k * (Math.sign((he.z - me.z) * (Math.sign(me.vx) || 1)) || 1)];
/** at the man himself, wherever he is */
const at: Drive = (me, he) => { const u = Math.sign(Math.sin(he.face)) || 1, l = hyp(he.x - me.x, he.z - me.z) || 1; return [((he.x - me.x) / l) * u, ((he.z - me.z) / l) * u]; };

/** a runs up the pitch with b beside him; everybody else stands far away */
function stage(o: Plot = {}) {
  const s = new Sim({ half: 600, difficulty: o.difficulty ?? 0.76, seed: o.seed ?? 7, human: o.human ?? false }, [0.8, 0.8]);
  const u = o.turn ? -1 : 1, side = o.side ?? 1, gap = o.gap ?? 1, v = o.speed ?? 8, ball = o.ball ?? 'a';
  s.phase = 'play'; s.set = null;
  for (const q of s.ps) { s.resetPl(q); q.x = (q.team ? 48 : -48) * u; q.z = (q.idx - 5) * 5 * u; }
  const a = s.ps[o.swap ? 18 : 7], b = s.ps[o.swap ? 7 : 18];
  s.dir = (a.team ? -u : u) > 0 ? [1, -1] : [-1, 1];
  for (const p of [a, b]) Object.assign(p, { power: 1, speed: 1, skill: 0.8, ph: side > 0 ? 0.3 : 0.8, vx: v * u, vz: 0, face: (Math.PI / 2) * u, think: 9 });
  a.x = -20 * u; a.z = 0; b.x = (-20 + (o.lead ?? 0)) * u; b.z = -gap * side * u; s.ctrl = a.team ? b : a;
  if (ball === 'loose') { s.putBall(-13 * u, -(gap / 2) * side * u); s.ball.vx = 7.5 * u; } else if (ball === 'none') s.putBall(-17 * u, -(gap / 2) * side * u);
  else { const w = ball === 'b' ? b : a; s.putBall(w.x + 0.6 * u, w.z); s.gain(w); w.ownT = 1; }
  s.ball.lastTeam = a.team;
  if (o.fixed) { s.rng.range = (x, y) => (x + y) / 2; s.rng.chance = (p) => p >= 0.5; s.rng.next = () => 0.5; }
  read(s);
  // the computer keeps quiet: shoulders, lunges and kicks are up to the script, or to the man at the keyboard
  const K = s.clinch, own = o.free === 'a' ? a : o.free === 'b' ? b : null, act = { charge: K.charge.bind(K), tackle: s.tackle.bind(s), slide: s.slide.bind(s), skill: s.skill.bind(s), kick: s.startKick.bind(s) };
  K.charge = (p, q) => p === own && act.charge(p, q); s.tackle = (p, x) => { if (p === own) act.tackle(p, x); }; s.slide = (p) => { if (p === own) act.slide(p); };
  s.skill = (p, x, z) => p === own && act.skill(p, x, z); s.startKick = (p, ...x) => { if (p === own) act.kick(p, ...x); };
  const ev: { e: Ev; t: number; d: number }[] = [], hits: { by: Pl; on: Pl; s: number; t: number; d: number }[] = [], I = newInput();
  let t = 0, A: Drive = straight, B: Drive = straight;
  const emit = s.emit.bind(s), barge = K.barge.bind(K), guide = K.guide.bind(K);
  s.emit = (e) => { emit(e); ev.push({ e, t, d: 'on' in e && 'p' in e ? hyp(e.p.x - e.on.x, e.p.z - e.on.z) : 0 }); };
  K.barge = (p, q) => { const n = ev.length, d = hyp(p.x - q.x, p.z - q.z); barge(p, q); const e = ev.slice(n).find((x) => x.e.e === 'tackle')?.e; hits.push({ by: p, on: q, s: e?.e === 'tackle' ? e.s : 0, t, d }); };
  const steer = (p: Pl, [x, z]: Way) => { const l = Math.max(1, hyp(x, z)); p.wx = (x / l) * u; p.wz = (z / l) * u; p.run = true; p.shuffle = false; };
  K.guide = (dt) => { if (s.phase === 'play') { if (a !== own) steer(a, A(a, b, t)); if (b !== own) steer(b, B(b, a, t)); } guide(dt); };
  const g = {
    s, a, b, u, act, ev, hits,
    /** n steps; `each` sees every one of them, `input` is what the keyboard says */
    run(n: number, da: Drive, db: Drive, each?: (t: number) => void, input?: (t: number) => Input) { A = da; B = db; for (let i = 0; i < n; i++, t++) { s.step(DT, input ? input(i) : I); finite(a.x, a.z, b.x, b.z, s.ball.x, s.ball.y, s.ball.z); each?.(t); } return g; },
    seen: (k: Ev['e']) => ev.filter((x) => x.e.e === k), air: () => hyp(a.x - b.x, a.z - b.z),
  };
  return g;
}

// ------------------------------------------------------------------ 1. duels
title('1. Mücadele');
{
  const push = (da: Drive, db: Drive, n = 60) => { const g = stage({ fixed: true }); let near = 9, steps = 0; g.run(n, da, db, () => { near = Math.min(near, g.air()); if (hyp(g.a.rub.px, g.a.rub.pz) > 0.25) steps++; }); return { away: g.a.z, near, steps, g }; };
  const one = push(straight, into()), both = push(into(), into()), back = push(into(), straight), none = push(straight, straight), near = Math.min(one.near, both.near, back.near);
  check('yüklenen savunmacı koşanı çizgisinden kaydırır (1 s)', between(one.away, 0.6, 2.4), m(one.away));
  check('itiş bir anlık değil, birkaç adım sürer', one.steps > 30, sec(one.steps / 60));
  check('karşı koyan çizgisini korur', Math.abs(both.away) < one.away * 0.45, m(both.away));
  check('topa sahip olan da savunmacıyı iter', back.g.b.z < -1.6, m(-1 - back.g.b.z));
  check('yan yana koşmak tek başına kimseyi itmez', Math.abs(none.away) < 0.05, m(none.away));
  check('omuzlar değer, gövdeler iç içe geçmez ve kimse düşmez', between(near, 0.72, 0.9) && [one, both, back].every((x) => x.g.a.state === 'move' && x.g.b.state === 'move'), m(near));

  const long = push(straight, into(), 150).g, held = push(into(), into(), 150).g, shaken = long.seen('tackle')[0];
  check('karşılıksız kalan yüklenme sonunda dengeyi bozar', !!shaken && between(shaken.t / 60, 0.6, 2.3), shaken ? sec(shaken.t / 60) : 'olmadı');
  check('karşılıklı yüklenmede iki taraf da dengede kalır', !held.seen('tackle').length && Math.min(held.a.rub.poise, held.b.rub.poise) > 0.5, held.b.rub.poise.toFixed(2));

  const edge = (pa: number, pb: number, lead: number) => { const g = stage({ fixed: true, lead }); g.a.power = pa; g.b.power = pb; return g.run(26, into(), into()).a.rub.edge; }, st = [edge(1.12, 0.94, 0), edge(0.94, 1.12, 0)], po = [edge(1, 1, -0.35), edge(1, 1, 0.35)];
  check('güçlü olan üstün gelir', st[0] > 0.1 && st[1] < -0.1, st.map((x) => x.toFixed(2)).join(' / '));
  check('yarım adım öndeki üstün gelir', po[0] > po[1] + 0.12, po.map((x) => x.toFixed(2)).join(' / '));

  const g = stage({ gap: 0.12, lead: -1.3, speed: 2.5 }); let hold = 0, gone = 0; g.run(150, (_a, _b, t) => (t < 20 ? [0.4, 0] : [0, 0]), at, () => { hold = Math.max(hold, g.a.rub.hold); if (g.s.ball.owner !== g.a) gone++; });
  check('arkasındaki adama karşı kolunu açıp topu saklar', hold > 0.8 && !gone && g.b.rub.hold < 0.2, `kol ${hold.toFixed(2)}, top onda`);
}
/** what a shoulder brings, many times over, from both sides */
function shoulders(n: number, plot: Plot, da: Drive, before: number, poise = 1) {
  const r = { landed: 0, rocked: 0, down: 0, lost: 0, won: 0, bounced: 0 };
  for (let i = 0; i < n; i++) {
    const g = stage({ ...plot, seed: 100 + i, side: i % 2 ? 1 : -1 }).run(before, da, (plot.gap ?? 1) > RUB.MEET ? straight : into()); let down = false; g.a.rub.poise = Math.min(g.a.rub.poise, poise);
    if (!g.act.charge(g.b, g.a)) continue; g.run(34, da, straight, () => { if (g.a.state === 'down') down = true; }); const h = g.hits[0]; if (!h) continue;
    r.landed++; if (h.s > 0.3) r.rocked++; if (h.s === 0.24) r.bounced++; if (down) r.down++; if (g.s.ball.owner !== g.a) r.lost++; if (g.s.ball.owner === g.b) r.won++;
  }
  return r;
}
{
  const N = 240, open = shoulders(N, { gap: 1.35 }, straight, 6), brace = shoulders(N, { gap: 1 }, into(), 24), weak = shoulders(N, { gap: 1.35 }, straight, 6, 0.3);
  check('yarım adım koşarak gelen omuz hazırlıksızı sarsar', open.rocked / open.landed > 0.75, `${pct(open.rocked, open.landed)}, ${open.landed}/${N} isabet`);
  check('sarsılan topu çoğu kez kaybeder, her zaman değil', between(open.lost / open.landed, 0.4, 0.9), pct(open.lost, open.landed));
  check('zamanında karşı yaslanan omzu yener', brace.lost / brace.landed < 0.25 && brace.bounced / brace.landed > 0.15, `top kaybı ${pct(brace.lost, brace.landed)}, çarpıp seken ${pct(brace.bounced, brace.landed)}`);
  check('dengesi bozulmuş olan düşer ya da sendeler, sağlam olan kalır', weak.down / weak.landed > 0.5 && open.down / open.landed < 0.3, `${pct(weak.down, weak.landed)} / ${pct(open.down, open.landed)}`);
}
{
  const N = 200, race = (who: 0 | 1 | -1) => { // nobody's ball, two men after it
    let a = 0, b = 0; for (let i = 0; i < N; i++) {
      const g = stage({ ball: 'loose', seed: 300 + i, side: i % 2 ? 1 : -1, swap: i % 4 > 1 }), aim: Drive = (me) => { const B = g.s.ball, x = (B.x + B.vx * 0.35 - me.x) * g.u, z = (B.z - me.z) * g.u, l = hyp(x, z) || 1; return [x / l, z / l]; };
      g.run(14, aim, aim); if (who) g.act.charge(who > 0 ? g.a : g.b, who > 0 ? g.b : g.a); for (let k = 0; k < 220 && !g.s.ball.owner; k++) g.run(1, aim, aim); if (g.s.ball.owner === g.a) a++; else if (g.s.ball.owner === g.b) b++;
    } return a / (a + b);
  }, even = race(0), first = race(1), second = 1 - race(-1);
  check('boş topta eşit koşucular eşit kazanır', between(even, 0.35, 0.65), `${pct(even)} : ${pct(1 - even)}`);
  check('omzunu doğru anda koyan topa önce varır, iki yönde de', first > 0.6 && second > 0.6, `${pct(first)} / ${pct(second)}`);
}
{
  const duel = (swap: boolean) => { // one against one, the computer on both sides and no script at all
    let won = 0, kept = 0; for (let i = 0; i < 160; i++) {
      const s = new Sim({ half: 600, difficulty: 0.76, seed: 900 + i, human: false }, [0.8, 0.8]), a = s.ps[swap ? 18 : 7], b = s.ps[swap ? 7 : 18], d = s.dir[a.team]; s.phase = 'play'; s.set = null;
      for (const q of s.ps) { s.resetPl(q); q.off = q !== a && q !== b; } a.x = -26 * d; a.z = (i % 5) - 2; b.x = (-20 + (i % 3)) * d; b.z = a.z + ((i % 7) - 3); a.face = (Math.PI / 2) * d; b.face = -a.face; s.putBall(a.x + 0.6 * d, a.z); s.gain(a); read(s);
      for (let k = 0; k < 480 && s.phase === 'play'; k++) { s.step(DT, newInput()); s.events.length = 0; if (s.ball.owner === b) { won++; break; } if (a.kick || (a.x * d > 14 && s.ball.owner === a)) { kept++; break; } }
    } return won / (won + kept);
  }, x = duel(false), y = duel(true);
  check('teke tekte iki taraf da kazanabilir', between(x, 0.2, 0.8) && between(y, 0.2, 0.8) && Math.abs(x - y) < 0.2, `savunma ${pct(x)}, takımlar değişince ${pct(y)}`);
}

// ------------------------------------------------------------------ 2. what must not happen
title('2. Olmaması gerekenler');
{
  const no = (name: string, plot: Plot, prepare?: (g: ReturnType<typeof stage>) => void) => {
    const g = stage({ ball: 'none', ...plot }); prepare?.(g); const was = [g.a.state, g.b.state], ok = g.act.charge(g.b, g.a); g.run(40, stop, stop);
    check(`omuz atılamaz: ${name}`, !ok && !g.hits.length && !g.seen('tackle').length && !g.seen('clash').length && g.a.state === was[0] && g.b.state === was[1], ok ? 'ATILDI' : 'etki yok');
  };
  no('dururken', { speed: 0, gap: 0.9 }); no('yürürken', { speed: 1.8, gap: 0.9 }); no(`${m(RUB.REACH + 0.1)} uzaktan`, { gap: RUB.REACH + 0.1 }); no('tam arkadan', { gap: 0.1, lead: -1 });
  no('karşıdan gelene', { gap: 0.9 }, (g) => { g.b.vx *= -1; g.b.face *= -1; }); no('yerdeki rakibe', { gap: 0.9 }, (g) => { g.s.setState(g.a, 'down', 'fall'); g.a.lock = 9; }); no('yeni denemişken', { gap: 0.9 }, (g) => { g.b.cool = 0.5; });
}
{
  const g = stage({ gap: 1.45 }).run(2, straight, straight), ok = g.act.charge(g.b, g.a); let low = 1; g.run(50, into(-2), straight, () => { low = Math.min(low, g.b.rub.poise); });      // he throws himself at a man who has gone
  check('boşa giden omuz kimseyi düşürmez, atan dengesinden verir', ok && !g.hits.length && g.a.state === 'move' && g.s.ball.owner === g.a && low < 0.9, `denge ${low.toFixed(2)}`);
}
{
  let ghosts = 0, tried = 0; for (let i = 0; i < 80; i++) { // the ball has gone while the foot was on its way
    const g = stage({ seed: 500 + i, gap: 0.5 + (i % 4) * 0.3, lead: 1.5, side: i % 2 ? 1 : -1, speed: 5 }), b = g.s.ball; g.act.tackle(g.b, false); g.run(2 + (i % 5), straight, straight); if (g.b.state !== 'charge' || b.owner !== g.a) continue; tried++;
    Object.assign(b, { owner: null, last: g.a, lastTeam: g.a.team, vx: -9 * g.u, vz: (i % 2 ? 9 : -9) * g.u, vy: 3 }); g.a.cool = 0.4; g.s.sinceKick = 0; const n = g.ev.length; g.run(40, straight, straight); if (g.a.state === 'down' || g.ev.slice(n).some((x) => x.e.e === 'steal' || x.e.e === 'tackle')) ghosts++;
  }
  check('top çıktıktan sonra uzanan ayak ne topu ne adamı bulur', tried > 60 && !ghosts, `${tried} deneme, ${ghosts} hayalet`);
}
{
  // hammering the button at somebody who only runs and always gets the ball back: every try costs balance, and he is never held in a chain of knocks
  const N = 90, tries = [0, 0], good = [0, 0]; let downs = 0, frames = 0, chain = 9;
  for (let i = 0; i < N; i++) {
    const g = stage({ human: true, swap: true, seed: 700 + i, side: i % 2 ? 1 : -1, gap: 1.3 }), { s, a, b } = g; let n = -1, fell = -9, was = a.state;
    g.run(240, straight, (me, he) => { const x = (he.x + he.vx * 0.2 - me.x) * g.u, z = (he.z - me.z) * g.u, l = hyp(x, z) || 1; return g.air() < 1.2 ? [1, Math.sign(z) * 0.6] : [x / l, z / l]; }, (t) => {
      frames++; if (a.state === 'down') { downs++; if (was !== 'down') { chain = Math.min(chain, t / 60 - fell); fell = t / 60; } } was = a.state;
      for (const h of g.hits.splice(0)) if (h.s > 0.3) good[n ? 1 : 0]++; if (s.ball.owner !== a && a.state === 'move') { s.putBall(a.x + 0.6 * g.u, a.z); a.cool = 0; s.gain(a); a.ownT = 1; } if (t % 6 === 0 && g.act.charge(b, a)) tries[++n ? 1 : 0]++;
    });
  }
  check('düğmeye asılmak doğru andan iyi değil (sarsan: ilk / sonraki)', tries[1] > N && good[1] / tries[1] < (good[0] / tries[0]) * 0.8, `${pct(good[0], tries[0])} / ${pct(good[1], tries[1])}, ${(tries[1] / N).toFixed(1)} tekrar`);
  check('kimse art arda darbeyle yerde tutulamaz', chain > 1.5 && downs / frames < 0.3, `en kısa ara ${chain > 8 ? '-' : sec(chain)}, yerde ${pct(downs, frames)}`);
}
{
  const hit = (difficulty: number) => { const r = shoulders(200, { human: true, difficulty, gap: 1.35 }, straight, 6); return { down: r.down / r.landed, lost: r.lost / r.landed }; }, easy = hit(0.45), hard = hit(0.95);
  check('KOLAY oyuncuyu ezmez, ZOR hissettirir (top kaybı, düşme)', easy.down < 0.04 && easy.lost < hard.lost - 0.15, `${pct(easy.lost)} ${pct(easy.down)} / ${pct(hard.lost)} ${pct(hard.down)}`);
}
{
  let fouls = 0, pushes = 0, late = 0; for (let i = 0; i < 60; i++) { // a word after the whistle, inside the pause the restart needs anyway
    const g = stage({ seed: 1200 + i }), { s, a, b } = g, mate = s.ps[8]; mate.x = a.x - 1.5; mate.z = a.z + 2; a.vx = b.vx = 0; s.rules.contact(b, a, { ball: false, speed: 5, behind: true, late: true, slide: false }); if (s.set?.kind !== 'freekick' || s.shown) continue; fouls++;
    let push = false; for (let k = 0; k < 90; k++) { s.step(DT, newInput()); if (s.phaseT > 0 && [a, mate].some((p) => p.clip === 'push') && s.phase === 'dead') push = true; } if (push) pushes++; if (s.phase !== 'setpiece' || b.state !== 'move' || a.state === 'emote' || mate.state === 'emote') late++;
  }
  check('faulden sonra bazen itişme olur, oyun gecikmez', fouls > 20 && pushes > 5 && pushes < fouls && !late, `${pushes}/${fouls} faulde`);
}

// ------------------------------------------------------------------ 3. directions and keys
title('3. Yön ve klavye');
{
  const path = (o: Plot, z = 1) => { const g = stage({ ball: 'loose', fixed: true, ...o }).run(20, into(0.8), into()), out: number[] = []; g.act.charge(g.b, g.a); g.run(50, straight, into(), () => { for (const p of [g.a, g.b]) out.push(p.x * g.u, p.z * g.u * z, p.rub.edge, p.rub.press); }); return out; };
  const base = path({}), off = (o: Plot, z = 1) => { const y = path(o, z); return Math.max(...base.map((v, i) => Math.abs(v - y[i]))); }, turned = off({ turn: true }), swapped = Math.max(off({ swap: true }), off({ swap: true, turn: true })), mirrored = off({ side: -1 }, -1);
  check('saha dönünce aynı mücadele', turned < 1e-6, turned.toExponential(0)); check('takımlar yer değişince aynı mücadele', swapped < 1e-6, swapped.toExponential(0)); check('sol omuz sağ omuzla aynı', mirrored < 1e-6, mirrored.toExponential(0));
}
{
  // the real key handler, fed with key events. The keyboard always plays the first team; the script moves the computer's man
  const on: Record<string, ((e: unknown) => void)[]> = {}, G = globalThis as Record<string, unknown>; G.addEventListener = (t: string, f: (e: unknown) => void) => { (on[t] ??= []).push(f); }; if (!G.navigator) G.navigator = {};
  const C = new Controls(), down = new Set<string>(), send = (code: string, d: boolean) => { for (const f of on[d ? 'keydown' : 'keyup'] ?? []) f({ code, repeat: false, preventDefault() {} }); };
  const hold = (...want: string[]): Input => { for (const k of [...down]) if (!want.includes(k)) { down.delete(k); send(k, false); } for (const k of want) if (!down.has(k)) { down.add(k); send(k, true); } C.used(); return C.poll(DT); };
  const keys = (o: Plot, n: number, he: Drive, want: (t: number) => string[], each?: (g: ReturnType<typeof stage>, t: number) => void) => { hold(); hold(); const g = stage({ human: true, free: o.swap ? 'b' : 'a', ...o }); let k = 0; g.run(n, he, he, () => each?.(g, k++), (t) => hold(...want(t))); hold(); return g; };
  const ways = [[false, 1], [false, -1], [true, 1], [true, -1]] as [boolean, 1 | -1][], every = (f: (turn: boolean, side: 1 | -1, go: string, to: string, from: string) => boolean) => ways.every(([turn, side]) => { const up = (side > 0) !== turn; return f(turn, side, turn ? 'ArrowLeft' : 'ArrowRight', up ? 'ArrowUp' : 'ArrowDown', up ? 'ArrowDown' : 'ArrowUp'); });
  let v = 9, away = 9, lean = 9;      // as long as the shoulders touch: once he is half a step in front the same arrow cuts across, at the same pace
  check('E + ok: adama doğru basınca omuz verir, koşusunu bozmaz', every((turn, side, go, to) => { let peak = 0, slow = 9, n = 0; const g = keys({ turn, side }, 60, straight, () => [go, to, 'KeyE'], ({ a }) => { if (a.rub.press > 0.5) { n++; peak = Math.max(peak, a.rub.lean); slow = Math.min(slow, hyp(a.vx, a.vz)); } }), w = Math.abs(g.b.z) - 1; lean = Math.min(lean, peak); v = Math.min(v, slow); away = Math.min(away, w); return n > 12 && peak > 0.8 && w > 0.4 && slow > 7 && g.s.ball.owner === g.a; }), `yaslanma ${lean.toFixed(2)}, en az ${v.toFixed(1)} m/s, rakip ${m(away)} kaydı`);
  check('ters ok: yaslanmaz, ayrılıp gider', every((turn, side, go, _to, from) => { const g = keys({ turn, side }, 60, straight, () => [go, from, 'KeyE']); return g.a.rub.lean < 0.1 && g.air() > RUB.PART; }), 'dört yönde');
  check('E deparı açar', keys({ gap: 9 }, 80, straight, () => ['ArrowRight', 'KeyE']).a.vx > keys({ gap: 9 }, 80, straight, () => ['ArrowRight']).a.vx + 1.5, 'fark > 1.5 m/s');
  let shoulders = 0; check('D dokunuşu yan yanayken omuzdur, şut biriktirmez', every((turn, side, go) => { const g = keys({ swap: true, turn, side, gap: 1.3 }, 40, straight, (t) => (t >= 6 && t < 10 ? [go, 'KeyE', 'KeyD'] : [go, 'KeyE'])); shoulders += g.hits.length; return g.hits.length === 1 && g.hits[0].by === g.b && !g.s.me.buf && !g.s.charging; }), `${shoulders}/4 isabet`);
  check('D dokunuşu topun önündeyken ayak uzatır', every((turn, side, go) => { let poke = false; keys({ swap: true, turn, side, gap: 0.2, lead: 1.9, speed: 3 }, 30, straight, (t) => (t >= 3 && t < 7 ? ['KeyD'] : []), (g) => { if (g.b.state === 'charge' && g.b.clip.startsWith('poke')) poke = true; }); void go; return poke; }), 'dört yönde');
  let ride = 9; check('D basılı: yetişir ve yaslanır, omuzu kendi atmaz', every((turn, side, go) => { let n = 0; const g = keys({ swap: true, turn, side, gap: 3.2 }, 110, straight, () => [go, 'KeyE', 'KeyD'], (q) => { if (q.b.rub.lean > 0.5 && q.b.rub.press > 0.3) n++; }); ride = Math.min(ride, n / 60); return n > 24 && !g.hits.length; }), `en az ${sec(ride)} omuz omuza`);
  const race = (x: number, from: number, to: number) => { let k = 0; const g = keys({ ball: 'loose', gap: 1 }, 40, straight, (t) => (t >= from && t < to ? ['ArrowRight', 'KeyE', 'KeyD'] : ['ArrowRight', 'KeyE']), (q) => { if (!k++) for (const p of [q.a, q.b, q.s.ball]) p.x += x; }); return { hit: g.hits.filter((h) => h.by === g.a).length, shot: g.s.me.buf?.kind === 'shoot' || g.s.charging === 'shoot' }; }, mid = race(0, 8, 13), box = race(52, 8, 13), long = race(0, 8, 39);
  check('boş topa koşarken D omuzdur, şuta dönüşmez', mid.hit === 1 && !mid.shot, `${mid.hit} omuz`); check('kale önünde ve basılı tutunca D yine erken şuttur', box.shot && !box.hit && long.shot, 'korundu');
}

// ------------------------------------------------------------------ 4. bodies
title('4. Gövdeler');
type P3 = [number, number, number];
/** the joints of public/assets/player.json, written down so that this check needs no assets */
const SKELETON: [string, string | null, number, number, number][] = [
  ['hips', null, 0, 0.97, 0], ['spine', 'hips', 0, 1.09, 0], ['chest', 'spine', 0, 1.25, -0.008], ['neck', 'chest', 0, 1.505, -0.022], ['head', 'neck', 0, 1.595, -0.004],
  ['clavL', 'chest', 0.03, 1.45, -0.005], ['armL', 'clavL', 0.187, 1.438, -0.015], ['foreL', 'armL', 0.3885, 1.2365, -0.015], ['handL', 'foreL', 0.5688, 1.0562, -0.015],
  ['clavR', 'chest', -0.03, 1.45, -0.005], ['armR', 'clavR', -0.187, 1.438, -0.015], ['foreR', 'armR', -0.3885, 1.2365, -0.015], ['handR', 'foreR', -0.5688, 1.0562, -0.015],
  ['thighL', 'hips', 0.094, 0.945, 0], ['shinL', 'thighL', 0.108, 0.515, 0.006], ['footL', 'shinL', 0.112, 0.088, -0.022], ['toeL', 'footL', 0.122, 0.022, 0.105],
  ['thighR', 'hips', -0.094, 0.945, 0], ['shinR', 'thighR', -0.108, 0.515, 0.006], ['footR', 'shinR', -0.112, 0.088, -0.022], ['toeR', 'footR', -0.122, 0.022, 0.105]];
/** the body of a player without skin: the same cues actors.ts gives it, and where every joint ends up on the pitch */
class Doll {
  rig = new Rig(SKELETON.map(([n, p, x, y, z]) => ({ n, p, j: [x, y, z] as P3 }))); C = newCue(); b: Body; private feet = [0, 0];
  /** the same number is the same person, with his own way of running */
  constructor(who: number) { habit = 4711 + who * 977; this.b = new Body({ rig: this.rig, root: { scale: { x: 1.1, y: 1.1, z: 1.1 } }, nod: 0, tilt: 0 } as never); }
  pose(p: Pl, s: Sim) {
    const C = this.C, B = s.ball, own = B.owner === p; Object.assign(C, { x: p.x, z: p.z, f: p.face, vx: p.vx, vz: p.vz, wish: hyp(p.wx, p.wz), ph: p.ph, own, ball: B, rub: p.rub, clip: '', t: 0, guard: p.state !== 'move' ? 0 : p.shuffle ? 1 : 0.9 * p.rub.hold * Math.max(0, Math.min(1, 2 - hyp(p.vx, p.vz) / 3)) }); C.look.set(B.x, B.y, B.z);
    if (p.state === 'charge') { C.clip = p.clip; C.t = p.t; } else if (p.state === 'down') { const c = CLIPS[p.clip]; C.clip = p.clip; C.t = p.clip.startsWith('stumble') || p.clip.startsWith('trip') ? (p.t * c.dur) / p.lock : p.t < 0.5 ? p.t : 0.5 + ((p.t - 0.5) * (c.dur - 0.5)) / Math.max(0.3, p.lock - 0.5); }
    const was = this.b.ft.map((f) => [f.x, f.z]); this.b.update(DT, C, s.now); this.slip = 0; this.b.ft.forEach((f, i) => { this.feet[i] = f.lock ? this.feet[i] + 1 : 0; if (this.feet[i] > 4 && Math.abs(f.pit) < 0.1) this.slip = Math.max(this.slip, hyp(f.x - was[i][0], f.z - was[i][1]) / DT); });
    finite(this.slip, ...this.rig.wp.flatMap((v) => v.toArray()), ...this.rig.wq.flatMap((q) => q.toArray()));
  }
  /** m/s of a foot that has been standing for a while */ slip = 0;
  at(n: string, x = 0, y = 0, z = 0): P3 { const i = this.rig.idx[n], v = this.rig.wp[i].clone(); if (x || y || z) v.add(v.clone().set(x, y, z).applyQuaternion(this.rig.wq[i])); v.multiplyScalar(1.1); const c = Math.cos(this.C.f), s = Math.sin(this.C.f); return [this.C.x + v.x * c + v.z * s, v.y, this.C.z - v.x * s + v.z * c]; }
  /** degrees the trunk leans towards a direction on the pitch */
  tilt(x: number, z: number) { const h = this.at('hips'), n = this.at('neck'); return Math.atan2((n[0] - h[0]) * x + (n[2] - h[2]) * z, n[1] - h[1]) * DEG; }
}
/** shortest distance between two pieces of line */
function apart(p: P3, q: P3, r: P3, s: P3) {
  const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], in01 = (x: number) => Math.max(0, Math.min(1, x)), u = sub(q, p), v = sub(s, r), w = sub(p, r), a = dot(u, u) || 1e-9, e = dot(v, v) || 1e-9, f = dot(v, w), c = dot(u, w), b = dot(u, v), den = a * e - b * b;
  let i = den > 1e-9 ? in01((b * f - c * e) / den) : 0, k = (b * i + f) / e; if (k < 0) { k = 0; i = in01(-c / a); } else if (k > 1) { k = 1; i = in01((b - c) / a); } return hyp(...[0, 1, 2].map((n) => p[n] + u[n] * i - r[n] - v[n] * k));
}
/** metres of air between two bodies, part by part: negative = one is inside the other */
function air(A: Doll, B: Doll) {
  const o = { head: 9, arm: 9, trunk: apart(A.at('hips'), A.at('neck', 0, -0.06), B.at('hips'), B.at('neck', 0, -0.06)) - 0.27, hand: 9 };
  for (const [x, y] of [[A, B], [B, A]]) {
    const h: [P3, P3] = [x.at('head', 0, 0.02), x.at('head', 0, 0.15, 0.01)], t: [P3, P3] = [x.at('hips'), x.at('neck', 0, -0.06)]; o.head = Math.min(o.head, apart(...h, y.at('head', 0, 0.02), y.at('head', 0, 0.15, 0.01)) - 0.2, apart(...h, y.at('hips'), y.at('neck')) - 0.23);
    for (const [s, k] of [['L', 1], ['R', -1]] as const) { const a = y.at('arm' + s), f = y.at('fore' + s), w = y.at('hand' + s), e = y.at('hand' + s, k * 0.05, -0.05); for (const [p, q, r] of [[a, f, 0.05], [f, w, 0.042], [w, e, 0.04]] as [P3, P3, number][]) { o.head = Math.min(o.head, apart(...h, p, q) - 0.105 - r); o.arm = Math.min(o.arm, apart(...t, p, q) - 0.13 - r); } o.hand = Math.min(o.hand, apart(...t, w, e) - 0.17); }
  }
  return o;
}
{
  interface Look { head: number; trunk: number; deep: number; n: number; slip: number[]; over: number } let who = 0;
  const all: Look = { head: 9, trunk: 9, deep: 0, n: 0, slip: [], over: 0 }, film = (g: ReturnType<typeof stage>, n: number, da: Drive, db: Drive, each?: (t: number, A: Doll, B: Doll, o: ReturnType<typeof air>) => void) => {
    const A = new Doll(++who), B = new Doll(++who); g.run(n, da, db, (t) => { A.pose(g.a, g.s); B.pose(g.b, g.s); const o = air(A, B); all.n++; all.head = Math.min(all.head, o.head); all.trunk = Math.min(all.trunk, o.trunk); if (o.arm < -0.12) all.deep++; for (const d of [A, B]) { if (d.slip) all.slip.push(d.slip); if (Math.max(d.at('handL')[1], d.at('handR')[1]) > d.at('head')[1] + 0.12) all.over++; } each?.(t, A, B, o); });
  };
  /** both trunks towards the man at the other side, degrees, when the push has settled */
  const lean = (side: 1 | -1, da: Drive, db: Drive) => { const g = stage({ side, fixed: true }), a: number[] = [], b: number[] = [], hand: number[] = []; film(g, 56, da, db, (t, A, B, o) => { if (t < 26 || t > 50) return; a.push(A.tilt(g.a.rub.x, g.a.rub.z)); b.push(B.tilt(g.b.rub.x, g.b.rub.z)); if (g.a.rub.hold > 0.35) hand.push(o.hand); }); return { a: mean(a), b: mean(b), hand: mean(hand) }; };
  const L = lean(1, straight, into()), R = lean(-1, straight, into()), W = lean(1, into(), straight), X = lean(1, into(), into());
  check('yüklenen rakibe yaslanır, itilen ondan açılır (sol ve sağ)', L.b > 9 && R.b > 9 && L.a < 3 && R.a < 3 && L.b - L.a > 14 && R.b - R.a > 14, `${L.b.toFixed(0)}° / ${L.a.toFixed(0)}° ve ${R.b.toFixed(0)}° / ${R.a.toFixed(0)}°`);
  check('üstünlük değişince pozlar da değişir', W.a > 9 && W.b < 3 && X.a > 6 && X.b > 6, `topla ${W.a.toFixed(0)}° / ${W.b.toFixed(0)}°, karşılıklı ${X.a.toFixed(0)}° / ${X.b.toFixed(0)}°`);
  check('açılan kol rakibe gerçekten değer', between(Math.max(L.hand, R.hand), -0.08, 0.14), m(Math.max(L.hand, R.hand)));
  { // a man at his back: he sits down against him, the other one has a hand on him
    const g = stage({ gap: 0.12, lead: -1.3, speed: 2.5 }), a: number[] = [], b: number[] = [], hand: number[] = [], he = who + 1; film(g, 120, (_a, _b, t) => (t < 20 ? [0.4, 0] : [0, 0]), at, (t, A, B, o) => { if (t < 50) return; a.push(A.tilt(1, 0)); b.push(B.tilt(1, 0)); hand.push(o.hand); });
    const free = new Doll(he), q = stage({ gap: 9, speed: 3.6 }), n: number[] = []; q.run(90, (me) => (me.vx > 3.6 ? [0, 0] : [0.5, 0]), stop, (t) => { free.pose(q.a, q.s); if (t > 40) n.push(free.tilt(1, 0)); });
    check('arkasından bastırılan geriye yaslanır, bastıran elini ona koyar', mean(a) < mean(n) - 4 && mean(b) > 6 && mean(hand) < 0.14, `${mean(a).toFixed(0)}° (serbest ${mean(n).toFixed(0)}°), el ${m(mean(hand))}`);
  }
  let away = 99, tide = 99; for (const side of [1, -1] as const) for (const turn of [false, true]) for (const poise of [1, 0.3]) for (const seed of [5, 6, 7]) { // the blow: away from the shoulder, whichever side it comes from
    const g = stage({ gap: 1.35, side, turn, seed }), da = straight, x = -g.b.x + g.a.x, z = g.a.z - g.b.z, l = hyp(x, z); let peak = -99, moved = 0, h = -1; film(g, 6, da, straight); g.a.rub.poise = poise; g.act.charge(g.b, g.a); const z0 = g.a.z;
    film(g, 40, da, straight, (t, A) => { if (h < 0 && g.hits.length) h = t; if (h >= 0 && t < h + 22) peak = Math.max(peak, A.tilt(x / l, z / l)); moved = (g.a.z - z0) * (z / l); }); away = Math.min(away, peak); tide = Math.min(tide, moved);
  }
  check('darbe onu omuzdan uzağa savurur, hangi yandan gelirse gelsin', away > 7 && tide > 0.35, `en az ${away.toFixed(0)}°, ${m(tide)}`);
  { const free: number[] = [], d = new Doll(1), q = stage({ gap: 9 }); q.run(120, straight, straight, () => { d.pose(q.a, q.s); if (d.slip) free.push(d.slip); });
    check('kafa ve gövde hiçbir karede iç içe geçmez', all.head > -0.06 && all.trunk > 0, `kafa ${m(all.head)}, gövde ${m(all.trunk)}, ${all.n} kare`); check('kol gövdeye gömülmez, el baş üstüne çıkmaz', all.deep / all.n < 0.02 && all.over / all.n < 0.03, `${pct(all.deep, all.n)} / ${pct(all.over, all.n)}`);
    check('basan ayak kaymaz', mean(all.slip) < Math.max(0.35, mean(free) * 1.5), `${mean(all.slip).toFixed(2)} m/s, serbest koşuda ${mean(free).toFixed(2)}`); }
}

// ------------------------------------------------------------------ 5. whole matches
title('5. Maçlar');
/** a plain player at the keyboard: eight directions, a decision every quarter of a second, D sometimes tapped and sometimes held */
function fingers(s: Sim, I: Input) {
  let key: BtnName | '' = '', left = 0, next = 0, n = 0; return (t: number) => {
    const p = s.ctrl, b = s.ball, own = b.owner === p, set = s.set?.taker === p && s.set.ready, d = s.dir[0], near = Math.min(...s.ps.filter((q) => q.team && !q.off).map((q) => hyp(q.x - p.x, q.z - p.z)));
    if (t % 15 === 0) {
      const hug = own && p.rub.press > 0.3 && n % 3 > 0 ? p.rub : null, x = own || set ? d : b.x - p.x, z = hug ? hug.z * 2 : own || set ? (Math.abs(p.z) > 9 ? -p.z : 0) : b.z - p.z, a = Math.abs(x) > 0.55 ? Math.sign(x) : 0, c = Math.abs(z) > 0.55 ? Math.sign(z) : 0, l = hyp(a, c) || 1; I.mx = a / l; I.mz = c / l; I.sprint = true;
      if (!key && t >= next) { if (own || set) { if (hyp(s.goalX(0) - p.x, p.z) < 22) { key = 'shoot'; left = [16, 24, 31, 38][n % 4]; } else if (set || !p.idx || (near < 2 && n % 2)) { key = 'pass'; left = 7; } } else if (b.owner?.team && hyp(x, z) < 4) { key = 'tackle'; left = n % 2 ? 6 : 40; } n++; if (key) next = t + left + 20; }
    }
    for (const k of BTNS) { const q = I[k], on = key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.down = on; q.t = on ? q.t + DT : 0; } if (--left <= 0) key = '';
  };
}
{
  const bad: string[] = [], levels = [0.45, 0.76, 0.95], sum = levels.map(() => ({ falls: 0, fouls: 0, clash: 0, touch: 0, mine: 0, his: 0, down: 0 })); let falls = 0, far = 0, jump = 0, close = 0, pairs = 0, dirty = 0, take = 0;
  levels.forEach((difficulty, L) => {
    for (let i = 0; i < MATCHES; i++) {
      const human = i % 4 !== 3 || L !== 1, s = new Sim({ half: 110, difficulty, seed: 4200 + i, human, style: STYLES[1 + (i % 4)] }, [0.8, 0.8]), I = newInput(), play = fingers(s, I), R = sum[L], knock = s.knock.bind(s), gain = s.gain.bind(s), barge = s.clinch.barge.bind(s.clinch), bump = new Map<Pl, number>(); let bx = 0, bz = 0, was = '';
      s.knock = (p, vx, vz, f, low, by = null, clean) => { // whoever loses his feet was touched, sold a dummy by somebody beside him, or stood in the way of a shot
        falls++; const b = s.ball, d = by ? hyp(by.x - p.x, by.z - p.z) : Math.min(hyp(b.x - p.x, b.z - p.z) - 0.4, ...s.mates(1 - p.team).map((q) => hyp(q.x - p.x, q.z - p.z))); if (d > 1.76 && s.now - (bump.get(p) ?? -9) > 0.4) { far++; if (bad.length < 4) bad.push(`düşme ${m(d)} ${p.state} ${by ? by.state : 'top'}`); } knock(p, vx, vz, f, low, by, clean);
      };
      s.gain = (p, force) => { const d = hyp(s.ball.x - p.x, s.ball.z - p.z); if (p.idx && s.ball.owner !== p) take = Math.max(take, d); gain(p, force); };
      s.clinch.barge = (p, o) => { barge(p, o); if (p.team) R.his++; else R.mine++; if (o.state === 'down' && !o.team) R.down++; };
      s.setPhase('kickoff'); for (let t = 0; t < 36000 && s.phase !== 'full' && !s.so; t++) {
        if (human) play(t); bx = s.ball.x; bz = s.ball.z; was = s.phase; s.step(DT, I); finite(s.ball.x, s.ball.y, s.ball.z, ...s.ps.map((p) => p.x + p.z + p.rub.px + p.rub.pz));
        for (const e of s.events) { if (e.e === 'foul') R.fouls++; else if (e.e === 'clash') { R.clash++; bump.set(e.on, s.now); } if ((e.e === 'tackle' || e.e === 'clash') && hyp(e.p.x - e.on.x, e.p.z - e.on.z) > (e.e === 'tackle' && e.p.state === 'slide' ? 1.7 : 1.3)) { far++; if (bad.length < 4) bad.push(`${e.e} ${m(hyp(e.p.x - e.on.x, e.p.z - e.on.z))} ${e.p.state}`); } } s.events.length = 0;
        if (s.phase === 'play' && was === 'play' && s.ball.owner?.idx !== 0) { const v = hyp(s.ball.x - bx, s.ball.z - bz) / DT; if (v > 48) { jump++; if (bad.length < 4) bad.push(`top ${v.toFixed(0)} m/s`); } }      // a keeper's gloves pull it in by their own rules
        const corner = s.set?.kind === 'corner'; for (const p of s.ps) { if (p.state === 'down' && p.t < DT * 1.5 && !p.clip.startsWith('rise') && !p.clip.startsWith('pain')) R.falls++; if (s.phase !== 'play' && was !== 'play' && !corner && (p.rub.px || p.rub.pz || p.state === 'charge' && p.t < DT)) dirty++; }
        if (s.phase === 'play') { if (s.ball.owner && s.ball.owner.rub.press > 0.3) R.touch += DT; for (const p of s.ps.slice(1, 11)) for (const q of s.ps.slice(12)) if (p.state === 'move' && q.state === 'move' && !p.off && !q.off && !p.leap && !q.leap && Math.abs(p.x - q.x) < 1.2) { const d = hyp(p.x - q.x, p.z - q.z); if (d < 1.2) { pairs++; if (d < 0.66) close++; } } }
        if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
      }
    }
    const R = sum[L], k = (v: number) => (v / MATCHES).toFixed(1); console.log(`       ${['KOLAY', 'ORTA ', 'ZOR  '][L]} maç başına: düşme ${k(R.falls)}, faul ${k(R.fouls)}, çarpışma ${k(R.clash)}, topla temas ${k(R.touch)} s, omuz ${k(R.mine)} oyuncu ${k(R.his)} rakip`);
  });
  check('her düşmenin ve darbenin yanında bir nedeni var', !far, `${falls} düşme, ${far} uzaktan ${bad.join('; ')}`); check('top ışınlanmaz, uzaktan sahiplenilmez', !jump && take < 1.75, `en uzak ilk dokunuş ${m(take)}`);
  check('rakipler birbirinin içinde koşmaz', close / pairs < 0.01, `${pct(close, pairs)} yakın karede`); check('duran topta, penaltıda ve düdükten sonra itiş işlemez', !dirty, `${dirty} kare`);
  const per = (f: (r: (typeof sum)[number]) => number) => sum.map((r) => f(r) / MATCHES); check('düşme ve faul sıklığı ölçülü', Math.max(...per((r) => r.falls)) < 30 && Math.max(...per((r) => r.fouls)) < 8, `en çok ${Math.max(...per((r) => r.falls)).toFixed(0)} / ${Math.max(...per((r) => r.fouls)).toFixed(1)}`);
  check('rakip omzu ZOR ve ORTA maçta kullanır, KOLAY maçta seyrek', per((r) => r.his)[2] >= 1 && per((r) => r.his)[1] >= 0.5 && per((r) => r.his)[0] <= 1.5 && sum[0].down === 0, per((r) => r.his).map((x) => x.toFixed(1)).join(' / '));
}

// ------------------------------------------------------------------ 6. gloves
title('6. Eldiven');
{
  // the ball meets him somewhere within a step: up to there it flies its old way, from there its new one, and both together take this one step. Both goals, both sides, from both sides, every way to turn it away, the last ones from the mark.
  // Height, then two places beside him. The first is as far as a match asks this of him, with the time he needs for it: hands, foot and body close to where he stands, a parry two metres off, at full stretch round the post. The second is beyond him:
  // foot and body never leave the middle, in 0.3 s his legs carry him a metre and a half, and no dive ends at the post
  const WAYS: [SaveKind, number, number, number, 'parry' | 'tip', boolean?][] = [['scoop', 0.3, 0.5, 3.1, 'parry'], ['basket', 1, 0.5, 3.1, 'parry'], ['high', 1.8, 0.5, 3.1, 'parry'], ['leg', 0.3, 1.25, 1.6, 'parry'], ['block', 0.9, 0.55, 1.6, 'parry'], ['punch', 2, 1.2, 3.1, 'parry'], ['low', 0.3, 2, 4, 'parry'], ['low', 0.3, 3.4, 4, 'tip'],
    ['mid', 1, 2, 4, 'parry'], ['mid', 1, 3.4, 4, 'tip'], ['top', 1.9, 2, 4, 'parry'], ['top', 1.9, 3.4, 4, 'tip'], ['tip', 2.4, 1.15, 4, 'tip'], ['low', 0.3, 3.4, 4, 'tip', true], ['top', 1.9, 3.4, 4, 'tip', true]];
  let all = 0, turned = 0, off = 0, at = '', arm = 0, past = 0, bent = 0, gap = 99; const lost = new Set<string>(), won = new Set<string>(), names = (a: Set<string>) => (a.size ? `, yanlış: ${[...a].join(', ')}` : '');
  for (const d of [1, -1]) for (const side of [1, -1]) for (const from of [0.5, -0.5]) for (const v of [12, 35]) for (const part of [0.02, 0.25, 0.5, 0.75, 0.98]) for (const [kind, y, near, far, out, pen = false] of WAYS) { all++; for (const wide of [near, far]) {
    const s = new Sim({ half: 600, difficulty: 0.95, seed: 59 + all, human: false }, [0.8, 0.8]), g = s.gk(0), by = s.ps[20], b = s.ball, T = ((wide === near ? Math.max(18, Math.ceil(reachTime(near, y) * 60)) : 18) + part) * DT, x = d * (1.5 - F.HX), z = side * wide, what = `${kind} ${out}${pen ? ' penaltı' : ''}`;
    s.setPhase('play'); s.set = null; s.dir = [d, -d]; for (const q of s.ps) { s.resetPl(q); q.off = q.idx !== 0 && q.idx !== 9; q.x = d * 20; q.z = q.team ? 20 : -20; } g.x = d * (1.2 - F.HX); g.z = 0; g.face = (Math.PI / 2) * d;
    s.putBall(x + d * Math.cos(from) * v * T, z + Math.sin(from) * v * T); (s as any).launch(x, y, z, T); b.last = by; b.lastTeam = 1; b.shot = { by, t: 0, on: false, fine: false, dist: 15, pen }; read(s); plan(s, g, T, x, y, z, out, true, kind);
    const S = g.save!, free = s.ghost(); let x0 = 0, z0 = 0, v0 = 1, gx = 0, gz = 0; for (let i = 0; i < 60 && !S.done; i++) { x0 = b.x; z0 = b.z; v0 = hyp(b.vx, b.vz); gx = g.x; gz = g.z; s.step(DT, newInput()); s.fly(free, DT / 2, false); s.fly(free, DT / 2, false); }
    const reach = hyp(S.x - gx, S.z - gz); finite(reach);      // from the middle of him to the ball as it comes past
    if (wide === far) { // his own verdict does not count here: the ball is where it would be without him, it is still the striker's, and nobody has been given a save
      const e = hyp(b.x - free.x, b.y - free.y, b.z - free.z); finite(e); if (S.done && b.last === by && !b.owner && !s.stats.saves[0] && !s.events.some((q) => q.e === 'save')) past++; else won.add(what); bent = Math.max(bent, e); gap = Math.min(gap, reach); continue;
    }
    const rest = DT - hyp(S.x - x0, S.z - z0) / v0, e = hyp(b.x - S.x - b.vx * rest, b.z - S.z - b.vz * rest); finite(e); if (S.done && b.last === g && !b.owner) turned++; else lost.add(what); arm = Math.max(arm, reach); if (e > off) { off = e; at = ` (${what}, ${v} m/s, adımın ${pct(part)} anında)`; }
  } }
  check('çelinen top değdiği adımda yalnız bir adımlık yol alır', turned === all && off < 0.005, `${turned}/${all} kurtarış, sapma en çok ${(off * 1000).toFixed(1)} mm${at}${names(lost)}`);
  check('yetişemediği uzak topu çelmez, top kaleci yokmuş gibi uçar', past === all && bent < 1e-9 && arm < gap, `${past}/${all} top, sapma ${(bent * 1000).toFixed(1)} mm, gövdeye en az ${m(gap)}, çeldiği en çok ${m(arm)}${names(won)}`);
}
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`);
if (broken) process.exit(1);
