// node --experimental-transform-types tools/headswitch.ts - a high ball is on its way and the person gets another man, or calls off what he has pressed: whose timing is it then? tools/headtiming.ts asks the same of one man who stays his
// 1. the game moves him on: the press he has made is still played, but it is no timing of the new man; a new press for that one is, and hammering through the change is not
// 2. he moves on himself with the change button, with the automatic change switched off as well: nothing of the press before is left, and a new one counts at once
// 3. a shot for a ball of his own side called off with that button: in the air and on the ground nothing of it is left, and the next one is as good as its own timing
// Every press goes the real way: key or button > Controls.poll > Sim.step. Keyboard and the Classic pad, one person, both of two on one side, both of two against each other. Every limit is checked; the exit code is 1 when one is broken.
import { Binds } from '../src/core/binds.ts';
import { Controls } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { Control } from '../src/game/control.ts';
import type { Pl } from '../src/game/types.ts';

const DT = 1 / 60, N = +(process.argv[2] ?? 12), T0 = Date.now(); let bad = 0;
const check = (what: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok ' : 'BAD'} ${what.padEnd(78)} ${info}`); };

// ------------------------------------------------------------------ the desk
const on: Record<string, (e: unknown) => void> = {}; let plugged: object[] = []; Object.assign(globalThis, { addEventListener: (t: string, f: (e: unknown) => void) => { on[t] = f; } }); Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => plugged }, configurable: true });
const pad = (index: number) => ({ index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
/** What a finger does. off = another man without the ball, call = the same button while a ball is on its way to him: one key on the keyboard, two on the Classic pad */
type Key = 'shoot' | 'lob' | 'pass' | 'through' | 'off' | 'call'; const SHOTS = ['shoot', 'lob', 'pass', 'through'] as const;
const KB: Record<Key, string> = { shoot: 'KeyD', lob: 'KeyA', pass: 'KeyS', through: 'KeyW', off: 'KeyQ', call: 'KeyQ' }, CLASSIC: Record<Key, number> = { shoot: 1, lob: 0, pass: 2, through: 3, off: 4, call: 5 };
/** who plays: his side, his seat, what he holds, and who else is there */
interface Cell { name: string; seats: readonly (0 | 1)[]; seat: 0 | 1; kb: boolean }
const CELLS: readonly Cell[] = [
  { name: 'solo keys', seats: [0], seat: 0, kb: true }, { name: 'solo pad', seats: [0], seat: 0, kb: false }, { name: 'co-op P1 keys', seats: [0, 0], seat: 0, kb: true }, { name: 'co-op P1 pad', seats: [0, 0], seat: 0, kb: false },
  { name: 'co-op P2 pad', seats: [0, 0], seat: 1, kb: false }, { name: 'versus P1 keys', seats: [0, 1], seat: 0, kb: true }, { name: 'versus P2 pad', seats: [0, 1], seat: 1, kb: false }];
const desk = (S: Sim, c: Cell) => {
  const C = new Controls(), B = new Binds(), P = [pad(0), pad(1)]; plugged = c.seats.length < 2 ? [P[0]] : P; C.people = c.seats.length as 1 | 2; C.layout = c.kb ? 'kb+pad' : 'pad+pad'; C.wear(B.keyMap, B.fit(0), B.fit(1)); C.ball = (n) => !!S.people.all[n]?.onBall;
  const set = (seat: number, kb: boolean, k: Key, d: boolean) => { if (kb) on[d ? 'keydown' : 'keyup']({ code: KB[k], repeat: false, preventDefault() {} }); else { const b = P.find((p) => p.index === C.seats[seat].pad)!.buttons[CLASSIC[k]]; b.pressed = d; b.value = +d; } };
  C.poll(DT); C.poll(DT); C.locked = true; return { set, step: () => { C.poll(DT); S.step(DT, c.seats.length > 1 ? C.seats.map((s) => s.I) : C.I); C.used(); S.events.length = 0; } };
};

// ------------------------------------------------------------------ the scene
/** a key is down from one step to another */ type Press = readonly [Key, number, number]; const tap = (k: Key, at: number, n = 4): Press => [k, at, at + n];
/** metres, seen from the man it comes down to: where it is struck, where the man before stands, how long it flies */
interface Ball { seed: number; x: number; z: number; from: number; A: number; y: number; T: number; slip: number }
const R = new Rng(7331), balls: Ball[] = Array.from({ length: N }, (_, i) => ({ seed: 9100 + i, x: R.range(-6, 3), z: R.range(-9, 9), from: R.range(26, 29), A: R.range(18, 19), y: R.range(1.75, 2.1), T: R.range(1.3, 1.45), slip: R.range(0.1, 0.5) }));
interface Play { /** he plays the man it comes down to from the beginning */ his?: boolean; /** the step in which the game may move him on, null = automatic change off */ game?: number | null; keys: readonly Press[]; /** the other person on his side */ mate?: readonly Press[] }
interface Done { /** the step in which the man goes up, -1 = never */ at: number; fine: boolean; /** it was his press */ asked: boolean; /** the step in which he got that man */ moved: number }
/** a rival's long ball over the man he plays (A) to another one of his (B). Both keep their places until it is met: only whose they are and what was pressed is in question */
const long = (b: Ball, c: Cell, o: Play): Done => {
  const S = new Sim({ half: 600, difficulty: 0.76, seed: b.seed, human: true, seats: c.seats }, [0.8, 0.8]), X = S as any, t = c.seats[c.seat], u = S.dir[t], me = S.people.all[c.seat], [A, B, M, foe] = [S.ps[t * 11 + 9], S.ps[t * 11 + 5], S.ps[t * 11 + 2], S.ps[(1 - t) * 11 + 6]], D = desk(S, c);
  S.phase = 'play'; S.set = null; S.now = 20; for (const p of S.ps) { S.resetPl(p); p.off = !(p === A || p === B || p === M || p === foe || !p.idx); Object.assign(p, { power: 1, skill: 0.8, speed: 1, think: 9, x: S.dir[p.team] * (p.idx ? -38 : -50), z: p.idx ? 26 : 0 }); }
  const pin = () => { for (const [p, x] of [[A, b.A], [B, b.slip]] as [Pl, number][]) if (p.state === 'move') Object.assign(p, { x: u * (b.x + x), z: b.z, vx: 0, vz: 0, face: (u * Math.PI) / 2 }); }; pin(); Object.assign(foe, { x: u * (b.x + b.from + 2), z: b.z, cool: 1 });
  S.putBall(u * (b.x + b.from), b.z); S.ball.y = 0.4; S.ball.last = foe; S.ball.lastTeam = foe.team; X.launch(u * b.x, b.y, b.z, b.T); S.sinceKick = 0; S.turnedAt = S.now; S.stray = false;
  for (const h of S.people.all) h.man = h === me ? (o.his ? B : A) : h.team === t ? M : foe; me.auto = o.game !== null; if (me.mate) me.mate.auto = false; (me as any).switchCd = o.game ? o.game * DT - 1e-6 : 0; if (o.his) me.auto = false;
  const r: Done = { at: -1, fine: false, asked: false, moved: -1 };
  for (let i = 0; i < 120 && S.phase === 'play' && r.at < 0; i++) {
    pin(); for (const [L, seat, kb] of [[o.keys, c.seat, c.kb], [o.mate ?? [], 1 - c.seat, false]] as [readonly Press[], number, boolean][]) for (const [k, from, to] of L) { if (i === from) D.set(seat, kb, k, true); if (i === to) D.set(seat, kb, k, false); }
    const was = me.man; D.step(); if (was !== me.man && me.man === B && r.moved < 0) r.moved = i; if (B.kick) Object.assign(r, { at: i, fine: B.kick.fine > 0, asked: me.man === B && asked.has(B.kick) });
  } return r;
};
/** The strikes that went by a press of the person who plays him, and not by what the man does by himself. For a clearance the match takes the press away right before the strike begins (`clear`): then something was still wanted in that very step */
const asked = new WeakSet<object>(), spent = new WeakMap<Control, number>();
{ const start = Sim.prototype.startKick, clear = Control.prototype.clear; Control.prototype.clear = function (this: Control) { if (this.wants) spent.set(this, (this as unknown as { S: Sim }).S.now); clear.call(this); }; Sim.prototype.startKick = function (this: Sim, p, ...a) { const w = this.who(p), by = !!w && (!!w.wants || spent.get(w) === this.now); start.call(this, p, ...a); if (by && p.kick) asked.add(p.kick); }; }

/** one case for every button, device and seat. `want` = clean, not clean but played, or nothing left to play */
const all = (name: string, want: 'clean' | 'played' | 'gone', f: (at: number, k: (typeof SHOTS)[number], b: Ball) => Play, moves: number | null = null, mate = false) => {
  const rows = CELLS.filter((c) => !mate || (c.seats.length > 1 && c.seats[0] === c.seats[1])).map((c) => { let n = 0, good = 0, fine = 0; for (const b of balls) for (const k of SHOTS) {
    const at = ready(b, c, k); if (at < 0) continue; const r = long(b, c, f(at, k, b)); if (moves !== null && Math.abs(r.moved - (at - moves)) > 1) continue; n++; if (r.fine) fine++; if (want === 'gone' ? !r.asked && !r.fine : r.at === at && r.asked && r.fine === (want === 'clean')) good++; } return { c, n, good, fine }; });
  const odd = rows.filter((r) => r.n < balls.length * 3 || r.good < r.n); check(name, !odd.length, odd.length ? odd.map((r) => `${r.c.name} ${r.good}/${r.n} (${r.fine} clean)`).join(', ') : `${rows.reduce((s, r) => s + r.good, 0)}/${rows.reduce((s, r) => s + r.n, 0)} in ${rows.length} seats`);
};
const known = new Map<string, number>();
/** the step in which he goes up for it with that button when nobody else was his before */
const ready = (b: Ball, c: Cell, k: Key) => { const id = `${b.seed}${c.name}${k}`, v = known.get(id) ?? long(b, c, { his: true, keys: [[k, 16, 200]] }).at; known.set(id, v); return v; };

console.log('1. The game gives him another man while it flies');
all('the same man all the time, one press in time', 'clean', (at, k) => ({ his: true, keys: [tap(k, at - 10)] }));
all('pressed in time for the man before: played, and no timing of this one', 'played', (at, k) => ({ game: at - 6, keys: [tap(k, at - 15)] }), 6);
/* while the ball is no further than 9 m from the man before: beyond that a bar that is still filling is over for him, change or no change */ all('the same with the button still down', 'played', (at, k) => ({ game: at - 11, keys: [[k, at - 15, at + 20]] }), 11);
all('too early for the man before, in time for this one', 'clean', (at, k) => ({ game: at - 19, keys: [tap(k, at - 30), tap(k, at - 5, 3)] }), 19);
all('the same, and the button is still down when he goes up', 'clean', (at, k) => ({ game: at - 19, keys: [tap(k, at - 30), [k, at - 5, at + 20]] }), 19);
all('no press before, one in time right after the change', 'clean', (at, k) => ({ game: at - 12, keys: [tap(k, at - 8)] }), 12);
all('too early for the man before, and too late for this one', 'played', (at, k) => ({ game: at - 18, keys: [tap(k, at - 30), tap(k, at - 1)] }), 18);
all('once more before he can have seen the change: still the press before', 'played', (at, k) => ({ game: at - 12, keys: [tap(k, at - 30), tap(k, at - 8)] }), 12);
for (const every of [6, 8, 11]) all(`hammering through the change, every ${(every * DT).toFixed(2)} s`, 'played', (at, k, b) => ({ game: at - 18, keys: Array.from({ length: 12 }, (_, j) => tap(k, at - 1 - (b.seed % every) - j * every, 3)).filter(([, x]) => x > 13) }), 18);
all('the other person presses in time, he has pressed for the man before', 'played', (at, k) => ({ game: at - 6, keys: [tap(k, at - 15)], mate: [tap(k, at - 8)] }), 6, true);

console.log('\n2. He takes another man himself');
all('pressed in time, then the change button: nothing of it is left', 'gone', (at, k) => ({ game: null, keys: [tap(k, at - 14), tap('off', at - 8)] }), 8);
all('the same button once more in time', 'clean', (at, k) => ({ game: null, keys: [tap(k, at - 14), tap('off', at - 9, 2), tap(k, at - 5)] }), 9);
all('once more too late', 'played', (at, k) => ({ game: null, keys: [tap(k, at - 14), tap('off', at - 8), tap(k, at - 1)] }), 8);
all('the button held through the change is let go of with the man before', 'gone', (at, k) => ({ game: null, keys: [[k, at - 14, at + 20], tap('off', at - 8)] }), 8);
all('he presses for the man the game has just given him: the press before is over', 'gone', (at, k) => ({ game: at - 9, keys: [tap(k, at - 14), tap('off', at - 5)] }), 9);
all('and a new one counts', 'clean', (at, k) => ({ game: at - 12, keys: [tap(k, at - 18), tap('off', at - 8, 2), tap(k, at - 5)] }), 12);

// ------------------------------------------------------------------ 3. called off
console.log('\n3. A shot called off while the ball comes to him from his own side');
{
  /** a ball for him in front of their goal: a cross onto his head, or a pass along the ground to his feet */
  const own = (b: Ball, c: Cell, high: boolean, keys: readonly Press[]) => {
    const S = new Sim({ half: 600, difficulty: 0.76, seed: b.seed, human: true, seats: c.seats }, [0.8, 0.8]), X = S as any, t = c.seats[c.seat], u = S.dir[t], me = S.people.all[c.seat], [p, by, M, foe] = [S.ps[t * 11 + 9], S.ps[t * 11 + 7], S.ps[t * 11 + 2], S.ps[(1 - t) * 11 + 6]], D = desk(S, c), x = u * (high ? 44 : 36), z = b.z * 0.25;
    S.phase = 'play'; S.set = null; S.now = 20; for (const q of S.ps) { S.resetPl(q); q.off = !(q === p || q === by || q === M || q === foe || !q.idx); Object.assign(q, { power: 1, skill: 0.8, speed: 1, think: 9, x: S.dir[q.team] * (q.idx ? -38 : -50), z: q.idx ? 26 : 0 }); }
    const pin = () => { if (p.state === 'move') Object.assign(p, { x, z, vx: 0, vz: 0, face: (u * Math.PI) / 2 }); }; pin(); Object.assign(by, { x: x - u * 4, z: z + 22, cool: 1 }); S.putBall(by.x, by.z - 1); S.ball.last = by; S.ball.lastTeam = t; if (high) { S.ball.y = 0.4; X.launch(x, b.y, z, b.T); } else { const g = S.ground(by.x, by.z, x, z, 9), a = Math.atan2(x - by.x, z - by.z); Object.assign(S.ball, { vx: Math.sin(a) * g.v, vz: Math.cos(a) * g.v, vy: 0 }); }
    S.ball.target = p; S.sinceKick = 0; S.turnedAt = S.now; S.stray = false; for (const h of S.people.all) h.man = h === me ? p : h.team === t ? M : foe;
    for (let i = 0; i < 130 && S.phase === 'play'; i++) { pin(); for (const [k, from, to] of keys) { if (i === from) D.set(c.seat, c.kb, k, true); if (i === to) D.set(c.seat, c.kb, k, false); } D.step(); if (p.kick) return { at: i, fine: p.kick.fine > 0, kind: p.kick.kind, power: p.kick.power, asked: asked.has(p.kick) }; if (S.ball.owner) return { at: i, fine: false, kind: 'taken', power: 0, asked: false }; } return null;
  };
  const row = (name: string, f: (b: Ball, c: Cell) => boolean | null) => { const r = CELLS.map((c) => { const v = balls.map((b) => f(b, c)).filter((x) => x !== null); return { c, n: v.length, good: v.filter(Boolean).length }; }), odd = r.filter((x) => x.n < balls.length * 0.5 || x.good < x.n); check(name, !odd.length, odd.length ? odd.map((x) => `${x.c.name} ${x.good}/${x.n}`).join(', ') : `${r.reduce((s, x) => s + x.good, 0)}/${r.reduce((s, x) => s + x.n, 0)} in ${r.length} seats`); };
  const up = (b: Ball, c: Cell) => { const r = own(b, c, true, [['shoot', 16, 200]]); return r?.asked ? r.at : null; };
  row('a cross: too early, called off, once more in time is clean', (b, c) => { const at = up(b, c); if (at === null) return null; const r = own(b, c, true, [tap('shoot', at - 30), tap('call', at - 20), tap('shoot', at - 10)]); return !!r?.asked && r.fine; });
  row('a cross: in time, called off: nobody strikes it for him', (b, c) => { const at = up(b, c); if (at === null) return null; const r = own(b, c, true, [tap('shoot', at - 14), tap('call', at - 8)]); return !r?.asked && !r?.fine; });
  row('a cross: in time, called off, once more too late is not', (b, c) => { const at = up(b, c); if (at === null) return null; const r = own(b, c, true, [tap('shoot', at - 14), tap('call', at - 8), tap('shoot', at - 1)]); return !!r?.asked && !r.fine; });
  // the bar stands in the green when he lets go; it is called off, and the next one is struck long before its own bar is there
  const first = (b: Ball, c: Cell) => own(b, c, false, [['shoot', 2, 200]]); row('a pass along the ground: a bar in the green that was called off is not that of the next shot', (b, c) => { const r = first(b, c); if (!r || r.kind !== 'shot') return null; const q = own(b, c, false, [['shoot', r.at - 52, r.at - 22], tap('call', r.at - 20, 2), ['shoot', r.at - 17, 200]]); return q?.kind === 'shot' && q.power < 0.6 ? !q.fine : null; });
  row('and one that was not called off still is', (b, c) => { const r = first(b, c); if (!r || r.kind !== 'shot') return null; const q = own(b, c, false, [['shoot', r.at - 40, r.at - 10]]); return q?.kind === 'shot' ? q.fine : null; });
}
console.log(bad ? `\n${bad} BAD, ${((Date.now() - T0) / 1000).toFixed(0)} s` : `\nall within the limits, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
