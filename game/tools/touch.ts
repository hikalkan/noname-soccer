// node tools/touch.ts [matches] - what a person's pass button and his first touch do, measured through the buttons alone
// 1. weight: how long the button is held against who gets the ball, how fast it leaves and arrives, how far it rolls; the ring shows who it is
// 2. directions, rivals in the way, runners, restarts, the keeper, two people
// 3. the first touch: pace of the pass, way of the arrow, early or late, running, turning right round, a rival at hand, a button that is waiting
// 4. whole matches of somebody who presses everything
// Every limit is checked; the exit code is 1 when one of them is broken.
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { course, receiver } from '../src/game/passing.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input, type KickKind, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, MATCHES = +(process.argv[2] ?? 12), hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);
const n1 = (x: number, w = 6) => x.toFixed(1).padStart(w), n2 = (x: number, w = 6) => x.toFixed(2).padStart(w), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), part = (a: number[], u: number) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0;
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** an arrow `deg` degrees off the way to the goal on the right, as the keyboard has it when `deg` is a multiple of 45 */
const arrow = (I: Input, deg: number | null, m = 1) => { I.mx = deg === null ? 0 : Math.cos(deg / DEG) * m; I.mz = deg === null ? 0 : Math.sin(deg / DEG) * m; };

interface Kick { kind: KickKind; p: Pl; to: Pl | null; v: number; way: number; hips: number; heel: boolean; t: number }
/** open play on an empty pitch: everybody out of the way until he is put somewhere. Our side attacks to the right */
class Pitch {
  s: Sim; I: Input[]; kicks: Kick[] = []; t = 0; private used = new Set<Pl>();
  constructor(seats: readonly Side[] = [0], seed = 11) {
    const s = (this.s = new Sim({ half: 6000, difficulty: 0.76, seed, human: true, seats }, [0.8, 0.8])); s.dir = [1, -1]; s.set = null; s.setPhase('play'); this.I = seats.map(() => newInput());
    for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx; q.x = q.team ? 49 : -49; q.z = 0; q.think = 1e9; } s.sinceKick = 1; this.guard();
  }
  /** two of either side at their own corner flags, nothing to do with it: nobody is offside */
  private guard() { for (const t of [0, 1]) for (const i of [1, 4]) { const q = this.s.ps[t * 11 + i]; if (!this.used.has(q)) Object.assign(q, { off: false, x: t ? 48.5 : -48.5, z: i === 1 ? -31 : 31, vx: 0, vz: 0, state: 'move', cool: 9 }); } }
  /** man `idx` of side `t` stands at (x, z) and looks `deg` degrees off the way to the right */
  put(t: Side, idx: number, x: number, z: number, deg = 0) { const p = this.s.ps[t * 11 + idx]; p.off = false; this.used.add(p); Object.assign(p, { x, z, vx: 0, vz: 0, face: Math.PI / 2 - deg / DEG, cool: 0 }); return p; }
  ball(p: Pl) { const s = this.s; s.ball.owner = null; s.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); s.ball.lastTeam = p.team; s.gain(p); s.now += 1; }
  /** it comes to him from `deg` degrees with `v` m/s when it is there; `from` metres away */
  pass(p: Pl, deg: number, v: number, from = 11, y = 0) {
    const s = this.s, b = s.ball, x = Math.cos(deg / DEG), z = Math.sin(deg / DEG), v0 = Math.sqrt(v * v + 2 * s.fric() * from); s.putBall(p.x + x * from, p.z + z * from); Object.assign(b, { vx: -x * v0, vz: -z * v0, lastTeam: p.team, target: p }); s.sinceKick = 0; s.now += 1;
    if (y) { const T = from / v; b.vx = -x * v; b.vz = -z * v; b.y = 0.6; b.vy = (y - 0.6) / T + 0.5 * 11.5 * T; }
  }
  step(): Ev[] {
    const s = this.s; s.step(DT, this.I); this.guard(); this.t += DT; for (const I of this.I) for (const k of BTNS) I[k].pressed = I[k].released = false; const E = s.events.splice(0), b = s.ball;
    for (const e of E) if (e.e === 'kick') this.kicks.push({ kind: e.kind, p: e.p, to: b.target, v: hyp(b.vx, b.vz), way: Math.atan2(b.vz, b.vx) * DEG, hips: Math.abs(wrap(Math.atan2(b.vx, b.vz) - e.p.face)) * DEG, heel: !!e.p.kick?.heel, t: this.t });
    return E;
  }
}
/** nobody but him decides anything: his team-mates stay where they are, or run on when `run` is given */
const still = (P: Pitch, men: Pl[], vx = 0) => { for (const q of men) { if (P.s.ball.target === q || P.s.ball.owner === q) continue; q.state = 'move'; q.vx = vx; q.vz = 0; q.wx = Math.sign(vx); q.wz = 0; } };
/** hold button `k` for `ticks` steps with the arrow at `deg`, and go on until the ball has been struck and somebody has it, or it lies still */
function press(P: Pitch, k: BtnName, ticks: number, deg: number | null, men: Pl[] = [], o: { vx?: number; pad?: boolean; run?: boolean; m?: number } = {}) {
  const { s } = P, I = P.I[0], p = s.ctrl; let ring: Pl | null = null, seen: Pl | null = null, x = 0, z = 0; I.holdThrough = !!o.pad; const n = P.kicks.length, t0 = P.t;
  for (let i = 0; i < 400; i++) {
    arrow(I, P.kicks.length > n ? null : deg, o.m); I.sprint = !!o.run; hold(I, k, i < ticks); if (i === ticks) ring = s.me.aimAt; still(P, men, o.vx); P.step(); if (i === ticks) seen = s.me.aimAt; const K = P.kicks[n], b = s.ball;
    if (K && !x) { x = p.x; z = p.z; } if (K && (b.owner || hyp(b.vx, b.vz) < 0.2)) return { K, ring, seen, by: b.owner, wait: K.t - t0 - ticks * DT, air: P.t - K.t, roll: hyp(b.x - x, b.z - z), end: [b.x, b.z] as const, arrive: arrive(P) };
  }
  return { K: P.kicks[n] as Kick | undefined, ring, seen, by: null, wait: 9, air: 9, roll: 0, end: [0, 0] as const, arrive: 0 };
}
const lastPace = new WeakMap<Pitch, number>(), arrive = (P: Pitch) => lastPace.get(P) ?? 0;
{ const step = Pitch.prototype.step; Pitch.prototype.step = function (this: Pitch) { const b = this.s.ball, v = hyp(b.vx, b.vz), free = !b.owner, E = step.call(this); if (free && !b.owner) lastPace.set(this, hyp(b.vx, b.vz)); else if (free) lastPace.set(this, v); return E; }; }
const HOLD = [2, 5, 8, 12, 16, 20, 24, 28, 33, 45], who = (p: Pl | null | undefined) => (p ? String(p.idx) : '-');

// ------------------------------------------------------------------
head('1. PASIN GÜCÜ  (tuşa basma süresi; hedefler aynı çizgide 8, 18 ve 30 m)');
{
  const line = (k: BtnName, ticks: number, gaps: number[], pad = false) => { const P = new Pitch(), p = P.put(0, 7, -20, 0), men = gaps.map((g, i) => P.put(0, [6, 8, 10][i], -20 + g, i === 1 ? 0.8 : 0, 180)); P.ball(p); P.s.ctrl = p; return { P, r: press(P, k, ticks, 0, men, { pad }), men }; };
  console.log('  basma s  pas: kime   m/s  varış  aldı | ara pas: kime  m/s | havadan: kime  m/s | tek hedef 14 m: m/s  varış  süre | boşa: yuvarlanır m');
  const far: number[] = [], v14: number[] = [], roll: number[] = [], got: boolean[] = [], same: boolean[] = [], odd: string[] = [], lob: number[] = [], through: number[] = [], sooner: number[] = [];
  for (const n of HOLD) {
    const a = line('pass', n, [8, 18, 30]), w = line('through', n, [8, 18, 30]), l = line('lob', n, [14, 24, 38]), one = line('pass', n, [14]), none = line('pass', n, []), D = (q: { r: { K?: Kick }; men: Pl[] }) => (q.r.K?.to ? [6, 8, 10].indexOf(q.r.K.to.idx) : -1);
    console.log(`  ${n2(n * DT, 7)}  ${who(a.r.K?.to).padStart(9)} ${n1(a.r.K?.v ?? 0)} ${n1(a.r.arrive)} ${who(a.r.by).padStart(5)} | ${who(w.r.K?.to).padStart(13)} ${n1(w.r.K?.v ?? 0, 4)} | ${who(l.r.K?.to).padStart(13)} ${n1(l.r.K?.v ?? 0, 4)} | ${n1(one.r.K?.v ?? 0, 19)} ${n1(one.r.arrive)} ${n2(one.r.air)} | ${n1(none.r.roll, 10)}`);
    far.push(D(a)); through.push(D(w)); lob.push(D(l)); v14.push(one.r.K?.v ?? 0); sooner.push(one.r.air); roll.push(none.r.roll); for (const q of [a, w, l, one]) { got.push(q.r.by === q.r.K?.to); same.push(q.r.ring === q.r.K?.to && q.r.seen === q.r.K?.to); if (!same.at(-1)) odd.push(`${q.r.K?.kind} ${n} adım: ${who(q.r.ring)} ${who(q.r.seen)} -> ${who(q.r.K?.to)}`); }
  }
  const up = (a: number[], e = 0) => a.every((x, i) => !i || x >= a[i - 1] - e);
  check('kısa vuruş en yakına, uzun basış aynı çizgide hep daha uzağa', far[0] === 0 && far[1] === 0 && far.at(-1) === 2 && new Set(far).size === 3 && up(far), far.join(' ')); check('ara pas ve havadan top da uzar', up(through) && up(lob) && through[0] === 0 && lob[0] === 0 && through.at(-1)! > 0 && lob.at(-1) === 2, `${through.join(' ')} / ${lob.join(' ')}`);
  check('aynı adama uzun basış daha sert gider, atlamadan', up(v14, 0.35) && v14.at(-1)! - v14[1] > 3 && v14.slice(1).every((v, i) => v - v14[i] < 1.6) && sooner.at(-1)! < sooner[1], `${v14[1].toFixed(1)} -> ${v14.at(-1)!.toFixed(1)} m/s, ${sooner[1].toFixed(2)} -> ${sooner.at(-1)!.toFixed(2)} s`);
  check('kimse yokken menzil güçle büyür', up(roll, 0.6) && roll.at(-1)! > 2 * roll[1], `${roll[1].toFixed(0)} -> ${roll.at(-1)!.toFixed(0)} m`); check('top halkadaki adama gider ve onu o alır, aradaki arkadaşı bırakır', got.every(Boolean) && same.every(Boolean), `${got.filter(Boolean).length}/${got.length} aldı, ${same.filter(Boolean).length}/${same.length} halka ${odd.join(', ')}`);
}

head('2. YÖN, RAKİP, KOŞU, DURAN TOP, İKİ KİŞİ');
{ // eight arrows, eight men around him, one ring of them near and one far
  let right = 0, got = 0, n = 0, late = 0, slow = 0, odd = 0; const waits: Record<string, number[]> = {};
  for (const ticks of [3, 6, 33]) for (const face of [0, 90, 180, 270]) for (let w = 0; w < 8; w++) {
    const P = new Pitch(), p = P.put(0, 7, 0, 0, face), men = Array.from({ length: 8 }, (_, i) => P.put(0, i + (i < 6 ? 1 : 2), Math.cos((i * 45) / DEG) * 10, Math.sin((i * 45) / DEG) * 10, i * 45 + 180)); P.ball(p); P.s.ctrl = p; const r = press(P, 'pass', ticks, w * 45, men), K = r.K; n++; if (!K) continue;
    if (K.to === men[w]) right++; if (r.by === men[w]) got++; const off = Math.abs(wrap((w * 45 - face) / DEG)) * DEG; (waits[Math.round(off)] ??= []).push(r.wait); if (r.wait > 0.45) late++; if (K.hips > 75 && !K.heel) odd++; if (K.heel && K.v > 11.01) slow++;
  }
  check('sekiz yönün hepsinde ok kimi gösterirse o', right === n && got === n, `${right}/${n} hedef, ${got}/${n} aldı`); check('kalça dönmeden sert pas yok, topuk zayıf, beklenen süre kısa', odd === 0 && slow === 0 && late === 0, Object.entries(waits).map(([k, a]) => `${k}°: ${mean(a).toFixed(2)} s`).join(', '));
}
{ // a rival in the line to the only man that way, another one free beside him
  let foe = 0, n = 0, over = 0, safe = 0; const R = new Rng(5);
  for (let i = 0; i < 160; i++) {
    const P = new Pitch([0], 20 + i), p = P.put(0, 7, -10, 0), D = R.range(8, 26), a = R.range(-0.25, 0.25), men = [P.put(0, 9, -10 + Math.cos(a) * D, Math.sin(a) * D, 180), P.put(0, 8, -10 + Math.cos(0.75) * D * 0.9, Math.sin(0.75) * D * 0.9, 180)], u = R.range(0.35, 0.75), q = P.put(1, 6, -10 + Math.cos(a) * D * u, Math.sin(a) * D * u, 180); q.cool = 0; P.ball(p); P.s.ctrl = p;
    const r = press(P, 'pass', i % 2 ? 5 : 26, 0, men); n++; if (r.by?.team) foe++; if (r.K?.to === men[1]) safe++; else if (r.K && r.by === men[0]) over++;
  }
  check('rakip çizgideyse pas ona verilmez', foe < n * 0.12, `${n} pasta ${foe} rakibe, ${safe} yandaki boş adama, ${over} aradan ya da üstünden`);
}
{ // a man on the shoulder of the last defender: held, the ball goes behind the line into his run, whatever it is held on
  const run = (k: BtnName, ticks: number, pad: boolean, m = 1) => { const P = new Pitch([0], 3), p = P.put(0, 7, 0, 0), q = P.put(0, 9, 17.5 - (ticks / 60 + 0.12) * 5, 4); P.put(1, 2, 18, -7, 180); P.put(1, 3, 18.5, 11, 180); q.vx = 5; P.ball(p); P.s.ctrl = p; const r = press(P, k, ticks, 0, [q], { vx: 5, pad, m }); return { r, q, behind: r.end[0] - 18 }; };      // level with the last man when the ball is struck
  const tap = run('pass', 5, false), S = run('pass', 28, false), W = run('through', 28, false), A = run('pass', 28, true), soft = run('pass', 28, true, 0.55); for (const [name, x] of [['S / A kısa', tap], ['S uzun', S], ['W uzun', W], ['A uzun (pad)', A], ['A uzun, yarım çubuk', soft]] as const) console.log(`  ${name.padEnd(22)} ${x.r.K?.kind ?? '-'} -> ${who(x.r.K?.to)}, aldığı yer savunma çizgisinin ${n1(x.behind, 5)} m ötesi, ${n1(x.r.K?.v ?? 0, 5)} m/s, alan ${who(x.r.by)}`);
  check('basılı tutunca savunma arkasına, klavyede de kumandada da', [S, W, A, soft].every((x) => x.r.by === x.q && x.behind > tap.behind + 1.5), [tap, S, W, A, soft].map((x) => x.behind.toFixed(1)).join(' / ')); check('kumandada A uzun = ara pas, S uzun = pas', A.r.K?.kind === 'through' && S.r.K?.kind === 'pass' && W.r.K?.kind === 'through');
}
{ // the legs stay free while the button is down
  const go = (on: boolean) => { const P = new Pitch(), p = P.put(0, 7, -30, 0); P.put(0, 9, 10, 0, 180); P.ball(p); P.s.ctrl = p; const I = P.I[0]; for (let i = 0; i < 64; i++) { arrow(I, i < 34 ? 0 : 90); I.sprint = true; hold(I, 'pass', on && i >= 12); P.step(); } return [p.x, p.z, hyp(p.vx, p.vz)]; }, a = go(true), b = go(false);
  check('pas tuşu basılıyken koşar ve döner', hyp(a[0] - b[0], a[1] - b[1]) < 0.35 && a[2] > 0.95 * b[2], `${hyp(a[0] - b[0], a[1] - b[1]).toFixed(2)} m fark, ${a[2].toFixed(1)} m/s`);
}
{ // restarts and the keeper: the ring names the man, a longer press one further away
  const from = (kind: 'throwin' | 'freekick' | 'goalkick' | 'corner' | 'kickoff', ticks: number, deg: number, k: BtnName = 'pass') => {
    const s = new Sim({ half: 6000, difficulty: 0.76, seed: 8, human: true }, [0.8, 0.8]), I = newInput(); let ring: Pl | null = null, done: { to: Pl | null; v: number } | null = null; if (kind === 'kickoff') { s.placeKickoff(0); s.setPhase('kickoff'); } else { s.setPhase('play'); s.set = null; s.dead(kind, 0, kind === 'goalkick' ? -44.5 : kind === 'corner' ? 49.65 : -20, kind === 'throwin' ? F.HZ : kind === 'corner' ? -31.65 : kind === 'goalkick' ? 3.6 : 6); if (s.dir[0] < 0) throw Error('dir'); }
    let on = 0; for (let i = 0; i < 700 && !done; i++) { const ready = s.set?.ready && (s.phase === 'setpiece' || s.phase === 'kickoff'); if (ready) on++; arrow(I, deg); hold(I, k, on > 40 && on <= 40 + ticks); if (on === 40 + ticks + 1) ring = s.aimAt; s.step(DT, I); for (const e of s.events.splice(0)) if (e.e === 'kick') done = { to: s.ball.target, v: hyp(s.ball.vx, s.ball.vz) }; }
    const b = s.ball; return { ring, to: done?.to ?? null, v: done?.v ?? 0, D: done?.to ? hyp(done.to.x - b.x, done.to.z - b.z) : 0, done: !!done };
  };
  const rows = (['throwin', 'freekick', 'goalkick', 'kickoff', 'corner'] as const).map((kind) => { const deg = kind === 'throwin' ? -90 : kind === 'corner' ? 120 : kind === 'kickoff' ? 180 : 0, a = from(kind, 5, deg), b = from(kind, 34, deg), c = from(kind, 20, deg, kind === 'throwin' ? 'pass' : 'lob'); console.log(`  ${kind.padEnd(9)} kısa ${who(a.to).padStart(2)} ${n1(a.D)} m ${n1(a.v)} m/s   uzun ${who(b.to).padStart(2)} ${n1(b.D)} m ${n1(b.v)} m/s   havadan ${who(c.to).padStart(2)}`); return [a, b, c]; });
  check('duran topta halka = giden, uzun basış daha uzağa', rows.every(([a, b, c]) => a.done && b.done && c.done && a.ring === a.to && b.ring === b.to && c.ring === c.to && b.D >= a.D - 0.5) && rows.filter(([a, b]) => b.D > a.D + 3).length >= 3, rows.map((r) => r.map((q) => (q.ring === q.to ? '=' : `${who(q.ring)}!${who(q.to)}`)).join('')).join(' '));
  { // a dropped ball: a button pressed while the referee still holds it waits for it
    const s = new Sim({ half: 6000, difficulty: 0.76, seed: 8, human: true }, [0.8, 0.8]), I = newInput(); s.setPhase('play'); s.set = null; s.dead('drop', 0, -5, 4); let on = 0, early = false, at = 9, y = 9; const emit = s.emit.bind(s); s.emit = (e) => { if (e.e === 'kick' && at === 9) { at = reach; y = high; early = s.phase !== 'play'; } emit(e); }; let reach = 9, high = 9;
    for (let i = 0; i < 500 && at === 9; i++) { if (s.set?.ready && s.phase === 'setpiece') on++; arrow(I, 0); hold(I, 'pass', on > 20 && on <= 26 && !!s.set); const p = s.ctrl; reach = hyp(s.ball.x - p.x, s.ball.z - p.z); high = s.ball.y; s.step(DT, I); s.events.length = 0; }
    check('hakem topu: tuş topu bekler, elden vurulmaz', at < 0.9 && y < 0.9 && !early, `${at.toFixed(2)} m, ${y.toFixed(2)} m yüksekte`);
  }
  const hands = (ticks: number, deg: number) => { const P = new Pitch(), g = P.s.gk(0); Object.assign(g, { x: -46, z: 0 }); const men = [P.put(0, 2, -34, -6), P.put(0, 3, -33, 5), P.put(0, 6, -20, -4), P.put(0, 7, -18, 7)]; P.s.ball.owner = null; P.s.putBall(-45.6, 0); P.s.ball.lastTeam = 1; P.s.gain(g); P.s.setState(g, 'hold', 'gk_hold'); P.s.ctrl = g; for (let i = 0; i < 30; i++) { arrow(P.I[0], deg); still(P, men); P.step(); } const seen = P.s.aimAt, r = press(P, 'pass', ticks, deg, men); return { r, seen }; };
  const a = hands(5, 0), b = hands(34, 0); check('kaleci eliyle: kısa yakına, uzun uzağa, halka gösterir', !!a.r.K && !!b.r.K && a.seen !== null && a.r.ring === a.r.K.to && b.r.ring === b.r.K.to && b.r.K.to!.x > a.r.K.to!.x + 5 && a.r.K.kind === 'gkthrow', `${who(a.r.K?.to)} / ${who(b.r.K?.to)}`);
}
{ // two people: everybody has his own bar, on one side the ball changes hands with the pass
  const P = new Pitch([0, 0]), [a, b] = P.s.people.all, p = P.put(0, 7, -10, 0), q = P.put(0, 9, 4, 0, 180), third = P.put(0, 8, 4, 14, 180); a.man = p; b.man = q; P.ball(p); let own = 0, other = 0, twice = 0; const E: Kick[] = P.kicks;
  for (let i = 0; i < 220; i++) { const [I, J] = P.I; arrow(I, 0); if (E.length) arrow(I, null); arrow(J, 90); hold(I, 'pass', i < 16); hold(J, 'pass', i > 26 && i < 34); still(P, [third]); P.step(); own = Math.max(own, i < 16 ? a.charge : 0); other = Math.max(other, i < 16 ? b.charge : 0); if (a.man === b.man) twice++; }
  check('aynı takım: güç kişiye ait, top ikinci kişinin adamına, o da gelişine oynar, üçüncü adam ilk kişinin olur', own > 0.4 && other === 0 && twice === 0 && E.length === 2 && E[0].to === q && E[1].p === q && E[1].to === third && a.man === third && b.man === q, E.map((k) => `${k.p.idx}>${who(k.to)}`).join(' '));
  const V = new Pitch([0, 1]), [c, d] = V.s.people.all, x = V.put(0, 7, 0, 10), y = V.put(1, 7, 0, -10, 180), m = [V.put(0, 9, 14, 10, 180), V.put(0, 8, 27, 10.8, 180)], w = [V.put(1, 9, -14, -10), V.put(1, 8, -27, -10.8)]; c.man = x; d.man = y;
  const side = (i: 0 | 1, ticks: number) => { const man = i ? y : x, n = V.kicks.length; V.ball(man); V.s.people.all[i].man = man; for (let j = 0; j < 90; j++) { arrow(V.I[i], i ? 180 : 0); arrow(V.I[1 - i], null); hold(V.I[i], 'pass', j < ticks); still(V, [...m, ...w]); V.step(); } const K = V.kicks[n]; man.x = 0; man.vx = man.vz = 0; for (const q of [...m, ...w]) q.x = Math.sign(q.x) * (q.idx === 9 ? 14 : 27); return K; };
  const k = [side(0, 5), side(1, 5), side(0, 28), side(1, 28)]; check('karşılıklı: aynı basış iki tarafta da aynı pas', k.every(Boolean) && k[0].to?.idx === k[1].to?.idx && k[2].to?.idx === k[3].to?.idx && k[0].to !== k[2].to && Math.abs(k[0].v - k[1].v) < 0.6 && Math.abs(k[2].v - k[3].v) < 0.6, k.map((q) => `${who(q?.to)} ${q?.v.toFixed(1)}`).join(', '));
}

// ------------------------------------------------------------------
head('3. İLK DOKUNUŞ  (top soldan sağa bakan adama karşıdan gelir; ok: 0 = pası verene doğru, 180 = tam arkasına)');
interface Taken { got: boolean; /** from the middle of him to the ball as he touches it */ reach: number; /** way of the ball right after it against the arrow, and against his hips */ off: number; hips: number; v: number; /** as fast as it leaves him, whichever way he is moving */ rel: number; /** furthest the ball gets from him, and how long nothing holds it */ gap: number; free: number; /** the ball changes its way or gets faster with no foot near it, m/s2 */ ghost: number; /** has gone 3 m the way the arrow says, seconds after the touch */ gone: number; kept: boolean; spin: number; q: number }
/** the arrow is there `early` steps before the ball, or after it when that is below 0 */
function take(o: { v: number; deg: number | null; early?: number; sprint?: boolean; run?: number; y?: number; from?: number; m?: number; foe?: number; seed?: number; idx?: number }): Taken {
  const P = new Pitch([0], o.seed ?? 11), s = P.s, p = P.put(0, o.idx ?? 9, 0, 0), I = P.I[0], b = s.ball, from = o.from ?? 0; s.ctrl = p; if (o.run) { p.vx = o.run; p.x = -4; } if (o.foe) { const f = P.put(1, 3, -o.foe, 0.3); f.cool = 9; }
  const lead = 13; P.pass(p, from, o.v, o.run ? 9 : lead, o.y); if (o.run) { b.x = p.x - 4.5; b.z = 0; b.vx = Math.max(o.v, o.run + 6); b.vz = 0; } /* fast enough to catch up with him before the turf has slowed it down */ I.sprint = !!o.sprint;
  const out: Taken = { got: false, reach: 0, off: 0, hips: 0, v: 0, rel: 0, gap: 0, free: 0, ghost: 0, gone: 9, kept: true, spin: 0, q: 1 }; let t = -1, x = 0, z = 0, face = p.face, vx = 0, vz = 0;
  for (let i = 0; i < 260 && t < 100; i++) {
    const near = (hyp(b.x - p.x, b.z - p.z) / Math.max(4, hyp(b.vx, b.vz))) * 60, on = t >= 0 ? t >= -(o.early ?? 60) : near <= (o.early ?? 60); arrow(I, on ? o.deg : null, o.m); const f0 = p.face, was = b.owner; vx = b.vx; vz = b.vz; P.step(); if (o.foe) { const f = s.ps[14]; f.vx = f.vz = 0; f.cool = 9; f.x = p.x - o.foe; }
    if (t < 0 && b.owner === p) { t = 0; out.got = true; x = p.x; z = p.z; out.reach = hyp(b.x - p.x, b.z - p.z); face = p.face; out.v = hyp(b.vx, b.vz); out.rel = hyp(b.vx - p.vx, b.vz - p.vz); out.q = s.opening?.q ?? 1; if (o.deg !== null) { out.off = Math.abs(wrap(Math.atan2(b.vz, b.vx) - o.deg / DEG)) * DEG; if (s.opening && out.v > 3) out.hips =Math.abs(wrap(Math.atan2(b.vx, b.vz) - face)) * DEG; } continue; }
    if (t < 0) continue; t++; const gap = hyp(b.x - p.x, b.z - p.z); out.gap = Math.max(out.gap, gap); if (s.opening) out.free++; out.spin = Math.max(out.spin, Math.abs(wrap(p.face - f0)) / DT); if (b.owner !== p) out.kept = false;
    if (was === p && s.opening && gap > 0.9) { const v = hyp(vx, vz) || 1, al = (b.vx * vx + b.vz * vz) / v; out.ghost = Math.max(out.ghost, hyp(Math.max(0, al - v), (b.vx * vz - b.vz * vx) / v) / DT); }
    if (o.deg !== null && out.gone > 8 && (p.x - x) * Math.cos(o.deg / DEG) + (p.z - z) * Math.sin(o.deg / DEG) > 3) out.gone = t * DT;
  }
  return out;
}
{
  console.log('  pas m/s  ok     erken    temas m  topun yolu/ok  kalça°   m/s  en uzak m  serbest s  3 m sonra s'); const all: Taken[] = [], by: Record<string, Taken> = {};
  for (const v of [8, 12, 16, 20]) for (const deg of [0, 45, 90, 135, 180]) for (const early of [30, -4]) { const r = take({ v, deg, early }); all.push(r); by[`${v} ${deg} ${early}`] = r; console.log(`  ${n1(v)} ${String(deg).padStart(5)}°  ${early > 0 ? '0.5 s ' : 'geç   '} ${n2(r.reach, 9)} ${n1(r.off, 11)}° ${n1(r.hips, 9)} ${n1(r.v)} ${n2(r.gap, 9)} ${n2(r.free * DT, 9)} ${n2(r.gone, 11)}`); }
  const early = (v: number, d: number) => by[`${v} ${d} 30`]; check('her topu alır, elinde kalır', all.every((r) => r.got && r.kept)); check('temas ayağın yetiştiği yerde', all.every((r) => r.reach < 0.62), `en uzak ${Math.max(...all.map((r) => r.reach)).toFixed(2)} m`);
  check('temiz pasta top okun gösterdiği yere açılır', [8, 12].every((v) => [0, 45, 90, 135].every((d) => early(v, d).off < 16)), [8, 12].map((v) => [0, 45, 90, 135, 180].map((d) => early(v, d).off.toFixed(0)).join('/')).join('  ')); check('yumuşak: en çok bir buçuk metre açılır, hemen yetişir', all.every((r) => r.gap < 1.6 && r.free * DT < 1), `en uzak ${Math.max(...all.map((r) => r.gap)).toFixed(2)} m, en uzun ${Math.max(...all.map((r) => r.free * DT)).toFixed(2)} s serbest`);
  check('ayak kalçanın izin verdiğinden fazla döndüremez', all.every((r) => r.hips < 135), `en çok ${Math.max(...all.map((r) => r.hips)).toFixed(0)}°`); check('ters ve sert pas daha zor', early(20, 180).q < early(12, 180).q && early(12, 180).q < early(12, 45).q && early(20, 180).gone > early(12, 45).gone, `kontrol ${early(12, 45).q.toFixed(2)} / ${early(12, 180).q.toFixed(2)} / ${early(20, 180).q.toFixed(2)}, 3 m ${early(12, 45).gone.toFixed(2)} / ${early(12, 180).gone.toFixed(2)} / ${early(20, 180).gone.toFixed(2)} s`);
  check('mıknatıs yok: ayak yetişmezken top kendi yolunda', all.every((r) => r.ghost < 1), `en büyük ivme ${Math.max(...all.map((r) => r.ghost)).toFixed(1)} m/s²`); check('beden bir karede dönmez', all.every((r) => r.spin <= 11.1), `${Math.max(...all.map((r) => r.spin)).toFixed(1)} rad/s`);
  const none = take({ v: 12, deg: null }); check('ok yokken top ayakta kalır', none.got && none.free === 0 && none.gap < 0.75, `${none.gap.toFixed(2)} m`); const jog = take({ v: 12, deg: 45 }), fast = take({ v: 12, deg: 45, sprint: true }), run = take({ v: 12, deg: 0, run: 8.2, sprint: true }), trot = take({ v: 12, deg: 0, run: 5.8 });
  console.log(`  dururken ${n1(jog.v)} m/s ${n2(jog.gap)} m, E ile ${n1(fast.v)} m/s ${n2(fast.gap)} m, koşarken ${n1(trot.v)} m/s ${n2(trot.gap)} m, depar atarken ${n1(run.v)} m/s ${n2(run.gap)} m`); check('E ile ve koşarken daha uzağa açar, yine yetişir', fast.v > jog.v + 1 && fast.gone < jog.gone && run.got && run.kept && run.v > 8.5 && run.v < 11.5 && run.gap < 2 && trot.kept);
  const pad = take({ v: 12, deg: 45, m: 0.6 }); check('yarım itilen çubuk aynı yöne', pad.off < 16 && pad.kept, `${pad.off.toFixed(0)}°, ${pad.gap.toFixed(2)} m`); const side = [take({ v: 12, deg: 90, from: 45 }), take({ v: 12, deg: -45, from: -90 }), take({ v: 14, deg: 180, from: 135 })]; check('yandan ve çaprazdan gelen pas', side.every((r) => r.got && r.kept && r.off < 40), side.map((r) => r.off.toFixed(0)).join('/'));
  const high = [0.75, 1.25].map((y) => take({ v: 10, deg: 45, y })); check('göğüs ve dizle de önüne alır, top düşer', high.every((r) => r.got && r.kept && r.gap < 1.9), high.map((r) => `${r.off.toFixed(0)}° ${r.gap.toFixed(2)} m`).join(', ')); const tight = take({ v: 12, deg: 90, foe: 1.2 }), alone = take({ v: 12, deg: 90 }); check('rakip dibindeyken daha yakında tutar', tight.kept && tight.rel < alone.rel - 0.5, `ayaktan ${tight.rel.toFixed(1)} / ${alone.rel.toFixed(1)} m/s hızla çıkar`);
  const luck = Array.from({ length: 200 }, (_, i) => take({ v: [9, 13, 17, 21][i % 4], deg: ((i * 45) % 360) - 180, early: i % 3 ? 30 : -6, sprint: i % 5 < 2, seed: 100 + i })); check('200 değişik karşılama: hiçbiri kaybolmaz', luck.every((r) => r.got && r.kept && r.reach < 0.62 && r.gap < 2.2), `en uzak ${Math.max(...luck.map((r) => r.gap)).toFixed(2)} m, 3 m sonra orta ${part(luck.map((r) => r.gone), 0.5).toFixed(2)} s`);
}
{ // a button that is waiting is played, once, and the arrow with it is not a touch
  let n = 0, once = 0, opened = 0; const odd: string[] = []; for (const k of ['pass', 'through', 'lob', 'shoot'] as const) for (const at of [-24, -16, -10, -5, -2, 1, 4, 9, 15]) for (const deg of [0, 90, 180]) for (const ticks of [4, 14]) {
    const P = new Pitch(), s = P.s, p = P.put(0, 9, 20, 0, 180), men = [P.put(0, 7, 6, 0), P.put(0, 8, 21, 13, -90), P.put(0, 10, 36, 1, 180)]; s.ctrl = p; P.pass(p, 180, 12, 13); let there = -1, early = 0; n++;
    for (let i = 0; i < 200; i++) { const T = hyp(s.ball.x - p.x, s.ball.z - p.z) / Math.max(4, hyp(s.ball.vx, s.ball.vz)) * 60; if (there < 0 && (T <= 2 || s.ball.owner === p)) there = i; const t = there < 0 ? -T : i - there, on = at < 0 ? t >= at && early < ticks : t >= at && early < ticks; if (on) early++; arrow(P.I[0], P.kicks.length ? null : deg); hold(P.I[0], k, on); still(P, men); P.step(); if (s.opening?.t === 0 && s.me.wants) opened++; }
    const mine = P.kicks.filter((q) => q.p === p); if (mine.length === 1) once++; else odd.push(`${k}@${at}/${deg}/${ticks}:${mine.length}`);
  }
  check('bekleyen pas ya da şut yutulmaz, iki kez çıkmaz', once === n, `${once}/${n} ${odd.slice(0, 6).join(' ')}`); check('tuş beklerken top açılmaz', opened === 0, `${opened} kare`);
}
{ // the keeper at his feet, and a crowd
  const g = (() => { const P = new Pitch(), k = P.s.gk(0); Object.assign(k, { x: -40, z: 0, face: Math.PI / 2 }); P.s.ctrl = k; P.s.rules.noHands = 0; P.pass(k, 0, 10, 12); let open = 0, gap = 0; P.s.rules.noHands = 0; for (let i = 0; i < 120; i++) { arrow(P.I[0], 90); P.step(); if (P.s.opening) open++; if (P.s.ball.owner === k) gap = Math.max(gap, hyp(P.s.ball.x - k.x, P.s.ball.z - k.z)); } return { open, gap }; })(); check('kaleci ayağındaki topu önüne açmaz', g.open === 0 && g.gap < 1, `${g.gap.toFixed(2)} m`);
  let kept = 0, lost = 0, wild = 0; const R = new Rng(3), N = 120; for (let i = 0; i < N; i++) { const P = new Pitch([0], 400 + i), s = P.s, p = P.put(0, 9, 0, 0), foes = [2, 3, 6].map((q) => { const a = R.range(0, 6.28), d = R.range(1.6, 4); return P.put(1, q, Math.cos(a) * d, Math.sin(a) * d); }); for (const f of foes) f.think = 0; s.ctrl = p; P.pass(p, R.range(-60, 60), R.range(9, 16), 9); let had = 0; const deg = R.int(0, 7) * 45; for (let j = 0; j < 110 && s.phase === 'play'; j++) { arrow(P.I[0], deg); P.step(); if (s.ball.owner === p) had++; if (had && s.ball.owner === p && hyp(s.ball.x - p.x, s.ball.z - p.z) > 1.9) wild++; } if (s.ball.owner?.team === 0) kept++; else lost++; }
  check('üç rakibin arasında: top saçılmaz, her seferinde de kaptırılmaz', kept > N * 0.25 && wild < N * 0.5, `${N} topun ${kept} tanesi hâlâ bizde, ${lost} gitti, 1.9 m'den uzak ${wild} kare`);
}

// ------------------------------------------------------------------
head(`4. MAÇLAR  (${MATCHES} maç: tek kişi, karşılıklı, aynı takım; rastgele ama maksatlı tuşlar)`);
{
  let ring = 0, shown = 0, opens = 0, gone = 0, steps = 0, passes = 0, doubles = 0, jump = 0, cost = 0, asked = 0, other = 0, could = 0, did = 0, shut = 0; const gaps: number[] = [], frees: number[] = [], miss: string[] = [], T = performance.now(), dist: [number[], number[]] = [[], []];
  /** by how long the button was held: passes, metres, and who had it next: one of his own, a rival, nobody */ const held: Record<string, [number, number, number, number, number]> = { kısa: [0, 0, 0, 0, 0], orta: [0, 0, 0, 0, 0], uzun: [0, 0, 0, 0, 0] };
  for (let m = 0; m < MATCHES; m++) {
    const seats = ([[0], [0, 1], [0, 0]] as const)[m % 3], s = new Sim({ half: 60, difficulty: [0.45, 0.76, 0.95][m % 3], seed: 640 + m, human: true, seats, style: STYLES[m % 5] }, [0.8, 0.82]), R = new Rng(m + 9), I = seats.map(() => newInput()), key: (BtnName | '')[] = seats.map(() => ''), left = seats.map(() => 0), wait = seats.map(() => 30); s.wet = m % 2; s.setPhase('kickoff'); let was: { p: Pl; gap: number; n: number } | null = null, pend: { to: Pl; team: Side; k: string } | null = null, last = -9, lastBy: Pl | null = null, meant: Pl | null = null; const emit = s.emit.bind(s); s.emit = (e) => { if (e.e === 'kick') meant = e.p.kick?.target ?? null; emit(e); };
    for (let i = 0; i < 60 * 400 && s.phase !== 'full' && !s.so; i++) {
      s.people.all.forEach((c, n) => {
        const J = I[n], p = c.man, b = s.ball, own = b.owner === p || s.set?.taker === p, gx = s.goalX(c.team), x = own ? gx - p.x : b.x + b.vx * 0.2 - p.x, z = own ? -p.z * 0.4 : b.z + b.vz * 0.2 - p.z; J.holdThrough = !!n || m % 2 === 1; J.sprint = Math.sin(i * 0.02 + n) > 0;
        if (i % 12 === n) { const a = Math.round(Math.atan2(z, x) / (Math.PI / 4) + (own && R.chance(0.3) ? R.pick([-1, 1]) : 0)) * 45, on = own || hyp(x, z) > 0.5; arrow(J, on ? a : null); }
        if (--left[n] < 0) key[n] = ''; if (!key[n] && --wait[n] < 0 && (own || (b.target === p && R.chance(0.1)) || R.chance(0.004))) { key[n] = own ? (hyp(gx - p.x, p.z) < 20 ? 'shoot' : R.pick(['pass', 'pass', 'pass', 'through', 'lob'] as const)) : b.owner && b.owner.team !== c.team ? 'tackle' : 'pass'; left[n] = R.int(3, 34); wait[n] = left[n] + R.int(10, 70); } for (const k of BTNS) hold(J, k, key[n] === k);
      });
      { const o = s.ball.owner, c = s.who(o); if (o?.idx && c && o.state === 'move' && s.phase === 'play' && i % 30 === 0) { const [a, b] = [0.1, 1].map((q) => receiver(s, o, c.mx, c.mz, 'pass', q)); if (a && b) { asked++; if (a !== b) other++; const D = (q: Pl) => hyp(q.x - o.x, q.z - o.z); [a, b].forEach((q, n) => dist[n].push(D(q))); const far = s.mates(o.team).filter((q) => q.idx && q !== o && D(q) > D(a) + 7 && D(q) < 40 && !s.rules.beyond(q) && hyp(c.mx, c.mz) > 0.3 && Math.abs(wrap(Math.atan2(q.x - o.x, q.z - o.z) - Math.atan2(c.mx, c.mz))) < 0.5); if (far.length) { could++; if (D(b) > D(a) + 5) did++; else if (far.every((q) => course(s, o, q, 'pass', 1).m < 0)) shut++; } } } }      // the same moment, asked for with a tap and with a full bar
      const aims = s.people.all.map((c) => ({ p: c.man, to: c.aimAt })), o = s.ball.owner, bx = s.ball.x, bz = s.ball.z, t0 = performance.now(); s.step(DT, I); cost = Math.max(cost, i > 600 ? performance.now() - t0 : 0); steps++; for (const J of I) for (const k of BTNS) J[k].pressed = J[k].released = false; const b = s.ball, E = s.events.splice(0);
      if (o && b.owner === o && s.phase === 'play' && hyp(b.x - bx, b.z - bz) > 0.42) jump++;
      for (const e of E) if (e.e === 'kick') {
        const a = aims.find((q) => q.p === e.p); if (a && ['pass', 'through', 'lob', 'gkthrow', 'throwin', 'cross'].includes(e.kind) && !e.p.kick?.first) { shown++; if (a.to === meant) ring++; else miss.push(`${e.kind} ${who(a.to)}!${who(meant)}`); } if (pend) held[pend.k][e.p.team === pend.team ? 2 : 3]++; if (a && e.p === lastBy && s.now - last < 0.12) doubles++; last = s.now; lastBy = e.p;
        if (a && b.target && (e.kind === 'pass' || e.kind === 'through')) { passes++; const k = e.power <= 0.25 ? 'kısa' : e.power < 0.6 ? 'orta' : 'uzun', h = held[k]; h[0]++; h[1] += hyp(b.target.x - b.x, b.target.z - b.z); pend = { to: b.target, team: e.p.team, k }; } else pend = null;
      }
      if (pend && b.owner) { held[pend.k][b.owner.team === pend.team ? 2 : 3]++; pend = null; } if (pend && s.phase !== 'play') { held[pend.k][4]++; pend = null; }
      const T = s.opening; if (T && b.owner === T.by) { if (was?.p !== T.by) { opens++; was = { p: T.by, gap: 0, n: 0 }; } was!.n++; was!.gap = Math.max(was!.gap, hyp(b.x - T.by.x, b.z - T.by.z)); } else if (was) { gaps.push(was.gap); frees.push(was.n * DT); if (s.phase === 'play' && !b.owner && !was.p.kick) gone++; was = null; }
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    }
  }
  console.log(`  ${steps} adım, ortalama ${((performance.now() - T) / steps).toFixed(3)} ms, en uzun ${cost.toFixed(1)} ms; ${passes} pas: ${Object.entries(held).map(([k, [n, d, ...R]]) => `${k} ${n} (${(d / n).toFixed(1)} m, %${R.map((x) => Math.round((100 * x) / n)).join('/')} bizde/rakipte/dışarıda)`).join(', ')}`); check('halkadaki adama gider', ring === shown, `${ring}/${shown} ${miss.slice(0, 8).join(', ')}`);
  /* most of the time there is only one man that way. What counts are the moments when somebody stands further along the arrow, onside: he gets it, or the way to him is closed */
  check('aynı anda aynı okla: ileride biri varsa dolu çubuk ona gider', could > 25 && did > could * 0.7 && did + shut >= could * 0.9 && mean(dist[1]) > mean(dist[0]) + 2, `${asked} an, ${mean(dist[0]).toFixed(1)} -> ${mean(dist[1]).toFixed(1)} m, %${Math.round((100 * other) / asked)} başka adam; ileride biri varken ${could} an: ${did} ona, ${shut} kapalı`); const foe = Object.values(held).reduce((a, h) => a + h[3], 0); check('pasların çoğu yerini bulur', foe < passes * 0.25, `${passes} pasta ${foe} rakibe`);
  check('ilk dokunuş ölçülü ve elde kalır', opens > 60 && part(gaps, 0.95) < 1.7 && gone < opens * 0.04, `${opens} açış, en uzak orta ${part(gaps, 0.5).toFixed(2)} / %95 ${part(gaps, 0.95).toFixed(2)} m, serbest orta ${part(frees, 0.5).toFixed(2)} s, ${gone} kaçan`); check('çift vuruş yok, ayaktaki top sıçramaz', doubles === 0 && jump === 0, `${doubles} çift, ${jump} sıçrama`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
