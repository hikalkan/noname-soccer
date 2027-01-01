// node tools/clash.ts [matches per level] - what a shoulder does to a body: how far he is thrown, how many steps he needs to catch himself, when he goes down, and what it must never do
// 1. two men, every speed, run-up, side and step of the run: run-up, weight, balance and the foot he stands on have to decide it, not a die
// 2. what must not happen: a man thrown by nobody, the same man floored twice, bodies inside each other, a leap from one place to another; shoulders from behind and after the ball has gone stay fouls
// 3. eyes and arrows: before they touch nobody turns together with the arrow of the other one, and whoever holds the arrows gets out of a clinch at once
// 4. the body on the real joints: thrown away from the shoulder, caught by a wide step, upright again
// 5. whole matches, one person, two persons and none: how often it happens, who gets the ball, who falls, how many of them are fouls. A group without a single recovery to time plays on, see `recovery`
// BEFORE is what this very file measured on the code before there were any catching steps. Every limit is checked; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { read } from '../src/game/ai.ts';
import { duty } from '../src/game/gait.ts';
import type { Side } from '../src/game/people.ts';
import { RUB } from '../src/game/shoulder.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';
import { Body, newCue } from '../src/player/body.ts';
import { CLIPS } from '../src/player/clips.ts';
import { Rig } from '../src/player/pose.ts';

const MATCHES = +(process.argv[2] ?? 12), DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, started = Date.now();
let habit = 4711; Math.random = () => (habit = (habit * 16807) % 2147483647) / 2147483647;      // the bodies have personal habits: the same ones every time
let broken = 0; const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(66)} ${value}`); };
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / (a.length || 1), pick = (a: number[], u = 0.5) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? NaN, share = <T>(a: T[], f: (x: T) => boolean) => a.filter(f).length / (a.length || 1), top = (a: number[]) => Math.max(-9, ...a), pc = (x: number) => `%${Math.round(100 * x)}`, m = (x: number) => `${x.toFixed(2)} m`, sec = (x: number) => `${x.toFixed(2)} s`;
const lies = (p: Pl) => p.state === 'down' && !p.clip.startsWith('stumble') && !p.clip.startsWith('trip');

// ------------------------------------------------------------------ a stage for two
interface Plot { v?: number; gap?: number; lead?: number; ph?: number; side?: 1 | -1; seed?: number; poise?: number; /** the runner leans against him */ braced?: boolean; power?: [number, number]; human?: boolean; difficulty?: number; swap?: boolean; /** the ball has gone a moment before the shoulder lands */ gone?: boolean }
/** `a` runs up the pitch with the ball, `b` beside him throws his shoulder in after a tenth of a second */
function stage(o: Plot) {
  const s = new Sim({ half: 600, difficulty: o.difficulty ?? 0.76, seed: o.seed ?? 7, human: o.human ?? false }, [0.8, 0.8]), a = s.ps[o.swap ? 18 : 7], b = s.ps[o.swap ? 7 : 18], v = o.v ?? 8, side = o.side ?? 1, u = 1;
  s.phase = 'play'; s.set = null; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } s.dir = a.team ? [-1, 1] : [1, -1];
  for (const p of [a, b]) Object.assign(p, { power: 1, speed: 1, skill: 0.8, vx: v, vz: 0, face: Math.PI / 2, think: 9, ph: o.ph ?? 0.3 }); if (o.power) [a.power, b.power] = o.power;
  a.x = -20; a.z = 0; b.x = -20 + (o.lead ?? 0); b.z = -(o.gap ?? 1.3) * side; s.ctrl = a.team ? b : a; s.putBall(a.x + 0.6, a.z); s.gain(a); a.ownT = 1; s.sinceKick = 2; read(s);
  const K = s.clinch, charge = K.charge.bind(K), guide = K.guide.bind(K), barge = K.barge.bind(K); K.charge = () => false; s.tackle = s.slide = () => {}; s.skill = () => false; s.startKick = () => {}; let hit = -1, close = 0, t = 0;
  K.barge = (p, q) => { const d = hyp(q.x - p.x, q.z - p.z) || 1; close = ((p.vx - q.vx) * (q.x - p.x) + (p.vz - q.vz) * (q.z - p.z)) / d; barge(p, q); hit = t; };
  K.guide = (dt) => { const run = (p: Pl, x: number, z: number) => { const l = hyp(x, z); p.wx = x / l; p.wz = z / l; p.run = v > 4; p.shuffle = false; }; run(a, u, o.braced ? -side : 0); run(b, u, 0); if (t < 6) a.rub.poise = o.poise ?? 1; guide(dt); };
  return { s, a, b, side, throwIn: () => charge(b, a), step() { s.step(DT, newInput()); t++; }, get t() { return t; }, get hit() { return hit; }, get close() { return close; } };
}
interface Blow { o: Plot; landed: boolean; /** how hard, as the event says it */ s: number; close: number; /** share of a cycle until the foot on the side he is thrown to comes down again: 1 = it has just landed, he has to cross his legs */ late: number; /** metres he is off his line half a second later */ moved: number; /** seconds until his boots grip and his way is his own again, and the steps he has taken by then */ busy: number; steps: number; down: boolean; lies: boolean; lost: boolean; won: boolean; near: number; leap: number; foul: boolean }
function blow(o: Plot): Blow {
  const g = stage(o), { s, a, b } = g, r: Blow = { o, landed: false, s: 0, close: 0, late: 0, moved: 0, busy: 0, steps: 0, down: false, lies: false, lost: false, won: false, near: 9, leap: 0, foul: false }; for (let i = 0; i < 6; i++) g.step(); if (!g.throwIn()) return r;
  let z0 = a.z, foot = 0, free = 0; for (let i = 0; i < 90; i++) {
    const x = a.x, z = a.z, bx = b.x, bz = b.z, was = g.hit; if (o.gone && was < 0 && hyp(a.x - b.x, a.z - b.z) < 1.16 && s.ball.owner === a) { Object.assign(s.ball, { owner: null, last: a, lastTeam: a.team, x: a.x + 2.4, vx: 16, vz: 0, vy: 3 }); a.cool = 0.4; s.sinceKick = 0; }
    s.events.length = 0; g.step(); r.leap = Math.max(r.leap, hyp(a.x - x, a.z - z) / DT - hyp(a.vx, a.vz), hyp(b.x - bx, b.z - bz) / DT - hyp(b.vx, b.vz)); r.near = Math.min(r.near, hyp(a.x - b.x, a.z - b.z)); for (const e of s.events) { if (e.e === 'tackle' && e.p === b) r.s = Math.max(r.s, e.s); if (e.e === 'foul') r.foul = true; }
    if (g.hit < 0) { z0 = a.z; continue; } if (was < 0) { r.landed = true; r.close = g.close; foot = Math.floor(a.ph * 2); const l = g.side > 0 ? 0.5 : 0; r.late = 1 - ((a.ph - l + 1) % 1); }      // b is on his left when side = 1, he is thrown to his right
    const n = g.t - g.hit, f = Math.floor(a.ph * 2), own = a.rub.grip > 0.85 && Math.abs(a.vz) < 0.9 && a.state === 'move'; if (a.state === 'down') r.down = true; if (lies(a)) r.lies = true; if (f !== foot) { foot = f; if (!free) r.steps++; } if (own && !free) { free = n; r.busy = n * DT; }
    if (n === 30) r.moved = (a.z - z0) * g.side; if (n <= 45 && s.ball.owner !== a) { r.lost = true; if (s.ball.owner === b) r.won = true; }
  }
  if (!free) r.busy = 1.5; return r;
}
const PH = [0.02, 0.14, 0.27, 0.39, 0.52, 0.64, 0.77, 0.89], SIDES = [1, -1] as const;
const many = (o: Plot, seeds = 6) => PH.flatMap((ph) => SIDES.flatMap((side) => Array.from({ length: seeds }, (_, i) => blow({ ...o, ph, side, seed: 100 + i })))).filter((r) => r.landed);
const line = (name: string, a: Blow[]) => { const up = a.filter((r) => !r.lies); console.log(`  ${name.padEnd(34)} ${String(a.length).padStart(4)} omuz  hız ${mean(a.map((r) => r.close)).toFixed(1)} m/s  savrulma ${m(mean(a.map((r) => r.moved)))}  toparlanma ${sec(pick(up.map((r) => r.busy)))} (%90 ${sec(pick(up.map((r) => r.busy), 0.9))})  adım ${mean(up.map((r) => r.steps)).toFixed(1)}  sendeler ${pc(share(a, (r) => r.down && !r.lies))}  düşer ${pc(share(a, (r) => r.lies))}  top gider ${pc(share(a, (r) => r.lost))} (vurana ${pc(share(a, (r) => r.won))})`); return a; };

/** 12 matches each on the code before, per match: shoulders of both sides, thrown visibly, of them with the ball won, floored by a shoulder, fouls by a shoulder, all fouls, everybody who went down. In the laboratory a run-up at 8 m/s threw him 0.52 m, he had caught himself after 0.27 s and 0.8 steps, and nobody ever fell */
const BEFORE: Record<string, number[]> = { KOLAY: [4.83, 1.58, 0.5, 0, 0, 1.75, 10.33], ORTA: [7.33, 1.67, 0.75, 0, 0.33, 3.75, 15.33], ZOR: [10.92, 2.75, 1.67, 0, 0.08, 4.83, 17.58], '2 KİŞİ': [25.33, 8.42, 5.67, 0.17, 0.5, 5.92, 22.75], CPU: [1.5, 0.42, 0.08, 0, 0, 1.42, 11.67] };

console.log('1. Omuz (iki adam, 8 koşu evresi, iki yan)');
{
  const open = line('8 m/s, yarım adım koşup', many({ gap: 1.35 })), mid = line('6.5 m/s, yarım adım koşup', many({ gap: 1.35, v: 6.5 })), slow = line('5 m/s, yarım adım koşup', many({ gap: 1.35, v: 5 })), tight = line('8 m/s, yapışıkken', many({ gap: 0.92 })), weak = line('8 m/s, dengesi bozulmuş', many({ gap: 1.35, poise: 0.3 })), brace = line('8 m/s, karşı yaslanan', many({ gap: 1.12, braced: true })), big = line('güçlü zayıfa', many({ gap: 1.35, power: [0.94, 1.12] })), small = line('zayıf güçlüye', many({ gap: 1.35, power: [1.12, 0.94] }));
  const fast = [...open, ...mid], wrong = fast.filter((r) => r.late > 0.66), right = fast.filter((r) => r.late < 0.5), far = (a: Blow[]) => mean(a.map((r) => r.moved)), floor = (a: Blow[]) => share(a, (r) => r.lies), up = (a: Blow[]) => a.filter((r) => !r.lies); line('  yakın ayağı yerde (ters ayak)', wrong); line('  yakın ayağı boşta', right);
  check('temiz omuz onu gözle görülür savurur, sahanın öbür ucuna değil', far(up(open)) > 0.55 && far(up(open)) < 1.7, `${m(far(up(open)))}, en çok ${m(top(open.map((r) => r.moved)))}`);
  check('bir iki adımda toparlanır, uzun süre sersem kalmaz', mean(up(open).map((r) => r.steps)) > 0.9 && mean(up(open).map((r) => r.steps)) < 3.2 && pick(up(open).map((r) => r.busy), 0.9) < 0.95, `${mean(up(open).map((r) => r.steps)).toFixed(1)} adım, ${sec(pick(up(open).map((r) => r.busy)))}`);
  check('çoğu ayakta kalır, bazen düşen olur', floor(fast) > 0.01 && floor(fast) < 0.3, pc(floor(fast)));
  check('düşüren zar değil, ters ayak ve bozuk denge', floor(wrong) > 2 * floor(right) && floor(weak) > floor(open) + 0.15, `ters ${pc(floor(wrong))}, düz ${pc(floor(right))}, dengesiz ${pc(floor(weak))}`);
  check('hız alarak gelen, yapışık itenden çok savurur', far(open) > far(tight) + 0.2, `${m(far(open))} / ${m(far(tight))}`); check('yavaş koşuda kimse çime düşmez', floor(slow) < 0.03, pc(floor(slow)));
  check('ağırlık sayılır', far(big) > far(small) + 0.15, `${m(far(big))} / ${m(far(small))}`); check('zamanında karşı yaslanan yerinden oynamaz', far(brace) < 0.5 * far(open) && floor(brace) === 0, `${m(far(brace))}, ${pc(floor(brace))}`);
}

console.log('\n2. Olmaması gerekenler');
{
  const all = [0.92, 1.1, 1.35].flatMap((gap) => [5, 8].flatMap((v) => [-0.4, 0, 0.4].flatMap((lead) => many({ gap, v, lead }, 2)))); check('gövdeler iç içe girmez', Math.min(...all.map((r) => r.near)) > 0.62, m(Math.min(...all.map((r) => r.near)))); check('kimse yerinden sıçramaz: konum hızdan gelir', top(all.map((r) => r.leap)) < 2.2, `en çok ${top(all.map((r) => r.leap)).toFixed(1)} m/s fark`);
  { // he throws himself at a man who is not there any more: that one runs on as if nothing had been
    let off = 0, n = 0; for (const side of SIDES) for (const ph of PH) { const run = (go: boolean) => { const g = stage({ gap: 1.45, side, ph }), out: number[] = []; for (let i = 0; i < 2; i++) g.step(); g.b.x -= 0.55; if (go) g.throwIn(); g.a.vz = 3.4 * side; for (let i = 0; i < 40; i++) { g.step(); out.push(g.a.x, g.a.z); } return { out, hit: g.hit }; }, x = run(true), y = run(false); if (x.hit >= 0) continue; n++; off = Math.max(off, ...x.out.map((q, i) => Math.abs(q - y.out[i]))); }
    check('boşa giden omuz kimseyi oynatmaz', n > 8 && off < 0.02, `${n} deneme, ${m(off)}`); }
  { // a lean is no blow: whoever is only leaned on keeps his boots
    let low = 1, n = 0; for (const side of SIDES) for (const ph of PH) { const g = stage({ gap: 1, side, ph }); for (let i = 0; i < 36; i++) { g.step(); if (g.a.rub.press > 0.2) n++; low = Math.min(low, g.a.rub.grip); } } check('yan yana sürtünmek sendeletmez', n > 100 && low > 0.8, `tutuş en az ${low.toFixed(2)}`); }
  const late = many({ gap: 1.35, gone: true }, 8), fair = many({ gap: 1.35 }, 8); check('top çoktan gitmişken gelen omuz yine cezalı, temizi değil', share(late, (r) => r.foul) > 0.4 && share(fair, (r) => r.foul) < 0.02, `faul: geç ${pc(share(late, (r) => r.foul))}, temiz ${pc(share(fair, (r) => r.foul))}`);
  { let f = 0, n = 0; for (const ph of PH) for (const side of SIDES) for (let i = 0; i < 6; i++) { const g = stage({ ph, side, seed: 40 + i, gap: 0.55, lead: -0.78 }); for (let k = 0; k < 2; k++) g.step(); g.s.ball.owner = null; g.s.ball.x += 4; g.s.ball.last = g.b; g.s.clinch.barge(g.b, g.a); n++; if (g.s.events.some((e) => e.e === 'foul')) f++; } check('topsuz adamı arkadan itmek yine faul', f / n > 0.5, pc(f / n)); }
}

console.log('\n3. Göz ve oklar');
{
  // two runs that are the same up to one moment; in one of them the man at the keyboard then presses another arrow. Everything the computer beside him does differently before their bodies meet, it has read off his arrows
  const LEVELS = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const, first: Record<string, number[]> = {}; let slowest = 0, n = 0, free = 0;
  for (const [name, level] of LEVELS) { first[name] = []; for (const side of SIDES) for (const gap of [1.0, 1.06, 1.11]) for (const lead of [-0.2, 0.1]) for (const way of [[0, 1], [0, -1], [1, 1], [-1, 0]]) for (const ph of [0.1, 0.6]) {
    const film = (turn: boolean) => { const s = new Sim({ half: 600, difficulty: level, seed: 31, human: true }, [0.8, 0.8]), a = s.ps[7], b = s.ps[18], I = newInput(), out: { wx: number; wz: number; d: number; press: number }[] = []; s.phase = 'play'; s.set = null; s.dir = [1, -1]; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } for (const p of [a, b]) Object.assign(p, { power: 1, speed: 1, skill: 0.8, vx: 7.5, vz: 0, face: Math.PI / 2, ph, think: 9 }); a.x = -15; a.z = 0; b.x = -15 + lead; b.z = -gap * side; s.putBall(a.x + 0.6, 0); s.gain(a); a.ownT = 1; s.ctrl = a; s.tackle = s.slide = () => {}; s.clinch.charge = () => false;
      I.sprint = true; I.mx = 1; for (let i = 0; i < 34; i++) { if (turn && i >= 4) { const l = hyp(way[0], way[1]); I.mx = way[0] / l; I.mz = (way[1] / l) * side; } s.step(DT, I); s.events.length = 0; if (i >= 4) out.push({ wx: b.wx, wz: b.wz, d: hyp(a.x - b.x, a.z - b.z), press: b.rub.foe === a ? b.rub.press : 0 }); } return out; };
    const T = film(true), S = film(false), i = T.findIndex((q, k) => hyp(q.wx - S[k].wx, q.wz - S[k].wz) > 0.12); if (i < 0 || T.slice(0, i + 1).some((q) => q.d < RUB.GAP + 0.1)) continue; first[name].push((i + 1) * DT);      // pushed against each other he feels it: that is touch
  } }
  check('değmeden önce rakip okları okuyup aynı anda dönmez', LEVELS.every(([k]) => first[k].length > 10 && Math.min(...first[k]) >= 0.07), LEVELS.map(([k]) => `${k} en az ${(1000 * Math.min(...first[k])).toFixed(0)} orta ${(1000 * pick(first[k])).toFixed(0)} ms (${first[k].length})`).join(', '));
  // the same turn with and without a rival at his shoulder: the arrows are in his legs just as fast, unless he turns into the other man
  for (const side of SIDES) for (const way of [[0, 1], [1, 1], [-1, 1]]) for (const ball of [true, false]) { const film = (near: boolean) => { const s = new Sim({ half: 600, difficulty: 0.76, seed: 31, human: true }, [0.8, 0.8]), a = s.ps[7], b = s.ps[18], I = newInput(), l = hyp(way[0], way[1]); s.phase = 'play'; s.set = null; s.dir = [1, -1]; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } for (const p of [a, b]) Object.assign(p, { power: 1, speed: 1, skill: 0.8, vx: 7.5, vz: 0, face: Math.PI / 2, ph: 0.1, think: 9 }); a.x = b.x = 0; a.z = 0; b.z = near ? -0.84 * side : -30 * side; s.putBall(a.x + 0.6, 0); if (ball) { s.gain(a); a.ownT = 1; } else { s.ball.x = 8; s.ball.vx = 7; s.ball.z = 0; } s.ctrl = a; s.tackle = s.slide = () => {}; s.clinch.charge = () => false; const guide = s.clinch.guide.bind(s.clinch); s.clinch.guide = (dt) => { b.wx = 1; b.wz = 0; b.run = true; guide(dt); };
      I.sprint = true; const go = (x: number, z: number, k: number) => { const q = hyp(x, z) || 1; I.mx = x / q; I.mz = (z / q) * side; for (let i = 0; i < k; i++) s.step(DT, I); }; go(1, -0.9, 14); /* into him: weight on his shoulder */ a.vx = 7.5; a.vz = 0; go(way[0], way[1], 5); return (a.vx - 7.5) * (way[0] / l) + a.vz * side * (way[1] / l); }, x = film(true), y = film(false); n++; free += y; slowest = Math.max(slowest, 1 - x / y); }
  check('insan omuz omuzadan istediği an döner', slowest < 0.2, `${n} dönüş, 5 karede en kötü ${pc(slowest)} eksik (serbestte ${(free / n).toFixed(1)} m/s)`);
}

console.log('\n4. Gövde');
{
  /** the joints of public/assets/player.json, written down as in tools/duels.ts */
  const SKELETON: [string, string | null, number, number, number][] = [['hips', null, 0, 0.97, 0], ['spine', 'hips', 0, 1.09, 0], ['chest', 'spine', 0, 1.25, -0.008], ['neck', 'chest', 0, 1.505, -0.022], ['head', 'neck', 0, 1.595, -0.004], ['clavL', 'chest', 0.03, 1.45, -0.005], ['armL', 'clavL', 0.187, 1.438, -0.015], ['foreL', 'armL', 0.3885, 1.2365, -0.015], ['handL', 'foreL', 0.5688, 1.0562, -0.015], ['clavR', 'chest', -0.03, 1.45, -0.005], ['armR', 'clavR', -0.187, 1.438, -0.015], ['foreR', 'armR', -0.3885, 1.2365, -0.015], ['handR', 'foreR', -0.5688, 1.0562, -0.015], ['thighL', 'hips', 0.094, 0.945, 0], ['shinL', 'thighL', 0.108, 0.515, 0.006], ['footL', 'shinL', 0.112, 0.088, -0.022], ['toeL', 'footL', 0.122, 0.022, 0.105], ['thighR', 'hips', -0.094, 0.945, 0], ['shinR', 'thighR', -0.108, 0.515, 0.006], ['footR', 'shinR', -0.112, 0.088, -0.022], ['toeR', 'footR', -0.122, 0.022, 0.105]];
  const film = (o: Plot, hit: boolean, who: number) => {
    habit = 4711 + who * 977; const g = stage(o), rig = new Rig(SKELETON.map(([n, p, x, y, z]) => ({ n, p, j: [x, y, z] as [number, number, number] }))), B = new Body({ rig, root: { scale: { x: 1.1, y: 1.1, z: 1.1 } }, nod: 0, tilt: 0 } as never), C = newCue(), out: { t: number; tilt: number; wide: number; slip: number; down: boolean; hop: number; /** m his higher hand is over his head */ hand: number }[] = []; let last = 0, held = [0, 0];
    for (let i = 0; i < 80; i++) {
      if (i === 26 && hit) g.throwIn(); g.step(); const p = g.a, b = g.s.ball; Object.assign(C, { x: p.x, z: p.z, f: p.face, vx: p.vx, vz: p.vz, wish: hyp(p.wx, p.wz), ph: p.ph, own: b.owner === p, ball: b, rub: p.rub, clip: '', t: 0, guard: 0 }); C.look.set(b.x, b.y, b.z); if (p.state === 'down') { const c = CLIPS[p.clip]; C.clip = p.clip; C.t = lies(p) ? p.t : (p.t * c.dur) / p.lock; }
      const was = B.ft.map((f) => [f.x, f.z]); B.update(DT, C, g.s.now); const w = (n: string) => { const v = rig.wp[rig.idx[n]], c = Math.cos(p.face), s = Math.sin(p.face); return [p.x + (v.x * c + v.z * s) * 1.1, v.y * 1.1, p.z + (v.z * c - v.x * s) * 1.1]; }, h = w('hips'), n = w('neck'), tilt = Math.atan2((n[2] - h[2]) * g.side, n[1] - h[1]) * DEG; let wide = 0, slip = 0; B.ft.forEach((f, k) => { held[k] = f.lock ? held[k] + 1 : 0; if (f.lock) wide = Math.max(wide, (f.z - h[2]) * g.side); if (held[k] > 4 && Math.abs(f.pit) < 0.1) slip = Math.max(slip, hyp(f.x - was[k][0], f.z - was[k][1]) / DT); });
      out.push({ t: g.hit < 0 ? -1 : (g.t - g.hit) * DT, tilt, wide, slip, down: p.state === 'down', hop: i ? Math.abs(tilt - last) : 0, hand: Math.max(w('handL')[1], w('handR')[1]) - w('head')[1] }); last = tilt;
    } return out;
  };
  const all = SIDES.flatMap((side) => PH.flatMap((ph, k) => [3, 4].map((seed) => film({ gap: 1.35, side, ph, seed }, true, k)))), free = SIDES.flatMap((side) => PH.map((ph, k) => film({ gap: 9, side, ph }, false, k))), up = all.filter((f) => !f.some((q) => q.down) && f.some((q) => q.t >= 0)), W = (f: (typeof all)[0], a: number, b: number) => f.filter((q) => q.t >= a && q.t < b);
  const tilt = up.map((f) => top(W(f, 0, 0.4).map((q) => q.tilt))), wide = up.map((f) => top(W(f, 0.05, 0.6).map((q) => q.wide))), normal = free.map((f) => top(f.slice(26).map((q) => q.wide))), back = up.map((f) => mean(W(f, 0.7, 0.9).map((q) => q.tilt))), slip = up.flatMap((f) => W(f, 0, 0.6).map((q) => q.slip)).filter(Boolean);
  check('gövdesi omuzdan uzağa savrulur', up.length > 10 && Math.min(...tilt) > 8 && top(tilt) < 58, `en az ${Math.min(...tilt).toFixed(0)}°, orta ${pick(tilt).toFixed(0)}°, en çok ${top(tilt).toFixed(0)}°, ${up.length} ayakta`); check('onu yana açılan bir adım yakalar', pick(wide) > pick(normal) + 0.12, `kalçasının ${m(pick(wide))} dışında, düz koşuda ${m(pick(normal))}`); check('sonra yine diktir', Math.abs(pick(back)) < 7 && top(back) < 14, `${pick(back).toFixed(0)}°, en çok ${top(back).toFixed(0)}°`);
  { const weak = SIDES.flatMap((side) => PH.map((ph) => film({ gap: 1.35, side, ph, seed: 5, poise: 0.3 }, true, 3))), F = [...all, ...weak].flatMap((f) => f.filter((q) => q.t >= 0)), fell = weak.filter((f) => f.some((q) => q.down)).length; check('sendelerken ve düşerken kolu başının üstüne fırlamaz', fell > 5 && share(F, (q) => q.hand > 0.12) < 0.03, `${pc(share(F, (q) => q.hand > 0.12))}, ${fell} düşen ya da sendeleyen`); }
  check('yakalayan ayak çimde kaymaz', mean(slip) < 0.45, `${mean(slip).toFixed(2)} m/s`); check('gövde bir karede sıçramaz', top(all.flatMap((f) => f.slice(1).map((q) => q.hop))) < 14, `en çok ${top(all.flatMap((f) => f.slice(1).map((q) => q.hop))).toFixed(1)}° / kare`);
}

console.log('\n5. Maçlar');
/** somebody at the keyboard: runs, passes, shoots; beside a man with the ball he taps D, sometimes he holds it. Decides every fifth of a second */
function hand(seed: number) {
  const R = new Rng(seed), I = newInput(); let key: BtnName | '' = '', left = 0, wait = 30, n = 0; return (s: Sim, p: Pl, team: Side) => {
    const b = s.ball, own = b.owner === p, set = s.set?.taker === p, d = s.dir[team], dg = hyp(s.goalX(team) - p.x, p.z), o = b.owner && b.owner.team !== team ? b.owner : null, near = o ? hyp(o.x - p.x, o.z - p.z) : 9; wait--; n++;
    if (n % 12 === 0) { let x = own || set ? d * 8 : (o ? o.x + o.vx * 0.3 : b.x + b.vx * 0.3) - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.15) + (R.next() - 0.5) * 6 : (o ? o.z + o.vz * 0.3 : b.z + b.vz * 0.3) - p.z; if (o && near < 1.9) { x = o.vx + (o.x - p.x) * 1.5; z = o.vz + (o.z - p.z) * 1.5; } const a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4), go = hyp(x, z) > 0.4; I.mx = go ? Math.cos(a) : 0; I.mz = go ? Math.sin(a) : 0; I.sprint = R.chance(0.85); }
    if (!key && wait < 0) { const press = (k: BtnName, t: number) => { key = k; left = t; wait = t + 14; }; if (set) press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(5, 22)); else if (own && dg < 22) press('shoot', R.int(16, 38)); else if (own && s.space(p.x, p.z, 1 - team) < 2.4 && R.chance(0.03)) press(R.pick(['pass', 'pass', 'through']), R.int(4, 16)); else if (o && near < 1.55 && R.chance(0.16)) press('tackle', R.chance(0.75) ? 5 : 40); else if (o && near < 3 && R.chance(0.01)) press('tackle', 34); }
    if (--left < 0) key = ''; for (const k of BTNS) { const q = I[k], on = key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; } return I;
  };
}
interface Tally { n: number; shoulders: number[]; thrown: number; won: number; floor: number; foul: number; fouls: number; downs: number; again: number; busy: number[]; move: number[]; goals: number[]; far: number; close: number; pairs: number; ghost: number; wrong: number; right: number; /** the longest way of anybody in one step of play */ leap: number }
function matches(difficulty: number, seats: readonly Side[] | null, n: number, seed0: number, from = 0): Tally {
  const T: Tally = { n, shoulders: [0, 0], thrown: 0, won: 0, floor: 0, foul: 0, fouls: 0, downs: 0, again: 0, busy: [], move: [], goals: [0, 0], far: 0, close: 0, pairs: 0, ghost: 0, wrong: 0, right: 0, leap: 0 };
  for (let i = from; i < from + n; i++) {
    const s = new Sim({ half: 110, difficulty, seed: seed0 + i, human: !!seats, style: STYLES[1 + (i % 4)], seats: seats ?? undefined }, [0.8, 0.82]), hands = [hand(seed0 * 3 + i), hand(seed0 * 5 + i)], K = s.clinch, barge = K.barge.bind(K), none = newInput(); let watch: { p: Pl; o: Pl; t: number; nx: number; nz: number; v0: number; off: number; had: boolean; foul: boolean; own: number; won: boolean; lay: boolean; s: number }[] = []; const fell = new Map<Pl, number>();
    K.barge = (p, o) => {
      const d = hyp(o.x - p.x, o.z - p.z) || 1, nx = (o.x - p.x) / d, nz = (o.z - p.z) / d, had = s.ball.owner === o, v0 = o.vx * nx + o.vz * nz, k = s.events.length, left = nx * Math.cos(o.face) - nz * Math.sin(o.face) > 0; if (d > RUB.HIT + 1e-6) T.far++; const late = 1 - ((o.ph - (left ? 0 : 0.5) + 1) % 1); barge(p, o); T.shoulders[p.team]++; const E = s.events.slice(k), foul = E.some((e) => e.e === 'foul'), hit = E.find((e) => e.e === 'tackle'), lay = lies(o); if (foul) T.foul++;
      if (lay) { T.floor++; if (late > 1 - duty(hyp(o.vx, o.vz)) - 0.05) T.wrong++; else T.right++; if (s.now - (fell.get(o) ?? -9) < 2.2) T.again++; fell.set(o, s.now); } watch.push({ p, o, t: 0, nx, nz, v0, off: 0, had, foul, own: 0, won: false, lay, s: hit?.e === 'tackle' ? hit.s : 0 }); };
    s.setPhase('kickoff'); const state = s.ps.map((p) => p.state); for (let t = 0; t < 40000 && s.phase !== 'full' && !s.so; t++) {
      const was = s.ps.map((p) => [p.vx, p.vz, p.x, p.z]), live = s.phase === 'play'; s.step(DT, seats ? s.people.all.map((c, k) => hands[k](s, c.man, c.team)) : none); for (const e of s.events) if (e.e === 'foul') T.fouls++; s.events.length = 0;
      s.ps.forEach((p, k) => { if (p.state === 'down' && state[k] !== 'down') T.downs++; state[k] = p.state; if (live && s.phase === 'play' && !p.off) T.leap = Math.max(T.leap, hyp(p.x - was[k][2], p.z - was[k][3])); if (s.phase === 'play' && p.state === 'move' && !p.off && p.idx && hyp(p.vx - was[k][0], p.vz - was[k][1]) > 1.6 && !s.ps.some((q) => q !== p && !q.off && hyp(q.x - p.x, q.z - p.z) < 1.35)) T.ghost++; });
      if (s.phase === 'play') for (let a = 1; a < 11; a++) for (let c = 12; c < 22; c++) { const p = s.ps[a], q = s.ps[c]; if (p.state === 'move' && q.state === 'move' && !p.off && !q.off && !p.leap && !q.leap && Math.abs(p.x - q.x) < 1.2) { const d = hyp(p.x - q.x, p.z - q.z); if (d < 1.2) { T.pairs++; if (d < 0.66) T.close++; } } }
      watch = watch.filter((w) => { w.t += DT; if (w.t <= 0.5) w.off += (w.o.vx * w.nx + w.o.vz * w.nz - w.v0) * DT; if (!w.own && w.t > 0.02 && w.o.rub.grip > 0.85 && w.o.state === 'move') w.own = w.t; if (s.ball.owner?.team === w.p.team) w.won = true; if (w.t < 1.2 && s.phase === 'play') return true; if (w.s > 0.3 && w.t > 0.45) { T.move.push(w.off); T.busy.push(w.own || w.t); if ((w.off > 0.6 || w.lay) && !w.foul) { T.thrown++; if (w.had && w.won) T.won++; } } return false; });
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    } T.goals[0] += s.score[0]; T.goals[1] += s.score[1];
  } return T;
}
const SEED = 7100, /** extra matches a group may play at most, and the recoveries they have to bring */ MORE = 48, ENOUGH = 3;
/** The recovery times of a group. Its own matches decide as soon as they have one; without any it plays on with the seeds that follow, one by one, until it has ENOUGH. Only these times are taken from the extra matches, everything else is counted in its own */
function recovery(name: string, level: number, seats: readonly Side[] | null, own: number[]) {
  if (own.length) return { name, busy: own, more: 0, ok: true };
  const busy: number[] = []; let more = 0; while (busy.length < ENOUGH && more < MORE) busy.push(...matches(level, seats, 1, SEED, MATCHES + more++).busy);
  console.log(`  ${name.padEnd(7)} kendi ${MATCHES} maçında toparlanma örneği yok; ${more} ek maç (tohum ${SEED + MATCHES}-${SEED + MATCHES + more - 1}, en çok ${MORE}): ${busy.length} örnek, en az ${ENOUGH} gerekir${busy.length ? `: ${busy.map(sec).join(', ')}` : ''}`);
  return { name, busy, more, ok: busy.length >= ENOUGH };
}
{
  const rows: [string, number, readonly Side[] | null][] =[['KOLAY', 0.45, [0]], ['ORTA', 0.76, [0]], ['ZOR', 0.95, [0]], ['2 KİŞİ', 0.76, [0, 1]], ['CPU', 0.76, null]], all: Record<string, Tally> = {};
  for (const [name, level, seats] of rows) { const T = (all[name] = matches(level, seats, MATCHES, SEED)), k =(v: number) => (v / T.n).toFixed(2); console.log(`  ${name.padEnd(7)} ${T.n} maç, maç başına: omuz ${T.shoulders.map(k).join(' + ')}, temiz savuran ${k(T.thrown)} (topu alan ${k(T.won)}), omuzla düşen ${k(T.floor)} (ters ayak ${T.wrong}/${T.wrong + T.right}), omuz faulü ${k(T.foul)}, bütün faul ${k(T.fouls)}, yere/sendeleyen ${k(T.downs)}, ${T.busy.length ? `savrulma ${m(mean(T.move))}, toparlanma ${sec(pick(T.busy))} (%90 ${sec(pick(T.busy, 0.9))})` : 'savrulma ve toparlanma: örnek yok'}, gol ${T.goals.map(k).join('-')}`);
    const now = [T.shoulders[0] + T.shoulders[1], T.thrown, T.won, T.floor, T.foul, T.fouls, T.downs]; console.log(`          önce → sonra: ${['omuz', 'temiz savuran', 'topu alan', 'omuzla düşen', 'omuz faulü', 'bütün faul', 'yere/sendeleyen'].map((w, i) => `${w} ${BEFORE[name][i].toFixed(2)} → ${k(now[i])}`).join(', ')}`); }
  const times = rows.map(([name, level, seats]) => recovery(name, level, seats, all[name].busy)), A = Object.values(all), sum =(f: (t: Tally) => number, a = A) => a.reduce((x, t) => x + f(t), 0), N = sum((t) => t.n), big = [all.ORTA, all.ZOR, all['2 KİŞİ']], nb = sum((t) => t.n, big);
  check('maçta bir iki göz alıcı temiz omuz görülür', sum((t) => t.thrown, big) / nb > 0.9 && sum((t) => t.thrown, big) / nb < 6, `${(sum((t) => t.thrown, big) / nb).toFixed(2)}, topla ${(sum((t) => t.won, big) / nb).toFixed(2)}`); check('omuzla düşen seyrektir ama olur', sum((t) => t.floor, big) / nb > 0.08 && sum((t) => t.floor, big) / nb < 1.3, (sum((t) => t.floor, big) / nb).toFixed(2)); check('omuzların azı faul', sum((t) => t.foul) / sum((t) => t.shoulders[0] + t.shoulders[1]) < 0.12, pc(sum((t) => t.foul) / sum((t) => t.shoulders[0] + t.shoulders[1]))); check('faul ve düşme sayısı ölçülü', top(A.map((t) => t.fouls / t.n)) < 7 && top(A.map((t) => t.downs / t.n)) < 30, `en çok ${top(A.map((t) => t.fouls / t.n)).toFixed(1)} / ${top(A.map((t) => t.downs / t.n)).toFixed(1)}`);
  check('omuz yalnız değdiği yerde, kimse ötekisiz savrulmaz', sum((t) => t.far) + sum((t) => t.ghost) === 0, `${sum((t) => t.far)} uzaktan, ${sum((t) => t.ghost)} sahte, ${N} maç`); check('oyun sürerken kimse ışınlanmaz', top(A.map((t) => t.leap)) < 0.3, `bir adımda en çok ${m(top(A.map((t) => t.leap)))}`); check('yerden kalkan hemen yine düşürülmez', sum((t) => t.again) === 0, `${sum((t) => t.again)}`); check('rakipler iç içe koşmaz', sum((t) => t.close) / sum((t) => t.pairs) < 0.01, pc(sum((t) => t.close) / sum((t) => t.pairs))); check('sersemlik kısa', times.every((g) => g.ok && g.busy.every((x) => x > 0) && pick(g.busy) < 0.8), times.map((g) => `${g.name} ${g.busy.length ? sec(pick(g.busy)) : 'örnek yok'} (${g.busy.length} örnek${g.more ? `, ${g.more} ek maç` : ''})`).join(', ')); check('KOLAY oyuncuyu omuzla yere sermez', all.KOLAY.floor <= all.KOLAY.n * 0.35, (all.KOLAY.floor / all.KOLAY.n).toFixed(2));
}
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`);
if (broken) process.exit(1);
