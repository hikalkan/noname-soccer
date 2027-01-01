// node tools/lobaim.ts - does the lob go where the person means it to go?
// 1. scenes played through the arrows and the button alone, keyboard and stick, both ways up and both ways along the pitch, everybody a step off his place: man 0 is
//    the one who is meant, he gets the ball, and it is lifted to him, not shot at him
// 2. nobody that way: the ball goes where the arrow points, further the longer the press
// 3. the bar grows: along one line the ring only ever moves on to somebody further away
// 4. moments out of matches aimpass.ts does not play: every man there is, asked for with the key that points at him and a hand that is never quite exact
// The exit code is 1 when a limit is broken.
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { PASS, receiver } from '../src/game/passing.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
/** a key that is up is 0, not nearly 0 */ const key = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x);
const pc = (a: number, b: number) => (100 * a) / (b || 1), show = (a: number, b: number) => `%${pc(a, b).toFixed(0)}`.padStart(5);
let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}${info && `  (${info})`}`); };

// ------------------------------------------------------------------ 1. scenes
/** x = towards the goal, z = across, metres from the man on the ball; vx, vz = as he runs, m/s */
type Man = readonly [x: number, z: number, vx?: number, vz?: number];
/** `ticks` = steps the button is held, `arrow` = degrees off the way to the goal, `on` = only the keys: they know eight ways, a stick points at him */
interface Scene { name: string; ticks: number; arrow: number; men: Man[]; foes?: Man[]; at?: readonly [number, number]; on?: 'kb' }
const TAP = 6, HALF = 19, LONG = 38;
const SCENES: Scene[] = [
  { name: 'aynı hizada iki kişi, kısa: 8 m, 14 m değil', ticks: TAP, arrow: 0, men: [[8, 0], [14, 0.5]] },
  { name: 'aynı hizada iki kişi, kısa: 7 m, 18 m değil', ticks: TAP, arrow: 90, men: [[0, 7], [0.5, 18]] },
  { name: 'aynı hizada iki kişi, orta: 18 m, 8 m değil', ticks: HALF, arrow: 0, men: [[18, 0.5], [8, 0]] },
  { name: 'aynı hizada iki kişi, uzun: 30 m, 9 m değil', ticks: LONG, arrow: 0, men: [[30, 1], [9, 0]] },
  { name: 'araya rakip girmiş, kısa: yine oktaki 9 m', ticks: TAP, arrow: 0, men: [[9, 0], [17, -1]], foes: [[4.5, 0.2]] },
  { name: 'geriden gelen yanından geçer, kısa', ticks: TAP, arrow: 45, men: [[4.5, 5, 7.5], [14, 13]] },
  { name: 'geriden gelen, kısa: arkadaki, daha gerideki değil', ticks: TAP, arrow: 180, men: [[-10, 1, 2.5], [-19, 0]] },
  { name: 'üstüne koşanın ayağına değil, arkasındakine', ticks: TAP, arrow: 180, men: [[-16, 0], [-7, 1, 6]] },
  { name: 'okun önünden koşup geçen yakındaki, kısa', ticks: TAP, arrow: 0, men: [[7, 1.5, 0, 7], [15, 0.5]] },
  { name: 'çapraz arka direk, uzun: yakındaki değil', ticks: 32, arrow: 45, at: [20, -10], men: [[19, 16], [7, 6]] },
  { name: 'ceza yayı, orta: ön taraftaki değil', ticks: HALF, arrow: 45, at: [16, -10], men: [[13, 11], [16, 0]], foes: [[17, 9]] },
  { name: 'tuştan 20° sapan yakın adam, kısa', ticks: TAP, arrow: 0, men: [[7.5, 2.7], [15, 0]], on: 'kb' },
  { name: 'tuştan 20° sapan uzak adam, uzun', ticks: 34, arrow: 45, men: [[25, 11.5], [8, 8]], on: 'kb' },
];
const FOLK = [6, 8, 10], FOES = [6, 7], WAYS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const, TRIES = 10;
const hold = (I: Input, on: boolean) => { const q = I.lob; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on && q.down ? q.t + DT : 0; q.down = on; };
/** somebody alone on the pitch with the ball at his feet, `cast` on their way whatever happens until it has been struck */
function stage(at: readonly [number, number], arrow: number, [sx, sz]: readonly [number, number]) {
  const s = new Sim({ half: 6000, difficulty: 0.76, seed: 11, human: true }, [0.8, 0.8]); s.dir = [sx, -sx]; s.set = null; s.setPhase('play'); s.sinceKick = 1; for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx; q.think = 1e9; }
  const put = (t: number, idx: number, x: number, z: number) => Object.assign(s.ps[t * 11 + idx], { off: false, x: x * sx, z: z * sz, vx: 0, vz: 0, state: 'move', cool: 0 }), angle = (deg: number) => Math.atan2(Math.cos(deg / DEG) * sx, Math.sin(deg / DEG) * sz), p = put(0, 7, ...at); p.face = angle(arrow);
  s.ball.owner = null; s.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); s.ball.lastTeam = 0; s.gain(p); s.now += 1; s.ctrl = p; return { s, p, put, angle };
}
interface Played { to: number; ring: number; got: boolean; /** m/s off the boot, along the turf and up */ pace: number; up: number; /** the way it left, degrees off the arrow, and how far away it came down */ off: number; land: number }
function play(c: Scene, seed: number, m: readonly [number, number], pad: boolean): Played {
  const R = new Rng(seed), at = c.at ?? [-8, 0] as const, { s, p, put, angle } = stage(at, c.arrow, m), I = newInput(), n = c.ticks + R.int(-1, 1), [sx, sz] = m, step = () => R.range(-0.4, 0.4), lean = pad ? R.range(-5, 5) : 0;
  const cast = [...c.men.map((q, i) => [q, put(0, FOLK[i], 0, 0)] as const), ...(c.foes ?? []).map((q, i) => [q, put(1, FOES[i], 0, 0)] as const)].map(([[x, z, vx = 0, vz = 0], q]) => ({ q, x: at[0] + x + step(), z: at[1] + z + step(), vx, vz })), who = (q: Pl | null) => (q ? c.men.findIndex((_, i) => s.ps[FOLK[i]] === q) : -1);
  const go = (i: number) => { for (const { q, x, z, vx, vz } of cast) { const t = i * DT, v = hyp(vx, vz); Object.assign(q, { x: (x + vx * t) * sx, z: (z + vz * t) * sz, vx: vx * sx, vz: vz * sz, wx: v ? (vx * sx) / v : 0, wz: v ? (vz * sz) / v : 0, state: 'move' }); if (v) q.face = Math.atan2(vx * sx, vz * sz); } };
  const guard = () => { for (const i of [1, 4]) put(1, i, 48.5, i === 1 ? -31 : 31).cool = 9; };      // nobody is offside
  const out: Played = { to: -2, ring: -1, got: false, pace: 0, up: 0, off: 0, land: 0 }, emit = s.emit.bind(s); let struck = false, x0 = 0, z0 = 0;
  s.emit = (e) => { if (e.e === 'kick' && e.p === p && !struck) { const b = s.ball; struck = true; x0 = b.x; z0 = b.z; Object.assign(out, { to: who(p.kick?.target ?? null), pace: hyp(b.vx, b.vz), up: b.vy, off: Math.abs(wrap(Math.atan2(b.vx, b.vz) - angle(c.arrow + lean))) * DEG }); } emit(e); };
  for (let i = -8; i < n + 260; i++) {
    const a = angle(c.arrow + lean + (pad ? R.range(-2.5, 2.5) : 0)), push = pad ? 0.9 : 1; I.mx = struck ? 0 : key(Math.sin(a) * push); I.mz = struck ? 0 : key(Math.cos(a) * push); if (!struck) go(i); hold(I, i >= 0 && i < n); s.step(DT, I); guard(); for (const k of BTNS) I[k].pressed = I[k].released = false; s.events.length = 0;
    if (i >= 0 && i < n) out.ring = who(s.aimAt); if (!struck) continue; if (!out.land && s.ball.vy <= 0 && s.ball.y < 0.4) out.land = hyp(s.ball.x - x0, s.ball.z - z0); const first = s.ball.owner ?? (s.ball.last === p ? null : s.ball.last); if (first) { out.got = who(first) === out.to; break; } if (s.phase !== 'play') break;
  }
  return out;
}
const all = (c: Scene, id: number) => (c.on ? [false] : [false, true]).map((pad) => Array.from({ length: TRIES }, (_, t) => WAYS.map((m) => play(c, 1000 * id + t, m, pad))).flat());
console.log('1. SAHNELER  (A ile kastedilen adam; dört ayna yönü, ufak oynamalarla)\n                                                           klavye çubuk  aldı   ayaktan çıkış m/s');
const weak: string[] = [], lost: string[] = [], shot: string[] = []; let ringed = 0, played = 0;
SCENES.forEach((c, id) => {
  const by = all(c, id + 1), rs = by.flat(), hit = by.map((r) => r.filter((o) => o.to === 0).length), got = rs.filter((o) => o.got).length, pace = Math.max(...rs.map((o) => hyp(o.pace, o.up))); console.log(`    ${c.name.padEnd(54)} ${show(hit[0], by[0].length)} ${by[1] ? show(hit[1], by[1].length) : '    -'} ${show(got, rs.length)}   ${pace.toFixed(1)}`);
  played += rs.length; ringed += rs.filter((o) => o.to === o.ring).length; if (hit.some((h, i) => pc(h, by[i].length) < 95)) weak.push(c.name); if (!c.foes && pc(got, rs.length) < 90) lost.push(c.name);
  if (pace > (c.ticks === TAP ? 17 : PASS.HARD) || rs.some((o) => o.up < 5)) shot.push(c.name);      // the softest shot leaves at 20 m/s: a short chip stays well below that, a long ball below the hardest pass, and both of them go up
});
check('her sahnede ve aygıtta en az %95 kastedilen adam', !weak.length, weak.join('; ')); check('rakip yoksa topu o alır', !lost.length, lost.join('; ')); check('top halkadaki adama gider', ringed === played, `${ringed}/${played}`); check('havadan ve mesafesine göre yumuşak, şut gibi değil', !shot.length, shot.join('; '));

// ------------------------------------------------------------------ 2. into the open
console.log('\n2. BOŞ ALAN  (o yönde kimse yok, iki arkadaş arkada)');
{
  const lands: number[] = []; let off = 0, to = 0; for (const [i, ticks] of [TAP, HALF, LONG].entries()) for (const arrow of [0, 45, -45]) { const rs = all({ name: '', ticks, arrow, at: [-14, 0], men: [[-9, 3], [-12, -4]] }, 50 + i).flat(); off = Math.max(off, ...rs.map((o) => o.off)); to += rs.filter((o) => o.to >= 0).length; lands[i] = (lands[i] ?? 0) + rs.reduce((n, o) => n + o.land, 0) / rs.length / 3; }
  check('kimseye değil, okun gösterdiği yere', !to && off < 12, `en çok ${off.toFixed(1)}° sapma`); check('uzun basış daha uzağa', lands[0] + 3 < lands[1] && lands[1] + 3 < lands[2], lands.map((d) => `${d.toFixed(0)} m`).join(', '));
}

// ------------------------------------------------------------------ 3. the ring
console.log('\n3. HALKA  (aynı hizada 7, 15 ve 30 m; tuş basılı tutulur)');
{
  let back = 0, runs = 0; const seen = new Set<string>(); for (const m of WAYS) for (const arrow of [0, 45, 90, 135, 180]) {
    const { s, p, put, angle } = stage([0, 0], arrow, m), a = angle(arrow), mx = key(Math.sin(a)), mz = key(Math.cos(a)), far = [7, 15, 30], men = far.map((D, i) => put(0, FOLK[i], D * Math.cos(arrow / DEG), clamp(D * Math.sin(arrow / DEG), -F.HZ + 1, F.HZ - 1))); let was: Pl | null = null, last = 0; const path: number[] = []; runs++;
    for (let i = 1; i <= 43; i++) { s.now += DT; was = receiver(s, p, mx, mz, 'lob', clamp((i * DT) / 0.72, 0, 1), was); const at = men.indexOf(was!); if (at < last) back++; if (at !== path.at(-1)) path.push(at); last = at; } seen.add(path.map((i) => far[i]).join(' > '));
  }
  check('yalnız yakından uzağa gider ve üçüne de uğrar', !back && seen.size === 1 && seen.has('7 > 15 > 30'), `${runs} yön, ${[...seen].join('; ')}`);
}

// ------------------------------------------------------------------ 4. out of matches
console.log('\n4. MAÇTAN ANLAR  (tuş süresi ±0,03 sn, çubuk ±6° oynar)\n               an  o adam  çok daha uzaktaki  oktan 30° fazla sapan');
{
  interface Row { n: number; hit: number; far: number; off: number } const rows: Record<string, Row> = {}, R = new Rng(9), BANDS = [[5, 7], [7, 9], [9, 14], [14, 20], [20, 45]] as const; let feet = 0;
  for (let g = 0; g < 10; g++) {
    const s = new Sim({ half: 70, difficulty: [0.45, 0.76, 0.95][g % 3], seed: 500 + g, human: false, style: STYLES[g % 5] }, [0.8, 0.8]), I = newInput(); s.setPhase('kickoff');
    for (let i = 0; i < 60 * 300 && s.phase !== 'full' && !s.so; i++) {
      s.step(DT, I); s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); const p = s.ball.owner; if (i % 40 || s.phase !== 'play' || !p?.idx || p.state !== 'move') continue;
      const men = s.mates(p.team).filter((q) => q !== p && q.idx && q.state === 'move' && !s.rules.beyond(q)).map((q) => ({ q, D: hyp(q.x - p.x, q.z - p.z), a: Math.atan2(q.z - p.z, q.x - p.x) }));
      for (const { q, D, a } of men) for (const pad of [false, true]) {
        const band = BANDS.find(([lo, hi]) => D >= lo && D < hi); if (!band) continue; const way = pad ? a + R.range(-6, 6) / DEG : (Math.round(a / (Math.PI / 4)) * Math.PI) / 4; if (Math.abs(wrap(a - way)) > 0.35 || men.some((o) => o.q !== q && Math.abs(wrap(o.a - way)) < 0.45 && Math.abs(Math.log(o.D / D)) < 0.5)) continue;      // clear to everybody: nobody else that way at about the same distance
        if (hyp(q.x + q.vx * 0.8 - p.x, q.z + q.vz * 0.8 - p.z) < 3) { feet++; continue; }      // he comes running at him: up and down on his own feet, nobody means that
        const u = clamp(Math.log(D / 14) / Math.log(40 / 14), 0, 1), charge = clamp((u < 0.05 ? 0.12 : 0.2 + 0.8 * u) + R.range(-0.04, 0.04), 0.03, 1), r = receiver(s, p, key(Math.cos(way)), key(Math.sin(way)), 'lob', charge), o = (rows[`${pad ? 'çubuk ' : 'klavye'} ${String(band[0]).padStart(2)}-${band[1]} m`] ??= { n: 0, hit: 0, far: 0, off: 0 });
        o.n++; if (r === q) o.hit++; else if (r) { if (hyp(r.x - p.x, r.z - p.z) > D * 1.5) o.far++; if (Math.abs(wrap(Math.atan2(r.z - p.z, r.x - p.x) - way)) > 0.5) o.off++; }
      }
    }
  }
  const sum = (on: string) => Object.entries(rows).filter(([k]) => k.startsWith(on)).reduce((a, [, o]) => ({ n: a.n + o.n, hit: a.hit + o.hit, far: a.far + o.far, off: a.off + o.off }), { n: 0, hit: 0, far: 0, off: 0 });
  for (const k of Object.keys(rows).sort()) { const o = rows[k]; console.log(`  ${k.padEnd(14)} ${String(o.n).padStart(4)}   ${show(o.hit, o.n)} ${show(o.far, o.n).padStart(18)} ${show(o.off, o.n).padStart(22)}`); }
  for (const on of ['klavye', 'çubuk']) { const o = sum(on); check(`${on}: en az %95 o adam, en çok %3 çok daha uzaktaki, %1 sapan`, pc(o.hit, o.n) >= 95 && pc(o.far, o.n) <= 3 && pc(o.off, o.n) <= 1, `%${pc(o.hit, o.n).toFixed(1)}, %${pc(o.far, o.n).toFixed(1)}, %${pc(o.off, o.n).toFixed(1)}, ${o.n} an`); }
  console.log(`  sayılmayan: ${feet} an, üstüne koşan adam`); const thin = Object.entries(rows).filter(([, o]) => pc(o.hit, o.n) < 75).map(([k]) => k); check('hiçbir mesafede %75 altına düşmez', !thin.length, thin.join('; '));
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
