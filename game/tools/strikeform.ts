// node tools/strikeform.ts [CPU matches] - does a shot struck as the ball arrives show how the ball arrived?
// 1. one press, first time: a ball that comes at him, one that crosses him, one that rolls away in front of his run; pace, height, error and part of the boot
// 2. the same rule for everybody: both goals, both sides, a person and the computer  3. the ball at his feet: the same press knows nothing of all that
// 4. with a keeper: in front of the goal and from out on the wing  5. the computer's matches, at both goals
// Everything goes through the buttons and is measured from outside. Every limit is checked; the exit code is 1 when one of them is broken.
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type Part } from '../src/game/types.ts';

const MATCHES = +(process.argv[2] ?? 48), DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, T0 = Date.now();
/** measured here on purpose, not imported from the game */
const LIMIT = {
  /** m/s, with the same part of the boot: a ball that comes at him leaves so much faster than one that crosses him, and than one that runs away from him, though he runs too. And so much higher than that one, m */ meets: 1, chases: 1, lift: 0.15,
  /** m/s: first time never gives more than that on top of the same press with the ball at his feet, and nothing is faster than that */ gain: 5, top: 48,
  /** two goals, two sides, m/s; a person and the computer, m/s */ same: 0.5, rule: 0.8,
  /** m/s: a ball at his feet, with the same press, wherever he attacks */ held: 0.4,
  /** share of goals: from the wing at most, in front of the goal at least and at most */ wing: 0.2, front: [0.25, 0.9], /** m/s across the shot, 19 out of 20, as in tools/finishing.ts */ slip: 5,
};
let bad = 0;
const check = (name: string, ok: boolean, note = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name.padEnd(66)} ${note}`); };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), dev = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); }, f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2), pc = (x: number) => `%${Math.round(100 * x)}`;
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? q.t + DT : 0; q.down = on; };

/** Degrees count from the way to the goal line, + = to the side `mirror` points. Metres and m/s */
interface Case {
  human?: boolean; end?: 1 | -1; mirror?: 1 | -1; seed?: number; /** to the goal line, off the middle */ D?: number; L?: number; /** steps the button is down: 43 = a full bar */ ticks?: number; /** the arrow */ az?: number;
  /** the pass comes from there, as fast as that when it arrives, and from that far: a long press needs a long pass. Without it he has the ball at his feet */ from?: number; v?: number; far?: number; /** the ball rolls towards the goal in front of him and he runs after it */ chase?: boolean;
}
interface Shot { first: boolean; part?: Part; fine: number; power: number; v: number; /** pace of the ball against the way it leaves, + = it came at him */ coming: number; z: number; y: number; on: boolean; goal: boolean }

function shoot(c: Case): Shot | null {
  const { human = true, end = 1, mirror = 1, seed = 1, D = 16, L = 0, ticks = 22, az = 0, from, v = 13, chase } = c, s = new Sim({ half: 6000, difficulty: 0.76, seed, human, seats: human ? [0] : undefined }, [0.8, 0.8]), b = s.ball, I = newInput(), p = s.ps[9];
  const way = (deg: number) => [Math.cos(deg / DEG) * end, Math.sin(deg / DEG) * mirror] as const, [lx, lz] = way(chase ? 0 : from ?? 0), run = chase ? 7 : 0; s.dir = [end, -end] as [1, -1]; s.set = null; s.setPhase('play');
  for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx && q !== p; q.x = s.dir[q.team] * -49; q.z = 0; if (q !== p && q.idx) q.think = 1e9; }
  Object.assign(p, { x: end * (F.HX - D - (chase ? 7 : 0)), z: mirror * L, face: Math.atan2(lx, lz), vx: lx * run, vz: lz * run }); if (human) s.ctrl = p; s.now = 1 + (seed % 10) / 10 /* the computer does not take every ball first time, that hangs on when it was sent */; s.sinceKick = 0;
  if (from === undefined && !chase) { s.putBall(p.x + lx * 0.5, p.z + lz * 0.5); b.lastTeam = 0; s.gain(p); }
  else { const far = chase ? 3 : c.far ?? 12, u = chase ? v : -Math.sqrt(v * v + 2 * s.fric() * far); s.putBall(p.x + lx * far, p.z + lz * far); Object.assign(b, { vx: lx * u, vz: lz * u, lastTeam: 0, target: p }); }
  let out: Shot | null = null, other = false, was = [0, 0], on = 0; const got = () => out as Shot | null, emit = s.emit.bind(s); s.emit = (e) => {
    emit(e); if (e.e === 'goal' && got()) got()!.goal = true; if (e.e !== 'kick' || e.p !== p || out) return; if (e.kind !== 'shot') { other = true; return; }
    const k = p.kick!, pace = hyp(b.vx, b.vz), G = s.reach(s.goalX(0)); out = { first: !!k.first, part: k.part, fine: k.fine, power: e.power, v: pace, coming: -(was[0] * b.vx + was[1] * b.vz) / pace, z: G ? G.z * mirror : 99, y: G ? G.y : 9, on: !!G && Math.abs(G.z) < F.GW && G.y < F.GH, goal: false };
  };
  for (let i = 0, after = 0; i < 300 && after < 100 && !other && s.phase === 'play'; i++) {
    const near = (hyp(b.x - p.x, b.z - p.z) / Math.max(4, hyp(b.vx, b.vz))) * 60; if (on || b.owner === p || chase || near <= ticks + 23 /* let go before his leg has to swing */) on++;
    I.mx = chase && !out ? end : 0; I.mz = az * mirror; I.sprint = !!chase; if (human) hold(I, 'shoot', on > 0 && on <= ticks); was = [b.vx, b.vz]; s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; s.events.length = 0; if (out) after++;
  }
  return got();
}
/** the same with other luck, to both sides and at both goals */
const often = (c: Case, n = 80) => { const a: Shot[] = []; for (let i = 0; i < n; i++) { const r = shoot({ end: i & 1 ? 1 : -1, mirror: i & 2 ? 1 : -1, seed: 60 + i * 7, ...c }); if (r) a.push(r); } return a; };
const pace = (a: Shot[]) => mean(a.map((q) => q.v)), high = (a: Shot[]) => mean(a.map((q) => q.y)), wide = (a: Shot[]) => { const z = a.map((q) => q.z).filter((x) => Math.abs(x) < 20), side = (k: number) => z.filter((x) => Math.sign(x) === k); return Math.sqrt(mean([...side(1).map((x) => (x - mean(side(1))) ** 2), ...side(-1).map((x) => (x - mean(side(-1))) ** 2)])); };
const mix = (a: Shot[]) => (['inside', 'laces', 'outside'] as Part[]).map((w) => `${{ inside: 'iç', laces: 'üst', outside: 'dış' }[w]} ${Math.round((100 * a.filter((q) => q.part === w).length) / (a.length || 1))}`).join(' ');
const row = (name: string, a: Shot[]) => console.log(`  ${name.padEnd(34)} ${String(a.length).padStart(4)} ${pc(a.filter((q) => q.first).length / (a.length || 1)).padStart(8)} ${f1(mean(a.map((q) => q.coming))).padStart(9)} ${f2(mean(a.map((q) => q.power))).padStart(6)} ${f1(pace(a)).padStart(7)} ±${f1(dev(a.map((q) => q.v)))} ${f2(high(a)).padStart(8)} ${f2(wide(a)).padStart(8)} ${pc(a.filter((q) => q.on).length / (a.length || 1)).padStart(8)} ${pc(a.filter((q) => q.goal).length / (a.length || 1)).padStart(6)}   ${mix(a)}`);
const TITLE = `  ${''.padEnd(34)}  şut gelişine  karşı m/s   güç     m/s     yüksek  yan hata  kaleye    gol   ayak %`, first = (a: Shot[]) => a.filter((q) => q.first), share = (a: Shot[]) => a.filter((q) => q.goal).length / (a.length || 1);

console.log(`1. GELİŞİNE, AYNI BASIŞ  (0 = kaleden üstüne, 75 = yandan; 16 m, ok yok)\n${TITLE}`);
const held = often({}), lots: Shot[] = []; row('ayağında', held); const front: Shot[] = [], half: Shot[] = [], square: Shot[] = [], away: Shot[] = []; {
  for (const from of [0, 40, 75]) for (const v of [8, 13, 19]) { const a = often({ from, v }); row(`${from}°, ${v} m/s`, a); lots.push(...first(a)); if (v === 19) (from ? (from < 75 ? half : square) : front).push(...first(a)); }
  for (const v of [3, 5]) { const a = often({ chase: true, v }); row(`önünde kaçan, ${v} m/s`, a); away.push(...first(a)); } lots.push(...away);
  const same = (a: Shot[], b: Shot[]) => new Set([...a, ...b].map((q) => q.part)).size === 1 && Math.min(a.length, b.length) > 40;
  check('çaprazdan üstüne gelen top yandan gelenden hızlı çıkar', same(half, square) && pace(half) > pace(square) + LIMIT.meets, `${f1(pace(half))} > ${f1(pace(square))} m/s, ${half.length} ve ${square.length} şut`);
  check('üstüne gelen top önünde kaçandan hızlı çıkar', same(front, away) && pace(front) > pace(away) + LIMIT.chases, `${f1(pace(front))} > ${f1(pace(away))} m/s, ${front.length} ve ${away.length} şut`);
  check('ve daha yüksek gider, kaçan top alçak kalır', high(front) > high(away) + LIMIT.lift, `${f2(high(front))} > ${f2(high(away))} m`);
  check('yandan gelen top daha dağınık vurulur', wide(square) > wide(front), `${f2(wide(square))} > ${f2(wide(front))} m`);
  const top = Math.max(...lots.map((q) => q.v)); check('gelen top şutu füzeye çevirmez', top < pace(held) + LIMIT.gain && top < LIMIT.top, `en hızlı ${f1(top)}, ayağındakinden ${f1(pace(held))} m/s`);
}

console.log(`\n2. HERKESE AYNI KURAL  (19 m/s)\n${TITLE}`); {
  for (const from of [0, 75]) { const a = ([1, -1] as const).flatMap((end) => ([1, -1] as const).map((mirror) => { const r = first(often({ from, v: 19, end, mirror }, 40)); row(`${from}°, ${end > 0 ? 'sağ' : 'sol'} kale, ${mirror > 0 ? '+' : '-'} yan`, r); return pace(r); })); check(`${from}°: iki kale, iki yan aynı`, Math.max(...a) - Math.min(...a) < LIMIT.same, `fark ${f2(Math.max(...a) - Math.min(...a))} m/s`); }
  // what the press alone is worth, m/s for a whole bar, taken from balls at his feet: the computer presses as it likes, that has to come off first
  const soft = often({ ticks: 20 }), hard = often({ ticks: 24 }), worth = (pace(hard) - pace(soft)) / (mean(hard.map((q) => q.power)) - mean(soft.map((q) => q.power))), rest = (a: Shot[]) => mean(a.map((q) => q.v - worth * q.power));
  const instep = (who: string, c: Case, n: number) => [40, 75].map((from) => { const a = first(often({ from, v: 19, far: 19, ...c }, n)).filter((q) => q.part === 'laces' && !!q.fine === !!c.ticks /* a person's press is green every time, the computer's now and then */); row(`${who}, ayak üstü ${from}°`, a); return a; }) /* one part of the boot, so that only the ball makes the difference */, mine = instep('kişi', { ticks: 28 }, 80), his = instep('bilgisayar', { human: false }, 400), gain = ([a, b]: Shot[][]) => rest(a) - rest(b);
  check('kişi ve bilgisayar: gelen topun payı aynı ve var', [...mine, ...his].every((a) => a.length > 30) && gain(mine) > LIMIT.meets && Math.abs(gain(his) - gain(mine)) < LIMIT.rule, `kişi ${f2(gain(mine))}, bilgisayar ${f2(gain(his))} m/s`);
}

console.log(`\n3. AYAĞINDAKİ TOP\n${TITLE}`); {
  const a = ([1, -1] as const).flatMap((end) => ([1, -1] as const).map((mirror) => { const r = often({ end, mirror }, 40); row(`${end > 0 ? 'sağ' : 'sol'} kale, ${mirror > 0 ? '+' : '-'} yan`, r); return r; }));
  check('gelen toptan pay almaz: her yerde aynı hız', a.flat().every((q) => !q.first) && Math.max(...a.map(pace)) - Math.min(...a.map(pace)) < LIMIT.held, `${a.map((r) => f1(pace(r))).join(', ')} m/s`);
}

console.log(`\n4. KALECİYE KARŞI, GELİŞİNE  (yeşil bar)\n${TITLE}`); {
  const mid: Shot[] = [], wing: Shot[] = []; for (const from of [50, 75]) for (const D of [12, 18]) { const a = first(often({ from, v: 17, far: 16, D, ticks: 31 })); mid.push(...a); row(`orta ${D} m, ${from}°`, a); }
  for (const L of [20, 26]) for (const D of [8, 14]) for (const from of [-75, -100]) { const a = first(often({ from, v: 17, far: 16, D, L, ticks: 31 })); wing.push(...a); row(`kanat ${D} m, ortadan ${L} m, ${from}°`, a); }
  check('ortadan değer, ama kesin gol değil', mid.length > 100 && share(mid) > LIMIT.front[0] && share(mid) < LIMIT.front[1], `${pc(share(mid))}, ${mid.length} şut`); check('kanattan gelişine şut gol anahtarı değil', wing.length > 100 && share(wing) < LIMIT.wing, `${pc(share(wing))}, ${wing.length} şut`);
}

console.log(`\n5. BİLGİSAYAR MAÇLARI  (${MATCHES} maç)`); {
  interface Seen { first: boolean; right: boolean; on: boolean; v: number; /** m/s his body slides across the way of the ball */ slip: number; goal: boolean } const all: Seen[] = []; let goals = 0; for (let g = 0; g < MATCHES; g++) {
    const s = new Sim({ half: 110, difficulty: 0.76, seed: 700 + g, human: false }, [0.8, 0.8]), I = newInput(), b = s.ball, emit = s.emit.bind(s); let last: Seen | null = null; s.setPhase('kickoff');
    s.emit = (e) => { emit(e); if (e.e === 'goal') { if (last) last.goal = true; last = null; } if (e.e !== 'kick') return; last = null; if (e.kind !== 'shot' || s.rules.direct) return; const G = s.reach(s.goalX(e.p.team)), v = hyp(b.vx, b.vz); all.push((last = { first: !!e.p.kick!.first, right: s.goalX(e.p.team) > 0, on: !!G && Math.abs(G.z) < F.GW && G.y < F.GH, v, slip: Math.abs(e.p.vx * b.vz - e.p.vz * b.vx) / v, goal: false })); };
    for (let i = 0; i < 40000 && s.phase !== 'full' && !s.so; i++) { s.step(DT, I); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.5) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); } goals += s.score[0] + s.score[1];
  }
  const line = (name: string, a: Seen[]) => console.log(`  ${name.padEnd(12)} ${String(a.length).padStart(4)} şut  ${pc(a.filter((q) => q.on).length / (a.length || 1)).padStart(5)} kaleye  ${pc(a.filter((q) => q.goal).length / (a.length || 1)).padStart(5)} gol  ${f1(mean(a.map((q) => q.v)))} m/s  yana kayma %95 ${f1(late(a))}, en çok ${f1(Math.max(0, ...a.map((q) => q.slip)))} m/s, 5 üstü ${a.filter((q) => q.slip > LIMIT.slip).length}`), late = (a: Seen[]) => a.map((q) => q.slip).sort((x, y) => x - y)[Math.floor(a.length * 0.95)] ?? 0; line('gelişine', all.filter((q) => q.first)); line('ayağından', all.filter((q) => !q.first)); line('sağ kale', all.filter((q) => q.right)); line('sol kale', all.filter((q) => !q.right));
  check('hücumlar ne ölür ne taşar', goals / MATCHES > 1.5 && goals / MATCHES < 4.5, `maç başına ${f2(all.length / MATCHES)} şut, ${f2(goals / MATCHES)} gol`); check('kayarak tam güç vuran yok', late(all) < LIMIT.slip, `${f1(late(all))} m/s`);
}
console.log(`\n${bad ? `${bad} HATA` : 'hepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
