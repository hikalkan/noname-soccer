// node tools/bump.ts - two rivals race for the same ball, shoulder to shoulder at a sprint: is it a fair fight, does it show, and is nobody punished for it twice?
// Real arrows and no button for the shoulder; every run is made on both sides, in every step, with the two of them in step and out of step.
// 1. a little more position, pace or muscle wins it most of the time, two equals share it
// 2. what becomes of the man on the ball who gives way: mostly a step, for the weaker one often a stagger, seldom the grass, and the referee has nothing to do with it
// 3. the same two for six seconds: whoever has just given way finds his feet first, and nobody is out of balance because somebody runs in front of him
// 4. whoever jogs, walks or stands keeps his feet, whatever leans on him
// 5. a person's man and the computer's give way by the same rule
// 6. short matches: it happens, it is rare, and it is no foul
// 7. whoever gives way with his own shoulder in the air: one contact, told where it happens
// Every limit is checked; the exit code is 1 when one of them is broken.
import { Sim } from '../src/game/sim.ts';
import { read } from '../src/game/ai.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, started = Date.now(), SIDES = [1, -1] as const, STEPS = [0.05, 0.17, 0.3, 0.43, 0.55, 0.67, 0.8, 0.93];
let broken = 0; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(62)} ${value}`); };
const share = <T>(a: T[], f: (x: T) => boolean) => a.filter(f).length / (a.length || 1), mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1), pc = (x: number) => `%${Math.round(100 * x)}`, sec = (x: number) => `${x.toFixed(2)} s`;

type End = 'step' | 'stagger' | 'fall';
const endOf = (p: Pl): End => (p.state !== 'down' ? 'step' : /^(stumble|trip)/.test(p.clip) ? 'stagger' : 'fall');

// ------------------------------------------------------------------ two men, one ball
interface Race { v?: number; /** m b is in front */ lead?: number; /** pace and muscle of a and b */ speed?: [number, number]; power?: [number, number]; /** who steers into the other one */ leans?: [boolean, boolean]; /** a has the ball instead of nobody */ owned?: boolean; seconds?: number; /** b is one of the computer's men and runs exactly as a person would */ computer?: boolean }
interface Given { t: number; who: 'a' | 'b'; end: End }
interface Result { given: Given[]; foul: boolean; /** both of them on the ground at once */ both: boolean; /** s they were body to body */ touch: number; /** how far the trunks of a and b have swung before anybody gave way */ sway: [number, number]; /** s one of them had no balance left while the other one was right in front of him */ stuck: number }
function race(o: Race, side: 1 | -1, step: number, apart: number): Result {
  const s = new Sim({ half: 600, difficulty: 0.76, seed: 300 + Math.round(step * 700 + apart * 90), human: true, seats: o.computer ? [0] : [0, 1] }, [0.8, 0.8]), a = s.ps[7], b = s.ps[18], v = o.v ?? 8, K = s.clinch as any, I = [newInput(), newInput()], out: Result = { given: [], foul: false, both: false, touch: 0, sway: [0, 0], stuck: 0 };
  s.phase = 'play'; s.set = null; s.now = 20; s.dir = [1, -1]; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; }
  [a, b].forEach((p, i) => { Object.assign(p, { x: -30 + i * (o.lead ?? 0), z: -i * side, vx: v, face: Math.PI / 2, think: 9, skill: 0.8, ph: (step + i * apart) % 1, speed: (o.speed?.[i] ?? 1) * Math.min(1, v / 8), power: o.power?.[i] ?? 1 }); if (s.people.all[i]) s.people.all[i].man = p; });
  if (o.owned) { s.putBall(a.x + 0.6, a.z); s.gain(a); a.ownT = 1; } else { s.putBall(a.x + 4, b.z / 2); s.ball.vx = v + 3; } s.sinceKick = 2; read(s);
  const way = (i: number): [number, number] => { const [p, q] = i ? [b, a] : [a, b], z = (o.leans ?? [true, true])[i] ? Math.sign(q.z - p.z) : 0, l = hyp(1, z); return [1 / l, z / l]; }, give = K.give.bind(K), guide = K.guide.bind(K); let t = 0;
  K.give = (w: Pl, y: Pl, ...r: number[]) => { give(w, y, ...r); out.given.push({ t: t * DT, who: y === a ? 'a' : 'b', end: endOf(y) }); };
  if (o.computer) { K.charge = () => false; K.guide = (dt: number) => { [a, b].forEach((p, i) => { [p.wx, p.wz] = way(i); p.run = true; p.shuffle = false; }); guide(dt); }; }
  for (; t < (o.seconds ?? 3) * 60; t++) {
    I.forEach((k, i) => { [k.mx, k.mz] = way(i); k.sprint = true; }); s.events.length = 0; s.step(DT, I); if (s.events.some((e) => e.e === 'foul')) out.foul = true; if (a.state === 'down' && b.state === 'down') out.both = true; const r = a.rub, f = r.x * r.ux + r.z * r.uz;
    if (r.foe === b && r.press > 0.3) { out.touch += DT; if ((f > 0.95 && r.poise < 0.1) || (f < -0.95 && b.rub.poise < 0.1)) out.stuck += DT; } if (!out.given.length) [a, b].forEach((p, i) => { out.sway[i] = Math.max(out.sway[i], hyp(p.rub.jx, p.rub.jz)); });
  } return out;
}
const races = (o: Race) => SIDES.flatMap((side) => STEPS.flatMap((step) => STEPS.map((apart) => race(o, side, step, apart))));
const settled = (a: Result[]) => a.filter((r) => r.given.length), byA = (a: Result[]) => settled(a).filter((r) => r.given[0].who === 'a'), loses = (a: Result[]) => byA(a).length / (settled(a).length || 1), when = (a: Result[]) => mean(settled(a).map((r) => r.given[0].t));
const ends = (a: Result[], e: End) => share(settled(a), (r) => r.given[0].end === e), text = (a: Result[]) => `adım ${pc(ends(a, 'step'))}, sendeler ${pc(ends(a, 'stagger'))}, düşer ${pc(ends(a, 'fall'))} (${settled(a).length})`;

console.log('1. Boş topa yan yana, ikisi de yaslı (8 m/s; a dengesini önce kaç kez verir)');
{
  const equal = races({}), foot = races({ lead: 0.15 }), half = races({ lead: 0.3 }), quick = races({ speed: [0.99, 1.01] }), firm = races({ power: [0.97, 1.03] }), strong = races({ power: [0.93, 1.08] });
  for (const [n, a] of [['eşit', equal], ['b yarım ayak önde', foot], ['b yarım adım önde', half], ['b %2 hızlı', quick], ['b biraz güçlü', firm], ['b belirgin güçlü', strong]] as [string, Result[]][]) console.log(`       ${n.padEnd(20)} ${pc(loses(a))}, ${sec(when(a))} sonra, temas ${sec(mean(a.map((r) => r.touch)))}; ${text(a)}`);
  check('iki eşit bölüşür, bir iki saniyede sonuçlanır', Math.abs(loses(equal) - 0.5) < 0.12 && settled(equal).length > 0.8 * equal.length && when(equal) > 0.9 && when(equal) < 2, `${pc(loses(equal))}, ${sec(when(equal))}`);
  check('önde olan dengesini vermez', [foot, half].every((a) => byA(a).length === settled(a).length), `${byA(foot).length} / ${settled(foot).length}, ${byA(half).length} / ${settled(half).length}`);
  check('küçük hız ve güç farkı çoğu zaman, belirgin güç hep kazanır', loses(quick) > 0.6 && loses(firm) > 0.57 && loses(strong) > 0.9, `${pc(loses(quick))} / ${pc(loses(firm))} / ${pc(loses(strong))}`);
}

console.log('\n2. Topu olan, karşı koymadan çizgisini verirse');
{
  const MEN: [string, [number, number]][] = [['güçlü', [1.1, 0.95]], ['eşit', [1, 1]], ['az zayıf', [0.98, 1.05]], ['zayıf', [0.95, 1.1]]], all = MEN.map(([n, power]) => { const a = [7, 8].flatMap((v) => races({ v, power, owned: true, leans: [false, true] })), mine = byA(a); console.log(`       ${n.padEnd(10)} ${text(mine)}, gövdesi ${mean(mine.map((r) => r.sway[0])).toFixed(2)} savrulur, yüklenenin ${mean(mine.map((r) => r.sway[1])).toFixed(2)}`); return { a, mine }; }), [strong, equal, less, weak] = all.map((x) => x.mine), feet = (a: Result[]) => 1 - ends(a, 'step');
  check('zayıf olan sık sendeler, eşit ve güçlü seyrek', feet(weak) > 0.25 && feet(weak) < 0.55 && feet(equal) < 0.2 && feet(strong) < 0.1, `${pc(feet(weak))} / ${pc(feet(equal))} / ${pc(feet(strong))}`);
  check('yalnız belirgin zayıf olan, o da seyrek düşer', ends(weak, 'fall') > 0 && ends(weak, 'fall') < 0.15 && [strong, equal, less].every((a) => ends(a, 'fall') === 0), `zayıf ${pc(ends(weak, 'fall'))}, az zayıf ${pc(ends(less, 'fall'))}`);
  check('itilenin sarsıldığı görülür', mean(weak.map((r) => r.sway[0])) > 1.5 * mean(weak.map((r) => r.sway[1])), `${mean(weak.map((r) => r.sway[0])).toFixed(2)} / ${mean(weak.map((r) => r.sway[1])).toFixed(2)}`);
  check('faul değildir, ikisi birden düşmez', all.every((x) => x.a.every((r) => !r.foul && !r.both)), `${all.reduce((n, x) => n + x.a.length, 0)} deneme`);
}

console.log('\n3. Altı saniye aynı ikili');
{
  const WEAK: [number, number] = [0.93, 1.12], long = [['toplu koşan zayıf', { owned: true, leans: [false, true], power: WEAK }], ['boş topta zayıf', { power: WEAK }], ['eşit', {}], ['5 m/s, toplu zayıf', { v: 5, power: WEAK, owned: true, leans: [false, true] }]] as [string, Race][];
  const seen = long.map(([n, o]) => { const a = races({ seconds: 6, ...o }), gap = Math.min(9, ...a.flatMap((r) => r.given.map((g, i) => g.t - (r.given.slice(0, i).findLast((x) => x.who === g.who)?.t ?? -9)))), most = Math.max(...a.map((r) => r.given.length)), feet = Math.max(...a.map((r) => r.given.filter((g) => g.end !== 'step').length)), stuck = mean(a.map((r) => r.stuck)); console.log(`       ${n.padEnd(20)} denge kaybı ${mean(a.map((r) => r.given.length)).toFixed(2)}, en çok ${most}, aynı adamda en az ${sec(gap)} arayla; ayağını yitirme en çok ${feet}; öndekinin arkasında dengesiz ${sec(stuck)}`); return { gap, most, feet, stuck }; });
  check('aynı adam art arda cezalandırılmaz', seen.every((x) => x.gap >= 1.5 && x.most <= 4 && x.feet <= 2), `en kısa ara ${sec(Math.min(...seen.map((x) => x.gap)))}, en çok ${Math.max(...seen.map((x) => x.most))} kez`); check('önünde koşan kimsenin dengesini tüketmez', seen.every((x) => x.stuck < 0.15), sec(Math.max(...seen.map((x) => x.stuck))));
}

console.log('\n4. Koşmayan');
{ const a = [0.5, 2.5, 4].flatMap((v) => [races({ v, power: [0.9, 1.15], owned: true, leans: [false, true] }), races({ v, power: [0.9, 1.15] })].flat()); check('duran, yürüyen, hafif koşan sendelemez, düşmez', settled(a).length > 100 && a.every((r) => r.given.every((g) => g.end === 'step')), text(a)); }

console.log('\n5. İnsan ve bilgisayar (ORTA)');
{
  const even = races({ computer: true }), man = races({ computer: true, power: [0.95, 1.1] }), cpu = races({ computer: true, power: [1.1, 0.95] }), feet = (a: Result[]) => 1 - ends(a, 'step'); console.log(`       zayıf olan insan: ${text(man)}\n       zayıf olan bilgisayar: ${text(cpu)}`);
  check('eşit iki adam aynı fizikle bölüşür', Math.abs(loses(even) - 0.5) < 0.2, `insan ${pc(loses(even))}`); check('zayıf olan kim olursa olsun aynı biter', loses(man) > 0.9 && loses(cpu) < 0.1 && Math.abs(feet(man) - feet(cpu)) < 0.15, `ayağını yitirir ${pc(feet(man))} / ${pc(feet(cpu))}`);
}

console.log('\n6. Kısa maçlar (bilgisayar bilgisayara)');
{
  const N = 10, n = { step: 0, stagger: 0, fall: 0, foul: 0, again: 0 };
  for (let i = 0; i < N; i++) {
    const s = new Sim({ half: 60, difficulty: 0.76, seed: 9100 + i, human: false, style: STYLES[1 + (i % 4)] }, [0.8, 0.8]), K = s.clinch as any, give = K.give.bind(K), I = newInput(), last = new Map<Pl, number>();
    K.give = (w: Pl, y: Pl, ...r: number[]) => { const k = s.events.length; give(w, y, ...r); n[endOf(y)]++; if (s.now - (last.get(y) ?? -9) < 1.2) n.again++; last.set(y, s.now); if (s.events.slice(k).some((e) => e.e === 'foul')) n.foul++; };
    s.setPhase('kickoff'); for (let t = 0; t < 14000 && s.phase !== 'full' && !s.so; t++) { s.step(DT, I); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); }
  }
  const all = n.step + n.stagger + n.fall; check('olur ama seyrektir, düşen ve faul daha da seyrek', all > 0 && all < 5 * N && n.fall <= 0.5 * N && n.foul <= 0.2 * N && !n.again, `${N} maçta ${all}: adım ${n.step}, sendeler ${n.stagger}, düşer ${n.fall}, faul ${n.foul}, art arda ${n.again}`);
}
console.log('\n7. Omuz havadayken dengesini veren');
{
  // y has thrown his shoulder at w and gives way under his weight in the same moment. Either the shoulder still lands and that is the one contact, or the two part: then it is told while they are beside each other, not when y is through with it
  const part = (side: 1 | -1, turn: 1 | -1, away: boolean) => {
    const s = new Sim({ half: 600, difficulty: 0.76, seed: 77, human: false }, [0.8, 0.8]), w = s.ps[7], y = s.ps[18], K = s.clinch as any, told: { t: number; d: number }[] = []; s.phase = 'play'; s.set = null; s.now = 20; s.dir = [turn, -turn]; for (const p of s.ps) { s.resetPl(p); p.off = p !== w && p !== y; }
    Object.assign(w, { x: 0, z: 0, vx: 3.2 * turn, face: (Math.PI / 2) * turn, think: 9 }); Object.assign(y, { x: 0, z: 0.92 * side, vx: 3.2 * turn, face: (Math.PI / 2) * turn, think: 9 }); s.putBall(2 * turn, 3 * side); read(s); K.charge(y, w); const thrown = y.state === 'charge'; if (away) Object.assign(y, { vx: 3.1 * turn, vz: 3.4 * side }); s.events.length = 0; K.give(w, y, 0, side, 0.5); if (!away) { y.vx = w.vx; y.vz = -2 * side; }
    for (let t = 1; y.state === 'charge' && t <= 40; t++) { s.step(DT, newInput()); for (const e of s.events) if (e.e === 'tackle') told.push({ t: t * DT, d: hyp(e.p.x - e.on.x, e.p.z - e.on.z) }); s.events.length = 0; } return { thrown, told };
  }, all = (away: boolean) => SIDES.flatMap((side) => SIDES.map((turn) => part(side, turn, away))), gone = all(true), hit = all(false), far = Math.max(...gone.flatMap((r) => r.told.map((e) => e.d))), late = Math.max(...gone.flatMap((r) => r.told.map((e) => e.t)));
  check('ayrılırlarsa temas yan yanayken duyulur, bir kez', gone.every((r) => r.thrown && r.told.length === 1) && far < 1.3 && late < 0.15, `${sec(late)} sonra, ${far.toFixed(2)} m`); check('omuz yine de değerse tek temastır', hit.every((r) => r.thrown && r.told.length === 1), hit.map((r) => r.told.length).join(' / '));
}
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken) process.exit(1);
