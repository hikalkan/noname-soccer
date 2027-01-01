// node tools/hardhit.ts - when does a shoulder cost a man his feet, and when must it not? Short scenes for two, no matches: how often it happens in a match is counted by pressduel.ts and clash.ts
// 1. two people, a run-up and good timing: the wrong foot, more muscle and lost balance have to decide it, and most of the time he keeps his feet
// 2. what must not cost anybody his feet: a shoulder he has turned into in time, one thrown glued to him, a slow man; from half behind it is no better than from beside him
// 3. the computer's man with the ball: he is not ready for a run-up by himself, but whoever hangs on to him finds his weight there; the man at the keyboard on KOLAY keeps his feet
// 4. both teams and both sides alike
// BEFORE is what this very file measured on the code in which the computer's man had turned into every shoulder in the step he felt it. Every limit is checked; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { read } from '../src/game/ai.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, started = Date.now(), PH = [0.02, 0.14, 0.27, 0.39, 0.52, 0.64, 0.77, 0.89], SIDES = [1, -1] as const;
let broken = 0; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(66)} ${value}`); };
const share = <T>(a: T[], f: (x: T) => boolean) => a.filter(f).length / (a.length || 1), pc = (x: number) => `%${(100 * x).toFixed(x && x < 0.1 ? 1 : 0)}`;

/** one shoulder that has landed */
interface Hit { by: Pl; /** pace of the man it hit, m/s with which the other one came, 0..1 he stands on the wrong foot */ v: number; come: number; foot: number; /** the weight he had on the other one */ lean: number; clean: boolean; trips: boolean; lies: boolean; foul: boolean; /** m he is off his line half a second later */ off: number }
const feet = (h: Hit) => h.trips || h.lies;
/** cost him his feet: two equal men, on the wrong foot, a heavy one on a light one, all of those thrown at the computer's man. Clean against that one: with a run-up, and hanging on to him */
const BEFORE = { level: 0.086, wrong: 0.23, heavy: 0.29, all: 0.005, swing: 0.39, hung: 0.12 };
/** notes every shoulder that lands in this match */
function watch(s: Sim): Hit[] {
  const hits: Hit[] = [], K = s.clinch as any, barge = K.barge.bind(K);
  K.barge = (p: Pl, o: Pl) => {
    const dx = o.x - p.x, dz = o.z - p.z, d = hyp(dx, dz) || 1, nx = dx / d, nz = dz / d, n = s.events.length, h: Hit = { by: p, v: hyp(o.vx, o.vz), come: (p.vx - o.vx) * nx + (p.vz - o.vz) * nz, foot: K.stands(o, nx, nz), lean: o.rub.lean, clean: false, trips: false, lies: false, foul: false, off: 0 };
    barge(p, o); const E = s.events.slice(n); h.clean = E.some((e) => e.e === 'tackle' && e.s > 0.3); h.foul = E.some((e) => e.e === 'foul'); if (o.state === 'down') { if (/^(stumble|trip)/.test(o.clip)) h.trips = true; else h.lies = true; } hits.push(h);
  }; return hits;
}
/** a pitch with nobody on it but these two */
function empty(s: Sim, a: Pl, b: Pl) { s.phase = 'play'; s.set = null; s.now = 20; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } }
const button = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };

// ------------------------------------------------------------------ a run-up on purpose
interface Plot { v?: number; /** m between them, and m the one who throws is in front */ gap?: number; lead?: number; side?: 1 | -1; ph?: number; seed?: number; /** muscle of the runner and of the other one */ power?: [number, number]; poise?: number; level?: number; seats?: Side[]; /** the runner plays for the second team */ swap?: boolean; /** he turns into him */ meets?: boolean; /** nobody at the keyboard */ cpu?: boolean }
/** `a` runs with the ball, `b` beside him throws his shoulder in after a tenth of a second: with D if a person plays him, unless he is half behind, where D does not go in at a sprint */
function blow(o: Plot): Hit[] {
  const s = new Sim({ half: 600, difficulty: o.level ?? 0.76, seed: o.seed ?? 7, human: !o.cpu, seats: o.cpu ? undefined : o.seats ?? [0, 1] }, [0.8, 0.8]), a = s.ps[o.swap ? 18 : 7], b = s.ps[o.swap ? 7 : 18], v = o.v ?? 8, side = o.side ?? 1, hits = watch(s), I = newInput(); empty(s, a, b); s.dir = a.team ? [-1, 1] : [1, -1];
  for (const p of [a, b]) Object.assign(p, { power: 1, speed: 1, skill: 0.8, vx: v, face: Math.PI / 2, think: 9, ph: ((o.ph ?? 0.3) + (side > 0 ? 0 : 0.5)) % 1 }); b.ph = (b.ph + 0.25) % 1; if (o.power) [a.power, b.power] = o.power;
  a.x = -20; a.z = 0; b.x = -20 + (o.lead ?? 0); b.z = -(o.gap ?? 1.35) * side; for (const c of s.people.all) c.man = c.team === a.team ? a : b; s.putBall(a.x + 0.6, 0); s.gain(a); a.ownT = 1; s.sinceKick = 2; read(s);
  const tackle = s.tackle.bind(s); s.tackle = (p, shoulder = true) => { if (p === b && shoulder) tackle(p); };      // shoulders only, and only his
  const way = (p: Pl): [number, number] => { const z = p === a && o.meets ? -side : 0, k = Math.min(1, v / 6) / hyp(1, z); return [k, k * z]; }, guide = s.clinch.guide.bind(s.clinch); if (o.cpu) s.clinch.guide = (dt) => { for (const p of [a, b]) { [p.wx, p.wz] = way(p); p.run = v > 6; p.shuffle = false; } guide(dt); };
  let z0 = 0, after = 0; for (let t = 0; t < 80 && after < 30; t++) {
    if (t < 6) a.rub.poise = o.poise ?? 1; if (t === 6 && (o.lead || !s.who(b))) s.clinch.charge(b, a); if (hits.length) after++; else if (t > 40) break; else z0 = a.z;
    s.step(DT, o.cpu ? I : s.people.all.map((c) => { const J = newInput(); [J.mx, J.mz] = way(c.man); J.sprint = v > 6; if (c.man === b && !o.lead && t >= 6 && t < 10) Object.assign(J.tackle, { down: true, pressed: t === 6, t: (t - 6) * DT }); return J; })); s.events.length = 0;
  } if (hits.length) hits[0].off = (a.z - z0) * side; return hits.slice(0, 1);
}
const many = (o: Plot, seeds = 24) => SIDES.flatMap((side) => PH.flatMap((ph, k) => Array.from({ length: seeds }, (_, i) => blow({ ...o, side, ph, seed: 1000 + i * 977 + k * 131 })))).flat();
const line = (name: string, a: Hit[]) => { console.log(`       ${name.padEnd(30)} ${String(a.length).padStart(4)} omuz  temiz ${pc(share(a, (h) => h.clean)).padEnd(5)} sendeler ${pc(share(a, (h) => h.trips)).padEnd(5)} düşer ${pc(share(a, (h) => h.lies)).padEnd(5)} faul ${pc(share(a, (h) => h.foul))}`); return a; };

console.log('1. İyi zamanlanmış (iki kişi, yarım adım koşup, 8 koşu evresi, iki yan)');
const level = line('eşit güç, 8 m/s', many({})), wrong = line('  ters ayağında', level.filter((h) => h.foot > 0.5)), right = line('  ayağı boşta', level.filter((h) => h.foot < 0.15)), heavy = line('ağır hafife', many({ power: [0.95, 1.1] })), light = line('hafif ağıra', many({ power: [1.1, 0.95] })), shaky = line('dengesi bozuk olana', many({ poise: 0.4 })), F = (a: Hit[]) => share(a, feet);
check('nadiren ama gerçekten ayağından eder', F(level) > 0.06 && F(level) < 0.2, `${pc(BEFORE.level)} → ${pc(F(level))}`); check('ters ayak belirler', F(wrong) > 0.25 && F(wrong) > 4 * F(right), `ters ${pc(BEFORE.wrong)} → ${pc(F(wrong))}, boşta ${pc(F(right))}`);
check('ağırlık ve denge sayılır', F(heavy) > F(level) + 0.1 && F(light) < 0.5 * F(level) && F(shaky) > F(level) + 0.05, `ağır ${pc(BEFORE.heavy)} → ${pc(F(heavy))}, eşit ${pc(F(level))}, hafif ${pc(F(light))}, dengesiz ${pc(F(shaky))}`);

console.log('\n2. Karşılanan, sırt, yapışık, yavaş');
const met = line('zamanında karşılanan', many({ meets: true })), glued = line('yapışıkken', many({ gap: 0.9 })), back = line('geriden', many({ gap: 1.15, lead: -0.75 })), slow = line('5 m/s', many({ v: 5 })), walk = line('3.5 m/s', many({ v: 3.5 }));
check('zamanında karşılayan ayakta kalır', met.length > 100 && F(met) === 0 && share(met, (h) => h.clean) < 0.5 * share(level, (h) => h.clean), `ayağını yitiren ${pc(F(met))}, temiz ${pc(share(met, (h) => h.clean))}`); check('yapışıkken itmek kimseyi düşürmez', glued.length > 100 && F(glued) < 0.01, pc(F(glued)));
check('geriden gelen yandan gelenden iyi değildir', back.length > 100 && F(back) <= F(level), `${pc(F(back))} / ${pc(F(level))}, faul ${pc(share(back, (h) => h.foul))}`); check('yavaş koşan çime düşmez', slow.length > 100 && walk.length > 100 && share(slow, (h) => h.lies) < 0.03 && F(walk) === 0, `5 m/s ${pc(share(slow, (h) => h.lies))}, 3.5 m/s ${pc(F(walk))}`);

// ------------------------------------------------------------------ the computer's man with the ball
/** the man at the keyboard runs along with him and taps D at random whenever he is near, for three seconds or until the ball is gone */
function chase(difficulty: number, seed: number): Hit[] {
  const s = new Sim({ half: 600, difficulty, seed, human: true }, [0.8, 0.82]), R = new Rng(seed * 31 + 5), a = s.ps[12 + R.int(3, 9)], b = s.ps[1 + R.int(0, 9)], I = newInput(), hits = watch(s); empty(s, a, b); s.dir = [1, -1];
  Object.assign(a, { x: 28, z: R.range(-15, 15), vx: -R.range(6, 8.4), face: -Math.PI / 2, ph: R.next(), think: 0.3 }); Object.assign(b, { x: a.x + R.range(-0.8, 0.8), z: a.z + R.range(1, 2.2) * (R.chance(0.5) ? 1 : -1), vx: -R.range(6, 8.6), face: -Math.PI / 2, ph: R.next() }); s.putBall(a.x - 0.6, a.z); s.gain(a); a.ownT = 1; s.ctrl = b; s.sinceKick = 2; read(s);
  let left = 0, wait = 0; for (let t = 0; t < 180 && s.phase === 'play' && s.ball.owner === a; t++) {
    const near = hyp(a.x - b.x, a.z - b.z); if (t % 12 === 0) { const x = near < 1.9 ? a.vx + (a.x - b.x) * 1.5 : a.x + a.vx * 0.3 - b.x, z = near < 1.9 ? a.vz + (a.z - b.z) * 1.5 : a.z + a.vz * 0.3 - b.z, g = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4); I.mx = Math.cos(g); I.mz = Math.sin(g); I.sprint = R.chance(0.85); }
    if (--wait < 0 && near < 1.55 && R.chance(0.16)) { left = R.chance(0.75) ? 5 : 40; wait = left + 14; } left--; for (const k of BTNS) button(I, k, k === 'tackle' && left >= 0); s.step(DT, I); s.events.length = 0;
  } return hits.filter((h) => !h.by.team);
}
console.log('\n3. Bilgisayarın adamı topla koşar (ORTA, D rastgele; önce → sonra)');
{
  const all = line('bütün omuzlar', Array.from({ length: 5000 }, (_, i) => chase(0.76, 900 + i)).flat()), swing = line('  hızla gelen, henüz yaslanmamış', all.filter((h) => h.come > 3 && h.lean < 0.3)), hung = line('  ona asılıyken', all.filter((h) => h.come < 2 && h.lean > 0.3)), C = (a: Hit[]) => share(a, (h) => h.clean), down = all.filter((h) => h.lies);
  check('hızla gelen omuz onu hazırlıksız yakalar', C(swing) > 0.7, `temiz ${pc(BEFORE.swing)} → ${pc(C(swing))}`); check('asılana karşı ağırlığını koyar', C(hung) < 0.25 && F(hung) < 0.01, `temiz ${pc(BEFORE.hung)} → ${pc(C(hung))}`);
  check('ayağından eden omuz seyrektir ama olur', F(all) > BEFORE.all && F(all) < 0.08, `${pc(BEFORE.all)} → ${pc(F(all))}`); check('yavaş olan çime düşmez', down.every((h) => h.v > 4.6), `en yavaşı ${Math.min(...down.map((h) => h.v)).toFixed(1)} m/s`);
  const easy = line('KOLAY, bilgisayar insana', many({ level: 0.45, seats: [0] })), mid = line('ORTA, bilgisayar insana', many({ seats: [0] })); check('KOLAY oyuncunun ayağını yerden kesmez', easy.length > 100 && F(easy) === 0, pc(F(easy))); check('ORTA bilgisayarın omzu insanınkinden iyi değildir', F(mid) <= F(level) + 0.01, `${pc(F(mid))} / ${pc(F(level))}`);
  // nobody at the keyboard: whoever has his weight on the other one by the time it lands stays where he is, without any timing
  const open = line('iki bilgisayar, düz koşan', many({ cpu: true })), braced = line('iki bilgisayar, yaslanan', many({ cpu: true, gap: 1.12, meets: true })), off = (a: Hit[]) => a.reduce((x, h) => x + h.off, 0) / (a.length || 1);
  check('yaslanan bilgisayar yerinden oynamaz, düz koşan savrulur', open.length > 100 && braced.length > 100 && off(open) > 0.55 && off(braced) < 0.5 * off(open) && F(braced) === 0, `${off(braced).toFixed(2)} m / ${off(open).toFixed(2)} m, düşen ${pc(share(open, (h) => h.lies))}`);
}

console.log('\n4. İki takım, iki yan');
{
  const other = many({ swap: true }), text = (a: Hit[]) => `${a.filter((h) => h.trips).length} sendeler, ${a.filter((h) => h.lies).length} düşer`, half = level.length / 2, [l, r] = [level.slice(0, half), level.slice(half)];
  check('iki takımın omzu aynı değerde', other.length === level.length && Math.abs(F(other) - F(level)) < 0.02, `${text(level)} / ${text(other)}`); check('sağdan ve soldan aynı', Math.abs(F(l) - F(r)) < 0.03, `${pc(F(l))} / ${pc(F(r))}`);
}
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken) process.exit(1);
