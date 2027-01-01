// node --experimental-transform-types tools/turnoverintent.ts - the ball changes its way or its side: what was pressed is still played by whoever it was meant for, and nobody strikes for a person who has not asked
// 1. a first-time pass whose ball comes off a rival while the leg is already swinging: played with the same press if the ball still gets to that man, and by nobody else, not late, not after another button
// 2. a loose ball runs to a team-mate in front of their goal: he does not shoot by himself, the person has him with the ball at his feet. What was ordered is still struck, and a side without people still shoots as it always did
// 3. whole matches, one and two people on either side: both rules hold, and the same match is the same twice
// Every scene is played in four mirrors and from every seat. Always the same numbers; exit code 1 when a rule is broken
import { Rng } from '../src/core/math.ts';
import type { Swing } from '../src/game/contest.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input, type KickKind, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot; let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? 'ok   ' : 'ERROR'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t), some = (L: string[]) => (L.length ? ': ' + L.slice(0, 4).join(' | ') : '');
/** nobody can have seen anything in fewer steps than that (0.2 s), BLIND in control.ts */
const BLIND = 12;
/** the keys of the keyboard, each with all it means (core/input.ts) */
const KEY: Record<string, readonly BtnName[]> = { S: ['pass'], W: ['through'], D: ['shoot', 'tackle'], A: ['lob', 'slide'], Q: ['change'], R: ['dummy'] };
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };

/** who sits there: the sides of all seats, and the seat that is looked at */
const SEATS: readonly { seats: readonly (0 | 1)[]; seat: number }[] = [{ seats: [0], seat: 0 }, { seats: [1], seat: 0 }, { seats: [0, 1], seat: 0 }, { seats: [0, 1], seat: 1 }, { seats: [0, 0], seat: 0 }, { seats: [0, 0], seat: 1 }];
const MIRRORS: readonly (readonly [1 | -1, 1 | -1])[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
/** everybody else is off the pitch. Places are seen from the side that is looked at: x forward, z to one side */
class Scene {
  S: Sim; I: Input[]; n = 0; ev: Ev[] = []; down = ''; readonly seat: number; readonly team: 0 | 1; private d: number; private w: number;
  constructor(seats: readonly (0 | 1)[], seat: number, [d, w]: readonly [1 | -1, 1 | -1], seed: number, human = true) {
    this.seat = seat; this.team = seats[seat]; this.d = d; this.w = w; const S = (this.S = new Sim({ half: 6000, difficulty: 0.76, seed, human, seats }, [0.8, 0.8])); this.I = seats.map(() => newInput());
    S.dir = this.team ? [-d, d] : [d, -d]; S.set = null; S.setPhase('play'); S.now = 10; S.sinceKick = 1; for (const p of S.ps) { S.resetTo(p); p.off = !!p.idx; p.x = -S.dir[p.team] * 49; p.z = 0; p.think = 1e9; }
    for (const t of [0, 1]) for (const [i, z] of [[1, -31], [4, 31]]) { const p = S.ps[t * 11 + i]; Object.assign(p, { off: false, x: -S.dir[t] * 48.5, z, cool: 99 }); Object.assign(S.plan[p.id], { x: p.x, z: p.z, run: false }); }      // in the corners, so nobody is offside
  }
  get me() { return this.S.people.all[this.seat]; }
  man(i: number, x: number, z: number, foe = false, a = 0): Pl { const { S, d, w } = this, p = S.ps[(foe ? 1 - this.team : this.team) * 11 + i]; S.resetTo(p); Object.assign(p, { off: false, x: x * d, z: z * w, face: Math.atan2(Math.cos(a) * d, Math.sin(a) * w), think: 1e9 }); Object.assign(S.plan[p.id], { x: p.x, z: p.z, run: false }); return p; }
  ball(x: number, z: number, vx: number, vz: number, last: Pl, target: Pl | null) { const { S, d, w } = this; S.putBall(x * d, z * w); Object.assign(S.ball, { vx: vx * d, vz: vz * w, last, lastTeam: last.team, target }); S.sinceKick = 0; }
  /** it comes off this man and runs at `v` m/s to somebody, or so many metres past him */
  off(foe: Pl, to: { x: number; z: number }, v: number, past = 0) { const b = this.S.ball, dx = to.x - b.x, dz = to.z + past * this.w - b.z, l = hyp(dx, dz) || 1; this.S.toe(foe, v, [(dx / l) * v, 0, (dz / l) * v]); }
  arrow(x: number, z: number) { const I = this.I[this.seat]; I.mx = x * this.d; I.mz = z * this.w; }
  /** one step with that key down, '' = none */
  step(key = this.down) { this.down = key; for (const k of BTNS) hold(this.I[this.seat], k, !!key && KEY[key].includes(k)); this.S.step(DT, this.I); this.n++; this.ev = this.S.events.splice(0); }
  /** where the ball goes, 1 = forward */ get way() { return Math.sign(this.S.ball.vx * this.d); }
  kicks(team = this.team) { return this.ev.flatMap((e) => (e.e === 'kick' && e.p.team === team ? [e] : [])); }
}
const each = (f: (s: (seed: number, human?: boolean) => Scene, name: string) => void) => { for (const { seats, seat } of SEATS) MIRRORS.forEach((m, i) => f((seed, human) => new Scene(seats, seat, m, seed, human), `seats ${seats.join('')}/${seat} mirror ${i}`)); };

// ------------------------------------------------------------------
head('1. A PASS PLAYED FIRST TIME, AND THE BALL COMES OFF A RIVAL WHILE THE LEG SWINGS');
type After = 'comes' | 'clean' | 'mate' | 'rival' | 'late' | 'turned' | 'Q' | 'D' | 'A' | 'R' | 'S' | 'other';
interface End { /** it was set up as meant: his leg was on its way, and it has missed */ set: boolean; /** steps from the miss until he or somebody else has it */ got: number; /** kicks of his side afterwards: who, what, steps after he had it, and which way, 1 = forward */ out: { p: Pl; kind: KickKind; t: number; way: number; power: number }[]; me: Pl; power: number; holder: Pl | null; left: boolean }
/** The ball rolls to `me` from one side, `cmd` is pressed before it is there, arrow forward. `after` says what becomes of it once his leg swings */
function missed(s: Scene, cmd: 'S' | 'W' | 'D', after: After, hit: number, held: number): End {
  const shot = cmd === 'D', X = shot ? 33 : 0, me = s.man(8, X, 0, false, shot ? -0.6 : -1.2), ahead = s.man(10, X + 11, -7, false, Math.PI), mate = after === 'mate' || after === 'other' ? s.man(6, X + 2, 0.9, false, Math.PI) : ahead; s.man(7, X - 11, -7); const foe = s.man(9, X - 2.4, -3.6, true), { S } = s, b = S.ball, c = s.me, from = S.ps[me.team * 11 + 5]; foe.cool = 9;
  S.people.give(c, me); if (shot) s.ball(X + 6.4, -11.5, -6.1, 11, from, me); else s.ball(X - 0.4, -13.5, 0.25, 12.5, from, me); for (const o of S.people.all) if (o !== c) { o.auto = false; S.people.take(o, S.ps[o.team * 11 + 4]); }
  const R: End = { set: false, got: -1, out: [], me, power: 0, holder: null, left: false }; let begun = -1, gone = -1, k: Swing | null = null, had = -1; s.arrow(1, shot ? 0.3 : -0.6);
  for (let i = 0; i < 190; i++) {
    const free = gone >= 0, sent = free && i - gone < 8 ? i - gone : -1, key = free ? (after.length === 1 && sent >= 1 && sent < 5 ? after : '') : i >= 22 && i < 22 + held ? cmd : ''; if (begun >= 0 && after === 'turned') s.arrow(-1, -0.6);
    if (begun >= 0 && !R.set && after !== 'clean' && i === begun + hit) { // off his toe it goes on to him, only slower, or to somebody else
      const to = after === 'mate' ? mate : after === 'rival' ? foe : me; s.off(foe, to, after === 'late' ? 1.2 : after === 'mate' ? 13 : after === 'rival' ? 8 : shot ? 3 : 5.5); foe.cool = after === 'rival' ? 0 : 9; R.set = true; }
    s.step(key); if (begun < 0 && me.kick && (me.kick as Swing).first) { begun = s.n; k = me.kick; R.power = k.power; }
    if (begun >= 0 && gone < 0 && k?.done) { gone = i; if (b.last === me && after !== 'clean') R.set = false; if (after === 'other') S.people.take(c, mate); }
    if (c.man !== me) R.left = true; if (gone >= 0 && had < 0 && b.owner) { had = i; R.got = i - gone; R.holder = b.owner; } for (const e of s.kicks()) R.out.push({ p: e.p, kind: e.kind, t: had < 0 ? -1 : i - had, way: s.way, power: e.p.kick?.power ?? 0 });
    if (S.phase !== 'play') break;
  }
  return R;
}
{
  const play = (cmd: 'S' | 'W' | 'D', after: After) => { const L: (End & { name: string })[] = []; each((make, name) => { for (const hit of [1, 3]) for (const held of [4, 9]) L.push({ ...missed(make(31 + hit * 7 + held), cmd, after, hit, held), name: `${name} hit ${hit} held ${held}` }); }); return L; };
  const names = (L: { name: string }[]) => some(L.map((r) => r.name));
  for (const cmd of ['S', 'W'] as const) {
    const all = play(cmd, 'comes'), L = all.filter((r) => r.set && r.holder === r.me && r.got <= BLIND), lost = L.filter((r) => r.out.length !== 1 || r.out[0].p !== r.me || r.out[0].kind !== (cmd === 'S' ? 'pass' : 'through')), odd = L.filter((r) => !r.out[0] || r.out[0].way !== 1 || Math.abs(r.out[0].power - r.power) > 1e-9);
    check(`${cmd}: the ball still gets to him, and he plays it with the same press, once`, L.length >= 48 && !lost.length, `${L.length - lost.length} of ${L.length}, ${all.length} scenes${names(lost)}`); check(`${cmd}: with the arrow and the weight he had asked for`, !odd.length, `${L.length - odd.length} of ${L.length}${names(odd)}`);
    const clean = play(cmd, 'clean'), twice = clean.filter((r) => r.out.length !== 1); check(`${cmd}: nobody touches it: one strike and no second one`, !twice.length, `${clean.length - twice.length} of ${clean.length}${names(twice)}`);
  }
  const turned = play('S', 'turned').filter((r) => r.set && r.holder === r.me && r.got <= BLIND), old = turned.filter((r) => r.out[0]?.way !== -1); check('S: the arrow has turned meanwhile, and it goes where it points now', turned.length >= 24 && !old.length, `${turned.length - old.length} of ${turned.length}${names(old)}`);
  for (const [after, text] of [['mate', 'it runs to a team-mate: he does not play it'], ['rival', 'a rival has it: nothing is struck'], ['late', 'it takes longer than anybody needs to see it: nothing is struck'], ['other', 'somebody else is played by then: nothing is struck'], ['Q', 'the trick button meanwhile: nothing is struck'], ['R', 'the let-it-run button meanwhile: nothing is struck']] as const) {
    const L = play('S', after).filter((r) => r.set), ours = after === 'mate' ? L.filter((r) => r.holder && r.holder !== r.me) : after === 'late' ? L.filter((r) => r.got > BLIND || r.got < 0) : L, wild = ours.filter((r) => r.out.length); check(text, ours.length >= 24 && !wild.length, `${wild.length} strikes in ${ours.length}${names(wild)}`);
  }
  for (const key of ['D', 'A'] as const) { const L = play('S', key).filter((r) => r.set), wild = L.filter((r) => r.out.some((o) => o.kind === 'pass')); check(`${key} meanwhile: that one counts, the pass is over`, L.length >= 48 && !wild.length, `${wild.length} passes in ${L.length}${names(wild)}`); }
  const anew = play('S', 'S').filter((r) => r.set && r.holder === r.me), two = anew.filter((r) => r.out.length > 1); check('S once more: one pass, not two', anew.length >= 24 && !two.length, `${two.length} of ${anew.length} with two${names(two)}`);
  const shots = play('D', 'comes').filter((r) => r.set && r.holder === r.me), wild = shots.filter((r) => r.out.length); check('D: a shot is over with its swing, nothing is struck without another press', shots.length >= 24 && !wild.length, `${wild.length} strikes in ${shots.length}${names(wild)}`);
}

// ------------------------------------------------------------------
head('2. A LOOSE BALL RUNS TO A TEAM-MATE IN FRONT OF THEIR GOAL');
/** What has just happened decides who strikes (`traps` in sim.ts goes by the moment), so ten moments are played */
const MOMENTS = Array.from({ length: 10 }, (_, i) => i);
interface Loose { /** he has struck it although nobody plays him and nobody has asked, and as it came */ wild: boolean; first: boolean; /** steps until he has it, the person plays him then */ got: number; his: boolean; shot: KickKind | ''; /** steps from the press to the strike */ swing: number }
/** `slides` = the person has knocked it loose with a slide and still lies there, `order` = D pressed meanwhile, `then` = D pressed as soon as he has it */
function loose(s: Scene, moment: number, o: { slides?: boolean; order?: boolean; then?: boolean; cpu?: boolean } = {}): Loose {
  const { S } = s, c = s.me, me = s.man(5, 36, -1), nine = s.man(9, 39.8, 2.6, false, -0.25); s.man(6, 20, 8, true); if (!o.cpu) S.people.give(c, me); for (const q of S.people.all) if (q !== c || o.cpu) { q.auto = false; S.people.take(q, S.ps[q.team * 11 + 4]); } S.now = 10 + moment / 10;
  if (o.slides) { S.setState(me, 'slide', 'slide'); Object.assign(me, { t: 0.1, slideHit: true, cool: 0.25, face: Math.atan2(nine.x - me.x, nine.z - me.z) }); } s.ball(36.8, -0.2, 7, 6.5, me, null); S.sinceKick = 0.2; const R: Loose = { wild: false, first: false, got: -1, his: false, shot: '', swing: -1 }; let at = -1;
  for (let i = 0; i < 130; i++) {
    const on = o.order ? i >= 5 && i < 14 : o.then && at >= 0 && i - at >= BLIND && i - at < BLIND + 14; if (at >= 0) s.arrow(1, 0); s.step(on ? 'D' : ''); const b = S.ball;
    for (const e of s.kicks()) if (e.p === nine) { const k = e.p.kick as Swing; if (!o.order && !(o.then && at >= 0 && i >= at + BLIND)) R.wild = true; R.first ||= !!k.first; R.shot ||= e.kind; if (k.first && at < 0) R.swing = i; else if (at >= 0) R.swing = i - at; }
    if (at < 0 && b.owner === nine) { at = i; R.got = i; R.his = c.man === nine; } if (R.shot || S.phase !== 'play') break;
  } return R;
}
{
  const run = (o: Parameters<typeof loose>[2], human = true) => { const L: (Loose & { name: string })[] = []; each((make, name) => { for (const m of MOMENTS) L.push({ ...loose(make(50 + m, human), m, o), name: `${name} moment ${m}` }); }); return L; }, names = (L: { name: string }[]) => some(L.map((r) => r.name));
  for (const [text, o] of [['the person stands', {}], ['the person has knocked it loose and still lies there', { slides: true }]] as const) {
    const L = run(o), wild = L.filter((r) => r.wild), his = L.filter((r) => r.got >= 0 && r.his); check(`${text}: the team-mate does not shoot by himself`, !wild.length, `${wild.length} of ${L.length}${names(wild)}`); check(`${text}: that person has him, with the ball at his feet`, his.length === L.length, `${his.length} of ${L.length}`);
    const T = run({ ...o, then: true }), shot = T.filter((r) => r.shot === 'shot'); check(`${text}: D as soon as it can be seen, and he shoots`, shot.length > T.length * 0.95, `${shot.length} of ${T.length}`);
  }
  const asked = run({ slides: true, order: true }), heard = asked.filter((r) => r.shot === 'shot'); check('D pressed while the person still lies there: the team-mate strikes it for that person', heard.length > asked.length * 0.95, `${heard.length} of ${asked.length}`);
  const cpu = (human: boolean) => { const L: boolean[] = []; for (const m of MIRRORS) for (const t of MOMENTS) for (const team of [0, 1] as const) { const s = new Scene([team], 0, m, 60 + t, human); if (human) { const q = new Scene([(1 - team) as 0 | 1], 0, m, 60 + t); Object.assign(s, { S: q.S, I: q.I }); q.S.dir = team ? [-m[0], m[0]] : [m[0], -m[0]]; for (const p of q.S.ps) if (p.cool > 9) { p.x = -q.S.dir[p.team] * 48.5; Object.assign(q.S.plan[p.id], { x: p.x, z: p.z }); } else p.x = -q.S.dir[p.team] * 49; } L.push(loose(s, t, { cpu: true }).first); } return L; };
  for (const [text, L] of [['against people', cpu(true)], ['in a match without people', cpu(false)]] as const) { const n = L.filter(Boolean).length; check(`a side of the computer ${text} still shoots first time`, n > L.length * 0.2, `${n} of ${L.length}`); }
}

// ------------------------------------------------------------------
head('3. WHOLE MATCHES');
/** Somebody runs, passes, also before the ball is there, shoots and goes in */
class Hand {
  I = newInput(); private R: Rng; private key = ''; private left = 0; private wait = 40; constructor(seed: number) { this.R = new Rng(seed); }
  step(s: Sim, p: Pl) {
    const { I, R } = this, b = s.ball, gx = s.goalX(p.team), own = b.owner === p, set = s.set?.taker === p, dg = hyp(gx - p.x, p.z), press = (k: string, n: number) => { this.key = k; this.left = n; this.wait = n + 10; }; let x = own || set ? gx - s.dir[p.team] * 5 - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * (dg < 30 ? 1 : 0.2) + 6 * Math.sin(s.now) : b.z + b.vz * 0.25 - p.z; const l = hyp(x, z); x /= l || 1; z /= l || 1; I.sprint = Math.sin(s.now * 0.9 + p.id) > -0.4; this.wait--;
    if (!this.key && this.wait < 0) { if (set && s.phase !== 'play') press(s.set!.kind === 'penalty' ? 'D' : s.set!.kind === 'corner' ? 'A' : 'S', R.int(8, 26)); else if (own && dg < 20) press('D', R.int(14, 36)); else if (own && R.chance(0.04)) press(R.pick(['S', 'S', 'W', 'A', 'Q']), R.int(4, 20)); else if (!own && b.owner && b.owner.team !== p.team && l < 4 && R.chance(0.1)) press(R.pick(['D', 'D', 'A']), R.int(3, 20)); else if (!own && !b.owner && b.target === p && R.chance(0.15)) press(R.pick(['S', 'S', 'W', 'D']), R.int(3, 9)); }
    I.mx = x; I.mz = z; if (--this.left < 0) this.key = ''; for (const k of BTNS) hold(I, k, !!this.key && KEY[this.key].includes(k)); return I;
  }
}
{
  const T = { matches: 0, wild: [] as string[], kept: 0, played: 0, stray: [] as string[], long: 0, cpu: 0 };
  const match = (seed: number, seats: readonly (0 | 1)[], count: boolean) => {
    const s = new Sim({ half: 70, difficulty: [0.45, 0.76, 0.95][seed % 3], seed, human: true, seats }, [0.8, 0.8]), hands = seats.map((_, i) => new Hand(seed * 5 + i)), since = seats.map(() => -1); let h = 0; s.setPhase('kickoff');
    for (let n = 0; n < 60 * 260 && s.phase !== 'full' && !s.so; n++) {
      const P = s.people.all, had = P.map((c) => c.man), again = P.map((c) => (c.buf?.again ? c.buf.by : null)), swings = s.ps.map((p) => p.kick); s.step(DT, P.map((c, i) => hands[i].step(s, c.man))); const ev = s.events.splice(0); h = (Math.imul(h, 31) + Math.round((s.ball.x + s.ball.z * 3 + s.ctrl.x * 7) * 1e6) + s.ctrl.id) | 0;
      if (count) { P.forEach((c, i) => { const on = !!c.buf?.again; if (on && since[i] < 0) { T.kept++; since[i] = n; } if (on && n - since[i] > BLIND) T.long++; if (!on) since[i] = -1; const k = again[i]?.kick; if (again[i] && k && k !== swings[again[i]!.id]) T.played++; if (again[i] && c.man !== again[i] && c.man.kick && c.man.kick !== swings[c.man.id] && had[i] === again[i]) T.stray.push(`${seed} step ${n}`); });
        for (const p of s.ps) { const k = p.kick as Swing | null; if (!k || k === swings[p.id] || !k.first || k.kind !== 'shot') continue; if (s.cpu(p.team)) T.cpu++; else if (!P.some((c, i) => c.man === p || had[i] === p)) T.wild.push(`seed ${seed} seats ${seats.join('')} step ${n} man ${p.idx}`); } void ev; }
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
    } return h;
  };
  const N = +(process.argv[2] ?? 32), marks: number[] = []; for (let i = 0; i < N; i++) { marks.push(match(7000 + i, [[0], [1], [0, 1], [0, 0]][i % 4] as (0 | 1)[], true)); T.matches++; }
  check('nobody shoots first time for a person who does not play him', !T.wild.length, `${T.wild.length} in ${T.matches} matches${some(T.wild)}; the computer's side ${T.cpu}`); check('a pass that has missed its ball is never played by another man', !T.stray.length, `${T.kept} kept, ${T.played} played${some(T.stray)}`); check('and never waits longer than anybody needs to see it', !T.long, `${T.long} steps too long`);
  const again = [0, 1, 2, 3].filter((i) => match(7000 + i, [[0], [1], [0, 1], [0, 0]][i % 4] as (0 | 1)[], false) !== marks[i]); check('the same match twice is the same', !again.length, `${4 - again.length} of 4`);
}
console.log(bad ? `\n${bad} RULES BROKEN` : '\nALL RULES HOLD'); process.exitCode = bad ? 1 : 0;
