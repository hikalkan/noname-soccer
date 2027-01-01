// node tools/idleduel.ts [duels per corner, 6] - somebody stands on the ball and has let go of everything: can the other person get it off him?
// The real keyboard and the real pad (Controls), the real match (Sim), no button of the one read by the other. P1 on the keyboard stands still and P2 comes with the pad, then the other way round.
// 1. every way to go for it, from in front, from both sides and from behind, both ways of play: how long until the other one has it
// 2. what has to stay: he is not robbed at the first touch, somebody who uses his arrows keeps it longer, nobody reaches through a body or from afar
// 3. the computer against somebody who stands still, on every level, and two people with all their men on the pitch
// Nothing of what is measured here is asked of the game, so the file runs on older versions as well. The exit code is 1 when a limit is broken
import { Controls } from '../src/core/input.ts';
import { Sim } from '../src/game/sim.ts';
import type { Pl } from '../src/game/types.ts';

const N = +(process.argv[2] ?? 6), DT = 1 / 60, LIMIT = 14, LONG = 10, hyp = Math.hypot, started = Date.now(); let broken = 0;
const check = (what: string, ok: boolean, value: string) => { if (!ok) broken++; console.log(`${ok ? '  ok  ' : ' HATA '} ${what.padEnd(64)} ${value}`); };
const pc = (x: number) => `%${Math.round(100 * x)}`, sec = (x: number) => (x < LIMIT ? `${x.toFixed(1)} s` : `${LIMIT}+ s`), share = <T>(a: T[], f: (x: T) => boolean) => a.filter(f).length / (a.length || 1), at = (a: number[], q: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] ?? 0;

// ------------------------------------------------------------------ the browser as far as the controls know it
const on: Record<string, (e: unknown) => void> = {}, pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
Object.assign(globalThis, { addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [pad] }, configurable: true });
/** what somebody does with his hands: an arrow or the stick, and one of the two buttons that go for the ball */
interface Hold { x: number; z: number; act?: 'tackle' | 'slide' | ''; sprint?: boolean; /** the stick only goes the eight ways of the keys */ eight?: boolean }
const REST: Hold = { x: 0, z: 0 };
class Devices {
  C = new Controls(); private keys = new Set<string>();
  constructor() { this.C.people = 2; this.set(1, REST); this.C.poll(DT); this.C.locked = true; this.C.poll(DT); this.C.used(); }
  /** seat 0 has the keyboard with its eight directions, seat 1 the pad */
  set(seat: number, h: Hold) {
    if (seat && h.eight) { const l = hyp(h.x, h.z), a = Math.round(Math.atan2(h.z, h.x) / (Math.PI / 4)) * (Math.PI / 4); h = { ...h, x: l > 0.2 ? Math.cos(a) : 0, z: l > 0.2 ? Math.sin(a) : 0 }; }
    if (seat) { pad.axes[0] = h.x; pad.axes[1] = h.z; const press = (i: number, d: boolean) => { pad.buttons[i].pressed = d; pad.buttons[i].value = +d; }; press(0, h.act === 'tackle'); press(1, h.act === 'slide'); press(5, !!h.sprint); return; }
    const want = new Set<string>(), l = hyp(h.x, h.z); if (l > 0.2) { if (Math.abs(h.x) / l > 0.383) want.add(h.x > 0 ? 'ArrowRight' : 'ArrowLeft'); if (Math.abs(h.z) / l > 0.383) want.add(h.z > 0 ? 'ArrowDown' : 'ArrowUp'); } if (h.act) want.add(h.act === 'tackle' ? 'KeyD' : 'KeyA'); if (h.sprint) want.add('KeyE');
    for (const [now, then, e] of [[want, this.keys, 'keydown'], [this.keys, want, 'keyup']] as const) for (const code of now) if (!then.has(code)) on[e]({ code, repeat: false, preventDefault() {} }); this.keys = want;
  }
  step(s: Sim) { this.C.poll(DT); s.step(DT, this.C.seats.map((q) => q.I)); this.C.used(); }
}

// ------------------------------------------------------------------ two people
/** what he sees is a fifth of a second old */
interface Seen { me: [number, number]; man: [number, number]; ball: [number, number] }
type Hand = (v: Seen, t: number) => Hold;
const LATE = 12, way = (a: readonly number[], b: readonly number[]) => { const x = b[0] - a[0], z = b[1] - a[1], l = hyp(x, z); return { x: x / (l || 1), z: z / (l || 1), l }; };
/** taps when `near`, and then not again for `rest` steps */
function taps(act: 'tackle' | 'slide', near: number, rest: number, go: (v: Seen) => Hold, clear: (v: Seen) => boolean = () => true): () => Hand { return () => { let next = 0, up = -1; return (v, t) => { if (t >= next && way(v.me, v.ball).l < near && clear(v)) { up = t + 5; next = t + rest; } return { ...go(v), act: t < up ? act : '' }; }; }; }
const straight = (v: Seen): Hold => { const w = way(v.me, v.man); return { x: w.x, z: w.z, sprint: w.l > 3 }; };
/** past the man and to the ball: as long as that one is in between he goes round him, on the side the ball is nearer to */
const past = (v: Seen) => { const b = way(v.me, v.ball), m = way(v.me, v.man); return { b, m, side: b.x * m.z - b.z * m.x, front: m.x * b.x + m.z * b.z, shut: b.l > m.l * 0.9 && b.x * m.x + b.z * m.z > 0.8 }; };
const round = (): ((v: Seen) => Hold) => { let turn = 0; return (v) => { const { b, m, side, shut } = past(v); if (way(v.man, v.ball).l > 1.2) return { ...b, sprint: true }; if (!shut || m.l > 2) { turn = 0; return { ...(m.l > 2 ? m : b), sprint: false }; } turn ||= side > 0 ? -1 : 1; const k = m.l < 1.15 ? -0.15 : 0.35, x = -m.z * turn + m.x * k, z = m.x * turn + m.z * k, l = hyp(x, z); return { x: x / l, z: z / l }; }; };
const HANDS: Record<string, () => Hand> = {
  'kısa müdahale, üstüne giderek': taps('tackle', 1.9, 42, straight), 'basılı pres, yönle': () => (v) => ({ ...straight(v), act: 'tackle' }), 'basılı pres, yönsüz': () => () => ({ ...REST, act: 'tackle' }), 'dolanıp kayma': () => taps('slide', 1.6, 90, round(), (v) => !past(v).shut)(),
  'dolanıp kısa müdahale': () => taps('tackle', 1.35, 42, round(), (v) => !past(v).shut)(), 'dolanan, düğmesiz': () => { const go = round(); return (v) => go(v); }, 'düz yürüyen, düğmesiz': () => straight,
};
const BUTTONS = Object.keys(HANDS).filter((k) => !k.includes('düğmesiz'));
type Keeps = 'durur' | 'kaçırır';
interface Plot { /** seat of the one who has the ball */ seat: 0 | 1; flip: boolean; /** where the other one comes from, seen from him: 0 = in front, + = his left */ from: number; seed: number; hand: () => Hand; keeps?: Keeps; all?: boolean }
interface End { /** seconds until the other side has it */ t: number; /** from the first moment he was within reach of it */ since: number; foul: boolean; /** the ball lay behind the body when it was taken */ through: boolean; reach: number; jump: number; /** share of the time the body was between them: in the first second and from the third on */ hid: [number, number]; plot: Plot }
const FROM = [0, 90, -90, 180].map((d) => (d * Math.PI) / 180), dev = new Devices();
/** the body of the one who has it is in the way of the straight line to the ball */
const inWay = (p: Pl, o: Pl, b: { x: number; z: number }) => { const x = b.x - p.x, z = b.z - p.z, l = x * x + z * z || 1, dx = o.x - p.x, dz = o.z - p.z, t = (dx * x + dz * z) / l; return t > 0 && t < 0.85 && Math.abs(dx * z - dz * x) / Math.sqrt(l) < 0.25; };
/** the ball changes sides, `more` looks on */
function watch(s: Sim, a: Pl, foe: () => Pl, before: (k: number) => void, plot: Plot): End {
  const r: End = { t: LIMIT, since: LIMIT, foul: false, through: false, reach: 0, jump: 0, hid: [0, 0], plot }, seen = [0, 0]; let first = -1, held = true;
  for (let k = 0; k < LIMIT * 60; k++) {
    before(k); const b = s.ball, x = b.x, z = b.z, q = foe(), shut = inWay(q, a, b), near = hyp(q.x - a.x, q.z - a.z) < 1.5; if (near && first < 0) first = k;
    if (near && held) { const i = k - first < 60 ? 0 : k - first > 180 ? 1 : -1; if (i >= 0) { seen[i]++; if (shut) r.hid[i]++; } }
    dev.step(s); const E = s.events.splice(0); if (E.some((e) => e.e === 'foul')) { r.foul = true; r.t = k / 60; break; } if (s.phase !== 'play') { r.t = k / 60; break; }
    r.jump = Math.max(r.jump, hyp(b.x - x, b.z - z) / DT); if (held && b.owner !== a) { held = false; r.through = shut; const w = b.owner ?? b.last ?? q; r.reach = hyp(x - w.x, z - w.z); } if (b.owner && b.owner.team !== a.team) { r.t = k / 60; break; } if (!held && b.owner === a) held = true;
  } r.since = r.t < LIMIT ? Math.max(0, r.t - Math.max(0, first) / 60) : LIMIT; r.hid = r.hid.map((n, i) => n / (seen[i] || 1)) as [number, number]; return r;
}
function duel(o: Plot): End {
  const s = new Sim({ half: 600, difficulty: 0.76, seed: o.seed, human: true, seats: [0, 1] }, [0.8, 0.8]), P = s.people.all; if (o.flip) s.dir = [-1, 1]; if (o.all) s.placeKickoff(o.seat); s.phase = 'play'; s.set = null;
  const two = [s.ps[7], s.ps[18]], a = two[o.seat], b = two[1 - o.seat], d = s.dir[a.team], face = (Math.PI / 2) * d, w = face + o.from; for (const p of s.ps) { if (!o.all) { s.resetPl(p); p.off = !two.includes(p); } }
  P.forEach((c, i) => { c.man = two[i]; }); Object.assign(a, { x: -6 * d, z: (o.seed % 5) * 2 - 4, vx: 0, vz: 0, face }); Object.assign(b, { x: a.x + Math.sin(w) * 4, z: a.z + Math.cos(w) * 4, vx: 0, vz: 0, face: w + Math.PI }); s.putBall(a.x + 0.4 * d, a.z); s.gain(a); a.ownT = 1; s.sinceKick = 3; s.events.length = 0;
  const hand = o.hand(), past: Seen[] = [], foe = () => P[1 - o.seat].man;
  const r = watch(s, a, foe, (k) => {
    const q = foe(), man = P[o.seat].man; past.push({ me: [q.x, q.z], man: [man.x, man.z], ball: [s.ball.x, s.ball.z] }); const v = past[Math.max(0, past.length - 1 - LATE)]; if (k % 4 === 0) dev.set(1 - o.seat, hand(v, k));
    // somebody who plays: when the other one is on him he turns away from him with the arrows for a third of a second, and stands again
    if (o.keeps === 'kaçırır') { const m = way(v.me, v.man); dev.set(o.seat, m.l < 1.6 && k % 48 < 20 ? { x: m.x, z: m.z } : REST); }
  }, o); dev.set(0, REST); dev.set(1, REST); dev.C.poll(DT); dev.C.used(); return r;
}
const grid = (hand: () => Hand, more: Partial<Plot> = {}, seeds = N) => ([0, 1] as const).flatMap((seat) => [false, true].flatMap((flip) => FROM.flatMap((from) => Array.from({ length: seeds }, (_, i) => duel({ seat, flip, from, hand, seed: 4100 + i * 37 + seat * 5 + +flip * 11 + Math.round(from * 7), ...more })))));
const line = (a: End[]) => `alınan ${pc(share(a, (r) => r.t < LIMIT && !r.foul))}, ortanca ${sec(at(a.map((r) => r.t), 0.5))}, onda dokuzu ${sec(at(a.map((r) => r.t), 0.9))}, ${LONG} s'den uzun ${pc(share(a, (r) => r.t >= LONG))}, faul ${pc(share(a, (r) => r.foul))}`;

console.log(`1. Duran top sahibi (${N * 16}'şar mücadele, en çok ${LIMIT} s)`);
const all: Record<string, End[]> = {}; for (const [name, hand] of Object.entries(HANDS)) { all[name] = grid(hand); console.log(`       ${name.padEnd(30)} ${line(all[name])}`); }
const pressed = BUTTONS.flatMap((k) => all[k]), every = Object.values(all).flat(), idle = every.filter((r) => r.t < LIMIT && !r.foul);
FROM.forEach((f, i) => console.log(`       ${['önden', 'solundan', 'sağından', 'arkadan'][i].padEnd(30)} ${line(pressed.filter((r) => r.plot.from === f))}`));
console.log(`       gövde topla rakibin arasında: ilk saniye ${pc(every.reduce((n, r) => n + r.hid[0], 0) / every.length)}, üçüncü saniyeden sonra ${pc(every.filter((r) => r.since > 3.5).reduce((n, r, _, A) => n + r.hid[1] / A.length, 0))}`);
for (const k of BUTTONS) check(`${k}: ${LONG} s'den uzun bekletmez`, share(all[k], (r) => r.t >= LONG) <= 0.03, pc(share(all[k], (r) => r.t >= LONG)));
check('dolanıp topa varan düğmesiz de alır', share(all['dolanan, düğmesiz'], (r) => r.t >= LONG) <= 0.06, pc(share(all['dolanan, düğmesiz'], (r) => r.t >= LONG)));
check('düğmeyle ortanca 1 ile 5 s arasında', at(pressed.map((r) => r.since), 0.5) >= 1 && at(pressed.map((r) => r.since), 0.5) <= 5, sec(at(pressed.map((r) => r.since), 0.5)));
{ // a stick finds the way round a man a little better than eight keys: what the rules do with the two of them shows when it only goes those eight ways as well
  const eight = BUTTONS.flatMap((k) => grid(() => { const f = HANDS[k](); return (v, t) => ({ ...f(v, t), eight: true }); })), half = (a: End[]) => [0, 1].map((n) => share(a.filter((r) => r.plot.seat === n), (r) => r.t < 5)), side = half(eight), free = half(pressed); console.log(`       serbest çubuk: P1 klavye durur ${pc(free[0])}, P2 kumanda durur ${pc(free[1])}`);
  const ends = [false, true].map((f) => share(pressed.filter((r) => r.plot.flip === f), (r) => r.t < 5)), tol = 0.08 + 0.7 / Math.sqrt(pressed.length);
  check('aynı sekiz yönle cihazlar yer değişince benzer (5 s içinde)', Math.abs(side[0] - side[1]) < tol, `P1 klavye durur ${pc(side[0])}, P2 kumanda durur ${pc(side[1])}`); check('iki hücum yönü benzer', Math.abs(ends[0] - ends[1]) < tol, ends.map(pc).join(' / ')); }

console.log('\n2. Olması ve olmaması gerekenler');
{ const early = share(all['kısa müdahale, üstüne giderek'].concat(all['basılı pres, yönle']), (r) => r.since < 0.5); check('ilk temasta hemen kaptırmaz (0.5 s)', early < 0.35, pc(early)); }
{ const lost = (a: End[]) => share(a, (r) => r.t < 4), H = ['kısa müdahale, üstüne giderek', 'basılı pres, yönle', 'dolanıp kısa müdahale'], still = lost(H.flatMap((k) => all[k])), plays = lost(H.flatMap((k) => grid(HANDS[k], { keeps: 'kaçırır' }))); check('okla doğru anda dönen durandan iyi saklar (4 s içinde kayıp)', plays < still - 0.1, `duran ${pc(still)}, dönen ${pc(plays)}`); }
{ const through = share(idle, (r) => r.through), far = Math.max(...every.map((r) => r.reach)), jump = Math.max(...every.map((r) => r.jump)); check('top nadiren gövdenin arkasından alınır', through < 0.25, pc(through)); check('uzaktan çekilmez, top ışınlanmaz', far < 1.75 && jump < 20, `en uzak ${far.toFixed(2)} m, top en çok ${jump.toFixed(0)} m/s`); }
{ const fouls = share(pressed, (r) => r.foul); check('duran adama müdahale çoğunlukla faul değildir', fouls < 0.3, pc(fouls)); }

console.log('\n3. Bilgisayar ve tam kadro');
for (const [name, difficulty] of [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]] as const) {
  const a = Array.from({ length: N * 8 }, (_, i) => {
    const s = new Sim({ half: 600, difficulty, seed: 8200 + i * 13, human: true }, [0.8, 0.8]), o = s.ps[7], q = s.ps[18], from = FROM[i % 4], d = i % 8 < 4 ? 1 : -1; s.dir = [d, -d]; s.phase = 'play'; s.set = null; for (const p of s.ps) { s.resetPl(p); p.off = p !== o && p !== q; } s.ctrl = o;
    Object.assign(o, { x: -6 * d, z: 0, face: (Math.PI / 2) * d }); const w = o.face + from; Object.assign(q, { x: o.x + Math.sin(w) * 5, z: Math.cos(w) * 5, face: w + Math.PI }); s.putBall(o.x + 0.4 * d, 0); s.gain(o); o.ownT = 1; s.sinceKick = 3; s.events.length = 0;
    return watch(s, o, () => q, () => {}, { seat: 0, flip: d < 0, from, seed: i, hand: () => straight });
  }); console.log(`       ${name.padEnd(30)} ${line(a)}`); check(`${name}: bilgisayara karşı durmak sonsuz koruma değil`, share(a, (r) => r.t >= LONG) <= (difficulty < 0.5 ? 0.35 : 0.1), pc(share(a, (r) => r.t >= LONG)));
}
{ const a = grid(HANDS['basılı pres, yönle'], { all: true }, Math.max(1, Math.round(N / 2))); console.log(`       ${'iki kişi, 22 oyuncu'.padEnd(30)} ${line(a)}`); check('22 oyuncuyla da basılı pres topu alır', share(a, (r) => r.t >= LONG) <= 0.03, pc(share(a, (r) => r.t >= LONG))); }
console.log(`\n${broken ? `${broken} sınır aşıldı` : 'hepsi sınırların içinde'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); if (broken) process.exit(1);
