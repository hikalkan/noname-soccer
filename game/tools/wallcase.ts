// node tools/wallcase.ts - kaleye vurulan frikik ve vuranın kendi takımı: ok köşesi en kötü vuruşta da değişmez, takım arkadaşı topa atlamaz ve yolundan çekilir, kaçamayana top çarpar, seken top ve orta oynanır
import { Controls } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import type { Ev, Input, Pl } from '../src/game/types.ts';

const DT = 1 / 60, T0 = Date.now(), dice = new Rng(5); Math.random = () => dice.next();
let bad = 0; const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); };

// ------------------------------------------------------------------ keyboard and lens, as in freekick.ts
const on: Record<string, (e: unknown) => void> = {}; Object.assign(globalThis, { addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [] }, configurable: true });
const key = (code: string, down: boolean) => on[down ? 'keydown' : 'keyup']({ code, repeat: false, preventDefault() {} });
function turn(S: Sim, I: Input) {
  const s = S.set; if (!s || S.phase !== 'setpiece' || (!I.mx && !I.mz)) return; const gx = S.goalX(s.team), l = Math.hypot(gx - s.x, s.z); if (l >= 31) return;
  const ux = (gx - s.x) / l, uz = -s.z / l, h = Math.atan2(ux * (7.6 + l * 0.55) + uz * 1.5, uz * (7.6 + l * 0.55) - ux * 1.5), f = -I.mz, r = I.mx; I.mx = Math.sin(h) * f - Math.cos(h) * r; I.mz = Math.cos(h) * f + Math.sin(h) * r;
}
interface Plan { m: number; side: number; seed: number; /** steps the button is held, 0 = the computer takes it */ hold: number; /** the arrow: 1 = right, -1 = left, 0 = none */ way?: number; cross?: boolean; team?: 0 | 1; flip?: boolean; left?: boolean; /** before the strike, right after it, and after every step from then on */ ready?: (S: Sim) => void; struck?: (S: Sim) => void; then?: (S: Sim, n: number) => void }
/** `z` = where it would cross the line if nobody touched it, + = right of the middle; `first` = what happened to it first, `by` = one of his own side who did that; `next` = one of his own has played it after that */
interface Seen { shot: boolean; z: number; first: string; by: Pl | null; next: boolean }
const OWN = ['kick', 'touch', 'trap'], ENDS = ['block', 'save', 'post', 'goal', 'miss', 'infringe', 'offside'];

function kick(p: Plan): Seen {
  const t = p.team ?? 0, S = new Sim({ half: 600, difficulty: 0.76, seed: p.seed, human: true, seats: [0] }, [0.8, 0.8]), C = new Controls(), frame = (n = 1) => { for (; n; n--) { const I = C.poll(DT); turn(S, I); S.events.length = 0; S.step(DT, I); C.used(); } }; if (p.flip) S.dir = [-1, 1]; if (p.left) for (const q of S.mates(t)) q.left = true;
  const d = S.dir[t], gx = S.goalX(t), arrow = p.way ? (p.way > 0 ? 'ArrowRight' : 'ArrowLeft') : '', button = p.cross ? 'KeyA' : 'KeyD'; S.phase = 'play'; S.phaseT = 5; S.time = 100; S.dead('freekick', t, gx - d * Math.sqrt(p.m * p.m - p.side * p.side), p.side * d, 'foul'); while (S.phase !== 'setpiece') frame();
  if (p.hold) { frame(24); if (arrow) key(arrow, true); frame(12); key(button, true); frame(p.hold); key(button, false); } p.ready?.(S);
  const r: Seen = { shot: false, z: 0, first: '', by: null, next: false }, his = (e: Ev) => (OWN.includes(e.e) && 'p' in e && (e.p as Pl).team === t ? (e.p as Pl) : null); let n = -1;
  for (let i = 0; i < 400 && n < 170 && (n < 0 || S.phase === 'play'); i++) {
    frame(); if (n >= 0) { n++; for (const e of S.events) if (!r.first) { r.by = his(e); if (r.by || ENDS.includes(e.e) || OWN.includes(e.e)) r.first = e.e; } else if (his(e)) r.next = true; p.then?.(S, n); }
    else if (S.events.some((e) => e.e === 'kick')) { n = 0; if (arrow) key(arrow, false); const G = S.reach(gx); r.z = G ? G.z * d : 0; r.shot = !!S.ball.shot; p.struck?.(S); }
  }
  return r;
}
const each = <T>(n: number, f: (i: number) => T) => Array.from({ length: n }, (_, i) => f(i));

console.log('\nKÖŞE');
{ // the dice of the strike as bad as they never come
  const worst = (hold: number, miss: number) => [18, 22, 26, 30].flatMap((m) => [-8, 0, 8].flatMap((side) => [1, -1].map((way) => way * kick({ m, side, seed: 40 + m + side, hold, way, flip: side > 0, ready: (S) => { S.rng.gauss = () => miss; } }).z))), clean = [12, 21, 30, 35].flatMap((h) => [-5, 5].flatMap((miss) => worst(h, miss))), wild = [-5, 5].flatMap((miss) => worst(43, miss));
  check('en kötü vuruş bile okun gösterdiği yarıda kalır', clean.every((z) => z > 0), `${clean.length} vuruş, ortaya en yakın ${Math.min(...clean).toFixed(2)} m, en uzağı ${Math.max(...clean).toFixed(1)} m`); check('barı taşıran için söz yok', wild.some((z) => z < 0), `${wild.filter((z) => z < 0).length}/${wild.length} öbür yarıda`);
}

console.log('\nTAKIM ARKADAŞI');
for (const flip of [false, true]) { const r = kick({ m: 22, side: 7, seed: 55, hold: 40, way: 1, flip }); check(`bildirilen vuruş, ${flip ? 'sol' : 'sağ'} kale: kendi adamı kafaya çıkmaz`, r.shot && !r.by, `ilk olay ${r.first}`); }
{
  let loose = 0, asleep = 0; const L = [18, 22, 26, 30].flatMap((m) => [-8, 0, 8].flatMap((side) => [12, 21, 30, 35, 40].flatMap((hold) => [1, 0, -1].flatMap((way) => [2, 13].map((s) => {
    let since = -1, goes = false; return kick({ m, side, hold, way, seed: 300 + s * 7 + m + side * 31, flip: s > 2, left: s < 3, then: (S, n) => { // off the gloves nobody knows for a third of a second where it goes: Rescue.wait
      if (since < 0 && S.events.some((e) => e.e === 'block' || e.e === 'post' || (e.e === 'save' && !e.caught))) { since = n; loose++; } if (since >= 0 && (S.inter[0] || S.ball.owner || S.phase !== 'play')) goes = true; if (since >= 0 && n === since + 36 && !goes) asleep++;
    } });
  }))))), own = L.filter((r) => r.by).length, next = L.filter((r) => r.next).length;
  check('kaleye giden topa kendi adamı dokunmaz', !own, `${L.length} vuruş, dokunan ${own}`); check('barajdan, kaleciden ve direkten seken topa koşar, bazısını alır', loose > 20 && !asleep && next > loose * 0.1, `${loose} seken top, ${next} kez bizde, koşan yok ${asleep}`);
}
{ const L = [18, 22, 25, 27].flatMap((m) => each(12, (s) => kick({ m, side: [-8, 0, 8][s % 3], seed: 800 + s * 3 + m, hold: 0, team: 1, flip: s % 2 > 0 }))); check('rakibin adamları da kendi frikiğine dokunmaz', L.every((r) => r.shot && !r.by), `${L.length} vuruş`); }

/** One of his own is put on the way of the ball, where it will be after `T` seconds or, below 0, so long before it is in the goal. `went` = how far off that spot he is when it comes past, `v` and `after` = pace of the ball, struck and off him; `mine` = the person plays him and holds no arrow, `jerks` = steps in which he changes his mind */
function block(T: number, i: number) {
  const seed = 20 + i, sd = i % 2 ? 1 : -1; let q!: Pl, x = 0, z = 0, at = 0, went = 0, v = 0, after = 0, mine = false, jerks = 0, was = [0, 0]; const r = kick({ m: 24, side: 8 * sd, seed, hold: 12, way: -sd, flip: i % 4 > 1, struck: (S) => {
    S.me.auto = i % 4 > 1; const b = S.ghost(); at = Math.round((T < 0 ? S.reach(S.goalX(0))!.t + T : T) * 60); for (let k = 0; k < at; k++) S.fly(b, DT, false); ({ x, z } = b); q = S.mates(0).find((p) => p.idx > 4 && p !== S.ball.last)!; Object.assign(q, { x, z, vx: 0, vz: 0 }); v = Math.hypot(S.ball.vx, S.ball.vz);
  }, then: (S, n) => { if (S.events.some((e) => e.e === 'touch' && e.p === q)) after = Math.hypot(S.ball.vx, S.ball.vz); if (n <= at) { if (Math.hypot(q.wx - was[0], q.wz - was[1]) > 0.5) jerks++; was = [q.wx, q.wz]; went = Math.hypot(q.x - x, q.z - z); mine = !!S.who(q); } } }); return { r, q, went, v, after, mine, jerks };
}
{ const L = each(12, (i) => block(0.1, i)), mean = (f: (a: (typeof L)[0]) => number) => (L.reduce((s, a) => s + f(a), 0) / L.length).toFixed(0); check('iki adım önünde duran kaçamaz: top ona çarpar ve yavaşlar, kontrol edemez', L.every((a) => a.r.by === a.q && a.r.first === 'touch' && a.after > 1 && a.after < a.v), `${L.length} vuruş, ${mean((a) => a.v)} -> ${mean((a) => a.after)} m/s`); }
{ const L = each(12, (i) => block(-0.15, i)), mine = L.filter((a) => a.mine).length; check('kale önünde duran yolundan çekilir, top geçer', mine > 0 && mine < L.length && L.every((a) => !a.r.by && a.went > 0.7), `${L.length} vuruş, en az ${Math.min(...L.map((a) => a.went)).toFixed(1)} m, ${mine} kez oyuncunun okları bırakılmış adamı`); check('çekilirken titremez', L.every((a) => a.jerks <= 12), `en çok ${Math.max(...L.map((a) => a.jerks))} yön değişimi`); }
{ const L = [[24, 16], [28, -20], [30, 22]].flatMap(([m, side]) => [9, 27].flatMap((hold) => each(6, (s) => kick({ m, side, hold, cross: true, seed: 900 + s * 3, flip: s % 2 > 0 })))), n = L.filter((r) => r.by && r.first === 'kick').length; check('gerçek ortaya eskisi gibi çıkılır', n > L.length * 0.15, `${L.length} ortadan ${n} bizim ilk vuruşumuz`); }

console.log(`\n${bad ? `${bad} HATA` : 'hepsi tamam'}, ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exit(bad ? 1 : 0);
