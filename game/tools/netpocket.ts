// node --experimental-transform-types tools/netpocket.ts
// A recorded volley used to die in the fold between the sloping back and
// side. Exercise that shot, the new box, its ties, and the transition across
// the seam without patching private equations into a second copy of the game.
// netdrop compares the dead net, netreturn covers whole games and penalties.
import * as THREE from 'three';
import { clamp, hypot, lerp, Rng } from '../src/core/math.ts';
import { G, Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';
import { copy } from '../src/net/flow.ts';
import { Goal } from '../src/render/goal.ts';
import { aside, BACK, held, POCKET, pushed, within } from './boxnet.ts';
const T0 = Date.now(), DT = 1 / 60, IDLE = newInput(), W: any = globalThis; let bad = 0, dice = new Rng(1); Math.random = () => dice.next(); W.window = W;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); };
const most = (a: number[]) => a.reduce((x, y) => Math.max(x, y), -Infinity), least = (a: number[]) => a.reduce((x, y) => Math.min(x, y), Infinity), middle = (a: number[]) => a.slice().sort((x, y) => x - y)[a.length >> 1] ?? NaN, m = (x: number) => `${x.toFixed(2)} m`, cm = (x: number) => `${(x * 100).toFixed(1)} cm`;

const LINE = 50, WIDE = 4, HIGH = 2.62, BALL = 0.125, DEEP = 0.2;
interface Free { netStroke?: number; x: number; y: number; z: number; vx: number; vy: number; vz: number }
const KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz'] as const, spot = (b: Free): Free => ({ netStroke: b.netStroke, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz }), pace = (b: Free) => hypot(b.vx, b.vy, b.vz), past = (b: Free) => Math.abs(b.x) - LINE;
// ------------------------------------------------------------------ one ball on an empty pitch
interface Flight {
  /** the ball after every half step and after every step */ way: Free[]; steps: Free[]; /** where it lies in the end, metres behind the line, below 0 = in front of it; steps until all of it is in front, -1 = never */ rest: number; back: number; /** fastest way out after it has met the back, m/s */ out: number;
  /** how often it has run deep into the back, how often that was heard, how often a goal was given */ strikes: number; nets: number; goals: number; /** half steps on the wrong side of the netting, moved beyond its own pace, m, faster than it has come, m/s */ torn: number; jump: number; gain: number;
  /** score, statistics and dice when the goal was given; score and statistics in the end */ told: string; book: string;
}
function pitch(Game: typeof Sim, end: number, wet: number): Sim {
  const S = new Game({ half: 600, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8]), by = S.mates(0)[9]; for (const p of S.ps) { p.off = p !== by && p.idx > 0; p.x = 0; p.z = p.team ? 20 : -20; }
  S.setPhase('play'); S.set = null; S.tick = 4; S.now = S.sinceKick = 1; S.wet = wet; S.dir = end > 0 ? [1, -1] : [-1, 1]; S.ball.last = by; S.ball.lastTeam = 0; S.events.length = 0; return S;
}
/** until it lies still */
function run(S: Sim, end: number): Flight {
  const f: Flight = { way: [], steps: [], rest: 0, back: -1, out: 0, strikes: 0, nets: 0, goals: 0, torn: 0, jump: 0, gain: 0, told: '', book: '' }, b = S.ball, fly = S.fly; let came = pace(b), top = b.y, free = true, met = false, calm = 0, since = 0;
  S.fly = (q, h, real) => {
    if (!real) return fly.call(S, q, h, false); const was = spot(q), n = S.events.length; if (!held(was)) { came = pace(was); top = was.y; } fly.call(S, q, h, true); const now = spot(q); f.way.push(now); f.nets += S.events.slice(n).filter((e) => e.e === 'net').length;
    if (past(was) > 0 && past(now) > 0 && within(was) !== within(now)) f.torn++; f.jump = Math.max(f.jump, hypot(now.x - was.x, now.y - was.y, now.z - was.z) - Math.max(pace(was), pace(now)) * h); f.gain = Math.max(f.gain, pace(now) - G * h - (held(was) || held(now) ? Math.sqrt(Math.max(0, came * came + 2 * G * (top - now.y))) : pace(was)));
    // A ricochet can go past the end line again much later, wide of the posts.
    if (past(now) <= 0) return; const q0 = pushed(now); if (q0 > 0) met = true; else free = true; if (free && q0 > DEEP && Math.abs(now.z) < WIDE && now.y < HIGH) { free = false; f.strikes++; } if (met) f.out = Math.max(f.out, -end * now.vx);
  };
  for (let i = 0; i < 560 && calm < 20; i++) {
    S.step(DT, IDLE); f.steps.push(spot(b)); for (const e of S.events) if (e.e === 'goal') { f.goals++; f.told ||= JSON.stringify([S.score, S.stats, S.rng.s]); } S.events.length = 0; if (S.phase !== 'play' && S.phase !== 'goal') break;
    if (S.inGoal) { since++; if (f.back < 0 && past(b) < -BALL) f.back = since; } calm = b.y < BALL + 0.002 && pace(b) < 0.04 ? calm + 1 : 0;
  }
  f.rest = past(b); f.book = JSON.stringify([S.score, S.stats]); return f;
}
/** it comes through the point (y, z) of the mouth; z and vz count towards the side `wing` */
interface Throw { end: number; wing: number; wet: number; y: number; z: number; vx: number; vy: number; vz: number }
const T = 0.03, start = (t: Throw): Free => ({ x: t.end * (LINE - t.vx * T), y: Math.max(BALL, t.y - t.vy * T), z: t.wing * (t.z - t.vz * T), vx: t.end * t.vx, vy: t.vy, vz: t.wing * t.vz });
const hurl = (Game: typeof Sim, b: Free, wet: number) => { const end = Math.sign(b.vx), S = pitch(Game, end, wet); Object.assign(S.ball, b); return run(S, end); };
/** `slope` = metres to the side for every metre forward, `at` = how far behind the line it runs into the side */
const fold = (o: Pick<Throw, 'end' | 'wing' | 'wet'>, v: number, slope: number, at: number, y: number, vy: number): Throw => { const vx = v / hypot(1, slope); return { ...o, y, vy, vx, vz: vx * slope, z: WIDE - BALL - slope * at }; };
const split = (a: Free[], b: Free[]) => { for (let i = 0; i < Math.max(a.length, b.length); i++) if (!a[i] || !b[i] || KEYS.some((k) => a[i][k] !== b[i][k])) return i; return -1; };
const R = new Rng(29);
const corner = (n: number) => ({ end: n & 1 ? 1 : -1, wing: n & 2 ? 1 : -1, wet: n & 4 ? 1 : 0 });
const VOLLEY: Free = { x: 35.74, y: 1.47, z: -1.05, vx: 25.5, vy: 2.45, vz: 7.96 };

console.log('1. Kayıttaki vole ve yakın çevresi');
const volley = hurl(Sim, VOLLEY, 1);
ok('kayıttaki vole tek gol, tek ağ sesi ve sahaya dönüş',
  volley.goals === 1 && volley.nets === 1 && volley.back > 0 && volley.back < 60,
  `çıkış ${volley.out.toFixed(1)} m/s, ${volley.back} adım, son konum ${m(volley.rest)}`);
const near = Array.from({ length: 320 }, (_, n) => {
  const o = corner(n), vx = R.range(20.5, 25), vz = R.range(6, 8);
  return hurl(Sim, start(fold(o, hypot(vx, vz), vz / vx, R.range(1.3, 1.8), R.range(0.6, 1.1), R.range(-5, -3))), o.wet);
});
for (const wet of [0, 1]) {
  const batch = near.filter((_, i) => corner(i).wet === wet);
  const returns = batch.filter(f => f.back > 0 && f.back <= 60).length;
  ok(wet ? 'ıslak zeminde dönüş' : 'kuru zeminde dönüş', returns > 0.7 * batch.length,
    `${returns}/${batch.length}, ortanca ${middle(batch.map(f => f.out)).toFixed(2)} m/s`);
}

console.log('2. Dikiş, uç köşeler ve yer bağlantıları');
const all = near.concat(volley);
for (let n = 0; n < 800; n++) {
  const o = corner(n), v = R.range(6, 42), a = R.range(0.15, 0.55);
  const at = R.range(1.4, 2.7), y = R.range(BALL, HIGH - 0.23), vy = R.range(-2, 2);
  all.push(hurl(Sim, start(fold(o, v, a, at, y, vy)), o.wet));
}
const driven = all.filter(f => f.goals && f.way.some(b => pushed(b) > 0));
ok('ağ bir golü iki kez yazmaz', driven.length > 900 && all.every(f => f.goals <= 1));
ok('ilk şuttan sonra ikinci sert çarpma yok', driven.every(f => f.strikes <= 1));
ok('bir çarpmada bir ağ sesi', driven.every(f => f.nets <= 1));
ok('top hiçbir yönden ağı delmez', all.every(f => !f.torn));
const jump = most(all.map(f => f.jump)), gain = most(all.map(f => f.gain));
ok('ışınlanma ve geldiğinden hızlı çıkma yok', jump < 0.02 && gain < 0.02, `${cm(jump)}, ${gain.toFixed(3)} m/s`);
const from = (v: number, y: number, at: number) => hurl(Sim, start(fold(corner(3), v, 0.3, at, y, 0)), 0);
const speeds = Array.from({ length: 101 }, (_, i) => from(10 + i * 0.25, 1.1, 1.7).out);
const change = most(speeds.slice(1).map((v, i) => Math.abs(v - speeds[i])));
ok('yavaşça sertleşen şutta dönüş hızı sıçramaz', change < 0.6 && speeds.at(-1)! > 10, change.toFixed(3));
const sweep = Array.from({ length: 100 }, (_, i) => from(30, 1.1, 1.8 + i * 0.01).out);
const seam = most(sweep.slice(1).map((v, i) => Math.abs(v - sweep[i])));
ok('temas bir santimetre kayınca dönüş kesilmez', seam < 0.6 && least(sweep) > 8, seam.toFixed(3));

console.log('3. Simetri ve çevrimiçi kopya');
{
  let mirror = 0, twice = 0, twin = 0, caught = 0; const N = 80; for (let n = 0; n < N; n++) {
    const wet = n & 1, v = R.range(18, 38), a = R.range(0.2, 0.45), at = R.range(1.9, 2.3), y = R.range(0.3, 1.3), vy = R.range(-4, 1), from = (end: number, wing: number) => start(fold({ end, wing, wet }, v, a, at, y, vy)), one = hurl(Sim, from(1, 1), wet); if (split(one.way, hurl(Sim, from(1, 1), wet).way) >= 0) twice++;
    for (const [e, w] of [[1, -1], [-1, 1], [-1, -1]]) { const o = hurl(Sim, from(e, w), wet); if (o.way.length !== one.way.length || o.way.some((q, i) => q.x !== e * one.way[i].x || q.y !== one.way[i].y || q.z !== w * one.way[i].z)) mirror++; }
    // the other machine, or the copy the celebration is shown with: taken while both sheets have hold of the ball
    const S = pitch(Sim, 1, wet); Object.assign(S.ball, from(1, 1)); let C: Sim | null = null; for (let i = 0; i < 240; i++) { S.step(DT, IDLE); S.events.length = 0; if (C) { C.step(DT, IDLE); C.events.length = 0; } else if (within(S.ball) && aside(S.ball) > 0 && pushed(S.ball) > 0) { C = copy(S); caught++; } } if (C && JSON.stringify([spot(C.ball), C.rng.s, C.score]) !== JSON.stringify([spot(S.ball), S.rng.s, S.score])) twin++;
  }
  ok('dört köşede aynı', !mirror, `${mirror} fark / ${3 * N}`); ok('ikinci kez aynı', !twice, `${twice} / ${N}`); ok('çukurdayken kopyalanan maç aynı yolu gider', !twin && caught > N / 2, `${twin} fark / ${caught} kopya`);
}

console.log('4. Çizilen ağ ve gergi ipleri');
{
  const mesh = new Goal(1).group.getObjectByName('net') as THREE.Mesh;
  const pos = mesh.geometry.attributes.position, uv = mesh.geometry.attributes.uv;
  let lip = 0, top = 0, ground = 0, middleY = HIGH, unpaired = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (y < 0.01) ground = Math.max(ground, x);
    if (y > HIGH - 0.06) top = Math.max(top, x);
    if (x < 2.299 || y < HIGH - 0.06) continue;
    lip++; middleY = Math.min(middleY, y);
    if (Math.abs(z) > 3.99 && (uv.getX(i) % 1 || uv.getY(i) % 1)) unpaired++;
  }
  ok('taban ve üst kenar 2,30 m, düşey arka ağ', Math.abs(ground - 2.3) < 0.001 && Math.abs(top - ground) < 0.001 && lip > 30);
  ok('kısa sarkma, tam gözle birleşen köşeler', middleY > HIGH - 0.06 && middleY < HIGH - 0.03 && !unpaired);
  const A = new THREE.Triangle(), Q = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();
  /** nearest the threads get to the middle of the ball, how far the furthest knot is carried, and what is left of it after two seconds, metres */
  const film = (Net: typeof Goal, f: Flight, fps: number) => {
    const goal = new Net(1), mesh = goal.group.children.find((x) => x.renderOrder === 2) as THREE.Mesh, now = mesh.geometry.attributes.position.array as Float32Array, rest = now.slice(), idx = mesh.geometry.index!.array, dt = 1 / fps, at = (i: number) => f.steps[clamp(i, 0, f.steps.length - 1)]; let anchor = 0, tie = 0, gap = 9, far = 0, late = 0, acc = 0, i = 0;
    for (let n = 1; n * dt < 2.4; n++) {
      acc += dt; while (acc >= DT) { acc -= DT; i++; } const a = at(i - 1), b = at(i), k = acc / DT; goal.update(dt, B.set(lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k)), D.set(b.vx, b.vy, b.vz)); B.x -= LINE; let off = 0; for (let j = 0; j < now.length; j += 3) {
        const d = hypot(now[j] - rest[j], now[j + 1] - rest[j + 1], now[j + 2] - rest[j + 2]);
        off = Math.max(off, d);
        if (rest[j + 1] < 0.01 || rest[j] < 0.001) anchor = Math.max(anchor, d);
        if (rest[j] > 2.29 && rest[j + 1] > 2.59 && Math.abs(rest[j + 2]) > 3.99) tie = Math.max(tie, d);
      } far = Math.max(far, off); if (n * dt > 2.1) late = Math.max(late, off);
      if (B.x > 0 && B.x < BACK + POCKET + BALL) for (let j = 0; j < idx.length; j += 3) { const c = idx[j] * 3; if (Math.abs(now[c] - B.x) + Math.abs(now[c + 1] - B.y) + Math.abs(now[c + 2] - B.z) > 1.2) continue; A.a.fromArray(now, c); A.b.fromArray(now, idx[j + 1] * 3); A.c.fromArray(now, idx[j + 2] * 3); gap = Math.min(gap, A.closestPointToPoint(B, Q).distanceTo(B)); }
    } return { anchor, tie, gap, far, late };
  };
  for (const [name, f] of [['vole', volley], ['sert şut', from(31, 1.2, 2.1)], ['üst köşe', from(34, 2.35, 2.2)], ['yerden', from(32, BALL, 1.8)]] as const) {
    const L = [30, 60, 144].map(fps => film(Goal, f, fps));
    ok(name + ' / ağ topun dışında', L.every(x => x.gap > BALL - 0.004 && x.far > 0.16 && x.late < 0.03),
      L.map(x => cm(x.gap) + ' / ' + cm(x.far)).join(', '));
    ok(name + ' / ayak ve gergi sabit', L.every(x => x.anchor < 0.0001 && x.tie < 0.15),
      L.map(x => cm(x.anchor) + ' / ' + cm(x.tie)).join(', '));
  }
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
