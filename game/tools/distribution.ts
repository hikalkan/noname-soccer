// node tools/distribution.ts — the keeper and his receiver must never spend the same key press, and nobody takes the ball out of the keeper's hands.
import assert from 'node:assert/strict';
import { Rng } from '../src/core/math.ts';
import { read } from '../src/game/ai.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { plan, take, throwTarget, wayOut } from '../src/game/keeper.ts';
import { STYLES } from '../src/game/styles.ts';
import { best } from '../src/game/throwing.ts';
import { BTNS, newInput, type BtnName, type Ev, type Input, type Pl } from '../src/game/types.ts';

function catchBall(diving: boolean, stale = false) {
  const s = new Sim({ half: 110, difficulty: 0.76, seed: 153, human: true, style: STYLES[2] });
  s.set = null;
  s.setPhase('play');
  const g = s.gk(0), b = s.ball, i = newInput();
  for (const p of s.ps) {
    s.resetTo(p);
    p.x = p.team ? 25 + p.idx : -5 + p.idx;
    p.z = (p.idx - 5) * 5;
  }
  b.x = g.x = -46;
  b.z = g.z = 0;
  g.face = Math.PI / 2;
  const mate = s.mates(0).find(p => p.idx === 3)!;
  mate.x = -34;
  mate.z = 1;
  if (stale) {
    s.me.buf = { kind: 'shoot', t: 1.1, power: 0.8, mx: 1, mz: 0, by: mate };
    s.charging = 'pass';
    s.charge = 0.6;
  }
  take(s, g);
  s.setState(g, diving ? 'dive' : 'hold', diving ? 'gk_dive' : 'gk_hold');
  if (diving) g.lock = 0.55;
  const kicks: string[] = [];
  function step(key?: BtnName) {
    i.mx = 1;
    for (const k of BTNS) {
      const q = i[k];
      q.pressed = key === k && !q.down;
      q.released = key !== k && q.down;
      q.down = key === k;
      q.t = q.down ? q.t + 1 / 60 : 0;
    }
    s.step(1 / 60, i);
    for (const e of s.events) if (e.e === 'kick') kicks.push(e.kind);
    s.events.length = 0;
  }
  return { s, g, kicks, step };
}

// Even a press held across the release belongs to the keeper.
for (const key of ['pass', 'shoot', 'through', 'lob'] as const) {
  for (const end of [17, 32]) {
    const { step, kicks, s } = catchBall(false);
    for (let f = 0; f < 120; f++) step(f < 5 ? 'pass' : f >= 10 && f < end ? key : undefined);
    assert.deepEqual(kicks, ['gkthrow'], `second ${key} released on frame ${end}: ${kicks}`);
    assert.ok(s.ball.owner?.idx);
  }
}
{
  const { step, kicks, s } = catchBall(false, true);
  for (let f = 0; f < 48; f++) step();
  assert.deepEqual(kicks, []);
  assert.equal(s.me.wants, '');
}
{
  const { step, kicks } = catchBall(true);
  for (let f = 0; f < 140; f++) step(f >= 8 && f < 14 ? 'pass' : undefined);
  assert.deepEqual(kicks, ['gkthrow'], 'a pass requested while getting up should be played once');
}
{
  const { step, kicks, s } = catchBall(false);
  for (let f = 0; f < 120; f++) step(f < 5 || (f >= 33 && f < 39) ? 'pass' : undefined);
  assert.equal(kicks.length, 2, 'a fresh input in flight must still play a first-time pass');
  assert.equal(kicks[1], 'pass');
  assert.equal(s.me.wants, '');
}
for (const d of [1, -1]) {
  const { s, g } = catchBall(false);
  s.dir = [d, -d];
  for (const p of s.ps) p.x *= d;
  const [wide, middle] = [s.ps[2], s.ps[3]];
  wide.x = -36 * d; wide.z = -12;
  assert.equal(throwTarget(s, g, d, 0), middle);
  assert.equal(throwTarget(s, g, d, -1), wide);
  const press = s.mates(1)[1];
  press.x = -40 * d; press.z = 0.5;
  assert.equal(throwTarget(s, g, d, 0), wide, 'avoid the striker in the path to the open defender');
  wide.x = middle.x = -5 * d;
  s.me.act(g, 'pass', 0.2, -d, 0);
  assert.equal(g.kick?.kind, 'gkkick', 'no receiver within throwing range');
  assert.ok(Math.sin(g.aim) * d > 0.99, 'must face upfield before punting');
}

// ------------------------------------------------------------------ the ball in his hands
const DT = 1 / 60;
type Way = 'dive' | 'hold' | 'gkthrow' | 'gkkick';
type Act = 'tackle' | 'slide';

/** One key at a time, the way the keyboard reports it. */
function press(i: Input, key?: BtnName) {
  for (const k of BTNS) {
    const q = i[k], on = k === key;
    q.pressed = on && !q.down;
    q.released = !on && q.down;
    q.down = on;
    q.t = on ? q.t + DT : 0;
  }
}

/** The keeper of `team` and one forward, everybody else far away. Team 1: the man at the keyboard attacks with the real D and A.
 *  Team 0: the computer attacks our keeper. */
function siege(team: 0 | 1, seed: number, difficulty = 0.45) {
  const s = new Sim({ half: 110, difficulty, seed: 108 + seed, human: true, style: STYLES[1] });
  const d = s.dir[team], g = s.gk(team), f = s.mates(1 - team)[10], mate = s.mates(team)[3], i = newInput();
  s.set = null;
  s.setPhase('play');
  for (const p of s.ps) {
    s.resetTo(p);
    p.x = (p.team === team ? -22 : 20) * d;
    p.z = (p.idx - 5) * 5;
    p.think = 9;
  }
  g.x = -46 * d;
  g.z = 0;
  g.face = (Math.PI / 2) * d;
  mate.x = -33 * d;
  mate.z = -9;
  s.putBall(g.x + 0.4 * d, 0);
  s.ball.lastTeam = f.team;
  s.ctrl = team ? f : g;
  read(s);
  /** the forward `gap` metres away, on his way to the keeper; angle 0 = right in front of him */
  function place(gap: number, angle = 0, speed = 5) {
    const x = Math.cos(angle) * d, z = Math.sin(angle);
    Object.assign(f, { x: g.x + x * gap, z: g.z + z * gap, vx: -x * speed, vz: -z * speed, wx: -x, wz: -z, face: Math.atan2(-x, -z), cool: 0 });
  }
  function caught(way: 'dive' | 'hold', kind: 'scoop' | 'smother' | 'low' = 'scoop') {
    take(s, g);
    g.think = 99;
    s.setState(g, way, way === 'hold' ? 'gk_hold' : `gk_${kind}`);
    if (way === 'hold') { g.t = 1; return; }
    g.save = { kind, side: 1, hit: 0, x: g.x, y: 0.3, z: g.z, x0: g.x, z0: g.z, px: g.x, pz: g.z, land: 0, out: 'catch', done: true, shot: false };
    g.lock = { scoop: 0.72, smother: 1.35, low: 1.32 }[kind];
  }
  const away = (way: Way) => s.startKick(g, way as 'gkthrow' | 'gkkick', 0.6, d, 0, way === 'gkthrow' ? mate : null);
  /** the arrows always point at the keeper */
  function step(key?: BtnName): Ev[] {
    if (team) {
      const l = Math.hypot(g.x - f.x, g.z - f.z) || 1;
      i.mx = (g.x - f.x) / l;
      i.mz = (g.z - f.z) / l;
    }
    press(i, key);
    s.step(DT, i);
    return s.events.splice(0);
  }
  return { s, g, f, d, i, mate, place, caught, away, step, air: () => Math.hypot(g.x - f.x, g.z - f.z) };
}

/** The forward is held at arm's length until frame `at`, frame 0 being the start of the throw, and goes in then. */
function raid(team: 0 | 1, way: Way, act: Act, at: number, n: number) {
  const r = siege(team, n), { s, g, f } = r, gap = act === 'slide' ? 1.1 + (n % 5) * 0.5 : 0.8 + (n % 5) * 0.15;
  const angle = [0, 0.6, -0.6, 1.4, -1.4, 0.2, 3][n % 7], out = { hit: 0, foul: 0, card: false, lost: false, gap: 0, gone: false, near: 9 };
  r.caught(way === 'dive' ? 'dive' : 'hold', n % 2 ? 'scoop' : 'smother');
  for (let t = -12; t < 50 && s.phase === 'play' && !out.gone; t++) {
    if (t === 0 && way !== 'dive' && way !== 'hold') r.away(way);
    if (t <= at) r.place(gap, angle, 2 + (n % 3) * 2.5);
    if (t === at && !team) act === 'slide' ? s.slide(f) : s.tackle(f, false);
    for (const e of r.step(t >= at && t < at + 4 ? act : undefined)) {
      if (e.e === 'kick' && e.p === g) out.gone = true;
      if (out.gone) continue;
      if (e.e === 'tackle' && e.on === g) out.hit++;
      if (e.e === 'foul' && e.on === g) out.foul++;
      if (e.e === 'steal') out.lost = true;
    }
    if (out.gone || s.phase !== 'play') break;
    if (s.ball.owner !== g) out.lost = true;
    else if (!s.inHands(g)) out.gap++;
    if (t >= at) out.near = Math.min(out.near, r.air());
  }
  if (out.foul) assert.ok(s.set?.kind === 'freekick' && s.set.team === team, 'a foul on the keeper is his free kick, there is no advantage to play');
  out.card = out.foul > 0 && s.shown > 0;
  return out;
}

// D and A at every moment between the catch and the release, from all sides, for both teams.
for (const team of [1, 0] as const) {
  for (const way of ['dive', 'hold', 'gkthrow', 'gkkick'] as const) {
    for (const act of ['tackle', 'slide'] as const) {
      const all = Array.from({ length: 128 }, (_, n) => raid(team, way, act, [-6, 0, 4, 8, 12, 16, 20, 23][n % 8], n));
      const sum = (k: (r: (typeof all)[number]) => number | boolean) => all.reduce((a, r) => a + +k(r), 0), what = `${act} at ${way}, keeper of team ${team}`;
      assert.equal(sum(r => r.lost), 0, `${what}: the ball came out of his hands`);
      assert.equal(sum(r => r.gap), 0, `${what}: unprotected for a moment`);
      if (act === 'tackle') {
        assert.equal(sum(r => r.hit + r.foul), 0, `${what}: there is nothing to go for`);
        assert.equal(sum(r => r.gone), way === 'gkthrow' || way === 'gkkick' ? 128 : 0, `${what}: the distribution goes on`);
      } else { // he is no ghost and not untouchable either
        assert.ok(sum(r => r.foul) >= 64, `${what}: only ${sum(r => r.foul)} fouls`);
        assert.equal(sum(r => r.hit), sum(r => r.foul), `${what}: whoever runs him down has fouled him`);
        assert.ok(sum(r => r.card) > 0, `${what}: the worst of them are booked`);
        assert.ok(Math.min(...all.map(r => r.near)) > 0.55, `${what}: went through him`);
      }
    }
  }
}

// On his way before the keeper had it: the ball is safe all the same, but nobody has done anything wrong.
for (const team of [1, 0] as const) {
  let ran = 0;
  for (let n = 0; n < 96; n++) {
    const r = siege(team, n), { s, g, f } = r, slide = n % 3 > 0, way = n % 2 ? 'gkthrow' : 'gkkick', caught = slide ? 1 + (n % 4) : 1;
    let gone = false, near = 9;
    r.place(slide ? 3.2 : 1 + (n % 4) * 0.1, ((n % 5) - 2) * 0.2, 6);
    if (slide) s.slide(f);
    else { s.gain(g); s.tackle(f, false); }      // it is at his feet, the foot is on its way, and he picks it up
    assert.equal(f.state, slide ? 'slide' : 'charge');
    for (let t = 0; t < 120 && !gone; t++) {
      if (t === caught && slide) r.caught(n % 4 > 1 ? 'dive' : 'hold');
      if (g.state === 'hold' && t > caught) r.away(way);
      for (const e of r.step()) {
        if (e.e === 'kick') gone = true;
        if (e.e === 'tackle' && e.on === g) ran++;
        assert.ok(e.e !== 'steal' && e.e !== 'foul', `${e.e} by a man who was on his way before (${team}/${n})`);
      }
      if (t < caught || gone) continue;
      assert.ok(s.ball.owner === g, `lost to a challenge from before the catch (${team}/${n}, ${f.state}, ${g.state})`);
      near = Math.min(near, r.air());
    }
    assert.ok(gone, `the keeper has to get rid of it (${team}/${n})`);
    assert.ok(near > 0.55, `went through him: ${near.toFixed(2)} m`);
  }
  assert.ok(ran > 30, `only ${ran} slides reached the keeper`);
}

/** How far a man is from the keeper's body: from his hips, or from the line `half` a body to either side of them when he lies. */
function beside(g: Pl, p: Pl, half: number) {
  const ux = Math.cos(g.face), uz = -Math.sin(g.face), dx = p.x - g.x, dz = p.z - g.z;
  const a = Math.max(-half, Math.min(half, dx * ux + dz * uz));
  return Math.hypot(dx - ux * a, dz - uz * a);
}

/** The forward runs straight on, `wide` metres beside the middle of the keeper: with the arrows, or as the computer has planned it. */
function storm(r: ReturnType<typeof siege>, gap: number, angle: number, wide: number, speed: number) {
  const { s, f, i } = r;
  r.place(gap, angle, speed);
  const x = f.wx, z = f.wz;
  f.x -= z * wide;
  f.z += x * wide;
  Object.assign(i, { mx: x, mz: z, sprint: true });
  Object.assign(s.plan[f.id], { x: f.x + x * 30, z: f.z + z * 30, run: true });
  return { x, z };
}

// Down with the ball in his arms he is a body in the way: a man who runs at him pulls up or goes round. Nobody gets through him or jumps over him,
// nobody is thrown about, nothing is whistled, and he does not give an inch.
for (const team of [1, 0] as const) {
  for (const kind of ['scoop', 'smother', 'low'] as const) {
    let met = 0, round = 0;
    for (let n = 0; n < 120; n++) {
      const r = siege(team, n), { s, g, f, i } = r, what = `${kind} ${team}/${n}`;
      const way = storm(r, 1.5 + (n % 4) * 0.5, n * 2.4, ((n % 5) - 2) * 0.4, 3 + (n % 3) * 2.5);
      if (n % 8 === 4) { // his foot was already on its way
        s.gain(g);
        s.tackle(f, false);
        assert.equal(f.state, 'charge');
      }
      r.caught('dive', kind);
      const { x, z } = g;
      let near = 9;
      while (g.state === 'dive') {
        const was = { x: f.x, z: f.z };
        press(i);
        s.step(DT, i);
        for (const e of s.events.splice(0)) assert.ok(!['tackle', 'foul', 'steal', 'leap', 'clash'].includes(e.e), `${what}: ${e.e}`);
        assert.ok(!f.leap && (f.state === 'move' || f.state === 'charge'), `${what}: he only runs (${f.state})`);
        if (r.air() < 3) assert.ok(Math.hypot(f.x - was.x, f.z - was.z) < 0.17, `${what}: thrown out of the way`);      // further off it may be the goal frame that moves him
        if (g.state !== 'dive') break;      // on his feet again they meet body to body, see below
        assert.ok(g.x === x && g.z === z, `${what}: the keeper was pushed`);
        near = Math.min(near, beside(g, f, kind === 'scoop' || g.t > 0.7 ? 0 : 0.6));
      }
      assert.ok(s.inHands(g), `${what}: he gets up with the ball`);
      assert.ok(near > (kind === 'scoop' ? 0.7 : 0.38), `${what}: ran through him, ${near.toFixed(2)} m`);
      if (near < 1) met++;
      if ((f.x - x) * way.x + (f.z - z) * way.z > 0.8) round++;
    }
    assert.ok(met > 60 && round > 20, `${kind}, keeper of team ${team}: ${met} met him, ${round} got round him`);
  }
}

// And he is no wider than that: whoever passes him with a foot to spare runs exactly as if he were not there.
for (const team of [1, 0] as const) {
  for (const kind of ['scoop', 'smother', 'low'] as const) {
    for (let n = 0; n < 24; n++) {
      const pass = (gone: boolean) => {
        const r = siege(team, n), { s, g, f, i } = r, path: number[] = [];
        const way = storm(r, 2 + (n % 3) * 0.5, n * 2.4, (kind === 'scoop' ? 1.1 : 1.6) * (n % 2 ? 1 : -1), 3 + (n % 3) * 2.5);
        if (gone) { g.x -= way.x * 12; g.z -= way.z * 12; }
        r.caught('dive', kind);
        while (g.state === 'dive') {
          press(i);
          s.step(DT, i);
          path.push(f.x, f.z);
        }
        return path;
      };
      assert.deepEqual(pass(false), pass(true), `${kind} ${team}/${n}: held up although there was room`);
    }
  }
}

// Until the ball is in his hands nothing holds him up: with a man running across him he takes off, catches it and gets up step by step as he does alone.
for (const team of [1, 0] as const) {
  for (const kind of ['scoop', 'low', 'mid', 'top'] as const) {
    let across = 0;
    for (let n = 0; n < 24; n++) {
      const save = (alone: boolean) => {
        const r = siege(team, n), { s, g, f, d, i } = r, b = s.ball, T = 0.2 + (n % 4) * 0.05, side = n % 2 ? 1 : -1, path: [number, number, boolean][] = [];
        const x = g.x + 0.2 * d, y = { scoop: 0.2, low: 0.3, mid: 1.1, top: 1.9 }[kind], z = g.z + side * (kind === 'scoop' ? 0.3 : 1.9);
        Object.assign(b, { x: x + 15 * T * d, y, z, vx: -15 * d, vy: 5.75 * T, vz: 0, owner: null });
        plan(s, g, T, x, y, z, 'catch', false, kind);
        storm(r, 0.5 + (n % 3) * 0.4, (n % 5) * 0.3 * -side, 0, 6);
        f.cool = 9;      // it is his body that matters here, not his feet
        if (alone) f.x = 20 * d;
        while (g.state === 'dive') {
          const { x, z } = f;
          press(i);
          s.step(DT, i);
          path.push([g.x, g.z, s.inHands(g)]);
          if (!alone && r.air() < 3) assert.ok(Math.hypot(f.x - x, f.z - z) < 0.17, `${kind} ${team}/${n}: thrown out of the way`);
          if (!alone && !s.inHands(g) && beside(g, f, kind === 'scoop' ? 0 : 0.6) < 0.35) across++;
        }
        return path;
      };
      const path = save(false);
      assert.ok(path.at(-1)![2], `${kind} ${team}/${n}: he has it`);
      assert.deepEqual(path, save(true), `${kind} ${team}/${n}: his save was hindered`);
    }
    assert.ok(across > 10, `${kind}, keeper of team ${team}: only ${across} frames with a man across him`);
  }
}

/** The forward makes for the keeper and keeps at it: arrows or plan point at the middle of him in every step. The arrows of our own keeper stay free. */
function hound(r: ReturnType<typeof siege>) {
  const { s, g, f, i } = r, l = Math.hypot(g.x - f.x, g.z - f.z) || 1, x = (g.x - f.x) / l, z = (g.z - f.z) / l;
  if (g.team) Object.assign(i, { mx: x, mz: z, sprint: true });
  Object.assign(s.plan[f.id], { x: f.x + x * 30, z: f.z + z * 30, run: true });
}

// On his feet he stands his ground too, a step in front of his own line as anywhere else. A man may run into him and lean on him for as long as he likes, it gets him
// nowhere: neither the keeper nor the ball goes back an inch, from the catch until it has left his hands, and it leaves them inside the field.
for (const team of [1, 0] as const) {
  for (const way of ['hold', 'gkthrow', 'gkkick'] as const) {
    let met = 0, hard = 0, leaned = 0;
    for (let n = 0; n < 120; n++) {
      const r = siege(team, n), { s, g, f, d, i } = r, what = `leaning on a ${way} ${team}/${n}`, wait = 4 + (n % 5) * 7;
      s.wet = n % 2;
      g.x = -(49.9 - (n % 3) * 0.45) * d;
      g.z = ((n % 5) - 2) * 1.3;
      r.caught(n % 4 ? 'hold' : 'dive');
      r.place(1.2 + (n % 4) * 0.7, ((n % 7) - 3) * 0.35, 3 + (n % 3) * 2.6);
      const { x, z } = g;
      let near = 9, last = 9, up = 0, gone = 0;
      for (let t = 0; t < 130 && gone < 6; t++) {
        if (g.state === 'hold' && way !== 'hold' && up++ === wait) r.away(way);
        const was = { g: g.x * d, x: f.x, z: f.z, v: Math.hypot(f.vx, f.vz) };
        hound(r);
        press(i);
        s.step(DT, i);
        for (const e of s.events.splice(0)) {
          if (e.e === 'kick' && e.p === g) gone = 1;
          assert.ok(!['tackle', 'foul', 'steal', 'clash', 'leap', 'goal'].includes(e.e), `${what}: ${e.e}`);
        }
        assert.ok(s.phase === 'play' && Math.abs(s.ball.x) < 50, `${what}: the ball is over the line, ${s.ball.x.toFixed(2)}`);
        if (gone) { gone++; continue; }
        assert.ok(s.inHands(g), `${what}: he keeps it`);
        assert.ok(g.x * d >= was.g && g.z === z, `${what}: the keeper was pushed, ${(g.x * d - was.g).toFixed(3)} m on frame ${t}`);
        assert.ok(team || way === 'gkkick' || g.x === x, `${what}: ours was not even walking`);      // the computer's walks out by himself, and a punt takes a step forward
        assert.ok(Math.hypot(f.x - was.x, f.z - was.z) < 0.17, `${what}: thrown out of the way`);
        last = r.air();
        if (near > 0.8 && last <= 0.8 && was.v > 5) hard++;
        near = Math.min(near, last);
      }
      assert.ok(way === 'hold' || gone, `${what}: the distribution goes on`);
      assert.ok(near > 0.55, `${what}: ran through him, ${near.toFixed(2)} m`);
      if (near < 0.81) met++;
      if (last < 0.86) leaned++;
    }
    assert.ok(met > 80 && hard > 40, `${way}, keeper of team ${team}: only ${met} ran into him, ${hard} of them fast`);
    if (team || way === 'hold') assert.ok(leaned > 100,`${way}, keeper of team ${team}: only ${leaned} were still leaning on him at the end`);      // the computer's forward stands off a pace when the keeper winds up
  }
}

// It is the body that stops him and not the air in front of it: until they touch he runs exactly as if nobody were there, and so does whoever passes with a foot to spare.
for (const team of [1, 0] as const) {
  for (let n = 0; n < 48; n++) {
    const wide = n % 2 ? 1.1 * (n % 4 > 1 ? 1 : -1) : 0, run = (there: boolean) => {
      const r = siege(team, n), { s, g, f, i } = r, path: [number, number, number][] = [], way = storm(r, 2 + (n % 3) * 0.5, n * 2.4, wide, 3 + (n % 3) * 2.5);
      if (!team) i.mx = i.mz = 0;
      if (!there) { g.x -= way.x * 12; g.z -= way.z * 12; }
      r.caught('hold');
      g.t = 0;      // he has only just got up and does not walk yet
      for (let t = 0; t < 40; t++) {
        press(i);
        s.step(DT, i);
        path.push([f.x, f.z, r.air()]);
      }
      return path;
    };
    const path = run(true), met = path.findIndex(p => p[2] < 0.8 + 1e-6), free = path.slice(0, met < 0 ? 40 : met).map(p => p.slice(0, 2));
    assert.equal(met < 0, wide !== 0, `${team}/${n}: ${wide ? 'there was room enough' : 'he should have met him'}`);
    assert.deepEqual(free, run(false).slice(0, free.length).map(p => p.slice(0, 2)), `${team}/${n}: held up before he touched him`);
  }
}

// Leaning on him is worth something all the same: with a man at his chest he does not get out of his goal, and when that man has gone he walks on.
for (const team of [1, 0] as const) {
  for (let n = 0; n < 24; n++) {
    const walk = (man: boolean) => {
      const r = siege(team, n), { s, g, f, d, i } = r, x = (g.x = -49.2 * d), out: number[] = [];
      r.caught('hold');
      r.place(0.85, ((n % 5) - 2) * 0.15, 1);
      for (let t = 0; t < 75; t++) {
        if (!man || t === 45) f.x = 20 * d;
        else if (t < 45) hound(r);
        if (!team) i.mx = d;
        press(i);
        s.step(DT, i);
        s.events.length = 0;
        out.push((g.x - x) * d);
      }
      return [out[44], out[74] - out[44]];
    };
    const [free] = walk(false), [held, then] = walk(true);
    assert.ok(free > 1 && held >= 0 && held < free * 0.4, `${team}/${n}: ${held.toFixed(2)} m with a man at his chest, ${free.toFixed(2)} m without`);
    assert.ok(then > 0.6, `${team}/${n}: only ${then.toFixed(2)} m when he had gone`);
  }
}

// Our keeper walks along his line into a man who stands across his way: he is held up, but nobody turns him off towards his own goal.
for (const side of [1, -1]) {
  for (let n = 0; n < 24; n++) {
    const r = siege(0, n), { s, g, d, i } = r, x = (g.x = -49.6 * d);
    r.caught('hold');
    r.place(0.95, side * (0.15 + (n % 8) * 0.18) * d, 4);
    let touched = 0;
    for (let t = 0; t < 50; t++) {
      hound(r);
      i.mx = 0;
      i.mz = side;
      press(i);
      s.step(DT, i);
      s.events.length = 0;
      if (r.air() < 0.81) touched++;
      assert.equal(g.x, x, `along the line ${side}/${n}: turned off his way on frame ${t}`);
    }
    assert.ok(touched > 10, `along the line ${side}/${n}: nobody was in his way`);
  }
}

// His own men do not run him over the line either.
for (const team of [1, 0] as const) {
  for (let n = 0; n < 24; n++) {
    const { s, g, f, d, i, mate, caught } = siege(team, n), x = (g.x = -49.6 * d), z = ((n % 5) - 2) * 0.15;
    caught('hold');
    f.x = 20 * d;
    Object.assign(mate, { x: g.x + 1.3 * d, z, vx: -6 * d, vz: 0, wx: -d, wz: 0 });
    let met = 9;
    for (let t = 0; t < 45; t++) {
      Object.assign(s.plan[mate.id], { x: g.x - 30 * d, z, run: true });
      press(i);
      s.step(DT, i);
      s.events.length = 0;
      met = Math.min(met, Math.hypot(mate.x - g.x, mate.z - g.z));
      assert.ok(g.x * d >= x * d, `${team}/${n}: pushed back by his own man`);
    }
    assert.ok(met < 0.95, `${team}/${n}: his own man never got to him`);
  }
}

// All of that belongs to the ball in his hands. With the ball at his feet he is a body like any other: whoever runs into him moves him.
for (const team of [1, 0] as const) {
  let moved = 0;
  for (let n = 0; n < 32; n++) {
    const r = siege(team, n), { s, g, d, i } = r, x = g.x;
    s.rules.noHands = team;
    s.gain(g);
    s.rules.noHands = team;
    g.think = 99;
    r.place(1.1, ((n % 5) - 2) * 0.15, 7);
    for (let t = 0; t < 12 && s.ball.owner === g; t++) {
      hound(r);
      press(i);
      s.step(DT, i);
      s.events.length = 0;
      assert.ok(!s.inHands(g));
    }
    if ((x - g.x) * d > 0.1) moved++;
  }
  assert.ok(moved > 16, `only ${moved}/32 keepers of team ${team} gave way with the ball at their feet`);
}

// A computer that presses with three men gets nothing out of our keeper's hands, however long he waits.
for (let n = 0; n < 48; n++) {
  const r = siege(0, n, 0.95), { s, g } = r, wait = 10 + (n % 8) * 20;
  let gone = false;
  r.caught(n % 2 ? 'dive' : 'hold');
  s.mates(1).slice(8).forEach((p, k) => Object.assign(p, { x: g.x + (1.4 + k * 0.5) * r.d, z: (k - 1) * 1.3, think: 0 }));
  for (let t = 0; t < 300 && !gone; t++) {
    for (const e of r.step(t >= wait && t < wait + 5 ? (n % 3 ? 'pass' : 'shoot') : undefined)) if (e.e === 'kick' && e.p === g) gone = true;
    assert.ok(gone || s.ball.owner === g, `pressed off the ball (${n}, frame ${t}, ${g.state})`);
  }
  assert.ok(gone, 'our keeper throws or kicks it when he is told to');
}

// At his feet he is a player like any other: a back-pass can be taken off him, standing or while he clears it.
for (const team of [1, 0] as const) {
  for (const act of ['tackle', 'slide'] as const) {
    let won = 0;
    for (let n = 0; n < 64; n++) {
      const r = siege(team, n), { s, g, f } = r;
      s.rules.noHands = team;
      s.gain(g);
      s.rules.noHands = team;
      g.think = 99;
      r.place(act === 'slide' ? 2.2 : 1.25, 0, 4);
      if (n % 2) s.startKick(g, 'clear', 0.7, r.d, 0, null);
      act === 'slide' ? s.slide(f) : s.tackle(f, false);
      for (let t = 0; t < 24; t++) {
        assert.ok(!s.inHands(g), 'he may not pick up a back-pass');
        if (r.step().some(e => e.e === 'steal' && e.p === f)) { won++; break; }
      }
    }
    assert.ok(won > 16, `${act} at the feet of the keeper of team ${team}: ${won}/64`);
  }
}

// The moment it has left his hands everything is allowed again: a man in the way cuts the throw out.
for (const team of [1, 0] as const) {
  let cut = 0;
  for (let n = 0; n < 32; n++) {
    const r = siege(team, n), { s, g, f, mate } = r;
    r.caught('hold');
    mate.x = g.x + 14 * r.d;
    mate.z = 0;
    r.away('gkthrow');
    let gone = false;
    for (let t = 0; t < 90 && s.ball.owner !== f && s.ball.owner !== mate; t++) {
      if (!gone) Object.assign(f, { x: g.x + (5 + (n % 4)) * r.d, z: 0, vx: 0, vz: 0, face: (-Math.PI / 2) * r.d, cool: 0 });
      if (r.step().some(e => e.e === 'kick' && e.p === g)) gone = true;
      assert.equal(s.inHands(g), !gone, 'protected exactly until the release');
    }
    if (s.ball.last === f || s.ball.owner === f) cut++;
  }
  assert.ok(cut > 16, `throws cut out against team ${team}: ${cut}/32`);
}

// ------------------------------------------------------------------ a shot that has left him behind
/** Nobody but the keeper of `team` is near: he stands `off` metres before his line, the shot starts `from` metres before it with pace `v`, `up` of it upwards. */
function behind(team: 0 | 1, n: number, off: number, from: number, v: number, up = 0) {
  const r = siege(team, n), { s, g, f, d, mate } = r, b = s.ball, out = { goal: false, held: false, saved: false, far: 0, high: 0, ran: 0 };
  for (const p of s.ps) p.off = p !== g && p !== f && p !== mate;
  Object.assign(f, { x: 45 * d, z: 28 });
  Object.assign(mate, { x: 45 * d, z: -28 });
  s.ctrl = team ? f : mate;
  Object.assign(g, { x: (off - F.HX) * d, z: (n % 5) - 2, vx: 0, vz: 0, react: 0.12 + (n % 3) * 0.06 });
  Object.assign(b, { owner: null, x: (from - F.HX) * d, y: 0.2, z: (n % 3) - 1, vx: -v * d, vy: up, vz: 0, last: f, lastTeam: f.team });
  b.shot = { by: f, t: 0, on: false, fine: false, dist: from, pen: false };
  const x = g.x;
  for (let t = 0; t < 400 && s.phase === 'play' && !out.saved && !s.inHands(g); t++) {
    for (const e of r.step()) if (e.e === 'save') Object.assign(out, { saved: true, far: Math.hypot(g.save!.x - g.x, g.save!.z - g.z), high: g.save!.y });
    out.ran = Math.max(out.ran, (x - g.x) * d);
  }
  return Object.assign(out, { goal: s.phase === 'goal', held: s.inHands(g) });
}

for (const team of [1, 0] as const) {
  for (let n = 0; n < 15; n++) {
    // The ball is faster than he is: it goes in, but he does not stand there and watch it.
    for (const [off, from, v, up] of [[31, 22, 22, 3], [31, 28, 17, 4], [18, 12, 12, 1], [10, 8, 9.5, 0]]) {
      const o = behind(team, n, off, from, v, up);
      assert.ok(o.goal && !o.saved, `team ${team}/${n}: ${off} m off his line, a ball already ${from} m from it at ${v} m/s is a goal`);
      assert.ok(o.ran > 2, `team ${team}/${n}: he has to go after it, not ${o.ran.toFixed(1)} m`);
    }
    // It is slower: he runs it down and has it.
    for (const [off, from, v] of [[18, 15, 8], [9, 7.5, 7], [6, 5, 5]]) assert.ok(behind(team, n, off, from, v).held, `team ${team}/${n}: ${off} m off his line he gets to a ball that rolls at ${v} m/s`);
  }
  // Wherever he is and however it comes, over him or past him: what he saves is within reach of his gloves.
  const R = new Rng(41 + team);
  let saves = 0, goals = 0, back = 0;
  for (let n = 0; n < 360; n++) {
    const off = R.range(1, 32), from = R.range(3, off + 16), v = R.range(7, 26), up = R.range(0, 10), o = behind(team, n, off, from, v, up);
    if (o.goal) goals++;
    if (!o.saved) continue;
    saves++;
    if (o.ran > 1) back++;
    assert.ok(o.far < 1.65 && o.high < 3.05, `team ${team}/${n}: saved ${o.far.toFixed(2)} m from him, ${o.high.toFixed(2)} m high`);
  }
  assert.ok(saves > 60 && goals > 60 && back > 15, `keeper of team ${team}: ${saves} saves, ${back} of them on the way back, ${goals} goals`);
  console.log(`Geride kalan kaleci ${team}: ${saves} kurtarış, ${back} tanesi geri koşarken, ${goals} gol.`);
}

// ------------------------------------------------------------------ whom he throws it to
// A forward who is not in the line yet but runs into it from the side: the ball goes to the free man on the other side, for both keepers.
for (const team of [0, 1] as const) {
  for (const side of [1, -1]) {
    const { s, g, f, d, mate, caught } = siege(team, 1), wing = s.mates(team)[2];
    caught('hold');
    Object.assign(mate, { x: g.x + 12 * d, z: 0 });
    Object.assign(wing, { x: g.x + 6 * d, z: 14 * side });
    assert.equal(throwTarget(s, g, d, 0), mate, 'the man straight ahead is free');
    Object.assign(f, { x: g.x + 2 * d, z: -1.8 * side, vx: 0, vz: 5 * side });
    assert.equal(throwTarget(s, g, d, 0), wing, `team ${team}: he will be in the way when the ball leaves the hands`);
  }
}

// A forward stands in the line to a man further away: neither at his feet nor at his forehead, but over him, and it arrives.
for (const team of [0, 1] as const) {
  const r = siege(team, 2), { s, g, f, d } = r, far = s.mates(team)[5];
  r.caught('hold');
  assert.ok(far.z === 0 && Math.abs(far.x - g.x) === 24);
  Object.assign(f, { x: g.x + 4 * d, z: 0 });
  assert.equal(best(s, g, far).way, 'high');
  s.startKick(g, 'gkthrow', 0.5, 0, 0, far);
  let over = 9, gone = false;
  for (let t = 0; t < 150 && s.ball.owner !== far; t++) {
    if (r.step().some(e => e.e === 'kick' && e.p === g)) gone = true;
    if (gone && Math.abs(s.ball.x - f.x) < 0.5) over = Math.min(over, s.ball.y);
    assert.ok(s.ball.last !== f, `team ${team}: he got to it`);
  }
  assert.ok(gone && s.ball.owner === far && over > 1.6 /* the man at the keyboard has run at the keeper meanwhile */, `team ${team}: ${over.toFixed(2)} m over his head`);
}

// Six rivals anywhere in front of him, running anywhere: hardly ever does it go straight to one of them, and it is still mostly a throw.
// Never against the arrow, and never later than arm or boot need.
for (const team of [0, 1] as const) {
  let throws = 0, cut = 0;
  const N = 240;
  for (let n = 0; n < N; n++) {
    const r = siege(team, n, [0.45, 0.76, 0.95][n % 3]), { s, g, d } = r, R = s.rng, [mx, mz] = [[d, 0], [d * 0.7, 0.7], [d * 0.7, -0.7], [0, 0]][n % 4];
    s.wet = n % 2;
    r.caught('hold');
    for (const p of s.mates(team)) if (p.idx) Object.assign(p, { x: g.x + d * R.range(6, 32), z: R.range(-24, 24), vx: R.range(-4, 4), vz: R.range(-4, 4) });
    for (const p of s.mates(1 - team).slice(5)) Object.assign(p, { x: g.x + d * R.range(1, 16), z: R.range(-10, 10), vx: R.range(-6, 6), vz: R.range(-6, 6) });
    const [to, side] = wayOut(s, g, mx, mz, 15, 0);
    if (to) assert.ok((to.x + to.vx * 0.5 - g.x) * mx + (to.z + to.vz * 0.5 - g.z) * mz > -0.21 * Math.hypot(to.x + to.vx * 0.5 - g.x, to.z + to.vz * 0.5 - g.z), 'not against the arrow');
    s.startKick(g, to ? 'gkthrow' : 'gkkick', 0.6, d, side, to);
    let gone = -1, first = -1;
    for (let t = 0; t < 60 && first < 0 && (gone < 0 || t < gone + 24); t++) {
      for (const e of r.step()) {
        if (e.e === 'kick' && e.p === g) gone = t;
        else if (gone >= 0 && (e.e === 'kick' || e.e === 'touch')) first = e.p.team;
      }
      if (gone >= 0 && s.ball.owner) first = s.ball.owner.team;
    }
    assert.ok(gone >= 0 && gone <= (to ? 20 : 26), `${team}/${n}: released on frame ${gone}`);
    if (!to) continue;
    throws++;
    if (first === 1 - team) cut++;
  }
  assert.ok(throws > N * 0.85, `keeper of team ${team}: only ${throws} throws out of ${N}`);
  assert.ok(cut < throws * 0.04,`keeper of team ${team}: ${cut} of ${throws} throws straight to a rival`);
}

// D held through the throw: the arrows stay his, and the same press hunts down whoever gets the ball.
{
  const r = siege(1, 3), { s, f, mate } = r;
  r.caught('hold');
  r.place(1.6, 0.9, 3);
  let gone = false, hunted = false;
  for (let t = 0; t < 200 && !hunted; t++) {
    if (t === 20) r.away('gkthrow');
    if (r.step('tackle').some(e => e.e === 'kick')) gone = true;
    if (!gone) assert.ok(f.state === 'move' && !s.me.hunts && Math.hypot(f.wx - r.i.mx, f.wz - r.i.mz) < 1e-6, 'nobody takes the arrows away from him');
    if (s.ball.owner === mate) hunted = s.me.hunts;
  }
  assert.ok(gone && hunted, 'the button that is still down counts for the next man');
}

// Whole matches against a pest with D and A: in open play the ball leaves a keeper's hands by his own throw or kick, or with the whistle.
// The first six are always played. How much they show depends on the balance of the day, so more fixed ones follow, now against all five clubs and
// every other one in the rain, until there is enough to go by.
{
  let held = 0, slides = 0, n = 0;
  const FIRST = 6, MOST = 24, enough = () => held > 600 && slides > 0;
  for (; n < FIRST || (n < MOST && !enough()); n++) {
    const extra = n >= FIRST, s = new Sim({ half: 60, difficulty: [0.45, 0.76, 0.95][n % 3], seed: 108 + n, human: true, style: STYLES[extra ? n % 5 : 1 + (n % 4)] }), i = newInput();
    if (extra) s.wet = n % 2;
    let key: BtnName | undefined, left = 0;
    s.setPhase('kickoff');
    for (let t = 0; t < 20000 && s.phase !== 'full' && !s.so; t++) {
      const p = s.ctrl, b = s.ball, own = b.owner === p, set = s.set?.taker === p, goal = s.goalX(0), x = (own ? goal : b.x) - p.x, z = (own ? 0 : b.z) - p.z, l = Math.hypot(x, z) || 1;
      i.mx = x / l;
      i.mz = z / l;
      i.sprint = true;
      if (--left < 0) {
        key = own || set ? (!p.idx ? (p.ownT > 1.2 ? 'pass' : undefined) : l < 26 || set ? 'shoot' : undefined) : b.owner?.team === 1 && l < 3 ? (t % 3 ? 'tackle' : 'slide') : undefined;
        left = key === 'shoot' ? 26 : 5;
      } else if (left < 2) key = undefined;
      press(i, key);
      const was = [s.gk(0), s.gk(1)].find((g: Pl) => s.inHands(g));
      s.step(DT, i);
      const now = s.events.splice(0);
      if (was) {
        held++;
        if (now.some(e => e.e === 'slide')) slides++;
        assert.ok(s.inHands(was) || s.phase !== 'play' || now.some(e => e.e === 'kick' && e.p === was), `match ${n}, frame ${t}: ${was.state} ${was.clip}, ball at ${b.y.toFixed(2)} m with ${b.owner?.id}`);
      }
      if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0);
      if (s.phase === 'half') s.nextHalf();
    }
  }
  assert.ok(enough(), `keepers had it for ${held} frames, ${slides} slides in ${n} matches`);
  console.log(`${n} örnek maç: top ${held} kare kalecinin elinde, ${slides} kayma.`);
}
console.log('Kaleci dağıtımı, elindeki topun korunması, geride kaldığı şutlar ve gelişine pas kontrolleri geçti.');
