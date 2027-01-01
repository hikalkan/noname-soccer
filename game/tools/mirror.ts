// node tools/mirror.ts - the same button gives both people the same. The mirror experiment of tools/localplay.ts (section 2) step by step: which man or ball is the first to differ, and what is left of it at the strike
// Two things are not the same for both sides by themselves:
// 1. the beat. Not everybody thinks in every step: the keepers take turns, the two sides make their plans seven steps apart, the ball is read in every fifth. MIRROR steps later all of it is the other way round,
//    so P2 begins that much later. A and B leave it as it is and only show what it does to the keepers, C holds it still: from there on nothing may differ
// 2. the order. Men move one after the other, the first side first: number 9 strikes before the keeper in front of him has made this step, number 21 after it. Whoever strikes at goal looks at everybody as he stood
//    before anybody moved (Sim.stood): D strikes from all over the pitch, because one step of a keeper or of a man in the way changes something only where he stands right on a border
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type BtnName, type Input } from '../src/game/types.ts';

const DT = 1 / 60, /** odd times 7 for keepers, plans and whose buttons come first, and a multiple of 5 and 3 for what both sides do in the same step */ MIRROR = 105, /** no more than what a computer rounds off */ SAME = 1e-6; let bad = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}  (${info})`); };
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
type Two = [number, number];
type Act = [name: string, button: BtnName | 'run' | 'turn', steps: number, at: Two, arrows: Two];
/** the six of localplay.ts */
const ACTS: Act[] = [['şut', 'shoot', 31, [32, -6], [1, 0.4]], ['uzak şut', 'shoot', 40, [24, 8], [1, 0]], ['pas', 'pass', 10, [5, 4], [1, 0.2]], ['orta', 'lob', 24, [38, 22], [0.7, -0.7]], ['depar', 'run', 0, [0, 0], [1, 0]], ['dönüş', 'turn', 0, [0, 0], [1, 0]]];
const WHO = ['top', 'vuran', 'öteki', 'karşı kaleci', 'kendi kalecisi'] as const;
/** the other person's man: where he is, which way he runs, and how unlucky the strike is: 1 = off by as much as is usual, 0 = it goes where it is meant to */
interface Rival { at: Two; way: Two; luck: number }
const AWAY: Rival = { at: [-20, 20], way: [0, 0], luck: 0 };
/** every step as the one who plays sees it: x, z, vx, vz of the ball and four men, and what else the ball has got at the end. was, is = the keeper in front of him before and after the last step, edge = beside which place of his an unaimed shot picks its corner, all across the pitch in metres */
interface Run { steps: number[][]; ball: number[]; hit: string; was: number; is: number; edge: number }
function run(me: Side, [, k, n, at, way]: Act, tick: number, rival = AWAY): Run {
  const S = new Sim({ half: 600, difficulty: 0.76, seed: 11, human: true, seats: [0, 1] }, [0.8, 0.8]), s = me ? -1 : 1, I = [newInput(), newInput()], J = I[me], K = I[1 - me], two = [S.ps[9], S.ps[21]], p = two[me], q = two[1 - me], g = S.gk(1 - me), out: Run = { steps: [], ball: [], hit: '', was: 0, is: 0, edge: 0 }; S.tick = tick;
  // chance says the same to both; how far a strike goes astray is asked for twice, first across the pitch, which is turned round for the second person, then upwards
  let asked = 0; S.rng.next = () => 0.5; S.rng.gauss = () => rival.luck * (asked++ % 2 ? 1 : s);
  for (const m of ['speed', 'skill', 'power'] as const) q[m] = p[m] = 0.8; S.set = null; S.setPhase('play'); for (const c of S.ps) { c.off = !(two.includes(c) || c.idx === 0 || c.idx === 5); c.think = 9; c.vx = c.vz = c.ph = 0; if (c.idx === 5) { c.x = -S.dir[c.team] * 30; c.z = S.dir[c.team] * 25; } }
  Object.assign(p, { x: at[0] * s, z: at[1] * s, face: me ? -Math.PI / 2 : Math.PI / 2 }); Object.assign(q, { x: rival.at[0] * s, z: rival.at[1] * s }); S.people.all[me].man = p; S.people.all[1 - me].man = q; Object.assign(S.ball, { x: p.x + 0.4 * s, z: p.z, y: 0.125, vx: 0, vy: 0, vz: 0 }); S.gain(p); S.events.length = 0;
  for (let i = 0; i < 100 && !out.hit; i++) {
    const b = S.ball, z = g.z; J.mx = way[0] * s; J.mz = way[1] * s; J.sprint = true; K.mx = rival.way[0] * s; K.mz = rival.way[1] * s; if (k !== 'run' && k !== 'turn') hold(J, k, i >= 5 && i < 5 + n); else if (k === 'turn' && i > 40) J.mz = s;
    S.step(DT, I); out.steps.push([b, p, q, g, S.ps[me * 11]].flatMap((o) => [o.x * s, o.z * s, o.vx * s, o.vz * s])); out.was = z * s; out.is = g.z * s; out.edge = b.z * s * 0.15;
    for (const e of S.events.splice(0)) if (e.e === 'kick') { out.hit = e.kind; out.ball = [b.y, b.vy, b.curl, b.lift]; }
  }
  return out;
}
const m = (x: number) => x.toFixed(3), gap = (a: number[], b: number[]) => a.map((v, i) => Math.abs(v - b[i]));
/** what the one who plays gets of it: the ball and his own man, at the end */
const felt = (a: Run, b: Run) => (a.steps.length === b.steps.length && a.hit === b.hit ? Math.max(...gap(a.steps.at(-1)!, b.steps.at(-1)!).slice(0, 8), ...gap(a.ball, b.ball)) : 99);
function compare(title: string, a: (x: Act) => Run, b: (x: Act) => Run) {
  console.log('\n' + title); let most = 0;
  for (const act of ACTS) {
    const u = a(act), v = b(act), n = Math.min(u.steps.length, v.steps.length), d = Array.from({ length: n }, (_, i) => gap(u.steps[i], v.steps[i])), i = d.findIndex((x) => Math.max(...x) > 1e-9), f = felt(u, v); most = Math.max(most, f);
    const men = i < 0 ? '' : WHO.filter((_, w) => Math.max(...d[i].slice(w * 4, w * 4 + 4)) > 1e-9).join(', ');
    console.log(`  ${act[0].padEnd(9)} top ve vuran ${f.toExponential(0).padStart(5)}   ${i < 0 ? 'her adımda aynı' : `ilk fark ${i + 1}. adımda (${n} adım): ${men}`}${act[1] === 'shoot' ? `   kaleci ${m(u.was)} > ${m(u.is)} | ${m(v.was)} > ${m(v.is)}, köşe sınırı ${m(u.edge)}` : ''}`);
  }
  return most;
}
console.log('kaleci a > b = vuruş adımından önce ve sonra nerede');
compare('A. P1 ile P2, saat ikisinde de 0', (a) => run(0, a, 0), (a) => run(1, a, 0));
compare('B. P1 ile yine P1, saat 0 ve 1: taraf aynı, yalnız düşünme sırası başka', (a) => run(0, a, 0), (a) => run(0, a, 1));
for (const t of [0, 1]) { const most = compare(`C${t}. P1 ile P2, düşünme sırası eşit: saat ${t} ve ${t + MIRROR}`, (a) => run(0, a, t), (a) => run(1, a, t + MIRROR)); check('aynı düğme ikisine aynı topu verir', most < SAME, `en çok ${most.toExponential(1)}`); }

console.log('\nD. Ok vermeden kaleye, her yerden iki başlangıçta: P1 ile P2 kaç kez başka vurur');
/** `least` = so many strikes there have to be at the least, or it says nothing */
function everywhere(name: string, kind: string, least: number, tries: Iterable<[Act, Rival]>) {
  let n = 0, corner = 0, bent = 0, most = 0; for (const [act, rival] of tries) for (const t of [0, 1]) {
    const u = run(0, act, t, rival), v = run(1, act, t + MIRROR, rival); if (u.hit !== kind && v.hit !== kind) continue; n++; const f = felt(u, v); most = Math.max(most, f); if (f > 1.5) corner++; else if (f > SAME) bent++;
  }
  check(name, n >= least && !corner && !bent, `${n} vuruş: başka köşe ${corner}, aynı köşe ama biraz başka ${bent}, en çok ${most.toExponential(1)}`);
}
function* places(button: BtnName, steps: number, [x0, x1]: Two, wide: number, by = 1): Generator<Act> { for (let x = x0; x <= x1; x += by) for (let z = -wide; z <= wide; z += by) yield ['', button, steps, [x, z], [1, 0]]; }
function* alone(acts: Iterable<Act>): Generator<[Act, Rival]> { for (const a of acts) yield [a, AWAY]; }
everywhere('şut, 13-34 m', 'shot', 1200, alone(places('shoot', 34, [18, 39], 14)));
everywhere('ayak içiyle yerleştirilen şut', 'shot', 1200, alone(places('shoot', 15, [18, 39], 14)));
everywhere('kalecinin üstünden aşırtma', 'chip', 200, alone(places('lob', 24, [20, 39], 12)));
everywhere('rakip şutun yoluna koşar', 'shot', 400, (function* () { for (const a of places('shoot', 34, [14, 32], 12, 6)) for (let z = -8; z <= 8; z += 0.5) if (z) yield [a, { at: [Math.min(46, a[3][0] + 15), a[3][1] * 0.6 + z], way: [0, -Math.sign(z)], luck: 0 }]; })());
everywhere('rakip omuz başında, vuruş biraz dağılır', 'shot', 400, (function* () { for (const a of places('shoot', 34, [14, 32], 12, 6)) for (let z = 2; z < 6; z += 0.125) yield [a, { at: [a[3][0], a[3][1] + z], way: [0.9, -0.4], luck: 1 }]; })());

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
