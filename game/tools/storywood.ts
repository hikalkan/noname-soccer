// node --experimental-transform-types tools/storywood.ts [şut] - gol tekrarının hikayesi (read, src/game/story.ts) direği ağdan ayırıyor mu. Birkaç saniye sürer, maç oynatmaz: take.ts ile storytouch.ts'nin yanında durur, onların yerine geçmez
// Topu maçın kendisi uçurur (Sim.moveBall): direk, üst direk, ağ, çim, falso ve gol anında yarım kalan adım gerçektir. Hepsi direğin bir karış yakınına vurulur, çünkü yanılmak orada kolaydır. Doğruyu maç söyler: 'post' olayı ve o adımda hızın ne kadar değiştiği
// 1. bant adım adım: take.ts'de ve kareler adımlarla birlikte aktığında böyledir   2. bant iki adımın arasında: ekranın karesi adıma denk gelmeyince oyunda böyledir, orada çarpma anı iki kareye bölünür
import { hypot, lerp, Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Take, Tape, type P3 } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { read, type Story } from '../src/game/story.ts';
import { STYLES } from '../src/game/styles.ts';

const T0 = Date.now(), DT = 1 / 60, SHOTS = +(process.argv[2] ?? 900), R = new Rng(4100), /** the frame of the strike, and the first frame of the replay */ HIT = 24, FROM = 4; let bad = 0;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); }, pc = (n: number, of: number) => `${n} / ${of}`;

/** one shot that went in: the ball frame by frame, the frame of the goal, and what the match said about the wood: in which frame, and which part of its pace that step has changed */
interface Shot { name: string; end: 1 | -1; to: number; way: P3[]; goal: number; rings: { f: number; part: number }[] }
function shoot(): Shot | null {
  const end = R.chance(0.5) ? 1 : -1, bar = R.chance(0.25), side = R.chance(0.5) ? 1 : -1, dist = R.range(8, 30), z = R.range(-13, 13), v = R.range(18, 34), curl = R.chance(0.5) ? R.range(-6, 6) : 0;
  /** metres it flies into the wood, below 0 = past it, inside */
  const into = R.range(-0.3, 0.14), edge = into - F.BALL - F.POST, y = bar ? F.GH + edge : R.range(0.15, 2.2), to = bar ? R.range(-3.3, 3.3) : side * (F.GW + edge);
  // nobody on the pitch, and a ball that goes out is no business of the referee
  const S = new Sim({ half: 600, difficulty: 0.76, seed: 1, human: false, style: STYLES[1] }, [0.8, 0.8]) as any, b = S.ball; S.phase = 'play'; S.set = null; S.now = 20; S.sinceKick = 9; S.bounds = () => {}; for (const p of S.ps) p.off = true;
  const by = S.ps[end === S.dir[0] ? 9 : 20]; S.putBall(end * (F.HX - dist), z); Object.assign(b, { curl, last: by, lastTeam: by.team }); const way: P3[] = Array.from({ length: HIT + 1 }, (_, f) => ({ x: b.x - end * 0.1 * (HIT - f), y: F.BALL, z })), rings: Shot['rings'] = []; let goal = -1;
  S.launch(end * F.HX, y, to, hypot(dist, to - z) / v); for (let f = HIT + 1; f < HIT + 130 && (goal < 0 || f <= goal + 16); f++) {
    const { vx, vz } = b; S.events.length = 0; S.now += DT; S.moveBall(DT); way.push({ x: b.x, y: b.y, z: b.z });
    for (const e of S.events) { if (e.e === 'post') rings.push({ f, part: hypot(b.vx - vx, b.vz - vz) / hypot(vx, vz) }); if (e.e === 'goal') goal = f; }
  }
  return goal < 0 ? null : { name: `${dist.toFixed(1)} m, ${v.toFixed(0)} m/sn, ${z.toFixed(1)} > ${to.toFixed(2)}, ${y.toFixed(2)} m yüksek${curl ? `, falso ${curl.toFixed(1)}` : ''}`, end, to, way, goal, rings };
}
/** What the replay makes of it. phase = how far the picture is from one step to the next, 1 = right on it; near = the keeper is 1.2 metres beside the ball when it goes past him, otherwise he is nowhere near */
function told(q: Shot, phase: number, near: boolean): Story {
  const { end, way, to, goal } = q, T = new Tape(), at = way.find((p, f) => f > HIT && end * p.x > 48.6) ?? way[goal], rest = (i: number) => ({ x: end * ((i < 11 ? -12 : 34) - (i % 11) * 2), z: i < 11 ? 26 : -26 });
  const men = Array.from({ length: 22 }, (_, i) => (i === 0 ? { x: -48 * end, z: 0 } : i === 9 ? { x: way[HIT].x - end * 0.5, z: way[HIT].z } : i === 11 ? (near ? { x: 48.6 * end, z: at.z - Math.sign(to || 1) * 1.2 } : { x: 40 * end, z: 25 }) : rest(i)));
  way.forEach((p, f) => { const a = way[Math.max(0, f - 1)]; T.push({ x: lerp(a.x, p.x, phase), y: lerp(a.y, p.y, phase), z: lerp(a.z, p.z, phase) }, men); });
  // only what read() asks of a replay: its frames, the slow ones around the strike and the one with the ball in
  const k = new Take('side', FROM, T.total - FROM, { x: 0, y: 2, z: 0 }, { x: 0, y: 2, z: 0 }); for (let i = 1; i < k.n; i++) k.clock[i] = k.clock[i - 1] + (i > HIT - 5 - FROM && i <= HIT + 4 - FROM ? 3 : 1) / 60; k.over = T.over({ who: 9, hit: HIT, line: goal, s: end, gk: 11 }) - FROM; return read(T, k);
}

const all: Shot[] = []; for (let i = 0; i < SHOTS; i++) { const q = shoot(); if (q) all.push(q); } if (!all.length) throw Error('hiç gol olmadı');
/** strong = off the wood for everybody to see, clean = the match has heard none. Between the two both answers are right: 0.35 is where a touch begins to count */
const strong = all.filter((q) => q.rings.some((r) => r.part > 0.4)), clean = all.filter((q) => !q.rings.length), same = strong.filter((q) => q.rings.some((r) => r.f === q.goal && r.part > 0.4));
const say = (q: Shot, t: Story) => `       ${q.name}   ${t.plot}, adam ${t.by}, kare ${t.at}; maç: ${q.rings.map((r) => `${r.f} (${r.part.toFixed(2)})`).join(', ') || 'temas yok'}, gol ${q.goal}`;
function ask(phase: number, slack: number) {
  const lost: string[] = [], made: string[] = []; for (const q of strong) { const t = told(q, phase, false); if (t.plot !== 'turned' || t.by !== -1 || !q.rings.some((r) => Math.abs(r.f - t.at) <= slack)) lost.push(say(q, t)); }
  for (const q of clean) for (const near of [false, true]) { const t = told(q, phase, near); if (t.plot !== 'shot') made.push(say(q, t) + (near ? ', kaleci dibinde' : '')); } return { lost, made };
}
console.log(`\n${SHOTS} şut, ${all.length} gol: direkten ${strong.length} (${same.length} tanesi çizgiyi geçtiği adımda), temassız ${clean.length}, arada ${all.length - strong.length - clean.length}`); ok('örnek yeter', strong.length >= 20 && same.length >= 5 && clean.length >= 100);
console.log('\n1. ADIM ADIM'); { const { lost, made } = ask(1, 1); ok('direkten giren top tanınır, adımıyla', lost.length <= strong.length * 0.03, `${pc(strong.length - lost.length, strong.length)}`); lost.slice(0, 6).forEach((s) => console.log(s)); ok('ağa giren top direk sayılmaz, dibindeki kaleciye de yazılmaz', !made.length, `uydurulan ${pc(made.length, clean.length * 2)}`); made.slice(0, 6).forEach((s) => console.log(s)); }
console.log('\n2. İKİ ADIMIN ARASINDA'); for (const phase of [0.25, 0.5, 0.75]) { const { lost, made } = ask(phase, 2); ok(`${phase}: çoğu tanınır, uydurulan yok denecek kadar az`, lost.length <= strong.length * 0.3 && made.length <= clean.length * 2 * 0.02, `${pc(strong.length - lost.length, strong.length)}, uydurulan ${pc(made.length, clean.length * 2)}`); [...lost.slice(0, 2), ...made.slice(0, 4)].forEach((s) => console.log(s)); }
console.log(`\n${bad ? `${bad} HATA` : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(1)} sn`); process.exitCode = bad ? 1 : 0;
